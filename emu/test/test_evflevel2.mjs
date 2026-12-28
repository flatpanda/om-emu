// The level of the OSD planes in the kind-2 and kind-3 compositor (src/dev/vsccompose2.mjs, A-EVFLEVEL-2;
// docs/model-survey.md finding 181; the kind-1 one is test_dev.mjs vscEvfLevel):
//   evfLevel2Units     firmware-free, on E144's board (kind 2) and E122's (kind 3), a child each: OSD3 over OSD1 over the
//                      background, each with an opaque, a half-transparent and a transparent colour. At 0xb2, 0xcc and
//                      0x02 a plane's colours are the palette's scaled by level / 256 toward black, by hand, blended by
//                      their own tra, the other plane as at 0x100; the plane's ASSUMED bit and note, the count. At 0x100
//                      the frame is the same with and without the opt-in and nothing is noted. Controls: without the
//                      opt-in 0xb2 is drawn as full, its ASSUMED bit set, not counted; 0x146 as full, counted; 0xb3 and
//                      0x300 refused (PLANC_UNOBSERVED)
//   evfLevel2Session   (the process's model, E122 or E144, E122 by default) the EVF's shooting screen, and the menu on the
//                      EVF: each pixel an OSD plane covers is the one of the same planes at 0x100 times the level
//                      (E122's menu: 0xb2), within the blend's rounding, A-EVFLEVEL-2 among the stand-ins. The
//                      application of both bodies fixes the monitor for the menu (docs/hle-gaps/4.9.md 4.9.13), so
//                      the menu is on the EVF with the mutant menu-keeps-evf alone, S-OUTDISP's old answer. Without it
//                      MENU goes from the EVF to the monitor, at 0x100, and back to the EVF's level at its close. The
//                      TFT: every level 0x100, the menu's frame the same without the opt-in, no label. On both
//                      displays' menu also the debug tokens WINDOWS and WINDOWS:800: their rows are the ones at the
//                      address and stride of the compositor's own plane records (the canvas is 896 wide on E122, 1152 on
//                      E144; the control reads rows of E143's 1664), and WINDOWS:900 is refused where it is narrower
//   node emu/test/test_evflevel2.mjs [--units] [--session]       (OM_EMU_MODEL=E144)
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';

const SELF = new URL(import.meta.url).pathname;
const A_LEVEL = 32, OSD7 = 0x2E0;
const h = (x) => '0x' + (x >>> 0).toString(16);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};
// a YCbCr word times level / 256: Y toward 0, Cb and Cr toward 128
const times = (w, level) => [16, 8, 0].reduce((x, sh) => {
  const c = w >>> sh & 0xFF, z = sh ? 128 : 0;
  return (x | (z + Math.floor((c - z) * level / 256 + 0.5)) << sh) >>> 0;
}, 0);
const over = (src, tra, dst) => [16, 8, 0].reduce((x, sh) => (x | Math.floor(((src >>> sh & 0xFF) * tra + (dst >>> sh & 0xFF) * (31 - tra) + 15) / 31) << sh) >>> 0, 0);

export function evfLevel2Units() {
  const out = { checks: 0, bad: [] };
  for (const model of ['E144', 'E122']) {
    const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: model }, encoding: 'utf8' });
    let res = null;
    try { res = JSON.parse(r.stdout.trim().split('\n').pop() ?? ''); } catch { /* reported below */ }
    if (r.status === 0 && Number.isInteger(res?.checks)) { out.checks += res.checks; out.bad.push(...res.bad); } else {
      out.checks += 1; out.bad.push(`the ${model} child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`);
    }
  }
  return out;
}

async function child() {
  const { createMachine } = await import('../src/machine.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { STORE_BASE } = await import('../src/dev/vscdefs.mjs');
  const { compose2 } = await import('../src/dev/vsccompose2.mjs');
  const kind = BOARD.vsc.kind, t = tester(`${process.env.OM_EMU_MODEL} (kind ${kind})`), { ok } = t;
  const BG = 0x90700B, L1 = 0xA1000000, L3 = 0xA1100000;
  // the palettes of OSD1 and OSD3: tra << 24 | Cr << 16 | Cb << 8 | Y, transparent, opaque, half
  const P1 = [0x00808010, 0x1FD33289, 0x0F40C0F0], P3 = [0x00808010, 0x1F2A3B4C, 0x0F906020];
  const run = (level1, level3, assume) => {
    const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc, ch = v.ch[0], mf = v.mFlags(0);
    // columns 0..8: OSD1's index is the column / 3, OSD3's the column % 3
    m.dbgWrite(L1, Uint8Array.from({ length: 64 }, (_, i) => Math.floor(i / 3) % 3)); m.dbgWrite(L3, Uint8Array.from({ length: 64 }, (_, i) => i % 3));
    const words = { 0x0F8: 0x1E02D0, 0x0FC: 0x80008, 0x100: 0x1E0, 0x190: BG, ...(kind === 2 ? { 0x1B0: 0x111111, 0x364: 0x10, 0x374: 0x10 } : { 0x1B0: 0x111, 0x1B4: 0x11, 0x1B8: 0x10 }),
      0x1A4: 2, 0x030: 5, 0x044: L1, 0x04C: L3, 0x05C: 1, 0x064: 1, 0x0C8: 0x1E0009, 0x0CC: 0x80008, 0x0D0: 1, 0x0E0: 0x1E0009, 0x0E4: 0x80008, 0x0E8: 1,
      0x148: 0, 0x178: 0, [OSD7]: level1, [OSD7 + 8]: level3 };
    for (const [off, value] of Object.entries(words)) { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; }
    ch.latched = true; ch.store ??= new Uint32Array(0x1000);
    for (const [bank, pal] of [[kind === 2 ? 0xA00 : 0x600, P1], [kind === 2 ? 0x1A00 : 0xA00, P3]]) pal.forEach((w, k) => { const at = (bank - STORE_BASE) / 4 + k; ch.store[at] = w; v.dbg[v.palFlags(0) + at] = 1; });
    v.dbg[V.chanDbg(0, V.CH.ASSUME)] = assume;
    const status = compose2(v, 0), errs = [], notes = [];
    for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12)]);
    for (let k = 0; k < v.dget(V.D.NOTE_TOTAL); k++) if (v.dget(V.D.NOTE_RING + 16 * k) === V.NOTE.ASSUMED) notes.push(v.dget(V.D.NOTE_RING + 16 * k + 8) & 0xFFFF);
    return { status, errs, notes, assumed: v.dget(V.D.HDR + 56), skipped: v.dget(V.D.HDR + 24), count: v.levelAssumed(), words: Array.from(v.out.subarray(0, 9)) };
  };
  // OSD3 (code 2's middle) under OSD1's place in the order is the device's: the order is read from a frame of opaque pixels
  const full = run(0x100, 0x100, A_LEVEL), top = full.words[4] === (P1[1] & 0xFFFFFF) ? 1 : 3;
  const hand = (l1, l3) => Array.from({ length: 9 }, (_, i) => {
    const one = P1[Math.floor(i / 3)], three = P3[i % 3], a = [one, l1], b = [three, l3];
    return (top === 1 ? [b, a] : [a, b]).reduce((dst, [w, level]) => over(level < 0x100 ? times(w & 0xFFFFFF, level) : w & 0xFFFFFF, w >>> 24, dst), BG);
  });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const drawn = (what, r, want, assumed, count) => ok(r.status === 0 && !r.errs.length && same(r.words, want) && r.assumed === assumed && r.count === count && r.notes.length === [8, 32].filter((x) => assumed & x).length,
    `${what}: ${r.status} ${JSON.stringify(r.errs)} ${r.words.map(h)}, want ${want.map(h)}; ASSUMED ${h(r.assumed)}, counted ${r.count}, notes ${r.notes.map(h)}`);
  drawn('both at 0x100', full, hand(0x100, 0x100), 0, 0);
  drawn('both at 0x100 without the opt-in', run(0x100, 0x100, 0), full.words, 0, 0);
  for (const l of [0xB2, 0xCC, 0x02]) {
    drawn(`OSD3 at ${h(l)}`, run(0x100, l, A_LEVEL), hand(0x100, l), 32, 1);
    drawn(`OSD1 at ${h(l)}`, run(l, 0x100, A_LEVEL), hand(l, 0x100), 8, 1);
    drawn(`both at ${h(l)}`, run(l, l, A_LEVEL), hand(l, l), 40, 1);
  }
  ok(!same(hand(0xB2, 0xB2), full.words) && times(0x8080FF, 0xB2) === 0x8080B1, `by hand: white at 0xb2 is ${h(times(0x8080FF, 0xB2))}`);
  drawn('0xb2 without the opt-in is full, marked in the header', run(0xB2, 0xB2, 0), full.words, 40, 0);
  drawn('0x146 is full, counted', run(0x100, 0x146, A_LEVEL), full.words, 32, 1);
  for (const l of [0xB3, 0x300]) {
    const r = run(0x100, l, A_LEVEL);
    ok(same(r.errs, [[V.E.PLANC_UNOBSERVED, OSD7 + 8]]) && r.skipped === 32 && !r.count, `${h(l)} is refused: ${JSON.stringify(r.errs)}, skipped ${h(r.skipped)}`);
  }
  return { checks: t.checks, bad: t.bad };
}

// the WINDOWS tokens of a session whose menu is shown (src/lab/windows.mjs osd_fetches, displayed_windows)
function windowTokens(s, ok) {
  const stride = { E122: 896, E144: 1152 }[process.env.OM_EMU_MODEL];
  const layers = (tok) => Object.values(s.debug_token(tok).info.layers).map((l) => ({ w: l.w, h: l.h, data: zlib.inflateSync(Buffer.from(l.z, 'base64')) }));
  const plain = layers('WINDOWS'), wide = layers('WINDOWS:800'), drawn = s.last_planes.planes;
  let rows = 0, other = 0, control = 0;
  plain.forEach((p, k) => {
    const w = Math.min(p.w, 800), { base, stride: step } = drawn[`OSD${k + 1}`];
    for (let y = 1; y < Math.min(p.h, 600); y++) {
      const want = Buffer.from(s.lab.sim.read(base + y * step, w));
      if (!w || want.every((b) => b === want[0])) continue;              // a row of one colour shows no shear
      rows++;
      if (want.compare(p.data, y * p.w, y * p.w + w) || want.compare(wide[k].data, y * 800, y * 800 + w)) other++;
      if (want.compare(s.lab.sim.read(base + y * 1664, w))) control++;
    }
  });
  ok(rows > 100 && other === 0 && control > rows / 2, `WINDOWS and WINDOWS:800 on the ${s.device}: ${other} of ${rows} rows are not the drawn planes' (at a stride of 1664: ${control}), ${plain.map((p) => `${p.w} x ${p.h}`)}`);
  let said = null;
  try { said = layers('WINDOWS:900').map((l) => `${l.w} x ${l.h}`).join(); } catch (e) { said = `${e.constructor.name}: ${e.message}`; }
  const high = { E122: 600, E144: 768 }[process.env.OM_EMU_MODEL];
  ok(stride < 900 ? said === `ValueError: a 900 x 600 window: the GUI canvas is ${stride} x ${high} on this body` : said === '900 x 600,900 x 600,900 x 600', `WINDOWS:900 on a canvas ${stride} wide: ${said}`);
}

export async function evfLevel2Session() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} OSD level`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), wallClock: () => performance.now() / 1000 };
  for (const [device, mutant] of [['evf', 'menu-keeps-evf'], ['evf', null], ['tft', null]]) {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device, ...(mutant ? { x_mutant: mutant } : {}) }, env);
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, m = lab.sim.m.devices.vsc.ch[0].m;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const key = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(1000); s.frame(); };
      const levels = () => [0, 1, 2].map((q) => m[OSD7 / 4 + q]);
      // the latched bank's OSD planes alone, at their levels or at others, over a background of its own or another
      const osd = ({ at = levels(), bg = m[0x190 / 4] } = {}) => {
        const kept = [levels(), m[0x190 / 4]];
        at.forEach((l, q) => { m[OSD7 / 4 + q] = l; }); m[0x190 / 4] = bg;
        lab.vsc.set_view(0, 0x38);
        const w = lab.compose(device, false, false).words;
        lab.vsc.set_view(0, 0x3F);
        kept[0].forEach((l, q) => { m[OSD7 / 4 + q] = l; }); m[0x190 / 4] = kept[1];
        return w;
      };
      idle(1000); s.frame();
      const seen = [];
      if (device === 'evf' && mutant === null) {
        // MENU and MENU again: the display the application shows, each level, the stand-in's label once an EVF frame is drawn
        const at = () => [s.device, levels()], open = at();
        key('menu'); const menu = at();
        key('menu'); const back = at();
        const show = ([d, l]) => `${d} ${l.map(h).join('/')}`, all = ([d, l], want, level) => d === want && l.every((x) => x === level);
        ok(open[0] === 'evf' && open[1][0] < 0x100 && all(menu, 'tft', 0x100) && all(back, 'evf', open[1][0]), `MENU from the EVF and back: ${[open, menu, back].map(show).join(', ')}`);
        console.log(`${MODEL} MENU from the EVF and back: ${[open, menu, back].map(show).join(', ')}`);
        continue;
      }
      for (const k of [null, 'menu']) {
        if (k) key(k);
        const now = levels(), l = now[0], used = pl.stand_ins_in_use().filter((x) => /EVFLEVEL/.test(x)).join();
        seen.push(`${k ?? 'open'} ${now.map(h).join('/')}`);
        if (device === 'tft') {
          const on = s.frame()[2];
          lab.assume('A-EVFLEVEL-2', false, [0]);
          const off = lab.compose(device, false, false).words;
          lab.assume('A-EVFLEVEL-2', true, [0]);
          ok(now.every((x) => x === 0x100) && used === '' && on.length > 0 && on.every((x, i) => x === off[i]), `TFT, ${k ?? 'open'}: levels ${now.map(h)}, '${used}'`);
          continue;
        }
        // the pixels no background shows through: the same whatever BG1 is
        const lit = osd(), other = osd({ bg: 0x8080EB }), full = osd({ at: [0x100, 0x100, 0x100] });
        const near = (a, b) => [16, 8, 0].every((sh) => Math.abs((a >>> sh & 0xFF) - (b >>> sh & 0xFF)) <= 2);
        const opaque = lit.map((w, i) => i).filter((i) => lit[i] === other[i]), wrong = opaque.filter((i) => !near(lit[i], times(full[i], l)));
        const bright = opaque.filter((i) => (full[i] & 0xFF) >= 100), sum = (w) => bright.reduce((n, i) => n + (w[i] & 0xFF), 0), ratio = sum(lit) / sum(full);
        ok(l < 0x100 && now.every((x) => x === l) && opaque.length > (k ? 10000 : 100) && !wrong.length && bright.length > 100 && Math.abs(ratio - l / 256) < 0.01 && used === 'A-EVFLEVEL-2',
          `EVF, ${k ?? 'open'}: levels ${now.map(h)}, ${wrong.length} of ${opaque.length} covered pixels not at the level, ${bright.length} bright ones at ${ratio.toFixed(3)} of full (want ${(l / 256).toFixed(3)}), '${used}'`);
        if (k === 'menu' && MODEL === 'E122') ok(l === 0xB2, `E122's EVF menu at ${h(l)}`);
      }
      windowTokens(s, ok);
      console.log(`${MODEL} ${device}: ${seen.join(', ')}`);
    } catch (e) { t.bad.push(`${MODEL} ${device}: ${e.stack.slice(0, 800)}`); }
    finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[2] === '--child') {
  try { console.log(JSON.stringify(await child())); } catch (e) { console.log(e.stack); process.exit(1); }
} else if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--session']);
  process.env.OM_EMU_MODEL ??= 'E122';                                   // before src/ is imported, which fixes the model
  const only = process.argv.slice(2), runs = [['--units', 'the kind-2 and kind-3 OSD level', evfLevel2Units], ['--session', 'the OSD level in play', evfLevel2Session]];
  let bad = 0;
  for (const [flag, what, run] of runs) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
