// CPU 1 natively (--cpu1 native, src/lab/cpu1.mjs, src/core/cores.mjs; docs/hle-gaps/4.6.md 4.6.16), E143:
//   cores1Units  (no firmware) a machine with the cores option's more: [3, 1]: each core reads its own core number at
//                0x8050; core 0's quantum gives cores 2, 3 and 1 a turn each; a doorbell on bank 1 raises core 1's
//                request and none of the others'; with more: [1] alone the machine has cores 0, 2 and 1
//   cpu1Session  a default session has no core 1 (cores 2 and 3, CPU 3 being native by default); with --cpu1 native core 1 runs CPU 1 from its entry 0x50008b7c through
//                its kernel (K-BOOTSYNC1, K-STARTBITS) to its idle loop's halt 0x50038b09, the record of its boot as
//                read, its 97 static tasks created; segment 8's six constructors run on it through CREQ from CPU 0
//                (H-CPU1SEG8: the doorbell bank 1 +0x808 bit 8, CPUCALL_CPU1 in task context); the tasks of
//                CPU1_STARTS start through OlyTaSt from CPU 0 (cpu_conn kind 9: bank 1 +0x808 bit 1, CPU 1's CPUCONN
//                proxy for CPU 0, the result on bank 0 +0x808 = 2) and each waits; the shooting screen with the live
//                scene, S1 down and S1 up give the default session's frames; core 1 takes its interrupts and halts
//                between them; with --cpu3 native as well cores 2, 3 and 1 boot and the frames are the same;
//                --cpu1 native without native CPU 2 is refused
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

// the boot's record on core 1 (cpu1.mjs note), in order, through H-CPU1SEG8
const BOOT_LOG = ['stand-in H-CPU1RELEASE: (0x97f006fc) = 0x77777777', 'skip H-CPU1CACHE: (0x98100408) = 16', 'skip H-CPU1UART: "1"', 'skip K-BOOTSYNC1: 0x50015a61',
  'stand-in K-STARTBITS: (u16)0x97f00000 0x0 -> 0xd', 'start BOOT_CPU1', 'skip H-CPU1UART: "!"', 'start CPUCONN1', 'start CPUCALL1', 'start CONTEST_CPU1',
  'boot idle at 0x50038b09 after 61807 instructions',
  'stand-in H-CPU1SEG8: segment 8\'s 6 constructors on CPU 1 (0x516798e9, 0x5167cae9, 0x5167d517, 0x516c11fb, 0x517114ce, 0x51760ef1)'];
export async function cpu1Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CPU1_STAND_INS, CPU1_STARTS, KCB1 } = await import('../src/lab/cpu1.mjs');
  const { NativeKernel } = await import('../src/lab/kernel.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  // the live scene on the shooting screen, 100 ms, S1 down and 600 ms (the AF frame), S1 up and 600 ms
  const shoot = (pl) => {
    const s = pl.session, lab = s.lab;
    let seq = 1;
    const input = (inp) => { const q = seq++; pl.apply({ ...inp, t_wall: pl.wall(), seq: q }); return pl.box.pop(q); };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
    const frame = () => { const [, , w] = s.frame(); return sha(w); };
    input({ type: 'scene', change: { liveview: true } });
    idle(100);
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
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, used = pl.stand_ins_in_use();
      ok(s.lab.sim.m.cores.others.join() === '2,3' && s.cpu1 === null && !('cpu1' in pl.opts()) && !used.includes('H-CPU1TASKS'),
        `default: no core 1 (${s.lab.sim.m.cores.others}), no CPU 1 stand-ins`);
      ref = shoot(pl);
      ok(new Set(ref).size === 3, `default: S1 down and up change the frame (${ref})`);
    } catch (e) { bad.push(`default: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    const pl = new Player({ ...args, cpu1: 'native' }, env);
    try {
      pl.open_session();
      const s = pl.session, c1 = s.cpu1, lab = s.lab, st = c1.status(), used = pl.stand_ins_in_use(), intc = lab.nk.intc;
      const boot = s.steps.flatMap((x) => x.cpu1 ?? []).map(([k, d]) => `${k} ${d}`);
      ok(pl.opts().cpu1 === 'native' && CPU1_STAND_INS.every((x) => used.includes(x)), `native: the option and the stand-ins (${used.filter((x) => /CPU1|BOOTSYNC1|CFLUSH1/.test(x))})`);
      ok(st.boot.kind === 'halt' && st.boot.pc === '0x50038b09' && !st.parked && st.interleave && lab.sim.m.cores.others.join() === '2,3,1',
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
      const got2 = shoot(pl), after = c1.status();
      ok(ref !== null && JSON.stringify(got2) === JSON.stringify(ref), `native: the frames as the default session's (${got2} vs ${ref})`);
      ok(after.presented === after.accepted && after.wakes > 0 && !after.parked && ids.every((id) => (k1.state(id) & 0xF) === 4),
        `native: core 1 takes its interrupts and halts between them, its tasks still wait (${JSON.stringify({ presented: after.presented, accepted: after.accepted, wakes: after.wakes, pc: after.pc })})`);
    } catch (e) { bad.push(`native: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  {
    const pl = new Player({ ...args, cpu1: 'native', cpu3: 'native' }, env);
    try {
      pl.open_session();
      const s = pl.session, got = shoot(pl);
      ok(s.lab.sim.m.cores.others.join() === '2,3,1' && s.cpu3 !== null && !s.cpu1.status().parked && !s.cpu3.status().parked && JSON.stringify(got) === JSON.stringify(ref),
        `with --cpu3 native: cores ${s.lab.sim.m.cores.others}, the frames ${got} (${ref})`);
    } catch (e) { bad.push(`with --cpu3 native: ${e.message.slice(0, 600)}`); }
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
