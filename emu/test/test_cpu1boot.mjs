// CPU 1's start up to its command loop (src/fw/facts-cores.mjs cpu1Boot; docs/hle-gaps/4.6.md 4.6.39), firmware-optional:
//   units   a synthetic block in E144's forms: every place, and one edit per form that must be refused by name;
//           which CPU's wait on the reset head's release word a 1 ends (src/lab/cpu1.mjs releaseBy1)
//   bodies  every model whose block is unpacked at its romPath, used only when its length and sha256 are its MODELS
//           rom_len and rom_sha256: which ones the rule reads and which it refuses, and where (READS, REFUSES), and on
//           E137, E144 and E148 the places as read by hand (KNOWN). A body without its block is named, not counted
//   node emu/test/test_cpu1boot.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { kernelCpus } from '../src/fw/facts-ui.mjs';
import { coreStarts, cpu1Boot } from '../src/fw/facts-cores.mjs';
import { releaseBy1 } from '../src/lab/cpu1.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { expandImage } from '../src/fw/expand.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const BASE = 0x60021020, SIZE = 0x10000;

export function cpu1BootUnits() {
  const bad = [], F = 0x50000000;
  let checks = 0;
  const ok = (c, msg) => { checks++; if (!c) bad.push(msg); };
  const w32 = (g, o, v) => { for (let i = 0; i < 4; i++) g[o + i] = v >>> 8 * i & 0xff; };
  const ins = (g, o, op, v) => { g.set(op, o); w32(g, o + op.length, v); return o + op.length + 4; };
  const call = (g, o, to, tail = [0x00, 0x00]) => { g[o] = 0xdd; w32(g, o + 1, to - o); g.set(tail, o + 5); return o + 7; };
  const near = (g, o, to) => { g.set([0xcd, to - o & 0xff, to - o >> 8 & 0xff, 0x00, 0x04], o); return o + 5; };
  const MAGIC = 0x77777777, run = (o) => BASE + o;
  const E = 0x1000, INIT = 0x1200, BOOT = 0x1280, PUTS = 0x500, LOG = 0x580, UART = 0x480, FILL = 0x540, ACT = 0x600, SET = 0x3000, HEAD = 0x2100, CONN0 = 0x2800, NAP = 0x700, CONTEST = 0x3800;
  const CALLS = [0x3400, 0x3480, 0x3500], NAMES = { CPUCONN1: 0x4000, CPUSW1: 0x4010, CPUCONN0: 0x4020, CPUSW0: 0x4030, T_DTQ0_0: 0x4050, T_DTQ1_0: 0x4060, T_DTQ2_0: 0x4070 };
  const HALT = [0x80, 0x08, 0x03, 0x40, 0x80, 0xcb, 0xcb, 0xcb, 0xcb, 0xcb];
  const made = (edit) => {
    const g = new Uint8Array(SIZE).fill(0xff);
    ins(g, 0xb6, [0xfc, 0xdc], 0x600210f9); g.set([0xf0, 0xf4], 0xbc);
    for (const [n, o] of Object.entries(NAMES)) g.set([...n].map((c) => c.charCodeAt(0)).concat(0), o);
    g.set([0xfa, 0x1e, 0x08, 0x04], E + 0x10);
    ins(g, E + 0x40, [0xfc, 0xdc], run(INIT)); g.set([0xf0, 0xf4], E + 0x46);
    // init: add -4,sp; mov MARK,a0; call the string function (a character: movbu (a2),d0; call); mov MARK,a0; call the
    // log; mov FROM,d0; mov TO,d1; call the fill
    g.set([0xf8, 0xfe, 0xfc], INIT);
    call(g, ins(g, INIT + 3, [0xfc, 0xdc], run(0x4040)), PUTS);
    g.set([0xf0, 0x42], PUTS + 0x10); call(g, PUTS + 0x12, UART);
    let o = near(g, ins(g, INIT + 0x10, [0xfc, 0xdc], run(0x4040)), LOG);
    o = ins(g, ins(g, o, [0xfc, 0xcc], 0x62000000), [0xfc, 0xcd], 0x62001000);
    near(g, o, FILL);
    // BOOT_CPU1: its head, the ready words' setter with 0, the three starts (the first with its name before the call)
    g.set([0xcf, 0x20, 0xf8, 0xfe, 0xfc], BOOT);
    o = near(g, ins(g, BOOT + 5, [0xfc, 0xdc], run(0x4040)), LOG);
    g[o++] = 0x00;
    o = call(g, o, SET);
    const start = (at, word, name, before = false) => {
      let q = ins(g, at, [0xfc, 0xac], word);
      if (before) q = ins(g, q, [0xfc, 0xde], run(name));
      g[q++] = 0x18;
      q = call(g, q, ACT);
      return before || name === null ? q : ins(g, q, [0xfc, 0xdc], run(name));
    };
    o = start(o, 0x60025000, NAMES.CPUCONN1, true);
    o = start(o, 0x60025002, NAMES.CPUSW1);
    start(o, 0x60025010, null);
    start(start(CONN0, 0x60025100, NAMES.CPUCONN0), 0x60025102, NAMES.CPUSW0);
    // each CPUCALL task: its head, a call, its queue's name
    CALLS.forEach((c, n) => {
      g.set([0xcf, 0xa0, 0xf8, 0xfe, 0xf8, 0x00, 0x85, 0x21, 0x90, 0x00], c);
      ins(g, near(g, c + 10, ACT), [0xfc, 0xdc], run(NAMES[`T_DTQ${n}_0`]));
    });
    for (const c of [CONTEST, CONTEST + 10]) { g.set([0xf8, 0xfe, 0xfc], c); near(g, c + 3, NAP); g.set([0xca, 0xfb], c + 8); }
    // the setter: 0 to its first arm, 1 to its second, anything else to its end; another function's store past it
    g.set([0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x01, 0xc8, 0x12, 0xca, 0x1c], SET);
    o = ins(g, ins(g, SET + 10, [0xfc, 0xcc], MAGIC), [0xfc, 0x81], 0x8ff00048);
    g.set([0xca, 0x0e], o);
    o = ins(g, ins(g, o + 2, [0xfc, 0xcc], MAGIC), [0xfc, 0x81], 0xa2598800);
    g.set([0xde, 0x00, 0x00], o);
    ins(g, ins(g, o + 3, [0xfc, 0xcc], MAGIC), [0xfc, 0x81], 0xa2598804);
    // the command loop: its own sleep before its head, the call with 1, the pass's load, test and sleep
    g.set(HALT, HEAD - 0x34);
    g.set([0x80, 0x01], HEAD);
    call(g, HEAD + 2, SET);
    o = ins(g, HEAD + 0x100, [0xfc, 0xa4], 0x8ff00080);
    g.set([0xa0, 0x00, 0xc8, 0x0f, ...HALT], o);
    edit?.(g);
    return g;
  };
  const read = (edit, cpus = 3) => { try { return cpu1Boot(made(edit), [{ cpu: 1, offset: E }], cpus); } catch (e) { return e.message; } };
  const want = { cache_control: F + E + 0x10, init: F + INIT, clear: F + FILL, cleared: [0x62000000, 0x62001000], uart: F + UART, boot: F + BOOT,
    tasks: [0x60025000, 0x60025002, 0x60025010], link: [0x60025100, 0x60025102], call_tasks: CALLS.map((c) => F + c), contest: [F + CONTEST, F + CONTEST + 10], ready: 0x8ff00048, idle: 0xa2598800,
    loop: F + HEAD + 9, pass: F + HEAD + 0x100, halts: [F + HEAD - 0x2f, F + HEAD + 0x10f] };
  const r = read();
  ok(JSON.stringify(r) === JSON.stringify(want), `cpu1Boot: ${JSON.stringify(r)}, want ${JSON.stringify(want)}`);
  for (const [what, edit, says, cpus] of [
    ['no cache-control store', (g) => g.fill(0xff, E + 0x10, E + 0x14), /cache-control store: 0 places/],
    ['no jump', (g) => { g[E + 0x47] = 0; }, /entry's jump: 0 places/],
    ['no fill', (g) => { g[INIT + 0x1b] = 0; }, /init's fill: 0 places/],
    ['no mark at init\'s head', (g) => { g[INIT + 3] = 0; }, /does not open with its mark/],
    ['a string function of two', (g) => { g.set([0xf0, 0x42], PUTS + 0x1a); call(g, PUTS + 0x1c, LOG); }, /2 calls with a character/],
    ['BOOT_CPU1 without its mark', (g) => { g[BOOT + 11] = 0xff; }, /BOOT_CPU1: 0 places/],
    ['another first name', (g) => { g[NAMES.CPUCONN1 + 7] = 0x32; }, /starts .* CPUCONN2/],
    ['no start of CPUSW0', (g) => { g[NAMES.CPUSW0] = 0x58; }, /the start of CPUSW0: 0 places/],
    ['a CPUCALL task less', (g) => { g[CALLS[2]] = 0; }, /2 CPUCALL tasks/],
    ['4 kernel CPUs', null, /the kernel has 4 CPUs/, 4],
    ['CPU 1\'s CPUCALL task with another\'s queue', (g) => { g[NAMES.T_DTQ1_0 + 5] = 0x32; }, /CPU 1's CPUCALL task \(T_DTQ1_0\): 0 places/],
    ['two CPUCALL tasks of one queue', (g) => { w32(g, CALLS[2] + 17, run(NAMES.T_DTQ1_0)); }, /CPU 1's CPUCALL task \(T_DTQ1_0\): 2 places/],
    ['one contest task', (g) => { g[CONTEST + 10] = 0; }, /the contest tasks: 0x50003800, want two/],
    ['a third contest task', (g) => { g.copyWithin(CONTEST + 0x40, CONTEST, CONTEST + 10); }, /the contest tasks: .*, want two/],
    ['contest tasks of two calls', (g) => { near(g, CONTEST + 13, ACT); }, /want two of one call/],
    ['no dispatcher', (g) => { g.copyWithin(SET, SET + 10, SET + 0x27); }, /not the function that sets one word for 0 and one for 1/],
    ['swapped arguments', (g) => { g[SET + 1] = 1; g[SET + 5] = 0; }, /not the function that sets one word/],
    ['swapped branches', (g) => { g[SET + 3] = 0x16; g[SET + 7] = 0x04; }, /not the function that sets one word/],
    ['one arm without its store', (g) => { g[SET + 13] = 0xff; }, /not the function that sets one word/],
    ['one word for both', (g) => { w32(g, SET + 0x20, 0x8ff00048); }, /not two words/],
    ['a ready word off its boundary', (g) => { w32(g, SET + 0x20, 0xa2598802); }, /not two words/],
    ['an empty fill', (g) => { w32(g, INIT + 0x23, 0x62000000); }, /init's fill 0x62000000..0x62000000: not a range/],
    ['a reversed fill', (g) => { w32(g, INIT + 0x23, 0x61fff000); }, /init's fill .*: not a range/],
    ['a fill over the image', (g) => { w32(g, INIT + 0x1d, BASE + 0x100); }, /init's fill .*: not a range/],
    ['a fill call out of the image', (g) => { near(g, INIT + 0x27, -0x100); }, /init's fill: 0 places/],
    ['a jump out of the image', (g) => { w32(g, E + 0x42, BASE + SIZE); }, /jump goes out of the image/],
    ['a character call out of the image', (g) => { call(g, PUTS + 0x12, SIZE + 0x100); }, /0 calls with a character/],
    ['a start\'s call out of the image', (g) => { call(g, CONN0 + 7, SIZE); }, /the start of CPUCONN0: 0 places/],
    ['two id words the same', (g) => { w32(g, CONN0 + 2, 0x60025000); }, /the id words .*: not five/],
    ['an id word out of the image', (g) => { w32(g, CONN0 + 2, 0x62000000); }, /the id words .*: not five/],
    ['two command loops', (g) => { g.set([0x80, 0x01], 0x2700); call(g, 0x2702, SET); }, /the command loop: 2 places/],
    ['no pass', (g) => { g[HEAD + 0x106] = 0; }, /pass: 0 places/],
    ['one sleep', (g) => { g[HEAD - 0x34] = 0; }, /1 sleeps/],
    ['its own sleep elsewhere', (g) => { g.fill(0xff, HEAD - 0x34, HEAD - 0x2a); g.set(HALT, HEAD - 0x40); }, /2 sleeps .*, want one before its head/]]) {
    const e = read(edit, cpus);
    ok(typeof e === 'string' && says.test(e), `cpu1Boot control ${what}: ${typeof e === 'string' ? e : 'not refused'}`);
  }
  let none = null;
  try { cpu1Boot(made(), undefined, 3); } catch (e) { none = e.message; }
  ok(/no CPU 1 entry/.test(none ?? ''), `cpu1Boot without the entries: ${none}`);
  // the release word for a CPU, by its own row of coreRelease's waits (src/lab/cpu1.mjs releaseBy1)
  const waits = (...rows) => ({ word: 0xa26276a4, stores: [], waits: rows.map(([cpu, until]) => ({ cpu, until })) });
  const by1 = (r, cpu) => { try { return releaseBy1(r, cpu); } catch (e) { return e.message; } };
  ok(by1(waits([1, 'nonzero'], [2, 'nonzero']), 1) === 0xa26276a4, 'an entry that waits until the word is not 0 is released by a 1');
  ok(by1(waits([1, 'zero'], [2, 'nonzero']), 2) === 0xa26276a4, "by the CPU's own row, not the first");
  ok(by1(waits(), 1) === null && by1(waits([2, 'zero']), 1) === null, "an entry that does not read the word, whatever another CPU's waits for: none is set");
  ok(/H-CPU1ALONE: CPU 1's entry waits on 0xa26276a4 until it is 0/i.test(by1(waits([1, 'zero']), 1)), `an entry that waits until it is 0 is refused: ${by1(waits([1, 'zero']), 1)}`);
  ok(/H-CPU1ALONE/.test(by1(waits([1, undefined]), 1)), 'and so is a wait of no known kind');
  return { checks, bad };
}

// cpu1Boot's places as read by hand: from each block's disassembly (D; the lab ran on E137's before
// the rule): BOOT_CPU1, the UART's character function, the fill, CPUCALL0..2, the id words of BOOT_CPU1's
// starts and of CPU 0's link tasks, the command loop's word and its pass
const KNOWN = {
  E137: [0x50006493, 0x50000416, 0x50000466, [0x50036874, 0x500368f7, 0x5003697a], [0x6004114e, 0x60041150, 0x60041120], [0x60040c22, 0x60040c24], 0xa2566000, 0x50036f01],
  E144: [0x50007238, 0x50000409, 0x5000044d, [0x500358c9, 0x5003594c, 0x500359cf], [0x60041a1a, 0x60041a1c, 0x600419e8], [0x6004145c, 0x6004145e], 0xa2598800, 0x50037687],
  E148: [0x50007738, 0x50000409, 0x5000044d, [0x500358e9, 0x5003596c, 0x500359ef], [0x60041a34, 0x60041a36, 0x60041a02], [0x60041476, 0x60041478], 0xa25e6d80, 0x500376ad],
};
// the other bodies it reads, whose CPU 1 was never run (--cpu1 native refuses them by name), and the ones it refuses
const READS = ['E137', 'E144', 'E148', 'E139', 'E134', 'E125', 'E145', 'E133', 'E130', 'E129', 'E132'];
const REFUSES = { E143: 0, E146: 0, E147: 0, E142: 0, E140: 0, E118: 2, E122: 2, E120: 2 };      // the fills in its init
export function cpu1BootBodies() {
  const bad = [], missing = [], not_run = [];
  let checks = 0, reads = 0;
  const ok = (c, msg) => { checks++; if (!c) bad.push(msg); };
  ok(JSON.stringify([...READS, ...Object.keys(REFUSES)].sort()) === JSON.stringify(Object.keys(MODELS).sort()), 'READS and REFUSES name every model once');
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(REPO, romPath(m));
    if (!fs.existsSync(file)) { missing.push(code); not_run.push([`CPU 1's start by rule on ${code}`, 'its main block is not unpacked']); continue; }
    const raw = new Uint8Array(fs.readFileSync(file)), sha = createHash('sha256').update(raw).digest('hex');
    ok(raw.length === m.rom_len && sha === m.rom_sha256, `${code}: ${file} is not its MODELS block (length ${raw.length}, sha256 ${sha.slice(0, 12)}...)`);
    if (raw.length !== m.rom_len || sha !== m.rom_sha256) continue;
    const img = expandImage(raw, { base: m.image_base, preload: [] });
    let r;
    try { const cpus = kernelCpus(img); r = cpu1Boot(img, coreStarts(img, cpus), cpus); } catch (e) { r = e.message; }
    if (code in REFUSES) ok(typeof r === 'string' && r.startsWith(`cpu1Boot: init's fill: ${REFUSES[code]} places`), `${code}: ${JSON.stringify(r)}, want a refusal for ${REFUSES[code]} fills`);
    else { ok(typeof r === 'object', `${code}: ${JSON.stringify(r)}, want its places`); reads += typeof r === 'object'; }
    const want = KNOWN[code];
    if (!want) continue;
    const got = typeof r === 'object' ? [r.boot, r.uart, r.clear, r.call_tasks, r.tasks, r.link, r.idle, r.pass] : r;
    ok(JSON.stringify(got) === JSON.stringify(want), `${code}: cpu1Boot ${JSON.stringify(got)}, known ${JSON.stringify(want)}`);
  }
  return { checks, bad, missing, not_run, reads };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = cpu1BootUnits(), b = cpu1BootBodies();
  for (const m of [...u.bad, ...b.bad]) console.log(`FAIL ${m}`);
  console.log(`cpu1boot: units ${u.checks - u.bad.length}/${u.checks}, bodies ${b.checks - b.bad.length}/${b.checks}, read on ${b.reads}${b.missing.length ? `, no block here: ${b.missing.join(', ')}` : ''}`);
  process.exit(u.bad.length || b.bad.length ? 1 : 0);
}
