// The interrupt routes of the IRQs several cores attach (src/fw/irqroute.mjs, docs/hle-gaps/4.6.md 4.6.14).
//   irqRouteUnits (firmware-free, bin/test-pure.mjs): the table's shape (every IRQ once, every route's fields, the
//                 open question's IRQs all routed), routeCores' answers and refusals, and intcCalls on hand-written
//                 bytes (each form it follows, a forgotten register, a call that clears the stack slots).
//   irqRouteFirmware (E143's main block, skipped without it): intcCalls over every function of the table gives
//                 INTC_SITES_E143 exactly, the attaches' levels and handlers are the table's, the requester route's and
//                 the computed IRQs' bytes are there, and the table's IRQs have no INTC call elsewhere in the block
//                 (a raw scan for every call to the API's entries, each site read with intcCalls from its function's
//                 entry in fwmap's map when that is built, else from the table's functions only). Negative control:
//                 a table with one IRQ changed fails.
//   node emu/test/test_irqroute.mjs
import fs from 'node:fs';
import path from 'node:path';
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

// The table against the bytes: returns {checks, bad, skipped}
export function irqRouteFirmware({ body = e143Body(), sites = INTC_SITES_E143 } = {}) {
  const t = tester(), { ok } = t;
  if (!body) return Object.assign(t, { skipped: 'E143 main block not unpacked', not_run: [['the interrupt routes against E143\'s bytes', 'E143 main block not unpacked']] });
  const calls = new Map();
  for (const [e, want] of sites) {
    const got = intcCalls(body, e, SITE_ENDS_E143.get(e));
    calls.set(e, got);
    ok(JSON.stringify(got.map(site)) === JSON.stringify(want), `${hex(e)}: read ${JSON.stringify(got.map(site))}, table ${JSON.stringify(want)}`);
  }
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
  const fnFile = path.join(REPO, 'emu/out/fwmap/E143/static/functions.json');
  if (fs.existsSync(fnFile)) {
    const fns = JSON.parse(fs.readFileSync(fnFile, 'utf8')).map((f) => [parseInt(f.entry, 16), parseInt(f.end, 16)]).sort((a, b) => a[0] - b[0]);
    const routed = new Set(IRQ_ROUTES_E143.flatMap((r) => r.irqs));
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
        ok(!routed.has(c.irq), `${hex(c.at)} in ${hex(f[0])}: ${c.op} of routed IRQ ${c.irq} outside the table`);
      }
    }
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
    bad += r.bad.length;
  };
  report('interrupt routes, firmware-free (src/fw/irqroute.mjs)', irqRouteUnits());
  const fw = irqRouteFirmware();
  report('interrupt routes against E143\'s bytes', fw);
  if (!fw.skipped) {
    // negative control: one IRQ changed in the table must fail
    const sites = new Map(INTC_SITES_E143);
    sites.set(0x5050B685, [['enableOwn', 283, 'own']]);
    const neg = irqRouteFirmware({ sites });
    console.log(`negative control (0x5050b685 table says 283, the bytes 282): ${neg.bad.length ? 'caught' : 'NOT caught'}`);
    if (!neg.bad.length) bad++;
  }
  process.exit(bad ? 1 : 0);
}
