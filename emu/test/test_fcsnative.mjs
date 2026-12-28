// The phase AF's own task FCS_IP on the lab's frames, --af native (src/lab/afnative.mjs, src/dev/pfc.mjs,
// src/lab/lensmcu.mjs; docs/hle-gaps/4.4.md 4.4.25):
//   fcsUnits     (firmware-free) S-PFC's registers: the go, the end and its interrupt, the write-1-to-clear status, the
//                records zero, a second block all zero, and what is refused by name (an unknown offset, a go without a
//                block, one that accumulates, one of another form, a second block with a value); S-AFMAP's three
//                numbers of a defocus, in 16 bits at its own sign, and the job's descriptor; the scene's focus state by
//                the report's status; the closest distances the lens reports; the lens's drive in step with the frames
//                (60 80): its two modes with a target, the stop, and those not decoded
//   fcsSession   (firmware, the body of OM_EMU_MODEL) one session in C-AF before a chart: the through image's ranging
//                runs; S1 focuses it, and with S1 held the lens follows it nearer, farther and as it comes slowly; S1
//                again at 10 m, a picture at S2 in focus, one at S1 and S2 at once not marked out of focus; near
//                subjects, and from far inside the range to infinity; a grey card gives no focus, and no error of the
//                lens's drives is logged. On E143 the three numbers against 0x5094cb71, 0x50934215 and 0x5094e0ba
//                themselves. The 300 mm lens at 5 m and 3 m; its first AF that ends far from focus, S1 held, follows or
//                stops by name.
//                The controls, each of which must fail to follow: no lens data (exchange), the driver not in step
//                (follow), the defocus turned round (sign), a lens that does not move (stuck), a correlator that never
//                ends (hang: the firmware's next go, after its wait of 30 ms, is refused and stops the session)
//   node emu/test/test_fcsnative.mjs [--units]       (OM_EMU_MODEL: E143, E146 or E147)
process.env.OM_EMU_CARD ??= 'off';

const tester = () => { const t = { bad: [], checks: 0 }; t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); }; return t; };
const J = JSON.stringify;
export const FCS_BODIES = ['E143', 'E146', 'E147'];
export const FCS_STAND_INS = ['H-FCSTASKS', 'H-AFFRAME', 'H-AFLENS', 'H-AFSYNC', 'A-AFFRAME-1', 'S-PFC', 'A-PFC-1', 'A-PFC-2', 'S-AFMAP', 'A-AFMAP-1'];

export async function fcsUnits() {
  const t = tester(), { ok } = t;
  const { PhaseCorrelator, pfcBlock, address, PFC_RUN_NS } = await import('../src/dev/pfc.mjs'), { BUS } = await import('../src/core/mem.mjs');
  // the unit on a bus of its own: 64 KB at 0
  const unit = () => {
    const mem = new Uint8Array(0x10000).fill(0xa5), lines = [], sources = [], said = [];
    const clock = { t: 0, add: (s) => sources.push(s) }, intc = { drive: () => 0, setLine: (n, on) => lines.push([n, on]) };
    const bus = { span: (a, n) => a + n <= mem.length, read: (a, b) => b.set(mem.subarray(a, a + b.length)), write: (a, b) => mem.set(b, a) };
    const c = new PhaseCorrelator({ stderr: (s) => said.push(s) }, clock, intc, bus, { base: 0x9BF00000, irq: 281 }), lens = { units: [{ base: 0x9BF00000, words: new Map([[0x68, 7]]) }] };
    c.connect(lens);
    const block = (at, words) => { mem.fill(0, at, at + 1024); const v = new DataView(mem.buffer); for (const [o, x] of words) v.setUint32(at + o, x, true); };
    const go = (value) => { try { c.write(0x10, value, 4, false); return null; } catch (e) { if (e !== BUS) throw e; return said.at(-1); } };
    const until = (ns) => { while (sources[0].next() <= ns) { clock.t = sources[0].next(); sources[0].fire(); } clock.t = ns; };
    return { c, mem, lines, block, go, until, said, dev: lens.units[0].device };
  };
  const code = (a) => a >>> 7 << 3, GOOD = [[76, 3 | 2 << 8], [992, code(0x4000)], [1004, 2], [1008, 8], [1012, 1]];
  {
    const u = unit();
    ok(address(code(0x12380)) === 0x12380 && u.dev.read(0x68, 4) === 7, 'an address in the unit\'s code, and the lens path\'s words kept at connect');
    u.block(0x1000, GOOD); u.c.write(0x08, 3, 4); u.c.write(0x14, code(0x1000), 4);
    ok(u.go(5) === null && u.c.status === 0 && u.mem[0x4000] === 0xa5, 'a go: runs, nothing written yet');
    ok(/while a run is in progress/.test(u.go(5)), 'a second go in a run is refused');
    u.until(PFC_RUN_NS - 1);
    ok(u.c.status === 0, 'no end before its time');
    u.until(PFC_RUN_NS);
    const zero = (at) => u.mem.subarray(at, at + 128).every((x) => x === 0);
    ok(u.c.read(0x04, 4) === 1 && J(u.lines.at(-1)) === J([281, true]) && [0, 256, 512, 1024, 1280, 1536].every((o) => zero(0x4000 + o)) && u.mem[0x4080] === 0xa5 && u.mem[0x4300] === 0xa5, 'the end: the status, IRQ 281 and six zero records in their places alone');
    u.c.write(0x04, 2, 4);
    ok(u.c.read(0x04, 4) === 1, 'the status: another bit written leaves it');
    u.c.write(0x04, 1, 4);
    ok(u.c.read(0x04, 4) === 0 && J(u.lines.at(-1)) === J([281, false]), 'written 1, it clears and the line drops');
    u.block(0x2000, []); u.c.write(0x1c, code(0x2000), 4);
    ok(u.go(0x15) === null, 'a second block of zeros asks for nothing'); u.until(3 * PFC_RUN_NS);
    u.block(0x2000, [[76, 1]]);
    ok(/not all zero/.test(u.go(0x15)), 'a second block with a value is refused');
    u.c.hang = true;
    ok(u.go(5) === null, 'the control hang: a go'); u.until(1e9);
    ok(u.c.pending !== null, 'and no end');
  }
  for (const [what, value, words, want] of [['a go without the first block', 1, GOOD, /without the first block/], ['accumulation', 5, [...GOOD, [48, 1 << 12]], /accumulates/],
    ['no rows', 5, [[76, 3], ...GOOD.slice(1)], /not the form read/], ['records that overlap', 5, [...GOOD.slice(0, 2), [1004, 1], [1008, 1], [1012, 2]], /not the form read/],
    ['records past the memory', 5, [GOOD[0], [992, code(0xff80)], ...GOOD.slice(2)], /not in the bus's memory/]]) {
    const u = unit();
    u.block(0x1000, words); u.c.write(0x14, code(0x1000), 4);
    const got = u.go(value);
    ok(want.test(got ?? '') && u.c.runs === 0, `${what}: refused by name, ${got}`);
  }
  {
    const u = unit(), refused = (f) => { try { f(); return false; } catch (e) { return e === BUS; } };
    ok(refused(() => u.c.read(0x0c, 4)) && refused(() => u.c.write(0x424, 1, 4)) && refused(() => u.c.read(0x04, 2)) && refused(() => u.c.write(0x04, 1, 4, true)), 'an unknown offset, another width and a debugger\'s write are refused');
    ok(pfcBlock(new Uint8Array(1024)).includes('not the form read'), 'an empty block is not the form read');
  }
  // S-AFMAP
  const { defocus, descriptor, DESCRIPTOR_AT } = await import('../src/lab/afnative.mjs');
  for (const f256 of [718, 1434, 2816]) for (const dadb of [1, 14, 100]) for (const p of [0, 1, 40, 431, -40, -431]) {
    const x = defocus(p, f256, dadb);
    ok(Math.abs(x.pulses - p) <= Math.max(1, dadb / 16) && (x.d === 0 ? Math.abs(p * f256 / (50 * dadb)) <= 0.5 : Math.sign(x.d) === Math.sign(p)), `${p} pulses at F256 ${f256}, dadb ${dadb}: ${J(x)}`);
  }
  // the word is 16 bits as d is (0x50934215's movhu): a larger defocus keeps its sign in all three
  for (const f256 of [718, 1024, 1434, 1562, 2816]) for (const dadb of [1, 14, 100]) for (const p of [1e4, -1e4, 1e7, -1e7]) {
    const x = defocus(p, f256, dadb);
    ok([x.d, x.word].every((v) => v === v << 16 >> 16) && [x.d, x.word, x.pulses].every((v) => Math.sign(v) === Math.sign(p)), `${p} pulses at F256 ${f256}, dadb ${dadb}, in 16 bits at its own sign: ${J(x)}`);
  }
  ok(defocus(1e7, 1434, 14).d === 29365 && defocus(-1e7, 2816, 14).d === -32000, 'the cut: by the word at F5.6, by d at F11');
  // the scene's focus state by the report's status: a stopped AF (9991) and a target not confirmed yet (9992) are none
  const { AfNative } = await import('../src/lab/afnative.mjs');
  for (const [status, want] of [[0, 'ok'], [9990, 'ng'], [9984, 'ng'], [9991, 'idle'], [9992, 'idle']]) {
    const scene = { liveview: true, af: 'idle' }, a = Object.assign(Object.create(AfNative.prototype), { reports: [], log: [], current: () => 'FCS_IP' });
    a.s = { scene, camapp: { af_native() {} }, lab: { lab_time: () => 0, sim: { read: () => Uint8Array.of(status & 255, status >> 8, 0, 0) } } };
    a.reported({ a0: 0 });
    ok(scene.af === want, `a report of status ${status}: the scene's AF ${scene.af}, not ${want}`);
  }
  const win = new Uint8Array(DESCRIPTOR_AT + 304), dv = new DataView(win.buffer), put = (o, v) => dv.setUint32(DESCRIPTOR_AT + o, v, true);
  for (const [o, v] of [[0, 1], [8, 5], [20, 39], [24, 53], [28, 5], [32, 33], [40, 52], [176, 74], [180, 16], [184, 1434], [192, 14], [204, 0xAA001000], [256, 0x62EC0000]]) put(o, v);
  const n = descriptor(win), throws = (o, v) => { const old = dv.getUint32(DESCRIPTOR_AT + o, true); put(o, v); try { descriptor(win); return false; } catch (e) { return /not the form read/.test(e.message); } finally { put(o, old); } };
  ok(n.v === 1 && n.stage === 5 && n.columns === 39 && n.rows === 53 && J(n.area) === J([5, 33, 0, 52]) && n.out[0] === 0xAA001000 && n.class_at === 0x62EC0000, `job 0's descriptor: ${J(n)}`);
  ok(throws(176, 73) && throws(180, 0) && throws(8, 6) && throws(20, 78) && throws(184, 0) && throws(192, 0), 'a descriptor of another form is refused');
  // S-LENSMCU's 60 80
  const { LensMcu } = await import('../src/lab/lensmcu.mjs'), { lensOf } = await import('../src/lab/lenses.mjs'), m = new LensMcu(lensOf());
  m.setFocal(25);
  // the characteristics' last column of the zoom steps, the closest distance in mm (record +1178): 5 f
  const steps = m.lens.zoom.length, c3 = m.frame({ cls: 0xc3, code: 0xf0, p1: 0, p2: 0, tx: new Uint8Array(0), mode: 0, count: 0, dma: true }), near = m.lens.zoom.map((_, i) => c3[66 + 14 * steps + 2 * i] | c3[67 + 14 * steps + 2 * i] << 8);
  ok(J(near) === J(m.lens.zoom.map((f) => Math.round(5 * f))) && Math.abs(m.positionOf(m.closest_mm() / 1000) - m.near()) <= 1, `the closest distances ${J(near)}, the near end at 25 mm ${m.near()}`);
  const drive = (p1, tx, p2 = 0xfe) => { try { return m.frame({ cls: 0x60, code: 0x80, p1, p2, tx: Uint8Array.from(tx), mode: 9761, count: 0, dma: false }); } catch (e) { return e.message; } }, to = (v, more) => [0, 0, 0, 0, 0, 0, v & 255, v >> 8 & 255, ...more];
  ok(drive(0x24, to(316, [1, 0])) === null && m.position === 316, `mode 4 to 316: ${m.position}`);
  ok(drive(0x23, to(210, [1])) === null && m.position === 210, `mode 3 to 210: ${m.position}`);
  ok(drive(0x03, to(400, [1, 0])) === null && m.position === 400, `mode 3 in the older protocol's ten bytes: ${m.position}`);
  ok(drive(0xff, new Array(10).fill(0)) === null && m.position === 400, 'the stop leaves the lens where it is');
  for (const [p1, tx, p2, what] of [[0x25, to(9, [1])], [0x24, to(9, [1])], [0x24, to(9, [1, 0]), 3], [0xff, to(1, [0, 0])]].map((x) => [...x.slice(0, 2), x[2] ?? 0xfe, x])) ok(/no answer for the frame/.test(drive(p1, tx, p2)) && m.position === 400, `not decoded, refused: ${J(what)}`);
  ok(/outside the lens's range/.test(drive(0x24, to(-1, [0, 0]))) && m.position === 400, 'a target outside the range is refused');
  return t;
}

// one session in C-AF before a chart 3 m away; setting: MODE_FOCUS by the super control panel's focus cell and the dial
const C_AF = 1, CHART_M = 3;
export async function open(opts = {}, moves = []) {
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ settle: 600, af: 'native', ...opts });
  // (0x0f82e000, printed by the AF library for a drive that failed or a pattern it does not know: taken as it comes, as
  // the list keeps the newest 2000 errors, eleven seconds of the live view's)
  const failed = new Set();
  const step = (t) => { const r = s.step(t); for (const e of s.player.session?.lab.kernel.errors ?? []) if (e[0] >>> 0 === 0x0F82E000) failed.add(e); if (!r.ok) throw new Error(`${t}: ${String(r.error).slice(0, 600)}`); return r; };
  for (const t of ['scene:on', 'scene:preset=chart', ...moves, 'wait:500', 'ok', 'wait:300', 'down', 'wait:200']) step(t);
  const mode = () => step('setting:MODE_FOCUS').setting?.value;
  for (let k = 0; k < 6 && mode() !== C_AF; k++) { step('main_dial:+1'); step('wait:500'); }
  if (mode() !== C_AF) throw new Error(`MODE_FOCUS is ${mode()}, not C-AF`);
  step('ok'); step('wait:500');
  const p = s.player.session, layer = p.scene.layers[0], { mcu } = p.lens, ms = () => p.lab.lab_time() / 1e6;
  // waits, 50 ms of lab time a turn and `limit` ms at most, until cond(); whether it came
  const until = (cond, limit = 1500) => { for (const end = ms() + limit; !cond() && ms() < end;) step('wait:50'); return cond(); };
  const at = (m, off = 2) => Math.abs(mcu.position - mcu.positionOf(m)) <= off;
  const newest = () => p.af.reports.at(-1), seen = () => `at ${mcu.position} for ${mcu.positionOf(layer.depth_m)}, ${JSON.stringify(newest() ?? null)}`;
  return { s, p, af: p.af, layer, mcu, step, until, at, newest, seen, ms, failed };
}

export async function fcsSession() {
  const t = tester();
  const { MODEL } = await import('../src/fw/model.mjs'), ok = (cond, what) => t.ok(cond, `${MODEL}: ${what}`);
  if (!FCS_BODIES.includes(MODEL)) { ok(false, `not a body of this test (${FCS_BODIES.join(', ')})`); return t; }
  const { STAND_INS } = await import('../src/lab/playui.mjs');
  let x = null;
  try {
    x = await open();
    const { s, p, af, layer, step, until, at, newest, seen } = x, took = () => af.taken.map((c) => c.command.toString(16)).join(' ');
    ok(af.taken.length > 0 && af.taken.every((c) => c.command === 0x1700) && af.jobs > 0 && !af.reports.length, `before S1 the through image's ranging alone, with no report: ${took()}, ${af.jobs} jobs`);
    const used = s.player.stand_ins_in_use();
    ok(FCS_STAND_INS.every((k) => used.includes(k) && STAND_INS[k]), `its stand-ins in the list, each with a row: ${FCS_STAND_INS.filter((k) => !used.includes(k) || !STAND_INS[k])}`);
    let from = af.taken.length;
    const n0 = af.frames;
    step('s1:down');
    ok(until(() => at(CHART_M) && newest()?.status === 0), `S1: the chart at ${CHART_M} m in focus: ${seen()}`);
    ok(until(() => af.taken.length >= from + 2) && J(af.taken.slice(from, from + 2).map((c) => c.command)) === J([0x1200, 0x1202]), `C-AF's first AF, then its following: ${took()}`);
    // the subject moves with S1 held: nearer, farther, and slowly nearer (a small defocus, below 128 in the AF's words,
    // is in focus and gives no drive, 0x50960a68: the lens may stay some pulses off)
    const moved = (m) => { const now = p.lab.lab_time(); layer.depth_m = m; return until(() => at(m) && newest().status === 0 && newest().t_ns > now); };
    ok(moved(1), `the following, from ${CHART_M} m to 1 m: ${seen()}`);
    ok(moved(3), `and back to 3 m: ${seen()}`);
    const far = [];
    for (let k = 1; k <= 20; k++) { layer.depth_m = 3 - 0.05 * k; step('wait:50'); far.push(Math.abs(x.mcu.position - x.mcu.positionOf(layer.depth_m))); }
    ok(Math.max(...far) < 40 && until(() => at(2, 12) && newest().status === 0), `it comes to 2 m at 1 m/s: at most ${Math.max(...far)} pulses behind, then ${seen()}`);
    step('s1:up'); step('wait:300');
    ok(!af.request || af.taken.at(-1).command === 0x1700, `S1 up: the following ends: ${took()}`);
    layer.depth_m = 10;
    step('s1:down');
    ok(until(() => at(10) && newest().status === 0), `S1 again, at 10 m: ${seen()}`);
    const shots = p.scene.captures.length, first = newest().t_ns;
    ok(until(() => newest().t_ns > first && newest().told === 0 && newest().status === 0), `the following's own report: ${seen()}`);
    step('s2:down'); step('wait:400'); step('s2:up'); step('s1:up'); step('wait:800');
    const c = p.scene.captures[shots];
    ok(p.scene.captures.length === shots + 1 && c.af === 'ok' && Math.abs(c.focus_m - 10) < 0.5, `S2: one picture in focus: ${J(p.scene.captures.slice(shots).map((q) => [q.focus_m, q.af]))}`);
    // S1 and S2 at once: the stopped AF's report is no "not in focus" (4.4.25), and the lens is where it was asked
    const quick = p.scene.captures.length;
    step('s1:down'); step('s2:down'); step('wait:400'); step('s2:up'); step('s1:up'); step('wait:800');
    ok(p.scene.captures.length === quick + 1 && at(10) && p.scene.captures[quick].af !== 'ng', `S1 and S2 at once: ${J(p.scene.captures.slice(quick).map((q) => [q.focus_m, q.af]))}, ${seen()}`);
    // near subjects, up to the lens's closest distance (0x5094e4f8), then one from there to infinity
    for (const m of [0.5, 0.3]) {
      layer.depth_m = m;
      const now = p.lab.lab_time();
      step('s1:down');
      ok(until(() => at(m) && newest().status === 0 && newest().t_ns > now), `S1 at ${m} m: ${seen()}`);
      if (m === 0.5) ok(moved(3) && moved(0.5), `the following from 0.5 m to 3 m and back: ${seen()}`);
      step('s1:up'); step('wait:300');
    }
    // a defocus past the word's 16 bits (-34999): the lens goes the right way (-1 would ask for a place beyond its range)
    x.mcu.position = Math.round(0.7 * x.mcu.near()); layer.depth_m = 9000;
    step('s1:down');
    ok(until(() => at(9000) && newest().status === 0, 3000), `from ${Math.round(0.7 * x.mcu.near())} to infinity: ${seen()}`);
    step('s1:up'); step('wait:300');
    layer.depth_m = 10; step('s1:down');
    ok(until(() => at(10) && newest().status === 0), `and back at 10 m: ${seen()}`);
    step('s1:up'); step('wait:300');
    // nothing to range on
    layer.pattern = 'grey';
    const now = p.lab.lab_time(), was = x.mcu.position;
    step('s1:down'); step('wait:400'); step('s1:up'); step('wait:300');
    ok(newest().t_ns > now && newest().status !== 0 && p.scene.af !== 'ok' && x.mcu.position === was, `a grey card: not in focus, the lens where it was: ${seen()}`);
    layer.pattern = 'chart';
    ok(!x.failed.size && af.frames > n0, `no error of the AF library's: ${J([...x.failed].slice(0, 3))}`);
    if (MODEL === 'E143') await formulas(ok, p);
  } catch (e) { ok(false, `the session: ${e.stack?.slice(0, 900) ?? e}`); } finally { try { x?.s.close(); } catch { /* the failure above says it */ } }
  // a long lens: its near subjects, and a session whose first AF ends far from focus with S1 held, where the AF library
  // refuses every frame of the following (0x509137a7): stopped by name
  try {
    x = null; x = await open({ lens: 'olympus-300-4' });
    x.layer.depth_m = 5; x.step('s1:down');
    ok(x.until(() => x.at(5) && x.newest()?.status === 0, 3000), `the 300 mm at 5 m: ${x.seen()}`);
    x.layer.depth_m = 3;
    ok(x.until(() => x.at(3) && x.newest().status === 0, 3000), `and following to 3 m: ${x.seen()}`);
  } catch (e) { ok(false, `the 300 mm: ${e.stack?.slice(0, 600) ?? e}`); } finally { try { x?.s.close(); } catch { /* said above */ } }
  let ended = null;
  try {
    x = null; x = await open({ lens: 'olympus-300-4' });
    x.mcu.position = x.mcu.near(); x.layer.depth_m = 9000; x.step('s1:down');
    ended = x.until(() => x.at(9000), 4000) ? 'followed' : `no stop: ${x.seen()}, ${x.failed.size} errors of the AF library's`;
  } catch (e) { ended = String(e.message).slice(0, 400); } finally { try { x?.s.close(); } catch { /* stopped */ } }
  ok(/^followed$|H-AFFRAME: C-AF's following after a first AF that ended far from focus/.test(ended), `a first AF that ends far from focus, S1 held: it follows or stops by name: ${ended}`);
  // the controls: each in a session of its own, before the lens is asked to follow from 3 m to 1 m
  for (const [name, set] of [['exchange', (y) => { y.af.exchange = false; }], ['follow', (y) => { y.af.follow = false; }], ['sign', (y) => { y.af.sign = -1; }],
    ['stuck', (y) => { y.mcu.stuck = true; }], ['hang', (y) => { y.p.lab.sim.m.devices.pfc.hang = true; }]]) {
    let y = null, got = null;
    try {
      y = await open();
      y.step('s1:down');
      if (!y.until(() => y.at(CHART_M) && y.newest()?.status === 0)) throw new Error(`no focus before it: ${y.seen()}`);
      set(y);
      y.layer.depth_m = 1;
      got = y.until(() => y.at(1), 1000) ? 'followed' : `not followed: ${y.seen()}`;
    } catch (e) { got = `stopped: ${String(e.message).slice(0, 300)}`; } finally { try { y?.s.close(); } catch { /* a control may stop the machine */ } }
    ok(/^not followed/.test(got) || (name === 'hang' && /^stopped: .*0x9bf00010/.test(got)), `the control ${name}: ${got}`);
    if (process.env.FCS_VERBOSE) console.log(name, got);
  }
  return t;
}

// S-AFMAP's numbers against the AF library's own functions, which read F256 (0x5094efdf) and dadb (0x5094dadb): both
// are given here
async function formulas(ok, p) {
  const { defocus } = await import('../src/lab/afnative.mjs'), { lab } = p, now = { f256: 0, dadb: 0 }, given = { on: true };
  for (const [at, k] of [[0x5094EFDF, 'f256'], [0x5094DADB, 'dadb']]) lab.hook(at, (h, r) => (given.on ? h.finish(r, { d0: now[k] }) : lab.passthrough(r)), `test: ${k}`);
  const s16 = (v) => v << 16 >> 16, off = [];
  let n = 0;
  for (const f256 of [718, 1434]) for (const dadb of [1, 14, 100]) for (const want of [0, 3, 40, 431, -3, -40, -431]) {
    Object.assign(now, { f256, dadb });
    const m = defocus(want, f256, dadb), d = { d0: m.d & 0xFFFF };
    const pulses = lab.call(0x5094CB71, d).d0 | 0;
    lab.call(0x50934215, d);
    const b = lab.sim.read(0x62EC22B0, 2), word = s16(b[0] | b[1] << 8);
    n += 1;
    if (s16(pulses) !== s16(m.pulses) || word !== s16(m.word)) off.push([f256, dadb, m, word, pulses]);
  }
  given.on = false;
  ok(n === 42 && !off.length, `the word and the pulses of a defocus are 0x50934215's and 0x5094cb71's: ${J(off.slice(0, 4))}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = [['units', fcsUnits], ...(process.argv.includes('--units') ? [] : [['session', fcsSession]])];
  let bad = 0;
  for (const [name, run] of runs) {
    const r = await run();
    console.log(`the phase AF's own task, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
