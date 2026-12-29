// Hosts web/worker.mjs in a node worker thread for test_web.mjs (host/'s server hosts it the same way): the Worker
// globals it uses (onmessage, postMessage), and a boot message's binPath read into a File, as the page's file input
// hands it over. With OM_TEST_FAKE_OPFS in its env (JSON: the files to seed, {'dir/file': text}; null: an OPFS that does
// not open) the thread has an OPFS in memory (test/fakeopfs.mjs; OM_TEST_HELD_LOCKS, a JSON list: the Web Locks another
// tab holds), which a {type: 'fake-opfs-dump'} message answers with {type: 'fake-opfs', files}.
// {type: 'shim-delay', recv_ms, post_ms} (test_latency.mjs's negative controls) delays every later message on its way
// in (before the Worker's onmessage) or out (before the parent sees it) by that many ms, in order; 0 turns it off.
import { parentPort } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { FakeDir, FakeLocks, installFakeOpfs, syncBlob } from './fakeopfs.mjs';

const seed = process.env.OM_TEST_FAKE_OPFS ? JSON.parse(process.env.OM_TEST_FAKE_OPFS) : undefined;
const fake = seed ? new FakeDir().seed(seed) : null;
if (seed !== undefined) {
  const locks = new FakeLocks();
  for (const name of JSON.parse(process.env.OM_TEST_HELD_LOCKS ?? '[]')) locks.request(name, {}, () => new Promise(() => {}));
  installFakeOpfs(fake, locks);
}
globalThis.onmessage = null;
let recvMs = 0, postMs = 0;
globalThis.postMessage = (m, t) => { if (postMs > 0) setTimeout(() => parentPort.postMessage(m, t), postMs); else parentPort.postMessage(m, t); };
await import('../web/worker.mjs');
parentPort.on('message', (m) => {
  if (m.type === 'shim-delay') { recvMs = m.recv_ms ?? 0; postMs = m.post_ms ?? 0; return; }
  if (m.type === 'fake-opfs-dump') { parentPort.postMessage({ type: 'fake-opfs', files: fake ? fake.dump() : null }); return; }
  if (m.type === 'boot' && m.binPath) {
    const b = fs.readFileSync(m.binPath);
    m = { ...m, file: syncBlob(new File([b], path.basename(m.binPath)), new Uint8Array(b.buffer, b.byteOffset, b.length)) };
    delete m.binPath;
  }
  if (recvMs > 0) setTimeout(() => globalThis.onmessage({ data: m }), recvMs);
  else globalThis.onmessage({ data: m });
});
