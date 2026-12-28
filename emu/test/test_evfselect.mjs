// The mode dial's ART and SCN selections in the EVF of the E144 family (docs/hle-gaps/4.2.md 4.2.17): the GUI has
// C3D's GPU draw into an IMG plane in format 3, which the EVF's scaler takes from 640 x 480 to 1024 x 768. The lab does
// not make the drawing (S-C3DREQ, src/lab/c3d.mjs), so the plane is transparent throughout and the screen composes
// without it (src/dev/vsccompose2.mjs; its units are test_vsc2img.mjs's)
//   evfSelectUnits    c3dTableEnd on synthetic images: a table of five commands a kind to 28 and to 48; controls: a
//                     fifth entry with a target of its own, another entry with the fifth's, a bound off the form, two
//                     tables (refused), none
//   evfSelectSession  (the process's model: E125, E130, E140, E144 and the family's others whose dial has ART or SCN)
//                     after a still, the mode dial round in the viewfinder: at each ART and SCN selection no frame is refused, a new
//                     frame is published, one IMG plane is in format 3 at the scaler's 0x11 and shows nothing, and the
//                     session names the missing drawing. The still pipe left bytes in the plane's memory (X, but on
//                     E130), which the START clears. Control: a pixel of alpha 1 in the plane's buffer is drawn
//                     (A-IMGARGB-2, listed then and not before; docs/hle-gaps/4.2.md 4.2.28), and without that
//                     assumption refused, RSZ_UNMODELLED at the plane's scaler, the player keeping the frame before
//   evfColourSession  (E122) its picture function lever in the viewfinder: for the colour screen the display's code sets
//                     an IMG plane up in the same format, scaled the same way, by the scaler words of planes 2 and 3
//                     that the E118 family's register list lacked (src/fw/board.mjs IMG_SCALERS_3; docs/model-survey.md
//                     finding 212). Control: without the word 0x11c in the list the lever stops the session there
//   evfCreatorSession (E118, E125) Color Creator in the viewfinder, whose wheel is the lab's own (S-C3D, src/lab/c3d.mjs):
//                     the GUI asks for {hue, vivid} {0, 4}, the main dial's step for {0, 5} and the sub dial's for
//                     {29, 5}; each is a new frame, IMG2 is shown scaled (A-IMGARGB-2, listed then and not before)
//                     and changes with each dial. Control: without that assumption no frame is made, RSZ_UNMODELLED
//   evfTimerSession   (E120, E122) the eye at the viewfinder within 100 ms of a step of the monitor's: the display module
//                     cancels its step timer as another kind than it armed, the firmware logs 0x19001806 and the EVF
//                     opens (stepTimer, docs/model-survey.md finding 212). Control: with the log not expected the same
//                     change ends the session, so the log was made
//   evfTimerUnits     stepTimer on the bodies' images: E120's and E122's, none on the others; control: the cancel
//                     as kind 2 is none
//   node emu/test/test_evfselect.mjs [--units] [--session] [--colour] [--creator] [--timer]       (OM_EMU_MODEL=E130, ... for the
//   session, E122 for --colour, E118 or E125 for --creator, E120 or E122 for --timer)
import { SettingNameError } from '../src/fw/setnames.mjs';
import { c3dTableEnd } from '../src/lab/c3d.mjs';
import { notRun } from './testrun.mjs';

const h = (x) => '0x' + (x >>> 0).toString(16);
const tester = (tag = '') => {
  const t = { checks: 0, bad: [], check: (cond, what) => { t.checks++; if (!cond) t.bad.push(tag + what); } };
  return t;
};

export function evfSelectUnits() {
  const t = tester(), { check } = t;
  const BASE = 0x60020020, NONE = 0x60020500;
  // the dispatcher at `at` with its bound n, its table at `table`; edit changes the entries
  const put = (b, at, table, n, edit = () => {}) => {
    b.set([0xA0, n, 0xC7, 0x05, 0xCC, 0x00, 0x04, 0x54, 0xFC, 0xDC], at);
    const dv = new DataView(b.buffer), T = Array.from({ length: n + 1 }, (_, k) => (k % 5 === 4 ? NONE : BASE + 0x100 + 8 * k));
    dv.setUint32(at + 10, BASE + table, true);
    b.set([0xF3, 0x80, 0xF0, 0xF4], at + 14);
    edit(T);
    T.forEach((x, k) => { if (table + 4 * k + 4 <= b.length) dv.setUint32(table + 4 * k, x, true); });
    return b;
  };
  const image = () => new Uint8Array(0x1000), end = (b) => { try { return c3dTableEnd(b, BASE); } catch (e) { return e.message; } };
  for (const n of [28, 48]) check(end(put(image(), 0x40, 0x200, n)) === n, `a table to ${n}: ${end(put(image(), 0x40, 0x200, n))}`);
  check(end(image()) === null, 'no table');
  check(end(put(image(), 0x40, 0x200, 28, (T) => { T[9] = BASE; })) === null, 'a fifth entry of its own');
  check(end(put(image(), 0x40, 0x200, 28, (T) => { T[7] = NONE; })) === null, "another entry with the fifth's target");
  check(end(put(image(), 0x40, 0x200, 27)) === null, 'a bound off the form');
  check(end(put(image(), 0x40, 0xFF0, 28)) === null, 'a table past the image');
  check(/2 jump tables/.test(end(put(put(image(), 0x40, 0x200, 28), 0x80, 0x400, 48))), 'two tables are refused');
  return { checks: t.checks, bad: t.bad };
}

const SELECT = /\/ID_ST_(ART_SELECT|SCN_TOP)_MODE_/, NAMES = { ART_SELECT: 'ART_FILTER', SCN_TOP: 'SCN_TOP' };
// the selections each body's dial has (X, docs/hle-gaps/4.2.md 4.2.17)
const BOTH = ['ART_SELECT', 'SCN_TOP'], WANT = { E125: ['ART_SELECT'], E130: BOTH, E137: BOTH, E140: BOTH, E144: BOTH, E148: BOTH };
const RSZ = [0x104, 0x118, 0x130], POSITIONS = 13;

export async function evfSelectSession() {
  process.env.OM_EMU_CARD = 'off';
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const t = tester(`${MODEL}: `), { check } = t;
  const s = await openSession({ nvram: 'off', osdErrors: 'report', goOn: true });
  const seen = new Set();
  try {
    const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
    ['wait:1500', 's1', 's2', 'wait:2500', 's1', 'switch:eye=1', 'wait:300'].forEach(step);
    const pl = s.player, held = [];
    check(pl.session.camapp.images.length === 1, `a still: ${pl.session.camapp.images.length} files`);
    const c3d = pl.session.camapp.c3d, started = c3d.started.bind(c3d);
    c3d.started = (cmd, a0) => { const name = started(cmd, a0); if (name !== null) held.push(c3d.held); return name; };
    const lab = pl.session.lab, v = lab.sim.m.devices.vsc, c = v.ch[0].m;
    for (let k = 0; k < POSITIONS; k++) {
      const seq = pl.frame_seq, r = step('switch:mode_dial+1'), what = SELECT.exec(r.gui ?? '')?.[1];
      if (!what || seen.has(what)) continue;
      seen.add(what);
      check(!r.frame_error && pl.frame_seq > seq, `${what}: ${r.frame_error ?? 'no refusal'}, ${pl.frame_seq - seq} new frames`);
      const p = [0, 1, 2].filter((q) => c[0x30 / 4] & (0x20 >> q) && (c[(0x194 + 4 * q) / 4] >>> 20 & 15) === 3);
      check(p.length === 1 && c[RSZ[p[0]] / 4] === 0x11, `${what}: the planes in format 3 ${p}, scaler ${h(c[RSZ[p[0]] / 4])}`);
      const undrawn = pl.session.camapp.c3d.undrawn;
      check(undrawn.includes(NAMES[what]) && pl.stand_ins_in_use().includes('S-C3DREQ'), `${what}: the drawings asked for: ${undrawn}`);
      const compose = () => lab.compose('evf', false, true), base = c[(0x38 + 4 * p[0]) / 4] >>> 0;
      const clear = compose();
      check(!clear.errors.length && !(clear.header.drawn >>> p[0] & 1) && !(clear.header.skipped >>> p[0] & 1), `${what}: ${JSON.stringify(clear.errors)}`);
      const was = lab.sim.read(base, 1), before = pl.stand_ins_in_use().includes('A-IMGARGB-2');
      lab.sim.write(base, Uint8Array.of(1));
      const drawn = compose(), first = seen.size === 1, listed = pl.stand_ins_in_use().includes('A-IMGARGB-2');
      check(!drawn.errors.length && (drawn.header.drawn >>> p[0] & 1) === 1 && listed && (before === false || !first), `${what}, one pixel of alpha 1 with A-IMGARGB-2: ${JSON.stringify(drawn.errors).slice(0, 200)}, drawn ${h(drawn.header.drawn)}, listed ${listed}, before ${before}`);
      lab.assume('A-IMGARGB-2', false, [0, 1, 2]);
      const dot = compose(), published = pl.frame_seq;
      pl.publish_frame();
      check(dot.errors.length === 1 && dot.errors[0].name === 'RSZ_UNMODELLED' && dot.errors[0].offset === RSZ[p[0]] && pl.frame_seq === published,
        `${what}, one pixel of alpha 1: ${JSON.stringify(dot.errors).slice(0, 300)}, ${pl.frame_seq - published} new frames`);
      lab.assume('A-IMGARGB-2', true, [0, 1, 2]);
      lab.sim.write(base, was);
      pl.publish_frame();
      pl.take_frames_refused();                                  // (the control's, not the next step's)
    }
    check(held.length > 0 && held[0] !== null && (MODEL === 'E130' || held[0] > 0) && held.slice(1).every((n) => n === 0), `the bytes the STARTs cleared: ${held}`);
    const got = [...seen].sort().join(', '), want = WANT[MODEL]?.join(', ');
    check(want ? got === want : got !== '', `the dial reached ${got || 'no selection'}, want ${want ?? 'ART or SCN'}`);
  } catch (e) { t.bad.push(`${MODEL}: ${String(e.stack).slice(0, 600)}`); }
  finally { try { s.close(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad, seen: [...seen] };
}

export async function evfColourSession() {
  process.env.OM_EMU_CARD = 'off';
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { FAMILIES } = await import('../src/fw/board.mjs');
  const t = tester(`${MODEL}: `), { check } = t;
  const steps = ['wait:1500', 's2', 'wait:1500', 's1', 'wait:300', 'switch:eye=1', 'wait:300'], words = FAMILIES.E118.vsc.registers;
  for (const whole of [true, false]) {
    if (!whole) words.splice(words.indexOf(0x11C), 1);
    const s = await openSession({ nvram: 'off', osdErrors: 'report', goOn: true });
    try {
      for (const k of steps) { const r = s.step(k); if (!r.ok) throw new Error(`${k}: ${r.error}`); }
      const pl = s.player, lab = pl.session.lab, c = lab.sim.m.devices.vsc.ch[0].m, seq = pl.frame_seq, r = s.step('picfn_right');
      if (!whole) { check(!r.ok && /0x5030846c/.test(r.error ?? ''), `control: without the word 0x11c: ${r.error ?? 'the step passes'}`); continue; }
      check(r.ok && r.gui === 'SS_REC/ID_ST_SETVAL' && !r.frame_error && pl.frame_seq > seq, `the lever: ${r.gui}, ${r.error ?? r.frame_error ?? 'no refusal'}, ${pl.frame_seq - seq} new frames`);
      // (the steps X: about 640 x 480 onto 1024 x 768)
      const p = [0, 1, 2].filter((q) => (c[(0x194 + 4 * q) / 4] >>> 20 & 15) === 3), at = RSZ[p[0]] / 4;
      check(p.length === 1 && c[at] === 0x11 && c[at + 1] === 0x9F9 && c[at + 3] === 0x9F4, `the planes in format 3 ${p}, scaler ${[0, 1, 2, 3].map((k) => h(c[at + k]))}`);
      const after = ['main_dial:+1', 'left', 's1', 'switch:eye=0'].map((k) => s.step(k));
      check(after.every((x) => x.ok && !x.frame_error), `after it: ${after.map((x) => x.error ?? x.frame_error ?? 'ok')}`);
    } catch (e) { t.bad.push(`${MODEL}: ${String(e.stack).slice(0, 600)}`); }
    finally { try { s.close(); } catch { /* the session stopped */ } }
  }
  return { checks: t.checks, bad: t.bad };
}

export async function evfCreatorSession() {
  process.env.OM_EMU_CARD = 'off';
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const t = tester(`${MODEL}: `), { check } = t;
  const s = await openSession({ nvram: 'off', osdErrors: 'report', goOn: true });
  try {
    const step = (k) => { const r = s.step(k); if (!r.ok) throw new Error(`${k}: ${r.error}`); return r; };
    // (exp held and the main dial turned choose Color Creator, which exp then opens)
    ['wait:1500', 'switch:eye=1', 'wait:300', 'exp:down', 'wait:300', 'main_dial:+1', 'main_dial:+1', 'wait:300', 'exp:up', 'wait:300'].forEach(step);
    const pl = s.player, lab = pl.session.lab, c3d = pl.session.camapp.c3d;
    const listed = () => pl.stand_ins_in_use().filter((x) => /C3D|IMGARGB/.test(x)).sort().join();
    check(listed() === '' && c3d.draws === 0, `before the screen: ${c3d.draws} wheels, in use ${listed()}`);
    // IMG2 alone, in the composite
    const alone = () => {
      lab.vsc.set_view(0, 2);
      try { const c = lab.compose('evf', false, false); return { p: c.planes.IMG2, errors: c.errors, words: Array.from(c.words) }; }
      finally { lab.vsc.set_view(0, 0x3F); }
    };
    let last = null;
    for (const [k, hue, sat] of [['exp', 0, 4], ['main_dial:+1', 0, 5], ['sub_dial:+1', 29, 5]]) {
      const seq = pl.frame_seq, draws = c3d.draws, r = step(k), a = alone();
      check(r.gui === 'SS_REC/ID_ST_SETVAL' && !r.frame_error && pl.frame_seq > seq, `${k}: ${r.gui}, ${r.frame_error ?? 'no refusal'}, ${pl.frame_seq - seq} new frames`);
      check(c3d.draws === draws + 1 && c3d.last.hue === hue && c3d.last.sat === sat, `${k}: ${c3d.draws - draws} wheels, the last ${JSON.stringify(c3d.last)}`);
      const n = a.words.filter((x, i) => x !== (last ? last[i] : a.words[0])).length;
      check(!a.errors.length && a.p.result === 'drawn' && a.p.w > 256 && a.p.h > 256 && n > 100, `${k}: ${JSON.stringify(a.p)}, ${n} pixels of the plane, ${JSON.stringify(a.errors).slice(0, 200)}`);
      last = a.words;
    }
    check(listed() === 'A-IMGARGB-2,S-C3D', `in use: ${listed()}`);
    lab.assume('A-IMGARGB-2', false, [0, 1, 2]);
    const seq = pl.frame_seq;
    pl.publish_frame();
    check(pl.frame_seq === seq && /RSZ_UNMODELLED/.test(pl.frame_error ?? ''), `control, without A-IMGARGB-2: ${pl.frame_seq - seq} new frames, ${pl.frame_error}`);
  } catch (e) { t.bad.push(`${MODEL}: ${String(e.stack).slice(0, 600)}`); }
  finally { try { s.close(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

export async function evfTimerUnits() {
  const t = tester(), { check } = t, not_run = [];
  const { stepTimer } = await import('../src/fw/facts.mjs'), { MODELS } = await import('../src/fw/models.mjs');
  const { mainBlock } = await import('../host/setnames.mjs');
  for (const m of Object.keys(MODELS)) {
    let img;
    try { img = mainBlock(m); } catch (e) { if (!(e instanceof SettingNameError)) throw e; notRun(`the step timer's rule on ${m}`, e.message); continue; }
    const r = stepTimer(img), old = ['E120', 'E122'].includes(m);
    check(old ? r?.cancels === 2 : r === null, `${m}: ${JSON.stringify(r)}`);
    if (m !== 'E122' || !r) continue;
    const other = img.slice(), le = [0, 8, 16, 24].map((k) => r.word >>> k & 255);
    for (let o = 0; o < 0x1000000; o++) if (other[o] === 0xfc && other[o + 1] === 0xa5 && le.every((x, k) => other[o + 2 + k] === x)) for (let k = o + 6; k < o + 0x26; k++) if (other[k] === 0x80 && other[k + 1] === 1 && other[k + 2] === 0x1d) other[k + 1] = 2;
    check(stepTimer(other).cancels === 0, `control: cancelled as kind 2: ${JSON.stringify(stepTimer(other))}`);
  }
  return { checks: t.checks, bad: t.bad, not_run };
}

export async function evfTimerSession() {
  process.env.OM_EMU_CARD = 'off';
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { EXPECTED_ERRLOG, STEP_TIMER_LOG } = await import('../src/lab/display.mjs');
  const t = tester(`${MODEL}: `), { check } = t;
  for (const expected of [true, false]) {
    const s = await openSession({ nvram: 'off', osdErrors: 'report', goOn: true });
    try {
      for (const k of ['wait:1500', 's2', 'wait:1500', 's1']) { const r = s.step(k); if (!r.ok) throw new Error(`${k}: ${r.error}`); }
      if (!expected) EXPECTED_ERRLOG.delete(STEP_TIMER_LOG);
      const pl = s.player, errors = pl.session.lab.kernel.errors, n = errors.length, r = s.step('switch:eye=1');
      if (!expected) { check(!r.ok && /0x19001806/.test(r.error ?? ''), `control: the log not expected: ${r.error ?? 'the step passes'}`); continue; }
      check(r.ok && errors.slice(n).some(([c]) => c === STEP_TIMER_LOG), `the eye: ${r.error ?? 'passes'}, ${errors.length - n} logs`);
      const seq = pl.frame_seq, after = ['wait:300', 'menu', 'menu', 'switch:eye=0', 's1'].map((k) => s.step(k));
      check(after.every((x) => x.ok) && pl.frame_seq > seq, `after it: ${after.map((x) => x.error ?? 'ok')}`);
    } catch (e) { t.bad.push(`${MODEL}: ${String(e.stack).slice(0, 600)}`); }
    finally { try { s.close(); } catch { /* the session stopped */ } }
  }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--session', '--colour', '--creator', '--timer', '--timer-units']);
  const only = process.argv.slice(2);
  let bad = 0;
  for (const [flag, what, run] of [['--units', "C3D's commands", evfSelectUnits], ['--session', "the EVF's mode selections", evfSelectSession], ['--colour', "the lever's screen in the EVF", evfColourSession],
    ['--creator', 'Color Creator in the EVF', evfCreatorSession], ['--timer', "the display's step timer", evfTimerSession], ['--timer-units', 'the step timer of the images', evfTimerUnits]]) {
    if (only.length ? !only.includes(flag) : ['--colour', '--creator', '--timer', '--timer-units'].includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}${r.seen ? ` (${r.seen.join(', ')})` : ''}`);
    r.not_run?.forEach(([name, why]) => notRun(name, why));
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
