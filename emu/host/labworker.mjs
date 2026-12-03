// The node host's lab thread: the play loop, Player.run, synchronous in a
// worker_threads Worker, its input queue a PortQueue (blocking q.get), stop and signalled in shared memory. Everything
// the Player publishes is serialized here as JSON text and posted to the
// main thread on one port in the Player's order: status, frame (the composite's bytes, transferred), audio (the
// sound's events, their samples copied), result, log, logfix, logtrim, stop, then done or crash. The session log files
// are written here (session.jsonl appended per flush, session.json at the end). Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { workerData, parentPort } from 'node:worker_threads';
import { loadImage, loadBlock, loadNand, createHash, scpuEnv, patchedFirmware } from '../checks/lib/env.mjs';
import { Player } from '../src/lab/player.mjs';
import { PortQueue, F_KILL } from './portqueue.mjs';
import { stackOf } from '../checks/lib/errors.mjs';
import { installChildTrace, tracedPlay } from '../checks/lib/childtrace.mjs';
import { fileNvram } from './nvram.mjs';
import { fileCard, secondCard } from './card.mjs';
import { memoryCard, cardSectors } from '../src/lab/sdcard.mjs';
import { withCardFiles } from '../src/lab/cardfs.mjs';
import { debugHost } from './debughost.mjs';
import { createMemSampler } from './memprobe.mjs';
import { CARD_VIEW } from '../web/cardfiles.mjs';

const { args: a, flags, port, out, argv, patches, nvram: nvramFile, cardFiles, loaded, secReady, cpuFaults } = workerData;
const post = (m, transfer) => parentPort.postMessage(m, transfer);
const wallClock = () => Number(process.hrtime.bigint()) / 1e9;    // monotonic seconds, one clock on every thread
// an input as the main thread posted it: its JSON text plus seq and t_wall
const decode = (m) => ({ ...JSON.parse(m.text), seq: m.seq, t_wall: m.t_wall });
const queue = new PortQueue(port, flags, decode);

function sink(name, text) {
  try {
    if (name === 'session.jsonl') fs.appendFileSync(path.join(out, name), text);
    else fs.writeFileSync(path.join(out, name), text);
  } catch { /* a failed write is dropped, as flush_log / write_log */ }
}
// OM_CHILD_TRACE (golden traces of child labs, checks/lib/childtrace.mjs): every lab of an --idle off or --replay session traced in this
// thread, written when the loop ends (argv: the server's own command line, from the main thread)
const trace = tracedPlay(argv) ? installChildTrace({ argv, install: false }) : null;
const cardSize = process.env.OM_EMU_CARD_SIZE ? { sectors: cardSectors(process.env.OM_EMU_CARD_SIZE) } : {};
// --patch or --main: the main thread's patches (host/playcli.mjs, verified there), applied to this thread's stock
// blocks; the overlay's summary goes into the status and session.json (env.patch, src/lab/player.mjs), the bytes it
// changed to the lab's patch rules (env.patchRanges, src/lab/patchaudit.mjs)
const fw = patches ? patchedFirmware(patches) : null;
const env = {
  rom: fw?.rom ?? loadImage(), resBlock: fw?.resBlock ?? loadBlock(), nand: loadNand(), createHash, ...(trace?.fields ?? {}),
  ...(fw ? { patch: fw.summary, patchRanges: fw.changed, stockRom: loadImage() } : {}),
  loaded,                            // --loaded: S-STALERAM (src/lab/sim.mjs loadedRanges)
  cpuFaults: cpuFaults ?? 'lenient',  // --cpu-faults (src/core/cpufaults.mjs)
  ...(secReady ? { secReady } : {}),  // --sec-ready: the main thread's static pass, and the watch (src/lab/secready.mjs)
  deflate: (b, level) => new Uint8Array(zlib.deflateSync(b, { level })),
  wallClock, queue, flags,
  readReplay: (p) => fs.readFileSync(p, 'utf8'),
  logSink: sink,
  labKills: () => Atomics.load(flags, F_KILL),
  debugHost,                         // the live debug route's trace files and disassembler (src/debug/live.mjs)
  onStatus: (doc) => post({ type: 'status', seq: doc.seq, text: JSON.stringify(doc) }),
  onFrame: (w, h, raw, meta) => { const b = raw.slice(); post({ type: 'frame', ...meta, w, h, raw: b }, [b.buffer]); },
  onAudio: (events) => post({ type: 'audio', events }),     // structured clone: the samples are copied
  onResult: (seq, res) => post({ type: 'result', seq, text: JSON.stringify(res) }),
  onStop: () => post({ type: 'stop' }),
  onLogEntry: (e) => post({ type: 'log', idx: e.idx, text: JSON.stringify(e) }),
  onLogUpdate: (e) => post({ type: 'logfix', idx: e.idx, text: JSON.stringify(e) }),
  onLogTrim: (n) => post({ type: 'logtrim', n }),
  // the camera keeps its settings and clock between sessions in this file (menu.mjs S-NVRAM): the main thread's choice
  // (host/nvram.mjs nvramChoice: by default the model's file, --nvram / OM_EMU_NVRAM), null for a blank camera
  ...(nvramFile ? { nvram: fileNvram(nvramFile) } : {}),
  // OM_EMU_CARD=FILE: the card in the first slot is kept between sessions in FILE (storage.mjs, host/card.mjs);
  // OM_EMU_CARD_SIZE=GiB: a new card's capacity (8 by default; above 32 an SDXC card, sdcard.mjs), kept in memory
  // for the player's life without OM_EMU_CARD
  // --card-put (host/playcli.mjs, which checked them on a copy): the files put on that card at the first session's
  // open, before the firmware's insertion mounts it
  ...(process.env.OM_EMU_CARD ? { card: cardFiles ? withCardFiles(fileCard(process.env.OM_EMU_CARD, cardSize), cardFiles) : fileCard(process.env.OM_EMU_CARD, cardSize) }
    : process.env.OM_EMU_CARD_SIZE ? { card: memoryCard(cardSize) } : {}),
  // OM_EMU_CARD2=FILE: a card in the second slot from the start, kept in FILE (a body whose second slot the lab
  // models, src/fw/models.mjs card_fs.second_slot; never the first slot's file: host/card.mjs secondCard);
  // OM_EMU_CARD2_SIZE=GiB: its capacity when new, and without OM_EMU_CARD2 a blank card in memory for the player's
  // life. Without either the second slot is empty until a card input puts a card in (src/lab/play.mjs card_input)
  ...secondCard(process.env.OM_EMU_CARD2, process.env.OM_EMU_CARD2_SIZE, process.env.OM_EMU_CARD),
  // OM_EMU_SCPU=native: the sub-CPU's own firmware in S-SCPUDEV's place, on E143 and E146 (menu.mjs scpu_native)
  ...scpuEnv(),
  cardView: CARD_VIEW,               // the Card panel's reads of the card's files (web/cardfiles.mjs, refs/fat.mjs)
};
const memSample = createMemSampler(process.env.OM_HOST_MEM, wallClock, { isolate: 'worker' });
let pl = null;
try {
  pl = new Player(a, env);
  if (memSample) {
    memSample(true);
    const tick = pl.tick.bind(pl);
    pl.tick = () => { tick(); memSample(); };
  }
  pl.run();
  post({ type: 'done', rc: 0 });
} catch (e) {
  // a failure nothing catches (a bug, an Unported path, a malformed --replay file) ends the loop; the host prints it
  // and exits 1
  post({ type: 'crash', stack: stackOf(e) });
} finally {
  memSample?.(true);
  trace?.finish();
}
