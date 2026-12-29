// S-PIXCLEAN: Setup's Pixel Mapping on a sensor without defects (E143, E146, E147; docs/hle-gaps/4.7.md 4.7.76, before
// it 4.4.18's refusal S-PIXMAP). TAKE_FUNC's mapping (0x503a87b4) takes a dark frame, has the image pipe look for
// defects in it ten times and more, stores the lists in E, steps the dust reduction's count 0x38b4 and ends well; the
// application then saves E (0x504103b2, D). The lab has no frame to look in, so of that:
//   - the requests to the camera driver for its frames, the first (0x503a8cba) and one in each other read-out after it
//     (0x503a58ca), are accepted and completed with status 0: 7 (the packet's phases 0, 1 and 6), 9 and 137 (the
//     close-down), 15 and, at the mapping's end, 16;
//   - each detection's request runs natively in the driver's handler (0x50167b8c) but for the pipe's look (0x5016849d),
//     which is answered 0 with nothing written: no defect found, so the user's list stays as it is, empty;
//   - what the handler then builds from the lists (0x50168b75 -> 0x50169b7f, the focus pixels' maps and lists) is the
//     firmware's own; its two reads of the maker's lists in the raw area at 0x402a0000 are erased bytes, whose count,
//     in F1, is 0 (H-F1BLANK).
import { pixelClean } from '../fw/facts-nvram.mjs';
import { STORAGE_E143 } from '../fw/facts-const.mjs';
import { fact } from '../fw/model.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { FirmwareError, disasm, runtime, where } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

class PixCleanError extends FirmwareError {}
const REQUESTS = [7, 9, 15, 16, 137], END = 16;     // the driver's requests of the mapping's frames; its last
const READ = 0x10200, RAW_BYTES = 0x1300000;           // the raw area, 19 MiB (docs/hle-gaps/4.7.md 4.7.76)
export class PixClean {
  constructor(take, fact_) {
    this.lab = take.lab; this.take = take;
    this.f = ruleOf(this.lab.env.rom, 'pixelClean', () => pixelClean(this.lab.env.rom, fact_.from, fact_.refused));
    this.runs = 0; this.looks = 0; this.raws = 0; this.hooked = false; this.open = false;
  }
  // the camera driver's request at r, or false for one of others
  request(h, r, q, id, cb, limit) {
    const at = disasm(r.mdr), { lab, f } = this;
    if (at === f.detect) { this.hook(); lab.passthrough(r); return true; }
    if (at === f.from) { this.runs++; this.open = true; } else if (!this.open || !REQUESTS.includes(id)) return false;
    if (id === END) this.open = false;
    if (cb) this.take.pending.push({ what: `S-PIXCLEAN: request ${id} of the mapping: completion ${h8(disasm(cb))}(0, request)`, run: () => lab.calls(disasm(cb), { d0: 0, a0: q }, undefined, undefined, limit) });
    h.finish(r, { d0: 0 });
    return true;
  }
  hook() {
    if (this.hooked) return;
    this.hooked = true;
    const { lab, f } = this, { access } = fact('storage', STORAGE_E143).nand;
    lab.hook(f.look, (h, r) => { this.looks++; h.finish(r, { d0: 0 }); }, 'S-PIXCLEAN');
    const raw = (prev) => (h, r) => {
      const a = r.a1 >>> 0, n = r.d0 >>> 0;
      if (a < f.raw || a + n > f.raw + RAW_BYTES || n === 0) return prev(h, r);
      if ((r.d1 >>> 0) !== READ) throw new PixCleanError(`S-PIXCLEAN: NAND access 0x${(r.d1 >>> 0).toString(16)} of ${n} bytes at ${h8(a)} from ${where(r.mdr)}: the raw area is only read`);
      this.raws++;
      lab.sim.write(r.a0 >>> 0, new Uint8Array(n).fill(0xFF));
      return h.finish(r, { d0: 0 });
    };
    if (!lab.hooks.has(runtime(access))) throw new PixCleanError('S-PIXCLEAN: no layer of the flash is in place');
    lab.wrap(access, raw, `${lab.hooks.get(runtime(access))[1]}, S-PIXCLEAN`);
  }
}
