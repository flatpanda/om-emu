// The touch panel in play (src/lab/play.mjs H-TPINIT, S-TPREG and the touch input path; src/lab/touchpanel.mjs, the
// controllers by slave; docs/model-survey.md finding 74):
//   touchSession  (firmware) a play session on the TFT of the body of OM_EMU_MODEL (E143 by default) and a tap (down,
//                 up) on the shooting screen's touch mode icon, which cycles the touch shutter's mode: the touch
//                 driver must read the controller, HFW's callback must see the tap's press at the pixel tapped and its
//                 end there (CLICK or LIFTOFF), and the frame after the tap must differ from the one before (the icon
//                 of the next mode drawn) where it held for as long without a tap (the control); on a body whose
//                 driver arms itself at the display open (the E144 family) the touch init has run before the open
//                 (H-TPINIT); on a body of SCP_CELL, OK opens the super control panel and a tap in it must reach HFW at
//                 the pixel, change the frame (the cell tapped selected), held without a tap, and keep the panel's
//                 state; on a body whose board gives the touch INT's pin (tp_int: E143, E146, E147 by hand, pin 110;
//                 the E144 and E118 families' bodies with a panel by the rule src/fw/facts.mjs touchIntPin,
//                 docs/hle-gaps/4.4.md 4.4.7) the tap reaches the touch task through it (A-TPINT): A-TPINT in use and
//                 S-TPINT not, each sample's INT low taken by the group IRQ's run of the pin's callback (E143's
//                 0x501e5233, E144's 0x5018b191: counted at the callback, which nothing else calls) and released at
//                 the report read, the INT high after the tap; S-TPINT stays and no INT is taken where the pin is not
//                 modelled (E139 and E134: in the sub-CPU link's group, play.mjs tpIntModelled) or the init's
//                 registration does not take it (TP_INT_ELSEWHERE: E122), the control
//   evfSession    (firmware) on a body of EVF_BODIES, play sessions started on the EVF, a tap as the code on the EVF
//                 says (docs/model-survey.md findings 113 to 116): E118, whose application closes the panel off the
//                 TFT, reads no report and HFW sees nothing; the others, with the AF Targeting Pad off (the store's
//                 default), read the tap's reports while the GUI's gesture mask on the EVF passes no press or tap
//                 (EVF_PAD's mask) and HFW sees nothing; with the pad on (its store id set to 1 before the GUI exists,
//                 S-PERSIST's seed, as the menu would set it) the mask is 0x1f1 and a tap inside the pad's area
//                 reaches HFW (a press at the pixel and CLICK, on E120 the first one LIFTOFF: PAD_FIRST_END), one left
//                 of the area (EVF_PAD's x0) nothing; no tap changes the frame or the GUI's
//                 state; a later tap inside the pad ends as CLICK on every body
//   eyeSession    E118, whose driver stops the panel's controller as the eye comes to the finder (docs/model-survey.md
//                 finding 212): a tap before, one with the eye there, which raises no INT and reads nothing, and one
//                 after it, which is read again; control: a controller that never stops, whose INT the closed driver
//                 takes again and again (refused)
//   node emu/test/test_touch.mjs   (with OM_EMU_MODEL=E144 etc.; exit 1 on a failure)
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';

// the touch mode icon on each body's TFT shooting screen, a pixel inside it (X: the start's frame after IDLE_MS, past
// the clock warning E137, E142, E140, E125, E130 and E133 show at their start; the icon at the left edge, a tap
// there cycles it, X: the frames after)
export const TOUCH_ICON = {
  E143: [35, 465], E146: [35, 465], E147: [35, 465], E148: [30, 372], E144: [40, 333], E139: [40, 333], E134: [40, 333], E137: [40, 333], E142: [40, 333],
  E140: [40, 333], E125: [40, 333], E130: [40, 333], E133: [40, 333], E118: [40, 333], E120: [40, 333], E122: [40, 333],
};
// a cell of the super control panel OK opens, the pixel the test taps (X: the panel's frame; the tap selects the AF
// Mode cell on the E118 family and Face Priority on E144, docs/model-survey.md findings 75 and 87)
export const SCP_CELL = { E144: [360, 240], E118: [360, 240], E120: [360, 240], E122: [360, 240] };
const IDLE_MS = 6000;
// the bodies whose board gives tp_int where the touch init registers its callback on another pin in the lab: E122,
// whose GIO pin map reads its four-entry table at the lab's board byte 4 (src/fw/models.mjs E122 dial.board) and so
// gives pin 23's neighbour 24 (X: the callback 0x6032da50 in slot 24's state after the init, slot 23's free;
// docs/hle-gaps/4.4.md 4.4.7)
const TP_INT_ELSEWHERE = new Set(['E122']);
// the bodies besides E143 whose touch the test covers: every body with a touch panel the lab runs (src/fw/models.mjs
// touch not false, a touch driver: src/fw/facts.mjs touchDriver)
export const TOUCH_BODIES = Object.keys(TOUCH_ICON).filter((m) => m !== 'E143');
// The EVF touch pad of the bodies with an EVF whose application opens one (docs/model-survey.md findings 113 to 115):
// [the AF Targeting Pad's store id, which the GUI's gesture set reads on the EVF; the mask it sets there with the pad
// off; the left edge x0 of the pad's control area, which the application sets (x0..719, 0..479)]. D: the id at the
// GUI's set (the load before its "[GuiTouch] Set EVF Touch To ON" trace; E143's 1415 is the Custom menu's row "AF
// Targeting Pad", its menu data), the OFF branch's flags, the application's area (E122 0x50b80aa6, E144 0x50cedd96)
export const EVF_PAD = {
  E120: [867, 0x140, 290], E122: [1109, 0, 0], E144: [1417, 0x40, 290], E148: [1453, 0x40, 290], E139: [1416, 0x40, 290],
  E134: [1417, 0x40, 290], E137: [1418, 0x140, 290], E140: [1427, 0x40, 290], E125: [1425, 0x40, 290], E130: [1426, 0x140, 290],
};
// E118's application holds no EVF touch pad and closes the panel off the TFT's display states (finding 113)
export const EVF_BODIES = ['E118', ...Object.keys(EVF_PAD)];
const PAD_IN = [360, 240], PAD_OUT = [40, 333], PAD_ON_MASK = 0x1f1;
// the end HFW sees of the first tap inside the pad where it is not CLICK: E120's driver derives no end for that tap's
// point, so it ends as LIFTOFF at 0, 0, at any pixel and after any wait; its later taps end as CLICK (X,
// docs/model-survey.md finding 116; why the first tap's derivation sees no end is not read)
const PAD_FIRST_END = { E120: 'LIFTOFF' };

async function labEnv() {
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  return { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)) };
}

export async function touchSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { words_to_rgb } = await import('../src/lab/display.mjs');
  const { SCP_STATES } = await import('../src/lab/play.mjs');
  const env = await labEnv();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  ok(s.touch_on, `${MODEL}: touch is on in the session`);
  s.idle_slice(lab.lab_time() + IDLE_MS * 1e6);
  const digest = () => { const [, , words] = s.frame('boundary'); return createHash('sha256').update(words_to_rgb(words)).digest('hex'); };
  const before = digest(), state0 = lab.state();
  // the control: the frame holds without a tap for as long as the tap is given below
  s.idle_slice(lab.lab_time() + 500e6);
  ok(digest() === before, `${MODEL}: the shooting screen's frame holds for 500 ms without a tap`);
  const [x, y] = TOUCH_ICON[MODEL];
  const g0 = lab.gestures.length, r0 = lab.tp_reads.length;
  const { BOARD } = await import('../src/fw/board.mjs');
  const { tpIntModelled } = await import('../src/lab/play.mjs');
  const int0 = lab.tp_int ? { ...lab.tp_int } : null, used = pl.stand_ins_in_use();
  if (tpIntModelled() && !TP_INT_ELSEWHERE.has(MODEL)) ok(int0 && used.includes('A-TPINT') && !used.includes('S-TPINT') && int0.pin === BOARD.tp_int.pin && int0.gio.getLevel(int0.pin) === 1, `${MODEL}: the touch INT on pin ${BOARD.tp_int.pin} (A-TPINT in use, S-TPINT not; INT ${int0 ? int0.gio.getLevel(int0.pin) : 'not modelled'})`);
  else ok(!int0 && used.includes('S-TPINT') && !used.includes('A-TPINT'), `${MODEL}: control: no touch INT taken, S-TPINT in use`);
  for (const action of ['down', 'up']) s.touch(action, x, y);
  s.idle_slice(lab.lab_time() + 500e6);
  while (s.pending_touch()) s.touch_gui_step();
  const reads = lab.tp_reads.slice(r0), gestures = lab.gestures.slice(g0).map((g) => [g.name, g.x, g.y]);
  if (int0) {
    const d = (k) => lab.tp_int[k] - int0[k];
    ok(d('raised') === 2 && d('taken') === 2 && d('released') === 2 && lab.tp_int.gio.getLevel(lab.tp_int.pin) === 1 && !lab.tp_int.unread,
      `${MODEL}: the tap's two samples each through the INT: raised ${d('raised')}, taken by the callback ${d('taken')}, released at the read ${d('released')}, INT ${lab.tp_int.gio.getLevel(lab.tp_int.pin)} after`);
  }
  ok(reads.length >= 2 && reads.some(([, , , data]) => /[1-9a-f]/.test(data)), `${MODEL}: the driver read the controller's report (${JSON.stringify(reads)})`);
  ok(gestures.some(([n, gx, gy]) => n === 'PRESS' && gx === x && gy === y), `${MODEL}: HFW saw the press at ${x},${y} (${JSON.stringify(gestures)})`);
  ok(gestures.some(([n, gx, gy]) => (n === 'CLICK' || n === 'LIFTOFF') && gx === x && gy === y), `${MODEL}: HFW saw the tap's end at ${x},${y} (${JSON.stringify(gestures)})`);
  ok(lab.state() === state0, `${MODEL}: the GUI stays in its shooting state (0x${state0.toString(16)} -> 0x${lab.state().toString(16)})`);
  ok(digest() !== before, `${MODEL}: the tap on the touch mode icon changed the frame`);
  if (SCP_CELL[MODEL]) {
    const [cx, cy] = SCP_CELL[MODEL];
    s.key('ok', 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 150e6);
    s.key('ok', 'up'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 1200e6);
    const scp = lab.state(), panel = digest(), g1 = lab.gestures.length;
    ok(SCP_STATES.includes(scp), `${MODEL}: OK opened the super control panel (0x${scp.toString(16)})`);
    s.idle_slice(lab.lab_time() + 500e6);
    ok(digest() === panel, `${MODEL}: the panel's frame holds for 500 ms without a tap`);
    for (const action of ['down', 'up']) s.touch(action, cx, cy);
    s.idle_slice(lab.lab_time() + 500e6);
    while (s.pending_touch()) s.touch_gui_step();
    const g = lab.gestures.slice(g1).map((x) => [x.name, x.x, x.y]);
    ok(g.some(([n, gx, gy]) => n === 'PRESS' && gx === cx && gy === cy), `${MODEL}: HFW saw the panel tap's press at ${cx},${cy} (${JSON.stringify(g)})`);
    ok(lab.state() === scp && digest() !== panel, `${MODEL}: the tap in the panel changed its frame in its state (0x${scp.toString(16)} -> 0x${lab.state().toString(16)})`);
  }
  pl.close_session();
  return { checks, bad };
}

// One session started on the EVF of OM_EMU_MODEL, with the AF Targeting Pad on (pad) or as the store holds it
async function evfOnce(pad, ok) {
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { words_to_rgb } = await import('../src/lab/display.mjs');
  const { PlaySession, TP_MASK_WORD } = await import('../src/lab/play.mjs');
  const env = await labEnv();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'evf' }, env);
  const [sid, offMask, x0] = EVF_PAD[MODEL] ?? [null, null, null];
  const what = `${MODEL} EVF, pad ${pad ? 'on' : 'off'}`;
  const created = PlaySession.prototype.lab_created;
  // the pad's store id set to 1 before the GUI exists, through the firmware's property set (S-PERSIST's seed)
  if (pad) PlaySession.prototype.lab_created = function (lab) { created.call(this, lab); lab.seed = new Map([[sid, 1]]); };
  try { pl.open_session(); } finally { PlaySession.prototype.lab_created = created; }
  const s = pl.session, lab = s.lab;
  try {
    ok(s.touch_on && s.device === 'evf', `${what}: a session on the EVF with touch on`);
    if (pad) ok(lab.store_log.persist.some((p) => p.id === sid && p.why === 'seed' && p.before === 0 && p.after === 1), `${what}: the pad's store id ${sid} set from 0 to 1 (${JSON.stringify(lab.store_log.persist)})`);
    s.idle_slice(lab.lab_time() + (IDLE_MS + (MODEL === 'E137' ? 200 : 0)) * 1e6);   // (E137's finder takes its last look 25 ms after the others', X)
    // the frame before the taps: its pixels sampled every 100 ms for a second without input, of which none may change
    // (E120 blinked its ISO-A LOW item until the plan's fields were read at its own offsets, X; docs/hle-gaps/4.4.md
    // 4.4.11); a later frame is the same where they held
    const words = () => s.frame('boundary');
    const [fw, , f0] = words(), held = new Uint8Array(f0.length).fill(1), state0 = lab.state();
    for (let k = 0; k < 10; k++) {
      s.idle_slice(lab.lab_time() + 100e6);
      const [, , f] = words();
      for (let i = 0; i < f.length; i++) if (f[i] !== f0[i]) held[i] = 0;
    }
    let box = null;
    for (let i = 0; i < held.length; i++) if (!held[i]) { const px = i % fw, py = (i - px) / fw; box = box ? [Math.min(box[0], px), Math.min(box[1], py), Math.max(box[2], px), Math.max(box[3], py)] : [px, py, px, py]; }
    ok(box === null, `${what}: without a tap the frame holds (${JSON.stringify(box)})`);
    const same = () => { const [, , f] = words(); return f.length === f0.length && f.every((v, i) => !held[i] || v === f0[i]); };
    const mask = lab.sim.u32(TP_MASK_WORD);
    if (sid !== null) ok(mask === (pad ? PAD_ON_MASK : offMask), `${what}: the GUI's gesture mask on the EVF is 0x${mask.toString(16)}, want 0x${(pad ? PAD_ON_MASK : offMask).toString(16)}`);
    const tap = ([x, y]) => {
      const g0 = lab.gestures.length, r0 = lab.tp_reads.length;
      for (const action of ['down', 'up']) s.touch(action, x, y);
      s.idle_slice(lab.lab_time() + 500e6);
      while (s.pending_touch()) s.touch_gui_step();
      return [lab.tp_reads.slice(r0), lab.gestures.slice(g0).map((g) => [g.name, g.x, g.y])];
    };
    const t1 = lab.lab_time();
    const [reads, gestures] = tap(PAD_IN);
    const [x, y] = PAD_IN;
    const end = (g) => g.filter(([n]) => n !== 'PRESS').map(([n]) => n).join(',');
    if (sid === null) {
      ok(reads.length === 0, `${what}: the closed panel's tap is not read (${JSON.stringify(reads)})`);
      ok(gestures.length === 0, `${what}: HFW sees no gesture (${JSON.stringify(gestures)})`);
    } else {
      ok(reads.length >= 2 && reads.some(([, , , data]) => /[1-9a-f]/.test(data)), `${what}: the driver read the tap's reports (${JSON.stringify(reads)})`);
      if (!pad) ok(gestures.length === 0, `${what}: HFW sees no gesture under the mask 0x${offMask.toString(16)} (${JSON.stringify(gestures)})`);
      else {
        ok(gestures.some(([n, gx, gy]) => n === 'PRESS' && gx === x && gy === y), `${what}: HFW saw the press at ${x},${y} inside the pad (${JSON.stringify(gestures)})`);
        const want = PAD_FIRST_END[MODEL] ?? 'CLICK';
        ok(end(gestures) === want, `${what}: the first tap inside the pad ends as ${want} (${JSON.stringify(gestures)})`);
        if (x0 > 0) {
          const [, out] = tap(PAD_OUT);
          ok(out.length === 0, `${what}: a tap at ${PAD_OUT} left of the pad's area (x0 ${x0}) reaches HFW as nothing (${JSON.stringify(out)})`);
        }
      }
    }
    ok(lab.state() === state0 && same(), `${what}: the GUI's state and the frame are unchanged (0x${state0.toString(16)} -> 0x${lab.state().toString(16)})`);
    if (pad) {
      // a later tap inside the pad, more than the driver's 800 ms double-tap window after the first, ends as CLICK on
      // every body (E120's first one too, PAD_FIRST_END)
      s.idle_slice(Math.max(lab.lab_time(), t1 + 1000e6));
      const [, again] = tap(PAD_IN);
      ok(again.some(([n, gx, gy]) => n === 'PRESS' && gx === x && gy === y) && end(again) === 'CLICK', `${what}: a later tap inside the pad is PRESS and CLICK (${JSON.stringify(again)})`);
    }
  } finally { pl.close_session(); }
}

export async function evfSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!EVF_BODIES.includes(MODEL)) throw new Error(`${MODEL}: not a body of EVF_BODIES`);
  await evfOnce(false, ok);
  if (EVF_PAD[MODEL]) await evfOnce(true, ok);
  return { checks, bad };
}

export async function eyeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  process.env.OM_EMU_CARD = 'off';
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ nvram: 'off', settle: 400, goOn: true });
  try {
    const { session } = s.player, { lab } = session, [x, y] = PAD_IN;
    const tap = () => { const [n, r] = [lab.tp_int.raised, lab.tp_reads.length], step = s.step(`touch:${x},${y}`); return [step.ok, lab.tp_int.raised - n, lab.tp_reads.length - r, step.error ?? '']; };
    const eye = (on) => { const r = s.step(`switch:eye=${on}`); ok(r.ok && lab.device === (on ? 'evf' : 'tft'), `the eye ${on}: ${r.error ?? lab.device}`); s.step('wait:500'); };
    const is = (got, want, what) => ok(JSON.stringify(got.slice(0, 3)) === JSON.stringify(want), `${what}: passes, INTs, reads ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
    is(tap(), [true, 2, 2], 'a tap on the monitor');
    eye(1);
    is(tap(), [true, 0, 0], 'a tap with the eye at the finder');
    eye(0);
    is(tap(), [true, 2, 2], 'a tap on the monitor again');
    eye(1);
    session.opts.mutant = 'tp-never-stops';
    const c = tap();
    ok(!c[0] && /A-TPINT/.test(c[3]), `control: a controller that never stops: ${JSON.stringify(c)}`);
  } finally { try { s.close(); } catch { /* the control stopped it */ } }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = await touchSession();
  if (EVF_BODIES.includes(MODEL)) { const e = await evfSession(); r.checks += e.checks; r.bad.push(...e.bad); }
  if (MODEL === 'E118') { const e = await eyeSession(); r.checks += e.checks; r.bad.push(...e.bad); }
  console.log(`touch in play: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
