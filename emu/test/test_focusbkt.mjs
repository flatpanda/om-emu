// Focus BKT and Focus Stacking on TAKE_MAIN's still states (docs/hle-gaps/4.3.md 4.3.74, 4.4.md 4.4.15), E143, E146 and
// E147, no ROM check beyond the session's own:
//   focusLensUnit     S-LENSMCU's focus group (A-LENSMCU-4), no firmware: its position for a distance and back, the
//                     range, the distance its state frame gives (4.4.19), the drives a0 b9 and b1 a2, a target
//                     outside the range refused, a lens that does not move; when a series' further frame is taken: at its
//                     target, elsewhere than before or at an end of the range
//   lensOpticsUnit    S-LENSMCU's replies about its optics, its shading and its drives (A-LENSMCU-5, 4.7.73), no
//                     firmware: the focal length and the magnification the body makes of c2 f3 at three zoom steps and
//                     both ends of the range, by the body's formula written here; the drives' Av, zoom step and place;
//                     16 focus steps; the commands refused. Its control: the zeros the lab answered before
//   focusBktSession   a session in which the menu sets Camera2's Focus BKT on with three shots (the settings read
//                     back), a chart 3 m away, then S1 and S2: after the first picture HsContTake asks BC_EXEC command
//                     25 with token 62, TAKE_MAIN takes its reply (status 0) in HsContRdy, TAKE_FOCUS's
//                     TAKE_CONTINUE_BRACKET (0x603) has run and the next picture's still request 7 has its event 0x100
//                     (token 23) and its completion (token 43); TAKE_MAIN's REC_EXEC_MAIN command 19 with token 71
//                     (Mode 8200, the readout word 2) is answered. Three pictures; the lens's log has two focus drives
//                     (a0 b9) of one equal step toward infinity and the drive back (b1 a2) to the first position; each
//                     drive's reply puts the plan's Av and the lens's place into the record (4.7.73; its control the
//                     old zeros). Each capture is focused where the lens stands, and the distance the still reads from
//                     the lens driver (L_OBJdst) is that one, to 5 mm (4.4.19); each file's maker note gives its own
//                     frame's focus (FocusInfo's FocusStepCount and FocusDistance, from the driver's capture snapshot):
//                     its control takes the snapshot before the frame's lens drive as well, and every file but the
//                     first has the frame before's. Then the chart 200 m away: the first drive ends
//                     at the far end (position 0) and the firmware's end test 0x508c21d7 ends the series after two
//                     pictures of the three. The controls: the mutant no-bkt62 stops at the BC_EXEC request, as before
//                     4.3.74, and never makes the next still request; with lens-stuck (the lens takes the drive and
//                     does not move) and with no-focusplan (this test's own hook: the plan 0x508c23f9 not run, no step) the session stops by
//                     name before the second picture
//   focusStackSession Focus Stacking on by the menu with its default 8 shots, then in a session of its own with 5, the
//                     differential at 10, over a scene of this test's: a strip at 3 m between a near field at 2.2 m and a
//                     far one at 60 m (docs/hle-gaps/4.3.md 4.3.105). The lens goes a step apart to targets nearer and
//                     farther than the first focus, and back; each frame has a file, none sharp in all three depths; then
//                     the merge's one (Mode 4108, REC_MAIN's own packet) is, shows the middle 4480 / 5184 of the frames
//                     and has StackedImage 9 with the count. The control: a second press with the mutant stack-one, whose
//                     merge keeps the first frame alone: not sharp in all three. At RAW + JPEG each frame has both files, the
//                     fifth's .ORF with the scene as the others', though its Bayer frame lies across the end of the CPU's
//                     view of the DRAM (4.3.73), and the merge a JPEG alone; the same five with hot pixels. With 3 shots and S2
//                     let go in the first frame the merge follows the last by itself; with the mutant stack-early, which
//                     answers the last frame's record request ahead of TAKE's take-complete event, it does not. With the white-balance
//                     step off (OM_EMU_REC_WB=off) the merge is recorded without it. With
//                     the lens at its near end, where the first target is held, the 8 frames and the merge all the same;
//                     one that does not move stops the series at the third picture, whose target is elsewhere
// Run alone: node emu/test/test_focusbkt.mjs [unit|optics|bkt|stack] (OM_EMU_MODEL for another body; exit 1 on a
// failure).
import { LensMcu, LensError } from '../src/lab/lensmcu.mjs';
import { lensOf } from '../src/lab/lenses.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { MODEL } from '../src/fw/model.mjs';
import { decodeStrip } from '../refs/orf.mjs';
import { cameraNumbers } from '../refs/makernote.mjs';
import { ifd } from './test_raw.mjs';
import { partNamed } from './testrun.mjs';

const CAMERA2 = ['wait:1500', 'menu', 'wait:400', 'sub_dial:-1', 'sub_dial:-1', 'sub_dial:-1', 'wait:300'];
const SHOTS = 3, DIGIT_FROM = 9;   // the number's last digit from 99, one DOWN each
const LEAVE = ['menu', 'wait:400', 'menu', 'wait:500'];
// Camera2's page 3, Focus BKT on, then its number of shots 099 -> 003
const FOCUS_BKT = [...CAMERA2, 'right', 'wait:300', 'right', 'wait:300', ...Array(5).fill('down'), 'ok', 'wait:300', 'ok', 'wait:300', 'down', 'ok', 'wait:300',
  'down', 'ok', 'wait:300', 'right', 'up', 'right', ...Array(DIGIT_FROM - SHOTS).fill('down'), 'ok', 'wait:300', ...LEAVE];
// Camera2's page 1, Focus Stacking on: its row, the third on E143, the fourth on E146 and E147 (X); the number of shots
// from its 8 down to n; the focus differential from its 5 up to 10
const focusStack = (row, n) => [...CAMERA2, ...Array(row).fill('down'), 'ok', 'wait:300', 'ok', 'wait:300', 'down', 'ok', 'wait:300',
  'down', 'ok', 'wait:300', ...Array(8 - n).fill('down'), 'ok', 'wait:300', 'down', 'ok', 'wait:300', ...Array(5).fill('up'), 'ok', 'wait:300', ...LEAVE];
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
  // [1] and [6], infinity's position and the closest distance's (0x5012932f, 0x5094d1c3, 0x5094d1f3): no travel past them
  const range = Array.from({ length: 8 }, (_, i) => u16(state(), 12 + 2 * i));
  ok(range[1] === 0 && range[6] === m.near() && range.every((v, i) => i === 0 || v >= range[i - 1]) && range.join() !== range.map((_, i) => Math.round(m.near() * i / 7)).join(), `the range's second entry is infinity, its seventh the near end, not evenly spaced: ${range}`);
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
  // a further frame of a series: [at, the drive's target or null, stuck, taken]
  for (const [at, to, stuck, want] of [[210, 170, false, true], [210, 170, true, false], [210, 210, false, false], [210, null, false, false], [0, 0, false, true], [6250, 6250, false, true], [6250, 6200, true, false], [0, null, false, false]]) {
    const L = new LensMcu();
    L.setFocal(25); L.position = at; L.stuck = stuck;
    if (to !== null) L.frame(frame(0xa0, 0xb9, to));
    ok(L.took(at) === want, `a further frame from ${at}, driven to ${to}${stuck ? ', stuck' : ''}: ${L.took(at)}, not ${want}`);
  }
  for (const mm of [150, 400]) {
    const lens = { ...lensOf(), zoom: [mm] }, L = new LensMcu(lens);
    ok(L.near() <= 0x7FFF && L.near() * L.um === mm * 250, `a ${mm} mm lens: ${L.near()} pulses of ${L.um} um`);
  }
  return { checks, bad };
}

// S-LENSMCU's replies about its optics and its drives (A-LENSMCU-5; docs/hle-gaps/4.7.md 4.7.73), no firmware
export function lensOpticsUnit() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`the lens's optics: ${what}`); };
  const m = new LensMcu(lensOf()), Z = m.lens.zoom, n = Z.length, u16 = (b, at) => b[at] | b[at + 1] << 8;
  const f32 = (b, at) => new DataView(b.buffer, b.byteOffset).getFloat32(at, true), near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.abs(b);
  // the body's own formula (0x5013d1cb..0x5013d2a9, 0x5013d386) over a zoom step's row: [opt_param, image_mag]
  const body = (b, z, x) => {
    const K = Array.from({ length: 8 }, (_, k) => f32(b, 4 * (k * n + z))), d = Math.max(0, x - u16(b, 32 * n + 2 * z));
    const FL = K[0] + K[1] * d + K[2] * d * d, mag = K[3] * d + K[4] * d * d, P = K[5] + K[6] * d + K[7] * d * d;
    return [32 * (FL * (1 + mag) + mag * P), 2048 * mag];
  };
  for (const mm of [12, 25, 40]) {
    m.setFocal(mm);
    const b = m.frame(frame(0xc2, 0xf3, 0)), z = m.zoom, at = (v) => body(b, z, v).map((x) => Math.round(x)).join();
    ok(b.length === 34 * n + 1 && Z[z] === mm && near(f32(b, 4 * z), mm) && near(f32(b, 4 * (3 * n + z)), m.um / 1000 / mm), `c2 f3 at ${mm} mm: ${b.length} bytes, L_FLact ${f32(b, 4 * z)}, L_LatMAG ${f32(b, 4 * (3 * n + z))}`);
    // (the near end's magnification is 1/4: the focal length and a quarter more)
    ok(at(0) === `${32 * mm},0` && at(m.near()) === `${40 * mm},512`, `what the body makes of it at ${mm} mm: infinity ${at(0)}, the near end ${at(m.near())}`);
  }
  m.setFocal(25);
  const shade = m.frame(frame(0xc1, 0xfa, 0));
  ok(shade.length === 33 && Array.from({ length: 16 }, (_, k) => u16(shade, 2 * k)).every((v) => v === 8192), `c1 fa: ${shade}`);
  const wide = m.apact(), F56 = 1276, drive = (cls, code, v) => { const b = m.frame(frame(cls, code, v)); return b.length === 4 ? [u16(b, 0), b[2], b[3]].join() : `${b.length} bytes`; };
  ok(drive(0xb1, 0xd1, F56) === `${F56},${m.zoom},0` && drive(0xb1, 0xd2, 900) === `${F56},${m.zoom},0` && drive(0xb1, 0xd7, 0) === `${wide},${m.zoom},0` && wide !== F56, `the drives b1 d1 to F5.6, d2, d7: the Av ${m.apact()}, wide open ${wide}`);
  m.setFocus(3);
  m.frame(frame(0xa0, 0xb9, 170));
  const both = m.frame(frame(0xb2, 0xd1, F56));
  ok(both.length === 4 && u16(both, 0) === F56 && u16(both, 2) === 170 && m.apact() === F56, `b2 d1 after a0 b9 to 170: ${u16(both, 0)}, ${u16(both, 2)}`);
  const back = m.frame(frame(0xb1, 0xa2, 210));
  ok(back.length === 2 && u16(back, 0) === 210, `b1 a2 to 210 answers the place: ${back}`);
  for (const code of [0xd2, 0xd7, 0x07]) {
    let e = null;
    try { m.frame(frame(0xb2, code, 0)); } catch (x) { e = x; }
    ok(e instanceof LensError, `b2 ${code.toString(16)}, whose reply is not made here: ${e ?? 'taken'}`);
  }
  // the focus steps (A-LENSMCU-3): 16 from infinity to the near end, in the table's length and the state frame
  const lift = m.frame(frame(0xc1, 0xfe, 0)), step = (v) => { m.position = v; return m.frame(frame(0xc1, 0x80, 0x0600))[5]; };
  ok(lift.length === 16 * n + 1 && lift.subarray(0, 16 * n).every((v) => v === 255) && m.frame(frame(0xc3, 0xf0, 0))[44] === 16, `c1 fe: ${lift.length - 1} bytes, L_FCENCdiv ${m.frame(frame(0xc3, 0xf0, 0))[44]}`);
  ok(step(0) === 0 && step(m.near()) === 15 && step(m.near() - 1) === 14 && step(Math.ceil(m.near() / 15)) === 1, `the state's focus step at infinity, at the near end and one short of it: ${[step(0), step(m.near()), step(m.near() - 1)]}`);
  // LAF_DIS_M, the state's 8 u16 at 12: the second is infinity, as E146 and E147 take it for the 12-40,
  // and the last two are the near end (lensmcu.mjs rangeEntry)
  const st = m.frame(frame(0xc1, 0x80, 0x0600)), dis = Array.from({ length: 8 }, (_, k) => u16(st, 12 + 2 * k));
  ok(dis[0] === 0 && dis[1] === 0 && dis[6] === m.near() && dis[7] === m.near() && dis.slice(2, 7).every((v, k) => v > dis[k + 1]), `LAF_DIS_M: ${dis}`);
  // the control: the zeros the lab answered before, by which the lens has no focal length and stands at infinity
  m.zeros = true;
  const none = m.frame(frame(0xc2, 0xf3, 0)), old = m.frame(frame(0xb2, 0xd1, F56));
  ok(body(none, m.zoom, 170).join() === '0,0' && old.join() === '0,0,0,0' && m.frame(frame(0xb1, 0xd1, F56)).join() === '0,0,0,0' && !m.frame(frame(0xc1, 0xfa, 0)).some(Boolean), `control, the old zeros: ${body(none, m.zoom, 170)}, ${old}`);
  return { checks, bad };
}

async function session(tag, setup, settings, mutant, more = {}) {
  const { openSession } = await import('../host/session.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const s = await openSession({ settle: 600, ...more });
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
  // what the lens record holds when the driver has put a drive's reply into it (4.7.73), at the end of 0x502b2baa, the
  // function before 0x502b2bcf, which a b2 d1's completion and a b1 a2's call: [the frame, L_APACTnow (+16),
  // L_PULSE_M[0] (+40)]
  const drives = [], word = (o) => { const b = p.lab.sim.read(p.lab.sim.u32(A(0xA32CAA8C)) + o, 2); return b[0] | b[1] << 8; };
  p.lab.observe(A(0x502B2BCF) - 4, () => drives.push([lens.mcu.frames.at(-1)[0].slice(0, 5), word(16), word(40)]), 'test: the drive\'s record');
  // the lens's focus moves since `from` in its log: {to, frame}
  const moves = (from) => lens.log.slice(from).filter(([k]) => k === 'focus').map(([, d]) => ({ to: Number(/(?:-> |position )(\d+) \(/.exec(d)[1]), frame: /by (\w+ \w+)/.exec(d)?.[1] ?? null }));
  return { s, p, lens, ca: p.camapp, steps, ok, moves, objdst, drives, done: () => ({ checks, bad }) };
}

// A file's focus by its maker note (refs/makernote.mjs): {step, mm} from FocusStepCount and FocusDistance, whose first
// number is the mm; null where the note has no such numbers
function focusInfo(b) {
  const f = cameraNumbers(b).note.FocusInfo;
  return f?.FocusStepCount === undefined || !f.FocusDistance ? null : { step: f.FocusStepCount, mm: f.FocusDistance[0] };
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
      const { p, ca, lens, steps, ok, moves, drives } = x, snap = ca.lens_snapshot.bind(ca), drive = ca.take.series_lens.bind(ca.take);
      ca.take.series_lens = (...a) => { snap(); ca.lens_snapshot = () => {}; return drive(...a); };
      ok(steps(['scene:preset=chart']) === null, 'the chart');
      lens.mcu.zeros = true;             // and the drives' replies as they were: the aperture 0, the focus at infinity
      const log0 = lens.log.length, stop = steps(SHOOT), at = moves(log0).map((v) => v.to), vol = openVolume((lba, k) => p.storage.card.read(lba, k));
      const got = ca.images.map((i) => focusInfo(vol.data(vol.find(i.file.path.split('\\').slice(1).join('/'))))?.step);
      ok(stop === null && got.join() === [at[0], at[0], at[1]].join(), `${stop ?? 'no stop'}, the files' steps ${got}, not a frame late (${at})`);
      ok(drives.map((v) => v[0]).join() === 'b2 d1,b2 d1,b1 a2' && drives.every((v) => v[2] === 0) && drives[1][1] === 0, `control, the lens's old zeros: the record after the drives ${drives.join(' ')}`);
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
      const { s, p, ca, lens, steps, ok, moves, objdst, drives } = x, take = ca.take, from = take.requests.length;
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
      // the record right after each drive with the focus: the plan's Av and the a0 b9's target; and after the way back
      const av = ca.plan.av, told = drives.map((v) => (v[0] === 'b1 a2' ? [v[0], v[2]] : v).join()).join(' ');
      ok(told === `b2 d1,${av},${p1} b2 d1,${av},${p2} b1 a2,${p0}`, `the record after the drives ${told}, not the Av ${av} at ${p1} and ${p2}, then ${p0}`);
      const files = ca.images.map((i) => i.file?.path), foci = p.scene.captures.map((c) => c.focus_m);
      ok(files.length === SHOTS && new Set(files).size === SHOTS && files.every(Boolean), `${files.length} files: ${files}`);
      ok(foci.length === SHOTS && foci[0] === 3 && foci[1] > foci[0] && foci[2] > foci[1] && p.scene.lens.focus_m === 3, `the captures' focus ${foci.join(', ')} m, then ${p.scene.lens.focus_m} m`);
      ok(objdst.length === SHOTS && objdst.every((v, k) => Math.abs(v - foci[k] * 1000) <= 2.5), `the stills' L_OBJdst ${objdst.join(', ')} mm, not the captures' focus`);
      const vol = openVolume((lba, k) => p.storage.card.read(lba, k)), notes = files.map((f) => focusInfo(vol.data(vol.find(f.split('\\').slice(1).join('/')))));
      ok(notes.every((v, k) => v && v.step === [p0, p1, p2][k] && Math.abs(v.mm - foci[k] * 1000) <= 2.5), `the files' maker notes ${JSON.stringify(notes)}, not the captures' focus at ${p0}, ${p1}, ${p2}`);
      // from far away: the end of the lens's range after one step
      const log1 = lens.log.length, end = steps([...UP, 'wait:1000', 'scene:layer.0.depth_m=200', 'wait:300', ...SHOOT, ...UP, 'wait:1000']), far = moves(log1);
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

// The stack's scene, made here: far columns at 60 m, a strip in the middle at 3 m, where the AF point is, and a near one on
// the left at 2.2 m, each of small checks, 4 pixels of a file's rendered frame a side at 25 mm, with a light of its own.
// [name, depth, the fractions of the frame's width it covers, the checks' two reflectances]
const STACK_LAYERS = [['far', 60, [-9, 9], [0.1, 0.5]], ['middle', 3, [0.4, 0.6], [0.02, 0.1]], ['near', 2.2, [-9, 0.35], [0.1, 0.5]]];
const WIDTH = 17.4 / 25, CHECK = 4 * WIDTH / 800;      // the frame's width and a check's side, in distances
// where a file's columns show one layer alone, in a whole frame and in its middle 86 %
const ZONES = { near: [0.05, 0.25], middle: [0.43, 0.57], far: [0.75, 0.95] };
// even: the checks by turns, light and dark (test_focusbkt_old.mjs: a contrast alone); otherwise by a rule that does not repeat,
// as a stack's frames must fit in one place
export function stackScene(SC, scene, even = false) {
  scene.layers = STACK_LAYERS.map(([name, z, [from, to], v]) => {
    const key = `test-stack-${name}${even ? '-even' : ''}`, side = CHECK * z, x0 = (from - 0.5) * WIDTH * z, x1 = (to - 0.5) * WIDTH * z;
    SC.PATTERNS[key] = (X, Y, o) => {
      const i = Math.floor(X / side), j = Math.floor(Y / side);
      const c = v[(even ? i + j : Math.imul(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) + 0x7f4a7c15, 0x9e3779b1) >>> 23) & 1];
      if (X < x0 || X >= x1) o.fill(0); else o.fill(c, 0, 3), o[3] = 1;
    };
    return { name, depth_m: z, speed: 0, pattern: key };
  });
  SC.touchScene(scene);
}
// a file on the card: each zone's step of the luma over two pixels (how steep its checks' edges are), the width of the dark strip
// in the middle as a share of the picture's, its size and its maker note's StackedImage
export async function stackFile(b) {
  const { decodeJpeg } = await import('../refs/jpeg.mjs'), { stackedImage } = await import('./test_hdrshot.mjs');
  const { components: [{ samples: y, width: w, height: h }] } = decodeJpeg(b), sd = {}, r0 = Math.floor(0.4 * h), r1 = Math.floor(0.6 * h);
  for (const [k, [from, to]] of Object.entries(ZONES)) {
    let n = 0, sq = 0;
    for (let r = r0; r < r1; r++) for (let x = Math.floor(from * w); x < to * w; x++) { const v = y[r * w + x] - y[r * w + x + 2]; n++; sq += v * v; }
    sd[k] = Math.sqrt(sq / n);
  }
  let dark = 0;
  const mean = Float64Array.from({ length: w }, (_, x) => { let s = 0; for (let r = r0; r < r1; r++) s += y[r * w + x]; return s / (r1 - r0); }), at = (u) => mean.slice(Math.floor((u - 0.03) * w), Math.floor((u + 0.03) * w)).reduce((p, q) => p + q, 0) / Math.floor(0.06 * w);
  const half = (at(0.5) + at(0.85)) / 2, box = 24;
  for (let x = box; x < w - box; x++) dark += mean.slice(x - box, x + box).reduce((p, q) => p + q, 0) / (2 * box) < half;
  return { sd, strip: dark / w, size: [w, h], stacked: stackedImage(readExif(b)?.exif?.get(0x927C) ?? []) };
}
const KEPT = 4480 / 5184;              // of a frame's width and height, in the merged picture (0x5049eaa0)

// counts: [the number of shots the menu sets, the presses: null, a mutant, 'raw', at RAW + JPEG, 'hot', with hot pixels, or
// 'short', S2 let go in the first frame (stack-early: too)]
export async function focusStackSession(counts = [[8, [null]], [5, [null, 'stack-one', 'raw', 'hot']], [3, ['short', 'stack-early']], ...(MODEL === 'E143' ? [[3, ['short'], 'off']] : [])]) {
  const bad = [];
  let checks = 0;
  for (const c of counts) { const r = await stackCount(...c); checks += r.checks; bad.push(...r.bad); }
  if (counts.some(([n]) => n === 8)) for (const f of [stackNearEnd, stackResidue]) { const r = await f(8); checks += r.checks; bad.push(...r.bad); }
  return { checks, bad };
}
// H-FOCUSBLOCK: the byte the firmware leaves open in the driver's request block. With something else than 0 in it the
// driver leaves the focus where it is; the builds of E146 and E147 clear it themselves
async function stackResidue(n) {
  const { MODEL } = await import('../src/fw/model.mjs'), open = MODEL === 'E143';
  const x = await session(`${MODEL}, Focus Stacking with a byte left on the stack`, focusStack(open ? 2 : 3, n), [['MODE_FOCUS_STACKING_ONOFF', 1]], null);
  const { p, ca, steps, ok } = x;
  try {
    p.opts.mutant = 'focus-residue';
    const { lab } = p;
    const had = ca.images.length, stop = steps([...SHOOT, 'wait:1000', ...UP, 'wait:1500']);
    ok(open ? /the shot \d+: the lens did not move since the frame before/.test(stop ?? '') : stop === null && ca.images.length === had + n + 1, `${stop?.slice(0, 300) ?? 'no stop'}, ${ca.images.length - had} files`);
    ok(lab.focus_block === (open ? 0 : null), `the open block: ${lab.focus_block}`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { x.s.close(); }
  return x.done();
}
// the lens at the near end of its range, 0.5 m at 100 mm: the list's first target is held there
async function stackNearEnd(n) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const x = await session(`${MODEL}, Focus Stacking from the near end`, focusStack(MODEL === 'E143' ? 2 : 3, n), [['MODE_FOCUS_STACKING_ONOFF', 1]], null, { lens: 'olympus-12-100-4' });
  const { p, ca, lens, steps, ok, moves } = x;
  try {
    ok(steps(['scene:focal_mm=100', 'scene:preset=chart,layer.0.depth_m=0.4', 'scene:focus_m=0.4']) === null && lens.mcu.position === lens.mcu.near(), `the lens at ${lens.mcu.position}, not its near end ${lens.mcu.near()}`);
    const { stacks } = p.storage.rec, first = ca.images.length, log0 = lens.log.length, merges = ca.takepic_merges, stop = steps([...SHOOT, 'wait:1000', ...UP, 'wait:1500']), m = moves(log0), to = m.map((v) => v.to), step = to[0] - to[1];
    // (equal checks fit in several places and blur away at this distance, so that MDET finds no one shift and the library
    // leaves the frames out: REC_IMAGE answers the request itself, with the status 0 and no file)
    ok(stop === null && ca.images.length === first + n && ca.takepic_merges === merges && stacks.length === 1 && stacks[0].lost && stacks[0].status === 0 && ca.takepic_shots.size === 0,
      `${stop?.slice(0, 300) ?? 'no stop'}, ${ca.images.length - first} files, not the ${n} frames' alone; the merge ${JSON.stringify(stacks.map(({ lost, status }) => [lost, status]))}`);
    // (the first drive leaves the lens where it is: no move)
    ok(m.length === n - 1 && step > 0 && to.slice(0, -1).every((v, k) => v === lens.mcu.near() - (k + 1) * step) && to.at(-1) === lens.mcu.near(), `the lens's moves ${to}, not ${n - 2} equal steps from ${lens.mcu.near()} and back`);
    lens.mcu.stuck = true;
    const had = ca.images.length, stuck = steps([...SHOOT, 'wait:1000', ...UP, 'wait:1500']);
    ok(/the shot \d+: the lens did not move since the frame before/.test(stuck ?? '') && ca.images.length === had + 2, `the lens stuck: ${stuck?.slice(0, 300) ?? 'no stop'}, ${ca.images.length - had} files, not 2`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { x.s.close(); }
  return x.done();
}
// S1, then S2 for 0.05 s, in the first frame (the session's own s2:down goes on until the frames are taken); the stop's text or null
function shortPress(p) {
  const lab = p.lab, idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) p.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  try { for (const [k, dir, ms] of [['s1', 'down', 700], ['s2', 'down', 50], ['s2', 'up', 0], ['s1', 'up', 5000]]) { p.key(k, dir); p.camapp.pump(); idle(ms); } } catch (e) { return e.message; }
  return null;
}
// wb: OM_EMU_REC_WB of the session
async function stackCount(n, presses, wb = null) {
  const had_wb = process.env.OM_EMU_REC_WB;
  if (wb !== null) process.env.OM_EMU_REC_WB = wb;
  try { return await stackRun(n, presses, wb); } finally { if (had_wb === undefined) delete process.env.OM_EMU_REC_WB; else process.env.OM_EMU_REC_WB = had_wb; }
}
async function stackRun(n, presses, wb) {
  const { A } = await import('../src/fw/model.mjs'), SC = await import('../src/lab/scene.mjs'), { recStandIns } = await import('../src/lab/rec.mjs'), { settingNames } = await import('../host/setnames.mjs');
  const x = await session(`${MODEL}, Focus Stacking${wb === null ? '' : `, OM_EMU_REC_WB=${wb}`}`, focusStack(MODEL === 'E143' ? 2 : 3, n), [['MODE_FOCUS_STACKING_ONOFF', 1], ['MODE_FOCUS_STACKING_NUMBER', n]], null);
  const { p, s, ca, lens, steps, ok, moves } = x;
  try {
    stackScene(SC, p.scene);
    ok(steps(['scene:ev=7', 'wait:500']) === null, 'the scene');        // (the program's widest aperture)
    const events = [];
    p.lab.observe(A(0x50025095), (l, r) => { if ((r.d0 >>> 0) === 0x040800F0) events.push(r.d1 >>> 0); }, 'test: take-free');
    for (const press of presses) {
      const raw = press === 'raw', hot = press === 'hot', early = press === 'stack-early', short = early || press === 'short', mutant = raw || hot || press === 'short' ? null : press;
      const t = `${n} shots${raw ? ' at RAW + JPEG' : hot ? ' with hot pixels' : press === 'short' ? ', S2 let go in the first' : mutant ? ` (mutant ${mutant})` : ''}`;
      p.opts.mutant = mutant;
      if (raw || hot) { p.set_group(settingNames(MODEL).id('MODE_QUALITY'), [1, raw ? 1 : 0]); ok(steps(['wait:500', ...(hot ? ['scene:hot_pixels=on'] : [])]) === null, `${t}: the quality, the scene`); }
      const log0 = lens.log.length, had = ca.images.length, merges = ca.takepic_merges, packets = p.storage.rec.request_packets, freed = events.length, kept = p.storage.files.length;
      const stop = short ? shortPress(p) : steps([...SHOOT, 'wait:1000', ...UP, 'wait:1500']);
      ok(stop === null, `${t}: the session goes on: ${(stop ?? '').slice(0, 400)}`);
      if (stop !== null) break;
      // (S1 moves the lens on the first press alone: it stands there still on the next)
      const seen = moves(log0), back = seen.at(-1), drives = seen.filter((v) => v.frame === 'a0 b9').map((v) => v.to - back?.to), step = (drives[0] - drives.at(-1)) / (n - 1);
      const plan = { 8: [2, 1, -1, -2, -3, -4, -5], 5: [1, -1, -2, -3], 3: [1, -1] }[n];
      ok(step > 0 && drives.join() === plan.map((k) => k * step).join() && back.frame === 'b1 a2' && (seen[0].frame !== null || seen[0].to === back.to), `${t}: the lens's targets from ${back?.to}: ${drives}, not ${plan} steps, and back`);
      const images = ca.images.slice(had), names = images.map((i) => i.file?.path);
      if (early) { ok(images.length === n && ca.takepic_merges === merges, `${t}: ${images.length} files, not the ${n} frames' alone; merges ${ca.takepic_merges - merges}`); continue; }
      ok(images.length === n + 1 && new Set(names).size === n + 1 && ca.takepic_merges === merges + 1 && p.storage.rec.request_packets === packets + 1, `${t}: ${images.length} files, not the ${n} frames' and the merged one: ${names}; merges ${ca.takepic_merges - merges}, REC_MAIN's packets ${p.storage.rec.request_packets - packets}`);
      const vol = openVolume((lba, k) => p.storage.card.read(lba, k)), files = [], written = p.storage.files.slice(kept).map((f) => f.path.slice(-3)).join();
      ok(written === [...Array(n).fill(raw ? 'JPG,ORF' : 'JPG'), 'JPG'].join(), `${t}: the files written: ${written}`);
      if (raw) {
        const strips = p.storage.files.slice(kept).filter((f) => /ORF$/.test(f.path)).map((f) => { const b = vol.data(vol.find(f.path.split('\\').slice(1).join('/'))), i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)); return Buffer.from(b.subarray(i0[0x111].v, i0[0x111].v + i0[0x117].v)); });
        // (the scene at each frame's focus, S-ORFSCENE: as much light in each, no two alike)
        const light = strips.map((b) => { const px = decodeStrip(b, 5220, 3912); let sum = 0, k = 0; for (let i = 2000 * 5220 + 1; i < 2400 * 5220; i += 10) { sum += px[i] - 256; k++; } return sum / k; });
        ok(strips.length === n && strips.every((b, i) => b.length > 1e6 && !strips.some((c, k) => k < i && b.equals(c))) && light.every((v) => v > 100 && Math.abs(v / light[0] - 1) < 0.02), `${t}: the .ORF files' image data: ${strips.map((b) => b.length)} bytes, the mean light of their middle rows ${light.map((v) => v.toFixed(1))}`);
      }
      // the merge's runs of the DSP: every other frame warped, and for each frame taken, the reference first, its five levels
      // split and weighed, six blends (the masks' levels and the last), then the levels joined
      const S = p.storage.rec.stacks.at(-1), J = [3, 4, 5, 6, 7].map((j) => S.jobs.filter((v) => v === j).length), a = J[2] / 5;
      ok(!S.lost && S.shots.length === n && J[0] === n - 1 && Number.isInteger(a) && a >= 1 && a <= n - 1 && S.searches.length === 2 * (n - 1), `${t}: the merge's jobs 3 to 7 ran ${J} times, ${S.searches.length} searches (${S.lost ? 'no picture' : `${a} frames taken`})`);
      if (wb === 'off') ok(!p.storage.rec.wb_on && p.storage.rec.wb_runs === n, `${t}: the white-balance step ran for the stack's shots alone: ${p.storage.rec.wb_runs}`);
      if (raw || hot || short) continue;                                       // (the pixels: as before)
      for (const f of names) files.push(await stackFile(vol.data(vol.find(f.split('\\').slice(1).join('/')))));
      const frames = files.slice(0, n), m = files.at(-1), say = (f) => Object.entries(f.sd).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ');
      const best = Object.fromEntries(Object.keys(ZONES).map((k) => [k, Math.max(...frames.map((f) => f.sd[k]))]));
      // (the merged picture's checks are 1 / KEPT larger, so its luma steps that much less over two pixels)
      const sharp = (f, larger = 1) => Object.keys(ZONES).every((k) => larger * f.sd[k] > 0.65 * best[k]);
      ok(!frames.some((f) => sharp(f)), `${t}: a frame alone is sharp near and far: ${frames.map(say).join('; ')}`);
      ok(sharp(m, 1 / KEPT) === (mutant === null), `${t}: the merged file (${say(m)}) of frames whose best are ${say({ sd: best })}`);
      ok(m.size.join() === frames[0].size.join() && frames.every((f) => Math.abs(f.strip - 0.2) < 0.01) && Math.abs(m.strip - 0.2 / KEPT) < 0.01, `${t}: the strip of a fifth of the frame: ${files.map((f) => f.strip.toFixed(3))}, the last not ${(0.2 / KEPT).toFixed(3)} (sizes ${files.map((f) => f.size.join('x'))})`);
      ok(m.stacked?.join() === `9,${n}` && frames.every((f) => f.stacked?.join() === '0,0'), `${t}: StackedImage 9, ${n} in the merged file alone: ${files.map((f) => f.stacked)}`);
      // a take-free event a frame's file (S-TAKEFREE), then REC_IMAGE's own for the merge's first shot
      const e = events.slice(freed);
      ok(e.length === n + 1 && new Set(e.slice(0, n)).size === n && e[n] === e[0] && ca.takepic_shots.size === 0, `${t}: the take-free events ${e}, left ${[...ca.takepic_shots]}`);
      ok(recStandIns(p.storage.rec).includes('S-FOCUSDEV') && !recStandIns(p.storage.rec).includes('A-HDRMERGE-1'), `${t}: S-FOCUSDEV in use: ${recStandIns(p.storage.rec)}`);
    }
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return x.done();
}

if (process.argv[1] === (await import('node:url')).fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { unit: ['the lens\'s focus group', focusLensUnit], optics: ['the lens\'s optics', lensOpticsUnit], bkt: ['Focus BKT', focusBktSession], stack: ['Focus Stacking', focusStackSession] };
  partNamed(process.argv[2], Object.keys(parts));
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
