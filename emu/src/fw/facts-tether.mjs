// The rules of the picture and the live view a computer gets over USB (PTP's RAW/Control; src/lab/rec.mjs S-RECREQ,
// src/lab/ptpview.mjs S-HOSTVIEW; docs/hle-gaps/4.10.md 4.10.14). E143, E146 and E147 have the forms; a body without
// them is refused by name. Asked when a test installs a PTP host (src/lab/play.mjs ptp_host_install), so no table of
// bin/port.mjs holds them. The addresses in the comments are E143's, D.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, isRet, oneAt } from './facts-scan.mjs';

const D = (o) => h8(0x50000000 + o), any = (n) => Array(n).fill(null), CALL = [0xdd, ...any(6)];
const u16 = (b, o) => b[o] | b[o + 1] << 8;
function allAt(img, pat) {
  const at = [];
  for (let o = img.indexOf(pat[0]); o >= 0 && o + pat.length <= img.length; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) at.push(o);
  return at;
}
const same = (list, rule, what) => {
  const vals = [...new Set(list)];
  if (vals.length !== 1) throw new Error(`${rule}: ${vals.length} ${what} (${vals.map((v) => h8(v)).join(', ') || 'none'}), want one`);
  return vals[0];
};

// Where a picture under the PC's shooting control goes, and how REC_FILE hands it to the host:
// - JudgeSeqAtt takes the destination only under the control: `or 1024,d2; mov 1,d0; call; mov S,d0; call; cmp 2,d0`
//   (0x50c8e1f5; S 689, property D0DC's setting), after its test of the control's setting, `mov C,d0; call; cmp v,d0;
//   beq` for each value, or `cmp 2,d0; bne` for 2 alone (0x50c8e1e7; C 3008; E146 0x50c9c985 takes 2 and 6 there, and 4
//   to another branch past the `or`, which is not this control's). Returned as control {id, values} and setting.
// - api_rec's still request sets bit 2 of the block's RecordDevice for recOption 0x1000: `btst 4096,d0; beq; mov
//   (sp),a0; add N,a0; movhu (a0),d0; or 4,d0; movhu d0,(a0)` (0x504173ab, N 82; its sibling at 0x504179ac the same).
//   Returned as device_at.
// - The transfer (0x518851e8): the one function the three places that log 0x1e08b003 (0x50551fa4, 0x505521a1,
//   0x505528b6) call with d0 1 before it, d1 the kind.
// - The kind-2 answer's wait: the receive whose failure is 0x1e08b004 (its call 0x50552565, `cmp 0,d0; beq` after it).
const LOG = (code) => [0xfc, 0xcd, code & 0xff, code >>> 8 & 0xff, code >>> 16 & 0xff, code >>> 24], SENT_SPAN = 0xa0, WAIT_SPAN = 0x20, TEST_SPAN = 0x40;
const T_FAILED = 0x1e08b003, T_NO_ANSWER = 0x1e08b004;
export function hostRecord(img) {
  const rule = 'hostRecord', judge = oneAt(img, [0xfa, 0xe6, 0x00, 0x04, 0x80, 0x01, ...CALL, 0x2c, null, null, ...CALL, 0xa0, 0x02], rule, "readers of the PC control's destination");
  if (judge === null) throw new Error(`${rule}: no reader of the PC control's destination`);
  const tests = [];
  for (let o = judge - TEST_SPAN; o < judge; o++) if (bytesAt(img, o, [0x2c, null, null, ...CALL, 0xa0, 0x02])) tests.push(o);
  if (tests.length !== 1) throw new Error(`${rule}: ${tests.length} tests of the control's setting before ${D(judge)}, want one`);
  let p = tests[0] + 10;
  const values = [];
  if (img[p + 2] === 0xc9) values.push(img[p + 1]);                                 // bne: past it, the control
  else for (; img[p] === 0xa0 && img[p + 2] === 0xc8; p += 4) if (p + 2 + img[p + 3] <= judge) values.push(img[p + 1]);
  if (!values.includes(2)) throw new Error(`${rule}: the test at ${D(tests[0])} does not lead 2 to ${D(judge)}`);
  const device_at = same(allAt(img, [0xfa, 0xec, 0x00, 0x10, 0xc8, null, 0x5c, null, 0x20, null, 0xf0, 0x60, 0xf8, 0xe4, 0x04, 0xf0, 0x70]).map((o) => img[o + 9]), rule, 'offsets of RecordDevice in the still request');
  const logs = allAt(img, LOG(T_FAILED)), called = logs.map((o) => {
    const to = new Set();
    for (let k = o - SENT_SPAN; k < o; k++) if (callAt(img, k)?.len === 7 && (bytesAt(img, k - 2, [0x80, 0x01]) || bytesAt(img, k - 3, [0x80, 0x01, 0x81]))) to.add(callAt(img, k).to);
    return to;
  });
  if (logs.length !== 3) throw new Error(`${rule}: ${logs.length} places log ${h8(T_FAILED)}, want three`);
  const transfer = same([...called[0]].filter((t) => called.every((c) => c.has(t))), rule, 'transfers to the host');
  const no = oneAt(img, LOG(T_NO_ANSWER), rule, `places that log ${h8(T_NO_ANSWER)}`), waits = [];
  for (let k = no - WAIT_SPAN; no !== null && k < no; k++) { const c = callAt(img, k); if (c && bytesAt(img, k + c.len, [0xa0, 0x00, 0xc8])) waits.push(k); }
  const wait = same(waits, rule, "waits for the host's answer");
  return { control: { id: u16(img, tests[0] + 1), values }, setting: u16(img, judge + 14), device_at, transfer: 0x50000000 + transfer, wait: 0x50000000 + wait };
}

// The live view's buffers for the host and its picture's size:
// - `free` (0x51885045: no argument) gives the buffer of the first of three records of 40 bytes whose state is 2, or
//   0: `movhu (lock),d0; clr d2; exth d0; call; clr d0; clr d1; setlb; exthu d0; mulu 40,d0; mov d0,a0; add table,a0`
//   and `movhu (a0),d0; cmp 2,d0; bne; mov (4,a0),d2`.
// - `publish` (0x51885082: d0 the buffer, d1 the size, a0 the publisher's record or 0) is the function after it, which
//   names the same table twice.
// - The size is a setting (618): D06D's setter (0x5188b99c) turns the property's value, width in the high half and
//   height in the low, into it: five `cmp value,d1; beq` (from 0x5188b9f8), then `mov n,d0` for each (`clr d0` 0, and
//   on E143 `mov d3,d0`, d3 being 1 there), and `cmp 0,d2; bne; mov 618,d1`. Returned as {id, sizes: [w, h] by value}.
const FREE = [0xfc, 0xac, ...any(4), 0x08, 0x18, 0xcd, ...any(4), 0x00, 0x04, 0xdb, 0x1c, 0xf9, 0x14, 40, 0xf1, 0xe0, 0xfc, 0xd0], FREE_TABLE = FREE.length;
const FREE_TAKE = [0xf0, 0x60, 0xa0, 0x02, 0xc9, null, 0xf8, 0x08, 0x04], PUBLISH_SPAN = 0xc0, SIZES = 5, SIZE_SPAN = 0x40;
export function hostView(img) {
  const rule = 'hostView', free = oneAt(img, FREE, rule, "takers of the host's live view buffer");
  if (free === null || !bytesAt(img, free + FREE_TABLE + 4, FREE_TAKE)) throw new Error(`${rule}: no taker of the host's live view buffer`);
  let p = free;
  while (!isRet(img, p)) p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
  const publish = p + 3, table = [...img.subarray(free + FREE_TABLE, free + FREE_TABLE + 4)];
  let uses = 0;
  for (let k = publish; k < publish + PUBLISH_SPAN; k++) if (img[k] === 0xfc && (img[k + 1] === 0xd0 || img[k + 1] === 0xdc) && bytesAt(img, k + 2, table)) uses += 1;
  if (uses !== 2) throw new Error(`${rule}: the function at ${D(publish)} names the buffers' table ${uses} times, want twice`);
  // (800 x 600 is the first of the five values)
  const o = oneAt(img, [0xfc, 0xc9, 0x58, 0x02, 0x20, 0x03, 0xc8, null, 0xfc, 0xc9], rule, "setters of the live view's size");
  if (o === null) throw new Error(`${rule}: no setter of the live view's size`);
  const sizes = Array(SIZES).fill(null);
  let q = o, moved = null;
  for (let k = 0; k < SIZES; k++, q += 8) {
    if (!bytesAt(img, q, [0xfc, 0xc9, null, null, null, null, 0xc8])) throw new Error(`${rule}: ${D(q)} is not a size's test`);
    const v = u32(img, q + 2), to = q + 6 + img[q + 7], wh = [v >>> 16, v & 0xffff];
    if (img[to] === 0x8c && moved === null) moved = wh;                              // `mov d3,d0`: the value left over
    else {
      const n = img[to] === 0x80 ? img[to + 1] : img[to] === 0x00 ? 0 : -1;
      if (n < 0 || n >= SIZES || sizes[n]) throw new Error(`${rule}: ${wh.join(' x ')} leads to ${D(to)}, not a value of the setting`);
      sizes[n] = wh;
    }
  }
  if (moved) sizes[sizes.indexOf(null)] = moved;
  const ids = [];
  for (let k = q; k < q + SIZE_SPAN; k++) if (bytesAt(img, k, [0xaa, 0x00, 0xc9, null, 0x2d, null, null, 0xfc, 0x85])) ids.push(u16(img, k + 5));
  return { free: 0x50000000 + free, publish: 0x50000000 + publish, size: { id: same(ids, rule, "settings of the live view's size"), sizes } };
}
