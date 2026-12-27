// S-HDMISINK: the sink the lab puts on the HDMI port (src/dev/hdmi.mjs, the play input hdmi plug; docs/hle-gaps/4.9.md 4.9,
// 4.9.12): an EDID composed for the lab by the VESA E-EDID 1.3 and CTA-861 layouts, not captured from a monitor. SINKS
// names the kinds; the default is a 1080p60 monitor. Base block: manufacturer ZZZ (no vendor), product 1, serial 0,
// week 1 of 2026; digital input, 60 x 34 cm, gamma 2.2, RGB, the preferred timing first; sRGB chromaticity; 640x480 at
// 60 Hz established (with 1080p60 800x600 and 1024x768 too, and 1920x1080 at 60 Hz standard); the descriptors: the
// first VIC's timing, range limits up to 76 Hz / 30-83 kHz / 170 MHz, the name "OM-EMU LAB" (the third descriptor,
// where the firmware's parse copies the name from) and a dummy; one extension. Extension: CTA-861 revision 3 (basic
// audio, YCbCr 4:4:4 and 4:2:2, one native timing), a video block with the sink's VICs, the first one native, an audio
// block (LPCM, 2 channels, 32 / 44.1 / 48 kHz, 16 / 20 / 24 bits), the HDMI vendor block (IEEE OUI 00-0C-03, physical
// address 1.0.0.0) and the first VIC's timing again. Without the HDMI vendor block the sink is a DVI one (D: the
// driver tells the two apart by that OUI alone, docs/hle-gaps/4.9.md 4.9.12): then no audio, no audio block and RGB
// only. Each block ends in its checksum. The sink noddc is the 1080p60 one with a DDC that acknowledges no read
// (A-HDMINACK, src/dev/hdmi.mjs; 4.9.14).
import { ValueError } from './errors.mjs';

const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
export const SINK_NAME = 'OM-EMU LAB';
// The sinks by name: the VICs of the video block, the preferred one first, and whether the HDMI vendor block is there.
// The format each leads to on a blank camera (the opened word's bits 31..24, an index of the firmware's format table;
// X, E143, E146 and E147, test/test_hdmi.mjs hdmiSinkSession): 13, 4, 14, 10, 0 and 13; noddc's EDID is never read
export const SINKS = {
  '1080p60': { vics: [16, 4, 3, 2, 1], hdmi: true },
  '720p60': { vics: [4], hdmi: true },
  '1080p50': { vics: [31], hdmi: true },
  '1080i60': { vics: [5], hdmi: true },
  '480p60': { vics: [2], hdmi: true },
  dvi: { vics: [16], hdmi: false },
  noddc: { vics: [16, 4, 3, 2, 1], hdmi: true, ddc: false },
};
export const DEFAULT_SINK = '1080p60', SINK_VICS = SINKS[DEFAULT_SINK].vics;
export function sinkByName(name) {
  if (!Object.hasOwn(SINKS, name)) throw new ValueError(`hdmi: sink ${JSON.stringify(name)} (${Object.keys(SINKS).join(', ')})`);
  return SINKS[name];
}

// The timings a sink can prefer, by VIC (CTA-861): the pixel clock in 10 kHz, then active, front porch, sync and back
// porch across and down (of one field where interlaced), and the descriptor's last byte (digital separate sync, its
// polarities, bit 7 interlaced)
const TIMINGS = {
  2: [2700, 720, 16, 62, 60, 480, 9, 6, 30, 0x18],
  4: [7425, 1280, 110, 40, 220, 720, 5, 5, 20, 0x1e],
  5: [7425, 1920, 88, 44, 148, 540, 2, 5, 15, 0x9e],
  16: [14850, 1920, 88, 44, 148, 1080, 4, 5, 36, 0x1e],
  31: [14850, 1920, 528, 44, 148, 1080, 4, 5, 36, 0x1e],
};
const MM = [600, 340];                       // the picture's size
// a VIC's 18-byte detailed timing descriptor
function descriptor([clock, ha, hf, hs, hb, va, vf, vs, vb, flags]) {
  const hblank = hf + hs + hb, vblank = vf + vs + vb;
  return [clock & 255, clock >> 8, ha & 255, hblank & 255, (ha >> 8) << 4 | hblank >> 8, va & 255, vblank & 255,
    (va >> 8) << 4 | vblank >> 8, hf & 255, hs & 255, (vf & 15) << 4 | (vs & 15), (hf >> 8) << 6 | (hs >> 8) << 4 | (vf >> 4) << 2 | vs >> 4,
    MM[0] & 255, MM[1] & 255, (MM[0] >> 8) << 4 | MM[1] >> 8, 0, 0, flags];
}
// its pictures a second (fields where interlaced, half a line more each)
const rate = ([clock, ha, hf, hs, hb, va, vf, vs, vb, flags]) => clock * 1e4 / ((ha + hf + hs + hb) * (va + vf + vs + vb + (flags & 0x80 ? 0.5 : 0)));

// a block's checksum byte: its 128 bytes sum to 0 mod 256
function checksum(b) {
  let s = 0;
  for (let i = 0; i < 127; i++) s += b[i];
  b[127] = (256 - (s & 255)) & 255;
  return b;
}
// The sink's EDID, 256 bytes: vics, the VICs it lists, the first preferred and native; hdmi: false leaves the HDMI
// vendor block out (DVI). checksum: false leaves the base block's checksum off by one (a negative control: the
// firmware retries the block and gives up, docs/hle-gaps/4.9.md 4.9).
export function sinkEdid({ vics = SINK_VICS, hdmi = true, checksum: valid = true } = {}) {
  const timing = TIMINGS[vics[0]];
  if (!timing || vics.length > 31 || !vics.every((v) => Number.isInteger(v) && v > 0 && v < 128)) throw new ValueError(`hdmi: a sink with the VICs ${JSON.stringify(vics)}: at most 31, the first one of ${Object.keys(TIMINGS).join(', ')}`);
  const preferred = descriptor(timing), full = vics[0] === 16;
  const base = new Uint8Array(128);
  base.set([0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00]);
  base.set([0x6b, 0x5a, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 1, 2026 - 1990, 1, 3], 8);
  base.set([0x80, 60, 34, 0x78, 0x0a], 20);
  base.set([0xee, 0x91, 0xa3, 0x54, 0x4c, 0x99, 0x26, 0x0f, 0x50, 0x54], 25);
  base.set(full ? [0x21, 0x08, 0x00] : [0x20, 0x00, 0x00], 35);
  base.set([...(full ? [0xd1, 0xc0] : [1, 1]), 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 38);
  base.set(preferred, 54);
  base.set([0, 0, 0, 0xfd, 0, Math.min(56, Math.floor(rate(timing))), 76, 30, 83, 17, 0x00, 0x0a, 0x20, 0x20, 0x20, 0x20, 0x20, 0x20], 72);
  base.set([0, 0, 0, 0xfc, 0, ...ascii(`${SINK_NAME}\n`.padEnd(13, ' '))], 90);
  base.set([0, 0, 0, 0x10, 0], 108);
  base[126] = 1;
  const data = [0x40 | vics.length, 0x80 | vics[0], ...vics.slice(1),
    ...(hdmi ? [0x23, 0x09, 0x07, 0x07, 0x65, 0x03, 0x0c, 0x00, 0x10, 0x00] : [])];
  const ext = new Uint8Array(128);
  ext.set([0x02, 0x03, 4 + data.length, hdmi ? 0x71 : 0x01, ...data]);
  ext.set(preferred, 4 + data.length);
  checksum(base); checksum(ext);
  if (!valid) base[127] ^= 1;
  const edid = new Uint8Array(256);
  edid.set(base);
  edid.set(ext, 128);
  return edid;
}
