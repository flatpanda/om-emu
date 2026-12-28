// Continuous AF's lock-on natively, with a pretend subject (src/lab/caf.mjs, src/fw/facts.mjs cafLockOn; docs/
// hle-gaps/4.4.md 4.4.22):
//   cafUnits     (firmware-free) the track's tokens and what the AF area sees along it, the optics both ways round, the
//                spans; the refusals; the rule on an image without the lock-on's names answers undefined, and with them
//                alone it throws
//   cafSession   (firmware: E148) the settings the firmware's start reads for the five levels; something crossing in
//                front for 200 ms: the lens stays, but at -2; the subject gone for good: held for the level's time,
//                then followed; the smallest jump that holds, each way and on every level, against the thresholds as
//                read in the code; a subject that walks is followed with no hold, and its hold when it is covered ends
//                at the walk's place. Control: the image with level 0's time changed holds for that time, level +1
//                as before (the firmware's code decides, not the bench)
//   node emu/test/test_caf.mjs [--session]        (OM_EMU_MODEL=E148 for the session)
import { fileURLToPath } from 'node:url';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const refuses = (fn, re) => { try { fn(); return false; } catch (e) { return e instanceof RangeError && re.test(e.message); } };

export async function cafUnits() {
  const t = tester(), { ok } = t;
  const { parseTrack, checkTrack, trackAt, trackMs, optics, spans, runTrack } = await import('../src/lab/caf.mjs');
  const { cafLockOn } = await import('../src/fw/facts.mjs');
  const track = parseTrack('still:100 block:1000:50 to:2000:100 jump:5000 still:50');
  ok(trackMs(track) === 300, `the track's length: ${trackMs(track)}`);
  const at = (ms) => { const { subject, seen } = trackAt(track, 3000, ms); return `${subject}/${seen}`; };
  ok(at(0) === '3000/3000' && at(99) === '3000/3000', `the subject still: ${at(0)} ${at(99)}`);
  ok(at(100) === '3000/1000' && at(149) === '3000/1000' && at(150) === '3000/3000', `a block covers it and ends: ${at(100)} ${at(149)} ${at(150)}`);
  ok(at(200) === '2500/2500', `half way of a walk: ${at(200)}`);
  ok(at(250) === '5000/5000' && at(10000) === '5000/5000', `a jump at once, and the last place after the end: ${at(250)} ${at(10000)}`);
  for (const [text, re] of [['', /empty/], ['still', /still/], ['still:0', /still:0/], ['to:5', /to:5/], ['fly:1', /fly/], ['block:1:x', /block/], ['still:', /still/]]) ok(refuses(() => parseTrack(text), re), `the track ${JSON.stringify(text)} is refused by name`);
  // a distance no frame sees
  const seen = (text, fps = 30) => checkTrack(parseTrack(text), fps);
  for (const [text, re] of [['jump:1000', /jump:1000: no frame sees it at 30 .*add still/], ['still:100 jump:1000', /jump:1000: no frame/], ['jump:1000 jump:2000 still:100', /jump:1000: no frame/], ['still:1010 block:1000:10 still:100', /block:1000:10: no frame/], ['still:100 jump:1000 block:500:100', /jump:1000: no frame/], ['jump:1000 block:500:100 jump:2000 still:100', /jump:1000: no frame/]]) {
    ok(refuses(() => seen(text), re) && refuses(() => runTrack(null, { track: text }), re), `the track ${JSON.stringify(text)}: a distance no frame sees is refused`);
  }
  let all = true;
  try { seen('still:1000 jump:1000 still:10 jump:2000 still:100'); seen('still:1010 block:1000:10 still:100', 100); seen('still:1000 to:2000:10'); seen('jump:1000 block:500:100 still:100'); } catch { all = false; }
  ok(all && refuses(() => seen('still:100', 0), /0 frames a second/), 'control: the same seen by a frame, and a walk between two, are taken');
  const near = optics({ focal: 40, fnumber: 2.8 }), far = optics({ focal: 40, fnumber: 2.8, nearIsLarger: false });
  ok(near.depth === 42 && near.position(1000) === 1667 && near.position(5000) === 323, `the optics: ${near.depth} ${near.position(1000)} ${near.position(5000)}`);
  ok(far.position(1000) === -1667, `the other way round: ${far.position(1000)}`);
  ok(refuses(() => near.position(80), /80 mm/) && refuses(() => optics({ focal: 0 }), /focal length 0/), 'a subject inside twice the focal length and a lens of none are refused');
  const s = spans([['follow', 0, 3], ['follow', 10, 4], ['hold', 20, 0], ['follow', 30, 1]].map(([name, ms, drive]) => ({ name, ms, drive })));
  ok(JSON.stringify(s) === JSON.stringify([{ name: 'follow', from: 0, to: 10, frames: 2, driven: 7 }, { name: 'hold', from: 20, to: 20, frames: 1, driven: 0 }, { name: 'follow', from: 30, to: 30, frames: 1, driven: 1 }]), `the spans: ${JSON.stringify(s)}`);
  const img = new Uint8Array(0x2000);
  ok(cafLockOn(img) === undefined, 'an image without the lock-on\'s names: no fact');
  // a reset jump and the two names, nothing that loads them
  img.set([0xfc, 0xdc, 0xf9, 0x10, 0x02, 0x60, 0xf0, 0xf4], 0x40);
  img.set(new TextEncoder().encode('\0lock_on_init\0lock_on_exec start\n\0'), 0x1000);
  let m = '';
  try { cafLockOn(img); } catch (e) { m = e.message; }
  ok(/0 loads of "lock_on_init"/.test(m), `the names alone: ${m || 'answered'}`);
  return { checks: t.checks, bad: t.bad };
}

// each level: [whether it holds, the time, the threshold of a jump to a larger position, to a smaller one], the
// immediates of the start's five cases (E148 run-time 0x60719aa5, 0x60719abf, 0x60719add, 0x60719afb, 0x60719b18, D)
const SETTINGS = { '-2': [false, 100, 0xa0, 0xa0], '-1': [true, 200, 0xa0, 0x50], 0: [true, 400, 0x80, 0x30], 1: [true, 800, 0x60, 0x28], 2: [true, 1600, 0x42, 0x20] };
// `mov 400,d0` of level 0's time, the only one in the start's first 512 bytes (E148 run-time 0x60719ae5, D), for the control
const TIME_0 = { from: [0x2c, 0x90, 0x01], to: [0x2c, 0x64, 0x00], span: 512 };

// env: {rom, createHash} in place of the model's unpacked blocks
export async function cafSession(env = null) {
  const t = tester(), { ok } = t;
  const { CafBench, LEVELS, runTrack, spans } = await import('../src/lab/caf.mjs');
  const { cafLockOn } = await import('../src/fw/facts.mjs');
  env ??= await import('../checks/lib/env.mjs').then(({ loadImage, createHash }) => ({ rom: loadImage(), createHash }));
  const bench = new CafBench(env);
  const line = (r) => spans(r.frames).map((s) => `${s.name}:${s.frames}`).join(' ');
  try {
    for (const level of LEVELS) {
      const [need, hold, plus, minus] = SETTINGS[level], got = bench.start(level);
      ok(JSON.stringify(got) === JSON.stringify({ need, hold_ms: hold, th_plus: plus, th_minus: minus }), `level ${level}: ${JSON.stringify(got)}`);
      const cross = runTrack(bench, { level, track: 'still:1000 block:1000:200 still:800' }), driven = cross.frames.some((f) => f.drive !== 0);
      ok(line(cross) === (need ? 'follow:30 hold:6 back:1 follow:23' : 'follow:60') && driven === !need, `level ${level}, something crosses for 200 ms: ${line(cross)}, driven ${driven}`);
      const gone = runTrack(bench, { level, track: 'still:1000 jump:1000 still:2200' }), held = Math.ceil(hold / (1000 / 30)), end = gone.frames.at(-1);
      ok(line(gone) === (need ? `follow:30 hold:${held} give-up:1 follow:${96 - 31 - held}` : 'follow:96') && end.lens === 1667, `level ${level}, another subject for good: ${line(gone)}, the lens at ${end.lens}`);
      // the smallest jump that holds: depth x threshold x 16 / 256 (0x6071a32d..0x6071a340)
      for (const [sign, th] of [[1, plus], [-1, minus]]) {
        const holds = (jump) => {
          bench.depth(42); bench.start(level);
          for (let k = 0; k < 20; k++) bench.frame({ ms: 1000 + k * 33, measured: 5000, lens: 5000 });
          return bench.frame({ ms: 1000 + 20 * 33, measured: 5000 + sign * jump, lens: 5000 }).status === 1;
        };
        const want = Math.floor(42 * th * 16 / 256);
        ok(need ? holds(want) && !holds(want - 1) : !holds(want) && !holds(4 * want), `level ${level}, a jump of ${sign * want}: ${holds(want)}, one pulse less: ${holds(want - 1)}`);
      }
    }
    const walk = runTrack(bench, { level: 0, track: 'to:3000:3000 block:1000:200 still:500', start: 8000 }), back = walk.frames.find((f) => f.name === 'back');
    ok(line(walk) === 'follow:90 hold:6 back:1 follow:14' && walk.frames.slice(20, 90).every((f) => f.line.valid && f.line.slope > 0) && back.lens + back.drive === 541, `a subject that walks, then covered: ${line(walk)}, back at ${back?.lens + back?.drive}`);
  } finally { bench.close(); }
  // controls
  const rom = env.rom.slice(), init = cafLockOn(rom).init - 0x50000000;
  const times = Array.from({ length: TIME_0.span }, (_, k) => init + k).filter((o) => TIME_0.from.every((b, k) => rom[o + k] === b));
  ok(times.length === 1, `control: level 0's time at one place of the start: ${times.length}`);
  rom.set(TIME_0.to, times[0]);
  const other = new CafBench({ ...env, rom });
  try {
    const r = runTrack(other, { level: 0, track: 'still:1000 jump:1000 still:1000' });
    ok(r.settings.hold_ms === 100 && line(r) === 'follow:30 hold:3 give-up:1 follow:26', `control: level 0's time made 100 ms: ${r.settings.hold_ms}, ${line(r)}`);
    ok(line(runTrack(other, { level: 1, track: 'still:1000 jump:1000 still:1000' })).startsWith('follow:30 hold:24'), 'control: level +1 as before');
  } finally { other.close(); }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = process.argv.includes('--session') ? await cafSession() : await cafUnits();
  console.log(`test_caf: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((b) => console.log('  ', b));
  process.exit(r.bad.length ? 1 : 0);
}
