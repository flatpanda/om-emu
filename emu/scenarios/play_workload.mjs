// check_perf's play workload on the JS Player, with no calls file: the one definition bin/playperf.mjs (and through it
// check_perf P10b) and web/runner.mjs (in node and in the browser Worker) run. Worker-safe (no node APIs): the sha256
// comes from env.createHash. Idle phases run 50 ms slices of lab time with frames published as the play loop publishes
// them, key phases press and release; the Player runs as --no-browser --idle off --a15 auto (the play loop's default:
// the camera application leaves the TFT channel's CTRL3 at 0x41, which the composite refuses unless A15 applies).
import { Player } from '../src/lab/player.mjs';
import { PLAYER_PARSER, workloadText } from './session_replay.mjs';
import { show } from '../src/util/show.mjs';

export const PLAY_SCRIPT = [['shoot 3 s lab', 'idle', 3000], ['MENU open', 'key', 'menu'], ['menu 2 s lab', 'idle', 2000],
  ['MENU close', 'key', 'menu'], ['OK -> SCP', 'key', 'ok'], ['SCP 2 s lab', 'idle', 2000], ['MENU close', 'key', 'menu']];

// env: the Player's (rom, resBlock, nand?, createHash, slice?, ...); script: [name, 'idle', lab ms] and [name, 'key',
// key id] phases. opts: onPublish(player) after every published frame (check_perf P10b's frame check), detail: add the
// hook log, the stand-in counters and the idle, elapse and settle logs (the keys check_perf P10b compares).
// Returns {phases: [{name, wall (s), lab_ns, stops (continues + steps), insns}], frames (the published frames' sha16s),
// startup (s), hashed (workloadText), digest (its sha256, the first 16 hex digits), lab_ns, hook_log, detail's keys}.
export function playWorkload(env, script = PLAY_SCRIPT, { onPublish = null, detail = false } = {}) {
  const wall = () => performance.now() / 1000;
  // the Player's defaults with --no-browser --idle off --a15 auto, and no wait on an error
  const a = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'auto', out: '<out>', no_wait_on_error: true };
  const pl = new Player(a, { ...env, wallClock: wall });
  const res = { phases: [], frames: [] };
  const t0 = performance.now();
  pl.open_session();
  res.startup = Math.round(performance.now() - t0) / 1000;
  const s = pl.session, st = () => s.lab.sim.m.stats;
  const published = () => { res.frames.push(pl.frame ? pl.frame[3] : null); if (onPublish) onPublish(pl); };
  let seq = 0;
  try {
    for (const [name, kind, arg] of script) {
      const w0 = performance.now(), l0 = s.lab.lab_time(), c0 = st().conts + st().steps, i0 = st().insns;
      if (kind === 'idle') {
        for (let k = 0; k < Math.floor(arg / 50); k++) {
          const m = pl.marks();
          s.idle_slice(s.lab.lab_time() + 50000000);
          pl.after_lab_time(m);
          published();
        }
      } else {
        for (const action of ['down', 'up']) {
          seq += 1;
          pl.apply({ type: 'key', id: arg, action, seq, t_wall: wall() });
          if (pl.error) throw new Error(`play workload: ${JSON.stringify(pl.error).slice(0, 2000)}`);
          published();
        }
      }
      res.phases.push({ name, wall: Math.round(performance.now() - w0) / 1000, lab_ns: s.lab.lab_time() - l0, stops: st().conts + st().steps - c0, insns: st().insns - i0 });
    }
    const lab = s.lab;
    res.hashed = workloadText(res.frames, lab);
    res.digest = env.createHash('sha256').update(res.hashed).digest('hex').slice(0, 16);
    res.lab_ns = lab.lab_time();
    res.hook_log = lab.log.length;
    if (detail) {
      res.log = lab.log.map(String);
      res.stub_hits = [...lab.stub_hits.entries()].map(([k, v]) => [String(k), v]).sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0));
      res.elapse_log = show(lab.lt.elapse_log);
      res.settle_log = show(lab.lt.settle_log);
      res.idle_events = [...lab.lt.idle_events];
    }
  } finally {
    pl.close_session();
  }
  return res;
}
