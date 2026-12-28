// CPU 2 natively (--cpu2 native, src/lab/cpu2.mjs, src/core/cores.mjs; docs/hle-gaps/4.6.md 4.6.1, 4.6.2), E143:
//   cpu2Session  a default session has no second core (the machine's cores null, no cpu2 option, S-CPU2 serves the
//                Super Control Panel's post); with --cpu2 native CPU 0's CPUCONN_CPU0 and CPUCALL_CPU0 start and wait
//                (H-CPUCONN0), then the second core runs CPU 2 from its entry 0x50008f01 through its kernel
//                (K-BOOTSYNC2, K-STARTBITS) to its idle loop's halt 0x50038b09 with its 37 static tasks (and CPUCONN's
//                proxy) created and its init task's starts made, USTART_L2 returning at its entry (H-CPU2LOADER) with
//                no cross-core call, its first device accesses as recorded; WB_MOV, MVR_MAIN, SDET, OSD_DRAW_CPU2, MVR_ENC and MVR_MOVIE
//                started through OlyTaSt from CPU 0 (H-CPU2TASKS) and waiting at their own waits with no device
//                access but the kernel's ISC lock byte (and, under control camapp 3, E143's default, OSD_DRAW_CPU2's
//                replies to the GUI's histogram sends, each taken, and WB_MOV's to TAKE's requests, test_wbmov.mjs);
//                AUD_WAKEUP and AUD_LEVEL_MONITOR started on it through CPUCONN's proxy at AUD_MAIN's start,
//                AUD_WAKEUP's power-on list written to S-WM8946 from core 2 and its reply posted by it, with no
//                S-AUDCPU2 (the control cpu2-no-audwakeup: the stand-in answers again), and the Super
//                Control Panel's posts answered by it with the frame and the reply bytes of the default session's
//                S-CPU2; the control cpu2-no-audmon (that task stood in) leaves the GUI waiting, which the step's check
//                reports; the halt word set, core 2 halts itself every pass of its idle loop, and the loop serves the
//                halt commands the test writes into CPU 2's slot of 0x97f000f0 (no CPU 0 writer is known): 0x40002
//                clears the halt word 0x97f00100 and the slot and sets 0x97f0010c (core 2 then sleeps at the loop's
//                head, H-CPU2POLL), 0x40001 sets the halt word again (D 0x50038a77..0x50038b27; the core goes on from
//                its halt when the interrupt that woke it returns)
//   cpu2Histogram  under control camapp 3 the GUI's drawHistogram sends go to OSD_DRAW_CPU2 on core 2, which draws
//                bin 5's column (the firmware's bins with IMG1 off) in both histogram buffers and answers each through
//                CPU 0's CPUCONN (the reply's cross-core send its only device accesses besides the kernel's lock),
//                where a camapp 3 session with --cpu2 stand-in leaves the background; the control cpu2-loader
//                (USTART_L2 natively) stops the open; the same options without it open, H-CPU2LOADER skipping USTART_L2
//   coresUnits   (no firmware) the machine's second core on a blank image: each core reads its own core number at
//                0x8050, core 2 stores into its local RAM at 0x50000000 while core 0's store there is its own page's
//                (A-FLASHRAM, the default --cpu-faults lenient) and its flash view past that page refuses one, the
//                interleave gives core 2 a turn of the quantum per quantum of core 0, a doorbell on bank 2 and then
//                its level raise core 2's request (the level write recomputes it) and not core 0's, and the machine
//                refuses a snapshot; an IPI core 2 raises for core 0 in its turn is taken after core 0's next
//                instruction (insns 1001) with the TB mode, the one-instruction mode and budget pauses alike, and
//                one core 0 raises for core 2 between core 2's turns after core 2's next instruction in both modes
//   coresWatchUnits  (no firmware) a stopping watchpoint hit by any core (its comment below)
//   node emu/test/test_cpu2.mjs
import { fileURLToPath } from 'node:url';
import { cpuFaultCounts, resetCpuFaultHits } from '../src/core/cpufaults.mjs';

// MN10300 code: mov (0x8050),d0; mov d0,(abs32); mov imm32,d0; inc d1 / d2; bra to the inc
const MOV_ID = [0x30, 0x50, 0x80], ST = (a) => [0xFC, 0x81, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];
const LD = (a) => [0xFC, 0xA4, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];   // mov (abs32),d0
const IMM = (v) => [0xFC, 0xCC, v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
// A stopping watchpoint hit by any core ends core 0's continue after the access (machine.mjs watchHooks, Cores._turns), on
// a blank image, with the lab clock's two forms, cores 2 and 3 and a quantum of 200. Each core stores its number + 1 to one
// watched word once: core 2 at its instruction 101, core 3 at its 51st, core 0 at its 601st:
//   - the stops come in the order of the accesses, each naming its core, with the other cores held where they were;
//   - after the last one, core 0 at a breakpoint, every core has run what it runs without a watchpoint (the control, and
//     with a logging one); a snapshot at the first stop brings back the turns still owed;
//   - a hit in a turn the lab runs outside a continue (Cores.idleTurn) ends the next continue before its first
//     instruction, and is reported by the next step; the woken turn's (A-COREWAKE) ends the continue at once
export async function coresWatchUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const P0 = 0xA3000000, P2 = 0xA3010000, P3 = 0xA3020000, W = 0xA3100000, NOP = 0xCB, LOOP = [0x44, 0xCA, 0xFF];
  const nops = (n) => Array(n).fill(NOP);
  // core 0: 600 nops (its value set with its registers), the store, 1000 more, then the breakpoint
  const END = P0 + 600 + 6 + 1000;
  const mk = ({ time, oneInsn = false, stop = null }) => {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, oneInsn, cores: { second: 2, more: [3], quantum: 200 }, time: time ? { nsPerInsn: 1 } : null });
    m.dbgWrite(P0, Uint8Array.from([...nops(600), ...ST(W), ...nops(1010)]));
    m.dbgWrite(P2, Uint8Array.from([...nops(100), ...ST(W), ...LOOP]));
    m.dbgWrite(P3, Uint8Array.from([...nops(50), ...ST(W), ...LOOP]));
    const r = m.getRegs(); r[0] = 1; r[9] = P0; r[10] = 0; r[15] = 0; m.setRegs(r);
    m.cores.start(P2, 0); m.cores.start(P3, 0, {}, 3);
    m.cores.regs(2)[0] = 3; m.cores.regs(3)[0] = 4;
    m.cores.interleave = true;
    m.setBreakpoints([END]);
    if (stop !== null) m.setWatchpoints([{ id: 'w', lo: W, hi: W + 4, kind: 2, stop }]);
    return m;
  };
  const insns = (m) => [m.getRegs()[15], m.cores.state(2).insns, m.cores.state(3).insns];
  const at = (m) => { const h = m.watchHit(); return `${m.lastStop().kind} ${h === null ? null : `core ${h.core} value ${h.value} pc ${(h.pc >>> 0).toString(16)}`} at ${insns(m)}`; };
  const WANT = [`watch core 2 value 3 pc ${(P2 + 100).toString(16)} at 200,101,0`, `watch core 3 value 4 pc ${(P3 + 50).toString(16)} at 200,200,51`,
    `watch core 0 value 1 pc ${(P0 + 600).toString(16)} at 601,600,600`];
  const FINAL = 'break null at 1601,1600,1600';
  for (const time of [false, true]) {
    for (const oneInsn of [false, true]) {
      const what = `${time ? 'machine time' : 'lab time'}${oneInsn ? ', one-instruction mode' : ''}`;
      const m = mk({ time, oneInsn, stop: true }), got = [];
      let snap = null;
      for (let k = 0; k < 4; k++) { m.cont(); got.push(at(m)); if (k === 0) snap = m.snapshot(); }
      ok(JSON.stringify(got) === JSON.stringify([...WANT, FINAL]), `${what}: the stops ${JSON.stringify(got)}, want ${JSON.stringify([...WANT, FINAL])}`);
      const t = m.devices.clock.t;
      ok(('sched' in m.devices) === time && (t > 0) === time, `${what}: a scheduler ${'sched' in m.devices}, the lab clock at ${t}`);
      m.restore(snap);
      m.cont();
      ok(at(m) === WANT[1], `${what}: after a restore of the first stop: ${at(m)}, want ${WANT[1]}`);
      for (const stop of [null, false]) {
        const c = mk({ time, oneInsn, stop });
        c.cont();
        const log = c.drainWatchLog().map((h) => h.value);
        ok(at(c) === FINAL && c.devices.clock.t === t && JSON.stringify(log) === (stop === null ? '[]' : '[3,4,1]'),
          `${what}: control, ${stop === null ? 'no watchpoint' : 'a logging one'}: ${at(c)}, log ${JSON.stringify(log)}, clock ${c.devices.clock.t} (with the stops ${t})`);
      }
    }
    // a turn outside a continue
    const m = mk({ time, stop: true });
    m.cores.idleTurn(200, 2);
    m.cont();
    const first = at(m), want = `watch core 2 value 3 pc ${(P2 + 100).toString(16)} at 0,200,200`;
    m.cont();
    ok(first === want && at(m) === `watch core 0 value 1 pc ${(P0 + 600).toString(16)} at 601,800,800`, `an idle turn's hit, then the next continue's: ${first} (want ${want}), then ${at(m)}`);
    const s = mk({ time, stop: true });
    s.cores.idleTurn(200, 2);
    s.step();
    ok(at(s) === `watch core 2 value 3 pc ${(P2 + 100).toString(16)} at 1,200,200`, `an idle turn's hit, reported by the next step: ${at(s)}`);
  }
  // A-COREWAKE: core 2 halts; core 0 raises its IPI (IRQ 324 at level 2 on bank 2); its handler's first instruction stores
  const H = 0x60030400, m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, quantum: 1000 }, time: { nsPerInsn: 1 } });
  m.dbgWrite(P0, Uint8Array.from([...nops(20), ...IMM(4), ...ST(0x99B00510), ...IMM(8), ...ST(0x99B00808), ...LOOP]));
  m.dbgWrite(P2, Uint8Array.from([...IMM(0x400), ...ST(0x8008), NOP, 0xCA, 0x00]));
  m.dbgWrite(H, Uint8Array.from([...ST(W), ...LOOP]));
  const r = m.getRegs(); r[9] = P0; r[10] = 0; r[15] = 0; m.setRegs(r);
  m.cores.start(P2, 0xF00, { halts: [P2 + 12] });
  m.cores.regs()[8] = 0x50002800;
  m.cores.interleave = true;
  m.cores.turn(1000);
  m.setWatchpoints([{ id: 'w', lo: W, hi: W + 4, kind: 2, stop: true }]);
  m.cont({ budget: 900 }); if (m.paused()) m.halt();
  const h = m.watchHit(), n0 = m.getRegs()[15];
  ok(m.lastStop().kind === 'watch' && h?.core === 2 && h.pc === H && m.cores.evWakes[2] === 1 && n0 >= 24 && n0 <= 26, `a woken core's store: ${JSON.stringify(m.lastStop())}, ${JSON.stringify(h)}, core 0 at ${n0} instructions, woken turns ${m.cores.evWakes[2]}`);
  return { checks, bad };
}

export function coresUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  return import('../src/machine.mjs').then(async ({ createMachine }) => {
    const I = await import('../src/core/interp.mjs');
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, quantum: 1000 } });
    const P0 = 0xA3000000, P2 = 0xA3000100, OUT = 0xA3000800;
    // core 0: its core number to OUT, bank 2's pending bit 8, then IRQ 324's level 2 into bank 2 (+0x510): the level
    // write must raise core 2's request by itself; then a loop
    const p0 = [...MOV_ID, ...ST(OUT), ...IMM(8), ...ST(0x99B00808), ...IMM(4), ...ST(0x99B00510), 0x44, 0xCA, 0xFF];
    // core 2: its core number to OUT + 4 and into its local RAM 0x50002000, then a loop
    const p2 = [...MOV_ID, ...ST(OUT + 4), ...ST(0x50002000), 0x48, 0xCA, 0xFF];
    m.dbgWrite(P0, Uint8Array.from(p0)); m.dbgWrite(P2, Uint8Array.from(p2)); m.dbgWrite(OUT, new Uint8Array(8).fill(0xEE));
    const regs = m.getRegs(); regs[9] = P0; regs[10] = 0; regs[15] = 0; m.setRegs(regs);
    m.cores.start(P2, 0);
    m.cores.interleave = true;
    ok(m.cont({ budget: 10000 }) === 'paused', 'core 0 pauses at its budget');
    m.halt();
    const out = m.dbgRead(OUT, 8), u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
    const st = m.cores.state();
    ok(u32(out, 0) === 0 && u32(out, 4) === 2, `the core numbers: core 0 wrote ${u32(out, 0)}, core 2 ${u32(out, 4)}`);
    ok(!st.parked && st.turns >= 9 && st.insns >= 9000 && st.insns <= 11000, `core 2's turns ${st.turns}, instructions ${st.insns}, parked ${st.parked}`);
    ok(st.irqReq === true && m.devices.intc.presentedMask === 0, `bank 2's doorbell: core 2's request ${st.irqReq}, bank 0's mask ${m.devices.intc.presentedMask}`);
    ok(m.dbgRead(0x50002000, 4).every((b) => b === 0), 'core 0 sees its flash view at 0x50002000 (the blank image), not core 2\'s RAM');
    // core 0's store into its page 0x5000 is A-FLASHRAM's (the default --cpu-faults lenient: counted, no fault); one
    // past that page is still fault 2 (FIDELITY 3.6)
    const st0 = [...ST(0x50002000), ...ST(0x50012000)], at = 0xA3000200;
    m.dbgWrite(at, Uint8Array.from(st0));
    const r2 = m.getRegs(); r2[9] = at; m.setRegs(r2);
    resetCpuFaultHits();
    m.step();
    ok(m.lastStop().kind !== 'fault' && JSON.stringify(cpuFaultCounts()) === '{"A-FLASHRAM":1}', `core 0's store into its page 0x5000: ${JSON.stringify(m.lastStop())}, hits ${JSON.stringify(cpuFaultCounts())}`);
    m.step();
    ok(m.lastStop().kind === 'fault' && m.lastStop().code === 2, `core 0's store into the flash view past that page: ${JSON.stringify(m.lastStop())}`);
    // snapshot / restore with a second core: core 2's counts, registers and local RAM. It counts in a word of its local
    // RAM and copies the count to OUT + 8; a turn of its own after the snapshot moves all of them, the restore brings
    // them back, and the same turn again ends where the first did
    {
      const mc = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, quantum: 1000 } });
      mc.dbgWrite(P0, Uint8Array.from([0x44, 0xCA, 0xFF]));
      mc.dbgWrite(P2, Uint8Array.from([...LD(0x50002000), 0x40, ...ST(0x50002000), ...ST(OUT + 8), 0xCA, 0xED]));
      const rc = mc.getRegs(); rc[9] = P0; rc[10] = 0; rc[15] = 0; mc.setRegs(rc);
      mc.cores.start(P2, 0);
      mc.cores.interleave = true;
      mc.cont({ budget: 10000 }); mc.halt();
      const see = () => { const s = mc.cores.state(); return JSON.stringify([s.insns, s.turns, [...mc.cores.regs(2)].slice(0, 10), u32(mc.dbgRead(OUT + 8, 4), 0)]); };
      const snap = mc.snapshot(), before = see();
      mc.cores.turn(1000);
      const moved = see();
      mc.restore(snap);
      const back = see();
      mc.cores.turn(1000);
      const again = see();
      ok(before !== moved && back === before && again === moved, `snapshot / restore keeps core 2's counts, registers and local RAM: ${before}, a turn ${moved}, restored ${back}, the turn again ${again}`);
    }
    // a request core 2 raises for core 0 in its turn (bank 0's IPI bit; IRQ 324 at level 2 on bank 0, gate mode 2):
    // core 0, in an inline loop that never looks by itself, takes it after its next instruction (Cores.run0's kick0),
    // as the one-instruction mode does; slices of 1000 put the turn at a budget pause, 997 inside a resumed slice
    for (const oneInsn of [false, true]) {
      for (const slice of [Infinity, 997, 1000]) {
        const mk = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, oneInsn, cores: { second: 2, quantum: 1000 } });
        const H = 0x60030400;                                // the board's vector page | IVAR2 0x0400
        mk.dbgWrite(P0, Uint8Array.from([...IMM(4), ...ST(0x99200510), 0x44, 0xCA, 0xFF]));
        mk.dbgWrite(P2, Uint8Array.from([...IMM(1), ...ST(0x99200808), 0xCA, 0x00]));
        mk.dbgWrite(0x8008, Uint8Array.from([0x00, 0x04]));
        mk.dbgWrite(0x89A00008, Uint8Array.from([2, 0, 0, 0]));
        const rk = mk.getRegs(); rk[9] = P0; rk[10] = 0xF00; rk[15] = 0; mk.setRegs(rk);
        mk.setBreakpoints([H]);
        mk.cores.start(P2, 0);
        mk.cores.interleave = true;
        let r = mk.cont({ budget: slice === Infinity ? 5000 : slice });
        for (let used = slice; r === 'paused' && used < 5000; used += slice) r = mk.resume({ budget: slice });
        if (mk.paused()) mk.halt();
        const g = mk.getRegs();
        ok(r === 'stop' && (g[9] >>> 0) === H && g[15] === 1001,
          `core 2's IPI for core 0 (oneInsn ${oneInsn}, slice ${slice}): ${r} at ${(g[9] >>> 0).toString(16)} after ${g[15]} instructions (want the handler after 1001)`);
      }
      // the other way: core 2's first turn ends at its budget in an inline loop (its next turn resumes that run());
      // core 0 then raises bank 2's IPI (IRQ 324 at level 2 on bank 2), which core 2 takes after the next turn's
      // first instruction (its handler a stop that parks it)
      const mk = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, oneInsn, cores: { second: 2, quantum: 1000 } });
      const L0 = 0xA3000040, H = 0x60030400;
      mk.dbgWrite(L0, Uint8Array.from([0x44, 0xCA, 0xFF]));
      mk.dbgWrite(P0, Uint8Array.from([...IMM(4), ...ST(0x99B00510), ...IMM(8), ...ST(0x99B00808), 0x44, 0xCA, 0xFF]));
      mk.dbgWrite(P2, Uint8Array.from([...IMM(0x400), ...ST(0x8008), 0x44, 0xCA, 0xFF]));
      const rk = mk.getRegs(); rk[9] = L0; rk[10] = 0; rk[15] = 0; mk.setRegs(rk);
      let hit = null;
      mk.cores.onStop = (pc, api) => { hit = [pc, api.insns()]; return api.park('core 2 in its handler'); };
      mk.cores.start(P2, 0xF00, { stops: [H] });
      mk.cores.regs()[8] = 0x50002800;                       // core 2's SP: its local RAM
      mk.cores.interleave = true;
      mk.cont({ budget: 1500 }); mk.halt();
      const r0 = mk.getRegs(); r0[9] = P0; mk.setRegs(r0);
      mk.cont({ budget: 4000 }); if (mk.paused()) mk.halt();
      ok(hit !== null && hit[0] === H && hit[1] === 1001,
        `core 0's IPI for core 2 (oneInsn ${oneInsn}): core 2's handler ${hit ? `at ${hit[0].toString(16)} after ${hit[1]} instructions` : 'not reached'} (want after 1001)`);
    }
    // each core's breakpoints are its own, whatever the other's change to between two switches
    {
      const now = () => `${[...I.BP].sort()}/${[1, 2, 3, 4, 5].filter((pc) => I.BPH[pc])}`, other = { bp: [3, 4], watch: -1, lookedPc: -1, lookedN: -1 };
      I.setBreakpoints([1, 2]);
      const zero = I.coreInterp(), seen = [];
      I.setCoreInterp(other); seen.push(now());
      I.setBreakpoints([5]); seen.push(now());
      I.setCoreInterp(zero); seen.push(now());
      I.setBreakpoints([2, 5]); I.setCoreInterp(other); seen.push(now());
      I.setCoreInterp(zero); seen.push(now());
      ok(seen.join(' ') === '3,4/3,4 5/5 1,2/1,2 3,4/3,4 1,2/1,2', `the breakpoints after each switch and change: ${seen.join(' ')}`);
      I.setBreakpoints([]);
    }
    return { checks, bad };
  });
}

const DEVICES = [['R', '0x9870001c', 'om1.debug-uart', '0x500003ea'], ['W', '0x98700018', 'om1.debug-uart', '0x500003f8'],
  ['R', '0x98900284', 'om1.timer', '0x50002bfa'], ['W', '0x99b00514', 'om1.intc', '0x50008f72'],
  ['R', '0x97000000', 'om1.isc-locks', '0x50017bd8']];
const BOOT_LOG = ['start CPU 0: CPUCONN_CPU0 153, CPUCALL_CPU0 154', 'skip H-CPU2CACHE: (0x98100808) = 16',
  'skip K-BOOTSYNC2: 0x50015a61', 'stand-in K-STARTBITS: (u16)0x97f00000 0x0 -> 0xb', 'start BOOT_CPU2', 'start CPUCONN2', 'start CPUCALL2',
  'start CONTEST_CPU2', 'start USTART_L2', 'skip H-CPU2LOADER: USTART_L2 returns to 0x5001182d', 'uart "2"', 'boot idle at 0x50038b09 after 35163 instructions'];
// H-CPU2TASKS, each through CPUCONN2's proxy for CPU 0: [name, id, the return address in its code its wait leaves on
// its stack]: WB_MOV in OlyQeRd on its queue 0x2006 (0x5046aadb), MVR_MAIN in OlyEvWt on its flag 0x2003
// (0x5045fd45 -> 0x5044ec9c), SDET in OlyEvWt on its flag 0x2005 (0x5050cd1d -> 0x50510aad), OSD_DRAW_CPU2 in OlyQeRd
// on 0x2013 (0x51015f4f), MVR_ENC in OlyQeRd on 0x200d (0x5045a292 -> 0x50459960), MVR_MOVIE in OlyEvWt on its flag
// 0x2004 (0x50466436 -> 0x5044ec8e)
const TASKS = [['WB_MOV', 0x200F, 0x5046AAE2], ['MVR_MAIN', 0x2002, 0x5045FD4C], ['SDET', 0x2010, 0x5050CD22], ['OSD_DRAW_CPU2', 0x2015, 0x51015F56],
  ['MVR_ENC', 0x2008, 0x5045A297], ['MVR_MOVIE', 0x2003, 0x5046643D]];
const PROXY = 'CPUCONN proxy (CPU 0)';
// where CPU 1 is native (E143's default since 2026-12-02) the AV init's AVM2 follows (H-CPU1AVM, docs/hle-gaps/4.6.md 4.6.17);
// on TAKE's probe and native routes (--take probe or native, or auto where it resolves to native, 4.1.32) H-EXPINIT
// then starts EXP_MOVIE2 and EXP_MOVIE3 on CPU 2 through OlyTaSt as USTART2's stage does (D: 0x501e910e, 0x501e912f;
// src/lab/take.mjs cam_exp_bring_up), which the stand-in route leaves unstarted; with the play module native the movie
// player's MOVP_ASB and the AV middleware's three CPU 2 tasks come last (H-MOVPSTART, docs/hle-gaps/4.8.md 4.8.46)
const STARTS = (cpu1, exp, movie, wb) => ['BOOT_CPU2', 'CPUCONN2', 'CPUCALL2', 'CONTEST_CPU2', 'USTART_L2', ...TASKS.flatMap(([n]) => [PROXY, n]), ...(cpu1 ? [PROXY, 'AVM2'] : []),
  PROXY, 'AUD_WAKEUP', PROXY, 'AUD_LEVEL_MONITOR', ...(exp ? [PROXY, 'EXP_MOVIE2', PROXY, 'EXP_MOVIE3'] : []),
  ...(movie ? ['MOVP_ASB', 'AVM_COM2', 'AVM_A2', 'AVM_V2'].flatMap((n) => [PROXY, n]) : []),
  ...Array(wb).fill(PROXY)];   // wb: TAKE's requests to WB_MOV so far, each through the proxy (docs/hle-gaps/4.6.md 4.6.32)
// AUD_WAKEUP on core 2 (docs/hle-gaps/4.6.md 4.6.7, X): its power-on list's PER_SIO calls of channel 14 served by
// S-WM8946 at core 2's stops (open, configure, transfer, close: 7 opens and closes, 1356 register writes), its reply
// 0x50035afd(0, 0x60a83d95, 0) (the call of 0x50a62d75) posted from its own task, 248 ms of lab time after its start
// on lab time; on machine time (the default since 2026-12-03) the cores' instructions move the clock too and AUD_MAIN
// goes on in the lab's 1 ms wait slice that ends past 257.6 ms (A-INSNTIME, A-CORETIME: 257,596,364 ns, X,
// 2026-12-03), so the check takes the lab-time floor and at most 20 ms more
const WAKEUP_CALLS = { open: 7, configure: 1356, transfer: 1356, close: 7, transfers: 1356 }, WAKEUP_MS = 248, WAKEUP_SLACK_MS = 20;
// a CPU 2 task waits with the return address ret on its stack (the first 128 words above its TCB's saved sp: MVR_ENC's
// receive has a frame of 124 bytes)
function waitsAt(lab, k2, id, ret) {
  const sp = lab.sim.u32(k2.tcb(id) + 24) >>> 0, at = (ret + 0x10021020) >>> 0;
  for (let k = 0; k < 128; k++) if ((lab.sim.u32(sp + 4 * k) >>> 0) === at) return (k2.state(id) & 0xF) === 4;
  return false;
}

export async function cpu2Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CPU2_STAND_INS, KCB2 } = await import('../src/lab/cpu2.mjs');
  const { NativeKernel } = await import('../src/lab/kernel.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  // the frame's words (s.frame() gives a plain array of RGB words) hashed; a check of the hash compares the frames
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  // the shooting screen, 1 s, then OK opens the Super Control Panel, whose GUI posts to CPU 2 every ~210 ms (X)
  const scp = (s) => {
    const lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
    idle(1000);
    s.key('ok', 'down'); s.camapp.pump(); idle(100); s.key('ok', 'up'); s.camapp.pump(); idle(1000);
    const [, , words] = s.frame();
    return { gui: s.status().gui, frame: sha(words), reply: Array.from(lab.sim.read(0xA33DA484, 28)).join(','), posts: lab.xcpu_log.length,
      native: lab.xcpu_log.filter((x) => x.native).length, waiting: lab.xcpu_waiting };
  };
  let ref = null;
  {
    const pl = new Player({ ...args, cpu2: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session;
      ok(s.lab.sim.m.cores === null && pl.opts().cpu2 === 'stand-in' && s.cpu2 === null && pl.stand_ins_in_use().includes('S-CPU2')
        && !pl.stand_ins_in_use().some((x) => CPU2_STAND_INS.includes(x)),
        `stand-in control: no second core (cores ${s.lab.sim.m.cores}, options ${JSON.stringify(pl.opts())}), S-CPU2 in use`);
      ref = scp(s);
      ok(ref.gui === '0x0403' && ref.posts > 0 && ref.native === 0 && ref.waiting === 0, `stand-in control: S-CPU2 serves the panel's posts: ${JSON.stringify(ref)}`);
    } catch (e) { bad.push(`stand-in control: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, c2 = s.cpu2, st = c2.status(), lab = s.lab;
      const boot = s.steps.flatMap((x) => x.cpu2 ?? []).map(([k, d]) => `${k} ${d}`);
      ok(!('cpu2' in pl.opts()) && CPU2_STAND_INS.every((x) => pl.stand_ins_in_use().includes(x)) && !pl.stand_ins_in_use().includes('S-CPU2'),
        `default native: the option and the stand-ins (${pl.opts().cpu2}, ${pl.stand_ins_in_use().filter((x) => /CPU2|KICK|CORE|INTERLEAVE|STARTBITS|BOOTSYNC2/.test(x))})`);
      ok(st.boot.kind === 'halt' && st.boot.pc === '0x50038b09' && !st.parked && st.interleave,
        `native: core 2 boots to the idle loop's halt 0x50038b09 (${JSON.stringify(st.boot)}, parked ${st.parked})`);
      ok(JSON.stringify(boot.slice(0, BOOT_LOG.length)) === JSON.stringify(BOOT_LOG), `native: the boot's record ${JSON.stringify(boot)}, want ${JSON.stringify(BOOT_LOG)}...`);
      const expInit = ['probe', 'native'].includes(s.opts.take);
      const wbAsked = s.camapp?.take?.requests.filter((q) => q.dir === 'out' && q.name === 'WB_MOV' && q.answer === 'native').length ?? 0;
      ok((s.opts.take !== 'native' || wbAsked === 1) && JSON.stringify(st.started.map(([, n]) => n)) === JSON.stringify(STARTS(s.cpu1 !== null, expInit, !!s.camapp.play_native?.movie, wbAsked)) && pl.stand_ins_in_use().includes('H-EXPINIT') === expInit,
        `native: core 2's task starts (TAKE's route ${s.opts.take ?? 'stand-in'}) ${JSON.stringify(st.started)}`);
      const dev = c2.devices.slice(0, DEVICES.length).map(([d, a, , , r, pc]) => [d, a, r, pc]);
      ok(JSON.stringify(dev) === JSON.stringify(DEVICES), `native: core 2's first device accesses ${JSON.stringify(c2.devices.slice(0, 6))}`);
      // H-CPUCONN0: CPU 0's CPUCONN_CPU0 and CPUCALL_CPU0 wait; H-CPU2LOADER: USTART_L2 made no cross-core call and
      // is dormant again; H-CPU2TASKS: the tasks wait where their code waits, with no device access of their own
      // AUD_WAKEUP natively on core 2: no S-AUDCPU2, its list's writes to the sound IC, its own reply
      const au = s.audio_hw.status(), wk = au.cpu2_native?.['0x2017'], used = pl.stand_ins_in_use();
      const wkReply = c2.posts.filter((p) => p.path === 'sys_callrequest' && p.task === '0x2017').map((p) => [p.target, p.fn]);
      ok(au.cpu2_native?.['0x200e'] === true && wk?.lab_ns >= WAKEUP_MS * 1e6 && wk.lab_ns < (WAKEUP_MS + WAKEUP_SLACK_MS) * 1e6 && wk.reply?.fn === '0x50a62d75'
        && JSON.stringify(wkReply) === JSON.stringify([[0, '0x50a62d75']]) && (lab.nk.state(au.main_tid) & 0xF) === 4,
        `native: AUD_WAKEUP on core 2 posts its own reply and AUD_MAIN goes on (${JSON.stringify(au.cpu2_native)}, posts ${JSON.stringify(wkReply)})`);
      ok(JSON.stringify(au.codec.cpu2) === JSON.stringify(WAKEUP_CALLS) && au.codec.writes === WAKEUP_CALLS.transfers && au.codec.open === false
        && !used.includes('S-AUDCPU2') && used.includes('A-WM8946-1'),
        `native: AUD_WAKEUP's power-on list written to S-WM8946 from core 2 (${JSON.stringify(au.codec)}), S-AUDCPU2 not in use (${used.filter((x) => /AUD|WM89/.test(x))})`);
      const link = [0x99, 0x9A].map((t) => lab.nk.state(t) & 0xF);
      ok(link.join() === '4,4' && st.tasks.map(([, n]) => n).join() === TASKS.map(([n]) => n).join(),
        `native: CPU 0's CPUCONN_CPU0 / CPUCALL_CPU0 wait (${link}), the CPU 2 tasks started ${JSON.stringify(st.tasks)}`);
      const nk = new NativeKernel(lab, 2), tasks = nk.tasks(), boot2 = tasks.get(1);
      const waiting = TASKS.filter(([, id, ret]) => !waitsAt(lab, nk, id, ret)).map(([n]) => n);
      ok(!waiting.length && !c2.posts.some((p) => p.task === '0x2013') && nk.state(0x2013) === 0x10,
        `native: USTART_L2 dormant with no cross-core call (${nk.state(0x2013)}), the tasks wait at their sites (not: ${waiting})`);
      // CPU 2's kernel: its 37 static tasks and CPUCONN's proxy created, its init task the running one (in the idle
      // loop, halted)
      ok(nk.kcb_addr === KCB2 && tasks.size === 38 && boot2 && boot2[0] === 0x50008FBB && boot2[1] === 'RUN',
        `native: CPU 2's kernel has ${tasks.size} tasks, BOOT_CPU2 ${JSON.stringify(boot2)}`);
      const got = scp(s);
      const replies = c2.posts.filter((p) => p.path === 'sys_callrequest' && p.target === 0 && p.fn === '0x50aaaf97' && p.task === '0x200e').length;
      ok(got.gui === '0x0403' && got.native === got.posts && got.posts > 0 && replies === got.posts && got.waiting === 0,
        `native: AUD_LEVEL_MONITOR on core 2 answers every post (${JSON.stringify(got)}, replies ${replies})`);
      ok(ref !== null && got.frame === ref.frame && got.frame !== sha([]) && got.reply === ref.reply,
        `native: the panel's frame and reply bytes as S-CPU2's (${got.frame} ${got.reply} vs ${ref?.frame} ${ref?.reply})`);
      const after = c2.status();
      // the kernel's dispatcher reads the pending interrupt again before it leaves (0x500090fb, D), so two of one level take
      // one acceptance: the sound IC's transfer end (189) with 140, 8 times by the bring-up's end (X, 2026-12-26)
      ok(after.turns > st.turns && after.wakes > 0 && !after.parked && after.presented >= after.accepted && after.presented - after.accepted < after.accepted / 100,
        `native: core 2 takes its interrupts and sleeps between them (${JSON.stringify({ turns: after.turns, wakes: after.wakes, presented: after.presented, accepted: after.accepted })})`);
      // the halt word set, the loop halts itself every pass (H-CPU2POLL not used); no device access in the tasks'
      // contexts but the kernel's ISC lock byte, which their service calls take (run_locks: each has some,
      // so the accesses are put down to the running task); the GUI's histogram sends stay S-MODACK's under camapp 1
      // (nothing writes their bins there). Under control camapp 3 (E143's default since 2026-12-03) the sends go to
      // OSD_DRAW_CPU2, each taken and answered, and its accesses are its replies' cross-core sends alone
      // (cpu2Histogram's OSD_SEND_ACCESSES, X). WB_MOV answers TAKE's requests there (docs/hle-gaps/4.6.md 4.6.32): its
      // accesses are its replies' sends' and its reads of the free-running timer
      const c3app = pl.camapp_native_tra, send = new Set([...OSD_SEND_ACCESSES, ...WB_SEND_ACCESSES]);
      const sendsOnly = (id, e) => c3app && (id === 0x2015 || id === 0x200F) && e.first.every(([d, a, , , , pc]) => send.has(`${d} ${a} ${pc}`));
      const own = TASKS.filter(([, id]) => { const e = c2.run_devices.get('0x' + id.toString(16)); return e && !sendsOnly(id, e); }).map(([n]) => n);
      const locks = TASKS.map(([, id]) => c2.run_locks.get('0x' + id.toString(16)) ?? 0);
      const hist = c3app ? after.osd.routed === true && after.osd.sent > 0 && after.osd.taken === after.osd.sent && after.osd.replies === after.osd.sent
        : after.osd.routed === false && after.osd.taken === 0;
      ok(!after.polling && after.pc === '0x50038b09' && after.polled === 0 && !own.length && locks.every((n) => n > 0) && hist,
        `native: core 2 halts natively at 0x50038b09 (${after.pc}, polling ${after.polling}, H-CPU2POLL ${after.polled}), device accesses of ${own} (${JSON.stringify(own.map((n) => c2.run_devices.get('0x' + TASKS.find(([x]) => x === n)[1].toString(16))))}), kernel lock accesses ${locks}, histogram ${JSON.stringify(after.osd)}`);
      // the halt commands in CPU 2's slot [1] of 0x97f000f0: the halt word 0x97f000fc, the pass word 0x97f00108
      const u32 = (a) => { const b = lab.sim.read(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; };
      const words = () => [u32(0x97F000F4), u32(0x97F00100), u32(0x97F0010C)].map((x) => x.toString(16)).join(',');
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
      ok(words() === '0,1,0', `native: before the commands {slot, halt word, pass word} = ${words()}, want 0,1,0`);
      lab.sim.word(0x97F000F4, 0x40002); idle(20);
      const cleared = words(), st2 = c2.status();
      ok(cleared === '0,0,1' && st2.polling && st2.pc === '0x5003883a' && st2.polled > 0,
        `native: 0x40002 served (${cleared}, want 0,0,1; ${st2.pc} polling ${st2.polling}, H-CPU2POLL ${st2.polled})`);
      lab.sim.word(0x97F000F4, 0x40001); idle(20);
      const st3 = c2.status();
      ok(words() === '0,1,0' && !st3.parked && !st3.polling && st3.pc === '0x50038b09', `native: 0x40001 served (${words()}, want 0,1,0; ${st3.pc})`);
    } catch (e) { bad.push(`native: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  {
    const pl = new Player({ ...args, cpu2: 'native', x_mutant: 'cpu2-no-audmon' }, env);
    let err = null;
    try { pl.open_session(); scp(pl.session); } catch (e) { err = e.message; }
    ok(err !== null && /the GUI waits for CPU 2's reply/.test(err), `control cpu2-no-audmon: the GUI's wait is reported (${err?.slice(0, 300)})`);
    pl.close_session();
  }
  {
    // the control cpu2-no-audwakeup: AUD_WAKEUP's start stood in, so S-AUDCPU2 posts the reply and core 2 writes
    // nothing to the sound IC
    const pl = new Player({ ...args, cpu2: 'native', x_mutant: 'cpu2-no-audwakeup' }, env);
    try {
      pl.open_session();
      const au = pl.session.audio_hw.status(), used = pl.stand_ins_in_use();
      ok(au.cpu2_native['0x2017'] === false && au.codec.cpu2.transfers === 0 && used.includes('S-AUDCPU2') && !pl.session.cpu2.posts.some((p) => p.task === '0x2017'),
        `control cpu2-no-audwakeup: S-AUDCPU2 answers AUD_WAKEUP (${JSON.stringify(au.cpu2_native)}, core 2's codec calls ${JSON.stringify(au.codec.cpu2)})`);
    } catch (e) { bad.push(`control cpu2-no-audwakeup: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  return { checks, bad };
}

// OSD_DRAW_CPU2 natively under control camapp 3: the GUI's two histogram buffers (OSDControl::drawHistogram's
// requests: rectangle x 4, y 110, 256 x 63, stride 1664), and the firmware's bins with IMG1 off (0, and 64 in bin 5:
// the VSC histogram's cmd 16, docs/hle-gaps/4.2.md 4.2.1), whose column is bins 5's two columns x 14, 15
const HIST_BUFFERS = [0xB7493000, 0xB767A800], HIST_STRIDE = 1664, HIST_COLUMNS = [14, 15], HIST_ROWS = [110, 172];
// the device accesses of a cpu_conn send from core 2 to CPU 0 (OSD_DRAW_CPU2's reply): [R/W, address, pc]
const OSD_SEND_ACCESSES = ['R 0x97000040 0x5003b310', 'W 0x97000040 0x5003b310', 'R 0x97000040 0x5003b31a', 'W 0x97000040 0x5003b31a',
  'W 0x99200808 0x5002d6dc'];
// WB_MOV's in a reply to TAKE (X): its queue send takes the locks 0x97000080 and 0x970000c0
const WB_SEND_ACCESSES = [...['0x97000080', '0x970000c0'].flatMap((a) => ['0x5003b310', '0x5003b31a'].flatMap((pc) => [`R ${a} ${pc}`, `W ${a} ${pc}`])),
  'R 0x98900284 0x50002bfa'];
export async function cpu2Histogram() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { disasm } = await import('../src/lab/hle.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' };
  // the column's pixels and the row above and below it, per buffer: {column: [values], edge: [values]}
  const column = (lab) => HIST_BUFFERS.map((base) => {
    const at = (x, y) => lab.sim.read(base + HIST_STRIDE * y + x, 1)[0], col = [], edge = [];
    for (const x of HIST_COLUMNS) {
      for (let y = HIST_ROWS[0]; y <= HIST_ROWS[1]; y++) col.push(at(x, y));
      edge.push(at(x, HIST_ROWS[0] - 1), at(x, HIST_ROWS[1] + 1), at(x - 2, HIST_ROWS[1]), at(x + 2, HIST_ROWS[1]));
    }
    return { column: [...new Set(col)].join(','), edge: edge.join(',') };
  });
  let ref = null;
  for (const native of [false, true]) {
    const pl = new Player({ ...args, cpu2: native ? 'native' : 'stand-in' }, env);
    pl.camapp_components = true; pl.camapp_native_tra = true;
    const tag = native ? 'camapp 3 --cpu2 native' : 'camapp 3';
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      idle(1000);
      const px = column(lab);
      if (!native) {
        ref = px;
        ok(px.every((b) => b.column === '52'), `${tag}: the histogram's column is the background (${JSON.stringify(px)}): S-MODACK answers the sends`);
        continue;
      }
      const c2 = s.cpu2, o = c2.osd, st = c2.status();
      const shapes = new Set(o.taken.map((t) => `${t.command} ${t.x},${t.y} ${t.w}x${t.h} n ${t.n} scale ${t.scale} ${t.reply_queue}`));
      const bases = new Set(o.taken.map((t) => t.base));
      ok(o.routed && o.sent > 0 && o.taken.length === o.sent && o.replies.length === o.sent && o.replies.every((r) => r.status === 0) &&
        shapes.size === 1 && [...shapes][0].startsWith('1 4,110 256x63 n 128 scale 64 ') && [...bases].sort().join() === '0xb7493000,0xb767a800',
        `${tag}: each drawHistogram send taken by OSD_DRAW_CPU2 and answered (${JSON.stringify(st.osd)}, ${[...shapes]}, bases ${[...bases]})`);
      // the reply: a cpu_conn tsnd_mbf (kind 1) from OSD_DRAW_CPU2 on CPU 0's reply queue, served by CPU 0's CPUCONN
      // through its proxy for CPU 2 (H-CPUCONN0)
      const q = '0x' + o.taken[0].reply_queue.toString(16), replies = c2.posts.filter((p) => p.task === '0x2015');
      const proxies = lab.lt.started.filter((e) => disasm(e) === 0x5002CF6E).length;
      ok(replies.length === o.sent && replies.every((p) => p.path === 'cpu_conn' && p.kind === 1 && p.object === q) && proxies >= o.sent,
        `${tag}: the replies go to CPU 0's queue ${q} by cpu_conn kind 1 (${replies.length} of ${o.sent}; ${JSON.stringify(replies[0])}), CPU 0's proxies ${proxies}`);
      // its device accesses besides the kernel's lock are its replies' cross-core sends alone, 9 a reply (X): the
      // send's ISC semaphore (group 1, 0x97000040) taken and released twice (0x5003b310 / 0x5003b31a) and the doorbell
      // to CPU 0, bank 0 +0x808 = 1 (0x5002d6dc); a take (bset at 0x5003b310, D) is a read and a write more each time
      // it finds the bit set by another core, which happens with core 1 in the interleave (CPU 1 native, E143's default:
      // 33 takes for 14 releases in this session, X), so the count is 9 a reply plus such pairs
      const dev = c2.run_devices.get('0x2015'), send = new Set(OSD_SEND_ACCESSES), extra = dev ? dev.n - 9 * o.replies.length : -1;
      const sendOnly = dev && extra >= 0 && extra % 2 === 0 && (s.cpu1 !== null || extra === 0) && dev.first.every(([d, a, , , , pc]) => send.has(`${d} ${a} ${pc}`));
      ok(px.every((b) => b.column === '54') && ref !== null && px.every((b, k) => b.edge === ref[k].edge) && sendOnly && c2.run_locks.get('0x2015') > 0,
        `${tag}: OSD_DRAW_CPU2 draws bin 5's column in both buffers, its device accesses its replies' sends alone (${JSON.stringify(px)} vs ${JSON.stringify(ref)}; ${JSON.stringify(dev ?? null)} for ${o.replies.length} replies, kernel lock accesses ${c2.run_locks.get('0x2015')})`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  // the control cpu2-loader: USTART_L2 natively gets FLASH_CS1 through CPU 0's CPUCONN, and its copy of segment 1
  // stops at the flash DMA (0x50001c4c, a bus error): the session stops. The same options without it open, which shows
  // that the stop, a message of the kernel's for any such block, is the loader's. On lab time (pinned here); on
  // machine time (the default since 2026-12-03) the open stops before that, every CPU 0 task blocked with no interrupt
  // to make one ready (X, 2026-12-03, also with H-LABWAIT off: machine time's own order of the cores' work, not
  // examined further)
  for (const mutant of [undefined, 'cpu2-loader']) {
    const pl = new Player({ ...args, cpu2: 'native', ...(mutant && { x_mutant: mutant }), time: 'lab' }, env);
    let err = null;
    try { pl.open_session(); } catch (e) { err = e.message; }
    if (!mutant) {
      const skipped = (pl.session?.steps ?? []).flatMap((x) => x.cpu2 ?? []).filter(([k, d]) => k === 'skip' && d.startsWith('H-CPU2LOADER')).length;
      ok(err === null && skipped === 1, `the same options without cpu2-loader open, USTART_L2 skipped ${skipped} times (${err?.slice(0, 300) ?? 'no error'})`);
      pl.close_session();
      continue;
    }
    // since H-TASKPSW (docs/hle-gaps/4.1.md 4.1.27) the open on lab time stops before the DMA too, as on machine time
    // (every CPU 0 task blocked); either stop is the loader's
    ok(err !== null && /core 2 fault 2 at 0x60022c6c address 0x98d00200|all tasks blocked \(lab task \d+ state WAI\) and no interrupt made one ready/.test(err), `control cpu2-loader: USTART_L2 stops the open (${err?.slice(0, 300)})`);
    pl.close_session();
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = await coresUnits();
  console.log(`the machine's second core: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  const w = await coresWatchUnits();
  console.log(`a stopping watchpoint hit by any core: ${w.checks - w.bad.length}/${w.checks}`);
  w.bad.forEach((x) => console.log('  ', x));
  const r = await cpu2Session();
  console.log(`CPU 2 natively: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  const h = await cpu2Histogram();
  console.log(`CPU 2's queues, the histogram on OSD_DRAW_CPU2: ${h.checks - h.bad.length}/${h.checks}`);
  h.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length || u.bad.length || w.bad.length || h.bad.length ? 1 : 0);
}
