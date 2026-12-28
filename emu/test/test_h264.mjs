// The coded intra picture of the lab's movie file (src/lab/h264enc.mjs, A-MOVPIC; docs/hle-gaps/4.8.md 4.8.59), without
// firmware: a frame of noise, ramps, hard edges and flat parts, at quantizers from the finest to the coarsest: what the
// encoder says a decoder makes of it, what the movie decoder's stand-in makes (src/dev/h264.mjs, S-VDEC) and what the
// independent reader makes (refs/mov.mjs) are the same bytes, and their SHA-256 is that of ffmpeg's decoding of the same
// stream (FFMPEG, recorded with --ffmpeg; ffmpeg n9.1: every sample of it was the same). The picture gets nearer to the
// frame, and larger, with each finer quantizer. The controls: a table with two codes changed over does not read the
// stream, nor a stream with a bit changed as the same picture; a picture cut short, one with the plane prediction and a
// level_prefix above 15 are refused by name
//   node emu/test/test_h264.mjs [--ffmpeg]           (--ffmpeg: asks the ffmpeg on the PATH again and prints the hashes)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readAvc, readMov } from '../refs/mov.mjs';
import { intraPicture, planesOf, withId, LEAST_QP } from '../src/lab/h264enc.mjs';
import { movFile, spsOf, PPS, skipPicture } from '../src/lab/movfile.mjs';
import { StreamError, readPicture, readSliceData } from '../src/dev/h264.mjs';
import { COEFF_TOKEN, RUN_BEFORE, TOTAL_ZEROS } from '../src/dev/cavlc.mjs';

const W = 192, H = 120, BITS = 16;
const FFMPEG = {
  12: '57f168aa082ba586ddc1debb955e8046f7cb3952fe4479bd5d2db3fbf2fb9390',
  17: '7edc070c6f5bee761732ac1799fc9f96a544dca14f59bba6b962b35179cfd3ab',
  22: '4e9180489a887c8fc8c937316f335c4c599737cd8c3370378c645e64a6bfd2c1',
  26: 'b9934d95dc7f4c584a3d9f3bfb027f5a19785d6cd397283941d96653140df3d3',
  31: 'd16df4882ed1c62b92b9b94389f692c6fbc088e94ef8aaa554cd5659697ed814',
  38: 'a4b1035662fc7476203f62b59019b0f8f10d634e769e5cb937e7bb6ec7a92023',
  45: '6474ccce5f604054f50a7b158c8cd0db9f505d0f573805f67321fc9ccc4fca05',
  51: '4f3c64030b0795c76cdb2b1e8f7c322a7267c266c29809cda86b1fb7a9fdea4e',
};
// 4 x 4 fields of 48 x 30 samples: noise of rising strength, ramps along x, y and both, edges, flat parts, black and white
export function mixedFrame(w = W, h = H) {
  let seed = 20261228;
  const noise = () => (seed = Math.imul(seed, 1103515245) + 12345 >>> 0) >>> 24;
  const KINDS = [(x, y, n) => n, (x) => 3 * x, (x, y) => 5 * y, (x, y) => x + 2 * y, (x, y, n) => 128 + (n >> 4), (x, y, n) => 100 + (n >> 6), (x) => (x >> 2 & 1 ? 255 : 0), (x, y) => ((x + y) >> 3 & 1 ? 220 : 40),
    () => 0, () => 255, () => 128, (x, y) => ((x * y) >> 3) & 255, (x, y, n) => (x > 24 ? n : 90), (x, y) => (y > 12 ? 250 : 5), (x, y) => 255 - 4 * x - y, (x, y, n) => (n > 250 ? 255 : 16)];
  return [w, h, Array.from({ length: h }, (_, y) => Uint8Array.from({ length: 2 * w }, (_v, i) => { const x = i >> 1, k = Math.floor(4 * y / h) * 4 + Math.floor(4 * x / w); return KINDS[i & 1 ? (k + 3 + (x & 1)) % 16 : k](x % 48, y % 30, noise()); }))];
}
const sha = (planes) => { const h = createHash('sha256'); for (const p of planes) h.update(p); return h.digest('hex'); };
const joined = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const START = Uint8Array.of(0, 0, 0, 1), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const stream = (...units) => joined(...units.flatMap((u) => [START, u]));
const decode = (unit, size = [W, H]) => { const b = stream(spsOf(size, 90000, 3600), PPS, unit), pic = readPicture(b, { sps: new Map(), pps: new Map() }); return readSliceData(b.subarray(pic.at), pic); };
// the shown part of the planes of whole macroblocks
const shown = ([y, c], w = W, h = H) => [y.subarray(0, w * h), c.subarray(0, w * h / 2)];
const QPS = [LEAST_QP, 17, 22, 26, 31, 38, 45, 51];

export function h264Units({ record = false } = {}) {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks += 1; if (!c) bad.push(what); };
  const frame = mixedFrame(), want = shown(planesOf(frame)), sizes = [], errors = [], small = { size: [8, 8], jpeg: Uint8Array.of(0xff, 0xd8, 0xff, 0xd9) };
  for (const qp of QPS) {
    const { unit, made } = intraPicture(frame, qp, BITS), got = decode(unit), hash = sha(shown(made));
    ok(got.idr && got.used === unit.length && same(got.planes[0], made[0]) && same(got.planes[1], made[1]), `quantizer ${qp}: the stand-in's planes, ${got.used} of ${unit.length} bytes read`);
    const next = decode(withId(unit, 2, BITS));
    ok(same(next.planes[0], made[0]) && next.used === unit.length && !same(unit, withId(unit, 2, BITS)) && same(unit, withId(unit, 1, BITS)), `quantizer ${qp}: the same picture with idr_pic_id 2`);
    if (record) {
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-err_detect', 'explode', '-f', 'h264', '-i', '-', '-f', 'rawvideo', '-pix_fmt', 'nv12', '-'], { input: stream(spsOf([W, H], 90000, 3600), PPS, unit, skipPicture(1, [W, H]).subarray(4), withId(unit, 2, BITS)), maxBuffer: 2 ** 28 });
      const n = W * H * 3 / 2, each = [0, 1, 2].map((k) => sha([raw.subarray(k * n, (k + 1) * n)]));
      console.log(`  ${qp}: '${each[0]}',`);
      ok(raw.length === 3 * n && each.every((h) => h === hash), `quantizer ${qp}: ffmpeg's three pictures ${each} for ${hash}`);
    } else ok(FFMPEG[qp] === hash, `quantizer ${qp}: ffmpeg's picture ${FFMPEG[qp]}, here ${hash}`);
    sizes.push(unit.length);
    errors.push(shown(made).reduce((s, p, k) => s + p.reduce((q, v, i) => q + (v - want[k][i]) ** 2, 0), 0));
  }
  ok(sizes.every((v, i) => !i || v < sizes[i - 1]) && errors.every((v, i) => !i || v > errors[i - 1]), `finer is larger and nearer: ${sizes}, ${errors}`);
  // the independent reader, on a file: at the file's own quantizer
  const f = movFile({ code: 25, frames: 20, frame, sound: null, tc: { seconds: 0, frame: 0, drop: false }, clock: [2026, 12, 28, 1, 2, 3], model: 'om-emu test', thumb: small, screen: small }), bytes = joined(...f.runs);
  const pic = readAvc(bytes, readMov(bytes).tracks[0]), made = intraPicture(frame, f.video.qp, BITS).made;
  let off = 0;
  for (const i of [0, 19]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = (y >> 1) * W + (x & ~1); if (pic.sample(x, y, i).join() !== [made[0][y * W + x], made[1][c], made[1][c + 1]].join()) off += 1; }
  ok(off === 0 && pic.pictures.map((p) => p.type[0]).join('') === 'isssssssssssisssssss', `the independent reader: ${off} samples differ, ${pic.pictures.map((p) => p.type)}`);
  // the controls
  const { unit, made: own } = intraPicture(frame, 22, BITS), why = (b, size) => { try { const g = decode(b, size); return same(g.planes[0], own[0]) && same(g.planes[1], own[1]) ? 'the same picture' : 'another picture'; } catch (e) { return e instanceof StreamError ? e.message : `${e.name}: ${e.message}`; } };
  const cut = why(unit.subarray(0, unit.length >> 1)), bit = unit.slice();
  bit[unit.length >> 1] ^= 0x10;
  ok(/runs past the \d+ bytes read/.test(cut), `the control, half a picture: ${cut}`);
  ok(why(bit) !== 'the same picture', `the control, a bit changed: ${why(bit)}`);
  for (const [name, table, i, j] of [['coeff_token', COEFF_TOKEN[1], 4, 9], ['total_zeros', TOTAL_ZEROS[4], 6, 7], ['run_before', RUN_BEFORE[5], 1, 2]]) {
    // (the encoder with two codes changed over, which the decoder's tables, made once, do not have)
    [table[i], table[j]] = [table[j], table[i]];
    const w = why(intraPicture(frame, 22, BITS).unit);
    [table[i], table[j]] = [table[j], table[i]];
    ok(w !== 'the same picture', `the control, two codes of ${name} changed over: ${w}`);
  }
  // one macroblock written by hand: the header at the quantizer 26, then its bits
  const byHand = (bits) => { const all = `01100101${'1'}0001000${'1'}${'0'.repeat(BITS)}010001010${bits}`; return Uint8Array.from({ length: Math.ceil(all.length / 8) }, (_, i) => parseInt(all.slice(8 * i, 8 * i + 8).padEnd(8, '0'), 2)); };
  const flat = decode(byHand(`00100${'1'}${'1'}${'1'}${'1'}`), [16, 16]), cases = [['the plane prediction', '001011', /plane prediction/], ['a level_prefix of 16', `00100${'1'}${'1'}0001010000000000000000001`, /level_prefix above 15/]].map(([what, bits, re]) => [what, why(byHand(bits), [16, 16]), re]);
  ok(flat.planes.every((p) => p.every((v) => v === 128)), `a macroblock by hand, no residual: ${[...new Set(flat.planes[0])]}`);
  for (const [what, w, re] of cases) ok(re.test(w), `the control, ${what}: ${w}`);
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = h264Units({ record: process.argv.includes('--ffmpeg') });
  console.log(`the coded intra picture: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((b) => console.log('  ', b));
  process.exit(r.bad.length ? 1 : 0);
}
