// The scripted PTP host behind --usb host (src/lab/ptphost.mjs S-PTPHOST; docs/hle-gaps/4.10.md 4.10.11):
//   ptpHostUnits()  (no firmware) the containers' bytes, the DeviceInfo reader and the transport against a memory of
//           its own, driven with the messages PTPCOM sends: a command and its response, data to the host in pieces
//           and as a list, data from the host, the abort. Refused: a message out of its phase, more or less data
//           than the header announced, another transaction's response, a response padded to 64 bytes, a second
//           operation
//   ptpHostSession()  (the body of OM_EMU_MODEL: E143, E146 or E147) RAW/Control chosen, the host connected:
//           DeviceInfo's counts, OpenSession, an unknown operation (0x2005 as a response), an unregistered 94xx (as
//           the abort), 20 s with no restart of the controller, then the lever's off and the unplug. E143, E146:
//           D052 = 1 starts the shooting control and 9481 runs the release. E143 also: the application's events, the
//           answer word, the live view's buffer (newest of two test pictures, then none; S-HOSTVIEW off,
//           test_ptppicture.mjs has it). E147 has no shooting
//           control: 9481 is unknown and D052 not supported
//   ptpNoCamcSession()  (E143; control) without H-CAMCSTART the set of D052 does not start the shooting control
//   node emu/test/test_ptphost.mjs [units|session|nocamc]     (OM_EMU_MODEL=E146, E147 for the others)
const h = (v) => '0x' + (v >>> 0).toString(16);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const OK = 0x2001, UNKNOWN = 0x2005, NOT_SUPPORTED = 0x200a, LABELS = ['S-PTPHOST', 'A-PTPLINK', 'H-CAMCSTART', 'H-FADDSTART'];
// RAW/Control's place on the select screen and the counts of DeviceInfo there (X)
const BODIES = { E143: { downs: 2, name: 'OM-1', operations: 60, events: 17, properties: 295, control: true },
  E146: { downs: 3, name: 'OM-1MarkII', operations: 60, events: 16, properties: 298, control: true },
  E147: { downs: 3, name: 'OM-3', operations: 35, events: 6, properties: 11, control: false } };

export async function ptpHostUnits() {
  const t = tester(), { ok } = t;
  const { container, parameters, header, deviceInfo, PtpTransport, COMMAND, DATA, RESPONSE } = await import('../src/lab/ptphost.mjs');
  const { pack } = await import('../src/util/bytes.mjs');
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  const why = (f) => { try { f(); return 'taken'; } catch (e) { return e.message; } };
  ok(hex(container(COMMAND, 0x1002, 7, parameters([1]))) === '10000000010002100700000001000000', 'OpenSession\'s container');
  ok(JSON.stringify(header(container(DATA, 0x1016, 9, Uint8Array.of(1, 0)))) === '{"length":14,"type":2,"code":4118,"transaction":9}' && /less than its header/.test(why(() => header(new Uint8Array(11)))), 'the header');
  const text = (s) => [s.length + 1, ...[...s, '\0'].flatMap((c) => [c.charCodeAt(0), 0])], codes = (...l) => [...pack(`<I${l.length}H`, l.length, ...l)];
  const info = Uint8Array.from([...pack('<HIH', 100, 6, 100), 0, 0, 0, ...codes(0x1001, 0x1002), ...codes(0x4002), ...codes(), ...codes(0x3801), ...codes(0x3801), ...text('A'), ...text('OM'), ...text('1'), 0]);
  const d = deviceInfo(info);
  ok(d.operations.join() === '4097,4098' && d.events.length === 1 && d.properties.length === 0 && d.model === 'OM' && d.serial === '', `the DeviceInfo: ${JSON.stringify(d)}`);
  ok(/ends at/.test(why(() => deviceInfo(info.subarray(0, 30)))) && /1 bytes after/.test(why(() => deviceInfo(Uint8Array.from([...info, 0])))), 'refused: a DeviceInfo cut short, one with a byte too many');

  const ram = new Uint8Array(0x1000), BUF = 0x100, REST = 0x40, ARG = 0x20;
  const open = () => new PtpTransport({ read: (a, n) => ram.slice(a, a + n), write: (a, b) => ram.set(b, a) });
  // {size, buffer, rest}, `rest` first set to what PTPCOM would take for an error
  const rec = (x, code, size, bytes = null) => { if (bytes) ram.set(bytes, BUF); ram.set(pack('<I', 0xffff), REST); ram.set(pack('<3I', size, BUF, REST), ARG); x.message(code, ARG); return ram[REST] | ram[REST + 1]; };
  const answer = (x, bytes) => { ram.set(bytes, BUF); ram.set(pack('<4I', 0, 0, bytes.length, BUF), ARG); x.message(0x08000008, ARG); };
  const resp = (code, tr, ...p) => container(RESPONSE, code, tr, parameters(p));
  const started = (code, ...rest) => { const x = open(); x.begin(code, ...rest); rec(x, 0x08000001, 64); return x; };

  let x = open(), n = x.begin(0x1002, [1]);
  ram.fill(0xee, BUF, BUF + 64);
  ok(rec(x, 0x08000001, 64) === 0 && hex(ram.slice(BUF, BUF + 16)) === '10000000010002100000000001000000', 'the command given, nothing left over');
  answer(x, resp(OK, 0, 5, 6));
  ok(n.done && n.response === OK && n.params.join() === '5,6' && n.data === null, `the response: ${JSON.stringify(n)}`);
  ok(x.begin(0x1003).transaction === 1 && /0x1004 while 0x1003 is under way/.test(why(() => x.begin(0x1004))), 'the next transaction; a second one is refused');
  // data to the host in pieces, then as a list of the header and the data
  x = started(0x1001);
  rec(x, 0x08000004, 12, container(DATA, 0x1001, 0, new Uint8Array(5)).subarray(0, 12)); rec(x, 0x08000004, 3, [1, 2, 3]); rec(x, 0x08000004, 2, [4, 5]); answer(x, resp(OK, 0));
  ok([...x.now.data].join() === '1,2,3,4,5', `data in pieces: ${x.now.data}`);
  x = started(0x1001);
  ram.set(container(DATA, 0x1001, 0, Uint8Array.of(7, 8)), BUF);
  ram.set(pack('<6I', 12, BUF, REST, 2, BUF + 12, REST), 0x60); ram.set(pack('<2I', 2, 0x60), ARG);
  x.message(0x08000010, ARG); answer(x, resp(OK, 0));
  ok([...x.now.data].join() === '7,8', `data as a list: ${x.now.data}`);
  // data from the host
  x = started(0x1016, [0xd052], Uint8Array.of(1, 0));
  rec(x, 0x08000002, 12); const head = hex(ram.slice(BUF, BUF + 12)); rec(x, 0x08000002, 2);
  ok(head === '0e0000000200161000000000' && hex(ram.slice(BUF, BUF + 2)) === '0100', `data from the host: ${head}`);
  const over = why(() => rec(x, 0x08000002, 1));
  x = started(0x94c5); x.message(0x08000018, UNKNOWN);
  ok(x.now.done && x.now.aborted === UNKNOWN && x.now.response === null, 'the abort');
  const announced = () => { const y = started(0x1001); rec(y, 0x08000004, 12, container(DATA, 0x1001, 0, new Uint8Array(4)).subarray(0, 12)); return y; };
  const padded = new Uint8Array(64); padded.set(resp(OK, 0));
  const refused = [[over, /1 bytes asked of the host, which has 0/], [why(() => open().message(0x08000001, ARG)), /no operation under way/],
    [why(() => { const y = open(); y.begin(0x1001); answer(y, resp(OK, 0)); }), /a response of 12 bytes.*command\)/], [why(() => rec(started(0x1001), 0x08000001, 64)), /the command read again/],
    [why(() => rec(started(0x100c), 0x08000002, 12)), /has no data/], [why(() => rec(announced(), 0x08000004, 5, new Uint8Array(5))), /5 bytes of data, 4 announced/],
    [why(() => answer(announced(), resp(OK, 0))), /after 0 of 4 bytes/], [why(() => answer(started(0x1002), resp(OK, 1))), /"transaction":1/],
    [why(() => answer(started(0x1002), padded)), /a response of 64 bytes/], [why(() => started(0x1002).message(0x08000020, ARG)), /does not take/]];
  ok(refused.every(([m, re]) => re.test(m)), `refused: ${refused.filter(([m, re]) => !re.test(m)).map((r) => r.join(' for ')).join(' | ')}`);
  return t;
}

// a session with RAW/Control chosen and the host connected; also test_tether.mjs's and test_ptppicture.mjs's
export async function open({ camc = true, fadd = camc, view = true, card = true, mutant = undefined } = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, card: 'off', nvram: 'off', usb: 'host', ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, body = BODIES[MODEL], host = s.ptp_host_install({ camc, fadd, view });
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  // idles until cond() holds, `ms` of lab time at most; true when it does
  const until = (cond, ms) => { for (const to = lab.lab_time() + ms * 1e6; !cond() && lab.lab_time() < to;) idle(50); return cond(); };
  const press = (id) => { for (const action of ['down', 'up']) { const r = pl.run_input({ type: 'key', id, action }); if (r.error) throw new Error(`${id}: ${r.error}`); } };
  if (!card) { pl.run_input({ type: 'card', action: 'remove' }); idle(1500); }
  const plug = pl.run_input({ type: 'usb', action: 'plug' });
  if (plug.error) throw new Error(plug.error);
  idle(300);
  for (let k = 0; k < body.downs; k++) press('down');
  press('ok');
  if (!until(() => s.usb_dev.dev.info().running, 5000)) throw new Error('the USB controller was not started');
  host.connect();
  const word16 = (v) => Uint8Array.of(v & 255, v >>> 8);
  const control = (v) => host.transact(0x1016, [0xd052], { data: word16(v) }).response;
  const get = (p) => { const r = host.transact(0x1015, [p]); return `${h(r.response)}:${[...r.data ?? []].join()}`; };
  // the shooting state's reports: event c108 names property d084 with its value
  const states = () => host.events.filter((e) => e.code === 0xc108 && e.params[0] === 0xd084).map((e) => e.params[1]);
  return { pl, s, lab, host, idle, until, control, get, states, body, MODEL, word16 };
}
// E143 (disassembly notation, D; 4.10.11): the application's post, the reader of the shutter's codes and its result,
// the event table's lookup and its result, the shooting control's answer word, the live view's free buffer and publish
const POST = 0x50025088, TAKES = 0x50af92b1, TAKEN = 0x50af92e6, FOUND = 0x50b796e6, ANSWER = 0xa320c67c, LV_FREE = 0x51885045, LV_PUBLISH = 0x51885082;

export async function ptpHostSession() {
  const t = tester(), { ok } = t, x = await open({ view: false }), { pl, s, lab, host, idle, until, control, get, states, body, MODEL } = x, tag = `PTP host (${MODEL})`, dev = s.usb_dev.dev;
  const posts = [], taken = [], found = [];
  if (MODEL === 'E143') {
    let code = 0;
    lab.observe(POST, (l, r) => posts.push(r.d0 >>> 0), 'test: the application\'s posts');
    lab.observe(TAKES, (l, r) => { code = r.d0 >>> 0; }, 'test: a code offered to the shutter\'s reader');
    lab.observe(TAKEN, (l, r) => { if (code >>> 4 === 0x041b002) taken.push(`${h(code)}:${r.d2}`); }, 'test: what it answers');
    lab.observe(FOUND, (l, r) => { if (r.d3 >>> 4 === 0x041b002) found.push(`${h(r.d3)}:${r.d2}`); }, 'test: the event table\'s lookup');
  }
  const doc = s.usb_host_doc();
  ok(doc.choice === 'RAW/Control' && /S-PTPHOST/.test(doc.end), `${tag}: the status: ${JSON.stringify(doc)}`);
  const { deviceInfo } = await import('../src/lab/ptphost.mjs');
  const di = host.transact(0x1001), d = deviceInfo(di.data), counts = [d.operations, d.events, d.properties].map((l) => l.length);
  ok(di.response === OK && counts.join() === [body.operations, body.events, body.properties].join() && d.model === body.name, `${tag}: GetDeviceInfo: ${h(di.response)}, ${counts} operations, events, properties of ${d.model}`);
  ok(host.transact(0x1004).response === 0x2003, `${tag}: GetStorageIDs before OpenSession is refused`);
  ok(host.transact(0x1002, [1]).response === OK && (MODEL !== 'E143' || posts.includes(0x040d00b2)), `${tag}: OpenSession, its event to the application: ${posts.map(h)}`);
  const un = host.transact(0x100c, [0, 0], { data: new Uint8Array(70) }), no = host.transact(0x94c5);
  ok(un.response === UNKNOWN && !d.operations.includes(0x100c), `${tag}: SendObjectInfo is unknown: ${h(un.response ?? 0)}`);
  ok(no.response === null && no.aborted === UNKNOWN, `${tag}: 94c5 is stalled with 0x2005: ${JSON.stringify(no)}`);

  if (body.control) {
    ok(get(0xd052) === '0x2001:2,0' && get(0xd06d) === '0x2001:0,0,0,0', `${tag}: D052 is 2, D06D 0`);
    const none = host.transact(0x9484), t0 = lab.lab_time(), set = control(1);
    ok(none.response === OK && none.params[0] === 1 && none.data.length === 0, `${tag}: no live view picture yet: ${JSON.stringify(none)}`);
    ok(set === OK && host.camc_sends.includes(3) && until(() => states().includes(7), 3000), `${tag}: D052 = 1: ${h(set)}, commands ${host.camc_sends}, states ${states()}`);
    if (MODEL === 'E143') {
      const at = (lab.lab_time() - t0) / 1e6;
      ok(posts.includes(0x041b0022) && lab.sim.u32(ANSWER) === 1 && at < 5000, `${tag}: the application's event 0x041b0022 and its answer ${lab.sim.u32(ANSWER)} within ${at} ms`);
      const jpeg = (size, fill) => { const b = new Uint8Array(size).fill(fill), to = lab.call(LV_FREE, {}, null, null, 2000000).d0 >>> 0; b.set([0xff, 0xd8]); lab.sim.write(to, b); lab.call(LV_PUBLISH, { d0: to, d1: size, a0: 0 }, null, null, 2000000); return to; };
      const bufs = [jpeg(1000, 0x11), jpeg(1500, 0x22)], one = host.transact(0x9484), two = host.transact(0x9484);
      ok(bufs.every(Boolean) && bufs[0] !== bufs[1] && one.data.length > 1500 && one.data.subarray(2, 1500).every((v) => v === 0x22) && two.data.length === 0 && two.params[0] === 1,
        `${tag}: the live view gives the newer picture once: ${bufs.map(h)}, ${one.data.length} and ${two.data.length} bytes`);
    }
    const release = (v) => host.transact(0x9481, [v]).response;
    const half = release(1), focus = until(() => states().includes(2), 3000), full = release(2), shot = until(() => states().includes(6), 5000);
    ok(half === OK && focus && full === OK && shot, `${tag}: 9481 with 1 then 2 runs the release to state 6: ${h(half)}, ${h(full)}, states ${states()}`);
    // both codes are the shutter's (0x50d7e6a1); the event table is asked for the first only, so event 240 is not
    // raised. The body's own button does the same: 0x02000100 gives event 44, 0x02000101 is never looked up (X)
    if (MODEL === 'E143') ok(taken.join() === '0x41b0024:1,0x41b0026:1' && found.join() === '0x41b0024:238', `${tag}: both presses are taken as the shutter's, the half press raises event 238: ${taken}; ${found}`);
    const off = release(4);
    idle(600);
    ok(off === OK && control(2) === OK && until(() => get(0xd052) === '0x2001:2,0', 3000), `${tag}: the full press released, D052 = 2 again`);
  } else {
    const r = host.transact(0x9481, [1]);
    ok(r.aborted === UNKNOWN && host.transact(0x1015, [0xd052]).response === NOT_SUPPORTED && control(1) === NOT_SUPPORTED && !host.camc_sends.length, `${tag}: no shooting control: ${JSON.stringify(r)}`);
  }
  idle(20000);
  const used = pl.stand_ins_in_use();
  ok(dev.info().starts === 1 && !dev.errors.length, `${tag}: connected, the camera does not restart its controller: ${JSON.stringify(dev.info())}`);
  ok(LABELS.every((l) => used.includes(l)), `${tag}: the labels: ${LABELS.filter((l) => !used.includes(l))} missing`);
  ok(host.transact(0x1003).response === OK, `${tag}: CloseSession`);
  pl.power('off');
  const rec = pl.run_input({ type: 'usb', action: 'unplug' });
  ok(!rec.error && rec.power_off && pl.session === null && !dev.running && !dev.errors.length, `${tag}: the lever's off and the unplug power the camera off: ${rec.error ?? ''}`);
  return t;
}

export async function ptpNoCamcSession() {
  const t = tester(), { ok } = t, { pl, lab, host, idle, control, get, states, MODEL } = await open({ camc: false }), posts = [];
  lab.observe(POST, (l, r) => posts.push(r.d0 >>> 0), 'test: the application\'s posts');
  // the host reaches the camera: the session opens, and D052, TPC_CAMC's, is refused as not supported (X; the session
  // above reads 2 there)
  const opened = host.transact(0x1002, [1]).response, before = get(0xd052), refused = `${h(NOT_SUPPORTED)}:`;
  ok(opened === OK && posts.includes(0x040d00b2) && before === refused, `without TPC_CAMC (${MODEL}): OpenSession ${h(opened)}, D052 ${before}, ${posts.map(h)}`);
  // (the set is answered with the response code 0, X)
  const end = control(1);
  idle(1500);
  ok(end === 0 && !posts.includes(0x041b0022) && !states().length && !pl.stand_ins_in_use().includes('H-CAMCSTART'), `without TPC_CAMC (${MODEL}): D052 = 1 (${h(end)}) starts nothing: ${posts.map(h)}`);
  pl.close_session();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2);
  const parts = [['units', ptpHostUnits], ['session', ptpHostSession], ['nocamc', ptpNoCamcSession]];
  const { partNamed } = await import('./testrun.mjs');
  partNamed(which, parts.map(([name]) => name));
  let checks = 0, bad = [];
  for (const [name, fn] of parts) {
    if (which.length && !which.includes(name)) continue;
    const r = await fn();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const b of bad) console.log('FAIL', b);
  console.log(`${checks - bad.length}/${checks} ok`);
  process.exit(bad.length ? 1 : 0);
}
