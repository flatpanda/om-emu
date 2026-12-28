// Multiple Exposure (settings 266 the frames, 267 Auto Gain; src/lab/multiexp.mjs, src/lab/camapp.mjs multi_request
// and multi_record, src/lab/rec.mjs multi_raw and multi_sum: S-RAWSCENE, A-RAWSCENE-1; docs/hle-gaps/4.3.md 4.3.80, 4.3.89):
//   multiUnits      (firmware-free) the gain function's form, a source's gain, the scene's frame as a Bayer frame and
//                   back (the sites' values by hand, the picture's place, its levels and colours), and the pipeline
//                   block's sum of two (imgraw.mjs, test_imgraw.mjs) as the picture shows it: twice the light, two
//                   halves the frame, white clips; a sum over a frame with no Bayer frame (an ART bracket's shot) refused
//   pairSession     two frames, the menu opened and closed after the setting: the first S2 leaves no file, the second one
//                   file, recorded at the application's Mode 4097 request, behind its Mode 4098 for the two shots;
//                   the shots are free again, and the picture is brighter than the control's; a second pair makes the
//                   second file. With Auto Gain the frames weigh a half each: a single picture's brightness.
//                   REC_IMAGE ran the levelling of each frame and one sum with the frames' own gains; the target's
//                   Bayer buffer holds that sum pixel for pixel, worked out here from the two frames' buffers as they
//                   were at the request, which the same sum with 4096 for 1.0 is not, and the file is its picture
//   viewSession     the rec view on the composites the page gets (S-RECVIEW): the first frame's own picture (Mode 8194),
//                   then the combination, brighter than it. Control: the mutant recview-unfilled leaves both black
//   burstSession    two pairs in a burst (SH1, drive 40; SH2, 41) and one in silent Sequential (32), whose frames come by
//                   TAKE_PROXY's events: no file of a frame's own, one a pair at the Mode 4097 request. The burst exposes
//                   on past the two shots until S2 is up; those frames have the shot id 0, end without their 0xb00 and
//                   0x700 planes and get no picture: takepic runs for the two ids alone, and none of the errors of a take
//                   without a record is logged (4.3.96). Control, SH1: the mutant uhs-all-ends stops at takepic's AF
//                   maker-note fill, which has no record
//   aloneSession    the setting written without the menu: the application asks for the first shot's own file, and the
//                   next two shots make one
//   overlaySession  after the first shot's rec view the live view is shown again under the overlay plane the application
//                   sets for the frame (IMG2PLANC 0x4e, level 39): each pixel the two planes' at 39 / 128
//                   (A-IMGLEVEL-1). Control: without the assumption the composite is refused (PLANC_UNOBSERVED), as
//                   it was when the display stayed on the black rec view
//   menuSession     by keys, over the card of one RAW + JPEG shot (4.3.109). ART BKT switched on takes Multiple Exposure
//                   off, and Multiple Exposure switched on takes ART BKT off: no multiple exposure of ART bracket shots.
//                   Overlay offers the RAW file, a chart's; chosen, the play module decodes it on the way back to the
//                   live view, and the next shot, of a window, is one picture of both (4.8.60): REC levels the file's
//                   frame by the file's own levels and adds the shot's; in the file on the card the chart's board is seen
//                   in the window's bright pane, brighter than outside it. A shot id with no capture and no file's record
//                   is refused by name. Control: with Overlay left off the same shot is the pair's first, with no file
//   controlSession  the mode off: two shots, two files, none of the stand-ins in use
//   twiceSession    at ISO 102400 the noise reduction runs twice over each frame, through REC's work buffer (4.3.121): one file,
//                   the sum of the two frames. Control (E146, E147, whose buffer is a fixed place): without the board's
//                   noise_pool the second shot stops by name
//   node emu/test/test_multiexp.mjs [units|pair|cleaned|twice|view|alone|burst|overlay|menu|control]       (OM_EMU_MODEL=E146 or E147)
import { watchRequests } from '../src/lab/imgwatch.mjs';
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { gainFields, sourceGain, COMBINE, GAIN_ONE } from '../src/lab/multiexp.mjs';
import { RecFile } from '../src/lab/rec.mjs';
import { sceneRaw, rawPicture, resized, placeOf } from '../src/lab/rawscene.mjs';
import { levelTables, sumTables, unpackRow, packRow } from '../src/dev/imgraw.mjs';
import { levelBlend } from '../src/dev/vsccompose.mjs';
import { ifd } from './test_raw.mjs';
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { settingNames } from '../host/setnames.mjs';
import { DRIVE, setGroup } from './test_seqframes.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };       // (test_take_native.mjs's)
const FRAMES = 266, AUTO_GAIN = 267, REC_STILL = 16;
// TAKE_MAIN's takepic, and what it and its fills log for the shot id 0 (docs/hle-gaps/4.3.md 4.3.96)
const TAKEPIC = A(0x503BCD51), NO_RECORD = [0x25000402, 0x25000409, 0x31100103, 0x25002402, 0x1E003005, 0x25000501];
const codes = (E) => [...new Set(E.map((e) => `0x${e[0].toString(16)}`))].join(' ') || 'none';
const NAMES = ['S-RAWSCENE', 'A-RAWSCENE-1', 'S-SUMSTAT', 'A-IMGRAW-1', 'H-WINDOW', 'S-RAWNR', 'A-RAWNR-1', 'S-IMGPRO11', 'A-IMGPRO11-1'];
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

export function multiUnits() {
  const t = tester(), { ok } = t;
  // (made up: a function of the form with its own offsets, in the 32-bit and the 16-bit displacement's encodings)
  const form = (a, f, wide) => [...(wide ? [0xfc, 0x44, a & 255, a >> 8, 0, 0] : [0xfa, 0x44, a & 255, a >> 8]), 0x2c, 0, 1, 0xa5, 1, 0xc9, 0x10,
    ...(wide ? [0xfc, 0x40, f & 255, f >> 8, 0, 0] : [0xfa, 0x40, f & 255, f >> 8]), 0x2d, 0, 1, 0xf2, 0xd1, 0xf2, 0x61, 0x84, 0xf8, 0xc0, 3];
  const image = (...parts) => { const b = new Uint8Array(4096).fill(0x2d); parts.forEach((p, i) => b.set(p, 256 * (i + 1))); return b; };
  for (const [a, f, wide] of [[0x9001, 0x9000, true], [0x5003, 0x5002, false]]) {
    const F = gainFields(image(form(a, f, wide)));
    ok(F.auto === a && F.frames === f && F.at === 0x50000100, `the gain function's offsets, ${wide ? 32 : 16}-bit form: ${JSON.stringify(F)}`);
  }
  ok(/0 places/.test(gainFields(image()).skip) && /2 places/.test(gainFields(image(form(3, 2, true), form(3, 2, true))).skip), 'no place, or two: refused');
  ok(sourceGain({ frames: 2, auto: 0 }) === GAIN_ONE && sourceGain({ frames: 2, auto: 1 }) === GAIN_ONE / 2 && sourceGain({ frames: 3, auto: 1 }) === 680, 'the gains: 1.0 without Auto Gain, 256 / frames (whole) x 8 with it');
  ok(levelBlend(0xC04020, 0x8080C8, 64) === 0xA06074 && levelBlend(0xFFFFFF, 0, 39) === 0x4E4E4E && levelBlend(0, 0x123456, 1) === 0x123455, `A-IMGLEVEL-1's blend: ${[levelBlend(0xC04020, 0x8080C8, 64), levelBlend(0xFFFFFF, 0, 39), levelBlend(0, 0x123456, 1)].map((v) => v.toString(16))}`);
  // a frame of 60 x 44 pixels, its developed part 48 x 36, for a picture of 8 x 6: 24 x 18 quads from the quad (3, 2), three
  // a pixel. The gains 256, 128, 128 and 192 (2.0 for red, 1.5 for blue), black 256, white 4000
  const G = { stride: 60, width: 60, height: 44, crop: [48, 36] }, P = { black: 256, white: 4000, wb: [256, 128, 128, 192] }, one = GAIN_ONE, BYTES = 96;
  const frame = (f) => [8, 6, Array.from({ length: 6 }, (_, y) => Uint8Array.from(Array.from({ length: 4 }, (_, p) => { const [a, b, u, v] = f(2 * p, y); return [a, u, b, v]; }).flat()))], grey = (l) => frame(() => [l, l, 128, 128]);
  const near = (a, b, d) => a[2].every((r, y) => r.every((v, i) => Math.abs(v - b[2][y][i]) <= d)), at = (d, x, y) => { const r = new Uint16Array(60); unpackRow(d.subarray(y * BYTES, (y + 1) * BYTES), r); return r[x]; };
  ok(JSON.stringify(placeOf(G, 8, 6)) === '{"qx":3,"qy":2,"qw":24,"qh":18}' && JSON.stringify(placeOf(G, 12, 8)) === '{"qx":3,"qy":3,"qw":24,"qh":16}', `the picture's place, 4:3 and 3:2: ${JSON.stringify([placeOf(G, 8, 6), placeOf(G, 12, 8)])}`);
  // (white, 1.0 of 3744 over the black: 1872 + 256 at red, 4000 at green, 2496 + 256 at blue; grey 128 is (128 / 255) ** 2.2
  // = 0.21952: 667, 1078 and 804)
  const sites = (d, x, y) => [at(d, x, y), at(d, x + 1, y), at(d, x, y + 1), at(d, x + 1, y + 1)].join();
  const white = sceneRaw(grey(255), G, P), mid = sceneRaw(grey(128), G, P);
  ok(sites(white, 6, 4) === '2128,4000,4000,2752' && sites(mid, 52, 38) === '667,1078,1078,804' && sites(white, 4, 4) === '256,256,256,256' && sites(white, 6, 2) === '256,256,256,256', `the sites of a white and a grey pixel, and the black around them: ${[sites(white, 6, 4), sites(mid, 52, 38), sites(white, 4, 4), sites(white, 6, 2)].join(' ')}`);
  // (the left and the right half red and blue: which pixel a quad takes)
  const half = sceneRaw(frame((x) => (x < 4 ? [76, 76, 85, 255] : [29, 29, 255, 107])), G, P);
  ok(at(half, 6 + 22, 4) > 2000 && at(half, 6 + 24, 4) < 300 && at(half, 6 + 23, 5) < 300 && at(half, 6 + 25, 5) > 2600, `red to the quad 11, blue from the quad 12: ${sites(half, 28, 4)} ${sites(half, 30, 4)}`);
  const colours = frame((x, y) => [90 + 12 * x, 100 + 12 * x, 128 - 6 * y, 128 + 5 * y]);
  const back = rawPicture(sceneRaw(colours, G, P), G, [8, 6], P);
  ok(near(back, colours, 1), `a frame there and back: ${back[2][5]} for ${colours[2][5]}`);
  ok(!near(rawPicture(sceneRaw(colours, G, P), G, [8, 6], { ...P, wb: [128, 128, 128, 128] }), colours, 5), 'control: without the gains the colours differ');
  // two frames through the block's tables as REC adds them: each levelled, then summed; the picture has the gains 1.0
  const rows = (d, f) => { const out = new Uint8Array(d.length), r = new Uint16Array(60); for (let y = 0; y < 44; y++) { unpackRow(d.subarray(y * BYTES, (y + 1) * BYTES), r); packRow(r.map((v, x) => f(v, x, y)), out, y * BYTES); } return out; };
  const add = (a, b, gains) => {
    const L = levelTables({ ob: [1024, 1024, 1024, 1024], w: P.wb, add: 1024, limit: 16383 }), S = sumTables({ gain: gains.map((g) => g << 3), black: [1024, 1024], add: 1024 });
    const [la, lb] = [a, b].map((f) => rows(sceneRaw(f, G, P), (v, x, y) => L[2 * (y & 1) + (x & 1)][v]));
    return rawPicture(rows(la, (v, x, y) => Math.max(0, Math.min(4095, Math.floor(S[0][v] + S[1][at(lb, x, y)])))), G, [8, 6], { ...P, wb: [128, 128, 128, 128] });
  };
  const twice = Math.round(255 * (2 * (100 / 255) ** 2.2) ** (1 / 2.2));
  ok(near(add(colours, grey(0), [one, one]), colours, 2), `a frame and black: the frame: ${add(colours, grey(0), [one, one])[2][5]}`);
  ok(near(add(colours, colours, [one / 2, one / 2]), colours, 2), 'two halves of a frame: the frame');
  ok(near(add(grey(100), grey(100), [one, one]), grey(twice), 1) && !near(add(grey(100), grey(100), [one / 2, one / 2]), grey(twice), 20), `grey 100 twice: ${twice} (twice the light): ${add(grey(100), grey(100), [one, one])[2][0]}`);
  ok(near(add(grey(220), grey(220), [one, one]), grey(255), 0), 'the sum clips at white');
  const small = resized(colours, [4, 2]);
  ok(small[0] === 4 && small[2].length === 2 && small[2][0][0] === colours[2][1][2] && small[2][1][1] === colours[2][4][1], `a picture at another size: ${small[2].map((r) => r.join())}`);
  let threw = false;
  try { placeOf(G, 30, 20); } catch { threw = true; }
  ok(threw, 'a picture of more pixels than quads: refused');
  // a frame kept without its Bayer frame (camapp.mjs takepic_file: a shot with an ART bracket) stops by name
  let bare = null;
  try { RecFile.prototype.multi_sum.call({}, [], 7, [{ id: 5 }, undefined]); } catch (e) { bare = e; }
  ok(/combination of 2 frames in the shot 7: its frame 2 has no Bayer frame/.test(bare?.message ?? ''), `a frame of an ART bracket's shot: ${bare}`);
  return { checks: t.checks, bad: t.bad };
}

async function open(settings, menu = true, opts = {}, onFrame = undefined, drive = null, preset = 'grey') {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, onFrame };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, ...opts }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, requests = [];
  watchRequests(lab, requests);
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, d) => { s.key(k, d); ca.pump(); };
  // the application's still record requests as they come: {mode, shots: the block's +8.. ids, files: on the card then}
  const asked = [], multi_request = ca.multi_request.bind(ca);
  ca.multi_request = (q, w, ...rest) => {
    if (/^REC_EXEC_MAIN/.test(ca.queue_name(q)) && w[2] === REC_STILL) {
      const u32 = (o) => lab.sim.u32((w[3] >>> 0) + o) >>> 0;
      asked.push({ mode: u32(COMBINE.mode_at) & 0xffff, shots: [8, 12, 16].map(u32), files: ca.images.length });
    }
    return multi_request(q, w, ...rest);
  };
  idle(1500);
  for (const [id, v] of settings) { const r = s.step(`SET:${id}=${v}`); if (r && r.ok === false) throw new Error(`SET:${id}=${v}: ${r.error}`); idle(300); }
  if (drive !== null) { setGroup(s, DRIVE, drive); ca.pump(); idle(500); }
  if (menu) for (let k = 0; k < 2; k++) { key('menu', 'down'); key('menu', 'up'); idle(500); }
  pl.run_input({ type: 'scene', change: { liveview: true, preset } });
  idle(400);
  const shot = () => { const n = asked.length; key('s1', 'down'); idle(700); key('s2', 'down'); idle(300); key('s2', 'up'); key('s1', 'up'); idle(2500); return { files: ca.images.length, asked: asked.slice(n) }; };
  // REC's sums: the frames' buffers as they are at the request, and the target's after it
  // (before: a test's change of the frames' records first)
  const sums = [], rec = s.storage.rec, multi_sum = rec.multi_sum.bind(rec), change = { before: null };
  rec.multi_sum = (w, id, raws) => {
    change.before?.(raws.map((r) => lab.call(rec.shot.record.fn, { d0: r.id }, null, null, 2000000).a0 >>> 0), rec.sum_at);
    const n = requests.length, G = rec.raw_geometry(), frames = raws.map((r) => lab.sim.read(r.address, G.stride / 10 * 16 * G.height)), picture = multi_sum(w, id, raws);
    sums.push({ G, raws, frames, picture, sum: lab.sim.read(rec.last_sum.address, frames[0].length), run: rec.last_sum, requests: requests.slice(n) });
    return picture;
  };
  return { pl, s, lab, ca, shot, idle, sums, change };
}
// how many of the sum's pixels are not the two frames' own: each at the gains the run had, by the formula of
// A-IMGRAW-1 written out (the levelling, then the sum), every 7th row; one: the gain that is 1.0
function sumDiffers({ G, raws, frames, sum, run }, gain, one = GAIN_ONE) {
  const levels = run.runs.filter((r) => r.kind === 1), rows = [0, 1, 2].map(() => new Uint16Array(G.stride)), bytes = G.stride / 10 * 16;
  const px = (v) => Math.min(4095, Math.floor(v / 4 + 0.5)), cut = (v, hi) => Math.max(0, Math.min(hi, v));
  let n = 0;
  for (let y = 0; y < G.height; y += 7) {
    [...frames, sum].forEach((d, k) => unpackRow(d.subarray(y * bytes, (y + 1) * bytes), rows[k]));
    for (let x = 0; x < G.stride; x++) {
      const s = 2 * (y & 1) + (x & 1), [a, b] = [0, 1].map((k) => 4 * px(cut((4 * rows[k][x] - 1024) * raws[k].wb[s] / 128 + 1024, levels[k].limit)));
      if (rows[2][x] !== px(cut((a - 1024) * gain / one + (b - 1024) * gain / one + 1024, 16383))) n++;
    }
  }
  return n;
}
// the mean luma of each picture's file on the card
function lumas(x) {
  const card = x.s.storage.card, v = openVolume((lba, n) => card.read(lba, n));
  return x.ca.images.map((im) => { const y = decodeJpeg(v.data(v.find(im.file.path.replace(/^C:\\/, '').replaceAll('\\', '/')))).components[0].samples; return y.reduce((a, b) => a + b, 0) / y.length; });
}
const card_files = (x) => { const card = x.s.storage.card, v = openVolume((lba, n) => card.read(lba, n)); return v.list(v.find('DCIM/100OMSYS')).filter((e) => !e.dir).length; };
const shot_flags = (x, id) => { const T = x.s.storage.rec.shot.record; return x.lab.sim.u32(T.table + T.entry * id) & 0xffff; };
const modes = (r) => r.asked.map((a) => a.mode).join(', ');

let single = null;                                       // a single picture's mean luma (controlSession)
export async function controlSession() {
  const t = tester(), { ok } = t, tag = 'the mode off';
  let x = null;
  try {
    x = await open([[FRAMES, 0]]);
    const a = x.shot(), b = x.shot();
    ok(a.files === 1 && b.files === 2 && card_files(x) === 2, `${tag}: a file a shot: ${a.files} ${b.files} ${card_files(x)}`);
    ok(modes(a) === '4097' && modes(b) === '4097', `${tag}: one record request a shot, Mode 4097: ${modes(a)}; ${modes(b)}`);
    ok(!NAMES.some((n) => x.pl.stand_ins_in_use().includes(n)), `${tag}: none of ${NAMES.join(', ')}`);
    single = lumas(x)[1];
    if (process.env.DBG) console.log('flags', a.asked[0].shots, b.asked[0].shots, [1,2,3].map((i) => shot_flags(x, i).toString(16)));
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function pairSession() {
  const t = tester(), { ok } = t;
  if (single === null) { const c = await controlSession(); t.checks += c.checks; t.bad.push(...c.bad); }
  for (const auto of ON_LAB_MODEL ? [0, 1] : [0]) {
    const tag = `2 frames, Auto Gain ${auto ? 'on' : 'off'}`;
    let x = null;
    try {
      x = await open([[AUTO_GAIN, auto], [FRAMES, 2]]);
      const a = x.shot(), b = x.shot(), [combine, file] = b.asked;
      ok(a.files === 0 && a.asked.length === 0, `${tag}: the first shot: no record request, no file: ${a.files} (${modes(a)})`);
      ok(b.files === 1 && card_files(x) === 1, `${tag}: the second shot: one file: ${b.files} ${card_files(x)}`);
      ok(modes(b) === `${COMBINE.mode}, ${COMBINE.still}` && combine.shots[0] === file.shots[0] && !combine.shots.slice(1).includes(file.shots[0]) && combine.shots[1] !== combine.shots[2], `${tag}: Mode 4098 for a target of two shots, then Mode 4097 of the target: ${JSON.stringify(b.asked)}`);
      ok(combine.files === 0 && file.files === 0, `${tag}: no file before the Mode 4097 request: ${combine.files} ${file.files}`);
      const flags = () => combine.shots.map((id) => shot_flags(x, id));
      ok(flags().slice(1).every((f) => f === 0), `${tag}: the two frames' shots free after the combination: ${flags().map((f) => f.toString(16))}`);
      const [l] = lumas(x);
      ok(auto ? Math.abs(l - single) < 4 : l > single + 20, `${tag}: the file's mean luma ${l.toFixed(1)}, a single picture's ${single?.toFixed(1)}`);
      ok(x.sums.length === 1 && x.sums[0].raws.every((r) => r.white === 4095), `${tag}: the frames' clip level by REC's function, the saturation table at full scale: ${x.sums[0]?.raws.map((r) => r.white)}`);
      ok(NAMES.every((n) => x.pl.stand_ins_in_use().includes(n)), `${tag}: ${NAMES.join(', ')} in use`);
      const gain = auto ? GAIN_ONE / 2 : GAIN_ONE, S = x.sums[0], { runs, wb, stats, noise } = S.run;
      ok(x.sums.length === 1 && runs.map((r) => r.kind).join() === '1,1,11' && runs[2].gain.join() === `${gain * 8},${gain * 8}` && runs[2].black.join() === '1024,1024' && runs[2].add === 1024 && stats >= 1,
        `${tag}: REC_IMAGE levels each frame and adds them once, with the gain ${gain} each: ${JSON.stringify(runs)} (${stats} steps after it)`);
      // (docs/hle-gaps/4.3.md 4.3.121: each frame first through the noise reduction, into a buffer of its own)
      ok(noise.length === 2 && [0, 1].every((k) => noise[k].src === S.raws[k].address && noise[k].dst === runs[k].src && noise[k].mode === 1 && noise[k].copy && noise[k].black === 1024) && noise[0].dst !== noise[1].dst,
        `${tag}: the noise reduction of each frame before the sum: ${JSON.stringify(noise)}`);
      const list = S.requests.filter((q) => [18, 1, 11].includes(q.kind)), of = (k) => list.filter((q) => q.kind === k);
      ok(of(18).map((q) => q.source).join() === S.raws.map((r) => r.address).join() && of(1).map((q) => q.source).join() === runs.slice(0, 2).map((r) => r.src).join() && of(11).length === 1 && of(11)[0].stage === 0xF012 && list.at(-1).kind === 11,
        `${tag}: the library's requests, two of kind 18 and two of kind 1 before the one of kind 11: ${S.requests.map((q) => `${q.kind} ${q.source.toString(16)}`)}`);
      ok(runs[2].src === runs[0].dst && runs[2].src2 === runs[1].dst && runs[2].dst === S.run.address, `${tag}: from the two cleaned frames into the target's`);
      ok([0, 1].every((k) => runs[k].w.join() === wb[k].join() && runs[k].ob.join() === '1024,1024,1024,1024' && wb[k][0] > 128 && wb[k][3] > 128), `${tag}: the levelling's words are the records': ${JSON.stringify(wb)}`);
      const off = sumDiffers(S, gain), mutant = sumDiffers(S, gain, 2 * GAIN_ONE);
      ok(off === 0, `${tag}: the target's Bayer buffer is the frames' sum: ${off} pixels are not`);
      ok(mutant > 100000, `${tag}: control: with 4096 for 1.0 it is not: ${mutant} pixels differ`);
      const card = x.s.storage.card, vol = openVolume((lba, n) => card.read(lba, n)), Y = decodeJpeg(vol.data(vol.find(x.ca.images[0].file.path.replace(/^C:\\/, '').replaceAll('\\', '/')))).components[0].samples;
      let far = 0;
      const [w, h, rows] = S.picture;
      for (let y = 0; y < h; y += 8) for (let c = 0; c < w; c += 8) { let p = 0, q = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { p += Y[(y + j) * w + c + i]; q += rows[y + j][2 * (c + i)]; } if (Math.abs(p - q) > 64 * 2) far++; }
      ok(far === 0, `${tag}: the file is the sum's picture, ${w} x ${h}: ${far} blocks are not`);
      if (!auto) {
        const c = x.shot(), target = flags()[0], d = x.shot();
        ok(target === 0, `${tag}: the combination's shot free after the next one: ${target.toString(16)}`);
        ok(c.files === 1 && d.files === 2 && card_files(x) === 2, `${tag}: the next pair: ${c.files}, then ${d.files} files`);
      }
    } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
    x?.pl.close_session();
  }
  return { checks: t.checks, bad: t.bad };
}

// The noise reduction of a frame (docs/hle-gaps/4.3.md 4.3.121): not of one whose record says it is cleaned, and of one with
// four different black levels, which are brought to the largest, the level REC then adds it by
export async function cleanedSession() {
  const t = tester(), { ok } = t, ob = [1020, 1024, 1032, 1016];
  let x = null;
  try {
    x = await open([[AUTO_GAIN, 0], [FRAMES, 2]]);
    const u16 = (v) => new Uint8Array(new Uint16Array(v).buffer);
    x.change.before = (records, F) => { ok(records.every((r) => x.lab.sim.read(r + F.corrected, 1)[0] === 0), 'the frames\' records say they are not cleaned'); x.lab.sim.write(records[0] + F.corrected, Uint8Array.of(1)); x.lab.sim.write(records[1] + F.black, u16(ob)); };
    x.shot(); x.shot();
    const S = x.sums[0], { runs, noise } = S.run, level = runs.filter((r) => r.kind === 1);
    ok(noise.length === 1 && noise[0].src === S.raws[1].address && level[0].src === S.raws[0].address && level[1].src === noise[0].dst, `the first frame, its record's flag set, goes into the sum as it is, the second through the noise reduction: ${JSON.stringify(noise)}`);
    ok(noise[0]?.ob.join() === ob.join() && noise[0].black === 1032 && !noise[0].copy && level[1].ob.join() === '1032,1032,1032,1032' && level[0].ob.join() === '1024,1024,1024,1024', `four black levels ${ob} become their largest: ${JSON.stringify(level.map((r) => r.ob))}`);
    // (the buffer is MM's and free by now, but nothing has taken it)
    const bus = x.lab.sim.m.devices.bus, n = noise[0].pitch, a = new Uint16Array(S.G.stride), b = new Uint16Array(S.G.stride), row = new Uint8Array(n);
    let far = 0;
    for (let y = 0; y < S.G.height; y += 97) {
      unpackRow(S.frames[1].subarray(y * n, (y + 1) * n), a); bus.read(noise[0].dst + y * n, row); unpackRow(row, b);
      for (let c = 0; c < noise[0].width; c++) if (b[c] !== Math.min(4095, Math.max(0, a[c] + Math.floor((1032 - ob[2 * (y & 1) + (c & 1)]) / 4 + 0.5)))) far++;
    }
    ok(far === 0, `the cleaned frame's pixels are moved by their site's difference: ${far} are not`);
  } catch (e) { t.bad.push(`the cleaned frame: ${e.message.slice(0, 900)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

// Two passes of it, at the highest sensitivity: the first's output in REC's work buffer, 14 bits a pixel (A-RAWNR-2)
export async function twiceSession() {
  const t = tester(), { ok } = t, tag = 'ISO 102400', { BOARD } = await import('../src/fw/board.mjs'), { API_SET } = await import('../src/lab/menu.mjs');
  const ISO = settingNames(MODEL).id('MODE_ISO_STILL'), HIGH = 3840, pool = BOARD.noise_pool;
  for (const bare of ON_LAB_MODEL ? [false] : [false, true]) {
    let x = null;
    try {
      if (bare) BOARD.noise_pool = null;
      x = await open([[AUTO_GAIN, 0], [FRAMES, 2]]);
      x.lab.call(API_SET, { d0: ISO, d1: HIGH }, null, null, 50000000); x.s.settle('test MODE_ISO_STILL'); x.idle(300);
      ok(x.lab.get(ISO) === HIGH, `${tag}: MODE_ISO_STILL ${x.lab.get(ISO)}`);
      const a = x.shot();
      let b = null, stop = null;
      try { b = x.shot(); } catch (e) { stop = e.message; }
      if (bare) { ok(/S-RAWNR: the output's .* are not on the bus's memory/.test(stop ?? '') && x.ca.images.length === 0, `${tag}: control: without the buffer's memory the second shot stops by name: ${stop?.slice(0, 600)}`); continue; }
      ok(stop === null && a.files === 0 && b?.files === 1 && card_files(x) === 1, `${tag}: one file after the second shot: ${stop?.slice(0, 600)}`);
      const S = x.sums[0], { runs, noise } = S.run, of = (p) => noise.filter((q) => q.pass === p), [one, two] = [of(1), of(2)];
      ok(noise.map((q) => q.mode).join() === '4,2,4,2' && [0, 1].every((k) => one[k].src === S.raws[k].address && two[k].src === one[k].dst && two[k].dst === runs[k].src), `${tag}: two passes of each frame, one after the other: ${JSON.stringify(noise)}`);
      if (pool) ok(one.every((q) => q.dst >= pool[0] && q.dst + q.pitch * q.height <= pool[1]), `${tag}: the first one's output inside the board's noise_pool: ${one.map((q) => q.dst.toString(16))}`);
      ok([...NAMES, 'A-RAWNR-2'].every((n) => x.pl.stand_ins_in_use().includes(n)), `${tag}: A-RAWNR-2 in use with ${NAMES.join(', ')}`);
      const off = sumDiffers(S, GAIN_ONE), mutant = sumDiffers(S, GAIN_ONE, 2 * GAIN_ONE);
      ok(off === 0 && mutant > 100000, `${tag}: the target's Bayer buffer is the frames' sum: ${off} pixels are not; control: ${mutant} with 4096 for 1.0`);
    } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 900)}`); t.checks++; } finally { if (bare) BOARD.noise_pool = pool; try { x?.pl.close_session(); } catch { /* the session has stopped */ } }
  }
  return { checks: t.checks, bad: t.bad };
}

export async function viewSession() {
  const t = tester(), { ok } = t, BLACK = 16;
  for (const mutant of ON_LAB_MODEL ? [null, 'recview-unfilled'] : [null]) {
    const tag = `the rec view of 2 frames${mutant ? `, ${mutant}` : ''}`;
    let x = null, frame = null;
    try {
      x = await open([[AUTO_GAIN, 0], [FRAMES, 2]], true, { x_mutant: mutant }, (w, h, raw) => { frame = { w, h, raw: raw.slice() }; });
      const { pl, s, lab, ca } = x;
      // (through the player's inputs, so that each step's composite is published)
      const idle = (ms) => { for (let n = 0; n < ms; n += 50) { const m = pl.marks(); s.idle_slice(lab.lab_time() + 50e6); pl.after_lab_time(m); } };
      const key = (id, action) => {
        pl.apply({ type: 'key', id, action, seq: ++pl.input_seq, t_wall: pl.wall() });
        if (pl.phase === 'error' || pl.input_error) throw pl.error ?? new Error(pl.input_error);
      };
      // the mean Y of the composite's middle, a second into the shot's rec view (3 s)
      const luma = () => {
        const { w, h, raw } = frame, at = (v, k) => Math.round(v * k / 100);
        let sum = 0, n = 0;
        for (let y = at(h, 20); y < at(h, 80); y += 3) for (let i = at(w, 20); i < at(w, 80); i += 3, n++) sum += raw[4 * (y * w + i)];
        return sum / n;
      };
      const shot = () => {
        const drawn = ca.recview_images;
        key('s1', 'down'); idle(700); key('s2', 'down'); idle(300); key('s2', 'up'); key('s1', 'up'); idle(1000);
        const y = luma();
        idle(3500);
        return { y, drawn: ca.recview_images - drawn };
      };
      const a = shot(), b = shot(), seen = `${a.y.toFixed(1)}, then ${b.y.toFixed(1)}`;
      if (mutant) ok(a.y < BLACK && b.y < BLACK, `${tag}: black (control): the mean Y ${seen}`);
      else {
        ok(a.drawn === 1 && b.drawn === 1, `${tag}: an image drawn a shot: ${a.drawn}, ${b.drawn}`);
        ok(a.y > 100 && b.y > a.y + 20, `${tag}: the frame's picture, then the combination's, brighter: the mean Y ${seen}`);
      }
      ok(ca.images.length === 1, `${tag}: one file: ${ca.images.length}`);
    } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
    x?.pl.close_session();
  }
  return { checks: t.checks, bad: t.bad };
}

export async function overlaySession() {
  const t = tester(), { ok } = t, tag = 'the overlay after the first of 2 frames', TFT = 2, PLANC = 0x4E, IMG2PLANC = 0x624, IMG1 = 1, IMG2 = 2;
  let x = null;
  try {
    x = await open([[FRAMES, 2]], true, {}, undefined, null, 'chart');
    const { lab, s, pl } = x, vsc = lab.vsc, bank = lab.sim.m.devices.vsc.ch[TFT].m;
    x.shot();
    x.idle(1500);                                                                // (the rec view, 3 s, is over)
    ok(vsc.bank(TFT).get('IMG2PLANC') === PLANC, `${tag}: IMG2 at the application's level: 0x${vsc.bank(TFT).get('IMG2PLANC')?.toString(16)}`);
    const compose = (view) => { vsc.set_view(TFT, view); try { return lab.compose('tft', false); } finally { vsc.set_view(TFT, 0x3F); } };
    const errs = (c) => c.errors.filter((e) => e.name !== 'PAL_UNWRITTEN').map((e) => e.name);
    const all = compose(0x3F), below = compose(IMG1), both = compose(IMG1 | IMG2);
    bank[IMG2PLANC / 4] = 0x100;                                                  // (IMG2's own pixels)
    const above = compose(IMG1 | IMG2);
    bank[IMG2PLANC / 4] = PLANC;
    ok(all.status === 'NONE' && !errs(all).length && (all.header.drawn & 3) === 3 && all.header.assumed & 0x200, `${tag}: composed, both image planes drawn: ${all.status} ${errs(all)} ${all.header.drawn} ${all.header.assumed}`);
    const want = below.words.map((b, i) => (above.words[i] === b ? null : levelBlend(above.words[i], b, PLANC / 2)));
    const differ = both.words.filter((w, i) => want[i] !== null && w !== want[i]).length, mixed = want.filter((w) => w !== null).length;
    ok(mixed > 100000 && differ === 0, `${tag}: ${mixed} pixels are the planes' at ${PLANC / 2} / 128: ${differ} are not`);
    ok(new Set(below.words).size > 100 && s.scene_covered() === null, `${tag}: the live view below it: ${new Set(below.words).size} colours`);
    ok(pl.stand_ins_in_use().includes('A-IMGLEVEL-1'), `${tag}: A-IMGLEVEL-1 in use`);
    lab.assume('A-IMGLEVEL-1', false, [TFT]);
    const off = compose(0x3F);
    lab.assume('A-IMGLEVEL-1', true, [TFT]);
    ok(errs(off).join() === 'PLANC_UNOBSERVED' && !(off.header.drawn & IMG2), `${tag}, without the assumption: refused: ${errs(off)}`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

// the menu's own way into the mode: Camera 2's first page has Multiple Exposure fifth (sixth on E146 and E147, which
// have Live GND above it), its third page ART BKT fifth
const PAGE = 'sub_dial:+1 sub_dial:+1 sub_dial:+1 sub_dial:+1 sub_dial:+1 wait:300', FIFTH = 'down down down down ok wait:500';
const ME_ON = `${ON_LAB_MODEL ? '' : 'down '}${FIFTH} ok wait:400 down ok wait:500`, ART_ON = `${FIFTH} ok wait:400 down wait:200 ok wait:500`;
// the gains of a RAW file's white balance at Auto, at the four sites in 128ths: its maker note's ImageProcessing tag 0x0101,
// red, blue and the two greens in 256ths
function autoGains(b) {
  const at = (x, tag) => new DataView(b.buffer, b.byteOffset).getUint32(x[tag].at, true);
  const base = ifd(b, at(ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), 0x8769))[0x927C].at, t = ifd(b, base + at(ifd(b, base + 16, base), 0x2040), base)[0x0101];
  return [0, 2, 3, 1].map((k) => (b[t.at + 2 * k] | b[t.at + 2 * k + 1] << 8) >> 1).join();
}
export async function menuSession() {
  const { openSession } = await import('../host/session.mjs');
  const t = tester(), { ok } = t, tag = 'by the menu';
  for (const overlay of [true, false]) {
    let c = null;
    try {
      c = await openSession({ nvram: 'off', say: () => {} });
      const s = c.player.session, cic = () => s.lab.sim.m.devices.cic.log.filter((r) => r.op === 'decode');
      const go = (keys) => { for (const k of keys.split(' ')) { const r = c.step(k); if (!r.ok) throw new Error(`${k}: ${r.error}`); } };
      const now = () => [FRAMES, 'MODE_BRACKET_PICT_ONOFF', 268].map((id) => c.step(`setting:${id}`).setting.value).join(' ');
      s.set_group(10, [1, 1]);
      // (a multiple exposure's frame on its own, so that its RAW file has the scene and its levels; at one
      // white-balance preset, the shot over it at another. Overlay's menu puts the setting back to Auto before the file
      // is read (X), and REC takes the file's Auto gains then, its tag 0x0101: neither the one shot's gains nor the other's)
      const step = s.storage.rec.wb_step.bind(s.storage.rec), gains = [];
      s.storage.rec.wb_step = (...a) => { const r = step(...a); gains.push(r.gains.slice(0, 4).join()); return r; };
      s.set_group(9, [1, 4, 1, 1]);
      go('wait:500 scene:preset=chart scene:on SET:266=2 wait:400 s1:down wait:700 s2:down wait:500 s2:up s1:up wait:3000 SET:266=0');
      ok(s.storage.files.map((f) => f.path.slice(-4)).sort().join() === '.JPG,.ORF', `${tag}: the RAW file: ${s.storage.files.map((f) => f.path)}`);
      go(`menu wait:300 ${PAGE}`);
      if (overlay) {
        go(ME_ON);
        const first = now();
        go(`menu wait:400 main_dial:+1 main_dial:+1 wait:300 ${ART_ON}`);
        const art = now();
        go(`menu wait:400 main_dial:-1 main_dial:-1 wait:300 ${ME_ON}`);
        ok(first === '2 0 0' && art === '0 1 0' && now() === '2 0 0', `${tag}: Multiple Exposure's frames, ART BKT, Overlay after each is switched on: ${[first, art, now()].join('; ')}`);
        go('down down wait:200 ok wait:400 down ok wait:900 ok wait:1500');          // Overlay, On, the file
        ok(now() === '2 0 1', `${tag}: Overlay on: ${now()}`);
      } else {
        go(ME_ON);
        ok(now() === '2 0 0', `${tag}: Multiple Exposure on, Overlay off: ${now()}`);
      }
      go('menu:down menu:up wait:500 menu:down menu:up wait:800');
      const runs = cic();
      ok(runs.length === (overlay ? 1 : 0), `${tag}: the RAW file decoded ${runs.length} times with Overlay ${overlay ? 'on' : 'off'}`);
      const rec = s.storage.rec, n = s.storage.files.length, sum = rec.multi_sum.bind(rec);
      let raws = null;
      rec.multi_sum = (w, id, r) => { const p = sum(w, id, r); raws = r; return p; };
      s.set_group(10, [1, 0]);
      s.set_group(9, [1, 11, 1, 1]);
      go('scene:preset=window wait:400 s1:down wait:700 s2:down wait:500 s2:up s1:up wait:3000');
      const files = s.storage.files.map((f) => f.path.replace(/^C:\\/, '').replaceAll('\\', '/')), added = files.slice(n);
      if (!overlay) { ok(added.length === 0 && raws === null, `${tag}: the shot with Overlay off: ${added.length} files, ${raws === null ? 'no' : 'a'} sum`); continue; }
      ok(added.join().endsWith('.JPG') && added.length === 1, `${tag}: the shot with Overlay on: one JPEG: ${added}`);
      const card = s.storage.card, vol = openVolume((lba, k) => card.read(lba, k)), data = (p) => vol.data(vol.find(p)), autos = autoGains(data(files.find((p) => p.endsWith('.ORF'))));
      ok(raws?.length === 2 && raws[0].file && !raws[1].file && raws[0].black === 256 && raws[0].white === 4095 && raws[0].wb.join() === autos && raws[1].wb.join() === gains.at(-1) && new Set([autos, gains[0], gains.at(-1)]).size === 3, `${tag}: REC's sum of the file's frame, its levels the file's, and the shot's: ${JSON.stringify(raws)}, the file's tag ${autos}, the two shots' gains ${gains[0]}; ${gains.at(-1)}`);
      // (the file's frame goes in as it is, the shot's behind the noise reduction: docs/hle-gaps/4.3.md 4.3.121)
      const did = rec.last_sum.runs, { noise } = rec.last_sum;
      ok(did.map((r) => r.kind).join() === '1,1,11' && did[0].src === raws[0].address && did[0].limit === 4 * raws[0].white && noise.length === 1 && noise[0].src === raws[1].address && did[1].src === noise[0].dst, `${tag}: REC_IMAGE levels each and adds them: ${JSON.stringify(did)} ${JSON.stringify(noise)}`);
      const luma = (p) => { const f = decodeJpeg(data(p)); return { w: f.width, h: f.height, y: f.components[0].samples }; };
      const chart = luma(files.find((p) => p.endsWith('.JPG'))), both = luma(added[0]), { w, h } = chart;
      // the board's squares in the chart's own file, a square's inner pixels alone; in the window's pane and beside it
      const mean = (x0, x1, dark, pic) => {
        const at = (x, y) => chart.y[y * w + x], is = (v) => (dark ? v < 100 : v > 200);
        let sum = 0, k = 0;
        for (let y = Math.round(h * 0.38); y < h * 0.62; y += 3) for (let x = Math.round(w * x0); x < w * x1; x += 3) if ([-12, 12].every((d) => is(at(x + d, y)) && is(at(x, y + d)))) { sum += pic.y[y * w + x]; k++; }
        return k > 500 ? sum / k : NaN;
      };
      const [inDark, inLight, outDark, outLight] = [[0.36, 0.64, true], [0.36, 0.64, false], [0.05, 0.28, true], [0.05, 0.28, false]].map((q) => [mean(...q, chart), mean(...q, both)]);
      const seen = `dark ${inDark.map((v) => v.toFixed())}, light ${inLight.map((v) => v.toFixed())} in the pane, dark ${outDark.map((v) => v.toFixed())}, light ${outLight.map((v) => v.toFixed())} beside it (the chart's file, the overlay)`;
      ok(both.w === w && both.h === h && Math.abs(inDark[0] - outDark[0]) < 6 && inDark[1] > outDark[1] + 60, `${tag}: the window is in the picture: ${seen}`);
      ok(inLight[1] > inDark[1] + 15 && outLight[1] > outDark[1] + 80, `${tag}: and the RAW file's chart: ${seen}`);
      let stop = null;
      try { s.camapp.multi_record({ id: 9, frames: [{ release: null, unread: { id: raws[1].id, no: 'no frame of the lab\'s' } }, { release: 1, raw: raws[1] }], sum: [0, 0, 16, 0] }); } catch (e) { stop = e.message; }
      ok(stop === 'no frame of the lab\'s', `${tag}: a source that is neither a capture nor a RAW file's frame is refused: ${stop}`);
    } catch (e) { t.bad.push(`${tag}, Overlay ${overlay ? 'on' : 'off'}: ${e.message.slice(0, 600)}`); t.checks++; } finally { c?.player.close_session?.(); }
  }
  return { checks: t.checks, bad: t.bad };
}


export async function aloneSession() {
  const t = tester(), { ok } = t, tag = '2 frames written without the menu';
  let x = null;
  try {
    x = await open([[FRAMES, 2]], false);
    const a = x.shot(), b = x.shot(), c = x.shot();
    ok(a.files === 1 && modes(a) === '4097', `${tag}: the first shot asked for as a picture (Mode 4097), its file: ${a.files} (${modes(a)})`);
    ok(b.files === 1 && b.asked.length === 0 && c.files === 2 && modes(c) === '4098, 4097', `${tag}: the next two make one: ${b.files} (${modes(b)}), ${c.files} (${modes(c)})`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function burstSession() {
  const t = tester(), { ok } = t;
  for (const [drive, mutant] of [[40, null], [41, null], [32, null], [40, 'uhs-all-ends']]) {
    const tag = `2 frames in the drive ${drive}${mutant ? `, ${mutant}` : ''}`, ids = [], sh = drive !== 32;
    let x = null;
    try {
      x = await open([[FRAMES, 2]], true, { x_mutant: mutant }, undefined, drive);
      const take = x.ca.take, E = x.lab.kernel.errors, e0 = E.length;
      // (a burst's frame gives takepic a pointer to its frame object, whose first word is the shot's id; StlTake, which
      // silent Sequential goes through, gives 0)
      x.lab.observe(TAKEPIC, (l, r) => ids.push(r.d0 >>> 0 ? l.sim.u32(r.d0 >>> 0) >>> 0 : null), 'takepic');
      if (mutant) {
        let stop = null;
        try { x.shot(); } catch (e) { stop = e.message; }
        ok(/AF maker-note fill 0x[0-9a-f]+ without a shot's record/.test(stop ?? '') && ids.at(-1) === 0 && ids.length > 1 && !ids.slice(0, -1).includes(0), `${tag}: takepic for a frame without a shot stops the session: ${ids.join()}; ${(stop ?? 'no stop').slice(0, 300)}`);
        ok(NO_RECORD.some((c) => E.slice(e0).some((e) => e[0] === c)), `${tag}: with an error of a take without a record: ${codes(E.slice(e0))}`);
        x.pl.close_session();
        continue;
      }
      const a = x.shot(), [combine, file] = a.asked;
      let b = null;
      ok(x.lab.get(DRIVE) === drive && modes(a) === `${COMBINE.mode}, ${COMBINE.still}` && combine.shots[0] === file.shots[0], `${tag}: the two frames combined, then the file asked for: ${x.lab.get(DRIVE)} ${JSON.stringify(a.asked)}`);
      ok(a.asked.every((q) => q.files === 0) && a.files === 1 && card_files(x) === 1, `${tag}: no file of a frame's own, one of the two: ${a.asked.map((q) => q.files)}, ${a.files} ${card_files(x)}`);
      if (sh) {
        b = x.shot();
        ok(b.files === 2 && card_files(x) === 2 && modes(b) === `${COMBINE.mode}, ${COMBINE.still}`, `${tag}: the second pair's file: ${b.files} ${card_files(x)} (${modes(b)})`);
        ok(take.uhs_frames > 4 && take.uhs_quiets >= 2, `${tag}: frames past the two pictures, their planes without an end: ${take.uhs_frames} frames, ${take.uhs_quiets} planes`);
      }
      ok(sh ? ids.join() === [...a.asked, ...b.asked].filter((q) => q.mode === COMBINE.mode).flatMap((q) => q.shots.slice(1)).join() : ids.join() === ',', `${tag}: takepic for the pictures' shots alone: ${ids.map(String)}`);
      const bad = E.slice(e0).filter((e) => NO_RECORD.includes(e[0]));
      ok(bad.length === 0, `${tag}: none of the errors of a take without a record: ${codes(bad)}`);
      ok(!x.pl.stand_ins_in_use().includes('S-AFMKNT'), `${tag}: S-AFMKNT not in use`);
    } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
    x?.pl.close_session();
  }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: multiUnits, control: controlSession, pair: pairSession, cleaned: cleanedSession, twice: twiceSession, view: viewSession, alone: aloneSession, burst: burstSession, overlay: overlaySession, menu: menuSession }, which = process.argv[2] ?? 'all';
  if (which !== 'all' && !parts[which]) { console.error(`test_multiexp.mjs: ${which}: not units, pair, cleaned, twice, view, alone, burst, overlay, menu or control`); process.exit(2); }
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    const r = await parts[k]();
    console.log(`Multiple Exposure on ${MODEL} ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
