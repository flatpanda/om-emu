// A boot from the reset vector (bin/boot.mjs; docs/hle-gaps/4.6.md 4.6.40), E143:
//   bootUnits    (no firmware) what a boot's machine has beside a session's, each on a blank image: the engine's fill of
//                depth 5 on two lists as the reset head makes them, the second at its own range's start (A-ENGLIST; the
//                control reads command by command and stops with OPCODE_UNKNOWN), refused by a session's engine; the
//                GUI's fill, copy and bitmap with no guard slot set, their bytes, and each refused by a session's
//                engine; a device's own lines kept but where the register file takes the word over; S-BOOTREG's known words, the ones that clear themselves, the cores' release; S-PERSIO's clocked burst,
//                its hold for a far end that is not selected (A-PERSIO-3), an IIC write and a read with a restart;
//                S-A53LZ4's states, a job's bytes, a release without the mailbox's clear, a job of a wrong size; the
//                sub-CPU's 0x40 and 0x80 with the option and refused without it; the VSC's line time by the harness's
//                word alone in a session
//   bootSession  (the firmware) one boot with the cable in: the order of the marks, never their times. The head, CPUs 1 to
//                3, both barriers, stages 1, 2 and 5; the error log without an error of the IS controller's link; the
//                A53's two jobs as resources.mjs unpacks them; TAKE's command 0 through its parts to the reply;
//                both panels at the line times a session gives them, no 0x3700xxxx; no device refuses
//                a word or a command
//   bootControls (the firmware) the same boot with one thing wrong each: sp 0 faults; the engine's list read command by
//                command is an unknown opcode for each of the head's two; an IS controller that never gets ready is
//                reset six times more and logged, a second later; the GUI planes' fills refused are reported; a model's
//                refusal in an event while CPU 0 sleeps ends the run by its name; a body expander that does not
//                acknowledge holds nothing; the sub-CPU's 0x40 not answered: command 0 two waits of five seconds late;
//                the A53's handshake without its work: the record is not there; request 6 not answered: command 0 stays
//                at its fourth part
//   node emu/test/test_boot.mjs [units|session|controls]
import { fileURLToPath } from 'node:url';
import { BUS, dbgWrite, dbgRead } from '../src/core/mem.mjs';
import { createMachine } from '../src/machine.mjs';
import { ON_LAB_MODEL } from '../src/fw/model.mjs';
import { MAILBOX, POLL_NS, JOB_NS } from '../src/dev/ca53lz4.mjs';
import { HOLD_NS } from '../src/dev/persio.mjs';
import { ScpuDev, ScpuMemory } from '../src/lab/scpudev.mjs';

function checker() {
  const r = { checks: 0, bad: [] };
  const ok = (cond, what) => { r.checks++; if (!cond) r.bad.push(what); };
  return { r, ok };
}
const thrown = (fn) => { try { fn(); } catch (e) { return e === BUS ? 'BUS' : e.message; } return null; };
const u32s = (...w) => new Uint8Array(Uint32Array.from(w).buffer);
const UNIT = { base: 0x98500000, depth: 16, rx: 199, tx: 200, iic: 201 };
const blank = (boot = null) => createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, boot });
const bootBlank = (more = {}) => blank({ known: null, values: [], ...more });

function engineFill(ok) {
  const START = 0xa2000000, ROW = 8192, LAST = 0x1188, END = START + 3 * ROW + LAST;
  const list = (at, dst, size) => dbgWrite(at, u32s((dst >>> 5 & 0x0f000000 | 0x510) >>> 0, 0, dst << 3 & ~7, size, 0xff, 0));
  const fill = (m, at, dst, size) => {
    const { engine } = m.devices;
    list(at, dst, size);
    engine.regs[0x18 / 4] = at >>> 4;
    engine.runList();
    return { ...engine.failures };
  };
  // the head's two: 2048 pixels of 4 bytes and 128 x 64 bytes a row, its list at the range's first bytes; then the rest
  const both = (m) => {
    dbgWrite(START, new Uint8Array(END - START + 16).fill(0xa5));
    const one = fill(m, START, START, (128 << 22 | 2047 << 11 | 2) >>> 0);
    const two = Object.keys(one).length ? one : fill(m, START + 3 * ROW, START + 3 * ROW, LAST / 4 - 1 << 11);
    return { failed: Object.keys(two).join(), bytes: dbgRead(START, END - START + 16) };
  };
  const good = both(bootBlank()), n = END - START;
  ok(good.failed === '' && good.bytes.subarray(0, n).every((v) => v === 0), `the fill of ${n} bytes by two lists: ${good.failed || 'a byte is left'}`);
  ok(good.bytes.subarray(n).every((v) => v === 0xa5), 'the bytes after the range are kept');
  const m = bootBlank();
  m.devices.engine.eager = false;
  const bad = both(m);
  ok(bad.failed === 'OPCODE_UNKNOWN', `control: a list read command by command: ${bad.failed}`);
  const guard = both(blank());
  ok(guard.failed === 'GUARD' && guard.bytes[4096] === 0xa5, `a session's engine keeps its guard: ${guard.failed}`);
}
// the GUI's commands, 1 byte a pixel, in a boot, where nobody sets a guard slot
function engineGui(ok) {
  const LIST = 0xa2000000, SRC = 0xa2001000, DST = 0xa2002000, PITCH = 128, hi = SRC >>> 29, rect = (w, h, pitch = PITCH) => (pitch / 128 << 23 | w - 1 << 11 | h - 1) >>> 0;
  const COMMANDS = {
    fill: [[(hi << 24 | 0x310) >>> 0, 0x5a, DST << 3 >>> 0, rect(4, 2)], '90,90,90,90,90,90,90,90'],
    copy: [[(hi << 28 | hi << 24 | 0x320) >>> 0, SRC + 16 << 3 >>> 0, rect(4, 2), DST << 3 >>> 0, PITCH / 128 << 23], '1,2,3,4,5,6,7,8'],
    // format 3: 4 x 2, two tokens of a run of 4, the colours 0x11 and 0x22
    bitmap: [[(hi << 28 | SRC >>> 31 << 26 | 0x330) >>> 0, SRC, DST << 3 >>> 0, PITCH / 128 << 1], '17,17,17,17,34,34,34,34'],
  };
  const go = (m, words) => {
    const { engine } = m.devices;
    dbgWrite(LIST, u32s(...words, 0xff, 0));
    dbgWrite(SRC, u32s(0x03003001, (0x22 << 2 | 3) << 10 | 0x11 << 2 | 3, 0, 0));
    dbgWrite(SRC + 16, Uint8Array.of(1, 2, 3, 4)); dbgWrite(SRC + 16 + PITCH, Uint8Array.of(5, 6, 7, 8));
    dbgWrite(DST, new Uint8Array(4 * PITCH).fill(0xa5));
    engine.regs[0x18 / 4] = LIST >>> 4;
    engine.runList();
    return [Object.keys(engine.failures).join(), [...dbgRead(DST, 4), ...dbgRead(DST + PITCH, 4)].join(), dbgRead(DST + 4, 1)[0]];
  };
  for (const [name, [words, want]] of Object.entries(COMMANDS)) {
    const a = go(bootBlank(), words), s = go(blank(), words);
    ok(a[0] === '' && a[1] === want && a[2] === 0xa5, `a boot's engine carries out a ${name}: ${a.join(' ')}`);
    ok(s[0] === 'GUARD' && s[1] === '165,165,165,165,165,165,165,165', `control: a session's refuses it outside its slots: ${s.join(' ')}`);
  }
  const narrow = go(bootBlank(), [(hi << 24 | 0x310) >>> 0, 0x5a, DST << 3 >>> 0, rect(256, 2)]);
  ok(narrow[0] === 'GUARD', `rows that overlap are refused in a boot too: ${narrow[0]}`);
}
// BootRegs.behind: whose lines reach stderr
function heldLines(ok) {
  const m = bootBlank({ known: new Map([[0x9a900, [[0x10, 0x10, 4]]]]) }), s = m.devices.stub;
  let refuse = false;
  const say = (v) => { m.stderr(`device line ${refuse}`); if (refuse) throw BUS; return v; };
  const r = { base: 0x9a900000, dev: { read: () => say(7), write: () => say(undefined) } };
  s.behind([r]);
  const lines = (f) => { const k = m.stderrCount(), e = thrown(f); return [e, ...m.stderrSince(k).map((l) => l.replace(/^om-emu: | 0x.*/g, ''))].join(); };
  const served = [lines(() => r.dev.read(0x9a900010, 4, false)), lines(() => r.dev.write(0x9a900010, 1, 4, false))];
  ok(served.every((x) => x === ',device line false'), `a device that serves the word keeps its line: ${served}`);
  refuse = true;
  const taken = [lines(() => r.dev.write(0x9a900010, 5, 4, false)), lines(() => r.dev.read(0x9a900010, 4, false))];
  ok(taken.every((x) => x === '') && s.get(0x9a900010, 4) === 5, `one the register file takes over has none: ${taken}`);
  const both = lines(() => r.dev.read(0x9a900014, 4, false));
  ok(both === 'BUS,S-BOOTREG UNKNOWN read,device line true', `refused by both: both lines: ${both}`);
  const host = bootBlank({ known: null }), h = { base: 0x9a900000, dev: { read: () => { host.stderr('device line'); throw new Error('host'); }, write() {} } };
  host.devices.stub.behind([h]);
  const err = thrown(() => h.dev.read(0x9a900010, 4, false));
  ok(err === 'host' && host.held === null && host.stderrTail() === 'device line', `a model's own refusal keeps its line and passes: ${err}, ${host.stderrTail()}`);
}
function registerFiles(ok) {
  const known = new Map([[0x9a900, [[0x10, 0x18, 4], [0x20, 0x20, 1]]], [0x98800, [[0x334, 0x334, 4], [0x42c, 0x434, 4]]], [0x9b500, [[0xa08, 0xa08, 4]]], [0x98d00, [[0x140, 0x148, 4]]]]);
  const m = bootBlank({ known, values: [[0x9a900014, 0x1234]] }), s = m.devices.stub;
  const rd = (a, w = 4) => s.read(a, w, false), wr = (a, v, w = 4) => s.write(a, v, w, false);
  wr(0x9a900010, 0xdeadbeef);
  ok(rd(0x9a900010) === 0xdeadbeef && rd(0x9a900014) === 0x1234 && rd(0x9a900018) === 0, 'a known word keeps what was written, starts at its value or at 0');
  ok([() => rd(0x9a90001c), () => rd(0x9a900010, 2), () => wr(0x9a900020, 1), () => rd(0x9a901010), () => rd(0x98800334)].every((f) => thrown(f) === 'BUS'),
    'another offset, width or page, and the A53 retry\'s own word, are refused');
  wr(0x9b500a08, 3);
  ok(rd(0x9b500a08) === 2, 'CPM\'s commit bit reads 0 again');
  const went = [];
  s.onRelease = (n, entry) => went.push([n, entry]);
  wr(0x98d00144, 0x60021234); wr(0x98800430, 1); wr(0x98800430, 1);
  ok(JSON.stringify(went) === JSON.stringify([[2, 0x60021234]]), `the release word starts its core once: ${JSON.stringify(went)}`);
}
function serial(ok) {
  const m = bootBlank({ sio: { units: [UNIT], clockHz: 96000000 } }), p = m.devices.persio, { clock, intc } = m.devices;
  const rd = (o) => p.read(p.units[0], o, 4, false), wr = (o, v) => p.write(p.units[0], o, v, 4, false);
  const seen = [];
  let selected = true;
  p.connect(0, { exchange: (tx) => { seen.push([...tx]); return tx.map((v) => v ^ 0xff); } });
  p.hold(0, () => !selected);
  wr(0x04, 2); wr(0x10, 3); wr(0x40, 0xc800);                    // 96 MHz / 4 / 3: 8 MHz, 1 us a byte
  const send = (...b) => { for (const v of b) wr(0x18, v); wr(0x14, 0x80); wr(0x28, 0x8000); };
  send(1, 2, 3);
  ok(rd(0x44) === 0x8000 && rd(0x1c) === UNIT.depth - 3 && rd(0x0c) === 0, 'the bytes wait in the FIFO, the unit is busy');
  clock.advance(clock.t + 10000, false);
  ok(JSON.stringify(seen) === '[[1,2,3]]' && rd(0x0c) === 3 && intc.line[UNIT.rx] === 1 && intc.line[UNIT.tx] === 1, `a burst goes whole and its answer raises the receive interrupt: ${JSON.stringify(seen)}`);
  ok([rd(0x08), rd(0x08), rd(0x08)].join() === '254,253,252' && intc.line[UNIT.rx] === 0 && thrown(() => rd(0x08)) === 'BUS', 'the bytes received, in order; one more is refused');
  selected = false;
  send(9);
  clock.advance(clock.t + HOLD_NS / 2, false);
  const waited = seen.length;
  selected = true;
  clock.advance(clock.t + 10000, false);
  ok(waited === 1 && seen.length === 2, `A-PERSIO-3: the burst waits for the far end's select (${waited}, ${seen.length})`);
  selected = false;
  send(7);
  clock.advance(clock.t + 2 * HOLD_NS, false);
  ok(seen.length === 3, 'and no longer than HOLD_NS: the far end then has it, selected or not');
  ok(thrown(() => rd(0x24)) === 'BUS' && thrown(() => p.read(p.units[0], 0x0c, 2, false)) === 'BUS', 'a word no driver uses, and a halfword, are refused');
  // the IIC side: {address, register, value}, then {address, register, restart, address | 1, dummy}
  const chip = { address: 0x45, at: 0, regs: new Map(), write(a, d) { this.at = d[0]; for (let i = 1; i < d.length; i++) this.regs.set(this.at + i - 1, d[i]); }, read(a, n) { return Array.from({ length: n }, (_, i) => this.regs.get(this.at + i) ?? 0); } };
  p.attach(0, chip);
  const byte = (v) => { wr(0x8c, v); clock.advance(clock.t + 30000, false); const done = rd(0x94) & 1, nack = rd(0x90) & 1; wr(0x94, 3); return done === 1 && nack === 0; };
  wr(0x94, 3);
  const acks = [0x8a, 0x20, 0x5c].map(byte);
  wr(0x90, 0x20);
  ok(acks.every(Boolean) && chip.regs.get(0x20) === 0x5c, `an IIC write reaches the chip at the stop: ${acks}, ${chip.regs.get(0x20)}`);
  byte(0x8a); wr(0x80, 8); byte(0x20); wr(0x80, 0); byte(0x8b); byte(0xff);
  const got = rd(0x88);
  wr(0x90, 0x20);
  ok(got === 0x5c, `a read after a restart gives the register's byte: 0x${got.toString(16)}`);
  ok(byte(0x90) === false, 'an address no chip has is not acknowledged');
  wr(0x90, 0x20); wr(0x94, 0); wr(0x80, 8);
  ok(thrown(() => wr(0x8c, 0x8a)) === 'BUS', 'a restart in a polled transfer is refused');
}
function unpacker(ok) {
  const SRC = 0x100000, DST = 0x2000000, make = (more = {}) => bootBlank({ memory: [[0, 0x08000000, 'low']], unpack: (b, n) => { if (b.length * 2 !== n) throw new Error('not its size'); return Uint8Array.from({ length: n }, (_, i) => b[i >> 1]); }, ...more });
  const at = (o) => { const b = dbgRead(MAILBOX + o, 4); return b[0] | b[1] << 8; }, put = (o, ...w) => dbgWrite(MAILBOX + o, u32s(...w));
  const release = (m) => Object.defineProperty(m.devices.ca53, 'run', { value: true });
  const go = (m, ns) => m.devices.clock.advance(m.devices.clock.t + ns, false);
  const job = (more, size = 8) => {
    const m = make(more);
    m.devices.bus.write(SRC, Uint8Array.of(1, 2, 3, 4));
    put(0, 0, 0, 0, 0, 0, 0);
    release(m);
    go(m, 2 * POLL_NS);
    const ready = at(20);
    put(0, SRC, DST, 4, size, 2);
    go(m, 2 * POLL_NS);
    const taken = at(20);
    put(16, 1);
    const err = thrown(() => go(m, 2 * POLL_NS + JOB_NS)), b = new Uint8Array(8);
    m.devices.bus.read(DST, b);
    return { ready, taken, done: at(20), err, bytes: [...b].join('') };
  };
  const a = job();
  ok(a.ready === 1 && a.taken === 2 && a.done === 1 && a.err === null && a.bytes === '11223344', `ready, taken, done, and the bytes: ${JSON.stringify(a)}`);
  const h = job({ lz4Mutant: 'handshake' });
  ok(h.done === 1 && h.bytes === '00000000', `control: the handshake without the work leaves the memory: ${JSON.stringify(h)}`);
  const w = job({}, 9);
  ok(/S-A53LZ4: the job 0x00100000 .*not its size/.test(w.err ?? ''), `a job of a wrong size stops by name: ${w.err}`);
  const m = make();
  put(0, 0, 0, 0, 0, 0, 0); put(8, 5);
  release(m);
  go(m, 5 * POLL_NS);
  ok(at(20) === 0 && m.devices.ca53lz4.state === 'silent', 'a release without the mailbox\'s clear is another program\'s: no answer');
}
function subCpu(ok) {
  const make = (boot) => { blank(); const s = new ScpuDev(new ScpuMemory(() => 0), { words: [[2, 0]], quiet: [], boot }), out = []; s.post = (c, d) => out.push([c, ...d]); return { s, out }; };
  const cmd = (s, c, d) => s.write(c, Uint8Array.from(d));
  const { s, out } = make(true);
  for (let q = 1; q < 5; q++) cmd(s, 0x40, [q & 1 ? 8 : 3, q, 0, 0]);
  ok(JSON.stringify(out) === '[[64,8,1,0,0],[64,3,2,0,0],[64,8,3,0,0],[64,3,4,0,0]]', `0x40 answered by its own message with the sequence: ${JSON.stringify(out)}`);
  ok([...s.read(0x80, new Uint8Array(0))].join() === '0,0,0,0', '0x80, the build time, reads four zero bytes');
  ok(thrown(() => cmd(s, 0x40, [1, 1, 0, 0])) !== null, 'another request of 0x40 is refused');
  ok(thrown(() => cmd(make(false).s, 0x40, [8, 1, 0, 0])) !== null, 'control: a session\'s sub-CPU refuses 0x40');
}
export function bootUnits() {
  const { r, ok } = checker();
  if (!ON_LAB_MODEL) return r;
  engineFill(ok); engineGui(ok); registerFiles(ok); heldLines(ok); serial(ok); unpacker(ok); subCpu(ok);
  const m = blank();
  ok(m.devices.vsc.lineOf === null && m.devices.persio === undefined && m.devices.ca53lz4 === undefined && m.devices.engine.unguarded === false, 'a session\'s machine has none of it');
  return r;
}

// ---- with the firmware
// TAKE_FUNC_CP's command 0 (0x502cd6c4; the reply 0x502cdbd6) by its parts, and the application's first line to TAKE
const PARTS = { 0x502CD6C4: 'command 0', 0x502CD9A8: 'BC', 0x502CD9F2: 'LENS', 0x502CDA92: 'STB 1', 0x502CDB34: 'dust filter', 0x502CDB67: 'STB 4', 0x502CDBD6: 'reply' };
const CAM_REQUEST = 0x502A4A46, PD_WAIT_MS = 5000, PD_ASKS = 2;
async function booted(opts = {}, change = null) {
  const { Boot, bootInputs } = await import('../bin/boot.mjs');
  const b = new Boot({ ...await bootInputs(), ...opts });
  b.parts = [];
  b.watch([...Object.keys(PARTS).map(Number), CAM_REQUEST], (pc) => {
    if (pc !== CAM_REQUEST) b.parts.push(PARTS[pc]);
    else { const q = b.m.dbgRead(b.m.getReg(4) >>> 0, 2); b.parts.push(`request ${q[0] | q[1] << 8}`); }
  });
  change?.(b);
  return b;
}
const names = (b) => b.marks.map(([, , x]) => x).filter((x) => !x.startsWith('start '));
const inOrder = (all, want) => { let i = -1; for (const w of want) { i = all.indexOf(w, i + 1); if (i < 0) return w; } return null; };
const codes = (b, high) => b.errors.filter(([, , code, , level]) => code >>> 16 === high && level < 3);
const STAGES = ['START', 'BCS', 'OIS', 'OIE', 'SCS', 'SCE', '0_1', '1_*', '2_*', '5_*'];
export async function bootSession() {
  const { r, ok } = checker();
  if (!ON_LAB_MODEL) return r;
  const { ORIGINAL, readBytes } = await import('../checks/lib/env.mjs');
  const { lz4Block, BLOB_LOADS } = await import('../src/lab/resources.mjs');
  const b = await booted();
  // the packed bytes before the job, so that the comparison does not rest on what is left of them
  const packed = [], { ca53lz4: a53, bus } = b.m.devices, { unpack } = a53;
  a53.unpack = (x, n) => { packed.push([x.slice(), n]); return unpack(x, n); };
  let stop = b.run(1000);
  ok(stop.kind === 'time', `the boot runs to a second: ${JSON.stringify(stop)}`);
  const all = names(b), gone = inOrder(all, STAGES);
  ok(gone === null, `the marks in order ${STAGES.join(' ')}: ${gone} is not there after the one before`);
  ok([1, 2, 3].every((n) => all.some((x) => x.startsWith(`(CPU ${n} released`))), 'CPUs 1 to 3 released by the head');
  ok([1, 2, 3].every((n) => b.m.cores.state(n).insns > 1e6), 'and each runs its own kernel');
  ok(codes(b, 0x2d00).length === 0 && b.is.resets === 1 && b.is.log.length > 0, `the IS controller's link: one reset, no error (${codes(b, 0x2d00).length}, ${b.is.resets}, ${b.is.log.length} transactions)`);
  const sizes = a53.jobs.map((j) => [j.source, j.target, j.packed, j.size].map((v) => v.toString(16)).join(' '));
  ok(sizes.join() === ['40020 a403d000 e2662 580b00', '4020420 a45fd000 1d7206 6c5ab8'].join(), `the A53's two jobs: ${sizes}`);
  ok(a53.jobs.every((j, i) => {
    const got = new Uint8Array(j.size), want = lz4Block(packed[i][0], packed[i][1]);
    bus.read(j.target, got);
    return j.target === BLOB_LOADS[i] >>> 0 && Buffer.compare(got, want) === 0;
  }), 'the unpacked records are in place, where the lab loads its own');
  ok(b.rom.length === readBytes(ORIGINAL).length && a53.jobs.length === packed.length, 'each unpacked once');
  ok(Object.keys(b.m.devices.engine.failures).length === 0, `the engine clears the BSS: ${JSON.stringify(b.m.devices.engine.failures)}`);
  // the application: the panels, command 0
  stop = b.run(3500);
  ok(stop.kind === 'time', `the boot runs on: ${JSON.stringify(stop)}`);
  const COMMAND0 = ['command 0', 'request 148', 'BC', 'LENS', 'request 6', 'STB 1', 'dust filter', 'STB 4', 'reply'];
  ok(b.parts.slice(0, 9).join() === COMMAND0.join(), `TAKE's command 0, part by part: ${b.parts.slice(0, 9).join(', ')}`);
  ok(inOrder(b.parts, ['reply', 'request 6', 'request 7']) === null, `and TAKE goes on to the through request: ${b.parts.slice(9).join(', ')}`);
  const { ch } = b.m.devices.vsc, f0 = [1, 2].map((c) => ch[c].frames);
  ok(ch[2].curLineNs === 21666 && ch[1].curLineNs === 12686, `A-LINETIME gives the lines a session writes: ${ch[2].curLineNs}, ${ch[1].curLineNs}`);
  b.run(3600);
  ok([1, 2].every((c, i) => ch[c].frames > f0[i]) && codes(b, 0x3700).length === 0, `both panels have frames and the display no error: ${codes(b, 0x3700).length}`);
  // the six GUI planes' fills at the application's power-on (0x610323d6) come after the first second
  const refused = b.refused(), unknown = b.m.stderrTail(100000).split('\n').filter((x) => /UNKNOWN|ERROR/.test(x));
  ok(Object.keys(refused).length === 0 && unknown.length === 0, `no device refuses anything, the GUI planes' fills included: ${JSON.stringify(refused)} ${unknown[0] ?? ''}`);
  return r;
}
export async function bootControls() {
  const { r, ok } = checker();
  if (!ON_LAB_MODEL) return r;
  let b = await booted({ sp: 0 }), stop = b.run(1);
  ok(stop.kind !== 'time' && b.marks.length === 0, `sp 0: a fault before the first mark: ${JSON.stringify(stop)}`);
  b = await booted({}, (x) => { x.m.devices.engine.eager = false; });
  stop = b.run(60);
  ok(b.m.devices.engine.failures.OPCODE_UNKNOWN === 2, `the head's two lists read command by command: ${JSON.stringify(b.m.devices.engine.failures)}`);
  // the six GUI planes' fills with the lab's guard on, no slot set: refused, counted and on stderr
  b = await booted({}, (x) => { x.m.devices.engine.unguarded = false; x.m.devices.engine.cmdFill32 = function (w) { this.unguarded = true; try { return Object.getPrototypeOf(this).cmdFill32.call(this, w); } finally { this.unguarded = false; } }; });
  b.run(2400);
  const said = b.m.stderrTail(100000).split('\n').filter((x) => /osd-engine ERROR GUARD pc 0x610323d6/.test(x)).length;
  ok(JSON.stringify(b.refused()) === '{"engine":{"GUARD":6}}' && said === 6, `an engine that refuses is reported: ${JSON.stringify(b.refused())}, ${said} lines`);
  // a model's refusal ends the run by its name wherever it is raised: in CPU 0's run, or in an event while it sleeps
  const TEXT = 'S-ISMCU: the test\'s refusal', ends = [];
  let asleep = 0;
  for (let k = 1; k <= 7; k++) {
    let n = 0, idle = false;
    b = await booted({}, (x) => {
      const { exchange } = x.is, own = x.idle;
      x.idle = (end) => { idle = true; own.call(x, end); idle = false; };
      x.is.exchange = (tx) => { if (++n === k) { if (idle) asleep++; throw new Error(TEXT); } return exchange.call(x.is, tx); };
    });
    try { const one = b.run(1000), two = b.run(1000); ends.push(one.kind === 'host' && one.text === TEXT && two === one); } catch (e) { ends.push(e.message); }
  }
  ok(ends.every((x) => x === true) && asleep > 0 && asleep < 7, `a refusal at the IS controller's transfer 1 to 7: ${ends.join()}; ${asleep} of them while CPU 0 sleeps`);
  b = await booted({}, (x) => { x.is.readyLow = true; });
  b.run(3000);
  ok(b.is.resets === 7 && codes(b, 0x2d00).length === 1, `an IS controller that never gets ready: ${b.is.resets} resets, ${codes(b, 0x2d00).length} records`);
  b = await booted({}, (x) => { for (const u of x.m.devices.persio.units) if (u.chips.get(x.expander.address) === x.expander) u.chips.set(x.expander.address, null); });
  b.run(1000);
  ok(b.expander.status().writes === 0 && names(b).includes('5_*'), 'a body expander that does not acknowledge does not hold the boot');
  const timed = async (change) => { const x = await booted({}, change); let t = null; x.run(15000, (y) => y.parts.length > 0 && (t = y.ms()) > 0); return t; };
  const t0 = await timed(null), t1 = await timed((x) => { const { post } = x.scpu; x.scpu.post = (c, d) => (c === 0x40 ? null : post.call(x.scpu, c, d)); });
  ok(t0 !== null && t1 !== null && Math.abs(t1 - t0 - PD_ASKS * PD_WAIT_MS) < 100, `0x40 not answered: command 0 at ${t1} ms, not ${t0}`);
  b = await booted({ cam6: false });
  b.run(6000);
  ok(b.parts.join() === 'command 0,request 148,BC,LENS,request 6' && b.powerOns === 0, `request 6 not answered: ${b.parts}`);
  b = await booted({ lz4Mutant: 'handshake' });
  b.run(400);
  const j = b.m.devices.ca53lz4.jobs[0], got = new Uint8Array(j?.size ?? 1);
  if (j) b.m.devices.bus.read(j.target, got);
  ok(j !== undefined && got.filter((v) => v !== 0).length < j.size / 100, 'the A53\'s handshake without its work: the record is not in its place');
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const want = process.argv[2] ?? 'all', out = [];
  if (want === 'all' || want === 'units') out.push(['units', bootUnits()]);
  if (want === 'all' || want === 'session') out.push(['session', await bootSession()]);
  if (want === 'all' || want === 'controls') out.push(['controls', await bootControls()]);
  for (const [n, r] of out) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); for (const b of r.bad) console.log('  FAIL', b); }
  process.exit(out.some(([, r]) => r.bad.length || !r.checks) ? 1 : 0);
}
