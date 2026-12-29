// K-DISPTASK: the DISPLAY task as a real kernel task (src/lab/disptask.mjs; emu/ARCHITECTURE.md C04, docs/hle-gaps/4.1.md
// 4.1.9, 2026-12-02), the default on every body (4.1.52; env.display_task / OM_EMU_DISPLAY 'auto'; 'lab' keeps S-DISPQ's
// runs):
//   disptaskUnits    (firmware-free) the option: 'auto' by default, 'task', 'lab', any other value refused; auto is the
//                    task with a lab task, the lab's runs without
//   disptaskSession  each scenario run twice, OM_EMU_DISPLAY lab and task, on lab time (--time lab, runner's both),
//                    the frames compared at each checkpoint:
//                    (a) the default session: the start, S1 held, S2 (a shot), PLAY (the picture), PLAY back, MENU,
//                    a row down, MENU back; with the task on, the DISPLAY task (54) is the one that took every DISPLAY
//                    message (the start's OPEN through H-DISPSEND on the lab task, status 0), no DISPLAY loop ran on a
//                    harness stack, its vsync waits blocked in the kernel (K-DISPVSYNC), and it waits in its receive
//                    at the end; its labels are in use. Control: with the
//                    lab's runs the task stays dormant and the loop runs on harness stacks.
//                    (b) control camapp 3 with --cpu2 stand-in, PLAY at the start's end (4.1.9's race): No Picture
//                    with the lab's frame, PLAY back; with the task on, task 57's cmd 15 and task 168's cmd 4 both
//                    taken by the DISPLAY task through its queue, cmd 4 after cmd 15 (only the GUI's cmd 17 queued
//                    before the key and the histogram end's cmd 16 ahead of cmd 15), each message's word 1 its
//                    sender's own task id (the lab's runs gave 168's kept cmd 4 the DISPLAY task's 54, 4.1.9).
//                    (c) --cpu3 native, the live scene and S1 (the AF frame): the lab's frames; DISP_FRAME's cmd 6 from
//                    core 3 left in the kernel's queue (no S-DISPQ3 run) and taken by the DISPLAY task, its reply
//                    queue CPU 3's; S-DISPQ3 not in use
//                    (d) --hdmi on, the plug (camapp 1, S-OUTDEV): the TFT frame before it, the GUI state, the HDMI device
//                    open and channel 0's line time as with the lab's runs; with the task the line time set at DISPLAY
//                    cmd 45's end (format 13), once
//                    (e) control camapp 3 with --hdmi on, the plug and the unplug: channel 0's GUI composite (A15),
//                    the TFT's frame after the unplug, the opened word, channel 0's line time, the GUI state and the
//                    errlog as with the lab's runs; with the task the DISPLAY task ran the HDMI open (its SCDC write's
//                    poll at IM 7 ends at its first read, A-HDMIDDCW; refused by K-DISPTASK until 2026-12-03)
//   disptaskModelSession  (a), (d) and (e) on the model of OM_EMU_MODEL (E146, E147: bin/test.mjs runs each in a
//                    process of its own); (e) with the task only, its frames checked for what they show (the lab's
//                    runs stop in the HDMI open's run there). On any other body (a) from its own start (the unset
//                    clock's prompt, PROMPT_KEYS) and (a) from a start on the EVF without the shot, where it has one;
//                    then the control: the message read 8 bytes past the buffer the receive names stops the start at
//                    H-DISPSEND. bin/test.mjs runs four of them (another display board each)
//   node emu/test/test_disptask.mjs [--units | --model]   (OM_EMU_MODEL=E146 node emu/test/test_disptask.mjs --model)
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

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
    ok(displayTaskMode('auto') === 'task' && displayTaskMode('auto', false) === 'lab' && displayTaskMode('task', false) === 'task' && displayTaskMode('lab') === 'lab',
      'auto: the task, without a lab task the lab\'s runs; task and lab as given');
  } finally {
    if (saved === undefined) delete process.env.OM_EMU_DISPLAY; else process.env.OM_EMU_DISPLAY = saved;
  }
  return { checks: t.checks, bad: t.bad };
}

const h8 = (v) => '0x' + (v >>> 0).toString(16);
const GUI_SHOOTING = '0x0108', GUI_NO_PICTURE = '0x0505', OXF_MAIN = 57, GUI_168 = 168, TTS_WAI = 4, TTS_DMT = 0x10;

// the sessions' runner: run(mode, extra, setup, body) one session in a mode (setup(pl) before the start, body(ctx) the
// scenario; the DISPLAY loop's harness runs after the start counted), both(tag, ...) in each mode with the frames compared
async function runner(t) {
  const { ok, bad } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const D = await import('../src/lab/display.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env0 = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' };
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  // the DISPLAY task's id: the one static task with the loop's entry
  const displayTid = (lab) => {
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === D.DISPLAY_LOOP).map(([t]) => t);
    if (ids.length !== 1) throw new Error(`static tasks with the DISPLAY loop's entry: ${JSON.stringify(ids)}`);
    return ids[0];
  };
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
      const dt = lab.display_task, tid = displayTid(lab);
      return { ...out, harness, used: pl.stand_ins_in_use(), task: dt ? { ...dt.doc(), state: lab.nk.state(dt.tid), waiting: dt.waiting, taken_all: dt.taken } : null,
        tid, idle_state: lab.nk.state(tid) };
    } finally { pl.close_session(); }
  };
  // both modes on lab time (--time lab): the two paths run different instructions (S-DISPQ's runs on harness stacks,
  // the stand-in's vsync waits running the clock inside them; the task's dispatch), so on machine time (the default
  // since 2026-12-03) their lab times part and a frame taken at a boundary may show another screen (X, 2026-12-03, E143:
  // the start ends 6,626 ns earlier with the lab's runs, whose start frame then shows the shooting screen's next frame,
  // 0xff37..., where the task's and both lab-time runs show 0xde68..., in (a) and in (d)). The task's path on machine
  // time is the players' default and runs in the other tests
  const both = (tag, extra, setup, body) => {
    const r = {};
    for (const mode of ['lab', 'task']) {
      try { r[mode] = run(mode, { time: 'lab', ...extra }, setup, body); } catch (e) { bad.push(`${tag}, ${mode}: ${e.message.slice(0, 600)}`); }
    }
    if (r.lab && r.task) ok(JSON.stringify(r.lab.frames) === JSON.stringify(r.task.frames), `${tag}: the frames with the task as with the lab's runs (${JSON.stringify(r.task.frames)} vs ${JSON.stringify(r.lab.frames)})`);
    return r;
  };
  const waits = (x) => x.task && x.task.tid === x.tid && x.task.state === TTS_WAI && x.task.waiting && x.task.receives === x.task.taken + 1;
  // past the start's date prompt: the prompt gives way to the shooting screen (panel 10) at the application's take of
  // the native lens's state event 0x04060051 (S-EXPOSE's zoom, read at the lens's next 100 ms poll; docs/hle-gaps/4.1.md
  // 4.1.32, 4.1.37), which comes about 100 ms after the bring-up's end. Its lab time differs between the two modes even
  // on lab time (the poll's completion is taken at the next idle point: X, E143 3095.55 ms with the task, 3155.58 with
  // the lab's runs), so a frame or an input right after the open met it on one side in one mode and on the other in
  // the other. A scenario that starts at the start's screen waits for it in 50 ms slices (at most 1 s), as the idle
  // player would
  const pastPrompt = (s, each = () => {}) => {
    const lab = s.lab, to = lab.lab_time() + 1000e6;
    while (lab.panels.at(-1)?.[1] !== 10 && lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); each(); }
    return lab.panels.at(-1)?.[1] === 10;
  };
  return { run, both, waits, pastPrompt, D: { ...D, MODEL } };
}
// the keys that take a body's start to the shooting screen where S1 alone does not: the TG bodies' date and time setting
// on an unset clock (bin/modelcheck.mjs START_PROMPT, which has the evidence)
const PROMPT_KEYS = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// (a) the default session, from the TFT or the EVF (no shot there); own: another body than E143, E146 and E147, whose
// start's prompt stays until S1 (or PROMPT_KEYS) and whose first frame is the prompt's
function sessionA(t, { both, waits, pastPrompt, D }, { device = 'tft', own = false } = {}) {
  const { ok } = t;
  {
    const tag = `start${device === 'evf' ? ' on the EVF, S1' : ', S1, S2'}, PLAY, MENU`;
    const r = both(tag, device === 'evf' ? { device } : {}, null, ({ s, input, idle, frame, press }) => {
      const frames = [], gui = [];
      const mark = (k) => { frames.push([k, frame()]); gui.push([k, s.status().gui]); };
      if (own) idle(1000);
      else if (!pastPrompt(s, () => s.frame())) throw new Error('the start\'s date prompt did not give way to the shooting screen within 1 s');
      mark('start');
      for (const k of (own && PROMPT_KEYS[D.MODEL]) || []) { press(k, 100); idle(300); }
      input({ type: 'key', id: 's1', action: 'down' }); idle(1200); mark('S1');
      if (device === 'tft') { input({ type: 'key', id: 's2', action: 'down' }); idle(300); input({ type: 'key', id: 's2', action: 'up' }); }
      input({ type: 'key', id: 's1', action: 'up' }); idle(device === 'tft' ? 5000 : 1000); mark('S1 up');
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
      ok(l.task === null && l.idle_state === TTS_DMT && l.harness.length >= 10, `control, the lab's runs: the DISPLAY task dormant (${l.idle_state}) and ${l.harness.length} runs on harness stacks`);
    }
  }
}
// (d) --hdmi on: the plug under camapp 1 (S-OUTDEV opens the HDMI device through DISPLAY cmd 45)
function sessionD(t, { both, waits, pastPrompt, D }) {
  const { ok } = t;
  const tag = '--hdmi on, the plug';
  const r = both(tag, { hdmi: 'on' }, null, ({ pl, s, lab, frame }) => {
    // the TFT's frame before the plug (after it the composite refuses the panel's channel in both modes, X)
    if (!pastPrompt(s, () => s.frame())) throw new Error('the start\'s date prompt did not give way to the shooting screen within 1 s');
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

// (e) control camapp 3 with --hdmi on: the plug, channel 0's GUI, the unplug back to the TFT. With the task the HDMI
// open runs on the DISPLAY task at IM 7 and its SCDC write's poll ends at its first read (A-HDMIDDCW, src/dev/hdmi.mjs;
// docs/hle-gaps/4.1.md 4.1.22), where until 2026-12-03 K-DISPTASK refused it
function sessionE(t, { both, waits, pastPrompt, D }) {
  const { ok } = t;
  const tag = 'control camapp 3 with --hdmi on, the plug and the unplug';
  const digest = (px) => createHash('sha256').update(Uint32Array.from(px)).digest('hex').slice(0, 16);
  const c3 = (pl) => { pl.camapp_components = true; pl.camapp_native_tra = true; };
  const r = both(tag, { hdmi: 'on' }, c3, ({ pl, s, lab }) => {
    const rest = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    // past the prompt and the 500 ms after it (the GUI's 0x03000059 that follows the lens's state event, 4.1.32): a
    // plug sooner after the prompt's end left a GUI state of its own (X, E143 control camapp 3: a marker in the box
    // at x 29..33, y 199..311 of channel 0 grey with the task, whose open ended on panel 10 at the plug, green with
    // the lab's runs, 57 ms after it, the whole 3 s after the plug), so both modes plug on the shooting screen at rest
    if (!pastPrompt(s)) throw new Error('the start\'s date prompt did not give way to the shooting screen within 1 s');
    rest(600);
    const e0 = lab.kernel.errors.length;
    pl.run_input({ type: 'hdmi', action: 'plug' });
    rest(2000);
    const opened = lab.sim.u32(D.OPENED_WORD) >>> 0, line = lab.line_ns.get('hdmi') ?? null, gui = s.status().gui;
    lab.vsc.set_assume(0, lab.vsc.assumed(0) | 1);
    const c = lab.compose('hdmi', true, true);
    const ch0 = c.raw.length ? digest(c.raw) : null;
    pl.run_input({ type: 'hdmi', action: 'unplug' });
    rest(1000);
    const tft = digest(s.frame('next', true)[2]);
    const errs = lab.kernel.errors.slice(e0).map(([x]) => h8(x));
    return { frames: [ch0, tft], opened, line, gui, drawn: c.header?.drawn ?? null, back: lab.sim.u32(D.OPENED_WORD) >>> 0, errs, scdc: lab.sim.m.devices.hdmi.scdcWrites(),
      opens: lab.display_task?.hdmi_opens ?? null };
  });
  const { lab: l, task: k } = r;
  if (l && k) {
    ok(k.opened === l.opened && (k.opened & D.HDMI_MASK) && (k.opened & 1) && JSON.stringify(k.line) === JSON.stringify(l.line) && k.line?.format === 13 && k.gui === l.gui && k.drawn > 0 && k.frames[0] !== null,
      `${tag}: the HDMI device and the TFT open (0x${k.opened.toString(16)}, lab 0x${l.opened.toString(16)}), channel 0's line time ${JSON.stringify(k.line)}, the GUI ${k.gui} and channel 0's planes drawn (${k.drawn}) as with the lab's runs`);
    // the errlog compared with runs of the movie time query's 0x39000903 collapsed: the query is logged on each of its
    // periodic calls (models.mjs MOVIE_TIME_ERRLOG; 4.3a.md 4.3.5: a session 34.1 ms longer logs it twice more), and
    // K-DISPVSYNC's settle run-on gives the task's steps more lab time (X: 41 entries against the lab's 37, the same codes)
    const runs = (e) => e.filter((x, i) => x !== '0x39000903' || e[i - 1] !== x);
    ok(k.back === 1 && l.back === 1 && JSON.stringify(runs(k.errs)) === JSON.stringify(runs(l.errs)) && k.scdc === 1 && l.scdc === 1,
      `${tag}: back to the TFT at the unplug (0x${k.back.toString(16)}), the errlog as with the lab's runs (${JSON.stringify(k.errs)} vs ${JSON.stringify(l.errs)}), one SCDC write each`);
    ok(k.opens?.length === 1 && k.opens[0].cmd === 45 && waits(k) && k.used.includes('A-HDMIDDCW') && k.used.includes('K-DISPTASK') && !k.harness.length,
      `${tag}: with the task the DISPLAY task ran the HDMI open (cmd 45, ${JSON.stringify(k.opens)}) and waits in its receive, A-HDMIDDCW in use, no harness run`);
  }
}

// (e) on E146 and E147, with the task only: the lab's DISPLAY runs stop there in the HDMI open's run (a vsync wait on
// channel 0 before its line time is set, X), so the frames are checked against what they show: channel 0's GUI planes
// drawn with pixels off its background, the TFT's GUI again after the unplug, and the errlog the palette set's three
// warnings and the movie time query's log (both E143's too) alone
// the pixels of a composite (RGBA bytes) off a background colour, and the count of pixels (as test_hdmi.mjs)
const offBackground = (raw, bg) => {
  const px = new Uint32Array(raw.buffer, raw.byteOffset, raw.length >> 2);
  let n = 0;
  for (const p of px) if ((p & 0xFFFFFF) !== bg) n++;
  return [n, px.length];
};
const PALETTE_AGAIN = 0x3700140c, MOVIE_TIME_ERRLOG = 0x39000903;
function sessionEModel(t, { run, waits, D }) {
  const { ok, bad } = t;
  const { MODEL } = D;
  const tag = `control camapp 3 with --hdmi on, the plug and the unplug (${MODEL}, the task)`;
  const c3 = (pl) => { pl.camapp_components = true; pl.camapp_native_tra = true; };
  let k = null;
  try {
    k = run('task', { hdmi: 'on' }, c3, ({ pl, s, lab }) => {
      const rest = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const e0 = lab.kernel.errors.length;
      pl.run_input({ type: 'hdmi', action: 'plug' });
      rest(2000);
      const opened = lab.sim.u32(D.OPENED_WORD) >>> 0, line = lab.line_ns.get('hdmi') ?? null;
      lab.vsc.set_assume(0, lab.vsc.assumed(0) | 1);
      const c = lab.compose('hdmi', true, true), bg = lab.vsc.bank(0, true).get('BG') >>> 0;
      const planes = ['OSD1', 'OSD2', 'OSD3'].map((p) => c.planes?.[p]);
      const ch0 = c.raw.length ? offBackground(c.raw, bg) : [0, 0];
      pl.run_input({ type: 'hdmi', action: 'unplug' });
      rest(1000);
      const f = s.frame('next', true), tft = [f[0], f[1], ...offBackground(f[2], lab.vsc.bank(2, true).get('BG') >>> 0)];
      const errs = lab.kernel.errors.slice(e0).map(([x]) => x >>> 0).filter((x) => !D.EXPECTED_ERRLOG.has(x));
      return { opened, line, planes, ch0, tft, back: lab.sim.u32(D.OPENED_WORD) >>> 0, errs, scdc: lab.sim.m.devices.hdmi.scdcWrites(), opens: lab.display_task?.hdmi_opens ?? null };
    });
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); return; }
  ok((k.opened & D.HDMI_MASK) && (k.opened & 1) && k.line?.format === 13 && k.opens?.length === 1 && k.opens[0].cmd === 45 && k.scdc === 1,
    `${tag}: the HDMI device and the TFT open (0x${k.opened.toString(16)}), channel 0's line time set once at cmd 45's end (${JSON.stringify(k.opens)}), one SCDC write`);
  ok(k.planes.every((p) => p?.result === 'drawn' && p.w === 1920 && p.h === 1080) && k.ch0[0] > k.ch0[1] / 100 && k.ch0[0] < k.ch0[1] / 2,
    `${tag}: the GUI's three planes on channel 0 at 1920 x 1080 (${JSON.stringify(k.planes)}), ${k.ch0[0]} of ${k.ch0[1]} pixels off the background`);
  ok(k.back === 1 && k.tft[0] === 900 && k.tft[1] === 600 && k.tft[2] > k.tft[3] / 100,
    `${tag}: back to the TFT at the unplug (0x${k.back.toString(16)}), its GUI again (${JSON.stringify(k.tft)})`);
  ok(k.errs.filter((x) => x === PALETTE_AGAIN).length === 3 && k.errs.every((x) => x === PALETTE_AGAIN || x === MOVIE_TIME_ERRLOG),
    `${tag}: the errlog the palette set's three warnings and the movie time query's log alone: ${JSON.stringify([...new Set(k.errs)].map(h8))}`);
  ok(waits(k) && k.used.includes('A-HDMIDDCW') && k.used.includes('K-DISPTASK') && !k.harness.length,
    `${tag}: the DISPLAY task waits in its receive, A-HDMIDDCW and K-DISPTASK in use, no harness run`);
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
      // what 168 posted meanwhile, X; with the stand-in's wait, mutant no-dispvsync, the task had taken it before); and
      // the histogram end's cmd 16 {0, 0, 16, ...}, posted from its interrupt (om1-vsc-spec.md), when the key's way to
      // UI_IN takes lab time first (PLAY goes through the body expander's IRQ 320 and its task's handler since
      // 2026-12-13, docs/hle-gaps/4.7.md 4.7.31: X, one cmd 16 there)
      const w = (x) => x.words.map(Number), i15 = k.taken.findIndex((x) => x.cmd === 15), i4 = k.taken.findIndex((x) => x.cmd === 4);
      ok(i15 >= 0 && k.taken.slice(0, i15).every((x) => (x.cmd === 17 && w(x)[1] === GUI_168) || (x.cmd === 16 && w(x)[1] === 0)) && w(k.taken[i15])[1] === OXF_MAIN && i4 > i15 && w(k.taken[i4])[1] === GUI_168 && !k.harness.length && waits(k),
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
  sessionE(t, R);
  return { checks: t.checks, bad: t.bad };
}

// the control on another body: the message read 8 bytes past the buffer the loop's receive names (as with another
// body's frame offset) is not the OPEN the lab sends, and the start stops at H-DISPSEND
async function sessionShifted(t, { run, D }) {
  const { DisplayTask } = await import('../src/lab/disptask.mjs');
  const message = DisplayTask.prototype._message;
  let err = null;
  DisplayTask.prototype._message = function shifted(packet) { message.call(this, packet); this.buffer += 8; };
  try { run('task', { time: 'lab' }, null, () => ({})); } catch (e) { err = e.message; } finally { DisplayTask.prototype._message = message; }
  t.ok(err !== null && /H-DISPSEND: DISPLAY cmd 2 returned 0 and the DISPLAY task took no such message/.test(err), `control, the message read 8 bytes on (${D.MODEL}): the start stops at H-DISPSEND (${err?.slice(0, 300)})`);
}

// (a), (d) and (e) on the model of OM_EMU_MODEL
export async function disptaskModelSession() {
  const t = tester();
  const R = await runner(t);
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  if (!MODEL_INFO.hdmi) {
    sessionA(t, R, { own: true });
    if (MODEL_INFO.panels.evf) sessionA(t, R, { own: true, device: 'evf' });
    await sessionShifted(t, R);
    return { checks: t.checks, bad: t.bad };
  }
  sessionA(t, R);
  sessionD(t, R);
  sessionEModel(t, R);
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
