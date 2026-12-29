// The pipeline block's and the JPEG codec's model (src/dev/imgpipe.mjs S-IMGPIPE; docs/hle-gaps/4.8.md 4.8.13) on a bare
// machine, and the lab's baseline JPEG decoder (src/lab/jpeg.mjs decodeJpeg) against the independent one
// (refs/jpeg.mjs). The register writes are in the order the firmware's driver makes them for the play module's view
// decode: the clock words and the unit masks (0x5048d48a, 0x5048134d), the program's words, the codec's start
// (0x5050a2ba), the go (0x5048198b), the handler's acknowledge (0x5048bb88) and the end (0x504814ef). Checks:
//   the decoder: the lab's own stream (every block its mean) sample for sample, and streams with AC coefficients,
//   zero runs and all three samplings from a small encoder of the test's own, within 1 level (the two inverse DCTs
//   round apart); its refusals (a progressive frame, a restart interval, a stream cut anywhere, right after a 0xff too);
//   the register file and the bus errors around it: a word the driver does not read, a block word the decode does not
//   write, an address outside the units' pages, the codec's encode words, another access width; the commit word's low
//   byte reading 0;
//   a decode of 160 x 96 to 80 x 48 (the prefilter's row for a ratio of 2) and one to 160 x 96 (no prefilter): the
//   destination's bytes against the test's own computation from the independent decoder's samples (the prefilter's
//   taps, the map's steps and start as the words give them, linear interpolation: A-IMGPIPE-2's arithmetic written
//   apart), nothing written beside the rows, the end RUN_NS of lab time after the go (A-IMGPIPE-1), the resizer's and
//   the block's status, IRQ 288 while a status and its enable are set, write 1 to clear;
//   the refusals, each for its reason: a go without the codec's start, other unit masks (the reduction unit's second
//   instance), a program word not written since the last run, an unknown sampling mode, a crop, a rotation, the image
//   format 3330, a work buffer on the lab's DRAM, a stream that is not 4:2:2, a destination off the bus's memory, taps
//   that do not make 128, centres of half the source without the reduction unit, a start while a run is in progress;
//   the decode through the reduction unit (masks B 0x101001, INFO's detail view; docs/hle-gaps/4.1.md 4.1.45): 160 x
//   96 reduced by 2 and 2 and scaled to 36 x 20, against the test's averaged computation (A-IMGPIPE-8), apart from
//   the first sample's; its refusals (the codes' word not written, a code that is no row's, no code, each of the
//   unit's routing words, the source's centres, the second instance's word);
//   sizes that are no whole number of its blocks (168 x 96 by 8 and 2, 166 x 98 by 4 and 4; docs/hle-gaps/4.8.md
//   4.8.40, A-IMGPIPE-15), the centre of a size rounded up and a picture smaller than a block refused; the view decode's
//   picture in its work buffer (A-IMGPIPE-14) and that buffer's refusals;
//   the codes 3 and 3 (40 x 24 to 18 x 10) and 7 and 3 (20 x 24 to 10 x 10) against the averaged computation, and the
//   packing's fixed-taps branch's words (the taps 34, 29, 18 without the unit, 4.1.48): the prefiltered decode, apart
//   from the reduced computation;
//   the destination's x (+0xb588, INFO's 24; docs/hle-gaps/4.1.md 4.1.51): each row 24 pixels on and nothing else
//   written, apart from the rows at x 0; an odd x, one past the pitch, and the word not written refused;
//   in 3079 both planes' rows (4.8.62);
//   the limited stream (+0xae0c, a file given in parts; 4.1.51): the codec's stop at each limit (+0x12c bit 2 under
//   +0x154, no pixel written), the go on with more bytes and with the rest, the picture whole although memory past a
//   limit held other bytes at the stop, and a part's bytes were overwritten after it; a stream that fits its limit
//   runs at once; its refusals;
//   the 4:2:0 decode (docs/hle-gaps/4.8.md 4.8.43, A-IMGPIPE-20): the rows those of the picture with each chroma row
//   twice, apart from the chroma interpolated between its rows; a picture of 159 x 95 under words for 158 x 95
//   (A-IMGPIPE-21), apart from the map of an even size; their refusals (the words that go with the mode, a stream of
//   another sampling than the mode's, 4:4:4 among them, a size two columns off);
//   the decode without the prefilter (mask A 0x80201, E146's EVF view): 160 x 96 to 150 x 90 unfiltered, apart from
//   the prefiltered computation, and its refusals (a map word not written, another mask C);
//   the direct and the memory program (the menu's background), the full-size decode into MM's bank 0x22 (1:1, the
//   work buffer in bank 0x5a left as it was) and the memory program with the prefilter (OK in playback, camapp 3),
//   also from a part of its source at a destination's x (the index view's page, docs/hle-gaps/4.8.md 4.8.37; with the
//   prefilter, the enlarged view's, 4.8.40), from the image format 3079's two planes (a movie's picture, A-IMGPIPE-25,
//   4.8.57), and
//   also into the image format 3079's two planes (E146's and E147's face detection, docs/hle-gaps/4.3.md 4.3.42: the
//   luma a byte a pixel, the chroma plane's rows the even rows' Cb Cr pairs, nothing beside either) and its refusals
//   (the chroma plane's address not written, the planes overlapping), into the image format 3076's one plane (E143's
//   picture for its face search, docs/hle-gaps/4.8.md 4.8.45: the luma, nothing beside it) and its refusals; Shadow
//   Adj's block means into the image format 4101 and their scale to 40 x 30 (docs/hle-gaps/4.8.md 4.8.55, A-IMGPIPE-23,
//   A-IMGPIPE-24) against the test's own means, and their refusals; its last request (S-SATMAP) copied unchanged after
//   the unit's run (test_imgsat.mjs satDriver), said so, and refused for any word off what was read; and with its output turned (docs/hle-gaps/4.8.md
//   4.8.41: +0x8c4 1 to 3, scaled and without the map, against the test's own turns, and the refusals); S-PIPETEX's texture program (E147's Grainy Film
//   texture build, docs/hle-gaps/4.3.md 4.3.49): a run with no pixel written and the memory program's end, and its
//   refusals (the stages' page under another mask A, the memory program's input code, another destination size, a
//   source off the bus's memory, a word not written), i-Enhance's picture of the raw thumbnail (no pixel written) and
//   Vintage II's texture, a 3076 plane copied in columns, with their refusals; the colour program (playback's Black & White, Sepia and
//   Saturation, docs/hle-gaps/4.8.md 4.8.42): five pictures against the test's own arithmetic (A-IMGPIPE-18,
//   A-IMGPIPE-19) and its refusals; the memory program through the reduction unit and the encode
//   program (an edit's save in playback, docs/hle-gaps/4.3.md 4.3.62): the measure (its length, IRQ 302, no byte
//   written), the encode (the same length, the block's end after the codec's, the independent decoder's samples near
//   the source's and not a row off it), a quantization table of 0, and the refusals.
//   a development outside still mode (High Res Shot's merge, docs/hle-gaps/4.3.md 4.3.85): its pages' words are storage
//   from its mask A on, the go is refused with its masks, addresses and sizes, and with that the pages are closed again;
//   the control: the same words under the memory program's mask A are bus errors.
// The firmware's own driver on the model runs in test_camapp.mjs (playDecodeSession, control camapp 3).
//   node emu/test/test_imgpipe.mjs
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { RUN_NS, P, J, TURN } from '../src/dev/imgpipe.mjs';
import { RUN_NS as SAT_NS } from '../src/dev/imgsat.mjs';
import { satDriver } from './test_imgsat.mjs';
import { jpegOfFrame, decodeJpeg, JpegStream } from '../src/lab/jpeg.mjs';
import { decodeJpeg as refDecode } from '../refs/jpeg.mjs';
import { jpegSegments } from '../refs/exif.mjs';
import { ValueError } from '../refs/errors.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

// ---- a baseline encoder of the test's own (T.81): 8-bit YCbCr planes at full resolution in, one interleaved scan of
// sampling [h, v] for Y (1 x 1 for the chroma), one quantization table q for all, Huffman tables of one code length
// (every DC category a 4-bit code, every AC symbol an 8-bit code: legal, since neither uses its all-ones code).
// planes of Y alone: a grey file whose one component has the factors [h, v]. separate: a scan for each component. A
// scan of one component is one block after another over the component's own size (T.81 A.2.2)
const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42,
  49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const AC_SYMBOLS = (() => { const v = [0x00, 0xf0]; for (let r = 0; r < 16; r++) for (let s = 1; s <= 10; s++) v.push(r << 4 | s); return v; })();
export function encodeJpeg(w, h, planes, [hs, vs], q, { separate = false } = {}) {
  let out = [];
  let acc = 0, n = 0;
  const put = (code, len) => { for (let i = len - 1; i >= 0; i--) { acc = acc << 1 | ((code >> i) & 1); if (++n === 8) { out.push(acc); if (acc === 0xff) out.push(0); acc = 0; n = 0; } } };
  const bits = (v) => { const m = Math.abs(v), s = m ? 32 - Math.clz32(m) : 0; return [s, v < 0 ? v + (1 << s) - 1 : v]; };
  const fdct = (blk) => {
    const F = new Array(64);
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) {
      let s = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s += blk[8 * y + x] * Math.cos(((2 * x + 1) * u * Math.PI) / 16) * Math.cos(((2 * y + 1) * v * Math.PI) / 16);
      F[8 * v + u] = Math.round((s * (u ? 1 : Math.SQRT1_2) * (v ? 1 : Math.SQRT1_2)) / 4 / q);
    }
    return F;
  };
  // the component's plane at its own resolution: the mean of each hs x vs cell for the chroma
  const sub = (p, fx, fy) => {
    const cw = Math.ceil(w / fx), ch = Math.ceil(h / fy), o = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      let s = 0, k = 0;
      for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) { const xx = Math.min(w - 1, x * fx + i), yy = Math.min(h - 1, y * fy + j); s += p[yy * w + xx]; k++; }
      o[y * cw + x] = Math.round(s / k);
    }
    return [o, cw, ch];
  };
  const comps = planes.map((p, i) => (i ? [...sub(p, hs, vs), 1, 1] : [...sub(p, 1, 1), hs, vs]));
  const pred = [0, 0, 0];
  const scan = (ids) => {
    const one = ids.length === 1, [, w0, h0] = comps[ids[0]];
    const rows = one ? Math.ceil(h0 / 8) : Math.ceil(h / (8 * vs)), cols = one ? Math.ceil(w0 / 8) : Math.ceil(w / (8 * hs));
    out = [];
    for (let my = 0; my < rows; my++) for (let mx = 0; mx < cols; mx++) for (const ci of ids) {
      const [p, cw, ch, fh, fv] = comps[ci], ch_ = one ? 1 : fh, cv = one ? 1 : fv;
      for (let by = 0; by < cv; by++) for (let bx = 0; bx < ch_; bx++) {
        const blk = new Array(64);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) blk[8 * y + x] = p[Math.min(ch - 1, (my * cv + by) * 8 + y) * cw + Math.min(cw - 1, (mx * ch_ + bx) * 8 + x)] - 128;
        const F = fdct(blk), [s, v] = bits(F[0] - pred[ci]);
        pred[ci] = F[0];
        put(s, 4); put(v, s);
        let run = 0;
        for (let k = 1; k < 64; k++) {
          const c = Math.max(-1023, Math.min(1023, F[ZZ[k]]));
          if (!c) { run++; continue; }
          for (; run > 15; run -= 16) put(AC_SYMBOLS.indexOf(0xf0), 8);
          const [cs, cv2] = bits(c);
          put(AC_SYMBOLS.indexOf(run << 4 | cs), 8); put(cv2, cs);
          run = 0;
        }
        if (run) put(0, 8);                      // EOB, the first symbol
      }
    }
    while (n) put(1, 1);
    return [...seg(0xda, [ids.length, ...ids.flatMap((i) => [i + 1, 0x00]), 0, 63, 0]), ...out];
  };
  const seg = (m, b) => [0xff, m, (b.length + 2) >> 8, (b.length + 2) & 255, ...b];
  const dc = [0x00, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...Array.from({ length: 12 }, (_, i) => i)];
  const ac = [0x10, 0, 0, 0, 0, 0, 0, 0, AC_SYMBOLS.length, 0, 0, 0, 0, 0, 0, 0, 0, ...AC_SYMBOLS];
  return Uint8Array.from([0xff, 0xd8, ...seg(0xdb, [0, ...new Array(64).fill(q)]),
    ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, comps.length, ...comps.flatMap(([, , , fh, fv], i) => [i + 1, fh << 4 | fv, 0])]), ...seg(0xc4, dc), ...seg(0xc4, ac),
    ...(separate ? comps.flatMap((_, i) => scan([i])) : scan(comps.map((_, i) => i))), 0xff, 0xd9]);
}
// a picture with edges, ramps and texture: Y, Cb, Cr planes of w x h
export function picture(w, h) {
  const p = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    p[0][y * w + x] = ((x * 5 + y * 3) & 255) ^ ((x >> 3 ^ y >> 2) & 1 ? 0x55 : 0) ^ ((x * 7919 + y * 104729) >> 4 & 15);
    p[1][y * w + x] = (128 + 100 * Math.sin(x / 9) * Math.cos(y / 7)) | 0;
    p[2][y * w + x] = (x * 255 / w) | 0;
  }
  return p;
}
// the lab's live-view rows (Y Cb / Y Cr) of a picture's planes
const rowsOf = (w, h, [py, pb, pr]) => Array.from({ length: h }, (_, y) => { const r = new Uint8Array(2 * w); for (let x = 0; x < w; x++) { r[2 * x] = py[y * w + x]; r[2 * x + 1] = (x & 1 ? pr : pb)[y * w + (x & ~1)]; } return r; });

export function jpegUnits() {
  const t = tester(), { ok } = t;
  const [w, h] = [150, 70], pic = picture(w, h);
  // the lab's own stream: block means only, with its own tables: sample for sample
  const lab = jpegOfFrame([w, h, rowsOf(w, h, pic)]), a = decodeJpeg(lab), b = refDecode(lab);
  const same = (x, y) => x.components.length === y.components.length && x.components.every((c, i) => c.width === y.components[i].width && c.height === y.components[i].height
    && c.h === y.components[i].h && c.v === y.components[i].v && c.samples.every((s, k) => s === y.components[i].samples[k]));
  ok(a.width === w && a.height === h && a.bytes === lab.length && same(a, b), `the lab's stream (${lab.length} bytes): ${a.width} x ${a.height}, ${a.bytes} bytes read, the independent decoder's samples`);
  // AC coefficients, zero runs, the three samplings
  for (const [hs, vs, q] of [[2, 1, 3], [1, 1, 5], [2, 2, 2], [2, 1, 24]]) {
    const s = encodeJpeg(w, h, pic, [hs, vs], q), x = decodeJpeg(s), y = refDecode(s);
    let worst = 0, off = 0, total = 0, err = 0;
    x.components.forEach((c, i) => c.samples.forEach((v, k) => { const d = Math.abs(v - y.components[i].samples[k]); worst = Math.max(worst, d); if (d) off++; total++; }));
    for (let k = 0; k < w * h; k++) err += Math.abs(x.components[0].samples[k] - pic[0][k]);
    ok(x.bytes === s.length && x.components[0].h === hs && x.components[0].v === vs && worst <= 1 && off * 1000 < total && err / (w * h) < 2 * q,
      `sampling ${hs}x${vs}, quantizer ${q} (${s.length} bytes): ${off} of ${total} samples differ from the independent decoder's, at most ${worst}; mean luma error against the picture ${(err / (w * h)).toFixed(2)}`);
  }
  // refusals
  const s = encodeJpeg(w, h, pic, [2, 1], 3), refused = (bytes, re) => { try { decodeJpeg(bytes); return false; } catch (e) { return e instanceof RangeError && re.test(e.message); } };
  const prog = Uint8Array.from(s); prog[prog.indexOf(0xc0, 2)] = 0xc2;
  const dri = Uint8Array.from([...s.subarray(0, 2), 0xff, 0xdd, 0, 4, 0, 8, ...s.subarray(2)]);
  ok(refused(prog, /SOF2/) && refused(dri, /restart interval/) && refused(s.subarray(0, s.length - 9), /the data ends before/) && refused(s.subarray(1), /no SOI/),
    'a progressive frame, a restart interval, a cut stream and a missing SOI are refused');
  // a damaged size, 65520 x 65520 for 150 x 70: refused before its samples, some 8 GB, are asked for
  const huge = Uint8Array.from(s), size = jpegSegments(s).find((x) => x.marker === 0xc0).at + 5, before = process.memoryUsage().arrayBuffers;
  huge.set([0xff, 0xf0, 0xff, 0xf0], size);
  ok(refused(huge, /the data ends before the last block/) && process.memoryUsage().arrayBuffers - before < 1 << 24, `a size the data cannot hold is refused without the memory for it: ${(process.memoryUsage().arrayBuffers - before) >> 20} MB more`);
  // the stream in pieces: null at each piece but the last, then the picture of the whole, whatever the pieces are.
  // Each block is read once, but the one a piece cuts: symbols counts the Huffman symbols of the AC tables
  const whole = decodeJpeg(s), symbols = (size) => {
    const d = new JpegStream(), early = [];
    let x = null, count = 0;
    for (let o = 0; o < s.length; o += size) {
      if (x !== null) early.push(o);
      const had = d.scan !== null;
      x = d.push(s.slice(o, o + size));
      if (!had && d.scan) for (const c of d.frame.components) c.ac = { ...c.ac, vals: new Proxy(c.ac.vals, { get: (v, k) => { count++; return v[k]; } }) };
    }
    return { d, x, early, count };
  };
  const all = symbols(700).count;
  for (const size of [1, 7, 700, 1024, s.length - 1, s.length]) {
    const { d, x, early, count } = symbols(size), pieces = Math.ceil(s.length / size);
    ok(!early.length && x !== null && x.bytes === s.length && same(x, whole) && (size > 1024 || (count > 1000 && count < all + 64 * pieces)),
      `the stream in ${pieces} pieces of ${size} bytes: ${x === null ? d.short : 'the whole stream\'s picture'}, ${count} AC symbols read${early.length ? `, before its end at ${early[0]}` : ''}`);
  }
  const cut = new JpegStream();
  ok(cut.push(s.slice(0, 700)) === null && cut.push(s.slice(700, s.length - 1)) === null && /the data ends before EOI/.test(cut.short), `the stream without its last byte: ${cut.short}`);
  // what the independent decoder answers: its samples, or its own ValueError (what the Card panel shows as the file's
  // error, web/cardfiles.mjs); anything else is a bug in it
  const ref = (bytes) => { try { return refDecode(bytes); } catch (e) { if (e instanceof ValueError) return e.message; throw e; } };
  const says = (bytes, re) => { const r = ref(bytes); return typeof r === 'string' && re.test(r); };
  const at = (m, b = s) => jpegSegments(b).find((x) => x.marker === m).at, change = (o, v, b = s) => { const c = Uint8Array.from(b); c[o] = v; return c; };
  const without = (m) => { let c = s; for (const x of jpegSegments(s).filter((y) => y.marker === m).reverse()) c = Uint8Array.from([...c.subarray(0, x.at), ...c.subarray(x.at + 2 + x.length)]); return c; };
  // one scan for each component: the samples of the interleaved stream; the lab's decoder, like the camera's codec as
  // far as it is known, has the one scan alone
  for (const k of [[1, 1], [2, 2]]) {
    const whole = encodeJpeg(w, h, pic, k, 5), parts = encodeJpeg(w, h, pic, k, 5, { separate: true }), x = ref(parts);
    ok(x.components && same(x, ref(whole)) && refused(parts, /a scan of 1 of the frame's 3 components/), `sampling ${k.join('x')} in three scans: the independent decoder gives the one scan's samples (${x.components ? 'decoded' : x}), the lab's refuses it`);
    // (the control: the first two scans alone)
    const last = parts.lastIndexOf(0xda) - 1, two = Uint8Array.from([...parts.subarray(0, last), 0xff, 0xd9]);
    ok(says(two, /EOI before the scan of component 3/), `${k.join('x')} without its third scan is refused: ${ref(two)}`);
  }
  // a grey file is one block after another whatever its one component's factors are: a size of part MCUs and one of
  // whole ones (of 2 x 2 blocks)
  for (const [gw, gh] of [[75, 35], [64, 32]]) {
    const p = picture(gw, gh)[0], plain = ref(encodeJpeg(gw, gh, [p], [1, 1], 3)).components[0].samples;
    for (const k of [[2, 2], [2, 1], [1, 2], [4, 3]]) {
      const g = encodeJpeg(gw, gh, [p], k, 3), y = ref(g), x = decodeJpeg(g);
      ok(y.components?.[0].samples.every((v, i) => v === plain[i]) && x.components[0].samples.every((v, i) => Math.abs(v - plain[i]) <= 1),
        `a grey file of ${gw} x ${gh} with the factors ${k.join('x')} is the 1x1 file's picture in both decoders (${y.components ? 'decoded' : y})`);
    }
  }
  // sampling factors of 0 (T.81 B.2.2: 1 to 4) are refused by both, not decoded without end
  const sof = at(0xc0);
  for (const [name, c] of [['all 0', change(sof + 11, 0, change(sof + 14, 0, change(sof + 17, 0)))], ['0x1', change(sof + 11, 0x01)], ['2x5', change(sof + 11, 0x25)],
    ['0 in a grey file', (() => { const g = encodeJpeg(w, h, [pic[0]], [1, 1], 3); return change(at(0xc0, g) + 11, 0, g); })()]]) {
    ok(refused(c, /sampling factors/) && says(c, /sampling factors/), `sampling factors ${name} are refused: ${ref(c)}`);
  }
  // fill bytes before a marker (B.1.1.2) are passed over
  for (const o of [2, at(0xda), s.length - 2]) {
    const f = Uint8Array.from([...s.subarray(0, o), 0xff, 0xff, ...s.subarray(o)]), x = ref(f);
    ok(x.components && same(x, ref(s)) && same(decodeJpeg(f), decodeJpeg(s)), `two fill bytes before the marker at ${o}: ${x.components ? 'decoded' : x}`);
  }
  // what the headers do not give is named; a file that is cut, or holds more than its scan, is refused
  const sos = at(0xda);
  for (const [name, c, re] of [['no DHT', without(0xc4), /names a table the headers do not give \(DC 0\)/], ['no DQT', without(0xdb), /do not give \(quantization 0\)/], ['another quantization table', change(sof + 12, 7), /quantization 7/],
    ['another AC table', change(sos + 6, 0x03), /AC 3/], ['a component the frame has not', change(sos + 5, 9), /component 9 is not in the frame/], ['Ah 1', change(sos + 13, 0x10), /sequential/], ['a height of 0', change(sof + 6, 0, change(sof + 5, 0)), /150 x 0/],
    ['a byte before EOI', Uint8Array.from([...s.subarray(0, s.length - 2), 0x12, 0xff, 0xd9]), /no marker/], ['the largest size', [5, 6, 7, 8].reduce((c, o) => change(sof + o, 0xff, c), s), /ends early/]]) ok(says(c, re), `the independent decoder on a file with ${name}: ${typeof ref(c) === 'string' ? ref(c) : 'decoded'}`);
  const tiny = encodeJpeg(16, 16, picture(16, 16), [2, 1], 9), bugs = [], kept = [];
  for (let n = 0; n < tiny.length; n++) if (typeof ref(tiny.subarray(0, n)) !== 'string') kept.push(n);
  ok(!kept.length && ref(tiny).components, `the independent decoder refuses the file cut anywhere: ${kept.slice(0, 8).join(' ') || 'every cut'}`);
  // any one byte of the headers changed: a picture or a refusal of the decoder's own
  for (let o = 0; o < at(0xda, tiny) + 14; o++) for (const v of [0, 0xff, tiny[o] ^ 1, tiny[o] ^ 0x80]) { try { ref(change(o, v, tiny)); } catch (e) { bugs.push(`${o}=${v}: ${e}`); } }
  ok(!bugs.length, `a changed header byte gives a picture or a ValueError: ${bugs.length} others, ${bugs.slice(0, 3).join('; ')}`);
  // a stream cut anywhere ends before its end, also right after an entropy-coded 0xff, whose stuffed 0 is cut off (the
  // limited stream takes that message alone as its stop); the control: a marker there is refused as one
  let after = 0;
  const cuts = [];
  for (let n = s.length - 1; n > 700; n--) { if (s[n - 1] === 0xff) after++; if (!refused(s.subarray(0, n), /the data ends before/)) cuts.push(n); }
  const ff = s.indexOf(0xff, 700), mark = Uint8Array.from(s); mark[ff + 1] = 0xd0;
  ok(after > 0 && !cuts.length && s[ff + 1] === 0 && refused(mark, /marker 0xd0 inside the entropy data/), `a cut stream (${s.length} bytes) ends before its end at every cut, ${after} of them after a 0xff: ${cuts.slice(0, 8).join(' ') || 'none otherwise'}`);
  return { checks: t.checks, bad: t.bad };
}

// H-TESTFRAME: the session's pictures at the live view frame's 1620 x 1080 instead of H-PICSIZE's size, for the sessions
// whose pinned views, taps and steps are those of a 3:2 picture filling the 900 x 600 panel (the lab's picture until
// 2026-12-23, docs/hle-gaps/4.3.md 4.3.69); the default size's views are test_livepic.mjs pictureEditSession's
export const framesAt1620 = (s) => { const frame = s.picture_frame; s.picture_frame = (view) => frame.call(s, view, [1620, 1080]); };

// ---- A-IMGPIPE-2's arithmetic, written apart from the model: the prefilter's taps and the linear interpolation
const TAPS = { 2048: [64, 34, -2], 1024: null };   // the library's rows for a ratio of 2 (thresholds 1909 < 2048 <= 2068) and of 1
// codes [x, y]: the reduction unit's (A-IMGPIPE-8, docs/hle-gaps/4.1.md 4.1.45) ahead of the prefilter, each plane's
// blocks of code + 1 samples per axis averaged and rounded to nearest (pick: the block's first sample instead, the
// control's decimation). Of a size that is no whole number of blocks the whole luma blocks, and the chroma for their
// width halved and rounded up, the last block's mean over the samples it has (A-IMGPIPE-15, 4.8.md 4.8.40).
// part {w, h, cx, cy}: the view shows w x h pixels around (cx, cy) of the picture, which the prefilter runs over whole
// taps: one axis's row for both, or [x's, y's]. odd [x, y]: 1 for an axis whose map is centred on the even size (A-IMGPIPE-21, docs/hle-gaps/4.8.md 4.8.43)
export function expectedView(pic, dw, dh, taps, codes = null, pick = false, part = null, odd = [0, 0]) {
  const lumaW = codes ? Math.floor(pic.components[0].width / (codes[0] + 1)) : 0;
  const reduce = (c, k) => {
    if (!codes) return c;
    const fx = codes[0] + 1, fy = codes[1] + 1, cw = k ? Math.ceil(lumaW / 2) : lumaW, chh = Math.floor(c.height / fy), o = new Uint8Array(cw * chh);
    for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
      let sum = 0, n = 0;
      for (let j = 0; j < fy; j++) for (let i = 0; i < fx && x * fx + i < c.width; i++) { sum += c.samples[(y * fy + j) * c.width + x * fx + i]; n++; }
      o[y * cw + x] = pick ? c.samples[y * fy * c.width + x * fx] : Math.round(sum / n);
    }
    return { samples: o, width: cw, height: chh };
  };
  const [cy, cb, cr] = pic.components.map(reduce), w = cy.width, h = cy.height;
  const filt = (c) => {
    if (!taps) return c.samples;
    const pass = (src, horizontal) => {
      const [c0, c1, c2] = Array.isArray(taps[1]) ? taps[horizontal ? 0 : 1] ?? [] : taps;
      if (c0 === undefined) return src;
      const o = new Uint8Array(src.length);
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const g = (k) => (horizontal ? src[y * c.width + Math.max(0, Math.min(c.width - 1, x + k))] : src[Math.max(0, Math.min(c.height - 1, y + k)) * c.width + x]);
        o[y * c.width + x] = Math.max(0, Math.min(255, Math.floor((c2 * (g(-2) + g(2)) + c1 * (g(-1) + g(1)) + c0 * g(0) + 64) / 128)));
      }
      return o;
    };
    return pass(pass(c.samples, true), false);
  };
  const Y = filt(cy), B = filt(cb), R = filt(cr);
  const { w: vw, h: vh, cx, cy: vcy } = part ?? { w, h, cx: w / 2, cy: h / 2 };
  const ax = Math.floor(((vw - 1) * 100 * 4096) / ((dw - 1) * 100)), ay = Math.floor(((vh - 1) * 100 * 4096) / ((dh - 1) * 100));
  const x0 = (2 * cx - 1 - odd[0]) * 2048 + Math.trunc((ax * -(dw - 1)) / 2), y0 = (2 * vcy - 1 - odd[1]) * 2048 + Math.trunc((ay * -(dh - 1)) / 2);
  const tap = (s, sw, sh, X, Yq) => {
    const xi = Math.floor(X / 4096), fx = X - xi * 4096, yi = Math.floor(Yq / 4096), fy = Yq - yi * 4096, x1 = Math.min(sw - 1, xi + 1), y1 = Math.min(sh - 1, yi + 1);
    const top = s[yi * sw + xi] * (4096 - fx) + s[yi * sw + x1] * fx, bot = s[y1 * sw + xi] * (4096 - fx) + s[y1 * sw + x1] * fx;
    return Math.floor((top * (4096 - fy) + bot * fy + 2 ** 23) / 2 ** 24);
  };
  const out = new Uint8Array(2 * dw * dh);
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const X = Math.max(0, x0 + x * ax), Yq = Math.max(0, y0 + y * ay), o = 2 * (y * dw + x);
    out[o] = tap(Y, w, h, X, Yq);
    if (!(x & 1)) { const Xc = Math.min(Math.floor(X / 2), (cb.width - 1) * 4096); out[o + 1] = tap(B, cb.width, cb.height, Xc, Yq); out[o + 3] = tap(R, cr.width, cr.height, Xc, Yq); }
  }
  return { out, ax, ay, x0, y0 };
}

// A-IMGPIPE-20 written apart from the model: a decoded 4:2:0 picture as the 4:2:2 one the resizer gets, each chroma row
// twice (mix: the rows between two of the stream's their mean instead, the control's)
export function rows420(pic, mix = false) {
  const h = pic.height, wide = (c) => ({ ...c, height: h, v: 1, samples: Uint8Array.from({ length: c.width * h }, (_, i) => {
    const y = Math.floor(i / c.width), x = i % c.width, at = (k) => c.samples[Math.min(c.height - 1, k) * c.width + x], k = Math.floor(y / 2);
    return mix && y % 2 ? Math.round((at(k) + at(k + 1)) / 2) : at(k);
  }) });
  return { ...pic, components: pic.components.map((c, i) => (i ? wide(c) : c)) };
}

export function imgpipeUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { imgpipe: u, intc, clock, bus } = m.devices, irq = BOARD.imgpipe.irq;
  let said = '';
  m.stderr = (s) => { said = s; };
  const rd = (o, w = 4) => u.read(o, w, false), wr = (o, v, w = 4) => u.write(o, v >>> 0, w, false);
  const jrd = (o, w = 4) => u.jread(o, w, false), jwr = (o, v, w = 4) => u.jwrite(o, v >>> 0, w, false);
  const mem = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return b; };
  ok(u !== undefined && u.cfg.base === 0x9C200000 && u.cfg.codec === 0x99900000 && irq === 288 && !u.touched, 'the machine builds the block and the codec on the E143 board with IRQ 288, untouched');
  // the register file's edges
  ok([0x038, 0x10c, 0x2f4, 0x400, 0xb470, 0x20000].every((o) => throwsAs(() => rd(o), BUS)) && [0x028, 0x114, 0x1b4, 0x2ec, 0x300, 0x1000, 0x2900, 0xb800, 0x1fffc].every((o) => throwsAs(() => wr(o, 0), BUS))
    && throwsAs(() => wr(0x2d8, 1, 2), BUS) && throwsAs(() => rd(0x228, 1), BUS),
    'a word the driver does not read, a block word the decode does not write (the handler\'s +0x1b4 among them), an address outside the decode\'s units and another width are bus errors');
  ok([0x1014, 0x1058, 0x1200, 0x1c00].every((o) => throwsAs(() => jwr(o, 0), BUS)) && throwsAs(() => jwr(J.encode, 1), BUS) && throwsAs(() => jrd(J.mode2), BUS) && throwsAs(() => jwr(J.mode, 0x8008), BUS),
    'the codec\'s encode words and modes are bus errors');
  // a development outside still mode (4.3.85): the values are High Res Shot's first job's
  {
    const pages = [[0x3440, 3], [0x3400, 1], [0x1000, 1]], closed = () => pages.every(([o, v]) => throwsAs(() => wr(o, v), BUS));
    wr(0x004, 0x80201);
    const control = closed() && u.development() === null;
    wr(0x004, 0x803d1); wr(0x014, 0x1101001); wr(0x01c, 0);
    for (const [o, v] of [...pages, [P.src, 0x800000], [P.src_size, 0xf481458], [P.dst, 0xab0bd80], [P.dst_size, 0x3cc0510], [P.format, 0x1000001]]) wr(o, v);
    const kept = pages.every(([o, v]) => u.r(o) === v), runs = u.runs;
    said = '';
    const go = throwsAs(() => wr(0x0f4, 0), BUS), WANT = /a development on the pipeline block \(masks A 0x000803d1, B 0x01101001, C 0x00000000; from 0x08000000, 5208 x 3912, to 0xab0bd800, 1296 x 972, format word 0x01000001\): not modelled/;
    ok(control && kept, `a development's pages are storage under its own mask A alone: control ${control}, kept ${kept}`);
    ok(go && WANT.test(said) && u.runs === runs && u.development() === null && closed(), `its go is refused by name, nothing ran and the pages are closed again: ${said}`);
    // S-HANDLUMA (4.3.104): the same job let through by the lab, whole; over: words written in place of the job's
    const job = (over = {}) => {
      const pitch = (n) => n / 128 << 3, words = { 0x004: 0x803d1, 0x014: 0x1101001, 0x01c: 0, [P.src]: 0x800000, [P.src_size]: 0xf481458, [P.dst]: 0xab0bd80, [P.dst_size]: 0x3cc0510, [P.format]: 0x1000001,
        0x46c: pitch(8576), [P.pitch]: pitch(1408), 0x034: 0x1100001, 0x03c: 0, 0x0cc: 0, 0x024: 0x80000, 0x220: 1, 0x13c: 0x100000, 0x0e8: 0x100000, ...over };
      for (const [o, v] of Object.entries(words).sort(([a], [b]) => (+b === 4) - (+a === 4))) if (v !== null) wr(+o, v);
      const L = u.lumaJob();
      u.luma_go = true; said = '';
      const refused = throwsAs(() => wr(0x0f4, 0), BUS);
      return { L, refused, said };
    };
    for (const [what, over, why] of [['another size', { [P.dst_size]: 0x3cc0511 }, /not the read job's/], ['another pitch', { 0x46c: 8704 / 128 << 3 }, /rows of/], ['another go', { 0x024: 0 }, /its go .*0x24/]]) {
      const j = job(over);
      ok(j.refused && why.test(j.said) && u.runs === runs && !u.luma_go, `let through with ${what}: refused: ${j.said}`);
    }
    const mark = mem(0xab0bd800, 64), j = job();
    ok(!j.refused && j.L.src === 0x08000000 && j.L.dst === 0xab0bd800 && u.runs === runs + 1 && u.hand_luma_runs === 1 && u.luma_runs === 0 && u.busy() && !u.luma_go && intc.line[irq] === 0, `let through it runs: ${JSON.stringify(j)}, ${j.said}`);
    clock.advance(clock.t + 10 * RUN_NS, false);
    ok(!u.busy() && intc.line[irq] === 1 && mem(0xab0bd800, 64).join() === mark.join(), 'it ends with the block\'s interrupt and writes no pixel');
    wr(0x120, 0x100000);
    ok(intc.line[irq] === 0, 'and its interrupt drops with the end bit written back');
  }
  wr(0x2f8, 0x2611);
  ok(rd(0x2f8) === 0x2600, `the commit word's low byte reads 0 at once: 0x${rd(0x2f8).toString(16)}`);
  // one request as the driver writes it. q: {stream, w, h, dw, dh, dst, pitch (pixels), work, taps}; over: words
  // written in place of the request's
  const SRC = 0xA0100000, DST = 0x98D4D800, WORK = 0xCFBD5400;
  // q.codes [x, y]: the reduction unit's codes (masks B 0x101001, its words at +0xf00, +0xce8, +0xcd8, +0xd00, +0xd04
  // and the resizer's +0xb4dc as INFO's detail view writes them, X), the map's centres and steps the reduced picture's
  // the codec's output words as the packing writes them with C bit 8 (0x504773be..ee, X: 1620 pixels at a pitch of 1664)
  const outWords = (w) => ({ 0xb000: 0, 0xb008: Math.ceil(w / 16), 0xb010: Math.ceil(w / 64) * 8, 0xb014: 0, 0xb018: ((Math.ceil(w / 16) + 1) >> 1) << 5, 0xb020: 0x100 });
  const request = (q, over = {}, { codec = true, masks = q.codes ? [0x80301, 0x101001, 0x107] : [0x80301, 0x100001, 0x107], skip = [] } = {}) => {
    const e = expectedView(q.pic, q.dw, q.dh, q.taps, q.codes ?? null, false, null, q.odd), [rw, rh] = q.codes ? [Math.floor(q.w / (q.codes[0] + 1)), Math.floor(q.h / (q.codes[1] + 1))] : [q.w, q.h];
    const pre = q.codes ? { 0xf00: q.codes[0] | q.codes[1] << 8, 0xce8: 1, 0xcd8: 0xd1a00, 0xd00: 1, 0xd04: 0, 0xb4dc: 0x1a01 } : {};
    // the clock words and the unit masks, the mode words' read and write back
    wr(0x2d8, 0x400181); wr(0x2e8, 0x400000); wr(0x2e0, 0x107); wr(0x2f4, 0x200002a); wr(0x2f8, 0x2611); rd(0x2f8);
    wr(0x004, masks[0]); wr(0x014, masks[1]); wr(0x01c, masks[2]); wr(0x2b4, rd(0x2b4) & ~masks[1]); wr(0x228, (rd(0x228) & ~3) | 1);
    // q.v 2: the 4:2:0 file's words (X, 4.8.43); q.odd: the centres the even size's
    const v = q.v ?? 1, cols = Math.ceil(q.w / 16), rows = Math.ceil(q.h / (8 * v)), [ox, oy] = q.odd ?? [0, 0];
    const side = v === 2 ? { 0x3a10: 1, 0x3a14: rows, 0xb018: ((cols + 1) >> 1) << 6 } : {};
    const tapw = q.taps ? [(q.taps[1] << 16 | q.taps[0]) >>> 0, q.taps[2] & 0xffff] : [0, 0], pfm = q.taps ? 0x503 : 0x100;
    const words = { [P.stream_mode]: 2, [P.stream]: q.stream, [P.limit0]: 0xffffffff, [P.limit1]: 0xffffffff, [P.mode]: v === 2 ? 0 : 1, [P.codec]: v === 2 ? 0x20000 : 0x30001,
      [P.mcu_cols]: cols, [P.mcu_rows]: rows, [P.work]: q.work >>> 4, ...outWords(q.w), [P.src]: q.work >>> 4, [P.src_size]: q.h << 16 | q.w,
      [P.cx]: (rw - 1 - ox) << 3, [P.cy]: (rh - 1 - oy) << 3, [P.ccx]: (rw - 1 - ox) << 3, [P.ccy]: (rh - 1 - oy) << 3, [P.ax]: e.ax, [P.ay]: e.ay, [P.axy]: 0, [P.ayx]: 0, [P.cax]: e.ax, [P.cay]: e.ay,
      [P.x0]: Math.trunc((e.ax * -(q.dw - 1)) / 2), [P.y0]: Math.trunc((e.ay * -(q.dh - 1)) / 2), [P.dcx]: -((q.dw - 1) << 11), [P.dcy]: -((q.dh - 1) << 11),
      [P.dst_size]: q.dh << 16 | q.dw, [P.dst_last]: (q.dh - 1) << 16 | (q.dw - 1), [P.dst]: q.dst >>> 4, [P.dst_x]: q.x ?? 0, [P.format]: 0x1000002, [P.pitch]: Math.ceil(q.pitch / 64) << 3,
      [P.pf]: pfm, [P.pfx]: tapw[0], [P.pfx2]: tapw[1], [P.pfy]: tapw[0], [P.pfy2]: tapw[1], [P.pf_b]: pfm, [P.pfx_b]: tapw[0], [P.pfx2_b]: tapw[1], [P.pfy_b]: tapw[0], [P.pfy2_b]: tapw[1],
      0xb478: 0x1a40003, 0xb47c: 0, 0xb470: 0x47f, ...side, ...pre, ...over };
    for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v);
    for (let k = 0; k < 8; k++) wr(0x20000 + 4 * k, 0x1234 + k);                      // the resizer's program: storage
    if (codec) { jwr(J.reset, 4); jwr(J.reset, 0); jwr(J.encode, 0); jwr(J.mode, 0x8004); jwr(J.mode2, 0x8002); jwr(J.lim0, 0xffff); jwr(J.lim1, 0xffff); jwr(J.mode, jrd(J.mode) | 1); }
    wr(0x0c8, 0x102); wr(0x12c, 60); wr(0x034, masks[1]); wr(0x03c, masks[2]); wr(0x0cc, 5); wr(0x024, 0x80000); wr(0x150, 0); wr(0x154, 0); wr(0x13c, 0x100000); wr(0x140, 0);
    wr(0x0e8, 0x100000);
    return e;
  };
  const go = () => wr(0x0f4, 5);
  // the handler's acknowledge (0x5048bb88) and the end's writes (0x504814ef)
  const ack = () => { const s = [0x110, 0x120, 0x12c].map((o) => rd(o)), e = [0x134, 0x13c, 0x140].map((o) => rd(o)); [0x110, 0x120, 0x12c].forEach((o, i) => wr(o, s[i] & e[i])); [0x134, 0x13c, 0x140].forEach((o) => wr(o, 0)); return [s[1] & e[1], rd(0xb47c) & rd(0xb478)]; };
  const end = () => { wr(0x228, rd(0x228) & ~3); wr(0x10c, 0x80301); wr(0x11c, 0x80301); wr(0x120, 0x100001); wr(0x020, 0x80301); wr(0x12c, 0x107); wr(0x030, 0x100001); wr(0x038, 0x107);
    jwr(J.reset, 5); wr(0x000, 0x80301); wr(0x010, 0x100001); wr(0x018, 0x107); wr(0x2dc, 0x400181); wr(0x2e4, 0xffffffff); wr(0x2f0, 0x202aaaa); };
  const [w, h] = [160, 96], planes = picture(w, h), stream = jpegOfFrame([w, h, rowsOf(w, h, planes)]), ac = encodeJpeg(w, h, planes, [2, 1], 3);
  const refused = (re, fn) => { said = ''; const r = throwsAs(fn, BUS); return r && re.test(said) && !u.busy(); };
  for (const [name, bytes, dw, dh, ratio] of [['block means to half size', stream, 80, 48, 2048], ['AC coefficients at the same size', ac, 160, 96, 1024]]) {
    bus.write(SRC, bytes);
    const pitch = 256, sentinel = new Uint8Array(pitch * 2 * dh + 64).fill(0x5a);
    bus.write(DST - 32, sentinel);
    const pic = refDecode(bytes), q = { pic, stream: SRC, w, h, dw, dh, dst: DST, pitch, work: WORK, taps: TAPS[ratio] };
    const t0 = clock.t, runs = u.runs, e = request(q);
    go();
    ok(u.busy() && u.runs === runs + 1 && !intc.high(irq) && rd(0x120) === 0 && rd(0xb47c) === 0 && mem(DST, 4).every((b) => b === 0x5a), `${name}: the go starts a run; nothing is written and no end is raised yet`);
    said = '';
    ok(throwsAs(go, BUS) && /while a run is in progress/.test(said) && u.busy() && u.runs === runs + 1, `${name}: a second go while it runs is a bus error (${said.slice(said.indexOf('('))})`);
    clock.advance(t0 + RUN_NS - 1);
    const early = u.busy();
    clock.advance(t0 + RUN_NS);
    const got = mem(DST - 32, sentinel.length), rowb = 2 * dw;
    let wrong = 0, spilled = 0;
    for (let y = 0; y < dh; y++) for (let x = 0; x < rowb; x++) if (got[32 + y * 2 * pitch + x] !== e.out[y * rowb + x]) wrong++;
    for (let i = 0; i < got.length; i++) { const o = i - 32, inside = o >= 0 && o % (2 * pitch) < rowb && Math.floor(o / (2 * pitch)) < dh; if (!inside && got[i] !== 0x5a) spilled++; }
    const last = u.last();
    ok(early && !u.busy() && wrong === 0 && spilled === 0 && last.stream === SRC && last.bytes === bytes.length && last.width === w && last.dst_width === dw && last.dst_height === dh && last.pitch === 2 * pitch
      && last.step[0] === e.ax && last.from[0] === e.x0 && last.from[1] === e.y0,
      `${name}: after RUN_NS the ${dw} x ${dh} rows are the test's own computation (${wrong} bytes differ, ${spilled} written beside them); the run ${JSON.stringify({ ...last, taps: last.taps })}`);
    ok(rd(0xb47c) === 1 && rd(0x120) === 0x100000 && intc.high(irq), `${name}: the resizer's end and the block's status bit 20 are set, IRQ ${irq} high`);
    const [top, sub] = ack();
    ok(top === 0x100000 && sub === 1 && !intc.high(irq) && rd(0x120) === 0, `${name}: the handler's acknowledge reads them (0x${top.toString(16)}, ${sub}) and clears the line`);
    end();
  }
  // the enable gates the line; a status is cleared by writing 1
  bus.write(SRC, stream);
  const q0 = { pic: refDecode(stream), stream: SRC, w, h, dw: 80, dh: 48, dst: DST, pitch: 256, work: WORK, taps: TAPS[2048] };
  let t0 = clock.t;
  request(q0); wr(0x13c, 0); go(); clock.advance(t0 + RUN_NS);
  const masked = intc.high(irq);
  wr(0x13c, 0x100000);
  const raised = intc.high(irq);
  wr(0x120, 0x100000);
  ok(!masked && raised && !intc.high(irq) && rd(0x120) === 0, 'IRQ 288 follows the status and its enable; writing 1 clears the status');
  end();
  // the refusals, each a bus error at the go for its reason
  const cases = [
    ['a go without the codec\'s start', /without the codec's start/, {}, { codec: false }],
    ['the reduction unit\'s second instance (B bit 13)', /unit masks/, {}, { masks: [0x80301, 0x102001, 0x107] }],
    ['a program word not written since the last run', /not written since the last run/, {}, { skip: [P.dst] }],
    ['the sampling mode 2 / 2', /sampling mode 2 \/ 2: only the 4:2:2 mode/, { [P.mode]: 2, [P.codec]: 0x30002 }],
    ['the 4:2:0 mode in one of its two words alone', /sampling mode 0 \/ 1: only the 4:2:2 mode/, { [P.mode]: 0 }],
    ['the 4:2:0 mode without its other words', /the 4:2:0 decode's words/, { [P.mode]: 0, [P.codec]: 0x20000 }],
    ['a crop', /a crop is not modelled/, { [P.src]: (WORK >>> 4) + 8 }],
    ['a rotation', /cross terms/, { [P.axy]: 0x100 }],
    ['the image format 3330', /only the image formats 3074, 3076 and 3079/, { [P.format]: 0x1000102 }],
    ['a work buffer on the lab\'s DRAM', /work buffer .* on the lab's DRAM/, { [P.work]: 0xA0200000 >>> 4, [P.src]: 0xA0200000 >>> 4 }],
    ['a destination off the bus\'s memory', /not on the bus's memory/, { [P.dst]: 0x90000000 >>> 4 }],
    ['taps that do not make 128', /do not make 128/, { [P.pfx]: 0x220045, [P.pfx_b]: 0x220045 }],
    ['a pre-reduced source', /centres/, { [P.cx]: (w / 2 - 1) << 3, [P.ccx]: (w / 2 - 1) << 3 }],
    ['a stream address off the bus\'s memory', /stream's address is not on the bus's memory/, { [P.stream]: 0x90000000 }],
  ];
  for (const [name, re, over, opt] of cases) {
    request(q0, over, opt);
    ok(refused(re, go), `${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }
  bus.write(SRC, new Uint8Array(4096));
  request(q0);
  ok(refused(/no SOI/, go), `a stream without SOI is refused: ${said.slice(said.indexOf('('))}`);
  // and the model runs again after the refusals
  bus.write(SRC, stream);
  t0 = clock.t;
  const e = request(q0);
  go(); clock.advance(t0 + RUN_NS);
  ok(!u.busy() && mem(DST, 160).every((b, i) => b === e.out[i]) && intc.high(irq), 'after the refusals a decode runs as before');
  ack(); end();
  // the decode without the prefilter (mask A 0x80201: E146's EVF view, 1620 x 1080 to 1600 x 1066, a ratio of 1036;
  // docs/hle-gaps/4.1.md 4.1.44): the prefilter's words not written, the samples mapped unfiltered. 160 x 96 to 150 x
  // 90 (a ratio above 1024, as E146's); control: the prefiltered computation of the same request differs from it
  {
    const PFW = [P.pf, P.pfx, P.pfx2, P.pfy, P.pfy2, P.pf_b, P.pfx_b, P.pfx2_b, P.pfy_b, P.pfy2_b];
    const qn = { ...q0, dw: 150, dh: 90, taps: null }, filtered = expectedView(qn.pic, 150, 90, TAPS[2048]).out;
    t0 = clock.t;
    const en = request(qn, {}, { masks: [0x80201, 0x100001, 0x107], skip: PFW });
    go(); clock.advance(t0 + RUN_NS);
    const got = mem(DST, 2 * 256 * 90), rowb = 300;
    let wrong = 0, apart = 0;
    for (let y = 0; y < 90; y++) for (let x = 0; x < rowb; x++) { if (got[y * 512 + x] !== en.out[y * rowb + x]) wrong++; if (en.out[y * rowb + x] !== filtered[y * rowb + x]) apart++; }
    const last = u.last();
    ok(!u.busy() && wrong === 0 && apart > 0 && last.taps[0] === null && last.taps[1] === null && last.dst_width === 150 && intc.high(irq),
      `the decode without the prefilter (A 0x80201): the 150 x 90 rows are the unfiltered computation (${wrong} bytes differ; ${apart} differ from the prefiltered one)`);
    ack(); end();
    request(qn, {}, { masks: [0x80201, 0x100001, 0x107], skip: [P.dst] });
    ok(refused(/decode's \+0xb560 not written/, go), `the decode without the prefilter still needs the map's and the output's words: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    request(qn, {}, { masks: [0x80201, 0x100001, 0x007], skip: PFW });
    ok(refused(/unit masks/, go), `the masks A 0x80201 with another C are refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }

  // the decode through the reduction unit (masks B 0x101001, the codes 1 and 1 at +0xf00: INFO's detail view, 1620 x
  // 1080 to 474 x 316; docs/hle-gaps/4.1.md 4.1.45): 160 x 96 with AC coefficients reduced to 80 x 48 and scaled to 36 x 20 with the
  // prefilter's row for the reduced ratio. Controls: the computation without the reduction's averaging (each block's
  // first sample) differs from it; the unit's words refused one at a time
  {
    bus.write(SRC, ac);
    const qr = { ...q0, pic: refDecode(ac), dw: 36, dh: 20, taps: TAPS[2048], codes: [1, 1] }, picked = expectedView(qr.pic, 36, 20, TAPS[2048], [1, 1], true).out;
    t0 = clock.t;
    const er = request(qr), reduced = u.reduced_runs;
    go(); clock.advance(t0 + RUN_NS);
    const got = mem(DST, 2 * 256 * 20), rowb = 72;
    let wrong = 0, apart = 0;
    for (let y = 0; y < 20; y++) for (let x = 0; x < rowb; x++) { if (got[y * 512 + x] !== er.out[y * rowb + x]) wrong++; if (er.out[y * rowb + x] !== picked[y * rowb + x]) apart++; }
    const last = u.last();
    ok(!u.busy() && wrong === 0 && apart > 0 && JSON.stringify(last.reduction) === '[1,1]' && JSON.stringify(last.reduced) === '[80,48]' && last.width === w && last.dst_width === 36 && u.reduced_runs === reduced + 1 && intc.high(irq),
      `the decode through the reduction unit (B 0x101001, codes 1, 1): the 36 x 20 rows are the averaged computation (${wrong} bytes differ; ${apart} differ from the first sample's); the run ${JSON.stringify({ reduction: last.reduction, reduced: last.reduced, step: last.step })}`);
    ack(); end();
    const rcases = [
      ['the codes\' word not written', /\+0xf00 not written since the last run/, {}, { skip: [0xf00] }],
      ['a code that is not a row\'s', /reduction unit's codes 0x00000102/, { 0xf00: 0x102 }],
      ['no code on either axis', /reduction unit's codes 0x00000000/, { 0xf00: 0 }],
      ['the next unit\'s input left at the codec\'s', /only the first instance between the codec and the next unit/, { 0xcd8: 0xd0100 }],
      ['+0xd04 set (the job\'s +4 not 0)', /only the first instance/, { 0xd04: 1 }],
      ['the resizer\'s +0xb4dc bit 12 clear', /only the first instance/, { 0xb4dc: 0xa01 }],
      ['the centres of the source not reduced', /centres/, { [P.cx]: (w - 1) << 3, [P.ccx]: (w - 1) << 3 }],
    ];
    for (const [name, re, over, opt] of rcases) {
      request(qr, over, opt);
      ok(refused(re, go), `with the reduction unit, ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    // sizes that are no whole number of blocks (A-IMGPIPE-15, docs/hle-gaps/4.8.md 4.8.40; X: the enlarged view's
    // navigator, 1620 x 1080 by 4 and 4): 168 x 96 by 8 and 2 (Y 21, the chroma 10.5 blocks: the eleventh has 4 of its 8
    // columns) and 166 x 98 by 4 and 4 (Y 41.5 x 24.5: 41 x 24; the chroma 20.75: 21, 3 of 4 columns). Controls: the
    // computation with the picture cut to the chroma's whole blocks differs, and so does nothing past the last luma
    // block; the centres of the size rounded up are refused
    for (const [w7, h7, codes, dw7, dh7, size] of [[168, 96, [7, 1], 20, 20, [21, 48]], [166, 98, [3, 3], 40, 20, [41, 24]]]) {
      const p7 = picture(w7, h7), s7 = encodeJpeg(w7, h7, p7, [2, 1], 3), pic7 = refDecode(s7), n = u.partial_runs;
      bus.write(SRC, s7);
      const q7 = { ...qr, pic: pic7, w: w7, h: h7, dw: dw7, dh: dh7, codes }, t7 = clock.t, e7 = request(q7);
      go(); clock.advance(t7 + RUN_NS);
      const g7 = mem(DST, 2 * 256 * dh7), rb = 2 * dw7, lastC = Math.floor(pic7.components[1].width / (codes[0] + 1));
      // the control's chroma: the last whole block's samples again in the block the picture fills in part
      const cut = { ...pic7, components: pic7.components.map((c, k) => (k ? { ...c, samples: c.samples.map((v, i) => { const x = i % c.width; return x >= lastC * (codes[0] + 1) ? c.samples[i - (codes[0] + 1)] : v; }) } : c)) };
      const c7 = expectedView(cut, dw7, dh7, qr.taps, codes).out;
      let bad7 = 0, apart7 = 0;
      for (let y = 0; y < dh7; y++) for (let x = 0; x < rb; x++) { if (g7[y * 512 + x] !== e7.out[y * rb + x]) bad7++; if (e7.out[y * rb + x] !== c7[y * rb + x]) apart7++; }
      ok(!u.busy() && bad7 === 0 && apart7 > 0 && JSON.stringify(u.last().reduced) === JSON.stringify(size) && u.partial_runs === n + 1,
        `the reduction unit on ${w7} x ${h7} by ${codes.map((c) => c + 1)}: ${u.last().reduced} and the test's own computation (${bad7} bytes differ; ${apart7} from the last whole chroma block repeated)`);
      ack(); end();
      request(q7, { [P.cx]: size[0] << 3, [P.ccx]: size[0] << 3 });
      ok(refused(/centres/, go), `the reduction unit on ${w7} x ${h7}: the centre of a size rounded up is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    // a picture smaller than a block (its one MCU's 4 rows by 8)
    const s4 = encodeJpeg(16, 4, picture(16, 4), [2, 1], 3);
    bus.write(SRC, s4);
    request({ ...qr, codes: [1, 1] }, { [P.src_size]: 4 << 16 | 16, [P.mcu_cols]: 1, [P.mcu_rows]: 1, 0xf00: 0x701 });
    ok(refused(/smaller than one of the reduction's 2 x 8 blocks/, go), `the reduction unit on a picture of 4 rows by 8 is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    ok(throwsAs(() => wr(0xf04, 0x101), BUS), 'the reduction unit\'s second instance\'s codes word +0xf04 is a bus error');
    bus.write(SRC, stream);
  }

  // the view decode's work buffer (A-IMGPIPE-14, docs/hle-gaps/4.8.md 4.8.40): the codec's picture in it as 3074 pairs at
  // +0xb010's pitch with the end, before the reduction and the prefilter, nothing beside the rows; its refusals
  for (const [name, codes, w8] of [['the view decode', null, w], ['the decode through the reduction unit', [1, 1], w], ['a width of 150 at a pitch of 192 pixels', null, 150]]) {
    const s8 = w8 === w ? ac : encodeJpeg(w8, h, picture(w8, h), [2, 1], 3), pic = refDecode(s8), wp = Math.ceil(w8 / 64) * 128, blank = new Uint8Array(wp * h + 64).fill(0x5a);
    bus.write(SRC, s8); bus.write(WORK - 32, blank);
    const t8 = clock.t, n = u.work_runs;
    request({ ...q0, pic, w: w8, dw: 36, dh: 20, codes });
    go();
    const early = mem(WORK - 32, blank.length).every((b) => b === 0x5a);
    clock.advance(t8 + RUN_NS);
    const got = mem(WORK - 32, blank.length), [Y, B, R] = pic.components;
    let wrong = 0, beside = 0;
    for (let i = 0; i < got.length; i++) {
      const o = i - 32, y = Math.floor(o / wp), k = o - y * wp, x = k >> 1;
      if (y < 0 || y >= h || k >= 2 * w8) { if (got[i] !== 0x5a) beside++; continue; }
      if (got[i] !== (k & 1 ? (x & 1 ? R : B).samples[y * B.width + (x >> 1)] : Y.samples[y * Y.width + x])) wrong++;
    }
    ok(early && wrong === 0 && beside === 0 && u.work_runs === n + 1, `${name}: the codec's ${w8} x ${h} picture in the work buffer as 3074 pairs (${wrong} bytes differ, ${beside} beside them)`);
    ack(); end();
  }
  bus.write(SRC, stream);
  for (const [name, re, over, opt] of [['rows longer than its pitch', /work buffer's rows of 320 bytes at a pitch of 256/, { 0xb010: 16 }], ['off the bus\'s memory', /work buffer's .* not on the bus's memory/, { [P.work]: 0x90000000 >>> 4, [P.src]: 0x90000000 >>> 4 }],
    ['the codec\'s output for a source from memory', /codec's output words \+0xb000 0x00000001/, { 0xb000: 1 }], ['its pitch not written since the last run', /\+0xb010 not written/, {}, { skip: [0xb010] }]]) {
    request(q0, over, opt);
    ok(refused(re, go), `the view decode's work buffer: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }

  // the destination's x (A-IMGPIPE-9, docs/hle-gaps/4.1.md 4.1.51; X: INFO's detail view, 24): the rows of the 80 x 48
  // decode 24 pixels on in their pitch, nothing before or after them; control: at x 0 the row's start is written
  {
    bus.write(SRC, stream);
    const pitch = 512, qx = { ...q0, x: 24 }, blank = new Uint8Array(pitch * 48).fill(0x5a), rowb = 160;
    const view = (x) => {
      bus.write(DST, blank);
      const t = clock.t, e = request({ ...qx, x });
      go(); clock.advance(t + RUN_NS);
      const got = mem(DST, blank.length), last = u.last();
      let wrong = 0, beside = 0;
      for (let y = 0; y < 48; y++) for (let k = 0; k < pitch; k++) {
        const o = k - 48, b = got[y * pitch + k];
        if (o >= 0 && o < rowb) { if (b !== e.out[y * rowb + o]) wrong++; } else if (b !== 0x5a) beside++;
      }
      ack(); end();
      return { wrong, beside, dst: last.dst, x: last.dst_x };
    };
    const n = u.offset_runs, at24 = view(24), n24 = u.offset_runs, at0 = view(0);
    ok(at24.wrong === 0 && at24.beside === 0 && at24.dst === DST + 48 && at24.x === 24 && n24 === n + 1 && at0.beside > 0 && at0.dst === DST && at0.x === undefined && u.offset_runs === n24,
      `the destination's x 24: the rows start 24 pixels on (${at24.wrong} bytes differ, ${at24.beside} beside them, the run's address 0x${at24.dst.toString(16)}); at x 0 ${at0.beside} bytes lie outside that place`);
    for (const [name, re, over, opt] of [['an odd x', /destination's x 0x00000017/, { [P.dst_x]: 23 }], ['an x of more than 16 bits', /destination's x 0x00010000/, { [P.dst_x]: 0x10000 }],
      ['an x that leaves the pitch', /rows of 160 bytes from pixel 178 at a pitch of 512/, { [P.dst_x]: 178 }], ['x not written since the last run', /\+0xb588 not written/, {}, { skip: [P.dst_x] }]]) {
      request(qx, over, opt);
      ok(refused(re, go), `the destination's x: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
  }

  // the 4:2:0 decode (A-IMGPIPE-20) and a picture of an odd size (A-IMGPIPE-21), docs/hle-gaps/4.8.md 4.8.43
  {
    const shown = (q, over) => { const t1 = clock.t; bus.write(DST, new Uint8Array(512 * q.dh).fill(0x5a)); const e = request(q, over); go(); clock.advance(t1 + RUN_NS); const b = mem(DST, 512 * q.dh); ack(); end(); return [e, b]; };
    const differ = (b, out, q) => { let n = 0; for (let y = 0; y < q.dh; y++) for (let k = 0; k < 2 * q.dw; k++) if (b[y * 512 + k] !== out[y * 2 * q.dw + k]) n++; return n; };
    const s420 = encodeJpeg(w, h, planes, [2, 2], 3), dec = refDecode(s420), q = { ...q0, pic: rows420(dec), v: 2 }, n0 = u.v420_runs;
    bus.write(SRC, s420);
    const [e, b] = shown(q), mixed = expectedView(rows420(dec, true), 80, 48, TAPS[2048]).out;
    ok(dec.components[1].height === h / 2 && differ(b, e.out, q) === 0 && differ(b, mixed, q) > 0 && u.v420_runs === n0 + 1 && u.last().sampling === '4:2:0' && u.odd_runs === 0,
      `the 4:2:0 decode: the rows of the picture with each chroma row twice (${differ(b, e.out, q)} bytes differ), not those of chroma between the rows (${differ(b, mixed, q)})`);
    request({ ...q, v: 1 });
    ok(refused(/sampling 2x2,1x1,1x1 is not 4:2:2/, go), `a 4:2:0 stream under the 4:2:2 words is refused: ${said.slice(said.indexOf('('))}`);
    for (const [name, over] of [['+0x3a10 of 0', { 0x3a10: 0 }], ['the MCU rows +0x3a14 another number', { 0x3a14: 12 }], ['the output\'s MCU row +0xb018 of 8 lines', { 0xb018: 5 << 5 }]]) {
      request(q, over);
      ok(refused(/the 4:2:0 decode's words/, go), `the 4:2:0 decode: ${name} is refused: ${said.slice(said.indexOf('('))}`);
    }
    for (const [hs, vs] of [[2, 1], [1, 2]]) {
      bus.write(SRC, encodeJpeg(w, h, planes, [hs, vs], 3));
      request(q);
      ok(refused(new RegExp(`sampling ${hs}x${vs},1x1,1x1 is not 4:2:0`), go), `a ${hs}x${vs} stream under the 4:2:0 words is refused: ${said.slice(said.indexOf('('))}`);
    }
    bus.write(SRC, encodeJpeg(w, h, planes, [1, 1], 3));
    request(q0);
    ok(refused(/sampling 1x1,1x1,1x1 is not 4:2:2/, go), `a 4:4:4 stream, for which the driver writes the 4:2:2 words (X), is refused: ${said.slice(said.indexOf('('))}`);
    // 159 x 95 in both samplings, the words for 158 x 95 centred as 158 x 94 (as 1023 x 683 is asked for, X)
    const cut = (pic) => ({ ...pic, width: 158, components: pic.components.map((c, i) => { const cw = i ? 79 : 158; return { ...c, width: cw, samples: Uint8Array.from({ length: cw * c.height }, (_, k) => c.samples[Math.floor(k / cw) * c.width + k % cw]) }; }) });
    for (const v of [1, 2]) {
      const st = encodeJpeg(159, 95, picture(159, 95), [2, v], 3), d = refDecode(st), pic = cut(v === 2 ? rows420(d) : d), qo = { ...q0, pic, v, w: 158, h: 95, odd: [0, 1] }, n = u.odd_runs;
      bus.write(SRC, st);
      const [eo, bo] = shown(qo), even = expectedView(pic, 80, 48, TAPS[2048]).out;
      ok(eo.y0 < 0 && eo.y0 >= -2048 && differ(bo, eo.out, qo) === 0 && differ(bo, even, qo) > 0 && u.odd_runs === n + 1 && u.last().stream_size.join() === '159,95',
        `a 159 x 95 picture of sampling 2x${v} asked for as 158 x 95: from row ${(eo.y0 / 4096).toFixed(2)} (${differ(bo, eo.out, qo)} bytes differ), not from the first row (${differ(bo, even, qo)})`);
      request({ ...qo, w: 156, pic: { ...pic, width: 156 } });
      ok(refused(/159 x 95 against the words' size/, go), `a 159 x 95 picture asked for as 156 x 95 is refused: ${said.slice(said.indexOf('('))}`);
    }
  }

  // the limited stream (A-IMGPIPE-10, docs/hle-gaps/4.1.md 4.1.51), as the driver runs it: the go with the bytes given so
  // far at +0xae0c, +0x150 = 0x100000 and +0x154 = 4 and no +0x13c (0x50481b10..24); the handler's second half
  // (0x5048bc65..91); the go on 0x504818db, more bytes (the sum written) or the rest (-1, the end's enable)
  {
    const len = ac.length, cut1 = len >> 2, cut2 = len >> 1, junk = new Uint8Array(len).fill(0xff), qa = { ...q0, pic: refDecode(ac), taps: TAPS[2048] };
    const limited = (limit, over = {}) => { const e = request(qa, { [P.limit0]: limit, ...over }); wr(0x13c, 0); wr(0x150, 0x100000); wr(0x154, 4); return e; };
    const stopAck = () => { const s = [0x120, 0x12c].map((o) => rd(o)), en = [0x150, 0x154].map((o) => rd(o)); wr(0x120, s[0] & en[0]); wr(0x12c, s[1] & en[1]); wr(0x150, 0); wr(0x154, 0); return s[1] & en[1]; };
    const more = (n) => { wr(0x150, 0x100000); wr(0x154, 4); wr(P.limit0, rd(P.limit0) + n); wr(0x0f4, 4); };
    const rest = () => { wr(0x150, 0); wr(0x154, 0); wr(0x13c, 0x100000); wr(P.limit0, 0xffffffff); wr(0x0f4, 4); };
    const blank = new Uint8Array(512 * 48).fill(0x5a), untouched = () => mem(DST, blank.length).every((b) => b === 0x5a);
    bus.write(DST, blank);
    bus.write(SRC, junk); bus.write(SRC, ac.subarray(0, cut1));
    const runs = u.runs, parts = u.limited_runs, t1 = clock.t, e = limited(cut1);
    go();
    const early = !intc.high(irq) && u.busy();
    clock.advance(t1 + RUN_NS);
    const st1 = rd(0x12c), up1 = intc.high(irq), a1 = stopAck();
    ok(early && st1 === 4 && up1 && a1 === 4 && !intc.high(irq) && rd(0x120) === 0 && rd(0xb47c) === 0 && u.busy() && u.runs === runs && untouched(),
      `the limited stream: at ${cut1} of ${len} bytes the codec stops after RUN_NS (+0x12c 0x${st1.toString(16)}, IRQ ${irq} ${up1}), no run, no end and nothing written`);
    said = '';
    ok(throwsAs(() => wr(P.dst, 0), BUS) && /while the codec waits/.test(said) && u.busy(), `the limited stream: a unit's word written while it waits is a bus error (${said.slice(said.indexOf('('))})`);
    // the second part comes; the first part's place then holds other bytes
    bus.write(SRC, junk.subarray(0, cut1)); bus.write(SRC + cut1, ac.subarray(cut1, cut2));
    const t2 = clock.t;
    more(cut2 - cut1); clock.advance(t2 + RUN_NS);
    const st2 = rd(0x12c), a2 = stopAck();
    ok(st2 === 4 && a2 === 4 && u.runs === runs && untouched(), `the limited stream: ${cut2 - cut1} bytes more and the codec stops again at ${cut2}`);
    bus.write(SRC + cut2, ac.subarray(cut2));
    const t3 = clock.t;
    rest(); clock.advance(t3 + RUN_NS);
    const got = mem(DST, blank.length), last = u.last();
    let wrong = 0;
    for (let y = 0; y < 48; y++) for (let k = 0; k < 160; k++) if (got[y * 512 + k] !== e.out[y * 160 + k]) wrong++;
    ok(wrong === 0 && !u.busy() && u.runs === runs + 1 && u.limited_runs === parts + 1 && last.stops === 2 && last.bytes === len && rd(0x12c) === 0 && rd(0x120) === 0x100000 && rd(0xb47c) === 1 && intc.high(irq),
      `the limited stream: with the rest given the picture is the whole stream's (${wrong} bytes differ, ${last.stops} stops) and the resizer's end is raised`);
    ack(); end();
    // a limit right after an entropy-coded 0xff, its stuffed 0 not given yet, stops as any other, and the picture is
    // the whole stream's
    const cutF = ac.indexOf(0xff, cut1) + 1, t5 = clock.t;
    bus.write(DST, blank); bus.write(SRC, junk); bus.write(SRC, ac.subarray(0, cutF));
    limited(cutF); said = ''; go(); clock.advance(t5 + RUN_NS);
    const stF = rd(0x12c), aF = stopAck(), t6 = clock.t;
    bus.write(SRC + cutF, ac.subarray(cutF));
    rest(); clock.advance(t6 + RUN_NS);
    const gotF = mem(DST, blank.length);
    ok(cutF > cut1 && ac[cutF] === 0 && stF === 4 && aF === 4 && said === '' && !u.busy() && u.last().stops === 1 && gotF.every((b, i) => b === got[i]), `the limited stream: a limit right after a 0xff at ${cutF - 1} stops the codec, and the picture is the whole stream's (${said || 'no bus error'})`);
    ack(); end();
    // a stream that ends within its limit does not stop
    bus.write(SRC, ac);
    const t4 = clock.t;
    limited(len + 16); go(); clock.advance(t4 + RUN_NS);
    ok(!u.busy() && u.runs === runs + 3 && u.last().stops === 0 && rd(0x12c) === 0 && rd(0x120) === 0x100000 && intc.high(irq), 'the limited stream: a stream that ends within its limit runs at once, its end through +0x150');
    stopAck(); end();
    // refusals: the limit without its enables, nothing more at a go on, another word to go on, the rest not a stream
    request(qa, { [P.limit0]: cut1 });
    ok(refused(/without its go's enables/, go), `the limited stream: a limit with the unlimited go's enables is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    const stopped = () => { bus.write(SRC, ac); const t = clock.t; limited(cut1); go(); clock.advance(t + RUN_NS); stopAck(); };
    stopped();
    ok(refused(/stream's limit/, () => more(0)), `the limited stream: a go on with no more bytes is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    stopped();
    ok(refused(/only its go on, 4/, go), `the limited stream: a new go while the codec waits is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    stopped();
    ok(refused(/go on's limit 0xffffffff with the enables/, () => { wr(P.limit0, 0xffffffff); wr(0x0f4, 4); }), `the limited stream: the rest without the end's enable is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    ok(throwsAs(() => rd(P.limit0), BUS), 'the limit is read only while the codec waits at it');
    end();
    bus.write(SRC, stream);
  }

  // the reduction unit's codes 3 and 7 (docs/hle-gaps/4.1.md 4.1.48; X: INFO's detail view of a 3240 x 2160 picture
  // takes the codes 3 and 3 and the row 74, 33, -6): 160 x 96 with AC coefficients reduced by 4 and 4 to 40 x 24 and
  // scaled to 18 x 10, and by 8 and 4 to 20 x 24 and scaled to 10 x 10, each against the averaged computation; control:
  // the first sample's computation differs. And the packing's fixed-taps branch (0x504782f3..0x5047835b, the record's
  // kind 0 with the formats 2 to 5): the row at 0x6065aece, 34, 29, 18, replaces the taps of each axis with a code and
  // the codes are cleared, so the block sees the decode's masks without the unit: 160 x 96 to 36 x 20 with those taps
  // runs as the prefiltered decode, unreduced; control: the reduced computation of the same request differs from it
  {
    bus.write(SRC, ac);
    const pic = refDecode(ac);
    for (const [codes, dw, dh, red] of [[[3, 3], 18, 10, '[40,24]'], [[7, 3], 10, 10, '[20,24]']]) {
      const q3 = { ...q0, pic, dw, dh, taps: [74, 33, -6], codes }, picked = expectedView(pic, dw, dh, q3.taps, codes, true).out;
      t0 = clock.t;
      const e3 = request(q3), reduced = u.reduced_runs;
      go(); clock.advance(t0 + RUN_NS);
      const got = mem(DST, 2 * 256 * dh), rowb = 2 * dw;
      let wrong = 0, apart = 0;
      for (let y = 0; y < dh; y++) for (let x = 0; x < rowb; x++) { if (got[y * 512 + x] !== e3.out[y * rowb + x]) wrong++; if (e3.out[y * rowb + x] !== picked[y * rowb + x]) apart++; }
      const last = u.last();
      ok(!u.busy() && wrong === 0 && apart > 0 && JSON.stringify(last.reduction) === JSON.stringify(codes) && JSON.stringify(last.reduced) === red && last.dst_width === dw && u.reduced_runs === reduced + 1,
        `the decode through the reduction unit with the codes ${codes}: the ${dw} x ${dh} rows are the averaged computation (${wrong} bytes differ; ${apart} differ from the first sample's); the run ${JSON.stringify({ reduction: last.reduction, reduced: last.reduced })}`);
      ack(); end();
    }
    const FIXED = [34, 29, 18], qf = { ...q0, pic, dw: 36, dh: 20, taps: FIXED }, unitView = expectedView(pic, 36, 20, FIXED, [1, 1]).out;
    t0 = clock.t;
    const ef = request(qf), reduced = u.reduced_runs;
    go(); clock.advance(t0 + RUN_NS);
    const got = mem(DST, 2 * 256 * 20), rowb = 72;
    let wrong = 0, apart = 0;
    for (let y = 0; y < 20; y++) for (let x = 0; x < rowb; x++) { if (got[y * 512 + x] !== ef.out[y * rowb + x]) wrong++; if (ef.out[y * rowb + x] !== unitView[y * rowb + x]) apart++; }
    const last = u.last();
    ok(!u.busy() && wrong === 0 && apart > 0 && JSON.stringify(last.taps) === JSON.stringify([FIXED, FIXED]) && last.reduction === undefined && u.reduced_runs === reduced,
      `the fixed-taps branch's words (taps ${FIXED}, no unit): the 36 x 20 rows are the prefiltered computation (${wrong} bytes differ; ${apart} differ from the reduced one); the run ${JSON.stringify({ taps: last.taps, reduction: last.reduction })}`);
    ack(); end();
    bus.write(SRC, stream);
  }

  // ---- the direct program (the codec alone, the go 0x50481bd1; docs/hle-gaps/4.3.md 4.3.24), in the driver's order as
  // the menu's background runs it: masks A 0, B 0, C 7, the codec's output words, the stream's, the MCUs', +0x168 = 1,
  // the codec's start, the go +0x0c8 = 2, +0x03c = 7, +0x0cc = 5, +0x0f4 = 5; IRQ 289's handler 0x5048bd68
  const irq2 = BOARD.imgpipe.irq2, OUT = 0xA0300000, OPITCH = 832;
  ok(irq2 === 289 && u.cfg.irq2 === 289, `the board gives the direct program's end IRQ 289 (${irq2})`);
  const direct = (dw, dh, over = {}, { codec = true, skip = [], extra = {} } = {}) => {
    const cols = Math.ceil(dw / 16), rows = Math.ceil(dh / 8);
    wr(0x2d8, 0); wr(0x2e8, 0); wr(0x2e0, 7); wr(0x2f4, 0x2000000); wr(0x2f8, 0x2611); rd(0x2f8);
    wr(0x004, 0); wr(0x014, 0); wr(0x01c, 7); wr(0x248, 0x1820000); wr(0x250, 0); wr(0x260, 0); wr(0x268, 7);
    const words = { 0xb000: 0, 0xb004: 1, 0xb008: cols, 0xb00c: OUT >>> 4, 0xb010: (OPITCH * 2) >>> 4, 0xb014: 0, 0xb018: ((cols + 1) >> 1) * rows << 5, 0xb020: 0x100,
      0xae00: 2, 0xae04: SRC, 0xae0c: 0xffffffff, 0xae10: 0xffffffff, 0xb080: rows, 0xb084: 0, 0xb088: 0x30001, 0xb08c: cols, 0x168: 1, ...over };
    for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v);
    if (codec) { jwr(J.reset, 4); jwr(J.reset, 0); jwr(J.encode, 0); jwr(J.mode, 0x8004); jwr(J.mode2, 0x8002); jwr(J.lim0, 0xffff); jwr(J.lim1, 0xffff); jwr(J.mode, jrd(J.mode) | 1); }
    for (const [o, v] of Object.entries(extra)) wr(+o, v);
    wr(0x0c8, 2); wr(0x03c, 7); wr(0x0cc, 5);
  };
  const [dw2, dh2] = [160, 96], dpic = refDecode(ac);
  bus.write(SRC, ac);
  const dsent = new Uint8Array(OPITCH * 2 * dh2 + 64).fill(0x5a);
  bus.write(OUT - 32, dsent);
  t0 = clock.t;
  direct(dw2, dh2);
  go();
  const dbusy = u.busy() && !intc.high(irq2) && mem(OUT, 4).every((b) => b === 0x5a);
  clock.advance(t0 + RUN_NS);
  {
    const got = mem(OUT - 32, dsent.length), [cy, cb, cr] = dpic.components;
    let wrong = 0, spilled = 0;
    for (let y = 0; y < dh2; y++) for (let x = 0; x < dw2; x += 2) {
      const o = 32 + y * OPITCH * 2 + 2 * x, c = y * cb.width + (x >> 1);
      if (got[o] !== cy.samples[y * dw2 + x] || got[o + 1] !== cb.samples[c] || got[o + 2] !== cy.samples[y * dw2 + x + 1] || got[o + 3] !== cr.samples[c]) wrong++;
    }
    for (let i = 0; i < got.length; i++) { const o = i - 32, inside = o >= 0 && o % (OPITCH * 2) < dw2 * 2 && Math.floor(o / (OPITCH * 2)) < dh2; if (!inside && got[i] !== 0x5a) spilled++; }
    const last = u.last();
    ok(dbusy && !u.busy() && wrong === 0 && spilled === 0 && last.direct === true && last.dst === OUT && last.pitch === OPITCH * 2 && last.width === dw2 && last.dst_height === dh2,
      `the direct program: after RUN_NS the codec's ${dw2} x ${dh2} 4:2:2 picture is at the destination as 3074 pairs Y Cb Y Cr, rows ${OPITCH * 2} bytes apart (${wrong} pairs differ from the independent decoder's samples, ${spilled} bytes beside them)`);
  }
  ok(rd(0x12c) === 1 && intc.high(irq2) && !intc.high(irq) && rd(0x120) === 0, `the direct program's end: +0x12c bit 0 (0x${rd(0x12c).toString(16)}), IRQ 289 high (${intc.high(irq2)}), IRQ 288 (${intc.high(irq)}) and +0x120 (0x${rd(0x120).toString(16)}) not`);
  {
    // IRQ 289's handler: +0x110 & +0x15c, +0x12c & +0x168, written back; both enables cleared
    const s1 = rd(0x110) & rd(0x15c), s3 = rd(0x12c) & rd(0x168);
    wr(0x110, s1); wr(0x12c, s3); wr(0x15c, 0); wr(0x168, 0);
    ok(s3 === 1 && (s3 & 0x6d) && !intc.high(irq2) && rd(0x12c) === 0, 'IRQ 289\'s handler reads bit 0 (one of the bits 0x6d it takes as phase 12) and its acknowledge clears the line');
  }
  // the end 0x504814ef's writes for this job
  wr(0x10c, 0); wr(0x11c, 0); wr(0x120, 0); wr(0x020, 0); wr(0x12c, 7); wr(0x030, 0); wr(0x038, 7); wr(0x12c, 0x3c); wr(0x140, 0); jwr(J.reset, 5);
  wr(0x000, 0); wr(0x010, 0); wr(0x018, 7);
  const dcases = [
    ['IRQ 289\'s enable for another mode (+0x168 = 4)', /\+0x168 0x00000004/, { 0x168: 4 }],
    ['a picture of whole MCUs but the output size word another', /size 0x/, { 0xb018: 1234 }],
    ['the codec output\'s +0xb000 1 (the work buffer\'s branch)', /output words/, { 0xb000: 1 }],
    ['the 4:2:0 mode', /only the 4:2:2 mode/, { 0xb004: 0, 0xb088: 0x30000 }],
    ['a destination off the bus\'s memory', /not on the bus's memory/, { 0xb00c: 0x90000000 >>> 4 }],
    ['rows narrower than the picture', /at a pitch of/, { 0xb010: 8 }],
  ];
  for (const [name, re, over] of dcases) {
    direct(dw2, dh2, over);
    ok(refused(re, go), `the direct program: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }
  direct(dw2, dh2, {}, { codec: false });
  ok(refused(/without the codec's start/, go), `the direct program: a go without the codec's start is refused: ${said.slice(said.indexOf('('))}`);
  direct(dw2, dh2, {}, { skip: [0x168] });
  ok(refused(/\+0x168 not written/, go), `the direct program: a go without +0x168 written since the last run is refused: ${said.slice(said.indexOf('('))}`);
  direct(dw2, dh2, {}, { extra: { 0x0e8: 0x100000 } });
  ok(refused(/\+0xe8 written/, go), `the direct program: a go with +0x0e8 written (the full go's) is refused: ${said.slice(said.indexOf('('))}`);
  bus.write(SRC, encodeJpeg(150, 70, picture(150, 70), [2, 1], 3));
  direct(150, 70);
  ok(refused(/whole number of 16 x 8 MCUs/, go), `the direct program: a picture that is not whole MCUs is refused: ${said.slice(said.indexOf('('))}`);

  // ---- the memory program (the go 0x5048198b without the codec, +0x220 = 1 and +0x0f4 = 0), as the menu's background
  // runs it after the direct one: the input unit reads the 3074 picture at OUT (the direct program's output above) and
  // the resizer scales it to 180 x 96 (a ratio below 1 in x, so no prefilter: A bit 8 clear)
  const MDST = 0x98D4D800, mdw = 180, mdh = 96, mpitch = 256;
  const mpic = { width: dw2, height: dh2, components: dpic.components.map((c) => ({ ...c, samples: Uint8Array.from(c.samples) })) };
  const memory = (over = {}, { skip = [], codec = false } = {}) => {
    const e = expectedView(mpic, mdw, mdh, null);
    wr(0x2d8, 0x400101); wr(0x2e8, 0x400000); wr(0x2e0, 0); wr(0x2f4, 0x200002a); wr(0x2f8, 0x2611); rd(0x2f8);
    wr(0x004, 0x80201); wr(0x014, 0x100001); wr(0x01c, 0); wr(0x2b4, rd(0x2b4)); wr(0x248, 0x594266); wr(0x250, 0x80201); wr(0x260, 0x100001); wr(0x268, 0);
    const words = { 0x46c: (OPITCH / 64) << 3, 0x470: 0x10000, 0x474: 0x76543210, 0x478: 0, 0x47c: 4, 0x480: 1, 0x484: 0x10000,
      [P.cx]: (dw2 - 1) << 3, [P.cy]: (dh2 - 1) << 3, [P.ccx]: (dw2 - 1) << 3, [P.ccy]: (dh2 - 1) << 3, [P.ax]: e.ax, [P.ay]: e.ay, [P.axy]: 0, [P.ayx]: 0, [P.cax]: e.ax, [P.cay]: e.ay,
      [P.format]: 0x1000002, [P.pitch]: Math.ceil(mpitch / 64) << 3, 0xb478: 0x1a40003, 0xb47c: 0, [P.x0]: Math.trunc((e.ax * -(mdw - 1)) / 2), [P.y0]: Math.trunc((e.ay * -(mdh - 1)) / 2),
      [P.src_size]: dh2 << 16 | dw2, [P.src]: OUT >>> 4, 0xb554: (OPITCH * dh2) >>> 4, [P.dst]: MDST >>> 4, [P.dst_x]: 0, [P.dcx]: -((mdw - 1) << 11), [P.dcy]: -((mdh - 1) << 11),
      [P.dst_size]: mdh << 16 | mdw, [P.dst_last]: (mdh - 1) << 16 | (mdw - 1), 0xb470: 0x47f, ...over };
    for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v);
    if (codec) { jwr(J.reset, 4); jwr(J.reset, 0); jwr(J.encode, 0); jwr(J.mode, 0x8004); jwr(J.mode2, 0x8002); jwr(J.lim0, 0xffff); jwr(J.lim1, 0xffff); jwr(J.mode, jrd(J.mode) | 1); }
    wr(0x034, 0x100001); wr(0x03c, 0); wr(0x0cc, 0); wr(0x024, 0x80000);
    if (!skip.includes(0x220)) wr(0x220, 1);
    wr(0x13c, 0x100000); wr(0x140, 0); wr(0x0e8, 0x100000);
    return e;
  };
  const mgo = () => wr(0x0f4, 0);
  const msent = new Uint8Array(mpitch * 2 * mdh + 64).fill(0x5a);
  bus.write(MDST - 32, msent);
  t0 = clock.t;
  const me = memory();
  mgo();
  const mbusy = u.busy() && !intc.high(irq) && mem(MDST, 4).every((b) => b === 0x5a);
  clock.advance(t0 + RUN_NS);
  {
    const got = mem(MDST - 32, msent.length), rowb = 2 * mdw;
    let wrong = 0, spilled = 0;
    for (let y = 0; y < mdh; y++) for (let x = 0; x < rowb; x++) if (got[32 + y * 2 * mpitch + x] !== me.out[y * rowb + x]) wrong++;
    for (let i = 0; i < got.length; i++) { const o = i - 32, inside = o >= 0 && o % (2 * mpitch) < rowb && Math.floor(o / (2 * mpitch)) < mdh; if (!inside && got[i] !== 0x5a) spilled++; }
    const last = u.last();
    ok(mbusy && !u.busy() && wrong === 0 && spilled === 0 && last.memory === true && last.src === OUT && last.src_pitch === OPITCH * 2 && last.dst === MDST && last.dst_width === mdw,
      `the memory program: after RUN_NS the ${dw2} x ${dh2} 3074 picture read from memory is at ${mdw} x ${mdh}, the test's own interpolation (${wrong} bytes differ, ${spilled} beside them)`);
  }
  ok(rd(0xb47c) === 1 && rd(0x120) === 0x100000 && intc.high(irq) && !intc.high(irq2), 'the memory program\'s end: the resizer\'s end and +0x120 bit 20, IRQ 288 high (the decode\'s end)');
  ack(); end();
  const mcases = [
    ['the work buffer\'s input code 3', /input unit's \+0x47c/, { 0x47c: 3 }],
    ['+0xb554 other than the pitch times the height / 16', /\+0xb554/, { 0xb554: 1 }],
    ['a source off the bus\'s memory', /source's .* not on the bus's memory/, { [P.src]: 0x90000000 >>> 4 }],
    ['a pitch narrower than the source', /at a pitch of 64 pixels/, { 0x46c: 1 << 3 }],
  ];
  for (const [name, re, over] of mcases) {
    memory(over);
    ok(refused(re, mgo), `the memory program: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }
  memory({}, { skip: [0x220] });
  ok(refused(/\+0x220/, mgo), `the memory program: a go without +0x220 = 1 is refused: ${said.slice(said.indexOf('('))}`);
  memory({}, { codec: true });
  ok(refused(/codec's start in a program without the codec/, mgo), `the memory program: a codec start in it is refused: ${said.slice(said.indexOf('('))}`);

  // the memory program with a source of the image format 3079 (A-IMGPIPE-25; docs/hle-gaps/4.8.md 4.8.57), as a movie's
  // picture is scaled for its display: the luma plane, and a plane of Cb Cr pairs with half the rows behind it, each at a
  // pitch of 128 pixels' units; a chroma row serves its two of the luma. The control: the picture with its own odd
  // chroma rows differs
  {
    const YAT = 0x98E4D800, PPITCH = Math.ceil(dw2 / 128) * 128, CAT = YAT + PPITCH * (dh2 + 8), [ys, bs, rs] = mpic.components, cw = dw2 / 2;
    for (let y = 0; y < dh2; y++) bus.write(YAT + y * PPITCH, ys.samples.slice(y * dw2, (y + 1) * dw2));
    for (let y = 0; y < dh2; y += 2) bus.write(CAT + (y >> 1) * PPITCH, Uint8Array.from({ length: dw2 }, (_, x) => (x & 1 ? rs : bs).samples[y * cw + (x >> 1)]));
    const halved = (c) => ({ ...c, samples: Uint8Array.from(c.samples, (_, i) => c.samples[Math.floor(i / cw / 2) * 2 * cw + i % cw]) });
    const want = expectedView({ ...mpic, components: [ys, halved(bs), halved(rs)] }, mdw, mdh, null).out, own = expectedView(mpic, mdw, mdh, null).out;
    const planes = { 0x46c: (PPITCH / 128) << 3, 0x470: 0, 0x47c: 23, 0x480: 2, 0x484: 0x20001, [P.src]: YAT >>> 4, 0xb554: (CAT - YAT) >>> 4 };
    const before = u.planar_sources;
    t0 = clock.t;
    memory(planes);
    mgo();
    clock.advance(t0 + RUN_NS);
    let wrong = 0, apart = 0;
    for (let y = 0; y < mdh; y++) mem(MDST + y * 2 * mpitch, 2 * mdw).forEach((v, x) => { const i = y * 2 * mdw + x; if (v !== want[i]) wrong++; if (v !== own[i]) apart++; });
    const last = u.last();
    ok(!u.busy() && wrong === 0 && apart > 0 && u.planar_sources === before + 1 && last.src_format === 3079 && last.src === YAT && last.src2 === CAT && last.src_pitch === PPITCH,
      `the memory program from the image format 3079: the ${dw2} x ${dh2} planes at ${mdw} x ${mdh}, the test's own interpolation (${wrong} bytes differ; ${apart} from the picture with every chroma row)`);
    ack(); end();
    for (const [name, re, over] of [['bit 16 of +0x47c', /input unit's .*\+0x47c 0x00010017/, { 0x47c: 0x10017 }], ['one plane\'s +0x480', /input unit's/, { 0x480: 1 }],
      ['a second plane inside the first', /\+0xb554 .* or more/, { 0xb554: 1 }], ['an odd height', /at a pitch of/, { [P.src_size]: (dh2 - 1) << 16 | dw2 }]]) {
      memory({ ...planes, ...over });
      ok(refused(re, mgo), `the memory program from the image format 3079: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
  }

  // ---- S-PIPETEX, the texture program (docs/hle-gaps/4.3.md 4.3.49), as E147's Grainy Film texture build writes it (X):
  // masks A 0x80041 (bit 6, the stages' block at +0x1000, whose page is storage only after this mask A), the build's
  // input words, a 1536 x 1536 source on the bus's memory, a 3074 destination of the same size off it (E147's
  // 0x4dfd4400), the memory program's go; no pixel written, the memory program's end after RUN_NS
  const TSRC = 0xA0400000, TDST = 0x4DFD4400, TW = 1536;
  const texture = (over = {}, { masks = [0x80041, 0x100001, 0], skip = [] } = {}) => {
    wr(0x2d8, 0x400021); wr(0x2e8, 0x400000); wr(0x2e0, 0); wr(0x2f4, 0x200002a); wr(0x2f8, 0x2611); rd(0x2f8);
    wr(0x004, masks[0]); wr(0x014, masks[1]); wr(0x01c, masks[2]); wr(0x2b4, rd(0x2b4));
    const words = { 0x46c: 0x60, 0x470: 0, 0x474: 0x76543210, 0x47c: 0, 0x480: 1, 0x484: 0x10000, 0x1014: 0, 0x1018: 0, 0x1080: 0x1113105, 0x1084: 0x1000,
      [P.pitch]: 0x288, [P.format]: 0x1000002, 0xb478: 0x1a40003, [P.src_size]: TW << 16 | TW, [P.src]: TSRC >>> 4, [P.dst]: TDST >>> 4,
      [P.dcx]: -((TW - 1) << 11), [P.dcy]: -((TW - 1) << 11), [P.dst_size]: TW << 16 | TW, [P.dst_last]: (TW - 1) << 16 | (TW - 1), 0xb470: 0x47f, ...over };
    for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v);
    wr(0x034, 0x100001); wr(0x03c, 0); wr(0x0cc, 0); wr(0x024, 0x80000); wr(0x220, 1); wr(0x13c, 0x100000); wr(0x140, 0); wr(0x0e8, 0x100000);
  };
  const tsent = new Uint8Array(4096).fill(0x5a);
  bus.write(TSRC, tsent);
  t0 = clock.t;
  const truns = u.texture_runs;
  texture();
  mgo();
  const tbusy = u.busy() && !intc.high(irq);
  clock.advance(t0 + RUN_NS);
  {
    const last = u.last();
    ok(tbusy && !u.busy() && u.texture_runs === truns + 1 && last.texture === true && last.src === TSRC && last.dst === TDST && last.width === TW && last.height === TW
      && mem(TSRC, tsent.length).every((b) => b === 0x5a) && rd(0xb47c) === 1 && rd(0x120) === 0x100000 && intc.high(irq),
      `the texture program: a run, after RUN_NS the memory program's end (the resizer's +0xb47c bit 0, +0x120 bit 20, IRQ 288), nothing written: ${JSON.stringify(last)}`);
  }
  ack(); end();
  // controls: the stages' block's page with another mask A (the memory program's) is outside the map; the memory
  // program's input code, a destination of another size, a source off the bus's memory and a word left unwritten are
  // refused at the go
  ok(refused(/UNKNOWN write 0x9c201014/, () => texture({}, { masks: [0x80201, 0x100001, 0] })), `the texture program: the page +0x1000 under the memory program's mask A is a bus error: ${said.slice(said.indexOf('UNKNOWN')) || 'no bus error'}`);
  for (const [name, re, over] of [['the memory program\'s input code 4', /texture program's input unit \+0x47c/, { 0x47c: 4 }],
    ['a destination of another size', /not its source's size/, { [P.dst_size]: TW << 16 | (TW - 2), [P.dst_last]: (TW - 1) << 16 | (TW - 3) }],
    ['a source off the bus\'s memory', /texture's source's .* not on the bus's memory/, { [P.src]: 0x90000000 >>> 4 }]]) {
    texture(over);
    ok(refused(re, mgo), `the texture program: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }
  texture({}, { skip: [0x484] });
  ok(refused(/texture program's \+0x484 not written/, mgo), `the texture program: an input word not written since the last run is refused: ${said.slice(said.indexOf('('))}`);
  ok(u.texture_runs === truns + 1, `none of the refused texture programs ran (${u.texture_runs - truns})`);
  // the same with the prefilter's bit (E143's Vintage II, 5184 x 3904; X), and what two stills more ask before their own
  // picture: i-Enhance's development of the raw thumbnail (X, E143: 86 x 62 to 80 x 60 pairs, masks 0x803c1, its input
  // unit's words), with no pixel written, and Vintage II's texture put down in columns: a plane of a byte a pixel copied
  // to one from the pixel +0xb564 on (X: 1536 at 0, 1536 and 3072 and 576 at 4608, in rows of 5248 bytes)
  {
    t0 = clock.t;
    texture({}, { masks: [0x80141, 0x100001, 0] }); mgo(); clock.advance(t0 + RUN_NS);
    ok(u.texture_runs === truns + 2 && u.last().texture === true && rd(0x120) === 0x100000, `the texture program with the prefilter's bit runs: ${JSON.stringify(u.last())}`);
    ack(); end();
    const SDST = 0xA0500000, small = (over = {}) => texture({ 0x46c: 0x10, 0x47c: 0x1000d00, 0x480: 4, 0x484: 0x40001, [P.pitch]: 0x10, [P.src_size]: 62 << 16 | 86, [P.src]: 0x0B53CDF8, [P.dst]: SDST >>> 4,
      [P.dst_size]: 60 << 16 | 80, [P.dst_last]: 59 << 16 | 79, ...over }, { masks: [0x803c1, 0x100001, 0] });
    bus.write(SDST, tsent);
    t0 = clock.t;
    small(); mgo();
    const busy = u.busy();
    clock.advance(t0 + RUN_NS);
    const last = u.last();
    ok(busy && !u.busy() && last.small === true && last.width === 86 && last.dst === SDST && last.dst_width === 80 && u.texture_runs === truns + 3 && rd(0x120) === 0x100000 && mem(SDST, tsent.length).every((b) => b === 0x5a),
      `i-Enhance's picture of the thumbnail: a run, its end, nothing written: ${JSON.stringify(last)}`);
    ack(); end();
    for (const [name, re, over] of [['the texture\'s input code', /\+0x47c 0x00000000/, { 0x47c: 0 }], ['the image format 3076', /\+0x8b8 0x01000001/, { [P.format]: 0x1000001 }], ['a destination off the bus\'s memory', /not on the bus's memory/, { [P.dst]: 0x90000000 >>> 4 }]]) {
      small(over);
      ok(refused(re, mgo), `i-Enhance's picture: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    const CW = 128, CH = 24, CP = 384, plane = Uint8Array.from({ length: CW * CH }, (_, i) => (i * 7 + (i >> 5)) & 0xff), blank = new Uint8Array(CP * CH).fill(0x5a);
    const column = (x, over = {}) => texture({ 0x46c: (CW / 128) << 3, 0xb554: 0, [P.pitch]: (CP / 128) << 3, [P.format]: 0x1000001, 0x8c0: 0, 0xb574: 0, [P.src_size]: CH << 16 | CW, [P.dst]: SDST >>> 4, [P.dst_x]: x, [P.x0]: 0, [P.y0]: 0,
      [P.dcx]: -((CW - 1) << 11), [P.dcy]: -((CH - 1) << 11), [P.dst_size]: CH << 16 | CW, [P.dst_last]: (CH - 1) << 16 | (CW - 1), ...over }, { masks: [0x80001, 0x100001, 0], skip: [0x1014, 0x1018, 0x1080, 0x1084] });
    bus.write(TSRC, plane); bus.write(SDST, blank);
    for (const x of [0, 2 * CW]) { t0 = clock.t; column(x); mgo(); clock.advance(t0 + RUN_NS); ack(); end(); }
    const got = mem(SDST, blank.length), want = blank.map((b, i) => { const x = i % CP, y = Math.floor(i / CP), c = x < CW ? x : x - 2 * CW; return c >= 0 ? plane[y * CW + c] : b; });
    ok(got.every((b, i) => b === want[i]) && u.last().src_format === 3076 && u.last().format === 3076 && u.last().dst === SDST + 2 * CW, `a plane copied to the columns 0 and 2 of three: ${got.reduce((n, b, i) => n + (b !== want[i]), 0)} bytes differ: ${JSON.stringify(u.last())}`);
    for (const [name, re, x, over] of [['a column past the row', /rows of 128 bytes from pixel 384/, CP, {}], ['a plane into the image format 3074', /input unit's/, 0, { [P.format]: 0x1000002 }], ['a second address of the source', /\+0xb554/, 0, { 0xb554: 1 }]]) {
      column(x, over);
      ok(refused(re, mgo), `the plane's copy: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    wr(P.dst_x, 0);
  }

  // ---- the colour program (docs/hle-gaps/4.8.md 4.8.42), as playback's Black & White, Sepia and Saturation write it (X,
  // E143): the texture program's masks, the memory program's input words, the stages' page with every stage off but the
  // chroma control (+0x10c8..) and the matrix (+0x10d8..); a 96 x 32 source at a pitch of 128 pixels, 1:1 into a
  // destination at 192
  const KSRC = 0xA0480000, KDST = 0x98D4D800, CW = 96, CH = 32, KSP = 256, KDP = 384;
  const pairs = (m) => Array.from({ length: 5 }, (_, i) => ((m[2 * i + 1] ?? 0) << 16 | (m[2 * i] & 0xffff)) >>> 0);
  const ONE = [128, 0, 0, 0, 128, 0, 0, 0, 128], TONE = { bw: 0x02000200, sepia: 0x023401d4 };
  const colour = ({ tone = null, m = ONE, over = {}, skip = [], extra = [] } = {}) => {
    wr(0x2d8, 0x400021); wr(0x2e8, 0x400000); wr(0x2e0, 0); wr(0x2f4, 0x200002a); wr(0x2f8, 0x2611); rd(0x2f8);
    wr(0x004, 0x80041); wr(0x014, 0x100001); wr(0x01c, 0); wr(0x2b4, rd(0x2b4));
    const page = { 0x1014: 0, 0x1018: 0 };
    for (let o = 0x1080; o <= 0x1140; o += 4) page[o] = 0;
    for (const o of [0x1244, 0x1248, 0x124c, 0x1250, 0x14e4]) page[o] = 0;
    Object.assign(page, { 0x1080: 0x1113104, 0x1084: 0x1000, 0x10ec: 0x2000, 0x10f4: 0x2000, 0x10fc: 0x2000, 0x1100: 4, 0x111c: 0x404040, 0x1120: 0x1000100, 0x113c: 0x8000800, 0x1524: 0x7f0000 });
    pairs(m).forEach((v, i) => { page[0x10d8 + 4 * i] = v; });
    if (tone !== null) { page[0x10c8] = 1; for (const o of [0x10cc, 0x10d0, 0x10d4]) page[o] = tone; }
    const words = { ...page, 0x46c: KSP / 128 << 3, 0x470: 0x10000, 0x474: 0x76543210, 0x47c: 4, 0x480: 1, 0x484: 0x10000, 0xcd4: 0x1000000, 0xcf0: 0xb,
      [P.pitch]: KDP / 128 << 3, [P.format]: 0x1000002, 0xb478: 0x1a40003, [P.src_size]: CH << 16 | CW, [P.src]: KSRC >>> 4, 0xb554: KSP / 2 * CH >>> 4, [P.dst]: KDST >>> 4, [P.dst_x]: 0,
      [P.dcx]: -((CW - 1) << 11), [P.dcy]: -((CH - 1) << 11), [P.dst_size]: CH << 16 | CW, [P.dst_last]: (CH - 1) << 16 | (CW - 1), 0xb470: 0x47f, ...over };
    for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v);
    for (const [o, v] of extra) wr(o, v);
    wr(0x034, 0x100001); wr(0x03c, 0); wr(0x0cc, 0); wr(0x024, 0x80000); wr(0x220, 1); wr(0x13c, 0x100000); wr(0x140, 0); wr(0x0e8, 0x100000);
  };
  const csrc = new Uint8Array(KSP * CH).map((_, i) => { const y = Math.floor(i / KSP), x = (i % KSP) >> 1; return i % 2 ? (i % 4 === 1 ? 60 + ((x * 3 + y * 5) % 130) : 70 + ((x * 5 + y * 3) % 120)) : (x * 7 + y * 11) % 256; });
  bus.write(KSRC, csrc);
  // the expected pairs, the matrix on R, G, B written out (A-IMGPIPE-19), apart from the model's form of it
  const clip = (v) => Math.max(0, Math.min(255, Math.floor(v + 0.5 + 1e-9)));
  const wantColour = (tone, m) => {
    const out = new Uint8Array(2 * CW * CH);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const at = (o) => csrc[y * KSP + 4 * (x >> 1) + o], Y = csrc[y * KSP + 2 * x], b = at(1) - 128, r = at(3) - 128, o = 2 * (y * CW + x);
      if (tone !== null) { out[o] = Y; out[o + 1] = (x & 1 ? tone >>> 16 : tone & 0xffff) / 4; continue; }
      const rgb = [Y + 1.402 * r, Y - (0.299 * 1.402 * r + 0.114 * 1.772 * b) / 0.587, Y + 1.772 * b];
      const [R2, G2, B2] = [0, 3, 6].map((i) => (m[i] * rgb[0] + m[i + 1] * rgb[1] + m[i + 2] * rgb[2]) / 128), Y2 = 0.299 * R2 + 0.587 * G2 + 0.114 * B2;
      out[o] = clip(Y2); out[o + 1] = clip(128 + (x & 1 ? (R2 - Y2) / 1.402 : (B2 - Y2) / 1.772));
    }
    return out;
  };
  const cruns = u.colour_runs, mruns = u.matrix_runs, PLUS5 = [173, -38, -7, -19, 154, -7, -19, -38, 185], results = [];
  for (const [name, tone, m, over = {}] of [['Black & White', TONE.bw, ONE], ['Sepia', TONE.sepia, ONE], ['Saturation 0', null, ONE], ['Saturation +5', null, PLUS5], ['Saturation -5', null, [83, 38, 7, 19, 102, 7, 19, 38, 71]],
    ['Saturation +5 with the last Sepia\'s pair left in the control that is off', null, PLUS5, { 0x10cc: TONE.sepia, 0x10d0: TONE.sepia, 0x10d4: TONE.sepia }]]) {
    bus.write(KDST, new Uint8Array(KDP * CH).fill(0x5a));
    t0 = clock.t;
    colour({ tone, m, over });
    mgo();
    const running = u.busy() && !intc.high(irq);
    clock.advance(t0 + RUN_NS);
    const got = mem(KDST, KDP * CH), want = wantColour(tone, m), last = u.last();
    let wrong = 0, spilled = 0, far = 0;
    for (let i = 0; i < got.length; i++) { const x = i % KDP, o = Math.floor(i / KDP) * 2 * CW + x; if (x >= 2 * CW) { if (got[i] !== 0x5a) spilled++; } else if (got[i] !== want[o]) { wrong++; far = Math.max(far, Math.abs(got[i] - want[o])); } }
    ok(running && !u.busy() && wrong === 0 && spilled === 0 && last.colour === true && last.src === KSRC && last.dst === KDST && rd(0xb47c) === 1 && rd(0x120) === 0x100000 && intc.high(irq),
      `the colour program, ${name}: the ${CW} x ${CH} pairs are the test's own (${wrong} bytes differ, by ${far} at most, ${spilled} beside them), the memory program's end; ${JSON.stringify({ tint: last.tint, matrix: last.matrix })}`);
    results.push(got.join());
    ack(); end();
  }
  ok(new Set(results).size === 5 && results[5] === results[3] && u.colour_runs === cruns + 6 && u.matrix_runs === mruns + 3 && u.texture_runs === truns + 3, `the colour program: six runs, three with a matrix, five different pictures (${new Set(results).size})`);
  // controls: any stage that is not off, a table's segment copied to the page, other chain or input words, the pair's
  // words apart, a value of no whole 8 bits, a matrix that moves grey, a matrix with a tone, a scale, a word unwritten
  for (const [name, re, q] of [['the gamma tables on (O+0 bit 20 clear)', /stage words \+0x1080 0x01013104/, { over: { 0x1080: 0x1013104 } }], ['the tone step on', /stage words \+0x1084/, { over: { 0x1084: 0 } }],
    ['a six-axis word', /stage words \+0x1104 0x00050003/, { over: { 0x1104: 0x50003 } }], ['the second matrix changed', /stage words \+0x10ec/, { over: { 0x10ec: 0x2100 } }],
    ['an HSL record copied', /stage words \+0x13c4/, { extra: [[0x13c4, 0]] }], ['another chain', /input unit and chain \+0xcf0/, { over: { 0xcf0: 0xe } }], ['the input code 0', /input unit and chain \+0x47c/, { over: { 0x47c: 0 } }],
    ['the three pairs apart', /chroma control/, { tone: TONE.bw, over: { 0x10d4: TONE.sepia } }], ['a pair of no whole 8-bit value', /chroma control/, { tone: 0x02010200 }],
    ['a matrix whose rows do not make 128', /rows do not add up/, { m: [130, 0, 0, 0, 128, 0, 0, 0, 128] }], ['a matrix with a tone', /together with the chroma control/, { tone: TONE.sepia, m: PLUS5 }],
    ['a scale', /a scale is not modelled/, { over: { [P.dst_size]: CH << 16 | (CW - 2), [P.dst_last]: (CH - 1) << 16 | (CW - 3) } }], ['a word left unwritten', /colour program's \+0x10c8 not written/, { skip: [0x10c8] }],
    ['the image format 4101', /format word 0x01000004/, { over: { [P.format]: 0x1000004 } }]]) {
    colour(q);
    ok(refused(re, mgo), `the colour program: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }
  ok(u.colour_runs === cruns + 6, `none of the refused colour programs ran (${u.colour_runs - cruns - 6})`);

  // ---- the full-size decode and the memory program with the prefilter (docs/hle-gaps/4.3.md 4.3.38), as OK in
  // playback runs them under camapp 3: the decode's words without the map's and the prefilter's (A 0x80001), the
  // destination the source's size in MM's bank 0x22, the codec's work in bank 0x5a (src/fw/board.mjs play_banks);
  // then A 0x80301 scaling that picture from memory with the prefilter
  const FWORK = 0xC620F400, FDST = 0xCFBD5400, FPITCH = 192, mapPf = [P.cx, P.cy, P.ccx, P.ccy, P.ax, P.ay, P.axy, P.ayx, P.cax, P.cay,
    P.pf, P.pfx, P.pfx2, P.pfy, P.pfy2, P.pf_b, P.pfx_b, P.pfx2_b, P.pfy_b, P.pfy2_b];
  ok(bus.span(FWORK, 0x99C6000) && bus.span(FDST, 4 * 0x99C6000) && !bus.dram(FDST), 'om1.bus backs MM\'s banks 0x5a and 0x22 (the board\'s play_banks), outside its DRAM');
  bus.write(SRC, ac);
  const fpic = refDecode(ac), fq = { pic: fpic, stream: SRC, w, h, dw: w, dh: h, dst: FDST, pitch: FPITCH, work: FWORK, taps: null };
  const fmasks = [0x80001, 0x100001, 0x107];
  const FWP = Math.ceil(w / 64) * 128, wsent = new Uint8Array(FWP * h).fill(0x5a), fsent = new Uint8Array(FPITCH * 2 * h + 64).fill(0x5a);
  bus.write(FWORK, wsent); bus.write(FDST - 32, fsent);
  t0 = clock.t;
  const fe = request(fq, {}, { masks: fmasks, skip: mapPf });
  go(); clock.advance(t0 + RUN_NS);
  {
    const got = mem(FDST - 32, fsent.length), rowb = 2 * w;
    let wrong = 0, spilled = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < rowb; x++) if (got[32 + y * 2 * FPITCH + x] !== fe.out[y * rowb + x]) wrong++;
    for (let i = 0; i < got.length; i++) { const o = i - 32, inside = o >= 0 && o % (2 * FPITCH) < rowb && Math.floor(o / (2 * FPITCH)) < h; if (!inside && got[i] !== 0x5a) spilled++; }
    const [cy, cb, cr] = fpic.components, last = u.last();
    // the codec's picture in the work buffer too, as the view decode's (A-IMGPIPE-5; docs/hle-gaps/4.8.md 4.8.40)
    const buf = mem(FWORK, wsent.length), off = buf.reduce((n, b, i) => {
      const y = Math.floor(i / FWP), k = i % FWP, x = k >> 1;
      return n + (b !== (k >= 2 * w ? 0x5a : k & 1 ? (x & 1 ? cr : cb).samples[y * cb.width + (x >> 1)] : cy.samples[y * cy.width + x]));
    }, 0);
    ok(wrong === 0 && spilled === 0 && fe.out.every((b, i) => i & 1 || b === cy.samples[i >> 1]) && last.full === true && last.work === FWORK && last.dst === FDST && last.dst_width === w
      && off === 0 && rd(0x120) === 0x100000 && intc.high(irq),
      `the full-size decode: after RUN_NS the codec's ${w} x ${h} picture is at the destination 1:1 as 3074 pairs (${wrong} bytes differ, ${spilled} beside them), and in the work buffer (A-IMGPIPE-5: ${off} bytes differ), the decode's end raised`);
  }
  ack(); end();
  for (const [name, re, over] of [['a destination of another size', /full-size decode's destination/, { [P.dst_size]: (h << 16) | (w - 2), [P.dst_last]: ((h - 1) << 16) | (w - 3) }],
    ['the destination\'s centres another\'s', /full-size decode's centres/, { [P.dcx]: -((w - 3) << 11) }],
    ['a work buffer on the lab\'s DRAM', /work buffer .* on the lab's DRAM/, { [P.work]: 0xA0200000 >>> 4, [P.src]: 0xA0200000 >>> 4 }]]) {
    request(fq, over, { masks: fmasks, skip: mapPf });
    ok(refused(re, go), `the full-size decode: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }
  // the memory program with the prefilter: the full-size picture at FDST to 80 x 48 (a ratio of 2: the library's row
  // [64, 34, -2] on both axes)
  const [pdw, pdh] = [80, 48], ptaps = TAPS[2048], pe = expectedView(fpic, pdw, pdh, ptaps), ppitch = 128;
  const pmem = (over = {}, { skip = [] } = {}) => {
    wr(0x2d8, 0x400101); wr(0x2e8, 0x400000); wr(0x2e0, 0); wr(0x2f4, 0x200002a); wr(0x2f8, 0x2611); rd(0x2f8);
    wr(0x004, 0x80301); wr(0x014, 0x100001); wr(0x01c, 0); wr(0x2b4, rd(0x2b4)); wr(0x248, 0x594266); wr(0x250, 0x80301); wr(0x260, 0x100001); wr(0x268, 0);
    const tw = [(ptaps[1] << 16 | ptaps[0]) >>> 0, ptaps[2] & 0xffff];
    const words = { 0x46c: (FPITCH / 64) << 3, 0x470: 0x10000, 0x474: 0x76543210, 0x478: 0, 0x47c: 4, 0x480: 1, 0x484: 0x10000,
      [P.cx]: (w - 1) << 3, [P.cy]: (h - 1) << 3, [P.ccx]: (w - 1) << 3, [P.ccy]: (h - 1) << 3, [P.ax]: pe.ax, [P.ay]: pe.ay, [P.axy]: 0, [P.ayx]: 0, [P.cax]: pe.ax, [P.cay]: pe.ay,
      [P.pf]: 0x503, [P.pfx]: tw[0], [P.pfx2]: tw[1], [P.pfy]: tw[0], [P.pfy2]: tw[1], [P.pf_b]: 0x503, [P.pfx_b]: tw[0], [P.pfx2_b]: tw[1], [P.pfy_b]: tw[0], [P.pfy2_b]: tw[1],
      [P.format]: 0x1000002, [P.pitch]: Math.ceil(ppitch / 64) << 3, 0xb478: 0x1a40003, 0xb47c: 0, [P.x0]: Math.trunc((pe.ax * -(pdw - 1)) / 2), [P.y0]: Math.trunc((pe.ay * -(pdh - 1)) / 2),
      [P.src_size]: h << 16 | w, [P.src]: FDST >>> 4, 0xb554: (FPITCH * h) >>> 4, [P.dst]: MDST >>> 4, [P.dst_x]: 0, [P.dcx]: -((pdw - 1) << 11), [P.dcy]: -((pdh - 1) << 11),
      [P.dst_size]: pdh << 16 | pdw, [P.dst_last]: (pdh - 1) << 16 | (pdw - 1), 0xb470: 0x47f, ...over };
    for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v);
    wr(0x034, 0x100001); wr(0x03c, 0); wr(0x0cc, 0); wr(0x024, 0x80000); wr(0x220, 1); wr(0x13c, 0x100000); wr(0x140, 0); wr(0x0e8, 0x100000);
  };
  const psent = new Uint8Array(ppitch * 2 * pdh + 64).fill(0x5a);
  bus.write(MDST - 32, psent);
  t0 = clock.t;
  pmem(); mgo(); clock.advance(t0 + RUN_NS);
  {
    const got = mem(MDST - 32, psent.length), rowb = 2 * pdw;
    let wrong = 0, spilled = 0;
    for (let y = 0; y < pdh; y++) for (let x = 0; x < rowb; x++) if (got[32 + y * 2 * ppitch + x] !== pe.out[y * rowb + x]) wrong++;
    for (let i = 0; i < got.length; i++) { const o = i - 32, inside = o >= 0 && o % (2 * ppitch) < rowb && Math.floor(o / (2 * ppitch)) < pdh; if (!inside && got[i] !== 0x5a) spilled++; }
    const last = u.last();
    ok(wrong === 0 && spilled === 0 && last.memory === true && last.src === FDST && JSON.stringify(last.taps) === JSON.stringify([ptaps, ptaps]) && rd(0x120) === 0x100000,
      `the memory program with the prefilter: the ${w} x ${h} picture at ${pdw} x ${pdh}, the test's own prefilter and interpolation (${wrong} bytes differ, ${spilled} beside them)`);
  }
  ack(); end();
  // pictures of an odd size through both (A-IMGPIPE-21, docs/hle-gaps/4.8.md 4.8.43), as playback's enlarged view and OK
  // run them (X): the view decode told of the even size leaves the whole stream's picture in its work buffer, the last
  // pair's second Y the last column's, and the memory program reads it with the last row (the control: of the words' rows
  // alone); reduced by 4, its map is the 159 columns' own, 39 blocks of the buffer's 40
  {
    const kept = mem(FDST, 2 * FPITCH * h), OW = 159, OH = 95, st = encodeJpeg(OW, OH, picture(OW, OH), [2, 2], 3), d = rows420(refDecode(st)), [Y, B, R] = d.components;
    const cut = { ...d, width: OW - 1, height: OH - 1, components: d.components.map((c, i) => { const cw = i ? 79 : 158; return { ...c, width: cw, height: OH - 1, samples: Uint8Array.from({ length: cw * (OH - 1) }, (_, k) => c.samples[Math.floor(k / cw) * c.width + k % cw]) }; }) };
    bus.write(SRC, st); bus.write(WORK, new Uint8Array(2 * FPITCH * OH).fill(0x5a));
    t0 = clock.t;
    request({ ...q0, pic: cut, v: 2, w: OW - 1, h: OH - 1 }); go(); clock.advance(t0 + RUN_NS); ack(); end();
    const pairs = mem(WORK, 2 * FPITCH * OH);
    let wrong = 0;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW + 1; x++) {
      const o = 2 * (y * FPITCH + x);
      if (pairs[o] !== Y.samples[y * OW + Math.min(x, OW - 1)] || pairs[o + 1] !== (x & 1 ? R : B).samples[y * B.width + (x >> 1)]) wrong++;
    }
    ok(wrong === 0, `a ${OW} x ${OH} picture asked for as ${OW - 1} x ${OH - 1}: the work buffer holds the stream's ${OH} rows in whole pairs (${wrong} pixels differ)`);
    const wide = { ...d, width: OW + 1, components: d.components.map((c, i) => (i ? c : { ...c, width: OW + 1, samples: Uint8Array.from({ length: (OW + 1) * OH }, (_, k) => c.samples[Math.floor(k / (OW + 1)) * OW + Math.min(k % (OW + 1), OW - 1)]) })) };
    const size = { [P.src_size]: OH << 16 | OW + 1, 0xb554: (FPITCH * OH) >>> 4 }, both = (x, y, e) => ({ [P.cx]: x, [P.ccx]: x, [P.cy]: y, [P.ccy]: y, [P.ax]: e.ax, [P.cax]: e.ax, [P.ay]: e.ay, [P.cay]: e.ay,
      [P.x0]: Math.trunc((e.ax * -(pdw - 1)) / 2), [P.y0]: Math.trunc((e.ay * -(pdh - 1)) / 2) });
    const differ = (e, dw = pdw, dh = pdh) => { const got = mem(MDST, ppitch * 2 * dh); let n = 0; for (let y = 0; y < dh; y++) for (let x = 0; x < 2 * dw; x++) if (got[y * 2 * ppitch + x] !== e.out[y * 2 * dw + x]) n++; return n; };
    const eo = expectedView(wide, pdw, pdh, ptaps), hole = expectedView({ ...wide, components: wide.components.map((c) => ({ ...c, samples: c.samples.map((v, k) => (k >= c.width * (OH - 1) ? 0 : v)) })) }, pdw, pdh, ptaps);
    t0 = clock.t;
    pmem({ ...size, ...both(OW << 3, (OH - 1) << 3, eo) }); mgo(); clock.advance(t0 + RUN_NS); ack(); end();
    const n = differ(eo), c0 = differ(hole);
    ok(n === 0 && c0 > 0, `the memory program over that work buffer: ${OW + 1} x ${OH} at ${pdw} x ${pdh}, the last row the picture's (${n} bytes differ; from a view of an unwritten last row ${c0})`);
    // (taps that change nothing)
    const pre = { 0x014: 0x101001, 0xf00: 0x303, 0xce8: 1, 0xcd8: 0xd1a00, 0xd00: 1, 0xd04: 0, 0xb4dc: 0x1a01, [P.pfx]: 128, [P.pfx2]: 0, [P.pfy]: 128, [P.pfy2]: 0, [P.pfx_b]: 128, [P.pfx2_b]: 0, [P.pfy_b]: 128, [P.pfy2_b]: 0 };
    const er = expectedView(d, pdw, pdh, null, [3, 3]);
    t0 = clock.t;
    pmem({ ...size, ...pre, ...both(38 << 3, 22 << 3, er) }); mgo(); clock.advance(t0 + RUN_NS); ack(); end();
    ok(differ(er) === 0 && JSON.stringify(u.last().reduced) === '[40,23]', `reduced by 4 with the centre of 39 columns: the test's own view of the 159 columns' 39 blocks (${differ(er)} bytes differ)`);
    pmem({ ...size, ...pre, ...both(37 << 3, 22 << 3, er) });
    ok(refused(/are not the source's and the destination's/, mgo), `the centre of 38 columns is refused: ${said.slice(said.indexOf('('))}`);
    // the full-size decode of an odd height: the size names the last row, the last pixel's word does not (X)
    const s160 = encodeJpeg(w, OH, picture(w, OH), [2, 1], 3), p160 = refDecode(s160), fo160 = { ...fq, pic: p160, h: OH, dh: OH };
    bus.write(SRC, s160); bus.write(FDST, new Uint8Array(2 * FPITCH * OH).fill(0x5a));
    t0 = clock.t;
    const ef = request(fo160, { [P.dst_last]: (OH - 2) << 16 | (w - 1) }, { masks: fmasks, skip: mapPf }); go(); clock.advance(t0 + RUN_NS); ack(); end();
    const got = mem(FDST, 2 * FPITCH * OH);
    let bad = 0;
    for (let y = 0; y < OH; y++) for (let x = 0; x < 2 * w; x++) if (got[2 * y * FPITCH + x] !== ef.out[2 * y * w + x]) bad++;
    ok(bad === 0 && u.last().full === true && u.last().dst_height === OH, `the full-size decode of ${w} x ${OH} whose last pixel is row ${OH - 2}: all ${OH} rows (${bad} bytes differ)`);
    request(fo160, { [P.dst_last]: (OH - 3) << 16 | (w - 1) }, { masks: fmasks, skip: mapPf });
    ok(refused(/full-size decode's destination/, go), `the full-size decode of ${w} x ${OH} whose last pixel is row ${OH - 3} is refused: ${said.slice(said.indexOf('('))}`);
    bus.write(SRC, ac); bus.write(FDST, kept);
  }
  pmem({}, { skip: [P.pfy2_b] });
  ok(refused(/\+0x2e8c not written/, mgo), `the memory program with the prefilter: a prefilter word not written since the last run is refused: ${said.slice(said.indexOf('('))}`);
  pmem({ [P.pfx]: 0x220045, [P.pfx_b]: 0x220045 });
  ok(refused(/do not make 128/, mgo), `the memory program with the prefilter: taps that do not make 128 are refused: ${said.slice(said.indexOf('('))}`);
  // the memory program from a part of its source into a destination's x (docs/hle-gaps/4.8.md 4.8.37; X: the index
  // view's page to its plane): a request for 80 x 48 pixels around (90, 50) of the picture at FDST, its centre (2c - 1)
  // * 8, with the source's address and size still the whole picture's, to 60 x 36 at x 8, without the prefilter: the
  // test's own interpolation of the picture cut to that part; controls: the centre one pixel on gives other bytes, the
  // prefilter on a part and a part that leaves the picture are refused
  {
    const [qw, qh, cx, cy, tw2, th2, x] = [80, 48, 90, 50, 60, 36, 8], x0 = cx - qw / 2, y0 = cy - qh / 2;
    const cut = { width: qw, height: qh, components: fpic.components.map((c) => {
      const h2 = c.width === w ? 1 : 2, cw = qw / h2, o = new Uint8Array(cw * qh);
      for (let j = 0; j < qh; j++) for (let i = 0; i < cw; i++) o[j * cw + i] = c.samples[(y0 + j) * c.width + x0 / h2 + i];
      return { ...c, samples: o, width: cw, height: qh };
    }) };
    const e = expectedView(cut, tw2, th2, null);
    const words = (c, d) => ({ [P.cx]: (2 * c - 1) * 8, [P.cy]: (2 * d - 1) * 8, [P.ccx]: (2 * c - 1) * 8, [P.ccy]: (2 * d - 1) * 8, [P.ax]: e.ax, [P.ay]: e.ay, [P.cax]: e.ax, [P.cay]: e.ay,
      [P.x0]: Math.trunc((e.ax * -(tw2 - 1)) / 2), [P.y0]: Math.trunc((e.ay * -(th2 - 1)) / 2), [P.dcx]: -((tw2 - 1) << 11), [P.dcy]: -((th2 - 1) << 11),
      [P.dst_size]: th2 << 16 | tw2, [P.dst_last]: (th2 - 1) << 16 | (tw2 - 1), [P.dst_x]: x });
    const plain = () => { wr(0x004, 0x80201); wr(0x250, 0x80201); };
    const part = (c, d) => {
      bus.write(MDST - 32, psent);
      const t1 = clock.t;
      pmem(words(c, d)); plain(); mgo(); clock.advance(t1 + RUN_NS);
      const got = mem(MDST - 32, psent.length);
      let wrong = 0, spilled = 0;
      for (let i = 0; i < got.length; i++) {
        const o = i - 32 - 2 * x, r = Math.floor(o / (2 * ppitch)), k = o - r * 2 * ppitch;
        if (r >= 0 && r < th2 && k < 2 * tw2) { if (got[i] !== e.out[r * 2 * tw2 + k]) wrong++; } else if (got[i] !== 0x5a) spilled++;
      }
      ack(); end();
      return { wrong, spilled, last: u.last() };
    };
    const n0 = u.part_runs, at = part(cx, cy), on = part(cx + 1, cy);
    ok(at.wrong === 0 && at.spilled === 0 && at.last.part === true && at.last.dst === MDST + 2 * x && at.last.dst_x === x && at.last.width === w && u.part_runs === n0 + 2 && on.wrong > 0,
      `the memory program from a part of its source: ${qw} x ${qh} around (${cx}, ${cy}) at ${tw2} x ${th2} from pixel ${x} (${at.wrong} bytes differ, ${at.spilled} beside them; the centre one pixel on ${on.wrong})`);
    // with the prefilter (docs/hle-gaps/4.8.md 4.8.40; X: the enlarged view of a picture above twice the view's size), in
    // the picture's middle and at its corners: it runs over the whole source; control: the part cut out first, its edge
    // samples repeated, gives other bytes
    for (const [c, d] of [[cx, cy], [qw / 2, qh / 2], [w - qw / 2, h - qh / 2]]) {
      const pw = expectedView(fpic, tw2, th2, ptaps, null, false, { w: qw, h: qh, cx: c, cy: d }).out, cw = expectedView(cut, tw2, th2, ptaps).out, t1 = clock.t;
      bus.write(MDST - 32, psent);
      pmem(words(c, d)); mgo(); clock.advance(t1 + RUN_NS);
      const got = mem(MDST + 2 * x, 2 * ppitch * th2);
      let wrong = 0, apart = 0;
      for (let j = 0; j < th2; j++) for (let k = 0; k < 2 * tw2; k++) { if (got[j * 2 * ppitch + k] !== pw[j * 2 * tw2 + k]) wrong++; if (pw[j * 2 * tw2 + k] !== cw[j * 2 * tw2 + k]) apart++; }
      ok(wrong === 0 && apart > 0 && u.last().part === true && JSON.stringify(u.last().taps) === JSON.stringify([ptaps, ptaps]),
        `the memory program from a part of its source around (${c}, ${d}) with the prefilter: the picture prefiltered whole, then the part (${wrong} bytes differ; ${apart} from ${c === cx ? 'the part cut out first' : 'the middle\'s'})`);
      ack(); end();
    }
    pmem(words(20, cy)); plain();
    ok(refused(/leaves the source's/, mgo), `the memory program from a part of its source: a part outside the picture is refused: ${said.slice(said.indexOf('('))}`);
  }
  // the output's directions (docs/hle-gaps/4.8.md 4.8.41; X: the playback wizard's Rotate): +0x8c4 1, 2 and 3 with the
  // start address where the library's packing puts it (0x5047f15d..0x5047f225), to 80 x 48 and, with ends that are no
  // multiple of 16 pixels and an x, to 60 x 36 at x 8, and the program without the map (A 0x80001: 80 x 48 of the
  // 160 x 96 buffer, 1:1). Expected: the test's own quarter turns, applied one after another to the straight run's
  // pixels, each with its pair's chroma. Controls: the direction 0 at the same addresses' upright corner gives other
  // bytes, and a fourth direction, the mirror bit, a turn in 3079 and a copy larger than its source are refused
  {
    const pixels = (out, dw, dh) => Array.from({ length: dh }, (_, y) => Array.from({ length: dw }, (_, x) => { const o = 2 * (y * dw + x), p = 2 * (y * dw + (x & ~1)); return [out[o], out[p + 1], out[p + 3]]; }));
    const quarter = (g) => g[0].map((_, x) => g.map((row) => row[x]).reverse());                       // clockwise
    const turned = (out, dw, dh, dir) => { let g = pixels(out, dw, dh); for (let k = { 0: 0, 1: 1, 3: 2, 2: 3 }[dir]; k > 0; k--) g = quarter(g); return g; };
    const fits = { 80: pe.out, 60: expectedView(fpic, 60, 36, null).out };
    const copied = new Uint8Array(2 * 80 * 48);
    for (let y = 0; y < 48; y++) for (let x = 0; x < 80; x++) {
      const [cy, cb, cr] = fpic.components, o = 2 * (y * 80 + x);
      copied[o] = cy.samples[y * cy.width + x]; copied[o + 1] = (x & 1 ? cr : cb).samples[y * cb.width + (x >> 1)];
    }
    const TROW = 256, tsent = new Uint8Array(TROW * 96 + 64).fill(0x5a);
    const run = (dir, dw, dh, x, copy, over = {}) => {
      const e = expectedView(fpic, dw, dh, dw === 80 ? ptaps : null), [tw, th] = dir === 1 || dir === 2 ? [dh, dw] : [dw, dh];
      const start = dir === 1 ? (tw >> 4) * 32 : dir === 2 ? (th - 1) * TROW : dir === 3 ? (th - 1) * TROW + ((x + tw) >> 4) * 32 : 0;
      bus.write(MDST - 32, tsent);
      const t1 = clock.t, skip = copy ? [P.cx, P.cy, P.ccx, P.ccy, P.ax, P.ay, P.axy, P.ayx, P.cax, P.cay, P.pf, P.pfx, P.pfx2, P.pfy, P.pfy2, P.pf_b, P.pfx_b, P.pfx2_b, P.pfy_b, P.pfy2_b] : [];
      pmem({ [P.ax]: e.ax, [P.ay]: e.ay, [P.cax]: e.ax, [P.cay]: e.ay, [P.x0]: Math.trunc((e.ax * -(dw - 1)) / 2), [P.y0]: Math.trunc((e.ay * -(dh - 1)) / 2), [P.dcx]: -((dw - 1) << 11), [P.dcy]: -((dh - 1) << 11),
        [P.dst_size]: dh << 16 | dw, [P.dst_last]: (dh - 1) << 16 | (dw - 1), [P.dst_x]: x, [P.dst]: (MDST + start) >>> 4, [TURN.dir]: dir, [TURN.mirror]: 0, ...over }, { skip });
      if (copy || dw !== 80) { const a = copy ? 0x80001 : 0x80201; wr(0x004, a); wr(0x250, a); }
      return { t1, tw, th };
    };
    const check = (dir, dw, dh, x, copy) => {
      const { t1, tw, th } = run(dir, dw, dh, x, copy);
      mgo(); clock.advance(t1 + RUN_NS);
      const got = mem(MDST - 32, tsent.length), src = copy ? copied : fits[dw], want = turned(src, dw, dh, dir), straight = pixels(src, dw, dh), last = u.last();
      let wrong = 0, spilled = 0, plain = 0;
      for (let i = 0; i < got.length; i++) {
        const o = i - 32 - 2 * x, r = Math.floor(o / TROW), k = o - r * TROW, c = k >> 1;
        if (r < 0 || r >= th || c >= tw) { if (got[i] !== 0x5a) spilled++; continue; }
        const part = k & 1 ? (c & 1 ? 2 : 1) : 0;
        if (got[i] !== want[r][c & ~(k & 1)][part]) wrong++;
        if (got[i] !== straight[r]?.[c & ~(k & 1)]?.[part]) plain++;
      }
      ack(); end();
      ok(wrong === 0 && spilled === 0 && plain > 0 && last.turn === dir && last.dst === MDST + 2 * x && last.dst_width === tw && last.dst_height === th && !!last.full === !!copy,
        `the output's direction ${dir}${copy ? ', without the map' : ''}: ${dw} x ${dh} as ${tw} x ${th} from pixel ${x}, the test's own turns (${wrong} bytes differ, ${spilled} beside them; ${plain} from the upright picture's)`);
    };
    const [n16, n17] = [u.turned_runs, u.rounded_runs];
    for (const dir of [1, 2, 3]) { check(dir, 80, 48, 0, false); check(dir, 60, 36, 8, false); check(dir, 80, 48, 0, true); }
    ok(u.turned_runs === n16 + 9 && u.rounded_runs === n17 + 2, `the turned runs are counted (${u.turned_runs - n16} of 9), those from an end rounded to 16 pixels apart (${u.rounded_runs - n17} of 2)`);
    for (const [name, re, dir, copy, over] of [['a fourth direction', /direction 0x00000004/, 2, false, { [TURN.dir]: 4 }], ['the mirror bit', /mirror 0x00000001/, 0, false, { [TURN.mirror]: 1 }],
      ['a turn into the image format 3079', /in the image format 3079/, 2, false, { [P.format]: 0x1000007 }],
      ['a copy larger than its source', /copy's destination .* against the source's/, 2, true, { [P.dst_size]: 200 << 16 | 80, [P.dst_last]: 199 << 16 | 79 }]]) {
      run(dir, 80, 48, 0, copy, over);
      ok(refused(re, mgo), `the output's direction: ${name} is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    wr(TURN.dir, 0); wr(TURN.mirror, 0);
  }
  // the same program into the image format 3079 (+0x8b8 0x1000007): the luma plane at MDST, rows of 128 bytes (+0x8ac
  // in units of 128 pixels), the chroma plane at +0xb574 << 4 with half the rows
  const ypitch = 128, CDST = MDST + ypitch * pdh + 256, fsent2 = new Uint8Array(CDST + ypitch * (pdh >> 1) + 32 - (MDST - 32)).fill(0x5a);
  bus.write(MDST - 32, fsent2);
  t0 = clock.t;
  pmem({ [P.format]: 0x1000007, [P.pitch]: (ypitch / 128) << 3, 0xb574: CDST >>> 4 }); mgo(); clock.advance(t0 + RUN_NS);
  {
    const got = mem(MDST - 32, fsent2.length), at = (a) => a - (MDST - 32);
    let wy = 0, wc = 0, spilled = 0;
    const inY = (i) => { const o = i - at(MDST); return o >= 0 && o % ypitch < pdw && Math.floor(o / ypitch) < pdh; };
    const inC = (i) => { const o = i - at(CDST); return o >= 0 && o % ypitch < pdw && Math.floor(o / ypitch) < pdh >> 1; };
    for (let y = 0; y < pdh; y++) for (let x = 0; x < pdw; x++) if (got[at(MDST) + y * ypitch + x] !== pe.out[2 * (y * pdw + x)]) wy++;
    for (let y = 0; y < pdh >> 1; y++) for (let x = 0; x < pdw; x += 2) {
      const o = 2 * (2 * y * pdw + x), c = at(CDST) + y * ypitch + x;
      if (got[c] !== pe.out[o + 1] || got[c + 1] !== pe.out[o + 3]) wc++;
    }
    for (let i = 0; i < got.length; i++) if (!inY(i) && !inC(i) && got[i] !== 0x5a) spilled++;
    const last = u.last();
    ok(wy === 0 && wc === 0 && spilled === 0 && last.format === 3079 && last.dst === MDST && last.dst2 === CDST && last.pitch === ypitch && rd(0x120) === 0x100000,
      `the memory program into the image format 3079: the luma and the even rows' chroma pairs, the test's own computation (${wy} luma bytes, ${wc} chroma pairs differ, ${spilled} bytes beside them)`);
  }
  ack(); end();
  // with a destination's x (A-IMGPIPE-9; a time-lapse movie's 240, 4.8.62): both planes' rows as many bytes on, each byte
  // of the buffer that of the run above 8 bytes back; an odd one and one that leaves the pitch are refused
  {
    const at0 = mem(MDST - 32, fsent2.length), X = 8;
    bus.write(MDST - 32, fsent2);
    t0 = clock.t;
    pmem({ [P.format]: 0x1000007, [P.pitch]: (ypitch / 128) << 3, 0xb574: CDST >>> 4, [P.dst_x]: X }); mgo(); clock.advance(t0 + RUN_NS);
    const got = mem(MDST - 32, fsent2.length), last = u.last();
    let wrong = 0;
    for (let i = 0; i < got.length; i++) if (got[i] !== (i < X ? 0x5a : at0[i - X])) wrong++;
    ok(wrong === 0 && last.dst_x === X && last.dst === MDST + X && last.dst2 === CDST + X,
      `the image format 3079: a destination's x starts both planes' rows ${X} bytes on (${wrong} bytes differ)`);
    ack(); end();
    for (const [name, x, re] of [['an odd x', 7, /destination's x 0x00000007 in the image format 3079/], ['an x that leaves the pitch', ypitch - pdw + 2, /at a pitch of 128/]]) {
      pmem({ [P.format]: 0x1000007, [P.pitch]: (ypitch / 128) << 3, 0xb574: CDST >>> 4, [P.dst_x]: x });
      ok(refused(re, mgo), `the image format 3079: ${name} is refused: ${said.slice(said.indexOf('('))}`);
    }
  }
  pmem({ [P.format]: 0x1000007, [P.pitch]: (ypitch / 128) << 3 });
  ok(refused(/chroma plane \+0xb574 not written/, mgo), `the image format 3079: a go without its chroma plane's address is refused: ${said.slice(said.indexOf('('))}`);
  pmem({ [P.format]: 0x1000007, [P.pitch]: (ypitch / 128) << 3, 0xb574: (MDST + ypitch * 8) >>> 4 });
  ok(refused(/overlaps the luma plane/, mgo), `the image format 3079: a chroma plane inside the luma plane is refused: ${said.slice(said.indexOf('('))}`);
  // the same program into the image format 3076 (+0x8b8 0x1000001; docs/hle-gaps/4.8.md 4.8.45): the luma plane alone at
  // MDST, rows of 128 bytes, with +0x8c0 and +0xb574 0 as the set-up writes them (X). Controls: nothing else of the
  // buffer is written, the bytes differ from the 3074 rows' (which have the chroma between), and the refusals
  const LUMA = { [P.format]: 0x1000001, [P.pitch]: (ypitch / 128) << 3, 0x8c0: 0, 0xb574: 0 };
  {
    bus.write(MDST - 32, fsent2);
    const lumas = u.luma_runs, planars = u.planar_runs;
    t0 = clock.t;
    pmem(LUMA); mgo(); clock.advance(t0 + RUN_NS);
    const got = mem(MDST - 32, fsent2.length), last = u.last();
    let wrong = 0, spilled = 0, apart = 0;
    for (let i = 0; i < got.length; i++) {
      const o = i - 32, y = Math.floor(o / ypitch), x = o - y * ypitch;
      if (o < 0 || y >= pdh || x >= pdw) { if (got[i] !== 0x5a) spilled++; continue; }
      if (got[i] !== pe.out[2 * (y * pdw + x)]) wrong++;
      if (got[i] !== pe.out[2 * y * pdw + x]) apart++;
    }
    ok(wrong === 0 && spilled === 0 && apart > 0 && last.format === 3076 && last.dst === MDST && last.dst2 === undefined && last.pitch === ypitch && u.luma_runs === lumas + 1 && u.planar_runs === planars && rd(0x120) === 0x100000,
      `the memory program into the image format 3076: the luma of the test's own computation (${wrong} bytes differ, ${apart} from the 3074 rows'), nothing beside it (${spilled} bytes)`);
    ack(); end();
  }
  for (const [name, re, over] of [['an odd x', /destination's x 0x00000007 in the image format 3076/, { [P.dst_x]: 7 }], ['a turn', /in the image format 3076: only the turns/, { [TURN.dir]: 2 }],
    ['another subtype word +0x8c0', /luma plane's words \+0x8c0 0x00000001/, { 0x8c0: 1 }], ['a second address', /\+0xb574 0x098d4d80/, { 0xb574: MDST >>> 4 }], ['a pitch narrower than the row', /at a pitch of 0/, { [P.pitch]: 0 }]]) {
    pmem({ ...LUMA, [TURN.dir]: 0, ...over });
    ok(refused(re, mgo), `the image format 3076: ${name} is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }
  wr(TURN.dir, 0);
  // JPEG Edit's Shadow Adj, its requests 1 to 3 (4.8.55) with the driver's own words for a 1616 x 1080 picture (X, a
  // probe on E143): the block means of 16 and of 8 as the image format 4101 (A-IMGPIPE-23, A-IMGPIPE-24), and the first
  // scaled to 40 x 30 from 4101. The expected cells are the test's own: the means of its frame's samples, then its
  // own filter and interpolation. Controls: the cut taken from the first row, and each block's first sample, differ
  {
    const [SW, SH, SP] = [1616, 1080, 3328], SSRC = 0xD0BD5400, luma = (x, y) => (x * 5 + y * 3 + (x >> 4) * (y >> 4) * 7) & 0xff, chr = (x, y, k) => (k ? 40 + ((x >> 1) + 3 * y) % 170 : 220 - ((x >> 1) * 3 + y) % 180);
    const src = new Uint8Array(SP * SH).fill(0x33);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { src[y * SP + 2 * x] = luma(x, y); src[y * SP + 2 * x + 1] = chr(x, y, x & 1); }
    bus.write(SSRC, src);
    const head = (a, b) => { wr(0x004, a); wr(0x014, b); wr(0x01c, 0); };
    const tail = () => { for (const [o, v] of [[0x034, 0x100001], [0x03c, 0], [0x0cc, 0], [0x024, 0x80000], [0x220, 1], [0x13c, 0x100000], [0x140, 0], [0x0e8, 0x100000]]) wr(o, v); };
    const put = (words, skip) => { for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v >>> 0); };
    const OUTW = { [P.dst_x]: 0, 0xb470: 0x47f, 0xb478: 0x1a40003, [P.format]: 0x1000004, [P.axy]: 0, [P.ayx]: 0, 0x474: 0x76543210, 0x480: 1, 0x484: 0x10000 };
    const means = ({ code, cells, rows, dst, pitch }, over = {}, skip = []) => {
      head(0x80201, 0x101001);
      put({ ...OUTW, 0x46c: 0xd0, 0x470: 0x10000, 0x47c: 4, 0xce8: 0xf, 0xcd8: 0xe010000, 0xcf0: 0x1a, 0xd00: 1, 0xd04: 0, 0xf00: code, 0xb4dc: 0x207, 0xb4e0: 0x81, 0xb4b8: 0x1001, 0xb70c: 0x10, 0xb768: 1,
        [P.cx]: 0x3278, [P.cy]: 0x21b8, [P.ccx]: 0x3278, [P.ccy]: 0x21b8, [P.ax]: 0x1000, [P.ay]: 0x1000, [P.cax]: 0x1000, [P.cay]: 0x1000, [P.x0]: 0xffcd8800, [P.y0]: -((rows - 1) << 11),
        [P.src_size]: 0x4380650, [P.src]: SSRC >>> 4, 0xb554: 0x1b6c0, [P.dst]: dst >>> 4, [P.dcx]: 0xffcd8800, [P.dcy]: -((rows - 1) << 11), [P.dst_size]: rows << 16 | SW, [P.dst_last]: (rows - 1) << 16 | (SW - 1),
        0xb5b8: cells, [P.pitch]: pitch, ...over }, skip);
      tail();
    };
    const R1 = { code: 0xf0f, cells: 0x430065, rows: 1072, dst: 0x08000000, pitch: 0x20 }, R3 = { code: 0x707, cells: 0x8700ca, rows: 1080, dst: 0x0800a400, pitch: 0x38 };
    const cellsOf = (n, cw, ch, top, first) => {
      const out = new Uint8Array(4 * cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const sum = [0, 0, 0], at = [x * n, top + y * n];
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { sum[0] += luma(at[0] + i, at[1] + j); if (!(i & 1)) for (const k of [0, 1]) sum[1 + k] += chr(at[0] + i + k, at[1] + j, k); }
        for (let k = 0; k < 3; k++) out[4 * (y * cw + x) + k] = first ? (k ? chr(at[0] + k - 1, at[1], k - 1) : luma(...at)) : Math.round(sum[k] / (k ? n * n / 2 : n * n));
      }
      return out;
    };
    // a 4101 picture in memory against the wanted cells: [cells that differ, bytes beside the rows that changed]
    const against = (dst, pitch, cw, ch, want) => {
      const got = mem(dst, pitch * ch); let wrong = 0, spilled = 0;
      for (let y = 0; y < ch; y++) for (let i = 0; i < pitch; i++) { const v = got[y * pitch + i]; if (i >= 4 * cw) { if (v !== 0x5a) spilled++; } else if (v !== want[y * 4 * cw + i]) wrong++; }
      return [wrong, spilled];
    };
    const differ = (a, b) => a.reduce((t, v, i) => t + (v !== b[i]), 0), n0 = u.means_runs, c0 = u.cells_runs;
    const run1 = () => { const t = clock.t; mgo(); const early = u.busy() && !intc.high(irq); clock.advance(t + RUN_NS); const done = early && !u.busy() && rd(0x120) === 0x100000 && intc.high(irq); ack(); end(); return done; };
    let coarse = null;
    for (const [name, q, n, cw, ch, bytes, top] of [['request 1', R1, 16, 101, 67, 512, 4], ['request 3', R3, 8, 202, 135, 896, 0]]) {
      bus.write(q.dst, new Uint8Array(bytes * ch).fill(0x5a));
      means(q);
      const done = run1(), want = cellsOf(n, cw, ch, top), [wrong, spilled] = against(q.dst, bytes, cw, ch, want), last = u.last();
      if (n === 16) coarse = want;
      ok(done && wrong === 0 && spilled === 0 && last.means === n && last.dst_width === cw && last.dst_height === ch && last.pitch === bytes && last.from[1] === top * 4096,
        `Shadow Adj, ${name}: ${SW} x ${SH} to ${cw} x ${ch} cells of the image format 4101, the test's own block means of ${n} (${wrong} bytes differ, ${spilled} beside them), from row ${last.from?.[1] / 4096}`);
      ok(differ(want, cellsOf(n, cw, ch, top, true)) > want.length / 2 && (top === 0 || differ(want, cellsOf(n, cw, ch, 0)) > want.length / 2), `control: the first samples${top ? ' and a cut from the first row' : ''} are other cells`);
    }
    // request 2: the 101 x 67 picture, which lies at the first request's place, to 40 x 30
    const CELLW = { ...OUTW, 0x46c: 0x20, 0x470: 0, 0x47c: 2, 0xb554: 0, [P.cx]: 0x318, [P.cy]: 0x208, [P.ccx]: 0x318, [P.ccy]: 0x208, [P.ax]: 0x2906, [P.ay]: 0x2469, [P.cax]: 0x2906, [P.cay]: 0x2469, [P.x0]: 0xfffce00b, [P.y0]: 0xfffdf00e,
      [P.pf]: 0x503, [P.pfx]: 0x210032, [P.pfx2]: 6, [P.pfy]: 0x210038, [P.pfy2]: 3, [P.pf_b]: 0x503, [P.pfx_b]: 0x210032, [P.pfx2_b]: 6, [P.pfy_b]: 0x210038, [P.pfy2_b]: 3,
      [P.src_size]: 0x430065, [P.src]: 0x800000, [P.dst]: 0x800860, [P.dcx]: 0xfffec800, [P.dcy]: 0xffff1800, [P.dst_size]: 0x1e0028, [P.dst_last]: 0x1d0027, [P.pitch]: 0x10 };
    const scaled = (over = {}, skip = [], a = 0x80301) => { head(a, 0x100001); put({ ...CELLW, ...over }, skip); tail(); };
    const own = (() => {
      const [cw, ch] = [101, 67], sat = (v, n) => Math.min(n - 1, Math.max(0, v)), out = new Uint8Array(4 * 40 * 30);
      for (let k = 0; k < 3; k++) {
        const s = (x, y) => coarse[4 * (sat(y, ch) * cw + sat(x, cw)) + k];
        const fx = Array.from({ length: ch }, (_, y) => Array.from({ length: cw }, (_, x) => Math.round((50 * s(x, y) + 33 * (s(x - 1, y) + s(x + 1, y)) + 6 * (s(x - 2, y) + s(x + 2, y))) / 128)));
        const g = (x, y) => fx[sat(y, ch)][sat(x, cw)], f = (x, y) => Math.round((56 * g(x, y) + 33 * (g(x, y - 1) + g(x, y + 1)) + 3 * (g(x, y - 2) + g(x, y + 2))) / 128);
        for (let y = 0; y < 30; y++) for (let x = 0; x < 40; x++) {
          const px = Math.max(0, 99 / 2 + (0x2906 * x - 204789) / 4096), py = Math.max(0, 65 / 2 + (0x2469 * y - 135154) / 4096), [ix, iy] = [Math.floor(px), Math.floor(py)], [u1, v1] = [px - ix, py - iy];
          out[4 * (y * 40 + x) + k] = Math.floor((f(ix, iy) * (1 - u1) + f(ix + 1, iy) * u1) * (1 - v1) + (f(ix, iy + 1) * (1 - u1) + f(ix + 1, iy + 1) * u1) * v1 + 0.5);
        }
      }
      return out;
    })();
    bus.write(0x08008600, new Uint8Array(256 * 30).fill(0x5a));
    scaled();
    {
      const done = run1(), [wrong, spilled] = against(0x08008600, 256, 40, 30, own), last = u.last();
      ok(done && wrong === 0 && spilled === 0 && last.cells && last.width === 101 && last.height === 67 && last.dst_width === 40 && last.dst_height === 30,
        `Shadow Adj, request 2: the 101 x 67 cells to 40 x 30, the test's own filter and interpolation (${wrong} bytes differ, ${spilled} beside them)`);
    }
    // the same cells 1:1 without the map
    bus.write(0x08008600, new Uint8Array(256 * 30).fill(0x5a));
    scaled({ [P.src_size]: 0x1e0028 }, [], 0x80001);
    { const done = run1(), want = new Uint8Array(4 * 40 * 30); for (let y = 0; y < 30; y++) want.set(coarse.subarray(4 * 101 * y, 4 * (101 * y + 40)), 160 * y);
      ok(done && against(0x08008600, 256, 40, 30, want)[0] === 0, 'a 4101 picture without the map: its cells as they are'); }
    ok(u.means_runs === n0 + 2 && u.cells_runs === c0 + 2, `the runs are counted: ${u.means_runs - n0} of block means, ${u.cells_runs - c0} of cells`);
    for (const [name, re, over, skip] of [['blocks that are not square', /codes 0x0000070f/, { 0xf00: 0x70f }], ['blocks of 2', /codes 0x00000101/, { 0xf00: 0x101 }], ['a cell count that is not the rectangle\'s', /101 x 66 cells of 16 x 16/, { 0xb5b8: 0x420065 }],
      ['a step other than 1', /only whole rows from an even pixel, 1:1/, { [P.ax]: 0xfff, [P.cax]: 0xfff }], ['a start between two rows', /only whole rows/, { [P.y0]: -(1071 << 11) + 2048 }], ['a start at an odd pixel', /only whole rows/, { [P.src_size]: 0x4380652, [P.cx]: 0x3288, [P.ccx]: 0x3288, 0xb5b8: 0x430065 }],
      ['the reduction unit before the resizer', /\+0xce8 0x00000001/, { 0xce8: 1 }], ['another input of the output unit', /\+0xcf0 0x0000000e/, { 0xcf0: 0xe }], ['a 4101 source', /\+0x47c 0x00000002/, { 0x47c: 2 }], ['a pitch narrower than the cells', /at a pitch of 128 bytes/, { [P.pitch]: 8 }],
      ['a destination\'s x', /destination's x 0x00000008/, { [P.dst_x]: 8 }], ['the cells\' word unwritten', /\+0xb5b8 not written/, {}, [0xb5b8]]]) {
      means(R1, over, skip);
      ok(refused(re, mgo), `Shadow Adj's block means: ${name} is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    for (const [name, re, over, skip] of [['a pitch narrower than the source', /101 x 67 at a pitch of 256 bytes/, { 0x46c: 0x10 }], ['+0xb554 not 0', /\+0xb554 0x0001b6c0/, { 0xb554: 0x1b6c0 }], ['an even size\'s centre', /centres/, { [P.cx]: 0x320, [P.ccx]: 0x320 }], ['a map word unwritten', /\+0x24ac not written/, {}, [P.ax]]]) {
      scaled(over, skip);
      ok(refused(re, mgo), `Shadow Adj's scaled means: ${name} is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    // request 5, S-SATMAP: the picture with the unit's two maps, copied unchanged and said so. The unit's run first, by
    // its driver (test_imgsat.mjs), on the pictures and maps of the same probe; the words the driver writes (X)
    const SDST = 0xBC849400, sat = m.devices.imgsat, unit = satDriver(sat), ones = { 0x1080: 0x1111104, 0x1084: 0x1000, 0x1100: 4, 0x1120: 0x1000100, 0x1524: 0x7f0000, 0x10d8: 0x80, 0x10e0: 0x80, 0x10e8: 0x80, 0x10ec: 0x2000, 0x10f4: 0x2000, 0x10fc: 0x2000, 0x111c: 0x404040, 0x113c: 0x8000800 };
    const SATW = { 0x1258: 0xdc00c5, 0x1310: 7, 0x1348: 3, 0x134c: 0x1e0028, 0x1350: 0x8700ca, 0x1354: 0x800000, 0x1358: 1, 0x135c: 0x8027c8, 0x1360: 4, 0x1368: 0x96001c, 0x136c: 0x1e0065, 0x1370: 0x2c770c27, 0x1374: 0xd1a, 0x1378: 0xfff0100, 0x137c: 0x4014, 0x1380: 0x6a, 0x1384: 0x29000a, 0x13c0: 0 };
    const satgo = (over = {}, skip = [], c = 0x80000, extra = {}) => {
      wr(0x004, 0x80041); wr(0x014, 0x100001); wr(0x01c, c);
      const page = { 0x1014: 0, 0x1018: 0, 0x1244: 0, 0x1248: 0, 0x124c: 0, 0x1250: 0, 0x14e4: 0, 0x1254: 0, 0x1364: 0 };
      for (let o = 0x1080; o <= 0x1140; o += 4) page[o] = 0;
      for (let o = 0x1388; o < 0x13c0; o += 4) page[o] = 0;
      for (let i = 0; i < 12; i++) page[0x152c + 4 * i] = i % 2 ? 0 : 0x400;
      put({ ...page, ...ones, ...SATW, 0x46c: 0xd0, 0x470: 0x10000, 0x474: 0x76543210, 0x47c: 4, 0x480: 1, 0x484: 0x10000, 0xcd4: 0x1000000, 0xcf0: 0xb, 0xb508: 0x29b, 0xb50c: 0x5e, 0xb71c: -14, 0xb720: -14, [P.format]: 0x1000002, [P.pitch]: 0xd0, 0xb470: 0x47f, 0xb478: 0x1a40003,
        [P.src_size]: 0x4380650, [P.src]: SSRC >>> 4, 0xb554: 0x1b6c0, [P.dst]: SDST >>> 4, [P.dst_x]: 0, [P.dcx]: 0xffcd8800, [P.dcy]: 0xffde4800, [P.dst_size]: 0x4380650, [P.dst_last]: 0x437064f, ...over }, skip);
      for (const [lo, n] of [[0x60000, 4096], [0x68000, 256], [0x68800, 32]]) for (let i = 0; i < n; i++) if (!skip.includes(lo + 4 * i)) wr(lo + 4 * i, i);
      put(extra, []);
      for (const [o, v] of [[0x034, 0x100001], [0x03c, c], [0x0cc, 0], [0x024, 0x80000], [0x220, 1], [0x13c, 0x100000], [0x140, 0], [0x0e8, 0x100000]]) wr(o, v);
    };
    satgo();
    ok(refused(/no finished run of the unit/, mgo), `Shadow Adj's last request without the unit's run is refused: ${said.slice(said.indexOf('('))}`);
    unit.start(); unit.go(); clock.advance(clock.t + SAT_NS); unit.handler(); unit.end();
    const dsize = SP * SH, blank = new Uint8Array(dsize).fill(0x5a);
    for (const word of [0, 1]) {
      bus.write(SDST, blank);
      said = '';
      satgo(word ? { 0x137c: 0x40ff, 0x1380: 1, 0x1384: 2, 0x10cc: 0x23401d4, 0x10d0: 0x23401d4, 0x10d4: 0x23401d4 } : {});
      const done = run1(), got = mem(SDST, dsize), last = u.last();
      let wrong = 0, spilled = 0;
      for (let i = 0; i < dsize; i++) { if (i % SP < 2 * SW) { if (got[i] !== src[i]) wrong++; } else if (got[i] !== 0x5a) spilled++; }
      ok(done && wrong === 0 && spilled === 0 && last.sat && last.unit_run === 1 && last.strength === (word ? 255 : 20) && /S-SATMAP: Shadow Adj's 1616 x 1080 picture at 0xbc849400 is its source unchanged: the tone correction \(strength \d+\) is not applied/.test(said),
        `S-SATMAP: the ${SW} x ${SH} source as it is (${wrong} bytes differ, ${spilled} beside the rows)${word ? ', the same for another strength and with an earlier Sepia\'s pair left in the control that is off' : ''}, and it is said: ${said}`);
    }
    ok(u.sat_runs === 2, `S-SATMAP's runs are counted (${u.sat_runs})`);
    for (const [name, re, over, skip, extra] of [['map 1\'s address', /\+0x1354 0x00800001 against 0x00800000 of the unit's last run/, { 0x1354: 0x800001 }], ['map 2\'s pitch', /\+0x1360/, { 0x1360: 8 }], ['another curve', /\+0x136c/, { 0x136c: 0x1e0066 }], ['another result word', /\+0x13c0 0x00012344 against 0x00000000/, { 0x13c0: 0x12344 }],
      ['map 1\'s step', /\+0x1258 0x00dc00c6 against 0x00dc00c5/, { 0x1258: 0xdc00c6 }], ['map 1\'s start', /\+0xb508/, { 0xb508: 0x29c }], ['map 2\'s start', /\+0xb720/, { 0xb720: 0 }], ['another block size', /\+0x1350.*\+0xb71c/, { 0x1348: 4 }], ['no block size', /\+0x1348/, { 0x1348: 0 }],
      ['form 1 of the maps', /\+0x1080 0x01110104/, { 0x1080: 0x1110104 }], ['the chroma control on', /\+0x10c8/, { 0x10c8: 1 }], ['a colour matrix', /\+0x10d8/, { 0x10d8: 0x81 }], ['a stage word the driver does not write', /\+0x1260 0x00000000/, {}, [], { 0x1260: 0 }],
      ['a table word unwritten', /\+0x63ffc not written/, {}, [0x63ffc]], ['a page word unwritten', /\+0x137c not written/, {}, [0x137c]], ['the image format 3076', /3074|0x01000001/, { [P.format]: 0x1000001, 0x8c0: 0, 0xb574: 0 }], ['a 4101 source', /\+0x47c/, { 0x47c: 2 }], ['a scale', /not its source's/, { [P.dst_size]: 0x4380640, [P.dst_last]: 0x437063f }]]) {
      satgo(over, skip, 0x80000, extra);
      ok(refused(re, mgo), `S-SATMAP: ${name} is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
    }
    // the tables' place is storage under these masks alone
    wr(0x004, 0x80041); wr(0x014, 0x100001); wr(0x01c, 0);
    ok(refused(/write 0x9c260000/, () => wr(0x60000, 0)), `the maps' stage's tables without the mask C are refused: ${said}`);
    // a later run of the unit with its maps elsewhere: the words of the first no longer pass
    unit.start({ over: { 0x6b0: 0x8027d0 } }); unit.go(); clock.advance(clock.t + SAT_NS); unit.handler(); unit.end();
    satgo();
    ok(refused(/\+0x135c 0x008027c8 against 0x008027d0/, mgo) && u.sat_runs === 2, `S-SATMAP: the maps of an earlier run are refused: ${said.slice(said.indexOf('('))}`);
    // the same masks into 3074 are not taken for it, nor a 3074 source without the reduction unit into 4101
    means(R1, { [P.format]: 0x1000002 });
    ok(refused(/only the decode's go is modelled/, mgo), `the block means' masks into 3074 are refused as an unknown go: ${said.slice(said.indexOf('('))}`);
    pmem({ [P.format]: 0x1000004 });
    ok(refused(/format word 0x01000004/, mgo), `a 3074 picture scaled into 4101 is refused: ${said.slice(said.indexOf('('))}`);
    ok(u.means_runs === n0 + 2 && u.cells_runs === c0 + 2, 'none of the refused programs ran');
  }
  // the memory program through the reduction unit (mask B 0x101001; docs/hle-gaps/4.3.md 4.3.62), as an edit's save
  // makes its thumbnail: the 160 x 96 picture reduced by 2 and 2, then scaled to 36 x 20. Control: a computation
  // without the averaging differs
  {
    const [rdw, rdh] = [36, 20], re = expectedView(fpic, rdw, rdh, ptaps, [1, 1]), apart = expectedView(fpic, rdw, rdh, ptaps, [1, 1], true).out;
    const [rw, rh] = [w / 2, h / 2], over = { 0x014: 0x101001, 0xf00: 0x101, 0xce8: 1, 0xcd8: 0xd1a00, 0xd00: 1, 0xd04: 0, 0xb4dc: 0x1a01,
      [P.cx]: (rw - 1) << 3, [P.cy]: (rh - 1) << 3, [P.ccx]: (rw - 1) << 3, [P.ccy]: (rh - 1) << 3, [P.ax]: re.ax, [P.ay]: re.ay, [P.cax]: re.ax, [P.cay]: re.ay,
      [P.x0]: Math.trunc((re.ax * -(rdw - 1)) / 2), [P.y0]: Math.trunc((re.ay * -(rdh - 1)) / 2), [P.dcx]: -((rdw - 1) << 11), [P.dcy]: -((rdh - 1) << 11),
      [P.dst_size]: rdh << 16 | rdw, [P.dst_last]: (rdh - 1) << 16 | (rdw - 1) };
    const reduced = u.reduced_runs;
    t0 = clock.t;
    pmem(over); mgo(); clock.advance(t0 + RUN_NS);
    const got = mem(MDST, ppitch * 2 * rdh);
    let wrong = 0, differ = 0;
    for (let y = 0; y < rdh; y++) for (let x = 0; x < 2 * rdw; x++) { const o = y * 2 * rdw + x; if (got[y * 2 * ppitch + x] !== re.out[o]) wrong++; if (apart[o] !== re.out[o]) differ++; }
    ok(wrong === 0 && differ > 0 && u.reduced_runs === reduced + 1 && u.last().memory && JSON.stringify(u.last().reduced) === JSON.stringify([rw, rh]),
      `the memory program through the reduction unit: ${w} x ${h} by 2 and 2 to ${rdw} x ${rdh}, the averaged computation (${wrong} bytes differ; ${differ} differ from the first sample's)`);
    ack(); end();
    pmem(over, { skip: [0xf00] });
    ok(refused(/\+0xf00 not written/, mgo), `the memory program through the reduction unit: a go without the codes' word is refused: ${said.slice(said.indexOf('('))}`);
  }

  // ---- the encode program (docs/hle-gaps/4.3.md 4.3.62), as the save of a playback Resize runs it: mode 2 (a measure),
  // then mode 1, each ended through the codec's interrupt, IRQ 302. The picture is a 3074 buffer of the test's
  const irq3 = BOARD.imgpipe.irq_codec, EDST = 0xA0600000, EPITCH = 384;
  const flatDc = [[0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], Array.from({ length: 12 }, (_, i) => i)];
  const flatAc = [[0, 0, 0, 0, 0, 0, 0, 162, 0, 0, 0, 0, 0, 0, 0, 0], AC_SYMBOLS];
  const [ew, eh] = [160, 96], epic = picture(ew, eh), erow = rowsOf(ew, eh, epic);
  erow.forEach((r, y) => bus.write(OUT + y * EPITCH, r));
  const encode = ({ measure = false, cap = 0x10000, q = 3, over = {}, jover = {}, skip = [], jskip = [], masks = [0, 0, 0x107], flag = [0xe0, 4] } = {}) => {
    const cols = ew / 16, rows = eh / 8;
    wr(0x004, masks[0]); wr(0x014, masks[1]); wr(0x01c, masks[2]);
    const words = { 0xb000: 1, 0xb004: 1, 0xb008: cols, 0xb00c: OUT >>> 4, 0xb010: EPITCH >>> 4, 0xb014: 0, 0xb018: ((cols + 1) >> 1) * rows << 5, 0xb020: 0x100,
      0xae00: 0, 0xae04: EDST, 0xae0c: 0xffffffff, 0xae10: measure ? 8 : cap, 0xb080: rows, 0xb084: 0, 0xb088: 0x10003, 0xb08c: cols, 0x168: measure ? 4 : 8, ...over };
    for (const [o, v] of Object.entries(words)) if (!skip.includes(+o)) wr(+o, v);
    if (!measure && !skip.includes(0x1a4)) wr(0x1a4, rd(0x1a4) | 32);
    jwr(J.reset, 4); jwr(J.reset, 0); jwr(J.encode, 1);
    const jw = { [J.mode]: measure ? 0x8028 : 0x8008, [J.mode2]: 0x8200, [J.lim0]: measure ? 24 : cap + 64, [J.lim1]: measure ? 0 : (cap + 64) >>> 16, 0x1014: flag[0],
      0x1058: cols * rows - 1, 0x105c: 0, 0x1060: ew, 0x1064: eh, 0x1068: 2, 0x1070: 0x10, 0x1074: 0, 0x1078: flag[1], 0x10a0: 0x100, 0x10a4: 1, 0x10b8: 0x1100, 0x10bc: 0x11 };
    for (let i = 0; i < 32; i++) jw[0x1c00 + 4 * i] = jw[0x1c80 + 4 * i] = q | q << 8;
    for (const [bitsAt, valsAt, [b, v]] of [[0x1200, 0x1300, flatDc], [0x1240, 0x1340, flatDc], [0x1280, 0x1400, flatAc], [0x12c0, 0x1800, flatAc]]) { b.forEach((x, i) => { jw[bitsAt + 4 * i] = x; }); v.forEach((x, i) => { jw[valsAt + 4 * i] = x; }); }
    Object.assign(jw, jover);
    for (const [o, v] of Object.entries(jw)) if (!jskip.includes(+o)) jwr(+o, v);
    jwr(J.mode, jrd(J.mode) | 1);
    wr(0x0c8, 2); wr(0x03c, 0x107); wr(0x0cc, 5);
  };
  // IRQ 302's handler 0x5048c1f5: the status, its clear, the acknowledge, the length
  const codecEnd = () => { const code = jrd(0x1008); jwr(0x1008, 0); jwr(0x0000, 1); return { code, length: jrd(0x1024) * 0x10000 + jrd(0x1020) }; };
  const irq2Ack = () => { const s = rd(0x12c) & rd(0x168); wr(0x12c, s); wr(0x168, 0); return s; };
  const esent = new Uint8Array(0x10000).fill(0x5a);
  bus.write(EDST - 32, esent);
  t0 = clock.t;
  encode({ measure: true }); go();
  const eidle = u.busy() && !intc.high(irq3);
  clock.advance(t0 + RUN_NS);
  const mraised = intc.high(irq3) && !intc.high(irq2), me1 = codecEnd(), mcleared = !intc.high(irq3) && !intc.high(irq2);
  wr(0x108, 4);
  const m289 = intc.high(irq2), mbit = irq2Ack();
  ok(eidle && mraised && me1.code === 1 && me1.length > 600 && mcleared && m289 && mbit === 4 && !intc.high(irq2) && !u.busy() && mem(EDST - 32, esent.length).every((b) => b === 0x5a),
    `the encode's measure: IRQ 302 after RUN_NS with the status 1 and the length ${me1.length}, cleared by the acknowledge; the handler's +0x108 = 4 raises IRQ 289 (+0x12c ${mbit}); no byte written`);
  t0 = clock.t;
  encode(); go(); clock.advance(t0 + RUN_NS);
  const early2 = intc.high(irq3) && !intc.high(irq2), en1 = codecEnd();
  clock.advance(t0 + 2 * RUN_NS);
  const ebit = rd(0x12c);
  {
    const s = mem(EDST, en1.length), around = mem(EDST - 32, 32).every((b) => b === 0x5a) && mem(EDST + en1.length, 64).every((b) => b === 0x5a);
    const d = refDecode(s);
    // the independent decoder's samples against the source's, and the same with the source's rows one off (the control)
    const err = (c, dy) => { const plane = d.components[c], off = c === 0 ? 0 : c === 1 ? 1 : 3; let sum = 0, n = 0; for (let y = 0; y < eh - 1; y++) for (let x = 0; x < plane.width; x++) { sum += Math.abs(plane.samples[y * plane.width + x] - erow[y + dy][(c ? 4 : 2) * x + off]); n++; } return sum / n; };
    const e0 = [0, 1, 2].map((c) => err(c, 0)), e1 = err(0, 1);
    ok(early2 && en1.code === 1 && en1.length === me1.length && ebit === 8 && intc.high(irq2) && irq2Ack() === 8 && !u.busy() && around && s.at(-2) === 0xff && s.at(-1) === 0xd9,
      `the encode: IRQ 302 with the measure's length (${en1.length}), then +0x12c bit 3 (${ebit}) and IRQ 289; ${around ? 'nothing' : 'bytes'} written beside the stream`);
    ok(d.width === ew && d.height === eh && d.components[0].h === 2 && d.components[0].v === 1 && e0.every((x) => x < 3) && e1 > 2 * e0[0],
      `the encode: the independent decoder reads ${d.width} x ${d.height} 4:2:2, mean errors ${e0.map((x) => x.toFixed(2)).join(', ')} against the source (one row off, ${e1.toFixed(2)})`);
    ok(u.encodes === 2 && u.zero_quants === 0 && u.last().encode && !u.last().measure, `the encodes counted: ${u.encodes}, with a zero quantizer ${u.zero_quants}`);
  }
  // A-IMGPIPE-13: a table of 0 is coded as 1; and the thumbnail's flag words
  t0 = clock.t;
  encode({ q: 0, flag: [0x60, 0] }); go(); clock.advance(t0 + RUN_NS);
  { const e = codecEnd(); clock.advance(t0 + 2 * RUN_NS); irq2Ack(); const d = refDecode(mem(EDST, e.length)); ok(u.zero_quants === 1 && u.last().quant[0][0] === 0 && e.length > en1.length, `a quantization table of 0 is coded as 1 (${e.length} bytes against ${en1.length} at 3; ${d.width} x ${d.height})`); }
  const ecases = [
    ['a stream past the limit', /pass the limit/, { cap: 512 }],
    ['the 4:2:0 sampling word', /\+0x1070 0x00000011/, { jover: { 0x1070: 0x11 } }],
    ['the flag words apart', /neither of the driver's pairs/, { flag: [0xe0, 0] }],
    ['a height the MCU rows do not hold', /against the words' MCUs/, { jover: { 0x1064: eh - 8 } }],
    ['a width of no whole MCUs', /not a whole number of 16 x 8 MCUs/, { jover: { 0x1060: ew - 4 } }],
    ['a Huffman table a value short', /code lengths do not add up/, { jover: { 0x120c: 11 } }],
    ['a quantization word not written', /codec \+0x1c7c not written/, { jskip: [0x1c7c] }],
    ['+0x1a4 not written', /\+0x1a4/, { skip: [0x1a4] }],
    ['the measure\'s enable for an encode', /enables \+0x168 0x00000004/, { over: { 0x168: 4 } }],
    ['the direct decode\'s +0xb000', /not the encode's/, { over: { 0xb000: 0 } }],
    ['a source off the bus\'s memory', /source's .* not on the bus's memory/, { over: { 0xb00c: 0x90000000 >>> 4 } }],
  ];
  for (const [name, re, opt] of ecases) {
    encode(opt);
    ok(refused(re, go), `the encode program: ${name} is refused at the go: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  }

  // ---- the scaled encode (docs/hle-gaps/4.8.md 4.8.42), as the save of an edited 1616 x 1080 picture runs it (X, E143):
  // the memory program's words and the encode's in one go, the resizer's destination the codec's source. The 160 x 96
  // picture to 64 x 40, encoded: a measure, then the stream; the buffer between them stays as it was
  const [zw, zh] = [64, 40], ZBUF = 0xA0680000, ZPITCH = 128, zsrc = { width: ew, height: eh, components: [0, 1, 2].map((c) => ({ width: c ? ew / 2 : ew, height: eh,
    samples: Uint8Array.from({ length: (c ? ew / 2 : ew) * eh }, (_, i) => { const pw = c ? ew / 2 : ew; return erow[Math.floor(i / pw)][(c ? 4 : 2) * (i % pw) + (c ? 2 * c - 1 : 0)]; }) })) };
  const ze = expectedView(zsrc, zw, zh, null);
  erow.forEach((r, y) => bus.write(OUT + y * EPITCH, r));
  const scaled = ({ measure = false, over = {}, late = {}, skip = [] } = {}) => {
    const cap = 0x10000, mapped = { 0x46c: (EPITCH / 128) << 3, 0x470: 0x10000, 0x474: 0x76543210, 0x47c: 4, 0x480: 1, 0x484: 0x10000,
      [P.cx]: (ew - 1) << 3, [P.cy]: (eh - 1) << 3, [P.ccx]: (ew - 1) << 3, [P.ccy]: (eh - 1) << 3, [P.ax]: ze.ax, [P.ay]: ze.ay, [P.axy]: 0, [P.ayx]: 0, [P.cax]: ze.ax, [P.cay]: ze.ay,
      [P.format]: 0x1000002, [P.pitch]: (ZPITCH / 128) << 3, 0xb478: 0x1a40003, 0xb47c: 0, [P.x0]: Math.trunc((ze.ax * -(zw - 1)) / 2), [P.y0]: Math.trunc((ze.ay * -(zh - 1)) / 2),
      [P.src_size]: eh << 16 | ew, [P.src]: OUT >>> 4, 0xb554: (EPITCH / 2 * eh) >>> 4, [P.dst]: ZBUF >>> 4, [P.dst_x]: 0, [P.dcx]: -((zw - 1) << 11), [P.dcy]: -((zh - 1) << 11),
      [P.dst_size]: zh << 16 | zw, [P.dst_last]: (zh - 1) << 16 | (zw - 1), 0xb470: 0x47f };
    encode({ measure, cap, masks: [0x80201, 0x100001, 0x107], skip: [0x168, 0x1a4],
      over: { ...mapped, 0xb008: zw / 16, 0xb00c: ZBUF >>> 4, 0xb010: ZPITCH >>> 4, 0xb018: ((zw / 16 + 1) >> 1) << 5, 0xb080: zh / 8, 0xb08c: zw / 16, ...over },
      jover: { 0x1058: zw / 16 * (zh / 8) - 1, 0x1060: zw, 0x1064: zh } });
    if (!skip.includes(0x1a4)) wr(0x1a4, rd(0x1a4) | 32);
    const g = { 0x0c8: 0x102, 0x12c: 60, 0x034: 0x100001, 0x03c: 0x107, 0x0cc: 5, 0x024: 0x80000, 0x220: 1, 0x13c: 0x100000, 0x140: measure ? 4 : 8, 0x0e8: 0x100000, ...late };
    for (const o of [0x0c8, 0x12c, 0x034, 0x03c, 0x0cc, 0x024, 0x220, 0x13c, 0x140, 0x0e8]) wr(o, g[o]);
  };
  // the handlers: IRQ 302's (in a measure +0x108 = 4, 0x5048c26c), then IRQ 288's
  const zclear = (measure) => { const e = codecEnd(); if (measure) wr(0x108, 4); const a = ack(); end(); return { ...e, a }; };
  bus.write(EDST - 32, esent);
  bus.write(ZBUF, new Uint8Array(ZPITCH * zh).fill(0x5a));
  const zruns = u.scaled_encodes;
  t0 = clock.t;
  scaled({ measure: true }); go();
  const zidle = u.busy() && !intc.high(irq3) && !intc.high(irq);
  clock.advance(t0 + RUN_NS);
  const zboth = intc.high(irq3) && intc.high(irq), zm = zclear(true), znone = mem(EDST - 32, esent.length).every((b) => b === 0x5a);
  t0 = clock.t;
  scaled(); go(); clock.advance(t0 + RUN_NS);
  const zboth2 = intc.high(irq3) && intc.high(irq), z8 = rd(0x12c), zs = zclear(false);
  {
    const d = refDecode(mem(EDST, zs.length));
    const err = (c, dy) => { const pl = d.components[c], off = c === 0 ? 0 : c === 1 ? 1 : 3; let sum = 0, n = 0; for (let y = 0; y < zh - 1; y++) for (let x = 0; x < pl.width; x++) { sum += Math.abs(pl.samples[y * pl.width + x] - ze.out[(y + dy) * 2 * zw + (c ? 4 : 2) * x + off]); n++; } return sum / n; };
    const e0 = [0, 1, 2].map((c) => err(c, 0)), e1 = err(0, 1);
    ok(zidle && zboth && zm.code === 1 && znone && zboth2 && zs.code === 1 && zs.length === zm.length && z8 & 8 && !u.busy() && u.scaled_encodes === zruns + 2,
      `the scaled encode: the measure (${zm.length} bytes, none written) and the encode (${zs.length}), each with the codec's end and the resizer's after RUN_NS`);
    ok(d.width === zw && d.height === zh && e0.every((x) => x < 3) && e1 > 2 * e0[0] && mem(ZBUF, ZPITCH * zh).every((b) => b === 0x5a) && u.last().encode && u.last().scaled.width === ew,
      `the scaled encode: the independent decoder reads ${d.width} x ${d.height}, mean errors ${e0.map((x) => x.toFixed(2)).join(', ')} against the test's own scaling (one row off, ${e1.toFixed(2)}); the buffer between them untouched`);
  }
  const zcases = [
    ['a resizer\'s destination apart from the codec\'s source', /is not the codec's/, { over: { [P.dst]: (ZBUF + 0x1000) >>> 4 } }],
    ['a destination size apart from the codec\'s', /is not the codec's/, { over: { [P.dst_size]: zh << 16 | (zw - 16) } }],
    ['the whole picture\'s size at +0xb018', /against the words' MCUs/, { over: { 0xb018: (((zw / 16 + 1) >> 1) * zh / 8) << 5 } }],
    ['the encode\'s own +0x0c8', /scaled encode's go \+0xc8 0x00000002/, { late: { 0x0c8: 2 } }],
    ['the measure\'s enable for an encode', /enables \+0x140 0x00000004/, { late: { 0x140: 4 } }],
    ['+0x1a4 not written', /\+0x1a4/, { skip: [0x1a4] }],
    ['an input code other than 4', /\+0x47c|0, 0, 0x107/, { over: { 0x47c: 3 } }],
  ];
  for (const [name, re, opt] of zcases) ok(refused(re, () => { scaled(opt); go(); }), `the scaled encode: ${name} is refused: ${said.slice(said.indexOf('(')) || 'no bus error'}`);
  // (+0x1a4, which that program does not write, is left out: its read would be refused before the codec's encode)
  ok(refused(/the codec's encode: modelled for the unit masks/, () => encode({ masks: [0x98080, 0x1190101, 0x507], skip: [0x1a4] })),
    `the encode under the still program's unit masks is refused outside still mode: ${said.slice(said.indexOf('('))}`);
  return { checks: t.checks, bad: t.bad };
}

// The IMG edge guard's frame for IMG1 over a decode (src/lab/display.mjs decoded_fit; docs/hle-gaps/4.1.md 4.1.44): the
// runs as E147's EVF playback made them (X: the imgpro unit's two rectangle fills of the 1024 x 768 frame at the
// through image's bank, then the 1024 x 682 decode 43 rows down; IMG1 latched at the bank with DMALD 0x2b8), on a
// stand-in `this` with the guard's three sources. Controls: no fill (the decode alone, as before 4.1.44), a decode
// before the fill, a decode outside it, another pitch, and a fill at the latched address that is a linear one. INFO's
// detail view on the TFT (docs/hle-gaps/4.1.md 4.1.45; X, E146: the fill of the 900 x 600 frame at the second bank,
// then the 474 x 316 decode through the reduction unit 62 rows down) fits the fill's frame too, also where an older
// decode held IMG1's address before the fill
export async function decodedFitUnits() {
  const t = tester(), { ok } = t;
  const { DisplayLab } = await import('../src/lab/display.mjs');
  const fit = (src, regs, c = 1) => DisplayLab.prototype.decoded_fit.call({ img_decoded: () => src.decoded ?? [], img_filled: () => src.filled ?? [] }, c, regs);
  const BANK = 0x98d4d800, PITCH = 11136;
  const regs = [0, null, null, 0x140400, 0x220300, BANK >>> 4, 0x2b8, 0x80, 0, 0];
  const fill = (t_ns, over = {}) => ({ n: 1, t_ns, op: 3, mode: 5, dst: BANK, bytes: 2048, rows: 768, pitch: PITCH, value: 0x800b800b, ...over });
  const decode = (t_ns, over = {}) => ({ n: 1, t_ns, dst: BANK + 43 * PITCH, pitch: PITCH, dst_width: 1024, dst_height: 682, ...over });
  const e147 = { filled: [fill(100), fill(200)], decoded: [decode(300)] };
  const f = fit(e147, regs);
  ok(f !== null && f.path === 'fill' && f.base === BANK && f.stride === PITCH && f.src[0] === 1024 && f.src[1] === 768,
    `E147's EVF view: IMG1 at the bank fits the fill's 1024 x 768 frame with the decode inside it (${JSON.stringify(f && { ...f, regs: undefined })})`);
  const inner = fit(e147, [...regs.slice(0, 5), (BANK + 43 * PITCH) >>> 4, ...regs.slice(6)]);
  ok(inner?.path === 'decode' && inner.src[1] === 682, 'IMG1 at the decode\'s first row still fits the decode itself');
  const none = (name, src, r = regs, c = 1) => ok(fit(src, r, c) === null, `control, no frame: ${name}`);
  none('the decode alone, no fill', { decoded: [decode(300)] });
  none('the decode before the fill', { filled: [fill(400)], decoded: [decode(300)] });
  none('a decode outside the fill (one row past its end)', { filled: [fill(100)], decoded: [decode(300, { dst: BANK + 87 * PITCH })] });
  none('the fill at another pitch than IMG1\'s', { filled: [fill(100, { pitch: PITCH * 2 })], decoded: [decode(300, { pitch: PITCH * 2 })] });
  none('a linear fill', { filled: [fill(100, { mode: 4, rows: 1, bytes: PITCH * 768, pitch: PITCH * 768 })], decoded: [decode(300)] });
  // INFO on the TFT (channel 2: RSZ1 0x10 with RSZ4 0x2000, DMASADR 0x09a43e00, DMALD 0x2b8)
  const BANK2 = 0x9a43e000, tft = [0x10, null, 0x2000, 0x620384, 0x80258, BANK2 >>> 4, 0x2b8, 0x80, 0, 0];
  const info = { filled: [fill(100, { dst: BANK2, bytes: 1800, rows: 600 })], decoded: [decode(300, { dst: BANK2 + 62 * PITCH, dst_width: 474, dst_height: 316 })] };
  const fi = fit(info, tft, 2);
  ok(fi?.path === 'fill' && fi.base === BANK2 && fi.src[0] === 900 && fi.src[1] === 600, `INFO's detail view on the TFT: IMG1 at the second bank fits the fill's 900 x 600 frame with the decode inside it (${JSON.stringify(fi && { ...fi, regs: undefined })})`);
  none('INFO on the TFT without its decode (S-PLAYDEC\'s request, before 4.1.45)', { filled: info.filled, decoded: [decode(50)] }, tft, 2);
  // a bank an older view was decoded into, filled since (X: playDecodeSession's INFO into the first bank): the fill's
  // frame, not the older decode's; the older decode alone, or newer than the fill, is the decode's frame
  const old900 = decode(50, { dst: BANK2, dst_width: 900, dst_height: 600 }), fo = fit({ ...info, decoded: [old900, ...info.decoded] }, tft, 2);
  ok(fo?.path === 'fill' && fit({ decoded: [old900] }, tft, 2)?.path === 'decode' && fit({ filled: info.filled, decoded: [decode(150, { dst: BANK2, dst_width: 900, dst_height: 600 })] }, tft, 2)?.path === 'decode',
    `a decode older than the fill at IMG1's address gives way to the fill's frame (${fo?.path}); alone, or newer than the fill, it is the frame`);
  // a view of 898 columns (1024 x 684; X), which the firmware puts at the frame's first column: IMG1 shows the frame's 900
  const near = (over = {}) => fit({ filled: info.filled, decoded: [decode(300, { dst: BANK2, dst_width: 898, dst_height: 600, ...over })] }, tft, 2);
  ok(near()?.path === 'fill' && near().base === BANK2 && near().src.join() === '900,600' && near({ dst_width: 1000 })?.path === 'decode' && near({ pitch: PITCH * 2 }) === null,
    `a decode 2 columns narrower than its fill, from its first column, leaves the frame the fill's: ${JSON.stringify(near()?.src)}; one that is wider is its own`);
  // the unit's rectangle copy (mode 1; docs/hle-gaps/4.2.md 4.2.17): the EVF's index page (X: 1600 x 1130 at 0xb8000000,
  // IMG1's pitch 3200, DMALD 0xc8), and the enlarged view's pan at one pixel per pixel (X: the fill, then the copy)
  const PAGE = 0xb8000000, index = [0, null, null, 0x640, 0x3046a, PAGE >>> 4, 0xc8, 0xc8, 0, 0];
  const copy = (t_ns, over = {}) => ({ n: 1, t_ns, op: 3, mode: 1, src: 0x9a446280, src_pitch: PITCH, dst: PAGE, bytes: 3200, rows: 1130, pitch: 3200, value: null, ...over });
  const at = (f, dst, w, rows) => f?.path === 'decode' && f.base === dst && f.src[0] === w && f.src[1] === rows;
  const other = [decode(50)], fc = fit({ filled: [copy(100)], decoded: other }, index);
  ok(at(fc, PAGE, 1600, 1130) && fc.stride === 3200, `the index page's copy is IMG1's frame (${JSON.stringify(fc && { ...fc, regs: undefined })})`);
  const pan = { filled: [fill(100, { dst: BANK2, bytes: 1800, rows: 600 }), copy(200, { dst: BANK2, bytes: 1800, rows: 600, pitch: PITCH })], decoded: other };
  ok(at(fit(pan, tft, 2), BANK2, 900, 600), 'a copy newer than the fill of its frame is the frame');
  ok(fit({ filled: [copy(200, pan.filled[1]), copy(300, { dst: BANK2 + 447 * PITCH + 1532, bytes: 256, rows: 94, pitch: PITCH })], decoded: other }, tft, 2) !== null, 'a later copy beside IMG1\'s address (the navigator) leaves it');
  none('a copy at another pitch than IMG1\'s', { filled: [copy(100, { pitch: 6400 })], decoded: other }, index);
  none('a copy that ends before IMG1\'s address', { filled: [copy(100, { dst: PAGE - 1130 * 3200 })], decoded: other }, index);
  none('a linear copy at IMG1\'s address', { filled: [copy(100, { mode: 0 })], decoded: other }, index);
  none('a copy under a newer fill', { filled: [copy(100), fill(200, { dst: PAGE, bytes: 3200, rows: 1130, pitch: 3200 })], decoded: other }, index);
  // playback's touch swipe (X, E143: docs/hle-gaps/4.8.md 4.8.51): five slots of 970 pixels side by side, each filled,
  // then the pictures copied into them; the window of 900 pixels starts in one slot and ends in the next. The frame is the
  // row of slots, though the newest write at IMG1's address is one slot's copy; so it is where the slot was filled again
  const SLOT = 1940, ROW = 9856, slot = (k) => PAGE + k * SLOT, win = (x) => [...tft.slice(0, 5), (PAGE + 2 * x) >>> 4, ROW / 16, ...tft.slice(7)];
  const slots = [0, 1, 2, 3, 4].map((k) => fill(100 + k, { dst: slot(k), bytes: SLOT, rows: 600, pitch: ROW })), slotCopy = (t_ns, k) => copy(t_ns, { dst: slot(k), bytes: SLOT, rows: 600, pitch: ROW });
  const row = (f) => f?.path === 'fill' && f.base === PAGE && f.src[0] === 5 * 970 && f.src[1] === 600 && f.stride === ROW;
  const swipe = { filled: [...slots, slotCopy(200, 1), slotCopy(201, 2), slotCopy(202, 4)], decoded: other };
  ok([1000, 1200, 1936].every((x) => row(fit(swipe, win(x), 2))), `a swipe's window that starts in a copied slot fits the row of slots (${JSON.stringify([1000, 1200].map((x) => fit(swipe, win(x), 2)?.src))})`);
  const again = { filled: [...swipe.filled, fill(300, { dst: slot(1), bytes: SLOT, rows: 600, pitch: ROW }), slotCopy(301, 1)], decoded: other };
  ok(row(fit(again, win(1200), 2)) && row(fit({ ...again, filled: again.filled.slice(0, -1).concat(slotCopy(302, 2)) }, win(1200), 2)), 'and where its slot was filled and copied anew, or filled anew beside a newer copy');
  ok(at(fit({ filled: [...slots, copy(300, { dst: PAGE, bytes: 9700, rows: 700, pitch: ROW })], decoded: other }, win(1200), 2), PAGE, 4850, 700), 'control: a newer copy over more than the slots is the frame itself');
  ok(at(fit({ filled: [slots[1], slotCopy(200, 1)], decoded: other }, win(1000), 2), slot(1), 970, 600), 'control: one slot alone, its copy is the frame');
  none('a swipe\'s slots without a copy', { filled: slots, decoded: other }, win(1200), 2);
  // a playing movie (X, E143: docs/hle-gaps/4.8.md 4.8.57): two fills of 47 rows and between them the picture, 900 x 506
  const band = (t_ns, row, over = {}) => fill(t_ns, { dst: BANK2 + row * PITCH, bytes: 1800, rows: 47, ...over }), film = (over = {}) => decode(300, { dst: BANK2 + 47 * PITCH, dst_width: 900, dst_height: 506, ...over });
  const fm = fit({ filled: [band(100, 0), band(101, 553)], decoded: [film()] }, tft, 2);
  ok(fm?.path === 'bands' && fm.base === BANK2 && fm.src.join() === '900,600' && fm.stride === PITCH, `a movie's picture between its two bands is IMG1's frame (${JSON.stringify(fm && { ...fm, regs: undefined })})`);
  none('a movie\'s picture without the band below', { filled: [band(100, 0)], decoded: [film()] }, tft, 2);
  none('a movie\'s picture a row further down', { filled: [band(100, 0), band(101, 553)], decoded: [film({ dst: BANK2 + 48 * PITCH })] }, tft, 2);
  none('a narrower picture between the bands', { filled: [band(100, 0), band(101, 553)], decoded: [film({ dst_width: 898 })] }, tft, 2);
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const j = jpegUnits(), r = imgpipeUnits(), d = await decodedFitUnits();
  console.log(`the baseline decoder: ${j.checks - j.bad.length}/${j.checks}; the pipeline block (S-IMGPIPE): ${r.checks - r.bad.length}/${r.checks}; the guard's decode frames: ${d.checks - d.bad.length}/${d.checks}`);
  [...j.bad, ...r.bad, ...d.bad].forEach((x) => console.log('  ', x));
  process.exit(j.bad.length || r.bad.length || d.bad.length ? 1 : 0);
}
