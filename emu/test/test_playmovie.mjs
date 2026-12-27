// A movie file on the card in playback (H-MOVPSTART, src/lab/playmod.mjs MoviePlayer; docs/hle-gaps/4.8.md 4.8.46):
// PLAY with control camapp 3 and the play module native. The files are built here (buildMov), an ISO QuickTime file with
// the vendor data the firmware's parser wants (0x5052afc4, its udta 0x5052b859); no camera's file is used.
//   movieUnits         without firmware: the built file's atoms nest and end where their sizes say, moov lies before
//                      an empty mdat, in the second one the time code's word, the pictures and the sound; a control
//   vdecUnits          without firmware: the movie decoder's register file (src/dev/vdec.mjs, A-VDEC-1) takes the
//                      driver's reset and set-up and refuses another operation by name, and the NACH units'
//                      flush (src/dev/bus.mjs, A-NACH-1); the refusals are the controls
//   vdecJobUnits       without firmware: the BACD half's header job (S-VDEC) on the lab's own stream (src/lab/movfile.mjs)
//                      written as the demuxer writes it: the answer, the interrupt and its acknowledge, a later
//                      picture with the parameter sets kept, a reset in a job; streams of another form, other
//                      operations and other set-ups are refused by name (the controls)
//   vdecPictureUnits   without firmware: the main half's jobs (S-VDEC, docs/hle-gaps/4.8.md 4.8.57) on a movie file of
//                      the lab's own: the header job's answer, the first picture's two planes against an independent
//                      reader (refs/mov.mjs) with the bytes beside them left as they were, a P picture in another
//                      frame, a reset sequence; frames, streams and orders that do not fit are refused (the controls)
//   playMovieSession   the process's model (E143, E146 or E147): PLAY shows the last file's movie view with the file's own
//                      thumbnail, movp_open, movp_get_file_info and movp_close return 0 to the play module and the
//                      record holds the file's size in pixels, rate, length and time code; LEFT, a file whose vendor
//                      halfword is not the camera's: refused, No Picture; LEFT, a second movie with other values and
//                      another thumbnail. Then OK on the view, OK on its menu's Play Movie: the camera's checks take
//                      the file (docs/hle-gaps/4.8.md 4.8.54), and CPU 1 stops by name at the decoder's first
//                      operation, as the file's stream is not of the form S-VDEC reads (High profile)
//   playMovieDecode    Play Movie of two files of the lab's own (movFile), at 25 a second without sound and at 24 with it,
//                      to the end (4.8.57): one BACD job, a header job and a job for each picture, the driver's
//                      results 0; the record of event 12294 names each picture's planes in the DRAM, the file's byte for
//                      byte (refs/mov.mjs); each frame of the pool comes back; the player's timer and the shown buffer go
//                      on once per picture; the display shows the picture; the camera is back at the view, the demuxer's
//                      error not reached. Then Play Movie again in the same session, to the end and stopped by MENU: the
//                      driver's next header job is 0x300. The control: an answer without the three bits the codec
//                      wants ends in the camera's warning, the main half not started
//   playMovieControls  the controls while a movie plays, by the keys (4.8.58), on a movie whose pictures and sound samples
//                      tell their number: to the end, the sound with its picture within a frame; OK pauses and goes on
//                      with the next picture; RIGHT, LEFT, the main dial, UP and DOWN in a pause step by intra
//                      pictures; RIGHT and LEFT in a play search, without sound, to the end and the start; UP and DOWN
//                      the volume, at the sound IC's output; MENU stops; 14 pictures at 23.976 a second play 13. The
//                      controls: the same file with one time code, whose step does not end, and the lab's time held
//                      over a dial's interrupt (src/lab/kernel.mjs), after which the session stops
//   playMovieForm      a file whose video track has no edit list: its view is shown, Play Movie ends in the camera's
//                      warning and the decoder is not touched (the control of the file's form)
//   playMovieControl   the mutant no-movpstart (the lab before): the same card, No Picture and no request answered
//   node emu/test/test_playmovie.mjs [--session | --controls]          (OM_EMU_MODEL=E146 or E147 for the other two)
import { fileURLToPath } from 'node:url';
import { jpegSegments } from '../refs/exif.mjs';
import { readMov, readAvc, atoms as boxes } from '../refs/mov.mjs';
import { encodeJpeg as encodeOneTable } from './test_imgpipe.mjs';
import { createMachine } from '../src/machine.mjs';
import { movFile, spsOf, PPS, pcmPicture, skipPicture } from '../src/lab/movfile.mjs';
import { JOB_NS, HEAD_BYTES } from '../src/dev/vdec.mjs';
import { BUS } from '../src/core/mem.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const u8 = (...v) => Uint8Array.from(v);
const u16 = (...v) => cat(...v.map((x) => u8(x >>> 8 & 255, x & 255)));
const u32 = (...v) => cat(...v.map((x) => u8(x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255)));
const zeros = (n) => new Uint8Array(n);
const text = (s, n = s.length) => { const out = new Uint8Array(n); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const atom = (type, ...parts) => { const b = cat(...parts); return cat(u32(b.length + 8), text(type), b); };
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

// the encoder's stream with its two Huffman tables under the ids 1 too: the play module's JPEG parse asks for all four
// (0x50429758: 0x3097 without them)
export function fourTables(b) {
  const segs = jpegSegments(b), sos = segs.at(-1).at;
  const more = segs.filter((s) => s.marker === 0xc4).flatMap((s) => { const c = [...b.subarray(s.at, s.at + 2 + s.length)]; c[4] |= 1; return c; });
  return cat(b.subarray(0, sos), u8(...more), b.subarray(sos));
}
// a w x h JPEG (4:2:2) of 4 x 3 flat patches, each [Y, Cb, Cr]
const patches = (w, h, colours) => {
  const p = [0, 1, 2].map(() => new Uint8Array(w * h));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) p[c][y * w + x] = colours[Math.floor(3 * y / h) * 4 + Math.floor(4 * x / w)][c];
  return fourTables(encodeOneTable(w, h, p, [2, 1], 4));
};

// a movie as the firmware's parser takes it: ftyp, moov (mvhd; avc1, sowt and tmcd tracks; udta with the vendor data),
// mdat (empty), mdat (the time code's one sample, the pictures, the sound). CPU 0's parser reads the time code 8 bytes
// past the end of the first mdat (0x5052b355..0x5052b36f) and CPU 1's demuxer goes on from it to the pictures. The
// picture samples are placeholders, a slice's first bits (first_mb_in_slice 0, slice_type 7 or 5, which the demuxer
// reads itself, 0x516e9908..0x516e99c3) and zeros: nothing here decodes them. The form is the one CPU 1's box walk
// 0x5175c6a7, its check 0x5176097b and the demuxer's open 0x516e488e take (docs/hle-gaps/4.8.md 4.8.54): ftyp's 16
// bytes, one edit in each track, the sound description's version 1, TAGS's first bytes, the time scales of RATES.
// rate_code: the vendor data's code of the rate (0x5052b859's table: 3 = 25, 4 = 30); vendor: the halfword 0x518c4bdb
// checks; edits: false leaves edts out
const RATES = { 3: [90000, 3600, 25], 4: [90000, 3003, 30] };          // rate_code -> time scale, frame time, nominal fps
export function buildMov({ width = 1920, height = 1080, rate_code = 4, frames = 90, rate = 48000, vendor = 0xff05, thumb, screen, date = '2026:12:24 10:00:00', timecode = 0, edits = true }) {
  const [TS, STEP, fps] = RATES[rate_code], dur = frames * STEP, sound = Math.floor(dur * rate / TS);
  const pictures = Array.from({ length: frames }, (_, i) => (i ? cat(u32(6), u8(0x41, 0x9a), zeros(4)) : cat(u32(40), u8(0x65, 0x88, 0x80), zeros(37))));
  const tkhd = (id, w, h, volume) => atom('tkhd', u32(0xf, 0, 0, id, 0, dur), zeros(8), u16(0, 0, volume, 0), MATRIX, u32(w * 65536, h * 65536));
  const mdhd = (scale, d) => atom('mdhd', u32(0, 0, 0, scale, d), u16(0, 0));
  const hdlr = (a, b) => atom('hdlr', u32(0), text(a), text(b), zeros(13));
  const dinf = atom('dinf', atom('dref', u32(0, 1), atom('url ', u32(1))));
  const sps = u8(0x67, 0x64, 0, 0x2a, 0xac, 0x2c, 0xac, 0x07, 0x80, 0x22, 0x7e, 0x54), pps = u8(0x68, 0xee, 0x3c, 0x80);
  const avcC = atom('avcC', u8(1, 0x64, 0, 0x2a, 0xff, 0xe1), u16(sps.length), sps, u8(1), u16(pps.length), pps);
  const avc1 = atom('avc1', zeros(6), u16(1), zeros(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zeros(32), u16(24, 0xffff), avcC);
  const sowt = atom('sowt', zeros(6), u16(1), u16(1), zeros(6), u16(2, 16, 0, 0), u32(rate * 65536, 1, 2, 4, 2));
  const tmcd = atom('tmcd', zeros(6), u16(1), u32(0, 0, TS, STEP), u8(fps, 0));
  const stbl = (entry, n, delta, sizes, offsets, per, ...extra) => atom('stbl', atom('stsd', u32(0, 1), entry), atom('stts', u32(0, 1, n, delta)), ...extra,
    atom('stsc', u32(0, 1, 1, per, 1)), Array.isArray(sizes) ? atom('stsz', u32(0, 0, n, ...sizes)) : atom('stsz', u32(0, sizes, n)), atom('stco', u32(0, offsets.length, ...offsets)));
  const trak = (head, scale, d, kind, media, table) => atom('trak', head, ...(edits ? [atom('edts', atom('elst', u32(0, 1, dur, 0, 0x10000)))] : []), atom('mdia', mdhd(scale, d), hdlr('mhlr', kind), atom('minf', media, hdlr('dhlr', 'url '), dinf, table)));
  // the vendor data: TAGS / OLYM (or OMDS) / prms, thmb, scrn (0x5052b8c4..0x5052bf9f)
  const prms = zeros(588), put = (at, b) => prms.set(b, at);
  put(18, text('OM Digital Solutions')); put(44, text('OM-1')); put(129, u16(vendor)); put(131, text(date)); put(157, text(date));
  const head = zeros(12);
  // class 3 and 2; the rate's code and 2; the size; the sound: 16 bit PCM at 48 kHz, two channels, 1536 kbit/s
  head.set([0x32, rate_code << 4 | 2, ...u16(width, height), 0x22, 2 << 5 | 18], 4);
  const udta = atom('udta', atom('TAGS', head, atom('OLYM', atom('prms', prms), atom('thmb', u16(160, 120), u32(thumb.length), thumb), atom('scrn', u16(0), u32(screen.length), screen))));
  const ftyp = atom('ftyp', text('qt  '), u32(0), text('qt  '), u32(0));
  const moov = (base) => {
    const at = [];
    let o = base + 4;
    for (const p of pictures) { at.push(o); o += p.length; }
    return atom('moov', atom('mvhd', u32(0, 0, 0, TS, dur, 0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(4)),
      trak(tkhd(1, width, height, 0), TS, dur, 'vide', atom('vmhd', u32(1, 0, 0)), stbl(avc1, frames, STEP, pictures.map((p) => p.length), at, 1, atom('stss', u32(0, 1, 1)))),
      trak(tkhd(2, 0, 0, 0x100), rate, sound, 'soun', atom('smhd', u32(0, 0)), stbl(sowt, sound, 1, 4, [o], sound)),
      trak(tkhd(3, 0, 0, 0), TS, dur, 'tmcd', atom('gmhd', atom('gmin', u32(0), u16(0x40, 0x8000, 0x8000, 0x8000, 0, 0)), atom('tmcd', atom('tcmi', u32(0), zeros(20)))), stbl(tmcd, 1, dur, 4, [base], 1)),
      udta);
  };
  const base = ftyp.length + moov(0).length + 16;
  return cat(ftyp, moov(base), atom('mdat'), atom('mdat', u32(timecode), ...pictures, zeros(sound * 4)));
}

// the built file read back by this small reader of its own
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'udta']);
function atoms(b, at, end, path = '') {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [];
  while (at < end) {
    const size = v.getUint32(at), type = String.fromCharCode(...b.subarray(at + 4, at + 8));
    if (size < 8 || at + size > end) throw new Error(`${path}${type} at ${at}: size ${size} does not fit in ${end - at}`);
    out.push({ path: path + type, at, size });
    if (CONTAINERS.has(type)) out.push(...atoms(b, at + 8, at + size, `${path}${type}/`));
    at += size;
  }
  return out;
}
const COLOURS = [[60, 128, 128], [200, 100, 140], [120, 160, 100], [90, 110, 180], [180, 128, 128], [70, 90, 150], [140, 150, 110], [220, 120, 120], [100, 170, 120], [160, 100, 100], [80, 140, 160], [130, 128, 128]];
const SECOND = COLOURS.map((c, i) => COLOURS[(i + 5) % 12]);
export const thumbOf = (c) => patches(160, 120, c), screenOf = (c) => patches(640, 480, c);
const TC1 = 0x1234, TC2 = 25 * 61 + 7;
const FIRST = () => buildMov({ thumb: thumbOf(COLOURS), screen: screenOf(COLOURS), timecode: TC1 });
const OTHER = (more = {}) => buildMov({ width: 1280, height: 720, rate_code: 3, frames: 250, thumb: thumbOf(SECOND), screen: screenOf(SECOND), timecode: TC2, ...more });

export function movieUnits() {
  const t = tester(), { ok } = t;
  for (const [name, b, frames, sound, tc] of [['the first movie', FIRST(), 90, 144144, TC1], ['the second', OTHER(), 250, 480000, TC2]]) {
    const list = atoms(b, 0, b.length), v = new DataView(b.buffer), top = list.filter((a) => !a.path.includes('/')), mdat = top[3];
    ok(top.map((a) => a.path).join(' ') === 'ftyp moov mdat mdat' && top[2].size === 8 && v.getUint32(mdat.at + 8) === tc, `${name}: ${top.map((a) => a.path)}, the time code ${v.getUint32(mdat.at + 8)}`);
    const co = list.filter((a) => a.path.endsWith('/stco')), offs = co.map((a) => Array.from({ length: v.getUint32(a.at + 12) }, (_, i) => v.getUint32(a.at + 16 + 4 * i)));
    ok(offs[0].length === frames && offs[0][0] === mdat.at + 12 && b[offs[0][0] + 4] === 0x65 && offs[0].slice(1).every((o) => b[o + 4] === 0x41) && offs[1][0] + sound * 4 === mdat.at + mdat.size && offs[2][0] === mdat.at + 8,
      `${name}: the tracks' samples: ${offs.map((o) => `${o.length} from ${o[0]} to ${o.at(-1)}`).join('; ')}, mdat ${mdat.at} + ${mdat.size}`);
  }
  const cut = FIRST().slice();
  cut[33] ^= 0x40;                                 // a size byte of mvhd, moov's first atom
  let threw = '';
  try { atoms(cut, 0, cut.length); } catch (e) { threw = e.message; }
  ok(/does not fit/.test(threw), `the control, a wrong size inside moov: ${threw || 'read'}`);
  return { checks: t.checks, bad: t.bad };
}

// the decoder's register file and the NACH flush, driven as the firmware's code does
export function vdecUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { vdec: u, bus } = m.devices, lines = [];
  m.stderr = (l) => lines.push(l);
  const refused = (f) => { try { f(); return false; } catch (e) { return e === BUS; } };
  ok(u !== undefined && u.cfg.base === 0x99400000 && !u.touched, 'the machine builds the units on the E143 board, untouched');
  for (const unit of [0, 1, 2]) {
    const at = unit << 16, wr = (o, v, w = 4) => u.write(at + o, v, w, false), rd = (o, w = 4) => u.read(at + o, w, false);
    ok(rd(0x18) === 0 && rd(0x8000) === 0, `unit ${unit}: a word reads 0 before the first write`);
    wr(0, 0); wr(8, 2); wr(0xa8, 1); wr(0xa0, 0); wr(0x18, 0x684); wr(0x8000, 0x8db0); wr(0x4178, 0); wr(0xb0, 0xa56b0020); wr(0xa0, 1); wr(0x800c, 0x1808);
    ok(rd(8) === 0 && rd(0xa8) === 0 && rd(0x18) === 0x684 && rd(0x8000) === 0x8db0 && rd(0x4000) === 0 && rd(0x8004) === 0 && rd(0xb0) === 0xa56b0020, `unit ${unit}: the reset and the set-up: the self-clearing bits read 0, the rest as written`);
    lines.length = 0;
    ok(refused(() => wr(0x4004, 0x200)) && u.refused.unit === unit && u.refused.stage === 'the main half' && lines.length === 1 && lines[0].includes(`the movie decoder's main half, unit ${unit}: ${unit ? 'only unit 0' : 'the operation 0x00000200'}`), `unit ${unit}: an operation of the main half is refused by name: ${lines}`);
    ok([() => wr(0, 2), () => wr(8, 1), () => wr(0xa8, 2), () => wr(0x8c, 0), () => rd(0x8010), () => rd(0x4010), () => wr(0x4010, 0), () => wr(0x8010, 0), () => wr(0x18, 0, 2), () => rd(0x18, 1), () => wr(0x154, 0), () => u.write(at + 0x18, 0, 4, true)].every(refused), `unit ${unit}: other words, values, widths, an answer without a job and a debugger write are refused`);
  }
  const nach = (o, v, w = 4) => bus.winregWrite(0xc00 + o, v, w, false), nr = (o, w = 4) => bus.winregRead(0xc00 + o, w, false);
  ok([0, 4, 8, 12].every((o) => { nach(o, 16); return nr(o) === 0; }) && bus.nach_flushes === 4, `a flush of each NACH unit is over at once: ${bus.nach_flushes}`);
  ok([() => nach(12, 1), () => nach(12, 17), () => nach(16, 16), () => nr(16), () => nach(12, 16, 2), () => nr(12, 1), () => bus.winregWrite(0xc0c, 16, 4, true)].every(refused) && bus.nach_flushes === 4, 'another value, a range word, another width and a debugger write are refused');
  return { checks: t.checks, bad: t.bad };
}

// The BACD half's header job. A stream as the demuxer writes it (0x516e9641, X: two zero bytes, then the units behind start
// codes) in the bus DRAM, the driver's writes in its order (X, docs/hle-gaps/4.8.md 4.8.56)
const annexB = (...units) => cat(zeros(2), ...units.flatMap((n) => [u8(0, 0, 0, 1), n]));
const noLength = (sample) => sample.subarray(4);
const [JW, JH] = [64, 40], flatRows = (w, h) => Array.from({ length: h }, (_, y) => Uint8Array.from({ length: 2 * w }, (_, i) => (i % 2 ? 128 : 16 + (i + 3 * y) % 200)));
export function vdecJobUnits() {
  const t = tester(), { ok } = t, AT = 0xa56b0020, IRQ = 305;
  const make = () => {
    const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { vdec: u, bus, intc, clock } = m.devices, lines = [], levels = [];
    m.stderr = (l) => lines.push(l);
    const set = intc.setLine.bind(intc);
    intc.setLine = (irq, v) => { if (irq === IRQ) levels.push(v); return set(irq, v); };
    const wr = (o, v) => u.write(o, v, 4, false), rd = (o) => u.read(o, 4, false);
    const start = (bytes, more = {}) => {
      bus.write(AT, bytes);
      const w = { 0xa0: 0, 0xa8: 1, 0x1c: 0, 0xe0: 3, 0xb0: AT, 0xb8: 0xba800000, 0xb4: 0xb8000000, 0xbc: 0xb8000000, 0xc0: 0xffffffff, 0xc4: 0xffffffff, 0xdc: 0x07070000, 0xa4: 3, 0xac: 0x3100, 0x8000: 0x8db0, 0x8008: 0x80000000, 0x800c: 0x1808, ...more };
      for (const o of [0xa0, 0xa8, 0x1c, 0xe0, 0xb0, 0xb8, 0xb4, 0xbc, 0xc0, 0xc4, 0xdc, 0xa4, 0xac]) wr(o, w[o]);
      if (more.start !== 0) wr(0xa0, 1);
      for (const o of [0x8000, 0x8008, 0x800c]) wr(o, w[o]);
      wr(more.unit ?? 0x8004, more.op ?? 0x100);
    };
    return { u, clock, lines, levels, wr, rd, start };
  };
  const refusedAs = (f, why) => { try { f(); return `not refused`; } catch (e) { if (e !== BUS) return e.message; } return why; };
  const frame = [JW, JH, flatRows(JW, JH)], sps = spsOf([JW, JH], 90000, 3003), intra = noLength(pcmPicture(frame)), skip = (n) => noLength(skipPicture(n, [JW, JH]));
  const { u, clock, levels, wr, rd, start } = make(), t0 = clock.t;
  start(annexB(sps, PPS, intra));
  ok(u.jobs === 1 && rd(0xe4) === 0 && refusedAs(() => rd(0x8010), 'x') === 'x' && u.due === t0 + JOB_NS, `the job runs: ${u.jobs}, its answer is not there yet`);
  clock.advance(t0 + JOB_NS - 1);
  ok(rd(0xe4) === 0 && !levels.includes(true), 'nothing before its time');
  clock.advance(t0 + JOB_NS);
  const words = () => [0x8010, 0x8014, 0x8024, 0x8104, 0x813c, 0x81b8].map(rd), hx = (l) => l.map((v) => v.toString(16)).join(' ');
  // 64 x 40: 4 x 3 macroblocks; frame_num of 16 bits
  ok(rd(0xe4) === 1 && levels.at(-1) === true && hx(words()) === '2300 270000 0 30200c0 0 0' && rd(0x8000) === 0x8db0 && rd(0x418) === 0, `the end: status ${rd(0xe4)}, the line ${levels.at(-1)}, the answer ${hx(words())}`);
  ok(u.last().types.join() === '7,8,5' && u.last().stream === AT && u.last().slice.type === 2, `what was read: ${JSON.stringify(u.last())}`);
  wr(0xe4, 1);
  ok(rd(0xe4) === 0 && levels.at(-1) === false, 'the status clears at once by writing 1, and the line falls');
  // the next picture, whose stream has the picture parameter set only: the sequence's is kept
  start(annexB(u8(9, 0x30), PPS, skip(1)));
  clock.advance(clock.t + JOB_NS);
  ok(u.last().types.join() === '9,8,1' && u.last().slice.type === 0 && u.last().slice.frame_num === 1 && rd(0x8104) === 0x030200c0 && rd(0x8014) === 0x70000 && rd(0x8024) === 0x40, `a P picture: ${JSON.stringify(u.last())}`);
  wr(0xe4, 1);
  // a reset ends a job without an answer
  start(annexB(sps, PPS, intra));
  wr(0xa8, 1); clock.advance(clock.t + 2 * JOB_NS);
  ok(rd(0xe4) === 0 && u.jobs === 3 && u.last().n === 2 && refusedAs(() => rd(0x8010), 'x') === 'x', 'a reset in a job: no status, no answer');
  // the controls: each refused by its name
  const high = sps.slice(), cabac = PPS.slice(), far = cat(u8(6, 5), new Uint8Array(HEAD_BYTES).fill(1));
  high[1] = 100; cabac[1] |= 0x20;                                                              // (ue 0, ue 0, entropy_coding_mode_flag)
  const b = noLength(skipPicture(1, [JW, JH])).slice(); b[1] = 0xa0;                               // (ue 0, ue 1: slice_type 1, B)
  for (const [what, bytes, more, want] of [
    ['a High profile stream', annexB(high, PPS, intra), {}, /profile_idc 100/], ['a CABAC stream', annexB(sps, cabac, intra), {}, /entropy_coding_mode_flag 1/],
    ['a P picture first', annexB(PPS, skip(1)), {}, /sequence parameter set 0, which has not come/], ['no parameter sets', annexB(intra), {}, /picture parameter set 0, which has not come/],
    ['a B picture', annexB(sps, PPS, b), {}, /slice_type 1/], ['filler data', annexB(sps, PPS, u8(12, 0xff, 0x80), intra), {}, /NAL unit type 12 \(filler data\)/],
    ['bytes that are no stream', u8(0, 0, 1 + 4, 7, 7, 7), {}, /starts with the byte 0x5/], ['no slice near', annexB(sps, PPS, far), {}, /no slice in the first 4096 bytes, NAL unit types 7 8 6/],
    ['the slice command', annexB(sps, PPS, intra), { op: 0x500 }, /only the header job/], ['another group', annexB(sps, PPS, intra), { 0x8000: 0x89b0 }, /only the header job/],
    ['a limit', annexB(sps, PPS, intra), { 0xc0: 0xa56c0000 }, /limits/], ['other enables', annexB(sps, PPS, intra), { 0xe0: 1 }, /A-VDECIE/], ['BACD\'s mask', annexB(sps, PPS, intra), { 0x1c: 0x40 }, /A-VDECIE/],
    ['no start', annexB(sps, PPS, intra), { start: 0 }, /without the start/], ['a stream outside the memory', annexB(sps, PPS, intra), { 0xb0: 0x10 }, /not in the DRAM/], ['unit 1', annexB(sps, PPS, intra), { unit: 0x18004 }, /unit 1: only unit 0/]]) {
    const x = make(), r = refusedAs(() => x.start(bytes, more), 'refused');
    ok(r === 'refused' && x.u.refused?.stage === 'BACD' && want.test(x.u.refused.why) && x.lines.length === 1 && x.u.jobs === 0 && x.u.due === Infinity, `${what}: ${r}, ${x.u.refused?.why}`);
  }
  const two = make();
  two.start(annexB(sps, PPS, intra));
  ok(refusedAs(() => two.wr(0x8004, 0x100), 'x') === 'x' && /a job while one runs/.test(two.u.refused.why), `a job while one runs: ${two.u.refused?.why}`);
  return { checks: t.checks, bad: t.bad };
}

// The main half's jobs: a movie of the lab's own of 64 x 40, its samples as the demuxer writes them, the driver's words
// in its order (X, docs/hle-gaps/4.8.md 4.8.57)
const C12 = Array.from({ length: 12 }, () => [128, 128, 128]);
const movieOf = ([w, h], frames, { sound = null, rows = colourRows(w, h), code = 25, later = [] } = {}) => {
  const f = movFile({ code, frames, frame: [w, h, rows], later, sound, tc: { seconds: 61, frame: 7, drop: false, first: null }, clock: [2026, 12, 25, 10, 0, 0], model: 'om-emu', thumb: { size: [160, 120], jpeg: patches(160, 120, C12) }, screen: { size: [640, 480], jpeg: patches(640, 480, C12) } });
  return cat(...f.runs.map((r) => (typeof r === 'number' ? zeros(r) : r)));
};
// pairs Y Cb Y Cr whose luma and chroma change along both axes
const colourRows = (w, h) => Array.from({ length: h }, (_, y) => Uint8Array.from({ length: 2 * w }, (_, i) => (i % 2 ? 40 + ((i >> 2) * (i % 4 === 1 ? 5 : 3) + (i % 4 === 1 ? 7 : 11) * (y >> 1)) % 170 : 16 + ((i >> 1) + 3 * y) % 200)));
// the planes a file's pictures have by the independent reader, [Y, C] of the size it shows (C: pairs Cb Cr)
function planesOf(file) {
  const track = readMov(file).tracks.find((t) => t.type === 'vide'), pic = readAvc(file, track), [w, h] = [track.width, track.height], Y = new Uint8Array(w * h), C = new Uint8Array(w * h / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [l, b, r] = pic.sample(x, y); Y[y * w + x] = l; if (!(y & 1) && !(x & 1)) { C[(y >> 1) * w + x] = b; C[(y >> 1) * w + x + 1] = r; } }
  return { w, h, Y, C, pictures: pic.pictures.length };
}
// the bytes of a frame in memory that differ from them
const planesOff = (read, { w, h, Y, C }, y, c, pitch) => {
  let off = 0;
  for (const [at, p, rows] of [[y, Y, h], [c, C, h / 2]]) for (let j = 0; j < rows; j++) { const b = read(at + j * pitch, w); for (let i = 0; i < w; i++) if (b[i] !== p[j * w + i]) off += 1; }
  return off;
};
export function vdecPictureUnits() {
  const t = tester(), { ok } = t, AT = 0xa56b0020, IRQ = 304, PITCH = 128, CH = 48, FRAMES = [0xadf20000, 0xadf30000], file = movieOf([JW, JH], 3), want = planesOf(file);
  const frame = [JW, JH, colourRows(JW, JH)], sps = spsOf([JW, JH], 90000, 3600), intra = noLength(pcmPicture(frame)), skip = (n, size = [JW, JH]) => noLength(skipPicture(n, size));
  const make = () => {
    const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { vdec: u, bus, intc, clock } = m.devices, lines = [], levels = [];
    m.stderr = (l) => lines.push(l);
    const set = intc.setLine.bind(intc);
    intc.setLine = (irq, v) => { if (irq === IRQ) levels.push(v); return set(irq, v); };
    const wr = (o, v) => u.write(o, v, 4, false), rd = (o) => u.read(o, 4, false);
    const job = (bytes, frame, more = {}) => {
      bus.write(AT, bytes);
      const y = frame ?? 0xffffffff, c = frame === null ? 0xffffffff : frame + PITCH * CH;
      const w = { 0x1c: 0, 0x80: 3, 0x20: y, 0x24: c, 0x28: AT, 0x2c: frame === null ? 0xffffffff : y + PITCH * (CH - 1) + JW - 1, 0x30: frame === null ? 0xffffffff : c + PITCH * (CH / 2 - 1) + JW - 1,
        0x38: frame === null ? 0x0fff0fff : 0x00010001, 0x3c: frame === null ? 0xffff7fff : (CH - 1) << 16 | (JW - 1), 0x4000: 0x8db0, 0x4008: 0x80000000, 0x400c: frame === null ? 0x1808 : 0x1800, ...more };
      wr(0, 0); wr(8, 2);
      for (const [o, v] of Object.entries(w)) if (+o < 0x4000) wr(+o, v);
      wr(4, 1);
      if (more.start !== 0) wr(0, 1);
      for (const o of [0x4000, 0x4008, 0x400c]) wr(o, w[o]);
      wr(more.unit ?? 0x4004, more.op ?? (frame === null ? 0x100 : 0x700));
    };
    const done = () => { clock.advance(clock.t + JOB_NS); const s = rd(0x84), level = levels.at(-1); wr(0x84, 1); return s === 1 && level === true && rd(0x84) === 0 && levels.at(-1) === false; };
    const read = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return b; };
    return { u, bus, clock, lines, levels, wr, rd, job, done, read };
  };
  const refusedAs = (f) => { try { f(); return 'not refused'; } catch (e) { return e === BUS ? 'refused' : e.message; } }, hx = (l) => l.map((v) => v.toString(16)).join(' ');
  ok(want.w === JW && want.h === JH && want.pictures === 3, `the file by the independent reader: ${want.w} x ${want.h}, ${want.pictures} pictures`);
  const { u, bus, rd, job, done, read } = make(), words = () => [0x4010, 0x4014, 0x4024, 0x4108, 0x8c].map(rd);
  for (const f of FRAMES) bus.write(f - 64, new Uint8Array(PITCH * CH * 3 / 2 + 128).fill(0x5a));
  job(annexB(sps, PPS, intra), null);
  ok(refusedAs(() => rd(0x4010)) === 'refused' && rd(0x84) === 0, 'the header job runs: no answer and no status yet');
  // 64 x 40 of 48 coded rows: cropped below by 4 units of two samples
  ok(done() && hx(words()) === '2300 200000 0 80040000 0' && u.main_headers === 1 && u.pictures === 0, `the header job: its end through IRQ ${IRQ}, the answer ${hx(words())}`);
  job(annexB(sps, PPS, intra), FRAMES[0]);
  ok(read(FRAMES[0], 64).every((v) => v === 0x5a), 'the picture job: nothing in the frame before its end');
  let end = done(), off = planesOff(read, want, FRAMES[0], FRAMES[0] + PITCH * CH, PITCH);
  const beside = (f) => { let n = 0; read(f - 64, PITCH * CH * 3 / 2 + 128).forEach((v, i) => { const o = i - 64; if ((o < 0 || o >= PITCH * CH * 3 / 2 || o % PITCH >= JW) && v !== 0x5a) n += 1; }); return n; };
  ok(end && off === 0 && beside(FRAMES[0]) === 0 && hx(words().slice(0, 3)) === '2300 200000 0' && u.pictures === 1, `the picture job: ${off} bytes of the planes are not the file's, ${beside(FRAMES[0])} beside them written, the answer ${hx(words())}`);
  // a P picture, whose stream has the picture parameter set only, in another frame; the first one overwritten before it
  // (the reference is the unit's own copy, A-VDECREF)
  bus.write(FRAMES[0], new Uint8Array(PITCH * CH * 3 / 2).fill(0x33));
  job(annexB(u8(9, 0x30), PPS, skip(1)), FRAMES[1]);
  end = done(); off = planesOff(read, want, FRAMES[1], FRAMES[1] + PITCH * CH, PITCH);
  ok(end && off === 0 && beside(FRAMES[1]) === 0 && hx(words().slice(0, 3)) === '2300 0 40' && u.shown.at(-1).slice.frame_num === 1 && read(FRAMES[0], 64).every((v) => v === 0x33), `a P picture in the next frame: ${off} bytes differ, the answer ${hx(words())}`);
  // a second movie's header job: the driver leaves the picture job's bit 9 in the word it reads
  job(annexB(sps, PPS, intra), null, { op: rd(0x4004) & ~0xc00 | 0x100 });
  ok(rd(0x4004) === 0x300 && done() && hx(words()) === '2300 200000 0 80040000 0' && u.main_headers === 2 && u.pictures === 2, `the next header job, ${hx([rd(0x4004)])}: the answer ${hx(words())}`);
  // the control: a P picture may not leave one out
  ok(refusedAs(() => job(annexB(PPS, skip(3)), FRAMES[0])) === 'refused' && /frame_num 3 after 1/.test(u.refused.why) && u.pictures === 2, `the control, frame_num 3 after 1: ${u.refused?.why}`);
  const first = annexB(sps, PPS, intra), high = sps.slice(), run = noLength(skipPicture(1, [32, 16]));
  // (the second macroblock's mb_type: 25 is the byte 0x0d and a bit, no sample's value here; 0x0c makes it 23)
  const other = intra.slice(), second = other.indexOf(0x0d, 384);
  high[1] = 100; other[second] = 0x0c;
  for (const [what, bytes, frame, more, why] of [
    ['a P picture first', annexB(sps, PPS, skip(1)), FRAMES[0], {}, /without a picture before it/], ['a High profile stream', annexB(high, PPS, intra), null, {}, /profile_idc 100/],
    ['macroblocks not I_PCM', annexB(sps, PPS, other), FRAMES[0], {}, /macroblock 1 has mb_type 23/], ['a P picture that skips too few', annexB(sps, PPS, run), FRAMES[0], {}, /not of the form the lab decodes/],
    ['half a picture', annexB(sps, PPS, intra.subarray(0, 2000)), FRAMES[0], {}, /not of the form the lab decodes/], ['another size', first, FRAMES[0], { 0x3c: 31 << 16 | 63 }, /not the stream's 64 x 48/],
    ['two strides', first, FRAMES[0], { 0x38: 0x00010002 }, /strides not modelled/], ['another end', first, FRAMES[0], { 0x2c: FRAMES[0] + 1 }, /the ends are not/], ['a frame outside the memory', first, 0x1000, {}, /not in the DRAM/],
    ['a header job with a frame', first, null, { 0x38: 0x00010001 }, /a header job with a frame/], ['another operation', first, FRAMES[0], { op: 0x500 }, /only the header job and the picture job/], ['a header job with bit 10', first, null, { op: 0x500 }, /only the header job and the picture job/], ['a picture job with bit 3', first, FRAMES[0], { 0x400c: 0x1808 }, /only the header job and the picture job/],
    ['other enables', first, null, { 0x80: 1 }, /A-VDECIE/], ['the main half\'s mask', first, null, { 0x1c: 1 }, /A-VDECIE/], ['no start', first, null, { start: 0 }, /without the start/], ['unit 1', first, null, { unit: 0x14004 }, /unit 1: only unit 0/]]) {
    const x = make(), r = refusedAs(() => x.job(bytes, frame, more));
    ok(r === 'refused' && x.u.refused?.stage === 'the main half' && why.test(x.u.refused.why) && x.lines.length === 1 && x.u.due === Infinity && x.u.pictures === 0, `${what}: ${r}, ${x.u.refused?.why}`);
  }
  return { checks: t.checks, bad: t.bad };
}

// the play module's calls of the player's API and their returns (disassembly notation; E143 0x518b8c58, 0x518b8c6f,
// 0x518b8c78): the instruction after each; the record it gets (d3 at the second) and where its fields lie (X: read
// back from the files here): width, height, fps, the length in 1/600 s, the time code in seconds and frames
export const RETURNS = { E143: [0x518b8c5f, 0x518b8c76, 0x518b8c7f], E146: [0x518c772f, 0x518c7746, 0x518c774f], E147: [0x518cf614, 0x518cf62b, 0x518cf634] };
export const RECORD = { width: 2, height: 4, fps: 10, length: 16, timecode: 292 };
export const MENU = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', WARNING = 'SS_PLAY_MOVIE_SLIDE/ID_ST_MOVIE_WARNING';
const NONE = 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE';
export const MOVIE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE';

export async function openCard(files, extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { card } = await formatCard();
  cardPut(card, files.map((bytes, i) => ({ path: `DCIM/100OMSYS/P101000${i + 1}.MOV`, bytes })));
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', ...extra }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k, state) => {
    s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump();
    for (let i = 0; i < 40 && s.status().gui_name !== state; i++) idle(100);
    idle(600);
    return s.status().gui_name;
  };
  return { pl, s, lab, ca, idle, press };
}
// the shown thumbnail against its patches: the 12 patches' centres of the 800 x 600 picture in the 900 x 600 frame (Y, Cb,
// Cr each at most `most` off: the scaling and the JPEG's own quantizer)
function shown(s, colours, most = 6) {
  const [w, , px] = s.frame(), rgba = new Uint8Array(Uint32Array.from(px).buffer);
  return colours.filter((c, i) => { const at = 4 * ((100 + 200 * Math.floor(i / 4)) * w + 150 + 200 * (i % 4)); return c.some((v, k) => Math.abs(rgba[at + k] - v) > most); }).length;
}

export async function playMovieSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!RETURNS[MODEL]) throw new Error(`playMovieSession: ${MODEL}: only ${Object.keys(RETURNS).join(', ')} have the play module native`);
  let x = null;
  try {
    x = await openCard([OTHER(), OTHER({ vendor: 0x1234 }), FIRST()]);
    const { pl, s, lab, ca, press, idle } = x, mv = ca.play_native.movie, rcs = [[], [], []], records = [];
    ok(mv && mv.tids.length === 10 && pl.stand_ins_in_use().includes('H-MOVPSTART'), `${MODEL}: H-MOVPSTART: ${mv?.tids.map(([i, n]) => `${n} 0x${i.toString(16)}`).join(', ')}`);
    RETURNS[MODEL].forEach((at, i) => lab.observe(at, (l, r) => {
      rcs[i].push(r.d0 & 0xffff);
      if (i !== 1) return;
      const b = lab.sim.read(r.d3 >>> 0, 548), v = new DataView(b.buffer, b.byteOffset);
      records.push(Object.fromEntries(Object.entries(RECORD).map(([k, o]) => [k, k === 'length' ? v.getUint32(o, true) : k === 'timecode' ? [v.getUint32(o, true), v.getUint16(o + 4, true)] : v.getUint16(o, true)])));
    }, 'obs-movie'));
    const take = () => { const r = { rcs: rcs.map((l) => l.splice(0)), rec: records.splice(0).at(-1), requests: mv.requests.splice(0).map((q) => q.cmd) }; return r; };
    const zero = (r) => r.rcs.every((l) => l.length > 0 && l.every((v) => v === 0)), show = (r) => JSON.stringify(r);
    // 90 frames of 3003 at 90000: 3.003 s, 1801 of the record's 1/600 s; the time code 4660 frames, 155 s and 10 frames
    let gui = press('play', MOVIE), r = take(), off = shown(s, COLOURS);
    ok(gui === MOVIE && zero(r) && r.requests.slice(0, 3).join() === '0,2,1' && r.rec.width === 1920 && r.rec.height === 1080 && r.rec.fps === 30 && r.rec.length === 1801 && r.rec.timecode.join() === '155,10' && off === 0,
      `${MODEL}: PLAY, the 1920 x 1080 movie: ${gui}, ${show(r)}, ${off} of 12 patches of the thumbnail off`);
    // the vendor halfword: movp_open refuses it (0x518c4bdb), its record is not read
    gui = press('left', NONE); r = take();
    ok(gui === NONE && r.rcs[0].length > 0 && r.rcs[0].every((v) => v !== 0) && r.rcs[1].length === 0, `${MODEL}: the control, LEFT to the file with another vendor halfword: ${gui}, ${show(r)}`);
    gui = press('left', MOVIE); r = take(); off = shown(s, SECOND);
    ok(gui === MOVIE && zero(r) && r.rec.width === 1280 && r.rec.height === 720 && r.rec.fps === 25 && r.rec.length === 6000 && r.rec.timecode.join() === '61,7' && off === 0 && shown(s, COLOURS) > 6,
      `${MODEL}: LEFT to the 1280 x 720 movie: ${gui}, ${show(r)}, ${off} of 12 patches off`);
    ok(!s.cpu1.problem() && !s.cpu2.problem(), `${MODEL}: ${s.cpu1.problem() ?? s.cpu2.problem()}`);
    // Play Movie: the whole way through the file's checks and the demuxer to the decoder's first operation, which
    // S-VDEC refuses: the parameter sets here are a High profile stream's
    const menu = press('ok', MENU), dev = lab.sim.m.devices, flushes = dev.bus.nach_flushes;
    let stop = '';
    try { press('ok', ''); idle(1000); } catch (e) { stop = e.message; }
    const used = pl.stand_ins_in_use(), q = dev.vdec.refused;
    ok(menu === MENU && flushes === 0 && dev.bus.nach_flushes > 0 && /core 1 fault 2 at 0x[0-9a-f]{8} address 0x99408004 \(MEM, task 0x10[0-9a-f]{2}, .*\(the movie decoder's BACD half, unit 0: the stream at 0x[0-9a-f]{8} is not of the form the lab reads: profile_idc 100/s.test(stop)
      && q?.unit === 0 && q.value === 0x100 && used.includes('A-NACH-1') && used.includes('A-VDEC-1') && !used.includes('S-VDEC'),
    `${MODEL}: OK, then OK on the menu: ${menu}, ${dev.bus.nach_flushes} flushes, ${JSON.stringify(q)}, the stop: ${stop.slice(0, 900) || s.status().gui_name}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.message.slice(-800)}`); }
  finally { try { x?.pl.close_session(); } catch { /* stopped */ } }
  return { checks: t.checks, bad: t.bad };
}
// The way of a picture (disassembly notation), what each stands for and on which core; E146's and E147's are the same
// code 0xa000 and 0x14000 on, but for those given for each body (X: the 0x40 to 0x60 bytes around the driver's compared)
const DRIVER = { E143: 0, E146: 0xa000, E147: 0x14000 }, CODE = 0x10021020;
const ON = {
  RESULT: [0x51683bc2, 1],             // the BACD header result's return (0x516839f7)
  CODEC: [0x51684e80, 1],              // the codec's (0x51684d94, a3 the channels' states)
  HEADER: [0x51682794, 1],             // the main half's header job, and its result's return (0x51682a50)
  HEADER_RESULT: [0x51682b1e, 1],
  ERROR: [0x516eacf6, 1, { E147: 0x516feecc }],                  // the demuxer's error 0xab010003 (0x516ea950, E147 0x516feb26)
  RELEASE: [0x51727add, 1, { E147: 0x5173bcd7 }],
  PICTURE: [0x518c29bc, 0, { E146: 0x518d45e2, E147: 0x518dc4c7 }],    // MOVP's callback of event 12294 (a0: Y at +4, C at +8)
  TIMER: [0x518c2941, 0, { E146: 0x518d4567, E147: 0x518dc44c }],      // the player's own timer
};
const COUNT = 10;
// a movie's frame of 4 x 3 flat patches, as the thumbnails
const patchRows = (w, h, c) => Array.from({ length: h }, (_, y) => { const r = new Uint8Array(2 * w); for (let x = 0; x < w; x++) { const p = c[Math.floor(3 * y / h) * 4 + Math.floor(4 * x / w)]; r[2 * x] = p[0]; r[2 * x + 1] = p[1 + x % 2]; } return r; });
const probed = async (lab, on) => {
  const { MODEL } = await import('../src/fw/model.mjs'), { Debugger } = await import('../src/debug/debugger.mjs');
  const names = new Map(Object.entries(ON).map(([k, [at, core, own]]) => [((own?.[MODEL] ?? at + DRIVER[MODEL]) + CODE) >>> 0, [k, core]]));
  new Debugger(lab.sim, { lab, attached: true }).probes({ pcs: [...names].map(([pc, [, core]]) => ({ pc, core })) }, (r) => on(names.get(r.pc >>> 0)[0], r.regs));
};
const soundFor = (n, fps) => ({ rate: 48000, channels: 2, bytes: 2, runs: [Math.floor(n / fps * 48000) * 4] });
// Play Movie from the view to its end: what each part saw
async function playThrough(file, x, frameMs) {
  const { s, lab, ca, press, idle } = x, dev = lab.sim.m.devices, v = dev.vdec, want = planesOf(file), seen = { hits: {}, codec: [], bad: [], named: [], times: [], planes: [], states: [], screen: null };
  const read = (a, n) => { const b = new Uint8Array(n); dev.bus.read(a, b); return b; };
  await probed(lab, (k, r) => {
    seen.hits[k] = (seen.hits[k] ?? 0) + 1;
    if (k === 'RESULT' || k === 'HEADER_RESULT') seen.bad.push(r.d0);
    if (k === 'CODEC') seen.codec.push(r.d0, lab.sim.u32(r.a3 >>> 0));
    if (k === 'TIMER') seen.times.push(lab.lab_time() / 1e6);
    if (k !== 'PICTURE') return;
    seen.last = lab.lab_time() / 1e6;
    const p = v.shown.at(-1), rec = [lab.sim.u32((r.a0 + 4) >>> 0) >>> 0, lab.sim.u32((r.a0 + 8) >>> 0) >>> 0], of = v.shown.find((q) => q.y >>> 0 === rec[0]);
    seen.named.push([rec, of && of.c >>> 0 === rec[1] ? planesOff(read, want, rec[0], rec[1], p.pitch) : null]);
  });
  const jobs = [], main = v.main_job.bind(v);
  v.main_job = (off, value) => { const r = main(off, value); jobs.push([value, v.regs.get(0x38) >>> 0, v.regs.get(0x20) >>> 0]); return r; };
  seen.menu = [press('play', MOVIE), press('ok', MENU)].join();
  s.key('ok', 'down'); ca.pump(); idle(100); s.key('ok', 'up'); ca.pump();
  // (the shown plane's address, looked at each 5 ms; the camera is back at the view within the movie's length and 2 s)
  let playing = false;
  for (let t = 0; t < 2000 + want.pictures * frameMs; t += 5) {
    idle(5);
    const gui = s.status().gui_name, at = lab.vsc.bank(2, true).get('IMG1DMASADR') >>> 0;
    if (gui !== seen.states.at(-1)) seen.states.push(gui);
    if (gui === PLAYING && at !== seen.planes.at(-1)?.[1]) seen.planes.push([lab.lab_time() / 1e6, at]);
    if (gui === PLAYING && !playing && seen.planes.length > 1) {
      playing = true;
      const [w, h, px] = s.frame(), rgba = new Uint8Array(Uint32Array.from(px).buffer), high = Math.round(w * want.h / want.w), top = (h - high) >> 1;
      seen.screen = { size: [w, h], off: (c) => c.filter((p, i) => { const o = 4 * ((top + Math.floor(high * (1 + 2 * Math.floor(i / 4)) / 6)) * w + Math.floor(w * (1 + 2 * (i % 4)) / 8)); return p.some((q, k) => Math.abs(rgba[o + k] - q) > 2); }).length, band: rgba[4 * (5 * w + (w >> 1))] };
    }
    if (playing && gui === MOVIE) break;
  }
  return { ...seen, jobs, want };
}
const PLAYING = 'SS_PLAY_MOVIE_SLIDE/ID_ST_PLAY_MOVIE';
export async function playMovieDecode() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const [w, h] = [1280, 720], rows = patchRows(w, h, COLOURS), session = async (file, f) => {
    let x = null;
    try { x = await openCard([file]); await f(x); } catch (e) { t.bad.push(`${MODEL}: ${e.message.slice(0, 900)}`); }
    finally { try { x?.pl.close_session(); } catch { /* stopped */ } }
  };
  // (24 a second with sound: three chunks, 12 pictures' time no whole number of the demuxer's sound packets)
  for (const [n, fps, sound] of [[COUNT, 25, null], [26, 24, soundFor(26, 24)]]) {
    const file = movieOf([w, h], n, { rows, sound, code: fps }), ms = 1000 / fps, tag = `${MODEL}, ${n} pictures at ${fps} ${sound ? 'with' : 'without'} sound`;
    await session(file, async (x) => {
      const r = await playThrough(file, x, ms), v = x.lab.sim.m.devices.vdec, used = x.pl.stand_ins_in_use(), J = JSON.stringify;
      ok(r.menu === [MOVIE, MENU].join() && v.jobs === 1 && !v.refused && r.jobs.map((j) => j[0]).join() === [0x100, ...Array(n).fill(0x700)].join() && r.bad.length === 2 && r.bad.every((d) => d === 0) && r.codec.join() === '0,3',
        `${tag}: ${r.menu}, ${v.jobs} BACD job, the main half's jobs ${r.jobs.map((j) => j[0].toString(16))}, the header results ${r.bad}, the codec's ${r.codec}, ${J(v.refused)}`);
      ok(r.jobs.slice(1).every((j) => j[1] === (11 << 16 | 11)), `${tag}: the strides ${[...new Set(r.jobs.map((j) => j[1].toString(16)))]}, 1408 bytes in units of 128`);
      ok(r.named.length === n && r.named.every(([, off]) => off === 0), `${tag}: the record of event 12294 names each picture's two planes, the file's byte for byte: ${J(r.named)}`);
      const ys = r.jobs.slice(1).map((j) => j[2]), pool = new Set(ys);
      ok(pool.size < n / 2 && [...pool].every((y) => ys.filter((q) => q === y).length > 1) && r.hits.RELEASE >= n, `${tag}: ${pool.size} frames, each used again: ${ys.map((y) => y.toString(16))}, ${r.hits.RELEASE} releases`);
      const steps = r.times.slice(1).map((q, i) => q - r.times[i]), film = r.planes.filter(([q]) => q <= r.last + 2 * ms), shown = film.slice(1).map(([q], i) => q - film[i][0]);   // (the last picture's and the flip behind it: three periods later the player ends, 12293, and the view is drawn)
      ok(steps.length >= n - 1 && steps.every((q) => Math.abs(q - ms) < 2) && shown.length >= n - 8 && shown.slice(1).every((q) => Math.abs(q - ms) <= 25) && new Set(film.map((p) => p[1])).size === 3,
        `${tag}: the player's timer every ${J(steps.map((q) => +q.toFixed(1)))} ms, the shown buffer another one after ${J(shown.map((q) => +q.toFixed(1)))} ms, ${new Set(film.map((p) => p[1])).size} buffers`);
      ok(r.screen !== null && r.screen.off(COLOURS) === 0 && r.screen.off(SECOND) > 6 && r.screen.band < 20, `${tag}: the display shows the movie's picture between two dark bands: ${r.screen?.off(COLOURS)} of 12 patches off, ${J(r.screen)}`);
      ok(r.states.includes(PLAYING) && r.states.at(-1) === MOVIE && !r.hits.ERROR && !x.s.cpu1.problem() && !x.s.cpu2.problem(), `${tag}: the camera is back at the movie's view after the last picture: ${r.states}, the demuxer's error ${r.hits.ERROR ?? 0} times, ${x.s.cpu1.problem() ?? x.s.cpu2.problem()}`);
      const names = ['S-VDEC', 'A-VDEC-1', 'A-VDECIE', 'A-VDECDONE', 'A-VDECTIME', 'A-VDECCODE', 'A-VDECPATH', 'A-VDECREF', 'A-IMGPIPE-25', 'H-MOVPSTART'];
      ok(names.every((k) => used.includes(k)), `${tag}: the stand-ins in use, without ${names.filter((k) => !used.includes(k))}`);
      // Play Movie again in the same session: to its end, stopped by MENU in its fourth picture, to its end once more
      for (const stop of sound ? [0] : [0, 4, 0]) {
        const at = r.jobs.length, had = r.named.length, before = v.pictures, menu = x.press('ok', MENU), states = [];
        x.s.key('ok', 'down'); x.ca.pump(); x.idle(100); x.s.key('ok', 'up'); x.ca.pump();
        for (let i = 0; i < 2000 + n * ms && !(states.includes(PLAYING) && states.at(-1) === MOVIE); i += 10) {
          x.idle(10);
          const gui = x.s.status().gui_name;
          if (gui !== states.at(-1)) states.push(gui);
          if (stop && gui === PLAYING && v.pictures - before >= stop) { x.press('menu', MOVIE); states.push(x.s.status().gui_name); break; }
        }
        const jobs = r.jobs.slice(at).map((j) => j[0]), named = r.named.slice(had);
        ok(menu === MENU && states.includes(PLAYING) && states.at(-1) === MOVIE && !v.refused && jobs[0] === 0x300 && jobs.slice(1).every((j) => j === 0x700) && (stop ? jobs.length > stop && jobs.length <= n + 1 : jobs.length === n + 1 && named.length === n)
          && named.every(([, off]) => off === 0) && x.pl.phase === 'running', `${tag}: Play Movie again${stop ? ', stopped by MENU' : ''}: ${menu}, ${states}, the main half's jobs ${jobs.map((j) => j.toString(16))}, ${named.length} pictures, ${J(v.refused)}`);
      }
    });
  }
  // the control: the BACD half's answer without bits 16 to 18, which the codec wants (with sound: without, the camera goes
  // back to the view with no warning, X)
  await session(movieOf([w, h], COUNT, { rows, sound: soundFor(COUNT, 25) }), async (x) => {
    const v = x.lab.sim.m.devices.vdec, end = v.complete.bind(v), hits = {};
    v.complete = (now) => { const bacd = !v.pending.main; end(now); if (bacd) v.answer.set(0x8014, 1 << 21); };
    await probed(x.lab, (k) => { hits[k] = (hits[k] ?? 0) + 1; });
    const gui = [x.press('play', MOVIE), x.press('ok', MENU), x.press('ok', WARNING)].join();
    ok(gui === [MOVIE, MENU, WARNING].join() && v.jobs === 1 && v.main_headers === 0 && !v.refused && !hits.HEADER, `${MODEL}: the control, an answer without bits 16 to 18 of +0x8014: ${gui}, ${JSON.stringify(hits)}`);
  });
  return { checks: t.checks, bad: t.bad };
}
// The controls in a play, by the keys a user presses. The movie tells what it shows and plays: the first macroblock of
// chunk k is 20 + 10 k, so a picture's number is the chunk's first and the job's frame_num, and a sound sample is its own
// number. The lab's file has an intra picture and a time code every half second (src/lab/movfile.mjs)
const PAUSE = 'SS_PLAY_MOVIE_SLIDE/ID_ST_MOVIE_PAUSE', FORWARD = 'SS_PLAY_MOVIE_SLIDE/ID_ST_MOVIE_FORWARD', REWIND = 'SS_PLAY_MOVIE_SLIDE/ID_ST_MOVIE_REWIND', VOLUME = 'SS_PLAY_MOVIE_SLIDE/ID_ST_MOVIE_VOL';
const CHUNK = 13;                                // pictures in a chunk at 25 a second
const marked = (w, h, k) => { const rows = patchRows(w, h, COLOURS); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) rows[y][2 * x] = 20 + 10 * k; return rows; };
const counted = (n) => { const b = new Uint8Array(4 * n), v = new DataView(b.buffer); for (let i = 0; i < n; i++) { v.setInt16(4 * i, i & 0x7fff, true); v.setInt16(4 * i + 2, i >> 15, true); } return { rate: 48000, channels: 2, bytes: 2, runs: [b] }; };
async function controlled(x, chunk) {
  const { s, lab, ca, idle, press } = x, dev = lab.sim.m.devices, v = dev.vdec, port = dev.audio, seen = { pictures: [], sound: [], states: [] }, now = () => lab.lab_time() / 1e6;
  await probed(lab, (k, q) => {
    if (k !== 'PICTURE') return;
    const y = lab.sim.u32((q.a0 + 4) >>> 0) >>> 0, b = new Uint8Array(1), job = v.shown.findLast((p) => p.y >>> 0 === y);
    dev.bus.read(y, b);
    seen.pictures.push([now(), Math.round((b[0] - 20) / 10) * chunk + (job?.slice.frame_num ?? NaN)]);
  });
  const play = port.play.bind(port);
  port.play = (t) => { const r = play(t), p = port.playing; if (p) { const d = new DataView(p.bytes.buffer, p.bytes.byteOffset), n = p.bytes.length / 4; seen.sound.push([t / 1e6, n, d.getInt16(0, true) + 32768 * d.getInt16(2, true), d.getInt16(4 * n - 4, true) + 32768 * d.getInt16(4 * n - 2, true)]); } return r; };
  const gui = () => s.status().gui_name, look = () => { const g = gui(); if (g !== seen.states.at(-1)) seen.states.push(g); return g; };
  const until = (cond, ms) => { for (let t = 0; t < ms; t += 10) { look(); if (cond()) return true; idle(10); } return false; };
  const wait = (ms) => until(() => false, ms), key = (k) => { s.key(k, 'down'); ca.pump(); wait(100); s.key(k, 'up'); ca.pump(); };
  const clear = () => { seen.pictures.length = 0; seen.sound.length = 0; seen.states.length = 0; }, numbers = () => seen.pictures.map((p) => p[1]);
  // from the movie's view; a turned dial or a key and what is shown behind it; the sound's level at the output in dB
  const start = () => { const m = press('ok', MENU); clear(); key('ok'); return m === MENU && until(() => gui() === PLAYING, 2000); };
  const after = (act, ms) => { clear(); typeof act === 'string' ? key(act) : (s.dial_input(...act), ca.pump()); wait(ms); return numbers(); };
  const { outputGain } = await import('../src/lab/codecgain.mjs'), level = () => outputGain(s.audio_hw.codec.chip).left;
  return { ...x, v, seen, gui, until, wait, key, clear, numbers, start, after, level };
}
// The file (three whole chunks, no sound) with the first time code alone, as the lab wrote it before: the other two are
// cut out, and their two places in the track's table
function oneCode(b) {
  const v = new DataView(b.buffer), of = (box, type) => boxes(b, box.data, box.end).filter((x) => x.type === type).at(-1), sub = (at, n) => v.setUint32(at, v.getUint32(at) - n);
  const line = (box, ...path) => path.reduce((l, type) => [...l, of(l.at(-1), type)], [box]), moov = boxes(b).find((x) => x.type === 'moov'), stbl = ['mdia', 'minf', 'stbl'];
  const up = line(moov, 'trak', ...stbl, 'stco'), [stts, stsz] = ['stts', 'stsz'].map((k) => of(up.at(-2), k).data + 4), codes = readMov(b).tracks.at(-1).samples, at = [0, 1, 2].map((i) => codes.at(i)[0]);
  const first = boxes(b, moov.data, moov.end).find((x) => x.type === 'trak'), places = line(first, ...stbl, 'stco').at(-1).data + 4, own = up.at(-1).data + 4, mdat = boxes(b).at(-1);
  if (codes.count !== 3 || v.getUint32(stts) !== 1) throw new Error(`oneCode: ${codes.count} time codes`);
  [1, 1, codes.time].forEach((w, i) => v.setUint32(stts + 4 * i, w)); v.setUint32(stsz + 4, 1); v.setUint32(own, 1);
  for (const box of up) sub(box.data - 8, 8);
  sub(own + 4, 8); sub(mdat.data - 8, 8);
  for (let i = 0; i < 3; i++) sub(places + 4 + 4 * i, 8 + 4 * i);
  return Uint8Array.from(Buffer.concat([[0, own + 8], [own + 16, at[1]], [at[1] + 4, at[2]], [at[2] + 4, b.length]].map(([p, q]) => b.subarray(p, q))));
}
const inStep = (l, d) => l.length > 1 && l.slice(1).every((n, i) => n - l[i] === d), firsts = (l) => l.every((n) => n % CHUNK === 0);
export async function playMovieControls() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { MODEL } = await import('../src/fw/model.mjs');
  const [w, h] = [1280, 720], N = 100, frames = Array.from({ length: Math.ceil(N / CHUNK) }, (_, k) => [w, h, marked(w, h, k)]);
  const file = (n, code, sound) => movieOf([w, h], n, { rows: frames[0][2], later: frames.slice(1), code, sound });
  const session = async (bytes, chunk, f) => {
    let x = null;
    try { x = await openCard([bytes]); const c = await controlled(x, chunk); if (x.press('play', MOVIE) !== MOVIE) throw new Error('no movie view'); await f(c); } catch (e) { t.bad.push(`${MODEL}: ${e.message.slice(0, 900)}`); }
    finally { try { x?.pl.close_session(); } catch { /* stopped */ } }
  };
  await session(file(N, 25, counted(4 * 48000)), CHUNK, async (c) => {
    const { seen, after, numbers, gui, until, wait, key, start, level, v } = c, tag = `${MODEL}, ${N} pictures at 25 with sound`;
    // to the end: each picture in its turn, and the sound of picture n's time against the hand-over of n, which the
    // display shows a period later
    let on = start();
    until(() => gui() === MOVIE, 6000);
    let l = numbers();
    ok(on && l.length === N && l[0] === 0 && inStep(l, 1), `${tag}: played to the end: ${J(l)}`);
    const heard = seen.sound.filter(([, , a, b]) => b > a), at = (n) => { const k = heard.find(([, , a, b]) => a <= n * 1920 && n * 1920 <= b); return k ? k[0] + (n * 1920 - k[2]) / 48 : NaN; };
    const lead = seen.pictures.map(([q, n]) => at(n) - (q + 40)), last = heard.at(-1), end = last[0] + last[1] / 48, off = end - (seen.pictures.at(-1)[0] + 80);
    ok(lead.slice(2).every((q) => q > -5 && q < 40) && last[3] === 4 * 48000 - 1 && Math.abs(off) <= 40, `${tag}: picture and sound: the sound of a picture's time comes ${Math.min(...lead).toFixed(1)} to ${Math.max(...lead).toFixed(1)} ms behind the picture's showing, the last sample ${off.toFixed(1)} ms behind the last picture's period`);
    // OK pauses, the picture stays and the sound stops; OK goes on with the next picture
    on = start(); until(() => numbers().at(-1) >= 30, 3000);
    key('ok'); until(() => gui() === PAUSE, 500);
    const held = numbers().at(-1);
    wait(100);
    c.clear(); wait(400);
    ok(on && gui() === PAUSE && seen.pictures.length === 0 && seen.sound.length === 0, `${tag}: OK pauses at picture ${held}: ${gui()}, then ${numbers()}, ${seen.sound.length} slots of sound`);
    l = after('ok', 400);
    ok(gui() === PLAYING && l[0] === held + 1 && inStep(l, 1) && l.length > 5 && seen.sound.some(([, , a, b]) => b > a), `${tag}: OK goes on: ${gui()}, ${J(l)}`);
    // in a pause RIGHT, LEFT and the main dial step to the next and the last intra picture, UP and DOWN to the ends
    key('ok'); wait(300);
    const from = Math.floor(numbers().at(-1) / CHUNK) * CHUNK, steps = [];
    for (const act of ['right', 'right', 'left', ['main', 1], ['main', -1], 'down', 'left', 'up']) steps.push(after(act, 300));
    const want = [from + 13, from + 26, from + 13, from + 26, from + 13, 91, 78, 0];
    ok(gui() === PAUSE && J(steps) === J(want.map((n) => [n])), `${tag}: the steps in a pause from chunk ${from / CHUNK}: ${J(steps)}, not ${J(want)}`);
    l = after('ok', 500);
    ok(gui() === PLAYING && l[0] === 1 && inStep(l, 1), `${tag}: on from the first picture: ${J(l)}`);
    // RIGHT searches forward by intra pictures, once more faster; OK pauses there; LEFT searches back to the start
    const slow = after('right', 900).slice(-4), t1 = seen.pictures.slice(-3).map((p) => p[0]), g1 = gui(), quiet = seen.sound.at(-1)?.[0] < t1[0];
    ok(g1 === FORWARD && slow.length > 2 && firsts(slow.slice(1)) && inStep(slow.slice(1), CHUNK) && quiet, `${tag}: RIGHT in a play: ${g1}, ${J(slow)}, ${quiet ? 'without' : 'with'} sound`);
    const paused = after('ok', 300), g2 = gui(), again = after('ok', 200), g3 = gui();
    ok(g2 === PAUSE && g3 === PLAYING && inStep(again, 1), `${tag}: OK in the search: ${g2}, ${J(paused)}, once more ${g3}, ${J(again)}`);
    const back = after('left', 900).slice(-3), g4 = gui();
    ok(g4 === REWIND && firsts(back) && back.length > 0 && back.at(-1) < again.at(-1), `${tag}: LEFT in a play: ${g4}, ${J(back)}`);
    key('left'); until(() => gui() === MOVIE, 4000);
    ok(gui() === MOVIE && numbers().at(-1) === 0, `${tag}: LEFT once more, to the start and the view: ${gui()}, ${J(numbers())}`);
    // twice RIGHT: chunks left out, to the end and the view
    on = start(); wait(200); key('right'); wait(200);
    l = after('right', 0); until(() => gui() === MOVIE, 3000); l = numbers();
    ok(on && gui() === MOVIE && firsts(l) && l.length > 1 && l.slice(1).every((n, i) => n - l[i] >= 2 * CHUNK), `${tag}: RIGHT twice: ${gui()}, ${J(l)}`);
    // UP and DOWN: the volume, at the sound IC's output; then MENU stops, in a play, a pause and a search
    on = start(); wait(300);
    const levels = [level()], bars = [];
    for (const k of ['up', 'down', 'down', 'up']) { key(k); wait(150); bars.push(gui()); levels.push(level()); }
    ok(on && bars.every((g) => g === VOLUME) && levels[1] > levels[0] && levels[2] === levels[0] && levels[3] < levels[0] && levels[4] === levels[0] && until(() => gui() === PLAYING, 1500), `${tag}: UP, DOWN, DOWN, UP: ${bars}, ${J(levels)} dB, then ${gui()}`);
    const stops = [];
    for (const first of [null, 'ok', 'right']) {
      if (first) { on = start() && on; wait(200); key(first); wait(200); }
      const g = gui();
      key('menu'); until(() => gui() === MOVIE, 2000); c.clear(); wait(200);
      stops.push([g, gui(), seen.pictures.length]);
    }
    ok(on && J(stops) === J([[PLAYING, MOVIE, 0], [PAUSE, MOVIE, 0], [FORWARD, MOVIE, 0]]) && !v.refused && !c.s.cpu1.problem() && !c.s.cpu2.problem(), `${tag}: MENU in a play, a pause and a search: ${J(stops)}, ${J(v.refused)}`);
  });
  // three detents at once: the GUI waits for the step the first asked for, reads the two others behind it and takes no
  // step for them. A detent that comes then is a step again
  await session(file(N, 25, counted(4 * 48000)), CHUNK, async (c) => {
    const on = c.start(); c.until(() => c.numbers().at(-1) >= 4, 2000); c.key('ok'); c.wait(300);
    const turn = (which, n) => { const l = c.after([which, n], 300), e = c.s.steps.at(-1); return [l, e.dial_unread, [...c.lab.sim.read(Number(e.dial.word), 2)]]; };
    const got = [turn('main', 3), turn('main', 1), turn('sub', 3), turn('sub', -3)], want = [13, 26, 13, 26].map((n) => [[n], null, [0, 0]]);
    ok(on && c.gui() === PAUSE && J(got) === J(want), `${MODEL}: turns of 3 detents in a pause: ${J(got)}, not ${J(want)}`);
  });
  // 12 s at 4K, whose intra pictures would be more than 64 MiB with one in every third chunk: one in every fourth, for with
  // one in every fifth the second step is never answered, nor MENU behind it
  const [W4, H4] = [3840, 2160], big = Array.from({ length: 6 }, (_, k) => [W4, H4, marked(W4, H4, k)]);
  await session(movieOf([W4, H4], 300, { rows: big[0][2], later: big.slice(1), code: 25, sound: counted(12 * 48000) }), 4 * CHUNK, async (c) => {
    const on = c.start(); c.until(() => c.numbers().at(-1) >= 4, 3000); c.key('ok'); c.wait(300);
    const steps = ['right', 'right', 'right', 'up'].map((k) => c.after(k, 900));
    c.key('menu'); c.until(() => c.gui() === MOVIE, 2000);
    ok(on && J(steps) === J([[52], [104], [156], [0]]) && c.gui() === MOVIE, `${MODEL}: 12 s at 4K: the steps ${J(steps)}, then MENU: ${c.gui()}`);
  });
  // a period that is no whole 1/90000 s: the player leaves the last picture out (docs/hle-gaps/4.8.md 4.8.58)
  await session(file(14, 23, null), 12, async (c) => {
    const on = c.start();
    c.until(() => c.gui() === MOVIE, 2500);
    const l = c.numbers();
    ok(on && l.length === 13 && l[0] === 0 && inStep(l, 1), `${MODEL}: 14 pictures at 23.976 a second play 13: ${J(l)}`);
  });
  // the controls: the same pictures behind one time code for the whole movie, as the lab wrote it before: they play, and
  // at a step core 1 looks for the picture without end; and a dial's detent whose interrupt waits while the lab holds the time
  // (kernel.mjs _wait_untouched) does not come back
  const lost = oneCode(file(39, 25, null));
  await session(lost, CHUNK, async (c) => {
    const on = c.start(); c.until(() => c.numbers().at(-1) >= 4, 2000); c.key('ok'); c.wait(300);
    const g = c.gui();
    let stop = '';
    try { c.after('right', 1000); } catch (e) { stop = e.message; }
    ok(on && g === PAUSE && /core 1 ran \d+ turns at one idle point.*recorded with om-emu v2026\.12\.27 or earlier cannot be stepped or searched/s.test(stop), `${MODEL}: the control, a file with one time code: ${g}, then RIGHT: ${stop.slice(0, 300) || c.gui()}`);
  });
  await session(file(39, 25, null), CHUNK, async (c) => {
    const on = c.start(); c.until(() => c.numbers().at(-1) >= 4, 2000); c.key('ok'); c.wait(300);
    c.lab.lt._irq_waits = () => false; c.lab.sim.m.devices.intc.onKick = null;          // (a kick of another core ends the hold too)
    let stop = '';
    try { c.after(['main', 1], 300); } catch (e) { stop = e.message; }
    ok(on && /^dial main detent: stopped at .* fault=7/.test(stop), `${MODEL}: the control, the time held over the dial's interrupt: ${stop.slice(0, 200) || J(c.numbers())}`);
  });
  return { checks: t.checks, bad: t.bad };
}
export async function playMovieForm() {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await openCard([buildMov({ thumb: thumbOf(COLOURS), screen: screenOf(COLOURS), timecode: TC1, edits: false })]);
    const states = [x.press('play', MOVIE), x.press('ok', MENU), x.press('ok', WARNING)], v = x.lab.sim.m.devices.vdec;
    ok(states.join() === [MOVIE, MENU, WARNING].join() && !v.touched && !x.pl.stand_ins_in_use().includes('A-VDEC-1'), `the control, a movie without edit lists: ${states}, the decoder ${v.touched ? '' : 'not '}touched`);
  } catch (e) { t.bad.push(e.message.slice(-800)); }
  finally { try { x?.pl.close_session(); } catch { /* stopped */ } }
  return { checks: t.checks, bad: t.bad };
}
export async function playMovieControl() {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await openCard([FIRST()], { x_mutant: 'no-movpstart' });
    const gui = x.press('play', NONE);
    ok(gui === NONE && x.ca.play_native.movie === null && !x.pl.stand_ins_in_use().includes('H-MOVPSTART'), `the control without the movie player's tasks: ${gui}`);
  } catch (e) { t.bad.push(e.message.slice(-800)); }
  finally { try { x?.pl.close_session(); } catch { /* stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = [['the built file', movieUnits()], ['the decoder\'s registers', vdecUnits()], ['its header job', vdecJobUnits()], ['its pictures', vdecPictureUnits()]];
  if (process.argv.includes('--session')) rows.push(['in play', await playMovieSession()], ['the lab\'s own movie', await playMovieDecode()], ['a file of another form', await playMovieForm()], ['the control', await playMovieControl()]);
  if (process.argv.includes('--controls')) rows.push(['the controls in a play', await playMovieControls()]);
  console.log(`a movie file in playback: ${rows.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join('; ')}`);
  rows.flatMap(([, r]) => r.bad).forEach((b) => console.log('  ', b));
  process.exit(rows.some(([, r]) => r.bad.length) ? 1 : 0);
}
