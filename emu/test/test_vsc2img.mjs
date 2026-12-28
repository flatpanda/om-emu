// Kind 2's IMG planes (src/dev/vsccompose2.mjs drawImg2, the E144 family) without firmware: a machine on a blank image on
// E137's board, its channel 0's latched bank set word by word (the register file's tables are read from the firmware
// image, so the writes go straight into the latched copy: the TFT's 720 x 480 area, the GUI's OSD words, no OSD plane
// enabled) and IMG2 (plane 1) at 16 x 8 near the area's corner, composited by compose2:
//   format 3 with per-pixel alpha (bit 12): an opaque pixel drawn through the firmware's BT.601 (R, G, B each), alpha 0
//     not drawn, alpha 128 blended over the background; without bit 12 every pixel opaque, its alpha byte ignored
//   format 3 scaled (the EVF's ART and SCN selection, RSZ1 0x11): with alpha 0 throughout not drawn and not refused, on
//     IMG2 and IMG3; refused (RSZ_UNMODELLED) with one pixel of alpha 1 at the first or the last source pixel the
//     steps reach, without the per-pixel alpha bit, and with a word beside the four; one past the reach is not read
//   the same with the opt-in A-IMGARGB-2: drawn, on IMG2 and IMG3, two taps on each stored byte, the source's last column
//     and row repeated and nothing past them read; transparent throughout still not drawn; the other refusals stay
//   the refusals: format 0 with the alpha bit (FMT_UNMODELLED), a level other than 0 and 0x100 (PLANC_UNOBSERVED), each
//     skipping the plane; a level 0 not drawn (PLANC_ZERO noted); a window off the area (WINDOW); an unwritten control
//     word (UNWRITTEN)
//   format 0 (YC422, the live view) on IMG1: 1:1, and 32 x 16 onto 16 x 8 with the steps the firmware's setters give,
//     against a two-tap reference of the test's own; refused with bursts that do not cover the row (DMABN_SHORT), a
//     start position or a start off the 64-byte boundary (SPOS_UNMODELLED), a scaler bit or word beside the four
//     (RSZ_UNMODELLED), a buffer past the bus's memory (DMA_RANGE)
//   the histogram unit (histMeasure2; A-VSCHIST-4 and -6 on kind 2) over that IMG1, 32 x 16 at 1:1: the bins of Y, R, G
//     and B in an area inside it, at the three bin counts, plain, scaled and clipped, against counts made here; no run
//     without the plane's DMA bit; not known, with the reason, for a word unwritten, the other scan's bit, a form the
//     setters do not write, and an area past the plane
// The model is fixed when src/ is imported, so the cases run in a child: OM_EMU_MODEL=E137.
//   node emu/test/test_vsc2img.mjs          (a child: OM_EMU_MODEL=E137 node emu/test/test_vsc2img.mjs --child)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;

export function vsc2ImgUnits() {
  const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: 'E137' }, encoding: 'utf8' });
  const last = r.stdout.trim().split('\n').pop() ?? '';
  let res = null;
  try { res = JSON.parse(last); } catch { /* reported below */ }
  if (r.status === 0 && Number.isInteger(res?.checks)) return { checks: res.checks, bad: res.bad.map((b) => `E137: ${b}`) };
  return { checks: 1, bad: [`the E137 child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`] };
}

async function child() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { compose2, histMeasure2 } = await import('../src/dev/vsccompose2.mjs');
  const { HIST_WHY } = await import('../src/dev/vsccompose.mjs');
  const { ycc_to_rgb } = await import('../src/lab/display.mjs');
  if (BOARD.vsc.kind !== 2) throw new Error(`OM_EMU_MODEL ${process.env.OM_EMU_MODEL}: VSC kind ${BOARD.vsc.kind}, not 2`);
  const BG = 0x80800B, BUF = 0xA1000000, STRIDE = 1024, PW = 16, PH = 8;
  const hex = (x) => '0x' + (x >>> 0).toString(16);
  // the firmware's integer BT.601 (vsccompose2.mjs drawImg2), as a reference
  const ycc = (r, g, b) => {
    const y = ((19595 * r + 38470 * g + 7471 * b) >> 16) & 0xFF;
    const cb = (((-11056 * r - 21712 * g + (b << 15)) >> 16) + 128) & 0xFF;
    const cr = ((((r << 15) - 27440 * g - 5328 * b) >> 16) + 128) & 0xFF;
    return cr << 16 | cb << 8 | y;
  };
  const mix = (s, d, a) => [16, 8, 0].reduce((x, sh) => x | ((((s >>> sh & 0xFF) * a + (d >>> sh & 0xFF) * (255 - a) + 127) / 255) | 0) << sh, 0);
  // a TFT open as E137's leaves channel 0 (X, the lab's E137 runs; the GUI's words), IMG2 enabled with ctl, its window
  // at (ox + 10, oy + 6); the buffer's pixels [a, b, g, r] (row 0 holds the cases, the rest opaque blue)
  const run = (ctl, { rsz = 0, at = [10, 6], writeCtl = true, regs = {}, pixels = null, assume2 = 0 } = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc, ch = v.ch[0], mf = v.mFlags(0);
    // the latched bank as a frame boundary leaves it (the register file's tables are read from the firmware image, so
    // the words go straight into the latched copy with their written flags)
    const reg = (off, value) => { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; };
    reg(0x0F8, 0x1E02D0); reg(0x0FC, 0x80008); reg(0x100, 0x1E0); reg(0x190, BG); reg(0x1B0, 0x111111); reg(0x1A4, 3); reg(0x030, 0);
    ch.latched = true;
    compose2(v, 0);
    const xs = v.dget(V.D.HDR + 4 * 8) + at[0], ys = v.dget(V.D.HDR + 4 * 9) + at[1];
    const px = new Uint8Array(STRIDE * PH);
    for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) px.set([255, 255, 0, 0], j * STRIDE + 4 * i);
    px.set([255, 0, 0, 255], 0); px.set([0, 0, 255, 0], 4); px.set([128, 0, 255, 0], 8); px.set([255, 0, 255, 0], 12);
    m.dbgWrite(BUF, pixels ?? px);
    reg(0x030, 0x10); reg(0x03C, BUF); reg(0x054, STRIDE / 64);
    reg(0x0B0, xs << 16 | PW); reg(0x0B4, ys << 16 | ys); reg(0x0B8, PH);
    if (writeCtl) reg(0x198, ctl);
    if (rsz) reg(0x118, rsz);
    for (const [off, value] of Object.entries(regs)) reg(+off, value);
    v.dbg[V.chanDbg(0, V.CH.ASSUME2)] = assume2;
    const e0 = v.dget(V.D.ERR_TOTAL), n0 = v.dget(V.D.NOTE_TOTAL);
    const status = compose2(v, 0), h = (i) => v.dget(V.D.HDR + 4 * i), w = h(1), ox = h(8), oy = h(9);
    const n = v.dget(V.D.ERR_TOTAL), errors = [];
    for (let k = Math.max(e0, n - V.D.ERR_SLOTS); k < n; k++) {
      const e = V.D.ERR_RING + 32 * (k % V.D.ERR_SLOTS);
      errors.push({ code: v.dget(e), off: v.dget(e + 12), value: v.dget(e + 16) });
    }
    const notes = [];
    for (let k = n0; k < v.dget(V.D.NOTE_TOTAL); k++) notes.push({ kind: v.dget(V.D.NOTE_RING + 16 * k), off: v.dget(V.D.NOTE_RING + 16 * k + 8) & 0xFFFF });
    return { status, drawn: h(7), skipped: h(6), errors, notes, pix: (i, j = 0) => v.out[(ys - oy + j) * w + (xs - ox + i)], bg: v.out[0], scaled: v.argbScaled() };
  };
  const BLUE = ycc(0, 0, 255), RED = ycc(255, 0, 0), GREEN = ycc(0, 255, 0);
  {
    const r = run(0x301100);
    ok(r.status === 0 && r.drawn === 1 << 1 && !r.skipped && !r.errors.length, `format 3, alpha per pixel: status ${r.status} drawn ${hex(r.drawn)} skipped ${hex(r.skipped)} ${JSON.stringify(r.errors)}`);
    ok(r.pix(0) === RED && r.pix(3) === GREEN && r.pix(5, 3) === BLUE, `opaque pixels through BT.601: ${hex(r.pix(0))} ${hex(r.pix(3))} ${hex(r.pix(5, 3))}`);
    ok(r.pix(1) === BG && r.bg === BG, `alpha 0 not drawn: ${hex(r.pix(1))}`);
    ok(r.pix(2) === mix(GREEN, BG, 128), `alpha 128 blended over the background: ${hex(r.pix(2))}, want ${hex(mix(GREEN, BG, 128))}`);
  }
  {
    const r = run(0x300100);
    ok(r.drawn === 1 << 1 && r.pix(1) === GREEN && r.pix(2) === GREEN, `without bit 12 alpha ignored: ${hex(r.pix(1))} ${hex(r.pix(2))}`);
  }
  const refused = (what, r, code, off) => ok(r.skipped === 1 << 1 && !r.drawn && r.errors.some((e) => e.code === code && e.off === off) && r.pix(0) === BG,
    `${what}: skipped ${hex(r.skipped)} drawn ${hex(r.drawn)} ${JSON.stringify(r.errors)} ${hex(r.pix(0))}`);
  refused('format 0 with the alpha bit', run(0x001100), V.E.FMT_UNMODELLED, 0x198);
  refused('a scaled plane', run(0x301100, { rsz: 0x11, regs: { 0x11C: 0x800, 0x124: 0x800 } }), V.E.RSZ_UNMODELLED, 0x118);
  // half the steps: 16 x 8 of the output reach the source's columns 0..8 and rows 0..4 (the second tap's included)
  {
    const HALF = { 0x118: 0x11, 0x11C: 0x800, 0x124: 0x800 }, clear = (...dots) => {
      const b = new Uint8Array(STRIDE * PH);                          // colour under alpha 0, as the GPU leaves it
      for (let k = 0; k < b.length; k += 4) b.set([0, 9, 99, 199], k);
      for (const [x, y] of dots) b[y * STRIDE + 4 * x] = 1;
      return b;
    };
    const none = (what, r) => ok(r.status === 0 && !r.drawn && !r.skipped && !r.errors.length && r.pix(0) === BG && r.pix(15, 7) === BG,
      `${what}: skipped ${hex(r.skipped)} drawn ${hex(r.drawn)} ${JSON.stringify(r.errors)} ${hex(r.pix(0))}`);
    none('scaled, transparent', run(0x301100, { regs: HALF, pixels: clear() }));
    none('scaled, a dot past the reach', run(0x301100, { regs: HALF, pixels: clear([9, 0], [0, 5]) }));
    refused('scaled, a dot at the first pixel', run(0x301100, { regs: HALF, pixels: clear([0, 0]) }), V.E.RSZ_UNMODELLED, 0x118);
    refused('scaled, a dot at the last pixel', run(0x301100, { regs: HALF, pixels: clear([8, 4]) }), V.E.RSZ_UNMODELLED, 0x118);
    refused('scaled without the alpha bit', run(0x300100, { regs: HALF, pixels: clear() }), V.E.RSZ_UNMODELLED, 0x118);
    refused('scaled with RSZ3 set', run(0x301100, { regs: { ...HALF, 0x120: 1 }, pixels: clear() }), V.E.RSZ_UNMODELLED, 0x120);
    refused('scaled, a step unwritten', run(0x301100, { regs: { 0x118: 0x11, 0x11C: 0x800 }, pixels: clear() }), V.E.UNWRITTEN, 0x124);
    // IMG3's words (SCN's selection): IMG2 off
    const IMG3 = (pixels) => run(0x301100, { pixels, regs: { 0x030: 8, 0x040: BUF, 0x058: STRIDE / 64, 0x0BC: 0x28 << 16 | PW, 0x0C0: 0x0E000E, 0x0C4: PH,
      0x19C: 0x301100, 0x130: 0x11, 0x134: 0x800, 0x13C: 0x800 } });
    none('IMG3 scaled, transparent', IMG3(clear()));
    const r = IMG3(clear([8, 4]));
    ok(r.skipped === 1 << 2 && r.errors.some((e) => e.code === V.E.RSZ_UNMODELLED && e.off === 0x130), `IMG3 scaled, a dot: skipped ${hex(r.skipped)} ${JSON.stringify(r.errors)}`);
  }
  // A-IMGARGB-2 (bit 2 of the second byte): 8 x 4 of the source onto 16 x 8, white in its column 8 and row 4
  {
    const HALF = { 0x118: 0x11, 0x11C: 0x800, 0x124: 0x800 }, SCALE = 4, blue = (...cleared) => {
      const b = new Uint8Array(STRIDE * PH).fill(255);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) b.set(cleared.includes(x) ? [0, 0, 0, 0] : [255, 255, 0, 0], y * STRIDE + 4 * x);
      return b;
    };
    const IMG3 = { 0x030: 8, 0x040: BUF, 0x058: STRIDE / 64, 0x0BC: 0x28 << 16 | PW, 0x0C0: 0x0E000E, 0x0C4: PH, 0x19C: 0x301100, 0x130: 0x11, 0x134: 0x800, 0x13C: 0x800 };
    const BLUE = ycc(0, 0, 255), half = mix(ycc(0, 0, 128), BG, 128), weighed = mix(BLUE, BG, 128);
    for (const [what, regs, plane] of [['IMG2', HALF, 1], ['IMG3', IMG3, 2]]) {
      const r = run(0x301100, { regs, pixels: blue(2), assume2: SCALE });
      ok(r.status === 0 && r.drawn === 1 << plane && !r.skipped && !r.errors.length && r.scaled === 1, `${what} scaled: status ${r.status} drawn ${hex(r.drawn)} skipped ${hex(r.skipped)} ${JSON.stringify(r.errors)}`);
      if (plane === 1) {
        ok(r.pix(0) === BLUE && r.pix(15, 7) === BLUE && r.pix(4) === BG && r.pix(5) === half && r.pix(3) === half && half !== weighed,
          `scaled: ${[0, 3, 4, 5].map((i) => hex(r.pix(i)))}, the last ${hex(r.pix(15, 7))}, want ${hex(BLUE)}, ${hex(half)} (weighed by alpha ${hex(weighed)}), ${hex(BG)}`);
      }
    }
    const none = run(0x301100, { regs: HALF, pixels: new Uint8Array(STRIDE * PH), assume2: SCALE });
    ok(none.status === 0 && !none.drawn && !none.skipped && !none.errors.length && none.scaled === 0, `scaled and transparent with A-IMGARGB-2: drawn ${hex(none.drawn)} ${JSON.stringify(none.errors)}`);
    refused('A-IMGARGB-2 without the alpha bit', run(0x300100, { regs: HALF, pixels: blue(), assume2: SCALE }), V.E.RSZ_UNMODELLED, 0x118);
    refused('A-IMGARGB-2 with RSZ3 set', run(0x301100, { regs: { ...HALF, 0x120: 1 }, pixels: blue(), assume2: SCALE }), V.E.RSZ_UNMODELLED, 0x120);
  }
  refused('level 0xcc', run(0x3011CC), V.E.PLANC_UNOBSERVED, 0x198);
  refused('level 0x1ff', run(0x3011FF), V.E.PLANC_UNOBSERVED, 0x198);
  refused('a window off the area', run(0x301100, { at: [710, 6] }), V.E.WINDOW, 0x0B0);
  refused('the control word unwritten', run(0, { writeCtl: false }), V.E.UNWRITTEN, 0x198);
  {
    const r = run(0x301000);
    ok(!r.drawn && !r.errors.length && r.notes.some((n) => n.kind === V.NOTE.PLANC_ZERO && n.off === 0x198) && r.pix(0) === BG, `level 0 not drawn, noted: ${JSON.stringify(r.notes)} ${JSON.stringify(r.errors)}`);
  }
  // IMG1 in format 0: a 32 x 16 source of Y0 Cb Y1 Cr, each byte its own value; the words of `over` laid over the attach's
  const SW = 32, SH = 16, YSTRIDE = 128;
  const src = Uint8Array.from({ length: YSTRIDE * SH }, (_, k) => (37 * (k % YSTRIDE) + 91 * Math.floor(k / YSTRIDE) + 13 * (k & 3)) & 0xFF);
  const at = (x, y, comp) => src[y * YSTRIDE + (comp === 0 ? 2 * x : 4 * (x >> 1) + (comp === 1 ? 1 : 3))];
  const tap = (a, b, f) => Math.floor((a * (4096 - f) + b * f + 2048) / 4096);
  const want = (i, j, sh, sv) => {
    const x = Math.floor(i * sh / 4096), f = i * sh % 4096, y = Math.floor(j * sv / 4096), g = j * sv % 4096;
    const row = (r, comp) => (f ? tap(at(x, r, comp), at(x + 1, r, comp), f) : at(x, r, comp));
    return [0, 1, 2].reduce((w, comp) => w | (g ? tap(row(y, comp), row(y + 1, comp), g) : row(y, comp)) << 8 * comp, 0);
  };
  const runYc = (w, h, over = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc, ch = v.ch[0], mf = v.mFlags(0);
    m.dbgWrite(BUF, src);
    const words = { 0x0F8: 0x1E02D0, 0x0FC: 0x80008, 0x100: 0x1E0, 0x190: BG, 0x1B0: 0x111111, 0x1A4: 3, 0x030: 0x20, 0x038: BUF, 0x050: YSTRIDE / 64,
      0x068: 1, 0x080: 0, 0x0A4: 0x28 << 16 | w, 0x0A8: 0x0E000E, 0x0AC: h, 0x104: 0, 0x194: 0x100, ...over };
    for (const [off, value] of Object.entries(words)) if (value !== null) { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; }
    ch.latched = true;
    const e0 = v.dget(V.D.ERR_TOTAL), status = compose2(v, 0), errors = [];
    for (let k = e0; k < v.dget(V.D.ERR_TOTAL); k++) { const e = V.D.ERR_RING + 32 * (k % V.D.ERR_SLOTS); errors.push({ code: v.dget(e), off: v.dget(e + 12) }); }
    return { status, drawn: v.dget(V.D.HDR + 28), skipped: v.dget(V.D.HDR + 24), errors, pix: (i, j) => v.out[(6 + j) * 720 + 10 + i] };
  };
  const drawn = (what, r, w, h, sh, sv) => {
    const off = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (r.pix(i, j) !== want(i, j, sh, sv)) off.push([i, j, hex(r.pix(i, j)), hex(want(i, j, sh, sv))]);
    ok(r.status === 0 && r.drawn === 1 && !r.errors.length && !off.length && r.pix(-1, 0) === BG && r.pix(w, 0) === BG && r.pix(0, h) === BG,
      `${what}: drawn ${hex(r.drawn)} ${JSON.stringify(r.errors)}, ${off.length} pixels off: ${JSON.stringify(off.slice(0, 3))}`);
  };
  drawn('format 0 at 1:1', runYc(SW, SH), SW, SH, 4096, 4096);
  // the setters' forms (E144 0x50187fa3, 0x5018804e)
  const RSZ2 = Math.floor(((SW << 12) - 4097) / 15), RSZ4 = 4 * Math.ceil((SH - 1) * 1024 / 8);
  const SCALED = { 0x104: 0x11, 0x108: RSZ2, 0x10C: 0, 0x110: RSZ4 };
  drawn('format 0 scaled', runYc(16, 8, SCALED), 16, 8, RSZ2, RSZ4);
  const ycRefused = (what, over, code, off) => {
    const r = runYc(16, 8, { ...SCALED, ...over });
    ok(r.skipped === 1 && !r.drawn && r.errors.some((e) => e.code === code && e.off === off) && r.pix(0, 0) === BG, `format 0, ${what}: skipped ${hex(r.skipped)} drawn ${hex(r.drawn)} ${JSON.stringify(r.errors)}`);
  };
  ycRefused('no bursts', { 0x068: 0 }, V.E.DMABN_SHORT, 0x068);
  ycRefused('the bursts unwritten', { 0x068: null }, V.E.UNWRITTEN, 0x068);
  ycRefused('a start position', { 0x080: 4 }, V.E.SPOS_UNMODELLED, 0x080);
  ycRefused('a start off the 64-byte boundary', { 0x038: BUF + 8 }, V.E.SPOS_UNMODELLED, 0x080);
  ycRefused('another scaler bit', { 0x104: 0x13 }, V.E.RSZ_UNMODELLED, 0x104);
  ycRefused('RSZ3 set', { 0x10C: 1 }, V.E.RSZ_UNMODELLED, 0x10C);
  // the word after IMG1's block is IMG2's control: IMG2 scaled at the same time (the ART selection in the finder,
  // straight from playback) is no reason to refuse IMG1. Control: the block's own fifth word is
  drawn('format 0 scaled, with IMG2 scaled too', runYc(16, 8, { ...SCALED, 0x118: 0x11 }), 16, 8, RSZ2, RSZ4);
  ycRefused("the block's fifth word set", { 0x114: 1, 0x118: 0x11 }, V.E.RSZ_UNMODELLED, 0x114);
  ycRefused('a buffer the bus does not hold', { 0x038: 0x10000000 }, V.E.DMA_RANGE, 0x038);
  // the histogram of the area 20 x 10 from the plane's (6, 3)
  const [AX, AY, AW, AH] = [6, 3, 20, 10], measure = (over = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc, ch = v.ch[0], mf = v.mFlags(0);
    m.dbgWrite(BUF, src);
    const words = { 0x0F8: 0x1E02D0, 0x0FC: 0x80008, 0x100: 0x1E0, 0x030: 0x20, 0x038: BUF, 0x050: YSTRIDE / 64, 0x068: 1, 0x080: 0, 0x0A4: 0x28 << 16 | SW, 0x0A8: 0x0E000E, 0x0AC: SH,
      0x104: 0, 0x194: 0x100, 0x248: 0x100000, 0x24C: 0, 0x0EC: (0x28 + AX) << 16 | AW, 0x0F0: (0x0E + AY) * 0x10001, 0x0F4: AH, ...over };
    for (const [off, value] of Object.entries(words)) if (value !== null) { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; }
    ch.latched = true;
    return histMeasure2(v, 0);
  };
  const counts = (comp, n) => {
    const bins = new Array(n).fill(0);
    for (let y = AY; y < AY + AH; y++) for (let x = AX; x < AX + AW; x++) { const w = want(x, y, 4096, 4096); bins[(comp ? ycc_to_rgb(w)[comp - 1] : w & 0xFF) * n >> 8] += 1; }
    return bins;
  };
  [32, 64, 128].forEach((n, code) => [0, 1, 2, 3].forEach((comp) => {
    const h = measure({ 0x248: (0x100000 | comp << 24 | code) }), w = counts(comp, n);
    ok(h.kind === 'bins' && h.bins.length === n && w.every((x, i) => x === h.bins[i]), `histogram of component ${comp} in ${n} bins: ${JSON.stringify(h)}, want ${w}`);
  }));
  {
    const w = counts(0, 32), scaled = w.map((x) => Math.floor(x * 0xC000 / 131072)), top = Math.max(...w) - 1;
    const a = measure({ 0x248: 0x100100, 0x24C: 0xC000 }), b = measure({ 0x248: 0x100010, 0x24C: top << 16 });
    ok(a.kind === 'bins' && scaled.every((x, i) => x === a.bins[i]), `histogram scaled: ${JSON.stringify(a)}, want ${scaled}`);
    ok(b.kind === 'bins' && w.every((x, i) => Math.min(x, top) === b.bins[i]), `histogram clipped at ${top}: ${JSON.stringify(b)}`);
  }
  // A-VSCHIST-7: an area partly outside the plane, its pixels of the plane alone
  for (const [what, x0, w, over] of [['past the plane', 20, SW - 20, { 0x0EC: (0x28 + 20) << 16 | AW }], ['from before it', 0, AW - 8, { 0x0EC: (0x28 - 8) << 16 | AW }]]) {
    const bins = new Array(32).fill(0), h = measure(over);
    for (let y = AY; y < AY + AH; y++) for (let x = x0; x < x0 + w; x++) bins[(want(x, y, 4096, 4096) & 0xFF) * 32 >> 8] += 1;
    ok(h.kind === 'bins' && h.part && bins.every((x, i) => x === h.bins[i]) && !measure().part, `histogram of an area ${what}: ${JSON.stringify(h)}, want ${bins}`);
  }
  ok(measure({ 0x030: 0x1F }).kind === 'none', 'no histogram without the plane');
  for (const [what, over, why] of [['the area unwritten', { 0x0EC: null }, 'UNWRITTEN'], ['a scale unwritten', { 0x248: 0x100100, 0x24C: null }, 'UNWRITTEN'], ['the other scan', { 0x248: 0x101000 }, 'FIELD_MODE'],
    ['another bit of HIST2', { 0x248: 0x100004 }, 'FORM'], ['a fourth plane', { 0x248: 0x130000 }, 'FORM'], ['two rows that differ', { 0x0F0: 0x11 << 16 | 0x12 }, 'FORM'],
    ['an area right of the plane', { 0x0EC: (0x28 + SW) << 16 | AW }, 'AREA'], ['an area above it', { 0x0F0: 0x040004 }, 'AREA'], ['an area of no width', { 0x0EC: (0x28 + AX) << 16 }, 'AREA'], ['a buffer the bus does not hold', { 0x038: 0x10000000 }, 'PLANE']]) {
    const h = measure(over);
    ok(h.kind === 'unknown' && h.why === HIST_WHY[why], `histogram, ${what}: ${JSON.stringify(h)}, want ${why} ${HIST_WHY[why]}`);
  }
  return { checks, bad };
}

if (process.argv.includes('--child')) {
  console.log(JSON.stringify(await child()));
} else if (process.argv[1] === SELF) {
  const u = vsc2ImgUnits();
  console.log(`kind-2 IMG planes on E137's board: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
