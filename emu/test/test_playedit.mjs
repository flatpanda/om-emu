// The playback wizard's Protect, Share Order and Rotate, and the ten-frame jump, where S-PLAYSEQ answers the play
// requests (control camapp 1; src/lab/camapp.mjs H-PLAYEDIT, PLAY_JUMP; docs/hle-gaps/4.8.md 4.8.49):
//   editSession  (firmware) on the body of OM_EMU_MODEL: two pictures, PLAY, the wizard's Protect. Control first: with
//                the lab's file call left out, UP leaves the entry on the card as it was. Then UP: the newest picture's
//                directory entry is read-only, by the independent reader (refs/volume.mjs), the other's is not, no file's
//                bytes change and the screen does (the key); UP again: writable; UP, OK, Delete: no erase dialog, the
//                file kept. LEFT, the wizard's Share Order, UP: IMGSHARE/RESERVE names the older picture alone; UP
//                again: none. The wizard's Rotate, UP: refused by name, the files as they were. The session reports
//                H-PLAYEDIT, and does not before the first change
//   jumpSession  (firmware; E130, E133, E140, E142) control first: with 543 and 542 not answered and one picture, UP leaves
//                the GUI in ID_ST_NO_PICTURE. Answered, UP and DOWN stay on the one picture; with twelve, UP goes ten
//                back and to the first, DOWN ten on and to the last, and at the last or the first a single move wraps;
//                LEFT and RIGHT move after a jump
//   OM_EMU_MODEL=E122 node emu/test/test_playedit.mjs
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';

const WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', READ_ONLY = 0x01;
// each body's wizard: how many DOWN from its first entry lead to Share Order, Protect and Rotate (X, read off the screen)
export const EDIT_BODIES = { E143: [1, 3, 5], E144: [1, 2, 4], E139: [1, 2, 4], E130: [1, 2, 4], E122: [1, 2, 4], E118: [1, 2, 4] };
export const JUMP_BODIES = ['E140', 'E130', 'E133', 'E142'];

async function open() {
  const { loadImage, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '1' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp;
  const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); idle(1200e6); };
  idle(1500e6);
  return { pl, s, lab, cam, idle, press, keys: (...ks) => { for (const k of ks) press(k); }, name: () => lab.state_names.get(lab.state()),
    frame: () => createHash('sha256').update(s.frame('boundary', true)[2]).digest('hex'),
    volume: () => openVolume((lba, n) => s.storage.card.read(lba, n)) };
}
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function editSession() {
  const t = tester(), { ok } = t, { MODEL } = await import('../src/fw/model.mjs');
  const [share, protect, rotate] = EDIT_BODIES[MODEL];
  const { pl, cam, idle, press, keys, name, frame, volume } = await open();
  // the pictures' entries by number: {attr, sha}, and the 8.3 names in the share order's file
  const card = () => {
    const v = volume(), dir = v.list(v.find('DCIM')).find((e) => e.dir && /^1\d\d/.test(e.name)), files = new Map();
    for (const e of v.list(dir)) if (/\.JPG$/.test(e.name)) files.set(Number(e.name.slice(4, 8)), { attr: e.attr, sha: createHash('sha256').update(v.data(e)).digest('hex') });
    const r = v.find('IMGSHARE/RESERVE'), text = r ? Buffer.from(v.data(r)).toString('latin1') : null;
    return { files, shared: text === null ? null : [...text.matchAll(/[A-Z0-9_]{4}(\d{4})JPG/g)].map((m) => Number(m[1])).join(' ') };
  };
  const locked = (c) => [...c.files].filter(([, f]) => f.attr & READ_ONLY).map(([n]) => n).join(' ');
  const wizard = (downs) => { press('ok'); for (let i = 0; i < downs; i++) press('down'); press('ok'); };
  const used = () => pl.stand_ins_in_use().includes('H-PLAYEDIT');
  keys('s1', 's2', 's1', 's2', 'play');
  const c0 = card(), bytes = (c) => [...c.files].every(([n, f]) => f.sha === c0.files.get(n)?.sha) && c.files.size === 2;
  ok(name() === SINGLE && c0.files.size === 2 && locked(c0) === '' && c0.shared === null, `${MODEL}: PLAY ${name()}, ${c0.files.size} pictures, read-only [${locked(c0)}], the share order ${c0.shared}`);
  // Protect; the control without the file call
  wizard(protect);
  const f0 = frame(), apply = cam.play_edit_apply;
  cam.play_edit_apply = () => {};
  press('up');
  ok(name() === WIZARD && locked(card()) === '' && !used(), `${MODEL} control: UP without the lab's file call: ${name()}, read-only [${locked(card())}]`);
  press('up');
  delete cam.play_edit_apply;
  ok(cam.play_edit_apply === apply && frame() === f0, `${MODEL} control: UP again: the screen as before`);
  press('up');
  const c1 = card();
  ok(name() === WIZARD && locked(c1) === '2' && bytes(c1) && frame() !== f0 && used(), `${MODEL}: Protect, UP: ${name()}, read-only [${locked(c1)}] (2), the files' bytes ${bytes(c1) ? 'kept' : 'changed'}, the screen ${frame() === f0 ? 'unchanged' : 'changed'}`);
  press('up');
  ok(locked(card()) === '' && frame() === f0, `${MODEL}: UP again: read-only [${locked(card())}], the screen ${frame() === f0 ? 'as before' : 'changed'}`);
  keys('up', 'ok');
  ok(name() === SINGLE && locked(card()) === '2', `${MODEL}: UP, OK: ${name()}, read-only [${locked(card())}]`);
  press('delete');
  const at = name();
  idle(1500e6);
  ok(at !== WIZARD && name() === SINGLE && cam.erased === 0 && bytes(card()), `${MODEL}: Delete on it: ${at}, then ${name()}, ${cam.erased} erased, ${card().files.size} files`);
  // Share Order, on the other picture
  press('left');
  wizard(share);
  press('up');
  const c2 = card();
  ok(name() === WIZARD && c2.shared === '1' && locked(c2) === '2' && bytes(c2), `${MODEL}: Share Order, UP: ${name()}, IMGSHARE/RESERVE names [${c2.shared}] (1)`);
  press('up');
  ok(card().shared === '', `${MODEL}: UP again: IMGSHARE/RESERVE names [${card().shared}]`);
  press('ok');
  ok(name() === SINGLE, `${MODEL}: OK: ${name()}`);
  // Rotate: refused by its name
  wizard(rotate);
  let refusal = null;
  try { press('up'); } catch (e) { refusal = e.message; }
  ok(/H-PLAYEDIT: synchronous play request 383 \(the wizard's Rotate\)/.test(refusal ?? '') && bytes(card()), `${MODEL}: Rotate, UP: ${refusal === null ? 'no refusal' : refusal.slice(0, 160)}`);
  return { checks: t.checks, bad: t.bad };
}

export async function jumpSession() {
  const t = tester(), { ok } = t, { MODEL } = await import('../src/fw/model.mjs');
  const { cam, press, keys, name, frame } = await open();
  const at = () => (cam.play_cur === null ? null : cam.play_cur + 1);
  // control: neither request answered: the GUI stays in ID_ST_NO_PICTURE until PLAY leaves the playback
  cam.play_can_jump = cam.play_jump = () => {};
  keys('s1', 's2', 'play', 'up', 'right', 'left');
  ok(name() === 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE', `${MODEL} control: 543 and 542 not answered, UP, RIGHT, LEFT: ${name()}`);
  delete cam.play_can_jump; delete cam.play_jump;
  keys('play', 'play', 'up');
  ok(name() === SINGLE && at() === 1, `${MODEL}: one picture, UP: ${name()}, image ${at()}`);
  press('down');
  ok(name() === SINGLE && at() === 1, `${MODEL}: DOWN: ${name()}, image ${at()}`);
  press('play');
  for (let i = 0; i < 11; i++) keys('s1', 's2');
  press('play');
  ok(name() === SINGLE && cam.play_list.length === 12 && at() === 12, `${MODEL}: PLAY: ${name()}, image ${at()} of ${cam.play_list.length}`);
  for (const [key, want] of [['up', 2], ['down', 12], ['left', 11], ['up', 1], ['right', 2], ['right', 3], ['up', 1], ['down', 11], ['down', 12], ['down', 1], ['up', 12]]) {
    const was = at(), f = frame();
    press(key);
    ok(name() === SINGLE && at() === want && frame() !== f, `${MODEL}: ${key.toUpperCase()} at image ${was}: ${name()}, image ${at()} (${want} expected), the screen ${frame() === f ? 'unchanged' : 'changed'}`);
  }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs');
  let failed = false;
  for (const [what, run, bodies] of [['the wizard\'s Protect, Share Order and Rotate', editSession, Object.keys(EDIT_BODIES)], ['the ten-frame jump', jumpSession, JUMP_BODIES]]) {
    if (!bodies.includes(MODEL)) continue;
    const r = await run();
    console.log(`${what}: ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
    for (const b of r.bad) console.log(`  ${b}`);
    failed ||= r.bad.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
