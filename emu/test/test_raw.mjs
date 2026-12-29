// RAW and RAW + JPEG on the card (src/lab/rec.mjs image_native's type, src/dev/cic.mjs S-CIC, src/dev/imgpro.mjs's
// linear copy; docs/hle-gaps/4.8.md 4.8.36):
//   cicUnits    (firmware-free) S-CIC's register file on a small frame: an encoder's start as the driver writes it ends
//               after RUN_NS with status bit 2, the length and the strip in memory, IRQ 280 high under the enable; the
//               status is write 1 to clear; with a limit below the length bit 3 alone and no byte written; the decoder
//               gives the frame back and leaves the columns behind it. Refused: a second start in a run, a start with a
//               parameter missing or changed, 14 bits, sizes that disagree, memory that is not there, a strip cut
//               short, an unknown offset, a halfword and a debugger write
//               Also REC's task ids by the table of task names (facts-rec.mjs recTaskIds), and REC's white-balance cache by
//               the code that compares its keys (recWbCache)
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
//   rawSecond   (E143, E146: the bodies with a second slot) the second slot alone chosen, two cards: a RAW + JPEG picture
//               and a RAW one lie on card 2, each .ORF's strip S-RAWFRAME's frame, and card 1 has none. Control: the
//               same quality on both cards (Dual Same) stops the session by name, no file more
//   rawRun      (the same bodies; docs/hle-gaps/4.3.md 4.3.121) a RAW, then a RAW + JPEG picture under OM_EMU_REC_WB=run: the
//               image library's requests are 21 and 3 for the .ORF, 21, 3, 3 and 21, 3 for the pair, the JPEG's first; the .ORF's
//               first encode is of 3200 x 2400 with the masks A 0x98380 and B 0x1191101, its thumbnail 160 x 120 from the second
//               picture; Orf_Result finds both in its records. The files have the strip and the preview of a session without
//               it. Control: with those masks not among the still's encode's the RAW picture stops at the codec's select
//   rawPlay     (the same bodies, control camapp 3) a RAW picture, then PLAY: the play module's one decode takes the
//               .ORF's preview, the bytes the maker note names, and the GUI shows the picture (ID_ST_DISP_SIMPLE).
//               Control: the file's bytes from its start are not what it decodes
//   rawEdit     (the same bodies, control camapp 3) a RAW + JPEG picture of a chart in one session (a frame of a multiple
//               exposure on its own, whose Bayer frame is the scene's), its RAW edit in a second one on the same card:
//               PLAY, OK, OK, OK. The codec's init runs before its first run (H-CICINIT) and the decoder expands the
//               file's strip into the shot's Bayer buffer, where the first session's frame then is. REC's own tasks take
//               the requests (H-RECEDIT, S-RAWDEV; docs/hle-gaps/4.8.md 4.8.60): Mode 4099, whose picture is on the screen
//               with Yes and No, and at Yes Mode 4100, which adds a JPEG to the card, of the size and picture of the
//               shot's own. Then a new shot is recorded. Controls: the buffer did not hold the frame before; the new
//               JPEG upside down is not the shot's; the USB transfer's request is refused by name, another passes;
//               a frame of a High Res Shot's row in the buffer is refused by name, the file's own is not
//   rawLevels   (the same bodies, control camapp 3) whose white balance an edit has: a RAW + JPEG picture at 3:4 and Auto,
//               its edit at a preset in the same session, the same edit after a restart, then a shot at Auto. The two
//               edits have the preset's gains, the shots Auto's, though the edit and the shot before or after it have one
//               key in REC's white-balance cache (control: they do, and the shot's own slot is left to it). The edit's
//               file has the size and the picture of the shot's own JPEG at 3:4; control: an aspect whose size does not fit
//               the request's is refused by name
//   rawOverlay  (the same bodies, control camapp 3) a RAW + JPEG picture of a chart and a RAW one of a window, then
//               Image Overlay's 2Images Merge in PLAY: both files are decoded, REC adds their frames by their files'
//               levels (Mode 4101; the files are at two white-balance presets, and each has its own gains), and the pictures for the screen (4102) and the file (4097) follow. In the file the chart's board is in
//               the window's bright pane, brighter than beside it. Control: the chart's frame alone, developed the same
//               way, has the board as dark there as beside it
//   node emu/test/test_raw.mjs [--units] [--form] [--session] [--second] [--run] [--play] [--edit] [--levels] [--overlay]
import { createMachine } from '../src/machine.mjs';
import { RUN_NS } from '../src/dev/cic.mjs';
import { PARAMS, decode, encode, packRow, unpackRow } from '../src/dev/ciccodec.mjs';
import { BUS } from '../src/core/mem.mjs';
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { recTaskIds, recTaskQueue, recWbCache } from '../src/fw/facts-rec.mjs';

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
  wr(8, 0);
  ok(rd(4) === 4 && !irq(), 'the enable 0: the status kept, IRQ 280 low');
  wr(8, 508);
  ok(irq(), 'the enable back with the status set: IRQ 280 high');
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
  const no = { 'a parameter changed': { 0xd0: 0x501 }, 'another depth': { 0xc4: 8 }, 'another row count': { 0x108: H + 1 }, 'another width': { 0x104: H << 16 | W - 20 }, 'no memory': { 0x84: 0 },
    'a strip cut short': { ...dec, 0xe4: strip.length - 1 }, 'a strip that is none': { ...dec, 0x8c: SRC / 16 }, 'a mode of 2': { 0xc0: 2 } };
  for (const [what, w] of Object.entries(no)) { params(w); ok(refused(go) && u.runs === 3 && u.pending === null, `${what} is refused`); }
  ok(lines.some((l) => /Equation 1 \(known is 2\)/.test(l)) && lines.some((l) => /it runs out after/.test(l)) && lines.some((l) => /its header's byte/.test(l)), `the refusals say why: ${lines.join(' | ')}`);
  ok(refused(() => wr(0x20, 0)) && refused(() => rd(0x144)) && refused(() => wr(0x84, 0, 2)) && refused(() => u.write(0x84, 0, 4, true)), 'an unknown offset, a halfword and a debugger write are refused');
  // facts-rec.mjs recTaskIds on a table of task names made here; controls: a second table, and another order
  const table = (names) => Buffer.concat(names.map((n, k) => Buffer.from([...n.padEnd(24, '\0')].map((c) => c.charCodeAt(0)).concat(27 + k, 0))));
  const REC = ['REC_FILE', 'REC_IMAGE', 'REC_MAIN', 'REC_PREPRO'], one = table([...REC, 'REC_X', 'REC_RAWNR', '']), ids = JSON.stringify(recTaskIds(one));
  ok(ids === '{"main":29,"prepro":30,"rawnr":32}' && recTaskIds(table([...REC, '', ''])).rawnr === null, `REC's task ids by their names: ${ids}`);
  // the queue a REC task's opening reads, on made code; controls: another load, another opening
  const task = (load, first = 0xcf) => Uint8Array.of(first, 0xf0, 0xfa, 0xfe, 0x10, 0x27, 0x31, 0x50, 0x80, 0xfc, load, 0xa0, 0x32, 0x04, 0x60, 0);
  ok(recTaskQueue(task(0xac), 0x50000000) === 0x600432a0 && recTaskQueue(task(0xa0), 0x50000000) === null && recTaskQueue(task(0xac, 0xce), 0x50000000) === null, `a task's queue word by its opening: ${recTaskQueue(task(0xac), 0x50000000)?.toString(16)}`);
  ok([Buffer.concat([one, one]), table([...REC].reverse())].every((b) => /tables of REC's task names, want one/.test(recTaskIds(b).skip)), "(control) two tables, or another order, are refused");
  // facts-rec.mjs recWbCache on its code made here; controls: the code twice, and a loop that ends another way
  const code = (end) => Buffer.from([0xcb, 0xfc, 0x08, 0x34, 0x12, 0, 0, 0x04, 0xfa, 0xe2, 0xff, 0xff, 0xdb, 0x87, 0x1f, 0x8c, 0xfb, 0x14, 0x50, 0x01, 0xf1, 0xe2, 0xfc, 0xd2, 0x5c, 0x06, 0x32, 0xa3,
    0xfa, 0x02, 0x40, 0x01, 0xa2, 0xc9, 0x04, 0xcb, 0xcb, 0x1d, 0x44, 0x84, 0x1c, 0xa0, 0x21, end, 0xcb]), cache = JSON.stringify(recWbCache(code(0xd0)));
  ok(cache === JSON.stringify({ record: 0x1234, base: 0xa332065c, stride: 336, key: 320, slots: 33 }), `REC's white-balance cache by its code: ${cache}`);
  ok([Buffer.concat([code(0xd0), code(0xd0)]), code(0xd4)].every((b) => /white-balance cache, want one/.test(recWbCache(b).skip)), '(control) the code twice, or another end of the loop, is refused');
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
    const v = vol().check();
    ok(v.length === 0, `the volume checks: ${JSON.stringify(v).slice(0, 200)}`);
    if (process.env.RAW_DUMP) console.log('volume', JSON.stringify(v).slice(0, 300));
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

export async function rawSecond() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const { geometry, pattern } = await import('../src/lab/rawframe.mjs');
  const cards = [new SdCard(), new SdCard()], holder = (c) => ({ open: () => c, save() {} });
  const open = (env) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...env });
    pl.open_session();
    const s = pl.session, lab = s.lab;
    return { pl, s, lab, idle: (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); } };
  };
  let x = null;
  try {
    // (each card formatted by the firmware, in a session of its own)
    for (const c of cards) { x = open({ card: holder(c) }); x.idle(1200); x.pl.close_session(); x = null; c.state = 'idle'; c.selected = false; c.bus4 = false; }
    x = open({ card: holder(cards[0]), card2: holder(cards[1]) });
    const { s, lab, idle } = x, Q = 10, frame = Buffer.from(pattern(geometry(lab.sim))), G = geometry(lab.sim), F = { width: 5220, height: 3912, depth: 12 };
    const shoot = () => { s.key('s1', 'down'); s.camapp.pump(); idle(600); s.key('s2', 'down'); s.camapp.pump(); idle(1200); s.key('s2', 'up'); s.key('s1', 'up'); s.camapp.pump(); idle(800); };
    const files = (c) => { const v = openVolume((lba, n) => c.read(lba, n)), dir = v.find('DCIM/100OMSYS'); return new Map((dir ? v.list(dir) : []).filter((e) => /^P101/.test(e.name)).map((e) => [e.name, v.data(e).subarray(0, e.size)])); };
    const names = () => cards.map((c) => [...files(c).keys()].sort().join()).join(' | ');
    idle(1200);
    s.set(STORAGE.slots.record.slot, 1); s.camapp.pump(); idle(300);
    s.set_group(Q, [1, 1]); idle(300); shoot();
    ok(names() === ' | P1010001.JPG,P1010001.ORF', `RAW + JPEG, the second slot: the cards hold ${names()}`);
    s.set_group(Q, [4, 1]); idle(300); shoot();
    ok(names() === ' | P1010001.JPG,P1010001.ORF,P1010002.ORF', `RAW, the second slot: the cards hold ${names()}`);
    const on2 = files(cards[1]);
    for (const n of ['P1010001.ORF', 'P1010002.ORF']) {
      const b = on2.get(n);
      if (!b) { ok(false, `${n} is not on card 2`); continue; }
      const i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), at = i0[0x111].v, len = i0[0x117].v, back = new Uint8Array(frame.length);
      let why = '';
      try { const px = decode(b.subarray(at, at + len), F, PARAMS); for (let y = 0; y < F.height; y++) packRow(px, y * F.width, back, y * (G.stride / 10 * 16), F.width); } catch (e) { why = e.message; }
      ok(at + len === b.length && !why && frame.equals(back), `${n} on card 2: one strip of ${len} bytes at ${at} to the end ${b.length}, S-RAWFRAME's frame ${why}`);
    }
    let pic = null;
    try { pic = decodeJpeg(on2.get('P1010001.JPG')); } catch (e) { pic = { why: String(e?.message ?? e) }; }
    ok(pic.width > 0, `P1010001.JPG on card 2 decodes: ${pic.width} x ${pic.height} ${pic.why ?? ''}`);
    // the control: both cards
    const before = names();
    s.set(STORAGE.slots.record.mode, 5); s.camapp.pump(); idle(300);
    s.set_group(Q, [1, 1]); idle(300);
    let stop = '';
    try { shoot(); } catch (e) { stop = String(e?.message ?? e); }
    ok(/only one slot alone is read/.test(stop) && names() === before, `(control) RAW + JPEG on both cards stops by name: ${stop.slice(0, 300)}; the cards hold ${names()}`);
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { x?.pl.close_session(); } catch { /* closed */ } }
  return t;
}

export async function rawRun() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { watchRequests } = await import('../src/lab/imgwatch.mjs');
  // a session with the pictures of the settings `sets`: its files, its requests a picture, the block's encodes
  const session = (rec_wb, sets, before = () => {}) => {
    const card = new SdCard(), pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} }, ...(rec_wb && { rec_wb }) });
    const list = [], out = { shots: [], stop: null };
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, p = lab.sim.m.devices.imgpipe;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      watchRequests(lab, list);
      idle(1500); before(p);
      for (const set of sets) {
        const n = list.length, e = p.log.length, masks = [], go = p.startStillEncode.bind(p);
        p.startStillEncode = (v) => { masks.push([p.r(0x004), p.r(0x014)]); return go(v); };
        s.set_group(10, set); idle(300);
        s.key('s1', 'down'); s.camapp.pump(); idle(600); s.key('s2', 'down'); s.camapp.pump(); idle(1200); s.key('s2', 'up'); s.key('s1', 'up'); s.camapp.pump(); idle(800);
        p.startStillEncode = go;
        // (a request given to its handler again after a measure has the same source and kind)
        const own = list.slice(n).filter((q) => q.kind === 21 || q.kind === 3);
        out.shots.push({ kinds: own.filter((q, i) => i === 0 || q.kind !== own[i - 1].kind || q.source !== own[i - 1].source).map((q) => q.kind).join(), encodes: p.log.slice(e).map((r) => `${r.width}x${r.height} ${r.measure ? 'm' : 'e'}`), masks, image: s.storage.rec.images.at(-1) });
      }
      const v = openVolume((lba, k) => card.read(lba, k));
      out.file = (n) => { const f = v.find(`DCIM/100OMSYS/${n}`); return f ? v.data(f).subarray(0, f.size) : new Uint8Array(0); };
      out.used = pl.stand_ins_in_use();
    } catch (e) { out.stop = String(e?.message ?? e); } finally { try { pl.close_session(); } catch { /* closed */ } }
    return out;
  };
  const eq = (a, b) => a.length > 0 && a.length === b.length && a.every((v, i) => v === b[i]), strip = (b) => { const i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)); return b.subarray(i0[0x111].v, i0[0x111].v + i0[0x117].v); }, view = (b) => { const q = preview(b); return b.subarray(q.at, q.at + q.n); };
  const SETS = [[4, 1], [1, 1]], on = session('run', SETS), off = session(null, SETS);
  ok(on.stop === null && off.stop === null && on.shots.length === 2, `${MODEL}: both sessions record: ${on.stop?.slice(0, 600)} ${off.stop?.slice(0, 600)}`);
  if (on.stop !== null || off.stop !== null) return t;
  const [raw, both] = on.shots, ORF = ['3200x2400 m', '3200x2400 e', '160x120 e', '160x120 e'], JPG = ['5184x3888 m', '5184x3888 e', '1600x1200 m', '1600x1200 e', '1600x1200 e', '160x120 e', '160x120 e'];
  ok(raw.kinds === '21,3' && raw.encodes.join() === ORF.join(), `${MODEL}: RAW: the requests ${raw.kinds}, the encodes ${raw.encodes}`);
  ok(both.kinds === '21,3,3,21,3' && both.encodes.join() === [...JPG, ...ORF].join(), `${MODEL}: RAW + JPEG: the requests ${both.kinds}, the encodes ${both.encodes}`);
  ok(JSON.stringify(raw.masks) === JSON.stringify([[0x98380, 0x1191101], [0x98380, 0x1191101]]) && both.masks.length === 4 && both.masks[1].join() === [0x98080, 0x1190101].join() && both.masks[3].join() === raw.masks[0].join(), `${MODEL}: the .ORF's masks A and B: ${JSON.stringify([raw.masks, both.masks])}`);
  // (E146, E147: REC_RAWNR runs unit 11 once for the packet, before either picture; 4.3.126)
  const st = both.image.steps, rs = both.image.results ?? [];
  ok(st.run === 2 && st.run_status.join() === '0,0' && st.measures === 2 && st.encodes === 2 && st.unit11 === (MODEL === 'E143' ? 2 : 1) && rs.length === 2 && rs.every((r) => r.native) && rs[1].preview.w === 3200 && rs[1].thumb.len > 0,
    `${MODEL}: two runs natively, Orf_Result's lengths the library's: ${JSON.stringify([st, rs])}`);
  const [a, b, c, d] = ['P1010001.ORF', 'P1010002.ORF'].flatMap((n) => [on.file(n), off.file(n)]), jpg = on.file('P1010002.JPG');
  ok([[a, b], [c, d]].every(([x, y]) => eq(strip(x), strip(y)) && eq(view(x), view(y))) && jpg.length > 0, `${MODEL}: the .ORFs' strips and previews are those of a session without the run: ${[a, b, c, d, jpg].map((x) => x.length)}`);
  ok(['S-STILLENC', 'S-STILLMEAS', 'S-CIC'].every((n) => on.used.includes(n)) && !off.used.includes('S-STILLENC'), `${MODEL}: the stand-ins ${on.used.filter((n) => /STILL|CIC/.test(n))}`);
  const no = session('run', [[4, 1]], (p) => { const own = p.stillEncodeMasks.bind(p); p.stillEncodeMasks = () => own() && p.r(0x004) !== 0x98380; });
  ok(/UNKNOWN write 0x99900008/.test(no.stop ?? '') && no.shots.length === 0, `${MODEL}: control: without the .ORF's masks the picture stops at the codec's select: ${no.stop?.slice(0, 300)}`);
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

// a JPEG's luma, and the mean difference of two of one size (b's rows from the last to the first with `turned`)
const luma = (b) => { const f = decodeJpeg(b); return { w: f.width, h: f.height, y: f.components[0].samples }; };
const apart = (a, b, turned = false) => {
  if (a.w !== b.w || a.h !== b.h) return NaN;
  let d = 0;
  for (let y = 0; y < a.h; y++) for (let x = 0, v = (turned ? a.h - 1 - y : y) * a.w; x < a.w; x++) d += Math.abs(a.y[y * a.w + x] - b.y[v + x]);
  return d / (a.w * a.h);
};
// a session of host/session.mjs under control camapp 3, its card in memory and kept by a restart, and this file's steps
async function playback() {
  const { openSession } = await import('../host/session.mjs');
  const c = await openSession({ camapp: '3', nvram: 'off', say: () => {} });
  const go = (keys) => { for (const k of keys.split(' ')) { const r = c.step(k); if (!r.ok) throw new Error(`${k}: ${r.error}`); } };
  const P = {
    c, go,
    get s() { return c.player.session; },
    get ca() { return this.s.camapp; },
    get cic() { return this.s.lab.sim.m.devices.cic; },
    press: (k) => go(`${k}:down wait:100 ${k}:up wait:900`),
    shoot: () => go('s1:down wait:700 s2:down wait:500 s2:up s1:up wait:3000'),
    // a RAW file with the scene in it: a multiple exposure's frame (setting 266 at 2), and the mode off again after it
    framed(preset, quality) { this.s.set_group(10, quality); go(`scene:on scene:preset=${preset} SET:266=2 wait:400`); this.shoot(); go('SET:266=0 wait:500 s1:down wait:300 s1:up wait:2500'); },
    // the white balance and the aspect as the settings have them, and the gains of each shot's white-balance step from now on
    look(wb, aspect = 1) { this.s.set_group(9, wb); go(`SET:MODE_ASPECT_RATIO=${aspect} wait:300`); },
    gains() { const rec = this.s.storage.rec, step = rec.wb_step.bind(rec), seen = []; rec.wb_step = (...a) => { const r = step(...a); seen.push(r.gains.slice(0, 4).join()); return r; }; return seen; },
    files() { const card = this.s.storage.card, v = openVolume((lba, n) => card.read(lba, n)); return new Map(v.list(v.find('DCIM/100OMSYS')).filter((e) => /^P101/.test(e.name)).map((e) => [e.name, v.data(e).subarray(0, e.size)])); },
    // the request of `mode` as the play module would make it: true, taken, false, another's, or its refusal
    ask(mode) {
      const lab = this.s.lab, q = [...this.ca.module_queues].find((x) => /REC_EXEC_MAIN/.test(this.ca.queue_name(x))), block = lab.alloc(new Uint8Array(148), 4);
      lab.sim.write(block + 72, Uint8Array.of(mode & 0xFF, mode >> 8));
      try { return this.ca.raw_edit_request(q, { d1: 16, a0: block, mdr: 0 }); } catch (e) { return e.message; }
    },
  };
  return P;
}
const AUTO = [0, 8, 1, 1], PRESET = [1, 4, 1, 1], OTHER = [1, 11, 1, 1];         // the group 9's white balance: Auto, two presets
const DEV = ['H-RECEDIT', 'S-RAWDEV', 'A-RAWDEV-1'];

export async function rawEdit() {
  const t = tester(), { ok } = t;
  const { geometry } = await import('../src/lab/rawframe.mjs');
  const W = 5220, H = 3912, RAW = 0xb8000000;              // MM's first Bayer block (4.3.14), the shot's
  let P = null;
  try {
    P = await playback(); P.go('wait:500');
    const G = geometry(P.s.lab.sim), pitch = G.stride / 10 * 16;
    // the coded pixels of the shot's Bayer buffer
    const buffer = () => { const px = new Uint16Array(W * H), b = new Uint8Array(W / 10 * 16); for (let y = 0; y < H; y++) { P.s.lab.sim.m.devices.bus.read(RAW + y * pitch, b); unpackRow(b, 0, px, y * W, W); } return px; };
    P.framed('chart', [1, 1]);
    const n = P.cic.log.at(-1)?.length, want = buffer(), eq = (x) => x.every((v, i) => v === want[i]);
    ok([...P.files().keys()].sort().join() === 'P1010001.JPG,P1010001.ORF' && new Set(want).size > 200, `${MODEL}: the picture ${[...P.files().keys()]}, ${new Set(want).size} levels in its Bayer frame`);
    P.go('restart wait:500');
    const { ca, cic, press } = P, used = (re) => P.c.player.stand_ins_in_use().filter((x) => re.test(x)).join(), modes = () => ca.raw_edit?.runs.map((r) => r.mode).join() ?? '';
    press('play'); press('ok'); press('ok');
    ok(cic.runs === 0 && used(/CIC|RAWDEV|RECEDIT/) === '' && !eq(buffer()), `${MODEL}: (control) before the edit no codec run (${cic.runs}), no stand-in of the edit's (${used(/CIC|RAWDEV|RECEDIT/)}), and the buffer is not the frame`);
    press('ok');
    const run = cic.log.at(-1), dev = ca.raw_edit?.runs[0];
    ok(cic.runs === 1 && run?.op === 'decode' && run.length === n && run.dst === RAW, `${MODEL}: the edit expands the file's strip of ${n} bytes: ${JSON.stringify(run)}`);
    ok(eq(buffer()), `${MODEL}: the raw buffer holds the shot's frame`);
    ok(used(/CIC/) === 'H-CICINIT,S-CIC,A-CIC-1' && used(/RAWDEV|RECEDIT/) === DEV.join(), `${MODEL}: the stand-ins ${used(/CIC|RAWDEV|RECEDIT/)}`);
    ok(modes() === '4099' && dev.reply === 0 && dev.size.join() === '5184,3888' && dev.levels.black === 256 && dev.levels.white === 4095 && !dev.levels.wb.every((v) => v === 128), `${MODEL}: REC develops it for the screen by the file's levels: Modes ${modes()}, ${JSON.stringify(dev?.levels)}, ${dev?.size}`);
    ok(P.files().size === 2, `${MODEL}: no file before Yes: ${[...P.files().keys()]}`);
    press('ok');
    const f = P.files(), own = luma(f.get('P1010001.JPG')), b = f.get('P1010002.JPG'), made = b && luma(b);
    ok(modes() === '4099,4100' && [...f.keys()].sort().join() === 'P1010001.JPG,P1010001.ORF,P1010002.JPG', `${MODEL}: Yes: Modes ${modes()}, the card holds ${[...f.keys()]}`);
    ok(made && apart(own, made) < 3 && apart(own, made, true) > 20, `${MODEL}: the JPEG is the shot's picture: ${made?.w} x ${made?.h}, ${made && apart(own, made).toFixed(2)} levels from its own JPEG, upside down (control) ${made && apart(own, made, true).toFixed(2)}`);
    const i = i0of(b);
    ok(i === MODELS[MODEL], `${MODEL}: with the firmware's Exif header: Model ${i}`);
    const usb = P.ask(4115);
    ok(/RAW edit, Mode 4115: .*USB host/.test(usb) && P.ask(4096) === false && ca.raw_edit.asks.length === 0, `${MODEL}: (control) the USB transfer's request is refused by name, another passes: ${usb}`);
    // (what the codec leaves for a High Res Shot's .ORF: 524 units of 20 pixels a row)
    const { rec } = P.s.storage, single = rec.other_frame(RAW);
    cic.log.push({ ...run, blocks: [524, 520] });
    const wide = rec.other_frame(RAW);
    cic.log.pop();
    ok(single === null && /rows of 10480 pixels .* a High Res Shot's file is not developed/.test(wide), `${MODEL}: (control) a larger frame is refused by name, the file's own is not: ${wide} | ${single}`);
    press('menu'); P.go('s1:down wait:300 s1:up wait:1000');
    P.shoot();
    const after = [...P.files().keys()].sort().join();
    ok(/P1010003\.JPG/.test(after), `${MODEL}: a shot after the edit is recorded: ${after}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { P?.c.player.close_session?.(); } catch { /* closed */ } }
  return t;
}
// the Model of a JPEG's Exif block
const i0of = (b) => { const at = b ? Buffer.from(b.buffer, b.byteOffset, 4096).indexOf('Exif\0\0') + 6 : 5; if (at < 6) return null; const x = b.subarray(at), i0 = ifd(x, new DataView(x.buffer, x.byteOffset).getUint32(4, true)); return str(x, i0[0x110]); };

export async function rawLevels() {
  const t = tester(), { ok } = t;
  let P = null;
  try {
    P = await playback(); P.go('wait:500');
    const C = recWbCache(P.s.lab.image), keys = () => Array.from({ length: C.slots }, (_, n) => P.s.lab.sim.u32(C.base + C.stride * n + C.key) >>> 0);
    const key = (run) => P.s.lab.sim.u32(run.records[0] + C.record) & 0xFFFF, wb = (run) => run?.levels?.wb.join();
    // (PLAY opens at the last picture: the RAW file is the first, `back` before it)
    const edit = (back) => { P.look(PRESET, 9); for (const k of ['play', ...Array(back).fill('left'), 'ok', 'ok', 'ok', 'ok']) P.press(k); return P.ca.raw_edit.runs.slice(-2); };
    let seen = P.gains();
    P.look(AUTO, 9); P.framed('chart', [1, 1]);
    const auto = seen[0], before = keys();
    const [a, b] = edit(0), k = key(b);
    ok(a.mode === 4099 && b.mode === 4100 && before.filter((x) => x === k).length === 1, `${MODEL}: (control) the edit has the key ${k} of the shot before it: ${before.slice(0, 4)}`);
    ok(auto && wb(a) !== auto && wb(b) === wb(a), `${MODEL}: an edit at a preset after a shot at Auto has the preset's gains: ${wb(a)}, ${wb(b)}, the shot's ${auto}`);
    ok(keys().filter((x) => x === k).length === 1 && keys()[before.indexOf(k)] === k, `${MODEL}: the shot has its slot back: ${keys().slice(0, 4)}`);
    const f = P.files(), own = luma(f.get('P1010001.JPG')), made = luma(f.get('P1010002.JPG'));
    ok(own.w < own.h && made.w === own.w && made.h === own.h && b.size.join() === `${own.w},${own.h}`, `${MODEL}: at 3:4 the edit's file has the shot's size: ${made.w} x ${made.h}, the shot's ${own.w} x ${own.h}`);
    ok(apart(own, made) < apart(own, made, true) / 3, `${MODEL}: and its picture: ${apart(own, made).toFixed(1)} levels, upside down (control) ${apart(own, made, true).toFixed(1)}`);
    P.go('restart wait:500');
    seen = P.gains();
    const again = edit(1)[1], e = key(again);
    ok(wb(again) === wb(a), `${MODEL}: the same edit after a restart has the same gains: ${wb(again)}`);
    ok(!keys().includes(e), `${MODEL}: no slot is left under the edit's key ${e}: ${keys().slice(0, 4)}`);
    P.press('menu'); P.go('s1:down wait:300 s1:up wait:1000');
    const { rec } = P.s.storage, size = rec.picture_size.bind(rec);
    P.look(AUTO, 9); P.shoot();
    ok(seen.length > 0 && seen.every((g) => g === auto) && keys().includes(e), `${MODEL}: the shot after it, of the same key (control: ${keys().slice(0, 4)}), has Auto's: ${seen}`);
    rec.picture_size = () => size(1);
    let stop = null;
    try { edit(3); } catch (x) { stop = x.message; }
    ok(/its file is \d+ x \d+, the lab's picture at its aspect 1600 x 1200/.test(stop), `${MODEL}: (control) a size of another aspect is refused by name: ${stop}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { P?.c.player.close_session?.(); } catch { /* closed */ } }
  return t;
}

export async function rawOverlay() {
  const t = tester(), { ok } = t;
  let P = null;
  try {
    P = await playback(); P.go('wait:500');
    const { ca, cic, press } = P;
    const wbs = P.gains();
    P.look(PRESET); P.framed('chart', [1, 1]);
    const first = wbs[0];
    P.look(OTHER); P.framed('window', [4, 1]);
    press('play');                                                             // (ends the second frame, which is then recorded)
    const n = cic.runs, before = P.files();
    ok(n === 2 && cic.log.every((r) => r.op === 'encode') && before.size === 3, `${MODEL}: a RAW + JPEG and a RAW picture: ${JSON.stringify(cic.log.map((r) => r.op))}, ${[...before.keys()]}`);
    for (const k of ['play', 'ok', 'down', 'ok', 'ok', 'left', 'ok']) press(k);
    ok(cic.runs === n + 2 && cic.log.slice(n).every((r) => r.op === 'decode'), `${MODEL}: Image Overlay decodes both files: ${JSON.stringify(cic.log.slice(n))}`);
    const runs = () => ca.raw_edit?.runs ?? [], sum = runs()[0];
    ok(sum?.mode === 4101 && sum.reply === 0 && sum.shots.length === 3 && sum.stats === 2, `${MODEL}: REC adds the frames of two shots into a third's: ${JSON.stringify([sum?.mode, sum?.shots, sum?.stats])}`);
    const gains = sum.records.map((r) => { const b = P.s.lab.sim.read(r + sum.F.gain, 8); return [0, 2, 4, 6].map((k) => b[k] | b[k + 1] << 8).join(); });
    ok(first !== wbs.at(-1) && gains.slice(1).sort().join(';') === [first, wbs.at(-1)].sort().join(';'), `${MODEL}: each file's frame has its own gains: ${gains.slice(1).join('; ')}, the shots' ${first}; ${wbs.at(-1)}`);
    ok(runs().slice(1).map((r) => r.mode).join() === '4102' && P.files().size === 3, `${MODEL}: the sum for the screen: ${JSON.stringify(runs().slice(1).map((r) => [r.mode, r.size]))}, ${P.files().size} files`);
    press('ok'); press('ok'); P.go('wait:1500');
    const f = P.files(), added = [...f.keys()].filter((k) => !before.has(k)), name = added.find((k) => /\.JPG$/.test(k));
    ok(runs().at(-1).mode === 4097 && name, `${MODEL}: Yes: Mode ${runs().at(-1).mode}, the new files ${added}`);
    if (!name) return t;
    const chart = luma(before.get('P1010001.JPG')), both = luma(f.get(name)), { w, h } = chart;
    // the board's dark and light squares, a square's inner pixels alone by the chart's own file, in the pane and beside it
    const mean = (x0, x1, dark, pic) => {
      const at = (x, y) => chart.y[y * w + x], is = (v) => (dark ? v < 100 : v > 200);
      let v = 0, k = 0;
      for (let y = Math.round(h * 0.38); y < h * 0.62; y += 3) for (let x = Math.round(w * x0); x < w * x1; x += 3) if ([-12, 12].every((d) => is(at(x + d, y)) && is(at(x, y + d)))) { v += pic.y[y * w + x]; k++; }
      return k > 500 ? v / k : NaN;
    };
    const [own, sums] = [chart, both].map((p) => [[0.36, 0.64, true], [0.36, 0.64, false], [0.05, 0.28, true], [0.05, 0.28, false]].map((q) => mean(...q, p)));
    const seen = `dark and light in the pane, dark and light beside it: ${sums.map((v) => v.toFixed())}; the chart alone ${own.map((v) => v.toFixed())}`;
    ok(both.w === w && both.h === h && sums[0] > sums[2] + 60 && sums[1] > sums[0] + 15 && sums[3] > sums[2] + 80, `${MODEL}: both pictures are in the file: ${seen}`);
    ok(Math.abs(own[0] - own[2]) < 6, `${MODEL}: (control) the chart's own board is no brighter there: ${seen}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { P?.c.player.close_session?.(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const PARTS = [['--units', 'the RAW codec\'s units', cicUnits], ['--form', 'rec_ImgPro_Orf_Result\'s records', orfForm], ['--session', 'RAW and RAW + JPEG on the card', rawSession], ...(MODEL_INFO.card_fs?.second_slot ? [['--second', 'RAW and RAW + JPEG on the second card', rawSecond]] : []), ['--run', 'the image library\'s run for a RAW file (OM_EMU_REC_WB=run)', rawRun], ['--play', 'PLAY of a RAW picture', rawPlay], ['--edit', 'the RAW edit of a RAW picture', rawEdit], ['--levels', 'the RAW edit\'s white balance and size', rawLevels], ['--overlay', 'Image Overlay of two RAW pictures', rawOverlay]];
  const all = !PARTS.some(([o]) => process.argv.includes(o)), rs = [];
  for (const [o, n, f] of PARTS) if (all || process.argv.includes(o)) rs.push([n, await f()]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
