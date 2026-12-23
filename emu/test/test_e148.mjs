// The OM-5 II's (E148) dials, ART and SCN positions and viewfinder switch in the lab with S-LENS (docs/hle-gaps/4.7.md
// 4.7.49, 4.4.md 4.4.12, 4.9.md 4.9.5), one in-process session each:
//   dials    the mode dial at P, S, A and M, each dial a detent and back: the camera's plan moves as the dial's setting
//            does (P the compensation and the program shift, S the time, A the aperture, M both) and comes back; iAUTO,
//            whose dials do nothing, unchanged; then a touch, after which the keys and the dials still work (the
//            application forwards the touches itself with the lens locked: with S-TOUCHMAP too, no key came through)
//   unlocked the control, the mutant slens-unlocked (the lens lock switch left pressed, as before): no dial moves the
//            plan
//   pick     ART and SCN: the GUI on its choice screens (0x040f, 0x0419, 0x0411), the plan following the scene's
//            brightness and the lens's zoom there; the dials move the ART choice's picture; OK to the shooting screen
//   nopick   the control, the mutant no-exposepick: on the choice screen the plan stays
//   eye      the eye sensor, EVF and TFT twice: the device, the GUI's state and the plan kept, running after
//   node emu/test/test_e148.mjs [CASE...]   (run alone, it sets the model; e148Case wants OM_EMU_MODEL=E148 before the
//                                           lab's first import)
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';

const J = JSON.stringify, SHOOTING = 0x0108, ART = 0x040F, SCN_TOP = 0x0419, SCN = 0x0411, SCP = 0x0403;
const POS = { ART: 2, SCN: 3, iAUTO: 4, P: 5, A: 6, S: 7, M: 8 };

async function session(mutant) {
  const { loadImage, loadBlock, loadNand, createHash: labHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash: labHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, idle = (ms) => { s.camapp.pump(); s.idle_slice(lab.lab_time() + ms * 1e6); };
  // the plan after an input, as the player makes it (player.mjs: S-EXPOSE after each input)
  const plan = () => { const { tv, av, sv } = s.camapp.expose(); return [tv, av, sv]; };
  idle(1500);
  return { pl, s, lab, idle, plan,
    mode: (m) => { s.switch_input('mode_dial', POS[m]); idle(1500); return plan(); },
    dial: (w, n) => { s.dial_input(w, n); idle(500); return plan(); },
    key: (k) => { s.key(k, 'down'); idle(100); s.key(k, 'up'); idle(1200); return lab.state(); },
    scene: (c) => { s.scene_input(c); return plan(); },
    picture: () => createHash('sha256').update(Uint32Array.from(s.frame()[2])).digest('hex') };
}
const same = (a, b) => J(a) === J(b);

const CASES = {
  async dials(ok) {
    const { s, lab, idle, mode, dial, key, plan } = await session();
    ok(s.lens === null && s.slens_locked && s.app_touch, `S-LENS, locked on the mount, the application forwarding the touches: ${J([s.lens === null, s.slens_locked, s.app_touch])}`);
    // what of [Tv, Av, Sv] each dial's detent moves in each mode: 0 kept, 1 moved, null either
    const want = { P: { sub: [1, 1, 0], main: [1, 1, 0] }, S: { sub: [0, 1, null], main: [1, 1, null] }, A: { sub: [1, 0, null], main: [1, 1, null] }, M: { sub: [0, 1, null], main: [1, 0, null] }, iAUTO: { sub: [0, 0, 0], main: [0, 0, 0] } };
    for (const [m, dials] of Object.entries(want)) {
      const p0 = mode(m);
      ok(lab.state() === SHOOTING, `${m}: the shooting screen: 0x${lab.state().toString(16)}`);
      for (const [w, moved] of Object.entries(dials)) {
        const p1 = dial(w, 1), p2 = dial(w, -1);
        ok(moved.every((x, i) => x === null || (p1[i] !== p0[i]) === !!x), `${m}, ${w}+1: [Tv, Av, Sv] ${J(p0)} to ${J(p1)}, want moved ${J(moved)}`);
        ok(same(p2, p0), `${m}, ${w}-1: back to ${J(p0)}: ${J(p2)}`);
      }
    }
    mode('P');
    s.touch('down', 450, 250); idle(100); s.touch('up', 450, 250); idle(900);
    ok(key('ok') === SCP, `OK after a touch opens the control panel (0x0403): 0x${lab.state().toString(16)}`);
    key('menu'); key('menu');
    ok(lab.state() === SHOOTING, `MENU twice, back to shooting: 0x${lab.state().toString(16)}`);
    const p0 = plan();
    ok(!same(dial('sub', 1), p0), 'a dial still moves the plan after the touch');
  },
  async unlocked(ok) {
    const { s, mode, dial } = await session('slens-unlocked');
    const p0 = mode('P');
    ok(!s.app_touch && same(dial('sub', 1), p0) && same(dial('main', 1), p0), 'the lens lock switch left pressed: no dial moves the plan at P');
  },
  async pick(ok) {
    const { lab, mode, dial, key, scene, picture } = await session();
    const follows = (what) => {
      const a = scene({ ev: 12, focal_mm: 12 }), b = scene({ ev: 9 }), c = scene({ ev: 12 });
      ok(!same(a, b) && same(a, c), `${what}: the plan follows the brightness and back: EV 12 ${J(a)}, EV 9 ${J(b)}, EV 12 ${J(c)}`);
    };
    mode('ART');
    ok(lab.state() === ART, `ART: the filter's choice: 0x${lab.state().toString(16)}`);
    follows('ART, choosing');
    const p0 = picture(); dial('main', 1);
    const p1 = picture(); dial('main', -1);
    ok(p1 !== p0 && picture() === p0, 'the main dial moves the choice of the filter and back');
    ok(key('ok') === SHOOTING, `OK: the shooting screen: 0x${lab.state().toString(16)}`);
    follows('ART, shooting');
    mode('SCN');
    ok(lab.state() === SCN_TOP, `SCN: the scene groups: 0x${lab.state().toString(16)}`);
    follows('SCN, the groups');
    ok(key('ok') === SCN, `OK: the scenes of a group: 0x${lab.state().toString(16)}`);
    follows('SCN, the scenes');
    ok(key('ok') === SHOOTING, `OK: the shooting screen: 0x${lab.state().toString(16)}`);
    follows('SCN, shooting');
  },
  async nopick(ok) {
    const { mode, scene } = await session('no-exposepick');
    mode('ART');
    ok(same(scene({ ev: 12 }), scene({ ev: 9 })), 'without the choice screens: the plan stays on the ART choice');
  },
  async eye(ok) {
    const { s, lab, idle, mode, plan } = await session();
    const p0 = mode('P');
    for (const v of [1, 0, 1, 0]) {
      const want = v ? 'evf' : 'tft';
      let err = null;
      try { s.display_input('eye', v); idle(800); } catch (e) { err = e.message; }
      ok(err === null && s.device === want && lab.state() === SHOOTING && same(plan(), p0), `eye ${v}: ${want}, shooting, the plan kept: ${J([err, s.device, lab.state(), plan()])}`);
      if (err) return;
    }
  },
};

export const E148_CASES = Object.keys(CASES);
export async function e148Case(name) {
  const bad = [];
  let checks = 0;
  await CASES[name]((cond, what) => { checks++; if (!cond) bad.push(what); });
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.env.OM_EMU_MODEL = 'E148';                        // before the lab's first import (session)
  const names = process.argv.slice(2);
  for (const n of names) if (!Object.hasOwn(CASES, n)) { process.stderr.write(`test_e148.mjs: ${n}: not a case (${E148_CASES.join(', ')})\n`); process.exit(2); }
  let failed = false;
  for (const n of names.length ? names : E148_CASES) {
    const { checks, bad } = await e148Case(n);
    console.log(`E148 ${n}: ${checks - bad.length}/${checks}`);
    for (const b of bad) console.log(`   ${b}`);
    failed ||= bad.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
