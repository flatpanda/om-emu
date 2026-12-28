// The queue bind tables' init at the lab's start (H-QUEUEBIND: src/lab/display.mjs boot_time, src/fw/facts.mjs
// queueBindInit; docs/hle-gaps/4.6.md 4.6.20):
//   queueBindUnits    (firmware: every model of src/fw/models.mjs whose main block is unpacked) the rule finds the call
//                     after the boot's "QIS" mark: E143's 0x5002bfb9 from 0x50023f92 and its four pointers
//                     0xa3258350..5c; on every ported model the init the port places (src/fw/ports.mjs PORTS) where it
//                     places one, the pointer form on the E143 and E144 families, the clear form on E134, E125 and the
//                     E118 family (where the port has none). Controls: E143's block with the mark's string changed has
//                     no init; with its init's first store changed the rule refuses it
//   queueBindSession  (the model of OM_EMU_MODEL) a play session's start with CPU 2 stand-in, with H-QUEUEBIND (the
//                     default) and with the mutant no-queuebind (the lab before): with it the step ran (the stand-in
//                     listed, the pointer form's pointers set and distinct), and every bind the control left in low RAM
//                     (the 12-byte records 12 x (queue - 1) with a bound flag) is in CPU 0's table at the same offset
//                     instead, low RAM's word 0; on E143 the deferred task's queue 0x25 bound to its flag 0x23 (pattern
//                     2). The control has the pointers 0 and the records in low RAM (that the check could fail)
import fs from 'node:fs';
import path from 'node:path';
import { hex8 as h8 } from '../src/util/hex.mjs';
import { notRun, partNamed } from './testrun.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const tester = () => {
  const t = { checks: 0, bad: [] };
  t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); };
  return t;
};
// the model's main block in unpacked/ (the file names bin/port.mjs reads), or null
const mainBlock = (model) => {
  const dir = path.join(REPO, 'unpacked', model);
  let f;
  try { f = fs.readdirSync(dir).find((x) => x.startsWith(`OLY_E_${model.slice(1)}_`) && /\.blk00000000\.OE\.0100\.bin$/.test(x)); } catch { return null; }
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};

export async function queueBindUnits() {
  const t = tester(), { ok } = t;
  t.not_run = [];
  const { queueBindInit } = await import('../src/fw/facts.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const e143 = mainBlock('E143');
  if (!e143) { ok(false, 'E143\'s main block is not unpacked'); return t; }
  const q = queueBindInit(e143);
  ok(q?.init === 0x5002BFB9 && q.site === 0x50023F92 && q.form === 'pointers' && JSON.stringify(q.ptrs) === JSON.stringify([0xA3258350, 0xA3258354, 0xA3258358, 0xA325835C]),
    `E143: ${JSON.stringify(q)}`);
  const forms = {};
  for (const m of Object.keys(MODELS)) {
    if (m === 'E143') continue;
    const img = mainBlock(m);
    if (!img) { notRun(`the queue bind init's rule on ${m}`, 'its main block is not unpacked'); continue; }
    let r;
    try { r = queueBindInit(img); } catch (e) { ok(false, `${m}: ${e.message}`); continue; }
    const placed = PORTS[m]?.[0x5002BFB9];
    (forms[r?.form ?? 'none'] ??= []).push(m);
    if (placed === null) ok(r?.form === 'clear', `${m}: the port places no init; the rule's ${JSON.stringify(r)} should be the clear form`);
    else ok(r !== undefined && r.init === (placed ?? 0x5002BFB9), `${m}: the rule's init ${r && h8(r.init)}, the port's ${h8(placed ?? 0x5002BFB9)}`);
    if (r?.form === 'pointers') ok(r.ptrs.length >= 3 && r.ptrs.length <= 4, `${m}: ${r.ptrs.length} pointers`);
  }
  ok(!forms.none, `every model has the init: ${JSON.stringify(forms)}`);
  // controls: no mark, and an init with a store changed
  const noMark = new Uint8Array(e143), at = Buffer.from(e143).indexOf(Buffer.from('QIS\0'));
  noMark[at] = 0x58;
  ok(queueBindInit(noMark) === undefined, 'control: with the mark\'s string changed there is no init');
  const badInit = new Uint8Array(e143), o = 0x5002BFBE - 0x50000000;
  ok(badInit[o] === 0xFC && badInit[o + 1] === 0x80, `the init's first store at ${h8(0x5002BFBE)}`);
  badInit[o + 1] = 0x81;
  let threw = null;
  try { queueBindInit(badInit); } catch (e) { threw = e.message; }
  ok(threw !== null && /getter form only in part/.test(threw), `control: with the first store changed the rule refuses the init (${threw})`);
  return t;
}

const LOW = 0xC00;                                   // low RAM read: the records of queues 1..256
async function start(mutant, rule) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { E143_FAMILY } = await import('../src/lab/play.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const cpu2 = E143_FAMILY.includes(MODEL) ? { cpu2: 'stand-in' } : {};
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant, ...cpu2 }, env);
  try {
    pl.open_session();
    const lab = pl.session.lab, sim = lab.sim;
    const ptrs = rule.form === 'pointers' ? rule.ptrs.map((p) => sim.u32(p)) : [];
    return { qb: lab.queue_bind, low: sim.read(0, LOW), ptrs, table: ptrs[0] ? sim.read(ptrs[0], LOW) : null, used: pl.stand_ins_in_use() };
  } finally { pl.close_session(); }
}
const word = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
export async function queueBindSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { queueBindInit } = await import('../src/fw/facts.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const rule = queueBindInit(loadImage());
  const n = await start(undefined, rule), c = await start('no-queuebind', rule);
  ok(n.qb !== null && n.qb.init === h8(rule.init) && n.qb.form === rule.form && n.used.includes('H-QUEUEBIND'), `${MODEL}: the step ${JSON.stringify(n.qb)}, listed ${n.used.includes('H-QUEUEBIND')}`);
  ok(c.qb === null && !c.used.includes('H-QUEUEBIND'), `${MODEL} control: no step (${JSON.stringify(c.qb)}), not listed`);
  // the control's binds in low RAM: records with a bound flag
  const binds = [];
  for (let off = 0; off + 12 <= LOW; off += 12) if (word(c.low, off + 4)) binds.push([off, word(c.low, off + 4), word(c.low, off + 8)]);
  const show = (bs) => JSON.stringify(bs.map(([o, f, p]) => [(o / 12 + 1).toString(16), h8(f), p]));
  if (rule.form === 'pointers') {
    ok(n.ptrs.every((p) => p !== 0) && new Set(n.ptrs).size === n.ptrs.length && c.ptrs.every((p) => p === 0), `${MODEL}: the pointers ${n.ptrs.map(h8)} (control ${c.ptrs.map(h8)})`);
    ok(binds.length > 0, `${MODEL} control: binds in low RAM ${show(binds)}`);
    const moved = binds.filter(([off, f, p]) => word(n.low, off + 4) === 0 && n.table && word(n.table, off + 4) === f && word(n.table, off + 8) === p);
    ok(moved.length === binds.length, `${MODEL}: the control's low-RAM binds ${show(binds)} in CPU 0's table instead (${moved.length})`);
    const lowLeft = [];
    for (let off = 0; off + 12 <= LOW; off += 12) if (word(n.low, off + 4)) lowLeft.push((off / 12 + 1).toString(16));
    ok(lowLeft.length === 0, `${MODEL}: no bind left in low RAM (${lowLeft})`);
    if (MODEL === 'E143') {
      const off = (0x25 - 1) * 12;
      ok(n.table && word(n.table, off + 4) === 0x23 && word(n.table, off + 8) === 2 && word(c.low, off + 4) === 0x23,
        `E143: the deferred task's queue 0x25 bound to flag 0x23, pattern 2, in the table (${n.table && h8(word(n.table, off + 4))}); control's in low RAM (${h8(word(c.low, off + 4))})`);
    }
  } else {
    // the clear form: the records are the fixed array's either way; the step only clears their flag words
    ok(binds.length === 0, `${MODEL} control: no bind in low RAM ${show(binds)}`);
    ok(n.qb?.base === h8(rule.base), `${MODEL}: the cleared array from ${n.qb?.base}`);
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session']);
  let failed = 0;
  for (const [name, fn] of [['units', queueBindUnits], ['session', queueBindSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the queue bind tables (H-QUEUEBIND), ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
