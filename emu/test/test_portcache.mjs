// bin/port.mjs's map cache without firmware or a port run: src/fw/xmap.mjs buildMap's search memo on synthetic builds
// (a build with the memo of another seed list, in another order, with duplicates, pairs, votes and counts exactly as
// one from scratch; one with its own memo searches nothing), and src/fw/portcache.mjs's file names and eviction (the
// newest kept per name and kind, the one in use and the recent ones never removed, a name that extends another's left
// alone, stale temporary files removed).
//   node emu/test/test_portcache.mjs
import { buildMap, mapMemo, memoToJSON, memoFromJSON } from '../src/fw/xmap.mjs';
import { cacheFile, parseCacheFile, toEvict, cacheGroups } from '../src/fw/portcache.mjs';

// a deterministic byte stream (xorshift32)
function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x & 0xff; }; }
// a: random code with a block repeated (anchors there are ambiguous) and erased flash at the end; b: a rebuilt, with
// bytes inserted (every later address moves), a few bytes changed (walks stop, gaps to fill) and the repeat kept
function builds() {
  const r = rng(0x5eed), N = 0x6000, a = new Uint8Array(N + 0x100).fill(0xff);
  for (let i = 0; i < N; i++) a[i] = r();
  a.copyWithin(0x4000, 0x1000, 0x1400);
  const b = new Uint8Array(N + 0x200).fill(0xff);
  b.set(a.subarray(0, 0x0800), 0);
  for (let i = 0; i < 0x30; i++) b[0x0800 + i] = r();
  b.set(a.subarray(0x0800, N), 0x0830);
  for (const o of [0x0a00, 0x2203, 0x2a10, 0x3333, 0x5101]) b[o + 0x30] ^= 0x5a;
  return { a, b };
}
const digest = (m) => JSON.stringify([[...m.code], ...[m.data, m.calls, m.ext].map((mm) => [...mm].map(([k, v]) => [k, [...v]])), m.stats]);

export function portCacheUnits() {
  const bad = [];
  let checks = 0;
  const want = (what, ok, got = '') => { checks++; if (!ok) bad.push(`${what}${got === '' ? '' : `: ${got}`}`); };

  // the memo
  const { a, b } = builds(), opt = { baseA: 0x60021020, baseB: 0x60021020 };
  const r = rng(7), off = () => (r() << 8 | r()) % 0x6000;
  const seeds = [0, 0x1100, 0x4100, 0x1100, ...Array.from({ length: 60 }, off)];
  const seeds2 = [0, off(), off(), ...seeds.slice(1, 30).reverse(), 0x4100, ...seeds.slice(31), off()];
  const logs = [], log = (s) => logs.push(s);
  const m1 = buildMap(a, b, { ...opt, seeds });
  const s = m1.stats;
  want('the synthetic builds reach every part of the build (anchors, ambiguous ones, loose anchors or gap fills)',
    s.anchored > 0 && s.ambiguous > 0 && s.looseAnchored + s.filled > 0, JSON.stringify(s));
  const memo = memoFromJSON(JSON.parse(JSON.stringify(memoToJSON(m1.memo))));
  want('the memo survives its JSON form', JSON.stringify(memoToJSON(memo)) === JSON.stringify(memoToJSON(m1.memo)));
  const again = buildMap(a, b, { ...opt, seeds, memo, log });
  want('a build with its own memo is the build from scratch', digest(again) === digest(m1));
  want('a build with its own memo searches nothing', logs.some((l) => /^searches: 0 scans of b for anchors, 0 gap searches done/.test(l)), logs.at(-1));
  const cold2 = buildMap(a, b, { ...opt, seeds: seeds2 }), warm2 = buildMap(a, b, { ...opt, seeds: seeds2, memo: m1.memo });
  want('another seed list differs (the control: the order and the seeds matter)', digest(cold2) !== digest(m1));
  want('another seed list, reordered, with new seeds and duplicates, with the first memo is its build from scratch', digest(warm2) === digest(cold2));
  want('the memo it leaves is the one a build from scratch leaves', JSON.stringify(memoToJSON(warm2.memo)) === JSON.stringify(memoToJSON(cold2.memo)));
  // a memo with a wrong answer is used as it is (the memo is what the build reads, so its key must hold all it depends on)
  const wrong = mapMemo();
  for (const [k, v] of m1.memo.exact) wrong.exact.set(k, v.length === 1 ? [v[0] + 1] : v);
  want('a wrong memo changes the map (the control: the memo is read)', digest(buildMap(a, b, { ...opt, seeds, memo: wrong })) !== digest(m1));

  // the file names
  want('a map file name', cacheFile('E146', 'a'.repeat(64), 'map') === `E146-${'a'.repeat(16)}.json`);
  want('a memo file name', cacheFile('E144-E148', 'b'.repeat(64), 'memo') === `E144-E148-${'b'.repeat(16)}.memo.json`);
  const p = parseCacheFile(`E144-E148-${'0123456789abcdef'}.memo.json.tmp-123`);
  want('a temporary memo file of a leg parses', p?.name === 'E144-E148' && p.kind === 'memo' && p.tmp && p.key === '0123456789abcdef', JSON.stringify(p));
  want('another file is no cache file', parseCacheFile('E146-xyz.json') === null && parseCacheFile('notes.txt') === null);

  // eviction
  const now = 1e12, MIN = 60e3, k = (n) => n.toString(16).padStart(16, '0');
  const files = [
    ...[1, 2, 3, 4, 5].map((i) => ({ file: `E144-${k(i)}.json`, mtimeMs: now - i * 60 * MIN })),
    { file: `E144-${k(9)}.json`, mtimeMs: now - 2 * MIN },                 // another run's, just written
    ...[1, 2, 3].map((i) => ({ file: `E144-E148-${k(i)}.json`, mtimeMs: now - i * 60 * MIN })),
    ...[1, 2, 3].map((i) => ({ file: `E144-${k(i)}.memo.json`, mtimeMs: now - i * 60 * MIN })),
    { file: `E144-${k(7)}.json.tmp-99`, mtimeMs: now - 48 * 60 * MIN },     // a run that ended before its rename
    { file: `E144-${k(8)}.json.tmp-98`, mtimeMs: now - 1 * MIN },           // one being written
    { file: 'README', mtimeMs: 0 },
  ];
  const ev = (o) => toEvict(files, { now, ...o }).sort();
  const got1 = ev({ name: 'E144', kind: 'map', keep: 2, current: `E144-${k(5)}.json` });
  want('keep 2: the newest two (one another run wrote), the current one, the recent one and the writing one stay',
    JSON.stringify(got1) === JSON.stringify([`E144-${k(2)}.json`, `E144-${k(3)}.json`, `E144-${k(4)}.json`, `E144-${k(7)}.json.tmp-99`]), JSON.stringify(got1));
  const got2 = ev({ name: 'E144', kind: 'memo', keep: 1 });
  want('memos are kept apart from maps', JSON.stringify(got2) === JSON.stringify([`E144-${k(2)}.memo.json`, `E144-${k(3)}.memo.json`]), JSON.stringify(got2));
  const got3 = ev({ name: 'E144-E148', kind: 'map', keep: 3 });
  want('a leg is its own name (E144-E148 is not E144\'s)', got3.length === 0, JSON.stringify(got3));
  const got4 = ev({ name: 'E144', kind: 'map', keep: 1, graceMs: 0 });
  want('without the grace the recent ones go too', got4.length === 6 && !got4.includes(`E144-${k(9)}.json`), JSON.stringify(got4));
  let threw = false;
  try { toEvict(files, { name: 'E144', kind: 'map', keep: 0, now }); } catch { threw = true; }
  want('keep 0 is refused', threw);
  const groups = cacheGroups(files).map((g) => `${g.kind} ${g.name}`).sort();
  want('the groups of a listing', JSON.stringify(groups) === JSON.stringify(['map E144', 'map E144-E148', 'memo E144']), JSON.stringify(groups));
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t = portCacheUnits();
  console.log(`port cache (portcache.mjs, xmap memo): ${t.checks - t.bad.length}/${t.checks}`);
  t.bad.forEach((x) => console.log('  ', x));
  process.exitCode = t.bad.length ? 1 : 0;
}
