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
import { strictLine } from '../src/lab/strict.mjs';
import { loadImage, loadBlock, loadNand, loadNandBin, loadRomTail, createHash, scpuEnv, strictEnv, patchedFirmware } from '../checks/lib/env.mjs';
import { boardKnows } from '../src/fw/board.mjs';
import { Player } from '../src/lab/player.mjs';
import { PortQueue, F_KILL } from './portqueue.mjs';
import { stackOf } from '../checks/lib/errors.mjs';
import { installChildTrace, tracedPlay } from '../checks/lib/childtrace.mjs';
import { fileNvram } from './nvram.mjs';
import { logSink } from './logfiles.mjs';
import { openKeptCard, secondCard } from './card.mjs';
import { memoryCard, cardSectors } from '../src/lab/sdcard.mjs';
import { withCardFiles } from '../src/lab/cardfs.mjs';
import { debugHost } from './debughost.mjs';
import { createMemSampler } from './memprobe.mjs';
import { labPosts } from './labposts.mjs';
import { CARD_VIEW } from '../web/cardfiles.mjs';
import { keepPhoto } from '../src/lab/scenephoto.mjs';

const { args: a, flags, port, out, argv, patches, nvram: nvramFile, card: cardFile, cardFiles, loaded, secReady, cpuFaults, photos } = workerData;
for (const p of photos ?? []) keepPhoto(p);      // --scene-photo: the pictures a --replay's log names (host/playcli.mjs)
const post = (m, transfer) => parentPort.postMessage(m, transfer);
const wallClock = () => Number(process.hrtime.bigint()) / 1e9;    // monotonic seconds, one clock on every thread
// an input as the main thread posted it: its JSON text plus seq and t_wall
const decode = (m) => ({ ...JSON.parse(m.text), seq: m.seq, t_wall: m.t_wall });
const queue = new PortQueue(port, flags, decode);

// OM_CHILD_TRACE (golden traces of child labs, checks/lib/childtrace.mjs): every lab of an --idle off or --replay session traced in this
// thread, written when the loop ends (argv: the server's own command line, from the main thread)
const trace = tracedPlay(argv) ? installChildTrace({ argv, install: false }) : null;
const cardSize = process.env.OM_EMU_CARD_SIZE ? { sectors: cardSectors(process.env.OM_EMU_CARD_SIZE) } : {};
const note = (text) => post({ type: 'say', text: `play: ${text}` });
// a save of the settings that fails is said, and the session runs on (host/nvram.mjs)
const nvram = nvramFile ? fileNvram(nvramFile, { note }) : null;
const kept = cardFile ? openKeptCard(cardFile, { ...cardSize, note }) : null;
// --patch or --main: the main thread's patches (host/playcli.mjs, verified there), applied to this thread's stock
// blocks; the overlay's summary goes into the status and session.json (env.patch, src/lab/player.mjs), the bytes it
// changed to the lab's patch rules (env.patchRanges, src/lab/patchaudit.mjs)
const fw = patches ? patchedFirmware(patches) : null;
const env = {
  rom: fw?.rom ?? loadImage(), resBlock: fw?.resBlock ?? loadBlock(), nand: a.c3d === 'model' && boardKnows('c3d') ? await loadNandBin({ any: true }) : loadNand(), romTail: loadRomTail(), createHash, ...(trace?.fields ?? {}),
  ...(fw ? { patch: fw.summary, patchRanges: fw.changed, stockRom: loadImage() } : {}),
  loaded,                            // --loaded: S-STALERAM (src/lab/sim.mjs loadedRanges)
  cpuFaults: cpuFaults ?? 'lenient',  // --cpu-faults (src/core/cpufaults.mjs)
  ...(secReady ? { secReady } : {}),  // --sec-ready: the main thread's static pass, and the watch (src/lab/secready.mjs)
  deflate: (b, level) => new Uint8Array(zlib.deflateSync(b, { level })),
  wallClock, queue, flags,
  readReplay: (p) => fs.readFileSync(p, 'utf8'),
  note,                              // a line for the user: where a --replay leaves its log (src/lab/player.mjs run_replay)
  logSink: logSink(out),             // (an earlier run's log in the same --out replaced: host/logfiles.mjs)
  labKills: () => Atomics.load(flags, F_KILL),
  debugHost,                         // the live debug route's trace files and disassembler (src/debug/live.mjs)
  ...labPosts(post),                 // status, frame (transferred), audio, result, stop, log (host/labposts.mjs)
  // the camera keeps its settings and clock between sessions in this file (menu.mjs S-NVRAM): the main thread's choice
  // (host/nvram.mjs nvramChoice: by default the model's file, --nvram / OM_EMU_NVRAM), null for a blank camera
  ...(nvram ? { nvram } : {}),
  // the card in the first slot is kept between runs in this file (src/lab/cardkeep.mjs, host/card.mjs): the main
  // thread's choice, which holds it (cardChoice, holdCard: by default the model's file, --card / OM_EMU_CARD), null
  // for a blank card in memory for the player's life; OM_EMU_CARD_SIZE=GiB: a new card's capacity (8 by default;
  // above 32 an SDXC card, sdcard.mjs)
  // --card-put (host/playcli.mjs, which checked them on a copy): the files put on that card at the first session's
  // open, before the firmware's insertion mounts it
  ...(kept ? { card: cardFiles ? withCardFiles(kept, cardFiles) : kept }
    : process.env.OM_EMU_CARD_SIZE ? { card: memoryCard(cardSize) } : {}),
  // OM_EMU_CARD2=FILE: a card in the second slot from the start, kept in FILE (a body whose second slot the lab
  // models, src/fw/models.mjs card_fs.second_slot; never the first slot's file: host/card.mjs secondCard);
  // OM_EMU_CARD2_SIZE=GiB: its capacity when new, and without OM_EMU_CARD2 a blank card in memory for the player's
  // life. Without either the second slot is empty until a card input puts a card in (src/lab/play.mjs card_input)
  ...secondCard(process.env.OM_EMU_CARD2, process.env.OM_EMU_CARD2_SIZE, cardFile, note),
  // OM_EMU_SCPU=native: the sub-CPU's own firmware in S-SCPUDEV's place, on E143, E146 and E147 (menu.mjs scpu_native)
  ...scpuEnv(),
  ...strictEnv(),                    // OM_STRICT=1 or cache: the strict mode, one log for the player's life (src/lab/strict.mjs)
  cardView: CARD_VIEW,               // the Card panel's reads of the card's files (web/cardfiles.mjs, refs/fat.mjs)
};
if (env.strict) note(`strict mode on (OM_STRICT=${process.env.OM_STRICT}): what it finds is under strict in the status, and said at the end`);
const memSample = createMemSampler(process.env.OM_HOST_MEM, wallClock, { isolate: 'worker' });
let pl = null;
try {
  pl = new Player(a, env);
  if (memSample) {
    memSample(true);
    const tick = pl.tick.bind(pl);
    pl.tick = () => { tick(); memSample(); };
  }
  // what a file did not take is tried once more at the end; what is lost then is said (host/nvram.mjs, host/card.mjs)
  try { pl.run(); } finally {
    if (env.strict) note(strictLine(env.strict.doc()));
    const why = nvram?.flush() ?? null;
    if (why !== null) note(`${why}: what they were changed to since the last save is lost`);
    for (const card of [env.card, env.card2]) {
      const no = card?.flush?.() ?? null;
      if (no !== null) note(`${no}: what the camera wrote since the last save is lost`);
    }
  }
  // card_put: --card-put's files are in the kept card's file, so a restart does not put them again (host/playcli.mjs)
  post({ type: 'done', rc: 0, card_put: !!cardFiles && kept.saved && kept.file === cardFile });
} catch (e) {
  // a failure nothing catches (a bug, an Unported path, a malformed --replay file) ends the loop; the host prints it
  // and exits 1
  post({ type: 'crash', stack: stackOf(e) });
} finally {
  memSample?.(true);
  trace?.finish();
}
