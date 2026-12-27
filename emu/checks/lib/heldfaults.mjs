// bin/modelcheck.mjs's rule for the CPU assumptions a run took (src/core/cpufaults.mjs; emu/FIDELITY-NOTES.md 3.2, 3.6)
// against the ones its body's path is known to take (CPU_FAULTS there), and E147's stores into CPU 0's page.

// E147's stores into CPU 0's page 0x5000 (A-FLASHRAM), all in the start: [instruction (disassembly notation), stores], in
// the order each first runs (X). This build links cam.c's static variables into 0x50003000..0x50003bff, which E143's and
// E146's have in DRAM (E143's peer of 0x500030a2 is 0x62997272, D). Its first init 0x502cd4ef, USTART's call at
// 0x50024ad5 (H-CAMINIT), makes them:
export const FLASHRAM_E147 = [
  // the trace log's clock (0x5015d93f(0)): the function its records read the time with, 0x50003090
  [0x5015d993, 1],
  // the log's init 0x5015d678, after its memset of 0x5000307c..0x5000309b (the lab's hook: no CPU store): the ring
  // 0x50003078 (4096 records of 12 bytes at 0x629b47d4), the state 0x5000307c, the mode 0x50003080, the records left
  // after a stop 0x50003084, the index 0x50003088, a once-flag 0x5000308c
  [0x5015d694, 1], [0x5015d69b, 1], [0x5015d6a7, 1], [0x5015d6ae, 1], [0x5015d6b4, 1], [0x5015d6c3, 1],
  // the log's start 0x5015d6f0 (the state 1) and its first record 0x5015d74e (the state and the index)
  [0x5015d706, 1], [0x5015d70d, 1], [0x5015d7ad, 1], [0x5015d7b3, 1],
  // the pools' init 0x5015e054: for each of the four (of 200, 100, 13 and 4 entries, 0x5000309c, a4, ac, b4)
  // 0x5015e58c clears four halfwords: the free list's head, the entries in use, the largest request, the most in use
  [0x5015e58d, 4], [0x5015e58f, 4], [0x5015e592, 4], [0x5015e595, 4], [0x5015e0d2, 1],
  // two entries taken from the first pool (0x5015e0db)
  [0x5015e11a, 2], [0x5015e13f, 2], [0x5015e155, 2], [0x5015e167, 1],
];

const hex = (v) => '0x' + (v >>> 0).toString(16);
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
// faults: {doc: cpuFaultsDoc(), sites: flashRamSites(), div0: div0Sites(), expect: [{id, at, why, pc} or {id, sites,
// why}]}, the expected ones at run time -> {problems, notes}. A listed assumption must be hit, at its one instruction
// or at its sites, each its number of times; any other hit is a problem, but A-LVFETCH's, which is noted
export function heldFaults(faults) {
  const problems = [], faulted = [], notes = [], hits = faults?.doc?.hits ?? {}, expect = faults?.expect ?? [];
  // (the divides between the first and the last at the listed one)
  const others = (e) => (e.id === 'A-CPU-DIV0' ? faults.div0 ?? [] : []).filter(([pc]) => hex(pc) !== e.pc);
  for (const e of expect) {
    const h = hits[e.id];
    if (e.sites) {
      const got = new Map(faults.sites ?? []), want = new Map(e.sites), sum = e.sites.reduce((n, [, k]) => n + k, 0);
      const off = [...new Set([...want.keys(), ...got.keys()])].filter((pc) => (want.get(pc) ?? 0) !== (got.get(pc) ?? 0));
      if (off.length || (h?.count ?? 0) !== sum) problems.push(`cpu faults: ${e.id} ${h?.count ?? 0} x, expected ${sum} (${e.why})${off.length ? `; ${off.slice(0, 6).map((pc) => `at ${h8(pc)} ${got.get(pc) ?? 0} x, expected ${want.get(pc) ?? 0}`).join(', ')}${off.length > 6 ? `, and ${off.length - 6} more places` : ''}` : ''}; update CPU_FAULTS`);
      else faulted.push(`${e.id} ${sum} x at ${want.size} places from ${h.first_pc} to ${h.last_pc}, expected: ${e.why}`);
    } else if (e.pc === null) problems.push(`cpu faults: ${e.id} expected at ${e.at}, which the image does not have; update CPU_FAULTS`);
    else if (!h) problems.push(`cpu faults: no ${e.id} at ${e.pc}, expected (${e.why}); update CPU_FAULTS`);
    else if (h.first_pc !== e.pc || h.last_pc !== e.pc || others(e).length) problems.push(`cpu faults: ${e.id} from ${h.first_pc} to ${h.last_pc}, expected at ${e.pc} alone (${e.why})${others(e).map(([pc, n]) => `; at ${h8(pc)} ${n} x`).join('')}`);
    else faulted.push(`${e.id} ${h.count} x at ${e.pc} (${typeof e.at === 'number' ? hex(e.at) : e.at}), expected: ${e.why}`);
  }
  const named = ([id, h]) => `${id} ${h.count} x from ${h.first_pc} to ${h.last_pc}`;
  const unlisted = Object.entries(hits).filter(([id]) => !expect.some((e) => e.id === id));
  const fetches = unlisted.filter(([id]) => id === 'A-LVFETCH'), other = unlisted.filter(([id]) => id !== 'A-LVFETCH');
  if (fetches.length) notes.push(`memory model: ${fetches.map(named).join(', ')} (FIDELITY 3.6, not held)`);
  if (other.length) problems.push(`cpu faults: ${other.map(named).join(', ')}, not in CPU_FAULTS (an unverified value, or a store into CPU 0's page, on the path)`);
  if (faults?.doc?.mode !== 'lenient') problems.push(`cpu faults: mode ${faults?.doc?.mode}, want the default lenient`);
  if (faulted.length) notes.push(`assumed ${faulted.join('; ')}`);
  return { problems, notes };
}
