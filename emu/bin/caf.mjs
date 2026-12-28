#!/usr/bin/env node
// Continuous AF's hold-or-follow decision, the body's own firmware on a pretend subject (src/lab/caf.mjs; docs/
// hle-gaps/4.4.md 4.4.22): a line per span of frames with the same decision, for one C-AF Sensitivity or all five.
//   node emu/bin/caf.mjs --model E148 [--level -2|-1|0|1|2|all] [--start MM] [--fps N] [--focal MM] [--fnumber F]
//                        [--near-smaller] [--frames] TRACK...
// TRACK: still:MS, to:MM:MS (walks to MM), jump:MM (the AF area sees MM from now on; it takes no time, so something
// must follow it), block:MM:MS (something at MM covers it for MS), in order, distances in mm from the camera. --start:
// the subject's first distance (3000).
//   node emu/bin/caf.mjs --model E148 --level all still:1000 block:1000:200 still:1000
// follow: the lens is driven to what the area sees; hold: the lens is held; back: the subject came back within the
// hold; give-up: the hold ran out and the lens goes to what the area sees. --near-smaller: the focus pulses count down
// towards a near subject (A-CAFOPT; the firmware's two directions have thresholds of their own). --frames: a JSON line
// per frame. Needs the model's firmware (bin/fetch-fw.mjs). Exit 0; 1 a refusal or a failure; 2 a usage error.
import { takeModel, importLab } from '../host/modelarg.mjs';

const PROG = 'caf.mjs';
const LEVELS = ['-2', '-1', '0', '1', '2', 'all'];
const SPEC = [
  { opt: '--level', type: 'str', choices: LEVELS, default: 'all' }, { opt: '--start', type: 'number', metavar: 'MM', default: 3000 },
  { opt: '--fps', type: 'number', metavar: 'N', default: 30 }, { opt: '--focal', type: 'number', metavar: 'MM', default: 40 },
  { opt: '--fnumber', type: 'number', metavar: 'F', default: 2.8 }, { opt: '--near-smaller', type: 'flag' }, { opt: '--frames', type: 'flag' },
  { name: 'track', positional: true, rest: true, metavar: 'TRACK' },
];
const argv = takeModel(PROG, process.argv.slice(2));
const { provision } = await importLab(PROG, new URL('../host/firmware.mjs', import.meta.url));
const { exitFor, loadImage, createHash } = await importLab(PROG, new URL('../checks/lib/env.mjs', import.meta.url));
const { parseArgs, usage, UsageError } = await import('../checks/lib/args.mjs');
const say = (s) => process.stdout.write(`${s}\n`);

async function main() {
  const a = parseArgs(PROG, argv, SPEC);
  const { CafBench, CafError, parseTrack, checkTrack, optics, runTrack, spans } = await importLab(PROG, new URL('../src/lab/caf.mjs', import.meta.url));
  const lens = { focal: a.focal, fnumber: a.fnumber, nearIsLarger: !a.near_smaller };
  let track;
  try { track = parseTrack(a.track.join(' ')); checkTrack(track, a.fps); optics(lens).position(a.start); } catch (e) { throw e instanceof RangeError ? new UsageError(e.message, usage(PROG, SPEC)) : e; }
  if (await provision(PROG, { make: false })) return 1;       // no download here: a model without its blocks is refused
  let bench;
  try { bench = new CafBench({ rom: loadImage(), createHash }); } catch (e) {
    if (!(e instanceof CafError)) throw e;
    process.stderr.write(`${PROG}: ${e.message}\n`);
    return 1;
  }
  try {
    for (const level of a.level === 'all' ? [-2, -1, 0, 1, 2] : [Number(a.level)]) {
      const { settings, frames } = runTrack(bench, { level, track, start: a.start, fps: a.fps, lens });
      say(`C-AF Sensitivity ${level > 0 ? '+' : ''}${level}: ${settings.need ? `holds up to ${settings.hold_ms} ms` : 'never holds'}`);
      if (a.frames) frames.forEach((f) => say(JSON.stringify(f)));
      else spans(frames).forEach((s) => say(`  ${s.name.padEnd(8)} ${String(Math.round(s.from)).padStart(6)} ms, ${s.frames} frame${s.frames === 1 ? '' : 's'}${s.driven ? `, the lens driven ${s.driven} um` : ''}`));
    }
  } finally { bench.close(); }
  return 0;
}
try { process.exitCode = await main(); } catch (e) { process.exitCode = exitFor(PROG, e); }
