// The image engine's emulator (src/dev/fenykl/, a port of atx's fenykl, MIT) and the E-M5 III's own jobs on it.
//
// fenyklWordUnits (firmware-free): the recorded runs of test/fixtures/fenykl_words.json, random words that
// fenykl's own Python Machine.execute ran (tools/fenykl/fixture.py), replayed on the port from the same registers and
// memory: each word's note (or the exception it raised) and the digest of the registers, the memory and the lapses
// after it must be the Python's. The whole differential (his test suite's 7,748 calls and any number of random words)
// is tools/fenykl/README.md's, run against a fenykl checkout.
//
// --jobs (E137, the .BIN in fw/ or fw/old/ or $OM_FW_DIR): the jobs run through the firmware's own wrapper, setter,
// status, finisher and stop (host/dspjob.mjs), the programs read from the .BIN: job 8 copies 4 KiB and 64 KiB, job 6's
// mode 1 blends two images by a per-pixel weight, job 1 halts with its timing; and what the model does not cover yet
// is held as it is, so a change shows: job 10's output bytes unknown (s0 head 0x49 has no lane rule), job 4 refused
// (the stream engine's grammar lost on its transfers).
//   node emu/test/test_fenykl.mjs [--jobs]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Word, Bytes } from '../src/dev/fenykl/core.mjs';
import { Machine, Sv, Vec, Kept } from '../src/dev/fenykl/machine.mjs';
import { Boot } from '../src/dev/fenykl/emu.mjs';
import { Engine } from '../src/dev/fenykl/stream.mjs';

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
  let words = 0, raised = 0, first = null;
  for (const [r, run] of runs.entries()) {
    const m = new Machine(new Boot(), null, new Engine());
    restore(m, run.regs, run.boot);
    m.strict = run.strict;
    for (const [i, hexw] of run.words.entries()) {
      const want = run.after[i];
      let got;
      try { const note = m.execute(i, Word.fromBytes(Uint8Array.from(Buffer.from(hexw, 'hex'))), i); got = [note, digest(m, note)]; }
      catch (e) { got = [[EXC[e.constructor.name] ?? e.constructor.name, e.message], null]; raised++; }
      words++;
      if (pyJson(got) !== pyJson(want)) { first ??= `run ${r} (${run.unit}, ${run.strict ? 'strict' : 'lenient'}) word ${i}: py ${pyJson(want).slice(0, 200)} js ${pyJson(got).slice(0, 200)}`; break; }
    }
  }
  ok(first === null, `every recorded word gives the Python's note and state (${runs.length} runs, ${words} words, ${raised} raised): ${first}`);
  ok(runs.length >= 100 && raised > 0 && raised < words, `the fixture holds runs that finish and runs that raise (${runs.length} runs, ${raised} raised)`);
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
  ok(r10.jobs[0]?.stop === 'halt' && r10.jobs[0].unknownBytes > 0 && r10.jobs[0].wrote === 0 && r10.jobs[0].trace?.some((l) => l.includes('s0 0x49 has no lane rule')),
    `job 10 halts with its output unknown: s0 head 0x49 has no lane rule (${r10.jobs[0]?.unknownBytes} bytes unknown)`);
  const r4 = d.run(4, record([[8, 0xa8000000], [12, 0xa8000000 + 17125376], [16, 0xab000000], [20, 0xab000000 + 15052800], [24, 0xab000000 + 18816000],
    [28, 0xad000000], [32, 4736, true], [34, 4736, true], [36, 3616, true], [38, 4480, true], [40, 2240, true], [42, 4480, true], [44, 3360, true]]));
  ok(/^UnknownSemantics: .*stream/.test(r4.jobs[0]?.refused ?? ''), `job 4 is refused at its stream transfers (${r4.jobs[0]?.refused?.slice(0, 120)})`);
  s.close();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rs = [['the port on fenykl\'s recorded words', fenyklWordUnits()]];
  if (process.argv.includes('--jobs')) rs.push(['E137\'s image engine jobs through the firmware', await fenyklJobs()]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
