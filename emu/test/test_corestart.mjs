// The other cores' reset entries and the head's release word (src/fw/facts-cores.mjs coreStarts, coreRelease; docs/om1-cores-
// spec.md 3.1 step 4), firmware-optional:
//   units  synthetic blocks (base 0x60021020, the reset jump at 0xb6) in the form the heads use (mov imm32,a0; mov
//          imm32,a1; mov a0,(a1)): E143's three, other register pairs, an entry in the uncached view, two against the
//          kernel's 3 CPUs and against 4, none (undefined); the controls, each leaving CPU 2 unread: the store to
//          (abs32) (the form first guessed, which no body has), the loads in the other order, one register for both, a
//          store of another register, a byte store, a fourth register, a register not word-aligned; the same value
//          twice (one row); refused: two values for one register, an entry outside the image, a store past the reset
//          head, none against 3 CPUs, CPUs 1 and 3 without 2; with kernelCpus on synthetic kernel-entry stubs;
//          coreRelease: the word, its second store, the entries that spin on it and until when (not without the
//          branch back, refused where one entry waits both ways), and
//          null without the store before or the one after
//   bodies each body's main block, read only: every model of src/fw/models.mjs whose block is unpacked at its romPath,
//          and the blocks OM_CORESTART_BLOCKS names (CODE=PATH,...); a block is used only when its length and sha256
//          are its MODELS rom_len and rom_sha256. The rules' answer against values known without them on E143, E146,
//          E147, E137, E144, E148 and E118 (KNOWN; E118's CPU 2 waits until the word is 0, the others until it is not), and on every body the count of the kernel's CPUs less one
//   node emu/test/test_corestart.mjs
//   OM_CORESTART_BLOCKS=E137=/path/block0.bin,E148=... node emu/test/test_corestart.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { kernelCpus } from '../src/fw/facts-ui.mjs';
import { coreStarts, coreRelease, CORE_START } from '../src/fw/facts-cores.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { expandImage } from '../src/fw/expand.mjs';
import { notRun } from './testrun.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const BASE = 0x60021020, SIZE = 0x10000;
const hx = (v) => `0x${(v >>> 0).toString(16)}`;
const offs = (r) => (Array.isArray(r) ? r.map((x) => `${x.cpu}:${hx(0x50000000 + x.offset)}`).join(',') : String(r));

export function coreStartUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, msg) => { checks++; if (!c) bad.push(msg); };
  const w32 = (g, o, v) => { g[o] = v & 0xff; g[o + 1] = v >>> 8 & 0xff; g[o + 2] = v >>> 16 & 0xff; g[o + 3] = v >>> 24; };
  const block = () => {
    const g = new Uint8Array(SIZE).fill(0xff);
    g[0xb6] = 0xfc; g[0xb7] = 0xdc; w32(g, 0xb8, 0x600210f9); g[0xbc] = 0xf0; g[0xbd] = 0xf4;   // mov imm32,a0; jmp (a0)
    return g;
  };
  // mov imm32,Am; mov imm32,An; mov Am,(An) at o (14 bytes); store: the third instruction's second byte
  const triple = (g, o, value, word, { m = 0, n = 1, store = null } = {}) => {
    g[o] = 0xfc; g[o + 1] = 0xdc | m; w32(g, o + 2, value);
    g[o + 6] = 0xfc; g[o + 7] = 0xdc | n; w32(g, o + 8, word);
    g[o + 12] = 0xf0; g[o + 13] = store ?? (0x10 | m << 2 | n);
  };
  const storeAbs = (g, o, word, m = 0) => { g[o] = 0xfc; g[o + 1] = 0x81 | m << 2; w32(g, o + 2, word); };   // mov Dm,(abs32)
  // mov (abs32),d0; cmp 0,d0; beq or bne back to the load
  const spinOn = (g, o, word, bcc = 0xc8) => { g[o] = 0xfc; g[o + 1] = 0xa4; w32(g, o + 2, word); g.set([0xa0, 0x00, bcc, 0xf8], o + 6); };
  const E143 = [0x60029b9c, 0x60029f21, 0x6002a2ad];
  const e143 = (g) => E143.forEach((v, i) => triple(g, 0x282 + 16 * i, v, CORE_START + 4 * i));
  const run = (g, cpus) => { try { return coreStarts(g, cpus); } catch (e) { return e.message; } };

  ok(run(block(), null) === undefined, 'coreStarts: a block without the stores gives undefined');
  let g = block(); e143(g);
  let r = run(g, 4);
  ok(offs(r) === '1:0x50008b7c,2:0x50008f01,3:0x5000928d', `coreStarts: E143's three stores give ${offs(r)}`);
  ok(Array.isArray(r) && r[0].at === 0x50000282 && r[0].word === CORE_START && r[0].entry === 0x60029b9c && r[2].word === 0x98d00148,
    `coreStarts: CPU 1's row ${JSON.stringify(r?.[0])}`);
  ok(/want 2/.test(run(g, 3)), `coreStarts: three stores against 3 kernel CPUs are refused (${run(g, 3)})`);
  g = block();
  triple(g, 0x300, 0x60029b9c, CORE_START, { m: 2, n: 3 }); triple(g, 0x320, 0xa0029f21, CORE_START + 4, { m: 1, n: 0 });
  r = run(g, 3);
  ok(offs(r) === '1:0x50008b7c,2:0x50008f01', `coreStarts: a2 / a3 and a1 / a0 with an uncached entry give ${offs(r)}`);
  ok(/want 3/.test(run(g, 4)), 'coreStarts: two stores against 4 kernel CPUs are refused');
  // controls: each leaves CPU 2 unread, so only CPU 1's row stays
  const control = (what, edit) => {
    const c = block();
    triple(c, 0x300, 0x60029b9c, CORE_START);
    edit(c);
    const x = run(c, null);
    ok(offs(x) === '1:0x50008b7c', `coreStarts control ${what}: ${offs(x)}`);
  };
  control('the store to (abs32) of the first guess', (c) => { c[0x320] = 0xfc; c[0x321] = 0xcc; w32(c, 0x322, 0x60029f21); storeAbs(c, 0x326, CORE_START + 4); });
  control('the register loaded first', (c) => { triple(c, 0x320, CORE_START + 4, 0x60029f21); });
  control('one register for both', (c) => triple(c, 0x320, 0x60029f21, CORE_START + 4, { m: 1, n: 1 }));
  control('a1 stored through a0', (c) => triple(c, 0x320, 0x60029f21, CORE_START + 4, { store: 0x14 }));
  control('a byte store', (c) => triple(c, 0x320, 0x60029f21, CORE_START + 4, { store: 0x51 }));
  control('a fourth register 0x98d0014c', (c) => triple(c, 0x320, 0x60029f21, CORE_START + 12));
  control('a register not word-aligned', (c) => triple(c, 0x320, 0x60029f21, CORE_START + 6));
  g = block(); e143(g); triple(g, 0x400, 0x60029f21, CORE_START + 4);
  ok(offs(run(g, 4)) === '1:0x50008b7c,2:0x50008f01,3:0x5000928d', 'coreStarts: CPU 2\'s entry stored twice is one row');
  g = block(); e143(g); triple(g, 0x400, 0x60029b9d, CORE_START);
  ok(/CPU 1's start register 0x98d00140 takes/.test(run(g, 4)), `coreStarts: two entries for CPU 1 are refused (${run(g, 4)})`);
  g = block(); triple(g, 0x300, BASE + SIZE, CORE_START);
  ok(/outside the image/.test(run(g, null)), `coreStarts: an entry outside the image is refused (${run(g, null)})`);
  g = block(); triple(g, 0x300, 0x60029b9c, CORE_START); triple(g, 0x2000, 0x60029f21, CORE_START + 4);
  ok(/outside the reset head/.test(run(g, 3)), `coreStarts: CPU 2's store past the reset head is refused though the count fits (${run(g, 3)})`);
  g = block(); triple(g, 0x300, 0x60029b9c, CORE_START); triple(g, 0x500 - 14, 0x60029f21, CORE_START + 4);
  ok(offs(run(g, 3)) === '1:0x50008b7c,2:0x50008f01', 'coreStarts: a store that ends where the reset head does is read');
  g = block(); triple(g, 0x300, 0x60029b9c, CORE_START); triple(g, 0x500 - 13, 0x60029f21, CORE_START + 4);
  ok(/outside the reset head/.test(run(g, 3)), 'coreStarts: a store one byte past the reset head is refused');
  ok(/0 start registers/.test(run(block(), 3)), 'coreStarts: no store against 3 kernel CPUs is refused');
  g = block(); triple(g, 0x300, 0x60029b9c, CORE_START); triple(g, 0x320, 0x6002a2ad, CORE_START + 8);
  ok(/not 1\.\.2 in a row/.test(run(g, null)), 'coreStarts: CPUs 1 and 3 without 2 are refused');
  const stubs = (c, n) => { for (let i = 0; i < n; i++) c.set([0x24, 0x00, 0x02, 0xfc, 0xd0, 0, 0, 0, 0, 0xf2, 0xf0, 0xca, 0x00], 0x8000 + 13 * i); };
  g = block(); e143(g); stubs(g, 4);
  ok(kernelCpus(g) === 4 && offs(run(g, kernelCpus(g))) === '1:0x50008b7c,2:0x50008f01,3:0x5000928d', 'coreStarts: E143\'s form with 4 kernel stubs');
  // coreRelease: the word stored right before the first triple and again after the last; CPUs 1 and 3 spin on it in their
  // entries (block offsets 0x8b7c, 0x928d)
  const rel = (edit) => {
    const c = block(); e143(c);
    storeAbs(c, 0x282 - 6, 0xa3258360); storeAbs(c, 0x282 + 48 + 4, 0xa3258360, 1);
    spinOn(c, 0x8b7c + 0x44, 0xa3258360); spinOn(c, 0x928d + 0x44, 0xa3258360, 0xc9);
    edit?.(c);
    return coreRelease(c, coreStarts(c, null));
  };
  const rr = rel();
  ok(rr?.word === 0xa3258360 && rr.stores.join() === [0x5000027c, 0x500002b6].join() && waitText(rr) === '1 nonzero,3 zero', `coreRelease: ${JSON.stringify(rr)}`);
  ok(rel((c) => c.fill(0xff, 0x27c, 0x282)) === null, 'coreRelease control: no store right before the first triple, null');
  ok(rel((c) => c.fill(0xff, 0x2b6, 0x2bc)) === null, 'coreRelease control: no second store after the last, null');
  ok(rel((c) => w32(c, 0x2b8, 0xa3258364)) === null, 'coreRelease control: the second store of another word, null');
  ok(rel((c) => triple(c, 0x2d0, E143[1], CORE_START + 4)) === null, 'coreRelease control: CPU 2\'s start repeated after the second store, null');
  ok(rel((c) => { triple(c, 0x2d0, E143[1], CORE_START + 4); storeAbs(c, 0x2e4, 0xa3258360); })?.stores.join() === [0x5000027c, 0x500002e4].join(), 'coreRelease: the store after a repeated start is the one read');
  ok(waitText(rel((c) => c.fill(0xff, 0x8b7c + 0x44, 0x8b7c + 0x4e))) === '3 zero', 'coreRelease: CPU 1\'s entry without the loop');
  ok(waitText(rel((c) => c.fill(0xff, 0x8b7c + 0x4c, 0x8b7c + 0x4e))) === '3 zero', 'coreRelease control: the load and compare without the branch back is no wait');
  ok(waitText(rel((c) => { c[0x8b7c + 0x4d] = 0x08; })) === '3 zero', 'coreRelease control: a branch forward is no wait');
  ok(waitText(rel((c) => w32(c, 0x8b7c + 0x46, 0xa3258364))) === '3 zero', 'coreRelease control: a loop on another word is no wait');
  try { rel((c) => spinOn(c, 0x8b7c + 0x64, 0xa3258360, 0xc9)); ok(false, 'coreRelease control: one entry waiting both ways is refused'); } catch (e) { ok(/both ways/.test(e.message), `coreRelease control: one entry waiting both ways: ${e.message}`); }
  ok(coreRelease(block(), undefined) === null, 'coreRelease: no starts, null');
  // the list of blocks: a body whose standard path is absent is not run, unless OM_CORESTART_BLOCKS gives its block
  const list = (extra) => { const no = [], l = blocks(no, { has: (f) => !f.includes('E144'), extra, models: { E143: MODELS.E143, E144: MODELS.E144 } }); return `${l.map(([c]) => c)} / ${no.length}`; };
  ok(list('') === 'E143 / 1' && list('E144=/x') === 'E143,E144 / 0' && list('E143=/x') === 'E143 / 1', `blocks: ${list('')}, ${list('E144=/x')}, ${list('E143=/x')}`);
  return { checks, bad };
}

// Values known without the rules: [entries in the flash notation by CPU, the release word, the CPUs that wait on it and
// until when, where they come from]; null: not known so. E118's CPU 2 waits the other way round
const PORTED = 'src/fw/ports.mjs, which bin/port.mjs writes from the pairs of the two bodies\' code';
const KNOWN = {
  E143: [[0x50008b7c, 0x50008f01, 0x5000928d], 0xa3258360, '1 nonzero,2 nonzero,3 nonzero', 'the lab (cpu1.mjs, cpu2.mjs, cpu3.mjs A(), RELEASE)'],
  E137: [[0x500062fc, 0x50006771], 0xa25e9488, '', "a reading of the block's bytes by hand"],
  E144: [[0x50007097, 0x5000751d], 0xa26276a4, '1 nonzero,2 nonzero', "a reading of the block's bytes by hand"],
  E148: [[0x50007597, 0x50007a19], 0xa2675c24, '1 nonzero,2 nonzero', "a reading of the block's bytes by hand; CPU 2's also src/fw/ports.mjs PORTS.E148[0x50008f01]"],
  E146: [[0x50008b84, 0x50008f09, 0x50009295], null, null, PORTED],
  E147: [[0x50008b88, 0x50008f0d, 0x50009299], null, null, PORTED],
  E118: [null, null, '2 zero', "the disassembly of CPU 2's entry: bne at 0x50006557"],
};
const waitText = (r) => r?.waits.map((w) => `${w.cpu} ${w.until}`).join();
// [code, file] of each body once: OM_CORESTART_BLOCKS (CODE=PATH,...) before the standard path
function blocks(not_run, { has = fs.existsSync, extra = process.env.OM_CORESTART_BLOCKS ?? '', models = MODELS } = {}) {
  const out = new Map();
  for (const item of extra.split(',').filter(Boolean)) {
    const k = item.indexOf('=');
    if (k < 1) throw new Error(`OM_CORESTART_BLOCKS: ${item}: CODE=PATH`);
    if (out.has(item.slice(0, k))) throw new Error(`OM_CORESTART_BLOCKS: ${item.slice(0, k)} twice`);
    out.set(item.slice(0, k), item.slice(k + 1));
  }
  for (const [code, m] of Object.entries(models)) {
    const file = path.join(REPO, romPath(m));
    if (out.has(code)) continue;
    if (has(file)) out.set(code, file);
    else not_run.push([`the other cores' reset entries on ${code}`, 'its main block is not unpacked']);
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1));
}
export function coreStartBodies() {
  const bad = [], rows = [], not_run = [];     // not_run [name, why]: the bodies not at hand (bin/test.mjs names them)
  let checks = 0, models = 0;
  const ok = (c, msg) => { checks++; if (!c) bad.push(msg); };
  for (const [code, file] of blocks(not_run)) {
    const m = MODELS[code];
    if (!m) { bad.push(`${code}: not a model of src/fw/models.mjs`); continue; }
    const raw = new Uint8Array(fs.readFileSync(file)), sha = createHash('sha256').update(raw).digest('hex');
    ok(raw.length === m.rom_len && sha === m.rom_sha256, `${code}: ${file} is not its MODELS block (length ${raw.length}, sha256 ${sha.slice(0, 12)}...)`);
    if (raw.length !== m.rom_len || sha !== m.rom_sha256) continue;
    models++;
    const img = expandImage(raw, { base: m.image_base, preload: [] });
    let cpus = null, starts, release = null;
    try { cpus = kernelCpus(img); starts = coreStarts(img, cpus); release = coreRelease(img, starts); } catch (e) { starts = e.message; }
    rows.push(`${code} ${m.version} cpus ${cpus}: ${Array.isArray(starts) ? starts.map((x) => `CPU ${x.cpu} ${hx(0x50000000 + x.offset)} (run-time ${hx(x.entry)}, ${hx(x.word)} at ${hx(x.at)})`).join(', ') : starts}; release ${release ? `${hx(release.word)} stored at ${release.stores.map(hx).join(', ')}, waited on by CPUs [${waitText(release)}]` : release}`);
    ok(Array.isArray(starts) && starts.length === cpus - 1, `${code}: ${Array.isArray(starts) ? starts.length : starts} start stores, the kernel's ${cpus} CPUs`);
    const known = KNOWN[code];
    if (!known || !Array.isArray(starts)) continue;
    known[0]?.forEach((e, i) => ok(starts[i] && 0x50000000 + starts[i].offset === e, `${code}: CPU ${i + 1} ${starts[i] ? hx(0x50000000 + starts[i].offset) : 'none'}, known ${hx(e)} (${known[3]})`));
    if (known[1] !== null) ok(release?.word === known[1], `${code}: release word ${release ? hx(release.word) : release}, known ${hx(known[1])} (${known[3]})`);
    if (known[2] !== null) ok(waitText(release) === known[2], `${code}: waited on by CPUs [${waitText(release)}], known [${known[2]}] (${known[3]})`);
  }
  return { checks, bad, rows, models, not_run };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = coreStartUnits(), b = coreStartBodies();
  for (const r of b.rows) console.log(`  ${r}`);
  for (const m of [...u.bad, ...b.bad]) console.log(`FAIL ${m}`);
  console.log(`corestart: units ${u.checks - u.bad.length}/${u.checks}, bodies ${b.checks - b.bad.length}/${b.checks} (${b.models} main blocks)`);
  b.not_run.forEach(([what, why]) => notRun(what, why));
  process.exit(u.bad.length || b.bad.length ? 1 : 0);
}
