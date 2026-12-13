// test_latency.mjs's lab thread for the node host's HTTP gate: the real Player, its input queue the real PortQueue
// (host/portqueue.mjs: q.get(0.02) blocking in Atomics.wait, woken by the main thread's postInput), stop in the shared
// flags, and the status, result and stop messages posted as host/labworker.mjs posts them, on the same hrtime clock.
// Only the PlaySession is a stand-in (no firmware): idle_slice moves its lab clock, a dial records itself. workerData:
// {args, flags, port, labDelayMs}; labDelayMs > 0 is the negative control's injected delay, a busy wait inside each
// dial (the lab thread is synchronous, as a slow firmware step is). Node-only.
import { workerData, parentPort } from 'node:worker_threads';
import { Player } from '../src/lab/player.mjs';
import { PortQueue } from '../host/portqueue.mjs';
import { createHash } from '../src/util/sha256.mjs';

const { args, flags, port, labDelayMs = 0 } = workerData;
const post = (m) => parentPort.postMessage(m);
const wallClock = () => Number(process.hrtime.bigint()) / 1e9;    // host/labworker.mjs's clock
const decode = (m) => ({ ...JSON.parse(m.text), seq: m.seq, t_wall: m.t_wall });
const busy = (ms) => { const end = performance.now() + ms; while (performance.now() < end) { /* the injected delay */ } };

function fakeSession() {
  let lab_ns = 0;
  return {
    device: 'tft', scene: null, audio: null, camapp: null, a15_frames: 0,
    lab: { lab_time: () => lab_ns, set_lab_time: (ns) => { lab_ns = ns; }, events: [], exec_history: [], steps: [], harvest() {} },
    idle_slice(to_ns) { lab_ns = to_ns; },
    pending_touch() { return false; },
    gate_open() { return true; },
    dial_input(id, n) {
      if (labDelayMs > 0) busy(labDelayMs);
      return { kind: 'dial', token: `DIAL:${id}:${n}`, state: {} };
    },
    trim() {},
    status() { return { lab_ns }; },
    close() {},
  };
}

const env = {
  wallClock, createHash, flags,
  queue: new PortQueue(port, flags, decode),
  card: { open: () => null, save() {}, out: false },
  onStatus: (doc) => post({ type: 'status', seq: doc.seq, text: JSON.stringify(doc) }),
  onResult: (seq, res) => post({ type: 'result', seq, text: JSON.stringify(res) }),
  onStop: () => post({ type: 'stop' }),
};
try {
  const pl = new Player(args, env);
  pl.session = fakeSession();
  pl.phase = 'running';
  pl.anchor();
  pl.publish_status();
  while (!pl.stopping()) pl.tick();
  post({ type: 'done', rc: 0 });
} catch (e) {
  post({ type: 'crash', stack: String(e?.stack ?? e) });
}
