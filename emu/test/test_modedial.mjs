// The mode dial on the bodies outside the E143 family and the built-in strobe's charge task (src/lab/play.mjs
// H-STBCHARGE, src/fw/facts.mjs strobeCharge; docs/model-survey.md finding 172), a play session each on the body of
// OM_EMU_MODEL (BODIES; bin/test.mjs runs each in a process of its own):
//   modeDialSession   from the start position every other position of the dial and the start position again: each turn
//                     redraws the screen, PLAY then enters playback and leaves it, MENU opens a screen and
//                     comes back to the live view (E120's position 3 by way of its own list, so with a third press; a
//                     TG's first press may close a note on the live view); the application's strobe set asks the
//                     charge task for 257 (charge on) at one position at least (SWITCH_BODIES with their strobe raised
//                     first, which a session starts closed). After the start no property read logs
//                     0x24000615. The TGs' date and time setting is answered first (test_storage.mjs START_PROMPT)
//   modeDialControl   the mutant no-stbcharge (STB_CHARGE not started, the lab before finding 172), the strobe raised
//                     as in modeDialSession: at the first position that asks 257 PLAY does not enter playback after it
//                     and MENU changes nothing
//   strobeSwitchSession (SWITCH_BODIES: the bodies whose UI_IN tables hold the pop-up strobe's switch 0x1215) the
//                     control strobe (value 1 raised, 0 closed, each body's polarity its own) starts closed, status
//                     and raw bit; raised and closed, twice: UI_IN posts its code at each, and the shooting screen or
//                     OK's panel (E120) follows it; the charge follows it: closed a turn asks 256, raised
//                     257, and PLAY answers after both. A picture is recorded with it raised. A session carried on
//                     with it raised (a power-on after the lever's off) starts raised. The control, no-stbcharge
//                     with the strobe raised, wedges
//   node emu/test/test_modedial.mjs [sweep|control|switch]       (OM_EMU_MODEL=E140 by default; all three)
import { fileURLToPath } from 'node:url';

if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E140';
export const BODIES = ['E140', 'E130', 'E120', 'E145', 'E129', 'E132'];
export const SWITCH_BODIES = ['E140', 'E130', 'E120', 'E142', 'E133'];
const NAMES = 'EV_FLASH_POPUP/EV_FLASH_POPDOWN';     // the build's names of the code 0x02021215 at states 0 and 1
const STROBE_SWITCH = 0x1215, CHARGE_ON = 257, CHARGE_OFF = 256, PROPERTY_LOG = 0x24000615;

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

async function open(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fact } = await import('../src/fw/model.mjs');
  const P = await import('../src/lab/play.mjs');
  const rom = loadImage(), env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, asked = [];
  // the charge request: the function right after the charge module's init, which ends `ret [],4` (df 00 04)
  const { init } = fact('strobe_charge', null), at = init - 0x50000000;
  let r = at; while (r < at + 0x400 && !(rom[r] === 0xdf && rom[r + 1] === 0 && rom[r + 2] === 4)) r++;
  if (!(r < at + 0x400)) throw new Error(`no ret [],4 within 1 KiB of the charge module's init 0x${init?.toString(16)}`);
  lab.observe(0x50000000 + r + 3, (l, x) => { asked.push(x.d0 & 0xFFFF); }, 'test (charge request)');
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const frame = () => createHash('sha256').update(Buffer.from(Uint32Array.from(s.frame()[2]).buffer)).digest('hex').slice(0, 16);
  const look = () => ({ gui: s.status().gui, frame: frame() });
  const settled = async () => {
    idle(1500);
    const { START_PROMPT } = await import('./test_storage.mjs');
    for (const k of START_PROMPT[process.env.OM_EMU_MODEL] ?? []) press(k);
    if (START_PROMPT[process.env.OM_EMU_MODEL]) press('s1');
  };
  const press = (id) => { s.key(id, 'down'); s.key(id, 'up'); s.camapp.pump(); idle(800); return look(); };
  const turn = (k) => { asked.length = 0; s.switch_input('mode_dial', k); s.camapp.pump(); idle(1200); return { ...look(), asked: [...asked] }; };
  // the strobe raised (1) or closed (0) by its control: the EV names UI_IN posted, then its raw bit's state by the
  // tables' own entry (0 = the bit at the polarity), read here and not from the control's row
  const strobe = (up) => {
    const rec = s.switch_input('strobe', up);
    s.camapp.pump();
    idle(800);
    return rec.uiin.map((x) => x.ev);
  };
  const strobeState = () => {
    const [g, b, bit, , , pol] = P.uiin_layout(rom).groups.flatMap((x, i) => x.entries.filter((e) => e[2] === STROBE_SWITCH).map((e) => [i, ...e]))[0];
    return ((s.images[g][b] >> bit) & 1) === pol ? 0 : 1;
  };
  return { pl, s, lab, idle, settled, look, press, turn, strobe, strobeState, start: P.mode_start(), n: s.status().mode_dial_positions.length };
}

const same = (a, b) => a.gui === b.gui && a.frame === b.frame;

export async function modeDialSession() {
  const t = tester(), { ok } = t, x = await open(null), M = process.env.OM_EMU_MODEL;
  try {
    ok(x.pl.stand_ins_in_use().includes('H-STBCHARGE') && x.s.stb_charge_tid > 0, `${M}: H-STBCHARGE in use, STB_CHARGE task ${x.s.stb_charge_tid}`);
    await x.settled();
    if (SWITCH_BODIES.includes(M)) x.strobe(1);
    const e0 = x.lab.kernel.errors.length;
    let last = x.look(), on = 0;
    for (const k of [...Array(x.n).keys()].filter((i) => i !== x.start).concat([x.start])) {
      const d = x.turn(k), p = x.press('play'), q = x.press('play'), m = [x.press('menu')];
      while (m.length < 5 && (m.at(-1).gui !== '0x0108' || m.every((r) => r.gui === '0x0108'))) m.push(x.press('menu'));
      on += d.asked.filter((r) => r === CHARGE_ON).length;
      ok(d.asked.length > 0 && !same(d, last), `${M} position ${k}: the turn asked ${d.asked.join(', ') || 'nothing'} and left ${JSON.stringify(last)} at ${JSON.stringify(d)}`);
      ok(p.gui === '0x0605' && q.gui === '0x0108', `${M} position ${k}: PLAY ${p.gui} and back ${q.gui} (want 0x0605, 0x0108)`);
      ok(m.some((r) => r.gui !== '0x0108') && m.at(-1).gui === '0x0108', `${M} position ${k}: MENU from ${JSON.stringify(q)}: ${JSON.stringify(m)}`);
      last = m.at(-1);
    }
    ok(on > 0, `${M}: no position asked for the charge (257)`);
    const logs = x.lab.kernel.errors.slice(e0).filter(([c]) => c >>> 0 === PROPERTY_LOG).length;
    ok(logs === 0, `${M}: ${logs} property reads without a pointer (0x24000615)`);
    ok(x.pl.phase === 'running', `${M}: the session is ${x.pl.phase}`);
  } finally { x.pl.close_session(); }
  return { bad: t.bad, checks: t.checks };
}

// the first turn that asks 257, then PLAY and MENU: PLAY leaves the GUI's state, MENU the frame too (E129's and E132's
// turn paints once more before PLAY)
function wedged(x, turns) {
  for (const k of turns) {
    const d = x.turn(k);
    if (!d.asked.includes(CHARGE_ON)) continue;
    const p = x.press('play'), m = x.press('menu');
    return { k, dead: p.gui === d.gui && same(m, p), d, p, m };
  }
  return null;
}

export async function modeDialControl() {
  const t = tester(), x = await open('no-stbcharge'), M = process.env.OM_EMU_MODEL;
  try {
    t.ok(!x.pl.stand_ins_in_use().includes('H-STBCHARGE'), `${M} no-stbcharge: H-STBCHARGE is listed`);
    await x.settled();
    if (SWITCH_BODIES.includes(M)) x.strobe(1);
    const w = wedged(x, [...Array(x.n).keys()].filter((i) => i !== x.start));
    t.ok(w?.dead === true, `${M} no-stbcharge: PLAY and MENU after the first charge request change nothing: ${JSON.stringify(w)}`);
  } finally { x.pl.close_session(); }
  return { bad: t.bad, checks: t.checks };
}

export async function strobeSwitchSession() {
  const t = tester(), { ok } = t, M = process.env.OM_EMU_MODEL;
  const x = await open(null);
  try {
    await x.settled();
    x.idle(3000);                                // past the start's first frame
    const st = () => `${x.s.status().bits.strobe},${x.strobeState()}`, f0 = x.look();   // the status's value, UI_IN's state
    ok(st() === '0,1' && x.s.positions().strobe === 0, `${M}: the start has the strobe closed: ${st()}`);
    // raised, closed, raised, closed: the settled screens (the default settings' icons go some seconds after a start;
    // E120's shows no strobe icon then), and the panel OK opens
    const seen = [1, 0, 1, 0].map((v) => { const ev = x.strobe(v).join(); x.idle(3000);
      const f = x.look(), o = x.press('ok'); x.press('s1');
      return { v, ev, st: st(), gui: f.gui, frame: `${f.frame} ${o.frame}`, back: x.look().gui };
    });
    ok(seen.every((r) => r.ev === NAMES && r.st === `${r.v},${1 - r.v}` && r.gui === f0.gui && r.back === f0.gui), `${M}: raised, closed, twice: ${JSON.stringify(seen)}`);
    ok(same(seen[0], seen[2]) && same(seen[1], seen[3]) && !same(seen[0], seen[1]), `${M}: the shooting screen, or OK's panel, follows the strobe: ${JSON.stringify(seen)}`);
    const [a, b] = [...Array(x.n).keys()].filter((i) => i !== x.start);
    for (const [state, want, k] of [[1, CHARGE_OFF, a], [0, CHARGE_ON, b], [1, CHARGE_OFF, a]]) {
      if (st() !== `${1 - state},${state}`) x.strobe(1 - state);
      const d = x.turn(k), p = x.press('play'), q = x.press('play');
      ok(d.asked.length > 0 && d.asked.every((r) => r === want), `${M}: the strobe at state ${state}: the turn to ${k} asked ${d.asked.join(', ') || 'nothing'}, want ${want}`);
      ok(p.gui === '0x0605' && q.gui === '0x0108', `${M}: the strobe at state ${state}: PLAY ${p.gui} and back ${q.gui}`);
    }
    x.turn(x.start);
    x.strobe(1);
    const n = x.s.camapp.images.length;
    for (const [k, how] of [['s1', 'down'], ['s2', 'down'], ['s2', 'up'], ['s1', 'up']]) { x.s.key(k, how); x.idle(800); }
    x.idle(1500);
    ok(x.s.camapp.images.length === n + 1 && x.look().gui === f0.gui, `${M}: S1 and S2 with the strobe raised: ${x.s.camapp.images.length - n} picture(s), ${JSON.stringify(x.look())}`);
    // the power lever's off and on with the strobe raised: the next session starts with it raised
    x.pl.power('off'); x.pl.control({ type: 'control', op: 'power', value: 1 });
    const c = x.pl.session, pos = c.positions();
    ok(c !== x.s && pos.strobe === 1 && c.status().bits.strobe === 1, `${M}: a power-on after the strobe was left raised: ${JSON.stringify(pos)}`);
  } finally { x.pl.close_session(); }
  const y = await open('no-stbcharge');
  try {
    await y.settled();
    y.strobe(1);
    const w = wedged(y, [...Array(y.n).keys()].filter((i) => i !== y.start));
    ok(w?.dead === true, `${M} no-stbcharge, the strobe raised: PLAY and MENU after the charge request change nothing: ${JSON.stringify(w)}`);
  } finally { y.pl.close_session(); }
  return { bad: t.bad, checks: t.checks };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const M = process.env.OM_EMU_MODEL, what = process.argv[2] ?? null;
  const runs = [['sweep', modeDialSession, BODIES], ['control', modeDialControl, BODIES], ['switch', strobeSwitchSession, SWITCH_BODIES]]
    .filter(([k, , on]) => (what === null ? on.includes(M) : k === what));
  let bad = runs.length ? 0 : 1;
  for (const [k, f] of runs) {
    const r = await f();
    console.log(`${M} ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
