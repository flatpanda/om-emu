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
//   node emu/test/test_ioexp.mjs [units|shapes|session]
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
  for (const route of [true, false]) {
    const tag = route ? 'camapp 3 (S-TAKEPIC)' : 'control camapp 1';
    const pl = new Player(args, env);
    if (route) { pl.camapp_components = true; pl.camapp_native_tra = true; pl.take_reply = true; }
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      idle(1000);
      const movie = s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE');
      const n0 = s.ioexp.taken.length;
      s.ioexp.take_log();                            // (the bring-up's: UI_IN's key read, 4.7.27, and the PBH's writes)
      let stop = null;
      try { s.switch_input('mode_dial', movie); s.camapp.pump(); idle(2000); } catch (e) { stop = e.message; }
      const body = s.ioexp.taken.slice(n0).filter((x) => x.expander === 'body');
      const log = s.ioexp.take_log().map(([, t]) => t).filter((t) => t.startsWith('body'));
      if (route) {
        ok(body.length === 2 && body.every((x) => x.cmd === 1 && /disasm 0x50056058/.test(x.from)) && log.length === 2 && log.every((t) => /pins 0x00040000, word \d+\) .*: no callback$/.test(t)) && s.ioexp.pending.length === 0,
          `${tag}: the dial's Movie writes the body expander's pin 18 twice with no callback (${JSON.stringify(body)}, ${JSON.stringify(log)}), nothing due (${s.ioexp.pending.length})`);
        const rx = lab.sim.m.devices.audio.status().rx;
        ok(stop === null && s.status().mode_dial === movie && rx?.starts === 1 && rx.running,
          `${tag}: the session then goes on through AUD_MAIN's RX open, the port's RX recording (${JSON.stringify(rx)}): ${stop?.split('\n').filter((l) => /stopped|audio-port|S-IOEXP/.test(l)).join(' | ').slice(0, 400)}`);
      } else {
        ok(body.length === 0 && stop === null && s.status().mode_dial === movie, `${tag}: the dial's Movie makes no body request (${JSON.stringify(body)}) and the session goes on (${stop?.slice(0, 200)}), dial ${s.status().mode_dial}`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); checks++; }
    pl.close_session();
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const parts = { units: ioexpUnits, shapes: ioexpShapes, session: ioexpSession };
  const run = which === 'all' ? Object.keys(parts) : [which];
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_ioexp.mjs: ${k}: not units, shapes or session`); process.exit(2); }
    const r = await parts[k]();
    console.log(`S-IOEXP ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
