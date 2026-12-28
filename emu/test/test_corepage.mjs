// The page another core has of its own beside its system registers, at 0x47000000 (createMachine's cores option local:
// 0x4700; src/core/cores.mjs, A-COREPAGE; docs/hle-gaps/4.6.md 4.6.39), on a blank image, without firmware:
//   both cores run code at the same address 0x47000800 with a counter at the same address 0x47000700, core 1's code
//   written there by core 1 itself, as its firmware does: each sees its own, through many turns; a snapshot taken
//   between them and restored after core 1 has run other code there gives the same run again; without the option the
//   page is shared and core 1's own one is 0x50000000, and no other page can be asked for; the pages of core 1 watched
//   while it takes its turns get their fast read entry back once the watch is gone
//   node emu/test/test_corepage.mjs
import { fileURLToPath } from 'node:url';

const le = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
const IMM = (v) => [0xFC, 0xCC, ...le(v)], ST = (a) => [0xFC, 0x81, ...le(a)], LD = (a) => [0xFC, 0xA4, ...le(a)], JMP = (a) => [0xFC, 0xDC, ...le(a), 0xF0, 0xF4];
const WORD = 0x47000700, CODE = 0x47000800, OUT = 0xA3000800, P1 = 0xA3000100, P2 = 0xA3000400;
// the loop at CODE: mov (WORD),d0; inc d0 (n times); mov d0,(WORD); mov d0,(out); bra to its start
const loop = (n, out) => { const b = [...LD(WORD), ...Array(n).fill(0x40), ...ST(WORD), ...ST(out)]; return [...b, 0xCA, -b.length & 0xff]; };
// core 1's start: its counter's first value and the loop's words into its page, then the jump there
const copier = (first, code) => {
  const b = [...code, 0xCB, 0xCB, 0xCB].slice(0, (code.length + 3) & ~3), out = [...IMM(first), ...ST(WORD)];
  for (let i = 0; i < b.length; i += 4) out.push(...IMM((b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0), ...ST(CODE + i));
  return [...out, ...JMP(CODE)];
};

export async function corePageUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const { addRegion, allocWindow, pageState, K_RAM } = await import('../src/core/mem.mjs');
  const made = (cores) => {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores });
    // core 0's RAM at 0x47000000 (the board's library window, which E143's board does not have)
    if (pageState(0x4700).list === null) addRegion({ base: 0x47000000, size: 0x2000, kind: K_RAM, off: allocWindow(0x2000), name: 'test-library' });
    m.dbgWrite(WORD, Uint8Array.from(le(0)));
    m.dbgWrite(CODE, Uint8Array.from(loop(1, OUT)));
    m.dbgWrite(P1, Uint8Array.from(copier(0x10000000, loop(2, OUT + 4))));
    m.dbgWrite(P2, Uint8Array.from(copier(0x20000000, loop(3, OUT + 4))));
    m.dbgWrite(OUT, new Uint8Array(8));
    const r = m.getRegs(); r[9] = CODE; r[10] = 0; r[15] = 0; m.setRegs(r);
    m.cores.start(P1, 0, {}, 1);
    m.cores.interleave = true;
    return m;
  };
  const u32 = (m, a) => { const b = m.dbgRead(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; };
  const run = (m, n = 20000) => { m.cont({ budget: n }); if (m.paused()) m.halt(); return [u32(m, OUT), u32(m, OUT + 4)]; };
  const m = made({ second: 1, local: 0x4700, quantum: 1000 });
  const [a0, a1] = run(m), st = m.cores.state(1);
  ok(st.parked === null && st.turns >= 9, `core 1 runs beside core 0: turns ${st.turns}, parked ${st.parked}`);
  ok(a0 > 1000 && a0 < 0x10000, `core 0's counter in its own page, by its own code: 0x${a0.toString(16)}`);
  ok(a1 > 0x10000400 && a1 < 0x10010000 && a1 % 2 === 0, `core 1's: 0x${a1.toString(16)}`);
  ok(Math.abs(u32(m, WORD) - a0) <= 1 && m.dbgRead(CODE, loop(1, OUT).length).every((b, i) => b === loop(1, OUT)[i]), 'core 0 still sees its own word and code');
  const snap = m.snapshot(), first = run(m);
  m.cores.regs(1)[9] = P2;                                  // other code and another counter in core 1's page
  const other = run(m);
  ok(other[1] > 0x20000000 && (other[1] - 0x20000000) % 3 === 0, `core 1's page rewritten: 0x${other[1].toString(16)}`);
  m.restore(snap);
  const again = run(m);
  ok(JSON.stringify(again) === JSON.stringify(first) && again[0] > a0 && again[1] > a1, `the run from the snapshot, again: ${again.map((x) => x.toString(16))}, first ${first.map((x) => x.toString(16))}`);
  // a watch on core 1's two pages held over its turns, then cleared on core 0: its fast read entries are back at its next
  // turn, and off for as long as the watch is set (the control)
  const pagesOf1 = () => { m.cores.select(1); const r = [0x0000, 0x4700].map((p) => pageState(p).rp >= 0); m.cores.select(0); return r.join(); };
  const before = pagesOf1();
  m.setWatchpoints([{ id: 0, lo: 0x8050, hi: 0x8054, kind: 1, stop: false }, { id: 1, lo: WORD + 0x40, hi: WORD + 0x44, kind: 1, stop: false }]);
  run(m);
  const during = pagesOf1();
  m.setWatchpoints([]);
  const after = pagesOf1();
  ok(before === 'true,true' && during === 'false,false' && after === 'true,true', `core 1's fast read entries before, during and after a watch: ${before} ${during} ${after}`);
  // the default: page 0x5000 is core 1's own and 0x4700 is shared, so core 1's code there replaces core 0's
  const d = made({ second: 1, quantum: 1000 });
  run(d);
  ok(d.cores.ctx[1].pages.has(0x5000) && !d.cores.ctx[1].pages.has(0x4700), `the default's pages: ${[...d.cores.ctx[1].pages.keys()].map((p) => p.toString(16))}`);
  ok(u32(d, WORD) >= 0x10000000 && d.dbgRead(CODE, 7)[6] === 0x40 && d.dbgRead(CODE, 8)[7] === 0x40, 'without the option core 0 sees core 1\'s word and code');
  let why = null;
  try { createMachine({ rom: new Uint8Array(0x1000), cores: { second: 1, local: 0x4800 } }); } catch (e) { why = e; }
  ok(why instanceof RangeError && /unsupported local RAM page/.test(why.message), `another page: ${why}`);
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await corePageUnits();
  r.bad.forEach((x) => console.log('FAIL', x));
  console.log(`a core's own page at 0x47000000: ${r.checks - r.bad.length}/${r.checks}`);
  process.exit(r.bad.length ? 1 : 0);
}
