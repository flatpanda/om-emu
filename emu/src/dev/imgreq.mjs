// The image library's engine request as data (docs/hle-gaps/4.3.md 4.3.92): what the development of a still asks of the
// units, read from the request R that the library's issue 0x50493a06 hands to its handlers. Pure: a memory reader in,
// plain values out; it writes nothing and stands in for nothing. E143's offsets and addresses (D, the builders; the
// values of the lab's default still X, test_imgpro11.mjs driverSession). E146's and E147's requests are longer (their
// kind 0 job has 1956 bytes, E143's 1696): their offsets are not here, and the caller must not ask for them.
//
// A request's head (0x50493b95): +0 the library's callback, +12 the stage word, +14 the mode word (the parameter copy
// Q's +32), +16 the kind. Three kinds are read here:
//   0   the development in one pipeline program (0x50494d1b): the job below, 1696 bytes
//   3   a picture in memory to a picture or a JPEG (0x504952b1): 976 bytes, the destinations at +596
//   21  the development with units 11 and 12 around it (0x50493daa): +20 unit 11's part, +292 unit 12's, +456 a whole
//       kind 0 job, +2152 the work memory, +2156 1 once the handler 0x5046dfaa ran the request (0x5046e41b: a repeat
//       runs the encode program alone), +2157 whether unit 11 runs, +2158 unit 12's level or 0
// Any other kind is refused.

// a source record, 64 bytes: +0 address, +8 image format, +10 pitch in pixels, +12 / +14 size, +16 / +18 the part used,
// +20 / +22 where that part starts, +24 / +26 its centre (0x5046e36e..0x5046e3be, 0x504a85f1..0x504a8650)
export const SOURCE_BYTES = 64;
// a destination record, 56 bytes, five a request: the first ten fields as a source's, then the JPEG's (0x50546c08,
// 0x504848ea; the issue's loop 0x504946fa..0x504947f6 and its copy back 0x50494863)
export const DEST_BYTES = 56, DESTS = 5;
// the bytes a request of each kind has (the builders' clears: 0x50494d25, 0x504952b4, 0x50493dcd)
export const REQUEST_BYTES = { 0: 1696, 3: 976, 21: 2160 };
export const JPEG_FORMAT = 7;            // the image format's bits 15..10 of a JPEG (0x50493608..0x5049360e)
// the rate control's modes (a destination's +51; 0x5049475d..0x504947c0)
export const MODES = { 1: 'encode', 2: 'measure', 3: 'last' };
const JOB = 456, UNIT12 = 292, JOB_DESTS = 916, PICTURE_DESTS = 596;

export class RequestError extends Error {
  constructor(message) { super(message); this.name = 'RequestError'; }
}

// read(address, bytes) => Uint8Array; at: the request's address. The request as plain values
export function decodeRequest(read, at) {
  const take = (n) => {
    const b = read(at >>> 0, n);
    if (!b || b.length !== n) throw new RequestError(`the request at 0x${(at >>> 0).toString(16)}: ${b?.length ?? 0} of its ${n} bytes`);
    return b;
  };
  const kind = take(17)[16], bytes = REQUEST_BYTES[kind];
  if (bytes === undefined) throw new RequestError(`the request at 0x${(at >>> 0).toString(16)} is of kind ${kind}: only the kinds 0, 3 and 21 are read`);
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
