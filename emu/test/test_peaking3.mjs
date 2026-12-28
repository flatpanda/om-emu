// The peaking on the kind-3 VSC, E118, E120 and E122 (docs/hle-gaps/4.2.md 4.2.26; src/lab/engpeak.mjs, S-ENGPEAK):
//   --program    the lab's outline against the firmware's own: job 14 through the body's wrapper and setter, its program
//                15 in the emulated engine (host/dspjob.mjs), on random pictures: every byte of the buffer the same, at
//                other sizes and places, each level, colour and brightness adjustment and several Sv. The emulator as it
//                is refuses the program at word 129; the four things allowed here are named below (A-PROG15-*). Controls:
//                a threshold one lower and a half rounded up instead of to the even number are seen
//   --session    a button set to Peaking in the live view: the frame in the bank is the plain one with its outline, which
//                the body's program draws in the same picture; the settings, and the plain frame again after the second
//                press; the rec view's and playback's pictures are without it. Control (--control): with the mutant no-lvpeaking the key changes nothing
//   --evf        the same in the viewfinder
//   node emu/test/test_peaking3.mjs [--program] [--session] [--evf] [--control]     (OM_EMU_MODEL=E118, E120; E122 by default)
import fs from 'node:fs';
import { open } from './test_peaking2.mjs';

const REPO = new URL('../../', import.meta.url).pathname, JOB = 14, PICTURE = 0xae000000;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const differ = (a, b) => a.reduce((n, x, i) => n + (x !== b[i]), 0);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

// What the emulator (fenykl) has not measured and program 15 needs. Each lets one unknown value through; none gives it one:
//   A-PROG15-OWN    a word's own S operand stands on the M bus though the word before it left that place open (word 122)
//   A-PROG15-PITCH  a stream command of one row needs no row pitches (r1, r4), which the program leaves unset (word 46)
//   A-PROG15-HELD   the S result of the word before stands beside the next word's own S head (word 623)
//   A-PROG15-LANES  the lane memory the job before left is taken as FILL; two values give the same picture (checked)
async function allow(FILL) {
  const { Machine, Vec, Sv } = await import('../src/dev/fenykl/machine.mjs'), { Engine } = await import('../src/dev/fenykl/stream.mjs');
  const M = Machine.prototype, was = { nextOpen: M.nextOpen, m: M.m, laneMemory: M.laneMemory, command: Engine.prototype.command };
  M.nextOpen = function (sel, t, own, pair) { const r = was.nextOpen.call(this, sel, t, own, pair); return r !== null && own[sel] && own[sel].value !== null ? null : r; };
  M.m = function (index, word, own, t) {
    const sel = ['s0', 's1', 's2', 's3'][word.get('f274_275')], o = this.openM.get(t);
    if (o?.has(sel) && this.heldDue.get(t)?.[sel]?.value != null) { const c = new Set(o); c.delete(sel); this.openM.set(t, c); }
    return was.m.call(this, index, word, own, t);
  };
  M.laneMemory = function (...a) {
    if (!this.filled) { this.filled = true; for (let i = 0; i < 1024; i++) if (!this.memory.has(i)) this.memory.set(i, new Vec(new Array(32).fill(FILL), 2)); }
    return was.laneMemory.apply(this, a);
  };
  Engine.prototype.command = function (m, cmd) {
    if (cmd.regs[7]?.value === 1 && [0, 2, 3, 5, 6].every((i) => cmd.regs[i] !== null)) for (const i of [1, 4]) cmd.regs[i] ??= new Sv(0, 2);
    return was.command.call(this, m, cmd);
  };
  return () => { Object.assign(M, { nextOpen: was.nextOpen, m: was.m, laneMemory: was.laneMemory }); Engine.prototype.command = was.command; };
}

// the body's job 14 on `bytes`, a buffer of rows of mw pixels: { bytes, job }
async function engine(player) {
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs'), { DspJobs } = await import('../host/dspjob.mjs');
  const file = [process.env.OM_FW_DIR, `${REPO}fw`].filter(Boolean).flatMap((d) => [d, `${d}/old`]).map((d) => `${d}/${MODEL_INFO.bin}`).find((f) => fs.existsSync(f));
  if (!file) throw new Error(`${MODEL}: its .BIN is not in fw/ (the engine's programs are read from it)`);
  const d = await DspJobs.open({ player }, { bin: new Uint8Array(fs.readFileSync(file)), limit: 1e7 }), E = MODEL_INFO.engine;
  // job 14's wrapper stands before job 15's, `mov 14,d0; clr d1; call; exthu d0; ret`, 12 bytes (E122 0x50478817, D)
  const at = E.wrappers[15] - 12, code = player.session.lab.image.subarray(at - 0x50000000, at - 0x50000000 + 3);
  if (!same(code, [0x80, JOB, 0x04])) throw new Error(`${MODEL}: no wrapper of job ${JOB} at 0x${at.toString(16)}`);
  const draw = (bytes, { mw, x, y, w, h }, { sv, level, colour, highlight }) => {
    const b = new Uint8Array(76), v = new DataView(b.buffer);
    v.setUint32(8, PICTURE, true);
    [mw, x, y, w, h, sv].forEach((n, i) => v.setUint16(12 + 2 * i, n, true));
    b.set([colour, level, highlight], 24);
    d.put(PICTURE, bytes);
    E.wrappers[JOB] = at;
    try { const job = d.run(JOB, b).jobs[0]; return { job, bytes: d.get(PICTURE, bytes.length) }; } finally { delete E.wrappers[JOB]; }
  };
  return draw;
}
const rowsOf = (bytes, { mw, x, y, w, h }) => [w, h, Array.from({ length: h }, (_, r) => bytes.subarray(2 * ((y + r) * mw + x), 2 * ((y + r) * mw + x + w)))];
const put = (bytes, { mw, x, y }, [, , rows]) => { const o = bytes.slice(); rows.forEach((r, i) => o.set(r, 2 * ((y + i) * mw + x))); return o; };

export async function peakingProgram() {
  const { pl, lab, MODEL } = await open('tft'), t = tester(`${MODEL}'s peaking program`), { ok } = t;
  const { engineParams, engineOutline, curveOf } = await import('../src/lab/engpeak.mjs'), { enginePeaking } = await import('../src/fw/facts-system.mjs');
  const F = enginePeaking(lab.image);
  ok(F?.steps === 11 && enginePeaking(new Uint8Array(4096)) === undefined, `the setter's tables: ${JSON.stringify(F)}`);
  let seed = 777;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >>> 8;
  const picture = (g, lo, amp) => { const b = new Uint8Array(2 * g.mw * (g.y + g.h + 2)); for (let p = 0; p < b.length; p += 2) { b[p] = lo + rnd() % amp; b[p + 1] = 0x60 + rnd() % 64; } return b; };
  const draw = await engine(pl), small = { mw: 256, x: 0, y: 0, w: 256, h: 24 };
  const first = picture(small, 40, 216), strict = draw(first, small, { sv: 1536, level: 2, colour: 3, highlight: 0 });
  ok(/word 129\b/.test(JSON.stringify(strict.job)), `the emulator as it is refuses the program at word 129: ${JSON.stringify(strict.job).slice(0, 300)}`);
  const CASES = [[small, 40, 216, 1536, 2, 3, 0], [small, 40, 50, 1536, 3, 1, 0], [small, 196, 60, 1536, 3, 2, 1], [small, 180, 60, 1536, 2, 3, 1], [small, 0, 60, 1536, 1, 4, 1], [small, 0, 256, 0, 1, 3, 0], [small, 209, 47, 3840, 3, 3, 0],
    [{ mw: 320, x: 32, y: 3, w: 192, h: 20 }, 40, 90, 1536, 2, 3, 0], [{ mw: 1024, x: 192, y: 4, w: 640, h: 16 }, 40, 90, 2560, 2, 3, 0], [{ mw: 256, x: 2, y: 1, w: 250, h: 13 }, 40, 90, 1536, 2, 3, 0], [{ mw: 1024, x: 0, y: 0, w: 1024, h: 24 }, 40, 30, 3840, 3, 4, 1]];
  let undo = await allow(0), kept = null;
  for (const [g, lo, amp, sv, level, colour, highlight] of CASES) {
    const src = picture(g, lo, amp), set = { sv, level, colour, highlight }, r = draw(src, g, set), P = engineParams(lab, set), what = `${g.w}x${g.h} at ${g.x},${g.y}, ${JSON.stringify(set)} -> ${JSON.stringify(P)}`;
    const ours = put(src, g, engineOutline(rowsOf(src, g), P)), n = differ(ours, src);
    ok(r.job?.stop === 'halt' && n > 500 && same(r.bytes, ours), `${what}: ${JSON.stringify(r.job?.stop ?? r.job)}, ${n} bytes changed, ${differ(r.bytes, ours)} not the program's`);
    if (!kept) {
      kept = { src, g, set, bytes: r.bytes };
      ok(differ(put(src, g, engineOutline(rowsOf(src, g), { ...P, threshold: P.threshold - 1 })), r.bytes) > 0, 'control: a threshold one lower is another picture');
      ok(differ(put(src, g, engineOutline(rowsOf(src, g), P, curveOf(true))), r.bytes) > 0, 'control: a half rounded up is another picture');
    }
  }
  undo();
  undo = await allow(0x1234);
  ok(same(draw(kept.src, kept.g, kept.set).bytes, kept.bytes), 'the lane memory from before the job does not matter');
  undo();
  pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function peakingSession(device = 'tft') {
  const { MODEL, pl, s, lab, button, key, set, frame } = await open(device), t = tester(`${MODEL} peaking on the ${device}`), { ok } = t;
  const { shownPart } = await import('../src/lab/engpeak.mjs');
  const bank = () => { const { width: w, height: h, base, stride } = lab.img; return [w, h, Array.from({ length: h }, (_, y) => lab.sim.read(base + y * stride, 2 * w))]; };
  const flat = ([w, h, rows]) => { const o = new Uint8Array(2 * w * h); rows.forEach((r, y) => o.set(r, 2 * w * y)); return o; };
  // the live view's plane alone: the GUI's marks over it come and go with the keys, with the peaking and without (X)
  const plane = () => { lab.vsc.set_view(0, 1); try { return lab.compose(device, false, false).words.slice(); } finally { lab.vsc.set_view(0, 0x3F); } };
  const before = frame(), plain = bank(), g = s.lv.geometry;
  const plainPlane = plane();
  ok(Array.isArray(before) || before?.length > 0, `the live view composes: ${before}`);
  ok(!pl.stand_ins_in_use().includes('S-ENGPEAK'), 'S-ENGPEAK is not in the list before the key');
  const [w, h] = g.size, own = flat(shownPart(plain, g.crop, g.src, g.size)), place = { mw: w, x: 0, y: 0, w, h };
  const sv = s.camapp.plan.sv, shown = (colour, level, highlight) => {
    set('MODE_PEAKING_COLOR', colour); set('MODE_PEAKING_LEVEL', level); set('MODE_PEAKING_HIGHLIGHT', highlight);
    if (!s.peak_flag) key(button);
    const f = frame();
    return { f, bank: bank(), peak: s.peak };
  };
  const taken = [];
  for (const [colour, level, highlight] of [[3, 2, 0], [1, 1, 1], [4, 3, 0]]) {
    const r = shown(colour, level, highlight), what = `colour ${colour}, level ${level}, adjustment ${highlight}`;
    ok(JSON.stringify(r.peak) === JSON.stringify({ sv, level, colour, highlight }) && typeof r.f !== 'string', `${what}: ${JSON.stringify(r.peak)}, ${typeof r.f === 'string' ? r.f : 'composes'}`);
    ok(typeof r.f !== 'string' && differ(r.f, before) > 1000, `${what}: it is on the display`);
    if (r.peak) taken.push({ ...r, what });
  }
  const last = frame(), lit = plane();
  for (const liveview of [false, true]) pl.run_input({ type: 'scene', change: { liveview } });
  const again = frame();
  ok(pl.error === null && typeof again !== 'string' && same(again, last), `the live view off and on again has the outline: ${pl.error?.message ?? (typeof again === 'string' ? again : `${differ(again, last)} words not as before`)}`);
  key(button);
  const back = frame();
  ok(s.peak === null && s.lv.egpk === null && typeof back !== 'string' && same(flat(bank()), flat(plain)) && same(back, before), `the second press ends it: ${typeof back === 'string' ? back : `${differ(back, before)} words not as before`}`);
  key(button);
  // a held picture has no outline: the rec view's and playback's, which come into the same bank
  const held = [], load = s.k3_load;
  s.k3_load = function (...a) { const r = load.apply(this, a); if (this.recview_hold || this.playview_hold) held.push([this.recview_hold ? 'recview' : 'playview', this.k3_peak]); return r; };
  s.capture_frame = [plain[0], plain[1], plain[2].map((r) => r.slice())];
  s.scene_recview(true);
  ok(same(flat(bank()), flat(plain)), 'the rec view shows the capture without the outline');
  s.scene_recview(false);
  ok(typeof frame() !== 'string' && s.k3_peak !== null, 'the outline is back after it');
  key('s2'); key('play'); frame(); key('s1');                              // (with a picture on the card)
  s.k3_load = load;
  const after = frame(), lit2 = plane();
  ok(held.some(([w]) => w === 'playview') && held.every(([, p]) => p === null), `no held picture has the outline: ${JSON.stringify(held)}`);
  ok(typeof after !== 'string' && s.k3_peak !== null && same(lit2, lit) && differ(lit2, plainPlane) > 1000, `after playback the live view has it again: ${typeof after === 'string' ? after : `${differ(lit2, lit)} words not as before`}`);
  ok(['S-ENGPEAK', 'S-LVPEAKING'].every((x) => pl.stand_ins_in_use().includes(x)), 'S-ENGPEAK and S-LVPEAKING are in the list');
  // (the engine's jobs last: the session would not go on after CPU 1's part in them)
  const draw = await engine(pl), undo = await allow(0);
  for (const { bank: b, peak, what } of taken) {
    const p = draw(own, place, peak), n = differ(p.bytes, own);
    ok(b[0] === w && b[1] === h && p.job?.stop === 'halt' && n > 1000 && same(flat(b), p.bytes), `${what}: the frame in the bank is ${b[0]}x${b[1]} with the outline of the body's program: ${JSON.stringify(p.job?.stop ?? p.job).slice(0, 200)}, ${n} bytes changed, ${differ(flat(b), p.bytes)} not the program's`);
  }
  undo();
  pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function peakingNoKey() {
  const { MODEL, pl, s, button, key, frame } = await open('tft', 'no-lvpeaking'), t = tester(`${MODEL} peaking, control`), before = frame();
  key(button);
  const f = frame();
  t.ok(!s.peak_flag && typeof f !== 'string' && same(f, before) && !pl.stand_ins_in_use().some((x) => /PEAK/.test(x)), 'without S-LVPEAKING the key does nothing');
  pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.env.OM_EMU_MODEL ??= 'E122';                                   // before src/ is imported, which fixes the model
  const only = process.argv.slice(2);
  let bad = 0;
  for (const [flag, what, run] of [['--program', 'the outline and the engine\'s program', peakingProgram], ['--session', 'the peaking in play', () => peakingSession('tft')],
    ['--evf', 'the peaking on the EVF', () => peakingSession('evf')], ['--control', 'the peaking, the control', peakingNoKey]]) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${process.env.OM_EMU_MODEL} ${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
