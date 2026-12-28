// The interrupt routes of the IRQs several cores attach (src/fw/irqroute.mjs, docs/hle-gaps/4.6.md 4.6.14).
//   irqRouteUnits (firmware-free, bin/test-pure.mjs): the table's shape (every IRQ once, every route's fields, the
//                 open question's IRQs all routed), routeCores' answers and refusals, and intcCalls on hand-written
//                 bytes (each form it follows, a forgotten register, a call that clears the stack slots).
//   irqRouteFirmware (E143's main block, skipped without it): intcCalls over every function of the table gives
//                 INTC_SITES_E143 exactly, the attaches' levels and handlers are the table's, the requester route's and
//                 the computed IRQs' bytes are there, and the table's IRQs have no INTC call elsewhere in the block
//                 (a raw scan for every call to the API's entries, each site read with intcCalls from its function's
//                 entry in fwmap's map when that is built, else from the table's functions only). The calls whose IRQ
//                 the straight-line rule cannot read are UNREAD_E143's, no more and no fewer, and none of the IRQs their
//                 code or their data tables give them, read from the block, is in the table. Negative controls: a
//                 table with one IRQ changed fails, and so does a routed IRQ in one of those tables.
//   node emu/test/test_irqroute.mjs
import fs from 'node:fs';
import path from 'node:path';
import { notRun } from './testrun.mjs';
import {
  IRQ_ROUTES_E143, INTC_API_E143, INTC_SITES_E143, SITE_ENDS_E143, ROUTE_BYTES_E143, CODE_BASE, irqRoute, routeCores,
  intcCalls, site,
} from '../src/fw/irqroute.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const RUN_BASE = 0x60021020;                  // the block's first byte at run time (E143)
const hex = (a) => '0x' + (a >>> 0).toString(16);
// docs/hle-gaps/10.md item 8's IRQs
const OPEN_Q8 = [282, 283, 288, 289, 290, 291, 292, 296, 297, 298, 299, 300, 301, 302, 307, 308, 309, 53, 54, 323, 324, 325, 326];

export function irqRouteUnits() {
  const t = tester(), { ok } = t;
  const seen = new Map();
  for (const r of IRQ_ROUTES_E143) {
    ok(['each', 'caller', 'requester', 'fixed'].includes(r.route), `route ${r.route} of ${r.irqs}`);
    ok(r.irqs.length > 0 && r.irqs.every((i) => Number.isInteger(i) && i >= 0 && i < 356), `IRQs ${r.irqs}`);
    ok(r.route !== 'fixed' || [0, 1, 2, 3].includes(r.cpu), `fixed route of ${r.irqs} without a cpu`);
    ok(r.code.length > 0 && r.code.every((e) => INTC_SITES_E143.has(e) && SITE_ENDS_E143.has(e)), `code of ${r.irqs} not all in INTC_SITES_E143 / SITE_ENDS_E143`);
    ok(!Array.isArray(r.level) || r.level.length === r.irqs.length, `levels of ${r.irqs}`);
    for (const i of r.irqs) { ok(!seen.has(i), `IRQ ${i} routed twice`); seen.set(i, r); }
  }
  for (const i of OPEN_Q8) ok(irqRoute(i) !== null, `open question 8's IRQ ${i} has no route`);
  ok(irqRoute(200) === null, 'an unrouted IRQ gives null');
  ok(JSON.stringify(routeCores(324)) === '[0,1,2,3]', 'IPI 324 on every core');
  ok(JSON.stringify(routeCores(141)) === '[3]', 'tick 141 on CPU 3');
  ok(JSON.stringify(routeCores(53, 3)) === '[3]', 'a deferred call posted on CPU 3 interrupts CPU 3');
  ok(JSON.stringify(routeCores(308, 2)) === '[2]', 'DSP1 completes on its requester');
  ok(/calling core/.test(thrown(() => routeCores(290))?.message ?? ''), 'a caller route without the caller throws');
  ok(/calling core/.test(thrown(() => routeCores(290, 4))?.message ?? ''), 'a caller route with core 4 throws');
  ok(/no route/.test(thrown(() => routeCores(200, 0))?.message ?? ''), 'an unrouted IRQ throws');
  for (const [e, end] of SITE_ENDS_E143) ok(end > e && INTC_SITES_E143.has(e), `end of ${hex(e)}`);
  for (const [a, bytes] of ROUTE_BYTES_E143) ok(/^([0-9a-f]{2})+$/.test(bytes) && a >= CODE_BASE, `route bytes at ${hex(a)}`);

  // intcCalls on hand-written bytes at CODE_BASE + 0x100: a call32 to `to` at offset o
  const call32 = (o, to) => { const d = (to - CODE_BASE) - o; return [0xdd, d & 0xff, d >> 8 & 0xff, d >> 16 & 0xff, d >>> 24, 0x00, 0x04]; };
  const run = (bytes) => {
    const body = new Uint8Array(0x200);
    body.set(bytes, 0x100);
    return intcCalls(body, CODE_BASE + 0x100, CODE_BASE + 0x100 + bytes.length).map((c) => [...site(c), c.level, c.handler]);
  };
  const seq = (...parts) => { const out = []; for (const p of parts) out.push(...(typeof p === 'function' ? p(0x100 + out.length) : p)); return out; };
  // mov 288,d0; mov 5,d1; mov 0x60447921,a0; mov 3,a1; call attachOn
  let got = run(seq([0x2c, 0x20, 0x01, 0x85, 0x05, 0xfc, 0xdc, 0x21, 0x79, 0x44, 0x60, 0x95, 0x03], (o) => call32(o, INTC_API_E143.attachOn)));
  ok(JSON.stringify(got) === JSON.stringify([['attachOn', 288, 3, 5, 0x50426901]]), `attachOn's arguments: ${JSON.stringify(got)}`);
  // mov (0x8050),d1; mov 53,d0; extbu d1; call enableOn
  got = run(seq([0x31, 0x50, 0x80, 0x80, 0x35, 0x15], (o) => call32(o, INTC_API_E143.enableOn)));
  ok(JSON.stringify(got) === JSON.stringify([['enableOn', 53, 'own', undefined, undefined]]), `(0x8050) as the cpu: ${JSON.stringify(got)}`);
  // clr d0; mov d0,(8,sp); mov 54,d0; mov (8,sp),d1; call disableOn
  got = run(seq([0x00, 0x42, 0x08, 0x80, 0x36, 0x59, 0x08], (o) => call32(o, INTC_API_E143.disableOn)));
  ok(JSON.stringify(got) === JSON.stringify([['disableOn', 54, 0, undefined, undefined]]), `a stack slot: ${JSON.stringify(got)}`);
  // mov 288,d0; add d2,d0 (e8, forgets); call enableOwn
  got = run(seq([0x2c, 0x20, 0x01, 0xe8], (o) => call32(o, INTC_API_E143.enableOwn)));
  ok(JSON.stringify(got) === JSON.stringify([['enableOwn', null, 'own', undefined, undefined]]), `an add forgets the irq: ${JSON.stringify(got)}`);
  // mov 2,d0; mov d0,(4,sp); call enableOwn; mov (4,sp),d1; mov 7,d0; call enableOn: the first call clears the slot
  got = run(seq([0x80, 0x02, 0x42, 0x04], (o) => call32(o, INTC_API_E143.enableOwn), [0x59, 0x04, 0x80, 0x07], (o) => call32(o, INTC_API_E143.enableOn)));
  ok(JSON.stringify(got) === JSON.stringify([['enableOwn', 2, 'own', undefined, undefined], ['enableOn', 7, null, undefined, undefined]]), `a call clears the slots: ${JSON.stringify(got)}`);
  // mov d2,d1 copies (d2 = mov 3 via imm8 8a 03); mov d1,a1 (f1 e5)
  got = run(seq([0x8a, 0x03, 0x89, 0x2c, 0x43, 0x01, 0xf1, 0xe5, 0x85, 0x04], (o) => call32(o, INTC_API_E143.attachOn)));
  ok(JSON.stringify(got) === JSON.stringify([['attachOn', 323, 3, 4, null]]), `register moves: ${JSON.stringify(got)}`);
  return t;
}

function e143Body() {
  const file = path.join(REPO, 'unpacked/E143/OLY_E_143_1900_0000_0000.BIN.blk00000000.OE.0100.bin');
  return fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null;
}

// The INTC calls outside the table whose IRQ intcCalls gives as null (E143, D from the disassembly), as [the calls' sites,
// what the IRQ comes from, irqs(R) reading it from the block]. R: u8 / u16 / u32 at a run-time address, and imm, the
// immediate a mov at a disassembly address loads into d0 or d2
const SERIAL = [0x6011BC18, 0x6011BC9C, 0x6011BD20], up = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const UNREAD_E143 = [
  [[0x500346FF, 0x50034711, 0x50034883, 0x50034898, 0x50034949, 0x5003495B, 0x500349F3, 0x50034A08, 0x50034D30, 0x50034D42, 0x50034D90, 0x50034DA5],
    'mov 9,d0, forgotten at the read of the core from (0xa32a5898)',
    ({ imm }) => [0x500346F1, 0x5003470C, 0x50034878, 0x5003488A, 0x50034935, 0x50034950, 0x500349E8, 0x500349FA, 0x50034D1C, 0x50034D37, 0x50034D85, 0x50034D97].map(imm)],
  // 0x500525c7 gives the entry by the pin, from the 182 halfwords that end where the entries begin (the last is 0)
  [[0x50052272], 'the GIO pins\' entries of 32 bytes at run-time 0x600268f4, +8', ({ u16, u32 }) => up(182, (i) => u32(0x600268F4 + 32 * u16(0x60026788 + 2 * i) + 8))],
  // 11 units of 12 bytes, {level, IRQ, handler}, in each table (0x5005d6b9 adds the third's address to 12 x the unit too);
  // in the third an entry whose handler is 0 is not attached (0x5005d72d)
  [[0x5005D69B, 0x5005D6B2, 0x5005D6D1, 0x5005D704, 0x5005D71B, 0x5005D73A], 'the serial units\' three tables, +4',
    ({ u32 }) => SERIAL.flatMap((t, k) => up(11, (i) => t + 12 * i).filter((e) => k < 2 || u32(e + 8) !== 0).map((e) => u32(e + 4)))],
  // {handler, u8 level, u8 IRQ} by the channel. The ticks' channels 1 to 4 have entries too, IRQs 138 to 141, but both callers
  // (0x50064313, 0x50064347) attach only an entry of {u16 channel, enable, cpu} at 0x6011e0a0 whose enable is 1
  [[0x5006446D, 0x50064490], 'the timer channels\' entries of 8 bytes at run-time 0x6011e680, +5, for the enabled channels',
    ({ u8, u16 }) => up(32, (i) => 0x6011E0A0 + 6 * i).filter((e) => u16(e + 2) === 1).map((e) => u8(0x6011E680 + 8 * u16(e) + 5))],
  [[0x5101D1D3], 'mov 311 to 316,d2 by the unit 0 to 5, 255 for another', ({ imm }) => [0x5101D156, 0x5101D15D, 0x5101D164, 0x5101D16B, 0x5101D172, 0x5101D179, 0x5101D180].map(imm)],
];
// the routed IRQs among those the calls of UNREAD_E143 can have in this body: [[what, irqs]]
function unreadRouted(body, routed) {
  const u8 = (a) => body[a - RUN_BASE], u16 = (a) => u8(a) | u8(a + 1) << 8, u32 = (a) => (u16(a) | u16(a + 2) << 16) >>> 0;
  const imm = (a) => { const o = a - CODE_BASE; if (body[o] === 0x80) return body[o + 1]; if (body[o] === 0x2e) return body[o + 1] | body[o + 2] << 8; throw new Error(`no mov of an immediate to d0 or d2 at ${hex(a)}`); };
  return UNREAD_E143.map(([, what, irqs]) => { const all = irqs({ u8, u16, u32, imm }); return [what, all.length, all.filter((i) => routed.has(i) || !(i >= 0 && i < 356))]; });
}
// the table's functions as intcCalls reads them: [entry, the calls, whether they are the table's]
const readSites = (body, sites) => [...sites].map(([e, want]) => { const got = intcCalls(body, e, SITE_ENDS_E143.get(e)); return [e, got, JSON.stringify(got.map(site)) === JSON.stringify(want)]; });

// The table against the bytes: returns {checks, bad, skipped}
export function irqRouteFirmware() {
  const body = e143Body(), sites = INTC_SITES_E143;
  const t = tester(), { ok } = t;
  if (!body) return Object.assign(t, { skipped: 'E143 main block not unpacked', not_run: [['the interrupt routes against E143\'s bytes', 'E143 main block not unpacked']] });
  const calls = new Map();
  for (const [e, got, same] of readSites(body, sites)) {
    calls.set(e, got);
    ok(same, `${hex(e)}: read ${JSON.stringify(got.map(site))}, table ${JSON.stringify(sites.get(e))}`);
  }
  // negative control: the bytes at 0x5050b685 say 282
  const changed = readSites(body, new Map(sites).set(0x5050B685, [['enableOwn', 283, 'own']])).filter(([, , same]) => !same).map(([e]) => hex(e));
  ok(changed.join() === '0x5050b685', `negative control, 283 in the table at 0x5050b685: caught at ${changed.join() || 'no function'}`);
  for (const r of IRQ_ROUTES_E143) {
    for (const e of r.code) {
      for (const c of calls.get(e) ?? []) {
        if (!r.irqs.includes(c.irq) || c.level === undefined) continue;
        const k = r.irqs.indexOf(c.irq), level = Array.isArray(r.level) ? r.level[k] : r.level;
        if (level !== undefined) ok(c.level === level, `${hex(c.at)}: IRQ ${c.irq} attached at level ${c.level}, table ${level}`);
        if (r.handlers) {
          // per core (four handlers of one IRQ), per IRQ (one each), or one for all
          const h = r.irqs.length === 1 && r.handlers.length === 4 ? r.handlers[c.cpu] : r.handlers.length === r.irqs.length ? r.handlers[k] : r.handlers[0];
          ok(c.handler === h, `${hex(c.at)}: IRQ ${c.irq} handler ${hex(c.handler)}, table ${hex(h)}`);
        }
      }
    }
  }
  for (const [a, bytes, what] of ROUTE_BYTES_E143) {
    const o = a - CODE_BASE, got = Buffer.from(body.subarray(o, o + bytes.length / 2)).toString('hex');
    ok(got === bytes, `${hex(a)} (${what}): ${got}, want ${bytes}`);
  }
  // completeness: every direct call to an INTC entry in the block, by a raw scan of the four call forms; the ones
  // inside the table's functions are accounted for above; for the rest, the function each lies in (fwmap's static
  // map, when it is built) is read with intcCalls, and none may name a routed IRQ
  const entries = new Set(Object.values(INTC_API_E143).map((a) => a - CODE_BASE));
  const s16 = (o) => (body[o] | body[o + 1] << 8) << 16 >> 16, s32 = (o) => body[o] | body[o + 1] << 8 | body[o + 2] << 16 | body[o + 3] << 24;
  const inTable = (a) => [...SITE_ENDS_E143].some(([e, end]) => a >= e && a < end);
  const outside = [];
  for (let o = 0; o + 7 <= body.length; o++) {
    const op = body[o];
    let to = null;
    if (op === 0xdd) to = o + s32(o + 1); else if (op === 0xcd) to = o + s16(o + 1);
    else if (op === 0xfc && body[o + 1] === 0xff) to = o + s32(o + 2); else if (op === 0xfa && body[o + 1] === 0xff) to = o + s16(o + 2);
    if (to !== null && entries.has(to) && !inTable(o + CODE_BASE)) outside.push(o + CODE_BASE);
  }
  ok(outside.length > 100, `the raw scan finds the INTC calls outside the table's functions (${outside.length})`);
  const routed = new Set(IRQ_ROUTES_E143.flatMap((r) => r.irqs));
  for (const [what, n, hit] of unreadRouted(body, routed)) ok(n > 0 && !hit.length, `${what}: ${n} IRQs, of them routed or no IRQ: ${hit}`);
  // negative control: a routed IRQ, 288, in the first serial table's first entry and in the third's second (its first has
  // no handler)
  const other = body.slice();
  for (const e of [SERIAL[0], SERIAL[2] + 12]) other.set([288 & 0xff, 288 >> 8], e + 4 - RUN_BASE);
  const caught = unreadRouted(other, routed).filter(([, , hit]) => hit.length);
  ok(caught.length === 1 && caught[0][2].join() === '288,288', `negative control, 288 in two of the serial units' entries: ${JSON.stringify(caught)}`);
  const fnFile = path.join(REPO, 'emu/out/fwmap/E143/static/functions.json');
  if (fs.existsSync(fnFile)) {
    const fns = JSON.parse(fs.readFileSync(fnFile, 'utf8')).map((f) => [parseInt(f.entry, 16), parseInt(f.end, 16)]).sort((a, b) => a[0] - b[0]);
    const unread = [];
    const done = new Set();
    let unmapped = 0;
    for (const a of outside) {
      let lo = 0, hi = fns.length - 1, f = null;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (fns[m][0] <= a) { f = fns[m]; lo = m + 1; } else hi = m - 1; }
      if (!f || a >= f[1]) { unmapped++; continue; }
      if (done.has(f[0])) continue;
      done.add(f[0]);
      for (const c of intcCalls(body, f[0], f[1])) {
        // the INTC API's own wrappers forward their arguments; they are not routes
        if (Object.values(INTC_API_E143).includes(f[0])) continue;
        if (c.irq === null) { unread.push(c.at); continue; }
        ok(!routed.has(c.irq), `${hex(c.at)} in ${hex(f[0])}: ${c.op} of routed IRQ ${c.irq} outside the table`);
      }
    }
    const want = UNREAD_E143.flatMap(([at]) => at).sort((a, b) => a - b);
    unread.sort((a, b) => a - b);
    ok(unread.join() === want.join(), `the calls whose IRQ is not read: not in UNREAD_E143 ${unread.filter((a) => !want.includes(a)).map(hex)}; not in the block ${want.filter((a) => !unread.includes(a)).map(hex)}`);
    // E143 (X 2026-12-01): three call sites lie outside the static map (0x50122300 and 0x502c0e79, own-core attaches of
    // IRQs 60 and 14; 0x507f9127, MDET's IRQ 279 on CPU 3); none of them is a routed IRQ
    ok(unmapped <= 3, `INTC calls outside fwmap's functions: ${unmapped}`);
  } else t.not_run = [['the INTC calls outside the route table, by function', 'no emu/out/fwmap/E143/static/functions.json (node emu/bin/fwmap.mjs static)']];
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  const report = (name, r) => {
    console.log(`${name}: ${r.skipped ? `skipped (${r.skipped})` : `${r.checks - r.bad.length}/${r.checks}`}`);
    r.bad.slice(0, 20).forEach((x) => console.log('  ', x));
    (r.not_run ?? []).forEach(([what, why]) => notRun(what, why));
    bad += r.bad.length;
  };
  report('interrupt routes, firmware-free (src/fw/irqroute.mjs)', irqRouteUnits());
  report('interrupt routes against E143\'s bytes', irqRouteFirmware());
  process.exit(bad ? 1 : 0);
}
