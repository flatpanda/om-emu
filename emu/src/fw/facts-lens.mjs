// The rule of facts.mjs for the lens mount's hardware on the E144 family's board: the lens serial controller and the
// lens-detect pin (the driver's own entry points and flags: facts-controls.mjs lensDriver).
import { u32 } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesAt, callAt, imageBase, le32, oneAt } from './facts-scan.mjs';

// The lens serial controller, its IRQ and the lens-detect pin of an E144-family body (board fact 'lens', src/dev/
// lensssc.mjs; docs/hle-gaps/4.4.md 4.4.21, docs/model-survey.md finding 220). D, E148's addresses:
// - the driver's open clears two words of the FCS unit and the controller's first two, `clr d0; mov d0,(F);
//   mov d0,(F + 0x68); mov d0,(S); mov d0,(S + 4)` (0x5020dba2: F 0x9bf00000, S 0x9bb00000), and LENS_OPEN_ATTACH bytes
//   before attaches the handler at the level of the IRQ's own number, `mov I,d0; mov d0,d1; mov H,a0; call`
//   (0x5020db7a: 3)
// - the DMA word S + 0x20 takes the packet's address as it is, `mov (24,a0),d0; mov d0,(S + 0x20)` (0x5020e7f7), at each
//   of its stores; E143 packs it (board lens dma)
// - the detect pin P: `mov P,d0; call R; mov d0,d1; clr d0; cmp d0,d1; beq; mov 1,d0; exthu d0; ret` (0x5020d814: 77), R
//   the GIO driver's level read with its 20 bytes of stack (0x5000207a). R's class 0 is the first entry of the table it
//   dispatches through, `mov T,a0; mov (d1,a0),a0`, and that reader maps the pin (its first call: the variant's table,
//   at variant 0, as gioPin of facts-controls.mjs reads it) and takes the pin's word from `asl2 d0; mov W,a0; mov
//   (d0,a0),a0; mov (a0),d2; and 16,d2` (0x50002137)
// The same code on E144, E148, E139, E134, E137, E142, E140 and E125 (X), but for the pin: 77 on E144, E148 and E137, 80 on
// E139 and E134, 182 on E142 and E140, 64 on E125. Returns {ssc, irq, dma, detect: {pin, word}, units}, or undefined
// without such an open (the E143 family, whose board has it by hand, and the built-in lenses), without a store of the
// DMA word (the E118 family) or without a pin read of this form (E130 and E133): theirs are not read.
const LENS_OPEN_ATTACH = 0x28, FCS_WORDS = [0x000, 0x068], FCS_SIZE = 0x770;
const PIN_READ = [0x80, 0x14], PIN_TEST = [0x81, 0x00, 0xa1, 0xc8, 0x04, 0x80, 0x01, 0x1c, 0xdf];
const PIN_WORD = [0x54, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x80, 0x78, 0xf8, 0xe2, 0x10];
export function lensPort(img, preload) {
  const { base } = imageBase(img), rule = 'lensPort', D = (o) => h8(0x50000000 + o);
  const at = (v) => { for (const [file, len, dst] of preload) if (v >= dst && v < dst + len) return file + (v - dst); return v - base; };
  // the open: the FCS unit's words, then the controller's
  const opens = [];
  for (let o = img.indexOf(0x00); o >= 0 && o + 25 <= img.length; o = img.indexOf(0x00, o + 1)) {
    if (img[o + 1] !== 0xfc || img[o + 2] !== 0x81 || ![7, 13, 19].every((k) => img[o + k] === 0xfc && img[o + k + 1] === 0x81)) continue;
    const [f, g, s, t] = [3, 9, 15, 21].map((k) => u32(img, o + k));
    if (g - f === FCS_WORDS[1] && t - s === 4 && f >>> 20 === 0x9bf && s >>> 24 === 0x9b) opens.push({ at: o, fcs: f, ssc: s });
  }
  if (!opens.length) return undefined;
  if (opens.length > 1) throw new Error(`${rule}: ${opens.length} opens of the lens serial controller (${opens.map((x) => D(x.at)).join(', ')}), want one`);
  const [{ at: open, fcs, ssc }] = opens, a = open - LENS_OPEN_ATTACH;
  if (!bytesAt(img, a, [0x80, null, 0x81, 0xfc, 0xdc, null, null, null, null, 0xdd])) throw new Error(`${rule}: no attach of the handler at ${D(a)}`);
  // the DMA word's stores
  const stores = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) if (img[o + 1] === 0x81 && bytesAt(img, o + 2, le32(ssc + 0x20))) stores.push(o);
  if (!stores.length) return undefined;
  if (!stores.every((o) => bytesAt(img, o - 3, [0xf8, 0x00, 0x18]))) throw new Error(`${rule}: the DMA word's stores (${stores.map(D).join(', ')}) do not take the packet's address as it is`);
  // the detect pin's read
  const pins = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    if (!bytesAt(img, o + 5, PIN_READ) || !bytesAt(img, o + 7, PIN_TEST)) continue;
    if (img[o - 2] === 0x80) pins.push({ at: o - 2, pin: img[o - 1], read: callAt(img, o).to });
    else if (img[o - 3] === 0x2c) pins.push({ at: o - 3, pin: img[o - 2] | img[o - 1] << 8, read: callAt(img, o).to });
  }
  if (!pins.length) return undefined;
  if (pins.length > 1) throw new Error(`${rule}: ${pins.length} reads of a detect pin (${pins.map((p) => D(p.at)).join(', ')}), want one`);
  const [{ pin, read }] = pins, table = oneAt(img, [0xfc, 0xdc, null, null, null, null, 0xf3], rule, 'class tables of the pin read', read, read + 0x50);
  if (table === null) throw new Error(`${rule}: the pin read ${D(read)} dispatches through no class table`);
  const c0 = u32(img, at(u32(img, table + 2))) - base;
  let map = null;
  for (let k = c0; k < c0 + 0x18 && map === null; k++) map = callAt(img, k)?.to ?? null;
  const words = oneAt(img, PIN_WORD, rule, 'pin words of the class-0 read', c0, c0 + 0x40);
  const variant = map === null ? null : oneAt(img, [0xfc, 0xd2], rule, 'variant tables of the pin map', map, map + 0x20);
  if (words === null || variant === null) throw new Error(`${rule}: the class-0 read ${D(c0)}: ${words === null ? 'no pin words' : 'no pin map'}`);
  const t = at(u32(img, variant + 2)), pairs = at(u32(img, t));
  let mapped = pin;
  for (let i = 0; i < img[t + 4]; i++) if (u32(img, pairs + 8 * i) === pin) { mapped = u32(img, pairs + 8 * i + 4); break; }
  return {
    ssc, irq: img[a + 1], dma: 'address', detect: { pin: mapped, word: u32(img, at(u32(img, words + 3)) + 4 * mapped) },
    units: [{ name: 'fcs', base: fcs, size: FCS_SIZE, words: FCS_WORDS }],
  };
}
