// RAW and RAW + JPEG on the card (src/lab/rec.mjs image_native's type, src/dev/cic.mjs S-CIC, src/dev/imgpro.mjs's
// linear copy; docs/hle-gaps/4.8.md 4.8.36):
//   cicUnits    (firmware-free) S-CIC's register file on a small frame: an encoder's start as the driver writes it ends
//               after RUN_NS with status bit 2, the length and the strip in memory, IRQ 280 high under the enable; the
//               status is write 1 to clear; with a limit below the length bit 3 alone and no byte written; the decoder
//               gives the frame back and leaves the columns behind it. Refused: a second start in a run, a start with a
//               parameter missing or changed, 14 bits, sizes that disagree, memory that is not there, a strip cut
//               short, an unknown offset, a halfword and a debugger write
//   orfForm     (E143, E146, E147, the image alone) rec_ImgPro_Orf_Result's destination records as orfResult
//               (src/lab/rec.mjs) reads them, against this file's values for each body, and that they are Jpeg_Result's
//               (jpegResultTail). Controls: the base's add made another instruction, and a second one before the
//               51200-byte copy, are refused by name
//   rawSession  (the same bodies) MODE_QUALITY and MODE_RAW set as a group to RAW, then to HQ + RAW, a picture each. The
//               files read back from the card (refs/volume.mjs) by this file's own TIFF reader: P1010001.ORF alone, then
//               P1010002.JPG and P1010002.ORF. An .ORF has the firmware's header (IIRO, Make, the body's Model), its
//               strip where StripOffsets and StripByteCounts say, up to the file's end, 5220 x 3912, decoding to
//               S-RAWFRAME's frame, and the compressed form's tags (0x0620 = 3, the 14 parameters); the embedded
//               preview decodes. The JPEGs decode. After the RAW picture alone S-JPEGENC (the .ORF's preview) is listed
//               and the picture's sentence says the .ORF. Then a RAW picture with the codec's limit made too small: the
//               firmware's own uncompressed file, 5360 x 3912, 0x0620 = 2, the frame byte for byte. Controls: the strip
//               read one byte early does not decode; the setting back to HQ alone gives one .JPG and no codec run
//   rawPlay     (the same bodies, control camapp 3) a RAW picture, then PLAY: the play module's one decode takes the
//               .ORF's preview, the bytes the maker note names, and the GUI shows the picture (ID_ST_DISP_SIMPLE).
//               Control: the file's bytes from its start are not what it decodes
//   rawEdit     (the same bodies, control camapp 3) a RAW picture in one session, its RAW edit in a second one on the
//               same card: PLAY, OK, OK, OK. The codec's init runs before its first run (H-CICINIT), the decoder expands
//               the file's strip into the shot's Bayer buffer, where S-RAWFRAME's frame then is, and the module's
//               request to REC for the developed picture stops the session by name. Control: the buffer did not hold
//               the frame before
//   rawOverlay  (the same bodies, control camapp 3) two RAW pictures, then Image Overlay's 2Images Merge in PLAY: both
//               files are decoded and the module's request to REC for the merged picture stops the session by name, as
//               its request for a preview does (the block made here: no key path of the test asks for one)
//   node emu/test/test_raw.mjs [--units] [--form] [--session] [--play] [--edit] [--overlay]
import { createMachine } from '../src/machine.mjs';
import { RUN_NS } from '../src/dev/cic.mjs';
import { PARAMS, decode, encode, packRow, unpackRow } from '../src/dev/ciccodec.mjs';
import { BUS } from '../src/core/mem.mjs';
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { MODEL } from '../src/fw/model.mjs';

// the .ORF's Model on each body (test_storage.mjs EXIF_BODY's)
const MODELS = { E143: 'OM-1', E146: 'OM-1MarkII', E147: 'OM-3' };

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };

export function cicUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { cic: u, intc, clock } = m.devices, irq = () => intc.line[280] === 1;
  const lines = [], eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  m.stderr = (l) => { lines.push(l); };
  ok(u !== undefined && u.cfg.base === 0x9BE80000 && u.cfg.irq === 280 && !u.touched, 'the machine builds the unit on the E143 board with IRQ 280, untouched');
  const wr = (o, v, w = 4) => u.write(o, v, w, false), rd = (o) => u.read(o, 4, false);
  const refused = (f) => { try { f(); return false; } catch (e) { return e === BUS; } };
  // a frame of 40 x 6 in a buffer of 60 columns, as the driver writes it (+0x090 0, 20 columns a unit of 32 bytes)
  const W = 40, H = 6, PITCH = 96, SRC = 0xb8000000, DST = 0xb8100000, BACK = 0xb8200000, bus = m.devices.bus;
  const px = Uint16Array.from({ length: W * H }, (_, i) => (i * 37 + (i % 7) * 300) & 0xFFF), raw = new Uint8Array(PITCH * H).fill(0xEE);
  for (let y = 0; y < H; y++) packRow(px, y * W, raw, y * PITCH, W);
  bus.write(SRC, raw);
  const strip = encode(px, { width: W, height: H, depth: 12 }, PARAMS), LIM = Math.ceil(strip.length / 32) * 32, mem = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return b; };
  const WORDS = { 0x84: SRC / 16, 0x88: 2 << 16 | 3, 0x8c: DST / 16, 0x90: 0, 0x94: LIM / 32, 0xc0: 0, 0xc4: 7, 0xc8: 0, 0xcc: 5, 0xd0: 0x502, 0xd4: 0x304, 0xd8: 0x40302, 0xdc: 0xf07, 0xe0: 12, 0x100: 5, 0x104: H << 16 | W, 0x108: H };
  const params = (w = {}) => { for (const [o, v] of Object.entries({ ...WORDS, ...w })) wr(+o, v); };
  const go = () => { wr(0x48, 16); wr(0x48, 1); }, end = () => clock.advance(u.pending.t_ns + RUN_NS, false);
  wr(0x8, 508);
  ok(refused(go) && u.runs === 0, 'a start with no parameter written is refused');
  params(); go();
  ok(u.runs === 1 && rd(4) === 0 && !irq() && refused(go), 'a start runs, no status yet; a second in the run is refused');
  clock.advance(u.pending.t_ns + RUN_NS - 1, false);
  ok(rd(4) === 0 && eq(mem(DST, 64), new Uint8Array(64)), 'still running 1 ns before RUN_NS, no byte written');
  end();
  ok(rd(4) === 4 && irq() && rd(0x140) === strip.length && u.log[0].src === SRC && u.log[0].length === strip.length, `the end: its bit alone, IRQ 280 and the length (${rd(4)}, ${rd(0x140)}, ${JSON.stringify(u.log)})`);
  ok(eq(mem(DST, strip.length + 1), Uint8Array.from([...strip, 0])) && rd(0x16c) === 0, 'the strip is in memory, no byte behind it; +0x16c reads 0');
  wr(4, 2047);
  ok(rd(4) === 0 && !irq(), 'the status written back clears it');
  params({ 0x8c: BACK / 16, 0x94: LIM / 32 - 1 }); go(); end();
  ok(rd(4) === 8 && irq() && u.log[1].length === null && eq(mem(BACK, LIM), new Uint8Array(LIM)), `a limit below the length: bit 3 alone, no byte written (${rd(4)})`);
  wr(4, 2047);
  const dec = { 0xc0: 1, 0xe4: strip.length, 0x84: BACK / 16 };
  bus.write(BACK, new Uint8Array(PITCH * H).fill(0xEE));
  params({ ...dec }); go(); end();
  ok(rd(4) === 4 && u.log[2].op === 'decode' && eq(mem(BACK, PITCH * H), raw), 'the decoder: the end, the frame, and the columns behind it as they were');
  wr(4, 2047);
  const no = { 'a parameter changed': { 0xd0: 0x501 }, '14 bits': { 0xc4: 10, 0x100: 6 }, 'another row count': { 0x108: H + 1 }, 'another width': { 0x104: H << 16 | W - 20 }, 'no memory': { 0x84: 0 },
    'a strip cut short': { ...dec, 0xe4: strip.length - 1 }, 'a strip that is none': { ...dec, 0x8c: SRC / 16 }, 'a mode of 2': { 0xc0: 2 } };
  for (const [what, w] of Object.entries(no)) { params(w); ok(refused(go) && u.runs === 3 && u.pending === null, `${what} is refused`); }
  ok(lines.some((l) => /Equation 1 \(known is 2\)/.test(l)) && lines.some((l) => /it runs out after/.test(l)) && lines.some((l) => /its header's byte/.test(l)), `the refusals say why: ${lines.join(' | ')}`);
  ok(refused(() => wr(0x20, 0)) && refused(() => rd(0x144)) && refused(() => wr(0x84, 0, 2)) && refused(() => u.write(0x84, 0, 4, true)), 'an unknown offset, a halfword and a debugger write are refused');
  return t;
}

// this file's TIFF reader: the entries of the IFD at off, {tag: {type, n, at (its value's offset; the IFD's offsets
// count from base), v (the first value)}}
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];
export function ifd(b, off, base = 0) {
  const dv = new DataView(b.buffer, b.byteOffset, b.length), out = {};
  for (let i = 0, n = dv.getUint16(off, true); i < n; i++) {
    const e = off + 2 + 12 * i, type = dv.getUint16(e + 2, true), cnt = dv.getUint32(e + 4, true), at = (SIZES[type] ?? 1) * cnt <= 4 ? e + 8 : base + dv.getUint32(e + 8, true);
    const size = SIZES[type] ?? 1;
    out[dv.getUint16(e, true)] = { type, n: cnt, at, v: at + size > b.length ? null : size === 2 ? dv.getUint16(at, true) : size === 1 ? b[at] : dv.getUint32(at, true) };
  }
  return out;
}
// where the preview is that the maker note's CameraSettings (0x2020) names: {at, n} in the file
export const preview = (b) => {
  const i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), mn = ifd(b, i0[0x8769].v)[0x927c].at, m = ifd(b, mn + 16, mn), cs = ifd(b, mn + m[0x2020].v, mn);
  return { at: mn + cs[0x101].v, n: cs[0x102].v };
};
const str = (b, e) => e ? String.fromCharCode(...b.subarray(e.at, e.at + e.n)).replace(/\0.*$/s, '').trim() : null;

// rec_ImgPro_Orf_Result (D) on each body: its address, and orfResult's reading of it
const REST = { preview: 52224, room: 53140, room_ctx: 55 };
const FORMS = {
  E143: [0x50542E9E, { prev: 304, thumb: 305, record: null, base: 6688, size: 56, len: 36, ...REST }],
  E146: [0x5052015B, { prev: 42, thumb: 43, record: 180, base: 7444, size: 68, len: 48, ...REST }],
  E147: [0x5052F24A, { prev: 42, thumb: 43, record: 180, base: 7444, size: 68, len: 48, ...REST }],
};
// the codec driver's run of a caller's record (D), which cicRun reads behind the init
const CIC_RUN = { E143: 0x5101713B, E146: 0x51020EFA, E147: 0x5102AEFF };
export async function orfForm() {
  const t = tester(), { ok } = t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { A, fact } = await import('../src/fw/model.mjs');
  const { orfResult, jpegResultTail, cicRun } = await import('../src/lab/rec.mjs');
  const { REC_IMAGE_E143 } = await import('../src/fw/facts-const.mjs');
  const img = loadImage(), [at, want] = FORMS[MODEL], got = orfResult(img, at), T = jpegResultTail(img, fact('rec_image', REC_IMAGE_E143).encode.result);
  ok(A(FORMS.E143[0]) === at && JSON.stringify(got) === JSON.stringify(want), `${MODEL}: rec_ImgPro_Orf_Result ${at.toString(16)} (the port's ${A(FORMS.E143[0])?.toString(16)}) reads ${JSON.stringify(got)}`);
  ok(got.base === T.base && got.size === T.size && got.len === T.len && got.thumb === T.thumb, `${MODEL}: the records are Jpeg_Result's: ${JSON.stringify(T)}`);
  const o = at - 0x50000000, add = [0xfa, 0xd2, want.base & 255, want.base >> 8], find = (b) => { for (let p = o; p < o + 0x100; p++) if (b.every((v, i) => img[p + i] === v)) return p; return -1; };
  const p = find(add), q = find([0xfa, 0xc0, 0xff, 0x01]);
  const none = img.slice(); none[p + 1] = 0xc2;                                        // add B,d2
  const two = img.slice(); two.set(add, q);                                            // a second add B,a2 (over add 511,d0)
  const r0 = orfResult(none, at), r2 = orfResult(two, at);
  ok(p > 0 && q > p && /0 adds/.test(r0.skip) && /2 adds/.test(r2.skip), `(control) no add to a2: ${JSON.stringify(r0)}; two: ${JSON.stringify(r2)}`);
  const init = A(0x51017051), run = cicRun(img, init), cut = img.slice();
  cut[CIC_RUN[MODEL] - 0x50000000] = 0;
  ok(run === CIC_RUN[MODEL] && /^0 runs/.test(cicRun(cut, init).skip), `${MODEL}: the codec's run of a record ${run.toString(16)}; (control) with its first byte changed ${JSON.stringify(cicRun(cut, init))}`);
  return t;
}

export async function rawSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { SOURCES, pictureSource } = await import('../src/lab/sources.mjs');
  const { geometry, pattern } = await import('../src/lab/rawframe.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, cic = lab.sim.m.devices.cic;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const shoot = () => { s.key('s1', 'down'); s.camapp.pump(); idle(600); s.key('s2', 'down'); s.camapp.pump(); idle(1200); s.key('s2', 'up'); s.key('s1', 'up'); s.camapp.pump(); idle(800); };
    const vol = () => openVolume((lba, n) => card.read(lba, n)), names = () => { const v = vol(); return v.list(v.find('DCIM/100OMSYS')).map((e) => e.name).filter((n) => /^P101/.test(n)).sort().join(); };
    const file = (n) => { const v = vol(), e = v.find(`DCIM/100OMSYS/${n}`); return e ? v.data(e).subarray(0, e.size) : null; };
    idle(1500);
    const Q = 10, frame = pattern(geometry(lab.sim));
    // an .ORF's checks; its bytes
    const orf = (name, coded = true) => {
      const b = file(name);
      if (!b) { ok(false, `${name} is not on the card`); return null; }
      const i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), ex = i0[0x8769] ? ifd(b, i0[0x8769].v) : {}, mn = ex[0x927c];
      if (process.env.RAW_DUMP) for (const [w, x] of [['ifd0', i0], ['exif', ex]]) for (const [k, e] of Object.entries(x)) console.log(name, w, (+k).toString(16), JSON.stringify(e), e.type === 2 ? str(b, e) : '');
      ok(String.fromCharCode(...b.subarray(0, 4)) === 'IIRO' && str(b, i0[0x10f]) === 'OM Digital Solutions' && str(b, i0[0x110]) === MODELS[MODEL] && mn && str(b, { at: mn.at, n: 10 }) === 'OM SYSTEM',
        `${name}: the firmware's header (${String.fromCharCode(...b.subarray(0, 4))}, ${str(b, i0[0x10f])}, ${str(b, i0[0x110])}, the maker note ${mn && str(b, { at: mn.at, n: 10 })})`);
      const at = i0[0x111]?.v, n = i0[0x117]?.v, strip = b.subarray(at, at + n), same = (x) => Buffer.compare(Buffer.from(x.buffer, x.byteOffset, x.length), Buffer.from(frame.buffer, frame.byteOffset, frame.length)) === 0;
      const run = cic.log.at(-1), ip0 = ifd(b, mn.at + 16, mn.at)[0x2040], ip = ip0 ? ifd(b, mn.at + ip0.v, mn.at) : {}, coding = [0x640, 0x641, 0x642, 0x643, 0x644, 0x645, 0x646, 0x647, 0x648, 0x649, 0x650, 0x651, 0x652, 0x653].map((k) => ip[k]?.v);
      ok(at + n === b.length && n === (coded ? run.length : frame.length), `${name}: one strip of ${n} bytes at ${at} to the file's end ${b.length} (the codec's ${JSON.stringify(run)})`);
      ok(i0[0x100]?.v === (coded ? 5220 : 5360) && i0[0x101]?.v === 3912 && i0[0x103]?.v === 1 && ip[0x620]?.v === (coded ? 3 : 2), `${name}: the ${coded ? '' : 'un'}compressed form's tags: ${i0[0x100]?.v} x ${i0[0x101]?.v}, Compression ${i0[0x103]?.v}, 0x0620 ${ip[0x620]?.v}`);
      if (coded) {
        const F = { width: 5220, height: 3912, depth: 12 }, back = new Uint8Array(frame.length), G = geometry(lab.sim);
        const px = (x) => { try { return decode(x, F, PARAMS); } catch (e) { return e.message; } }, got = px(strip);
        if (typeof got !== 'string') for (let y = 0; y < F.height; y++) packRow(got, y * F.width, back, y * (G.stride / 10 * 16), F.width);
        ok(typeof got !== 'string' && same(back), `${name}: the strip decodes to S-RAWFRAME's frame: ${typeof got === 'string' ? got : ''}`);
        ok(typeof px(b.subarray(at - 1, at - 1 + n)) === 'string', `${name}: (control) the file's bytes one before the strip are no stream`);
        ok(coding.join() === Object.values(PARAMS).join() && ip[0x654]?.v === 0, `${name}: the coding's tags ${coding}, 0x0654 ${ip[0x654]?.v} (A-CIC-2)`);
      } else ok(same(strip), `${name}: the strip is S-RAWFRAME's frame byte for byte`);
      // the embedded pictures: the maker note's CameraSettings (0x2020) preview, its offsets from the maker note's
      // start
      const m = ifd(b, mn.at + 16, mn.at), cs = m[0x2020] ? ifd(b, mn.at + m[0x2020].v, mn.at) : {}, pv = cs[0x101]?.v, pl2 = cs[0x102]?.v;
      let px = null;
      try { px = decodeJpeg(b.subarray(mn.at + pv, mn.at + pv + pl2)); } catch (e) { px = String(e?.message ?? e); }
      ok(cs[0x100]?.v === 1 && px?.width > 0 && mn.at + pv + pl2 <= at, `${name}: the preview the maker note names (${pl2} bytes at ${mn.at + pv}) decodes: ${px?.width ? `${px.width} x ${px.height}` : px}`);
      return b;
    };
    const used = () => pl.stand_ins_in_use(), RAWS = ['S-CIC', 'A-CIC-1', 'A-CIC-2', 'H-CICINIT', 'S-JPEGENC'];
    ok(RAWS.every((n) => !used().includes(n)), 'no RAW stand-in is in use before a RAW picture');
    s.set_group(Q, [4, 1]); idle(300); shoot();
    ok(names() === 'P1010001.ORF', `RAW: the card holds ${names()}`);
    orf('P1010001.ORF');
    ok(RAWS.every((n) => used().includes(n)), `the RAW stand-ins are in use: ${used().filter((n) => RAWS.includes(n)).join(' ')}`);
    const said = pictureSource(used());
    ok(used().includes('S-RAWFRAME') && said === SOURCES.raw[used().includes('H-TAKEFILLS') ? 'fills' : 'take'], `RAW alone: the picture's sentence says the .ORF's image data: ${said}`);
    s.set_group(Q, [1, 1]); idle(300); shoot();
    ok(names() === 'P1010001.ORF,P1010002.JPG,P1010002.ORF', `RAW + JPEG: the card holds ${names()}`);
    orf('P1010002.ORF');
    ok(cic.runs === 2, `one codec run a RAW file (${cic.runs})`);
    s.set_group(Q, [1, 0]); idle(300); shoot();
    ok(names() === 'P1010001.ORF,P1010002.JPG,P1010002.ORF,P1010003.JPG' && cic.runs === 2, `(control) JPEG alone again: the card holds ${names()}, ${cic.runs} codec runs`);
    for (const n of ['P1010002.JPG', 'P1010003.JPG']) {
      let px = null;
      try { px = decodeJpeg(file(n)); } catch (e) { px = String(e?.message ?? e); }
      ok(px?.width > 0, `${n} decodes: ${px?.width ? `${px.width} x ${px.height}` : px}`);
    }
    // the codec's limit made too small: the firmware's uncompressed way (rec_raw_cic_error)
    const code = cic.code;
    cic.code = function (run) { return code.call(this, { ...run, limit: 1 << 20 }); };
    s.set_group(Q, [4, 1]); idle(300); shoot();
    ok(cic.runs === 3 && cic.log.at(-1).length === null, `the third codec run reached its limit: ${JSON.stringify(cic.log.at(-1))}`);
    orf('P1010004.ORF', false);
    const v = vol().check?.();
    ok(!v || v.length === 0 || v.ok !== false, `the volume checks: ${JSON.stringify(v)?.slice(0, 200)}`);
    if (process.env.RAW_DUMP) console.log('volume', JSON.stringify(v)?.slice(0, 300));
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

export async function rawPlay() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, pm = ca.play_native;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); };
    idle(2000);
    s.set_group(10, [4, 1]); idle(300);
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
    const path = ca.images.at(-1)?.file?.path, v = openVolume((lba, n) => s.storage.card.read(lba, n)), e = path && v.find(path.slice(3).replaceAll('\\', '/'));
    ok(pm && /P1010001\.ORF$/.test(path ?? '') && e, `${MODEL}: the picture ${path}, the play module natively ${!!pm}`);
    const b = v.data(e).subarray(0, e.size), pv = preview(b);
    key('play', 'down'); idle(100); key('play', 'up'); idle(900);
    const run = pm.unit.last() ?? {}, got = new Uint8Array(run.bytes ?? 0), eq = (x) => x.length === got.length && got.every((c, i) => c === x[i]);
    lab.sim.m.devices.bus.read(run.stream, got, 0, got.length);
    ok(s.status().gui_name === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE' && pm.unit.runs === 1, `${MODEL}: PLAY shows ${s.status().gui_name} after ${pm.unit.runs} decodes`);
    ok(got.length > 0 && eq(b.subarray(pv.at, pv.at + pv.n)), `${MODEL}: the decode's ${got.length} bytes are the .ORF's preview, ${pv.n} at ${pv.at}`);
    ok(!eq(b.subarray(0, got.length)), `${MODEL}: (control) they are not the file's first bytes`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

export async function rawEdit() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { geometry, pattern } = await import('../src/lab/rawframe.mjs');
  const card = new SdCard(), W = 5220, H = 3912;
  let pl = null, s = null;
  const open = () => {
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    pl.open_session(); s = pl.session;
  };
  const idle = (ms) => { const lab = s.lab, to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, d) => { s.key(k, d); s.camapp.pump(); }, press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(900); };
  try {
    open(); idle(2000);
    s.set_group(10, [4, 1]); idle(300);
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
    const n = s.lab.sim.m.devices.cic.log.at(-1)?.length;
    pl.close_session();
    open(); idle(2000);
    const sim = s.lab.sim, cic = sim.m.devices.cic, G = geometry(sim), frame = pattern(G), pitch = G.stride / 10 * 16;
    // the coded pixels of a packed frame: the buffer's at the shot's Bayer address, the pattern's
    const pixels = (row) => { const px = new Uint16Array(W * H); for (let y = 0; y < H; y++) unpackRow(row(y), 0, px, y * W, W); return px; };
    const buffer = (at) => pixels((y) => { const b = new Uint8Array(W / 10 * 16); sim.m.devices.bus.read(at + y * pitch, b); return b; });
    const want = pixels((y) => frame.subarray(y * pitch)), eq = (x) => x.every((v, i) => v === want[i]), used = () => pl.stand_ins_in_use().filter((x) => /CIC/.test(x)).join();
    const RAW = 0xb8000000;                                                  // MM's first Bayer block (4.3.14), the shot's
    press('play'); press('ok'); press('ok');
    ok(cic.runs === 0 && used() === '' && !eq(buffer(RAW)), `${MODEL}: (control) before the edit no codec run (${cic.runs}), no codec stand-in (${used()}), and the buffer is not the frame`);
    let why = '';
    try { press('ok'); } catch (e) { why = String(e?.message ?? e); }
    const run = cic.log.at(-1);
    ok(cic.runs === 1 && run?.op === 'decode' && run.length === n && run.dst === RAW, `${MODEL}: the edit expands the file's strip of ${n} bytes: ${JSON.stringify(run)}`);
    ok(eq(buffer(RAW)), `${MODEL}: the raw buffer holds the shot's frame`);
    ok(used() === 'H-CICINIT,S-CIC,A-CIC-1', `${MODEL}: the stand-ins ${used()}`);
    ok(/S-MODACK: RAW edit, Mode 4099: /.test(why), `${MODEL}: the request to REC stops by name: ${why.slice(0, 300)}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

export async function rawOverlay() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, cic = lab.sim.m.devices.cic;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); s.camapp.pump(); }, press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(900); };
    idle(2000);
    s.set_group(10, [4, 1]); idle(300);
    for (let i = 0; i < 2; i++) { key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2500); }
    const n = cic.runs;
    ok(n === 2 && cic.log.every((r) => r.op === 'encode'), `${MODEL}: two RAW pictures: ${JSON.stringify(cic.log.map((r) => r.op))}`);
    let why = '';
    try { for (const k of ['play', 'ok', 'down', 'ok', 'ok', 'left', 'ok', 'ok']) press(k); } catch (e) { why = String(e?.message ?? e); }
    ok(cic.runs === n + 2 && cic.log.slice(n).every((r) => r.op === 'decode'), `${MODEL}: Image Overlay decodes both files: ${JSON.stringify(cic.log.slice(n))}`);
    ok(/S-MODACK: Image Overlay, Mode 4101: /.test(why), `${MODEL}: the request to REC stops by name: ${why.slice(0, 300)}`);
    const REC_EXEC_MAIN = [...s.camapp.module_queues].find((q) => /REC_EXEC_MAIN/.test(s.camapp.queue_name(q)));
    const block = lab.alloc(new Uint8Array(148), 4), ask = (mode) => { lab.sim.write(block + 72, Uint8Array.of(mode & 0xFF, mode >> 8)); try { s.camapp.raw_edit_request(REC_EXEC_MAIN, { d1: 16, a0: block, mdr: 0 }); return 'passed'; } catch (e) { return e.message; } };
    ok(/Image Overlay, Mode 4102: /.test(ask(4102)) && ask(4096) === 'passed', `${MODEL}: the preview's request too, another Mode not: ${ask(4102)} | ${ask(4096)}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const PARTS = [['--units', 'the RAW codec\'s units', cicUnits], ['--form', 'rec_ImgPro_Orf_Result\'s records', orfForm], ['--session', 'RAW and RAW + JPEG on the card', rawSession], ['--play', 'PLAY of a RAW picture', rawPlay], ['--edit', 'the RAW edit of a RAW picture', rawEdit], ['--overlay', 'Image Overlay\'s request', rawOverlay]];
  const all = !PARTS.some(([o]) => process.argv.includes(o)), rs = [];
  for (const [o, n, f] of PARTS) if (all || process.argv.includes(o)) rs.push([n, await f()]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
