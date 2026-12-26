// A patch overlay in the lab (env.patchRanges: the bytes of the run-time image a patch overlay changed, sorted
// [offset, length] ranges, src/fw/expand.mjs overlayImage's changed). Ports, facts and the lab's hooks were written
// against the stock block, so the lab checks where they meet the patched bytes. "On patched bytes" is said of an
// address whose instruction (its length from the opcode, src/core/cpu.mjs insnLength; an opcode a patch changed is
// itself a changed byte) overlaps a changed byte, for a code address (a hook's pc, a task's entry, an address in the
// disassembly notation); for a run-time data address, of its byte, or of its 4 bytes for a fact known to name a
// 32-bit word (WORD_FACTS: the section loader's end words).
//   the hook rule    a lab hook reached at a pc on patched bytes stops the session (PatchHooked, from src/lab/hle.mjs
//                    _loop1): its stand-in would run in place of the patched code, so the session would not be
//                    running the firmware it claims to. A pass-through observer (src/lab/hle.mjs hook's pass: it
//                    reads and records, then single-steps the instruction at pc) is exempt: the patched bytes run
//   H-PATCHTASK      a task start whose entry is on patched bytes is taken (src/lab/kernel.mjs LabTask._task_start):
//                    a task the patch made (no stock task's code is there), run natively and listed
//   H-MODCODE        code a modification loads from the card into RAM past the main block (env.modCode, --mod-code): a
//                    task start whose entry lies in a range the caller names, or a cache flush called from one, is
//                    taken as H-PATCHTASK and H-PATCHFLUSH take the patch's own. The lab cannot tell such code from a
//                    stock task it has not read, so the ranges are given, never guessed (ModCode below)
//   patchAudit       after the bring-up (src/lab/player.mjs, host/navcli.mjs): the lab hooks installed then on patched
//                    bytes (each would stop the session when reached; pass-through observers are left out), and the
//                    addresses the lab names (src/fw/model.mjs seenAddresses: those the port moved and those it left at
//                    E143's value, but none it found no place for) and the model's facts (src/fw/ports.mjs FACTS) on
//                    patched bytes: the lab calls or reads the patched bytes there, which is reported, not refused. The
//                    port reads src/'s comments too, so an address only a comment names is listed as well. On E143
//                    (since 2026-12-24; ported was null) the same addresses as they are, and the E143 values of
//                    src/fw/facts-const.mjs, under the constant's name
//   unloadedRuns     the changed bytes that lie where the boot does not load (S-STALERAM's gaps, src/lab/sim.mjs
//                    loadedRanges): on the camera they never reach DRAM; and, a class of their own, those where it is
//                    not shown to load (bootLoads' unshown, ?): no copy the lab reads puts them in DRAM. Code there
//                    stops the session when it runs; data there reads the fill, which nothing reports (reads of a gap
//                    are not watched), so the hosts report these at the start, before anything runs (startUnloaded),
//                    and the audit carries them
//   sec_ready        with --sec-ready (env.secReady, src/lab/secready.mjs): the static section-order pass, which the
//                    hosts run at the start against the stock image (startSecReady; env.secReady.static), and the
//                    run-time watch's records (the Simulator's secReady), live: the patched instructions that ran in
//                    a section whose stage bit was clear; as secReadyReport's {static, watched, findings by class}
import { insnLength } from '../core/cpu.mjs';
import { cached } from '../fw/facts-const.mjs';
import { FirmwareError, ValueError } from './errors.mjs';
import { IMAGE_BASE, IMAGE_END, MODEL, ON_LAB_MODEL, fact, placeOf, seenAddresses } from '../fw/model.mjs';
import { FACTS } from '../fw/ports.mjs';
import * as NAMED from '../fw/facts-const.mjs';
import { SECTIONS_E143, SECTION_TIERS_E143, BOOT_E143 } from '../fw/facts-const.mjs';
import { bootLoads } from '../fw/sections.mjs';
import { SecReadyAudit, secLayout, secOrder, secReadyLine, secReadyReport } from './secready.mjs';
import { hex8 } from '../util/hex.mjs';

// The build's section loader (fact 'sections', src/fw/facts.mjs sectionLoader), or null where its rule reads none
export const sectionsFact = () => fact('sections', SECTIONS_E143) ?? null;
// The loaded-ranges mode (S-STALERAM): env.loaded 'on', 'off' or 'auto' (absent: auto, on for patched firmware,
// env.patch, the overlay summary --patch and --main both give, on a body whose section loader the rule reads (E143,
// E146, E147; since 2026-12-23 E125, E130, E133, E137, E140 and E142, since 2026-12-24 E139, E144, E148, E134, E145,
// E129 and E132 too: all but the E118 family), else off). Returns null when off, else what the boot loads of env.rom
// (src/fw/sections.mjs bootLoads: read from the image in use, a patched end word's value included). 'on' on a body
// without the rule throws.
export function loadedRanges(env) {
  const mode = env.loaded ?? 'auto';
  if (!['on', 'off', 'auto'].includes(mode)) throw new ValueError(`loaded ${mode}: on, off or auto`);
  const f = sectionsFact(), known = f !== null;
  if (mode === 'off' || (mode === 'auto' && (!env.patch || !known))) return null;
  if (!known) throw new ValueError(`--loaded on: this build holds no section loader the rule reads (src/fw/facts.mjs sectionLoader), so what its boot loads is not known`);
  return bootLoads(env.rom, IMAGE_BASE, f, IMAGE_END);
}

// The --sec-ready watch for an env (src/lab/secready.mjs SecReadyAudit): the overlay's changed bytes in the sections
// read from env.rom; refused (ValueError) without an overlay, on a body whose section loader or stage word the lab does
// not read (E118, E120 and E122), and on one whose start tasks' order is not (fact section_tiers)
export function secReadyWatch(env) {
  if (!env.patchRanges) throw new ValueError('--sec-ready: no patch overlay (--patch or --main) to watch');
  const f = sectionsFact(), stage = f === null ? null : fact('boot', BOOT_E143)?.stage ?? null;
  if (f === null || stage === null) throw new ValueError('--sec-ready: this build holds no section loader and stage word the lab reads (src/fw/facts.mjs sectionLoader, bootState)');
  const tiers = fact('section_tiers', SECTION_TIERS_E143) ?? null;
  if (tiers === null) throw new ValueError(`--sec-ready: the order ${MODEL}'s start tasks wait for its sections in is not read (src/fw/facts.mjs sectionOrder)`);
  return new SecReadyAudit(secLayout(env.rom, IMAGE_BASE, f, stage, tiers), env.patchRanges);
}

// The RAM a modification loads its own code into (env.modCode: [[lo, hi], ...], run-time addresses, either DRAM view,
// hi exclusive), or null without one. Each range lies in DRAM and outside the main block's image: a task there is a
// patch overlay's matter (PatchRanges), and naming a range of the image would let any stock task start.
const DRAM_LO = 0x60000000, DRAM_HI = 0x80000000;
export class ModCode {
  constructor(ranges, { base = IMAGE_BASE, end = IMAGE_END } = {}) {
    this.ranges = ranges.map(([lo0, hi0]) => {
      const lo = cached(lo0 >>> 0) >>> 0, hi = lo + (hi0 - lo0), name = `${hex8(lo0)}-${hex8(hi0)}`;
      if (!(hi0 > lo0)) throw new ValueError(`mod code ${name}: an empty range`);
      if (lo < DRAM_LO || hi > DRAM_HI) throw new ValueError(`mod code ${name}: not in DRAM (${hex8(DRAM_LO)}..${hex8(DRAM_HI)}, or its uncached view)`);
      if (lo < end >>> 0 && hi > base >>> 0) throw new ValueError(`mod code ${name}: overlaps the main code block (${hex8(base)}..${hex8(end)}), whose changes --patch gives`);
      return [lo, hi];
    });
  }
  has(address) { const a = cached(address >>> 0) >>> 0; return this.ranges.some(([lo, hi]) => a >= lo && a < hi); }
}
// '0xLO-0xHI' as [lo, hi], or null
export function modCodeRange(text) {
  const m = /^(0x[0-9a-f]{1,8})-(0x[0-9a-f]{1,8})$/i.exec(text);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16)] : null;
}

export class PatchHooked extends FirmwareError {}

const CODE = 0x50000000;

// The changed ranges of one overlay over an image (the run-time image whose offset 0 is the main block's byte 0, base
// its run-time address)
export class PatchRanges {
  constructor(ranges, image, base = IMAGE_BASE) {
    this.ranges = ranges; this.image = image; this.base = base >>> 0;
    this.seen = new Map();             // the hook rule's verdict per pc
  }
  // the first range overlapping [off, off + len), or null
  hit(off, len) {
    const r = this.ranges;
    let lo = 0, hi = r.length;
    while (lo < hi) {                  // the first range that ends after off
      const mid = (lo + hi) >> 1;
      if (r[mid][0] + r[mid][1] <= off) lo = mid + 1; else hi = mid;
    }
    return lo < r.length && r[lo][0] < off + len ? r[lo] : null;
  }
  // the range the instruction at image offset off overlaps, or null (off outside the image: null)
  insnAt(off) {
    if (off < 0 || off >= this.image.length) return null;
    const op = this.image[off];
    return this.hit(off, insnLength(op, op >= 0xf0 && op <= 0xfe && op !== 0xf7 ? this.image[off + 1] : 0));
  }
  // a run-time code address (a hook's pc, a task's entry)
  code(address) { return this.insnAt(((address >>> 0) - this.base) | 0); }
  // the hook rule: a lab hook reached at pc (run-time); pass, a pass-through observer (src/lab/hle.mjs hook), is let be
  refuseHook(pc, name, pass = false) {
    if (pass) return;
    let r = this.seen.get(pc);
    if (r === undefined) this.seen.set(pc, r = this.code(pc));
    if (r !== null) {
      throw new PatchHooked(`lab hook ${name} reached at ${hex8(pc)} (disasm ${hex8(pc - this.base + CODE)}), on bytes the patch overlay changed (body ${hex8(r[0])}+${r[1]}): the lab's stand-in would run in place of the patched code`);
    }
  }
}

// The audit's rules on given tables (patchAudit's, or a test's): ranges a PatchRanges; hooks [[run-time pc, name,
// pass]] (pass: a pass-through observer, left out: the patched bytes run under it); ports {model address: [E143
// addresses]} or null; facts [[path, value, width]] or null (width: the bytes a run-time data address names, 1 when
// left out); len the main block's length.
// {hooks: [{at (disasm), name}], ported: [{at, e143: [...]} | {at, fact}] or null}
export function auditTables(ranges, { hooks, ports, facts, len }) {
  const base = ranges.base, out = { hooks: [], ported: ports === null && facts === null ? null : [] };
  const hooked = new Set();
  for (const [pc, name, pass] of hooks) {
    if (pass || ranges.code(pc) === null) continue;
    hooked.add(pc - base + CODE >>> 0);
    out.hooks.push({ at: hex8(pc - base + CODE), name });
  }
  out.hooks.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  // an address on patched bytes: in the disassembly notation the instruction there, at run time the width bytes from it
  const on = (v, width = 1) => {
    v >>>= 0;
    if (v >= CODE && v < CODE + len) return !hooked.has(v) && ranges.insnAt(v - CODE) !== null;
    if (v >= base && v < base + len) return !hooked.has(v - base + CODE >>> 0) && ranges.hit(v - base, width) !== null;
    return false;
  };
  if (out.ported !== null) {
    for (const [at, from] of Object.entries(ports ?? {})) if (on(Number(at))) out.ported.push({ at: hex8(Number(at)), e143: from.map(hex8) });
    for (const [path, v, width] of facts ?? []) if (on(v, width)) out.ported.push({ at: hex8(v), fact: path });
  }
  return out;
}

// The facts known to name a 32-bit word, by path: their whole word is checked (a patch may change its bytes +1..+3
// alone, as caduceus-om3's raise of an end word does, their report). sections.ends: the section loader's end words,
// which src/fw/sections.mjs bootLoads reads as u32. Any other fact is checked at its first byte
const WORD_FACTS = /^(?:sections|SECTIONS_E143)\.ends\[\d+\]$/;

// [[path, value, width]] of every number in a FACTS entry (width 4 for WORD_FACTS, else 1)
export function factLeaves(x, path = '', out = []) {
  if (typeof x === 'number') out.push([path, x, WORD_FACTS.test(path) ? 4 : 1]);
  else if (Array.isArray(x)) x.forEach((v, i) => factLeaves(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) factLeaves(v, path ? `${path}.${k}` : k, out);
  return out;
}

// The tables patchAudit checks on this body, for auditTables: {ports: {address here: [the E143 addresses the lab names
// it by]}, facts: factLeaves' of the model's facts, on E143 of the named constants (src/fw/facts-const.mjs)}
export function auditedAddresses() {
  const ports = {};
  for (const from of seenAddresses()) {
    const { to } = placeOf(from);
    if (to !== null) (ports[to] ??= []).push(from);
  }
  return { ports, facts: factLeaves(ON_LAB_MODEL ? { ...NAMED } : FACTS[MODEL] ?? {}) };
}

// After the bring-up: the audit of lab's hooks and of this model's ports and facts against the overlay of its HLE
// (src/lab/hle.mjs patch), or null without one
export function patchAudit(lab) {
  const ranges = lab.patch;
  if (!ranges) return null;
  const { ports, facts } = auditedAddresses();
  const hooks = [...lab.hooks].map(([pc, [, name, pass]]) => [pc, name, pass === true]);
  const a = auditTables(ranges, { hooks, ports, facts, len: lab.image.length });
  const w = lab.sim?.secReady ?? null;
  return { ...a, unloaded: unloadedRuns(ranges.ranges, lab.sim?.loads ?? null, ranges.base),
    ...(w ? { sec_ready: secReadyReport(lab.env?.secReady?.static ?? null, w.findings) } : {}) };
}

// --sec-ready at a host's start (host/navcli.mjs, host/labworker.mjs, host/session.mjs): the static section-order pass
// (src/lab/secready.mjs secOrder) of an overlay (checks/lib/env.mjs patchedFirmware's {rom, changed}) against the
// stock run-time image, as the lab's env.secReady ({static}); refused (ValueError) as the watch is (secReadyWatch)
export function startSecReady(fw, stock) {
  if (!fw) throw new ValueError('--sec-ready: no patch overlay (--patch or --main) to watch');
  const w = secReadyWatch({ rom: fw.rom, patchRanges: fw.changed });
  return { static: secOrder(fw.rom, stock, w.layout, fw.changed) };
}

// The pieces of the changed ranges (changed: sorted [offset, length] of the run-time image) that lie in the gaps of loads
// or in its unshown ranges (src/lab/sim.mjs loadedRanges' result; null, the loaded-ranges mode off: null, nothing
// checked), base the block's run-time address: [{at, len, n, end, word}] for a gap's piece, its run-time address and
// length, its section, that section's loaded end and the end word that holds it; [{at, len, unshown, lo, hi, copy}]
// for a piece not shown loaded, unshown the range's kind (bootLoads: 'head', 'stored'), lo and hi the range, copy the
// site of the head copy whose end bounds it (or null). Gaps' pieces first, each class in address order. A changed byte
// the reset head copies to RAM elsewhere (loads.out: the flash-copy family's .data) is loaded, at the copy's address:
// both the source and the copy are left out.
export function unloadedRuns(changed, loads, base = IMAGE_BASE) {
  if (!loads) return null;
  const out = [], not = [];
  let pieces = changed.map(([off, len]) => [(base >>> 0) + off, (base >>> 0) + off + len]);
  for (const c of loads.out ?? []) {
    for (const [from, to] of [[c.lo, c.hi], [c.dst, c.dst + c.hi - c.lo]]) pieces = pieces.flatMap(([lo, hi]) => [[lo, Math.min(hi, from)], [Math.max(lo, to), hi]].filter(([a, b]) => a < b));
  }
  for (const [lo, hi] of pieces) {
    for (const g of loads.gaps) {
      const a = Math.max(lo, g.lo), b = Math.min(hi, g.hi);
      if (a < b) out.push({ at: hex8(a), len: b - a, n: g.n, end: hex8(g.end), word: hex8(g.word) });
    }
    for (const u of loads.unshown ?? []) {
      const a = Math.max(lo, u.lo), b = Math.min(hi, u.hi);
      if (a < b) not.push({ at: hex8(a), len: b - a, unshown: u.kind, lo: hex8(u.lo), hi: hex8(u.hi), copy: u.copy ? hex8(u.copy.at) : null });
    }
  }
  return [...out, ...not];
}

// At a host's start, before any lab (host/playcli.mjs, host/navcli.mjs, bin/debug.mjs): unloadedRuns of an overlay
// (checks/lib/env.mjs patchedFirmware's {rom, summary, changed}) in the loaded-ranges mode loaded ('auto', 'on',
// 'off'), resolved as the lab resolves it; undefined where that mode is refused (--loaded on on a body without the
// rule: the lab reports it)
export function startUnloaded(fw, loaded) {
  let loads;
  try { loads = loadedRanges({ rom: fw.rom, patch: fw.summary, loaded }); } catch (e) {
    if (e instanceof ValueError) return undefined;
    throw e;
  }
  return unloadedRuns(fw.changed, loads);
}

// unloadedRuns' result as words (the start line, auditLine)
// (the unshown class stated on its own: the line never calls a byte there clean)
export function unloadedLine(u) {
  if (u === null) return 'the loaded ranges not checked (the loaded-ranges mode off)';
  if (!u.length) return 'no patched byte where the boot does not load or is not shown to load';
  const gaps = u.filter((x) => !x.unshown), not = u.filter((x) => x.unshown);
  const some = (list, word) => list.slice(0, 8).map(word).join(', ') + (list.length > 8 ? `, and ${list.length - 8} more` : '');
  const parts = [];
  if (gaps.length) parts.push(`${gaps.length} patched range(s) where the boot does not load, stale RAM on the camera (code there stops the session; data there reads S-STALERAM's fill, unreported): ${some(gaps, (x) => `${x.at}+${x.len} (past section ${x.n}'s loaded end ${x.end}, its end word at ${x.word})`)}`);
  if (not.length) parts.push(`${not.length} patched range(s) where the boot is not shown to load (?), stale RAM on the camera unless a boot stage the lab does not read loads them (code there stops the session; data there reads S-STALERAM's fill, unreported): ${some(not, (x) => `${x.at}+${x.len} (in ${x.lo}..${x.hi}, ${x.unshown === 'head' ? "past the reset head's copies, below section 1" : 'up to an end the reset head stores and never loads'}${x.copy ? `, after the head copy at ${x.copy}` : ''})`)}`);
  return parts.join('; ');
}

// The audit as one line (host/navcli.mjs; the play status carries the object)
export function auditLine(a, tasks = []) {
  const hooks = a.hooks.length ? `${a.hooks.length} lab hook(s) on patched bytes, each stopping the session when reached: ${a.hooks.map((h) => `${h.name} ${h.at}`).join(', ')}` : 'no lab hook on patched bytes';
  const ported = a.ported === null ? 'ports and facts not audited'
    : a.ported.length ? `${a.ported.length} ported address(es) or fact(s) on patched bytes, which the lab calls or reads as patched: ${a.ported.map((p) => p.fact ? `${p.at} (fact ${p.fact})` : `${p.at} (E143 ${p.e143.join(', ')})`).join(', ')}`
      : 'no ported address or fact on patched bytes';
  const unloaded = a.unloaded === undefined ? '' : `; ${unloadedLine(a.unloaded)}`;
  const sec = a.sec_ready ? `; ${secReadyLine(a.sec_ready)}` : '';
  return `${hooks}; ${ported}${unloaded}${tasks.length ? `; H-PATCHTASK: ${tasks.join(', ')}` : ''}${sec}`;
}
