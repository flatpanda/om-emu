#!/usr/bin/env node
// High Res Shot's RAW files beyond the tripod's RAW + JPEG at 12 bits on one card, which test_highres.mjs raw has
// (docs/hle-gaps/4.3.md 4.3.118; src/lab/rec.mjs record, image_native, src/lab/hirescomp.mjs, src/lab/hireshand.mjs,
// src/dev/ciccodec.mjs):
//   hiresRawUnits (no firmware) the frame of 14 bits, nine pixels in 16 bytes, against this file's own reader of bits
//                 (A-RAWFRAME-2); the codec's unit with the depth code 10; the records of the jobs 8 and 14 and of the pass
//                 over the frame at 14 bits, and what is refused; the composed and the merged frame at 14 bits, four
//                 times the values of 12 with the means' fractions
//   hiresRawFiles (E143, E146, E147) one session each: a handheld shot at RAW + JPEG, the quality the camera sets with the
//                 mode; both kinds at RAW alone, one .ORI and nothing composed; both at 14 bits (E146, E147), the .ORF's
//                 size, depth and scale those of an OM-1 Mark II's own files; the second slot alone; Dual Same; Dual
//                 Independent with RAW + JPEG on one slot and a JPEG on the other, both ways round, each JPEG of its own
//                 slot's size. Each card is read back with refs/: exactly the files wanted, each RAW file's one strip decoded
//                 and equal to the frame the codec was given, the frames, the previews and the .JPG against the scene.
//                 The Card panel's sentence (sources.mjs) says what they hold.
//                 Controls: a strip of 14 bits is none of 12, two frames a cell aside do not agree; RAW alone on two
//                 cards ends by name, no file on either
//   node emu/test/test_hiresraw.mjs [units|files [CASE...]]
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { settingNames } from '../host/setnames.mjs';
import { decode, encode, paramsOf, packRow14, unpackRow14, unpackRow } from '../src/dev/ciccodec.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { openVolume } from '../refs/volume.mjs';
import { SOURCES, pictureSource } from '../src/lab/sources.mjs';
import { ifd } from './test_raw.mjs';
import { openLab, setRow, against } from './test_highres.mjs';

// a row of the frame's memory, read bit by bit: `bits` each from bit 0 of every 16 bytes on
const row = (b, bits, width) => {
  const per = Math.floor(128 / bits), out = new Uint16Array(width);
  for (let x = 0; x < width; x++) {
    const from = x % per * bits, at = Math.floor(x / per) * 16 + (from >> 3), three = b[at] | b[at + 1] << 8 | (b[at + 2] ?? 0) << 16;
    out[x] = three >> (from & 7) & (1 << bits) - 1;
  }
  return out;
};
// the .ORF of an OM-1 Mark II (raw.pixls.us 7265 and 7267 on a tripod, 7263 and 7269 handheld; X) by its kind and depth:
// the coded size, the developed part's corner and size
const CAMERA = { tripod: { 12: [10400, 7792], 14: [10386, 7792], crop: [8, 8, 10368, 7776] }, hand: { 12: [8180, 6132], 14: [8172, 6132], crop: [6, 6, 8160, 6120] } };
const ORI = [5220, 3912], ORI_CROP = [12, 12, 5184, 3888];
const JPG = { tripod: [10368, 7776], hand: [8160, 6120], small: [5184, 3888] };
const NO_PAIR = /a High Res Shot of the file types 2 and 2 for two cards: REC_FILE's list of files has none for RAW alone there/;

export async function hiresRawUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const { createMachine } = await import('../src/machine.mjs'), { BUS } = await import('../src/core/mem.mjs'), { RUN_NS } = await import('../src/dev/cic.mjs');
  const { jobRecord, passRecord, compose, COMPOSED14, frameBytes } = await import('../src/lab/hirescomp.mjs');
  const { record14, FrameSum, MERGED14, mergedBytes } = await import('../src/lab/hireshand.mjs');
  // the packing: two lines of the memory
  const px = Uint16Array.from({ length: 36 }, (_, i) => (i * 4099 + 77) & 0x3FFF), raw = new Uint8Array(64).fill(0xEE), back = new Uint16Array(36);
  packRow14(px, 0, raw, 0, 36); unpackRow14(raw, 0, back, 0, 36);
  ok(same(row(raw, 14, 36), px) && same(back, px) && [15, 31, 47, 63].every((k) => raw[k] < 0x40), `nine pixels of 14 bits in 16 bytes, the two bits over 0: ${row(raw, 14, 36).slice(0, 4)}, want ${px.slice(0, 4)}`);
  const twelve = new Uint16Array(40); unpackRow(raw, 0, twelve, 0, 40);
  ok(!same(twelve.subarray(0, 9), px.subarray(0, 9)), 'control: read as 12 bits it is another frame');
  // the codec's unit with the depth code 10, 18 pixels a unit of 32 bytes, both ways
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { cic: u, clock, bus } = m.devices, SRC = 0xb8000000, DST = 0xb8100000, BACK = 0xb8200000;
  m.stderr = () => {};
  const strip = encode(px, { width: 36, height: 1, depth: 14 }, paramsOf(14)), LIM = Math.ceil(strip.length / 32), mem = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return b; };
  const WORDS = { 0x84: SRC / 16, 0x88: 2 << 16 | 2, 0x8c: DST / 16, 0x90: 0, 0x94: LIM, 0xc0: 0, 0xc4: 10, 0xc8: 0, 0xcc: 5, 0xd0: 0x502, 0xd4: 0x304, 0xd8: 0x40302, 0xdc: 0xf07, 0xe0: 12, 0x100: 6, 0x104: 1 << 16 | 36, 0x108: 1 };
  const go = (w = {}) => { for (const [o, v] of Object.entries({ ...WORDS, ...w })) u.write(+o, v, 4, false); try { u.write(0x48, 1, 4, false); } catch (e) { if (e === BUS) return false; throw e; } clock.advance(u.pending.t_ns + RUN_NS, false); return true; };
  u.write(0x8, 508, 4, false);
  bus.write(SRC, raw);
  ok(go() && same(mem(DST, strip.length), strip) && same(decode(strip, { width: 36, height: 1, depth: 14 }, paramsOf(14)), px), `the unit codes the frame of 14 bits: ${strip.length} bytes`);
  ok(go({ 0xc0: 1, 0xe4: strip.length, 0x84: BACK / 16 }) && same(mem(BACK, 64), raw), 'and decodes it to the same memory');
  ok(!go({ 0xc4: 7, 0x100: 5 }) && !go({ 0xc4: 8 }), 'control: a width of 36 at 12 bits, and another depth code, are refused');
  // the records: job 8's on E146 at 14 bits (X), the pass's over its frame, job 14's
  const read = (words) => (a) => words[(a - 0x2000) / 4] ?? 0;
  const rec = [0x604c73d5, 0x62d92500, ...Array.from({ length: 8 }, (_, k) => 0xB8000000 + k * 0x1FFEC00), 0x081BBC00, 0x17CEFC00, 10440 * 65536 + 5360, 3912 * 65536 + 5208, 0xA2425980, 1], J = jobRecord(read(rec), 0x2000, true);
  ok(!J.skip && J.frame === COMPOSED14 && frameBytes(J.frame) === 144619520, `job 8's record at 14 bits: ${JSON.stringify(J.frame)}, ${J.skip}`);
  ok(/only .* 10480/.test(jobRecord(read(rec.with(15, 0)), 0x2000, true).skip) && /0 or 1/.test(jobRecord(read(rec.with(15, 2)), 0x2000, true).skip) && /10480/.test(jobRecord(read(rec), 0x2000, false).skip), 'its pitch with 12 bits, another flag, and that pitch where the record has no flag: refused');
  const pass = Object.assign([], { 0: 0x081BBC00, 4: 10440 * 65536 + 1034, 5: 7792 * 65536 + 10384, 22: 0x17F3FC00, 26: 1024 * 65536 }), P = passRecord(read(pass), 0x2000, COMPOSED14);
  ok(!P.skip && !P.single && P.bytes === 144619520 && /the format 1034/.test(passRecord(read(pass), 0x2000).skip), `the pass's record at 14 bits, refused for a frame of 12: ${JSON.stringify(P)}`);
  const R14 = [0x604c3f29, 0x62d3f2f4, 0x844cda00, 0xf4500400, 0x18ff5600, 0x09FFEC00, 0x28c0, 0x2890, 0x1e70, 0x2880, 0x1e60, 8280, 8172, 6132, 8160, 6120], M = record14(read(R14), 0x2000, true);
  ok(!M.skip && M.frame === MERGED14 && mergedBytes(M.frame) === 90263040 && /the sizes/.test(record14(read(R14), 0x2000).skip), `job 14's record at 14 bits: ${JSON.stringify(M.frame)}, ${M.skip}; E143's refused`);
  // the frames: eight that differ by one, and three whose mean has a third
  const SHIFTS = [[0, 0], [10, 0], [0, 10], [10, 10], [5, 5], [-5, 5], [5, -5], [-5, -5]], lines = SHIFTS.map((_, k) => { const b = new Uint8Array(8576); for (let o = 0; o < 8576; o += 16) for (let q = o; q < o + 15; q += 3) { const v = 1000 + k; b[q] = v; b[q + 1] = v >> 8 | (v & 15) << 4; b[q + 2] = v >> 4; } return b; });
  const values = (frame) => { const seen = new Set(); let n = 0; compose({ sources: SHIFTS.map((_, k) => (k + 1) * 0x4000000), to: 0, frame }, SHIFTS, (at) => lines[Math.floor(at / 0x4000000) - 1], (at, b) => { if (n++ % 1000 < 2) for (const v of row(b, frame?.bits ?? 12, 10384)) seen.add(v); }); return [...seen]; };
  const [c12, c14] = [values(undefined), values(COMPOSED14)];
  ok(c14.every((v) => v >= 4000 && v <= 4028) && c14.some((v) => v % 4) && c12.every((v) => v >= 1000 && v <= 1007), `the composed frame's values: ${c14.sort()} at 14 bits, ${c12.sort()} at 12`);
  const F = new FrameSum(), one = [1000, 1001, 1001].map((v) => { const b = new Uint8Array(8576); for (let o = 0; o < 8576; o += 16) for (let q = o; q < o + 15; q += 3) { b[q] = v; b[q + 1] = v >> 8 | (v & 15) << 4; b[q + 2] = v >> 4; } return b; });
  for (const b of one) F.add(() => b);
  const got = [new Set(), new Set()];
  [undefined, MERGED14].forEach((frame, k) => F.merged((y, b) => { if (y === 6131) for (const v of row(b, frame?.bits ?? 12, 8172)) got[k].add(v); }, frame));
  ok([...got[0]].join() === '1001' && [...got[1]].join() === '4003', `the merged frame of 1000, 1001 and 1001: ${[...got[0]]} at 12 bits, ${[...got[1]]} at 14 (4002.67)`);
  return { checks, bad };
}

// The sessions: kind, quality (null: the camera's own with the mode), bits, the cards: null one card; else the save
// setting (or 'second', the second slot alone) and, for Dual Independent, the second slot's quality [q, RAW];
// want: the kinds of file on each card, a JPEG with its size; stop: ended by name instead
const RAWJPEG = (kind) => ({ JPG: JPG[kind], ORF: true, ORI: true });
const CASES = {
  hand: { kind: 'hand', want: [RAWJPEG('hand')] },
  'hand-raw': { kind: 'hand', quality: 0, want: [{ ORI: true }] },
  'tripod-raw': { kind: 'tripod', quality: 0, want: [{ ORI: true }] },
  'hand-14': { kind: 'hand', bits: 14, want: [RAWJPEG('hand')] },
  'tripod-14': { kind: 'tripod', bits: 14, want: [RAWJPEG('tripod')] },
  'hand-second': { kind: 'hand', save: 'second', want: [{}, RAWJPEG('hand')] },
  'tripod-raw-second': { kind: 'tripod', quality: 0, save: 'second', want: [{}, { ORI: true }] },
  'tripod-same': { kind: 'tripod', save: 5, want: [RAWJPEG('tripod'), RAWJPEG('tripod')] },
  'tripod-raw-same': { kind: 'tripod', quality: 0, save: 5, stop: NO_PAIR, want: [{}, {}] },
  'tripod-jpeg-second': { kind: 'tripod', save: 3, second: [1, 0], want: [RAWJPEG('tripod'), { JPG: JPG.small }] },
  'hand-jpeg-first': { kind: 'hand', quality: 11, save: 3, second: [9, 1], want: [{ JPG: JPG.small }, RAWJPEG('hand')] },
  'tripod-14-second': { kind: 'tripod', bits: 14, save: 3, second: [1, 0], want: [RAWJPEG('tripod'), { JPG: JPG.small }] },
};
const RUN = {
  E143: ['hand', 'hand-raw', 'tripod-raw', 'hand-second', 'tripod-raw-second', 'tripod-same', 'tripod-raw-same', 'tripod-jpeg-second', 'hand-jpeg-first'],
  E146: ['hand-raw', 'tripod-raw', 'hand-14', 'tripod-14', 'tripod-14-second', 'hand-jpeg-first'],
  E147: ['hand-raw', 'tripod-raw', 'hand-14', 'tripod-14'],
};

export async function hiresRawFiles(names = RUN[MODEL]) {
  const bad = [];
  let checks = 0;
  const { SdCard } = await import('../src/lab/sdcard.mjs'), { STORAGE } = await import('../src/lab/storage.mjs'), { API_SET } = await import('../src/lab/menu.mjs');
  const ids = settingNames(MODEL), id = (n) => ids.id(n), QUALITY = id('MODE_QUALITY'), holder = (c) => ({ open: () => c, save() {} });
  // two cards, each formatted by the firmware in a session of its own
  const pair = async () => {
    const cards = [new SdCard(), new SdCard()];
    for (const c of cards) { const y = await openLab({}, { card: holder(c) }); y.idle(1200); y.pl.close_session(); c.state = 'idle'; c.selected = false; c.bus4 = false; }
    return cards;
  };
  for (const name of names) {
    const C = CASES[name], bits = C.bits ?? 12, two = C.save !== undefined, tag = `${MODEL}, ${name}`, ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    let x = null;
    try {
      const cards = two ? await pair() : [new SdCard()];
      x = await openLab({}, two ? { card: holder(cards[0]), card2: holder(cards[1]) } : { card: holder(cards[0]) });
      const { pl, s, lab, ca, idle, key } = x, rec = s.storage.rec, { bus, cic } = lab.sim.m.devices;
      idle(1200);
      if (C.save === 'second') s.set(STORAGE.slots.record.slot, 1); else if (two) s.set(STORAGE.slots.record.mode, C.save);
      if (two) { ca.pump(); idle(300); }
      if (C.kind === 'hand') {
        if (lab.get(id('MODE_CUSTOM_SW_2')) !== id('MODE_PIXSHIFT_SR')) {   // (as test_highres.mjs highResSession)
          lab.call(API_SET, { d0: id('MODE_CUSTOM_SW_2'), d1: id('MODE_PIXSHIFT_SR') }, null, null, 50000000);
          s.settle('test MODE_CUSTOM_SW_2');
          const at = s.status().mode_dial_positions.map((p) => p.name);
          idle(300);
          for (const n of ['A', 'P']) { s.switch_input('mode_dial', at.indexOf(n)); ca.pump(); idle(1500); }
        }
        key('rec', 'down', 100); key('rec', 'up', 1500);
      } else setRow(x, id('MODE_PIXSHIFT_SR_MENU'), 1);
      const own = lab.get(QUALITY);
      ok(lab.get(id('MODE_PIXSHIFT_SR_MENU')) === (C.kind === 'hand' ? 2 : 1) && own === (C.kind === 'hand' ? 33 : 31), `the mode ${lab.get(id('MODE_PIXSHIFT_SR_MENU'))} and the quality ${own}, RAW + JPEG, the camera sets with it`);
      if (C.quality !== undefined) setRow(x, QUALITY, C.quality);
      if (bits === 14) { s.set(id('MODE_PIXSHIFT_SR_RAW_BITS'), 1); ca.pump(); idle(500); }
      if (C.second) { s.set_group(id('MODE_QUALITY_SLOT2'), C.second); idle(300); }
      pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
      idle(400);
      // the frames as the codec is given them, read with this file's own reader
      const given = [], code = cic.code;
      cic.code = function (run) {
        const depth = { 7: 12, 10: 14 }[run.depth], per = depth === 12 ? 10 : 9, width = run.blocks[1] * 2 * per, height = this.r(0x108), pitch = run.blocks[0] * 32, px = new Uint16Array(width * height), b = new Uint8Array(run.blocks[1] * 32);
        for (let y = 0; y < height; y++) { bus.read((run.src + y * pitch) >>> 0, b); px.set(row(b, depth, width), y * width); }
        given.push({ src: run.src, depth, width, height, px });
        return code.call(this, run);
      };
      let stop = null;
      try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
      const im = rec.images.at(-1);
      ok(C.stop ? C.stop.test(stop ?? '') : stop === null && pl.phase === 'running', `${C.stop ? 'ends by name' : 'the session goes on'}: ${stop}`);
      const scene = C.stop ? null : s.picture_frame(ca.views.get(ca.images.at(-1).release)), frames = C.kind === 'hand' ? 1 : 2;
      for (const [k, want] of C.want.entries()) {
        const v = openVolume((lba, n) => cards[k].read(lba, n)), dir = v.find('DCIM/100OMSYS'), files = new Map((dir ? v.list(dir) : []).filter((e) => /^P101/.test(e.name)).map((e) => [e.name, e]));
        ok([...files.keys()].sort().join() === Object.keys(want).sort().map((e) => `P1010001.${e}`).join(), `card ${k + 1} has ${[...files.keys()]}, want ${Object.keys(want)}`);
        const data = (e) => { const f = files.get(`P1010001.${e}`); return v.data(f).subarray(0, f.size); };
        if (want.JPG && files.has('P1010001.JPG')) {
          const pic = decodeJpeg(data('JPG')), near = against(pic, scene);
          ok(pic.width === want.JPG[0] && pic.height === want.JPG[1] && near.spread > 200 && near.far < near.spread / 20, `card ${k + 1}'s .JPG is ${pic.width} x ${pic.height}, at most ${near.far.toFixed(1)} of ${near.spread.toFixed(0)} from the scene`);
        }
        // a RAW file: its one strip to the file's end, decoded at the depth its maker note tells, is the frame the codec got
        const shown = {};
        for (const e of ['ORF', 'ORI']) if (want[e] && files.has(`P1010001.${e}`)) {
          const b = data(e), i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), mn = ifd(b, i0[0x8769].v)[0x927c].at, m = ifd(b, mn + 16, mn), ip = ifd(b, mn + m[0x2040].v, mn), cs = ifd(b, mn + m[0x2020].v, mn);
          const depth = e === 'ORF' ? bits : 12, [width, height] = e === 'ORF' ? CAMERA[C.kind][bits] : ORI, at = i0[0x111].v, n = i0[0x117].v, g = given.find((q) => (e === 'ORF' ? q.width > 6000 : q.width < 6000));
          ok(i0[0x100].v === width && i0[0x101].v === height && ip[0x611].v === depth && at + n === b.length, `card ${k + 1}'s .${e}: ${i0[0x100].v} x ${i0[0x101].v} of ${ip[0x611].v} bits, want ${width} x ${height} of ${depth}, one strip of ${n} bytes at ${at} to its end, ${b.length}`);
          const px = (d) => { try { return decode(b.subarray(at, at + n), { width, height, depth: d }, paramsOf(d)); } catch (err) { return err.message; } }, got = px(depth);
          let differ = typeof got === 'string' || !g || g.depth !== depth ? NaN : 0;
          if (differ === 0) for (let y = 0; y < height; y++) for (let i = 0; i < width; i++) if (got[y * width + i] !== g.px[y * g.width + i]) differ++;
          ok(differ === 0, `card ${k + 1}'s .${e} decodes to the frame the codec got: ${typeof got === 'string' ? got : `${differ} pixels differ`}`);
          if (depth === 14 && k === 0) ok(typeof px(12) === 'string', 'control: the strip of 14 bits is none of 12');
          const pv = decodeJpeg(b.subarray(mn + cs[0x101].v, mn + cs[0x101].v + cs[0x102].v)), near = against(pv, scene);
          ok(near.spread > 200 && near.far < near.spread / 20, `card ${k + 1}'s .${e}'s preview, ${pv.width} x ${pv.height}, at most ${near.far.toFixed(1)} of ${near.spread.toFixed(0)} from the scene`);
          if (differ === 0) shown[e] = { px: got, width, crop: e === 'ORF' ? CAMERA[C.kind].crop : ORI_CROP };
        }
        // the .ORF's frame shows what the .ORI's does, at 14 bits in four times its values: the red and the blue sites' means in
        // 16 x 12 cells of the developed parts
        if (shown.ORF && shown.ORI) {
          const means = ({ px, width, crop: [cx, cy, w, h] }, site) => Array.from({ length: 192 }, (_, c) => { let sum = 0; for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) sum += px[(cy + 2 * Math.floor((Math.floor(c / 16) + (j + 0.5) / 30) * h / 24) + site) * width + cx + 2 * Math.floor((c % 16 + (i + 0.5) / 30) * w / 32) + site]; return sum / 900; });
          const up = 1 << bits - 12, sites = [0, 1].map((q) => [means(shown.ORF, q).map((z) => z / up), means(shown.ORI, q)]), apart = (a, b) => Math.max(...a.map((z, i) => Math.abs(z - b[i])));
          const span = Math.min(...sites.map(([, b]) => Math.max(...b) - Math.min(...b))), miss = Math.max(...sites.map(([a, b]) => apart(a, b))), wrong = Math.min(...sites.map(([a, b]) => apart(a, [...b.slice(1), b[0]])));
          ok(span > 500 && miss < span / 20 && wrong > span / 4, `card ${k + 1}'s .ORF shows its .ORI, over ${up}: at most ${miss.toFixed(1)} apart of ${span.toFixed(0)}, (control) a cell aside ${wrong.toFixed(1)}`);
        }
      }
      if (C.stop) continue;
      // what REC made: the .ORI is the first frame's own; nothing composed for RAW alone; two JPEGs of two slots by their number
      const alone = C.quality === 0, first = frames === 1 ? 0x08000000 : 0xB8000000, jpegs = im.encodes.filter((e) => /^jpeg/.test(e.kind));
      ok(given.length === (alone ? 1 : 2) && given.at(-1).src === first && (alone ? im.reply.addr === 0 && !im.composition?.job && jpegs.length === 0 : im.reply.addr === im.encodes[0].addr), `the codec's runs from ${given.map((g) => `0x${g.src.toString(16)}`)}, REC_FILE's reply ${JSON.stringify(im.reply)}`);
      if (!alone) ok(jpegs.map((e) => e.slot).join() === (C.second ? '0,1' : ''), `the JPEGs by their slot: ${JSON.stringify(jpegs)}`);
      const used = pl.stand_ins_in_use();
      ok(used.includes('A-RAWFRAME-2') === (bits === 14) && used.includes('S-HIRESCOMP') === (C.kind === 'tripod' && !alone) && used.includes('S-HANDCOMP') === (C.kind === 'hand') && used.includes('S-CIC'), `the stand-ins in use: ${used.filter((n) => /HIRES|HANDCOMP|CIC|RAWFRAME/.test(n))}`);
      ok(pictureSource(used).endsWith(` ${SOURCES.highres}`), `the Card panel says what the RAW files hold: ${pictureSource(used).slice(-300)}`);
    } catch (e) { checks++; bad.push(`${tag}: ${e.stack.slice(0, 1200)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [part, ...names] = process.argv.slice(2), parts = { units: hiresRawUnits, files: () => hiresRawFiles(names.length ? names : undefined) };
  if ((part && !parts[part]) || names.some((n) => !CASES[n])) { console.error(`test_hiresraw.mjs: ${process.argv.slice(2).join(' ')}: not units, or files and of ${Object.keys(CASES).join(', ')}`); process.exit(2); }
  let bad = 0;
  for (const k of part ? [part] : Object.keys(parts)) {
    const r = await parts[k]();
    console.log(`High Res Shot's RAW ${k} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
