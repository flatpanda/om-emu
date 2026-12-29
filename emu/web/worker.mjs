// The browser player's Worker (a module Worker): the same session code as node, the Player paced against the host
// clock, and the play API over postMessage. The protocol (shared with the node host's server, which hosts this code in a
// worker thread):
//   page -> worker  {type: 'boot', file?, args?}            the .BIN as a File (never uploaded), or the OPFS cache;
//                                                            args: the page's options (playerArgs), and the env
//                                                            options lens: 'stand-in' (S-LENS) or 'native' (else the
//                                                            body's default, src/fw/model.mjs LENS_DEFAULT),
//                                                            nvram: true (S-NVRAM in OPFS; the page sends it
//                                                            unless its query has nvram=0), card: true (the card kept
//                                                            in OPFS, src/lab/cardkeep.mjs; sent unless the query has
//                                                            card=0, a blank card in memory for the Worker's life) and
//                                                            card_size: GiB (a new card's capacity, and the kept
//                                                            one's, else refused; above 32 an SDXC card), and patch: {name, text} (a
//                                                            patch file, src/fw/patch.mjs, applied to the stock blocks
//                                                            after their check and the cache; a refusal fails the boot,
//                                                            as {name, error} does: the page could not read the file),
//                                                            and card_file: a saved card's File to start with, checked
//                                                            as a kept card is and then the kept one (progress
//                                                            card-file); where a card is kept already the boot fails
//                                                            with card_kept (its directory) unless card_replace: true
//                                                            and dml: auto, net or scene, what subject detection finds
//                                                            (src/lab/mdetnet.mjs). Absent: auto where the body has the
//                                                            networks' learning data and this browser or the .BIN given
//                                                            holds it (web/learning.mjs), else scene
//                   {type: 'keep-learning', file}            keep a .BIN's learning data while a session runs, for the
//                                                            next one (progress learning-kept, error: why not, or null)
//                   {type: 'clear-nvram'}                    forget S-NVRAM's kept documents, the stock build's and
//                                                            every patched build's (progress nvram-cleared, dirs: the
//                                                            OPFS directories removed)
//                   {type: 'clear-card'}                     forget the kept cards the same way (card-cleared, dirs)
//                   {type: 'kept-cards', dir?}               the kept cards' saved bytes, all or the one of dir, for
//                                                            the user to save before they go (type kept-cards)
//                   {type: 'req', id, method, path, body, t_page}   an API request (src/lab/playapi.mjs); t_page: the
//                                                            page's send time in seconds (timeOrigin + now), the t_wall
//                                                            of an input it submits
//                   {type: 'frame-ack', seq, rgba?}          the page drew frame seq: the next one may be sent, in the
//                                                            same buffer where the page gives it back
//                   {type: 'away', hidden}                   the page is hidden, or shown again (web/away.mjs)
//                   {type: 'clear-cache'}, {type: 'quit'}   quit: the loop stops after its tick, as a signal stops
//                                                            bin/play.mjs (/api/quit is a queued control instead: 3d)
//                   {type: 'gate', job, file?}               bin/webgate.mjs only: run web/runner.mjs (no Player)
//   worker -> page  {type: 'progress', stage, ...}, {type: 'error', message, stack}  (stage nvram-error: a kept
//                                                            settings write failed, or this browser keeps none, the
//                                                            session runs on; stage nvram-note: a store of the kept
//                                                            settings had no good image; stage card-error: the same of the kept
//                                                            card; stage card-kept: a save of it done; stage cache: manifest, and opfs, why
//                                                            this browser has no OPFS it can use or null; stage firmware:
//                                                            cache_error, why the blocks were not cached, or null;
//                                                            stage cache too: learning, whether the networks' learning
//                                                            data is kept, null on a body without it, and learning_ask,
//                                                            what to tell who wants it; stage learning: an item of it is
//                                                            being kept, i of n; stage learning-error: why it was not;
//                                                            stage subject-run, on: the subject network is about to run,
//                                                            which takes a second or two in which nothing else is
//                                                            answered, or has run)
//                   {type: 'status', doc}                    every published status (status_doc)
//                   {type: 'frame', seq, device, lab_ns, sha16, w, h, rgba}   the newest frame, its RGBA
//                                                            buffer transferred; one in flight until acknowledged
//                   {type: 'audio', events}                  the sound the Player published after a tick
//                                                            (src/lab/audio.mjs: seq, t_lab_ns, rate, channels,
//                                                            frames, source, samples), the samples copied
//                   {type: 'log', entries}                   the session-log entries as the Player flushes them
//                   {type: 'progress', stage: 'setting-names', count, source, names, unplaced, unchecked, error}   the firmware's setting
//                                                            names (web/setnames.mjs: block 2 of the dropped .BIN),
//                                                            names[id], or names null and error why not (no table in
//                                                            the body's block 2, a boot from the cache); the live
//                                                            debug route's setting op takes them (env.debugHost)
//                   {type: 'res', id, status, headers, body}  the answer to a req
//                   {type: 'boot-failed', message}           the boot ended before the Player started (the wrong
//                                                            file, an empty or damaged cache): boot may be sent again.
//                                                            card_kept: a card is kept where card_file would go
//                   {type: 'kept-cards', cards}              the answer: [{dir, bytes} or {dir, error}]
//                   {type: 'stopped'}                        the loop ended (the session closed, the log written)
// Inputs that arrive during a tick wait in the event loop, as they wait in the node host's queue; every outbound event
// is posted from inside the tick, and a busy Worker's postMessage is delivered at once, so the page sees status and
// frames while a long input runs (the page answers the status, frame and audio long polls from what was pushed).
import { labFirmware, labNand, labLearning } from '../src/fw/labfw.mjs';
import { extractSource, decodeExtract } from '../src/fw/nand.mjs';
import { expandImage, expandBlobs, overlayImage } from '../src/fw/expand.mjs';
import { MODEL, MODEL_INFO, IMAGE_BASE, A } from '../src/fw/model.mjs';
import { createHash } from '../src/util/sha256.mjs';
import { PatchRefused, readPatchText, applyPatches, patchLayout } from '../src/fw/patch.mjs';
import { Player, lensShown } from '../src/lab/player.mjs';
import { Tables } from '../src/lab/play.mjs';
import { PlayApi } from '../src/lab/playapi.mjs';
import { playerArgs } from './args.mjs';
import { Driver } from './driver.mjs';
import { rgbaOf } from './frame.mjs';
import * as OPFS from './opfs.mjs';
import { learningSource, keepLearning, LEARNING_ASK } from './learning.mjs';
import { runScenario, playWorkload } from './runner.mjs';
import { blobs } from '../src/lab/resources.mjs';
import { CARD_VIEW, jpegRgba, keptCardChecked } from './cardfiles.mjs';
import { browserNvram } from './nvram.mjs';
import { nvramUnsupported } from '../src/lab/menu.mjs';
import { LANG_SETTING } from '../src/lab/text.mjs';
import { SdCard, memoryCard, cardSectors, cardGiB, cardReader, cardFrozen, partSpans } from '../src/lab/sdcard.mjs';
import { giveBack } from '../src/util/bytes.mjs';
import { keptCard } from '../src/lab/cardkeep.mjs';
import { createAway } from './away.mjs';
import { STORAGE } from '../src/lab/storage.mjs';
import { LENSES } from '../src/lab/lenses.mjs';
import { LENS_MOUNT } from '../src/lab/camapp.mjs';
import { batteryOf } from '../src/lab/battery.mjs';
import { binSettingNames } from './setnames.mjs';
import { ValueError } from '../src/lab/errors.mjs';
import { SettingNameError, DESCRIPTORS_E143, DEFAULTS_E143 } from '../src/fw/setnames.mjs';

const wallClock = () => (performance.timeOrigin + performance.now()) / 1000;
const post = (m, transfer = []) => postMessage(m, transfer);
let player = null, api = null, driver = null, away = null, frameOut = null, framePending = false, booting = false;

const LARGE_READ = 2 ** 20;                          // H: the bytes of a read of the .BIN whose memory is worth giving back at once

// The two blocks and the NAND extract: from the File (walk, descramble, verify every checksum, check the main code
// block is the model's, cut the resource block to its prefix, check it; the extract of the NAND blocks the play
// bring-up's resource tables are read from, src/fw/labfw.mjs labNand, checked against the model's digest; cache all
// three) or from the OPFS cache (verified against its manifest, which must name the model's digests). T: timings in ms.
// A browser that cannot keep the cache (web/opfs.mjs: no OPFS, or one that refuses) runs from the File alone: manifest
// null and cache_error its reason, which the page shows. names: the setting names from the File's block 2
// (web/setnames.mjs), or null and namesError why not (no table in this body's block 2; a boot from the cache, which
// keeps no block 2).
async function firmware(file, { cache = true } = {}) {
  const T = {};
  let t = performance.now();
  const lap = (k) => { const n = performance.now(); T[k] = Math.round(n - t); t = n; };
  if (file) {
    const plain = async (off, len) => new Uint8Array(await file.slice(off, off + len).arrayBuffer());     // (labNand's: it holds several answers)
    // a large answer (a whole block as stored, a chunk of block 2) is used before the next one is asked for, and given
    // back then: the .BIN's blocks are never held beside each other
    let last = null;
    const read = async (off, len) => {
      giveBack(last);
      const b = await plain(off, len);
      last = len > LARGE_READ ? b : null;
      return b;
    };
    post({ type: 'progress', stage: 'unpack', name: file.name, size: file.size });
    const fw = await labFirmware(read, file.size, createHash, { onBlock: (flags, ms) => post({ type: 'progress', stage: 'block', flags, ms: Math.round(ms) }) });
    lap('unpack');
    const nand = await labNand(plain, fw.blocks, createHash, fw.res_load, fw.rom);
    lap('nand');
    let names = null, namesError = null;
    // (the main code block as the .BIN holds it: the value names' index, and the check of the older bodies' ids)
    const main = { image: fw.rom, base: IMAGE_BASE, descriptors: A(DESCRIPTORS_E143), defaults: A(DEFAULTS_E143), language: LANG_SETTING };
    try { names = await binSettingNames(read, fw.blocks, { model: MODEL, source: file.name, main }); } catch (e) {
      if (!(e instanceof SettingNameError)) throw e;
      namesError = e.message;
    }
    giveBack(last);
    lap('names');
    let manifest = null, cacheError = null;
    if (cache) {
      try {
        manifest = await OPFS.store(fw.rom, fw.res, { bin: { name: file.name, size: file.size, lastModified: file.lastModified }, res_full: fw.res_full }, createHash,
          { rom: fw.rom_sha256, res: fw.res_sha256, nand: nand?.sha256 }, nand?.bytes ?? null, fw.rom_tail);
      } catch (e) { cacheError = `${e?.name && e.name !== 'Error' ? e.name + ': ' : ''}${e?.message ?? e}`; }
      lap('opfs_write');
    }
    return { rom: fw.rom, romTail: fw.rom_tail, res: fw.res, nand: nand?.bytes ?? null, blocks: fw.blocks, from: 'file', manifest, cacheError, names, namesError, T };
  }
  const c = await OPFS.load(createHash);
  lap('opfs_read');
  if (!c) throw new Error(await OPFS.outdated() ?? `no firmware: choose the camera's .BIN file (${MODEL_INFO.bin}); it is read here and never uploaded`);
  return { rom: c.rom, romTail: c.romTail, res: c.res, nand: c.nand, from: 'cache', manifest: c.manifest, T, names: null,
    namesError: `the firmware came from the cache in this browser, which keeps no block 2: choose ${MODEL_INFO.bin} to have the setting names (they are read from its block 2)` };
}

// What subject detection finds in this session, and where it reads the networks' weights: {dml, source (learningSource's,
// null with scene)}. asked: the page's dml, null for this Worker's choice. nand: the NAND's view; rom: the stock main
// block. The items of a .BIN given here are kept for the next visit first, unless scene was asked for; where they cannot
// be, the session reads them from the .BIN
let items = null;                                    // this body's, once a boot has read where they are (keep-learning)
async function subjects(asked, fw, nand, file, cache) {
  items = nand && labLearning(nand, fw.rom);
  if (!items) {
    if (asked === 'auto' || asked === 'net') throw new ValueError(`dml=${asked}: ${MODEL} (${MODEL_INFO.name}) has no subject network the lab runs (E143, E146 and E147 have)`);
    return { dml: 'scene', source: null };
  }
  if (asked === 'scene') return { dml: 'scene', source: null };
  if (file && cache && !await OPFS.refused()) {       // (a browser that keeps nothing has the .BIN at every visit)
    const t = performance.now();
    try { await keepLearning(items, file, fw.blocks, (i, n) => post({ type: 'progress', stage: 'learning', i, n })); } catch (e) {
      post({ type: 'progress', stage: 'learning-error', message: String(e?.message ?? e) });
    }
    fw.T.learning = Math.round(performance.now() - t);
  }
  // (kept ones that cannot be read stop only who asks for them: the camera starts without)
  const files = await OPFS.learning().catch((e) => { if (asked && !file) throw e; return null; });
  const source = learningSource(items, { files, file, blocks: fw.blocks });
  if (!source && asked) throw new Error(LEARNING_ASK);
  return { dml: source ? asked ?? 'auto' : 'scene', source };
}

// a frame's RGBA goes to the page and comes back with its acknowledgement, to hold the next one
let spare = null;
function sendFrame() {
  const f = frameOut;
  if (!f || framePending) return;
  frameOut = null;
  framePending = true;
  const t0 = performance.now();
  const rgba = rgbaOf(f.w, f.h, f.raw, spare?.length === 4 * f.w * f.h ? spare : undefined);
  spare = null;
  const conv_ms = performance.now() - t0;
  post({ type: 'frame', ...f.meta, w: f.w, h: f.h, rgba, conv_ms, t_post: wallClock() }, [rgba.buffer]);
}

// A saved card's file (the Card panel's Save the card, bin/card.mjs) as the card to start with: read whole, and refused,
// before anything is kept, as a kept card would be: its card. H: 1 GiB, a file whose sectors a tab can still hold
const CARD_FILE_MAX = 2 ** 30;
async function cardFile(file, sectors) {
  if (file.size > CARD_FILE_MAX) throw new Error(`the card file ${file.name} is ${file.size} bytes, past the ${CARD_FILE_MAX} this page takes`);
  const r = cardReader(file.size);
  let card;
  try {
    for (const [at, n] of partSpans(file.size)) { const b = new Uint8Array(await file.slice(at, at + n).arrayBuffer()); r.take(b); giveBack(b); }
    card = r.card();
  } catch (e) { throw new Error(`the card file ${file.name} is damaged: ${e.message}`); }
  return keptCardChecked(card, file.name, sectors, 'the card file');
}
// the kept card as the browser's store reads it, a part at a time (web/opfs.mjs loadCard)
const keptReader = (dir) => (length) => {
  const r = cardReader(length), why = (e) => new Error(`the kept card OPFS ${dir} is damaged: ${e.message}`);
  return { take(b) { try { r.take(b); } catch (e) { throw why(e); } }, done() { try { return { card: r.card() }; } catch (e) { throw why(e); } } };
};
async function keptCards(only) {
  const cards = [];
  for (const dir of (await OPFS.cardDirs()).filter((d) => !only || d === only)) {
    try { const c = await OPFS.loadCard(dir); if (c) cards.push({ dir, bytes: c.bytes }); } catch (e) { cards.push({ dir, error: e.message }); }
  }
  post({ type: 'kept-cards', cards }, cards.flatMap((c) => (c.bytes ? [c.bytes.buffer] : [])));
}

async function boot(msg) {
  if (booting || player) throw new Error(`boot: the Player is already ${player ? 'running (a restart is a new Worker)' : 'starting'}`);
  booting = true;
  let a, nvram = null, card = null, held = null, nvHeld = null;     // held, nvHeld: the kept card's and settings' locks, while this Worker's player may write them
  try {
    const fw = await firmware(msg.file ?? null, { cache: msg.cache !== false });
    const nand = fw.nand ? extractSource(decodeExtract(fw.nand)) : null, found = await subjects(msg.args?.dml ?? null, fw, nand, msg.file ?? null, msg.cache !== false);
    post({ type: 'progress', stage: 'firmware', from: fw.from, rom: fw.rom.length, res: fw.res.length, nand: fw.nand?.length ?? 0, manifest: fw.manifest, cache_error: fw.cacheError ?? null, T: fw.T });
    const names = fw.names;
    post({ type: 'progress', stage: 'setting-names', count: names?.count ?? 0, source: names?.source ?? null, names: names?.names ?? null, unplaced: names?.unplaced ?? null, unchecked: names?.unchecked ?? null, error: fw.namesError });
    // a patch overlay (the page's Patch start option): on the verified stock blocks, after the cache took them
    let patch = null, patchRanges = null;
    if (msg.args?.patch) {
      const p = msg.args.patch;      // a file the page could not read is refused, as checks/lib/env.mjs readPatchFiles does
      if (typeof p.text !== 'string') throw new PatchRefused(`${p.name}: cannot read it (${p.error ?? 'no text'})`);
      const r = applyPatches({ main: fw.rom, resource: fw.res }, readPatchText(p.text, p.name), { layout: patchLayout(MODEL_INFO), createHash, expand: expandBlobs });
      ({ rom: fw.rom, changed: patchRanges } = overlayImage(expandImage(fw.rom), r.blocks)); fw.res = r.blocks.resource; patch = r.summary;
    } else fw.rom = expandImage(fw.rom);     // the cache holds the verified original block; the player and its tables need the runtime image
    a = playerArgs(msg.args);
    a.dml = found.dml;
    // the options the lab takes in its env (the page's lens=stand-in or lens=native, lens_model=,
    // kept settings unless nvram=0, and card_size=GiB): the lens stood in by S-LENS or native, the body's default without it (src/lab/play.mjs
    // lens_option; a value that is neither is refused by playerArgs above), the lens on the mount (lens_model_option, a
    // key of src/lab/lenses.mjs: the session refuses another), the camera's state kept in this
    // browser (S-NVRAM, web/nvram.mjs), a card of that capacity in the slot (src/lab/sdcard.mjs; opened here, so that a
    // size the card does not take fails the boot with its reason)
    const lens = msg.args?.lens, lensModel = (LENS_MOUNT && msg.args?.lens_model) || null;                 // (lens: none, the body's own default)
    const lensName = LENSES[lensModel]?.name ?? null;
    const battery = msg.args?.battery || null;
    batteryOf(battery);                     // (a text that is no battery fails the boot with its reason)
    const cardSize = msg.args?.card_size ? cardGiB(msg.args.card_size) : null, sectors = cardSize !== null ? cardSectors(cardSize) : null;
    // (a browser without OPFS or whose OPFS does not open, or a body whose S-NVRAM sites the lab does not place, keeps
    // no settings: the session runs without S-NVRAM and the page says why). Patched firmware keeps its own document, keyed by its main block's
    // sha256 (the stock one for a patch to the resource block alone), as bin/play.mjs keys its default file
    const noKeep = msg.args?.nvram ? nvramUnsupported() ?? await OPFS.refused() : null;
    if (noKeep) post({ type: 'progress', stage: 'nvram-error', message: `the settings are not kept: ${noKeep}` });
    const build = patch ? patch.blocks.find((b) => b.block === 'main' || b.block === 'image')?.sha256 ?? MODEL_INFO.rom_sha256 : null, nvDir = OPFS.nvramDir(build);
    // (held against other tabs, as the card below: a second tab runs a blank camera and says why)
    if (msg.args?.nvram && !noKeep) nvHeld = await OPFS.holdCard(nvDir);
    if (nvHeld?.why) post({ type: 'progress', stage: 'nvram-error', message: `the settings are not kept: ${nvHeld.why}` });
    nvram = nvHeld?.release ? browserNvram(await OPFS.loadNvram(nvDir), (text) => OPFS.storeNvram(text, nvDir),
      (e) => post({ type: 'progress', stage: 'nvram-error', message: String(e?.message ?? e) }), `this browser (OPFS ${nvDir}${build ? ', the patched build\'s own' : ''})`) : null;
    // the card in the slot: the one kept in this browser, the stock build's or the patched build's own, held against
    // other tabs; a damaged one, or one of another size than card_size, fails the boot and stays as it is. Where it
    // cannot be kept the page says why and the card is a blank one in memory, as with card=0
    const given = msg.args?.card_file && STORAGE ? await cardFile(msg.args.card_file, sectors) : null;
    if (msg.args?.card && STORAGE) {
      const cDir = OPFS.cardDir(build), note = (message) => post({ type: 'progress', stage: 'card-error', message });
      const why = OPFS.unsupported() ?? (held = await OPFS.holdCard(cDir)).why ?? null;
      if (why) note(`the card is not kept: ${why}`);
      else {
        let last = null, broken = null;
        try { last = await OPFS.loadCard(cDir, keptReader(cDir)); } catch (e) { if (!given) throw e; broken = e; }
        if (given) {
          if ((last || broken) && msg.args.card_replace !== true) throw Object.assign(new Error(`${broken ? broken.message : 'this browser keeps a card already'}: ${msg.args.card_file.name} was not used`), { card_kept: cDir });
          if (broken) await OPFS.clearCard(cDir);       // (its saves' numbers are not known)
          last = { ...await OPFS.storeCard(cardFrozen(given), last, cDir), card: given };
        }
        const c = last ? keptCardChecked(last.card, `OPFS ${cDir}`, sectors) : new SdCard(sectors === null ? {} : { sectors });
        last = last && { slot: last.slot, save: last.save };
        card = keptCard({ card: c, note, place: { frozen: true, file: `this browser (OPFS ${cDir}${build ? ', the patched build\'s own' : ''})`,
          put: async (image) => { last = await OPFS.storeCard(image, last, cDir); post({ type: 'progress', stage: 'card-kept', save: last.save, bytes: image.length }); } } });
      }
    }
    if (card === null && given) { const c = given; card = { open: () => c, save() {} }; }
    if (given) post({ type: 'progress', stage: 'card-file', name: msg.args.card_file.name, sectors: given.sectors, kept: card.kept === true });
    if (card === null && sectors !== null) { card = memoryCard({ sectors }); card.open(); }
    const env = {
      rom: fw.rom, resBlock: fw.res, createHash, wallClock, asyncHost: true, refuseUnported: true,
      // the NAND the bring-up's resource tables are read from (src/lab/resnand.mjs): the extract, a read beyond it
      // refused
      ...(nand ? { nand: { ...nand, ...found.source } } : {}),
      onSubjectRun: (on) => post({ type: 'progress', stage: 'subject-run', on }),
      romTail: fw.romTail,                // the main block's container tail (src/lab/menu.mjs S-FWVERSION)
      cardView: CARD_VIEW,                // the Card panel's reads of the card's files (web/cardfiles.mjs)
      ...(battery !== null ? { battery } : {}),      // S-BATTERY (src/lab/battery.mjs), as bin/play.mjs --battery
      lens, lens_model: lensModel, ...(nvram ? { nvram, note: (message) => post({ type: 'progress', stage: 'nvram-note', message }) } : {}),
      ...(card ? { card } : {}),
      ...(patch ? { patch, patchRanges } : {}),     // and the bytes it changed (src/lab/patchaudit.mjs)
      // the live debug route's setting op by name (src/debug/live.mjs): this body's names, or why there are none
      debugHost: { settingNames: () => { if (names) return names; throw new SettingNameError(fw.namesError); } },
      onStatus: (doc) => { post({ type: 'status', doc }); api?.notify(); },
      onFrame: (w, h, raw, meta) => {
        const was = api.raw?.raw;           // the composite before this one, which nothing holds but the router
        api.onFrame(w, h, raw, meta);
        if (was !== raw) giveBack(was);
        frameOut = { w, h, raw: api.raw.raw, meta };
        sendFrame();
        api.notify();
      },
      onHdmiFrame: (w, h, raw, meta) => api.onHdmiFrame(w, h, raw, meta),     // answered to its request (/api/hdmi-frame)
      // the session's sound (src/lab/audio.mjs): with it the lab emits sound for this page (S-SHUTTERSND); posted
      // without a transfer, since the stand-in's clicks are shared arrays
      onAudio: (events) => { post({ type: 'audio', events }); api?.notify(); },
      logSink: (name, text) => { if (name === 'session.jsonl') post({ type: 'log', entries: text.split('\n').filter(Boolean).map((l) => JSON.parse(l)) }); },
    };
    player = new Player(a, env);
    api = new PlayApi(player, { tables: Tables.of(fw.rom), frameRgba: (w, h, raw) => rgbaOf(w, h, raw), onSubmit: () => driver?.kick(),
      cardImage: jpegRgba, session: { host: 'browser', lens: lensShown(lens), lens_model: lensModel, lens_name: lensName, nvram: nvram ? nvram.file : null, card: card?.kept ? card.file : null, card_size: cardSize, ...(battery !== null ? { battery } : {}), cpu2: a.cpu2, camapp: a.camapp, play_native: a.play_native, ...(patch ? { patch } : {}) } });
    driver = new Driver(player);
    const pl = player, kept = card?.kept ? card : null, cardIn = kept?.open();
    away = createAway({ paused: () => pl.idle === 'off' || pl.session === null, dirty: () => kept !== null && (cardIn.dirty || !!kept.pending()), soon: () => kept?.soon(),
      control: (op) => { pl.submit({ type: 'control', op }); driver?.kick(); } });
  } catch (err) {                       // nothing started: the page may boot again (another file, the cache)
    player = api = driver = away = null;
    held?.release?.();
    nvHeld?.release?.();
    post({ type: 'boot-failed', message: String(err?.message ?? err), ...(err?.card_kept ? { card_kept: err.card_kept } : {}) });
    throw err;
  } finally { booting = false; }
  post({ type: 'progress', stage: 'session', args: a });
  try {
    await driver.run();
  } finally {
    // as main()'s finally does: stop (every ?sync=1 waiter answers, with result null when its input never ran, also
    // after a loop that ended on a bug) and the status says 'stopped'
    player.set_stop();
    player.notify();                    // main()'s cv.notify_all()
    player.phase = 'stopped';
    player.status_seq += 1;
    player.status_doc = { ...player.status_doc, phase: 'stopped', seq: player.status_seq };
    post({ type: 'status', doc: player.status_doc });
    api.notify();
    while (card?.pending?.()) await card.pending();      // the session's last save of the kept card
    while (nvram?.pending()) await nvram.pending();      // and of its settings
    held?.release?.();
    nvHeld?.release?.();
    post({ type: 'stopped' });
  }
}

async function request(msg) {
  const pl = player;
  if (!pl) { post({ type: 'res', id: msg.id, status: 503, headers: [], body: new TextEncoder().encode(JSON.stringify({ error: 'no session yet' })) }); return; }
  // the input's t_wall is the page's send time: the Player reads its wall clock in submit
  const wall = pl.wall;
  if (typeof msg.t_page === 'number') pl.wall = () => msg.t_page;
  let res;
  try { res = api.handle({ method: msg.method, path: msg.path, headers: msg.headers ?? {}, body: msg.body }); } finally { pl.wall = wall; }
  api.notify();
  driver.kick();
  res = await res;
  post({ type: 'res', id: msg.id, status: res.status, headers: res.headers, body: res.body }, [res.body.buffer]);
}

async function gate(msg) {
  const fw = await firmware(msg.file ?? null, { cache: msg.cache !== false });
  const job = msg.job, t0 = performance.now();
  let slices = 0;
  const env = { rom: expandImage(fw.rom), resBlock: fw.res, ...(fw.nand ? { nand: extractSource(decodeExtract(fw.nand)) } : {}), romTail: fw.romTail, createHash, ...(job.slice ? { slice: job.slice, onSlice: () => { slices++; } } : {}) };
  let out;
  if (job.name === 'play-perf-workload') out = playWorkload(env);
  else if (job.name === 'lz4') {                  // the LZ4 decode of the two resource blobs (resources.blobs), timed
    const t = performance.now(), b = blobs(fw.res);
    out = { ms: Math.round(performance.now() - t), sizes: b.map(([, d]) => d.length) };
  } else out = runScenario(job.name, env, job.calls ?? null);
  post({ type: 'gate-result', from: fw.from, T: fw.T, slices, ms: Math.round(performance.now() - t0), out,
    rom_sha16: createHash('sha256').update(fw.rom).digest('hex').slice(0, 16), res_len: fw.res.length });
}

onmessage = (e) => {
  const msg = e.data;
  const fail = (err) => post({ type: 'error', message: String(err?.message ?? err), stack: String(err?.stack ?? '') });
  const still = (what) => (err) => fail(new Error(`${what} could not be removed from this browser (another tab may be writing it): ${err?.message ?? err}`));
  try {
    if (msg.type === 'boot') boot(msg).catch(fail);
    else if (msg.type === 'req') request(msg).catch((err) => { post({ type: 'res', id: msg.id, status: 500, headers: [['Content-Type', 'application/json']], body: JSON.stringify({ error: String(err?.message ?? err) }) }); fail(err); });
    else if (msg.type === 'frame-ack') { if (msg.seq !== undefined) framePending = false; spare = msg.rgba ?? spare; sendFrame(); }
    else if (msg.type === 'gate') gate(msg).catch(fail);
    else if (msg.type === 'clear-cache') OPFS.clear().then(() => post({ type: 'progress', stage: 'cache-cleared' }), still('the cached firmware'));
    else if (msg.type === 'cache-info') Promise.all([OPFS.info(), OPFS.refused(), OPFS.outdated(), OPFS.learning().catch(() => null)]).then(([m, opfs, outdated, kept]) => post({ type: 'progress', stage: 'cache', manifest: m, opfs, ...(outdated ? { outdated } : {}),
      learning: MODEL_INFO.res_nand?.learning_sha256 ? kept !== null : null, learning_ask: LEARNING_ASK }), fail);
    else if (msg.type === 'keep-learning') (items ? keepLearning(items, msg.file, null, (i, n) => post({ type: 'progress', stage: 'learning', i, n })) : Promise.reject(new Error('no session has started')))
      .then(() => null, (e) => String(e?.message ?? e)).then((error) => post({ type: 'progress', stage: 'learning-kept', error }));
    else if (msg.type === 'clear-nvram') OPFS.clearNvram().then((dirs) => post({ type: 'progress', stage: 'nvram-cleared', dirs }), still('the kept settings'));
    else if (msg.type === 'kept-cards') keptCards(msg.dir ?? null).catch(fail);
    else if (msg.type === 'clear-card') OPFS.clearCard().then((dirs) => post({ type: 'progress', stage: 'card-cleared', dirs }), still('the kept card'));
    else if (msg.type === 'away') { if (msg.hidden) away?.hidden(); else away?.shown(); }
    else if (msg.type === 'quit') { if (player) { player.set_stop(); driver.kick(); } }
    else fail(new Error(`worker: message type ${msg.type}`));
  } catch (err) { fail(err); }
};
