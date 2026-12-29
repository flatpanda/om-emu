// The firmware cache of the browser player in the Origin Private File System: the two descrambled blocks the lab reads
// (the main code block and the prefix of the resource block, src/fw/resprefix.mjs), the NAND extract the play
// bring-up's resource tables are loaded from (src/fw/labfw.mjs labNand, on a body whose MODELS entry gives res_nand)
// and a manifest with their lengths and sha256, so a later visit boots without the .BIN. OPFS is the user's own browser
// storage for this origin: nothing is uploaded, and clear() removes it. Writes use a sync access handle (dedicated
// Workers only); a cached block whose sha256 differs from the manifest's is refused (and the cache cleared), so a
// damaged cache never boots a lab, and so is a manifest whose digests are not the model's (src/fw/labfw.mjs: a cache
// written before that check existed).
// One directory per model (src/fw/model.mjs MODEL), so each body's firmware stays cached beside the others. The
// camera's kept settings (S-NVRAM, on by default) live beside it in a directory of their own (loadNvram, storeNvram),
// and so does the kept card (loadCard, storeCard).
// A browser without OPFS (no navigator.storage.getDirectory: WebKitGTK as it ships, node's worker threads) keeps
// nothing: unsupported() names why, info() and loadNvram() find nothing, clear() and clearNvram() have nothing to
// remove, and store() and storeNvram() throw that reason. A browser whose OPFS is there but does not open (a private
// window of Firefox: getDirectory rejects with SecurityError; WebKitGTK 2.54 with its Storage API switched on, in an
// automation session: UnknownError) keeps nothing either: refused() names why, which the Worker asks before it reads
// the kept settings and card. One that opens and gives no access handle (that WebKitGTK outside an automation session:
// NotSupportedError; docs/model-survey.md finding 78) finds nothing kept, and each store throws. The Worker then runs
// from the .BIN alone.
import { checkFirmware } from '../src/fw/labfw.mjs';
import { isTailOf } from '../src/fw/olyfw.mjs';
import { bytesHex, hexBytes, giveBack } from '../src/util/bytes.mjs';
import { partSpans } from '../src/lab/sdcard.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';

export const DIR = `firmware-${MODEL}`;
export const FILES = { rom: 'rom.bin', res: 'res.bin', nand: 'nand.bin', manifest: 'manifest.json' };
// 2: the NAND extract added (a cache of version 1 has none: it is not used, and the .BIN is asked for again)
export const VERSION = 2;
// Whether a manifest's cache is one this page boots from: its version, and its NAND extract's digest the model's of now
// (MODELS res_nand.extract_sha256). A cache made before the extract kept what it keeps now is not used: the cache holds
// no other block of the NAND to make it again from, so the .BIN is asked for as at a first visit, and store() puts the
// new extract in its place.
const current = (m) => m?.version === VERSION && (m.nand?.sha256 ?? null) === (MODEL_INFO.res_nand?.extract_sha256 ?? null);
// The directories of the cache before it was named by model alone (E143's was om1-firmware, another model's
// om1-firmware-<code>). Every one is of version 1, which this page does not boot from: one whose manifest has this
// model's digests counts as an outdated cache (outdated) and is removed by the next store() or clear(), so that its
// blocks do not stay in OPFS for good; one with another body's is left to it.
const LEGACY = [`om1-firmware-${MODEL}`, 'om1-firmware'];

// Why this browser has no OPFS to keep the cache in, or null when it has one (whether it works shows at its first use).
export function unsupported() {
  if (typeof navigator === 'undefined' || typeof navigator.storage?.getDirectory !== 'function') return 'this browser has no Origin Private File System (navigator.storage.getDirectory)';
  if (typeof FileSystemFileHandle === 'undefined' || typeof FileSystemFileHandle.prototype.createSyncAccessHandle !== 'function') return 'this browser\'s Origin Private File System has no sync access handles (createSyncAccessHandle)';
  return null;
}
// The same, or why the one it has does not open: getDirectory's rejection, asked each time
export async function refused() {
  const why = unsupported();
  if (why) return why;
  try { await navigator.storage.getDirectory(); return null; } catch (e) { return `this browser refuses its Origin Private File System (${e?.name ?? 'Error'}: ${e?.message ?? e})`; }
}
async function root() {
  const why = unsupported();
  if (why) throw new Error(why);
  return navigator.storage.getDirectory();
}

const dir = async (create) => (await root()).getDirectoryHandle(DIR, { create });
// The manifest in the directory name, or null where there is none; one that is not JSON is a store that was cut, so no
// cache. Any other failure of the read is an error that names the file
async function manifestIn(name) {
  let text;
  try { text = new TextDecoder().decode(await get(await (await root()).getDirectoryHandle(name), FILES.manifest)); } catch (e) {
    if (e?.name === 'NotFoundError') return null;
    throw new Error(`the cached firmware's OPFS ${name}/${FILES.manifest} cannot be read: ${e?.message ?? e}`);
  }
  try { return JSON.parse(text); } catch { return null; }
}
// This model's caches under the older names (LEGACY): [name, manifest]
async function legacy() {
  const out = [];
  for (const name of LEGACY) {
    const m = await manifestIn(name);
    if (!m) continue;
    try { checkFirmware(m.rom?.sha256, m.res?.sha256); } catch { continue; }          // another model's
    out.push([name, m]);
  }
  return out;
}
async function dropLegacy() {
  const r = await root();
  for (const [name] of await legacy()) await r.removeEntry(name, { recursive: true }).catch(absent);
}
async function put(d, name, bytes) {
  const fh = await d.getFileHandle(name, { create: true });
  const h = await fh.createSyncAccessHandle();
  try {
    h.truncate(0);
    const n = h.write(bytes, { at: 0 });
    h.flush();
    if (n !== bytes.length) throw new Error(`OPFS ${name}: wrote ${n} of ${bytes.length} bytes`);
  } finally { h.close(); }
}
async function get(d, name) {
  const fh = await d.getFileHandle(name);
  return new Uint8Array(await (await fh.getFile()).arrayBuffer());
}
const absent = (e) => { if (e?.name !== 'NotFoundError') throw e; };
const hex = (createHash, b) => createHash('sha256').update(b).digest('hex');

// Store the blocks: meta = {bin: {name, size, lastModified}, res_full: the resource block's full length}; sha: the
// blocks' sha256 when the caller has them ({rom, res, nand}), else computed here; nand: the NAND extract's bytes, or
// null on a body without one; romTail: the main code block's container tail (env.romTail), kept in the manifest.
export async function store(rom, res, meta, createHash, sha = {}, nand = null, romTail = null) {
  const d = await dir(true);
  await d.removeEntry(FILES.manifest).catch(absent);     // first: a store that fails leaves no cache, not half of one
  const manifest = { version: VERSION, ...meta, rom: { len: rom.length, sha256: sha.rom ?? hex(createHash, rom) }, res: { len: res.length, sha256: sha.res ?? hex(createHash, res) },
    nand: nand ? { len: nand.length, sha256: sha.nand ?? hex(createHash, nand) } : null, ...(romTail ? { rom_tail: bytesHex(romTail) } : {}) };
  await put(d, FILES.rom, rom);
  await put(d, FILES.res, res);
  if (nand) await put(d, FILES.nand, nand);
  await put(d, FILES.manifest, new TextEncoder().encode(JSON.stringify(manifest)));
  await dropLegacy().catch(() => {});                    // (the new cache is whole; one that stays goes with the next store or clear)
  return manifest;
}
// (an OPFS that is not there or does not open keeps nothing: refused() has its reason)
const manifest = async () => (await refused() ? null : manifestIn(DIR));
// The manifest, or null when nothing is cached that this page boots from (current); a manifest that is there and cannot
// be read is an error.
export async function info() {
  const m = await manifest();
  return current(m) ? m : null;
}
// What to tell the user of a cache made before this page read what it reads now (current), or null: why the .BIN is asked
// for again, and that what is kept in the other directories stays
export async function outdated() {
  if (await refused()) return null;
  const m = await manifest() ?? (await legacy())[0]?.[1];
  return m && !current(m) ? `OM-Emu was updated and now uses a part of the camera's firmware that was not kept in this browser. Choose ${MODEL_INFO.bin} once more: it is read here, and nothing is uploaded. Your card and the camera's settings stay as they are.` : null;
}
// {rom, romTail, res, nand, manifest} from the cache, verified, or null when nothing (or an older cache, info) is
// cached. nand: the NAND extract's bytes (null on a body without one), its digest the model's (current). romTail: the
// main code block's container tail, or null from a cache made before it was kept (the camera then says version 0.0,
// S-FWVERSION, until the .BIN is chosen again); one that is not the block's (src/fw/olyfw.mjs isTailOf) is a damaged
// cache.
export async function load(createHash) {
  const m = await info();
  if (!m) return null;
  const drop = () => clear().then(() => 'cleared', (e) => `not cleared: ${e.message}`);       // (its failure does not hide the reason)
  try { checkFirmware(m.rom?.sha256, m.res?.sha256); } catch (e) { throw new Error(`OPFS cache: ${e.message} (${await drop()})`); }
  const d = await dir(false);
  const rom = await get(d, FILES.rom), res = await get(d, FILES.res), nand = m.nand ? await get(d, FILES.nand) : null;
  for (const [k, b] of [['rom', rom], ['res', res], ...(nand ? [['nand', nand]] : [])]) {
    if (b.length !== m[k].len || hex(createHash, b) !== m[k].sha256) {
      throw new Error(`OPFS cache: ${k} block does not match its manifest (${await drop()}; load the .BIN again)`);
    }
  }
  const romTail = m.rom_tail ? hexBytes(m.rom_tail) : null;
  if (romTail && !isTailOf(romTail, rom)) throw new Error(`OPFS cache: the main code block's container tail does not match the block (${await drop()}; load the .BIN again)`);
  return { rom, romTail, res, nand, manifest: m };
}
// The learning data of the subject networks (web/learning.mjs), apart from the cache: files of their own in its
// directory, an item each, and a manifest of their own, written last. A cache from before they were kept stays whole
// without them and is not outdated: only who wants them is asked for the .BIN again. clear() removes them with the cache;
// store() leaves them, the same body's.
export const LEARNING = 'learning.json', learningFile = (i) => `learning-${i}.bin`;
const learningWanted = () => MODEL_INFO.res_nand?.learning_sha256 ?? null;
// The items' files as they are now, or null where they are not all kept. Lengths only: a session checks each item's
// digest when it reads it (src/lab/resnand.mjs learning)
export async function learning() {
  const want = learningWanted();
  if (!want || await refused()) return null;
  try {
    const d = await dir(false), m = JSON.parse(new TextDecoder().decode(await get(d, LEARNING))), files = [];
    if (JSON.stringify(m.items?.map((x) => x.sha256)) !== JSON.stringify(want)) return null;
    for (const [i, { len }] of m.items.entries()) {
      const f = await (await d.getFileHandle(learningFile(i))).getFile();
      if (f.size !== len) return null;
      files.push(f);
    }
    return files;
  } catch (e) {
    if (e?.name === 'NotFoundError' || e instanceof SyntaxError) return null;       // (none kept, or a store that was cut)
    throw new Error(`the kept learning data in OPFS ${DIR} cannot be read: ${e?.message ?? e}`);
  }
}
// Keep the items: [{size, sha256}] and read(item, i), each one's bytes, asked for one at a time and given back. One tab
// at a time; whole ones are left as they are. A store that fails leaves none
export async function storeLearning(items, read) {
  const held = await holdCard(`${DIR}-learning`);
  if (held.why) throw new Error(held.why);
  try {
    if (await learning()) return;
    const d = await dir(true);
    await dropLearning();
    try {
      for (const [i, item] of items.entries()) {
        const b = await read(item, i);
        if (b?.length !== item.size || await sha256(b) !== item.sha256) throw new Error(`the file does not hold this camera's learning data (item ${i}): choose ${MODEL_INFO.bin}`);
        await put(d, learningFile(i), b);
        giveBack(b);
      }
      await put(d, LEARNING, new TextEncoder().encode(JSON.stringify({ version: 1, items: items.map((x) => ({ len: x.size, sha256: x.sha256 })) })));
    } catch (e) { await dropLearning().catch(() => {}); throw e; }
  } finally { held.release(); }
}
export async function dropLearning() {
  if (unsupported()) return;
  let d;
  try { d = await dir(false); } catch (e) { absent(e); return; }
  for (const name of [LEARNING, ...(learningWanted() ?? []).map((_, i) => learningFile(i))]) await d.removeEntry(name).catch(absent);
}
// Forget this model's cached firmware; a directory that stays (another tab writes in it) is an error
export async function clear() {
  if (unsupported()) return;                         // nothing kept
  const r = await root();
  await r.removeEntry(DIR, { recursive: true }).catch(absent);
  await dropLegacy();
}

// S-NVRAM's document for the browser player (web/nvram.mjs: the camera's settings stores, the SCPU's backed-up words
// and the sub-CPU's memory, as host/nvram.mjs's file holds them): one JSON file in a directory of its own per model,
// apart from the firmware, so forgetting the firmware keeps it and forgetting it keeps the firmware. Patched firmware
// (the page's Patch option) keeps its own: nvramDir. A save never writes over the document before it, as the kept
// card's does not: it goes to a file of the next number (nvram-<n>.json; nvram.json, a page's from before the numbers,
// is 0), and then the older ones are removed. A write that fails (no space left) or is cut leaves the document before
// it: a part of a JSON object is not JSON, so the newest whole one is the kept one.
export const NVRAM_DIR = `nvram-${MODEL}`, NVRAM_FILE = 'nvram.json';
const nvramFile = (n) => `nvram-${n}.json`;
// a directory's documents, [number, name], the newest first
async function nvramFiles(d) {
  const out = [];
  for await (const name of d.keys()) {
    const n = name === NVRAM_FILE ? 0 : Number(/^nvram-([1-9]\d*)\.json$/.exec(name)?.[1] ?? NaN);
    if (!Number.isNaN(n)) out.push([n, name]);
  }
  return out.sort((a, b) => b[0] - a[0]);
}
// The directory of a build's document: build, patched firmware's main code block sha256 (null for stock), keys it as
// host/nvram.mjs nvramDefault keys bin/play.mjs's file: nvram-<model>-<its first 8 hex digits>, so that a patched
// build and the stock one never load each other's state
export const nvramDir = (build = null) => (build ? `${NVRAM_DIR}-${build.slice(0, 8)}` : NVRAM_DIR);
const OWN_DIR = new RegExp(`^${NVRAM_DIR}(-[0-9a-f]{8})?$`);
// The document in dir, the newest whole one, or null when none is kept; files of which none is JSON are an error that
// says how to drop them.
export async function loadNvram(dir = NVRAM_DIR) {
  if (unsupported()) return null;                    // nothing kept (storeNvram says why)
  const r = await root();
  let d, why = null;
  try { d = await r.getDirectoryHandle(dir); } catch (e) { absent(e); return null; }
  for (const [, name] of await nvramFiles(d)) {
    let text;
    try { text = new TextDecoder().decode(await get(d, name)); } catch (e) { absent(e); return loadNvram(dir); }     // another tab's save took its place
    try { return JSON.parse(text); } catch (e) { why ??= `OPFS ${dir}/${name}: ${e.message} (forget the kept settings to start blank)`; }
  }
  if (why) throw new Error(why);
  return null;
}
export async function storeNvram(text, dir = NVRAM_DIR) {
  const d = await (await root()).getDirectoryHandle(dir, { create: true });
  const old = await nvramFiles(d), name = nvramFile((old[0]?.[0] ?? 0) + 1);
  try { await put(d, name, new TextEncoder().encode(text)); } catch (e) {
    // (not a file another tab is writing: that one is its save)
    if (e?.name !== 'NoModificationAllowedError') await d.removeEntry(name).catch(() => {});
    throw e;
  }
  for (const [, was] of old) await d.removeEntry(was).catch(() => {});      // (one that stays is older than this one: the next save's)
}
// Forget this model's kept documents: the stock build's and every patched build's (the page does not know the build
// before a boot); returns the directories removed. One that stays (another tab's save) is an error,
// once the others are removed
export async function clearNvram() {
  if (unsupported()) return [];                      // none kept
  const r = await root(), gone = [];
  const names = [], stay = [];
  for await (const name of r.keys()) if (OWN_DIR.test(name)) names.push(name);
  for (const name of names.sort()) {
    try { await r.removeEntry(name, { recursive: true }); gone.push(name); } catch (e) { if (e?.name !== 'NotFoundError') stay.push(`${name}: ${e?.message ?? e}`); }
  }
  if (stay.length) throw new Error(stay.join('; '));
  return gone;
}

// The kept card of the browser player (src/lab/cardkeep.mjs, as host/card.mjs keeps bin/play.mjs's in a file): a
// directory of its own per model and patched build, as the settings'. A save never writes over the card before it: the
// new image goes to the free one of two names, then its manifest (its save's number, length and sha256), then the old
// pair is removed, so a tab closed at any point leaves a whole card. An image with no manifest is a save that did not
// end: it is not read, and the next save writes over it.
export const CARD_DIR = `card-${MODEL}`;
export const cardDir = (build = null) => (build ? `${CARD_DIR}-${build.slice(0, 8)}` : CARD_DIR);
const OWN_CARD = new RegExp(`^${CARD_DIR}(-[0-9a-f]{8})?$`);
const SLOTS = ['a', 'b'], cardFile = (s) => `card-${s}.omsd`, cardManifest = (s) => `card-${s}.json`;
const sha256 = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');

// The image goes in and out in parts of some 8 MiB (src/lab/sdcard.mjs), each with a sha256 of its own in the manifest
// (version 2: parts, [bytes, sha256] in order), so no more than one of them is in memory beside the card. A manifest of
// version 1 has one sha256 of the whole image, which is then read whole.
// {slot, save, and what make gives} of the newest whole save in dir, or null when none is kept; one that does not match
// its manifest is an error that names it, and nothing is removed. make(length): {take(part), done()}, given the image's parts in
// order, each checked before; without one, bytes: the image
export async function loadCard(dir = CARD_DIR, make = null) {
  if (unsupported()) return null;
  let d, best = null, broken = null;
  try { d = await (await root()).getDirectoryHandle(dir); } catch (e) { absent(e); return null; }
  for (const slot of SLOTS) {
    let text;
    try { text = new TextDecoder().decode(await get(d, cardManifest(slot))); } catch (e) { absent(e); continue; }
    try {
      const m = JSON.parse(text);
      if (!Number.isInteger(m.save)) throw new Error('no save number');
      if (best === null || m.save > best.m.save) best = { slot, m };
    } catch (e) { broken = `OPFS ${dir}/${cardManifest(slot)}: ${e.message}`; }
  }
  if (best === null) { if (broken) throw new Error(`the kept card ${broken}`); return null; }
  const where = `OPFS ${dir}/${cardFile(best.slot)}`, { m } = best, damaged = () => new Error(`the kept card ${where} is damaged: it does not match its manifest`);
  let file;
  try { file = await (await d.getFileHandle(cardFile(best.slot))).getFile(); } catch (e) { absent(e); throw new Error(`the kept card ${where} is missing`); }
  if (file.size !== m.len) throw damaged();
  const out = make ? make(m.len) : wholeImage(m.len), slice = async (at, n) => new Uint8Array(await file.slice(at, at + n).arrayBuffer());
  if (m.version === 2) {
    let at = 0;
    for (const [n, sha] of m.parts) {
      const b = await slice(at, n);
      if (b.length !== n || await sha256(b) !== sha) throw damaged();
      out.take(b);
      giveBack(b);
      at += n;
    }
    if (at !== m.len) throw damaged();
  } else {
    const b = await slice(0, m.len);
    if (await sha256(b) !== m.sha256) throw damaged();
    for (const [at, n] of partSpans(m.len)) out.take(b.subarray(at, at + n));
  }
  return { ...out.done(), slot: best.slot, save: m.save };
}
function wholeImage(length) {
  const bytes = new Uint8Array(length);
  let at = 0;
  return { take(b) { bytes.set(b, at); at += b.length; }, done: () => ({ bytes }) };
}
// Keep a card's image in dir: its bytes, or {length, parts()} (src/lab/sdcard.mjs cardFrozen); last: what loadCard or
// the last storeCard returned (null: none kept). Returns the new one
export async function storeCard(image, last, dir = CARD_DIR) {
  const { length, parts } = image instanceof Uint8Array ? { length: image.length, parts: () => [image] } : image;
  const d = await (await root()).getDirectoryHandle(dir, { create: true });
  const slot = last?.slot === 'a' ? 'b' : 'a', save = (last?.save ?? 0) + 1, sums = [];
  const drop = async (name) => { try { await d.removeEntry(name); } catch (e) { absent(e); } };
  await drop(cardManifest(slot));
  const h = await (await d.getFileHandle(cardFile(slot), { create: true })).createSyncAccessHandle();
  try {
    h.truncate(0);
    let at = 0;
    for (const b of parts()) {
      const n = h.write(b, { at });
      if (n !== b.length) throw new Error(`OPFS ${cardFile(slot)}: wrote ${at + n} of ${length} bytes`);
      sums.push([b.length, await sha256(b)]);
      at += n;
      if (b !== image) giveBack(b);
    }
    h.flush();
  } finally { h.close(); }
  await put(d, cardManifest(slot), new TextEncoder().encode(JSON.stringify({ version: 2, save, len: length, parts: sums })));
  if (last) { await drop(cardManifest(last.slot)); await drop(cardFile(last.slot)); }
  return { slot, save };
}
// The directories of this model's kept cards, the stock build's and every patched build's
export async function cardDirs() {
  if (unsupported()) return [];
  const names = [];
  for await (const name of (await root()).keys()) if (OWN_CARD.test(name)) names.push(name);
  return names.sort();
}
// Forget this model's kept cards, the stock build's and every patched build's (only: the one in it); returns the directories removed
export async function clearCard(only = null) {
  if (unsupported()) return [];
  const r = await root(), names = (await cardDirs()).filter((n) => only === null || n === only);
  for (const name of names) try { await r.removeEntry(name, { recursive: true }); } catch (e) { absent(e); }
  return names;
}
// One tab to a kept card, and to kept settings (dir: nvramDir's): two that start from the same one would each save its
// own pictures, or its own whole settings document, over the other's. The Worker holds a Web Lock while its player runs,
// which the browser drops with the Worker; ms: how long to wait for one (a reload's old Worker may still be going).
// Returns {release()}, or {why} it is not held (an OPFS that does not open too).
export async function holdCard(dir = CARD_DIR, ms = 3000) {
  const no = await refused();
  if (no) return { why: no };
  if (typeof navigator.locks?.request !== 'function') return { why: 'this browser has no Web Locks, which keep two tabs from writing the same files' };
  return new Promise((resolve) => {
    navigator.locks.request(`om-emu ${dir}`, { signal: AbortSignal.timeout(ms) }, () => new Promise((release) => { resolve({ release }); }))
      .catch((e) => resolve({ why: ['TimeoutError', 'AbortError'].includes(e?.name) ? `another tab runs with it (OPFS ${dir})` : String(e?.message ?? e) }));
  });
}
