// The core of the image engine's DSP on E143, E146 and E147 (docs/hle-gaps/4.6.md 4.6.41): it runs a program that
// src/dev/ndsp/decode.mjs reads, on the parameters its setter wrote, with the frames in the memory given. The decoder's
// head says what a bundle is. What a run adds to it:
//
//   registers   128 scalars of 32 bits, 128 vectors of 32 lanes of 16 bits. The pipeline is exposed: every operation of
//               a bundle reads what the registers hold as the bundle starts, and a result is there `latency` bundles later,
//               one less for a reader in the same slot; until then a reader gets the old value (decode.mjs). A register is
//               read by one slot only, so the delay is the register's
//   vmac        its three sums are there for the next bundle's vmac as accumulators, for any other reader as a product is
//               (D: P9:0x14c0 and 0x14e0 are neighbours; at P19:0x3040 the accumulators are the vmac's of 0x3000, not the
//               product that 0x3020 puts into the same registers)
//   memory      the parameters' 16 KB of bytes, for the scalars; a memory of 1024 vectors at slot E and another at F
//   control     two more bundles run after a jump on a condition and after a return, one after a plain jump (D: P19:0x4560,
//               whose second next is a call) and after a call, which returns to the second bundle after it;
//               a loop's body starts three bundles after it and ends with its target's bundle
//   str, sr     the special registers, the DMA's (dma.mjs)
// A function saves registers it is about to use (D: P19:0x4e80 stores s30 before anything has set it), so a store of a
// register without a value is no error: the place in memory then has none either, and a load of it gives a register without one.
// A-NDSP-1 (I), what the programs admit and nothing shows: a second result or a carry whose field is 0 is not written, and
// a shift of two vectors drops the bits it shifts out, without rounding: job 9's last bit follows from that (P9:0x1580).
// Reading a register no operation wrote, or one whose value is not known (decode.mjs x9), is refused with its name, but for
// a vmac's accumulators: a sum of 32 bits names a third one that nobody set, and the result's upper part is then marked.
import { MASK_BASE, NdspRefused, BUNDLE, BANK, decodeBundle, codeLength, text } from './decode.mjs';
import { NdspDma } from './dma.mjs';
import { hexDigits } from '../../util/hex.mjs';

export const LANES = 32, LINES = 1024, BYTES = 0x4000;
const RING = 16, SET = 1, UNKNOWN = 2;         // the longest latency is 7
const s16 = (v) => v << 16 >> 16;
const HOME = new Uint8Array(128);              // register -> the slot that reads it, as a character's code
for (const [slot, base] of Object.entries(BANK)) HOME.fill(slot.charCodeAt(0), base, slot === 'F' || slot === 'E' ? base + 32 : base + 16);

const SCALAR = {
  mov: (a) => a, const: (a) => a, add: (a, b) => a + b | 0, sub: (a, b) => a - b | 0, addi: (a, b) => a + b | 0,
  and: (a, b) => a & b, or: (a, b) => a | b, xor: (a, b) => a ^ b, andi: (a, b) => a & b, xori: (a, b) => a ^ b, mini: (a, b) => Math.min(a, b),
  asri: (a, n) => a >> n, lsri: (a, n) => a >>> n | 0, shli: (a, n) => a << n,
  mul: (a, b) => Math.imul(a, b), div: (a, b) => (a / b) | 0, rem: (a, b) => a % b | 0,
  lt: (a, b) => +(a < b), le: (a, b) => +(a <= b), eq: (a, b) => +(a === b), ne: (a, b) => +(a !== b),
  lti: (a, b) => +(a < b), lei: (a, b) => +(a <= b), eqi: (a, b) => +(a === b), nei: (a, b) => +(a !== b),
};
const COMPARE = {
  veq: (a, b) => a === b, vne: (a, b) => a !== b, vlt: (a, b) => s16(a) < s16(b), vle: (a, b) => s16(a) <= s16(b), vltu: (a, b) => a < b, vleu: (a, b) => a <= b,
};
const sat = (v) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);
// lane by lane, on unsigned lanes; the result's low 16 bits are kept
const LANE = {
  vmov: (a) => a, vsign: (a) => s16(a) >> 15, vnot: (a) => ~a, vclz: (a) => Math.clz32(a) - 16,
  vadd: (a, b) => a + b, vadds: (a, b) => sat(s16(a) + s16(b)), vaddsu: (a, b) => Math.min(a + b, 65535), vsub: (a, b) => a - b, vsubs: (a, b) => sat(s16(a) - s16(b)),
  vxor: (a, b) => a ^ b, vmax: (a, b) => Math.max(s16(a), s16(b)), vmin: (a, b) => Math.min(s16(a), s16(b)),
  vasr: (a, n) => s16(a) >> n, vlsr: (a, n) => a >>> n, vshl: (a, n) => a << n,
};

export class NdspCore {
  // program: its bytes; memory: {read(address, bytes) -> Uint8Array, write(address, Uint8Array)}, addresses of up to 40
  // bits; window: the parameters, copied (the core's bytes 0..0x3fff). trace(core, at) is called before each bundle
  constructor(program, memory, window = new Uint8Array(BYTES), { trace = null } = {}) {
    this.size = codeLength(program); this.program = program.subarray(0, this.size); this.trace = trace;
    this.bytes = Uint8Array.from(window); this.view = new DataView(this.bytes.buffer);
    this.lines = { E: new Uint16Array(LINES * LANES), F: new Uint16Array(LINES * LANES) };
    this.holes = { s: new Uint8Array(BYTES / 4), E: new Uint8Array(LINES), F: new Uint8Array(LINES) };     // places without a value, by the reason's state + 1
    this.s = new Int32Array(128); this.v = Array.from({ length: 128 }, () => new Uint16Array(LANES));
    this.known = { s: new Uint8Array(128), v: new Uint8Array(128) };
    this.ring = Array.from({ length: RING }, () => []);
    this.free = [];                      // vectors' arrays no register holds
    this.dma = new NdspDma(this, memory);
    this.code = new Array(this.size / BUNDLE);        // a bundle -> its operations as functions, made at its first run
    this.at = 0; this.cycle = 0; this.halted = false;
    this.calls = []; this.loops = []; this.early = { cycle: -2 };   // early: the last vmac's sums
    this.jump = null; this.delay = 0;                 // a taken jump's target and the bundles still to run before it
    this.dmas = [];                                   // the transfers this bundle started (they follow its stores)
  }
  refuse(why) { throw new NdspRefused(`program at 0x${hexDigits(this.at * BUNDLE, 5)}: ${why}`); }
  rs(r) { if (this.known.s[r] !== SET) this.unset('s', r); return this.s[r]; }
  rv(r) { if (this.known.v[r] !== SET) this.unset('v', r); return this.v[r]; }
  unset(file, r) { this.refuse(`${file}${r} is read, ${this.known[file][r] === UNKNOWN ? 'whose value is a result with no known meaning' : 'which no operation has written'}`); }
  put(file, r, value, delay, state = SET) { this.ring[(this.cycle + delay) % RING].push(file === 's' ? 0 : 1, r, value, state); }
  line() { return this.free.pop() ?? new Uint16Array(LANES); }
  address(slot, line) { if (line < 0 || line >= LINES) this.refuse(`line ${line} of slot ${slot}'s memory, which has ${LINES}`); return line * LANES; }

  // runs to the program's halt; more than `limit` bundles are refused. Returns the bundles run
  run(limit = 1e9) {
    while (!this.halted) { if (this.cycle >= limit) this.refuse(`${limit} bundles run without an end`); this.step(); }
    return this.cycle;
  }
  step() {
    const at = this.at, due = this.ring[this.cycle % RING];
    for (let i = 0; i < due.length; i += 4) {
      const r = due[i + 1], state = due[i + 3];
      if (due[i] === 0) { this.s[r] = due[i + 2]; this.known.s[r] = state; } else { this.free.push(this.v[r]); this.v[r] = due[i + 2]; this.known.v[r] = state; }
    }
    due.length = 0;
    if (at >= this.code.length) this.refuse('a bundle past the program\'s end');
    this.trace?.(this, at * BUNDLE);
    for (const f of this.code[at] ??= this.compile(at)) f(this);
    if (this.dmas.length) { for (const f of this.dmas) f(); this.dmas.length = 0; }
    this.cycle += 1;
    if (this.jump !== null) {
      if (this.delay-- === 0) { this.at = this.jump; this.jump = null; return; }
      this.at += 1;
      return;
    }
    const top = this.loops[this.loops.length - 1];
    if (top !== undefined && at === top.end && top.depth === this.calls.length) {
      if (--top.left > 0) { this.at = top.start; return; }
      this.loops.pop();
    }
    this.at += 1;
  }
  go(target, delay) { if (this.jump !== null) this.refuse('a jump in the bundles after another'); this.jump = target; this.delay = delay; }

  // a bundle's operations as functions of the core. Loads come before stores (one bundle's two are of one memory
  // in no program that was read), as an operation writes registers later than any of its bundle reads them
  compile(at) {
    const list = decodeBundle(this.program, at * BUNDLE).map((o) => { const f = this.operation(o); f.first = o.name !== 'vst' && !o.name.startsWith('st'); return f; });
    return [...list.filter((f) => f.first), ...list.filter((f) => !f.first)];
  }
  operation(o) {
    const { slot, name } = o, delay = (r) => (HOME[r] === slot.charCodeAt(0) && o.lat < 4 ? o.lat - 1 : o.lat);
    if (o.dst === null && 'target' in o) return this.control(o);
    if (name === 'sr') { const { sr, reg, value } = o; return reg === null ? (c) => c.dma.write(sr, value) : (c) => c.dma.write(sr, c.rs(reg)); }
    if ('off' in o) return this.access(o);
    if (o.mac) return this.mac(o, delay);
    const d = o.dst[1], n = delay(d), f = o.f, w = o.words;
    if (o.dst[0] === 's') {
      if (COMPARE[name]) {
        const t = COMPARE[name], scalar = w[1] === 's3', a = f.v1, b = scalar ? f.s3 : f.v2;
        return (c) => {
          const x = c.rv(a), y = scalar ? null : c.rv(b), k = scalar ? c.rs(b) & 0xffff : 0;
          let m = 0;
          for (let i = 0; i < LANES; i++) if (t(x[i], scalar ? k : y[i])) m |= 1 << i;
          c.put('s', d, m, n);
        };
      }
      if (name === 'vsum') { const a = f.v1; return (c) => { let t = 0; for (const x of c.rv(a)) t += s16(x); c.put('s', d, t, n); }; }
      // (a lane into a scalar: whether its sign goes along shows nowhere (?), so a lane with its top bit set is refused)
      if (name === 'vlane') { const { v1, s3, n5 } = f; return (c) => { const i = s3 === undefined ? n5 : c.rs(s3), x = c.rv(v1)[i]; if (!(x < 0x8000)) c.refuse(`lane ${i} into a scalar: ${x}`); c.put('s', d, x, n); }; }
      if (name === 'sel') { const a = f.s3 ?? f.s1, b = f.s4 ?? f.s2, m = f.m8 ?? f.m5; return (c) => c.put('s', d, c.rs(m) !== 0 ? c.rs(a) : c.rs(b), n); }
      const t = SCALAR[name], [p, q] = w;
      if (p[0] === 'i') { const k = f[p] | 0; return (c) => c.put('s', d, k, n); }
      const a = f[p];
      if (q === undefined) return (c) => c.put('s', d, c.rs(a), n);
      if (q[0] === 's' && q !== 'sh6') {
        const b = f[q], by = name === 'div' || name === 'rem';
        return (c) => { const x = c.rs(a), y = c.rs(b); if (by && y === 0) c.refuse('a division by 0'); c.put('s', d, t(x, y), n); };
      }
      const k = f[q];
      if (/^(asri|lsri|shli)$/.test(name) && !(k >= 0 && k < 32)) this.refuse(`a shift by ${k}`);
      return (c) => c.put('s', d, t(c.rs(a), k), n);
    }
    const put = (c, out) => c.put('v', d, out, n);
    switch (name) {
      case 'vconst': { const k = f.h16 ?? f.i16; return (c) => put(c, c.line().fill(k)); }
      case 'vsplat': { const a = f.s3 ?? f.s1; return (c) => put(c, c.line().fill(c.rs(a))); }
      case 'vramp': return (c) => { const o1 = c.line(); for (let i = 0; i < LANES; i++) o1[i] = i; put(c, o1); };
      case 'vsel': {
        const { v1, v2, s3 } = f, m = f.s4 ?? f.m8;
        return (c) => { const x = c.rv(v1), y = v2 === undefined ? null : c.rv(v2), k = y ? 0 : c.rs(s3), mask = c.rs(m), out = c.line(); for (let i = 0; i < LANES; i++) out[i] = mask >>> i & 1 ? x[i] : y ? y[i] : k; put(c, out); };
      }
      case 'vbits': { const a = f.s3; return (c) => { const m = c.rs(a), out = c.line(); for (let i = 0; i < LANES; i++) out[i] = m >>> i & 1; put(c, out); }; }
      // 32 of the two vectors' 64 lanes, from the lane given
      case 'vshift': { const { v1, v2, n5 } = f; return (c) => { const x = c.rv(v1), y = c.rv(v2), out = c.line(); out.set(x.subarray(n5)); out.set(y.subarray(0, n5), LANES - n5); put(c, out); }; }
      // the lanes of two vectors' lower halves in turn
      case 'vzipl': { const { v1, v2 } = f; return (c) => { const x = c.rv(v1), y = c.rv(v2), out = c.line(); for (let i = 0; i < LANES / 2; i++) { out[2 * i] = x[i]; out[2 * i + 1] = y[i]; } put(c, out); }; }
      // a 32-bit addition in halves: the carry in from a mask, the carry out into one
      case 'vaddl': case 'vaddh': {
        const { v1, v2, s3, k9 } = f, carry = k9 ? MASK_BASE + k9 : null, nc = carry === null ? 0 : delay(carry);
        return (c) => {
          const x = c.rv(v1), y = c.rv(v2), mask = c.rs(s3), out = c.line();
          let m = 0;
          for (let i = 0; i < LANES; i++) { const t = x[i] + y[i] + (mask >>> i & 1); out[i] = t; if (t > 65535) m |= 1 << i; }
          put(c, out);
          if (carry !== null) c.put('s', carry, m, nc);
        };
      }
      case 'vnar': case 'vnaru': {
        const { v1, v2, n7, v8, x9 } = f, by = v8 !== undefined, signed = name === 'vnar', un = x9 ? MASK_BASE + x9 : null, nu = un === null ? 0 : delay(un);
        if (!by && n7 > 31) this.refuse(`a shift by ${n7}`);
        return (c) => {
          const x = c.rv(v1), y = c.rv(v2), z = by ? c.rv(v8) : null, out = c.line();
          for (let i = 0; i < LANES; i++) {
            const k = by ? z[i] : n7, t = y[i] << 16 | x[i];
            if (k > 31) c.refuse(`a lane shifted by ${s16(k)}`);
            out[i] = signed ? t >> k : t >>> k;
          }
          put(c, out);
          if (un !== null) c.put('s', un, 0, nu, UNKNOWN);
        };
      }
      case 'vasr': case 'vlsr': case 'vshl': {
        const { v1, n4, x9 } = f, t = LANE[name], un = x9 ? MASK_BASE + x9 : null, nu = un === null ? 0 : delay(un);
        return (c) => { const x = c.rv(v1), out = c.line(); for (let i = 0; i < LANES; i++) out[i] = t(x[i], n4); put(c, out); if (un !== null) c.put('s', un, 0, nu, UNKNOWN); };
      }
      case 'vmulss': case 'vmulsu': case 'vmulus': case 'vmuluu': {
        const { v1, v2, s3 } = f, ua = name[4] === 'u', ub = name[5] === 'u', hi = o.dst2, nh = hi === null ? 0 : delay(hi);
        return (c) => {
          const x = c.rv(v1), y = v2 === undefined ? null : c.rv(v2), k = y ? 0 : c.rs(s3), out = c.line(), high = hi === null ? null : c.line();
          for (let i = 0; i < LANES; i++) { const a = ua ? x[i] : s16(x[i]), b0 = y ? y[i] : k, t = Math.imul(a, ub ? b0 & 0xffff : s16(b0)); out[i] = t; if (high) high[i] = t >>> 16; }
          put(c, out);
          if (high) c.put('v', hi, high, nh);
        };
      }
      case 'vdivu': {
        const { v1, v2 } = f, hi = o.dst2, nh = hi === null ? 0 : delay(hi);
        return (c) => {
          const x = c.rv(v1), y = c.rv(v2), out = c.line();
          for (let i = 0; i < LANES; i++) { if (y[i] === 0) c.refuse('a division by 0'); out[i] = x[i] / y[i]; }
          put(c, out);
          if (hi !== null) c.put('v', hi, c.line(), nh, UNKNOWN);          // (I: the remainder; no program that was read uses it)
        };
      }
      default: {
        const t = LANE[name], { v1, v2, s3 } = f;
        if (v2 !== undefined) return (c) => { const x = c.rv(v1), y = c.rv(v2), out = c.line(); for (let i = 0; i < LANES; i++) out[i] = t(x[i], y[i]); put(c, out); };
        if (s3 !== undefined) return (c) => { const x = c.rv(v1), k = c.rs(s3) & 0xffff, out = c.line(); for (let i = 0; i < LANES; i++) out[i] = t(x[i], k); put(c, out); };
        return (c) => { const x = c.rv(v1), out = c.line(); for (let i = 0; i < LANES; i++) out[i] = t(x[i]); put(c, out); };
      }
    }
  }
  control({ name, reg, target }) {
    const to = target === null ? null : target / BUNDLE;
    switch (name) {
      case 'halt': return (c) => { c.halted = true; };
      case 'jump': return (c) => c.leave(to, 1);
      case 'jumpnz': return (c) => { if (c.rs(reg) !== 0) c.leave(to, 2); };
      case 'call': return (c) => { c.calls.push(c.at + 2); c.go(to, 1); };
      case 'ret': return (c) => { if (!c.calls.length) c.refuse('a return without a call'); c.go(c.calls.pop(), 2); };
      default: return (c) => {
        const left = c.rs(reg);
        if (left < 1 || to < c.at + 3) c.refuse(`a loop of ${left} turns to 0x${hexDigits(target, 5)}`);
        c.loops.push({ start: c.at + 3, end: to, left, depth: c.calls.length });
      };
    }
  }
  leave(to, delay) {
    const top = this.loops[this.loops.length - 1];
    if (top !== undefined && top.depth === this.calls.length && this.at >= top.start && (to < top.start || to > top.end)) this.refuse('a jump out of a loop');
    this.go(to, delay);
  }
  // loads and stores: the byte memory (F's scalars) and the slots' lines. The base's step is a result of latency 2
  access({ slot, name, dst, src, base, index = null, off, step, lat }) {
    const vector = name === 'vld' || name === 'vst', own = 1, mem = this.lines[slot];
    const where = (c) => { const b = c.rs(base); if (step) { c.put('s', base, b + off + (index === null ? 0 : c.rs(index)) | 0, own); return b; } return b + off + (index === null ? 0 : c.rs(index)); };
    if (vector && index !== null && step) this.refuse(`${slot} ${name} with an index and a step`);
    const holes = this.holes[slot], words = this.holes.s;
    if (name === 'vld') { const [, d] = dst; return (c) => { const at = c.address(slot, where(c)), out = c.line(), hole = holes[at / LANES]; out.set(mem.subarray(at, at + LANES)); c.put('v', d, out, lat, hole ? hole - 1 : SET); }; }
    if (name === 'vst') return (c) => { const at = c.address(slot, where(c)), k = c.known.v[src]; mem.set(c.v[src], at); holes[at / LANES] = k === SET ? 0 : k + 1; };
    if (name === 'str') return (c) => { const at = where(c); c.dma.write(at & 0x1ff, c.rs(src)); };
    const n = name.endsWith('b') || name.endsWith('bu') ? 1 : name.endsWith('h') || name.endsWith('hu') ? 2 : 4, at = (c) => {
      const a = where(c);
      if (a < 0 || a + n > BYTES || a % n) c.refuse(`${n} bytes at ${a} of the parameters' memory`);
      return a;
    };
    if (dst === null) return (c) => { const a = at(c), k = c.known.s[src], x = n === 4 ? c.s[src] : c.rs(src); words[a >> 2] = k === SET ? 0 : k + 1; if (n === 4) c.view.setInt32(a, x, true); else if (n === 2) c.view.setInt16(a, x, true); else c.view.setInt8(a, x); };
    const [, d] = dst, get = { ld: (v, a) => v.getInt32(a, true), ldh: (v, a) => v.getInt16(a, true), ldhu: (v, a) => v.getUint16(a, true), ldb: (v, a) => v.getInt8(a), ldbu: (v, a) => v.getUint8(a) }[name];
    return (c) => { const a = at(c), hole = words[a >> 2]; c.put('s', d, get(c.view, a), lat, hole ? hole - 1 : SET); };
  }
  // the product and the 48-bit sum of three registers, low to high
  mac({ name, mac: { dst, acc, a, b }, scalar }, delay) {
    const ua = name[4] === 'u', ub = name[5] === 'u', n = dst.map(delay);
    return (c) => {
      const x = c.rv(a), y = scalar ? null : c.rv(b), k = scalar ? c.rs(b) : 0, { cycle, dst: last, sums, states } = c.early, next = cycle === c.cycle - 1;
      const from = acc.map((r) => { const i = next ? last.indexOf(r) : -1; return i < 0 ? [c.v[r], c.known.v[r]] : [sums[i], states[i]]; }), [[l], [h], [u]] = from;
      if (from[0][1] !== SET) c.unset('v', acc[0]);
      if (from[1][1] === UNKNOWN) c.unset('v', acc[1]);
      const mid = from[1][1] === SET, state = [SET, mid ? SET : UNKNOWN, mid && from[2][1] === SET ? SET : UNKNOWN], r = [c.line(), c.line(), c.line()], [r0, r1, r2] = r;
      for (let i = 0; i < LANES; i++) {
        const t = y ? y[i] : k, p = Math.imul(ua ? x[i] : s16(x[i]), ub ? t & 0xffff : s16(t)), t0 = (p & 0xffff) + l[i], t1 = (p >>> 16) + h[i] + (t0 >>> 16);
        r0[i] = t0; r1[i] = t1; r2[i] = (ua && ub ? 0 : p >> 31) + u[i] + (t1 >>> 16);
      }
      dst.forEach((d, i) => c.put('v', d, r[i], n[i], state[i]));
      c.early = { cycle: c.cycle, dst, sums: r, states: state };
    };
  }
  // what the bundle at byte `at` does, for a trace
  describe(at) { return decodeBundle(this.program, at).map((o) => `${o.slot} ${text(o)}`).join(' | '); }
}
