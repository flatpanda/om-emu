// RAW and RAW + JPEG on the card (src/lab/rec.mjs image_native's type, src/dev/cic.mjs S-CIC, src/dev/imgpro.mjs's
// linear copy; docs/hle-gaps/4.8.md 4.8.36):
//   cicUnits    (firmware-free) S-CIC's register file: an encoder's start as the driver writes it ends after RUN_NS
//               with status bit 3 alone, no byte written, IRQ 280 high under the enable; the status is write 1 to
//               clear; refused: a second start in a run, a start with a parameter missing, the decoder, an unknown
//               offset, a halfword and a debugger write
//   rawSession  (E143) MODE_QUALITY and MODE_RAW set as a group to RAW, then to HQ + RAW, a picture each. The files
//               read back from the card (refs/volume.mjs) by this file's own TIFF reader: P1010001.ORF alone, then
//               P1010002.JPG and P1010002.ORF. An .ORF has the firmware's header (IIRO, Make, Model), its strip where
//               StripOffsets and StripByteCounts say, up to the file's end, holding S-RAWFRAME's frame byte for byte
//               (the border the firmware fills, rec_raw_fill_garbage_area, is 0 in the frame too), and the uncompressed
//               form's tags (rec_raw_cic_error's); the embedded preview decodes. The JPEGs decode. After the RAW
//               picture alone S-JPEGENC (the .ORF's preview) is listed and the picture's sentence says the .ORF
//               Controls: a frame shifted by one byte does not compare equal; the setting back to HQ alone gives one
//               .JPG and no codec run
//   node emu/test/test_raw.mjs [--units] [--session]
import { createMachine } from '../src/machine.mjs';
import { RUN_NS } from '../src/dev/cic.mjs';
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
  m.stderr = () => {};
  ok(u !== undefined && u.cfg.base === 0x9BE80000 && u.cfg.irq === 280 && !u.touched, 'the machine builds the unit on the E143 board with IRQ 280, untouched');
  const wr = (o, v, w = 4) => u.write(o, v, w, false), rd = (o) => u.read(o, 4, false);
  const refused = (f) => { try { f(); return false; } catch (e) { return e === BUS; } };
  const params = () => { for (const o of [0x84, 0x88, 0x8c, 0x90, 0x94, 0xc0, 0xc4, 0xc8, 0xcc, 0xd0, 0xd4, 0xd8, 0xdc, 0xe0, 0x100, 0x104, 0x108]) wr(o, 0); wr(0x84, 0xb800000); wr(0x8c, 0xabcb9e0); wr(0x94, 0xfff60); };
  const go = () => { wr(0x48, 16); wr(0x48, 1); };
  wr(0x8, 508);
  ok(refused(go) && u.runs === 0, 'a start with no parameter written is refused');
  params(); go();
  ok(u.runs === 1 && rd(4) === 0 && !irq() && refused(go), 'a start runs, no status yet; a second in the run is refused');
  const t0 = u.pending.t_ns;
  clock.advance(t0 + RUN_NS - 1, false);
  ok(rd(4) === 0, 'still running 1 ns before RUN_NS');
  clock.advance(t0 + RUN_NS, false);
  ok(rd(4) === 8 && irq() && u.log[0].src === 0xb8000000 && u.log[0].limit === 33549312, `the end: the limit's bit alone and IRQ 280 (${rd(4)}, ${JSON.stringify(u.log)})`);
  ok(rd(0x140) === 0, 'no length: nothing was coded');
  wr(4, 2047);
  ok(rd(4) === 0 && !irq(), 'the status written back clears it');
  params(); wr(0xc0, 1);
  ok(refused(go) && u.runs === 1, 'the decoder is refused');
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
const str = (b, e) => e ? String.fromCharCode(...b.subarray(e.at, e.at + e.n)).replace(/\0.*$/s, '').trim() : null;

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
    const orf = (name) => {
      const b = file(name);
      if (!b) { ok(false, `${name} is not on the card`); return null; }
      const i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), ex = i0[0x8769] ? ifd(b, i0[0x8769].v) : {}, mn = ex[0x927c];
      if (process.env.RAW_DUMP) for (const [w, x] of [['ifd0', i0], ['exif', ex]]) for (const [k, e] of Object.entries(x)) console.log(name, w, (+k).toString(16), JSON.stringify(e), e.type === 2 ? str(b, e) : '');
      ok(String.fromCharCode(...b.subarray(0, 4)) === 'IIRO' && str(b, i0[0x10f]) === 'OM Digital Solutions' && str(b, i0[0x110]) === MODELS[MODEL] && mn && str(b, { at: mn.at, n: 10 }) === 'OM SYSTEM',
        `${name}: the firmware's header (${String.fromCharCode(...b.subarray(0, 4))}, ${str(b, i0[0x10f])}, ${str(b, i0[0x110])}, the maker note ${mn && str(b, { at: mn.at, n: 10 })})`);
      const at = i0[0x111]?.v, n = i0[0x117]?.v, strip = b.subarray(at, at + n), same = (x) => Buffer.compare(Buffer.from(x.buffer, x.byteOffset, x.length), Buffer.from(frame.buffer, frame.byteOffset, frame.length)) === 0;
      ok(n === 33549312 && n === frame.length && at + n === b.length, `${name}: one strip of ${n} bytes at ${at} to the file's end ${b.length} (the frame's ${frame.length})`);
      ok(i0[0x100]?.v === 5360 && i0[0x101]?.v === 3912 && i0[0x103]?.v === 1, `${name}: the uncompressed form's tags: ${i0[0x100]?.v} x ${i0[0x101]?.v}, Compression ${i0[0x103]?.v}`);
      ok(same(strip), `${name}: the strip is S-RAWFRAME's frame byte for byte`);
      ok(!same(b.subarray(at - 1, at - 1 + n)), `${name}: (control) the file's bytes one before the strip are not the frame`);
      // the embedded pictures: the maker note's CameraSettings (0x2020) preview, its offsets from the maker note's
      // start
      const m = ifd(b, mn.at + 16, mn.at), cs = m[0x2020] ? ifd(b, mn.at + m[0x2020].v, mn.at) : {}, pv = cs[0x101]?.v, pl2 = cs[0x102]?.v;
      let px = null;
      try { px = decodeJpeg(b.subarray(mn.at + pv, mn.at + pv + pl2)); } catch (e) { px = String(e?.message ?? e); }
      ok(cs[0x100]?.v === 1 && px?.width > 0 && mn.at + pv + pl2 <= at, `${name}: the preview the maker note names (${pl2} bytes at ${mn.at + pv}) decodes: ${px?.width ? `${px.width} x ${px.height}` : px}`);
      return b;
    };
    const used = () => pl.stand_ins_in_use(), RAWS = ['S-CIC', 'A-CIC-1', 'H-CICINIT', 'S-JPEGENC'];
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
    const v = vol().check?.();
    ok(!v || v.length === 0 || v.ok !== false, `the volume checks: ${JSON.stringify(v)?.slice(0, 200)}`);
    if (process.env.RAW_DUMP) console.log('volume', JSON.stringify(v)?.slice(0, 300));
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.includes('--units') && !process.argv.includes('--session'), rs = [];
  if (all || process.argv.includes('--units')) rs.push(['the RAW codec\'s units', cicUnits()]);
  if (all || process.argv.includes('--session')) rs.push(['RAW and RAW + JPEG on the card', await rawSession()]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
