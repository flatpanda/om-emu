#!/usr/bin/env node
// The debug UART (src/dev/uart.mjs, A-UARTFREE; docs/hle-gaps/4.6.md 4.6.33):
//   uartUnits     (no firmware) the device: the free count, a character taken for the core that writes it, a line given
//                 out at its LF without its CR, two cores' characters apart, a line without an LF, flush, and the
//                 refusals: the other registers, widths and directions, a value over a byte, the debugger's write
//   uartImage     (the blocks of E143, E146 and E147 that are unpacked) the firmware's character write is there once, with
//                 the two registers of the board's row
//   uartSession   (a default play session of the running model: E143, or OM_EMU_MODEL=E146 / E147) the cores' entry marks
//                 "2", "3" and "1!" among the kernel's prints and none of the four stand-ins they needed; dbg_init's three
//                 words; a print on CPU 1 through DBG_MESSAGE_CPU1 and CPU 0's DBG_OUT, out on CPU 0; the system error
//                 report on cores 1, 2 and 3: nothing at level 3, a "(W)" line at level 2, the line and the error
//                 record at level 1
//   uartNoRoom    the control: the free count 0 from the open on. The same print does not come out: no character is taken
//                 and CPU 0 is still in the character write's loop when the call's instructions are spent
//   node test/test_uart.mjs [--units]
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { DebugUart } from '../src/dev/uart.mjs';
import { createMachine } from '../src/machine.mjs';
import { FAMILIES } from '../src/fw/board.mjs';
import { BUS } from '../src/core/mem.mjs';

function tester() {
  const t = { checks: 0, bad: [] };
  t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); };
  return t;
}

export function uartUnits() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), u = m.devices.uart, said = [], lines = [];
  m.stderr = (s) => said.push(s);
  ok(u instanceof DebugUart && u.cfg.base === 0x98700000, 'the machine builds the UART on the E143 board');
  const refused = (f) => { const n = said.length; try { f(); return false; } catch (e) { return e === BUS && said.length === n + 1; } };
  let core = 0;
  u.m = { stderr: (s) => said.push(s), cores: { get cur() { return core; } } };
  u.onLine = (c, text) => lines.push([c, text]);
  const say = (c, text) => { core = c; for (const x of text) u.write(0x18, x.charCodeAt(0), 4, false); };
  ok(u.read(0x1c, 4, false) === 1, 'the free count reads 1');
  say(1, 'ab'); say(2, 'xy\r\n'); say(1, 'c\r\nd');
  ok(J(lines) === J([[2, 'xy\n'], [1, 'abc\n']]) && u.pending(1) === 'd' && u.pending(2) === '' && u.chars.join() === '0,6,4,0',
    `two cores' lines apart, each at its LF: ${J(lines)}, begun ${J(u.part)}, characters ${u.chars}`);
  ok(u.flush(1) === 'd' && u.flush(1) === '' && J(lines.at(-1)) === J([1, 'd']) && lines.length === 3, `flush gives out what has no LF, once: ${J(lines)}`);
  say(3, 'a\rb\n');
  ok(J(lines.at(-1)) === J([3, 'a\rb\n']), 'a CR inside a line stays');
  say(0, 'z'.repeat(1025));
  ok(lines.at(-1)[1].length === 1024 && u.pending(0) === 'z', 'a line without an LF is given out at 1024 characters');
  for (let i = 0; i < 300; i++) say(0, `${i}\n`);
  ok(u.lines.length === 256 && u.lines.at(-1)[1] === '299\n', `the last 256 lines are kept (${u.lines.length})`);
  u.room = 0;
  ok(u.read(0x1c, 4, false) === 0, 'room = 0 is what the free count reads');
  u.room = 1;
  const n = u.chars.join();
  ok([0x00, 0x04, 0x08, 0x0c, 0x10, 0x14, 0x18, 0x20, 0x28, 0x40].every((o) => refused(() => u.read(o, 4, false))), 'a read of another register is refused with a line');
  ok([0x00, 0x04, 0x08, 0x0c, 0x10, 0x14, 0x1c, 0x20, 0x28, 0x40].every((o) => refused(() => u.write(o, 1, 4, false))), 'a write of another register is refused with a line');
  ok(refused(() => u.read(0x1c, 1, false)) && refused(() => u.write(0x18, 65, 1, false)) && refused(() => u.write(0x18, 0x141, 4, false)), 'another width and a value over a byte are refused');
  let dbg = null;
  const before = said.length;
  try { u.write(0x18, 65, 4, true); } catch (e) { dbg = e; }
  ok(dbg === BUS && said.length === before && u.chars.join() === n, 'the debugger\'s write is refused without a line, and no character is taken');
  return t;
}

const BLOCKS = { E143: 'OLY_E_143_', E146: 'OLY_E_146_', E147: 'OLY_E_147_' };
// the character write's form: mov FREE,a0; mov (a0),d1; cmp 0,d1; bhi; nop x3; mov (a0),d1; cmp 0,d1; the loop's branch;
// extbu d0; mov d0,(SEND). null: the two addresses
const FORM = [0xFC, 0xDC, null, null, null, null, 0x74, 0xA5, 0x00, 0xC5, 0x0A, 0xCB, 0xCB, 0xCB, 0x74, 0xA5, 0x00, 0xC7, 0xFA, 0x14, 0xFC, 0x81, null, null, null, null];
export function uartImage() {
  const t = tester(), dir = new URL('../../unpacked/', import.meta.url).pathname;
  t.seen = [];
  for (const [model, head] of Object.entries(BLOCKS)) {
    const name = existsSync(dir + model) && readdirSync(dir + model).find((f) => f.startsWith(head) && f.includes('.blk00000000.'));
    if (!name) continue;
    const b = readFileSync(`${dir}${model}/${name}`), hits = [];
    for (let p = b.indexOf(Buffer.from([0xFC, 0xDC])); p >= 0; p = b.indexOf(Buffer.from([0xFC, 0xDC]), p + 1)) {
      if (FORM.every((x, i) => x === null || b[p + i] === x)) hits.push([b.readUInt32LE(p + 2), b.readUInt32LE(p + 22)]);
    }
    const c = FAMILIES.E143.uart;
    t.seen.push(model);
    t.ok(hits.length === 1 && hits[0][0] === c.base + c.free && hits[0][1] === c.base + c.send,
      `${model}: the character write ${JSON.stringify(hits.map((h) => h.map((x) => x.toString(16))))}, want one with the board's two registers`);
  }
  return t;
}

const le = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
async function open(fn) {
  process.env.OM_EMU_CARD = 'off';   // never the user's card
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const { stageZeroCalls } = await import('../src/fw/facts.mjs');
  const rom = loadImage();
  const env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim;
    const idle = (n) => { for (let i = 0; i < n; i++) { s.idle_slice(lab.lab_time() + 50e6); s.frame(); } };
    // fn(arg) on a core in task context: CREQ 0x50036120 from CPU 0, served by the core's CPUCALL task, as test_cpu1.mjs
    const creq = (core, at, arg) => lab.call(A(0x50036120), { d0: core, a0: at, a1: arg }, null, [0xF0, 0x38], 400000);
    // the code of a caller in the lab's scratch: add -4,sp; call 0x50002d55,[a2,a3],28; add 4,sp; rets (a0 the line)
    const printer = () => {
      const at = lab.alloc(new Uint8Array(16), 16);
      sim.write(at, Uint8Array.from([0xF8, 0xFE, 0xFC, 0xDD, ...le((runtime(A(0x50002D55)) - at - 3) | 0), 0x30, 0x1C, 0xF8, 0xFE, 0x04, 0xF0, 0xFC]));
      return at;
    };
    // the same for the report 0x50047313(d0 code, d1 level, then on the stack 2, 77 (the line), 78 (the last word))
    const reporter = (code, level) => {
      const at = lab.alloc(new Uint8Array(48), 16);
      const b = [0xF8, 0xFE, 0xF0, 0x80, 2, 0x42, 4, 0x80, 77, 0x42, 8, 0x80, 78, 0x42, 12, 0xFC, 0xCC, ...le(code), 0x85, level];
      b.push(0xDD, ...le((runtime(A(0x50047313)) - at - b.length) | 0), 0xF0, 0x70, 0xF8, 0xFE, 0x10, 0xF0, 0xFC);
      sim.write(at, Uint8Array.from(b));
      return at;
    };
    const line = (text) => { const b = new Uint8Array(128); for (let i = 0; i < text.length; i++) b[i] = text.charCodeAt(i); return lab.alloc(b); };
    const prints = () => lab.kernel.events.filter((e) => e[0] === 'print' && e[1] === 'uart').map((e) => [e[3], e[2]]);
    return await fn({ pl, s, lab, sim, idle, creq, printer, reporter, line, prints, uart: sim.m.devices.uart, facts: stageZeroCalls(rom) });
  } finally { pl.close_session(); }
}

const LINE = 'om-emu: a print on CPU 1\n';
export async function uartSession() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  try {
    await open(({ pl, s, sim, lab, idle, creq, printer, reporter, line, prints, uart, facts }) => {
      const used = pl.stand_ins_in_use(), g = facts.dbg_init, once = () => sim.read(g.guard, 1)[0];
      const gone = ['H-CPU1UART', 'H-CPU2UART', 'H-CPU3UART', 'H-DBGOUT'].filter((x) => used.includes(x));
      const marks = [['CPU 2', '2'], ['CPU 3', '3'], ['CPU 1', '1!']];
      ok(J(prints()) === J(marks) && uart.chars.join() === '0,2,1,1' && gone.length === 0 && used.includes('A-UARTFREE'),
        `the entry marks through the UART: ${J(prints())}, characters ${uart.chars}, still in use ${gone}, A-UARTFREE ${used.includes('A-UARTFREE')}`);
      ok(sim.u32(g.set) === 1 && sim.u32(g.exec) === 0 && once() === 0, `dbg_init ran: the setting ${sim.u32(g.set)}, the exec state ${sim.u32(g.exec)}, the once-only byte ${once()}`);
      idle(40);
      const quiet = prints().length;
      const r = creq(1, printer(), line(LINE));
      s.settle('test: a print on CPU 1'); idle(1);
      ok(quiet === 3 && (r.d0 | 0) === 0 && J(prints()) === J([...marks, ['CPU 0', LINE]]) && uart.chars.join() === `${LINE.length + 1},2,1,1`,
        `a print on CPU 1 comes out of CPU 0's DBG_OUT: ${J(prints())}, characters ${uart.chars}`);
      for (const [core, level] of [[1, 2], [2, 2], [3, 3], [3, 2], [3, 1]]) {
        const n = prints().length, c = creq(core, reporter(0x14010001, level), 0);
        s.settle('test: a report'); idle(2);
        const got = prints().slice(n), m = /^(\(W\))?lens L77 T([0-9A-F]{4}) IF 14010001 0000004E\n$/.exec(got[0]?.[1] ?? '');
        const st = s[`cpu${core}`].status();
        ok((c.d0 | 0) === 0 && !st.parked && once() === (level === 1 ? 1 : 0)
          && (level === 3 ? got.length === 0 : got.length === 1 && got[0][0] === `CPU ${core}` && m !== null && (m[1] !== undefined) === (level === 2) && ((parseInt(m[2], 16) >> 12) & 3) === core),
          `the report at level ${level} on core ${core}: ${J(got)}, the once-only byte ${once()}, parked ${st.parked}`);
      }
      ok(lab.kernel.events.filter((e) => e[0] === 'print' && e[1] === 'uart').length === 8, 'no other line came out');
    });
  } catch (e) { t.ok(false, `the session: ${e.message.slice(0, 800)}`); }
  return t;
}

export async function uartNoRoom() {
  const t = tester(), { ok } = t;
  try {
    await open(({ s, idle, creq, printer, line, prints, uart }) => {
      idle(4);
      const n = prints().length;
      uart.room = 0;
      let err = null;
      try { creq(1, printer(), line(LINE)); s.settle('test: a print on CPU 1'); idle(2); } catch (e) { err = e.message; }
      // the character write: 0x500003e4..0x500003fe on E143 and E146, 0x500003d3..0x500003ed on E147
      ok(prints().length === n && uart.chars.join() === '0,2,1,1' && /\(disasm 0x500003[def][0-9a-f]\)/.test(err ?? ''),
        `with no room the print does not come out: ${prints().length - n} lines, characters ${uart.chars}, CPU 0 ${err?.slice(0, 200) ?? 'went on'}`);
    });
  } catch (e) { t.ok(false, `the control: ${e.message.slice(0, 800)}`); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const parts = [['the debug UART\'s registers', uartUnits]];
  if (!process.argv.includes('--units')) parts.push(['the firmware\'s character write on the blocks', uartImage], [`the debug UART in a ${MODEL} session`, uartSession], [`the debug UART with no room (${MODEL})`, uartNoRoom]);
  let fail = 0;
  for (const [what, fn] of parts) {
    const r = await fn();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}${r.seen ? ` (${r.seen.join(', ')})` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    fail += r.bad.length;
  }
  process.exitCode = fail ? 1 : 0;
}
