// The rules of what a body keeps in its flash and backup window besides nvramStores' two stores (facts-controls.mjs):
// the factory stores, the damage recorder's switch, the last power state (src/lab/nvstate.mjs; docs/hle-gaps/4.7.md
// 4.7.76). Asked at a session's start through ruleOf (src/fw/rules.mjs), so no table of bin/port.mjs holds them. The
// addresses in the comments are E143's, D.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, callsTo, findBytes, imageBase, isRet, loadAt } from './facts-scan.mjs';

const D = (o) => h8(0x50000000 + o), ANY = null, W4 = [ANY, ANY, ANY, ANY];
// the function at o of img as [offset, call or null] up to its last return at or before `span` bytes
const steps = (img, o, span) => {
  const out = [];
  for (let p = o; p < o + span; p += insnLength(img[p], img[p + 1])) out.push([p, callAt(img, p)]);
  return out;
};

// The stores of the F1 kind, the factory values of the sensor and the focus: one on the E143 family (0x400c0000, 512
// KiB), two on the bodies from E125 to E148 outside it (0x40080000, 384 KiB, and 0x400e0000, 1408 KiB), none on E118,
// E120 and E122 (D, all 19 images). Each has a read, run in USTART_L3 before the bodies' later start, and a binding: a
// function that begins with the call of the bootstrap's record maker (0x5003f2f9, the first call of 0x50040aeb) and
// `mov a0,(RECORD); cmp 0,a0`, then sets the format, `movhu (LAYOUT),d0`, the mirror and the size, and checks and binds
// it: 0x50040d78; its read 0x50040d4d stands right before it, `mov MIRROR,d0 .. mov NAND,(a1|d0) .. mov SIZE,d0 .. call
// the access; ret`. On an image without its format or sum the binding writes the format and zeros (0x50041313).
// Returns [{read, bind (disassembly notation), record, mirror, size, layout, nand, format}] in the image's order
const BIND_HEAD = [0xfc, 0x80, ...W4, 0xb0, 0x00, 0xc8], BIND_SPAN = 0x62, READ_SPAN = 0x30;
export function factoryStores(img, boot) {
  const rule = 'factoryStores', base = imageBase(img).base;
  const first = steps(img, boot - 0x50000000, 0x40).find(([, c]) => c);
  if (!first) throw new Error(`${rule}: the registry bootstrap ${h8(boot)} calls nothing in its first 0x40 bytes`);
  const out = [];
  for (const o of callsTo(img, first[1].to)) {
    const at = o + callAt(img, o).len;
    if (!bytesAt(img, at, BIND_HEAD) || !isRet(img, o - 3)) continue;
    const loads = [], words = [];
    let layout = null;
    for (let p = at; p < o + BIND_SPAN + 8; p += insnLength(img[p], img[p + 1])) {
      if (img[p] === 0xfc && img[p + 1] === 0xac) layout ??= u32(img, p + 2);
      const v = loadAt(img, p);
      if (v !== null) loads.push(v);
    }
    // the read: the last function start before o whose steps end at o
    let from = null;
    for (let p = o - READ_SPAN - 0x10; p < o - 0x10; p++) if (isRet(img, p) && loadAt(img, p + 3) !== null) from = p + 3;
    if (from !== null) for (let p = from; p < o; p += insnLength(img[p], img[p + 1])) { const v = loadAt(img, p); if (v !== null) words.push(v); }
    const [mirror, nand, size] = words;
    if (layout === null || layout - base < 0 || layout - base > img.length || loads[0] !== layout || !(nand >= 0x40000000 && nand < 0x50000000) || loads[1] !== mirror || loads[2] !== size) {
      throw new Error(`${rule}: ${D(o)} binds a store with the loads ${loads.map(h8).join(' ')}, the read before it (${from === null ? 'none' : D(from)}) with ${words.map(h8).join(' ')}: not in E143's form`);
    }
    out.push({ read: 0x50000000 + from, bind: 0x50000000 + o, record: u32(img, at + 2), mirror, size, layout, nand, format: img[layout - base] | img[layout - base + 1] << 8 });
  }
  return out;
}

// The damage recorder's switch: `mov 1,d0; movhu d0,(W); retf` (0x50003cf9, W 0x97f00264), right before the recorder
// (0x50003d04), which reads W first and prints "damage_info uninitialized!" and returns while it is 0. On the ten
// images with that text (E137, E139, E140, E142 to E148), one place on each; null on the others.
// Returns {init, word, record}
export function damageSwitch(img) {
  const at = findBytes(img, [0x80, 0x01, 0xfc, 0x83, ...W4, 0xde, 0x00, 0x00, 0xfc, 0xad]).filter((o) => u32(img, o + 4) === u32(img, o + 13));
  if (at.length > 1) throw new Error(`damageSwitch: ${at.length} places (${at.map(D).join(', ')}), want one or none`);
  return at.length ? { init: 0x50000000 + at[0], word: u32(img, at[0] + 4), record: 0x50000000 + at[0] + 11 } : null;
}

// The start's step for the last power state (0x5004e53f): the backup store's kind 0xa011 to a byte the start reads
// later (0x629641b0), then, unless the start factor is 0, 5 or 11, the value 10 into the kind and B saved. The form:
// `mov 0xa011,d0; mov 0,a0; clr d1; call GET; movbu d0,(COPY)`, with the factor's getter `movhu (FACTOR),d0; retf`
// called up to three times after it (E134's twice within the span). Returns {fn, copy, factor}, or null where the image
// has no such place (E129, E130, E132, E133, E137, E140: ?)
const POWER_KIND = [0xfc, 0xcc, 0x11, 0xa0, 0x00, 0x00];
export function lastPower(img) {
  const at = findBytes(img, [...POWER_KIND, 0x90, 0x00, 0x04, 0xdd, ANY, ANY, ANY, ANY, ANY, ANY, 0xfc, 0x82]);
  if (at.length > 1) throw new Error(`lastPower: ${at.length} places (${at.map(D).join(', ')}), want one or none`);
  if (!at.length) return null;
  const o = at[0], calls = steps(img, o + 22, 0x30).filter(([, c]) => c).slice(0, 3).map(([, c]) => c.to);
  const g = calls[0];
  if (calls.filter((t) => t === g).length < 2 || !bytesAt(img, g, [0xfc, 0xac, ...W4, 0xde, 0x00, 0x00])) {
    throw new Error(`lastPower: ${D(o)} asks ${calls.map(D).join(', ')} for the start factor, not one getter`);
  }
  return { fn: 0x50000000 + o, copy: u32(img, o + 18), factor: u32(img, g + 2) };
}

// The error record's store in the settings (0x50047aef, called by the error report 0x50047313): `mov 0x1cb4,d0; call
// POINTER; mov a0,a2; mov 0x1cb4,d0; clr d1`, POINTER the getter of a kind's place in RAM (0x500417b0: d0 the kind).
// Returns {pointer}, or null on an image whose report makes no such record: all but E134, E139, E143, E144, E146, E147
// and E148
export function errorRecord(img) {
  const at = [];
  for (const o of findBytes(img, [0x2c, 0xb4, 0x1c])) {
    const c = callAt(img, o + 3);
    if (c && bytesAt(img, o + 3 + c.len, [0x92, 0x2c, 0xb4, 0x1c, 0x04])) at.push([o, c.to]);
  }
  if (at.length > 1) throw new Error(`errorRecord: ${at.length} places (${at.map(([o]) => D(o)).join(', ')}), want one or none`);
  return at.length ? { pointer: 0x50000000 + at[0][1] } : null;
}

// The banks the settings stores alternate between in the camera's flash, on the E143 family (the others' stores have
// another table and another access function: null). The boot's loader of them (0x5003e0a1, called at 0x5000941f right
// behind the reads of the F store) begins with M's load, `call 0x5003dd7a,[..],48`, and takes E's first bank from the
// table 0x60096c70 of {bytes, mirror, flash}, four entries of E, E, M, M. M's load has the slots' first bank
// 0x4eb20000 (`mov 27,..` slots of 512 KiB, the second bank 256 KiB on); the replaced areas' page 0x4f8a0000 is the
// one the pointer pair's set-up reads (0x5003e4da); the flash task 0x5003d8eb calls the write 0x5003d9da and answers
// its request. Returns {load, table: [{bytes, mirror, nand}], slots: {at, count, step, bank}, page: {at, mirror, bytes},
// flush (the return address of the check's cache flush), task}, or null
export function flashStores(img, write, cflush) {
  const rule = 'flashStores';
  const at = findBytes(img, [0xcd, ANY, ANY, 0xf0, 0x30, 0xfc, 0xa2, ...W4, 0xfc, 0xa1, ...W4, 0x98, 0x2c, 0x00, 0x08, 0xfc, 0xcd, 0x00, 0x02, 0x01, 0x00]);
  if (!at.length) return null;
  if (at.length > 1) throw new Error(`${rule}: ${at.length} loaders (${at.map(D).join(', ')}), want one or none`);
  const base = imageBase(img).base, T = u32(img, at[0] + 7) - 4, t = T - base;
  if (u32(img, at[0] + 13) !== T + 8 || t < 0 || t + 48 > img.length) throw new Error(`${rule}: ${D(at[0])} reads ${h8(T + 4)} and ${h8(u32(img, at[0] + 13))}, not one table entry's mirror and flash address`);
  const table = [0, 12, 24, 36].map((o) => ({ bytes: u32(img, t + o), mirror: u32(img, t + o + 4), nand: u32(img, t + o + 8) }));
  const load = callAt(img, at[0]).to, slot = findBytes(img, [0xa0, ANY, 0xc6, 0x18, 0xf8, 0xc0, 0x13, 0xfc, 0xcd, ...W4, 0xe1, ANY, ANY, 0xfc, 0xc0, ...W4]).filter((o) => o > load && o < load + 0x20);
  const page = findBytes(img, [0xfc, 0xde, ...W4, 0xfc, 0x88, ...W4, 0xfc, 0xcc, ...W4, 0xfc, 0x81, ...W4, 0x98, 0xfc, 0xdd, ...W4, 0x2c, ANY, ANY, 0xfc, 0xcd, 0x00, 0x02, 0x01, 0x00]);
  const task = findBytes(img, [0xcf, 0xe0, 0xf8, 0xfe, 0xdc]).filter((o) => { const c = steps(img, o + 5, 0x40).filter(([, x]) => x); return c.some(([, x]) => x.to === write - 0x50000000); });
  if (slot.length !== 1 || page.length !== 1 || task.length !== 1) throw new Error(`${rule}: ${slot.length} slot computations in M's load ${D(load)}, ${page.length} set-ups of the replaced areas' page, ${task.length} tasks that call the write ${h8(write)}: want one of each`);
  // the banks' check 0x5003e43d, behind the loader, flushes the cache first
  const flushes = callsTo(img, cflush - 0x50000000).filter((o) => o > at[0] && o < page[0]).map((o) => 0x50000000 + o + callAt(img, o).len);
  if (flushes.length !== 1) throw new Error(`${rule}: ${flushes.length} cache flushes between the loader and the page's set-up, want one`);
  const s = slot[0], first = u32(img, s + 9), second = u32(img, s + 18), p = page[0], mirror = u32(img, p + 2);
  return {
    load: 0x50000000 + at[0], table, slots: { at: first, count: img[s + 1], step: 1 << 19, bank: second - first },
    page: { at: u32(img, p + 27), mirror, bytes: img[p + 32] | img[p + 33] << 8 }, flush: flushes[0], task: 0x50000000 + task[0],
  };
}

// Pixel Mapping's steps after its exposure (E143, E146, E147; from: fact pixel_map's exposure call's return, 0x503a8e5c).
// Each detection (0x503a9066) makes a request of the camera driver by the function that `from` returns from, the last
// call of it before the compare with the refused status (0x503a91a8). The driver's handler of it (0x50167b8c) has the
// pipe look for defects (0x5016849d: `mov a2,a0; mov (20,sp),d0; call; mov d0,d3; bra`) and then builds the focus
// pixels' lists and maps from the user's and the maker's lists (0x50168b75), the latter two reads of the raw area
// (`mov RAW,a3`, 0x402a0000). Returns {from, detect, look, raw}
export function pixelClean(img, from, refused) {
  const rule = 'pixelClean', o = from - 0x50000000, calls = steps(img, o, 0x3a0).filter(([, c]) => c);
  const call = [5, 7].map((n) => callAt(img, o - n)).find((c, k) => c && c.len === [5, 7][k]);
  if (!call) throw new Error(`${rule}: no call returns at ${h8(from)}`);
  const compare = findBytes(img, [0xfa, 0xc9, refused & 0xff, refused >>> 8, 0xc8]).filter((p) => p > o && p < o + 0x400);
  const requests = calls.filter(([p, c]) => c.to === call.to && p < (compare[0] ?? 0));
  const look = findBytes(img, [0x98, 0x58, 0x14, 0xcd, ANY, ANY, 0xf0, 0x94, 0x83, 0xca]);
  const raw = look.length === 1 ? findBytes(img, [0x54, 0xfc, 0xdf, ...W4, 0xf1, 0x5c, 0xf1, 0xe1, 0xfc, 0xcc]).filter((p) => p > look[0] && p < look[0] + 0x1400) : [];
  if (compare.length !== 1 || requests.length < 2 || look.length !== 1 || raw.length !== 1) throw new Error(`${rule}: ${compare.length} compares, ${requests.length} requests, ${look.length} looks, ${raw.length} raw areas: not E143's form`);
  const [p, c] = requests.at(-1);
  return { from, detect: 0x50000000 + p + c.len, look: 0x50000000 + callAt(img, look[0] + 3).to, raw: u32(img, raw[0] + 3) };
}

// Store E's layout, for its values' places in a kept image (src/lab/nvmask.mjs): an 8-byte head whose first halfword is
// the format, then {u16 kind, u16 count, the template's values, padded to 4} up to a kind 0 (E143 0x600bef28, walked by
// 0x500411ed; D). The values lie in the image from +8 on in the same order, each object aligned to its element, whose
// size a kind's low three bits give (4 a word, 2 a halfword, else a byte, 0x5003f78d). The bootstrap reads each store's
// format from its layout, `movhu (LAYOUT),d0`; E is the store with the camera's own passphrase 0x5c8d, and without that
// kind the one with the shutter's count 0x8344. Returns {format, bytes (used), kinds: Map(kind -> [offset, bytes])}
const STORE_SPAN = 0x200, E_KINDS = [0x5C8D, 0x8344];
export function layoutE(img, boot) {
  const base = imageBase(img).base, at = (p) => img[p] | img[p + 1] << 8, found = [];
  for (let p = boot - 0x50000000, end = p + STORE_SPAN; p < end && !isRet(img, p); p += insnLength(img[p], img[p + 1])) {
    if (img[p] !== 0xfc || img[p + 1] !== 0xac) continue;
    const l = u32(img, p + 2) - base, kinds = new Map();
    if (l < 0 || l + 8 > img.length || found.some((f) => f.l === l)) continue;
    let q = l + 8, o = 8;
    for (let kind = at(q); kind !== 0; kind = at(q)) {
      const size = (kind & 7) === 4 ? 4 : (kind & 7) === 2 ? 2 : 1, bytes = at(q + 2) * size;
      if (q + 4 + bytes > img.length || bytes === 0) throw new Error(`layoutE: ${h8(base + q)}: the kind 0x${kind.toString(16)} has ${bytes} bytes`);
      o = Math.ceil(o / size) * size;
      kinds.set(kind, [o, bytes]);
      o += bytes; q += 4 + (bytes + 3 & ~3);
    }
    found.push({ l, format: at(l), bytes: o, kinds });
  }
  const e = E_KINDS.map((k) => found.filter((f) => f.kinds.has(k))).find((l) => l.length > 0) ?? [];
  if (e.length !== 1) throw new Error(`layoutE: the bootstrap ${h8(boot)} names ${found.length} layouts, ${e.length} of them with E's kinds`);
  return { format: e[0].format, bytes: e[0].bytes, kinds: e[0].kinds };
}
