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
//                    restart's record carries position 1. E143 (bin/test.mjs's process): the switch is not wired, and
//                    an input for it is refused with the reason. Controls: without the control (before 2026-11-14) the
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
  pl.open_session();
  s().idle_slice(s().lab.lab_time() + 1500e6);
  ok(s().status().still_movie === 0 && s().get(MOVIE) === 1 && s().get(ACTION_DIAL) === 2,
    `a blank store started at 0 (S&Q): position ${s().status().still_movie}, 44 ${s().get(MOVIE)}, 2188 ${s().get(ACTION_DIAL)}; want 1 and 2`);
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
  pl.control({ type: 'control', op: 'restart' });
  s().idle_slice(s().lab.lab_time() + 1500e6);
  ok(s().status().still_movie === 2 && !('carried' in s().status()) && s().get(MOVIE) === 0 && s().get(ACTION_DIAL) === 0,
    `control: a restart after the off: position ${s().status().still_movie}, carried ${JSON.stringify(s().status().carried)}, 44 ${s().get(MOVIE)}, 2188 ${s().get(ACTION_DIAL)}`);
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
