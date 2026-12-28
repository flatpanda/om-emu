// S-IMGLIB: the image library's fills on the E118 family under control camapp 3 (docs/model-survey.md finding 216).
// The library works there by its own block at 0x9e000000, which the lab does not model: a request would stop at the
// block's first register (X, E122 0x50492266). The application fills the rec view's element before it asks REC for the
// picture (X: 0x5049e7e2 with black; the older boards' imgpro unit does it, src/dev/imgpro.mjs), and the display
// clears its planes so. A request of kind 13 is done here at the function that runs one (facts-imglib.mjs): its value
// stored as 32-bit words over the range, or over the rectangle's rows, by the bus, and the function's 0 returned at
// once, where the camera's task waits for the block's interrupt. Any other kind goes on to the library as before, and
// stops at the block. What the block does with a range the bus has no memory for is not known: refused.
import { FirmwareError } from './errors.mjs';
import { IMGLIB_FILL as F, imageRequest } from '../fw/facts-imglib.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const KEPT = 64;   // the newest fills since the lab loaded its frame

// the fill a request asks for: {dst, rows, bytes, pitch, value}, rows of one length `pitch` apart. b: the request
export function fillOf(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u32 = (at) => v.getUint32(at, true), u16 = (at) => v.getUint16(at, true);
  const dst = u32(F.dst), count = u32(F.count), value = u32(F.value), x = F.unit * u16(F.column), width = F.unit * u16(F.width), pitch = F.unit * u16(F.pitch);
  const what = `S-IMGLIB: the fill of ${count} bytes at ${h8(dst)} with ${h8(value)}${pitch ? ` (column ${x}, ${width} bytes of each ${pitch})` : ''}`;
  if (dst % F.unit || count % F.unit) throw new FirmwareError(`${what}: not whole words, not modelled`);
  if (!width && !pitch && !x) return { dst, rows: 1, bytes: count, pitch: count, value, what };
  if (!width || x + width > pitch || count % pitch) throw new FirmwareError(`${what}: not rows of an image, not modelled`);
  return { dst: dst + x, rows: count / pitch, bytes: width, pitch, value, what };
}

// installs the seam; where the body's image has no such library, returns null. fills: how many ran, last the newest
export function installImageLibrary(lab) {
  const at = ruleOf(lab.image, 'imageRequest', () => imageRequest(lab.image));
  if (!at) return null;
  const state = { fills: 0, last: null, over: [] }, bus = lab.sim.m.devices.bus;
  lab.img_cleared = () => state.over;   // the display's: the loaded test frame may be under one (unit_overwrote)
  lab.hook(at.run, (h, r) => {
    const b = lab.sim.read(r.a0 >>> 0, F.bytes);
    if (b[F.kind_at] !== F.kind) return;
    const f = fillOf(b), row = new Uint8Array(f.bytes), v = new DataView(row.buffer);
    if (f.rows && f.bytes && !bus.span(f.dst, (f.rows - 1) * f.pitch + f.bytes)) throw new FirmwareError(`${f.what}: not memory of the lab's`);
    for (let k = 0; k < f.bytes; k += 4) v.setUint32(k, f.value, true);
    for (let k = 0; k < f.rows; k++) bus.write(f.dst + k * f.pitch, row);
    state.fills += 1;
    state.last = f;
    if (lab.img && f.rows && f.bytes) state.over = [...state.over.filter((g) => g.t_ns >= lab.img.loaded_ns), { ...f, t_ns: lab.lab_time() }].slice(-KEPT);
    h.finish(r, { d0: 0 });
  }, 'S-IMGLIB');
  return state;
}
