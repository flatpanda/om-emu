// What a self timer's release leaves behind: PLAY opens, the next S1 and S2 and a touch release each take their
// picture (docs/hle-gaps/4.3.md 4.3.111). Until 4.3.71 none of the three came after the silent 2 s self timer, the
// drive's value 34, which the Drive button and two detents of the main dial to the left give on E143 and E146:
// TAKE_MAIN stayed in StlTake for the electronic shutter's event 0x100 bit 0x400. The mechanical ones were never held.
//   selftimerSession (firmware, OM_EMU_MODEL) the drive at each of its self timers: on E143, E146 and E147 2 s (4),
//                  12 s (5), custom (24) and the silent 2 s (34; last, since the lab's setter does not leave it for 0
//                  after shots, 4.3.71), on another body every value whose record has a self timer. For each: S1 and
//                  S2, no file before the timer's end and its pictures after it; PLAY shows a picture and closes; S1
//                  and S2 again; a tap on the live view (not on E129, E132 and E145, which have no touch panel); PLAY
//                  again. After the 12 s timer the drive is back at single (0) for the later two. Each picture is a
//                  file of its own on the card, by the independent reader, and not black
//   then           E143 and E146: the same for the value the Drive button and the dial give
//   control        E143, E146, E147: the mutant no-rsevent, the lab before 4.3.71. After the 2 s timer PLAY opens;
//                  after the silent one its picture is there, PLAY does not open, and S1 and S2 and the tap take none
//   node emu/test/test_selftimer.mjs
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';

const NATIVE = ['E143', 'E146', 'E147'], KEYED = ['E143', 'E146'], NO_TOUCH = ['E129', 'E132', 'E145'];
const SELF_2S = 4, SELF_12S = 5, SELF_CUSTOM = 24, SINGLE = 0, SILENT_2S = 34, NATIVE_DRIVES = [SELF_2S, SELF_12S, SELF_CUSTOM, SILENT_2S], LONG = 10000;
const PLAYING = /^SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE$/, SHOOTING = /^SS_COMMON\/ID_ST_CA_REQ_DISP$/;
const TAP = { x: 300, y: 200 }, DARK = 20;                 // (a black frame's mean luma is 0)

async function open(mutant = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const { setGroup } = await import('./test_seqframes.mjs');
  const { START_KEYS } = await import('./test_playold.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, ids = driveIds(lab.image);
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const run = (inp) => { pl.run_input(inp); ca.pump(); };
  const key = (id, action) => run({ type: 'key', id, action });
  const press = (id, ms) => { key(id, 'down'); idle(100); key(id, 'up'); idle(ms); };
  // the pictures on the card, each {name, mean luma}, as an independent reader finds them
  const pictures = () => {
    const st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n)), root = vol.list(vol.find('DCIM')).filter((e) => e.dir && !/^\.+$/.test(e.name));
    return root.flatMap((d) => vol.list(vol.find(`DCIM/${d.name}`)).filter((e) => !e.dir && /\.JPG$/i.test(e.name))).map((e) => {
      const { width, height, components: [y] } = decodeJpeg(vol.data(e));
      let sum = 0, n = 0;
      for (let r = 3; r < height; r += 31) for (let c = 2; c < width; c += 31) { sum += y.samples[r * y.width + c]; n++; }
      return { name: e.name, luma: sum / n };
    });
  };
  const shutter = () => { key('s1', 'down'); idle(500); key('s2', 'down'); idle(200); key('s2', 'up'); key('s1', 'up'); };
  const tap = () => { run({ type: 'touch', action: 'down', ...TAP }); idle(100); run({ type: 'touch', action: 'up', ...TAP }); };
  const x = { pl, s, lab, ca, ids, idle, press, pictures, shutter, tap, gui: () => s.status().gui_name, files: () => s.storage.files.length,
    set: (value) => { setGroup(s, ids.drive, value); idle(300); }, drive: () => lab.get(ids.drive), close: () => pl.close_session() };
  // PLAY, then PLAY again: the screens
  x.play = () => { const seen = []; for (let k = 0; k < 2; k++) { press('play', 1200); seen.push(x.gui()); } return seen; };
  // the drive in use: its pictures a release, the timer in ms, the time to its last picture after S2
  x.timer = () => {
    const r = ids.records.get(x.drive());
    if (r.drive === 0) return { count: 1, ms: 0, all: 1500 };
    if (r.drive === 1) return { count: 1, ms: 1000 * r.seconds, all: 1000 * r.seconds + 1500 };
    const [count, interval, wait] = [0, 1, 2].map((k) => lab.get(ids.custom + k));
    return { count, ms: 1000 * wait, all: 1000 * wait + 100 * interval * (count - 1) + 1500 };
  };
  idle(1500);
  for (const k of START_KEYS[MODEL] ?? []) press(k, 900);
  run({ type: 'scene', change: { liveview: true, preset: 'chart' } });
  idle(300);
  return x;
}

// one drive value: the checks of selftimerSession's comment
function release(x, ok, tag) {
  let { count, ms, all } = x.timer();
  const n = x.files(), t = `${tag}, drive ${x.drive()}`;
  x.shutter();
  let early = 0;
  if (ms) { x.idle(ms - 700); early = x.files() - n; }                             // (200 ms after S2 went down)
  x.idle(all - (ms ? ms - 700 : 0));
  const first = x.files() - n, one = x.play();
  ok(early === 0 && first === count, `${t}: ${early} file(s) before the timer's ${ms} ms end, ${first} after it (want ${count})`);
  ok(PLAYING.test(one[0]) && SHOOTING.test(one[1]), `${t}: PLAY and PLAY after it: ${one}`);
  if (ms > LONG) { x.set(SINGLE); ({ count, ms, all } = x.timer()); }              // (the time of two more long timers)
  x.shutter(); x.idle(all);
  const second = x.files() - n - first;
  ok(second === count, `${t}: S1 and S2 after PLAY, drive ${x.drive()}: ${second} file(s) (want ${count})`);
  if (NO_TOUCH.includes(MODEL)) return;
  x.tap(); x.idle(all + 500);
  const third = x.files() - n - first - second, two = x.play();
  ok(third === count, `${t}: a touch release: ${third} file(s) (want ${count})`);
  ok(PLAYING.test(two[0]) && SHOOTING.test(two[1]), `${t}: PLAY and PLAY after it: ${two}`);
}
function card(x, ok, tag) {
  const l = x.pictures(), dark = l.filter((p) => !(p.luma > DARK));
  ok(l.length === x.files() && new Set(l.map((p) => p.name)).size === l.length && !dark.length, `${tag}: ${l.length} pictures on the card of ${x.files()} recorded, ${dark.length} of them black`);
}

export async function selftimerSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const session = async (tag, mutant, f) => {
    let x = null;
    try { x = await open(mutant); await f(x); } catch (e) { ok(false, `${tag}: ${String(e?.stack ?? e).slice(0, 800)}`); }
    x?.close();
  };
  const native = NATIVE.includes(MODEL);
  await session(MODEL, null, (x) => {
    const values = native ? NATIVE_DRIVES : [...x.ids.records].filter(([, r]) => r.drive).map(([v]) => v);
    for (const v of values) { x.set(v); release(x, ok, MODEL); }
    card(x, ok, MODEL);
  });
  if (KEYED.includes(MODEL)) await session(`${MODEL}, the Drive button`, null, (x) => {
    x.press('drive', 900);
    for (let k = 0; k < 2; k++) { x.s.dial_input('main', -1); x.ca.pump(); x.idle(400); }
    x.press('ok', 900);
    ok(x.drive() === SILENT_2S, `${MODEL}, the Drive button and two detents to the left: drive ${x.drive()}, want ${SILENT_2S}`);
    release(x, ok, `${MODEL}, the Drive button`);
    card(x, ok, `${MODEL}, the Drive button`);
  });
  if (native) await session(`${MODEL}, the mutant no-rsevent`, 'no-rsevent', (x) => {
    const tag = `${MODEL}, the mutant no-rsevent`;
    x.set(SELF_2S);
    x.shutter(); x.idle(x.timer().all);
    const n = x.files(), mech = x.play();
    ok(n === 1 && PLAYING.test(mech[0]) && SHOOTING.test(mech[1]), `${tag}: the mechanical timer: ${n} file(s), PLAY and PLAY ${mech}`);
    x.set(SILENT_2S);
    x.shutter(); x.idle(x.timer().all);
    const a = x.files() - n, held = x.play();
    x.shutter(); x.idle(x.timer().all);
    x.tap(); x.idle(x.timer().all + 500);
    ok(a === 1 && held.every((g) => SHOOTING.test(g)) && x.files() === n + 1, `${tag}: the silent timer: ${a} file(s), then PLAY and PLAY ${held}, ${x.files() - n - a} more by S1 and S2 and a tap (want none)`);
  });
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await selftimerSession();
  console.log(`after a self timer's release on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((v) => console.log('  ', v));
  process.exit(r.bad.length ? 1 : 0);
}
