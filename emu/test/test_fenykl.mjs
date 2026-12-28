// The image engine's emulator (src/dev/fenykl/, a port of atx's fenykl, MIT) and the E-M5 III's own jobs on it.
//
// fenyklWordUnits (firmware-free): the recorded runs of test/fixtures/fenykl_words.json, random words that
// fenykl's own Python Machine.execute ran (tools/fenykl/fixture.py), replayed on the port from the same registers and
// memory: each word's note (or the exception it raised) and the digest of the registers, the memory and the lapses
// after it must be the Python's. The whole differential (his test suite's 7,748 calls and any number of random words)
// is tools/fenykl/README.md's, run against a fenykl checkout.
//
// --jobs (E137, the .BIN in fw/ or fw/old/ or $OM_FW_DIR): the jobs run through the firmware's own wrapper, setter,
// status, end, finisher and stop (host/dspjob.mjs), the programs read from the .BIN: job 8 copies 4 KiB and 64 KiB, job 6's
// mode 1 blends two images by a per-pixel weight, job 1 halts with its timing; and what the model does not cover yet
// is held as it is, so a change shows: job 10 refused for its unknown output bytes (s0 head 0x49 has no lane rule), job 4
// (the stream engine's grammar lost on its transfers).
// fenyklDevice (firmware-free): the device's slots without a program: one slot refuses a second's address, the stop's
// word, the interrupt line by the control word's bits 5 and 10, no end and no interrupt for a refused run, nor for one
// that left unknown bytes or whose end is not known, which writes nothing; opts.strict false writes the known ones.
//
// --copy (OM_EMU_MODEL: E122, E118, E120; docs/model-survey.md finding 204): the copy, job 15 of the one-slot engine, through
// the firmware's own wrapper, setter, start and IRQ 106 handler, taken by the CPU and then called directly: 64 KiB, and an unaligned destination, whose ends
// the wrapper copies itself and whose lines the port does not know yet, held as it is; the facts against the image and the live setter table: the handler and its level at
// the attach, each resident program's address in its setter. Controls: with the program's place left empty the job
// is refused, no byte is written and no interrupt comes; with the length 0 no byte is written.
//   node emu/test/test_fenykl.mjs [--jobs | --copy]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Word, Bytes, PAGE } from '../src/dev/fenykl/core.mjs';
import { Machine, Sv, Vec, Kept } from '../src/dev/fenykl/machine.mjs';
import { Boot, Stop } from '../src/dev/fenykl/emu.mjs';
import { Engine } from '../src/dev/fenykl/stream.mjs';
import { EngineSlots, ENGINE_BASE, SLOT_SPAN } from '../src/dev/fenykl/device.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname), REPO = path.resolve(HERE, '../..');
const FIXTURE = path.join(HERE, 'fixtures/fenykl_words.json');
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

// the recorder's serial forms (tools/fenykl/fixture.py), Python's json.dumps: ASCII only, no spaces
const REG_ORDER = ['G', 'A', 'B', 'R', 'F0', 'F1', 'F2', 'F3', 'L0', 'L1', 'L2', 'L3', 'U', 'O'];
const KEYS = ['data', 'known', 'taint', 'src'], ARR = { data: Uint8Array, known: Uint8Array, taint: Uint8Array, src: Int32Array };
const pyJson = (x) => JSON.stringify(x).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const ser = (x) => (x instanceof Sv ? ['s', x.value, x.tier] : x instanceof Vec ? ['v', [...x.lanes], x.tier] : x instanceof Kept ? ['k', x.tier]
  : typeof x === 'number' ? ['i', x] : ['l', [...x]]);
const de = (x) => (x[0] === 's' ? new Sv(x[1], x[2]) : x[0] === 'v' ? new Vec(x[1], x[2]) : x[0] === 'k' ? new Kept(x[1]) : x[1]);
const rle = (a) => { const o = []; let prev = null, n = 0; for (const x of a) { if (n && x === prev) { n++; continue; } if (n) o.push(prev, n); prev = x; n = 1; } if (n) o.push(prev, n); return o; };
const unrle = (r, n, T) => { const a = new T(n); let p = 0; for (let i = 0; i < r.length; i += 2) { a.fill(r[i], p, p + r[i + 1]); p += r[i + 1]; } if (p !== n) throw new Error(`rle ${p} != ${n}`); return a; };
const regsState = (m) => [REG_ORDER.map((n) => [n, m.file(n).map(ser)]), [...m.memory.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k, ser(v)]),
  Object.keys(m.latched).sort().map((u) => [u, ser(m.latched[u])]), m.lanesLost, m.cap];
const bootState = (b) => [b.sources.map((s) => [s.name, s.fact]), KEYS.map((k) => rle(b.local.bytes[k])),
  [...b.dram.pages.entries()].sort((a, c) => a[0] - c[0]).map(([n, p]) => [n, KEYS.map((k) => rle(p.bytes[k]))])];
function restore(m, regs, boot) {
  for (const [n, vals] of regs[0]) { const f = m.file(n); for (let i = 0; i < vals.length; i++) f[i] = de(vals[i]); }
  m.memory = new Map(regs[1].map(([k, v]) => [k, de(v)]));
  m.latched = Object.fromEntries(regs[2].map(([u, v]) => [u, de(v)]));
  m.lanesLost = regs[3]; m.cap = regs[4];
  const b = m.boot;
  b.sources = boot[0].map(([name, fact]) => ({ name, fact }));
  b.sourceIds = new Map(b.sources.map((s, i) => [`${s.name}\u0000${s.fact}`, i]));
  for (let i = 0; i < 4; i++) b.local.bytes[KEYS[i]] = unrle(boot[1][i], b.local.size, ARR[KEYS[i]]);
  b.local.bytes.off = new Int32Array(b.local.size);
  if (boot[2].length) throw new Error('a recorded run with DRAM pages: not replayed here');
}
const digest = (m, note) => createHash('sha1').update(pyJson([regsState(m), bootState(m.boot), [...m.lapses], note])).digest('hex').slice(0, 16);
const EXC = { RangeError: 'IndexError' };

export function fenyklWordUnits() {
  const t = tester(), { ok } = t;
  const { pool, runs } = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  // the recorder keeps each value once in the pool and names it by index (tools/fenykl/fixture.py)
  for (const run of runs) {
    const [files, memory, latched] = run.regs;
    run.regs[0] = files.map(([n, ids]) => [n, ids.map((i) => pool[i])]);
    run.regs[1] = memory.map(([k, i]) => [k, pool[i]]);
    run.regs[2] = latched.map(([u, i]) => [u, pool[i]]);
  }
  let words = 0, raised = 0, first = null, held = 0, stale = 0;
  for (const [r, run] of runs.entries()) {
    const m = new Machine(new Boot(), null, new Engine());
    restore(m, run.regs, run.boot);
    m.strict = run.strict;
    for (const [i, hexw] of run.words.entries()) {
      const want = run.after[i];
      let got;
      try {
        const note = m.execute(i, Word.fromBytes(Uint8Array.from(Buffer.from(hexw, 'hex'))), i); got = [note, digest(m, note)];
        held += m.reductions.size; stale += [...m.reductions.keys()].filter((due) => due <= i).length;
      }
      catch (e) { got = [[EXC[e.constructor.name] ?? e.constructor.name, e.message], null]; raised++; }
      words++;
      if (pyJson(got) !== pyJson(want)) { first ??= `run ${r} (${run.unit}, ${run.strict ? 'strict' : 'lenient'}) word ${i}: py ${pyJson(want).slice(0, 200)} js ${pyJson(got).slice(0, 200)}`; break; }
    }
  }
  ok(first === null, `every recorded word gives the Python's note and state (${runs.length} runs, ${words} words, ${raised} raised): ${first}`);
  ok(held > 0 && stale === 0, `a reduction is kept until the word it is due at, no longer (${held} waiting after the words, ${stale} past theirs)`);
  ok(runs.length >= 100 && raised > 0 && raised < words, `the fixture holds runs that finish and runs that raise (${runs.length} runs, ${raised} raised)`);
  return t;
}

export function fenyklDevice() {
  const t = tester(), { ok } = t, moves = [];
  const d = new EngineSlots({ read: (a, n) => new Uint8Array(n), write() {} }, { slots: 1, irq: (s, level) => moves.push([s, level]) });
  const rd = (o) => d.read(ENGINE_BASE + o, 4), wr = (o, v) => d.write(ENGINE_BASE + o, v, 4), refused = (f) => { try { f(); return false; } catch (e) { return e instanceof RangeError; } };
  ok(refused(() => d.read(ENGINE_BASE + SLOT_SPAN, 4)) && refused(() => d.write(ENGINE_BASE + SLOT_SPAN, 0, 4)), 'a one-slot engine refuses the second slot');
  ok(!refused(() => new EngineSlots({}, {}).read(ENGINE_BASE + SLOT_SPAN + 0x200000, 4)), 'by default there are two');
  ok(rd(0x800008) === 0 && (wr(0x800000, 2), rd(0x800008) === 2) && (wr(0x800000, 0), rd(0x800008) === 0), 'the stop is answered in +0x800008 bit 1');
  wr(0x200000, 0x40a);
  ok(moves.length === 0, 'no line before the end');
  d.control(0, 0x42a);                                                       // (the end as a run sets it)
  ok(moves.join() === '0,1' && rd(0x200000) === 0x42a, `bits 5 and 10 raise the line: ${moves.join()}`);
  wr(0x200000, 0x40a);
  ok(moves.join() === '0,1' && rd(0x200000) === 0x42a, `a write without bit 5 keeps the end: ${moves.join()}`);
  wr(0x200000, 0x2a);
  ok(moves.join() === '0,1,0,0' && rd(0x200000) === 0x0a, `the finisher's write drops the line and the end: ${moves.join()}`);
  wr(0x200000, 0x40a); wr(0x800004, 1);
  ok(d.jobs[0].refused !== undefined && rd(0x200000) === 0x40a && moves.length === 2, `a refused run ends nothing: ${JSON.stringify(d.jobs[0])}, control ${rd(0x200000).toString(16)}, line ${moves.join()}`);
  // runs of a stand-in for the port, which writes a page with 16 bytes it does not know, a page it knows, or ends openly
  const run = Boot.prototype.run, AT = 0x2e000000, sent = [];
  const go = (strict, stop, gap) => {
    const e = new EngineSlots({ read: (a, n) => new Uint8Array(n), write() {}, dma: (a, b) => sent.push([a, b.length, b[0]]) }, { slots: 1, strict, irq: (s, level) => moves.push([s, level]) });
    e.program = () => ({ words: [] });
    Boot.prototype.run = function () {
      const b = Bytes.of(new Uint8Array(PAGE + 32).fill(7), this.source('job'));
      if (gap) b.known.fill(0, 256, 272);
      this.dram.write(AT, b);
      return { flow: { stop, steps: [] }, lapses: [], machine: {}, estimate: { us: 1 } };
    };
    sent.length = moves.length = 0;
    try { e.write(ENGINE_BASE + 0x200000, 0x400, 4); e.write(ENGINE_BASE + 0x800004, 1, 4); } finally { Boot.prototype.run = run; }
    return { j: e.jobs[0], end: e.read(ENGINE_BASE + 0x200000, 4) & 0x20, sent: sent.map(([a, n]) => `${a.toString(16)}+${n}`).join(), line: moves.join() };
  };
  const good = go(true, Stop.HALT, false), part = go(true, Stop.HALT, true), open = go(true, Stop.OPEN_END, false), loose = go(false, Stop.OPEN_END, true);
  ok(good.end && good.line === '0,1' && good.sent === 'ae000000+4096,ae001000+32' && good.j.wrote === PAGE + 32 && good.j.spans.join() === `0xae000000+${PAGE + 32}` && !good.j.refused, `a run with its output known: written, its end and its interrupt: ${JSON.stringify(good)}`);
  ok(!part.end && !part.line && !part.sent && part.j.wrote === 0 && part.j.unknownBytes === 16 && part.j.unknownSpans.join() === '0xae000100+16' && part.j.stop === Stop.HALT && /^16 bytes/.test(part.j.refused), `16 unknown bytes: no byte written, no end, no interrupt: ${JSON.stringify(part)}`);
  ok(!open.end && !open.line && !open.sent && open.j.wrote === 0 && open.j.refused === Stop.OPEN_END && open.j.stop === Stop.OPEN_END, `an end that is not known: the same: ${JSON.stringify(open)}`);
  ok(loose.end && loose.line === '0,1' && loose.sent === 'ae000000+256,ae000110+3824,ae001000+32' && loose.j.unknownBytes === 16 && loose.j.wrote === PAGE + 16, `not strict: what is known beside them is written: ${JSON.stringify(loose)}`);
  return t;
}

// ------------------------------------------------------------------------------------------------- E137's jobs

function binOf(name) {
  const dirs = [path.join(REPO, 'fw'), path.join(REPO, 'fw/old'), process.env.OM_FW_DIR].filter(Boolean);
  return dirs.map((d) => path.join(d, name)).find((f) => fs.existsSync(f)) ?? null;
}
const record = (pairs, n = 64) => { const b = new Uint8Array(n), v = new DataView(b.buffer); for (const [o, x, half] of pairs) { if (half) v.setUint16(o, x, true); else v.setUint32(o, x >>> 0, true); } return b; };
const fill = (n, f) => Uint8Array.from({ length: n }, (_, i) => f(i));

export async function fenyklJobs() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ model: 'E137', tokens: ['wait:100'] });
  for (const r of s.run()) if (!r.ok) throw new Error(`E137 session: ${r.token} ${r.error}`);
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const bin = binOf(MODEL_INFO.bin);
  if (!bin) throw new Error(`${MODEL_INFO.bin} not in fw/, fw/old/ or $OM_FW_DIR (BLOBS.md)`);
  const { DspJobs } = await import('../host/dspjob.mjs');
  const d = await DspJobs.open(s, { bin: new Uint8Array(fs.readFileSync(bin)), trace: true });
  // job 8 (the hardware copy): +8 source, +12 destination, +16 length
  for (const n of [4096, 65536]) {
    const src = fill(n, (i) => (i * 7 + 3) & 255), dst = 0xae100000;
    d.put(0xae000000, src); d.put(dst, new Uint8Array(n));
    const r = d.run(8, record([[8, 0xae000000], [12, dst], [16, n]]));
    ok(r.status & 1 && r.jobs.length === 1 && r.jobs[0].stop === 'halt' && Buffer.compare(Buffer.from(d.get(dst, n)), Buffer.from(src)) === 0,
      `job 8 copies ${n} bytes through its wrapper, setter, status and finisher (${JSON.stringify(r.jobs[0]?.stop)}, wrote ${r.jobs[0]?.wrote})`);
  }
  // job 6 mode 1: +8 a (also the output), +12 b, +16 the weight c, +20 width, +22 height, +24 mode
  // out = a + (b - a) * c / 128 rounded (c drawn from 0..127; above 128 the output wraps and is left unchecked)
  let seed = 1; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) >>> 24;
  const W = 256, H = 64, N = W * H, a = fill(N, rnd), b = fill(N, rnd), c = fill(N, () => rnd() >> 1);
  d.put(0xae010000, a); d.put(0xae020000, b); d.put(0xae030000, c);
  const r6 = d.run(6, record([[8, 0xae010000], [12, 0xae020000], [16, 0xae030000], [20, W, true], [22, H, true], [24, 1, true]]));
  const out = d.get(0xae010000, N); let off = 0, exact = 0;
  for (let i = 0; i < N; i++) { const e = Math.floor(a[i] + ((b[i] - a[i]) * c[i]) / 128 + 0.5); if (Math.abs(out[i] - e) > 1) off++; else if (out[i] === e) exact++; }
  ok(r6.jobs[0]?.stop === 'halt' && r6.jobs[0].wrote === N && off === 0 && exact > 0.9 * N,
    `job 6 mode 1 blends a toward b by c / 128 per pixel, within 1 (${off} off, ${exact} exact, wrote ${r6.jobs[0]?.wrote})`);
  // job 1 on its setter's own window halts at once, timed
  const r1 = d.run(1, record([]));
  ok(r1.jobs[0]?.stop === 'halt' && r1.jobs[0].us > 0, `job 1 halts with a time (${r1.jobs[0]?.stop}, ${r1.jobs[0]?.us} us)`);
  // what the model does not cover yet, as it is now
  d.put(0xae200000, fill(0x400000, (i) => i & 255));
  const r10 = d.run(10, record([[8, 0xae200000], [12, 0xae601000]]));
  ok(r10.jobs[0]?.stop === 'halt' && r10.jobs[0].unknownBytes > 0 && r10.jobs[0].wrote === 0 && /are not known/.test(r10.jobs[0].refused) && r10.jobs[0].trace?.some((l) => l.includes('s0 0x49 has no lane rule')),
    `job 10 halts with its output unknown, so it is refused: s0 head 0x49 has no lane rule (${r10.jobs[0]?.refused})`);
  const r4 = d.run(4, record([[8, 0xa8000000], [12, 0xa8000000 + 17125376], [16, 0xab000000], [20, 0xab000000 + 15052800], [24, 0xab000000 + 18816000],
    [28, 0xad000000], [32, 4736, true], [34, 4736, true], [36, 3616, true], [38, 4480, true], [40, 2240, true], [42, 4480, true], [44, 3360, true]]));
  ok(/^UnknownSemantics: .*stream/.test(r4.jobs[0]?.refused ?? ''), `job 4 is refused at its stream transfers (${r4.jobs[0]?.refused?.slice(0, 120)})`);
  // the status is the engine's end: 1 for each job that ended, 0 for the two refused, whose finisher is not called
  ok(r6.status === 1 && r1.status === 1 && r10.status === 0 && r4.status === 0, `the status by job: 6 and 1 ended (${[r6, r1].map((r) => r.status)}), 10 and 4 did not (${[r10, r4].map((r) => r.status)})`);
  s.close();
  return t;
}

// ------------------------------------------------------------------------------------------------- the one-slot engine's copy

export async function fenyklCopy() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ model: process.env.OM_EMU_MODEL, tokens: ['wait:100'] });
  for (const r of s.run()) if (!r.ok) throw new Error(`session: ${r.token} ${r.error}`);
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs'), { runtime, disasm } = await import('../src/lab/hle.mjs');
  const E = MODEL_INFO.engine, bin = binOf(MODEL_INFO.bin), h = (x) => `0x${(x >>> 0).toString(16)}`;
  if (!E?.handler) throw new Error(`${MODEL}: no one-slot engine in src/fw/models.mjs`);
  if (!bin) throw new Error(`${MODEL_INFO.bin} not in fw/, fw/old/ or $OM_FW_DIR (BLOBS.md)`);
  const { DspJobs } = await import('../host/dspjob.mjs');
  const { findBytes, le32, imageBase } = await import('../src/fw/facts-scan.mjs'), u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  const lab = s.player.session.lab, img = lab.image, base = imageBase(img).base;
  // the attach: `mov H,a2; mov 106,d0; mov 4,d1; mov a2,a0; call`
  const at = findBytes(img, [0xfc, 0xde, null, null, null, null, 0x80, E.irq, 0x85, 0x04, 0x98]);
  ok(at.length === 1 && u32(img, at[0] + 2) === runtime(E.handler), `${MODEL}: IRQ ${E.irq} is attached at level 4 to ${at.map((o) => h(disasm(u32(img, o + 2))))}, want ${h(E.handler)}`);
  // each resident program: the live table's setter for its job writes its address to 0x9d200010 within the function
  for (const [id, dram] of Object.entries(E.programs)) {
    const o = lab.sim.u32(E.setters + 4 * (id - 1)) - base, word = findBytes(img.subarray(o, o + 0x200), [0xfc, 0xcc, ...le32(dram), 0xfc, 0x81, 0x10, 0x00, 0x20, 0x9d]);
    ok(word.length === 1, `${MODEL}: program ${id}'s setter ${h(0x50000000 + o)} writes ${h(dram)}: ${word.length} places`);
  }
  const d = await DspJobs.open(s, { bin: new Uint8Array(fs.readFileSync(bin)), trace: true }), intc = lab.sim.m.devices.intc;
  const N = 0x10000, SRC = 0xae000000, DST = 0xae100000, src = fill(N, (i) => (i * 7 + (i >> 8) * 3 + 3) & 255), blank = fill(N + 64, () => 0xEE);
  const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  const copy = (dst, n = N) => { d.put(SRC, src); d.put(DST, blank); return d.run(15, record([[8, SRC], [12, dst], [16, n]])); };
  const r = copy(DST), j = r.jobs[0];
  ok(r.jobs.length === 1 && j.stop === 'halt' && j.program === E.programs[16], `${MODEL}: program 16 at ${h(j?.program ?? 0)} runs to its end: ${j?.stop} ${j?.refused ?? ''}`);
  ok(same(d.get(DST, N), src) && same(d.get(DST + N, 64), blank.subarray(0, 64)) && j.wrote === N, `${MODEL}: 64 KiB copied and nothing past them (wrote ${j?.wrote})`);
  ok(r.handled === 1 && r.ended === 1 && r.line === 0 && intc.line[E.irq] === 0 && intc.level[0][E.irq] === 16, `${MODEL}: IRQ ${E.irq} raised at the end and taken, its line dropped by the handler: raised ${r.ended}, handled ${r.handled}, line ${r.line}, level word ${intc.level[0][E.irq]}`);
  d.direct = true;
  const c = copy(DST);
  ok(c.status === 1 && r.status === 0 && c.handled === 1 && c.ended === 1 && c.line === 0 && c.jobs[0]?.wrote === N && same(d.get(DST, N), src), `${MODEL}: the setter, the start and the handler called directly: status ${c.status} before the handler (${r.status} after the interrupt), handled ${c.handled}, wrote ${c.jobs[0]?.wrote}`);
  d.direct = false;
  const u = copy(DST + 5);
  ok(u.jobs.length === 1 && u.jobs[0].refused && /whether the job ends is not known/.test(u.jobs[0].stop ?? u.jobs[0].refused), `${MODEL}: an unaligned destination: the program's end is not known to the port: ${u.jobs.map((x) => `${x.stop} ${x.refused}`).join(' | ')}`);
  ok(u.jobs[0]?.refused && !u.jobs[0].wrote && !u.ended && !u.handled && u.status === 0, `${MODEL}: so it writes nothing and gives no interrupt: ${u.jobs[0]?.refused}, wrote ${u.jobs[0]?.wrote}, raised ${u.ended}, handled ${u.handled}, status ${u.status}`);
  ok(same(d.get(DST + 5, 11), src.subarray(0, 11)) && same(d.get(DST, 5), blank.subarray(0, 5)) && same(d.get(DST + N, 5), src.subarray(N - 5)) && same(d.get(DST + 5 + N, 32), blank.subarray(0, 32)), `${MODEL}: the ends outside whole 16-byte lines are the wrapper's own`);
  // controls
  const z = copy(DST, 0);
  ok(same(d.get(DST, N), blank.subarray(0, N)), `${MODEL}: control: length 0 writes nothing (${z.jobs[0]?.stop ?? z.jobs[0]?.refused})`);
  d.put(E.programs[16], new Uint8Array(0x2000));
  const e = copy(DST);
  ok(e.jobs[0]?.refused !== undefined && !e.handled && e.status === 0 && same(d.get(DST, N), blank.subarray(0, N)), `${MODEL}: control: no program at its address: refused, no interrupt, nothing written: ${e.jobs[0]?.refused?.slice(0, 120)}, raised ${e.ended}, handled ${e.handled}, status ${e.status}`);
  s.close();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--jobs', '--copy']);
  const rs = [['the port on fenykl\'s recorded words', fenyklWordUnits()], ['the engine device\'s slots, stop and interrupt line', fenyklDevice()]];
  if (process.argv.includes('--jobs')) rs.push(['E137\'s image engine jobs through the firmware', await fenyklJobs()]);
  if (process.argv.includes('--copy')) rs.push([`${process.env.OM_EMU_MODEL}'s image engine copy through the firmware`, await fenyklCopy()]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
