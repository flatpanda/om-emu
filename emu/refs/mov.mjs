// An independent reader of a QuickTime movie file and of the plain H.264 the lab's movie file holds, written from the
// specifications (QuickTime File Format; ISO/IEC 14496-15 5.3; ITU-T H.264 7.3 and 9.1), not from src/lab/movfile.mjs
// or the firmware, to check the files the lab's card holds (test/test_movfile.mjs).
//   atoms(bytes, at, end, last) -> [{type, at, data, end}] of one level (data: where its payload starts); last: an atom
//                     of the size 0 goes on to the end, as the format has it for the file's last atom (the default for the
//                     whole file's level)
//   readMov(bytes) -> {top: the top level's types, brand, timescale, duration, tracks, udta}; a track is {id, type
//                     ('vide', 'soun', 'tmcd'), width, height, timescale, duration, format, entry, samples}: samples
//                     {count, time (the sum of the time table), sync, at(i) -> [offset, length]}, entry the sample
//                     description's own fields, chunks [[offset, samples], ...]; an inconsistent table, or a sample
//                     outside every mdat, is an error
//   readAvc(bytes, track) -> {sps, pps, pictures: [{type: 'intra', 'pcm' or 'skip', frame_num}], sample(x, y, i) ->
//                     [Y, Cb, Cr] of picture i (none given: the first)} of a track whose sync samples are IDR pictures,
//                     Intra_16x16 (without the plane prediction) or I_PCM throughout, unfiltered, and whose others skip
//                     every macroblock; any other coding is an error
//   readMain(bytes, track) -> {sps: {profile, level, size, reorder}, pictures: [{type: 'I', 'P' or 'B', idr, ref,
//                     frame_num, order (picture order count from the last IDR picture)}]} of a track whose samples are an
//                     access unit delimiter and one slice each, Main profile: an IDR picture of I_16x16 macroblocks
//                     with the DC prediction and no residual (all 128), the others skipped throughout; the order of the
//                     types, frame_num and the reorder depth are checked [7.4.3, 8.2.1, C.4.5.3]
const W32 = (b, o) => b[o] * 0x1000000 + (b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]), W16 = (b, o) => b[o] << 8 | b[o + 1];
const text = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));
export function atoms(b, at = 0, end = b.length, last = at === 0 && end === b.length) {
  const out = [];
  for (let o = at; o < end;) {
    if (o + 8 > end) throw new Error(`atoms: ${end - o} bytes left at ${o}`);
    const size = W32(b, o) || (last && end - o);
    if (size < 8 || o + size > end) throw new Error(`atoms: '${text(b, o + 4, 4)}' at ${o} has size ${size}, its parent ends at ${end}`);
    out.push({ type: text(b, o + 4, 4), at: o, data: o + 8, end: o + size });
    o += size;
  }
  return out;
}
const only = (list, type, where) => {
  const f = list.filter((a) => a.type === type);
  if (f.length !== 1) throw new Error(`readMov: ${f.length} '${type}' in ${where}`);
  return f[0];
};
function readTrack(b, trak, mdats) {
  const T = atoms(b, trak.data, trak.end), kh = only(T, 'tkhd', 'trak').data, M = atoms(b, only(T, 'mdia', 'trak').data, only(T, 'mdia', 'trak').end);
  const mh = only(M, 'mdhd', 'mdia').data, type = text(b, only(M, 'hdlr', 'mdia').data + 8, 4), minf = only(M, 'minf', 'mdia');
  if (b[kh] !== 0 || b[mh] !== 0) throw new Error('readMov: a tkhd or mdhd that is not version 0');
  const S = only(atoms(b, minf.data, minf.end), 'stbl', 'minf'), tables = atoms(b, S.data, S.end), of = (t) => only(tables, t, 'stbl').data;
  const sd = of('stsd');
  if (W32(b, sd + 4) !== 1) throw new Error('readMov: not one sample description');
  const e = sd + 8, format = text(b, e + 4, 4), entry = { size: W32(b, e) };
  if (type === 'vide') Object.assign(entry, { width: W16(b, e + 32), height: W16(b, e + 34), avcC: only(atoms(b, e + 86, e + entry.size), 'avcC', format) });
  if (type === 'soun') {
    const v = W16(b, e + 16);
    if (v === 0 || v === 1) Object.assign(entry, { channels: W16(b, e + 24), bits: W16(b, e + 26), rate: W32(b, e + 32) / 65536 });
    else if (v === 2) Object.assign(entry, { channels: W32(b, e + 48), bits: W32(b, e + 56), rate: new DataView(b.buffer, b.byteOffset).getFloat64(e + 40), flags: W32(b, e + 60) });
    else throw new Error(`readMov: a sound description of version ${v}`);
  }
  if (type === 'tmcd') Object.assign(entry, { flags: W32(b, e + 20), timescale: W32(b, e + 24), frame: W32(b, e + 28), frames: b[e + 32] });
  // the tables: samples' times, sizes and places
  const st = of('stts'), sz = of('stsz'), sc = of('stsc'), co = of('stco');
  let n = 0, time = 0;
  for (let i = 0; i < W32(b, st + 4); i++) { n += W32(b, st + 8 + 8 * i); time += W32(b, st + 8 + 8 * i) * W32(b, st + 12 + 8 * i); }
  const one = W32(b, sz + 4), count = W32(b, sz + 8), chunks = W32(b, co + 4), runs = W32(b, sc + 4), size = (i) => one || W32(b, sz + 12 + 4 * i);
  if (n !== count) throw new Error(`readMov: ${type}: the time table has ${n} samples, the sizes ${count}`);
  const start = [];                                                              // [first sample, offset] of each chunk
  for (let c = 1, i = 0, r = 0; c <= chunks; c++) {
    while (r + 1 < runs && W32(b, sc + 8 + 12 * (r + 1)) <= c) r++;
    start.push([i, W32(b, co + 4 + 4 * c)]);
    i += W32(b, sc + 12 + 12 * r);
    if (c === chunks && i !== count) throw new Error(`readMov: ${type}: the chunks hold ${i} samples, the sizes ${count}`);
  }
  const at = (i) => {
    const [first, base] = start.findLast(([f]) => f <= i);
    let o = base;
    if (one) o += one * (i - first); else for (let k = first; k < i; k++) o += size(k);
    if (!mdats.some((m) => o >= m.data && o + size(i) <= m.end)) throw new Error(`readMov: ${type}: sample ${i} at ${o} is in no mdat`);
    return [o, size(i)];
  };
  if (count) { at(0); at(count - 1); }
  const ss = tables.find((a) => a.type === 'stss'), runsOf = start.map(([f, o], i) => [o, (start[i + 1]?.[0] ?? count) - f]);
  return { id: W32(b, kh + 12), type, width: W32(b, kh + 76) / 65536, height: W32(b, kh + 80) / 65536, timescale: W32(b, mh + 12), duration: W32(b, mh + 16), format, entry,
    samples: { count, time, at, chunks: runsOf, sync: ss ? Array.from({ length: W32(b, ss.data + 4) }, (_, i) => W32(b, ss.data + 8 + 4 * i)) : null } };
}
export function readMov(b) {
  const top = atoms(b), mdats = top.filter((a) => a.type === 'mdat'), moov = only(top, 'moov', 'the file'), M = atoms(b, moov.data, moov.end), h = only(M, 'mvhd', 'moov').data;
  if (b[h] !== 0) throw new Error('readMov: mvhd is not version 0');
  const u = M.find((a) => a.type === 'udta');
  return { top: top.map((a) => a.type), brand: text(b, only(top, 'ftyp', 'the file').data, 4), timescale: W32(b, h + 12), duration: W32(b, h + 16),
    tracks: M.filter((a) => a.type === 'trak').map((t) => readTrack(b, t, mdats)), udta: u ? b.subarray(u.at, u.end) : null };
}

class Reader {
  constructor(b) { this.b = b; this.n = 0; }
  u(k) { let v = 0; for (; k; k--, this.n++) { if (this.n >> 3 >= this.b.length) throw new Error('readAvc: past the end'); v = v * 2 + (this.b[this.n >> 3] >> (7 - (this.n & 7)) & 1); } return v; }
  ue() { let z = 0; while (!this.u(1)) z++; return 2 ** z - 1 + this.u(z); }
  se() { const v = this.ue(); return v & 1 ? (v + 1) / 2 : -v / 2; }
  end() { if (this.u(1) !== 1) throw new Error('readAvc: no stop bit'); while (this.n & 7) if (this.u(1)) throw new Error('readAvc: bits after the stop bit'); if (this.n >> 3 !== this.b.length) throw new Error(`readAvc: ${this.b.length - (this.n >> 3)} bytes after the end`); }
}
const rbsp = (nal) => {                                                          // without the emulation prevention's bytes
  const out = new Uint8Array(nal.length);
  let n = 0, z = 0;
  for (const v of nal) {
    if (z >= 2 && v === 3) { z = 0; continue; }
    if (z >= 2 && v < 3) throw new Error('readAvc: a start code inside a NAL unit');
    out[n++] = v;
    z = v ? 0 : z + 1;
  }
  return out.subarray(0, n);
};
// ---- CAVLC [ITU-T H.264 9.2], the codes as the standard prints them. TOKEN: coeff_token [Table 9-5] for nC 0 and 1, 2
// and 3, 4 to 7, and for a chroma DC block, in the order total_coeff 0, 1, 2 .. and in each trailing_ones 0 .. 3.
// ZEROS: total_zeros by total_coeff [Tables 9-7, 9-8], ZEROS_DC of a chroma DC block [9-9 (a)], RUN: run_before by
// zerosLeft [9-10], the last for more than 6
const TOKEN = [
  '1 000101 01 00000111 000100 001 000000111 00000110 0000101 00011 0000000111 000000110 00000101 000011 ' +
    '00000000111 0000000110 000000101 0000100 0000000001111 00000000110 0000000101 00000100 0000000001011 ' +
    '0000000001110 00000000101 000000100 0000000001000 0000000001010 0000000001101 0000000100 00000000001111 ' +
    '00000000001110 0000000001001 00000000100 00000000001011 00000000001010 00000000001101 0000000001100 ' +
    '000000000001111 000000000001110 00000000001001 00000000001100 000000000001011 000000000001010 000000000001101 ' +
    '00000000001000 0000000000001111 000000000000001 000000000001001 000000000001100 0000000000001011 ' +
    '0000000000001110 0000000000001101 000000000001000 0000000000000111 0000000000001010 0000000000001001 ' +
    '0000000000001100 0000000000000100 0000000000000110 0000000000000101 0000000000001000',
  '11 001011 10 000111 00111 011 0000111 001010 001001 0101 00000111 000110 000101 0100 00000100 0000110 0000101 ' +
    '00110 000000111 00000110 00000101 001000 00000001111 000000110 000000101 000100 00000001011 00000001110 ' +
    '00000001101 0000100 000000001111 00000001010 00000001001 000000100 000000001011 000000001110 000000001101 ' +
    '00000001100 000000001000 000000001010 000000001001 00000001000 0000000001111 0000000001110 0000000001101 ' +
    '000000001100 0000000001011 0000000001010 0000000001001 0000000001100 0000000000111 00000000001011 ' +
    '0000000000110 0000000001000 00000000001001 00000000001000 00000000001010 0000000000001 00000000000111 ' +
    '00000000000110 00000000000101 00000000000100',
  '1111 001111 1110 001011 01111 1101 001000 01100 01110 1100 0001111 01010 01011 1011 0001011 01000 01001 1010 ' +
    '0001001 001110 001101 1001 0001000 001010 001001 1000 00001111 0001110 0001101 01101 00001011 00001110 0001010 ' +
    '001100 000001111 00001010 00001101 0001100 000001011 000001110 00001001 00001100 000001000 000001010 000001101 ' +
    '00001000 0000001101 000000111 000001001 000001100 0000001001 0000001100 0000001011 0000001010 0000000101 ' +
    '0000001000 0000000111 0000000110 0000000001 0000000100 0000000011 0000000010',
  '01 000111 1 000100 000110 001 000011 0000011 0000010 000101 000010 00000011 00000010 0000000',
].map((t) => t.split(' '));
const ZEROS = [
  '1 011 010 0011 0010 00011 00010 000011 000010 0000011 0000010 00000011 00000010 000000011 000000010 000000001',
  '111 110 101 100 011 0101 0100 0011 0010 00011 00010 000011 000010 000001 000000',
  '0101 111 110 101 0100 0011 100 011 0010 00011 00010 000001 00001 000000',
  '00011 111 0101 0100 110 101 100 0011 011 0010 00010 00001 00000',
  '0101 0100 0011 111 110 101 100 011 0010 00001 0001 00000',
  '000001 00001 111 110 101 100 011 010 0001 001 000000',
  '000001 00001 101 100 011 11 010 0001 001 000000',
  '000001 0001 00001 011 11 10 010 001 000000',
  '000001 000000 0001 11 10 001 01 00001',
  '00001 00000 001 11 10 01 0001',
  '0000 0001 001 010 1 011',
  '0000 0001 01 1 001',
  '000 001 1 01',
  '00 01 1',
  '0 1',
].map((t) => t.split(' '));
const ZEROS_DC = [
  '1 01 001 000',
  '1 01 00',
  '1 0',
].map((t) => t.split(' '));
const RUN = [
  '1 0',
  '1 01 00',
  '11 10 01 00',
  '11 10 01 001 000',
  '11 10 011 010 001 000',
  '11 000 001 011 010 101 100',
  '111 110 101 100 011 010 001 0001 00001 000001 0000001 00000001 000000001 0000000001 00000000001',
].map((t) => t.split(' '));
const PLACES = Array.from({ length: 17 }, (_, n) => Array.from({ length: Math.min(n, 3) + 1 }, (_, t) => [n, t])).flat();
// a list of codes as a tree of pairs, a leaf the code's index
const tree = (codes) => { const root = []; codes.forEach((c, i) => { let n = root; for (let k = 0; k < c.length - 1; k++) n = n[+c[k]] ??= []; n[+c.at(-1)] = i; }); return root; };
const T = { token: TOKEN.map(tree), zeros: ZEROS.map(tree), zeros_dc: ZEROS_DC.map(tree), run: RUN.map(tree) };
const leaf = (r, node, what) => { while (typeof node === 'object') node = node[r.u(1)]; if (node === undefined) throw new Error(`readAvc: no ${what}`); return node; };
// residual_block: the levels in scan order, `most` of them, and their count (null: none)
function block(r, nC, most) {
  let n, ones;
  if (nC >= 8) { const v = r.u(6); [n, ones] = v === 3 ? [0, 0] : [(v >> 2) + 1, v & 3]; } else [n, ones] = PLACES[leaf(r, T.token[nC === -1 ? 3 : nC < 2 ? 0 : nC < 4 ? 1 : 2], 'coeff_token')];
  if (!n) return null;
  if (n > most) throw new Error(`readAvc: ${n} coefficients in a block of ${most}`);
  const levels = [];
  for (let suffix = n > 10 && ones < 3 ? 1 : 0; levels.length < n;) {
    if (levels.length < ones) { levels.push(r.u(1) ? -1 : 1); continue; }
    let prefix = 0;
    while (!r.u(1)) prefix++;
    if (prefix > 15) throw new Error(`readAvc: level_prefix ${prefix} in a Baseline stream`);
    let code = Math.min(15, prefix) * 2 ** suffix;                                       // [9.2.2.1]
    const size = prefix === 14 && suffix === 0 ? 4 : prefix === 15 ? 12 : suffix;
    if (size) code += r.u(size);
    if (prefix === 15 && suffix === 0) code += 15;
    if (levels.length === ones && ones < 3) code += 2;
    levels.push(code % 2 ? (-code - 1) / 2 : (code + 2) / 2);
    if (suffix === 0) suffix = 1;
    if (Math.abs(levels.at(-1)) > 3 * 2 ** (suffix - 1) && suffix < 6) suffix++;
  }
  let zeros = n === most ? 0 : leaf(r, (nC === -1 ? T.zeros_dc : T.zeros)[n - 1], 'total_zeros');
  const runs = levels.map((_, i) => { if (i === n - 1) return zeros; if (!zeros) return 0; const v = leaf(r, T.run[Math.min(zeros, 7) - 1], 'run_before'); zeros -= v; return v; });
  if (zeros < 0) throw new Error('readAvc: more zeros than total_zeros');
  const out = new Array(most).fill(0);
  let at = -1;
  for (let i = n - 1; i >= 0; i--) { at += runs[i] + 1; if (at >= most) throw new Error('readAvc: a coefficient past the block'); out[at] = levels[i]; }
  return { n, out };
}
// ---- the transforms as the standard writes them [8.5.6 .. 8.5.12]: matrices c[row][column]
const SCAN = [[0, 0], [0, 1], [1, 0], [2, 0], [1, 1], [0, 2], [0, 3], [1, 2], [2, 1], [3, 0], [3, 1], [2, 2], [1, 3], [2, 3], [3, 2], [3, 3]];
const V = [[10, 16, 13], [11, 18, 14], [13, 20, 16], [14, 23, 18], [16, 25, 20], [18, 29, 23]];
const LEVEL_SCALE = (m, i, j) => 16 * V[m][i % 2 === 0 && j % 2 === 0 ? 0 : i % 2 === 1 && j % 2 === 1 ? 1 : 2];
const times = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
const H4 = [[1, 1, 1, 1], [1, 1, -1, -1], [1, -1, -1, 1], [1, -1, 1, -1]], H2 = [[1, 1], [1, -1]];
const QPC = [29, 30, 31, 32, 32, 33, 34, 34, 35, 35, 36, 36, 37, 37, 37, 38, 38, 38, 39, 39, 39, 39];
function lumaDcOf(levels, qp) {
  const c = [0, 1, 2, 3].map(() => [0, 0, 0, 0]), s = LEVEL_SCALE(qp % 6, 0, 0), e = Math.floor(qp / 6);
  levels?.out.forEach((v, k) => { const [i, j] = SCAN[k]; c[i][j] = v; });
  return times(times(H4, c), H4).map((r) => r.map((f) => (qp >= 36 ? f * s * 2 ** (e - 6) : Math.floor((f * s + 2 ** (5 - e)) / 2 ** (6 - e)))));
}
const chromaDcOf = (levels, qp) => { const [a, b, c, d] = levels?.out ?? [0, 0, 0, 0]; return times(times(H2, [[a, b], [c, d]]), H2).map((r) => r.map((f) => Math.floor(f * LEVEL_SCALE(qp % 6, 0, 0) * 2 ** Math.floor(qp / 6) / 32))); };
// the residual samples [row][column] of a block from its DC value and its 15 levels (null: none)
const NOTHING = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
function residue(dc, ac, qp) {
  if (!dc && !ac) return NOTHING;
  const d = [0, 1, 2, 3].map(() => [0, 0, 0, 0]), half = (v) => Math.floor(v / 2);
  d[0][0] = dc;
  ac?.out.forEach((v, k) => { const [i, j] = SCAN[k + 1], x = v * LEVEL_SCALE(qp % 6, i, j); d[i][j] = qp >= 24 ? x * 2 ** (Math.floor(qp / 6) - 4) : Math.floor((x + 2 ** (3 - Math.floor(qp / 6))) / 2 ** (4 - Math.floor(qp / 6))); });
  const line = ([a, b, c, e]) => { const p = a + c, q = a - c, r = half(b) - e, s = b + half(e); return [p + s, q + r, q - r, p - s]; };
  const f = d.map(line), g = [0, 1, 2, 3].map((j) => line(f.map((r) => r[j])));
  return [0, 1, 2, 3].map((i) => g.map((col) => Math.floor((col[i] + 32) / 64)));
}
const clip = (v) => Math.max(0, Math.min(255, v));
// a component's picture: its samples, the counts of its 4 x 4 blocks, and what the prediction and nC need
class Plane {
  constructor(w, h) { this.w = w; this.s = new Uint8Array(w * h); this.bw = w / 4; this.counts = new Uint8Array(w * h / 16); }
  nC(bx, by) { const a = bx > 0 ? this.counts[by * this.bw + bx - 1] : null, b = by > 0 ? this.counts[(by - 1) * this.bw + bx] : null; return a !== null && b !== null ? Math.floor((a + b + 1) / 2) : a ?? b ?? 0; }
  add(x, y, pred, r) { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) this.s[(y + i) * this.w + x + j] = clip(pred(x + j, y + i) + r[i][j]); }
}
// macroblock_layer of an Intra_16x16 macroblock [7.3.5, 8.3.3, 8.3.4] at mx, my; planes: Y, Cb, Cr; returns its
// quantizer
function intra16(r, type, mx, my, [Y, ...C], qp) {
  const mode = (type - 1) % 4, coded = Math.floor((type - 1) / 4) % 3, cmode = r.ue(), x0 = 16 * mx, y0 = 16 * my, x1 = 8 * mx, y1 = 8 * my;
  qp = (qp + r.se() + 52) % 52;
  // (n samples above a component's macroblock and n to its left; the mean of those there are, 128 without any)
  const sides = (P, x, y, n) => [my ? Array.from({ length: n }, (_, i) => P.s[(y - 1) * P.w + x + i]) : null, mx ? Array.from({ length: n }, (_, i) => P.s[(y + i) * P.w + x - 1]) : null];
  const mean = (...lists) => { const l = lists.filter(Boolean).flat(); return l.length ? Math.floor((l.reduce((p, q) => p + q, 0) + l.length / 2) / l.length) : 128; };
  if (mode === 3 || cmode === 3 || (mode === 0 && !my) || (mode === 1 && !mx) || (cmode === 2 && !my) || (cmode === 1 && !mx)) throw new Error(`readAvc: macroblock ${mx}, ${my}: prediction ${mode}, ${cmode}`);
  const [above, beside] = sides(Y, x0, y0, 16), flat = mean(above, beside), luma = [(x) => above[x - x0], (_, y) => beside[y - y0], () => flat][mode];
  const dc = lumaDcOf(block(r, Y.nC(4 * mx, 4 * my), 16), qp);
  for (let k = 0; k < 16; k++) {
    const bx = (k & 1) + 2 * (k >> 2 & 1), by = (k >> 1 & 1) + 2 * (k >> 3), ac = type > 12 ? block(r, Y.nC(4 * mx + bx, 4 * my + by), 15) : null;
    Y.counts[(4 * my + by) * Y.bw + 4 * mx + bx] = ac?.n ?? 0;
    Y.add(x0 + 4 * bx, y0 + 4 * by, luma, residue(dc[by][bx], ac, qp));
  }
  const qc = qp < 30 ? qp : QPC[qp - 30], dcs = C.map(() => chromaDcOf(coded ? block(r, -1, 4) : null, qc));
  C.forEach((P, c) => {
    // (DC: a 4 x 4 block takes the samples beside itself, the one right of the first those above alone, the one below it
    // those to the left, where there are any)
    const [top, side] = sides(P, x1, y1, 8), part = (l, k) => l && l.slice(4 * k, 4 * k + 4);
    const means = [0, 1, 2, 3].map((k) => { const a = part(top, k % 2), b = part(side, k >> 1); return k === 1 ? mean(a ?? b) : k === 2 ? mean(b ?? a) : mean(a, b); });
    for (let k = 0; k < 4; k++) {
      const bx = k % 2, by = k >> 1, ac = coded === 2 ? block(r, P.nC(2 * mx + bx, 2 * my + by), 15) : null;
      P.counts[(2 * my + by) * P.bw + 2 * mx + bx] = ac?.n ?? 0;
      P.add(x1 + 4 * bx, y1 + 4 * by, [() => means[k], (_, y) => side[y - y1], (x) => top[x - x1]][cmode], residue(dcs[c][by][bx], ac, qc));
    }
  });
  return qp;
}
export function readAvc(b, track) {
  const c = track.entry.avcC.data, sl = W16(b, c + 6), pl = W16(b, c + 9 + sl);
  if (b[c] !== 1 || (b[c + 4] & 3) !== 3 || (b[c + 5] & 31) !== 1 || b[c + 8 + sl] !== 1) throw new Error('readAvc: not one SPS, one PPS and 4-byte lengths');
  const s = new Reader(rbsp(b.subarray(c + 8, c + 8 + sl))), sps = {};
  if (s.u(8) !== 0x67) throw new Error('readAvc: no SPS');
  sps.profile = s.u(8); s.u(8); sps.level = s.u(8); s.ue();
  if (sps.profile !== 66) throw new Error(`readAvc: profile ${sps.profile}`);
  sps.frame_num_bits = 4 + s.ue();
  if ((sps.poc = s.ue()) !== 2) throw new Error(`readAvc: picture order type ${sps.poc}`);
  sps.refs = s.ue(); s.u(1);
  sps.mbs = [s.ue() + 1, s.ue() + 1];
  if (s.u(1) !== 1) throw new Error('readAvc: field coding');
  s.u(1);
  const crop = s.u(1) ? [s.ue(), s.ue(), s.ue(), s.ue()] : [0, 0, 0, 0];
  sps.size = [16 * sps.mbs[0] - 2 * (crop[0] + crop[1]), 16 * sps.mbs[1] - 2 * (crop[2] + crop[3])];
  if (s.u(1)) {
    if (s.u(1) && s.u(8) === 255) s.u(32);
    if (s.u(1)) s.u(1);
    if (s.u(1)) { s.u(3); sps.full_range = s.u(1); if (s.u(1)) { s.u(16); sps.matrix = s.u(8); } }
    if (s.u(1)) { s.ue(); s.ue(); }
    if (s.u(1)) { sps.tick = s.u(32); sps.time_scale = s.u(32); s.u(1); }
    if (s.u(4)) throw new Error('readAvc: HRD, pic_struct or a restriction');
  }
  s.end();
  const p = new Reader(rbsp(b.subarray(c + 11 + sl, c + 11 + sl + pl))), pps = {};
  if (p.u(8) !== 0x68) throw new Error('readAvc: no PPS');
  p.ue(); p.ue();
  if (p.u(1)) throw new Error('readAvc: CABAC');
  pps.poc = p.u(1);
  if (p.ue() || p.ue() || p.ue() || p.u(3)) throw new Error('readAvc: slice groups, more references or weights');
  pps.quant = 26 + p.se(); p.se();
  if (p.se()) throw new Error('readAvc: a chroma quantizer of its own');
  pps.deblocking = p.u(1); p.u(1);
  if (p.u(1)) throw new Error('readAvc: redundant pictures');
  p.end();
  const total = sps.mbs[0] * sps.mbs[1], pictures = [], shows = [], syncs = new Set(track.samples.sync ?? []);
  let planes = null, kind = null, held = null, behind = 0, last = null;                          // (behind: pictures since the last IDR one, last: its idr_pic_id)
  for (let i = 0; i < track.samples.count; i++) {
    const [o, n] = track.samples.at(i);
    if (W32(b, o) !== n - 4) throw new Error(`readAvc: sample ${i} is not one NAL unit`);
    const raw = rbsp(b.subarray(o + 4, o + n)), r = new Reader(raw), idr = r.u(8) === 0x65;
    if (!idr && raw[0] !== 0x41) throw new Error(`readAvc: NAL unit type ${raw[0] & 31} in sample ${i}`);
    if (r.ue() !== 0) throw new Error(`readAvc: sample ${i} starts at a later macroblock`);
    const type = r.ue() % 5; r.ue();
    const frame_num = r.u(sps.frame_num_bits);
    behind = idr ? 0 : behind + 1;
    if (idr !== syncs.has(i + 1) || (i === 0 && !idr) || type !== (idr ? 2 : 0) || frame_num !== behind % 2 ** sps.frame_num_bits) throw new Error(`readAvc: sample ${i}: slice type ${type}, frame_num ${frame_num}`);
    if (idr) { const id = r.ue(); if (id === last) throw new Error(`readAvc: sample ${i}: two IDR pictures in a row with idr_pic_id ${id}`); last = id; r.u(2); } else if (r.u(3)) throw new Error(`readAvc: sample ${i} changes its references`);
    const quant = pps.quant + r.se();
    if (pps.deblocking && r.ue() !== 1) throw new Error(`readAvc: sample ${i} is deblocked`);
    if (idr) {
      // (the same bits behind the header as in the last intra picture: the same picture, decoded once)
      const rest = raw.subarray(r.n >> 3), bits = r.n & 7, first = rest[0] & 255 >> bits;
      if (held?.bits === bits && held.first === first && held.quant === quant && held.rest.length === rest.length && held.rest.every((v, k) => v === rest[k] || !k)) r.n = held.end;
      else {
        planes = [new Plane(16 * sps.mbs[0], 16 * sps.mbs[1]), ...[1, 2].map(() => new Plane(8 * sps.mbs[0], 8 * sps.mbs[1]))];
        let qp = quant;
        kind = null;
        for (let m = 0; m < total; m++) {
          const mb = r.ue(), mx = m % sps.mbs[0], my = Math.floor(m / sps.mbs[0]), now = mb === 25 ? 'pcm' : 'intra';
          if (mb < 1 || mb > 25 || (kind ?? now) !== now) throw new Error(`readAvc: macroblock ${m} has type ${mb}, neither I_PCM nor Intra_16x16 throughout`);
          kind = now;
          if (now === 'intra') { qp = intra16(r, mb, mx, my, planes, qp); continue; }
          while (r.n & 7) if (r.u(1)) throw new Error(`readAvc: macroblock ${m}: an alignment bit set`);
          let k = r.n >> 3;
          planes.forEach((P, c) => { const n = c ? 8 : 16; for (let y = 0; y < n; y++, k += n) P.s.set(raw.subarray(k, k + n), (n * my + y) * P.w + n * mx); });
          r.n += 8 * 384;
        }
        held = { rest, bits, first, quant, end: r.n };
      }
    } else { const run = r.ue(); if (run !== total) throw new Error(`readAvc: sample ${i} skips ${run} of ${total} macroblocks`); }
    r.end();
    pictures.push({ type: idr ? kind : 'skip', frame_num });
    shows.push(planes);
  }
  const sample = (x, y, i = 0) => {
    const [Y, Cb, Cr] = shows[i], c = (y >> 1) * Cb.w + (x >> 1);
    return [Y.s[y * Y.w + x], Cb.s[c], Cr.s[c]];
  };
  return { sps, pps, pictures, sample };
}

export function readMain(b, track) {
  const c = track.entry.avcC.data, sl = W16(b, c + 6), pl = W16(b, c + 9 + sl), bad = (why) => { throw new Error(`readMain: ${why}`); };
  if (b[c] !== 1 || (b[c + 4] & 3) !== 3 || (b[c + 5] & 31) !== 1 || b[c + 8 + sl] !== 1) bad('not one SPS, one PPS and 4-byte lengths');
  if (b[c + 1] !== b[c + 9] || b[c + 2] !== b[c + 10] || b[c + 3] !== b[c + 11]) bad('avcC names another profile or level than its SPS');
  const s = new Reader(rbsp(b.subarray(c + 8, c + 8 + sl))), sps = {};
  if (s.u(8) !== 0x67) bad('no SPS');
  sps.profile = s.u(8); s.u(8); sps.level = s.u(8); s.ue();
  if (sps.profile !== 77) bad(`profile ${sps.profile}`);
  const frame_num_bits = 4 + s.ue();
  if (s.ue() !== 0) bad('a picture order type that is not 0');
  const order_bits = 4 + s.ue();
  sps.refs = s.ue(); s.u(1);
  const mbs = [s.ue() + 1, s.ue() + 1];
  if (s.u(1) !== 1) bad('field coding');
  s.u(1);
  const crop = s.u(1) ? [s.ue(), s.ue(), s.ue(), s.ue()] : [0, 0, 0, 0];
  sps.size = [16 * mbs[0] - 2 * (crop[0] + crop[1]), 16 * mbs[1] - 2 * (crop[2] + crop[3])];
  if (!s.u(1) || s.u(8)) bad('a VUI of another form than its bitstream restriction alone');
  if (!s.u(1)) bad('no bitstream restriction');
  s.u(1); s.ue(); s.ue(); s.ue(); s.ue(); sps.reorder = s.ue(); sps.buffered = s.ue();
  s.end();
  const p = new Reader(rbsp(b.subarray(c + 11 + sl, c + 11 + sl + pl)));
  if (p.u(8) !== 0x68) bad('no PPS');
  p.ue(); p.ue();
  if (p.u(2) || p.ue() || p.ue() || p.ue() || p.u(3)) bad('CABAC, slice groups, more references or weights');
  p.se(); p.se(); p.se();
  if (p.u(1) !== 1 || p.u(2)) bad('no loop filter control, or redundant pictures');
  p.end();
  const total = mbs[0] * mbs[1], pictures = [], syncs = new Set(track.samples.sync ?? []);
  let last = null, refs = 0;                                        // (last: the last IDR picture's id, refs: reference pictures since)
  for (let i = 0; i < track.samples.count; i++) {
    const [o, n] = track.samples.at(i), d = W32(b, o), k = o + 4 + d;
    if (d !== 2 || b[o + 4] !== 9 || W32(b, k) !== n - 8 - d) bad(`sample ${i} is not a delimiter and one NAL unit`);
    const head = b[k + 4], idr = (head & 31) === 5, ref = head >> 5, r = new Reader(rbsp(b.subarray(k + 4, o + n)));
    r.u(8);
    if (!idr && (head & 31) !== 1) bad(`NAL unit type ${head & 31} in sample ${i}`);
    if (r.ue() !== 0) bad(`sample ${i} starts at a later macroblock`);
    const kind = 'PBI'[r.ue() % 5]; r.ue();
    if (b[o + 5] >> 5 !== 'IPB'.indexOf(kind)) bad(`sample ${i}: the delimiter says ${b[o + 5] >> 5}, the slice ${kind}`);
    const frame_num = r.u(frame_num_bits);
    if (idr) { const id = r.ue(); if (id === last) bad(`sample ${i}: two IDR pictures in a row with idr_pic_id ${id}`); last = id; refs = 0; }
    if (idr !== syncs.has(i + 1) || (kind === 'I') !== idr || (i === 0 && !idr) || (kind === 'B') !== (ref === 0) || frame_num !== refs) bad(`sample ${i}: ${kind}, nal_ref_idc ${ref}, frame_num ${frame_num} after ${refs} reference pictures`);
    const lsb = r.u(order_bits), order = lsb < 2 ** (order_bits - 1) ? lsb : lsb - 2 ** order_bits;
    if (kind === 'B' && r.u(1) !== 1) bad(`sample ${i}: temporal direct prediction`);
    if (r.u({ I: 2, P: 3, B: 3 }[kind])) bad(`sample ${i} changes its references`);
    r.se();
    if (r.ue() !== 1) bad(`sample ${i} is deblocked`);
    if (idr) for (let m = 0; m < total; m++) { if (r.ue() !== 3 || r.ue() || r.se() || r.u(1) !== 1) bad(`sample ${i}, macroblock ${m}: not I_16x16 with the DC prediction and no residual`); }
    else if (r.ue() !== total) bad(`sample ${i} has macroblocks that are not skipped`);
    r.end();
    if (kind !== 'B') refs += 1;
    pictures.push({ type: kind, idr, ref: ref > 0, frame_num, order });
  }
  return { sps, pictures };
}
