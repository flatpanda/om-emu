// The strict mode's allowlist (src/lab/strict.mjs): stock firmware's own sites of the strict classes, so that --strict
// reports only sites a modification adds. An entry: kind (a strict class), at [lo, hi) the accessing instructions' pcs
// in the code notation (0x50000000 + block offset), addr [lo, hi) the run-time addresses accessed (cached view) or
// addrs [[lo, hi)] several, in address order, why; at or addr absent: any. A site whose instruction lies on bytes a
// patch changed is never allowed, and a stock site no session reaches still reports.
//
// The stock sites are read from the stock image by rule (stockRules, src/fw/facts.mjs), on every body; STRICT_ALLOW is
// the place for a site no rule reads:
//   the palette setter  (paletteSetter: E143 0x510bb065, one function on the 16 E143- and E144-family bodies) writes a
//                       colour into an OSD palette, and the palettes lie in a section of the block. Allowed for its one
//                       store instruction and only into the palettes' words its table names: called with an index past
//                       them, or with its table changed by a patch, it reports
//   a page's list       (pageItem: E139 0x50e997b7, nine E144-family bodies; E145 0x50dd5860, E129 and E132, which only
//                       clear) opening one menu page sets or clears one item of its static list, and on three bodies
//                       the list's word in the page's row. Allowed for those three or two (two) store instructions,
//                       each into that item (that word) alone
//   in-place `.data`    (inPlaceData: the E143 family, whose reset head copies its three `.data` pieces in place)
//                       allowed by address: 4,434 store sites on E143, 4,726 on E146 and 4,810 on E147 met by the stock
//                       sessions (X, 2026-11-22/23), from the boot's first instructions on; the second piece is written
//                       by section 8's code, which runs where CPU 1 is native: 10 sites (E143 0x51669b12, 0x51787a7a,
//                       0x516c6a35, 0x516c9671/8f/b8/da, 0x51679633, 0x51680166, 0x5168c0f1, X, 2026-12-03; the same
//                       at E146's and E147's places, X, 2026-12-23). Its statics (I: words naming the piece, a byte
//                       scan of the block, X: 1,308 in section 8 on E143 and E146 and 1,309 on E147, against at most
//                       61, 12 and 12 in any other section)
//   the start's hold    (startHold: E143 0x5004087a, all 19 bodies) a table filled with the kernel's lock held. The
//                       holds of the first stock session, as src/core/irqhold.mjs estimates them: this one 6.2 ms on
//                       E143, 6.3 ms on E147 and 1.2 to 1.3 ms on E148, E144 and E139; every other one at most 0.14 ms
//                       on E143 and below 0.06 ms on E148, E144 and E139 (X, 2026-12-24). `at` is where the lock's
//                       release returns to
// The E118 family needs neither of the first three: its `.data` and .bss lie in the padding at the block's end, which is no image
// (src/lab/strict.mjs strictRanges).
//
// The stock sessions (emu/test/test_strict.mjs STOCK_SESSIONS and MORE_SESSIONS) met, with nothing allowed (X):
//   misaligned     none: the CPU core faults every misaligned access and the session stops (strict or not), so a
//                  stock session that passes has none on its path
//   image-store    the rules' sites alone
//   init-read      none
//   unloaded-read  none on E143, E146 and E147 in the loaded-ranges mode
import { paletteSetter, pageItem, inPlaceData, startHold } from './facts-ui.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

// by hand, per model: none (E139's three member stores, met on 2026-11-23, are pageItem's since 2026-12-23)
export const STRICT_ALLOW = {};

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
  const q = pageItem(img), site = (at, len, addrs, why) => out.push({ kind: 'image-store', at: [at, at + len], addrs, why });
  if (q !== null) {
    for (const at of q.items.stores) site(at, 3, q.items.ranges, `menu page ${q.id}'s opening (${h8(q.at)}) edits item 4 of its static list`);
    for (const at of q.rows?.stores ?? []) site(at, 3, q.rows.ranges, `menu page ${q.id}'s opening points its static row at another list, or back`);
  }
  const held = startHold(img);
  if (held !== null) out.push({ kind: 'irq-held', at: [held, held + 1], why: 'the start clears and fills an 8 KiB table with the lock held' });
  RULES.set(img, out);
  return out;
}
