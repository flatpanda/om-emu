// The decoder of the image engine's DSP programs on E143, E146 and E147 (docs/hle-gaps/4.6.md 4.6.41): the core behind
// 0x9d000000 + (channel << 23), whose programs are the items of the NAND's resource type 0x8007. No program word and no
// table of one is here: the words come from the user's own firmware (src/fw/dspprog.mjs).
//
// A program is a list of bundles of 256 bits, little endian, with six slots; bundle n is at byte 32 n. Evidence: X, every
// bundle of the programs of the jobs 2 to 16 and 18 to 20 splits so with every bit of it known, and those of 2, 8 to 16, 18 and
// 19 give what their reading says (test_ndsp.mjs, test_dspjobs.mjs); D, what the code round an operation admits; I,
// inference. The programs of the jobs 0, 1 and 17 have operations without a row here (bin/ndsp.mjs lists them; 4.6.43).
//
//   slot  bits      reads     empty
//   A     0..47     112..127  op 0x40       op[47:40] m[39] dst[38:32] s1[31:28] s2[27:24] s3[23:20] s4[19:16] imm[15:0]
//   B     48..95    96..111   op 0x40       as A
//   C     96..139   80..95    op 0x40       op[43:36] dst[35:29] s1[28:25] s2[24:21] s3[20:17] s4[16:13] ext[12:0]
//   D     140..175  64..79    op 0x40       op[35:28] dst[27:21] s1[20:17] s2[16:13] s3[12:9] ext[8:0]
//   E     176..215  32..63    op 0x40, q 0  op[39:32] q[31:30] and 30 bits by the operation's form
//   F     216..255  0..31     op 0x40, q 0  as E
//
// A destination is any of the 128 registers of its file (scalars s0..s127 of 32 bits, vectors v0..v127 of 32 lanes of 16
// bits), a source only one of the slot's own bank. A mask is a scalar, one bit a lane. A bit that an operation's form does
// not name must be 0: another value, an operation without a row or a target outside the program is refused by name with
// the program's address (NdspRefused), as a meaning that nothing shows is not guessed.
import { hexDigits } from '../../util/hex.mjs';

export class NdspRefused extends Error { constructor(what) { super(`unported: the DSP's ${what}`); this.name = 'NdspRefused'; } }

export const BUNDLE = 32, SLOTS = 'ABCDEF';
export const BANK = { A: 112, B: 96, C: 80, D: 64, E: 32, F: 0 };
const NOP = 0x40;

// The forms' words, what a form reads from the bits under the destination. Of the slots A and B:
//   v1 v2      a vector of s1, s2          s3 s4   a scalar of s3, s4
//   i32 h16 i16  an immediate: all 32 bits; the upper half; the lower half, signed
//   sh6        the lower half's bits 15..10, a shift             n4  s4 as a number, a shift
//   n7         the lower half's bits 7..1, a shift               v8  a vector of the lower half's bits 8..5
//   m8         a scalar of the bits 8..5, the mask or the condition of a selection
//   k9         its bits 14..9: the scalar 64 + n that gets the carries        x9  the same field, a result nothing shows (*)
//   u4         s4, with nothing that shows a meaning (*)    l14 m14  two signed numbers of 14 bits, the bits 27..14 and 13..0
// Of C: v1 v2, s3 s4; h7 ext[12:6], the vector of a second result (0: none, I); mac, the accumulating multiply's own
// split (macFields). Of D: v1 v2 s3; h16 the 16 bits 20..5; m8 the mask of ext[8:5]. n5 a lane's number (C ext[12:8], D ext[4:0]). Of E and F: s1 s2; i16; n13
// the bits 12..0, a modulus; m5 a scalar of the bits 12..8, a condition or a modulus; v1 the vector of bits 17..15.
// (*) fields known without a meaning: x9's scalar is marked unknown by a run, and reading it is refused; u4 is ignored.
const FIELD = {
  AB: { v1: [28, 4], v2: [24, 4], s3: [20, 4], s4: [16, 4], n4: [16, 4], u4: [16, 4], i32: [0, 32], h16: [16, 16], i16: [0, 16], sh6: [10, 6], n7: [1, 7], v8: [5, 4], m8: [5, 4], k9: [9, 6], x9: [9, 6], l14: [14, 14], m14: [0, 14] },
  C: { v1: [25, 4], v2: [21, 4], s3: [17, 4], s4: [13, 4], h7: [6, 7], n5: [8, 5], mac: [0, 36] },
  D: { v1: [17, 4], v2: [13, 4], s3: [9, 4], h16: [5, 16], m8: [5, 4], n5: [0, 5] },
  EF: { s1: [18, 5], s2: [13, 5], i16: [0, 16], v1: [15, 3], m5: [8, 5], n13: [0, 13] },
};
const BANKED = new Set(['v1', 'v2', 'v8', 's1', 's2', 's3', 's4', 'm8', 'm5']);
export const MASK_BASE = 64;                    // k9, x9: the scalar 64 + n

// Latency: a result can be read the given number of bundles later by another slot and one bundle sooner by its own (X, the
// distance from every write to its next read in the programs; an earlier read gets the register's old value, on which
// the loops the compiler overlapped depend). A load's is 4 for both, a quotient's 7.
const ALU = 2, SUM = 3, MUL = 3, LOAD = 4, DIV = 7;
// [slots, op, m or q (null: either is refused but 0), name, destination, form, latency]
const NARROW = ['vnarrs', 'vnars', 'vnarr', 'vnar'];
const ROWS = [
  // A and B, scalars
  ['AB', 0x00, 0, 'mov', 's', 's3', ALU], ['AB', 0x02, 0, 'const', 's', 'i32', ALU],
  ['B', 0x04, 0, 'abs', 's', 's3', ALU], ['B', 0x04, 1, 'not', 's', 's3', ALU],
  ['B', 0x20, 0, 'add', 's', 's3 s4', ALU], ['B', 0x21, 0, 'sub', 's', 's3 s4', ALU], ['B', 0x22, 0, 'addi', 's', 's3 i16', ALU],
  ['B', 0x24, 0, 'and', 's', 's3 s4', ALU], ['B', 0x24, 1, 'or', 's', 's3 s4', ALU], ['B', 0x25, 0, 'xor', 's', 's3 s4', ALU],
  ['B', 0x26, 0, 'andi', 's', 's3 i16', ALU], ['B', 0x26, 1, 'ori', 's', 's3 i16', ALU], ['B', 0x27, 0, 'xori', 's', 's3 i16', ALU],
  ['B', 0x28, 0, 'max', 's', 's3 s4', ALU], ['B', 0x28, 1, 'min', 's', 's3 s4', ALU], ['B', 0x2a, 0, 'maxi', 's', 's3 i16', ALU], ['B', 0x2a, 1, 'mini', 's', 's3 i16', ALU],
  ['B', 0x2c, 0, 'asr', 's', 's3 s4', ALU], ['B', 0x2c, 1, 'lsr', 's', 's3 s4', ALU], ['B', 0x2d, 0, 'shl', 's', 's3 s4', ALU],
  ['B', 0x2e, 0, 'asri', 's', 's3 sh6', ALU], ['B', 0x2e, 1, 'lsri', 's', 's3 sh6', ALU], ['B', 0x2f, 0, 'shli', 's', 's3 sh6', ALU],
  ['B', 0x30, 0, 'eq', 's', 's3 s4', ALU], ['B', 0x30, 1, 'ne', 's', 's3 s4', ALU], ['B', 0x31, 0, 'lt', 's', 's3 s4', ALU], ['B', 0x31, 1, 'le', 's', 's3 s4', ALU],
  ['B', 0x34, 0, 'eqi', 's', 's3 i16', ALU], ['B', 0x34, 1, 'nei', 's', 's3 i16', ALU], ['B', 0x35, 0, 'lti', 's', 's3 i16', ALU], ['B', 0x35, 1, 'lei', 's', 's3 i16', ALU],
  ['B', 0x38, 0, 'sel', 's', 's3 s4 m8', ALU],
  // A and B, compares of lanes into a mask: equal, not equal, less, less or equal; + 4 with a scalar; m unsigned
  ...['veq', 'vne', 'vlt', 'vle'].flatMap((n, i) => [['A', 0x20], ['B', 0x60]].flatMap(([slot, op]) => (i < 2 ? [0] : [0, 1]).flatMap((m) =>
    [[slot, op + i, m, n + (m ? 'u' : ''), 's', 'v1 v2', ALU], [slot, op + i + 4, m, n + (m ? 'u' : ''), 's', 'v1 s3', ALU]]))),
  // A and B, vectors
  ['ABC', 0x80, 0, 'vmov', 'v', 'v1', ALU], ['D', 0x80, 0, 'vmov', 'v', 'v1', ALU],
  ['AB', 0x81, 0, 'vsign', 'v', 'v1', ALU], ['A', 0x82, 0, 'vclz', 'v', 'v1', ALU], ['B', 0x82, 0, 'vsplat', 'v', 's3', ALU],
  ['B', 0x83, 1, 'vbits', 'v', 's3', ALU], ['B', 0x84, 0, 'vconst', 'v', 'h16', ALU], ['AB', 0x86, 0, 'vabs', 'v', 'v1', ALU], ['AB', 0x86, 1, 'vneg', 'v', 'v1', ALU], ['B', 0x87, 0, 'vnot', 'v', 'v1', ALU],
  ['AB', 0xa0, 0, 'vadd', 'v', 'v1 v2', ALU], ['AB', 0xa1, 0, 'vadds', 'v', 'v1 v2', ALU], ['AB', 0xa1, 1, 'vaddsu', 'v', 'v1 v2', ALU], ['AB', 0xa2, 0, 'vadd', 'v', 'v1 s3', ALU],
  ['AB', 0xa3, 0, 'vadds', 'v', 'v1 s3', ALU], ['AB', 0xa3, 1, 'vaddsu', 'v', 'v1 s3', ALU],
  ['AB', 0xa4, 0, 'vsub', 'v', 'v1 v2', ALU], ['AB', 0xa5, 0, 'vsubs', 'v', 'v1 v2', ALU], ['AB', 0xa6, 0, 'vsub', 'v', 'v1 s3', ALU], ['AB', 0xa7, 0, 'vsubs', 'v', 'v1 s3', ALU],
  ['AB', 0xa5, 1, 'vsubsu', 'v', 'v1 v2', ALU], ['AB', 0xa7, 1, 'vsubsu', 'v', 'v1 s3', ALU], ['AB', 0xa4, 1, 'vdiff', 'v', 'v1 v2', ALU], ['AB', 0xa6, 1, 'vdiff', 'v', 'v1 s3', ALU],
  ['AB', 0xa8, 0, 'vand', 'v', 'v1 v2', ALU], ['AB', 0xa8, 1, 'vor', 'v', 'v1 v2', ALU], ['AB', 0xaa, 0, 'vand', 'v', 'v1 s3', ALU], ['AB', 0xaa, 1, 'vor', 'v', 'v1 s3', ALU],
  ['AB', 0xa9, 0, 'vxor', 'v', 'v1 v2', ALU], ['AB', 0xab, 0, 'vxor', 'v', 'v1 s3', ALU],
  ...['vmax', 'vmin'].flatMap((n, i) => [0, 1].flatMap((m) => [['AB', 0xac + i, m, n + (m ? 'u' : ''), 'v', 'v1 v2', ALU], ['AB', 0xae + i, m, n + (m ? 'u' : ''), 'v', 'v1 s3', ALU]])),
  // A, the median of three signed values: a clip where two of them are limits, in either order
  ['A', 0xb8, 0, 'vmed', 'v', 'v1 v2 v8', ALU], ['A', 0xb9, 0, 'vmed', 'v', 'v1 v2 s4', ALU], ['A', 0xba, 0, 'vmed', 'v', 'v1 v2 i16', ALU],
  ['A', 0xbc, 0, 'vmed', 'v', 'v1 s3 s4', ALU], ['A', 0xbd, 0, 'vmed', 'v', 'v1 s3 i16', ALU], ['A', 0xbe, 0, 'vmed', 'v', 'v1 l14 m14', ALU],
  ['AB', 0xb0, 0, 'vsel', 'v', 'v1 v2 s4', ALU], ['AB', 0xb2, 0, 'vsel', 'v', 'v1 s3 s4', ALU],
  // the whole first vector where a scalar is not 0, else the second one (a scalar in every lane)
  ['AB', 0xb1, 0, 'vpick', 'v', 'v1 v2 s4', ALU], ['AB', 0xb3, 0, 'vpick', 'v', 'v1 s3 s4', ALU],
  // shifts by a scalar, by a number and, of A, by a vector's lanes: right cut off, left, right rounded half up, left
  // saturated; m unsigned
  ...['vasr', 'vshl', 'vasrr', 'vshls'].flatMap((n, i) => (i === 0 || i === 2 ? [0, 1] : [0]).flatMap((m) => [['AB', 0xc0, 's3'], ['AB', 0xc4, 'n4'], ['A', 0xc8, 'v2']].map(([slots, op, by]) =>
    [slots, op + i, m, m ? n.replace('asr', 'lsr') : n, 'v', `v1 ${by} x9`, ALU]))).filter(([slots, op]) => op !== 0xc8 || slots === 'A'),
  ['B', 0xc8, 0, 'vaddl', 'v', 'v1 v2 s3 k9', ALU], ['A', 0xe0, 0, 'vaddh', 'v', 'v1 v2 s3 k9', ALU],
  ['A', 0xe1, 0, 'vaddc', 'v', 'v1 v2 s3 x9', ALU],
  // A, two vectors as 32-bit lanes (s1 the low halves), shifted right into 16 bits: by a scalar, by a number, by a
  // vector's lanes. The low two bits: rounded half up and saturated, cut off and saturated, rounded and wrapped, cut off
  // and wrapped; m unsigned
  ...NARROW.flatMap((n, i) => [0, 1].flatMap((m) => [[0xd0, 's3 x9 u4'], [0xd4, 'n7 x9 u4'], [0xd8, 'v8 x9 u4']].map(([op, by]) => ['A', op + i, m, n + (m ? 'u' : ''), 'v', `v1 v2 ${by}`, ALU]))),
  // C
  ['C', 0x00, 0, 'mov', 's', 's3', ALU], ['C', 0x20, 0, 'mul', 's', 's3 s4', MUL], ['C', 0x24, 0, 'div', 's', 's3 s4', DIV], ['C', 0x26, 0, 'rem', 's', 's3 s4', DIV], ['C', 0x25, 0, 'divu', 's', 's3 s4', DIV], ['C', 0x27, 0, 'remu', 's', 's3 s4', DIV],
  ['C', 0x28, 0, 'vlane', 's', 'v1 s3', ALU], ['C', 0x2c, 0, 'vlane', 's', 'v1 n5', ALU], ['C', 0x29, 0, 'vlaneu', 's', 'v1 s3', ALU], ['C', 0x2d, 0, 'vlaneu', 's', 'v1 n5', ALU],
  ...['vmax', 'vmaxu', 'vmin', 'vminu'].flatMap((n, i) => [['C', 0xa0 + i, 0, n, 'v', 'v1 v2', ALU], ['C', 0xa4 + i, 0, n, 'v', 'v1 s3', ALU]]), ['C', 0x90, 0, 'vput', 'v', 'v1 s3 s4', ALU], ['C', 0x94, 0, 'vput', 'v', 'v1 s3 n5', ALU],
  ...['vzipl', 'vziph', 'veven', 'vodd'].map((n, i) => ['CD', 0xa8 + i, 0, n, 'v', 'v1 v2', ALU]),
  // C's multiplies: the 32-bit product's low half and its high half; bit 0: the second operand is unsigned, bit 1: the
  // first; + 4 with a scalar as the second. e8..ef add the product to three registers of 16 bits each, low to high
  ...['ss', 'su', 'us', 'uu'].flatMap((n, i) => [['C', 0xc0 + i, 0, `vmul${n}`, 'v', 'v1 v2 h7', MUL], ['C', 0xc4 + i, 0, `vmul${n}`, 'v', 'v1 s3 h7', MUL],
    ['C', 0xe8 + i, 0, `vmac${n}`, 'v', 'mac', MUL], ['C', 0xec + i, 0, `vmac${n}`, 'v', 'mac', MUL]]),
  ['C', 0xc9, 0, 'vdivu', 'v', 'v1 v2 h7', DIV],
  // D
  ['D', 0x00, 0, 'mov', 's', 's3', ALU], ['D', 0x08, 0, 'vlane', 's', 'v1 s3', ALU], ['D', 0x0c, 0, 'vlane', 's', 'v1 n5', ALU], ['D', 0x09, 0, 'vlaneu', 's', 'v1 s3', ALU], ['D', 0x0d, 0, 'vlaneu', 's', 'v1 n5', ALU],
  ['D', 0x10, 0, 'vsum10', 's', 'v1', SUM], ['D', 0x11, 0, 'vsum', 's', 'v1', SUM], ['D', 0x18, 0, 'vmost', 's', 'v1', SUM], ['D', 0x1a, 0, 'vleast', 's', 'v1', SUM],
  ['D', 0x84, 0, 'vsplat', 'v', 's3', ALU], ['D', 0x88, 0, 'vconst', 'v', 'h16', ALU],
  ['D', 0x86, 0, 'vmask', 'v', 's3', ALU], ['D', 0x87, 0, 'vbits', 'v', 's3', ALU], ['D', 0x90, 0, 'vperm', 'v', 'v1 v2', ALU],
  ['D', 0x9a, 0, 'vpick', 'v', 'v1 v2 m8', ALU], ['D', 0x9e, 0, 'vpick', 'v', 'v1 s3 m8', ALU],
  ['D', 0xac, 0, 'vput', 'v', 'v1 s3 m8', ALU], ['D', 0xb0, 0, 'vput', 'v', 'v1 s3 n5', ALU], ['D', 0xb4, 0, 'vshift', 'v', 'v1 v2 s3', ALU],
  ['D', 0x98, 0, 'vsel', 'v', 'v1 v2 m8', ALU], ['D', 0x9c, 0, 'vsel', 'v', 'v1 s3 m8', ALU], ['D', 0xa4, 0, 'vramp', 'v', '', ALU], ['D', 0xb8, 0, 'vshift', 'v', 'v1 v2 n5', ALU],
  // E and F
  ...[['EF', 0x80, 0, 'mov', 's', 's1'], ['EF', 0x80, 1, 'abs', 's', 's1'], ['EF', 0x80, 2, 'not', 's', 's1'], ['EF', 0x80, 3, 'neg', 's', 's1'], ['EF', 0x90, 0, 'const', 's', 'i16'], ['EF', 0xa0, 0, 'add', 's', 's1 s2'], ['EF', 0xa0, 1, 'sub', 's', 's1 s2'],
    ['EF', 0xa0, 2, 'asr', 's', 's1 s2'], ['EF', 0xa0, 3, 'lsr', 's', 's1 s2'], ['EF', 0xa1, 0, 'shl', 's', 's1 s2'], ['EF', 0xa5, 2, 'ori', 's', 's1 i16'],
    ['EF', 0xa9, 0, 'ltu', 's', 's1 s2'], ['EF', 0xa9, 2, 'leu', 's', 's1 s2'], ['EF', 0xad, 0, 'ltui', 's', 's1 i16'], ['EF', 0xad, 2, 'leui', 's', 's1 i16'],
    ['EF', 0xb0, 0, 'addmod', 's', 's1 s2 m5'], ['EF', 0xb2, 0, 'addmod', 's', 's1 s2 n13'], ['EF', 0xb6, 0, 'incmod', 's', 's1 n13'],
    ['EF', 0xc0, 2, 'vmask', 'v', 's1'], ['EF', 0xc0, 3, 'vbits', 'v', 's1'],
    ['EF', 0xa1, 1, 'and', 's', 's1 s2'], ['EF', 0xa1, 2, 'or', 's', 's1 s2'], ['EF', 0xa1, 3, 'xor', 's', 's1 s2'],
    ['EF', 0xa4, 0, 'addi', 's', 's1 i16'], ['EF', 0xa4, 2, 'asri', 's', 's1 i16'], ['EF', 0xa4, 3, 'lsri', 's', 's1 i16'],
    ['EF', 0xa5, 0, 'shli', 's', 's1 i16'], ['EF', 0xa5, 1, 'andi', 's', 's1 i16'], ['EF', 0xa5, 3, 'xori', 's', 's1 i16'],
    ...['eq', 'ne', 'lt', 'le'].flatMap((n, q) => [['EF', 0xa8, q, n, 's', 's1 s2'], ['EF', 0xac, q, `${n}i`, 's', 's1 i16']]),
    ['F', 0xb8, 0, 'sel', 's', 's1 s2 m5'], ['EF', 0xc0, 0, 'vsplat', 'v', 's1'], ['EF', 0xc8, 0, 'vconst', 'v', 'i16'], ['EF', 0xd0, 0, 'vmov', 'v', 'v1'], ['EF', 0xd0, 2, 'vsign', 'v', 'v1']].map((r) => [...r, ALU]),
];
// E's and F's memory operations: base[29:25], then a scalar's number [24:18] and a signed offset of 16 bits, or a
// vector's (a load's any [17:11], a store's of the slot's first eight [17:15]) with an index [22:18] in the forms + 2 and
// a signed offset of 11 bits. + 4: the address is the base's, which then steps by the offset. 1e loads one line into two
// vectors, the second one's number in the bits 24..18. The scalars of F and of E are in memories of their own.
const WIDTH = { 0: 'h', 1: 'hu', 2: 'b', 3: 'bu' };
// F's control: [op, q] -> name. Targets are bits 23..8 of the low word, in 16 bytes
const CONTROL = { '40.1': 'nothing', '40.2': 'halt', '50.0': 'jump', '50.1': 'jumpnz', '54.0': 'loop', '54.1': 'ret', '58.0': 'call' };

const TABLE = new Map();
for (const [slots, op, m, name, file, form, lat] of ROWS) for (const s of slots) {
  const g = s === 'A' || s === 'B' ? 'AB' : s === 'E' || s === 'F' ? 'EF' : s, words = form ? form.split(' ') : [];
  let used = 0;
  for (const w of words) { const [at, n] = FIELD[g][w]; used += w === 'mac' ? 0 : (2 ** n - 1) * 2 ** at; }
  TABLE.set(`${s}${op}.${m}`, { name, file, words, used: words.includes('mac') ? null : used, lat, fields: FIELD[g] });
}
export const OPERATIONS = TABLE.size;

const bits = (v, at, n) => Math.floor(v / 2 ** at) % 2 ** n;       // (of a number below 2^53)
const s16 = (v) => v << 16 >> 16, s11 = (v) => v << 21 >> 21;
const at5 = (at) => `0x${hexDigits(at, 5)}`;

// The accumulating multiply's 36 bits (D: the only split in which each result is the register its reader names, job 9's
// product and jobs 8's and 19's chains; X on those): the three results low, high and upper of 6 bits each (64 + n), the three
// accumulators of 3 bits each (80 + n), the two operands
export const macFields = (v) => ({ dst: [bits(v, 30, 6) + 64, bits(v, 24, 6) + 64, bits(v, 18, 6) + 64], acc: [bits(v, 15, 3) + 80, bits(v, 12, 3) + 80, bits(v, 9, 3) + 80],
  a: bits(v, 5, 4) + 80, b: bits(v, 1, 4) + 80, rest: v % 2 });

// the six slots' raw parts of the bundle whose eight words are w[0..7]
function parts(w) {
  return {
    A: { op: w[1] >>> 8 & 255, m: w[1] >>> 7 & 1, d: w[1] & 127, v: w[0] },
    B: { op: w[2] >>> 24, m: w[2] >>> 23 & 1, d: w[2] >>> 16 & 127, v: ((w[2] & 0xffff) << 16 | w[1] >>> 16) >>> 0 },
    C: { op: w[4] >>> 4 & 255, m: 0, d: (w[4] & 15) << 3 | w[3] >>> 29, v: w[3] & 0x1fffffff, raw: (w[4] & 15) * 2 ** 32 + w[3] },
    D: { op: w[5] >>> 8 & 255, m: 0, d: (w[5] & 255) >>> 1, v: ((w[5] & 1) << 20 | w[4] >>> 12) >>> 0 },
    E: { op: w[6] >>> 16 & 255, v: ((w[6] & 0xffff) << 16 | w[5] >>> 16) >>> 0 },
    F: { op: w[7] >>> 24, v: (w[7] << 8 | w[6] >>> 24) >>> 0 },
  };
}

// One slot of the bundle at byte `at` as an operation, null for an empty slot: {slot, name, dst: [file, register] or
// null, dst2 (h7's, or the mac's list), ops: the form's words with their values, lat, ...}. size: the program's bytes, for the targets
function operation(slot, p, at, size) {
  const g = slot === 'E' || slot === 'F', q = g ? p.v >>> 30 : p.m, code = `${slot} ${hexDigits(p.op, 2)}.${q}`;
  const no = (why) => { throw new NdspRefused(`program at ${at5(at)}: ${code} (${hexDigits(p.raw ?? p.v, 8)}): ${why}`); };
  if (p.op === NOP && q === 0) { if (p.v || p.d) no('an empty slot with bits set'); return null; }
  if (g) {
    const base = BANK[slot] + (p.v >>> 25 & 31), k = p.op, step = (k & 4) !== 0;
    if (k <= 0x1f && (k & 7) !== 7) {
      const load = (k & 0x10) !== 0, vec = (k & 8) !== 0;
      if (vec) {
        if (q || (k & 1)) no('a vector access of another form');
        if (k === 0x1e) return { slot, code, name: 'vld', dst: ['v', p.v >>> 11 & 127], dst2: p.v >>> 18 & 127, src: null, base, index: null, off: s11(p.v & 0x7ff), step, lat: LOAD };
        const index = k & 2 ? BANK[slot] + (p.v >>> 18 & 31) : null, reg = load ? p.v >>> 11 & 127 : BANK[slot] + (p.v >>> 15 & 7);
        if ((index === null && (p.v >>> 18 & 127)) || (index !== null && (p.v >>> 23 & 3)) || (!load && (p.v >>> 11 & 15))) no('a vector access with other bits set');
        return { slot, code, name: load ? 'vld' : 'vst', dst: load ? ['v', reg] : null, src: load ? null : reg, base, index, off: s11(p.v & 0x7ff), step, lat: LOAD };
      }
      const reg = p.v >>> 18 & 127, off = s16(p.v & 0xffff);
      if (load && !(k & 2) && !(q && !(k & 1))) return { slot, code, name: k & 1 ? `ld${WIDTH[q]}` : 'ld', dst: ['s', reg], base, off, step, lat: LOAD };
      if (!load && !(k & 3) && (slot === 'F' || q < 3)) {
        if (reg > 31) no('a store of a register outside its bank');
        if (q === 3 && !step) no('a special register written without a step');
        return { slot, code, name: ['st', 'sth', 'stb', 'str'][q], dst: null, src: BANK[slot] + reg, base, off, step, lat: ALU };
      }
      no('no operation known');
    }
    if (slot === 'F' && CONTROL[`${hexDigits(k, 2)}.${q}`]) {
      const name = CONTROL[`${hexDigits(k, 2)}.${q}`], target = (p.v >>> 8 & 0xffff) * 16, has = name !== 'halt' && name !== 'ret' && name !== 'nothing', reg = name === 'jumpnz' || name === 'loop' ? base : null;
      if ((p.v & 255) || (!has && (p.v & 0x3fffffff)) || (p.v >>> 24 & 1) || (reg === null && (p.v >>> 25 & 31))) no('a control operation with other bits set');
      if (has && (target % BUNDLE || target >= size)) no(`the target ${at5(target)} is not a bundle of the program`);
      return { slot, code, name, dst: null, reg, target: has ? target : null, lat: 0 };
    }
    if (slot === 'F' && k === 0x5c && q < 2) {                          // a special register: of a scalar, or of a number in the bits 29..9
      if (q === 0 ? p.v & 0x1ffff00 : p.v & 0x100) no('a special register\'s write with other bits set');
      return { slot, code, name: 'sr', dst: null, sr: p.v & 255, reg: q ? null : base, value: q ? p.v >>> 9 & 0x1fffff : null, lat: 0 };
    }
  }
  const row = TABLE.get(`${slot}${p.op}.${q}`);
  if (!row) no('no operation known');
  const d = g ? p.v >>> 23 & 127 : p.d, v = g ? p.v & 0x7fffff : p.v, o = { slot, code, name: row.name, dst: [row.file, d], dst2: null, lat: row.lat, words: row.words, f: {} };
  if (row.used === null) {
    const m = macFields(p.raw);
    if (m.rest) no('its bit 0 is set');
    return { ...o, dst: ['v', m.dst[0]], mac: m, scalar: (p.op & 4) !== 0 };
  }
  // (a bit outside the form's fields; BigInt-free: the fields are disjoint)
  let left = v;
  for (const w of row.words) { const [a, n] = row.fields[w]; left -= bits(v, a, n) * 2 ** a; o.f[w] = bits(v, a, n) + (BANKED.has(w) ? BANK[slot] : 0); }
  if (left) no(`the bits ${hexDigits(left, 8)} are not of its form`);
  if ('i16' in o.f) o.f.i16 = s16(o.f.i16);
  for (const k of ['l14', 'm14']) if (k in o.f) o.f[k] = o.f[k] << 18 >> 18;
  if ('h7' in o.f) o.dst2 = o.f.h7 || null;
  return o;
}

// The bundle at byte `at` of a program: its operations, F first, as the listing gives them
export function decodeBundle(program, at) {
  const v = new DataView(program.buffer, program.byteOffset + at, BUNDLE), p = parts(Array.from({ length: 8 }, (_, k) => v.getUint32(4 * k, true))), out = [];
  for (const s of 'FEDCBA') { const o = operation(s, p[s], at, program.length); if (o) out.push(o); }
  return out;
}
// The length in bytes of a program's code: to its last bundle that is not all zeros (an item is padded to 512 bytes)
export function codeLength(program) {
  let n = program.length;
  while (n > 0 && program[n - 1] === 0) n--;
  return Math.ceil(n / BUNDLE) * BUNDLE;
}

// An operation as the listing's text (bin/ndsp.mjs)
export function text(o) {
  const r = (file, n) => `${file}${n}`;
  if (o.name === 'vld' || o.name === 'vst' || 'off' in o) {
    const where = `[${r('s', o.base)}${o.step ? '], ' : ''}${o.index != null ? `+${r('s', o.index)}` : ''}${o.off < 0 ? '-' : '+'}${Math.abs(o.off)}${o.step ? '' : ']'}`;
    return o.dst ? `${o.name} ${r(...o.dst)}${o.dst2 != null ? ` and v${o.dst2}` : ''}, ${where}` : `${o.name} ${where}, ${r(o.name === 'vst' ? 'v' : 's', o.src)}`;
  }
  if (o.name === 'sr') return `sr ${hexDigits(o.sr, 2)}, ${o.reg === null ? o.value : r('s', o.reg)}`;
  if ('target' in o) return [o.name, o.reg === null ? null : r('s', o.reg), o.target === null ? null : at5(o.target)].filter((x) => x !== null).join(' ');
  if (o.mac) return `${o.name} v${o.mac.dst.join(':v')}, v${o.mac.acc.join(':v')} + v${o.mac.a} * ${o.scalar ? 's' : 'v'}${o.mac.b}`;
  const w = (k) => { const x = o.f[k]; return k === 'k9' ? `carry s${MASK_BASE + x}` : k === 'x9' ? (x ? `(s${MASK_BASE + x})` : null) : k === 'u4' ? (x ? '(1)' : null) : k === 'h7' ? null : BANKED.has(k) ? r(k[0] === 'm' ? 's' : k[0], x) : `#${x}`; };
  return `${o.name} ${r(...o.dst)}${o.dst2 ? `:v${o.dst2}` : ''}${o.words.map(w).filter((x) => x !== null).map((x) => `, ${x}`).join('')}`;
}
