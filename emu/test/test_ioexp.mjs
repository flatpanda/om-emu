// S-IOEXP's GIO extension write on the body expander (docs/hle-gaps/4.1.md 4.1.25; src/lab/power.mjs IoExpanders):
//   ioexpUnits     (no firmware) the stand-in on a stub of the lab: request 1 with data on either expander (the GIO
//                  extension's write) is taken and finished at the post, its callback called at the next idle point
//                  with its argument where it is not 0 and nothing called where it is 0 (AUD_MAIN's pin writes pass
//                  none); a request without data completes by its flag's bit 1; the body's key read (request 2, its
//                  buffer at +24) is answered where the session gives held keys (one completion due, logged with the
//                  count; docs/hle-gaps/4.7.md 4.7.27), and stops where it gives none (null), on the PBH, and with 4
//                  events or one of 8 bits; any other request with data stops the session
//   ioexpShapes    (the firmware's bytes, E143 and E146; E147 has no expander code) the two senders of request 1, `mov
//                  a0,a2; mov d0,d3; call port; mov d0,d2; ...; cmp 3,d1; bne` (E143 0x500541f3 PBH, 0x50056006 body),
//                  each building {+0 mask, +4 port, +8 word, +16 callback, +20 argument} and posting request 1 with
//                  no wait after it; the two deferred completions that call the callback only where it is not 0 (E143
//                  0x50054ba3, 0x50056907); E143's body expander's state machine (0xa32c4f94 set up by 0x50056b18):
//                  request 1 in the idle state 1 runs 0x500563e1 into state 3, whose transfer end (request 10) runs
//                  0x500568f3 back to state 1, which defers 0x50056907; AUD_MAIN's pin write 0x50a62dc8 passes a
//                  request {word, 0, 0} to the GIO write with callback 0x500519a4
//   ioexpSession   (E143, a play session) control camapp 3 with S-TAKEPIC (the native route): the mode dial to Movie
//                  makes AUD_MAIN write the body expander's pin 18 (mask 0x40000) twice through request 1 from
//                  0x50056058 with no callback, S-IOEXP takes both and leaves nothing due; the session then goes on
//                  through AUD_MAIN's RX open, the next step of the movie mode on the route, with the port's RX
//                  recording (A-AUDIO-2, 4.1.26; until 2026-12-03 it stopped there, at 0x50aa94d5: RX was not
//                  modelled). The control (control camapp 1): the dial's Movie makes no body request and the session
//                  goes on
//   keysUnits      (no firmware; docs/hle-gaps/4.7.md 4.7.31) the body expander's chip (A-IOEXP-1): 0x91 reads 0x40
//                  while the FIFO holds an event and 0 after, 0x07 reads 0, 0x10 the events in order and then 0x7f,
//                  the line low while an event is held; another register, a ninth event and an event of 0x7f
//                  refused. S-IOEXP's key path on a stub lab: the send taken only from the callback's return address
//                  with {4, the task, 0xff} to the task's queue (another message, return address or a second post
//                  stops), the register access only while the handler runs and only a read (0x41), the run refused
//                  with no event due
//   keysShapes     (the firmware's bytes, the process's model: E143 in test.mjs) ioexpKeyPath: the driver init's
//                  registration of the callback 0x50057c07 through the SCPU port's 0x5004ded1, its port mask 0x10
//                  (port 4), event 4, the send 0x50057336, the state machine's state 1 handler for event 4 0x500565cc
//                  and its access 0x50056c3b (E146: the port's addresses, 0x1a82 on)
//   keysSession    (a play session with ioexp_task off on the process's model: E143, E146) H-IOEXPIRQ: the callback
//                  registered, no event at the bring-up; MENU down and up reach UI_IN through the chip's FIFO, IRQ 320,
//                  the callback's event 4 and the task's handler (its reads 91 91 07 10 10 91 91, the FIFO's 0x01 /
//                  0x81), UI_IN's callback pushing group 3: the codes EV_PRESS_MENU_KEY / EV_RELEASE_MENU_KEY, the
//                  firmware's group-3 image's bit 1 of byte 0 at 0 then 1; RIGHT down then DOWN down: DOWN's press is
//                  the firmware's to drop (UI_IN's 0x5014da91 while RIGHT is held: no code, its bit kept 1), RIGHT up
//                  decoded. Negative control: the mutant no-ioexpirq (no callback registered) stops MENU's press
//                  with the event not posted; control: no-uiininit (no key read, the callback word 0) keeps
//                  S-KEYBITS' push, MENU decoded with no handler run
//   taskUnits      (no firmware; docs/hle-gaps/4.7.md 4.7.44) the body expander's chip on PER_SIO's channel 10
//                  (S-IOEXPCHIP): the driver's frames as S-SIOIIC hands them on (a write [register, data...], a
//                  register named then a read), a register keeping what is written and the next registers taking a
//                  longer write, A-IOEXP-2's reads before a write (0x62, 0xd9..0xdb, 0xc4: 0, recorded) and any other
//                  refused, 0x91 / 0x10 / 0x07 as A-IOEXP-1, the line low while an event is held and high once the FIFO
//                  is read empty, 0x0b..0x0e the keys held (bit 7 while another follows, then 0x7f), another address,
//                  a write to the FIFO and a ninth event refused; the GPIO pins (4.7.51, A-IOEXP-3): a given pin's
//                  level in its port's register with the other bits as written, a change latched and the line low
//                  only with the edge (0xcc) and the enable (0xd2) set, both pins of two ports in 0xd9..0xdb, a 1 at
//                  0xdc clearing its own bit alone, no event for an unchanged level; a pin without a level, an
//                  output, a level-sensitive pin and a write to the masked status refused
//   pbhShapes      (the firmware's bytes, the process's model) ioexpPbhInit: the PBH expander's init and its task's id
//                  word from the call after the body expander's in the boot's starter; with that call broken refused
//   taskSession    (a play session with H-IOEXPTASK, OM_IOEXP_TASK=native, on the process's model: E143, E146) the
//                  driver init natively: its configuration over channel 10 (A-IOEXP-2's five reads, the mark 0x5a,
//                  the pins' mask 0x7bc060 at 0xdc..0xde), PER_IOEXP waiting, its callback registered (no
//                  H-IOEXPIRQ); |o| down and up and MENU down reach UI_IN through the chip's FIFO, the native callback,
//                  event 4 and the task's handler (its reads 91 91 07 10 10 91 91 over the channel), group 3's image,
//                  with S-IOEXP not listed (H-IOEXPPBH, H-IOEXPTASK, S-IOEXPCHIP are) and no request taken by a
//                  stand-in. Negative control: the mutant no-ioexpline (the chip's line kept from the SCPU's port)
//                  leaves |o|'s event in the FIFO and stops the step
//   gpioSession    (the same session, E143 and E146; docs/hle-gaps/4.7.md 4.7.51) group 1's keys on the expanders: the
//                  start makes no S-KEYBITS push of the group (the key init reads the pins), PER_IOEXP_PBH waits with
//                  its pins at 1; 0x1711, 0x1712 and the lens lock 0x121c, each away and back, move the chip's pin
//                  and decode their one code through 0x91 bit 0, the pin's callback and its push, with no S-KEYBITS
//                  push; the first card out and in through pin 15 with the SD driver's shadow following; 0x2005 and
//                  0x2006 (the holder's pins) refused with nothing changed. Negative controls: no-ioexpline (the line
//                  kept from the port) stops 0x1711's step with its bit not in UI_IN's working image; no-giopress
//                  makes it an S-KEYBITS push with no pin moved
//   defaultSession (E143, E146; docs/hle-gaps/4.7.md 4.7.60) a session with no option beside one with ioexp_task off
//                  (the control): H-IOEXPTASK, S-IOEXPCHIP and H-IOEXPPBH listed, S-IOEXP and H-IOEXPIRQ not, both
//                  tasks waiting, at the start, after the lever's off and on and after a restart, on the control's
//                  screens; each key and switch of groups 1 and 3 down and up, the dials and both card slots' cards
//                  out and in decode and pass on the control's codes and reach its screens, with no S-KEYBITS push of
//                  the two groups; the battery grip's three rows are not wired in GET /api/controls and refused with
//                  that reason, where the control decodes them; the power-off as the control's
//   node emu/test/test_ioexp.mjs [units|shapes|session|keys-units|keys-shapes|keys-session|task-units|pbh-shapes|task-session|gpio-session|default-session]
import { fileURLToPath } from 'node:url';

const h8 = (v) => '0x' + (v >>> 0).toString(16);

export async function ioexpUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { IoExpanders } = await import('../src/lab/power.mjs');
  // a stub lab: memory as a map of words, the hooks kept, the callbacks recorded
  const mem = new Map(), hooks = new Map(), calls = [], idle = [];
  const lab = {
    sim: { u32: (a) => mem.get(a) ?? 0, read: (a, n) => { const w = mem.get(a & ~3) ?? 0, b = []; for (let k = 0; k < n; k++) b.push((w >>> (8 * ((a & 3) + k))) & 0xff); return b; } },
    hook: (at, fn) => hooks.set(at, fn), lt: { idle_steps: idle }, calls: (fn, regs) => calls.push([fn, regs.a0]),
  };
  const f = { body: { post: 0x50056A85, flag: 0x60043170 }, pbh: { post: 0x50054EDE, flag: 0x60043180 } };
  const io = new IoExpanders(lab, f);
  io.install();
  ok(hooks.has(f.body.post) && hooks.has(f.pbh.post) && idle.length === 1, `the posts hooked (${[...hooks.keys()].map(h8)}), one idle step`);
  const finished = [];
  const h = { finish: (r, out) => finished.push(out.d0) };
  const write = (at, mask, port, word, cb, arg) => { mem.set(at, mask); mem.set(at + 4, port); mem.set(at + 8, word); mem.set(at + 16, cb); mem.set(at + 20, arg); };
  const RT = 0x10021020;                                       // the run-time image's offset (E143)
  // AUD_MAIN's pin write: body request 1, mask 0x40000 (port 2), word 0, no callback
  write(0x1000, 0x40000, 2, 0, 0, 0);
  hooks.get(f.body.post)(h, { d0: 1, a0: 0x1000, mdr: 0x50056058 + RT });
  ok(io.pending.length === 0 && finished.join() === '0' && /body request 1 \(the GIO extension's write, pins 0x00040000, word 0\) .*: no callback/.test(io.take_log()[0]?.[1] ?? ''),
    `body request 1 without a callback: finished at the post (${finished}), nothing due (${io.pending.length})`);
  ok(io.taken.at(-1)?.expander === 'body' && io.taken.at(-1)?.cmd === 1, `taken: ${JSON.stringify(io.taken.at(-1))}`);
  // the body's write with a callback, and the PBH's (the power manager's start's): the callback with its argument
  write(0x2000, 0x2000, 1, 1, 0x60068266, 0x1234);
  hooks.get(f.body.post)(h, { d0: 1, a0: 0x2000, mdr: 0x50056058 + RT });
  write(0x3000, 0x20000, 2, 0, 0x60068266, 0x5678);
  hooks.get(f.pbh.post)(h, { d0: 1, a0: 0x3000, mdr: 0x5005425f + RT });
  ok(io.pending.length === 2, `two writes with a callback: two completions due (${io.pending.length})`);
  // (the idle step runs them in interrupt context; here directly)
  let ran = false;
  try {
    for (const done of io.pending.splice(0)) done();
    ran = true;
  } catch (e) { bad.push(`the completions: ${e.message}`); checks++; }
  ok(ran && calls.map(([fn, a]) => `${h8(fn)}:${h8(a)}`).join() === '0x50047246:0x1234,0x50047246:0x5678', `the callbacks with their arguments: ${JSON.stringify(calls.map(([fn, a]) => [h8(fn), h8(a)]))}`);
  // a request without data: its flag's bit 1 (a completion due)
  mem.set(f.body.flag, 0x88);
  hooks.get(f.body.post)(h, { d0: 6, a0: 0, mdr: 0x50055fec + RT });
  ok(io.pending.length === 1 && /body request 6 .*: completed \(flag 136 bit 1\)/.test(io.take_log().at(-1)?.[1] ?? ''), `body request 6 without data: its flag's bit 1 due (${io.pending.length})`);
  io.pending.length = 0;
  // any other request with data stops the session
  let thrown = null;
  try { hooks.get(f.body.post)(h, { d0: 2, a0: 0x1000, mdr: 0x50055fc6 + RT }); } catch (e) { thrown = e.message; }
  ok(thrown !== null && /S-IOEXP: body request 2 with data 0x00001000 .*not modelled/.test(thrown), `body request 2 with data stops: ${thrown}`);
  // the key read where the session gives held keys: answered (a completion due); the held keys' answer null (the read
  // from elsewhere than UI_IN's init), the PBH's request 2, four events or an 8-bit event: stopped
  let held = [0x01];
  const io2 = new IoExpanders(lab, f, () => held);
  io2.install();
  mem.set(0x4000 + 24, 0x5000);
  hooks.get(f.body.post)(h, { d0: 2, a0: 0x4000, mdr: 0x50055fcb + RT });
  ok(io2.pending.length === 1 && /body request 2 \(the key read, buffer 0x00005000\) .*: 1 held \(flag 136 bit 1\)/.test(io2.take_log().at(-1)?.[1] ?? ''), `the key read with MENU held: one completion due (${io2.pending.length})`);
  io2.pending.length = 0;
  const stops = (expander, ev) => {
    held = ev;
    try { hooks.get(f[expander].post)(h, { d0: 2, a0: 0x4000, mdr: 0x50055fcb + RT }); } catch (e) { return e.message; }
    return null;
  };
  const [none, pbh, four, wide] = [stops('body', null), stops('pbh', []), stops('body', [1, 2, 3, 4]), stops('body', [0x81])];
  ok(/body request 2 with data .*not modelled/.test(none ?? '') && /pbh request 2 with data .*not modelled/.test(pbh ?? '') && /held key events/.test(four ?? '') && /held key events/.test(wide ?? '') && io2.pending.length === 0,
    `the key read refused: ${none}; ${pbh}; ${four}; ${wide}`);
  return { checks, bad };
}

// The bytes of the senders and the completions (disassembly notation: offset + 0x50000000) on E143 and E146
export async function ioexpShapes() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { REPO } = await import('../checks/lib/env.mjs');
  const { callAt } = await import('../src/fw/facts.mjs');
  const D = (o) => 0x50000000 + o;
  // the sender: mov a0,a2; mov d0,d3; call port; mov d0,d2; mov d2,d1; extbu d1; cmp 3,d1; bne
  const SENDER = /\x92\x83\xcd..\x00\x00\x82\x89\x15\xa5\x03\xc9/gs;
  // the deferred completion: (copy of the request); mov (20,sp),a0; cmp 0,a0; beq +7; mov a0,a1; mov (24,sp),a0; calls (a1)
  const DEFERRED = Buffer.from('5c14b000c807915c18f0f1', 'hex');
  // the request's build after the sender's error branch: movbu d2,(20,sp); mov (a2),d0; mov a3,a0; mov d0,(24,sp);
  // mov (4,a2),a1; mov 1,d0; mov a1,(32,sp); mov (8,a2),a1; mov a1,(36,sp); call post
  const BUILD = Buffer.from('f89a14729c4218f826048001472' + '0f8260847' + '24cd', 'hex');
  const want = { E143: { senders: [0x500541F3, 0x50056006], deferred: [0x50054BB7, 0x5005691B] }, E146: { senders: [0x50055C75, 0x50057A88], deferred: [0x50056639, 0x5005839D] }, E147: { senders: [], deferred: [] } };
  for (const m of ['E143', 'E146', 'E147']) {
    let img;
    try { img = Buffer.from(fs.readFileSync(path.join(REPO, romPath(MODELS[m])))); } catch (e) { bad.push(`${m}: no image: ${e.message}`); checks++; continue; }
    const latin = img.toString('latin1');
    const senders = [...latin.matchAll(SENDER)].map((x) => x.index);
    const deferred = [];
    for (let i = img.indexOf(DEFERRED); i >= 0; i = img.indexOf(DEFERRED, i + 1)) deferred.push(i);
    ok(senders.map(D).join() === want[m].senders.join() && deferred.map(D).join() === want[m].deferred.join(),
      `${m}: the senders ${senders.map(D).map(h8)} (want ${want[m].senders.map(h8)}), the deferred callback calls ${deferred.map(D).map(h8)} (want ${want[m].deferred.map(h8)})`);
    for (const s of senders) {
      // the build within 0x60 bytes of the sender's entry, with request 1 and a call right after it, and the
      // instruction after the call a return (no wait)
      const at = img.indexOf(BUILD, s);
      const c = at >= 0 ? callAt(img, at + BUILD.length - 1) : null;
      const after = c ? at + BUILD.length - 1 + c.len : -1;
      ok(at > s && at - s < 0x60 && c && img[after] === 0xdf, `${m} ${h8(D(s))}: request 1 built {+0 mask, +4 port, +8 word, +16 callback, +20 argument} and posted with no wait (build at ${at >= 0 ? h8(D(at)) : 'none'}, then ${after >= 0 ? h8(img[after]) : '-'})`);
    }
  }
  // E143's body expander: its state machine's rows for requests 1 and 10, and the completion's deferral
  {
    const img = Buffer.from(fs.readFileSync(path.join(REPO, romPath(MODELS.E143))));
    const RT = 0x10021020, o = (rt) => rt - RT - 0x50000000, u32 = (x) => img.readUInt32LE(x);
    // 0x50056b18: the state record 0xa32c4f94: +1 state 0, +2 12 requests, +4 12 rows, +8 the description
    // (`mov imm,d0` at 0x50056bcd), +12 the request map (at 0x50056bd9)
    const desc = u32(0x56bcf), map = u32(0x56bdb);
    ok(desc === 0x60119990 && map === 0x60119798, `the body's state machine: description ${h8(desc)}, request map ${h8(map)} (0x50056bcd, 0x50056bd9)`);
    const table = u32(o(desc) + 12);
    const row = (state, req) => { const e = o(table) + (state * 12 + img.readUInt16LE(o(map) + 2 * req)) * 8; return [u32(e) ? u32(e) - RT : 0, img[e + 4]]; };
    const r1 = row(1, 1), r10 = row(3, 10);
    ok(r1[0] === 0x500563E1 && r1[1] === 3 && r10[0] === 0x500568F3 && r10[1] === 1,
      `request 1 in state 1: ${h8(r1[0])} to ${r1[1]}; request 10 in state 3: ${h8(r10[0])} to ${r10[1]} (want 0x500563e1 to 3, 0x500568f3 to 1)`);
    // 0x500568f3: mov 0x60077927,a0 (= 0x50056907); mov 0,a1; clr d0; call 0x500503d4 (the deferred call)
    const c = callAt(img, 0x568ff);
    ok(u32(0x568f8) === 0x50056907 + RT && c?.to === 0x503d4, `the transfer's end defers ${h8(u32(0x568f8) - RT)} through ${c ? h8(D(c.to)) : 'no call'}`);
    // 0x500563e1's transfer callback 0x50056dac posts request 10: mov 10,d0 at 0x50056dc8
    ok(u32(0x5644c) === 0x50056DAC + RT && img[0x56dc8] === 0x80 && img[0x56dc9] === 10, `request 1's transfer callback ${h8(u32(0x5644c) - RT)} posts request 10`);
    // AUD_MAIN's pin write 0x50a62dc8: {word d1, 0, 0} to the GIO write with callback 0x500519a4
    const w = callAt(img, 0xa62dd2);
    ok(img.subarray(0xa62dc8, 0xa62dd2).toString('hex') === '15460404460846' + '0c3c50' && w?.to === 0x519a4,
      `AUD_MAIN's pin write: {word, callback 0, argument 0} to ${w ? h8(D(w.to)) : 'no call'}`);
  }
  return { checks, bad };
}

export async function ioexpSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' };
  // (ioexp_task off: S-IOEXP takes the writes; the default: PER_IOEXP writes the chip)
  for (const [route, task] of [[true, 'off'], [true, 'auto'], [false, 'off']]) {
    const tag = `${route ? 'camapp 3 (S-TAKEPIC)' : 'control camapp 1'}, ioexp_task ${task}`;
    const pl = new Player(args, { ...env, ioexp_task: task });
    if (route) { pl.camapp_components = true; pl.camapp_native_tra = true; pl.take_reply = true; }
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      idle(1000);
      const movie = s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE');
      const n0 = s.ioexp.taken.length;
      s.ioexp.take_log();                            // (the bring-up's: UI_IN's key read, 4.7.27, and the PBH's writes)
      const chip = s.ioexp_task?.chip ?? null;
      ok((chip !== null) === (task === 'auto'), `${tag}: PER_IOEXP's chip is ${chip ? 'there' : 'missing'}`);
      if (chip) chip.log = [];
      let stop = null;
      try { s.switch_input('mode_dial', movie); s.camapp.pump(); idle(2000); } catch (e) { stop = e.message; }
      const body = s.ioexp.taken.slice(n0).filter((x) => x.expander === 'body');
      const log = s.ioexp.take_log().map(([, t]) => t).filter((t) => t.startsWith('body'));
      const running = () => { const rx = lab.sim.m.devices.audio.status().rx; return [stop === null && s.status().mode_dial === movie && rx?.starts === 1 && rx.running, JSON.stringify(rx)]; };
      if (task === 'auto') {
        // pin 18: port 2's data register and its mask beside it, {the level 0, bit 2}, twice (4.7.44)
        const writes = (chip?.log ?? []).filter(([o]) => o === 'write').map(([, g, v]) => `${g.toString(16)}=${v}`).join(' '), [on, rx] = running();
        ok(writes === 'c4=0 c5=4 c4=0 c5=4' && s.ioexp.taken.length === n0 && on, `${tag}: the dial's Movie writes pin 18 twice through PER_IOEXP (${writes}), no stand-in taking a request (${s.ioexp.taken.length - n0}), the RX recording (${rx}): ${stop?.slice(0, 300)}`);
      } else if (route) {
        ok(body.length === 2 && body.every((x) => x.cmd === 1 && /disasm 0x50056058/.test(x.from)) && log.length === 2 && log.every((t) => /pins 0x00040000, word \d+\) .*: no callback$/.test(t)) && s.ioexp.pending.length === 0,
          `${tag}: the dial's Movie writes the body expander's pin 18 twice with no callback (${JSON.stringify(body)}, ${JSON.stringify(log)}), nothing due (${s.ioexp.pending.length})`);
        const [on, rx] = running();
        ok(on,
          `${tag}: the session then goes on through AUD_MAIN's RX open, the port's RX recording (${rx}): ${stop?.split('\n').filter((l) => /stopped|audio-port|S-IOEXP/.test(l)).join(' | ').slice(0, 400)}`);
      } else {
        ok(body.length === 0 && stop === null && s.status().mode_dial === movie, `${tag}: the dial's Movie makes no body request (${JSON.stringify(body)}) and the session goes on (${stop?.slice(0, 200)}), dial ${s.status().mode_dial}`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); checks++; }
    pl.close_session();
  }
  return { checks, bad };
}

export async function ioexpKeysUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const thrown = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };
  const { IoExpanders, KeyscanChip, FIFO_DEPTH } = await import('../src/lab/power.mjs');
  const chip = new KeyscanChip();
  ok(chip.read(0x91) === 0 && chip.read(0x10) === 0x7F && !chip.line_low(), 'an empty chip: 0x91 0, 0x10 0x7f, the line high');
  chip.push(0x01); chip.push(0x81);
  ok(chip.line_low() && chip.read(0x91) === 0x40 && chip.read(0x07) === 0 && chip.read(0x10) === 0x01 && chip.read(0x91) === 0x40 && chip.read(0x10) === 0x81
    && chip.read(0x91) === 0 && chip.read(0x10) === 0x7F && !chip.line_low(), 'two events: 0x91 0x40 while held, 0x10 in order then 0x7f, the line high after');
  const reg = thrown(() => chip.read(0x0b)), end = thrown(() => chip.push(0xFF));
  for (let i = 0; i < FIFO_DEPTH; i++) chip.push(i);
  const over = thrown(() => chip.push(0x20));
  ok(/register 0xb: not modelled/.test(reg ?? '') && /not a byte other than the FIFO's end/.test(end ?? '') && /holds 8 events already/.test(over ?? '') && FIFO_DEPTH === 8,
    `refused: ${reg}; ${end}; ${over}`);
  // the key path on a stub lab
  const mem = new Map(), hooks = new Map(), calls = [];
  const rd = (a, n) => { const b = []; for (let k = 0; k < n; k++) b.push(mem.get(a + k) ?? 0); return Uint8Array.from(b); };
  const wr32 = (a, v) => { for (let k = 0; k < 4; k++) mem.set(a + k, (v >>> (8 * k)) & 0xff); };
  const wr16 = (a, v) => { mem.set(a, v & 0xff); mem.set(a + 1, (v >>> 8) & 0xff); };
  const lab = {
    sim: { u32: (a) => { const b = rd(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; }, read: rd, write: (a, b) => b.forEach((x, k) => mem.set(a + k, x)) },
    hook: (at, fn) => hooks.set(at, fn), lt: { idle_steps: [] }, calls: (fn) => calls.push(fn),
  };
  const io = new IoExpanders(lab, { body: { post: 0x50056A85, flag: 0x60043170 }, pbh: { post: 0x50054EDE, flag: 0x60043180 } });
  io.install();
  const lines = [], RT = 0x10021020;
  const k = { callback: 0x50057C07, mask: 0x10, event: 4, task: 0x60042E36, queue: 0x600431BE, send: 0x50057336, send_ret: 0x50057C6D + RT, handler: 0x500565CC, access: 0x50056C3B };
  io.keys_install(k, (low) => lines.push(low));
  ok(hooks.has(k.send) && hooks.has(k.access), `the send and the access hooked (${[...hooks.keys()].map(h8)})`);
  wr16(k.task, 136); wr16(k.queue, 3);
  const finished = [], h = { finish: (r, out) => finished.push(out.d0) };
  const post = (ev, task, extra, size, mdr, d0) => { wr16(0x1000, ev); wr16(0x1002, task); wr16(0x1004, extra); wr32(0x2000, 0x1000); wr32(0x2004, size); return thrown(() => hooks.get(k.send)(h, { a0: 0x2000, d0, mdr })); };
  io.key_events([0x01]);
  ok(lines.join() === 'true' && io.keys.chip.fifo.join() === '1', `an event: the line low (${lines}), the FIFO ${io.keys.chip.fifo}`);
  const wrong = [post(5, 136, 0xff, 8, k.send_ret, 3), post(4, 137, 0xff, 8, k.send_ret, 3), post(4, 136, 0, 8, k.send_ret, 3), post(4, 136, 0xff, 8, k.send_ret + 1, 3), post(4, 136, 0xff, 8, k.send_ret, 4)];
  ok(wrong.every((m) => /only the IRQ 320 callback's event 4/.test(m ?? '')) && io.keys.due === 0, `other sends refused: ${wrong.map((m) => (m ?? 'taken').slice(0, 60))}`);
  const good = post(4, 136, 0xff, 8, k.send_ret, 3), again = post(4, 136, 0xff, 8, k.send_ret, 3);
  ok(good === null && io.keys.due === 1 && finished.join() === '0' && /posted again/.test(again ?? ''), `the callback's event 4: due (${io.keys.due}), finished ${finished}; a second: ${again}`);
  // the access: refused outside the handler's run and for a write
  mem.set(0x3000, 0x41); wr32(0x3008, 0x91); wr32(0x300c, 0x4000);
  const outside = thrown(() => hooks.get(k.access)(h, { a0: 0x3000, mdr: 0 }));
  ok(/only the reads of its event 4's handler/.test(outside ?? ''), `an access outside the handler: ${outside}`);
  // the run: the handler (calls) reads 0x91 and the FIFO through the access; then the line at the chip's level
  lab.calls = (fn) => {
    calls.push(fn);
    io.key_access(h, { a0: 0x3000, mdr: 0 });
    const v91 = mem.get(0x4000);
    wr32(0x3008, 0x10); io.key_access(h, { a0: 0x3000, mdr: 0 });
    const v10 = mem.get(0x4000);
    mem.set(0x3000, 0x50);
    const write = thrown(() => io.key_access(h, { a0: 0x3000, mdr: 0 }));
    mem.set(0x3000, 0x41);
    calls.push([v91, v10, write]);
  };
  io.run_event();
  const [, [v91, v10, write]] = calls;
  ok(calls[0] === k.handler && v91 === 0x40 && v10 === 0x01 && /operation 0x50/.test(write ?? '') && io.keys.due === 0 && io.keys.runs === 1 && lines.join() === 'true,false',
    `the run: the handler ${h8(calls[0])} read 0x91 = ${h8(v91)}, 0x10 = ${h8(v10)}; a write refused (${write}); the line ${lines}`);
  const none = thrown(() => io.run_event());
  ok(/was not posted/.test(none ?? ''), `a run with no event due: ${none}`);
  return { checks, bad };
}

// ioexpKeyPath on the process's model's image (E143 in test.mjs), through a view of its run-time image
export async function ioexpKeysShapes() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const { ioexpKeyPath } = await import('../src/lab/power.mjs');
  const v = imageView(loadImage(), IMAGE_BASE, MODEL);
  const sim = { read: (a, n) => Uint8Array.from({ length: n }, (_, k) => v.u8(a + k)), u32: (a) => v.u32(a) };
  let k = null;
  try { k = ioexpKeyPath(sim, MODEL_INFO.ioexp_irq, MODEL_INFO.scpu_port.register); } catch (e) { bad.push(`${MODEL}: ${e.message}`); checks++; }
  if (k) {
    const want = { callback: 0x50057C07, send: 0x50057336, handler: 0x500565CC, access: 0x50056C3B };
    // (E146: bin/xto.mjs pairs each of E143's 0x1a82 on, X)
    const off = { E143: 0, E146: 0x1A82 }[MODEL];
    ok(off !== undefined && Object.entries(want).every(([n, a]) => k[n] === a + off) && k.mask === 0x10 && k.event === 4,
      `${MODEL}: callback ${h8(k.callback)}, port mask ${h8(k.mask)}, event ${k.event}, send ${h8(k.send)}, handler ${h8(k.handler)}, access ${h8(k.access)} (want E143's ${Object.values(want).map(h8)} + ${h8(off ?? 0)}), task word ${h8(k.task)}, queue word ${h8(k.queue)}`);
    if (MODEL === 'E143') ok(k.task === 0x60042E36 && k.queue === 0x600431BE, `E143: the task's id word ${h8(k.task)} and its queue's ${h8(k.queue)} (want 0x60042e36, 0x600431be)`);
  }
  return { checks, bad };
}

// a play session on the process's model (E143, E146)
export async function ioexpKeysSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { ioexpKeysRead } = await import('../src/lab/play.mjs');
  const image = loadImage(), env = { rom: image, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ioexp_task: 'off' };
  const ik = ioexpKeysRead(image, MODEL_INFO.uiin_init.ioexp_keys);
  const open = (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    pl.open_session();
    return pl;
  };
  const codes = (r) => (r?.uiin ?? []).map((c) => c.ev);
  // the path before the default of 2026-12-24
  {
    const pl = open(null), s = pl.session, lab = s.lab, keys = s.ioexp?.keys;
    try {
      const used = pl.stand_ins_in_use();
      ok(s.ioexp_irq?.port === 4 && s.ioexp_irq?.event === 4 && s.ioexp_keys_group === ik.group && keys?.runs === 0 && used.includes('H-IOEXPIRQ') && used.includes('A-IOEXP-1'),
        `${MODEL}: H-IOEXPIRQ ${JSON.stringify(s.ioexp_irq)}, group ${s.ioexp_keys_group}, runs at the bring-up ${keys?.runs}, in use ${used.filter((x) => /IOEXP/.test(x))}`);
      const img = () => lab.sim.read(ik.image, ik.bytes);
      s.ioexp.take_log();
      const down = s.key('menu', 'down'), r1 = keys.reads.map(([g, x]) => `${g.toString(16)}=${x.toString(16)}`).join(' '), i1 = img()[0];
      const up = s.key('menu', 'up'), r2 = keys.reads.map(([g, x]) => `${g.toString(16)}=${x.toString(16)}`).join(' '), i2 = img()[0];
      const log = s.ioexp.take_log().map(([, t]) => t);
      ok(codes(down).join() === 'EV_PRESS_MENU_KEY' && codes(up).join() === 'EV_RELEASE_MENU_KEY' && keys.runs === 2 && (i1 & 2) === 0 && (i2 & 2) === 2,
        `${MODEL}: MENU through the body expander: ${codes(down)} / ${codes(up)}, handler runs ${keys.runs}, group 3's byte 0 ${h8(i1)} then ${h8(i2)} (MENU: bit 1)`);
      ok(r1 === '91=40 91=40 7=0 10=1 10=7f 91=0 91=0' && r2 === '91=40 91=40 7=0 10=81 10=7f 91=0 91=0' && log.filter((t) => /event 4 from .*the IRQ 320 callback\): due/.test(t)).length === 2,
        `${MODEL}: the handler's reads ${r1} / ${r2}; log ${JSON.stringify(log).slice(0, 300)}`);
      // the firmware's guard: DOWN's press while RIGHT is held is not applied (0x5014da91)
      const rd = s.key('right', 'down'), dd = s.key('down', 'down'), b1 = img()[1], du = s.key('down', 'up'), ru = s.key('right', 'up');
      ok(codes(rd).join() === 'EV_PRESS_RIGHT_KEY' && codes(dd).length === 0 && (b1 & 4) === 4 && codes(du).length === 0 && codes(ru).join() === 'EV_RELEASE_RIGHT_KEY' && keys.runs === 6,
        `${MODEL}: RIGHT then DOWN: ${codes(rd)} / ${codes(dd)} (DOWN's bit ${(b1 >> 2) & 1}) / ${codes(du)} / ${codes(ru)}, runs ${keys.runs}`);
    } catch (e) { bad.push(`${MODEL} ioexp_task off: ${e.message.slice(0, 600)}`); checks++; }
    pl.close_session();
  }
  // negative control: no callback registered, so the line's fall posts nothing
  {
    const pl = open('no-ioexpirq'), s = pl.session;
    let stop = null;
    try { s.key('menu', 'down'); } catch (e) { stop = e.message; }
    ok(s.ioexp_irq === null && s.ioexp_keys_group !== null && /line is low and its event 4 was not posted/.test(stop ?? '') && !pl.stand_ins_in_use().includes('H-IOEXPIRQ'),
      `${MODEL} no-ioexpirq: ${(stop ?? 'no stop').split('\n')[0].slice(0, 300)}`);
    pl.close_session();
  }
  // control: the key read not run, S-KEYBITS' push
  {
    const pl = open('no-uiininit'), s = pl.session;
    try {
      const down = s.key('menu', 'down'), up = s.key('menu', 'up');
      ok(s.ioexp_keys_group === null && s.ioexp.keys.runs === 0 && codes(down).join() === 'EV_PRESS_MENU_KEY' && codes(up).join() === 'EV_RELEASE_MENU_KEY',
        `${MODEL} no-uiininit: group ${s.ioexp_keys_group}, runs ${s.ioexp.keys.runs}, ${codes(down)} / ${codes(up)}`);
    } catch (e) { bad.push(`${MODEL} no-uiininit: ${e.message.slice(0, 600)}`); checks++; }
    pl.close_session();
  }
  return { checks, bad };
}

export async function ioexpTaskUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const thrown = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };
  const { BodyExpanderChip, IOEXP_ADDRESS, RESET_READS } = await import('../src/lab/ioexpchip.mjs');
  const { iicSegments } = await import('../src/lab/sio.mjs');
  const lines = [];
  let held = [];
  const chip = new BodyExpanderChip((low) => lines.push(low), () => held);
  // the driver's frames as S-SIOIIC splits them: a write [0x8a, reg, data], a read [0x8a, reg] restart [0x8b] + 1
  const segs = iicSegments(Uint8Array.of(0x8a, 0x62, 0x8b), [2], true);
  ok(IOEXP_ADDRESS === 0x45 && segs.length === 2 && segs[0].addr === 0x45 && !segs[0].read && segs[0].data.join() === '98' && segs[1].read && segs[1].addr === 0x45,
    `the read frame 8a 62 | 8b: ${JSON.stringify(segs.map((x) => ({ addr: x.addr, read: x.read, data: [...x.data] })))}`);
  const rd = (reg, n = 1) => { chip.write(0x45, Uint8Array.of(reg)); return chip.read(0x45, n); };
  ok(rd(0x62).join() === '0' && rd(0xd9, 3).join() === '0,0,0' && rd(0xc4).join() === '0' && [...chip.reset_reads].sort().join() === [...RESET_READS.keys()].sort().join(),
    `A-IOEXP-2's reads: 0 each, recorded ${[...chip.reset_reads].map((r) => r.toString(16))}`);
  chip.write(0x45, Uint8Array.of(0x62, 0x5a)); chip.write(0x45, Uint8Array.of(0xc4, 0x00, 0x04));
  ok(rd(0x62).join() === '90' && rd(0xc4, 2).join() === '0,4', `written registers read back (0x62 ${rd(0x62)}, 0xc4..0xc5 ${rd(0xc4, 2)})`);
  const unwritten = thrown(() => rd(0x84)), addr = thrown(() => chip.write(0x46, Uint8Array.of(1, 2))), fifoWrite = thrown(() => chip.write(0x45, Uint8Array.of(0x10, 1)));
  ok(/0x84, which was not written/.test(unwritten ?? '') && /address 0x46/.test(addr ?? '') && /register 0x10/.test(fifoWrite ?? ''), `refused: ${[unwritten, addr, fifoWrite].map((x) => (x ?? 'taken').slice(0, 70))}`);
  // the event path: the line low while held, 0x91 bit 6, the FIFO in order, high once it is read empty
  chip.push([0x11, 0x91]);
  ok(lines.join() === 'true' && rd(0x91).join() === '64' && rd(0x07).join() === '0' && rd(0x10).join() === '17' && lines.join() === 'true' && rd(0x10).join() === '145' && lines.join() === 'true,false' && rd(0x10).join() === '127' && rd(0x91).join() === '0',
    `|o|'s two events: lines ${lines}, then 0x91 ${rd(0x91)}`);
  const end = thrown(() => chip.push([0x7f]));
  chip.push([0, 1, 2, 3, 4, 5, 6, 8]);
  const ninth = thrown(() => chip.push([9]));
  ok(/FIFO's end/.test(end ?? '') && /8 events already/.test(ninth ?? ''), `an event 0x7f: ${end}; a ninth: ${ninth}`);
  // the keys held: none, one, two
  const keys = (ev) => { held = ev; return rd(0x0b, 1).concat(rd(0x0c, 1), rd(0x0d, 1)); };
  ok(keys([]).join() === '127,127,127' && keys([0x11]).join() === '17,127,127' && keys([0x01, 0x11]).join() === `${0x81},17,127` && chip.key_reads === 3,
    `0x0b..0x0d for none, |o|, MENU and |o|: ${keys([0x01, 0x11])}; key reads ${chip.key_reads}`);
  const four = thrown(() => keys([1, 2, 3, 4]));
  ok(/not 3 or fewer/.test(four ?? ''), `four held: ${four}`);
  // the GPIO pins (A-IOEXP-3), configured as the driver does: both edges, the enable, an output beside them
  const gl = [], g = new BodyExpanderChip((low) => gl.push(low), () => [], [[15, 0], [19, 0], [5, 1]]);
  const wr = (...b) => g.write(0x45, Uint8Array.from(b)), gr = (reg, n = 1) => { g.write(0x45, Uint8Array.of(reg)); return g.read(0x45, n).join(); };
  g.set_pin(15, 1); g.set_pin(15, 0);                     // before the configuration: nothing enabled, the line high
  ok(gl.length === 0 && gr(0x91) === '0', `an unconfigured chip's pin: lines ${gl}, 0x91 ${gr(0x91)}`);
  wr(0xdc, 0xff); wr(0xdd, 0xff); wr(0xde, 0xff);
  wr(0xc2, 0x04, 0x30); wr(0xc4, 0x00, 0x04); wr(0xc7, 0x30); wr(0xc8, 0x04);
  wr(0xcc, 0x60); wr(0xcd, 0xc0); wr(0xce, 0x7b); wr(0xd2, 0x00); wr(0xd3, 0xc0); wr(0xd4, 0x79);
  g.set_pin(5, 0);
  ok(gl.length === 0 && gr(0x91) === '0' && gr(0xd9, 3) === '0,0,0', `a pin not enabled: lines ${gl}, 0xd9 ${gr(0xd9, 3)}`);
  g.set_pin(15, 1); g.set_pin(19, 1); g.set_pin(19, 1);
  ok(gl.join() === 'true' && gr(0x91) === '1' && gr(0xd9, 3) === '0,128,8' && gr(0xc2) === '132' && gr(0xc4) === '8', `two pins: lines ${gl}, 0xd9 ${gr(0xd9, 3)}, 0xc2 ${gr(0xc2)}, 0xc4 ${gr(0xc4)}`);
  wr(0xdd, 0x80);
  const one = [gr(0x91), gr(0xd9, 3), gl.join()].join(' ');
  wr(0xde, 0x08);
  ok(one === '1 0,0,8 true' && gr(0x91) === '0' && gl.join() === 'true,false', `cleared one by one: ${one}, then 0x91 ${gr(0x91)}, lines ${gl}`);
  const none = thrown(() => g.set_pin(14, 1)), mis = thrown(() => wr(0xd9, 1));
  wr(0xc9, 0x20); wr(0xc7, 0xb0);
  const lvl = thrown(() => g.set_pin(5, 1)), out = thrown(() => g.set_pin(15, 0));
  ok(/pin 14, which the session gave none/.test(none ?? '') && /masked status 0xd9/.test(mis ?? '') && /pin 5, level-sensitive/.test(lvl ?? '') && /pin 15, an output/.test(out ?? ''), `refused: ${[none, mis, lvl, out].map((x) => (x ?? 'taken').slice(0, 70))}`);
  return { checks, bad };
}

// H-IOEXPPBH's addresses from the image's bytes (E143 and E146, the bodies with the expanders)
export async function ioexpPbhShapes() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { ioexpPbhInit } = await import('../src/lab/power.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const want = { E143: [0x500540FC, 0x60042E3E, 0x50024095], E146: [0x50055B7E, 0x60042E66, 0x50024172] }[MODEL], image = loadImage(), h = (v) => `0x${(v >>> 0).toString(16)}`;
  if (!want) return { checks, bad };
  const p = ioexpPbhInit(image, IMAGE_BASE, MODEL_INFO.ioexp_irq.init);
  ok(p.init === want[0] && p.task === want[1], `${MODEL}: the PBH expander's init ${h(p.init)}, its task's id word ${h(p.task)}`);
  const broken = new Uint8Array(image), at = runtime(want[2]) - IMAGE_BASE;
  broken[at + 1] ^= 0x04;
  let e = null;
  try { ioexpPbhInit(broken, IMAGE_BASE, MODEL_INFO.ioexp_irq.init); } catch (x) { e = x.message; }
  ok(/0 calls of the body expander's init/.test(e ?? ''), `${MODEL} control: the boot's call broken: ${e ?? 'read'}`);
  return { checks, bad };
}

// a play session with H-IOEXPTASK on the process's model (E143, E146)
export async function ioexpTaskSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { ioexpKeysRead } = await import('../src/lab/play.mjs');
  const image = loadImage(), env = { rom: image, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const ik = ioexpKeysRead(image, MODEL_INFO.uiin_init.ioexp_keys);
  const was = process.env.OM_IOEXP_TASK;
  process.env.OM_IOEXP_TASK = 'native';
  const open = (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    pl.open_session();
    return pl;
  };
  const codes = (r) => (r?.uiin ?? []).map((c) => c.ev);
  const reads = (chip, n) => chip.log.slice(n).filter(([o]) => o === 'read').map(([, g, v]) => `${g.toString(16)}=${v.toString(16)}`).join(' ');
  try {
    {
      const pl = open(null), s = pl.session, lab = s.lab, t = s.ioexp_task, chip = t?.chip;
      try {
        const used = pl.stand_ins_in_use(), w = (g) => chip.log.filter(([o, r]) => o === 'write' && r === g).map(([, , v]) => v).at(-1);
        ok(t && lab.nk.state(t.tid) === 0x4 && s.ioexp_irq === null && s.ioexp_keys_group === ik.group && t.index === 5 && t.transfers >= 60,
          `${MODEL}: H-IOEXPTASK: task ${t?.tid} state 0x${t && lab.nk.state(t.tid).toString(16)}, H-IOEXPIRQ ${JSON.stringify(s.ioexp_irq)}, group ${s.ioexp_keys_group}, index ${t?.index}, transfers at the init ${t?.transfers}`);
        ok([...chip.reset_reads].join() === '217,218,219,98,196' && w(0x62) === 0x5a && [0xdc, 0xdd, 0xde].map(w).join() === '96,192,123' && chip.key_reads === 1,
          `${MODEL}: the init's reads before a write ${[...chip.reset_reads].map((r) => r.toString(16))}, the mark ${w(0x62)}, the pins' mask ${[0xdc, 0xdd, 0xde].map(w)}, UI_IN's key read ${chip.key_reads}`);
        ok(['H-IOEXPTASK', 'S-IOEXPCHIP', 'A-IOEXP-1', 'A-IOEXP-2', 'A-IOEXP-3', 'H-IOEXPPBH', 'S-SIOIIC', 'A-SIOIIC-1'].every((x) => used.includes(x)) && !used.includes('S-IOEXP') && !used.includes('H-IOEXPIRQ'),
          `${MODEL}: in use ${used.filter((x) => /IOEXP|SIO/.test(x))}`);
        const img = () => lab.sim.read(ik.image, ik.bytes), x0 = s.ioexp.taken.length;
        let n = chip.log.length;
        const down = s.key('lvkey', 'down'), r1 = reads(chip, n), b1 = img()[1];
        n = chip.log.length;
        const up = s.key('lvkey', 'up'), r2 = reads(chip, n), b2 = img()[1];
        n = chip.log.length;
        const menu = s.key('menu', 'down'), r3 = reads(chip, n);
        s.key('menu', 'up');
        const after = pl.stand_ins_in_use();
        ok(codes(down).join() === 'EV_PRESS_CUSTOM5_KEY' && codes(up).join() === 'EV_RELEASE_CUSTOM5_KEY' && codes(menu).join() === 'EV_PRESS_MENU_KEY' && (b1 & 2) === 0 && (b2 & 2) === 2,
          `${MODEL}: |o| through the chip: ${codes(down)} / ${codes(up)}, group 3's byte 1 ${b1} then ${b2} (|o|: bit 1); MENU ${codes(menu)}`);
        ok(r1 === '91=40 91=40 7=0 10=11 10=7f 91=0 91=0' && r2 === '91=40 91=40 7=0 10=91 10=7f 91=0 91=0' && r3 === '91=40 91=40 7=0 10=1 10=7f 91=0 91=0' && !chip.low && s.ioexp.taken.slice(x0).length === 0,
          `${MODEL}: the handler's reads over channel 10: ${r1} / ${r2} / ${r3}; the line ${chip.low ? 'low' : 'high'}; requests a stand-in took ${JSON.stringify(s.ioexp.taken.slice(x0))}`);
        ok(!after.includes('S-IOEXP') && !after.includes('H-IOEXPIRQ') && after.includes('H-IOEXPTASK'), `${MODEL}: after the keys, in use ${after.filter((x) => /IOEXP/.test(x))}`);
      } catch (e) { bad.push(`${MODEL} H-IOEXPTASK: ${e.message.slice(0, 600)}`); checks++; }
      pl.close_session();
    }
    // negative control: the chip's line never reaches the SCPU's port
    {
      const pl = open('no-ioexpline'), s = pl.session;
      let stop = null;
      try { s.key('lvkey', 'down'); } catch (e) { stop = e.message; }
      ok(s.ioexp_task && /FIFO still holds 0x00000011/.test(stop ?? ''), `${MODEL} no-ioexpline: ${(stop ?? 'no stop').split('\n')[0].slice(0, 300)}`);
      pl.close_session();
    }
  } finally { if (was === undefined) delete process.env.OM_IOEXP_TASK; else process.env.OM_IOEXP_TASK = was; }
  return { checks, bad };
}

// group 1's keys on the IO expanders with H-IOEXPTASK, on the process's model (E143, E146)
export async function ioexpGpioSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { bytesHex } = await import('../src/util/bytes.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const was = process.env.OM_IOEXP_TASK, h = (v) => `0x${(v >>> 0).toString(16)}`;
  process.env.OM_IOEXP_TASK = 'native';
  const run = async (mutant, body) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    pl.open_session();
    try { body(pl, pl.session, pl.session.lab, pl.session.ioexp_task.chip); } catch (e) { bad.push(`${MODEL} ${mutant ?? 'gpio'}: ${e.message.slice(0, 600)}`); checks++; }
    pl.close_session();
  };
  // an input: S-KEYBITS' pushes of group 1, the chip's operations, the codes decoded, the message it stopped with
  const step = (s, lab, chip, fn) => {
    const k0 = s.keybits_pushes.length, d0 = lab.uiin_decoded.length;
    let stop = null;
    chip.log = [];
    try { fn(); } catch (e) { stop = e.message.split('\n')[0]; }
    return { pushes: s.keybits_pushes.slice(k0).filter(([g]) => g === 1), ops: chip.log.slice(), codes: lab.uiin_decoded.slice(d0).map(([, c]) => c), stop };
  };
  const show = (r) => JSON.stringify({ ...r, ops: r.ops.map(([o, g, v]) => `${o} ${g.toString(16)}=${v.toString(16)}`).join(' '), codes: r.codes.map(h) }).slice(0, 700);
  // the pin moved, then the event: 0x91 bit 0, the pin's masked status and its clear, 0x91 0 at the handler's end
  const through = (r, pin, level, code) => {
    const port = pin >> 3, b = 1 << (pin & 7), has = (o, g, v) => r.ops.some((x) => x[0] === o && x[1] === g && x[2] === v), last = r.ops.filter(([o, g]) => o === 'read' && g === 0x91).at(-1);
    return r.stop === null && !r.pushes.length && has('pin', pin, level) && has('read', 0x91, 1) && has('read', 0xd9 + port, b) && has('write', 0xdc + port, b) && last?.[2] === 0 && r.codes.filter((c) => c === code).length === 1;
  };
  try {
    await run(null, (pl, s, lab, chip) => {
      const used = pl.stand_ins_in_use(), work = Number(s.uiin_init.keys.work);
      ok(!s.keybits_pushes.some(([g]) => g === 1) && s.uiin_init.keys.old === '5ffe' && lab.nk.state(s.ioexp_pbh.tid) === 0x4 && ['H-IOEXPPBH', 'A-IOEXP-3'].every((x) => used.includes(x)) && !used.includes('S-IOEXP'),
        `${MODEL}: the start: S-KEYBITS ${JSON.stringify(s.keybits_pushes)}, group 1 ${s.uiin_init.keys.old}, the PBH's task ${JSON.stringify(s.ioexp_pbh)} state ${lab.nk.state(s.ioexp_pbh.tid)}`);
      for (const [id, pin, code] of [['fw_1711', 19, 0x02021711], ['fw_1712', 20, 0x02021712], ['fw_121c', 14, 0x0202121C]]) {
        const v0 = chip.pins.get(pin), a = step(s, lab, chip, () => s.switch_input(id, 1 - v0)), b = step(s, lab, chip, () => s.switch_input(id, v0));
        ok(through(a, pin, 1 - v0, code) && through(b, pin, v0, code), `${MODEL}: ${id} (pin ${pin}) away ${show(a)}; back ${show(b)}`);
      }
      const shadow = () => (lab.sim.u32(0xA32C5314) >>> 7) & 1, was0 = shadow();
      const o = step(s, lab, chip, () => s.card_input('remove')), s1 = shadow(), i = step(s, lab, chip, () => s.card_input('insert'));
      ok(through(o, 15, 1, 0x02021506) && through(i, 15, 0, 0x02021506) && [was0, s1, shadow()].join() === '0,1,0', `${MODEL}: the card out ${show(o)}; in ${show(i)}; the detect's shadow ${[was0, s1, shadow()]}`);
      const w0 = bytesHex(lab.sim.read(work, 2)), n = s.steps.length, k = step(s, lab, chip, () => s.key('fw_2005', 'down')), sw = step(s, lab, chip, () => s.switch_input('fw_2006', 0));
      ok([k, sw].every((r) => /no battery grip/.test(r.stop ?? '') && !r.ops.length && !r.codes.length && !r.pushes.length) && s.steps.length === n && bytesHex(lab.sim.read(work, 2)) === w0, `${MODEL}: the holder's pins: ${show(k)}; ${show(sw)}`);
    });
    // negative controls: the chip's line kept from the SCPU's port; group 1 left to S-KEYBITS
    await run('no-ioexpline', (pl, s, lab, chip) => {
      const r = step(s, lab, chip, () => s.switch_input('fw_1711', 0));
      ok(/does not hold pin expander 19/.test(r.stop ?? '') && !r.codes.length && !r.pushes.length && chip.low, `${MODEL} no-ioexpline: ${show(r)}`);
    });
    await run('no-giopress', (pl, s, lab, chip) => {
      const r = step(s, lab, chip, () => s.switch_input('fw_1711', 0));
      ok(r.pushes.length === 1 && !r.ops.length && r.codes.includes(0x02021711), `${MODEL} no-giopress: ${show(r)}`);
    });
  } finally { if (was === undefined) delete process.env.OM_IOEXP_TASK; else process.env.OM_IOEXP_TASK = was; }
  return { checks, bad };
}

// the expanders' tasks as the default (docs/hle-gaps/4.7.md 4.7.60), on the process's model (E143, E146), each session
// beside the path before (ioexp_task off, the control)
export async function ioexpDefaultSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const { CONTROLS, Tables } = await import('../src/lab/play.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const image = loadImage(), HOLDER = ['fw_2004', 'fw_2006', 'fw_2005'], NO_GRIP = /not wired \(no battery grip: its pin 0x030000[0-9a-f]{2} /;
  const run = async (task) => {
    const env = { rom: image, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ioexp_task: task };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
    const out = { steps: [], stop: null, pushes: 0 };
    try {
      pl.open_session();
      let s = pl.session, lab = s.lab;
      const pushed = () => s.keybits_pushes.filter(([g]) => g === 1 || g === 3).length;
      const start = () => ({ used: pl.stand_ins_in_use().filter((x) => /IOEXP/.test(x)), pushes: pushed(), screen: s.screen(), tasks: s.ioexp_task ? [s.ioexp_task.tid, s.ioexp_pbh.tid].map((t) => lab.nk.state(t)) : null });
      out.start = start();
      const res = await new PlayApi(pl, { tables: Tables.of(image), frameRgba: () => null }).handle({ method: 'GET', path: '/api/controls', headers: {} });
      const rows = JSON.parse(new TextDecoder().decode(res.body));
      out.rows = HOLDER.map((id) => rows.find((c) => c.id === id)).map((c) => [c.status, c.reason]);
      const step = (what, inp) => {
        const d0 = lab.uiin_decoded.length, f0 = lab.uiin_codes.length;
        let err = null;
        try { pl.run_input(inp); s.camapp.pump(); s.idle_slice(lab.lab_time() + 200e6); } catch (e) { err = e; }
        out.steps.push({ what, codes: lab.uiin_decoded.slice(d0).map(([, c]) => h8(c)), passed: lab.uiin_codes.slice(f0).map(([, c]) => h8(c)), err: err && `${err.name}: ${err.message.split('\n')[0]}`, screen: s.screen() });
        if (err && err.name !== 'ValueError') throw err;
      };
      const wait = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      wait(1000);
      out.rested = s.screen();
      const keys = (list) => { for (const c of list) for (const action of c.kind.endsWith('switch') ? ['down', 'down'] : ['down', 'up']) step(`${c.id} ${action}`, { type: 'key', id: c.id, action }); };
      const own = CONTROLS.filter((x) => x.uiin && [1, 3].includes(x.uiin[0]) && x.status !== 'not-wired');
      keys(own.filter((c) => !HOLDER.includes(c.id)));
      for (const id of ['main', 'sub', 'grip2_main', 'grip2_sub']) for (const detents of [1, -1]) step(`${id} dial ${detents}`, { type: 'dial', id, detents });
      for (const [slot, action] of [[1, 'remove'], [1, 'insert'], [2, 'insert'], [2, 'remove'], [2, 'insert'], [1, 'remove'], [1, 'insert']]) step(`card ${action} ${slot}`, { type: 'card', action, slot });
      keys(own.filter((c) => HOLDER.includes(c.id)));       // (last: the control's 0x2004 opens another screen)
      out.group1 = lab.sim.read(Number(s.uiin_init.keys.work), 2).slice();
      out.pushes = pushed();
      const rec = pl.power('off');
      out.off = { phase: pl.phase, session: pl.session === null, end: rec.power_off?.ready ?? null, frames: rec.power_off?.frames?.map((f) => f.cmd) ?? null };
      for (const op of ['power', 'restart']) {
        pl.control({ op, value: 1 });
        s = pl.session; lab = s.lab;
        out[op] = start();
        step(`menu down after ${op}`, { type: 'key', id: 'menu', action: 'down' });
        step(`menu up after ${op}`, { type: 'key', id: 'menu', action: 'up' });
      }
    } catch (e) { out.stop = e.message.slice(0, 700); }
    pl.close_session();
    return out;
  };
  const n = await run(undefined), o = await run('off');
  if (process.env.IOEXP_SHOW) console.log(JSON.stringify({ n, o }, null, 1));
  const native = (x) => x && ['H-IOEXPTASK', 'S-IOEXPCHIP', 'H-IOEXPPBH'].every((l) => x.used.includes(l)) && !x.used.includes('S-IOEXP') && !x.used.includes('H-IOEXPIRQ') && x.pushes === 0 && x.tasks.join() === '4,4';
  const before = (x) => x && ['S-IOEXP', 'H-IOEXPIRQ'].every((l) => x.used.includes(l)) && !x.used.some((l) => /H-IOEXPTASK|S-IOEXPCHIP|H-IOEXPPBH/.test(l)) && x.pushes === 1 && x.tasks === null;
  ok(n.stop === null && o.stop === null, `${MODEL}: the sessions run to their end: ${n.stop ?? 'ran'}; control ${o.stop ?? 'ran'}`);
  for (const k of ['start', 'power', 'restart']) ok(native(n[k]) && before(o[k]) && n[k].screen === o[k].screen, `${MODEL} ${k}: ${JSON.stringify(n[k])}; control ${JSON.stringify(o[k])}`);
  ok(n.rows?.every(([st, why]) => st === 'not-wired' && /^no battery grip: /.test(why)) && o.rows?.every(([st]) => st === 'decoded'), `${MODEL}: the grip's rows ${JSON.stringify(n.rows)}; control ${JSON.stringify(o.rows)}`);
  // every key and switch of groups 1 and 3, the dials and both card slots: the control's codes, but the grip's keys
  const grip = (x) => HOLDER.some((id) => x.what.startsWith(id)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const differ = n.steps.filter((x, i) => !grip(x) && (x.err !== null || !same(x, o.steps[i]))).map((x) => [x, o.steps.find((y) => y.what === x.what)]);
  ok(n.steps.length > 60 && n.steps.length === o.steps.length && differ.length === 0, `${MODEL}: ${n.steps.length} steps (control ${o.steps.length}), different: ${JSON.stringify(differ).slice(0, 900)}`);
  const g = n.steps.filter(grip), go = o.steps.filter(grip);
  ok(g.length === 6 && g.every((x) => NO_GRIP.test(x.err ?? '') && !x.codes.length) && go.every((x) => x.err === null && x.codes.length === 1), `${MODEL}: the grip's keys: ${JSON.stringify(g)}; control ${JSON.stringify(go)}`);
  ok(n.pushes === 0 && o.pushes > 1, `${MODEL}: S-KEYBITS' pushes of groups 1 and 3: ${n.pushes}; control ${o.pushes}`);
  ok(n.off?.session && n.off.phase === 'off' && n.off.end === 0 && same(n.off, o.off), `${MODEL}: the lever's off: ${JSON.stringify(n.off)}; control ${JSON.stringify(o.off)}`);
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const parts = { units: ioexpUnits, shapes: ioexpShapes, session: ioexpSession, 'keys-units': ioexpKeysUnits, 'keys-shapes': ioexpKeysShapes, 'keys-session': ioexpKeysSession, 'task-units': ioexpTaskUnits, 'pbh-shapes': ioexpPbhShapes, 'task-session': ioexpTaskSession, 'gpio-session': ioexpGpioSession, 'default-session': ioexpDefaultSession };
  const run = which === 'all' ? Object.keys(parts) : [which];
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_ioexp.mjs: ${k}: not ${Object.keys(parts).join(', ')}`); process.exit(2); }
    const r = await parts[k]();
    console.log(`S-IOEXP ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
