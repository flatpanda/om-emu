// The image engine's slots at 0x9d000000 + (s << 24) as a lab device that runs jobs on the fenykl port: two on E137, one
// on E118, E120 and E122 (opts.slots; docs/model-survey.md finding 204).
//
// What the firmware's start (0x60319559) and setters write is kept: the parameter window E+0x0000..0x1fff is the
// engine's local memory (bytes, with which were written), every other word a plain register (a read gives the last
// write, 0 before). The write E+0x800004 = 1 starts the slot: the program is read from DRAM at the address the setter
// wrote to E+0x200010 (64-byte lines up to the first data line, at most PROGRAM_MAX bytes), and run by the port's
// Boot.run on the written window bytes (the request) and DRAM read from the lab's memory page by page; the bytes the
// job wrote (known) go back to the lab's memory, and E+0x200000 bit 5 is set. The run's record (flow end, lapses,
// estimate, bytes written back, why it refused) is kept in `jobs`. Strict by default: a word the rules do not cover
// ends the run with its reason and writes nothing back, and so does a run that left bytes the port does not know or
// whose end it does not know (Stop.OPEN_END); that one's record keeps its flow end and the count of those bytes.
//
// The control word E+0x200000 is a register but for bit 5, the end, which the engine sets and a write of 1 clears (I: the
// status reads bit 5 alone, E122 0x504791ca, and nothing clears it by name; the finisher and the start write back the
// word they read, and were it kept, the next start's bit 10 would interrupt before the run). A slot's interrupt line
// (opts.irq, E122's IRQ 106) is high while the word has bits 5 and 10: the start sets bit 10 (0x504792a2), and the first
// thing the handler does is clear it and set bit 8 (the finisher 0x504791ab..0x504791b7), with no other acknowledge in
// it (D; that bit 10 lets the end interrupt is I). A refused run sets no end, so it gives no interrupt. E+0x800008 reads
// bit 1 once 2 was written to E+0x800000, the stop (D: 0x504791db waits for it with no timeout; that it comes at once
// is I).
//
// The emulator is a port of atx's fenykl (https://github.com/atx/fenykl, master branch), MIT License, Copyright (c)
// 2026 Josef Gajdusek: see ./LICENSE-fenykl.
import { Program, Bytes, PAGE, V } from './core.mjs';
import { Boot, Stop } from './emu.mjs';
import * as MEM from '../../core/mem.mjs';

// a device-side write into the lab's DRAM (as the bus's DMA writes: the bytes, their dirty marks, the decode cache);
// the debugger's write is refused while the CPU runs, and the engine finishes inside the CPU's store to E+0x800004
export function dmaWrite(addr, data) {
  addr >>>= 0;
  if (!(addr >= 0xa0000000 && addr - 0xa0000000 + data.length <= MEM.DRAM_SIZE)) throw new RangeError(`engine: DMA write 0x${addr.toString(16)}+${data.length} outside the lab's DRAM`);
  const o = MEM.DRAM_OFF + (addr - 0xa0000000);
  MEM.U8.set(data, o); MEM.markDirty(o, data.length); MEM.invalidateRange(o, data.length);
}

// the first 40 unknown values of a run, each with the word that wrote it and why it is not known
const traced = (m) => [...m.trace].slice(0, 40).map(([d, v]) => `${d} <- w${v.index} ${v.source}: ${v.reason}`);

export const ENGINE_BASE = 0x9d000000, SLOT_SPAN = 0x1000000, WINDOW = 0x2000, PROGRAM_MAX = 0x60000;
const CONTROL = 0x200000, STOPPED = 0x800008, ENDED = 0x20, ENABLED = 0x400;
// the port's DRAM addresses are aliased to 1 GiB (0x6xxxxxxx and 0xaxxxxxxx are one byte); the lab reads it through
// its uncached view, 0xa0000000 for alias 0x20000000
const labAddr = (p) => ((p & 0x3fffffff) + 0x80000000) >>> 0;

export class EngineSlots {
  // sim: {read(addr, n) -> Uint8Array, write(addr, bytes)}; opts.strict (default true), opts.limit (the port's step
  // limit, STEP_LIMIT when null), opts.trace (each job's record names the first unknown values and why), opts.log(line),
  // opts.slots (default 2), opts.irq(slot, level): a slot's interrupt line moved
  constructor(sim, opts = {}) {
    this.sim = sim;
    this.strict = opts.strict ?? true;
    this.limit = opts.limit ?? null;
    this.trace = opts.trace ?? false;
    this.log = opts.log ?? (() => {});
    this.irq = opts.irq ?? (() => {});
    this.slots = Array.from({ length: opts.slots ?? 2 }, () => ({ window: new Uint8Array(WINDOW), written: new Uint8Array(WINDOW), regs: new Map(), line: 0 }));
    this.jobs = [];
    this.accesses = [];
  }
  slotOf(a) { const s = (a - ENGINE_BASE) >>> 24; if (s >= this.slots.length) throw new RangeError(`engine: 0x${a.toString(16)} past slot ${this.slots.length - 1}`); return [s, (a - ENGINE_BASE) & (SLOT_SPAN - 1)]; }
  read(a, w) {
    const [s, off] = this.slotOf(a), sl = this.slots[s];
    if (off + w <= WINDOW) { let v = 0; for (let i = 0; i < w; i++) v |= sl.window[off + i] << (8 * i); return v >>> 0; }
    const v = off === STOPPED ? (sl.regs.get(0x800000) & 2) : sl.regs.get(off) ?? 0;
    this.accesses.push(['r', s, off, v]);
    return w === 4 ? v : w === 2 ? v & 0xffff : v & 0xff;
  }
  write(a, v, w) {
    const [s, off] = this.slotOf(a), sl = this.slots[s];
    if (off + w <= WINDOW) { for (let i = 0; i < w; i++) { sl.window[off + i] = (v >>> (8 * i)) & 0xff; sl.written[off + i] = 1; } return; }
    this.accesses.push(['w', s, off, v >>> 0]);
    if (off === CONTROL) { this.control(s, (v & ~ENDED) | (v & ENDED ? 0 : (sl.regs.get(CONTROL) ?? 0) & ENDED)); return; }
    sl.regs.set(off, v >>> 0);
    if (off === 0x800004 && (v & 1)) this.start(s);
    if (off === 0x800000 && (v & 1)) { sl.written.fill(0); }        // the stop: the next job's setter writes afresh
  }
  // the slot's control word, whose bits 5 and 10 its interrupt line follows
  control(s, c) {
    const sl = this.slots[s];
    sl.regs.set(CONTROL, c >>> 0);
    const line = (c & ENDED) && (c & ENABLED) ? 1 : 0;
    if (line !== sl.line) { sl.line = line; this.irq(s, line); }
  }
  // the window's written runs as the request: [[offset, bytes], ...]
  request(sl) {
    const out = [];
    for (let i = 0; i < WINDOW;) {
      if (!sl.written[i]) { i++; continue; }
      let j = i; while (j < WINDOW && sl.written[j]) j++;
      out.push([i, sl.window.slice(i, j)]); i = j;
    }
    return out;
  }
  program(addr) {
    const raw = this.sim.read(addr, PROGRAM_MAX);
    return Program.fromLines(raw);
  }
  start(s) {
    const sl = this.slots[s], at = sl.regs.get(0x200010) ?? 0;
    const rec = { slot: s, program: at, request: this.request(sl).map(([o, b]) => [o, Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')]) };
    this.jobs.push(rec);
    const t0 = performance.now();
    let prog;
    try { prog = this.program(at); } catch (e) { rec.refused = `program at 0x${at.toString(16)}: ${e.message}`; this.log(rec.refused); return; }
    rec.words = prog.words.length;
    const boot = new Boot();
    const labSrc = boot.source('lab DRAM', 'the lab memory at the job start');
    const sim = this.sim, dram = boot.dram, page = dram._page.bind(dram);
    dram._page = (number) => {                     // a page first touched is read from the lab's memory
      const fresh = !dram.pages.has(number), p = page(number);
      if (fresh) p.write(number * PAGE, Bytes.of(sim.read(labAddr(number * PAGE), PAGE), labSrc, V));
      return p;
    };
    try {
      const r = boot.run(prog, { request: this.request(sl), strict: this.strict, limit: this.limit ?? undefined, trace: this.trace });
      rec.stop = r.flow.stop; rec.steps = r.flow.steps.length; rec.lapses = r.lapses;
      if (r.machine.trace) rec.trace = traced(r.machine);
      rec.us = r.estimate.us; rec.tier = r.estimate.tier; rec.unknown = r.estimate.unknown || undefined;
    } catch (e) {
      rec.refused = `${e.constructor.name}: ${e.message}`;
      if (e.machine) rec.lapses = [...e.machine.lapses].slice(0, 10);
      if (e.machine?.trace) rec.trace = traced(e.machine);
      rec.ms = +(performance.now() - t0).toFixed(1);
      this.log(`engine slot ${s}: job refused: ${rec.refused}`);
      return;
    }
    // what the job wrote, not from the lab's own memory: the known runs, to write back, and the unknown ones, counted
    const known = [], spans = [], uspans = [], join = (l, a, n) => { const last = l.at(-1); if (last && last[1] === a) last[1] = a + n; else l.push([a, a + n]); };
    const named = (l) => l.slice(0, 16).map(([a, b]) => `0x${(a >>> 0).toString(16)}+${b - a}`);
    let wrote = 0, unknown = 0;
    for (const [number, p] of dram.pages) {
      const b = p.bytes;
      for (let i = 0; i < PAGE;) {
        if (b.src[i] === labSrc || b.src[i] === dram.unwritten) { i++; continue; }
        let j = i + 1; while (j < PAGE && b.src[j] !== labSrc && b.src[j] !== dram.unwritten && b.known[j] === b.known[i]) j++;
        const at = labAddr(number * PAGE + i);
        if (b.known[i]) known.push([at, b.slice(i, j).data]); else { unknown += j - i; join(uspans, at, j - i); }
        i = j;
      }
    }
    if (unknown) { rec.unknownBytes = unknown; rec.unknownSpans = named(uspans); }
    if (this.strict && (unknown || rec.stop === Stop.OPEN_END)) {
      rec.wrote = 0;
      rec.refused = unknown ? `${unknown} bytes of the job's output are not known` : rec.stop;
      rec.ms = +(performance.now() - t0).toFixed(1);
      this.log(`engine slot ${s}: job refused: ${rec.refused}`);
      return;
    }
    for (const [at, data] of known) { (this.sim.dma ?? dmaWrite)(at, data); wrote += data.length; join(spans, at, data.length); }
    rec.wrote = wrote; rec.spans = named(spans);
    rec.ms = +(performance.now() - t0).toFixed(1);
    this.control(s, (sl.regs.get(CONTROL) ?? 0) | ENDED);
    this.log(`engine slot ${s}: ${rec.words} words, ${rec.stop}, ${rec.steps} steps, ${wrote} bytes written back, ${rec.ms} ms`);
  }
}
