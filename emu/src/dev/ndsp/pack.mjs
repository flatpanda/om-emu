// Pixels packed in groups of 16 bytes as the DMA of the image engine's DSP takes and gives them (dma.mjs's register 3;
// docs/hle-gaps/4.6.md 4.6.41, 4.6.43): the first pixel lowest, little endian, the spare bits on top and 0. X on the modes 3, 4, 6
// and 7 by the programs' results (test_ndspjobs.mjs); 5 by its row lengths alone (D).
export const PACKING = { 3: { bits: 14, per: 9 }, 4: { bits: 12, per: 10 }, 5: { bits: 10, per: 12 }, 6: { bits: 9, per: 14 }, 7: { bits: 8, per: 16 } };
export const GROUP = 16;

// the pixels of the whole groups in `b` into out, from its place `at`
export function unpack(mode, b, out, at = 0) {
  const { bits, per } = PACKING[mode], mask = 2 ** bits - 1, v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let o = 0; o + GROUP <= b.length; o += GROUP) for (let i = 0, p = 0; i < per; i++, p += bits) {
    const k = o + (p >> 5) * 4, s = p & 31;
    let x = v.getUint32(k, true) >>> s;
    if (s + bits > 32) x |= v.getUint32(k + 4, true) << 32 - s;
    out[at++] = x & mask;
  }
}
// the pixels v[from..] into the whole groups of out; a pixel past v's end is 0
export function pack(mode, v, out, from = 0) {
  const { bits, per } = PACKING[mode], mask = 2 ** bits - 1, d = new DataView(out.buffer, out.byteOffset, out.byteLength), w = new Uint32Array(5);
  for (let o = 0; o + GROUP <= out.length; o += GROUP) {
    w.fill(0);
    for (let i = 0, p = 0; i < per; i++, p += bits) {
      const x = v[from++] & mask, k = p >> 5, s = p & 31;
      w[k] |= x << s;
      if (s + bits > 32) w[k + 1] |= x >>> 32 - s;
    }
    for (let k = 0; k < 4; k++) d.setUint32(o + 4 * k, w[k], true);
  }
}
