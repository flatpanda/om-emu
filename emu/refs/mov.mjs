// An independent reader of a QuickTime movie file and of the plain H.264 the lab's movie file holds, written from the
// specifications (QuickTime File Format; ISO/IEC 14496-15 5.3; ITU-T H.264 7.3 and 9.1), not from src/lab/movfile.mjs
// or the firmware, to check the files the lab's card holds (test/test_movfile.mjs).
//   atoms(bytes, at, end) -> [{type, at, data, end}] of one level (data: where its payload starts)
//   readMov(bytes) -> {top: the top level's types, brand, timescale, duration, tracks, udta}; a track is {id, type
//                     ('vide', 'soun', 'tmcd'), width, height, timescale, duration, format, entry, samples}: samples
//                     {count, time (the sum of the time table), sync, at(i) -> [offset, length]}, entry the sample
//                     description's own fields, chunks [[offset, samples], ...]; an inconsistent table, or a sample
//                     outside every mdat, is an error
//   readAvc(bytes, track) -> {sps, pps, pictures: [{type: 'pcm' or 'skip', frame_num}], sample(x, y, i) -> [Y, Cb, Cr]
//                     of picture i (none given: the first)} of a track whose sync samples are IDR pictures, I_PCM
//                     throughout, and whose others skip every macroblock; any other coding is an error
const W32 = (b, o) => b[o] * 0x1000000 + (b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]), W16 = (b, o) => b[o] << 8 | b[o + 1];
const text = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));
export function atoms(b, at = 0, end = b.length) {
  const out = [];
  for (let o = at; o < end;) {
    if (o + 8 > end) throw new Error(`atoms: ${end - o} bytes left at ${o}`);
    const size = W32(b, o);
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
  p.se(); p.se(); p.se();
  pps.deblocking = p.u(1); p.u(1);
  if (p.u(1)) throw new Error('readAvc: redundant pictures');
  p.end();
  const total = sps.mbs[0] * sps.mbs[1], pictures = [], shows = [], syncs = new Set(track.samples.sync ?? []);
  let pcm = null, behind = 0, last = null;                          // (behind: pictures since the last IDR one, last: its idr_pic_id)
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
    r.se();
    if (pps.deblocking && r.ue() !== 1) throw new Error(`readAvc: sample ${i} is deblocked`);
    if (idr) {
      const before = pcm;
      pcm = new Uint8Array(384 * total);
      for (let m = 0; m < total; m++) {
        const mb = r.ue();
        if (mb !== 25) throw new Error(`readAvc: macroblock ${m} has type ${mb}, not I_PCM`);
        while (r.n & 7) if (r.u(1)) throw new Error(`readAvc: macroblock ${m}: an alignment bit set`);
        const k = r.n >> 3;
        pcm.set(raw.subarray(k, k + 384), 384 * m);
        r.n += 8 * 384;
      }
      if (before && before.every((v, k) => v === pcm[k])) pcm = before;                        // (kept once)
    } else { const run = r.ue(); if (run !== total) throw new Error(`readAvc: sample ${i} skips ${run} of ${total} macroblocks`); }
    r.end();
    pictures.push({ type: idr ? 'pcm' : 'skip', frame_num });
    shows.push(pcm);
  }
  const sample = (x, y, i = 0) => {
    const pcm = shows[i], m = 384 * ((y >> 4) * sps.mbs[0] + (x >> 4)), cx = x >> 1 & 7, cy = y >> 1 & 7;
    return [pcm[m + 16 * (y & 15) + (x & 15)], pcm[m + 256 + 8 * cy + cx], pcm[m + 320 + 8 * cy + cx]];
  };
  return { sps, pps, pictures, sample };
}
