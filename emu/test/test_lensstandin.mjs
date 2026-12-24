// The stand-in lens where the lens runs natively by default (OM_EMU_LENS=stand-in on E143, E146 and E147;
// src/lab/take.mjs LENS_COMMANDS, src/lab/camapp.mjs LENS_LOCK; docs/hle-gaps/4.4.md 4.4.14):
//   lensstandinSession  (firmware, the body of OM_EMU_MODEL) with S-LENS and the native TAKE route: the session opens
//                       (TAKE_FUNC_CP's camera-on to LENS_EXEC answered with LENS_MAIN's reply), S1 focuses and S2 puts
//                       a JPEG on the card, playback shows it and MENU opens the menu; a command to LENS_EXEC that is no
//                       camera-on or -off is refused by its name; the scene's focus distance is in the lens record at
//                       +0x0c and in the state block at +8 in mm, and on E143 the driver's distance getter (0x502bc49f)
//                       answers it (4.4.9's rule). Two negative controls: without the reply (the mutant no-lensexec)
//                       the open stops at the request, and without the lens lock halfword (no-lenslock) S1 and S2 leave
//                       no file
//   node emu/test/test_lensstandin.mjs             (OM_EMU_MODEL=E146 or E147: another body)
const J = JSON.stringify;
const STATE_E143 = 0xA32CA5F4, RECORD_E143 = 0xA32CAA8C, FOCUS_AT = 8, RECORD_FOCUS = 0x0C, DISTANCE = { E143: 0x502BC49F };
const SHOOTING = '0x0108', PLAY_IMAGE = '0x0508', MENU = '0x0b02', PICTURE = 'DCIM/100OMSYS/P1010001.JPG';

async function run(mutant, whole) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, lens: 'stand-in' });
  const r = { gui: {} };
  try {
    pl.open_session();
    if (pl.phase !== 'running') throw new Error(`the open: ${pl.phase} ${pl.error?.message ?? ''}`);
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, way) => { s.key(k, way); ca.pump(); };
    const tap = (k) => { key(k, 'down'); idle(150); key(k, 'up'); idle(1500); };
    const files = () => {
      const v = openVolume((lba, n) => s.storage.card.read(lba, n)), out = [];
      const walk = (d, at) => { for (const e of v.list(d)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster, `${at}${e.name}/`); else out.push([`${at}${e.name}`, e.size]); } };
      walk(undefined, '');
      return out;
    };
    r.opened = true;
    r.stand_ins = pl.stand_ins_in_use().filter((x) => /^(S-LENS|S-LENSMCU|H-LENSON)$/.test(x));
    idle(1500);
    r.gui.open = s.status().gui;
    if (whole) {
      r.focus = [];
      for (const focus_m of [3, 10000]) {
        pl.run_input({ type: 'scene', change: { liveview: true, focus_m } });
        ca.expose();                                       // S-EXPOSE after the input (Player._apply)
        const rec = lab.sim.u32(A(RECORD_E143)) >>> 0;
        r.focus.push([lab.sim.u32(rec + RECORD_FOCUS) >>> 0, lab.sim.u32(A(STATE_E143) + FOCUS_AT) >>> 0,
          ...(DISTANCE[MODEL] ? [lab.call(DISTANCE[MODEL], null, null, null, 200000).d0 >>> 0] : [])]);
      }
    }
    key('s1', 'down'); idle(600);
    key('s2', 'down'); idle(700);
    key('s2', 'up'); key('s1', 'up'); idle(2500);
    r.files = files();
    if (whole) {
      tap('play'); r.gui.play = s.status().gui;
      tap('play'); r.gui.back = s.status().gui;
      tap('menu'); r.gui.menu = s.status().gui;
      try { ca.take.lens_exec(null, {}, 'TAKE_FUNC_CP', [0, 1, 6, 0], 0, 0); r.other = 'taken'; } catch (e) { r.other = e.message.slice(0, 200); }
      r.requests = ca.take.requests.filter((q) => q.name === 'LENS_EXEC').map((q) => [q.task, q.command, q.token]);
    }
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function lensstandinSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = await run(undefined, true), noReply = await run('no-lensexec', false), noLock = await run('no-lenslock', false);
  ok(!r.error && r.opened && J(r.stand_ins) === '["S-LENS"]' && r.gui.open === SHOOTING, `${MODEL}: the session opens on S-LENS at the shooting screen: ${r.error ?? J([r.stand_ins, r.gui])}`);
  ok(J(r.requests) === '[["TAKE_FUNC_CP",1,1]]', `${MODEL}: TAKE_FUNC_CP's camera-on is the one request to LENS_EXEC: ${J(r.requests)}`);
  ok(r.files?.some(([n, size]) => n === PICTURE && size > 10000), `${MODEL}: S1 and S2 put ${PICTURE} on the card: ${J(r.files)}`);
  ok(r.gui.play === PLAY_IMAGE && r.gui.back === SHOOTING && r.gui.menu === MENU, `${MODEL}: playback shows the picture, and MENU opens the menu: ${J(r.gui)}`);
  ok(/LENS_EXEC command 6 .*not a camera-on or camera-off/.test(r.other ?? ''), `${MODEL}: another command to LENS_EXEC is refused by name: ${r.other}`);
  const want = [3000, 10000000].map((mm) => Array(DISTANCE[MODEL] ? 3 : 2).fill(mm));
  ok(J(r.focus) === J(want), `${MODEL}: the scene's focus distance in the lens record, the state block${DISTANCE[MODEL] ? ' and the driver\'s getter' : ''}: ${J(r.focus)}`);
  ok(!noReply.opened && /LENS_EXEC.*not a queue the probe knows/.test(noReply.error ?? ''), `${MODEL}, the mutant no-lensexec: the open stops at TAKE_FUNC_CP's request: ${noReply.error ?? 'opened'}`);
  ok(!noLock.error && noLock.gui.open === SHOOTING && noLock.files.length === 0, `${MODEL}, the mutant no-lenslock: S1 and S2 leave no file: ${noLock.error ?? J(noLock.files)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await lensstandinSession();
  console.log(`the stand-in lens on the native TAKE route: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
