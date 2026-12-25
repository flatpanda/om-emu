// The movie recorder's tasks on CPU 2 (src/lab/cpu2.mjs H-CPU2TASKS, K-CFLUSH2; docs/hle-gaps/4.3.md 4.3.90), in default
// sessions of E143, E146 and E147 (OM_EMU_MODEL):
//   movrecStart  MVR_ENC (0x2008) and MVR_MOVIE (0x2003) are started after the other tasks of the boot stages, in USTART5's
//                order, each with the entry its start site's id word names, and each waits where its own code waits: the
//                return address of its loop's receive (MVR_ENC) or flag wait (MVR_MOVIE) is on its stack, and the bytes
//                before that address are the call. Two seconds of live view and a shot later both still wait there and
//                have touched no device: no command reaches them, since S-TAKEREQ answers MOV_COMMAND.
//                The control: neither has the other's return address on its stack.
//                K-CFLUSH2: the half of the cross-core cache flush that the calling core posts to the others
//                (0x500486c5), posted by the test to core 2 and called by it on CPU 0, runs through on both and clears
//                its entry's byte (+45), each with one flush from 0x500486d9 recorded.
//                The control: the same flush called on CPU 0 from any other address still stops the session (K-CFLUSH)
//   node emu/test/test_movrec.mjs
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { NativeKernel } from '../src/lab/kernel.mjs';
import { runtime } from '../src/lab/hle.mjs';

const h = (v) => '0x' + (v >>> 0).toString(16);
// [name, the id word, the entry, the length of the entry's code up to its wait's return address] (D on the three bodies)
const TASKS = [['MVR_ENC', A(0x600435F6), A(0x5045A26E), 0x29], ['MVR_MOVIE', A(0x600435EC), A(0x50466406), 0x37]];
const XCPU_POST = A(0x50035AFD), FLUSH_JOB = A(0x500486C5), FLUSH = A(0x5004E68A), FLUSH_RETURN = A(0x500486D9);

export async function open(extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...extra }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, v) => { s.key(k, v); ca.pump(); };
  return { pl, s, lab, ca, idle, key };
}

export async function movrecStart() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  let x = null;
  try {
    x = await open();
    const { pl, s, lab, ca, idle, key } = x, sim = lab.sim, c2 = s.cpu2, k2 = new NativeKernel(lab, 2);
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    // the 128 words above the task's saved sp hold the run-time address at
    const onStack = (id, at) => {
      const sp = sim.u32(k2.tcb(id) + 24) >>> 0;
      return Array.from({ length: 128 }, (_, k) => sim.u32(sp + 4 * k) >>> 0).includes(runtime(at));
    };
    const rows = TASKS.map(([name, word, entry, len]) => ({ name, id: u16(word), entry, ret: entry + len }));
    const waits = () => rows.map((r) => (k2.state(r.id) & 0xF) === 4 && onStack(r.id, r.ret));
    ok(JSON.stringify(c2.status().tasks.slice(-2)) === JSON.stringify(rows.map((r) => [h(r.id), r.name])) && rows.every((r) => k2.entry(r.id) === r.entry),
      `the last two CPU 2 tasks started: ${JSON.stringify(c2.status().tasks)}, want ${JSON.stringify(rows.map((r) => [h(r.id), r.name]))}`);
    // the wait's return address follows a call: MVR_ENC's is a call d16 (cd, five bytes), MVR_MOVIE's a call d32 (dd, seven)
    const calls = rows.map((r, k) => sim.read(runtime(r.ret) - [5, 7][k], 1)[0]);
    ok(calls[0] === 0xCD && calls[1] === 0xDD && waits().every(Boolean), `both wait at their own sites: ${waits()}, the calls' first bytes ${calls.map(h)}`);
    ok(!onStack(rows[0].id, rows[1].ret) && !onStack(rows[1].id, rows[0].ret), 'the control: neither task waits at the other\'s site');
    idle(2000);
    const pics = ca.card_images();
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2500);
    const dev = rows.map((r) => c2.run_devices.get(h(r.id)) ?? null);
    ok(ca.card_images() === pics + 1 && waits().every(Boolean) && dev.every((d) => d === null) && pl.stand_ins_in_use().includes('S-TAKEREQ') && !c2.flushes.length,
      `after live view and a shot (${ca.card_images() - pics}): waiting ${waits()}, device accesses ${JSON.stringify(dev)}, flushes ${JSON.stringify(c2.flushes)}`);
    // K-CFLUSH2 on core 2 (posted as the flush's loop posts it: d0 the core, a0 the job, a1 its entry), then on CPU 0
    const entry = () => { const a = lab.alloc(new Uint8Array(48), 4); sim.write(a + 45, new Uint8Array([1])); return a; };
    const there = entry(), here = entry(), byte = (a) => sim.read(a + 45, 1)[0];
    lab.call(XCPU_POST, { d0: 2, a0: runtime(FLUSH_JOB), a1: there }, null, null, 200000);
    idle(5);
    const two = c2.flushes.map(([from]) => from);
    ok(byte(there) === 0 && JSON.stringify(two) === JSON.stringify([h(FLUSH_RETURN)]), `the flush on core 2: the entry's byte ${byte(there)}, recorded ${JSON.stringify(c2.flushes)}`);
    lab.calls(FLUSH_JOB, { a0: here }, undefined, undefined, 200000);
    ok(byte(here) === 0 && JSON.stringify(c2.flushes.slice(1)) === JSON.stringify([[h(FLUSH_RETURN), 'CPU 0']]), `the flush on CPU 0: the entry's byte ${byte(here)}, recorded ${JSON.stringify(c2.flushes)}`);
    ok(pl.stand_ins_in_use().includes('K-CFLUSH2'), 'K-CFLUSH2 is among the session\'s stand-ins');
    let err = null;
    try { lab.call(FLUSH, null, null, null, 200000); } catch (e) { err = e.message; }
    ok(err !== null && /K-CFLUSH/.test(err), `the control: a flush from another address on CPU 0 is refused: ${err?.slice(0, 200)}`);
  } catch (e) { bad.push(`the recorder's tasks: ${e.message.slice(0, 800)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* the refused flush may have ended it */ }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0;
  for (const [name, f] of [['the recorder\'s tasks', movrecStart]]) {
    const r = await f();
    console.log(`${name} on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
