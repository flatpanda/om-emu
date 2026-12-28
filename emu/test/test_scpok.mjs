// E125's Super Control Panel at OK, E143's, E146's and E147's AF Target Mode Settings screen, and S-HEAP's block sizes
// and its pools' memory (docs/model-survey.md findings 176 and 184, docs/hle-gaps/4.4.md 4.4.16; src/lab/play.mjs
// heapPools, src/fw/facts.mjs heapBlocks and heapMemory):
//   heapBlocksUnits    (the main blocks unpacked, no session) heapBlocks at each body's malloc: the pools' limits and
//                      block sizes, each block 64 bytes over its limit, in the three forms of malloc; heapMemory at
//                      malloc and free: three memories apart, pool 2's the lab's HEAP..HEAP_END, CPU 0's share of each
//                      (CPU0), and each pool's get and release; an address that is no malloc and images with the forms cut are thrown; heapPools'
//                      option values; the clear in the AF Target Mode Settings screen's constructor, read from the
//                      image, ends past the request and inside the pool's block
//   heapOwnSession     (bin/test.mjs runs E130, a body of the id form, in a child) a session on the default, 'own':
//                      every block handed out lies in CPU 0's share of its pool on a block's bound, live blocks never overlap,
//                      and each pool's own get gives a block nobody holds, which its release takes back; the frames of
//                      the start, the menu, S1, S2 and playback are those of OM_HEAP_BLOCKS=16. Controls: 'pool', whose
//                      small blocks are not in their pools' memory; pool 2's get run natively, which gives a block
//                      of the memory S-HEAP hands out from, unknown to S-HEAP; and a live block put on the free list,
//                      whose second hand-out is found
//   scpOkSession       (E125, bin/test.mjs runs it in a child with OM_EMU_MODEL) the panel opened with OK, then on each
//                      of its 28 cells OK, an arrow and OK: OK opens the cell's own screen (but on the two the panel
//                      shows as "--", where OK does nothing), the arrow (right, or up where right moves nothing: the
//                      white balance's G) changes its frame, OK leaves it, and OK opens the panel again; the panel's
//                      destructor runs once for each cell opened. Control: the same start with OM_HEAP_BLOCKS=16, the
//                      lab's packing until 2026-12-23, stops at the second OK in that destructor (0x50e3672e)
//   afTargetSession    (E143, E146, E147; bin/test.mjs runs each in a child) the AF Target Mode Settings screen opened
//                      from its menu page: the constructor's clear, traced, ends inside the block S-HEAP gave the
//                      object. E143 then goes on through the page's rows, which stopped at 0x00008940 at the screen's
//                      second opening until 2026-12-24, and ends on the screen. Control: OM_HEAP_BLOCKS=16, where the
//                      clear ends past the block and E143's walk stops there at its last OK
//   heapShareSession   (E143, after afTargetSession) shooting, playback and the menu with subject detection on, where
//                      CPUs 2 and 3 take blocks with the firmware's own malloc, traced: theirs lie past CPU 0's share of
//                      the pool, every one of S-HEAP's in it. Control: OM_HEAP_BLOCKS=pool, S-HEAP's past the share
//   OM_EMU_MODEL=E125 node emu/test/test_scpok.mjs      (the units and scpOkSession; E143, E146, E147: afTargetSession, E143
//                                                       heapShareSession too; another body: heapOwnSession; no model:
//                                                       the units alone)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PANEL = 'SS_MENU_LV/ID_ST_MENU_DTL_SCP', SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP';
const MALLOC = 0x50002FDC, FREE = 0x5000300E, HEAP = 0x62424700, HEAP_END = 0x6268D380;     // E143's, as src/lab/hle.mjs names them
const BIG = [[192, 256], [2112, 2176], [16448, 16512]], SMALL = [[128, 192], [2048, 2112], [16384, 16448]];
const LARGE_BODIES = ['E143', 'E146', 'E147'];
// CPU 0's blocks of each pool: the E143 and E144 families, E142 and E140, the others
const CPU0 = (code) => (['E143', 'E146', 'E147', 'E144', 'E148', 'E139'].includes(code) ? [3013, 430, 57] : ['E142', 'E140'].includes(code) ? [3040, 448, 64] : [3072, 480, 64]);
// the keys from each cell to the next: a walk over the d-pad's graph that takes every cell once
const TOUR = ['', 'right', 'right', 'right', 'down', 'right', 'down', 'right', 'right', 'right', 'right', 'down', 'right', 'right', 'down',
  'right', 'right', 'right', 'right', 'down', 'right', 'right', 'right', 'right down', 'right', 'right', 'down right down', 'down down'];
const DEAD_CELLS = [11, 12];                                // the two shown as "--" at P: OK stays on the panel
const PANEL_DTOR = '0x50e366fa';
// the AF Target Mode Settings screen: its creator's `mov <size>,d0`, the constructor's `mov <from>,a0; add a3,a0; mov
// <bytes>,d1; call memset` (at: the mov, the call 8 bytes after), and the RIGHTs from MENU to its page
const AF_TARGET = {
  E143: { creator: 0x511B164B, at: 0x511B16C0, size: 3040, from: 2160, bytes: 2344, pages: 22 },
  E146: { creator: 0x511C00CB, at: 0x511C0140, size: 3040, from: 2160, bytes: 2344, pages: 23 },
  E147: { creator: 0x511D18D8, at: 0x511D194D, size: 3456, from: 2464, bytes: 2680, pages: 23 },
};
const MENU_LIST = 'SS_MENU/ID_ST_MENU', WALK_END = /disasm 0xeffe7920\) fault=3/;
// from the screen through the page's other rows (each opened, changed and left) and back to the first one
const AF_WALK = ('ok menu down ok ok down ok menu down ok ok down ok menu down ok ok down ok down ok down ok menu down ok ok down ok ' +
  'down ok down ok menu menu down ok ok down ok').split(' ');

export async function heapBlocksUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { heapBlocks, heapMemory } = await import('../src/fw/facts.mjs');
  const { heapPools } = await import('../src/lab/play.mjs');
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  let bodies = 0;
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(EMU, '../unpacked', code, `${m.bin}.blk00000000.OE.0100.bin`);
    if (!fs.existsSync(file)) { notRun(`the heap's pools on ${code}`, 'its main block is not unpacked'); continue; }
    bodies++;
    const own = (a) => (code === 'E143' ? a : PORTS[code][a] ?? a);
    const img = new Uint8Array(fs.readFileSync(file)), at = own(MALLOC), free = own(FREE), want = LARGE_BODIES.includes(code) ? BIG : SMALL;
    let got, mem;
    try { got = heapBlocks(img, at); mem = heapMemory(img, at, free); } catch (e) { got ??= e.message; mem ??= e.message; }
    ok(JSON.stringify(got) === JSON.stringify(want), `${code}: ${JSON.stringify(got)}`);
    if (!Array.isArray(mem)) { ok(false, `${code}: ${mem}`); continue; }
    ok(JSON.stringify(mem.map((m) => [m.limit, m.block])) === JSON.stringify(want) && mem[2].lo === own(HEAP) && mem[2].hi === own(HEAP_END),
      `${code}: pool 2's memory ${mem[2].lo.toString(16)}..${mem[2].hi.toString(16)} is the lab's heap`);
    ok(JSON.stringify(mem.map((m) => (m.cpu0 - m.lo) / m.block)) === JSON.stringify(CPU0(code)) && mem.every((m) => m.cpu0 < m.hi), `${code}: CPU 0's blocks ${mem.map((m) => (m.cpu0 - m.lo) / m.block)}`);
    const by = [...mem].sort((a, b) => a.lo - b.lo), fns = new Set(mem.flatMap((m) => [m.get, m.put]));
    ok(by.every((m, k) => m.hi > m.lo && (!k || by[k - 1].hi <= m.lo)) && fns.size === 6, `${code}: three memories apart, six functions: ${JSON.stringify(mem)}`);
    ok(/free does not start with/.test(thrown(() => heapMemory(img, at, free + 1))), `${code}: a byte past free is thrown`);
    ok(/no 'cmp <limit>,d0; bhi' for pool 0/.test(thrown(() => heapBlocks(img, at + 1))), `${code}: a byte past malloc is thrown`);
    if (code === 'E130') {
      // the id form with one byte changed: the get's `add 64,d1` (0x500026c9), pool 1's id, the get's size for pool 1
      // (0x500026b7), and pool 0's end in free (0x50002322), no more a whole number of blocks
      const cut = (p, v) => { const c = img.slice(); c[p] = v; return c; };
      ok(/scales its index 0 times/.test(thrown(() => heapBlocks(cut(0x26c9, 0xcb), at))), 'E130: a get without its scaling is thrown');
      ok(/pool 1 is neither an index, a get nor an id/.test(thrown(() => heapBlocks(cut(0x22ef, 3), at))), 'E130: another id is thrown');
      ok(/loads the sizes 128,16384, want 128,2048,16384/.test(thrown(() => heapBlocks(cut(0x26b9, 9), at))), 'E130: a get of another size is thrown');
      ok(/no whole number of 192-byte blocks/.test(thrown(() => heapMemory(cut(0x2324, 0xc1), at, free))), "E130: a pool's end off its blocks is thrown");
      ok(/pool 0: 0 tables of the cores' counts/.test(thrown(() => heapMemory(cut(0x2617, 0xcb), at, free))), "E130: a get without CPU 0's count is thrown");
    }
    if (code === 'E143') {
      const cut = img.slice(); cut[0x31f3] = 0xcb;          // pool 0's `mov 3013,d0` for CPU 0
      ok(/pool 0: 0 counts for CPU 0/.test(thrown(() => heapMemory(cut, at, free))), "E143: a get without CPU 0's count is thrown");
    }
    const af = AF_TARGET[code];
    if (af) {
      const c = af.creator - 0x50000000, o = af.at - 0x50000000, u16 = (p) => img[p] | img[p + 1] << 8;
      ok(img[c] === 0x2c && u16(c + 1) === af.size && img[o] === 0x24 && u16(o + 1) === af.from && img[o + 5] === 0x2d && u16(o + 6) === af.bytes && img[o + 8] === 0xdd,
        `${code}: the AF target screen's creator and clear at ${af.creator.toString(16)}, ${af.at.toString(16)}`);
      const end = af.from + af.bytes, block = got.find(([limit]) => af.size <= limit)?.[1];
      ok(end > af.size && end <= block, `${code}: the clear ends at +${end}, past the ${af.size} asked for and inside the ${block}-byte block`);
    }
    if (code === 'E125') {
      const cut = img.slice(), get = 0x247b;                // the first pool's get without its scaling
      for (let p = get; p < get + 0xa0; p++) if (cut[p] === 0xfb && cut[p + 4] === 0xfc) cut[p] = 0xcb;
      ok(/scales its index 0 times/.test(thrown(() => heapBlocks(cut, at))), `E125: a get without its scaling is thrown: ${thrown(() => heapBlocks(cut, at))}`);
      const c = img.slice(); c[0x2495] = 0xcb;              // its `mov 3072,d0` for CPU 0
      ok(/pool 0: 0 counts for CPU 0/.test(thrown(() => heapMemory(c, at, free))), "E125: a get without CPU 0's count is thrown");
    }
  }
  for (const v of [undefined, null, '', '16']) ok(heapPools(v, null).length === 0, `heap blocks ${v}: no pools`);
  ok(/heap blocks 32: 16, pool or own/.test(thrown(() => heapPools('32', null))), 'heap blocks 32: refused');
  return { checks, bad, bodies };
}

export async function scpOkSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openSession } = await import('../host/session.mjs');
  const withBlocks = async (v, f) => {
    const was = process.env.OM_HEAP_BLOCKS;
    if (v === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = v;
    try { return await f(await openSession({ model: 'E125', say: () => {}, settle: 400, goOn: true })); }
    finally { if (was === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = was; }
  };
  await withBlocks(undefined, async (s) => {
    await s.step('wait:1000');
    let r = await s.step('ok');
    ok(r.gui === PANEL, `OK opens ${r.gui}`);
    await s.step(`trace:${PANEL_DTOR}`);
    const cells = new Set();
    let ends = 0;
    const step = async (k) => {
      r = await s.step(k);
      ends += (r.hits ?? []).filter((h) => h.pc === PANEL_DTOR).length;
      return r;
    };
    for (const [i, keys] of TOUR.entries()) {
      for (const k of keys.split(' ').filter(Boolean)) await step(k);
      const cell = r.frame;
      ok(r.ok && r.gui === PANEL && !cells.has(cell), `cell ${i}: ${r.gui} ${cell}, a cell not seen before`);
      cells.add(cell);
      const open = await step('ok');
      if (DEAD_CELLS.includes(i)) { ok(open.gui === PANEL && open.frame === cell, `cell ${i}: OK does nothing: ${open.gui} ${open.frame}`); continue; }
      ok(open.ok && ![PANEL, SHOOTING, undefined, null].includes(open.gui), `cell ${i}: OK opens ${open.gui} ${open.error?.slice(0, 200) ?? ''}`);
      let turned = await step('right');
      if (turned.frame === open.frame) turned = await step('up');
      ok(turned.ok && turned.gui === open.gui && turned.frame !== open.frame, `cell ${i}: the arrow: ${turned.gui} ${turned.frame} after ${open.frame}`);
      await step('ok');
      if (r.gui === open.gui) await step('menu');           // the ISO / drive list's OK goes back to the list's top
      ok(r.ok && r.gui === SHOOTING, `cell ${i}: OK after the change: ${r.gui} ${r.error?.slice(0, 200) ?? ''}`);
      await step('ok');
      ok(r.ok && r.gui === PANEL, `cell ${i}: OK opens the panel again: ${r.gui} ${r.error?.slice(0, 200) ?? ''}`);
      if (!r.ok) break;
    }
    ok(cells.size === TOUR.length, `${cells.size} cells, want ${TOUR.length}`);
    ok(ends === TOUR.length - DEAD_CELLS.length, `the panel's destructor ran ${ends} times, want ${TOUR.length - DEAD_CELLS.length}`);
    s.close();
  });
  await withBlocks('16', async (s) => {                     // the control
    await s.step('wait:1000');
    const first = await s.step('ok'), second = await s.step('ok');
    ok(first.ok && first.gui === PANEL && !second.ok && /disasm 0x50e3672e\) fault=3/.test(second.error ?? ''), `packed at 16 bytes: ${second.ok} ${second.error?.slice(0, 160)}`);
    s.close();
  });
  return { checks, bad };
}

export async function afTargetSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const code = process.env.OM_EMU_MODEL, af = AF_TARGET[code], site = `0x${(af.at + 8).toString(16)}`;
  const { openSession } = await import('../host/session.mjs');
  const { PlayLab } = await import('../src/lab/play.mjs');
  let lab = null;                                           // the session's lab, for S-HEAP's own record of its blocks
  const init = PlayLab.prototype.play_init;
  PlayLab.prototype.play_init = function (...a) { lab = this; return init.apply(this, a); };
  const was = process.env.OM_HEAP_BLOCKS;
  // one session with the packing: the screen opened, its clear against its block, then the walk where asked
  const run = async (blocks, walk) => {
    if (blocks === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = blocks;
    const s = await openSession({ model: code, say: () => {}, settle: 450, goOn: true });
    try {
      await s.step('menu');
      for (let k = 0; k < af.pages; k++) await s.step('right');
      await s.step(`trace:${site}`);
      const page = (await s.step('wait:50')).frame, open = await s.step('ok');
      const hits = (open.hits ?? []).filter((h) => h.pc === site), r = hits[0]?.regs ?? {};
      const at = Number(r.a0) - af.from, end = Number(r.a0) + Number(r.d1), size = lab.heap_sizes.get(at);
      const out = { open, changed: open.frame !== page, hits: hits.length, bytes: Number(r.d1), size, past: end - (at + size), last: open, step: 0, again: 0 };
      for (const k of walk ? AF_WALK : []) {
        out.last = await s.step(k);
        out.step++;
        if (!out.last.ok) break;
        out.again += (out.last.hits ?? []).filter((h) => h.pc === site).length;
      }
      return out;
    } finally { s.close(); }
  };
  try {
    const whole = code === 'E143', a = await run(undefined, whole);
    ok(a.open.ok && a.open.gui === MENU_LIST && a.changed && a.hits === 1 && a.bytes === af.bytes, `${code}: OK opens the screen, one clear of ${a.bytes} bytes: ${a.hits} ${a.open.gui} ${a.open.error?.slice(0, 160) ?? ''}`);
    ok(a.size >= af.size && a.past <= 0, `${code}: the clear ends ${-a.past} bytes before the end of the object's ${a.size}-byte block`);
    if (whole) ok(a.last.ok && a.last.gui === MENU_LIST && a.step === AF_WALK.length && a.again === 1, `${code}: the walk opens the screen again (${a.again}): step ${a.step} ${a.last.gui} ${a.last.error?.slice(0, 200) ?? ''}`);
    const b = await run('16', whole);                       // the control
    ok(b.open.ok && b.size === af.size && b.past === af.from + af.bytes - af.size, `${code}, packed at 16 bytes: the clear ends ${b.past} bytes past the ${b.size}-byte block`);
    if (whole) ok(!b.last.ok && b.step === AF_WALK.length && WALK_END.test(b.last.error ?? ''), `${code}, packed at 16 bytes: the walk stops at its last OK: step ${b.step} ${b.last.error?.slice(0, 200)}`);
  } finally {
    PlayLab.prototype.play_init = init;
    if (was === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = was;
  }
  return { checks, bad };
}

const SHARE_KEYS = ['scene:preset=moving', 'SET:1682=1', 'wait:1500', 's2', 'wait:1500', 'play', 'menu', 'menu', 'play', 's2', 'wait:1000'];
export async function heapShareSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const code = process.env.OM_EMU_MODEL, RET = '0x50002ffc';   // malloc's ret, a0 the block
  const { openSession } = await import('../host/session.mjs');
  const { heapMemory } = await import('../src/fw/facts.mjs');
  const HLE = await import('../src/lab/hle.mjs'), was = process.env.OM_HEAP_BLOCKS;
  const run = async (blocks) => {
    if (blocks === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = blocks;
    const s = await openSession({ model: code, say: () => {}, settle: 600, goOn: true });
    try {
      const lab = s.player.session.lab, others = [];
      await s.step(`trace:${RET}@2,${RET}@3`);
      for (const k of SHARE_KEYS) {
        const r = await s.step(k);
        if (!r.ok) { ok(false, `${code} ${blocks ?? 'default'}: ${k}: ${r.error?.slice(0, 200)}`); break; }
        for (const h of r.hits ?? []) if (h.core >= 2) others.push([h.core, Number(h.regs.a0)]);
      }
      return { mem: heapMemory(lab.image, HLE.MALLOC, HLE.FREE), others, top: lab.heap };
    } finally { s.close(); }
  };
  const h = (x) => x.toString(16);
  try {
    const a = await run(undefined), at = (x) => a.mem.find((m) => x >= m.lo && x < m.hi);
    ok(a.others.length > 4 && [2, 3].every((n) => a.others.some(([c]) => c === n)) && a.others.every(([, x]) => at(x) && x >= at(x).cpu0),
      `${code}: CPUs 2 and 3 took ${a.others.length} blocks past CPU 0's shares: ${a.others.slice(0, 8).map(([c, x]) => `${c} ${h(x)}`)}`);
    ok(a.top <= a.mem[2].cpu0, `${code}: S-HEAP's blocks of pool 2 end at ${h(a.top)}, CPU 0's share at ${h(a.mem[2].cpu0)}`);
    const b = await run('pool');                            // the control
    ok(b.top > b.mem[2].cpu0, `${code}, 'pool': S-HEAP's blocks end at ${h(b.top)}, past CPU 0's share`);
  } finally { if (was === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = was; }
  return { checks, bad };
}

const OWN_KEYS = ['wait:1000', 's1', 'menu', 'right', 'down', 'menu', 's1', 's2', 'wait:1500', 'play', 'left', 'play'];
export async function heapOwnSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const code = process.env.OM_EMU_MODEL;
  const { openSession } = await import('../host/session.mjs');
  const { PlayLab } = await import('../src/lab/play.mjs');
  const { heapMemory } = await import('../src/fw/facts.mjs');
  const HLE = await import('../src/lab/hle.mjs');
  const init = PlayLab.prototype.play_init, malloc = PlayLab.prototype._s_malloc, was = process.env.OM_HEAP_BLOCKS;
  let lab = null, mem = null, given = [], shared = [];     // (shared: a block handed out over one that is live, itself among them)
  PlayLab.prototype.play_init = function (...a) { lab = this; given = []; shared = []; mem = heapMemory(this.image, HLE.MALLOC, HLE.FREE); return init.apply(this, a); };
  PlayLab.prototype._s_malloc = function (hle, r, regs = r) {
    const held = new Map(this.heap_sizes);
    let a = null;                                          // (null: a request over the last pool, the firmware's own)
    malloc.call(this, { finish: (q, o) => { a = o.a0; hle.finish(q, o); } }, r, regs);
    if (a === null) return;
    const size = this.heap_sizes.get(a);
    given.push([a, size, r.d0]);
    for (const [b, n] of held) if (a < b + n && b < a + size) shared.push([a, b]);
  };
  const run = async (blocks) => {
    if (blocks === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = blocks;
    const s = await openSession({ model: code, say: () => {}, settle: 600, goOn: true }), steps = [];
    for (const k of OWN_KEYS) { const r = await s.step(k); steps.push(`${k} ${r.gui} ${r.frame}`); if (!r.ok) { ok(false, `${code} ${blocks ?? 'default'}: ${k}: ${r.error?.slice(0, 200)}`); break; } }
    return [s, steps];
  };
  // the blocks handed out that do not lie in their request's pool, on a bound of its blocks (pool 2's memory holds the
  // bring-up's packed blocks first, so its bound is not the block's)
  const astray = () => given.filter(([a, size, n]) => { const k = mem.findIndex((m) => n <= m.limit), m = mem[k]; return !m || size !== m.block || a < m.lo || a + size > m.cpu0 || (k < 2 && (a - m.lo) % size); });
  const pairCall = (fn, regs) => lab.call(fn, regs, null, null, 2000000);
  try {
    const [s, steps] = await run(undefined);
    ok(given.length > 100 && astray().length === 0 && shared.length === 0, `${code}: ${astray().length} of ${given.length} blocks outside their pools, ${shared.length} handed out over a live one`);
    for (const [k, m] of mem.entries()) {
      const held = new Set(lab.heap_sizes.keys()), a = pairCall(m.get, {}).a0 >>> 0, taken = lab.heap_sizes.get(a);
      pairCall(m.put, { a0: a });
      ok(!held.has(a) && taken === m.block && a >= m.lo && a + m.block <= m.hi && !lab.heap_sizes.has(a), `${code}: pool ${k}'s get: 0x${a.toString(16)}, ${taken} bytes, held before ${held.has(a)}`);
    }
    // the control: the get natively, without S-HEAP's hook
    const key = HLE.runtime(mem[2].get), hook = lab.hooks.get(key);
    lab.hooks.delete(key);
    const native = pairCall(mem[2].get, {}).a0 >>> 0;
    lab.hooks.set(key, hook);
    ok(hook && native >= HLE.HEAP && native < HLE.HEAP_END && !lab.heap_sizes.has(native), `${code}: pool 2's get natively: 0x${native.toString(16)}, in S-HEAP's memory and not S-HEAP's own (up to 0x${lab.heap.toString(16)})`);
    // the control: a live block on the free list is handed out a second time
    const n0 = shared.length, [live] = [...lab.heap_sizes].find(([, n]) => n === mem[2].block);
    lab.heap_free.set(mem[2].block, [...lab.heap_free.get(mem[2].block) ?? [], live]);
    const again = pairCall(mem[2].get, {}).a0 >>> 0;
    ok(again === live && shared.length === n0 + 1, `${code}: (control) the live block 0x${live.toString(16)} handed out again: 0x${again.toString(16)}, ${shared.length - n0} found`);
    s.close();
    const [p, packed] = await run('16');
    ok(JSON.stringify(steps) === JSON.stringify(packed), `${code}: the frames with 16-byte packing: ${steps.filter((x, k) => x !== packed[k]).join('; ')}`);
    p.close();
    const [q] = await run('pool');                          // the control: every block from pool 2's memory
    ok(given.filter(([, , n]) => n <= mem[1].limit).length === astray().length && astray().length > 100, `${code}, 'pool': ${astray().length} blocks outside their pools`);
    q.close();
  } finally {
    PlayLab.prototype.play_init = init; PlayLab.prototype._s_malloc = malloc;
    if (was === undefined) delete process.env.OM_HEAP_BLOCKS; else process.env.OM_HEAP_BLOCKS = was;
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // the units read every body whatever the model: once, with E125's session or alone
  const model = process.env.OM_EMU_MODEL, u = !model || model === 'E125' ? await heapBlocksUnits() : null, name = model === 'E125' ? "E125's panel at OK" : AF_TARGET[model] ? `${model}'s AF target screen` : `${model}'s pools in their own memory`;
  const s = model === 'E125' ? await scpOkSession() : AF_TARGET[model] ? await afTargetSession() : model ? await heapOwnSession() : null;
  if (model === 'E143') { const h = await heapShareSession(); s.checks += h.checks; s.bad.push(...h.bad); }
  console.log([...(u ? [`S-HEAP's block sizes: ${u.checks - u.bad.length}/${u.checks} (${u.bodies} bodies)`] : []), ...(s ? [`${name} ${s.checks - s.bad.length}/${s.checks}`] : [])].join('; '));
  [...(u?.bad ?? []), ...(s?.bad ?? [])].forEach((x) => console.log('  ', x));
  process.exitCode = (u?.bad.length ?? 0) + (s?.bad.length ?? 0) ? 1 : 0;
}
