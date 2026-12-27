// S-SCENE's element of the memory manager's live-view bank (src/lab/play.mjs lv_load, src/lab/display.mjs lv_alloc;
// docs/hle-gaps/4.3.md 4.3.96):
//   lvBankSession   in the lab, on the process's model (OM_EMU_MODEL: a body whose live view goes through the TH API):
//                   the scene's live view on, a picture (S1, S2), the menu opened and closed, the live view off. The
//                   manager logs 0x08010005 and 0x08010004 at no point, but for the picture's own on E134, E144 and
//                   E148 (S-JPEGENC: each source ImageParam finds no buffer for logs 0x25000402, then MM 0x08010004
//                   for the handle 0); the bank's mask has the lab's element from the live view's start to its end,
//                   with the menu open the application's own beside it (E143, E146, E147, X), and none after
//   lvBankControl   the mutant lv-unallocated, the lab until 4.3.96: the element is written without an allocation. The
//                   manager logs 0x08010005, and at the menu the application is given the element the scene is in. It
//                   finds it on display (0x5042475f answers 0 where the element's address is IMG's, D) and takes a second
//   node emu/test/test_lvbank.mjs
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';

const UNALLOCATED = [0x08010005, 0x08010004], NO_SOURCE = 0x25000402, BANK = 0x0A;
// The bodies whose menu takes an element of the bank (0x50b900bb); E144, E148, E139, E134 and E130 took none (X)
const MENU_TAKES = ['E143', 'E146', 'E147'].includes(MODEL);
const OBJECT = 4, MASK = 4, FREE = 20;                // the bank table's object, its allocation mask and free elements (D)

async function run(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const D = await import('../src/lab/display.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash,
    wallClock: () => performance.now() / 1000, onFrame: undefined };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true,
    x_mutant: mutant }, env);
  pl.open_session();
  try {
    const s = pl.session, lab = s.lab, ca = s.camapp, seen = {};
    const idle = (ms) => {
      const to = lab.lab_time() + ms * 1e6;
      while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6));
    };
    const key = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(ms); s.key(k, 'up'); ca.pump(); };
    const bank = () => {
      const o = lab.sim.u32(D.MM_BANK_TABLE + 8 * BANK + OBJECT) >>> 0, free = lab.sim.read(o + FREE, 2);
      return { mask: lab.sim.u32(o + MASK) >>> 0, free: free[0] | free[1] << 8, scene: lab.img?.bus ? lab.img.element : null,
        held: s.lv_element };
    };
    idle(1500);
    const e0 = lab.kernel.errors.length;
    seen.before = bank();
    pl.run_input({ type: 'scene', change: { liveview: true } });
    idle(400);
    seen.on = bank();
    s.key('s1', 'down'); ca.pump(); idle(700); key('s2', 300); s.key('s1', 'up'); ca.pump(); idle(3000);
    seen.shot = bank();
    const gui = lab.state();
    key('menu', 100); idle(1000);
    seen.menu = bank(); seen.opened = lab.state() !== gui;
    key('menu', 100); idle(1000);
    seen.closed = bank();
    pl.run_input({ type: 'scene', change: { liveview: false } });
    idle(200);
    seen.off = bank();
    const logs = lab.kernel.errors.slice(e0).map((e) => e[0] >>> 0);
    seen.sources = logs.filter((c, k) => c === NO_SOURCE && logs[k + 1] === UNALLOCATED[1]).length;
    seen.errors = logs.filter((c) => UNALLOCATED.includes(c)).length - seen.sources;
    seen.pictures = ca.images.length;
    return seen;
  } finally { pl.close_session(); }
}
const bits = (m) => { let n = 0; for (let v = m >>> 0; v; v = v >>> 1) n += v & 1; return n; };
const tester = () => {
  const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } };
  return t;
};
const guarded = async (t, f) => {
  try { await f(); } catch (e) { t.checks++; t.bad.push(e.stack.slice(0, 900)); }
  return { checks: t.checks, bad: t.bad };
};

export const lvBankSession = () => {
  const t = tester(), { ok } = t;
  return guarded(t, async () => {
    const x = await run(null), all = JSON.stringify(x), lab = x.on.mask & ~x.before.mask;
    if (process.env.DBG) console.log(all);
    ok(x.errors === 0 && x.sources === (['E134', 'E144', 'E148'].includes(MODEL) ? 2 * x.pictures : 0), `the memory manager logs no unallocated element: ${x.errors}, and ${x.sources} for the picture's sources; ${all}`);
    ok(bits(lab) === 1 && x.on.free === x.before.free - 1 && x.on.held === x.on.scene,
      `the live view holds one element of its own: ${all}`);
    ok(x.pictures === 1 && x.shot.mask & lab && x.shot.held === x.on.held, `the same one after a picture: ${all}`);
    ok(x.opened && x.menu.mask & lab && x.menu.scene === x.on.scene
      && (!MENU_TAKES || bits(x.menu.mask) === bits(x.on.mask) + 1), `with the menu open the application's is another: ${all}`);
    ok(x.closed.mask === x.on.mask && x.closed.held === x.on.held, `the menu closed: ${all}`);
    ok(x.off.mask === x.before.mask && x.off.free === x.before.free && x.off.held === null,
      `none held with the live view off: ${all}`);
  });
};
export const lvBankControl = () => {
  const t = tester(), { ok } = t;
  return guarded(t, async () => {
    const x = await run('lv-unallocated'), all = JSON.stringify(x);
    if (process.env.DBG) console.log(all);
    ok(x.errors > 0 && x.on.mask === x.before.mask && x.on.held === null,
      `the mutant lv-unallocated: 0x08010005 logged, nothing allocated: ${all}`);
    ok(!MENU_TAKES || x.menu.mask === 2 ** (x.menu.scene - 1) + 2 ** x.menu.scene,
      `with the menu open the application holds the scene's own element and a second: ${all}`);
  });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0;
  for (const [name, f] of [['session', lvBankSession], ['control', lvBankControl]]) {
    const r = await f();
    console.log(`the live view's element of MM's bank on ${MODEL}, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
