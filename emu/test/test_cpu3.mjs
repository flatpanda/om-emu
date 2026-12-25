// CPU 3 natively (--cpu3 auto, the default on E143 since 2026-12-02, or native; src/lab/cpu3.mjs, src/core/cores.mjs;
// docs/hle-gaps/4.6.md 4.6.13, 4.6.15), E143:
//   cores3Units  (no firmware) a machine with the cores option's more: [3]: each core reads its own core number at
//                0x8050 and stores into its own local RAM at 0x50000000; core 0's quantum gives core 2 and core 3 a turn
//                each; a doorbell and a level on bank 3 raise core 3's request and neither core 2's nor core 0's; a
//                snapshot and restore keep core 3's state, and after the restore a doorbell on bank 3 again raises core
//                3's request alone (the controller's per-bank records survive the machine's snapshot walker); the
//                option refuses core 0 and a core given twice
//   cpu3Session  a session with --cpu3 stand-in (and --cpu1 stand-in) has no third core (the machine's other cores [2], S-DISPFRAME and
//                S-CPU3 in use), nor one with --cpu2 stand-in (auto follows CPU 2); in a default session the third
//                core runs CPU 3 from its entry 0x5000928d through its kernel
//                (K-BOOTSYNC3, K-STARTBITS) to its idle loop's halt 0x50038b09, BOOT_CPU3's boot jobs skipped
//                (H-CPU3JOBS) and USTART_L3 returning at its entry (H-CPU3LOADER), its 18 static tasks created;
//                DISP_FRAME starts on it through OlyTaSt from CPU 0 (H-CPU3TASKS) and waits on its flag; the shooting
//                screen with the live scene, S1 down (the AF frame and indicator) and S1 up give the frames of the
//                stand-in session's S-DISPFRAME, the frame mode's and the AF upload's posts reaching DISP_FRAME through
//                core 3's IRQ 324 (no S-CPU3 drain, no S-DISPFRAME turn), its DISPLAY cmd 6 served by S-DISPQ3, and
//                its first device accesses the log mark's us clock read and the VSC registers its swap wait reads;
//                the control cpu3-no-dispq3 leaves DISP_FRAME waiting for DISPLAY's reply and the AF frame undrawn;
//                --cpu3 native without native CPU 2 is refused. MDET on core 3 (H-CPU3MDET), in the default session
//                after those frames: subject detection at MOTOR_SPORTS starts MDET's six tasks on core 3 through
//                OlyTaSt (each waiting there), its requests go to core 3 natively (no S-MDETDL turn, no S-CPU3
//                serve), every offer runs the engine once and its IRQ 285 reaches core 3's handler and callback; the
//                rider is reported by MDET from the run after its stabilisation's hits, LAF's frame table holds its
//                box as S-DML placed it, the rider is LAF's candidate in the AF area; TAKE's message 81 served starts
//                LAF's PDT and TRC sides (LAF's state 1, the unit opened by CPU 3's deferred calls on core 3) and,
//                at OFF, ends them (state 0, the unit closed), with no error log from MDET's code on either core
//                (core 3's logger recorded by its stop) and the session running; the
//                stand-ins list H-CPU3MDET and neither S-MDETDL nor S-CPU3. The same on TAKE's native route (--take
//                native; src/lab/mdet.mjs S-TAKEMDET, docs/hle-gaps/4.1.md 4.1.32), where TAKE_FUNC makes MDET's
//                start and end itself and S-TAKEMDET only offers, and TAKE's own calls of take_mov's mode setter
//                carry the tracking source's bit, held off; the controls takemdet-requests (S-TAKEMDET's start after
//                TAKE's: all tasks blocked) and takemdet-laf (TAKE's handler of message 81 raises take_mov's LAF mode
//                natively, and MDET's frame table stops)
//   node emu/test/test_cpu3.mjs [--units]
import { fileURLToPath } from 'node:url';

const MOV_ID = [0x30, 0x50, 0x80], ST = (a) => [0xFC, 0x81, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];
const IMM = (v) => [0xFC, 0xCC, v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
export async function cores3Units() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more: [3], quantum: 1000 } });
  const P0 = 0xA3000000, P2 = 0xA3000100, P3 = 0xA3000180, OUT = 0xA3000800;
  // core 0: its number to OUT, then a loop; cores 2 and 3: theirs to OUT + 4 / + 8 and into their local RAM, a loop
  m.dbgWrite(P0, Uint8Array.from([...MOV_ID, ...ST(OUT), 0x44, 0xCA, 0xFF]));
  m.dbgWrite(P2, Uint8Array.from([...MOV_ID, ...ST(OUT + 4), ...ST(0x50002000), 0x48, 0xCA, 0xFF]));
  m.dbgWrite(P3, Uint8Array.from([...MOV_ID, ...ST(OUT + 8), ...ST(0x50002000), 0x48, 0xCA, 0xFF]));
  m.dbgWrite(OUT, new Uint8Array(12).fill(0xEE));
  const regs = m.getRegs(); regs[9] = P0; regs[10] = 0; regs[15] = 0; m.setRegs(regs);
  m.cores.start(P2, 0); m.cores.start(P3, 0, {}, 3);
  m.cores.interleave = true;
  m.cont({ budget: 10000 }); m.halt();
  const out = m.dbgRead(OUT, 12), u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  ok(u32(out, 0) === 0 && u32(out, 4) === 2 && u32(out, 8) === 3, `the core numbers: ${u32(out, 0)}, ${u32(out, 4)}, ${u32(out, 8)}`);
  const s2 = m.cores.state(), s3 = m.cores.state(3);
  ok(s2.turns >= 9 && s3.turns >= 9 && s3.insns >= 9000 && s3.insns <= 11000 && !s3.parked, `a turn each per quantum: core 2 ${s2.turns} turns, core 3 ${s3.turns} turns ${s3.insns} instructions`);
  // each core's local RAM is its own: switch to core 3's page through a turn's view is not possible from here, so the
  // check reads core 0's flash view (blank) and the stores' count
  ok(m.dbgRead(0x50002000, 4).every((b) => b === 0), 'core 0 sees its flash view at 0x50002000');
  // bank 3: a doorbell bit, then IRQ 324's level 2 (+0x510) from core 0's code
  const P0b = 0xA3000200;
  m.dbgWrite(P0b, Uint8Array.from([...IMM(8), ...ST(0x99B80808), ...IMM(4), ...ST(0x99B80510), 0x44, 0xCA, 0xFF]));
  const r1 = m.getRegs(); r1[9] = P0b; m.setRegs(r1);
  for (let k = 0; k < 4; k++) m.step();
  const intc = m.devices.intc;
  ok(m.cores.state(3).irqReq === true && m.cores.state().irqReq === false && intc.presentedMask === 0, `bank 3's doorbell raises core 3's request alone (core 3 ${m.cores.state(3).irqReq}, core 2 ${m.cores.state().irqReq}, bank 0 ${intc.presentedMask})`);
  // snapshot / restore: core 3's state round-trips; the controller's records stay one object each, so a clear and a
  // set on bank 3 after the restore move core 3's request
  const snap = m.snapshot(), before = m.cores.state(3);
  m.cont({ budget: 3000 }); m.halt();
  m.restore(snap);
  const after = m.cores.state(3);
  ok(after.insns === before.insns && after.turns === before.turns && after.irqReq === true, `snapshot / restore keeps core 3's state: ${after.insns} (${before.insns}), ${after.turns} (${before.turns}), request ${after.irqReq}`);
  const P0c = 0xA3000280;
  m.dbgWrite(P0c, Uint8Array.from([...IMM(8), ...ST(0x99B8080C), 0x44, 0xCA, 0xFF]));
  const r2 = m.getRegs(); r2[9] = P0c; m.setRegs(r2);
  m.step(); m.step();
  ok(m.cores.state(3).irqReq === false && intc.secOf(3) === intc.secs[1] && intc.log2 === intc.secs[0].log, `after the restore a clear on bank 3 drops core 3's request (${m.cores.state(3).irqReq}), one record per bank`);
  for (const [opt, what] of [[{ second: 2, more: [0] }, 'core 0'], [{ second: 2, more: [2] }, 'core 2 twice']]) {
    let err = null;
    try { createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: opt }); } catch (e) { err = e.message; }
    ok(err !== null && /distinct core numbers/.test(err), `the option refuses ${what}: ${err}`);
  }
  return { checks, bad };
}

// the boot's record on core 3 (cpu3.mjs note), in order
const BOOT_LOG = ['skip H-CPU3CACHE: (0x98101008) = 16', 'skip K-BOOTSYNC3: 0x50015a61', 'stand-in K-STARTBITS: (u16)0x97f00000 0x0 -> 0x7',
  'start BOOT_CPU3', 'skip H-CPU3JOBS: AJ flash read 0x400a0000 -> 0xa34fd280 (0x500022c2)', 'skip H-CPU3JOBS: MLS 0x5003e0a1', 'skip H-CPU3JOBS: pis 0x50040aeb',
  'start CPUCONN3', 'start CPUCALL3', 'start CONTEST_CPU3', 'start USTART_L3', 'skip H-CPU3LOADER: USTART_L3 returns to 0x5001182d', 'uart "3"', 'boot idle at 0x50038b09 after 27360 instructions',
  // H-CPU3FACE (test_face.mjs)
  'init H-CPU3FACE: the face detector\'s step 0x505171ae (the call at 0x5002427b) on CPU 0, S-FACEDICT: items 1 and 0 not read',
  'start CPUCONN proxy (CPU 0)', 'start FACE_FD', 'start H-CPU3FACE: FACE_FD 0x3008 through OlyTaSt from CPU 0',
  'start CPUCONN proxy (CPU 0)', 'start FACE_MAIN', 'start H-CPU3FACE: FACE_MAIN 0x3009 through OlyTaSt from CPU 0',
  'init H-CPU3TASKS: DISP_FRAME\'s init 0x5100d04a (the call at 0x501ea067) on CPU 0', 'start CPUCONN proxy (CPU 0)', 'start DISP_FRAME',
  'start H-CPU3TASKS: DISP_FRAME 0x300d through OlyTaSt from CPU 0'];
// DISP_FRAME's device accesses: the log mark's us clock read and the VSC's channel registers its swap wait reads
const DF_DEVICES = new Set(['om1.timer 0x98900284', 'om1.vsc 0x9bb80060', 'om1.vsc 0x9bb82060', 'om1.vsc 0x9bb80390', 'om1.vsc 0x9bb82390']);
export async function cpu3Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CPU3_STAND_INS, KCB3 } = await import('../src/lab/cpu3.mjs');
  const { NativeKernel } = await import('../src/lab/kernel.mjs');
  // S-DISPQ3 is the lab's display mode's (OM_EMU_DISPLAY=lab); under the default, K-DISPTASK, core 3's DISPLAY message
  // stays in the kernel's queue for the DISPLAY task (test_disptask.mjs (c))
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, display_task: 'lab' };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  // the frame's words (a plain array of RGB words) hashed
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  // S-AFOSD's AF frame, 60 x 60 about the target, left out of the frame at S1: the session with the stand-in TAKE keeps it
  // to S1's end; with the native TAKE the firmware's AF module uploads its own, 14 x 16, and takes it off about 0.5 s
  // after S1 (X; docs/hle-gaps/4.4.md 4.4.19)
  const AF_BOX = [422, 272, 481, 331];
  // the live scene on the shooting screen, 300 ms, S1 down and 600 ms (the AF frame), S1 up and 600 ms: 300 ms is past
  // the histogram's first bins of the live scene under control camapp 3 (test_cpu1.mjs shoot)
  const shoot = (pl) => {
    const s = pl.session, lab = s.lab;
    let seq = 1;
    const input = (inp) => { const q = seq++; pl.apply({ ...inp, t_wall: pl.wall(), seq: q }); return pl.box.pop(q); };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
    const frame = (box = null) => { const [width, , w] = s.frame(), p = Uint32Array.from(w); if (box) for (let y = box[1]; y <= box[3]; y++) p.fill(0, y * width + box[0], y * width + box[2] + 1); return sha(p); };
    const logs = [];
    input({ type: 'scene', change: { liveview: true } });
    idle(300);
    const f0 = frame();
    logs.push(...s.camapp.log.filter(([k]) => k === 'dispframe' || k === 'cpu3'));
    input({ type: 'key', id: 's1', action: 'down' });
    idle(600);
    const f1 = frame(AF_BOX);
    input({ type: 'key', id: 's1', action: 'up' });
    idle(600);
    const f2 = frame();
    logs.push(...s.steps.flatMap((x) => x.camapp ?? []).filter(([k]) => k === 'dispframe' || k === 'cpu3'));
    return { frames: [f0, f1, f2], s3: logs.length };
  };
  let ref = null, dfStop = null;
  {
    // CPU 1 pinned to its stand-in: this session's cores are CPU 0's and CPU 2's alone (--cpu1 auto would add core 1)
    const pl = new Player({ ...args, cpu3: 'stand-in', cpu1: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session, used = pl.stand_ins_in_use();
      ok(s.lab.sim.m.cores.others.join() === '2' && s.cpu3 === null && pl.opts().cpu3 === 'stand-in' && used.includes('S-DISPFRAME') && used.includes('S-CPU3')
        && !used.includes('H-CPU3TASKS'), `stand-in: no third core (${s.lab.sim.m.cores.others}), S-DISPFRAME and S-CPU3 in use`);
      ref = shoot(pl);
      ok(new Set(ref.frames).size === 3, `stand-in: S1 down and up change the frame (${ref.frames})`);
    } catch (e) { bad.push(`stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    // auto follows CPU 2: with --cpu2 stand-in there is no third core and no error
    const pl = new Player({ ...args, cpu2: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session;
      ok(s.lab.sim.m.cores === null && s.cpu3 === null && !('cpu3' in pl.opts()) && pl.stand_ins_in_use().includes('S-CPU3'),
        `auto with --cpu2 stand-in: no third core (cores ${s.lab.sim.m.cores}), S-CPU3 in use`);
    } catch (e) { bad.push(`auto with --cpu2 stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, c3 = s.cpu3, lab = s.lab, st = c3.status(), used = pl.stand_ins_in_use();
      const boot = s.steps.flatMap((x) => x.cpu3 ?? []).map(([k, d]) => `${k} ${d}`);
      ok(!('cpu3' in pl.opts()) && CPU3_STAND_INS.every((x) => used.includes(x)) && !used.includes('S-DISPFRAME') && !used.includes('S-CPU3'),
        `native by default: the option and the stand-ins (${used.filter((x) => /CPU3|DFCOL|DISPQ3|DISPFRAME|CFLUSH3|BOOTSYNC3/.test(x))})`);
      ok(st.boot.kind === 'halt' && st.boot.pc === '0x50038b09' && !st.parked && st.interleave && s.lab.sim.m.cores.others.join() === '2,3,1',
        `native: core 3 boots to the idle loop's halt 0x50038b09 (${JSON.stringify(st.boot)}, parked ${st.parked})`);
      // under control camapp 3 (E143's default since 2026-12-03) DISP_FRAME's first turn (flag 0x80, at the camera
      // application's start) already sends DISPLAY cmd 6, and DISPLAY's reply reaches core 3 through a CPUCONN proxy
      // started before the record ends (X, 2026-12-03); under camapp 1 that turn sends none and the record is BOOT_LOG's
      const late = boot.slice(BOOT_LOG.length);
      ok(JSON.stringify(boot.slice(0, BOOT_LOG.length)) === JSON.stringify(BOOT_LOG) && late.every((x) => x === 'start CPUCONN proxy (CPU 0)')
        && late.length <= c3.display_msgs.length && (pl.camapp_native_tra || !late.length),
        `native: the boot's record ${JSON.stringify(boot)} (DISPLAY messages ${c3.display_msgs.length})`);
      const k3 = new NativeKernel(lab, 3), tasks = k3.tasks(), df = 0x300D;
      ok(k3.kcb_addr === KCB3 && tasks.size >= 18 && k3.entry(df) === 0x5100D05A && (k3.state(df) & 0xF) === 4 && k3.state(0x300E) === 0x10 && !c3.posts.some((p) => p.task === '0x300e'),
        `native: CPU 3's kernel has ${tasks.size} tasks, DISP_FRAME waits (${k3.state(df)}), USTART_L3 dormant with no cross-core call (${k3.state(0x300E)})`);
      const got = shoot(pl), after = c3.status();
      // the turn whose run sent DISPLAY its first message: 2 (S1's) under camapp 1, 1 (the first) under camapp 3
      dfStop = c3.df_turns.filter(([, t]) => t <= (c3.display_msgs[0]?.lab_ns ?? -1)).length;
      ok(ref !== null && JSON.stringify(got.frames) === JSON.stringify(ref.frames), `native: the frames as S-DISPFRAME's (${got.frames} vs ${ref?.frames})`);
      ok(got.s3 === 0 && c3.df_turns.length >= 3 && c3.df_turns.some(([b]) => b === 0x14) && c3.display_msgs.length >= 1 && c3.display_msgs.every((d) => d.cmd === 6 && /^0x3/.test(d.reply)),
        `native: DISP_FRAME's turns on core 3 (${JSON.stringify(c3.df_turns)}), no S-CPU3 drain or S-DISPFRAME turn (${got.s3}), its DISPLAY messages through S-DISPQ3 ${JSON.stringify(c3.display_msgs)}`);
      const dev = c3.run_devices.get('0x300d'), devs = new Set((dev?.first ?? []).map(([, a, , , r]) => `${r} ${a}`));
      ok(dev && [...devs].every((x) => DF_DEVICES.has(x)) && c3.flushes.every(([from, t]) => from === '0x5100d2a7' && t === '0x300d') && c3.run_locks.get('0x300d') > 0,
        `native: DISP_FRAME's first device accesses the us clock and the VSC's reads (${[...devs]}; ${dev?.n} in all), K-CFLUSH3 from its draw (${JSON.stringify(c3.flushes)})`);
      ok(after.presented === after.accepted && after.wakes > 0 && !after.parked && after.pc === '0x50038b09', `native: core 3 takes its interrupts and halts between them (${JSON.stringify({ presented: after.presented, accepted: after.accepted, wakes: after.wakes, pc: after.pc })})`);
      mdetOnCore3(pl, ok, NativeKernel);
    } catch (e) { bad.push(`native: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  {
    // the control cpu3-no-dispq3: DISP_FRAME's DISPLAY message stays in the kernel's queue, and it waits for the reply
    // in the turn that sent the default session's first one
    const pl = new Player({ ...args, cpu3: 'native', x_mutant: 'cpu3-no-dispq3' }, env);
    try {
      pl.open_session();
      const got = shoot(pl), c3 = pl.session.cpu3;
      ok(ref !== null && got.frames[1] !== ref.frames[1] && c3.display_msgs.length === 0 && dfStop > 0 && c3.df_turns.length === dfStop,
        `control cpu3-no-dispq3: no AF frame (${got.frames[1]} vs ${ref?.frames[1]}), DISP_FRAME stops after ${c3.df_turns.length} turns (want ${dfStop})`);
    } catch (e) { bad.push(`control cpu3-no-dispq3: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    let err = null;
    try { const pl = new Player({ ...args, cpu2: 'stand-in', cpu3: 'native' }, env); pl.open_session(); pl.close_session(); } catch (e) { err = e.message; }
    ok(err !== null && /--cpu3 native: needs CPU 2 native/.test(err), `--cpu3 native with --cpu2 stand-in is refused (${err?.slice(0, 200)})`);
  }
  // TAKE's native route: MDET's requests from TAKE_FUNC (0x506da363 its start, 0x503a43b8 its end), S-TAKEMDET's
  // offers alone, the LAF mode's bits held off
  {
    const pl = new Player({ ...args, take: 'native' }, env);
    try {
      pl.open_session();
      const m = pl.session.camapp.mdet;
      pl.session.scene_input({ liveview: true });
      pl.session.idle_slice(pl.session.lab.lab_time() + 300e6);
      mdetOnCore3(pl, ok, NativeKernel);
      const takes = pl.session.steps.flatMap((x) => x.camapp ?? []).concat(pl.session.camapp.log).filter(([k]) => k === 'takemdet').map(([, w]) => w);
      const asked = m.requests.filter(([n]) => n !== 'offer');
      ok(m.take_native && m.take_seen === asked.length && JSON.stringify(asked) === '[["start",1],["end",0]]' && m.offers > 6 && m.laf_held > 0
        && takes.some((w) => /^TAKE's start\(1, .*0x506da363/.test(w)) && takes.some((w) => /^TAKE's end\(0\).*0x503a43b8/.test(w)) && takes.some((w) => /registered by TAKE's start/.test(w)),
        `TAKE's native route: MDET's start and end from TAKE_FUNC (${JSON.stringify(asked)}, ${m.take_seen} seen, ${m.offers} offers), the callback TAKE's, S-TAKEMDET's offers alone, take_mov's tracking-source bits held off ${m.laf_held} times: ${JSON.stringify(takes.filter((w) => !/held off/.test(w)))}`);
    } catch (e) { bad.push(`TAKE's native route: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  for (const mutant of ['takemdet-requests', 'takemdet-laf']) {
    const pl = new Player({ ...args, take: 'native', x_mutant: mutant }, env);
    let err = null, got = null;
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, m = s.camapp.mdet;
      s.scene_input({ liveview: true, preset: 'moving', layer: { index: 1, speed: 0 } });
      s.idle_slice(lab.lab_time() + 300e6);
      s.step('SET:1682=1');
      for (let n = 0; n < 30; n++) s.idle_slice(lab.lab_time() + 70e6);
      got = { laf: lab.sim.read(m.f.take.laf_mode, 1)[0], held: m.laf_held, offers: m.offers, writes: m.table_writes, subjects: m.subjects().length, frames: s.camapp.status().subject?.frames };
    } catch (e) { err = e.message; }
    if (mutant === 'takemdet-requests') {
      ok(err !== null && /all tasks blocked/.test(err), `control takemdet-requests: S-TAKEMDET's start after TAKE's waits for an answer that does not come (${err?.slice(0, 200) ?? JSON.stringify(got)})`);
    } else {
      ok(err === null && got.laf === 0x10 && got.held === 0 && got.subjects === 1 && got.offers > 20 && got.writes < got.offers - 10 && got.frames === 0,
        `control takemdet-laf: TAKE's handler raises take_mov's LAF mode and MDET's frames stop (${err?.slice(0, 300) ?? JSON.stringify(got)})`);
    }
    pl.close_session();
  }
  return { checks, bad };
}

// MDET on core 3 (H-CPU3MDET, docs/hle-gaps/4.6.md 4.6.15) in an open default session: the rider at MOTOR_SPORTS, then
// TAKE's message 81 served at the rider's tracking (LAF's start) and again at OFF (LAF's end), as test_mdet.mjs serves
// it on the S-MDETDL path
const MDET_TASKS = [[0x3004, 'MDET_DL_REQ'], [0x3005, 'MDET_DL_LDL'], [0x3006, 'MDET_CALC_MAIN_CPU3'], [0x3007, 'MDET_E_SEND_CPU3'],
  [0x300A, 'MDET_PDT_CPU3'], [0x300B, 'MDET_TRC_CPU3']];
// LAF's state (1 after its start, 0 after its end) and the PDT / TRC unit's reset words (the unit's and each engine's,
// 1 while closed; test_mdet.mjs)
const LAF_STATE = 0xA33458C4, PDT_RESETS = [0x000, 0x004, 0x2000, 0x3000];
function mdetOnCore3(pl, ok, NativeKernel) {
  const s = pl.session, lab = s.lab, c3 = s.cpu3, m = s.camapp.mdet, pdt = lab.sim.m.devices.pdt, dml = lab.sim.m.devices.dml;
  const idle = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6);
  const e0 = lab.kernel.errors.length, l0 = c3.errlogs.length;
  s.scene_input({ preset: 'moving', layer: { index: 1, speed: 0 } });
  s.step('SET:1682=1');
  for (let n = 0; n < 30 && !(m.installed && m.subjects().length); n++) idle(70);
  const k3 = new NativeKernel(lab, 3), st = s.camapp.status().mdet;
  const states = MDET_TASKS.map(([id]) => k3.state(id) & 0xF);
  ok(m.native && JSON.stringify(m.mdet_tids) === JSON.stringify(MDET_TASKS.map(([id, name]) => [name, id])) && states.every((x) => x === 4),
    `MDET: its six tasks started on core 3 through OlyTaSt and waiting there: ${JSON.stringify(m.mdet_tids)}, states ${states}`);
  ok(st.serves === 0 && Object.keys(st.turns).length === 0 && st.offers > 6 && st.dml_runs >= st.offers - 1 && st.dml_runs <= st.offers &&
    st.irqs >= st.dml_runs - 1 && st.callbacks === st.irqs && JSON.stringify(m.loads) === '[0]',
    `MDET: requests to core 3 natively (no S-MDETDL turn or serve), an engine run per offer, IRQ 285 to core 3's handler and callback, learning item 0 answered: ${JSON.stringify(st)}`);
  const got = m.subjects(), box = m.boxes[0];
  const want = box ? [(box[0] + box[2]) >> 1, (box[1] + box[3]) >> 1, (box[2] - box[0]) & ~1, (box[3] - box[1]) & ~1, 223, 1] : null;
  ok(got.length === 1 && got[0].sbj_kind === 6 && JSON.stringify(got[0].body) === JSON.stringify(want) && st.laf.candidates[0] === 1 && st.laf.tracking === 1,
    `MDET: the rider reported (sbj_kind 6, the body ${JSON.stringify(want)}), LAF's candidate in the AF area: ${JSON.stringify(got)} ${JSON.stringify(st.laf)}`);
  idle(70);
  // the box as S-DML's record gives it: the centre and the even sizes (mdet.mjs records)
  const sub = s.camapp.status().subject, b = m.boxes[0], w2 = b && (b[2] - b[0]) >> 1, h2 = b && (b[3] - b[1]) >> 1, cx = b && (b[0] + b[2]) >> 1, cy = b && (b[1] + b[3]) >> 1;
  ok(b && sub?.source === 'mdet' && sub.frames === 1 && JSON.stringify(sub.boxes) === JSON.stringify([[cx - w2, cy - h2, cx + w2, cy + h2]]) && sub.writes > 0 && sub.t !== null,
    `MDET: its frame table holds the rider's box, written by its writer on core 3: ${JSON.stringify(sub ?? null)}`);
  const resets = () => PDT_RESETS.map((o) => pdt.read(o, 4, true));
  let stop = null;
  try { m.take_serve(); } catch (e) { stop = e.message; }
  const lafPosts = c3.posts.filter((p) => p.path === 'sys_callrequest' && p.target === 3 && p.task === '0x3006').map((p) => p.fn);
  ok(stop === null && JSON.stringify(m.take_msgs) === '[[1024,16]]' && lab.sim.u32(LAF_STATE) === 1 && resets().every((v) => v === 0) &&
    lafPosts.includes('0x50841edd') && lafPosts.includes('0x508486c6'),
    `TAKE's message 81: LAF's start on core 3, PDT's and TRC's dispatches posted on core 3 (${lafPosts}), the unit opened (${resets()}), state ${lab.sim.u32(LAF_STATE)} ${stop?.slice(0, 300) ?? ''}`);
  s.step('SET:1682=0');
  idle(200);
  stop = null;
  try { m.take_serve(); } catch (e) { stop = e.message; }
  const runs = dml.runs;
  idle(300);
  ok(stop === null && JSON.stringify(m.take_msgs.at(-1)) === '[0,0]' && lab.sim.u32(LAF_STATE) === 0 && resets().every((v) => v === 1) &&
    m.kind === null && dml.runs === runs && m.requests.at(-1)?.[0] === 'end' && s.camapp.status().subject.frames === 0 && pl.phase === 'running',
    `OFF: mdet_dl_end, then message 81 again: LAF's end on core 3, the unit closed (${resets()}), state ${lab.sim.u32(LAF_STATE)}, no more runs (${runs} -> ${dml.runs}), the session ${pl.phase} ${stop?.slice(0, 300) ?? ''}`);
  // the error logs MDET's code makes (0x507f0000..0x5085ffff: its drivers, MDET_DL, LAF, PDT and TRC; the session's
  // other logs, the same on the S-MDETDL path, X, are CPU 0's)
  const mdetCode = (w) => { const a = parseInt(/disasm 0x([0-9a-f]+)/.exec(w)?.[1] ?? '0', 16); return a >= 0x507F0000 && a < 0x50860000; };
  const used = pl.stand_ins_in_use(), errs = [...lab.kernel.errors.slice(e0).filter(([, , , w]) => mdetCode(w)), ...c3.errlogs.slice(l0)];
  ok(!errs.length && ['H-CPU3MDET', 'S-TAKEMDET', 'S-DML', 'S-LEARNDATA', 'H-MDETINIT'].every((x) => used.includes(x)) && !used.includes('S-MDETDL') && !used.includes('S-CPU3'),
    `MDET on core 3: no error log (${JSON.stringify(errs)}), H-CPU3MDET listed, neither S-MDETDL nor S-CPU3 (${used.filter((x) => /MDET|CPU3|DML|LEARN/.test(x))})`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = await cores3Units();
  console.log(`the machine's third core: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  if (!process.argv.includes('--units')) {
    const r = await cpu3Session();
    console.log(`CPU 3 natively, DISP_FRAME on it: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
