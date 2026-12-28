// The tracking frame of C-AF + TR (--take native with --lv-frames on; docs/hle-gaps/4.4.md 4.4.23): LAF follows a moving
// subject natively, from what the lab says the colour tracker TRC (src/lab/trcsrc.mjs S-TRCRESULT) and the motion engine
// EMS1 (src/lab/emssrc.mjs S-EMSMOTION) find, and DISP_FRAME draws its frame there (src/lab/take.mjs S-LVLOCKON)
//   trackUnits()  without firmware: TRC's result words and particles by pass, a subject that moves, that hides and that
//                 comes back, the bare ground, a new tracking's new target, a pass that was not read; EMS1's summary for
//                 a subject that moves, stands, leaves the search range or is gone, on the ground, the rounding, which
//                 adds no error up, and the last tracking's images, which a new one does not know
//   CASES, one session each, --case NAME: C-AF + TR on the panel, the rider riding through the frame's middle, S1 held:
//     follow         S1 held, released for 200 ms and held again: the second tracking begins at the AF target, not where
//                    the first one was; LAF's place is on the rider's same point at every look while it rides on, and
//                    the frame is drawn there; S1 released, the frame goes; the stand-ins are listed; without tracking (S1 held in S-AF) no
//                    frame is posted and TRC does not run
//     no-trcresult   (control, E143) TRC's results 0: LAF never trusts a place of TRC's (it goes by EMS1's motion)
//     no-emsmotion   (control, E143) EMS1 says that nothing moves: the frame stays where it began
//     no-lockon      (control, E143) mvr's two calls left out: LAF follows, no frame is drawn
//   node emu/test/test_trackframe.mjs [--case NAME]      (OM_EMU_MODEL=E146 or E147: follow)
import { fileURLToPath } from 'node:url';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { TrcSource } from '../src/lab/trcsrc.mjs';
import { EmsSource } from '../src/lab/emssrc.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };
const LOST = 0xA3378240;          // E143: LAF takes TRC's place where this is 0 (judge_priority_coordinates 0x50826ec2)
export const CASES = { follow: {}, 'no-trcresult': { mutant: 'no-trcresult' }, 'no-emsmotion': { mutant: 'no-emsmotion' }, 'no-lockon': { mutant: 'no-lockon' } };
export const casesOf = (model) => Object.keys(CASES).filter((c) => model === 'E143' || !CASES[c].mutant);

export function trackUnits() {
  const bad = [], writes = new Map();
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const bus = { write: (a, b) => writes.set(a >>> 0, b.slice()) };
  // TRC: a window of 32 x 32 at (304, 224) of the 640 x 480 frame, area 0
  const t = new TrcSource(bus), at = (x, y) => [{ layer: 'other', box: [0, 0, 100, 100] }, { layer: 'rider', box: [x - 50, y - 50, x + 50, y + 150] }];
  const run = (pass, area = 1) => t.words({ 0x301C: area << 8 | pass, 0x30CC: 640 | 480 << 16, 0x30D0: 304 | 224 << 16 | 3 << 28, 0x303C: 0xB40CF10, 0x3064: 0xB40D310, 0x316C: 304 | 224 << 16 | 3 << 28 });
  t.things = at(320, 240);
  const c = run(0), like = run(5), r = run(0xA), words = new Uint32Array((writes.get(0xB40CF100) ?? new Uint8Array(4)).buffer);
  ok(c[0x3358] === 1024 && c[0x3364] === 1024 && c[0x3398] === c[0x33A4] && c[0x3398] > 0, `the colour pass: ${JSON.stringify(c)}`);
  ok(like[0x33A8] === 1024 && like[0x33B0] === 1024, `the like-colour pass: ${JSON.stringify(like)}`);
  ok(r[0x33BC] === (320 | 240 << 16) && r[0x33C0] === 4096 && r[0x33C8] === 0x4000, `the relocation: ${JSON.stringify(r)}`);
  const xs = [...words].map((v) => v >>> 16), ys = [...words].map((v) => v & 0xFFFF);
  ok(words.length === 4096 && Math.min(...xs) === 290 && Math.max(...xs) === 350 && Math.min(...ys) === 210 && Math.max(...ys) === 270, `the particles: ${words.length}, ${Math.min(...xs)}..${Math.max(...xs)}, ${Math.min(...ys)}..${Math.max(...ys)}`);
  t.things = at(400, 250);
  ok(run(0xA)[0x33BC] === (400 | 250 << 16), 'the subject has moved: its place goes with it');
  t.things = [];
  const none = run(0xA);
  ok(none[0x33C0] === undefined && run(5)[0x33A8] === 0 && t.lost === 1, `the subject hidden: no particle: ${JSON.stringify(none)}`);
  t.things = at(420, 250);
  ok(run(0xA)[0x33BC] === (420 | 250 << 16), 'and found again when it is back');
  ok(run(0xA, 2)[0x33C0 + 0x9C] === 4096 && writes.has(0xB40D3100), 'area 1\'s results lie 0x9c after area 0\'s');
  // a colour pass of the same tracking keeps the target; LAF's start event, however soon, brings the one under the window
  t.things = at(350, 240); run(0);
  ok(run(0xA)[0x33BC] === (350 | 240 << 16), `the colours again in the same tracking: the same point of the subject: ${JSON.stringify(t.target)}`);
  t.restart(); run(0);
  ok(run(0xA)[0x33BC] === (320 | 240 << 16) && t.target.at[0] === 0.2, `a new tracking: the subject's point under the window now: ${JSON.stringify(t.target)}`);
  t.restart(); t.things = [];
  run(0); t.things = at(320, 240);
  ok(t.target.layer === null && run(0xA)[0x33BC] === (320 | 240 << 16), `and on the bare ground the place itself: ${JSON.stringify(t.target)}`);
  let why = ''; try { run(3); } catch (e) { why = e.message; }
  ok(/pass 0x3 is not one of/.test(why), `a pass that was not read is refused: ${why}`);
  // EMS1: LAF's own area (X, E143): 5 x 5 blocks 8 and 10 apart of 24 x 24 at half size, the middle at 450 of 896
  let things = [], image = 0x100000;
  const e = new EmsSource(bus, () => things), sum = 0xB4638F80, B = 0x400;
  const step = (next, was = image) => {
    things = next; writes.delete(sum + 4);
    const p = { [B + 0x68]: 8 << 11, [B + 0x6C]: 10 << 11, [B + 0x78]: 410 << 6, [B + 0x7C]: 290 << 6, [B + 0x90]: 0x02020505, [B + 0x94]: 0x00404002, [B + 0xC0]: 896 | 664 << 16, [B + 0x260]: was, [B + 0x264]: image + 1, [B + 0x284]: sum >>> 4 };
    image += 1; e.run(2, p);
    const w = writes.get(sum + 4);
    return w ? [w[0] << 24 >> 24, w[1] << 24 >> 24, w[3] >> 4] : null;
  };
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  step(at(320, 240));
  ok(eq(step(at(320, 240)), [0, 0, 0]), 'a subject that stands: 0, trusted');
  ok(eq(step(at(340, 230)), [14, -7, 0]), `20 pixels right and 10 up are 14 and -7 of the reduced image: ${JSON.stringify(e.last)}`);
  step(at(320, 240));
  ok(eq(step(at(560, 240)), [0, 0, 1]), `further than the search range: not trusted: ${JSON.stringify(e.last)}`);
  step(at(320, 240));
  ok(eq(step([]), [0, 0, 1]), 'a subject that is gone: not trusted');
  ok(eq(step([]), [0, 0, 0]) && e.last.layer === null, 'the ground stands still');
  // the buffers go round: a new tracking's first image before has the address of one of the last tracking's
  step(at(320, 240)); const old = image; step(at(330, 240)); e.restart();
  ok(eq(step(at(340, 240), old), [0, 0, 0]), `a new tracking's first run: nothing of the last one's images: ${JSON.stringify(e.last)}`);
  ok(eq(step(at(350, 240), old), [7, 0, 0]), `and that first image counts as the view then: ${JSON.stringify(e.last)}`);
  const n = [e.moved, e.still, e.lost]; e.run(1, {});
  ok(eq(n, [e.moved, e.still, e.lost]), `channel 0 is not LAF's: ${n} ${e.moved} ${e.still} ${e.lost}`);
  return { checks, bad };
}

export async function open(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', lv_frames: 'on', ...BODY_OPTS, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, id = settingNames(MODEL).id('MODE_FOCUS');
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 10e6)); };
  const key = (k, d) => { s.key(k, d); ca.pump(); };
  const press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); };
  return { pl, s, lab, ca, idle, key, press, focus: () => s.get(id) };
}

// the frame's colour on the panel (green on E143, white on E146 and E147) along a box's four sides, each within 3 pixels: shares
function sides([w, h, words], [x0, y0, x1, y1], lit) {
  const hit = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lit(words[y * w + x]);
  const near = (f) => [-3, -2, -1, 0, 1, 2, 3].some(f), share = (a, b, f) => { let n = 0; for (let i = a + 4; i < b - 4; i++) if (f(i)) n++; return n / (b - a - 8); };
  return [share(x0, x1, (x) => near((d) => hit(x, y0 + d))), share(x0, x1, (x) => near((d) => hit(x, y1 + d))), share(y0, y1, (y) => near((d) => hit(x0 + d, y))), share(y0, y1, (y) => near((d) => hit(x1 + d, y)))];
}

export async function trackSession(name) {
  const bad = [], c = CASES[name], tag = `${MODEL} ${name}`;
  let checks = 0, x;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try {
    x = await open(c.mutant ?? null);
    const { s, ca, idle, key, press } = x, take = ca.take, used = () => x.pl.stand_ins_in_use();
    const rider = () => { const m = ca.subject.things(s.scene_step().t).filter((q) => q.layer === 'midground'); return m.length ? m[0].box : null; };
    s.scene_input({ liveview: true, preset: 'moving', layer: { index: 1, speed: 1 } });
    idle(600);
    if (!c.mutant) {
      key('s1', 'down'); idle(300);
      ok(take.lock_posts === 0 && !used().includes('S-TRCRESULT'), `${tag}, S1 in AF mode ${x.focus()}: no tracking frame: ${take.lock_posts} posts, ${used().filter((u) => /TRC|EMSM|LOCK/.test(u))}`);
      key('s1', 'up'); idle(300);
    }
    press('ok'); idle(500); press('down'); idle(300);
    for (let k = 0; k < 14 && x.focus() !== 5; k++) { x.pl.run_input({ type: 'dial', id: 'main', detents: 1 }); idle(400); }
    press('ok'); idle(500);
    ok(x.focus() === 5, `${tag}: C-AF + TR on the panel: MODE_FOCUS ${x.focus()}`);
    // S1 as the rider comes to the frame's middle
    let b = null;
    for (let k = 0; k < 1500; k++) { b = rider(); if (b && b[0] < 300 && b[2] > 330 && (b[0] + b[2]) / 2 < 310 && (b[0] + b[2]) / 2 > 280) break; idle(20); }
    // a first tracking, and 200 ms after it the one looked at: it aims anew at the AF target (320), and its first frame is
    // there, although the first one's point of the rider and its images are elsewhere by then
    let again = null;
    if (name === 'follow') {
      key('s1', 'down'); idle(500);
      const { trc } = ca.mdet, old = trc.target?.at?.[0], was = trc.last?.[0];
      key('s1', 'up'); idle(200);
      again = { old, was, runs: trc.passes.relocate, posts: take.lock_posts };
    }
    const posts = take.lock_posts, before = s.frame('boundary', false);
    key('s1', 'down');
    if (again) {
      const { trc } = ca.mdet, until = (f) => { for (let k = 0; k < 40 && !f(); k++) idle(5); return f(); };
      const b = rider();
      ok(b[0] < 310 && b[2] > 340, `${tag}: the rider is still under the AF target: ${b.map(Math.round)}`);
      ok(until(() => trc.passes.relocate > again.runs) && Math.abs(trc.last[0] - 320) <= 16 && again.was - trc.last[0] > 30 && again.old - trc.target.at[0] > 0.15,
        `${tag}, S1 again after 200 ms: TRC finds what is under the AF target now: x ${trc.last?.[0]}, ${JSON.stringify(trc.target)}; the first tracking's ${again.was}, ${again.old}`);
      // it lags most in its first cycles (17 on E146); with the last tracking's images kept it runs 48 ahead
      const xs = [], at = trc.target.at[0], point = () => { const q = rider(); return Math.round(q[0] + at * (q[2] - q[0])); };
      for (let k = 0; k < 24; k++) { idle(5); if (take.lock_posts > again.posts && take.lock_last.state === 1) xs.push([take.lock_last.x, point()]); }
      ok(xs.length > 0 && Math.abs(xs[0][0] - 320) <= 16 && xs.every(([x, p]) => Math.abs(x - p) <= 24),
        `${tag}, S1 again after 200 ms: the frame begins at the AF target and stays on the rider's point: ${JSON.stringify(xs)}`);
    }
    const looks = [];
    let start = null;
    for (let k = 0; k < 5; k++) {
      idle(200);
      const from = rider(), was = take.lock_last, f = s.frame('boundary', false), at = take.lock_last, to = rider();
      start ??= at;
      looks.push({ was: was ?? at, at: at && { ...at }, from: from?.map(Math.round), to: to?.map(Math.round), trust: MODEL === 'E143' ? 1 - s.lab.sim.read(LOST, 1)[0] : 1, f });
    }
    const m = ca.mdet, lit = (v) => { const y = v & 0xFF, cb = v >>> 8 & 0xFF, cr = v >>> 16 & 0xFF; return MODEL === 'E143' ? y > 100 && cb < 80 && cr < 80 : y > 200 && Math.abs(cb - 128) < 12 && Math.abs(cr - 128) < 12; };
    const box = ({ x: cx, y: cy, w, h }) => { const [pw, ph] = before, u = (v) => Math.round((pw - ph * 4 / 3) / 2 + v * ph / 480), v = (q) => Math.round(q * ph / 480); return [u(cx - w / 2), v(cy - h / 2), u(cx + w / 2), v(cy + h / 2)]; };
    // a frame just posted may not be on the panel yet: the last one before the picture, or the one after it
    const drawn = (l) => { const a = sides(l.f, box(l.at), lit); return all(a) ? a : sides(l.f, box(l.was), lit); }, all = (r) => r.every((v) => v >= 0.8), text = (r) => r.map((v) => v.toFixed(2)).join(' ');
    if (name === 'no-trcresult') {
      ok(looks.every((l) => l.trust === 0) && m.pdt.e.trc.runs > 10 && !used().includes('S-TRCRESULT'), `${tag} (control): TRC runs (${m.pdt.e.trc.runs}) and is never trusted: ${looks.map((l) => l.trust)}`);
    } else if (name === 'no-lockon') {
      ok(take.lock_posts === posts && m.trc.used && m.ems.moved > 3 && looks.every((l) => l.at === null), `${tag} (control): no post, while the subject is followed: ${take.lock_posts}, ${m.ems.moved}`);
      ok(!looks.some((l) => all(sides(l.f, box({ x: m.trc.last[0], y: m.trc.last[1], w: 60, h: 60 }), lit))), `${tag} (control): no frame is drawn`);
    } else {
      const point = m.trc.target?.at?.[0], off = (l) => { const [a, z] = [l.from, l.to].map((q) => q[0] + point * (q[2] - q[0])); return l.at.x < a ? a - l.at.x : l.at.x > z ? l.at.x - z : 0; };
      ok(m.trc.target?.layer === 'midground', `${tag}: the target is the rider: ${JSON.stringify(m.trc.target)}`);
      const ran = looks.at(-1).from[0] - looks[0].from[0];
      ok(ran > 60, `${tag}: the rider rides on: ${ran} pixels`);
      if (name === 'no-emsmotion') ok(looks.every((l) => l.at.x === start.x) && off(looks.at(-1)) > 50, `${tag} (control): the frame stays where it began: ${JSON.stringify(looks.map((l) => l.at.x))}`);
      else {
        // the frame is that of the last through frame, one or two of LAF's cycles behind the rider
        ok(looks.every((l) => l.at.state === 1 && off(l) <= 16), `${tag}: LAF's place goes with the rider: ${JSON.stringify(looks.map((l) => [l.at.x, l.at.y, l.at.state, l.from[0], l.to[0], Math.round(off(l))]))}`);
        const d = looks.map(drawn);
        ok(d.filter(all).length >= 4, `${tag}: DISP_FRAME draws the frame there: sides ${d.map(text).join(' / ')}`);
        ok(looks.every((l) => l.trust === 1), `${tag}: LAF trusts TRC's place: ${looks.map((l) => l.trust)}`);
        ok(!all(sides(looks.at(-1).f, box(start), lit)), `${tag}: and no more where it began`);
        ok(m.trc.lost === 0 && m.ems.lost === 0, `${tag}: nothing lost: ${m.trc.lost} ${m.ems.lost}`);
        ok(['S-TRCRESULT', 'A-TRCRESULT-1', 'S-EMSMOTION', 'A-EMSMOTION-1', 'S-LVLOCKON', 'H-CPU3MDET', 'S-PDT', 'S-EMS1'].every((u) => used().includes(u)), `${tag}: the stand-ins are listed: ${used().filter((u) => /TRC|EMS|LOCK|MDET|PDT/.test(u))}`);
      }
    }
    key('s1', 'up'); idle(400);
    const f = s.frame('boundary', false);
    if (looks.at(-1).at) ok(take.lock_last.state === 0 || !all(sides(f, box(take.lock_last), lit)), `${tag}: S1 released, the frame goes: ${JSON.stringify(take.lock_last)} ${text(sides(f, box(take.lock_last), lit))}`);
    ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null;
  if (only && !CASES[only]) { console.error(`test_trackframe.mjs: no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  let failed = 0;
  const show = (what, r) => { console.log(`the tracking frame, ${what}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((b) => console.log('  ', b)); failed += r.bad.length; };
  if (!only) show('units', trackUnits());
  for (const name of only ? [only] : casesOf(MODEL)) show(`${MODEL} ${name}`, await trackSession(name));
  process.exit(failed ? 1 : 0);
}
