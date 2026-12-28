// A picture and the live view for the PC under its shooting control (S-RECREQ's RecordDevice, S-HOSTVIEW;
// docs/hle-gaps/4.10.md 4.10.14), over test_ptphost.mjs's scripted host:
//   ptpPictureUnits()  (no firmware) the two rules of src/fw/facts-tether.mjs over made-up code: what they read, the
//           other form of the control's test (E146's), and refused: no such code, it twice, a value of the setting that
//           two sizes give, a transfer that one of its three callers does not share
//   the sessions (the body of OM_EMU_MODEL: E143 or E146), each with one picture (the review JPEG that follows each on the
//   application's side: test_tether.mjs):
//   pc      9484 gives S-SCENE's frame in D06D's size, a new one at each request a frame later, in another size after
//           a set of D06D; none twice at once. D0DC = 1: C104(0), 9495 and 9493 in two pieces return REC_IMAGE's file
//           byte for byte, no file on the card, and the application's still record request is answered only then
//   cancel  D0DC = 1 and no card in the slot: the picture waits all the same, 9494 ends that with the status 0; no file
//   none    D0DC = 1 and a host that does nothing: after 60 s REC_FILE logs 0x1e08b003 and answers 1
//   both    D0DC = 3: C104(1), no limit to the wait, then the file, equal to what the PC read, and C102 for it with the
//           last piece, before the control's end (H-FADDSTART; two for its folders came with C104)
//   multi   D0DC = 1 and a Multiple Exposure of two frames (setting 266): its one file waits for the PC, and the
//           request is answered only after it was read
//   card    (control) the mutant pcrec-card: the picture of D0DC = 1 recorded on the card as before; no C104
//   rules   the rules on the body's own code (E147 too, which has no such control but the recorder's side)
//   node emu/test/test_ptppicture.mjs [units|rules|pc|cancel|none|both|multi|card ...]   (OM_EMU_MODEL=E146 for the
//   OM-1 II)
import { open } from './test_ptphost.mjs';

const h = (v) => '0x' + (v >>> 0).toString(16);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const OK = 0x2001, C102 = 0xc102, C104 = 0xc104, PIECE = 50000, TIMEOUT = 0x1e08b003, LIMIT_MS = 60000;
const equal = (a, b) => a.length === b.length && a.every((v, k) => v === b[k]);

// ---- the rules over made-up code
const BASE = 0x50000000, le16 = (v) => [v & 255, v >>> 8], le32 = (v) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
const FORMS = { record: 0x100, transfer: 0x900, view: 0x1000, sizes: 0x1200 };
function madeUp({ test = 'one', third = FORMS.transfer, sizeTwice = false } = {}) {
  const b = new Uint8Array(0x2000).fill(0xcb), at = (o, ...v) => { b.set(v.flat(), o); return o + v.flat().length; };
  const call = (o, to) => at(o, 0xdd, le32(to - o), 0, 0);
  // the control's test, its destination
  let o = call(at(FORMS.record, 0x2c, le16(3008)), 0x800);
  if (test === 'one') o = at(o, 0xa0, 2, 0xc9, 0x40);
  else o = at(o, 0xa0, 2, 0xc8, 12, 0xa0, 4, 0xc8, 0x60, 0xa0, 6, 0xc8, 4, 0xca, 0x40);
  o = call(at(o, 0xfa, 0xe6, 0x00, 0x04, 0x80, 0x01), 0x800);
  at(call(at(o, 0x2c, le16(689)), 0x800), 0xa0, 2);
  at(0x200, 0xfa, 0xec, 0x00, 0x10, 0xc8, 0x0d, 0x5c, 0x18, 0x20, 82, 0xf0, 0x60, 0xf8, 0xe4, 0x04, 0xf0, 0x70);
  for (const [k, to] of [[0x300, FORMS.transfer], [0x400, FORMS.transfer], [0x500, third]]) at(call(at(k, 0x80, 1), to), 0xa0, 1, 0xc8, 8, 0xfc, 0xcd, le32(TIMEOUT));
  at(call(0x600, 0x800), 0xa0, 0, 0xc8, 8, 0xfc, 0xcd, le32(TIMEOUT + 1));
  // the buffers, the sizes
  const table = le32(0xa3000680);
  o = at(FORMS.view, 0xfc, 0xac, le32(0x60043638), 0x08, 0x18, 0xcd, 0, 1, 0, 4, 0x00, 0x04, 0xdb, 0x1c, 0xf9, 0x14, 40, 0xf1, 0xe0, 0xfc, 0xd0, table, 0xf0, 0x60, 0xa0, 2, 0xc9, 7, 0xf8, 8, 4, 0xdf, 0x80, 8);
  at(o, 0xfc, 0xd0, table, 0xcb, 0xfc, 0xdc, table);
  const sizes = [[2, 800, 600], [4, 1280, 960], [0, 320, 240], [1, 640, 480], [sizeTwice ? 0 : 3, 1024, 768]], values = FORMS.sizes + 5 * 8;
  sizes.forEach(([n, w, hh], k) => { at(FORMS.sizes + 8 * k, 0xfc, 0xc9, le32((w << 16 | hh) >>> 0), 0xc8, values + 4 * k - (FORMS.sizes + 8 * k + 6)); at(values + 4 * k, 0x80, n, 0xca, 0); });
  at(values + 20, 0xaa, 0, 0xc9, 0x3f, 0x2d, le16(618), 0xfc, 0x85);
  return { b, end: o };
}
export async function ptpPictureUnits() {
  const t = tester(), { ok } = t, { hostRecord, hostView } = await import('../src/fw/facts-tether.mjs');
  const why = (f) => { try { return JSON.stringify(f()); } catch (e) { return e.message; } };
  const { b, end } = madeUp(), r = hostRecord(b), v = hostView(b);
  ok(JSON.stringify(r) === JSON.stringify({ control: { id: 3008, values: [2] }, setting: 689, device_at: 82, transfer: BASE + FORMS.transfer, wait: BASE + 0x600 }), `hostRecord: ${JSON.stringify(r)}`);
  ok(JSON.stringify(v) === JSON.stringify({ free: BASE + FORMS.view, publish: BASE + end, size: { id: 618, sizes: [[320, 240], [640, 480], [800, 600], [1024, 768], [1280, 960]] } }), `hostView: ${JSON.stringify(v)}`);
  const two = hostRecord(madeUp({ test: 'three' }).b).control.values;
  ok(two.join() === '2,6', `the control's values where the test has three: ${two}`);
  const twice = (from, n) => { const x = Uint8Array.from(b); x.set(b.subarray(from, from + n), 0x1800); return x; };
  const refused = [[() => hostRecord(new Uint8Array(0x2000)), /no reader/], [() => hostView(new Uint8Array(0x2000)), /no taker/], [() => hostRecord(twice(FORMS.record, 0x40)), /2 readers/],
    [() => hostView(twice(FORMS.view, 0x40)), /2 takers/], [() => hostRecord(madeUp({ third: 0xa00 }).b), /0 transfers/], [() => hostView(madeUp({ sizeTwice: true }).b), /not a value of the setting/]].map(([f, re]) => [why(f), re]);
  ok(refused.every(([m, re]) => re.test(m)), `refused: ${refused.filter(([m, re]) => !re.test(m)).map((x) => x.join(' for ')).join(' | ')}`);
  return t;
}
const RULES = {      // [control, its values, RecordDevice's place, the transfer, the wait, the buffer's taker, its publisher], D
  E143: [3008, '2', 82, 0x518851e8, 0x50552565, 0x51885045, 0x51885082],
  E146: [3008, '2,6', 82, 0x51892522, 0x50530f5a, 0x51892380, 0x518923bd],
  E147: [3010, '2,6', 82, 0x5189c381, 0x50540827, 0x5189c1df, 0x5189c21c] };
export async function ptpPictureRules() {
  const t = tester(), { ok } = t, { hostRecord, hostView } = await import('../src/fw/facts-tether.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const image = loadImage(), r = hostRecord(image), v = hostView(image);
  const got = [r.control.id, r.control.values.join(), r.device_at, r.transfer, r.wait, v.free, v.publish];
  ok(got.join() === RULES[MODEL].join() && r.setting === 689 && v.size.id === 618 && v.size.sizes.join() === '320,240,640,480,800,600,1024,768,1280,960', `the rules (${MODEL}): ${JSON.stringify([r, v])}`);
  return t;
}

// ---- the sessions
async function start(dest, { mutant = null, scene = false, card = true, frames = 0 } = {}) {
  const x = await open({ card }), { pl, s, lab, host, idle, until, control, states, word16 } = x, rec = s.storage.rec;
  if (mutant) lab.mutant = mutant;
  if (scene) pl.run_input({ type: 'scene', change: { liveview: true } });
  host.transact(0x1002, [1]);
  if (control(1) !== OK || !until(() => states().includes(7), 3000)) throw new Error('the shooting control did not start');
  until(() => lab.get(618) === 4, 5000);                                           // (the application's start of the control)
  // Multiple Exposure, written before D0DC: after it the application took the first frame for a picture of its own (X)
  if (frames) { s.step(`SET:266=${frames}`); idle(500); }
  const sent = host.transact(0x1016, [0xd0dc], { data: word16(dest) }).response;
  idle(300);
  const e0 = lab.kernel.errors.length, errors = () => lab.kernel.errors.slice(e0).map(([c]) => c >>> 0);
  const events = (code) => host.events.filter((e) => e.code === code);
  // the release: 9481 with 1, then 2; what REC_IMAGE made, read where REC_FILE holds it
  const shoot = () => {
    host.transact(0x9481, [1]); until(() => states().includes(2), 3000);
    host.transact(0x9481, [2]); until(() => states().includes(6), 5000); idle(300);
    const e = rec.host?.run.encodes[0];
    host.transact(0x9481, [4]);
    return e ? Uint8Array.from(lab.sim.read(e.addr, e.size)) : null;
  };
  const info = () => { const { data: d } = host.transact(0x9495), v = new DataView(d.buffer, d.byteOffset, d.length); return d.length ? { type: v.getUint32(0, true), size: v.getUint32(8, true), id: v.getUint32(16, true), name: String.fromCharCode(...d.subarray(21, 21 + d[20])) } : null; };
  // REC's replies to the application's still record request, by its token: none while REC_FILE holds the picture
  const answered = () => {
    const log = s.camapp.log, token = log.map(([k, l]) => k === 'takefree' && /still record request of token (0x[0-9a-f]+)/.exec(l)?.[1]).find(Boolean);
    return token ? log.filter(([k, l]) => k === 'ack' && l.includes(` ${token} 0x00000010 `)).length : null;
  };
  return { ...x, rec, sent, errors, events, shoot, info, answered };
}
const params = (events) => events.map((e) => e.params[0]).join();

export async function ptpPcSession() {
  const t = tester(), { ok } = t, x = await start(1, { scene: true }), { pl, s, lab, host, idle, control, MODEL, rec } = x, tag = `D0DC 1, 9493 (${MODEL})`;
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  // the live view: S-SCENE's frame at each request, in D06D's size
  const view = () => { const { data, params: [state] } = host.transact(0x9484); return { data, state, sum: data.reduce((a, v) => (a * 31 + v) >>> 0, 7) }; };
  const size = (d) => { const p = decodeJpeg(d); return `${p.width}x${p.height}`; };
  const one = view(), again = view();
  pl.run_input({ type: 'scene', change: { ev: 6 } }); idle(100);
  const two = view(), big = host.view.size.join('x');
  ok(size(one.data) === '1280x960' && size(two.data) === '1280x960' && big === '1280x960' && one.sum !== two.sum && again.data.length === 0 && again.state === 1, `${tag}: 9484: ${size(one.data)}, then ${again.data.length} bytes at once, then ${size(two.data)} ${one.sum === two.sum ? 'the same' : 'another'}`);
  host.transact(0x1016, [0xd06d], { data: Uint8Array.of(0xe0, 1, 0x80, 2) }); idle(300);
  const small = view();
  ok(size(small.data) === '640x480' && [one, two, small].every((v) => v.data.length <= 0x25800), `${tag}: after D06D = 640 x 480: ${size(small.data)}; ${[one, two, small].map((v) => v.data.length)} bytes`);
  // the picture
  const file = x.shoot(), info = x.info(), n = file?.length ?? 0;
  ok(x.sent === OK && file && rec.host?.device === 4 && params(x.events(C104)) === '0' && x.answered() === 0, `${tag}: C104 ${params(x.events(C104))}, the picture held ${!!rec.host}, the application's request answered ${x.answered()} times`);
  ok(info?.type === 1 && info.size === n && info.name === '', `${tag}: 9495: ${JSON.stringify(info)}, ${n} bytes made`);
  const wrong = host.transact(0x9493, [info.id ^ 1, 0, PIECE, 0]), a = host.transact(0x9493, [info.id, 0, PIECE, 0]);
  idle(300);
  const between = !!rec.host, b = host.transact(0x9493, [info.id, PIECE, n - PIECE, 1]);
  idle(300);
  ok(wrong.response === 0x201d && between && a.params[0] === PIECE && equal(Uint8Array.from([...a.data, ...b.data]), file), `${tag}: 9493 in two pieces: ${h(wrong.response)} for a wrong id, ${a.data.length} + ${b.data.length} bytes, ${equal(Uint8Array.from([...a.data, ...b.data]), file) ? 'equal' : 'other'}`);
  ok(!rec.host && x.answered() === 1 && !s.storage.files.length && !s.camapp.images.length && !x.errors().includes(TIMEOUT), `${tag}: after the last piece: held ${!!rec.host}, answered ${x.answered()}, files ${s.storage.files.length}, errors ${[...new Set(x.errors())].map(h)}`);
  const used = pl.stand_ins_in_use();
  ok(used.includes('S-HOSTVIEW') && used.includes('S-RECREQ') && control(2) === OK, `${tag}: the labels`);
  idle(2000);
  ok(!x.events(C102).length || params(x.events(C102)) === '1,2', `${tag}: C102 for no picture: ${params(x.events(C102))}`);
  pl.close_session();
  return t;
}
export async function ptpCancelSession() {
  const t = tester(), { ok } = t, x = await start(1, { card: false }), { pl, s, host, idle, MODEL, rec } = x;
  const file = x.shoot(), info = x.info(), r = host.transact(0x9494, [info?.id ?? 0]);
  idle(300);
  ok(!s.storage.mounted && file && r.response === OK && !rec.host && x.answered() === 1 && !s.storage.files.length && !x.errors().includes(TIMEOUT), `D0DC 1, no card, 9494 (${MODEL}): mounted ${s.storage.mounted}, made ${file?.length}, ${h(r.response)}, held ${!!rec.host}, answered ${x.answered()}, files ${s.storage.files.length}`);
  pl.close_session();
  return t;
}
export async function ptpNoneSession() {
  const t = tester(), { ok } = t, x = await start(1), { pl, s, lab, idle, until, MODEL, rec } = x, file = x.shoot(), sent = x.events(C104)[0]?.at ?? 0;
  idle((sent + LIMIT_MS * 1e6 - lab.lab_time()) / 1e6 - 200);
  const waits = !!rec.host && x.answered() === 0, end = until(() => !rec.host, 1000), ms = (lab.lab_time() - sent) / 1e6;
  const status = s.camapp.log.map(([, l]) => /for the PC: REC_FILE ended with the status (\d+)/.exec(l)?.[1]).find(Boolean);
  ok(file && waits && end && ms < LIMIT_MS + 300 && x.errors().includes(TIMEOUT) && status === '1' && x.answered() === 1 && !s.storage.files.length, `D0DC 1, no answer (${MODEL}): waits ${waits}, ends ${end} ${ms.toFixed(0)} ms after C104 with the status ${status}, errors ${[...new Set(x.errors())].map(h)}`);
  pl.close_session();
  return t;
}
export async function ptpBothSession() {
  const t = tester(), { ok } = t, x = await start(3), { pl, s, host, idle, control, MODEL, rec } = x, tag = `D0DC 3 (${MODEL})`;
  const file = x.shoot(), before = s.storage.files.length, info = x.info(), d = host.transact(0x9493, [info?.id ?? 0, 0, file?.length ?? 0, 1]).data;
  idle(500);
  const [f, more] = s.storage.files;
  ok(file && params(x.events(C104)) === '1' && before === 0 && f && !more && f.size === file.length && equal(d, file) && s.camapp.images.length === 1 && x.answered() === 1, `${tag}: C104 ${params(x.events(C104))}, the file after the answer: ${JSON.stringify(f)}, ${d.length} bytes to the PC`);
  ok(info?.name === f?.path.split('\\').pop().split('.')[0], `${tag}: 9495 names ${info?.name}, the file is ${f?.path}`);
  const early = params(x.events(C102));
  ok(early === '1,2,3', `${tag}: C102 before the control's end: ${early}`);
  ok(control(2) === OK, `${tag}: D052 = 2`); idle(2000);
  const c = x.events(C102).map((e) => e.params[0]), last = c.length ? host.transact(0x1009, [c.at(-1)]).data : null;
  ok(last && equal(last, file), `${tag}: C102 ${c}; GetObject of the last: ${last?.length} bytes`);
  pl.close_session();
  return t;
}
export async function ptpMultiSession() {
  const t = tester(), { ok } = t, x = await start(1, { scene: true, frames: 2 }), { pl, s, host, idle, MODEL, rec } = x, ca = s.camapp;
  const shot = () => { const file = x.shoot(); idle(600); host.transact(0x9481, [5]); idle(900); return file; };
  const first = shot();
  const one = !first && !rec.host && !x.events(C104).length && !s.storage.files.length;
  const file = shot();
  const before = x.answered(), held = !!rec.host, info = x.info(), d = host.transact(0x9493, [info?.id ?? 0, 0, file?.length ?? 0, 1]).data;
  idle(800);
  ok(one && file && held && before === 0 && params(x.events(C104)) === '0' && equal(d, file) && !rec.host && x.answered() === 1 && !ca.host_shots.size && !s.storage.files.length,
    `D0DC 1, a Multiple Exposure (${MODEL}): nothing after the first frame ${one}, then held ${held} with the request answered ${before} times; read ${d?.length} of ${file?.length} bytes, answered ${x.answered()}, shots left ${ca.host_shots.size}, files ${s.storage.files.length}`);
  pl.close_session();
  return t;
}
export async function ptpCardSession() {
  const t = tester(), { ok } = t, x = await start(1, { mutant: 'pcrec-card' }), { pl, s, MODEL } = x, held = x.shoot();
  ok(!held && !x.events(C104).length && s.storage.files.length === 1, `the mutant pcrec-card (${MODEL}): C104 ${x.events(C104).length} times, files ${s.storage.files.length}`);
  pl.close_session();
  return t;
}

export const PTP_PICTURE = { units: ptpPictureUnits, rules: ptpPictureRules, pc: ptpPcSession, cancel: ptpCancelSession, none: ptpNoneSession, both: ptpBothSession, multi: ptpMultiSession, card: ptpCardSession };
if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2);
  const { partNamed } = await import('./testrun.mjs');
  partNamed(which, Object.keys(PTP_PICTURE));
  let checks = 0, bad = [];
  for (const [name, fn] of Object.entries(PTP_PICTURE)) {
    if (which.length && !which.includes(name)) continue;
    const r = await fn();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const b of bad) console.log('FAIL', b);
  console.log(`${checks - bad.length}/${checks} ok`);
  process.exit(bad.length ? 1 : 0);
}
