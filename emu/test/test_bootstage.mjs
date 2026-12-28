// The boot's stage bits (src/lab/menu.mjs S-BOOTSTAGE, stage_bits; docs/hle-gaps/4.6.md 4.6.4), on the bodies whose section
// loader src/fw/facts.mjs sectionLoader reads with the E143 family's reset head (E143, E146, E147; the flash-copy
// family's loader has another boot job and keeps bit 0):
//   bootstageImage   (the model's block, no lab) the boot job the bits follow, read from the image: CPU 2's USTART_L2
//                    copies section n (load_section, the fact's loader) and posts the per-section step for it, in
//                    order 1..10, each post to CPU 0 but section 8's, to CPU 1, with the stage wait for 7 before
//                    section 8's post and for 8 before section 9's, and no other wait; the step (the pointer it
//                    posts) ends in the stage word's `or`, and its switch calls a constructor block for sections 1, 2,
//                    4, 6, 7, 8 and 9: 1's the empty entry (its case's `cmp 1,d0` leaves Z set and the entry's `beq`
//                    returns), 4's and 9's with no constructors, 2's, 6's, 7's and 8's with the tables of the fact
//                    ctorTables in order; each of those lies in its section's loaded range (src/fw/sections.mjs
//                    bootLoads) and no table of the fact lies in another section's, the rule stage_bits reads.
//                    Controls on copies of the block: the wait before section 8's post made one for stage 6, and that
//                    post made one to CPU 0, each read as such
//   bootstageSession (a play session through host/session.mjs) after the open S-BOOTSTAGE is in use for the
//                    stage word's 0x7f, sections 1 to 7 (alone, --cpu1 stand-in, 0x17f: S-STAGE9 sets bit 8); on E143 (audio auto) H-AUDSTART is in use and leaves the word as it is.
//                    With CPU 1 native (all three's default) 0x3ff: segment 8's step sets bit 7 on core 1 (H-CPU1SEG8), then
//                    segments 9 and 10's steps on CPU 0 bits 8 and 9 (H-SEG910: each step finds the word with the
//                    bits below its own alone and leaves its bit and the highest-section word n, each with A-DBGSUP's
//                    accesses by CPU 0), and S-STAGE9 is not in use under camapp 3, the copied mask still S-SECLOADED's
//                    0x3ff; the negative control, mutant no-seg910 (a Player session): the steps not posted, the word
//                    0x1ff (S-STAGE9's bit 8, bit 9 clear) and H-SEG910 not listed. The controls, stage_bits on the
//                    same lab: section 7's constructors reported failed 0x3f, section 6's 0x1f, run_static_ctors not
//                    run 0x1f (the memory managers' table, section 2's, runs at every lab's start)
//   stageZeroImage   (firmware: every model of src/fw/models.mjs whose main block is unpacked) the stage 0_3..0_l's
//                    calls by its marks (src/fw/facts.mjs stageZeroCalls, H-STAGE0; docs/hle-gaps/4.6.md 4.6.22): on
//                    E143 the calls at their sites, dbg_init's words, 0_9's three empty functions and two others, the
//                    pool's 8 ids from 0x60042d14 to the records 0xa325ea3c; on E146 and E147 the same forms, 0_9's
//                    other two the port's PER_SIO and serial channel inits, QIS's call queueBindInit's init and 0_c's
//                    the A/D init (adDriver); on the other bodies (no "0_k" mark) none. Controls on copies of E143's
//                    block: dbg_init's SET store changed is refused, a mark's string changed gives none
//   stageZeroSession (a Player session of OM_EMU_MODEL, E143, E146 or E147) the calls run in H-BOOTTIME in the boot's
//                    order (0_7's dbg_init and 0_9's empty functions before the queue bind init, the pool after it, before H-DEFER),
//                    H-STAGE0 listed, each pool record the table's id with its free byte 0; dbg_init before them,
//                    its operation setting 1 (the system error report's full path, test_uart.mjs), its exec state
//                    and once-only byte 0; the negative control, mutant no-stage0: none of the steps, H-STAGE0
//                    not listed, the records and the setting 0
//   node emu/test/test_bootstage.mjs [--session | --stage0]   (OM_EMU_MODEL=E146 or E147 for those bodies)
import { callAt, bootState, sectionLoader, headCopies, ctorTables } from '../src/fw/facts.mjs';
import { bootLoads } from '../src/fw/sections.mjs';
import { notRun } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const DIS = 0x50000000;
// the stage test `mov (W),d1; add -1,d0; mov 1,d2; asl d0,d2; mov d2,d0; and d1,d0; beq; mov 1,d0; bra; clr d0;
// retf [d2],4` (src/fw/facts.mjs bootState); the wait follows it (`mov d0,d2; mov d2,d0; call TEST`, sleeps between)
const TEST_TAIL = [0x28, 0xff, 0x8a, 0x01, 0xf2, 0x92, 0x88, 0xf2, 0x04, 0xc8, 0x06, 0x80, 0x01, 0xca, 0x03, 0x00, 0xde, 0x80, 0x04];
const TEST_LEN = 6 + TEST_TAIL.length;
const at = (img, o, bytes) => bytes.every((b, i) => b === null || img[o + i] === b);

// The boot job as the image gives it (base: the run-time base): {events: 'L1 P0:1 ...', step, cases: [[n, {table, n} | 'empty' | 'entry']], or}
export function bootJob(img, base) {
  const f = sectionLoader(img), { stage } = bootState(img);
  if (f === null || headCopies(img).flash !== 0x50000020 || stage === null) return null;     // the flash-copy family's head and loader: another boot job
  let test = null;
  for (let o = 0; o + TEST_LEN <= img.length; o++) {
    if (img[o] === 0xfc && img[o + 1] === 0xa5 && u32(img, o + 2) === stage && at(img, o + 6, TEST_TAIL)) { if (test !== null) throw new Error('two stage tests'); test = o; }
  }
  const wait = test + TEST_LEN, load = f.loader - DIS;
  if (callAt(img, wait + 2)?.to !== test) throw new Error(`no stage wait after the test at ${h8(DIS + test)}`);
  const calls = [];
  for (let o = 0; o < img.length - 8; o++) { const c = callAt(img, o); if (c && (c.to === load || c.to === wait)) calls.push([o, c.to]); }
  const loads = calls.filter(([o, t]) => t === load && img[o - 2] === 0x80).map(([o]) => [o, img[o - 1]]);
  if (loads.length !== 10) throw new Error(`load_section has ${loads.length} callers with mov n,d0`);
  const lo = loads[0][0], hi = loads[loads.length - 1][0] + 0x60;
  const events = [];
  for (const [o, n] of loads) events.push([o, `L${n}`]);
  for (const [o, t] of calls) if (t === wait && o > lo && o < hi && img[o - 2] === 0x80) events.push([o, `W${img[o - 1]}`]);
  // the posts: `mov n,a1` (95 nn) within 6 bytes before a call, the core from what follows it (clr d0: 0, mov 1,d0: 1)
  let post = null, step = null;
  for (let o = lo; o < hi; o++) {
    const c = callAt(img, o);
    if (!c) continue;
    const p = [...Array(5).keys()].map((k) => o - 2 - k).find((q) => img[q] === 0x95 && img[q + 1] >= 1 && img[q + 1] <= 10);
    if (p === undefined) continue;
    if (post === null) post = c.to;
    if (c.to !== post) throw new Error(`a post at ${h8(DIS + o)} calls ${h8(DIS + c.to)}, the first ${h8(DIS + post)}`);
    const mid = [...img.subarray(p + 2, o)], core = mid[0] === 0x00 ? 0 : mid[0] === 0x80 && mid[1] === 0x01 ? 1 : null;
    if (core === null) throw new Error(`the post at ${h8(DIS + o)}: no clr d0 or mov 1,d0 after its mov n,a1`);
    events.push([o, `P${core}:${img[p + 1]}`]);
  }
  // the step: the pointer USTART_L2 loads into a2 (`mov imm32,a2`, fc de) before its first post
  for (let o = lo; o < hi && step === null; o++) if (img[o] === 0xfc && img[o + 1] === 0xde) step = u32(img, o + 2) - base;
  events.sort((a, b) => a[0] - b[0]);
  // the step's `or` into the stage word and its switch on n before it: `cmp k,d0; beq` to a call of the block
  let or = null;
  for (let o = step; o < step + 0x200 && or === null; o++) {
    if (img[o] === 0xfc && img[o + 1] === 0xa5 && u32(img, o + 2) === stage && img[o + 6] === 0xf2 && img[o + 7] === 0x14 && img[o + 8] === 0xfc && img[o + 9] === 0x81 && u32(img, o + 10) === stage) or = o;
  }
  const cases = [];
  if (or !== null) {
    for (let o = or - 0x90; o < or; o++) {
      if (img[o] !== 0xa0 || img[o + 2] !== 0xc8) continue;
      const k = img[o + 1], c = callAt(img, o + 2 + ((img[o + 3] << 24) >> 24));
      if (!c) continue;
      const T = c.to;
      const block = at(img, T, [0xfc, 0xce, null, null, null, null, 0xaa, 0x00, 0xc8, null, 0xfc, 0xde]) ? { table: u32(img, T + 12), n: u32(img, T + 2) / 4 }
        : img[T] === 0xc8 ? 'entry' : null;
      cases.push([k, block === null ? `other at ${h8(DIS + T)}` : block.n === 0 ? 'empty' : block]);
    }
  }
  return { events: events.map(([, e]) => e).join(' '), sites: new Map(events.map(([o, e]) => [e, o])), step: DIS + step, or: or === null ? null : DIS + or, cases, f };
}

export async function bootstageImage() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const img = loadImage(), job = bootJob(img, MODEL_INFO.image_base);
  if (job === null) { ok(!['E143', 'E146', 'E147'].includes(MODEL), `${MODEL}: no section loader read`); return { checks, bad }; }
  const want = [...Array(10).keys()].map((i) => i + 1).map((n) => `L${n} ${n === 8 ? 'W7 ' : n === 9 ? 'W8 ' : ''}P${n === 8 ? 1 : 0}:${n}`).join(' ');
  ok(job.events === want, `${MODEL}: USTART_L2's copies, waits and posts ${job.events}, want ${want}`);
  ok(job.or !== null, `${MODEL}: the step ${h8(job.step)} has no or into the stage word`);
  const tables = ctorTables(img), sections = bootLoads(img, MODEL_INFO.image_base, job.f).sections;
  const byCase = new Map(job.cases);
  ok(JSON.stringify([...byCase.keys()].sort((a, b) => a - b)) === '[1,2,4,6,7,8,9]', `${MODEL}: the step's cases ${[...byCase.keys()]}, want 1 2 4 6 7 8 9`);
  ok(byCase.get(1) === 'entry' && byCase.get(4) === 'empty' && byCase.get(9) === 'empty', `${MODEL}: cases 1, 4 and 9 ${JSON.stringify([1, 4, 9].map((k) => byCase.get(k)))}`);
  const withCtors = [2, 6, 7, 8].map((k) => byCase.get(k));
  ok(JSON.stringify(withCtors.map((b) => [b?.table, b?.n])) === JSON.stringify(tables), `${MODEL}: the tables of cases 2, 6, 7, 8 ${JSON.stringify(withCtors)}, the fact's ${JSON.stringify(tables)}`);
  // the rule stage_bits reads: a table of the fact is section n's step's iff it lies in section n's loaded range
  for (const s of sections) {
    const inRange = tables.filter(([t]) => t >= s.start && t < s.end).map(([t]) => t), b = byCase.get(s.n);
    ok(JSON.stringify(inRange) === JSON.stringify(typeof b === 'object' ? [b.table] : []), `${MODEL}: section ${s.n} (${h8(s.start)}..${h8(s.end)}) holds the tables ${inRange.map(h8)}, its case ${JSON.stringify(b)}`);
  }
  // the controls, on copies of the block: the wait before section 8's post made a wait for stage 6, and that post's
  // `mov 1,d0` made `clr d0; nop` (to CPU 0): each read as such
  const w7 = job.sites.get('W7'), p8 = job.sites.get('P1:8');
  const changed = (o, bytes) => { const c = img.slice(); c.set(bytes, o); return bootJob(c, MODEL_INFO.image_base).events; };
  ok(img[w7 - 2] === 0x80 && img[w7 - 1] === 7 && changed(w7 - 1, [6]) === want.replace('W7', 'W6'), `${MODEL}: the control, the wait for stage 7 made one for 6`);
  ok(img[p8 - 2] === 0x80 && img[p8 - 1] === 1 && changed(p8 - 2, [0x00, 0xcb]) === want.replace('P1:8', 'P0:8'), `${MODEL}: the control, section 8's post made one to CPU 0`);
  return { checks, bad };
}

export async function bootstageSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { bootFacts, CTOR_TABLES } = await import('../src/lab/menu.mjs');
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({});
  try {
    // (a failed boot closes the session: a failed check, not a TypeError)
    if (!s.player.session) { ok(false, `${MODEL}: no session after the open: ${s.first?.error ?? 'none'}`); return { checks, bad }; }
    const lab = s.player.session.lab, word = bootFacts().stage;
    // with CPU 1 native (the default on E143 since 2026-12-02, on E146 and E147 since 2026-12-23) segment 8's step
    // sets stage 8's bit on core 1 after S-BOOTSTAGE's 0x7f (H-CPU1SEG8, docs/hle-gaps/4.6.md 4.6.17), and segments 9
    // and 10's steps on CPU 0 stages 9's and 10's (H-SEG910, 4.6.21); without it under control camapp 3 S-STAGE9 sets
    // stage 9's bit at the application's start (src/lab/camapp.mjs imgpro_init)
    const used = s.player.stand_ins_in_use(), v = lab.sim.u32(word), c1 = s.player.session.cpu1;
    const want = 0x7f | (c1 ? 0x380 : 0) | (used.includes('S-STAGE9') ? 0x100 : 0);
    ok(v === want && lab.stage_bits_set === 0x7f && used.includes('S-BOOTSTAGE'), `${MODEL}: the stage word ${h8(word)} reads ${h8(v)} after the open (S-BOOTSTAGE ${lab.stage_bits_set}, in use ${used.includes('S-BOOTSTAGE')}), want ${h8(want)}`);
    ok(c1, `${MODEL}: CPU 1 is not native in the default session`);
    if (c1) {
      const steps = c1.segs_after8.map(({ n, word: w, highest, reads, writes }) => [n, h8(w), highest, reads > 0 && writes > 0]);
      ok(JSON.stringify(steps) === JSON.stringify([[9, h8(0x1ff), 9, true], [10, h8(0x3ff), 10, true]]) && used.includes('H-SEG910') && !used.includes('S-STAGE9')
        && (s.player.session.camapp?.native_tra ? used.includes('H-IMGPROINIT') : true),
        `${MODEL}: H-SEG910's steps ${JSON.stringify(steps)} (want 9 then 10, each word its bits below and its own, A-DBGSUP accessed by CPU 0), H-SEG910 in use ${used.includes('H-SEG910')}, S-STAGE9 ${used.includes('S-STAGE9')}`);
      // S-SECLOADED stays: no step writes the copied mask (load_section's, on CPU 2), which reads as S-SECLOADED set it
      const { sectionsFact } = await import('../src/lab/sim.mjs');
      const mask = lab.sim.u32(sectionsFact().copied);
      ok(mask === 0x3ff && used.includes('S-SECLOADED'), `${MODEL}: the copied mask ${h8(mask)} after H-SEG910 (want 0x000003ff, S-SECLOADED's), S-SECLOADED in use ${used.includes('S-SECLOADED')}`);
    } else ok(!used.includes('H-SEG910'), `${MODEL}: H-SEG910 in use without CPU 1 native`);
    if (MODEL === 'E143') ok(used.includes('H-AUDSTART'), 'E143: H-AUDSTART in use (audio auto)');
    // the controls: stage_bits on the lab's own constructor record, one table reported failed or none run
    const results = lab.ctor_results;
    const failing = (m) => results.map((c) => (c.module === m && c.index === 0 ? { ...c, status: 'FAIL (test)' } : c));
    ok(CTOR_TABLES.length === 2 && results.length === CTOR_TABLES[0][1] + CTOR_TABLES[1][1], `${MODEL}: run_static_ctors ran ${results.length} constructors`);
    for (const [rec, want, what] of [[failing(1), 0x3f, 'section 7\'s first constructor failed'], [failing(0), 0x1f, 'section 6\'s first constructor failed'], [[], 0x1f, 'run_static_ctors not run']]) {
      lab.ctor_results = rec;
      const got = lab.stage_bits();
      ok(got === want, `${MODEL}: ${what}: stage_bits ${h8(got)}, want ${h8(want)}`);
    }
    lab.ctor_results = results;
  } finally { s.close?.(); }
  {
    // the negative control: segments 9 and 10's steps not posted (mutant no-seg910): S-STAGE9 sets bit 8 under camapp
    // 3, bit 9 stays clear, H-SEG910 not listed
    const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
    const { Player } = await import('../src/lab/player.mjs');
    const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, x_mutant: 'no-seg910' }, env);
    try {
      pl.open_session();
      const v = pl.session.lab.sim.u32(bootFacts().stage), used = pl.stand_ins_in_use();
      ok(pl.session.cpu1 && pl.session.cpu1.segs_after8.length === 0 && v === 0x1ff && used.includes('S-STAGE9') && !used.includes('H-SEG910'),
        `${MODEL} no-seg910: the stage word ${h8(v)} (want 0x000001ff), S-STAGE9 ${used.includes('S-STAGE9')}, H-SEG910 ${used.includes('H-SEG910')}`);
    } catch (e) { ok(false, `${MODEL} no-seg910: ${e.message.slice(0, 400)}`); }
    pl.close_session();
  }
  return { checks, bad };
}

// the model's main block in unpacked/ (the file names bin/port.mjs reads), or null
async function mainBlock(model) {
  const fs = await import('node:fs'), path = await import('node:path');
  const dir = path.join(new URL('../../', import.meta.url).pathname, 'unpacked', model);
  let f;
  try { f = fs.readdirSync(dir).find((x) => x.startsWith(`OLY_E_${model.slice(1)}_`) && /\.blk00000000\.OE\.0100\.bin$/.test(x)); } catch { return null; }
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
}
export async function stageZeroImage() {
  const bad = [], not_run = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { stageZeroCalls, queueBindInit, adDriver } = await import('../src/fw/facts.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const e143 = await mainBlock('E143');
  if (!e143) { ok(false, 'E143\'s main block is not unpacked'); return { checks, bad, not_run }; }
  const r = stageZeroCalls(e143), J = (x) => JSON.stringify(x);
  const sites = r && Object.fromEntries(Object.entries(r.steps).map(([m, cs]) => [m, cs.map((c) => [h8(c.at), h8(c.to), c.d0])]));
  ok(r && J(sites) === J({ '0_3': [['0x50023eeb', '0x50038e7a', null]], '0_5': [['0x50023eff', '0x50025003', null]], '0_7': [['0x50023f11', '0x50047287', null]],
    '0_9': [['0x50023f25', '0x5005f404', null], ['0x50023f2c', '0x5005f03f', null], ['0x50023f33', '0x5005f464', null], ['0x50023f3a', '0x500647e9', null], ['0x50023f41', '0x5005373b', null]],
    '0_c': [['0x50023f55', '0x5004d3c3', null]], '0_j': [['0x50023f6a', '0x5005d52c', 0]], '0_k': [['0x50023f7e', '0x50031f02', null]], 'QIS': [['0x50023f92', '0x5002bfb9', null]], 'QIE': [],
    '0_l': [['0x50023fb3', '0x5002e30d', null]] }), `E143: the stage's calls ${J(sites)}`);
  ok(r && J([r.dbg_init.init, ...r.dbg_init.zero, r.dbg_init.exec, r.dbg_init.set, r.dbg_init.guard].map(h8)) === J(['0x50047287', '0xa31936b8', '0xa31936c4', '0xa31936c0', '0xa31936c8', '0xa32bfb5c']),
    `E143: dbg_init ${r && J(r.dbg_init)}`);
  ok(r && J(r.empty.map(h8)) === J(['0x5005f404', '0x500647e9', '0x5005373b']) && J(r.skipped.map(h8)) === J(['0x5005f03f', '0x5005f464']), `E143: 0_9's empty ${r && r.empty.map(h8)}, others ${r && r.skipped.map(h8)}`);
  ok(r && r.pool.init === 0x5002e30d && r.pool.count === 8 && r.pool.records === 0xa325ea3c && r.pool.src[0] === 0x60042d14 && r.pool.dst[0] === 0x62963bec, `E143: the pool ${r && J(r.pool)}`);
  // the ids the pool's table holds (run-time data at the block's base 0x60021020): 0x80f5..0x80fc
  const ids = r ? r.pool.src.map((a) => e143[a - 0x60021020] | e143[a - 0x60021020 + 1] << 8) : [];
  ok(J(ids) === J([0x80f5, 0x80f6, 0x80f7, 0x80f8, 0x80f9, 0x80fa, 0x80fb, 0x80fc]), `E143: the pool's ids ${ids.map((x) => x.toString(16))}`);
  for (const m of Object.keys(MODELS)) {
    if (m === 'E143') continue;
    const img = await mainBlock(m);
    if (!img) { notRun(`the boot stage's rule on ${m}`, 'its main block is not unpacked'); continue; }
    let q;
    try { q = stageZeroCalls(img); } catch (e) { ok(false, `${m}: ${e.message}`); continue; }
    if (m !== 'E146' && m !== 'E147') { ok(q === undefined, `${m}: the rule reads a stage (${J(q)}), want none`); continue; }
    const P = PORTS[m];
    ok(q !== undefined && q.empty.length === 3 && J(q.skipped) === J([P[0x5005f03f], P[0x5005f464]]) && q.steps.QIS[0].to === queueBindInit(img).init
      && q.steps['0_c'][0].to === adDriver(img).init && q.pool.count === 8 && q.steps['0_j'][0].d0 === 0,
      `${m}: the stage ${J(q && { empty: q.empty.map(h8), skipped: q.skipped.map(h8), qis: h8(q.steps.QIS[0].to), c: h8(q.steps['0_c'][0].to), pool: q.pool.count })}, the port's 0_9 others ${h8(P[0x5005f03f])}, ${h8(P[0x5005f464])}`);
  }
  // controls: dbg_init's SET store changed (mov d2,(abs) to mov d3,(abs)), a mark's string changed
  const noSet = new Uint8Array(e143), g = 0x50047287 - DIS;
  ok(noSet[g + 21] === 0xfc && noSet[g + 22] === 0x89, `E143: dbg_init's SET store at ${h8(0x50047287 + 21)}`);
  noSet[g + 22] = 0x8d;
  let threw = null;
  try { stageZeroCalls(noSet); } catch (e) { threw = e.message; }
  ok(threw !== null && /form of dbg_init/.test(threw), `control: with dbg_init's SET store changed the rule refuses it (${threw})`);
  const noMark = new Uint8Array(e143), at = Buffer.from(e143).indexOf(Buffer.from('\0' + '0_l\0')) + 1;
  noMark[at] = 0x58;
  ok(stageZeroCalls(noMark) === undefined, 'control: with the mark "0_l" changed the rule reads no stage');
  return { checks, bad, not_run };
}

async function stageZeroStart(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { stageZeroCalls } = await import('../src/fw/facts.mjs');
  const rom = loadImage(), rule = stageZeroCalls(rom);
  const env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  try {
    pl.open_session();
    const lab = pl.session.lab, sim = lab.sim, p = rule.pool, g = rule.dbg_init;
    return { rule, rec: lab.stage0, steps: lab.time_log_boot.steps.map(([fn]) => fn), used: pl.stand_ins_in_use(),
      records: [...Array(p.count).keys()].map((i) => [sim.u32(p.records + 8 * i), sim.read(p.records + 8 * i + 4, 1)[0]]),
      copies: p.dst.map((a) => sim.u32(a)), dbg: [sim.u32(g.set), sim.u32(g.exec), sim.read(g.guard, 1)[0]], qb: lab.queue_bind?.init };
  } finally { pl.close_session(); }
}
export async function stageZeroSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const n = await stageZeroStart(null), c = await stageZeroStart('no-stage0'), r = n.rule, J = (x) => JSON.stringify(x);
  const want = [h8(r.dbg_init.init), ...r.empty.map(h8), n.qb, h8(r.pool.init)];
  const i0 = n.steps.indexOf(want[0]);
  ok(i0 > 0 && J(n.steps.slice(i0, i0 + want.length)) === J(want) && i0 + want.length === n.steps.length - 1, `${MODEL}: H-BOOTTIME's steps ${J(n.steps)}, want ${J(want)} before the deferred task's init`);
  ok(n.rec && n.used.includes('H-STAGE0') && J(n.rec.skipped) === J(r.skipped.map(h8)) && n.rec.dbg_init === h8(r.dbg_init.init), `${MODEL}: the record ${J(n.rec)}, H-STAGE0 listed ${n.used.includes('H-STAGE0')}`);
  const ids = r.pool.src.map((a, i) => (0xffff8000 | (0xf5 + i)) >>> 0);
  ok(J(n.records) === J(ids.map((id) => [id, 0])) && J(n.copies) === J(ids), `${MODEL}: the pool's records ${J(n.records.map(([id, f]) => [h8(id), f]))}, copies ${n.copies.map(h8)}`);
  ok(n.dbg.join() === '1,0,0', `${MODEL}: dbg_init's operation setting, exec state and once-only byte ${n.dbg}, want 1,0,0`);
  // the control: none of the steps, not listed, the pool and the setting as the lab left them before
  ok(c.rec === null && !c.used.includes('H-STAGE0') && !want.filter((f) => f !== c.qb).some((f) => c.steps.includes(f)), `${MODEL} no-stage0: the record ${J(c.rec)}, steps ${J(c.steps)}, listed ${c.used.includes('H-STAGE0')}`);
  ok(c.records.every(([id, f]) => id === 0 && f === 0) && c.copies.every((x) => x === 0) && c.dbg[0] === 0, `${MODEL} no-stage0: the records ${J(c.records)}, copies ${c.copies.map(h8)}, dbg_init's setting ${c.dbg[0]}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--session', '--stage0']);
  const { MODEL } = await import('../src/fw/model.mjs');
  if (process.argv.includes('--stage0')) {
    let fail = 0;
    // the rule's part reads every body whatever OM_EMU_MODEL is: once is enough, with E143's
    for (const [what, fn] of [...(MODEL === 'E143' ? [['the stage 0_3..0_l\'s calls by the marks', stageZeroImage]] : []), [`H-STAGE0 in a ${MODEL} session`, stageZeroSession]]) {
      const r = await fn();
      r.not_run?.forEach(([name, why]) => notRun(name, why));
      console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
      r.bad.forEach((x) => console.log('  ', x));
      fail += r.bad.length;
    }
    process.exit(fail ? 1 : 0);
  }
  const i = await bootstageImage();
  console.log(`the boot's stage bits on ${MODEL}'s block: ${i.checks - i.bad.length}/${i.checks}`);
  i.bad.forEach((x) => console.log('  ', x));
  let fail = i.bad.length;
  if (process.argv.includes('--session')) {
    const s = await bootstageSession();
    console.log(`the boot's stage bits in a ${MODEL} session: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  process.exitCode = fail ? 1 : 0;
}
