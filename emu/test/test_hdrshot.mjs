// An HDR bracketing series and HDR1 on TAKE_MAIN's high-speed states (src/lab/take.mjs SERIES, still_next,
// series_prepro; src/lab/camapp.mjs takepic_series_note, takepic_still_reply; docs/hle-gaps/4.3.md 4.3.73): setting
// MODE_BRACKET_HDR (471) at one of its values, then S1 and S2 as a finger holds them for the series
//   seriesSession   value 25 (3 frames, 2.0 EV; on E143 also 26, 5 frames, 2.0 EV, whose fifth frame's Bayer buffer
//                   lies outside the CPU's view of the DRAM): the application's command 11 and one command 12 a
//                   further frame; HsContRdy's request 7 once a further frame, REC's pre-process answered once a
//                   frame, a reply and a file a frame, each file's Exif exposure (ExposureTime and FNumber) the
//                   series' step from the first's; TAKE_MAIN through HsContEndPre and HsContEnd back to Idle
//   mergeSession    value 30 (HDR1): four frames captured, no file, and the session stops by name at the merge's record
//                   request (REC_EXEC_MAIN 16, Mode 4108) with TAKE_MAIN back in Idle
//   controlSession  the mutant no-recprepro: without REC's pre-process answers the three frames are captured but none
//                   is replied to: no file, TAKE_MAIN waits in HsContWait. MODE_BRACKET_HDR at its off value: one
//                   picture, no command 12, none of the series' stand-ins
//   node emu/test/test_hdrshot.mjs [series|merge|control]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { settingNames } from '../host/setnames.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };       // (test_take_native.mjs's)
const MAIN_STATE = A(0x62A3F018), MAIN_STATES = A(0x605BFBC8);
const EXPOSURE_TIME = 0x829A, F_NUMBER = 0x829D;
const SERIES_STANDINS = ['S-RECPREPRO'];

async function open(value, extra = {}) {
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
function press(x, hold) {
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
    return { e: [EXPOSURE_TIME, F_NUMBER].map((k) => { const q = exif?.get(k); return q ? q[0] / q[1] : null; }), luma: y.reduce((s, v) => s + v, 0) / y.length };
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
      x.pl.run_input({ type: 'scene', change: { liveview: true } });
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

export async function mergeSession() {
  const bad = [], tag = 'MODE_BRACKET_HDR 30 (HDR1)';
  let checks = 0, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try {
    x = await open(30);
    const { ca, take, state } = x, stop = press(x, 1200);
    ok(/S-TAKEPIC: the HDR merge: .*one file of the 4 frames \d+, \d+, \d+, \d+ .*Mode 4108/.test(stop ?? ''), `${tag}: the session stops at the merge's record request, by name: ${(stop ?? 'no stop').slice(0, 300)}`);
    ok(ca.takepic_replies === 4 && ca.images.length === 0 && state() === 'Idle', `${tag}: four frames captured and replied to, no picture, TAKE_MAIN in Idle: ${ca.takepic_replies} ${ca.images.length} ${state()} (commands ${commands(take)})`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); checks++; }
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
  const parts = { series: seriesSession, merge: mergeSession, control: controlSession }, which = process.argv[2] ?? 'all';
  if (which !== 'all' && !parts[which]) { console.error(`test_hdrshot.mjs: ${which}: not series, merge or control`); process.exit(2); }
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    const r = await parts[k]();
    console.log(`HDR bracketing and HDR1 on ${MODEL} ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
