// Which core services an interrupt that several cores attach, on E143 (OM-1 v1.9): the routes the firmware's own
// attach / enable / disable calls give (docs/hle-gaps/4.6.md 4.6.14; D unless tagged, addresses in disassembly
// notation). Pure data, a lookup for the per-core interrupt delivery a multi-core machine needs, and a rule that reads
// the INTC calls of a function from the main block's bytes, which test/test_irqroute.mjs runs against the table.
//
// The INTC API (D, 0x5002e84e..0x5002eaf2 and the wrappers 0x50053f76..0x50054028): attach(irq, cpu, {level,
// handler}) writes 1 << min(level, 6) into the cpu's bank and 0 into the other three, and the same value into that
// cpu's shadow (0xa325ea80 + 0x590 * cpu + 4 * irq); enable-on(irq, cpu) copies the cpu's shadow into its bank and
// touches no other bank; disable-on writes 0 into the cpu's bank; the own-core forms take the cpu from (0x8050). So an
// IRQ attached on all four in a loop is live on the last one only, until an enable or a disable runs, and an enable
// on several cores makes it live on each of them.
import { insnLength } from '../core/cpu.mjs';

export const CODE_BASE = 0x50000000;          // disassembly notation: body offset + CODE_BASE
const RUN_OFFSET = 0x10021020;                // run-time address - disassembly address (E143's image base 0x60021020)

// The entry points (D). attachOn(d0 irq, d1 level, a0 handler, a1 cpu); detachOn(d0 irq, d1 level, a0 cpu) attaches
// no handler; attachOwn(d0 irq, d1 level, a0 handler) on (0x8050); enableOn / disableOn(d0 irq, d1 cpu); enableOwn /
// disableOwn(d0 irq) on (0x8050). attach(d0 irq, d1 cpu, a0 descriptor) is the body the wrappers call.
export const INTC_API_E143 = {
  attach: 0x5002E84E, attachOwn: 0x50053F76, attachOn: 0x50053FCD, detachOn: 0x50053FE1,
  enableOwn: 0x50053FF6, disableOwn: 0x50054004, enableOn: 0x50054012, disableOn: 0x5005401D,
  enableOwnBank: 0x5002E9F3, disableOwnBank: 0x5002E9B0, enableOnBank: 0x5002EA93, disableOnBank: 0x5002EA43,
};
const API_NAME = new Map(Object.entries(INTC_API_E143).map(([k, v]) => [v, k]));
// where each call takes its irq and its cpu: [irq register, cpu register or 'own']
const API_ARGS = {
  attach: ['d0', 'd1'], attachOwn: ['d0', 'own'], attachOn: ['d0', 'a1'], detachOn: ['d0', 'a0'],
  enableOwn: ['d0', 'own'], disableOwn: ['d0', 'own'], enableOn: ['d0', 'd1'], disableOn: ['d0', 'd1'],
  enableOwnBank: ['d0', 'own'], disableOwnBank: ['d0', 'own'], enableOnBank: ['d0', 'd1'], disableOnBank: ['d0', 'd1'],
};

// The routes. route: 'each', attached and enabled on all four cores, so every core takes its own bank's copy (the
// sources are bank-local registers: I that each bank has its own line); 'caller', attached and disabled on all four
// at init, then enabled on the core that runs the operation (or posts the deferred call) and disabled again after,
// so the IRQ follows the calling core; 'requester', attached on all four at init (bank 3, the last, live until the
// first transfer), then per transfer written by the driver straight into the bank of the core that asked for it
// (1 << 4 there, 0 in the other three); 'fixed', attached on one core only (cpu). level: the attach's level. code:
// the functions whose INTC calls INTC_SITES_E143 lists.
export const IRQ_ROUTES_E143 = [
  { irqs: [323], route: 'each', level: 4, what: 'ISC receive (bank +0x800 bit 0x4000, acked at +0x804)',
    handlers: [0x50039C4D, 0x50039D02, 0x50039D51, 0x50039DA0], code: [0x50039E4B] },
  { irqs: [324], route: 'each', level: 2, what: 'inter-CPU calls (bank +0x808 pending bits)',
    handlers: [0x5002D83A, 0x5002D965, 0x5002DA94, 0x5002DBC1], code: [0x5002CE4D] },
  { irqs: [325], route: 'each', level: 0, what: 'kernel kick ack (the handler writes its own bank +0x814)',
    handlers: [0x50003FAF], code: [0x50003FF1] },
  { irqs: [326], route: 'each', level: 0, what: 'stop request (the handler writes its own bank +0x81c and spins)',
    handlers: [0x50039E16], code: [0x50039E4B] },
  { irqs: [53, 54], route: 'caller', level: [5, 3], what: 'deferred calls: a post enables the IRQ on the posting core, ' +
    'whose ring it fills; the handler disables it on its own core', handlers: [0x50050539, 0x50050583],
    code: [0x50050279, 0x500503D4, 0x5005043F, 0x50050539, 0x50050583] },
  { irqs: [282, 283, 288, 289, 290, 291, 292, 296, 297, 298, 299, 300, 301, 302], route: 'caller', level: [4, 4, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
    what: 'imgpro engines: each operation enables its IRQ on the calling core and disables it after',
    code: [0x5048C3A0, 0x5046D1B7, 0x5046D1D9, 0x5046D42A, 0x5046D44B, 0x5046D702, 0x5046D729, 0x504817A5, 0x50483474,
      0x504835D9, 0x5050A8BA, 0x5050A8E1, 0x5050B685, 0x5050B6A6, 0x5050BB99, 0x5050BBC3, 0x5050C23E, 0x5050C284,
      0x5050C46B, 0x5050CB7D, 0x5050CBA0] },
  { irqs: [237, 238], route: 'caller', level: 5, what: 'flash reads (237 the NAND path, 238 chip 1\'s DMA, docs/hle-gaps/5.md, cores spec 3.6): ' +
    'attached and enabled on the calling core per transfer, detached and disabled after',
    code: [0x50000D7A, 0x50001078, 0x50001215, 0x50001423, 0x5000173C, 0x50001AF1, 0x50001C23] },
  { irqs: [307, 308, 309], route: 'requester', level: 4, what: 'DSP0..2 completions (engine 0x9d000000 + ch << 23, ' +
    'tasks DSP0..2 on CPU 1): 0x5042746d routes IRQ 307 + ch to the core in the request\'s byte +73, which ' +
    '0x5042670a fills from (0x8050) of the requesting core', handlers: [0x50426901, 0x5042690D, 0x5042691A],
    code: [0x5042615C] },
  { irqs: [138], route: 'fixed', cpu: 0, what: 'CPU 0 tick', code: [0x5003121C] },
  { irqs: [139], route: 'fixed', cpu: 1, what: 'CPU 1 tick (0x50038724: off and on again around a commanded sleep)', code: [0x5003121C, 0x50038724] },
  { irqs: [140], route: 'fixed', cpu: 2, what: 'CPU 2 tick (the same)', code: [0x5003121C, 0x50038724] },
  { irqs: [141], route: 'fixed', cpu: 3, what: 'CPU 3 tick (the same)', code: [0x5003121C, 0x50038724] },
  { irqs: [303, 304, 305, 306], route: 'fixed', cpu: 1, level: 5, what: 'AV back end', code: [0x50527BCF] },
];

// Evidence the straight-line rule cannot read, as bytes (D): the requester route's, the computed imgpro IRQs' and the
// deferred posts' core kept in a stack slot across a call. [address, hex bytes, what].
export const ROUTE_BYTES_E143 = [
  [0x5042671C, '325080', '0x5042670a: mov (0x8050),d2, the requesting core'],
  [0x50426728, 'f85b49', '0x5042670a: movbu d2,(73,a3), into the request'],
  [0x50426749, 'ddb4f3c0', '0x5042670a: a request from another core than CPU 1 is posted to CPU 1 (call 0x50035afd, d0 = 1)'],
  [0x50427491, 'fcddcc042099', '0x5042746d: mov 0x992004cc,a1 (bank 0, IRQ 307 + ch)'],
  [0x504274A2, 'fcddcc043099', '0x5042746d: mov 0x993004cc,a1 (bank 1)'],
  [0x504274B3, 'fcddcc04b099', '0x5042746d: mov 0x99b004cc,a1 (bank 2)'],
  [0x504274C4, 'fcdccc04b899', '0x5042746d: mov 0x99b804cc,a0 (bank 3)'],
  [0x504835C1, 'fac22001', '0x50483474: add 288,d2, the channel\'s IRQ 288 + n for its own-core enable'],
  [0x5048366D, 'fac02001', '0x504835d9: add 288,d0, the same'],
  [0x504817CD, '2c2001', '0x504817a5: mov 288,d0, then add d2 for its own-core disable'],
  [0x500503DF, '3050804208', '0x500503d4: mov (0x8050),d0; mov d0,(8,sp): the posting core'],
  [0x50050421, '59088035', '0x500503d4: mov (8,sp),d1; mov 53,d0: IRQ 53 enabled on the posting core'],
  [0x5005044A, '3050804208', '0x5005043f: mov (0x8050),d0; mov d0,(8,sp): the posting core'],
  [0x5005048C, '59088036', '0x5005043f: mov (8,sp),d1; mov 54,d0: IRQ 54 enabled on the posting core'],
];

const ALL = [0, 1, 2, 3];
// The cores whose bank has the IRQ live once the firmware's calls for it have run: every core for 'each', the given
// one for 'fixed', the calling (posting, requesting) core for 'caller' and 'requester' (caller: 0..3, required there).
// An IRQ the table does not route throws: its route has no evidence here.
export function routeCores(irq, caller) {
  const r = irqRoute(irq);
  if (!r) throw new Error(`irqroute: IRQ ${irq} has no route in IRQ_ROUTES_E143`);
  if (r.route === 'each') return [...ALL];
  if (r.route === 'fixed') return [r.cpu];
  if (!Number.isInteger(caller) || caller < 0 || caller > 3) throw new Error(`irqroute: IRQ ${irq} (${r.route}) follows the calling core: give it (0..3), not ${caller}`);
  return [caller];
}
export function irqRoute(irq) { return IRQ_ROUTES_E143.find((r) => r.irqs.includes(irq)) ?? null; }

// The INTC calls in the straight-line code of the function at entry (up to end, exclusive), read from the main block's
// bytes: [{at, op, irq, cpu}], irq and cpu the immediates last loaded into the call's registers (a number, 'own' for
// a value read from (0x8050), or null when the rule cannot tell). The rule follows the forms the INTC callers use: mov
// imm8 / imm16 / imm32 and clr into d0..d3 / a0..a3, register moves, ext*, mov (0x8050),Dn, and word stores and loads
// at (d8,sp); any other instruction forgets every register; a call forgets d0, d1, a0, a1 and the stack slots and
// keeps d2, d3, a2, a3, which a callee saves (its movm; the MN10300 calling convention).
export function intcCalls(body, entry, end) {
  const out = [];
  let reg = {}, slot = {};
  const D = (n) => `d${n}`, A = (n) => `a${n}`;
  const s16 = (o) => (body[o] | body[o + 1] << 8) << 16 >> 16;
  const s32 = (o) => body[o] | body[o + 1] << 8 | body[o + 2] << 16 | body[o + 3] << 24;
  for (let o = entry - CODE_BASE; o < end - CODE_BASE;) {
    const op = body[o], p = body[o + 1];
    const len = insnLength(op, op >= 0xf0 && op <= 0xfe && op !== 0xf7 ? p : 0);
    if (!len) throw new Error(`intcCalls: no instruction length at ${(o + CODE_BASE).toString(16)}`);
    let to = null;
    if (op === 0xdd) to = o + s32(o + 1);
    else if (op === 0xcd) to = o + s16(o + 1);
    else if (op === 0xfc && p === 0xff) to = o + s32(o + 2);
    else if (op === 0xfa && p === 0xff) to = o + s16(o + 2);
    if (to !== null) {
      const name = API_NAME.get(to + CODE_BASE);
      if (name) {
        const [ir, cr] = API_ARGS[name];
        const val = (r) => (reg[r] === undefined ? null : reg[r]);
        const c = { at: o + CODE_BASE, op: name, irq: val(ir), cpu: cr === 'own' ? 'own' : val(cr) };
        if (name === 'attachOn' || name === 'attachOwn') {                          // d1 level, a0 handler (run-time)
          c.level = val('d1');
          c.handler = typeof reg.a0 === 'number' ? (reg.a0 - RUN_OFFSET) >>> 0 : null;
        }
        out.push(c);
      }
      reg = { d2: reg.d2, d3: reg.d3, a2: reg.a2, a3: reg.a3 }; slot = {};
    } else if (op <= 0x0f && (op & 3) === 0) reg[D(op >> 2)] = 0;                               // clr Dn
    else if (op >= 0x80 && op <= 0x8f) {                                                       // mov imm8,Dn / mov Dm,Dn
      if ((op >> 2 & 3) === (op & 3)) reg[D(op & 3)] = (p << 24 >> 24) >>> 0;
      else reg[D(op & 3)] = reg[D(op >> 2 & 3)];
    } else if (op >= 0x90 && op <= 0x9f) {                                                     // mov imm8,An / mov Am,An
      if ((op >> 2 & 3) === (op & 3)) reg[A(op & 3)] = (p << 24 >> 24) >>> 0;
      else reg[A(op & 3)] = reg[A(op >> 2 & 3)];
    } else if (op >= 0x2c && op <= 0x2f) reg[D(op & 3)] = s16(o + 1) >>> 0;                    // mov imm16,Dn
    else if (op >= 0x24 && op <= 0x27) reg[A(op & 3)] = s16(o + 1) >>> 0;                      // mov imm16,An
    else if (op === 0xfc && p >= 0xcc && p <= 0xcf) reg[D(p & 3)] = s32(o + 2) >>> 0;          // mov imm32,Dn
    else if (op === 0xfc && p >= 0xdc && p <= 0xdf) reg[A(p & 3)] = s32(o + 2) >>> 0;          // mov imm32,An
    else if (op === 0xf1 && p >= 0xe0 && p <= 0xef) reg[A(p & 3)] = reg[D(p >> 2 & 3)];        // mov Dm,An
    else if (op === 0xf1 && p >= 0xd0 && p <= 0xdf) reg[D(p & 3)] = reg[A(p >> 2 & 3)];        // mov Am,Dn
    else if (op >= 0x10 && op <= 0x1f) { /* ext* Dn: the INTC arguments are small, the value stands */ }
    else if (op >= 0x30 && op <= 0x33 && p === 0x50 && body[o + 2] === 0x80) reg[D(op & 3)] = 'own';   // mov (0x8050),Dn
    else if ((op & 0xf3) === 0x42) slot[body[o + 1]] = reg[D(op >> 2 & 3)];                    // mov Dn,(d8,sp)
    else if ((op & 0xf3) === 0x43) slot[body[o + 1]] = reg[A(op >> 2 & 3)];                    // mov An,(d8,sp)
    else if (op >= 0x58 && op <= 0x5b) reg[D(op & 3)] = slot[p];                               // mov (d8,sp),Dn
    else if (op >= 0x5c && op <= 0x5f) reg[A(op & 3)] = slot[p];                               // mov (d8,sp),An
    else reg = {};
    o += len;
  }
  return out;
}

// What intcCalls reads in each function of IRQ_ROUTES_E143's code lists: [op, irq, cpu] per call, in order (cpu
// 'own' for (0x8050), null where the rule cannot tell: the deferred-call posts keep it in a stack slot across a call,
// ROUTE_BYTES_E143 has their bytes; irq null where it is computed, 288 + the imgpro channel, ROUTE_BYTES_E143 too).
export const site = (c) => [c.op, c.irq, c.cpu];
const onEach = (op, irq) => ALL.map((c) => [op, irq, c]);
const own = (op, ...irqs) => irqs.map((i) => [op, i, 'own']);
const transfer = (irq) => [['attachOn', irq, 'own'], ['enableOn', irq, 'own'], ['detachOn', irq, 'own'], ['disableOn', irq, 'own']];
export const INTC_SITES_E143 = new Map([
  [0x50000D7A, transfer(237)], [0x50001078, transfer(237)], [0x50001215, transfer(237)], [0x50001423, transfer(237)],
  [0x5000173C, transfer(238)], [0x50001AF1, transfer(238)], [0x50001C23, transfer(238)],
  [0x50003FF1, [...onEach('attachOn', 325), ...onEach('enableOn', 325)]],
  [0x5002CE4D, [...onEach('attachOn', 324), ...onEach('enableOn', 324)]],
  [0x5003121C, [['attach', 138, 0], ['attach', 139, 1], ['attach', 140, 2], ['attach', 141, 3]]],
  // the sleep of CPUs 1..3: its own tick off, by three branches on (0x8050), and on again at their join, whose IRQ
  // (139 / 140 / 141 by the branch taken) the straight-line rule reads as the last branch's 141
  [0x50038724, [['disableOwnBank', 139, 'own'], ['disableOwnBank', 140, 'own'], ['disableOwnBank', 141, 'own'], ['enableOwnBank', 141, 'own']]],
  [0x50039E4B, [...onEach('attachOn', 323), ...onEach('enableOn', 323), ...onEach('attachOn', 326), ...onEach('enableOn', 326)]],
  [0x50050279, [...onEach('attachOn', 53), ...onEach('disableOn', 53), ...onEach('attachOn', 54), ...onEach('disableOn', 54),
    ...own('attachOwn', 55, 56, 57, 58)]],
  [0x500503D4, [['enableOn', 53, null]]], [0x5005043F, [['enableOn', 54, null]]],
  [0x50050539, [['disableOn', 53, 'own']]], [0x50050583, [['disableOn', 54, 'own']]],
  [0x5042615C, [307, 308, 309].flatMap((i) => onEach('attachOn', i))],
  [0x5046D1B7, own('enableOwn', 283)], [0x5046D1D9, own('disableOwn', 283)],
  [0x5046D42A, own('enableOwn', 299)], [0x5046D44B, own('disableOwn', 299)],
  [0x5046D702, own('enableOwn', 301)], [0x5046D729, own('disableOwn', 301)],
  [0x504817A5, own('disableOwn', 302, 290, null)], [0x50483474, own('enableOwn', 302, 290, null)],
  [0x504835D9, own('enableOwn', 302, 290, null)],
  [0x5048C3A0, [288, 289, 290, 291, 292, 298, 301, 299, 300, 282, 283, 296, 297, 302]
    .flatMap((i) => ALL.flatMap((c) => [['attachOn', i, c], ['disableOn', i, c]]))],
  [0x5050A8BA, own('enableOwn', 300)], [0x5050A8E1, own('disableOwn', 300)],
  [0x5050B685, own('enableOwn', 282)], [0x5050B6A6, own('disableOwn', 282)],
  [0x5050BB99, own('enableOwn', 296)], [0x5050BBC3, own('disableOwn', 296)],
  [0x5050C23E, own('enableOwn', 298)], [0x5050C284, own('disableOwn', 298)], [0x5050C46B, own('enableOwn', 298)],
  [0x5050CB7D, own('enableOwn', 297)], [0x5050CBA0, own('disableOwn', 297)],
  [0x50527BCF, [303, 304, 305, 306].map((i) => ['attachOn', i, 1])],
]);
// The functions' ends (fwmap's static map, emu/out/fwmap/E143/static/functions.json): where intcCalls stops.
export const SITE_ENDS_E143 = new Map([
  [0x50000D7A, 0x50000F1D], [0x50001078, 0x50001215], [0x50001215, 0x500013A4], [0x50001423, 0x5000159A],
  [0x5000173C, 0x50001841], [0x50001AF1, 0x50001C23], [0x50001C23, 0x50001D4C], [0x50003FF1, 0x50004061],
  [0x5002CE4D, 0x5002CED4], [0x5003121C, 0x50031306], [0x50038724, 0x500387B9], [0x50039E4B, 0x50039F3A], [0x50050279, 0x500503CF],
  [0x500503D4, 0x5005043F], [0x5005043F, 0x500504AA], [0x50050539, 0x50050583], [0x50050583, 0x500505CD],
  [0x5042615C, 0x504262B5], [0x5046D1B7, 0x5046D1D9], [0x5046D1D9, 0x5046D230], [0x5046D42A, 0x5046D44B],
  [0x5046D44B, 0x5046D4A6], [0x5046D702, 0x5046D729], [0x5046D729, 0x5046D78C], [0x504817A5, 0x504817E7],
  [0x50483474, 0x504835D9], [0x504835D9, 0x5048367B], [0x5048C3A0, 0x5048C9D1], [0x5050A8BA, 0x5050A8E1],
  [0x5050A8E1, 0x5050A942], [0x5050B685, 0x5050B6A6], [0x5050B6A6, 0x5050B6FD], [0x5050BB99, 0x5050BBC3],
  [0x5050BBC3, 0x5050BC2B], [0x5050C23E, 0x5050C284], [0x5050C284, 0x5050C319], [0x5050C46B, 0x5050C4B1],
  [0x5050CB7D, 0x5050CBA0], [0x5050CBA0, 0x5050CC08], [0x50527BCF, 0x50527EE1],
]);
