// The rule of an exposure held open (LIVE TIME, LIVE COMP; src/lab/liveshot.mjs S-RELSEQ, docs/model-survey.md finding
// 208): the application's state words and TAKE's two getters that the GUI's running time reads. Asked at the first such
// release (src/fw/rules.mjs ruleOf), so no table of bin/port.mjs holds it. Each form stands once on each of the 19
// bodies but the running time's division, which stands one to four times and calls the same getter each time (X, a scan
// of the expanded images). The addresses in the comments are E143's, D.
// What makes an exposure one of these (src/lab/drive.mjs openExposure) was read by hand, D. E143 0x50ab5d47 is the test
// for BULB (0x50ab5d6d: MODE_SHUTTER -32768), 0x50ab5da4 the one for LIVE TIME (0x50ab5dca: 32767) and, from
// 0x50ab5dfd, for LIVE COMP (0x50ab5e02: -32767); all three ask MODE_EXPOSE for 6. Further conditions: BULB and LIVE
// TIME want the setting 433 not 0 (0x50ab5d76, 0x50ab5dd1; 434 on E130 and E145), the function state 3 not 1 and
// 0x50ab5801 not 2, 3 or 4. LIVE COMP is held open where MODE_NR (setting 35) is 0 (0x50ab5e0a, E130 0x506ec869, E145
// 0x506a3ce4), and otherwise only once it is prepared, the function state below. E130 0x506ec7a6 (BULB) and 0x506ec7fa,
// where 210 is LIVE TIME and 204 and 209 are LIVE COMP too, and its table at 0x5070d30e has 58 as BULB. E145 0x506a3c3b
// (BULB) and 0x506a3c8f, where 200 alone is LIVE COMP.
// Two more places of E143 that src/lab/liveshot.mjs refers to: 0x50ab4c5a refuses a setting's change while attribute
// word 0 has bit 1, and 0x503bb3d9 looks MODE_COMPOSITE_TIME's nominal time up in a table.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesAt, callAt, findBytes, isRet, le32, loadAt } from './facts-scan.mjs';
import { cbsIds } from './facts-ui.mjs';

const D = (o) => h8(0x50000000 + o), any = (n) => Array(n).fill(null), CALL = [0xdd, ...any(6)];
const LIVE_BITS = 0x10000004, SPAN = 0x60, INFO_SPAN = 0x240;
export const LIVE_CBS = ['UPDATE_LIVEBULB', 'NR_EXPOSE', 'NR_UPDATE', 'END_NR_EXPOSE'];
// - isLiveBulbShooting (0x50ade46c): `mov 1,d0; call ATTR; btst LIVE_BITS,d0; beq; clr d0; call ATTR; btst 256,d0; bne;
//   call BULB; cmp 1,d0; beq; call TIME; cmp 1,d0; bne; mov d0,d2; mov d2,d0; ret`: the application's attribute word 1
//   has a live bit and word 0 not 256. ATTR (0x50ab5716) indexes the words at `mov attrs,a0` (0x62af6d00).
const ONE_OF = [...CALL, 0xa0, 1];
const SHOOTING = [0x80, 1, ...CALL, 0xfc, 0xec, ...le32(LIVE_BITS), 0xc8, null, 0x88, ...CALL, 0xfa, 0xec, 0, 1,
  0xc9, null, ...ONE_OF, 0xc8, null, ...ONE_OF, 0xc9, null, 0x82, 0x88, 0xdf];
// - getDarkFrameState (0x50ad99e0): `mov N,d0; call FUNCS; cmp 1,d0; beq +3; clr d0; mov d0,(a2); mov imm32,d0`:
//   whether LIVE COMP is prepared is the function state N (18, 19 on the bodies before E148), in the words at `mov
//   funcs,a0` of FUNCS (0x50ab5780; 0x6035eb68).
const READY = [0x80, null, ...CALL, 0xa0, 1, 0xc8, 3, 0, null, 0xfc, 0xcc];
// - getLiveBulbInfo (0x50ada711) divides the running time by 1000 and 60000, `mov 1000,d3; mov d2,mdr; ..; mov
//   60000,d1`, after its call of TAKE's getter api_rec_Get_Bulb_Exp_Time (0x50414868), the last one before it;
//   api_rec_Get_Bulb_Lv_Count (0x504148a2), which it calls too, is the function right after that one.
const DIVISION = [0x2f, 0xe8, 0x03, 0xf2, null, 0x8a, 0x3c], MINUTE = [0xfc, 0xcd, 0x60, 0xea, 0, 0];

function one(list, what) {
  const vals = [...new Set(list)];
  const seen = vals.map(D).join(', ') || 'none';
  if (vals.length !== 1) throw new Error(`liveBulb: ${vals.length} ${what} (${seen}), want one`);
  return vals[0];
}
// the table a getter indexes: its first `mov imm32,a0`
function tableOf(img, fn, what) {
  for (let p = fn; p < fn + SPAN && !isRet(img, p); p += insnLength(img[p], img[p + 1])) {
    if (img[p] === 0xfc && img[p + 1] === 0xdc) return loadAt(img, p);
  }
  throw new Error(`liveBulb: ${what} ${D(fn)} loads no table`);
}
// the last call d32 of the 24 bytes before p, to within the image; -1 for none
function lastCall(img, p) {
  for (let q = p - 7; q > p - 24; q--) {
    const c = img[q] === 0xdd ? callAt(img, q) : null;
    if (c && c.to > 0 && c.to < img.length) return c.to;
  }
  return -1;
}
// whether a call d32 of `to` stands within INFO_SPAN of p
function calledNear(img, p, to) {
  for (let q = p - INFO_SPAN; q < p + INFO_SPAN; q++) if (img[q] === 0xdd && callAt(img, q)?.to === to) return true;
  return false;
}

// {attrs, funcs: the tables' run-time addresses, ready: N, time, count: the getters (disassembly notation), cbs: the
// ids of LIVE_CBS}; throws for a form that is not held or whose places differ
export function liveBulb(img) {
  const live = one(findBytes(img, SHOOTING), "places of isLiveBulbShooting's tests");
  const attrs = tableOf(img, callAt(img, live + 2).to, 'the attributes\' getter');
  const dark = one(findBytes(img, READY), "places of getDarkFrameState's ready test");
  const funcs = tableOf(img, callAt(img, dark + 2).to, 'the function states\' getter');
  const minute = (p) => findBytes(img.subarray(p, p + DIVISION.length + 32), MINUTE).length > 0;
  const divisions = findBytes(img, DIVISION).filter(minute);
  const time = one(divisions.map((p) => lastCall(img, p)), 'getters of the running time');
  let count = time;
  while (count < time + SPAN && !isRet(img, count)) count += insnLength(img[count], img[count + 1]);
  count += 3;
  const like = bytesAt(img, count, [0x80, img[time + 1]]);
  if (!like) throw new Error(`liveBulb: no getter like ${D(time)} at ${D(count)}`);
  const called = divisions.every((p) => calledNear(img, p, count));
  if (!called) throw new Error(`liveBulb: getLiveBulbInfo does not call ${D(count)}`);
  const cbs = cbsIds(img, LIVE_CBS);
  return { attrs, funcs, ready: img[dark + 1], time: 0x50000000 + time, count: 0x50000000 + count, cbs };
}
