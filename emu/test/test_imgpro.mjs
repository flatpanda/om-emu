// The imgpro unit's model (src/dev/imgpro.mjs S-IMGPRO; docs/om1-imgpro-spec.md, docs/hle-gaps/4.3a.md 4.3.1) on a bare
// machine, with the register writes in the order the firmware's driver makes them: the unit's init (0x5050a6b2), kind
// 14's start, set-up and go (0x5050a797, 0x5050b118, 0x5050a8ba), the handler's acknowledge (0x5048bfe3) and the end
// (0x5050a8e1). Checks: the register file and the bus errors around it, a start refused while powered down, without
// +0x00c, with a fill word not written since the last start, with other parameter words written since it (kind 6's op
// 3) or without +0x380 (kind 17), with another operation, mode or +0x39c, with a phase the model does not read and off
// the bus's memory, each for its own reason; the rectangle fill of the menu's request (X: 600 rows of 1800 bytes at
// a pitch of 11136 into a live-view bank, 0x800b800b) and the linear fill both ways the fill 0x5048ee61 splits it,
// their bytes written and the end raised RUN_NS of lab time after the start (A-IMGPRO-1), the IRQ while the end and the
// enable are set, the status write 1 to clear; S-PROCOPY's linear copy off the bus's memory (no byte moved, its end
// raised), the copy within it (the bytes, the chained tail) and the refusals (a copy partly on the bus's memory, +0x390
// disagreeing, another word written); kind 13's rectangle copy (A-IMGPRO-2: the rows' bytes between two pitches,
// nothing beside them; also to the columns beside its source, 4.8.51) and its refusals. The firmware's own driver on the
// model runs in test_camapp.mjs (traRoutingSession, control camapp 3).
// imgproOldUnits: the older boards' layout (board imgpro.layout 2; docs/model-survey.md finding 188) by the words E144's
// driver writes: the linear fill, the rectangle fill, the linear and the rectangle copy with their bytes, the end and IRQ 152, and each
// refusal; the control: E143's words on this layout and this layout's on E143's.
// imgproImages (the firmware): on each body of the E144 family's boards the operands at 0x9cb00000 are the layout's
// offsets, no more and no fewer, and its go enables the board's IRQ; none at that base on the E118 family.
//   node emu/test/test_imgpro.mjs [--images]
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD, boardOf } from '../src/fw/board.mjs';
import { Imgpro, LAYOUTS, RUN_NS, rectsShare } from '../src/dev/imgpro.mjs';
import { notRun } from './testrun.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

export function imgproUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { imgpro: u, intc, clock, bus } = m.devices, irq = BOARD.imgpro.irq;
  let said = '';
  m.stderr = (s) => { said = s; };
  const rd = (o, w = 4) => u.read(o, w, false), wr = (o, v, w = 4) => u.write(o, v, w, false);
  const mem = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return [...b]; };
  ok(u !== undefined && u.cfg.base === 0x9C600000 && irq === 300 && !u.touched, 'the machine builds the unit on the E143 board with IRQ 300, untouched');
  // the unit's init (0x5050a6b2): +0x004, +0x030, +0x070, +0x000
  for (const o of [0x004, 0x030, 0x070, 0x000]) wr(o, 1);
  ok(!u.powered && rd(0x000) === 1 && rd(0x030) === 1 && rd(0x020) === 0 && rd(0x028) === 0, 'the init leaves it powered down, its words read back, status and enable 0');
  ok([0x010, 0x014, 0x01c, 0x024, 0x02c, 0x050, 0x078, 0x07c, 0x0cc, 0x0f8, 0x100, 0x104, 0x10c, 0x37c, 0x3b4, 0xffc].every((o) => throwsAs(() => rd(o), BUS)),
    'an address the driver does not name is a bus error');
  ok(throwsAs(() => rd(0x3b0), BUS), 'kind 16\'s result +0x3b0 reads as a bus error: no run computes it');
  // kind 14's rectangle fill as the menu's request (X): the start's words, the set-up's, the go's
  const go = () => { wr(0x028, 1); wr(0x020, 1); wr(0x00c, 1); wr(0x018, 1); };
  const rect = (dst, pitch, x, bytes, rows, value) => {
    wr(0x108, 3); wr(0x398, value); wr(0x084, (dst >>> 4)); wr(0x0b8, pitch >>> 4); wr(0x380, 5); wr(0x390, x); wr(0x394, (rows << 16 | bytes) >>> 0); wr(0x39c, 0);
  };
  const BANK = 0x98D4D800, PITCH = 11136, BYTES = 1800, ROWS = 600, PAIR = 0x800B800B;
  rect(BANK, PITCH, 0, BYTES, ROWS, PAIR);
  ok(throwsAs(() => wr(0x018, 1), BUS) && u.runs === 0, '+0x018 without +0x00c since the last start is a bus error');
  ok(throwsAs(go, BUS) && u.runs === 0, 'a start while powered down is a bus error');
  for (const o of [0x004, 0x040, 0x048, 0x074]) wr(o, 1);
  rect(BANK, PITCH, 0, BYTES, ROWS, PAIR);
  const t0 = clock.t;
  go();
  ok(u.runs === 1 && u.busy() && rd(0x020) === 0 && intc.line[irq] === 0 && mem(BANK, 4).every((b) => b === 0), 'the go starts a run: no end yet, IRQ low, nothing written');
  ok(throwsAs(() => { wr(0x00c, 1); wr(0x018, 1); }, BUS), 'a second start while the run is in progress is a bus error');
  clock.advance(t0 + RUN_NS - 1, false);
  ok(u.busy() && intc.line[irq] === 0, 'still running 1 ns before RUN_NS');
  clock.advance(t0 + RUN_NS, false);
  const lastRow = BANK + (ROWS - 1) * PITCH, pair = [0x0b, 0x80, 0x0b, 0x80];
  ok(!u.busy() && rd(0x020) === 1 && intc.line[irq] === 1, 'after RUN_NS: the end bit and IRQ 300 high');
  ok(JSON.stringify(mem(BANK, 8)) === JSON.stringify([...pair, ...pair]) && JSON.stringify(mem(lastRow + BYTES - 4, 4)) === JSON.stringify(pair)
    && mem(BANK + BYTES, 4).every((b) => b === 0) && mem(BANK + PITCH - 4, 4).every((b) => b === 0) && mem(lastRow + PITCH, 4).every((b) => b === 0),
    'the 600 rows of 1800 bytes hold the pair 0b 80 0b 80; the bytes between the rows and after the last stay 0');
  const r = u.last();
  ok(r.op === 3 && r.mode === 5 && r.dst === BANK && r.bytes === BYTES && r.rows === ROWS && r.pitch === PITCH && r.value === PAIR, `the run's record: ${JSON.stringify(r)}`);
  // the handler (0x5048bfe8..f8, 0x5048c059): the status and'ed with the enable written back, the enable 0
  wr(0x020, rd(0x020) & rd(0x028));
  ok(rd(0x020) === 0 && intc.line[irq] === 0, 'the status written back clears it and the IRQ drops');
  wr(0x028, 0); wr(0x028, 1);
  ok(intc.line[irq] === 0, 'the end\'s enable with no end bit keeps the IRQ low');
  for (const o of [0x008, 0x070, 0x04c, 0x044, 0x000]) wr(o, 1);
  ok(!u.powered && rd(0x000) === 1, 'the end powers it down');
  // the linear fill (0x5050b18c..b3): the fill 0x5048ee61's simple path, an unaligned start below 64 in its 128-byte
  // line with the memset value 0 over bytes already written
  const D = 0xA0100000;
  bus.write(D, new Uint8Array(1024).fill(0xee));
  const linear = (dst, bytes, value) => { wr(0x108, 3); wr(0x084, dst >>> 4); wr(0x380, 4); wr(0x384, bytes); wr(0x390, dst & 127); wr(0x398, value); };
  wr(0x004, 1);
  linear(D + 5, 100, 0); go(); clock.advance(clock.t + RUN_NS, false);
  ok(mem(D + 4, 1)[0] === 0xee && mem(D + 5, 100).every((b) => b === 0) && mem(D + 105, 1)[0] === 0xee, 'a linear fill writes its 100 bytes from the unaligned address, the bytes around stay');
  wr(0x020, 1);
  // the split path (0x5048ee8a..ee): the aligned middle, then the head as a one-row rectangle at a pitch of 128
  const H = D + 512;
  linear(H + 128, 64, 0x5a5a5a5a); go(); clock.advance(clock.t + RUN_NS, false); wr(0x020, 1);
  rect(H, 128, 96, 32, 1, 0x5a5a5a5a); go(); clock.advance(clock.t + RUN_NS, false); wr(0x020, 1);
  ok(mem(H + 95, 1)[0] === 0xee && mem(H + 96, 96).every((b) => b === 0x5a) && mem(H + 192, 1)[0] === 0xee, 'the aligned middle and the head\'s one-row rectangle meet');
  // refusals at the start, each for its own reason (the model's message; a refused start ends the program)
  const refused = (what, why, fn = go) => { said = ''; ok(throwsAs(fn, BUS) && said.includes(why), `${what}: ${said || 'no refusal'}`); };
  wr(0x108, 3); wr(0x380, 4); wr(0x084, D >>> 4); wr(0x390, 0); wr(0x398, 0);
  refused('a linear fill whose +0x384 was not written since the last start is refused', 'the fill\'s +0x384 not written');
  linear(D + 2, 8, 0x800b800b);
  refused('a value whose bytes differ at an address off a 4-byte boundary is refused (its phase is not read)', 'its phase off a 4-byte boundary');
  refused('the start pair takes 1 only (+0x00c)', 'the start pair writes 1', () => wr(0x00c, 2));
  refused('the start pair takes 1 only (+0x018)', 'the start pair writes 1', () => wr(0x018, 0));
  linear(D + 64, 8, 0); wr(0x084, (D + 0x20) >>> 4);
  refused('a linear fill whose +0x084 and +0x390 name different addresses is refused', 'name different addresses');
  linear(D, 8, 0); wr(0x380, 8);
  refused('another mode (kind 16\'s 8) is refused', 'op 3 mode 8: only kind 14\'s fills');
  linear(D, 8, 0); wr(0x108, 0);
  refused('another operation (+0x108 other than 3) is refused', 'op 0 mode 4: only kind 14\'s fills');
  // kind 6's op 3 (0x5050b4cc..b528): the fill's words and +0x080 among others; kind 17 (0x5050b1f5): no +0x380
  linear(D, 8, 0); wr(0x080, D >>> 4); wr(0x0b4, 8);
  refused('a fill with other parameter words written since the last start (kind 6\'s op 3) is refused', '+0x80, +0xb4 written since the last start');
  wr(0x108, 3); wr(0x080, D >>> 4); wr(0x088, (D + 256) >>> 4); wr(0x0b4, 8); wr(0x0bc, 8); wr(0x394, 1 << 16 | 8); wr(0x3a0, 0x10001000);
  refused('a start without +0x380 written since the last start (kind 17 writes none) is refused', '+0x380');
  rect(D, 128, 0, 8, 1, 0); wr(0x39c, 1);
  refused('a rectangle fill with +0x39c other than 0 is refused', 'only 0 is read');
  linear(0x90000000, 8, 0);
  refused('a fill off the bus\'s memory is refused', 'are not on the bus\'s memory');
  rect(D, 64, 0, 128, 2, 0);
  refused('rows longer than their pitch are refused', 'rows of 128 bytes at a pitch of 64');
  ok(u.runs === 4 && !u.busy(), `none of the refused starts ran (${u.runs} runs)`);
  // S-PROCOPY: kind 13's linear copy (mode 0, 0x5050af26) between two ranges off the bus's memory: no byte moved, the
  // end raised after RUN_NS. The words are E147's texture build's (X: 0x4dfd4400 to 0x4ef04400, 0xf30000 bytes) moved up
  // by 0x40000000, above the pools this board's bus has there (work_pool, hires_pool)
  const copy = (src, dst, bytes) => { wr(0x108, 3); wr(0x080, src >>> 4); wr(0x084, dst >>> 4); wr(0x380, 0); wr(0x390, src & 127); wr(0x384, bytes); };
  const TEX = 0x8DFD4400, BAND = 0xF30000;
  copy(TEX, TEX + BAND, BAND); go();
  ok(u.runs === 5 && u.copies === 1 && u.busy() && rd(0x020) === 0, 'a linear copy off the bus\'s memory starts a run');
  clock.advance(clock.t + RUN_NS, false);
  const cr = u.last();
  ok(!u.busy() && rd(0x020) === 1 && intc.line[irq] === 1 && cr.mode === 0 && cr.src === TEX && cr.dst === TEX + BAND && cr.bytes === BAND && cr.rows === 0,
    `after RUN_NS its end and IRQ 300, no row written: ${JSON.stringify(cr)}`);
  wr(0x020, 1);
  // controls: a copy with one range on the bus's memory, one whose ends disagree with +0x390, one with another
  // parameter word written
  copy(TEX + BAND, D, 64);
  refused('a linear copy into the bus\'s memory from off it is refused', 'only in part');
  copy(TEX, TEX + BAND, 64); wr(0x390, 0x20);
  refused('a linear copy whose +0x080 / +0x084 and +0x390 disagree is refused', 'disagree');
  copy(TEX, TEX + BAND, 64); wr(0x0b4, 8);
  refused('a linear copy with another parameter word written is refused', '+0xb4 written since the last start');
  ok(u.runs === 5 && u.copies === 1 && !u.busy(), `none of the refused copies ran (${u.runs} runs, ${u.copies} copies)`);
  // kind 13's rectangle copy (mode 1, 0x5050b000..b0b3; A-IMGPRO-2, docs/hle-gaps/4.8.md 4.8.37; X: the index view's
  // cells, 288 bytes x 108 rows from a pitch of 11136 to one of 1920): the rows' bytes as they were at the start
  const RS = 0x9A448E00, RD = 0xB8109C80, SP = 11136, DP = 1920, RB = 288, RR = 108, COLS = [0x6c, 0x6c];
  const rcopy = (over = {}) => { for (const [o, v] of Object.entries({ 0x108: 3, 0x080: RS >>> 4, 0x084: RD >>> 4, 0x0b4: SP >>> 4, 0x0b8: DP >>> 4, 0x380: 1, 0x390: (COLS[1] << 16 | COLS[0]) >>> 0, 0x394: (RR << 16 | RB) >>> 0, ...over })) if (v !== null) wr(+o, v); };
  for (let k = 0; k < RR; k++) bus.write(RS + COLS[0] + k * SP - 4, Uint8Array.from({ length: RB + 8 }, (_, i) => (i * 7 + k * 13) & 0xff));
  bus.write(RD, new Uint8Array(RR * DP + 512).fill(0xee));
  rcopy(); go();
  bus.write(RS + COLS[0], Uint8Array.of(0x5b, 0x58, 0x59, 0x5e));
  ok(u.busy() && u.runs === 6 && u.rect_copies === 1 && mem(RD + COLS[1], 4).every((b) => b === 0xee), 'a rectangle copy starts a run, nothing written yet');
  clock.advance(clock.t + RUN_NS, false);
  let rwrong = 0, rspilled = 0;
  mem(RD, RR * DP + 512).forEach((b, i) => {
    const o = i - COLS[1], k = Math.floor(o / DP), x = o - k * DP;
    if (k >= 0 && k < RR && x < RB) { if (b !== (((x + 4) * 7 + k * 13) & 0xff)) rwrong++; } else if (b !== 0xee) rspilled++;
  });
  const rr = u.last();
  ok(rwrong === 0 && rspilled === 0 && rd(0x020) === 1 && rr.mode === 1 && rr.src === RS + COLS[0] && rr.src_pitch === SP && rr.dst === RD + COLS[1] && rr.pitch === DP && rr.bytes === RB && rr.rows === RR,
    `after RUN_NS the ${RR} rows are at the destination (${rwrong} bytes differ, ${rspilled} beside them): ${JSON.stringify(rr)}`);
  wr(0x020, 1);
  rcopy({ 0x0b4: null });
  refused('a rectangle copy whose source pitch was not written since the last start is refused', 'rectangle copy\'s +0xb4 not written');
  rcopy({ 0x384: 64 });
  refused('a rectangle copy with another parameter word written is refused', '+0x384 written since the last start');
  rcopy({ 0x394: RR << 16 });
  refused('an empty rectangle copy is refused', 'an empty rectangle copy');
  rcopy({ 0x0b8: 256 >>> 4 });
  refused('a rectangle copy past its pitch is refused', 'at the pitches 11136 and 256');
  rcopy({ 0x084: 0x90000000 >>> 4 });
  refused('a rectangle copy off the bus\'s memory is refused', 'are not on the bus\'s memory');
  rcopy({ 0x084: (RS + SP) >>> 4 });
  refused('a rectangle copy onto its own source is refused', 'overlap: the unit\'s order is not read');
  ok(u.runs === 6 && u.rect_copies === 1 && !u.busy(), `none of the refused rectangle copies ran (${u.runs} runs)`);
  // which rectangles share a byte (docs/hle-gaps/4.8.md 4.8.51): the swipe's first and last slot do not, though their
  // address ranges cross; a slot one byte short of its neighbour's column does, as do rows that meet at two pitches
  const SLOT = { at: 0xB8000000, bytes: 1940, rows: 600, pitch: 9856 }, col = (o, over = {}) => ({ ...SLOT, at: SLOT.at + o, ...over });
  ok(!rectsShare(SLOT, col(0x1E50)) && !rectsShare(col(0x1E50), SLOT) && !rectsShare(SLOT, col(1940)) && rectsShare(SLOT, col(1939)) && rectsShare(col(1939), SLOT)
    && rectsShare(SLOT, SLOT) && !rectsShare(SLOT, col(600 * 9856)) && !rectsShare(SLOT, col(599 * 9856 + 1940)) && rectsShare(SLOT, col(599 * 9856 + 1939)),
    'two rectangles share a byte only where a row of one meets a row of the other');
  ok(!rectsShare({ at: 0, bytes: 8, rows: 4, pitch: 32 }, { at: 8, bytes: 8, rows: 4, pitch: 32 })
    && rectsShare({ at: 0, bytes: 8, rows: 4, pitch: 32 }, { at: 8, bytes: 8, rows: 4, pitch: 24 }), 'rows at two pitches are compared one by one');
  // the same copy within the bus's memory (docs/hle-gaps/4.8.md 4.8.36): the bytes, from and to any alignment, nothing
  // beside them; then the handler's chained tail, which writes only the four words again (0x5048c028..56)
  const S = D + 0x1003, E = D + 0x2041, n = 300, pat = Uint8Array.from({ length: n + 20 }, (_, i) => (i * 7 + 1) & 0xff);
  const words = (src, dst, bytes) => { wr(0x080, src >>> 4); wr(0x084, dst >>> 4); wr(0x384, bytes); wr(0x390, ((dst & 127) << 16 | (src & 127)) >>> 0); };
  bus.write(S, pat); bus.write(E - 4, new Uint8Array(n + 40).fill(0xee));
  wr(0x108, 3); wr(0x380, 0); words(S, E, n); go();
  clock.advance(clock.t + RUN_NS, false);
  const got = new Uint8Array(n + 24); bus.read(E - 4, got);
  ok(u.runs === 7 && u.copies === 1 && u.last().moved && got.every((v, i) => v === (i >= 4 && i < n + 4 ? pat[i - 4] : 0xee)), 'a linear copy within the bus\'s memory moves its bytes and no other');
  wr(0x020, 1); wr(0x008, 1); words(S + n, E + n, 20); wr(0x00c, 1); wr(0x018, 1);
  clock.advance(clock.t + RUN_NS, false);
  bus.read(E - 4, got);
  ok(u.runs === 8 && got.every((v, i) => v === (i >= 4 ? pat[i - 4] : 0xee)), 'the chained tail, its operation and mode kept, moves the rest');
  wr(0x020, 1);
  // the copy to the columns beside its source in the same rows, as the swipe's slot 0 to slot 4, runs and moves the bytes
  const beside = { 0x084: RS >>> 4, 0x0b8: SP >>> 4, 0x390: ((COLS[0] + RB) << 16 | COLS[0]) >>> 0 }, runs = u.runs;
  const want = Array.from({ length: RR }, (_, k) => mem(RS + COLS[0] + k * SP, RB));
  rcopy(beside); go();
  clock.advance(clock.t + RUN_NS, false);
  ok(u.runs === runs + 1 && u.rect_copies === 2 && want.every((w, k) => { const r = mem(RS + COLS[0] + k * SP, 2 * RB); return w.every((v, i) => v === r[i] && v === r[RB + i]); }),
    'a rectangle copy to the columns beside its source moves the rows, the source as it was');
  wr(0x020, 1);
  rcopy({ ...beside, 0x390: ((COLS[0] + RB - 1) << 16 | COLS[0]) >>> 0 });
  refused('the same copy one byte to the left, onto its source\'s last column, is refused', 'overlap: the unit\'s order is not read');
  ok(throwsAs(() => wr(0x084, 1, 2), BUS) && throwsAs(() => rd(0x086), BUS) && throwsAs(() => u.write(0x084, 1, 4, true), BUS) && throwsAs(() => rd(0x084, 1), BUS)
    && throwsAs(() => wr(0x028, 2), BUS),
    'a halfword, an unaligned word, a debugger write, a byte read and an enable bit other than bit 0 are bus errors');
  return t;
}

// The older boards' layout, on the same bare machine beside E143's unit: the writes in E144's order.
export function imgproOldUnits() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { intc, clock, bus, imgpro: e143 } = m.devices;
  let said = '';
  m.stderr = (s) => { said = s; };
  const board = boardOf('E144').imgpro, irq = board.irq, u = new Imgpro(m, clock, intc, bus, board);
  ok(board.base === 0x9CB00000 && irq === 152 && u.cfg.layout === 2, `E144's board gives the unit at 0x9cb00000 with IRQ 152 in layout 2: ${J(board)}`);
  const rd = (o) => u.read(o, 4, false), wr = (o, v) => u.write(o, v, 4, false);
  const mem = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return [...b]; };
  // a start (0x50355bf6: the clocks, +0x074 1 then 2, the extra word), the go (0x50355ce9), the handler (0x5035f678) and
  // the end (0x50355d0a)
  const begin = (extra) => { for (const [o, v] of [[0x004, 1], [0x040, 1], [0x048, 1], [0x074, 1], [0x074, 2], [0x0f8, extra]]) wr(o, v); };
  const go = () => { wr(0x00c, 1); wr(0x028, 1); wr(0x018, 1); };
  const finish = () => { wr(0x020, rd(0x020) & rd(0x028)); wr(0x028, 0); for (const [o, v] of [[0x028, 1], [0x008, 1], [0x070, 3], [0x04c, 1], [0x044, 1], [0x000, 1]]) wr(o, v); };
  const FILL = 6628, COPY = 228;
  // 0x50350091 without an image: the request's value (+28), address (+20) and count (+24)
  const linear = (dst, bytes, value) => { wr(0x108, 3); wr(0x380, value); wr(0x084, dst); wr(0x368, 4); wr(0x36c, bytes); wr(0x378, 0); };
  // ... and with one, its fields +0 the address, +10 the stride, +12 w, +14 h, +16 x and +18 y, in pixels of two bytes
  const rect = ({ addr, stride, x, y, w, h }, value) => {
    wr(0x108, 3); wr(0x380, value); wr(0x084, addr + stride * y * 2); wr(0x0b8, stride * 2); wr(0x368, 5); wr(0x36c, stride * h * 2);
    wr(0x378, x * 2); wr(0x37c, (h << 16 | w * 2) >>> 0); wr(0x384, x * 2 & 3);
  };
  // 0x5034ff82: the linear copy
  const copy = (src, dst, bytes) => { wr(0x108, 3); wr(0x080, src); wr(0x084, dst); wr(0x368, 0); wr(0x36c, bytes); };
  const run = () => { go(); const busy = u.busy(); clock.advance(clock.t + RUN_NS - 1, false); const still = u.busy(); clock.advance(clock.t + 1, false); return busy && still && !u.busy() && rd(0x020) === 1 && intc.line[irq] === 1; };
  const D = 0xA0100000;
  bus.write(D, new Uint8Array(4096).fill(0xee));
  begin(FILL); linear(D + 5, 100, 0x5a5a5a5a);
  ok(run() && u.last().mode === 4, 'the linear fill runs for RUN_NS, then its end and IRQ 152 are high');
  finish();
  ok(rd(0x020) === 0 && intc.line[irq] === 0 && !u.powered && rd(0x070) === 3, 'the handler\'s write clears the end, the end powers the unit down');
  ok(mem(D + 4, 1)[0] === 0xee && mem(D + 5, 100).every((b) => b === 0x5a) && mem(D + 105, 1)[0] === 0xee, 'its 100 bytes are written from the unaligned address, the bytes around stay');
  // the rectangle: 8 x 3 pixels at (6, 2) of an image 32 pixels wide, a pixel pair 0b 80 0c 81
  const image = { addr: D + 0x400, stride: 32, x: 6, y: 2, w: 8, h: 3 }, pair = [0x0b, 0x80, 0x0c, 0x81];
  begin(FILL); rect(image, 0x810C800B);
  ok(run() && u.last().mode === 5 && u.last().rows === 3 && u.last().pitch === 64 && u.last().bytes === 16, `the rectangle fill: ${J(u.last())}`);
  finish();
  const rows = mem(D + 0x400, 640), wrong = rows.filter((b, i) => { const y = i >> 6, x = i & 63; return b !== (y >= 2 && y < 5 && x >= 12 && x < 28 ? pair[(x - 12) & 3] : 0xee); }).length;
  ok(wrong === 0, `its three rows of eight pixels hold the pair, the rest of the image stays (${wrong} bytes differ)`);
  bus.write(D + 0x801, Uint8Array.from({ length: 80 }, (_, i) => i + 1));
  begin(COPY); copy(D + 0x801, D + 0x90b, 80);
  ok(run() && u.last().moved && mem(D + 0x90b, 80).every((b, i) => b === i + 1) && mem(D + 0x90a, 1)[0] === 0xee && mem(D + 0x95b, 1)[0] === 0xee, 'the linear copy moves its 80 bytes between two unaligned addresses and no other');
  finish();
  // 0x5034ffa7: the rectangle copy, by the words of E144's index view (X, its page into the plane; docs/model-survey.md
  // finding 213), and one from and to column 6: one column word for both rectangles
  const rcopy = (words) => { wr(0x108, 3); wr(0x368, 1); for (const [o, v] of words) wr(o, v); };
  const P = 0xA0200000, T = 0xA0800000, page = [[0x080, P + 0x100], [0x084, T + 0xc0], [0x0b4, 0xf00], [0x0b8, 0x5c0], [0x378, 0], [0x37c, 0x1ae05a0]];
  const shows = (col, from, to, spitch, pitch, bytes, rows) => {
    let wrong = 0;
    const src = mem(from, spitch * rows), dst = mem(to, pitch * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < pitch; x++) wrong += dst[y * pitch + x] !== (x >= col && x < col + bytes ? src[y * spitch + x] : 0xee);
    return wrong;
  };
  bus.write(P, Uint8Array.from({ length: 0xf00 * 432 }, (_, i) => (i * 31 + (i >> 8)) % 233)); bus.write(T, new Uint8Array(0x5c0 * 432).fill(0xee));
  begin(COPY); rcopy(page);
  ok(run() && u.rect_copies === 1 && u.last().rows === 430 && u.last().bytes === 1440 && shows(0, P + 0x100, T + 0xc0, 0xf00, 0x5c0, 1440, 430) === 0, `the rectangle copy moves the page's 430 rows of 720 pixels and nothing beside them: ${J(u.last())}`);
  finish();
  bus.write(T, new Uint8Array(0x5c0 * 432).fill(0xee));
  begin(COPY); rcopy([...page.slice(0, 4), [0x378, 12], [0x37c, (3 << 16 | 40) >>> 0]]);
  ok(run() && shows(12, P + 0x100, T + 0xc0, 0xf00, 0x5c0, 40, 3) === 0, 'with a column both rectangles start at it');
  finish();
  ok(u.runs === 5 && !e143.touched, 'five runs, none on E143\'s unit');
  // refusals, each for its own reason
  const refused = (what, why, extra, program) => { begin(extra); program(); said = ''; ok(throwsAs(go, BUS) && said.includes(why), `${what}: ${said || 'no refusal'}`); };
  refused('a second copy without its operation and mode written again is refused (no chained tail here)', '+0x108', COPY, () => { wr(0x080, D); wr(0x084, D + 64); wr(0x36c, 8); });
  refused('a fill whose start wrote the copy\'s extra word is refused', '+0xf8 228: only 6628 is read', COPY, () => linear(D, 8, 0));
  refused('a copy whose start wrote the fill\'s extra word is refused', '+0xf8 6628: only 228 is read', FILL, () => copy(D, D + 64, 8));
  refused('a rectangle whose area is not its pitch times its rows is refused', 'not its pitch 64 times', FILL, () => { rect(image, 0); wr(0x36c, 640); });
  refused('a rectangle whose phase is not its column\'s is refused', 'only 0 is read', FILL, () => { rect(image, 0); wr(0x384, 2); });
  refused('two different bytes at a column off a 4-byte boundary are refused', 'its phase off a 4-byte boundary', FILL, () => rect({ ...image, x: 5 }, 0x810C800B));
  refused('a linear fill with a column is refused', 'name different addresses', FILL, () => { linear(D, 8, 0); wr(0x378, 4); });
  refused('a fill without its count is refused', '+0x36c not written', FILL, () => { wr(0x108, 3); wr(0x380, 0); wr(0x084, D); wr(0x368, 4); wr(0x378, 0); });
  refused('a rectangle copy without its own words is refused', '+0x378, +0x37c not written', COPY, () => { copy(D, D + 64, 8); wr(0x368, 1); });
  refused('a rectangle copy past its pitch is refused', 'at the pitches 3840 and 1472', COPY, () => rcopy([...page.slice(0, 4), [0x378, 0x24], [0x37c, 0x1ae05a0]]));
  refused('a rectangle copy onto itself is refused', 'overlap', COPY, () => rcopy([[0x080, P], [0x084, P + 8], ...page.slice(2)]));
  ok(u.runs === 5 && !u.busy(), `none of the refused starts ran (${u.runs} runs)`);
  // controls: the layouts do not take each other's words
  ok([0x0fc, 0x090, 0x0c4, 0x398, 0x3b0].every((o) => throwsAs(() => wr(o, 1), BUS)) && [0x0f8, 0x368, 0x37c].every((o) => throwsAs(() => e143.write(o, 1, 4, false), BUS)),
    'E143\'s own offsets are unknown to the older layout, and its own to E143\'s');
  ok(throwsAs(() => new Imgpro(m, clock, intc, bus, { base: 0x9CC00000, irq }), Error), 'a board without a layout is refused');
  return t;
}

// The boards' unit against the images (the firmware): the operands `(0x9cb00xxx)` of each body, and its go.
export async function imgproImages() {
  const t = tester(), { ok } = t;
  const [{ default: fs }, { default: path }, { MODELS, romPath }, { expandBlobs }] = await Promise.all([import('node:fs'), import('node:path'), import('../src/fw/models.mjs'), import('../src/fw/expand.mjs')]);
  const REPO = path.resolve(new URL('../../', import.meta.url).pathname), hx = (l) => l.map((o) => o.toString(16)).join(' ');
  let old = 0;
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(REPO, romPath(m));
    if (!fs.existsSync(file)) { notRun(`the imgpro unit's operands on ${code}`, 'its main block is not unpacked'); continue; }
    const img = expandBlobs(new Uint8Array(fs.readFileSync(file))), family = m.board.family;
    // fc op, then the address: a load or store at the absolute address, or a register loaded with it
    const offsets = (base) => {
      const at = new Set(), hi = base >>> 16;
      for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) {
        const o = img[p + 2] | img[p + 3] << 8;
        if ((img[p + 4] | img[p + 5] << 8) === hi && o < 0x1000 && !(o & 3)) at.add(o);
      }
      return [...at].sort((a, b) => a - b);
    };
    if (family === 'E118') { ok(offsets(0x9CB00000).length === 0, `${code}: no operand at 0x9cb00000: ${hx(offsets(0x9CB00000))}`); continue; }
    const board = boardOf(code).imgpro, L = LAYOUTS[board.layout], got = offsets(board.base);
    const want = [0x000, 0x004, 0x008, 0x00c, 0x018, 0x020, 0x028, 0x030, 0x040, 0x044, 0x048, 0x04c, 0x070, 0x074, ...L.params, ...(L.result === null ? [] : [L.result])].sort((a, b) => a - b);
    // (layout 1 also stores the words between the ones E143's driver names, +0x098..+0x0b0)
    ok(board.layout === 2 ? hx(got) === hx(want) : got.length === 41 && got.every((o) => want.includes(o)), `${code}: the driver names the offsets ${hx(got)} at 0x${board.base.toString(16)}, layout ${board.layout} knows ${hx(want)}`);
    if (family !== 'E144') continue;
    old += 1;
    // the go: mov IRQ,d0; call; mov 1,d0; mov d0,(+0x00c); mov d0,(+0x028); mov d0,(+0x018)
    const store = (o) => [0xfc, 0x81, o, 0x00, 0xb0, 0x9c], tail = [0x80, 0x01, ...store(0x00c), ...store(0x028), ...store(0x018)], gos = [];
    for (let p = img.indexOf(0x80); p >= 0; p = img.indexOf(0x80, p + 1)) if (tail.every((v, k) => img[p + k] === v)) gos.push(p);
    const irqs = gos.map((p) => (img[p - 10] === 0x2c ? img[p - 9] | img[p - 8] << 8 : null));
    ok(irqs.length === 1 && irqs[0] === board.irq, `${code}: its go ${gos.map((p) => '0x' + (0x50000000 + p).toString(16))} enables IRQ ${irqs}, the board's ${board.irq}`);
  }
  console.log(`   the older layout on ${old} bodies`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rs = process.argv.includes('--images') ? [['the imgpro unit in the images', await imgproImages()]] : [['imgpro unit', imgproUnits()], ['the older boards\' imgpro unit', imgproOldUnits()]];
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
