// S-GNDSUM: Live GND's composition in the DSP's place (E146, E147; docs/hle-gaps/4.3.md 4.3.106; places are offsets in
// E147's main block, D unless tagged). The camera takes 2, 4 or 8 frames (GND2, GND4, GND8), each at the picture's
// exposure time over their number, and ISEQ's four tasks make one Bayer frame of them ("half ND"), natively in the lab
// but for:
//   job 19 (0x430415)  the DSP's: the frames, their black levels and the filter -> the composed frame
//   two passes         the image library's over it (kind 18, facts-imglib.mjs rawNoise), one of a weak and one of
//                      a strong noise reduction, each into a buffer of its own (the board's gnd_pool): natively, on
//                      unit 11 (src/dev/rawnr.mjs S-RAWNR, 4.3.121), which leaves the frame as it is. So both of job
//                      18's frames are the same, and its picture is that frame, whatever the weights are that it
//                      takes from the line
//   job 18 (0x4303cc)  the DSP's: those two frames and the filter's line and width -> the picture's Bayer frame
//   the correction     of the composed frame in its place, the camera driver's request 7 with the shading data of the
//                      camera's own flash and the sensor's bad pixels (take.mjs iseq_cam, camera_flash): accepted and
//                      not made, as the lab's frames have neither
// The firmware computes the filter from the settings (0x87f3d1), and its debug dump names the numbers:
//   GndCoefA, B, C  d(x, y) = 2 (A x + B y) / 16384 + C at the frame's pixel (x, y), in half pixels across the line: A
//                   = -sin, B = cos of the filter's rotation, in 1/16384, C from its centre (60 steps to each edge of
//                   the picture) plus k x GndWidth, k by the step from a table of five floats (0xa02b1c)
//   GndGainMin      2^31 >> step (0xa02b08): the dark side's gain, 1.0 being 2^31
//   GndWidth        5184 x 2 x {1638, 3276, 6553} / 32768 by the filter type, hard, medium, soft: 518, 1036, 2073 half
//                   pixels
// What job 19's program P19 computes from them (D; docs/hle-gaps/4.3.md 4.3.119): at each pixel the SUM over the frames of
// min(pixel - the frame's own black, the site's clip level) in 14 bits, with no division by their number (P19:0x4a0..0xfc0),
// times the gain G = g + (1 - g) f(u), plus the target's black: u = d / GndWidth, g = GndGainMin / 2^31, and f 0 up to
// u = -3, (1 + u/3)^4 / 2 up to 0, 1 - (1 - u/3)^4 / 2 up to 3, then 1 (P19:0x2000..0x2380 the line, its reach and
// (1 - g) / 2; 0x2f40..0x36c0 the squares). The frames' exposure is the picture's over their number (X), so the sum has the
// picture's brightness on the clear side, and 2^-step of it is one frame's on the dark side. Where the line lies the gain
// is the square root of g, half the filter's stops, at every one of the five steps, whose k the firmware's table gives
//   A-GNDSUM-1 (I)  the result's last bit (rounded) and its limits (0 and 4095): the program holds it in 14 bits and cuts
//                   the last two off. Which side of the line has which of the two forms, and that the 12-bit pixels are
//                   brought to 14 bits (times 4), the program's runs confirm (X, docs/hle-gaps/4.6.md 4.6.41)
export const GND_COMP = 19, GND_BLEND = 18, GAIN_ONE = 2 ** 31, COEF_ONE = 16384;
const FRAMES_MAX = 32, REACH = 3;

const view = (w) => { const v = new DataView(w.buffer, w.byteOffset); return { u32: (o) => v.getUint32(o, true), u16: (o) => v.getUint16(o, true), s16: (o) => v.getInt16(o, true) }; };
// Job 19's window as its setter (0x431409) writes it (108 words from a copy on its stack): the count, the frames'
// addresses, the target, the pitch and width in pixels, the rows this channel makes (channel 0 the upper half, 1 the
// lower), each frame's four black levels in 14 bits, the clip levels, the filter and the target's black level.
// frames: null for a count past the window's 32 places
export function compWindow(window) {
  const { u32, u16, s16 } = view(window), count = u32(0);
  return { count, target: u32(132), pitch: u32(136), width: u32(140), rows: [u32(144), u32(148)], clip: [408, 410, 412, 414].map(u16),
    filter: { gain: u32(416), width: u16(420), a: s16(422), b: s16(424), c: s16(426) }, black: u16(428),
    frames: count <= FRAMES_MAX ? Array.from({ length: count }, (_, k) => ({ address: u32(4 + 4 * k), black: [0, 2, 4, 6].map((o) => u16(152 + 8 * k + o)) })) : null };
}
// Job 18's window (the setter 0x43136e): the composed frame after the weak and after the strong noise reduction, the
// target, the pitch, the width, the channel's rows and the line
export function blendWindow(window) {
  const { u32, u16, s16 } = view(window);
  return { weak: u32(0), strong: u32(4), target: u32(8), pitch: u32(12), width: u32(16), rows: [u32(20), u32(24)], filter: { width: u16(28), a: s16(30), b: s16(32), c: s16(34) } };
}
// the filter's gain G at the frame's pixel (x, y)
const share = (u) => (u <= -REACH ? 0 : u >= REACH ? 1 : u <= 0 ? (1 + u / REACH) ** 4 / 2 : 1 - (1 - u / REACH) ** 4 / 2);
export function filterGain({ gain, width, a, b, c }) {
  const least = gain / GAIN_ONE;
  return (x, y) => least + (1 - least) * share((2 * (a * x + b * y) / COEF_ONE + c) / width);
}
