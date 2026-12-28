// The image engine's request at S2 of a sequential or a bracket (src/dev/dspeng.mjs S-DSPENG, src/lab/dspeng.mjs,
// src/lab/take.mjs capture_second_end; docs/hle-gaps/4.6.md 4.6.26):
//   dspengUnits  (firmware-free) S-DSPENG's register file, driven as the firmware's driver does: a run of an allowed
//                program ends after RUN_NS with status bit 0 and IRQ 307 + channel under the enable, the parameters
//                as written; the status is write 1 to clear; an abort ends a run with status bit 1, which the driver's
//                timeout waits for; a program allowed with an output writes it at its channel's end, also after a
//                machine snapshot of the run restored; refused: a program
//                not allowed, a second go in a run, an unknown offset, a halfword and a debugger write; and the
//                setter's program form (setterProgram)
//   CASES        (E143) one session each, --case NAME:
//     sequential   drive 11 (group 3265), one press held: the job's request record as CPU 1 built it, its parameters in
//                  the engine's window, one run, its completion through the firmware's interrupt handler and callback
//                  on CPU 1 and the AF module's callback on CPU 0; that is the first frame's alone, the further ones ask
//                  for none, and each has its picture (the frames themselves: test_seqframes.mjs, 4.6.29)
//     bracket      the AE bracket (group 475 value 4), the same job, three pictures
//     single       (control) a single picture asks for no job: no init, no run, no stand-in listed, one .JPG
//     no-device    (control) sequential without the board's unit: CPU 1's fault at 0x9d800004
//     no-second-end (control) sequential without the capture's second end: TAKE_MAIN waits, with no stop and no picture
//   dspengBody   (E146 and E147, whose CPU 1 is native too, 4.6.27) drive 11: the init's checks pass on the body's own
//                addresses, one run of job 1's program ends through the firmware's handler, a picture a frame
//   node emu/test/test_dspeng.mjs [--units] [--case NAME]      (OM_EMU_MODEL=E146 or E147: dspengBody)
import { createMachine } from '../src/machine.mjs';
import { RUN_NS } from '../src/dev/dspeng.mjs';
import { setterProgram } from '../src/lab/dspeng.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const hex = (v) => '0x' + (v >>> 0).toString(16);
const PROGRAM = 0xA50BDE80;            // job 1's (its setter 0x50427e9d)

export function dspengUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { dspeng: u, intc, clock } = m.devices;
  m.stderr = () => {};
  ok(u !== undefined && u.cfg.base === 0x9D000000 && u.cfg.irq === 307 && !u.touched, 'the machine builds the unit on the E143 board with IRQ 307, untouched');
  const CH = 0x800000, wr = (o, v, w = 4) => u.write(CH + o, v, w, false), rd = (o, w = 4) => u.read(CH + o, w, false), irq = (c) => intc.line[307 + c] === 1;
  const refused = (f) => { try { f(); return false; } catch (e) { return e === BUS; } };
  // the driver's start (0x504274e5..0x5042751e) with a setter's two last writes
  const start = (program, enable = 1) => { wr(4, 1); wr(0, 2); for (let k = 0; k < 14; k++) wr(0x74, 1 << k); wr(0x14, 0); wr(0x10, program); wr(0x50, enable); wr(0, 16); };
  ok(refused(() => start(PROGRAM)) && u.runs === 0, 'a program that is not allowed is refused');
  u.allow(PROGRAM, 'job 1');
  wr(0x91e0, 0x11223344); wr(0xbffc, 7);
  ok(rd(0x91e0) === 0x11223344 && rd(0x91e1, 1) === 0x33 && rd(0xbffc) === 7 && u.read(0x91e0, 4, false) === 0, 'the parameter window holds what a setter wrote, a channel each');
  start(PROGRAM);
  const t0 = clock.t;
  ok(u.runs === 1 && rd(0x54) === 0 && !irq(1) && refused(() => wr(0, 16)), 'an allowed program runs, no status yet; a second go in the run is refused');
  clock.advance(t0 + RUN_NS - 1, false);
  ok(rd(0x54) === 0, 'still running 1 ns before RUN_NS');
  clock.advance(t0 + RUN_NS, false);
  ok(rd(0x54) === 1 && irq(1) && !irq(0) && !irq(2) && u.log[0].ch === 1 && u.log[0].program === PROGRAM, `the end: status bit 0 and IRQ 308 (${rd(0x54)}, ${JSON.stringify(u.log)})`);
  ok(rd(0x91e0) === 0x11223344, 'the parameters are as written');
  // runs on two channels end each at its own time, and an abort leaves the other's
  { const go0 = (ch) => { u.write(ch * 0x800000 + 0x10, PROGRAM, 4, false); u.write(ch * 0x800000, 16, 4, false); }, t1 = clock.t;
    go0(0); clock.advance(t1 + 1000, false); go0(2);
    const both = u.due; clock.advance(t1 + RUN_NS, false);
    const one = [u.ch[0].status, u.ch[2].status, u.due]; u.write(2 * 0x800000, 8192, 4, false);
    ok(both === t1 + RUN_NS && one.join() === `1,0,${t1 + 1000 + RUN_NS}` && u.due === Infinity, `two channels' runs: the first end ${both - t1}, then ${one}, none after the abort (${u.due})`); }
  wr(0x50, 0);
  ok(!irq(1) && rd(0x54) === 1, 'the enable cleared lowers the line, not the status');
  wr(0x50, 1); wr(0x54, 3);
  ok(rd(0x54) === 0 && !irq(1), 'the status written back clears it');
  start(PROGRAM, 0);
  clock.advance(clock.t + RUN_NS, false);
  ok(rd(0x54) === 1 && !irq(1), 'with no enable a run ends with its status alone (the timeout\'s read)');
  wr(0x54, 3); start(PROGRAM); wr(0, 8192);
  clock.advance(clock.t + 2 * RUN_NS, false);
  ok(rd(0x54) === 2 && !irq(1) && u.log.length === 3, 'an aborted run has the abort\'s status, not the end\'s, and no interrupt by the enable 1');
  wr(0x54, 3);
  // the driver's timeout (0x504275c2) on a run that never ends: enable 0, 2, the abort, then the wait for cause 2
  { u.allow(PROGRAM + 0x100, 'one that never ends', null, false); start(PROGRAM + 0x100); clock.advance(clock.t + 1000 * RUN_NS, false);
    const before = [rd(0x54), irq(1), refused(() => wr(0, 16))]; wr(0x50, 0); wr(0x50, 2); wr(0, 8192);
    ok(before.join() === '0,false,true' && rd(0x54) === 2 && irq(1), `a run that never ends: ${before}, then the abort's interrupt under the enable 2`);
    wr(0x50, 0); wr(0x54, 3); ok(!irq(1) && rd(0x54) === 0, 'which the handler clears'); }
  // a program with an output: what it returns is written at the end of its own channel's run, by the parameters then
  { const got = [], ram = u.bus, wrote = []; u.bus = { write: (a, b) => wrote.push([a, [...b]]) };
    u.allow(PROGRAM + 0x200, 'one with an output', (c, w) => { got.push([c, w[0], w.length]); return c === 0 ? [0x1000, Uint8Array.of(1, 2)] : null; });
    const go0 = (ch) => { u.write(ch * 0x800000 + 0x10, PROGRAM + 0x200, 4, false); u.write(ch * 0x800000, 16, 4, false); };
    u.write(0x8000, 5, 1, false); wr(0x8000, 6, 1); go0(0); go0(1);
    const early = wrote.length; clock.advance(clock.t + RUN_NS, false); u.bus = ram;
    // a third value is what the program leaves in its own channel's window
    u.allow(PROGRAM + 0x300, 'one that leaves a result', () => [0x1000, Uint8Array.of(3), { at: 0x628, bytes: Uint8Array.of(7, 8) }]);
    u.write(0x800000 + 0x10, PROGRAM + 0x300, 4, false); u.bus = { write: () => {} }; wr(0, 16); const none = rd(0x8628, 2); clock.advance(clock.t + RUN_NS, false); u.bus = ram;
    ok(none === 0 && rd(0x8628, 2) === 0x0807 && u.read(0x8628, 2, false) === 0, `a result in the window at the run's end: ${none}, ${rd(0x8628, 2)}, another channel's ${u.read(0x8628, 2, false)}`);
    ok(early === 0 && JSON.stringify(got) === '[[0,5,16384],[1,6,16384]]' && JSON.stringify(wrote) === '[[4096,[1,2]]]', `an output is written once, at channel 0's end: ${JSON.stringify([early, got, wrote])}`); }
  // a machine snapshot taken during a run: restored, the run ends with its program's output (the allowed programs are
  // built afresh there)
  { const AT = 0xA0000100, held = () => { const b = new Uint8Array(2); u.bus.read(AT, b); return b.join(); };
    u.allow(PROGRAM + 0x400, 'one with an output, across a snapshot', () => [AT, Uint8Array.of(5, 6)]);
    wr(0x54, 3); start(PROGRAM + 0x400);
    const snap = m.snapshot(), ends = [];
    for (let k = 0; k < 2; k++) { if (k) m.restore(snap); const before = held(); clock.advance(clock.t + RUN_NS, false); ends.push(before, held(), rd(0x54)); }
    ok(ends.join(' ') === '0,0 5,6 1 0,0 5,6 1', `a run restored from a snapshot writes its output as the first did: ${ends.join(' ')}`); }
  ok(refused(() => wr(0x20, 0)) && refused(() => rd(0x7ffc)) && refused(() => rd(0xc000)) && refused(() => wr(0x10, 0, 2)) && refused(() => u.write(CH, 2, 4, true)), 'an unknown offset, a halfword and a debugger write are refused');
  const form = [0xFC, 0xCC, 0x80, 0xDE, 0x0B, 0xA5, 0xF8, 0x10, 0x10];
  ok(setterProgram(Uint8Array.from([0, ...form, 0])) === PROGRAM && setterProgram(Uint8Array.from([...form, ...form])) === null && setterProgram(Uint8Array.from(form.slice(1))) === null, 'a setter\'s program: one of the form, not two, not none');
  ok([0x11, 0x12, 0x13].every((v) => setterProgram(Uint8Array.from(form.map((b, i) => (i === 7 ? v : b)))) === PROGRAM) && setterProgram(Uint8Array.from(form.map((b, i) => (i === 7 ? 0x14 : b)))) === null, 'by any address register, and by no other instruction');
  return t;
}

const DRIVE = 3265, AEBKT = 475;
export const CASES = { sequential: { set: [DRIVE, 11] }, bracket: { set: [AEBKT, 4] }, single: {}, 'no-device': { set: [DRIVE, 11] }, 'no-second-end': { set: [DRIVE, 11], mutant: 'no-second-end' } };

export async function dspengSession(name) {
  const t = tester(), { ok } = t, c = CASES[name], job = name === 'sequential' || name === 'bracket' || c.mutant;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { disasm } = await import('../src/lab/hle.mjs');
  if (name === 'no-device') delete BOARD.dspeng;
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: 'auto', x_mutant: c.mutant ?? null },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  let stop = null;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, u = sim.m.devices.dspeng, R = () => s.cpu1.cores.regs(1);
    s.constructor.SET_HOOKS = 1e6;                                      // (the application redraws the panel for the setting)
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const bytes = (a, n) => sim.read(a, n);
    const jpgs = () => { const v = openVolume((lba, n) => card.read(lba, n)); let d = null; try { d = v.find('DCIM/100OMSYS'); } catch { /* no folder yet */ } return d ? v.list(d).map((e) => e.name).filter((n) => /\.JPG$/.test(n)) : []; };
    idle(1500);
    if (c.set) {
      const [id, value] = c.set, d = lab.descriptor(id), b = bytes(d.address + 12, 4), elem = b[2] | b[3] << 8, n = (b[0] | b[1] << 8) / elem;
      const at = Array.from({ length: n }, (_, k) => sim.u32((sim.u32(d.address + 8) >>> 0) + 4 * k) >>> 0).indexOf(value);
      s.set_group(id, Array.from({ length: elem / 4 }, (_, k) => sim.u32((sim.u32(d.address + 4) >>> 0) + elem * at + 4 * k) >>> 0));
      ok(lab.get(id) === value, `the setting ${id} reads ${lab.get(id)}`);
      idle(500);
    }
    // the job as the driver holds it at its go (0x5042751e: a3 the driver's record, 8 bytes
    // into the packet, whose first words are the request's)
    const jobs = [], back = [];
    if (u) {
      const go = u.start.bind(u);
      u.start = (ch) => {
        const a3 = R()[7] >>> 0, w = [0, 1, 2, 3, 4, 5].map((k) => sim.u32(a3 - 8 + 4 * k) >>> 0), b = bytes(a3 + 64, 3), win = u.ch[ch].window;
        const same = (at, a, n) => bytes(a, n).every((x, i) => x === win[at - 0x8000 + i]);
        jobs.push({ ch, core: s.cpu1.cores.cur, pc: hex(disasm(R()[9] >>> 0)), w, job: b[0], from: b[1], priority: b[2], window: same(0x91e0, w[2], w[3]) && same(0x92d4, w[4], w[5]) });
        return go(ch);
      };
    }
    lab.observe(0x50914000, (l, r) => back.push({ d0: r.d0 | 0, t_ns: l.lab_time() }), 'test (the AF module\'s callback on CPU 0)');
    const used = () => pl.stand_ins_in_use().filter((n) => /DSP(INIT|LOAD|ENG)/.test(n)).sort().join();
    s.key('s1', 'down'); s.camapp.pump(); idle(500);
    ok(used() === '' && !s.cpu1.dsp.ready, `before S2 no stand-in of the engine is in use: ${used()}`);
    let still = null;
    try { s.key('s2', 'down'); s.camapp.pump(); idle(1000); s.key('s2', 'up'); s.key('s1', 'up'); s.camapp.pump(); idle(1500); } catch (e) { stop = String(e?.message ?? e); }
    still = s.camapp.take.still_reqs.find((q) => q.kind === 'capture');
    if (name === 'no-device') {
      ok(/core 1 fault .* address 0x9d800004/.test(stop ?? ''), `(control) without the unit CPU 1 stops at the driver's first write: ${stop?.slice(0, 300)}`);
      ok(back.length === 0, '(control) and CPU 0 gets no callback');
      return t;
    }
    if (name === 'single') {
      ok(stop === null && jobs.length === 0 && u.runs === 0 && !u.touched && used() === '' && jpgs().length === 1, `(control) a single picture: ${jobs.length} jobs, the stand-ins "${used()}", ${jpgs().length} .JPG, ${stop ?? 'no stop'}`);
      ok(still && !still.events.some((e) => e[0] === 0x300), '(control) and its capture has no second end');
      return t;
    }
    const j = jobs[0];
    const shots = jpgs().length;
    ok(jobs.length === 1 && u.runs === 1, `one job, whatever the frames (${shots}): ${JSON.stringify(jobs)}`);
    ok(j?.core === 1 && j.ch === 1 && j.job === 1 && j.from === 1 && j.priority === 1 && j.pc === '0x5042751e', `job 1 from CPU 1 on channel 1, started by the driver on CPU 1: ${JSON.stringify(j)}`);
    ok(j && [0x609684AF, 0, 0xA33BADFC, 244, 0xA33BAEF0, 164].every((v, k) => j.w[k] === v), `the request record: the completion, 0, the two parameter blocks and their sizes: ${j?.w.map(hex)}`);
    ok(j?.window, 'the setter copied both blocks into the engine\'s window');
    ok(u.log[0]?.program === PROGRAM && s.cpu1.dsp.program === PROGRAM && s.cpu1.dsp.loads.map((x) => x[0]).join() === '0,1,10', `the program ${hex(u.log[0]?.program ?? 0)}, the init's loads ${JSON.stringify(s.cpu1.dsp.loads)}`);
    ok(u.ch[1].status === 0 && u.ch[1].enable === 0, 'the firmware\'s handler took the interrupt: the status and the enable are cleared');
    // 0x5090fe55 on CPU 1 posts 0x5090fe6c, which calls its argument (0x50914000's run-time address) on CPU 0
    const post = s.cpu1.posts.filter((p) => p.target === 0 && p.fn === '0x5090fe6c' && p.arg === '0x60935020');
    ok(post.length === 1 && back.length === 1 && post[0].lab_ns >= u.log[0]?.t_ns + RUN_NS && back[0].t_ns >= post[0].lab_ns, `after the run's end CPU 1 posts the AF module's callback and CPU 0 runs it: ${JSON.stringify([post, back])}`);
    ok(sim.read(0x62AEC3B9, 1)[0] % 2 === 0 && sim.read(0x62AEC3F5, 2).join() === '1,0', `the AF module's request is done: ${[...sim.read(0x62AEC3F5, 2)]}`);
    ok(used() === 'A-DSPENG-1,H-DSPINIT,S-DSPENG,S-DSPLOAD', `the engine's stand-ins are in use: ${used()}`);
    if (c.mutant) {
      ok(stop === null && jpgs().length === 0 && (sim.read(0x62A4AF7A, 1)[0] & 8) === 8, `(control) without the second end: no stop, no picture, the wait byte ${hex(sim.read(0x62A4AF7A, 1)[0])}: ${stop?.slice(0, 200)}`);
      return t;
    }
    ok(still?.events?.some((e) => e[0] === 0x300), 'the capture request gave its second end');
    ok(stop === null && (name === 'bracket' ? shots === 3 : shots > 2), `a picture a frame, no stop: ${jpgs()}, ${stop?.slice(0, 300) ?? 'no stop'}`);
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

export async function dspengBody() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  let x = null;
  try {
    x = await openSession({ settle: 600 });
    const s = x.player.session, lab = s.lab, sim = lab.sim, u = sim.m.devices.dspeng, d = lab.descriptor(DRIVE), b = sim.read(d.address + 12, 4), elem = b[2] | b[3] << 8;
    const at = Array.from({ length: (b[0] | b[1] << 8) / elem }, (_, k) => sim.u32((sim.u32(d.address + 8) >>> 0) + 4 * k) >>> 0).indexOf(11);
    s.constructor.SET_HOOKS = 1e6;
    s.set_group(DRIVE, Array.from({ length: elem / 4 }, (_, k) => sim.u32((sim.u32(d.address + 4) >>> 0) + elem * at + 4 * k) >>> 0));
    let stop = null;
    for (const c of ['wait:500', 's1:down', 'wait:600', 's2:down', 'wait:600', 's2:up', 's1:up', 'wait:1500']) { const r = x.step(c); if (!r.ok) { stop = String(r.error?.message ?? r.error); break; } }
    ok(u.runs === 1 && u.log[0]?.ch === 1 && s.cpu1.dsp.ready && u.log[0]?.program === s.cpu1.dsp.program, `${MODEL}: one run of job 1's program ${hex(u.log[0]?.program ?? 0)} (its setter's ${hex(s.cpu1.dsp.program ?? 0)}): ${u.runs}`);
    ok(s.cpu1.dsp.loads.map((v) => v[0]).join() === '0,1,10', `${MODEL}: the init's loads ${JSON.stringify(s.cpu1.dsp.loads)}`);
    ok(u.ch[1].status === 0 && u.ch[1].enable === 0, `${MODEL}: the firmware's handler took the interrupt`);
    ok(stop === null && s.camapp.images.length > 2, `${MODEL}: a picture a frame, no stop: ${s.camapp.images.length}, ${stop?.slice(0, 300)}`);
    const listed = x.summary().stand_ins;
    ok(['S-DSPENG', 'A-DSPENG-1', 'H-DSPINIT', 'S-DSPLOAD'].every((n) => listed.includes(n)) && !listed.includes('S-CPU2'), `${MODEL}: the session's summary lists what it used: ${listed.filter((n) => /DSP|CPU2/.test(n))}`);
  } catch (e) { ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); }
  finally { try { x?.close(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null, units = process.argv.includes('--units'), rs = [];
  if (only && !CASES[only]) { console.error(`no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  if (!only) rs.push(['the image engine\'s units', dspengUnits()]);
  if (!units && !ON_LAB_MODEL) rs.push([`the image engine, drive 11 on ${MODEL}`, await dspengBody()]);
  else if (!units) for (const n of only ? [only] : Object.keys(CASES).filter((x) => x !== 'no-device').concat('no-device')) rs.push([`the image engine, ${n}`, await dspengSession(n)]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
