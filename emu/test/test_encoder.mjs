// The dial encoder block's model (src/dev/encoder.mjs A-ENC-1; docs/hle-gaps/4.7.md 4.7.41) on a bare machine: the
// words the driver's attach, configuration and enable write (E143 0x50059eee, 0x50059f57, 0x50059fc5) kept, the
// enable word read back (the enable's OR), a turn refused before the channel is enabled, a turn moving the channel's
// 10-bit counter (+0x38 + 4 k, +0xb8 + 4 k) by one count per detent with the bank's pending bit and IRQ 318, the
// handler's write-back of the pending word clearing it and the line (one bit alone clearing that bit), a pending bit
// not enabled leaving the line low (the control of the line's rule), the disable of the bodies that have one (E122
// 0x5017c3e8: the start words read back, the run word 0 with the bank's last channel; a turn then refused), and the refusals of the driver's other values,
// of an offset it does not use, a counter write, a halfword, an unaligned word and a debugger access. The firmware's
// own driver and reader on the model run in test_dialcomp.mjs (H-ENCINIT).
//   node emu/test/test_encoder.mjs
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

export function encoderUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { encoder: enc, intc } = m.devices, irq = BOARD.encoder.irq;
  m.stderr = () => {};
  const rd = (o, w = 4) => enc.read(o, w, false), wr = (o, v, w = 4) => enc.write(o, v, w, false);
  ok(enc !== undefined && enc.cfg.base === 0x9BA80000 && irq === 318 && intc.line[irq] === 0, 'the machine builds the block on the E143 board with IRQ 318, its line low');
  ok(throwsAs(() => enc.turn(2, 1), Error) && enc.counter[2] === 0, 'a turn before the driver enabled the channel is refused');
  // the driver's set-up of channels 2 and 3 (bank 1): the attach's clears, the configuration, the enable
  wr(0x80, 0); wr(0x84, 0);
  for (const c of [2, 3]) {
    const k = c - 2;
    wr(0xA0 + 4 * k, 0x133004 + k); wr(0xA8 + 4 * k, 0x300 + k); wr(0x94, 0x31);
    wr(0x88, 1 << k); wr(0x8C, rd(0x8C) | (1 << k)); wr(0x98 + 4 * k, 1); wr(0x90, 1);
  }
  const inf = enc.info();
  ok(rd(0x8C) === 3 && rd(0x88) === 0 && inf.config[2][0] === 0x133004 && inf.config[3][1] === 0x301 && inf.config2[1] === 0x31 && enc.enabled(2) && enc.enabled(3) && !enc.enabled(0),
    `the enable word reads back its bits, the configuration words kept, channels 2 and 3 enabled: ${JSON.stringify(inf)}`);
  // a "+" detent of channel 2 (a fall), then a "-" detent of channel 3 (a rise)
  enc.turn(2, -1);
  ok(rd(0xB8) === 0x3FF && rd(0x88) === 1 && intc.line[irq] === 1, `a fall from 0 wraps to 1023 in 10 bits, channel 2's pending bit and IRQ 318 high (counter ${rd(0xB8)}, pending ${rd(0x88)})`);
  enc.turn(3, 1);
  ok(rd(0xBC) === 1 && rd(0x88) === 3 && rd(0x38) === 0, 'channel 3 rises by one; both pending bits; bank 0\'s counter untouched');
  wr(0x88, 1);
  ok(rd(0x88) === 2 && intc.line[irq] === 1, 'one bit written back clears it alone; the IRQ stays high');
  wr(0x88, rd(0x88));
  ok(rd(0x88) === 0 && intc.line[irq] === 0, 'the pending word written back clears it and the IRQ drops');
  enc.turn(2, 3);
  ok(rd(0xB8) === 2 && enc.turns[2] === 4, `three detents at once: three counts (counter ${rd(0xB8)}), four detents in all`);
  wr(0x88, 1);
  // the control: a pending bit whose enable bit is clear leaves the line low
  wr(0x8C, 2);
  enc.pending[1] = 1; enc.updateLine();
  ok(intc.line[irq] === 0, 'a pending bit not enabled does not raise IRQ 318');
  enc.pending[1] = 0; wr(0x8C, 3);
  ok(throwsAs(() => enc.turn(2, 1), Error) === false && rd(0x88) === 1 && intc.line[irq] === 1, 'with the bit enabled again a turn raises it');
  wr(0x88, 1);
  // the driver's disable, channel 3 and then channel 2: the run word falls with the bank's last start word alone
  const disable = (c) => {
    const k = c - 2;
    wr(0x88, 1 << k); wr(0x8C, rd(0x8C) & ~(1 << k)); wr(0x98 + 4 * k, 0);
    if (!(rd(0x98) & 1) && !(rd(0x9C) & 1)) wr(0x90, 0);
  };
  enc.turn(3, 1);
  disable(3);
  ok(rd(0x88) === 0 && rd(0x98) === 1 && rd(0x9C) === 0 && enc.run[1] === 1 && enc.enabled(2) && !enc.enabled(3) && intc.line[irq] === 0,
    `channel 3 disabled with a turn pending: its bit cleared, IRQ 318 low, channel 2 still runs: ${JSON.stringify(enc.info())}`);
  disable(2);
  ok(enc.run[1] === 0 && !enc.enabled(2) && throwsAs(() => enc.turn(2, 1), Error) && rd(0xB8) === 3, `channel 2 disabled: the run word 0, a turn refused (counter ${rd(0xB8)})`);
  wr(0x88, 1); wr(0x8C, rd(0x8C) | 1); wr(0x98, 1); wr(0x90, 1);
  enc.turn(2, 1);
  ok(enc.enabled(2) && rd(0xB8) === 4 && intc.line[irq] === 1, 'enabled again it counts on');
  wr(0x88, 1);
  // refusals
  ok(throwsAs(() => wr(0x80, 1), BUS) && throwsAs(() => wr(0x90, 2), BUS) && throwsAs(() => wr(0x98, 2), BUS) && throwsAs(() => wr(0x88, 4), BUS) && throwsAs(() => wr(0x8C, 8), BUS),
    'a value the driver does not write (+0x80 1, +0x90 2, +0x98 2, a pending or enable bit past the bank\'s two) is a bus error');
  ok(throwsAs(() => wr(0xB8, 0), BUS) && throwsAs(() => rd(0x90), BUS) && throwsAs(() => rd(0x40), BUS) && throwsAs(() => rd(0xC0), BUS),
    'a counter write, a read of a word the driver only writes, and an offset it does not use are bus errors');
  ok(throwsAs(() => rd(0xB8, 2), BUS) && throwsAs(() => rd(0xBA), BUS) && throwsAs(() => enc.read(0xB8, 4, true), BUS) && throwsAs(() => enc.write(0x8C, 1, 4, true), BUS),
    'a halfword, an unaligned word and a debugger read or write are bus errors');
  ok(throwsAs(() => enc.turn(4, 1), RangeError) && throwsAs(() => enc.turn(2, 0), RangeError), 'a channel past 3 and a turn of 0 detents are refused');
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = encoderUnits();
  console.log(`dial encoder block: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
