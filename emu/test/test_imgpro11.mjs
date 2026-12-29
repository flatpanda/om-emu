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
//                   (+0x2600, +0x50000), a go with other masks and the codec's encode select are still refused, and i-Enhance's
//                   picture of the thumbnail runs as outside it; still_programs() (4.3.25)
//                   moves the first resizer program's end to a body's 5029 words and refuses a size of none
//   stillEncodeUnits (pure) the still's measuring pass on a bare machine (S-STILLMEAS; 4.3.92): the go of the encode
//                   program with the codec in mode 2 waits for unit 12's 0x9c200220 = 1 (A-STILLMEAS-2), then raises
//                   IRQ 302 with the length of the lab's stream (A-STILLMEAS-1) and IRQ 288 with the resizer's end, no
//                   byte written; a repeated measure starts at once. The pass that writes (S-STILLENC): the lab's stream at
//                   the address asked and the second destination's rows in MM's pool, both ends together;
//                   controls: +0x0e8, the enables, +0x224, the codec's size, no stream of the lab's, outside still mode; of the
//                   writing pass a stream past the limit, no second address, an address off the bus, the limits
//                   The bus's ranges on E143, E146 and E147 (src/dev/bus.mjs busRanges): the High Res pool lies over the edit
//                   and the work pool and the play banks over E143's live-view range, the still pool over none; control:
//                   a still pool inside another range is refused
//   requestUnits    (pure) src/dev/imgreq.mjs on made-up requests of the kinds 21, 0 and 3 (the others: test_imgkinds.mjs); controls: any kind not read, a
//                   job of another kind, an unknown encode mode, a short read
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
//                   words; its first five 0x01010003, 5452, 4165, 5184, 3904) and go natively, then the encode's
//                   measuring pass (S-STILLMEAS), after which the library gives the same request to the handler again
//                   with R+2156 1 and mode 1, which writes the stream (S-STILLENC), and encodes PlayPic and the
//                   thumbnail by two requests of kind 3: the run returns 0 and the picture is recorded, with
//                   nothing written by the lab at Jpeg_Result's entry; its file on the card is that of
//                   OM_EMU_REC_WB=on but for the thumbnail, its length, the colour matrix and a flag (4.3.92). Unit
//                   11's block's words 1 and 2 are the Bayer frame's 5208 x 3912 (S-RAWFRAME's geometry). The two
//                   requests are decoded (src/dev/imgreq.mjs): the default still's kind, units, destinations, gains and
//                   look; and in a third session sharpness and noise filter 1 after those two settings are written
//   bodyRunSession  (firmware, E146 or E147: OM_EMU_MODEL; 4.3.25) the run's probe on the body: the window and the
//                   resizers read (5029 and 32 words), the run to its end as E143's, its file compared alike; the
//                   measuring pass's go writes +0x0e8 = 0x700000 (each after it 0x100000); the request
//                   takes no unit 11 (the job's enable byte, E146 +2469, is 0 there, X), which runs once before it, on
//                   its own, in REC_RAWNR (H-RECRAWNR, 4.3.126), and the development reads what it wrote; the still
//                   program's masks 0x80051, 0x640002, 0x900 (C bit 9 clear) and its go +0x034 = B, +0x03c = 0x800,
//                   +0x0cc = 0, +0x024 = 0x80000 with no +0x0e8 / +0x0f4 (the body's go returns at the job's byte +187
//                   1), so
//                   S-PIPESTILL keeps the go at +0x024; the first resizer program's last word (+0x30000 + 4 x 5028)
//                   written; unit 12 started once with the same first five words as on E143 and ended; still mode off
//                   after
//   node emu/test/test_imgpro11.mjs [--session] [--no-probe]   (OM_EMU_MODEL=E146 / E147: --session runs bodyRunSession)
import fs from 'node:fs';
import path from 'node:path';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD, boardOf } from '../src/fw/board.mjs';
import { busRanges } from '../src/dev/bus.mjs';
import { RUN_NS, PARAM_NEED, UNITS } from '../src/dev/imgpro11.mjs';
import { J, JE, P, RUN_NS as PIPE_NS } from '../src/dev/imgpipe.mjs';
import { FatVolume, mbrPartition } from '../refs/fat.mjs';
import { chainMemory, decodeRequest, RequestError, REQUEST_BYTES } from '../src/dev/imgreq.mjs';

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
  const block = Array.from({ length: PARAM_NEED }, (_, i) => (0x10001000 + 7 * i) >>> 0);        // (bit 28: a step of the chain)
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
  // (S-IMGDEV: a refusal is noted for the picture being computed, the first one; a debugger's read is none)
  u.develop = { wall: null };
  ok(throwsAs(() => u.unknown('read', 0x860, 4, 0, true), BUS) && u.develop.wall === null && throwsAs(() => wr(0x00c, 2), BUS) && throwsAs(() => rd(0x860), BUS) && /^unit 11's write at 0x9c40000c, value 0x00000002: .*writes 1/.test(u.develop.wall), `a refusal is told to the picture being computed: ${u.develop.wall}`);
  u.develop = null;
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
  ok(after.every((b, i) => b === before[i]), 'a run in the chain writes no memory (S-IMGPRO11 computes nothing)');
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
  // i-Enhance's picture of the thumbnail runs in still mode too, and any other program's go is refused by name
  const dst = 0xA0500000, small = [[0x004, 0x803c1], [0x014, 0x100001], [0x01c, 0], [0x46c, 0x10], [0x470, 0], [0x474, 0x76543210], [0x47c, 0x1000d00], [0x480, 4], [0x484, 0x40001],
    [P.pitch, 0x10], [P.format, 0x1000002], [0xb478, 0x1a40003], [P.src_size, 62 << 16 | 86], [P.src, 0x0B53CDF8], [P.dst, dst >>> 4], [P.dst_size, 60 << 16 | 80], [P.dst_last, 59 << 16 | 79],
    [0x034, 0x100001], [0x03c, 0], [0x0cc, 0], [0x024, 0x80000], [0x220, 1], [0x13c, 0x100000], [0x140, 0], [0x0e8, 0x100000]];
  for (const [o, v] of small) pw(o, v);
  const s0 = clock.t;
  said = ''; try { pw(0x0f4, 0); } catch { /* said has it */ }
  const ran = p.busy();
  clock.advance(s0 + PIPE_NS, false);
  ok(ran && !p.busy() && p.texture_runs === 1 && p.last()?.small === true && p.still_n === 1 && intc.line[BOARD.imgpipe.irq] === 1, `i-Enhance's picture of the thumbnail in still mode: a run and its end, no kept go (${p.texture_runs}, ${p.still_n}, ${said})`);
  p.write(0x120, 0x100000, 4, false);
  // the form without unit 11 (4.3.126): C and +0x03c without bit 9, kept at +0x024. E146's and E147's ends there;
  // E143's goes on with +0x0e8 and +0x0f4 = 0, the same go
  const seen = [];
  p.develop = { development: (regs, written) => seen.push([regs[0x01c >> 2], written.has(0xb950)]) };
  const short = (over = {}) => { for (const [o, v] of [[0x004, 0x80051], [0x014, 0x640002], [0x01c, 0x900], [0xb950, 7], [0x034, 0x640002], [0x03c, 0x800], [0x0cc, 0], [0x024, 0x80000]]) pw(o, over[o] ?? v); };
  const opens = p.still_open; p.still_open = true; short();
  const k = p.still_gos.at(-1);
  ok(p.still_n === 2 && seen.join() === `${0x900},true` && JSON.stringify(k.starts) === '{"36":524288}' && p.still_open && p.written.size === 0 && !p.busy(), `a go that ends with +0x024 is kept there and leaves +0x0e8 to the encode: ${JSON.stringify(k)}, ${seen}`);
  pw(0x0e8, 0x600000); pw(0x0f4, 0);
  ok(!opens && p.still_n === 2 && seen.length === 1 && k.starts[0x0e8] === 0x600000 && k.starts[0x0f4] === 0 && !p.still_open && !p.busy(), `with +0x0e8 and +0x0f4 = 0 behind it, it is one go still: ${JSON.stringify(k.starts)}`);
  short({ 0x03c: 0xa00 });
  ok(p.still_n === 2 && throwsAs(() => pw(0x0f4, 0), BUS) && /C 0x00000900: only the still's/.test(said), `(control) with unit 11's bit in +0x03c alone it is none: ${said}`);
  p.develop = null;
  for (const [masks, want] of [[[0x98080, 0x1191101, 0x400], /masks A 0x00098080, B 0x01191101, C 0x00000400: only the still's development/], [[0x80051, 0x640002, null], /C not written/]]) {
    masks.forEach((v, i) => { if (v !== null) pw([0x004, 0x014, 0x01c][i], v); });
    ok(throwsAs(() => pw(0x0f4, 0), BUS) && want.test(said) && p.still_n === 2 && !p.busy(), `a go in still mode with other masks is refused: ${said}`);
  }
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

// S-STILLMEAS on a bare machine: the still's measuring pass with the words 0x5048198b's go writes (X, E143), its ends
// with unit 12's 0x9c200220 = 1 before them, the pass after it refused by name
export function stillEncodeUnits() {
  const t = tester(), { ok } = t;
  let said = '';
  const pool = BOARD.still_pool[0];
  for (const code of ['E143', 'E146', 'E147']) {
    const { play_banks, edit_pool, lv_bank, work_pool, hires_pool, still_pool, dram_size } = boardOf(code), b = { play_banks, edit_pool, lv_bank, work_pool, hires_pool, still_pool };
    const r = busRanges(dram_size, b), meet = r.flatMap(([lo, hi, n], i) => r.slice(i + 1).filter(([a, e]) => a < hi && lo < e).map(([, , x]) => `${n} / ${x}`));
    ok(meet.join() === 'live-view banks / play banks,edit pool / High Res pool,work pool / High Res pool' && r.some(([, , n]) => n === 'still pool'), `${code}: the bus ranges that meet: ${meet}`);
    ok([edit_pool, work_pool, hires_pool, [0xA0000000, 0xA0001000]].every(([at]) => throwsAs(() => busRanges(dram_size, { ...b, still_pool: [at + 0x800, at + 0x900] }), Error)), `${code}, control: a still pool inside another range is refused`);
  }
  // the encode program's set-up and go; C and the go's words as the first pass's, or a repeat's; over: words changed
  const words = { first: [[0x224, 1], [0x13c, 0x500000]], again: [[0x220, 1], [0x13c, 0x100000]] };
  const bare = (stream = new Uint8Array(1234)) => {
    const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), p = m.devices.imgpipe;
    m.stderr = (x) => { said = x; };
    p.still = true; p.still_stream = stream;
    p.still_picture = (w, h) => new Uint8Array(2 * w * h).fill(0x5a);
    const pw = (o, v) => p.write(o, v >>> 0, 4, false), jw = (o, v) => p.jwrite(o, v >>> 0, 4, false);
    const pass = ({ which = 'first', mode = 0x8028, starts = 0x100000, over = {}, jover = {}, skip = null } = {}) => {
      const c = which === 'first' ? 0x507 : 0x107, w = (o, v) => { if (o !== skip) pw(o, over[o] ?? v); }, j = (o, v) => jw(o, jover[o] ?? v);
      const limit = mode & 0x20 ? 8 : 10077696;
      w(0x004, 0x98080); w(0x014, 0x1190101); w(0x01c, c);
      for (const [o, v] of [[P.dst_size, 3888 << 16 | 5184], [P.dst, 0xfacc8b8], [P.work, 0xfacc8b8], [0xb478, 3], [P.stream, 0xab0c7c00], [P.limit1, limit],
        [0x9cac, 0xc8], [0x9cb8, 0x1000002], [0xb564, pool >>> 4], [0xb5b8, 1200 << 16 | 1600]]) w(o, v);
      pw(0x1a4, p.read(0x1a4, 4, false) | 32);
      jw(J.reset, 4); jw(J.reset, 0); jw(J.encode, 1);
      j(J.mode, mode); j(J.mode2, 0x8200);
      j(J.lim0, mode & 0x20 ? 24 : limit + 64); j(J.lim1, mode & 0x20 ? 0 : (limit + 64) >>> 16);
      for (const [o, v] of [[JE.flag, 0xe0], [JE.mcus, 0x26717], [JE.mcus_hi, 2], [JE.width, 5184], [JE.height, 3888], [0x1068, 2], [0x1070, 0x10], [0x1074, 0], [JE.flag2, 4], [0x10a0, 0x100], [0x10a4, 1], [0x10b8, 0x1100], [0x10bc, 0x11]]) j(o, v);
      for (const [at, n] of [[0x1c00, 64], [0x1200, 64], [0x1300, 12], [0x1340, 12], [0x1400, 162], [0x1800, 162]]) for (let i = 0; i < n; i++) jw(at + 4 * i, 1);
      jw(J.mode, mode | 1);
      for (const [o, v] of [[0x0c8, 0x102], [0x12c, 60], [0x034, 0x1180001], [0x03c, c], [0x0cc, 5], [0x024, 0x80000], ...words[which], [0x140, mode & 0x20 ? 4 : 8], [0x0e8, starts], [0x0f4, 5]]) w(o, v);
    };
    return { m, p, pw, jw, pass, line: (n) => m.devices.intc.line[n] === 1 };
  };
  const { irq, irq_codec } = BOARD.imgpipe;
  const a = bare(), { p, pw, jw, pass, line } = a, { clock, bus } = a.m.devices;
  // (E143's development go before it: the go's +0x0e8 is then the encode's own)
  for (const [o, v] of [[0x004, 0x80051], [0x014, 0x640002], [0x01c, 0xb00], [0x0f4, 0]]) pw(o, v);
  pass();
  ok(p.still_measures === 1 && p.busy() && p.due === Infinity, `the measuring go is taken and waits (${p.still_measures}, due ${p.due})`);
  p.complete(clock.t + 1000 * RUN_NS);
  ok(p.busy() && p.log.length === 0 && !line(irq) && !line(irq_codec), 'no end while unit 12 has not ended, however late');
  pw(0x220, 1);
  const t0 = clock.t;
  ok(p.due === t0 + RUN_NS, 'unit 12\'s handler\'s 0x9c200220 = 1 starts it: its end RUN_NS on (A-STILLMEAS-2)');
  p.complete(t0 + RUN_NS - 1);
  ok(p.log.length === 0, 'and not before');
  p.complete(t0 + RUN_NS);
  const len = (p.jread(JE.len_hi, 4, false) << 16 | p.jread(JE.len, 4, false)) >>> 0, r = p.last();
  ok(line(irq) && line(irq_codec) && p.jread(JE.status, 4, false) === 1 && len === 1234 && r?.still && r.measure && r.bytes === 1234,
    `both ends together: IRQ ${irq} and ${irq_codec}, the codec's status 1 and the lab's stream's length (A-STILLMEAS-1: ${len})`);
  ok(p.read(0x120, 4, false) === 0x100000 && (p.read(0xb47c, 4, false) & 1) === 1, 'the pipeline\'s end is the resizer\'s, +0x120 bit 20 and +0xb47c bit 0; bit 22 is not raised');
  const back = new Uint8Array(16); bus.read(0xab0c7c00, back);
  ok(back.every((b) => b === 0), 'nothing is written at the stream\'s address');
  // the codec's handler (0x5048c1f5), then the pipeline's (0x5048bb88)
  jw(JE.status, 0); jw(JE.ack, 1); pw(0x108, 4);
  ok(!line(irq_codec) && p.read(0x12c, 4, false) === 4 && !p.busy(), 'the codec\'s handler: its line low, +0x108 = 4 sets +0x12c bit 2, the pass over');
  pw(0x120, 0x100000); pw(0x12c, 4); pw(0x13c, 0); pw(0x140, 0);
  ok(!line(irq), 'the pipeline\'s handler: its line low');
  // the pass that writes, S-STILLENC: a repeat, which starts at once (its go writes +0x220)
  const why = (b, o) => { said = ''; const th = throwsAs(() => b.pass(o), BUS); return th ? said : 'taken'; };
  pass({ which: 'again', mode: 0x8008 });
  ok(p.still_encodes === 1 && p.still_measures === 1 && p.due === clock.t + RUN_NS, 'the pass of mode 1 starts at once');
  p.still_stream.fill(7);
  p.complete(p.due);
  const got = new Uint8Array(1235), row = (y) => { const x = new Uint8Array(3201); bus.read(pool + 3200 * y, x); return x; };
  bus.read(0xab0c7c00, got);
  ok(got.subarray(0, 1234).every((x) => x === 7) && got[1234] === 0 && row(0).every((x) => x === 0x5a) && row(1199)[3199] === 0x5a && row(1199)[3200] === 0,
    'it writes the lab\'s stream at the stream\'s address and the 1600 x 1200 rows of the second destination, and no byte more');
  ok(line(irq) && line(irq_codec) && (p.read(0x12c, 4, false) & 8) === 8 && !p.busy() && p.last().second?.width === 1600, 'both ends together, +0x12c bit 3');
  const enc = { which: 'again', mode: 0x8008, starts: 0x700000, over: { 0x0e8: 0x100000 } }, no = (stream, o = {}) => why(bare(stream), { ...enc, ...o });
  ok(/past the limit/.test(no(new Uint8Array(10077697))), 'control: a stream past the limit is refused');
  // S-IMGDEV's computed picture (stubbed here), A-IMGDEV-5: past its limit the codec writes that many bytes and counts on
  const lim = bare(), long = new Uint8Array(10077696 + 5000).fill(9), tail = new Uint8Array(8), O = BOARD.imgpipe.irq_limit;
  lim.p.develop = {}; lim.p.developStill = () => ({ stream: long, of: {} }); lim.p.stillSecond = () => null;
  lim.pass(enc); lim.p.complete(lim.p.due);
  lim.m.devices.bus.read(0xab0c7c00 + 10077696 - 4, tail);
  ok(lim.line(O) && lim.line(irq_codec) && (lim.p.read(0x12c, 4, false) & 40) === 32 && (lim.p.jread(JE.len_hi, 4, false) << 16 | lim.p.jread(JE.len, 4, false)) === long.length && tail.join() === '9,9,9,9,0,0,0,0' && lim.p.still_overs === 1,
    `a computed stream past its limit: IRQ ${O} by +0x12c bit 5 without bit 3, the whole length, and no byte past the limit (${tail})`);
  const badSet = throwsAs(() => lim.pw(0x108, 8), BUS);
  lim.pw(0x12c, 32); const low = !lim.line(O); lim.jw(JE.status, 0); lim.jw(JE.ack, 1); lim.pw(0x140, 68); lim.pw(0x108, 68);
  ok(badSet && low && !lim.p.busy() && !lim.p.over, 'its handler\'s acknowledgement lowers the line, and the driver sets the pass\'s end itself, +0x108 = 68; another value there is refused');
  ok(/second output's \+0xb564 not written/.test(no(undefined, { skip: 0xb564 })) && /second output's 1200 rows from 0x90000000 .* not on the bus/.test(no(undefined, { over: { 0x0e8: 0x100000, 0xb564: 0x9000000 } })), 'control: no second address, or one off the bus');
  ok(/encode's limits/.test(no(undefined, { jover: { [J.lim0]: 24 } })), 'control: the measure\'s limit with the mode 1');
  // the second output's reduction (A-STILLENC-1): the nearest pixels of a 4 x 2 picture
  bus.write(pool, Uint8Array.of(1, 90, 2, 91, 3, 92, 4, 93, 5, 94, 6, 95, 7, 96, 8, 97));
  const small = p.nearest({ src: pool, src_pitch: 8, width: 4, height: 2 }, 2, 1);
  ok(small.join() === '6,94,8,97', `a 4 x 2 picture reduced to 2 x 1: ${small.join()}`);
  const b = bare();
  b.pass({ which: 'again' });
  ok(b.p.still_measures === 1 && b.p.due === b.m.devices.clock.t + RUN_NS, 'a repeated measure, whose go writes +0x220 itself, starts at once');
  // E146 and E147: no development go before, the encode's go starts the three resizers
  const c = bare();
  c.pass({ starts: 0x700000 });
  ok(c.p.still_measures === 1, 'without a development go before it (E146, E147) +0x0e8 is 0x700000');
  // controls
  const w2 = why(bare(), {}), w3 = why(bare(), { starts: 0x700000, over: { 0x13c: 0x400000 } }), w4 = why(bare(null), { starts: 0x700000 });
  ok(/\+0xe8 0x00100000/.test(w2), `control: +0x0e8 0x100000 with no development go is refused (${w2.slice(-160)})`);
  ok(/encode go .*\+0x13c 0x00400000/.test(w3), `control: another enable word is refused (${w3.slice(-160)})`);
  ok(/without a stream of the lab's/.test(w4), `control: without the lab's stream there is no length, and the go is refused (${w4.slice(-120)})`);
  const w5 = why(bare(), { starts: 0x700000, jover: { [JE.width]: 5168 } }), w6 = why(bare(), { starts: 0x700000, skip: 0x224 });
  ok(/5168 x 3888 against/.test(w5) && /\+0x224 0x00000000/.test(w6), `control: a codec size that is not the resizer's, and a go without +0x224 (${w6.slice(-120)})`);
  const d = bare(); d.p.still = false;
  ok(/UNKNOWN write 0x9c209cac/.test(why(d, { starts: 0x700000 })), 'control: outside still mode the program is refused');
  return t;
}

// a made-up request in memory and its decoding (src/dev/imgreq.mjs): each field at the offset the builder writes
export function requestUnits() {
  const t = tester(), { ok } = t, at = 0x62480000;
  const make = (n) => {
    const b = new Uint8Array(n), v = new DataView(b.buffer);
    const h = (o, ...x) => x.forEach((y, i) => v.setUint16(o + 2 * i, y & 0xffff, true)), w = (o, x) => v.setUint32(o, x >>> 0, true);
    return { b, h, w, read: (a, k) => { if (a !== at) throw new Error(`read at ${h8(a)}`); return b.slice(0, k); } };
  };
  const picture = (r, o, [addr, format, pitch, width, height]) => { r.w(o, addr); r.h(o + 8, format, pitch, width, height); };
  const jpeg = (r, o, { limit, scale, mode, kind }) => { r.w(o + 32, limit); r.w(o + 36, 77); r.h(o + 40, scale, kind, 256, 1311); r.b.set([4, 2, 3, mode, 5], o + 48); };
  const job = (r, j) => {
    picture(r, j + 20, [0xb8000000, 1031, 5360, 5208, 3912]); r.h(j + 36, 5184, 3888, 6, 8, 2604, 1956);
    picture(r, j + 916, [0xab000000, 7170, 5184, 5184, 3888]); jpeg(r, j + 916, { limit: 1000000, scale: 44, mode: 2, kind: 4 });
    picture(r, j + 972, [0x8c000000, 3074, 1600, 1600, 1200]);
    r.h(j + 1368, 1, 2, 3, 4); r.h(j + 1392, 264, 225, 128, 129); r.h(j + 1400, 265, 226, 130, 131); r.h(j + 1408, 9, 8, 7, 6, 5, 4, 3, 2);
    r.h(j + 1424, 198, -56, -14, -24, 182, -30, 5, -36, 159); r.h(j + 1442, 1536);
    r.b.set([255, 1, 2, 3, 254, 1], j + 1464); r.b.set([6, 7], j + 1471); r.b.set(Array.from({ length: 17 }, (_, i) => 20 + i), j + 1477); r.b[j + 1663] = 1; r.w(j + 1296, 0x62470074);
  };
  const r21 = make(REQUEST_BYTES[21]);
  r21.b[16] = r21.b[36] = r21.b[308] = 21; r21.h(12, 0, 0x1000);
  picture(r21, 40, [0xb8000000, 1031, 5360, 5208, 3912]); r21.h(128, 1, 2, 3, 4, 260, 220, 127, 126); r21.h(272, 1536); r21.b.set([2, 1], 283); r21.h(286, 1024);
  r21.h(320, 3333, 5216, 5184, 3904); r21.h(424, 264, 225, 128, 129); r21.h(440, 1536); r21.b.set([255, 254], 444); r21.b[453] = 2; r21.h(454, 1024);
  job(r21, 456); r21.w(2152, 0x79fb8c00); r21.b.set([1, 1, 4], 2156);
  const q = decodeRequest(r21.read, at), d = q.destinations;
  ok(q.kind === 21 && q.mode === 0x1000 && q.stage === 0 && q.u11 === 1 && q.u12 === 4 && q.repeat === 1 && q.work === 0x79fb8c00, `kind 21: its units, the repeat and the work memory (${JSON.stringify([q.u11, q.u12, q.repeat, h8(q.work)])})`);
  ok(JSON.stringify(q.sources) === JSON.stringify([{ address: 0xb8000000, address2: 0, format: 1031, pitch: 5360, width: 5208, height: 3912, used: [5184, 3888], from: [6, 8], centre: [2604, 1956] }]), `its source (${JSON.stringify(q.sources)})`);
  ok(d.length === 2 && d[0].address === 0xab000000 && d[0].format === 7170 && JSON.stringify(d[0].jpeg) === JSON.stringify({ mode: 2, does: 'measure', limit: 1000000, length: 77, scale: 44, picture: 4, bounds: [256, 1311], exponents: [4, 2, 3], corrections: 5 })
    && d[1].address === 0x8c000000 && d[1].format === 3074 && d[1].jpeg === null, `its two destinations, the JPEG's rate control with the first (${JSON.stringify(d)})`);
  ok(q.gains.set1.join() === '264,225,128,129' && q.gains.set2.join() === '265,226,130,131' && q.gains.more.join() === '9,8,7,6,5,4,3,2' && q.black.join() === '1,2,3,4' && q.matrix.join() === '198,-56,-14,-24,182,-30,5,-36,159' && q.sensitivity === 1536, 'its gains, black, matrix (signed) and sensitivity');
  const l = q.look;
  ok([l.sharpness, l.contrast, l.gradation, l.saturation, l.noise_filter, l.colour_space, l.monotone_filter, l.monotone_colour, l.hue, l.vividness, ...l.creator, l.grain, l.shading, l.phase, l.hdr].join() === '-1,1,2,3,-2,1,6,7,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,1' && l.tone === 0x62470074,
    `its look (${JSON.stringify(l)})`);
  ok(q.unit11.gains.join() === '260,220,127,126' && q.unit11.chain === 2 && q.unit11.pass === 1 && q.unit11.lines === 1024 && q.unit12.format === 3333 && q.unit12.width === 5184 && q.unit12.sharpness === -1 && q.unit12.noise_filter === -2 && q.unit12.chain === 2 && q.unit12.lines === 1024,
    `the units' own parts (${JSON.stringify([q.unit11, q.unit12])})`);
  const r0 = make(REQUEST_BYTES[0]); job(r0, 0);
  const q0 = decodeRequest(r0.read, at);
  ok(q0.kind === 0 && q0.u11 === 0 && q0.u12 === 0 && q0.repeat === null && q0.unit11 === undefined && JSON.stringify(q0.look) === JSON.stringify(l) && JSON.stringify(q0.destinations) === JSON.stringify(d), 'kind 0: the same job alone, no unit');
  const r3 = make(REQUEST_BYTES[3]); r3.b[16] = 3; picture(r3, 20, [0x8c000000, 3074, 1600, 1600, 1200]); picture(r3, 596, [0xab100000, 7170, 160, 160, 120]); jpeg(r3, 596, { limit: 9728, scale: 20, mode: 1, kind: 520 }); r3.b.set([2, 3, 1], 923); r3.h(928, 1536);
  const q3 = decodeRequest(r3.read, at);
  ok(q3.kind === 3 && q3.sources[0].format === 3074 && q3.destinations.length === 1 && q3.destinations[0].jpeg.does === 'encode' && q3.destinations[0].jpeg.picture === 520 && q3.gains === null && Object.values(q3.look).join() === '2,3,1' && q3.sensitivity === 1536, `kind 3: a picture to a JPEG (${JSON.stringify(q3)})`);
  // controls
  const refuses = (r, re) => { try { decodeRequest(r.read, at); return false; } catch (e) { if (!(e instanceof RequestError)) throw e; return re.test(e.message); } };
  ok([4, 7, 8, 10, 12, 15, 19, 20, 22, 255].every((k) => { const r = make(4096); r.b[16] = k; return refuses(r, new RegExp(`of kind ${k}: only`)); }), 'control: any other kind is refused by its number');
  r21.b[456 + 16] = 15; ok(refuses(r21, /21, 21 and 15/), 'control: a kind 21 request whose job is not of kind 0 is refused (the handler\'s kind 15 while it runs)'); r21.b[456 + 16] = 0;
  r21.b[456 + 916 + 51] = 7; ok(refuses(r21, /destination 0 asks the encode's mode 7/), 'control: an encode mode the issue does not know is refused'); r21.b[456 + 916 + 51] = 2;
  ok(refuses({ read: (a, k) => r21.b.slice(0, Math.min(k, 100)) }, /100 of its 2160 bytes/), 'control: a request the memory does not hold whole is refused');
  // the work memory of the four forms on the still's frame, by hand: a row of the 3333 picture 21440 bytes, of the
  // mosaic 8576
  const S = { pitch: 5360, width: 5208, height: 3912 }, M = (u11, u12, plane) => { const m = chainMemory(S, { u11, u12, plane }); return [m.planes, m.mosaic, m.whole, m.ring, m.side, m.work, m.rows].map((x) => x ?? '-').join(); };
  const planes = 2 * 5248 * 3912, own = 2 * planes + 2624 * 3912 + 2 * 2624 * 1970, B = own + 8576 * 1024, all = 21440 * 3912;
  ok(M(1, 4) === [planes, own, B, B + all, B + all + 21440 * 1024, B + all + (21440 + 5248) * 1024, 1024].join(), `both units: ${M(1, 4)}`);
  ok(M(0, 4) === ['-', '-', 0, all, all + 21440 * 2048, all + (21440 + 5248) * 2048, 2048].join() && M(0, 4, true) === ['-', '-', 0, all, '-', all + all, 3912].join(), `unit 12 alone, and with a plane of the caller's: ${M(0, 4)}; ${M(0, 4, true)}`);
  ok(M(1, 0) === [planes, own, '-', '-', '-', '-', 3912].join() && M(0, 0) === ['-', '-', '-', '-', '-', '-', 2048].join(), `unit 11 alone has its output whole, neither has no buffer: ${M(1, 0)}; ${M(0, 0)}`);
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
  const { unit11Window } = await import('../src/lab/rawnoise.mjs');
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
// (set(pl) in the live view, before the shutter)
async function session(recWb, after, before = () => {}, set = () => {}) {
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
      set(pl);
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
  const { watchRequests: watchImage } = await import('../src/lab/imgwatch.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { unit11Window, hookWindow } = await import('../src/lab/rawnoise.mjs');
  t.model = MODEL;
  if (MODEL !== 'E143') { ok(false, `driverSession runs on E143 (its driver's addresses), not ${MODEL}`); return t; }
  const ref = {};
  await session('on', async (pl, stop) => {
    const s = pl.session, lab = s.lab, sim = lab.sim, u = sim.m.devices.imgpro11, irq = BOARD.imgpro11.irq;
    ok(stop === null && s.storage.rec.images.length === 1 && !u.touched, `the picture with OM_EMU_REC_WB=on is recorded, unit 11 untouched (the run S-JPEGENC's)${stop ? `: ${stop.slice(0, 300)}` : ''}`);
    if (stop) return;
    ref.on = cardPicture(s);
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
  // the run's probe: the picture's run natively past the set, unit 11, the pipeline block's still program, unit 12 and
  // the encodes, the measuring pass and those that write, to the run's end (4.3.23, 4.3.92)
  const passes = [], kinds = [], chain = [];
  await session('run', async (pl, stop) => {
    const s = pl.session, dev = s.lab.sim.m.devices, u = dev.imgpro11, u12 = dev.imgpro12, p = dev.imgpipe, rec = s.storage.rec;
    ok(rec.unit11 && rec.unit11.window === 0x51a70bbd && rec.unit11.resizers?.words[1] === 5026 && rec.unit11.resizers.words[2] === 32,
      `OM_EMU_REC_WB=run reads unit 11's window (${rec.unit11 ? h8(rec.unit11.window) : rec.unit11_skip}) and the resizers' programs (${JSON.stringify(rec.unit11?.resizers?.words)}, want 5026 and 32)`);
    finished(t, s, stop, 'E143');
    ok(u.runs === 1 && !u.powered && u.log.length === 1, `unit 11 started once and ended, powered down (runs ${u.runs}, ends ${u.log.length}, powered ${u.powered})`);
    encoded(t, p, 'E143');
    stillKinds(t, kinds, 'E143');
    ref.run = cardPicture(s);
    sameFile(t, ref, 'E143', passes[0]?.request.matrix);
    defaults(t, passes);
    memory(t, passes[0].request.sources[0], passes[0].request, chain, passes[0].request.work, 'E143');
    ok(u.regs[0x084 >> 2] === 5208 && u.regs[0x088 >> 2] === 3912 && u.regs[0x08c >> 2] === 256,
      `unit 11's block: words 1..3 ${[0x084, 0x088, 0x08c].map((o) => u.regs[o >> 2]).join(', ')} (5208 x 3912: the Bayer frame's, S-RAWFRAME; 256)`);
    const g = p.still_gos;
    ok(g.length === 1 && g[0].masks.join() === [0x80051, 0x640002, 0xb00].join() && g[0].starts[0x0f4] === 0 && p.runs === 7 && !p.still,
      `the still program kept once by S-PIPESTILL (${JSON.stringify(g.map((x) => x.masks.map(h8)))}), seven runs of the block, still mode off after the picture`);
    const w12 = [0x080, 0x084, 0x088, 0x08c, 0x090].map((o) => u12.regs[o >> 2] >>> 0);
    ok(u12.runs === 1 && !u12.powered && u12.log.length === 1 && w12.join() === [0x01010003, 5452, 4165, 5184, 3904].join(),
      `unit 12 started once with its 949 words and ended (runs ${u12.runs}, ends ${u12.log.length}), its block's first words ${w12.join(', ')}`);
  }, (pl) => { watchImage(pl.session.lab, kinds); watchRequests(pl, passes); watchChain(pl, chain); });
  // sharpness and the noise filter set to 1 (the setting table's kinds 33049 and 38681): both reach the job and unit 12's part
  const own = [];
  await session('run', async (pl, stop) => {
    const q = own[0]?.request;
    ok(stop === null && own.length === 2 && q?.look.sharpness === 1 && q.look.noise_filter === 1 && q.unit12.sharpness === 1 && q.unit12.noise_filter === 1,
      `MODE_SHARP 1 and MODE_NF 1 reach the request: its look ${JSON.stringify([q?.look.sharpness, q?.look.noise_filter])}, unit 12's part ${JSON.stringify([q?.unit12.sharpness, q?.unit12.noise_filter])} (${stop})`);
  }, (pl) => watchRequests(pl, own), (pl) => {
    for (const kind of [33049, 38681]) pl.session.lab.call(A(0x5004188B), { d0: kind, d1: 0, a0: 0, a1: 1 }, null, null, 2000000);
  });
  return t;
}
// the picture of a session's run under 'run' recorded, the run's status 0 and its results the firmware's own
function finished({ ok }, s, stop, who) {
  const im = s.storage.rec.images.at(-1), r = im?.results?.[0], ran = s.storage.rec.ran;
  ok(stop === null && s.storage.rec.images.length === 1 && im.steps.run_status.join() === '0' && im.steps.measures === 1 && im.steps.encodes === 1,
    `${who}: the picture's run natively returns 0 and the picture is recorded (${JSON.stringify(im?.steps)})${stop ? `: ${stop.slice(0, 600)}` : ''}`);
  ok(r?.native === true && r.prim.len > 0 && r.thumb.len > 0 && r.thumb.len <= 9728 && ran.has('S-STILLENC') && ran.has('A-STILLENC-1'),
    `${who}: at Jpeg_Result's entry the lengths are in the records, the lab writes nothing there (${JSON.stringify(r)})`);
}
// the block's encodes of a still: the measure and the primary, PlayPic measured and encoded twice (its scale corrected
// again), the thumbnail encoded twice, each from the picture an earlier one left
function encoded({ ok }, p, who) {
  const L = p.log, of = (r) => `${r.width}x${r.height} ${r.measure ? 'm' : 'e'}`;
  ok(L.map(of).join() === ['5184x3888 m', '5184x3888 e', '1600x1200 m', '1600x1200 e', '1600x1200 e', '160x120 e', '160x120 e'].join() && !p.busy(), `${who}: the block's encodes ${L.map(of).join(', ')}`);
  if (L.length !== 7) return;
  ok(L[0].bytes === L[1].bytes && L[1].second.width === 1600 && L[2].scaled.src === L[1].second.dst && L[4].second.width === 228 && L[4].second.height === 172 && L[5].scaled.src === L[4].second.dst,
    `${who}: PlayPic's source is the primary's second picture ${JSON.stringify(L[1].second)}, the thumbnail's is PlayPic's ${JSON.stringify(L[4].second)}`);
}
// the session's one picture as it lies on the card
function cardPicture(s) {
  const card = s.storage.card, v = new FatVolume((lba, n) => card.read(lba, n), mbrPartition(card.read(0, 1)).start), file = s.camapp.images.at(-1)?.file;
  return file ? v.data(v.find(file.path.split('\\').slice(1).join('/'))) : new Uint8Array(0);
}
// the file under 'run' against the file under 'on': the same size, the primary's stream byte for byte, and in the
// header area only the thumbnail, its length (two places), the maker notes' colour matrix (the request's, doubled, which
// callback phase 2 gives) and a flag that unit 11 ran (two places; on E146 and E147 since REC_RAWNR runs it, 4.3.126)
function sameFile({ ok }, { on, run }, who, matrix = null) {
  const d = [];
  if (on?.length && on.length === run?.length) for (let i = 0; i < on.length; i++) if (on[i] !== run[i]) { if (d.length && i - d.at(-1)[1] <= 8) d.at(-1)[1] = i; else d.push([i, i]); }
  const flags = d.filter(([a, b]) => a === b), rest = d.filter(([a, b]) => a !== b), view = run && new DataView(run.buffer, run.byteOffset, run.byteLength), at = rest[2]?.[0];
  const same = on?.length > 41984 && on.length === run?.length && d.length === 6 && rest.length === 4 && flags.every(([a]) => on[a] === 0 && run[a] === 1);
  const len = same ? rest.slice(0, 2).map(([a]) => view.getUint16(a, true)) : [], thumb = rest[3], mx = same ? Array.from({ length: 9 }, (_, i) => view.getInt16(at + 2 * i, true)) : [];
  ok(same && rest.slice(0, 2).every(([a, b]) => b - a === 1) && len[0] === len[1] && len[0] > 1244 && thumb[1] < 41984 && thumb[1] - thumb[0] < len[0] && (matrix === null || mx.join() === matrix.map((x) => 2 * x).join()),
    `${who}: the file is that of OM_EMU_REC_WB=on but for the thumbnail, its length, the colour matrix and a flag (${on?.length} and ${run?.length} bytes, ranges ${JSON.stringify(d.map((r) => r.map((x) => x.toString(16))))}, lengths ${len}, matrix ${mx})`);
}
// the requests the kind 21 handler 0x5046dfaa is given, decoded, with the lab time (E143's offsets)
function watchRequests(pl, out) {
  const lab = pl.session.lab;
  lab.observe(0x5046DFAA, (l, r) => { out.push({ t: lab.lab_time(), request: decodeRequest((a, n) => lab.sim.read(a, n), r.a0 >>> 0) }); }, 'obs-test-request');
}
// the library's requests of the default still by the probe (src/lab/imgwatch.mjs): the kind 21 given to its handler twice, then the
// two of kind 3, each measured and encoded; a unit's own handler inside the chain is no request
function stillKinds({ ok }, list, who, want = [21, 3, 3]) {
  const own = list.filter((q) => ![13, 14].includes(q.kind)), first = own.filter((q, i) => i === 0 || q.source !== own[i - 1].source || q.kind !== own[i - 1].kind);
  ok(first.map((q) => q.kind).join() === want.join() && own.filter((q) => q.kind === 21).length === 2 && own.every((q) => q.stage === own[0].stage || q.kind !== 21),
    `${who}: the requests ${want.join(', ')}, the kind 21 twice: ${JSON.stringify(own.map((q) => [q.kind, q.stage.toString(16), q.mode.toString(16), h8(q.source), q.repeat]))}`);
}
// where the units have their pictures against chainMemory (src/dev/imgreq.mjs); at: the memory's start, null where the
// request is not decoded, and unit 12's picture is at it
function watchChain(pl, chain) {
  const dev = pl.session.lab.sim.m.devices, p = dev.imgpipe, u12 = dev.imgpro12, go = p.stillGo.bind(p), start = u12.start.bind(u12), at = (r) => (r << 4) >>> 0;
  p.stillGo = (starts) => { p.source_frame = at(p.r(0xb950)); return go(starts); };
  u12.start = (...a) => { const r = (o) => at(u12.regs[(0x80 + o) >> 2]); chain.push({ ring: r(76), side: r(80), work: r(84), whole: r(164) }); return start(...a); };
}
function memory({ ok }, source, form, chain, at, who) {
  const M = chainMemory(source, form), base = at ?? chain[0]?.whole, want = ['ring', 'side', 'work', 'whole'].map((k) => (base + M[k]) >>> 0), got = chain[0] && ['ring', 'side', 'work', 'whole'].map((k) => chain[0][k]);
  ok(chain.length === 1 && got.join() === want.join(), `${who}: the units' pictures lie in the work memory as the handler's arithmetic says: ${got?.map(h8)}, want ${want.map(h8)}`);
}
// the default still's two passes (E143): the request as built, and as issued again after the measure
function defaults({ ok }, passes) {
  const [a, b] = passes.map((x) => x.request), d = a?.destinations;
  ok(passes.length === 2 && a.kind === 21 && a.u11 === 1 && a.u12 === 4 && a.repeat === 0 && b.repeat === 1, `the request is given to its handler twice, of kind 21 with both units: ${JSON.stringify(passes.map(({ request: q }) => [q.kind, q.u11, q.u12, q.repeat]))} (kind, U11, U12, R+2156)`);
  if (passes.length !== 2) return;
  ok(d.length === 2 && d[0].format === 7170 && d[0].width === 5184 && d[0].height === 3888 && d[0].jpeg.does === 'measure' && d[0].jpeg.limit === 10077696 && d[0].jpeg.picture === 4 && d[1].format === 3074 && d[1].width === 1600 && d[1].height === 1200,
    `its destinations: the primary JPEG, to be measured, and the 3074 picture for the next request (${JSON.stringify(d)})`);
  const e = b.destinations[0].jpeg;
  ok(e.does === 'encode' && e.scale !== d[0].jpeg.scale && e.scale > 0 && b.destinations[0].address === d[0].address, `the repeat asks for the stream (mode ${e.mode}), with the scale corrected by the issue: ${d[0].jpeg.scale} to ${e.scale}`);
  ok([a.gains.set1, a.gains.set2, a.unit11.gains, a.unit12.gains].every((g) => g.join() === '264,225,128,128') && a.sensitivity === 1536 && a.black.join() === '0,0,0,0' && a.sources[0].format === 1031 && a.sources[0].used.join() === '5184,3888',
    `its gains ${a.gains.set1.join(' ')}, the same for the units, the sensitivity word ${a.sensitivity}, no black, from the Bayer frame`);
  ok(a.unit12.sharpness === 0 && a.unit12.noise_filter === 0 && Object.entries(a.look).every(([, v]) => [v].flat().every((x) => x === 0)), `the default look is all 0 (${JSON.stringify(a.look)})`);
}

// the run's probe on E146 or E147 (OM_EMU_MODEL), as far as E143's reaches (4.3.25)
export async function bodyRunSession() {
  const t = tester(), { ok } = t;
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { watchRequests: watchImage } = await import('../src/lab/imgwatch.mjs');
  t.model = MODEL;
  const want = { E146: { window: 0x51a82bbd }, E147: { window: 0x51a8cd22 } }[MODEL];
  if (!want) { ok(false, `bodyRunSession runs on E146 or E147, not ${MODEL}`); return t; }
  const own = [], ref = {}, kinds = [], chain = [];
  await session('on', async (pl, stop) => { if (stop === null) ref.on = cardPicture(pl.session); });
  await session('run', async (pl, stop) => {
    const s = pl.session, dev = s.lab.sim.m.devices, u = dev.imgpro11, u12 = dev.imgpro12, p = dev.imgpipe, rec = s.storage.rec;
    ok(rec.unit11?.window === want.window && rec.unit11.resizers?.words[1] === 5029 && rec.unit11.resizers.words[2] === 32,
      `${MODEL}: OM_EMU_REC_WB=run reads unit 11's window (${rec.unit11 ? h8(rec.unit11.window) : rec.unit11_skip}, want ${h8(want.window)}) and the resizers' programs (${JSON.stringify(rec.unit11?.resizers?.words)}, want 5029 and 32)`);
    finished(t, s, stop, MODEL);
    encoded(t, p, MODEL);
    stillKinds(t, kinds, MODEL, [18, 21, 3, 3]);
    ref.run = cardPicture(s);
    sameFile(t, ref, MODEL);
    const starts = own.filter(([o]) => o === 0x0e8).map(([, v]) => v);
    ok(starts.join() === [0x700000, ...Array(6).fill(0x100000)].join(), `${MODEL}: +0x0e8 is ${starts.map(h8).join(', then ')}: the measuring go starts the development's two resizers with its own`);
    const n = u.last()?.noise;
    ok(u.runs === 1 && u.noise_runs === 1 && n?.dst === p.source_frame && rec.ran.has('H-RECRAWNR') && rec.ran.has('S-RAWNR'), `${MODEL}: unit 11 runs once, on its own, in REC_RAWNR (${u.runs}, ${u.noise_runs}), and the development reads what it wrote (${h8(n?.dst ?? 0)}, ${h8(p.source_frame ?? 0)})`);
    memory(t, { pitch: 5360, width: 5208, height: 3912 }, { u11: 0, u12: 4 }, chain, null, MODEL);
    const first = own.findIndex(([o]) => o === 0x004), second = own.findIndex(([o, v], i) => i > first && o === 0x004);
    const prog = own.slice(first, second < 0 ? undefined : second), v = (o) => prog.filter(([x]) => x === o).map(([, y]) => y);
    ok(first >= 0 && second > first && v(0x004).join() === '524369' && v(0x014).join() === String(0x640002) && v(0x01c).join() === String(0x900)
      && v(0x034).join() === String(0x640002) && v(0x03c).join() === String(0x800) && v(0x0cc).join() === '0' && v(0x024).join() === String(0x80000)
      && v(0x0e8).length === 0 && v(0x0f4).length === 0 && p.still_gos.length === 1 && p.runs === 7 && !p.still,
      `${MODEL}: the still program's masks and go ${JSON.stringify(prog.map(([o, x]) => `+${o.toString(16)}=${x.toString(16)}`))} (A 0x80051, B 0x640002, C 0x900; +0x034 B, +0x03c 0x800, +0x0cc 0, +0x024 0x80000, no +0x0e8 / +0x0f4), kept goes ${p.still_gos.length}, still mode ${p.still}`);
    ok(p.far.has(0x30000 + 4 * 5028) && !p.far.has(0x30000 + 4 * 5029), `${MODEL}: the first resizer program written to its 5029th word (+0x${(0x30000 + 4 * 5028).toString(16)})`);
    const w12 = [0x080, 0x084, 0x088, 0x08c, 0x090].map((o) => u12.regs[o >> 2] >>> 0);
    ok(u12.runs === 1 && !u12.powered && u12.log.length === 1 && w12.join() === [0x01010003, 5452, 4165, 5184, 3904].join(),
      `${MODEL}: unit 12 started once with its 949 words and ended (runs ${u12.runs}, ends ${u12.log.length}), its block's first words ${w12.join(', ')}`);
  }, (pl) => {
    watchImage(pl.session.lab, kinds); watchChain(pl, chain);
    const p = pl.session.lab.sim.m.devices.imgpipe, write = p.write.bind(p);
    p.write = (off, value, size, dbg) => { if (!dbg && p.still && off < 0x300) own.push([off, value >>> 0]); return write(off, value, size, dbg); };
  });
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = imgpro11Units(), v = stillUnits(), w = stillEncodeUnits(), q = requestUnits();
  console.log(`unit 11 (S-IMGPRO11), its units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  console.log(`unit 12 (S-IMGPRO12) and the pipeline block's still mode (S-PIPESTILL), their units: ${v.checks - v.bad.length}/${v.checks}`);
  v.bad.forEach((x) => console.log('  ', x));
  console.log(`the still's measuring pass (S-STILLMEAS) and writing pass (S-STILLENC), its units: ${w.checks - w.bad.length}/${w.checks}`);
  w.bad.forEach((x) => console.log('  ', x));
  console.log(`the library's request as data, its units: ${q.checks - q.bad.length}/${q.checks}`);
  q.bad.forEach((x) => console.log('  ', x));
  let bad = u.bad.length + v.bad.length + w.bad.length + q.bad.length;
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
