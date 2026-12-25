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
import { writeFileAtomic, linkTarget } from './atomic.mjs';
import { readCardFile, writeCardFile, fileStamp } from './cardfile.mjs';
import { keptCard } from '../src/lab/cardkeep.mjs';
import { keptCardOf } from '../web/cardfiles.mjs';
import { SdCard, cardSectors, memoryCard } from '../src/lab/sdcard.mjs';

// sectors: the capacity a new card gets (null: the default card's); a saved card of another capacity is refused, so
// a size option never silently stands for a different card
// The card object lives as long as this holder: the next session of a run goes on with the card in the slot, as a
// player's does (src/lab/cardkeep.mjs). It is saved at a session's end, at rest only: one that ends in the middle of a
// write leaves the file as it was, and note says so
export function fileCard(file, { sectors = null, note = () => {} } = {}) {
  let card = null;
  return {
    file,
    open() {
      if (card) return card;
      try { card = readCardFile(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      if (card && sectors !== null && card.sectors !== sectors) {
        const has = card.sectors;
        card = null;
        throw new Error(`fileCard: ${file} holds a card of ${has} sectors, the size asked for is ${sectors} (another file, or no size, for that card)`);
      }
      return (card ??= new SdCard(sectors === null ? {} : { sectors }));
    },
    save(c) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        writeCardFile(file, c);
      } catch (e) { c.dirty = true; throw e; }      // (not saved: the next session's end tries again)
    },
    unsettled() { note(`the session ended while the card was being written: ${file} keeps the card as it was before that`); },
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
// damaged file or a card of another size is refused (web/cardfiles.mjs keptCardOf), the file left alone. Each save
// replaces the file whole (atomic.mjs), but only the file this process read or wrote last: one that something else
// changed meanwhile (bin/card.mjs put, a copy put back) is not overwritten, and the card goes on in a file beside it.
export function openKeptCard(file, { sectors = null, note = () => {} } = {}) {
  let mine = fileStamp(file);
  const card = mine === null ? new SdCard(sectors === null ? {} : { sectors }) : readCardFile(file, (image) => keptCardOf(image, file, sectors));
  const place = {
    file,
    parts: true,
    put(image) {
      const there = fileStamp(place.file);
      if (there !== null && there !== mine) {
        const { dir, name, ext } = path.parse(place.file);
        let n = 2, other;
        do other = path.join(dir, `${name}-${n++}${ext}`); while (fs.existsSync(other));
        note(`${place.file} was changed by something else while this player ran, and is left as it is: this player's card is kept in ${other} from here on`);
        place.file = other;
      }
      fs.mkdirSync(path.dirname(place.file), { recursive: true });
      writeFileAtomic(place.file, image);
      mine = fileStamp(place.file);
    },
  };
  return keptCard({ card, place, note });
}

// A kept file's lock is beside the file itself, whatever symbolic link names it: two names of one card share it
const lockOf = (file) => `${linkTarget(file)}.lock`;
// Who holds a kept file's lock (the card's or the settings'): null (free, or left by a process that is gone), {own: true} (the process own), or
// {pid, lock} of another player that runs
export function cardHolder(file, own = process.pid) {
  const lock = lockOf(file);
  let pid = 0, old = false;
  try { pid = Number(fs.readFileSync(lock, 'utf8')); old = fs.statSync(lock).mtimeMs < Date.now() - os.uptime() * 1000; } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  if (pid === own) return { own: true };
  if (old || !Number.isInteger(pid) || pid <= 0) return null;
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return null; }
  return { pid, lock };
}

// One player to a kept card, and to a kept settings file (host/nvram.mjs): two that start from the same file would each
// save its own pictures, or settings, over the other's. The holder's process id is in <file>.lock while it runs (a restart by process.execve keeps the id, so it finds its own);
// a lock whose process is gone, or from before the machine's last start, is taken over. Returns {release()}, or {pid, lock} of the player that holds it.
export function holdCard(file) {
  const lock = lockOf(file), release = () => { try { if (fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.rmSync(lock); } catch { /* gone */ } };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (;;) {
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); return { release }; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const by = cardHolder(file);
    if (by?.own) return { release };
    if (by) return by;
    fs.rmSync(lock, { force: true });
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
  return { card2: fileCard(file, { ...sectors, note }) };
}
