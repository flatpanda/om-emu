// The first slot's card kept between a player's runs (env.card, src/lab/storage.mjs), for both hosts: host/card.mjs
// keeps it in a file, web/worker.mjs in the browser's OPFS (web/opfs.mjs). A kept card is the user's pictures, so what
// becomes the kept one is always a card at rest: no write for QUIET_NS of lab time, FILECLBK waiting, the media layer
// quiet and the recorder's tasks waiting (Storage.settled); with lab time paused no write can come until it goes on,
// and a card at rest is saved after STILL_MS of the host's time; a session that ends in the middle of a write leaves
// the kept card as it was. It is saved while the session runs, not only at its end, because a closed tab, a reload or a
// killed server gives no notice. Pure JS.
//
// The card object lives as long as the player, as memoryCard's does (src/lab/sdcard.mjs): a power cycle or a session
// that failed goes on with the card in the slot, whatever was kept of it so far.
import { cardImage, cardParts, cardFrozen } from './sdcard.mjs';

export const QUIET_NS = 1e9;          // H: lab time without a write before the card is saved
export const STILL_MS = 1000;         // H: or, with lab time standing still (the player paused), the time it has stood
// H: each save writes the whole card, on the lab's thread, so the next one waits REST times as long as the last took
// (a large card costs at most about 5% of the time), and RETRY_MS after one that failed;
// files the user put on the card are not left waiting (soon)
export const REST = 20, RETRY_MS = 10000;

// card: the SdCard, as loaded or new; place: {file (its name for the user), put(bytes)}, put a write that is whole or
// not at all: undefined once done, or a promise (parts true: put takes the image in parts, sdcard.mjs cardParts, and is
// done when it returns; frozen true: put takes sdcard.mjs cardFrozen's {length, parts()}, in its own time); note(text): a line for the user; now(): ms.
export function keptCard({ card, place, note = () => {}, now = () => performance.now() }) {
  let seen = -1, since = 0, last = 0, still = 0, next = 0, writing = null, queued = null, saved = false, torn = false, asked = false, told = null, failed = null;
  const tell = (text) => { if (text !== told) note(told = text); };
  const ended = (t0, error) => {
    if (error === null) { told = failed = null; saved = true; next = now() + REST * (now() - t0); return; }
    card.dirty = true;                               // tried again: at a later tick, or at the session's end
    next = now() + RETRY_MS;
    failed = { why: `the card was not kept in ${place.file}: ${error?.message ?? error}`, writes: card.writes };
    tell(failed.why);
  };
  // one write at a time, each of the bytes as they were at rest: a save during a write waits with its own copy
  const write = (bytes, t0) => {
    let r;
    try { r = place.put(bytes); } catch (e) { ended(t0, e); return; }
    if (typeof r?.then !== 'function') { ended(t0, null); return; }
    writing = r.then(() => ended(t0, null), (e) => ended(t0, e)).then(() => {
      writing = null;
      if (queued !== null) { const b = queued; queued = null; write(b, now()); return writing; }
      return undefined;
    });
  };
  const save = () => {
    const t0 = now();
    torn = asked = false;
    card.take_dirty();
    let bytes;
    try { bytes = place.parts ? cardParts(card) : place.frozen ? cardFrozen(card) : cardImage(card); } catch (e) { ended(t0, e); return; }   // (no memory for the copy)
    if (writing !== null) queued = bytes; else write(bytes, t0);
  };
  return {
    kept: true,                                      // the player's own card (src/lab/player.mjs card_kept_record)
    get file() { return place.file; },
    get torn() { return torn; },                     // the last session ended in the middle of a write
    get saved() { return saved; },                   // a save of this run is in place
    open() { seen = -1; return card; },
    // the session's end (Storage.close), the card at rest
    save,
    // the session's end in the middle of a write: the kept card stays the last one at rest
    unsettled() {
      torn = true;
      tell(`the session ended while the card was being written: ${place.file} keeps the card as it was before that`);
    },
    // between the player's ticks (src/lab/player.mjs); st: the session's Storage, null without a session
    tick(st) {
      if (!card.dirty || writing !== null) return;
      if (st === null) { if (!torn && now() >= next) save(); return; }      // a save that failed, tried again
      const t = st.lab.lab_time(), wall = now();
      if (t !== last) { last = t; still = wall; }
      if (card.writes !== seen || t < since) { seen = card.writes; since = t; still = wall; return; }
      if ((t - since >= QUIET_NS || wall - still >= STILL_MS) && (asked || now() >= next) && st.settled()) save();
    },
    // the user put files on the card (src/lab/player.mjs card_put): saved at its next rest, REST not waited for
    soon() { asked = true; },
    // the player's end (a place that is done when put returns): a card at rest that was not kept is tried once more; why
    // it is still not kept, or null
    flush() {
      if (failed?.writes !== card.writes || torn) return null;      // (none, or written to since: not known to be at rest)
      save();
      if (failed === null) note(`the card is kept in ${place.file} now`);
      return failed?.why ?? null;
    },
    // the write in flight and the one behind it (a promise), or null
    pending() { return writing; },
  };
}
