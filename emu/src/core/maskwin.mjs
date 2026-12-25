// The longest stretches a session's firmware ran with interrupts masked (bin/session.mjs --mask-report). A build of
// another project froze its camera because a save kept the kernel's lock for 212,851 instructions (its author's
// report): every lab session of it passed, since nothing said how long interrupts were off or who held them.
//
// Masked: the PSW's IE clear, or its level IM 0, which admits none (cpu.mjs admits: level < IM). The watch sees every
// write of the PSW (cpu.mjs setPswTrace: rti, mov Dm,PSW, and / or imm16,PSW, an accepted interrupt) and the lab's own
// register writes (machine.mjs); nothing runs per instruction, and it changes nothing of the run. A stretch's length is
// the instructions after the one that masked, up to and with the one that opened the mask again.
//
// The firmware's stretches only. One starts at an instruction, or at an interrupt's entry, that goes from accepting to
// masked, so a lab call that starts with a masked PSW (the display's steps run with PSW 0) starts none; nor does a lock
// the lab's stub code takes (the lab's own dispatch at the idle point), nor anything in the lab's wait code
// (H-LABWAIT), whose instructions a stretch it falls in leaves out. The lab runs a call by setting the registers, the
// instruction count among them, and sets them back after it: the stretch the call came in waits meanwhile, and goes on
// where the count it stopped at comes back. The same count in a register write is a hook's answer: the stretch goes on.
// CPU 0's alone: the other cores have their own PSW, and the lab's stand-ins for them are not the firmware's time.
const IE = 0x800, IM = 0x700, NESTED = 32, KEYS = 4096, WORD = 2 ** 32;

export const masked = (psw) => (psw & IE) === 0 || (psw & IM) === 0;

export class MaskWatch {
  // stack(sp) -> the words at sp (an array), read when a stretch is the longest yet of its kind; none: no words.
  // lab(pc): the pc is the lab's stub code
  constructor({ stack = () => [], lab = () => false } = {}) {
    Object.assign(this, { stack, lab, open: null, waiting: [], holdAt: null, seen: new Map(), dropped: 0 });
  }
  // a PSW write by an instruction or an interrupt's entry: before and after, its pc, mdr and sp, and the instruction
  // count after it. level: the interrupt's, or null
  psw(before, after, pc, mdr, sp, insns, level = null) {
    const m = masked(after);
    if (this.open !== null) { if (!m) this._close(pc, insns, sp); return; }
    if (!m || masked(before) || this.holdAt !== null) return;
    if (level === null && (this.lab(pc) || this.lab(mdr))) return;       // (at an interrupt mdr is the interrupted code's)
    this.open = { from: pc, caller: level === null ? mdr : null, at: insns, out: 0, level };
  }
  _count(o, insns) { return insns - o.at - o.out - (this.holdAt !== null ? insns - this.holdAt : 0); }
  _close(pc, insns, sp) {
    const o = this.open, n = this._count(o, insns), key = `${o.from}/${pc}/${o.caller}`;
    this.open = null;
    let s = this.seen.get(key);
    if (s === undefined) {
      if (this.seen.size >= KEYS) { this.dropped++; return; }
      this.seen.set(key, s = { insns: -1, from: o.from, to: pc, caller: o.caller, level: o.level, count: 0, stack: [] });
    }
    s.count++;
    if (n > s.insns) { s.insns = n; s.level = o.level; s.stack = this.stack(sp); }
  }
  // the lab wrote the registers: the instruction count before and after, the PSW after. A register holds the count's low
  // 32 bits, so a write of the registers as they were may move it back by a multiple of 2^32
  regs(n0, n1, psw) {
    if (n1 === n0 % WORD) {
      if (this.open !== null) { if (masked(psw)) this.open.at += n1 - n0; else this.open = null; }
      if (this.holdAt !== null) this.holdAt += n1 - n0;
      return;
    }
    if (this.open !== null) {
      this.waiting.push({ open: this.open, at: n0 });
      if (this.waiting.length > NESTED) this.waiting.shift();
      this.open = null;
    }
    const i = this.waiting.findLastIndex((w) => w.at % WORD === n1);
    if (i < 0) return;
    const { open, at } = this.waiting[i];
    if (masked(psw)) { open.at += n1 - at; this.open = open; }
    this.waiting.length = i;
  }
  // the lab's wait code begins or ends at this count
  hold(on, insns) {
    if (on) this.holdAt ??= insns;
    else if (this.holdAt !== null) {
      if (this.open !== null && insns >= this.holdAt) this.open.out += insns - this.holdAt;
      this.holdAt = null;
    }
  }
  forget() { this.open = null; this.waiting = []; this.holdAt = null; }
  // the stretches since the last call, the longest first, at most `most`, and the one still open at this count; an open
  // one goes on, and is counted whole where it ends
  take(insns, most = 3) {
    const all = [...this.seen.values()].sort((a, b) => b.insns - a.insns), o = this.open;
    const doc = { stretches: all.reduce((n, s) => n + s.count, 0) + this.dropped, longest: all.slice(0, most),
      open: o === null ? null : { insns: this._count(o, insns), from: o.from, caller: o.caller, level: o.level } };
    this.seen = new Map(); this.dropped = 0;
    return doc;
  }
}
