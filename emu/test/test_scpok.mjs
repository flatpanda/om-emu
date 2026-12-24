// E125's Super Control Panel at OK, and S-HEAP's block sizes (docs/model-survey.md finding 176; src/lab/play.mjs
// heapPools, src/fw/facts.mjs heapBlocks, src/fw/models.mjs heap_blocks):
//   heapBlocksUnits    (the main blocks unpacked, no session) heapBlocks at each body's malloc: the pools' limits and
//                      block sizes, each block 64 bytes over its limit; the form it does not read (E134, E130, E133)
//                      and an address that is no malloc are thrown; heapPools' option values
//   scpOkSession       (E125, bin/test.mjs runs it in a child with OM_EMU_MODEL) the panel opened with OK, then on each
//                      of its 28 cells OK, an arrow and OK: OK opens the cell's own screen (but on the two the panel
//                      shows as "--", where OK does nothing), the arrow (right, or up where right moves nothing: the
//                      white balance's G) changes its frame, OK leaves it, and OK opens the panel again; the panel's
//                      destructor runs once for each cell opened. Control: the same start with OM_HEAP_BLOCKS=16, the
//                      lab's packing until 2026-12-23, stops at the second OK in that destructor (0x50e3672e)
//   OM_EMU_MODEL=E125 node emu/test/test_scpok.mjs      (without the model: the units alone)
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
    if (code === 'E125') {
      ok(m.heap_blocks === 'pool', `E125's heap_blocks: ${m.heap_blocks}`);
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = await heapBlocksUnits(), s = process.env.OM_EMU_MODEL === 'E125' ? await scpOkSession() : null;
  console.log(`S-HEAP's block sizes: ${u.checks - u.bad.length}/${u.checks} (${u.bodies} bodies)${s ? `; E125's panel at OK ${s.checks - s.bad.length}/${s.checks}` : ''}`);
  [...u.bad, ...(s?.bad ?? [])].forEach((x) => console.log('  ', x));
  process.exitCode = u.bad.length + (s?.bad.length ?? 0) ? 1 : 0;
}
