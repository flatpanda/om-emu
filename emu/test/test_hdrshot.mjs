// An HDR bracketing series and the HDR merges on TAKE_MAIN's high-speed states (src/lab/take.mjs SERIES, still_next,
// series_prepro; src/lab/camapp.mjs takepic_series_note, takepic_still_reply, takepic_merge_picture;
// docs/hle-gaps/4.3.md 4.3.73, 4.3.79): setting MODE_BRACKET_HDR (471) at one of its values, then S1 and S2 as a finger holds them for the
// series
//   seriesSession   value 25 (3 frames, 2.0 EV; on E143 also 26, 5 frames, 2.0 EV, whose fifth frame's Bayer buffer
//                   lies outside the CPU's view of the DRAM): the application's command 11 and one command 12 a
//                   further frame; HsContRdy's request 7 once a further frame, REC's pre-process answered once a
//                   frame, a reply and a file a frame, each file's Exif exposure (ExposureTime and FNumber) the
//                   series' step from the first's; TAKE_MAIN through HsContEndPre and HsContEnd back to Idle
//   mergeSession    values 30 (HDR1) and 31 (HDR2), two presses each: four frames captured, one file at the merge's
//                   record request (REC_EXEC_MAIN 16, Mode 4108), its packet REC_MAIN's own, TAKE_MAIN back in Idle and
//                   the four shots freed; the file's exposure is the frames' mean and its maker note's StackedImage the
//                   merge's. The scene gets 1 EV brighter between S1 and S2: where a single still of the chart is
//                   white, the merged file keeps its shades. A request of another Mode stops by name; without a card the
//                   application asks for no merge
//   rawSession      HDR1 and HDR2 at RAW + JPEG (docs/hle-gaps/4.3.md 4.3.109): a .JPG and an .ORF of one number, the
//                   .JPG the merge; the RAW codec runs once, on the second shot's Bayer frame, and the .ORF's preview is
//                   that shot's own picture. Control: RAW alone, which the camera's menu does not offer with them,
//                   stops by name
//   controlSession  the mutant no-recprepro: without REC's pre-process answers the three frames are captured but none
//                   is replied to: no file, TAKE_MAIN waits in HsContWait. MODE_BRACKET_HDR at its off value: one
//                   picture, no command 12, none of the series' stand-ins
//   node emu/test/test_hdrshot.mjs [series|merge|raw|control]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { settingNames } from '../host/setnames.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { ifd, preview } from './test_raw.mjs';
import { bayerAt, geometry } from '../src/lab/rawframe.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };       // (test_take_native.mjs's)
const MAIN_STATE = A(0x62A3F018), MAIN_STATES = A(0x605BFBC8);
const EXPOSURE_TIME = 0x829A, F_NUMBER = 0x829D, MAKER_NOTE = 0x927C;
const SERIES_STANDINS = ['S-RECPREPRO'];
// the module event post, and REC_IMAGE's take-free event (docs/hle-gaps/4.1.md 4.1.19)
const MODULE_EVENT_POST = A(0x50025095), TAKE_FREE_EVENT = 0x040800f0;

export async function open(value, extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, ...extra }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, take = ca.take, sim = lab.sim;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const str = (a) => { let t = ''; for (let c; (c = sim.read(a + t.length, 1)[0]) && t.length < 32;) t += String.fromCharCode(c); return t; };
  const state = () => { const b = sim.read(MAIN_STATE, 2); return str(sim.u32(MAIN_STATES + 20 * (b[0] | b[1] << 8) + 4) >>> 0); };
  idle(1500);
  // the setting, by its descriptor's own value row (+4 the members, +8 the values, +12 the bytes and a row's)
  const id = settingNames(MODEL).id('MODE_BRACKET_HDR'), d = lab.descriptor(id).address, u32 = (a) => sim.u32(a) >>> 0;
  const rows = u32(d + 4), values = u32(d + 8), size = sim.read(d + 12, 4), row = size[2] | size[3] << 8, n = (size[0] | size[1] << 8) / row;
  const k = Array.from({ length: n }, (_, j) => u32(values + 4 * j)).indexOf(value);
  if (k < 0) throw new Error(`MODE_BRACKET_HDR (${id}) has no value ${value}`);
  // (the setting's rules read more than the 2000 values set_group's budget allows, X: a larger one for this write
  // alone)
  const S = s.constructor, budget = S.SET_HOOKS;
  S.SET_HOOKS = 1000000;
  try { s.set_group(id, Array.from({ length: row / 4 }, (_, j) => u32(rows + row * k + 4 * j))); } finally { S.SET_HOOKS = budget; }
  idle(900);
  return { pl, s, lab, ca, take, idle, state, id };
}
// S1, S2 held hold ms, the releases; the error the session stopped with, or null
export function press(x, hold) {
  const { s, ca, idle } = x, key = (k, d) => { s.key(k, d); ca.pump(); };
  try { key('s1', 'down'); idle(700); key('s2', 'down'); idle(hold); key('s2', 'up'); key('s1', 'up'); idle(1500); } catch (e) { return e.message; }
  return null;
}
const commands = (take) => take.requests.filter((r) => r.dir === 'in' && r.task === 'TAKE_MAIN' && r.queue === 'TAKE_EXEC').map((r) => r.command);
// each picture's file on the card: its Exif ExposureTime in seconds and FNumber, [t, N], and its mean luma
function files(x) {
  const card = x.s.storage.card, v = openVolume((lba, n) => card.read(lba, n));
  return x.ca.images.map((im) => {
    const b = v.data(v.find(im.file.path.replace(/^C:\\/, '').replaceAll('\\', '/'))), exif = readExif(b)?.exif, y = decodeJpeg(b).components[0].samples;
    return { y, stacked: stackedImage(exif?.get(MAKER_NOTE) ?? []), e: [EXPOSURE_TIME, F_NUMBER].map((k) => { const q = exif?.get(k); return q ? q[0] / q[1] : null; }), luma: y.reduce((s, v) => s + v, 0) / y.length };
  });
}

export async function seriesSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // [the value, the frames' EV from the first, in the order taken (X); positive is less exposure]
  for (const [value, stops] of [[25, [0, 2, -2]], ...(ON_LAB_MODEL ? [[26, [0, 4, 2, -2, -4]]] : [])]) {
    const tag = `MODE_BRACKET_HDR ${value} (${stops.length} frames)`, n = stops.length;
    let x = null;
    try {
      x = await open(value);
      x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
      x.idle(300);
      const { pl, ca, take, state } = x, stop = press(x, 1200), c = commands(take);
      ok(stop === null, `${tag}: the session goes on: ${(stop ?? '').slice(0, 300)}`);
      ok(c.filter((v) => v === 11).length === 1 && c.filter((v) => v === 12).length === n - 1, `${tag}: TAKE_MAIN takes command 11 and ${n - 1} commands 12: ${c}`);
      ok(take.next_caps.length === n - 1 && take.prepros === n, `${tag}: HsContRdy's request 7 ${n - 1} times (S-STLCAP), REC's pre-process answered ${n} times (S-RECPREPRO): ${take.next_caps.length} ${take.prepros}`);
      ok(ca.takepic_replies === n && ca.images.length === n && ca.takepic_series.length === 0 && ca.takepic_held === null, `${tag}: a reply and a picture a frame, no request left open: ${ca.takepic_replies} ${ca.images.length} ${ca.takepic_series.length}`);
      // the whole exposure t / N^2: at the dial's P the program gives the step to both, half in each (X)
      const shot = files(x), e = shot.map((f) => f.e), luma = shot.map((f) => f.luma), of = ([t, N]) => t / (N * N), ev = e.map((v) => Math.log2(of(e[0]) / of(v)));
      ok(ev.length === n && ev.every((v, k) => Math.abs(v - stops[k]) < 0.2), `${tag}: the files' Exif exposures at ${stops.join(', ')} EV from the first: ${e.map(([t, N]) => `${t?.toPrecision(3)} s F${N}`).join(', ')}; ${ev.map((v) => v.toFixed(2)).join(' ')}`);
      // and the pictures: the less exposure a frame has, the darker its file
      const dark = stops.map((v, k) => [v, luma[k]]).sort((a, b) => a[0] - b[0]).map(([, l]) => l);
      ok(dark.length === n && dark.every((l, k) => k === 0 || l < dark[k - 1] - 10), `${tag}: the files' mean luma falls with the exposure (EV ${stops}): ${luma.map((l) => l?.toFixed(1)).join(' ')}`);
      ok(new Set(e.map(([t]) => t)).size === n, `${tag}: ${n} exposure times: ${e.map(([t]) => t?.toPrecision(3)).join(' ')}`);
      ok(state() === 'Idle', `${tag}: TAKE_MAIN back in Idle after HsContEnd and the releases: ${state()}`);
      const used = pl.stand_ins_in_use();
      ok(SERIES_STANDINS.every((l) => used.includes(l)), `${tag}: ${SERIES_STANDINS.join(', ')} in use`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// S1 held, the scene made EV_UP brighter, S2: a picture whose exposure was metered before the change
const EV_UP = 1, WHITE = 254;
function bright_press(x, hold) {
  const { s, pl, ca, idle } = x, key = (k, d) => { s.key(k, d); ca.pump(); };
  try {
    key('s1', 'down'); idle(700);
    pl.run_input({ type: 'scene', change: { ev: s.scene.ev + EV_UP } });
    key('s2', 'down'); idle(hold); key('s2', 'up'); key('s1', 'up'); idle(1500);
  } catch (e) { return e.message; }
  return null;
}
const live = (x) => { x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } }); x.idle(300); };
// the maker note mn's StackedImage (CameraSettings' tag 0x0804, two LONGs at an offset in the note: the kind, the
// frames), found by its directory entry's first eight bytes, or null
const STACKED_ENTRY = [0x04, 0x08, 4, 0, 2, 0, 0, 0];
export function stackedImage(mn) {
  const u32 = (o) => (mn[o] | mn[o + 1] << 8 | mn[o + 2] << 16 | mn[o + 3] << 24) >>> 0;
  const at = mn.findIndex((_, k) => STACKED_ENTRY.every((v, j) => mn[k + j] === v));
  return at < 0 ? null : [u32(u32(at + 8)), u32(u32(at + 8) + 4)];
}
const spread = (v) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return { mean: m, sd: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) }; };

export async function mergeSession() {
  const bad = [];
  let checks = 0, x = null, white = [];
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // the control picture: one still of the brighter scene, the chart's light squares and half its ramp white
  try {
    x = await open(0); live(x);
    const stop = bright_press(x, 400), y = files(x)[0]?.y ?? [];
    white = [...y.keys()].filter((i) => y[i] >= WHITE);
    ok(stop === null && x.ca.images.length === 1 && white.length > 0.2 * y.length && !x.pl.stand_ins_in_use().includes('A-HDRMERGE-1'), `a single still of the brighter scene: a fifth of it white, no merge: ${white.length} of ${y.length} ${(stop ?? '').slice(0, 200)}`);
  } catch (e) { bad.push(`the control still: ${e.message.slice(0, 600)}`); checks++; }
  x?.pl.close_session();
  // [the value, its name, the frames' EV from the second (X), StackedImage's kind (X)]
  for (const [value, name, stops, kind] of [[30, 'HDR1', [-1, 0, 1, 2], 5], [31, 'HDR2', [-1.5, 0, 1, 2.5], 6]]) {
    const tag = `MODE_BRACKET_HDR ${value} (${name})`;
    x = null;
    try {
      x = await open(value); live(x);
      const { pl, s, ca, take, state } = x, sim = s.lab.sim, rec = s.storage.rec, T = rec.shot.record;
      const used = (id) => { const b = sim.read(T.table + T.entry * id, 2); return (b[0] | b[1] << 8) !== 0; };   // the entry's flags
      const seen = [], events = [], own = ca.takepic_merge_picture.bind(ca);
      ca.takepic_merge_picture = (m) => { seen.push({ shots: m.shots, held: m.shots.map(used) }); own(m); };
      s.lab.observe(MODULE_EVENT_POST, (l, r) => { if ((r.d0 >>> 0) === TAKE_FREE_EVENT) events.push(r.d1 >>> 0); }, 'obs-hdrmerge');
      for (const [k, go] of [[0, press], [1, bright_press]]) {
        const caps = s.scene.captures.length, stop = go(x, 1200), t = `${tag}, press ${k + 1}`, m = seen[k];
        ok(stop === null, `${t}: the session goes on: ${(stop ?? '').slice(0, 300)}`);
        ok(ca.takepic_replies === 4 * (k + 1) && ca.images.length === k + 1 && ca.takepic_merges === k + 1 && state() === 'Idle', `${t}: four frames replied to, one picture, TAKE_MAIN in Idle: ${ca.takepic_replies} ${ca.images.length} ${ca.takepic_merges} ${state()} (commands ${commands(take)})`);
        ok(rec.request_packets === k + 1 && m?.shots.length === 4 && events.length === k + 1 && events[k] === m.shots[1], `${t}: REC_MAIN's own packet, and REC_IMAGE's take-free event for the second shot: ${rec.request_packets} ${events} of ${m?.shots}`);
        ok(m?.held.every(Boolean) && !m.shots.some(used) && ca.takepic_merge.size === 0, `${t}: the four shots' records held at the request and free after it: ${m?.held} ${m?.shots.map(used)}`);
        const ev = s.scene.captures.slice(caps).map((c) => c.ev_offset);
        ok(ev.length === 4 && ev.every((v, j) => Math.abs(v - ev[1] - stops[j]) < 0.1), `${t}: the frames at ${stops} EV from the second: ${ev}`);
      }
      const out = files(x), metered = x.s.scene.captures.at(-1);
      ok(out.length === 2 && out.every((f) => Math.abs(Math.log2(f.e[0] / metered.shutter_s) + (metered.ev_offset - EV_UP)) < 0.2 && f.e[1] !== null), `${tag}: the files' ExposureTime is the frames' mean: ${out.map((f) => f.e)} (last frame ${metered.shutter_s} s at ${metered.ev_offset} EV)`);
      ok(out.every((f) => f.stacked?.[0] === kind && f.stacked[1] === 4), `${tag}: StackedImage ${kind}, 4 frames: ${out.map((f) => f.stacked)}`);
      // the pixels a single still of the brighter scene has white: shades below white in the merged file
      const light = white.map((i) => out[1].y[i]), { mean, sd } = spread(light);
      ok(light.length > 0 && mean < 240 && sd > 5, `${tag}: detail where the single still is white: mean ${mean.toFixed(1)}, deviation ${sd.toFixed(2)}`);
      ok(['A-HDRMERGE-1', 'S-RECREQ', ...SERIES_STANDINS].every((l) => pl.stand_ins_in_use().includes(l)), `${tag}: A-HDRMERGE-1 in use`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); checks++; }
    x?.pl.close_session();
  }
  // the controls: what is not modelled stops by name, and without a card the application asks for no merge
  const control = async (what, prepare, check) => {
    x = null;
    try {
      x = await open(30); live(x);
      prepare(x);
      const stop = press(x, 1200);
      ok(check(stop, x), `HDR1 ${what}: ${x.ca.images.length} pictures, ${x.ca.takepic_replies} replies, ${x.state()}: ${(stop ?? 'no stop').slice(0, 300)}`);
    } catch (e) { bad.push(`HDR1 ${what}: ${e.message.slice(0, 600)}`); checks++; }
    x?.pl.close_session();
  };
  await control('with another Mode in the request', ({ ca, s }) => {
    const free = ca.take_free.bind(ca);
    ca.take_free = (q, w, ...r) => { if (ca.takepic_merge.size === 4 && w[2] === 16) s.lab.sim.write(w[3] + 72, Uint8Array.of(0x01, 0x10)); return free(q, w, ...r); };
  }, (stop, { ca }) => /S-TAKEPIC: the HDR merge: .*4 frames .*Mode 4097\): not the request of Mode 4108/.test(stop ?? '') && ca.images.length === 0);
  await control('without a card', ({ pl, idle }) => { pl.run_input({ type: 'card', action: 'remove' }); idle(800); },
    (stop, { ca, s, state }) => stop === null && ca.takepic_replies === 4 && ca.images.length === 0 && ca.takepic_merges === 0 && s.storage.rec.request_packets === 0 && state() === 'Idle');
  return { checks, bad };
}

export async function rawSession() {
  const bad = [];
  let checks = 0, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, quality = ({ s, idle }, v) => { s.set_group(settingNames(MODEL).id('MODE_QUALITY'), v); idle(500); };
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  for (const [value, name, kind] of [[30, 'HDR1', 5], [31, 'HDR2', 6]]) {
    const tag = `${name} at RAW + JPEG`;
    x = null;
    try {
      x = await open(value); quality(x, [1, 1]); live(x);
      const { s, ca, lab, state } = x, rec = s.storage.rec, own = ca.takepic_merge_picture.bind(ca), at = (id) => bayerAt(lab, { id }, geometry(lab.sim)).address;
      let m = null;
      ca.takepic_merge_picture = (q) => { m = { shots: q.shots, bayer: q.shots.map(at), second: ca.views.get(ca.takepic_merge.get(q.shots[1]).release) }; own(q); };
      const stop = bright_press(x, 1200), im = rec.images.at(-1), card = s.storage.card, v = openVolume((lba, n) => card.read(lba, n)), dir = v.list(v.find('DCIM/100OMSYS')).filter((e) => !e.dir);
      ok(stop === null && ca.takepic_replies === 4 && ca.takepic_merges === 1 && ca.takepic_merge.size === 0 && state() === 'Idle', `${tag}: four frames, one merge, TAKE_MAIN in Idle: ${ca.takepic_replies} ${ca.takepic_merges} ${state()} ${(stop ?? '').slice(0, 300)}`);
      ok(dir.map((e) => e.name).sort().join() === 'P1010001.JPG,P1010001.ORF' && ca.images.length === 1, `${tag}: the card holds ${dir.map((e) => e.name)}, ${ca.images.length} picture`);
      ok(im.encodes.map((e) => e.kind).join() === 'jpeg,orf' && im.codec.length === 1 && im.codec[0].src === m.bayer[1] && new Set(m.bayer).size === 4, `${tag}: one codec run, on the second shot's Bayer frame: ${im.codec.map((c) => c.src.toString(16))} of ${m.bayer.map((a) => a.toString(16))}`);
      const b = v.data(dir.find((e) => /ORF$/.test(e.name))), i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), ex = ifd(b, i0[0x8769].v), mn = ex[MAKER_NOTE], pv = preview(b);
      const y = decodeJpeg(b.subarray(pv.at, pv.at + pv.n)).components[0].samples, one = s.picture_frame(m.second), lum = mean(one[2].map((r) => mean(r.filter((_, k) => k % 2 === 0)))), [jpg] = files(x);
      ok(Math.abs(mean(y) - lum) < 2 && Math.abs(jpg.luma - lum) > 5, `${tag}: the .ORF's preview is the second shot's picture, not the merge: mean luma ${mean(y).toFixed(1)}, the shot's ${lum.toFixed(1)}, the merge's ${jpg.luma.toFixed(1)}`);
      const mark = stackedImage(b.subarray(mn.at, mn.at + mn.n)), [n, d] = [0, 4].map((o) => new DataView(b.buffer, b.byteOffset).getUint32(ex[EXPOSURE_TIME].at + o, true));
      ok(jpg.stacked?.[0] === kind && jpg.stacked[1] === 4 && mark?.[0] === 0, `${tag}: StackedImage ${kind}, 4 frames in the .JPG, 0 in the .ORF: ${jpg.stacked}; ${mark}`);
      ok(Math.abs(Math.log2(n / d / jpg.e[0]) + 0.5) < 0.2, `${tag}: the .ORF's ExposureTime is the second shot's, half an EV below the .JPG's mean: ${n}/${d}, ${jpg.e[0]}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); checks++; }
    x?.pl.close_session();
  }
  x = null;
  try {
    x = await open(30); quality(x, [4, 1]); live(x);
    const stop = press(x, 1200);
    ok(/S-RECREQ: an HDR merge of the file type 2 \(RAW\)/.test(stop ?? '') && x.ca.images.every((im) => !im.file), `HDR1 at RAW alone: ${(stop ?? 'no stop').slice(0, 300)}`);
  } catch (e) { bad.push(`HDR1 at RAW alone: ${e.message.slice(0, 600)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

export async function controlSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const mutant of ['no-recprepro', null]) {
    const tag = mutant ? `MODE_BRACKET_HDR 25, the mutant ${mutant}` : 'MODE_BRACKET_HDR 0 (off)';
    let x = null;
    try {
      x = await open(mutant ? 25 : 0, mutant ? { x_mutant: mutant } : {});
      const { pl, ca, take, state } = x, stop = press(x, 700);
      if (mutant) ok(stop === null && ca.release === 3 && ca.takepic_replies === 0 && ca.images.length === 0 && take.prepros === 0 && state() === 'HsContWait', `${tag}: three captures, no reply, no file, TAKE_MAIN waits in HsContWait: ${ca.release} ${ca.takepic_replies} ${ca.images.length} ${state()} ${(stop ?? '').slice(0, 200)}`);
      else {
        const c = commands(take), used = pl.stand_ins_in_use();
        ok(stop === null && ca.images.length === 1 && ca.release === 1 && c.includes(11) && !c.includes(12) && state() === 'Idle', `${tag}: one capture, one picture, no command 12: ${ca.release} ${ca.images.length} ${c} ${state()} ${(stop ?? '').slice(0, 200)}`);
        ok(take.next_caps.length === 0 && take.prepros === 0 && !SERIES_STANDINS.some((l) => used.includes(l)), `${tag}: none of the series' answers: ${take.next_caps.length} ${take.prepros}`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { series: seriesSession, merge: mergeSession, raw: rawSession, control: controlSession }, which = process.argv[2] ?? 'all';
  if (which !== 'all' && !parts[which]) { console.error(`test_hdrshot.mjs: ${which}: not series, merge, raw or control`); process.exit(2); }
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    const r = await parts[k]();
    console.log(`HDR bracketing and the HDR merges on ${MODEL} ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
