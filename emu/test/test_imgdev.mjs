#!/usr/bin/env node
// S-IMGDEV: a still's picture computed from its Bayer frame by the stages the image library set up (src/dev/imgdev.mjs,
// OM_EMU_REC_WB=develop; docs/hle-gaps/4.3.md 4.3.122).
//   imgdevUnits    (no firmware) the route's fields on the still's two recorded routes, a stale field left aside, an
//                  unknown stage, a loop and a stage that is off named; stage 6's levels, its limit and the refusal of none
//                  (what the lab's request without the shot's levels gives); grey to no chroma at any gains, white neutral
//                  where one, two or three colours are full; unit 11's black in each of its modes and passes; the
//                  interpolation on an even field, a ramp and the four places of the first site
//   chainUnits     (no firmware) the four programs' registers on a small frame through ImgDev: an even field comes out as
//                  the arithmetic says; the encode's second pass is served, and refused over another picture, with another
//                  word, with none kept; each broken link, another route, two passes of unit 11, a second output's map
//   developSession (E143, E146, E147) a shot of patches: the file's size, tables and length, one picture computed for
//                  its measure and its passes; each patch of the .JPG against this test's own reading of the frame's
//                  sites and of the tables the firmware wrote; PlayPic's picture from the computed one; ISO 102400,
//                  with two passes of unit 11
//   directSession  (E143, E146, E147; 4.3.126) the form without unit 11: a multiple exposure's sum, with the gains 1.0
//                  of REC's own step; control: without that step its white balance is applied twice. A later
//                  shot with a frame of its own and an old sum's number is no sum. On E146 and E147 a still too: REC_RAWNR's black levels for a frame of four unequal ones; controls: a frame marked as
//                  cleaned starts no unit 11, and keeps its four
//   shotsSession   (E143) shots the option does not develop, or in part: RAW + JPEG has its JPEG computed and the lab's
//                  preview in the .ORF, a RAW file alone too; the Digital Tele-converter stops with
//                  the option's name and what else to do; the finished picture is not kept. Two cards at Dual Independent with two qualities: a file of its own length on each, both computed
//   sceneSession   (E143) the preset chart (OM_SCENE: another) without noise, against the lab's own picture of the same capture
//   node emu/test/test_imgdev.mjs [units|chain|session|direct|shots|scenes]...       (OM_EMU_MODEL; OM_KEEP=FOLDER
//                  keeps the session's files)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { ImgDev, routeOf, rawnrShift, rawnrTables, stage6, stage11, yccRow, demosaic, secondMap, secondBlocks } from '../src/dev/imgdev.mjs';
import { packRow, unpackRow } from '../src/dev/imgraw.mjs';
import { bayerAt } from '../src/lab/rawframe.mjs';
import * as SC from '../src/lab/scene.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { readExif } from '../refs/exif.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (c, what) => { t.checks++; if (!c) t.bad.push(what); return !!c; } }; return t; };
const J = (v) => JSON.stringify(v), regs = (list) => { const m = new Map(list); return Object.assign((o) => (m.get(o) ?? 0) >>> 0, { set: (o, v) => m.set(o, v >>> 0), map: m }); };

// the words of the default still that tell its routes (X, E143)
const DEV_ROUTE = [[0x004, 0x80051], [0x014, 0x640002], [0xcd0, 0x10000], [0xcd4, 0x9000600], [0xcf0, 0x310b0000], [0xcfc, 0xb]];
const ENC_ROUTE = [[0x004, 0x98080], [0x014, 0x1190101], [0xcd0, 0x10000], [0xcd4, 0x9000600], [0xcd8, 2], [0xce0, 0x1500140c], [0xcec, 0x17], [0xcf0, 0x310b0017], [0xcfc, 0x1e000b]];
const LEVELS = [[0xd80, 0x400040], [0xd88, 0x4000400], [0xd8c, 0x4000400], [0xd90, 0x800108], [0xd94, 0xe10080], [0xd9c, 0x3bfcc404], [0xda0, 3]];
const MATRIX = [[0x1080, 0x3100], [0x10d8, 0xffc800c6], [0x10dc, 0xffe8fff2], [0x10e0, 0xffe200b6], [0x10e4, 0xffdc0005], [0x10e8, 0x9f], [0x10ec, 0x2000], [0x10f4, 0x2000], [0x10fc, 0x2000]];
const curve = (i) => Math.round(4095 * (i / 255) ** 0.5), TABLES = [0xd000, 0xd800, 0xe000].flatMap((at) => Array.from({ length: 256 }, (_, i) => [at + 4 * i, curve(i)])).concat(Array.from({ length: 256 }, (_, i) => [0xf000 + 4 * i, 4 * i]));

export function imgdevUnits() {
  const t = tester(), { ok } = t;
  // ---- the route
  const of = (list, ...more) => { const r = regs(list); more.forEach(([o, v]) => r.set(o, v)); return routeOf(r); };
  const dev = of(DEV_ROUTE), enc = of(ENC_ROUTE), chain = (r) => (typeof r === 'string' ? r : r.map((o) => `${o.output}:${o.stages.join('<')}${o.full ? ' full' : ''}`).join(' '));
  ok(chain(dev) === '2:11<9<6<1 full 8:11<9<6<1' && dev[0].select === 3, `the development's route: ${chain(dev)}`);
  ok(chain(enc) === '1:23<21<20<12<2 9:30<23<21<20<12<2', `the encode's, the development's fields still in the words: ${chain(enc)}`);
  ok(/stage 11, which \+0x4 .* has off/.test(of(DEV_ROUTE, [0x004, 0x80011])), `a stage whose bit is clear: ${of(DEV_ROUTE, [0x004, 0x80011])}`);
  ok(/stage 9 again/.test(of(DEV_ROUTE, [0xcd0, 0x90000])), `a loop: ${of(DEV_ROUTE, [0xcd0, 0x90000])}`);
  ok(/no stage 0/.test(of(DEV_ROUTE, [0xcd0, 0])) && /no stage 63/.test(of(DEV_ROUTE, [0xcf0, 0x313f0000])), `no such stage: ${of(DEV_ROUTE, [0xcd0, 0])}`);
  ok(/no output/.test(of(DEV_ROUTE, [0x014, 0x600000])), 'no output enabled');
  // ---- stage 6
  const six = stage6(regs(LEVELS)), six0 = (over) => { const r = regs(LEVELS); over.forEach(([o, v]) => r.set(o, v)); return stage6(r); };
  ok(six.every((s) => s[256] === 0) && six.map((s) => s[512]).join() === '2112,1024,1024,1800', `256 of 12 bits is black, 512 a step of each gain: ${J(six.map((s) => s[512]))}`);
  ok(six.every((s) => s[4095] === 15356) && six[0][0] === -2112 && six[1][0] === -1024, `a full site ends at one limit whatever its gain, below the black it stays negative: ${six.map((s) => s[4095])}, ${six.map((s) => s[0])}`);
  ok(/every level would be 0/.test(six0([[0xd9c, 0]])), `(control) the limit of a request without the shot's levels: ${six0([[0xd9c, 0]])}`);
  ok(six0([[0xd84, 1]])[1][512] === 2048 && /\+0xda0 0x00000001/.test(six0([[0xda0, 1]])), 'the exponent doubles; another first site is refused');
  // ---- stage 11 and 23, on levels given
  const all = (r = regs([...MATRIX, ...TABLES])) => stage11(r, (o) => o !== 0xc800), C = all();
  const one = (R, G, B) => { const y = [0], cb = [0], cr = [0]; yccRow(C, 2, [R, R], [G, G], [B, B], y, cb, cr); return [y[0], cb[0], cr[0]]; };
  // (by hand: node 64 of the curve is 2051.5, held as 2052 of 12 bits: 513 of 10, 128 of 8)
  ok(one(4096, 4096, 4096).join() === '128,128,128', `a grey at a node of the tables: ${one(4096, 4096, 4096)}`);
  const greys = Array.from({ length: 160 }, (_, i) => one(i * 101, i * 101, i * 101));
  ok(greys.every(([y, b, c], i) => b === 128 && c === 128 && (!i || y >= greys[i - 1][0])) && one(-300, -300, -300).join() === '0,128,128', 'every grey has no chroma, and what is below black is 0');
  const full = [[4095, 300, 300], [300, 4095, 300], [4095, 4095, 300], [4095, 4095, 4095]].map(([r, g, b]) => one(six[0][r], six[1][g], six[3][b]));
  ok(full[3][1] === 128 && full[3][2] === 128 && full[3][0] > full[2][0] && full.slice(0, 3).every(([, b, c]) => b !== 128 || c !== 128), `all three full give a neutral white, one or two a colour: ${J(full)}`);
  const refused = (list) => { const r = regs([...MATRIX, ...TABLES]); list.forEach(([o, v]) => r.set(o, v)); return all(r); };
  for (const [what, w, re] of [['side tables', [0x1080, 0x1100], /side tables/], ['the fine part', [0x1244, 0x1000000], /fine part/], ['the chroma control', [0x10c8, 1], /chroma control/], ['a second matrix', [0x10f0, 5], /\+0x10f0/]]) ok(re.test(refused([w])), `${what}: ${refused([w])}`);
  ok(typeof stage11(regs([...MATRIX, ...TABLES]), () => true) === 'string' && typeof stage11(regs([...MATRIX, ...TABLES]), (o) => o === 0xf000) === 'string', 'the tables in both places or in neither are refused');
  // ---- unit 11: [its words, the shifts of the four sites]
  const u11 = (mode, blacks, add, at = mode >= 3 ? 160 : 180) => regs([[0x80, 0x300 | mode], [0x100, blacks[1] << 16 | blacks[0]], [0x104, blacks[3] << 16 | blacks[2]], [0x80 + at, at === 180 ? add << 16 : add | 0x10000]]);
  const four = [1000, 1024, 1024, 1040];
  for (const [mode, blacks, add, want] of [[0, four, 0, '-1000,-1024,-1024,-1040'], [1, four, 1040, '40,16,16,0'], [2, four, 1040, '40,16,16,0'], [2, [0, 0, 0, 0], 0, '0,0,0,0']]) ok(rawnrShift(u11(mode, blacks, add)).join() === want, `unit 11's mode ${mode}: ${rawnrShift(u11(mode, blacks, add))}`);
  const u4 = u11(4, four, 1040);
  ok(rawnrShift(u4).join() !== rawnrShift(u11(4, four, 0)).join(), 'mode 4 adds the common black by another word');
  const single = rawnrTables([rawnrShift(u11(1, four, 1040))]), twice = rawnrTables([[40, 16, 16, 0], [0, 0, 0, 0]]);
  ok(four.every((b, s) => single[s][b / 4] === 260) && J(single.map((x) => [...x])) === J(twice.map((x) => [...x])), 'four blacks become one, in one pass and in two');
  ok(/mode 3/.test(rawnrShift(u11(3, four, 0))) && /second output/.test(rawnrShift(Object.assign(regs([...u11(1, four, 0).map, [0xb0, 8]])))) && /first site 1/.test(rawnrShift(regs([[0x80, 0x101]]))), 'mode 3, a second output and another first site are refused');
  // ---- the interpolation
  const W = 24, H = 18, light = (c, x, y) => [[900, 0, 0], [500, 30, 0], [700, -10, 20]][c].reduce((a, k, i) => a + k * [1, x, y][i], 0), at = (rx, ry) => (x, y) => { const X = (x + rx) & 1, Y = (y + ry) & 1; return X === Y ? (X ? 2 : 0) : 1; };
  const far = (planes, want, edge = 0) => { let m = 0; for (let y = edge; y < H - edge; y++) for (let x = edge; x < W - edge; x++) for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(planes[c][y * W + x] - want(c, x, y))); return m; };
  for (const [rx, ry] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const site = at(rx, ry), even = demosaic(W, H, (x, y) => [321, -77, 5000][site(x, y)], [rx, ry]), ramp = demosaic(W, H, (x, y) => light(site(x, y), x, y) | 0, [rx, ry]);
    // (an even field in each colour alone: the chroma's differences are even, which these filters keep)
    ok(far(even, (c) => [321, -77, 5000][c]) === 0 || far(even, (c) => [321, -77, 5000][c]) <= 1, `an even field, R at ${rx}, ${ry}: ${far(even, (c) => [321, -77, 5000][c])} off`);
    ok(far(ramp, light, 2) <= 1, `a ramp in each colour, away from the edge: ${far(ramp, light, 2)} off`);
  }
  const other = demosaic(W, H, (x, y) => [321, -77, 5000][at(0, 0)(x, y)], [1, 0]);
  ok(far(other, (c) => [321, -77, 5000][c]) > 1000, '(control) with the first site taken for another');
  return t;
}

// ---- a small still: a frame of 40 x 28 of which 32 x 24 are developed and 32 x 16 encoded, in a memory of its own
const FRAME = [40, 28], PIC = [32, 24], ENC = [32, 16], AT = { raw: 0x1000, plane: 0x4000, ring: 0x2000, pic: 0x5000, side: 0x6000, yc: 0x7000 };
const size = ([w, h]) => h << 16 | w, centre = (n) => -(n - 1) * 2048;
function still(value, { u11 = [], dev = [], u12 = [], enc = [], passes = 1, skip = null } = {}) {
  const mem = new Uint8Array(0x10000), PITCH = 128, row = new Uint16Array(FRAME[0]);
  for (let y = 0; y < FRAME[1]; y++) { for (let x = 0; x < FRAME[0]; x++) row[x] = value((x & 1) + 2 * (y & 1), x, y); packRow(row, mem, AT.raw + y * PITCH); }
  const bus = { read: (a, out) => { out.set(mem.subarray(a, a + out.length)); }, span: (a, n) => a + n <= mem.length };
  const block = (list, over) => { const r = new Uint32Array(0x10000 / 4); for (const [o, v] of [...list, ...over]) r[o >> 2] = v; return r; };
  const page = (at, src, from, to, dst) => [[at + 0x148, size(from)], [at + 0x150, src >> 4], [at + 0x1a0, size(to)], [at + 0x1ac, size([from[0] - 1, from[1] - 1])], [at + 0x198, centre(to[0])], [at + 0x19c, centre(to[1])], ...dst];
  const one = (mode, src, out) => block([[0x80, 0x300 | mode], [0x84, FRAME[0]], [0x88, FRAME[1]], [0x9c, src >> 4], [mode === 4 ? 0xa0 : 0xac, out >> 4], [0xb4, PITCH / 128 << 3], [0x100, 0x4000400], [0x104, 0x4000400], [mode === 4 ? 0x120 : 0x134, mode === 4 ? 0x10400 : 0x4000000]], u11);
  const raws = !passes ? [] : passes === 1 ? [one(1, AT.raw, AT.ring)] : [one(4, AT.raw, AT.plane), block([...one(2, AT.plane, AT.ring)].map((v, i) => [4 * i, v]), [[0x100, 0], [0x104, 0], [0x134, 0]])];
  const D = [...DEV_ROUTE, ...LEVELS, ...MATRIX, ...TABLES, [0x47c, 0x700], [0x3440, 3], ...(passes ? [] : [[0x46c, PITCH / 128 << 3]]), ...page(0xb800, passes ? AT.ring : AT.raw, FRAME, PIC, [[0xb960, AT.pic >> 4], [0xb964, AT.side >> 4]])];
  const E = [...ENC_ROUTE, [0x2098, 0x11000006], [0xdac, 0x20002], [0xdb0, 2], [0xdb4, 0x80], [0xdbc, 0x80], [0xdc4, 0x80], ...page(0xb400, AT.yc, PIC, ENC, [])];
  const d = new ImgDev(bus), words = block(E, enc), written = [...D, ...dev].map(([o]) => o);
  const goes = () => { for (const r of raws) d.unit(11, r); if (skip !== 'dev') d.development(block(D, dev), written); if (skip !== 12) d.unit(12, block([[0x8c, PIC[0]], [0x90, PIC[1]], [0xcc, AT.pic >> 4], [0xd0, AT.side >> 4], [0x124, AT.yc >> 4]], u12)); };
  return { d, goes, go: (first, over = []) => { const w = words.slice(); for (const [o, v] of over) w[o >> 2] = v; return d.encode((o) => w[o >> 2], first); } };
}

export function chainUnits() {
  const t = tester(), { ok } = t, EVEN = [500, 700, 700, 600];
  const a = still((s) => EVEN[s]);
  a.goes();
  const p = a.go(true), all = (s, v) => typeof p !== 'string' && s.every((x) => x === v);
  // the even field by hand: each site's level, the matrix, the curve on a line between its nodes, BT.601
  const lv = EVEN.map((v, s) => (v * 4 - 1024) * [264, 128, 128, 225][s] / 128), [R, G, B] = [[198, -56, -14], [-24, 182, -30], [5, -36, 159]].map((m) => { const v = (m[0] * lv[0] + m[1] * lv[1] + m[2] * lv[3]) / 128 / 64, i = Math.floor(v); return curve(i) + (v - i) * (curve(i + 1) - curve(i)); });
  const want = [(0.299 * R + 0.587 * G + 0.114 * B) / 16, 128 + (B - (0.299 * R + 0.587 * G + 0.114 * B)) / 1.772 / 16, 128 + (R - (0.299 * R + 0.587 * G + 0.114 * B)) / 1.402 / 16];
  ok(typeof p !== 'string' && p.w === 32 && p.h === 24 && p.x0 === 0 && p.y0 === 4 && all(p.y, p.y[0]) && all(p.cb, p.cb[0]) && all(p.cr, p.cr[0]), `an even field comes out even, the encoded part 4 rows down: ${typeof p === 'string' ? p : J([p.w, p.h, p.x0, p.y0])}`);
  ok([p.y?.[0], p.cb?.[0], p.cr?.[0]].every((v, i) => Math.abs(v - want[i]) <= 0.8), `as the arithmetic says: ${[p.y?.[0], p.cb?.[0], p.cr?.[0]]} for ${want.map((v) => v.toFixed(2))}`);
  // the encode alone
  ok(a.go(false).y === p.y && a.d.computed === 1 && a.d.repeats === 1, 'the encode alone over the picture kept is served, nothing computed again');
  ok(/not the picture kept/.test(a.go(false, [[0xb550, AT.pic >> 4]])) && /not the picture kept/.test(a.d.refused), `over another: ${a.go(false, [[0xb550, AT.pic >> 4]])}`);
  ok(/another word of its stages/.test(a.go(false, [[0x3240, 5]])), `with another word of stage 21: ${a.go(false, [[0x3240, 5]])}`);
  ok(/no picture kept/.test(still(() => 0).go(false)), 'with none kept');
  ok(/no go of the development, unit 12/.test(a.go(true)), `a first pass without the goes before it: ${a.go(true)}`);
  // two passes of unit 11 give the same
  const two = still((s) => EVEN[s], { passes: 2 }); two.goes(); const q = two.go(true);
  ok(typeof q !== 'string' && q.y.every((v, i) => v === p.y[i]), `two passes of unit 11, the second over the first's plane: ${typeof q === 'string' ? q : 'the same picture'}`);
  // without unit 11: the development reads the frame itself, and stage 6 has the four blacks
  const own = still((s) => EVEN[s], { passes: 0 }); own.goes(); const o = own.go(true);
  ok(typeof o !== 'string' && o.passes === 0 && p.passes === 1 && q.passes === 2 && ['y', 'cb', 'cr'].every((k) => o[k].every((v, i) => v === p[k][i])), `without unit 11 the same frame gives the same picture: ${typeof o === 'string' ? o : o.passes}`);
  ok(own.go(false).y === o.y, 'and the encode alone is served from it');
  const BL = [40, 0, 0, -56], uneven = (dev) => { const s = still((k) => EVEN[k] + BL[k] / 4, { passes: 0, dev }); s.goes(); return s.go(true); };
  const four = uneven([[0xd88, 1024 << 16 | 1064], [0xd8c, 968 << 16 | 1024]]), one = uneven([]);
  ok(typeof four !== 'string' && ['y', 'cb', 'cr'].every((k) => four[k].every((v, i) => v === p[k][i])) && one.cb[0] !== p.cb[0], `four unequal blacks in stage 6 give it too; (control) one black for all does not: ${typeof four === 'string' ? four : [four.y[0], four.cb[0], four.cr[0]]}, ${[one.y[0], one.cb[0], one.cr[0]]}`);
  const lone = (over) => { const s = still(() => 700, { passes: 0, ...over }); s.goes(); return s.go(true); };
  for (const [what, over, re] of [['no pitch of the source', { dev: [[0x46c, 0]] }, /no pitch/], ['a pitch under the row', { dev: [[0x46c, 0x80001]] }, /no pitch/], ['a frame off the bus', { dev: [[0xb950, 0xf000]] }, /not on the bus/],
    ['unit 11 alone', { passes: 1, skip: 12 }, /no go of unit 12 before it \(1 of unit 11\)/], ['neither unit', { skip: 12 }, /no go of unit 12 before it \(no of unit 11\)/]]) { const s = lone(over); ok(typeof s === 'string' && re.test(s), `${what}: ${typeof s === 'string' ? s : 'taken'}`); }
  // stage 21's seed: a count of the goes with bit 31 (E147), which the noise alone reads; without the bit another is
  // refused
  const seed = still(() => 700, { enc: [[0x325c, 0x80000001]] }); seed.goes(); seed.go(true);
  ok(typeof seed.go(false, [[0x325c, 0x80000002]]) !== 'string' && /another word of its stages/.test(seed.go(false, [[0x325c, 2]])) && /another word/.test(seed.go(false, [[0x3258, 0x80000002]])), `another count is served; (controls) a seed without bit 31, another word: ${seed.go(false, [[0x325c, 2]])}`);
  // the frame's own place: a bright column of the frame, x 20, is the picture's 16
  const col = still((s, x) => (x === 20 || x === 21 ? 2000 : 400)); col.goes(); const c = col.go(true), line = Array.from(c.y?.subarray(5 * 32, 6 * 32) ?? []);
  ok(line.indexOf(Math.max(...line)) >> 1 === 8, `a column of the frame at its place: ${line.indexOf(Math.max(...line))}`);
  // broken links and routes, each by name
  const why = (over, first = true) => { const s = still(() => 700, over); s.goes(); return s.go(first); };
  for (const [what, over, re] of [
    ['unit 11 to another place', { u11: [[0xac, 0x300]] }, /reads unit 11's output/], ['unit 12 from another', { u12: [[0xcc, 0x300]] }, /reads the development's picture/], ['its side map', { u12: [[0xd0, 0x300]] }, /side map/],
    ['unit 12 into its own source', { u12: [[0x124, AT.pic >> 4]], enc: [[0xb550, AT.pic >> 4]] }, /one of the rings/], ['the encode from another', { enc: [[0xb550, 0x300]] }, /unit 12's picture/], ['another size of unit 11', { u11: [[0x84, 50]] }, /the development's source/],
    ['a resize on the encode\'s route', { enc: [[0x004, 0x98380], [0xcd8, 0xd0c02], [0xcdc, 0], [0xce0, 0x1500140d]] }, /route/], ['grain in the development', { dev: [[0xcd0, 0x50000], [0x004, 0x80053]] }, /route|stage/], ['another demosaic', { dev: [[0x3440, 0x10003]] }, /\+0x3440/],
    ['the format', { dev: [[0x47c, 0x600]] }, /\+0x47c/], ['stage 12 at work', { enc: [[0x2098, 0x10]] }, /\+0x2098/], ['stage 23 as a matrix', { enc: [[0xdb8, 13]] }, /\+0xdb8/], ['no clip level', { dev: [[0xd9c, 0]] }, /clip level/], ['a part off the middle', { dev: [[0xb998, 0]] }, /\+0xb998/]]) {
    const s = why(over);
    ok(typeof s === 'string' && re.test(s), `${what}: ${typeof s === 'string' ? s : 'taken'}`);
  }
  // the second output's map, on the words of a default still (X): 1600 x 1200 of 5184 x 3888, 8 rows down
  const M = regs([[0xb5a0, 0xf301440], [0xb5ac, 0xf3f143f], [0xb5b0, 0xff5e0a6e], [0xb5b4, 0xff86899f]]), m = secondMap(M, [1600, 1200]);
  ok(m.ax === 13276 && m.ay === 13278 && m.x0 === 622 && Math.abs(m.y0 / 4096 - 8) < 0.2, `the second output's map: ${J(m)}`);
  M.set(0xb5b0, 0xff600000);
  ok(/centre \+0xb5b0/.test(secondMap(M, [1600, 1200])), 'another centre is refused');
  // the second picture of PlayPic's request (X): 1600 x 1200 through the reduction unit by 2 to 228 x 172
  const RED = regs([[0x004, 0x80001], [0x014, 0x101103], [0xce8, 1], [0xcec, 0x1a], [0xcf0, 0x1e0001], [0xf00, 0x101], [0xb5a0, 0x4b00640], [0xb5ac, 0x4af063f], [0xb5b0, 0xffce30af], [0xb5b4, 0xffdaaffd]]), z = secondMap(RED, [228, 172]);
  ok(secondBlocks(RED).join() === '2,2' && secondBlocks(regs(ENC_ROUTE)).join() === '1,1' && z.ax === 28761 && z.ay === 28600 && z.x0 > 0 && z.x0 < 3 * 4096, `the reduced second output: ${J(z)}, blocks of ${secondBlocks(RED)}`);
  RED.set(0xcec, 1);
  ok(secondBlocks(RED).join() === '1,1' && /stage 30/.test(secondBlocks(regs(DEV_ROUTE))), 'without the unit on its route none, and no second output is refused');
  return t;
}

// ---- the session ---------------------------------------------------------------------------------------------------
const SV = { E143: 38174, E146: 37826, E147: 37826 };                       // (test_exifsrc.mjs)
const COLS = 8, ROWS = 6, FAR = 3, SENSOR_MM = 17.4, STEPS = [0.03, 0.08, 0.18, 0.4];
const patch = (i, j, c) => STEPS[j === 2 ? i & 3 : (i * (c + 1) + j * (3 - c) + (i * j >> 1) * c) & 3];
function patches(scene) {
  const side = SENSOR_MM / scene.lens.focal_mm * FAR / COLS;
  SC.PATTERNS['test-imgdev'] = (X, Y, o) => {
    const i = Math.min(COLS - 1, Math.max(0, Math.floor(X / side + COLS / 2))), j = Math.min(ROWS - 1, Math.max(0, Math.floor(ROWS / 2 - Y / side)));
    for (let c = 0; c < 3; c++) o[c] = patch(i, j, c);
    o[3] = 1;
  };
  scene.layers = [{ name: 'patches', depth_m: FAR, speed: 0, pattern: 'test-imgdev' }];
  SC.touchScene(scene);
}
async function opened(session = null) {
  process.env.OM_EMU_REC_WB = 'develop';
  const { open } = await import('./test_takeproxy.mjs'), { openVolume } = await import('../refs/volume.mjs'), x = session ?? await open(), { s, ca, idle } = x;
  const change = (c) => { x.pl.run_input({ type: 'scene', change: c }); ca.pump(); idle(300); };
  const newest = () => { const v = openVolume((lba, n) => s.storage.card.read(lba, n)), d = v.find('DCIM/100OMSYS'), e = d ? v.list(d).filter((f) => /^P\d{7}\.JPG$/.test(f.name)).sort((a, b) => (a.name < b.name ? -1 : 1)).at(-1) : null; return e ? v.data(e).slice(0, e.size) : null; };
  const shoot = (name) => {
    const key = (k, d, ms) => { s.key(k, d); ca.pump(); idle(ms); }, t0 = performance.now();
    key('s1', 'down', 600); key('s2', 'down', 200); key('s2', 'up', 100); key('s1', 'up', 2500);
    const file = newest();
    if (process.env.OM_KEEP && file) { fs.mkdirSync(process.env.OM_KEEP, { recursive: true }); fs.writeFileSync(`${process.env.OM_KEEP}/imgdev-${name}.jpg`, file); }
    console.log(`  ${name}: ${file?.length} bytes, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    return { file, jpg: file ? decodeJpeg(file) : null, image: s.storage.rec.images.at(-1) };
  };
  return { ...x, change, shoot, rec: s.storage.rec, pipe: s.lab.sim.m.devices.imgpipe };
}
// the mean of each component in the middle of the picture's part [u, v] of a cell's size
const cell = ({ width, components }, u, v, share) => components.map((c) => { const k = components[0].h / c.h, n = Math.round(share * width / k / 2), x0 = Math.round(u * c.width - n / 2), m = Math.round(share * width / 2), y0 = Math.round(v * c.height - m / 2); let a = 0; for (let y = y0; y < y0 + m; y++) for (let x = x0; x < x0 + n; x++) a += c.samples[y * c.width + x]; return a / m / n; });

export async function developSession() {
  const t = tester(), { ok } = t, x = await opened(), { pl, s, change, idle, rec, pipe } = x;
  try {
    idle(1500);
    // the development's words, kept at its go
    let tables = null;
    const go = pipe.stillGo.bind(pipe);
    pipe.stillGo = (starts) => { if (pipe.develop) tables = pipe.regs.slice(); return go(starts); };
    change({ liveview: true, preset: 'grey', focus_m: FAR });
    patches(s.scene); idle(300);
    const before = pipe.log.length, a = shoot(x, 'patches'), r = a.image?.results?.[0];
    if (!ok(a.jpg && r?.developed === 1 && r.repeats >= 1, `one picture computed for the measure and the passes after it: ${J(r)}`)) return t;
    const exif = readExif(a.file).exif;
    ok(a.jpg.width === 5184 && a.jpg.height === 3888 && exif.get(0xA002) === 5184 && exif.get(0xA003) === 3888, `the file has the size the library asked for: ${a.jpg.width} x ${a.jpg.height}, the EXIF's ${exif.get(0xA002)} x ${exif.get(0xA003)}`);
    const runs = pipe.log.slice(before - pipe.log.length || undefined).filter((q) => q.still), [m, ...e] = runs;
    ok(m.measure && !e.at(-1).measure && e.at(-1).bytes === r.prim.len && e.at(-1).bytes < 10077696 && a.file.length > e.at(-1).bytes, `measured ${m.bytes}, written ${e.map((q) => q.bytes)}, under the limit 10077696`);
    const used = pl.stand_ins_in_use(), has = (n) => used.includes(n);
    ok((CHAINED ? has('A-IMGDEV-6') && !has('H-RECRAWNR') : has('H-RECRAWNR') && has('S-RAWNR') && !has('A-IMGDEV-6')) && ['S-IMGDEV', 'A-DEMOSAIC-1', 'A-YCNR-1', 'A-IMGDEV-1', 'A-IMGDEV-2', 'A-IMGDEV-3', 'A-IMGDEV-4', 'S-ORFSCENE', 'A-RAWSCENE-1', 'S-STILLMEAS', 'S-STILLENC'].every(has) && !has('A-STILLMEAS-1') && !has('A-STILLENC-1'), `the stand-ins: ${used.filter((n) => /IMGDEV|RAWNR|YCNR|DEMOSAIC|STILL|SCENE/.test(n)).join(' ')}`);
    // each patch: the sites' means in the frame, put through this test's own arithmetic with the words the firmware wrote
    const bus = s.lab.sim.m.devices.bus, at = a.image.raw.address, row = new Uint16Array(5210), bytes = new Uint8Array(521 * 16), w = (o) => tables[o >> 2], node = (o, v, step) => { const i = Math.min(255, Math.floor(v / step)); return w(o + 4 * i) + (v / step - i) * (w(o + 4 * Math.min(255, i + 1)) - w(o + 4 * i)); };
    ok(w(0xd88) === 0x4000400 && w(0xd9c) === ((15356 << 16 | (-15356 & 0xffff)) >>> 0), `stage 6 has the frame's black and the clip level: ${w(0xd88).toString(16)}, ${w(0xd9c).toString(16)}`);
    const h16 = (o, k) => (w(o + 4 * (k >> 1)) >>> 16 * (k & 1)) << 16 >> 16, off = [0, 0, 0], own = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const u = (i + 0.5) / COLS, v = (j + 0.5) / ROWS, cx = 12 + 2 * Math.round(u * 2592), cy = 12 + 2 * Math.round(v * 1944), sum = [0, 0, 0, 0], N = 60;
      for (let y = cy - N; y < cy + N; y++) { bus.read(at + y * 8576, bytes); unpackRow(bytes, row); for (let q = cx - N; q < cx + N; q++) sum[(q & 1) + 2 * (y & 1)] += row[q]; }
      const lv = sum.map((q, k) => (q / N / N * 4 - 1024) * h16(0xd90, k) / 128), rgb = [lv[0], (lv[1] + lv[2]) / 2, lv[3]];
      const [R, G, B] = [0, 1, 2].map((k) => node(0xd000 + 0x800 * k, Math.max(0, [0, 1, 2].reduce((z, c) => z + h16(0x10d8, 3 * k + c) * rgb[c], 0) / 128), 64)), Y = 0.299 * R + 0.587 * G + 0.114 * B;
      const want = [node(0xf000, Y / 4, 4) / 4, 128 + (B - Y) / 1.772 / 16, 128 + (R - Y) / 1.402 / 16], got = cell(a.jpg, u, v, 0.02);
      own.push(got); want.forEach((z, k) => { off[k] = Math.max(off[k], Math.abs(z - got[k])); });
    }
    ok(off.every((v) => v < 1.5), `the 48 patches against the frame's sites through the firmware's tables: ${off.map((v) => v.toFixed(2))} off at most`);
    const lumaAt = (v) => node(0xf000, node(0xd000, v, 64) / 4, 4) / 4, of118 = Array.from({ length: 16384 }, (_, v) => v).find((v) => lumaAt(v) >= 118);
    console.log(`  the firmware's tables make the luma 118 (18 % grey in the lab's picture) of the level ${of118} of the clip level's ${w(0xd9c) >>> 16}; the grey of 0.18 is ${own[18][0].toFixed(1)}`);
    ok([0, 1, 2, 3, 4, 5, 6, 7].every((i) => own[16 + i].slice(1).every((v) => Math.abs(v - 128) < 1)), `the grey row has no chroma: ${J(own.slice(16, 24).map((p) => p.slice(1).map((v) => +v.toFixed(2))))}`);
    // the scene's middle, where a bright patch ends against a dark one across and down, is the picture's
    const L = a.jpg.components[0], edge = (n, v) => { const from = v(n - 40), to = v(n + 40), half = (from + to) / 2; for (let i = n - 40; i < n + 40; i++) if ((v(i) - half) * (from - half) <= 0) return i; return null; };
    const ex = edge(2592, (i) => L.samples[1600 * L.width + i]), ey = edge(1944, (i) => L.samples[i * L.width + 2200]);
    ok(Math.abs(ex - 2592) <= 1 && Math.abs(ey - 1944) <= 1, `the scene's middle at ${ex}, ${ey} of the picture (2592, 1944)`);
    // PlayPic's source, the second output, as the lab's memory holds it, against the file
    const sec = e.at(-1).second, line = new Uint8Array(3200);
    let sd = 0, sn = 0;
    if (sec) for (const v of [0.25, 0.42, 0.75]) { bus.read(sec.dst + Math.round(v * 1200) * sec.pitch, line); for (const u of [0.19, 0.31, 0.56, 0.81]) { let q = 0; for (let k = 0; k < 40; k++) q += line[2 * (Math.round(u * 1600) - 20 + k)]; sd = Math.max(sd, Math.abs(q / 40 - cell(a.jpg, u, v, 0.02)[0])); sn++; } }
    ok(sn === 12 && sd < 4, `PlayPic's picture, ${sec?.width} x ${sec?.height}, is the computed one: ${sd.toFixed(2)} off at most`);
    // above Sv 3584, ISO 51200, unit 11 twice: once before the handler, into a plane of its own (0x504e9654). The camera's own
    // ISO is AUTO here, so the shot's record is given the Sv that ISO 102400 is (SV; written by the test)
    const drawn = rec.orf_scene.bind(rec);
    rec.orf_scene = (shot, ...a) => { s.lab.sim.write(shot.record + SV[MODEL], Uint8Array.of(0, 15)); return drawn(shot, ...a); };
    const unit = s.lab.sim.m.devices.imgpro11, n0 = unit.runs, l0 = unit.noise_runs;
    change({ mode: 'manual', aperture: 22, iso: 102400, shutter_s: 484 / (2 ** s.scene.ev * 1024) });
    const b = shoot(x, 'iso102400'); delete rec.orf_scene; const rb = b.image?.results?.[0];
    ok(rb?.developed === 1 && unit.runs - n0 === 2 && unit.noise_runs - l0 === (CHAINED ? 1 : 2), `ISO 102400: ${unit.runs - n0} passes of unit 11, ${unit.noise_runs - l0} of them on their own, ${J(rb)}`);
    const grey = b.jpg ? [0, 1, 2, 3].map((i) => cell(b.jpg, (i + 0.5) / COLS, 2.5 / ROWS, 0.04)) : [];
    // (its noise is not filtered: through the bent tables its mean is a tint in the dark)
    ok(grey.length && grey.every((p) => p.slice(1).every((v) => Math.abs(v - 128) < 8)) && grey[3][0] - grey[0][0] > 60, `its greys: ${J(grey.map((p) => p.map((v) => +v.toFixed(1))))}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 1200)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}
const shoot = (x, name) => x.shoot(name);

// the lab's own scenes, computed, beside the lab's picture of the same capture, both reduced to 160 x 120
export async function sceneSession() {
  const t = tester(), { ok } = t, x = await opened(), { pl, s, change, idle } = x;
  try {
    idle(1500);
    const name = process.env.OM_SCENE ?? 'chart';
    change({ liveview: true, preset: name, noise: 'off' }); idle(1500);
    const a = shoot(x, name), [w, h] = [160, 120], view = s.camapp.views.get(s.camapp.images.at(-1).release), [, , rows] = s.picture_frame(view, [4 * w, 4 * h]);
    if (!ok(a.jpg && a.image.results?.[0]?.developed === 1, `${name}: computed`)) return t;
    const Y = a.jpg.components[0], k = a.jpg.width / w, lab = [];
    for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) { let l = 0; for (let j = 0; j < 16; j++) l += rows[4 * y + (j >> 2)][2 * (4 * q + (j & 3))]; lab.push(l / 16); }
    // the cells' means of the file, [dx, dy] of its pixels away
    const cells = ([dx, dy]) => { const out = []; for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) { let v = 0, n = 0; for (let j = 2; j < k; j += 5) for (let i = 2; i < k; i += 5, n++) v += Y.samples[(Math.floor(y * k) + dy + j) * Y.width + Math.floor(q * k) + dx + i]; out.push(v / n); } return out; };
    // the tones are the firmware's in one and the lab's in the other: how much of the picture some one curve from the lab's
    // explains (the spread about the mean of each of the lab's levels, against the whole)
    const mean = (v) => v.reduce((p, c) => p + c, 0) / v.length, spread = (v, c) => v.reduce((z, x) => z + (x - c) ** 2, 0);
    const told = (p) => { const by = new Map(); p.forEach((v, i) => { const b = lab[i] >> 2; if (!by.has(b)) by.set(b, []); by.get(b).push(v); }); let within = 0; for (const v of by.values()) within += spread(v, mean(v)); return 1 - within / spread(p, mean(p)); };
    const places = [[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8], [-16, 0], [16, 0], [0, -16], [0, 16]].map((d) => [d, told(cells(d))]), [best] = places.toSorted((p, q) => q[1] - p[1]);
    ok(places[0][1] > 0.85 && best[0].every((v) => Math.abs(v) <= 8), `${name}: one curve takes the lab's picture to this one, best where it lies (within 8 of the file's pixels): ${places.map(([d, v]) => `${d} ${v.toFixed(4)}`).join('; ')}`);
    console.log(`  ${name}: ${places.map(([d, v]) => `${d} ${v.toFixed(4)}`).join('; ')}; means ${mean(cells([0, 0])).toFixed(1)} and ${mean(lab).toFixed(1)}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 1200)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

// a multiple exposure of two frames, summed by REC and developed without unit 11 (4.3.126): the picture's file
function multiple(x, ok, what = 'a multiple exposure') {
  const { s, ca, idle, rec, pipe } = x, S = s.constructor, hooks = S.SET_HOOKS, n = rec.images.length, go = pipe.stillGo;
  let gains = null;
  pipe.stillGo = function (starts) { gains = [0xd90, 0xd94].flatMap((o) => [pipe.r(o) & 0xffff, pipe.r(o) >>> 16]); return go.call(this, starts); };
  const frames = (v) => {
    S.SET_HOOKS = 1e6;
    try { for (const [id, value] of [[267, 1], [266, v]]) s.step(`SET:${id}=${value}`); } finally { S.SET_HOOKS = hooks; }
    ca.pump(); idle(300);
    for (const ms of [800, 1500]) { s.key('menu', 'down'); ca.pump(); idle(100); s.key('menu', 'up'); ca.pump(); idle(ms); }   // (4.3.78)
  };
  try {
    frames(2);
    shoot(x, 'multiple-1');
    const b = shoot(x, 'multiple-2'), r = b.image?.results?.[0];
    ok(b.jpg && rec.images.length === n + 1 && r?.developed === 1 && r.repeats >= 1 && b.image.steps.unit11 === 0 && b.image.steps.unit12 === 1 && b.image.steps.still === 1, `${what}: one picture, developed, with no unit 11: ${rec.images.length - n} images, ${J(r)}, ${J(b.image?.steps)}`);
    frames(0);
    return { ...b, gains };
  } finally { pipe.stillGo = go; }
}
const middle = (jpg) => cell(jpg, 0.5, 0.5, 0.1).map((v) => +v.toFixed(2)), CHAINED = MODEL === 'E143';

export async function directSession() {
  const t = tester(), { ok } = t, x = await opened(), { pl, s, ca, change, idle, rec, pipe } = x, unit = s.lab.sim.m.devices.imgpro11;
  try {
    idle(1500); change({ liveview: true, preset: 'grey' });
    const sum = multiple(x, ok), used = pl.stand_ins_in_use(), said = rec.st.log.filter(([, l]) => /^S-IMGDEV/.test(l)).map(([, l]) => l), grey = middle(sum.jpg);
    ok(used.includes('S-IMGDEV') && !used.includes('A-IMGDEV-6') && used.includes('H-RECRAWNR') === !CHAINED && used.includes('A-IMGRAW-1') && !said.length, `its stand-ins: ${used.filter((n) => /IMGDEV|RAWNR/.test(n)).join(' ')}; ${said.join('; ')}`);
    ok(sum.gains.join() === '128,128,128,128' && grey.slice(1).every((v) => Math.abs(v - 128) < 1), `its gains are 1.0, the sum's sources having had theirs: ${sum.gains}, a grey ${grey}`);
    rec.sum_prepare = () => {};
    const twice = multiple(x, ok, 'without REC_PREPRO\'s step'), tint = middle(twice.jpg); delete rec.sum_prepare;
    ok(twice.gains[0] > 200 && tint.slice(1).some((v) => Math.abs(v - 128) > 10), `(control) without the step the gains come twice: ${twice.gains}, a grey ${tint}`);
    // with Auto Gain the frames weigh a half each: a still of the scene has the sum's brightness
    const one = shoot(x, 'single'), alone = middle(one.jpg);
    ok(one.image.results[0].developed === 1 && Math.abs(alone[0] - grey[0]) < 2, `a still of the same scene: ${alone}, the sum ${grey}`);
    // a shot with hot pixels that gets the sum's number, as TAKE gives a number again: it is no sum, and stays the lab's
    // (the number by the test: the shots after a sum have others here).
    const hot = ca.takepic_hot, at = rec.st.log.length, prepared = [], prepare = rec.sum_prepare.bind(rec);
    ca.takepic_hot = function (held, ...a) { hot.call(this, held, ...a); if (rec.raw_keep === held.id) { rec.last_sum.id = held.id; prepared.push('hot'); } };
    rec.sum_prepare = (...a) => { prepared.push('step'); return prepare(...a); };
    change({ hot_pixels: 'on', mode: 'manual', aperture: 22, iso: 200, shutter_s: 2 });
    const spot = shoot(x, 'hot'), why = rec.st.log.slice(at).filter(([, l]) => /^S-IMGDEV/.test(l)).map(([, l]) => l);
    delete ca.takepic_hot; delete rec.sum_prepare;
    ok(spot.jpg && prepared.join() === 'hot' && spot.image.results[0].developed === undefined && why.length === 1 && /is the lab's: its Bayer frame is not the option's/.test(why[0]), `a shot of its own frame with an old sum's number is no sum: ${prepared}, ${J(spot.image?.results?.[0])}, ${why.join('; ')}`);
    change({ hot_pixels: 'off', mode: 'auto' });
    if (CHAINED) return t;
    // a still's black levels: the four REC has in the record, which its frame is drawn to here, become one in REC_RAWNR
    const F = rec.sum_fields(), drawn = rec.orf_scene.bind(rec), BL = [1000, 1024, 1024, 1048], bus = s.lab.sim.m.devices.bus, words = [], go = pipe.stillGo.bind(pipe);
    pipe.stillGo = (starts) => { words.push([0xd88, 0xd8c].flatMap((o) => [pipe.r(o) & 0xffff, pipe.r(o) >>> 16])); return go(starts); };
    const uneven = (name, cleaned, blacks = BL) => {
      rec.orf_scene = (shot, ...a) => {
        const levels = drawn(shot, ...a), { address } = bayerAt(s.lab, shot, rec.raw), row = new Uint16Array(5210), b = new Uint8Array(521 * 16);
        for (let y = 0; y < 3912; y++) { bus.read(address + y * 8576, b); unpackRow(b, row); for (let q = 0; q < row.length; q++) row[q] += (blacks[(q & 1) + 2 * (y & 1)] - 1024) / 4; packRow(row, b, 0); bus.write(address + y * 8576, b); }
        s.lab.sim.write(shot.record + F.black, new Uint8Array(Uint16Array.of(...blacks).buffer));
        s.lab.sim.write(shot.record + F.corrected, Uint8Array.of(cleaned));
        return levels;
      };
      const n0 = unit.runs, a = shoot(x, name); delete rec.orf_scene;
      return { runs: unit.runs - n0, words: words.at(-1), grey: middle(a.jpg), image: a.image };
    };
    const c = uneven('uneven', 0), noise = unit.log.at(-1).noise, d = uneven('cleaned', 1);
    ok(c.runs === 1 && noise.ob.join() === BL.join() && c.words.every((v) => v === noise.black) && c.grey.every((v, k) => Math.abs(v - alone[k]) < 1), `four unequal black levels: unit 11 takes ${noise.ob} to ${noise.black}, the development ${c.words}, a grey ${c.grey}`);
    ok(d.runs === 0 && d.words.join() === BL.join() && d.image.results[0].developed === 1 && d.grey.every((v, k) => Math.abs(v - alone[k]) < 1), `(control) a frame marked as cleaned: ${d.runs} runs of unit 11, the development its own four ${d.words}, a grey ${d.grey}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 1200)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

export async function shotsSession() {
  const t = tester(), { ok } = t, { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs'), { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs'), { SdCard } = await import('../src/lab/sdcard.mjs');
  const start = async (card, card2 = null) => {
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} }, ...(card2 && { card2: { open: () => card2, save() {} } }) };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native' }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const x = await opened({ pl, s, lab, ca: s.camapp, idle });
    idle(1500); x.change({ liveview: true, preset: 'grey', focus_m: FAR });
    return x;
  };
  const first = new SdCard(), stopped = (e) => ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 1200)}`), close = (x) => { try { x?.pl.close_session(); } catch { /* closed */ } };
  let x = null;
  try {
    x = await start(first);
    const a = shoot(x, 'still');
    ok(a.image?.results?.[0]?.developed === 1 && x.rec.develop === null && x.pipe.develop === null, `a still is computed, and its picture not kept: ${J(a.image?.results?.[0])}, ${x.rec.develop === null ? 'none' : 'kept'}`);
    // RAW + JPEG: the JPEG is computed, and the .ORF's run of its own, with the masks of a picture smaller than the still
    // (docs/hle-gaps/4.3.md 4.3.121), makes the preview the file has without the option; so does a RAW file alone
    x.s.set_group(10, [1, 1]); x.idle(300);
    const w = shoot(x, 'raw-jpeg'), [jp, orf] = w.image?.results ?? [];
    ok(w.jpg && w.image?.results?.length === 2 && jp.developed === 1 && orf.developed === undefined && orf.native && orf.preview.w === 3200 && x.pl.stand_ins_in_use().includes('A-STILLENC-1'), `RAW + JPEG: the JPEG computed, the .ORF's preview the lab's: ${J(w.image?.results)}`);
    x.s.set_group(10, [4, 1]); x.idle(300);
    const n = x.rec.images.length, only = shoot(x, 'raw').image, said = x.rec.st.log.filter(([, l]) => /^S-IMGDEV/.test(l)).at(-1)?.[1];
    ok(x.rec.images.length === n + 1 && only.results?.length === 1 && only.results[0].native && only.results[0].developed === undefined && /has a RAW file alone: its preview is the lab's/.test(said ?? ''), `a RAW file alone: ${J(only?.results)}, ${said}`);
    // the Digital Tele-converter stops: the units' model does not have its masks
    x.s.set_group(10, [0, 1]); x.idle(300); x.s.set(571, 2108); x.idle(300); x.s.key('front1', 'down'); x.ca.pump(); x.idle(300); x.s.key('front1', 'up'); x.ca.pump(); x.idle(600);
    let stop = '';
    try { shoot(x, 'tele'); } catch (e) { stop = String(e?.message ?? e); }
    ok(/^S-IMGDEV: the shot \d+'s picture is not computed .*with OM_EMU_REC_WB=run neither; without the option .*0x99900008.*the codec's encode/.test(stop), `the Digital Tele-converter stops by name: ${stop.slice(0, 500) || 'recorded'}`);
  } catch (e) { stopped(e); } finally { close(x); }
  // (the second slot's card is the first session's, which the firmware formatted: test_bracket.mjs)
  x = null;
  try {
    first.state = 'idle'; first.selected = false; first.bus4 = false;
    x = await start(new SdCard(), first);
    x.s.set(1129, 3); x.idle(300); x.s.set_group(1096, [5, 0]); x.idle(300);
    const { image } = shoot(x, 'slots'), [p, q] = image?.results ?? [], e = image?.encodes ?? [];
    ok(p?.developed === 1 && q?.developed === 2 && e.map((v) => v.slot).join() === '0,1' && p.prim.len > q.prim.len && e[0].size === p.prim.len + 41984 && e[1].size === q.prim.len + 41984 && image.reply.size === e[0].size && image.reply.size2 === e[1].size,
      `Dual Independent with two qualities: a computed picture of its own length for each card: ${p?.prim.len}, ${q?.prim.len}, REC_FILE's reply ${image?.reply?.size}, ${image?.reply?.size2}`);
  } catch (e) { stopped(e); } finally { close(x); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { units: ['the stages\' arithmetic', imgdevUnits], chain: ['the chain', chainUnits], session: ['a still computed from its frame', developSession], direct: ['the form without unit 11', directSession], ...(MODEL === 'E143' && { shots: ['the shots it leaves, and two cards', shotsSession] }), scenes: ['the lab\'s scenes computed', sceneSession] };
  const asked = process.argv.slice(2), run = Object.entries(parts).filter(([k]) => !asked.length ? k !== 'scenes' : asked.includes(k));
  let bad = run.length ? 0 : 1;
  for (const [k, [what, f]] of run) {
    const r = await f();
    console.log(`${k === 'units' || k === 'chain' ? '' : `${MODEL}: `}${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
