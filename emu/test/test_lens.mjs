// The lens on the mount natively (src/dev/lensssc.mjs, src/dev/dpc.mjs, src/lab/lensmcu.mjs, src/lab/lens.mjs;
// docs/hle-gaps/4.4.md 4.4.2):
//   lensUnits    without firmware: the controller (a lens-less mount's detect pin reads high, a mounted one low; a
//                start with no lens, or of a mode the driver does not use, is a bus error; a frame's header, its data
//                for the data-carrying modes only, the reply into the receive FIFO or by DMA into memory, the count,
//                the status bits 7, 8, 11 and IRQ 14 following status & enable, write 1 to clear; the DMA abort's bit
//                9; an unknown word, a halfword, a write to the count and a debugger write refused; the FCS and
//                mechanism units' words), the deferred-call triggers (a word written 1 holds its IRQ high until written
//                0; another value is refused), the E118 family's controller (its offsets, status bits and refusals,
//                on a board of its own), and S-LENSMCU (the start's replies at the lengths their parsers read,
//                with the check byte of the classes 0x8x and 0xcx; the characteristics block's fields; the state's
//                zoom step and aperture; the zoom ring's nearest step; an unknown frame or state parameter refused,
//                named)
//   lensSession  (firmware: E143, or E118 / E144 / E146 / E147 / E148 / E139 / E134 / E125 / E137 / E140 / E142 with
//                OM_EMU_MODEL) a play session with the native lens (env.lens 'native'): its stand-ins listed and S-LENS not, the lens's start
//                (the frames in the driver's order, then the state poll), IRQ 14 attached at level 3 by the lens open,
//                the driver's record filled from the replies (ID, name, zoom steps, wide and tele, the zoom entries,
//                the status word, the zoom step S-SCENE's default focal length gives, the aperture), the driver's
//                35 mm focal lengths derived natively from it (24, 80, 50 mm; E146's and E147's starts end on the
//                shooting screen too since 2026-11-14, src/lab/play.mjs H-CHAINREST: until then their lens stayed at
//                its first step, 12 mm), the zoom ring at 40 mm (the state's last step, 80 mm), the body's focus
//                scale at both ends of the range (11 and 91; the control, LAF_DIS_M[1] moved out: 1 at infinity), no
//                error log; a touch
//                on the shooting screen forwarded to the GUI by the application
//                itself (from the body's port of E143's forward), the GUI's two answers taken natively and no lab post
//                (S-TOUCHMAP not in use; under control camapp 3, E143's default, the touch is a touch
//                release that takes a picture, and the test waits for its end), then OK
//                opening the Super Control Panel and S1 returning (E146 and E147 too, whose touch panel runs since
//                2026-11-14); the lens lock pin switch
//                pressed (fw_121c): the lens detached (the data-valid and attach flags 0, the aperture shown as none),
//                released: the lens's start again and the flags back
//   node emu/test/test_lens.mjs [--session]      (OM_EMU_MODEL=E146 node emu/test/test_lens.mjs --session: another body)
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { LensSsc } from '../src/dev/lensssc.mjs';
import { LensMcu, LensError } from '../src/lab/lensmcu.mjs';
import { LENSES, apertures } from '../src/lab/lenses.mjs';
import { SioBus } from '../src/lab/sio.mjs';
import { PowerIc } from '../src/lab/rails.mjs';
import { PortExpander } from '../src/lab/portexp.mjs';
// the default lens, the 12-40mm F2.8 PRO (src/lab/lenses.mjs), and its apertures in APEX x 256 (the same at every step)
const LENS_1240 = LENSES['olympus-12-40-2.8'], AP_1240 = apertures(LENS_1240, 0);

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const SSC = BOARD.lens.ssc;

// (E143's layout; the E118 family's: layoutTests)
function deviceTests(ok) {
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { lens, intc, bus } = m.devices, irq = BOARD.lens.irq;
  const rd = (o, w = 4) => lens.read(o, w, false), wr = (o, v, w = 4) => lens.write(o, v, w, false);
  ok(lens.pinRead(0, 4, false) === 0x10, 'a mount with no lens: the detect pin reads high');
  lens.mount(true);
  ok(lens.pinRead(0, 4, false) === 0, 'a lens on the mount: the detect pin reads low');
  ok(throwsAs(() => lens.pinWrite(0, 1, 4, false), BUS), 'a store to the detect pin\'s level word is a bus error');
  wr(0x34, 1057); wr(0x48, 0x0000f6c0);
  ok(throwsAs(() => wr(0x38, 1), BUS), 'a start with no lens connected is a bus error');
  const seen = [];
  lens.connect({ frame: (f) => { seen.push(f); return f.code === 0xf6 ? Uint8Array.of(1, 2, 3, 4, 5) : f.code === 0xee ? new Uint8Array(200) : null; } });
  wr(0x34, 99);
  ok(throwsAs(() => wr(0x38, 1), BUS), 'a frame of a mode the driver does not use is a bus error');
  // a FIFO frame of a data-less mode: the stale data count is not sent
  wr(0x34, 1057); wr(0x44, 5); wr(0x5c, 0x04030201); wr(0x60, 5); wr(0x0c, 959); wr(0x18, 0); wr(0x38, 1);
  ok(seen.length === 1 && seen[0].cls === 0xc0 && seen[0].code === 0xf6 && seen[0].tx.length === 0 && !seen[0].dma, `the frame's header and no data for mode 1057: ${JSON.stringify(seen[0])}`);
  ok(rd(0x40) === 5 && [0, 1, 2, 3, 4].every((i) => rd(0xe4 + i, 1) === i + 1), 'the reply in the receive FIFO, its count at +0x40');
  ok(rd(0x08) === 0x880 && intc.line[irq] === 1, `status bits 7 and 11, IRQ ${irq} high: ${rd(0x08).toString(16)}`);
  wr(0x0c, 0);
  ok(rd(0x08) === 0x880 && intc.line[irq] === 0, `the enable 0: the status kept, IRQ ${irq} low`);
  wr(0x0c, 959);
  ok(intc.line[irq] === 1, `the enable back with the status set: IRQ ${irq} high`);
  wr(0x08, 0x880);
  ok(rd(0x08) === 0 && intc.line[irq] === 0, 'a write of 1s clears the status and the IRQ drops');
  // a data frame (mode 9761) and its data
  wr(0x34, 9761); wr(0x48, 0x0000f060); wr(0x38, 1);
  ok(seen[1].cls === 0x60 && JSON.stringify([...seen[1].tx]) === '[1,2,3,4,5]' && rd(0x08) === 0x80, `mode 9761 sends its 5 data bytes, no reply: status 0x${rd(0x08).toString(16)}`);
  wr(0x08, 0xffff);
  // a DMA frame
  const at = 0xa31d18c0;
  wr(0x34, 1057); wr(0x48, 0x0000f6c0); wr(0x18, 1); wr(0x20, BOARD.lens.dma === 'address' ? at : ((at >>> 6) << 2) >>> 0); wr(0x38, 1);
  const got = new Uint8Array(5); bus.read(at, got);
  ok(JSON.stringify([...got]) === '[1,2,3,4,5]' && rd(0x08) === 0x980 && seen[2].dma, `the reply DMA-ed to ${at.toString(16)}, status bits 7, 8, 11: 0x${rd(0x08).toString(16)}`);
  wr(0x08, 0xffff);
  wr(0x1c, 1);
  ok(rd(0x08) === 0x200 && intc.line[irq] === 1, 'the DMA abort raises bit 9');
  wr(0x08, 0x200);
  wr(0x18, 0); wr(0x48, 0x0000eec0);
  ok(throwsAs(() => wr(0x38, 1), BUS), 'a reply longer than the receive FIFO without DMA is a bus error');
  ok(throwsAs(() => rd(0x50), BUS) && throwsAs(() => rd(0x08, 2), BUS) && throwsAs(() => wr(0x40, 1), BUS) && throwsAs(() => lens.write(0x0c, 1, 4, true), BUS),
    'an unknown word, a halfword, a write to the count and a debugger write are bus errors');
}
function unitTests(ok) {
  const { lens, dpc, intc, mec } = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }).devices;
  const units = Object.fromEntries(BOARD.lens.units.map((u, k) => [u.name, [u, k]]));
  const [fcs, kf] = units.fcs;
  lens.unitAccess(kf, 'write', fcs.base + 0x68, 0, 4, false);
  ok(lens.unitAccess(kf, 'read', fcs.base + 0x68, 0, 4, true) === 0 && throwsAs(() => lens.unitAccess(kf, 'read', fcs.base + 0x68, 0, 4, false), BUS) && throwsAs(() => lens.unitAccess(kf, 'write', fcs.base + 4, 0, 4, false), BUS),
    'the FCS unit\'s word keeps its write (a debugger read); a CPU read of it and a write to another word are bus errors');
  // the mechanism unit and the strobe's control unit (src/dev/mec.mjs; docs/hle-gaps/4.1.md 4.1.33)
  if (BOARD.mec.regs) {                  // another board's unit (E144, E148, E118): its own registers, no strobe unit
    const at = Number(Object.keys(BOARD.mec.regs)[2]);
    mec.write(mec.mec, at, 0x05040e0d, 4, false);
    ok(BOARD.lens.units.length === 1 && !mec.stb && mec.read(mec.mec, at, 4, true) === 0x05040e0d && throwsAs(() => mec.write(mec.mec, 0x20, 0, 4, false), BUS),
      'the mechanism unit of the board: its own registers keep their writes, E143\'s are refused');
  } else {
    ok(BOARD.lens.units.length === 1 && mec && mec.mec.base === 0x9B900000 && mec.stb.base === 0x9B800000, 'the mechanism unit is board mec\'s, not a lens unit');
    mec.write(mec.mec, 0x20, 0x05040e0d, 4, false);
    mec.write(mec.mec, 0x2c, 4, 4, false);
    mec.write(mec.stb, 0x24, 1, 4, false);
    ok(mec.read(mec.mec, 0x20, 4, true) === 0x05040e0d && mec.read(mec.mec, 0x2c, 4, true) === 4 && mec.read(mec.stb, 0x24, 4, true) === 1, 'the units\' registers keep their writes (a debugger read)');
    ok(throwsAs(() => mec.read(mec.mec, 0x2c, 4, false), BUS) && throwsAs(() => mec.write(mec.mec, 0x30, 0, 4, false), BUS) && throwsAs(() => mec.write(mec.mec, 0x2c, 0, 2, false), BUS)
      && throwsAs(() => mec.write(mec.stb, 0x28, 0, 4, false), BUS) && throwsAs(() => mec.write(mec.stb, 0x24, 0, 4, true), BUS),
      'a CPU read of a register, another register, a halfword and a debugger write are bus errors');
  }
  // the deferred-call triggers
  const [i53, i54] = BOARD.dpc.irqs;
  dpc.write(4, 1, 4, false);
  ok(intc.line[i54] === 1 && intc.line[i53] === 0, 'a trigger word written 1 raises its IRQ');
  dpc.write(4, 0, 4, false);
  ok(intc.line[i54] === 0, 'written 0 it drops');
  ok(throwsAs(() => dpc.write(0, 2, 4, false), BUS) && throwsAs(() => dpc.write(0, 1, 4, true), BUS), 'another value and a debugger write are bus errors');
}

// the E118 family's register layout and status bits (docs/hle-gaps/4.4.md 4.4.26), on a board of its own
function layoutTests(ok) {
  const lines = [], at = 0xa31d18c0, { bus } = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }).devices;
  const l = new LensSsc({ stderr: () => {} }, { drive() {}, setLine: (irq, on) => lines.push([irq, on]) }, bus,
    { ssc: 0x9BFE0000, irq: 3, dma: 'address', layout: 'E118', detect: { pin: 77, word: 0x9BFF0000, init: true }, units: [] });
  const rd = (o, w = 4) => l.at('read', o, 0, w, false), wr = (o, v, w = 4) => l.at('write', o, v, w, false);
  l.connect({ frame: () => Uint8Array.of(9, 8, 7) });
  l.mount(true);
  l.pinWrite(0, 0x10, 4, false);
  ok(l.pinRead(0, 4, false) === 0, 'where the pins\' init runs, its store to the detect pin changes no level');
  wr(0x30, 1057); wr(0x44, 0x000080c1); wr(0x0c, (1 << 20) | (1 << 24)); wr(0x14, 0); wr(0x34, 1);
  ok(rd(0x3c) === 3 && [0, 1, 2].every((i) => rd(0xd8 + i, 1) === 9 - i), `E118: the reply in its receive FIFO at +0xd8, its count at +0x3c: ${rd(0x3c)}`);
  ok(rd(0x08) === 1 << 20 && JSON.stringify(lines.at(-1)) === '[3,true]', `E118: a frame's end is status bit 20, IRQ 3 high: 0x${rd(0x08).toString(16)}`);
  wr(0x08, 1 << 20);
  wr(0x14, 1); wr(0x1c, at); wr(0x34, 1);
  const got = new Uint8Array(3); bus.read(at, got);
  ok(JSON.stringify([...got]) === '[9,8,7]' && rd(0x08) === ((1 << 20) | (1 << 24)), `E118: a reply by DMA, bits 20 and 24: 0x${rd(0x08).toString(16)}`);
  wr(0x08, 0xffffffff); wr(0x18, 1);
  ok(rd(0x08) === 1 << 28, 'E118: the DMA abort raises bit 28');
  ok(throwsAs(() => rd(0xd4), BUS) && throwsAs(() => rd(0x1b0), BUS), 'E118: a word its layout has no register at is a bus error');
}

function mcuTests(ok) {
  const J5 = (b) => b?.length === 5 && b.every((x) => x === 0);
  const mcu = new LensMcu(LENS_1240);
  const f = (cls, code, p1 = 0, p2 = 0, tx = new Uint8Array(0), mode = 1057, dma = true) => mcu.frame({ cls, code, p1, p2, tx, mode, count: 0, dma });
  ok(f(0, 0, 0, 0, undefined, 7) === null, 'the wake-up: no reply');
  const v = f(0xc0, 0xf6);
  ok(JSON.stringify([...v]) === JSON.stringify([0x0a, 0x13, 0xf4, 0x01, 0]), `id 1: the version, the clock and the check byte: ${[...v]}`);
  const idn = f(0xc1, 0xf9);
  ok(idn.length === 21 && JSON.stringify([...idn.subarray(0, 6)]) === JSON.stringify(LENS_1240.id), `id 3: the ID first, 20 bytes and the check byte: ${idn.length}`);
  const n = LENS_1240.zoom.length, ch = f(0xc3, 0xf0, 0, 1);
  const u16 = (b, o) => b[o] | b[o + 1] << 8;
  const name = String.fromCharCode(...ch.subarray(10, 42)).replace(/\0+$/, '');
  ok(name === LENS_1240.record && ch[42] === n && u16(ch, 48) === 12 && u16(ch, 50) === 40, `id 64: the name, the steps, wide and tele: ${JSON.stringify([name, ch[42], u16(ch, 48), u16(ch, 50)])}`);
  ok(JSON.stringify(Array.from({ length: n }, (_, i) => u16(ch, 66 + 2 * i))) === JSON.stringify(LENS_1240.zoom) && u16(ch, 66 + 2 * n) === AP_1240[0], 'id 64: the zoom entries\' focal lengths, then their apertures');
  // the size the driver's check wants (0x502b0a2c): 66 + 16n + 72 + 4n + 4 + 720 + 44 (k = 0) + 72, plus the +1840 column's n bytes as u16, the check byte
  ok(ch.length === 66 + 16 * n + 72 + 5 * n + 4 + 720 + 44 + 72 + 1, `id 64: the block's length ${ch.length}`);
  ok(f(0xc1, 0xfe).length === 16 * n + 1 && ch[44] === 16 && f(0x81, 0xe4).length === 2 * n + 1 && f(0xc2, 0xf3).length === 34 * n + 1, 'ids 71 (16 focus steps, A-LENSMCU-3), 76, 7: per zoom step');
  ok(J5(f(0x81, 0x10)) && throwsAs(() => f(0x81, 0x10, 1), LensError), 'id 83 (a Panasonic or Leica lens): two bytes, a u16 of flags, 0, and the check byte; another parameter is refused');
  ok(f(0x60, 0xf0, 0, 0, new Uint8Array(5), 9761, false) === null, 'type 3 command 101: no reply');
  // (docs/hle-gaps/4.1.md 4.1.8: the type-1 request 0x502b7e8a, data count 0)
  ok(f(0xa0, 0xb0, 0xfe, 0, undefined, 33, false) === null && f(0xa0, 0xb1, 0, 0, undefined, 33, false) === null
    && throwsAs(() => f(0xa0, 0xb0, 0x01, 0, undefined, 33, false), LensError), 'type 1, the AF mode set: no reply; another sub-code is refused');
  ok(mcu.setFocal(25) && mcu.focal() === 25 && !mcu.setFocal(26), 'the zoom ring takes the nearest step, and a change only once');
  const st = f(0xc1, 0x80, 0, 6);
  ok(st.length === 31 && (st[0] | st[1] << 8 | st[2] << 16) === 0x8000 && st[4] === 4 && u16(st, 8) === AP_1240[0], `id 69: the status, the zoom step 4, the aperture: ${[...st.subarray(0, 12)]}`);
  // with the camera front end's frames (docs/hle-gaps/4.2.md 4.2.27)
  const s4 = f(0xc1, 0x80, 4, 6), bit7 = () => (f(0xc1, 0x80, 0, 6)[0] & 0x80) !== 0, was = bit7();
  ok(s4.length === 37 && u16(s4, 28) === u16(s4, 30) && u16(s4, 28) === u16(s4, 34) && u16(s4, 28) === u16(st, 28), `id 69 for 4 positions: 3 more u16, all where the group stands (${s4.length} bytes)`);
  ok(f(0xb1, 0x88, 3, 2, undefined, 33, false) === null && f(0xb1, 0x89, 0, 0x80, undefined, 33, false) === null, 'ids 73 and 74, the sync and its end: no reply');
  const sync = f(0x60, 0x80, 0x26, 0xfe, new Uint8Array(7), 9761, false), on = bit7(), end = f(0x60, 0x80, 0xff, 0xfe, new Uint8Array(10), 9761, false);
  ok(sync === null && end === null && !was && on && !bit7() && throwsAs(() => f(0x60, 0x80, 0x25, 0xfe, new Uint8Array(7), 9761, false), LensError),
    'command 96: operation 6 sets the status\'s bit 0x80, 0xff clears it; another operation is refused');
  ok(throwsAs(() => f(0xc1, 0x80, 1, 6), LensError) && throwsAs(() => f(0xc1, 0x77), LensError), 'another state parameter and an unknown frame are refused');
  // the E118 family's drives: the live view's command, and the focus to a distance (5 mm a unit)
  // the E118 family's focus table (A-LENSMCU-6): infinity second, the nearest focus seventh, travel past both
  const m118 = new LensMcu(LENS_1240, { margin: 1 / 8 }), near = m118.near(), r118 = Array.from({ length: 8 }, (_, i) => m118.rangeEntry(i));
  ok(r118[1] === 0 && r118[6] === near && r118[0] === -r118[7] + near && r118[0] < 0 && r118.every((v, i) => !i || v > r118[i - 1]), `the focus table with travel past its ends: ${r118}`);
  const c118 = m118.frame({ cls: 0xc3, code: 0xf0, p1: 0, p2: 1, tx: new Uint8Array(0), mode: 0, count: 0, dma: true }), n118 = LENS_1240.zoom.length, c0 = 4 + 6 + 32 + 6 + 4 + 12 + 2;
  ok(u16(c118, c0 + 12 * n118) === r118[7] - r118[0] && u16(c118, c0 + 14 * n118) === 60, `the travel ${u16(c118, c0 + 12 * n118)} and the nearest focus ${u16(c118, c0 + 14 * n118)} mm at 12 mm`);
  const live = (p1, pos, to = m118) => to.frame({ cls: 0x60, code: 0x80, p1, p2: 0, tx: Uint8Array.of(0xf9, 2, 0, 0, 0, 0, pos & 0xff, pos >> 8), mode: 9761, count: 0, dma: false });
  ok(live(0x23, 300) === null && m118.position === 300 && live(0xfe, 100) === null && m118.position === 300, `the live view's command: action 3 goes to its pulse, 0xfe leaves the focus: ${m118.position}`);
  ok(throwsAs(() => live(0x23, 300, mcu), LensError), 'a drive with an aperture is refused where the lens is not the E118 family\'s');
  ok(throwsAs(() => live(5, 1), LensError), 'another focus action is refused');
  f(0xb1, 0xa3, 200, 0);
  ok(Math.abs(mcu.focus_m() - 1) < 0.01, `the focus to a distance: 200 units are 1 m: ${mcu.focus_m()}`);
  let msg = '';
  try { f(0xc1, 0x77, 2, 3); } catch (e) { msg = e.message; }
  ok(/c1 77 \[02 03\]/.test(msg), `the refusal names the frame: ${msg}`);
}

// two PER_SIO channels on one controller index (E144's and E148's 11 and 12): a device each, told apart by address
// (not run as E118, whose PER_SIO the lab has no facts of)
function busTests(ok) {
  const MAP = 0x1000, map = new Uint8Array(64);
  for (const [ch, i] of [[6, 2], [11, 6], [12, 6]]) map[2 * ch] = i;
  const bus = new SioBus({ sim: { u32: () => MAP, read: (a, n) => map.slice(a - MAP, a - MAP + n) } }, [{ channel: 12, device: new PortExpander() }]);
  bus.indices = { 12: 6 };
  bus.attach(11, new PowerIc());
  const to = (index, addr) => { try { return bus.addressed({ mdr: 0 }, index, addr); } catch { return null; } };
  ok(to(6, 0x30) === 11 && to(6, 0x20) === 12 && to(6, 0x31) === null, `one controller index, two channels: ${[0x30, 0x20, 0x31].map((x) => to(6, x))}`);
  const refused = (ch, device) => { try { bus.attach(ch, device); return false; } catch { return true; } };
  map[2 * 13] = 6;
  ok(refused(11, new PowerIc()) && refused(13, new PowerIc()) && refused(13, {}) && !bus.devices.has(13), 'a second device on a channel, of an address in use, or without an address on a shared index is refused');
}

export function lensUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { if (!BOARD.lens.layout) deviceTests(ok); unitTests(ok); } catch (e) { bad.push(`device threw: ${e.stack}`); }
  try { layoutTests(ok); } catch (e) { bad.push(`the E118 family's controller threw: ${e.stack}`); }
  try { if (!BOARD.lens.layout) busTests(ok); } catch (e) { bad.push(`the shared serial controller threw: ${e.stack}`); }
  try { mcuTests(ok); } catch (e) { bad.push(`S-LENSMCU threw: ${e.stack}`); }
  return { checks, bad };
}

// the driver's record (its pointer 0xa32caa8c, at the port's place; fields from the record dump 0x50118662,
// 0x50118ab7, 0x50118d20) and the 35 mm focal lengths it derives (0x50129a3e / 0x50129980 / 0x501299a2: wide, tele,
// now), by body: E146's at E143's words, E147's the words its derives store (D: E146 0x50129d8b, 0x50129d95,
// 0x50129ccc; E147 0x50133bb0, 0x50133bba, 0x50133af1), which the port does not place (no lab literal)
const RECORD_PTR = 0xA32CAA8C;
const FOCAL = { E143: [0xA32D4BB0, 0xA32D4BB4, 0xA32D4BB8], E146: [0xA32D4BB0, 0xA32D4BB4, 0xA32D4BB8], E147: [0xA32D3D48, 0xA32D3D4C, 0xA32D3D50],
  E144: [0xA268C5F8, 0xA268C5FC, 0xA268C600], E148: [0xA26D98D0, 0xA26D98D4, 0xA26D98D8],        // (X: the words that hold 24, 80 and 50, then 80 at the ring's end)
  E139: [0xA26CE098, 0xA26CE09C, 0xA26CE0A0], E134: [0xA28B5080, 0xA28B5084, 0xA28B507C], E125: [0xA275F4E8, 0xA275F4EC, 0xA275F4E4],
  E142: [0xA2726B74, 0xA2726B78, 0xA2726B7C], E140: [0xA2726BC8, 0xA2726BCC, 0xA2726BD0], E137: [0xA264DDA0, 0xA264DDA4, 0xA264DD9C],
  E118: [0xA1C13720, 0xA1C13724, 0xA1C13728],
};
// the focus position as 1..100, the driver's function that the GUI's focus scale reads (one code on the seven bodies; the
// other four with a native lens have not this code)
const FOCUS_SCALE = { E143: 0x5012930F, E134: 0x501EF9B7, E139: 0x500EEB74, E144: 0x500EDE95, E146: 0x50129640, E147: 0x50133465, E148: 0x500EDEB8 };
// the record's fields from the lens's ID on, before E143's places by body (the E144 family, X: the ID, the name, the steps
// and the zoom entries each 8 bytes earlier, its fact lens_record.zoom_table 1156 to E143's 1164)
// (E118 524 bytes earlier, X)
const RECORD_SHIFT = { E118: 524, E144: 8, E148: 8, E139: 8, E134: 8, E125: 8, E142: 8, E140: 8, E137: 8 };
// the event with which the application forwards a touch to the GUI, by body (X)
const TOUCH_EVENT = { E118: 28, E144: 33, E139: 32, E142: 32, E140: 32, E134: 31, E125: 30, E137: 30 };
// the two info logs of TAKE's native route (below) by body: the palette set's return after its logger call (E143
// 0x501dc7a7) and TAKE_FOCUS's DBGINFO's (0x506ea79c); each body's site has E143's instructions around it with the
// logger's displacement moved (D), and the port does not place them (no lab literal)
const NATIVE_INFO = { E143: [0x501DC7A7, 0x506EA79C], E146: [0x501E2920, 0x506CEDE7], E147: [0x501EA2C5, 0x506F05C3] };
const START = ['00 00', 'b0 f2', 'c0 f6', 'c0 f4', 'a0 f5', 'c1 f9', 'c1 02', 'c3 f0', 'c2 f3', 'c1 fe', '81 e4', 'c1 01', 'c1 2f', '60 f0', 'c1 80'];
// E118's driver asks the same with c1 02 after the characteristics (X)
const START_E118 = ['00 00', 'b0 f2', 'c0 f6', 'c0 f4', 'a0 f5', 'c1 f9', 'c3 f0', 'c2 f3', 'c1 fe', '81 e4', 'c1 01', 'c1 02', 'c1 2f', '60 f0', 'c1 80'];

export async function lensSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { HANDLER_TABLE } = await import('../src/lab/irq.mjs');
  const { EXPECTED_ERRLOG } = await import('../src/lab/display.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs'), MODEL_FACTS = (await import('../src/fw/ports.mjs')).FACTS[MODEL];
  const focal = FOCAL[MODEL], back = RECORD_SHIFT[MODEL] ?? 0, start = MODEL === 'E118' ? START_E118 : START;
  if (!focal) return { checks: 1, bad: [`${MODEL}: no native lens here (the bodies with one: ${Object.keys(FOCAL)})`] };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, lens: 'native' };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, L = s.lens, used = pl.stand_ins_in_use();
  ok(L !== null && ['H-DPCINIT', 'H-LENSINIT', 'S-LENSNAND', 'H-LENSON', 'S-LENSMCU'].every((x) => used.includes(x)) && !used.includes('S-LENS'), `the stand-ins name the native lens, not S-LENS: ${used.filter((x) => /LENS|DPC/.test(x))}`);
  // (E144, E148: the power IC beside PER_SIO's other devices, on the controller index the IO expander's channel has too)
  // (the bodies with rail_control, docs/model-survey.md finding 220: one IC on the channel the fact names, or the sub-CPU's)
  const rails = MODEL_FACTS?.rail_control;
  if (rails?.channel === null) ok(used.includes('H-RAILSTART') && !used.includes('S-PWRIC') && lab.scpu_dev.railIc === 'start' && lab.scpu_dev.log.some((l) => /^power IC: register/.test(l)), `the sub-CPU's power IC started and written: ${lab.scpu_dev.railIc}, ${lab.scpu_dev.log}`);
  else if (rails) ok(used.includes('S-PWRIC') && s.sio.channels(s.sio.indices[rails.channel]).includes(rails.channel), `the power IC on channel ${rails.channel}: ${JSON.stringify(s.sio.indices)}`);
  if (['E144', 'E148'].includes(MODEL)) ok(['S-PWRIC', 'S-PORTEXP', 'S-SMBCHARGER'].every((x) => used.includes(x)) && s.sio.channels(s.sio.indices[11]).length === 2, `the power IC and the IO expander on one controller: ${JSON.stringify(s.sio.indices)}`);
  const names = L.mcu.frames.map(([n]) => n.slice(0, 5));
  if (MODEL === 'E118') ok(['H-RAILSTART', 'S-PWRSIO'].every((x) => used.includes(x)) && s.power_chip.size > 0, `the lens's power by PER_PCNT, its power chip's writes kept: ${s.power_chip.size}`);
  ok(JSON.stringify(names.slice(0, start.length)) === JSON.stringify(start), `the lens's start, in the driver's order: ${JSON.stringify(names.slice(0, 16))}`);
  const intc = lab.nk.intc, irq = BOARD.lens.irq;
  ok(intc.level(irq) === 1 << 3 && lab.sim.u32(HANDLER_TABLE + 4 * irq) !== 0, `the lens open attached IRQ ${irq} at level 3: ${intc.level(irq)}`);
  // 1.5 s in the idle player's 50 ms slices (src/lab/player.mjs SLICE_NS): where the start's step ends before the
  // shooting screen (E146 and E147 under control camapp 3 with CPUs 2 and 3 native, X) S-EXPOSE turns the ring at the
  // first slice's end that finds the screen (camapp.mjs pump), and the state poll after it reports the step; one slice
  // of 1.5 s held that to its end, after the poll (docs/hle-gaps/4.1.md 4.1.40)
  for (const end = lab.lab_time() + 1500e6; lab.lab_time() < end;) s.idle_slice(Math.min(end, lab.lab_time() + 50e6));
  const rec = lab.sim.u32(A(RECORD_PTR)), rd = (o, n) => [...lab.sim.read(rec + o, n)], u16 = (o) => lab.sim.u32(rec + o) & 0xffff;
  const name = String.fromCharCode(...rd(1106 - back, 32)).replace(/\0.*$/, '');
  ok(JSON.stringify(rd(1100 - back, 6)) === JSON.stringify(LENS_1240.id) && name === LENS_1240.record && rd(1138 - back, 1)[0] === LENS_1240.zoom.length && u16(1144 - back) === 12 && u16(1146 - back) === 40,
    `the record's identity: ID ${rd(1100 - back, 6)}, name ${JSON.stringify(name)}, ${rd(1138 - back, 1)} steps, ${u16(1144 - back)}..${u16(1146 - back)} mm`);
  ok(LENS_1240.zoom.every((fl, i) => u16(1164 - back + 16 * i) === fl && u16(1166 - back + 16 * i) === AP_1240[0] && u16(1168 - back + 16 * i) === AP_1240[1]), 'the zoom entries: focal length and apertures per step');
  // the zoom step S-SCENE's default focal length gives (25 mm, step 4), which S-EXPOSE turns the ring to on the shooting
  // screen, where every start of these bodies ends (E146's and E147's since H-CHAINREST, src/lab/play.mjs: until
  // 2026-11-14 theirs ended before it, the GUI at 0x102 and the lens at its first step, X)
  ok(lab.state() === 0x0108, `the start ended on the shooting screen: 0x${lab.state().toString(16)}`);
  const step = 4;
  ok(lab.sim.u32(rec + 4) === 0x8000 && rd(8, 1)[0] === step && u16(16) === AP_1240[0], `the state: status 0x${lab.sim.u32(rec + 4).toString(16)}, zoom step ${rd(8, 1)} (want ${step}), aperture ${u16(16)}`);
  const fl = focal.map((a) => lab.sim.u32(a));
  ok(JSON.stringify(fl) === JSON.stringify([24, 80, 2 * LENS_1240.zoom[step]]), `the 35 mm focal lengths the driver derives: ${fl}`);
  // the bring-up's three 0x100000ff logs (0x5089d53e, 0x5089d853) are the session's without the native lens too (X:
  // master 93016b8's play session logs the same three); H-RESINIT's sound 0 load on the erased sound area logs
  // 0x1f000003 (src/lab/resnand.mjs); H-UIININIT's A/D channel open logs 0x28001511 (0x5014ce00, the A/D driver's init
  // not run), which play.mjs checks is the init's one log and keeps in its record (docs/hle-gaps/4.7.md 4.7.17)
  const { SOUND_ERASED_LOG } = await import('../src/lab/resnand.mjs');
  const uiinLog = new Set((s.uiin_init?.errlog ?? []).map(([c]) => parseInt(c, 16)));
  const bringUp = (c) => c === 0x100000ff || (s.resnand && !s.resnand.image && c === SOUND_ERASED_LOG) || uiinLog.has(c);
  // TAKE's native route (E143's default since 2026-12-04, docs/hle-gaps/4.1.md 4.1.32) adds two of the firmware's
  // info logs (level 3), X: the GUI sets output 2's palette at the power-on screen and again on reaching the shooting
  // screen after TAKE's power-on through start, and the second set notes each of the three layers already set
  // (0x3700140c from 0x501dc7a7, line 4171: the record 0xa32dd90a's bytes 1, 1, 1; the stand-in route sets it once);
  // at the lens's start again TAKE_FOCUS (now native) finds its context's +20 at 0, which the detach's call left
  // there from 5888, and logs DBGINFO 0x0f803003 (0x509aef29, through 0x506ea770)
  const [paletteSet, dbgInfo] = (NATIVE_INFO[MODEL] ?? [0, 0]).map((a) => `disasm 0x${a.toString(16)}`);
  const nativeInfo = s.opts.take === 'native' ? [[0x3700140C, paletteSet], [0x0F803003, dbgInfo]] : [];
  // the E144 family's logs with either lens (X: the same ones a session with S-LENS): UI_IN's forward of the start's key
  // codes (0x28001412) and a display wait (0x37005207), E148's PER_SIO open (0x19001004), E144's movie bit rate, which
  // its table has none for (docs/hle-gaps/4.8.md 4.8.5: 0x3a040001, 0x39000105), and E139's, E134's, E125's and E137's
  const rate = [0x3A040001, 0x39000105];
  const either = { E144: [0x28001412, 0x37005207, ...rate], E148: [0x28001412, 0x19001004, 0x37005207], E139: [0x28001412, 0x37005207, ...rate],
    E134: [0x28001412, ...rate], E125: [0x28001412, ...rate], E137: [0x28001412, 0x19001004, ...rate],
    E140: [0x28001412, 0x19001004, 0x37005207], E142: [0x28001412, 0x19001004, 0x37005207], E118: [0x0F814001] }[MODEL] ?? [];
  const info = (c, w) => either.includes(c) || nativeInfo.some(([k, at]) => k === c && String(w).includes(at));
  const unexpected = (from) => lab.kernel.errors.slice(from).filter(([c, , , w]) => !EXPECTED_ERRLOG.has(c) && !(from === 0 && bringUp(c)) && !info(c, w)).map(([c, , , w]) => `0x${c.toString(16)} at ${w}`);
  ok(unexpected(0).length === 0, `no error log: ${unexpected(0)}`);
  let e0 = lab.kernel.errors.length;
  // the zoom ring: the lens reports the step in its state, the driver derives the focal length from it (E118 by the
  // scene's focal length, which its AE loop's next plan would turn the ring back to)
  const ring = (mm) => { if (MODEL === 'E118') { s.scene_input({ focal_mm: mm }); s.camapp.expose(); } else s.camapp.lens_zoom(mm); };
  ring(40);
  s.idle_slice(lab.lab_time() + 500e6);
  ok(rd(8, 1)[0] === LENS_1240.zoom.length - 1 && lab.sim.u32(focal[2]) === 80, `the zoom ring at 40 mm: step ${rd(8, 1)}, ${lab.sim.u32(focal[2])} mm (35 mm)`);
  ring(25);
  s.idle_slice(lab.lab_time() + 500e6);
  // the body's focus scale of 1..100 (E143 0x5012930f; A-LENSMCU-4): its first 10 are the way from LAF_DIS_M[0] to [1],
  // and its last 10 that from [6] to [7], neither of which this lens has, so it reads 11 at infinity and 91 at the near
  // end. The control: [1] put a seventh of the range out, as evenly spaced places have it, and infinity reads 1
  const stood = L.mcu.position, scale = () => lab.call(FOCUS_SCALE[MODEL], {}, null, null, 200000).d0 & 0xFF;
  const stand = (at) => { L.mcu.position = at; s.idle_slice(lab.lab_time() + 500e6); return [u16(40), scale()]; };
  if (FOCUS_SCALE[MODEL] !== undefined) {
    const ends = [];
    ends.push(...stand(0));
    const second = lab.sim.read(rec + 24, 2), even = Math.round(L.mcu.near() / 7);
    lab.sim.write(rec + 24, Uint8Array.of(even & 0xFF, even >> 8));
    ends.push(scale());
    lab.sim.write(rec + 24, second);
    ends.push(...stand(L.mcu.near()));
    ok(ends.join() === [0, 11, 1, L.mcu.near(), 91].join(), `the focus scale: at infinity ${ends[1]} (position ${ends[0]}), with the second place moved out ${ends[2]}, at the near end ${ends[4]} (position ${ends[3]})`);
    stand(stood);
  }
  const polls = L.mcu.counts.get('c1 80');
  ok(polls >= 10, `the state poll runs on (about every 100 ms): ${polls} polls`);
  // a touch on the shooting screen: the application forwards it to the GUI itself and takes the GUI's answers (event
  // 35, or TOUCH_EVENT's, from PostEventToCA, natively), the lab posts none (no S-TOUCHMAP); OK then opens the Super Control
  // Panel, as with S-LENS. The forward's call site is the body's port of E143's 0x5124f6ae (PostEventToCA)
  ok(unexpected(e0).length === 0, `no error log at the zoom ring: ${unexpected(e0)}`);
  ok(s.touch_on, 'the touch panel runs in the session');
  touchChecks(ok, pl, s, lab, used, MODEL, `0x${A(0x5124f6ae).toString(16)}`, TOUCH_EVENT[MODEL] ?? 35);
  // (from here: the touch release's shot under control camapp 3 logs what an S1 and S2 shot there logs, 0xd090002 and
  // the 0x1e0... codes, X, which are not the lens's)
  e0 = lab.kernel.errors.length;
  // the lock pin switch: pressed, the lens detaches; released, it starts again (its bit the body's: E147's group 1 byte
  // 0 bit 6, E143's byte 1 bit 4)
  pl.apply({ type: 'key', id: 'fw_121c', action: 'down', t_wall: pl.wall(), seq: 1 });
  s.idle_slice(lab.lab_time() + 500e6);
  ok(L.flags().valid === 0 && L.flags().attach === 0, `LLPSW pressed: the lens detached: ${JSON.stringify(L.flags())}`);
  const n0 = L.mcu.frames.length;
  pl.apply({ type: 'key', id: 'fw_121c', action: 'down', t_wall: pl.wall(), seq: 2 });
  s.idle_slice(lab.lab_time() + 800e6);
  const again = L.mcu.frames.slice(n0).map(([n]) => n.slice(0, 5));
  ok(L.flags().valid === 1 && L.flags().attach === 1 && JSON.stringify(again.slice(0, start.length)) === JSON.stringify(start), `LLPSW released: the lens's start again: ${JSON.stringify(L.flags())} ${JSON.stringify(again.slice(0, 16))}`);
  ok(unexpected(e0).length === 0, `no error log across the detach and the start again: ${unexpected(e0)}`);
  pl.close_session();
  return { checks, bad };
}
function touchChecks(ok, pl, s, lab, used, MODEL, caller, event) {
  ok(s.app_touch && !used.includes('S-TOUCHMAP'), `the application forwards the touches: ${used.filter((x) => /TOUCH/.test(x))}`);
  let seq = 10;
  const input = (inp) => { const q = seq++; pl.apply({ ...inp, t_wall: pl.wall(), seq: q }); return pl.box.pop(q); };
  const gui = () => lab.state();
  ok(gui() === 0x0108, `the shooting screen before the touch: 0x${gui().toString(16)}`);
  const c0 = lab.cafwd.length, n0 = s.camapp.images.length, r0 = s.camapp.takepic_replies ?? 0;
  const down = input({ type: 'touch', action: 'down', x: 300, y: 200 }), up = input({ type: 'touch', action: 'up', x: 300, y: 200 });
  for (const end = lab.lab_time() + 300e6; lab.lab_time() < end;) s.idle_slice(Math.min(end, lab.lab_time() + 50e6));
  const answers = lab.cafwd.slice(c0);
  ok(answers.length === 2 && answers.every((c) => c.event === event && c.caller === caller) && !down.record.touch_posted.length && !up.record.touch_posted.length,
    `the GUI answers the application's two forwards, the lab posts none: ${JSON.stringify(answers)} ${JSON.stringify([down.record.touch_posted, up.record.touch_posted])}`);
  // on S-TAKEPIC's native route (control camapp 3, E143's default) the touch on the live view is a touch release
  // (TOUCH_START_SHOOTING, docs/hle-gaps/4.3.md 4.3.26): the sequence's own take-picture request, whose capture
  // S-TAKEPIC starts with no S2 (4.3.40), and one picture; OK is taken once the release is over (X: 1.8 s after the
  // touch it is not, after an S1 and S2 shot alike; 3.3 s after it is). OK during the rec view ends it and is not
  // taken for the panel, so the test waits for the rec view's end (S-RECVIEW's, the sequence's END_RECVIEW) and 300 ms
  // more, in the idle player's 50 ms slices (src/lab/player.mjs SLICE_NS: S-RECVIEW takes the sequence's callbacks up
  // at a slice's end, camapp.tick; one slice of 3 s held the rec view's start and end to slice ends). X: on TAKE's
  // native route (E143's default) the rec view, panel 477, runs from about 0.13 s to 0.28 s after the touch; under
  // control camapp 3 with TAKE stand-in (E146 and E147 with CPUs 2 and 3 stand-in, E143 under --take stand-in) from
  // about 0.1 s to 3.1 s, which a fixed 3.3 s missed on the bodies (docs/hle-gaps/4.1.md 4.1.36)
  if (s.camapp.relseq_retired()) {
    ok(s.camapp.images.length === n0 + 1 && s.camapp.takepic_replies === r0 + 1,
      `the touch release takes a picture: ${s.camapp.images.length - n0} picture(s), ${s.camapp.takepic_replies - r0} take-picture reply(ies) (want 1 and 1)`);
    const idle = (ms) => { for (const end = lab.lab_time() + ms * 1e6; lab.lab_time() < end;) s.idle_slice(Math.min(end, lab.lab_time() + 50e6)); };
    for (let i = 0; i < 100 && s.camapp.recview_native; i++) idle(50);
    ok(!s.camapp.recview_native, 'the touch release\'s rec view ends within 5 s');
    idle(300);
  }
  else if (MODEL === 'E125') {                             // (its touch release's picture comes later than the 300 ms, X)
    for (let i = 0; i < 60 && s.camapp.images.length === n0; i++) s.idle_slice(lab.lab_time() + 50e6);
    ok(s.camapp.images.length === n0 + 1, `the touch release takes a picture: ${s.camapp.images.length - n0}`);
    for (let i = 0; i < 10; i++) s.idle_slice(lab.lab_time() + 50e6);
  }
  input({ type: 'key', id: 'ok', action: 'down' });
  input({ type: 'key', id: 'ok', action: 'up' });
  // (E140's is 0x402, with S-LENS too, X)
  ok(gui() === (MODEL === 'E140' ? 0x0402 : 0x0403), `after the touch OK opens the Super Control Panel: 0x${gui().toString(16)}`);
  input({ type: 'key', id: 's1', action: 'down' });
  input({ type: 'key', id: 's1', action: 'up' });
  s.idle_slice(lab.lab_time() + 300e6);
  ok(gui() === 0x0108, `and S1 returns to the shooting screen: 0x${gui().toString(16)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = lensUnits();
  console.log(`lens units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  if (process.argv.includes('--session')) {
    const r = await lensSession();
    console.log(`the native lens in play: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
