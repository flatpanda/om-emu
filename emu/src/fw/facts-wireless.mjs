// The rules of the wireless side with a station behind it (--wifi native; src/lab/wifimgr.mjs, src/lab/wifipeer.mjs,
// src/lab/ptpview.mjs RemoteView; docs/hle-gaps/4.10.md 4.10.20). E143, E146 and E147 have the forms; a body without
// them is refused by name. Asked when a session takes the native manager, so no table of bin/port.mjs holds them. The
// addresses in the comments are E143's, D.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, findBytes, imageBase, isRet, le32 } from './facts-scan.mjs';

const TEXT = 0x50000000, D = (o) => h8(TEXT + o), any = (n) => Array(n).fill(null), CALL16 = [0xcd, ...any(4)];
const one = (at, rule, what) => { if (at.length !== 1) throw new Error(`${rule}: ${at.length} ${what} (${at.map(D).join(', ') || 'none'}), want one`); return at[0]; };

// The queue id words of the tasks whose entries are given ({name: entry, disassembly notation}): each task's receive is
// the first call after its first `movhu (word),d0` (WIFI_REMP 0x517fcd75, WIFI_PUSH 0x517f5dfd), and it is the same
// function for all of them (0x5002c067). Returns {name: word}.
const RECEIVE_SPAN = 0x80, ARGS_SPAN = 0x10;
export function wirelessQueues(img, entries) {
  const rule = 'wirelessQueues', out = {}, called = new Map();
  for (const [name, entry] of Object.entries(entries)) {
    const from = entry - TEXT;
    let load = -1, call = null;
    for (let p = from; p < from + RECEIVE_SPAN && !isRet(img, p) && !call; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
      if (load < 0) { if (img[p] === 0xfc && img[p + 1] === 0xac) load = p; } else call = callAt(img, p);
    }
    if (!call) throw new Error(`${rule}: ${name} at ${h8(entry)} loads no queue's word and receives on it`);
    out[name] = u32(img, load + 2);
    called.set(call.to, [...(called.get(call.to) ?? []), name]);
  }
  if (called.size !== 1) throw new Error(`${rule}: the tasks call ${called.size} functions for their first receive: ${[...called].map(([to, names]) => `${D(to)} ${names.join(', ')}`).join('; ')}`);
  if (new Set(Object.values(out)).size !== Object.keys(out).length) throw new Error(`${rule}: two tasks receive on one queue's word`);
  return out;
}

// The return addresses of the cache flush (cflush: K-CFLUSH's function, 0x5004e68a) in the two functions that change a
// core's window on the memory behind its cache (0x98100058 and 0x9810004c, 0x400 on for each core): the one that opens
// it for a range (0x5004e839: `call (its lock); mov d0,(4,sp); call cflush; movhu (8,sp),d0; mov d0,a0; cmp a2,a0;
// bne`) and the one that ends it (0x5004ede1: the same calls, then `exthu d2; cmp 0,d2; bne`). get_resizeimg comes
// through both (X).
const WINDOW_FLUSHES = [[0xf8, 0xbc, 0x08, 0xf1, 0xe0, 0xb8, 0xc9], [0x1e, 0xaa, 0x00, 0xc9]];
export function windowFlushReturns(img, cflush) {
  return WINDOW_FLUSHES.map((after) => {
    const at = findBytes(img, [...CALL16, 0x42, 0x04, ...CALL16, ...after]).map((o) => o + 7).filter((o) => callAt(img, o).to === cflush - TEXT);
    return TEXT + one(at, 'windowFlushReturns', `calls of ${h8(cflush)} before [${after.map((x) => x.toString(16)).join(' ')}]`) + 5;
  });
}

// The live view for a station:
// - `free` (0x517fd804, no argument) gives the buffer of the first of three records of 12 bytes whose state is 1, or 0:
//   `movhu (lock),d0; clr d2; exth d0; mov -1,d1; call; clr d0; clr d1; setlb; exthu d0; mulu 12,d0; mov d0,a0; add
//   table,a0` and `movbu (a0),d0; cmp 1,d0; bne`. `publish` (0x517fd860: d0 the buffer, d1 the length, a0 the picture's
//   record or 0) is the function after it, which names the same table.
// - `open` (0xa320c026) is 1 while the stream is open: the open command (0x517fe00d) returns 1 when its first word is 0
//   and 0 when this one is 1.
// - `size` (0xa320bea8) is what switch_cammode makes of its second parameter (0x517f7553), after which it tests `on`
//   (0xa320bea6). The names it compares with stand before it, each with the value it loads for a match; the first one
//   leads to 0. Returned as sizes: [w, h] by value.
// - `buffers`: the three addresses that the connect stores in the table (0x517feb43..0x517feb61, `mov imm32,d0; mov
//   d0,(row + 4)`).
const FREE = [0xfc, 0xac, ...any(4), 0x08, 0x18, 0x85, 0xff, 0xdd, ...any(6), 0x00, 0x04, 0xdb, 0x1c, 0xf9, 0x14, 12, 0xf1, 0xe0, 0xfc, 0xd0], FREE_TABLE = FREE.length;
const FREE_TAKE = [0xf0, 0x40, 0xa0, 0x01, 0xc9], PUBLISH_SPAN = 0x100;
const OPEN = [0xfc, 0xac, ...any(4), 0x92, 0xa0, 0x00, 0xc9, 0x07, 0x80, 0x01, 0xdf, 0xa0, 0x0c, 0xfc, 0xac], OPEN_REST = [0xa0, 0x01, 0xc9, 0x06, 0x00, 0xdf, 0xa0, 0x0c];
const SIZE_END = [0x80, 0x04, 0xca, 0x03, 0x00, 0xfc, 0x81, ...any(4), ...CALL16, 0xfc, 0xac, ...any(4), 0xa0, 0x00, 0xc8], SIZES = 5, SIZES_SPAN = 0x80;
export function remoteView(img) {
  const rule = 'remoteView', free = one(findBytes(img, FREE).filter((o) => bytesAt(img, o + FREE_TABLE + 4, FREE_TAKE)), rule, "takers of the station's live view buffer");
  let p = free;
  while (!isRet(img, p)) p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
  const publish = p + 3, table = u32(img, free + FREE_TABLE);
  if (findBytes(img.subarray(publish, publish + PUBLISH_SPAN), le32(table)).length !== 1) throw new Error(`${rule}: the function at ${D(publish)} does not name the buffers' table ${h8(table)}`);
  const open = one(findBytes(img, OPEN).filter((o) => bytesAt(img, o + OPEN.length + 4, OPEN_REST)), rule, 'openings of the live view');
  const end = one(findBytes(img, SIZE_END), rule, "ends of the size's parameter"), { base } = imageBase(img), sizes = Array(SIZES).fill(null);
  let names = 0;
  for (let k = end - SIZES_SPAN; k < end; k++) {
    if (!bytesAt(img, k, [0xfc, 0xdd])) continue;                                  // mov imm32,a1: the name to compare with
    const s = u32(img, k + 2) - base, m = s >= 0 && s < img.length && /^(\d{4})x(\d{4})\0/.exec(String.fromCharCode(...img.subarray(s, s + 10)));
    if (!m) continue;
    // the value: `clr d0` for the first name (its branch leads past the others), else `mov n,d0; bra` before the next
    let v = names === 0 ? 0 : -1;
    for (let j = k + 6; v < 0 && j <= end; j++) if (img[j] === 0x80 && img[j + 2] === 0xca) v = img[j + 1];
    if (v < 0 || v >= SIZES || sizes[v]) throw new Error(`${rule}: the size ${m[0].slice(0, 9)} at ${D(k)} gives ${v}`);
    sizes[v] = [Number(m[1]), Number(m[2])];
    names += 1;
  }
  if (names !== SIZES) throw new Error(`${rule}: ${names} names of sizes before ${D(end)}, want ${SIZES}`);
  const buffers = [0, 1, 2].map((k) => u32(img, one(findBytes(img, [0xfc, 0xcc, ...any(4), 0xfc, 0x81, ...le32(table + 12 * k + 4)]), rule, `addresses of buffer ${k}`) + 2));
  return { free: TEXT + free, publish: TEXT + publish, table, buffers, open: u32(img, open + OPEN.length), size: u32(img, end + 7), on: u32(img, end + 18), sizes };
}

// The function that posts a remote control command to the application and waits for its end (0x517fa97a: d0 the event
// 0x041b00NN): `mov d0,d3; clr d0; movhu d0,(16,sp); cmp d0,d3; beq`, and the comparison of its event with 0x041b0005,
// whose limit is another one (0x517fa9c2). Its calls are the record of what a request had the camera do.
const POST = [0x83, 0x00, 0xf8, 0x93, 0x10, 0xa3, 0xc8], POST_TAKE = [0xfc, 0xcb, 0x05, 0x00, 0x1b, 0x04], POST_SPAN = 0x60;
export function remotePost(img) {
  return TEXT + one(findBytes(img, POST).filter((o) => findBytes(img.subarray(o, o + POST_SPAN), POST_TAKE).length === 1), 'remotePost', "posts of the remote control's events");
}
