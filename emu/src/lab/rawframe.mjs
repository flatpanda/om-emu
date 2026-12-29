// S-RAWFRAME: a declared fill of the still shot's Bayer buffer, where the lab has no sensor readout (docs/hle-gaps/4.3a.md
// 4.3.13, 4.3.md 4.3.14). On the camera the sensor's DRAM capture (4.3's seam C1: cam_seq_dram_capture.c, TAKE_DRAMCAP)
// writes the RAW frame into the buffer TAKE's allocation took from MM for the shot; in the lab nothing did, and a
// reader of its pixels got what the lab's DRAM held there. S-RAWFRAME writes a lab pattern (not a scene) of the
// buffer's geometry into it at S2's picture, after H-SHOTALLOC and before S-EXIFPRM (so before REC_PREPRO's place,
// whose white-balance step and the image library's run are its readers on the camera). Addresses are E143's (D unless
// tagged); each is taken through A() and its bytes are checked on the body before use: a body whose bytes differ keeps
// the buffer unwritten, with the reason (geometry() returns {skip}). So does a body whose MM block for the Bayer is no
// memory of the lab's: E143's bank 0 starts at 0xb8000000, where the lab's DRAM ended at 384 MiB until 2026-11-23;
// since then the E143 family's DRAM is 512 MiB (src/fw/board.mjs dram_size, src/fw/facts.mjs mmDramSize) and the fill
// runs by default on E143, E146 and E147 (X, docs/hle-gaps/4.3.md 4.3.14 and 4.3.17). A still with a RAW file gets the
// scene in the pattern's place (rec.mjs orf_scene, S-ORFSCENE; 4.3.114).
//
// Where each value comes from (E143):
//   the buffer    the shot entry's +2, the handle TAKE's Bayer lookup gives (0x503af9de: the entry's flag 1, `movhu
//                 (2,a0),d0`, 0x503afa22), which rec_ImgProCtrl_Src_Bayer asks (0x5054904d) and hands MM's
//                 handle-to-address MM_ADDR (0x50534dd1, called at 0x50549055) for the source's address; S-RAWFRAME
//                 asks the same two functions natively
//   MM's block    MM's bank table BANKS (0x606dc498: the bank handle >> 8, 8 bytes each, the pool object at +4), read
//                 from MM's allocation (`asl 3,d0; add BANKS,d0; mov d0,a2; inc4 a2; mov (a2),d0` at 0x50534a90) and
//                 handle-to-address (0x50534e23); the pool's handle-to-address method (its vtable's +8, called at
//                 0x50534e72) is, for bank 0's class, POOL_ADDR (0x505379bc): the handle's low byte n (1..192), the
//                 address (12,pool) * (n - 1) + (8,pool) while n <= the halfword (306,pool), else in a second region
//                 at (308,pool) (0x505379da..0x50537a08). So (12,pool) is the block size, and the fill must fit it.
//                 X on E143 (the lab's settings: TAKE's kind 3, the three MM kind 0 blocks of handles 1, 2 and 3):
//                 base 0xb8000000, block 0x1ffec00 bytes (33,549,312), the handles 1..3 at its multiples
//   the geometry  rec_ImgProCtrl_Src_Bayer's normal-still branch (GEOMETRY, 0x505492e6..0x50549317: the record's
//                 +38764 not 19, Mode not 8193 / 8198, the high-resolution and +7626 modes not taken): bits 12
//                 (`mov 12,d0; call 0x50547b9a`, the format 1031 at the source's +8), the source's +10 5360, +12
//                 5208, +14 3912 (the stride and the frame) and +16 5184, +18 3888 (the developed size). E146 and
//                 E147 write the same values 8 bytes on (E146 0x5052733b, E147 0x50536549, the port's places of the
//                 branch: the format at +16, the stride +18, the frame +20 / +22, the developed size +24 / +26; the
//                 address before them a doubleword, `mov d0,(a2); mov d1,(4,a2)` from rec_misc_select_bayer, E146
//                 0x50527017, D), and keep the flag in (20,sp) where E143 has (24,sp): the form reads the format's
//                 offset F from its store and wants the five stores after it at F + 2 .. F + 10 (G.src = F)
//   the row       ten 12-bit pixels in 16 bytes, so 8576 bytes a row and 33,549,312 a frame (D since 2026-12-22,
//                 docs/hle-gaps/4.8.md 4.8.36: REC's fill of a frame's right border, rec_raw_fill_garbage_area
//                 0x50551583, takes the source's address + 128 bytes for each 80 pixels and its pitch as stride / 10 x
//                 8 halfwords; the same product is MM's block and the uncompressed strip's size 0x505501d0)
//   A-RAWFRAME-1  (I) inside the 16 bytes: five pairs of pixels, each packed little-endian in three bytes, then one
//                 byte 0; the colour filter RGGB from the first row, and the 152 pixels past the frame's 5208 in each
//                 row 0
// The pattern: R = 4095 x / (width - 1), B = 4095 y / (height - 1), both greens 2048 (a ramp in each channel, so a
// reader can tell rows, columns and the colour sites apart; it is no scene and no white balance)
import { A, isUnmapped } from '../fw/model.mjs';
import { runtime, FirmwareError } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u16, giveBack } from '../util/bytes.mjs';

// a Bayer buffer or MM block the fill cannot use, found on the body at run time
class RawFrameError extends FirmwareError {}

const RAWFRAME_E143 = {
  geometry: 0x505492E6,     // rec_ImgProCtrl_Src_Bayer's normal-still branch
  banks: 0x50534A90,        // MM's allocation: the bank table's entry of a kind
  mm_addr: 0x50534DD1,      // MM's handle-to-address (d0 the handle; the address in d0)
  pool_addr: 0x505379BC,    // bank 0's pool class: its handle-to-address method
  bayer: 0x503AF9DE,        // TAKE's lookup of a shot's Bayer handle (d0 the id)
};
// the branch's bytes (null: a call's displacement, the flag's stack slot): clr d0; mov d0,(N,sp); mov BITS,d0; call
// FORMAT; movhu d0,(F,a2); mov STRIDE,d0; movhu d0,(F+2,a2); mov WIDTH,d0; movhu d0,(F+4,a2); mov HEIGHT,d0; movhu
// d0,(F+6,a2); mov CROPW,d0; movhu d0,(F+8,a2); mov CROPH,d0; movhu d0,(F+10,a2) (F 8 on E143, 16 on E146 and E147)
const GEOMETRY_FORM = (F) => [0x00, 0x42, null, 0x80, null, 0xcd, null, null, 0x80, 0x10, 0xf8, 0x72, F,
  0x2c, null, null, 0xf8, 0x72, F + 2, 0x2c, null, null, 0xf8, 0x72, F + 4, 0x2c, null, null, 0xf8, 0x72, F + 6,
  0x2c, null, null, 0xf8, 0x72, F + 8, 0x2c, null, null, 0xf8, 0x72, F + 10];
const GEOMETRY_LENGTH = GEOMETRY_FORM(0).length, GEOMETRY_F = 12;
// asl 3,d0; add BANKS,d0; mov d0,a2; inc4 a2; mov (a2),d0 (E143), or asl 3,d0; mov BANKS,a3; add a3,d0; mov d0,a0;
// inc4 a0; mov (a0),d0 (E146 0x50511b1d, BANKS 0x606c1410; E147 0x50520ca1, 0x606e21a0; D): BANKS at bytes 5..8
const BANKS_FORMS = [[0xf8, 0xc0, 0x03, 0xfc, 0xc0, null, null, null, null, 0xf1, 0xe2, 0x52, 0x72],
  [0xf8, 0xc0, 0x03, 0xfc, 0xdf, null, null, null, null, 0xf1, 0x5c, 0xf1, 0xe0, 0x50, 0x70]];
// the pool method's loads, in its first POOL_SPAN bytes: the first region's count, `mov COUNT,aN; add aP,aN; movhu
// (aN),Dk` (24 / 25 imm16, f1 7x, f0 6x: E143 306 at +0x1e, E146 0x50514c89 and E147 0x50523db7 386, D); after it the
// base, `mov (8,aP),Rn` (f8 0x / 2x 08: E143 +0x28 d3, E146 +0x2a a2, E147 +0x2c d3); the block, `mov (12,aP),Dn` (f8 0x
// 0c) with the multiply `f6 12` within the next four bytes (E143 +0x45, E146 +0x62, E147 +0x59). E146's and E147's
// class has up to 256 handles and a third region (+388, +396), E143's 192 and two; the first region's address is
// (12,pool) x (n - 1) + (8,pool) on all three (D)
const POOL_BASE = 8, POOL_BLOCK = 12, POOL_SPAN = 0x80;
function poolCount(b) {
  const c = b.findIndex((x, i) => (x === 0x24 || x === 0x25) && b[i + 3] === 0xf1 && (b[i + 4] & 0xf0) === 0x70 && b[i + 5] === 0xf0 && (b[i + 6] & 0xf0) === 0x60);
  if (c < 0) return null;
  const base = b.findIndex((x, i) => i > c && x === 0xf8 && ((b[i + 1] & 0xf0) === 0x00 || (b[i + 1] & 0xf0) === 0x20) && b[i + 2] === POOL_BASE);
  const block = b.findIndex((x, i) => i > c && x === 0xf8 && (b[i + 1] & 0xf0) === 0x00 && b[i + 2] === POOL_BLOCK && [3, 4, 5, 6].some((k) => b[i + k] === 0xf6 && b[i + k + 1] === 0x12));
  return base > c && block > base ? b[c + 1] | b[c + 2] << 8 : null;
}

// MM's plain pool class, one region alone: a High Res Shot's Bayer blocks come from bank 79 of it, built over the same
// blocks as bank 0 (handles 0x4f01.., 0x50534500..0x50534515: base 0xb8000000, block 0x1ffec00, 8 of them; D, X). Its
// address method (0x5053697b, the same bytes on E146 and E147, D) has `mov (12,a2),d0; mov (8,a2),d1; mulu d0,d2; add
// d1,d2`, and the count is its +24 (0x505366e2..0x505366e7, the constructor)
const PLAIN_ADDR = [0xf8, 0x02, 0x0c, 0xf8, 0x06, 0x08, 0xf6, 0x12, 0xe6], PLAIN_COUNT = 24;
const has = (b, form) => b.some((_, i) => i + form.length <= b.length && form.every((v, k) => b[i + k] === v));

const matches = (b, form) => form.every((v, i) => v === null || b[i] === v);

// The Bayer buffer's geometry by the firmware's own reader on this body, or {skip: reason} where its bytes differ or
// MM's block is not the lab's memory ({skip, again: true} where MM's bank 0 has no pool yet)
export function geometry(sim, R = RAWFRAME_E143) {
  const none = Object.entries(R).find(([, a]) => isUnmapped(A(a)));
  if (none) return { skip: `the port places no ${none[0]} (E143 ${h8(none[1])}) on this body` };
  const at = A(R.geometry), b = sim.read(runtime(at), GEOMETRY_LENGTH), F = b[GEOMETRY_F];
  if (F + 10 > 0x7f || !matches(b, GEOMETRY_FORM(F))) return { skip: `rec_ImgProCtrl_Src_Bayer's normal-still geometry ${h8(at)} has another form on this body` };
  const bk = sim.read(runtime(A(R.banks)), Math.max(...BANKS_FORMS.map((f) => f.length)));
  if (!BANKS_FORMS.some((f) => matches(bk, f))) return { skip: `MM's bank table read ${h8(A(R.banks))} has another form on this body` };
  const pm = A(R.pool_addr);
  const poolN = poolCount(sim.read(runtime(pm), POOL_SPAN));
  if (poolN === null) return { skip: `MM's pool address method ${h8(pm)} has another form on this body` };
  // at / end: the branch and the instruction after its last store (the source record a2 holds every field there)
  const G = { at, end: at + GEOMETRY_LENGTH, src: F, bits: b[4], stride: u16(b, 14), width: u16(b, 20), height: u16(b, 26), crop: [u16(b, 32), u16(b, 38)],
    banks: (bk[5] | bk[6] << 8 | bk[7] << 16 | bk[8] << 24) >>> 0, pool_count: poolN, mm_addr: A(R.mm_addr), pool_addr: runtime(pm), bayer: A(R.bayer) };
  // the frame in MM's first block of the Bayer's bank (MM kind 0, bank 0: the kind TAKE's allocation asks for the
  // still's kinds 0 and 3 without setting 59729) must be memory of the lab's (E143's bank 0 starts at 0xb8000000, inside
  // the E143 family's 512 MiB since 2026-11-23, src/fw/board.mjs dram_size); where it is not, the fill is skipped with
  // the reason
  const pool = sim.u32(G.banks + 4) >>> 0;
  if (!pool || sim.u32(sim.u32(pool) + 8) >>> 0 !== G.pool_addr) return { skip: `MM's bank 0 has no pool of the class ${h8(G.pool_addr)} (pool ${h8(pool)}; MM's init not run yet?)`, again: true };
  const base = sim.u32(pool + POOL_BASE) >>> 0, bytes = frameBytes(G);
  if (!mapped(sim, base) || !mapped(sim, base + bytes - 1)) return { skip: `MM's Bayer block ${h8(base)}..${h8(base + bytes)} (bank 0, its block 0x${(sim.u32(pool + POOL_BLOCK) >>> 0).toString(16)} bytes) lies outside the lab's DRAM` };
  return G;
}
// MM's bank 0 as its pool holds it: {base, block, count} of its first region, or null where geometry() gives no pool
export function bank0(sim) {
  const G = geometry(sim);
  if (G.skip) return null;
  const pool = sim.u32(G.banks + 4) >>> 0, n = sim.read(pool + G.pool_count, 2);
  return { base: sim.u32(pool + POOL_BASE) >>> 0, block: sim.u32(pool + POOL_BLOCK) >>> 0, count: n[0] | n[1] << 8 };
}
const rowBytes = (G) => G.stride / 10 * 16, frameBytes = (G) => rowBytes(G) * G.height;
// the first byte of pixel x's pair in its row
const pairAt = (x) => Math.floor(x / 10) * 16 + (x % 10 >> 1) * 3;
// whether an address is memory of the lab's (a read of an unmapped address is refused)
const DRAM_VIEW_END = 0xC0000000;   // the end of the DRAM's uncached view (4.3.17: MM's own classifier splits there too)
function mapped(sim, a) {
  try { sim.read(a >>> 0, 1); return true; } catch { return false; }
}

// a range of the bus as the parts on each side of the view's end, [address, bytes, the offset in the range]: the bus reads
// and writes one of its ranges at a time
export function viewParts(address, size) {
  const n = Math.min(size, Math.max(0, DRAM_VIEW_END - address));
  return [[address, n, 0], [address + n, size - n, n]].filter(([, k]) => k > 0);
}

// the packed frame (A-RAWFRAME-1), an array of the caller's own (32 MB on the three: made for each shot, not kept). Its
// even rows are all one row, and an odd row is one group of ten pixels over and over
export function pattern(G) {
  if (G.bits !== 12 || G.stride % 10 !== 0 || G.width > G.stride) throw new RangeError(`S-RAWFRAME: no packing for ${G.bits} bits, stride ${G.stride}, width ${G.width}`);
  const row = rowBytes(G), data = new Uint8Array(row * G.height);
  const put = (q, p0, p1) => { data[q] = p0 & 0xFF; data[q + 1] = p0 >> 8 | (p1 & 0xF) << 4; data[q + 2] = p1 >> 4; };
  for (let y = 0; y < G.height; y++) {
    const o = y * row;
    if (!(y & 1)) {
      if (y) data.copyWithin(o, 0, row); else for (let x = 0; x < G.width; x += 2) put(pairAt(x), Math.round(4095 * x / (G.width - 1)), 2048);
      continue;
    }
    const B = Math.round(4095 * y / (G.height - 1)), end = Math.floor(G.width / 10) * 16;
    for (let x = 0; x < Math.min(10, G.width); x += 2) put(o + pairAt(x), 2048, B);
    for (let n = 16; n < end; n *= 2) data.copyWithin(o + n, o, o + Math.min(n, end - n));
    for (let x = end / 16 * 10; x < G.width; x += 2) put(o + pairAt(x), 2048, B);
  }
  return data;
}
// one pixel of a packed frame (for checks)
export function pixel(data, G, x, y) {
  const q = y * rowBytes(G) + pairAt(x);
  return x & 1 ? data[q + 1] >> 4 | data[q + 2] << 4 : data[q] | (data[q + 1] & 0xF) << 8;
}

// A shot {id}'s Bayer buffer: TAKE's handle and MM's address of it, natively. The address may lie outside the lab's DRAM
// (Live ND's frames, docs/hle-gaps/4.3.md 4.3.100: up to 64 or 128 blocks, in the pool's further regions too), and above
// 32 bits on E146 and E147, where wide is MM's 64-bit lookup (facts-system.mjs mmAddr64): high is the upper word then
export function bayerAt(lab, shot, G, wide = null) {
  const e0 = lab.kernel.errors.length, handle = lab.call(G.bayer, { d0: shot.id }, null, null, 2000000).d0 & 0xFFFF;
  const r = lab.call(wide ?? G.mm_addr, { d0: handle }, null, null, 2000000), address = r.d0 >>> 0, high = wide ? r.d1 >>> 0 : 0;
  if (!handle || !(address || high) || lab.kernel.errors.length !== e0) throw new RawFrameError(`S-RAWFRAME: the shot ${shot.id}'s Bayer handle 0x${handle.toString(16)}, MM's address ${h8(address)} (error logs: ${lab.kernel.errors.slice(e0).map(([c]) => h8(c)).join(' ') || 'none'})`);
  return { handle, address, high };
}
// The pool of a Bayer handle as MM's memory has it: {n: the handle's block, count, block: a block's bytes, base: the first
// region's address}, with no call of the firmware; of the two classes whose address is base + block x (n - 1)
function poolOf(sim, handle, G) {
  const pool = sim.u32(G.banks + 8 * (handle >>> 8) + 4) >>> 0, method = pool ? sim.u32(sim.u32(pool) + 8) >>> 0 : 0;
  const count_at = !pool ? null : method === G.pool_addr ? G.pool_count : has(sim.read(method, POOL_SPAN), PLAIN_ADDR) ? PLAIN_COUNT : null;
  if (count_at === null) throw new RawFrameError(`S-RAWFRAME: the Bayer handle 0x${handle.toString(16)}'s pool ${h8(pool)} has the address method ${h8(method)}, neither bank 0's class's ${h8(G.pool_addr)} nor the plain one's`);
  return { n: handle & 0xFF, count: u16(sim.read(pool + count_at, 2), 0), block: sim.u32(pool + POOL_BLOCK) >>> 0, base: sim.u32(pool + POOL_BASE) >>> 0 };
}
// the address of a Bayer handle's block in its pool's first region, where no call of the firmware may be made (S-LIVEEXP).
// Bank 0x7f, which LIVE TIME's and LIVE COMP's frames come from, is one object outside the banks' table (`mov OBJECT,a0`
// after MM's test of 0x7f00): +4 a bit for each block handed out, +64 their addresses (its method 0x50536dc0)
const OWN_BANK = { bank: 0x7F, object: 0x50534E3F, given: 4, addresses: 64, blocks: 32 };
export function handleAddress(sim, handle, G) {
  if (handle >>> 8 === OWN_BANK.bank) {
    const c = sim.read(A(OWN_BANK.object), 6), at = u32le(c, 2), k = (handle & 0xFF) - 1;
    if (c[0] !== 0xFC || c[1] !== 0xDC) throw new RawFrameError(`S-RAWFRAME: MM's lookup of the bank 0x7f at ${h8(A(OWN_BANK.object))} is not the one read`);
    if (k < 0 || k >= OWN_BANK.blocks || !(sim.u32(at + OWN_BANK.given) >>> k & 1)) throw new RawFrameError(`S-RAWFRAME: the Bayer handle 0x${handle.toString(16)} is no block MM's bank 0x7f handed out`);
    return sim.u32(at + OWN_BANK.addresses + 4 * k) >>> 0;
  }
  const { n, count, block, base } = poolOf(sim, handle, G);
  if (n < 1 || n > count) throw new RawFrameError(`S-RAWFRAME: the Bayer handle 0x${handle.toString(16)} is not one of the ${count} blocks of its pool's first region`);
  return (base + block * (n - 1)) >>> 0;
}
// S-RAWFRAME on a shot {id}: TAKE's Bayer handle and MM's address natively, MM's block from the handle's pool, the
// pattern written. Returns {handle, address, size, block, base, geometry}; throws where the buffer is missing or the
// frame does not fit MM's block. A block past the bus's 0xc0000000 (bank 0's fifth on: a series' fifth frame, a burst's
// fifth shot) is outside the CPU's view of the DRAM (docs/hle-gaps/4.3.md 4.3.17): without a bus nothing is written,
// the record has outside true, and the caller refuses what reads the frame (a RAW file)
// frame: another packed frame in place of the pattern (S-RAWSCENE), or null: the buffer keeps what it holds (a multiple
// exposure's sum, docs/hle-gaps/4.3.md 4.3.89)
// bus: om1.bus (src/dev/bus.mjs), where the frame is read by its bus address alone (the DSP's sources, 4.3.97; the RAW
// codec's, 4.3.105): a block past the view is then written there, where the bus has memory (the board's raw_bank)
export function rawFrame(lab, shot, G, frame = undefined, bus = null) {
  const sim = lab.sim, { handle, address } = bayerAt(lab, shot, G);
  const { n, count, block, base } = poolOf(sim, handle, G);
  if (n > count || address !== (base + block * (n - 1)) >>> 0) throw new RawFrameError(`S-RAWFRAME: MM's address ${h8(address)} of the handle 0x${handle.toString(16)} is not block ${n} of its pool's first region (base ${h8(base)}, block 0x${block.toString(16)}, ${count} blocks)`);
  const size = frameBytes(G), data = frame === undefined ? pattern(G) : frame, own = frame === undefined ? data : null;
  if (data !== null && data.length !== size) throw new RangeError(`S-RAWFRAME: a frame of ${data.length} bytes, want ${size}`);
  if (address + size > DRAM_VIEW_END) {
    const parts = bus ? viewParts(address, size) : [];
    if (!parts.length || size > block || !parts.every(([a, n]) => bus.span(a, n))) { giveBack(own); return { handle, address, size, block, base, outside: true }; }
    if (data !== null) for (const [a, n, at] of parts) bus.write(a, data, at, n);
    giveBack(own);
    return { handle, address, size, block, base, bus: true };
  }
  if (!mapped(sim, address) || !mapped(sim, address + size - 1)) throw new RawFrameError(`S-RAWFRAME: MM's block ${h8(address)}..${h8(address + size)} of the handle 0x${handle.toString(16)} lies outside the lab's DRAM`);
  if (size > block) throw new RawFrameError(`S-RAWFRAME: the frame's ${size} bytes do not fit MM's block of 0x${block.toString(16)}`);
  if (data !== null) sim.write(address, data);
  giveBack(own);
  return { handle, address, size, block, base, geometry: { src: G.src, bits: G.bits, stride: G.stride, width: G.width, height: G.height, crop: G.crop } };
}

// S-RAWTHUMB (by default, OM_EMU_REC_WB=off the opt-out, src/lab/rec.mjs H-RECWB; docs/hle-gaps/4.3.md 4.3.18): the shot's thumbnail
// buffer, which REC_PREPRO's white-balance step reads (its work record's +0: MM's address of TAKE's thumbnail handle,
// 0x5053838d..0x5053839a), filled with a reduction of S-RAWFRAME's pattern. On the camera the capture fills it (which
// unit is not read, ?); in the lab nothing did, and the step's auto white balance (0x50392d64) averaged zeros, took
// the logarithm of 0 (0x50027b89: -FLT_MAX) and faulted in the float multiply 0x5002b18d (udf04: the product's
// overflow; X, docs/hle-gaps/4.3.md 4.3.18). Where each value comes from (E143, D unless tagged):
//   the buffer   the shot entry's +10, the handle TAKE's thumbnail lookup THUMB gives (0x503afb12: the entry's flag 1),
//                which the white-balance step asks (0x5053838d) and hands MM_ADDR; MM's block from the handle's pool
//                as for S-RAWFRAME, the address (12,pool) x (n - 1) + (8,pool); bank 1's pool is of a class of one
//                region (poolOne, E143 0x5053711e; X on E143: its block 0x11c00 bytes at 0xb53cdf80, handle 0x101)
//   the size     the computation's choice SIZE (0x5039106a..0x5039108c): a row of 10 bytes {u16 width, u16 height,
//                ...} of the table T1 (run-time 0x605bd520) where the work record's +37 is 1, else T0 (0x605bd480), at
//                the index of its +36's low four bits. The step's WORK (0x5053841f..0x50538431) clears +36 and sets +37
//                to 1 where the shot record's +38764 is 12, so a still takes row 0 (E143's T0 row 0: 128 x 62, X)
//   the planes   the computation's plane pointers (E143 0x50391611..0x50391657, after SIZE in the same function; E146
//                0x50391615..0x5039165b, E147 0x5039b615..0x5039b65b, the same arithmetic in other registers): the
//                width and height stored at +116 and +120, their product, and four stores at +148, +152, +156 and
//                +160, each 2 x width x height on from the last, the first the buffer's address + 2wh - 2w: four
//                planes of width x height halfwords back to back, rows of 2 x width bytes (each pointer at its
//                plane's last row; planesAt reads the stores' order, not the arithmetic); its brightness loop
//                (0x50393b4e..0x50393bed) averages planes 1 and 2 after a black level and a gain each (I: the two
//                greens), so the planes are the Bayer's four sites
//   A-RAWTHUMB-1 (I) the planes are R, Gr, Gb, B (the frame's RGGB sites), on the frame's 12-bit scale, each value the
//                mean of S-RAWFRAME's pattern at that site over a cell of the frame (width x height cells over its
//                G.width x G.height pixels, cell i spanning floor(i W / w) .. floor((i + 1) W / w)); how the camera
//                reduces the frame, its window and its scale are not read
const THUMB_E143 = {
  thumb: 0x503AFB12,        // TAKE's lookup of a shot's thumbnail handle (d0 the id)
  work: 0x5053841F,         // the white-balance step's +36 clear and +37 test of the record's +38764
  size: 0x5039106A,         // the computation's choice of the size table (and, within PLANES_SPAN after it, its plane pointers)
};
// clr d0; movbu d0,(52,sp); movhu (OFF,a3),d0; movbu d0,(57,sp); movbu (MODE,a3),d0; cmp 12,d0 (MODE at bytes 13..16)
const WORK_FORM = [0x00, 0xf8, 0x92, 0x34, 0xfa, 0x63, null, null, 0xf8, 0x92, 0x39, 0xfc, 0x43, null, null, null, null, 0xa0, 0x0c];
const WORK_MODE = 13, WORK_MODE_T1 = 12;
// add 37,d0; mov d0,(16,sp); mov d0,a0; movbu (a0),d1; mov d3,d0; udfu01 10,d0; add T1,d0; mov d0,(20,sp); cmp 1,d1;
// beq; mov d3,d0; udfu01 10,d0; add T0,d0; mov d0,(20,sp) (T1 at bytes 14..17, T0 at 30..33)
const SIZE_FORM = [0x28, 0x25, 0x42, 0x10, 0xf1, 0xe0, 0xf0, 0x44, 0x8c, 0xf9, 0x14, 0x0a, 0xfc, 0xc0, null, null, null, null,
  0x42, 0x14, 0xa5, 0x01, 0xc8, 0x0e, 0x8c, 0xf9, 0x14, 0x0a, 0xfc, 0xc0, null, null, null, null, 0x42, 0x14];
const SIZE_T1 = 14, SIZE_T0 = 30;
// the plane pointers, within PLANES_SPAN bytes after SIZE (E143 +0x5a7, E146 and E147 +0x5a7): `add 116,aN` and `add
// 120,aN` (the width's and height's stores, 2x 74 / 2x 78), within 0x20 bytes on the multiply `udf01` (f6 1x), and
// within 0x10 bytes on the four stores `mov Dn,(148,a0)`, (152,a0), (156,a0), (160,a0) (fa 1x 94 00 .. a0 00), each
// within 0x10 bytes of the last
const PLANES = 4, PLANES_SPAN = 0x700, PLANE_AT = [148, 152, 156, 160];
function planesAt(b) {
  const find = (from, span, f) => { for (let k = from; k < Math.min(from + span, b.length - 4); k++) if (f(k)) return k; return -1; };
  const add = (k, v) => (b[k] & 0xfc) === 0x20 && b[k + 1] === v;
  for (let i = 0; i < b.length - 4; i++) {
    if (!add(i, 116)) continue;
    const h = find(i + 2, 0x10, (k) => add(k, 120)), m = h < 0 ? -1 : find(h + 2, 0x20, (k) => b[k] === 0xf6 && (b[k + 1] & 0xf0) === 0x10);
    let at = m;
    for (const o of PLANE_AT) at = at < 0 ? -1 : find(at + 1, 0x10, (k) => b[k] === 0xfa && (b[k + 1] & 0xf0) === 0x10 && b[k + 2] === o && b[k + 3] === 0);
    if (at >= 0) return i;
  }
  return -1;
}
// a pool class of one region (E143's bank 1, 0x5053711e; E146 0x5051434c, E147 0x5052348c; D): `cmp MAX,d2` (the
// handle's low byte: 192 on E143, 256 on E146 and E147) and, after it, `mov (12,aP),d0; mov (8,aP),d1; udf01 d0,Dn`
// (block, base, the multiply), with no load of a region's count. Returns MAX, or null for another form
function poolOne(b) {
  const lim = b.findIndex((x, i) => x === 0xfa && b[i + 1] === 0xca);
  const at = b.findIndex((x, i) => i > lim && x === 0xf8 && (b[i + 1] & 0xf0) === 0x00 && b[i + 2] === POOL_BLOCK && b[i + 3] === 0xf8 && (b[i + 4] & 0xf0) === 0x00 && b[i + 5] === POOL_BASE && b[i + 6] === 0xf6 && (b[i + 7] & 0xf0) === 0x10);
  return lim >= 0 && at > lim && poolCount(b) === null ? b[lim + 2] | b[lim + 3] << 8 : null;
}
const u32le = (b, i) => (b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0;

// The thumbnail's reading on this body, or {skip: reason} where its bytes differ
export function thumbGeometry(sim, R = THUMB_E143) {
  const none = Object.entries(R).find(([, a]) => isUnmapped(A(a)));
  if (none) return { skip: `the port places no ${none[0]} (E143 ${h8(none[1])}) on this body` };
  const read = (k, form) => { const b = sim.read(runtime(A(R[k])), form.length); return matches(b, form) ? b : null; };
  const w = read('work', WORK_FORM), s = read('size', SIZE_FORM), p = s && planesAt(sim.read(runtime(A(R.size)), PLANES_SPAN));
  if (!w) return { skip: `the white-balance step's work record ${h8(A(R.work))} has another form on this body` };
  if (!s) return { skip: `the white-balance computation's size choice ${h8(A(R.size))} has another form on this body` };
  if (p < 0) return { skip: `the white-balance computation's plane pointers are not found within 0x${PLANES_SPAN.toString(16)} bytes after ${h8(A(R.size))} on this body` };
  return { thumb: A(R.thumb), mode: u32le(w, WORK_MODE), t0: u32le(s, SIZE_T0), t1: u32le(s, SIZE_T1) };
}

// How the evaluation scales a 14-bit level to the thumbnail's (scenelight.mjs S-SCENEWB; E143 0x503913a2..0x50391435, D), in
// the same function after its size choice: with +37 at 1 three halfword tables by +36's low four bits, else three others,
// `mov T,a0; movhu (d3,a0),Dn` each, then the record's level `movhu (BLACK,a3),d0; asr PRE,d0; udf01 MUL,d0; lsr SHIFT,d0`,
// whose registers say which table is which (E143 the multiplier first, E146 and E147 the shift). Returns {sizes: [T0, T1],
// tables: [{mul, shift, pre}, ..], black: the record's four levels}, or {skip: reason}
const SCALE_FORM = [0xa0, 0x01, 0xc9, null, 0x5b, 0x08], SCALE_SPAN = 0x500;
export function thumbScale(sim, R = THUMB_E143) {
  const at = runtime(A(R.size)), b = sim.read(at, SCALE_SPAN), size = sim.read(at, SIZE_FORM.length), skip = (what) => ({ skip: `the white-balance computation's ${what} has another form on this body (after ${h8(A(R.size))})` });
  if (!matches(size, SIZE_FORM)) return skip('size choice');
  const p = b.findIndex((_, i) => i > SIZE_FORM.length && matches(b.subarray(i, i + SCALE_FORM.length), SCALE_FORM));
  if (p < 0) return skip('choice of a scale');
  // from i: up to three loads of a table's address, each with the register its halfword goes to (null: after the branch's end)
  const tables = (i) => {
    const out = [];
    for (; out.length < 3 && i < b.length - 8; i++) if (b[i] === 0xfc && b[i + 1] === 0xdc) { const q = b[i + 6] === 0xf4 ? i + 6 : b[i + 7] === 0xf4 ? i + 7 : -1; out.push([u32le(b, i + 2), q < 0 ? null : b[q + 1] >> 4 & 3]); i += 5; }
    return out;
  };
  const one = tables(p), other = tables(p + 3 + b[p + 3] - 1);
  // (the level's place in the record as 32 bits, or as 16 on E137, E144 and E148, whose record is smaller)
  const load = (i) => (b[i] === 0xfc && b[i + 1] === 0x63 ? 6 : b[i] === 0xfa && b[i + 1] === 0x63 ? 4 : 0);
  const k = b.findIndex((_, i) => { const n = i > p ? load(i) : 0; return n && b[i + n] === 0xf2 && b[i + n + 2] === 0xf6 && b[i + n + 4] === 0xf2; }), n = k < 0 ? 0 : load(k);
  if (one.length < 3 || other.length < 3 || k < 0) return skip('scale');
  const pre = b[k + n + 1] >> 2 & 3, mul = b[k + n + 3] >> 2 & 3, shift = b[k + n + 5] >> 2 & 3;
  const named = (list) => { const of = (r) => list.find(([, x]) => x === r)?.[0]; return { mul: of(mul), shift: of(shift), pre: of(pre) ?? list[2][0] }; };
  const [t1, t0] = [named(one), named(other)];
  if ([t0, t1].some((t) => !t.mul || !t.shift || new Set(Object.values(t)).size !== 3)) return skip('tables of a scale');
  return { sizes: [u32le(size, SIZE_T0), u32le(size, SIZE_T1)], tables: [t0, t1], black: n === 6 ? u32le(b, k + 2) : b[k + 2] | b[k + 3] << 8 };
}

// the four planes (A-RAWTHUMB-1) of a w x h thumbnail of the frame G, made once per geometry
let thumbCached = null;
export function thumbPattern(G, w, h) {
  const key = `${G.width}:${G.height}:${w}:${h}`;
  if (thumbCached?.key === key) return thumbCached.data;
  // the mean of round(4095 v / (n - 1)) over the v of parity `odd` in [lo, hi)
  const mean = (lo, hi, odd, n) => {
    let s = 0, c = 0;
    for (let v = lo + ((lo & 1) !== odd ? 1 : 0); v < hi; v += 2) { s += Math.round(4095 * v / (n - 1)); c++; }
    return c ? Math.round(s / c) : 0;
  };
  const cells = (n, k) => Array.from({ length: k }, (_, i) => [Math.floor(i * n / k), Math.floor((i + 1) * n / k)]);
  const xs = cells(G.width, w), ys = cells(G.height, h);
  const R = xs.map(([lo, hi]) => mean(lo, hi, 0, G.width)), B = ys.map(([lo, hi]) => mean(lo, hi, 1, G.height));
  const data = new Uint8Array(PLANES * w * h * 2), dv = new DataView(data.buffer);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 2, plane = w * h * 2;
      dv.setUint16(at, R[x], true); dv.setUint16(plane + at, 2048, true); dv.setUint16(2 * plane + at, 2048, true); dv.setUint16(3 * plane + at, B[y], true);
    }
  }
  thumbCached = { key, data };
  return data;
}

// S-RAWTHUMB on a shot {id, record} after S-RAWFRAME (G its geometry, T thumbGeometry's): TAKE's thumbnail handle and
// MM's address natively, the size by the record's mode as the white-balance step picks it, the planes written. Returns
// {handle, address, size, block, width, height}; throws where the buffer is missing or the planes do not fit MM's block
export function rawThumb(lab, shot, G, T) {
  const sim = lab.sim, e0 = lab.kernel.errors.length;
  const handle = lab.call(T.thumb, { d0: shot.id }, null, null, 2000000).d0 & 0xFFFF;
  const address = lab.call(G.mm_addr, { d0: handle }, null, null, 2000000).d0 >>> 0;
  if (!handle || !address || lab.kernel.errors.length !== e0) throw new RawFrameError(`S-RAWTHUMB: the shot ${shot.id}'s thumbnail handle 0x${handle.toString(16)}, MM's address ${h8(address)} (error logs: ${lab.kernel.errors.slice(e0).map(([c]) => h8(c)).join(' ') || 'none'})`);
  const pool = sim.u32(G.banks + 8 * (handle >>> 8) + 4) >>> 0, method = pool ? sim.u32(sim.u32(pool) + 8) >>> 0 : 0;
  // bank 0's class (the first region's count at G.pool_count), or a class of one region (poolOne: n 1..MAX at
  // (12,pool) x (n - 1) + (8,pool), D), read by its loads
  const one = method && method !== G.pool_addr ? poolOne(sim.read(method, POOL_SPAN)) : null;
  if (!pool || (method !== G.pool_addr && !one)) throw new RawFrameError(`S-RAWTHUMB: the thumbnail handle 0x${handle.toString(16)}'s pool ${h8(pool)} has the address method ${h8(method)}, neither bank 0's class ${h8(G.pool_addr)} nor one of one region`);
  const n = handle & 0xFF, count = one ?? u16(sim.read(pool + G.pool_count, 2), 0), block = sim.u32(pool + POOL_BLOCK) >>> 0, base = sim.u32(pool + POOL_BASE) >>> 0;
  if (n < 1 || n > count || address !== (base + block * (n - 1)) >>> 0) throw new RawFrameError(`S-RAWTHUMB: MM's address ${h8(address)} of the handle 0x${handle.toString(16)} is not block ${n} of its pool's first region (base ${h8(base)}, block 0x${block.toString(16)}, ${count} blocks)`);
  // the size table's row 0 (the step's +36 cleared), T1 where the record's mode byte is 12 and T0 for every other value
  // (0x50538430: one compare, a still's 0 and a SH1 / SH2 shot's 1 alike, D)
  const mode = sim.read(shot.record + T.mode, 1)[0], row = sim.read(mode === WORK_MODE_T1 ? T.t1 : T.t0, 4), width = u16(row, 0), height = u16(row, 2);
  const data = thumbPattern(G, width, height);
  if (!width || !height || data.length > block) throw new RawFrameError(`S-RAWTHUMB: the thumbnail's ${width} x ${height} x ${PLANES} halfwords do not fit MM's block of 0x${block.toString(16)}`);
  if (!mapped(sim, address) || !mapped(sim, address + data.length - 1)) throw new RawFrameError(`S-RAWTHUMB: MM's block ${h8(address)}..${h8(address + data.length)} lies outside the lab's DRAM`);
  sim.write(address, data);
  return { handle, address, size: data.length, block, width, height };
}
