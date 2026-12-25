// K-CHGTASK: DISPLAY_CHANGE as a kernel task (src/lab/disptask.mjs ChangeTask; docs/hle-gaps/4.1.md 4.1.54), on the bodies
// with the static task (E143, E146, E147):
//   chgtaskSession   the process's model, on lab time: a start on the TFT and one on the EVF, the eye sensor both ways, LV
//                    twice with no wait between them, and with --hdmi on the plug and the unplug; and LV twice and the
//                    eye both ways under camapp 1, whose switch is the lab's own OPEN (live_switch). Each run with the
//                    task and with the stand-in (the mutant change-standin, the default until 2026-12-24):
//                    the frame at rest after each input, the display opened and the errlog's codes are the stand-in's;
//                    every message posted was taken by the task from its queue and finished, the loop never ran on a
//                    harness stack and drain_display_change had nothing to run; the panel left is in state 2, the one
//                    shown in state 1. The second LV waits for the first one's close: its message is
//                    taken after the close before it has ended.
//                    Controls: with the stand-in the panel left stays in state 1 and the switches' messages are left
//                    over (not under camapp 1, where the lab's OPEN ran them); a post dropped on its way leaves the same state and a message not taken; with the DISPLAY
//                    task's sleeps on the lab clock while a message is open the second LV's wait for the close runs
//                    out with the firmware's errlog 0x37004103 (0x501c74a4's 50 polls, D) and the switch fails: on
//                    the errlog, or on E147 before its end where both tasks then wait for a frame of the TFT.
//   node emu/test/test_chgtask.mjs                 (OM_EMU_MODEL=E146 or E147 for those bodies)
import { fileURLToPath } from 'node:url';
import { createHash as nodeHash } from 'node:crypto';

// the panels' state bytes (1 shown, 2 standby, 0 off, the names I; D: E143's getters 0x501d8eb3, 0x501c6d5e): TFT, EVF
const STATE = { E143: [0x62A3EB11, 0x62A3543B], E146: [0x62A69A95, 0x62A601D6], E147: [0x62A677F9, 0x62A5E14A] };
const POLL_TIMEOUT = 0x37004103;

export async function chgtaskSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { DisplayTask } = await import('../src/lab/disptask.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const D = await import('../src/lab/display.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const sha = (px) => nodeHash('sha256').update(Uint32Array.from(px)).digest('hex').slice(0, 16);

  // one session: the inputs, and after each (and REST ms; 'lv!': no wait) what the lab shows
  const REST = 1000;
  const run = (inputs, more = {}, setup = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, time: 'lab', ...more }, env);
    pl.open_session();
    try {
      const s = pl.session, lab = s.lab, runs = [], tm = lab.task_message;
      lab.task_message = function (loop, ...rest) { if (loop === D.CHANGE_LOOP) runs.push(rest[2]); return tm.call(this, loop, ...rest); };
      const idle = (ms) => { for (const to = lab.lab_time() + ms * 1e6; lab.lab_time() < to;) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const [tft, evf] = STATE[MODEL], at = {};
      idle(4000);
      const n0 = lab.kernel.errors.length;
      setup?.(lab);
      const look = (k) => {
        const [w, h, px] = s.frame('boundary', true);
        at[k] = { device: s.device, size: `${w}x${h}`, frame: sha(px), opened: '0x' + (lab.sim.u32(D.OPENED_WORD) >>> 0).toString(16), state: [tft, evf].map((a) => lab.sim.read(a, 1)[0]) };
      };
      look('start');
      inputs.forEach((x, i) => {
        const k = x.replace('!', '');
        if (k === 'plug' || k === 'unplug') pl.run_input({ type: 'hdmi', action: k });
        else if (k === 'lv') s.display_input('lv');
        else s.display_input('eye', +k.slice(4));
        if (!x.endsWith('!')) { idle(REST); look(`${i} ${k}`); }
      });
      const c = lab.change_task;
      return { at, errs: [...new Set(lab.kernel.errors.slice(n0).map(([x]) => x >>> 0))].sort((a, b) => a - b), used: pl.stand_ins_in_use(), runs, left: lab.change_msgs.length,
        task: c ? { ...c.doc(), list: c.taken.map((x) => ({ ...x })), sleeps: lab.display_task.sleeps } : null };
    } finally { pl.close_session(); }
  };
  const shows = (r) => JSON.stringify(Object.entries(r.at).map(([k, x]) => [k, x.device, x.size, x.frame, x.opened]));
  const states = (r) => Object.entries(r.at).map(([k, x]) => `${k} ${x.device} ${x.state.join('/')}`).join(', ');
  // the panel shown is on and the other one off or closed, at every look
  const closed = (r) => Object.values(r.at).every((x) => (x.device === 'tft' ? x.state[0] === 1 && x.state[1] === 2 : x.state[1] === 1 && x.state[0] === 2));
  const all_taken = (r) => r.task !== null && r.task.posted === r.task.taken && r.task.waiting && r.task.list.every((x) => x.end !== null);
  const list = (r) => r.task.list.map((x) => `${x.cmd} ${(x.at / 1e6).toFixed(1)}..${x.end === null ? '?' : (x.end / 1e6).toFixed(1)}`).join(', ');
  const thrown = (f) => { try { return f(); } catch (e) { bad.push(e.message.split('\n')[0].slice(0, 500)); checks++; return null; } };

  const cases = [['the TFT start', ['eye:1', 'eye:0', 'lv!', 'lv', 'plug', 'unplug'], { hdmi: 'on' }, [4, 1, 2, 1, 2, 4]],
    ['the EVF start', ['eye:0', 'eye:1'], { device: 'evf' }, [3, 2, 1]],
    ['camapp 1', ['lv!', 'lv', 'eye:1', 'eye:0'], { camapp: '1' }, [4, 1, 2, 1, 2]]];
  const kept = {};
  for (const [name, inputs, more, cmds] of cases) {
    const tag = `${MODEL}, ${name}`;
    const task = thrown(() => run(inputs, more)), stand = thrown(() => run(inputs, { ...more, x_mutant: 'change-standin' }));
    if (!task || !stand) continue;
    kept[name] = task;
    ok(shows(task) === shows(stand), `${tag}: the stand-in's frames and displays: ${shows(task)} vs ${shows(stand)}`);
    ok(new Set(Object.values(task.at).map((x) => x.frame)).size >= 2 && JSON.stringify(task.errs) === JSON.stringify(stand.errs), `${tag}: the stand-in's errlog codes: ${task.errs.map((x) => x.toString(16))} vs ${stand.errs.map((x) => x.toString(16))}`);
    ok(all_taken(task) && JSON.stringify(task.task.list.map((x) => x.cmd)) === JSON.stringify(cmds) && !task.runs.length && task.left === 0,
      `${tag}: the CHANGE task took and finished every message, ${JSON.stringify(cmds)}: ${task.task.posted} posted, ${list(task)}; harness runs ${JSON.stringify(task.runs)}, ${task.left} left`);
    ok(closed(task), `${tag}: the panel left is off, the one shown on: ${states(task)}`);
    ok(task.used.includes('K-CHGTASK') && !stand.used.includes('K-CHGTASK') && (task.task.vsync_waits > 0 || more.camapp === '1'), `${tag}: K-CHGTASK in use, its vsync waits in the kernel (${task.task.vsync_waits})`);
    if (more.camapp === '1') ok(stand.task === null && closed(stand) && stand.left === 0 && stand.runs.length === cmds.length - 1, `${tag}, the stand-in ran each switch's message in the lab's OPEN: ${stand.runs.length} runs, ${stand.left} left, ${states(stand)}`);
    else ok(stand.task === null && !closed(stand) && stand.left === cmds.length - 1, `${tag}, control, the stand-in: a panel left stays on (${states(stand)}) and ${stand.left} messages are left over`);
  }
  // LV twice: the second change's message is taken only after the first one's close has ended (messages 3 and 4)
  const lv = kept['the TFT start']?.task;
  if (lv) ok(lv.list[4].at >= lv.list[3].end && lv.list[4].at - lv.list[3].at > 200e6 && lv.sleeps > 0, `${MODEL}: the second LV waits for the first one's close: ${list({ task: lv })}`);

  // control: a post dropped on its way to the queue
  {
    const drop = (lab) => {
      const own = lab._olyqewr;
      lab._olyqewr = function (hle, r) {
        if ((r.d0 & 0xFFFF) === this._queue(D.CHANGE_QUEUE)) { this.change_task.post(); hle.finish(r, { d0: 0 }); return; }
        own.call(this, hle, r);
      };
    };
    const r = thrown(() => run(['eye:1'], {}, drop));
    if (r) ok(!all_taken(r) && !closed(r) && r.task.posted === 2 && r.task.taken === 1, `${MODEL}, control, the post dropped: ${r.task.posted} posted, ${r.task.taken} taken, ${states(r)}`);
  }
  // control: the DISPLAY task's sleeps on the lab clock while a message is open
  {
    const own = DisplayTask.prototype.sleeps_natively;
    DisplayTask.prototype.sleeps_natively = () => false;
    try {
      let err = null, lab = null;
      try { run(['lv!', 'lv'], {}, (l) => { lab = l; }); } catch (e) { err = e.message.split('\n')[0]; }
      const logged = lab?.kernel.errors.some(([x]) => x >>> 0 === POLL_TIMEOUT);
      ok(err !== null && /^SWITCH:tft/.test(err) && logged && cases.every(([n]) => !kept[n]?.errs.includes(POLL_TIMEOUT)), `${MODEL}, control, the sleeps on the lab clock: the second LV fails, the poll's errlog ${logged ? '' : 'not '}logged: ${err?.slice(0, 200)}`);
    } finally { DisplayTask.prototype.sleeps_natively = own; }
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await chgtaskSession();
  const { MODEL } = await import('../src/fw/model.mjs');
  console.log(`K-CHGTASK, DISPLAY_CHANGE as a kernel task (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
