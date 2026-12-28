// S-A53LZ4: the Cortex-A53's program at every boot, which unpacks the GUI's two bitmap records for the MN
// (docs/hle-gaps/4.6.md 4.6.40; a boot's machine alone, src/machine.mjs boot; addresses E143's). Its code is a resource
// the MN loads (0x5003ca96) and does not run here: this stands at the mailbox, and does the work. D unless tagged.
//   0x97f00b80, b84  the packed bytes' and the destination's bus address (0x5004e7f5)
//   0x97f00b88, b8c  the packed and the unpacked size, from the record's head
//   0x97f00b90       the MN's word: 2 a job, 1 it has seen that the job was taken
//   0x97f00b94       the A53's: 1 ready or done, 2 taken
// The MN clears the 24 bytes, powers the core (0x5003bcd9: Ca53Power's `run`) and waits for b94 = 1 at the first job; a
// job is b80..b8c and b90 = 2 (0x5003cab3), then a wait for b94 = 2, b90 = 1, and the wait for b94 = 1 (0x5003cc20).
//   A-A53LZ4-1 (I): the program looks at b90 every POLL_NS and takes a job for JOB_NS; what the camera's takes is ?.
//     The first ready comes at the first look after the release, before the MN's first job, whose flash reads take
//     longer.
//   A-A53LZ4-2: the release does not tell this program from the A53's Linux, which the same 0x5003bcd9 starts later;
//     the mailbox does: it is all 0 only after 0x5003ca96's clear. At any other release this stays silent.
// The packed bytes are one LZ4 block (src/lab/resources.mjs lz4Block, which the machine's option hands over). A job
// whose addresses are not backed, or whose bytes do not come out at the size given, stops the run with its name.
import { dbgWord, dbgWrite } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

export const MAILBOX = 0x97F00B80;
const SRC = 0, DST = 4, PACKED = 8, SIZE = 12, MN = 16, A53 = 20, READY = 1, TAKEN = 2, JOB = 2, SEEN = 1;
export const POLL_NS = 100000, JOB_NS = 1000000;
const LIMIT = 64 << 20;                           // the packed buffers' ring is 0x3fe0000 bytes a place (0x5003cab3)

export class Ca53Lz4 {
  // unpack(bytes, size) -> the bytes; mutant (a test's): 'handshake', the answers without the work
  constructor(clock, sched, ca53, bus, unpack, mutant = null) {
    this.clock = clock; this.sched = sched; this.ca53 = ca53; this.bus = bus; this.unpack = unpack; this.mutant = mutant;
    this.state = 'off';                           // off, silent (another program's release), ready, taken, busy
    this.jobs = [];                               // {source, target, packed, size, from, to}: from and to in ns
    this.look();
  }
  look() { this.sched.at(this.clock.t + POLL_NS, this, 'look'); }
  word(o) { return dbgWord(MAILBOX + o) >>> 0; }
  put(o, v) { dbgWrite(MAILBOX + o, Uint8Array.of(v, 0, 0, 0)); }
  onEvent(key) {
    if (!this.ca53.run) this.state = 'off';
    else if (key === 'done') this.finish();
    else if (this.state === 'off') {
      this.state = [SRC, DST, PACKED, SIZE, MN, A53].every((o) => this.word(o) === 0) ? 'ready' : 'silent';
      if (this.state === 'ready') this.put(A53, READY);
    } else if (this.state === 'ready' && this.word(MN) === JOB) {
      const [source, target, packed, size] = [SRC, DST, PACKED, SIZE].map((o) => this.word(o));
      this.jobs.push({ source, target, packed, size, from: this.clock.t, to: null });
      this.put(A53, TAKEN);
      this.state = 'taken';
    } else if (this.state === 'taken' && this.word(MN) === SEEN) {
      this.state = 'busy';
      this.sched.at(this.clock.t + JOB_NS, this, 'done');
    }
    if (key === 'look') this.look();
  }
  finish() {
    if (this.state !== 'busy') return;
    const j = this.jobs.at(-1), what = `S-A53LZ4: the job ${hex8(j.source)} (${j.packed} bytes) to ${hex8(j.target)} (${j.size})`;
    if (!j.packed || !j.size || j.packed > LIMIT || j.size > LIMIT || !this.bus.span(j.source, j.packed) || !this.bus.span(j.target, j.size)) throw new Error(`${what}: not in memory the bus has`);
    if (this.mutant !== 'handshake') {
      const b = new Uint8Array(j.packed);
      this.bus.read(j.source, b);
      let out;
      try { out = this.unpack(b, j.size); } catch (e) { throw new Error(`${what}: ${e.message}`); }
      if (out.length !== j.size) throw new Error(`${what}: ${out.length} bytes came out`);
      this.bus.write(j.target, out);
    }
    j.to = this.clock.t;
    this.put(A53, READY);
    this.state = 'ready';
  }
}
