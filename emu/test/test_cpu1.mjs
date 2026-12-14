// CPU 1 natively (--cpu1 auto, the default on E143 since 2026-12-02, or native; src/lab/cpu1.mjs, src/core/cores.mjs;
// docs/hle-gaps/4.6.md 4.6.16, 4.6.17), E143:
//   cores1Units  (no firmware) a machine with the cores option's more: [3, 1]: each core reads its own core number at
//                0x8050; core 0's quantum gives cores 2, 3 and 1 a turn each; a doorbell on bank 1 raises core 1's
//                request and none of the others'; with more: [1] alone the machine has cores 0, 2 and 1
//   cpu1Session  a --cpu1 stand-in session has no core 1 (cores 2 and 3); in a default session (--cpu1 auto, native on
//                E143 with CPU 2 native since 2026-12-02, docs/hle-gaps/4.6.md 4.6.17) core 1 runs CPU 1 from its entry 0x50008b7c through
//                its kernel (K-BOOTSYNC1, K-STARTBITS) to its idle loop's halt 0x50038b09, the record of its boot as
//                read, its 97 static tasks created; segment 8's step runs on it through CREQ from CPU 0 (H-CPU1SEG8:
//                the doorbell bank 1 +0x808 bit 8, CPUCALL_CPU1 in task context; its six constructors, A-DBGSUP's
//                window closed after it, stage 8's bit set; then H-SEG910's steps 9 and 10 on CPU 0); the tasks of
//                CPU1_STARTS start through OlyTaSt from
//                CPU 0 (cpu_conn kind 9: bank 1 +0x808 bit 1, CPU 1's CPUCONN proxy for CPU 0, the result on bank 0
//                +0x808 = 2) and each waits (SYS_CA53_PWR_MNG after its init on CPU 0 with A-CA53OFF's window, closed
//                after it); the AV middleware init runs on
//                CPU 0 and its 25 tasks wait on cores 0, 1 and 2, IRQs 303-306 at level 5 on bank 1 (H-CPU1AVM); the shooting screen with the live
//                scene, S1 down and S1 up give the --cpu1 stand-in session's frames; core 1 takes its interrupts and halts
//                between them (cores 2, 3 and 1); --cpu1 native with --cpu3 stand-in gives cores 2 and 1 and the same
//                frames; with --cpu2 stand-in auto gives no core 1; --cpu1 native without native CPU 2 is refused;
//                4.6.18: the 31 on-demand AV tasks (AV_ON_DEMAND) dormant after the shoot, each start site loading its
//                id word, the codec IRQs' callback words 0, every core's ISC node record empty (FILEISCAM's blocker,
//                its init's call site as read);
//                4.6.19: DBG_MESSAGE_CPU1 started in CPU1_STARTS' order (USTART3's 3_r) and DBG_OUT on CPU 0
//                (H-DBGOUT), both waiting; no line through the shoot; in a fresh session 2 s after the open, a print
//                in CPU 1's task context (the firmware's 0x50002d55 run by CPUCALL_CPU1 through CREQ from the test)
//                reaches the lab's prints once, as printed, through CPU 1's buffer, DBG_MESSAGE_CPU1, CPU 0's buffer
//                and DBG_OUT
//   node emu/test/test_cpu1.mjs [--units]
import { fileURLToPath } from 'node:url';

const MOV_ID = [0x30, 0x50, 0x80], ST = (a) => [0xFC, 0x81, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];
const IMM = (v) => [0xFC, 0xCC, v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
export async function cores1Units() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more: [3, 1], quantum: 1000 } });
  const P0 = 0xA3000000, OUT = 0xA3000800, P = { 2: 0xA3000100, 3: 0xA3000180, 1: 0xA3000300 };
  // core 0: its number to OUT, then a loop; cores 2, 3 and 1: theirs to OUT + 4 * n, then a loop
  m.dbgWrite(P0, Uint8Array.from([...MOV_ID, ...ST(OUT), 0x44, 0xCA, 0xFF]));
  for (const n of [2, 3, 1]) m.dbgWrite(P[n], Uint8Array.from([...MOV_ID, ...ST(OUT + 4 * n), 0x48, 0xCA, 0xFF]));
  m.dbgWrite(OUT, new Uint8Array(16).fill(0xEE));
  const regs = m.getRegs(); regs[9] = P0; regs[10] = 0; regs[15] = 0; m.setRegs(regs);
  m.cores.start(P[2], 0); m.cores.start(P[3], 0, {}, 3); m.cores.start(P[1], 0, {}, 1);
  m.cores.interleave = true;
  m.cont({ budget: 10000 }); m.halt();
  const out = m.dbgRead(OUT, 16), u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  ok(u32(out, 0) === 0 && u32(out, 4) === 1 && u32(out, 8) === 2 && u32(out, 12) === 3, `the core numbers: ${[0, 4, 8, 12].map((o) => u32(out, o))}`);
  const s1 = m.cores.state(1), s2 = m.cores.state(), s3 = m.cores.state(3);
  ok(m.cores.others.join() === '2,3,1' && s1.turns >= 9 && s1.turns === s2.turns && s1.turns === s3.turns && s1.insns >= 9000 && !s1.parked,
    `a turn each per quantum: cores ${m.cores.others}, turns ${s2.turns} / ${s3.turns} / ${s1.turns}, core 1 ${s1.insns} instructions`);
  // bank 1 (0x99300000): a doorbell bit from core 0's code raises core 1's request alone
  const P0b = 0xA3000200;
  m.dbgWrite(P0b, Uint8Array.from([...IMM(8), ...ST(0x99300808), ...IMM(4), ...ST(0x99300510), 0x44, 0xCA, 0xFF]));
  const r1 = m.getRegs(); r1[9] = P0b; m.setRegs(r1);
  for (let k = 0; k < 4; k++) m.step();
  ok(m.cores.state(1).irqReq === true && m.cores.state().irqReq === false && m.cores.state(3).irqReq === false && m.devices.intc.presentedMask === 0,
    `bank 1's doorbell raises core 1's request alone (core 1 ${m.cores.state(1).irqReq}, core 2 ${m.cores.state().irqReq}, core 3 ${m.cores.state(3).irqReq})`);
  const m1 = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more: [1], quantum: 1000 } });
  let err = null;
  try { m1.cores.state(3); } catch (e) { err = e.message; }
  ok(m1.cores.others.join() === '2,1' && err !== null && /no core 3/.test(err), `more: [1] alone: cores ${m1.cores.others}, core 3 refused (${err})`);
  return { checks, bad };
}

// the boot's record on core 1 (cpu1.mjs note), in order, through H-CPU1SEG8 and A-DBGSUP, then H-SEG910's two steps on CPU 0
const BOOT_LOG = ['stand-in H-CPU1RELEASE: (0x97f006fc) = 0x77777777', 'skip H-CPU1CACHE: (0x98100408) = 16', 'skip H-CPU1UART: "1"', 'skip K-BOOTSYNC1: 0x50015a61',
  'stand-in K-STARTBITS: (u16)0x97f00000 0x0 -> 0xd', 'start BOOT_CPU1', 'skip H-CPU1UART: "!"', 'start CPUCONN1', 'start CPUCALL1', 'start CONTEST_CPU1',
  'boot idle at 0x50038b09 after 61807 instructions',
  'stand-in H-CPU1SEG8: segment 8\'s step on CPU 1: its 6 constructors (0x516798e9, 0x5167cae9, 0x5167d517, 0x516c11fb, 0x517114ce, 0x51760ef1), the stage word 0x0000007f -> 0x000000ff',
  'stand-in A-DBGSUP: 48 reads and 56 writes of the block 0x99700000 by core 1',
  'stand-in H-SEG910: segment 9\'s step on CPU 0: the stage word 0x000000ff -> 0x000001ff; A-DBGSUP: 48 reads and 56 writes of the block 0x99700000 by CPU 0',
  'stand-in H-SEG910: segment 10\'s step on CPU 0: the stage word 0x000001ff -> 0x000003ff; A-DBGSUP: 22 reads and 74 writes of the block 0x99700000 by CPU 0'];
export async function cpu1Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CPU1_STAND_INS, CPU1_STARTS, KCB1, AVM_TASKS, AVM_IRQS, AVM_IRQ_CALLBACKS, AV_ON_DEMAND, ISC_NODE_RECORDS, ISC_NODE_SIZE, ISC_INIT, ISC_INIT_SITE,
    DBG_OUT_START } = await import('../src/lab/cpu1.mjs');
  const { NativeKernel } = await import('../src/lab/kernel.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { i32 } = await import('../src/util/bytes.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  // the live scene on the shooting screen, 300 ms, S1 down and 600 ms (the AF frame), S1 up and 600 ms. Under control
  // camapp 3 (E143's default since 2026-12-03) the GUI's histogram takes the live scene's bins 117 to 150 ms after it
  // (X, 2026-12-03: its first OSD_DRAW_CPU2 reply then), so a frame at 100 ms, which the idle slices' end puts anywhere
  // in that span with the cores' instructions on machine time, is before or after it by the session's cores; 300 ms
  // is past it. The scene comes past the start's date prompt (the shooting screen, panel 10, in 50 ms slices, at most
  // 1 s): since H-AUDSTART runs before the lens's start (docs/hle-gaps/4.1.md 4.1.37, 4.1.42) the prompt's end (the
  // lens's state event) falls inside the start's step or after it by the session's cores (X: the --cpu3 stand-in
  // session's start ended on panel 10 at 3374.88 ms, the --cpu1 stand-in session's on the prompt at 3372.56), and the
  // frames after a scene given on the prompt differ from those after one given on panel 10
  const shoot = (pl) => {
    const s = pl.session, lab = s.lab;
    let seq = 1;
    const input = (inp) => { const q = seq++; pl.apply({ ...inp, t_wall: pl.wall(), seq: q }); return pl.box.pop(q); };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
    const frame = () => { const [, , w] = s.frame(); return sha(w); };
    const past = lab.lab_time() + 1000e6;
    while (lab.panels.at(-1)?.[1] !== 10 && lab.lab_time() < past) { s.idle_slice(Math.min(past, lab.lab_time() + 50e6)); s.frame(); }
    if (lab.panels.at(-1)?.[1] !== 10) throw new Error('the start\'s date prompt did not give way to the shooting screen within 1 s');
    input({ type: 'scene', change: { liveview: true } });
    idle(300);
    const f0 = frame();
    input({ type: 'key', id: 's1', action: 'down' });
    idle(600);
    const f1 = frame();
    input({ type: 'key', id: 's1', action: 'up' });
    idle(600);
    return [f0, f1, frame()];
  };
  let ref = null;
  {
    const pl = new Player({ ...args, cpu1: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session, used = pl.stand_ins_in_use();
      ok(s.lab.sim.m.cores.others.join() === '2,3' && s.cpu1 === null && pl.opts().cpu1 === 'stand-in' && !used.includes('H-CPU1TASKS'),
        `stand-in: no core 1 (${s.lab.sim.m.cores.others}), no CPU 1 stand-ins`);
      ref = shoot(pl);
      ok(new Set(ref).size === 3, `stand-in: S1 down and up change the frame (${ref})`);
    } catch (e) { bad.push(`stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, c1 = s.cpu1, lab = s.lab, st = c1.status(), used = pl.stand_ins_in_use(), intc = lab.nk.intc;
      const boot = s.steps.flatMap((x) => x.cpu1 ?? []).map(([k, d]) => `${k} ${d}`);
      ok(!('cpu1' in pl.opts()) && CPU1_STAND_INS.every((x) => used.includes(x)), `native by default: the option and the stand-ins (${used.filter((x) => /CPU1|BOOTSYNC1|CFLUSH1|DBGSUP|CA53OFF/.test(x))})`);
      ok(st.boot.kind === 'halt' && st.boot.pc === '0x50038b09' && !st.parked && st.interleave && lab.sim.m.cores.others.join() === '2,3,1' && s.cpu3 !== null,
        `native: core 1 boots to the idle loop's halt 0x50038b09 (${JSON.stringify(st.boot)}, parked ${st.parked})`);
      ok(JSON.stringify(boot.slice(0, BOOT_LOG.length)) === JSON.stringify(BOOT_LOG), `native: the boot's record ${JSON.stringify(boot.slice(0, BOOT_LOG.length + 1))}`);
      const k1 = new NativeKernel(lab, 1), tasks = k1.tasks();
      const want = CPU1_STARTS.map(([, , , name]) => name), got = c1.tasks_started.map(([, name]) => name);
      const ids = c1.tasks_started.map(([id]) => Number(id));
      ok(k1.kcb_addr === KCB1 && tasks.size >= 97 && JSON.stringify(got) === JSON.stringify(want) && ids.every((id) => (k1.state(id) & 0xF) === 4),
        `native: CPU 1's kernel has ${tasks.size} tasks; started ${JSON.stringify(c1.tasks_started)}, each waiting (${ids.map((id) => k1.state(id))})`);
      // the doorbells: CPU 0 to bank 1 +0x808 (the CREQs from CPU 0: 8; cpu_conn calls: 1), CPU 1's proxy to bank 0 (+0x808 = 2, the return)
      const [, rows] = intc.xcpu(0), bank1 = new Set(rows.filter(([b]) => b === 1).map(([, v]) => v));
      const proxy = [...c1.run_devices].flatMap(([, e]) => e.first).filter(([d, a, v]) => d === 'W' && a === '0x99200808' && v === '0x00000002');
      ok(c1.seg8.length === 6 && bank1.has(8) && bank1.has(1) && proxy.length > 0,
        `native: the doorbells, bank 1 sets ${[...bank1]}, CPU 1's replies to bank 0 ${proxy.length}, segment 8's constructors ${c1.seg8.length}`);
      // H-CPU1AVM: the AV init's 25 tasks waiting on CPUs 0, 1 and 2, its IRQs attached to CPU 1 alone; A-DBGSUP's window
      // closed again and the step's words written (the highest segment 8, stage 8's bit)
      const avLog = boot.find((x) => x.startsWith('init H-CPU1AVM')), lv = lab.sim.m.devices.intc.level, sim = lab.sim;
      const avState = c1.av_tasks.map(([id, core]) => new NativeKernel(lab, core).state(Number(id)) & 0xF);
      const open = (base) => [...Array(32).keys()].some((i) => sim.u32(0x89900100 + 12 * i) === base && (sim.u32(0x89900108 + 12 * i) & 1));
      const window = open(0x99700000) || open(0x98808000), off = c1.ca53off;
      ok(avLog === 'init H-CPU1AVM: the AV init 0x50527bcf on CPU 0, 25 tasks waiting (CPU 0 2, CPU 1 22, CPU 2 1)' && c1.av_tasks.length === AVM_TASKS.length && avState.every((x) => x === 4)
        && AVM_IRQS.every((irq) => lv[1][irq] === 0x20 && lv[0][irq] === 0 && lv[2][irq] === 0 && lv[3][irq] === 0),
        `native: H-CPU1AVM (${avLog}; states ${avState}; IRQ levels ${AVM_IRQS.map((irq) => [0, 1, 2, 3].map((b) => lv[b][irq]))})`);
      // H-SEG910's steps 9 and 10 follow segment 8's (docs/hle-gaps/4.6.md 4.6.21): the highest segment 10, the word 0x3ff
      ok(!window && sim.u32(0xA32DF1FC) === 10 && sim.u32(0xA32DF1F4) === 0x3ff && c1.dbgsup.reads.join() === '0,48,0,0' && c1.dbgsup.writes.join() === '0,56,0,0',
        `native: A-DBGSUP's window closed (${window}), core 1's accesses ${JSON.stringify(c1.dbgsup)}, the highest segment ${sim.u32(0xA32DF1FC)}, the stage word 0x${sim.u32(0xA32DF1F4).toString(16)}`);
      // A-CA53OFF: SYS_CA53_PWR_MNG's init on CPU 0 read 0x98808048 and the status 0x9880804c and wrote 0x98808048 once
      ok(off !== null && off.reads.join() === '2,0,0,0' && off.writes.join() === '1,0,0,0' && boot.includes('stand-in A-CA53OFF: 2 reads and 1 writes of 0x98808000..0x98808fff by CPU 0 in SYS_CA53_PWR_MNG\'s init'),
        `native: A-CA53OFF (${JSON.stringify(off)})`);
      const got2 = shoot(pl), after = c1.status();
      ok(ref !== null && JSON.stringify(got2) === JSON.stringify(ref), `native: the frames as the --cpu1 stand-in session's (${got2} vs ${ref})`);
      ok(after.presented === after.accepted && after.wakes > 0 && !after.parked && ids.every((id) => (k1.state(id) & 0xF) === 4)
        && c1.av_tasks.every(([id, core]) => (new NativeKernel(lab, core).state(Number(id)) & 0xF) === 4),
        `native: core 1 takes its interrupts and halts between them, its tasks still wait (${JSON.stringify({ presented: after.presented, accepted: after.accepted, wakes: after.wakes, pc: after.pc })})`);
      // 4.6.18: the AV back end's on-demand tasks, each site loading its id word (D), all dormant after the live scene and
      // S1 (no movie pipeline), the codec IRQs' callback words empty; FILEISCAM's ISC records empty (the init the CA53
      // start posts, its call site as read); DBG_MESSAGE_CPU1 started from here (USTART3's start) and waiting
      const site = (pc, word) => { const b = sim.read(runtime(pc), 6); return b[0] === 0xFC && (b[1] & 0xFC) === 0xAC && i32(b, 2) >>> 0 === word >>> 0; };
      const demand = AV_ON_DEMAND.map(([word, name, pc]) => {
        const b = sim.read(word, 2), id = b[0] | b[1] << 8;
        return [name, id, k1.state(id), site(pc, name.startsWith('AVMDL_THREAD') ? AV_ON_DEMAND[0][0] : word)];   // the pool loads the first word
      });
      const avmdl = demand.slice(0, 21).map(([, id]) => id), base = avmdl[0];
      ok(demand.length === 31 && demand.every(([, id, st, s]) => ((id >> 12) & 3) === 1 && st === 0x10 && s) && avmdl.every((id, k) => id === base + k) && base === 0x102a
        && demand.slice(22).map(([, id]) => id).join() === [0x1051, 0x1052, 0x1056, 0x1053, 0x1057, 0x1054, 0x1058, 0x1055, 0x1059].join(),
        `native: the 31 on-demand AV tasks dormant, their start sites as read (${JSON.stringify(demand.filter(([, id, st, s]) => st !== 0x10 || !s || ((id >> 12) & 3) !== 1))})`);
      const cbs = AVM_IRQ_CALLBACKS.flatMap(([, w0, w1]) => [sim.u32(w0), sim.u32(w1)]);
      ok(cbs.every((v) => v === 0), `native: the codec IRQs' callback words are empty (${cbs.map((v) => v.toString(16))})`);
      const rec = [0, 1, 2, 3].map((n) => { const r = ISC_NODE_RECORDS + ISC_NODE_SIZE * n; return sim.u32(r + 44 + 4 * sim.read(r, 1)[0]); });
      const call = sim.read(runtime(ISC_INIT_SITE), 5);
      ok(rec.every((p) => p === 0) && call[0] === 0xDD && ((runtime(ISC_INIT_SITE) + i32(call, 1)) >>> 0) === runtime(ISC_INIT),
        `native: the ISC node records empty (${rec.map((p) => p.toString(16))}), the ISC init called at ${ISC_INIT_SITE.toString(16)}`);
      // 4.6.19: DBG_MESSAGE_CPU1 (0x9023) started after FACE_BEAUTY (the names' order above) and DBG_OUT (0x8095) on CPU 0,
      // each waiting; no line reached DBG_OUT in the session so far (no default session prints on CPUs 1..3, X)
      const k0 = new NativeKernel(lab, 0), dbgMsg = c1.tasks_started.find(([, n]) => n === 'DBG_MESSAGE_CPU1');
      const outId = (() => { const b = sim.read(DBG_OUT_START[0], 2); return b[0] | b[1] << 8; })();
      const dbgPrints = () => lab.kernel.events.filter((e) => e[0] === 'print' && e[1] === 'dbg_out').map((e) => e[2]);
      ok(dbgMsg?.[0] === '0x9023' && (k1.state(0x9023) & 0xF) === 4 && c1.dbg_out === 0x8095 && outId === 0x8095 && (k0.state(0x8095) & 0xF) === 4
        && used.includes('H-DBGOUT') && boot.includes('start H-DBGOUT: DBG_OUT 0x8095 through OlyTaSt on CPU 0') && c1.dbg_lines.length === 0 && dbgPrints().length === 0,
        `native: DBG_MESSAGE_CPU1 and DBG_OUT started, waiting, no line yet (${JSON.stringify(dbgMsg)}, states ${k1.state(0x9023)} / ${k0.state(0x8095)}, lines ${JSON.stringify(c1.dbg_lines)})`);
    } catch (e) { bad.push(`native: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  {
    // 4.6.19: a print on CPU 1 in task context reaches the lab's prints. No default session prints on CPUs 1..3 (X), so
    // the test makes one: CREQ(1, fn, line) from CPU 0 (H-CPU1SEG8's call), and CPUCALL_CPU1 calls fn with a0 = the line
    // through `calls`; fn is a trampoline in the lab's scratch (add -4,sp; call 0x50002d55,[a2,a3],28, as the firmware's
    // callers call it, 0x50002ee7; add 4,sp; rets), so the firmware's print runs natively on core 1: its task-context path
    // puts the line in CPU 1's buffer (0x50002dbf), DBG_MESSAGE_CPU1 forwards it to CPU 0's, DBG_OUT takes it and
    // H-DBGOUT records it. The line lies in RAM (>= 0xa0000000), which the print sends as it is (0x50002d7d). The print
    // comes 2 s after the open, with no input: after the shoot above core 1 spins in its cross-CPU wait 0x50017bdd while
    // CPU 0, at its idle point, holds DBG_OUT's wake in its pending list (docs/hle-gaps/4.6.md 4.6.19 Open)
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, c1 = s.cpu1, lab = s.lab, sim = lab.sim, k0 = new NativeKernel(lab, 0), k1 = new NativeKernel(lab, 1);
      for (let i = 0; i < 40; i++) { s.idle_slice(lab.lab_time() + 50e6); s.frame(); }
      const dbgPrints = () => lab.kernel.events.filter((e) => e[0] === 'print' && e[1] === 'dbg_out').map((e) => e[2]);
      const before = dbgPrints().length;
      const line = 'om-emu: a print on CPU 1\n', lb = new Uint8Array(128);
      for (let i = 0; i < line.length; i++) lb[i] = line.charCodeAt(i);
      const at = lab.alloc(lb), tramp = lab.alloc(new Uint8Array(16), 16), rel = (runtime(0x50002D55) - tramp - 3) | 0;
      sim.write(tramp, Uint8Array.from([0xF8, 0xFE, 0xFC, 0xDD, rel & 0xff, (rel >> 8) & 0xff, (rel >> 16) & 0xff, rel >>> 24, 0x30, 0x1C, 0xF8, 0xFE, 0x04, 0xF0, 0xFC]));
      const creq = lab.call(0x50036120, { d0: 1, a0: tramp, a1: at }, null, [0xF0, 0x38], 200000);
      s.settle('test: a print on CPU 1');
      for (let i = 0; i < 3; i++) { s.idle_slice(lab.lab_time() + 10e6); s.frame(); }
      ok(before === 0 && (creq.d0 | 0) === 0 && JSON.stringify(dbgPrints()) === JSON.stringify([line]) && JSON.stringify(c1.dbg_lines.map(([t]) => t)) === JSON.stringify([line])
        && !c1.status().parked && (k1.state(0x9023) & 0xF) === 4 && (k0.state(0x8095) & 0xF) === 4,
        `a print on CPU 1 reaches the lab's prints through DBG_MESSAGE_CPU1 and DBG_OUT (before ${before}, CREQ ${creq.d0 | 0}, prints ${JSON.stringify(dbgPrints())}, states ${k1.state(0x9023)} / ${k0.state(0x8095)})`);
    } catch (e) { bad.push(`a print on CPU 1: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    const pl = new Player({ ...args, cpu1: 'native', cpu3: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session, got = shoot(pl);
      ok(s.lab.sim.m.cores.others.join() === '2,1' && s.cpu3 === null && pl.opts().cpu1 === 'native' && !s.cpu1.status().parked && JSON.stringify(got) === JSON.stringify(ref),
        `--cpu1 native with --cpu3 stand-in: cores ${s.lab.sim.m.cores.others}, the frames ${got} (${ref})`);
    } catch (e) { bad.push(`with --cpu3 stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    // auto follows CPU 2: with --cpu2 stand-in no core 1 and no error
    const pl = new Player({ ...args, cpu2: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session;
      ok(s.cpu1 === null && !(s.lab.sim.m.cores?.others ?? []).includes(1), `--cpu2 stand-in: no core 1 (${s.lab.sim.m.cores?.others ?? 'no cores'})`);
    } catch (e) { bad.push(`--cpu2 stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    let err = null;
    try { const pl = new Player({ ...args, cpu2: 'stand-in', cpu1: 'native' }, env); pl.open_session(); pl.close_session(); } catch (e) { err = e.message; }
    ok(err !== null && /--cpu1 native: needs CPU 2 native/.test(err), `--cpu1 native with --cpu2 stand-in is refused (${err?.slice(0, 200)})`);
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = await cores1Units();
  console.log(`the machine's core 1: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  if (!process.argv.includes('--units')) {
    const r = await cpu1Session();
    console.log(`CPU 1 natively: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
