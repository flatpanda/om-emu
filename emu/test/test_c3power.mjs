// control camapp 3 against what keeps it from being the player's default (docs/hle-gaps/4.3a.md 4.3.6, 4.3.10; E143):
//   powerOffSession  with the cable in (usb_idle 'in', camapp 3's default before 4.3.19) the lever's off and S-SHUTDOWN's
//                  shutDown called by hand (the Player no longer calls it under camapp 3, 4.3.32): TRA 586 (startShutDown 0x50af6865, a 10 s wait),
//                  which the camera base takes by tearing the shoot mode down; the shooting component's state 20 sends
//                  the flash capability (its +908) event 422 and waits for the flash's stop notification (event 25
//                  through its observer at +468, which CapFls_Flash's +228 list holds), which CapFls sends only for a
//                  422 taken in its stopped state 3; CapFls is running (state 4), so 586 is never answered and the
//                  power-off ends at S-SHUTDOWN's deadline. Control: with the flash stopped first by its own 422 (as
//                  TRA 987's path at PLAY stops it) the component reaches its state 3 and CmpSdw_ShutdownComponent,
//                  created by the teardown in both runs, is started (state 5 at the deadline, not 3), and 586 is still
//                  unanswered (the next stop)
//   leverSession   the lever's off with the cable in, without S-SHUTDOWN: under camapp 3 CmpSqp_SequencePartsBase's APPEVENT_CAMST_POWER
//                  handler (0x50c94612) takes the switch's code, and in standby starts nothing: its method at +4980
//                  takes the branch of the sequence word 0x60364980 = 0, where the power code asks the method at +4736
//                  (the byte 0x60364950), which returns 0, and the error sequence's step (0x50cbd6a1) returns at its
//                  +216 test (0x50cbd6c9: no error sequence set). Nothing follows in 1.5 s: no transaction 586, no
//                  CameraCommon::shutDown, the sequence still in its standby phase 101. Camapp 1 has no sequence parts.
//                  In both camapps the reason (4.3.19): item 8130 holds 0xA55A, so UI_IN's level getter answers the
//                  power switch with the USB switch's level, 0 with the cable in; the application gets
//                  OLY_POWER_SW_ON and no handler of its shooting state takes it
//   noCableSession the default with no cable (play.mjs usbIdle, under every camapp since 4.3.28): the lever's off
//                  is OLY_POWER_SW_OFF, the application's handler 0x51066f89 sends TRA 987 (CapFls stopped) before it calls shutDown(1, 1);
//                  588 and 586 are answered and the power-off reaches its last write, S-SHUTDOWN not listed
//   evfSwitchSession  LV and the eye sensor under camapp 3 are the firmware's own output change (play.mjs
//                  native_switch, 4.3.10): the lab sets the eye sensor's state and S-OUTDISP's answer, the application
//                  stops the VSC histogram (TRA 937) before it sends the GUI 131, the GUI's output change sends TRA
//                  588, CapIod opens the EVF and writes the output-device property, which S-PROP follows; no errlog
//                  0x37001418. The EVF's three OSD planes then hold PLANC 0xca, the level 101 that DISPLAY cmd 7
//                  from the OXF main thread sets after the open, from the EVF level table, and the composite draws
//                  them under A-EVFLEVEL-1, which camapp 3 opts into on the EVF's channel (docs/hle-gaps/4.3.md
//                  4.3.29): no error, the header's ASSUMED bit 5 (before it, three PLANC_UNOBSERVED). Back to the TFT the application starts the histogram again (TRA 938) and the TFT
//                  composes. With property 1947 at 0 the application's eye handler asks for no output: the step
//                  records the switch as not made and the device stays; with 1947 back at 1 and the eye state unchanged
//                  nothing changes either, which stops the step. From the Super Control Panel the application's change
//                  goes to the shooting screen.
//                  Camapp 1 keeps the lab's own switch: its OPEN, then task 165's TRA 937, which the eye sensor's event
//                  brings (H-EYEPIN; docs/hle-gaps/4.7.md 4.7.70), then the GUI's vt+20 with device 16. The firmware's
//                  output change called without the application's stop (vt+20 with device 16 from the lab task: TRA
//                  588, CapIod's DISPLAY cmd 45 with code 2) opens the EVF under the running histogram and logs
//                  0x37001418 once: what the lab's own OPEN did before the native switch
//   standbySession  the sequence parts' standby entry (0x50c89da1) reads module 9's state at 0x50c8a335 once its word
//                  0x60364954 is set: at a lens attach (LLPSW) after a shot it reads the components' own 0, which the
//                  session's S-TAKEOVER scope allows under camapp 3 (CMP_MODULE9_READERS); without the entry the same
//                  step stops at the scope guard
//   tokens3bSession  golden's tokens-3b inputs (emu/scenarios/calls/tokens-3b.calls.json: WINDOWS, WINDOWS:800,
//                  WINDOWS:900 and STORE on the TFT, LV, the same on the EVF) in a Player made with --camapp 3 (the
//                  play module auto-on, as the 19 scenarios were measured in docs/hle-gaps/4.3.md 4.3.24): every
//                  input runs without a Player error, the EVF's WINDOWS among them, with the OSD planes at PLANC 0xca
//                  and A-EVFLEVEL-1 in the stand-ins in use (4.3.29). Control: the opt-in turned off on the EVF's
//                  channel after the open, the EVF's first WINDOWS stops with the PLANC_UNOBSERVED composite as before
//   node emu/test/test_c3power.mjs [power|lever|evf|standby|nocable|tokens3b]
import { partNamed } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16);

// the objects, by their vtables (run-time addresses; D): the shooting component CmpSht_ShootingComponent_NEW, the
// flash capability CapFls_Flash, the shutdown component CmpSdw_ShutdownComponent; the shooting component's flash
// pointer (+908) and its flash-stop observer (+468, vtable OBSERVER_VT); CapFls's stop observers (+228: +12 count, +20
// array); a reactive's state word (+256); the HLS heap they live in (camapp.mjs HLS_HEAP)
const CMP_SHT_VT = 0x60EF0754, CAP_FLS_VT = 0x60E7985C, CMP_SDW_VT = 0x60EEE834, OBSERVER_VT = 0x60EF230C;
const CMP_FLASH = 908, CMP_OBSERVER = 468, FLS_STOPPED = 228, RX_STATE = 256;
const HLS_HEAP = [0x62A00000, 0x62C00000];
// the shooting component's state waiting for the flash (0x50d73976 enters it, 0x50d73a64 handles it), its end state;
// CapFls's running and stopped states (0x50be870c's dispatch)
const CMP_WAIT_FLASH = 20, CMP_ENDED = 3, FLS_RUNNING = 4, FLS_STOPPED_STATE = 3;
// CmpSdw_ShutdownComponent, which does not exist at the start: its state before its start (event 415) and at the
// deadline after it (X: 415 taken in state 3, then 285 in state 8)
const SDW_IDLE = 3, SDW_STARTED = 5;
// event 422's constructor and the post to a reactive (D: 0x50d719fe builds and posts it the same way)
const EV422_NEW = 0x50AB6EF9, EV422_BYTES = 28, POST = 0x50D7F97E;
// the histogram's run word (vsc spec section 13), the TFT and EVF bits of the opened word (display.mjs OPENED_WORD)
const HIST_RUN = 0x62A3EAF8, OPENED = 0xA32DB39C, OPEN_EVF = 2;
const HIST_ERRLOG = 0x37001418, HIST_ISR_LOG = '0x501deccc';
// the TRA exec's two entries (camapp.mjs TRA_EXEC_CALLS / CALL), a request's id at +4 and 588's device at +32; the
// camera API's getter and its output change, vt+20 (0x50afcd3a), with the GUI's EVF device (X: ConnectChangePlay)
const TRA_EXEC = [0x50AF7CB9, 0x50AF7CBE], CAM_API = 0x50AFCCD5, OUTPUT_CHANGE = 0x50AFCD3A, EVF_DEVICE = 16;
const TRA_SHUTDOWN = 586, TRA_HIST_STOP = 937, TRA_OUTPUT = 588, APP_KEY_TASK = 165;
// ChangeOutline's two module-9 reads (menu.mjs TAKEOVER_READERS: the returns after 0x50ab5780) and the Super Control
// Panel's GUI state
const CHANGE_OUTLINE_READS = [0x50ABCFD7, 0x50ABCFE2], GUI_SCP = '0x0403';
// the application's two-read test in 0x50abb032 (camapp.mjs CA_MODULE9_READERS, CMP_MODULE9_READERS), which the
// switch back to the TFT makes four times and, since 4.7.32, the switch to the EVF from the Super Control Panel ten
// times (X); none of the components' own readers is read at a switch
const APP_TEST_READS = [0x50ABB039, 0x50ABB044];
// the output-device property (S-PROP, display.mjs prop_device) and the panels' values CapIod writes (display.mjs
// DEVICE); the opened word's TFT bit; the transactions of the application's histogram start and the GUI state of the
// shooting screen
const PROP_TFT = 1, PROP_EVF = 8, OPEN_TFT = 1, TRA_HIST_START = 938, GUI_SHOOTING = '0x0108';
// the OSD planes' level after the firmware's own open of the EVF: PLANC = level 101 << 1, entry 7 of the EVF level
// table 0x602ae4b4 (docs/om1-vsc-spec.md section 9 items 3 and 12), which DISPLAY cmd 7's index 7 selects (X; sent by
// the OXF main thread after the open, docs/hle-gaps/4.3a.md 4.3.10); the compositor draws it under camapp 3's opt-in
// A-EVFLEVEL-1 (header ASSUMED bit 5, display.mjs A_EVFLEVEL_BIT) and refuses it without
const EVF_PLANC = 0xCA, A_EVFLEVEL_BIT = 32;
// the property at whose 0 the application's eye handler asks for no output (play.mjs EYE_SWITCH_PROPERTY)
// and the eye sensor's state, which its driver keeps (play.mjs EYE_WORD; EYE_STATE)
const EYE_SWITCH_PROPERTY = 1947, EYE_STATE_WORD = 0xA32C1F44;
// the lever's off in the components: CmpSqp_SequencePartsBase's APPEVENT_CAMST_POWER handler; in its method at +4980
// (0x50cbf5c3) the branch of a sequence word other than 1 and 6 and the power code's return after the method at +4736
// (0x50cbc194) answered 0; the error sequence step's return at its +216 test (D); the sequence word (D: 0x50c8cea2);
// CameraCommon::shutDown (power.mjs's shutdown entry); the sequence's phase word and its standby
const SQP_POWER_EVENT = 0x50C94612, SQP_STANDBY_BRANCH = 0x50CBF7CE, SQP_POWER_NOTHING = 0x50CBFB91;
const SQP_ERRSEQ_UNSET = 0x50CBD6C9, SQP_WORD = 0x60364980, SHUT_DOWN = 0x50AFD2D7;
const SEQ_CONTROLLER = 0x6035F024, SEQ_PHASE = 0x60364A1C, PHASE_STANDBY = 101;
// the sequence parts' standby entry's module-9 read (camapp.mjs CMP_MODULE9_READERS) and the word that gates it
const STANDBY_READ = 0x50C8A335, STANDBY_WORD = 0x60364954;
// the lever's off in the application (docs/hle-gaps/4.3.md 4.3.19; D): the HFW's switch-level getter 0x50424f9a
// (its return 0x50424fb2) maps the power switch 0x0202000c through UI_IN's level getter 0x5014c015, which for code 12
// answers the USB switch's (0x0400) level instead, asked at 0x5014c0cd, while the settings item 8130 (read through
// 0x500417da) holds 0xA55A, its default in the image's table (the record at 0x600bd3d0); the application's event table
// lookup 0x5107e5ed (d0 the event) then dispatches through 0x5107e653 (a2 the handler): OLY_POWER_SW_OFF to the
// shooting state's power-off 0x51066f89 (EndProc, endShootingService's TRA 987, shutDown(1, 1)), OLY_POWER_SW_ON to none
const LEVEL_GET = 0x50424F9A, LEVEL_RET = 0x50424FB2, LEVEL_USB_ASKED = 0x5014C0CD, POWER_SWITCH = 0x0202000C;
const SETTING_GET = 0x500417DA, ITEM_USB_POWER = 8130, ITEM_USB_POWER_ON = 0xA55A, ITEM_DEFAULT = 0x600BD3D0;
const APP_LOOKUP = 0x5107E5ED, APP_HANDLER = 0x5107E653, OLY_POWER_SW_ON = 0x010000C3, OLY_POWER_SW_OFF = 0x010000C4;
const APP_POWER_OFF = 0x51066F89, TRA_END_SHOOTING = 987;

// the power switch's level as the HFW reads it, the USB switch asked by UI_IN's getter, and the application's events
// and handlers, from now on
function leverTrace(lab, watch, disasm) {
  const t = { levels: [], usb_asked: 0, events: [], handlers: [] };
  let on = false;
  watch(lab, LEVEL_GET, (l, r) => { on = (r.d0 >>> 0) === POWER_SWITCH; }, 'test: the switch level getter');
  watch(lab, LEVEL_RET, (l, r) => { if (on) t.levels.push(r.d0 & 0xFFFF); on = false; }, 'test: the switch level');
  watch(lab, LEVEL_USB_ASKED, () => { if (on) t.usb_asked += 1; }, 'test: the USB switch asked for the power switch');
  watch(lab, APP_LOOKUP, (l, r) => { const e = r.d0 >>> 0; if (e >> 24 === 1 && (e & 0xFFFF) >= 0xC3 && (e & 0xFFFF) <= 0xC4) t.events.push(e); }, 'test: the application\'s event lookup');
  watch(lab, APP_HANDLER, (l, r) => t.handlers.push(disasm(r.a2 >>> 0)), 'test: the application\'s event handler');
  return t;
}

async function setup() {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { runtime, disasm } = await import('../src/lab/hle.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  // idle: the USB cable at the start (play.mjs usbIdle: 'out' on E143 by default, under every camapp since 4.3.28)
  const player = (camapp3, a15, idle = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15, out: '<out>', no_wait_on_error: true, camapp: '1' }, idle ? { ...env, usb_idle: idle } : env);
    if (camapp3) { pl.camapp_components = true; pl.camapp_native_tra = true; }
    pl.open_session();
    return pl;
  };
  // an observer that keeps the hook already there
  const watch = (lab, a, f, name) => {
    if (lab.hooks.has(runtime(a))) lab.wrap(a, (prev) => (hh, r) => { f(lab, r); return prev(hh, r); });
    else lab.observe(a, f, name);
  };
  // the objects of a vtable in the HLS heap (word-aligned)
  const objects = (lab, vt) => {
    const [a, b] = HLS_HEAP, bytes = lab.sim.read(a, b - a), dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), out = [];
    for (let o = 0; o < bytes.length; o += 4) if (dv.getUint32(o, true) === vt) out.push(a + o);
    return out;
  };
  const tid = (lab) => { const b = lab.sim.read(lab.lt.current() + 16, 2); return b[0] | b[1] << 8; };
  const tra = (lab, r) => { const b = lab.sim.read((r.a1 >>> 0) + 4, 2); return b[0] | b[1] << 8; };
  return { player, watch, objects, tid, tra, disasm };
}

export async function powerOffSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, objects } = await setup();
  for (const control of [false, true]) {
    const tag = control ? 'control (the flash stopped first)' : 'camapp 3';
    const pl = player(true, 'off', 'in'), s = pl.session, lab = s.lab, ca = s.camapp;
    try {
      const [cmp] = objects(lab, CMP_SHT_VT), [fls] = objects(lab, CAP_FLS_VT), sdw0 = objects(lab, CMP_SDW_VT);
      const flsList = lab.sim.u32(fls + FLS_STOPPED + 20), n = lab.sim.u32(fls + FLS_STOPPED + 12);
      const observers = Array.from({ length: n }, (_, k) => lab.sim.u32(flsList + 4 * k) >>> 0);
      ok(cmp && fls && lab.sim.u32(cmp + CMP_FLASH) === fls && lab.sim.u32(fls + RX_STATE) === FLS_RUNNING
        && observers.length === 1 && observers[0] === cmp + CMP_OBSERVER && lab.sim.u32(observers[0]) === OBSERVER_VT,
        `${tag}: the shooting component ${h8(cmp)}'s flash +${CMP_FLASH} is CapFls ${h8(fls)} in state ${lab.sim.u32(fls + RX_STATE)}, whose stop observers are ${observers.map(h8)}`);
      if (control) {
        const ev = lab.alloc(new Uint8Array(EV422_BYTES), 4);
        lab.call(EV422_NEW, { a0: ev }, null, [0, 4], 20000);
        lab.call(POST, { a0: fls, a1: ev }, null, [0x30, 16], 200000);
        s.settle('test: event 422 to CapFls_Flash');
        ok(lab.sim.u32(fls + RX_STATE) === FLS_STOPPED_STATE, `${tag}: CapFls takes its 422 to state ${lab.sim.u32(fls + RX_STATE)}`);
      }
      let err = null;
      // S-SHUTDOWN called by hand after the lever's step: the Player makes no power-off here since 4.3.32 (the cable
      // in under camapp 3 keeps the camera on), so this is the stand-in's call as the Player made it before
      try { s.switch_input('power', 1 - s.bit_of('power')); s.power_down(); } catch (e) { err = e; }
      const pending = ca.tra_native.filter(([id, , res]) => id === TRA_SHUTDOWN && res === null);
      const state = lab.sim.u32(cmp + RX_STATE), sdw = objects(lab, CMP_SDW_VT), sdw1 = sdw.map((o) => lab.sim.u32(o + RX_STATE));
      ok(err?.constructor.name === 'PowerError' && /had not reached its last write after 10000 ms/.test(err.message) && pending.length === 1
        && pending[0][1].includes('0x50af6865'),
        `${tag}: the power-off ends at S-SHUTDOWN's deadline with TRA 586 unanswered: ${err?.constructor.name} ${err?.message.slice(0, 120)}; ${JSON.stringify(pending)}`);
      if (!control) {
        ok(state === CMP_WAIT_FLASH && lab.sim.u32(fls + RX_STATE) === FLS_STOPPED_STATE && !sdw0.length && sdw1.join() === String(SDW_IDLE),
          `${tag}: the shooting component waits in state ${state} (want ${CMP_WAIT_FLASH}) after its 422 moved CapFls from 4 to ${lab.sim.u32(fls + RX_STATE)}; CmpSdw_ShutdownComponent: ${sdw0.length} at the start, then ${sdw.map(h8)} in state(s) ${sdw1}`);
      } else {
        ok(state === CMP_ENDED && !sdw0.length && sdw1.join() === String(SDW_STARTED),
          `${tag}: the shooting component ends in state ${state} (want ${CMP_ENDED}); CmpSdw_ShutdownComponent: ${sdw0.length} at the start, then ${sdw.map(h8)} in state(s) ${sdw1} (want ${SDW_STARTED})`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

export async function evfSwitchSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, watch, tid, tra, disasm } = await setup();
  // camapp 3 at the shooting screen: the firmware's own output change, both ways, and the eye sensor with 1947 at 0
  {
    const pl = player(true, 'auto'), s = pl.session, lab = s.lab;
    try {
      const tras = (rec) => rec.camapp.filter(([k]) => k === 'tra').map(([, d]) => Number(d.split(' ')[0]));
      const hist = (e0) => lab.kernel.errors.slice(e0).filter(([c]) => c === HIST_ERRLOG).length;
      const run0 = lab.sim.u32(HIST_RUN), e0 = lab.kernel.errors.length;
      const to = pl.run_input({ type: 'key', id: 'lv', action: 'down' });
      const t = tras(to), sw = to.switch;
      ok(run0 === 1 && sw.native && sw.changed && t.includes(TRA_HIST_STOP) && t.indexOf(TRA_HIST_STOP) < t.indexOf(TRA_OUTPUT)
        && lab.sim.u32(OPENED) === OPEN_EVF && lab.props.get(lab.prop_device) === PROP_EVF && lab.sim.u32(HIST_RUN) === 0 && !hist(e0) && s.device === 'evf',
        `camapp 3: LV with the histogram running (${run0}) is the firmware's own change: TRA ${TRA_HIST_STOP} before TRA ${TRA_OUTPUT} (${t.filter((x) => x !== 944)}), opened ${h8(lab.sim.u32(OPENED))}, property ${lab.props.get(lab.prop_device)}, run word ${lab.sim.u32(HIST_RUN)}, ${h8(HIST_ERRLOG)} logged ${hist(e0)} time(s), device ${s.device}`);
      const a15 = s.a15_apply('evf'), c = lab.compose('evf', true, false), errs = c.errors.filter((e) => e.name !== 'PAL_UNWRITTEN');
      const plancs = [1, 2, 3].map((n) => lab.vsc.bank(1).get(`OSD${n}PLANC`)), drawn = (c.header.drawn >>> 3) & 7;
      ok(a15.verdict === 'closed' && plancs.every((x) => x === EVF_PLANC) && !errs.length && c.status === 'NONE' && drawn === 7
        && (c.header.assumed & A_EVFLEVEL_BIT) && lab.vsc.level_assumed() > 0 && pl.stand_ins_in_use().includes('A-EVFLEVEL-1'),
        `camapp 3: the EVF's composite (A15 ${a15.verdict}) draws the three OSD planes at PLANC ${plancs.map(h8)} under A-EVFLEVEL-1: status ${c.status}, errors ${JSON.stringify(errs.map((e) => [e.name, h8(e.value)]))}, OSD planes drawn ${drawn}, ASSUMED ${h8(c.header.assumed)}, composites ${lab.vsc.level_assumed()}`);
      // the control: the opt-in off on the EVF's channel, the same bank refused as before it
      lab.assume('A-EVFLEVEL-1', false, [1]);
      const r = lab.compose('evf', false, false), rerrs = r.errors.filter((e) => e.name !== 'PAL_UNWRITTEN');
      lab.assume('A-EVFLEVEL-1', true, [1]);
      ok(rerrs.length === 3 && rerrs.every((e) => e.name === 'PLANC_UNOBSERVED' && e.value === EVF_PLANC),
        `camapp 3, the opt-in off (control): the same bank stops at the three OSD planes' PLANC ${h8(EVF_PLANC)}: ${JSON.stringify(rerrs.map((e) => [e.name, h8(e.value)]))}`);
      const back = pl.run_input({ type: 'key', id: 'lv', action: 'down' }), tb = tras(back);
      let frame = null;
      try { frame = s.frame(); } catch (e) { frame = e.message.slice(0, 200); }
      ok(back.switch.changed && tb.includes(TRA_OUTPUT) && tb.indexOf(TRA_OUTPUT) < tb.indexOf(TRA_HIST_START) && lab.sim.u32(OPENED) === OPEN_TFT
        && lab.props.get(lab.prop_device) === PROP_TFT && lab.sim.u32(HIST_RUN) === 1 && !hist(e0) && Array.isArray(frame),
        `camapp 3: LV back: TRA ${TRA_OUTPUT} before TRA ${TRA_HIST_START} (${tb.filter((x) => x !== 944)}), opened ${h8(lab.sim.u32(OPENED))}, property ${lab.props.get(lab.prop_device)}, run word ${lab.sim.u32(HIST_RUN)}, the TFT's frame ${Array.isArray(frame) ? `${frame[0]} x ${frame[1]}` : frame}`);
      s.set(EYE_SWITCH_PROPERTY, 0);
      const eye = pl.run_input({ type: 'key', id: 'eye', action: 'down' });
      ok(eye.switch.native && eye.switch.changed === false && /property 1947 reads 0/.test(eye.switch_unmade ?? '') && s.device === 'tft'
        && lab.sim.u32(OPENED) === OPEN_TFT && !tras(eye).includes(TRA_OUTPUT),
        `camapp 3: the eye sensor with property ${EYE_SWITCH_PROPERTY} at 0 makes no output change: ${JSON.stringify(eye.switch_unmade)}, device ${s.device}, opened ${h8(lab.sim.u32(OPENED))}, TRAs ${tras(eye).filter((x) => x !== 944)}`);
      // the eye taken away again reaches the sensor, though the display is the TFT all along, by its value and by the toggle;
      // an LV press ignored there moves no eye
      const word = () => lab.sim.read(EYE_STATE_WORD, 1)[0], look = (value) => { pl.run_input({ type: 'switch', id: 'eye', value }); return word(); };
      const words = [word(), look(0), look(1)];
      pl.run_input({ type: 'key', id: 'eye', action: 'down' });
      words.push(word());
      const lvNo = pl.run_input({ type: 'key', id: 'lv', action: 'down' });
      words.push(word());
      ok(words.join() === '2,1,2,1,1' && s.device === 'tft' && s.asked === 'tft' && lvNo.switch_unmade, `camapp 3: the eye sensor's state after the ignored eye, eye 0, eye 1, the toggle and LV: ${words}; the ${s.device}`);
      // 1947 back at 1 with an ignored eye still at the finder: nothing would tell the application, so LV is refused by
      // name and the session goes on; with the eye away and back the application changes its output
      look(1);
      s.set(EYE_SWITCH_PROPERTY, 1);
      const steps = s.steps.length;
      let stop = null;
      try { pl.run_input({ type: 'key', id: 'lv', action: 'down' }); } catch (e) { stop = e; }
      ok(stop?.constructor.name === 'ValueError' && /in the evf's state already/.test(stop.message) && s.steps.length === steps,
        `camapp 3: LV with property ${EYE_SWITCH_PROPERTY} back at 1 after the eye sensor's unmade switch is refused: ${stop?.constructor.name} ${stop?.message.slice(0, 240)}`);
      look(0);
      const again = pl.run_input({ type: 'switch', id: 'eye', value: 1 });
      ok(again.switch?.changed && s.device === 'evf' && lab.sim.u32(OPENED) === OPEN_EVF, `camapp 3: the eye away and at the finder again: the ${s.device}`);
    } catch (e) { bad.push(`camapp 3: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  // camapp 1: the application's TRA 937 and the GUI's output change come after the lab's open
  {
    const pl = player(false, 'auto'), lab = pl.session.lab, seen = [];
    try {
      watch(lab, OUTPUT_CHANGE, (l, r) => seen.push(['vt+20', r.d0, tid(l), l.sim.u32(OPENED)]), 'test: the output change');
      for (const a of TRA_EXEC) watch(lab, a, (l, r) => { const id = tra(l, r); if (id === TRA_HIST_STOP) seen.push(['tra', id, tid(l), l.sim.u32(OPENED)]); }, 'test: TRA');
      const o0 = lab.sim.u32(OPENED);
      pl.run_input({ type: 'key', id: 'lv', action: 'down' });
      const change = seen.findIndex(([k, d]) => k === 'vt+20' && d === EVF_DEVICE), stop = seen.findIndex(([k, , t]) => k === 'tra' && t === APP_KEY_TASK);
      ok(o0 !== OPEN_EVF && lab.sim.u32(OPENED) === OPEN_EVF && stop >= 0 && change > stop && seen[stop][3] === OPEN_EVF,
        `camapp 1: after the lab's open (opened ${h8(o0)} -> ${h8(lab.sim.u32(OPENED))}) task ${APP_KEY_TASK}'s TRA ${TRA_HIST_STOP} then the GUI's vt+20(${EVF_DEVICE}): ${JSON.stringify(seen)}`);
    } catch (e) { bad.push(`camapp 1: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  // camapp 3 from the Super Control Panel (switch-scp's inputs): the application's change goes to the shooting screen
  {
    const pl = player(true, 'auto'), s = pl.session, lab = s.lab, reads = [];
    try {
      for (const a of CHANGE_OUTLINE_READS) watch(lab, a, (l, r) => reads.push([h8(a), r.d0 | 0]), 'test: ChangeOutline\'s module-9 read');
      for (const [id, action] of [['ok', 'down'], ['ok', 'up']]) pl.run_input({ type: 'key', id, action });
      const run = lab.sim.u32(HIST_RUN), gui0 = s.status().gui, got = [], m9 = [], opened = [];
      for (const id of ['lv', 'eye']) {
        const m0 = lab.module9_reads.length;
        const rec = pl.run_input({ type: 'key', id, action: 'down' });
        got.push(rec.switch.screen.to[0]);
        opened.push(lab.sim.u32(OPENED));
        m9.push(lab.module9_reads.slice(m0).map(([, site]) => h8(site)));
      }
      // every module-9 read of the switches: the application's pair once per getOutputDisplay the function runs
      // itself, ChangeOutline's pair between. To the EVF at the normal position S-OUTDISP no longer answers (4.7.32):
      // four calls before ChangeOutline and six after (X: each followed by one call of 0x50abb032; before 4.7.32
      // ChangeOutline's pair alone); back, two before and two after
      const app = (n) => Array.from({ length: n }, () => APP_TEST_READS).flat();
      const want = [[...app(4), ...CHANGE_OUTLINE_READS, ...app(6)], [...app(2), ...CHANGE_OUTLINE_READS, ...app(2)]].map((l) => l.map(h8));
      ok(JSON.stringify(m9) === JSON.stringify(want), `camapp 3 from the Super Control Panel: the switches' module-9 reads ${JSON.stringify(m9)}, want ${JSON.stringify(want)}`);
      ok(gui0 === GUI_SCP && run === 0 && got.every((g) => g === GUI_SHOOTING) && opened.join() === [OPEN_EVF, OPEN_TFT].join()
        && JSON.stringify(reads) === JSON.stringify(CHANGE_OUTLINE_READS.map((a) => [h8(a), 0]).flatMap((x, i, all) => i ? [] : [...all, ...all])),
        `camapp 3 from the Super Control Panel (${gui0}, the histogram's run word ${run}): LV and the eye switch land on ${got} (want the shooting screen ${GUI_SHOOTING}), opened ${opened.map(h8)}, ChangeOutline's reads ${JSON.stringify(reads)}`);
    } catch (e) { bad.push(`camapp 3 from the SCP: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  // camapp 3: the firmware's own output change to the EVF, from the lab task in lab time (as S-SHUTDOWN runs shutDown)
  {
    const pl = player(true, 'on'), s = pl.session, lab = s.lab, sent = [];
    try {
      const { STEP_HOOKS, WAIT_HOOKS_PER_MS } = await import('../src/lab/nav.mjs');
      s.idle_slice(lab.lab_time() + 1000e6);
      for (const a of TRA_EXEC) watch(lab, a, (l, r) => { const id = tra(l, r); if (id === TRA_OUTPUT) sent.push([id, l.sim.u32((r.a1 >>> 0) + 32)]); }, 'test: TRA 588');
      const run = lab.sim.u32(HIST_RUN), o0 = lab.sim.u32(OPENED), e0 = lab.kernel.errors.length;
      const obj = lab.call(CAM_API, null, null, null, 200000).a0 >>> 0, fn = disasm(lab.sim.u32(lab.sim.u32(obj) + 20));
      const lt = lab.lt, prev = lt.on_idle, settling = lt.settling, deadline = lab.lab_time() + 3000e6;
      lt.on_idle = () => { if (lab.lab_time() < deadline) { lab.run_to_event(deadline); return 'again'; } throw new Error('test: the output change did not return in 3 s of lab time'); };
      lt.settling = true;
      let rc;
      try { rc = lab.calls(fn, { a0: obj, d0: EVF_DEVICE, d1: 0, a1: 0 }, undefined, undefined, STEP_HOOKS * 4 + 3000 * WAIT_HOOKS_PER_MS).d0 >>> 0; }
      finally { lt.on_idle = prev; lt.settling = settling; }
      s.idle_slice(lab.lab_time() + 500e6);
      const logged = lab.kernel.errors.slice(e0).filter(([c, , , w]) => c === HIST_ERRLOG && w.includes(HIST_ISR_LOG));
      ok(fn === OUTPUT_CHANGE && rc === 0 && run === 1 && o0 !== OPEN_EVF && lab.sim.u32(OPENED) === OPEN_EVF && JSON.stringify(sent) === JSON.stringify([[TRA_OUTPUT, EVF_DEVICE]]) && logged.length === 1,
        `camapp 3: vt+20 ${h8(fn)}(${EVF_DEVICE}) returns ${h8(rc)}, TRA 588 ${JSON.stringify(sent)}, opened ${h8(o0)} -> ${h8(lab.sim.u32(OPENED))} with the histogram running (${run}), ${h8(HIST_ERRLOG)} logged ${logged.length} time(s)`);
    } catch (e) { bad.push(`camapp 3 output change: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

export async function leverSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, watch, disasm } = await setup();
  for (const camapp3 of [true, false]) {
    const tag = camapp3 ? 'camapp 3' : 'camapp 1';
    const pl = player(camapp3, 'off', 'in'), s = pl.session, lab = s.lab, ca = s.camapp;
    const hits = { power: 0, standby: 0, nothing: 0, unset: 0, shut: 0 };
    try {
      s.idle_slice(lab.lab_time() + 500e6);
      watch(lab, SQP_POWER_EVENT, () => { hits.power += 1; }, 'test: APPEVENT_CAMST_POWER');
      watch(lab, SQP_STANDBY_BRANCH, () => { hits.standby += 1; }, 'test: the sequence word\'s other branch');
      watch(lab, SQP_POWER_NOTHING, () => { hits.nothing += 1; }, 'test: the power code\'s return');
      watch(lab, SQP_ERRSEQ_UNSET, () => { hits.unset += 1; }, 'test: no error sequence set');
      watch(lab, SHUT_DOWN, () => { hits.shut += 1; }, 'test: CameraCommon::shutDown');
      const phase = () => (lab.sim.u32(SEQ_CONTROLLER) ? lab.sim.u32(SEQ_PHASE) : null);
      const p0 = phase(), w0 = lab.sim.u32(SQP_WORD), lever = leverTrace(lab, watch, disasm);
      const rec = s.switch_input('power', 1 - s.bit_of('power'));
      ca.pump();
      for (let k = 0; k < 30; k++) s.idle_slice(lab.lab_time() + 50e6);
      const sent = ca.tra_native.filter(([id]) => id === TRA_SHUTDOWN).length, codes = rec.uiin.map((u) => u.code);
      const all = Object.values(hits).join();
      if (camapp3) {
        ok(codes.join() === '0x0202000c' && all === '1,1,1,1,0' && w0 === 0 && sent === 0 && p0 === PHASE_STANDBY && phase() === PHASE_STANDBY,
          `${tag}: the lever's off (${codes}) with the sequence word ${w0}: the sequence parts' handler, the standby branch, the power code's return and no error sequence ${all} time(s) (want 1,1,1,1 and shutDown 0); 1.5 s on: TRA ${TRA_SHUTDOWN} sent ${sent} time(s), the phase ${p0} -> ${phase()}`);
      } else {
        ok(codes.join() === '0x0202000c' && all === '0,0,0,0,0' && p0 === null,
          `${tag}: the lever's off (${codes}) with no sequence parts (phase ${p0}): handler, branches and shutDown ${all}`);
      }
      // why: with the cable in the power switch reads as on (item 8130's 0xA55A), so the application gets
      // OLY_POWER_SW_ON, which its shooting state's table does not take
      const lv = lever, item = lab.call(SETTING_GET, { d0: ITEM_USB_POWER, d1: 0, a0: 0 }, null, null, 200000).d0 >>> 0;
      ok(item === ITEM_USB_POWER_ON && lv.levels.join() === '0' && lv.usb_asked >= 1 && lv.events.includes(OLY_POWER_SW_ON) && !lv.events.includes(OLY_POWER_SW_OFF)
        && !lv.handlers.includes(APP_POWER_OFF),
        `${tag}: with the cable in, item ${ITEM_USB_POWER} ${h8(item)} (want ${h8(ITEM_USB_POWER_ON)}): the switch's level ${lv.levels} (want 0), the USB switch asked ${lv.usb_asked} time(s), the application's events ${lv.events.map(h8)} (want ${h8(OLY_POWER_SW_ON)}), handlers ${lv.handlers.map(h8)}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

// E143's default (play.mjs usbIdle: no cable, under every camapp since 4.3.28): the lever's off reaches the
// application as OLY_POWER_SW_OFF, whose shooting-state handler ends the shooting service (TRA 987, which stops CapFls) before it
// calls shutDown(1, 1) itself; the components answer 588 and 586 and the power-off reaches its last write with the
// sub-CPU in standby; S-SHUTDOWN is not listed (docs/hle-gaps/4.3.md 4.3.19)
export async function noCableSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, watch, objects, disasm } = await setup();
  const pl = player(true, 'off'), s = pl.session, lab = s.lab, ca = s.camapp;
  try {
    const used = pl.stand_ins_in_use(), rec0 = Array.from(lab.sim.read(ITEM_DEFAULT, 8), (b) => b.toString(16).padStart(2, '0')).join('');
    ok(s.usb_idle === 'out' && !used.includes('S-SHUTDOWN') && used.includes('H-POWER') && rec0 === 'c21f01005aa50000',
      `camapp 3 starts with no cable (${s.usb_idle}), S-SHUTDOWN not listed (${used.filter((x) => /POWER|SHUTDOWN/.test(x))}); item ${ITEM_USB_POWER}'s default record ${rec0} (want c21f01005aa50000)`);
    const [cmp] = objects(lab, CMP_SHT_VT), [fls] = objects(lab, CAP_FLS_VT), lever = leverTrace(lab, watch, disasm), n0 = ca.tra_native.length;
    const fls0 = [];
    // CapFls's state at each TRA's exec (TRA_EXEC's first entry is the one camapp 3's TRAs take, X)
    for (const a of TRA_EXEC) watch(lab, a, (l, r) => fls0.push([l.sim.u32((r.a1 >>> 0) + 4) & 0xFFFF, l.sim.u32(fls + RX_STATE)]), 'test: TRA and CapFls');
    let rec = null, err = null;
    try { rec = pl.power('off'); } catch (e) { err = e; }
    const off = rec?.power_off, follow = off?.follow ?? [], tras = ca.tra_native.slice(n0).filter(([id]) => id !== 944 && id !== 994);
    const ids = tras.map(([id]) => id), at = (id) => ids.indexOf(id), flsAt = (id) => fls0.find(([t]) => t === id)?.[1];
    ok(!err && lever.levels.join() === '1' && lever.usb_asked === 1 && lever.events.length && lever.events.every((x) => x === OLY_POWER_SW_OFF) && lever.handlers.includes(APP_POWER_OFF),
      `camapp 3 no cable: the switch's level ${lever.levels} (want 1, the USB switch asked once: ${lever.usb_asked}), the application's events ${lever.events.map(h8)} (want ${h8(OLY_POWER_SW_OFF)} at each of the state's two tables) to ${lever.handlers.map(h8)} (want ${h8(APP_POWER_OFF)}) ${err?.message.split('\n')[0] ?? ''}`);
    ok(at(TRA_END_SHOOTING) >= 0 && at(TRA_END_SHOOTING) < at(TRA_OUTPUT) && at(TRA_OUTPUT) < at(TRA_SHUTDOWN) && tras.every(([, , res]) => res === 0)
      && flsAt(TRA_END_SHOOTING) === FLS_RUNNING && flsAt(TRA_SHUTDOWN) === FLS_STOPPED_STATE,
      `camapp 3 no cable: TRA ${TRA_END_SHOOTING} before ${TRA_OUTPUT} before ${TRA_SHUTDOWN}, all answered 0: ${JSON.stringify(tras.map(([id, , res]) => [id, res]))}; CapFls at 987 ${flsAt(TRA_END_SHOOTING)} (want ${FLS_RUNNING}), at 586 ${flsAt(TRA_SHUTDOWN)} (want ${FLS_STOPPED_STATE})`);
    const sd = follow.filter((c) => c.fn === 'shutDown'), st = follow.filter((c) => c.fn === 'startShutDown');
    ok(sd.length === 1 && st.length === 1 && sd[0].mode === 1 && sd[0].reason === 1 && /disasm 0x5107f160/.test(sd[0].from) && off?.request_word === 127
      && off?.scpu.power === 'standby' && pl.session === null && pl.phase === 'off',
      `camapp 3 no cable: the application's shutDown(1, 1) from 0x5107f160 followed to the last write (the request word ${off?.request_word}, the sub-CPU ${off?.scpu.power}, the Player ${pl.phase}): ${JSON.stringify(follow)}`);
    let cmpState = null;
    try { cmpState = lab.sim.u32(cmp + RX_STATE); } catch { /* the lab closed */ }
    ok(cmpState === null || cmpState === CMP_ENDED, `camapp 3 no cable: the shooting component ends in state ${cmpState} (want ${CMP_ENDED})`);
  } catch (e) { bad.push(`camapp 3 no cable: ${e.message.slice(0, 600)}`); }
  try { pl.close_session(); } catch { /* closed by the power-off */ }
  return { checks, bad };
}

export async function standbySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, watch } = await setup();
  for (const control of [false, true]) {
    const tag = control ? 'control (the reader not listed)' : 'camapp 3';
    const pl = player(true, 'off'), s = pl.session, lab = s.lab, read = [];
    try {
      watch(lab, STANDBY_READ, (l, r) => read.push([r.d0 | 0, l.sim.u32(STANDBY_WORD)]), 'test: the standby entry\'s module-9 read');
      if (control && !lab.takeover_allowed.delete(STANDBY_READ)) throw new Error('the standby entry\'s read is not in the S-TAKEOVER scope');
      for (const [id, action] of [['s1', 'down'], ['s2', 'down'], ['s2', 'up'], ['s1', 'up']]) pl.run_input({ type: 'key', id, action });
      const before = read.length;
      let err = null;
      try { for (const value of [1, 0]) pl.run_input({ type: 'switch', id: 'fw_121c', value }); } catch (e) { err = e; }
      if (!control) {
        ok(!err && before === 0 && JSON.stringify(read) === JSON.stringify([[0, 1]]) && s.status().gui === GUI_SHOOTING,
          `${tag}: a lens attach after a shot: the standby entry reads module 9's state ${JSON.stringify(read)} (want [[0, 1]]: the components' 0 with its word set), ${before} read(s) before it; ${err ? err.message.slice(0, 200) : `GUI ${s.status().gui}`}`);
      } else {
        ok(err && new RegExp(`S-TAKEOVER scope: module 9 state read from \\S+ \\(disasm 0x${STANDBY_READ.toString(16)}\\)`).test(err.message),
          `${tag}: the same step stops at the scope guard: ${err?.message.slice(0, 200)}`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

// tokens3bSession (the header): golden's tokens-3b inputs under --camapp 3, with the EVF's level drawn and, as the
// control, refused
export async function tokens3bSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const zlib = await import('node:zlib');
  // the WINDOWS token's zlib, as bin/run.mjs gives it
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    deflate: (b, level) => new Uint8Array(zlib.deflateSync(b, { level })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)) };
  const doc = JSON.parse(fs.readFileSync(path.join(new URL('..', import.meta.url).pathname, 'scenarios/calls/tokens-3b.calls.json'), 'utf8'));
  const [, , , , ctor] = doc.actions[0];
  const inputs = doc.actions.filter(([, t, m]) => t === 'player' && m === 'submit').map(([, , , [inp]]) => inp);
  const name = (inp) => (inp.type === 'token' ? inp.token : `${inp.id} ${inp.action}`);
  for (const control of [false, true]) {
    const tag = control ? 'tokens-3b under camapp 3, A-EVFLEVEL-1 off (control)' : 'tokens-3b under camapp 3';
    const pl = new Player({ ...PLAYER_PARSER, ...ctor, out: '<out>', no_browser: true, camapp: 3 }, env);
    const results = [];
    try {
      pl.open_session();
      const lab = pl.session.lab;
      if (control) lab.assume('A-EVFLEVEL-1', false, [1]);
      let device = pl.session.device, plancs = null, drawn = 0;
      for (const inp of inputs) {
        const seq = pl.submit(inp);
        pl.tick();
        const r = pl.pop_result(seq);
        // the session as the input left it (an error closes it: no_wait_on_error)
        if (pl.session) { device = pl.session.device; plancs = [1, 2, 3].map((n) => lab.vsc.bank(1).get(`OSD${n}PLANC`)); drawn = lab.vsc.level_assumed(); }
        const error = r ? r.error ?? null : 'no result after its tick';
        results.push([name(inp), device, error]);
        if (error) break;
      }
      const err = results.find(([, , e]) => e), evf = results.filter(([, d]) => d === 'evf');
      const shown = results.map(([n, d, e]) => `${n}@${d}${e ? `: ${String(e).slice(0, 160)}` : ''}`).join('; ');
      if (!control) {
        ok(pl.camapp_native_tra && pl.camapp_play_native && !err && results.length === inputs.length && evf.length === 6
          && plancs.every((x) => x === EVF_PLANC) && pl.stand_ins_in_use().includes('A-EVFLEVEL-1') && drawn > 0,
          `${tag}: every input runs (${results.length} of ${inputs.length}, ${evf.length} after LV on the EVF), the EVF's OSD planes at ${plancs?.map(h8)}, A-EVFLEVEL-1 in use (composites ${drawn}): ${shown}`);
      } else {
        ok(err && err[0] === 'WINDOWS' && err[1] === 'evf' && /no composite/.test(err[2]) && /PLANC_UNOBSERVED/.test(err[2]) && drawn === 0,
          `${tag}: the EVF's first WINDOWS stops at the refused composite: ${shown}`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2];
  partNamed(only, ['power', 'lever', 'evf', 'standby', 'nocable', 'tokens3b']);
  const run = async (name, fn) => (!only || only === name ? fn() : { checks: 0, bad: [] });
  const p = await run('power', powerOffSession), l = await run('lever', leverSession), e = await run('evf', evfSwitchSession), b = await run('standby', standbySession);
  const n = await run('nocable', noCableSession), t = await run('tokens3b', tokens3bSession);
  console.log(`camapp 3's power-off: ${p.checks - p.bad.length}/${p.checks}; the lever's off in the components: ${l.checks - l.bad.length}/${l.checks}; camapp 3's display switch: ${e.checks - e.bad.length}/${e.checks}; the standby entry's module-9 read: ${b.checks - b.bad.length}/${b.checks}; camapp 3's power-off with no cable: ${n.checks - n.bad.length}/${n.checks}; tokens-3b under camapp 3: ${t.checks - t.bad.length}/${t.checks}`);
  [...p.bad, ...l.bad, ...e.bad, ...b.bad, ...n.bad, ...t.bad].forEach((x) => console.log('  ', x));
  process.exit(p.bad.length || l.bad.length || e.bad.length || b.bad.length || n.bad.length || t.bad.length ? 1 : 0);
}
