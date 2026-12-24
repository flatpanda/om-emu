// E125's Super Control Panel at OK, E143's, E146's and E147's AF Target Mode Settings screen, and S-HEAP's block sizes
// (docs/model-survey.md finding 176, docs/hle-gaps/4.4.md 4.4.16; src/lab/play.mjs
// heapPools, src/fw/facts.mjs heapBlocks, src/fw/models.mjs heap_blocks):
//   heapBlocksUnits    (the main blocks unpacked, no session) heapBlocks at each body's malloc: the pools' limits and
//                      block sizes, each block 64 bytes over its limit; the form it does not read (E134, E130, E133)
//                      and an address that is no malloc are thrown; heapPools' option values; the bodies whose code
//                      stores past its request have heap_blocks 'pool', and the clear in the AF Target Mode Settings
//                      screen's constructor, read from the image, ends past the request and inside the pool's block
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
//   OM_EMU_MODEL=E125 node emu/test/test_scpok.mjs      (E143, E146, E147: afTargetSession; no model: the units alone)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PANEL = 'SS_MENU_LV/ID_ST_MENU_DTL_SCP', SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP';
const MALLOC = 0x50002FDC;                                  // E143's, as src/lab/hle.mjs names it
const BIG = [[192, 256], [2112, 2176], [16448, 16512]], SMALL = [[128, 192], [2048, 2112], [16384, 16448]];
const LARGE_BODIES = ['E143', 'E146', 'E147'], ID_WORD_BODIES = ['E134', 'E130', 'E133'];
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
  const { heapBlocks } = await import('../src/fw/facts.mjs');
  const { heapPools } = await import('../src/lab/play.mjs');
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  let bodies = 0;
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(EMU, '../unpacked', code, `${m.bin}.blk00000000.OE.0100.bin`);
    if (!fs.existsSync(file)) { notRun(`the heap's pools on ${code}`, 'its main block is not unpacked'); continue; }
    bodies++;
    const img = new Uint8Array(fs.readFileSync(file)), at = code === 'E143' ? MALLOC : PORTS[code][MALLOC];
    let got;
    try { got = heapBlocks(img, at); } catch (e) { got = e.message; }
    if (ID_WORD_BODIES.includes(code)) ok(/neither an index nor a get/.test(got), `${code}: the pool id form is thrown: ${JSON.stringify(got)}`);
    else ok(JSON.stringify(got) === JSON.stringify(LARGE_BODIES.includes(code) ? BIG : SMALL), `${code}: ${JSON.stringify(got)}`);
    ok(/no 'cmp <limit>,d0; bhi' for pool 0/.test(thrown(() => heapBlocks(img, at + 1))), `${code}: a byte past malloc is thrown`);
    ok(m.heap_blocks === (code === 'E125' || AF_TARGET[code] ? 'pool' : undefined), `${code}'s heap_blocks: ${m.heap_blocks}`);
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
    }
  }
  for (const v of [undefined, null, '', '16']) ok(heapPools(v, null).length === 0, `heap blocks ${v}: no pools`);
  ok(/heap blocks 32: 16 or pool/.test(thrown(() => heapPools('32', null))), 'heap blocks 32: refused');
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const model = process.env.OM_EMU_MODEL, u = await heapBlocksUnits(), name = model === 'E125' ? "E125's panel at OK" : `${model}'s AF target screen`;
  const s = model === 'E125' ? await scpOkSession() : AF_TARGET[model] ? await afTargetSession() : null;
  console.log(`S-HEAP's block sizes: ${u.checks - u.bad.length}/${u.checks} (${u.bodies} bodies)${s ? `; ${name} ${s.checks - s.bad.length}/${s.checks}` : ''}`);
  [...u.bad, ...(s?.bad ?? [])].forEach((x) => console.log('  ', x));
  process.exitCode = u.bad.length + (s?.bad.length ?? 0) ? 1 : 0;
}
