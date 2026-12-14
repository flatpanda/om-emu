// The OM-3's still / movie switch as a player input (src/lab/play.mjs still_movie: UI_IN's position switch 0x1909), in
// play on the process's model:
//   smswitchSession  E147 (bin/test.mjs runs it in a child with OM_EMU_MODEL=E147): the switch wired with three
//                    positions and its labels, the firmware's API_ACTION_DIAL names (src/fw/models.mjs still_movie),
//                    /api/controls' row; the firmware's name table read in the running image (1 STILL, 2 MOVIE, 3 SQ)
//                    and its level map (the identity on 1..3), so position k (UI_IN level 3 - k) is SQ, MOVIE, STILL;
//                    the session starts at position 2 (switch_idle), where the application's movie mode, setting 44,
//                    and MODE_ACTION_DIAL, 2188, read 0; moved by the Player's inputs ({type: switch, value}) 44 reads 1
//                    at positions 1 and 0 and 0 again at 2, and 2188 reads 1, 2 and 0 (the level less one: what tells
//                    S&Q from movie); a step and a key press move it on, wrapping; a position past the last is refused;
//                    a blank store started at position 0 starts with 44 1 and 2188 2 (the start sets both from the
//                    switch; at 2 both read 0, the control above); moved to 1 on the kept
//                    state (S-NVRAM), the power lever off and the camera powered on again, the new session starts at 1
//                    (44 reads 1) with the
//                    position carried, a Player opened on the positions that off left starts there too and logs them,
//                    and a restart is a fresh start at 2 with nothing carried and 44 back at 0 (the start's, over the 1
//                    the kept store holds); a carried record with still_movie is taken by
//                    --replay's reader; through bin/session.mjs, 'switch:still_movie=1', power:off and restart: the
//                    restart's record carries position 1. The start's switch condition (docs/hle-gaps/4.1.md
//                    4.1.47): canChangeExposeModeDuringRecording's code, the names of its getters and the S&Q quality
//                    reader's set selection in the image; at the blank store's start at 0 getExposeMode 9 and
//                    isMediaWriting 0 take the live values over the stored, 0x5106f995 calls the HFW API at vt+312 and
//                    the HFW task's 0x503cf4dd path writes 44 = 1, and 2237 = 4 selects SET4 (60 recorded, 30 played);
//                    at the kept store's restart at 2 (stored movie, live stills) getExposeMode 5 leaves isMediaWriting
//                    alone to decide, and its 0 takes the live ones (44 written 0). E143 (bin/test.mjs's process): the
//                    switch is not wired, and an input for it is refused with the reason. Controls: without the control (before 2026-11-14) the
//                    input was refused as an unknown id and every E147 check here failed (X, by hand)
//   node emu/test/test_smswitch.mjs              (OM_EMU_MODEL=E147 for the OM-3)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const EMU = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MOVIE = 44;                                // the application's movie mode (src/fw/models.mjs switch_idle)
const ACTION_DIAL = 2188;                        // MODE_ACTION_DIAL: the switch's API value less one (0 still, 1 movie, 2 S&Q)
// E147's API_ACTION_DIAL name table (run-time; {u32 value, char *name} rows from UNKNOWN to the 255 ' no define' row,
// copied by the sdk api command at 0x50b1b980) and the application's level map for the switch (0x50ace832's table:
// {level, value} rows ending at 0), docs/hle-gaps/4.1.md 4.1.46
const ACTION_NAMES = 0x60e303b8, ACTION_LEVELS = 0x60de9110;
// E147's start and its switch condition (docs/hle-gaps/4.1.md 4.1.47; disassembly notation, strings run-time):
// SubAppMdlShootingCmn's canChangeExposeModeDuringRecording 0x510721b9, its getExposeMode answer (vt+124) at
// 0x510721d0 and its isMediaWriting answer (0x5106484a) at 0x510721e8; the start's return from it at 0x5109e1d2 (the
// stored [code, dial, value] at sp+12..20, the live code in d2 and [dial, value] at sp+24, 28), its call of
// 0x5106f995 at 0x5109e1f1, that one's HFW call through vt+312 at 0x5106faa5 (returning at 0x5106faa7); the setter
// 0x503f835f(id, value), and the HFW task's frames 0x503cf56f (in 0x503cf4dd) and 0x50ac90f0 (in 0x50ac90d7)
const SM = {
  can: 0x510721b9, expose: 0x510721d0, writing: 0x510721e8, startAns: 0x5109e1d2, apply: 0x5109e1f1,
  hfw: 0x5106faa5, hfwRet: 0x5106faa7, hfwFn: 0x50b69756, set: 0x503f835f, modeFrame: 0x503cf56f, taskFrame: 0x50ac90f0,
  logFmt: 0x612ff79d, nameExpose: 0x612fee34, nameWriting: 0x612f59c9, nameDial: 0x612fce2a,
};

export async function smswitchSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player, replayCarried } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { BY_ID, Tables } = await import('../src/lab/play.mjs');
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const rom = loadImage();
  const env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = (more = {}, envMore = {}) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...more }, { ...env, ...envMore });
    pl.open_session();
    pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
    return pl;
  };
  const throwsLike = (f, re) => { try { f(); return null; } catch (e) { return re.test(e.message) ? true : e.message; } };
  if (MODEL === 'E143') {
    const pl = open(), c = BY_ID.get('still_movie');
    ok(c.status === 'not-wired' && /0x1909 is not in E143's UI_IN tables/.test(c.reason), `E143: the switch is not wired: ${c.status} ${c.reason}`);
    ok(throwsLike(() => pl.run_input({ type: 'switch', id: 'still_movie', value: 0 }), /Still \/ movie switch: not wired/) === true, 'E143: an input refused with the reason');
    ok(!('still_movie' in pl.session.status()) && !('still_movie' in pl.session.positions()), 'E143: neither the status nor the carried positions name it');
    pl.close_session();
    return { checks, bad };
  }
  // each start's switch condition and the 44 its mode call writes, watched from the lab's creation (4.1.47)
  const { PlaySession } = await import('../src/lab/play.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const starts = [], seen = {}, ownCreated = PlaySession.prototype.lab_created;
  let inHfw = null;
  PlaySession.prototype.lab_created = function (lab) {
    ownCreated.call(this, lab);
    const u = (a) => lab.sim.u32(a);
    lab.observe(SM.expose, (l, r) => { seen.expose = r.d0; }, 'obs-test smswitch getExposeMode');
    lab.observe(SM.writing, (l, r) => { seen.writing = r.d0; }, 'obs-test smswitch isMediaWriting');
    lab.observe(SM.startAns, (l, r) => {
      starts.push({ expose: seen.expose, writing: seen.writing, can: r.d0, stored: [u(r.sp + 12), u(r.sp + 16), u(r.sp + 20)], live: [r.d2, u(r.sp + 24), u(r.sp + 28)], w44: [] });
    }, 'obs-test smswitch start');
    lab.observe(SM.apply, (l, r) => { const st = starts.at(-1); if (st) st.apply = [r.d0, r.d1, u(r.sp + 4)]; }, 'obs-test smswitch apply');
    lab.observe(SM.hfw, (l, r) => { inHfw = starts.at(-1) ?? null; if (inHfw) inHfw.hfw = [r.a2 >>> 0, r.d0]; }, 'obs-test smswitch vt+312');
    lab.observe(SM.hfwRet, () => { inHfw = null; }, 'obs-test smswitch vt+312 return');
    lab.observe(SM.set, (l, r) => {
      if ((r.d0 & 0xFFFF) !== MOVIE || !inHfw) return;
      const stack = new Set(Array.from({ length: 400 }, (_, i) => u(r.sp + 4 * i)));
      inHfw.w44.push({ value: r.d1 & 0xFFFF, mode: stack.has(runtime(SM.modeFrame)), task: stack.has(runtime(SM.taskFrame)) });
    }, 'obs-test smswitch setter');
  };
  let pl = open();
  const s = () => pl.session;
  const c = BY_ID.get('still_movie');
  ok(c.status === 'wired' && c.positions?.length === 3 && c.labels.join() === 'S&Q,movie,stills', `${MODEL}: the switch wired with three positions: ${c.status} ${JSON.stringify(c.positions)} ${c.labels}`);
  const doc = new PlayApi(pl, { tables: Tables.of(rom) }).get({ headers: {} }, '/api/controls', {});
  const row = JSON.parse(new TextDecoder().decode(doc.body)).find((r) => r.id === 'still_movie');
  ok(row?.status === 'wired' && row.uiin?.code === '0x1909' && row.labels?.length === 3, `/api/controls' row: ${JSON.stringify(row).slice(0, 300)}`);
  // the firmware's names for the switch's values and the level each position gives (UI_IN: 3, 2, 1 for 0..2)
  const sim = s().lab.sim, cstr = (a) => { const b = sim.read(a, 16); let t = ''; for (const x of b) { if (!x) break; t += String.fromCharCode(x); } return t; };
  const names = new Map();
  for (let i = 0; i < 5; i++) names.set(sim.u32(ACTION_NAMES + 8 * i), cstr(sim.u32(ACTION_NAMES + 8 * i + 4)));
  const levels = [0, 1, 2].map((i) => [sim.u32(ACTION_LEVELS + 8 * i), sim.u32(ACTION_LEVELS + 8 * i + 4)]);
  ok(names.get(1) === 'STILL' && names.get(2) === 'MOVIE' && names.get(3) === 'SQ' && names.get(0) === 'UNKNOWN' && levels.every(([l, v], i) => l === i + 1 && v === i + 1),
    `the firmware's API_ACTION_DIAL names ${JSON.stringify([...names])} and level map ${JSON.stringify(levels)}: 1 STILL, 2 MOVIE, 3 SQ, the levels taken as they are`);
  ok(['SQ', 'MOVIE', 'STILL'].every((n, k) => names.get(3 - k) === n && c.labels[k] === { SQ: 'S&Q', MOVIE: 'movie', STILL: 'stills' }[n]),
    `the labels follow the names at the levels 3 - k: ${c.labels}`);
  // the start's switch condition as the running image holds it (D): the API names its three getters log, the 9..12
  // test of getExposeMode's answer, the start's and the move's calls of it (a 0 keeps the stored values at the start,
  // skips the move's apply), 0x5106f995's HFW call through vt+312; and the S&Q reader's set selection (2237 = 4, 9,
  // 10 take the REC_FRAME_RATE 2244, 2245, 2246, each tested against 100)
  const h8 = (a) => '0x' + (a >>> 0).toString(16).padStart(8, '0');
  const cstrN = (a) => { let t = ''; for (const x of sim.read(a, 64)) { if (!x) break; t += String.fromCharCode(x); } return t; };
  const hex = (a, n) => [...sim.read(runtime(a), n)].map((x) => x.toString(16).padStart(2, '0')).join(' ');
  const code = {
    [SM.expose]: ['a0 09 c8 0e a0 0a c8 0a a0 0b c8 06 a0 0c c9 03', 16],
    0x5109e1cb: ['dd ee 3f fd ff c0 10 a0 00 c9 0c', 11], 0x510700fb: ['cd be 20 c0 10 a0 00 c9 05 82 ca 58', 12],
    0x5106fa9f: ['fa 2a 38 01 f1 dc f0 f2', 8],
    0x503d8851: ['af 04', 2], 0x503d8866: ['2c c4 08', 3], 0x503d887b: ['af 09', 2], 0x503d8890: ['2c c5 08', 3],
    0x503d88a4: ['af 0a', 2], 0x503d88b4: ['2f c6 08', 3], 0x503d885b: ['af 64', 2],
  };
  const codeBad = Object.entries(code).filter(([a, [want, n]]) => hex(+a, n) !== want).map(([a]) => h8(+a));
  ok(codeBad.length === 0 && cstrN(SM.logFmt).startsWith('canChangeExposeModeDuringRecording') && cstrN(SM.nameExpose) === 'getExposeMode'
    && cstrN(SM.nameWriting) === 'isMediaWriting' && cstrN(SM.nameDial) === 'getModeDialState',
    `the switch condition's code and names in the image: bytes differ at ${codeBad}; '${cstrN(SM.logFmt)}', '${cstrN(SM.nameExpose)}', '${cstrN(SM.nameWriting)}', '${cstrN(SM.nameDial)}'`);
  const startAt = s().positions();
  let st = s().status();
  ok(st.still_movie === 2 && st.still_movie_positions?.[2] === 'stills' && s().get(MOVIE) === 0 && s().get(ACTION_DIAL) === 0, `the start: position ${st.still_movie}, setting 44 ${s().get(MOVIE)}, 2188 ${s().get(ACTION_DIAL)}`);
  const turn = (inp) => {
    const rec = pl.run_input(inp);
    s().camapp.pump(); s().idle_slice(s().lab.lab_time() + 1000e6);
    return rec;
  };
  for (const [k, want, action] of [[1, 1, 1], [0, 1, 2], [2, 0, 0]]) {
    const rec = turn({ type: 'switch', id: 'still_movie', value: k });
    st = s().status();
    ok(s().get(ACTION_DIAL) === action, `position ${k} (${c.labels[k]}): setting 2188 ${s().get(ACTION_DIAL)}, want ${action}`);
    ok(s().get(MOVIE) === want && st.still_movie === k && rec?.position?.label === c.labels[k] && rec?.uiin?.some((x) => x.code === '0x02021909'),
      `position ${k} (${c.labels[k]}): setting 44 ${s().get(MOVIE)}, want ${want}; status ${st.still_movie}; record ${JSON.stringify(rec?.position)} ${JSON.stringify(rec?.uiin)}`);
  }
  turn({ type: 'switch', id: 'still_movie', step: -1 });
  ok(s().posswitch_at.get('still_movie') === 1 && s().get(MOVIE) === 1, `a step of -1 from 2: position ${s().posswitch_at.get('still_movie')}, 44 ${s().get(MOVIE)}`);
  turn({ type: 'key', id: 'still_movie', action: 'down' }); turn({ type: 'key', id: 'still_movie', action: 'up' });
  ok(s().posswitch_at.get('still_movie') === 2 && s().get(MOVIE) === 0 && s().cdial_index === 1, `a key press (1 -> 2), the creative dial left at 1: position ${s().posswitch_at.get('still_movie')}, 44 ${s().get(MOVIE)}, dial ${s().cdial_index}`);
  ok(throwsLike(() => pl.run_input({ type: 'switch', id: 'still_movie', value: 3 }), /Still \/ movie switch position 3: 0\.\.2/) === true, 'control: position 3 refused');
  pl.close_session();
  // a blank store started with the switch at 0 (a Player opened on carried positions, as bin/session.mjs's restart):
  // the camera's start reads the switch and sets 44 and 2188 from it (0x5109e0..: 0x5106f995 with the mode code 5 and
  // the API value 3), where the store's own values are 0 (the start at 2 above)
  pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.off_positions = { ...startAt, still_movie: 0 };
  let n0 = starts.length;
  pl.open_session();
  s().idle_slice(s().lab.lab_time() + 1500e6);
  ok(s().status().still_movie === 0 && s().get(MOVIE) === 1 && s().get(ACTION_DIAL) === 2,
    `a blank store started at 0 (S&Q): position ${s().status().still_movie}, 44 ${s().get(MOVIE)}, 2188 ${s().get(ACTION_DIAL)}; want 1 and 2`);
  // its switch condition (4.1.47, X): getExposeMode 9 (P, the blank store's mode), isMediaWriting 0, so the start
  // takes the live [MOVIE 5, P 9, SQ 3] over the stored [9, 9, 1]; 0x5106f995 passes the code 5 to the HFW API at
  // vt+312 (0x50b69756), during which the HFW task writes 44 = 1 through the setter under 0x503cf4dd's frame
  let st0 = starts.slice(n0);
  ok(st0.length === 1 && st0[0].expose === 9 && st0[0].writing === 0 && st0[0].can === 1 && st0[0].stored.join() === '9,9,1' && st0[0].live.join() === '5,9,3'
    && st0[0].apply?.join() === '5,9,3' && st0[0].hfw?.[0] === runtime(SM.hfwFn) && st0[0].hfw?.[1] === 5,
    `the S&Q start's condition: ${JSON.stringify(st0)}`);
  ok(st0[0]?.w44.length === 1 && st0[0].w44[0].value === 1 && st0[0].w44[0].mode && st0[0].w44[0].task,
    `the S&Q start's 44 written by the HFW task's 0x503cf4dd path: ${JSON.stringify(st0[0]?.w44)}`);
  // the S&Q quality sets (D above; X the blank store's values): 2237 = 4 selects SET4, which MODE_IMAGE_QUALITY_MOVIE
  // (695) and its menu value (696) then read; SET4, 5, 6 record at 60, 120, 15 and play at 30, 60, 30 (speeds 50,
  // 50, 200)
  const q = Object.fromEntries([695, 696, 2237, 2244, 2245, 2246, 725, 2242, 2243, 733, 2247, 2248].map((id) => [id, s().get(id)]));
  ok(q[2237] === 4 && q[695] === 4 && q[696] === 4 && [q[2244], q[2245], q[2246]].join() === '60,120,15' && [q[725], q[2242], q[2243]].join() === '30,60,30'
    && [q[733], q[2247], q[2248]].join() === '50,50,200', `the S&Q start's movie quality: ${JSON.stringify(q)}`);
  pl.close_session();
  // the power lever off and on, on the kept state (S-NVRAM, as the camera): the switch stays at 1 while the camera is
  // off, so the next start is in movie mode
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-smswitch-' + process.pid);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const { fileNvram } = await import('../host/nvram.mjs');
  const kept = { nvram: fileNvram(path.join(tmp, 'nv.json')) };
  pl = open({}, kept);
  turn({ type: 'switch', id: 'still_movie', value: 1 });
  pl.power('off');
  const left = pl.off_positions;
  pl.control({ type: 'control', op: 'power', value: 1 });
  s().idle_slice(s().lab.lab_time() + 1500e6);
  st = s().status();
  ok(left?.still_movie === 1 && st.still_movie === 1 && s().get(MOVIE) === 1 && st.carried?.still_movie === 1,
    `moved to 1, power off and on: left ${JSON.stringify(left)}, position ${st.still_movie}, 44 ${s().get(MOVIE)}, carried ${JSON.stringify(st.carried)}`);
  // control: a restart is a fresh start, the switch at position 2 and nothing carried; the kept store holds the 44 the
  // off saved (1) and the start sets it from the switch again, 0 (a restart moving the switch back is the lab's, a
  // camera's battery pull does not)
  pl.power('off');
  n0 = starts.length;
  pl.control({ type: 'control', op: 'restart' });
  s().idle_slice(s().lab.lab_time() + 1500e6);
  ok(s().status().still_movie === 2 && !('carried' in s().status()) && s().get(MOVIE) === 0 && s().get(ACTION_DIAL) === 0,
    `control: a restart after the off: position ${s().status().still_movie}, carried ${JSON.stringify(s().status().carried)}, 44 ${s().get(MOVIE)}, 2188 ${s().get(ACTION_DIAL)}`);
  // the start where the stored values differ from the live (4.1.47, X): stored [MOVIE 5, P 9, MOVIE 2] from the off,
  // live [9, 9, STILL 1]. getExposeMode answers 5, outside 9..12, so isMediaWriting alone decides; it answers 0 and the
  // live ones are taken (a 0 from the condition would have applied [5, 9, 2]: 44 1, 2188 1)
  st0 = starts.slice(n0);
  ok(st0.length === 1 && st0[0].expose === 5 && st0[0].writing === 0 && st0[0].can === 1 && st0[0].stored.join() === '5,9,2' && st0[0].live.join() === '9,9,1'
    && st0[0].apply?.join() === '9,9,1' && st0[0].w44.length === 1 && st0[0].w44[0].value === 0 && st0[0].w44[0].mode && st0[0].w44[0].task,
    `the kept store's restart at 2: the condition ${JSON.stringify(st0)}`);
  pl.close_session();
  // a Player per power-on (bin/session.mjs's restart): the next one opened on the positions the off left, its log
  // recording them; --replay's reader takes a carried record that names the switch
  const files = new Map();
  const sink = (name, text) => files.set(name, (name.endsWith('.jsonl') ? files.get(name) ?? '' : '') + text);
  const p2 = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, { ...env, ...kept, logSink: sink });
  p2.off_positions = left;
  p2.open_session();
  p2.session.idle_slice(p2.session.lab.lab_time() + 1500e6);
  const second = [p2.session.status().still_movie, p2.session.get(MOVIE)];
  p2.close_session();
  p2.write_log();
  const logged = JSON.parse(files.get('session.json') ?? '{}');
  ok(second.join() === '1,1' && logged.carried?.still_movie === 1, `the second Player: position ${second[0]}, 44 ${second[1]}; session.json carried ${JSON.stringify(logged.carried)}`);
  const rc = replayCarried('s.json', JSON.stringify({ carried: { mode_dial: 2, creative_dial: 1, still_movie: 1 } }), null);
  ok(rc?.still_movie === 1 && throwsLike(() => replayCarried('s.json', JSON.stringify({ carried: { mode_dial: 2, still_movie: '1' } }), null), /integers/) === true,
    `--replay's reader: ${JSON.stringify(rc)}; a malformed one refused`);
  // through bin/session.mjs: the switch token, the power lever off and the restart's carried positions
  const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', 'E147', '--nvram', path.join(tmp, 'nv2.json'), 'wait:1500', 'switch:still_movie=1', 'power:off', 'restart', 'wait:500'], { encoding: 'utf8', timeout: 600000 });
  const recs = (r.stdout ?? '').trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
  const restart = recs.find((x) => x.token === 'restart') ?? {};
  ok(r.status === 0 && restart.carried?.still_movie === 1, `bin/session.mjs switch:still_movie=1, power:off, restart: rc ${r.status}, carried ${JSON.stringify(restart.carried)} ${(r.stderr ?? '').slice(-300)}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  PlaySession.prototype.lab_created = ownCreated;
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fs.mkdirSync(path.join(EMU, 'out'), { recursive: true });
  const r = await smswitchSession();
  const { MODEL } = await import('../src/fw/model.mjs');
  console.log(`still / movie switch (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
