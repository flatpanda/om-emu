// Readers of the shown GUI buffers. check_menu.displayed_windows: the play runtime (the WINDOWS:800 / :900 debug tokens)
// and the checks (check_menu, check_nav) both use it, kept in src/ so that the lab side does not import checks/.
import { DEVICE, LATER } from './display.mjs';
import { MenuError } from './menu.mjs';
import { STRIDE, HEIGHT } from './osd.mjs';
import { ValueError } from './errors.mjs';
import { show } from '../util/show.mjs';

// What the VSC fetches for OSD1..OSD3 on the device's channel, from the latched registers: [{ base, stride (bytes),
// rsz1, rsz2, rsz4 }], null for a word never latched. Kind 1 has them as OSDnDMASADR (<< 4), OSDnDMALD ([..:3] in 128 bytes)
// and OSDnRSZ1/2/4; kinds 2 and 3 have a byte address in DMA12 + q (+0x44), the stride in 64 bytes in DMA18 + q (+0x5c)
// and the scaler's words from +0x148 + 0x18 q (src/dev/vsccompose2.mjs 'OSD plane q', 'OSD scaler'). Those are read
// from the device: kind 3 has no latched bank in its address space for most of them (board.mjs vsc.latched).
export function osd_fetches(lab, device) {
  const c = DEVICE[device].channel, times = (v, f) => (v === null ? null : f(v));
  if (LATER) {
    const v = lab.sim.m.devices.vsc, flags = v.mFlags(c), at = (off) => (v.dbg[flags + off / 4] ? v.ch[c].m[off / 4] : null);
    return [0, 1, 2].map((q) => ({ base: at(0x44 + 4 * q), stride: times(at(0x5C + 4 * q), (x) => x * 64),
      rsz1: at(0x148 + 0x18 * q), rsz2: at(0x14C + 0x18 * q), rsz4: at(0x154 + 0x18 * q) }));
  }
  const bank = lab.vsc.bank(c, true), at = (name) => bank.get(name) ?? null;
  return ['OSD1', 'OSD2', 'OSD3'].map((n) => ({ base: times(at(`${n}DMASADR`), (x) => x * 16), stride: times(at(`${n}DMALD`), (x) => (x >> 3) * 128),
    rsz1: at(`${n}RSZ1`), rsz2: at(`${n}RSZ2`), rsz4: at(`${n}RSZ4`) }));
}

// width x 600 windows of the GUI buffers the VSC shows (OSD1/2/3 = GUI layers 0/1/2 on E143; E144 has layer 2 in OSD1):
// 900 for the layout-1 panel, 800 for the layout-0 (EVF layout) panel. Returns Map OSD plane - 1 -> bytes (width * 600).
// The rows are the GUI canvas's (osd.mjs STRIDE, the model's fact 'gui'); a window wider or higher than it is refused.
export function displayed_windows(lab, device, width = 900) {
  if (width > STRIDE || HEIGHT < 600) throw new ValueError(`a ${width} x 600 window: the GUI canvas is ${STRIDE} x ${HEIGHT} on this body`);
  const planes = osd_fetches(lab, device);
  const out = new Map();
  for (let layer = 0; layer < 3; layer++) {
    const { base } = planes[layer];
    if (base === null) {
      throw new MenuError(`${device}: ${LATER ? `DMA${12 + layer}` : `OSD${layer + 1}DMASADR`} never latched: the GUI did not reach the display (sends ${show(lab.kernel.events.filter((e) => e[0] === 'send').map((e) => e[1]))})`);
    }
    const buf = new Uint8Array(width * 600);
    for (let y = 0; y < 600; y++) buf.set(lab.sim.read(base + y * STRIDE, width), y * width);
    out.set(layer, buf);
  }
  return out;
}
