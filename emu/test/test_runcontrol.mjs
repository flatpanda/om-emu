// The machine's run control on blank images (src/machine.mjs cont / resume, src/core/cores.mjs):
//   budgetUnits   a budgeted continue pauses in a loop that makes a main-loop visit at every pass: a PSW write, or any
//                 instruction in the one-instruction mode, with an interrupt request pending and masked (control: none
//                 pending); Debugger.cont's maxMs comes back from it; a chain of small slices over such a loop, the
//                 request then unmasked and taken, ends as the unsliced continue does (control: a loop one pass longer)
//   node emu/test/test_runcontrol.mjs
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { Debugger } from '../src/debug/debugger.mjs';

const tester = () => {
  const t = { bad: [], checks: 0, ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } };
  return t;
};
const js = JSON.stringify;
const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
// mov imm32,d0; mov d0,(abs32); or imm16,psw
const IMM = (v) => [0xFC, 0xCC, ...le(v)], ST = (a) => [0xFC, 0x81, ...le(a)], ORPSW = (v) => [0xFA, 0xFD, v & 0xff, v >>> 8];
const NOP = 0xCB, SELF = [0xCA, 0x00], P0 = 0xA3010000;
const BANK0 = 0x99200000, IVAR2 = 0x8008, HANDLER = 0x60030400;
const PEND = [...IMM(4), ...ST(BANK0 + 0x510), ...IMM(8), ...ST(BANK0 + 0x808)];      // an IPI of CPU 0's bank, level 2

export function budgetUnits() {
  const t = tester(), { ok } = t;
  const start = (code, { time, oneInsn = false, insnLimit = 20000 } = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit, oneInsn, ...(time === null ? { time } : {}) });
    m.dbgWrite(0x89A00008, Uint8Array.from([2, 0, 0, 0]));                // the interrupt gate: at any instruction
    m.dbgWrite(P0, Uint8Array.from(code));
    const r = m.getRegs(); r[8] = 0xA2200000; r[9] = P0; r[10] = 0; r[15] = 0; m.setRegs(r);
    return m;
  };
  const PSWLOOP = [...ORPSW(0), NOP, NOP, NOP, 0xCA, 0xF9];
  for (const time of [undefined, null]) for (const oneInsn of [false, true]) for (const pend of [false, true]) for (const [name, loop] of [['a PSW write loop', PSWLOOP], ['a branch to itself', SELF]]) {
    const m = start([...(pend ? PEND : []), ...loop], { time, oneInsn });
    const what = `${name}, ${time === null ? 'lab' : 'machine'} time${oneInsn ? ', one-instruction mode' : ''}, request ${pend ? 'pending' : 'none'}`;
    const r = m.cont({ budget: 1000 }), n = m.getRegs()[15];
    ok(r === 'paused' && n === 1000, `${what}: cont of 1000: ${r} after ${n} (${js(m.lastStop())})`);
    if (r !== 'paused') continue;
    const r2 = m.resume({ budget: 7 }), n2 = m.getRegs()[15];
    ok(r2 === 'paused' && n2 === 1007, `${what}: resume of 7: ${r2} after ${n2}`);
    m.halt();
  }
  {
    // maxMs: a clock that passes 1 ms a look
    let now = 0;
    const m = start([...PEND, ...PSWLOOP], { insnLimit: 6000000 }), d = new Debugger({ m }, { clock: () => now++ });
    const o = d.cont({ maxMs: 2 });
    ok(o.stop === 'paused' && o.regs.insns <= 3000000, `maxMs over the loop with a request pending: ${o.stop} after ${o.regs.insns}`);
  }
  // d1 passes of the loop with the request pending, then the mask opened: the interrupt taken
  for (const time of [undefined, null]) {
    const go = (n, budget) => {
      // mov n,d1; L: or 0,psw; nop x3; add -1,d1; bne L; or 0x0F00,psw; nop...; the handler: inc d2; bra . at the end
      const m = start([...PEND, ...IMM(0x400), ...ST(IVAR2), 0x85, n, ...ORPSW(0), NOP, NOP, NOP, 0x29, 0xFF, 0xC9, 0xF7, ...ORPSW(0x0F00), ...Array(8).fill(NOP), ...SELF], { time });
      m.dbgWrite(HANDLER, Uint8Array.from([0x48, NOP, ...SELF]));
      m.setBreakpoints([HANDLER + 2]);
      let r = m.cont({ budget }), slices = 1;
      while (r === 'paused' && slices < 5000) { r = m.resume({ budget }); slices++; }
      const sp = m.getRegs()[8];
      return { r, slices, state: js([m.lastStop(), [...m.getRegs()], [...m.dbgRead(sp, 8)], m.devices.clock.t]), pc: m.getRegs()[9], insns: m.getRegs()[15] };
    };
    const whole = go(40, Infinity), longer = go(41, Infinity);
    ok(whole.pc === HANDLER + 2 && whole.insns > 240, `the interrupt taken once the mask opens: pc 0x${whole.pc.toString(16)} after ${whole.insns}`);
    ok(whole.state !== longer.state, 'control: a loop one pass longer is told apart');
    for (const b of [1, 3, 7, 100]) {
      const s = go(40, b);
      ok(s.state === whole.state && s.slices >= Math.floor(whole.insns / b), `slices of ${b} (${time === null ? 'lab' : 'machine'} time) end as one continue: ${s.slices} slices, ${s.r}\n${s.state}\n${whole.state}`);
    }
  }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = budgetUnits();
  console.log(`budgeted continues: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
