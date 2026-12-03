// K-DISPTASK: the DISPLAY task as a real kernel task (src/lab/disptask.mjs; emu/ARCHITECTURE.md C04, docs/hle-gaps/4.1.md
// 4.1.9, 2026-12-02), the default on E143, E146 and E147 (env.display_task / OM_EMU_DISPLAY 'auto'; 'lab' keeps S-DISPQ's
// runs):
//   disptaskUnits    (firmware-free) the option: 'auto' by default, 'task', 'lab', any other value refused; auto is the
//                    task on E143, E146 and E147 with a lab task, the lab's runs elsewhere
//   disptaskSession  each scenario run twice, OM_EMU_DISPLAY lab and task, the frames compared at each checkpoint:
//                    (a) the default session: the start, S1 held, S2 (a shot), PLAY (the picture), PLAY back, MENU,
//                    a row down, MENU back; with the task on, the DISPLAY task (54) is the one that took every DISPLAY
//                    message (the start's OPEN through H-DISPSEND on the lab task, status 0), no DISPLAY loop ran on a
//                    harness stack, its vsync waits blocked in the kernel (K-DISPVSYNC), and it waits in its receive
//                    at the end; its labels are in use. Control: with the
//                    lab's runs the task stays dormant and the loop runs on harness stacks.
//                    (b) control camapp 3 with --cpu2 stand-in, PLAY at the start's end (4.1.9's race): No Picture
//                    with the lab's frame, PLAY back; with the task on, task 57's cmd 15 and task 168's cmd 4 both
//                    taken by the DISPLAY task through its queue, cmd 4 after cmd 15 (only the GUI's cmd 17 queued
//                    before the key ahead of cmd 15), each message's word 1 its
//                    sender's own task id (the lab's runs gave 168's kept cmd 4 the DISPLAY task's 54, 4.1.9).
//                    (c) --cpu3 native, the live scene and S1 (the AF frame): the lab's frames; DISP_FRAME's cmd 6 from
//                    core 3 left in the kernel's queue (no S-DISPQ3 run) and taken by the DISPLAY task, its reply
//                    queue CPU 3's; S-DISPQ3 not in use
//                    (d) --hdmi on, the plug (camapp 1, S-OUTDEV): the TFT frame before it, the GUI state, the HDMI device
//                    open and channel 0's line time as with the lab's runs; with the task the line time set at DISPLAY
//                    cmd 45's end (format 13), once
//                    (e) control camapp 3 with --hdmi on, the plug: with the task the HDMI open's SCDC-write poll is
//                    refused (K-DISPTASK, IRQ 239 acceptable on the DISPLAY task); with the lab's runs it goes on
//                    (test_hdmi.mjs hdmiCamapp3Session pins lab)
//   disptaskModelSession  (a) and (d) on the model of OM_EMU_MODEL (E146, E147: bin/test.mjs runs each in a process of
//                    its own)
//   node emu/test/test_disptask.mjs [--units | --model]   (OM_EMU_MODEL=E146 node emu/test/test_disptask.mjs --model)
import { fileURLToPath } from 'node:url';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function disptaskUnits() {
  const t = tester(), { ok } = t;
  const { displayTaskOption, displayTaskMode } = await import('../src/lab/disptask.mjs');
  const { envVar } = await import('../src/lab/play.mjs');
  const opt = (env) => displayTaskOption(envVar(env, 'display_task', 'OM_EMU_DISPLAY', 'auto'));
  const saved = process.env.OM_EMU_DISPLAY;
  try {
    delete process.env.OM_EMU_DISPLAY;
    ok(opt({}) === 'auto' && opt(null) === 'auto' && displayTaskOption() === 'auto', 'the default is auto');
    ok(opt({ display_task: 'task' }) === 'task' && opt({ display_task: 'lab' }) === 'lab', 'env.display_task task, lab');
    process.env.OM_EMU_DISPLAY = 'task';
    ok(opt({}) === 'task' && opt({ display_task: 'lab' }) === 'lab', 'OM_EMU_DISPLAY, the env\'s value first');
    let err = null;
    try { opt({ display_task: 'native' }); } catch (e) { err = e.message; }
    ok(err !== null && /auto, task or lab/.test(err), `another value is refused (${err})`);
    ok(['E143', 'E146', 'E147'].every((m) => displayTaskMode('auto', m) === 'task') && ['E144', 'E145', 'E122'].every((m) => displayTaskMode('auto', m) === 'lab'),
      'auto: the task on E143, E146, E147, the lab\'s runs on the other bodies');
    ok(displayTaskMode('auto', 'E143', false) === 'lab' && displayTaskMode('task', 'E144') === 'task' && displayTaskMode('lab', 'E143') === 'lab', 'auto without a lab task is lab; task and lab as given');
  } finally {
    if (saved === undefined) delete process.env.OM_EMU_DISPLAY; else process.env.OM_EMU_DISPLAY = saved;
  }
  return { checks: t.checks, bad: t.bad };
}

const h8 = (v) => '0x' + (v >>> 0).toString(16);
const GUI_SHOOTING = '0x0108', GUI_NO_PICTURE = '0x0505', OXF_MAIN = 57, GUI_168 = 168, DISPLAY_TIDS = { E143: 54, E146: 55, E147: 55 }, TTS_WAI = 4, TTS_DMT = 0x10;

// the sessions' runner: run(mode, extra, setup, body) one session in a mode (setup(pl) before the start, body(ctx) the
// scenario; the DISPLAY loop's harness runs after the start counted), both(tag, ...) in each mode with the frames compared
async function runner(t) {
  const { ok, bad } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const D = await import('../src/lab/display.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const tid = DISPLAY_TIDS[MODEL];
  const env0 = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  // one session in a mode: setup(pl) before the start, body(ctx) the scenario; the DISPLAY loop's harness runs after
  // the start counted
  const run = (mode, extra, setup, body) => {
    const pl = new Player({ ...args, ...extra }, { ...env0, display_task: mode });
    if (setup) setup(pl);
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab;
      let seq = 1;
      const input = (inp) => { const q = seq++; pl.apply({ ...inp, t_wall: pl.wall(), seq: q }); return pl.box.pop(q); };
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
      const frame = () => sha(s.frame()[2]);
      const press = (id, ms = 150) => { input({ type: 'key', id, action: 'down' }); idle(ms); input({ type: 'key', id, action: 'up' }); };
      const harness = [], tm = lab.task_message.bind(lab);
      lab.task_message = (loop, ...rest) => { if (loop === D.DISPLAY_LOOP) harness.push(rest[2]); return tm(loop, ...rest); };
      const out = body({ pl, s, lab, input, idle, frame, press });
      const dt = lab.display_task;
      return { ...out, harness, used: pl.stand_ins_in_use(), task: dt ? { ...dt.doc(), state: lab.nk.state(dt.tid), waiting: dt.waiting, taken_all: dt.taken } : null,
        state54: lab.nk.state(tid) };
    } finally { pl.close_session(); }
  };
  const both = (tag, extra, setup, body) => {
    const r = {};
    for (const mode of ['lab', 'task']) {
      try { r[mode] = run(mode, extra, setup, body); } catch (e) { bad.push(`${tag}, ${mode}: ${e.message.slice(0, 600)}`); }
    }
    if (r.lab && r.task) ok(JSON.stringify(r.lab.frames) === JSON.stringify(r.task.frames), `${tag}: the frames with the task as with the lab's runs (${JSON.stringify(r.task.frames)} vs ${JSON.stringify(r.lab.frames)})`);
    return r;
  };
  const waits = (x) => x.task && x.task.tid === tid && x.task.state === TTS_WAI && x.task.waiting && x.task.receives === x.task.taken + 1;
  return { run, both, waits, D };
}
// (a) the default session
function sessionA(t, { both, waits }) {
  const { ok } = t;
  {
    const tag = 'start, S1, S2, PLAY, MENU';
    const r = both(tag, {}, null, ({ s, input, idle, frame, press }) => {
      const frames = [], gui = [];
      const mark = (k) => { frames.push([k, frame()]); gui.push([k, s.status().gui]); };
      mark('start');
      input({ type: 'key', id: 's1', action: 'down' }); idle(1200); mark('S1');
      input({ type: 'key', id: 's2', action: 'down' }); idle(300); input({ type: 'key', id: 's2', action: 'up' }); input({ type: 'key', id: 's1', action: 'up' }); idle(5000); mark('shot');
      press('play'); idle(1500); mark('PLAY');
      press('play'); idle(1000); mark('PLAY back');
      press('menu'); idle(800); mark('MENU');
      press('down'); idle(400); mark('MENU down');
      press('menu'); idle(800); mark('MENU back');
      return { frames, gui };
    });
    const { lab: l, task: k } = r;
    if (l && k) {
      ok(JSON.stringify(k.gui) === JSON.stringify(l.gui) && new Set(k.frames.map(([, f]) => f)).size >= 5, `${tag}: the screens ${JSON.stringify(k.gui)}`);
      ok(waits(k) && k.task.taken >= 10 && k.task.taken_all[0].cmd === 2 && JSON.stringify(k.task.lab_sends) === JSON.stringify([{ cmd: 2, status: 0 }]) && !k.harness.length,
        `${tag}: the DISPLAY task took the ${k.task.taken} DISPLAY messages (the OPEN first, through H-DISPSEND: ${JSON.stringify(k.task.lab_sends)}), none ran on a harness stack (${JSON.stringify(k.harness)}), and it waits in its receive (state ${k.task.state}, ${k.task.receives} receives)`);
      ok(k.used.includes('K-DISPTASK') && k.used.includes('H-DISPSEND') && !l.used.includes('K-DISPTASK'), `${tag}: K-DISPTASK and H-DISPSEND in use with the task only`);
      ok(k.task.vsync_waits > 0 && k.used.includes('K-DISPVSYNC') && !l.used.includes('K-DISPVSYNC'), `${tag}: K-DISPVSYNC, the DISPLAY task's vsync waits blocked in the kernel (${k.task.vsync_waits}, ${k.task.vsync_ms} ms of lab time)`);
      ok(l.task === null && l.state54 === TTS_DMT && l.harness.length >= 10, `control, the lab's runs: the DISPLAY task dormant (${l.state54}) and ${l.harness.length} runs on harness stacks`);
    }
  }
}
// (d) --hdmi on: the plug under camapp 1 (S-OUTDEV opens the HDMI device through DISPLAY cmd 45)
function sessionD(t, { both, waits, D }) {
  const { ok } = t;
  const tag = '--hdmi on, the plug';
  const r = both(tag, { hdmi: 'on' }, null, ({ pl, s, lab, frame }) => {
    // the TFT's frame before the plug (after it the composite refuses the panel's channel in both modes, X)
    const f0 = frame();
    pl.run_input({ type: 'hdmi', action: 'plug' });
    const to = lab.lab_time() + 1000e6;
    while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6));
    return { frames: [f0], gui: pl.session.status().gui, opened: lab.sim.u32(D.OPENED_WORD) >>> 0, line: lab.line_ns.get('hdmi') ?? null, opens: lab.display_task?.hdmi_opens ?? null };
  });
  const { lab: l, task: k } = r;
  if (l && k) {
    ok(k.gui === l.gui && k.opened === l.opened && (k.opened & D.HDMI_MASK) !== 0 && JSON.stringify(k.line) === JSON.stringify(l.line) && k.line?.format === 13,
      `${tag}: the HDMI device open (0x${k.opened.toString(16)}, lab 0x${l.opened.toString(16)}) and channel 0's line time ${JSON.stringify(k.line)} as with the lab's runs (${JSON.stringify(l.line)})`);
    ok(k.opens.length === 1 && k.opens[0].cmd === 45 && k.opens[0].line_ns === k.line.line_ns && waits(k),
      `${tag}: the line time set once, at DISPLAY cmd 45's end on the DISPLAY task: ${JSON.stringify(k.opens)}`);
  }
}

export async function disptaskSession() {
  const t = tester();
  const R = await runner(t);
  const { ok, bad } = t, { run, both, waits } = R;
  sessionA(t, R);
  // (b) 4.1.9's race: PLAY at the start's end under control camapp 3
  {
    const tag = 'control camapp 3, PLAY at the start\'s end';
    const r = both(tag, { cpu2: 'stand-in' }, (pl) => { pl.camapp_components = true; pl.camapp_native_tra = true; }, ({ s, lab, idle, frame }) => {
      const n0 = lab.display_task?.taken.length ?? 0;
      const key = () => { s.key('play', 'down'); s.camapp.pump(); idle(100); s.key('play', 'up'); s.camapp.pump(); idle(800); return s.status().gui; };
      const play = key(), f = frame(), back = key();
      return { frames: [f], play, back, taken: lab.display_task?.taken.slice(n0) ?? null };
    });
    const { lab: l, task: k } = r;
    if (l && k) {
      ok(l.play === GUI_NO_PICTURE && k.play === GUI_NO_PICTURE && k.back === GUI_SHOOTING && l.back === GUI_SHOOTING, `${tag}: No Picture and back (${k.play}, ${k.back}; lab ${l.play}, ${l.back})`);
      // before cmd 15 only the GUI's cmd 17 still in the queue from before the key (K-DISPVSYNC: the Player's idle slice
      // after the start ends at its target with the DISPLAY task waiting for a frame, and the kernel's queue keeps
      // what 168 posted meanwhile, X; with the stand-in's wait, mutant no-dispvsync, the task had taken it before)
      const w = (x) => x.words.map(Number), i15 = k.taken.findIndex((x) => x.cmd === 15), i4 = k.taken.findIndex((x) => x.cmd === 4);
      ok(i15 >= 0 && k.taken.slice(0, i15).every((x) => x.cmd === 17 && w(x)[1] === GUI_168) && w(k.taken[i15])[1] === OXF_MAIN && i4 > i15 && w(k.taken[i4])[1] === GUI_168 && !k.harness.length && waits(k),
        `${tag}: cmd 15 from task ${OXF_MAIN} and then task ${GUI_168}'s cmd 4 taken by the DISPLAY task, each word 1 its sender's id, no harness run (${JSON.stringify(k.taken.map((x) => [x.cmd, x.words[1]]))}; ${k.harness.length} harness runs)`);
      ok(k.taken.some((x) => x.cmd === 18 && w(x)[0] === 6), `${tag}: the display manager's request cmd 18 (reply to queue 6) through the queue too`);
    }
  }
  // (c) --cpu3 native: DISP_FRAME's DISPLAY message from core 3
  {
    const tag = '--cpu3 native, the live scene and S1';
    const r = both(tag, { cpu3: 'native' }, null, ({ s, lab, input, idle, frame }) => {
      input({ type: 'scene', change: { liveview: true } });
      idle(100);
      const f0 = frame(), n0 = lab.display_task?.taken.length ?? 0;
      input({ type: 'key', id: 's1', action: 'down' });
      idle(600);
      const f1 = frame();
      input({ type: 'key', id: 's1', action: 'up' });
      idle(600);
      return { frames: [f0, f1, frame()], msgs: s.cpu3.display_msgs, taken: lab.display_task?.taken.slice(n0) ?? null };
    });
    const { lab: l, task: k } = r;
    if (l && k) {
      const six = k.taken.filter((x) => x.cmd === 6 && (Number(x.words[0]) >> 12) === 3);
      ok(new Set(k.frames).size === 3 && k.msgs.length >= 1 && k.msgs.every((m) => m.cmd === 6 && m.native) && six.length === k.msgs.length && waits(k),
        `${tag}: core 3's cmd 6 left in the queue (${JSON.stringify(k.msgs)}) and taken by the DISPLAY task with CPU 3's reply queue (${JSON.stringify(six.map((x) => x.words[0]))})`);
      ok(!k.used.includes('S-DISPQ3') && l.used.includes('S-DISPQ3') && l.msgs.every((m) => !m.native), `${tag}: S-DISPQ3 in use with the lab's runs only`);
    }
  }
  sessionD(t, R);
  // (e) control camapp 3 with --hdmi on: the HDMI open's SCDC-write poll on the DISPLAY task at IM 7 is refused
  {
    const tag = 'control camapp 3 with --hdmi on, the plug';
    const body = ({ pl }) => { pl.run_input({ type: 'hdmi', action: 'plug' }); return { frames: [] }; };
    const c3 = (pl) => { pl.camapp_components = true; pl.camapp_native_tra = true; };
    let err = null;
    try { run('task', { hdmi: 'on' }, c3, body); } catch (e) { err = e.message; }
    ok(err !== null && /SCDC-write poll .*\(IM 7\)/.test(err), `${tag}: with the task the SCDC-write poll is refused (${err?.slice(0, 300)})`);
    let lerr = null;
    try { run('lab', { hdmi: 'on' }, c3, body); } catch (e) { lerr = e.message; }
    ok(lerr === null, `${tag}: with the lab's runs the open goes on (${lerr?.slice(0, 300)})`);
  }
  return { checks: t.checks, bad: t.bad };
}

// (a) and (d) on the model of OM_EMU_MODEL
export async function disptaskModelSession() {
  const t = tester();
  const R = await runner(t);
  sessionA(t, R);
  sessionD(t, R);
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = await disptaskUnits();
  console.log(`K-DISPTASK option: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let s = { checks: 0, bad: [] };
  if (process.argv.includes('--model')) {
    const { MODEL } = await import('../src/fw/model.mjs');
    s = await disptaskModelSession();
    console.log(`K-DISPTASK, the DISPLAY task as a kernel task (${MODEL}): ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
  } else if (!process.argv.includes('--units')) {
    s = await disptaskSession();
    console.log(`K-DISPTASK, the DISPLAY task as a kernel task (E143): ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
  }
  process.exit(u.bad.length || s.bad.length ? 1 : 0);
}
