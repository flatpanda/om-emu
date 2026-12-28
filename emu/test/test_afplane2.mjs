// The AF frame's plane over the live view of the E144 family under control camapp 3 (A-AFPLANE-2,
// src/dev/vsccompose2.mjs drawFrames; docs/hle-gaps/4.2.md 4.2.26): IMG3 as rows of 8-bit indices into the eight words
// at +0x2e00, which DISP_FRAME draws (H-DFTASK) after S-AFOSD's upload. The OM-1's plane is A19 (test_vsc.mjs)
//   afPlane2Units    firmware-free, on E144's board in a child: a plane by hand over an IMG1 of one colour, twice its
//                    source's size, against the words worked out here. An index 0 shows IMG1, 1 to 7 their word. An index
//                    without a word and one past 7 are counted errors and the frame is drawn. Controls: without the
//                    opt-in the plane is FMT_UNMODELLED at its control word, and so are another level and format
//   afPlane2Session  (the process's model, E144 by default; the TFT, or the EVF with --evf) the live view under camapp 3
//                    with an AF at S1: nothing of the plane shows before S1 and after its release, and at S1 a frame of
//                    one colour, the middle of the live view its own middle. With --peaking the button's peaking is on
//                    beside it. Control: without the opt-in the live view is refused at the plane's control word. The
//                    frame again at an S1 after MENU in and out, after a shot and after PLAY in and out (test_lvmenu.mjs
//                    has the live view itself there)
//   node emu/test/test_afplane2.mjs [--units] [--session] [--evf] [--peaking]        (OM_EMU_MODEL=E130, E139 ..)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;
const IMG1 = { x: 0x0A4, y: 0x0A8, h: 0x0AC }, IMG3 = { x: 0x0BC, y: 0x0C0, h: 0x0C4 }, VIEW = { x: 0x0F8, y: 0x0FC, h: 0x100 };
const CTL3 = 0x19C, CTL = 0x201100, WORDS = 0x2E00, A_FRAME = 4;
const LATE = ['E130', 'E133'];
const h = (x) => (x === null || x === undefined ? 'unwritten' : '0x' + (x >>> 0).toString(16));
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

export function afPlane2Units() {
  const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: 'E144' }, encoding: 'utf8' });
  let res = null;
  try { res = JSON.parse(r.stdout.trim().split('\n').pop() ?? ''); } catch { /* reported below */ }
  if (r.status === 0 && Number.isInteger(res?.checks)) return res;
  return { checks: 1, bad: [`the E144 child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`] };
}

async function child() {
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { STORE_BASE } = await import('../src/dev/vscdefs.mjs');
  const { compose2 } = await import('../src/dev/vsccompose2.mjs');
  const t = tester('E144 (kind 2)'), { ok } = t;
  // IMG1 48 x 32 at 10, 6 of one colour; IMG3 14 x 12 at 20, 10 from 8 x 6 indices
  const BG = 0x80800B, YC = 0xC0403C, BUF = 0xA1000000, PLANE = 0xA1010000, W = 14, H = 12, X0 = 20, Y0 = 10;
  const COLOURS = [0x808000, 0x8080FE, 0x152B95, 0xD33289, 0x808001, 0x808002, 0x152B96, 0x808003];
  const SRC = ['66600777', '60000007', '00123000', '00450000', '60000007', '66600777'].map((r) => [...r].map(Number));
  const compose = ({ regs = {}, src = SRC, colours = COLOURS, assume = A_FRAME, plane = true } = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc, ch = v.ch[0], mf = v.mFlags(0), pf = v.palFlags(0) + (WORDS - STORE_BASE) / 4;
    const pic = new Uint8Array(128 * 33), rows = new Uint8Array(64 * 7).fill(0xEE);
    for (let i = 0; i < pic.length; i += 2) { pic[i] = 0x3C; pic[i + 1] = i & 2 ? 0xC0 : 0x40; }
    src.forEach((r, j) => rows.set(r, 64 * j));
    m.dbgWrite(BUF, pic); m.dbgWrite(PLANE, rows);
    const words = { [VIEW.x]: 0x1E02D0, [VIEW.y]: 0x80008, [VIEW.h]: 0x1E0, 0x190: BG, 0x1B0: 0x111111, 0x068: 2, 0x080: 0, 0x1A4: 3, 0x030: plane ? 0x28 : 0x20, 0x038: BUF, 0x050: 2,
      [IMG1.x]: 0x1E + 10 << 16 | 48, [IMG1.y]: 14 << 16 | 14, [IMG1.h]: 32, 0x104: 0, 0x194: 0x100,
      0x040: PLANE, 0x058: 1, 0x070: 1, [IMG3.x]: 0x1E + X0 << 16 | W, [IMG3.y]: 8 + Y0 << 16 | 8 + Y0, [IMG3.h]: H, 0x130: 0x11, 0x134: 0x800, 0x13C: 0x800, [CTL3]: CTL, ...regs };
    for (const [off, value] of Object.entries(words)) if (value !== null) { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; }
    if (colours.some((x) => x !== null)) ch.store = new Uint32Array(0x3800 / 4);
    colours.forEach((x, i) => { if (x !== null) { ch.store[(WORDS - STORE_BASE) / 4 + i] = x; v.dbg[pf + i] = 1; } });
    ch.latched = true;
    v.dbg[V.chanDbg(0, V.CH.ASSUME)] = assume;
    const status = compose2(v, 0), errs = [], notes = [];
    for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12)]);
    for (let k = 0; k < v.dget(V.D.NOTE_TOTAL); k++) if (v.dget(V.D.NOTE_RING + 16 * k) === V.NOTE.ASSUMED) notes.push(v.dget(V.D.NOTE_RING + 16 * k + 8) & 0xFFFF);
    return { status, errs, notes, assumed: v.dget(V.D.HDR + 56), count: v.framePlaneAssumed(), words: Array.from(v.out.subarray(0, 720 * 48)) };
  };
  const base = compose({ plane: false, assume: 0 }), at = (i, j) => (Y0 + j) * 720 + X0 + i;
  ok(base.status === 0 && !base.errs.length && base.words[0] === BG && base.words[at(0, 0)] === YC && base.words[at(13, 11)] === YC && !base.count, `IMG1 alone: ${base.status} ${JSON.stringify(base.errs)} ${h(base.words[at(0, 0)])}`);
  // two output pixels a source pixel: the column rounded to the nearest, the row down (A6)
  const want = (src, colours) => { const w = base.words.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = src[j >> 1][i + 1 >> 1]; if (k) w[at(i, j)] = colours[k]; } return w; };
  const on = compose(), w = want(SRC, COLOURS);
  ok(on.status === 0 && !on.errs.length && same(on.words, w) && new Set(w).size === 9 && on.count === 1 && on.assumed === A_FRAME && same(on.notes, [WORDS]),
    `the plane by hand: ${on.status} ${JSON.stringify(on.errs)}, ${on.words.filter((x, k) => x !== w[k]).length} pixels wrong, ASSUMED ${h(on.assumed)}, notes ${on.notes.map(h)}`);
  const empty = compose({ src: SRC.map((r) => r.map(() => 0)), colours: COLOURS.map(() => null) });
  ok(empty.status === 0 && !empty.errs.length && same(empty.words, base.words) && empty.count === 1, `the erased plane shows IMG1, its words not asked for: ${empty.status} ${JSON.stringify(empty.errs)}`);
  const { E } = V, counted = (what, over, code) => { const c = compose(over); ok(c.errs.length === 1 && c.errs[0][0] === code && c.errs[0][1] === WORDS, `${what}: ${JSON.stringify(c.errs)}, want ${code} at ${h(WORDS)}`); };
  counted('an index whose word was never written', { colours: COLOURS.map((x, i) => (i === 6 ? null : x)) }, E.PAL_UNWRITTEN);
  counted('a word with bits above Cr', { colours: COLOURS.map((x, i) => (i === 6 ? x + (1 << 24) : x)) }, E.PAL_FIELD);
  counted('an index past 7', { src: SRC.map((r, j) => r.map((x, i) => (j === 2 && i === 2 ? 8 : x))) }, E.PAL_FIELD);
  const refused = (what, over, code, where) => { const c = compose(over); ok(c.errs.length === 1 && c.errs[0][0] === code && c.errs[0][1] === where && same(c.words, base.words) && !c.count && !c.assumed, `${what} is refused at ${h(where)}: ${c.status} ${JSON.stringify(c.errs)}`); };
  refused('without the opt-in', { assume: 0 }, E.FMT_UNMODELLED, CTL3);
  refused('with the other opt-ins only', { assume: 0xFB }, E.FMT_UNMODELLED, CTL3);
  refused('half the level', { regs: { [CTL3]: 0x201080 } }, E.FMT_UNMODELLED, CTL3);
  refused('without bit 12', { regs: { [CTL3]: 0x200100 } }, E.FMT_UNMODELLED, CTL3);
  refused('steps that shrink', { regs: { 0x134: 0x1001 } }, E.RSZ_UNMODELLED, 0x130);
  refused('a row past the stride', { regs: { [IMG3.x]: 0x1E + X0 << 16 | 130, 0x070: 2 } }, E.DMA_RANGE, 0x040);
  return { checks: t.checks, bad: t.bad };
}

export async function afPlane2Session(device = 'tft', peaking = false) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { setGroup } = await import('./test_seqframes.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, nvram: 'off', device, camapp: 3 }, env);
  const t = tester(`${MODEL} the AF frame on the ${device}`), { ok } = t;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, vsc = lab.sim.m.devices.vsc, m = vsc.ch[0].m;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, action, ms) => { s.key(k, action); s.camapp.pump(); idle(ms); };
    const reg = (off) => (vsc.dbg[vsc.mFlags(0) + off / 4] ? m[off / 4] : null);
    const frame = () => { try { return s.frame()[2]; } catch (e) { return e.message; } };
    // the frame without IMG3 (the lab's view mask), and where the two differ: {n, colours, box}
    const shown = () => {
      const f = frame();
      if (typeof f === 'string') return { why: f.slice(0, 300) };
      lab.vsc.set_view(0, 0x3B);
      let g;
      try { g = lab.compose(device, false, false).words; } finally { lab.vsc.set_view(0, 0x3F); }
      const vw = reg(VIEW.x) & 0xFFFF, colours = new Set(), xs = [], ys = [];
      f.forEach((x, i) => { if (x !== g[i]) { colours.add(x); xs.push(i % vw); ys.push(Math.floor(i / vw)); } });
      const min = (a) => a.reduce((p, x) => Math.min(p, x), 1e9), max = (a) => a.reduce((p, x) => Math.max(p, x), -1);
      return { n: xs.length, colours: [...colours], box: [min(xs), min(ys), max(xs), max(ys)] };
    };
    idle(1000);
    // S1 with an AF: the release's priority off in S-AF, where the blank store has it on (4.1.24)
    const af = FACTS[MODEL].half_af;
    const saf = () => { for (const g of [af.lock_saf, af.prop]) if (!s.camapp.half_af()) { setGroup(s, g, 0); s.camapp.pump(); idle(300); } };
    saf();
    ok(s.camapp.half_af(), 'S1 runs an AF');
    if (peaking) { const { peakingButton } = await import('./test_peaking2.mjs'), b = await peakingButton(MODEL); pl.run_input({ type: 'token', token: `SET:${b.setting}=${b.value}` }); if (pl.error) throw pl.error; idle(100); key('s1', 'down', 300); key('s1', 'up', 500); s.peaking_button = b.key; }
    pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 60, iso: 200, aperture: 5.6 } });
    if (pl.error) throw pl.error;
    idle(700);
    if (peaking) { key(s.peaking_button, 'down', 150); key(s.peaking_button, 'up', 800); ok(reg(0x32C) === 1, `the button turns the peaking on: PEAK1 ${h(reg(0x32C))}`); }
    const before = shown();
    ok(before.n === 0, `the live view composes with nothing of the plane: ${JSON.stringify(before)}`);
    // (E130 and E133 set the plane up at the first S1)
    const control = (when) => {
      lab.assume('A-AFPLANE-2', false, [0]);
      const r = frame();
      lab.assume('A-AFPLANE-2', true, [0]);
      ok(typeof r === 'string' && /FMT_UNMODELLED/.test(r) && /0x0*19c/.test(r), `without A-AFPLANE-2 ${when} is refused: ${typeof r === 'string' ? r.slice(0, 200) : 'it composes'}`);
    };
    if (!LATE.includes(MODEL)) control('the live view');
    const s1 = (when, during = () => {}) => {
      key('s1', 'down', 500);
      const at = shown(), vx = reg(VIEW.x) >>> 16, vy = reg(VIEW.y) >>> 16, held = peaking ? 2 : 0;
      // the middle of IMG1, the live view, in the view's pixels
      const mid = [(reg(IMG1.x) >>> 16) - vx + (reg(IMG1.x) & 0xFFFF) / 2, (reg(IMG1.y) >>> 16) - vy + held + (reg(IMG1.h) - held) / 2];
      const [x0, y0, x1, y1] = at.box ?? [], off = [(x0 + x1 + 1) / 2 - mid[0], (y0 + y1 + 1) / 2 - mid[1]];
      // (60 of the 640 x 480 the live view is to DISP_FRAME)
      const W = reg(IMG1.x) & 0xFFFF, H = reg(IMG1.h) - held;
      ok(at.n > 100 && same(at.colours, [0x152B95]) && off.every((x) => Math.abs(x) <= 2) && Math.abs(x1 - x0 + 1 - 60 * W / 640) <= 3 && Math.abs(y1 - y0 + 1 - 60 * H / 480) <= 3,
        `S1's frame ${when}: ${at.why ?? `${at.n} pixels of ${at.colours.map(h)}, ${at.box}, ${off} from the live view's middle ${mid}, the live view ${W} x ${H}`}`);
      during();
      key('s1', 'up', 800);
      const after = shown();
      ok(after.n === 0, `S1's release ${when} takes it away: ${JSON.stringify(after)}`);
    };
    s1('at first', () => {
      ok(pl.stand_ins_in_use().includes('A-AFPLANE-2'), 'A-AFPLANE-2 is in the list');
      control('S1');
    });
    const press = (k, ms) => { key(k, 'down', 150); key(k, 'up', ms); };
    press('menu', 1200); press('menu', 1200);
    s1('after MENU in and out');
    key('s1', 'down', 400); press('s2', 200); key('s1', 'up', 2500);
    s1('after a shot');
    press('play', 1500); press('play', 1500);
    saf();                                          // (playback's end reads the focus mode from the store again)
    s1('after PLAY in and out');
  } finally { pl.close_session(); }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === SELF) {
  const args = process.argv.slice(2);
  if (args.includes('--child')) { console.log(JSON.stringify(await child())); process.exit(0); }
  const all = !args.some((a) => ['--units', '--session', '--evf'].includes(a)), res = [], peaking = args.includes('--peaking');
  if (all || args.includes('--units')) res.push(['the plane by hand', afPlane2Units()]);
  if (all || args.includes('--session')) res.push(['the AF frame on the TFT', await afPlane2Session('tft', peaking)]);
  if (args.includes('--evf')) res.push(['the AF frame on the EVF', await afPlane2Session('evf', peaking)]);
  console.log(res.map(([n, r]) => `${n}: ${r.checks - r.bad.length}/${r.checks}`).join('; '));
  res.flatMap(([, r]) => r.bad).forEach((x) => console.log('  ', x));
  process.exit(res.some(([, r]) => r.bad.length) ? 1 : 0);
}
