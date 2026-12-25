// The RAW codec of the boards before the OM-1 (src/dev/cic.mjs layout OLD, S-CIC at 0x9b700000; docs/model-survey.md
// finding 189).
//   cicOldUnits  (firmware-free) the register file under E142's driver's own accesses, in its order (the start
//                0x50b9357a..0x50b93691, the handler 0x50b936ac, the end 0x50b93694): the end at the output limit, the
//                status the handler takes for 0x8a10, IRQ 145, the full addresses, the end values 14 and 15. Controls:
//                E143's own words (its registers +0x00c, +0x340, its end value 3) are refused there, E142's end value
//                14 is refused on E143's layout, and an unknown layout does not build
//   driverForm   (the image alone, any of the 16) the driver found once by its form; every offset its code names in the
//                page is one the layout knows, and the other way round; the init attaches the board's IRQ at level 5 with
//                the wrapper that calls the handler. Control: another IRQ in the attach is seen
//   driverRun    (the body's firmware on a bare machine, any of the 16) the driver's own start, the unit's run, its
//                handler and its end: the frame's status word 0x8a10, the accesses those of cicOldUnits. Controls: a
//                run whose status is the end (bit 2) gives the length and the status 0, and with E143's layout in the
//                unit's place the end's 14 stops the machine
//   rawPath      (E142's session) a RAW + JPEG picture records its .JPG with S-NOORF; then REC's own rec_raw_make_image
//                (0x503d0d62) on a shot of TAKE's, the image library's encode skipped (as S-JPEGENC does): it starts the
//                codec on the shot's Bayer buffer and then the library's unit 7 (S-IMGPRO at 0x9cb00000), which copies
//                the shot's thumbnail, 49152 bytes, and later the frame; this harness call moves no lab clock, so it ends
//                in the wait for that copy's interrupt. With the copy answered by the test (no byte
//                moved: the Bayer buffer, 0xb0000000, is past the lab's DRAM on E142) it goes on: the codec's interrupt
//                through the kernel, the status 0x8a10, the record's uncompressed kind 2 and length, and the copy of
//                the whole frame to where the codec was to write. Control: a status of 0 gives the compressed kind 3
//   node emu/test/test_cic_old.mjs [--units] [--form] [--run] [--path]   (OM_EMU_MODEL=E142 | another of the 16;
//                                                                         --path E142 alone)
import { createMachine } from '../src/machine.mjs';
import { Cic, LAYOUTS, RUN_NS } from '../src/dev/cic.mjs';
import { BUS } from '../src/core/mem.mjs';
import { MODEL, IMAGE_BASE } from '../src/fw/model.mjs';
import { BOARD } from '../src/fw/board.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const hx = (v) => `0x${(v >>> 0).toString(16)}`;

const CLOCKS = 0x98800000;     // the start and the end write one word each there (E142 0x9880014c, 0x988001c8)
const BASE = 0x9B700000, FULL = 0x8A10;
// REC's frame of a still on E142 (rec_raw_make_image 0x503d0df6..0x503d0e12): 5200 x 3904, 12 bits, 16 bytes per 10
// pixels; the source and the destination this test's own. The caller's block, by the depth's place in it: src, dst,
// limit, w and h halfwords, the depth, 14 parameters, the status (E142); on the E118 family a pointer to a table of
// lengths stands before w and the rows of a slice after h (E118 0x50503d6f..0x50503dfe; one slice: h)
const FRAME = { src: 0x68000000, dst: 0x6A018C00, limit: 32481280, w: 5200, h: 3904, depth: 12 };
// the coding's parameters (rec_raw_cic_start 0x50b933eb..0x50b93421), halfwords from the frame's +18
const BLOCKS = { 16: { w: 12, params: 18, status: 48 }, 22: { table: 12, w: 16, slice: 20, params: 24, status: 54 } };
const PARAMS = [0, 5, 0, 2, 5, 4, 3, 2, 3, 4, 7, 15, 12, 5];
// the start's writes for that frame, in the driver's order: [offset, value]
const cols = FRAME.w / 20;
const START = [[0x00, 2], [0x08, 508], [0x44, 0], [0x84, FRAME.src], [0x88, cols << 16 | cols], [0x8c, FRAME.dst], [0x90, 0], [0x94, FRAME.limit / 32],
  [0xc0, 0], [0xc4, 7], [0xc8, 0], [0xcc, 5], [0xd0, 0x502], [0xd4, 0x304], [0xd8, 0x40302], [0xdc, 0xf07], [0xe0, 12], [0x100, 5],
  [0x104, FRAME.h << 16 | FRAME.w], [0x108, FRAME.h], [0x00, 0], [0x48, 1]];
const END = [[0x00, 14], [0x00, 15]];

export function cicOldUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { intc, clock } = m.devices;
  m.stderr = () => {};
  // (on the machine this process builds: its own unit where the board has it at this base, else one beside E143's)
  const own = m.devices.cic, u = own?.cfg.base === BASE ? own : new Cic(m, clock, intc, m.devices.bus, { base: BASE, irq: 145, layout: 'OLD' }), irq = () => intc.line[u.cfg.irq] === 1;
  const wr = (o, v, w = 4) => u.write(o, v, w, false), rd = (o) => u.read(o, 4, false);
  const refused = (f) => { try { f(); return false; } catch (e) { return e === BUS; } };
  ok(LAYOUTS.OLD.known.size === 28 && [...LAYOUTS.OLD.known].every((o) => LAYOUTS.OM1.known.has(o)) && LAYOUTS.OM1.known.size === 39, `28 registers, all among E143's 39 (${LAYOUTS.OLD.known.size}, ${LAYOUTS.OM1.known.size})`);
  for (const [o, v] of START) wr(o, v);
  const t0 = u.pending?.t_ns;
  ok(u.runs === 1 && rd(4) === 0 && !irq(), 'the start runs, no status yet');
  clock.advance(t0 + RUN_NS, false);
  const g = u.log[0];
  ok(irq() && g.src === FRAME.src && g.dst === FRAME.dst && g.limit === FRAME.limit && g.depth === 7 && g.blocks.join() === '260,260', `the run's frame: ${JSON.stringify(g)}`);
  // the handler: status & enable, no error bit (496), the status cleared, the encoder's bits
  const s = rd(4) & rd(8);
  wr(4, 2047);
  ok((s & 496) === 0 && (rd(0xc0) & 1) === 0 && (s & 8) === 8 && !irq() && rd(4) === 0, `the handler's bits ${s}: bit 3, its status ${hx(FULL)}; the line is low again`);
  for (const [o, v] of END) wr(o, v);
  ok(rd(0) === 15 && u.runs === 1, 'the end writes 14, then 15');
  ok(refused(() => wr(0x0c, 1)) && refused(() => wr(0x340, 1)) && refused(() => rd(0x3c0)) && refused(() => wr(0, 3)), "(control) E143's words are refused: +0x00c, +0x340, +0x3c0, the end value 3");
  if (own && own !== u) {
    let k = 0;
    try { own.write(0, 14, 4, false); } catch (e) { if (e === BUS) k = 1; }
    ok(k === 1 && own.cfg.layout === 'OM1', "(control) E143's unit refuses 14");
  }
  let why = '';
  try { new Cic(m, clock, intc, m.devices.bus, { base: 0x9B710000, irq: 145 }); } catch (e) { why = e.message; }
  ok(/layout undefined, want one of OM1, OLD/.test(why), `(control) a board with no layout: ${why}`);
  return t;
}

// The driver in the image, by form (E142's addresses), each found once: {start, end, handler, wrapper, init: [offset of
// the attach's call, irq, level]}, offsets in the block; or {skip}
export function driver(img) {
  const find = (form) => {
    const r = [];
    outer: for (let p = img.indexOf(form[0]); p >= 0; p = img.indexOf(form[0], p + 1)) {
      for (let i = 1; i < form.length; i++) if (form[i] !== null && img[p + i] !== form[i]) continue outer;
      r.push(p);
    }
    return r;
  };
  const _ = null, page = (o) => [o & 0xFF, o >> 8, 0x70, 0x9B];
  const out = {}, forms = {
    start: [0xfc, 0x80, _, _, _, _, 0xf8, 0x40, _, 0xa0, 0x10, 0xc8, _, 0xa0, 0x0e],     // mov a0,(BLOCK); movbu (DEPTH,a0),d0; cmp 16,d0; beq; cmp 14,d0
    end: [0xfc, 0xdc, ...page(0), 0x80, 0x0e, 0x60, 0x80, 0x0f, 0x60],                   // mov BASE,a0; mov 14,d0; mov d0,(a0); mov 15,d0; mov d0,(a0)
    handler: [0xfc, 0xde, ...page(4)],                                                   // mov BASE + 4,a2
  };
  for (const [k, f] of Object.entries(forms)) {
    const at = find(f);
    if (at.length !== 1) return { skip: `${at.length} places of the driver's ${k}` };
    out[k] = at[0];
  }
  out.block = BLOCKS[img[out.start + 8]];
  if (!out.block) return { skip: `the depth at the block's +${img[out.start + 8]}` };
  // the wrapper: add -4,sp; call HANDLER,[d2,a2],n
  const w = find([0xf8, 0xfe, 0xfc, 0xcd]).filter((p) => p + 3 + (img[p + 4] | img[p + 5] << 24 >> 16) === out.handler);
  if (w.length !== 1) return { skip: `${w.length} wrappers of the handler ${hx(out.handler)}` };
  [out.wrapper] = w;
  // the init's attach: the IRQ in d0, the level in d1, the wrapper's run-time address in a0, call
  const rt = IMAGE_BASE + out.wrapper, a = find([0xfc, 0xdc, rt & 0xFF, rt >>> 8 & 0xFF, rt >>> 16 & 0xFF, rt >>> 24, 0xdd]);
  if (a.length !== 1) return { skip: `${a.length} attaches of the wrapper ${hx(out.wrapper)}` };
  const args = [...img.subarray(a[0] - 5, a[0])], long = args.indexOf(0x2c), level = args.findIndex((b, i) => b === 0x85 && args[i + 1] < 8);
  out.init = [a[0], long >= 0 ? args[long + 1] | args[long + 2] << 8 : args[args.indexOf(0x80) + 1], level < 0 ? null : args[level + 1]];
  return out;
}
const callOf = (img, target) => {                                   // [mask, size] of the calls of target near it
  for (let p = Math.max(0, target - 0x600); p < target + 0x600; p++) {
    if (img[p] === 0xcd && p + (img[p + 1] | img[p + 2] << 24 >> 16) === target) return [img[p + 3], img[p + 4]];
  }
  return null;
};

export async function driverForm() {
  const t = tester(), { ok } = t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const img = loadImage(), D = driver(img), C = BOARD.cic;
  ok(!D.skip, `${MODEL}: ${D.skip}`);
  if (D.skip) return t;
  const named = new Set();
  let stray = 0;
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    const v = (img[p + 2] | img[p + 3] << 8 | img[p + 4] << 16 | img[p + 5] << 24) >>> 0;
    if (v < BASE || v >= BASE + 0x1000) continue;
    if (p >= D.start && p < D.handler + 0x200) named.add(v - BASE); else stray += 1;
  }
  const L = LAYOUTS[C.layout].known;
  ok(named.size === 28 && [...named].every((o) => L.has(o)) && [...L].every((o) => named.has(o)) && stray === 0, `${MODEL}: the driver names ${named.size} offsets of ${hx(C.base)}, ${stray} operands elsewhere`);
  ok(C.base === BASE && D.init[1] === C.irq && D.init[2] === 5, `${MODEL}: the init ${hx(0x50000000 + D.init[0])} attaches IRQ ${D.init[1]} at level ${D.init[2]}, the board has ${C.irq}`);
  const wrong = img.slice(), q = D.init[0];
  for (let p = q - 5; p < q; p++) if (wrong[p] === (C.irq & 0xFF) && [0x2c, 0x80].includes(wrong[p - 1])) wrong[p] ^= 1;
  ok(driver(wrong).init?.[1] === (C.irq ^ 1), `(control) another IRQ in the attach reads ${driver(wrong).init?.[1]}`);
  return t;
}

export async function driverRun() {
  const t = tester(), { ok } = t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { CALLER, SP } = await import('../src/lab/hle.mjs');
  const img = loadImage(), D = driver(img);
  ok(!D.skip, `${MODEL}: ${D.skip}`);
  if (D.skip) return t;
  const le = (v, n) => Array.from({ length: n }, (_, i) => v >>> 8 * i & 0xFF), FR = CALLER + 0x1000, TABLE = FR + 0x100, K = D.block;
  const boot = (layout) => {
    const m = createMachine({ rom: img, insnLimit: 100000 }), u = m.devices.cic, seen = [], write = u.write;
    if (layout) u.L = LAYOUTS[layout];
    u.write = function (off, v, w, dbg) { seen.push([off, v >>> 0]); write.call(this, off, v, w, dbg); };
    m.dbgWrite(0x89900100, Uint8Array.from([...le(CLOCKS, 4), ...le(0x1000, 4), 1, 0, 0, 0]));       // the stub's page of the clock block
    const run = (fn, a0) => {
      // call FN,[regs],size (the driver's own call's); a breakpoint after it
      const [mask, size] = callOf(img, fn) ?? [0, 0], to = IMAGE_BASE + fn;
      m.dbgWrite(CALLER, Uint8Array.of(0xdd, ...le(to - CALLER, 4), mask, size, 0xff));
      for (const [n, v] of [[4, a0], [8, SP], [9, CALLER], [10, 0], [14, 0]]) m.setReg(n, v);
      m.setBreakpoints([CALLER + 7]);
      const how = m.cont(), r = m.getRegs();
      return { ok: how === 'stop' && r[9] >>> 0 === CALLER + 7, pc: r[9] >>> 0, d0: r[0] >>> 0 };
    };
    m.dbgWrite(FR, Uint8Array.from([...le(FRAME.src, 4), ...le(FRAME.dst, 4), ...le(FRAME.limit, 4), ...(K.table ? le(TABLE, 4) : []), ...le(FRAME.w, 2), ...le(FRAME.h, 2),
      ...(K.slice ? le(FRAME.h, 2) : []), FRAME.depth, 0, ...PARAMS.flatMap((v) => le(v, 2)), ...le(0, 2), ...le(0xEEEE, 2)]));
    const half = (o) => { const b = m.dbgRead(FR + o, 2); return b[0] | b[1] << 8; };
    return { m, u, seen, run, half };
  };
  const text = (l) => l.map(([o, v]) => `+${o.toString(16)}=${v.toString(16)}`).join(' ');
  {
    const { m, u, seen, run, half } = boot(null), line = () => m.devices.intc.line[u.cfg.irq];
    const a = run(D.start, FR);
    ok(a.ok && u.runs === 1 && text(seen) === text(START), `${MODEL}: the driver's start ${hx(0x50000000 + D.start)} (pc ${hx(a.pc)}): ${text(seen)}`);
    ok(line() === 0 && half(K.status) === 0xEEEE, `${MODEL}: running, the status word not written (${hx(half(K.status))})`);
    m.devices.clock.advance((u.pending?.t_ns ?? 0) + RUN_NS, false);
    ok(line() === 1, `${MODEL}: IRQ ${u.cfg.irq} at the run's end`);
    seen.length = 0;
    const b = run(D.handler, 0);
    ok(b.ok && b.d0 === 1 && half(K.status) === FULL && line() === 0 && text(seen) === '+4=7ff', `${MODEL}: the driver's handler ${hx(0x50000000 + D.handler)} returns ${b.d0} and leaves the status ${hx(half(K.status))}: ${text(seen)}`);
    seen.length = 0;
    const c = run(D.end, 0);
    ok(c.ok && text(seen) === text(END), `${MODEL}: the driver's end ${hx(0x50000000 + D.end)}: ${text(seen)}`);
    // (control) the unit's other end: bit 2 and a length
    run(D.start, FR);
    u.due = Infinity; u.status = 4; u.regs[0x140 >> 2] = 12345678;
    const d = run(D.handler, 0), n = m.dbgRead(FR + 8, 4);
    ok(d.ok && half(K.status) === 0 && (n[0] | n[1] << 8 | n[2] << 16 | n[3] << 24) === 12345678, `(control) ${MODEL}: the status bit 2 with a length gives the status ${hx(half(K.status))}`);
  }
  {
    const { u, run } = boot('OM1'), e = run(D.end, 0);
    ok(!e.ok && u.regs[0] === 0, `(control) ${MODEL}: with E143's layout the end's 14 stops the machine (pc ${hx(e.pc)})`);
  }
  return t;
}

// E142's functions on the way (disassembly notation): the codec's init, TAKE's allocation (api_rec 0x20019), record and
// Bayer handle by the shot's id, REC's address of a handle, its buffer allocation, rec_raw_make_image, the image
// library's five calls in it, the library's copy, the codec's wait and its read of the status, the header maker, the first store to unit 7
const E142 = { init: 0x50b93384, alloc: 0x502c9279, record: 0x5027b9b1, bayer: 0x5027b83a, address: 0x503bba67, area: 0x503cd61d, make: 0x503d0d62,
  library: [0x503337cb, 0x503c62b1, 0x503c6198, 0x503c69df, 0x503c6c6d], copy: 0x5033173e, wait: 0x50b9344a, came: 0x50b934ee, header: 0x503d1087, unit7: 0x50325772 };
// the packet's fields rec_raw_make_image reads, the record's (0x503d0f59..0x503d0ff1), the strip behind the header area
const PACKET = { record: 28, id: 116, size: 140, area: 180, status: 192, mode: 194 }, RECORD = { rows: 660, length: 664, kind: 4200 }, STILL = 4096, AREA = 34028032;

export async function rawPath() {
  const t = tester(), { ok } = t;
  if (MODEL !== 'E142') { ok(false, `rawPath reads E142 alone, not ${MODEL}`); return t; }
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, u = sim.m.devices.cic;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); s.camapp.pump(); };
    const call = (fn, r = null) => lab.call(fn, r, null, null, 2000000);
    const w32 = (a, v) => sim.write(a, Uint8Array.of(v, v >>> 8, v >>> 16, v >>> 24)), u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    idle(1500);
    s.set_group(10, [1, 1]); idle(300);
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(1200);
    ok(s.storage.files.length === 1 && pl.stand_ins_in_use().includes('S-NOORF') && !u.touched, `the RAW + JPEG picture: ${s.storage.files.length} file, the codec ${u.touched ? '' : 'not '}touched`);
    // what the lab's boot leaves out: the codec's init (its interrupt); then a shot and the buffer of REC's picture
    call(E142.init); s.settle('test: the codec\'s init');
    const id = call(E142.alloc).d0 & 0xFFFF, x = call(E142.record, { d0: id }).a0 >>> 0, src = call(E142.address, { d0: call(E142.bayer, { d0: id }).d0 & 0xFFFF }).d0 >>> 0;
    const packet = () => {
      const p = lab.alloc(new Uint8Array(s.storage.rec.R.packet.size), 4);
      w32(p + PACKET.record, x); w32(p + PACKET.id, id); w32(p + PACKET.mode, STILL); w32(p + PACKET.size, AREA);
      return p;
    };
    const area = call(E142.area, { a0: packet(), d0: AREA }).d0 >>> 0;
    ok(id === 1 && x !== 0 && src !== 0 && area !== 0, `TAKE's shot ${id}: the record ${hx(x)}, the Bayer buffer ${hx(src)}; REC's area ${hx(area)}`);
    for (const f of E142.library) lab.hook(f, (h, r) => h.finish(r, { d0: 0 }), 'test: the library\'s encode');
    const copies = [];
    let status = null;
    lab.observe(E142.wait, (l, r) => {
      // the wait would block this harness call: the lab clock goes to the run's end, and the kernel takes the interrupt
      sim.m.devices.clock.advance(u.due, false);
      lab.kernel.deliver();
      sim.set_registers(r);
    }, 'obs-test-wait');
    // the wait has its flag, set by the codec's handler, and is about to read the status from the block (a2)
    lab.observe(E142.came, (l, r) => {
      const at = (r.a2 + 48) >>> 0;
      copies.push(`status ${hx(u16(at))}`);
      if (status !== null) sim.write(at, Uint8Array.of(status & 0xFF, status >> 8));
    }, 'obs-test-came');
    lab.hook(E142.copy, (h, r) => { copies.push([r.a0, r.a1, r.d0].map(hx).join(' ')); h.finish(r, { d0: 0 }); }, 'test: unit 7\'s copy');
    let headers = 0;
    lab.hook(E142.header, (h, r) => { headers += 1; h.finish(r, { d0: 0 }); }, 'test: the header');
    const make = () => { const p = packet(); w32(p + PACKET.area, area); copies.length = 0; call(E142.make, { a0: p }); return p; };
    const p = make(), g = u.log.at(-1);
    ok(u.runs === 1 && g?.src === src && g.limit === FRAME.limit && g.depth === 7 && g.blocks.join() === '260,260' && u.regs[0] === 15, `REC's start of the codec: ${JSON.stringify(g)}, its end ${u.regs[0]}`);
    ok(copies.length === 3 && / 0xc000$/.test(copies[0]) && copies[1] === `status ${hx(FULL)}` && copies[2] === [g?.dst, src, FRAME.limit].map(hx).join(' ') && headers === 1 && u16(p + PACKET.status) === 0, `the thumbnail, the codec's wait, the frame, the header maker: ${copies.join()}, ${headers}, the packet's status ${hx(u16(p + PACKET.status))}`);
    ok(u16(x + RECORD.kind) === 2 && sim.u32(x + RECORD.length) === FRAME.limit && sim.u32(x + RECORD.rows) === FRAME.h, `the record: kind ${u16(x + RECORD.kind)}, ${sim.u32(x + RECORD.length)} bytes, ${sim.u32(x + RECORD.rows)} rows`);
    status = 0;
    make();
    ok(copies.length === 2 && copies[1] === `status ${hx(FULL)}` && u16(x + RECORD.kind) === 3, `(control) the status made 0: ${copies.join()}, kind ${u16(x + RECORD.kind)}, no frame copied`);
    // no copy of the test's: unit 7's own run, whose end only the lab clock brings
    lab.hooks.delete(IMAGE_BASE + E142.copy - 0x50000000);
    let why = '';
    try { make(); } catch (e) { why = String(e?.message ?? e); }
    const unit = sim.m.devices.imgpro, run = unit.pending;
    ok(/no interrupt made one ready/.test(why) && u.runs === 3 && copies.length === 0 && unit.runs === 1 && unit.busy() && run?.mode === 0 && run.bytes === 0xC000,
      `without the test's copy: ${u.runs} codec runs started, ${unit.runs} of unit 7: ${JSON.stringify(run)}; ${why.slice(0, 300)}`);
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pick = ['--units', '--form', '--run', '--path'].filter((a) => process.argv.includes(a)), on = (a) => !pick.length || pick.includes(a);
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (on('--units')) say('the RAW codec\'s register file on the older boards (S-CIC)', cicOldUnits());
  if (on('--form')) say(`the RAW codec's driver in the image (${MODEL})`, await driverForm());
  if (on('--run')) say(`the RAW codec's driver run on the unit (${MODEL})`, await driverRun());
  if (process.argv.includes('--path')) say(`REC's RAW picture up to the image library's copy (${MODEL})`, await rawPath());
  process.exit(fail ? 1 : 0);
}
