// H-REQ's geometry: where the live view's image lies on the display, asked of the firmware's own code
// (docs/hle-gaps/4.9.md 4.9.8; the functions are read from the image by src/fw/facts.mjs liveArea; addresses E143's,
// D unless tagged).
//
// The application computes that area each time it asks for a histogram of the live view (CapHis 0x50bb6092, DISPLAY
// cmd 13's main area):
//   - the image view of the display: 0x50d85921 gives its size, the whole display (the TFT's 900 x 600, E147's EVF's
//     1024 x 768), or on an EVF with MODE_FINDER_STYLE_MENU 1 or 2 (0x50d85a63) record 4 of the layout table 0x62a5f070
//     (X, E143: {2, 4}..{1597, 1083}, 1596 x 1080);
//   - the still aspect ratio (MODE_ASPECT_RATIO) fitted into it, both sides even (0x50bb6a08);
//   - the result centred, x even (0x50bb6130..0x50bb616f), and moved by record 4's corner on that EVF style
//     (0x50bb63df..0x50bb6431).
// lvArea makes the same calls in the same order and returns that rectangle, which H-REQ hands the TH API as to_target
// and to_coordinate. That the camera's own TH request (mvr's builders, 0x50453c2e / 0x50453d88, not read) names the same
// rectangle is I: the application measures its histogram there, and DISP_FRAME clips the subject frames to it (X,
// 4:3 on the TFT: x 50..850, test/test_subject.mjs). While magnify shows its picture the camera's request has another
// rectangle, lvArea's `full`: the whole view, at every aspect ratio (magnifyWindow below).
//
// The source: S-SCENE's frame is the whole 4:3 sensor (SENSOR_FRAME) and the request crops the aspect ratio out of its
// middle, as the camera's aspect ratios crop its sensor (I).
//
// All 19 bodies hold these functions, eleven of them the view getter in an older form (facts.mjs liveArea). The
// rectangle is in panel pixels, which are not square on E145 (1440 x 480) and on E129 and E132 (960 x 480): the view
// getter also gives the shape of the view, 3:2 there (X), and the fit reckons with it (1:1 is 960 x 480 and 640 x 480,
// X). lvArea's `pixel` is the width of a pixel by its height from the two (docs/hle-gaps/4.2.md 4.2.13)
import { liveArea, liveZoom } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { FirmwareError, runtime } from './hle.mjs';
import { pack } from '../util/bytes.mjs';

export const SENSOR_FRAME = [1440, 1080];
const EVF_STYLE_RECORD = 4;
// the scratch block of one lab: CapHis's object as 0x50bb6a08 reads it (+260 the aspect, +280 the display component),
// that component (its vtable at +0, the view getter at +24), the two words the fit takes by address and the results
const AT = { aspect: 260, component: 280, object: 288, vtable: 292, kind: 320, area: 324, out: 328, ratio: 336,
  corners: 344 }, SIZE = 424;
const LIVE_KIND = 17;                       // CapHis's word 0x62b07cb8 for the live view (0x50bb60ac)

const rules = new WeakMap(), zooms = new WeakMap(), scratch = new WeakMap();
// the body's functions (facts.mjs liveArea), undefined for an image without them; read once per block
export function areaFns(img) { if (!rules.has(img)) rules.set(img, ruleOf(img, 'liveArea', () => liveArea(img))); return rules.get(img); }

// S-SCENE's window: the part of the sensor's frame the live view shows, drawn over the whole of it (scene.mjs renderFrame),
// so that a move of it sends no request (docs/hle-gaps/4.2.md 4.2.12; D
// unless tagged): {at: [u, v], part}, the middle in fractions of the frame and the share of its sides; null: all of it.
// Read from memory alone, since the histogram's unit asks for a frame inside a device event.
//
// Magnify (the words: facts.mjs liveZoom, with the addresses): the application hands the capture driver the area, its
// middle x, y in 1/200 of the whole frame from the frame's middle and the rate in percent, and that driver takes the area
// out of the sensor's 5184 x 3888: 1728, 1032, 736, 514 and 364 pixels wide at the rates 300 to 1400 (X), 5184 over the
// rate within 2 %. A-LVZOOM: the through image shows that area, enlarged by the rate itself.
// Its shape is the display's, not the aspect ratio's (docs/hle-gaps/4.2.md 4.2.22). The application keeps the area's
// middle so far inside the aspect ratio's picture that an area as wide as the frame over the rate, with the shape of
// the view (3:2 on the TFT), stays in it (0x50bd5987, the area at 0x50bd5c55..0x50bd5ce1): in 1/200 of the frame to 67
// and 71 at 3 times and Image Aspect 4:3, 67 and 56 at 3:2, 67 and 41 at 16:9, 42 and 71 at 1:1 (X; the 3:2 and the
// 16:9 picture less 11 and 14 of its 600 rows). MVR's request for the enlarged picture (0x5045296b, and the same way
// on the E144 family) takes the area's whole width and of its height what has the panel's shape (0x50453a86), and
// fills the view with it, centred there, whatever the aspect ratio (0x50452c34..0x50452c6b, from the through command's
// second rectangle). So the lab's window, which has the frame's 4:3, is drawn over the whole frame and H-REQ crops the
// view's shape out of its middle, as it does the aspect ratio's. shape: the crop's share of the frame's sides, by
// which the window is kept in the frame where the words lie past the application's limits.
// The word `shown` tells the magnified picture from the first press, which only draws the area's frame. E118, E120 and
// E122 keep the three in settings instead, whose values the caller passes as {shown, at, rate} (play.mjs lv_window;
// `at` x in the high half, y in the low; docs/model-survey.md finding 187).
export function zoomFns(img) { if (!zooms.has(img)) zooms.set(img, ruleOf(img, 'liveZoom', () => liveZoom(img))); return zooms.get(img); }
export const magnifyShown = (sim, m, kept = null) => m !== undefined && (m.settings === undefined ? sim.u32(m.shown) !== 0 : kept?.shown === 1);
export function magnifyWindow(sim, m, kept = null, shape = [1, 1]) {
  if (!magnifyShown(sim, m, kept)) return null;
  const s16 = (v) => v << 16 >> 16, half = (p) => { const b = sim.read(p, 2); return b[0] | b[1] << 8; };
  if (m.settings === undefined && !sim.read(m.on, 1)[0]) return null;
  const [x, y, rate] = (m.settings === undefined ? [half(m.x), half(m.y), half(m.rate)] : [kept.at >>> 16, kept.at, kept.rate]).map(s16);
  if (rate <= 100) return null;
  const part = 100 / rate, inside = (c, half) => Math.min(1 - half, Math.max(half, 0.5 + c / m.unit));
  return { at: [inside(x, part * shape[0] / 2), inside(y, part * shape[1] / 2)], part };
}
// The Digital Tele-converter: on where its setting is 1 and its ratio over 100 percent (the application's own test, facts.mjs
// liveZoom tele); the middle of the frame, 100 over the ratio of its sides. on, ratio: the two settings' values. While
// magnify shows its area the converter changes nothing: the area and the rate stay the whole sensor's, and the screen
// prints the rate divided by the ratio (X).
export const teleWindow = (on, ratio) => (on === 1 && ratio > 100 ? { at: [0.5, 0.5], part: 100 / ratio } : null);
// a box [u0, v0, u1, v1] of the frame as the window shows it, clipped to it; null where nothing of it shows
export function inWindow(box, window) {
  if (window === null) return box;
  const b = box.map((c, i) => Math.min(1, Math.max(0, 0.5 + (c - window.at[i & 1]) / window.part)));
  return b[2] > b[0] && b[3] > b[1] ? b : null;
}

// the largest part of the sensor's frame with the ratio of w x h, in its middle: [[x, y], [width, height]], all even
export function sensorCrop([w, h], [fw, fh] = SENSOR_FRAME) {
  const wide = w * fh >= h * fw;
  const cw = wide ? fw : Math.round((fh * w) / h) & ~1, ch = wide ? Math.round((fw * h) / w) & ~1 : fh;
  return [[((fw - cw) >> 1) & ~1, ((fh - ch) >> 1) & ~1], [cw, ch]];
}

// A crop of the frame for an output that is larger than it: [[x, y], [width, height]], the size nearest the crop's whose
// samples all lie in it. The firmware's step (X: the registers after H-REQ at 1438 to 1920, 1440 to 1620 and to 1600,
// 1080 to 1200, 810 to 900 columns, 960 and 809 to 1080, 1080 to 1200 rows; the rows also in checks/check_liveview.mjs) is
// src * 4096 / dst where that is whole, else (src - 1) * 4096 / (dst - 1) rounded down for the columns, which stays
// inside, and (src - 1) * 4096 / dst rounded up for the rows. A whole one, as at 1440 x 810 to 1920 x 1080 (0xc00), takes
// the last pixel's second tap from past the source, A6's unknown (display.mjs img_edge). The width stays even
export function tapsInside(at, src, dst, frame = SENSOR_FRAME) {
  const inside = (m, d, rows) => {
    const step = (m * 4096) % d === 0 ? (m * 4096) / d : rows ? Math.ceil(((m - 1) * 4096) / d) : Math.floor(((m - 1) * 4096) / (d - 1));
    const last = Math.ceil(((d - 1) * step) / 4096);
    return (rows ? last : last | 1) < m;
  };
  const out = src.map((n, i) => {
    if (n >= dst[i]) return n;
    for (let k = 0; k <= n / 50; k += i === 0 ? 2 : 1) for (const m of [n - k, n + k]) if (m <= frame[i] && inside(m, dst[i], i === 1)) return m;
    throw new FirmwareError(`H-REQ: no source near ${n} of ${frame[i]} keeps the samples of ${dst[i]} output pixels in it`);
  });
  return [at.map((p, i) => Math.max(0, Math.min(frame[i] - out[i], p - ((out[i] - src[i]) >> 1))) & ~1), out];
}

// The same area on a panel of pw x ph that is not the application's display: with the HDMI output open lvArea answers
// for that one (hdmilv.mjs; X, E143 and E147: 1440 x 1080 at (240, 0)). As the firmware's fit on a whole display: the
// largest, both sides even, in the middle, x even (4:3 on 900 x 600: 800 x 600 at (50, 0), as with no cable), of the
// shape the area has with that display's pixels (720 x 480 on a 480p output is 4:3)
export function areaOn({ size, pixel = 1 }, panel) {
  const [, fit] = sensorCrop([size[0] * pixel, size[1]], panel);
  return { size: fit, at: [((panel[0] - fit[0]) >>> 1) & ~1, (panel[1] - fit[1]) >>> 1] };
}

// The width of a panel pixel by its height, for a view of w x h pixels with the shape rw:rh; 1 where they agree to 1 %
// (record 4 of the older bodies' EVF style is 1009 x 673 with the shape 3:2, X: whole pixels)
export function pixelShape([w, h], [rw, rh]) { const p = (rw * h) / (rh * w); return Math.abs(p - 1) < 0.01 ? 1 : p; }

// The live view's rectangle on the display the application has open: {size: [w, h], at: [x, y], view: [w, h], pixel,
// aspect, style, full: {size, at} the view's own}; null on an image without the rule. device: the lab's, 'tft' or
// 'evf' (the firmware's property names the same one after a switch, play.mjs)
export function lvArea(lab, device) {
  const f = areaFns(lab.image);
  if (f === undefined) return null;
  const LIMIT = 2000000, u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
  if (!scratch.has(lab)) scratch.set(lab, lab.alloc(new Uint8Array(SIZE), 16));
  const at = scratch.get(lab);
  const aspect = lab.call(f.getter, { d0: f.aspect }, null, null, LIMIT).d0 & 0xFFFF;
  const block = new Uint8Array(SIZE);
  block.set(pack('<H', aspect), AT.aspect);
  block.set(pack('<I', at + AT.object), AT.component);
  block.set(pack('<I', at + AT.vtable), AT.object);
  block.set(pack('<I', runtime(f.view)), AT.vtable + 24);
  block.set(pack('<I', LIVE_KIND), AT.kind);
  lab.sim.write(at, block);
  lab.calls(f.view, { a0: at + AT.object, d0: 1, a1: at + AT.out, d1: at + AT.ratio }, undefined, undefined, LIMIT);
  const pair = (a = AT.out) => [lab.sim.u32(at + a), lab.sim.u32(at + a + 4)], view = pair(), ratio = pair(AT.ratio);
  lab.call(f.fit, { a0: at, d0: at + AT.kind, d1: at + AT.area, a1: at + AT.out }, null, null, LIMIT);
  const size = pair(), org = [((view[0] - size[0]) >>> 1) & ~1, (view[1] - size[1]) >>> 1], full = { size: view, at: [0, 0] };
  const style = device === 'evf' && lab.call(f.style, null, null, null, LIMIT).d0 === 1;
  if (style) {
    if (lab.call(f.corners, { d0: EVF_STYLE_RECORD, a0: at + AT.corners }, null, null, LIMIT).d0 & 0xFFFF) throw new FirmwareError('H-REQ: the layout table gives no record 4');
    full.at = [u16(at + AT.corners), u16(at + AT.corners + 2)];
    full.at.forEach((v, i) => { org[i] += v; });
  }
  if (!(size[0] > 0 && size[1] > 0 && size[0] <= view[0] && size[1] <= view[1])) throw new FirmwareError(`H-REQ: the live view's area ${size} is not in its view ${view}`);
  if (!(ratio[0] > 0 && ratio[1] > 0)) throw new FirmwareError(`H-REQ: the view getter gives the shape ${ratio}`);
  return { size, at: org, view, pixel: pixelShape(view, ratio), aspect, style, full };
}
