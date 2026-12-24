// A movie file on the card in playback (H-MOVPSTART, src/lab/playmod.mjs MoviePlayer; docs/hle-gaps/4.8.md 4.8.46):
// PLAY with control camapp 3 and the play module native. The files are built here (buildMov), an ISO QuickTime file with
// the vendor data the firmware's parser wants (0x5052afc4, its udta 0x5052b859); no camera's file is used.
//   movieUnits         without firmware: the built file's atoms nest and end where their sizes say, moov lies before
//                      mdat, each track's samples in the first mdat, the time code behind it; a control
//   playMovieSession   the process's model (E143, E146 or E147): PLAY shows the last file's movie view with the file's own
//                      thumbnail, movp_open, movp_get_file_info and movp_close return 0 to the play module and the
//                      record holds the file's size in pixels, rate, length and time code; LEFT, a file whose vendor
//                      halfword is not the camera's: refused, No Picture; LEFT, a second movie with other values and
//                      another thumbnail. With E143 the end of the way too: OK on the view, OK on its menu's
//                      Play Movie stops by name on CPU 1 at 0x50528cf8, the write to 0x98100c0c
//   playMovieControl   the mutant no-movpstart (the lab before): the same card, No Picture and no request answered
//   node emu/test/test_playmovie.mjs [--session]          (OM_EMU_MODEL=E146 or E147 for the other two)
import { fileURLToPath } from 'node:url';
import { jpegSegments } from '../refs/exif.mjs';
import { encodeJpeg as encodeOneTable } from './test_imgpipe.mjs';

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
// mdat (pictures, then sound), mdat (the time code's one sample). The picture samples are placeholders of the right
// form, not H.264 pictures: nothing here decodes them. fps whole; rate_code: the vendor data's code of it
// (0x5052b859's table: 3 = 25, 4 = 30); vendor: the halfword 0x518c4bdb checks
export function buildMov({ width = 1920, height = 1080, fps = 30, rate_code = 4, frames = 90, rate = 48000, vendor = 0xff05, thumb, screen, date = '2026:12:24 10:00:00', timecode = 0 }) {
  const TS = fps * 1000, STEP = 1000, dur = frames * STEP, spf = rate / fps, sound = frames * spf;
  const pictures = Array.from({ length: frames }, (_, i) => (i ? cat(u32(6), u8(0x41), zeros(5)) : cat(u32(40), u8(0x65), zeros(39))));
  const tkhd = (id, w, h, volume) => atom('tkhd', u32(0xf, 0, 0, id, 0, dur), zeros(8), u16(0, 0, volume, 0), MATRIX, u32(w * 65536, h * 65536));
  const mdhd = (scale, d) => atom('mdhd', u32(0, 0, 0, scale, d), u16(0, 0));
  const hdlr = (a, b) => atom('hdlr', u32(0), text(a), text(b), zeros(13));
  const dinf = atom('dinf', atom('dref', u32(0, 1), atom('url ', u32(1))));
  const sps = u8(0x67, 0x64, 0, 0x2a, 0xac, 0x2c, 0xac, 0x07, 0x80, 0x22, 0x7e, 0x54), pps = u8(0x68, 0xee, 0x3c, 0x80);
  const avcC = atom('avcC', u8(1, 0x64, 0, 0x2a, 0xff, 0xe1), u16(sps.length), sps, u8(1), u16(pps.length), pps);
  const avc1 = atom('avc1', zeros(6), u16(1), zeros(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zeros(32), u16(24, 0xffff), avcC);
  const sowt = atom('sowt', zeros(6), u16(1), zeros(8), u16(2, 16, 0, 0), u32(rate * 65536));
  const tmcd = atom('tmcd', zeros(6), u16(1), u32(0, 0, TS, STEP), u8(fps, 0));
  const stbl = (entry, n, delta, sizes, offsets, per, ...extra) => atom('stbl', atom('stsd', u32(0, 1), entry), atom('stts', u32(0, 1, n, delta)), ...extra,
    atom('stsc', u32(0, 1, 1, per, 1)), Array.isArray(sizes) ? atom('stsz', u32(0, 0, n, ...sizes)) : atom('stsz', u32(0, sizes, n)), atom('stco', u32(0, offsets.length, ...offsets)));
  const trak = (head, scale, d, kind, media, table) => atom('trak', head, atom('mdia', mdhd(scale, d), hdlr('mhlr', kind), atom('minf', media, hdlr('dhlr', 'url '), dinf, table)));
  // the vendor data: TAGS / OLYM (or OMDS) / prms, thmb, scrn (0x5052b8c4..0x5052bf9f)
  const prms = zeros(588), put = (at, b) => prms.set(b, at);
  put(18, text('OM Digital Solutions')); put(44, text('OM-1')); put(129, u16(vendor)); put(131, text(date)); put(157, text(date));
  const head = zeros(12);
  head[5] = rate_code << 4;
  const udta = atom('udta', atom('TAGS', head, atom('OLYM', atom('prms', prms), atom('thmb', u16(160, 120), u32(thumb.length), thumb), atom('scrn', u16(0), u32(screen.length), screen))));
  const ftyp = atom('ftyp', text('qt  '), u32(0), text('qt  '));
  const moov = (base) => {
    const at = [], sat = [];
    let o = base;
    for (const p of pictures) { at.push(o); o += p.length; }
    for (let i = 0; i < frames; i++) { sat.push(o); o += spf * 4; }
    return atom('moov', atom('mvhd', u32(0, 0, 0, TS, dur, 0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(4)),
      trak(tkhd(1, width, height, 0), TS, dur, 'vide', atom('vmhd', u32(1, 0, 0)), stbl(avc1, frames, STEP, pictures.map((p) => p.length), at, 1, atom('stss', u32(0, 1, 1)))),
      trak(tkhd(2, 0, 0, 0x100), rate, sound, 'soun', atom('smhd', u32(0, 0)), stbl(sowt, sound, 1, 4, sat, spf)),
      trak(tkhd(3, 0, 0, 0), TS, dur, 'tmcd', atom('gmhd', atom('gmin', u32(0), u16(0x40, 0x8000, 0x8000, 0x8000, 0, 0)), atom('tmcd', atom('tcmi', u32(0), zeros(20)))), stbl(tmcd, 1, dur, 4, [o + 8], 1)),
      udta);
  };
  const base = ftyp.length + moov(0).length + 8;
  return cat(ftyp, moov(base), atom('mdat', ...pictures, zeros(sound * 4)), atom('mdat', u32(timecode)));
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
const thumbOf = (c) => patches(160, 120, c), screenOf = (c) => patches(640, 480, c);
const TC1 = 0x1234, TC2 = 25 * 61 + 7;
const FIRST = () => buildMov({ thumb: thumbOf(COLOURS), screen: screenOf(COLOURS), timecode: TC1 });
const OTHER = (more = {}) => buildMov({ width: 1280, height: 720, fps: 25, rate_code: 3, frames: 250, thumb: thumbOf(SECOND), screen: screenOf(SECOND), timecode: TC2, ...more });

export function movieUnits() {
  const t = tester(), { ok } = t;
  for (const [name, b, frames, spf, tc] of [['the first movie', FIRST(), 90, 1600, TC1], ['the second', OTHER(), 250, 1920, TC2]]) {
    const list = atoms(b, 0, b.length), v = new DataView(b.buffer), top = list.filter((a) => !a.path.includes('/')), mdat = top[2];
    ok(top.map((a) => a.path).join(' ') === 'ftyp moov mdat mdat' && v.getUint32(top[3].at + 8) === tc, `${name}: ${top.map((a) => a.path)}, the time code ${v.getUint32(top[3].at + 8)}`);
    const co = list.filter((a) => a.path.endsWith('/stco')), offs = co.map((a) => Array.from({ length: v.getUint32(a.at + 12) }, (_, i) => v.getUint32(a.at + 16 + 4 * i)));
    ok(offs[0].length === frames && offs[0][0] === mdat.at + 8 && b[offs[0][0] + 4] === 0x65 && offs[0].slice(1).every((o) => b[o + 4] === 0x41) && offs[1].at(-1) + spf * 4 === mdat.at + mdat.size && offs[2][0] === top[3].at + 8,
      `${name}: the tracks' samples: ${offs.map((o) => `${o.length} from ${o[0]} to ${o.at(-1)}`).join('; ')}, mdat ${mdat.at} + ${mdat.size}`);
  }
  const cut = FIRST().slice();
  cut[29] ^= 0x40;                                 // a size byte of mvhd, moov's first atom
  let threw = '';
  try { atoms(cut, 0, cut.length); } catch (e) { threw = e.message; }
  ok(/does not fit/.test(threw), `the control, a wrong size inside moov: ${threw || 'read'}`);
  return { checks: t.checks, bad: t.bad };
}

// the play module's calls of the player's API and their returns (disassembly notation; E143 0x518b8c58, 0x518b8c6f,
// 0x518b8c78): the instruction after each; the record it gets (d3 at the second) and where its fields lie (X: read
// back from the files here): width, height, fps, the length in 1/600 s, the time code in seconds and frames
export const RETURNS = { E143: [0x518b8c5f, 0x518b8c76, 0x518b8c7f], E146: [0x518c772f, 0x518c7746, 0x518c774f], E147: [0x518cf614, 0x518cf62b, 0x518cf634] };
export const RECORD = { width: 2, height: 4, fps: 10, length: 16, timecode: 292 };
const NONE = 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE';
export const MOVIE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE';

async function openCard(files, extra = {}) {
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
    // 90 frames at 30: 3 s, 1800 of the record's 1/600 s; the time code 4660 frames, 155 s and 10 frames
    let gui = press('play', MOVIE), r = take(), off = shown(s, COLOURS);
    ok(gui === MOVIE && zero(r) && r.requests.slice(0, 3).join() === '0,2,1' && r.rec.width === 1920 && r.rec.height === 1080 && r.rec.fps === 30 && r.rec.length === 1800 && r.rec.timecode.join() === '155,10' && off === 0,
      `${MODEL}: PLAY, the 1920 x 1080 movie: ${gui}, ${show(r)}, ${off} of 12 patches of the thumbnail off`);
    // the vendor halfword: movp_open refuses it (0x518c4bdb), its record is not read
    gui = press('left', NONE); r = take();
    ok(gui === NONE && r.rcs[0].length > 0 && r.rcs[0].every((v) => v !== 0) && r.rcs[1].length === 0, `${MODEL}: the control, LEFT to the file with another vendor halfword: ${gui}, ${show(r)}`);
    gui = press('left', MOVIE); r = take(); off = shown(s, SECOND);
    ok(gui === MOVIE && zero(r) && r.rec.width === 1280 && r.rec.height === 720 && r.rec.fps === 25 && r.rec.length === 6000 && r.rec.timecode.join() === '61,7' && off === 0 && shown(s, COLOURS) > 6,
      `${MODEL}: LEFT to the 1280 x 720 movie: ${gui}, ${show(r)}, ${off} of 12 patches off`);
    ok(!s.cpu1.problem() && !s.cpu2.problem(), `${MODEL}: ${s.cpu1.problem() ?? s.cpu2.problem()}`);
    if (MODEL === 'E143') {
      const menu = press('ok', 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY');
      let stop = '';
      try { press('ok', ''); idle(1000); } catch (e) { stop = e.message; }
      ok(/WIZARD/.test(menu) && /core 1 fault 2 at 0x60549d18 address 0x98100c0c/.test(stop), `E143: OK, then OK on the menu: ${menu}, the stop: ${stop.slice(0, 200) || s.status().gui_name}`);
    }
  } catch (e) { t.bad.push(`${MODEL}: ${e.message.slice(-800)}`); }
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
  const rows = [['the built file', movieUnits()]];
  if (process.argv.includes('--session')) rows.push(['in play', await playMovieSession()], ['the control', await playMovieControl()]);
  console.log(`a movie file in playback: ${rows.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join('; ')}`);
  rows.flatMap(([, r]) => r.bad).forEach((b) => console.log('  ', b));
  process.exit(rows.some(([, r]) => r.bad.length) ? 1 : 0);
}
