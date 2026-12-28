// A-HOTPIX-1 (I; docs/hle-gaps/4.3.md 4.3.108): the lab's hot pixels, off by default (scene:hot_pixels=on). On the
// camera a long exposure has sites whose dark current stands out, the same ones in the exposure and in the dark frame
// after it, which is what TAKE_MAIN has the image library take the one off the other for (0x5049076d). S-SCENE's frame
// has none, so without them that subtraction leaves the picture as it was. The model: SITES places of the developed
// frame, the same in every session, each with a rate of its own, from 3 to 120 steps of the 12-bit pixel a second at
// ISO 200, most of them low. What a site has gained grows with the exposure time and with the ISO, and stops at LIMIT,
// so that a dark frame's pixel stays below the level 2000 (of 14 bits, black 1024) that the library gives the unit,
// whose effect is not read (src/dev/imgraw.mjs), with room for the read noise at the lower sensitivities. No sensor was
// measured for the number, the rates or the limit, and the temperature, which the camera's own decision to take a dark
// frame asks for (0x5004f4ab), has no part in it
import { RAW_MAX } from '../dev/imgraw.mjs';

export const SITES = 4000, RATE = [3, 120], LIMIT = 230;

let made = null;
// the sites of a frame G (rawframe.mjs geometry): [{x, y, rate}], by a fixed sequence (a 32-bit LCG)
export function hotSites(G) {
  const key = `${G.width}:${G.height}:${G.crop}`;
  if (made?.key === key) return made.sites;
  let s = 0x2545f491;
  const next = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32, [cw, ch] = G.crop, x0 = (G.width - cw) >> 1, y0 = (G.height - ch) >> 1;
  const sites = Array.from({ length: SITES }, () => { const x = x0 + Math.floor(next() * cw), y = y0 + Math.floor(next() * ch), u = next(); return { x, y, rate: RATE[0] * (RATE[1] / RATE[0]) ** (u * u) }; });
  made = { key, sites };
  return sites;
}
// what a site has gained in 12-bit steps after an exposure of `seconds` at `iso`
export const hotGain = (rate, { seconds, iso }) => Math.min(LIMIT, Math.round(rate * seconds * iso / 200));

// the packed Bayer frame `data` of G (A-RAWFRAME-1) with the hot pixels of that exposure in it, in place; null: none.
// scale(x, y): how many times a frame of several has a site's light (Live GND's: rec.mjs gnd_sum), one if not given
export function addHot(data, G, exposure, scale = null) {
  if (!exposure) return data;
  const row = G.stride / 10 * 16;
  for (const { x, y, rate } of hotSites(G)) {
    const q = y * row + Math.floor(x / 10) * 16 + (x % 10 >> 1) * 3, one = hotGain(rate, exposure), gain = scale ? Math.round(one * scale(x, y)) : one;
    if (x & 1) {
      const v = Math.min(RAW_MAX, (data[q + 1] >> 4 | data[q + 2] << 4) + gain);
      data[q + 1] = data[q + 1] & 0xF | (v & 0xF) << 4; data[q + 2] = v >> 4;
    } else {
      const v = Math.min(RAW_MAX, (data[q] | (data[q + 1] & 0xF) << 8) + gain);
      data[q] = v & 0xFF; data[q + 1] = data[q + 1] & 0xF0 | v >> 8;
    }
  }
  return data;
}
