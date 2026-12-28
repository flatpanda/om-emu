// The eye sensor / LV switch on the E144 family's bodies (docs/model-survey.md finding 170; src/fw/facts.mjs
// switchReaders, twoReads and resendReturn, src/lab/play.mjs live_switch, connect and display_input):
//   eyeswitchUnits    (firmware-free) the three rules on made-up code: the two switch methods in both register forms,
//                     one alone refused; ChangeOutline's first read with d16 and d32 calls, two refused; the send's
//                     return, two sends or none refused; and the bodies: E144, E139, E134, E137, E125, E140 and E130
//                     have the return and two readers, and the five without an EVF are the ones the test names
//   eyeswitchSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs each in a process of its own). With an
//                     EVF: from the shooting screen the eye sensor to the EVF, MENU and PLAY there and back, the eye
//                     sensor to the TFT, LV both ways, every check of live_switch on: the device, the panel's size, the
//                     screen, the frame a session started on the EVF shows and each display's frame kept, the palette
//                     request's return and the connect message at the build's index; the eye sensor's driver in use
//                     (S-EYEPROX), S-EYEWORD on none. Also from the start's clock prompt (panel 206): to the shooting
//                     screen, which the driver's event brings at once (docs/hle-gaps/4.7.md 4.7.72). With no-eyedriver,
//                     the event inside the switch: to the shooting screen on E144 and E139, to the prompt built again on
//                     E134 and, by the application's timer (H-PROMPTREST), on E137, E125, E140 and E130, there with two
//                     controls: no-prompt-rest, and a prompt that never comes back. Controls, a session each:
//                     resend-return (another return expected) stops at H-RESEND; no-switch-readers stops at the module-9
//                     check; on the four bodies whose index is not 131, k3-connect-131 stops at H-CONNECT. With no EVF
//                     (E142, E133, E145, E129, E132): the eye sensor and LV refused by name, the session running on, and
//                     no start on the EVF
//   node emu/test/test_eyeswitch.mjs [--units] [--session]     (OM_EMU_MODEL=... for the session)
const J = JSON.stringify;
export const EYE_BODIES = ['E144', 'E139', 'E134', 'E137', 'E125', 'E140', 'E130'], NO_EVF = ['E142', 'E133', 'E145', 'E129', 'E132'];
const INDEX_129 = ['E137', 'E125', 'E140', 'E130'];
// the panel a switch at the clock prompt ends on without the eye sensor's driver (no-eyedriver): the shooting screen,
// or the prompt (206) built again, on the four of PROMPT_REST by the application's timer after the step (H-PROMPTREST)
const FROM_PROMPT = { E144: 10, E139: 10, E134: 206, E137: 206, E125: 206, E140: 206, E130: 206 }, PROMPT_REST = ['E137', 'E125', 'E140', 'E130'];

export async function eyeswitchUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  const { switchReaders, twoReads, resendReturn } = await import('../src/fw/facts.mjs');
  const { FACTS, PORTS } = await import('../src/fw/ports.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const D = 0x50000000, GET = 0x700;
  // an image of nops with the parts written into it; a call of `to` at `at` (d16: 5 bytes, d32: 7)
  const image = (...parts) => { const img = new Uint8Array(0x800).fill(0xcb); for (const [at, bytes] of parts) img.set(bytes, at); return img; };
  const call = (at, to, wide = false) => { const d = to - at; return wide ? [0xdd, d & 255, d >> 8 & 255, d >> 16 & 255, d >> 24 & 255, 0x80, 0x0c] : [0xcd, d & 255, d >> 8 & 255, 0x80, 0x0c]; };
  // the switch's method at `at`: [bytes, the read's return address]
  const method = (at, d3, wide) => {
    const head = d3 ? [0x08, 0xa8, 0xc9, 0x03, 0x8e, 0x80, 0x09] : [0x08, 0xa8, 0xc9, 0x04, 0x8a, 0x01, 0x80, 0x09];
    const c = call(at + head.length, GET, wide);
    const tail = d3 ? [0xa0, 2, 0xc8, 6, 0xa0, 4, 0xc9, 3, 0x8e, 0x88, 0xdf, 0xc0, 0x0c] : [0xa0, 2, 0xc8, 6, 0xa0, 4, 0xc9, 4, 0x8a, 1, 0x88, 0xdf, 0x80, 0x08];
    return [[...head, ...c, ...tail], D + at + head.length + c.length];
  };
  const [m1, r1] = method(0x100, false, false), [m2, r2] = method(0x200, true, true);
  const both = image([0x100, m1], [0x200, m2]);
  ok(J(switchReaders(both, [D + 0x80, r1, r2])) === J([r1, r2]), `the two methods' reads, in both forms: ${J(switchReaders(both, [D + 0x80, r1, r2]))}`);
  ok(J(switchReaders(image(), [D + 0x80])) === '[]', 'none where no method asks module 9');
  ok(/1 module-9 reads/.test(thrown(() => switchReaders(image([0x100, m1]), [r1, r2])) ?? ''), 'one method alone is refused');
  // a test that reads twice at `at`: [bytes, first return, second return]
  const second = [0xa0, 3, 0xc8, 5, 0xcc];
  const twice = (at, wide) => {
    const a = [0x80, 0x09, ...call(at + 2, GET, wide)], b = [0xa0, 2, 0xc8, wide ? 0x12 : 0x10, 0x80, 0x09];
    const c = call(at + a.length + b.length, GET, wide);
    return [[...a, ...b, ...c, ...second, 0xa8, 0], D + at + a.length, D + at + a.length + b.length + c.length];
  };
  const [t1, a1, b1] = twice(0x300, false), [t2, a2, b2] = twice(0x400, true);
  ok(twoReads(image([0x300, t1]), [a1, b1], second) === a1 && twoReads(image([0x400, t2]), [a2, b2], second) === a2, 'the first of two reads, d16 and d32 calls');
  ok(twoReads(image([0x300, t1]), [a1, b1], [0xa0, 1]) === undefined, 'none where the second compare differs');
  ok(/2 module-9 tests/.test(thrown(() => twoReads(image([0x300, t1], [0x400, t2]), [a1, b1, a2, b2], second)) ?? ''), 'two such tests are refused');
  // the request at 0x10 calls the send at 0x400, which calls the kernel's at 0x600 before its return
  const RQ = D + 0x10, SEND = D + 0x400, SYNC = D + 0x600, ret = [0xdf, 0, 4];
  const rq = [0x40, call(0x40, 0x400)], sn = [0x410, call(0x410, 0x600, true)], end = [0x430, ret];
  ok(resendReturn(image(rq, sn, end), RQ, SEND, SYNC) === D + 0x417, 'the return of the send\'s own call');
  ok(/want one$/.test(thrown(() => resendReturn(image(rq, end), RQ, SEND, SYNC)) ?? ''), 'a send that makes no kernel send is refused');
  ok(/2 calls of the kernel's send/.test(thrown(() => resendReturn(image(rq, sn, [0x420, call(0x420, 0x600)], end), RQ, SEND, SYNC)) ?? ''), 'and one that makes two');
  ok(/0 calls of the synchronous send/.test(thrown(() => resendReturn(image(sn, end), RQ, SEND, SYNC)) ?? ''), 'and a request that does not call it');
  for (const m of EYE_BODIES) {
    const f = FACTS[m];
    ok(Number.isInteger(f.dispq?.resend) && PORTS[m][0x503EC117] === f.dispq.resend && f.app.module9_switch.length === 2, `${m}: the send's return and the two readers: ${J([f.dispq?.resend, PORTS[m][0x503EC117], f.app.module9_switch])}`);
  }
  const none = Object.entries(MODELS).filter(([, m]) => m.checked !== undefined && m.panels?.evf === null).map(([k]) => k).sort();
  ok(J(none) === J([...NO_EVF].sort()), `the bodies without an EVF: ${J(none)}`);
  return { checks, bad };
}

async function open(more = {}, lens = undefined) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...more },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} }, ...(lens ? { lens } : {}) });
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(100); pl.run_input({ type: 'key', id, action: 'up' }); idle(700); };
  const look = () => { const f = s.frame('boundary'); return { device: s.device, size: [f[0], f[1]], state: lab.state(), sha: createHash('sha256').update(Uint32Array.from(f[2])).digest('hex').slice(0, 16) }; };
  // the shooting screen after the start. The native lens (E144) ends the start's clock prompt itself, before the
  // application's start is through, and the screen's last item comes later than with S-LENS: a frame that stays for
  // 2 s of lab time
  const shooting = () => {
    idle(1000);
    press('s1');
    if (s.lens) for (let i = 0, still = 0, was = look().sha; i < 20 && still < 4; i++) { idle(500); const now = look().sha; still = now === was ? still + 1 : 0; was = now; }
    return look();
  };
  return { pl, s, lab, idle, press, look, shooting, colours: () => new Set(s.frame('boundary')[2]).size, panel: () => lab.panels.at(-1)?.[1] };
}
const close = (o) => { try { o.pl.close_session(); } catch { /* closed */ } };
const message = (f) => { try { f(); return null; } catch (e) { return `${e.constructor.name}: ${e.message}`.slice(0, 400); } };

export async function eyeswitchSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  if (NO_EVF.includes(MODEL)) {
    const o = await open();
    o.idle(500);
    const before = o.look(), said = [];
    for (const [id, input] of [['eye', { type: 'key', id: 'eye', action: 'down' }], ['eye', { type: 'switch', id: 'eye', value: 1 }], ['lv', { type: 'key', id: 'lv', action: 'down' }]]) said.push([id, message(() => o.pl.run_input(input))]);
    ok(said.every(([, m]) => m !== null && m.startsWith('ValueError: ') && m.endsWith(`not wired (${MODEL} has no EVF)`)), `${MODEL}: the eye sensor and LV refused by name: ${J(said)}`);
    ok(J(o.look()) === J(before), `${MODEL}: nothing changed: ${J([before, o.look()])}`);
    const run = message(() => { o.press('s1'); });
    ok(run === null && o.s.device === 'tft', `${MODEL}: the session runs on: ${run}`);
    // the black frame with no output (play.mjs dark_frame; nothing found turns a TG's output off, so it is asked for here)
    // has the composite's size: 1440 x 480 and 960 x 480 on the TGs, whose entries' panel sizes are others or none
    const dark = message(() => { const [w, h, words] = o.s.dark_frame('boundary', false); if (J([w, h]) !== J(before.size) || words.length !== w * h) throw new Error(`${w} x ${h}, ${words.length} words`); });
    ok(dark === null, `${MODEL}: the black frame is the composite's ${before.size.join(' x ')}: ${dark}`);
    close(o);
    let evf = null;
    try { close(await open({ device: 'evf' })); } catch (e) { evf = `${e.constructor.name}: ${e.message}`; }
    ok(evf === `ValueError: --device evf: ${MODEL} has no EVF`, `${MODEL}: no start on the EVF: ${evf}`);
    return { checks, bad, notes };
  }
  if (!EYE_BODIES.includes(MODEL)) return { checks: 1, bad: [`${MODEL}: not a body of this test (${[...EYE_BODIES, ...NO_EVF].join(', ')})`], notes };
  // what the EVF shows on a session started on it, more than a cleared screen's one or two colours (18 or 19, X)
  const e = await open({ device: 'evf' }), evf = e.shooting(), colours = e.colours();
  ok(evf.device === 'evf' && evf.state === 0x0108 && e.panel() === 10 && J(evf.size) === J(MODEL_INFO.panels.evf) && colours > 9, `${MODEL}: the shooting screen of a start on the EVF, ${colours} colours: ${J([evf, e.panel()])}`);
  close(e);
  const o = await open(), tft = o.shooting(), rec = [];
  ok(tft.state === 0x0108 && o.panel() === 10 && J(tft.size) === J(MODEL_INFO.panels.tft), `${MODEL}: the shooting screen on the TFT: ${J([tft, o.panel()])}`);
  const eye = (value) => () => rec.push(o.pl.run_input({ type: 'switch', id: 'eye', value })), lv = () => rec.push(o.pl.run_input({ type: 'key', id: 'lv', action: 'down' }));
  for (const [name, fn, want] of [['eye 1', eye(1), 'evf'], ['MENU, MENU, PLAY, PLAY', () => { for (const k of ['menu', 'menu', 'play', 'play']) o.press(k); }, 'evf'],
    ['eye 0', eye(0), 'tft'], ['LV', lv, 'evf'], ['LV again', lv, 'tft']]) {
    const m = message(fn);
    if (m === null) o.idle(700);
    const l = m === null ? o.look() : null;
    // the menu and playback on the way may leave another frame of the same screen (the battery's, the card's), so the
    // frame is held to the start's at the switches alone
    const same = l !== null && (want === 'tft' ? l.sha === tft.sha : !['eye 1', 'LV'].includes(name) || l.sha === evf.sha);
    ok(m === null && l.device === want && J(l.size) === J(MODEL_INFO.panels[want]) && l.state === 0x0108 && o.panel() === 10 && same, `${MODEL}: ${name}: the ${want.toUpperCase()}, the shooting screen, its frame: ${m ?? J([l, o.panel(), tft.sha, evf.sha])}`);
    if (m !== null) break;
  }
  const sw = rec.map((r) => r.switch), hex = (v) => '0x' + v.toString(16).padStart(8, '0'), index = INDEX_129.includes(MODEL) ? 129 : 131;
  ok(sw.length === 4 && sw.every((x) => x.resend.length === 1 && parseInt(x.resend[0][2], 16) === FACTS[MODEL].dispq.resend), `${MODEL}: each switch's palette request returns to ${hex(FACTS[MODEL].dispq.resend)}: ${J(sw.map((x) => x.resend))}`);
  ok(rec.length === 4 && rec.every((r) => J(r.indices) === J([index])), `${MODEL}: the connect message at the build's index ${index}: ${J(rec.map((r) => r.indices))}`);
  const read = new Set(sw.flatMap((x) => x.module9_reads.map((a) => parseInt(a, 16)))), own = FACTS[MODEL].app.module9_switch;
  ok(read.has(own[0]), `${MODEL}: the switches read module 9 at the first of its own two readers: ${J([...read].map(hex))}`);
  ok(o.pl.stand_ins_in_use().includes('S-EYEPROX') && !o.pl.stand_ins_in_use().includes('S-EYEWORD'), `${MODEL}: S-EYEPROX in use, S-EYEWORD not`);
  notes.push(`${MODEL}: module 9 read at ${[...read].map(hex).join(', ')}`);
  close(o);
  for (const driver of [true, false]) {
    // S-LENS, which sends no zoom event to end the prompt
    const own = driver ? {} : { x_mutant: 'no-eyedriver' }, to = driver ? 10 : FROM_PROMPT[MODEL], by = driver ? 'the driver' : 'no-eyedriver';
    const p = await open(own, 'stand-in'), rest = !driver && PROMPT_REST.includes(MODEL), sws = [];
    p.idle(500);
    const from = p.panel(), m = message(() => sws.push(p.pl.run_input({ type: 'switch', id: 'eye', value: 1 }).switch)), after = p.panel();
    p.idle(300);
    const back = m ?? message(() => sws.push(p.pl.run_input({ type: 'switch', id: 'eye', value: 0 }).switch)), at_back = p.panel();
    const rested = sws.map((x) => x.prompt_rest?.ns ?? 0), used = p.pl.stand_ins_in_use().includes('H-PROMPTREST');
    ok(from === 206 && m === null && after === to && back === null && at_back === after && p.s.device === 'tft', `${MODEL}, ${by}: from the clock prompt (panel 206) to panel ${to}, and back: ${J([from, m, after, back, at_back])}`);
    ok(used === rest && rested.every((ns) => (rest ? ns > 0 && ns <= 217e6 : ns === 0)), `${MODEL}, ${by}: H-PROMPTREST ran lab time with no-eyedriver on ${PROMPT_REST.join(', ')} alone, within the timer's period: ${J([used, rested])}`);
    const end = message(() => { p.press('s1'); p.idle(300); });
    ok(end === null && p.panel() === 10, `${MODEL}, ${by}: S1 leaves the shooting screen up after it: ${J([end, p.panel()])}`);
    close(p);
    // controls: without the rest the step ends between the two; and a prompt the application never asks for (its display
    // information, the GUI's message 0xf001, made another at the GUI's receive) fails the check after the bound
    if (rest) {
      const { SET_EVENT } = await import('../src/lab/menu.mjs');
      for (const [what, more, drop, stop] of [['the mutant no-prompt-rest', { x_mutant: 'no-prompt-rest' }, false, /re-entry landed on GUI state 0x0108 panel 0, not the screen the switch left \(0x0108 panel 206\)$/],
        ['a prompt that never comes back', own, true, /panel 0, not the screen the switch left \(0x0108 panel 206\); the clock prompt was not built again in 25\d ms of lab time/]]) {
        const c = await open(more, 'stand-in');
        c.idle(500);
        if (drop) c.lab.wrap(SET_EVENT, (prev) => (h, r) => { const at = (r.sp + 28) >>> 0; if (c.lab.sim.u32(at) >>> 0 === 0xF001) c.lab.sim.write(at, Uint8Array.of(1, 0, 0, 0)); return prev(h, r); });
        const e = message(() => c.pl.run_input({ type: 'switch', id: 'eye', value: 1 }));
        ok(stop.test(e ?? ''), `${MODEL}: control, ${what}: ${e}`);
        close(c);
      }
    }
  }
  for (const [mutant, stop] of [['resend-return', /H-RESEND on evf: DISPLAY sends .* returning to 0x00000000/], ['no-switch-readers', /SWITCH:evf: module 9 read from/],
    ...(index === 131 ? [] : [['k3-connect-131', /H-CONNECT 131:7 on evf: ConnectChangePlay did not run/]])]) {
    const c = await open({ x_mutant: mutant });
    c.idle(1000);
    c.press('s1');
    const m = message(() => c.pl.run_input({ type: 'switch', id: 'eye', value: 1 }));
    ok(stop.test(m ?? ''), `${MODEL}, the mutant ${mutant}: the switch stops there: ${m}`);
    close(c);
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await eyeswitchUnits();
    console.log(`the eye switch's rules and bodies: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await eyeswitchSession();
    console.log(`the eye sensor and LV switch: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
