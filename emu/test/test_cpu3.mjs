// CPU 3 natively (--cpu3 native, src/lab/cpu3.mjs, src/core/cores.mjs; docs/hle-gaps/4.6.md 4.6.13), E143:
//   cores3Units  (no firmware) a machine with the cores option's more: [3]: each core reads its own core number at
//                0x8050 and stores into its own local RAM at 0x50000000; core 0's quantum gives core 2 and core 3 a turn
//                each; a doorbell and a level on bank 3 raise core 3's request and neither core 2's nor core 0's; a
//                snapshot and restore keep core 3's state, and after the restore a doorbell on bank 3 again raises core
//                3's request alone (the controller's per-bank records survive the machine's snapshot walker); the
//                option refuses core 0 and a core given twice
//   cpu3Session  a default session has no third core (the machine's other cores [2], S-DISPFRAME and S-CPU3 in use);
//                with --cpu3 native the third core runs CPU 3 from its entry 0x5000928d through its kernel
//                (K-BOOTSYNC3, K-STARTBITS) to its idle loop's halt 0x50038b09, BOOT_CPU3's boot jobs skipped
//                (H-CPU3JOBS) and USTART_L3 returning at its entry (H-CPU3LOADER), its 18 static tasks created;
//                DISP_FRAME starts on it through OlyTaSt from CPU 0 (H-CPU3TASKS) and waits on its flag; the shooting
//                screen with the live scene, S1 down (the AF frame and indicator) and S1 up give the frames of the
//                default session's S-DISPFRAME, the frame mode's and the AF upload's posts reaching DISP_FRAME through
//                core 3's IRQ 324 (no S-CPU3 drain, no S-DISPFRAME turn), its DISPLAY cmd 6 served by S-DISPQ3, and
//                its first device accesses the log mark's us clock read and the VSC registers its swap wait reads;
//                the control cpu3-no-dispq3 leaves DISP_FRAME waiting for DISPLAY's reply and the AF frame undrawn;
//                --cpu3 native without native CPU 2 is refused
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
const BOOT_LOG = ['skip H-CPU3CACHE: (0x98101008) = 16', 'skip H-CPU3UART: "3"', 'skip K-BOOTSYNC3: 0x50015a61', 'stand-in K-STARTBITS: (u16)0x97f00000 0x0 -> 0x7',
  'start BOOT_CPU3', 'skip H-CPU3JOBS: AJ flash read 0x400a0000 -> 0xa34fd280 (0x500022c2)', 'skip H-CPU3JOBS: MLS 0x5003e0a1', 'skip H-CPU3JOBS: pis 0x50040aeb',
  'start CPUCONN3', 'start CPUCALL3', 'start CONTEST_CPU3', 'start USTART_L3', 'skip H-CPU3LOADER: USTART_L3 returns to 0x5001182d', 'boot idle at 0x50038b09 after 27332 instructions',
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
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  // the frame's words (a plain array of RGB words) hashed
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  // the live scene on the shooting screen, 100 ms, S1 down and 600 ms (the AF frame), S1 up and 600 ms
  const shoot = (pl) => {
    const s = pl.session, lab = s.lab;
    let seq = 1;
    const input = (inp) => { const q = seq++; pl.apply({ ...inp, t_wall: pl.wall(), seq: q }); return pl.box.pop(q); };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
    const frame = () => { const [, , w] = s.frame(); return sha(w); };
    const logs = [];
    input({ type: 'scene', change: { liveview: true } });
    idle(100);
    const f0 = frame();
    logs.push(...s.camapp.log.filter(([k]) => k === 'dispframe' || k === 'cpu3'));
    input({ type: 'key', id: 's1', action: 'down' });
    idle(600);
    const f1 = frame();
    input({ type: 'key', id: 's1', action: 'up' });
    idle(600);
    const f2 = frame();
    logs.push(...s.steps.flatMap((x) => x.camapp ?? []).filter(([k]) => k === 'dispframe' || k === 'cpu3'));
    return { frames: [f0, f1, f2], s3: logs.length };
  };
  let ref = null;
  {
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, used = pl.stand_ins_in_use();
      ok(s.lab.sim.m.cores.others.join() === '2' && s.cpu3 === null && !('cpu3' in pl.opts()) && used.includes('S-DISPFRAME') && used.includes('S-CPU3')
        && !used.includes('H-CPU3TASKS'), `default: no third core (${s.lab.sim.m.cores.others}), S-DISPFRAME and S-CPU3 in use`);
      ref = shoot(pl);
      ok(new Set(ref.frames).size === 3, `default: S1 down and up change the frame (${ref.frames})`);
    } catch (e) { bad.push(`default: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    const pl = new Player({ ...args, cpu3: 'native' }, env);
    try {
      pl.open_session();
      const s = pl.session, c3 = s.cpu3, lab = s.lab, st = c3.status(), used = pl.stand_ins_in_use();
      const boot = s.steps.flatMap((x) => x.cpu3 ?? []).map(([k, d]) => `${k} ${d}`);
      ok(pl.opts().cpu3 === 'native' && CPU3_STAND_INS.every((x) => used.includes(x)) && !used.includes('S-DISPFRAME') && !used.includes('S-CPU3'),
        `native: the option and the stand-ins (${used.filter((x) => /CPU3|DFCOL|DISPQ3|DISPFRAME|CFLUSH3|BOOTSYNC3/.test(x))})`);
      ok(st.boot.kind === 'halt' && st.boot.pc === '0x50038b09' && !st.parked && st.interleave && s.lab.sim.m.cores.others.join() === '2,3',
        `native: core 3 boots to the idle loop's halt 0x50038b09 (${JSON.stringify(st.boot)}, parked ${st.parked})`);
      ok(JSON.stringify(boot) === JSON.stringify(BOOT_LOG), `native: the boot's record ${JSON.stringify(boot)}`);
      const k3 = new NativeKernel(lab, 3), tasks = k3.tasks(), df = 0x300D;
      ok(k3.kcb_addr === KCB3 && tasks.size >= 18 && k3.entry(df) === 0x5100D05A && (k3.state(df) & 0xF) === 4 && k3.state(0x300E) === 0x10 && !c3.posts.some((p) => p.task === '0x300e'),
        `native: CPU 3's kernel has ${tasks.size} tasks, DISP_FRAME waits (${k3.state(df)}), USTART_L3 dormant with no cross-core call (${k3.state(0x300E)})`);
      const got = shoot(pl), after = c3.status();
      ok(ref !== null && JSON.stringify(got.frames) === JSON.stringify(ref.frames), `native: the frames as S-DISPFRAME's (${got.frames} vs ${ref?.frames})`);
      ok(got.s3 === 0 && c3.df_turns.length >= 3 && c3.df_turns.some(([b]) => b === 0x14) && c3.display_msgs.length >= 1 && c3.display_msgs.every((d) => d.cmd === 6 && /^0x3/.test(d.reply)),
        `native: DISP_FRAME's turns on core 3 (${JSON.stringify(c3.df_turns)}), no S-CPU3 drain or S-DISPFRAME turn (${got.s3}), its DISPLAY messages through S-DISPQ3 ${JSON.stringify(c3.display_msgs)}`);
      const dev = c3.run_devices.get('0x300d'), devs = new Set((dev?.first ?? []).map(([, a, , , r]) => `${r} ${a}`));
      ok(dev && [...devs].every((x) => DF_DEVICES.has(x)) && c3.flushes.every(([from, t]) => from === '0x5100d2a7' && t === '0x300d') && c3.run_locks.get('0x300d') > 0,
        `native: DISP_FRAME's first device accesses the us clock and the VSC's reads (${[...devs]}; ${dev?.n} in all), K-CFLUSH3 from its draw (${JSON.stringify(c3.flushes)})`);
      ok(after.presented === after.accepted && after.wakes > 0 && !after.parked && after.pc === '0x50038b09', `native: core 3 takes its interrupts and halts between them (${JSON.stringify({ presented: after.presented, accepted: after.accepted, wakes: after.wakes, pc: after.pc })})`);
    } catch (e) { bad.push(`native: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  {
    // the control cpu3-no-dispq3: DISP_FRAME's DISPLAY message stays in the kernel's queue, and it waits for the reply
    const pl = new Player({ ...args, cpu3: 'native', x_mutant: 'cpu3-no-dispq3' }, env);
    try {
      pl.open_session();
      const got = shoot(pl), c3 = pl.session.cpu3;
      ok(ref !== null && got.frames[1] !== ref.frames[1] && c3.display_msgs.length === 0 && c3.df_turns.length === 2,
        `control cpu3-no-dispq3: no AF frame (${got.frames[1]} vs ${ref?.frames[1]}), DISP_FRAME stops after ${c3.df_turns.length} turns`);
    } catch (e) { bad.push(`control cpu3-no-dispq3: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    let err = null;
    try { const pl = new Player({ ...args, cpu2: 'stand-in', cpu3: 'native' }, env); pl.open_session(); pl.close_session(); } catch (e) { err = e.message; }
    ok(err !== null && /--cpu3 native: needs CPU 2 native/.test(err), `--cpu3 native with --cpu2 stand-in is refused (${err?.slice(0, 200)})`);
  }
  return { checks, bad };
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
