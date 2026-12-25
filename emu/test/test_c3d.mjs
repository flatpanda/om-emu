// C3D on the OM-1's board (src/lab/c3dtask.mjs, docs/hle-gaps/4.2.md 4.2.19): the module that has the GPU draw the GUI's
// wheels, dials and lines, its task native and CPU 1's part in the lab
//   c3dRuleUnits  (the blocks of E143, E146 and E147, and E118's where it is unpacked) src/fw/facts.mjs c3dModule against
//                 the addresses read in the disassembly; undefined on E118. Controls: two changed forms are refused
//   c3dSession    (the process's model: E143, E146 or E147) requests sent to C3D's queue in a play session as the GUI
//                 sends them: a START of kind 5, which the firmware's gate refuses, answers 0 and leaves the module idle
//                 with nothing drawn; kind 1's UPDATEs are drawn into START's two buffers in turn, the first one first,
//                 each cleared whole, and the drawn buffer's word follows; one of another kind draws nothing; END makes
//                 the module idle, and a START after it begins with the first buffer again; a START while a drawing
//                 is on waits for its END. Control: with the lab's turn held the word does not change
//   node emu/test/test_c3d.mjs [--rules] [--session]       (OM_EMU_MODEL=E146, E147 for the other bodies)
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const h = (x) => '0x' + (x >>> 0).toString(16), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

// the module's words (D, tools/mn10300dis.sh: the functions named at the rules)
const WORDS = {
  E143: { drawn: 0x62b28be8, status: 0xa320b1f0, device: 0xa320b1ec, width: 0xa320b1e8, height: 0xa320b1ea, layer: 0x62b28bd0, buffers: 0xa320b110 },
  E146: { drawn: 0x62b80db4, status: 0xa320f1e8, device: 0xa320f1e4, width: 0xa320f1e0, height: 0xa320f1e2, layer: 0xa341ecc4, buffers: 0xa320f104 },
  E147: { drawn: 0x62b7a2ac, status: 0xa320e838, device: 0xa320e834, width: 0xa320e830, height: 0xa320e832, layer: 0xa3405af4, buffers: 0xa320e778 },
};
const FORMS = { E143: 0x101d985, E146: 0x1027c99, E147: 0x103106e };   // the drawn-buffer function in the block

export async function c3dRuleUnits() {
  const t = tester('C3D rules'), { ok } = t;
  const { c3dModule } = await import('../src/fw/facts.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const skipped = [], thrown = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
  for (const m of ['E143', 'E146', 'E147', 'E118']) {
    const file = path.join(REPO, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { skipped.push(m); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), got = c3dModule(img);
    ok(same(got, WORDS[m]), `${m}: the words ${JSON.stringify(got, (k, v) => (typeof v === 'number' ? h(v) : v))}`);
    if (!WORDS[m]) continue;
    const at = FORMS[m], c = img.slice();
    c[at + 29] ^= 4;                                       // it answers another word than the one it hands to the hook
    ok(/answers one word/.test(thrown(() => c3dModule(c)) ?? ''), `control, ${m}: another answer: ${thrown(() => c3dModule(c))}`);
    c.set(img); c[at + 36 + 6] = 1;                        // the status question in another form
    ok(/no status question/.test(thrown(() => c3dModule(c)) ?? ''), `control, ${m}: another status question: ${thrown(() => c3dModule(c))}`);
  }
  return { checks: t.checks, bad: t.bad, skipped };
}

export async function c3dSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} C3D`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SYNC_SEND, OLYQEWR } = await import('../src/lab/display.mjs');
  const { pack } = await import('../src/util/bytes.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'off', out: '<out>', no_wait_on_error: true, debug_api: true, device: 'tft' }, env);
  const START = 0, UPDATE = 1, END = 2, BUFFERS = [0xab0c0000, 0xab220000], SIDE = 320, LABELS = ['H-C3DSTART', 'S-C3DEXE'];
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, c3d = s.camapp.c3d, queue = c3d.queue;
    const used = () => LABELS.filter((x) => pl.stand_ins_in_use().includes(x));
    ok(c3d.tid === 0 && !used().length, `before a request: task ${c3d.tid}, in use ${used()}`);
    // {the info pointers, the info {kind, the parameter's address}, the parameter}, as the play API builds them
    const send = (cmd, kind, param) => {
      const p = lab.nk.packet(new Uint8Array(32), 0x700);
      sim.write(p, pack('<IIIIII', p + 8, 0, kind, p + 16, param[0], param[1]));
      return lab.call(SYNC_SEND, { d0: queue, d1: cmd, a0: p }, null, null, 20000000).d0 >>> 0;
    };
    const state = () => ({ status: sim.u32(WORDS[MODEL].status), drawn: h(sim.u32(WORDS[MODEL].drawn)), pictures: c3d.pictures });
    const words = (b) => [sim.u32(b), sim.u32(b + 4 * SIDE * SIDE - 4), sim.u32(b + 4 * SIDE * SIDE)];
    const marked = () => { for (const b of BUFFERS) sim.write(b, new Uint8Array(4 * SIDE * SIDE + 4).fill(0x5A)); };
    const MARK = 0x5A5A5A5A, first = state();
    marked();
    const refused = [send(START, 5, BUFFERS), send(UPDATE, 5, [0, 0])];
    ok(same(refused, [0, 0]) && same(state(), first) && first.status === 0 && first.pictures === 0 && c3d.tid > 0 && words(BUFFERS[0])[0] === MARK, `kind 5: ${refused}, ${JSON.stringify(state())}, before ${JSON.stringify(first)}, task ${c3d.tid}`);
    ok(same(used(), ['H-C3DSTART']), `after it: in use ${used()}`);
    // the hue 0 at the GUI's 0 of vivid
    const started = send(START, 1, BUFFERS), on = state();
    ok(started === 0 && on.status === 2 && on.pictures === 0, `START of kind 1: ${started}, ${JSON.stringify(on)}`);
    const turns = (n) => Array.from({ length: n }, (_, k) => [send(UPDATE, 1, [(4 + (k & 1)) << 16, 0]), state().drawn]);
    const three = turns(3), [A, B] = BUFFERS.map(h);
    ok(same(three, [[0, A], [0, B], [0, A]]) && state().pictures === 3, `three UPDATEs: ${JSON.stringify(three)}`);
    ok(BUFFERS.every((b) => { const w = words(b); return w[0] === 0 && w[1] === 0 && w[2] === MARK; }), `the buffers' ends: ${BUFFERS.map((b) => words(b).map(h))}`);
    const other = [send(UPDATE, 0, [0, 0]), send(END, 0, [0, 0])];
    ok(same(other, [0, 0]) && state().status === 2 && state().pictures === 3, `UPDATE and END of kind 0 meanwhile: ${other}, ${JSON.stringify(state())}`);
    // a START while it is on, posted without a reply asked for: C3D sleeps and sends it to itself until the END
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const post = (cmd, kind, param) => {
      const p = lab.nk.packet(new Uint8Array(64), 0x600 + 0x40 * cmd);
      sim.write(p, pack('<IIIIIIIIIIII', p + 8, 16, 0, 0, cmd, p + 24, p + 32, 0, kind, p + 40, ...param));
      return lab.call(OLYQEWR, { d0: queue, d1: 0xFFFFFFFF, a0: p }, null, null, 200000).d0 | 0;
    };
    const first1 = () => h(sim.u32(WORDS[MODEL].buffers)), early = post(START, 1, [BUFFERS[1], BUFFERS[0]]);
    idle(350);
    ok(early === 0 && state().status === 2 && first1() === A, `a START while it is on: ${early}, ${JSON.stringify(state())}, the first buffer ${first1()}`);
    const ended = post(END, 1, [0, 0]);
    idle(350);
    ok(ended === 0 && state().status === 2 && first1() === B && same(turns(2), [[0, B], [0, A]]), `after the END: ${ended}, ${JSON.stringify(state())}, the first buffer ${first1()}`);
    const last = send(END, 1, [0, 0]);
    ok(last === 0 && state().status === 0, `END: ${last}, ${JSON.stringify(state())}`);
    send(START, 1, BUFFERS);
    ok(same(turns(2), [[0, A], [0, B]]), 'the next drawing begins with the first buffer');
    Object.defineProperty(c3d, 'turn', { get: () => 0, set: () => {} });
    const held = turns(2);
    ok(same(held, [[0, A], [0, A]]), `control, the turn held: ${JSON.stringify(held)}`);
    send(END, 1, [0, 0]);
    ok(same(used(), LABELS) && pl.stand_ins_in_use().includes('S-C3DREQ') === c3d.undrawn.length > 0, `at the end: in use ${used()}, not drawn ${c3d.undrawn}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.slice(2), runs = [['--rules', 'the C3D module\'s rules', c3dRuleUnits], ['--session', 'C3D\'s requests', c3dSession]];
  let bad = 0;
  for (const [flag, what, run] of runs) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}${r.skipped?.length ? `, not unpacked: ${r.skipped}` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
