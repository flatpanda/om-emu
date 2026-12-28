// The NAND through its own driver (src/dev/nand.mjs S-NANDCTL, src/lab/nandctl.mjs H-NANDBBM; docs/hle-gaps/4.6.md
// 4.6.35):
//   nandctlUnits    without firmware: the controller on the driver's register sequences (a page read, 64 pages, an erase,
//                   a program that only clears bits, the marks' write and read by register, the chip's status while a
//                   command runs, the status bits a command ends with and their clearing, the line with the enable),
//                   and its refusals; the chip's content composed by page (chipContent: an area's head inside a page,
//                   the sound image, an extract's page kept in part and one not kept); the table of a chip without bad
//                   blocks
//   nandctlSession  (firmware: E143, E146, E147) a play session with nand_ctl native beside a default one: the resource
//                   loader's tables, every buffer it filled and the reads it asked for equal S-RESNAND's, each access
//                   ran on the controller, no error logged that the default does not log, and the firmware's own write,
//                   erase and interrupt mode through the access; the bad-block replacement on a block the test marks.
//                   Controls: a table that sends the resource block to a spare (the mutant nand-badblock) changes the
//                   loader's type 0 table alone; and with the sum's word off by one the firmware's check refuses a write
//                   and reads the chip over, which stops at a page the host's extract does not hold: nothing is
//                   programmed or erased
//   node emu/test/test_nandctl.mjs [--session]        (OM_EMU_MODEL=E146, E147)
import { NandController, PAGE, SPARE_BYTES, READ_NS, PAGE_NS, PROGRAM_NS, ERASE_NS, BLOCK_PAGES } from '../src/dev/nand.mjs';
import { Clock } from '../src/dev/timer.mjs';
import { Scheduler } from '../src/dev/sched.mjs';
import { BUS } from '../src/core/mem.mjs';
import { NandError, extractSource, withBody } from '../src/fw/nand.mjs';
import { chipContent, identityTable, NAND_BASE } from '../src/lab/nandctl.mjs';

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const throwsAs = (fn, cls, re = null) => { try { fn(); return false; } catch (e) { return e instanceof cls && (!re || re.test(e.message)); } };

const IRQ = 237, RAM = 0xa0000000;
let next = 0x8f600000;                           // each device its own page (they stay in the process's page table)
function rig(content, timed = true) {
  const lines = new Map(), errs = [], ram = new Uint8Array(0x100000), clock = new Clock(), base = next;
  next += 0x10000;
  const intc = { drive: () => lines.set(IRQ, false), setLine: (irq, level) => lines.set(irq, level) };
  const bus = { span: (a, n) => a >= RAM && a + n <= RAM + ram.length, read: (a, out) => out.set(ram.subarray(a - RAM, a - RAM + out.length)), write: (a, b) => ram.set(b, a - RAM) };
  const d = new NandController({ stderr: (l) => errs.push(l) }, clock, intc, bus, timed ? new Scheduler(clock) : null, { base, irq: IRQ });
  if (content) d.connect(content);
  const w = (off, v, size = 4, dbg = false) => { try { d.write(off, v, size, dbg); return 'ok'; } catch (e) { if (e === BUS) return 'BUS'; throw e; } };
  const r = (off, size = 4, dbg = false) => { try { return d.read(off, size, dbg); } catch (e) { if (e === BUS) return 'BUS'; throw e; } };
  const chip = () => { w(0x800, 0x0c000000); w(0x804, 0x70); w(0x800, 0x0c000002); return r(0x804, 1); };
  // the driver's DMA command (0x50000e30..0x50000e5b), its poll and its end (0x500015eb, 0x50000ec7)
  const dma = (page, word, ram) => [w(0x1c0, 1), w(0x800, 0x08000000 + page), w(0x804, word), w(0x804, ram), w(0x804, 0)].join(' ');
  const end = (bits) => { const s = r(0x104); w(0x104, s & bits); const left = r(0x104); w(0x1c0, 0); return [s, left, chip()]; };
  return { d, clock, ram, errs, w, r, chip, dma, end, line: () => lines.get(IRQ), run: (ns) => clock.advance(clock.t + ns, false) };
}

export function nandctlUnits() {
  const t = tester(), { ok } = t, pageOf = (p) => Uint8Array.from({ length: PAGE }, (_, i) => (p * 7 + i) & 0xff);
  const x = rig((p) => (p < 128 ? pageOf(p) : null));
  // one page, polled
  const c1 = x.dma(3, 0x01402001, RAM + 0x1000), busy = [x.r(0x104), x.chip()];
  x.run(READ_NS + PAGE_NS - 1);
  const early = x.r(0x104);
  x.run(1);
  const e1 = x.end(0x9004);
  ok(c1 === 'ok ok ok ok ok' && busy.join() === '0,128' && early === 0 && e1.join() === `${0x9004},0,${0xe0}` && same(x.ram.subarray(0x1000, 0x1000 + PAGE), pageOf(3)) && !x.line(),
    `a page read: ${c1}, status and chip while it runs ${busy}, just before its end ${early}, at the end ${e1.map(h8)}, line ${x.line()}`);
  ok(x.r(0x194) === 0, `no corrected bits: ${x.r(0x194)}`);
  // 64 pages with the interrupt on, by the cached view of the DRAM
  x.w(0x108, 4);
  x.dma(64, 0x01402040, 0x60010000);
  x.run(READ_NS + 64 * PAGE_NS);
  const up = x.line();
  x.w(0x108, 0);                                   // the handler 0x5003ecc1
  const down = x.line(), e2 = x.end(0x9004);
  ok(up === true && down === false && e2[0] === 0x9004 && e2[1] === 0 && same(x.ram.subarray(0x10000, 0x10000 + PAGE), pageOf(64)) && same(x.ram.subarray(0x10000 + 63 * PAGE, 0x10000 + 64 * PAGE), pageOf(127)),
    `64 pages: line ${up}, with the enable off ${down}, status ${e2.map(h8)}`);
  // an erase, then a program, then a program over it (bits only clear)
  x.w(0x108, 0x100);
  x.w(0x800, 0x08000000 + 64); x.w(0x804, 1);
  x.run(ERASE_NS);
  const er = [x.line(), x.r(0x104)];
  x.w(0x108, 0); x.w(0x104, 0x1100);
  ok(er[0] === true && er[1] === 0x1100 && x.d.page(64).every((b) => b === 0xff) && x.d.page(127).every((b) => b === 0xff) && same(x.d.page(63).subarray(0, PAGE), pageOf(63)), `an erase: line and status ${er}, its 64 pages erased and no other`);
  x.ram.fill(0x3c, 0x2000, 0x2000 + PAGE);
  x.dma(65, 0x01402101, RAM + 0x2000);
  x.run(READ_NS + PAGE_NS + PROGRAM_NS);
  const pr = x.end(0x9004);
  x.ram.fill(0x0f, 0x2000, 0x2000 + PAGE);
  x.dma(65, 0x01402101, RAM + 0x2000);
  x.run(READ_NS + PAGE_NS + PROGRAM_NS); x.end(0x9004);
  ok(pr[0] === 0x9004 && pr[1] === 0 && x.d.page(65).subarray(0, PAGE).every((b) => b === 0x0c) && x.d.page(64).every((b) => b === 0xff), `a program: ${pr.map(h8)}; a second one clears bits only: ${h8(x.d.page(65)[0])}`);
  // the bad-block marks: the write 0x500013a4 and the read 0x50000f1d
  const mark = [x.w(0x800, 0x08000000), x.w(0x804, 0x41), x.w(0x05c, 2160), x.w(0x060, 8), x.w(0x800, 0x04000000 + 64), x.w(0x804, 0x1234ffff), x.w(0x804, 0x56789abc)];
  x.run(PAGE_NS + PROGRAM_NS);
  const ms = x.r(0x104);
  x.w(0x104, 0x9080); x.w(0x05c, 2048); x.w(0x060, 128); x.w(0x800, 0x08000000); x.w(0x804, 0x42);
  x.w(0x038, 0); x.dma(64, 0x01402001, RAM); x.run(READ_NS + PAGE_NS); x.end(0x9004);
  const words = [0x800, 0x870, 0x874].map((col) => { x.w(0x800, col); return x.r(0x804); });
  x.w(0x038, 1);
  ok(mark.every((s) => s === 'ok') && ms === 0x9080 && words.join() === [0xffffffff, 0x1234ffff, 0x56789abc].join(), `the marks: ${mark}, status ${h8(ms)}, read back ${words.map(h8)}`);
  ok(x.errs.length === 0, `no UNKNOWN on the driver's sequences: ${x.errs.join('; ')}`);
  // refusals
  const n0 = x.errs.length, refused = {
    'a DMA with +0x1c0 0': (x.w(0x800, 0x08000000), x.w(0x804, 0x01402001)),
    'another DMA word': (x.w(0x1c0, 1), x.w(0x804, 0x01002001)),
    'pages across a block': (x.w(0x800, 0x08000001), x.w(0x804, 0x01402040)),
    'a page past the chip': (x.w(0x800, 0x08000000 + 0x20000), x.w(0x804, 1)),
    'an erase inside a block': (x.w(0x800, 0x08000001), x.w(0x804, 1)),
    'another chip command': (x.w(0x800, 0x0c000000), x.w(0x804, 0x90)),
    'a register program without the spare area': (x.w(0x800, 0x04000000), x.w(0x804, 0)),
    'an unknown register read': x.r(0x100), 'and written': x.w(0x000, 1), 'a halfword': x.r(0x104, 2), 'a debugger read': x.r(0x104, 4, true),
    'an enable of another bit': x.w(0x108, 2),
  };
  ok(Object.values(refused).every((v) => v === 'BUS') && x.errs.length === n0 + 11, `UNKNOWN: ${Object.entries(refused).filter(([, v]) => v !== 'BUS').map(([k]) => k)}; ${x.errs.length - n0} lines (none for the debugger)`);
  x.dma(0, 0x01402001, RAM);
  ok(x.w(0x804, 1) === 'BUS' && x.w(0x1c0, 0) === 'BUS', 'a command or the DMA off while one runs: UNKNOWN');
  const y = rig(null);
  ok(y.r(0x104) === 'BUS' && y.w(0x1c0, 1) === 'BUS' && throwsAs(() => rig(() => null, false), Error, /time option/), 'before a chip is connected every access is UNKNOWN; without machine time none can be');
  ok(throwsAs(() => x.d.connect(() => null), Error, /connected already/), 'a second chip is refused');
  contentUnits(ok);
  return t;
}

function contentUnits(ok) {
  const load = NAND_BASE + 0x20000, body = Uint8Array.from({ length: 6000 }, (_, i) => (i * 5) & 0xff), size = body.length + 64;
  const stored = new Uint8Array(size).fill(0xEE);
  stored.set(body, 32);
  const area = { load, size, len: body.length, off: 0, flags: 0, ver: 0 }, page = (a) => (a - NAND_BASE) / PAGE;
  const whole = { areas: [area], read: (a, n) => stored.slice(a - load, a - load + n) };
  const c = chipContent(whole, { load: NAND_BASE + 0x40000, bytes: Uint8Array.of(9, 8, 7) });
  const last = c(page(load + 2 * PAGE)), s = c(page(NAND_BASE + 0x40000));
  ok(same(c(page(load)), stored.subarray(0, PAGE)) && same(last.subarray(0, size - 2 * PAGE), stored.subarray(2 * PAGE)) && last.subarray(size - 2 * PAGE).every((b) => b === 0xff) && c(page(load) - 1) === null &&
    s[0] === 9 && s[2] === 7 && s[3] === 0xff, 'the content by page: an area from its head to its end, erased past it, the sound image, null elsewhere');
  // an extract that keeps the head's page and half of the second page
  const x = extractSource({ areas: [area], spans: [[load, stored.slice(0, PAGE + 1000)], [load + size - 32, stored.slice(size - 32)]] });
  ok(JSON.stringify(x.kept(load + 100, PAGE + 2000)) === JSON.stringify([[load + 100, PAGE + 900]]) && x.kept(load + 2 * PAGE - 8, 8).length === 0, `kept: ${JSON.stringify(x.kept(load + 100, PAGE + 2000))}`);
  const p1 = chipContent(x)(page(load + PAGE));
  ok(same(p1.subarray(0, 1000), stored.subarray(PAGE, PAGE + 1000)) && p1.subarray(1000).every((b) => b === 0xff), 'a page the extract holds in part: the rest 0xff');
  const none = extractSource({ areas: [{ ...area, size: 4 * PAGE }], spans: [[load, stored.slice(0, 64)]] });
  ok(throwsAs(() => chipContent(none)(page(load + PAGE)), NandError, /not in this host's extract/), 'a page the extract does not hold: refused');
  const wb = withBody(x, load, body);
  ok(JSON.stringify(wb.kept(load, size)) === JSON.stringify([[load, 32], [load + 32, body.length], [load + 32 + body.length, 32]]) && same(chipContent(wb)(page(load + PAGE)), stored.subarray(PAGE, 2 * PAGE)), 'with the lab\'s own body: kept whole');
  const t = new Uint32Array(identityTable({ blocks: 16, spares: [12, 15] }).buffer);
  ok(t.length === 32 && t[2 * 11] === 11 && t[2 * 11 + 1] === 11 && t[2 * 12] === 12 && t[2 * 12 + 1] === 0xffffffff && t[31] === 0xffffffff, 'the table of a chip without bad blocks: the user blocks {n, n}, the rest {n, -1}');
}

export async function nandctlSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL_INFO, MODEL } = await import('../src/fw/model.mjs');
  const { nandDriver } = await import('../src/fw/facts.mjs');
  if (!MODEL_INFO.res_nand) return { checks: 1, bad: ['the session tests run on a body with MODELS res_nand (E143, E146, E147, E134, E139, E144, E148)'] };
  // (no nvram and no card kept: neither is in the environment the Player gets)
  const open = (nand_ctl, mutant = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, audio: 'off', x_mutant: mutant },
      { rom: loadImage(), resBlock: loadBlock(), createHash, wallClock: () => performance.now() / 1000, nand: loadNand(), nand_ctl });
    pl.open_session();
    return pl;
  };
  // what the loader left: the table pointers and each buffer's first 1024 bytes (an index), and the reads of the
  // update's blocks and the sound area, in order, with their callers
  const areas = [...loadNand().areas.map((a) => [a.load, a.load + a.size]), [MODEL_INFO.res_nand.sound.load, MODEL_INFO.res_nand.sound.end]];
  const served = (text) => { const at = Number(/ at (0x[0-9a-f]{8})/.exec(text)?.[1]); return areas.some(([a, b]) => at >= a && at < b); };
  const left = (pl) => {
    const s = pl.session, { sim } = s.lab, bring = s.steps.find((x) => x.resnand), log = (s.nand_ctl ? bring.nand_ctl.log : bring.resnand.log).map(([, x]) => x);
    return { tables: JSON.stringify(s.resnand.pointers()), sound0: JSON.stringify(s.resnand.sound0), buffers: s.resnand.buffers().map(([k, a]) => [k, sim.read(a, 1024)]), reads: log.filter((x) => /^read [1-9]/.test(x) && served(x)) };
  };
  // (without the movie time query's periodic 0x39000903, MODELS errlog: the driver's program and erase times make the
  // start 67 ms longer on E143, 150 ms on E147, whose start then logs it twice, as test_disptask.mjs's longer session)
  const errors = (pl) => pl.session.lab.kernel.errors.map(([c]) => c >>> 0).filter((c) => c !== 0x39000903).map(h8).join(' ');
  let pl = open('off');
  const d = left(pl), de = errors(pl), dUsed = pl.stand_ins_in_use();
  ok(dUsed.includes('S-RESNAND') && !dUsed.includes('S-NANDCTL') && pl.session.lab.sim.m.devices.nand.content === null, 'the default session: S-RESNAND, the controller not connected');
  pl.close_session();

  pl = open('native');
  const s = pl.session, { lab } = s, { sim } = lab, nc = s.nand_ctl, n = left(pl), used = pl.stand_ins_in_use(), D = nandDriver(lab.image), access = nc.f.access;
  ok(n.tables === d.tables && n.sound0 === d.sound0, `the loader's tables: ${n.tables}, S-RESNAND's ${d.tables}`);
  ok(n.buffers.length === d.buffers.length && n.buffers.every(([k, b], i) => k === d.buffers[i][0] && same(b, d.buffers[i][1])), `the ${n.buffers.length} buffers' bytes: differ in ${n.buffers.filter(([, b], i) => !same(b, d.buffers[i][1])).map(([k]) => k)}`);
  ok(n.reads.length > 10 && JSON.stringify(n.reads) === JSON.stringify(d.reads), `the reads of the update's blocks and the sound area, in order: ${n.reads.length} and ${d.reads.length}; first difference ${n.reads.find((x, i) => x !== d.reads[i])}`);
  ok(errors(pl) === de, `the errors logged: ${errors(pl)}, by default ${de}`);
  ok(['S-NANDCTL', 'H-NANDBBM', 'A-NANDBLANK', 'A-NANDCHIP', 'A-NANDTIME'].every((x) => used.includes(x)) && !['S-RESNAND', 'S-FSNAND', 'S-LENSNAND'].some((x) => used.includes(x)), `the stand-ins in use: ${used.filter((x) => /NAND/.test(x))}`);

  // the rule's answer (src/fw/facts.mjs nandDriver), and two controls: a table address that differs between the driver's
  // functions, and no search of the spares
  const damaged = (addr) => { const b = new Uint8Array(lab.image); b[b.indexOf(0x2e, addr) + 8] ^= 1; return b; };
  let spare = -1;
  for (let o = lab.image.indexOf(0x2e); o >= 0 && spare < 0; o = lab.image.indexOf(0x2e, o + 1)) if (lab.image[o + 3] === 0x2f && lab.image[o + 6] === 0xfc && lab.image[o + 7] === 0xde && lab.image[o + 15] === 0xdb) spare = o;
  const gone1 = new Uint8Array(lab.image);
  gone1[spare] = 0;
  ok(D.irq === IRQ && D.base === 0x98d01000 && D.blocks === 0x800 && same(D.spares, [1990, 2038]) && throwsAs(() => nandDriver(damaged(spare)), Error, /do not agree/) && throwsAs(() => nandDriver(gone1), Error, /0 spare searches/),
    `the rule: ${JSON.stringify(D)}; the controls refused`);

  // the access itself, on the file system's area (S-FSNAND's, 0x41a00000)
  const at = nc.f.area[0], buf = 0xa4100000, back = buf + 0x40000, BLOCK = 0x20000, code = (r) => r.d0 & 0xffff;
  const go = (op, len, mem, flash) => lab.call(access, { d0: len, d1: op, a0: mem, a1: flash }, null, null, 2000000);
  const data = Uint8Array.from({ length: BLOCK }, (_, i) => (i * 7 + (i >> 8)) & 0xff), eq = (len = BLOCK, off = 0) => same(sim.read(back, len), data.subarray(off, off + len));
  sim.write(buf, data);
  const w = [code(go(0x10100, BLOCK, buf, at)), code(go(0x10200, BLOCK, back, at))];
  ok(w.join() === '0,0' && eq(), `a block written (0x10100) and read back: ${w}`);
  const part = code(go(0x10200, 0x1234, back, at + 0x210));
  ok(part === 0 && eq(0x1234, 0x210), `a read from inside a page: ${part}`);
  const er = [code(go(0x10300, BLOCK, 0, at)), code(go(0x10200, BLOCK, back, at))], gone = sim.read(back, BLOCK).every((b) => b === 0xff);
  const wo = [code(go(0x10108, BLOCK, buf, at)), code(go(0x10200, BLOCK, back, at))];
  ok(er.join() === '0,0' && gone && wo.join() === '0,0' && eq(), `an erase (0x10300) reads 0xff, then a program without one (0x10108): ${er}, ${wo}`);
  const e0 = nc.dev.counts.erase, mis = code(go(0x10300, 0x800, 0, at));
  ok(mis === 0x310d && nc.dev.counts.erase === e0, `an erase of less than a block: ${h8(mis)}, no command`);
  // the interrupt mode (0x20000): the caller waits for the flag the handler sets
  sim.write(back, new Uint8Array(BLOCK));
  const iq = code(go(0x20200, BLOCK, back, at));
  ok(iq === 0 && eq() && !nc.dev.enabled, `a read in the interrupt mode: ${iq}`);
  // a block whose reads need more than 13 corrected bits (+0x194; D, E143 0x50000efd): the driver moves it to the first
  // spare, marks the spare and sums the table again; the data stays
  const block = (at - NAND_BASE) / BLOCK, entry = (b) => [sim.u32(D.table + 8 * b), sim.u32(D.table + 8 * b + 4)], m0 = nc.dev.counts.mark;
  const was = [entry(block), entry(D.spares[0])];
  nc.dev.corrected = 14;
  const mv = code(go(0x10200, 0x800, back, at));
  nc.dev.corrected = 0;
  const now = [entry(block), entry(D.spares[0])], after = code(go(0x10200, BLOCK, back, at));
  ok(was.join() === [block, block, D.spares[0], 0xffffffff].join() && now.join() === [D.spares[0], block, D.spares[0], D.spares[0]].join() && nc.dev.counts.mark > m0 && mv === 0 && after === 0 && eq(),
    `a failing block replaced: entries ${was} then ${now}, ${nc.dev.counts.mark - m0} marks, reads ${mv}, ${after}`);
  // the guard: a write to the resource block asks for a reset of the camera, and no command goes out
  const c0 = JSON.stringify(nc.dev.counts);
  ok(throwsAs(() => go(0x10300, BLOCK, 0, 0x41ec0000), Error, /reset of the camera/) && JSON.stringify(nc.dev.counts) === c0, 'an erase of the resource block: the firmware asks for a reset, no command');
  try { pl.close_session(); } catch { /* the session ended in the reset */ }

  // control: the table and its word no longer sum to 0. The check before a write (E143 0x50000b6e) then calls the
  // chip's search (0x50000bf2), which reads pages the extract does not hold (X); on a whole chip the firmware would
  // stop the camera after it and never reach the write (0x5003cc5c(1), then 0x50000bca branches to itself, D)
  pl = open('native');
  {
    const c = pl.session, m = c.lab.sim, { dev, f } = c.nand_ctl, sent = () => ['program', 'erase', 'mark'].map((k) => dev.counts[k]).join(), before = sent();
    m.write(D.sum, Uint8Array.of(...[0, 8, 16, 24].map((k) => ((m.u32(D.sum) + 1) >>> 0) >>> k)));
    let why = null;
    try { why = `returned ${h8(code(c.lab.call(f.access, { d0: BLOCK, d1: 0x10100, a0: buf, a1: f.area[0] }, null, null, 2000000)))}`; } catch (e) { why = `${e.constructor.name}: ${e.message}`; }
    ok(/^NandError: NAND: 0x[0-9a-f]{8}\+2048 is not in this host's extract/.test(why) && sent() === before, `the control, the sum's word off by one: a write is refused and the chip read over: ${why.slice(0, 200)}; programs, erases and marks ${before} then ${sent()}`);
  }
  try { pl.close_session(); } catch { /* the session ended in the refused read */ }

  // control: a table that sends the resource block to a spare
  pl = null;
  let text = null;
  try { pl = open('native', 'nand-badblock'); const m = left(pl); text = m.buffers.filter(([, b], i) => !same(b, d.buffers[i][1])).map(([k]) => k).join(); pl.close_session(); } catch (e) { text = `stop: ${e.message.slice(0, 200)}`; }
  ok(text === 'type 0', `the control nand-badblock: the loader's type 0 table alone differs: ${text}`);
  t.control = text;
  // the option's other values
  ok(throwsAs(() => open('on'), Error, /only 'native' or 'off'/), 'nand_ctl takes native and off only');
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = process.argv.includes('--session') ? [['in play', await nandctlSession()]] : [['units', nandctlUnits()]];
  for (const [what, u] of runs) {
    console.log(`the NAND controller, ${what}: ${u.checks - u.bad.length}/${u.checks}${u.control ? `; control: ${u.control}` : ''}`);
    u.bad.forEach((x) => console.log('  ', x));
    if (u.bad.length) process.exitCode = 1;
  }
}
