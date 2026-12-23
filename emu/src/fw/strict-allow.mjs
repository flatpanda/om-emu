// The strict mode's allowlist (src/lab/strict.mjs): stock firmware's own sites of the strict classes, so that --strict
// reports only sites a modification adds. An entry: kind (a strict class), at [lo, hi) the accessing instructions' pcs
// in the code notation (0x50000000 + block offset), addr [lo, hi) the run-time addresses accessed (cached view) or
// addrs [[lo, hi)] several, in address order, why; at or addr absent: any. A site whose instruction lies on bytes a
// patch changed is never allowed, and a stock site no session reaches still reports.
//
// Two of the three kinds of stock site are read from the stock image by rule (stockRules, src/fw/facts.mjs), on every
// body; the third, a body's own few member stores, is a list by hand (STRICT_ALLOW):
//   the palette setter  (paletteSetter: E143 0x510bb065, one function on the 16 E143- and E144-family bodies) writes a
//                       colour into an OSD palette, and the palettes lie in a section of the block. Allowed for its one
//                       store instruction and only into the palettes' words its table names: called with an index past
//                       them, or with its table changed by a patch, it reports
//   in-place `.data`    (inPlaceData: the E143 family, whose reset head copies its three `.data` pieces in place)
//                       allowed by address: 4,434 store sites on E143, 4,726 on E146 and 4,810 on E147 met by the stock
//                       sessions (X, 2026-11-22/23), from the boot's first instructions on; the second piece is written
//                       by section 8's code, which runs where CPU 1 is native: 10 sites (E143 0x51669b12, 0x51787a7a,
//                       0x516c6a35, 0x516c9671/8f/b8/da, 0x51679633, 0x51680166, 0x5168c0f1, X, 2026-12-03; the same
//                       at E146's and E147's places, X, 2026-12-23). Its statics (I: words naming the piece, a byte
//                       scan of the block, X: 1,308 in section 8 on E143 and E146 and 1,309 on E147, against at most
//                       61, 12 and 12 in any other section)
// The E118 family needs neither: its `.data` and .bss lie in the padding at the block's end, which is no image
// (src/lab/strict.mjs strictRanges).
//
// The stock sessions (emu/test/test_strict.mjs STOCK_SESSIONS and MORE_SESSIONS) met, with nothing allowed (X):
//   misaligned     none: the CPU core faults every misaligned access and the session stops (strict or not), so a
//                  stock session that passes has none on its path
//   image-store    the two rules' sites, and E139's member stores below
//   init-read      none
//   unloaded-read  none on E143, E146 and E147 in the loaded-ranges mode
import { paletteSetter, inPlaceData } from './facts.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const STRICT_ALLOW = {
  E139: [
    { kind: 'image-store', at: [0x50e9869e, 0x50e986a1], why: '`mov a1,(20,a0)`: word +1284 of the object at (12,sp) into +20 of the object its +1280 names (0x6128460c, a static object in the image; the menu walk)' },
    { kind: 'image-store', at: [0x50e997c4, 0x50e997c7], why: '`movhu d0,(34,a0)`: 196 into +34 of the object d3 names (0x61282fdc, a static object in the image whose words point to 0x612775dc) when its owner\'s +1278 is 67 and the id is 10003 (the menu walk)' },
    { kind: 'image-store', at: [0x50e997db, 0x50e997de], why: '`movhu d0,(32,a0)`: 4 (or 0) into +32 of the same object 0x61282fdc (the menu walk)' },
  ],
};

// The entries the rules read from a stock run-time image (the overlay's stock image beside a patch, src/lab/strict.mjs
// arm), kept per image
const RULES = new WeakMap();
export function stockRules(img) {
  if (RULES.has(img)) return RULES.get(img);
  const out = inPlaceData(img).map((c) => ({ kind: 'image-store', addr: [c.start, c.end],
    why: `the reset head's copy at ${h8(c.at)} puts ${h8(c.start)}..${h8(c.end)} in place, past section 1: the block's own .data` }));
  const p = paletteSetter(img);
  if (p !== null) {
    out.push({ kind: 'image-store', at: [p.store, p.store + 2], addrs: p.palettes,
      why: `the palette setter ${h8(p.at)}: a colour into one of the ${p.palettes.length} OSD palettes the table ${h8(p.table)} names` });
  }
  RULES.set(img, out);
  return out;
}
