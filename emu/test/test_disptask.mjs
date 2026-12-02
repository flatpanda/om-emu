// K-DISPTASK: the DISPLAY task as a real kernel task (src/lab/disptask.mjs; emu/ARCHITECTURE.md C04, docs/hle-gaps/4.1.md
// 4.1.9, 2026-12-02), E143, opt-in (env.display_task / OM_EMU_DISPLAY 'task'):
//   disptaskUnits    (firmware-free) the option: 'lab' by default, 'task', any other value refused
//   disptaskSession  each scenario run twice, OM_EMU_DISPLAY lab and task, the frames compared at each checkpoint:
//                    (a) the default session: the start, S1 held, S2 (a shot), PLAY (the picture), PLAY back, MENU,
//                    a row down, MENU back; with the task on, the DISPLAY task (54) is the one that took every DISPLAY
//                    message (the start's OPEN through H-DISPSEND on the lab task, status 0), no DISPLAY loop ran on a
//                    harness stack, and it waits in its receive at the end; its labels are in use. Control: with the
//                    lab's runs the task stays dormant and the loop runs on harness stacks.
//                    (b) control camapp 3 with --cpu2 stand-in, PLAY at the start's end (4.1.9's race): No Picture
//                    with the lab's frame, PLAY back; with the task on, task 57's cmd 15 and task 168's cmd 4 both
//                    taken by the DISPLAY task through its queue, cmd 4 after cmd 15, each message's word 1 its
//                    sender's own task id (the lab's runs gave 168's kept cmd 4 the DISPLAY task's 54, 4.1.9).
//                    (c) --cpu3 native, the live scene and S1 (the AF frame): the lab's frames; DISP_FRAME's cmd 6 from
//                    core 3 left in the kernel's queue (no S-DISPQ3 run) and taken by the DISPLAY task, its reply
//                    queue CPU 3's; S-DISPQ3 not in use
//   node emu/test/test_disptask.mjs [--units]
import { fileURLToPath } from 'node:url';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function disptaskUnits() {
  const t = tester(), { ok } = t;
  const { displayTaskOption } = await import('../src/lab/disptask.mjs');
  const { envVar } = await import('../src/lab/play.mjs');
  const opt = (env) => displayTaskOption(envVar(env, 'display_task', 'OM_EMU_DISPLAY', 'lab'));
  const saved = process.env.OM_EMU_DISPLAY;
  try {
    delete process.env.OM_EMU_DISPLAY;
    ok(opt({}) === 'lab' && opt(null) === 'lab' && displayTaskOption() === 'lab', 'the default is lab');
    ok(opt({ display_task: 'task' }) === 'task', 'env.display_task task');
    process.env.OM_EMU_DISPLAY = 'task';
    ok(opt({}) === 'task' && opt({ display_task: 'lab' }) === 'lab', 'OM_EMU_DISPLAY, the env\'s value first');
    let err = null;
    try { opt({ display_task: 'native' }); } catch (e) { err = e.message; }
    ok(err !== null && /lab or task/.test(err), `another value is refused (${err})`);
  } finally {
    if (saved === undefined) delete process.env.OM_EMU_DISPLAY; else process.env.OM_EMU_DISPLAY = saved;
  }
  return { checks: t.checks, bad: t.bad };
}

const h8 = (v) => '0x' + (v >>> 0).toString(16);
const GUI_SHOOTING = '0x0108', GUI_NO_PICTURE = '0x0505', OXF_MAIN = 57, GUI_168 = 168, DISPLAY_TID = 54, TTS_WAI = 4, TTS_DMT = 0x10;

export async function disptaskSession() {
  const t = tester(), { ok, bad } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const D = await import('../src/lab/display.mjs');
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
        state54: lab.nk.state(DISPLAY_TID) };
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
  const waits = (x) => x.task && x.task.tid === DISPLAY_TID && x.task.state === TTS_WAI && x.task.waiting && x.task.receives === x.task.taken + 1;
  // (a) the default session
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
      ok(l.task === null && l.state54 === TTS_DMT && l.harness.length >= 10, `control, the lab's runs: the DISPLAY task dormant (${l.state54}) and ${l.harness.length} runs on harness stacks`);
    }
  }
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
      const w = (x) => x.words.map(Number), i15 = k.taken.findIndex((x) => x.cmd === 15), i4 = k.taken.findIndex((x) => x.cmd === 4);
      ok(i15 === 0 && w(k.taken[0])[1] === OXF_MAIN && i4 > i15 && w(k.taken[i4])[1] === GUI_168 && !k.harness.length && waits(k),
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
  // the option's refusal with --hdmi on (the HDMI line time after the open is not wired to the task)
  {
    let err = null;
    try { run('task', { hdmi: 'on' }, null, () => ({ frames: [] })); } catch (e) { err = e.message; }
    ok(err !== null && /OM_EMU_DISPLAY=task with --hdmi on/.test(err), `--hdmi on is refused with the task (${err?.slice(0, 200)})`);
  }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = await disptaskUnits();
  console.log(`K-DISPTASK option: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let s = { checks: 0, bad: [] };
  if (!process.argv.includes('--units')) {
    s = await disptaskSession();
    console.log(`K-DISPTASK, the DISPLAY task as a kernel task (E143): ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
  }
  process.exit(u.bad.length || s.bad.length ? 1 : 0);
}
