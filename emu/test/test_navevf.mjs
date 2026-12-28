// The EVF of a nav session (src/lab/nav.mjs gui_connect and gui_takeover, docs/model-survey.md finding 167) on the body
// of OM_EMU_MODEL:
//   navEvf  (firmware) a nav session in time mode on the EVF: on each ported body whose nav opens it (EVF_BODIES) the
//           session posted the connect message 0x9601 with lOutput 7 after S-TAKEOVER (module 9 state 2), the connect
//           state is 5, and OPEN and DOWN draw the menu in the EVF's layout (the layout byte 0 in the menu); E143's
//           session posts none. Controls: without S-TAKEOVER the connect is an error (the connect state stays unset);
//           without the connect (not on E118, whose GUI's gate waits for it) the menu keeps layout 1 and draws other
//           frames
//   node emu/test/test_navevf.mjs   (with OM_EMU_MODEL=E144 etc.; exit 1 on a failure)
import { createHash } from 'node:crypto';

// the ported bodies whose nav session comes up on the EVF (X, 2026-12-22); the other ones with an EVF stop in its OPEN
// or creation, with the connect and without it (finding 167's Open)
export const EVF_BODIES = ['E146', 'E147', 'E144', 'E148', 'E139', 'E137', 'E140', 'E125', 'E118'];

export async function navEvf() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { show } = await import('../src/util/show.mjs');
  const N = await import('../src/lab/nav.mjs');
  const MM = await import('../src/lab/menu.mjs');
  const { CONNECT_BODIES } = await import('./test_nav.mjs');
  const { words_to_rgb } = await import('../src/lab/display.mjs');
  const { loadImage, loadBlock } = await import('../checks/lib/env.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), createHash, loaded: 'auto' };
  // the menu's OPEN and DOWN on the EVF: {gc, state, layout, frames}
  const menu = (cls) => {
    const nav = new cls(env, { open_menu: false, png: 'none', time: true, device: 'evf' }).enter();
    try {
      const frames = ['OPEN', 'DOWN'].map((t) => {
        nav.step(t);
        const c = nav.lab.compose('evf'), errors = c.errors.filter((e) => e.name !== 'PAL_UNWRITTEN');
        return c.status === 'NONE' && !errors.length ? createHash('sha256').update(words_to_rgb(c.words)).digest('hex').slice(0, 12) : `${c.status} ${errors.map((e) => e.name)}`;
      });
      return { gc: nav.gui_connected, state: nav.lab.state(), ...nav.lab.b2_snapshot(), frames };
    } finally { nav.close(); }
  };
  const tried = (cls) => { try { return menu(cls); } catch (e) { return { error: e.message.slice(0, 500) }; } };
  if (MODEL === 'E143') {
    const nav = new N.NavSession(env, { open_menu: false, png: 'none', time: true, device: 'evf' }).enter();
    try { ok(nav.gui_connected === null, `E143: the EVF session posts no connect (${show(nav.gui_connected)})`); } finally { nav.close(); }
    return { checks, bad };
  }
  const a = tried(N.NavSession);
  ok(a.gc?.message === '0x9601' && a.gc.loutput === 7 && a.gc.connect === 5 && a.gc.takeover === 2 && a.gc.gate === CONNECT_BODIES.includes(MODEL),
    `${MODEL}: H-GUICONNECT posted 0x9601 with lOutput 7 after S-TAKEOVER, connect state 5 (${show(a.gc ?? a.error)})`);
  ok(a.state === MM.STATE_MENU && a.layout === 0 && a.frames?.every((f) => /^[0-9a-f]{12}$/.test(f)) && a.frames[0] !== a.frames[1],
    `${MODEL}: OPEN and DOWN draw the menu in layout 0 (${show([a.state, a.layout, a.frames])})`);
  const t = tried(class extends N.NavSession { gui_takeover() { this.lab.install_b2_observers(); } });
  ok(/connect state 255 after the EVF's connect message, not 5/.test(t.error ?? ''), `${MODEL}: control: without S-TAKEOVER the connect sets no state (${show(t.error ?? t)})`);
  if (!CONNECT_BODIES.includes(MODEL)) {
    const c = tried(class extends N.NavSession { gui_connect() { this.gui_connected = null; } });
    ok(c.state === MM.STATE_MENU && c.layout === 1 && c.frames?.every((f, k) => /^[0-9a-f]{12}$/.test(f) && f !== a.frames?.[k]) && c.frames[0] !== c.frames[1], `${MODEL}: control: without the connect the menu keeps layout 1 and draws other frames (${show(c)})`);
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await navEvf();
  console.log(`nav evf: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
