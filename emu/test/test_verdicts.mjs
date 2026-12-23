// What a crash or a hang of the camera looks like in the lab (src/lab/verdicts.mjs; emu/FIDELITY-NOTES.md 8.4):
//   verdictUnits   (firmware-free) the callers' chain of a reset request on made-up code: a caller that branches to
//                  itself, one through a wrapper that only returns, one behind calls and a conditional branch; the
//                  controls: a caller that returns or jumps on names no branch to itself; the watchdog set's rule on a
//                  made-up image (one read, none and two refused, another mask not taken)
//   resetSession   (the process's body; run on E143, E144 and E118) the stock flow (S1, S2, MENU, PLAY, the power off
//                  and on again) asks for no reset; the firmware's set called with 0 and 10 runs on on the compact map
//                  and is kept in lab.watchdog_sets (E143's still ends at its unknown word); with 1 it ends with the
//                  verdict, and so does a caller of the firmware's own that gives 1 (the fact's callers, read here)
//   nmiSession     (the process's body; E143, E146 and E147, and any other) --cpu-faults report (src/lab/nmi.mjs): a
//                  function of the image poked with a word load, called with an odd address and with an unmapped one,
//                  and poked with an unknown opcode, fails with the firmware's own report: MISSA, MEM and UNIMP, the
//                  pc of the faulting instruction, a register; the S1 press after them goes on. A body whose
//                  reporter has no class names (NO_CLASS) prints the rest. The controls: another class bit given
//                  prints that class; without the mode's function the error is the lab's own alone
//   node emu/test/test_verdicts.mjs [units|reset|nmi]
import { fileURLToPath } from 'node:url';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const hx = (v) => `0x${(v >>> 0).toString(16)}`;
const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
// call (d16,pc) with a frame, from offset o to offset to
const call = (o, to, size) => [0xcd, (to - o) & 0xff, ((to - o) >> 8) & 0xff, 0, size];

export async function verdictUnits() {
  const { resetCallers } = await import('../src/lab/verdicts.mjs');
  const { scpuWatchdog } = await import('../src/fw/facts.mjs');
  const t = tester(), { ok } = t;
  const BASE = 0x60021020, SET = 0x400, WRAP = 0x300;
  const at = (img, o, bytes) => img.set(bytes, o);
  // the chain from a set entered by the call at `site` whose own caller's return address sits where the frames say
  const chain = (img, site, size, stack = {}) => resetCallers(img, BASE, { mdr: BASE + site + 5, sp: 0x1000 }, (a) => { if (stack[a] === undefined) throw new Error(`read ${hx(a)}`); return stack[a]; });
  const img = new Uint8Array(0x800);
  at(img, 0x100, [...call(0x100, SET, 16), 0xca, 0x00]);                                  // the call, then bra self
  const direct = chain(img, 0x100, 16);
  ok(direct.calls.join() === String(BASE + 0x100) && direct.spin === BASE + 0x105, `a caller that branches to itself: ${JSON.stringify(direct)}`);
  at(img, WRAP, [...call(WRAP, SET, 16), 0x00, 0xdf, 0x00, 0x04]);                        // a wrapper: clr d0; ret [],4
  at(img, 0x200, [...call(0x200, WRAP, 4), 0xca, 0x00]);
  const through = chain(img, WRAP, 16, { [0x1000 + 16 + 4]: BASE + 0x205 });
  ok(through.calls.join() === [BASE + WRAP, BASE + 0x200].join() && through.spin === BASE + 0x205, `a caller through a wrapper: ${JSON.stringify(through)}`);
  // calls, a conditional branch and then the branch to itself (the NMI reporter's shape)
  at(img, 0x500, [...call(0x500, SET, 16), ...call(0x505, 0x100, 8), 0xa0, 0x00, 0xc8, 0x05, 0x80, 0x01, 0xca, 0x00]);
  ok(chain(img, 0x500, 16).spin === BASE + 0x510, `a caller that prints first: ${JSON.stringify(chain(img, 0x500, 16))}`);
  // the controls
  at(img, 0x600, [...call(0x600, SET, 16), 0xca, 0x10]);
  ok(chain(img, 0x600, 16).spin === null, 'control: a jump elsewhere is not a branch to itself');
  at(img, 0x700, [...call(0x700, WRAP, 4), 0x00, 0xdf, 0x00, 0x04]);
  const kick = chain(img, WRAP, 16, { [0x1014]: BASE + 0x705, [0x101c]: 0xa2100007 });
  ok(kick.spin === null && kick.calls.length === 2, `control: callers that return: ${JSON.stringify(kick)}`);
  ok(resetCallers(img, BASE, { mdr: 0xa2100007, sp: 0x1000 }, () => 0).calls.length === 0, 'a call from outside the image names no caller');

  // the rule: E144's form behind a ret, called once
  const wdt = (mask = 0xffffffc0) => [0xfc, 0xdc, ...le(0x98e000a4), 0x74, 0xa5, 0x00, 0xc8, 0x07, 0xdb, 0x74, 0xa5, 0x00, 0xd9, 0xfc, 0xdd, ...le(0x98e0008c), 0x75, 0x14, 0xfc, 0xe1, ...le(mask),
    0xf8, 0xe0, 0x3f, 0xf2, 0x11, 0x65, 0xfc, 0xcc, ...le(0x20041001), 0x60, 0xde, 0x00, 0x00];
  const image = (...sets) => { const b = new Uint8Array(0x400).fill(0xcb); sets.forEach(([o, bytes]) => { at(b, o - 3, [0xdf, 0x00, 0x00]); at(b, o, bytes); at(b, 0x300 + o / 16, call(0x300 + o / 16, o, 0)); }); return b; };
  const rule = (b) => { try { return scpuWatchdog(b); } catch (e) { return e.message; } };
  const one = rule(image([0x100, wdt()]));
  ok(one.set === 0x50000100 && one.word === 0x98e0008c && !('inline' in one), `the rule on one set: ${JSON.stringify(one)}`);
  ok(/0 sets of the sub-CPU's watchdog/.test(rule(image([0x100, wdt(0xffffff00)]))), 'control: another mask is not the watchdog\'s');
  ok(/2 sets of the sub-CPU's watchdog/.test(rule(image([0x100, wdt()], [0x200, wdt()]))), 'control: two sets are refused');
  return t;
}

export async function resetSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL, IMAGE_BASE, fact } = await import('../src/fw/model.mjs');
  const { WATCHDOG_E143, callAt } = await import('../src/fw/facts.mjs');
  const w = fact('scpu.watchdog', WATCHDOG_E143), compact = (w.word & 0xff) === 0x8c;
  const VERDICT = /the firmware asked for a reset of the camera: it set the sub-CPU's watchdog to 1 s/;
  const s = await openSession({ model: MODEL, goOn: true });
  const sets = () => s.player.session.lab.watchdog_sets;
  for (const tok of ['wait:1000', 's1', 's2', 'wait:1500', 'menu', 'menu', 'play', 'play', 'power:off', 'restart', 'wait:1000', 's1']) {
    const n = tok === 'restart' ? 0 : sets()?.length, r = s.step(tok);
    ok(r.ok && !VERDICT.test(r.error ?? ''), `${MODEL} stock ${tok}: ${r.error ?? 'ok'}`);
    if (s.player.session) ok(sets().length === (n ?? 0), `${MODEL} stock ${tok}: the watchdog set ${JSON.stringify(sets())}`);
  }
  for (const n of [0, 10]) {
    const r = s.step(`call:${hx(w.set)}:d0=${n}`);
    if (compact) ok(r.ok && sets().at(-1)?.n === n, `${MODEL}: the set with ${n} runs on: ${r.error ?? JSON.stringify(sets().at(-1))}`);
    else ok(!r.ok && !/asked for a reset/.test(r.error), `${MODEL}: the set with ${n} is no reset request (its word is unknown): ${r.error}`);
  }
  const r = s.step(`call:${hx(w.set)}:d0=1`);
  ok(!r.ok && VERDICT.test(r.error) && /for a call of the lab's/.test(r.error), `${MODEL}: the set with 1: ${r.error ?? 'ok'}`);
  // the firmware's own callers that give 1 (`mov 1,d0; call; bra self`), of the set and of its wrapper (`exthu d0; call
  // set; clr d0; ret [],4`), entered at the mov: the verdict names the call and the branch to itself
  const img = s.player.session.lab.image, D = 0x50000000, set = w.set - D, calls = [];
  for (let o = 2; o + 9 < img.length; o++) { const c = callAt(img, o); if (c) calls.push({ o, ...c }); }
  const wrap = calls.filter((c) => c.to === set && img[c.o - 1] === 0x1c && [0x00, 0xdf, 0x00, 0x04].every((x, k) => img[c.o + c.len + k] === x)).map((c) => c.o - 1);
  const own = calls.filter((c) => (c.to === set || wrap.includes(c.to)) && img[c.o - 2] === 0x80 && img[c.o - 1] === 1 && img[c.o + c.len] === 0xca && img[c.o + c.len + 1] === 0);
  ok(wrap.length > 0 && own.length > 1, `${MODEL}: ${own.length} callers that give 1 and branch to themselves, the wrapper at ${wrap.map((o) => hx(D + o))}`);
  for (const c of own) {
    const f = s.step(`call:${hx(D + c.o - 2)}:frame=0/4`), dis = (o) => `\\(disasm ${hx(D + o)}\\)`;
    ok(!f.ok && VERDICT.test(f.error) && new RegExp(`${dis(c.o)}, and waits for it at \\S+ ${dis(c.o + c.len)}`).test(f.error), `${MODEL}: the caller at ${hx(D + c.o)}: ${f.error ?? 'ok'}`);
  }
  s.close();
  return t;
}

// the bodies whose NMI reporter names only the kind of NMI, not a system error's class (no "MISSA_ERROR" in the image, X)
const NO_CLASS = ['E130', 'E129', 'E132', 'E118', 'E122', 'E120'];
export async function nmiSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { callAt } = await import('../src/fw/facts.mjs');
  const { nmiReport } = await import('../src/lab/nmi.mjs');
  const s = await openSession({ model: MODEL, goOn: true, cpuFaults: 'report' });
  ok(s.first.ok && s.player.stand_ins_in_use().includes('S-NMIREPORT') && s.player.stand_ins_in_use().includes('A-NMIPC'), `${MODEL}: the start: ${s.first.error ?? 'ok'}`);
  const lab = s.player.session.lab, img = lab.image, named = !NO_CLASS.includes(MODEL);
  ok(named === (Buffer.from(img.buffer, img.byteOffset, img.length).indexOf('MISSA_ERROR') >= 0), `${MODEL}: the class names in the image: listed ${named}`);
  // the function poked: the first one called that no hook of the lab's answers
  let to = null;
  for (let o = 0x8000; to === null; o++) { const c = callAt(img, o); if (c && c.to > 0x8000 && c.to < img.length && ![0, 1, 2, 3].some((k) => lab.hooks.has(IMAGE_BASE + c.to + k))) to = c.to; }
  const rt = IMAGE_BASE + to, was = Buffer.from(img.subarray(to, to + 4)).toString('hex'), LOAD = '70f0fcff', UNKNOWN = 'f234ffff', MARK = 0x12345678;
  const run = (code, a0) => { s.step(`write:${hx(rt)}=${code}`); const r = s.step(`call:${hx(0x50000000 + to)}:frame=0/4,a0=${hx(a0)},d1=${hx(MARK)}`); s.step(`write:${hx(rt)}=${was}`); return r; };
  const field = (e, name) => new RegExp(`\\[${name}\\]\\s+([0-9A-F]{8})`).exec(e)?.[1];
  // D1, and not A0: E137's slot loads its handler's address into a0 before the handler saves it (D, 0x5000efe8); the
  // E118 family's handler saves and prints no data or address register
  const regs = Buffer.from(img.buffer, img.byteOffset, img.length).indexOf('[D1]') >= 0;
  const said = (r, name) => {
    const e = r.error ?? '', others = ['MISSA', 'UNIMP', 'MEM', 'UNIMPEX'].filter((x) => x !== name && e.includes(`${x}_ERROR`));
    ok(!r.ok && /fault=[123]: /.test(e) && /the firmware's NMI report \(--cpu-faults report\):\n/.test(e) && e.includes('FATAL_SYSTEM_ERROR') && (named ? e.includes(`]${name}_ERROR`) : !e.includes(`${name}_ERROR`)) && !others.length,
      `${MODEL} ${name}: ${e.slice(-900) || 'ok'}`);
    ok(parseInt(field(e, 'PC'), 16) === rt && (regs ? parseInt(field(e, 'D1'), 16) === MARK : field(e, 'D1') === undefined), `${MODEL} ${name}: the pc ${field(e, 'PC')}, d1 ${field(e, 'D1')}, want ${hx(rt)}, ${regs ? hx(MARK) : 'none'}`);
  };
  const ODD = IMAGE_BASE + 1, UNMAPPED = 0xe0000000;
  said(run(LOAD, ODD), 'MISSA');
  said(run(LOAD, UNMAPPED), 'MEM');
  said(run(UNKNOWN, 4), 'UNIMP');
  const keep = lab.fault_report;
  lab.fault_report = (r) => nmiReport(lab, r, 32);
  const other = run(LOAD, ODD);
  ok(!other.ok && !other.error.includes('MISSA_ERROR') && other.error.includes('MEM_ERROR') === named, `${MODEL} control: a misaligned load with the class bit of MEM: ${other.error?.slice(-200)}`);
  lab.fault_report = null;
  const plain = run(LOAD, ODD);
  ok(!plain.ok && !/NMI|SYS WANA/.test(plain.error) && /: fault 3 at pc /.test(plain.error), `${MODEL} control: without the mode: ${plain.error}`);
  lab.fault_report = keep;
  const after = s.step('s1');
  ok(after.ok, `${MODEL}: S1 after the reports: ${after.error ?? 'ok'}`);
  const sum = s.close();
  ok(sum.cpu_faults?.mode === 'report', `${MODEL}: the summary's mode ${sum.cpu_faults?.mode}`);
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all', parts = { units: verdictUnits, reset: resetSession, nmi: nmiSession };
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    if (!parts[k]) { console.error(`test_verdicts.mjs: ${k}: not ${Object.keys(parts).join(' or ')}`); process.exit(2); }
    const r = await parts[k]();
    console.log(`verdicts ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
