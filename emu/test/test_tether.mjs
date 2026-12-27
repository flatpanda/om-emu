// After a picture under a computer's shooting control (docs/hle-gaps/4.10.md 4.10.13), with the scripted PTP host of
// test_ptphost.mjs behind --usb host:
//   tetherUnits()    (no firmware) facts-rec.mjs viewJpeg on an image made of its forms, and refused without one or with
//           two; rec.mjs view_jpeg against a memory of its own: the size by the index and the aspect, the length in the
//           record, and refused where the tables have no size, the JPEG is longer than the buffer or MM gives none
//   tetherRules()    (the main blocks, on every body in unpacked/) viewJpeg reads the record's offsets on E143, E146 and
//           E147, 1024 x 768 in the tables at 4:3 there, and says what is missing on the others
//   tetherSession()  (the body of OM_EMU_MODEL: E143 or E146) two pictures by 9481 with a moving scene. Each: ObjectAdded
//           (C102) before the control ends, its object the file on the card; as the half press is let go C101, and 9485
//           returns a JPEG of 1024 x 768, of the length in the shot's record, showing that picture and not the other. The
//           control's end sends no C102 again. A third picture at the aspect 3:2: 1008 x 672
//   tetherControl()  (E143; controls) without H-FADDSTART the C102s come at the control's end; with the mutant
//           recview-unfilled 9485 returns no data; with Rec View on the request names the screen's element too: refused
//   pressStates()    (E146) 9481's press states: each parameter in each state, its answer, the next state and the codes
//           posted to the application, without the shooting control; then a 9481 sent before D052 = 1
//   node emu/test/test_tether.mjs [units|rules|session|control|press]
import { open } from './test_ptphost.mjs';
import { notRun } from './testrun.mjs';

const h = (v) => '0x' + (v >>> 0).toString(16);
const J = JSON.stringify;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const OK = 0x2001, BAD_PARAMETER = 0x201d, ADDED = 0xc102, VIEW_READY = 0xc101, CONTROL_ENDED = 0xc105;
const RECVIEW = 19, ASPECT = 269;                                    // MODE_RECVIEW and MODE_ASPECT_RATIO

export async function tetherUnits() {
  const t = tester(), { ok } = t;
  const { viewJpeg } = await import('../src/fw/facts-rec.mjs');
  const { RecFile } = await import('../src/lab/rec.mjs');
  const { MM_ADDRESS } = await import('../src/lab/display.mjs');
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const le = (v, n = 4) => Array.from({ length: n }, (_, k) => v >>> 8 * k & 255);
  // the rule's forms at places of their own; LOOK is at 0x100
  const LOOK = 0x100, WIDE = 0x60700000, ROWS = 9, ROW = 48;
  const call = (at, to) => [0xdd, ...le(to - at)];
  const image = (change = () => {}) => {
    const img = new Uint8Array(0x4000), put = (at, ...b) => img.set(b.flat(), at);
    put(0x1000, 0xfc, 0xcc, le(0x200d2), 0xdd); put(0x1100, 0x27, le(40990, 2), 0x70, call(0x1104, LOOK), 0, 0x18, 0x92, 0xf1, 0x7b, 0x80, 6, 0xf0, 0x73);
    put(0x1800, 0xfc, 0xcc, le(0x20062), 0xdd);
    for (const [at, field] of [[0x2000, 40996], [0x2100, 40996], [0x2200, 38520]]) put(at, call(at, LOOK), 0, 0x18, 0xfc, 0, le(field));
    for (const [at, table] of [[0x2800, WIDE], [0x2814, WIDE + ROW * ROWS]]) put(at, 0x1c, 0xf9, 0, ROW, 0xfc, 0xc0, le(table), 0x28, 256 - ROW, 0xe5, 0xf1, 0xe0, 0xf4, 0x84, 0xde, 0, 0);
    put(0x3000, 0xfc, 0x42, le(38211), 0xa0, 0, 0xc8, 10, 0xfc, 0x42, le(38122), 0xca, 4, 0x80, 1, 0xfa, 0x92, 0x47, 1, 0xf8, 0xbc, 0xee, 0xfa, 0xc8, 1, 0x20);
    change(put);
    return viewJpeg(img);
  };
  const want = { look: 0x50000100, index: 40990, size: 40996, wide: WIDE, high: WIDE + ROW * ROWS, row: ROW, rows: ROWS, own: 38211, aspect: 38122, room: 0x50001800 };
  ok(J(image()) === J(want), `the rule: ${J(image())}`);
  const second = [0xfc, 0xcc, le(0x200d2), 0xdd];
  const skips = [[viewJpeg(new Uint8Array(4096)), /^0 requests/], [image((put) => put(0x1400, ...second)), /^2 requests/],
    [image((put) => put(0x2300, call(0x2300, LOOK), 0, 0x18, 0xfc, 0, le(41000))), /2 offsets/], [image((put) => put(0x2814, 0)), /^1 functions/], [image((put) => put(0x3000, 0)), /^0 aspects/]];
  ok(skips.every(([r, re]) => re.test(r.skip)), `refused: ${skips.map(([r]) => r.skip).join(' | ')}`);

  // a record at 0x1000, the tables at 0x100 and 0x200, the buffer at 0x8000 in a memory of 128 KB
  const F = { look: 1, index: 0x10, size: 0x16, wide: 0x100, high: 0x200, row: 8, rows: 2, own: 0x20, aspect: 0x21, room: 2 };
  const make = ({ own = 1, aspect = 2, index = 3, room = 0x4000, address = 0x8000, record = 0x1000 } = {}) => {
    const mem = new Uint8Array(0x20000), w16 = (at, v) => mem.set(le(v, 2), at);
    w16(0x1010, index); mem[0x1020] = own; mem[0x1021] = aspect;
    w16(0x106, 64); w16(0x206, 48); w16(0x10e, 96); w16(0x20e, 64);
    const lab = { image: null, call: (fn) => (fn === F.look ? { a0: record } : { d0: fn === F.room ? room : fn === MM_ADDRESS ? address : 0 }),
      sim: { read: (a, n) => mem.slice(a, a + n), write: (a, b) => mem.set(b, a), m: { devices: { bus: { span: (a, n) => a + n <= mem.length, write: (a, b) => mem.set(b, a) } } } } };
    const rec = Object.assign(Object.create(RecFile.prototype), { lab, view_at: F }), asked = [];
    const frame = ([w, hh]) => { asked.push([w, hh]); const row = new Uint8Array(2 * w).fill(128); return [w, hh, Array.from({ length: hh }, () => row)]; };
    let r;
    try { r = rec.view_jpeg(5, 0x7f01, frame); } catch (e) { return e.message; }
    const d = decodeJpeg(mem.slice(0x8000, 0x8000 + r.length));
    return `${asked} ${d.width}x${d.height} ${r.length === (mem[0x1016] | mem[0x1017] << 8) && mem[0x8000 + r.length] === 0}`;
  };
  ok(make() === '96,64 96x64 true', `the JPEG in the aspect's size, its length in the record: ${make()}`);
  ok(make({ own: 0 }) === '64,48 64x48 true', `4:3 where the record's own aspect is not taken: ${make({ own: 0 })}`);
  const no = [[{ index: 2 }, /no size for the aspect 2 and the index 2/], [{ index: 4 }, /no size/], [{ aspect: 3 }, /no size/], [{ room: 50 }, /more than the buffer's 50/],
    [{ address: 0 }, /MM gives no buffer/], [{ address: 0x1f000 }, /MM gives no buffer/], [{ record: 0 }, /no record of the shot/]];
  ok(no.every(([o, re]) => re.test(make(o))), `refused: ${no.filter(([o, re]) => !re.test(make(o))).map(([o]) => `${J(o)}: ${make(o)}`).join(' | ')}`);
  return t;
}

const OFFSETS = { E143: [40990, 40996, 38211, 38122], E146: [40442, 40448, 37863, 37774], E147: [40706, 40712, 37863, 37774] };
export async function tetherRules() {
  const t = tester(), { ok } = t, fs = await import('node:fs'), REPO = new URL('../../', import.meta.url).pathname;
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { viewJpeg } = await import('../src/fw/facts-rec.mjs');
  const read = [];
  for (const [code, m] of Object.entries(MODELS)) {
    const file = REPO + romPath(m);
    if (!fs.existsSync(file)) { notRun(`the view's JPEG rule on ${code}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), F = viewJpeg(img), want = OFFSETS[code];
    read.push(code);
    if (!want) { ok(typeof F.skip === 'string', `${code}: ${J(F)}`); continue; }
    const six = [F.wide, F.high].map((a) => { const o = a - m.image_base + 12; return img[o] | img[o + 1] << 8; });
    ok(J([F.index, F.size, F.own, F.aspect]) === J(want) && F.row === 48 && F.rows === 9 && six.join() === '1024,768', `${code}: ${J(F)}, ${six}`);
  }
  ok(read.includes('E143'), `bodies read: ${read}`);
  return t;
}

// the mean Y of 32 x 24 cells of a JPEG, and the mean difference of two such lists
async function cellsOf(bytes) {
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const { width, height, components: [Y] } = decodeJpeg(bytes), out = [];
  for (let j = 0; j < 24; j++) for (let i = 0; i < 32; i++) {
    let sum = 0, n = 0;
    for (let y = Math.floor(j * height / 24); y < Math.floor((j + 1) * height / 24); y++) for (let x = Math.floor(i * width / 32); x < Math.floor((i + 1) * width / 32); x++) { sum += Y.samples[y * Y.width + x]; n++; }
    out.push(sum / n);
  }
  return { width, height, out };
}
const apart = (a, b) => a.out.reduce((n, v, i) => n + Math.abs(v - b.out[i]), 0) / a.out.length;
// the first parameters of the host's events of one code
const begun = (host, code) => host.events.filter((e) => e.code === code).map((e) => e.params[0]);

// where the application has read the JPEG's length from the shot's record for the host (message 117; D)
const LENGTH_READ = { E143: 0x503f80ae, E146: 0x503f43c2 };
// a press and its release by 9481: the parameters, each with its wait in lab ms
const press = (x, list) => { const got = list.map(([v, ms]) => { const r = x.host.transact(0x9481, [v]).response; x.idle(ms); return r; }); return got.every((r) => r === OK) ? '' : got.map(h).join(); };
const TAKE = [[1, 900], [2, 3000]], scene = (x) => { const r = x.pl.run_input({ type: 'scene', change: { preset: 'moving', liveview: true } }); if (r.error) throw new Error(r.error); };

export async function tetherSession() {
  const t = tester(), { ok } = t, x = await open(), { pl, s, lab, host, idle, control, MODEL } = x, tag = `tether (${MODEL})`, lengths = [];
  const { FatVolume, mbrPartition } = await import('../refs/fat.mjs');
  const card = s.storage.card, onCard = (name) => { const v = new FatVolume((lba, n) => card.read(lba, n), mbrPartition(card.read(0, 1)).start), e = v.find(name); return e ? v.data(e) : null; };
  lab.observe(LENGTH_READ[MODEL], (l, r) => lengths.push(r.d0 >>> 0), 'test: the JPEG\'s length as the application reads it');
  host.transact(0x1002, [1]);
  scene(x);
  ok(control(1) === OK, `${tag}: D052 = 1`);
  idle(1500);
  const to = host.transact(0x1015, [0xd0dc]);                       // the destination: 2, the card
  ok(to.response === OK && [...to.data].join() === '2,0', `${tag}: D0DC ${h(to.response)} ${[...to.data ?? []]}`);
  const shots = [], objects = [];
  for (const [n, up] of [[1, [[4, 900], [5, 900]]], [2, [[6, 900]]]]) {
    host.events.length = 0;
    const down = press(x, TAKE), added = begun(host, ADDED), early = begun(host, VIEW_READY);
    objects.push(...added);
    ok(!down && added.join() === (n === 1 ? '1,2,3' : '4') && !early.length, `${tag}, picture ${n}: ObjectAdded for ${n === 1 ? 'the two folders and the picture' : 'the picture'} before the control's end: ${added} ${down}`);
    const let_go = press(x, up), ready = begun(host, VIEW_READY), r = host.transact(0x9485);
    ok(!let_go && ready.length === 1 && s.camapp.recview_jpegs === n, `${tag}, picture ${n}: the half press let go: C101 ${ready.length} times, ${s.camapp.recview_jpegs} JPEGs made ${let_go}`);
    ok(r.response === OK && r.data?.length > 0 && lengths.length === n && lengths[n - 1] === r.data.length, `${tag}, picture ${n}: 9485's ${r.data?.length} bytes, the record's length ${lengths}`);
    const view = await cellsOf(r.data), info = host.transact(0x1008, [added.at(-1)]).data, object = host.transact(0x1009, [added.at(-1)]).data;
    const name = String.fromCharCode(...info.subarray(53, 53 + 2 * 12).filter((_, i) => i % 2 === 0)), file = onCard(`DCIM/100OMSYS/${name}`);
    ok(name === `P101000${n}.JPG` && file !== null && Buffer.compare(Buffer.from(file), Buffer.from(object)) === 0, `${tag}, picture ${n}: GetObject of ${added.at(-1)} is the card's ${name}: ${object?.length} and ${file?.length} bytes`);
    ok(view.width === 1024 && view.height === 768, `${tag}, picture ${n}: ${view.width} x ${view.height}`);
    shots.push({ view, file: await cellsOf(object) });
  }
  const d = shots.map((a) => shots.map((b) => apart(a.view, b.file)));
  ok(d[0][0] < 0.5 && d[1][1] < 0.5 && d[0][1] > 1 && d[1][0] > 1, `${tag}: each JPEG shows its own picture: ${d.map((r) => r.map((v) => v.toFixed(2)))} apart`);
  s.step(`SET:${ASPECT}=2`);
  press(x, [...TAKE, [6, 900]]);
  const wide = await cellsOf(host.transact(0x9485).data);
  ok(wide.width === 1008 && wide.height === 672, `${tag}, 3:2: ${wide.width} x ${wide.height}`);
  host.events.length = 0;
  ok(control(2) === OK && x.until(() => begun(host, CONTROL_ENDED).length > 0, 3000) && !begun(host, ADDED).length, `${tag}: the control's end sends no ObjectAdded again: ${begun(host, ADDED)}`);
  const used = pl.stand_ins_in_use();
  ok(['S-RECVIEW', 'H-FADDSTART'].every((l) => used.includes(l)), `${tag}: the labels`);
  pl.close_session();
  return t;
}

export async function tetherControl() {
  const t = tester(), { ok } = t, x = await open({ fadd: false, mutant: 'recview-unfilled' }), { pl, s, host, idle, control, MODEL } = x;
  host.transact(0x1002, [1]);
  scene(x);
  control(1); idle(1500);
  press(x, [...TAKE, [4, 900], [5, 900]]);
  const during = begun(host, ADDED), r = host.transact(0x9485);
  ok(r.response === OK && !r.data?.length, `control (${MODEL}), the JPEG not made: 9485 gives ${r.data?.length} bytes`);
  control(2); idle(1500);
  ok(!during.length && begun(host, ADDED).join() === '1,2,3' && !pl.stand_ins_in_use().includes('H-FADDSTART'), `control (${MODEL}), without TPC_CAMC_FADD: ObjectAdded ${during.length} times during the control, ${begun(host, ADDED)} at its end`);
  // with Rec View on the application asks for the screen's picture and the JPEG in one request
  control(1); idle(1500);
  s.step(`SET:${RECVIEW}=20`);
  let why = 'taken';
  try { press(x, [...TAKE, [4, 900], [5, 900]]); } catch (e) { why = e.message.split('\n')[0]; }
  ok(/S-RECVIEW: .*bits 0x2000, the element 0xe01 at \+86 and the buffer 0x7f01 at \+90: only/.test(why), `Rec View on (${MODEL}): ${why}`);
  pl.close_session();
  return t;
}

// 9481 on E146 (0x5189ec48; D): what each parameter does in each state, by the state's word: [the answer, the next state,
// the codes posted by 0x518927c2]. Any other in 1..6: 0x201d, and a press that is on is let go
const STATE = 0xa32107f8, POSTED = 0x518927c2, HALF = 0x2070100, FULL = 0x2070101, HALF_UP = 0x2080100, FULL_UP = 0x2080101;
const TAKEN = [{ 1: [1, HALF], 3: [2, HALF, FULL] }, { 2: [2, FULL], 5: [0, HALF_UP] }, { 4: [1, FULL_UP], 6: [0, FULL_UP, HALF_UP] }];
const REFUSED = [[0], [0, HALF_UP], [0, FULL_UP, HALF_UP]], REACH = [[], [1], [3]], LEAVE = [null, 5, 6];
export async function pressStates() {
  const t = tester(), { ok } = t, x = await open(), { pl, lab, host, idle, control, MODEL } = x, posts = [];
  if (MODEL !== 'E146') throw new Error(`pressStates: E146's state, not ${MODEL}'s`);
  const state = () => { const b = lab.sim.read(STATE, 2); return b[0] | b[1] << 8; };
  const send = (v) => host.transact(0x9481, [v]).response;
  lab.observe(POSTED, (l, r) => posts.push(r.d0 >>> 0), 'test: the codes 9481 posts');
  host.transact(0x1002, [1]);
  ok(state() === 0, `at the connection: state ${state()}`);
  for (const from of [0, 1, 2]) for (const v of [0, 1, 2, 3, 4, 5, 6, 7, 0x10001]) {
    for (const p of REACH[from]) send(p);
    const at = state();
    posts.length = 0;
    const answer = send(v), [next, ...codes] = v >= 1 && v <= 6 ? TAKEN[from][v] ?? REFUSED[from] : [from];
    const good = v >= 1 && v <= 6 && TAKEN[from][v] !== undefined;
    ok(at === from && answer === (good ? OK : BAD_PARAMETER) && state() === next && posts.join() === codes.join(), `state ${at}, 9481(${v}): ${h(answer)}, state ${state()} (want ${next}), posts ${posts.map(h)} (want ${codes.map(h)})`);
    if (LEAVE[state()] !== null) send(LEAVE[state()]);
    if (state() !== 0) throw new Error(`pressStates: state ${state()} is not left`);
  }
  // a half press before the shooting control stays: the next one is refused and lets it go
  const early = [send(1), control(1)];
  idle(1500);
  ok(early.every((r) => r === OK) && state() === 1, `9481(1), then D052 = 1: ${early.map(h)}, state ${state()}`);
  const run = [1, 1, 2, 6].map((v) => { const r = send(v); idle(v === 2 ? 3000 : 900); return `${h(r)}:${state()}`; });
  ok(run.join() === '0x201d:0,0x2001:1,0x2001:2,0x2001:0', `then 9481 with 1, 1, 2, 6: ${run}`);
  ok(send(1) === OK && state() === 1 && control(2) === OK && x.until(() => state() === 0, 3000), `the control's end lets a half press go: state ${state()}`);
  pl.close_session();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2), all = { units: tetherUnits, rules: tetherRules, session: tetherSession, control: tetherControl, press: pressStates };
  let checks = 0, bad = [];
  for (const name of which.length ? which : (process.env.OM_EMU_MODEL ?? 'E143') === 'E146' ? ['units', 'session', 'press'] : ['units', 'rules', 'session', 'control']) {
    const r = await all[name]();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const b of bad) console.log('FAIL', b);
  console.log(`${checks - bad.length}/${checks} ok`);
  process.exit(bad.length ? 1 : 0);
}
