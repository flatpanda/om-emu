// The compositors' OSD planes (src/dev/vsccompose.mjs drawOsdPlane, which kind 1's drawOsd and vsccompose2.mjs's kinds 2
// and 3 share) against the form they had until 2026-12-24 (plainOsd below: every pixel of every plane looked up and
// blended), without firmware: a machine on a blank image per board (E143 kind 1, E137 kind 2, E122 and E118 kind 3),
// its latched bank set word by word, composites of random planes:
//   up to three OSD planes over an image plane in YC 4:2:2 (sizes, places, steps, strides, the OSD order; most of a plane
//   one byte, as the GUI leaves it, or all of it random), palettes of random words: transparent, opaque, blended, with
//   bits above tra, never written; on E143 on the TFT's and the EVF's channel, there also at a level of the EVF's table
//   (A-EVFLEVEL-1), on kinds 2 and 3 at a level below, at and above full, with the opt-in A-EVFLEVEL-2 and without
//   every pixel of the composite, the error records, the notes and the header's counts are the plain form's
//   the control: a class table that takes tra 1 for transparent gives another plane
// and what the live view's frames go through on the way (E143's child): the debugger's word read, the bus's watch over
// a range, which a write through the bus or the CPU's window ends and a snapshot's restore does too.
// The model is fixed when src/ is imported, so the cases run in a child per board.
//   node emu/test/test_osdplane.mjs         (a child: OM_EMU_MODEL=E137 node emu/test/test_osdplane.mjs --child)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;
const BOARDS = ['E143', 'E137', 'E122', 'E118'], CASES = 60;

export function osdPlaneUnits() {
  const out = { checks: 0, bad: [] };
  for (const model of BOARDS) {
    const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: model }, encoding: 'utf8' });
    let res = null;
    try { res = JSON.parse(r.stdout.trim().split('\n').pop() ?? ''); } catch { /* reported below */ }
    if (r.status === 0 && Number.isInteger(res?.checks)) { out.checks += res.checks; out.bad.push(...res.bad.map((b) => `${model}: ${b}`)); } else {
      out.checks += 1; out.bad.push(`the ${model} child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`);
    }
  }
  return out;
}

async function child() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { STORE_BASE, PAL_BASE } = await import('../src/dev/vscdefs.mjs');
  const C1 = await import('../src/dev/vsccompose.mjs'), C2 = await import('../src/dev/vsccompose2.mjs');
  const kind = BOARD.vsc.kind, compose = kind === 1 ? C1.compose : C2.compose2;
  const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc;
  let seed = 20261224;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed >>> 8) / 2 ** 24 * n); };
  const pick = (a) => a[rnd(a.length)];

  // ---- the plain forms
  // one plane: entry(byte) gives {bad: 'unwritten' | 'outside' | 'field'} or {word}; the counts and the first bytes
  const mix = (a, b, t) => Math.floor((a * t + b * (31 - t) + 15) / 31);
  const plainOsd = (px, vw, pl, entry) => {
    const n = {}, first = {};
    for (let j = 0; j < pl.h; j++) for (let i = 0; i < pl.w; i++) {
      const x = pl.bytes[Math.floor(j * pl.sv / pl.uv) * pl.stride + Math.floor((i * pl.sh + 2048) / 4096)], e = entry(x);
      if (e.bad) { if (!n[e.bad]) { n[e.bad] = 0; first[e.bad] = x; } n[e.bad]++; continue; }
      const t = e.word >>> 24 & 31, at = (pl.y0 + j) * vw + pl.x0 + i, b = px[at];
      px[at] = [0, 8, 16].reduce((w, s) => w | mix(e.word >>> s & 255, b >>> s & 255, t) << s, 0);
    }
    return { n, first };
  };
  const plainImg = (px, vw, pl) => {
    const at = (r, s, comp) => pl.bytes[r * pl.stride + (comp === 0 ? 2 * s : 4 * (s >> 1) + (comp === 1 ? 1 : 3))];
    const across = (r, pos, comp) => { const s = Math.floor(pos / 4096), f = pos % 4096; return f ? Math.floor((at(r, s, comp) * (4096 - f) + at(r, s + 1, comp) * f + 2048) / 4096) : at(r, s, comp); };
    for (let j = 0; j < pl.h; j++) for (let i = 0; i < pl.w; i++) {
      const r = Math.floor(j * pl.sv / pl.uv), g = j * pl.sv % pl.uv;
      px[(pl.y0 + j) * vw + pl.x0 + i] = [0, 1, 2].reduce((w, c) => {
        const a = across(r, i * pl.sh, c);
        return w | (g ? Math.floor((a * (pl.uv - g) + across(r + 1, i * pl.sh, c) * g + pl.uv / 2) / pl.uv) : a) << 8 * c;
      }, 0);
    }
  };

  // ---- a random composite: the bank set, the expected picture, errors and notes, then compose
  const BG = 0x80800B, BUF = 0xA1000000, OX = 48, OY = 38;
  const run = (k) => {
    const c = kind === 1 ? 1 + k % 2 : 0, ch = v.ch[c], mf = v.mFlags(c), vw = 40 + rnd(160), vh = 20 + rnd(60), px = new Uint32Array(vw * vh).fill(BG);
    ch.m.fill(0); v.dbg.fill(0, mf, mf + ch.m.length);
    const reg = (off, value) => { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; };
    // a plane's place, steps and bytes (img: YC words' bytes, its rows in pairs at times), written at its buffer
    const plane = (p, img) => {
      const w = 1 + rnd(vw), h = 1 + rnd(vh), pl = { p, w, h, x0: rnd(vw - w + 1), y0: rnd(vh - h + 1), uv: img && c === 2 ? 8192 : 4096 };
      const step = () => pick([4096, 4096, 0x9FC, 0x800, 1 + rnd(0x3000)]);
      pl.sh = step(); pl.sv = step() * pl.uv / 4096;
      const cols = Math.ceil((w - 1) * pl.sh / 4096) + 2, rows = Math.ceil((h - 1) * pl.sv / pl.uv) + 1;
      pl.stride = Math.ceil((img ? 2 * cols + 4 : cols) / 128) * 128;
      pl.bytes = new Uint8Array(pl.stride * rows);
      const noise = (a, b) => { for (let i = a; i < b; i++) pl.bytes[i] = rnd(256); };
      if (img || rnd(4) === 0) noise(0, pl.bytes.length);
      else {
        pl.bytes.fill(pick([0, 127, 255, rnd(256)]));
        for (let r = rnd(8); r > 0; r--) { const y = rnd(rows), x = rnd(cols); noise(y * pl.stride + x, y * pl.stride + Math.min(cols, x + 1 + rnd(20))); }
      }
      if (img && rnd(2)) for (let r = 1; r < rows; r += 2) pl.bytes.copyWithin(r * pl.stride, (r - 1) * pl.stride, r * pl.stride);
      pl.base = BUF + 0x400000 * p;
      v.bus.write(pl.base, pl.bytes);
      return pl;
    };
    // a palette of n words from word index at of the channel's palette storage; mostly transparent, opaque or blended.
    // The first composite's are never written (on kinds 2 and 3 the storage is made at the first write)
    const palette = (words, at, n) => {
      if (k === 0) return;
      for (let i = 0; i < n; i++) {
        const what = rnd(20), tra = what < 7 ? 0 : what < 12 ? 31 : what < 18 ? rnd(32) : what === 18 ? 32 + rnd(224) : 0;
        words[at + i] = (tra << 24 | rnd(1 << 24)) >>> 0;
        v.dbg[v.palFlags(c) + at + i] = what === 19 ? 0 : 1;
      }
    };
    const errors = [], notes = [];
    let palUnwritten = 0, drawn = 0, dma = 0;
    const planes = [plane(0, true), ...[3, 4, 5].map((p) => plane(p, false))].filter(() => rnd(5));
    for (const { p } of planes) { dma |= 0x20 >> p; drawn |= 1 << p; }
    const area = (pl) => [(pl.x0 + OX) << 16 | pl.w, (pl.y0 + OY) << 16 | pl.h];
    const osd = new Map();                  // p -> [entry(byte), palette offset, the first field byte's word]
    let order = [0, 1, 2, 3, 4, 5];
    if (kind === 1) {
      v.chanRegs = [];                      // (the register tables are read from the firmware image)
      const evf = c === 1 && rnd(2) === 1, cp2 = rnd(2) | rnd(2) << 4 | rnd(2) << 8;
      v.dbg[V.chanDbg(c, V.CH.ASSUME)] = evf ? 32 : 0;
      for (const [off, x] of [[0x720, 1 << 24], [0x730, 0], [0x420, OX << 16 | vw], [0x424, OY << 16 | vh], [0x63C, BG], [0x060, dma], [0x61C, 8], [0x638, 0x111111], [0x4C0, 0],
        [0x40C, 0x111], [0x410, 0x11], [0x4E0, cp2], [0x3D8, 0], [0x3DC, 0], [0x5E0, 0], [0x400, 0]]) reg(off, x);
      for (const pl of planes) {
        const q = pl.p % 3, o = pl.p >= 3, at = (img, sprite) => (o ? sprite : img) + 4 * q, rsz = o ? 0x534 + 0x18 * q : 0x4F0;
        const [a1, a2] = area(pl), level = o && evf && rnd(2) ? pick(C1.EVF_LEVELS) : 0;
        reg((o ? 0x450 : 0x42C) + 12 * q, a1); reg((o ? 0x450 : 0x42C) + 12 * q + 4, a2);
        reg(at(0x390, 0x39C), pl.base >>> 4); reg(at(0x3A8, 0x3B4), pl.stride / 128 << 3); reg(at(0x3C0, 0x3CC), pl.stride / 128 << 3);
        reg(at(0x620, 0x62C), level ? level << 1 : 0x100);
        [0x11, pl.sh, 0, pl.sv, 0, 0].forEach((x, i) => { if (i < 5 || o) reg(rsz + 4 * i, x); });
        if (!o) continue;
        reg(0x4D0 + 4 * q, 0x10F);
        const bank = (0x800 * q + (cp2 >>> 4 * q & 1 ? 0x400 : 0)) / 4, flags = v.palFlags(c) + bank;
        palette(ch.pal, bank, 256);
        const word = (x) => ch.pal[bank + x];
        osd.set(pl.p, { off: PAL_BASE + 4 * bank, word, index: (x) => x, entry: (x) => (!v.dbg[flags + x] ? { bad: 'unwritten' } : word(x) >>> 29 ? { bad: 'field' } : { word: level ? C1.evfLevelWord(word(x), level) : word(x) }) });
        if (level) notes.push([V.NOTE.ASSUMED, 0x62C + 4 * q]);
      }
    } else {
      const code = rnd(6), level2 = k % 2 === 1;
      v.dbg[V.chanDbg(c, V.CH.ASSUME)] = level2 ? 32 : 0;
      order = [0, 1, 2, ...[...C2.ORDER_CODES[code]].reverse().map((q) => 3 + q)];
      for (const [off, x] of [[0x0F8, OX << 16 | vw], [0x0FC, OY << 16 | OY], [0x100, vh], [0x190, BG], [0x1B0, kind === 2 ? 0x111111 : 0x111], [0x1B4, 0x11], [0x1A4, code], [0x030, dma], [0x080, 0]]) reg(off, x);
      for (const pl of planes) {
        const q = pl.p % 3, o = pl.p >= 3, a = (o ? 0x0C8 : 0x0A4) + 12 * q, rsz = o ? 0x148 + 0x18 * q : 0x104, [a1] = area(pl);
        reg(a, a1); reg(a + 4, (pl.y0 + OY) << 16 | (pl.y0 + OY)); reg(a + 8, pl.h);
        reg((o ? 0x044 : 0x038) + 4 * q, pl.base); reg((o ? 0x05C : 0x050) + 4 * q, pl.stride / 64);
        [0x11, pl.sh, 0, pl.sv, 0, 0].forEach((x, i) => { if (i < 5 || o) reg(rsz + 4 * i, x); });
        if (!o) { reg(0x194, 0x100); reg(0x068, pl.stride / 64); if (kind === 3 && !BOARD.vsc.levels) notes.push([V.NOTE.ASSUMED, 0x194]); continue; }
        const levels = kind === 2 || BOARD.vsc.levels, set = pick([0x100, 0xCC, 0x146]), planc = levels ? set : 0x100, dim = level2 && planc < 0x100;
        reg(0x2E0 + 4 * q, set);
        const flip = rnd(2), one = kind === 3 && q < 2, n = one ? 32 : 128;
        if (kind === 2) reg(0x364 + 8 * q, flip << 4); else if (q === 2) reg(0x1B8, flip << 4);
        const off = kind === 2 ? 0x800 + 0x800 * q + 0x200 * flip : one ? (q ? 0x680 : 0x600) : 0x800 + 0x200 * flip;
        const at = (off - STORE_BASE) / 4, flags = v.palFlags(c) + at, index = (x) => (one ? x : x & 0x7F);
        if (k > 0) ch.store ??= new Uint32Array((BOARD.vsc.store?.[1] ?? 0x4000) - STORE_BASE >> 2);
        palette(ch.store, at, n);
        const word = (x) => ch.store[at + index(x)];
        osd.set(pl.p, { off, word, index, entry: (x) => (index(x) >= n ? { bad: 'outside' } : !v.dbg[flags + index(x)] ? { bad: 'unwritten' } : word(x) >>> 29 ? { bad: 'field' } : { word: dim ? C1.evfLevelWord(word(x), planc >> 1) : word(x) }) });
        if (!levels || planc !== 0x100) notes.push([V.NOTE.ASSUMED, 0x2E0 + 4 * q]);
      }
    }
    ch.latched = true;
    for (const p of order) {
      const pl = planes.find((x) => x.p === p);
      if (!pl) continue;
      if (p < 3) { plainImg(px, vw, pl); continue; }
      const { off, word, index, entry } = osd.get(p), { n, first } = plainOsd(px, vw, pl, entry);
      if (n.unwritten) { errors.push([V.E.PAL_UNWRITTEN, off, n.unwritten, p, index(first.unwritten)]); palUnwritten += n.unwritten; }
      if (n.outside) errors.push([V.E.PAL_FIELD, off, n.outside, p, first.outside]);
      if (n.field) errors.push([V.E.PAL_FIELD, off, n.field, p, word(first.field)]);
    }
    const e0 = v.dget(V.D.ERR_TOTAL), n0 = v.dget(V.D.NOTE_TOTAL), status = compose(v, c), h = (i) => v.dget(V.D.HDR + 4 * i);
    const gotErrors = [], gotNotes = [];
    for (let i = e0; i < v.dget(V.D.ERR_TOTAL); i++) { const at = V.D.ERR_RING + 32 * (i % V.D.ERR_SLOTS); gotErrors.push([0, 12, 16, 20, 24].map((o) => v.dget(at + o))); }
    for (let i = n0; i < v.dget(V.D.NOTE_TOTAL); i++) { const at = V.D.NOTE_RING + 16 * (i % 512); gotNotes.push([v.dget(at), v.dget(at + 8) & 0xFFFF]); }
    const name = `case ${k}, channel ${c}, ${vw} x ${vh}, planes ${planes.map((pl) => `${pl.p}: ${pl.w} x ${pl.h} steps ${pl.sh} ${pl.sv}`).join(', ')}`;
    const off = px.findIndex((x, i) => x !== v.out[i]), sorted = (l) => JSON.stringify([...l].sort((a, b) => a[1] - b[1]));
    ok(status === 0 && h(7) === drawn && h(6) === 0, `${name}: status ${status}, drawn ${h(7)}, skipped ${h(6)}, ${JSON.stringify(gotErrors)}`);
    ok(off < 0, `${name}: pixel ${off % vw}, ${Math.floor(off / vw)} is ${v.out[off]?.toString(16)}, the plain form's ${px[off]?.toString(16)}`);
    ok(JSON.stringify(gotErrors) === JSON.stringify(errors) && h(4) === errors.length && h(5) === palUnwritten, `${name}: errors ${JSON.stringify(gotErrors)}, the plain form's ${JSON.stringify(errors)}`);
    ok(sorted(gotNotes) === sorted(notes), `${name}: notes ${JSON.stringify(gotNotes)}, expected ${JSON.stringify(notes)}`);
    return errors.length;
  };
  let withErrors = 0;
  for (let k = 0; k < CASES; k++) if (run(k)) withErrors++;
  ok(withErrors > CASES / 4 && withErrors < CASES, `${withErrors} of ${CASES} composites have an error record`);

  // the control: tra 1 taken for transparent
  {
    const pl = { w: 64, h: 8, x0: 0, y0: 0, base: BUF, stride: 128, sh: 4096, sv: 4096, uv: 4096, bytes: Uint8Array.from({ length: 1024 }, (_, i) => i & 3) };
    v.bus.write(BUF, pl.bytes);
    const words = new Uint32Array(256).fill(0x01FF00FF), cls = new Uint8Array(256).fill(C1.osdClass(0x01FF00FF, 1));
    words[0] = 0; cls[0] = C1.OSD.CLEAR;
    const want = new Uint32Array(512).fill(BG), draw = (table) => { const out = new Uint32Array(512).fill(BG); C1.drawOsdPlane(v.bus, out, 64, pl, words, table); return out.every((x, i) => x === want[i]); };
    plainOsd(want, 64, pl, (x) => ({ word: words[x] }));
    ok(draw(cls) && !draw(cls.map((x) => (x === C1.OSD.BLEND ? C1.OSD.CLEAR : x))), 'the control: a class table that takes tra 1 for transparent gives the same plane');
  }

  if (kind === 1) {
    // the word read of the debugger, against its byte read: RAM, the window onto the live-view bank, a device, none
    m.dbgWrite(0xA0001000, Uint8Array.of(1, 2, 3, 0xF4, 5));
    ok(m.dbgWord(0xA0001000) === 0xF4030201 && m.dbgWord(0xA0001001) === 0x05F40302, `dbgWord in RAM: ${m.dbgWord(0xA0001000).toString(16)}`);
    ok(m.dbgWord(0x9BB80000) === -1 && m.dbgWord(0xF0000000) === -1, 'dbgWord at a device\'s register and where nothing is: not -1');
    // the bus's watch: E143's live-view bank, outside the bus DRAM
    const bus = v.bus, bank = BOARD.lv_bank.base;
    ok(bus.watch(BUF, 64) === null && !bus.untouched(null), 'a range in the bus DRAM can be watched');
    let id = bus.watch(bank, 4096);
    bus.write(bank + 4096, new Uint8Array(8)); bus.write(bank - 8, new Uint8Array(8));
    ok(bus.untouched(id), 'writes beside the range end the watch');
    bus.write(bank - 7, new Uint8Array(8));
    ok(!bus.untouched(id), 'a write of the range\'s first byte does not end the watch');
    id = bus.watch(bank, 4096);
    const snap = m.snapshot(), was = id;
    ok(bus.untouched(id) && !bus.untouched(id - 1), 'an earlier watch\'s id holds');
    id = bus.watch(bank, 4096);
    m.restore(snap);
    ok(!bus.untouched(id) && bus.untouched(was), 'after a restore the watch begun since still holds');
    bus.winregWrite(0x58, 0x13161514, 4, false);       // the CPU window onto 0x98000000
    m.dbgWrite(0xB8000000 + (bank & 0x7FFFFFF), Uint8Array.of(1));
    ok(!bus.untouched(was), 'a write through the CPU\'s window does not end the watch');
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--child')) { console.log(JSON.stringify(await child())); process.exit(0); }
  const r = osdPlaneUnits();
  console.log(`the OSD planes against their plain form: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.slice(0, 20).forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
