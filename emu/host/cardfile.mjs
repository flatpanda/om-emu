// A saved card's file on node (.omsd, src/lab/sdcard.mjs cardImage's bytes), read and written in parts: node takes at
// most 2^31 - 1 bytes in one read or write (ERR_FS_FILE_TOO_LARGE, ERR_OUT_OF_RANGE), less than a quarter of an 8 GiB
// card. Without the lab, for host/card.mjs and bin/card.mjs (which fixes its model first). Node-only (host/).
import fs from 'node:fs';
import { writeFileAtomic } from './atomic.mjs';
import { cardFromImage, cardParts } from '../src/lab/sdcard.mjs';

const CALL = 0x7fffffff;                  // the most one call reads

// n bytes of an open file at `at`
function readAt(fd, at, n, file) {
  const b = new Uint8Array(n);
  for (let o = 0; o < n;) {
    const k = fs.readSync(fd, b, o, Math.min(n - o, CALL), at + o);
    if (k === 0) throw new Error(`${file} ends at byte ${at + o}: something cut it while it was read`);
    o += k;
  }
  return b;
}
// The card in file; make: what makes it of the image (cardFromImage's {length, read}), a check of the caller's
export function readCardFile(file, make = cardFromImage) {
  const fd = fs.openSync(file, 'r');
  try { return make({ length: fs.fstatSync(fd).size, read: (at, n) => readAt(fd, at, n, file) }); } finally { fs.closeSync(fd); }
}
// The card saved to file, whole or not at all (atomic.mjs); was: the file's stamp when the card was read (undefined: any
// file is replaced), and one that something else changed since is refused and left
export function writeCardFile(file, card, was = undefined) {
  if (was !== undefined && fileStamp(file) !== was) throw new Error('something else changed it meanwhile (a player that runs with it saves it); it is left as it is: run this again');
  writeFileAtomic(file, cardParts(card));
}

// A file of the user's whole, to put on a card (one on FAT32 may have just under 4 GiB); in one read below node's limit,
// which also takes what has no size, such as a pipe
export function readLocal(file, max = CALL) {
  const st = fs.statSync(file);
  if (!st.isFile() || st.size <= max) return new Uint8Array(fs.readFileSync(file));
  const fd = fs.openSync(file, 'r');
  try { return readAt(fd, 0, fs.fstatSync(fd).size, file); } finally { fs.closeSync(fd); }
}

// What tells one state of a file from another (its inode, size and time), null without the file: a file that something
// else changed since this process read or wrote it is not this process's to replace
export function fileStamp(file) {
  try { const s = fs.statSync(file); return `${s.ino} ${s.size} ${s.mtimeMs}`; } catch (e) { if (e.code !== 'ENOENT') throw e; return null; }
}
