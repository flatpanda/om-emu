// The system's watchdog (src/lab/syswdt.mjs H-SYSWDT, opt-in; src/dev/scpu.mjs's watchdog and alarm words;
// docs/hle-gaps/4.7.md 4.7.62) on the body of OM_EMU_MODEL, E143, E146 or E147:
//   sysWdtSession  (firmware) with OM_WATCHDOG=on the start kicks the sub-CPU's watchdog, its time is 10 s, and left alone
//                  CPU 0's task kicks it about every 3 s, with no reset; the firmware's kick (E143 0x51a70078) and alarm
//                  A's set and start with argument 0 (0x5004e03e, 0x5004e0c8) return, the alarm ends with no interrupt.
//                  Control, the mutant no-wdt-core2: CPU 2's task not started, one kick, and the session stops at the
//                  watchdog's end 10 s after it; and without the option no kick and no end
//   node emu/test/test_syswdt.mjs [--minute]     (--minute: 60 s of lab time instead of 13)
import { createHash } from 'node:crypto';

export async function sysWdtSession(seconds = 13) {
  const bad = [];
  let checks = 0;
  const { loadImage, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { WATCHDOG_RESET } = await import('../src/lab/syswdt.mjs');
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, scpu: 'off', wallClock: () => performance.now() / 1000 };
  const open = (watchdog, mutant = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, { ...env, watchdog });
    pl.open_session();
    return pl;
  };
  // idle slices for s seconds of lab time, the lab time of each kick, and the error that ended them
  const run = (pl, s) => {
    const { session } = pl, lab = session.lab, wd = lab.sim.m.devices.scpu.watchdog, kicks = [], t0 = lab.lab_time();
    try {
      for (let k = 1; k <= s * 20; k++) {
        session.idle_slice(t0 + k * 50e6);
        if (wd.last !== null && kicks.at(-1) !== wd.last) kicks.push(wd.last);
      }
    } catch (e) { return { kicks, error: e.message.split('\n')[0] }; }
    return { kicks, error: null };
  };
  {
    const pl = open('on'), lab = pl.session.lab, scpu = lab.sim.m.devices.scpu, wd = scpu.watchdog, used = pl.stand_ins_in_use();
    try {
      ok(used.includes('H-SYSWDT') && used.includes('K-WDTKICK') && wd.word === 0x12800 && wd.kicks[0] > 0 && wd.kicks[1] === 0, `the start: the time word 0x${wd.word.toString(16)}, kicks ${wd.kicks}`);
      const r = run(pl, seconds), gaps = r.kicks.slice(1).map((t, i) => (t - r.kicks[i]) / 1e9);
      ok(r.error === null && wd.out === null && gaps.length >= Math.floor(seconds / 4) && gaps.every((g) => g > 2.9 && g < 4.2), `${seconds} s: a kick about every 3 s and no reset: ${gaps.map((g) => g.toFixed(2))} ${r.error ?? ''}`);
      const n = wd.kicks[0], call = (fn, regs) => lab.call(fn, regs, null, null, 20000);
      call(pl.session.sys_wdt.f.kick, null);
      ok(wd.kicks[0] === n + 1, `the kick returns: ${n} -> ${wd.kicks[0]}`);
      const a = scpu.alarms[0];
      call(A(0x5004E03E), { d0: 2, d1: 0, a0: 0 });
      call(A(0x5004E0C8), { d0: 0 });
      const ctl = a.ctl;
      run(pl, 3);
      ok(ctl === 1 && a.fired === 1 && a.done === 1 && scpu.alarmStatus === 1 && lab.sim.m.devices.intc.line[321] === 0, `alarm A with argument 0: control ${ctl}, ended ${a.fired} time, done ${a.done}, status ${scpu.alarmStatus}, IRQ 321's line ${lab.sim.m.devices.intc.line[321]}`);
    } finally { pl.close_session(); }
  }
  {
    const pl = open('on', 'no-wdt-core2'), wd = pl.session.lab.sim.m.devices.scpu.watchdog;
    try {
      const r = run(pl, 16);
      ok(r.error?.includes(WATCHDOG_RESET) && wd.out && wd.out.at - wd.out.last === 10e9 && r.kicks.length === 1, `control, CPU 2's task not started: ${r.error}, ${r.kicks.length} kicks, ${wd.out ? (wd.out.at - wd.out.last) / 1e9 : '-'} s after the last`);
    } finally { pl.close_session(); }
  }
  {
    const pl = open('off'), wd = pl.session.lab.sim.m.devices.scpu.watchdog;
    try {
      const r = run(pl, 11);                       // past the 10 s after which a watchdog started at the boot would end it
      ok(r.error === null && r.kicks.length === 0 && wd.word === 0 && wd.last === null && wd.out === null && !pl.stand_ins_in_use().includes('H-SYSWDT'), `without the option, 11 s: the time word ${wd.word}, ${r.kicks.length} kicks, ${r.error ?? 'no end'}`);
    } finally { pl.close_session(); }
  }
  return { checks, bad };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { checks, bad } = await sysWdtSession(process.argv.includes('--minute') ? 60 : 13);
  bad.forEach((x) => console.log('  ', x));
  console.log(`the system's watchdog: ${checks - bad.length}/${checks}`);
  process.exit(bad.length ? 1 : 0);
}
