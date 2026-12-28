// The multi-selectors of E134 and E139 (H-JSINIT, S-SCPUDEV's 0xa1; docs/hle-gaps/4.7.md 4.7.49), on the process's model:
//   joystickUnits    (no session) the rule src/fw/facts.mjs joystickInit against the pins (JS: each body's word, init,
//                    start stage, reply and codes; null on E143, whose lookup reads a table at a fixed address); a
//                    patched count and an init without its form are refused; S-SCPUDEV answers 0xa1 with 0x1f a selector
//                    (two on E134's image, one on E139's) and refuses it without the image; on E134 and E139 the body's
//                    SCPU block from its .BIN: the digest MODELS gives and the command table's 0xa1 handler
//   joystickSession  E134 or E139: at the start one 0xa1 frame and the decoder's word set; from the shooting screen at S1
//                    js_left twice, js_up and js_right move the AF target's green box exactly as the arrows do on the
//                    same body (the arrows' own session), js_press takes it back; js_left moves it left (right until
//                    2026-12-24, at the monitor's selfie position: docs/model-survey.md finding 180); on E134 vjs_left posts 0x02021236 and
//                    the application's vertical lock drops it (setting 15266 = 1), and with 15266 at 0 (written in the property
//                    store) vjs_left moves the box up and vjs_up right (the grip's axes, camera held upright),
//                    vjs_ok back; on E139 the vjs_ rows are not wired. The control no-jsinit (the init left out): the
//                    rows post nothing and the screen stays
//   node emu/test/test_joystick.mjs [units|session]          (OM_EMU_MODEL=E134 or E139)
import { SCPU_IMAGES, ScpuDev, ScpuError, ScpuMemory } from '../src/lab/scpudev.mjs';
import { partNamed } from './testrun.mjs';

export const JS_BODIES = ['E134', 'E139'];
const JS = {
  E134: { word: 0xa28b9f44, init: 0x5010947e, start: 0x501094e6, command: 0xa1, reply: 0xa28b9f55, state: 0xa28b9f57, codes: [[0x1235, 0x1234], [0x1237, 0x1236]] },
  E139: { word: 0xa26d3010, init: 0x5011029c, start: 0x50110304, command: 0xa1, reply: 0xa26d3021, state: 0xa26d3022, codes: [[0x1235, 0x1234]] },
};
// the SCPU block's file offset and its first-level command table (index command >> 4, then command & 15)
const SCPU = { E134: { off: 0x07400000, table: 0x8031bec }, E139: { off: 0x06880000, table: 0x8018184 } };
const LOCK_LEVER = 15266, LOCK_POS1 = 0x123d;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const throws = (f, re) => { try { f(); return false; } catch (e) { return re.test(String(e.message)) && e; } };

export async function joystickUnits() {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO, A } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { joystickInit } = await import('../src/fw/facts.mjs');
  const image = loadImage(), entry = A(0x5014C12E), f = joystickInit(image, entry), want = JS[MODEL] ?? null;
  ok(JSON.stringify(f) === JSON.stringify(want), `${MODEL}: joystickInit ${JSON.stringify(f)}, want ${JSON.stringify(want)}`);
  // S-SCPUDEV
  const dev = (image) => new ScpuDev(new ScpuMemory(() => 0), { words: [], quiet: [], image });
  const read = [...SCPU_IMAGES].filter(([, e]) => e.joystick);
  ok(JSON.stringify(read.map(([, e]) => e.body)) === JSON.stringify(JS_BODIES), `the images the 0xa1 is read from: ${JSON.stringify(read)}`);
  for (const [sha, { body, joystick }] of read) {
    const r = [...dev(sha).read(0xa1, new Uint8Array(0))];
    ok(r.length === JS[body].codes.length && r.length === joystick.selectors && r.every((b) => b === 0x1f), `${body}'s image: 0xa1 answers ${r}`);
  }
  const other = [...SCPU_IMAGES].find(([, e]) => !e.joystick)[0];
  ok(throws(() => dev(other).read(0xa1, new Uint8Array(0)), /command 0xa1/) instanceof ScpuError, 'control: an image read for other commands has its 0xa1 refused');
  ok(throws(() => dev(null).read(0xa1, new Uint8Array(0)), /command 0xa1/) instanceof ScpuError, 'control: a body without a read image has its 0xa1 refused');
  if (!want) return t;
  const at = want.init - 0x50000000, bent = image.slice();
  bent[at + 4 * 16] ^= 0xff;                                              // inside the init: no init of the form is left
  ok(throws(() => joystickInit(bent, entry), /no init stores/), `${MODEL}: control: a changed init is refused`);
  const less = image.slice(), n = Buffer.from(less.buffer, less.byteOffset, less.length).indexOf(Buffer.from([0x42, 0x0c, 0x80]), at) + 2;   // `mov N,d0`, the reply's length
  less[n + 1] += 1;
  ok(throws(() => joystickInit(less, entry), /asks for/), `${MODEL}: control: a reply length that is not the table's is refused`);
  // the sub-CPU's block
  const fs = await import('node:fs'), path = await import('node:path');
  const { binPin } = await import('../host/blobs.mjs');
  const { walkBytes, decodeBlock } = await import('../src/fw/olyfw.mjs');
  const { createHash } = await import('node:crypto');
  const repo = path.resolve(new URL('../../', import.meta.url).pathname), pin = binPin(MODEL_INFO);
  const file = [pin && path.join(repo, pin.rel), process.env.OM_FW_DIR && path.resolve(repo, process.env.OM_FW_DIR, MODEL_INFO.bin), path.join(repo, 'fw/old', MODEL_INFO.bin)].find((p) => p && fs.existsSync(p));
  ok(file, `${MODEL}: its .BIN (${MODEL_INFO.bin}) in fw/ or $OM_FW_DIR, which its SCPU block is read from`);
  if (!file) return t;
  const all = new Uint8Array(fs.readFileSync(file)), b = walkBytes(all).blocks.find((x) => x.off === SCPU[MODEL].off);
  const data = b && decodeBlock(all.subarray(b.off, b.off + 64 + b.len), b).data;
  const w = (a) => new DataView(data.buffer, data.byteOffset).getUint32(a - 0x08000000, true);
  const sha = data && createHash('sha256').update(data).digest('hex'), e = SCPU_IMAGES.get(sha);
  ok(sha === MODEL_INFO.scpu_sha256 && e?.body === MODEL, `${MODEL}: the SCPU block's sha256 ${sha}`);
  if (data) ok(w(w(SCPU[MODEL].table + 4 * 0xa) + 4) === (e?.joystick.handler | 1) >>> 0, `${MODEL}: the command table's 0xa1 handler 0x${w(w(SCPU[MODEL].table + 4 * 0xa) + 4).toString(16)}`);
  return t;
}

// a session at S1; press(ids): the codes UI_IN posted and the AF target's green box after them ([x0, y0], null without)
async function session(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const lab = pl.session.lab;
  const run = (inp) => {
    const seq = pl.submit(inp); pl.tick();
    const r = pl.pop_result(seq);
    if (!r || r.error) throw new Error(`${JSON.stringify(inp)}: ${r?.error ?? 'no result after its tick'}`);
  };
  const box = () => {
    const [w, h, words] = pl.session.frame('boundary', false);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = words[y * w + x];                      // Cr << 16 | Cb << 8 | Y: BT.601's green (test_monitorpos.mjs)
      if (((c >> 16) & 255) < 64 && ((c >> 8) & 255) < 80 && (c & 255) > 100) return [x, y];
    }
    return null;
  };
  const press = (...ids) => ids.map((id) => {
    const n = lab.uiin_codes.length;
    for (const action of ['down', 'up']) run({ type: 'key', id, action });
    run({ type: 'token', token: 'WAIT:100' });
    return { codes: lab.uiin_codes.slice(n).map(([, c]) => c >>> 0), box: box() };
  });
  for (const action of ['down', 'up']) run({ type: 'key', id: 's1', action });
  run({ type: 'token', token: 'WAIT:3000' });
  return { pl, lab, press };
}

export async function joystickSession() {
  const t = tester(), { ok } = t, js = (x) => JSON.stringify(x);
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!JS_BODIES.includes(MODEL)) return t;
  const { BY_ID, uiin_layout } = await import('../src/lab/play.mjs');
  const J = JS[MODEL], dirs = [0x02021234, 0x02021234];
  const a = await session();
  try {
    const frames = a.lab.scpu_dev.frames.filter((f) => f.cmd === '0xa1');
    ok(a.pl.stand_ins_in_use().includes('H-JSINIT') && frames.length === 1 && frames[0].reply === (MODEL === 'E134' ? '04a11f1f' : '04a11f00') && a.lab.sim.u32(J.word) !== 0,
      `${MODEL}: the init: frames ${js(frames)}, the word ${a.lab.sim.u32(J.word).toString(16)}`);
    const r = a.press('js_left', 'js_left', 'js_up', 'js_right', 'js_press');
    ok(r.slice(0, 4).every((x) => js(x.codes) === js(dirs)) && js(r[4].codes) === js([0x02001235, 0x02011235]), `${MODEL}: the codes ${js(r.map((x) => x.codes.map((c) => c.toString(16))))}`);
    const b = await session();
    let k;
    try { k = b.press('left', 'left', 'up', 'right'); } finally { b.pl.close_session(); }
    ok(r.every((x) => x.box) && js(r.slice(0, 4).map((x) => x.box)) === js(k.map((x) => x.box)) && new Set(r.slice(0, 4).map((x) => js(x.box))).size === 4,
      `${MODEL}: the AF target after js_left x2, js_up, js_right ${js(r.map((x) => x.box))}, the arrows ${js(k.map((x) => x.box))}`);
    ok(r[4].box && r[0].box[0] < r[4].box[0] && r[4].box[1] === r[0].box[1], `${MODEL}: js_press takes the AF target back: ${js(r[4].box)}`);
  } finally { a.pl.close_session(); }
  if (MODEL === 'E139') {
    const vjs = [...BY_ID.values()].filter((c) => c.id.startsWith('vjs_'));
    ok(vjs.length === 9 && vjs.every((c) => c.status === 'not-wired' && /code table on E139/.test(c.reason)), `E139: the second multi-selector's rows ${js(vjs.map((c) => [c.id, c.status]))}`);
  } else {
    const v = await session();
    try {
      // the lock lever: neutral at the start; at its first position (0x123d at state 0) the vertical lock, back at neutral none
      const s = v.pl.session, at = uiin_layout(v.lab.image).groups.flatMap(({ entries }, g) => entries.filter((e) => e[2] === LOCK_POS1).map((e) => [g, ...e]))[0];
      const lock = (state) => { const [g, b, bit, , , pol] = at, m = 1 << bit; s.images[g][b] = (s.images[g][b] & ~m) | (state === 0 ? pol : 1 - pol) * m; s.push_group(g); s.idle_slice(v.lab.lab_time() + 200e6); };
      const start = v.lab.get(LOCK_LEVER);
      lock(0);
      const locked = v.lab.get(LOCK_LEVER), [l] = v.press('vjs_left');
      ok(start === 0 && locked === 1 && js(l.codes) === js([0x02021236, 0x02021236]) && l.box === null, `E134: the lock lever's setting at the start ${start}, at the first position ${locked}, vjs_left there: ${js(l)}`);
      lock(1);
      ok(v.lab.get(LOCK_LEVER) === 0, `E134: the lock lever back at neutral: ${v.lab.get(LOCK_LEVER)}`);
      const u = v.press('vjs_left', 'vjs_left', 'vjs_up', 'vjs_ok');
      ok(js(u[3].codes) === js([0x02001237, 0x02011237]) && u.every((x) => x.box) && u[1].box[1] < u[0].box[1] && u[1].box[0] === u[0].box[0]
        && u[2].box[0] > u[1].box[0] && u[2].box[1] === u[1].box[1] && u[3].box[1] > u[2].box[1], `E134: unlocked, vjs_left x2, vjs_up, vjs_ok: ${js(u)}`);
    } finally { v.pl.close_session(); }
  }
  const m = await session('no-jsinit');
  try {
    const [l] = m.press('js_left');
    ok(l.codes.length === 0 && l.box === null && !m.pl.stand_ins_in_use().includes('H-JSINIT') && m.lab.sim.u32(J.word) === 0, `${MODEL}: control no-jsinit: ${js(l)}`);
  } finally { m.pl.close_session(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session']);
  let failed = 0;
  for (const [name, fn] of [['units', joystickUnits], ['session', joystickSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the sub-CPU's multi-selectors, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
