// The dials of the bodies with S-LENS (docs/hle-gaps/4.7.md 4.7.57), one in-process session of the body of OM_EMU_MODEL
// per case:
//   body     the stand-in lens locked on the mount: the lens lock switch LLPSW released, the application's touch
//            inhibit mask's bit 20 clear, S-TOUCHMAP not in use. Each dial of the body: the counter
//            writer raises by one the u16 the lab reads (src/lab/nav.mjs dialSlots) and changes nothing outside the
//            dial's slot, and the GUI reads it. At each mode a detent and back: its code posted by UI_IN once and its
//            word read each time (no dial_unread), the camera's plan moved (MOVES) and back, at P by the setting named
//            (P_SETS); at iAUTO, where the body has it, no dial moves the plan. Then a touch, after which OK, MENU and
//            a dial still work, S1 and S2 (a picture), PLAY and back. The lens driver's power-on (E143's 0x502c091e,
//            where the map places it) is not entered
//   native   the same turns, touch, keys and picture on the bodies whose own lens driver runs by default (E144, E148;
//            src/lab/lens.mjs): S-LENSMCU in use and no S-LENS. The other cases ask for S-LENS there (env.lens)
//   unlocked the control on a body whose switch the lock releases, the mutant slens-unlocked (the switch left
//            pressed): a dial's code is posted and its word read, and no dial moves the plan
//   stride   the control on the bodies of 28-byte slots, the mutant dial-stride16 (E143's slots): the lab's word is not
//            the one the counter writer raises
//   node emu/test/test_dials.mjs MODEL [CASE...]
import zlib from 'node:zlib';

const J = JSON.stringify, hx = (x) => `0x${(x >>> 0).toString(16).padStart(8, '0')}`;
const SHOOTING = 0x0108, LLPSW = 0x121C, MASK_LENS = 1 << 20;
const WRITER = 0x5014BAE6, RAW_GET = 0x503EE3BF, TOUCH_MASK = 0x603660B4, LENS_POWER = 0x502C091E;
const CODES = { main: 0x02031902, sub: 0x02031903 };
const ALL = ['P', 'S', 'A', 'M', 'iAUTO'];
// (X: these two dials have no iAUTO; every body's has the other four)
const NO_IAUTO = ['E139', 'E134'];
// the Fn lever's position (E125, E118: at the start's the dials change the settings 6 and 9 at P)
const BODIES = { E144: {}, E148: {}, E139: {}, E134: {}, E137: {}, E142: {}, E133: {}, E122: {}, E125: { lever: 1 },
  E140: {}, E130: {}, E120: {}, E118: { lever: 1 } };
// what each dial's "+" detent writes at P: [setting, value]: MODE_EXPREV (2) and MODE_PROGRAM_SHIFT (86). E133 has the
// main dial alone; E122's compensation is its own dial's, and both its dials shift the program
const P_SETS = { sub: [2, -85], main: [86, 85] };
const P_SETS_OF = { E133: { main: [2, -85] }, E122: { sub: [86, -85], main: [86, 85] } };
// which of the plan's Tv and Av a detent moves in each mode (X): the compensation the one the mode leaves free, both at
// P; E122's sub dial at S and A moves both
const MOVES = { P: { sub: [1, 1], main: [1, 1] }, S: { sub: [0, 1], main: [1, 1] }, A: { sub: [1, 0], main: [1, 1] },
  M: { sub: [0, 1], main: [1, 0] } };
const MOVES_OF = { E122: { ...MOVES, S: { sub: [1, 1], main: [1, 1] }, A: { sub: [1, 1], main: [1, 1] } } };
const STRIDE28 = ['E125', 'E118', 'E122', 'E120'], RELEASED = ['E118', 'E122', 'E120'], NATIVE = ['E144', 'E148'];
export const DIAL_BODIES = Object.keys(BODIES);
export const dialCases = (m) => ['body', ...(NATIVE.includes(m) ? ['native'] : []), ...(RELEASED.includes(m) ? [] : ['unlocked']), ...(STRIDE28.includes(m) ? ['stride'] : [])];

async function session(mutant, lens = 'stand-in') {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A, MODEL, isUnmapped } = await import('../src/fw/model.mjs');
  const { MODE_DIAL, BY_ID } = await import('../src/lab/play.mjs');
  const { dialSlots } = await import('../src/lab/nav.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), wallClock: () => performance.now() / 1000, lens };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, idle = (ms) => { s.camapp.pump(); s.idle_slice(lab.lab_time() + ms * 1e6); }, power = { entered: 0 };
  if (!isUnmapped(A(LENS_POWER))) lab.observe(A(LENS_POWER), () => { power.entered++; }, 'T-LENSPOWER');
  const slots = dialSlots(lab.image), size = slots.stride * slots.rows.length;
  // (a turn of the mode dial shows the screen 0x0109 on E142 and E133, which takes the first detent and leaves its count:
  // wait it out)
  const shooting = () => { for (let i = 0; i < 10 && lab.state() !== SHOOTING; i++) idle(1000); return lab.state() === SHOOTING; };
  // S1 leaves the clock's warning of the start, during which E142 loses a detent at some lab times (X: at 4.75 to 5 and 9
  // to 10 s after the start, and at 5.9 to 6.1 s with the DISPLAY task as a kernel task; none after S1)
  idle(6000);
  for (const d of ['down', 'up']) { s.key('s1', d); idle(500); }
  if (BODIES[MODEL].lever !== undefined) { s.switch_input('lever', BODIES[MODEL].lever); idle(1500); }
  const words = () => { const b = lab.sim.read(slots.base, size); return Array.from({ length: size / 2 }, (_, i) => b[2 * i] | b[2 * i + 1] << 8); };
  return { pl, s, lab, idle, slots, power, shooting, MODEL,
    dials: Object.keys(CODES).filter((w) => BY_ID.get(`${w}_dial`).status === 'wired'),
    llpsw: () => s.bit_of([...BY_ID.values()].find((c) => c.uiin?.[3] === LLPSW).id), mask: () => lab.sim.u32(A(TOUCH_MASK)),
    plan: () => { const { tv, av, sv } = s.camapp.expose(); return [tv, av, sv]; },
    raw: (id) => lab.call(A(RAW_GET), { d0: id }, null, null, 200000).d0 | 0,
    has: (m) => MODE_DIAL.names.some((n) => n.label === m),
    mode: (m) => { s.switch_input('mode_dial', MODE_DIAL.names.findIndex((n) => n.label === m)); idle(1500); return shooting(); },
    dial: (w, n) => { const r = s.dial_input(w, n); idle(500); return { codes: r.uiin.map((x) => x.code), unread: r.dial_unread, word: Number(r.dial.word) }; },
    key: (k) => { s.key(k, 'down'); idle(100); s.key(k, 'up'); idle(1200); return lab.state(); },
    // the counter writer called for a "+" or "-" detent: the u16s of all the slots it changed, [address, before, after]
    write: (w, n) => {
      const a = words();
      lab.call(A(WRITER), { d0: CODES[w], d1: n >>> 0 }, null, null, 200000);
      const b = words();
      idle(500);
      return b.flatMap((x, i) => (x === a[i] ? [] : [[slots.base + 2 * i, a[i], x]]));
    } };
}
const same = (a, b) => J(a) === J(b);

const CASES = {
  async body(ok, native = false) {
    const { pl, s, lab, idle, slots, power, dials, llpsw, mask, plan, raw, mode, has, dial, key, write, MODEL } = await session(undefined, native ? 'native' : 'stand-in');
    const used = () => pl.stand_ins_in_use();
    if (native) ok(s.lens !== null && !s.slens_locked && s.app_touch && used().includes('S-LENSMCU') && !used().includes('S-LENS') && !used().includes('S-TOUCHMAP'), `the native lens, no touch stand-in: ${used().filter((x) => /LENS|TOUCHMAP/.test(x))}`);
    else ok(s.lens === null && s.slens_locked && s.app_touch && used().includes('S-LENS') && !used().includes('S-TOUCHMAP'), `S-LENS locked on the mount, no touch stand-in: ${used().filter((x) => /LENS|TOUCHMAP/.test(x))}`);
    ok(llpsw() === 1 && !(mask() & MASK_LENS), `LLPSW released (its bit 1: ${llpsw()}), the touch inhibit mask ${hx(mask())} without bit 20`);
    ok(dials.length === (MODEL === 'E133' ? 1 : 2), `the dials wired: ${dials}`);
    const raised = {};                             // the word the writer raises, by dial and sign
    for (const w of dials) {
      const k = slots.slot(CODES[w]), at = slots.words(k), lo = slots.base + slots.stride * k;
      for (const n of [1, -1]) {
        const got = write(w, n), want = at + (n > 0 ? 0 : 2), up = got.filter((x) => x[2] === x[1] + 1 && x[0] === want);
        raised[`${w}${n}`] = up[0]?.[0];
        ok(up.length === 1 && got.length <= 2 && got.every(([a]) => a >= lo && a < lo + slots.stride), `${w}${n > 0 ? '+' : ''}${n}: the writer adds 1 at ${hx(want)} and at most moves the slot's position besides: ${J(got.map(([a, x, y]) => [hx(a), x, y]))}`);
      }
      ok(lab.sim.u32(at) === 0, `${w}: the counter words ${hx(at)} read by the GUI: ${hx(lab.sim.u32(at))}`);
    }
    for (const name of ALL) {
      ok(has(name) === !(name === 'iAUTO' && NO_IAUTO.includes(MODEL)), `${name}: ${has(name) ? '' : 'not '}on the mode dial`);
      if (!has(name)) continue;
      const on = mode(name), p0 = plan();
      ok(on, `${name}: the shooting screen: 0x${lab.state().toString(16)}`);
      for (const w of dials) {
        const [id, value] = name === 'P' ? (P_SETS_OF[MODEL] ?? P_SETS)[w] : [], v0 = id && raw(id);
        const a = dial(w, 1), p1 = plan(), v1 = id && raw(id), b = dial(w, -1), p2 = plan();
        ok([a, b].every((r) => same(r.codes, [hx(CODES[w])]) && r.unread === null), `${name}, ${w}+1 -1: ${hx(CODES[w])} posted and its word read each time: ${J([a, b])}`);
        ok(a.word === raised[`${w}1`] && b.word === raised[`${w}-1`], `${name}, ${w}+1 -1: the lab reads the words the writer raises (${hx(raised[`${w}1`])}, ${hx(raised[`${w}-1`])}): ${hx(a.word)}, ${hx(b.word)}`);
        const moves = (MOVES_OF[MODEL] ?? MOVES)[name]?.[w];                                       // none: iAUTO
        ok(moves ? moves.every((x, i) => (p1[i] !== p0[i]) === !!x) && same(p2, p0) : same(p1, p0) && same(p2, p0), `${name}, ${w}+1 -1: the plan moves ${J(moves ?? 'not')} and comes back: ${J([p0, p1, p2])}`);
        if (id) ok(v1 === v0 + value && raw(id) === v0, `${name}, ${w}+1 -1: setting ${id} by ${value} and back: ${v0}, ${v1}, ${raw(id)}`);
      }
    }
    // (each dial below, at P: after a turn of the mode dial E120's main one shifts no program while the pop-up strobe is
    // raised; closed, as a session starts, it does, X; docs/model-survey.md finding 180)
    mode(ALL[0]);
    s.touch('down', 450, 250); idle(100); s.touch('up', 450, 250); idle(900);
    ok(key('ok') !== SHOOTING, `OK after a touch opens the control panel: 0x${lab.state().toString(16)}`);
    ok(key('menu') !== SHOOTING, `MENU: 0x${lab.state().toString(16)}`);
    for (let i = 0; i < 2 && lab.state() !== SHOOTING; i++) key('menu');
    ok(lab.state() === SHOOTING, `MENU again, back to shooting: 0x${lab.state().toString(16)}`);
    for (const w of dials) {
      const p0 = plan(), r = dial(w, 1), p1 = plan();
      ok(r.unread === null && !same(p1, p0), `${w}+1 still moves the plan after the touch: ${J([p0, p1])}`);
      dial(w, -1);
    }
    if (MODEL === 'E120') {                          // the control: with the strobe raised the main dial shifts none
      s.switch_input('strobe', 1); idle(1500); mode('A'); mode('P');
      const p0 = plan(), r = dial('main', 1), p1 = plan();
      ok(r.unread === null && same(p1, p0), `main+1 with the strobe raised, after a turn: ${J([p0, p1])}`);
      dial('main', -1); s.switch_input('strobe', 0); idle(1500); mode('A'); mode('P');
    }
    const shots = () => s.camapp.images.length, t0 = shots();
    for (const [k, d] of [['s1', 'down'], ['s2', 'down'], ['s2', 'up'], ['s1', 'up']]) { s.key(k, d); idle(800); }
    idle(1500);
    ok(lab.state() === SHOOTING && shots() === t0 + 1, `S1 and S2: one picture, back to shooting: ${shots() - t0}, 0x${lab.state().toString(16)}`);
    const shown = lab.state_name(key('play'));
    ok(/ SS_PLAY_SINGLE\//.test(shown) && key('play') === SHOOTING, `PLAY and back: ${shown}, 0x${lab.state().toString(16)}`);
    if (!native) ok(power.entered === 0, `the driver's lens power-on not entered: ${power.entered}`);
  },
  async native(ok) { await CASES.body(ok, true); },
  async unlocked(ok) {
    const { s, mask, dials, plan, dial, llpsw } = await session('slens-unlocked');
    const p0 = plan();
    ok(!s.slens_locked && !s.app_touch && llpsw() === 0 && !!(mask() & MASK_LENS), `the switch pressed (${llpsw()}), the touch inhibit mask's bit 20 set: ${hx(mask())}`);
    for (const w of dials) {
      const r = dial(w, 1);
      ok(same(r.codes, [hx(CODES[w])]) && r.unread === null && same(plan(), p0), `${w}+1: posted and read, and the plan stays: ${J([r, p0, plan()])}`);
    }
  },
  async stride(ok) {
    const { dials, dial, write } = await session('dial-stride16');
    for (const w of dials) {
      const got = write(w, 1).map(([a]) => a), r = dial(w, 1);
      ok(got.length > 0 && !got.includes(r.word), `${w}+1: the lab's word ${hx(r.word)} is none the writer moves: ${got.map(hx)}`);
    }
  },
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const [model, ...names] = process.argv.slice(2);
  if (!Object.hasOwn(BODIES, model ?? '') || names.some((n) => !dialCases(model).includes(n))) {
    process.stderr.write(`usage: test_dials.mjs MODEL [CASE...]: ${DIAL_BODIES.join(', ')}; body, native, unlocked, stride\n`);
    process.exit(2);
  }
  process.env.OM_EMU_MODEL = model;                         // before the lab's first import (session)
  let failed = false;
  for (const n of names.length ? names : dialCases(model)) {
    const bad = [];
    let checks = 0;
    await CASES[n]((cond, what) => { checks++; if (!cond) bad.push(what); });
    console.log(`the dials with S-LENS, ${model} ${n}: ${checks - bad.length}/${checks}`);
    for (const b of bad) console.log(`   ${b}`);
    failed ||= bad.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
