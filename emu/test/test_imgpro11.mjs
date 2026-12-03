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
//   stillUnits      (pure) unit 12 at 0x9c480000 (S-IMGPRO12, unit 11's model with unit 12's layout; 4.3.23) with its
//                   driver's writes in order: the start 0x5050cad7 (+0x074 = 1..32, the 949 words +0x080..+0xf50), the
//                   go 0x5050cb7d, the handler 0x5048c1b0's acknowledge, the end 0x5050cba0; a start refused with 948
//                   words, the second start's +0xf54 storage and +0xf58 refused; IRQ 297. And the pipeline block's still
//                   mode (S-PIPESTILL): outside it the still's pages (+0x1014, +0x2080, +0x30000, +0x40000..), +0x1a4
//                   and the read-back +0x0cf0 are refused as before; inside it they are storage, the go with +0x0f4 = 0
//                   is kept (its masks and start words) with no run, no end and IRQ 288 low, a word past the pages
//                   (+0x2600, +0x50000) and the codec's encode select are still refused; still_programs() (4.3.25)
//                   moves the first resizer program's end to a body's 5029 words and refuses a size of none
//   windowForms     (firmware: the main blocks of E143, E146 and E147) unit11Window finds unit 11's go, the window code
//                   it calls and the window's copy on each body: E143 0x3ffe1bbd at 0x51a70bbd, E146 0x3ffe1bbd at
//                   0x51a82bbd, E147 0x3ffe1d22 at 0x51a8cd22, the window's memcpy (the port's) at the same distance;
//                   controls: a block with the window code's form twice, or with the memcpy's head changed, is refused
//   resizerForms    (firmware: the main blocks of E143, E146 and E147; 4.3.25) resizerCopy finds the resizers'
//                   program copy once on each body with its counts: E143 0x50482e38 5026 and 32, E146 0x50474dee and
//                   E147 0x50483671 5029 and 32; control: the copy's form twice is refused
//   driverSession   (firmware, E143) the firmware's own driver on the model, natively, after one picture with
//                   OM_EMU_REC_WB=on (whose H-RECIMGPRO attached the library's IRQs, IRQ 296 with the handler
//                   0x5048c159 among them): the start on a request of the lab's (no callback, the request's chain byte
//                   +263 0), the go with H-WINDOW (the window code run once from 0x51a70bbd), a run started; lab time on,
//                   its end raised, IRQ 296 taken by the handler natively, which acknowledges the status and clears the
//                   enable; the end powers the unit down. Then the run's probe (OM_EMU_REC_WB=run, a second session): the
//                   picture's run natively past H-RECWB's set reaches unit 11's start (505 parameter words written, the
//                   unit powered up), its go after the request's phase 5 sets up the pipeline block's still program
//                   (S-PIPESTILL: kept once, masks 0x80051, 0x640002, 0xb00, +0x0f4 = 0), unit 12's start (the 949
//                   words; its first five 0x01010003, 5452, 4165, 5184, 3904) and go natively, and stops in unit 12's
//                   phase 5 at the JPEG codec's encode select, 0x99900008 written 1 by 0x5050a2f2, after the encode
//                   program's set-up: the next stop (4.3.23). Unit 11's block's words 1 and 2 are the Bayer frame's
//                   5208 x 3912 (S-RAWFRAME's geometry)
//   bodyRunSession  (firmware, E146 or E147: OM_EMU_MODEL; 4.3.25) the run's probe on the body: the window and the
//                   resizers read (5029 and 32 words), the run natively past the set stops at the same place as E143's,
//                   the codec's encode select written 1 by the body's 0x5050a2f2; unit 11 is never written (the job's
//                   enable byte, E146 +2469, is 0 there, so the request takes no unit 11, X); the still program's masks
//                   0x80051, 0x640002, 0x900 (C bit 9 clear) and its go +0x034 = B, +0x03c = 0x800, +0x0cc = 0,
//                   +0x024 = 0x80000 with no +0x0e8 / +0x0f4 (the body's go returns at the job's byte +187 1), so
//                   S-PIPESTILL keeps no go; the first resizer program's last word (+0x30000 + 4 x 5028) written;
//                   unit 12 started with the same first five words as on E143 and gone; still mode off after
//   node emu/test/test_imgpro11.mjs [--session] [--no-probe]   (OM_EMU_MODEL=E146 / E147: --session runs bodyRunSession)
import fs from 'node:fs';
import path from 'node:path';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { RUN_NS, PARAM_NEED, UNITS } from '../src/dev/imgpro11.mjs';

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

export function stillUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { imgpro12: u, imgpipe: p, intc, clock } = m.devices, irq = BOARD.imgpro12.irq, need = UNITS[12].need;
  let said = '';
  m.stderr = (s) => { said = s; };
  const rd = (o, w = 4) => u.read(o, w, false), wr = (o, v, w = 4) => u.write(o, v, w, false);
  ok(u !== undefined && u.cfg.base === 0x9C480000 && irq === 297 && need === 949 && u !== m.devices.imgpro11 && !u.touched, 'the machine builds unit 12 on the E143 board with IRQ 297 and 949 parameter words, untouched');
  ok(throwsAs(() => rd(0x080), BUS) && /om1\.imgpro12 UNKNOWN read 0x9c480080/.test(said), `unit 12's refusals name it (${said})`);
  const start = (n = need) => {
    wr(0x004, 1); rd(0x004); wr(0x040, 1); wr(0x048, 1);
    for (const v of [1, 2, 4, 8, 16, 32]) wr(0x074, v);
    for (let i = 0; i < n; i++) wr(0x080 + 4 * i, (0x2000 + i) >>> 0);
  };
  const go = () => { wr(0x028, 1); wr(0x020, 7); wr(0x00c, 1); wr(0x018, 1); };
  start(need - 1); wr(0x00c, 1);
  ok(throwsAs(() => wr(0x018, 1), BUS) && /1 of the parameter block's words \+0x080\.\.\+0xf50/.test(said) && u.runs === 0, `a start with 948 of the 949 words is refused (${said})`);
  u.params.clear();
  wr(0xf54, 5);
  ok(u.regs[0xf54 >> 2] === 5 && throwsAs(() => wr(0xf58, 1), BUS), 'the second start\'s last word +0xf54 is storage, +0xf58 a bus error');
  u.params.clear();
  start();
  const t0 = clock.t;
  go();
  ok(u.runs === 1 && u.busy() && u.pending?.words === need, `the start's 949 words and the go start a run (${u.pending?.words})`);
  u.complete(t0 + RUN_NS);
  ok(!u.busy() && intc.line[irq] === 1 && u.last()?.end_ns - u.last()?.t_ns === RUN_NS, `the end RUN_NS on (A-IMGPRO11-1), IRQ ${irq} high`);
  const st = rd(0x020), en = rd(0x028);
  wr(0x020, st & en); wr(0x028, 0);
  wr(0x020, 7); wr(0x008, 1); wr(0x070, 63); wr(0x04c, 1); wr(0x044, 1); wr(0x000, 1); rd(0x000);
  ok(intc.line[irq] === 0 && !u.powered && m.devices.imgpro11.runs === 0, 'the handler\'s acknowledge and the end: the line low, powered down; unit 11 untouched');
  // the pipeline block's still mode (S-PIPESTILL)
  const pw = (o, v) => p.write(o, v >>> 0, 4, false), pr = (o) => p.read(o, 4, false);
  const still = [[0x1014, 1], [0x2080, 2], [0x3440, 3], [0xa06c, 4], [0xd000, 5], [0x14800, 6], [0x30000, 7], [0x30000 + 4 * 5025, 8], [0x40000 + 4 * 31, 9]];
  ok(!p.still && still.every(([o, v]) => throwsAs(() => pw(o, v), BUS)) && [0x0cf0, 0x1a4].every((o) => throwsAs(() => pr(o), BUS)) && throwsAs(() => pw(0x1a4, 32), BUS),
    'outside still mode the still\'s pages, +0x1a4 and the read-backs are refused as before');
  p.still = true;
  for (const [o, v] of still) pw(o, v);
  pw(0x0cf0, 0x12340000); pw(0x1a4, pr(0x1a4) | 32);
  ok(still.every(([o, v]) => p.r(o) === v) && pr(0x0cf0) === 0x12340000 && pr(0x1a4) === 32, 'in still mode the still\'s pages are storage, +0x0cf0 and +0x1a4 read back');
  ok([0x2600, 0x30000 + 4 * 5026, 0x40080, 0x50000, 0x6fffc].every((o) => throwsAs(() => pw(o, 1), BUS)), 'a word past the still\'s pages is still refused');
  for (const [o, v] of [[0x004, 0x80051], [0x014, 0x640002], [0x01c, 0xb00], [0x034, 0x640002], [0x03c, 0xa00], [0x0cc, 0], [0x024, 0x80000], [0x0e8, 0x600000]]) pw(o, v);
  pw(0x0f4, 0);
  const g = p.still_gos.at(-1);
  ok(p.still_n === 1 && g?.masks.join() === [0x80051, 0x640002, 0xb00].join() && g.starts[0x0e8] === 0x600000 && g.starts[0x024] === 0x80000 && p.runs === 0 && !p.busy() && intc.line[BOARD.imgpipe.irq] !== 1,
    `the still's go (+0x0f4 = 0) is kept with its masks and start words, no run, no end, IRQ 288 low (${JSON.stringify(g)})`);
  p.jwrite(0x000c, 4, 4, false); p.jwrite(0x000c, 0, 4, false);
  ok(throwsAs(() => p.jwrite(0x0008, 1, 4, false), BUS) && /the codec's encode/.test(said), 'the codec\'s encode select is refused in still mode too (the JPEG encoder: S-JPEGENC\'s)');
  ok(throwsAs(() => pw(0x0f4, 5), BUS) && /only the decode's go/.test(said), 'a go with +0x0f4 = 5 is the decode\'s start, refused without its words');
  // a body's resizer programs (E146, E147: 5029 words; 4.3.25)
  p.still_programs({ 1: 5029, 2: 32 });
  pw(0x30000 + 4 * 5028, 10);
  ok(p.r(0x30000 + 4 * 5028) === 10 && throwsAs(() => pw(0x30000 + 4 * 5029, 1), BUS) && throwsAs(() => pw(0x40000 + 4 * 32, 1), BUS),
    'still_programs({1: 5029, 2: 32}): the first program\'s 5029th word is storage, the word after either program refused');
  ok(throwsAs(() => p.still_programs({ 1: 5029 }), Error) && throwsAs(() => p.still_programs({ 1: 0, 2: 32 }), Error), 'still_programs refuses a program without a size');
  p.still = false;
  ok(throwsAs(() => pw(0x1014, 1), BUS), 'still mode off: the pages refused again');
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

export async function resizerForms() {
  const t = tester(), { ok } = t;
  const { resizerCopy } = await import('../src/lab/rec.mjs');
  const want = { E143: [0x50482e38, 5026, 32], E146: [0x50474dee, 5029, 32], E147: [0x50483671, 5029, 32] };
  for (const [code, [at, n1, n2]] of Object.entries(want)) {
    const img = await mainBlock(code), C = resizerCopy(img);
    ok(!C.skip && C.at === at && C.words[1] === n1 && C.words[2] === n2,
      `${code}: the resizers' program copy at ${h8(C.at)} (want ${h8(at)}) with ${C.words?.[1]} and ${C.words?.[2]} words (want ${n1} and ${n2})${C.skip ? `: ${C.skip}` : ''}`);
    if (code !== 'E143') continue;
    const two = img.slice(); two.set(img.subarray(at - 0x50000000, at - 0x50000000 + 56), 0x100);
    ok(/found 2 times/.test(resizerCopy(two).skip ?? ''), `control: with the copy's form twice the reading is refused (${resizerCopy(two).skip})`);
  }
  return t;
}

// one session (E143; E146 and E147 for bodyRunSession): a picture with rec_wb, then the steps after it (before(pl)
// once the session is open, before the inputs)
async function session(recWb, after, before = () => {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} }, rec_wb: recWb });
  try {
    pl.open_session();
    before(pl);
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
  // the run's probe: the picture's run natively past the set, unit 11, the pipeline block's still program and unit 12
  // stops at the JPEG codec's encode in unit 12's phase 5 (4.3.23)
  await session('run', async (pl, stop) => {
    const s = pl.session, dev = s.lab.sim.m.devices, u = dev.imgpro11, u12 = dev.imgpro12, p = dev.imgpipe, rec = s.storage.rec;
    ok(rec.unit11 && rec.unit11.window === 0x51a70bbd && rec.unit11.resizers?.words[1] === 5026 && rec.unit11.resizers.words[2] === 32,
      `OM_EMU_REC_WB=run reads unit 11's window (${rec.unit11 ? h8(rec.unit11.window) : rec.unit11_skip}) and the resizers' programs (${JSON.stringify(rec.unit11?.resizers?.words)}, want 5026 and 32)`);
    ok(!!stop && /\(disasm 0x5050a2f2\)/.test(stop) && /imgpipe UNKNOWN write 0x99900008 size 4 value 0x00000001 .*the codec's encode/.test(stop),
      `the picture's run natively stops at the JPEG codec's encode select 0x99900008 = 1 (0x5050a2f2, the codec's start in unit 12's phase 5): ${stop?.split('\n').filter((l) => /stopped at|UNKNOWN/.test(l)).join(' | ').slice(0, 300)}`);
    ok(u.runs === 1 && u.powered && u.log.length === 0,
      `unit 11 started and gone (runs ${u.runs}, powered ${u.powered}), its end not yet due (no lab time since its go)`);
    ok(u.regs[0x084 >> 2] === 5208 && u.regs[0x088 >> 2] === 3912 && u.regs[0x08c >> 2] === 256,
      `unit 11's block: words 1..3 ${[0x084, 0x088, 0x08c].map((o) => u.regs[o >> 2]).join(', ')} (5208 x 3912: the Bayer frame's, S-RAWFRAME; 256)`);
    const g = p.still_gos;
    ok(g.length === 1 && g[0].masks.join() === [0x80051, 0x640002, 0xb00].join() && g[0].starts[0x0f4] === 0 && p.runs === 0 && !p.still,
      `the still program kept once by S-PIPESTILL (${JSON.stringify(g.map((x) => x.masks.map(h8)))}), the decode never run, still mode off after the picture`);
    const w12 = [0x080, 0x084, 0x088, 0x08c, 0x090].map((o) => u12.regs[o >> 2] >>> 0);
    ok(u12.runs === 1 && u12.powered && u12.log.length === 0 && w12.join() === [0x01010003, 5452, 4165, 5184, 3904].join(),
      `unit 12 started with its 949 words and gone (runs ${u12.runs}), its block's first words ${w12.join(', ')}`);
  });
  return t;
}

// the run's probe on E146 or E147 (OM_EMU_MODEL), as far as E143's reaches (4.3.25)
export async function bodyRunSession() {
  const t = tester(), { ok } = t;
  const { MODEL, A } = await import('../src/fw/model.mjs');
  t.model = MODEL;
  const want = { E146: { window: 0x51a82bbd }, E147: { window: 0x51a8cd22 } }[MODEL];
  if (!want) { ok(false, `bodyRunSession runs on E146 or E147, not ${MODEL}`); return t; }
  const own = [];
  await session('run', async (pl, stop) => {
    const s = pl.session, dev = s.lab.sim.m.devices, u = dev.imgpro11, u12 = dev.imgpro12, p = dev.imgpipe, rec = s.storage.rec;
    ok(rec.unit11?.window === want.window && rec.unit11.resizers?.words[1] === 5029 && rec.unit11.resizers.words[2] === 32,
      `${MODEL}: OM_EMU_REC_WB=run reads unit 11's window (${rec.unit11 ? h8(rec.unit11.window) : rec.unit11_skip}, want ${h8(want.window)}) and the resizers' programs (${JSON.stringify(rec.unit11?.resizers?.words)}, want 5029 and 32)`);
    const at = (A(0x5050A2F2) >>> 0).toString(16);
    ok(!!stop && stop.includes(`(disasm 0x${at})`) && /imgpipe UNKNOWN write 0x99900008 size 4 value 0x00000001 .*the codec's encode/.test(stop),
      `${MODEL}: the picture's run natively stops at the JPEG codec's encode select 0x99900008 = 1 (0x${at}, E143's 0x5050a2f2): ${stop?.split('\n').filter((l) => /stopped at|UNKNOWN/.test(l)).join(' | ').slice(0, 300)}`);
    ok(!u.touched && u.runs === 0, `${MODEL}: unit 11 never written (touched ${u.touched}, runs ${u.runs}): the request takes no unit 11 on this body`);
    const first = own.findIndex(([o]) => o === 0x004), second = own.findIndex(([o, v], i) => i > first && o === 0x004);
    const prog = own.slice(first, second < 0 ? undefined : second), v = (o) => prog.filter(([x]) => x === o).map(([, y]) => y);
    ok(first >= 0 && second > first && v(0x004).join() === '524369' && v(0x014).join() === String(0x640002) && v(0x01c).join() === String(0x900)
      && v(0x034).join() === String(0x640002) && v(0x03c).join() === String(0x800) && v(0x0cc).join() === '0' && v(0x024).join() === String(0x80000)
      && v(0x0e8).length === 0 && v(0x0f4).length === 0 && p.still_gos.length === 0 && p.runs === 0 && !p.still,
      `${MODEL}: the still program's masks and go ${JSON.stringify(prog.map(([o, x]) => `+${o.toString(16)}=${x.toString(16)}`))} (A 0x80051, B 0x640002, C 0x900; +0x034 B, +0x03c 0x800, +0x0cc 0, +0x024 0x80000, no +0x0e8 / +0x0f4), kept goes ${p.still_gos.length}, still mode ${p.still}`);
    ok(p.far.has(0x30000 + 4 * 5028) && !p.far.has(0x30000 + 4 * 5029), `${MODEL}: the first resizer program written to its 5029th word (+0x${(0x30000 + 4 * 5028).toString(16)})`);
    const w12 = [0x080, 0x084, 0x088, 0x08c, 0x090].map((o) => u12.regs[o >> 2] >>> 0);
    ok(u12.runs === 1 && u12.powered && u12.log.length === 0 && w12.join() === [0x01010003, 5452, 4165, 5184, 3904].join(),
      `${MODEL}: unit 12 started with its 949 words and gone (runs ${u12.runs}), its block's first words ${w12.join(', ')}`);
  }, (pl) => {
    const p = pl.session.lab.sim.m.devices.imgpipe, write = p.write.bind(p);
    p.write = (off, value, size, dbg) => { if (!dbg && p.still && off < 0x300) own.push([off, value >>> 0]); return write(off, value, size, dbg); };
  });
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = imgpro11Units(), v = stillUnits();
  console.log(`unit 11 (S-IMGPRO11), its units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  console.log(`unit 12 (S-IMGPRO12) and the pipeline block's still mode (S-PIPESTILL), their units: ${v.checks - v.bad.length}/${v.checks}`);
  v.bad.forEach((x) => console.log('  ', x));
  let bad = u.bad.length + v.bad.length;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (process.argv.includes('--session') && MODEL !== 'E143') {
    const b = await bodyRunSession();
    console.log(`the still's run under OM_EMU_REC_WB=run (${b.model}): ${b.checks - b.bad.length}/${b.checks}`);
    b.bad.forEach((x) => console.log('  ', x));
    bad += b.bad.length;
  } else if (process.argv.includes('--session')) {
    const f = await windowForms();
    console.log(`unit 11's window code (H-WINDOW) on E143, E146, E147: ${f.checks - f.bad.length}/${f.checks}`);
    f.bad.forEach((x) => console.log('  ', x));
    const c = await resizerForms();
    console.log(`the resizers' program copy (S-PIPESTILL) on E143, E146, E147: ${c.checks - c.bad.length}/${c.checks}`);
    c.bad.forEach((x) => console.log('  ', x));
    bad += c.bad.length;
    const d = await driverSession({ probe: !process.argv.includes('--no-probe') });
    console.log(`unit 11's driver natively on S-IMGPRO11 (${d.model}): ${d.checks - d.bad.length}/${d.checks}`);
    d.bad.forEach((x) => console.log('  ', x));
    bad += f.bad.length + d.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
