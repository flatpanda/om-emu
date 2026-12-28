#!/usr/bin/env node
// A boot from the reset vector (E143 only; docs/hle-gaps/4.6.md 4.6.40), opt-in: a tool of its own, which no session
// uses. The firmware runs from its first instruction with all four cores and nothing of the lab's start: no lab stub,
// no synthetic call, no hook. Where the hardware ends the devices are the lab's models, those this start needs beside
// them (src/dev/bootreg.mjs, persio.mjs, ca53lz4.mjs) and the far ends the sessions have, on their wires.
//   node emu/bin/boot.mjs [MS] [--factor N] [--cable in|out] [--no-lens] [--no-cam6] [--prints] [--sites] [--record]
// MS: the lab time to run to (30). It prints the marks of the start tasks, the error log's records, what stopped it and
// the devices' counts. --prints the console's lines, --sites the register files' pages, --record takes every word
// instead of KNOWN's and prints the list (src/dev/bootknown.mjs). Exit code 0: it reached MS, and neither the OSD
// engine, the VSC nor a register file refused anything on the way; 1 otherwise; 2: a wrong argument.
//
// What is assumed at the start:
//   H-BOOTROM   the stage before the main block, which is not in the image: a stack, the main block's head in DRAM (the
//               head copies the rest), the NAND's bad-block table (all good), the NOR area's head and tail, the clock
//               block's words (A-BOOTCLK)
//   H-BOOTSTRAP the start's inputs: the start factor (--factor; 1, the power lever), the cable (--cable; in, the
//               sub-CPU model's reset level), no HDMI cable (GIO pin 77 low), the board strap 0, the keys at rest,
//               UI_IN's dial and the battery's A/D values as a session's (the converter's channels 7 and 6)
import { mainUrl } from '../host/ismain.mjs';
import { createMachine, SCPU_DOORBELL } from '../src/machine.mjs';
import { ON_LAB_MODEL, MODEL, MODEL_INFO, IMAGE_BASE, fact } from '../src/fw/model.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { nandDriver } from '../src/fw/facts-ui.mjs';
import { identityTable, chipContent } from '../src/lab/nandctl.mjs';
import { lz4Block } from '../src/lab/resources.mjs';
import { CMD_COMPOSE, DBG_ERR_TOTAL, DBG_LAST_RESULT, DEBUG, DEVICE, ERRORS, PERIODS_US, VscDebug } from '../src/lab/display.mjs';
import { ScpuDev, ScpuMemory } from '../src/lab/scpudev.mjs';
import { BodyExpanderChip } from '../src/lab/ioexpchip.mjs';
import { EyeChip } from '../src/lab/eye.mjs';
import { IsMcu, isMcuCode } from '../src/lab/ismcu.mjs';
import { LensMcu } from '../src/lab/lensmcu.mjs';
import { idle_images, uiinKeyPins, uiin_layout } from '../src/lab/play.mjs';
import { R, A0, D0, SP, PC, MDR } from '../src/core/cpu.mjs';
import { U8, pageState } from '../src/core/mem.mjs';
import { D, GATE_ANY } from '../src/dev/intc-abi.mjs';
import { KNOWN } from '../src/dev/bootknown.mjs';
import { hex8 as h8 } from '../src/util/hex.mjs';

const HEAD_END = 0x60030000, CORES = { second: 1, more: [2, 3] };
const run = (a) => (a - 0x50000000 + IMAGE_BASE) >>> 0, dis = (a) => (a - IMAGE_BASE + 0x50000000) >>> 0;
const MARK = 0x500039F7, NAME = 0x5002CDB7, ERRLOG = 0x50047313;
const KICKED = 0x8958, IDLE = [0x500159F3, 0x50015A0B];
const PRINTS = [0x50002F6D, 0x50002F46, 0x50002EE6, 0x50002DD8];
// The start factor (0x5004dda6..0x5004de41, D): from 0x98e00000 bit 1 and the word 0x98e00090. Factor 1 is the power
// lever
const FACTORS = new Map([[0, [0, 0]], ...[0, 1, 2, 3, 4, 5, 6, 7].map((b) => [b + 1, [2, 1 << b]]), [9, [2, 0x100]], [11, [2, 0]]]);
// A-BOOTCLK: the PLL word 0x988004b4, which the stage before the main block leaves (nothing in the image writes it; ?).
// The driver takes unit 6's clock, PER_SIO's, from it (0x50062f0d(6) through 0x50061676, D): this value makes that 96
// MHz (I: the least clock that gives the rates asked for, 400 kHz, 6 and 8 MHz, their dividers of 16, 4 and 4 with
// nothing left over)
const SIO_HZ = 96000000, CLOCKS = [[0x988004B4, 0x00100001]];
// Memory a boot's DMA alone reaches, by bus address (D): the A53's low memory, its program at 0x1000 (0x5003ca96,
// X) and the packed records from 0x40000 in two places of 0x3fe0000 bytes (0x5003cab3); and the tables CPU 3 loads,
// their base word 0xff124000 (0x50156352), which no CPU reads (A-IMGTBL)
const MEMORY = [[0, 0x08000000, 'the A53\'s memory'], [0xFF124000, 0xFFFF4000, 'the imaging tables']];
// S-BOOTCAM: the camera driver's request 6, the sensor's power-on, is answered at once: its case of the request switch
// (0x502a4abe, which runs 0x5015552a) goes to request 148's (0x502a4b18), whose deferred call 0x502a4b74 calls a
// request's completion with 0 where its byte +3 is 0 (0x502a4b7e..0x502a4b96, D), as request 6's is (X). The front end,
// the sensor and the mechanism are not in a boot
const CAM6 = [0x502A4ABE, 0x502A4B18];
const A15 = 1;
const HALT = [0x80, 0x08, 0x03, 0x40, 0x80, 0xcb, 0xcb, 0xcb, 0xcb, 0xcb];
// PER_SIO's controllers from the driver's tables: the register words 0x6011b614 (136 bytes a row), the FIFO depths
// 0x6011bbec, the IRQs 0x6011bc18 (receive), 0x6011bc9c (transmit) and 0x6011bd20 (IIC), rows {level, IRQ, handler}
const SIO = { words: 0x6011B614, depth: 0x6011BBEC, rx: 0x6011BC18, tx: 0x6011BC9C, iic: 0x6011BD20, rows: 11, uart: 8 };
const SIO_UNIT = { scpu: 2, bus: 5, codec: 9, is: 10 };
export function sioUnits(rom) {
  const v = new DataView(rom.buffer, rom.byteOffset), at = (a) => a - IMAGE_BASE, u32 = (a) => v.getUint32(at(a), true);
  return Array.from({ length: SIO.rows }, (_, k) => ({ base: u32(SIO.words + 136 * k), depth: v.getUint16(at(SIO.depth + 4 * k), true),
    rx: u32(SIO.rx + 12 * k + 4), tx: u32(SIO.tx + 12 * k + 4), iic: u32(SIO.iic + 12 * k + 4) }));
}
// S-BOOTI2C: a chip the lab has no model of: it acknowledges, keeps what is written and reads 0 elsewhere
class PlainChip {
  constructor(address) { this.address = address; this.regs = new Map(); this.at = 0; this.writes = 0; this.reads = 0; }
  write(addr, data) { if (data.length) this.at = data[0]; for (let i = 1; i < data.length; i++) { this.regs.set(this.at + i - 1, data[i]); this.writes++; } }
  read(addr, n) { this.reads++; return Array.from({ length: n }, (_, i) => this.regs.get(this.at + i) ?? 0); }
}
export class Boot {
  constructor({ rom, tail = null, head = null, nand, sp = 0x500007fc, known = KNOWN, cable = true, values = [], factor = 1, cam6 = true, lens = true, lz4Mutant = null, cpuFaults = 'lenient' }) {
    if (!FACTORS.has(factor)) throw new RangeError(`boot: start factor ${factor}: one of ${[...FACTORS.keys()].join(', ')}`);
    const [keys0, cause] = FACTORS.get(factor);
    values = [...CLOCKS, ...BOARD.stub_presets, [0x98E00090, cause], ...values];
    this.rom = rom; this.marks = []; this.errors = []; this.prints = []; this.stop = null;
    const m = this.m = createMachine({ rom, insnLimit: 0, cores: CORES, boot: { known, values, sio: { units: sioUnits(rom).filter((_, k) => k !== SIO.uart), clockHz: SIO_HZ }, memory: MEMORY, unpack: lz4Block, lz4Mutant }, snor: { head, tail }, isPins: true, touchInt: true, eyeInt: 1, hdmi: true, audio: true, cpuFaults });
    const { intc, nand: chip } = m.devices;
    // H-BOOTROM: the head alone is in DRAM
    const zero = new Uint8Array(0x100000), end = IMAGE_BASE + rom.length;
    for (let a = HEAD_END; a < end; a += zero.length) m.dbgWrite(a, zero.subarray(0, Math.min(zero.length, end - a)));
    const drv = nandDriver(rom);
    m.dbgWrite(drv.table, identityTable(drv));
    chip.connect(chipContent(nand));
    intc.dset(D.GATE_MODE, GATE_ANY);
    const halts = [];
    for (let o = rom.indexOf(0x80); o >= 0; o = rom.indexOf(0x80, o + 1)) if (HALT.every((b, i) => rom[o + i] === b)) halts.push(run(0x50000000 + o + 5));
    this.halts = new Set(halts);
    for (const a of IDLE) this.halts.add(run(a));
    halts.push(...IDLE.map(run));
    this.redirect = new Map(cam6 ? [CAM6.map(run)] : []);
    this.powerOns = 0;
    m.setBreakpoints([...halts, ...this.redirect.keys()]);
    this.plain = [];
    this.attach(rom, { lens, cable });
    m.devices.stub.onRelease = (n, entry) => { this.marks.push([this.ms(), 0, `(CPU ${n} released at ${h8(entry)})`]); m.cores.start(entry, 0, { halts }, n); m.cores.interleave = true; };
    const kicked = intc.onKick;
    intc.onKick = (b) => { this.kick(b); kicked?.(b); };
    m.dbgWrite(0x98E00000, Uint8Array.of(keys0, 0, 0, 0));
    m.setReg(PC, run(0x50000000)); m.setReg(SP, sp);
    this.woken = new Set();
    this.watch([]);
  }
  // the kick is bit 4 of the kicked core's group 22 word: polled at the boot ring 0x500125db
  attach(rom, { lens, cable }) {
    const { m } = this, d = m.devices, sio = d.persio, unit = (k) => (k > SIO.uart ? k - 1 : k), img = idle_images();
    this.scpu = new ScpuDev(new ScpuMemory(() => Math.floor(d.clock.t / 1e9)), { words: fact('scpu.words', [[2, 0]]), quiet: fact('scpu.quiet', []), image: MODEL_INFO.scpu_lle?.sha256 ?? null, boot: true });
    if (!cable) this.scpu.port('PC13', 1);
    const { linkpins } = d;
    this.scpu.connect({ ready: (v) => linkpins.setReady(v), message: (v) => d.scpu.setMessage(v) }, { request: linkpins.level.request, reset: linkpins.level.reset, wake: linkpins.level.wake });
    linkpins.setReady(this.scpu.out.ready); d.scpu.setMessage(this.scpu.out.message);
    linkpins.connect({ output: (name, v) => this.scpu.pin(name, v) });
    sio.connect(unit(SIO_UNIT.scpu), this.scpu);
    this.is = new IsMcu(d.ispins, { statusRx: isMcuCode(rom, BOARD.is_link.pins).status_rx });
    sio.connect(unit(SIO_UNIT.is), this.is);
    sio.hold(unit(SIO_UNIT.is), () => !!this.is.select);
    this.far = [this.scpu, this.is];
    const port = (v) => d.scpu.doorbell(SCPU_DOORBELL, (1 << 24 | v | 1 << BOARD.scpu.events.message) >>> 0, 4, false);
    this.ports = img[0][0]; port(this.ports);
    const keys = uiinKeyPins(rom, MODEL_INFO.uiin_init.keys, uiin_layout(rom).groups), level = (bit) => img[keys.group][bit >> 3] >> (bit & 7) & 1;
    for (const { bit, pin } of keys.keys) if (pin >>> 24 === 0 && d.gio_keys.has(pin)) d.gio_keys.setLevel(pin, level(bit));
    this.expander = new BodyExpanderChip((low) => port(low ? this.ports & ~0x10 : this.ports), () => [], keys.keys.filter(({ pin }) => pin >>> 24 === 2).map(({ bit, pin }) => [pin & 0xffff, level(bit)]));
    sio.attach(unit(SIO_UNIT.bus), this.expander);
    sio.attach(unit(SIO_UNIT.bus), new EyeChip());
    for (const k of [SIO_UNIT.bus, SIO_UNIT.codec]) sio.units[unit(k)].any = (addr) => { const c = new PlainChip(addr); this.plain.push([k, c]); return c; };
    // A-LINETIME: a channel's line lasts its device's frame period word over the vertical total the firmware wrote
    d.vsc.lineOf = (c, lines) => {
      const dev = Object.values(DEVICE).find((x) => x.channel === c), us = dev ? this.u32(dev.period) : 0;
      return lines && PERIODS_US.includes(us) ? Math.floor(us * 1000 / lines) : 0;
    };
    this.lens = lens ? new LensMcu() : null;                    // S-LENSMCU on the mount, or an empty mount
    d.lens.connect({ frame: (f) => this.lens.frame(f) });
    d.lens.mount(lens);
    d.adc.values = (k) => [0, 0, 0, 0, null, null, 0xfff, 0x3cb][k] ?? null;
  }
  // the tool's own probes and more (addresses as in the disassembly): fn(pc) at each of those
  watch(more, fn = null) {
    const own = [MARK, NAME, ERRLOG, ...PRINTS];
    this.m.setProbes([...own, ...more].map(run), (pc) => { const a = dis(pc); if (own.includes(a)) this.probe(a); else fn(a); });
  }
  kick(b) {
    const cores = this.m.cores, st = cores.cur === b ? pageState(0) : cores.ctx[b].pages.get(0), r = st.list.find((x) => x.base <= KICKED && KICKED < x.end);
    U8[r.off + KICKED - r.base] |= 0x10;
  }
  u32(a) { const b = this.m.dbgRead(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; }
  ms() { return this.m.devices.clock.t / 1e6; }
  text(a, n) { const b = this.m.dbgRead(a, n), z = b.indexOf(0); return String.fromCharCode(...(z < 0 ? b : b.subarray(0, z))); }
  probe(pc) {
    const c = this.m.cores.cur;
    if (pc === MARK) this.marks.push([this.ms(), c, this.text(R[A0] >>> 0, 8)]);
    else if (pc === NAME) this.marks.push([this.ms(), c, `start ${this.text(R[A0] >>> 0, 24)}`]);
    else if (PRINTS.includes(pc)) this.prints.push([this.ms(), c, this.text(R[A0] >>> 0, 120).trim()]);
    else this.errors.push([this.ms(), c, R[D0] >>> 0, dis(R[MDR]), R[D0 + 1] >>> 0]);
  }
  // what the devices refused so far, by device: {} when nothing
  refused() {
    const { engine, stub } = this.m.devices, out = {}, vsc = this.u32(DEBUG + DBG_ERR_TOTAL);
    if (Object.keys(engine.failures).length) out.engine = { ...engine.failures };
    if (vsc) out.vsc = vsc;
    for (const x of stub.report()) if (x.refused) (out.words ??= {})[x.page] = x.refused;
    return out;
  }
  // to lab time ms, or what stops it before: a fault, a core's fault, nothing left that could happen, until(), or a
  // model's named refusal ('host'), wherever it is raised: in CPU 0's run, in another core's turn or in an event while
  // CPU 0 sleeps. A refusal is the boot's end: what raised it was left half done, so a later run() gives it again
  run(ms, until = null) {
    const m = this.m, { clock } = m.devices, { cores } = m, end = ms * 1e6;
    if (this.stop?.kind === 'host') return this.stop;
    this.stop = null;
    while (clock.t < end && this.stop === null) {
      let r;
      try {
        const pc = m.getReg(PC);
        if (this.redirect.has(pc)) { m.setReg(PC, this.redirect.get(pc)); this.powerOns++; }
        if (this.halts.has(pc)) {
          if (this.woken.delete(pc)) m.step();
          else if (!m.admitted()) { this.idle(end); continue; } else this.woken.add(pc);
        }
        r = m.cont({ budget: 200000 });
      } catch (e) { this.stop = { kind: 'host', text: e.message, pc: h8(dis(m.getReg(PC))) }; break; }
      if (r === 'paused') m.halt();
      else if (m.lastStop().kind !== 'break') this.stop = { kind: m.lastStop().kind, code: m.lastStop().code, core: 0, pc: h8(dis(m.getReg(PC))) };
      if (cores.problems.length) this.stop = { kind: 'core', text: cores.problems[0].message };
      if (until?.(this)) this.stop = { kind: 'until' };
    }
    return this.stop ??= { kind: 'time' };
  }
  // the frame the 'tft' or 'evf' channel shows now, as the lab's compositor draws it: {status, header, planes, errors,
  // raw}
  compose(device) {
    const { m } = this, { vsc } = m.devices, c = DEVICE[device].channel;
    this.debug ??= new VscDebug({ m, u32: (a) => this.u32(a), read: (a, n) => m.dbgRead(a, n), write: (a, b) => m.dbgWrite(a, b) }, this.rom);
    this.debug.set_assume(c, this.debug.assumed(c) | A15);         // the live view's CTRL3 (docs/om1-vsc-spec.md A15), as in play
    vsc.doorbell(0, CMD_COMPOSE | c << 8, 4, false);
    const header = this.debug.header();
    return { status: ERRORS[this.u32(DEBUG + DBG_LAST_RESULT)], header, planes: this.debug.planes(), errors: this.debug.errors()[1], raw: header.width ? this.debug.output_raw(header.width, header.height) : null };
  }
  // the return addresses on core c's stack from sp up
  chain(c = 0, max = 12) {
    const { cores } = this.m, r = c === 0 ? R : cores.regs(c), out = [], end = IMAGE_BASE + this.rom.length;
    for (let k = 0, sp = r[SP] >>> 0; k < 400 && out.length < max; k++) {
      let w; try { const b = this.m.dbgRead(sp + 4 * k, 4); w = (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; } catch { break; }
      if (w < IMAGE_BASE + 8 || w >= end) continue;
      const o = w - IMAGE_BASE, b = this.rom.subarray(o - 7, o);
      if (b[0] === 0xDD || b[2] === 0xCD || (b[5] === 0xF0 && b[6] >= 0xF0 && b[6] <= 0xF3) || (b[3] === 0xFA && b[4] === 0xFF) || (b[1] === 0xFC && b[2] === 0xFF)) out.push(h8(dis(w)));
    }
    return out;
  }
  // CPU 0 sleeps: the other cores' turns, and when they sleep too the clock's next event
  idle(end) {
    const { cores } = this.m, { clock } = this.m.devices;
    let n = 0;
    for (const f of this.far) if (f.step()) return;   // A-SCPUDEV-1: the far ends act at the MN's idle points
    if (cores.interleave) for (const k of cores.others) if (cores.runnable(k)) { const i0 = cores.statsOf[k].insns; cores.turn(2000, k); n += cores.statsOf[k].insns - i0; }
    if (n > 0) return;
    const at = clock.next();
    if (at === Infinity) { this.stop = { kind: 'dead' }; return; }
    clock.advance(Math.min(at, end), true);
  }
}

// KNOWN's text from a run that took every word: each page's runs of offsets of one width, a few words apart at most
// joined
export function knownText(sites) {
  const lines = [];
  for (const [page, s] of [...sites].sort((x, y) => x[0] - y[0])) {
    const runs = [];
    for (const [o, w] of [...s.words].sort((x, y) => x[0] - y[0])) {
      const r = runs.at(-1);
      if (r && r[2] === w && o - r[1] === 4) r[1] = o; else runs.push([o, o, w]);
    }
    const hx = (v) => `0x${v.toString(16)}`, items = runs.map(([a, b, w]) => (w === 4 ? (a === b ? `[${hx(a)}]` : `[${hx(a)}, ${hx(b)}]`) : `[${hx(a)}, ${hx(b)}, ${w}]`));
    let line = `  [${hx(page * 4096)}, [`;
    items.forEach((x, i) => { const t = x + (i < items.length - 1 ? ', ' : ']],'); if (line.length + t.trimEnd().length > 120) { lines.push(line.trimEnd()); line = '    '; } line += t; });
    lines.push(line);
  }
  return lines.join('\n');
}
export async function bootInputs() {
  const { ORIGINAL, readBytes, loadNandBin, loadRomTail } = await import('../checks/lib/env.mjs');
  return { rom: readBytes(ORIGINAL), tail: loadRomTail(), nand: await loadNandBin({ any: true }) };
}

if (import.meta.url === mainUrl()) {
  const opts = {}, args = process.argv.slice(2), on = new Set();
  let ms = 30;
  const use = (why) => { console.error(`boot.mjs: ${why} (the options are in the file's header)`); process.exit(2); };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^\d+$/.test(a)) ms = Number(a);
    else if (a === '--factor') { opts.factor = Number(args[++i]); if (!FACTORS.has(opts.factor)) use(`--factor: one of ${[...FACTORS.keys()].join(', ')}`); }
    else if (a === '--cable') { const v = args[++i]; if (v !== 'in' && v !== 'out') use('--cable in or out'); opts.cable = v === 'in'; }
    else if (a === '--no-lens') opts.lens = false;
    else if (a === '--no-cam6') opts.cam6 = false;
    else if (['--prints', '--sites', '--record'].includes(a)) on.add(a);
    else use(`unknown argument ${a}`);
  }
  if (!ON_LAB_MODEL) use(`E143 only, not ${MODEL}`);
  if (on.has('--record')) opts.known = null;
  const b = new Boot({ ...await bootInputs(), ...opts }), t0 = Date.now(), s = b.run(ms), d = b.m.devices, refused = b.refused();
  const clean = s.kind === 'time' && Object.keys(refused).length === 0;
  if (on.has('--record')) { console.log(knownText(d.stub.sites)); console.error(JSON.stringify(s), 'refused', JSON.stringify(refused)); process.exit(clean ? 0 : 1); }
  for (const [t, c, x] of b.marks) console.log(t.toFixed(3), c, x);
  if (on.has('--prints')) for (const [t, c, x] of b.prints) console.log('print', t.toFixed(3), c, x);
  const errs = new Map();
  for (const [t, c, e, f, l] of b.errors) { const k = `${c} ${h8(e)} level ${l} from ${h8(f)}`, x = errs.get(k); if (x) x[1]++; else errs.set(k, [t, 1]); }
  for (const [k, [t, n]] of errs) console.log('errlog', t.toFixed(3), k, n > 1 ? `(${n})` : '');
  console.log(JSON.stringify(s), 'at', b.ms().toFixed(3), 'ms, host', Date.now() - t0, 'ms, insns', d.time.retired, 'power-ons', b.powerOns);
  console.log('refused', JSON.stringify(refused));
  console.log(b.m.stderrTail(2500));
  console.log('chips', b.plain.map(([k, c]) => `${k}:${c.address.toString(16)} w${c.writes} r${c.reads}`).join(', '), 'expander', JSON.stringify(b.expander.status()), 'is', JSON.stringify(b.is.status()));
  for (const [c, x] of d.vsc.ch.entries()) if (x.curLineNs) console.log('vsc', c, 'line', x.curLineNs, 'ns', x.curLen, 'lines', x.frames, 'frames');
  console.log('a53', JSON.stringify(d.ca53lz4.jobs));
  console.log('cpu 0', h8(dis(R[PC])), 'mdr', h8(dis(R[MDR])), b.chain(0).join(' < '));
  for (const n of [1, 2, 3]) { const c = b.m.cores.state(n); console.log('cpu', n, h8(dis(c.pc)), c.halted, c.parked, c.insns, b.chain(n).join(' < ')); }
  if (on.has('--sites')) for (const r of d.stub.report()) console.log(JSON.stringify(r));
  process.exitCode = clean ? 0 : 1;
}
