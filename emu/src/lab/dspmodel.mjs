// The image engine's jobs by their own programs (--dsp model; E143, E146 and E147; docs/hle-gaps/4.6.md 4.6.41): Live
// ND's (job 9), Live GND's (19 and 18) and LIVE COMP's (2) are run on the interpreter of the DSP's core
// (src/dev/ndsp/) from the user's own NAND, in place of what S-NDSUM, S-GNDSUM and S-LIVECOMP compute
// (src/lab/dspeng.mjs, which still checks each request first and keeps its records). The other jobs stay
// the stand-ins' (8, 11 to 14; src/dev/ndsp/ has them as functions, 4.6.43) or empty (0 and 1, whose programs have operations
// that are not known). A picture takes from half a minute to some minutes.
//   H-DSPMODEL    the programs' memory is the bus's; the frames of the jobs 9 and 19, a series larger than the lab's
//                 DRAM, are the scene's, made one by one (rec.mjs nd_raw), each with its own noise, at the addresses
//                 the window gives; at most FRAMES of them, as all are held at once. The two channels of the jobs 9,
//                 19 and 18 run one after the other at the second one's end.
//                 LIVE COMP's second buffers are filled as for the stand-in, before the run (A-LIVECOMP-2)
import { MODEL, MODEL_INFO } from '../fw/model.mjs';
import { boardKnows } from '../fw/board.mjs';
import { dspItems, dspProgram } from '../fw/dspprog.mjs';
import { NdspCore } from '../dev/ndsp/core.mjs';
import { NdspRefused } from '../dev/ndsp/decode.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { show } from '../util/show.mjs';

const MERGE = 2, SUM = 9, PAIRS = [SUM, 18, 19], JOBS = [MERGE, ...PAIRS], FRAMES = 16, KEPT = 8;

// the assumptions about what those programs compute, which do not hold a picture they made
export const DSP_READ = ['A-NDSUM-1', 'A-GNDSUM-1'];
// why a session does not take --dsp dsp with these --cpu1, --cpu2 and --take, or null (play.mjs PlaySession, which also
// refuses what auto comes to; host/playcli.mjs, before its server starts)
export function dspRefusal(dsp, cpu1, cpu2, take) {
  if (!['stand-in', 'model'].includes(dsp)) return `dsp ${show(dsp)}: stand-in or model`;
  if (dsp === 'stand-in') return null;
  if (!boardKnows('dspeng')) return `--dsp model: ${MODEL} has no such image engine in the lab (E143, E146 and E147 only, src/dev/dspeng.mjs)`;
  if (cpu1 === 'stand-in') return '--dsp model: the engine is asked by CPU 1 and its driver (--cpu1 native, or auto)';
  if (cpu2 === 'stand-in') return '--dsp model: the engine is CPU 1\'s, which needs CPU 2 native (--cpu2 auto or native, not under --strict cache)';
  return ['stand-in', 'probe'].includes(take) ? '--dsp model: needs TAKE native, whose shots ask for the jobs (--take auto or native)' : null;
}
// the assumptions a player with --dsp dsp does not list: with model every job of theirs is its program's, in the open
// session and in the closed ones, whose pictures the card keeps (player.mjs stand_ins_in_use)
export const dspRead = (dsp) => (dsp === 'model' ? DSP_READ : []);

// how many of the 12-bit pixels of `got` are not `want`'s, both ten in 16 bytes
export function pixelsOff(got, want) {
  let n = 0;
  for (let o = 0; o < got.length; o += 16) for (let q = o; q < o + 15; q += 3) {
    const mid = got[q + 1] ^ want[q + 1];
    if (got[q] !== want[q] || mid & 15) n++;
    if (got[q + 2] !== want[q + 2] || mid >> 4) n++;
  }
  return n;
}

export class DspModel {
  // lab: the Lab; nand: the host's NAND view (env.nand); s: the PlaySession
  constructor(lab, nand, s) {
    this.lab = lab; this.nand = nand; this.s = s;
    this.items = null;                 // the NAND's programs, by job
    this.pair = null;                  // {n, windows}: the channels of a pair's job that ended so far
    this.frame = null;                 // (k) => the bytes of the series' frame k (camapp.mjs takepic_nd_sum)
    // the newest runs {job, channel, bundles, pixels, off}: the target's pixels this channel wrote, and those of them
    // that are not the stand-in's
    this.runs = [];
  }
  has(n) { return JOBS.includes(n); }
  // LIVE COMP's series starts (camapp.mjs takepic_live_start; rq: TAKE_MAIN's request, take.mjs rq.comp). Job 2 adds the
  // light of each two neighbouring frames, so each has to have half of the composite time (docs/hle-gaps/4.3.md 4.3.119)
  comp_start({ frame_ms, span_ms = frame_ms }) {
    if (2 * span_ms > frame_ms) throw new FirmwareError(`--dsp model: LIVE COMP: the lab's frames have ${span_ms} ms each of the composite time of ${frame_ms} ms, and job 2's program adds two of them: the picture would have twice the light (docs/hle-gaps/4.6.md 4.6.41)`);
  }
  program(n) {
    this.items ??= dspItems(this.nand, this.lab.image, MODEL_INFO);
    if (!this.items?.[n]) throw new FirmwareError(`--dsp model: the NAND has no program of job ${n}`);
    return dspProgram(this.nand, this.items[n]);
  }
  // The end of channel c's run of job n, for the unit (src/dev/dspeng.mjs allow). given: the stand-in's own output for it,
  // called first, whose bytes are compared only
  output(n, c, window, given) {
    const { bus } = this.lab.sim.m.devices;
    const out = given(c, window.slice());                    // (job 2's fills the second buffers too, dspeng.mjs comp_output)
    if (n === MERGE) return [out[0], new Uint8Array(0), { at: 0, bytes: this.run(n, c, window, bus, out) }];
    if (this.pair?.n !== n) this.pair = { n, windows: [], out: null };
    const p = this.pair;
    p.windows[c] = window; p.out ??= out;
    if (!p.windows[0] || !p.windows[1]) return null;
    this.pair = null;
    const memory = n === 18 ? bus : this.series(n, p.windows[0], bus);
    for (const k of [0, 1]) this.run(n, k, p.windows[k], memory, p.out);
    this.frame = null;
    return null;
  }
  // the bus with the series' frames at the addresses of the job's window
  series(n, window, bus) {
    const { frame } = this, at = this.addresses(n, window), no = (why) => { throw new FirmwareError(`--dsp model: job ${n}: ${why} (docs/hle-gaps/4.6.md 4.6.41)`); };
    if (!frame) no('the lab has taken no frame for it');
    if (at.length > FRAMES) no(`${at.length} frames, which are not held at once (at most ${FRAMES}): give --dsp stand-in`);
    if (at.some((a) => a >= 2 ** 32)) no('a frame past 4 GB');
    const list = at.map((address, k) => ({ address, bytes: frame(k) })), find = (a, size) => list.find((f) => a >= f.address && a + size <= f.address + f.bytes.length);
    return { read: (a, to) => { const f = find(a, to.length); if (f) to.set(f.bytes.subarray(a - f.address, a - f.address + to.length)); else bus.read(a, to); },
      write: (a, bytes) => { if (find(a, bytes.length)) no(`it writes to its frame at ${h8(a)}`); bus.write(a, bytes); }, span: (a, size) => !!find(a, size) || bus.span(a, size) };
  }
  addresses(n, window) {
    const v = new DataView(window.buffer, window.byteOffset), u = (at) => v.getUint32(at, true);
    if (n === 19) return Array.from({ length: u(0) }, (_, k) => u(4 + 4 * k));
    const [entry, head] = MODEL === 'E143' ? [12, 0x300] : [16, 0x800];
    return Array.from({ length: u(head + entry + 12) }, (_, k) => u(k * entry) + (entry === 16 ? u(k * entry + 4) * 2 ** 32 : 0));
  }
  // one channel's run on `memory`; the window it leaves
  run(n, c, window, memory, out) {
    const wrote = [], what = `--dsp model: job ${n} on channel ${c}`;
    const reach = (a, size) => { if (!memory.span(a, size)) throw new FirmwareError(`${what}: its program reaches ${size} bytes at ${h8(a)}, outside the lab's memory`); };
    const core = new NdspCore(this.program(n), {
      read: (a, size) => { reach(a, size); const b = new Uint8Array(size); memory.read(a, b); return b; },
      write: (a, bytes) => { reach(a, bytes.length); if (out && a >= out[0] && a < out[0] + out[1].length) wrote.push([a - out[0], bytes.slice()]); memory.write(a, bytes); } }, window);
    this.s.storage?.rec?.dsp_ran();
    try { core.run(); } catch (e) { throw e instanceof NdspRefused ? new FirmwareError(`${what}: ${e.message}`) : e; }
    this.runs.push({ job: n, channel: c, bundles: core.cycle, off: out ? wrote.reduce((k, [at, b]) => k + pixelsOff(b, out[1].subarray(at, at + b.length)), 0) : null, pixels: wrote.reduce((k, [, b]) => k + b.length / 16 * 10, 0) });
    if (this.runs.length > KEPT) this.runs.shift();
    return core.bytes;
  }
}
