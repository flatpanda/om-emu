// The USB cable at the event level (S-USBCABLE; play.mjs usb_input and USB_IDLE; docs/hle-gaps/4.10.md 4.10.1 to
// 4.10.3):
//   usbSession  (firmware; OM_EMU_MODEL, E143 by default) a camapp 1 session (S-TAKEOVER's state 2 is camapp 1's
//               stand-in; the cut below is its) started with the cable in (usb_idle 'in':
//               S-SCPUDEV's PC13 low, active low; E143's default is 'out' since 4.3.md 4.3.28), so a plug is refused
//               first; usb unplug raises PC13, which posts 0x08 {1}; UI_IN decodes
//               the switch 0x0400 (0x02020400) and the code's two consumers, the application's code filter
//               (0x50abb01d) and 0x50b7a2c4's test (0x50b7a2de), each read module 9 once, where S-TAKEOVER's state 2
//               ends them (E143: the GUI stays in its state, no USB select screen); usb plug
//               drops PC13 again (0x08 {0}), decoded and dropped alike; S-USBCABLE is listed; a second plug is refused.
//               Under control camapp 3 (E143's default) the unplug from that start reaches the application as
//               OLY_USB_DISCONNECTED, which calls shutDown(1, 1) from 0x5107f160 (no USB selection: no plug in the
//               session); with the lever on the power-off sequence declines it (the power switch's code 12), and
//               H-POWER refuses the call (docs/hle-gaps/4.3.md 4.3.32, 4.3.43; with the lever off it is followed,
//               unplugOffSessions)
//   usbIdleSessions  (below) sessions started with no cable (USB_IDLE 'out'): the lever's off followed from the
//               application's own shutdown, plug and unplug from there, and the 'in' control
//   usbPlaySession  (below; E143, E146 or E147) the plug and the unplug in playback and in playback's menu
//   node emu/test/test_usbcable.mjs [--play]
const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e instanceof cls) return true; throw e; } };

export async function usbSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { ValueError } = await import('../src/lab/errors.mjs');
  const { POWER_OFF } = await import('../src/lab/power.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  // the cable in at the start (usb_idle 'in', by choice: the default has no cable, E143's since docs/hle-gaps/4.3.md
  // 4.3.28, E146's and E147's since 4.7.md 4.7.23)
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' }, { ...env, usb_idle: 'in' });
  pl.open_session();
  const s = pl.session, lab = s.lab, state0 = lab.state();
  ok(lab.scpu_dev.scan.PC13 === 0 && throwsAs(() => s.usb_input('plug'), ValueError), `${MODEL}: the cable starts in (PC13 low) and a plug is refused`);
  // X 2026-11-23 (E143): the filter 0x50abafce (0x50abb01d) and 0x50b7a2c4 (0x50b7a2de) read module 9, S-TAKEOVER's
  // 2 ends both; the GUI stays in its state and no USB select screen is reached (docs/hle-gaps/4.10.md 4.10.2)
  for (const [action, level, report] of [['unplug', 1, '0x8f'], ['plug', 0, '0x8f']]) {
    const r = pl.run_input({ type: 'usb', action });
    console.log(MODEL, action, JSON.stringify(r.usb), r.error ?? '');
    ok(!r.error && lab.scpu_dev.scan.PC13 === level && r.usb?.frames.includes(report), `${MODEL}: ${action}: PC13 ${level}, its report polled: ${JSON.stringify(r.usb)} ${r.error ?? ''}`);
    ok(r.usb?.uiin_codes.includes('0x2020400'), `${MODEL}: ${action}: UI_IN decoded the switch 0x0400: ${JSON.stringify(r.usb)}`);
    if (MODEL === 'E143') {
      ok(JSON.stringify(r.usb?.module9) === '["0x50abb01d","0x50b7a2de"]',
        `E143: ${action}: the code's two consumers read module 9 once each, 0x50abb01d and 0x50b7a2de (state 2 ends both before their second read): ${JSON.stringify(r.usb?.module9)}`);
      ok(lab.state() === state0, `E143: ${action}: the GUI stays at 0x${state0.toString(16)}: 0x${lab.state().toString(16)}`);
    }
  }
  ok(pl.stand_ins_in_use().includes('S-USBCABLE'), `${MODEL}: S-USBCABLE listed`);
  ok(throwsAs(() => s.usb_input('plug'), ValueError), `${MODEL}: a second plug is refused`);
  pl.close_session();
  // the default (control camapp 3 on E143), the lever on: the unplug's own power-off, which the sequence declines
  // (docs/hle-gaps/4.3.md 4.3.124)
  const p3 = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, { ...env, usb_idle: 'in' });
  p3.open_session();
  const runs = !!p3.session.camapp?.native_tra && p3.session.power_runs();
  if (MODEL === 'E143') ok(runs, 'E143: the default is control camapp 3 with a power-off of its own');
  if (runs) {
    let err = null;
    const s = p3.session, state0 = s.lab.state();
    let calls = 0;
    s.lab.observe(POWER_OFF.shutdown.entry, () => { calls += 1; }, 'test: shutDown');
    try { p3.run_input({ type: 'usb', action: 'unplug' }); } catch (e) { err = e; }
    ok(!err && calls === 1 && p3.session === s && s.lab.state() === state0 && !s.power_off_due() && s.power_off.calls.length === 0,
      `${MODEL} camapp 3: the unplug from a start with the cable in, the lever on: the application's shutDown, which the firmware declines, the session kept at 0x${state0.toString(16)} (0x${s.lab.state().toString(16)}, ${calls} calls): ${err?.message.split('\n')[0] ?? 'no error'}`);
  }
  try { p3.close_session(); } catch { /* the session stopped */ }
  return { checks, bad };
}

// (firmware; a body that runs its power-off, E143 by default) USB_IDLE 'out' (play.mjs; docs/hle-gaps/4.10.md
// 4.10.3), three sessions:
//   the lever's off with no cable: the sub-CPU's PC13 high from the start, an unplug refused, S-SHUTDOWN not listed;
//     the application calls shutDown(1, 1) itself in the lever's step (E143 from 0x5107f160) and startShutDown once
//     (E143 from 0x50abe7e7), H-POWER follows it to the last write: 0x85 {1, 0, 0} answered, the request word 127,
//     S-SCPUDEV in standby (PC13 high at its 0x85 handler's message 6), the session closed
//   plug then unplug from 'out': PC13 low then high, each reported (0x8f) and decoded as 0x02020400; under camapp 1 on
//     E143 the two module-9 reads 0x50abb01d and 0x50b7a2de each time (S-TAKEOVER's state 2 ends both, camapp 1's
//     stand-in) and the GUI kept; under the default (control camapp 3 on E143) the GUI kept and no shutDown at the
//     unplug (the plug's OLY_USB_CONNECTED leaves a USB selection, so OLY_USB_DISCONNECTED makes no power-off,
//     docs/hle-gaps/4.3.md 4.3.32); a second unplug refused
//   the control, 'in', under camapp 1: the lever's off through S-SHUTDOWN as before (no follow, the sub-CPU in
//     bkground); under control camapp 3 the lever's off with the cable in makes no power-off (test_scpu.mjs
//     keptOnSession), so S-SHUTDOWN is camapp 1's (and 2's) stand-in there
export async function usbIdleSessions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { ValueError } = await import('../src/lab/errors.mjs');
  const { POWER_OFF } = await import('../src/lab/power.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  if (MODEL === 'E143') ok(!!MODEL_INFO.power_native, 'E143: models.mjs gives power_native');
  if (!MODEL_INFO.power_native) return { checks, bad, skipped: [`${MODEL}: no native power-off`] };
  // a Player whose sessions start at the USB level given (OM_USB_IDLE, read at each session's start)
  const open = (idle, camapp = undefined) => {
    const was = process.env.OM_USB_IDLE;
    process.env.OM_USB_IDLE = idle;
    try {
      const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(camapp && { camapp }) }, env);
      pl.open_session();
      return pl;
    } finally { if (was === undefined) delete process.env.OM_USB_IDLE; else process.env.OM_USB_IDLE = was; }
  };
  const OFF_FRAMES = JSON.stringify([{ cmd: '0x85', data: '010000', reply: '0585010001' }]);
  // the lever's off with no cable
  {
    const pl = open('out'), s = pl.session, dev = s.lab.scpu_dev, used = pl.stand_ins_in_use();
    ok(s.usb_idle === 'out' && dev.scan.PC13 === 1 && throwsAs(() => s.usb_input('unplug'), ValueError) && !used.includes('S-SHUTDOWN') && used.includes('H-POWER'),
      `${MODEL} out: PC13 high at the start (${dev.scan.PC13}), an unplug refused, S-SHUTDOWN not listed: ${used.filter((x) => /POWER|SHUTDOWN/.test(x))}`);
    let rec = null, err = null;
    try { rec = pl.power('off'); } catch (e) { err = e; }
    const off = rec?.power_off, follow = off?.follow ?? [];
    console.log(MODEL, 'out: lever off', JSON.stringify(off), err?.message.split('\n')[0] ?? '');
    const sd = follow.filter((c) => c.fn === 'shutDown'), st = follow.filter((c) => c.fn === 'startShutDown');
    ok(!err && sd.length === 1 && st.length === 1 && sd[0].mode === 1 && sd[0].reason === 1,
      `${MODEL} out: the application's shutDown(1, 1) and startShutDown once each: ${JSON.stringify(follow)} ${err?.message.split('\n')[0] ?? ''}`);
    if (MODEL === 'E143') {
      ok(/disasm 0x5107f160/.test(sd[0]?.from) && /disasm 0x50abe7e7/.test(st[0]?.from),
        `E143 out: shutDown from 0x5107f160, startShutDown from 0x50abe7e7: ${JSON.stringify(follow)}`);
    }
    ok(JSON.stringify(off?.frames) === OFF_FRAMES && off?.request_word === 127 && off?.ready === 0 && off?.scpu.power === 'standby' && pl.session === null && pl.phase === 'off',
      `${MODEL} out: 0x85 {1, 0, 0} answered, the request word 127, pin 102 low, the sub-CPU in standby, the session closed (${pl.phase}): ${JSON.stringify(off)}`);
  }
  // plug, then unplug, from 'out': under camapp 1, then under the body's default
  for (const camapp of ['1', undefined]) {
    const pl = open('out', camapp), s = pl.session, lab = s.lab, state0 = lab.state(), c3 = !!s.camapp?.native_tra, tag = `${MODEL} out${c3 ? ' camapp 3' : ''}`;
    const shut = [];
    if (MODEL === 'E143') ok(c3 === (camapp === undefined), `E143 out: control camapp 3 by default, not with --camapp 1: ${c3} (${camapp ?? 'default'})`);
    if (c3) lab.observe(POWER_OFF.shutdown.entry, () => shut.push(lab.lab_time()), 'test: shutDown');
    for (const [action, level] of [['plug', 0], ['unplug', 1]]) {
      const r = pl.run_input({ type: 'usb', action });
      console.log(tag + ':', action, JSON.stringify(r.usb), r.error ?? '');
      ok(!r.error && lab.scpu_dev.scan.PC13 === level && r.usb?.frames.includes('0x8f') && r.usb?.uiin_codes.includes('0x2020400'),
        `${tag}: ${action}: PC13 ${level}, its report polled and decoded as 0x02020400: ${JSON.stringify(r.usb)} ${r.error ?? ''}`);
      if (MODEL === 'E143' && !c3) {
        ok(JSON.stringify(r.usb?.module9) === '["0x50abb01d","0x50b7a2de"]' && lab.state() === state0,
          `${tag}: ${action}: module 9 read at 0x50abb01d and 0x50b7a2de, the GUI at 0x${state0.toString(16)}: ${JSON.stringify(r.usb?.module9)}, 0x${lab.state().toString(16)}`);
      }
      if (c3) ok(lab.state() === state0 && !shut.length, `${tag}: ${action}: the GUI at 0x${state0.toString(16)} (0x${lab.state().toString(16)}), no shutDown (${shut.length})`);
    }
    ok(throwsAs(() => s.usb_input('unplug'), ValueError) && pl.stand_ins_in_use().includes('S-USBCABLE'), `${tag}: a second unplug refused, S-USBCABLE listed`);
    pl.close_session();
  }
  // the control: 'in', camapp 1 (S-SHUTDOWN's stand-in)
  {
    const pl = open('in', '1'), s = pl.session, used = pl.stand_ins_in_use();
    let rec = null, err = null;
    try { rec = pl.power('off'); } catch (e) { err = e; }
    const off = rec?.power_off;
    ok(s.usb_idle === 'in' && used.includes('S-SHUTDOWN') && !err && off && !off.follow && JSON.stringify(off.frames) === OFF_FRAMES && off.scpu.power === 'bkground' && off.request_word === 127,
      `${MODEL} in: the lever's off through S-SHUTDOWN, the sub-CPU in bkground: ${JSON.stringify(off)} ${err?.message.split('\n')[0] ?? ''}`);
  }
  return { checks, bad };
}

// (firmware; E143's default, control camapp 3, with a body that runs its power-off; docs/hle-gaps/4.3.md 4.3.43) the
// unplug's power-off, three sessions:
//   the lever's off with the cable in (usb_idle 'in'): the camera stays on (4.3.32: no S-SHUTDOWN, no 0x85, the
//     session kept); the unplug then reaches the application as OLY_USB_DISCONNECTED with no USB selection, which calls
//     shutDown(1, 1) from 0x5107f160 and startShutDown from 0x50abe7e7 in the unplug's step; api_system's power-off
//     sequence finds no listed code at its active level and H-POWER follows the power-off to its last write: the
//     unplug's 0x8f, then 0x85 {1, 0, 0} answered, the request word 127, pin 102 low, the sub-CPU in standby, the
//     session closed (phase off)
//   the control, the lever on: the same call, which the sequence declines (0x50044ca8's check 0x5014c7ee answers the
//     power switch's code 12 and the sequence leaves at 0x50044e0a with no 0x85): with the
//     follow of a declined power-off kept, startShutDown's failure path reads module 9 at 0x50ce6f8b, which on E143's default
//     (TAKE's native route, S-TAKEOVER's kind 0 lists it) runs on: no 0x85, the follow ends at its limit with no last
//     write (the camera stays on); under --take stand-in the run stops at that read (S-TAKEOVER's scope); by default
//     the follow is emptied and the session goes on (usbSession)
//   the control, a plug in the session (usb_idle 'out'): plug, the lever's off (kept on), unplug: the plug's USB
//     selection, so no shutDown and the session kept, the GUI where it was; the lever's on, then its off with the cable
//     out: the follow armed at the unplug takes the application's shutdown to its last write, its record counted from
//     the lever's step (0x85 alone)
export async function unplugOffSessions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { POWER_OFF } = await import('../src/lab/power.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  if (MODEL !== 'E143') return { checks, bad, skipped: [`${MODEL}: the unplug's power-off is read on E143's default`] };
  ok(!!MODEL_INFO.power_native, 'E143: models.mjs gives power_native');
  if (!MODEL_INFO.power_native) return { checks, bad };
  const open = (idle, take = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(take ? { take } : {}) }, { ...env, usb_idle: idle });
    pl.open_session();
    return pl;
  };
  const OFF_FRAMES = [{ cmd: '0x85', data: '010000', reply: '0585010001' }];
  // api_system's power-off sequence: its check's return (0x50044d15: the code at its active level, or 0) and its exit
  // without the power-off (0x50044e0a)
  const SEQ_CHECK_RET = 0x50044D15, SEQ_DECLINE = 0x50044E0A;
  const seqWatch = (lab) => {
    const t = { checks: [], declined: 0 };
    lab.observe(SEQ_CHECK_RET, (l, r) => t.checks.push(r.d0 >>> 0), 'test: the sequence\'s check');
    lab.observe(SEQ_DECLINE, () => { t.declined += 1; }, 'test: the sequence declines');
    return t;
  };
  // the lever's off with the cable in, then the unplug
  {
    const pl = open('in'), s = pl.session, seq = seqWatch(s.lab), f0 = s.lab.scpu_dev.frames.length;
    const lever = pl.power('off'), frames = s.lab.scpu_dev.frames.slice(f0).map((f) => f.cmd);
    ok(pl.session === s && lever?.kept_on && lever.power_off === null && s.lever_off() && !frames.includes('0x85') && !pl.stand_ins_in_use().includes('S-SHUTDOWN'),
      `${MODEL}: the lever's off with the cable in keeps the session, no 0x85, S-SHUTDOWN not listed: ${JSON.stringify(lever?.kept_on)} ${s.lever_off()} ${JSON.stringify(frames)} ${pl.stand_ins_in_use().filter((x) => /POWER|SHUTDOWN/.test(x))}`);
    let rec = null, err = null;
    try { rec = pl.run_input({ type: 'usb', action: 'unplug' }); } catch (e) { err = e; }
    const off = rec?.power_off, follow = off?.follow ?? [];
    console.log(MODEL, 'lever off, unplug', JSON.stringify(off), err?.message.split('\n')[0] ?? '');
    const sd = follow.filter((c) => c.fn === 'shutDown'), st = follow.filter((c) => c.fn === 'startShutDown');
    ok(!err && sd.length === 1 && st.length === 1 && sd[0].mode === 1 && sd[0].reason === 1 && /disasm 0x5107f160/.test(sd[0].from) && /disasm 0x50abe7e7/.test(st[0].from),
      `${MODEL}: the unplug: the application's shutDown(1, 1) from 0x5107f160 and startShutDown from 0x50abe7e7 once each: ${JSON.stringify(follow)} ${err?.message.split('\n')[0] ?? ''}`);
    ok(JSON.stringify(seq.checks) === '[0]' && seq.declined === 0, `${MODEL}: the sequence's check finds no code at its active level, no decline: ${JSON.stringify(seq)}`);
    ok(JSON.stringify(off?.frames) === JSON.stringify([{ cmd: '0x8f', data: '', reply: '04080100' }, ...OFF_FRAMES]) && off?.request_word === 127 && off?.ready === 0 && off?.scpu.power === 'standby',
      `${MODEL}: the unplug's report, then 0x85 {1, 0, 0} answered, the request word 127, pin 102 low, the sub-CPU in standby: ${JSON.stringify(off)}`);
    ok(rec?.usb?.cable === 'out' && pl.session === null && pl.phase === 'off', `${MODEL}: the session closed after the unplug (${pl.phase})`);
  }
  // the control: the lever on, on E143's default (TAKE's native route) and under --take stand-in
  for (const take of [null, 'stand-in']) {
    const pl = open('in', take), s = pl.session, lab = s.lab, seq = seqWatch(lab), native = s.opts.take === 'native', tag = `${MODEL} lever on${take ? `, --take ${take}` : ''}`;
    let m9 = 0;
    if (native) lab.observe(0x50CE6F8B, () => { m9 += 1; }, 'test: the components\' module-9 read');
    s.unplug_done = () => { s.unplugging = false; };   // (the power-off is not taken as declined: play.mjs unplug_power)
    s.power_arm(true);
    const f0 = lab.scpu_dev.frames.length;
    let err = null;
    try { s.usb_input('unplug'); s.power_down(); } catch (e) { err = e; }
    const calls = s.power_off.calls.map((c) => c.fn);
    console.log(tag, 'unplug', JSON.stringify(seq), JSON.stringify(calls), err?.message.split('\n')[0] ?? '');
    ok(JSON.stringify(calls) === '["shutDown","startShutDown"]' && JSON.stringify(seq.checks) === '[12]' && seq.declined === 1,
      `${tag}: shutDown and startShutDown, the sequence's check answers the power switch's 12 and it declines: ${JSON.stringify(calls)} ${JSON.stringify(seq)}`);
    // on the native route the reader 0x50ce6f8b is in S-TAKEOVER's list (kind 0, docs/hle-gaps/4.1.md 4.1.31), so
    // startShutDown's failure path runs on and the camera stays on: the follow finds no last write at its limit
    const stop = native ? /H-POWER \(the application's shutdown\): the power-off had not reached its last write/ : /S-TAKEOVER scope: module 9 state read from .*0x50ce6f8b/;
    ok(native === !take && stop.test(err?.message ?? '') && (!native || m9 > 0) && !lab.scpu_dev.frames.slice(f0).some((f) => f.cmd === '0x85'),
      `${tag}: ${native ? 'startShutDown\'s failure path reads module 9 at 0x50ce6f8b (listed on the native route), no power-off: the follow\'s limit (${m9} reads)' : 'the run stops at the module-9 read 0x50ce6f8b on startShutDown\'s failure path'}, no 0x85: ${err?.message.split('\n')[0] ?? 'no error'}`);
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  // the control: a plug in the session
  {
    const pl = open('out'), s = pl.session, lab = s.lab, state0 = lab.state(), shut = [];
    lab.observe(POWER_OFF.shutdown.entry, () => shut.push(lab.lab_time()), 'test: shutDown');
    const plug = pl.run_input({ type: 'usb', action: 'plug' });
    const lever = pl.power('off');
    const unplug = pl.run_input({ type: 'usb', action: 'unplug' });
    ok(!plug.error && lever?.kept_on && !unplug.error && !unplug.power_off && !shut.length && pl.session === s && lab.state() === state0,
      `${MODEL} plug: the lever's off kept on, the unplug makes no shutDown, the session kept at 0x${state0.toString(16)}: ${shut.length} 0x${lab.state().toString(16)} ${unplug.error ?? ''}`);
    const on = pl.power('on');
    let rec = null, err = null;
    try { rec = pl.power('off'); } catch (e) { err = e; }
    const off = rec?.power_off, follow = off?.follow ?? [];
    console.log(MODEL, 'plug control: lever on, off', JSON.stringify(off), err?.message.split('\n')[0] ?? '');
    ok(on && !err && follow.length === 2 && shut.length === 1 && JSON.stringify(off?.frames) === JSON.stringify(OFF_FRAMES) && off?.scpu.power === 'standby' && pl.session === null && pl.phase === 'off',
      `${MODEL} plug: the lever's on, then its off with the cable out: the application's shutdown followed to its last write, 0x85 alone: ${JSON.stringify(off)} ${err?.message.split('\n')[0] ?? ''}`);
  }
  return { checks, bad };
}

// (firmware; E143, E146 or E147, control camapp 3) the cable plugged in and pulled out while a picture is played back and
// in playback's menu: in playback the switch's code reaches the components' two reads of module 9 at E143's 0x50d778c6
// and 0x50d778d6, in the menu the two at 0x50d78459 and 0x50d78469 (the listed readers of S-TAKEOVER's guard, play.mjs
// USB_CMP_MODULE9_READERS), each the components' 0; the GUI stays where it was, and MENU then closes the menu. The
// control, control camapp 1 on E143: the same plug reads S-TAKEOVER's own 2 there, and the guard stops it
export async function usbPlaySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const open = (opts) => openSession({ model: MODEL, nvram: 'off', out: null, ...opts, say: () => {} });
  const step = (s, tok) => {
    const n = s.player.session.lab.module9_reads.length, r = s.step(tok), { lab } = s.player.session;
    ok(r.ok, `${MODEL}: ${tok}: ${r.error}`);
    return { state: lab.state(), reads: lab.module9_reads.slice(n).map(([, x]) => x) };
  };
  const PLAY = [A(0x50D778C6), A(0x50D778D6)], MENU = [A(0x50D78459), A(0x50D78469)];
  const s = await open({});
  try {
    for (const tok of ['scene:on', 's2', 'wait:2500']) step(s, tok);
    for (const [key, want, not] of [['play', PLAY, MENU], ['menu', MENU, PLAY]]) {
      step(s, key);
      const at = step(s, 'wait:900').state;
      for (const tok of ['usb:plug', 'usb:unplug']) {
        const r = step(s, tok);
        ok(want.every((x) => r.reads.includes(x)) && !not.some((x) => r.reads.includes(x)) && r.state === at,
          `${MODEL}: ${tok} after ${key}: module 9 read at ${want.map((x) => '0x' + x.toString(16))}, the GUI at 0x${at.toString(16)}: ${r.reads.map((x) => '0x' + x.toString(16))}, 0x${r.state.toString(16)}`);
      }
    }
    step(s, 'menu');
    const shut = step(s, 'wait:900').state;
    ok(shut === 0x0108, `${MODEL}: MENU then goes back to shooting: 0x${shut.toString(16)}`);
  } finally { s.close(); }
  if (MODEL === 'E143') {
    const c = await open({ camapp: '1' });
    try {
      step(c, 'play');
      const r = c.step('usb:plug');
      ok(!r.ok && /S-TAKEOVER scope: module 9 state read from .*0x50d778c6/.test(r.error ?? ''), `E143, control: under control camapp 1 the read of S-TAKEOVER's 2 stops: ${r.error}`);
    } finally { c.close(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let n = 0;
  const all = [['USB cable', usbSession], ['USB idle out', usbIdleSessions], ['USB unplug power-off', unplugOffSessions], ['USB cable in playback', usbPlaySession]];
  for (const [name, fn] of process.argv.includes('--play') ? all.slice(-1) : all) {
    const r = await fn();
    for (const b of r.bad) console.log('FAIL', b);
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks} ok${r.skipped?.length ? ` (skipped: ${r.skipped.join('; ')})` : ''}`);
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
