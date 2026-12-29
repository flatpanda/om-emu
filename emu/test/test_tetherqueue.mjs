// More than one picture under a computer's shooting control (docs/hle-gaps/4.10.md 4.10.16), with the scripted PTP host
// of test_ptphost.mjs behind --usb host:
//   queueUnits()  (no firmware) rec.mjs reply_hook and host_done over a memory of its own: each reply goes to the run
//           whose shot its packet names, in any order; a reply for no awaited shot and one from another caller are
//           refused; the first picture ends once REC_FILE has answered it, the last also waits for both tasks; the
//           scripted host's link: gone with the controller, a new one counts its transactions from 0
//   the sessions (the body of OM_EMU_MODEL: E143 or E146), Rec View on (2 s) in all but `full`:
//   card     D0DC = 2: three pictures one after another, each: ObjectAdded, GetObject the card's file, 9485 the JPEG of
//            1024 x 768, and the rec view's element with the same picture
//   queue    D0DC = 1: three presses before the PC fetches any. C104 for the first alone; each fetched whole, its bytes
//            those REC_IMAGE made for that release and no other's; the next C104 and the application's request answered
//            only as the one before ends
//   burst    D0DC = 3, a sequential held for 600 ms: every frame to the PC and, equal, on the card, in their order
//   bracket  D0DC = 1, an AE bracket of three frames
//   slot2    D0DC = 1, the save slot 2: the JPEG and the element asked for with the form's bit 0x8000 as well
//   raw      D0DC = 1, RAW + JPEG twice: a JPEG, then an .ORF for each, and one answer for the two; then RAW alone, D0DC = 3
//   full     (E143, a control) a sequential held until REC_IMAGE gets no image buffer: refused by name
//   gone     the card taken out: the control ends (C105), the camera stops its controller, an operation is refused; the
//            row chosen again, a new link and the control once more
//   node emu/test/test_tetherqueue.mjs [units|card|queue|burst|bracket|slot2|raw|full|gone ...]   (OM_EMU_MODEL=E146 for the
//   OM-1 II)
import { showScene } from './testscene.mjs';
import { open } from './test_ptphost.mjs';

const h = (v) => '0x' + (v >>> 0).toString(16);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const OK = 0x2001, ADDED = 0xc102, FOR_PC = 0xc104, CONTROL_ENDED = 0xc105, VIEW_READY = 0xc101;
const RECVIEW = 19, QUALITY = 10, HQ = 1, RAW = 4, DRIVE = 3265, SEQUENTIAL = 11, AEBKT = 475, THREE_FRAMES = 4;   // setting ids and values
const equal = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

export async function queueUnits() {
  const t = tester(), { ok } = t;
  const { RecFile } = await import('../src/lab/rec.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { PtpHost, PtpTransport } = await import('../src/lab/ptphost.mjs');
  const why = (f) => { try { return String(f()); } catch (e) { return e.message; } };
  const FN = 0x50539000, FROM = 0x5053f000, IMAGE = 28, FILE = 27, mem = new Uint8Array(0x1000), v = new DataView(mem.buffer), hooks = new Map(), waits = new Set([IMAGE, FILE]);
  const P = { HandleTarget: 0, HeaderSize: 4, BuffAddr1: 8, BuffSize1: 12, ImgAspect: 16, Free: 17 };
  const lab = { hooks, hook: (a, fn) => hooks.set(runtime(a), fn), sim: { u32: (a) => v.getUint32(a, true), read: (a, n) => mem.slice(a, a + n) },
    nk: { state: (id) => (waits.has(id) ? 4 : 2), timed_waiters: () => [] } };
  const rec = Object.assign(Object.create(RecFile.prototype), { lab, R: { task: { id: FILE }, packet: { fields: P } }, image: { task: { id: IMAGE }, reply: { fn: FN, from: FROM } }, hosts: [], awaited: [] });
  const add = (shot) => { const run = { shot, reply: null, second: null, replied: null }; rec.awaited.push(run); rec.reply_hook(); rec.hosts.push({ run, finish: () => `end ${shot}` }); return run; };
  const reply = (shot, status = 0, from = FROM) => { const at = 0x100; v.setUint32(at, shot, true); v.setUint32(at + 12, 1000 + shot, true); hooks.get(runtime(FN))({ finish: () => {} }, { mdr: runtime(from), a0: at, d0: status }); };
  const [a, b, c] = [5, 6, 7].map(add);
  let noted = 0;
  b.replied = () => { noted = b.reply.size; };
  ok(rec.host === rec.hosts[0] && rec.host_done() === null, 'the first picture, unanswered, is held');
  reply(6, 1);
  ok(!a.reply && b.reply?.status === 1 && b.reply.size === 1006 && noted === 1006 && rec.host_done() === null, `the second's reply is the second's, the first stays held: ${JSON.stringify([a.reply, b.reply, noted])}`);
  ok(/for the shot 6, of which none is awaited \(5, 7\)/.test(why(() => reply(6))), `a second reply for a shot: ${why(() => reply(6))}`);
  ok(/only REC_FILE's/.test(why(() => reply(5, 0, FROM + 8))) && !a.reply, 'a reply from another caller');
  waits.delete(FILE);
  reply(5);
  ok(rec.host_done() === 'end 5' && rec.host_done() === 'end 6' && rec.host_done() === null && rec.host.run === c, 'both end while REC_FILE is at the third');
  reply(7);
  ok(!hooks.size && rec.host_done() === null, 'the last waits for REC_FILE\'s next receive, and the hook is gone');
  waits.add(FILE);
  ok(rec.host_done() === 'end 7' && rec.host === null, 'then it ends');

  // a multiple exposure's combination would take the reply a held picture waits for: refused, the hook as it was
  add(8);
  const held = hooks.get(runtime(FN)), sum = why(() => rec.multi_sum([16, 0, 4098, 0], 9, [{ id: 1 }, { id: 2 }]));
  ok(/combination of 2 frames in the shot 9 while REC_FILE holds 1 for the PC: not read/.test(sum) && hooks.get(runtime(FN)) === held, `a combination with a picture held: ${sum}`);
  reply(8);
  ok(rec.host_done() === 'end 8' && !/while REC_FILE holds/.test(why(() => rec.multi_sum([16, 0, 4098, 0], 9, [{ id: 1 }, { id: 2 }]))), 'and the held one ends; with none held it is not refused so');

  // the link
  const dev = { running: true }, host = Object.assign(Object.create(PtpHost.prototype), { usb: { dev }, linked: true, view: null, transport: new PtpTransport({}), lab: { lab_time: () => 0 }, session: { idle_slice: () => { dev.running = false; } }, queues: { PC_USB: 1 }, post: () => {} });
  host.transport.next = 4;
  const during = why(() => host.transact(0x1001)), after = why(() => host.transact(0x1001));
  ok(/stopped its USB controller before the answer \(command\)/.test(during) && /an operation before connect/.test(after), `the controller stopped in an operation: ${during} | ${after}`);
  host.linked = true; host.transport.now = null;
  ok(/0x1001: the camera has stopped its USB controller, the connection has ended/.test(why(() => host.transact(0x1001))) && !host.linked, 'and before one');
  host.connect.call(Object.assign(host, { usb: { dev: { running: true } } }));
  ok(host.linked && host.transport.now === null && host.transport.next === 0, 'a new link starts at transaction 0');
  return t;
}

// ---- the sessions
async function start(dest, { view = 20, set = null } = {}) {
  const x = await open(), { pl, s, lab, host, idle, until, control, states, word16 } = x, rec = s.storage.rec, ca = s.camapp;
  const made = pl.run_input({ type: 'scene', change: { liveview: true } });
  if (made.error) throw new Error(made.error);
  showScene(s, 'moving');                                                          // (each release its own picture)
  host.transact(0x1002, [1]);
  if (control(1) !== OK || !until(() => states().includes(7), 3000)) throw new Error('the shooting control did not start');
  until(() => lab.get(618) === 4, 5000);                                           // (the application's start of the control)
  s.step(`SET:${RECVIEW}=${view}`);
  await set?.(s);
  idle(500);
  const sent = host.transact(0x1016, [0xd0dc], { data: word16(dest) }).response;
  if (sent !== OK) throw new Error(`D0DC = ${dest}: ${h(sent)}`);
  idle(300);
  const send = (v, ms) => { const r = host.transact(0x9481, [v]).response; if (r !== OK) throw new Error(`9481(${v}): ${h(r)}`); idle(ms); };
  const shoot = (look = () => {}) => { send(1, 900); send(2, 1500); send(4, 300); send(5, 300); look(); idle(600); };
  const burst = (ms) => { send(1, 900); send(2, ms); send(6, 1500); };
  const events = (code) => host.events.filter((e) => e.code === code).map((e) => e.params[0]);
  // the images REC_IMAGE has made for the pictures that REC_FILE has, in its order
  const images = () => rec.hosts.map((p) => p.run.encodes.map((e) => Uint8Array.from(lab.sim.read(e.addr, e.size))));
  const info = () => { const { data: d } = host.transact(0x9495); if (!d.length) return null; const v = new DataView(d.buffer, d.byteOffset, d.length); return { type: v.getUint32(0, true), size: v.getUint32(8, true), id: v.getUint32(16, true), name: String.fromCharCode(...d.subarray(21, 21 + d[20])) }; };
  const fetch = () => { const i = info(); if (!i) return null; const { data } = host.transact(0x9493, [i.id, 0, i.size, 1]); idle(400); return { ...i, data }; };
  // the still record requests' tokens in their order, and those answered, in theirs
  const asked = () => ca.log.map(([k, l]) => k === 'takefree' && /still record request of token (0x[0-9a-f]+)/.exec(l)?.[1]).filter(Boolean);
  const answered = () => ca.log.map(([k, l]) => k === 'ack' && /\[0x[0-9a-f]+ (0x[0-9a-f]+) 0x00000010 /.exec(l)?.[1]).filter(Boolean);
  const end = () => { const r = control(2) === OK && until(() => events(CONTROL_ENDED).length > 0, 3000); pl.close_session(); return r; };
  return { ...x, rec, ca, send, shoot, burst, events, images, info, fetch, asked, answered, end };
}
// the mean Y of 32 x 24 cells of a plane (w x h, y(x, y)), and the mean difference of two such lists
function cells(w, hh, y) {
  const out = [];
  for (let j = 0; j < 24; j++) for (let i = 0; i < 32; i++) {
    let sum = 0, n = 0;
    for (let b = Math.floor(j * hh / 24); b < Math.floor((j + 1) * hh / 24); b++) for (let a = Math.floor(i * w / 32); a < Math.floor((i + 1) * w / 32); a++) { sum += y(a, b); n++; }
    out.push(sum / n);
  }
  return out;
}
const apart = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
async function jpegCells(bytes) {
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const { width, height, components: [Y] } = decodeJpeg(bytes);
  return { size: `${width}x${height}`, cells: cells(width, height, (a, b) => Y.samples[b * Y.width + a]) };
}
// The rec view's element as each request has it drawn: its cells, and whether the display shows it (IMG2) 100 ms later
async function watchView({ s, lab }) {
  const { MM_SIZE, DEVICE } = await import('../src/lab/display.mjs'), own = s.recview_image.bind(s), seen = [], IMG2 = 0x10;
  s.recview_image = (rq, picture) => {
    const r = own(rq, picture), [w, hh] = rq.size, out = lab.alloc(new Uint8Array(8), 4);
    lab.call(MM_SIZE, { d0: rq.handle, a0: out, a1: out + 2, d1: out + 4 });
    const b = lab.sim.read(out, 2), stride = 2 * (b[0] | b[1] << 8);
    const rows = Array.from({ length: hh }, (_, k) => { const row = new Uint8Array(2 * w); lab.sim.m.devices.bus.read(r.address + stride * (r.at[1] + k) + 2 * r.at[0], row); return row; });
    seen.push({ cells: cells(w, hh, (a, y) => rows[y][2 * a]), on: false });
    return r;
  };
  return { seen, look: () => { if (seen.length && lab.vsc.bank(DEVICE[s.device].channel, true).get('DMAEN') & IMG2) seen.at(-1).on = true; } };
}

export async function cardSession() {
  const t = tester(), { ok } = t, x = await start(2), { host, events, s, MODEL } = x, tag = `Rec View on, the card (${MODEL})`, views = [], files = [], screen = await watchView(x);
  for (const n of [1, 2, 3]) {
    const added = events(ADDED).length, ready = events(VIEW_READY).length;
    x.shoot(screen.look);
    const now = events(ADDED).slice(added), r = host.transact(0x9485), view = await jpegCells(r.data), file = host.transact(0x1009, [now.at(-1)]).data, shown = screen.seen[n - 1];
    ok(now.length === (n === 1 ? 3 : 1) && events(VIEW_READY).length === ready + 1 && view.size === '1024x768' && file.length === s.storage.files[n - 1]?.size, `${tag}, picture ${n}: C102 ${now}, C101 ${events(VIEW_READY).length - ready} times, ${view.size}, ${file?.length} bytes of ${JSON.stringify(s.storage.files[n - 1])}`);
    ok(shown?.on && apart(shown.cells, view.cells) < 1, `${tag}, picture ${n}: the screen's picture is the JPEG's, on the display ${shown?.on}: ${shown && apart(shown.cells, view.cells).toFixed(2)} apart`);
    views.push(view.cells); files.push((await jpegCells(file)).cells);
  }
  const d = views.map((a) => files.map((b) => apart(a, b)));
  ok(d.every((r, i) => r.every((v, j) => (i === j ? v < 0.5 : v > 1))), `${tag}: each JPEG shows its own picture: ${d.map((r) => r.map((v) => v.toFixed(2)))}`);
  ok(x.ca.recview_images === 3 && x.ca.recview_jpegs === 3 && x.end(), `${tag}: ${x.ca.recview_images} screen pictures and ${x.ca.recview_jpegs} JPEGs, the control's end`);
  return t;
}
// The pictures held, fetched one by one: each whole and its own, the next one's C104 and the request's answer with its
// end. files: RecordDevice names the card too
function drain(x, t, tag, want, files) {
  const { ok } = t, { rec, s } = x, made = x.images(), asked = x.asked(), n = made.length;
  ok(want(n) && x.events(FOR_PC).length === 1 && !x.answered().length && asked.length === n && new Set(asked).size === n && made.every((a, i) => made.every((b, j) => i === j || !equal(a[0], b[0]))), `${tag}: ${n} held, C104 ${x.events(FOR_PC).length} times, ${asked.length} asked and ${x.answered().length} answered`);
  made.forEach(([image], k) => {
    const got = x.fetch(), left = n - k - 1;
    ok(got && equal(got.data, image) && rec.hosts.length === left && x.events(FOR_PC).length === Math.min(n, k + 2) && x.answered().join() === asked.slice(0, k + 1).join(), `${tag}, picture ${k + 1}: ${got?.data.length} of ${image.length} bytes, ${got && equal(got.data, image) ? 'equal' : 'other'}; ${rec.hosts.length} held, C104 ${x.events(FOR_PC).length} times, answered ${x.answered()} of ${asked}`);
    if (!files) return;
    const f = s.storage.files[k], id = x.events(ADDED).at(-1), object = x.host.transact(0x1009, [id]).data;
    ok(s.storage.files.length === k + 1 && f.number === k + 1 && got.name === f.path.split('\\').pop().split('.')[0] && equal(object, image), `${tag}, picture ${k + 1}: ${got.name}, the card's ${f?.path}, C102 ${id} with ${object?.length} bytes`);
  });
  ok(x.info() === null && s.storage.files.length === (files ? n : 0), `${tag}: nothing left for the PC, ${s.storage.files.length} files`);
}
export async function queueSession() {
  const t = tester(), { ok } = t, x = await start(1), tag = `three presses, then the PC (${x.MODEL})`, views = [];
  for (let k = 0; k < 3; k++) { x.shoot(); views.push((await jpegCells(x.host.transact(0x9485).data)).cells); }
  const images = await Promise.all(x.images().map(([b]) => jpegCells(b))), d = views.map((a) => images.map((b) => apart(a, b.cells)));
  ok(d.length === 3 && d.every((r, i) => r.length === 3 && r.every((v, j) => (i === j ? v < 0.5 : v > 1))), `${tag}: 9485's JPEGs and the images held: ${d.map((r) => r.map((v) => v.toFixed(2)))}`);
  drain(x, t, tag, (n) => n === 3, false);
  x.shoot();                                                                       // and one more after an empty queue
  const [[image]] = x.images(), got = x.fetch();
  ok(got && equal(got.data, image) && !x.rec.host && x.end(), `${tag}: a fourth after them: ${got?.data.length} bytes`);
  return t;
}
export async function burstSession() {
  const { setGroup } = await import('./test_seqframes.mjs');
  const t = tester(), x = await start(3, { set: (s) => setGroup(s, DRIVE, SEQUENTIAL) }), tag = `a sequential for both (${x.MODEL})`;
  x.burst(600);
  drain(x, t, tag, (n) => n >= 3 && n < 10, true);
  t.ok(x.end(), `${tag}: the control's end`);
  return t;
}
export async function bracketSession() {
  const { setGroup } = await import('./test_seqframes.mjs');
  const t = tester(), x = await start(1, { set: (s) => setGroup(s, AEBKT, THREE_FRAMES) }), tag = `an AE bracket for the PC (${x.MODEL})`;
  x.burst(1500);
  drain(x, t, tag, (n) => n === 3, false);
  t.ok(x.end(), `${tag}: the control's end`);
  return t;
}
export async function slot2Session() {
  const t = tester(), { ok } = t, x = await start(1, { set: (s) => s.step('SET:1130=1') }), tag = `the save slot 2, a picture for the PC (${x.MODEL})`, forms = [];
  const { RECVIEW_REQUEST: R } = await import('../src/lab/camapp.mjs'), ask = x.ca.recview_request.bind(x.ca);
  x.ca.recview_request = (q, w, ...more) => { const r = ask(q, w, ...more); if (r) { const b = x.lab.sim.read((w[3] >>> 0) + R.form_at, 2); forms.push(b[0] | b[1] << 8); } return r; };
  x.shoot();
  const view = await jpegCells(x.host.transact(0x9485).data), image = await jpegCells(x.images()[0][0]);
  ok(forms.join() === String(R.jpeg | R.second) && view.size === '1024x768' && apart(view.cells, image.cells) < 0.5 && x.ca.recview_images === 1 && x.ca.recview_jpegs === 1, `${tag}: the form ${forms.map(h)}, ${view.size}, ${apart(view.cells, image.cells).toFixed(2)} apart, ${x.ca.recview_images} and ${x.ca.recview_jpegs}`);
  drain(x, t, tag, (n) => n === 1, false);
  ok(x.end(), `${tag}: the control's end`);
  return t;
}
export async function rawSession() {
  const t = tester(), { ok } = t, x = await start(1, { set: (s) => s.set_group(QUALITY, [HQ, 1]) }), { s, rec, host } = x, tag = `RAW + JPEG for the PC (${x.MODEL})`;
  x.shoot(); x.shoot();
  const [one, two] = x.images(), got = [];
  for (let k = 0; k < 4; k++) got.push({ ...x.fetch(), answered: x.answered().length, held: rec.hosts.length });
  // (each .ORF is read before it is fetched, the first two with the queue as it stood)
  const same = [one[0], one[1], two[0], two[1]].map((b, k) => got[k].size === (k % 2 ? got[k].data.length : b.length) && equal(got[k].data.subarray(0, b.length), b));
  ok(got.map((g) => g.type).join() === '5,2,5,2' && got.every((g) => g.data?.length === g.size) && got[1].size > 1e7 && String.fromCharCode(...got[1].data.subarray(0, 2)) === 'II' && same.every(Boolean), `${tag}: types ${got.map((g) => g.type)}, sizes ${got.map((g) => g.data?.length)}, the images' own ${same}`);
  ok(got.map((g) => g.answered).join() === '0,1,1,2' && got.map((g) => g.held).join() === '2,1,1,0' && x.events(FOR_PC).length === 4 && !s.storage.files.length, `${tag}: one answer for the two: ${got.map((g) => g.answered)}, held ${got.map((g) => g.held)}, C104 ${x.events(FOR_PC).length} times`);
  s.set_group(QUALITY, [RAW, 1]); x.idle(300);
  host.transact(0x1016, [0xd0dc], { data: x.word16(3) }); x.idle(300);
  x.shoot();
  const raw = x.fetch(), f = s.storage.files[0];
  ok(raw?.type === 2 && raw.data.length === raw.size && f?.size === raw.size && /\.ORF$/.test(f.path) && equal(host.transact(0x1009, [x.events(ADDED).at(-1)]).data, raw.data) && !rec.host && x.end(), `RAW for both (${x.MODEL}): ${raw?.data.length} bytes of type ${raw?.type}, ${JSON.stringify(f)}`);
  return t;
}
export async function fullSession() {
  const { setGroup } = await import('./test_seqframes.mjs');
  const t = tester(), x = await start(1, { view: 0, set: (s) => setGroup(s, DRIVE, SEQUENTIAL) });
  let why = 'taken';
  try { x.burst(4000); } catch (e) { why = e.message.split('\n')[0]; }
  const n = x.rec.hosts.length;
  t.ok(n > 3 && new RegExp(`has not made the picture of the shot ${n + 1} in 2000 ms with ${n} before it for the PC`).test(why), `a sequential with no fetch (${x.MODEL}): ${n} held, ${why}`);
  x.pl.close_session();
  return t;
}
export async function goneSession() {
  const t = tester(), { ok } = t, x = await start(1), { pl, s, host, idle, until, control, body, lab } = x, tag = `the card out (${x.MODEL})`;
  pl.run_input({ type: 'card', action: 'remove' });
  const ended = until(() => x.events(CONTROL_ENDED).length > 0 && !s.usb_dev.dev.info().running, 3000);
  let why = 'taken';
  try { host.transact(0x1001); } catch (e) { why = e.message.split('\n')[0]; }
  ok(ended && lab.state_names.get(lab.state()) === 'SS_USB/USB_MENU' && /the camera has stopped its USB controller, the connection has ended/.test(why), `${tag}: ended ${ended}, ${lab.state_names.get(lab.state())}, ${why}`);
  const press = (id) => { for (const action of ['down', 'up']) pl.run_input({ type: 'key', id, action }); };
  for (let k = 0; k < body.downs; k++) press('down');
  press('ok');
  const again = until(() => s.usb_dev.dev.info().running, 5000);
  host.connect();
  const r = [host.transact(0x1001), host.transact(0x1002, [1])].map((v) => v.response), on = control(1);
  idle(1000);
  ok(again && [...r, on].every((v) => v === OK), `${tag}: the row again ${again}, ${r.map(h)}, D052 = 1 ${h(on)}`);
  pl.close_session();
  return t;
}

export const TETHER_QUEUE = { units: queueUnits, card: cardSession, queue: queueSession, burst: burstSession, bracket: bracketSession, slot2: slot2Session, raw: rawSession, full: fullSession, gone: goneSession };
if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2);
  const { partNamed } = await import('./testrun.mjs');
  partNamed(which, Object.keys(TETHER_QUEUE));
  let checks = 0, bad = [];
  for (const [name, fn] of Object.entries(TETHER_QUEUE)) {
    if (which.length ? !which.includes(name) : name === 'full' && process.env.OM_EMU_MODEL === 'E146') continue;
    const r = await fn();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const b of bad) console.log('FAIL', b);
  console.log(`${checks - bad.length}/${checks} ok`);
  process.exit(bad.length ? 1 : 0);
}
