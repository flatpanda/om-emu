// The body IS controller's link (docs/hle-gaps/4.7.md 4.7.61): the MN's six GIO pins (src/dev/ispins.mjs):
//   isPinsUnits    (no firmware) the pins' reset levels (CS 1, RST 0: the GIO default table's), an output read back in
//                  bits 0 and 4, mosi's level only while its configuration makes it an output, the outputs told to the
//                  far end once a change; the group's interrupt: IRQ 131 with a type-0 and a type-1 enable of RDY and
//                  RQ, each alone and both at once, a status write that does not clear a held level; refused: a store
//                  to an input, a direction change of RDY and CS, a bit outside the group, mosi read as the SIO's
//   node emu/test/test_ismcu.mjs [pins]
import { fileURLToPath } from 'node:url';
import { BUS } from '../src/core/mem.mjs';
import { createMachine } from '../src/machine.mjs';
import { BOARD, boardKnows } from '../src/fw/board.mjs';

function checker() {
  const r = { checks: 0, bad: [] };
  const ok = (cond, what) => { r.checks++; if (!cond) r.bad.push(what); };
  return { r, ok };
}
const refused = (fn) => { try { fn(); } catch (e) { return e === BUS ? 'BUS' : e.message; } return null; };

export function isPinsUnits() {
  const { r, ok } = checker();
  if (!boardKnows('is_link')) { ok(/no is_link/.test(refused(() => createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, isPins: true })) ?? ''), 'a board without the pins refuses isPins'); return r; }
  const none = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  ok(none.devices.ispins === undefined, 'no pins without the option');
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, isPins: true }), pins = m.devices.ispins, { intc } = m.devices, L = BOARD.is_link;
  const rd = (name, off = 0) => pins.wordRead(name, off, 4, false), wr = (name, v, off = 0) => pins.wordWrite(name, off, v, 4, false);
  const irq = () => intc.line[L.irq], en = (v) => pins.irqWrite('enable', v, 4, false), ack = (v) => pins.irqWrite('status', v, 4, false), st = () => pins.irqRead('status', 4, false);
  const outs = [];
  pins.connect({ output: (n, v) => outs.push(`${n}${v}`) });
  ok(rd('select') === 0x11 && rd('reset') === 0 && rd('ready') === 0 && rd('request') === 0 && rd('miso') === 0, `the levels at reset: CS ${rd('select')}, RST ${rd('reset')}, RDY ${rd('ready')}`);
  wr('select', 0); wr('reset', 1); wr('reset', 1);
  ok(outs.join(' ') === 'select0 reset1' && rd('select') === 0 && rd('reset') === 0x11, `the outputs once a change: ${outs}`);
  wr('mosi', 1);
  const sio = refused(() => rd('mosi'));
  wr('mosi', L.pins.mosi.config | 0x1000, 4);
  const asOut = rd('mosi');
  ok(sio === 'BUS' && asOut === 0x11 && outs.join(' ') === 'select0 reset1 mosi1', `mosi: the SIO's level unknown (${sio}), an output's 0x${asOut.toString(16)}: ${outs}`);
  // the group: each input's two types on the one IRQ
  const [rdy0, rdy1] = L.pins.ready.bits, [rq0, rq1] = L.pins.request.bits;
  ok(irq() === 0 && (st() & (rdy0 | rdy1)) === rdy1, `RDY low: status 0x${st().toString(16)}, the IRQ ${irq()}`);
  en(rdy1);
  ok(irq() === 1, 'type 1 of a low RDY raises IRQ 131');
  ack(rdy1);
  ok(irq() === 1 && (st() & rdy1), 'a write does not clear a level still held');
  pins.setInput('ready', 1);
  ack(rdy1);
  ok(irq() === 0, 'RDY high and acknowledged: the IRQ low');
  en(rdy1 | rq0);
  ok(irq() === 0, 'RQ low: its type 0 does not raise it');
  pins.setInput('request', 1);
  ok(irq() === 1 && rd('request') === 0x10, 'RQ high raises the same IRQ');
  pins.setInput('request', 0); ack(rq0);
  ok(irq() === 0, 'and drops it');
  en(rdy0 | rq1);
  pins.setInput('ready', 0); ack(rdy0);
  ok(irq() === 1, 'RQ\'s type 1 holds it with RDY\'s gone');
  en(0);
  ok(irq() === 0 && pins.log.map(([n, v]) => n + v).join(' ') === 'select0 reset1 mosi1 ready1 request1 request0 ready0', `the log ${pins.log.join(' ')}`);
  const out = L.pins.ready.config | 0x1000, bad = [() => wr('ready', 1), () => wr('ready', out, 4), () => wr('select', L.pins.select.config & ~0x1000, 4), () => wr('reset', 2), () => en(1), () => pins.wordRead('ready', 0, 2, false)].map(refused);
  ok(bad.every((x) => x === 'BUS'), `refused: ${bad}`);
  ok(/no input/.test(refused(() => pins.setInput('select', 1)) ?? ''), 'the far end sets inputs alone');
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const what = process.argv[2] ?? 'all', runs = { pins: isPinsUnits };
  let bad = 0;
  for (const [name, fn] of Object.entries(runs)) {
    if (what !== 'all' && what !== name) continue;
    const r = await fn();
    for (const b of r.bad) console.log(`  FAIL ${b}`);
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
