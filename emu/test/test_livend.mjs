// Live ND's still (src/lab/take.mjs nd_request, nd_tick; src/lab/camapp.mjs takepic_nd_*; src/lab/dspeng.mjs S-NDSUM;
// docs/hle-gaps/4.3.md 4.3.100): the camera takes 1 << step frames, ISEQ_MAIN has the DSP make one Bayer frame of them
// (job 9), and the picture is developed from that
//   ndUnits     (firmware-free) the mean of frames as a packed Bayer frame (rawscene.mjs meanRaw): of one frame that
//               frame, of two values their mean, half up, of ten frames ten different values', each asked for once; and
//               job 9's window by its setter's two forms (ndLayout, ndWindow), with refusals
//   ndRules     (the blocks of E143, E146 and E147) facts-system.mjs dspJob9 and mmAddr64, with controls on a changed copy
//   ndSession   the setting MODE_DIGITAL_ND on at the step 3 (ND8) in mode S, S1 and S2 as a finger holds them: eight
//               frames, one job 9 of eight frames, one file, whose maker note says StackedImage 3 and 8 frames and
//               whose brightness is that of the picture with the setting off (S-SCENE's live view on) and whose exposure
//               time is the frames' together; the stand-ins by name; TAKE_MAIN back in state 0. A second press with frames
//               put in, four black and four of grey 200: the second file has the grey of half their light. On E143 ISEQ_MAIN's flag is 16, the job done, in the job's callback
//   ndSteps     the largest step (E143 and E147 ND64, E146 ND128, whose buffers lie past 4 GB): one file of as many
//   ndControls  the mutant ndsum-hang (the run of job 9 never ends): the driver gives up after 1000 ms, the callback has the
//               status 39946 (ISEQ_MAIN's flag is 32), and the picture is refused by name, no file. The mutant
//               ndsum-refused (the driver has no memory for the request): ISEQ_MAIN logs 39946, there is no callback, no
//               picture and no stop, and TAKE_MAIN stays in the state DigitalNd. The setting off: one picture, no DSP run
//               and none of the stand-ins
//   node emu/test/test_livend.mjs [units|rules|session|steps|controls]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { sceneRaw, meanRaw } from '../src/lab/rawscene.mjs';
import { ndLayout, ndWindow } from '../src/lab/dspeng.mjs';
import { unpackRow } from '../src/dev/imgraw.mjs';
import { settingNames } from '../host/setnames.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { open } from './test_takeproxy.mjs';
import { stackedImage } from './test_hdrshot.mjs';
import { notRun } from './testrun.mjs';

const STATE = 31, REFUSED = 39946, TOKEN = 93, MAKER_NOTE = 0x927C, EXPOSURE_TIME = 0x829A, STACKED_ND = 3, TOP = MODEL === 'E146' ? 7 : 6;
const NAMES = ['S-NDSUM', 'A-NDSUM-1', 'S-UHSCAP', 'H-DSPINIT', 'S-DSPLOAD', 'S-DSPENG', 'A-DSPENG-1', 'A-RAWSCENE-1'];
const AFTER = 0x508668B0, SUBMIT_LOG = 0x38004001;       // E143: ISEQ_MAIN after the job's completion, its flag's bit in d0; ISEQ_MAIN's error log
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

export function ndUnits() {
  const t = tester(), { ok } = t;
  // (test_multiexp.mjs's frame: 60 x 44 pixels for a picture of 8 x 6, 24 x 18 quads from the quad (3, 2))
  const G = { stride: 60, width: 60, height: 44, crop: [48, 36] }, P = { black: 256, white: 4000, wb: [256, 128, 128, 192] }, BYTES = 96;
  const grey = (l) => [8, 6, Array.from({ length: 6 }, (_, y) => Uint8Array.from(Array.from({ length: 16 }, (_, i) => (i & 1 ? 128 : typeof l === 'function' ? l(i >> 1, y) : l))))];
  const at = (d, x, y) => { const r = new Uint16Array(60); unpackRow(d.subarray(y * BYTES, (y + 1) * BYTES), r); return r[x]; };
  const mean = (list) => { const asked = []; return [meanRaw(list.length, (k) => { asked.push(k); return list[k]; }, G, P), asked]; };
  const ramp = grey((x, y) => 40 + 20 * x + 5 * y), one = sceneRaw(ramp, G, P);
  ok([1, 2, 7].every((n) => { const [m] = mean(Array.from({ length: n }, () => ramp)); return m.length === one.length && m.every((v, i) => v === one[i]); }), 'the mean of the same frame, 1, 2 and 7 times: the frame');
  const list = Array.from({ length: 10 }, (_, k) => grey(20 * k + 30)), [ten, asked] = mean(list), sites = [[6, 4], [7, 4], [6, 5], [7, 5]];
  const singles = list.map((f) => sceneRaw(f, G, P)), want = sites.map(([x, y]) => Math.floor((singles.reduce((s, d) => s + at(d, x, y), 0) + 5) / 10));
  ok(sites.map(([x, y]) => at(ten, x, y)).join() === want.join() && asked.join() === '0,1,2,3,4,5,6,7,8,9', `ten frames: ${sites.map(([x, y]) => at(ten, x, y))}, want ${want}; asked for ${asked}`);
  ok(at(ten, 4, 4) === 256 && at(ten, 6, 2) === 256, 'around the picture: black');
  // (two frames whose values differ by an odd number at some site: the half goes up)
  const [half] = mean([grey(100), grey(101)]), [a, b] = [grey(100), grey(101)].map((f) => sceneRaw(f, G, P)), odd = sites.filter(([x, y]) => (at(a, x, y) + at(b, x, y)) % 2);
  ok(odd.length > 0 && odd.every(([x, y]) => at(half, x, y) === (at(a, x, y) + at(b, x, y) + 1) / 2), `a half goes up: ${odd.map(([x, y]) => [at(a, x, y), at(b, x, y), at(half, x, y)])}`);
  let threw = '';
  try { mean([grey(1), [4, 6, ramp[2]]]); } catch (e) { threw = e.message; }
  ok(/S-NDSUM: the frame 1 is 4 x 6, the first 8 x 6/.test(threw), `a frame of another size: ${threw}`);
  // the window: E143's entries of 12 bytes, 64 at most, and E146's and E147's of 16, 128 at most
  for (const [head, entry, max] of [[0x300, 12, 64], [0x800, 16, 128]]) {
    const L = ndLayout(Uint8Array.of(1, 0xFA, 0xD2, head & 255, head >> 8, 9)), w = new Uint8Array(0x4000), v = new DataView(w.buffer), more = entry - 12;
    const put = (o, address, black) => { v.setUint32(o, address, true); if (more) v.setUint32(o + 4, 5, true); v.setUint32(o + 4 + more, black, true); v.setUint32(o + 8 + more, black + 1, true); };
    put(0, 0xB8000000, 0x1000100); put(entry, 0xBBFFD800, 0x1000100); put(head, 0xB9FFEC00, 0x1000100);
    [0x2180, 5208, 3912, 2, 1, 2, 0xEFF0745, 0x8870EFF].forEach((x, k) => v.setUint32(head + entry + 4 * k, x, true));
    const j = ndWindow(w, L);
    ok(L.max === max && j.frames.map((f) => f.address).join() === [0xB8000000, 0xBBFFD800].join() && j.frames.every((f) => f.high === (more ? 5 : 0) && f.black.join() === [0x1000100, 0x1000101].join()) && j.target.address === 0xB9FFEC00
      && [j.line, j.width, j.height, j.count, j.channel, j.mode, ...j.clip].join() === [0x2180, 5208, 3912, 2, 1, 2, 0xEFF0745, 0x8870EFF].join(), `the window of ${entry} bytes a frame: ${JSON.stringify([L, j])}`);
    v.setUint32(head + entry + 12, max + 1, true);
    ok(ndWindow(w, L).frames === null, `more than ${max} frames: none read`);
  }
  ok(ndLayout(Uint8Array.of(0xFA, 0xD2, 0, 5, 0, 0)) === null && ndLayout(new Uint8Array(9)) === null && ndLayout(Uint8Array.of(0xFA, 0xD2, 0, 3, 0xFA, 0xD2, 0, 3)) === null, 'another form, none, two: refused');
  return { checks: t.checks, bad: t.bad };
}

export async function ndRules() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs'), path = await import('node:path');
  const { dspJob9, mmAddr64 } = await import('../src/fw/facts-system.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const hs = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? (v >>> 0).toString(16) : v)), thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
  const WANT = {
    E143: [{ at: 0x504264f4, load: 0x50426514, program: 0xa5160280 }, undefined],
    E146: [{ at: 0x50421ef1, load: 0x50421f11, program: 0xa5162680 }, { addr64: 0x50515182, bayer: 0x503afa8a, mm_addr: 0x50511fc1 }],
    E147: [{ at: 0x504301c6, load: 0x504301e6, program: 0xa525c600 }, { addr64: 0x5052428a, bayer: 0x503b9d21, mm_addr: 0x50521145 }] };
  for (const [m, [job, wide]] of Object.entries(WANT)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`Live ND's rules on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), off = (a) => a - 0x50000000;
    ok(hs(dspJob9(img)) === hs(job), `${m}: the DSP driver's job 9 ${hs(dspJob9(img))}`);
    ok(hs(mmAddr64(img)) === hs(wide), `${m}: MM's 64-bit lookup ${hs(mmAddr64(img))}`);
    const copy = (from, n, to) => { const c = img.slice(); c.set(img.subarray(off(from), off(from) + n), off(to)); return c; };
    if (m === 'E143') {
      const other = img.slice(); other[off(0x504264f4) + 23] = 8;
      ok(dspJob9(other) === undefined, 'control: no function of job 9 where its number is another');
      ok(/dspJob9: 2 places/.test(thrown(() => dspJob9(copy(0x504264f4, 0x47, 0x50426400)))), 'control: two functions of job 9 are refused');
    }
    // (the copy's calls must agree with each other: the two of BAYER move by the same distance, so it is a second place)
    if (m === 'E146') ok(/mmAddr64: 2 places/.test(thrown(() => mmAddr64(copy(0x5052af73, 0x2a, 0x5052ae00)))), 'control: two lookups are refused');
  }
  return { checks: t.checks, bad: t.bad };
}

const set = async (x, on, step) => {
  const { PlaySession } = await import('../src/lab/play.mjs'), { s, ca, idle } = x, names = settingNames(MODEL), hooks = PlaySession.SET_HOOKS;
  const press = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
  s.switch_input('mode_dial', s.status().mode_dial_positions.findIndex((p) => p.name === 'S')); ca.pump(); idle(1500);
  PlaySession.SET_HOOKS = 20000;                    // (as the drive's setter, test_takeproxy.mjs)
  try { if (on) s.step(`SET:${names.id('MODE_DIGITAL_ND_NUMBER')}=${step}`); s.step(`SET:${names.id('MODE_DIGITAL_ND')}=${on}`); } finally { PlaySession.SET_HOOKS = hooks; }
  ca.pump(); idle(500);
  press('menu', 800); press('menu', 1500);          // (the application builds its sequence anew, 4.3.78)
};
// a session with Live ND at step (0: off), and what it holds
async function start(step, extra = {}) {
  const x = await open(extra);
  x.pl.run_input({ type: 'scene', change: { liveview: true } }); x.ca.pump(); x.idle(300);   // (without it every picture is black)
  await set(x, step ? 1 : 0, step || 1);
  const { s, lab, ca, take } = x, unit = lab.sim.m.devices.dspeng;
  x.flags = [];
  if (ON_LAB_MODEL) lab.observe(AFTER, (l, r) => x.flags.push(r.d0 >>> 0), 'test');
  x.press = (ms = 0) => { try { x.release(400); if (ms) x.idle(ms); return null; } catch (e) { return e.message; } };
  x.used = () => x.pl.stand_ins_in_use();
  x.callbacks = () => take.requests.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.token === TOKEN).map((q) => q.status);
  x.jobs = () => s.cpu1.dsp.nd_jobs; x.runs = () => unit.runs;
  x.pictures = () => ca.images.map((im) => {
    const v = openVolume((lba, n) => s.storage.card.read(lba, n)), b = v.data(v.find(im.file.path.replace(/^C:\\/, '').replaceAll('\\', '/'))), y = decodeJpeg(b).components[0].samples;
    const exif = readExif(b)?.exif, [n, d] = exif?.get(EXPOSURE_TIME) ?? [0, 1], luma = y.reduce((a, c) => a + c, 0) / y.length;
    return { stacked: stackedImage(exif?.get(MAKER_NOTE) ?? []), seconds: n / d, luma, spread: y.reduce((a, c) => Math.max(a, Math.abs(c - luma)), 0) };
  });
  return x;
}
const close = (x) => { try { x?.pl.close_session(); } catch { /* the session has stopped */ } };
const part = async (what, run) => { const t = tester(); try { await run(t.ok); } catch (e) { t.ok(false, `${what}: ${String(e?.stack ?? e).slice(0, 900)}`); } return { checks: t.checks, bad: t.bad }; };

export const ndSession = () => part('Live ND at ND8', async (ok) => {
  const off = await start(0), plain = off.press(), [still] = off.pictures();
  ok(plain === null && off.ca.card_images() === 1 && off.runs() === 0 && !off.jobs().length && off.take.uhs_frames === 0 && off.main().every((v) => v === 0), `control: the setting off: one picture, no frame of a burst, no DSP run: ${plain?.slice(0, 300) ?? ''} ${off.ca.card_images()} ${off.runs()}`);
  ok(!off.used().some((n) => n === 'S-NDSUM' || n === 'A-NDSUM-1' || n === 'S-DSPENG'), `control: none of the sum's stand-ins: ${off.used().filter((n) => /ND|DSP/.test(n))}`);
  ok(still.stacked?.[0] !== STACKED_ND, `control: its StackedImage ${still.stacked}`);
  close(off);
  const x = await start(3);
  const stop = x.press();
  ok(stop === null && x.main().every((v) => v === 0), `S2 ends with TAKE_MAIN in state 0 and nothing pending: ${stop?.slice(0, 500) ?? ''} ${x.main()}`);
  const [job] = x.jobs(), [p] = x.pictures();
  ok(x.take.uhs_frames === 8 && x.runs() === 2 && x.jobs().length === 1 && job.count === 8 && new Set(job.frames.map((f) => f.address)).size === 8 && !job.frames.some((f) => f.address === job.target.address), `eight frames, one job of the eight on two channels: ${x.take.uhs_frames} ${x.runs()} ${JSON.stringify(x.jobs())}`);
  ok(x.ca.card_images() === 1 && x.files().length === 1, `one file: ${x.files()}`);
  ok(p.stacked?.join() === `${STACKED_ND},8`, `its StackedImage: ${p.stacked}, want ${STACKED_ND},8`);
  ok(still.luma > 50 && Math.abs(p.luma - still.luma) < 3, `as bright as the picture with the setting off, which is not black: ${p.luma.toFixed(2)}, ${still.luma.toFixed(2)}`);
  const frame_s = x.s.scene.captures.at(-1).shutter_s;
  ok(x.s.scene.captures.length === 8 && Math.abs(Math.log2(p.seconds / (8 * frame_s))) < 0.1, `eight captures, whose times make the file's: ${x.s.scene.captures.length} of ${frame_s} s, ${p.seconds} s`);
  ok(x.callbacks().join() === '0', `the job's callback has the status 0: ${x.callbacks()}`);
  if (ON_LAB_MODEL) ok(x.flags.join() === '16', `ISEQ_MAIN's flag: ${x.flags}, want the bit 16`);
  ok(NAMES.every((n) => x.used().includes(n)), `the stand-ins in use: ${NAMES.filter((n) => !x.used().includes(n))} missing`);
  // (frames of one level each: black and grey 200 in turn; half the light of grey 200 is 200 x 0.5 ** (1 / 2.2) = 146)
  const own = x.s.picture_frame, asked = [];
  x.s.picture_frame = function picture_frame(view, size) { return view?.picture ? own.call(this, view, size) : this.black_frame(size, asked.push(view?.frame_no) % 2 ? 0 : 200); };
  const again = x.press(), [, q] = x.pictures();
  x.s.picture_frame = own;
  ok(again === null && x.files().length === 2 && x.jobs().length === 2 && q.stacked?.join() === `${STACKED_ND},8`, `a second press, a second file: ${again?.slice(0, 300) ?? x.files()}`);
  ok(asked.length === 8 && new Set(asked).size === 8 && Math.abs(q.luma - 146) < 2 && q.spread <= 3, `its picture is the mean of the eight frames put in: ${asked.length} frames, the level ${q.luma.toFixed(2)}, want 146, at most ${q.spread.toFixed(1)} off`);
  close(x);
});

export const ndSteps = () => part('Live ND at its largest step', async (ok) => {
  const x = await start(TOP), n = 1 << TOP, stop = x.press(50 * n), [job] = x.jobs();
  ok(stop === null && x.main().every((v) => v === 0) && x.ca.card_images() === 1, `ND${n}: one picture: ${stop?.slice(0, 500) ?? x.main()} ${x.ca.card_images()}`);
  ok(job?.count === n && new Set(job.frames.map((f) => `${f.high}:${f.address}`)).size === n && (TOP < 7 || job.frames.some((f) => f.high)), `ND${n}: a job of ${job?.count} frames${TOP < 7 ? '' : ', some past 4 GB'}`);
  ok(x.pictures()[0]?.stacked?.join() === `${STACKED_ND},${n}`, `ND${n}: StackedImage ${x.pictures()[0]?.stacked}`);
  close(x);
});

export const ndControls = () => part('Live ND\'s controls', async (ok) => {
  const h = await start(3, { x_mutant: 'ndsum-hang' }), stop = h.press();
  ok(/S-NDSUM: TAKE_MAIN tells the application of Live ND's picture, the shot \d+, with no sum of its frames made/.test(stop ?? '') && h.ca.card_images() === 0, `ndsum-hang: the picture is refused by name, no file: ${stop?.slice(0, 400)} ${h.ca.card_images()}`);
  ok(h.callbacks().join() === `${REFUSED}` && h.runs() === 2, `ndsum-hang: the callback's status ${h.callbacks()}, want ${REFUSED}`);
  if (ON_LAB_MODEL) ok(h.flags.join() === '32', `ndsum-hang: ISEQ_MAIN's flag ${h.flags}, want the bit 32`);
  close(h);
  const r = await start(3, { x_mutant: 'ndsum-refused' }), none = r.press(2000), log = r.lab.kernel.errors.find(([c]) => c === SUBMIT_LOG);
  ok(none === null && r.main()[0] === STATE && r.ca.card_images() === 0 && r.runs() === 0, `ndsum-refused: no stop, no picture, TAKE_MAIN in state ${r.main()[0]}, want ${STATE}: ${none?.slice(0, 300) ?? ''}`);
  ok(r.callbacks().length === 0 && r.flags.length === 0 && JSON.stringify(log ?? null).includes(`${REFUSED}`), `ndsum-refused: ISEQ_MAIN logs ${REFUSED} and there is no callback: ${JSON.stringify(log)} ${r.callbacks()}`);
  close(r);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: ndUnits, rules: ndRules, session: ndSession, steps: ndSteps, controls: ndControls }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
  const none = which.find((k) => !parts[k]);
  if (none) { console.error(`test_livend.mjs: ${none}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which) {
    const r = await parts[k]();
    console.log(`Live ND on ${MODEL}, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
