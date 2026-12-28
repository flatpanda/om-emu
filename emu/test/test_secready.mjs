// Staged section availability for patched code (--sec-ready, src/lab/secready.mjs; emu/FIDELITY-NOTES.md 7.18, 7.20):
//   secreadyUnits    (firmware-free) the static pass on a made-up image of ten 0x100-byte sections: a hook in section
//                    2 whose cave calls into section 7 is reported, with the hook, the branch and both sections; the
//                    same cave behind a read of the stage word, behind a call of the stage test, or behind a call of a
//                    patched gate routine is not (counted gated); a target in the hook's own tier (section 5) is no
//                    crossing; a cave no hook reaches is not followed; a hook that rewrote a stock call's displacement
//                    alone, and a `mov imm32,a0; calls (a0)`, are read. Control: the gated cave with the word it reads
//                    moved by 8 bytes is reported again. The run-time watch on a made-up memory: a patched instruction
//                    in section 8 with the word's bit 7 clear is recorded once per section and phase (before
//                    S-BOOTSTAGE, then 'never-readied' after staged()), either DRAM view, with its instruction count;
//                    control: the same pc with bit 7 set, and a pc off the patched bytes, record nothing
//                    A made-up E142 (nine sections, its tiers): the hook's call into section 5 is a crossing there; on
//                    E143's tiers, where no start task names section 5, it is listed apart (unread, no crossing), not
//                    behind a stage word read, nor from section 6
//   secreadyOrder    (the blocks unpacked of the 16 bodies of ORDER, no lab) src/fw/facts.mjs sectionOrder: the start
//                    task that names each section and how (a wait or the step's call), the step's and the wait's
//                    addresses and the tiers, against ORDER and the build's fact; the loader tasks' copies played with
//                    their own flag waits come in number order. Controls on copies of E142's block: USTART4's mark
//                    changed, its step of section 6 made one of 7 (named twice), both refused; USTART_L1's wait for
//                    section 6's flag taken out, section 7 is copied second
//   secreadyFirmware (the model's block: E143 here, the others of WANT with OM_EMU_MODEL) the layout read from the image:
//                    the stage word, the copied mask and the stage test and wait (E143 0xa32df1f4, 0xa32df1f8,
//                    0x50024dcf, 0x50024de8; E146 0xa32df2cc, 0xa32df2d0, 0x50024e9a, 0x50024eb3; E147 0xa32de58c,
//                    0xa32de590, 0x50024e19, 0x50024e32; E142 0xa272e41c, 0xa272e420, 0x50025733, 0x5002574c); a call
//                    written over stock code in section 2 to USTART4's first section (E143 6, E142 5) is reported, to
//                    section 4 is not (control); a hook into a cave of section 2's 0xff fill that jumps to that section
//                    or to USTART5's first (E143 8, E142 7) is reported, and not once the cave reads the stage word or
//                    calls the firmware's stage test first (controls). The watch in
//                    a lab (src/lab/hle.mjs) calling a patched `ret` in section 6: recorded with the caller (the
//                    harness's call), not with bit 5 of the stage word set (control); without the option the machine
//                    has no fetch guard and the Simulator no watch
//   secreadyCli      (E143, nav.mjs) --sec-ready without an overlay refused (rc 1); with a one-patch file (a call in
//                    section 2 to section 6) the start line and session.json's patch_audit.sec_ready report the
//                    crossing, and the closing 'sec-ready:' line is printed; control: the same run without
//                    --sec-ready has no sec_ready in its audit
//   node emu/test/test_secready.mjs [--order] [--cli]   (OM_EMU_MODEL=E146, E147, E142, ... for those bodies)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { secOrder, SecReadyAudit, secLayout, sectionOf, tier, secReadyLine, secReadyReport, unreadyRuns, STAGED_LOAD_CLASSES, unreadyTiers, stagedVerdict } from '../src/lab/secready.mjs';
import { stagedUnloadedRanges, StagedLoadSchedule, stageTiers } from '../src/fw/sections.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const rel32 = (from, to) => { const v = (to - from) | 0; return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]; };
const le32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

// ---- firmware-free --------------------------------------------------------------------------------------------
const BASE = 0x60000000, STAGE = 0xa0000f00, COPIED = 0xa0000f04;
const LAYOUT = { base: BASE, stage: STAGE, copied: COPIED, tiers: [0, 0, 0, 0, null, 1, 1, 2, 2, 2], head: [], gates: { test: BASE + 0xf80, wait: BASE + 0xf99 },
  sections: Array.from({ length: 10 }, (_, i) => ({ n: i + 1, start: BASE + 0x100 * i, end: BASE + 0x100 * (i + 1) })) };
const NINE = { ...LAYOUT, tiers: [0, 0, 0, 0, 1, 1, 2, 2, 2], sections: LAYOUT.sections.slice(0, 9) };      // E142's tiers
// A stock image (code 0xcb at the hook sites, 0xff fill in the caves) and a patched copy built by writes
// [[offset, bytes]]; changed: the patched bytes' runs
function build(writes) {
  const stock = new Uint8Array(0x1000).fill(0xff);
  stock.fill(0xcb, 0x100, 0x180);                       // section 2's stock code
  stock.fill(0xcb, 0x000, 0x020);                       // section 1's
  stock.fill(0xcb, 0x500, 0x520);                       // section 6's
  stock.set([0xdd, ...rel32(0x130, 0x010), 0x00, 0x00], 0x130);     // a stock call in section 2 to section 1
  const img = stock.slice();
  for (const [o, b] of writes) img.set(b, o);
  const changed = [];
  for (let i = 0; i < img.length; i++) {
    if (img[i] === stock[i]) continue;
    const last = changed[changed.length - 1];
    if (last && last[0] + last[1] === i) last[1]++; else changed.push([i, 1]);
  }
  return { img, stock, changed };
}
const HOOK = [0x110, [0xdc, ...rel32(0x110, 0x1c0)]];             // section 2: jmp CAVE (0x1c0, section 2's fill)
const callTo = (at, to) => [0xdd, ...rel32(at, to), 0x00, 0x00];
export function secreadyUnits() {
  const T = tester(), { ok, bad } = T;
  const run = (writes, layout = LAYOUT) => { const b = build(writes); return secOrder(b.img, b.stock, layout, b.changed); };
  const show = (r) => JSON.stringify(r);
  // the ungated cave: call into section 7 (0x620)
  const plain = run([HOOK, [0x1c0, callTo(0x1c0, 0x620)]]);
  ok(plain.hooks === 1 && plain.crossings === 1 && plain.gated === 0 && plain.ungated.length === 1 &&
    show(plain.ungated[0]) === show({ at: h8(BASE + 0x1c0), disasm: h8(0x500001c0), from: 2, kind: 'call', target: h8(BASE + 0x620), to: 7, hook: h8(BASE + 0x110) }),
  `the ungated call from a section-2 hook's cave into section 7: ${show(plain)}`);
  // gated: the stage word read first (mov (STAGE),d1, fc a5), the stage test called, a patched gate routine called
  const read = (w) => [0xfc, 0xa5, ...le32(w)];
  const g1 = run([HOOK, [0x1c0, [...read(STAGE), ...callTo(0x1c6, 0x620)]]]);
  const g2 = run([HOOK, [0x1c0, [...callTo(0x1c0, 0xf80), ...callTo(0x1c7, 0x620)]]]);
  const g3 = run([HOOK, [0x1c0, [...callTo(0x1c0, 0x040), ...callTo(0x1c7, 0x620)]], [0x040, [...read(COPIED - 0x40000000), 0xdf, 0x00, 0x00]]]);
  for (const [r, what] of [[g1, 'the stage word read first'], [g2, 'the stage test called first'], [g3, 'a patched gate routine (the copied mask, cached view) called first']]) {
    ok(r.crossings === 1 && r.gated === 1 && r.ungated.length === 0, `${what}: gated, ${show(r)}`);
  }
  // byte-level stage check (btst imm8,(STAGE+1) for sections 9..10) and transitive patched gate helper
  const btst = (w, mask) => [0xfe, 0x02, ...le32(w), mask];
  const g4 = run([HOOK, [0x1c0, [...btst(STAGE + 1, 0x01), ...callTo(0x1c7, 0x820)]]]);
  const g5 = run([HOOK, [0x1c0, [...callTo(0x1c0, 0x040), ...callTo(0x1c7, 0x620)]], [0x040, [...callTo(0x040, 0x060), 0xdf, 0x00, 0x00]], [0x060, [...read(STAGE), 0xdf, 0x00, 0x00]]]);
  ok(g4.crossings === 1 && g4.gated === 1 && g4.ungated.length === 0, `btst on STAGE+1 gates crossing into section 9: ${show(g4)}`);
  ok(g5.crossings === 1 && g5.gated === 1 && g5.ungated.length === 0, `transitive patched gate helper gates crossing: ${show(g5)}`);
  const broken2 = run([HOOK, [0x1c0, [...callTo(0x1c0, 0x040), ...callTo(0x1c7, 0x620)]], [0x040, [...callTo(0x040, 0x060), 0xdf, 0x00, 0x00]], [0x060, [...read(STAGE + 8), 0xdf, 0x00, 0x00]]]);
  ok(broken2.ungated.length === 1 && broken2.ungated[0].target === h8(BASE + 0x620), `control: transitive helper reading another word is ungated: ${show(broken2)}`);
  // control: the word moved by 8 bytes, no gate
  const broken = run([HOOK, [0x1c0, [...read(STAGE + 8), ...callTo(0x1c6, 0x620)]]]);
  ok(broken.ungated.length === 1 && broken.ungated[0].target === h8(BASE + 0x620), `control: the cave reading another word is ungated: ${show(broken)}`);
  // the same tier (section 5), a cave no hook reaches
  const same = run([HOOK, [0x1c0, callTo(0x1c0, 0x420)]]);
  ok(same.crossings === 0 && same.ungated.length === 0, `a call into section 5 from a section-2 hook: no crossing (tier ${tier(LAYOUT, 2)} = ${tier(LAYOUT, 5)}): ${show(same)}`);
  // section 5: its order not read on E143's tiers, USTART4's on E142's
  const same9 = run([HOOK, [0x1c0, callTo(0x1c0, 0x420)]], NINE), four9 = run([HOOK, [0x1c0, callTo(0x1c0, 0x320)]], NINE);
  ok(same9.ungated.length === 1 && same9.ungated[0].to === 5 && same9.unread.length === 0 && four9.crossings === 0, `E142's tiers: a call into section 5 is a crossing, into section 4 is not: ${show(same9)} ${show(four9)}`);
  ok(same.unread.length === 1 && show(same.unread[0]) === show(same9.ungated[0]) &&
    secReadyLine(secReadyReport(same, null)) === `sec-ready: no ungated branch of patched code into a later section (0 crossing(s), all gated); 1 ungated branch(es) into a section whose order is not read (no start task waits for it): ${h8(BASE + 0x1c0)} call -> ${h8(BASE + 0x420)} (section 2 -> 5)`,
  `E143's tiers: the call into section 5 listed as not read: ${secReadyLine(secReadyReport(same, null))}`);
  const read5 = run([HOOK, [0x1c0, [...read(STAGE), ...callTo(0x1c6, 0x420)]]]), late5 = run([[0x500, callTo(0x500, 0x420)]]);
  ok(read5.unread.length === 0 && late5.hooks === 1 && late5.unread.length === 0 && !('unread' in secReadyReport(plain, null).static), `control: behind a stage word read and from section 6 it is not: ${show(read5)} ${show(late5)}`);
  // (a section-2 hook's own cave in section 6, then its call back into 5: the branch's section counts too)
  const back5 = run([[0x110, [0xdc, ...rel32(0x110, 0x540)]], [0x540, callTo(0x540, 0x420)]]);
  ok(back5.hooks === 1 && back5.ungated.length === 1 && back5.ungated[0].to === 6 && back5.unread.length === 0, `control: nor from a cave in section 6 that a section-2 hook reaches: ${show(back5)}`);
  const lone = run([[0x1c0, callTo(0x1c0, 0x620)]]);
  ok(lone.hooks === 0 && lone.crossings === 0, `a cave no hook reaches is not followed: ${show(lone)}`);
  // a stock call's displacement rewritten alone (to section 8), and mov imm32,a0; calls (a0) (to section 9)
  const disp = run([[0x131, rel32(0x130, 0x720)]]);
  ok(disp.ungated.length === 1 && disp.ungated[0].at === h8(BASE + 0x130) && disp.ungated[0].to === 8 && disp.ungated[0].kind === 'call',
    `a hook that rewrote a stock call's displacement: ${show(disp)}`);
  const ind = run([HOOK, [0x1c0, [0xfc, 0xdc, ...le32(BASE + 0x820), 0xf0, 0xf0]]]);
  ok(ind.ungated.length === 1 && ind.ungated[0].kind === 'icall' && ind.ungated[0].to === 9, `mov imm32,a0; calls (a0) into section 9: ${show(ind)}`);
  ok(sectionOf(LAYOUT, 0xa0000150) === 2 && sectionOf(LAYOUT, BASE + 0x1000) === null, 'sectionOf: either DRAM view, outside null');
  ok(/^sec-ready: 1 ungated branch\(es\) of patched code into a later section \(of 1 crossing\(s\), 0 gated\): 0x600001c0 call -> 0x60000620 \(section 2 -> 7\)$/.test(secReadyLine(secReadyReport(plain, null))),
    `secReadyLine: ${secReadyLine(secReadyReport(plain, null))}`);
  // the run-time watch on a made-up memory: the changed bytes at 0x700 (section 8)
  const mem = { [STAGE]: 0x7f, [COPIED]: 0x3ff };
  const read32 = (a) => new Uint8Array(le32(mem[a] ?? 0));
  const w = new SecReadyAudit(LAYOUT, [[0x700, 6]], { read: read32 });
  w.guard(BASE + 0x700, 2); w.guard(BASE + 0x702, 1); w.guard(BASE + 0x702, 1);
  w.guard(BASE + 0x800, 1);                                       // off the patched bytes
  w.staged(0x7f);
  w.guard(0xa0000703, 1);                                         // the uncached view, after S-BOOTSTAGE
  w.guard(BASE + 0x704, 2);
  const f = w.findings;
  ok(f.length === 2 && f[0].kind === 'before-bootstage' && f[0].pc === h8(BASE + 0x700) && f[0].section === 8 && f[0].insns === 2 && f[0].staged === null && f[0].word === '0x0000007f' && f[0].copied === '0x000003ff' &&
    f[1].kind === 'never-readied' && f[1].pc === h8(BASE + 0x703) && f[1].insns === 2 && f[1].staged === '0x0000007f' && f[1].pieces === 1,
  `the watch: one record per section and phase: ${show(f)}`);
  mem[STAGE] = 0xff;
  const w2 = new SecReadyAudit(LAYOUT, [[0x700, 6]], { read: read32 });
  w2.guard(BASE + 0x700, 2);
  ok(w2.findings.length === 0, `control: bit 7 set, nothing recorded: ${show(w2.findings)}`);
  const rp = secReadyReport(plain, f);
  ok(rp.watched && rp.static.crossings === 1 && rp.findings.map((x) => `${x.class} ${x.site}`).join() === `ungated-branch ${h8(BASE + 0x1c0)},unready-run ${h8(BASE + 0x700)},unready-run ${h8(BASE + 0x703)}` &&
    rp.findings[0].addr === h8(BASE + 0x620) && rp.findings[0].branch === 'call' && rp.findings[1].phase === 'before-bootstage' && rp.findings[1].section === 8 && !secReadyReport(null, null).watched,
  `secReadyReport: one findings list by class, site and address: ${show(rp)}`);
  ok(rp.runtime && rp.runtime.records === 2 && rp.runtime.insns === 4 && rp.runtime.pieces === 2 && show(rp.runtime.sections) === '[8]' &&
    rp.runtime.by_phase['before-bootstage'] === 1 && rp.runtime.by_phase['never-readied'] === 1 && rp.runtime.by_phase.cleared === 0 && secReadyReport(plain, null).runtime === null,
  `secReadyReport runtime summary: ${show(rp.runtime)}`);
  ok(unreadyRuns(rp).length === 2 && unreadyRuns(rp, 'before-bootstage').length === 1 && unreadyRuns(rp, 'never-readied').length === 1 && unreadyRuns(rp, 'cleared').length === 0,
    `unreadyRuns helper filters runtime-observed hits from static ungated-branch: ${show(unreadyRuns(rp))}`);
  // cleared phase: bit 5 was set by S-BOOTSTAGE (0x7f), then cleared in memory before patched code in section 6 runs
  mem[STAGE] = 0x5f;
  const w3 = new SecReadyAudit(LAYOUT, [[0x500, 4]], { read: read32 });
  w3.staged(0x7f);
  w3.guard(BASE + 0x500, 2);
  const rp3 = secReadyReport(null, w3.findings);
  ok(w3.findings.length === 1 && w3.findings[0].kind === 'cleared' && rp3.runtime.by_phase.cleared === 1 && unreadyRuns(rp3, 'cleared').length === 1,
    `cleared phase recorded and summarized: ${show(rp3)}`);
  ok(secReadyLine(secReadyReport(plain, f)).includes('; patched code ran in 2 section(s) and phase(s) whose stage bit was clear: 0x60000700 (section 8, 2 instruction(s) in 1 piece(s), word 0x0000007f, caller'), `secReadyLine with runs: ${secReadyLine(secReadyReport(plain, f))}`);
  // staged-load boot-stage section availability: stagedUnloadedRanges, StagedLoadSchedule, stagedCheck, unreadyTiers, stagedVerdict
  const u0 = stagedUnloadedRanges(LAYOUT, 0x00);
  const u3f = stagedUnloadedRanges(LAYOUT, 0x3f);
  const u7f = stagedUnloadedRanges(LAYOUT, 0x7f);
  const u3ff = stagedUnloadedRanges(LAYOUT, 0x3ff);
  ok(u0.length === 10 && u0[0].n === 1 && u0[0].start === BASE && u0[0].end === BASE + 0x100 && u0[9].n === 10 && u0[9].end === BASE + 0xa00,
    `stagedUnloadedRanges(0x00): all 10 sections unloaded: ${show(u0)}`);
  ok(show(u3f.map((r) => r.n)) === '[7,8,9,10]' && u3f[0].start === BASE + 0x600 && u3f[0].end === BASE + 0x700,
    `stagedUnloadedRanges(0x3f): sections 7..10 unloaded: ${show(u3f)}`);
  ok(show(u7f.map((r) => r.n)) === '[8,9,10]' && u7f[0].start === BASE + 0x700 && u7f[0].end === BASE + 0x800 && u7f[0].bit === 7,
    `stagedUnloadedRanges(0x7f): sections 8..10 unloaded (beta2 boot window): ${show(u7f)}`);
  ok(u3ff.length === 0, `stagedUnloadedRanges(0x3ff): all 10 sections loaded, empty: ${show(u3ff)}`);
  ok(show(unreadyTiers(LAYOUT, 0x00)) === '[0,1,2]' && show(unreadyTiers(LAYOUT, 0x1f)) === '[1,2]' &&
    show(unreadyTiers(LAYOUT, 0x3f)) === '[1,2]' && show(unreadyTiers(LAYOUT, 0x7f)) === '[2]' &&
    show(unreadyTiers(LAYOUT, 0x3ff)) === '[]',
  `unreadyTiers across stage masks: 0x00..0x3ff`);
  const sched = new StagedLoadSchedule(LAYOUT);
  ok(show(stageTiers(LAYOUT).map((t) => [t.sections.length, t.mask])) === '[[5,31],[2,127],[3,1023]]' && show(stageTiers(NINE).map((t) => [t.sections.length, t.mask])) === '[[4,15],[2,63],[3,511]]',
    `stageTiers of E143's and E142's tiers: ${show(stageTiers(LAYOUT))} ${show(stageTiers(NINE))}`);
  ok(sched.mask === 0 && !sched.allReady() && sched.isReady(0) && !sched.isReady(1),
    `StagedLoadSchedule initial state: mask=${sched.mask}`);
  sched.advanceTier(0);
  ok(sched.mask === 0x1f && sched.isReady(5) && !sched.isReady(6) && sched.unloadedAt(0xa0000520)?.n === 6,
    `StagedLoadSchedule tier 0 (early): sections 1..5 ready, section 6 unloaded (uncached view)`);
  sched.advanceTier(1);
  ok(sched.mask === 0x7f && sched.isReady(7) && !sched.isReady(8) && sched.unloadedAt(BASE + 0x720)?.n === 8,
    `StagedLoadSchedule tier 1 (middle): sections 1..7 ready, section 8 unloaded`);
  sched.advanceTier(2);
  ok(sched.mask === 0x3ff && sched.allReady() && sched.unloadedRanges().length === 0 && sched.unloadedAt(BASE + 0x720) === null,
    `StagedLoadSchedule tier 2 (late): all 10 sections ready`);
  // synthetic beta2 vs beta3 staged-load verdict:
  // beta2: section 6 hook jumps to patched fw_897j in section 8 (0x720) at stageMask = 0x7f (sections 1..7 ready, 8..10 unloaded)
  const beta2Audit = new SecReadyAudit(LAYOUT, [[0x510, 5], [0x720, 8]], { read: read32 });
  const beta2Hit = beta2Audit.stagedCheck(BASE + 0x720, 0x7f, { from: 6 });
  const beta2V = stagedVerdict(beta2Audit);
  ok(STAGED_LOAD_CLASSES.includes('staged-unready-run') && STAGED_LOAD_CLASSES.includes('staged-ready') &&
    !beta2Hit.ok && beta2Hit.hazard && beta2Hit.class === 'staged-unready-run' && beta2Hit.section === 8 &&
    beta2Hit.tier === 2 && beta2Hit.from === 6 && beta2Hit.fromTier === 1 && beta2Hit.missingBit === 7 &&
    show(beta2Hit.unreadyTiers) === '[2]' && beta2V.verdict === 'boot-order-hazard' && beta2V.hazard &&
    beta2V.count === 1 && show(beta2V.sections) === '[8]' && show(beta2V.tiers) === '[2]',
  `synthetic beta2 (section 6 -> 8 at stageMask 0x7f): caught as boot-order-hazard: ${show({ beta2Hit, beta2V })}`);
  // synthetic crop-round-7: section 2 hook jumps to section 6 (0x520) at stageMask = 0x1f (sections 1..5 ready, 6..10 unloaded)
  const crop7Audit = new SecReadyAudit(LAYOUT, [[0x110, 5], [0x520, 8]], { read: read32 });
  const crop7Hit = crop7Audit.stagedCheck(BASE + 0x520, 0x1f, { from: 2 });
  const crop7V = stagedVerdict(crop7Audit);
  ok(!crop7Hit.ok && crop7Hit.hazard && crop7Hit.section === 6 && crop7Hit.missingBit === 5 &&
    crop7V.verdict === 'boot-order-hazard' && show(crop7V.sections) === '[6]',
  `synthetic crop-round-7 (section 2 -> 6 at stageMask 0x1f): caught as boot-order-hazard: ${show({ crop7Hit, crop7V })}`);
  // synthetic beta3: gated on cm_init, only enters section 8 (0x720) at stageMask = 0x3ff (all 10 sections ready)
  const beta3Audit = new SecReadyAudit(LAYOUT, [[0x510, 5], [0x720, 8]], { read: read32 });
  const beta3Gate = beta3Audit.stagedCheck(BASE + 0x510, 0x7f, { from: 6 }); // gate check in section 6 at 0x7f is ready
  const beta3Call = beta3Audit.stagedCheck(BASE + 0x720, 0x3ff, { from: 6 }); // section 8 entered only at 0x3ff
  const beta3Unpatched = beta3Audit.stagedCheck(BASE + 0x820, 0x7f); // off patched bytes
  const beta3V = stagedVerdict(beta3Audit);
  ok(beta3Gate.ok && !beta3Gate.hazard && beta3Gate.class === 'staged-ready' &&
    beta3Call.ok && !beta3Call.hazard && beta3Call.class === 'staged-ready' && beta3Call.missingBit === null &&
    beta3Unpatched.ok && !beta3Unpatched.patched && beta3Unpatched.class === null &&
    beta3V.verdict === 'clean' && !beta3V.hazard && beta3V.count === 0,
  `synthetic beta3 (gated until stageMask 0x3ff): passes clean: ${show({ beta3Gate, beta3Call, beta3V })}`);
  return { checks: T.checks, bad };
}

// ---- the start tasks' order, every body with a section loader ------------------------------------------------------
// [the per-section step the start tasks call (null: they wait for the stage), the stage wait, then per start task the
// sections it names, a site of USTART4's], disassembly notation
const LATE6 = [[1], [2], [3, 4], [6, 7], [8, 9, 10]], LATE5 = [[1], [2], [3, 4], [5, 6], [7, 8, 9]], LATE5_10 = [[1], [2], [3, 4], [5, 6], [7, 8, 9, 10]];
const ORDER = {
  E143: [null, 0x50024de8, LATE6, 0x501e9d80], E146: [null, 0x50024eb3, LATE6, 0x501f0384], E147: [null, 0x50024e32, LATE6, 0x501f8154],
  E142: [0x5002584c, 0x5002574c, LATE5, 0x50171a8b], E140: [0x5002585a, 0x5002575a, LATE5, 0x501718d4], E137: [0x50024e93, 0x50024d8b, LATE5_10, 0x5017c620],
  E133: [0x50022aa1, 0x500229a5, LATE5, 0x5016b6ad], E130: [0x5002295b, 0x5002285f, LATE5, 0x50171756], E125: [0x50021bfb, 0x50021afb, LATE5, 0x5018a758],
  E139: [0x5002566f, 0x50025534, LATE6, 0x50190997], E144: [0x500253f4, 0x500252b9, LATE6, 0x5018fdfa], E148: [0x500254b0, 0x50025375, LATE6, 0x501914aa],
  E134: [0x5002275b, 0x50022582, LATE5_10, 0x501817ee], E145: [0x50022242, 0x50022136, LATE5, 0x501850b1], E129: [0x50022f51, 0x50022e49, LATE5, 0x50176eb9],
  E132: [0x5002300d, 0x50022f05, LATE5, 0x50176ede],
};
// The order the loader tasks copy the sections in: the code from the first task's `add n,sp` to the last load_section
// call, cut at each ret into tasks that run in turn; a task sleeps on `mov (F),d0; btst bit,d0` while the bit is one
// another of these tasks still has to set (`mov (F),d0; or bit,d0`) in the flag word F
function copyOrder(img, { loader }, F, insnLength) {
  const DIS = 0x50000000, u32 = (o) => (img[o] | img[o + 1] << 8 | img[o + 2] << 16 | img[o + 3] << 24) >>> 0, loads = [];
  for (let o = 0; o < img.length - 8; o++) if (F.callAt(img, o)?.to === loader - DIS && img[o - 2] === 0x80) loads.push(o);
  let p = loads[0];
  while (!(img[p] === 0xf8 && img[p + 1] === 0xfe)) p--;
  const tasks = [[]];
  for (let word = null; p <= loads[loads.length - 1] + 0x20;) {
    const op = img[p], q = img[p + 1], c = F.callAt(img, p);
    if (c?.to === loader - DIS) tasks[tasks.length - 1].push(['copy', img[p - 1]]);
    if (op === 0xdf || op === 0xde) tasks.push([]);
    const imm = op === 0xf8 ? img[p + 2] : op === 0xfa ? img[p + 2] | img[p + 3] << 8 : op === 0xfc ? u32(p + 2) : null;
    if (word !== null && imm !== null && (q === 0xe4 || q === 0xec)) tasks[tasks.length - 1].push([q === 0xe4 ? 'set' : 'wait', `${word}:${imm}`]);
    word = op === 0xfc && q === 0xa4 ? u32(p + 2) : null;
    p += c?.len ?? insnLength(op, q);
  }
  const set = new Set(tasks.flat().filter(([k]) => k === 'set').map(([, b]) => b)), order = [];
  for (let moved = true; moved;) {
    moved = false;
    for (const t of tasks) while (t.length && !(t[0][0] === 'wait' && set.has(t[0][1]))) { const [k, v] = t.shift(); moved = true; if (k === 'copy') order.push(v); if (k === 'set') set.delete(v); }
  }
  return order;
}
export async function secreadyOrder() {
  const T = tester(), { ok, bad } = T;
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { expandBlobs } = await import('../src/fw/expand.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const F = await import('../src/fw/facts.mjs');
  const { insnLength } = await import('../src/core/cpu.mjs');
  const { notRun } = await import('./testrun.mjs');
  let bodies = 0;
  for (const [model, [step, wait, tasks, site]] of Object.entries(ORDER)) {
    const file = path.resolve(new URL('../..', import.meta.url).pathname, romPath(MODELS[model]));
    if (!fs.existsSync(file)) { notRun(`the start tasks' section order on ${model}`, 'its main block is not unpacked'); continue; }
    bodies++;
    const img = expandBlobs(new Uint8Array(fs.readFileSync(file))), r = F.sectionOrder(img), f = F.sectionLoader(img);
    const got = [1, 2, 3, 4, 5].map((t) => r.sites.filter((s) => s.task === t).map((s) => s.n));
    const tiers = f.ends.map((_, i) => { const t = tasks.findIndex((l) => l.includes(i + 1)); return t < 0 ? null : t < 3 ? 0 : t - 2; });
    ok(r.step === step && r.wait === wait && JSON.stringify(got) === JSON.stringify(tasks) && r.sites.some((s) => s.at === site) && r.sites.every((s) => s.by === (step === null ? 'wait' : 'step')) && JSON.stringify(r.tiers) === JSON.stringify(tiers),
      `${model}: the start tasks' sections ${JSON.stringify({ ...r, step: r.step && h8(r.step), wait: h8(r.wait), sites: r.sites.map((s) => `${s.task}:${s.n} ${s.by} ${h8(s.at)}`) })}`);
    const fact = model === 'E143' ? F.SECTION_TIERS_E143 : FACTS[model].section_tiers;
    ok(JSON.stringify(fact) === JSON.stringify(tiers), `${model}: the fact section_tiers ${JSON.stringify(fact)}, want ${JSON.stringify(tiers)} (bin/port.mjs ${model})`);
    const order = copyOrder(img, f, F, insnLength), inOrder = f.ends.map((_, i) => i + 1);
    ok(JSON.stringify(order) === JSON.stringify(inOrder), `${model}: the loader tasks copy the sections in the order ${order}`);
    if (model !== 'E142') continue;
    const refused = (at, bytes, re) => { const c = img.slice(); c.set(bytes, at); try { return `read ${JSON.stringify(F.sectionOrder(c).tiers)}`; } catch (e) { return re.test(e.message) ? null : e.message; } };
    const mark = Buffer.from(img.buffer, img.byteOffset, img.length).indexOf('\0Usr4\n\0') + 1;
    const c1 = refused(mark + 3, [0x58], /the start task mark "Usr4" is held 0 times/), c2 = refused(0x171ada, [7], /section 7 named twice, at 0x50171adb and 0x50171b82/);
    ok(img[0x171ad9] === 0x80 && img[0x171ada] === 6 && c1 === null && c2 === null, `E142: the controls, USTART4's mark changed: ${c1}; its step of section 6 made one of 7: ${c2}`);
    const open = img.slice();
    open[0x24f29] = 0x02;                                                            // btst 64,d0 -> btst 2,d0
    ok(img[0x24f29] === 0x40 && copyOrder(open, f, F, insnLength).join() === '1,7,2,3,4,5,6,8,9', `E142: the control, USTART_L1's wait for section 6's flag made one for section 1's: ${copyOrder(open, f, F, insnLength)}`);
  }
  return { checks: T.checks, bad, bodies };
}

// ---- the model's block -----------------------------------------------------------------------------------------
const WANT = {
  E143: { stage: 0xa32df1f4, copied: 0xa32df1f8, test: 0x50024dcf, wait: 0x50024de8 },
  E146: { stage: 0xa32df2cc, copied: 0xa32df2d0, test: 0x50024e9a, wait: 0x50024eb3 },
  E147: { stage: 0xa32de58c, copied: 0xa32de590, test: 0x50024e19, wait: 0x50024e32 },
  E142: { stage: 0xa272e41c, copied: 0xa272e420, test: 0x50025733, wait: 0x5002574c },
  E140: { stage: 0xa272e470, copied: 0xa272e474, test: 0x50025741, wait: 0x5002575a },
  E137: { stage: 0xa26565c0, copied: 0xa26565c4, test: 0x50024d72, wait: 0x50024d8b },
  E133: { stage: 0xa2aeaa38, copied: 0xa2aeaa3c, test: 0x5002298c, wait: 0x500229a5 },
  E130: { stage: 0xa2b40e48, copied: 0xa2b40e4c, test: 0x50022846, wait: 0x5002285f },
  E125: { stage: 0xa2767af8, copied: 0xa2767afc, test: 0x50021ae2, wait: 0x50021afb },
  E139: { stage: 0xa26d69d4, copied: 0xa26d69d8, test: 0x5002551b, wait: 0x50025534 },
  E144: { stage: 0xa2693f9c, copied: 0xa2693fa0, test: 0x500252a0, wait: 0x500252b9 },
  E148: { stage: 0xa26e2694, copied: 0xa26e2698, test: 0x5002535c, wait: 0x50025375 },
  E134: { stage: 0xa28bd8f4, copied: 0xa28bd8f8, test: 0x50022569, wait: 0x50022582 },
  E145: { stage: 0xa21ee14c, copied: 0xa21ee150, test: 0x5002211d, wait: 0x50022136 },
  E129: { stage: 0xa2b4d2cc, copied: 0xa2b4d2d0, test: 0x50022e30, wait: 0x50022e49 },
  E132: { stage: 0xa2b4d2d0, copied: 0xa2b4d2d4, test: 0x50022eec, wait: 0x50022f05 },
};
export async function secreadyFirmware() {
  const T = tester(), { ok, bad } = T;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const want = WANT[MODEL];
  if (!want) return { checks: 0, bad: [], skipped: `${MODEL}: not one of ${Object.keys(WANT).join(' ')}` };
  const { loadImage, createHash } = await import('../checks/lib/env.mjs');
  const { sectionLoader, bootState, SECTION_TIERS_E143 } = await import('../src/fw/facts.mjs');
  const { fact } = await import('../src/fw/model.mjs');
  const { HLE, CALLER } = await import('../src/lab/hle.mjs');
  const cpu = await import('../src/core/cpu.mjs');
  const stock = loadImage(), base = MODEL_INFO.image_base, DIS = 0x50000000;
  const tiers = fact('section_tiers', SECTION_TIERS_E143);
  const L = secLayout(stock, base, sectionLoader(stock), bootState(stock).stage, tiers), mid = tiers.indexOf(1) + 1, late = tiers.indexOf(2) + 1;
  const got = { stage: L.stage, copied: L.copied, test: L.gates.test - base + DIS, wait: L.gates.wait - base + DIS };
  ok(JSON.stringify(got) === JSON.stringify(want), `${MODEL}: the layout's words and gates ${JSON.stringify(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, h8(v)])))}`);
  const sec = (n) => L.sections.find((s) => s.n === n);
  const hookAt = sec(2).start - base + 0x1000;
  ok(!stock.subarray(hookAt, hookAt + 7).every((v) => v === 0xff || v === 0), `${MODEL}: stock code at the hook site ${h8(base + hookAt)}`);
  const pass = (writes) => {
    const img = stock.slice();
    for (const [o, b] of writes) img.set(b, o);
    const changed = [];
    for (const [o, b] of writes) changed.push([o, b.length]);
    changed.sort((a, b) => a[0] - b[0]);
    return secOrder(img, stock, secLayout(img, base, sectionLoader(img), bootState(img).stage, tiers), changed);
  };
  const to6 = sec(mid).start - base + 0x100, to8 = sec(late).start - base + 0x100, to4 = sec(4).start - base + 0x100;
  const r6 = pass([[hookAt, callTo(hookAt, to6)]]), r4 = pass([[hookAt, callTo(hookAt, to4)]]);
  ok(r6.ungated.length === 1 && r6.ungated[0].from === 2 && r6.ungated[0].to === mid && r6.ungated[0].at === h8(base + hookAt), `${MODEL}: a call over stock code in section 2 to section ${mid}: ${JSON.stringify(r6)}`);
  ok(r4.crossings === 0, `${MODEL}: control, the same call to section 4: ${JSON.stringify(r4)}`);
  // a cave in section 2's fill
  let cave = null;
  for (let o = sec(2).start - base; o < sec(2).end - base - 32 && cave === null; o++) if (stock.subarray(o, o + 32).every((v) => v === 0xff)) cave = o;
  ok(cave !== null, `${MODEL}: 32 bytes of 0xff fill in section 2`);
  if (cave !== null) {
    const hook = [hookAt, [0xdc, ...rel32(hookAt, cave)]];
    const open = pass([hook, [cave, [0xdc, ...rel32(cave, to6)]]]);
    const gated = pass([hook, [cave, [0xfc, 0xa5, ...le32(L.stage), 0xdc, ...rel32(cave + 6, to6)]]]);
    ok(open.ungated.length === 1 && open.ungated[0].at === h8(base + cave) && open.ungated[0].hook === h8(base + hookAt), `${MODEL}: a hook's cave jumping to section ${mid}: ${JSON.stringify(open)}`);
    ok(gated.ungated.length === 0 && gated.gated === 1, `${MODEL}: control, the cave reading the stage word ${h8(L.stage)} first: ${JSON.stringify(gated)}`);
    // the same to USTART5's first section, bare and behind a call of the firmware's stage test, `mov late,d0; call TEST`
    const open8 = pass([hook, [cave, [0xdc, ...rel32(cave, to8)]]]);
    const test8 = pass([hook, [cave, [0x80, late, ...callTo(cave + 2, L.gates.test - base), 0xdc, ...rel32(cave + 9, to8)]]]);
    ok(open8.ungated.length === 1 && open8.ungated[0].to === late && test8.ungated.length === 0 && test8.gated === 1, `${MODEL}: a hook's cave jumping to section ${late}, and control, behind the stage test: ${JSON.stringify([open8, test8])}`);
  }
  // the watch in a lab: a patched ret in section 6, called by the harness
  const off = sec(6).start - base + 0x1000, img = stock.slice();
  img.set([0xdf, 0x00, 0x00], off);
  const watch = (bits) => {
    const hle = new HLE({ rom: img, createHash, patchRanges: [[off, 3]], secReady: { static: null } });
    try {
      if (bits) hle.sim.write(L.stage, new Uint8Array(le32(bits)));
      hle.call(DIS + off, null, null, [0, 0]);
      return { findings: hle.sim.secReady.findings, guard: cpu.FG !== null };
    } finally { hle.close(); }
  };
  const w0 = watch(0), w5 = watch(1 << 5);
  ok(w0.guard && w0.findings.length === 1 && w0.findings[0].section === 6 && w0.findings[0].pc === h8(base + off) && w0.findings[0].caller === h8(CALLER + 7) && w0.findings[0].kind === 'before-bootstage',
    `${MODEL}: the watch records the patched ret in section 6: ${JSON.stringify(w0)}`);
  ok(w5.findings.length === 0, `${MODEL}: control, bit 5 set: ${JSON.stringify(w5)}`);
  const plain = new HLE({ rom: img, createHash, patchRanges: [[off, 3]] });
  try { ok(plain.sim.secReady === null && cpu.FG === null, `${MODEL}: without --sec-ready no watch and no fetch guard`); } finally { plain.close(); }
  return { checks: T.checks, bad };
}

// ---- nav.mjs on E143 -------------------------------------------------------------------------------------------
export async function secreadyCli() {
  const T = tester(), { ok, bad } = T;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') return { checks: 0, bad: [], skipped: 'the CLI check runs on E143' };
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { sectionLoader, bootState } = await import('../src/fw/facts.mjs');
  const stock = loadImage(), base = MODEL_INFO.image_base;
  const { SECTION_TIERS_E143 } = await import('../src/fw/facts.mjs');
  const L = secLayout(stock, base, sectionLoader(stock), bootState(stock).stage, SECTION_TIERS_E143);
  const at = L.sections.find((s) => s.n === 2).start - base + 0x1000, to = L.sections.find((s) => s.n === 6).start - base + 0x100;
  const nb = new Uint8Array(callTo(at, to)), ob = stock.slice(at, at + nb.length);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-secready-'));
  const file = path.join(dir, 'hook.json');
  fs.writeFileSync(file, JSON.stringify([{ block: 'main', offset: at, old: Buffer.from(ob).toString('base64'), new: Buffer.from(nb).toString('base64'), label: 'section 2 -> 6' }]));
  const nav = new URL('../bin/nav.mjs', import.meta.url).pathname;
  const runNav = (args, out) => spawnSync(process.execPath, [nav, ...args, '--png', 'none', '--no-open', '--out', out, ''], { encoding: 'utf8', env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  try {
    const none = runNav(['--sec-ready'], path.join(dir, 'none'));
    ok(none.status === 1 && /--sec-ready: no patch overlay/.test(none.stderr), `--sec-ready without an overlay: rc ${none.status} ${none.stderr.slice(-200)}`);
    const r = runNav(['--patch', file, '--sec-ready'], path.join(dir, 'on'));
    const doc = JSON.parse(fs.readFileSync(path.join(dir, 'on', 'session.json'), 'utf8'));
    const sr = doc.patch_audit?.sec_ready, fd = sr?.findings ?? [];
    ok(r.status === 0 && r.stdout.includes(`patch audit: sec-ready: 1 ungated branch(es) of patched code into a later section (of 1 crossing(s), 0 gated): ${h8(base + at)} call -> ${h8(base + to)} (section 2 -> 6)`) &&
      /\nsec-ready: 1 ungated branch/.test(r.stdout) && sr?.static?.crossings === 1 && sr.watched === true &&
      fd.filter((x) => x.class === 'ungated-branch').length === 1 && fd[0].site === h8(base + at) && fd[0].addr === h8(base + to) && fd.every((x) => x.class === 'ungated-branch' || x.class === 'unready-run'),
    `nav.mjs --patch --sec-ready: rc ${r.status} ${r.stdout.slice(0, 600)} ${r.stderr.slice(-300)}`);
    const off = runNav(['--patch', file], path.join(dir, 'off'));
    const docOff = JSON.parse(fs.readFileSync(path.join(dir, 'off', 'session.json'), 'utf8'));
    ok(off.status === 0 && docOff.patch_audit && !('sec_ready' in docOff.patch_audit) && !off.stdout.includes('sec-ready'), `control: without --sec-ready no sec_ready: rc ${off.status} ${JSON.stringify(docOff.patch_audit)}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { checks: T.checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const parts = [['the units', secreadyUnits()], [`${MODEL}'s block`, await secreadyFirmware()]];
  if (process.argv.includes('--order')) { const o = await secreadyOrder(); parts.push([`the start tasks' order on ${o.bodies} bodies`, o]); }
  if (process.argv.includes('--cli')) parts.push(['nav.mjs', await secreadyCli()]);
  let fail = 0;
  for (const [what, r] of parts) {
    console.log(`sec-ready: ${what}: ${r.skipped ?? `${r.checks - r.bad.length}/${r.checks}`}`);
    r.bad.forEach((x) => console.log('  ', x));
    fail += r.bad.length;
  }
  process.exitCode = fail ? 1 : 0;
}
