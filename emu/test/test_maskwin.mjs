// The longest stretches with interrupts masked (src/core/maskwin.mjs, src/lab/maskreport.mjs, bin/session.mjs
// --mask-report).
//   maskUnits       (no firmware) the PSW hook on a blank machine: a routine that masks, spins and unmasks is reported at
//                   the instructions counted by the machine itself, by each way the firmware has (and / or imm16,PSW,
//                   mov Dm,PSW, rti; IE clear or IM 0); controls: the routine without the mask, one entered masked,
//                   one in the lab's stub or wait code, and the watch off. The watch itself: an interrupt's entry, a lab
//                   call inside a stretch, a hook's answer, a stretch still open; and an interrupt that the machine takes
//   maskSession     E143 through the session API, with a patch the test writes: a call the firmware makes for an INFO
//                   press goes through a routine that masks, spins and unmasks, and the step reports it with its place
//                   and caller; controls: the same routine without the mask, and the stock camera with the option on
//                   and off (the same records, frames and lab times but for the option's fields)
// Usage: node test/test_maskwin.mjs [--units | --session]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Debugger } from '../src/debug/debugger.mjs';
import { MaskWatch } from '../src/core/maskwin.mjs';
import { S as CPU } from '../src/core/cpu.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
const tester = () => { const t = { checks: 0, bad: [] }; t.ok = (c, m) => { t.checks++; if (!c) t.bad.push(m); }; return t; };

export function maskUnits() {
  const t = tester(), { ok } = t;
  const at = 0xa3000000, IE_IM7 = 0xf00, blank = new Uint8Array(0x02000000).fill(0xff);
  const and = (v) => [0xfa, 0xfc, v & 0xff, v >> 8], or = (v) => [0xfa, 0xfd, v & 0xff, v >> 8], nops = (n) => Array(n).fill(0xcb);
  const spin = (n) => [0x2d, n & 0xff, n >> 8, 0x29, 0xff, 0xc9, 0xfe];      // mov n,d1; add -1,d1; bne: 1 + 2n
  const run = (code, regs, how = () => {}) => {
    const d = Debugger.create({ rom: blank, createHash });
    try {
      d.write(at, Uint8Array.from([...code, 0xcb]));
      d.m.setMaskWatch(true);
      how(d.m);
      d.reset({ pc: at, psw: IE_IM7, sp: 0xa3010000, mdr: 0xa3000123, ...regs });
      d.m.setBreakpoints([at + code.length]);
      const stop = d.m.cont();
      if (d.m.getRegs()[9] !== at + code.length) throw new Error(`stopped (${stop}) at ${h8(d.m.getRegs()[9])}`);
      return d.m.takeMasked();
    } finally { d.close(); }
  };
  const one = (r, n, from, to, what) => ok(r?.stretches === 1 && r.open === null && r.longest[0].insns === n && r.longest[0].from === at + from && r.longest[0].to === at + to && r.longest[0].count === 1 && r.longest[0].caller === 0xa3000123,
    `${what}: want ${n} from ${h8(at + from)} to ${h8(at + to)}: ${JSON.stringify(r)}`);
  const none = (r, what) => ok(r !== null && r.stretches === 0 && r.open === null, `${what}: ${JSON.stringify(r)}`);
  // IE off by and, on by or; N = 1 + 2n and the unmasking instruction
  for (const n of [1, 1000]) one(run([...and(0xf7ff), ...spin(n), ...or(0x800)], {}), 2 * n + 2, 0, 11, `and / or imm16,PSW, ${n} rounds`);
  // the level alone: IM 0 (mov d2,psw as the kernel's lock) and back (mov d3,psw)
  one(run([0xf2, 0xfb, ...spin(100), 0xf2, 0xff], { d2: 0x800, d3: IE_IM7 }), 202, 0, 9, 'mov Dm,PSW: IE on, level 0');
  // unmasked by rti: the PSW and pc from the stack
  one(run([...and(0xf7ff), ...spin(100), 0x2c, 0x00, 0x0f, 0x42, 0x00, 0xfc, 0xcc, ...le(at + 26), 0x42, 0x04, 0xf0, 0xfd], {}), 206, 0, 24, 'rti');
  // controls: no mask; entered masked and masked again (a lab call that runs with PSW 0); a level that still admits
  none(run([...nops(4), ...spin(1000), ...nops(4)], {}), 'control: the routine without the mask');
  none(run([...and(0xf7ff), ...spin(100), ...or(0xf00)], { psw: 0 }), 'control: entered with interrupts masked');
  none(run([0xf2, 0xfb, ...spin(100), 0xf2, 0xff], { d2: 0x900, d3: IE_IM7 }), 'control: level 1, which admits level 0');
  // controls: the lab's stub code, and its wait code
  none(run([...and(0xf7ff), ...spin(100), ...or(0x800)], {}, (m) => m.setStubCode([[at, at + 0x100]])), 'control: the lab\'s stub code');
  none(run([...and(0xf7ff), ...spin(100), ...or(0x800)], {}, (m) => m.timeHold(true)), 'control: the lab\'s wait code');
  ok(run([...and(0xf7ff), ...spin(100), ...or(0x800)], {}, (m) => m.setMaskWatch(false)) === null, 'control: the watch off');
  // a stretch still open: its length so far
  const open = run([...and(0xf7ff), ...spin(100)], {});
  ok(open.stretches === 0 && open.open?.from === at && open.open.insns === 201, `a stretch still open: ${JSON.stringify(open)}`);

  // an interrupt the machine takes: masked from its entry, at the handler and with its level, to the handler's `or`; the
  // same with the watch off (IRQ 100 at level 3 by its test line, as test_debug.mjs entryWatch)
  for (const on of [true, false]) {
    const d = Debugger.create({ rom: blank, createHash }), handler = (CPU.vectorPage | 0x100) >>> 0, code = [...spin(500), ...or(0x800)];
    try {
      d.write(at, Uint8Array.from([0xcb, 0xca, 0xff]));                              // nop; bra back to it
      d.write(handler, Uint8Array.from([...code, 0xcb]));
      d.write(0x8000 + 4 * 3, Uint8Array.of(0x00, 0x01));                            // IVAR3
      d.reset({ pc: at });
      d.cpuStore(0x99200000 + 4 * 100, 1 << 3);
      d.write(0x89A00008, Uint8Array.of(2));
      d.write(0x89A03000 + 100, Uint8Array.of(1));
      d.cpuStore(0x89A20000, 1);
      d.m.setMaskWatch(on);
      d.reset({ pc: at, sp: 0xa3010000, psw: IE_IM7, mdr: 0xa3000123 });
      d.m.setBreakpoints([handler + code.length]);
      d.m.cont();
      const m = d.m.takeMasked(), x = m?.longest[0], pc = d.m.getRegs()[9];
      ok(pc === handler + code.length && (on ? m.stretches === 1 && x.level === 3 && x.caller === null && x.from === handler && x.to === handler + code.length - 4 && x.insns === 2 * 500 + 2 : m === null),
        `an interrupt taken, the watch ${on ? 'on' : 'off'}: at ${h8(pc)}, ${JSON.stringify(m)}`);
    } finally { d.close(); }
  }

  // the watch: an interrupt's entry opens one without a caller, its handler's or closes it
  const w = new MaskWatch({ lab: (pc) => pc === 9 });
  w.psw(0xf00, 0x300, 0x100, 5, 0, 1000, 3); w.psw(0x300, 0xb00, 0x140, 5, 0, 1030);
  let r = w.take(1030);
  ok(r.stretches === 1 && r.longest[0].insns === 30 && r.longest[0].level === 3 && r.longest[0].caller === null, `an interrupt's entry: ${JSON.stringify(r)}`);
  // a lab call inside a stretch (other registers, their own count) is not in it; its own stretch is
  w.psw(0xf00, 0x700, 0x200, 5, 0, 2000);
  w.regs(2100, 0, 0xf00); w.psw(0xf00, 0x700, 0x300, 6, 0, 10); w.psw(0x700, 0xf00, 0x310, 6, 0, 17); w.regs(5000, 2100, 0x700);
  w.regs(2100, 2100, 0x700);                                                        // a hook's answer: it goes on
  w.psw(0x700, 0xf00, 0x210, 5, 0, 2150);
  r = w.take(2150);
  ok(r.stretches === 2 && r.longest.map((x) => x.insns).join() === '150,7', `a lab call inside a stretch: ${JSON.stringify(r)}`);
  // the lab's wait code inside one is left out; a hook that sets an accepting PSW ends one unreported
  w.psw(0xf00, 0x700, 0x200, 5, 0, 3000); w.hold(true, 3010); w.hold(false, 3910); w.psw(0x700, 0xf00, 0x210, 5, 0, 3950);
  w.psw(0xf00, 0x700, 0x200, 5, 0, 4000); w.regs(4500, 4500, 0xf00); w.psw(0xf00, 0xb00, 0x210, 5, 0, 4600);
  w.psw(0xf00, 0x700, 0x200, 9, 0, 5000); w.psw(0x700, 0xf00, 0x210, 9, 0, 5600);   // called by the lab's stub code
  r = w.take(5600);
  ok(r.stretches === 1 && r.longest[0].insns === 50, `the wait code inside a stretch, a hook that unmasks, the stub's lock: ${JSON.stringify(r)}`);
  // a hook's answer past 2^32 instructions: the registers hold the count's low word
  w.psw(0xf00, 0x700, 0x200, 5, 0, 2 ** 32 + 7000); w.regs(2 ** 32 + 7040, 7040, 0x700); w.psw(0x700, 0xf00, 0x210, 5, 0, 7100);
  r = w.take(7100);
  ok(r.stretches === 1 && r.longest[0].insns === 100, `a hook's answer past 2^32 instructions: ${JSON.stringify(r)}`);
  // the longest of one kind, how often it came, and the three longest kinds
  for (const [k, n] of [[1, 10], [1, 90], [2, 50], [3, 20], [4, 70]]) { w.psw(0xf00, 0x700, 0x1000 * k, 5, 0, 6000); w.psw(0x700, 0xf00, 0x1000 * k + 4, 5, 0, 6000 + n); }
  r = w.take(6100);
  ok(r.stretches === 5 && r.longest.map((x) => `${x.insns}x${x.count}`).join() === '90x2,70x1,50x1' && w.take(6100).stretches === 0, `the longest: ${JSON.stringify(r)}`);
  return t;
}

export async function maskSession() {
  const t = tester(), { ok } = t;
  process.env.OM_EMU_CARD = 'off';
  process.env.OM_EMU_MODEL ??= 'E143';
  const { openSession } = await import('../host/session.mjs');
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') { ok(false, `maskSession: E143, not ${MODEL}`); return t; }
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { callAt } = await import('../src/fw/facts.mjs');
  const main = loadImage(), base = MODEL_INFO.image_base, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-mask-'));
  const TOKENS = ['wait:500', 'info', 'wait:300'], ROUNDS = 60000;
  // A call of the firmware's that runs once in an INFO press and not in a wait (X): 0x5014cb88 calls 0x50053ebe, which
  // locks by the mask level (D).
  // The patch sends that call to a routine in section 6's 0xFF tail, which jumps on to the call's own target with every
  // register as it was
  const SITE = 0x5014cb88 + (base - 0x50000000), FN = 0x60f28f00;
  const call = callAt(main, SITE - base), to = call.to + base;
  ok(call.len === 7 && main.subarray(FN - base, FN - base + 0x40).every((x) => x === 0xff), `E143: the call and the free place: ${JSON.stringify(call)}`);
  const routine = (mask) => {
    const c = [...(mask ? [0xfa, 0xfc, 0xff, 0xf7] : [0xcb, 0xcb, 0xcb, 0xcb]), 0xf8, 0xfe, 0xfc, 0x42, 0x00,      // and 0xf7ff,psw; add -4,sp; mov d0,(0,sp)
      0xfc, 0xcc, ...le(ROUNDS), 0x28, 0xff, 0xc9, 0xfe, 0x58, 0x00, 0xf8, 0xfe, 0x04,                             // mov n,d0; add -1,d0; bne; mov (0,sp),d0; add 4,sp
      ...(mask ? [0xfa, 0xfd, 0x00, 0x08] : [0xcb, 0xcb, 0xcb, 0xcb])];                                            // or 0x800,psw
    return [...c, 0xdc, ...le(to - (FN + c.length))];                                                              // jmp
  };
  const N = 2 + 1 + 2 * ROUNDS + 2 + 1;                                                                            // up to and with the or
  const pt = (at, bytes) => ({ block: 0, offset: at - base, old: Buffer.from(main.subarray(at - base, at - base + bytes.length)).toString('base64'), new: Buffer.from(bytes).toString('base64') });
  const session = async (mask, on = true) => {
    const o = { model: 'E143', nvram: 'off', maskReport: on, say: () => {} };
    if (mask !== null) {
      const f = path.join(dir, `mask-${mask}.json`);
      fs.writeFileSync(f, JSON.stringify([pt(SITE + 1, le(FN - SITE)), pt(FN, routine(mask))]));
      o.patch = [f];
    }
    const s = await openSession(o), recs = [s.first, ...s.run(TOKENS)], sum = s.close();
    return { recs, sum };
  };
  const notation = (a) => a - base + 0x50000000;
  try {
    const p = await session(true), info = p.recs.find((x) => x.token === 'info'), top = info?.masked?.longest?.[0];
    ok(p.sum.ok && top?.insns === N && top.from.pc === h8(notation(FN)) && top.to?.pc === h8(notation(FN + 24)) && top.caller?.pc === '0x5014cb8f' && top.times >= 1,
      `E143, the patched routine under the mask: want ${N}: ${JSON.stringify(info?.masked ?? p.sum)}`);
    ok(p.sum.masked_longest?.insns >= N, `E143, the summary's longest: ${JSON.stringify(p.sum.masked_longest)}`);
    const c = await session(false), ci = c.recs.find((x) => x.token === 'info');
    ok(c.sum.ok && ci?.masked?.stretches > 0 && ci.masked.longest[0].insns < 60000 && !JSON.stringify(ci.masked).includes(h8(notation(FN)).slice(0, 8)),
      `E143 control: the routine without the mask: ${JSON.stringify(ci?.masked ?? c.sum)}`);
    // the stock camera, the option on and off: the same but for its own fields
    const on = await session(null), off = await session(null, false);
    const strip = (x) => { const { masked: _m, masked_longest: _l, ...rest } = x; return JSON.stringify(rest); };
    ok(on.recs.every((x) => x.masked?.stretches > 0) && off.recs.every((x) => !('masked' in x)) && !('masked_longest' in off.sum) && on.recs.map(strip).join() === off.recs.map(strip).join() && strip(on.sum) === strip(off.sum),
      `E143, the option on and off: ${on.recs.map(strip).join().slice(0, 600)} | ${off.recs.map(strip).join().slice(0, 600)}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return t;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let fail = 0;
  const all = !process.argv.includes('--units') && !process.argv.includes('--session');
  for (const [name, f, on] of [['units', maskUnits, all || process.argv.includes('--units')], ['session (E143)', maskSession, all || process.argv.includes('--session')]]) {
    if (!on) continue;
    const r = await f();
    console.log(`masked stretches, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    fail += r.bad.length;
  }
  process.exit(fail ? 1 : 0);
}
