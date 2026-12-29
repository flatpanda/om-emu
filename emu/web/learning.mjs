// The learning data of the subject networks in the browser player (docs/hle-gaps/4.6.md 4.6.42; --dml net and auto,
// src/lab/mdetnet.mjs): 5 or 6 items of 9,383,936 bytes, one a kind, which the firmware reads one at a time in the middle
// of a step (src/lab/resnand.mjs learning). So a read here answers at once: by FileReaderSync, which Workers have, from
// the files kept of the .BIN (web/opfs.mjs storeLearning), else from the .BIN itself, for as long as the session runs.
// None is held here: an item is in memory once, where the camera's memory has it.
import { nandSource, nandSourceAsync } from '../src/fw/nand.mjs';
import { walk } from '../src/fw/olyfw.mjs';
import { MODEL_INFO } from '../src/fw/model.mjs';
import * as OPFS from './opfs.mjs';

const readNow = (blob) => new Uint8Array(new FileReaderSync().readAsArrayBuffer(blob));

// What a user is told who asks for subjects in a picture of theirs and whose browser has not kept the items
export const LEARNING_ASK = `To find subjects in your picture, OM-Emu needs a part of the camera's firmware that was not kept in this browser. Choose ${MODEL_INFO.bin} once more. It is read here and nothing is uploaded. Your card and the camera's settings stay as they are.`;

// Where a session reads the items: large(address, size) for its env.nand, null for what is none of them or cannot be read
// any more (another tab removed the files: S-LEARNDATA then says so). items: src/fw/labfw.mjs labLearning's; files:
// OPFS.learning()'s, or null; file, blocks: the .BIN and its blocks, where there are no files
export function learningSource(items, { files = null, file = null, blocks = null }) {
  if (!items || !(files || file)) return null;
  const bin = files ? null : nandSource((off, len) => readNow(file.slice(off, off + len)), blocks);
  return {
    large(address, size) {
      const i = items.findIndex((x) => x.address === address && x.size === size);
      if (i < 0) return null;
      try { return files ? readNow(files[i]) : bin.read(address, size); } catch (e) {
        if (['NotFoundError', 'NotReadableError'].includes(e?.name)) return null;
        throw e;
      }
    },
    // the session found an item that is not the body's: what is kept goes, so that the next start asks for the .BIN
    damaged() { if (files) OPFS.dropLearning().catch(() => {}); },
  };
}
// Keep the items of a .BIN in this browser, one after the other. blocks: the .BIN's, walked here without them. An error
// says why they are not kept: no room, another tab, a file that is not this body's
export async function keepLearning(items, file, blocks = null, onItem = null) {
  const read = async (off, len) => new Uint8Array(await file.slice(off, off + len).arrayBuffer());
  const { read: nand } = nandSourceAsync(read, blocks ?? (await walk(read, file.size)).blocks);
  await OPFS.storeLearning(items, async (item, i) => { onItem?.(i, items.length); return nand(item.address, item.size); });
}
