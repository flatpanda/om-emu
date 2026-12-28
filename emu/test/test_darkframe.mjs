// Noise Reduction's dark frame (src/lab/take.mjs STILL.dark, nd_request, darksub; src/lab/camapp.mjs takepic_dark_*;
// src/lab/hotpix.mjs A-HOTPIX-1; src/dev/imgraw.mjs A-IMGRAW-2; docs/hle-gaps/4.3.md 4.3.108): when TAKE_MAIN asks for
// one, the second exposure as long as the first, and what the image library takes off it
//   dfUnits     (firmware-free) the hot pixels: the same sites each time, inside the developed frame, growing with the
//               time and the ISO up to the limit, no other pixel changed; the dark frame's Bayer frame; a frame brought
//               to other levels and back
//   dfRule      TAKE_MAIN's rule (0x503ba885), called with blocks of its own: AUTO's limits of the exposure time by the
//               ISO at two temperatures, ON always, OFF never, an exposure held open with AUTO
//   dfStill     mode M at 8 s, a dark scene with hot pixels. Noise Reduction AUTO: the exposure, then the message and
//               its countdown on the display for as long again, one file after 16 s, the library's subtraction run on
//               the pipeline block, no hot pixel in the picture. OFF (the control): one exposure, no message, one file
//               after 8 s, the hot pixels in the picture. AUTO without them, at ISO 80: the job runs for its gain
//   dfNd        Live ND at 4 s and ND4, the electronic shutter's noise reduction (MODE_ELECTRIC_NR) AUTO: four frames,
//               four dark ones as long after each other (4.3.101), two jobs of the DSP, the message with its countdown
//               by half seconds, the subtraction, one file, TAKE_MAIN back in state 0.
//               OFF: the four frames alone. The mutant nd-nodark, the lab as it was: refused by name, no file
//   dfModes     what a dark frame with hot pixels leaves for the shots after it: an ART bracket at 8 s, then a picture at
//               1/250 s in other light, which is of that scene; a multiple exposure at 8 s, whose frames the library adds
//               with the words of the dark frames' job still in the unit, and a single picture at 8 s after it, taken
//               less its dark frame with the sum's words there
//   dfTripod    a High Res Shot on a tripod at 4 s, AUTO: one dark frame after the eighth, as long, for all of them, and
//               the library's job asked for each; the file; the next picture. OFF (the control): no dark frame
//   dfGivenUp   (E143) TAKE_EXEC 14, which gives the shot up, 1 s into the dark frame of that High Res Shot, and of a
//               still at 8 s: the dark frame's end then and not at its full time, TAKE_MAIN back in state 0. After the
//               still the next picture is taken. The test posts the command itself, so the application does not know:
//               it still asks REC for the High Res Shot's file, whose eight records TAKE has cleared (X), and the lab
//               refuses that request by name
//   dfGain      docs/hle-gaps/4.3.md 4.3.120: an even grey at 8 s without hot pixels. ISO 80: the job runs, the library's CPU
//               part has the gain 269 and its histogram reaches TAKE; the .ORF, less its black, is 269 / 256 times the one
//               with Noise Reduction off. ISO 200: S-DARKSUB's status, no CPU part, and with hot pixels, where the job
//               runs, the two are equal. Control: the mutant dark-nogain, the lab as it was
//   dfRoutes    where the choice of the job's route is not the plain one (4.3.120): the scene's exposure set by hand, whose
//               ISO is not the request's, both ways round; OM_EMU_REC_WB=off, where the lab cannot make the shot's levels:
//               the file with S-DARKSUB's status, and with hot pixels a refusal by name; an ART bracket, whose picture and
//               .ORF have the gain
//   dfControl   the mutant darksub-status (the job not run) with hot pixels: the picture is refused by name
//   node emu/test/test_darkframe.mjs [units|rule|still|nd|modes|tripod|givenup|gain|routes|control]   (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL, A } from '../src/fw/model.mjs';
import { blackRaw, levelled, sceneRaw } from '../src/lab/rawscene.mjs';
import { addHot, hotSites, hotGain, SITES, LIMIT } from '../src/lab/hotpix.mjs';
import { unpackRow } from '../src/dev/imgraw.mjs';
import { rawFrame } from '../src/lab/rawframe.mjs';
import { PARAMS, decode } from '../src/dev/ciccodec.mjs';
import { ifd } from './test_raw.mjs';
import { applySceneChange, defaultScene } from '../src/lab/scene.mjs';
import { openVolume } from '../refs/volume.mjs';
import { screenTexts } from '../src/lab/menuwalk.mjs';
import { settingNames } from '../host/setnames.mjs';
import { pack } from '../src/util/bytes.mjs';
import { open } from './test_takeproxy.mjs';

const EIGHT = -768, FOUR = -512, AUTO = 16, MESSAGE = /Noise reduction in progress/;
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const s16 = (v) => (v << 16) >> 16;

export function dfUnits() {
  const t = tester(), { ok } = t;
  const G = { stride: 60, width: 60, height: 44, crop: [48, 36] }, BYTES = 96, pixels = (d) => Array.from({ length: 44 }, (_, y) => { const r = new Uint16Array(60); unpackRow(d.subarray(y * BYTES, (y + 1) * BYTES), r); return [...r]; });
  const black = blackRaw(G, { black: 256 }), sites = hotSites(G), at = new Map();
  hotSites({ ...G, width: 58 });                         // (another frame: the sites of G are made again, not kept)
  const again = hotSites(G);
  ok(pixels(black).every((r) => r.every((v) => v === 256)), 'a frame of the black level alone');
  ok(sites.length === SITES && again !== sites && JSON.stringify(again) === JSON.stringify(sites) && sites.slice(0, 2).map(({ x, y }) => [x, y]).join() === '48,23,34,17' && sites.every(({ x, y, rate }) => x >= 6 && x < 54 && y >= 4 && y < 40 && rate >= 3 && rate <= 120), `the sites: the same each time they are made and in every session, inside the developed frame: ${JSON.stringify(sites.slice(0, 2))}`);
  const hot = { seconds: 8, iso: 200 };
  for (const { x, y, rate } of sites) at.set(`${x},${y}`, (at.get(`${x},${y}`) ?? 256) + hotGain(rate, hot));
  const got = pixels(addHot(blackRaw(G, { black: 256 }), G, hot));
  ok(got.every((r, y) => r.every((v, x) => v === Math.min(4095, at.get(`${x},${y}`) ?? 256))), 'each site has its gain, at even and odd columns, and no other pixel changed');
  ok(hotGain(10, { seconds: 1, iso: 200 }) === 10 && hotGain(10, { seconds: 4, iso: 200 }) === 40 && hotGain(10, { seconds: 4, iso: 800 }) === 160 && hotGain(120, { seconds: 60, iso: 6400 }) === LIMIT && 4 * (256 + LIMIT) < 2000, 'a gain grows with the time and the ISO up to the limit, which keeps a dark frame below the level 2000');
  ok(addHot(blackRaw(G, { black: 256 }), G, null).every((v, i) => v === black[i]), 'no exposure of hot pixels: the frame as it was');
  // a frame by one white balance brought to another: that one's own, a step of the 12 bits off at most
  const one = { black: 256, white: 4095, wb: [128, 128, 128, 128] }, two = { black: 256, white: 4000, wb: [264, 128, 128, 225] };
  const ramp = [8, 6, Array.from({ length: 6 }, (_, y) => Uint8Array.from({ length: 16 }, (_, i) => (i & 1 ? 128 : 40 + 9 * i + 5 * y)))];
  const a = pixels(levelled(sceneRaw(ramp, G, one), G, one, two)), b = pixels(sceneRaw(ramp, G, two));
  ok(a.every((r, y) => r.every((v, x) => Math.abs(v - b[y][x]) <= 1)) && a[10][20] !== pixels(sceneRaw(ramp, G, one))[10][20], 'a frame brought to other levels');
  // a Bayer handle past its pool's first region is refused with the region's own count
  const words = { 0x108: 0x200, 0x204: 0, 0x200: 0x300, 0x308: 0x400, 0x20C: 0x1000, 0x208: 0x10000 }, R = { bayer: 1, mm_addr: 2, banks: 0x104, pool_addr: 0x400, pool_count: 16 };
  const lab = { kernel: { errors: [] }, call: (f) => (f === R.bayer ? { d0: 5 } : { d0: 0x14000 }), sim: { u32: (p) => words[p] ?? 0, read: (p, n) => (p === 0x210 ? Uint8Array.of(4, 0) : new Uint8Array(n)) } };
  let past = '';
  try { rawFrame(lab, { id: 1 }, R, null); } catch (e) { past = e.message; }
  ok(/is not block 5 of its pool's first region \(base 0x00010000, block 0x1000, 4 blocks\)/.test(past), `a handle past the first region: ${past}`);
  const on = applySceneChange(defaultScene(), { hot_pixels: 'on' }), off = applySceneChange(on, { hot_pixels: 'off' });
  let threw = '';
  try { applySceneChange(on, { hot_pixels: 'maybe' }); } catch (e) { threw = e.message; }
  ok(on.hot_pixels === true && !Object.hasOwn(off, 'hot_pixels') && !Object.hasOwn(defaultScene(), 'hot_pixels') && /hot_pixels "maybe": on or off/.test(threw), `the scene's option: off by default, on, off: ${threw}`);
  return { checks: t.checks, bad: t.bad };
}

// A session in the mode with the settings by name, the exposure time turned to tv (the dial: the key's own setter
// refuses a write there)
async function start({ mode = 'M', tv = EIGHT, settings = {}, hot = false, ev = -1, extra = {} }) {
  const { PlaySession } = await import('../src/lab/play.mjs'), names = settingNames(MODEL), x = await open(extra), { s, ca, lab, idle, take } = x;
  x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart', ev, ...(hot && { hot_pixels: 'on' }) } }); ca.pump(); idle(300);
  // The exposure follows the scene between inputs (S-AELOOP), and ISO AUTO would bring the chart's white to the raw data's
  // limit: ten steps of the compensation under it, set at P, the ISO is 80, where the job's gain is 269 and its base 975
  for (let k = 0; k < 10; k++) { s.dial_input('sub', 1); ca.pump(); idle(150); }
  if (s16(lab.get(2)) !== -853) throw new Error(`the sub dial does not reach -853 of MODE_EXPREV: ${s16(lab.get(2))}`);
  s.switch_input('mode_dial', s.status().mode_dial_positions.findIndex((p) => p.name === mode)); ca.pump(); idle(1500);
  x.set = (list) => { const hooks = PlaySession.SET_HOOKS; PlaySession.SET_HOOKS = 20000; try { for (const [n, v] of Object.entries(list)) s.step(`SET:${names.id(n)}=${v}`); } finally { PlaySession.SET_HOOKS = hooks; } ca.pump(); idle(300); };
  x.set(settings);
  const read = () => s16(lab.get(4));
  for (let k = 0, by = 1; tv !== null && read() !== tv; k++) {
    if (k > 70) throw new Error(`the dial does not reach the exposure time ${tv}: ${read()}`);
    const was = read(); s.dial_input('main', by); ca.pump(); idle(150);
    if (Math.abs(read() - tv) > Math.abs(was - tv) || (read() === was && k === 1)) by = -by;   // (at the end of the range nothing moves)
  }
  idle(300);
  if (settings.MODE_DIGITAL_ND) for (const ms of [800, 1500]) { s.key('menu', 'down'); ca.pump(); idle(100); s.key('menu', 'up'); ca.pump(); idle(ms); }   // (4.3.78)
  // a press and what the display says until a further file is written, or limit ms: {stop, times: the countdown,
  // message: s the message stands, end_s: lab s to the file}
  x.press = (limit, step = 250) => {
    const n = x.files().length, t0 = lab.lab_time(), at = () => (lab.lab_time() - t0) / 1e9, r = { stop: null, times: [], message: null, end_s: null };
    const key = (k, d, ms) => { s.key(k, d); ca.pump(); if (ms) idle(ms); };
    try {
      key('s1', 'down', 400); key('s2', 'down', 200); key('s2', 'up', 100); key('s1', 'up', 0);
      while (at() * 1000 < limit && r.end_s === null) {
        idle(step);
        const text = screenTexts(lab.draw_log, s.frame('boundary')).map((v) => v.text).join('\n'), time = /\d\d:\d\d\.\d/.exec(text)?.[0];
        if (MESSAGE.test(text)) { r.message ??= at(); if (time && r.times.at(-1) !== time) r.times.push(time); }
        if (x.files().length > n) r.end_s = at();
      }
      idle(500);
    } catch (e) { r.stop = e.message; }
    return r;
  };
  x.pipe = lab.sim.m.devices.imgpipe;
  // the last picture against the scene's own: the pixels more than 12 of the 255 steps brighter
  x.specks = () => {
    const v = [...ca.views.values()].at(-1), { picture, ...own } = v, [w, h, rows] = picture ?? s.picture_frame(own), plain = s.picture_frame(own, [w, h])[2];
    let n = 0;
    for (let y = 0; y < h; y++) for (let i = 0; i < 2 * w; i += 2) if (rows[y][i] - plain[y][i] > 12) n++;
    return n;
  };
  x.used = () => x.pl.stand_ins_in_use(); x.jobs = () => s.cpu1.dsp.nd_jobs; x.rested = () => x.main().every((v) => v === 0);
  x.end = () => { try { x.pl.close_session(); } catch { /* the session has stopped */ } };
  return x;
}
// a RAW picture's means by Bayer colour, less the black level 256, over the middle of an even grey (docs/owner-evidence.md's
// noise reduction request, as an owner's pair of files would be measured)
function greyOf(b) {
  const i0 = ifd(b, new DataView(b.buffer, b.byteOffset, b.length).getUint32(4, true)), at = i0[0x111].v, w = i0[0x100].v, h = i0[0x101].v;
  const px = decode(b.subarray(at, at + i0[0x117].v), { width: w, height: h, depth: 12 }, PARAMS), sum = [0, 0, 0, 0];
  for (let y = (h >> 2) & ~1; y < 3 * h >> 2; y++) for (let x = (w >> 2) & ~1; x < 3 * w >> 2; x++) sum[(y & 1) * 2 + (x & 1)] += px[y * w + x] - 256;
  return sum.map((v) => v / (((3 * h >> 2) - ((h >> 2) & ~1)) * ((3 * w >> 2) - ((w >> 2) & ~1)) / 4));
}
const part = async (what, run) => { const t = tester(); try { await run(t.ok); } catch (e) { t.ok(false, `${what}: ${String(e?.stack ?? e).slice(0, 900)}`); } return { checks: t.checks, bad: t.bad }; };

export const dfRule = () => part('the rule', async (ok) => {
  const RULE = A(0x503BA885), TEMPERATURE = A(0x5004F4AB), x = await open(), { lab } = x;
  let celsius = 25;
  lab.hook(TEMPERATURE, (h, r) => h.finish(r, { d0: celsius }), 'test');
  // the block the start 0x503b15cd builds for a single picture: +4 the drive, +6 Tv, +8 Sv, +10 the setting
  const rule = (nr, tv, sv, drive = 0, at11 = 0) => lab.call(RULE, { a0: lab.alloc(pack('<BBBBBBhHBBBB', 1, 0, 0, 0, drive, 0, tv, sv, nr, at11, 0, 0), 4) }, null, null, 2000000).d0 & 0xFF;
  // [Sv, the shortest Tv of AUTO's dark frame]: Tv in 1/256 EV of the time, -512 4 s, 0 1 s, 512 1/4 s
  const limits = (rows) => rows.filter(([sv, tv]) => rule(AUTO, tv, sv) !== 1 || rule(AUTO, tv + 1, sv) !== 0).map((r) => r.join());
  ok(limits([[1536, -512], [1792, -512], [1793, -256], [2304, -256], [2305, 0]]).length === 0, `25 degrees: 4 s to ISO 400, 2 s to ISO 1600, 1 s above: ${limits([[1536, -512], [1792, -512], [1793, -256], [2304, -256], [2305, 0]]).join(' ')} differ`);
  celsius = 40;
  const warm = [[1536, -512], [1537, -256], [1792, -256], [1793, 0], [2048, 0], [2049, 256], [2304, 256], [2305, 512]];
  ok(limits(warm).length === 0, `40 degrees: 4 s to ISO 200, 2 s to 400, 1 s to 800, 1/2 s to 1600, 1/4 s above: ${limits(warm).join(' ')} differ`);
  ok(rule(1, 2048, 1536) === 1 && rule(0, EIGHT, 1536) === 0 && rule(0, -32768, 1536) === 0 && rule(AUTO, -32768, 1536) === 1, 'ON at 1/250 s: one; OFF at 8 s and held open: none; AUTO held open: one');
  ok(rule(1, EIGHT, 1536, 4) === 0 && rule(1, EIGHT, 1536, 4, 1) === 1, 'the high-speed states\' drive: none, but for Live ND');
  try { x.pl.close_session(); } catch { /* the session has stopped */ }
});

export const dfStill = () => part('a still of 8 s', async (ok) => {
  const x = await start({ hot: true, settings: { MODE_NR: AUTO } }), a = x.press(24000), clear = x.specks();
  ok(a.stop === null && a.message > 8 && a.message < 10.5 && a.end_s - a.message > 7 && a.end_s < 19 && x.files().length === 1 && x.rested(), `AUTO: the message after the exposure, the file after the dark frame, as long: ${JSON.stringify(a).slice(0, 500)} ${x.files()} ${x.main()}`);
  ok(a.times.length >= 14 && a.times.every((v, i) => i === 0 || v < a.times[i - 1]) && a.times.at(-1) === '00:00.5', `AUTO: the display counts down by half seconds: ${a.times}`);
  const last = x.pipe.last();
  ok(x.pipe.dark_runs === 1 && x.take.darksubs === 0 && last.kind === 2 && last.gain === 269 && last.base === 975 && last.levels.join() === '15800,2000,2000' && last.over.join() === '0,0', `AUTO: the library's kind 2 on the pipeline block: ${JSON.stringify(last)}`);
  ok(['A-IMGRAW-2', 'A-HOTPIX-1', 'S-RAWSCENE'].every((n) => x.used().includes(n)) && !x.used().includes('S-DARKSUB'), `AUTO: the stand-ins in use: ${x.used().filter((n) => /DARK|HOT|RAW/.test(n))}`);
  x.set({ MODE_NR: 0 });
  const b = x.press(24000), seen = x.specks();
  ok(b.stop === null && b.message === null && b.end_s > 8 && b.end_s < 10.5 && x.files().length === 2 && x.pipe.dark_runs === 1 && x.rested(), `OFF (control): one exposure, no message, its file: ${JSON.stringify(b).slice(0, 500)} ${x.files()}`);
  ok(clear === 0 && seen > 30, `the hot pixels are in the picture without the dark frame alone: ${seen}, with it ${clear}`);
  x.pl.run_input({ type: 'scene', change: { hot_pixels: 'off' } }); x.set({ MODE_NR: AUTO });
  const c = x.press(24000);
  ok(c.stop === null && c.message > 8 && x.files().length === 3 && x.take.darksubs === 0 && x.pipe.dark_runs === 2 && x.pipe.last().gain === 269 && x.used().every((n) => n !== 'S-DARKSUB'), `AUTO without hot pixels, at ISO 80: the job runs for its gain: ${JSON.stringify(c).slice(0, 300)} ${x.take.darksubs} ${x.pipe.dark_runs}`);
  x.end();
});

const ND4 = { MODE_DIGITAL_ND_NUMBER: 2, MODE_DIGITAL_ND: 1 };
export const dfNd = () => part('Live ND at 4 s', async (ok) => {
  const x = await start({ mode: 'S', tv: FOUR, hot: true, settings: { ...ND4, MODE_ELECTRIC_NR: AUTO } }), a = x.press(40000), clear = x.specks(), jobs = x.jobs();
  ok(a.stop === null && a.message !== null && a.end_s !== null && x.files().length === 1 && x.rested(), `AUTO: the message, one file, TAKE_MAIN in state 0: ${JSON.stringify(a).slice(0, 500)} ${x.files()} ${x.main()}`);
  ok(a.message > 16 && a.message < 19 && a.end_s - a.message > 15 && a.times[0] === '00:16.0' && a.times.length >= 29 && a.times.every((v, i) => i === 0 || v < a.times[i - 1]) && a.times.at(-1) === '00:00.5', `AUTO: the display's time is the four frames', and counts down by half seconds: ${a.message} ${a.end_s} ${a.times}`);
  ok(x.take.uhs_frames === 8 && jobs.length === 2 && jobs.every((j) => j.count === 4) && jobs[0].target.address !== jobs[1].target.address, `AUTO: four frames and four dark ones, a job of the DSP each: ${x.take.uhs_frames} ${JSON.stringify(jobs.map((j) => [j.count, j.target.address]))}`);
  const last = x.pipe.last();
  ok(x.pipe.dark_runs === 1 && x.take.darksubs === 0 && last.kind === 2 && last.gain === 256 && last.base === 1024 && last.src === jobs[0].target.address && last.src2 === jobs[1].target.address, `AUTO: the second job's frame is taken off the first's: ${JSON.stringify(last)}`);
  x.set({ MODE_ELECTRIC_NR: 0 });
  const b = x.press(24000), seen = x.specks();
  ok(b.stop === null && b.message === null && b.end_s > 16 && x.files().length === 2 && x.take.uhs_frames === 12 && x.jobs().length === 3 && x.pipe.dark_runs === 1 && x.rested(), `OFF (control): the four frames alone: ${JSON.stringify(b).slice(0, 500)} ${x.take.uhs_frames}`);
  ok(clear === 0 && seen > 30, `the hot pixels are in Live ND's picture without the dark frames alone: ${seen}, with them ${clear}`);
  x.end();
  const old = await start({ mode: 'S', tv: FOUR, settings: { ...ND4, MODE_ELECTRIC_NR: AUTO }, extra: { x_mutant: 'nd-nodark' } }), c = old.press(24000);
  ok(/S-STLCAP: the still request 7/.test(c.stop ?? '') && old.files().length === 0, `the mutant nd-nodark: refused by name: ${c.stop?.slice(0, 300)}`);
  old.end();
});

export const dfModes = () => part('after a dark frame', async (ok) => {
  const x = await start({ hot: true, settings: { MODE_NR: AUTO } }), { s, ca, lab, idle } = x;
  const menus = () => { for (const ms of [500, 500]) { s.key('menu', 'down'); ca.pump(); s.key('menu', 'up'); ca.pump(); idle(ms); } };
  const turn = (tv) => { for (let k = 0, by = 1; s16(lab.get(4)) !== tv && k < 90; k++) { const was = s16(lab.get(4)); s.dial_input('main', by); ca.pump(); idle(150); if (Math.abs(s16(lab.get(4)) - tv) > Math.abs(was - tv)) by = -by; } return s16(lab.get(4)); };
  x.set({ MODE_BRACKET_PICT_VIVID: 1, MODE_BRACKET_PICT_ONOFF: 1 });
  const a = x.press(24000), runs = x.pipe.dark_runs;
  ok(a.stop === null && x.files().length === 1 && runs === 1, `an ART bracket at 8 s: its file, the dark frame taken off its Bayer frame: ${a.stop?.slice(0, 300)} ${x.files()} ${runs}`);
  x.set({ MODE_BRACKET_PICT_ONOFF: 0 });
  x.pl.run_input({ type: 'scene', change: { preset: 'grey', ev: 12 } }); ca.pump(); idle(300);
  const tv = turn(2048), b = x.press(4000), v = [...ca.views.values()].at(-1), { picture, ...own } = v, [w, h, rows] = picture, plain = s.picture_frame(own, [w, h])[2];
  let far = 0;
  for (let y = 0; y < h; y += 3) for (let i = 0; i < 2 * w; i += 6) far += Math.abs(rows[y][i] - plain[y][i]) > 12;
  ok(tv === 2048 && b.stop === null && x.files().length === 2 && far === 0, `then 1/250 s: a picture of the scene there is now: ${tv} ${b.stop} ${x.files()}, ${far} pixels are not its`);
  x.pl.run_input({ type: 'scene', change: { preset: 'chart', ev: -1 } }); ca.pump(); idle(300);
  turn(EIGHT);
  const hooks = s.constructor.SET_HOOKS;
  const frames = (n) => { s.constructor.SET_HOOKS = 1e6; try { s.step(`SET:266=${n}`); } finally { s.constructor.SET_HOOKS = hooks; } ca.pump(); idle(300); menus(); };
  frames(2);
  const c = [x.press(20000), x.press(24000)], sum = x.pipe.last();
  ok(c.every((r) => r.stop === null) && x.files().length === 3 && x.pipe.dark_runs === runs + 2 && sum.kind === 11 && x.main().every((n) => n === 0), `a multiple exposure at 8 s: one file, each frame's dark frame taken off, then their sum: ${c.map((r) => r.stop?.slice(0, 300))} ${x.files()} ${x.pipe.dark_runs} ${sum.kind}`);
  frames(0);
  const d = x.press(24000), last = x.pipe.last();
  ok(d.stop === null && x.files().length === 4 && last.kind === 2 && last.over.join() === '0,0' && x.specks() === 0, `and 8 s after it: the picture less its dark frame: ${d.stop?.slice(0, 300)} ${x.files()} ${JSON.stringify(last)} ${x.specks()}`);
  x.end();
});

export const dfTripod = () => part('a High Res Shot on a tripod at 4 s', async (ok) => {
  const x = await start({ tv: FOUR, settings: { MODE_NR: AUTO } }), { s, ca, lab, take, idle } = x, asked = [], own = take.tripod_dark?.bind(take);
  const file = () => ca.images.filter((i) => i.file).at(-1)?.size?.join();
  if (own) take.tripod_dark = (h, r, q, id, cb) => { asked.push([lab.lab_time() / 1e6, id === 7 ? lab.sim.read(lab.sim.u32(q + 64) >>> 0, 1)[0] : id]); return own(h, r, q, id, cb); };
  const { setRow } = await import('./test_highres.mjs'), row = (n, v) => setRow(x, settingNames(MODEL).id(n), v);
  const mode = (on) => { row('MODE_PIXSHIFT_SR_MENU', on); for (const ms of [800, 1500]) { s.key('menu', 'down'); ca.pump(); idle(100); s.key('menu', 'up'); ca.pump(); idle(ms); } if (on) row('MODE_QUALITY', 34); };
  const shoot = () => { try { return x.press(60000).stop; } catch (e) { return e.message; } };
  mode(1);
  const stop = shoot(), kinds = asked.map((a) => a[1]).join(), sent = asked.findIndex((a) => a[1] === 1), wait = (asked.find((a) => a[1] === 6)?.[0] ?? 0) - (asked[sent]?.[0] ?? 0);
  ok(stop === null && x.files().length === 1 && file() === '5760,4320' && x.main().every((v) => v === 0), `AUTO: one file, TAKE_MAIN in state 0: ${stop?.slice(0, 400)} ${x.files()} ${file()} ${x.main()}`);
  ok(kinds === '0,1,9,6,137' && wait >= 4000 && wait < 4100 && take.tripod_darks === 1, `AUTO: one dark frame of the exposure's 4 s: the requests ${kinds}, ${wait.toFixed(0)} ms`);
  ok(take.darksubs === 8 && x.used().includes('S-DARKSUB'), `AUTO: taken off each of the eight, S-DARKSUB's status: ${take.darksubs}`);
  x.set({ MODE_NR: 0 });
  const plain = shoot();
  ok(plain === null && x.files().length === 2 && take.tripod_darks === 1 && take.darksubs === 8, `OFF (control): none: ${plain?.slice(0, 400)} ${x.files()} ${take.tripod_darks} ${take.darksubs}`);
  mode(0);
  const one = shoot();
  ok(one === null && x.files().length === 3 && file() !== '5760,4320' && x.main().every((v) => v === 0), `then a single picture: ${one?.slice(0, 400)} ${x.files()} ${file()}`);
  x.end();
});

export const dfGivenUp = () => part('a shot given up in its dark frame', async (ok) => {
  if (MODEL !== 'E143') return;                                       // (the send and TAKE_EXEC's id are E143's)
  const { setRow } = await import('./test_highres.mjs'), SEND = 0x502CE57B, TAKE_EXEC = 0x5A, GIVE_UP = 14;
  for (const highres of [true, false]) {
    const x = await start({ tv: highres ? FOUR : EIGHT, settings: { MODE_NR: AUTO } }), { s, ca, lab, take, idle } = x, what = highres ? 'High Res Shot' : 'a still', full = highres ? 4000 : 8000;
    if (highres) {
      const row = (n, v) => setRow(x, settingNames(MODEL).id(n), v);
      row('MODE_PIXSHIFT_SR_MENU', 1); for (const ms of [800, 1500]) { s.key('menu', 'down'); ca.pump(); idle(100); s.key('menu', 'up'); ca.pump(); idle(ms); }
      row('MODE_QUALITY', 34);
    }
    let sent = null, ended = null, stop = null;
    const now = () => lab.lab_time() / 1e6, dark = () => (highres ? take.dark_due !== null : !!take.still_capture_open()?.exposed);
    const key = (k, d, ms) => { s.key(k, d); ca.pump(); if (ms) idle(ms); };
    try {
      key('s1', 'down', 400); key('s2', 'down', 200); key('s2', 'up', 100); key('s1', 'up', 0);
      for (let k = 0; k < 1200 && !dark(); k++) idle(50);
      ok(dark(), `${what}: its dark frame has begun: ${x.main()}`);
      idle(1000); sent = now();
      lab.call(SEND, { d0: TAKE_EXEC, d1: 16, a0: lab.alloc(pack('<IIII', 0, 0, GIVE_UP, 0), 4), a1: 0xFFFFFFFF }, null, null, 2000000);
      ca.pump();
      for (let k = 0; k < 400 && dark(); k++) idle(20);
      ended = now(); idle(4000);
    } catch (e) { stop = e.message; ended ??= now(); }
    const known = highres ? /asks REC for one file of the 8 frames/.test(stop ?? '') : stop === null;
    ok(known && sent !== null && !dark() && ended - sent < 1000, `${what}: given up 1 s into its dark frame of ${full / 1000} s, which ends ${(ended - sent).toFixed(0)} ms later: ${stop?.slice(0, 400)}`);
    ok(x.main().every((v) => v === 0), `${what}: TAKE_MAIN back in state 0: ${x.main()}, files ${x.files()}`);
    if (highres) { x.end(); continue; }
    const n = x.files().length, next = x.press(60000);
    ok(next.stop === null && x.files().length === n + 1 && x.main().every((v) => v === 0), `${what}: the next picture: ${next.stop?.slice(0, 400)} ${x.files()} ${x.main()}`);
    x.end();
  }
});

// The library's CPU part, which gives the reduced picture the job's gain and counts its histogram (0x504908ae -> 0x50480805,
// D), found from TAKE's call of the job: the first far call behind the job's `cmp 256,d1`
function cpuPart(lab) {
  const img = (at, n) => lab.sim.read(at, n), rel = (at) => { const b = img(at, 5); if (b[0] !== 0xDD) throw new Error(`no far call at ${at.toString(16)}`); return at + (b[1] | b[2] << 8 | b[3] << 16 | b[4] << 24) >>> 0; };
  const job = rel(A(0x503BDD9C)), code = img(job, 0x180), at = code.findIndex((v, i) => v === 0xFA && code[i + 1] === 0xC9 && code[i + 2] === 0 && code[i + 3] === 1), call = code.findIndex((v, i) => i > at && v === 0xDD && code[i + 5] === 0xF0 && code[i + 6] === 112);
  if (at < 0 || call < 0) throw new Error('the CPU part of the dark frame\'s job is not where it was read');
  return rel(job + call);
}
export const dfGain = () => part('the gain below ISO 200', async (ok) => {
  const { API_SET } = await import('../src/lab/menu.mjs'), CALL = A(0x503BDD9C), COPIED = CALL + 0x4D, u16 = (b, i) => b[i] | b[i + 1] << 8;
  for (const [iso, sv, mutant] of [[80, 1194, null], [200, 1536, null], [80, 1194, 'dark-nogain']]) {
    const x = await start({ settings: { MODE_NR: AUTO }, extra: mutant ? { x_mutant: mutant } : {} }), { s, ca, lab, idle } = x, what = `ISO ${iso}${mutant ? `, the mutant ${mutant}` : ''}`, gains = [], taken = [];
    const scene = (change) => { x.pl.run_input({ type: 'scene', change }); ca.pump(); idle(300); };
    try {
      lab.call(API_SET, { d0: settingNames(MODEL).id('MODE_ISO_STILL'), d1: sv }, null, null, 50000000); s.settle('test');
      scene({ preset: 'grey', ev: 3 });
      s.set_group(10, [1, 1]); idle(300);
      let to = 0;
      lab.observe(cpuPart(lab), (l, r) => gains.push(u16(lab.sim.read((r.a0 >>> 0) + 16, 2), 0)), 'test: the CPU part');
      lab.observe(CALL - 7, (l, r) => { to = r.a0 >>> 0; }, 'test: the job asked for');
      // (behind TAKE's copy of the job's answers, 0x503bddab..0x503bdde8: the flag and the eight bins, 0 where it has none)
      lab.observe(COPIED, () => { const b = lab.sim.read(to + 48, 17); taken.push(b[16] ? Array.from({ length: 8 }, (_, i) => u16(b, 2 * i)).reduce((n, v) => n + v, 0) : null); }, 'test: the job answered');
      const a = x.press(24000), seen = Math.round(ca.views.get(ca.release)?.capture.iso), ran = [x.pipe.dark_runs, x.take.darksubs, x.used().includes('S-DARKSUB')].join(), gained = iso < 200 && !mutant;
      ok(a.stop === null && Math.abs(seen - iso) <= 1 && ran === (gained ? '1,0,false' : '0,1,true'), `${what}, no hot pixels: ${gained ? 'the library\'s job runs' : 'S-DARKSUB\'s status'}: ISO ${seen}, ${ran} ${a.stop?.slice(0, 300)}`);
      ok(gains.join() === (gained ? '269' : '') && taken.length === 1 && taken[0] === (gained ? 86 * 62 : null), `${what}: the CPU part${gained ? ' has the gain 269, and its histogram of 86 x 62 reaches TAKE' : ' is not run and TAKE has no histogram'}: ${gains} ${taken}`);
      // (a plain .ORF holds S-RAWFRAME's pattern: the scene is in one with hot pixels, whose 4000 sites do not move the mean)
      scene({ hot_pixels: 'on' });
      if (iso === 200) x.press(24000);
      x.set({ MODE_NR: 0 });
      const b = x.press(24000), v = openVolume((lba, n) => s.storage.card.read(lba, n)), files = x.files();
      const [on, off] = [files[iso === 200 ? 1 : 0], files.at(-1)].map((n) => { const e = v.find(`DCIM/100OMSYS/${n.replace('JPG', 'ORF')}`); return greyOf(v.data(e).subarray(0, e.size)); }), ratio = on.map((n, k) => n / off[k]), want = iso < 200 ? 269 / 256 : 1;
      ok(b.stop === null && files.length === (iso === 200 ? 3 : 2) && off.every((n) => n > 400) && ratio.every((q) => Math.abs(q - want) < 0.003) === !mutant, `${what}: the .ORF above black with Noise Reduction is ${want.toFixed(3)} times the one without${mutant ? ' no longer' : ''}: ${ratio.map((q) => q.toFixed(4))} of ${off.map(Math.round)} ${b.stop?.slice(0, 300)}`);
    } finally { x.end(); }
  }
});

// a still at 8 s with Noise Reduction AUTO at the sensitivity sv, where the choice of the job's route is not the plain one
export const dfRoutes = () => part('the routes below ISO 200', async (ok) => {
  const { API_SET } = await import('../src/lab/menu.mjs'), N = settingNames(MODEL), FORM = [0xFA, 0xC9, 0, 6, 0xC2, 0x0A, 0xFC, 0xAC];
  const make = async (sv, settings = {}) => {
    const x = await start({ settings: { MODE_NR: AUTO, ...settings } }), { s, ca, lab, idle, take } = x, code = lab.sim.read(0x50400000, 0x200000), at = [];
    x.asked = [];
    // (the sensitivity the library's gain rule compares: `cmp 1536,d1`, 0x504e94e0, by its form)
    for (let i = code.indexOf(0xFA); i >= 0; i = code.indexOf(0xFA, i + 1)) if (FORM.every((v, k) => code[i + k] === v)) at.push(0x50400000 + i);
    if (at.length !== 1) throw new Error(`the gain rule's comparison is at ${at.length} places`);
    lab.observe(at[0], (l, r) => x.asked.push(s16(r.d1)), 'test: the gain rule');
    x.sv = (v) => { lab.call(API_SET, { d0: N.id('MODE_ISO_STILL'), d1: v }, null, null, 50000000); s.settle('test'); idle(300); };
    x.scene = (change) => { x.pl.run_input({ type: 'scene', change }); ca.pump(); idle(300); };
    x.ran = () => [x.pipe.dark_runs, take.darksubs].join();
    x.orf = (name) => { const v = openVolume((lba, n) => s.storage.card.read(lba, n)), e = v.find(`DCIM/100OMSYS/${name}`); return greyOf(v.data(e).subarray(0, e.size)); };
    x.sv(sv);
    return x;
  };
  // the scene's exposure set by hand: the request's sensitivity decides, not the scene's ISO, both ways
  let x = await make(1194);
  try {
    x.scene({ mode: 'manual', iso: 800, shutter_s: 1 / 60 });
    const a = x.press(24000), iso = x.ca.views.get(x.ca.release)?.capture.iso;
    ok(a.stop === null && iso === 800 && x.ran() === '1,0' && x.pipe.last().gain === 269 && x.asked.length > 0 && x.asked.every((v) => v === 1194), `asked at ISO 80 with the scene at ISO 800: the job runs with its gain: ${iso} ${x.ran()} ${x.pipe.last()?.gain} ${x.asked} ${a.stop?.slice(0, 300)}`);
    x.sv(1536); x.scene({ iso: 80 });
    const b = x.press(24000), low = x.ca.views.get(x.ca.release)?.capture.iso;
    ok(b.stop === null && low === 80 && x.ran() === '1,1' && x.asked.every((v) => v === 1194) && x.files().length === 2, `asked at ISO 200 with the scene at ISO 80: S-DARKSUB's status: ${low} ${x.ran()} ${x.asked} ${b.stop?.slice(0, 300)}`);
  } finally { x.end(); }
  // no white balance of the lab's: the file as without the job, and hot pixels refused by name
  const was = process.env.OM_EMU_REC_WB;
  process.env.OM_EMU_REC_WB = 'off';
  try {
    x = await make(1194);
    try {
      const a = x.press(24000);
      ok(a.stop === null && x.files().length === 1 && x.ran() === '0,1' && x.used().includes('S-DARKSUB') && x.rested(), `OM_EMU_REC_WB=off: the file, S-DARKSUB's status: ${x.files()} ${x.ran()} ${a.stop?.slice(0, 300)}`);
      x.scene({ hot_pixels: 'on' });
      const b = x.press(24000);
      ok(/^S-RAWSCENE: .*its white balance is off \(OM_EMU_REC_WB=off\)/.test(b.stop ?? ''), `OM_EMU_REC_WB=off with hot pixels: refused by name: ${b.stop?.slice(0, 300)}`);
    } finally { x.end(); }
  } finally { if (was === undefined) delete process.env.OM_EMU_REC_WB; else process.env.OM_EMU_REC_WB = was; }
  // an ART bracket's files are made from the shot's Bayer frame: the gain is in the picture and in the .ORF
  x = await make(1194, { MODE_BRACKET_PICT_VIVID: 1, MODE_BRACKET_PICT_ONOFF: 1 });
  try {
    x.scene({ preset: 'grey', ev: 3 }); x.s.set_group(10, [1, 1]); x.idle(300);
    const luma = () => { const [w, h, rows] = x.s.picture_frame(x.ca.views.get(x.ca.release)); let n = 0; for (let y = h >> 2; y < 3 * h >> 2; y++) for (let i = w >> 1 & ~1; i < 3 * w >> 1; i += 2) n += rows[y][i]; return n / ((3 * h >> 2) - (h >> 2)) / (w / 2); };
    const a = x.press(24000), on = luma(), ran = x.ran(), n = x.files().length;
    x.scene({ hot_pixels: 'on' }); x.set({ MODE_NR: 0 });                          // (hot pixels: as dfGain's, whose few sites do not move the mean)
    const b = x.press(24000), off = luma(), files = x.files(), orfs = [files[0], files[n]].map((f) => x.orf(f.replace('JPG', 'ORF')));
    const ratio = orfs[0].map((v, k) => v / orfs[1][k]);
    ok(a.stop === null && b.stop === null && n > 1 && files.length === 2 * n && ran === '1,0' && x.ran() === '1,0', `an ART bracket at ISO 80, with Noise Reduction and without: as many files: ${n} ${files.length} ${ran} ${x.ran()} ${a.stop?.slice(0, 300)} ${b.stop?.slice(0, 300)}`);
    ok(on - off > 1.5 && on - off < 6 && ratio.every((q) => Math.abs(q - 269 / 256) < 0.003), `the ART bracket's picture and its .ORF have the gain: luma ${on.toFixed(2)} and ${off.toFixed(2)}, ${ratio.map((q) => q.toFixed(4))}`);
  } finally { x.end(); }
});

export const dfControl = () => part('the job not run', async (ok) => {
  const x = await start({ hot: true, settings: { MODE_NR: AUTO }, extra: { x_mutant: 'darksub-status' } }), a = x.press(24000);
  ok(/A-HOTPIX-1: the shot \d+ has a dark frame that TAKE_MAIN did not have taken off/.test(a.stop ?? '') && x.pipe.dark_runs === 0, `the mutant darksub-status: refused by name: ${a.stop?.slice(0, 300)}`);
  x.end();
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: dfUnits, rule: dfRule, still: dfStill, nd: dfNd, modes: dfModes, tripod: dfTripod, givenup: dfGivenUp, gain: dfGain, routes: dfRoutes, control: dfControl }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
  const none = which.find((k) => !parts[k]);
  if (none) { console.error(`test_darkframe.mjs: ${none}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which) {
    const r = await parts[k]();
    console.log(`Noise Reduction's dark frame on ${MODEL}, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
