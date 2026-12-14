// The menu's navigation rules as decoded (docs/om1-menu-spec.md section 13.5, refs/menuref.mjs NAV_RULES page, tab,
// entry_cursor and open), on E143:
//   navRulesStatic  (firmware) the decode's anchors in the image: the GUI's message table 0x614b7964 sends 0x9032
//                   (key 0x2f) to the case 0x5115c09c and 0x9031 (0x2e) to 0x5115c0bf, which call the screen's vt+88 /
//                   vt+92; the main dial handler compares 0x9032 and reads 2010 at both edges, the actuator 0x511bde6b
//                   reads 1878 and 1879, the viewer's init 1879, the tab count is the constant 8
//   navRulesLab     (firmware) nav sessions with the settings the handlers read set through the store (SET): Loop in
//                   Menu Tab (2010 = 1), Page Cursor Position Save (1878 = 1), Menu Start Position Shooting Menu 1 and
//                   My Menu (1879 = 1, 2). Every step's screen, tab, page, row and vt+4 writes equal the Nav
//                   reference's prediction from the refs/settings.mjs defaults, the start's inputs and the writes. The
//                   dial steps reach the handlers with data -1 / +1 (MAIN+1: 0x511bd4ad then the next-page path
//                   0x511bd37c; SUB+1: 0x511bd526). Controls: the reference blind to the session's setting (its store
//                   answering the default 0 for it) disagrees with the lab in each session, so the lab follows the
//                   setting and the comparison is not vacuous
//   node emu/test/test_navrules.mjs   (E143 only; exit 1 on a failure)
import { createHash } from 'node:crypto';

const RT = 0x60021020;
// [code address (disassembly notation), bytes, what]: the instruction bytes of the decode's anchors (D)
const ANCHORS = [
  [0x511bd2ec, [0xfc, 0xc8, 0x32, 0x90, 0x00, 0x00], 'previous page: cmp 36914 (0x9032),d0'],
  [0x511bd303, [0x2c, 0xda, 0x07], 'previous page: mov 2010,d0 (Loop in Menu Tab)'],
  [0x511bd41e, [0xfc, 0xc8, 0x32, 0x90, 0x00, 0x00], 'next page: cmp 36914 (0x9032),d0'],
  [0x511bd435, [0x2c, 0xda, 0x07], 'next page: mov 2010,d0'],
  [0x511bd96f, [0x8a, 0x08], 'level count: mov 8,d2 (tabs)'],
  [0x511bde84, [0x2c, 0x56, 0x07], 'actuator: mov 1878,d0 (Page Cursor Position)'],
  [0x511bdf94, [0x2c, 0x57, 0x07], 'actuator: mov 1879,d0 (Menu Start Position)'],
  [0x511bd113, [0x2c, 0x57, 0x07], "viewer's init: mov 1879,d0"],
  [0x5115c0ae, [0xf8, 0x25, 0x58], 'main dial case: mov (88,a1),a1'],
  [0x5115c0d1, [0xf8, 0x25, 0x5c], 'sub dial case: mov (92,a1),a1'],
];
const MESSAGE_TABLE = 0x614b7964, MESSAGE_BASE = 0x9003, CODE_SHIFT = 0x10021020;

export async function navRulesStatic() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage } = await import('../checks/lib/env.mjs');
  const img = loadImage();
  // code addresses in the anchors are disassembly notation (body offset + 0x50000000)
  const at = (dis) => dis - 0x50000000;
  for (const [a, bytes, what] of ANCHORS) {
    const got = [...img.subarray(at(a), at(a) + bytes.length)];
    ok(got.every((b, k) => b === bytes[k]), `${what} at 0x${a.toString(16)}: bytes ${got.map((b) => b.toString(16)).join(' ')}`);
  }
  // the message table: 32 {u32 message - 0x9003, u32 case} slots (run-time code pointers)
  const u32 = (o) => (img[o] | img[o + 1] << 8 | img[o + 2] << 16 | img[o + 3] << 24) >>> 0;
  const cases = new Map();
  for (let i = 0; i < 32; i++) { const o = MESSAGE_TABLE - RT + 8 * i; cases.set(u32(o), u32(o + 4) - CODE_SHIFT); }
  ok(cases.get(0x9032 - MESSAGE_BASE) === 0x5115c09c, `0x9032's case ${(cases.get(0x9032 - MESSAGE_BASE) ?? 0).toString(16)}, want 5115c09c`);
  ok(cases.get(0x9031 - MESSAGE_BASE) === 0x5115c0bf, `0x9031's case ${(cases.get(0x9031 - MESSAGE_BASE) ?? 0).toString(16)}, want 5115c0bf`);
  return { checks, bad };
}

// [name, start [tab id, page, cursor], script, the setting the session sets]
const SESSIONS = [
  ['loop', [7, 6, 1], 'SET:2010=1 OPEN MAIN+1 MAIN-1 RIGHT MAIN+1 MAIN-1 LEFT SUB+1 MAIN-1 MENU', 2010],
  ['save', [7, 1, 1], 'SET:1878=1 OPEN DOWN DOWN RIGHT DOWN LEFT RIGHT SUB+1 SUB-1 MENU', 1878],
  ['camera1', [7, 3, 4], 'SET:1879=1 OPEN MENU', 1879],
  ['mymenu', [7, 3, 4], 'SET:1879=2 OPEN MENU', 1879],
];
const MAIN_DIAL = 0x511bd4ad, SUB_DIAL = 0x511bd526, NEXT_PAGE = 0x511bd37c;

export async function navRulesLab() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, labEnv } = await import('../checks/lib/env.mjs');
  const N = await import('../src/lab/nav.mjs');
  const MM = await import('../src/lab/menu.mjs');
  const M = await import('../src/lab/menudata.mjs');
  const MR = await import('../refs/menuref.mjs');
  const S = await import('../refs/settings.mjs');
  const { show } = await import('../src/util/show.mjs');
  const settings = new S.Settings(loadImage(), { sha256: (b) => createHash('sha256').update(b).digest('hex') });
  const img = new M.Image(loadImage());
  const env = labEnv({ resBlock: loadBlock(), writeOutputs: () => null });
  // the dial handlers' entries: [step, handler, data]
  const entries = [];
  const native_init = N.NavLab.prototype.native_init;
  N.NavLab.prototype.native_init = function () {
    native_init.call(this);
    for (const a of [MAIN_DIAL, SUB_DIAL, NEXT_PAGE]) this.observe(a, (l, r) => entries.push([l.step_tag, a, r.d1 | 0]), `navrules-${a.toString(16)}`);
  };
  // the store as check_nav keeps it: refs/settings.mjs defaults, the start's inputs, SETs and writes
  const store = (inputs, blind) => {
    const over = new Map(inputs);
    return { over, get: (sid) => (sid === blind ? settings.default(sid)[0] : over.has(sid) ? over.get(sid) : settings.default(sid)[0]) };
  };
  try {
    for (const [name, start, script, setting] of SESSIONS) {
      const nav = new N.NavSession(env, { start, open_menu: false, png: 'none', tag: `navrules-${name}` });
      nav.enter();
      const [, , inputs] = MM.inputs_for(img, ...start);
      const st = store(inputs, null), blind = store(inputs, setting);
      const ref = new MR.Nav(st, { image: loadImage(), M }), ctl = new MR.Nav(blind, { image: loadImage(), M });
      let differs = false, refusal = null;
      try {
        for (const tok of script.split(' ')) {
          entries.length = 0;
          const rec = nav.step(tok);
          const writes = rec.writes.map((w) => [w.id, w.a1]).sort((a, b) => a[0] - b[0]);
          if (tok.startsWith('SET:')) {
            const [sid, v] = tok.slice(4).split('=').map(Number);
            st.over.set(sid, v); blind.over.set(sid, v);
            continue;
          }
          const s = rec.state, m = s.menu ?? {}, closed = s.screen === 'closed';
          const got = { screen: s.screen, tab_id: closed ? null : m.tab_id ?? null, page: closed ? null : m.page ?? null, row: closed ? null : m.cursor_row ?? null };
          const p = ref.predict(tok);
          const want = { screen: p.screen, tab_id: p.tab_id, page: p.page, row: p.row };
          const pw = [...p.writes].sort((a, b) => a[0] - b[0]);
          ok(show([got, writes]) === show([want, pw]), `${name} ${tok}: lab ${show(got)} writes ${show(writes)}; reference ${show(want)} writes ${show(pw)}`);
          if (!differs && refusal === null) {
            try {
              const c = ctl.predict(tok);
              if (show([c.screen, c.tab_id, c.page, c.row, [...c.writes].sort((a, b) => a[0] - b[0])]) !== show([got.screen, got.tab_id, got.page, got.row, writes])) differs = true;
            } catch (e) {
              if (!(e instanceof MR.NavRefusal)) throw e;
              refusal = e.message;
            }
          }
          for (const w of rec.writes) { st.over.set(w.id, w.a1); blind.over.set(w.id, w.a1); }
          if (name === 'loop' && tok === 'MAIN+1' && m.tab_id === 7) {
            ok(show(entries.map(([, a, d]) => [a, d])) === show([[MAIN_DIAL, -1], [NEXT_PAGE, -1]]), `${name} MAIN+1: handler entries ${show(entries)}, want the main dial 0x511bd4ad then the next page 0x511bd37c with data -1`);
          }
          if (name === 'loop' && tok === 'SUB+1') ok(show(entries.map(([, a, d]) => [a, d])) === show([[SUB_DIAL, -1]]), `${name} SUB+1: handler entries ${show(entries)}, want the sub dial 0x511bd526 with data -1`);
        }
      } finally { nav.lab?.close?.(); }
      ok(differs, `${name}: the control (the reference blind to ${setting}) agrees with the lab at every step${refusal ? ` (refused: ${refusal})` : ''}`);
    }
  } finally { N.NavLab.prototype.native_init = native_init; }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = await navRulesStatic(), b = await navRulesLab();
  const bad = [...a.bad, ...b.bad];
  console.log(`nav rules: static ${a.checks - a.bad.length}/${a.checks}, sessions ${b.checks - b.bad.length}/${b.checks}`);
  bad.forEach((x) => console.log('  ', x));
  process.exit(bad.length ? 1 : 0);
}
