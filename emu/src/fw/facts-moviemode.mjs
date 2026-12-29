// The rules for the recorder's other movie modes: high speed, S&Q, OM-Log (docs/hle-gaps/4.8.md 4.8.62).
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, imageBase } from './facts-scan.mjs';

// EXP's choice of a movie frame's code, the +4 of the record TAKE_MOV hands to MVR (src/lab/mvrec.mjs frame_code_of).
// D, E143 0x50569e76 (E146 0x50549145, E147 0x50559067), for a movie group (bit 11 of the group word). a2 is the frame's
// settings: +3 the codec (1 H.265), +10 the size, +11 the movie mode (8 high speed), +33 and +34 the picture mode's
// switch and value, RAW the switch of RAW over HDMI (+48; E147 +50):
//   btst 2048,d3; bne; jmp; movbu (11,a2),d1; cmp 8,d1; bne       high speed: the row 0 in standby, 1 in a recording
//     cmp 1,(3,a2) -> add HIGH_HQ,a1, else add HIGH,a1
//   movbu (10,a2),d2 .. btst 2,d0 .. `cmp SIZE,d2; beq`           the row by the size: 3, 5 and 6 -> 1; 8 -> 2; 9 -> 3 (row
//                                                                 0 with bit 1 of the flags, the magnified frame)
//     cmp 1,(RAW,a2) -> RAW_T; cmp 1,(3,a2) -> HQ; cmp 1,(33,a2) and (34,a2) one of LOGS -> HQ; else PLAIN
// Each table has rows of 16 bytes, {u32 code, u16 rate, ..}; a rate of 0 is the packet's own. LOGS is 255 on E143 and
// E146, 255, 252 and 251 on E147. Returns {at, raw_at, logs, rows: {size: row}, plain, hq, raw, high, high_hq}, a table as
// its rows' [code, rate]; null where no such function is; throws on two, or where one is not in this form
const CODES_HEAD = [0xfa, 0xef, 0x00, 0x08, 0xc9, 0x05, 0xcc, null, null, 0xf8, 0x46, 0x0b, 0xa5, 0x08, 0xc9];
const CODES_SPAN = 0x130, CODES_ROW = 16, HIGH_ROWS = 2, SIZE_ROWS = 4;
const CODES_TABLE = [0xfc, 0xd1], CODES_TEST = [0xf8, 0x42];
export function frameCodes(img) {
  const { base } = imageBase(img), found = [], D = (o) => h8(0x50000000 + o);
  for (let p = img.indexOf(CODES_HEAD[0]); p >= 0; p = img.indexOf(CODES_HEAD[0], p + 1)) {
    if (bytesAt(img, p, CODES_HEAD)) found.push(p);
  }
  if (!found.length) return null;
  if (found.length > 1) throw new Error(`frameCodes: ${found.length} places (${found.map(D).join(', ')}), want one`);
  const [at] = found, no = (why) => { throw new Error(`frameCodes: the function at ${D(at)}: ${why}`); };
  const tables = [], tests = [], logs = [], sizes = [];
  for (let p = at + CODES_HEAD.length; p < at + CODES_SPAN && tables.length < 6; p++) {
    if (bytesAt(img, p, CODES_TABLE)) { tables.push(u32(img, p + 2) - base); p += 5; continue; }
    if (bytesAt(img, p, CODES_TEST)) {                                                          // movbu (n,a2),d0; [extbu d1;] cmp 1,d0
      const q = p + 3 + (img[p + 3] === 0x15 ? 1 : 0);
      if (bytesAt(img, q, [0xa0, 0x01, 0xc9])) { tests.push(img[p + 2]); p = q + 2; continue; }
    }
    if (bytesAt(img, p, [0xfa, 0xc8, null, 0x00])) { logs.push(img[p + 2]); p += 3; continue; }  // cmp imm16,d0
    if (bytesAt(img, p, [0xaa, null, 0xc8])) { sizes.push(img[p + 1]); p += 3; }                  // cmp imm8,d2; beq
  }
  // (3: the high speed's codec; then RAW, the codec again, the picture mode's switch)
  if (tables.length !== 6 || tests.length !== 4 || tests[0] !== 3 || tests[2] !== 3 || tests[3] !== 33) {
    no(`${tables.length} tables, the tests of +${tests.join(', +')}`);
  }
  if (sizes.join() !== '3,5,6,8,9' || !logs.length) no(`the sizes ${sizes}, the picture kinds ${logs}`);
  const [high_hq, high, raw, hq, log, plain] = tables;
  if (log !== hq) no(`OM-Log's table is ${h8(log + base)}, H.265's ${h8(hq + base)}`);
  const read = (o, n) => Array.from({ length: n }, (_, k) => [u32(img, o + CODES_ROW * k), u32(img, o + CODES_ROW * k + 4)]);
  return { at: 0x50000000 + at, raw_at: tests[1], logs, rows: { 3: 1, 5: 1, 6: 1, 8: 2, 9: 3 }, plain: read(plain, SIZE_ROWS),
    hq: read(hq, SIZE_ROWS), raw: read(raw, SIZE_ROWS), high: read(high, HIGH_ROWS), high_hq: read(high_hq, HIGH_ROWS) };
}

// Where a movie frame's record has its codec (1 H.265): MVR's last image stage takes it for the colour space, `add AT,a2;
// movbu (a2),d0; movbu (a0),d1; mov d0,a0; mov 1,d0; call` (D: E143 0x5045e714, 700; E146 0x504530c5 and E147 0x50461815,
// 712). TAKE_MOV puts it there from the frame's settings +92 (E143 0x506dbbe3). Returns the offset; null where there is
// no such place; throws on two
const CODEC_USE = [0xfa, 0xd2, null, null, 0xf0, 0x42, 0xf0, 0x44, 0xf1, 0xe0, 0x80, 0x01, 0xdd];
export function frameCodec(img) {
  const found = [];
  for (let p = img.indexOf(CODEC_USE[0]); p >= 0; p = img.indexOf(CODEC_USE[0], p + 1)) if (bytesAt(img, p, CODEC_USE)) found.push(p);
  if (found.length > 1) throw new Error(`frameCodec: ${found.length} places (${found.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return found.length ? img[found[0] + 2] | img[found[0] + 3] << 8 : null;
}
