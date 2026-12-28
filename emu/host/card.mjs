// The card in the first slot for a node-hosted lab (env.card, src/lab/storage.mjs): kept in one file between sessions
// (src/lab/sdcard.mjs cardImage: the sectors the firmware wrote), so a card the firmware formatted mounts at the next
// start without a format, and the pictures stay on it. Off unless the host passes a file (OM_EMU_CARD); without it
// every session starts with a blank card. Its capacity is the saved card's, or for a new card the host's size
// (OM_EMU_CARD_SIZE in GiB, src/lab/sdcard.mjs cardSectors: above 32 an SDXC card), else the default 8 GiB SDHC card.
// bin/play.mjs keeps the card by default, one file per model (cardChoice, openKeptCard, holdCard below); fileCard is
// the scripted sessions' (host/session.mjs --card), which start blank unless given a file. Node-only (host/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { threadId } from 'node:worker_threads';
import { writeFileAtomic, linkTarget, TMP_NAME } from './atomic.mjs';
import { readCardFile, fileStamp } from './cardfile.mjs';
import { keptCard } from '../src/lab/cardkeep.mjs';
import { keptCardOf } from '../web/cardfiles.mjs';
import { SdCard, cardParts, cardSectors, memoryCard } from '../src/lab/sdcard.mjs';

// Where a card is kept: file, replaced whole at each save (atomic.mjs), but only the file this process read or wrote
// last: one that something else changed meanwhile (another player or session, bin/card.mjs put, a copy put back) is not
// overwritten, and the card goes on in a file beside it, which note says. who: the 'player' or the 'session' in it
function cardPlace(file, who, note) {
  let mine = fileStamp(file);
  const place = {
    file,
    parts: true,                                   // (src/lab/cardkeep.mjs)
    // the card in the file, made by readCardFile's make; null where there is no file yet
    load(make) { mine = fileStamp(file); return mine === null ? null : readCardFile(file, make); },
    put(image) {
      const there = fileStamp(place.file);
      if (there !== null && there !== mine) {
        const { dir, name, ext } = path.parse(place.file);
        let n = 2, other;
        do other = path.join(dir, `${name}-${n++}${ext}`); while (fs.existsSync(other));
        note(`${place.file} was changed by something else while this ${who} ran, and is left as it is: this ${who}'s card is kept in ${other} from here on`);
        place.file = other;
      }
      try {
        fs.mkdirSync(path.dirname(place.file), { recursive: true });
        writeFileAtomic(place.file, image);
      } catch (e) { if (e.syscall) e.message = e.message.replace(TMP_NAME, ''); throw e; }
      mine = fileStamp(place.file);
    },
  };
  return place;
}

// sectors: the capacity a new card gets (null: the default card's); a saved card of another capacity is refused, so
// a size option never silently stands for a different card
// The card object lives as long as this holder: the next session of a run goes on with the card in the slot, as a
// player's does (src/lab/cardkeep.mjs). It is saved at a session's end, at rest only: one that ends in the middle of a
// write leaves the file as it was, and note says so; file is where the card is kept now (cardPlace). A save that fails
// (no space, a directory that cannot be written) leaves the card as it is in the slot: the next session's end saves it,
// or flush() at the run's end. It is a session's error; in the player, which goes on, note says it
export function fileCard(file, { sectors = null, who = 'session', note = () => {} } = {}) {
  const place = cardPlace(file, who, note);
  let card = null, failed = null;                  // failed: the card's writes when the file did not take it, at rest
  const put = (c) => {
    try { place.put(cardParts(c)); } catch (e) { c.dirty = true; failed = c.writes; throw e; }
    failed = null;
  };
  return {
    get file() { return place.file; },
    open() {
      if (card) return card;
      const c = place.load() ?? new SdCard(sectors === null ? {} : { sectors });
      if (sectors !== null && c.sectors !== sectors) {
        throw new Error(`fileCard: ${file} holds a card of ${c.sectors} sectors, the size asked for is ${sectors} (another file, or no size, for that card)`);
      }
      return (card = c);
    },
    save(c) {
      try { put(c); } catch (e) {
        if (who !== 'player' || e instanceof TypeError || e instanceof ReferenceError) throw e;     // (a bug, not the disk)
        note(`the card was not kept in ${place.file}: ${e.message} (it stays in the slot; written at the next session's end, or at the player's)`);
      }
    },
    // the run's end: a card the file did not take is tried once more; why it is still not kept, or null
    flush() {
      if (card === null || failed !== card.writes) return null;      // (none, or written to since: not known to be at rest)
      card.take_dirty();
      try { put(card); } catch (e) { return `the card was not kept in ${place.file}: ${e.message}`; }
      note(`the card is kept in ${place.file} now`);
      return null;
    },
    unsettled() { note(`the session ended while the card was being written: ${place.file} keeps the card as it was before that`); },
  };
}

// The player's default place for a model's card: ~/.om-emu/card-<model>.omsd, a patched build's own as host/nvram.mjs
// nvramDefault keys its settings: card-<model>-<the first 8 hex digits of its main code block's sha256>.omsd
export const cardDefault = (model, build = null) => path.join(os.homedir(), '.om-emu', `card-${model}${build ? `-${build.slice(0, 8)}` : ''}.omsd`);

// bin/play.mjs's choice (host/playcli.mjs), as host/nvram.mjs nvramChoice makes the settings': arg, the --card value
// (on, off or a file) or null; env, OM_EMU_CARD (the same values; empty is unset); --card wins over OM_EMU_CARD, which
// wins over the default, on. native: the lab runs this model's card file system; replay: --replay is given, which
// always starts with a blank card; build: patched firmware's main code block sha256, or null. Returns {file (null: not
// kept), explicit (asked for, not the default), line (the startup line; null under --replay), envIgnored (--replay with
// a card asked for by OM_EMU_CARD)}, or {refuse: the reason to stop before the server starts}.
export function cardChoice({ arg, env, model, native = true, replay = false, build = null }) {
  const source = arg !== null && arg !== undefined ? '--card' : env ? 'OM_EMU_CARD' : null;
  const value = source === '--card' ? arg : source ? env : 'on', explicit = source !== null;
  if (value === '') return { refuse: '--card: on, off or a file' };
  if (replay) {
    if (source === '--card' && value !== 'off') return { refuse: '--card with --replay: a replay starts with a blank card, never with a kept one' };
    return { file: null, explicit: false, line: null, envIgnored: source === 'OM_EMU_CARD' && value !== 'off' };
  }
  if (value === 'off') return { file: null, explicit, line: `play: card not kept (${source} off): a blank card at each start (S-SDCARD)` };
  if (!native) {
    const why = `the lab does not run ${model}'s card file system (src/fw/models.mjs card_fs)`;
    return explicit ? { refuse: `${source} ${value}: ${why}` } : { file: null, explicit, line: `play: card not kept on ${model}: ${why}` };
  }
  const file = value === 'on' ? cardDefault(model, build) : path.resolve(value);
  return { file, explicit, line: `play: card kept in ${file} (S-SDCARD${build && value === 'on' ? ', the patched build\'s own' : ''}; --card off for a blank card)` };
}

// The kept card in file as env.card (src/lab/cardkeep.mjs), or a new one of `sectors` where there is no file yet; a
// damaged file or a card of another size is refused (web/cardfiles.mjs keptCardOf), the file left alone; saved as
// cardPlace says
export function openKeptCard(file, { sectors = null, note = () => {} } = {}) {
  const place = cardPlace(file, 'player', note);
  const card = place.load((image) => keptCardOf(image, file, sectors)) ?? new SdCard(sectors === null ? {} : { sectors });
  return keptCard({ card, place, note });
}

// A kept file's lock is beside the file itself, whatever symbolic link names it: two names of one card share it
const lockOf = (file) => `${linkTarget(file)}.lock`;
// A lock file as it is now: {pid, made (when), mark (which lock it is: another player's at the same path has another; not
// the inode, which some file systems give anew at a rename)}, or null
function readLock(lock) {
  try {
    const { mtimeMs } = fs.statSync(lock), text = fs.readFileSync(lock, 'utf8');
    return { pid: Number(text), made: mtimeMs, mark: `${mtimeMs} ${text}` };
  } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
// Who holds a kept file's lock (the card's or the settings'): null (free, or left by a process that is gone), {own:
// true} (the process own), or {pid, lock} of another player that runs. at: the lock, read already
export function cardHolder(file, own = process.pid, at = readLock(lockOf(file))) {
  if (at === null) return null;
  const lock = lockOf(file), { pid } = at, old = at.made < Date.now() - os.uptime() * 1000;
  if (pid === own) return { own: true };
  if (old || !Number.isInteger(pid) || pid <= 0) return null;
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return null; }
  return { pid, lock };
}

// The lock made, with this process's id in it from its first moment: written beside it, then linked to its name, which
// fails where there is one. false: there is one. A file system without hard links (exFAT) takes it written in place
const NO_LINKS = ['ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EPERM'];
const privateName = (lock, what) => `${lock}.${process.pid}-${threadId}.${what}`;
function makeLock(lock) {
  const tmp = privateName(lock, 'new');
  try {
    try { fs.writeFileSync(tmp, String(process.pid)); } catch (e) { if (readLock(lock) !== null) return false; throw e; }      // (a directory not writable here, and held)
    try { fs.linkSync(tmp, lock); } catch (e) {
      if (!NO_LINKS.includes(e.code)) throw e;
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
    }
    return true;
  } catch (e) { if (e.code === 'EEXIST') return false; throw e; } finally { fs.rmSync(tmp, { force: true }); }
}
// The lock judged left behind (seen, readLock's) taken away. Another player may have done so since and made its own:
// the file is moved aside before it goes, and put back where it is not the one judged
function dropLock(lock, seen) {
  const aside = privateName(lock, 'old');
  try { fs.renameSync(lock, aside); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  if (readLock(aside)?.mark !== seen.mark) {
    try { fs.linkSync(aside, lock); } catch (e) {
      if (NO_LINKS.includes(e.code)) { fs.renameSync(aside, lock); return; }
      if (e.code !== 'EEXIST') throw e;
    }
  }
  fs.rmSync(aside, { force: true });
}

// One player to a kept card, and to a kept settings file (host/nvram.mjs): two that start from the same file would each
// save its own pictures, or settings, over the other's. The holder's process id is in <file>.lock while it runs (a
// restart by process.execve keeps the id, so it finds its own); a lock whose process is gone, or from before the
// machine's last start, is taken over. Returns {release(), lock}, or {pid, lock} of the player that holds it. A scripted
// session holds the files it is given as well (host/session.mjs).
export function holdCard(file) {
  const lock = lockOf(file), release = () => { try { if (fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.rmSync(lock); } catch { /* gone */ } };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (;;) {
    if (makeLock(lock)) return { release, lock };
    const seen = readLock(lock), by = cardHolder(file, process.pid, seen);
    if (by?.own) return { release, lock };
    if (by) return by;
    if (seen !== null) dropLock(lock, seen);
  }
}

// A blank card formatted by the firmware (bin/card.mjs new): a headless play session of the lab's model starts with
// the card in the slot, as bin/play.mjs's does (src/lab/player.mjs; a blank camera, no NVRAM), and the insertion
// formats the blank card and mounts it by the firmware's own path (H-FILEINIT, S-SDCARD: the layout is the firmware's,
// nothing here makes a file system); then the session closes. sectors: the capacity (null: the default 8 GiB SDHC
// card). {card, storage: the insertion's summary (mounted, formatted, its log)}; a card the session did not leave
// formatted and mounted is refused. The lab is imported here, after the caller fixed the model (host/modelarg.mjs)
export async function formatCard({ sectors = null } = {}) {
  const { loadImage, loadBlock, loadNand, loadRomTail, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!STORAGE) throw new Error(`${MODEL}: the lab does not run this body's card file system natively (src/fw/models.mjs card_fs), so its firmware cannot format a card here`);
  const card = new SdCard(sectors === null ? {} : { sectors });
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), romTail: loadRomTail(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  let storage;
  try {
    pl.open_session();
    storage = pl.session.steps.find((x) => x.storage)?.storage ?? null;
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  if (!storage?.mounted || !storage.formatted) throw new Error(`${MODEL}: the session did not format and mount the blank card: ${JSON.stringify(storage && { mounted: storage.mounted, formatted: storage.formatted, log: storage.log })}`);
  return { card, storage };
}

// The second slot's card for a node-hosted lab (env.card2, src/lab/storage.mjs S-SDCARD): {card2} from a file (kept
// between sessions as the first slot's is) and / or a new card's size in GiB, or {} for an empty second slot. The
// file is never the first slot's (first): each slot takes a card of its own; note(text): a line for the user
export function secondCard(file, size, first, note = () => {}) {
  if (!file && !size) return {};
  const sectors = size ? { sectors: cardSectors(size) } : {};
  if (!file) return { card2: memoryCard(sectors) };
  const place = (f) => { const t = linkTarget(path.resolve(f)); try { return path.join(fs.realpathSync(path.dirname(t)), path.basename(t)); } catch { return t; } };
  if (first && place(file) === place(first)) throw new Error(`secondCard: ${file} is the first slot's card file (OM_EMU_CARD): the second slot takes a card of its own`);
  return { card2: fileCard(file, { ...sectors, who: 'player', note }) };
}
