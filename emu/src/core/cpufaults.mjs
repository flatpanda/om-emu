// The CPU's strictness faults as named assumptions (emu/ARCHITECTURE.md C01, emu/FIDELITY-NOTES.md 3.2): every place
// where step() (cpu.mjs) or an inline form (interp.mjs) stopped on something the ISA defines loosely or leaves
// unspecified. Three modes, set per machine (createMachine's cpuFaults option):
//   - lenient (the default since 2026-12-02, FIDELITY 3.6): the instruction completes with the assumption's value, and
//     the hit is counted (first and last pc);
//   - strict: each such case is the fault it always was (code 6 for the base ISA, code 1 for the UDF float unit), so a
//     reverse-engineering run stops where the firmware relies on an unspecified result (bin/debug.mjs and the checks
//     that test the faults, check_isa's vectors among them, pin it);
//   - report: lenient, and where the CPU still stops (an unmapped access, a misaligned one, an unknown opcode: faults 2,
//     3 and 1) the lab runs the firmware's own NMI handler for the failed step's text (src/lab/nmi.mjs S-NMIREPORT). D,
//     E143: the vector 0x60030008 (0x5000efe8) jumps to 0x5000f0f4, which saves the registers to 0x50000030.. and the
//     frame's PSW, pc and sp to 0x50000008, 0x5000000c and 0x50000004 and calls 0x500399ef: the sub-CPU's watchdog set
//     to 1 s, the core, the pc, the PSW, the registers, the running task's id, (0x8900) and (0x8044), then the names of
//     their bits (0x8900: 1 EXT_NMI, 2 WATCHDOG, 4 FATAL_SYSTEM_ERROR; under 4, 0x8044: 4 MISSA_ERROR, 8 UNIMP_ERROR,
//     32 MEM_ERROR, 512 UNIMPEX_ERROR) and a branch to itself at 0x50039c14.
// Evidence tags as in docs/README: D read from code or data, X executed, I inference, M the MN103 manual.
// The hot paths do not pay for this: every call sits on the branch that used to throw.
//
// Since 2026-12-02 also the memory-model artefacts (FIDELITY 3.6): a store into CPU 0's page 0x5000 (A-FLASHRAM, mem.mjs
// slowSt, and the interrupt entry's pushes, cpu.mjs execInterrupt) and a fetch through the bus window onto a live-view
// range (A-LVFETCH, mem.mjs cbIo, src/dev/bus.mjs); their `fault` is the stop they replace (2, or 'unported').
//
// Counts are realm-wide (one machine per realm, F01) since the last resetCpuFaultHits(); a machine's creation does not
// reset them, so a player's sessions add up. They are diagnostics: snapshots do not carry them.

export const CPU_FAULT_MODES = ['strict', 'lenient', 'report'];

// The registry: id, the fault it replaces, the cases, the lenient value and its evidence.
export const CPU_ASSUMPTIONS = [
  { id: 'A-CPU-UNDEF', fault: 6,
    cases: 'a flag consumer (Bcc, Lcc, ADDC, SUBC, ROL, ROR, udf21) reads a flag the last producer left undefined (docs/mn10300-isa-spec.md 2.3, 8 item 3)',
    value: 'the flag keeps the value it had before the producer (the lab\'s deterministic choice; the flag stays marked undefined)',
    evidence: 'M: the flag is "undefined" after ASL/ASR/LSR, MUL/MULU, DIV/DIVU and the UDF arithmetic, so hardware reads some value; which one is I' },
  { id: 'A-CPU-PSWDELAY', fault: 6,
    cases: 'a flag consumer, MOV PSW,Dn or AND/OR imm16,PSW within two instructions of an explicit PSW write (MOV Dm,PSW, AND/OR imm16,PSW; isa spec 2.4, 8 item 4)',
    value: 'the PSW as written (sequential semantics)',
    evidence: 'M ch.3 2.4: the write takes effect "delayed for two instructions at most", so the reader sees the old or the new value; the new one is I (the firmware pads or reaches a non-reader in every reachable case, isa spec 2.4, D)' },
  { id: 'A-CPU-PSWRSV', fault: 6,
    cases: 'MOV Dm,PSW, OR imm16,PSW or RTI\'s popped PSW sets a reserved bit (0xC0F0; isa spec 4.11, 8 item 2)',
    value: 'the reserved bits stay 0 (the write to them is ignored)',
    evidence: 'M p.5 draws bits 4-7 and 14-15 as "0"; that a write cannot set them is I' },
  { id: 'A-CPU-DIV0', fault: 6,
    cases: 'DIV or DIVU by a divisor of 0 (isa spec 4.6, 8 item 1)',
    value: 'V = 1; Dn and MDR unchanged; N, Z and C keep their values and are marked undefined',
    evidence: 'M (DIV/DIVU flag table): V = 1, Dn, MDR, N and Z undefined; unchanged registers are I (FIDELITY 3.2: E144 0x5032574f and E118 0x50535c40 meet it; a hardware capture would settle the value)' },
  { id: 'A-CPU-DIVOVF', fault: 6,
    cases: 'DIV whose quotient is outside int32 (INT64_MIN / -1 included), DIVU whose quotient is 2^32 or more (isa spec 4.6, 8 item 1)',
    value: 'V = 1; Dn and MDR unchanged; N, Z and C keep their values and are marked undefined',
    evidence: 'M: V = 1 on overflow, the results undefined; unchanged registers are I' },
  { id: 'A-UDF-IEEE', fault: 1,
    cases: 'udf02-05 (fadd, fsub, fmul, fdiv) with a NaN, infinite or subnormal operand, a divisor of +-0, or a result that overflows, underflows or is subnormal (docs/om1-udf-spec.md 3)',
    value: 'IEEE 754 binary32 with round-to-nearest-even and gradual underflow, no trap; every NaN result is the default quiet NaN 0x7fc00000',
    evidence: 'X: on normal values the unit matches binary32 RNE (udf spec rows 7-13, the libm probe); the special cases as IEEE 754 are I (no documentation of the unit), the NaN encoding is I' },
  { id: 'A-UDF-FCMP', fault: 1,
    cases: 'udf06 (float compare) with a NaN, infinite or subnormal operand (udf spec row 11)',
    value: 'infinities and subnormals compare by value; an unordered compare (a NaN) gives Z = 0, N = 0, V = 0, C = 1',
    evidence: 'D: the > and >= compare stubs (0x5002b308, 0x5002b31c on E143) test C after udf06 and then force a "less" result, which makes an unordered > or >= false as C requires, and with Z = N = V = 0 the stubs without that test give false for <, <= and == too; the hardware\'s flags are I' },
  { id: 'A-UDF-F2I', fault: 1,
    cases: 'udf14 128 (float to int32) of a NaN, an infinity, or a finite value below -2^31 (udf spec row 13)',
    value: '0x7fffffff',
    evidence: 'D: (unsigned)f at 0x5002b114 on E143 takes its software path only when udf14 128 returns 0x7fffffff, and that path classifies NaN (result 0) and infinity (result 0xffffffff) (0x5002b194), so the code expects those inputs to come back as 0x7fffffff (as a MIPS-style invalid result does); X-backed for finite x >= 2^31 already (udf spec); the negative overflow is I' },
  // The memory-model artefacts (FIDELITY 3.6, 2026-12-02): where the lab's memory map, not the ISA, stopped the CPU.
  { id: 'A-FLASHRAM', fault: 2,
    cases: 'a CPU store (step(), an inline form, or the interrupt entry\'s pushes) into 0x50000000..0x5000ffff on CPU 0, where the lab maps the flash view (FIDELITY 3.6); the rest of the flash view, 0x50010000..0x51ffffff, still faults 2 in both modes, the entry\'s pushes there too in this mode (strict keeps their silent drop, a QEMU artefact)',
    value: 'the store writes the page, which from then on reads back what was stored: CPU 0\'s local RAM, as the other cores\' (A-COREPAGE), its bytes before the first store the flash view\'s',
    evidence: 'D: every core stores into that page on the camera (docs/om1-cores-spec.md 3.4: CPU 0\'s reset sp 0x500007fc and its 4 KiB copy to 0x50002000 at 0x500001fe, PWR_STANDBY\'s stack 0x50000080..0x50000880; the NMI path\'s store to 0x50000008, docs/mn10300-isa-spec.md 11.2), so it is writable there; the page\'s size (64 KiB, as A-COREPAGE) and its bytes before a store are I' },
  { id: 'A-LVFETCH', fault: 'unported',
    cases: 'a code fetch through the bus window 0xB8000000 onto a live-view bank range (src/dev/bus.mjs; FIDELITY 3.6)',
    value: 'the range\'s bytes, as a data load through the window reads them (the window\'s RAM alias, A17); each such instruction runs on its own, through step(), never cached (as an instruction on the lab stub\'s readable range), and counts once',
    evidence: 'I: the window is an alias of bus memory for loads and stores (D, its register 0x98100058, A17), and nothing distinguishes a fetch from a load there; no firmware path is known to execute from it' },
];
export const A_UNDEF = 0, A_PSWDELAY = 1, A_PSWRSV = 2, A_DIV0 = 3, A_DIVOVF = 4, A_UDF_IEEE = 5, A_UDF_FCMP = 6, A_UDF_F2I = 7;
export const A_FLASHRAM = 8, A_LVFETCH = 9;
CPU_ASSUMPTIONS.forEach((a, k) => { a.k = k; });

let LENIENT = true, MODE = 'lenient';
const N = CPU_ASSUMPTIONS.length;
const HITS = new Float64Array(N), FIRST = new Int32Array(N), LAST = new Int32Array(N);
// A-FLASHRAM's stores by instruction (pc -> count): code that keeps its variables in the page stores from several places,
// which the first and last pc do not tell apart (checks/lib/heldfaults.mjs holds them). A-CPU-DIV0's too: a divide on
// the way is not seen where a known one runs before and after it (E118's record time, X)
const SITES = new Map(), DIV0_SITES = new Map();

// The mode from an option value: 'strict', 'lenient', 'report', or undefined / null (lenient, the default).
export function cpuFaultMode(opt) {
  if (opt === undefined || opt === null) return 'lenient';
  if (!CPU_FAULT_MODES.includes(opt)) throw new Error(`cpu-faults ${opt}: one of ${CPU_FAULT_MODES.join(', ')}`);
  return opt;
}
export function setCpuFaults(mode) { MODE = cpuFaultMode(mode); LENIENT = MODE !== 'strict'; }
// 'lenient' or 'strict': what an unspecified case does (report is lenient there)
export function cpuFaults() { return LENIENT ? 'lenient' : 'strict'; }
export function resetCpuFaultHits() { HITS.fill(0); FIRST.fill(0); LAST.fill(0); SITES.clear(); DIV0_SITES.clear(); }

// assume(k, pc): the case of assumption k at pc. Strict: false, and the caller raises its fault. Lenient: the hit is
// counted and true is returned, and the caller goes on with the assumption's value.
export function assume(k, pc) {
  if (!LENIENT) return false;
  if (HITS[k]++ === 0) FIRST[k] = pc;
  LAST[k] = pc;
  const sites = k === A_FLASHRAM ? SITES : k === A_DIV0 ? DIV0_SITES : null;
  if (sites) sites.set(pc >>> 0, (sites.get(pc >>> 0) ?? 0) + 1);
  return true;
}

// {id: count} of the assumptions hit so far (the per-step deltas of host/session.mjs).
export function cpuFaultCounts() {
  const out = {};
  for (let k = 0; k < N; k++) if (HITS[k]) out[CPU_ASSUMPTIONS[k].id] = HITS[k];
  return out;
}

// [[pc, count], ...]: A-FLASHRAM's stores by instruction (run time), in the order each first ran
export function flashRamSites() { return [...SITES]; }
// and A-CPU-DIV0's divides
export function div0Sites() { return [...DIV0_SITES]; }

// {mode, hits: {id: {count, first_pc, last_pc}}}: only the assumptions hit (session status, session.json).
export function cpuFaultsDoc() {
  const hits = {};
  const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
  for (let k = 0; k < N; k++) if (HITS[k]) hits[CPU_ASSUMPTIONS[k].id] = { count: HITS[k], first_pc: h8(FIRST[k]), last_pc: h8(LAST[k]) };
  return { mode: MODE, hits };
}
export function cpuFaultsLine(doc = cpuFaultsDoc()) {
  const e = Object.entries(doc.hits);
  return `cpu-faults: ${doc.mode}${e.length ? `; ${e.map(([id, h]) => `${id} ${h.count}x (first at ${h.first_pc})`).join(', ')}` : '; no assumption hit'}`;
}
