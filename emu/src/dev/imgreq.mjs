// The image library's engine request as data (docs/hle-gaps/4.3.md 4.3.92): what the development of a still asks of the
// units, read from the request R that the library's issue 0x50493a06 hands to its handlers. Pure: a memory reader in,
// plain values out; it writes nothing and stands in for nothing. E143's offsets and addresses (D, the builders; the
// values of the lab's default still X, test_imgpro11.mjs driverSession). E146's and E147's requests are longer (their
// kind 0 job has 1956 bytes, E143's 1696): their offsets are not here, and the caller must not ask for them.
//
// A request's head (0x50493b95): +0 the library's callback, +12 the stage word, +14 the mode word (the parameter copy
// Q's +32), +16 the kind (KINDS below has them all, requestHead reads a request that far on every body with the library).
// Three kinds of the development are read whole here:
//   0   the development in one pipeline program (0x50494d1b): the job below, 1696 bytes
//   3   a picture in memory to a picture or a JPEG (0x504952b1): 976 bytes, the destinations at +596
//   21  the development with units 11 and 12 around it (0x50493daa): +20 unit 11's part, +292 unit 12's, +456 a whole
//       kind 0 job, +2152 the work memory, +2156 1 once the handler 0x5046dfaa ran the request (0x5046e41b: a repeat
//       runs the encode program alone), +2157 whether unit 11 runs, +2158 unit 12's level or 0
// and of the others their pictures and what their builders give beside them (docs/hle-gaps/4.3.md 4.3.121; D, the builder of each):
//   1   black and gains on one mosaic (0x50491460), 164 bytes; +156 and +160, two parameters more, are not named
//   2   a mosaic less the dark frame (0x5049076d), 216 bytes
//   5   tone maps from small pictures (0x50493bc0, 0x504a7596), 784 bytes: +774 says which of two places the pictures are in
//   6   the merge of two mosaics (0x504a37d1), 388 bytes
//   9   the displacement between two small pictures (0x5049e7f8), 240 bytes
//   11  two mosaics added with weights (0x504901d7), 288 bytes
//   18  the noise reduction on a mosaic (0x504905fe), 272 bytes; 296 on E146 and E147 (0x50482c95), whose addresses have
//       64 bits: the one kind whose longer form is read
// Any other kind is refused.

// Where the kind 21 handler 0x5046dfaa lays the buffers between the units in the request's work memory
// (docs/hle-gaps/4.3.md 4.3.126; D 0x5046e01a..0x5046e2e4 on E143, the addresses the units get X there and on E146 and
// E147). source: the request's picture {pitch in pixels, width, height}, a mosaic of the format 1031; u11: its +2157
// (2: the unit's first pass ran as a kind 18), u12: its +2158; plane: whether the caller has its own place for the 3076
// picture. Offsets from the memory's start, null for what the form has not:
//   planes, mosaic  unit 11's own planes and its output (behind them 1024 rows of it with unit 12, else all)
//   whole           unit 12's output, of the whole height: what a repeat of the request reads
//   ring, side      the development's picture (3333) and its 3076 plane, unit 12's sources; work: unit 12's own planes
const upTo = (v, n) => Math.ceil(v / n) * n;
export function chainMemory({ pitch, width: w, height: h }, { u11, u12, plane = false }) {
  const at = { planes: null, mosaic: null, whole: null, ring: null, side: null, work: null }, a = upTo(w, 64), half = w >>> 1;
  const rows = Math.min(h, u11 ? (u12 ? 1024 : 8192) : plane ? 4096 : 2048);
  let next = 0;
  if (u11) {
    at.planes = 2 * a * h;                                                            // (behind room for the first pass's output, whatever u11)
    at.mosaic = at.planes + 2 * a * h + upTo(half, 64) * h + 2 * ((half + 77) & -64) * ((h >>> 1) + 14);
    next = at.mosaic + Math.floor(pitch / 80) * 128 * rows;                              // (80 pixels in 128 bytes, 0x50479691)
  }
  if (u12) {
    at.whole = next;
    at.ring = at.whole + 4 * pitch * h;
    at.side = plane ? null : at.ring + 4 * pitch * rows;
    at.work = at.ring + 4 * pitch * rows + (plane ? 0 : upTo(w, 128) * rows);
  }
  return { ...at, rows };
}

// a source record, 64 bytes: +0 address, +8 image format, +10 pitch in pixels, +12 / +14 size, +16 / +18 the part used,
// +20 / +22 where that part starts, +24 / +26 its centre (0x5046e36e..0x5046e3be, 0x504a85f1..0x504a8650)
export const SOURCE_BYTES = 64;
// a destination record, 56 bytes, five a request: the first ten fields as a source's, then the JPEG's (0x50546c08,
// 0x504848ea; the issue's loop 0x504946fa..0x504947f6 and its copy back 0x50494863)
export const DEST_BYTES = 56, DESTS = 5;
// the bytes a request of each kind has (the builders' clears: 0x50494d25, 0x504952b4, 0x50493dcd)
export const REQUEST_BYTES = { 0: 1696, 1: 164, 2: 216, 3: 976, 5: 784, 6: 388, 9: 240, 11: 288, 18: 272, 21: 2160 };
export const NOISE_BYTES = [272, 296];   // a kind 18's on E143, and on E146 and E147 (src/fw/facts-imglib.mjs rawNoise)
// The kinds by E143's numbers: [what it is, the unit that runs it]. D for the unit (the handlers' registers) and for what it is
// where the pictures' formats and the parameters say it; I for 5, 7, 16 and 17; ? for 12 and 20, which nothing asks for
const PIPE = 'the pipeline block';
export const KINDS = {
  0: ['the development of a mosaic', PIPE], 1: ['black and gains on a mosaic', PIPE], 2: ['a mosaic less the dark frame', PIPE],
  3: ['a picture scaled or encoded', PIPE], 4: ['a mosaic to a mosaic', PIPE], 5: ['tone maps from small pictures', 'the unit at 0x9c500000'],
  6: ['the merge of two mosaics', 'unit 7'], 7: ['two mosaics of different exposure into one', 'the unit at 0x9c680000'],
  8: ['the sum of sensor frames', 'the unit at 0x9c580000'], 9: ['the displacement between two small pictures', 'the unit at 0x9bf80000'],
  10: ['a JPEG decoded', PIPE], 11: ['two mosaics added with weights', PIPE], 12: ['a kind not read', PIPE], 13: ['a copy', 'unit 7'], 14: ['a fill', 'unit 7'],
  15: ["the development for unit 12", PIPE], 16: ['a word over a range', 'unit 7'], 17: ['a scaler', 'unit 7'], 18: ['the noise reduction on a mosaic', 'unit 11'],
  19: ['the noise reduction on a picture', 'unit 12'], 20: ['a kind not read', 'the unit at 0x9c080000'],
  21: ['the development with the noise reduction around it', 'units 11 and 12, the pipeline block'],
};
// The bodies with 19 kinds (facts-imglib.mjs imageKinds): their kind 5, which E143 has not (its number there null), and
// their 16, whose second plane has no unit 12 to go to. Their units lie at other addresses, and are not named here
const OWN_19 = 'a step before kind 4 which E143 has not', PLANE_19 = 'the development with a second plane';
export const JPEG_FORMAT = 7;            // the image format's bits 15..10 of a JPEG (0x50493608..0x5049360e)
// the rate control's modes (a destination's +51; 0x5049475d..0x504947c0)
export const MODES = { 1: 'encode', 2: 'measure', 3: 'last' };
const JOB = 456, UNIT12 = 292, JOB_DESTS = 916, PICTURE_DESTS = 596;

export class RequestError extends Error {
  constructor(message) { super(message); this.name = 'RequestError'; }
}

// The head of a request of any kind. names: imageKinds' (src/fw/facts-imglib.mjs), the body's kind -> E143's number.
// {kind: the body's own, e143: the number on E143 or null, name, unit, stage, mode, source: the first picture's address, repeat:
// whether this is a kind 21 given to its handler once more (0x5046e41b; its offset is E143's, so null elsewhere)}. The
// stage's and the kind's places are the same on E146, E147 and E144 (D: 0x50490dfc, 0x5049f6d9, 0x50375b69..0x50375b76), the
// mode's and the source's are E143's (D), I for the others
export function requestHead(read, at, names, e143 = true) {
  const b = read(at >>> 0, 24);
  if (!b || b.length !== 24) throw new RequestError(`the request at 0x${(at >>> 0).toString(16)}: ${b?.length ?? 0} of its head's 24 bytes`);
  const v = new DataView(b.buffer, b.byteOffset, 24), kind = b[16];
  if (kind >= names.length) throw new RequestError(`the request at 0x${(at >>> 0).toString(16)} is of kind ${kind}: this body's library has ${names.length}`);
  const n = names[kind], old = names.includes(null), name = n === null ? OWN_19 : old && n === 15 ? PLANE_19 : KINDS[n][0], unit = n === null || !old || KINDS[n][1] === PIPE ? KINDS[n ?? 0][1] : null;
  return { kind, e143: n, name, unit, stage: v.getUint16(12, true), mode: v.getUint16(14, true), source: v.getUint32(20, true), repeat: n === 21 && e143 ? read((at >>> 0) + 2156, 1)[0] !== 0 : null };
}
// a head in words: "kind 6, the merge of two mosaics (unit 7), stage 0xA100"; the number E143 has for it where it is another
export const headText = (h) => `kind ${h.kind}, ${h.name} (${[h.unit, h.e143 !== h.kind && h.e143 !== null ? `E143's kind ${h.e143}` : null].filter(Boolean).join('; ')})${h.stage ? `, stage 0x${h.stage.toString(16).toUpperCase()}` : ''}${h.repeat ? ', issued again' : ''}`;

// what a device of the library's adds to a refusal: the newest request the probe saw (src/lab/imgwatch.mjs), if it runs
export const asked = (m) => (m.image_request ? `; the image library's newest request: ${m.image_request}` : '');

// read(address, bytes) => Uint8Array; at: the request's address; noise: the bytes a kind 18 has on the body (NOISE_BYTES).
// The request as plain values
export function decodeRequest(read, at, noise = NOISE_BYTES[0]) {
  if (!NOISE_BYTES.includes(noise)) throw new RequestError(`a kind 18 request of ${noise} bytes: only ${NOISE_BYTES.join(' and ')} are read`);
  const take = (n) => {
    const b = read(at >>> 0, n);
    if (!b || b.length !== n) throw new RequestError(`the request at 0x${(at >>> 0).toString(16)}: ${b?.length ?? 0} of its ${n} bytes`);
    return b;
  };
  const kind = take(17)[16], bytes = kind === 18 ? noise : REQUEST_BYTES[kind];
  if (bytes === undefined || (noise !== NOISE_BYTES[0] && kind !== 18)) throw new RequestError(`the request at 0x${(at >>> 0).toString(16)} is of kind ${kind}: only the kinds ${noise === NOISE_BYTES[0] ? Object.keys(REQUEST_BYTES).join(', ') : 18} are read`);
  const b = take(bytes), v = new DataView(b.buffer, b.byteOffset, bytes);
  const u8 = (o) => b[o], s8 = (o) => v.getInt8(o), u16 = (o) => v.getUint16(o, true), u32 = (o) => v.getUint32(o, true);
  const u16s = (o, n) => Array.from({ length: n }, (_, i) => u16(o + 2 * i)), s16s = (o, n) => Array.from({ length: n }, (_, i) => v.getInt16(o + 2 * i, true));
  const picture = (o) => ({ address: u32(o), address2: u32(o + 4), format: u16(o + 8), pitch: u16(o + 10), width: u16(o + 12), height: u16(o + 14) });
  const source = (o) => ({ ...picture(o), used: u16s(o + 16, 2), from: u16s(o + 20, 2), centre: u16s(o + 24, 2) });
  // (an empty record ends the list, as 0x504a84cc..0x504a84e2 takes it: no size or no format)
  const destinations = (o) => {
    const out = [];
    for (let i = 0; i < DESTS; i++) {
      const d = o + DEST_BYTES * i, p = picture(d);
      if (!p.width || !p.height || !p.format) break;
      if (p.format >>> 10 !== JPEG_FORMAT) { out.push({ ...p, jpeg: null }); continue; }
      const mode = u8(d + 51);
      if (!MODES[mode]) throw new RequestError(`the request's destination ${i} asks the encode's mode ${mode}: only 1, 2 and 3 are read`);
      out.push({ ...p, jpeg: { mode, does: MODES[mode], limit: u32(d + 32), length: u32(d + 36), scale: u16(d + 40), picture: u16(d + 42), bounds: u16s(d + 44, 2), exponents: [u8(d + 48), u8(d + 49), u8(d + 50)], corrections: u8(d + 52) } });
    }
    return out;
  };
  const head = { kind, bytes, stage: u16(12), mode: u16(14) };
  if (kind === 3) {
    return { ...head, u11: 0, u12: 0, repeat: null, sources: [source(20)], destinations: destinations(PICTURE_DESTS), gains: null, matrix: null, sensitivity: u16(928),
      look: { monotone_filter: u8(923), monotone_colour: u8(924), colour_space: u8(925) } };
  }
  // (a destination of the other kinds: the first ten fields)
  if (kind === 1) return { ...head, sources: [source(20)], destinations: [picture(84)], black: u16s(140, 4), gains: u16s(148, 4), common: u16(158) };
  // (the dark frame is the second source; +208 the word 0x504e94da takes for its gain, +210 the mean of the dark frame's four blacks)
  if (kind === 2) return { ...head, sources: [source(20), source(84)], destinations: [picture(148)], sensitivity: u16(208), mean: u16(210) };
  if (kind === 5) {
    const two = u8(774);
    if (two > 1) throw new RequestError(`the kind 5 request's form ${two} (+774): only 0 and 1 are read`);
    return { ...head, two: two === 1, sources: two ? [source(200), source(264)] : [source(20)], destinations: two ? [picture(328), picture(384)] : [picture(84)] };
  }
  if (kind === 6) {
    return { ...head, sources: [source(20), source(84)], map: source(212), destinations: [picture(276)], hdr: u8(332), sensitivity: u16(334), exposures: u16s(336, 2),
      step: u16(340), blacks: [u16s(342, 4), u16s(350, 4)], gains: [u16s(358, 4), u16s(366, 4)], codes: [u16(374), u16(376)] };
  }
  // (the first source is the grid; what the two outputs hold is the unit's)
  if (kind === 9) return { ...head, sources: [source(20), source(84), source(148)], work: u32(212), outputs: [u32(216), u32(220)], op: u32(228), sensitivity: u16(232), hdr: u8(234) };
  if (kind === 11) return { ...head, sources: [source(20), source(84)], destinations: [picture(148)], weights: u16s(260, 2), blacks: u16s(264, 3) };
  if (kind === 18) {
    // the longer request: the source 12 bytes longer, with two addresses of 64 bits, and so the fields behind it, the last
    // of them by 24
    const wide = bytes === NOISE_BYTES[1], [out, work, ob, last] = wide ? [96, 112, 132, 276] : [84, 92, 108, 252];
    const src = wide ? { address: u32(20), address2: u32(28), format: u16(36), pitch: u16(38), width: u16(40), height: u16(42) } : source(20);
    if (wide && (u32(24) || u32(32) || u32(out + 4) || u32(work + 4))) throw new RequestError(`the kind 18 request's addresses ${[24, 32, out + 4, work + 4].map((o) => `+${o} 0x${u32(o).toString(16)}`).join(', ')}: over 32 bits`);
    return { ...head, sources: [src], output: u32(out), work: { address: u32(work), bytes: u32(work + (wide ? 8 : 4)) }, black: u16s(ob, 4), gains: u16s(ob + 8, 4), shading: u16s(ob + 16, 64),
      sensitivity: u16(last), correction: u16(last + 2), hdr: u8(last + 4), pixel_shift: u8(last + 5), handheld: u8(last + 6), live_bulb: u8(last + 7), low_noise: u8(last + 9), shading_cancel: u8(last + 10),
      chain: u8(last + 11), pass: u8(last + 12), result: u16(last + 16) };
  }
  const j = kind === 21 ? JOB : 0;
  // the parts of a kind 21 request carry its kind too (0x50493e05, 0x50493f0b), its job the kind 0 (0x50494d47)
  if (j && (u8(36) !== 21 || u8(UNIT12 + 16) !== 21 || u8(j + 16) !== 0)) {
    throw new RequestError(`the kind 21 request's parts are of the kinds ${u8(36)}, ${u8(UNIT12 + 16)} and ${u8(j + 16)}: want 21, 21 and 0`);
  }
  return {
    ...head,
    u11: j ? u8(2157) : 0, u12: j ? u8(2158) : 0, repeat: j ? u8(2156) : null, work: j ? u32(2152) : null,
    sources: [source(j + 20)], destinations: destinations(j + JOB_DESTS),
    black: u16s(j + 1368, 4),
    // the white balance: two sets (0x50494e19, 0x50494e34; equal in a still) and two more of the record's
    gains: { set1: u16s(j + 1392, 4), set2: u16s(j + 1400, 4), more: [u16s(j + 1408, 4), u16s(j + 1416, 4)] },
    matrix: s16s(j + 1424, 9), sensitivity: u16(j + 1442),
    look: {
      sharpness: s8(j + 1464), contrast: s8(j + 1465), gradation: u8(j + 1466), saturation: u8(j + 1467), noise_filter: s8(j + 1468), colour_space: u8(j + 1469),
      monotone_filter: u8(j + 1471), monotone_colour: u8(j + 1472), hue: u8(j + 1477), vividness: u8(j + 1478), creator: [...b.subarray(j + 1479, j + 1491)],
      grain: u8(j + 1491), shading: u8(j + 1492), phase: u8(j + 1493), tone: u32(j + 1296), hdr: u8(j + 1663),
    },
    // the units' own parts: unit 11's black, gains without the exposure's, sensitivity; unit 12's destination format,
    // gains, sensitivity, sharpness and noise filter (its two at R+444 and R+445)
    ...(j ? {
      unit11: { source: source(40), black: u16s(128, 4), gains: u16s(136, 4), sensitivity: u16(272), chain: u8(283), pass: u8(284), lines: u16(286) },
      unit12: { format: u16(UNIT12 + 28), width: u16(UNIT12 + 32), height: u16(UNIT12 + 34), gains: u16s(UNIT12 + 132, 4), sensitivity: u16(UNIT12 + 148), sharpness: s8(UNIT12 + 152), noise_filter: s8(UNIT12 + 153), chain: u8(UNIT12 + 161), lines: u16(UNIT12 + 162) },
    } : {}),
  };
}
