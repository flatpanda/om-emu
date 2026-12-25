// Focus BKT and Focus Stacking on TAKE_MAIN's still states (docs/hle-gaps/4.3.md 4.3.74, 4.4.md 4.4.15), E143, E146 and
// E147, no ROM check beyond the session's own:
//   focusLensUnit     S-LENSMCU's focus group (A-LENSMCU-4), no firmware: its position for a distance and back, the
//                     range, the distance its state frame gives (4.4.19), the drives a0 b9 and b1 a2, a target
//                     outside the range refused, a lens that does not move
//   focusBktSession   a session in which the menu sets Camera2's Focus BKT on with three shots (the settings read
//                     back), a chart 3 m away, then S1 and S2: after the first picture HsContTake asks BC_EXEC command
//                     25 with token 62, TAKE_MAIN takes its reply (status 0) in HsContRdy, TAKE_FOCUS's
//                     TAKE_CONTINUE_BRACKET (0x603) has run and the next picture's still request 7 has its event 0x100
//                     (token 23) and its completion (token 43); TAKE_MAIN's REC_EXEC_MAIN command 19 with token 71
//                     (Mode 8200, the readout word 2) is answered. Three pictures; the lens's log has two focus drives
//                     (a0 b9) of one equal step toward infinity and the drive back (b1 a2) to the first position; each
//                     capture is focused where the lens stands, and the distance the still reads from the lens driver
//                     (L_OBJdst) is that one, to 5 mm (4.4.19); each file's maker note gives its own frame's focus
//                     (FocusInfo's FocusStepCount and FocusDistance, from the driver's capture snapshot): its control
//                     takes the snapshot before the frame's lens drive as well, and every file but the first has the
//                     frame before's. Then the scene's far background: the first drive ends
//                     at the far end (position 0) and the firmware's end test 0x508c21d7 ends the series after two
//                     pictures of the three. The controls: the mutant no-bkt62 stops at the BC_EXEC request, as before
//                     4.3.74, and never makes the next still request; with lens-stuck (the lens takes the drive and
//                     does not move) and with no-focusplan (this test's own hook: the plan 0x508c23f9 not run, no step) the session stops by
//                     name before the second picture
//   focusStackSession Focus Stacking on by the menu (8 shots, its default): two targets nearer than the first focus and
//                     five farther, a step apart, eight pictures, and the merge's record request (Mode 4108) stops
//                     the session by name
// Run alone: node emu/test/test_focusbkt.mjs [unit|bkt|stack] (OM_EMU_MODEL for another body; exit 1 on a failure).
import { LensMcu, LensError } from '../src/lab/lensmcu.mjs';
import { lensOf } from '../src/lab/lenses.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';

const CAMERA2 = ['wait:1500', 'menu', 'wait:400', 'sub_dial:-1', 'sub_dial:-1', 'sub_dial:-1', 'wait:300'];
const SHOTS = 3, DIGIT_FROM = 9;   // the number's last digit from 99, one DOWN each
const LEAVE = ['menu', 'wait:400', 'menu', 'wait:500'];
// Camera2's page 3, Focus BKT on, then its number of shots 099 -> 003
const FOCUS_BKT = [...CAMERA2, 'right', 'wait:300', 'right', 'wait:300', ...Array(5).fill('down'), 'ok', 'wait:300', 'ok', 'wait:300', 'down', 'ok', 'wait:300',
  'down', 'ok', 'wait:300', 'right', 'up', 'right', ...Array(DIGIT_FROM - SHOTS).fill('down'), 'ok', 'wait:300', ...LEAVE];
// Camera2's page 1, Focus Stacking on: its row, the third on E143, the fourth on E146 and E147 (X)
const focusStack = (row) => [...CAMERA2, ...Array(row).fill('down'), 'ok', 'wait:300', 'ok', 'wait:300', 'down', 'ok', 'wait:300', ...LEAVE];
const SHOOT = ['s1:down', 'wait:700', 's2:down', 'wait:1000'], UP = ['s2:up', 's1:up'];

const frame = (cls, code, v) => ({ cls, code, p1: v & 0xFF, p2: (v >> 8) & 0xFF, tx: new Uint8Array(0), mode: 0, count: 0, dma: false });
export function focusLensUnit() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`the lens's focus group: ${what}`); };
  const u16 = (b, at) => b[at] | b[at + 1] << 8, m = new LensMcu(lensOf());
  m.setFocal(25);
  const state = () => m.frame(frame(0xc1, 0x80, 0x0600));
  ok(u16(state(), 28) === 0 && u16(state(), 12) === 0 && u16(state(), 26) === m.near() && m.near() === 6250, `before a focus: position ${u16(state(), 28)}, range ${u16(state(), 12)}..${u16(state(), 26)}`);
  ok(u16(state(), 6) === 0xFFFF, `the distance at infinity: ${u16(state(), 6)}`);
  ok(m.setFocus(3) && m.position === 210 && u16(state(), 28) === 210 && m.focus_m() === 3, `3 m at 25 mm: position ${m.position}, ${m.focus_m()} m`);
  ok(m.frame(frame(0xa0, 0xb9, 170)) === null && m.position === 170 && Math.abs(m.focus_m() - 3.7015) < 1e-3, `a0 b9 to 170: position ${m.position}, ${m.focus_m()} m`);
  ok(u16(state(), 6) === 740, `the distance at 170, in 5 mm: ${u16(state(), 6)}, not 740`);
  ok(m.frame(frame(0xb1, 0xa2, 210)).length === 2 && m.position === 210 && m.focus_m() === 3, `b1 a2 back to 210: position ${m.position}, ${m.focus_m()} m`);
  ok(u16(state(), 6) === 600, `the distance at 3 m, in 5 mm: ${u16(state(), 6)}, not 600`);
  for (const to of [-1, m.near() + 1]) {
    let e = null;
    try { m.frame(frame(0xa0, 0xb9, to)); } catch (x) { e = x; }
    ok(e instanceof LensError && m.position === 210, `a target of ${to}: ${e ?? 'taken'}, position ${m.position}`);
  }
  m.stuck = true;
  m.frame(frame(0xa0, 0xb9, 100));
  ok(m.position === 210, `the stuck lens moved to ${m.position}`);
  for (const mm of [150, 400]) {
    const lens = { ...lensOf(), zoom: [mm] }, L = new LensMcu(lens);
    ok(L.near() <= 0x7FFF && L.near() * L.um === mm * 250, `a ${mm} mm lens: ${L.near()} pulses of ${L.um} um`);
  }
  return { checks, bad };
}

async function session(tag, setup, settings, mutant) {
  const { openSession } = await import('../host/session.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const s = await openSession({ settle: 600 });
  const steps = (list) => { for (const t of list) { const r = s.step(t); if (!r.ok) return `${t}: ${r.error}`; } return null; };
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
  const e = steps(['scene:on', ...setup]);
  ok(!e, `the menu: ${e}`);
  for (const [name, value] of settings) {
    const r = s.step(`setting:${name}`);
    ok(r.ok && r.setting.value === value, `${name} is ${r.setting?.value ?? r.error}, not ${value}`);
  }
  const p = s.player.session, lens = p.lens;
  if (mutant) p.opts.mutant = mutant;
  if (mutant === 'lens-stuck') lens.mcu.stuck = true;
  if (mutant === 'no-focusplan') p.lab.hook(A(0x508C23F9), (h, r) => h.finish(r, { d0: 0 }), 'test: no-focusplan');
  // the distance in mm each still reads from the lens driver (the return of its call of the getter 0x502bc49f)
  const objdst = [];
  p.lab.observe(A(0x503BCF58) + 7, (l, r) => objdst.push(r.d0 >>> 0), 'test: the still\'s L_OBJdst');
  // the lens's focus moves since `from` in its log: {to, frame}
  const moves = (from) => lens.log.slice(from).filter(([k]) => k === 'focus').map(([, d]) => ({ to: Number(/(?:-> |position )(\d+) \(/.exec(d)[1]), frame: /by (\w+ \w+)/.exec(d)?.[1] ?? null }));
  return { s, p, lens, ca: p.camapp, steps, ok, moves, objdst, done: () => ({ checks, bad }) };
}

// A file's focus by its maker note: {step, mm} from the FocusInfo IFD (tag 0x2050), FocusStepCount 0x0301 (SHORT) and
// FocusDistance 0x0305 (RATIONAL, whose first number is the mm); null where the note has no such IFD. The note's
// offsets count from its own start, its IFD follows the 16 bytes "OM SYSTEM" (NUL x 3) "II" and the version
function focusInfo(b) {
  const x = readExif(b), n = x?.exif?.get(0x927C);
  if (!n || x.makernote.header !== 'OM SYSTEM') return null;
  const dv = new DataView(n.buffer, n.byteOffset, n.length);
  const entry = (ifd, tag) => { for (let k = 0; k < dv.getUint16(ifd, true); k++) if (dv.getUint16(ifd + 2 + 12 * k, true) === tag) return ifd + 10 + 12 * k; return null; };
  const at = entry(16, 0x2050);
  if (at === null) return null;
  const ifd = dv.getUint32(at, true), step = entry(ifd, 0x0301), mm = entry(ifd, 0x0305);
  return step === null || mm === null ? null : { step: dv.getUint16(step, true), mm: dv.getUint32(dv.getUint32(mm, true), true) };
}

const CASES = [null, 'no-bkt62', 'lens-stuck', 'no-focusplan'];
export async function focusBktSession(cases = CASES) {
  const bad = [];
  let checks = 0;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (cases.includes(null)) {
    // control of the maker note's check: the snapshot taken before the frame's lens drive
    const tag = `${MODEL}, Focus BKT, 3 shots (control: the snapshot before the lens's drive)`;
    let x = null;
    try {
      x = await session(tag, FOCUS_BKT, [['MODE_BRACKET_MF_ONOFF', 1]], null);
      const { p, ca, lens, steps, ok, moves } = x, snap = ca.lens_snapshot.bind(ca), drive = ca.take.series_lens.bind(ca.take);
      ca.take.series_lens = (...a) => { snap(); ca.lens_snapshot = () => {}; return drive(...a); };
      ok(steps(['scene:preset=chart']) === null, 'the chart');
      const log0 = lens.log.length, stop = steps(SHOOT), at = moves(log0).map((v) => v.to), vol = openVolume((lba, k) => p.storage.card.read(lba, k));
      const got = ca.images.map((i) => focusInfo(vol.data(vol.find(i.file.path.split('\\').slice(1).join('/'))))?.step);
      ok(stop === null && got.join() === [at[0], at[0], at[1]].join(), `${stop ?? 'no stop'}, the files' steps ${got}, not a frame late (${at})`);
    } catch (e) {
      checks++; bad.push(`${tag}: threw ${e.stack ?? e}`);
    } finally {
      if (x) { const d = x.done(); checks += d.checks; bad.push(...d.bad); x.s.close(); }
    }
  }
  for (const mutant of cases) {
    const tag = `${MODEL}, Focus BKT, 3 shots${mutant ? ` (mutant ${mutant})` : ''}`;
    let x = null;
    try {
      x = await session(tag, FOCUS_BKT, [['MODE_BRACKET_MF_ONOFF', 1], ['MODE_BRACKET_MF_LIMIT_NUMBER', SHOTS]], mutant);
      const { s, p, ca, lens, steps, ok, moves, objdst } = x, take = ca.take, from = take.requests.length;
      ok(steps(['scene:preset=chart']) === null, 'the chart');
      const log0 = lens.log.length, stop = steps(SHOOT);
      const rq = take.requests.slice(from), at = (f) => rq.findIndex(f), took = (token, state) => at((x) => x.dir === 'in' && x.task === 'TAKE_MAIN' && x.token === token && x.state === state);
      const asked = at((x) => x.dir === 'out' && x.name === 'BC_EXEC' && x.command === 25 && x.token === 62);
      const next = at((x) => x.dir === 'out' && x.command === 7 && /HsContRdy/.test(x.name));
      if (mutant === 'no-bkt62') {
        ok(/BC_EXEC command 0x19 with reply token 62 on TAKE_POST/.test(stop ?? ''), `the stop is ${stop}, not the BC_EXEC request`);
        ok(asked < 0 && next < 0, `the request answered (${asked}) or the next still request made (${next})`);
        continue;
      }
      if (mutant) {
        const m = moves(log0).filter((v) => v.frame);
        ok(/Focus BKT or Focus Stacking: the picture of the series' next frame, the shot 2: the lens did not move since the frame before/.test(stop ?? '') && ca.images.length === 1 && !m.length,
          `the stop is ${stop}, not the second frame's picture, ${ca.images.length} pictures, not 1, or the lens moved: ${JSON.stringify(m)}`);
        continue;
      }
      ok(stop === null, `the series stopped: ${stop}`);
      const reply = took(62, 27);
      ok(asked >= 0 && reply > asked && rq[reply].status === 0, `BC_EXEC 25 with token 62 at ${asked}, its reply taken in state 27 at ${reply} (status ${rq[reply]?.status})`);
      const focus = at((x) => x.dir === 'out' && x.name === 'TAKE_FOCUS' && x.command === 0x603 && x.sync);
      ok(focus > asked && next > focus, `TAKE_FOCUS 0x603 at ${focus}, the next still request at ${next}, after the BC_EXEC request at ${asked}`);
      ok(took(23, 27) > next && took(43, 27) > next, `the next still request's tokens 23 and 43 at ${took(23, 27)} and ${took(43, 27)}, after ${next}`);
      const rec = at((x) => x.dir === 'out' && x.task === 'TAKE_MAIN' && x.name === 'REC_EXEC_MAIN' && x.command === 19 && x.token === 71);
      ok(/Mode 8200, \+84 2:/.test(rq[rec]?.answer ?? ''), `REC_EXEC_MAIN's command 19 at ${rec}: ${rq[rec]?.answer}, not of Mode 8200 with +84 2`);
      // the lens: S1's focus, two steps toward infinity, back
      const m = moves(log0), [p0, p1, p2, p3] = m.map((v) => v.to), step = p0 - p1;
      ok(m.length === 4 && m.map((v) => v.frame).join() === ',a0 b9,a0 b9,b1 a2' && step > 0 && p1 - p2 === step && p3 === p0, `the lens's focus moves ${JSON.stringify(m)}, not S1's, two equal steps down and back`);
      const files = ca.images.map((i) => i.file?.path), foci = p.scene.captures.map((c) => c.focus_m);
      ok(files.length === SHOTS && new Set(files).size === SHOTS && files.every(Boolean), `${files.length} files: ${files}`);
      ok(foci.length === SHOTS && foci[0] === 3 && foci[1] > foci[0] && foci[2] > foci[1] && p.scene.lens.focus_m === 3, `the captures' focus ${foci.join(', ')} m, then ${p.scene.lens.focus_m} m`);
      ok(objdst.length === SHOTS && objdst.every((v, k) => Math.abs(v - foci[k] * 1000) <= 2.5), `the stills' L_OBJdst ${objdst.join(', ')} mm, not the captures' focus`);
      const vol = openVolume((lba, k) => p.storage.card.read(lba, k)), notes = files.map((f) => focusInfo(vol.data(vol.find(f.split('\\').slice(1).join('/')))));
      ok(notes.every((v, k) => v && v.step === [p0, p1, p2][k] && Math.abs(v.mm - foci[k] * 1000) <= 2.5), `the files' maker notes ${JSON.stringify(notes)}, not the captures' focus at ${p0}, ${p1}, ${p2}`);
      // from the far background: the end of the lens's range after one step
      const log1 = lens.log.length, end = steps([...UP, 'wait:1000', 'scene:preset=static', 'wait:300', ...SHOOT, ...UP, 'wait:1000']), far = moves(log1);
      const last = far.findIndex((v) => v.frame === 'a0 b9' && v.to === 0);
      ok(end === null && ca.images.length === SHOTS + 2, `at infinity's end: ${end ?? 'no stop'}, ${ca.images.length - SHOTS} pictures, not 2`);
      ok(last >= 0 && far.filter((v) => v.frame === 'a0 b9').length === 1 && far[last + 1]?.frame === 'b1 a2' && far[last + 1].to === far[last - 1]?.to, `the focus moves ${JSON.stringify(far)}, not one to 0 and back`);
    } catch (e) {
      checks++; bad.push(`${tag}: threw ${e.stack ?? e}`);
    } finally {
      if (x) { const d = x.done(); checks += d.checks; bad.push(...d.bad); x.s.close(); }
    }
  }
  return { checks, bad };
}

export async function focusStackSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const x = await session(`${MODEL}, Focus Stacking`, focusStack(MODEL === 'E143' ? 2 : 3), [['MODE_FOCUS_STACKING_ONOFF', 1], ['MODE_FOCUS_STACKING_NUMBER', 8]], null);
  const { s, ca, lens, steps, ok, moves } = x;
  try {
    ok(steps(['scene:preset=chart']) === null, 'the chart');
    const log0 = lens.log.length, stop = steps([...SHOOT, 'wait:1000', ...UP, 'wait:500']);
    const [first, ...drives] = moves(log0), to = drives.filter((v) => v.frame === 'a0 b9').map((v) => v.to - first.to), step = to[0] - to[1];
    ok(step > 0 && to.join() === [2, 1, -1, -2, -3, -4, -5].map((k) => k * step).join() && drives.at(-1).frame === 'b1 a2' && drives.at(-1).to === first.to, `the lens's targets from ${first.to}: ${to}, not two nearer, five farther, a step apart, and back`);
    ok(ca.images.length === 8, `${ca.images.length} pictures, not 8`);
    ok(/the Focus Stacking merge: the application asks REC for one file of the 8 frames 1, 2, 3, 4, 5, 6, 7, 8 .*Mode 4108/.test(stop ?? ''), `the stop is ${stop}, not the merge`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return x.done();
}

if (process.argv[1] === (await import('node:url')).fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { unit: ['the lens\'s focus group', focusLensUnit], bkt: ['Focus BKT', focusBktSession], stack: ['Focus Stacking', focusStackSession] };
  let failed = 0;
  for (const [k, [name, run]] of Object.entries(parts)) {
    if (process.argv[2] && process.argv[2] !== k) continue;
    const r = await run();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
