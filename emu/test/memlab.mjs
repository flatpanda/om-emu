// test_memprobe.mjs's lab thread for the external-memory bound: the real Player, its input queue the real PortQueue,
// its messages to the main thread the real host/labposts.mjs (labworker.mjs's), its samples the real createMemSampler
// on this isolate (isolate 'worker'). Only the PlaySession and the card are stand-ins (no firmware): each dial draws a
// new composite of w x h 32-bit words (a step, so the Player publishes the frame) and emits one sound event of
// audioFrames samples; a dial with id 'sample' takes a forced sample instead; a cardfiles read answers a new file of
// cardBytes bytes. workerData: {args, flags, port, memFile, leak, w, h, audioFrames, cardBytes}; leak 'worker' is the
// external-memory control's injected leak (the session keeps every composite), 'heap' the heap control's (the session
// keeps HEAP_LEAK_N small objects per dial, as an untrimmed list of records keeps its entries). Node-only.
import { workerData, parentPort } from 'node:worker_threads';
import { Player } from '../src/lab/player.mjs';
import { PortQueue } from '../host/portqueue.mjs';
import { labPosts } from '../host/labposts.mjs';
import { createMemSampler } from '../host/memprobe.mjs';
import { createHash } from '../src/util/sha256.mjs';
import { bytesBase64 } from '../src/util/bytes.mjs';

const { args, flags, port, memFile, leak = null, w: W, h: H, audioFrames: AUDIO_FRAMES, cardBytes: CARD_BYTES } = workerData;
const post = (m, transfer) => parentPort.postMessage(m, transfer);
const wallClock = () => Number(process.hrtime.bigint()) / 1e9;
const decode = (m) => ({ ...JSON.parse(m.text), seq: m.seq, t_wall: m.t_wall });
const sample = createMemSampler(memFile, wallClock, { isolate: 'worker' });
export const HEAP_LEAK_N = 2048;                     // leak 'heap': the objects kept per dial (about 64 KiB of heap)

function fakeSession() {
  let lab_ns = 0, n = 0, pending = null;
  const kept = [];                                   // leak 'worker': every composite
  const lab = { lab_time: () => lab_ns, set_lab_time: (ns) => { lab_ns = ns; }, events: [], exec_history: [], steps: [], harvest() {} };
  return {
    device: 'tft', scene: null, camapp: null, a15_frames: 0, lab,
    audio: { take() { const e = pending; pending = null; return e; } },
    idle_slice(to_ns) { lab_ns = to_ns; },
    pending_touch() { return false; },
    gate_open() { return true; },
    dial_input(id) {
      if (id === 'sample') { sample(true); return { kind: 'dial', token: 'DIAL:sample', state: {} }; }
      n += 1;
      lab_ns += 20e6;
      lab.steps.push(n);                             // a step: the Player publishes a frame
      pending = [{ t_lab_ns: lab_ns, rate: 48000, channels: 1, frames: AUDIO_FRAMES, source: 'test', samples: new Int16Array(AUDIO_FRAMES).fill(n & 0x7fff) }];
      return { kind: 'dial', token: `DIAL:${id}:${n}`, state: {} };
    },
    frame() {
      const px = new Uint8Array(W * H * 4).fill(n & 0xff);
      px[0] = n >> 8;                                // a new composite each dial: a new sha, a new PNG
      if (leak === 'worker') kept.push(px.slice());   // (px itself goes to the main thread)
      if (leak === 'heap') kept.push(Array.from({ length: HEAP_LEAK_N }, (_, i) => ({ i, n })));   // JS objects: heap, not external
      return [W, H, px];
    },
    trim(keep) { if (lab.steps.length > keep) lab.steps.splice(0, lab.steps.length - keep); },
    status() { return { lab_ns }; },
    close() {},
  };
}

// the card's file reads (src/lab/player.mjs card_files): a stand-in view over no card bytes, each read a new file
const cardView = {
  list: () => ({ volume: null, files: [], truncated: false }),
  read: (read, path) => ({ name: path, size: CARD_BYTES, base64: bytesBase64(new Uint8Array(CARD_BYTES).fill(path.length)) }),
};

const env = {
  wallClock, createHash, flags,
  queue: new PortQueue(port, flags, decode),
  card: { open: () => ({ present: true, kind: 'SDHC', sectors: 0, read: () => new Uint8Array(0) }), save() {}, out: false },
  cardView,
  ...labPosts(post),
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
