// The image library's unit 11 at 0x9c400000 (src/dev/imgpro11.mjs S-IMGPRO11, src/lab/rec.mjs H-WINDOW;
// docs/hle-gaps/4.3.md 4.3.20).
//   imgpro11Units   (pure) the model on a bare machine, with the register writes in the order the firmware's driver
//                   makes them: the init (0x5050b735), the start (0x5050bb0f: +0x004 and its read-back, +0x040, +0x048,
//                   +0x074 = 1, 2, 4, 8, 16, the parameter block's 505 words), the go's +0x028 and its window code's
//                   +0x020 = 7, +0x00c, +0x018, the handler's acknowledge (0x5048c159) and the end (0x5050bbc3). Checks:
//                   the register file and the bus errors around it, a start refused while powered down, without +0x00c,
//                   with a value other than 1, without the whole parameter block and while a run is in progress; the end
//                   raised RUN_NS of lab time after the start (A-IMGPRO11-1) with no memory written, IRQ 296 while the
//                   end and the enable are set, the status written to clear
//   windowForms     (firmware: the main blocks of E143, E146 and E147) unit11Window finds unit 11's go, the window code
//                   it calls and the window's copy on each body: E143 0x3ffe1bbd at 0x51a70bbd, E146 0x3ffe1bbd at
//                   0x51a82bbd, E147 0x3ffe1d22 at 0x51a8cd22, the window's memcpy (the port's) at the same distance;
//                   controls: a block with the window code's form twice, or with the memcpy's head changed, is refused
//   driverSession   (firmware, E143) the firmware's own driver on the model, natively, after one picture with
//                   OM_EMU_REC_WB=on (whose H-RECIMGPRO attached the library's IRQs, IRQ 296 with the handler
//                   0x5048c159 among them): the start on a request of the lab's (no callback, the request's chain byte
//                   +263 0), the go with H-WINDOW (the window code run once from 0x51a70bbd), a run started; lab time on,
//                   its end raised, IRQ 296 taken by the handler natively, which acknowledges the status and clears the
//                   enable; the end powers the unit down. Then the run's probe (OM_EMU_REC_WB=run, a second session): the
//                   picture's run natively past H-RECWB's set reaches unit 11's start (505 parameter words written, the
//                   unit powered up) and stops before the go, at the pipeline block's 0x9c203440 written 3 by
//                   0x504825ec in the request's phase 5 (S-IMGPIPE refuses it): the next stop (4.3.20)
//   node emu/test/test_imgpro11.mjs [--session] [--no-probe]
import fs from 'node:fs';
import path from 'node:path';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { RUN_NS, PARAM_NEED } from '../src/dev/imgpro11.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;

export function imgpro11Units() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { imgpro11: u, intc, clock, bus } = m.devices, irq = BOARD.imgpro11.irq;
  let said = '';
  m.stderr = (s) => { said = s; };
  const rd = (o, w = 4) => u.read(o, w, false), wr = (o, v, w = 4) => u.write(o, v, w, false);
  const line = () => intc.line[irq] === 1;
  ok(u !== undefined && u.cfg.base === 0x9C400000 && irq === 296 && !u.touched, 'the machine builds unit 11 on the E143 board with IRQ 296, untouched');
  // the init (0x5050b735): +0x004, +0x030, +0x070 = 31, +0x000
  wr(0x004, 1); wr(0x030, 1); wr(0x070, 31); wr(0x000, 1);
  ok(!u.powered && rd(0x000) === 1 && rd(0x004) === 1 && rd(0x020) === 0 && rd(0x028) === 0, 'the init leaves it powered down, +0x000 and +0x004 read back, status and enable 0');
  ok([0x008, 0x00c, 0x018, 0x030, 0x070, 0x074, 0x080, 0x860].every((o) => throwsAs(() => rd(o), BUS)) && /UNKNOWN read 0x9c400860/.test(said),
    'a word the driver does not read is a bus error on read, the parameter block\'s among them');
  ok([0x010, 0x014, 0x01c, 0x024, 0x02c, 0x050, 0x078, 0x07c, 0x868, 0xffc].every((o) => throwsAs(() => wr(o, 1), BUS)), 'a write the driver does not make is a bus error');
  ok(throwsAs(() => wr(0x080, 1, 2), BUS) && throwsAs(() => wr(0x082, 1), BUS) && throwsAs(() => u.write(0x080, 1, 4, true), BUS), 'a halfword, an unaligned word and a debugger write are bus errors');
  // the start's words, then the block, then the go and the window code
  const block = Array.from({ length: PARAM_NEED }, (_, i) => (0x1000 + 7 * i) >>> 0);
  const start = (n = PARAM_NEED) => {
    wr(0x004, 1); rd(0x004); wr(0x040, 1); wr(0x048, 1);
    for (const v of [1, 2, 4, 8, 16]) wr(0x074, v);
    for (let i = 0; i < n; i++) wr(0x080 + 4 * i, block[i]);
  };
  const go = () => { wr(0x028, 1); wr(0x020, 7); wr(0x00c, 1); wr(0x018, 1); };
  // refusals
  wr(0x000, 1);
  for (let i = 0; i < PARAM_NEED; i++) wr(0x080 + 4 * i, block[i]);
  wr(0x00c, 1);
  ok(throwsAs(() => wr(0x018, 1), BUS) && /powered down/.test(said) && u.runs === 0, 'a start while powered down (+0x000 written last) is refused');
  start();
  ok(throwsAs(() => wr(0x018, 1), BUS) && /without \+0x00c/.test(said), 'a start without +0x00c since the last start is refused');
  ok(throwsAs(() => wr(0x00c, 2), BUS) && /writes 1/.test(said), 'a start word other than 1 is refused');
  start(PARAM_NEED - 1);
  u.params.delete(0x080 + 4 * (PARAM_NEED - 1));
  wr(0x00c, 1);
  ok(throwsAs(() => wr(0x018, 1), BUS) && /1 of the parameter block's words/.test(said) && u.runs === 0, 'a start without the whole parameter block written since the last start is refused');
  // the run
  start();
  const before = new Uint8Array(64); bus.read(0xa0000000, before);
  const t0 = clock.t;
  go();
  ok(u.runs === 1 && u.busy() && u.params.size === 0 && !line() && rd(0x020) === 0 && rd(0x028) === 1, 'the go and the window code start a run: busy, the program cleared, the enable set, the line low');
  ok(u.pending?.first === block[0] && u.pending?.words === PARAM_NEED, `the run keeps the block's record (${u.pending?.words} words, the first ${h8(u.pending?.first)})`);
  start();
  wr(0x00c, 1);
  ok(throwsAs(() => wr(0x018, 1), BUS) && /in progress/.test(said), 'a start while a run is in progress is refused');
  u.params.clear(); u.armed = false;
  u.complete(t0 + RUN_NS - 1);
  ok(u.busy() && !line(), 'no end before RUN_NS of lab time');
  u.complete(t0 + RUN_NS);
  const after = new Uint8Array(64); bus.read(0xa0000000, after);
  ok(!u.busy() && (rd(0x020) & 1) === 1 && line() && u.last()?.n === 1 && u.last()?.end_ns - u.last()?.t_ns === RUN_NS, `the end raised RUN_NS after the start (A-IMGPRO11-1), status bit 0 and IRQ ${irq} high`);
  ok(after.every((b, i) => b === before[i]), 'the run writes no memory (S-IMGPRO11 computes nothing)');
  // the handler (0x5048c159): status & enable written back to the status, the enable 0
  const st = rd(0x020), en = rd(0x028);
  wr(0x020, st & en); wr(0x028, 0);
  ok(rd(0x020) === 0 && rd(0x028) === 0 && !line(), 'the handler\'s acknowledge clears the status and the enable, the line low');
  ok(throwsAs(() => wr(0x028, 2), BUS) && /other than bit 0/.test(said), 'an enable bit other than bit 0 is refused');
  // the end (0x5050bbc3)
  wr(0x020, 7); wr(0x008, 1); wr(0x070, 31); wr(0x04c, 1); wr(0x044, 1); wr(0x000, 1); rd(0x000);
  ok(!u.powered && !u.busy() && !line(), 'the end powers the unit down');
  return t;
}

// the main block of a body (the descrambled block 0, src/fw/models.mjs romPath under the repository)
async function mainBlock(code) {
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { REPO } = await import('../checks/lib/env.mjs');
  return new Uint8Array(fs.readFileSync(path.join(REPO, romPath(MODELS[code]))));
}

export async function windowForms() {
  const t = tester(), { ok } = t;
  const { unit11Window } = await import('../src/lab/rec.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const want = { E143: [0x3ffe1bbd, 0x51a70bbd], E146: [0x3ffe1bbd, 0x51a82bbd], E147: [0x3ffe1d22, 0x51a8cd22] };
  for (const [code, [call, win]] of Object.entries(want)) {
    const img = await mainBlock(code), port = code === 'E143' ? null : PORTS[code]?.[0x3ffe18ea];
    const memcpy = port === undefined || port === null ? 0x3ffe18ea : port;
    const W = unit11Window(img, memcpy);
    ok(!W.skip && W.call === call && W.window === win && W.delta === ((win - call) >>> 0) && (W.delta & 0xfff) === 0,
      `${code}: unit 11's go calls the window code ${h8(W.call)} (want ${h8(call)}), found at ${h8(W.window)} (want ${h8(win)}), the window's copy ${h8(W.delta)} on (memcpy ${h8(memcpy)})${W.skip ? `: ${W.skip}` : ''}`);
    if (code !== 'E143') continue;
    // controls: the window code's form twice, the memcpy's head changed
    const two = img.slice(); two.set(two.subarray(W.window - 0x50000000, W.window - 0x50000000 + 25), 0x100);
    const c1 = unit11Window(two, memcpy);
    ok(/found 2 times/.test(c1.skip ?? ''), `control: with the window code's form twice the reading is refused (${c1.skip})`);
    const bent = img.slice(); bent[memcpy + W.delta - 0x50000000] ^= 0xff;
    const c2 = unit11Window(bent, memcpy);
    ok(/holds no memcpy/.test(c2.skip ?? ''), `control: with the window copy's memcpy changed the reading is refused (${c2.skip})`);
  }
  return t;
}

// one session (E143): a picture with rec_wb, then the steps after it
async function session(recWb, after) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} }, rec_wb: recWb });
  try {
    pl.open_session();
    const run = (inp) => { pl.run_input(inp); if (pl.error) throw pl.error; };
    let stop = null;
    try {
      run({ type: 'scene', change: { liveview: true } });
      run({ type: 'token', token: 'WAIT:300' });
      for (const inp of [{ type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' },
        { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }, { type: 'token', token: 'WAIT:300' }]) run(inp);
    } catch (e) { stop = String(e?.message ?? e); }
    return await after(pl, stop);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
}

export async function driverSession({ probe = true } = {}) {
  const t = tester(), { ok } = t;
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { unit11Window, hookWindow } = await import('../src/lab/rec.mjs');
  t.model = MODEL;
  if (MODEL !== 'E143') { ok(false, `driverSession runs on E143 (its driver's addresses), not ${MODEL}`); return t; }
  await session('on', async (pl, stop) => {
    const s = pl.session, lab = s.lab, sim = lab.sim, u = sim.m.devices.imgpro11, irq = BOARD.imgpro11.irq;
    ok(stop === null && s.storage.rec.images.length === 1 && !u.touched, `the picture with OM_EMU_REC_WB=on is recorded, unit 11 untouched (the run S-JPEGENC's)${stop ? `: ${stop.slice(0, 300)}` : ''}`);
    if (stop) return;
    const W = unit11Window(lab.image);
    // a request of the lab's: R +0 the record's word (0), +4 the request Q (callback 0 and its argument; +263 the
    // chain byte 0), +8 the parameter block
    const block = new Uint8Array(4 * PARAM_NEED);
    for (let i = 0; i < PARAM_NEED; i++) new DataView(block.buffer).setUint32(4 * i, (0x5a000000 + i) >>> 0, true);
    const Q = lab.alloc(new Uint8Array(512), 16), P = lab.alloc(block, 16), R = lab.alloc(new Uint8Array(64), 16);
    const w32 = (a, v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); sim.write(a, b); };
    w32(R + 4, Q); w32(R + 8, P);
    let windows = 0, handled = 0;
    hookWindow(lab, W, () => { windows += 1; });
    lab.observe(A(0x5048C159), () => { handled += 1; }, 'obs-test-irq296');
    try {
      lab.call(A(0x5050BB0F), { a0: R }, null, null, 2000000);
      ok(u.powered && u.params.size === PARAM_NEED && u.regs[0x080 >> 2] === 0x5a000000 && u.regs[0x860 >> 2] === (0x5a000000 + PARAM_NEED - 1) >>> 0 && u.regs[0x074 >> 2] === 16,
        `the start natively: powered up, the request's ${u.params.size} parameter words at +0x080..+0x860, +0x074 last 16`);
      lab.call(A(0x5050BB99), {}, null, null, 2000000);
      ok(windows === 1 && u.runs === 1 && u.busy() && u.enable === 1, `the go natively: the window code once through H-WINDOW (${windows}), a run started (${u.runs}), the enable set`);
      const t0 = lab.lab_time();
      lab.elapse(5, 'test unit 11');
      const r = u.last();
      ok(r?.n === 1 && r.end_ns - r.t_ns === RUN_NS && handled === 1 && u.status === 0 && u.enable === 0 && sim.m.devices.intc.line[irq] === 0,
        `lab time on (${(lab.lab_time() - t0) / 1e6} ms): the run's end, IRQ ${irq} taken by the handler 0x5048c159 natively (${handled}), the status and the enable cleared (${JSON.stringify({ status: u.status, enable: u.enable })})`);
      lab.calls(A(0x5050BBC3), { a0: R }, undefined, undefined, 2000000);   // (reached through the record's pointer 0x5063ef80: a calls)
      ok(!u.powered && sim.u32(R) === 0, 'the end natively powers the unit down and clears the request\'s word');
    } catch (e) {
      ok(false, `unit 11's driver stopped: ${String(e?.message ?? e).slice(0, 600)}`);
    } finally {
      for (const a of [W.call, A(0x5048C159)]) lab.hooks.delete(runtime(a));
    }
  });
  if (!probe) return t;
  // the run's probe: the picture's run natively past the set stops at the pipeline block in the request's phase 5
  await session('run', async (pl, stop) => {
    const s = pl.session, u = s.lab.sim.m.devices.imgpro11, rec = s.storage.rec;
    ok(rec.unit11 && rec.unit11.window === 0x51a70bbd, `OM_EMU_REC_WB=run reads unit 11's window (${rec.unit11 ? h8(rec.unit11.window) : rec.unit11_skip})`);
    ok(!!stop && /0x504825ec/.test(stop) && /imgpipe UNKNOWN write 0x9c203440 size 4 value 0x00000003/.test(stop),
      `the picture's run natively stops at the pipeline block's 0x9c203440 written 3 by 0x504825ec (phase 5's set-up): ${stop?.slice(0, 300)}`);
    ok(u.powered && u.params.size === PARAM_NEED && u.runs === 0 && u.enable === 0,
      `there unit 11 is started (powered, ${u.params.size} parameter words) and not yet gone (runs ${u.runs}): the stop comes before the go`);
  });
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = imgpro11Units();
  console.log(`unit 11 (S-IMGPRO11), its units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let bad = u.bad.length;
  if (process.argv.includes('--session')) {
    const f = await windowForms();
    console.log(`unit 11's window code (H-WINDOW) on E143, E146, E147: ${f.checks - f.bad.length}/${f.checks}`);
    f.bad.forEach((x) => console.log('  ', x));
    const d = await driverSession({ probe: !process.argv.includes('--no-probe') });
    console.log(`unit 11's driver natively on S-IMGPRO11 (${d.model}): ${d.checks - d.bad.length}/${d.checks}`);
    d.bad.forEach((x) => console.log('  ', x));
    bad += f.bad.length + d.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
