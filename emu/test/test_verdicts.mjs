// What a crash or a hang of the camera looks like in the lab (src/lab/verdicts.mjs; emu/FIDELITY-NOTES.md 8.4):
//   verdictUnits   (firmware-free) the callers' chain of a reset request on made-up code: a caller that branches to
//                  itself, one through a wrapper that only returns, one behind calls and a conditional branch; the
//                  controls: a caller that returns or jumps on names no branch to itself; the watchdog set's rule on a
//                  made-up image (one read, none and two refused, another mask not taken)
//   resetSession   (the process's body; run on E143, E144 and E118) the stock flow (S1, S2, MENU, PLAY, the power off
//                  and on again) asks for no reset; the firmware's set called with 0 and 10 runs on where the board
//                  gives the watchdog's word (the compact map, and E143, E146 and E147, board scpu.watchdog) and is kept
//                  in lab.watchdog_sets (elsewhere it ends at the unknown word); with 1 it ends with the
//                  verdict, and so does a caller of the firmware's own that gives 1 (the fact's callers, read here)
//   restartSession (the process's body; run on E143, E144 and E148) onReset 'restart': the same request starts the camera
//                  again within its step, with the card file, the nvram file's settings and the dial's position kept and
//                  the USB cable out, and it works on; twice; the controls: a setting not saved before is the old one,
//                  a lab error that is no reset still fails, and without the option the step fails
//   nmiSession     (the process's body; E143, E146 and E147, and any other) --cpu-faults report (src/lab/nmi.mjs): a
//                  function of the image poked with a word load, called with an odd address and with an unmapped one,
//                  and poked with an unknown opcode, fails with the firmware's own report: MISSA, MEM and UNIMP, the
//                  pc of the faulting instruction, a register; the S1 press after them goes on. A body whose
//                  reporter has no class names (NO_CLASS) prints the rest. The controls: another class bit given
//                  prints that class; without the mode's function the error is the lab's own alone
//   coreSession    (the process's body; E143, E146 and E147, the bodies with native second cores) the same two ends on
//                  cores 1 to 3, each run there by the kernel's cross-core call 0x50036120 and the machine put back: a
//                  caller of the firmware's own that gives the watchdog 1, the set's wrapper with 1, and a function poked
//                  with an unknown opcode, a misaligned and an unmapped load: each named with the core's number, the
//                  call it came by and the text or the class CPU 0's has. The stock flow parks no core and keeps no set.
//                  The controls: the wrapper with 10 is no reset request (kept with the core's number); a function that
//                  returns says nothing
//   waitUnits      (firmware-free) the camera application's watch (src/lab/appwait.mjs) on made-up control blocks: a
//                  task's own wait learned and replaced by a shallower one, another endless wait reported at the bound
//                  with its object and since when, and not before it; the controls: a timed wait, a wait that ended
//                  between, another object, the own object waited for deeper in the stack; the stack's return addresses
//   blockedSession (the process's body; E143, E140 and E144) with the answer one of the application's tasks waits for
//                  withheld (withholdAnswers, made here and kept: it does not lean on a defect of the lab's that a
//                  repair would end) P, INFO, P and S1 end ok:false, naming the task, what it waits for and the return
//                  addresses: at the run's end, and in the step that passes the bound; the control: the same steps
//                  with every answer pass, and no wait of the application's comes to a tenth of the bound
//   The control block's words (D, E143): the block routine 0x50013713 writes the object's +2 (the kind: 4 semaphore
//   0x50016875, 8 flag 0x50016add, 0x100 and 0x200 data queue send and receive 0x50016713, 0x500163c1) to +0x0e, its +0
//   (the id) to +0x12 and WAI to +0x0c; a timed wait keeps its ticks at +0x24 (0x50016831), which the wake-up clears
//   (0x50013785); the kinds 0x40 and 0x80 are ITRON's message box and mutex (X, D 0x50011407)
//   node emu/test/test_verdicts.mjs [units|reset|restart|nmi|core|wait|blocked]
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
  const kick = chain(img, WRAP, 16, { [0x1014]: BASE + 0x705, [0x1018]: 0xa2100007 });
  ok(kick.spin === null && kick.calls.length === 2, `control: callers that return: ${JSON.stringify(kick)}`);
  // three callers up: the second wrapper's return address is at the SP the first one's return leaves, + its own ret's bytes
  // (frames 16, 8 and 4, returns of 4 and 12: no wrong sum meets another word)
  at(img, 0x720, [...call(0x720, WRAP, 8), 0x00, 0xdf, 0x00, 0x0c]);
  at(img, 0x740, [...call(0x740, 0x720, 4), 0xca, 0x00]);
  const third = chain(img, WRAP, 16, { [0x1014]: BASE + 0x725, [0x1020]: BASE + 0x745 });
  ok(third.calls.join() === [BASE + WRAP, BASE + 0x720, BASE + 0x740].join() && third.spin === BASE + 0x745, `a caller through two wrappers: ${JSON.stringify(third)}`);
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

export async function waitUnits() {
  const { AppWait, BOUND_NS, blockedText, stackReturns } = await import('../src/lab/appwait.mjs');
  const { IMAGE_BASE } = await import('../src/fw/model.mjs');
  const t = tester(), { ok } = t;
  const mem = new Uint8Array(0x200), v = new DataView(mem.buffer);
  let now = 0;
  const put = (id, { state = 4, kind, obj, sp, ticks = 0 }) => { const p = id * 0x40; v.setUint16(p + 12, state, true); v.setUint16(p + 14, kind, true); v.setUint16(p + 18, obj, true); v.setUint32(p + 24, sp, true); v.setUint32(p + 36, ticks, true); };
  const make = () => { now = 0; return new AppWait({ tasks: [{ id: 1, name: 'one' }, { id: 2, name: 'two' }], tcb: (id) => id * 0x40, read: (a, n) => mem.slice(a, a + n), now: () => now, chain: (sp) => [sp] }); };
  const OWN = { kind: 0x40, obj: 3, sp: 0x900 }, DEEP = { kind: 0x200, obj: 0x5d, sp: 0x700 };
  const at = (w, ns) => { now = ns; w.look(); };
  put(1, OWN); put(2, { ...OWN, obj: 4 });
  let w = make();
  at(w, 0); at(w, 2 * BOUND_NS);
  ok(w.blocked() === null && w.pending() === null, 'the own wait, however long, is none');
  put(2, DEEP); at(w, 2 * BOUND_NS + 5);
  ok(w.pending()?.task === 2 && w.blocked() === null, `another endless wait is pending, not yet reported: ${JSON.stringify(w.pending())}`);
  now += BOUND_NS - 1;
  ok(w.blocked() === null, 'one ns before the bound');
  now += 1;
  const b = w.blocked();
  ok(b?.task === 2 && b.name === 'two' && b.on === 'data queue 0x5d' && b.own === 'message box 0x4' && b.since_ns === 2 * BOUND_NS + 5 && b.for_ns === BOUND_NS && b.return_addresses.join() === '0x00000700', `at the bound: ${JSON.stringify(b)}`);
  ok(/two \(task 2\) has waited for the data queue 0x5d without a timeout for 5\.0 s/.test(blockedText(b)), `its text: ${blockedText(b)}`);
  // the controls
  const run = (steps) => { w = make(); put(1, OWN); put(2, OWN); at(w, 0); let k = 0; for (const [ns, x] of steps) { put(2, x); at(w, ns); k++; } return w.blocked(); };
  const B = BOUND_NS;
  ok(run([[1, DEEP], [B + 1, DEEP]]) !== null, 'the controls\' base case is reported');
  ok(run([[1, { ...DEEP, ticks: 9 }], [B + 1, { ...DEEP, ticks: 1 }]]) === null, 'control: a timed wait');
  ok(run([[1, DEEP], [B / 2, OWN], [B + 1, DEEP]]) === null, 'control: back in its own wait between');
  ok(run([[1, DEEP], [B / 2, { ...DEEP, state: 2 }], [B + 1, DEEP]]) === null, 'control: ready between');
  ok(run([[1, DEEP], [B / 2, { ...DEEP, obj: 0x5e }], [B + 1, { ...DEEP, obj: 0x5e }]]) === null, 'control: another object since');
  ok(run([[1, { ...OWN, sp: 0x600 }], [B + 1, { ...OWN, sp: 0x600 }]]) === null, 'control: its own object from deeper in the stack');
  // started in the middle of some work: the wait learned first gives way to the shallower one
  w = make(); put(1, OWN); put(2, DEEP); at(w, 0); put(2, OWN); at(w, 1); at(w, 2 * B);
  ok(w.blocked() === null && w.tasks[1].own.id === 3, 'a deep wait learned first is replaced by the loop\'s');
  put(2, DEEP); at(w, 2 * B + 1); at(w, 3 * B + 1);
  ok(w.blocked()?.on === 'data queue 0x5d', 'and is then a wait for something else');
  // the camera asleep (S-STANDBY): no wait counts, and one that goes on after the wake counts from there
  let asleep = true;
  w = make(); w.asleep = () => asleep; put(1, OWN); put(2, OWN); asleep = false; at(w, 0); put(2, DEEP); asleep = true; at(w, 1); at(w, 3 * B);
  ok(w.blocked() === null && w.pending() === null, 'asleep, however long, is none');
  asleep = false; at(w, 3 * B + 1); at(w, 4 * B);
  ok(w.blocked() === null, 'awake again: counted from the wake');
  at(w, 4 * B + 1);
  ok(w.blocked()?.task === 2, 'and reported at the bound from there');
  // the stack's words that follow a CALL of the image
  const img = new Uint8Array(0x400); img.set(call(0x100, 0x200, 8), 0x100); img.set(call(0x140, 0x200, 8), 0x140);
  const words = [7, IMAGE_BASE + 0x145, 0x12345678, IMAGE_BASE + 0x146, IMAGE_BASE + 0x105];
  ok(stackReturns(img, words).map(hx).join() === '0x50000145,0x50000105', `the return addresses: ${stackReturns(img, words).map(hx)}`);
  ok(stackReturns(img, words, [[IMAGE_BASE + 0x140, IMAGE_BASE + 0x150]]).map(hx).join() === '0x50000105', 'the kernel\'s own left out');
  return t;
}

export async function resetSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL, IMAGE_BASE, fact } = await import('../src/fw/model.mjs');
  const { WATCHDOG_E143, callAt } = await import('../src/fw/facts.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const w = fact('scpu.watchdog', WATCHDOG_E143), known = (w.word & 0xff) === 0x8c || !!BOARD.scpu.watchdog;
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
    if (known) ok(r.ok && sets().at(-1)?.n === n, `${MODEL}: the set with ${n} runs on: ${r.error ?? JSON.stringify(sets().at(-1))}`);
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

// The power-off the firmware starts itself (E144, E148): the factory reset posts the application a job (E148 0x50879b55)
// whose callback (0x50879a28) calls startShutDown(1, 9, 0). Read by the callback's shape, `mov 1,d0; mov 9,d1; mov
// 0,a0; call`, and by the job's load of its address. As it is, the camera stays off; with the reason poked to 11, the
// one of a restart, the power-off leaves an alarm of 1 s running and the session starts the camera again
async function ownPowerOff(s, step, ok) {
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const img = Buffer.from(s.player.session.lab.image), at = img.indexOf(Buffer.from('f8fefc800185099000cd', 'hex')), rt = IMAGE_BASE + at;
  const load = img.indexOf(Buffer.from([0xfc, 0xdd, ...le(rt)])), post = `call:${hx(0x50000000 + load - 0x1c)}`;
  ok(at > 0 && load > 0 && img[load - 0x1c] === 0x80 && img[load - 0x1b] === 28, `${MODEL}: the factory reset's power-off job: ${hx(at)}, ${hx(load)}`);
  step(post);
  const off = step('wait:4000');
  ok(off.phase === 'off' && off.supply_cut?.why === "the firmware's own power-off" && off.supply_cut.alarm_s === undefined && !off.reset, `${MODEL}: the factory reset's power-off: ${off.phase} ${JSON.stringify(off.supply_cut)}`);
  step('restart');
  // the same between inputs, in the live player's idle slices: off, no error, the log says when, and the power-on starts
  // from the controls' positions
  step('switch:mode_dial+1');
  step(post);
  const pl = s.player, at0 = pl.session.positions(), end = Date.now() + 60000;
  pl.idle = 'wall'; pl.anchor();
  while (pl.session && Date.now() < end) pl.tick();
  pl.idle = 'off';
  const last = pl.log.at(-1);
  ok(pl.phase === 'off' && pl.error === null && last.input.what === 'supply cut' && last.lab_ns > 0, `${MODEL}: the power-off in an idle slice: ${pl.phase} ${JSON.stringify([last.input, last.lab_ns])} ${pl.error?.message}`);
  step('restart');
  ok(at0.mode_dial > 0 && s.player.session.mode_index === at0.mode_dial, `${MODEL}: the mode dial after it ${s.player.session.mode_index}, before ${JSON.stringify(at0)}`);
  step(`write:${hx(rt + 6)}=0b`);
  step(post);
  const on = step('wait:4000');
  ok(on.phase === 'running' && on.supply_cut?.alarm_s === 1 && on.reset?.seconds === 1 && /start alarm/.test(on.reset.from), `${MODEL}: the power-off with a restart: ${on.phase} ${JSON.stringify(on.supply_cut)} ${JSON.stringify(on.reset)}`);
  step('menu');
}
export async function restartSession() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { openSession } = await import('../host/session.mjs');
  const { MODEL, MODEL_INFO, fact } = await import('../src/fw/model.mjs');
  const { WATCHDOG_E143 } = await import('../src/fw/facts.mjs');
  const { usbRefusal } = await import('../src/lab/play.mjs');
  const ask = `call:${hx(fact('scpu.watchdog', WATCHDOG_E143).set)}:d0=1`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-reset-'));
  try {
    const o = { model: MODEL, card: path.join(dir, 'card.img'), nvram: path.join(dir, 'nvram.json') };
    const s = await openSession({ ...o, onReset: 'restart' });
    const step = (tok) => { const r = s.step(tok); ok(r.ok, `${MODEL} ${tok}: ${r.error ?? 'ok'}`); return r; };
    ok(s.first.ok, `${MODEL}: the start: ${s.first.error ?? 'ok'}`);
    const sleep = () => step('setting:MODE_SLEEP').setting?.value, usb = usbRefusal() === null;
    const was = sleep(), saved = was === 180 ? 300 : 180;
    step(`SET:MODE_SLEEP=${saved}`);                         // saved by the lever's off
    step('power:off');
    step('restart');
    ok(sleep() === saved, `${MODEL}: the setting the power-off saved`);
    const card = step('card-ls').card;
    step('switch:mode_dial+1');
    const at = s.player.session.positions();
    step(`SET:MODE_SLEEP=${was}`);                           // not saved
    if (usb) step('usb:plug');
    for (const k of [1, 2]) {
      // the second in the lab's own tick, as the firmware's tasks ask for it: the Player ends the session there
      if (k === 2) { const p = s.player.session, set = fact('scpu.watchdog', WATCHDOG_E143).set; p.idle_slice = () => p.lab.call(set, { d0: 1 }); }
      const r = step(k === 1 ? ask : 'wait:500');
      ok(r.reset?.seconds === 1 && r.reset.usb === (!usb ? null : k === 1 ? 'in' : 'out') && r.reset.session === 2 + k && r.phase === 'running', `${MODEL}: reset ${k}: ${JSON.stringify(r.reset)} ${r.phase}`);
      ok(JSON.stringify(r.carried) === JSON.stringify(at) && s.player.session.mode_index === at.mode_dial, `${MODEL}: the controls ${JSON.stringify(r.carried)}, before ${JSON.stringify(at)}`);
      ok(sleep() === saved, `${MODEL}: the saved setting after reset ${k}`);
      ok(JSON.stringify(step('card-ls').card) === JSON.stringify(card), `${MODEL}: the card's files after reset ${k}`);
      if (usb) ok(!s.player.session.usb_cable_in(), `${MODEL}: the cable is out after reset ${k}`);
    }
    step('menu');
    if (MODEL_INFO.power_to_cut) await ownPowerOff(s, step, ok);
    // in a card-put: step: passed, with the new session, and no files put said
    fs.writeFileSync(path.join(dir, 'a.txt'), 'a');
    { const p = s.player.session, set = fact('scpu.watchdog', WATCHDOG_E143).set; p.idle_slice = () => p.lab.call(set, { d0: 1 }); }
    const put = step(`card-put:A.TXT=${path.join(dir, 'a.txt')}`), again = step(`card-put:B.TXT=${path.join(dir, 'a.txt')}`);
    ok(put.reset?.seconds === 1 && !('put' in put) && again.put?.length === 1, `${MODEL}: a reset in a card-put: ${JSON.stringify(put)}; control: the next one ${JSON.stringify(again.put)}`);
    const bad = s.step('call:0xe0000000');
    ok(!bad.ok && !bad.reset, `${MODEL} control: a call outside the memory is no reset: ${bad.error}`);
    const sum = s.close();
    ok(sum.resets.length === (MODEL_INFO.power_to_cut ? 4 : 3) && sum.stand_ins.includes('A-RESET-1'), `${MODEL}: the summary: ${JSON.stringify(sum.resets)}`);
    const c = await openSession(o), r = c.step(ask);
    ok(!r.ok && !r.reset && /asked for a reset/.test(r.error), `${MODEL} control: the default fails: ${r.error ?? 'ok'}`);
    c.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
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

// the faults a core meets in a poked function: [the trap's reason, the offset of the instruction, the code]
const CORE_FAULTS = { UNIMP: [1, 0, [0xf2, 0x34, 0xff, 0xff]], MEM: [2, 6, [0xfc, 0xdc, ...le(0xe0000000), 0x70]], MISSA: [3, 6, [0xfc, 0xdc, ...le(0x60000001), 0x70]] };
export async function coreSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { A, MODEL, IMAGE_BASE, fact } = await import('../src/fw/model.mjs');
  const { WATCHDOG_E143, callAt } = await import('../src/fw/facts.mjs');
  const w = fact('scpu.watchdog', WATCHDOG_E143), CREQ = A(0x50036120), D = 0x50000000;
  const s = await openSession({ model: MODEL, goOn: true }), lab = s.player.session.lab, img = lab.image, m = lab.sim.m, cores = m.cores;
  if (!cores || [1, 2, 3].some((n) => !cores.state(n).started)) { ok(false, `${MODEL}: cores 1 to 3 are not native`); s.close(); return t; }
  for (const tok of ['wait:1000', 's1', 's2', 'wait:1500', 'menu', 'menu', 'play', 'play']) {
    const r = s.step(tok);
    ok(r.ok && !lab.watchdog_sets.length && [1, 2, 3].every((n) => cores.state(n).parked === null), `${MODEL} stock ${tok}: ${r.error ?? 'ok'}, sets ${JSON.stringify(lab.watchdog_sets)}`);
  }
  const calls = [];
  for (let o = 2; o + 9 < img.length; o++) { const c = callAt(img, o); if (c) calls.push({ o, ...c }); }
  const wrap = calls.find((c) => c.to === w.set - D && img[c.o - 1] === 0x1c && [0x00, 0xdf, 0x00, 0x04].every((x, k) => img[c.o + c.len + k] === x));
  const own = calls.find((c) => [w.set - D, wrap?.o - 1].includes(c.to) && img[c.o - 2] === 0x80 && img[c.o - 1] === 1 && img[c.o + c.len] === 0xca && img[c.o + c.len + 1] === 0);
  const free = calls.find((c) => c.to > 0x8000 && c.to < img.length && ![...Array(8).keys()].some((k) => lab.hooks.has(IMAGE_BASE + c.to + k)))?.to;
  if (!wrap || !own || !free) { ok(false, `${MODEL}: the wrapper ${wrap?.o}, a caller that gives 1 ${own?.o}, a function to poke ${free}`); s.close(); return t; }
  const dis = (o) => `\\(disasm ${hx(D + o)}\\)`, snap = m.snapshot();
  // mov n,d0; jmp the wrapper
  const give = (n) => [0x80, n, 0xdc, ...le(wrap.o - 1 - (free + 2))];
  // core runs fn, poked with code if given, through CREQ, from CPU 0 (the kernel's cross-core call: CPUCALL_CPUn calls it), alone until it
  // sleeps or parks; then what it says, and the machine is put back
  const on = (core, fn, code = null) => {
    lab.watchdog_sets.length = 0;
    if (code) lab.sim.write(IMAGE_BASE + fn, Uint8Array.from(code));
    lab.call(CREQ, { d0: core, a0: IMAGE_BASE + fn, a1: 0 }, null, [0xf0, 0x38], 200000);
    let r = null;
    for (let k = 0; k < 200 && (r === null || r.kind === 'limit'); k++) r = cores.turn(2000, core);
    const out = { said: cores.state(core).parked ?? '', sets: lab.watchdog_sets.slice() };
    m.restore(snap);
    return out;
  };
  for (const core of [1, 2, 3]) {
    const a = on(core, own.o - 2);
    ok(new RegExp(`^core ${core}: the firmware asked for a reset of the camera: it set the sub-CPU's watchdog to 1 s from .*${dis(own.o)}, and waits for it at \\S+ ${dis(own.o + own.len)}`).test(a.said) && !a.sets.length, `${MODEL} core ${core}, a caller that gives 1: ${a.said || 'nothing said'}`);
    const b = on(core, free, give(1));
    ok(new RegExp(`^core ${core}: the firmware asked for a reset of the camera: it set the sub-CPU's watchdog to 1 s from \\S+ ${dis(wrap.o)} `).test(b.said), `${MODEL} core ${core}, the wrapper with 1: ${b.said || 'nothing said'}`);
    const c = on(core, free, give(10));
    ok(c.sets.length === 1 && c.sets[0].n === 10 && c.sets[0].core === core && c.sets[0].calls.join() === String(IMAGE_BASE + wrap.o) && !/asked for a reset/.test(c.said), `${MODEL} core ${core}, control: the wrapper with 10: ${JSON.stringify(c.sets)}, ${c.said}`);
    for (const [name, [reason, at, code]] of Object.entries(CORE_FAULTS)) {
      const f = on(core, free, code), pc = hx(IMAGE_BASE + free + at);
      ok(new RegExp(`^core ${core} fault ${reason} at ${pc} address 0x[0-9a-f]{8} \\(${name}, task 0x${core}[0-9a-f]{3}, its last call at 0x[0-9a-f]{8} \\(disasm 0x5003[0-9a-f]{4}\\)\\): stopped at ${pc} ${dis(free + at)} fault=${reason}: om-emu: cpu${core} MN10300 trap reason=${reason} pc=${pc} `).test(f.said), `${MODEL} core ${core} ${name}: ${f.said || 'nothing said'}`);
    }
    const idle = on(core, free, [0xdf, 0x00, 0x00]);
    ok(idle.said === '' && !idle.sets.length, `${MODEL} core ${core}, control: a function that returns: ${idle.said}`);
  }
  // and the step that meets it fails with that text, under the core's own option
  s.step(`call:${hx(CREQ)}:frame=0xf0/0x38,d0=3,a0=${hx(IMAGE_BASE + own.o - 2)},a1=0`);
  const r = s.step('wait:200');
  ok(!r.ok && /--cpu3 native: core 3: the firmware asked for a reset of the camera: /.test(r.error), `${MODEL}: the step's error: ${r.error?.slice(0, 300) ?? 'ok'}`);
  s.close();
  t.said = r.error?.split('\n')[0];
  return t;
}

// the answers one of the application's tasks waits for withheld: set_flg on the event flag such a task is in an endless
// wait on, not its own, returns E_OK and sets nothing
async function withholdAnswers(player) {
  const { SVC } = await import('../src/lab/kernel.mjs');
  const lab = player.session.lab, held = [];
  for (const name of ['set_flg', 'iset_flg']) {
    lab.hook(SVC[name], (h, r) => {
      const t = player.app_wait.tasks.find((x) => { const w = player.app_wait.wait(x.id); return w && x.own && w.kind === 8 && w.id === (r.d0 & 0xffff) && (x.own.kind !== 8 || x.own.id !== w.id); });
      if (!t) { lab.passthrough(r); return; }
      held.push({ task: t.id, flag: r.d0 & 0xffff });
      h.finish(r, { d0: 0 });
    }, 'control-withheld-answer', true);
  }
  return held;
}
const BLOCK_STEPS = ['play', 'info', 'play', 's1'];
export async function blockedSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { BOUND_NS } = await import('../src/lab/appwait.mjs');
  for (const withheld of [false, true]) {
    // the second way a step can end: goOn, with the bound passed during a step and not at the run's end
    for (const goOn of withheld ? [false, true] : [false]) {
      const s = await openSession({ model: MODEL, goOn }), tag = `${MODEL}${withheld ? ', an answer withheld' : ''}${goOn ? ', 6 s more' : ''}`;
      const held = withheld ? await withholdAnswers(s.player) : [];
      let r = s.first;
      for (const tok of [...BLOCK_STEPS, ...(goOn ? ['wait:6000', 's1'] : [])]) if (r.ok || goOn) r = s.step(tok);
      const longest = s.player.app_wait?.longest, status = s.player.app_blocked(), sum = s.close(), b = s.records.at(-1).app_blocked;
      if (!withheld) {
        ok(sum.ok && b === undefined && status === null && (longest?.ns ?? 0) < BOUND_NS / 10, `${tag}: ${sum.errors.at(-1) ?? 'ok'}, the longest other wait ${JSON.stringify(longest)}`);
        continue;
      }
      ok(held.length > 0 && !sum.ok && b && b.task === held[0].task && b.on === `event flag 0x${held[0].flag.toString(16)}` && b.for_ns >= BOUND_NS && b.return_addresses.length > 0
        && /: the camera application is blocked: .+ \(task \d+\) has waited for the event flag 0x[0-9a-f]+ without a timeout for [\d.]+ s /.test(sum.errors[0] ?? ''), `${tag}: ${JSON.stringify(held)}, ${JSON.stringify(b)}, ${sum.errors[0] ?? 'ok'}`);
      if (goOn) {
        const [w, k] = s.records.slice(-2);
        ok(!w.ok && !k.ok && status !== null && sum.failed.step === w.step && s.records.slice(0, -2).every((x) => x.ok), `${tag}: the wait step fails and each later one: ${s.records.map((x) => `${x.token} ${x.ok}`)}`);
      } else { ok(sum.failed?.step === BLOCK_STEPS.length, `${tag}: found at the run's end: ${JSON.stringify(sum.failed)?.slice(0, 120)}`); t.said = sum.errors[0]; }
    }
  }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all', parts = { units: verdictUnits, reset: resetSession, restart: restartSession, nmi: nmiSession, core: coreSession, wait: waitUnits, blocked: blockedSession };
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    if (!parts[k]) { console.error(`test_verdicts.mjs: ${k}: not ${Object.keys(parts).join(' or ')}`); process.exit(2); }
    const r = await parts[k]();
    console.log(`verdicts ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    if (r.said) console.log('  ', r.said);
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
