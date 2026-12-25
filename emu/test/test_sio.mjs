// PER_SIO's served IIC transfers (src/lab/sio.mjs) and the TG-5's internal charger (src/lab/charger.mjs), without
// firmware:
//   sioUnits  iicSegments on the charger request's two transfers (the write [0x36, register, value]; the write-read
//             [0x36, register, 0x37] with a restart before byte 2 and a receive) and its refusals (a restart outside
//             the transfer or out of order, a read segment that is not last or carries data, a read without a kept
//             receive, a receive without a read segment); S-CHARGER's write and read-back, and its refusals (another
//             address or register, a read of a register not written, a read of two bytes, a read with no register
//             named)
//   busUnits  two devices on one controller (E143's channels 9 and 10, src/lab/sio.mjs SioBus): each transfer goes to
//             the device with its address, a third address is refused; the refusals of attach: the same address, no
//             address, a raw device, a channel taken; control: a device alone on its controller gets every address
//   node emu/test/test_sio.mjs
import { iicSegments, SioBus, SioError } from '../src/lab/sio.mjs';
import { IntCharger, ChargerError, CHARGER_ADDRESS } from '../src/lab/charger.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e instanceof cls) return true; throw e; } };
const shape = (segs) => JSON.stringify(segs.map((s) => [s.addr, s.read, [...s.data]]));

export function sioUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const write = Uint8Array.of(0x36, 1, 0xa2), readBack = Uint8Array.of(0x36, 1, 0x37);
  ok(shape(iicSegments(write, [], false)) === JSON.stringify([[0x1b, false, [1, 0xa2]]]), 'the request\'s write is one write segment to 0x1b: register 1, value 0xa2');
  ok(shape(iicSegments(readBack, [2], true)) === JSON.stringify([[0x1b, false, [1]], [0x1b, true, []]]), 'the read-back: a write naming register 1, a restart, a read from 0x1b');
  ok(throwsAs(() => iicSegments(readBack, [3], true), SioError) && throwsAs(() => iicSegments(readBack, [0], true), SioError), 'a restart at the transfer\'s end or start is refused');
  ok(throwsAs(() => iicSegments(Uint8Array.of(0x36, 1, 0x36, 2, 0x37), [4, 2], true), SioError), 'restarts out of order are refused');
  ok(throwsAs(() => iicSegments(Uint8Array.of(0x37, 0x36, 1), [1], true), SioError), 'a read segment before the last is refused');
  ok(throwsAs(() => iicSegments(Uint8Array.of(0x36, 1, 0x37, 5), [2], true), SioError), 'a read segment carrying data is refused');
  ok(throwsAs(() => iicSegments(readBack, [2], false), SioError), 'a read segment without a kept receive is refused');
  ok(throwsAs(() => iicSegments(write, [], true), SioError), 'a kept receive and no read segment is refused');
  const c = new IntCharger();
  c.write(CHARGER_ADDRESS, Uint8Array.of(1, 0xa2));
  c.write(CHARGER_ADDRESS, Uint8Array.of(1));
  ok(JSON.stringify(c.read(CHARGER_ADDRESS, 1)) === '[162]', 'register 1 reads back the 0xa2 written');
  c.write(CHARGER_ADDRESS, Uint8Array.of(0, 8));
  c.write(CHARGER_ADDRESS, Uint8Array.of(0));
  ok(JSON.stringify(c.read(CHARGER_ADDRESS, 1)) === '[8]', 'register 0 reads back the 8 written');
  ok(throwsAs(() => c.read(CHARGER_ADDRESS, 1), ChargerError), 'a read with no register named is refused');
  c.write(CHARGER_ADDRESS, Uint8Array.of(2));
  ok(throwsAs(() => c.read(CHARGER_ADDRESS, 1), ChargerError), 'a read of register 2, never written, is refused (its value is ?)');
  ok(throwsAs(() => c.write(0x1c, Uint8Array.of(1, 2)), ChargerError) && throwsAs(() => c.read(0x1c, 1), ChargerError), 'another address is refused');
  ok(throwsAs(() => c.write(CHARGER_ADDRESS, Uint8Array.of(3, 1)), ChargerError) && throwsAs(() => c.write(CHARGER_ADDRESS, Uint8Array.of(1, 2, 3)), ChargerError), 'register 3 and a write of two values are refused');
  c.write(CHARGER_ADDRESS, Uint8Array.of(1));
  ok(throwsAs(() => c.read(CHARGER_ADDRESS, 2), ChargerError), 'a read of two bytes is refused');
  ok(JSON.stringify(c.status().regs) === JSON.stringify({ 0: 8, 1: 0xa2 }), 'the status keeps the registers written');
  return { checks, bad };
}

export function busUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const MAP = 0x1000, TX = 0x2000, RX = 0x3000, INDEX = { 9: 5, 10: 5, 11: 5, 15: 10 }, tx = new Map();
  const device = (label, address, more = {}) => ({ label, address, got: [], write(a, d) { this.got.push([a, ...d]); }, read(a, n) { this.got.push([a, 'read']); return new Uint8Array(n).fill(address ?? 0); }, status: () => null, ...more });
  // a lab of what the bus asks for: the channel map, the bytes of a transfer and no restart list
  const open = (channel, dev) => {
    const hooks = [], bus = new SioBus({ sim: { u32: (a) => (a === bus.f.channels ? MAP : a === bus.f.restart + 20 && tx.has('list') ? 0x4000 : a === 0x4000 ? 1 : a === 0x4004 ? 0x4008 : a === 0x4008 ? tx.get('list') : 0),
      read: (a, n) => (a >= MAP && a < MAP + 40 ? Uint8Array.of(INDEX[(a - MAP) / 2]) : tx.get(TX).subarray(0, n)) }, hook: (a, f) => hooks.push(f), lt: { idle_steps: [] } }, [{ channel, device: dev }]);
    bus.bring_up(true);
    const h = { finish: () => {} };
    return { bus, write: (...b) => { tx.set(TX, Uint8Array.from(b)); tx.delete('list'); hooks[1](h, { d0: 5, d1: b.length, a0: TX, a1: 0, mdr: 0 }); return bus.transfers.at(-1).channel; },
      read: (n, ...b) => { tx.set(TX, Uint8Array.from(b)); tx.set('list', b.length - 1); hooks[0](h, { d0: 5, d1: b.length, a0: RX, a1: n, mdr: 0 }); hooks[1](h, { d0: 5, d1: b.length, a0: TX, a1: 0, mdr: 0 }); return [...bus.ends.at(-1).rx.bytes]; } };
  };
  const chip = device('chip', 0x45), part = device('part', 0x6a), t = open(10, chip);
  t.bus.attach(9, part);
  const at = [t.write(0x8a, 1, 2), t.write(0xd4, 3, 4)], back = t.read(2, 0x8a, 7, 0x8b);
  ok(at.join() === '10,9' && JSON.stringify([chip.got, part.got]) === JSON.stringify([[[0x45, 1, 2], [0x45, 7], [0x45, 'read']], [[0x6a, 3, 4]]]) && back.join() === '69,69', `each device gets its address's transfers: channels ${at}, ${JSON.stringify([chip.got, part.got])}, read ${back}`);
  ok(throwsAs(() => t.write(0x36, 1), SioError), 'an address of neither device is refused');
  for (const [what, ch, d] of [['the same address', 11, device('twin', 0x6a)], ['no address', 11, device('other', undefined)], ['a raw device', 11, device('raw', 1, { rawLink: true })], ['a channel taken', 9, device('second', 2)]]) ok(throwsAs(() => t.bus.attach(ch, d), SioError), `attach: ${what} is refused`);
  const alone = device('alone', undefined), c = open(10, alone);
  c.bus.attach(15, device('raw', undefined, { rawLink: true }));
  ok(c.write(0x36, 1) === 10 && alone.got.length === 1, 'the control, a device alone on its controller gets every address');
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = sioUnits(), b = busUnits();
  console.log(`PER_SIO IIC and charger units: ${u.checks - u.bad.length}/${u.checks}; two devices on a controller: ${b.checks - b.bad.length}/${b.checks}`);
  [...u.bad, ...b.bad].forEach((x) => console.log('  ', x));
  process.exit(u.bad.length + b.bad.length ? 1 : 0);
}
