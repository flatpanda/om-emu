// Interactive play mode's session: the firmware tables, CONTROLS, idle_images,
// PlayLab (observers and stand-ins: S-HEAP, S-DISPQ, blocked sends, S-BGDRAW, S-TPREG and the touch observers,
// the A15 bracket recorder, S-CPU2) and PlaySession (bring-up, every input: keys, the shutter
// sequence, H-G4SET and H-JSINJECT, switches, the mode dial, dials, touch, the live display switch, the camera
// application (S-CAMAPP, camapp.mjs), idle slices and frames, trim, status, the debug tokens). The Player (queue, lab time, replay) is in
// player.mjs. The mutants (opts.mutant, the Player's --x-mutant: negative controls) sit at the sites they break.
// Addresses are disassembly notation unless marked run-time.
import { watchRequests } from './imgwatch.mjs';
import { A, MODEL, ON_LAB_MODEL, MODEL_INFO, LENS_DEFAULT, IMAGE_BASE, refuseUnmapped, isUnmapped, fact } from '../fw/model.mjs';
import { BOARD, boardKnows } from '../fw/board.mjs';
import { SCPU_DOORBELL, HDMI_WINDOW, HDMI_DOORBELL } from '../machine.mjs';
import { SET_INPUTS } from '../dev/scpu.mjs';
import { PLUG, UNPLUG, EDID, W_EDID_LEN, W_CABLE, W_DDC_READS, W_SCDC_WRITES, W_DDC_REFUSE, W_DDC_REFUSED } from '../dev/hdmi.mjs';
import { sinkEdid, sinkByName, DEFAULT_SINK } from './edid.mjs';
import { HdmiView } from './hdmilv.mjs';
import { DML_CHOICES } from './mdetnet.mjs';
import { makeAccelerometer, accOf } from './acc.mjs';
import { Storage, STORAGE, SECOND, lockRefusal, holderLock } from './storage.mjs';
import { UsbStorage, cableSwitch, FILE_OPS as USB_FILE_OPS } from './usbstore.mjs';
import { SdCard, cardSectors } from './sdcard.mjs';
import { cardPut, CardFsError } from './cardfs.mjs';
import { NativeLens, lockLens } from './lens.mjs';
import { lensOf, builtinLens, BUILTIN_LENSES, BUILTIN_RANGE, MAX_ZOOM_STEPS } from './lenses.mjs';
import { ResNand } from './resnand.mjs';
import { NandCtl } from './nandctl.mjs';
import { FirmwareUpdate } from './fwupdate.mjs';
import { IoExpanders, PowerOff, PowerError, POWER_OFF, POWER_CUT, SHUTDOWN_REASONS, SupplyCut, startPowerManager, laterInits, laterReady, ioexpKeyPath, ioexpPbhInit } from './power.mjs';
import { PD_SUPPLY, SCAN_IDLE } from './scpudev.mjs';
import { SysWatchdog } from './syswdt.mjs';
import { PORT_EXPANDER_CHANNEL, portExpanderStart } from './portexp.mjs';
import { dpcInit, sioStart, powerTaskStart } from './bodystart.mjs';
import { FieldSensors } from './tgsensors.mjs';
import { SioBus } from './sio.mjs';
import { BodyExpanderChip, IOEXP_CHANNEL } from './ioexpchip.mjs';
import { allowIndexPage } from './shoe.mjs';
import { flashSource } from './shoeflash.mjs';
import { isMcuBringUp } from './ismcu.mjs';
import { EyePoll, EyeSensor, eyeFact, eyePollFact } from './eye.mjs';
import { SceneLight, lightRefusal } from './scenelight.mjs';
import { liveLight, liveKey, shotLight } from './livewb.mjs';
import { UsbDevice } from './usbdev.mjs';
import { PtpHost, PtpHostError } from './ptphost.mjs';
import { HostView, hostRecordFacts } from './ptpview.mjs';
import { takeQueueNames } from './take.mjs';
import { TOUCH_CONTROLLERS } from './touchpanel.mjs';
import { imageView } from '../fw/image.mjs';
import { IIC_WAITS_E143, TOUCH_TASK_QUEUE_E143, MODE_DIAL_E143, SIO_E143, STROBE_CHARGE_E143, AD_E143, POWER_OFF_LIB } from '../fw/facts-const.mjs';
import { dialPost, guiEvent, joystickInit, lvStateSetting, evfRefused, scpuAttachSites, scpuPort } from '../fw/facts-controls.mjs';
import { heapBlocks, caTouchEvent, loggerFlag, heapMemory } from '../fw/facts-play.mjs';
import { callAt } from '../fw/facts-scan.mjs';
import { outputHolds } from '../fw/facts-ui.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { FACTS } from '../fw/ports.mjs';
import { GUI_TOUCH_E143, TAKE_FILLS_E143, UI_OUT_START_E143, valueAt } from '../fw/facts-const.mjs';
import * as D from './display.mjs';
import * as IRQ from './irq.mjs';
import * as K from './kernel.mjs';
import * as MM from './menu.mjs';
import * as N from './nav.mjs';
import * as HLE from './hle.mjs';
import { FirmwareError, disasm, runtime, where } from './hle.mjs';
import { ValueError, KeyError, AssertionError, lookup } from './errors.mjs';
import { packRegs } from './sim.mjs';
import { Unported } from '../core/mem.mjs';
import { show } from '../util/show.mjs';
import { deepEqual } from '../util/equal.mjs';
import { decimalInt } from '../util/parse.mjs';
import { pack, unpack, bytesHex, bytesBase64 as base64 } from '../util/bytes.mjs';
import { hex, hexDigits as fx, hex8 as h8, hex4 as h4 } from '../util/hex.mjs';
import { spacedJson } from '../util/tracejson.mjs';
import { Tally } from '../util/tally.mjs';
import { displayed_windows, osd_fetches } from './windows.mjs';
import { SettingsIds } from './settings_ids.mjs';
import * as SC from './scene.mjs';
import * as LV from './lvarea.mjs';
import { askedFrames, framesOf } from './ndlive.mjs';
import { resized } from './rawscene.mjs';
import { sceneRows, frameRows } from './stillrows.mjs';
import { engineOutline, engineParams, shownPart } from './engpeak.mjs';
import { CamApp, movSecond, movSound, LENS_MOUNT, LENS_FOCAL, MODULE_EVENT_PUBLISH, CA_MODULE9_READERS, CA_TASK_ENTRIES, pcPdQueue, OUTPUT_DISPLAY, OUTPUT_NONE, OUTPUT_OF, TRA_OUTPUT_DEVICE } from './camapp.mjs';
import { CameraSleep, sleepRefusal } from './sleep.mjs';
import { fit } from './playhist.mjs';
import { squareView } from './playzoom.mjs';
import { MecCount, STATE_WRITE } from './mec.mjs';
import { AudioOut } from './audio.mjs';
import { AudioHw } from './audiohw.mjs';
import { SoundIn } from './soundin.mjs';
import { PhonePosition, positionOf } from './phonepos.mjs';
import { BLE_CHOICES } from './blepeer.mjs';
import { Battery, batteryOf, installBatteryChecks } from './battery.mjs';
import { Heat, pairsOf } from './heat.mjs';
import { REST_C, Temperature, temperatureOf } from './temperature.mjs';
import { Cpu2, CPU2_QUANTUM } from './cpu2.mjs';
import { Cpu3 } from './cpu3.mjs';
import { Cpu1, Cpu1Alone, CPU1_ALONE } from './cpu1.mjs';
import { BootLoader, stagedSections } from './loader.mjs';
import { AfNative } from './afnative.mjs';
import { C3dNative, c3dRefusal } from './c3dnative.mjs';
import { dspRefusal } from './dspmodel.mjs';
import { INSN_NS_DEFAULT } from '../dev/sched.mjs';
import { labSoundArea, STAND_IN as SOUNDRES } from './soundres.mjs';
import { DisplayQueue } from './dispq.mjs';
import { DisplayTask, ChangeTask, displayTaskMode } from './disptask.mjs';
import { BODY_ALIASES } from './playui.mjs';
import { ZOOM_DIRS, ZOOM_KEYS, zoomDriveAt, zoomDriveRefusal } from './zoomdrv.mjs';
import { EncoderPath, encoderFact, encoderBoard } from './encoder.mjs';

export const UIIN_VARIANT = A(0xA32DAB38), XLAT = A(0x60E48E60), XLAT_SWITCH = A(0x60E49560), SWITCH_STATE = A(0x50424F9A);
// the E143 family: the bodies whose CPUs 1, 2 and 3 (src/lab/cpu1.mjs, cpu2.mjs, cpu3.mjs, A()) and TAKE's tasks
// (src/lab/take.mjs; docs/hle-gaps/4.1.md 4.1.34) run natively in the lab
export const E143_FAMILY = ['E143', 'E146', 'E147'];
const EV_NAMES = A(0x60DD3150), MSG_NAMES = A(0x6159A3A4), EV_MAP = MM.EV_MAP;
export const UI_IN = A(0x5014B736), UI_IN_PUSH = A(0x5014CB74), UI_IN_RING_INIT = A(0x5014CB5F);
const UI_IN_RING = [A(0xA32DAB9C), A(0xA32DABA0), A(0xA32DAB54)], UI_IN_FLAG = A(0x60043010);
// the DISPLAY queue's id word and its static id (src/fw/facts.mjs displayQueue; given by hand before the rule, which
// gives them back: E143 0x88, E146 and E147 0x89, E144 0x8c from the queue name table and 0x60514cb8, D)
const displayQueue = () => [fact('display.queue_word', 0x600432D4), fact('display.queue_id', 0x88)];
const UI_IN_POST = A(0x5014C956), UI_IN_FWD = A(0x5014C3EB), UI_IN_SINK = A(0xA32DABA4), UI_IN_POST_EXT = A(0x50025095);
// where the post passes a code on to the sink (src/fw/facts.mjs uiInForward): E143's forward, called at three places of
// its post with the code in d0 (D); a build that inlines the forward (the E118 family) has the sink's test at three
// places of its post, each with the code in a register of its own (D)
const uiInForward = () => fact('ui_in.forward', [{ at: UI_IN_FWD, reg: 'd0' }]);
// the posts that pass the forward by, by their return address: the dial step's (E143's 0x5014bc0c) where the image has
// it (src/fw/facts.mjs dialPost, on every body; the map's place missed it on most), the joystick's by the map
const uiInDirect = (image) => {
  const slots = N.dialSlots(image), out = new Map([[A(0x5014E374), 'joystick']]);
  if (slots) out.set(dialPost(image, slots, UI_IN_POST_EXT), 'dial step');
  return out;
};
export const G4_IMAGE = A(0x629887E4);
const JS_DIR_CODE = 0x1234, JS_DIR2_CODE = 0x1236, JS_QUERY = A(0x50425355);
// H-G4SET: whether group 4 (E143: HDMI, CEC, lens) goes through the firmware's own group-4 producer G4_SET, read when
// a session is brought up: E143's does (X); a model's MODELS g4set gives its own with its evidence, and a model
// without one is refused there
const g4set = () => fact('g4set', true);
// The SCPU init's two IRQ attaches, read from the run-time image (src/fw/facts-controls.mjs scpuAttachSites): the event
// word's IRQ to the handler `events` (a disassembly address), then the alarm channels' (board scpu.timers.irq), both
// through the lab's attach. Returns {start, end: the run-time pcs they lie between, level: the alarms' IRQ's, handler: its
// run-time address}
export function scpuAttaches(image, events, eventIrq, alarmIrq) {
  const f = scpuAttachSites(image, eventIrq, alarmIrq);
  if (f.events.handler !== runtime(events) || f.attach !== runtime(IRQ.ATTACH_WRAPPER) - IMAGE_BASE) throw new PlayError(`H-SCPUIRQ: the SCPU init attaches IRQ ${eventIrq} to ${h8(disasm(f.events.handler))} by ${h8(disasm(IMAGE_BASE + f.attach))}, not to ${h8(events)} by ${h8(IRQ.ATTACH_WRAPPER)}`);
  return { start: IMAGE_BASE + f.at, end: IMAGE_BASE + f.end, level: f.alarms.level, handler: f.alarms.handler };
}
// UI_IN's group 0 (the power lever, the Fn lever, S1, 0x1229 and three of the SCPU's request lines) through the SCPU
// interface's port and event words (src/dev/scpu.mjs, board scpu.events), with the firmware's part from the body's model
// entry (src/fw/models.mjs scpu_port: E143, E146, E147; docs/hle-gaps/4.7.md 4.7.2) or read from its image (the
// boards before the OM-1, whose ports carry five of these keys: src/fw/facts-controls.mjs scpuPort, docs/model-survey.md
// finding 204): the bring-up attaches the event word's IRQ and registers UI_IN's callback (H-SCPUIRQ, H-UIINPORT) and a
// group-0 input sets the ports' levels (H-SCPUPORT), so the IRQ's handler, UI_IN's callback, its push and its flag run
// natively. The mutant no-scpuport keeps S-KEYBITS' push of the group on the boards before the OM-1 (a test's control)
const scpuPortOf = (image, off) => {
  if (MODEL_INFO.scpu_port) return MODEL_INFO.scpu_port;
  const { events: { ports, irq }, timers } = BOARD.scpu, at = { ports: MM.SCPU + ports, irq, alarm: timers.irq };
  return off ? null : ruleOf(image, `scpuPort ${at.ports} ${at.irq} ${at.alarm}`, () => scpuPort(image, at));
};
const SCPU_PORT_GROUP = 0;
// H-UIINSCAN: UI_IN's module init (not run) asks the sub-CPU for its port scan, 0x5005d36a at 0x5014bfb2: the request
// 0x88 over the link (retried while the reply's busy byte is set, errlog 0x19002710 after 5000), and the reply's bit 0
// into group 4's switch 0x0400 through the group-4 producer (0x5005d44c -> 0x5014d537), D. The lab runs it in the
// init's place on a body whose sub-CPU link runs and whose UI_IN has the request (fact scpu.port_scan): the sub-CPU
// (S-SCPUDEV) answers from its scan's levels and enables its report, so later changes of the switch come as the
// sub-CPU's message 0x08, which PER_SCPU's poll takes and its handler 0x5005d43e gives the same producer (D)
const UIIN_PORT_SCAN = A(0x5005D36A);
const uiinScan = () => fact('scpu.port_scan', true);
// Host environment lookup: prefer an explicit value from env, falling back to Node's process.env for CLI and tests.
export function envVar(env, key, name, fallback = undefined) {
  const fromEnv = env?.[key];
  if (fromEnv !== undefined) return fromEnv;
  return globalThis.process?.env?.[name] ?? fallback;
}
// S-ISMCU's opt-in (src/lab/ismcu.mjs; docs/hle-gaps/4.7.md 4.7.61): opts.is_mcu, env.is_mcu or OM_IS_MCU 'native', on a
// board with the IS controller's pins; 'off', the default: no pins, no BC driver, S-TAKEREQ and S-TAKEBC as before
export function isMcuWanted(opts, env) {
  const v = opts.is_mcu ?? envVar(env, 'is_mcu', 'OM_IS_MCU');
  if (v === undefined || v === 'off') return false;
  if (v !== 'native') throw new ValueError(`is_mcu ${show(v)}: only 'native' or 'off'`);
  if (!boardKnows('is_link')) throw new ValueError(`is_mcu native: ${MODEL}'s IS controller pins are not read (src/fw/board.mjs is_link)`);
  return true;
}
// USB_IDLE (docs/hle-gaps/4.10.md 4.10.2, 4.10.3; docs/hle-gaps/4.3.md 4.3.28): the USB cable at a session's start, as
// the sub-CPU's PC13 (active low, D): 'out' (PC13 high, no cable) or 'in' (PC13 low), opts.usb_idle, env.usb_idle or
// OM_USB_IDLE. The sub-CPU's model (S-SCPUDEV, or its own firmware with OM_EMU_SCPU=native) starts its port scan at
// that level, so UI_IN's module init takes it from the scan's first report; S-USBCABLE's first step is then a plug.
// With 'out' the lever's off makes the application call startShutDown itself, and H-POWER follows that call
// (src/lab/power.mjs); with 'in' S-SHUTDOWN makes the call. Why the cable decides (D, docs/hle-gaps/4.3.md 4.3.19):
// UI_IN's level getter 0x5014c015 answers the power switch (code 12) with the USB switch's level (0x0400) while the
// settings item 8130 holds 0xA55A, its default in the image's table, so with the cable in the lever's off reaches the
// application as OLY_POWER_SW_ON. The default is 'out' on every body that runs UI_IN's module init natively (E143, and
// E146 and E147 since 2026-12-05, docs/hle-gaps/4.7.md 4.7.23), under every control camapp: the lab's start is the power lever's with no cable (the ported bodies' idle image,
// IDLE_SWITCH_STATES), and the sub-CPU's firmware pulls PC13 up (PUCRC 0x2020, D: docs/om1-scpu-spec.md), so with
// nothing driving it the scan reads no cable (4.3.28). Until 2026-12-03 it was 'out' under control camapp 3 alone
// (4.3.19). A body whose UI_IN init does not run natively (the mutant no-uiininit; no body with a sub-CPU model since
// 2026-12-05) keeps 'in', and 'out' is refused there (below); an explicit usb_idle or OM_USB_IDLE still wins
export const USB_IDLE = { in: 0, out: 1 };
export function usbIdle(o, env = null) {
  const v = o?.usb_idle ?? envVar(env, 'usb_idle', 'OM_USB_IDLE')
    ?? (uiinInit() !== null && o?.mutant !== 'no-uiininit' ? 'out' : 'in');
  if (!Object.hasOwn(USB_IDLE, v)) throw new ValueError(`usb_idle ${show(v)}: in or out`);
  // (X, E146 before its H-UIININIT: H-UIINSCAN in UI_IN's init's place decodes the scan's 0x0400 at state 1 against the
  // lab's idle image, which keeps it at 0: the image's start with no cable is not read there)
  if (v === 'out' && (uiinInit() === null || o?.mutant === 'no-uiininit')) throw new ValueError(`usb_idle out: ${MODEL} does not run UI_IN's module init natively here (H-UIININIT, src/fw/models.mjs uiin_init${o?.mutant === 'no-uiininit' ? '; the mutant no-uiininit' : ''}), so its idle image holds the USB switch 0x0400 at a cable in`);
  return v;
}
// H-UIININIT (src/fw/models.mjs uiin_init; docs/hle-gaps/4.7.md 4.7.17): on a body that gives it, UI_IN's module init
// runs natively at the bring-up in place of H-UIINRING, S-BOOTKEY and H-UIINSCAN: its calls, read from its bytes, in its
// order, but for the ones the body's entry leaves out (E143's and E146's key read, ioexp_keys, where no IO expander
// answers, 4.7.27; E147 none, 4.7.26). Its key
// step (E143 0x5014e3ab) stores the boot key from the key table at the wake factor, configures the SCPU's ports from
// its bit table (0x5004e3fc, A-SCPU-4), clears the SCPU interface's word 0x04 and registers UI_IN's IRQ 320 callback
// (H-UIINPORT's registration); 0x5014d49e sets the producer group's image and old state (PRODUCER_GROUP: E143's group
// 4, E147's group 6); the port scan is H-UIINSCAN's request;
// the key init (E143 0x5014d62e, E146 0x5015138f, E147 0x50159114) reads and arms group 1's GIO key pins (H-GIOKEYS,
// below uiinKeyPins); the key read (E143 0x5014d97a, ioexpKeysRead below) asks the body IO expander for group 3's
// keys held (its task's answer, H-IOEXPTASK; S-IOEXP's with ioexp_task off).
// S-WAKEFACTOR: the SCPU init, which stores the wake factor, does not run (the halfword stays 0, the factor of a start
// with the interface's bit 1 of word 0x00 clear, E143 0x5004ddbe..ca, D), so the lab sets it to the power button's,
// 1: the factor the init stores for bit 0 of the interface's word 0x90 (0x5004ddda..e2, D), whose key table entry is
// the power switch's code (E143 0x60224094[1] = 0x000c, X), as S-BOOTKEY set the key. Set after PER_SCPU's start,
// which took the factor 0 and reset the sub-CPU ("SCPU RST!", 4.7.1): the lab's link start stays a cold start (I)
const uiinInit = () => MODEL_INFO.uiin_init ?? null;
export const WAKE_POWER_BUTTON = 1;
// H-ADINIT (src/fw/facts.mjs adDriver, fact 'adc'; src/dev/adc.mjs; docs/hle-gaps/4.7.md 4.7.20): the A/D driver's
// init (E143 0x5004d3c3), which the boot calls at stage 0_3..0_l (0x50023f55), after its head's deferred-call init
// and before UI_IN's module init (1_l, 0x50024b7d; 4.6.5's table, D), natively at the bring-up in that order: the
// channel table (0xa32bff10, count 0xa32bff14) filled from the record of the core byte, the request ring cleared and
// the converter's IRQ 319 attached. A request then finds its channel and runs through the converter (0x5004d831), and
// its end posts its completion as a deferred call (E143's table gives every channel completion kind 5, 0x5004d1ee ->
// 0x500503d4, D), so the deferred calls' init runs before it, also on a body whose native lens ran it in its own
// bring-up (H-DPCINIT, src/lab/lens.mjs). A body whose board gives the converter, whose facts give the init and which
// AD_BODIES lists runs it: E143, E146 and E147. E146's 6-channel table [[1,6,5],[2,0,5],[3,2,5],[4,1,5],[5,3,5],
// [12,7,5]] is E143's (D); E147's has 8 channels [[1,3,5],[2,0,5],[4,1,5],[12,6,5],[13,7,5],[14,5,5],[15,8,5],
// [16,2,5]] (D, docs/hle-gaps/4.7.md 4.7.25). The mutant no-adinit keeps the path before, where every request takes
// the driver's 'no channel' path (a deferred completion with no samples; UI_IN's channel open logs 0x28001511 for each
// channel it opens, 4.7.17). The converter's channels' values (src/dev/adc.mjs values), by the driver's channel (the
// table gives each its converter channel, D):
// - UI_IN's channels (src/fw/models.mjs uiin_init ad: [driver channel, the word where UI_IN's open stores the
//   channel's threshold table, the UI_IN group its completion writes]; E143's and E146's one, 12, the mode dial's
//   group 2; E147's four, 12..15, groups 2 (a key ladder of eight keys), 3 (the mode dial), 4 (the still / movie
//   switch 0x1909) and 5 (the creative dial 0x1906), D): UI_IN maps a sample v to position k where t[k] <= v <
//   t[k + 1] in the table (E143 0x5014d1bc: eleven words, 0x602243c8: 0, 0xac, 0x1f9, 0x330, 0x467, 0x5b7, 0x710,
//   0x884, 0xa08, 0xb63, 0xe0b; E147 0x501587e7, 0x50158953, 0x50158abe, 0x50158c29: 8, 10, 3 and 5 positions, one
//   for each entry of the group), to 0 where no interval holds v, and writes 1 << k as the group's image (E143
//   0x5014cf0a, 0x5014d078, D). The lab gives the midpoint of the interval of the position the lab's image of the group
//   holds, or with none held (E147's eight keys all released, image 0) of the range above the table's last bound to
//   the converter's 12 bits (A-ADC-5, I: any value in it is the same position to the firmware); an image with more than
//   one position has no value (no sample gives it)
// - the power manager's channels (E143 1..5, E147's readers the same code with E147's table holding 1, 2 and 4; the
//   readers of 0x50042366: 1 at 0x500427e0 and 0x50042ecd; 2 and 3, BODY and PBH vb_ad, at 0x50045b75 and 0x50045b89,
//   and 0x5004317e; 4 and 5, BODY and PBH TEMP AD, at 0x50045a5e and 0x50045a72, D): 2 as channel 1, 4 S-PACKTEMP's
//   thermistor (heat.mjs), 3 and 5 a grip's pack that is out: 0, and the top of the scale (the temperature step's
//   bands, 0x5004675d: above 3024, 2501..3024, 1663..2500, below; its 'inserted' test 0x500467e8: below 3766, D). Until
//   2026-12-28 the four read 0, a pack at the hottest band with no voltage of its own (A-ADC-4). Channel 1 is the
//   battery voltage check's (0x50042ea3 keeps the reading >> 4, 0x50046971 gives level 100 from the higher of two
//   bounds on, 5 from the lower, else 1, D): S-BATTERY's, the top of the scale, above every bound of the tables (the
//   highest is 0xb8, D), so a charged battery; with 0 the check gives level 1, an empty one (docs/hle-gaps/4.7.md
//   4.7.62)
// - the reference channel (src/fw/models.mjs ad_reference: E147's 16, converter channel 2, D): PER_CCD_TEMP_MAIN's
//   reference read (E147 0x5005161b, after its thermistor reads of channels 7 and 4) takes the mean r of samples 2..5
//   of the channel through the module's A/D read 0x50050ecb, stores it at 0xa32c0010 and moves the thermistor reading
//   v to v - (r - 2048) (0x50051632..0x50051648), so at r = 2048 it corrects nothing (D). The lab gives 2048 (A-ADC-6,
//   I: the code's zero point, what a body reads is ?). The task (0x14, entry 0x50050a7a) runs in a session
//   with --heat only (heat.mjs); the player lists A-ADC-6 once the converter sampled it (docs/hle-gaps/4.7.md
//   4.7.36). E143's and E146's reference read asks for channel 13, which their tables do not hold
// Any other channel has no value: its conversion's start is UNKNOWN (src/dev/adc.mjs)
const AD_FULL_SCALE = 0x1000;
const USB_HOLDS_POWER = 8130;                                  // the settings item of the lever's off with the cable in
const BATTERY_CHANNELS = [1, 2], BATTERY_VOLTS = AD_FULL_SCALE - 1;   // S-BATTERY: the battery check's and the pack's own
const PACK_THERMISTOR = 4, GRIP_VOLTS = 3, GRIP_THERMISTOR = 5;        // S-PACKTEMP (heat.mjs); no grip pack
// ad_poll_group's slice and bound (H-UIINSTART): the polls' period is the record's 10 (X: below 4.7.30's measure)
const AD_POLL_SLICE_NS = 5e6, AD_POLL_LIMIT_NS = 500e6;
// gio_push's slice and bound (H-GIOKEYS' inputs): the pins' callback debounces on a timer of its record's period
// before it pushes (0x5014d8cd, 0x5014d8e3, D); the slice is short so that the step's settle follows the push closely,
// as it follows S-KEYBITS' push (X: with 5 ms slices and the camera application pumped in the wait, an erase all
// started and ended within OK's step)
const GIO_PRESS_SLICE_NS = 250e3, GIO_PRESS_LIMIT_NS = 500e6;
// wake_run's slice and bound (H-SUSPEND): the firmware's way back takes some 1 ms in the low-power function (X)
const WAKE_RUN_SLICE_NS = 5e6, WAKE_RUN_LIMIT_NS = 2e9;
export const AD_REFERENCE_VALUE = 0x800;
export const AD_MAX_CHANNELS = 10;
const AD_ERRLOG = 0x28001511;
export const AD_BODIES = new Set(['E143', 'E146', 'E147']);
const adInit = () => {
  if (!boardKnows('adc') || !AD_BODIES.has(MODEL)) return null;
  if (!ON_LAB_MODEL && !FACTS[MODEL]?.adc) return null;
  return fact('adc', AD_E143);
};
// The zoom steps of a body with a built-in lens, in hundredths of a mm, from its firmware's own table (fact lens.focal's
// table, src/fw/facts.mjs builtinFocal): a u32 a zoom number, from the first to the lens's tele end (lenses.mjs
// BUILTIN_RANGE). Read at a session's start and kept nowhere else; builtinLens refuses steps that do not rise
function builtinSteps(image) {
  if (!LENS_FOCAL?.table) throw new Unported('the built-in lens: no zoom table read (fact lens.focal)');
  const v = imageView(image, IMAGE_BASE, MODEL), { first, row } = LENS_FOCAL.table, steps = [];
  while (steps.at(-1) !== BUILTIN_RANGE[1] && steps.length < MAX_ZOOM_STEPS) steps.push(v.u32(first + row * steps.length));
  return steps;
}
// The module init's calls, from its bytes (E143 0x5014bf91..0x5014bfc5, D): `clr d0; movbu d0,(B); mov d0,(W)`, then
// calls, `cd rel16 regs size` or `dd rel32 regs size`, up to `ret [],4`. {stores: [B, W], calls: [disassembly
// notation]}; throws for any other shape
export function uiinInitCalls(image, init) {
  const v = imageView(image, IMAGE_BASE, MODEL), at = runtime(init);
  if (v.u8(at) !== 0x00 || v.u8(at + 1) !== 0xFC || v.u8(at + 2) !== 0x82 || v.u8(at + 7) !== 0xFC || v.u8(at + 8) !== 0x81) {
    throw new PlayError(`H-UIININIT: UI_IN's module init ${h8(init)} does not open with clr d0; movbu d0,(abs32); mov d0,(abs32)`);
  }
  const stores = [v.u32(at + 3), v.u32(at + 9)], calls = [];
  for (let p = at + 13; ; ) {
    const op = v.u8(p);
    if (op === 0xCD) { calls.push(disasm((p + ((v.u16(p + 1) << 16) >> 16)) >>> 0)); p += 5; }
    else if (op === 0xDD) { calls.push(disasm((p + v.u32(p + 1)) >>> 0)); p += 7; }
    else if (op === 0xDF && v.u8(p + 1) === 0x00 && v.u8(p + 2) === 0x04) break;
    else throw new PlayError(`H-UIININIT: UI_IN's module init ${h8(init)} has 0x${fx(op, 2)} at ${where(p)}, not a call or its ret [],4`);
    if (calls.length > 16) throw new PlayError(`H-UIININIT: UI_IN's module init ${h8(init)} makes more than 16 calls`);
  }
  return { stores, calls };
}
// UI_IN's start stage's calls, from its bytes (E143 0x5014bfc6..0x5014bfe1, E146 0x5014fd27, E147 0x5015707b, D):
// `cd rel16 regs size` calls up to `ret [],4`, in disassembly notation; throws for any other shape
export function uiinStartCalls(image, stage) {
  const v = imageView(image, IMAGE_BASE, MODEL), at = runtime(stage), calls = [];
  for (let p = at; ; p += 5) {
    const op = v.u8(p);
    if (op === 0xDF && v.u8(p + 1) === 0x00 && v.u8(p + 2) === 0x04) break;
    if (op !== 0xCD) throw new PlayError(`H-UIINSTART: UI_IN's start stage ${h8(stage)} has 0x${fx(op, 2)} at ${where(p)}, not a call or its ret [],4`);
    calls.push(disasm((p + ((v.u16(p + 1) << 16) >> 16)) >>> 0));
    if (calls.length > 8) throw new PlayError(`H-UIINSTART: UI_IN's start stage ${h8(stage)} makes more than 8 calls`);
  }
  return calls;
}
// UI_IN's key read (src/fw/models.mjs uiin_init.ioexp_keys; docs/hle-gaps/4.7.md 4.7.27), E143 0x5014d97a, E146
// 0x501516db (the same instructions but for addresses, D): `mov image,a3` and a loop of `cmp N,d1` that fills the N
// bytes of the group's working image with 0xff (+0, +0x12); the body expander's key read (`call` at +0x18: E143
// 0x50055f8c, request 2 into a stack buffer {status, count, events}), whose events, when the status is 0 and the count
// below 4, each go through 0x5014da91 (the event's bit 7 the level, bits 6..4 the byte, bits 3..0 the bit); the image
// copied to the group's old state (`mov old,a0` at +0x49); `mov record,d0` (+0x5b) stored at the stack's +16 and
// passed to the expander driver's registration (`call` at +0x66: E143 0x50055f73, which stores the record's word in
// `mov d0,(word)` at its +9: 0xa32c543c); `ret [d2,a2,a3],32` (+0x6d). The record is the run-time copy of the
// function after the init (+0x70: E143 0x5014d9ea at 0x6016ea0a), the callback the expander task's FIFO read calls
// (its event 4, E143 0x50057026) with its event list; it applies the events as the init does, pushes the image as a record of the
// group (0x5014cb74) and sets UI_IN's flag. The group is the one whose old state the init copies to (E143's and
// E146's group 3). Returns {init, image, bytes, old, record, register, word, request, group}; throws where a byte
// is not the instruction it should be
export function ioexpKeysRead(image, init) {
  const v = imageView(image, IMAGE_BASE, MODEL), at = runtime(init), is = (o, ...b) => b.every((x, k) => v.u8(at + o + k) === x);
  const rel = (o) => disasm((at + o + v.u32(at + o + 1)) >>> 0);
  if (!is(0, 0xFC, 0xDF) || !is(0x12, 0xA5) || !is(0x18, 0xDD) || !is(0x49, 0xFC, 0xDC) || !is(0x5B, 0xFC, 0xCC) || !is(0x66, 0xDD) || !is(0x6D, 0xDF, 0xB0, 0x20)) {
    throw new PlayError(`UI_IN's key read ${h8(init)}: not the instructions of E143's 0x5014d97a at +0, +0x12, +0x18, +0x49, +0x5b, +0x66, +0x6d`);
  }
  const register = rel(0x66), r = runtime(register);
  if (v.u8(r + 9) !== 0xFC || v.u8(r + 10) !== 0x81) throw new PlayError(`UI_IN's key read ${h8(init)}: its registration ${h8(register)} has no mov d0,(abs32) at +9`);
  const k = { init, image: v.u32(at + 2), bytes: v.u8(at + 0x13), old: v.u32(at + 0x4B), record: v.u32(at + 0x5D) >>> 0, register, word: v.u32(r + 11) >>> 0, request: rel(0x18) };
  if (disasm(k.record) !== init + 0x70) throw new PlayError(`UI_IN's key read ${h8(init)}: its record ${h8(k.record)} is ${h8(disasm(k.record))}, not the function after it (${h8(init + 0x70)})`);
  const groups = uiin_layout(image).groups, g = groups.map((x, i) => [x, i]).filter(([x]) => x.old === k.old);
  if (g.length !== 1 || g[0][0].bytes !== k.bytes) throw new PlayError(`UI_IN's key read ${h8(init)}: its old state ${h8(k.old)} of ${k.bytes} bytes is ${g.length} groups' (${g.map(([x, i]) => `${i}: ${x.bytes} bytes`).join(', ')})`);
  return { ...k, group: g[0][1] };
}
// the key read's events for the group's image (the lab's: S-KEYBITS' with --held): each key entry held (its bit at
// its polarity) as (byte << 4) | bit, the event the init applies at level 0; an entry whose polarity is 1 is refused
// (an event of level 0 clears the bit: its held level is 0, D, 0x5014dadf..e9)
export function ioexpHeldEvents(image, g, img) {
  const out = [];
  for (const [b, bit, code, type, pol] of uiin_layout(image).groups[g].entries) {
    if (type !== 2 || ((img[b] >> bit) & 1) !== pol) continue;
    if (pol !== 0) throw new PlayError(`UI_IN's key read: group ${g}'s key 0x${code.toString(16)} held at polarity 1: the read's event clears its bit`);
    out.push((b << 4) | bit);
  }
  return out;
}
// the image the init leaves: n bytes of 0xff, then each event through 0x5014da91 (E143; D): no change for the codes
// 0x02, 0x03, 0x12, 0x13 (the event as a byte, bit 7 included) while bit 2 or 3 of the image's byte 0 or 1 is 0; else,
// for a byte below 5, bit 7 set sets the bit (1 << the low nibble), clear clears it
export function ioexpKeysImage(n, events) {
  const img = new Uint8Array(n).fill(0xFF);
  for (const e of events) {
    if (((~img[0] & 0x0C) || (~img[1] & 0x0C)) && [0x02, 0x03, 0x12, 0x13].includes(e & 0xFF)) continue;
    const b = (e & 0x70) >> 4, m = (1 << (e & 15)) & 0xFF;
    if (b >= 5 || b >= n) continue;
    img[b] = e & 0x80 ? img[b] | m : img[b] & ~m;
  }
  return img;
}
// H-GIOKEYS (src/fw/models.mjs uiin_init.keys; docs/hle-gaps/4.7.md 4.7.21, 4.7.26): UI_IN's key init (E143
// 0x5014d62e, E146 0x5015138f, E147 0x50159114, the same code but for addresses and the key count) reads, for each
// of its n keys (`cmp n,d1` at +0x16, `cmp n,d0` at +0x80 and `cmp n,d2` at +0x133: E143's and E146's 16, E147's 13),
// the pin of its table's entry {u32 pin, ...} pair (24 bytes a key; the table (list)[UI_IN's variant], `mov
// (variant),d0` at +0x19 and `mov list,a0` at +0x1f) into bit i of the group whose old state it writes (`add old,a2`
// at +0x48), then arms each pin's interrupt for the level it is not at (D, 0x5014d62e..0x5014d768). {list, variant,
// old, group, table, count, keys: [{bit, pin}]}: the pins as the table names them (class 0 the MN's GIO pins, which
// the driver maps by core through `map`; classes 2 and 3 the IO expanders' pins, read from their drivers' RAM; 255
// none); work: UI_IN's working image of the group, to which the init copies the old state byte by byte (`mov old,a0`
// at +0x8d, `movbu (d1,a0),d0`, `mov work,a0`, `movbu d0,(d1,a0)` at +0x93..+0x9c; E143 0x629887f0) and of which the
// pins' callback (E143 0x5014d76b) sets its key's bit and pushes the whole (0x5014d839..0x5014d876, D); throws where
// the bytes differ, the three counts disagree or the group has not one entry a key
export function uiinKeyPins(image, keys, groups) {
  const [read, list] = keys, v = imageView(image, IMAGE_BASE, MODEL), at = runtime(read);
  const op = (k, b0, b1) => v.u8(at + k) === b0 && v.u8(at + k + 1) === b1;
  if (!op(0x19, 0xFC, 0xA4) || !op(0x1F, 0xFC, 0xDC) || !op(0x48, 0xFC, 0xD2) || v.u32(at + 0x21) !== list) {
    throw new PlayError(`H-GIOKEYS: UI_IN's key init ${h8(read)} does not load its variant, the list ${h8(list)} and its group's old state at +0x19, +0x1f and +0x48`);
  }
  const count = v.u8(at + 0x17);
  if (v.u8(at + 0x16) !== 0xA5 || !op(0x80, 0xA0, count) || !op(0x133, 0xAA, count) || count < 1 || count > 16) {
    throw new PlayError(`H-GIOKEYS: UI_IN's key init ${h8(read)} has no one key count in its three loops (+0x16, +0x80, +0x133: ${[0x16, 0x80, 0x133].map((k) => fx(v.u8(at + k) << 8 | v.u8(at + k + 1), 4)).join(' ')})`);
  }
  const variant = v.u32(at + 0x1B), old = v.u32(at + 0x4A), group = groups.findIndex((g) => g.old === old);
  if (variant !== UIIN_VARIANT) throw new PlayError(`H-GIOKEYS: the key init reads the variant at ${h8(variant)}, not UI_IN's ${h8(UIIN_VARIANT)}`);
  if (group < 0 || groups[group].entries.length !== count || groups[group].bytes * 8 < count) throw new PlayError(`H-GIOKEYS: the key init's old state ${h8(old)} is no UI_IN group of ${count} keys (group ${group})`);
  if (!op(0x8D, 0xFC, 0xDC) || v.u32(at + 0x8F) !== old || !op(0x93, 0xF4, 0x04) || !op(0x95, 0xFC, 0xDC) || !op(0x9B, 0xF4, 0x44)) {
    throw new PlayError(`H-GIOKEYS: UI_IN's key init ${h8(read)} does not copy its old state ${h8(old)} to a working image at +0x8d..+0x9c`);
  }
  const work = v.u32(at + 0x97);
  const table = v.u32(list), out = [];                     // variant 0 (the bring-up checks UI_IN's variant word)
  for (let i = 0; i < count; i++) out.push({ bit: i, pin: v.u32(table + 24 * i) });
  return { list, variant, old, work, group, table, count, keys: out };
}
// The HDMI port (--hdmi on, a body with src/fw/models.mjs hdmi; src/dev/hdmi.mjs, docs/hle-gaps/4.9.md 4.9): the machine
// gets the transmitter, the hot-plug pin and the sink, the lab runs H-GIOSLOTS, and the input hdmi plug puts the sink
// (S-HDMISINK, src/lab/edid.mjs; the input's sink names another of SINKS) on the port and lets HDMI_PLUG_MS of lab time run, in which the firmware takes the
// pin's interrupt, starts the transmitter, reads and parses the sink's EDID over the DDC and reports the connection to
// UI_IN natively (X: 1.4 ms of lab time on E143). The port's switch 0x0501 is then the firmware's, so the fw_0501
// input is refused
// HDMI_ANOTHER_MS: the bound of hdmi_rest, which runs a plug's step on to the application's second output change (X: done
// 240 to 360 ms after the settle, on the three bodies, and about 1.1 s after it during a recording)
const HDMI_PLUG_MS = 100, HDMI_ANOTHER_MS = 2000, HDMI_SWITCH = 0x0501;
// the pin classes (a pin's bits 24..27) of the IO expanders in UI_IN's key init's table: the body's and the PBH's
const BODY_CLASS = 2, PBH_CLASS = 3;
// H-IOEXPTASK's option (opts.ioexp_task, env.ioexp_task or OM_IOEXP_TASK; docs/hle-gaps/4.7.md 4.7.60) as whether the
// IO expanders' tasks run: 'auto' (the default) on a body whose src/fw/models.mjs ioexp_irq gives the driver's init and
// task (E143, E146); 'off' the path before 2026-12-24, S-IOEXP, H-IOEXPIRQ and S-KEYBITS' pushes of group 1's expander
// bits (the control); 'native' as auto, but refused where the body or the mutant cannot run them. The mutants of
// IOEXP_TASK_WITHOUT take away what the tasks need, so auto is off with them: no-uiininit UI_IN's init, whose key read
// and key init the chip answers, no-adinit the deferred calls' handlers at the bring-up (H-DPCINIT), no-siomap
// PER_SIO's channel map; no-ioexpirq is a mutant of H-IOEXPIRQ, the path before
const IOEXP_TASK_WITHOUT = ['no-uiininit', 'no-adinit', 'no-siomap', 'no-ioexpirq'];
export function ioexpTaskOn(opts, env) {
  const v = opts?.ioexp_task ?? envVar(env, 'ioexp_task', 'OM_IOEXP_TASK', 'auto');
  if (!['auto', 'native', 'off'].includes(v)) throw new ValueError(`ioexp_task ${show(v)}: auto, native or off`);
  if (v === 'off') return false;
  const f = MODEL_INFO.ioexp_irq, given = !!(f?.init && f.task && MODEL_INFO.scpu_port), without = IOEXP_TASK_WITHOUT.includes(opts?.mutant);
  if (v === 'native' && !given) throw new ValueError(`ioexp_task native: ${MODEL} has no body IO expander key path on the SCPU's port (src/fw/models.mjs ioexp_irq, H-SCPUPORT)`);
  if (v === 'native' && without) throw new ValueError(`ioexp_task native: the mutant ${opts.mutant} takes away what the expanders' tasks need`);
  return given && !without;
}
// The control rows on the PBH expander's pins (UI_IN's key init's table, class 3: E143's and E146's 0x2004, 0x2006 and
// 0x2005) where the expanders' tasks run: {id: reason}, for /api/controls (playapi.mjs liveRows). The firmware finds no
// holder (H-IOEXPPBH), so the rows are not wired, and the session refuses their inputs with the same words
const noHolder = (pin) => `no battery grip: its pin ${h8(pin)} is on the grip's IO expander, and the firmware finds no grip (H-IOEXPPBH)`;
export function noHolderRows(image, opts, env) {
  if (!MODEL_INFO.uiin_init?.keys || !ioexpTaskOn(opts, env)) return {};
  const k = uiinKeyPins(image, MODEL_INFO.uiin_init.keys, uiin_layout(image).groups), pins = new Map(k.keys.map(({ bit, pin }) => [bit, pin]));
  const pinOf = (c) => (c.uiin?.[0] === k.group ? pins.get(8 * c.uiin[1] + c.uiin[2]) : undefined);
  return Object.fromEntries(CONTROLS.filter((c) => pinOf(c) >>> 24 === PBH_CLASS).map((c) => [c.id, noHolder(pinOf(c))]));
}
// a tilt input's wait (src/lab/acc.mjs): ACC_MAIN's next 80 ms cycle and PER_SLOPE's 20 ms (X: the gauge's getter
// reads the new tilt at the end of it; the GUI's redraw of the gauge follows up to about 50 ms later)
export const TILT_MS = 250;
// with --rotate on: also PER_ROTATE's next 100 ms pass after that sample and PER_SLOPE's following samples (X: over 13
// turns the orientation changed 40 to 160 ms after the input and the gauge's body followed 50 to 230 ms after it; a
// 250 ms wait once read the old body)
export const ROTATE_TILT_MS = 500;
// --rotate's value (off, on, auto; absent: auto) as whether PER_ROTATE runs: auto on a body with acc_native
export const rotateOn = (v) => { const r = v ?? 'auto'; return r === 'on' || (r === 'auto' && !!accOf()?.rotate); };
// a card input's wait (src/lab/media.mjs S-MEDIA, src/lab/storage.mjs): the card's change runs in the step (the
// insertion's requests take about 0.8 s of lab time, logsec's 740 ms wait after the card switch's change included,
// X), then CARD_MS more for the application's redraw
const CARD_MS = 300;
const INDEX_GREY = 0x0B;   // S-PLAYVIEW's index view: the luma between the pictures (scene_playindex)
const PLAY_GREY = 0x0B;    // S-PLAYVIEW: the luma of the display where no picture is (X: E143's native module, and the
                           // display without the live-view plane)
const JS_EV = [369, 370, 371, 372, 373, 374, 375, 376, 377];
export const OLYQEWR = A(0x5002C151);
const TSND_DTQ = A(0x50016578);
// every call of tsnd_dtq, which the guard on blocked sends observes: E143's 11 (a byte scan, D); a ported model's read by
// a rule at the place of tsnd_dtq (fact rtos.tsnd_sites, src/fw/facts.mjs tsndSites: E145 has 9)
const TSND_SITES = fact('rtos.tsnd_sites', [0x5002C187, 0x5002C1F1, 0x5002D516, 0x50031662, 0x509B242A, 0x509B2473, 0x5100B7EC,
  0x5100B880, 0x518013FA, 0x5180A529, 0x518919FA]);
const DISPQ_SEND_RETURN = A(0x503EBA07);
export const DISPQ_REPLY_RETURNS = [A(0x501C4913), A(0x501C4974)], APP_QUEUE = 6;
// S-DISPQ's sends: E143's, the display manager's request (its lab list); a ported model's, every asynchronous DISPLAY
// request of its build too (fact dispq.sends, src/fw/facts.mjs displaySends: E137's cmd 19 after about 5 s of idle)
const DISPQ_SEND_RETURNS = [DISPQ_SEND_RETURN, ...fact('dispq.sends', [])];
// S-DISPQ's queue (src/lab/dispq.mjs, docs/hle-gaps/4.1.md 4.1.9): the synchronous send's own post, OlyQeWr(target,
// {msg, 16}, -1) at 0x5002e40c (a 5-byte call) with msg {its reply queue, get_tid's id, cmd, param}, after which it
// waits for the reply on that queue (OlyQeRd(queue, -1) at 0x5002e422) and deletes it (0x5002bfec), D: the send's own
// task waits while the DISPLAY task runs the command
const SYNC_SEND_POST_RETURN = A(0x5002E411);
const STB_BOOT_INIT = A(0x501C2238);           // the strobe module's boot init (boot mark 1_H; H-STBPROP)
// H-TPINIT's step (the boot's call of the touch init, E143's from 0x50024ca6)
const H_TPINIT = 'H-TPINIT touch init 0x501e3dca (boot call from 0x50024ca6) from the lab task';
const TOUCH_INIT = A(0x501E3DCA), TOUCH_TASK = A(0x501E3EAC), TOUCH_TASK_ID = A(0x60042DCC);
export const TP_OPEN = A(0x501E40DA), TP_MASK = A(0x501E41D1);
// S-TPSEND's touch task queue: its flag and queue words and the queue's bit in the flag (src/fw/facts.mjs
// touchQueue, which also places TP_FLAG), none on a build without a touch task
const TOUCH_QUEUE = isUnmapped(TOUCH_TASK) ? null : fact('touch_task', TOUCH_TASK_QUEUE_E143);
const HFW_CALLBACK = A(0x50B76E60), TP_MASK_ALL = 0x11F1;
// A-TPMASK-1's mask of the rebuilt TFT screen: the GUI's screen object and its table of screen records, whose eight
// gesture flags HFW's mask builder (0x50b76b93) turns into these bits (src/fw/facts.mjs guiTouch)
const GUI_TOUCH = fact('gui_touch', GUI_TOUCH_E143), SCREEN_FLAG_BITS = [0x10, 0x80, 0x1, 0x20, 0x100, 0x40, 0, 0x1000];
// the switch's module 9 readers beyond E143's, where the body has them (src/fw/facts.mjs switchReaders: the two methods
// that ask module 9 for 2 or 4 after a status, which E143's ask no module 9)
const MODULE9_BODY_READERS = fact('app.module9_switch', []);
// A-TPMASK-1 (docs/hle-gaps/4.4.md 4.4.4): the camera application's touch module's start sets every gesture flag but
// FLICK (0x1f1) through the same HFW mask builder the GUI's screen build uses (0x11f1)
const TP_MASK_START = 0x01F1, SCREEN_LIVE_VIEW = 1;           // and the GUI's screen index of the live view
export const TP_MASK_WORD = A(0x62A3EBC0);
const TP_FLAG = A(0x6004306C), TP_PANEL_OPEN = A(0x62A3EBBC), OLYEVST = A(0x5002BD01);
// A-TPINT (docs/hle-gaps/4.4.md 4.4.6): the touch panel controller's INT on GIO pin 110 (board tp_int,
// src/dev/gio.mjs), which the touch init registers (0x501e4d54: type 1, the pin's low level by A-LINKPINS-1) with
// the callback 0x501e5233 and enables; IRQ 132's group handler calls it, it disables the pin's interrupt (0x501e4fbc)
// and sets bit 0 of the touch flag with iOlyEvSt, and the touch task enables it again (0x501e4031) after the report
// read (D). The lab drives the INT low at each touch sample and the controller releases it at the driver's report
// read (S-TPREG; I). On the E144 and E118 families (docs/hle-gaps/4.4.md 4.4.7) the pin, its record and the callback
// are each body's own (board tp_int and fact touch_pin, src/fw/facts.mjs touchIntPin: E144's pin 120 on IRQ 69 with
// the callback 0x5018b191, E122's pin 23 on IRQ 35 with 0x5030ca30), which the touch driver's set-up registers and
// enables in the same way; the callback, with the driver armed for reports, disables the pin and sets bit 0 of the
// touch flag with iOlyEvSt (D). On the E144 family the GIO init's slot reset runs before the touch init (H-GIOSLOTS,
// the fact's gio_slots), since no other start of the lab's runs it first; the E118 family's runs in H-DRVINIT. Not
// modelled where the pin shares the group of the sub-CPU link's ready pin (E139's and E134's pin 88 with pin 77,
// src/machine.mjs): S-TPINT stays there
const TOUCH_PIN = ON_LAB_MODEL ? null : valueAt(FACTS[MODEL] ?? {}, 'touch_pin') ?? null;
const TP_INT_CALLBACK = TOUCH_PIN ? TOUCH_PIN.callback : A(0x501E5233);
export const tpIntModelled = () => boardKnows('tp_int') && !(boardKnows('scpu_link') && BOARD.scpu_link.ready.status === BOARD.tp_int.status);
const HFW_STATUS = [[A(0x50B76FE3), [16, 225]], [A(0x50B7706B), [128, 226]], [A(0x50B770F3), [1, 227]], [A(0x50B7717C), [32, 228]],
  [A(0x50B77205), [256, 229]], [A(0x50B77297), [64, 230]], [A(0x50B77320), [4096, 300]]];
const GPIO_TP = [[48, 0x9B880E00], [49, 0x9B880E40], [108, 0x9B883E80]], GPIO_TP_PAGE = 0x9B880000;
// The driver's four reads of the pins on E143, E146 and E147: the pin read 0x5000297f called at 0x501e485a, 0x501e4864,
// 0x501e486e (`mov 48 / 49 / 108,d0` before each) and 0x501e4bbd (49), the only calls of it with these pins in the image
// (D: a byte scan). What each decides (D, docs/hle-gaps/4.7.md 4.7.52): 49 alone gates a touch (0x501e4b95: at 0 "TP9"
// "GIO LOW", and at UI_IN's 0x2402 closed "TP7" "TFT CLOSE"); all three at 1 (0x501e4854) put a PRESS, and what follows
// it, in the gesture queue for 10 periods, else the gesture goes to HFW at once. There the board models the pins
// (gio_keys, src/dev/gio.mjs) and H-GIOKEYS sets them to UI_IN's levels (1, 1, 0 at A-MONPINS-2's start; the monitor's
// inputs move them, gio_push), so the reads run natively and S-GPIO-TP is not used. It stays where the board models
// none of them (the presets), and where the key init has not set the levels (the mutant no-uiininit) or as the control
// (the mutant gpio-tp-ones, the path before 4.7.52), as the answer 1 at the four calls
export const GPIO_TP_READS = [[A(0x501E485A), 48], [A(0x501E4864), 49], [A(0x501E486E), 108], [A(0x501E4BBD), 49]], PIN_READ = A(0x5000297F);
const GESTURES = new Map([[1, 'LIFTOFF'], [16, 'PRESS'], [32, 'CLICK'], [64, 'DCLICK'], [128, 'LONGPRESS'], [256, 'SLIDE'], [4096, 'FLICK']]);
export const BGDRAW = A(0x50B3DCCA);
const BGDRAW_CALLERS = [A(0x510C9A07), A(0x510C9CF5)];
const CA_CALL = A(0x51084994);                       // its touch event: src/fw/facts.mjs caTouchEvent (E143 35)
// (called with it from PostEventToCA, return address 0x5124F6AE, and sendEvent's touch branch, 0x5124F5CC)
export const B7_GATE = A(0x603710F8), STATE_SHOOTING = 0x0108, STATE_MODE_NAME = 0x0109;
const STATE_BLACK_SCREEN = 0x0104, GUI_TO_SHOOTING = 0x9052;    // the application's return to the shooting screen (live_switch)
// the application's return from the sleep to a screen, awaited by the eye sensor's input (display_input): in slices, at most
const WAKE_SLICE_NS = 50000000, WAKE_LIMIT_NS = 3000000000;
const PAIRING_PANEL = 449;   // Wireless Shutter Setting's, on E143, E146 and E147 (X)
const SHOOT_PANEL = 10, MOVIE_PANEL = 11, INFO_PANEL = 27, DATE_PROMPT_PANEL = MODEL_INFO.date_prompt_panel ?? 324;   // 324 on E143, E146 and E147; 206 on the bodies that name it
const CONNECT_INDEX = MM.CONNECT_EVENT;
const LOUTPUT = { tft: 2, evf: 7 }, CONNECT_STATE = { tft: 2, evf: 5 };
// ... and with the HDMI output open beside the panel: the connect state, and that output's bit of the output-device
// property (X: E143, E146 and E147, the same after a plug on that panel; docs/hle-gaps/4.9.md 4.9.9)
const HDMI_CONNECT_STATE = { tft: 0x8003, evf: 0x8006 }, HDMI_PROP = 16;
// the components' refusal of a transaction (X: of the output change, TRA 588, while a series or a bulb exposure runs)
const TRA_REFUSED = 0xF0000058;
const CTRL_OR = N.CTRL_OR;
const XCPU_POST_RETURN = A(0x50AA9D55), XCPU_WAIT_RETURN = A(0x50AA9D6E), XCPU_FUNC = A(0x50AAA173);
const XCPU_REPLY_SITE = A(0x50AAAD56), XCPU_REPLY_FUNC = A(0x50AAAF97);
const XCPU_SWAP_FLAG = A(0x62EE93E8), XCPU_SRC = A(0x62EE9408), XCPU_DST = A(0xA33DA484), XCPU_N = 28;
const XCPU_WORD_SRC = A(0xA33DA778), XCPU_WORD_DST = A(0xA33DA49C), XCPU_FLAG = A(0x600430E4);
export const CPU2 = 2;
// H-AEINIT: the AE interpolation's init (bin/port.mjs places it by src/fw/facts.mjs aeInit), the regions its opening
// memsets clear, and whether the interpolation divides by a step table the init fills (fact 'ae'), read when a
// session is brought up; E143's step table, step and base are AE_TABLE, AE_STEP and AE_BASE
const AE_INIT = A(0x50560B29), AE_REGIONS = [[A(0x62A919DC), 80], [A(0x62A91A2C), 88], [A(0x62A91A84), 16], [A(0x62A91ABA), 104]];
const AE_STEP = A(0x62A91ABA), AE_BASE = A(0x62A91ABC), AE_TABLE = A(0x62A91ABE);
const aeLayout = () => [fact('ae.regions', AE_REGIONS), fact('ae.table', true)];
const DIAL_WRITE = A(0x5014BAE6), UIIN_INJECT = A(0x5014C12E);
export const MODE_DIAL_INDEX = A(0xA32DABA8), G4_SET = A(0x5014D537);
// the mode dial's UI_IN code: UI_IN's dispatcher sends it (`cmp 6401,d0` at 0x5014c074) to the dial-index reader
// 0x5014c0de, which loops over its group's entries with `cmp 6401,d2` (D); on each of the 18 bodies the multi-model
// survey read, the dial is one group of 0x1901 entries (X)
const MODE_DIAL_CODE = 0x1901;
export const SCP_STATES = [0x0401, 0x0403, 0x0404];
const CONTROL_SETTINGS_ID = 330;
// the second reads of the module-9 tests that read the state twice, a 2 first and then a 3 or a 1 (D): ChangeOutline's
// at 0x50abcfe2 (menu.mjs TAKEOVER_READERS) and the application's in 0x50abb032 at 0x50abb044. S-TAKEOVER's 2 ends
// each test at its first read; the components' 0 (control camapp 3, 0x50ca4ae1) reaches the second (X: switch-scp's
// LV and eye switch; docs/hle-gaps/4.3a.md 4.3.6)
const MODULE9_SECOND_READS = [MM.TAKEOVER_READERS[1], A(0x50ABB044)];
// the components' sequence reader of module 9, which acts on S-TAKEOVER's 2 alone (0x50ce6f73: `cmp 2,d0; bne` to its
// ret, D; docs/hle-gaps/4.3.md 4.3.43): in playback the play sequence reaches it at an output change under the native
// play module (0x50ce5c6f from 0x50ce9d11, X, E143; docs/hle-gaps/4.9.md 4.9.10)
const MODULE9_SEQUENCE_READER = A(0x50CE6F8B);
// S-USBCABLE: the module-9 readers the USB switch's code reaches (X, E143 2026-10-25: docs/hle-gaps/4.7.md 4.7, the
// inbound path in play) and the lab time a cable step runs
const USB_MODULE9_READERS = [A(0x50ABB01D), A(0x50B7A2DE)], USB_SETTLE_MS = 1500, USB_STORAGE_MS = 3000, USB_FILE_MS = 100;
// the further module-9 readers a plug reaches under control camapp 3, where module 9 is the components' 0 and the
// code goes past the first read (X, E143 2026-11-23/24: docs/hle-gaps/4.10.md 4.10.2, 4.10.4): the code filter's
// second read 0x50abb028, 0x50b7a2c4's second 0x50b7a2ee, the two of 0x50d78440.. (0x50d78459, 0x50d78469) and, once
// CA_MAIN's OLY_USB_CONNECTED handler issues PC_START_PC_USB_SELECT (S-USBHOST), 0x50abe6f0. In playback, on the empty
// battery's warning and at the PC application's select screen a plug and an unplug reach the components'
// 0x50d778bd..0x50d778d8 in place of the third pair, a 2 and a 1 as there (0x50d778c6, 0x50d778d6; X, E143 2026-12-27:
// docs/hle-gaps/4.10.md 4.10.5)
export const USB_CMP_MODULE9_READERS = [A(0x50ABB028), A(0x50B7A2EE), A(0x50D78459), A(0x50D78469), A(0x50D778C6), A(0x50D778D6), A(0x50ABE6F0)];
// Why the body takes no usb input (S-USBCABLE), or null where it does: the cable's level reaches UI_IN by the sub-CPU's
// port scan alone, so a body without the sub-CPU's model, or whose UI_IN asks for no scan (E139, E134: fact
// scpu.port_scan false), has no way in for it. Asked before a session too (host/session.mjs, the Player's ports)
export function usbRefusal() {
  if (!fact('scpu.backup', true)) return `${MODEL} has no sub-CPU model here (S-SCPUDEV)`;
  return uiinScan() ? null : `${MODEL}'s UI_IN asks the sub-CPU for no port scan here (fact scpu.port_scan), which is how the cable's level reaches it (S-USBCABLE)`;
}
// Why the second slot takes no card input at run time, or null where it does (card_input below, the Player's ports)
export function slot2Refusal() {
  if (!STORAGE?.hls) return `${MODEL} has no card in the lab with its file system and its HLS media side (src/fw/models.mjs card_fs)`;
  if (!STORAGE.slots) return `the lab models one card slot on ${MODEL}`;
  if (!STORAGE.hls.slots[SECOND]) return `${MODEL}'s HLS media side has no second slot's switch and media kind read (src/fw/facts.mjs mediaHls): the second card goes in at the start only (OM_EMU_CARD2)`;
  return null;
}
// S-USBHOST (docs/hle-gaps/4.10.md 4.10.4, D unless tagged): the USB driver's state query 0x5102b555
// (isCommunicateUsbDevice's end, API 68118) builds {u8 cmd 8, u8 seq, u16 state} on its stack (`mov 8,d0; movbu
// d0,(4,sp)` at 0x5102b56d), sends it synchronously (0x5002e39d, the call at 0x5102b585) to the queue whose id is the
// halfword 0x60043362 (PC_PD_CMD_EXEC, 207 = fact api.pc_pd, S-MODACK's queue) and stores the request's +2 halfword
// into the state 0x62b2d9f4 (`movhu (6,sp),d1` at the return 0x5102b58c, `movhu d1,(0x62b2d9f4)` at 0x5102b590), 0
// where the send's status is not 0. The receiver, task 127 (entry 0x5102b2a4, the strings "PCPDC" and "USB
// SCPU_CONN"), dispatches command 8 to 0x5102b7fa, which passes the request to the sub-CPU (PER_SCPU command 0x40 from
// 0x5102b8f7, waiting on the flag 0x60043134 for the answer written into the request) and clears +2 when that fails
const USB_STATE_CALL = A(0x5102B585), USB_STATE_RETURN = A(0x5102B58C), USB_STATE_CMD = 8;
const USB_STATE_QUEUE_WORD = A(0x60043362);
export const USB_STATE_WORD = A(0x62B2D9F4);
const USB_STATE_HOST = 1;
// A-SHIPDPS (docs/hle-gaps/4.10.md 4.10.5, D unless tagged): where the USB mode setting 82 holds its default 255
// (Select), CA's 0x5105678d takes the PC mode from the settings property 4517 (`mov 4517,d0` at 0x510567f7): 1 keeps
// mode 0, the select screen; 0 gives 2, MTP with no question ("One Moment"); 2 gives 1, storage. The camera API names
// 4517 the shipping info DPS (Maintenance::getShippingInfo, 0x50b7a915 index 2; API_SHIPPING_INFO_DPS). It is factory
// data (kind 0x0da1); the lab has the image's template, 0
const USB_DPS_ID = 4517, USB_DPS_SELECT = 1;
// That choice as the run-time image has it (E143's first read 0x510567f7, and one place on E146 and on E147 too, D; the
// addresses: docs/hle-gaps/4.10.md 4.10.6): `mov (W),d0; cmp 0,d0; bne`, then 4517 read three times by one getter and
// compared with 1 (`clr d0`), 0 (`mov 2,d0`) and 2 (`mov 1,d0`), and `mov d0,(W)`. Returns {site: the first read, word:
// W, the PC application's mode word}; refuses on none or two places
export function usbModeChoice(image) {
  const dv = new DataView(image.buffer, image.byteOffset, image.byteLength), at = [];
  const is = (o, ...b) => b.every((x, k) => x === null || image[o + k] === x);
  const read = (o) => (is(o, 0x2C, USB_DPS_ID & 0xFF, USB_DPS_ID >>> 8) ? callAt(image, o + 3) : null);
  for (let i = image.indexOf(0xA4); i >= 0 && i + 80 <= image.length; i = image.indexOf(0xA4, i + 1)) {
    let o = i + 9, get = null;
    if (!is(i - 1, 0xFC, 0xA4) || !is(i + 5, 0xA0, 0x00, 0xC9)) continue;
    const word = dv.getUint32(i + 1, true);
    const all = [[1, [0x00, 0xCA, null]], [0, [0x80, 0x02, 0xCA, null]], [2, [0x80, 0x01]]].every(([v, set]) => {
      const c = read(o);
      if (!c || c.to !== (get ??= c.to)) return false;
      o += 3 + c.len;
      if (!is(o, 0xA0, v, 0xC9, null, ...set)) return false;
      o += 4 + set.length;
      return true;
    });
    if (all && is(o, 0xFC, 0x81) && dv.getUint32(o + 2, true) === word) at.push({ site: 0x50000000 + i + 9, word });
  }
  if (at.length !== 1) throw new PlayError(`usb_host: ${at.length} places of ${MODEL}'s image choose the USB mode by property ${USB_DPS_ID} (A-SHIPDPS)`);
  return at[0];
}
// The mode word's values once a row of the select screen is chosen (X: each row's OK on E143, E146 and E147,
// test/test_usbselect.mjs; 13 is E146's and E147's, whose screen has a sixth row): what each connects as
export const USB_PC_MODES = new Map([[1, 'Storage'], [2, 'MTP'], [3, 'USB PD'], [6, 'Exit'], [10, 'RAW/Control'], [13, 'Webcam']]);
const USB_MODE_EXIT = 6, USB_MENU_STATE = 'SS_USB/USB_MENU', USB_WAIT_STATE = 'SS_COMMON/ID_ST_WARNING';
// the further module-9 reader an unplug reaches once the PC application is at the select screen (X, E143, control
// camapp 3): past the application's shutDown, 0x50ce6f8b, which acts on a 2 only (docs/hle-gaps/4.3.md 4.3.43) and
// reads the components' 0. It is not in E146's and E147's code (their function makes its two calls and returns, D),
// where the map's place for it is another function's: only a place that returns from the state's getter asked for
// module 9 is let through
const USB_PC_MODULE9_READERS = [A(0x50CE6F8B)];
const readsModule9 = (image, a) => {
  const o = a - 0x50000000;
  return [5, 7].some((n) => { const c = callAt(image, o - n); return c?.len === n && c.to === MM.MODULE_STATE_GET - 0x50000000 && image[o - n - 2] === 0x80 && image[o - n - 1] === MM.TAKEOVER_MODULE; });
};
// Why the body has no USB host behind the cable (--usb host: S-USBHOST and A-SHIPDPS), or null where it does. native:
// whether control camapp 3 runs (at S-TAKEOVER's module 9 = 2 the application's filter drops the cable's code before
// any handler, docs/hle-gaps/4.10.md 4.10.2). Asked before a session too (host/session.mjs)
// what --usb puts behind the cable, and S-USBCHARGER's adapter: 9 V 3 A, one of the offers the sub-CPU's choice prefers
// (0x801bdb0, D)
export const USB_ENDS = ['cable', 'host', 'storage', 'charger'], USB_CHARGER = { mv: 9000, ma: 3000 };
export function usbHostRefusal(native = true) {
  const why = usbRefusal(), gone = [USB_STATE_CALL, USB_STATE_QUEUE_WORD, USB_STATE_WORD].find((a) => isUnmapped(a));
  if (why !== null) return why;
  if (gone !== undefined) return `${MODEL} does not place the USB driver's state query, ${h8(gone)} (S-USBHOST)`;
  return native ? null : 'the USB host needs control camapp 3 (--camapp 3): under 1 and 2 the application drops the cable\'s code (S-TAKEOVER)';
}
// Why the body's battery cannot be set (--battery or OM_BATTERY, text; null: not given), or null: no power manager runs
// to ask for it, or a percent's checks would not come. Those are the application's requests under control camapp 3:
// under 1 and 2 it sends none (X, E143: no 0x11 after the start's, and at 0 percent no warning). native: as
// usbHostRefusal's.
// later: H-PWRLATER not switched off (powerLater). Asked before a session too (host/session.mjs)
export function batteryRefusal(text, native = true, later = true) {
  if (text === null) return null;
  if (!MODEL_INFO.power_native) return `${MODEL}'s power manager does not run in the lab (src/fw/models.mjs power_native), so nothing would ask for the battery`;
  if (!batteryOf(text).given) return null;
  if (!native) return 'a percent needs control camapp 3 (--camapp 3): under 1 and 2 the camera checks its battery at the start alone';
  return later ? null : 'a percent needs the power manager\'s later inits, which OM_POWER_LATER=off leaves out (H-PWRLATER)';
}
// Why --heat and --pack-temp are refused, or null: no power manager or A/D converter to ask, or an application that does
// not take the module's event
export function heatRefusal(native = true, later = true) {
  if (!MODEL_INFO.power_native || !AD_BODIES.has(MODEL)) return `${MODEL}'s A/D converter and power manager do not run in the lab, so nothing would read a temperature`;
  if (!native) return 'needs control camapp 3 (--camapp 3)';
  return later ? null : 'needs the power manager\'s later inits, which OM_POWER_LATER=off leaves out (H-PWRLATER)';
}
// Why a pack's temperature would change nothing in the session, or null: only the module and the power manager's repeated
// checks (H-PWRCHECK) measure it after the start. checks: whether those run
const PACK_UNMEASURED = 'nothing measures the pack in this session; start it with --battery PERCENT, --usb charger or --heat';
const packUnmeasured = (heat, checks) => (heat || checks ? null : PACK_UNMEASURED);
// ... asked before a session, of its options (host/session.mjs too)
export const packTempRefusal = ({ heat, battery, usb }) => packUnmeasured((heat ?? null) !== null, usb === 'charger' || batteryOf(battery ?? null).given);
// H-PWRLATER's option: 'on', 'off', or undefined or null for the default (laterReady decides)
export function powerLater(opts, env) {
  const v = opts?.power_later ?? envVar(env, 'power_later', 'OM_POWER_LATER');
  if (v !== undefined && v !== null && v !== 'on' && v !== 'off') throw new ValueError(`power_later ${show(v)}: on or off`);
  return v;
}
// Whether the session leaves the storage out (env.no_storage or OM_NO_STORAGE: 1 or on; 0 or off, the default, keeps it)
export function noStorage(env) {
  const v = envVar(env, 'no_storage', 'OM_NO_STORAGE') ?? '';
  if (![true, false, '', '1', '0', 'on', 'off'].includes(v)) throw new ValueError(`no_storage ${show(v)}: on (1) or off (0)`);
  return v === true || v === '1' || v === 'on';
}
// S-TOUCHMAP: HFW status -> GUI touch kind, by name (I)
export const TOUCHMAP = new Map([[225, [1, 'TOUCH']], [226, [2, 'LONG TOUCH']], [227, [3, 'RELEASE']], [228, [4, 'TAP']],
  [230, [5, 'DOUBLE TAP']], [229, [6, 'SLIDE']], [300, [7, 'FLICK -> 7 (unnamed)']]]);
// S-TOUCHMAP's post: sendEvent's index of the GUI's touch message 0x9100, E143's 109 (D: its event map EV_MAP). The
// map's indices are per build: E137's, E142's, E140's, E125's, E130's and E133's lack E143's 107 and 108 (messages
// 0xf839, 0xf83a), so 0x9100 is their 107 and their 109 is 0x9201, which their GUI took without drawing anything
// (X). The session posts at the first index whose message is 0x9100 in the build's map (PlaySession.touch_index)
const TOUCH_MESSAGE = 0x9100;
// M10B display switches: the GUI-busy note, H-EYESTATE / H-STOREFIRST addresses
const GUI_BUSY_NOTE = 'e.g. Level Adjust -> Adjust: 0x5004ad13 sleeps for about 1 s while it takes 12 sensor samples';
// H-CHAINREST's slice and bound of lab time (PlaySession.chain_rest; nav's gui_rest runs the same, src/lab/nav.mjs)
const { CHAIN_SLICE_NS, CHAIN_LIMIT_NS } = N;
// H-PROMPTREST's bound of lab time (PlaySession.prompt_rest): the application's display information timer, 200 ms (E137
// 0x50c42288; E143's 0x51066b1c alike, D), and the timer service's delay, 14 to 16 ms (X: 216 ms from one to the next)
const PROMPT_LIMIT_NS = 250000000;
const CONNECT_LIMIT_NS = 500000000;  // the bound of connect's wait for the GUI's output change
// The slice of play's WAIT:ms token (PlaySession wait): the idle player's slice (src/lab/player.mjs SLICE_NS) and a
// scripted session's wait slice (host/session.mjs WAIT_SLICE_MS)
export const WAIT_SLICE_MS = 50;
// S-WIFIPEER's waits: a join or a leave taken in; an answer (longer than wifipeer.mjs's limits, which name what is
// late); the next picture
const WIFI_LINK_MS = 500, WIFI_ANSWER_MS = 2200000, WIFI_FRAME_MS = 2000;
// S-BLEPEER's: the camera's result for a record (another kind of link's within the camera's own 15 s, 0x518f5fbc), the switch behind a
// pairing (the module off and on in it), and the time after the last record or result in which the camera's tasks take it
const BLE_ANSWER_MS = 2000, BLE_WIFI_MS = 17000, BLE_SWITCH_MS = 15000, BLE_LINK_MS = 500, BLE_AFTER_MS = 100, BLE_LINE_MS = 100;
const BLE_PAIRED = 3034, BLE_WAKE_CODE = 0x1229;
// power_save_wait: the lab time given to the application's settings save after the lever's off, above the latest seen
// (about 3.4 s, X), and its slices
const POWER_SAVE_MS = 5000, POWER_SAVE_SLICE_MS = 20;
// H-YIELDREST (PlaySession.yield_rest): the kernel tick a dly_tsk(0) waits for (X: the camera application's event task's
// yield at lab time 3288515540 ns was released at 3289000000, the next 1 ms boundary), the slice the rest runs and its
// bound
const YIELD_TICK_NS = 1000000, YIELD_LIMIT_NS = 200000000;
// the wait's kind in a blocked task's control block, the half-word after its state (D: src/lab/appwait.mjs WAIT_KINDS)
const WAIT_SEMAPHORE = 4;
const EYE_SET = A(0x50050EFD), EYE_STATE = { evf: 2, tft: 1 }, EYE_WORD = A(0xA32C1F44), EYE_CALLBACK = A(0xA32C1F48), EYE_TIMER = A(0xA32C1F4C);
const EYE_EVENT = 0x02022301;
// the DISPLAY task's note, at level 3, of a palette set again (native_switch): E143's, E146's and E147's, and that of the
// 13 bodies from E144 on back (E144 0x50184983, of three palettes: 0x50184942..0x50184967, D; none on the E118 family)
const PALETTE_AGAIN = 0x3700140C, PALETTE_AGAIN_OLD = 0x37000718;
// the property the eye callback's registration reads for the EVF's burn-in timer (docs/om1-vsc-spec.md section 9 item
// 10: armed only at 0) and, under control camapp 3, the one at whose 0 the application's eye handler asks for no
// output (X, native_switch; I: the EVF auto switch)
const EYE_SWITCH_PROPERTY = 1947;

// H-MODEEND: the GUI's screens over the live view that take no connect message, and the event that ends each, by the
// firmware's own names (the GUI's state names, and EV_NAMES' table: 0x9735, 0x9736 and 0x9734)
const MODE_ENDS = [[/^SS_MENU_LV\/ID_ST_ART_SELECT_MODE_/, 'EVT_END_ART_SELECT'], [/^SS_MENU_LV\/ID_ST_SCN_(SELECT|TOP)_MODE_/, 'EVT_END_SCN_SELECT'],
  [/^SS_MENU_LV\/ID_ST_LV_GUIDE_/, 'EVT_END_LV_CONTROL']];

// The status line while a frame rests on A15 under the bracket guard.
function a15_text(verdict) {
  const last = (verdict ?? {}).closed_last ?? null;
  const w = last ? `last ${last[0]}..${last[1]}` : 'none recorded';
  return `A15 assumed: CTRL3 0x41 after ${(verdict ?? {}).pairs ?? 0} closed 0x501e04b7 bracket(s) since the channel's OPEN (${w}); CTRL3 bit 6 meaning unknown`;
}

// ---- CONTROLS (the rows the inputs pair with; notes omitted)
const row = (id, name, kind, uiin, gui, more = {}) => ({ id, name, kind, uiin, gui, ...more });
export const CONTROLS = [
  row('s1', 'Shutter half press (S1)', 'key', [0, 0, 2, 0x0100, 2, 0], [4, null, 5]),
  row('s2', 'Shutter full press (S1 + S2)', 'shutter', [1, 0, 1, 0x0101, 2, 0], [6, null, 7]),
  row('rec', 'REC (movie)', 'key', [3, 0, 0, 0x120A, 2, 0], [28, 29, 30]),
  row('menu', 'MENU', 'key', [3, 0, 1, 0x0089, 2, 0], [23, 24, 25]),
  row('info', 'INFO', 'key', [3, 0, 3, 0x1205, 2, 0], [37, null, 38]),
  row('ok', 'OK', 'key', [1, 0, 0, 0x0004, 2, 0], [20, 21, 22]),
  row('up', 'Arrow up', 'key', [3, 3, 2, 0x0005, 2, 0], [8, 9, 10]),
  row('down', 'Arrow down', 'key', [3, 1, 2, 0x0006, 2, 0], [11, 12, 13]),
  row('left', 'Arrow left', 'key', [3, 2, 2, 0x0007, 2, 0], [14, 15, 16]),
  row('right', 'Arrow right', 'key', [3, 0, 2, 0x0008, 2, 0], [17, 18, 19]),
  row('play', 'PLAY', 'key', [3, 1, 3, 0x0087, 2, 0], [26, null, 27]),
  row('delete', 'Delete', 'key', [3, 2, 3, 0x0084, 2, 0], [39, 40, 41]),
  row('js_up', 'Multi-selector up', 'inject', null, [288, 245, 305], { inject: [JS_DIR_CODE, 0, 8], js_ev: 'EV_JOYSTICK_UP_KEY' }),
  row('js_down', 'Multi-selector down', 'inject', null, [289, 246, 307], { inject: [JS_DIR_CODE, 1, 8], js_ev: 'EV_JOYSTICK_DOWN_KEY' }),
  row('js_left', 'Multi-selector left', 'inject', null, [290, 247, 308], { inject: [JS_DIR_CODE, 2, 8], js_ev: 'EV_JOYSTICK_LEFT_KEY' }),
  row('js_right', 'Multi-selector right', 'inject', null, [291, 248, 306], { inject: [JS_DIR_CODE, 3, 8], js_ev: 'EV_JOYSTICK_RIGHT_KEY' }),
  row('js_ul', 'Multi-selector up-left', 'inject', null, [238, 249, 255], { inject: [JS_DIR_CODE, 4, 8], js_ev: 'EV_JOYSTICK_LEFTUP_KEY' }),
  row('js_ur', 'Multi-selector up-right', 'inject', null, [239, 251, 256], { inject: [JS_DIR_CODE, 5, 8], js_ev: 'EV_JOYSTICK_RIGHTUP_KEY' }),
  row('js_dl', 'Multi-selector down-left', 'inject', null, [236, 250, 253], { inject: [JS_DIR_CODE, 6, 8], js_ev: 'EV_JOYSTICK_LEFTDOWN_KEY' }),
  row('js_dr', 'Multi-selector down-right', 'inject', null, [237, 252, 254], { inject: [JS_DIR_CODE, 7, 8], js_ev: 'EV_JOYSTICK_RIGHTDOWN_KEY' }),
  row('js_press', 'Multi-selector press', 'inject', null, [244, null, 257], { inject: [0x1235, 0, 1] }),
  row('main_dial', 'Main dial (EVT_ST_CHANGE_MAIN_DIAL)', 'dial', null, [59, null, null], { dial: [0x02031902, 2] }),
  row('sub_dial', 'Sub dial (EVT_ST_CHANGE_SUB_DIAL)', 'dial', null, [60, null, null], { dial: [0x02031903, 3] }),
  row('mode_dial', 'Mode dial', 'modedial', [2, 0, 0, MODE_DIAL_CODE, 1, 1], [58, null, null]),
  row('lever', 'Fn lever', 'switch', [0, 0, 1, 0x1223, 1, 0], [206, null, null]),
  row('power', 'Power lever', 'power', [0, 0, 0, 0x000C, 1, 0], [null, null, null]),
  row('monitor', 'Monitor open / closed', 'switch', [1, 0, 4, 0x2402, 1, 1], [207, null, null]),
  row('rotate', 'Monitor rotate', 'switch', [1, 0, 5, 0x2401, 1, 1], [65, null, null]),
  row('lv', 'LV / EVF button', 'display', null, [null, null, null]),
  row('eye', 'Eye sensor', 'display', null, [null, null, null]),
];
// The body's Fn-type buttons: UI_IN keys the camera application maps through its button settings (0x5104d084 ->
// 0x5104bd2b, table 0x612c36bc -> getter 0x5104e12d -> 0x5104be42, table 0x612c388c -> 0x5104bc84); the default
// function of each is in its note.
// UI_IN key 0x120b (AEL/AFL): absent from E143's variant-0 matrix (only in variant 1), but present as a type-2 key in
// ported bodies' variant-0 tables (E147 group 1 byte 0 bit 3 polarity 0, EV_PRESS_CUSTOM6_KEY, D; also E144, E137, E148,
// E125, E139, E134). Wired by apply_uiin_layout on bodies whose tables hold it, staying not-wired on E143.
export const AEL_CODE = 0x120B;
CONTROLS.push(
  row('iso', 'ISO', 'key', [3, 2, 1, 0x1230, 2, 0], [null, null, null]),
  row('exp', 'Exposure compensation (+/-)', 'key', [3, 2, 0, 0x1209, 2, 0], [null, null, null]),
  row('drive', 'Drive / flash', 'key', [3, 3, 0, 0x1231, 2, 0], [null, null, null]),
  row('afmeter', 'AF / metering', 'key', [3, 4, 0, 0x1225, 2, 0], [null, null, null]),
  row('afon', 'AF-ON', 'key', [1, 0, 2, 0x000B, 2, 0], [null, null, null]),
  row('lvkey', '|o| button', 'key', [3, 1, 1, 0x2302, 2, 0], [null, null, null]),
  row('front1', 'Front upper button', 'key', [3, 3, 1, 0x1226, 2, 0], [null, null, null]),
  row('front2', 'Front lower button', 'key', [3, 4, 1, 0x1227, 2, 0], [null, null, null]),
  row('ael', 'AEL/AFL', 'key', null, [null, null, null], { bodykey: AEL_CODE, status: 'not-wired',
    reason: "0x120b is only in UI_IN's key matrix variant 1 (boards 1..7 by the board map 0x60224082); the lab's board 0 reads variant 0" }),
  row('bkt', 'BKT', 'none', null, [null, null, null], { status: 'not-wired',
    reason: "the key matrix (0x60224774) has no BKT key; BKT is a function a button can be given (button settings)" }),
);
CONTROLS.push(row('lock', 'Lock lever', 'none', null, [null, null, null], { status: 'not-wired', reason: "0x123d and 0x123e are not in E143's UI_IN tables" }));
// The creative dial (the OM-3's front dial): UI_IN's position switch 0x1906, one code on several bits of a group of
// its own, one bit at its polarity per position, which E143's tables lack. A ported model whose tables hold it gets its
// positions (apply_uiin_layout: uiin is the first entry's, positions every entry's [group, byte, bit, polarity]); the
// value of an input is a position, from 0, in entry order. What each position selects is the body's own reading
// (MODELS creative_dial, with its evidence: E147's and E122's, a setting each turn sets natively); a body whose tables
// hold the code and whose MODELS entry names nothing has the dial decoded only (none)
const CREATIVE_DIAL_CODE = 0x1906;
CONTROLS.push(row('creative_dial', 'Creative dial', 'posswitch', null, [null, null, null], { posswitch: CREATIVE_DIAL_CODE, positions: null, labels: null,
  status: 'not-wired', reason: "0x1906 is not in E143's UI_IN tables" }));
// The OM-3's still / movie switch: UI_IN's position switch 0x1909, wired as the creative dial is, its positions named
// by the body's MODELS still_movie (E147's, with its evidence); a session starts it at the body's switch_idle position
const STILL_MOVIE_CODE = 0x1909;
CONTROLS.push(row('still_movie', 'Still / movie switch', 'posswitch', null, [null, null, null], { posswitch: STILL_MOVIE_CODE, positions: null, labels: null,
  status: 'not-wired', reason: "0x1909 is not in E143's UI_IN tables" }));
// The PEN-F's exposure compensation dial: UI_IN's position switch 0x1905, wired as the two above, its positions named
// by the body's MODELS comp_dial (E122's, with its evidence); it starts at the body's switch_idle position, 0 EV
const COMP_DIAL_CODE = 0x1905;
CONTROLS.push(row('comp_dial', 'Exposure compensation dial', 'posswitch', null, [null, null, null], { posswitch: COMP_DIAL_CODE, positions: null, labels: null,
  status: 'not-wired', reason: "0x1905 is not in E143's UI_IN tables" }));
// the position switches besides the creative dial, whose position the status names and a power-on after the power
// lever's off starts at (positions())
export const KEPT_SWITCHES = ['still_movie', 'comp_dial'];
// The PEN-F's two picture-function inputs (E122): UI_IN keys 0x122b and 0x122c, type 2 at polarity 0 in its group 1
// (byte 1 bits 2 and 3), whose EV names are EV_PRESS_ / EV_RELEASE_PICFUNCTION_LEFT and _RIGHT (D: the E122 image's
// tables, Tables.ev_name; analysis/oly-fw-analysis/README.md 8.4). E143's and E147's builds name the same events, and
// no table of theirs holds either code (X). A row of bodykey is wired by apply_uiin_layout where the body's tables hold
// the code, a key as any other (the camera application maps the code itself); what the camera does with the press is
// the body's own (not read here)
const PICFUNCTION_CODES = [0x122B, 0x122C];
CONTROLS.push(
  row('picfn_left', 'Picture function left', 'key', null, [null, null, null], { bodykey: 0x122B, status: 'not-wired', reason: "0x122b is not in E143's UI_IN tables" }),
  row('picfn_right', 'Picture function right', 'key', null, [null, null, null], { bodykey: 0x122C, status: 'not-wired', reason: "0x122c is not in E143's UI_IN tables" }),
);
// The E-P7's Shortcut button (E142, top plate beside REC): UI_IN key 0x1224, type 2 at polarity 0 in its group 1 (byte
// 0 bit 6; REC 0x120a is bit 4), EV_PRESS_ / EV_RELEASE_CUSTOM7_KEY (D: the E142 image's tables, Tables.ev_name). A
// press from the shooting screen takes the GUI to SS_MENU_LV/ID_ST_PROFILE_SELECT_MENU, the Colour Profile page
// Caduceus E-P7's FILM_DOWN_CRASH.md names the Shortcut button's (X, test_shortcut.mjs). E144, E130, E140, E137,
// E148, E134, E125, E118 and E120 hold 0x1224 as a key too (EV_PRESS_CUSTOM7_KEY on each, X), wired there as here;
// which physical button it is on those bodies is not read, but on E118 (Fn3, by the viewfinder: playui.mjs BODY_CONTROLS).
// E142's other unnamed key, 0x1208 (EV_PRESS_CUSTOM_KEY,
// bit 5), is BODY_KEYS' custom_key: a press of it from the shooting screen changed neither the GUI state nor the
// frame (X)
export const SHORTCUT_CODE = 0x1224;
CONTROLS.push(row('shortcut', 'Shortcut button', 'key', null, [null, null, null], { bodykey: SHORTCUT_CODE, status: 'not-wired', reason: "0x1224 is not in E143's UI_IN tables" }));
// The other bodies' unnamed type-2 keys (docs/hle-gaps/4.7.md 4.7.29), each named by the EV name the body's build
// gives its code (Tables.ev_name; D): 0x1208 EV_PRESS_ / EV_RELEASE_CUSTOM_KEY, a key in E142's, E130's, E140's and
// E133's tables (named, not held, on E129, E145 and E132); E134's seven, 0x1232 / 0x1233 EV_PRESS_CUSTOM11_KEY /
// _CUSTOM12_KEY and 0x1238..0x123c EV_PRESS_VERTICAL_CUSTOM1_KEY.._5_KEY (E143, E146, E147, E144, E139 and E148 name
// the same events, their tables hold none of the codes). Which physical button each is on the body is not read;
// the application's button index and setting of each, by src/fw/buttons.mjs, is 4.7.38's (BODY_KEY_BUTTON in
// test_keyidle.mjs; E134's custom11 has no button-table row, so no setting)
export const BODY_KEYS = [
  ['custom_key', 'Custom key (0x1208)', 0x1208],
  ['custom11', 'Custom key 11', 0x1232], ['custom12', 'Custom key 12', 0x1233],
  ['vcustom1', 'Vertical custom key 1', 0x1238], ['vcustom2', 'Vertical custom key 2', 0x1239], ['vcustom3', 'Vertical custom key 3', 0x123A],
  ['vcustom4', 'Vertical custom key 4', 0x123B], ['vcustom5', 'Vertical custom key 5', 0x123C],
  // docs/hle-gaps/4.7.md 4.7.39, named by E129's build (EV_PRESS_ZOOMUP_KEY, EV_PRESS_GRIP2_OK_KEY.._RIGHT_KEY; D):
  // 0x000a a key in E129's, E145's and E132's tables (group 1 byte 0 bit 4, polarity 0) and E125's, E118's, E120's and
  // E122's (polarity 1, no EV name there); 0x2008..0x200c in E139's and E125's (group 2 byte 0, polarity 1, no EV name
  // there; E129, E145 and E132 name them and hold none)
  ['zoom_up', 'Zoom up key (0x000a)', 0x000A],
  ['grip2_ok', 'Grip 2 OK (0x2008)', 0x2008], ['grip2_up', 'Grip 2 up (0x2009)', 0x2009], ['grip2_down', 'Grip 2 down (0x200a)', 0x200A],
  ['grip2_left', 'Grip 2 left (0x200b)', 0x200B], ['grip2_right', 'Grip 2 right (0x200c)', 0x200C],
];
for (const [id, name, code] of BODY_KEYS) {
  CONTROLS.push(row(id, name, 'key', null, [null, null, null], { bodykey: code, status: 'not-wired', reason: `0x${fx(code, 4)} is not in E143's UI_IN tables` }));
}
// The E-M1X's second multi-selector (docs/hle-gaps/4.7.md 4.7.39, 4.7.49): UI_IN's code entry on E134 and E139 compares
// 0x1237 and 0x1236 with 0x1235 and 0x1234 and sends them to the same joystick decoder (E134 0x5010968f), which takes
// 0x1237 at 0 press / 1 release and 0x1236 at 0x1234's values 0..8 (D); 0x1237's EV names are EV_PRESS_ / EV_RELEASE_
// VERTICAL_JOYSTICK_OK_KEY, 0x1236 has none. The decoder's code table (joystickInit) holds both on E134 and neither on
// E139 (D). A row of bodyinject is H-JSINJECT's, wired by apply_uiin_layout where the entry branches on its code and the
// table holds it, and not wired otherwise (E143's entry has no branch for it)
export const VJS_OK_CODE = 0x1237;
CONTROLS.push(row('vjs_ok', 'Vertical multi-selector press', 'inject', null, [null, null, null], { inject: [VJS_OK_CODE, 0, 1], bodyinject: true,
  status: 'not-wired', reason: "UI_IN's code entry 0x5014c12e has no branch for 0x1237 on E143" }));
const VJS_DIRS = [['vjs_up', 'up', 0], ['vjs_down', 'down', 1], ['vjs_left', 'left', 2], ['vjs_right', 'right', 3],
  ['vjs_ul', 'up-left', 4], ['vjs_ur', 'up-right', 5], ['vjs_dl', 'down-left', 6], ['vjs_dr', 'down-right', 7]];
for (const [id, name, v] of VJS_DIRS) {
  CONTROLS.push(row(id, `Vertical multi-selector ${name}`, 'inject', null, [null, null, null], { inject: [JS_DIR2_CODE, v, 8], bodyinject: true,
    status: 'not-wired', reason: "UI_IN's code entry 0x5014c12e has no branch for 0x1236 on E143" }));
}
// The vertical dials (docs/hle-gaps/4.7.md 4.7.42): E134's dial table 0x601bcb8c holds 0x02031908
// EV_CHANGE_VERTICAL_SUB_DIAL (index 2) and 0x02031907 EV_CHANGE_VERTICAL_MAIN_DIAL (index 3) besides the main and
// sub dials (D); E143's holds neither. Wired by apply_uiin_layout with the slot of their row where the body's table
// holds them (H-DIALSTEP, as main_dial and sub_dial); the GUI message the camera makes of them is not read (gui null)
export const VERTICAL_DIALS = [['vmain_dial', 'Vertical main dial (EV_CHANGE_VERTICAL_MAIN_DIAL)', 0x02031907], ['vsub_dial', 'Vertical sub dial (EV_CHANGE_VERTICAL_SUB_DIAL)', 0x02031908]];
for (const [id, name, code] of VERTICAL_DIALS) {
  CONTROLS.push(row(id, name, 'dial', null, [null, null, null], { dial: [code, null], status: 'not-wired', reason: `0x${fx(code, 8)} is not in E143's dial table 0x60223dbc` }));
}
// The grip dials (docs/hle-gaps/4.7.md 4.7.50; addresses E143's): 0x02032104 EV_CHANGE_MAIN_DIAL_GRIP2 and 0x02032105
// EV_CHANGE_SUB_DIAL_GRIP2, rows 0 and 1 of E143's and E146's dial table on encoder channels 0 and 1 (E139's rows 3 and
// 0), and 0x02032103 EV_CHANGE_SUB_DIAL_GRIP1 in E144's and E137's (D). Wired where the body's table holds the code, as
// the vertical dials. The firmware takes a grip 2 dial only with the grip there: at EV_GRIP2_DETECT (the switch 0x2003,
// row fw_2003, value 0, its polarity) its handler 0x50ce78d1 turns the two slots on (0x5042500b), at the other level off
// (0x50425041); a detent with the grip away is counted and not posted, so dial_unread (X). The application's dial step
// takes them as dials 0x01010004 and 0x01010005 (X), whose rows of 0x612c5b50 name the GUI's 62 and 63 (0x01010003 has
// 61; that it is 0x02032103 is I)
export const GRIP_DIALS = [['grip1_sub_dial', 'Grip 1 sub dial (EV_CHANGE_SUB_DIAL_GRIP1)', 0x02032103, null, 61],
  ['grip2_main_dial', 'Grip 2 main dial (EV_CHANGE_MAIN_DIAL_GRIP2)', 0x02032104, 0, 62],
  ['grip2_sub_dial', 'Grip 2 sub dial (EV_CHANGE_SUB_DIAL_GRIP2)', 0x02032105, 1, 63]];
for (const [id, name, code, slot, gui] of GRIP_DIALS) {
  const off = slot === null ? { status: 'not-wired', reason: `0x${fx(code, 8)} is not in E143's dial table 0x60223dbc` } : {};
  CONTROLS.push(row(id, name, 'dial', null, [gui, null, null], { dial: [code, slot], ...off }));
}
// The pop-up strobe (docs/model-survey.md findings 172 and 180): UI_IN's switch 0x1215 on E140, E130, E120 (polarity 0),
// E142 and E133 (polarity 1), which every build's switch table names EV_FLASH_POPUP for state 0 and EV_FLASH_POPDOWN
// for state 1 (D). A row of bodyswitch is wired by apply_uiin_layout where the body's tables hold the code as a switch;
// its input value is not the raw bit but the position, 1 = state 0 (switch_level): raised on each body whatever its
// polarity. It starts closed (IDLE_SWITCH_STATES). The switch only: the latch that lifts the strobe, its lamp and
// its charge are not modelled
export const STROBE_CODE = 0x1215;
CONTROLS.push(row('strobe', 'Pop-up strobe', 'switch', null, [null, null, null], { bodyswitch: STROBE_CODE, status: 'not-wired', reason: "0x1215 is not in E143's UI_IN tables" }));
// The battery grip's detect switch 0x2001 (E118, E137 and E144, polarity 0; the grip 2 switch 0x2003 is fw_2003): 1 = state
// 0, a grip there. It starts without one (IDLE_SWITCH_STATES); the application takes the grip 1 sub dial only with it
export const GRIP_CODE = 0x2001;
CONTROLS.push(row('grip', 'Battery grip', 'switch', null, [null, null, null], { bodyswitch: GRIP_CODE, status: 'not-wired', reason: "0x2001 is not in E143's UI_IN tables" }));
// The E-P7's Profile Control switch (E142): 0x1906 as one two-state entry, where the OM-3 and the PEN-F have a dial of
// several positions under the code (creative_dial). The value is UI_IN's state; a session starts at 0, the state of the
// image's bit 0 at its polarity 0 (which of the two is the switch's rest is not read, ?). At 1 the Shortcut button opens
// another page (X, test_shortcut.mjs)
export const PROFILE_CODE = 0x1906;
CONTROLS.push(row('profile_control', 'Profile Control switch', 'switch', null, [null, null, null], { bodyswitch: PROFILE_CODE, by_state: true, status: 'not-wired', reason: "0x1906 is not in E143's UI_IN tables" }));
// the raw bit of a switch's input value: the value itself, or for a row of bodyswitch the entry's polarity for 1 (for 0
// where the value is the state)
const switch_level = (c, value) => (c.bodyswitch ? (!!value === !c.by_state ? c.uiin[5] : 1 - c.uiin[5]) : value);
// the switches of bodyswitch a power-on after the lever's off starts where they were left (a grip starts away, as fw_2003)
export const KEPT_BODY_SWITCHES = ['strobe', 'profile_control'];
export const FW_KEYS = [
  [0, 0, 6, 0x1229, 1, 0], [1, 0, 2, 0x000B, 2, 0], [1, 0, 3, 0x2403, 1, 0], [1, 0, 6, 0x200D, 2, 0],
  [1, 0, 7, 0x2007, 1, 1], [1, 1, 0, 0x1506, 1, 0], [1, 1, 1, 0x1518, 1, 0], [1, 1, 2, 0x1712, 1, 0],
  [1, 1, 3, 0x1711, 1, 0], [1, 1, 4, 0x121C, 1, 0], [1, 1, 5, 0x2004, 2, 0], [1, 1, 6, 0x2006, 1, 0],
  [1, 1, 7, 0x2005, 2, 0], [3, 1, 1, 0x2302, 2, 0], [3, 2, 0, 0x1209, 2, 0], [3, 2, 1, 0x1230, 2, 0],
  [3, 3, 0, 0x1231, 2, 0], [3, 3, 1, 0x1226, 2, 0], [3, 4, 0, 0x1225, 2, 0], [3, 4, 1, 0x1227, 2, 0],
  [4, 0, 0, 0x0501, 1, 1], [4, 0, 1, 0x3001, 2, 1], [4, 0, 2, 0x3002, 2, 1], [4, 0, 3, 0x3003, 2, 1],
  [4, 0, 4, 0x3004, 2, 1], [4, 0, 5, 0x3005, 2, 1], [4, 0, 6, 0x3006, 2, 1], [4, 0, 7, 0x3007, 2, 1],
  [4, 1, 0, 0x3008, 2, 1], [4, 1, 1, 0x3009, 2, 1], [4, 1, 2, 0x300A, 1, 1], [4, 1, 3, 0x2202, 2, 1],
  [4, 1, 4, 0x1519, 1, 1], [4, 1, 5, 0x0400, 1, 0], [4, 1, 6, 0x2003, 1, 0],
];
const FW_GUI = new Map([[0x3001, 118], [0x3002, 114], [0x3003, 115], [0x3004, 116], [0x3005, 117], [0x3006, 111], [0x3007, 113], [0x3008, 112], [0x3009, 110]]);
const FW_SWITCH_GUI = new Map([[0x2403, 208], [0x1711, 209]]);
// the lens lock pin switch, whose release lets the lens power on (src/lab/lens.mjs)
export const LLPSW = 0x121C;
const SWITCH_PICK = new Map([[0x121C, { EV_PRESS_LLPSW: 66, EV_RELEASE_LLPSW: 67 }], [0x0501, { EV_HDMI_CONNECTED: 121, EV_HDMI_DISCONNECTED: 121 }]]);
const SWITCH_PICK_GUI = new Map([[0x121C, [66, null, 67]], [0x0501, [121, null, null]]]);
// the two jacks (JACK_CODES), by what the firmware does at each: a plug is the bit at the entry's polarity (0 on E143)
const JACK_NAMES = new Map([[0x1711, 'Headphone jack (0x1711)'], [0x1712, 'Microphone jack (0x1712)']]);
const NO_EV = new Set([0x1229, 0x2007, 0x1506, 0x1518, 0x1712, 0x2006, 0x0400]);
for (const [g, b, bit, code, t, p] of FW_KEYS) {
  if (CONTROLS.some((c) => c.uiin?.[3] === code)) continue;          // a named button above
  const gui = SWITCH_PICK_GUI.get(code) ?? [FW_GUI.get(code) ?? FW_SWITCH_GUI.get(code) ?? null, null, null];
  CONTROLS.push(row(`fw_${fx(code, 4)}`, JACK_NAMES.get(code) ?? `raw key 0x${fx(code, 4)}`, t === 2 ? 'fwkey' : 'fwswitch', [g, b, bit, code, t, p], gui, {
    status: gui[0] ? 'wired' : 'decoded',
    reason: gui[0] ? null : NO_EV.has(code) ? 'UI_IN decodes it natively; the code has no EV name (no row in 0x60e48e60 or the switch table), so nothing pairs with it'
      : 'UI_IN decodes it natively; its EV name has no GUI message by the pairing rule and no explicit row is chosen (which GUI input the camera application makes of it is ?)' }));
}
// a body with no EVF has neither display control: an input of them is refused by name (display_input), where the open of
// a second display ended the session (X: E142's with errlog 0x37003107, E145's with 0x37003100, E133's, E129's and
// E132's with no palette request sent; docs/model-survey.md finding 170)
if (MODEL_INFO.panels?.evf === null) {
  for (const c of CONTROLS) if (c.kind === 'display') Object.assign(c, { status: 'not-wired', reason: `${MODEL} has no EVF` });
}
for (const c of CONTROLS) { c.status ??= 'wired'; c.reason ??= null; }
export const BY_ID = new Map(CONTROLS.map((c) => [c.id, c]));
export const controlId = (cid) => (typeof cid === 'string' && Object.hasOwn(BODY_ALIASES[MODEL] ?? {}, cid) ? BODY_ALIASES[MODEL][cid] : cid);
const GROUP_BYTES = [1, 2, 2, 5, 2];
// the groups with entries, the ones bring-up pushes (the firmware skips a group whose list is null: 0x5014cd3d, D)
const GROUP_LIVE = GROUP_BYTES.map(() => true);
// each group's entries as [byte, bit, polarity] in entry order (apply_uiin_layout sets it from the image, E143's too);
// H-ADINIT's values of UI_IN's A/D channels read a group's position from the lab's image by them (ad_uiin_value)
const GROUP_POSITIONS = [];
export const UIIN_ENTRIES = new Map();
for (const c of CONTROLS) if (c.uiin && c.uiin[3] !== MODE_DIAL_CODE) UIIN_ENTRIES.set(c.uiin.slice(0, 3).join(','), c.uiin);
export const CODE0_KEYS = [[0, 0, 3], [0, 0, 4], [0, 0, 5]];
// Every type-2 entry of the body's UI_IN tables as [group, byte, bit, polarity], named by a control row or not
// (apply_uiin_layout sets it from the image; before that, E143's CONTROLS and CODE0_KEYS, which are its tables' type-2
// entries, X: test_keyidle). idle_images releases each one (bit != polarity). Until 2026-11-22 only the entries a
// control row names were released, and an unnamed one kept bit 0, its pressed level at polarity 0, from the session's
// start (FIDELITY-NOTES 7.7: E122's 0x122b / 0x122c, E147's 0x120b, one to nine on twelve other ported bodies)
export const TYPE2_KEYS = [...UIIN_ENTRIES.values()].filter((e) => e[4] === 2).map(([g, b, bit, , , pol]) => [g, b, bit, pol])
  .concat(CODE0_KEYS.map(([g, b, bit]) => [g, b, bit, 0]));
const MONITOR_OPEN = [1, 0, 4];
// The Shooting module's monitor position word (& 15; 4 the selfie position, 0 the normal one, 1 rotated). E143's
// 0x50abe5ce, and the same function on each body with a monitor switch (D, docs/model-survey.md finding 180), sets it
// from the states of UI_IN's three monitor switches (docs/hle-gaps/4.7.md 4.7.24, which corrects 4.7.21: it is not
// MONITOR_POSITION 0x510516d7's result); Shooting::getStatusMonitorRotateSelfView reads it, and at 4 the firmware
// mirrors the AF target's left / right and the subject frames. A-MONPINS-1 is listed while it reads 4
const MONITOR_POSITION = A(0x6035E87C);
// A-MONPINS-2: the start's states of the monitor's switches [0x2403 joint, 0x2402 lift, 0x2401 rotate] on every body
// that has any of them (the three TGs have none). A state is UI_IN's: 0 with the bit at the entry's polarity, which
// differs between the bodies (E143's states 1, 0, 1 are its levels 1, 1, 0). Two normal positions:
//   a monitor that turns (E143 and nine others): 1, 0, 1: the TFT not closed (the touch driver logs "TFT CLOSE" at
//     0x2402's state 1, 4.7.21), the joint closed, not rotated; the Shooting module's word 0, MONITOR_POSITION 2 (X)
//   a monitor that tilts (E120, E122, E130, E140; E133 and E142 have no lift switch): 1, 1, 1: not lifted. There
//     MONITOR_POSITION answers 2 with the lift at state 0 and the application refuses the EVF at 2 (evfRefused): the
//     lifted monitor. Not lifted it answers 1, and the EVF branch runs (X)
// apply_uiin_layout reads which of the two from the image. Until 2026-12-24 only E143, E146 and E147 had it and the
// others started with every switch at bit 0 but 0x2402 (E144 and six more at the selfie position; E133, E140 and E142
// rotated; X). The mutant monpins-selfie starts at the selfie position (A-MONPINS-1), E143's start before 2026-12-13
export const MONITOR_CODES = [0x2403, 0x2402, 0x2401], MONITOR_SELFIE = [0, 0, 1];
export const MONITOR_NORMAL = [1, 0, 1];
const MONITOR_PINS = new Map([[0x2403, [1, 0, 3, 0]], [0x2402, [1, 0, 4, 1]], [0x2401, [1, 0, 5, 1]]]);   // [g, byte, bit, polarity], E143's; apply_uiin_layout
export const monitorNormalStart = () => MONITOR_PINS.size > 0;
// H-LVSTATE: MODE_LV_STATE (setting 452 on E143; the id is read from the body's getOutputDisplay, 453 on E118, E120,
// E122 and E125), the monitor button's state (its one writer found, 0x5104f7a0..0x5104f846, toggles it; I: the monitor
// button's handler, by a log after it), written 1 before the GUI exists on a blank store at the normal start: with its
// default 0 the application's getOutputDisplay (0x5104fd44, branch -12) answers LEGACY_SCP at the normal position and
// the TFT shows the Super Control Panel, not the live view (D, X, 4.7.24). null where getOutputDisplay does not ask
// for it and never answers LEGACY_SCP (E130, E133, E140, E142)
export const lv_state_setting = (image) => lvStateSetting(image, OUTPUT_DISPLAY);

// Tables: the firmware's EV names, code -> EV translations, switch table, GUI message names (cached per image)
const TABLES = new WeakMap();
export class Tables {
  static of(image) { let t = TABLES.get(image); if (!t) TABLES.set(image, t = new Tables(image)); return t; }
  constructor(image) {
    this.image = image;                              // (the key matrix of /api/controls' position switches, playapi.mjs)
    this.v = imageView(image, IMAGE_BASE, MODEL);
    this.ev = new Map();
    for (let a = EV_NAMES; ; a += 8) {
      const i = this.u32(a), p = this.u32(a + 4);
      if (!this.v.has(p)) break;
      this.ev.set(i, this.cstr(p));
    }
    this.xlat = new Map();
    for (let a = XLAT; this.u32(a); a += 8) if (!this.xlat.has(this.u32(a))) this.xlat.set(this.u32(a), this.u32(a + 4));
    this.switch = new Map();
    for (let a = XLAT_SWITCH; this.u32(a); a += 12) if (!this.switch.has(this.u32(a))) this.switch.set(this.u32(a), [this.u32(a + 4), this.u32(a + 8)]);
    this.msg = new Map();
    for (let i = 0; i < 530; i++) {
      const a = MSG_NAMES + 8 * i;
      try { const k = this.u16(a); if (!this.msg.has(k)) this.msg.set(k, this.cstr(this.u32(a + 4))); } catch (e) { if (!(e instanceof ValueError)) throw e; }
    }
    this.index_msg = new Map();
    for (let i = 1; i <= MM.eventMapLast(image); i++) this.index_msg.set(i, this.u16(EV_MAP + 8 * i + 4));
  }
  // reads by run-time address (src/fw/image.mjs: an ImageRangeError, a ValueError, outside the image)
  u16(a) { return this.v.u16(a); }
  u32(a) { return this.v.u32(a); }
  cstr(a) { return this.v.cstr(a); }
  index_name(index) {
    if (index === null || index === undefined) return null;
    const m = this.msg.get(this.index_msg.get(index));
    return m === undefined ? '?' : m;
  }
  // The build's index of E143's index e143, whose message on E143 is `message`: e143 where the build has the message there
  // (305 to 308 repeat the messages of 10, 13, 16 and 19), else the first index that has it, else null. By the message
  // and not by its name, which the builds do not share (0x9032 is EVT_ST_CHANGE_CTRL_RING on the older ones, X), but for
  // the messages 0xf8xx, which each build numbers itself: `message` is then the name (playui.mjs GUI_MESSAGES)
  index_for(e143, message) {
    if (this.has_message(e143, message)) return e143;
    for (const i of this.index_msg.keys()) if (this.has_message(i, message)) return i;
    return null;
  }
  has_message(index, message) {
    const m = this.index_msg.get(index);
    return m !== undefined && (typeof message === 'string' ? this.msg.get(m) : m) === message;
  }
  // The EV name of a code, or for a switch-table code its two names 'a/b'.
  ev_name(code) {
    const e = this.xlat.get(code);
    if (e !== undefined) return this.ev.get(e) ?? null;
    if (this.switch.has(code)) return this.switch.get(code).map((x) => (this.ev.has(x) ? this.ev.get(x) : '?')).join('/');
    return null;
  }
}

function set_bit(img, b, bit, v) {
  if (v) img[b] |= 1 << bit;
  else img[b] &= ~(1 << bit) & 0xFF;
}
// the mode dial: its group and its positions [byte, bit, polarity] in entry order (E143: group 2, ten positions at bits
// 0..9, polarity 1; a ported model's are its own, apply_uiin_layout), and what each position is (names, below)
export const MODE_DIAL = { group: 2, positions: Array.from({ length: 10 }, (_, k) => [k >> 3, k % 8, 1]), names: [] };
// What a mode-dial position is: UI_IN's dial query answers position k with the k-th code of its dial table, the build
// names the codes (fact mode_dial, src/fw/facts.mjs modeDial, D) and the application takes the code as its mode (X).
// E143's ten positions are S, M, B, MY_MODE1..4, MOVIE, P, A. On the page: P, A, S, M and B as named, MY_MODEn as Cn
// (the dial's custom positions C1..C4: E143's shooting screen shows P with C1..C4 there, X), MOVIE as Movie and the
// other bodies' I_AUTO, ARTFILTER and SCENE_NAVIGATION as the dial labels iAUTO, ART and SCN (I); E118's and E120's
// PHOTO_SESSION, at which E118's mode guide reads "Combines two or more template images into one image" (X), as Photo
// Story, the camera's name for that mode (I); any other name as the build has it, and a code the build does not name
// (or a position past the table's run) as "position k". Which way round the positions lie on the body and whether the
// dial turns past its ends is not in the firmware (?): the page steps them in entry order, wrapping.
const MODE_LABELS = { MOVIE: 'Movie', I_AUTO: 'iAUTO', ARTFILTER: 'ART', SCENE_NAVIGATION: 'SCN', PHOTO_SESSION: 'Photo Story' };
export const mode_label = (name) => MODE_LABELS[name] ?? name.replace(/^MY_MODE(\d)$/, 'C$1');
// [{code, name, label}] of each position, the codes read from the dial table in the run-time image v
export function mode_dial_names(v, n) {
  const dial = fact('mode_dial', MODE_DIAL_E143), names = new Map(dial.names);
  let run = dial.table !== null;                     // (none: no reader in the build) the table's run ends at its first 0
  return Array.from({ length: n }, (_, k) => {
    const code = run ? v.u32(dial.table + 4 * k) : null;
    if (code === 0) run = false;
    const name = run ? names.get(code) ?? null : null;
    return { code: run ? code : null, name, label: name === null ? `position ${k}` : mode_label(name) };
  });
}
// a ported model's other position switches (one code on several bits, one bit at its polarity per position, like
// E147's 0x1909 and its creative dial 0x1906): [[group, byte, bit, polarity] of the idle position], set in the idle
// image. The idle position is the second: on E147 the first makes S2 ask for the dial to be turned (X). The creative
// dial (CONTROLS creative_dial) starts there too unless the session asks for another position (opts.creative_dial);
// on E147 the second is COLOR (src/fw/models.mjs creative_dial). A body's MODELS entry can name another idle
// position for a code (switch_idle): E147's 0x1909 is its still / movie switch, whose first two positions the
// application takes for movie mode (src/fw/models.mjs switch_idle; docs/hle-gaps/4.1.md 4.1.13), so it starts at the
// third; its positions change neither the picture-mode family nor the screen (X)
export const SWITCH_IDLE_POSITION = 1;
export const POSITION_SWITCHES = [];
// a ported model's switches the idle image sets by state, not by bit: [code, state], a switch's state 0 being its bit
// at the entry's polarity (UI_IN's reading; H-G4SET's producer sets the bit so for value 0, docs/om1-input-spec.md
// "Group 4"). E143's idle bit 0 gives a body whose polarity differs the other state. The power lever 0x000c on, the
// state E143's idle image gives it: E144 and E137 read their lever at polarity 1, where bit 0 left it off and the
// start was a USB start or, with no cable, a power-off (X, E144). The USB connection 0x0400 with no cable (state 1):
// with state 0 the E144 family's shooting service start publishes the switch's "on" as a module event, which the
// application's module-event broker gives CA_MAIN as event 8 OLY_USB_CONNECTED, and the shooting state's command is
// then PC_START_PC_USB_SELECT: the application ends its shooting service and S1 and S2 release nothing (D, X: E144,
// E139, E137, E142, E140, E125, E130; E134's polarity 1 gave it state 1, and only E134 took S2; the addresses are in
// docs/model-survey.md, E144). Not in the group of the HDMI report 0x0501, which the firmware's group-4 producer
// pushes from its own image (H-G4SET; the HDMI plug's report, a lens or grip input): there the USB connection is the
// SCPU port scan's, reported through that producer (docs/hle-gaps/4.7.md 4.7, the 0x88 reply), which does not run, and the
// lab's level would be undone by the producer's next push (X: E146, E147). So the E143 family keeps 0x0400 at state
// 0, as E143's own idle image above does; its starts publish no USB connection (X). State 0 is a cable in there too
// (the sub-CPU's PC13 low, D: docs/hle-gaps/4.10.md 4.10.2), USB_IDLE 'in'; E143's, E146's and E147's starts take the
// state from the port scan through UI_IN's own init (H-UIININIT, which sets the lab's image of that group from the
// firmware's), with no cable by default (USB_IDLE 'out', 4.10.3; 4.3.md 4.3.28; docs/hle-gaps/4.7.md 4.7.23). The
// composite video cable 0x0500 (the E118 family's; its switch-table names EV_CONPOSITE_CONNECTED for state 0 and
// _DISCONNECTED, D) with no cable (state 1): at state 0 E122's application took the composite output as connected
// (getCompositeState: the switch query on 0x0500, docs/model-survey.md finding 31, D), so its output choice answered
// VIDEO where the GUI had the TFT, and it asked the GUI for an output change after every panel refresh, for good (X)
// The pop-up strobe 0x1215 (STROBE_CODE) closed, as a camera at rest has it (I): bit 0 was a raised one on E140, E130
// and E120, whose turns of the mode dial then asked for the charge (docs/model-survey.md findings 172 and 180)
// The headphone and the microphone jack 0x1711 and 0x1712 (JACK_CODES) empty, state 1. State 0 is a plug in the jack:
// setSoundDevice sends the sound to the headphone (device 8, or 12 with HDMI) where the query answers 0 (E143
// 0x50be94b0..0x50be94c5, 0x50be9435, 0x50be9460), and the application sets MODE_LINE_CONNECTION to 1 and takes the
// external input (0x5041f6c8(1)) at 0 (0x50abe1d2..0x50abe20d, 0x50ce5851..0x50ce588c); the readers have the same
// instructions on every body whose tables hold the codes (D, read by byte on E118, E125, E134, E137, E139, E143,
// E144, E146, E147 and E148). E118's and E125's entries have polarity 1, so bit 0 was an empty jack there already; the
// others' have 0, and until 2026-12-25 they started with both plugged in (docs/hle-gaps/4.5.md 4.5.8). E143's own
// tables take these two from FW_KEYS (STATE_SWITCHES)
// The lock lever's two positions 0x123d and 0x123e (EV_LOCKLEVER_POS1 and _POS2, E134's tables) both open, state 1: the
// lever at its neutral position (I: one lever closes one of them at a time). With POS1 at state 0 E134 sets 15266 to 1, the
// vertical lock, which drops the vertical keys, with POS2 at state 0 to 2, else to 0 (D; test_keyidle.mjs REST_BODIES)
// No battery grip, 0x2001 and 0x2003 at state 1 (I: a camera without one), what E143's and E146's own init leaves 0x2003
// at. State 0 is a grip there: E118, E125 and E137 enable its dials at 0 (D, REST_BODIES)
// No AC adapter, 0x123f (EV_AC_CONNECTED for state 0, EV_AC_DISCONNECTED; E134's and E139's tables) at state 1 (I: the
// camera on its battery)
export const JACK_CODES = [0x1711, 0x1712];
export const LOCK_CODES = [0x123D, 0x123E], GRIP_CODES = [GRIP_CODE, 0x2003], AC_CODE = 0x123F;
export const IDLE_SWITCH_STATES = [[0x000C, 0], [0x0400, 1], [0x0500, 1], [STROBE_CODE, 1], ...[...JACK_CODES, ...LOCK_CODES, ...GRIP_CODES, AC_CODE].map((c) => [c, 1])];
const PRODUCER_CODE = 0x0501;
// The group of the firmware's group-4 producer (G4_SET, image G4_IMAGE): the UI_IN group that holds the HDMI report
// 0x0501 and the USB switch 0x0400, whose image and old state UI_IN's module init sets (E143 0x5014d49e) and its port
// scan writes through the producer. E143's and E146's group 4 of 2 bytes; E147's group 6 of 1 byte (its init
// 0x50158f84 stores the image 0x629b1dfc and group 6's old state 0xa32da080, D), apply_uiin_layout
export const PRODUCER_GROUP = { group: 4 };
// [[group, byte, bit, level]] of IDLE_SWITCH_STATES, apply_uiin_layout; on E143 the jacks' alone
const STATE_SWITCHES = FW_KEYS.filter((k) => JACK_CODES.includes(k[3])).map(([g, b, bit, , , pol]) => [g, b, bit, 1 - pol]);
// The dial's position at the session's start: P's (position 0 where the build names no P). The start takes its mode
// from the store, P on the blank store (setting 24 MODE_EXPOSE 3, the P screen; X), and no changeMode runs before the
// first input although the application polls the dial from the start (X); the GUI's dial handler calls the changeMode
// API (0x10216: 0x50b4e4cc -> the user-setting manager's 0x50b7b01c, whose other caller 0x50b7bc72 is not on the
// start's path; D). UI_IN's first scan decodes the dial at the bring-up, before the application exists. With the dial
// at position 0 (S) under the P screen the application acted on the mismatch at an Fn lever change: three changeMode
// calls to S, the menu closed (X, golden's inputs scenario). Whether the camera's start reads the dial (and a store
// saved at another mode, S-NVRAM's, then starts there) is ?
export function mode_start() {
  const k = MODE_DIAL.names.findIndex((p) => p.name === 'P');
  return k < 0 ? 0 : k;
}
// The Fn lever at the session's start (E143): UI_IN's state 1 of 0x1223, API_LEVER_SW_1, the first of the lever's two
// positions (docs/hle-gaps/4.3a.md 4.3.8; D unless tagged). The lever read 0x50abdd4b answers 0 for that state and 1 for any
// other, and the shell's enum names 0 API_LEVER_SW_1 and 1 API_LEVER_SW_2; as a power switch (property 15260 at 1, the
// menu's "ON/OFF") the switch table gives SW_1 EV_POWER_SW_ON and SW_2 EV_POWER_SW_OFF. The firmware has no default
// for a lever, but its factory store reads as the store of a camera at SW_1 (I): with the factory lever function
// (534 = 4, the menu's mode2, "Switches AF mode/AF target mode/AF target point according to Fn lever position", X)
// the start's initLeverSwitch writes MODE_AF_CHANGE (535) from the lever, 0 at SW_1 and 1 at SW_2, and the store's
// default is 0, the S-AF bank (MODE_FOCUS_STILL 0; SW_2's bank MODE_FOCUS_AF_CHANGE_STILL is 2, MF, X). Until
// 2026-11-11 the idle image left the bit 0 with every other switch bit, the state of every lab before M10 and no
// decision about the lever: SW_2, where a camera with that store starts in MF (X: control camapp 3 did) while the
// default session showed S-AF (the gate's refusal, not the lever) and ran an AF at S1. E146 and E147 start at SW_1 too
// since 2026-12-05 (E143_FAMILY; docs/hle-gaps/4.1.md 4.1.38): their tables hold the lever at E143's place and
// polarity (group 0, byte 0, bit 1, X), and at bit 0 their starts under control camapp 3 wrote 535 = 1 and the AF
// library's "focus" field 1, so S1 ran no AF and TAKE_EXPOSE's 0x400 asked EXP nothing (X). Another ported model's
// lever keeps bit 0: what its start makes of the lever is not read.
// The TAKE probe's sessions (--take probe; --take native's too until 4.1.29, where S-FCSREQ ends the AF at SW_1
// and they keep the default lever) start at API_LEVER_SW_2 instead, the lever every result of the probe was
// measured at before its position was known to matter (docs/hle-gaps/4.1.md 4.1.10, docs/hle-gaps/4.2.md 4.2.3, docs/hle-gaps/4.2.md 4.2.5): MF under control
// camapp 3, where TAKE_MAIN's take-ready runs with no request to TAKE_FOCUS and ends (RdyFcsRdy3, event 794), while
// at API_LEVER_SW_1 it waits for an AF the lab's TAKE_FOCUS does not finish (RdyFcsRdy1, pending 0x5b, X: 4.3.8)
export const LEVER_IDLE_STATE = 1, LEVER_PROBE_STATE = 0;
// the lever's bit of group images at a state: state 0 is the bit at its polarity
function set_lever(imgs, state) {
  const [g, b, bit, , , pol] = BY_ID.get('lever').uiin;
  set_bit(imgs[g], b, bit, state === 0 ? pol : 1 - pol);
}
// the dial group's image at position k: k's bit at its polarity, every other position's at the other value
function mode_image(k) {
  const img = new Uint8Array(GROUP_BYTES[MODE_DIAL.group]);
  MODE_DIAL.positions.forEach(([b, bit, pol], i) => set_bit(img, b, bit, i === k ? pol : 1 - pol));
  return img;
}
// H-STARTKEY's site in USTART5 (E143 0x501ea096): `mov code,d0` (2c lo hi), the call of UI_IN's key state read
// (dd rel32 ...), `extbu d0` (14), `mov d0,a1` (f1 e1), `mov 0,a0` (90 00), `clr d1` (04), `mov kind,d0` (2c lo hi),
// the call of the camera state write (dd rel32 ...): {code, key_state, kind, write, read}, or {why} where the port
// does not place the site or its bytes differ. read is the camera state read 0x500417da(kind, index)
export const START_KEY_SITE = A(0x501EA096);
const STATE_READ = A(0x500417DA);
// The peaking in H-REQ's request (egpk_now): the through command's number and flag, and the camera-state kinds of the
// three settings, each the same on E143, E146 and E147 (D)
const THROUGH_UPDATE = 29, THROUGH_PEAKING = 0x4000, PEAKING_KINDS = { colour: 0xE341, level: 0xF0A1, highlight: 0xF0B1 };
export function startKeySite(v) {
  if (isUnmapped(START_KEY_SITE)) return { why: 'the port does not place USTART5\'s MENU state step (E143 0x501ea096)' };
  if (isUnmapped(STATE_READ)) return { why: 'the port does not place the camera state read (E143 0x500417da)' };
  const at = runtime(START_KEY_SITE), b = (k) => v.u8(at + k);
  const want = [[0, 0x2c], [3, 0xdd], [10, 0x14], [11, 0xf1], [12, 0xe1], [13, 0x90], [14, 0x00], [15, 0x04], [16, 0x2c], [19, 0xdd]];
  const bad = want.find(([k, x]) => b(k) !== x);
  if (bad) return { why: `USTART5's MENU state step at ${h8(START_KEY_SITE)}: byte +${bad[0]} is 0x${b(bad[0]).toString(16)}, not 0x${bad[1].toString(16)}` };
  const target = (k) => (START_KEY_SITE + k + (v.u32(at + k + 1) | 0)) >>> 0;
  return { code: v.u16(at + 1), key_state: target(3), kind: v.u16(at + 17), write: target(19), read: STATE_READ };
}
// whether the body's start sets the Fn lever (idle_images), and so a power-on after the lever's off starts it where it was
const leverKept = () => E143_FAMILY.includes(MODEL) && BY_ID.get('lever').uiin !== null;
// S-KEYBITS idle image.
export function idle_images() {
  const imgs = GROUP_BYTES.map((n) => new Uint8Array(n));
  for (const [g, b, bit, pol] of TYPE2_KEYS) set_bit(imgs[g], b, bit, 1 - pol);
  for (const [g, b, bit] of CODE0_KEYS) set_bit(imgs[g], b, bit, 1);
  set_bit(imgs[MONITOR_OPEN[0]], MONITOR_OPEN[1], MONITOR_OPEN[2], 1);
  if (monitorNormalStart()) monitor_states(imgs, MONITOR_NORMAL);   // A-MONPINS-2
  if (leverKept()) set_lever(imgs, LEVER_IDLE_STATE);
  imgs[MODE_DIAL.group].set(mode_image(mode_start()));
  for (const [g, b, bit, pol] of POSITION_SWITCHES) set_bit(imgs[g], b, bit, pol);
  for (const [g, b, bit, level] of STATE_SWITCHES) set_bit(imgs[g], b, bit, level);
  return imgs;
}
// The states of the monitor's switches (MONITOR_CODES' order) into the images, each at its entry's polarity for state
// 0; a switch the body's tables lack is left out
export function monitor_states(imgs, states) {
  MONITOR_CODES.forEach((code, i) => {
    const at = MONITOR_PINS.get(code);
    if (at) set_bit(imgs[at[0]], at[1], at[2], states[i] === 0 ? at[3] : 1 - at[3]);
  });
}
// The image's UI_IN key matrix (docs/om1-input-spec.md "Groups"): N records of 12 bytes at UIIN_GROUPS, {u32
// variant list, u32 old-state address, u8 bytes, u8 bits per byte, u8 entries, u8}; variant 0's entry table, 8 bytes per
// entry {u32 code, u8 type, u8 polarity, u16}, entry i at byte i / bits, bit i mod bits. N is the firmware's own: its
// group search 0x5014cd0b loads it with `mov 5,d3` (8f 05) at UIIN_COUNT_LOAD (D; the same instruction gives 5 on E144
// and 7 on E147, X). Every record must have the shape {list, old, bytes 1..8, bits 1..8, entries <= bytes * bits, 0},
// with a null list exactly when it has no entries (X: on the survey's 18 bodies). The reads go through the run-time
// image (src/fw/image.mjs): a list in RAM the image does not hold throws instead of reading zeros. {groups: [{bytes,
// bits, entries: [[byte, bit, code, type, polarity]]}]}, empty groups kept.
const UIIN_GROUPS = A(0x60224774), UIIN_COUNT_LOAD = A(0x5014CD1E);
export function uiin_layout(image) {
  refuseUnmapped(UIIN_COUNT_LOAD, 'UI_IN record count');
  const v = imageView(image, IMAGE_BASE, MODEL), load = runtime(UIIN_COUNT_LOAD);
  if (v.u8(load) !== 0x8F) throw new PlayError(`UI_IN record count: ${h8(UIIN_COUNT_LOAD)} starts with ${fx(v.u8(load), 2)}, not mov imm8,d3 (8f)`);
  const N = v.u8(load + 1), groups = [];
  for (let g = 0; g < N; g++) {
    const rec = UIIN_GROUPS + 12 * g, list = v.u32(rec), bytes = v.u8(rec + 8), bits = v.u8(rec + 9), n = v.u8(rec + 10);
    if (!(bytes >= 1 && bytes <= 8 && bits >= 1 && bits <= 8 && n <= bytes * bits && v.u8(rec + 11) === 0 && (n === 0) === (list === 0))) {
      throw new PlayError(`UI_IN record ${g} of ${N} (${h8(rec)}): list ${h8(list)}, ${bytes} bytes of ${bits} bits, ${n} entries, ${v.u8(rec + 11)}: not a key group`);
    }
    const entries = [];
    if (n) { const table = v.u32(list); for (let i = 0; i < n; i++) entries.push([Math.floor(i / bits), i % bits, v.u32(table + 8 * i), v.u8(table + 8 * i + 4), v.u8(table + 8 * i + 5)]); }
    groups.push({ bytes, bits, entries, old: v.u32(rec + 4) });
  }
  return { groups };
}
// The codes UI_IN's code entry UIIN_INJECT (H-JSINJECT's way in) takes on a branch of their own at its head: each a
// `cmp imm16,d1` (fa c9 lo hi) and its beq / bne (c8 / c9) in the entry's first INJECT_HEAD bytes. E143's and E146's
// compare 0x1235, 0x200f, 0x1234 and 0x200e and send each to the joystick decoder (E143 0x5014ddee); E147's compares
// only the dials' 0x1901, 0x1909 and 0x1906, its group search 0x50157e93 finds no 0x1234 (no group holds it) and it
// posts nothing, and its build has no decoder (D, docs/hle-gaps/4.7.md 4.7.33). An unported entry holds none.
const INJECT_HEAD = 0x30;
export function uiin_inject_codes(image) {
  if (isUnmapped(UIIN_INJECT)) return new Set();
  const v = imageView(image, IMAGE_BASE, MODEL), at = runtime(UIIN_INJECT), codes = new Set();
  for (let i = 0; i < INJECT_HEAD; i++) {
    if (v.u8(at + i) === 0xFA && v.u8(at + i + 1) === 0xC9 && [0xC8, 0xC9].includes(v.u8(at + i + 4))) codes.add(v.u16(at + i + 2));
  }
  return codes;
}
// A ported model's key matrix replaces E143's in CONTROLS (by code), GROUP_BYTES, GROUP_LIVE, MODE_DIAL, UIIN_ENTRIES,
// CODE0_KEYS, MONITOR_OPEN and MONITOR_PINS; a control whose code the model's tables lack is not wired. The mode dial
// is the one group of several entries that are all MODE_DIAL_CODE. On E143 the image's matrix must be the tables above
// (an error otherwise).
let LAYOUT_APPLIED = false;
// the joystick init of a body whose multi-selectors hang on its sub-CPU (src/fw/facts.mjs joystickInit: E134, E139), else
// null; set by apply_uiin_layout
let JS_INIT = null;
// The dial controls' slots (H-DIALSTEP; docs/hle-gaps/4.7.md 4.7.42, 4.7.57): the counter writer, UI_IN's getters and
// the lab's unread check take the slot of the row whose code is the dial's in the body's dial table (nav.mjs dialSlots:
// the row's index). A dial whose code no row holds is not wired, nor any on a build whose lookup or writer is not of a
// form read there (none of the 19); on E143 the rows must give main 2 and sub 3, grip 2's main and sub 0 and 1, and
// hold no vertical dial and no grip 1 dial (an error otherwise)
function apply_dial_rows(image) {
  const got = N.dialSlots(image);
  if (!got) {
    for (const c of CONTROLS) if (c.kind === 'dial') Object.assign(c, { dial: [c.dial[0], null], status: 'not-wired', reason: `${MODEL}'s dial slots are not read (src/fw/facts.mjs dialRows, dialCounters)` });
    return;
  }
  const table = h8(got.table);
  for (const c of CONTROLS) {
    if (c.kind !== 'dial') continue;
    const k = got.slot(c.dial[0]);
    if (ON_LAB_MODEL) {
      if (k !== (c.status === 'not-wired' ? -1 : c.dial[1])) throw new PlayError(`dial table ${table}: ${c.id}'s 0x${fx(c.dial[0], 8)} at row ${k}, CONTROLS says ${c.dial[1]}`);
      continue;
    }
    if (k < 0) Object.assign(c, { dial: [c.dial[0], null], status: 'not-wired', reason: `0x${fx(c.dial[0], 8)} is not in ${MODEL}'s dial table ${table}` });
    else Object.assign(c, { dial: [c.dial[0], k], status: 'wired', reason: null });
  }
}
const REC_EV = 'EV_PRESS_MOVIE_KEY';
export function apply_uiin_layout(image) {
  if (LAYOUT_APPLIED) return;
  const { groups } = uiin_layout(image);
  GROUP_POSITIONS.splice(0, GROUP_POSITIONS.length, ...groups.map(({ entries }) => entries.map(([b, bit, , , pol]) => [b, bit, pol])));
  const at = new Map(), code0 = [];
  let monitor = null;
  const monitorPins = new Map();
  groups.forEach(({ entries }, g) => entries.forEach(([b, bit, code, typ, pol]) => {
    if (code === 0) { if (typ === 2) code0.push([g, b, bit]); return; }
    if (code === 0x2402) monitor = [g, b, bit];
    if (MONITOR_CODES.includes(code) && !monitorPins.has(code)) monitorPins.set(code, [g, b, bit, pol]);
    if (code !== MODE_DIAL_CODE && !at.has(code)) at.set(code, [g, b, bit, code, typ, pol]);
  }));
  const dials = groups.flatMap(({ entries }, g) => (entries.length > 1 && entries.every((e) => e[2] === MODE_DIAL_CODE) ? [g] : []));
  if (dials.length !== 1) throw new PlayError(`UI_IN tables: ${dials.length} groups of 0x${fx(MODE_DIAL_CODE, 4)} entries (groups ${dials.join(', ') || 'none'}): no single mode dial`);
  const dial = { group: dials[0], positions: groups[dials[0]].entries.map(([b, bit, , , pol]) => [b, bit, pol]) };
  const live = groups.map((x) => x.entries.length > 0);
  const producer = groups.flatMap(({ entries }, g) => (entries.some((e) => e[2] === PRODUCER_CODE) ? [g] : []));
  if (producer.length > 1) throw new PlayError(`UI_IN tables: groups ${producer.join(', ')} hold the producer's 0x${fx(PRODUCER_CODE, 4)}`);
  if (ON_LAB_MODEL && producer[0] !== PRODUCER_GROUP.group) throw new PlayError(`UI_IN tables: E143's producer group is ${producer[0]}, not ${PRODUCER_GROUP.group}`);
  if (producer.length) PRODUCER_GROUP.group = producer[0];
  TYPE2_KEYS.splice(0, TYPE2_KEYS.length, ...groups.flatMap(({ entries }, g) => entries.filter((e) => e[3] === 2).map(([b, bit, , , pol]) => [g, b, bit, pol])));
  // H-JSINJECT's controls: wired where the code entry branches on their code (uiin_inject_codes); on E143 it must
  const injected = uiin_inject_codes(image);
  JS_INIT = isUnmapped(UIIN_INJECT) ? null : joystickInit(image, UIIN_INJECT);
  const held = JS_INIT && new Set(JS_INIT.codes.flat());      // the decoder's code table: a code outside it posts nothing
  for (const c of CONTROLS) {
    if (c.bodyinject) {                            // vjs_*: only some bodies' entries branch on their codes
      if (injected.has(c.inject[0]) && held && !held.has(c.inject[0])) c.reason = `0x${fx(c.inject[0], 4)} is not in the joystick decoder's code table on ${MODEL}: one multi-selector`;
      else if (injected.has(c.inject[0])) Object.assign(c, { status: 'wired', reason: null });
      else c.reason = `UI_IN's code entry ${h8(UIIN_INJECT)} has no branch for 0x${fx(c.inject[0], 4)} on ${MODEL}`;
      continue;
    }
    if (c.kind !== 'inject' || injected.has(c.inject[0])) continue;
    if (ON_LAB_MODEL) throw new PlayError(`UI_IN's code entry ${h8(UIIN_INJECT)}: no branch for 0x${fx(c.inject[0], 4)} (${c.name}) on E143`);
    Object.assign(c, { status: 'not-wired', reason: `UI_IN's code entry ${h8(UIIN_INJECT)} has no branch for 0x${fx(c.inject[0], 4)} on ${MODEL}: its build takes no multi-selector there (docs/hle-gaps/4.7.md 4.7.33)` });
  }
  apply_dial_rows(image);
  if (ON_LAB_MODEL) {
    const same = groups.length === GROUP_BYTES.length && groups.map((x) => x.bytes).join() === GROUP_BYTES.join() && live.join() === GROUP_LIVE.join() &&
      dial.group === MODE_DIAL.group && dial.positions.join() === MODE_DIAL.positions.join() &&
      code0.join() === CODE0_KEYS.join() && monitor.join() === MONITOR_OPEN.join() &&
      MONITOR_CODES.every((c) => (monitorPins.get(c) ?? []).join() === MONITOR_PINS.get(c).join()) &&
      CONTROLS.every((c) => !c.uiin || c.uiin[3] === MODE_DIAL_CODE || c.uiin[3] === 0 || (at.get(c.uiin[3]) ?? []).join() === c.uiin.join());
    if (!same) throw new PlayError('UI_IN tables: the E143 image is not the key matrix of CONTROLS');
    MODE_DIAL.names = mode_dial_names(imageView(image, IMAGE_BASE, MODEL), MODE_DIAL.positions.length);
    LAYOUT_APPLIED = true;
    return;
  }
  GROUP_BYTES.splice(0, GROUP_BYTES.length, ...groups.map((x) => x.bytes));
  GROUP_LIVE.splice(0, GROUP_LIVE.length, ...live);
  Object.assign(MODE_DIAL, dial);
  const byCode = new Map();
  groups.forEach(({ entries }, g) => entries.forEach(([b, bit, code, typ, pol]) => { if (code && code !== MODE_DIAL_CODE && typ === 1) { if (!byCode.has(code)) byCode.set(code, []); byCode.get(code).push([g, b, bit, pol]); } }));
  const idle = MODEL_INFO.switch_idle ?? {};
  for (const [code, k] of Object.entries(idle)) {
    const l = byCode.get(Number(code));
    if (!l || l.length < 2 || !(k >= 0 && k < l.length)) throw new PlayError(`UI_IN tables: src/fw/models.mjs switch_idle names position ${k} of 0x${fx(Number(code), 4)}, which ${MODEL}'s tables hold ${l?.length ?? 0} of`);
  }
  POSITION_SWITCHES.splice(0, POSITION_SWITCHES.length, ...[...byCode].filter(([, l]) => l.length > 1).map(([code, l]) => l[idle[code] ?? SWITCH_IDLE_POSITION]));
  const states = new Map(IDLE_SWITCH_STATES);
  STATE_SWITCHES.splice(0, STATE_SWITCHES.length, ...groups.flatMap(({ entries }, g) => (entries.some((e) => e[2] === PRODUCER_CODE) ? [] : entries
    .filter(([, , code, typ]) => typ === 1 && states.has(code)).map(([b, bit, code, , pol]) => [g, b, bit, states.get(code) === 0 ? pol : 1 - pol]))));
  CODE0_KEYS.splice(0, CODE0_KEYS.length, ...code0);
  if (monitor) MONITOR_OPEN.splice(0, 3, ...monitor);
  MONITOR_PINS.clear();
  for (const [c, at] of monitorPins) MONITOR_PINS.set(c, at);
  if (monitorPins.size) MONITOR_NORMAL[1] = evfRefused(image, OUTPUT_DISPLAY).includes(2) ? 1 : 0;   // A-MONPINS-2: tilts, or turns
  UIIN_ENTRIES.clear();
  // REC's code is the one the build names EV_PRESS_MOVIE_KEY: 0x120a on every body but E133 (E-PL9), whose names have
  // 0x1209 there and 0x120a as EV_PRESS_CUSTOM3_KEY (D, a key each in its group 1; docs/hle-gaps/4.5.md 4.5.4). There
  // the row that holds REC's code (exp, 0x1209) and REC's trade codes, so both keys stay on the page
  const rec = BY_ID.get('rec'), tables = Tables.of(image);
  if (tables.ev_name(0x02000000 | rec.uiin[3]) !== REC_EV) {
    const l = [...at.keys()].filter((code) => tables.ev_name(0x02000000 | code) === REC_EV), other = CONTROLS.find((c) => c !== rec && c.uiin?.[3] === l[0]);
    if (l.length !== 1) throw new PlayError(`UI_IN tables: ${l.length} keys named ${REC_EV} on ${MODEL}, want one`);
    const e = rec.uiin;
    rec.uiin = [...at.get(l[0])];
    if (other) other.uiin = e;
  }
  for (const c of CONTROLS) {
    if (!c.uiin) continue;
    if (c.uiin[3] === MODE_DIAL_CODE) { c.uiin = [MODE_DIAL.group, ...groups[MODE_DIAL.group].entries[0]]; continue; }
    const e = at.get(c.uiin[3]);
    if (e) c.uiin = e;
    else { c.status = 'not-wired'; c.reason = `0x${c.uiin[3].toString(16)} is not in ${MODEL}'s UI_IN tables`; c.uiin = null; }
  }
  // the position switches (creative_dial, still_movie, comp_dial): wired where the body names them
  for (const c of CONTROLS) {
    if (!c.posswitch) continue;
    const l = byCode.get(c.posswitch), named = MODEL_INFO[c.id]?.labels ?? null;
    if (!l) { c.reason = `0x${fx(c.posswitch, 4)} is not in ${MODEL}'s UI_IN tables`; continue; }
    if (l.length < 2) { c.reason = `0x${fx(c.posswitch, 4)} is one two-state switch on ${MODEL}, not a dial (control ${CONTROLS.find((x) => x.bodyswitch === c.posswitch)?.id ?? 'none'})`; continue; }
    if (named && named.length !== l.length) throw new PlayError(`${c.name}: src/fw/models.mjs names ${named.length} positions, ${MODEL}'s UI_IN tables hold ${l.length}`);
    Object.assign(c, { uiin: at.get(c.posswitch), positions: l, labels: named ?? l.map((_, k) => `position ${k}`), status: named ? 'wired' : 'decoded',
      reason: named ? null : `UI_IN decodes it natively; what each position selects is not read on ${MODEL}` });
  }
  for (const c of CONTROLS) {                      // the keys only some bodies have (ael, picfn_*, shortcut, BODY_KEYS)
    if (!c.bodykey) continue;
    const e = at.get(c.bodykey);
    if (e && e[4] === 2) Object.assign(c, { uiin: e, status: 'wired', reason: null });
    else c.reason = e ? `0x${fx(c.bodykey, 4)} is of type ${e[4]}, not a key (2), in ${MODEL}'s UI_IN tables` : `0x${fx(c.bodykey, 4)} is not in ${MODEL}'s UI_IN tables`;
  }
  if (LOCK_CODES.every((code) => at.has(code))) BY_ID.get('lock').reason = `the lever stands at its neutral position on ${MODEL}, 0x123d and 0x123e both open: its two locked positions have no control`;
  else BY_ID.get('lock').reason = `0x123d and 0x123e are not in ${MODEL}'s UI_IN tables`;
  for (const c of CONTROLS) {                      // the switches only some bodies have (strobe, grip, profile_control)
    if (!c.bodyswitch) continue;
    const e = at.get(c.bodyswitch), n = byCode.get(c.bodyswitch)?.length ?? 0;
    if (e && n > 1) c.reason = `0x${fx(c.bodyswitch, 4)} is a dial of ${n} positions on ${MODEL}, not a switch`;
    else if (e && e[4] === 1) Object.assign(c, { uiin: e, status: 'wired', reason: null });
    else c.reason = e ? `0x${fx(c.bodyswitch, 4)} is of type ${e[4]}, not a switch (1), in ${MODEL}'s UI_IN tables` : `0x${fx(c.bodyswitch, 4)} is not in ${MODEL}'s UI_IN tables`;
  }
  for (const c of CONTROLS) if (c.uiin && c.uiin[3] !== MODE_DIAL_CODE) UIIN_ENTRIES.set(c.uiin.slice(0, 3).join(','), c.uiin);
  MODE_DIAL.names = mode_dial_names(imageView(image, IMAGE_BASE, MODEL), MODE_DIAL.positions.length);
  LAYOUT_APPLIED = true;
}
// True when the code at site (disassembly address) is a 7-byte `call d32` (0xdd) of target.
export function is_call_to(image, site, target) {
  const o = site - 0x50000000;
  return image[o] === 0xDD && ((site + (image[o + 1] | image[o + 2] << 8 | image[o + 3] << 16 | image[o + 4] << 24)) >>> 0) === target;
}
// the 5-byte form, `call d16,[regs],imm8` (0xcd)
function is_call16_to(image, site, target) {
  const o = site - 0x50000000;
  return image[o] === 0xCD && ((site + ((image[o + 1] | image[o + 2] << 8) << 16 >> 16)) >>> 0) === target;
}

export class PlayError extends FirmwareError {}

// NavLab + the play observers and stand-ins (installed by PlaySession.play_bring_up, not in the constructor).
// S-HEAP's opt-in fill (OM_HEAP_FILL=HEX, opts.heap_fill; off by default): a word, written over every block S-HEAP hands
// out and every block it takes back. S-HEAP's new blocks come from memory nothing else used, so a field the code never
// set reads 0 in the lab, where the camera's heap hands out whatever the block held before (a freed block's old contents);
// code that reads such a field runs on in the lab and fails on the camera. With a fill like 0xdeadbeef (odd and in no
// mapped range) a pointer or a code address read from such a field faults at its first use, and a use after free reads
// the fill. The fill is the lab's, not the camera's: it shows that a read of unset memory happens, not what the camera
// reads there. Returns 64 KiB of the word (little-endian), or null when off
export function heapFill(v) {
  if (v === undefined || v === null || v === '' || v === 'off') return null;
  const t = String(v).replace(/^0x/i, '');
  if (!/^[0-9a-f]{1,8}$/i.test(t)) throw new PlayError(`heap fill ${v}: a 32-bit word in hex (e.g. deadbeef) or off`);
  const w = parseInt(t, 16) >>> 0, buf = new Uint8Array(0x10000);
  for (let k = 0; k < buf.length; k += 4) { buf[k] = w & 0xFF; buf[k + 1] = (w >>> 8) & 0xFF; buf[k + 2] = (w >>> 16) & 0xFF; buf[k + 3] = w >>> 24; }
  return buf;
}

// The block S-HEAP hands out for a request (OM_HEAP_BLOCKS=16|pool|own, opts.heap_blocks; else own): '16', the request
// rounded up to 16 bytes, the lab's packing until 2026-12-23; 'pool', the firmware heap's own block sizes
// (src/fw/facts.mjs heapBlocks), so what the code stores past the end of a request lands, as on the camera, in the rest
// of its own block (at least 64 bytes) and not in the next one, all of them from the memory of the heap's pool 2
// (HEAP..HEAP_END); 'own', those blocks each from its own pool's memory (heapMemory), as far as CPU 0's share of it
// goes. The pools hold the shares of CPUs 1 to 3 too, whose own malloc runs natively: with the first two S-HEAP's
// blocks and theirs overlap once pool 2's memory is used past CPU 0's 57 blocks (X, E143 with subject detection and
// 'pool': a block CPU 2 took lay on seven live ones; docs/model-survey.md finding 184), so both are for a control
// alone. A request over the last pool's limit, which the firmware refuses, is rounded to 16 in the first two; in 'own'
// the firmware's malloc answers it itself. Returns [[limit, block]], [] for '16'
export function heapPools(v, image) {
  if (v === undefined || v === null || v === '' || v === '16') return [];
  if (v !== 'pool' && v !== 'own') throw new PlayError(`heap blocks ${v}: 16, pool or own`);
  return heapBlocks(image, HLE.MALLOC);
}

// the pool whose memory is HEAP..HEAP_END, the base stand-ins' (src/lab/hle.mjs; X: on the 19, test/test_scpok.mjs)
const HEAP_BASE_POOL = 2;
export class PlayLab extends N.NavLab {
  #heap_freed = new Set();
  // H-GUIBYAPP: in a play session the camera application creates the GUI at its start, as on the camera; the lab's
  // bring-up does not (two GUIs, the lab's idle one holding a root of output 0 and one of OSD layer 1's two buffers).
  preinit(opts) { super.preinit(opts); this.gui_by_app = true; }
  // H-TPINIT: the boot calls the touch init before the display opens (E143 from 0x50024ca6, E144 from 0x500251a8, D);
  // the lab calls it in the play bring-up, after the start's open, except on a build whose touch driver waits for its
  // controller's INT (fact touch_int, src/fw/facts.mjs touchIntWait: the E144 and E118 families), where it runs before
  // the open (touch_init_early, a session with touch). There the order matters: the open's command list powers the
  // panel up, waits for the INT and arms the driver for the INT's data (E144 0x50181efb, the wait 0x5018a924, then
  // 0x5018a9a4 sets 0x620c6630), which the init's driver set-up clears (0x5018a7e7, 0x5018a81b..0x5018a826, D): called
  // after the open it left the driver dropping every report (the touch task's 0x5018af2b, X). On the E118 family the
  // open posts the touch task's power-up command (cmd 4, S-TPSEND below) to the queue the init joins to the task's
  // flag: on E118, whose list waits for the INT inline, the init after the open left the message unseen and the driver
  // unarmed (X, docs/model-survey.md finding 88). On E143 the open runs no touch
  // code and the order changes nothing the touch path reads; moved there too, it changed 28 golden sessions' stops and
  // replay outcomes (X), so E143 keeps the lab's order. The touch task's start stays in the play bring-up, and the
  // panel's open (H-TPSTART) there only where H-TPINIT keeps the lab's order (touch_bring_up)
  kernel_display(device = 'tft', ctors = true, before_open = null) {
    // K-DISPTASK (OM_EMU_DISPLAY auto, the default, or task; src/lab/disptask.mjs): the DISPLAY task started before the
    // start's OPEN; lab keeps S-DISPQ's runs
    this.display_task = displayTaskMode(envVar(this.env, 'display_task', 'OM_EMU_DISPLAY', 'auto'), !!(this.lt && this.nk)) === 'task' ? new DisplayTask(this) : null;
    // K-CHGTASK, with the DISPLAY task; the mutant change-standin keeps the stand-in for its messages (display.mjs _olyqewr)
    this.change_task = this.display_task && D.HAS_CHANGE && this.mutant !== 'change-standin' ? new ChangeTask(this) : null;
    // the boot starts it (OlyTaSt of its id word) after the display task init and, on the 16 bodies with one, the touch
    // init (D, docs/hle-gaps/4.1.md 4.1.52), and its start-up may open the TFT, whose open posts to the touch task
    // (E122, E120): started before the init, that message stayed unseen and the next sender waited for good (X, their
    // EVF start). Where H-TPINIT comes after the open (E143) the task starts first
    const start_task = () => { if (this.display_task) this.step('K-DISPTASK act_tsk(DISPLAY task)', () => this.display_task.start()); };
    super.kernel_display(device, ctors, () => {
      if (!this.touch_init_early) start_task();
      if (before_open) before_open();
      if (this.touch_init_early && TOUCH_PIN && !MODEL_INFO.boot_drivers && this.sim.m.devices.gio_keys?.has(BOARD.tp_int.pin)) {
        // H-GIOSLOTS (A-TPINT on the E144 family): the slot reset before the init's registration; on the E118 family
        // the GIO init runs natively in H-DRVINIT, its reset with it (X: E122's 0x50001d41 from 0x50001ba4)
        this.step('H-GIOSLOTS (the touch INT)', () => this.call(TOUCH_PIN.gio_slots, null, null, null, 20000));
        this.tp_gio_slots = true;
      }
      if (this.touch_init_early) { this.step(H_TPINIT, () => this.call(TOUCH_INIT, null, null, null, 20000)); start_task(); }
    });
  }
  play_init(opts) {
    this.opts = opts;
    this.uiin_codes = []; this.uiin_decoded = []; this.gestures = []; this.tp_status = []; this.cafwd = [];
    this.bgdraw = new Tally();
    this.bgdraw_native = false;    // S-BGDRAW's two callers run natively too (camapp.mjs, control camapp 3)
    this.tp_image = new Uint8Array(11);
    this.tp_touch = { action: 'up', x: 0, y: 0 };      // the touch S-TPREG's controller answers from (PlaySession.touch)
    this.tp_flip = true;
    this.tp_slave = null;                              // the slave of the controller the driver last read
    this.tp_reads = [];
    this.tp_asleep = false;                            // the touch panel controller's sleep (_i2c_write)
    this.tp_int = null;                                // A-TPINT: {gio, pin, raised, released, taken, unread} (tp_int_check)
    this.status_gesture = new Map();
    this.observe(UI_IN_POST, (lab, r) => lab.uiin_decoded.push([lab.step_tag, r.d0]), 'obs-uiin-post');
    for (const { at, reg } of uiInForward()) this.observe(at, (lab, r) => lab.uiin_codes.push([lab.step_tag, r[reg]]), 'obs-uiin-fwd');
    this.uiin_direct = new Tally();
    this.uiin_direct_at = uiInDirect(this.image);
    this.observe(UI_IN_POST_EXT, (lab, r) => this._uiin_post_ext(lab, r), 'obs-uiin-post-ext');
    this.heap_sizes = new Map();
    this.heap_owner = new Map();                       // block -> [malloc's caller (disassembly), task id]
    this.heap_free = new Map();
    this.#heap_freed.clear();
    this.heap_stats = new Tally();
    this.heap_fill = heapFill(opts.heap_fill ?? envVar(this.env, 'heap_fill', 'OM_HEAP_FILL'));
    const blocks = opts.heap_blocks ?? envVar(this.env, 'heap_blocks', 'OM_HEAP_BLOCKS') ?? 'own';
    this.heap_pools = heapPools(blocks, this.image);
    const memory = ruleOf(this.image, `heapMemory ${HLE.MALLOC} ${HLE.FREE}`, () => heapMemory(this.image, HLE.MALLOC, HLE.FREE));
    // 'own': CPU 0's share of each pool, and the bump pointers of the pools whose memory is not S-HEAP's from the
    // bring-up on (pool 2's is this.heap)
    this.heap_own = blocks === 'own' ? memory.map(({ lo, cpu0 }) => ({ lo, hi: cpu0, next: lo })) : null;
    this.hook(HLE.MALLOC, (h, r) => this._s_malloc(h, r), 'S-HEAP malloc');
    this.hook(HLE.FREE, (h, r) => this._s_free(h, r), 'S-HEAP free');
    // the block get and release of one pool, which code calls without malloc (Level Adjust's sampling loop on E143): from
    // S-HEAP as well where the pool's memory is S-HEAP's, pool 2's always, the other two's in 'own'. Natively the get
    // knows nothing of S-HEAP's blocks: on E143 it hands out the pool's first, already given out (X), on E130, whose
    // search starts after the last block found (0x500028c6, D), one further on that S-HEAP would give out later (X)
    for (const [k, { limit, block, get, put }] of memory.entries()) {
      if (k !== HEAP_BASE_POOL && !this.heap_own) continue;
      this.hook(get, (h, r) => this._s_malloc(h, { ...r, d0: this.heap_pools.length ? limit : block }, r), 'S-HEAP pool get');
      this.hook(put, (h, r) => this._s_free(h, r), 'S-HEAP pool release');
    }
    if (opts.bgdraw ?? true) this.hook(BGDRAW, (h, r) => this._s_bgdraw(h, r), 'S-BGDRAW');
    // a later model's drivers of peripherals the lab does not have, answered with the value of their success path
    // (MODEL_INFO.return_stubs: [function, d0, name, why])
    for (const [fn, d0, name] of MODEL_INFO.return_stubs ?? []) this.hook(fn, (h, r) => h.finish(r, { d0 }), name);
    // and the calls it steps over (MODEL_INFO.call_skips: [call site, or the fact path that a rule reads it at, name,
    // why])
    for (const [at, name] of MODEL_INFO.call_skips ?? []) this.hook(typeof at === 'string' ? fact(at) : at, (h, r) => h.skip_call(r), name);
    // S-IICWAIT: the IIC bus driver's completion waits (fact 'iic.waits', src/fw/facts.mjs iicWaits) return E_OK at
    // once, as on a bus with no device. The lab has no IIC controller (on the E144 family its block is a stub page,
    // src/fw/board.mjs stub_pages), so the completion callback never runs and the wait, which has no timeout, would
    // hold its task for good: E145's compass init in the camera application's start, whose GUI was then never
    // created (H-GUIBYAPP, X). Nothing is received, so a read's buffer keeps what it held. A transfer to a chip the lab
    // has (S-SIOIIC, src/lab/sio.mjs served) waits natively: its end runs the callback; so all of E129's, E132's and
    // E145's since their sensors' chips (src/lab/tgsensors.mjs). A stand-in for the controller, whose registers and
    // interrupt are not read
    this.iic_answered = 0;
    for (const w of fact('iic.waits', IIC_WAITS_E143)) this.hook(w, (h, r) => {
      if (this.sio_bus?.served) return this.passthrough(r);   // the transfer has a chip (S-SIOIIC): its end sets the flag
      this.iic_answered += 1;
      h.finish(r, { d0: 0 });
    }, 'S-IICWAIT');
    this.dispq = [];
    this.dispq_replies = [];
    this.display_queue = this._queue(D.DISPLAY_QUEUE);
    const [word, want] = displayQueue();             // the static queue table's DISPLAY entry
    if (word !== D.DISPLAY_QUEUE || this.display_queue !== want) throw new PlayError(`DISPLAY queue id (${h8(D.DISPLAY_QUEUE)}) = ${this.display_queue}, not 0x${want.toString(16)} (the display init names the queue of ${h8(word)})`);
    const image = this.image;
    this.dispq_returns = DISPQ_REPLY_RETURNS;
    if (opts.mutant === 'dispq-mid-call') this.dispq_returns = [A(0x501C4913), A(0x501C4971)];   // the second call's return: no reply to queue 6 for status 4
    for (const ra of [...this.dispq_returns, ...DISPQ_SEND_RETURNS]) {
      if (!is_call_to(image, ra - 7, OLYQEWR) && opts.mutant !== 'dispq-mid-call') throw new PlayError(`S-DISPQ: ${h8(ra)} does not follow a 7-byte call of OlyQeWr ${h8(OLYQEWR)}`);   // :892
    }
    this.dispq_sends = [...DISPQ_SEND_RETURNS];      // dispq_accept adds to them
    // S-DISPQ's queue (dispq.mjs; task_message, _s_dispq, _sync_send): a post to the DISPLAY queue while a DISPLAY run
    // is open is kept for the run's end, and another task's synchronous send in that time runs natively, its post kept
    // and its task waiting for the reply; dispq_open is the S-DISPQ run whose record takes the replies. The
    // dispq-at-once mutant is the lab's discipline before it (another task's send run at once inside the open run, a
    // post there refused)
    if (!is_call16_to(image, SYNC_SEND_POST_RETURN - 5, OLYQEWR)) throw new PlayError(`S-DISPQ: ${h8(SYNC_SEND_POST_RETURN)} does not follow a 5-byte call of OlyQeWr ${h8(OLYQEWR)}`);
    this.dq = ['no-dispq', 'dispq-at-once'].includes(opts.mutant) || this.display_task ? null : new DisplayQueue();   // K-DISPTASK: the kernel's queue
    this.dispq_open = null;
    if (opts.mutant !== 'no-dispq') {                // :894, without it the queue fills and the guard reports it
      this._qewr_prev = this.hooks.get(runtime(OLYQEWR));
      this.hook(OLYQEWR, (h, r) => this._s_dispq(h, r), 'S-DISPQ');
    }
    this.tsnd_pending = new Map();
    this.tsnd_info = new Map();
    for (const site of TSND_SITES) {
      if (!is_call_to(image, site, TSND_DTQ)) throw new PlayError(`${h8(site)} is not a call of tsnd_dtq ${h8(TSND_DTQ)}`);
      if (this.hooks.has(runtime(site + 7))) throw new PlayError(`${h8(site + 7)} is hooked already (${this.hooks.get(runtime(site + 7))[1]})`);
      this.observe(site + 7, (lab, r) => this._tsnd_return(lab, r), `obs-tsnd-return-${fx(site + 7, 8)}`);
    }
    if (this.hooks.has(runtime(TSND_DTQ))) throw new PlayError(`tsnd_dtq is hooked already (${this.hooks.get(runtime(TSND_DTQ))[1]})`);
    this.observe(TSND_DTQ, (lab, r) => this._tsnd_entry(lab, r), 'obs-tsnd');
  }
  // S-DISPQ
  // one more asynchronous DISPLAY request S-DISPQ runs: the send that returns to ra (disassembly notation), a 7-byte
  // call of OlyQeWr (camapp.mjs: the histogram's end, DISPLAY cmd 16, under control camapp 3)
  dispq_accept(ra) {
    if (!is_call_to(this.image, ra - 7, OLYQEWR)) throw new PlayError(`S-DISPQ: ${h8(ra)} does not follow a 7-byte call of OlyQeWr ${h8(OLYQEWR)}`);
    if (!this.dispq_sends.includes(ra)) this.dispq_sends.push(ra);
  }
  // A DISPLAY run is open while the DISPLAY loop runs a message (dispq.mjs), on the task the run is on; at the end of
  // the outermost one S-DISPQ runs the messages kept in it, in their order (_dispq_run)
  task_message(loop, queueAddress, msg, label, ...rest) {
    if (loop === D.DISPLAY_LOOP) this.on_display_message?.(unpack('<4I', msg));
    if (loop !== D.DISPLAY_LOOP || !this.dq) return super.task_message(loop, queueAddress, msg, label, ...rest);
    const task = this.lt?.tid != null ? this.lt.current() : null;
    return this.dq.run(task, () => super.task_message(loop, queueAddress, msg, label, ...rest), (m) => this._dispq_run(m));
  }
  // one S-DISPQ run: the request posted with no DISPLAY run open, or a message kept (m.kept: the post's step, task and
  // return address)
  _dispq_run(m) {
    const rec = { step: this.step_tag, cmd: m.words[2], words: m.words.map((w) => '0x' + w.toString(16)), replies: [] };
    if (m.kept) rec.kept = m.kept;
    this.dispq.push(rec);
    const outer = this.dispq_open;
    this.dispq_open = rec;
    try { this.task_message(D.DISPLAY_LOOP, D.DISPLAY_QUEUE, m.msg, `S-DISPQ DISPLAY cmd ${m.words[2]}`); } finally { this.dispq_open = outer; }
    // the run opened the HDMI device (E143, cmd 45; the opened word's HDMI part): its channel runs from here on at the
    // format table's timing (DisplayLab.hdmi_line), before anything waits on its vsync (X: under control camapp 3 the
    // GUI's setOutputType waits on channel 0's vsync, 0x501de81d, in the step that opened it; docs/hle-gaps/4.9.md 4.9.3).
    // The run ends inside a lab call (S-MODACK's reply, S-OUTDEV's dispatch): hdmi_line's getters take the free
    // nested-run slot then
    const due = this.hdmi && MODEL === 'E143' ? this.hdmi_line_due() : 0;
    if (due) rec.hdmi_line = this.hdmi_line(due);
  }
  _s_dispq(hle, r) {
    const q = r.d0 & 0xFFFF, ra = disasm(r.mdr);
    const open = this.dq?.open ?? false, request = this.dispq_sends.includes(ra), sync = ra === SYNC_SEND_POST_RETURN;
    // K-DISPTASK: every post to the DISPLAY queue goes to the kernel, which keeps it for the DISPLAY task
    if (q === this.display_queue && this.display_task) { this._qewr_prev[0](hle, r); return; }
    if (q === this.display_queue && ((request && (this.depth === 0 || open)) || (sync && open))) {
      const [p, n] = unpack('<II', this.sim.read(r.a0, 8));
      if (n !== 16) throw new PlayError(`S-DISPQ: a ${n}-byte DISPLAY message from ${where(r.mdr)}`);
      const msg = Uint8Array.from(this.sim.read(p, n)), words = unpack('<4I', msg);
      // posted while a DISPLAY run is open: kept for the run's end, as the DISPLAY task's queue keeps it (dispq.mjs)
      if (open) this.dq.post({ msg, words, kept: { step: this.step_tag, task: this._tsnd_task(), from: h8(ra) } });
      else this._dispq_run({ msg, words });
      hle.finish(r, { d0: 0 });
      return;
    }
    if (q === APP_QUEUE && this.dispq_returns.includes(ra) && (this.depth > 0 || this.display_task?.running())) {
      const [p, n] = unpack('<II', this.sim.read(r.a0, 8));
      const msg = Uint8Array.from(this.sim.read(p, n));
      const reply = { step: this.step_tag, queue: q, msg: bytesHex(msg), caller: h8(ra) };
      this.dispq_replies.push(reply);
      if (this.dispq_open) this.dispq_open.replies.push(reply);
      // where the camera application runs its event task reads queue 6, and the reply goes there after the step
      // (camapp.mjs, S-DISPQ's replies)
      if (this.dispq_deliver) this.dispq_deliver.push({ q, msg });
      hle.finish(r, { d0: 0 });
      return;
    }
    if (q === this.display_queue) {
      throw new PlayError(`OlyQeWr to the DISPLAY queue from ${where(r.mdr)} (depth ${this.depth}): not the asynchronous request S-DISPQ stands in for`);
    }
    this._qewr_prev[0](hle, r);
  }
  // blocked sends, by the calling task and the call site: a task makes one such call at a time, and tasks share the
  // sites (OlyQeWr's). Keyed by the site alone, a later call from another task named its queue in the blocked call's
  // record: the OXF main thread's send to PLAY_EXEC was reported as one to queue 6, the queue of UI_IN's key posts
  // through the same site (X, docs/hle-gaps/4.3a.md 4.3.2)
  _tsnd_task() { return unpack('<H', this.sim.read(this.sim.u32(this.nk.kcb(96)) + K.TCB_ID, 2))[0]; }
  _tsnd_entry(lab, r) {
    if (r.a1 !== 0xFFFFFFFF) return;
    const ra = r.mdr, task = this._tsnd_task(), key = `${task}:${ra}`;
    if (!TSND_SITES.includes(disasm(ra) - 7)) throw new PlayError(`tsnd_dtq(queue ${r.d0 & 0xFFFF}, timeout -1) from ${where(ra)}: not a known call site`);
    this.tsnd_pending.set(key, (this.tsnd_pending.get(key) ?? 0) + 1);
    this.tsnd_info.set(key, [r.d0 & 0xFFFF, this.step_tag, ra, task]);
  }
  _tsnd_return(lab, r) {
    const key = `${this._tsnd_task()}:${r.pc}`;
    if (this.tsnd_pending.get(key)) this.tsnd_pending.set(key, this.tsnd_pending.get(key) - 1);
  }
  blocked_sends() {
    const out = [];
    for (const [key, n] of this.tsnd_pending) {
      if (n > 0) { const [q, step, ra, task] = this.tsnd_info.get(key); out.push([q, where(ra), step, task]); }
    }
    return out;
  }
  _uiin_post_ext(lab, r) {
    const who = this.uiin_direct_at.get(disasm(r.mdr));
    if (who !== undefined) {
      this.uiin_direct.add(who);
      this.uiin_codes.push([this.step_tag, r.d0]);
    }
  }
  // S-HEAP
  // the opt-in fill (OM_HEAP_FILL, opts.heap_fill): the block's bytes, the word repeated, at malloc and at free
  _heap_fill(a, size) {
    const f = this.heap_fill;
    for (let k = 0; k < size; k += f.length) this.sim.write(a + k, size - k >= f.length ? f : f.subarray(0, size - k));
  }
  // [lo, next) of the pools in their own memory ('own') apart from pool 2's, as far as blocks were handed out
  heap_own_used() { return (this.heap_own ?? []).flatMap(({ lo, next }, k) => (k !== HEAP_BASE_POOL && next > lo ? [[lo, next]] : [])); }
  _s_malloc(hle, r, regs = r) {
    const k = this.heap_pools.findIndex(([limit]) => r.d0 <= limit), pool = this.heap_pools[k];
    if (this.heap_own && !pool) { this.heap_stats.add('refused by the firmware (over the last pool)'); this.passthrough(regs); return; }
    const own = this.heap_own && k !== HEAP_BASE_POOL ? this.heap_own[k] : null, end = this.heap_own ? this.heap_own[k].hi : HLE.HEAP_END;
    const size = pool ? pool[1] : Math.max(16, Math.floor((r.d0 + 15) / 16) * 16);   // unbounded: malloc(-1) exhausts the heap
    const free = this.heap_free.get(size);
    let a;
    if (free && free.length) {
      a = free.pop();
      this.#heap_freed.delete(a);
      this.heap_stats.add('reused');
    } else {
      a = own ? own.next : this.heap;
      if (a + size > end) throw new PlayError(`S-HEAP: heap exhausted (${size} bytes from ${where(r.mdr)}${this.heap_own ? `; CPU 0's share of pool ${k} ends at ${h8(end)}, the next CPU's blocks follow` : ''})`);
      if (own) own.next += size; else this.heap += size;
      this.heap_stats.add('new');
    }
    this.heap_sizes.set(a, size);
    if (this.heap_fill) this._heap_fill(a, size);
    // who allocated it: malloc's caller and the running task's id (the kernel's current TCB, its id at +16)
    this.heap_owner.set(a, [disasm(r.mdr), this.nk ? unpack('<H', this.sim.read(this.sim.u32(this.nk.kcb(96)) + K.TCB_ID, 2))[0] : null]);
    hle.finish(regs, { a0: a });
  }
  _s_free(hle, r) {
    const a = r.a0;
    const size = this.heap_sizes.get(a);
    if (size !== undefined) {
      if (this.heap_fill) this._heap_fill(a, size);
      this.heap_sizes.delete(a);
      this.heap_owner.delete(a);
      if (!this.heap_free.has(size)) this.heap_free.set(size, []);
      this.heap_free.get(size).push(a);
      this.#heap_freed.add(a);
      this.heap_stats.add('freed');
    } else if (a && this.#heap_freed.has(a)) {
      throw new PlayError(`S-HEAP: double free of ${h8(a)} from ${where(r.mdr)}`);
    } else {
      this.heap_stats.add(a ? 'free of a block from before play (kept)' : 'free(NULL)');
    }
    hle.finish(r);
  }
  // S-BGDRAW. Where the camera application's components run with their transactions native (control camapp 3,
  // bgdraw_native, camapp.mjs), the draw is not stood in for: OlyHfwOpeBGrCtl::draw asks the shooting component by
  // TRA 992 for its type 0 (the shooting screen), and the component's rcvShtDrawThrough sets the through permit by a
  // DISPLAY cmd 5 with IMG1 and IMG3 kept and IMG2 0. That request takes the menu's background plane off (the addresses:
  // docs/hle-gaps/4.2.md 4.2.11, D, X). The mutant bgdraw-stand-in keeps the stand-in (test/test_lvmenu.mjs's control)
  _s_bgdraw(hle, r) {
    const ra = disasm(r.mdr);
    if (!BGDRAW_CALLERS.includes(ra) || this.bgdraw_native) {
      this.bgdraw.add(`native ${h8(ra)}`);
      this.passthrough(r);
      return;
    }
    this.bgdraw.add(h8(ra));
    hle.finish_calls(r, { d0: 0 });
  }
  // The GUI's touch forward to the camera application (the CA caller with the body's touch event), natively, and
  // recorded. S-CAFWD answered event 35 here with 0 until 2026-12-23, for a call through an object that is null in a lab
  // without the camera application (docs/om1-input-spec.md section 6); a play session runs the application, and the
  // call goes through (X, a tap on each of the 16 with a touch panel). 35 is E143's id: on 11 bodies it is another request, which so never
  // reached the application (E133's Movie choice, docs/model-survey.md finding 176)
  _obs_cafwd(lab, r) {
    const [ev, ...params] = unpack('<5I', this.sim.read(r.a1, 20));
    if (ev === this.ca_touch_event) this.cafwd.push({ step: this.step_tag, event: ev, param: params[0], params, caller: h8(disasm(r.mdr)) });
  }
  // the control (mutant cafwd-35): the event 35 answered with 0, the others native, as S-CAFWD did on every body
  _cafwd_35(hle, r) {
    if (this.sim.u32(r.a1) !== 35) { this.passthrough(r); return; }
    try { hle.finish(r, { d0: 0 }); } catch (e) { if (!(e instanceof FirmwareError)) throw e; hle.finish_calls(r, { d0: 0 }); }
  }
  // S-TPSEND: a synchronous send to the touch task's queue from a display run runs the touch task's loop for that
  // message on a lab stack, as a DISPLAY send runs the DISPLAY loop: its wait on its flag returns the queue's bit, its
  // receive gets the message with word 0, the reply queue, at 0, so it replies to no one and waits again, which ends
  // the run; the send returns 0. Natively the display task would wait for the reply while the touch task ran; in the
  // lab a display run cannot wait, and the start's display open runs before the touch task starts (H-TPINIT, in the
  // play bring-up). E134's and E130's first EVF open sends cmd 5 after its change task (docs/model-survey.md finding
  // 11). The camera application's synchronous requests to the touch task (E143's cmd 8 through its API sender) are
  // not display runs and stay S-MODACK's (camapp.mjs)
  _sync_send(hle, r) {
    // S-DISPQ's queue: another task's synchronous DISPLAY send while a DISPLAY run is open (task 168's cmd 4 or 17 in
    // the OXF main thread's cmd 15, docs/hle-gaps/4.1.md 4.1.9) runs natively, as on the camera: S-DISPQ keeps its post
    // and its task waits for the reply, which the kept message's run sends to the send's queue. Run at once (the
    // lab's synchronous send) it ran inside the other command's run and its task went on to post before that command
    // ended (X). The run's own task's sends (a handler's) stay the lab's
    const task = this.lt?.tid != null ? this.lt.current() : null;
    if (this.dq?.open && (r.d0 & 0xFFFF) === this.display_queue && task !== null && !this.dq.runs_on(task)) {
      this.kernel.events.push(['send', `queue ${r.d0 & 0xFFFF} cmd ${r.d1} (S-DISPQ, kept)`, `param 0x${r.a0.toString(16)}`, where(r.mdr)]);
      this.display_sends.push([r.d1, r.a0 ? this.sim.read(r.a0, 16) : new Uint8Array(0), disasm(r.mdr)]);
      this.passthrough(r);
      return;
    }
    if (TOUCH_QUEUE === null || !this.in_display_run() || (r.d0 & 0xFFFF) !== this._queue(TOUCH_QUEUE.queue)) return super._sync_send(hle, r);
    const saved = { ...r };
    this.kernel.events.push(['send', `queue ${r.d0 & 0xFFFF} cmd ${r.d1}`, `param 0x${r.a0.toString(16)}`, where(r.mdr)]);
    (this.tp_sends ??= []).push([r.d1, h8(disasm(r.mdr))]);
    this.task_message(TOUCH_TASK, TOUCH_QUEUE.queue, pack('<IIII', 0, 0, r.d1, r.a0), `touch cmd ${r.d1}`, undefined,
      { flag: TOUCH_QUEUE.flag, bit: TOUCH_QUEUE.bit });
    if (this.sim.packet('G' + packRegs(saved)) !== 'OK') throw new AssertionError('');
    hle.finish(saved, { d0: 0 });
  }
  // S-TPSEND, asynchronous: a message OlyQeWr puts on the touch task's queue from a task (not a display run) while the
  // touch task does not run in the lab (before H-TPINIT, or on a body whose touch panel is not modelled, MODELS touch
  // false) runs the touch task's loop for it on a lab stack in the same way, its own word 0 naming the reply queue;
  // OlyQeWr returns 0. Natively the touch task, which the boot chain starts before the display opens (E122
  // 0x50186200..0x5018620e, D), takes it. A display run's message is queued natively as before: E122's and E118's opens
  // put cmd 4 there (E122 0x50302973..), and the queue's one slot holds it; with the touch panel modelled (since
  // 2026-11-10 on the family) the touch task takes it natively, E118's power-up list with S-TPINTWAIT, the
  // controller's version (src/lab/touchpanel.mjs) and S-TPREGLIST (src/lab/display.mjs); run before through this
  // stand-in, E118's list downloaded the controller's firmware, logged "TP BOOTLOAD ERROR" and left the touch task
  // waiting for good (X, docs/model-survey.md findings 85 to 87). On E122's EVF the application's
  // Set_Touch_Panel_Ctrl_Area (API 0xd001f, 0x502f4c28 -> 0x5030bda9) then sends cmd 8, TP_SET_CTRL_AREA, which waited
  // for good on the full queue (X). It wraps OlyQeWr's routing (menu.mjs route_rtos), so it holds from the start on
  route_rtos() {
    super.route_rtos();
    if (TOUCH_QUEUE === null) return;
    this.wrap(OLYQEWR, (prev) => (hle, r) => (this.touch_native || this.in_display_run() || (r.d0 & 0xFFFF) !== this._queue(TOUCH_QUEUE.queue) ? prev(hle, r) : this._tpsend_async(hle, r)));
  }
  _tpsend_async(hle, r) {
    const saved = { ...r }, [p, n] = unpack('<II', this.sim.read(r.a0, 8));
    if (n !== 16) throw new PlayError(`S-TPSEND: a ${n}-byte message to the touch task's queue from ${where(r.mdr)}`);
    const msg = this.sim.read(p, n), cmd = unpack('<I', msg.subarray(8, 12))[0];
    this.kernel.events.push(['send', `queue ${r.d0 & 0xFFFF} cmd ${cmd} (asynchronous)`, `param 0x${unpack('<I', msg.subarray(12, 16))[0].toString(16)}`, where(r.mdr)]);
    (this.tp_sends ??= []).push([cmd, h8(disasm(r.mdr))]);
    this.task_message(TOUCH_TASK, TOUCH_QUEUE.queue, msg, `touch cmd ${cmd}`, undefined, { flag: TOUCH_QUEUE.flag, bit: TOUCH_QUEUE.bit });
    if (this.sim.packet('G' + packRegs(saved)) !== 'OK') throw new AssertionError('');
    hle.finish(saved, { d0: 0 });
  }
  // S-TPREG: the touch driver's I2C read answered by the controller at the slave it reads (src/lab/touchpanel.mjs:
  // E143's at 0x70, E144's lineage's at 0x48) from the session's touch; a register the model does not hold, or another
  // slave, reads 0
  _s_tpreg(hle, r) {
    const n = D.tpLength(this, r, 'read'), slave = r.d0 & 0xFF, addr = D.tpAddr(r), c = TOUCH_CONTROLLERS.get(slave);
    const data = c?.read(addr, n, this.tp_touch, MODEL_INFO.panels.tft[1], this.tp_flip) ?? new Uint8Array(n);
    if (c) this.tp_slave = slave;
    // A-TPINT: the controller releases its INT at a read of a register it answers (E143's report at 2)
    if (this.tp_int && c?.read(addr, n, this.tp_touch, MODEL_INFO.panels.tft[1], this.tp_flip) && this.tp_int.gio.getLevel(this.tp_int.pin) === 0) {
      this.tp_int.gio.setLevel(this.tp_int.pin, 1);
      this.tp_int.released++;
    }
    if (this.tp_int && c) this.tp_int.unread = false;
    this.sim.write(r.a0, data);
    this.tp_reads.push([slave, addr, n, bytesHex(data), h8(disasm(r.mdr))]);
    this.i2c.push(['R', slave, addr, n]);
    hle.finish(r, { d0: 0 });
  }
  // the touch driver's I2C write: the controller's sleep and wake among them (S-TPREG; an INT it holds goes with it)
  _i2c_write(hle, r) {
    const n = D.tpLength(this, r, 'write'), data = n ? this.sim.read(r.a0, n) : new Uint8Array(0);
    this.tp_asleep = TOUCH_CONTROLLERS.get(r.d0 & 0xFF)?.sleeps?.(D.tpAddr(r), data) ?? this.tp_asleep;
    if (this.tp_asleep && this.tp_int) this.tp_int.gio.setLevel(this.tp_int.pin, 1);
    super._i2c_write(hle, r);
  }
  // whether the touch driver reads no report of a touch now: its controller sleeps (Touchscreen Settings Off, the picture
  // in the EVF; the E118 family's is stopped, as with the eye at E118's finder), or, on the E143 family, it has the
  // panel closed ((0x62a3ebbc) not 1: the touch task enables the pin again with no read, 0x501e3f1a, D), as for half a
  // second after the camera is turned (E146 and E147, X) and with E147's monitor folded after that (X). The camera then
  // takes no notice of a finger whatever its controller does with the INT
  tp_deaf() { return this.tp_asleep || (E143_FAMILY.includes(MODEL) && this.sim.read(TP_PANEL_OPEN, 1)[0] !== 1); }
  _hfw(lab, r) {
    const a = r.a0, code = this.sim.u32(a), p = this.sim.u32(a + 4);
    const [x, y] = p ? unpack('<HH', this.sim.read(p, 4)) : [null, null];
    this.gestures.push({ step: this.step_tag, code, name: GESTURES.get(code) ?? hex(code), x, y, lab_ns: this.lab_time() });
  }
  _hfw_status(st) {
    return (lab) => {
      lab.tp_status.push([lab.step_tag, st, lab.lab_time()]);
      lab.status_gesture.set(lab.tp_status.length - 1, lab.gestures.length ? lab.gestures[lab.gestures.length - 1] : null);
    };
  }
  // ---- M10B: S-CPU2
  install_xcpu(image) {
    const intc = this.nk.intc;
    if (intc === null || intc.version() < 2) throw new PlayError('S-CPU2: the interrupt controller window has no +0x808 model');
    const o = XCPU_REPLY_SITE - 0x50000000;
    if (image[o] !== 0xFC || image[o + 1] !== 0xDC || !is_call_to(image, A(0x50AAAD5F), IRQ.IPI_POST) || !is_call_to(image, A(0x50AA9D4E), IRQ.IPI_POST)) {
      throw new PlayError('S-CPU2: the post sites 0x50aa9d4e / 0x50aaad5f or the immediate at 0x50aaad56 are not as read');
    }
    this.xcpu_reply = (image[o + 2] | image[o + 3] << 8 | image[o + 4] << 16 | image[o + 5] << 24) >>> 0;
    if (this.xcpu_reply !== runtime(XCPU_REPLY_FUNC)) throw new PlayError(`S-CPU2: reply immediate ${h8(this.xcpu_reply)}, not run-time ${h8(XCPU_REPLY_FUNC)}`);
    this.xcpu_log = [];
    this.xcpu_waiting = 0;
    this.xcpu_seen = intc.xcpu()[0];
    this.xcpu_served = new Set();                    // banks another stand-in serves (S-CPU3 in camapp mode)
    this.observe(XCPU_POST_RETURN, (lab, r) => this._s_cpu2(lab, r), 'S-CPU2');
    this.ipi_handler_runs = 0;
    this.observe(IRQ.IPI_HANDLER0, (lab) => { lab.ipi_handler_runs += 1; }, 'obs-ipi-handler');
    this.observe(XCPU_WAIT_RETURN, (lab, r) => this._xcpu_wait_return(lab, r), 'obs-xcpu-wait');
  }
  // (write index *, read index *, ring, bit) of ring [target][core] from the image's table (D): 16-byte descriptors,
  // one row per CPU, so its base moves 16 x the body's CPU count per target (E143's 4: 64; the E144 family's 3: 48,
  // E148's post 0x600563b2 `mul 48,d1` then `mov 0x6007b03c,a0`; E147's 4: 64).
  ipi_desc(target, core) {
    const b = this.sim.read(IRQ.IPI_DESC + 16 * fact('kernel.cpus', 4) * target + 16 * core, 13);
    return [...unpack('<III', b.subarray(0, 12)), b[12]];
  }
  // S-CPU2: at the return of the GUI's post to CPU 2, serve exactly the allow-listed post as CPU 2's task 0x200e would
  // (ack, drain, command 3, reply through ring [0][2] and bank-0 bit 0x20); anything else is an error.
  _s_cpu2(lab, r) {
    const intc = this.nk.intc;
    this.xcpu_waiting += 1;
    // --cpu2 native (cpu2.mjs): CPU 2 runs; the post is recorded and left to it (its IRQ 324 on bank 2)
    if (this.xcpu_native) { this.xcpu_log.push({ step: this.step_tag, lab_ns: this.lab_time(), native: true, post_d0: r.d0 }); return; }
    const mut = this.opts.mutant;
    if (mut === 'no-xcpu') return;                  // the doorbell is left unserviced
    const core = this.sim.u32(0x8050);
    const [wp, rp, ring, bit] = this.ipi_desc(CPU2, core);
    const w = this.sim.read(wp, 1)[0], rd = this.sim.read(rp, 1)[0];
    const pend = [0, 1, 2, 3].map((b) => (this.xcpu_served.has(b) ? 0 : intc.ipi_pending(b)));
    const [total, all] = intc.xcpu(this.xcpu_seen), rows = all.filter(([b]) => !this.xcpu_served.has(b));
    this.xcpu_seen = total;
    const entries = [];
    for (let k = rd; k < rd + (((w - rd) % 32) + 32) % 32; k++) entries.push(unpack('<II', this.sim.read(ring + 8 * (k % 32), 8)));
    const desc = `bank pending ${show(pend.map(hex))}, ring [2][${core}] read ${rd} write ${w} entries ${show(entries.map(([a, b]) => [hex(a), hex(b)]))}, ` +
      `xcpu sets ${show(rows.map(([b, v, pc]) => [b, hex(v), hex(pc)]))}, post d0 ${r.d0}, caller ${where(r.pc)}`;
    if (core !== 0 || pend.join() !== [0, 0, bit, 0].join() || entries.length !== 1 || entries[0][0] !== runtime(XCPU_FUNC) || entries[0][1] !== 0 ||
        r.d0 !== 0 || rows.length !== 1 || rows[0][0] !== CPU2 || rows[0][1] !== bit) {
      throw new PlayError(`S-CPU2: not the allow-listed post (0x60acb193, 0) from core 0 with bank-2 bit ${bit}: ${desc}`);
    }
    intc.ipi_request(CPU2, 0, bit);                                       // ack
    this.sim.write(rp, new Uint8Array([w]));                              // drain
    if (this.sim.u32(XCPU_SWAP_FLAG) !== 0) {                             // command 3
      throw new PlayError(`S-CPU2 command 3: (${h8(XCPU_SWAP_FLAG)}) = 0x${this.sim.u32(XCPU_SWAP_FLAG).toString(16)}: the swap path 0x50aaad0e is not modelled`);
    }
    const snap = this.sim.read(XCPU_SRC, XCPU_N);
    this.sim.write(XCPU_DST, snap);
    this.sim.word(XCPU_WORD_DST, this.sim.u32(XCPU_WORD_SRC));
    const rec = { step: this.step_tag, lab_ns: this.lab_time(), func: h8(runtime(XCPU_FUNC)), arg: 0, snapshot: bytesHex(snap),
      word: this.sim.u32(XCPU_WORD_DST), reply: null };
    if (mut !== 'xcpu-no-reply') {                  // :1152, xcpu-no-reply: no reply
      const [wp0, rp0, ring0, bit0] = this.ipi_desc(0, CPU2);            // ring [0][2]: 0x60092cf4
      const w0 = this.sim.read(wp0, 1)[0], r0 = this.sim.read(rp0, 1)[0];
      if ((w0 + 1) % 32 === r0) throw new PlayError('S-CPU2: ring [0][2] is full (0x50035afd would log 0x43006002 and return -1)');
      this.sim.write(ring0 + 8 * w0, pack('<II', this.xcpu_reply, 0));
      this.sim.write(wp0, new Uint8Array([(w0 + 1) % 32]));
      intc.ipi_request(0, bit0);
      rec.reply = { func: h8(this.xcpu_reply), ring: h8(ring0), index: w0, bit: bit0 };
    }
    this.xcpu_log.push(rec);
  }
  _xcpu_wait_return(lab, r) { this.xcpu_waiting = Math.max(0, this.xcpu_waiting - 1); }
  // Stuck-reply detection.
  xcpu_problems() {
    const intc = this.nk.intc;
    if (intc === null || this.xcpu_log === undefined || this.xcpu_log === null) return null;
    const pend = [0, 1, 2, 3].map((b) => intc.ipi_pending(b));
    if (pend.slice(1).some((x) => x)) {
      const [, rows] = intc.xcpu(Math.max(0, this.xcpu_seen - 4));
      return `unserviced inter-CPU doorbell: pending ${show(pend.map(hex))} (banks 1..3 have no CPU; S-CPU2 serves only its allow-listed post), xcpu sets ${show(rows.map(([b, v, pc]) => [b, hex(v), hex(pc)]))}`;
    }
    if (this.xcpu_waiting && !pend[0]) {
      return `the GUI waits for CPU 2's reply (flag (${h8(XCPU_FLAG)}) pattern 1, wait returning to ${h8(XCPU_WAIT_RETURN)}) and no bank-0 bit is pending`;
    }
    return null;
  }
}

// S-SCENE's live-view bank (display.mjs LV_BANKS: 0x0A, the bank check_liveview's M7 runs use)
const SCENE_BANK = 0x0A;
// a native lens's state poll, 100 ms (lens.mjs zoom), and the reply's way to the record: a zoom step is in by then
const LENS_REPORT_NS = 150000000;
const VSC_DMAEN = 0x060, IMG1_DMASADR = 0x390;     // kind 1's channel registers scene_covered reads
// S-SCENE's frame step for a moving scene: 1/15 s of lab time (player.mjs scene_moved publishes a frame per step)
const SCENE_STEP_NS = 1e9 / 15, ND_FRAMES_A_STEP = 2;     // (EXP counts Live ND's frames as 1/30 s each, ndlive.mjs)
// hist_message: DISPLAY's commands for the histogram (api_histogram.c's set, start and stop; docs/om1-vsc-spec.md section
// 13, D), and the set's mode byte for the live view's runs
const HIST_SET = 13, HIST_START = 14, HIST_STOP = 15, HIST_LIVE = 1;

// A time-mode NavSession with play inputs. kw: the keyword arguments (opts, lang, device, start, tag, a15, ...).
export class PlaySession extends N.NavSession {
  static lab_class = PlayLab;
  constructor(env, kw = {}) {
    const opts = { ...(kw.opts ?? {}) };
    const k = { ...kw };
    delete k.opts;
    const hdmi = opts.hdmi ?? 'off';
    if (!['off', 'on'].includes(hdmi)) throw new ValueError(`hdmi ${show(hdmi)}: off or on`);
    if (hdmi === 'on') {
      if (!MODEL_INFO.hdmi) throw new ValueError(`--hdmi on: ${MODEL} has no HDMI port in the lab (src/fw/models.mjs hdmi)`);
      env = { ...env, machine: { ...(env.machine ?? {}), hdmi: true } };
      k.hdmi = true;
    }
    // the USB cable's other end (--usb cable|host|storage|charger): host puts S-USBHOST and A-SHIPDPS behind an usb plug,
    // storage a computer that takes the card (usb_storage_input), charger a power adapter (S-USBCHARGER)
    const usb = opts.usb ?? 'cable';
    if (!USB_ENDS.includes(usb)) throw new ValueError(`usb ${show(usb)}: one of ${USB_ENDS.join(', ')}`);
    if (usb === 'charger') { const why = usbHostRefusal(!!opts.camapp_native_tra); if (why !== null) throw new ValueError(`--usb charger: ${why}`); }
    const battery = envVar(env, 'battery', 'OM_BATTERY', null), noBattery = batteryRefusal(battery, !!opts.camapp_native_tra, powerLater(opts, env) !== 'off');
    if (noBattery !== null) throw new ValueError(`--battery ${battery}: ${noBattery}`);
    if (usb === 'host') {
      const why = usbHostRefusal(!!opts.camapp_native_tra);
      if (why !== null) throw new ValueError(`--usb host: ${why}`);
      opts.usb_host = opts.usb_dps = true;
    }
    if (opts.usb_host) env = { ...env, machine: { ...(env.machine ?? {}), usb: true } };   // S-DWC3 (src/dev/dwc3.mjs)
    // PER_ROTATE natively (a body with acc_native; src/lab/acc.mjs H-ROTINIT). auto, the
    // default since 2026-11-23, is on for those bodies and off for the others; off keeps the orientation at 0
    // (A-ACC-2's range)
    const rotate = opts.rotate ?? 'auto';
    if (!['off', 'on', 'auto'].includes(rotate)) throw new ValueError(`rotate ${show(rotate)}: off, on or auto`);
    if (rotate === 'on' && !accOf()?.rotate) throw new ValueError(`--rotate on: ${MODEL} has no PER_ROTATE in the lab (src/fw/models.mjs acc_native)`);
    // the camera's own sleep (--sleep on; src/lab/sleep.mjs H-TTIMER, H-SLEEP); off, the default, keeps it awake (H-AWAKE)
    const sleep = opts.sleep ?? 'off';
    if (!['off', 'on'].includes(sleep)) throw new ValueError(`sleep ${show(sleep)}: off or on`);
    const noSleep = sleep === 'on' ? sleepRefusal(!!opts.camapp_native_tra) : null;
    if (noSleep !== null) throw new ValueError(`--${noSleep}`);
    // the camera's temperatures (--heat, --pack-temp; src/lab/heat.mjs)
    for (const [opt, v] of [['--heat', opts.heat], ['--pack-temp', opts.pack_temp]]) {
      if (v === undefined) continue;
      const why = heatRefusal(!!opts.camapp_native_tra, powerLater(opts, env) !== 'off');
      if (why !== null) throw new ValueError(`${opt} ${v}: ${why}`);
      try { temperatureOf(v); } catch (e) { throw new ValueError(`${opt} ${e.message}`); }
      const unread = opt === '--pack-temp' ? packTempRefusal({ heat: opts.heat, battery, usb }) : null;
      if (unread !== null) throw new ValueError(`${opt} ${v}: ${unread}`);
    }
    // CPU 2 natively (--cpu2 auto|stand-in|native; native E143's default, and E146's and E147's since 2026-12-05,
    // docs/hle-gaps/4.1.md 4.1.34, 4.1.41; src/lab/cpu2.mjs, src/core/cores.mjs): the machine gets a second core; auto
    // (the default) is native on E143_FAMILY and stand-in elsewhere. The data-cache model (--strict cache,
    // src/lab/strict.mjs) is CPU 0's alone, so under it auto is stand-in on E143, E146 and E147 as well, and so are CPUs 1
    // and 3 (cpu2_note says so); native asked for in so many words stays an error (src/lab/sim.mjs)
    const cpu2 = opts.cpu2 ?? 'auto';
    if (!['auto', 'stand-in', 'native'].includes(cpu2)) throw new ValueError(`cpu2 ${show(cpu2)}: auto, stand-in or native`);
    if (cpu2 === 'native' && !E143_FAMILY.includes(MODEL)) throw new ValueError(`--cpu2 native: ${MODEL}'s CPU 2 addresses are not read (E143, E146 and E147 only, src/lab/cpu2.mjs)`);
    const strictCacheOn = !!env.strict?.cacheOpts || env.strict === 'cache';
    const cpu2Native = cpu2 === 'native' || (cpu2 === 'auto' && E143_FAMILY.includes(MODEL) && !strictCacheOn);
    // the audio hardware (--audio on, a body with src/fw/models.mjs audio: E143, E146, E147, and E134, E137, E139, E144
    // and E148, whose default stays off, docs/hle-gaps/4.5.md 4.5.11; src/lab/audiohw.mjs): the
    // machine gets the audio port and the SCA page (src/dev/audio.mjs), the bring-up the sound IC on PER_SIO
    // (S-WM8946), S-AUDCPU2 and H-AUDSTART, and the sound area S-SOUNDRES's lab-made sounds where the host gives none.
    // auto, the default, is on for E143, and on E146 and E147 where CPU 2 runs natively: there the GUI's post to CPU
    // 2 at a screen with the audio level (the movie switch, the dial's Movie, the Super Control Panel) waits for
    // AUD_LEVEL_MONITOR's reply, a CPU 2 task AUD_MAIN starts (docs/hle-gaps/4.1.md 4.1.35), as on E143 with --audio off
    // (X); with CPU 2 stood in S-CPU2 answers it, and the bodies' audio stays off by default (with it AUD_WAKEUP's
    // power-on list on core 2 holds the bring-up 257 ms of lab time, X, before the lens's start: 4.1.37)
    const audio = opts.audio ?? 'auto';
    if (!['off', 'on', 'auto'].includes(audio)) throw new ValueError(`audio ${show(audio)}: off, on or auto`);
    if (audio === 'on' && !MODEL_INFO.audio) throw new ValueError(`--audio on: ${MODEL} has no audio hardware in the lab (src/fw/models.mjs audio)`);
    const audioOn = audio === 'on' || (audio === 'auto' && !!MODEL_INFO.audio && (ON_LAB_MODEL || cpu2Native));
    // the sound IC's DRC on the speaker's path (--speaker-drc off|on; src/lab/codecfx.mjs, A-WM8946-4)
    const drc = opts.speaker_drc ?? 'off';
    if (!['off', 'on'].includes(drc)) throw new ValueError(`speaker_drc ${show(drc)}: off or on`);
    if (drc === 'on' && !audioOn) throw new ValueError('--speaker-drc on: this session has no audio hardware (--audio on, a body with it)');
    if (audioOn) env = { ...env, machine: { ...(env.machine ?? {}), audio: true } };
    // CPU 3 natively (--cpu3 auto|stand-in|native; native E143's default, and E146's and E147's since 2026-12-05,
    // 4.1.41; src/lab/cpu3.mjs, docs/hle-gaps/4.6.md 4.6.13, 4.6.15):
    // a third core beside CPU 2's, which it needs native; auto (the default since 2026-12-02) is native where CPU 2 is
    // native on E143_FAMILY and stand-in otherwise
    const cpu3 = opts.cpu3 ?? 'auto';
    if (!['auto', 'stand-in', 'native'].includes(cpu3)) throw new ValueError(`cpu3 ${show(cpu3)}: auto, stand-in or native`);
    if (cpu3 === 'native' && !E143_FAMILY.includes(MODEL)) throw new ValueError(`--cpu3 native: ${MODEL}'s CPU 3 addresses are not read (E143, E146 and E147 only, src/lab/cpu3.mjs)`);
    if (cpu3 === 'native' && !cpu2Native) throw new ValueError('--cpu3 native: needs CPU 2 native (--cpu2 auto or native, not under --strict cache)');
    const cpu3Native = cpu3 === 'native' || (cpu3 === 'auto' && E143_FAMILY.includes(MODEL) && cpu2Native);
    // the C3D driver's own tasks and library on the C3D core's model (--c3d stand-in|model, off by default; src/lab/
    // c3dnative.mjs, docs/hle-gaps/4.12.md 4.12.2): two of its tasks are CPU 1's, so model asks for a native CPU 1 too
    const c3d = opts.c3d ?? 'stand-in', whyC3d = c3dRefusal(c3d, opts.cpu1);
    if (whyC3d !== null) throw new ValueError(whyC3d);
    if (c3d === 'model') {
      if (!env.nand) throw new ValueError('--c3d model: the drawing\'s pictures are read from the camera\'s whole NAND, which this host does not give (env.nand: the .BIN, checks/lib/env.mjs loadNandBin; bin/play.mjs does)');
      opts.cpu1 = 'native';
    }
    // the image engine's jobs by their own programs (--dsp stand-in|model, off by default; src/lab/dspmodel.mjs,
    // docs/hle-gaps/4.6.md 4.6.41), which the user's NAND has
    const whyDsp = dspRefusal(opts.dsp ?? 'stand-in', opts.cpu1);
    if (whyDsp !== null) throw new ValueError(whyDsp);
    if (opts.dsp === 'model') {
      if (!env.nand) throw new ValueError('--dsp model: the programs are read from the camera\'s NAND, which this host does not give (env.nand)');
      if (!cpu2Native) throw new ValueError('--dsp model: the engine is CPU 1\'s, which needs CPU 2 native (--cpu2 auto or native, not under --strict cache)');
      opts.cpu1 = 'native';
    }
    // CPU 1 natively (--cpu1 auto|stand-in|native; E143, and E146 and E147 since 2026-12-23; src/lab/cpu1.mjs,
    // docs/hle-gaps/4.6.md 4.6.16, 4.6.17, 4.6.27): a further core beside CPU 2's (and CPU 3's), which it needs native;
    // auto (the default since 2026-12-02) is native where CPU 2 is native on E143_FAMILY and stand-in otherwise
    // the bodies of CPU1_ALONE have it only where asked for (native, or --c3d model above, which sets it), without a native
    // CPU 2 (H-CPU1ALONE, 4.6.39)
    const cpu1 = opts.cpu1 ?? 'auto';
    if (!['auto', 'stand-in', 'native'].includes(cpu1)) throw new ValueError(`cpu1 ${show(cpu1)}: auto, stand-in or native`);
    const cpu1Alone = CPU1_ALONE.includes(MODEL) && cpu1 === 'native';
    if (cpu1Alone && strictCacheOn) throw new ValueError('--cpu1 native: strict cache models only CPU 0');
    if (cpu1 === 'native' && !E143_FAMILY.includes(MODEL) && !cpu1Alone) throw new ValueError(`--cpu1 native: CPU 1 was not run on ${MODEL} (E143, E146, E147, E137, E144 and E148 only, src/lab/cpu1.mjs)`);
    if (cpu1 === 'native' && !cpu2Native && !cpu1Alone) throw new ValueError('--cpu1 native: needs CPU 2 native (--cpu2 auto or native, not under --strict cache)');
    const cpu1Native = cpu1 === 'native' || (cpu1 === 'auto' && E143_FAMILY.includes(MODEL) && cpu2Native);
    // the TAKE probe (--take probe; src/lab/take.mjs): TAKE_FUNC and TAKE_FUNC_CP natively with S-TAKEREQ;
    // --take native (take.mjs's native route, docs/hle-gaps/4.1.md 4.1.28 to 4.1.32): the probe's tasks with
    // S-TAKEAE, S-FCSREQ, S-THRREADY, H-TAKEMOV and S-TAKEPIC's capture before TAKE_MAIN, the boot
    // take-over's kind 0, at the default lever. auto, the default since 2026-12-04 (4.1.32), is native on E143 under
    // control camapp 3 with S-TAKEPIC (the components, their transactions native, the take-picture reply) and CPUs 2,
    // 3 and 1 native (X: the route's TAKE_FUNC sends to FACE_FD on CPU 3, queue 0x3002 from 0x50524a63, and with
    // --cpu3 stand-in S-CPU3 refuses its ring call of 0x50523a95; at S1 the AF debug copy (0x5099e808, docs/
    // om1-cores-spec.md 5.2) posts to CPU 1 with sys_callrequest, whose doorbell write 0x50035bd1 sets bank 1 +0x808
    // bit 8 (0x5099e823 on the sender's stack; CPU 3's post follows, 0x5099e83e), which with --cpu1 stand-in no core
    // takes: the step stops on the unserviced doorbell), and stand-in otherwise; opts.take holds the route taken
    // (absent for stand-in). Since 2026-12-05 (4.1.34) on E146 and E147 too (E143_FAMILY): --take native there needs CPUs
    // 2 and 3 native, and auto takes the same rule but for CPU 1, native there too since 2026-12-23 and not needed
    // (their native route makes no CPU 1 post in the measured sessions: the AF debug copy 0x5099e808 has no place in
    // their builds, X), so --cpu1 stand-in keeps the route there
    const takeAsked = opts.take ?? 'auto';
    if (!['auto', 'stand-in', 'probe', 'native'].includes(takeAsked)) throw new ValueError(`take ${show(takeAsked)}: auto, stand-in, probe or native`);
    if (!['auto', 'stand-in'].includes(takeAsked) && !E143_FAMILY.includes(MODEL)) throw new ValueError(`--take ${takeAsked}: ${MODEL}'s TAKE addresses are not read (E143, E146 and E147 only, src/lab/take.mjs)`);
    if (takeAsked === 'native' && !ON_LAB_MODEL && !(cpu2Native && cpu3Native)) throw new ValueError(`--take native on ${MODEL}: needs CPUs 2 and 3 native (--cpu2 native --cpu3 native; the route's TAKE_FUNC sends to FACE_FD on CPU 3)`);
    const take = takeAsked !== 'auto' ? takeAsked
      : E143_FAMILY.includes(MODEL) && cpu2Native && cpu3Native && (cpu1Native || !ON_LAB_MODEL) && opts.camapp_components && opts.camapp_native_tra && opts.camapp_take_reply ? 'native' : 'stand-in';
    if (take === 'stand-in') delete opts.take; else opts.take = take;
    // a picture's file (--jpeg; docs/hle-gaps/4.3.md 4.3.113): with all its detail at the size and quality the firmware
    // asks for (full, the players' default), or at 1600 x 1200 with each 8 x 8 block its mean (blocks, the default here)
    const jpeg = opts.jpeg ?? 'blocks';
    if (!['full', 'blocks'].includes(jpeg)) throw new ValueError(`jpeg ${show(jpeg)}: full or blocks`);
    // TAKE's MOV_COMMAND at MVR_MAIN on CPU 2 (--mvr native, off by default; src/lab/mvrec.mjs,
    // docs/hle-gaps/4.3.md 4.3.90, 4.3.112): TAKE sends them on its native route, and the recorder's tasks run on a
    // native CPU 2
    const mvr = opts.mvr ?? 'stand-in';
    if (!['stand-in', 'native', 'avm'].includes(mvr)) throw new ValueError(`mvr ${show(mvr)}: stand-in, native or avm`);
    if (mvr !== 'stand-in' && !(take === 'native' && cpu2Native)) throw new ValueError(`--mvr ${mvr}: needs TAKE and CPU 2 native (E143, E146 and E147, their default)`);
    // (avm: the AV middleware's own tasks too, which are CPUs 0, 1 and 2's; docs/hle-gaps/4.3.md 4.3.115)
    if (mvr === 'avm' && !cpu1Native) throw new ValueError('--mvr avm: needs CPU 1 native (the encoder and the muxer run there)');
    // the through image's own frames (--lv-frames auto, on; take.mjs S-THRSRC): the driver's side of TAKE_FUNC's request 7.
    // auto is off where on would be refused
    if (opts.through_frames === true && take !== 'native') throw new ValueError('--lv-frames on: needs TAKE native (E143, E146 and E147; --take auto or native)');
    if (opts.dsp === 'model' && take !== 'native') throw new ValueError('--dsp model: needs TAKE native, whose shots ask for the jobs (--take auto or native, with CPUs 2 and 3 native and --camapp 3)');
    // (--mvr native takes the frames of S-THRSRC, 4.2.23. avm does not: TAKE_MOV's call at a frame's exposure, 0x506e4868,
    // which has the sound started, was not seen with them)
    if (mvr === 'avm' && opts.through_frames === true) throw new ValueError('--mvr avm with --lv-frames on: AVM is told of a frame\'s exposure by H-MVRFRAME alone, which makes none beside S-THRSRC\'s; use one of them');
    // (a recording's frames would change their maker where subject detection goes on or off in it: not tried)
    if (mvr !== 'stand-in' && opts.through_frames === 'auto') delete opts.through_frames;
    // the phase AF's own task FCS_IP on the lab's frames (--af stand-in|native, off by default; src/lab/afnative.mjs,
    // docs/hle-gaps/4.4.md 4.4.25): its ranging runs on CPU 1
    const af = opts.af ?? 'stand-in';
    if (!['stand-in', 'native'].includes(af)) throw new ValueError(`af ${show(af)}: stand-in or native`);
    if (af === 'native' && !(take === 'native' && cpu1Native)) throw new ValueError('--af native: needs TAKE and CPU 1 native (E143, E146 and E147, their default)');
    // what subject detection finds (--dml scene|net|auto, scene by default; src/lab/mdetnet.mjs, docs/hle-gaps/4.6.md
    // 4.6.42): net and auto need MDET_DL's own code and the weights in the user's NAND blocks
    const dml = opts.dml ?? 'scene';
    if (!DML_CHOICES.includes(dml)) throw new ValueError(`dml ${show(dml)}: scene, net or auto`);
    if (dml !== 'scene' && !(E143_FAMILY.includes(MODEL) && env.nand)) throw new ValueError(`--dml ${dml}: ${E143_FAMILY.includes(MODEL) ? 'needs the user\'s NAND blocks, which hold the network\'s weights' : 'E143, E146 and E147 alone, whose subject detection the lab runs'}`);
    // the native route's boot take-over (takeover_bring_up, 4.1.30, 4.1.31): kind 0's state and no S-THRTAKEOVER, so
    // the power-on's through start reaches TAKE natively
    const nativeBootThrough = take === 'native' && opts.mutant !== 'takeover-2';
    if (cpu1Alone) {
      env = { ...env, machine: { ...env.machine, cores: { second: 1, local: 0x4700, quantum: CPU2_QUANTUM } } };
    } else if (cpu2Native) {
      const more = [...(cpu3Native ? [3] : []), ...(cpu1Native ? [1] : [])];
      env = { ...env, machine: { ...(env.machine ?? {}), cores: { second: 2, ...(more.length ? { more } : {}), quantum: CPU2_QUANTUM } } };
    }
    // interrupt acceptance (--irq any): a look at every instruction boundary and the gate open anywhere PSW IE and IM
    // allow (emu/ARCHITECTURE.md F03, ISA spec 11.6); the TB-layout look model (tb) was removed on 2026-12-14
    const irq = opts.irq ?? 'any';
    if (irq !== 'any') throw new ValueError(`irq ${show(irq)}: any (the TB-layout look model, tb, was removed on 2026-12-14)`);
    // machine-owned time (--time machine|lab, src/dev/sched.mjs; emu/ARCHITECTURE.md F06): machine, the default since
    // 2026-12-03, the machine's time option, every core's instructions moving the lab clock at opts.insn_ns ns each
    // (A-INSNTIME, A-CORETIME; 2 by default; a caller's env.machine.time adds its other fields); lab, none, the lab
    // clock moving only by the lab's doorbells (kept selectable). Absent: the env's machine option (OM_MACHINE time=lab
    // is lab), else machine
    const time = opts.time ?? (env.machine?.time === null ? 'lab' : 'machine');
    if (!['lab', 'machine'].includes(time)) throw new ValueError(`time ${show(time)}: lab or machine`);
    const insnNs = opts.insn_ns ?? null;
    if (insnNs !== null && (time !== 'machine' || !Number.isInteger(insnNs) || insnNs < 1)) throw new ValueError(`insn_ns ${show(insnNs)}: a positive integer of ns, with time machine`);
    // the section loads run by the firmware (--loader native; src/lab/loader.mjs): stand-in, the lab's image in RAM from
    // the start, unless asked for
    const loader = opts.loader ?? 'stand-in';
    if (!['stand-in', 'native'].includes(loader)) throw new ValueError(`loader ${show(loader)}: stand-in or native`);
    if (loader === 'native') {
      if (!cpu2Native || !cpu1Native) throw new ValueError('--loader native: needs CPUs 2 and 1 native (E143, E146 and E147; --cpu2 and --cpu1 auto or native)');
      if (env.secReady) throw new ValueError('--loader native: not with --sec-ready, whose watch is on the lab\'s own stages (S-BOOTSTAGE)');
      env = { ...env, nativeLoader: true, staged: stagedSections(), machine: { ...(env.machine ?? {}), ...(opts.mutant === 'loader-nosnor' ? {} : { snor: { tail: env.romTail ?? null } }) } };
    }
    if (time === 'machine') env = { ...env, machine: { ...(env.machine ?? {}), time: { ...(env.machine?.time ?? {}), nsPerInsn: insnNs ?? env.machine?.time?.nsPerInsn ?? INSN_NS_DEFAULT } } };
    else env = { ...env, machine: { ...(env.machine ?? {}), time: null } };   // null: createMachine's lab time
    // A-TPINT: the touch panel controller's INT on its GIO pin (board tp_int), with the touch on (as touch_on below).
    // With the touch off the touch init does not run and does not register the pin, so its slot keeps no handler; the
    // start's mask set (TP_MASK) still enables the pin's interrupt (with the unregistered slot's type 0), and the INT
    // high would then take IRQ 132 into a null handler (X: E146's start, fault 3 at 0x8940): there the pin is not
    // modelled, as before
    if ((opts.touch ?? 'gui') !== 'off' && MODEL_INFO.touch !== false && D.HAS_TOUCH && tpIntModelled()) env = { ...env, machine: { ...(env.machine ?? {}), touchInt: true } };
    // the compass's data-ready pin and the TG-5s' accelerometer's (src/lab/tgsensors.mjs), not ready at reset
    if (MODEL_INFO.field_sensors && opts.mutant !== 'no-pressinit') env = { ...env, machine: { ...(env.machine ?? {}), compassInt: 1 - fact('compass').ready, ...(accOf()?.form === 'pin' && { accInt: 1 - accOf().ready }) } };
    // the eye sensor's output pin (src/lab/eye.mjs H-EYEPIN), at reset at the display the session starts on
    if (opts.mutant !== 'no-eyedriver' && boardKnows('eye_int')) env = { ...env, machine: { ...(env.machine ?? {}), eyeInt: k.device === 'evf' ? 0 : 1 } };
    const isMcu = isMcuWanted(opts, env);
    if (isMcu) env = { ...env, machine: { ...(env.machine ?? {}), isPins: true } };   // S-ISMCU's lines (src/dev/ispins.mjs)
    // defaults for the keys kw does not give (a key given as null keeps it)
    const setdefault = (key, v) => { if (!Object.hasOwn(k, key)) k[key] = v; };
    setdefault('time', true);
    setdefault('open_menu', false);
    setdefault('png', 'none');
    if (k.device === 'evf' && opts.mutant !== 'evf-store-after-open') setdefault('store_first', true);
    super(env, k);
    this.opts = opts;
    this.loader = loader === 'native' ? new BootLoader(this, env) : null;
    this.is_mcu_native = isMcu;
    this.native_boot_through = nativeBootThrough;
    this.cpu2_note = cpu2 === 'auto' && E143_FAMILY.includes(MODEL) && strictCacheOn ? 'cpu2: stand-in (--cpu2 auto under --strict cache: the data-cache model is CPU 0\'s)' : null;
    // S-CAMAPP: the application's own work in a step (a mode change reloads its settings) is ten times the GUI's budget
    this.settle_hooks = 10 * N.STEP_HOOKS;
    this.tables = Tables.of(env.rom);
    apply_uiin_layout(env.rom);                    // the model's key matrix (E143: checked against CONTROLS)
    this.images = idle_images();
    // S-BLEPEER: the module's line to the camera (0x1229, active low: its polarity is 0) rests at 1. Without a peer it stays
    // as every session has had it, 0
    const ble = opts.ble ?? 'none';
    if (!BLE_CHOICES.includes(ble)) throw new ValueError(`ble ${show(ble)}: ${BLE_CHOICES.join(', ')}`);
    if (ble !== 'none' && opts.wifi !== 'native') throw new ValueError(`--ble ${ble}: needs --wifi native, where the camera's own code runs down to the messages the peer answers`);
    if (ble !== 'none') this.ble_line(1);
    this.monitor_normal = monitorNormalStart() && opts.mutant !== 'monpins-selfie';   // A-MONPINS-2 (MONITOR_NORMAL above)
    if (monitorNormalStart() && !this.monitor_normal) monitor_states(this.images, MONITOR_SELFIE);   // monpins-selfie: A-MONPINS-1's start before 2026-12-13
    if (take === 'probe') set_lever(this.images, LEVER_PROBE_STATE);   // (E143 only, checked above; not --take native's, 4.1.29)
    // keys held down at power-on (opts.held: control ids of kind 'key'), in the images before UI_IN starts, released
    // once the start is done (start_keys_release): the user's hold through the power-on, as MENU for the hidden menu
    this.held = [...new Set((opts.held ?? []).map(controlId))];
    for (const id of this.held) {
      const c = BY_ID.get(id);
      if (c === undefined || c.kind !== 'key') throw new ValueError(`--held ${show(id)}: a key (${CONTROLS.filter((k) => k.kind === 'key' && k.status !== 'not-wired').map((k) => k.id).join(', ')})`);
      if (c.status === 'not-wired') throw new ValueError(`--held ${id}: ${c.name} is not wired (${c.reason})`);
      const [g, b, bit, , , pol] = c.uiin;
      set_bit(this.images[g], b, bit, pol);
    }
    // the creative dial at the session's start: the idle image's position (SWITCH_IDLE_POSITION), or opts.creative_dial
    const cd = BY_ID.get('creative_dial');
    this.cdial_index = cd.positions ? SWITCH_IDLE_POSITION : null;
    // each wired position switch's position (posswitch_image keeps it): at the session's start the idle image's
    this.posswitch_at = new Map(CONTROLS.filter((c) => c.posswitch && c.positions).map((c) => [c.id, MODEL_INFO.switch_idle?.[c.posswitch] ?? SWITCH_IDLE_POSITION]));
    if ((opts.creative_dial ?? null) !== null) {
      if (!cd.positions) throw new ValueError(`--creative-dial: ${cd.reason}`);
      const k = opts.creative_dial;
      if (!Number.isInteger(k) || k < 0 || k >= cd.positions.length) throw new ValueError(`--creative-dial ${show(k)}: a position 0..${cd.positions.length - 1} (${cd.labels.join(', ')})`);
      this.posswitch_image(cd, k);
    }
    this.scpu_port = null;         // the SCPU's port path (scpuPortOf), from the bring-up on
    this.hdmi_port = hdmi === 'on';
    this.hdmi_plugged = false;
    this.hdmi_sink = null;                    // the name of the sink on the cable
    this.hdmi_view = hdmi === 'on' ? new HdmiView(this) : null;   // the live view on channel 0 (hdmilv.mjs)
    this.audio_on = audioOn;
    this.phone_pos = null;         // S-PHONEPOS, once a position came
    this.phone_places = undefined; // and its places in the image, null without (position_refusal)
    this.sound_in = null;          // S-SOUNDIN: the last sound input's source, null before the first
    this.audio_hw = null;          // the audio hardware (audiohw.mjs), from the bring-up on with --audio auto or on
    this.sound_area = null;        // the sound area S-RESNAND serves: 'host' (env.soundArea), S-SOUNDRES's or null (erased)
    if (opts.mutant === 'monitor-inverted') set_bit(this.images[MONITOR_OPEN[0]], MONITOR_OPEN[1], MONITOR_OPEN[2], 0);   // the monitor reads closed: touches rejected
    this.pressed = new Set(this.held);              // opts.held: down from the start
    this.shutter_held = new Set();
    this.mode_index = mode_start();
    // a power-on after the power lever's off (src/lab/player.mjs power): the physical controls where the closing
    // session left them (positions()), set in the images before the start reads them, as --creative-dial's position
    // is; a physical control keeps its position while the camera is off. Null for any other start
    this.carried = opts.carried ?? null;
    if (this.carried !== null) {
      const { mode_dial: md, creative_dial: k = null, lever = null } = this.carried;
      if (!(Number.isInteger(md) && md >= 0 && md < MODE_DIAL.positions.length)) throw new ValueError(`carried mode dial ${show(md)}: 0..${MODE_DIAL.positions.length - 1}`);
      this.images[MODE_DIAL.group].set(mode_image(md));
      this.mode_index = md;
      if (k !== null) {
        if (!cd.positions || !Number.isInteger(k) || k < 0 || k >= cd.positions.length) throw new ValueError(`carried creative dial ${show(k)}: not a position of this body's dial`);
        this.posswitch_image(cd, k);
      }
      for (const id of KEPT_SWITCHES) {
        const at = this.carried[id] ?? null, sw = BY_ID.get(id);
        if (at === null) continue;
        if (!sw.positions || !Number.isInteger(at) || at < 0 || at >= sw.positions.length) throw new ValueError(`carried ${sw.name.toLowerCase()} ${show(at)}: not a position of this body's switch`);
        this.posswitch_image(sw, at);
      }
      if (lever !== null) {
        if (!leverKept() || (lever !== 0 && lever !== 1)) throw new ValueError(`carried Fn lever ${show(lever)}: a bit, on E143, E146 and E147`);
        const [g, b, bit] = BY_ID.get('lever').uiin;
        set_bit(this.images[g], b, bit, lever);
      }
      for (const id of KEPT_BODY_SWITCHES) {
        const at = this.carried[id] ?? null, c = BY_ID.get(id);
        if (at === null) continue;
        if (c.status !== 'wired' || (at !== 0 && at !== 1)) throw new ValueError(`carried ${c.name[0].toLowerCase()}${c.name.slice(1)} ${show(at)}: 0 or 1, on a body with its switch`);
        set_bit(this.images[c.uiin[0]], c.uiin[1], c.uiin[2], switch_level(c, at));
      }
    }
    this.js_held = new Map(); this.js_posted = null;   // js_held: the direction held, by the selector's code
    this.play_log = [];
    this.notes = [];
    // a model whose touch driver is not modelled (MODEL_INFO.touch === false) or that has none (D.HAS_TOUCH) runs as
    // --touch off
    this.touch_on = (opts.touch ?? 'gui') !== 'off' && MODEL_INFO.touch !== false && D.HAS_TOUCH;
    this.touch_mapped = 0;
    this.gesture_reported = this.status_reported = 0;
    this.exec_trimmed = 0;
    this.step_no = 0;
    this.dispq_total = 0;
    this.a15_mode = opts.a15 ?? 'auto';
    if (!['auto', 'off', 'on'].includes(this.a15_mode)) throw new ValueError(`a15 ${show(this.a15_mode)}: auto, off or on`);
    this.a15_frames = 0;
    this.a15_last = null;
    this.asked = this.device;      // the display the eye and LV inputs ask for; device: the one the firmware shows (follow_output)
    this.outputs_followed = 0;     // the firmware's own changes of it the lab followed
    this.switches = 0;
    this.chain_rests = 0;          // the steps H-CHAINREST ran lab time in (chain_rest)
    this.ad_polls = [];            // H-UIINSTART: [group, lab ns until UI_IN's old state took the image] per A/D-polled input
    this.gio_route = null;         // H-GIOKEYS' inputs: the key init's group whose GIO bits go through their pins (gio_push)
    this.gio_presses = [];         // [group, pins moved, lab ns until UI_IN's old state took them] per pin input
    this.keybits_pushes = [];      // S-KEYBITS: [group, the image pushed (hex)] per push the lab makes
    this.movie_stops = 0;          // the stops of elapse_to at a movie frame of the through
    this.on_idle_tick = null;      // the Player's: called with an idle slice's target where its tick acted (idle_slice)
    this.yields = new Map();       // H-YIELDREST: a native task's last dly_tsk(0), task id -> lab time (yield_rest)
    this.yield_rests = 0;          // the steps H-YIELDREST ran lab time in
    this.prompt_rests = 0;         // the switches H-PROMPTREST ran lab time in (prompt_rest)
    this.mode_ends = 0;            // H-MODEEND's events (mode_end)
    this.return_rests = 0;         // and H-RETURNREST (return_rest)
    this.rest_off = false;         // a --replay's wait to an input's logged lab time ends at it (replay_wait)
    this.scene = null;             // S-SCENE, once a scene input turns the live view on
    this.zoom_drive = null;        // S-ZOOMDRV while the zoom lever is held: { dir, from_ns, from_mm } (zoomdrv.mjs)
    this.zoom_driven = false;      // S-ZOOMDRV ran in this session
    this.lv_zoomed = false;        // A-LVZOOM: the live view showed a part of the sensor's frame (lvarea.mjs)
    this.lv_nd = null;             // Live ND's live view: { count asked for, first frame, frames in the picture, kept } (nd_frame)
    this.lv_nd_shown = false;      // A-NDLV-1: the live view showed the mean of more than one frame
    this.lv_tele = null;           // the converter's settings, {on, ratio in percent, magnify: magnify's where it has any} (tele_read)
    this.zoom_replan = null;       // the lab time a native lens has told the camera its new zoom step by (lens_moved)
    this.lv = null;                // the live view's attach: { device, address, start, geometry, area (its registers), key, step }
    this.th_start = null;          // where the last through request of the lab starts (img1_taken)
    this.play_opens = false;       // playback goes on in a switch, its picture not up yet (scene_return)
    this.lv_waits = false;         // the live view's attach waits for the firmware's own picture to end (scene_return)
    this.through_off = false;      // S-THROUGH: the application stopped its through image (the menu)
    this.through_restart = false;  // S-THROUGH: the application restarted it, H-REQ's request due again (through_resend)
    this.app_hist = { live: false, size: null, at: null, on: false, mask: 0 };   // the application's histogram (hist_message)
    this.lv_bytes = null;                // the buffer of the live scene's frames (scene_frame)
    this.lv_origin = D.LV_SCALED_CROP;   // where the scene's frame lies in the bank's element (lv_load)
    this.lv_area_due = false;      // the aspect ratio or the EVF's style written: IMG1's area to be looked at (through_resend)
    this.lv_element = null;        // MM's element of SCENE_BANK the lab holds for the scene's frames (lv_load)
    this.lv_watched = false;       // the aspect ratio's and the EVF style's writes observed (scene_attach)
    this.through_resends = 0;      // the H-REQ requests sent again after a restart (through_resend)
    this.peak_flag = false;        // the application's last through command had the peaking's flag (through_command)
    this.peak = null;              // the peaking of H-REQ's next request (egpk_now), null for none
    this.k3_peak = null;           // the peaking drawn into the frame in the bank on kind 3 (k3_load, S-ENGPEAK), null for none
    this.engpeak_used = false;
    this.peak_levels = new Map();  // device -> the level its last request with the peaking had (lv_request)
    this.live_frame = null;                                 // S-LIVEEXP: the live exposure's picture the plane holds
    this.capture_frame = null; this.recview_hold = false;   // S-RECVIEW: the last capture's frame, held during the rec view
    this.playview_hold = false;    // S-PLAYVIEW: a card image's frame shown; attached: once without S-SCENE's live view
    this.playview_attached = false;
    this.camapp = null;            // S-CAMAPP (camapp.mjs), from the bring-up on
    this.cpu2_native = cpu2Native;
    this.cpu2 = null;              // --cpu2 native (cpu2.mjs): CPU 2 on the machine's second core, from the bring-up on
    this.cpu3_native = cpu3Native;
    this.cpu3 = null;              // --cpu3 native (cpu3.mjs): CPU 3 on a third core, from the bring-up on
    this.c3d_native = c3d === 'model';
    this.c3d = null;               // --c3d model (c3dnative.mjs): the C3D driver's tasks, from the bring-up on
    this.cpu1_native = cpu1Native;
    this.af = af === 'native' ? new AfNative(this) : null;   // --af native (afnative.mjs)
    this.cpu1 = null;              // --cpu1 native (cpu1.mjs): CPU 1 on a further core, from the bring-up on
    // the session's sound for the host (audio.mjs): only where the host plays it (env.onAudio, the players' pages)
    this.audio = typeof env.onAudio === 'function' ? new AudioOut() : null;
    this.sleep = null;             // the camera's own sleep (sleep.mjs) with opts.sleep on
    this.own_off = null;           // the application's own power-off (own_off_watch), once it has called shutDown
    this.fwupdate = null;          // the firmware update from the card (fwupdate.mjs): E143, E146 and E147, control camapp 3
    this.acc = null;               // the accelerometer (acc.mjs) on a body that runs it (models.mjs acc_native)
    this.storage = null;           // the card and the file system (storage.mjs) on a body that runs them (models.mjs card_fs)
    this.resnand = null;           // H-RESINIT, S-RESNAND (resnand.mjs) on a body that gives res_nand, with the host's NAND
    this.nand_ctl = null;          // S-NANDCTL (nandctl.mjs, opt-in): the NAND access natively down to the controller
    this.ioexp = null;             // S-IOEXP and the power manager (power.mjs) on a body that gives power_native (IO
                                   // expanders: on a body whose power-off has them)
    this.ioexp_irq = null;         // H-IOEXPIRQ (ioexp_task off): the body expander's IRQ 320 callback registered (E143, E146)
    this.ioexp_task = null;        // H-IOEXPTASK (E143, E146): the body expander's init and task natively, its chip on
                                   // PER_SIO's channel 10 (ioexpchip.mjs, S-IOEXPCHIP behind S-SIOIIC)
    this.ioexp_pbh = null;         // H-IOEXPPBH (with H-IOEXPTASK): the PBH expander's init and task natively, no holder
    this.ioexp_keys_group = null;  // the UI_IN group the body expander's FIFO carries (S-IOEXP's body keys), and
    this.ioexp_sent = null;        // the chip's last state of its keys (ioexp_push)
    this.power_manager = null;
    // the lens on the mount natively (lens.mjs), the default on a body that gives it (models.mjs lens_native) and runs
    // the card's file system, whose NAND access the lens data cache shares (S-LENSNAND); its lock pin switch released
    // in the idle image before the groups are pushed (its entry of the body's UI_IN tables, CONTROLS). Elsewhere, and
    // with the lens option 'stand-in', S-LENS (camapp.mjs). Either is the lens of the lens model option (lenses.mjs),
    // or the 12-40 without one
    this.lens_asked = LENS_MOUNT ? this.lens_model_option() : null;
    this.lens_model = this.lens_asked ?? lensOf();
    // (the lens as S-SCENE keeps it, scene.mjs mountLens, for the page before any scene: its status's lens_mount; null
    // without the option, S-SCENE's focal length and aperture then free; a body without a mount, its built-in lens with
    // the zoom steps of its firmware)
    this.scene_lens = LENS_MOUNT ? this.lens_asked : BUILTIN_LENSES[MODEL] ? builtinLens(MODEL, builtinSteps(env.rom)) : null;
    this.lens_mount = SC.startScene(this.scene_lens).lens.mount ?? null;
    const native = this.lens_option() === 'native';
    const llpsw = CONTROLS.find((c) => c.uiin?.[3] === LLPSW)?.uiin ?? null;
    this.lens = MODEL_INFO.lens_native && native && this.storage_runs() ? new NativeLens(this, llpsw) : null;
    if (this.lens) this.lens.lock(this.images);
    // S-LENS locked on the mount too, on every body with a mount: the application refuses every dial turn while the lens
    // lock pin switch reads pressed (its CHECK_LLPSW_KEY_IS_NOT_PRESS, docs/hle-gaps/4.7.md 4.7.28, 4.7.55 and 4.7.57),
    // and where the lens option takes S-LENS on a body with the native lens, its driver keeps the same switch and S1
    // focuses only on its locked value (camapp.mjs LENS_LOCK, 4.4.14). The E118 family's switch is a type-2 entry,
    // released in every idle image. The mutant slens-unlocked keeps the switch pressed: the refusal's control
    // (test_dials.mjs, test_dialcomp.mjs)
    this.slens_locked = !this.lens && LENS_MOUNT && !!llpsw && this.opts.mutant !== 'slens-unlocked';
    if (this.slens_locked) lockLens(this.images, llpsw);
    // the second card slot (storage.mjs STORAGE.slots, a body with its facts): its card, the host's (env.card2) or
    // none; while the slot is empty its card switch is at the no-card level in the idle image, before the groups are
    // pushed (S-KEYBITS: the level the camera's switch has without a card, docs/hle-gaps/4.8.md 4.8.12)
    this.card2 = null;
    if (STORAGE?.slots && this.storage_runs()) {
      this.card2 = holderLock(env.card2, env.card2?.open() ?? null, SECOND);
      if (!this.card2?.present) this.card_switch(STORAGE.slots.detect.switches[SECOND], false);
    }
    // the first slot empty at the start (the card holder's out: storage.mjs): its card switch at the no-card level too,
    // as a runtime removal leaves it (card_input); a body with no HLS side has no switch for it here, and refuses
    if (env.card?.out && this.storage_runs()) {
      if (!STORAGE.hls) throw new ValueError(`a start with no card: ${MODEL} runs no HLS media side in the lab (src/fw/models.mjs card_fs.hls), so its card switch is not modelled`);
      this.card_switch(STORAGE.hls.slots[0].switch, false);
    }
    // Whether the camera application forwards the touches to the GUI itself (docs/hle-gaps/4.4.md 4.4.2, D unless
    // tagged): its event task (entry 0x5108ba1b, task 165 in the lab) takes the touch events 0x03000072..78 and posts
    // each to the GUI as index 109 with its kind (0x5108ba30), then waits for the GUI's answer 0x0400001f, the GUI's
    // forward of event 35 through the CA caller (0x51084994); it skips this while its touch inhibit mask (0x603660b4,
    // 0x5104d642) is not 0. The mask's bit 20 is set while the application's condition 30 is false (the mask table
    // 0x612c4714), which follows the lens's attach: false with S-LENS (its record and flags do not turn it on) and
    // with the native lens detached by LLPSW, true with the native lens attached (X). Where the application forwards,
    // S-TOUCHMAP does not apply: a lab post besides the application's would be a second touch
    // S-LENS locked on the mount turns the condition true as the native lens does (X, the mask's bit 20 clear on each
    // body: test_dials.mjs)
    this.app_touch = this.lens !== null || this.slens_locked;
  }
  // whether a slot's card is locked and in at the start (before the storage opens the first slot's)
  locked_at_start(drive) { return drive === SECOND ? !!(this.card2?.present && this.card2.locked) : !!this.env.card?.locked && !this.env.card.out; }
  storage_runs() { return !!STORAGE && !noStorage(this.env); }
  // H-RECWB with S-RAWTHUMB and the parameter set natively (src/lab/rec.mjs): env.rec_wb or OM_EMU_REC_WB 'on' (the
  // default since 2026-12-14, docs/hle-gaps/4.3.md 4.3.57; 'off' the opt-out, REC_PREPRO's gains then 0 and the set
  // skipped as before); 'run' also lets the image library's run go natively past the set (H-WINDOW, S-IMGPRO11,
  // S-PIPESTILL, S-IMGPRO12, S-STILLMEAS, S-STILLENC): its requests to their ends, the
  // primary's stream still the lab's (4.3.92); 'develop' is 'run' with the picture computed from the Bayer frame by the
  // stages the library set up (S-IMGDEV, src/dev/imgdev.mjs, docs/hle-gaps/4.3.md 4.3.122; E143,
  // and src/dev/imgdevold.mjs on the older bodies under camapp 3, docs/model-survey.md finding 224)
  rec_wb_option() {
    const v = envVar(this.env, 'rec_wb', 'OM_EMU_REC_WB', 'on');
    if (!['on', 'off', 'run', 'develop'].includes(v)) throw new ValueError(`the white-balance option ${show(v)}: on, off, run or develop`);
    return v;
  }
  rec_wb() { return this.rec_wb_option() !== 'off'; }
  rec_wb_run() { return ['run', 'develop'].includes(this.rec_wb_option()); }
  rec_wb_develop() { return this.rec_wb_option() === 'develop'; }
  // the lens option (env.lens, node's OM_EMU_LENS): 'native' (the default, but on a body whose native lens is an option:
  // models.mjs lens_native) or 'stand-in' (S-LENS)
  lens_option() {
    const v = envVar(this.env, 'lens', 'OM_EMU_LENS', LENS_DEFAULT);
    if (v !== 'native' && v !== 'stand-in') throw new ValueError(`the lens option ${show(v)}: native or stand-in`);
    return v;
  }
  // the lens model option (env.lens_model, node's OM_EMU_LENS_MODEL): a key of lenses.mjs, the lens S-LENS or S-LENSMCU
  // puts on the mount, or null when none is asked for; a body with a built-in lens has none to change
  lens_model_option() {
    const v = envVar(this.env, 'lens_model', 'OM_EMU_LENS_MODEL') || null;
    try { return v === null ? null : lensOf(v); } catch (e) { throw new ValueError(e.message); }
  }
  close() {
    if (this.storage) { const st = this.storage; this.storage = null; st.close(); }
    super.close();
  }
  // Steps are renumbered with a counter that trim() does not cut.
  begin(tag) {
    const i = tag.indexOf('-');
    if (i >= 0 && /^[0-9]+$/.test(tag.slice(0, i))) tag = `${String(this.step_no).padStart(2, '0')}-${tag.slice(i + 1)}`;
    super.begin(tag);
  }
  end(token, kind, indices, hooks, extra = null) {
    const asleep = this.sleeping();                                         // H-SUSPEND: nothing of the lab's runs then
    if (!asleep) this.zoom_tick();                                          // S-ZOOMDRV
    const out0 = this.outputs_followed;
    if (!asleep && this.camapp !== null && this.camapp.started) this.camapp.tick();   // S-MODACK replies, a due END_RECVIEW
    const no_rest = this.rest_off || this.sleep_over() || this.sleeping();
    const vrest = no_rest ? null : this.vsync_rest(`step ${token}`);                                 // K-DISPVSYNC
    const rest = no_rest ? { ns: 0, slices: 0, tasks: [] } : this.yield_rest(`step ${token}`, kind === 'key');   // H-YIELDREST
    this.audio_hw?.drain();                                                 // the audio port's PCM to the host
    if (!this.sleeping()) this.follow_output();
    const rec = super.end(token, kind, indices, hooks, extra);
    if (this.outputs_followed !== out0) rec.output_followed = this.output_off() ? 'none' : this.device;
    if (rest.slices) rec.yield_rest = rest;
    if (vrest) rec.vsync_rest = vrest;
    if (this.camapp !== null) rec.camapp = this.camapp.take_log();
    rec.n = this.step_no;
    this.step_no += 1;
    const lab = this.lab;
    if (lab.dispq && lab.dispq.length) {
      rec.dispq = lab.dispq.map((d) => ({ cmd: d.cmd, words: d.words, replies: d.replies.length, ...(d.kept ? { kept: d.kept } : {}), ...(d.hdmi_line ? { hdmi_line: d.hdmi_line } : {}) }));
      this.dispq_total += lab.dispq.length;
      lab.dispq.length = 0;
      lab.dispq_replies.length = 0;
    }
    this.check_sends(`step ${token}`);
    this.check_xcpu(`step ${token}`);
    if (this.cpu2 !== null) {
      const p = this.cpu2.problem();
      if (p) throw new PlayError(`after step ${token}: ${p}`);
      const log = this.cpu2.take_log();
      if (log.length) rec.cpu2 = log;
    }
    if (this.cpu3 !== null) {
      const p = this.cpu3.problem();
      if (p) throw new PlayError(`after step ${token}: ${p}`);
      const log = this.cpu3.take_log();
      if (log.length) rec.cpu3 = log;
    }
    if (this.cpu1 !== null) {
      const p = this.cpu1.problem();
      if (p) throw new PlayError(`after step ${token}: ${p}`);
      const log = this.cpu1.take_log();
      if (log.length) rec.cpu1 = log;
    }
    return rec;
  }
  check_xcpu(w) {
    const p = typeof this.lab.xcpu_problems === 'function' ? this.lab.xcpu_problems() : null;
    if (p) throw new PlayError(`after ${w}: ${p}`);
  }
  check_sends(w) {
    const lab = this.lab;
    if (lab.tsnd_pending === undefined || lab.tsnd_pending === null) return;
    const blocked = lab.blocked_sends();
    if (blocked.length) {
      throw new PlayError(`after ${w}: tsnd_dtq with timeout -1 waits on a full queue: ` +
        blocked.map(([q, ra, st, task]) => `queue ${q} from ${ra} in task ${task} (since step ${st})${lab.queue_note?.(q) ?? ''}`).join('; ') + `; tasks ${show(lab.task_states())}`);
    }
  }
  // ---- bring-up
  // The us clock from the reset: on lab time (A-USLAB, the timer's default), or with --us-clock reads one count per CPU
  // read (H-USCOUNT, a comparison choice)
  lab_created(lab) {
    if (this.env.image_requests) watchRequests(lab, this.env.image_requests);      // --image-requests (imgwatch.mjs)
    if (this.loader) lab.native_loader = () => this.loader.run();
    const us = this.opts.us_clock ?? 'lab';
    if (!['lab', 'reads'].includes(us)) throw new ValueError(`us_clock ${show(us)}: lab or reads`);
    if (us === 'reads') lab.sim.write(IRQ.TIMER_DEBUG + IRQ.T_USMODE, pack('<I', 0));
    lab.mutant = this.opts.mutant ?? null;           // (nvram-b-unread: menu.mjs nvram_load)
    if (BOARD.vsc.kind === 1) lab.on_display_message = (words) => this.hist_message(words);   // (the later kinds: no unit)
    else if (BOARD.vsc.kind === 2) lab.on_display_message = (words) => !!this.camapp?.play_native?.display_message(words);
    // H-LVSTATE (MODE_LV_STATE above; menu.mjs persist_inputs) at the normal start; the mutant lvstate-default leaves it
    const lv = this.monitor_normal && lab.mutant !== 'lvstate-default' ? lv_state_setting(this.env.rom) : null;
    lab.lv_state = lv === null ? null : [lv, 1];
    if (lab.mutant === 'no-taskpsw') lab.lt.task_psw = 0;   // H-TASKPSW off from here (test_moviedial.mjs's control)
    this.usb_idle = usbIdle(this.opts, this.env);    // USB_IDLE: the sub-CPU's PC13 at the start (menu.mjs store_init)
    lab.scan_idle = { ...SCAN_IDLE, PC13: USB_IDLE[this.usb_idle] };
    this.battery = new Battery(envVar(this.env, 'battery', 'OM_BATTERY', null));   // S-BATTERY
    lab.battery = this.battery.percent;
    this.pack_temp = new Temperature(this.opts.pack_temp ?? REST_C, () => pairsOf(lab.image));   // S-PACKTEMP
    this.heat = this.opts.heat === undefined ? null : new Heat(this, this.opts.heat);   // H-CCDTEMP (heat.mjs)
    lab.pack_kelvin = () => Math.round(10 * this.pack_temp.degrees(lab.lab_time())) + 2732;   // ... as the pack's record has it (scpudev.mjs)
    // H-TPINIT before the start's display open (PlayLab.kernel_display) where the driver waits for the INT
    lab.touch_init_early = this.touch_on && (fact('touch_int', null) ?? null) !== null;
  }
  enter() {
    super.enter();
    try { this.play_bring_up(); } catch (e) { this.close(); throw e; }
    return this;
  }
  play_bring_up() {
    const lab = this.lab, o = this.opts;
    lab.play_init(o);
    this.scpu_port = scpuPortOf(lab.image, o.mutant === 'no-scpuport');
    if (o.sleep === 'on' && !MODEL_INFO.sleeps) this.sleep = new CameraSleep(this);   // (E144, E148: camapp.mjs standby)
    // H-YIELDREST's record: each native task's dly_tsk(0) (the kernel's SVC, K.SVC.dly_tsk; OlyTaSS passes its ms there,
    // D 0x5002c6e5), by task, at the lab time of the call
    const yieldMark = () => { const t = lab._tsnd_task() & 0xFFF; if (t !== (lab.lt.tid & 0xFFF)) this.yields.set(t, lab.lab_time()); };
    if (lab.hooks.has(runtime(K.SVC.dly_tsk))) lab.wrap(K.SVC.dly_tsk, (prev) => (h, r) => { if ((r.d0 | 0) === 0) yieldMark(); return prev(h, r); });
    else lab.observe(K.SVC.dly_tsk, (l, r) => { if ((r.d0 | 0) === 0) yieldMark(); }, 'obs-yield');
    this.begin('play-bring-up');
    const ad = o.mutant !== 'no-adinit' ? adInit() : null;
    // H-DPCINIT here, and with the native lens too where H-ADINIT runs or the body has PER_SIO devices or an eye sensor
    // that its driver polls over PER_SIO (EyePoll; their bring-up comes before the lens's): a request's completion is a
    // deferred call
    if ((!this.lens || ad || MODEL_INFO.sio_devices || eyePollFact(lab.image)) && lab.sim.m.devices.dpc) this.dpc_bring_up();
    if (ad) this.ad_bring_up(ad);                     // H-ADINIT, before UI_IN's module init as in the boot
    // (E129 and E132, whose one device the start itself reaches, set the map with their bus: sio_bring_up)
    if ((!MODEL_INFO.sio_devices || FACTS[MODEL]?.port_expander) && o.mutant !== 'no-siomap') this.sio_map_bring_up();
    const tid = [];
    for (const [t, [e]] of lab.nk.tasks()) if (e === UI_IN) tid.push(t);
    if (tid.length !== 1) throw new PlayError(`UI_IN: static tasks with entry ${h8(UI_IN)}: ${show(tid)}`);
    this.uiin_tid = tid[0];
    const [wp, rp, start] = UI_IN_RING;
    if (lab.sim.u32(wp) || lab.sim.u32(rp)) throw new PlayError(`UI_IN ring pointers already set: ${h8(lab.sim.u32(wp))} ${h8(lab.sim.u32(rp))}`);
    const native = uiinInit() !== null && o.mutant !== 'no-uiininit';
    // S-USBCABLE's start with no cable (usb_start 'out'): the sub-CPU's PC13 high before UI_IN's module init, whose
    // port scan (0x88) then reads it, so group 4's image and old state hold 0x0400 at state 1 and nothing is decoded
    // (X, E143: docs/hle-gaps/4.10.md 4.10.2, 4.10.4); the lab's idle PC13 is low otherwise (S-SCPUDEV)
    if (o.usb_start !== undefined) {
      if (o.usb_start !== 'out') throw new ValueError(`usb_start ${show(o.usb_start)}: only 'out'`);
      if (!native || !lab.scpu_link || typeof lab.scpu_dev?.port !== 'function') throw new ValueError(`usb_start out: ${MODEL} has no sub-CPU model and UI_IN module init here (S-SCPUDEV, H-UIININIT)`);
      lab.scpu_dev.port('PC13', 1);
      this.usb_plugged = false;                     // the cable's state (usb_cable_in) follows PC13, as USB_IDLE 'out'
    }
    if (o.usb_dps) this.usb_dps_install();             // A-SHIPDPS, before the camera application exists
    // the IO expanders from here on where the power manager will start (below; H-IOEXPTASK, or S-IOEXP with ioexp_task
    // off): UI_IN's module init's key read (ioexp_keys) asks
    // the body IO expander, whose init the boot runs at stage 1_b, before UI_IN's module init at 1_l (4.6.5's table)
    if (lab.scpu_link && POWER_OFF?.ioexp) this.ioexp_bring_up();
    this.eye_bring_up();                               // H-EYESTART, the boot's 1_f
    if (native) this.uiin_init_bring_up(uiinInit());   // H-UIININIT, S-WAKEFACTOR
    else {
      lab.call(UI_IN_RING_INIT, null, null, null, 10);
      if (lab.sim.u32(wp) !== start || lab.sim.u32(rp) !== start) throw new PlayError('H-UIINRING: the ring init did not set the ring pointers');
      this.boot_key_bring_up();
    }
    if (lab.scpu_link && JS_INIT && o.mutant !== 'no-jsinit') this.joystick_bring_up(JS_INIT);   // H-JSINIT
    // H-UIINSTART: UI_IN's start stage's A/D call after the module init, before the task starts, as the boot runs it
    if (native && this.ad_init && uiinInit().start && o.mutant !== 'no-uiinstart') this.uiin_start_bring_up(uiinInit().start);
    // H-ENCINIT: the encoder init after the start stage, as the boot's step calls them (src/lab/encoder.mjs), or after
    // UI_IN's ring init on a body whose start stage the lab does not run; the Player's dial_writer keeps H-DIALSTEP's
    // writer for the dials (the control), and a body whose encoder init is of another form has it, with the reason
    this.encoder = null;
    this.encoder_refused = encoderBoard() ? null : encoderFact().refused;
    if (encoderBoard() && !o.dial_writer && (uiinInit() === null || this.uiin_start)) this.encoder_bring_up();
    lab.lt.allow.add(UI_IN);
    const [rc] = lab.nk.svc('act_tsk', { d0: this.uiin_tid });
    if (rc !== K.E_OK) throw new PlayError(`H-UIIN: act_tsk(${this.uiin_tid}) = ${rc}`);
    this.settle('H-UIIN start');
    if (lab.sim.u32(UIIN_VARIANT) !== 0) throw new PlayError(`UI_IN variant (${h8(UIIN_VARIANT)}) = ${lab.sim.u32(UIIN_VARIANT)}: CONTROLS are variant 0`);
    if (lab.sim.u32(UI_IN_SINK) !== 0) throw new PlayError(`(${h8(UI_IN_SINK)}) = 0x${lab.sim.u32(UI_IN_SINK).toString(16)}: UI_IN would post somewhere`);
    const g4 = lab.sim.read(G4_IMAGE, 2);
    if (g4set() && (g4[0] !== this.images[4][0] || g4[1] !== this.images[4][1])) {
      throw new PlayError(`UI_IN's group-4 image (${h8(G4_IMAGE)}) ${bytesHex(g4)} is not the idle image ${bytesHex(this.images[4])}`);
    }
    if (this.scpu_port) this.scpu_port_bring_up();
    for (let g = 0; g < GROUP_BYTES.length; g++) if (GROUP_LIVE[g] && !(this.scpu_port && g === SCPU_PORT_GROUP) && !this.ad_polled?.has(g)) this.push_group(g);
    if (lab.scpu_link && uiinScan() && !this.uiin_init) this.uiin_scan_bring_up();
    if (lab.scpu_link && POWER_OFF) this.power_manager_bring_up();
    this.idle_codes = lab.uiin_codes.map(([, c]) => c);
    // H-TTIMER (the option sleep on, src/lab/sleep.mjs): SC_TTIMER, boot stage 1_o, after UI_IN's start
    this.sleep?.bring_up();
    if (this.touch_on) this.touch_bring_up();
    if (o.take) this.stb_props_bring_up();               // H-STBPROP where TAKE's strobe runs (boot mark 1_H, after 1_G)
    if ((o.take || !E143_FAMILY.includes(MODEL)) && o.mutant !== 'no-stbcharge') this.stb_charge_bring_up();   // H-STBCHARGE (1_H, 2_g)
    this.takeover_bring_up();
    if (!this.loader) this.ipi_bring_up();               // (--loader native: before the loads)
    this.loader?.reach(1, 'the other cores\' tasks');     // (those of USTART2 and USTART3: src/lab/loader.mjs split)
    if (this.cpu2_native) this.cpu2_bring_up();          // --cpu2 native: core 2 from its entry to its idle loop
    if (this.cpu3_native) this.cpu3_bring_up();          // --cpu3 native: core 3 the same, after core 2
    if (this.cpu1_native) this.cpu1_bring_up();          // --cpu1 native: core 1 the same, after cores 2 and 3
    this.sleep?.suspend_bring_up();                      // H-SUSPEND (src/lab/suspend.mjs), after the other cores
    const watchdog = envVar(this.env, 'watchdog', 'OM_WATCHDOG', 'off');          // H-SYSWDT (opt-in, syswdt.mjs)
    if (!['on', 'off'].includes(watchdog)) throw new ValueError(`watchdog ${show(watchdog)}: on or off`);
    if (watchdog === 'on') { this.sys_wdt = new SysWatchdog(this); this.sys_wdt.bring_up(); }
    if (o.mutant !== 'no-aeinit') this.aeinit_bring_up();   // without it the interpolation's div fault comes back
    if (accOf() && !MODEL_INFO.field_sensors) this.acc_bring_up();   // (the TG bodies': with their sensors, below)
    // H-UIOUTSTART, before the file layer (E134) and the application (E143); on the others before the OM-1 but the TGs
    // (field_sensors) under control camapp 3 alone, whose sequence asks for the self timer's lamp (model-survey.md 215)
    // with --audio on on every body that has it: the sounds' module
    if (MODEL_INFO.ui_out || this.audio_on || (o.camapp_native_tra && !MODEL_INFO.field_sensors && FACTS[MODEL]?.serv_main && FACTS[MODEL].ui_out_start && o.mutant !== 'no-uiout')) this.ui_out_bring_up();
    if (o.mutant !== 'no-loggerinit') this.logger_bring_up();
    // H-SERVSTART, as USTART3 before FILECLBK (3_e, 3_o); the mutant no-servstart leaves it out (camapp 3's fifth shot stops)
    // (a body before the OM-1: under control camapp 3 alone, whose shots post the events; model-survey.md finding 192)
    const serv = MODEL_INFO.serv_main ?? (o.camapp_native_tra ? FACTS[MODEL]?.serv_main : undefined);
    if (serv && o.mutant !== 'no-servstart') this.serv_bring_up(serv);
    if (this.nand_ctl_wanted()) this.nand_ctl_bring_up();   // S-NANDCTL (opt-in), before the first NAND access
    if (this.storage_runs()) this.storage_bring_up();
    if (MODEL_INFO.sio_devices) { this.sio_bring_up(); this.eye_bring_up(true); }
    if (fact('power.task', null) != null) this.power_task_bring_up();     // (null or undefined: no power task)
    if (MODEL_INFO.field_sensors && o.mutant !== 'no-pressinit') this.sensors_bring_up();   // H-PRESSINIT (E129, E132, E145)
    if (this.resnand_runs() && o.mutant !== 'no-c3dsheet') this.resnand_bring_up();      // USTART_L's loader, before its lens data cache load (the control: c3dnative.mjs)
    if (this.c3d_native) { this.c3d = new C3dNative(this); this.c3d.bring_up(); }   // the boot's stage 2 starts; the application starts after
    const resnandSkipped = MODEL_INFO.res_nand && !this.resnand ? 'H-RESINIT not run: the host gives no env.nand, the resource tables stay 0' : null;
    // H-AUDSTART before the lens's start (lens.mjs: its inits, then H-LENSON and lab time until the lens is ready):
    // the boot starts AUD_MAIN in USTART3 (0x501e950b), and the lens's camera-on is TAKE_FUNC_CP's request to
    // LENS_EXEC (0x502cd9f2), which the application's start asks for (TAKE_FUNC command 0; docs/hle-gaps/4.1.md
    // 4.1.4), so the lens's state poll (every 100 ms from its start) keeps one phase against the application's start
    // with the audio hardware and without. With --cpu2 native AUD_WAKEUP's power-on list holds this bring-up 257 ms
    // of lab time (audiohw.mjs); run after the lens's start (until 2026-12-05) that moved the poll's phase against the
    // application, and on E146 and E147 the lens's zoom event 0x04060051 (S-EXPOSE's zoom, read at the next poll) fell
    // inside the start's step, which then ended past the date prompt (docs/hle-gaps/4.1.md 4.1.37)
    if (this.audio_on) { this.audio_hw = new AudioHw(this); this.audio_hw.bring_up(); }
    // H-ISINIT, H-ISTASK, S-ISMCU (opt-in; src/lab/ismcu.mjs): BC's start after the lens module init, which clears the
    // lens event callback BC's init registers (E143 0x502a5dc8, 0x5012e447), and before the lens's start, whose events
    // it takes: the boot's order (0x50024ab6, 0x50024b37)
    const isMcu = this.is_mcu_native ? () => isMcuBringUp(this) : null;
    if (this.lens) this.lens.bring_up(isMcu);
    else isMcu?.();
    // H-PWRLATER: the power manager's later inits once the deferred calls' handlers are attached (H-DPCINIT,
    // with the native lens in its bring-up just above), as the boot runs them after the lens init (power.mjs)
    const later = powerLater(o, this.env);
    if (this.power_manager && (later === 'on' || (later !== 'off' && laterReady(lab)))) this.power_manager.later = laterInits(this, this.power_manager.tid);
    if (this.power_manager?.later && (this.battery.given || o.usb === 'charger')) installBatteryChecks(this);   // H-PWRCHECK
    this.heat?.bring_up(MODULE_EVENT_PUBLISH);         // H-CCDTEMP, S-CAMTEMP
    this.end('play-bring-up', 'bring-up', [], [], { idle_codes: this.idle_codes.map(h8), ...(this.uiin_init && { uiin_init: this.uiin_init }), ...(this.uiin_start && { uiin_start: this.uiin_start }), ...(this.storage && { storage: { ...this.storage.status(), log: this.storage.take_log() } }),
      ...(this.nand_ctl && { nand_ctl: { ...this.nand_ctl.status(), log: this.nand_ctl.take_log() } }),
      ...(this.c3d && { c3d: this.c3d.status() }),
      ...(this.resnand && { resnand: { ...this.resnand.status(), log: this.resnand.take_log() } }), ...(resnandSkipped && { resnand: { skipped: resnandSkipped } }),
      ...(lab.fw_version === undefined && { fw_version: { skipped: 'S-FWVERSION not run: the host gives no env.romTail, the firmware version stays 0' } }),
      ...(this.lens && { lens: { ...this.lens.status(), log: this.lens.take_log() } }),
      ...(this.audio_hw && { audio: { ...this.audio_hw.status(), log: this.audio_hw.take_log() } }) });
    // S-CAMAPP: the application starts, creates the GUI (H-GUIBYAPP) and takes it to its screen, on the EVF for an EVF
    // start (S-OUTDISP: its own 131 with lOutput 7); start 'menu' then presses MENU
    this.begin(`${String(this.steps.length).padStart(2, '0')}-S-CAMAPP start`);
    this.camapp = new CamApp(this);
    this.loader?.begin(2);                             // H-LOADHOLD: sections 8 to 10 load beside USTART4's steps
    this.camapp.start();
    this.own_off_watch();                            // H-POWER: the application's own power-off
    this.fwupdate = FirmwareUpdate.of(this);         // H-FWUPSTART (fwupdate.mjs), once an update file is looked at
    this.sleep?.install(MODULE_EVENT_PUBLISH);       // H-SLEEP
    lab.gui_adopt();                                 // H-GUIBYAPP
    const chain = this.chain_rest('S-CAMAPP start');   // H-CHAINREST: the start's sleeps
    if (chain.slices) this.camapp.expose();            // S-EXPOSE: the plan on the screen the start reached
    this.end('S-CAMAPP start', 'camapp', [], [], { camapp: this.camapp.status(), ...(chain.slices ? { chain_rest: chain } : {}) });
    if (this.loader) { this.cpu2.late_tasks(); this.cpu1.late_tasks(); }   // USTART5's starts, after the last wait (camapp.mjs start)
    this.start_key_bring_up();
    if (o.usb_host) this.usb_dev_bring_up();           // H-USBSTART, USTART5's 5_m and 5_n
    this.mec = new MecCount(this);                     // H-MECCOUNT: the mechanism driver's count read (mec.mjs)
    this.mec.bring_up();
    for (const id of this.held) this.key(id, 'up');    // released once the start is done (opts.held)
    this.loader?.screen();                             // --loader native: until the application has left its power-on state
    if ((o.start ?? 'shooting') === 'menu') { this.key('menu', 'down'); this.key('menu', 'up'); }
    this.cpu1?.confirm?.();                            // CPU 1 alone: in its command loop by now (cpu1.mjs Cpu1Alone)
  }
  // H-STARTKEY: USTART5's step between its marks 5_a and 5_b (E143 0x501ea096..0x501ea0a9, docs/hle-gaps/4.6.md 4.6.5), which
  // the lab's start does not run (the 5_a..5_r row of USTART5's table), natively after S-CAMAPP's start as USTART5
  // runs after CA_MAIN's: UI_IN's state of MENU (its key state read 0x5014c015(0x0089): 1 released, 0 held, X) written
  // to the camera state kind 0x2751 index 0 (the write 0x5004188b), the store's property 4519, which Monitor Adjust's
  // OK reads: 0 takes the GUI to SS_MENU_MAIN/ID_ST_HIDE_MODE (0x5123c1ed..0x5123c21a). The site is read by its
  // instructions on each body (startKeySite); a body where they are not found does not run the step
  start_key_bring_up() {
    const site = startKeySite(this.tables.v);
    this.start_key = site.why ? { skipped: site.why } : null;
    if (site.why) return;
    const lab = this.lab;
    const state = lab.call(site.key_state, { d0: site.code }, null, null, 20000).d0 & 0xFF;
    lab.call(site.write, { d0: site.kind, d1: 0, a0: 0, a1: state }, null, null, 200000);
    const back = lab.call(site.read, { d0: site.kind, d1: 0 }, null, null, 200000).d0;
    if (back !== state) throw new PlayError(`H-STARTKEY: camera state 0x${site.kind.toString(16)} reads ${back} after its write of ${state}`);
    this.start_key = { code: site.code, kind: site.kind, state };
  }
  // H-STBPROP in the boot's place (docs/hle-gaps/4.3.md 4.3.48), where the session runs TAKE's tasks (opts.take, whose
  // strobe bring-up, src/lab/take.mjs stb_bring_up, starts the strobe's tasks): the strobe module's fill of its
  // property table's pointers (fact 'take_fills' strobe.props; E143 0x501c20b0 with d0 0, 122 rows {id, size,
  // pointer} at 0x60350410), which its boot init 0x501c2238 makes at BOOT_CPU0's mark 1_H, after 1_G's touch init and
  // before 1_M starts USTART2, whose marks 2_g and 2_h start the strobe's tasks (D, docs/hle-gaps/4.6.md 4.6.4's
  // table). Without it every property read of the module's fetches the row's pointer from the property store and logs
  // 0x24000615 (0x501c2227): eight at the native route's start and seven more at a still's strobe request (X). Here,
  // before the session's tasks run, rather than at the strobe's bring-up: there its 9042 ns of lab time moved the
  // later steps and turned the mutants no-adinit's and no-uiininit's starts against the native runs' (X, E147, E146);
  // here the start's frames and times are the ones before (X). Since 2026-12-28 (docs/hle-gaps/4.7.md 4.7.74) the whole
  // boot init runs in the fill's place: the strobe's trigger unit, which its executor's own init 0x501b04cc sets up
  // (4.3.13 had that as the pin block), is a device now (src/dev/stbunit.mjs), and its IRQ 10 is attached (0x501b3a74).
  // Once per session; rec.mjs's H-TAKEFILLS then does not fill again. The init must log nothing and leave every row
  // with a pointer
  stb_props_bring_up() {
    const lab = this.lab, P = fact('take_fills', TAKE_FILLS_E143)?.strobe?.props;
    if (!P) throw new PlayError("H-STBPROP: the body's rule gives no strobe property table (fact take_fills strobe.props)");
    refuseUnmapped(P.fill, 'H-STBPROP');
    refuseUnmapped(STB_BOOT_INIT, 'H-STBPROP');
    const e0 = lab.kernel.errors.length;
    lab.call(STB_BOOT_INIT, null, null, null, 2000000);
    const logs = lab.kernel.errors.slice(e0).map(([c, , , w]) => `${h8(c)} at ${w}`);
    if (logs.length) throw new PlayError(`H-STBPROP: the strobe module's boot init ${h8(STB_BOOT_INIT)} logged ${logs.join(', ')}`);
    const empty = []; for (let k = 0; k < P.count; k++) if (!lab.sim.u32(P.table + 8 * k + 4)) empty.push(k);
    if (empty.length) throw new PlayError(`H-STBPROP: the fill ${h8(P.fill)} left ${empty.length} rows of the table ${h8(P.table)} without a pointer (rows ${empty.slice(0, 8).join(', ')})`);
    this.stb_props = { fill: h8(P.fill), table: h8(P.table), count: P.count };
  }
  // H-STBCHARGE in the boot's place (docs/model-survey.md finding 172, which gives the addresses; fact 'strobe_charge',
  // src/fw/facts.mjs strobeCharge), on every body but E143, E146 and E147 without TAKE's tasks (--take stand-in),
  // where nothing asks the strobe: of the strobe module's boot init (mark 1_H) the charge module's init (STB_CHARGE's
  // queue and flag, bound) and the property table's fill (as H-STBPROP's), then STB_CHARGE started as USTART2's stage
  // 2_g does. At a mode change the application sets the strobe: 256, charge off, returns at once with the charge off,
  // 257, charge on, is a synchronous request to the task's queue whose answer it waits for with no timeout, which
  // without the task held CA_MAIN and with it every later input (X: the mutant no-stbcharge). The boot init's other
  // calls are not run (the trigger unit's set-up, whose writes the lab stub refuses, X on E140). On E143, E146 and E147
  // (since 2026-12-26, docs/hle-gaps/4.7.md 4.7.66) H-STBPROP has run the whole boot init just before (0x501c2238), the
  // charge init and the fill in it, and only the task starts here; there the first 257 comes with a flash on the shoe
  // whose charge the camera controls (S-SHOEFLASH), and the task then asks STB_EXTERNAL (0x501b008a)
  stb_charge_bring_up() {
    const lab = this.lab, S = fact('strobe_charge', STROBE_CHARGE_E143), P = this.stb_props ? null : S.props, e0 = lab.kernel.errors.length;
    if (!this.stb_props) lab.call(S.init, null, null, null, 200000);
    if (P) lab.call(P.fill, { d0: 0 }, null, null, 2000000);
    const logs = lab.kernel.errors.slice(e0).map(([c, , , w]) => `${h8(c)} at ${w}`);
    if (logs.length) throw new PlayError(`H-STBCHARGE: the charge init ${h8(S.init)} and the property table's fill logged ${logs.join(', ')}`);
    for (let k = 0; k < (P?.count ?? 0); k++) if (!lab.sim.u32(P.table + 8 * k + 4)) throw new PlayError(`H-STBCHARGE: the fill ${h8(P.fill)} left row ${k} of the table ${h8(P.table)} without a pointer`);
    const b = lab.sim.read(S.id_word, 2), tid = b[0] | b[1] << 8, entry = lab.nk.entry(tid);
    if (!entry || lab.nk.state(tid) !== 0x10) throw new PlayError(`H-STBCHARGE: the id word ${h8(S.id_word)} names task ${tid}, not a dormant static task`);
    lab.lt.allow.add(entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== K.E_OK) throw new PlayError(`H-STBCHARGE: act_tsk(${tid}) = ${rc}`);
    this.settle('H-STBCHARGE');
    if (lab.nk.state(tid) !== 4) throw new PlayError(`H-STBCHARGE: STB_CHARGE ${tid} is ${show(lab.task_states())} after its start, not waiting`);
    this.stb_charge_tid = tid;
    // its queue: the word its init creates the queue with, `movhu (Q),d0` (E143 0x501af525, Q 0x60043270, queue 0x56),
    // which the charge requests of TAKE's tasks go to (take.mjs stb_bring_up)
    const at = S.init - 0x50000000 + 13, i = lab.image, word = (i[at + 2] | i[at + 3] << 8 | i[at + 4] << 16 | i[at + 5] << 24) >>> 0;
    if (i[at] !== 0xFC || i[at + 1] !== 0xAC) throw new PlayError(`H-STBCHARGE: ${h8(S.init + 13)} is not the charge init's load of its queue's id word`);
    const q = lab.sim.read(word, 2);
    this.stb_charge_queue = q[0] | q[1] << 8;
  }
  // H-DPCINIT (src/lab/bodystart.mjs dpcInit), at the bring-up on a board with the deferred-call triggers; with the
  // native lens the lens's bring-up runs it (src/lab/lens.mjs)
  dpc_bring_up() {
    this.dpc_init = dpcInit(this.lab, PlayError);
  }
  // H-ADINIT (above, adInit): the A/D driver's init natively, after H-DPCINIT. Checked: the converter's IRQ is the
  // board's and has no handler before; the table's words are 0 before (the BSS value; the init does not run); after it
  // the count is not 0, the table is the word +4 of the configuration record the core byte selects, every entry's
  // converter channel is below the converter's AD_MAX_CHANNELS (10) and the IRQ has a handler; a reference read's
  // (MODELS ad_reference) bytes name its channel and the table holds it. The converter's values from then on are the
  // lab's (adValue)
  ad_bring_up(f) {
    const lab = this.lab, sim = lab.sim, adc = sim.m.devices.adc;
    if (f.irq !== BOARD.adc.irq) throw new PlayError(`H-ADINIT: the A/D init ${h8(f.init)} attaches IRQ ${f.irq}, the board's converter raises ${BOARD.adc.irq}`);
    if (!this.dpc_init) throw new PlayError('H-ADINIT: the deferred calls\' handlers are not attached (H-DPCINIT): a request\'s completion would be a deferred call nothing runs');
    refuseUnmapped(f.init, 'H-ADINIT');
    if (sim.u32(f.table) || sim.read(f.count, 1)[0] || sim.u32(IRQ.HANDLER_TABLE + 4 * f.irq)) {
      throw new PlayError(`H-ADINIT: before the init, the table ${where(f.table)} = ${h8(sim.u32(f.table))}, its count ${sim.read(f.count, 1)[0]}, IRQ ${f.irq}'s handler ${h8(sim.u32(IRQ.HANDLER_TABLE + 4 * f.irq))}`);
    }
    adc.values = (k) => this.ad_value(k);
    lab.lt.idle_steps.push(() => this.ad_idle_step());
    lab.call(f.init, null, null, null, 200000);
    const n = sim.read(f.count, 1)[0], table = sim.u32(f.table), core = sim.read(BOARD.core_byte, 1)[0];
    const record = f.configs + 16 * core;
    if (!n || table !== sim.u32(record + 4) || n !== sim.read(record + 8, 1)[0] || !sim.u32(IRQ.HANDLER_TABLE + 4 * f.irq)) {
      throw new PlayError(`H-ADINIT: after ${h8(f.init)}: ${n} channels at ${h8(table)} (the record ${h8(record)} of core byte ${core}), IRQ ${f.irq}'s handler ${h8(sim.u32(IRQ.HANDLER_TABLE + 4 * f.irq))}`);
    }
    const e = sim.read(table, 3 * n), channels = Array.from({ length: n }, (_, i) => [e[3 * i], e[3 * i + 1], e[3 * i + 2]]);
    const bad = channels.filter(([, k]) => k >= AD_MAX_CHANNELS);
    if (bad.length) throw new PlayError(`H-ADINIT: channels ${show(bad)} name a converter channel the converter (src/dev/adc.mjs) does not have`);
    if (new Set(channels.map(([, k]) => k)).size !== n) throw new PlayError(`H-ADINIT: channels ${show(channels)} share a converter channel`);
    const uiin = (MODEL_INFO.uiin_init?.ad ?? []).filter(([c]) => !channels.some(([x]) => x === c));
    if (uiin.length) throw new PlayError(`H-ADINIT: UI_IN's A/D channels ${show(uiin.map(([c]) => c))} (src/fw/models.mjs uiin_init ad) are not in the table ${show(channels)}`);
    const ref = MODEL_INFO.ad_reference ?? null;
    if (ref) {
      // the reference read's bytes up to its A/D read: mov a0,a2; movhu (a2),d0; movhu d0,(abs32); mov channel,d0
      const b = sim.read(runtime(ref.read), 11);
      if (b[0] !== 0x92 || b[1] !== 0xF0 || b[2] !== 0x62 || b[3] !== 0xFC || b[4] !== 0x83 || b[9] !== 0x80 || b[10] !== ref.channel) {
        throw new PlayError(`H-ADINIT: the reference read ${h8(ref.read)} (src/fw/models.mjs ad_reference) does not begin by asking for channel ${ref.channel}: ${show([...b])}`);
      }
      if (!channels.some(([c]) => c === ref.channel)) throw new PlayError(`H-ADINIT: the reference channel ${ref.channel} is not in the table ${show(channels)}`);
    }
    this.ad_channels = new Map(channels.map(([c, k]) => [k, c]));
    this.ad_init = { init: h8(f.init), count: n, table: h8(table), channels };
  }
  // the lab task's idle point (src/lab/kernel.mjs idle_steps): while the converter converts and its IRQ is not presented,
  // lab time runs to its next event (a sample, or an earlier event of another source), as time passes for a CPU that
  // idles while the converter works
  ad_idle_step() {
    const adc = this.lab.sim.m.devices.adc;
    if (adc.next === Infinity || (adc.status && adc.ie)) return false;
    this.lab.run_to_event(adc.next);
    return 'again';
  }
  // the value of converter channel k (src/dev/adc.mjs values; H-ADINIT's list above): by the driver's channel the table
  // gives it; null where the lab has none
  ad_value(k) {
    const c = this.ad_channels?.get(k);
    if (BATTERY_CHANNELS.includes(c)) return !this.battery.volts || this.battery_now() === 0 ? 0 : BATTERY_VOLTS;   // S-BATTERY, A-BATTERY-1
    if (c === PACK_THERMISTOR) return this.pack_temp.reading(this.lab.lab_time());   // S-PACKTEMP
    if (c === GRIP_VOLTS || c === GRIP_THERMISTOR) return c === GRIP_VOLTS ? 0 : AD_FULL_SCALE - 1;
    if (c !== undefined && c === MODEL_INFO.ad_reference?.channel) return AD_REFERENCE_VALUE;   // A-ADC-6
    const u = (MODEL_INFO.uiin_init?.ad ?? []).find(([ch]) => ch === c);
    return u ? this.ad_uiin_value(u) : null;
  }
  // A-ADC-6 in use: the converter's samples of the reference channel (src/fw/models.mjs ad_reference), 0 without one
  ad_reference_samples() {
    const ref = MODEL_INFO.ad_reference?.channel, k = [...(this.ad_channels ?? [])].find(([, c]) => c === ref)?.[0];
    return k === undefined ? 0 : this.lab?.sim?.m?.devices?.adc?.samples[k] ?? 0;
  }
  // A-ADC-5: UI_IN's channel c, whose threshold table its open stored at word, read as the lab's image of group g:
  // the midpoint of the held position's interval, or of the range above the table's last bound with none held. Null
  // (no value) before the open stored the table, for a group whose entries are not one bit each from bit 0 at
  // polarity 1 (the firmware's 1 << k is then not the group's image), for a table that does not rise, and for an image
  // with more than one position
  ad_uiin_value([, word, g]) {
    const sim = this.lab.sim, t = sim.u32(word), pos = GROUP_POSITIONS[g] ?? [], img = this.images[g], n = pos.length;
    if (!t || !n || !img || pos.some(([b, bit, pol], i) => b !== i >> 3 || bit !== (i & 7) || pol !== 1)) return null;
    const bound = Array.from({ length: n + 1 }, (_, i) => sim.u32(t + 4 * i));
    if (bound.some((x, i) => i && x <= bound[i - 1]) || bound[n] >= AD_FULL_SCALE) return null;
    const held = [];
    img.forEach((x, b) => { for (let bit = 0; bit < 8; bit++) if ((x >> bit) & 1) held.push(8 * b + bit); });
    if (held.length > 1 || held.some((k) => k >= n)) return null;
    return held.length ? (bound[held[0]] + bound[held[0] + 1]) >>> 1 : (bound[n] + AD_FULL_SCALE) >>> 1;
  }
  // S-SIOIIC (src/lab/bodystart.mjs sioStart), before the power task's start configures the charger's channel
  sio_bring_up() {
    this.sio = sioStart(this.lab, !!this.sio_map);
    const expander = FACTS[MODEL]?.port_expander;
    this.port_expander = !!expander && this.sio.devices.has(PORT_EXPANDER_CHANNEL);
    this.port_expander_line = null;                 // the driver's callback on the SCPU's ports {callback, port}
    this.port_expander_starting = this.port_expander;
    if (this.port_expander) portExpanderStart(this.lab, expander, this.sio, (label) => this.settle(label));   // H-PORTEXPTASK
    this.port_expander_starting = false;
  }
  // H-SIOMAP on a body without PER_SIO devices: the channel map's setter (fact 'sio.map_init', E143 0x5005f0b2, the
  // end of PER_SIO's channel init 0x5005f03f, which the boot calls and the lab does not) run natively at the bring-up,
  // so each channel's controller index (PER_SCPU's channel 2 among them) is the board's, not a byte of low memory.
  // A body whose driver has no map (the E118 family, src/fw/facts.mjs sioDriver) has none to set. Returns the map
  // pointer, or null where there is none
  sio_map_bring_up() {
    const lab = this.lab, sim = lab.sim;
    if (!ON_LAB_MODEL && !FACTS[MODEL]?.sio && !MODEL_INFO.sio) return null;
    const f = fact('sio', SIO_E143);
    if (!f?.map_init || !f.channels) return null;
    refuseUnmapped(f.map_init, 'H-SIOMAP');
    if (A(SIO_E143.map_init) !== f.map_init) throw new PlayError(`H-SIOMAP: the port map places ${h8(SIO_E143.map_init)} at ${h8(A(SIO_E143.map_init))}, the rule read the setter at ${h8(f.map_init)}`);
    if (sim.u32(f.channels)) throw new PlayError(`H-SIOMAP: PER_SIO's channel map word ${where(f.channels)} is set before its setter runs`);
    lab.call(f.map_init, null, null, null, 20000);
    const map = sim.u32(f.channels) >>> 0;
    if (!map) throw new PlayError(`H-SIOMAP: the setter ${h8(f.map_init)} left the channel map word ${where(f.channels)} at 0`);
    this.sio_map = { word: f.channels, map };
    return map;
  }
  // H-PRESSINIT (src/lab/tgsensors.mjs): the TG bodies' pressure sensor and the chips on its bus
  sensors_bring_up() {
    this.sensors = new FieldSensors(this, this.opts.mutant);
    this.sensors.bring_up();
  }
  // H-PWRTASK (src/lab/bodystart.mjs powerTaskStart), at the bring-up on a body with the power task
  power_task_bring_up() {
    this.power_tid = powerTaskStart(this.lab, (label) => this.settle(label), PlayError);
  }
  // H-UIOUTSTART: UI_OUT, the module of the camera's lamps (MODELS ui_out: E134, E143, E146, E147; under control
  // camapp 3 every other body but the TGs too), which the boot starts (its init, then act_tsk of its static task,
  // src/fw/facts.mjs uiOutStart) and the lab, ending the init task,
  // did not: its init natively at the bring-up, then its task started and settled to its wait on its queue, which takes
  // the lamps' requests (a send without a timeout). E134's file layer asks it for the card's access lamp at each access,
  // so with nobody reading the queue it filled and the file module's task blocked in a send (X: S-RECFILE's first fopen,
  // 53 sends; docs/hle-gaps/4.8.md 4.8.7). E143's, E146's and E147's UI_OUT also plays the operation sounds: the AF beep's
  // request reaches it (S-AFLOCK, S-AFRESULT, camapp.mjs), and opens the movie's sound input (its op 4 at Movie,
  // docs/hle-gaps/4.5.md 4.5.6); its second queue, UI_OUT_EXEC, which it answers itself, leaves S-MODACK's queues
  // (camapp.mjs install). Under control camapp 3 the older bodies' sequence asks for the self timer's lamp, two requests
  // for a shot of 2 s and eight for two series of the custom one, which filled E125's queue (X; the custom timer's
  // second series stopped there). On the TGs UI_OUT is not run: E129's asks AUD_MAIN, which the lab does not run there,
  // for the timer's sound, and stops at that queue instead (X)
  ui_out_bring_up() {
    const lab = this.lab, { init, task } = fact('ui_out_start', UI_OUT_START_E143);
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === task).map(([t]) => t);
    if (ids.length !== 1 || lab.nk.state(ids[0]) !== 0x10) throw new PlayError(`H-UIOUTSTART: static tasks with entry ${h8(task)}: ${show(ids)}, not one dormant`);
    lab.call(init, null, null, null, 2000000);
    lab.lt.allow.add(task);
    const [rc] = lab.nk.svc('act_tsk', { d0: ids[0] });
    if (rc !== K.E_OK) throw new PlayError(`H-UIOUTSTART: act_tsk(${ids[0]}) = ${rc}`);
    this.settle('H-UIOUTSTART');
    if (lab.nk.state(ids[0]) !== 4) throw new PlayError(`H-UIOUTSTART: UI_OUT's task ${ids[0]} is ${show(lab.task_states())} after its start, not waiting`);
    this.ui_out_tid = ids[0];
  }
  // H-LOGGERINIT: the field sensors' log module, on a body whose API target table names its queue LOGGER_MAIN
  // (menu.mjs more_module_queues: E129, E132, E134, E145). The boot starts its task and sets its started flag; the lab
  // does neither, so each function of its interface gave 1, "yet init". E134's startShutDown takes such a function's
  // result as the number of an event to wait for, without a timeout (0: none), right before its settings' flash save
  // (X). The flag is set as the module's init sets it (src/fw/facts.mjs loggerFlag, which has the addresses) and
  // S-MODACK answers for the task, which does not run
  logger_bring_up() {
    const lab = this.lab;
    if (!MM.more_module_queues(lab.image).some(([, name]) => name === 'LOGGER_MAIN')) return;
    const flag = loggerFlag(lab.image, IMAGE_BASE);
    if (flag === null) throw new PlayError('H-LOGGERINIT: the API target table names LOGGER_MAIN, and the image has no logger_if.c');
    lab.sim.write(flag, Uint8Array.of(1));
    this.logger_flag = flag;
  }
  // H-SERVSTART: SERV_MAIN, the AF module's event service (MODELS serv_main: E143, E146, E147; the fact serv_main under
  // camapp 3: every other body; docs/hle-gaps/4.3.md 4.3.31, 4.3.42), which the boot starts after its init (USTART3,
  // "3_e") and the lab, ending the init task, did not: its init natively at the bring-up, then its task
  // started and settled to its wait on its flag. Camapp 3's components post the AF module's events to its event queue
  // at every shot (a send without a timeout); with nobody reading it the queue filled after four shots and the fifth
  // S1's send blocked its task (X). It drains the queue and writes each event to its subscribers' queues; the camera's
  // one subscriber, the adjustment module's task (USTART5's 0x5180472c), is not started in the lab, so the events go to
  // nobody (its subscription is never made, D: the only call of the command post 0x509b245e is that init's)
  serv_bring_up({ init, task }) {
    const lab = this.lab;
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === task).map(([t]) => t);
    if (ids.length !== 1 || lab.nk.state(ids[0]) !== 0x10) throw new PlayError(`H-SERVSTART: static tasks with entry ${h8(task)}: ${show(ids)}, not one dormant`);
    lab.call(init, null, null, null, 1000);
    lab.lt.allow.add(task);
    const [rc] = lab.nk.svc('act_tsk', { d0: ids[0] });
    if (rc !== K.E_OK) throw new PlayError(`H-SERVSTART: act_tsk(${ids[0]}) = ${rc}`);
    this.settle('H-SERVSTART');
    if (lab.nk.state(ids[0]) !== 4) throw new PlayError(`H-SERVSTART: SERV_MAIN's task ${ids[0]} is ${show(lab.task_states())} after its start, not waiting`);
    this.serv_tid = ids[0];
  }
  // S-BOOTKEY: UI_IN's boot key (fact 'boot.key', src/fw/facts.mjs bootState), the code of the key that started the
  // camera, which UI_IN's module init records from the sub-CPU's wake factor (its call of the recording init does not
  // run, H-UIINRING), set to the power switch's code (CONTROLS power, 0x000C): the session's camera is started by its
  // power lever or button. The camera application's wake-up judgement maps that code to API_WUI_POWER_BUTTON and
  // starts the shooting service from it (D). With the word at 0, the judgement's default is a battery insertion
  // (API_WUI_INSERT_BATTERY), and E133's start went to the boot service that creates no GUI (X); E130 and eight other
  // bodies map that default to the power button while module 9 is in state 2 (S-TAKEOVER, D). The addresses are in
  // docs/model-survey.md (E133)
  boot_key_bring_up() {
    if (MM.bootFacts().key === null) return;          // a build without UI_IN's boot key word (the E118 family's)
    const lab = this.lab, word = MM.bootFacts().key, key = BY_ID.get('power').uiin[3];
    if (lab.sim.u32(word) !== 0) throw new PlayError(`S-BOOTKEY: UI_IN's boot key ${h8(word)} is 0x${lab.sim.u32(word).toString(16)} before UI_IN's start`);
    lab.sim.write(word, pack('<I', key));
    this.boot_key = key;
  }
  // H-UIININIT and S-WAKEFACTOR (above, uiinInit): before UI_IN's start, as the boot runs the init before it starts the
  // task. Checked: the init's two stores find their words at 0 (the BSS value they store, not run), the wake factor
  // getter's bytes name the word, which is 0 before; then the ring set after the ring init, the boot key the power switch's
  // code (S-BOOTKEY's), one registration of an IRQ 320 callback, UI_IN's; one 0x88 frame, its reply not busy (H-UIINSCAN's
  // check); and the error log the A/D channel open's alone. Group 4's image is the firmware's from here on (the keys
  // held at power-on set on it); the codes UI_IN decodes at its start then come from that image and old state (X, E143:
  // the scan's 0x0400 at 0, the init's old state at 1)
  uiin_init_bring_up(f) {
    const lab = this.lab, sim = lab.sim, { stores, calls } = uiinInitCalls(lab.image, f.init), [wp, rp, start] = UI_IN_RING;
    const [code, adCall, adOpens = 1] = f.ad_errlog, scan = lab.scpu_link && uiinScan();
    // the key read (ioexp_keys) runs where the body expander answers it (its task or S-IOEXP), else it is left out as
    // before
    const ik = f.ioexp_keys && this.ioexp ? ioexpKeysRead(lab.image, f.ioexp_keys) : null;
    const left = [...f.left, ...(f.ioexp_keys && !ik ? [f.ioexp_keys] : [])];
    if (calls[0] !== UI_IN_RING_INIT || !left.every((c) => calls.includes(c)) || (f.ioexp_keys && !calls.includes(f.ioexp_keys)) || !calls.includes(adCall) || calls.includes(UIIN_PORT_SCAN) !== !!scan) {
      throw new PlayError(`H-UIININIT: UI_IN's module init ${h8(f.init)} calls ${calls.map(h8).join(' ')}: not the ring init ${h8(UI_IN_RING_INIT)} first with ${[...left, ...(ik ? [ik.init] : [])].map(h8).join(', ')}, ${h8(adCall)}${scan ? ` and the port scan ${h8(UIIN_PORT_SCAN)}` : ' and no port scan (no sub-CPU link)'}`);
    }
    if (ik && sim.u32(ik.word) !== 0) throw new PlayError(`H-UIININIT: the body expander's callback word ${h8(ik.word)} is ${h8(sim.u32(ik.word))} before UI_IN's key read`);
    if (sim.read(stores[0], 1)[0] !== 0 || sim.u32(stores[1]) !== 0) throw new PlayError(`H-UIININIT: the init's words ${h8(stores[0])} / ${h8(stores[1])} are not 0 before it`);
    // S-WAKEFACTOR
    const [word, getter] = f.wake, g = sim.read(runtime(getter), 9);
    if (g[0] !== 0xFC || g[1] !== 0xAC || unpack('<I', g.subarray(2, 6))[0] !== word || g[6] !== 0xDE || g[7] !== 0x00 || g[8] !== 0x00) {
      throw new PlayError(`S-WAKEFACTOR: ${h8(getter)} is ${bytesHex(g)}, not movhu (${h8(word)}),d0; retf`);
    }
    const w0 = unpack('<H', sim.read(word, 2))[0];
    if (w0 !== 0) throw new PlayError(`S-WAKEFACTOR: the wake factor ${h8(word)} is ${w0} before UI_IN's module init`);
    sim.write(word, pack('<H', WAKE_POWER_BUTTON));
    const { register, callback } = this.scpu_port ?? {}, regs = [];
    if (register) lab.observe(register, (l, r) => { regs.push(r.a0 >>> 0); this.scpu_callback_check(r); }, 'obs-scpu-callback');
    const keys = f.keys ? this.gio_keys_levels(f.keys, calls) : null;   // H-GIOKEYS
    const e0 = lab.kernel.errors.length, f0 = lab.scpu_dev?.frames.length ?? 0, errlog = [], run = [];
    let held = null;
    for (const fn of calls) {
      if (left.includes(fn)) continue;
      if (keys && fn === f.keys[0] && sim.u32(UIIN_VARIANT) !== 0) throw new PlayError(`H-GIOKEYS: UI_IN's variant (${h8(UIIN_VARIANT)}) is ${sim.u32(UIIN_VARIANT)} before the key init: its table is variant 0's`);
      const k0 = lab.kernel.errors.length, x0 = this.ioexp?.taken.length ?? 0, r0 = this.ioexp_task?.chip.key_reads ?? null;
      if (ik && fn === ik.init) { this.ioexp_group = ik.group; held = ioexpHeldEvents(lab.image, ik.group, this.images[ik.group]); }
      try { lab.call(fn, null, null, null, 2000000); } finally { if (ik && fn === ik.init) this.ioexp_group = undefined; }
      if (ik && fn === ik.init) this.ioexp_keys_check(ik, held, this.ioexp.taken.slice(x0), r0);
      // S-IOEXP's body keys (ioexp_irq_bring_up): the group's inputs go through the expander's FIFO from here on, the
      // chip's state the one the read answered (the keys held)
      if (ik && fn === ik.init && (this.ioexp.keys || this.ioexp_task)) { this.ioexp_keys_group = ik.group; this.ioexp_sent = this.images[ik.group].slice(); }
      if (fn === UI_IN_RING_INIT && (sim.u32(wp) !== start || sim.u32(rp) !== start)) throw new PlayError('H-UIININIT: the ring init did not set the ring pointers');
      for (const [c] of lab.kernel.errors.slice(k0)) errlog.push([c, fn]);
      run.push(fn);
    }
    this.settle('H-UIININIT');
    for (const [c] of lab.kernel.errors.slice(e0 + errlog.length)) errlog.push([c, null]);
    const key = sim.u32(MM.bootFacts().key), power = BY_ID.get('power').uiin[3];
    if (key !== power) throw new PlayError(`H-UIININIT: UI_IN's boot key ${h8(MM.bootFacts().key)} is 0x${key.toString(16)} after its init with the wake factor ${WAKE_POWER_BUTTON}, not the power switch's 0x${power.toString(16)}`);
    if (register && (regs.length !== 1 || regs[0] !== runtime(callback))) throw new PlayError(`H-UIININIT: IRQ ${BOARD.scpu.events.irq} callbacks registered ${regs.map(h8).join(' ') || 'none'}, not UI_IN's ${h8(callback)} once`);
    // with H-ADINIT the channel opens find their channels and log nothing; without it, each open's 'no channel' error
    // alone (E143 and E146 open one channel, E147 four)
    if (this.ad_init ? errlog.length : errlog.length !== adOpens || errlog.some(([c, fn]) => c !== code || fn !== adCall)) {
      throw new PlayError(`H-UIININIT: error log ${errlog.map(([c, fn]) => `${h8(c)} in ${fn === null ? 'the settle' : h8(fn)}`).join('; ') || 'none'}, not ${this.ad_init ? 'none (H-ADINIT)' : `${h8(code)} in ${h8(adCall)} ${adOpens === 1 ? 'alone' : `${adOpens} times alone`}`}`);
    }
    const frames = lab.scpu_dev?.frames.slice(f0) ?? [];
    if (scan ? frames.length !== 1 || frames[0].cmd !== '0x88' || frames[0].reply?.slice(6, 8) !== '00' : frames.length) {
      throw new PlayError(`H-UIININIT: frames to the sub-CPU ${show(frames)}, not ${scan ? 'one 0x88 answered not busy' : 'none'}`);
    }
    // the producer's group (PRODUCER_GROUP: E143's and E146's 4, E147's 6), at its own width
    const pg = PRODUCER_GROUP.group, g4 = sim.read(G4_IMAGE, GROUP_BYTES[pg]);
    this.images[pg].set(g4);
    for (const id of this.held) {
      const [gg, b, bit, , , pol] = BY_ID.get(id).uiin;
      if (gg === pg) set_bit(this.images[pg], b, bit, pol);
    }
    if (keys) this.gio_keys_check(keys);
    // H-GIOKEYS' inputs (gio_push): from the key init on, the group's GIO bits reach UI_IN through their pins; the
    // mutant no-giopress keeps S-KEYBITS' whole-image pushes of the group (the path before)
    if (keys && this.opts.mutant !== 'no-giopress') this.gio_route = { group: keys.group, old: keys.old, work: keys.work, bytes: GROUP_BYTES[keys.group], pins: keys.pins, gio: keys.gio, chip: this.ioexp_task ? this.ioexp_task.pins : [] };
    this.uiin_init = { calls: run.map(h8), left: left.map(h8), ...(ik && { ioexp_keys: { group: ik.group, old: bytesHex(sim.read(ik.old, ik.bytes)), held: held.map((e) => h4(e)), callback: h8(sim.u32(ik.word)) } }), wake: WAKE_POWER_BUTTON, key: h8(key), group4: bytesHex(g4),
      errlog: errlog.map(([c, fn]) => [h8(c), h8(fn)]), ...(scan && { scan: { reply: frames[0].reply, report: lab.scpu_dev.scanReport } }),
      ...(keys && { keys: { group: keys.group, old: keys.old_state, pins: keys.pins.map(({ bit, pin, phys, level }) => [bit, pin, phys, level]), expanders: keys.expanders, work: h8(keys.work), route: !!this.gio_route } }) };
  }
  // H-UIINSTART (src/fw/models.mjs uiin_init start; docs/hle-gaps/4.7.md 4.7.30): of UI_IN's start stage (E143
  // 0x5014bfc6, which the boot calls after the module init and before it starts the task, 0x50024b84 -> 0x5014b729),
  // its A/D call (E143 0x5014cf0a, E146 0x50150c6b, E147 0x5015822f) natively after H-UIININIT. It waits for UI_IN's
  // A/D flag (E143 (0x60043012), E147 (0x60042fbe)), which the open's completions set; writes each A/D group's old
  // state from its completion's word, 1 << position (E143 group 2's 0xa32dada4 from 0x62988784, then the mode dial's
  // index through 0x5014ca7a(2); E147 groups 2..5, the index setter 0x50157c22 for 3, 4, 5); then makes each request's
  // completion the group's poll (E143 0x5014d078 at 0x629887a0) and asks the driver again. The poll maps each sample,
  // counts a change for the record's debounce count (3) and posts the group's image (0x5014cb74) and UI_IN's flag
  // when it holds, then starts a timer (0x5005899c, the record's period 10) whose handler (E143 0x5014d173) asks
  // again: the A/D groups then come from the converter's values (A-ADC-5, the lab's image of the group) and not from
  // S-KEYBITS' pushes (ad_poll_group). Left out, the stage's other calls (E143 0x5014e51e, the group-0 old state
  // H-UIINPORT runs where the SCPU port runs; 0x5014d534, a bare retf; 0x5014bfe2, 0x5014db34: not read here).
  // Checked: the call is one of the stage's; no error logged and no code decoded; each A/D group's old state is the
  // lab's image of the group after it; the converter has been asked again (a request in flight or done). The mutant
  // no-uiinstart keeps the path before (the groups pushed by S-KEYBITS)
  uiin_start_bring_up([stage, ad]) {
    const lab = this.lab, sim = lab.sim, calls = uiinStartCalls(lab.image, stage);
    if (!calls.includes(ad)) throw new PlayError(`H-UIINSTART: UI_IN's start stage ${h8(stage)} calls ${calls.map(h8).join(' ')}, not ${h8(ad)}`);
    const groups = uiin_layout(lab.image).groups, polled = (uiinInit().ad ?? []).map(([, , g]) => g);
    const bad = polled.filter((g) => !groups[g] || groups[g].bytes !== this.images[g]?.length);
    if (!polled.length || bad.length) throw new PlayError(`H-UIINSTART: the A/D groups ${show(polled)} (uiin_init ad) are not UI_IN's groups of the lab's images' widths (${show(bad)})`);
    const old = () => polled.map((g) => bytesHex(sim.read(groups[g].old, groups[g].bytes)));
    const e0 = lab.kernel.errors.length, c0 = lab.uiin_decoded.length, adc = sim.m.devices.adc, s0 = adc.samples.reduce((a, b) => a + b, 0);
    const before = old();
    lab.call(ad, null, null, null, 2000000);
    this.settle('H-UIINSTART');
    const after = old(), want = polled.map((g) => bytesHex(this.images[g])), errs = lab.kernel.errors.slice(e0).map(([c]) => h8(c));
    const decoded = lab.uiin_decoded.slice(c0).map(([, c]) => h8(c)), sampled = adc.samples.reduce((a, b) => a + b, 0) - s0;
    if (after.join() !== want.join() || errs.length || decoded.length || !sampled) {
      throw new PlayError(`H-UIINSTART: after ${h8(ad)}: groups ${show(polled)} old states ${after.join(' ')} (before ${before.join(' ')}), the lab's images ${want.join(' ')}; error log ${show(errs)}; codes decoded ${show(decoded)}; ${sampled} samples since`);
    }
    this.ad_polled = new Set(polled);
    this.uiin_start = { stage: h8(stage), call: h8(ad), left: calls.filter((c) => c !== ad).map(h8), groups: polled, before, old: after };
  }
  // H-ENCINIT (src/lab/encoder.mjs): the encoder init by the rule's addresses (src/fw/facts.mjs encoderInit), whose
  // step calls the UI_IN start stage H-UIINSTART ran part of
  encoder_bring_up() {
    const f = encoderFact(), start = uiinInit()?.start?.[0];
    if (start !== undefined && f.start !== start) throw new PlayError(`H-ENCINIT: the boot's step ${h8(f.step)} calls ${h8(f.start)} before the encoder init, not UI_IN's start stage ${h8(start)}`);
    this.encoder = new EncoderPath(this, f);
    this.encoder.bring_up(PlayError);
  }
  // A/D-polled group g's image (H-UIINSTART): the lab's image is the converter's value for the group's channel
  // (A-ADC-5), so the change reaches UI_IN through the firmware's own poll: lab time runs in slices of AD_POLL_SLICE_NS
  // until UI_IN's old state of the group is the image, at most AD_POLL_LIMIT_NS. An image the channel cannot give (two
  // positions on one channel; key() refuses the second key of a ladder before that) is an error; returns [codes forwarded, codes decoded]
  ad_poll_group(g) {
    const lab = this.lab, sim = lab.sim, grp = uiin_layout(lab.image).groups[g], u = uiinInit().ad.find(([, , x]) => x === g);
    if (this.ad_uiin_value(u) === null) throw new PlayError(`UI_IN group ${g}: the image ${bytesHex(this.images[g])} is no position of its A/D channel ${u[0]} (one position at a time, H-UIINSTART)`);
    const n0 = lab.uiin_codes.length, d0 = lab.uiin_decoded.length, t0 = lab.lab_time(), want = bytesHex(this.images[g]);
    const at = () => bytesHex(sim.read(grp.old, grp.bytes));
    while (at() !== want) {
      if (lab.lab_time() - t0 >= AD_POLL_LIMIT_NS) throw new PlayError(`H-UIINSTART: UI_IN group ${g}'s old state ${at()} is not the image ${want} ${AD_POLL_LIMIT_NS / 1e6} ms after the change: its poll did not post it`);
      try {
        lab.lt.elapse_until(lab.lab_time() + AD_POLL_SLICE_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), (this.settle_hooks ?? N.STEP_HOOKS) + N.WAIT_HOOKS_PER_MS);
      } catch (e) {
        if (e instanceof FirmwareError) throw new N.NavError(`UI_IN group ${g}'s poll: ${e.message.slice(0, 600)}\n` + this.diagnose());
        throw e;
      }
      this.camapp?.pump();
    }
    this.ad_polls.push([g, lab.lab_time() - t0]);
    this.settle(`UI_IN group ${g} (A/D poll)`);
    this.sync_group4();
    return [lab.uiin_codes.slice(n0).map(([, c]) => c), lab.uiin_decoded.slice(d0).map(([, c]) => c)];
  }
  // H-GIOKEYS (uiinKeyPins above): before UI_IN's key init, the board's GIO key pins (src/dev/gio.mjs) at the levels of
  // the lab's idle image of the init's group (S-KEYBITS' image: the keys released, the switches at its levels), each
  // table pin of class 0 mapped to the pin the driver drives by the firmware's own map (lab.call of keys' map, on the
  // lab task's core, as the init's read and arm calls map it). The init then reads them, writes them to the group's
  // old state and arms each pin for the level it is not at. The IO expanders' pins (classes 2 and 3) are read from
  // their drivers' RAM (E143 0x5005605b, 0x50054262, D), which the lab does not set: their bits are what that RAM
  // holds (H-IOEXPTASK: what the chip's read and the PBH driver's state gave). Every class-0 pin must be one the board
  // models
  gio_keys_levels(f, calls) {
    const lab = this.lab, gio = lab.sim.m.devices.gio_keys, [read, , map] = f;
    if (!calls.includes(read)) throw new PlayError(`H-GIOKEYS: UI_IN's module init does not call its key init ${h8(read)}`);
    if (!gio || !boardKnows('gio_keys')) throw new PlayError(`H-GIOKEYS: ${MODEL}'s board gives no GIO key pins (src/fw/board.mjs gio_keys) for its key init ${h8(read)}`);
    const k = uiinKeyPins(lab.image, f, uiin_layout(lab.image).groups), img = this.images[k.group], pins = [], expanders = [];
    for (const { bit, pin } of k.keys) {
      if (pin === 0xFF) continue;
      if ((pin >>> 24) & 15) {
        // (H-IOEXPPBH: a pin of the PBH expander reads 1 with no holder, whatever the lab's idle image has: its image's bit)
        if (this.ioexp_pbh && (pin >>> 24) === PBH_CLASS) {
          const id = [...this.held].find((x) => { const u = BY_ID.get(x)?.uiin; return u?.[0] === k.group && 8 * u[1] + u[2] === bit; });
          if (id) throw new ValueError(`${BY_ID.get(id).name} held at the start: ${noHolder(pin)}`);
          set_bit(img, bit >> 3, bit & 7, 1);
        }
        expanders.push([bit, h8(pin)]);
        continue;
      }
      const phys = lab.call(map, { d0: pin }, null, null, 2000).d0 >>> 0;
      if (!gio.has(phys)) throw new PlayError(`H-GIOKEYS: key ${bit}'s pin ${pin} maps to ${phys}, which the board's GIO key pins do not model`);
      const level = (img[bit >> 3] >> (bit & 7)) & 1;
      gio.setLevel(phys, level);
      pins.push({ bit, pin, phys, level });
    }
    return { ...k, pins, expanders, gio };
  }
  // H-GIOKEYS' inputs: group g's image to UI_IN after the key init (gio_route). The bits of the group that are no GIO
  // pin (E143's and E146's bits 8..15, the IO expanders' pins, with ioexp_task off) are S-KEYBITS': where one
  // differs from UI_IN's working image the lab writes the image's bits there and pushes the working image with the
  // firmware's push 0x5014cb74 and UI_IN's flag, as the pins' callback pushes it for its own bit (uiinKeyPins), so
  // the two never disagree. Then each GIO bit whose level in the image differs from its pin's is set on the pin
  // (src/dev/gio.mjs), and lab time runs in slices of GIO_PRESS_SLICE_NS until UI_IN's working image holds every moved
  // pin's level, at most GIO_PRESS_LIMIT_NS: the armed interrupt, the GIO group handler, UI_IN's callback, its
  // debounce timer and its push run natively; the callback sets its bit there just before its push and flag
  // (0x5014d839..0x5014d876), and the step's settle then runs UI_IN, as after S-KEYBITS' push; the camera
  // application is not pumped in the wait (it is after the step, as after S-KEYBITS' push). No change, nothing;
  // returns [codes forwarded, codes decoded]. With H-IOEXPTASK the body expander's pins are moved so too, on its chip
  // (S-IOEXPCHIP set_pin: its line, IRQ 320, the task's GPIO event 0x50056f03 and the pin's deferred callback, the same
  // 0x5014d76b), and the PBH expander's bits have no pin that can move (H-IOEXPPBH): S-KEYBITS pushes none of the group
  gio_push(g) {
    const lab = this.lab, sim = lab.sim, r = this.gio_route, img = this.images[g];
    const chip = this.ioexp_task?.chip;
    const pins = [...r.pins.map((p) => ({ ...p, get: () => r.gio.getLevel(p.phys), set: (v) => r.gio.setLevel(p.phys, v) })),
      ...r.chip.map((p) => ({ ...p, phys: `expander ${p.pin}`, get: () => chip.pins.get(p.pin), set: (v) => chip.set_pin(p.pin, v) }))];
    const n0 = lab.uiin_codes.length, d0 = lab.uiin_decoded.length, gpio = new Set(pins.map((p) => p.bit));
    const bitOf = (bytes, i) => (bytes[i >> 3] >> (i & 7)) & 1;
    const work = sim.read(r.work, r.bytes), next = work.slice();
    for (const [b, bit] of uiin_layout(lab.image).groups[g].entries) {
      const i = 8 * b + bit;
      if (!gpio.has(i)) set_bit(next, b, bit, bitOf(img, i));
    }
    if (bytesHex(next) !== bytesHex(work)) {
      if (this.ioexp_pbh) throw new PlayError(`H-IOEXPPBH: UI_IN group ${g}'s image ${bytesHex(img)} moves a pin of the PBH expander (the working image ${bytesHex(work)}), which has none with no holder`);
      sim.write(r.work, next);
      this.keybits_pushes.push([g, bytesHex(next)]);
      lab.call(UI_IN_PUSH, { d0: r.bytes, d1: g, a0: r.work }, null, null, 2000);
      const fb = sim.read(UI_IN_FLAG, 2), flag = fb[0] | fb[1] << 8;
      const [rc] = lab.nk.svc('set_flg', { d0: flag, d1: 1 }, null, 200000);
      if (rc !== K.E_OK) throw new PlayError(`S-KEYBITS: set_flg(${flag}, 1) = ${rc}`);
      this.settle(`UI_IN group ${g}`);
    }
    const moved = pins.filter((p) => p.get() !== bitOf(img, p.bit));
    if (moved.length) {
      for (const p of moved) p.set(bitOf(img, p.bit));
      const t0 = lab.lab_time(), lagging = () => moved.filter((p) => bitOf(sim.read(r.work, r.bytes), p.bit) !== bitOf(img, p.bit));
      while (lagging().length) {
        if (lab.lab_time() - t0 >= GIO_PRESS_LIMIT_NS) {
          throw new PlayError(`H-GIOKEYS: UI_IN group ${g}'s working image ${bytesHex(sim.read(r.work, r.bytes))} does not hold pin${lagging().length > 1 ? 's' : ''} ${lagging().map((p) => `${p.phys} (bit ${p.bit}) at ${bitOf(img, p.bit)}`).join(', ')} ${GIO_PRESS_LIMIT_NS / 1e6} ms after the change: its callback did not push it`);
        }
        try {
          lab.lt.elapse_until(lab.lab_time() + GIO_PRESS_SLICE_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), (this.settle_hooks ?? N.STEP_HOOKS) + N.WAIT_HOOKS_PER_MS);
        } catch (e) {
          if (e instanceof FirmwareError) throw new N.NavError(`UI_IN group ${g}'s GIO pins: ${e.message.slice(0, 600)}\n` + this.diagnose());
          throw e;
        }
      }
      this.gio_presses.push([g, moved.map((p) => p.phys), lab.lab_time() - t0]);
      this.settle(`UI_IN group ${g} (GIO pins)`);
      const old = sim.read(r.old, r.bytes), late = moved.filter((p) => bitOf(old, p.bit) !== bitOf(img, p.bit));
      if (late.length) throw new PlayError(`H-GIOKEYS: UI_IN group ${g}'s old state ${bytesHex(old)} does not hold pin${late.length > 1 ? 's' : ''} ${late.map((p) => `${p.phys} (bit ${p.bit})`).join(', ')} after the settle that follows its callback's push`);
    }
    this.sync_group4();
    return [lab.uiin_codes.slice(n0).map(([, c]) => c), lab.uiin_decoded.slice(d0).map(([, c]) => c)];
  }
  // H-IOEXPPBH: an input on a pin of the PBH expander (E143's 0x2004, 0x2005, 0x2006) is refused, as no holder is there
  no_holder_check(c) {
    const e = this.ioexp_pbh && c.uiin && c.uiin[0] === this.uiin_init?.keys?.group ? this.uiin_init.keys.expanders.find(([bit]) => bit === 8 * c.uiin[1] + c.uiin[2]) : null;
    if (e && Number(e[1]) >>> 24 === PBH_CLASS) throw new ValueError(`${c.name}: not wired (${noHolder(Number(e[1]))})`);
  }
  // H-GIOKEYS' check after the init: the group's old state holds each modelled pin's level at its bit, and each pin is
  // armed (one of its bits set in its GIO group's enable word) with no interrupt pending (its status & enable bits 0:
  // armed for the level it is not at)
  gio_keys_check(k) {
    const sim = this.lab.sim, old = sim.read(k.old, Math.ceil(k.count / 8)), bad = [];
    for (const { bit, phys, level } of k.pins) {
      const i = k.gio.byPin.get(phys), got = (old[bit >> 3] >> (bit & 7)) & 1;
      if (got !== level) bad.push(`bit ${bit} (pin ${phys}) ${got} in the old state, its level ${level}`);
      if (!k.gio.pinArmed(i) || k.gio.pinPending(i)) bad.push(`pin ${phys} enable ${h8(k.gio.pinEnable(i))} status ${h8(k.gio.pinStatus(i))}`);
    }
    if (bad.length) throw new PlayError(`H-GIOKEYS: after UI_IN's key init: ${bad.join('; ')}`);
    k.old_state = bytesHex(old);
  }
  // H-UIININIT's check after UI_IN's key read (ioexpKeysRead above): one request to the body expander, the key read; the
  // group's image and old state each the init's fill with the held keys' bits at their level 0, as 0x5014da91 applies
  // each event; the expander's callback word holding the init's record pointer, the run-time copy of its callback
  // (with H-IOEXPTASK the request goes to the task, which reads the chip's keys registers: no request taken, and the
  // chip's first keys register read in the read's window, keys0 its reads before)
  ioexp_keys_check(ik, held, taken, keys0 = null) {
    const sim = this.lab.sim, want = ioexpKeysImage(ik.bytes, held), img = sim.read(ik.image, ik.bytes), old = sim.read(ik.old, ik.bytes), cb = sim.u32(ik.word) >>> 0;
    const asked = this.ioexp_task ? taken.length === 0 && this.ioexp_task.chip.key_reads > keys0 : taken.length === 1 && taken[0].expander === 'body' && taken[0].cmd === POWER_OFF_LIB.ioexp_held;
    if (!asked || bytesHex(img) !== bytesHex(want) || bytesHex(old) !== bytesHex(want) || cb !== ik.record) {
      throw new PlayError(`H-UIININIT: after UI_IN's key read ${h8(ik.init)}: expander requests ${show(taken)}${this.ioexp_task ? ` (the chip's key reads ${this.ioexp_task.chip.key_reads - keys0})` : ''}, image ${bytesHex(img)} and old state ${bytesHex(old)} (want ${bytesHex(want)}), callback word ${h8(ik.word)} = ${h8(cb)} (want ${h8(ik.record)})`);
    }
  }
  // H-SCPUIRQ: what the SCPU init (not run) does for the event word: the ports at the idle image's levels, their
  // events cleared as the init clears them (127 to the event word, 31 on the boards before the OM-1), and the init's own
  // two attaches (scpuAttaches): the event word's IRQ (320; 166 or 117 before the OM-1) to its handler and the alarm
  // channels' (321; 167 or 118) to theirs (docs/hle-gaps/4.7.md 4.7.56, docs/model-survey.md finding 204), checked as
  // H-IPIINIT's. H-UIINPORT: UI_IN's callback registered through the firmware's registration, as UI_IN's port init (not
  // run) registers it, and group 0's old state set from the port byte by the firmware's own init, which UI_IN's start
  // stage (not run) calls first: group 0 then decodes no code at bring-up. A later registration of another callback is
  // refused (none has the firmware's evidence); PER_SCPU's own callback is registered natively before, at its task's
  // start (H-SCPUSTART, src/lab/scpulink.mjs), and acts on the message port's events (docs/hle-gaps/4.7.md 4.7.2)
  scpu_port_bring_up() {
    const lab = this.lab, ev = BOARD.scpu.events, { irq: [handler, level], register, callback, old_state } = this.scpu_port;
    const g0 = uiin_layout(lab.image).groups[SCPU_PORT_GROUP];
    if (g0.bytes !== 1 || g0.bits !== ev.count) throw new PlayError(`H-UIINPORT: UI_IN's group ${SCPU_PORT_GROUP} is ${g0.bytes} bytes of ${g0.bits} bits, not the port byte's ${ev.count} bits`);
    const port = this.images[SCPU_PORT_GROUP][0];
    this.port_levels(port);
    lab.cpu_store(MM.SCPU + ev.pending, (1 << ev.count) - 1);
    const at = scpuAttaches(lab.image, handler, ev.irq, BOARD.scpu.timers.irq);
    lab.call(disasm(at.start), null, null, [0, 0], 20000, new Set([at.end]));
    for (const [irq, l, h] of [[ev.irq, level, runtime(handler)], [BOARD.scpu.timers.irq, at.level, at.handler]]) {
      const lv = lab.nk.intc.level(irq), table = lab.sim.u32(IRQ.HANDLER_TABLE + 4 * irq);
      if (lv !== 1 << l || table !== h) throw new PlayError(`H-SCPUIRQ: after the SCPU init's attaches ${where(at.start)}: IRQ ${irq}'s level register 0x${lv.toString(16)} (want level ${l}), handler ${h8(table)} (want ${h8(h)})`);
    }
    if (!this.uiin_init) {                          // (H-UIININIT: UI_IN's init registered it, its observer stays)
      lab.observe(register, (l, r2) => this.scpu_callback_check(r2), 'obs-scpu-callback');
      // a body whose model entry gives UI_IN's port init (uiin_port_init: E118) runs it, which sets the group's key
      // table for the dispatch to the codes' callbacks (the lens lock's 0x121c) and registers the callback itself
      const init = MODEL_INFO.uiin_port_init;
      if (init) lab.call(init, null, null, null, 200000); else lab.call(register, { a0: runtime(callback) }, null, null, 20000);
    }
    lab.call(old_state, null, null, null, 2000);
    const old = lab.sim.read(g0.old, 1)[0];
    if (old !== port) throw new PlayError(`H-UIINPORT: group ${SCPU_PORT_GROUP}'s old state (${h8(g0.old)}) is 0x${fx(old, 2)} after ${h8(old_state)}, not the port byte 0x${fx(port, 2)}`);
  }
  // the IRQ 320 callbacks registered (run-time addresses, in their order): the SCPU port's registration (E143
  // 0x5004ded1) stores a callback at (count, the byte at +0x3e: `movbu (C),d2`) in its table of 4 (+0x50: `mov T,a0`)
  scpu_port_callbacks() {
    const sim = this.lab.sim, at = runtime(this.scpu_port.register), u8 = (a) => sim.read(a, 1)[0];
    if (u8(at + 0x3e) !== 0xFC || u8(at + 0x3f) !== 0xAA || u8(at + 0x50) !== 0xFC || u8(at + 0x51) !== 0xDC) throw new PlayError(`the SCPU port's registration ${h8(this.scpu_port.register)}: not E143's 0x5004ded1 at +0x3e, +0x50`);
    const count = sim.u32(at + 0x40) >>> 0, table = sim.u32(at + 0x52) >>> 0, n = u8(count);
    return Array.from({ length: Math.min(n, 4) }, (_, i) => sim.u32(table + 4 * i) >>> 0);
  }
  // a registration of a callback of the event word's IRQ: only UI_IN's is modelled, and the one the body expander's driver
  // makes as H-PORTEXPTASK starts it (E144, E148): its first `btst imm8,d0` names the event of the expander's interrupt
  // line, which it takes with the port low (D), so the port must stand high; the lab's expander raises no interrupt
  scpu_callback_check(r) {
    const { callback } = this.scpu_port;
    if (this.port_expander_starting && !this.port_expander_line) {
      const b = this.lab.sim.read(r.a0 >>> 0, 0x20), i = b.findIndex((x, k) => x === 0xF8 && b[k + 1] === 0xEC), mask = i < 0 ? 0 : b[i + 2];
      if (!mask || (mask & (mask - 1)) || !(this.images[SCPU_PORT_GROUP][0] & mask)) throw new PlayError(`H-PORTEXPTASK: the driver's callback ${h8(disasm(r.a0))} on IRQ ${BOARD.scpu.events.irq}: event mask 0x${fx(mask, 2)}, the ports 0x${fx(this.images[SCPU_PORT_GROUP][0], 2)}: not one line that stands high`);
      this.port_expander_line = { callback: h8(disasm(r.a0)), port: Math.log2(mask) };
      return;
    }
    if (r.a0 !== runtime(callback)) throw new PlayError(`IRQ ${BOARD.scpu.events.irq} callback ${h8(disasm(r.a0))} registered from ${where(r.mdr)}: only UI_IN's (${h8(callback)}) is modelled`);
  }
  // H-JSINIT (E134, E139; docs/hle-gaps/4.7.md 4.7.49; D): the joystick init, which UI_IN's module init stage calls right
  // after the module init (E134 0x50108d52), then its start stage's half (0x50108d64), both natively from the lab task
  // before UI_IN's task starts, each with a settle. The init sets the decoder's code table word and sends the sub-CPU
  // the read 0xa1 (S-SCPUDEV answers); its completion sets the flag the start stage waits for, which then makes each
  // selector's state of its byte. Checked: the word, one 0xa1 frame, every state 0 (at rest). The stages' other calls
  // (the module init, the encoder's) stay out, as before (H-UIINRING)
  joystick_bring_up(f) {
    const lab = this.lab, dev = lab.scpu_dev, f0 = dev.frames.length, n = f.codes.length;
    lab.call(f.init, null, null, null, 200000);
    this.settle('H-JSINIT init');
    // (E134's dial init's 0x21, sent before, may still be on its way: it is not the joystick's)
    const frames = dev.frames.slice(f0), reply = lab.sim.read(f.reply, n).slice();
    if (frames.filter((x) => x.cmd === '0x' + f.command.toString(16)).length !== 1) throw new PlayError(`H-JSINIT: after the joystick init ${h8(f.init)}: frames ${show(frames)}, not one 0x${f.command.toString(16)}`);
    lab.call(f.start, null, null, null, 200000);
    this.settle('H-JSINIT start');
    const state = lab.sim.read(f.state, n), word = lab.sim.u32(f.word);
    if (!word || state.some((x) => x !== 0)) throw new PlayError(`H-JSINIT: the code table word ${h8(f.word)} = ${h8(word)}, the reply ${bytesHex(reply)}, the states ${bytesHex(state)}: not every selector at rest`);
    this.joystick_init = { word: h8(word), reply: bytesHex(reply), codes: f.codes.map((l) => l.map(hex)) };
  }
  // H-UIINSCAN (UIIN_PORT_SCAN): the request natively from the lab task, then a settle; checked: one 0x88 frame, its
  // reply's busy byte 0, no errlog of PER_SCPU's, group 4's image (UI_IN's, through the producer) still the idle image,
  // so no code decoded
  uiin_scan_bring_up() {
    const lab = this.lab, dev = lab.scpu_dev, f0 = dev.frames.length, c0 = lab.uiin_decoded.length, e0 = lab.kernel.errors.length;
    refuseUnmapped(UIIN_PORT_SCAN, 'H-UIINSCAN');
    lab.call(UIIN_PORT_SCAN, null, null, null, 200000);
    this.settle('H-UIINSCAN');
    const frames = dev.frames.slice(f0), g4 = lab.sim.read(G4_IMAGE, 2), decoded = lab.uiin_decoded.slice(c0).map(([, c]) => c);
    const own = lab.kernel.errors.slice(e0).filter(([c]) => (c >>> 16) === 0x1900).map(([c]) => h8(c));
    if (frames.length !== 1 || frames[0].cmd !== '0x88' || frames[0].reply?.slice(6, 8) !== '00' || own.length || decoded.length
      || (g4set() && (g4[0] !== this.images[4][0] || g4[1] !== this.images[4][1]))) {
      throw new PlayError(`H-UIINSCAN: after the port scan ${h8(UIIN_PORT_SCAN)}: frames ${show(frames)}, errlog ${show(own)}, codes decoded ${show(decoded.map(hex))}, group 4 ${bytesHex(g4)} (idle ${bytesHex(this.images[4])}): not one 0x88 answered with the idle image kept`);
    }
    this.uiin_scan = { reply: frames[0].reply, report: dev.scanReport };
  }
  // S-IOEXP and H-PWRSTART (power.mjs): the IO expanders' requests answered from here on, then the power manager
  // started natively, as the boot starter would have started it
  power_manager_bring_up() {
    if (POWER_OFF.ioexp && !this.ioexp) this.ioexp_bring_up();
    this.power_manager = startPowerManager(this, POWER_OFF.pwr);
  }
  // S-IOEXP; its answer to the body expander's key read: the keys held in the group UI_IN's key read fills, while that
  // read runs (uiin_init_bring_up's ioexp_group), else none (the read refused). With H-IOEXPTASK (the default) both
  // expanders' tasks run and S-IOEXP takes no request
  ioexp_bring_up() {
    const held = () => (this.ioexp_group === undefined ? null : ioexpHeldEvents(this.lab.image, this.ioexp_group, this.images[this.ioexp_group]));
    const task = ioexpTaskOn(this.opts, this.env);
    this.ioexp = new IoExpanders(this.lab, POWER_OFF.ioexp, task ? null : held, task ? [] : ['body', 'pbh']);
    this.ioexp.install();
    if (task) this.ioexp_task_bring_up(held);
    else if (this.scpu_port && MODEL_INFO.ioexp_irq) this.ioexp_irq_bring_up();
  }
  // H-IOEXPTASK (ioexpTaskOn above; docs/hle-gaps/4.7.md 4.7.44, 4.7.60): the body expander's driver init (E143
  // 0x50055e10, boot stage 1_b) natively on the lab task in the boot's place, before UI_IN's module init as in the boot
  // (4.7.31): it creates its flags, sets up its transfer ring (0x50057cad), reads the chip's latches (0x50055eed),
  // configures the chip (0x50055f44), registers its IRQ 320 callback through the SCPU port's registration and writes
  // the pins' mask (0x50057bb4), reads the input ports into its shadow (0x50056e2e), starts PER_IOEXP (task 136 on
  // E143, act_tsk through 0x5002c546) and sends it its start message {8, the task, 0xfe}. Each register access is an
  // IIC transfer on PER_SIO's channel 10 (S-SIOIIC, src/lab/sio.mjs), whose far end is the chip's model (S-IOEXPCHIP,
  // src/lab/ioexpchip.mjs); its end is delivered at the next idle point (A-SIOIIC-1) through PER_SIO's completion,
  // the IIC layer's callbacks and the driver's deferred calls (H-DPCINIT's). Checked: the task waiting on its queue
  // after the settle, the callback registered (the SCPU port's callback list) and no errlog. Then a change of group
  // 3's keys goes to the chip's FIFO and its line (ioexp_push), and the IRQ 320 callback, its post of event 4, the
  // task's handler and its register reads all run natively
  ioexp_task_bring_up(held) {
    const lab = this.lab, sim = lab.sim, k = ioexpKeyPath(sim, MODEL_INFO.ioexp_irq, this.scpu_port.register), img = this.images[SCPU_PORT_GROUP];
    if (!(img[0] & k.mask)) throw new PlayError(`H-IOEXPTASK: the body expander's line (port mask 0x${fx(k.mask, 2)}) is low in group ${SCPU_PORT_GROUP}'s idle image 0x${fx(img[0], 2)}`);
    const dpc = lab.sim.m.devices.dpc;
    if (!dpc || !dpc.cfg.irqs.every((n) => sim.u32(IRQ.HANDLER_TABLE + 4 * n))) throw new PlayError('H-IOEXPTASK: the deferred calls\' handlers are not attached (H-DPCINIT): the driver\'s transfers start and end through deferred calls');
    if (!this.sio_map) throw new PlayError('H-IOEXPTASK: PER_SIO\'s channel map is not set (H-SIOMAP, the mutant no-siomap)');
    if (this.sio) throw new PlayError('H-IOEXPTASK: S-SIOIIC serves this body\'s own devices already');
    // the driver init (E143 0x50055e10, called by the boot's task starter at 0x50024095, 4.7.4) and PER_IOEXP's task
    // entry (0x50055d4c: rcv on the queue (0x600431be), the state machine 0x5004fe2e on 0xa32c4f94), from the body's
    // ioexp_irq (src/fw/models.mjs), the init's two calls checked against the path's addresses
    const { init, task: entry, state_desc, register_at } = MODEL_INFO.ioexp_irq;
    const callAt = (a) => { const b = sim.read(runtime(a), 3); return b[0] === 0xCD ? (a + ((b[1] | b[2] << 8) << 16 >> 16)) >>> 0 : null; };   // call rel16
    if (!init || !entry || callAt(init) !== state_desc - 0xB5 || callAt(init + 0x5A) !== register_at - 0x38) {
      throw new PlayError(`H-IOEXPTASK: the body expander's init ${h8(init)} (src/fw/models.mjs ioexp_irq): its calls ${h8(callAt(init) ?? 0)} and ${h8(callAt(init + 0x5A) ?? 0)} are not the state machine's set-up (${h8(state_desc - 0xB5)}) and the callback's registration (${h8(register_at - 0x38)})`);
    }
    // (the mutant no-ioexpline: the chip's line never reaches the SCPU's port, so no IRQ 320 runs the callback)
    const line = this.opts.mutant === 'no-ioexpline' ? () => {} : (low) => this.ioexp_line(k.mask, low);
    // UI_IN's key pins on this chip (its key init's table, class 2) at the levels of the group's idle image, before the
    // init reads the ports into the driver's shadow, where UI_IN's key init and the SD driver's card detect read them
    const keys = MODEL_INFO.uiin_init?.keys ? uiinKeyPins(lab.image, MODEL_INFO.uiin_init.keys, uiin_layout(lab.image).groups) : null;
    const pins = keys ? keys.keys.filter(({ pin }) => pin >>> 24 === BODY_CLASS).map(({ bit, pin }) => ({ bit, pin: pin & 0xFFFF })) : [];
    const chip = new BodyExpanderChip(line, () => {
      const ev = held();
      if (ev === null) throw new PlayError('H-IOEXPTASK: the body expander\'s keys registers read outside UI_IN\'s key read');
      return ev;
    }, [...pins.map(({ bit, pin }) => [pin, (this.images[keys.group][bit >> 3] >> (bit & 7)) & 1]),
      // and the slots' write-protect pins, which UI_IN's table does not have (storage.mjs protect_pins)
      ...(this.storage_runs() ? STORAGE.protect?.expander ?? [] : []).map((pin, i) => [pin, this.locked_at_start(i) ? 1 : 0])]);
    this.sio = new SioBus(lab, [{ channel: IOEXP_CHANNEL, device: chip }]);
    this.sio.bring_up(true);
    // the channel's controller index's registers, which PER_SIO's IIC configuration writes (0x5005373f -> 0x5005d798),
    // allowed in the lab stub as S-HOTSHOE's index 6 (src/lab/shoe.mjs)
    const index = this.sio.indices[IOEXP_CHANNEL], page = allowIndexPage(sim, index, (what) => new PlayError(`H-IOEXPTASK: ${what}`));
    const tid = [...lab.nk.tasks()].filter(([, [e]]) => e === entry).map(([t]) => t);
    if (tid.length !== 1 || lab.nk.state(tid[0]) !== 0x10) throw new PlayError(`H-IOEXPTASK: static tasks with entry ${h8(entry)}: ${show(tid)}, not one dormant`);
    const w = sim.read(k.task, 2), id = w[0] | w[1] << 8, cbs0 = this.scpu_port_callbacks(), e0 = lab.kernel.errors.length;
    lab.lt.allow.add(entry);
    lab.step(`H-IOEXPTASK the body expander's init ${h8(init)}`, () => lab.call(init, null, null, null, 4000000));
    this.settle('H-IOEXPTASK');
    const cbs = this.scpu_port_callbacks(), errlog = lab.kernel.errors.slice(e0).map(([c, , , at]) => `${h8(c)} from ${at}`);
    const w2 = sim.read(k.task, 2), id2 = w2[0] | w2[1] << 8;
    if (id2 !== tid[0] || lab.nk.state(tid[0]) !== 0x4 || cbs.length !== cbs0.length + 1 || cbs.at(-1) !== runtime(k.callback) || errlog.length) {
      throw new PlayError(`H-IOEXPTASK: after the init ${h8(init)}: the task word ${h8(k.task)} ${id} -> ${id2} (task ${tid[0]}), state 0x${lab.nk.state(tid[0]).toString(16)}, the SCPU port's callbacks ${cbs.map(h8)} (want ${h8(runtime(k.callback))} added), errlog ${show(errlog)}: not waiting with its callback registered`);
    }
    this.ioexp_task = { tid: tid[0], chip, pins, k, init: h8(init), entry: h8(entry), index, page: h8(page), transfers: this.sio.transfers.length, chip_status: chip.status() };
    this.ioexp_pbh_bring_up(init);
  }
  // H-IOEXPPBH (with H-IOEXPTASK; docs/hle-gaps/4.7.md 4.7.51): the PBH expander's driver init (E143 0x500540fc), which
  // the boot calls right after the body expander's, natively. It reads the holder's connection, pin 8 (0x5000297f(8),
  // which the pin map answers 0xffff on core 0: no such pin), and configures the chip only where that reads 0
  // (0x50054155..0x5005415a); then it starts PER_IOEXP_PBH (task 140 on E143) and sends it {7, ..., 0}, whose handler in
  // state 0 sets the driver's state 5, no holder (0x500545ae). In state 5 every pin of the expander reads 1
  // (0x50054292..0x5005429c) and the task ends each request without the chip. Checked: the task waiting on its
  // queue, no transfer beside channel 10's and no errlog
  ioexp_pbh_bring_up(init) {
    const lab = this.lab, sim = lab.sim, p = ruleOf(lab.image, `ioexpPbhInit ${IMAGE_BASE} ${init}`, () => ioexpPbhInit(lab.image, IMAGE_BASE, init)), w = sim.read(p.task, 2), tid = w[0] | w[1] << 8;
    const entry = new Map(lab.nk.tasks()).get(tid)?.[0], e0 = lab.kernel.errors.length, n0 = this.sio.transfers.length;
    if (entry === undefined || lab.nk.state(tid) !== 0x10) throw new PlayError(`H-IOEXPPBH: the PBH expander's task ${tid} (the id word ${h8(p.task)}) is no dormant static task`);
    lab.lt.allow.add(entry);
    lab.step(`H-IOEXPPBH the PBH expander's init ${h8(p.init)}`, () => lab.call(p.init, null, null, null, 4000000));
    this.settle('H-IOEXPPBH');
    const errlog = lab.kernel.errors.slice(e0).map(([c, , , at]) => `${h8(c)} from ${at}`);
    if (lab.nk.state(tid) !== 0x4 || errlog.length || this.sio.transfers.length !== n0) {
      throw new PlayError(`H-IOEXPPBH: after the init ${h8(p.init)}: task ${tid} state 0x${lab.nk.state(tid).toString(16)}, ${this.sio.transfers.length - n0} transfers, errlog ${show(errlog)}: not waiting with no holder`);
    }
    this.ioexp_pbh = { tid, init: h8(p.init), entry: h8(entry) };
  }
  // H-IOEXPIRQ and S-IOEXP's body keys (ioexp_task off; power.mjs ioexpKeyPath, keys_install; docs/hle-gaps/4.7.md
  // 4.7.31): the body expander's driver init (E143 0x50055e10, boot stage 1_b, not run) registers its IRQ 320 callback
  // (E143 0x50057c07) through the SCPU port's registration (0x50057bec..f2); the lab registers it so, before UI_IN's
  // module init registers UI_IN's (stage 1_l), after PER_SCPU's (its task's start), the firmware's order. The
  // expander's interrupt line is the SCPU port the callback tests (its mask: E143's port 4), active low, idle high (the
  // idle image's request lines). Then UI_IN's key read (H-UIININIT) arms the group path: a change of the group's keys
  // goes to the chip's FIFO, the line falls, IRQ 320's handler runs the callback natively, which posts the task's event
  // (S-IOEXP takes it), and the task's handler runs on the lab task (S-IOEXP's run_event): its register reads (the
  // chip's model, A-IOEXP-1) and the FIFO read, which calls UI_IN's callback with the events. The mutant no-ioexpirq
  // registers no callback but keeps the path (the group's change then stops the session: no event posted)
  ioexp_irq_bring_up() {
    const lab = this.lab, k = ioexpKeyPath(lab.sim, MODEL_INFO.ioexp_irq, this.scpu_port.register), img = this.images[SCPU_PORT_GROUP];
    if (!(img[0] & k.mask)) throw new PlayError(`H-IOEXPIRQ: the body expander's line (port mask 0x${fx(k.mask, 2)}) is low in group ${SCPU_PORT_GROUP}'s idle image 0x${fx(img[0], 2)}`);
    this.ioexp.keys_install(k, (low) => this.ioexp_line(k.mask, low));
    if (this.opts.mutant === 'no-ioexpirq') return;
    lab.call(this.scpu_port.register, { a0: runtime(k.callback) }, null, null, 20000);
    this.ioexp_irq = { callback: h8(k.callback), port: Math.log2(k.mask), event: k.event, handler: h8(k.handler), access: h8(k.access), send: h8(k.send) };
  }
  // the body expander's line: its port's level in group 0's image (the SCPU's ports, H-SCPUPORT), set through the
  // doorbell where it changes
  ioexp_line(mask, low) {
    const img = this.images[SCPU_PORT_GROUP], v = low ? img[0] & ~mask : img[0] | mask;
    if (v === img[0]) return;
    img[0] = v;
    this.port_levels(v);
  }
  // Group g's image to UI_IN through the body expander (S-IOEXP's body keys, above): each key entry whose bit differs
  // from the chip's last state goes to its FIFO as the event the firmware's FIFO read hands on (bit 7 the bit's new
  // level, bits 6..4 its byte, 3..0 its bit; the inverse of UI_IN's 0x5014da91), then the line, IRQ 320 and the task's
  // handler run; no change, nothing (no push: the firmware's image and old state are the key read's); returns [codes
  // forwarded, codes decoded]
  ioexp_push(g) {
    const lab = this.lab, img = this.images[g], sent = this.ioexp_sent, events = [];
    for (const [b, bit] of uiin_layout(lab.image).groups[g].entries) {
      const now = (img[b] >> bit) & 1;
      if (now !== ((sent[b] >> bit) & 1)) events.push((b << 4) | bit | (now << 7));
    }
    sent.set(img);
    if (!events.length) return [[], []];
    const n0 = lab.uiin_codes.length, d0 = lab.uiin_decoded.length;
    if (this.ioexp_task) {
      // H-IOEXPTASK: the chip's FIFO and line; the settle runs the callback, the task's handler and its reads natively
      const chip = this.ioexp_task.chip;
      chip.push(events);
      this.settle(`H-IOEXPTASK group ${g}: the body expander's line (IRQ 320)`);
      if (chip.fifo.length || chip.low) throw new PlayError(`H-IOEXPTASK: the body expander's FIFO still holds ${chip.fifo.map((e) => h8(e)).join(' ')} after the settle (its line ${chip.low ? 'low' : 'high'})`);
    } else {
      this.ioexp.key_events(events);
      this.settle(`S-IOEXP group ${g}: the body expander's line (IRQ 320)`);
      this.ioexp.run_event();
    }
    this.settle(`UI_IN group ${g}`);                    // (S-KEYBITS' label: the step's settle after the push)
    this.sync_group4();
    return [lab.uiin_codes.slice(n0).map(([, c]) => c), lab.uiin_decoded.slice(d0).map(([, c]) => c)];
  }
  // H-ACCINIT, S-ACCREG, S-ACCSAMPLE and H-SLOPEINIT (acc.mjs): the ACC module init and PER_SLOPE's init natively in
  // the boot's place, before the application starts, since its GUI starts PER_SLOPE for the gauge (startLevel at the
  // application's start, X); with PER_ROTATE (--rotate auto or on) also its init (H-ROTINIT); the settle runs ACC_MAIN's probe, whose
  // accesses are then checked. The TG bodies' own order and chip (null: E145, none): src/lab/tgsensors.mjs
  acc_bring_up(chip = null) {
    this.acc = makeAccelerometer(this.lab, accOf(), this.opts.mutant, rotateOn(this.opts.rotate), chip);
    this.acc.bring_up();
    this.settle('H-ACCINIT');
    const why = this.acc.probe_problem();
    if (why) throw new PlayError(`H-ACCINIT: ${why}`);
    this.acc.prime();
  }
  // H-RESINIT and S-RESNAND (resnand.mjs): the resource tables loaded natively from the NAND the host gives (env.nand:
  // the update's blocks at their load addresses; env.soundArea: an image of the sound area), on a body whose MODELS
  // entry gives res_nand. Without env.soundArea the sound area is the lab-made one where the audio hardware runs
  // (--audio auto or on: S-SOUNDRES, soundres.mjs, so the operation sounds have data to play), else erased. A host
  // without env.nand keeps the tables at 0, as the lab did before (the lens data lookup then reads nothing,
  // src/lab/lens.mjs), and the bring-up's record says so (resnand.skipped)
  resnand_runs() { return !!MODEL_INFO.res_nand && !!this.env.nand; }
  sound_image() {
    this.sound_area = this.env.soundArea ? 'host' : this.audio_on ? SOUNDRES : null;
    return this.env.soundArea ?? (this.audio_on ? labSoundArea({ load: MODEL_INFO.res_nand.sound.load }).image : null);
  }
  resnand_bring_up() {
    this.resnand = new ResNand(this, MODEL_INFO.res_nand, this.env.nand, this.sound_image());
    this.resnand.bring_up();
  }
  // S-NANDCTL's opt-in (nandctl.mjs): opts.nand_ctl, env.nand_ctl or OM_NAND_CTL 'native' (the default: off, the NAND
  // access answered by S-FSNAND, S-LENSNAND and S-RESNAND)
  nand_ctl_wanted() {
    const v = this.opts.nand_ctl ?? envVar(this.env, 'nand_ctl', 'OM_NAND_CTL');
    if (v === undefined || v === 'off') return false;
    if (v !== 'native') throw new ValueError(`nand_ctl ${show(v)}: only 'native' or 'off'`);
    // the driver nandctl.mjs reads is the E143 family's; the older bodies' is another (docs/hle-gaps/4.7.md 4.7.69)
    if (MODEL_INFO.board.family !== 'E143') throw new ValueError(`nand_ctl native: ${MODEL}'s NAND driver is not modelled (E143, E146 and E147 alone)`);
    if (!this.resnand_runs() || !this.storage_runs()) throw new ValueError(`nand_ctl native: ${MODEL} needs MODELS res_nand, the host's NAND (env.nand) and the card's file system`);
    return true;
  }
  nand_ctl_bring_up() {
    const image = this.sound_image();
    this.nand_ctl = new NandCtl(this, ResNand.source(this.env), image && { load: MODEL_INFO.res_nand.sound.load, bytes: image }, this.opts.mutant);
    this.nand_ctl.bring_up();
  }
  // H-FILEINIT, H-FILECLBK, S-SDHOST, S-SDCARD, S-FSNAND, S-ALBM and the card's insertion (storage.mjs): the file
  // system's bring-up natively in the boot's place and the card mounted by the firmware's own path, before the
  // application starts, which asks for the card's state at its start
  storage_bring_up() {
    this.storage = new Storage(this, STORAGE);
    this.storage.bring_up();
    this.storage.protect_check();                                                  // (H-IOEXPTASK's chip gave the levels)
  }
  // the SCPU interface's port levels (bit k port k), through the lab's doorbell (src/dev/scpu.mjs)
  port_levels(levels) { this.lab.cpu_store(SCPU_DOORBELL, (SET_INPUTS << 24 | levels) >>> 0); }
  takeover_bring_up() {
    const lab = this.lab;
    if (lab.b2_trace === undefined) lab.install_b2_observers();
    lab.install_brackets();
    const before = lab.b2_snapshot();
    // --take native (docs/hle-gaps/4.1.md 4.1.30, 4.1.31): kind 0's state 1 (0x50ae0004..0x50ae000c), the kind the
    // take-over itself takes from the lab's fast-start words (0xa32ddddc / 0xa32ddddd are 0: no fast-start through
    // image), so the shooting component starts CapThr and TAKE's through start runs natively (TAKE_FUNC 25, LV_START);
    // the mutant takeover-2 keeps kinds 1 and 2's state 2 there (the control)
    const state = this.native_boot_through ? MM.TAKEOVER_STATE_KIND0 : MM.TAKEOVER_STATE;
    lab.call(MM.MODULE_STATE_SET, { d0: MM.TAKEOVER_MODULE, d1: state }, null, null, 200);
    lab.takeover_log = { before, connect: null, takeover: { module: MM.TAKEOVER_MODULE, state,
      label: `S-TAKEOVER 0x50ab6299(9, ${state}) at play bring-up: the value API 70405 writes on the boot take-over path (0x501e6adb) for its kind ${state === 1 ? '0 (0x50ae0008)' : '1 and 2 (0x50ae0048)'}; no live switch writes it` } };
  }
  // S-TAKEOVEREND: the boot take-over's end, once, before the first input that moves a monitor switch, where S-TAKEOVER
  // wrote state 2 (docs/model-survey.md finding 180). While module 9 is at 2 or 3 the camera API's ChangeOutline
  // (E143 0x50abcf49) returns 0 at once for the output it has (0x50abcfd7..0x50abd032), without the Shooting module's
  // reading of the monitor switches (0x50abe5ce, called at 0x50abd10a). The application compares that reading with the
  // switches (0x5105105c) after each change and asks the GUI for the output again until they agree: with the state
  // held at 2 for good, for ever (0x9601 and 0x9b01 in turn, the event storm). Under control camapp 3 with TAKE native
  // the firmware ends the take-over itself during the start (state 0 from 0x50ca4ada, X), as this does. The mutant
  // no-takeoverend leaves the state
  takeover_end() {
    if (this.takeover_ended || this.native_boot_through || this.opts.mutant === 'no-takeoverend') return;
    this.lab.call(MM.MODULE_STATE_SET, { d0: MM.TAKEOVER_MODULE, d1: 0 }, null, null, 200);
    for (const r of MODULE9_SECOND_READS) this.lab.takeover_allowed.add(r);   // the tests for 2, then 1: the second is reached at 0
    this.takeover_ended = true;
  }
  // --cpu2 native (cpu2.mjs): H-CPU2RELEASE and core 2 from its entry to its idle loop, then beside CPU 0
  cpu2_bring_up() {
    if (this.loader) { this.cpu2.boot_tasks(); return; }
    this.cpu2_core((c) => c.boot());
  }
  cpu2_core(boot = (c) => c.boot_core()) {
    const lab = this.lab;
    // CPU 2's binds and sends index the tables by the queue id's CPU bits (the records of CPU 0's queues and CPU 2's
    // apart): with the pointers 0 its queue 0x200a's record is CPU 0's PWR_MAIN queue 0x000a's in low RAM (4.6.12)
    if (!lab.queue_bind) throw new PlayError('--cpu2 native: the queue bind tables are not set (H-QUEUEBIND, the mutant no-queuebind)');
    this.cpu2 = new Cpu2(this);
    boot(this.cpu2);
    lab.xcpu_native = true;                          // S-CPU2 lifted: the GUI's post goes to core 2
    lab.xcpu_served.add(2);
  }
  // --cpu3 native (cpu3.mjs): core 3 from its entry to its idle loop, then beside CPUs 0 and 2; DISP_FRAME starts on
  // it at the camera application's start (camapp.mjs dispframe_native)
  cpu3_bring_up() {
    this.cpu3 = new Cpu3(this);
    this.cpu3.boot();
    this.lab.xcpu_served.add(3);                     // S-CPU2 leaves bank 3 to core 3
  }
  // --cpu1 native (cpu1.mjs): core 1 from its entry to its idle loop, then beside the other cores; the CPU 1 tasks of
  // its boot stages' starts it can run (H-CPU1TASKS)
  cpu1_bring_up() {
    if (this.loader) { this.cpu1.boot_tasks(); return; }
    this.cpu1_core((c) => c.boot());
  }
  cpu1_core(boot = (c) => c.boot_core()) {
    this.cpu1 = CPU1_ALONE.includes(MODEL) ? new Cpu1Alone(this) : new Cpu1(this);
    boot(this.cpu1);
    this.lab.xcpu_served.add(1);                     // S-CPU2 leaves bank 1 to core 1
  }
  ipi_bring_up() {
    const lab = this.lab;
    const pool = lab.sim.read(IRQ.IPI_POOL, IRQ.IPI_POOL_SIZE);
    if (pool.some((b) => b)) throw new PlayError(`H-IPIINIT: the pool ${h8(IRQ.IPI_POOL)} was written before the init`);
    const r = lab.call(IRQ.IPI_INIT, null, null, null, 20000);
    const lv = lab.nk.intc.level(IRQ.IRQ_IPI);
    if (r.d0 !== 0 || lv !== 1 << 2 || lab.sim.u32(IRQ.HANDLER_TABLE + 4 * IRQ.IRQ_IPI) !== runtime(IRQ.IPI_HANDLER0)) {
      throw new PlayError(`H-IPIINIT: ${h8(IRQ.IPI_INIT)} = ${r.d0}, IRQ 324 bank-0 level 0x${lv.toString(16)}, handler ${h8(lab.sim.u32(IRQ.HANDLER_TABLE + 4 * IRQ.IRQ_IPI))}`);
    }
    lab.install_xcpu(lab.image);
  }
  aeinit_bring_up() {
    const lab = this.lab, [regions, hasTable] = aeLayout();
    for (const [a, n] of regions) if (lab.sim.read(a, n).some((b) => b)) throw new PlayError(`H-AEINIT: ${h8(a)} (${n} bytes) was written before the init`);
    const r = lab.call(AE_INIT, null, null, null, 200000);
    // an interpolation that divides by no table the init fills (facts.mjs aeInit's other form, aeRows' row form) cannot
    // divide by zero: the init runs as the boot runs it, and returns 0
    if (!hasTable) {
      if (r.d0 !== 0) throw new PlayError(`H-AEINIT: ${h8(AE_INIT)} = ${r.d0}`);
      this.aeinit = { step: null, base: null, table: null };
      return;
    }
    const table = unpack('<25H', lab.sim.read(AE_TABLE, 50));
    if (r.d0 !== 0 || table.some((b, i) => i > 0 && b <= table[i - 1])) throw new PlayError(`H-AEINIT: ${h8(AE_INIT)} = ${r.d0}, table ${h8(AE_TABLE)} ${show(table)}`);
    this.aeinit = { step: unpack('<H', lab.sim.read(AE_STEP, 2))[0], base: unpack('<h', lab.sim.read(AE_BASE, 2))[0], table: [table[0], table[table.length - 1]] };
  }
  touch_bring_up() {
    const lab = this.lab;
    this.touch_index = lab.index_for(TOUCH_MESSAGE);  // S-TOUCHMAP's index: the first whose message is the touch message
    if (this.touch_index === null) throw new PlayError(`S-TOUCHMAP: no sendEvent index for the touch message 0x${TOUCH_MESSAGE.toString(16)} in the event map`);
    const gio = lab.sim.m.devices.gio_keys, modelled = GPIO_TP.filter(([pin]) => gio?.has(pin));
    if (modelled.length && modelled.length !== GPIO_TP.length) throw new PlayError(`S-GPIO-TP: the board's GIO key pins model ${modelled.map(([p]) => p).join(', ')} of the touch driver's ${GPIO_TP.map(([p]) => p).join(', ')}`);
    // the pins' own levels, where the key init has run on them (4.7.52); else S-GPIO-TP
    this.gpio_tp_native = modelled.length > 0 && !!this.uiin_init?.keys && this.opts.mutant !== 'gpio-tp-ones';
    if (modelled.length && !this.gpio_tp_native) this.gpio_tp_reads();
    const allow = [...D.STUB_PAGES.map((p) => [p, 0x1000]), ...(this.gpio_tp_native ? [] : [[GPIO_TP_PAGE, 0x1000]])];
    const a = new Uint8Array(12 * allow.length);
    allow.forEach(([p, n], i) => a.set(pack('<III', p, n, 1), 12 * i));
    lab.sim.write(D.STUB + 0x100, a);
    // (H-IOEXPTASK's channel page, allowed before at its bring-up: again, in the first free entry)
    if (this.ioexp_task) allowIndexPage(lab.sim, this.ioexp_task.index, (what) => new PlayError(`H-IOEXPTASK: ${what}`));
    const presets = [...D.STUB_PRESETS, ...(modelled.length ? [] : GPIO_TP.map(([, addr]) => [addr, 0x10]))];
    const pr = new Uint8Array(16 * presets.length);
    presets.forEach(([ad, v], i) => pr.set(pack('<IIII', ad, v, 0, 1), 16 * i));
    lab.sim.write(D.STUB + 0x400, pr);
    this.eye_sensor?.keep?.();                         // (the polled eye sensor's pages and pin, the same)
    lab.hooks.set(runtime(D.TP_I2C_READ), [(h, r) => lab._s_tpreg(h, r), 'S-TPREG']);
    lab.observe(HFW_CALLBACK, (l, r) => lab._hfw(l, r), 'obs-hfw-touch');
    for (const [addr, [, st]] of HFW_STATUS) lab.observe(addr, lab._hfw_status(st), `obs-hfw-${st}`);
    lab.ca_touch_event = caTouchEvent(lab.image, CA_CALL);
    if (this.opts.mutant === 'cafwd-35') lab.hook(CA_CALL, (h, r) => lab._cafwd_35(h, r), 'cafwd-35');
    else lab.observe(CA_CALL, (l, r) => lab._obs_cafwd(l, r), 'obs-cafwd');
    if (!lab.touch_init_early) lab.step(H_TPINIT, () => lab.call(TOUCH_INIT, null, null, null, 20000));
    this.tp_int_check();
    const tid = unpack('<h', lab.sim.read(TOUCH_TASK_ID, 2))[0];
    lab.lt.allow.add(TOUCH_TASK);
    lab.touch_native = true;                          // the touch task takes its queue's messages itself (S-TPSEND)
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== K.E_OK) throw new PlayError(`H-TPINIT: act_tsk(${tid}) = ${rc}`);
    this.touch_tid = tid;
    this.settle('H-TPINIT touch task start');
    // H-TPSTART: the panel's open with HFW's callback and the gesture mask, from the lab task. The camera
    // application's start does both itself on every body (its touch module's end closes the panel, its action
    // starts it through HFW's touch init, which opens it with that callback, and the GUI sets the mask per screen:
    // E122 0x50b802d1, 0x50b80365, 0x5073a8a7; E143 0x5105e182, 0x5105e216, 0x50b76d47, D; X: the driver's close
    // and open in the start on the 13 bodies of the E144 and E118 families and on E143, docs/model-survey.md
    // finding 114). It is left out where H-TPINIT runs before the display open (touch_init_early, fact touch_int:
    // the E144 and E118 families), whose touch is the application's alone (X: test/test_touch.mjs on the 13 bodies
    // without it); E143's, E146's and E147's sessions keep it, which golden records on E143 (not tried without it)
    this.tp_start = !lab.touch_init_early;
    if (!this.tp_start) return;
    const r = lab.call(TP_OPEN, { a0: runtime(HFW_CALLBACK), a1: 0 }, null, null, 5000);
    if (r.d0 !== 0) throw new PlayError(`H-TPSTART: TP_OPEN ${h8(TP_OPEN)} = 0x${r.d0.toString(16)}`);
    const mask = lab.alloc(pack('<I', TP_MASK_ALL), 4);
    lab.call(TP_MASK, { a0: mask }, null, null, 5000);
    this.settle('H-TPSTART');
  }
  // A-TPINT where the board gives the touch INT's pin (tp_int) and the GIO device models it: after the touch init
  // the pin's interrupt is armed for type 1 alone with none pending (the INT high) and its group's IRQ is attached.
  // The registration's mode function takes only a free slot, so this follows H-GIOSLOTS (the sub-CPU link's start, the
  // HDMI port's, or on the E144 family its own before the touch init, kernel_display; the E118 family's GIO init runs
  // natively); where the init's registration did not take (the pin not armed: E122, docs/hle-gaps/4.4.md 4.4.7) the
  // touch flag stays S-TPINT's, and a pin armed otherwise is an error. Each run of the callback (E143's 0x501e5233,
  // TP_INT_CALLBACK) is counted (taken)
  tp_int_check() {
    const lab = this.lab, gio = lab.sim.m.devices.gio_keys;
    if (!boardKnows('tp_int') || !gio?.has(BOARD.tp_int.pin)) return;
    const { pin, irq, bits } = BOARD.tp_int, i = gio.byPin.get(pin);
    if (!gio.pinArmed(i)) return;                                 // not registered: S-TPINT
    const attached = lab.nk?.intc ? lab.nk.intc.level(irq) !== 0 && lab.sim.u32(IRQ.HANDLER_TABLE + 4 * irq) !== 0 : false;
    if (!attached || gio.pinEnable(i) !== bits[1] || gio.pinPending(i)) {
      throw new PlayError(`A-TPINT: after the touch init pin ${pin}'s IRQ ${irq} is ${attached ? '' : 'not '}attached, enable ${h8(gio.pinEnable(i))} status ${h8(gio.pinStatus(i))} (want ${h8(bits[1])} armed, none pending)`);
    }
    lab.tp_int = { gio, pin, raised: 0, released: 0, taken: 0, unread: false };
    lab.observe(TP_INT_CALLBACK, (l) => {
      // a second run with no report read since the first: the touch task enabled the pin again without reading the
      // controller (it does so while the panel is not open, (0x62a3ebbc) != 1 at 0x501e3f1a, D), and the INT, still
      // low, would interrupt again at once and for good. Whether the controller holds its INT while the driver has
      // the panel closed is not read (?): an error, not a guess
      if (l.tp_int.unread) throw new PlayError(`A-TPINT: the touch INT (pin ${pin}) taken again with no read of the controller since it was taken (the panel not open?): the controller's INT while the driver has the panel closed is not modelled`);
      l.tp_int.unread = true;
      l.tp_int.taken++;
    }, 'obs-tp-int');
  }
  // S-GPIO-TP at the touch driver's pin reads (GPIO_TP_READS): each call's bytes checked (`mov pin,d0` (80 pin), then
  // the call of the pin read), then hooked to go on after it with d0 = 1
  gpio_tp_reads() {
    const lab = this.lab;
    this.gpio_tp_answered = 0;
    for (const [at, pin] of GPIO_TP_READS) {
      const rt = runtime(at), b = lab.sim.read(rt - 2, 7);
      if (b[0] !== 0x80 || b[1] !== pin || b[2] !== 0xDD || ((rt + unpack('<i', b.subarray(3, 7))[0]) >>> 0) !== runtime(PIN_READ)) {
        throw new PlayError(`S-GPIO-TP: the touch driver's read at ${h8(at)} is ${bytesHex(b)}, not mov ${pin},d0 and a call of the pin read ${h8(PIN_READ)}`);
      }
      lab.hook(at, (h, r) => { this.gpio_tp_answered++; h.skip_call({ ...r, d0: 1 }); }, 'S-GPIO-TP');
    }
  }
  // ---- primitives
  // The producer's group (PRODUCER_GROUP) without H-G4SET (E146, E147), before the lab changes or reads its image: the
  // producer's own image, which the USB and HDMI cables' reports change natively. Pushed as it stood at H-UIININIT, the
  // group gave UI_IN a cable's old level again with every switch of the group. push_group writes the lab's change back
  // to it, so that the producer's next push keeps that
  own_group4(g) { return !!this.uiin_init && !g4set() && g === PRODUCER_GROUP.group && !this.lab.sim.gone() && this.opts.mutant !== 'producer-unread'; }
  producer_image(g) { if (this.own_group4(g)) this.images[g].set(this.lab.sim.read(G4_IMAGE, GROUP_BYTES[g])); }
  // Group g's image to UI_IN: S-KEYBITS, or for group 0 on a body with the SCPU's port path H-SCPUPORT (below), the
  // body expander's group through its FIFO (ioexp_push), the key init's group through its GIO pins (gio_push) and the
  // A/D groups through their polls (ad_poll_group); returns [codes forwarded, codes decoded].
  push_group(g) {
    if (this.sleeping()) return this.wake_push(g);
    if (this.scpu_port && g === SCPU_PORT_GROUP) return this.port_group();
    if (g === this.ioexp_keys_group) return this.ioexp_push(g);
    if (g === this.gio_route?.group) return this.gio_push(g);
    if (this.ad_polled?.has(g)) return this.ad_poll_group(g);
    const lab = this.lab;
    const n0 = lab.uiin_codes.length, d0 = lab.uiin_decoded.length;
    const data = this.images[g].slice();
    if (this.own_group4(g)) lab.sim.write(G4_IMAGE, data);
    const buf = new Uint8Array(data.length + 8);
    buf.set(data);
    const gg = this.opts.mutant !== 'wrong-group' ? g : (g + 1) % GROUP_BYTES.length;   // pushes the next group
    const addr = lab.alloc(buf, 4);
    this.keybits_pushes.push([gg, bytesHex(data)]);
    lab.call(UI_IN_PUSH, { d0: data.length, d1: gg, a0: addr }, null, null, 2000);
    const fb = lab.sim.read(UI_IN_FLAG, 2), flag = fb[0] | fb[1] << 8;
    const [rc] = lab.nk.svc('set_flg', { d0: flag, d1: 1 }, null, 200000);
    if (rc !== K.E_OK) throw new PlayError(`S-KEYBITS: set_flg(${flag}, 1) = ${rc}`);
    this.settle(`UI_IN group ${g}`);
    this.sync_group4();
    return [lab.uiin_codes.slice(n0).map(([, c]) => c), lab.uiin_decoded.slice(d0).map(([, c]) => c)];
  }
  // H-SUSPEND: group g's image while the camera sleeps, as the levels of its pins alone (the SCPU's ports, the key pins,
  // the body expander's FIFO and line). The firmware's wake loop finds the change, or does not, and all that follows is
  // its own: it wakes, restarts what it stopped, and UI_IN reads its keys. Returns as push_group
  wake_push(g) {
    const lab = this.lab, img = this.images[g], n0 = lab.uiin_codes.length, d0 = lab.uiin_decoded.length, chip = this.ioexp_task?.chip;
    if (g === SCPU_PORT_GROUP) this.port_levels(img[0]);
    else if (g === this.ioexp_keys_group) {
      const events = [];
      for (const [b, bit] of uiin_layout(lab.image).groups[g].entries) {
        const now = (img[b] >> bit) & 1;
        if (now !== ((this.ioexp_sent[b] >> bit) & 1)) events.push((b << 4) | bit | (now << 7));
      }
      this.ioexp_sent.set(img);
      if (events.length) chip.push(events);
    } else if (this.ad_polled?.has(g)) {                 // the converter's scan sees the level; awake, the polls read it
      this.wake_run(`UI_IN group ${g}, asleep`);
      return this.sleeping() ? [[], []] : this.ad_poll_group(g);
    } else for (const p of this.gio_route.pins) this.gio_route.gio.setLevel(p.phys, (img[p.bit >> 3] >> (p.bit & 7)) & 1);
    this.wake_run(`UI_IN group ${g}, asleep`);
    this.sync_group4();
    return [lab.uiin_codes.slice(n0).map(([, c]) => c), lab.uiin_decoded.slice(d0).map(([, c]) => c)];
  }
  // lab time in slices until the sleep's task waits for its next command again, WAKE_RUN_LIMIT_NS at most, with the camera
  // application's deliveries once the camera is awake; one slice where the change is no reason to wake. The wake is over
  // once the application's event tasks no longer sleep either: E143's is in a delay (its wait kind 2, dly_tsk) for some
  // 200 ms more, before it starts the display again (X; E146's and E147's are not), and an eye input in it found the
  // application making no output change, which ended the session
  wake_run(what) {
    const lab = this.lab, t0 = lab.lab_time(), u = this.sleep.suspend, over = () => lab.lab_time() - t0 > WAKE_RUN_LIMIT_NS;
    lab.step_storm = Math.max(lab.step_storm, N.STORM + Math.ceil(WAKE_RUN_LIMIT_NS / 1e6 * N.WAIT_STORM_PER_MS));
    do {
      try {
        lab.lt.elapse_until(lab.lab_time() + WAKE_RUN_SLICE_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), N.STEP_HOOKS * 4 + WAKE_RUN_SLICE_NS / 1e6 * N.WAIT_HOOKS_PER_MS);
      } catch (e) {
        if (e instanceof FirmwareError) throw new N.NavError(`${what}: ${e.message.slice(0, 600)}\n` + this.diagnose());
        throw e;
      }
      if (this.sleeping()) return;
      this.wait_tick();
      if (this.power_off_due()) return;
      if (over() && !u.waits()) throw new PlayError(`H-SUSPEND: ${what}: the camera is not awake ${WAKE_RUN_LIMIT_NS / 1e6} ms after its wake`);
    } while (!u.waits() || this.chain_sleepers().length && !over());
    this.settle(what);
  }
  // null, or why an input cannot be given while the camera sleeps (H-SUSPEND): only what reaches a pin the wake loop reads
  // is an input to it. kind: the Player's input type; c: its control, or null
  sleep_refusal(kind, c) {
    if (!this.sleeping() || kind === 'ble wake' || kind === 'dial' && this.encoder?.takes(c?.dial?.[0])) return null;
    const g = c?.uiin?.[0];
    if (g !== undefined && this.ad_polled?.has(g) && this.ad_scanned(g)) return null;
    if (g !== undefined && !this.ad_polled?.has(g) && (g === SCPU_PORT_GROUP || g === this.gio_route?.group || g === this.ioexp_keys_group)) return null;
    return `the camera sleeps (its Sleep time, --sleep on) and the lab gives it no ${c ? c.name : kind} there; a half press of the shutter, a key, a control dial or the power lever wakes it`;
  }
  // whether the converter's scan compares group g's channel with a limit its positions can pass (sense 0, E147). E143's and
  // E146's limit for the mode dial is one that no position passes: a turning dial does, which the lab does not have
  ad_scanned(g) {
    const u = uiinInit().ad.find(([, , x]) => x === g), k = [...this.ad_channels].find(([, c]) => c === u?.[0])?.[0];
    return k !== undefined && this.lab.sim.m.devices.adc.scanned(k);
  }
  // H-SCPUPORT: group 0's image as the SCPU interface's port levels; the port events raise their IRQ, which the CPU takes
  // natively at the idle point, and its handler runs UI_IN's callback, which pushes the port byte and sets UI_IN's flag
  port_group() {
    const lab = this.lab;
    const n0 = lab.uiin_codes.length, d0 = lab.uiin_decoded.length;
    this.port_levels(this.images[SCPU_PORT_GROUP][0]);
    this.settle(`UI_IN group ${SCPU_PORT_GROUP} (SCPU port)`);
    const pending = lab.sim.u32(MM.SCPU + BOARD.scpu.events.pending);
    if (pending) throw new PlayError(`H-SCPUPORT: the SCPU's events 0x${fx(pending, 2)} are still pending after the settle: IRQ ${BOARD.scpu.events.irq} was not taken`);
    return [lab.uiin_codes.slice(n0).map(([, c]) => c), lab.uiin_decoded.slice(d0).map(([, c]) => c)];
  }
  sync_group4() {
    if (this.opts.mutant === 'no-g4set' || !g4set()) return;
    const img = this.lab.sim.read(G4_IMAGE, 2);
    this.images[4].set(img);
    for (const c of CONTROLS) {
      if (c.uiin && c.uiin[0] === 4 && c.uiin[4] === 2) {
        const [, b, bit, , , pol] = c.uiin;
        if (((img[b] >> bit) & 1) === pol) this.pressed.add(c.id); else this.pressed.delete(c.id);
      }
    }
  }
  // [null, EV name] of a code UI_IN passes on: the camera application maps its codes itself (S-KEYMAP is gone).
  keymap(code) { return [null, this.tables.ev_name(code)]; }
  gate_open() { return this.lab.sim.u32(B7_GATE) === 0; }
  // the camera application's monitor position (MONITOR_POSITION above), null on a body with no monitor switch
  // and on a killed lab (whose reads raise: the Player's stand-ins ask outside status()'s guard)
  monitor_position() { return monitorNormalStart() && !this.lab.sim.gone() ? this.lab.sim.u32(MONITOR_POSITION) & 15 : null; }
  // whether the application takes the EVF at the monitor's position now (S-OUTDISP, src/lab/camapp.mjs): at a normal
  // start, not rotated and, on a body whose monitor tilts, not lifted (evfRefused's positions, src/fw/facts.mjs)
  monitor_takes_evf() {
    if (!this.monitor_normal) return false;
    const state = (code) => { const at = MONITOR_PINS.get(code); return at ? (((this.images[at[0]][at[1]] >> at[2]) & 1) === at[3] ? 0 : 1) : 1; };
    return state(0x2401) === 1 && (MONITOR_NORMAL[1] === 0 || state(0x2402) === 1);
  }
  // ---- inputs (each one step)
  key(cid, action) {
    cid = controlId(cid);
    const c = BY_ID.get(cid);
    if (c === undefined) throw new KeyError(show(cid));
    if (!['down', 'up', 'long'].includes(action)) throw new ValueError(`key ${cid}: action ${show(action)} (down, up, long)`);
    if (c.status === 'not-wired') throw new PlayError(`${c.name}: not wired (${c.reason})`);
    this.no_holder_check(c);
    // two keys of one A/D ladder (E147's arrows, INFO, PLAY, MENU, 0x0084): the voltage they give together is not read
    if (action === 'down' && !this.pressed.has(cid) && c.uiin && this.ad_polled?.has(c.uiin[0])) {
      const other = [...this.pressed].find((id) => BY_ID.get(id).uiin?.[0] === c.uiin[0]);
      if (other !== undefined) throw new ValueError(`key ${cid}: ${other} is held, and both are on one A/D channel of UI_IN (group ${c.uiin[0]}), which gives one key at a time (H-UIINSTART): let it go first`);
    }
    this.begin(`${String(this.steps.length).padStart(2, '0')}-key ${cid} ${action}`);
    this.camapp?.sleeper?.wake(`key ${cid} ${action}`);
    this.camapp?.multi_key(cid, action);
    const pressed0 = new Set(this.pressed);
    const shooting0 = this.camapp !== null && this.camapp.shooting;   // S-RELSEQ: the shooting service at the press
    let codes = [], decoded = [];
    const posted = [], mapped = [];
    if (action === 'long') {
      throw new ValueError(`key ${cid}: long: hold the key (down, then up later); the camera application decides a long press`);
    } else if (['key', 'shutter', 'fwkey'].includes(c.kind)) {
      const seq = cid === 's1' || cid === 's2' ? this.shutter_seq(cid, action) : [[cid, action]];
      for (const [kid, act] of seq) {
        const k = BY_ID.get(kid);
        const [g, b, bit, code, , pol] = k.uiin;
        if ((act === 'down') === this.pressed.has(kid)) continue;          // already in that state
        let got, dec;
        if (g === 4 && g4set() && this.opts.mutant !== 'no-g4set') [got, dec] = this.g4_set(code, act === 'down' ? 0 : 1);   // H-G4SET (no-g4set: off)
        else {
          this.producer_image(g);
          set_bit(this.images[g], b, bit, act === 'down' ? pol : 1 - pol);
          if (act === 'down') this.pressed.add(kid); else this.pressed.delete(kid);
          [got, dec] = this.push_group(g);
        }
        codes = codes.concat(got);
        decoded = decoded.concat(dec);
        for (const code_ of got) {
          const [idx] = this.keymap(code_);
          if (idx !== null) { this.event(idx); posted.push(idx); }
        }
      }
    } else if (c.kind === 'inject') {                  // H-JSINJECT
      const [code, v_on, v_off] = c.inject;
      const values = [];
      if (code === JS_DIR_CODE || code === JS_DIR2_CODE) {
        // one direction of a selector at a time: a second direction pressed while one is held goes through the centre
        // (8) first
        const held = this.js_held.get(code);
        if (action === 'down' && held !== cid) {
          if (held !== undefined) { values.push(v_off); this.pressed.delete(held); }
          values.push(v_on);
          this.js_held.set(code, cid);
          this.pressed.add(cid);
        } else if (action === 'up' && held === cid) {
          values.push(v_off);
          this.js_held.delete(code);
          this.pressed.delete(cid);
        }
      } else if ((action === 'down') !== this.pressed.has(cid)) {
        if (action === 'down') this.pressed.add(cid); else this.pressed.delete(cid);
        values.push(action === 'down' ? v_on : v_off);
      }
      for (const v of values) {
        const got = this.inject(code, v);
        codes = codes.concat(got);
        for (const code_ of got) {
          const [idx, ev] = this.keymap(code_);
          mapped.push({ code: h8(code_), value: v, ev, index: idx });
          if (idx !== null) { this.event(idx); posted.push(idx); }
        }
      }
    } else throw new PlayError(`${c.name}: kind ${c.kind} is not a key`);
    if (this.camapp !== null) {                      // S-MODACK, S-RELSEQ for the shutter stages that went down or up
      this.camapp.pump();
      this.camapp.key(['s1', 's2'].filter((k) => this.pressed.has(k) && !pressed0.has(k)), cid === 'rec' && action === 'down',
        ['s1', 's2'].filter((k) => !this.pressed.has(k) && pressed0.has(k)), shooting0);
    }
    this.zoom_key(cid, action);                      // S-ZOOMDRV on a body with a built-in lens
    const extra = this.extra(c, action, codes, decoded);
    if (mapped.length) extra.keymap = mapped;
    return this.end(`key ${cid} ${action}`, 'key', posted, [], extra);
  }
  // H-CONNECT: sendEvent(131, lOutput of device), then settle; checked through the B2 observers.
  connect(device) {
    const lab = this.lab;
    const n0 = lab.b2_trace.length, r0 = lab.rpc_log.length, p0 = this.camapp?.play_pending.length ?? 0;
    const before = lab.b2_snapshot();
    let lout = lookup(LOUTPUT, device);
    const mut = this.opts.mutant;
    if (mut === 'tft-loutput-1' && device === 'tft') lout = 1;    // the TFT sent as lOutput 1
    // the build's index of the connect message, as gui_connect finds it: E143's 131, 129 on E118, whose 131 carries
    // 0x9622, and on E137, E125, E140 and E130 (X; docs/hle-gaps/4.9.md 4.9.4, docs/model-survey.md finding 170; the
    // mutant k3-connect-131 sends E143's index on every body)
    const index = mut !== 'k3-connect-131' ? this.connect_index() : CONNECT_INDEX;
    const served = new Map();
    if (this.camapp) this.camapp.play_served = served;
    if (mut !== 'no-connect') this.event(index, lout);     // :1790
    if (this.camapp) this.camapp.play_served = null;
    // The GUI's ConnectChangePlay asks for the output change (vt+20) and sets its connect state once that returns: on E137
    // within 300 ms of a turn of the mode dial it does not return before the settle does (X; docs/hle-gaps/4.3.md
    // 4.3.124). Lab time runs on until it has (H-CHAINREST; the mutant no-chain-rest leaves it out)
    const rest = mut === 'no-chain-rest' ? { slices: 0 } : this.slices_while(() => {
      const t = lab.b2_trace.slice(n0).map((x) => x[1]);
      return t.includes('ConnectChangePlay') && !t.includes('SetConnectState');
    }, `H-CONNECT ${index}:${lout}: H-CHAINREST`, CONNECT_LIMIT_NS);
    if (rest.slices) this.chain_rests += 1;
    const trace = lab.b2_trace.slice(n0);
    const names = trace.map((t) => t[1]);
    const vt20 = trace.filter((t) => t[1] === 'vt+20 ret').map((t) => t[2]);
    const states = trace.filter((t) => t[1] === 'SetConnectState').map((t) => t[2]);
    const info = { device, loutput: lout, before, after: lab.b2_snapshot(), rpc: lab.rpc_log.length - r0,
      trace: trace.map((t) => [t[1], '0x' + t[2].toString(16), typeof t[3] === 'number' ? '0x' + t[3].toString(16) : t[3]]).slice(0, 24) };
    if (rest.slices) info.chain_rest = rest;
    const problems = [];
    if (!names.includes('ConnectChangePlay')) problems.push('ConnectChangePlay did not run');
    if (vt20.length && vt20[vt20.length - 1] !== 0) problems.push(`ChangeOutline vt+20 returned ${show(vt20)}`);
    // In playback the GUI redraws the picture for the new display within the 131: the single frame's updateImage, one
    // asynchronous play request (13; docs/hle-gaps/4.9.md 4.9.10), whose RSB is sent through S-RPC's second entry before
    // S-PLAYSEQ takes it; from the enlarged view it asks for the part shown first (getEnlargeInfo, 19 and
    // setEnlargeViewArea; docs/model-survey.md finding 212). Each send followed by a play request the lab answers by
    // name is taken, and live_switch finishes the asynchronous one. Any other request here is one whose answer,
    // S-RPC's 0, nothing stands behind. The mutant play-rpc-refused takes none
    const plays = mut === 'play-rpc-refused' ? [] : (this.camapp?.play_pending ?? []).slice(p0).filter((x) => x.rsb !== undefined);
    if (plays.length) info.play_requests = plays.map((x) => x.id);
    const paired = mut !== 'play-rpc-refused' && lab.rpc_log.slice(r0).every((x, k) => served.get(r0 + k + 1) === true && MM.RPC_ENTRIES[1].some((e) => h8(e) === x.entry));
    if (info.rpc && !paired) {
      const rpcs = lab.rpc_log.slice(r0).map((x) => `${x.entry} from ${x.caller}` + (x.origin ? ` (${x.origin})` : ''));
      problems.push(`${info.rpc} RPC request(s) during the 131 (vt+20 returned ${show(vt20)}): ${show(rpcs.slice(0, 6))}`);
    }
    // told of the TFT with the monitor turned to the body the application asks for no output within the 131 (its own
    // 131, S-PROP 0 by S-TRAACK; finding 180)
    const off = device === 'tft' && lab.props.get(lab.prop_device) === 0 && this.output_choice() === 'none', connect = off ? 0 : lookup(CONNECT_STATE, device);
    if (off) info.output = 'none';
    if (!states.length || states[states.length - 1] !== connect) problems.push(`SetConnectState ${show(states)}, expected ${connect}`);
    if (info.after.connect !== connect) problems.push(`connect state ${show(info.after.connect)}, expected ${connect}`);
    if (problems.length && mut !== 'no-connect') throw new PlayError(`H-CONNECT ${index}:${lout} on ${device}: ` + problems.join('; ') + `; trace ${show(info.trace)}`);   // :1811
    info.problems = problems;
    return info;
  }
  // the build's sendEvent index of the connect message (nav.mjs CONNECT_MESSAGE, 0x9601; E143's 131)
  connect_index() {
    if (this._connect_index !== undefined) return this._connect_index;
    const i = this.lab.index_for(N.CONNECT_MESSAGE);
    if (i === null) throw new PlayError(`H-CONNECT: no sendEvent index for the connect message 0x${N.CONNECT_MESSAGE.toString(16)} in the build's event map`);
    return (this._connect_index = i);
  }
  // ---- records
  extra(c, action, codes, decoded = []) {
    return { control: c.id, action, uiin: codes.map((x) => ({ code: h8(x), ev: this.tables.ev_name(x) })),
      uiin_decoded: decoded.map(h8) };
  }
  // ---- lab time and frames (H-IDLE)
  // One ELAPSE slice to target (ns) between inputs: the budgets of a WAIT of that length, no step record. Where its
  // tick acted (a delivery, a log entry, a plan taken over or lab time moved) the Player is told its target, for the
  // log that --replay reads (player.mjs log_input).
  idle_slice(target) {
    const lab = this.lab;
    const now = lab.lab_time();
    if (target <= now) return [];
    const ms = Math.ceil((target - now) / 1000000);
    lab.step_tag = 'idle';
    lab.step_sets = 0;
    lab.step_queued = 0;
    lab.step_storm = N.STORM + Math.ceil(ms * N.WAIT_STORM_PER_MS);
    lab.set_callers = new Tally();
    this.marks = { log: lab.log.length, events: lab.events.length };
    const frames = this.movie_stops;
    let out;
    try {
      out = this.elapse_to(target, (this.settle_hooks ?? N.STEP_HOOKS) + ms * N.WAIT_HOOKS_PER_MS);
    } catch (e) {
      if (e instanceof FirmwareError) throw new N.NavError(`idle slice to ${target} ns: ${e.message.slice(0, 600)}\n` + this.diagnose());
      throw e;
    }
    if (this.sleeping()) return out;                    // H-SUSPEND: no delivery while the camera sleeps
    const zoomed = this.zoom_tick();                    // S-ZOOMDRV
    if (zoomed && this.on_idle_tick !== null) this.on_idle_tick(target);
    if (this.camapp !== null && this.camapp.started) {
      const ca = this.camapp, t0 = lab.lab_time(), n0 = ca.delivered, l0 = ca.log.length, p0 = ca.exposure_acts();
      const due = this.usb_store?.pending();
      this.usb_store?.tick();                       // S-USBMSC's connection, S-USBMEDIA's requests
      ca.tick();
      const followed = this.follow_output();
      if (!zoomed && this.on_idle_tick !== null && (followed || this.movie_stops !== frames || lab.lab_time() !== t0 || ca.delivered !== n0 || ca.log.length !== l0 || ca.exposure_acts() !== p0 || this.usb_store?.pending() !== due)) this.on_idle_tick(target);
    }
    this.audio_hw?.drain();
    this.check_sends(`an idle slice to ${target} ns`);
    this.check_xcpu(`an idle slice to ${target} ns`);
    return out;
  }
  // One slice of lab time to target. With --lv-frames on and --mvr native it stops at each movie frame of the through
  // on the way (take.mjs thr_stop) and has it made there, with the stand-ins' replies due by then: a slice is as long as
  // three frames at 59.94 a second, and MVR needs lab time between two of them (docs/hle-gaps/4.2.md 4.2.23). In every
  // other session there is no stop and it is one elapse. The mutant movie-one-slice has none (test_takemov.mjs's control)
  elapse_to(target, limit) {
    const take = this.camapp?.take, log = [];
    for (let at; take && (at = take.thr_stop(target)) !== null;) {
      log.push(...super.elapse_to(at, limit));
      this.movie_stops += 1;
      this.camapp.pump();
      take.thr_tick();
    }
    return this.lab.lab_time() < target ? log.concat(super.elapse_to(target, limit)) : log;
  }
  // The lab time (ns) of the shown device's next frame boundary, or null when its channel does not run.
  next_boundary() {
    const ch = this.lab.vsc.channel(lookup(D.DEVICE, this.device).channel);
    if (!ch.running) return null;
    return ch.frame_start + ch.length * ch.line_ns;
  }
  to_boundary() {
    const nb = this.next_boundary();
    if (nb !== null && nb > this.lab.lab_time()) this.idle_slice(nb);
  }
  // The OSD planes' scaler on the shown device's channel ([sh, sv] or null; display.mjs VscDebug osd_steps), where
  // the GUI's canvas lies on frame()'s composite
  osd_steps() { return this.lab.vsc.osd_steps(lookup(D.DEVICE, this.device).channel); }
  // The highlight unit's blink on the shown device (true, false; null: nothing blinks; src/dev/vsccompose.mjs)
  hilight_blink() { return this.lab.sim.m.devices.vsc.hilightBlink(lookup(D.DEVICE, this.device).channel); }
  // the same of the GUI's blinking pixels, and both as one value for the player (null: nothing blinks)
  osd_blink() { return this.lab.sim.m.devices.vsc.osdBlink(lookup(D.DEVICE, this.device).channel); }
  blinks() {
    const h = this.hilight_blink(), o = this.osd_blink();
    return h === null && o === null ? null : `${h}/${o}`;
  }
  // Composite of the shown device: [width, height, words or raw bytes] or raises. policy: 'boundary' at its next frame
  // boundary, 'here' as it stands (--replay, whose slice ran to the boundary), else the next frame.
  frame(policy = 'boundary', raw = false) {
    let dev = this.device;
    if (this.output_off()) return this.dark_frame(policy, raw);
    if (this.opts.mutant === 'wrong-channel') dev = dev === 'tft' ? 'evf' : 'tft';   // composes the other channel
    let a15, comp;
    if (policy === 'boundary' || policy === 'here') {
      if (policy === 'boundary') this.to_boundary();
      this.scene_frame();
      a15 = this.a15_apply(dev);
      comp = this.lab.compose(dev, false, raw);
    } else {
      this.scene_frame();
      a15 = this.a15_apply(dev);
      comp = this.lab.compose(dev, true, raw);
    }
    const assumed = D.restsOnA15(comp.header);
    this.a15_last = { ...a15, assumed, status: comp.status };
    this.last_planes = { device: dev, planes: comp.planes };
    return this.composed(comp, raw);
  }
  // no output open: the application asked for device 0 (the monitor turned to the body with no eye at the finder,
  // docs/model-survey.md finding 180), so no display shows anything: the shown device's panel, black
  output_off() { return this.lab.props.get(this.lab.prop_device) === 0 && this.opts.mutant !== 'output-unfollowed'; }
  dark_frame(policy, raw) {
    if (policy === 'boundary') this.to_boundary();
    // Its size is the panels' table's where the two displays share a channel, whose view is the last opened one's; on a
    // body without an EVF it is that view, on the TGs not the table's panel (1440 x 480 on E145, 960 x 480 on E129, E132)
    const { panels } = MODEL_INFO, [w, h] = panels.evf === null ? this.lab.panel_view(this.device).size : panels[this.device];
    const words = new Uint32Array(w * h).fill(0x808000);   // (Y 0, Cb and Cr 128)
    this.a15_last = { assumed: false, status: 'NONE', verdict: null, why: 'no output is open' };
    this.last_planes = { device: this.device, planes: {} };
    return [w, h, raw ? new Uint8Array(words.buffer) : words];
  }
  // A composite as frame() gives it, or raises; one that rests on A15 counted
  composed(comp, raw) {
    if (D.restsOnA15(comp.header)) { this.a15_frames += 1; this.lab.assumptions_in_use.add('A15'); }
    const bad = comp.errors.filter((e) => e.name !== 'PAL_UNWRITTEN').map(D.format_vsc_error);
    if (comp.status !== 'NONE' || bad.length) throw new PlayError(`composite ${comp.status}: ${show(bad.slice(0, 3))}`);
    const h = comp.header;
    return [h.width, h.height, comp[raw ? 'raw' : 'words']];
  }
  // The HDMI output's picture as VSC channel 0 stands now ([width, height, raw bytes]) under the session's A15 rule, or
  // raises: the firmware brackets this channel's CTRL3 writes as the panel's (X, E143 and E147: one closed bracket
  // after a plug). A look between steps: no frame is run to and no lab time passes (H-LABWAIT, as status()'s menu),
  // and the shown device's frame and its A15 line, the count of its frames in it, stay
  hdmi_frame() {
    if (!this.hdmi_port) throw new ValueError('hdmi: the session has no HDMI port (--hdmi on)');
    if (!this.hdmi_plugged) throw new ValueError('hdmi: no picture, the cable is out');
    if (!this.lab.line_ns.has('hdmi')) throw new ValueError('hdmi: no picture, the firmware has not opened the HDMI device');
    const mt = this.lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false, n = this.a15_frames;
    try {
      this.a15_apply('hdmi');
      return this.composed(this.lab.compose('hdmi', false, true), true);
    } finally { this.a15_frames = n; if (mt?.machineTime) mt.timeHold(held); }
  }
  a15_apply(dev) {
    const lab = this.lab, ch = dev === 'hdmi' ? D.HDMI_CHANNEL : lookup(D.DEVICE, dev).channel;
    if (this.a15_mode === 'on') return { mode: 'on', verdict: 'assumed (--a15 on)' };
    const v = this.a15_mode === 'auto' ? lab.a15_verdict(dev) : { verdict: 'off' };
    const on = this.a15_mode === 'auto' && (v.verdict === 'closed' || this.opts.mutant === 'a15-no-guard');   // a15-no-guard: an open bracket assumed closed
    lab.vsc.set_assume(ch, (lab.vsc.assumed(ch) & ~1) | (on ? 1 : 0));
    return { ...v, mode: this.a15_mode, applied: on };
  }
  // ---- inputs beyond keys (each one step)
  // H-G4SET: a group-4 input through the firmware's own producer 0x5014d537(code, value) (value 0: the entry's bit at
  // its polarity, 1: the other level); returns [codes forwarded, codes decoded].
  g4_set(code, value) {
    const lab = this.lab;
    const n0 = lab.uiin_codes.length, d0 = lab.uiin_decoded.length;
    const r = lab.call(G4_SET, { d0: code, d1: value }, null, null, 200000);
    if (r.d0 & 0xFFFF) throw new PlayError(`H-G4SET: ${h8(G4_SET)}(0x${fx(code, 4)}, ${value}) = ${r.d0 & 0xFFFF} (not a group-4 code)`);
    this.settle(`UI_IN group 4 0x${fx(code, 4)} = ${value}`);
    this.sync_group4();
    return [lab.uiin_codes.slice(n0).map(([, c]) => c), lab.uiin_decoded.slice(d0).map(([, c]) => c)];
  }
  // H-JSINJECT: UI_IN's code entry 0x5014c12e(code, value) from the lab task, then settle; returns the codes passed on.
  inject(code, value) {
    const lab = this.lab;
    const n0 = lab.uiin_codes.length;
    lab.call(UIIN_INJECT, { d0: code, d1: value }, null, null, 200000);
    this.settle(`UI_IN code 0x${fx(code, 4)} value ${value}`);
    return lab.uiin_codes.slice(n0).map(([, c]) => c);
  }
  // NavSession's SET with play's hook budget (SET_HOOKS: the native setter of an id the setting rules evaluate reads up
  // to ~370 properties); POST_HOOKS is raised for the call (NavSession.post_hooks).
  set(sid, value, tag = null) {
    const saved = this._post_hooks;
    this._post_hooks = PlaySession.SET_HOOKS;
    try { return super.set(sid, value, tag); } finally { this._post_hooks = saved; }
  }
  set_group(sid, values, tag = null) {
    const saved = this._post_hooks;
    this._post_hooks = PlaySession.SET_HOOKS;
    try { return super.set_group(sid, values, tag); } finally { this._post_hooks = saved; }
  }
  post_touch(kind, x, y) {
    const lab = this.lab;
    lab.harvest();
    const msg = lab.alloc(pack('<8I', this.touch_index, 0, kind, x, y, 0, 0, 0), 4);
    lab.posting = true;
    try { lab.calls(MM.SEND_EVENT, { a0: 0, a1: msg }, undefined, undefined, this.post_hooks()); } finally { lab.posting = false; }
    this.settle(`touch kind ${kind}`);
  }
  // The shutter button stands at the furthest stage a held key asks for (s1 half, s2 full); its bits change in the
  // button's order, S1 before S2 on the way down, S2 before S1 on the way up.
  shutter_seq(cid, action) {
    if (action === 'down') this.shutter_held.add(cid); else this.shutter_held.delete(cid);
    const want = { s1: this.shutter_held.size > 0, s2: this.shutter_held.has('s2') };
    return [...['s1', 's2'].filter((k) => want[k] && !this.pressed.has(k)).map((k) => [k, 'down']),
      ...['s2', 's1'].filter((k) => !want[k] && this.pressed.has(k)).map((k) => [k, 'up'])];
  }
  // A position switch's group images at position k: k's bit at its polarity, every other position's at the other value
  // (the mutant cdial-reversed takes the entries in reverse order: test_cdial.mjs's control)
  posswitch_image(c, k) {
    const at = this.opts.mutant === 'cdial-reversed' && c.id === 'creative_dial' ? c.positions.length - 1 - k : k;
    c.positions.forEach(([g, b, bit, pol], i) => set_bit(this.images[g], b, bit, i === at ? pol : 1 - pol));
    this.posswitch_at.set(c.id, k);
    if (c.id === 'creative_dial') this.cdial_index = k;
  }
  // The physical controls a power-on after the lever's off starts at (opts.carried): the mode dial's position, the
  // creative dial's and KEPT_SWITCHES' (the still / movie switch, the compensation dial) where the body has them, and
  // the Fn lever's bit on the bodies whose start sets the lever (leverKept: E143, E146, E147; another body's is left as
  // the image has it and is not carried)
  positions() {
    return { mode_dial: this.mode_index, ...(this.cdial_index !== null ? { creative_dial: this.cdial_index } : {}),
      ...Object.fromEntries(KEPT_SWITCHES.filter((id) => this.posswitch_at.has(id)).map((id) => [id, this.posswitch_at.get(id)])), ...(leverKept() ? { lever: this.bit_of('lever') } : {}),
      ...Object.fromEntries(KEPT_BODY_SWITCHES.filter((id) => BY_ID.get(id).status === 'wired').map((id) => [id, this.bit_of(id)])) };
  }
  // Fn lever, monitor, rotate, power, fw switches (value 0 or 1 = the bit), the strobe (1 = raised), mode dial and creative dial (value = a
  // position, from 0).
  switch_input(cid, value) {
    cid = controlId(cid);
    const c = BY_ID.get(cid);
    if (c === undefined) throw new KeyError(show(cid));
    if (c.status === 'not-wired') throw new PlayError(`${c.name}: not wired (${c.reason})`);
    if (!['switch', 'fwswitch', 'modedial', 'posswitch', 'power'].includes(c.kind)) {
      throw new ValueError(`${c.name}: not a switch (kind ${c.kind}); keys take {type: key}, dials {type: dial}, LV and the eye sensor {type: key}`);
    }
    const positions = c.kind === 'posswitch' ? c.positions.length : MODE_DIAL.positions.length, dial = c.kind === 'modedial' || c.kind === 'posswitch';
    if (c.kind === 'modedial' && !(Number.isInteger(value) && value >= 0 && value < positions)) throw new ValueError(`mode dial position ${show(value).slice(0, 40)}: 0..${positions - 1}`);
    if (c.kind === 'posswitch' && !(Number.isInteger(value) && value >= 0 && value < positions)) throw new ValueError(`${c.name} position ${show(value).slice(0, 40)}: 0..${positions - 1} (${c.labels.join(', ')})`);
    if (!dial && value !== 0 && value !== 1) throw new ValueError(`${c.name}: value ${show(value).slice(0, 40)} is not 0 or 1`);
    this.no_holder_check(c);
    if (this.hdmi_port && c.uiin[3] === HDMI_SWITCH) throw new ValueError(`${c.name}: with --hdmi on the HDMI switch is the firmware's own (input hdmi)`);
    // Under control camapp 3 the HDMI report starts the components' own output change: the application's TRA 588 is
    // answered natively and CapIod opens the HDMI device (DISPLAY cmd 45), whose transmitter, sink and channel timing
    // only the HDMI port gives (--hdmi on: S-HDMISINK, DisplayLab.hdmi_line). With the raw switch and no port no key
    // reaches the GUI after the report, with or without lab time; with an unplug before the open the GUI's
    // setOutputType wait on the HDMI channel's vsync (0x501de81d, flag 119) stops at K-DISPVSYNC's limit; with the port
    // the same keys reach the GUI after the plug and the unplug (X; golden's keys, docs/hle-gaps/4.3.md 4.3.26). Under
    // camapp 1 and 2 S-TRAACK answers TRA 588 and no device opens, so the switch stays theirs
    if (!this.hdmi_port && this.camapp?.native_tra && c.uiin[3] === HDMI_SWITCH) {
      throw new ValueError(`${c.name}: under control camapp 3 the HDMI report starts the components' own output change to the HDMI device, which needs the HDMI port (--hdmi on, input hdmi)`);
    }
    const [g, b, bit, code, , pol] = c.uiin, level = dial ? null : switch_level(c, value);
    const viaG4 = g === 4 && g4set() && this.opts.mutant !== 'no-g4set';
    // (H-G4SET sets one code's state; a position switch in the producer's group is not modelled)
    if (c.kind === 'posswitch' && viaG4) throw new PlayError(`${c.name}: in UI_IN's group 4, which H-G4SET's producer pushes on ${MODEL}; a position there is not modelled`);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-switch ${cid} ${value}`);
    if (MONITOR_CODES.includes(code)) this.takeover_end();
    this.camapp?.sleeper?.wake(`switch ${cid} ${value}`);
    if (c.kind === 'modedial') { this.images[MODE_DIAL.group].set(mode_image(value)); this.mode_index = value; }
    else if (c.kind === 'posswitch') this.posswitch_image(c, value);
    else if (!viaG4) { this.producer_image(g); set_bit(this.images[g], b, bit, level); }
    const [codes, decoded] = viaG4 ? this.g4_set(code, level === pol ? 0 : 1) : this.push_group(g);   // H-G4SET: 0 = bit at its polarity
    const posted = [];
    for (const code_ of codes) {
      const [idx] = this.keymap(code_);
      if (idx !== null) { this.event(idx); posted.push(idx); }
    }
    const extra = this.extra(c, value, codes, decoded);
    if (c.kind === 'modedial') [extra.mode_dial_index] = this.lab.sim.read(MODE_DIAL_INDEX, 1);   // (a byte: E122 and E147 keep the next dials' beside it)
    if (c.kind === 'posswitch') extra.position = { index: value, label: c.labels[value] };
    const rec = this.end(`switch ${cid} ${value}`, 'switch', posted, [], extra);
    // S-RELSEQ: the lever's off ends a recording (with the cable in and the power-off native the application takes the
    // lever as on: power_kept_on, shutdown_stands_in)
    if (c.kind === 'power' && this.lever_off() && !(this.power_runs() && (this.camapp?.native_tra ? this.usb_holds_power() : this.usb_cable_in()))) this.camapp?.lever_off();
    return rec;
  }
  // H-POWER after the power lever's off (src/lab/power.mjs): on a body that gives power_native and runs PER_SCPU over
  // the link, the firmware's own power-off from the HFW's shutDown to its last write, as a step of its own; null
  // elsewhere (the player closes the session at once, as before). With the USB cable out (USB_IDLE 'out', or an
  // unplug) the application calls shutDown itself in the lever's step, and the lab follows that call (power_arm, before
  // the step) instead of making its own (docs/hle-gaps/4.10.md 4.10.3). With the cable in under control camapp 3
  // (power_kept_on) the lab makes none either: the lever's off reaches the application as OLY_POWER_SW_ON, which
  // neither the application nor the components take (D, X), so the camera stays on (docs/hle-gaps/4.3.md 4.3.32);
  // S-SHUTDOWN's forced shutDown stands in there under camapp 1 and 2 only (shutdown_stands_in)
  power_runs() { return !!(POWER_OFF && this.lab.scpu_link && this.power_manager); }
  usb_cable_in() { return this.usb_plugged ?? this.usb_idle === 'in'; }   // USB_IDLE at the start, then S-USBCABLE's steps
  // the lever's off taken for an on: the cable in, and the settings item 8130 at 0xA55A, its default (E143 0x5014c0b8,
  // D). What a camera holds there is ?; with another value in it the lever's off powers the camera off with the cable in
  // too, and with a charger on it the sub-CPU then charges (4.10.19)
  usb_holds_power() {
    if (!this.usb_cable_in()) return false;
    return isUnmapped(STATE_READ) || (this.lab.call(STATE_READ, { d0: USB_HOLDS_POWER, d1: 0, a0: 0 }, null, null, 200000, null, this.lab.asleep_at()).d0 & 0xFFFF) === 0xA55A;
  }
  // (during a firmware update the lever is a switch only, and at its end the update powers the camera off, whatever the
  // cable: fwupdate.mjs)
  power_kept_on() {
    if (this.fwupdate?.running) return this.fwupdate.holds_power();
    return this.power_runs() && this.usb_holds_power() && !!this.camapp?.native_tra;
  }
  shutdown_stands_in() { return this.power_runs() && this.usb_cable_in() && !this.camapp?.native_tra; }
  // the power lever off: its bit away from the idle images' (every session starts at the lever's on, a power-on; only
  // a session kept on, power_kept_on, has the lever off past its step)
  lever_off() {
    const c = BY_ID.get('power');
    if (c.status === 'not-wired') return false;
    const [g, b, bit] = c.uiin;
    return ((this.images[g][b] >> bit) & 1) !== ((idle_images()[g][b] >> bit) & 1);
  }
  // at the start: a power-off to the supply cut is followed whoever asks for it (E144, E148: power.mjs SupplyCut)
  supply_watch() {
    if (POWER_CUT === null) return;
    this.supply_cut = new SupplyCut(this, POWER_CUT);
    this.supply_cut.watch();
  }
  // unplug: the cable pulled out, with the lever off or on (unplug_power); the follow armed once stays
  // armed for the session (a later lever's off with the cable out takes it, its marks taken again)
  power_arm(unplug = false) {
    if (!unplug) this.lever_asked = true;
    if (POWER_CUT && !unplug) { this.supply_cut.arm(); return null; }
    if (!this.power_runs() || (!unplug && !this.fwupdate?.running && (this.camapp?.native_tra ? this.usb_holds_power() : this.usb_cable_in()))) return null;
    if (!this.power_off?.follow) this.power_off = new PowerOff(this, POWER_OFF, { follow: true });
    this.power_off.arm(true);
    return this.power_off;
  }
  // The application's own power-off (docs/hle-gaps/4.9.md 4.9.15), from the start on: a shutDown it calls with neither
  // the power lever's off nor an unplug under way is followed to its last write as the lever's is, armed at the call,
  // and the Player closes the session there (own_end). X: MENU on the "No Connection" warning, which the application
  // shows when it could not open the HDMI output (E146, E147), is a request for a power-off with the reason FORCE,
  // shutDown(1, 6); the sleep with an empty battery is another (sleep.mjs), an empty battery in use a third, the reason
  // NOBATTERY (battery.mjs). Before, the session stopped with an error at the RAM log's save
  own_off_watch() {
    if (!this.power_runs()) return;
    const lab = this.lab, entry = POWER_OFF.shutdown.entry;
    const watch = (r) => {
      if (this.own_off || this.lever_asked || this.unplugging || this.powering_down) return;
      const reason = r.d1 >>> 0;
      this.own_off = { mode: r.d0 >>> 0, reason, name: SHUTDOWN_REASONS[reason] || String(reason), from: where(r.mdr), lab_ns: lab.lab_time() };
      if (this.power_off?.follow) this.power_off.arm(true);      // (armed at an unplug before: its observer counts the call)
      else (this.power_off = new PowerOff(this, POWER_OFF, { follow: true })).arm_at(r);
    };
    if (lab.hooks.has(runtime(entry))) lab.wrap(entry, (prev) => (h, r) => { watch(r); return prev(h, r); });
    else lab.observe(entry, (l, r) => watch(r), 'obs-own-shutdown');
  }
  // the application's shutDown made in the last step and followed by the armed follow, which power_down runs to the
  // last write (the Player then closes the session, as at the lever's off)
  // the camera asleep, or its application powering it off by itself (H-SLEEP, src/lab/sleep.mjs due), or null
  sleep_due() { return this.sleep?.due() ?? null; }
  // the camera sleeps with its RAM kept (H-SUSPEND): no firmware runs until it wakes, and nothing of the lab's calls any
  sleeping() { return this.lab?.asleep != null; }
  // the update's own supply cut (fwupdate.mjs), taken by the armed follow; r: the entry's registers of the power-off's
  // function, called without the application's shutDown
  update_cut(r) {
    if (!this.power_off?.follow) throw new PowerError(`H-POWER: the firmware update powers the camera off (from ${where(r.mdr)}) without a lever's step before it`);
    this.power_off.calls.push({ fn: 'update', from: where(r.mdr), lab_ns: this.lab.lab_time() });
  }
  power_off_due() { return !!this.power_off?.follow && !this.unplug_cancelled && this.power_off.calls.some((c) => c.fn === 'shutDown'); }
  // With S-NVRAM on a body whose power-off the lab does not run to its last write (no power_native): the lab time from
  // the lever's step to the application's call of the settings' flash save (E143 0x503eee94), after which the session
  // closes, as a camera does not lose its supply before it. The call saves the changed stores and returns without a
  // write where nothing changed (X), so the call ends the wait, not a write; past it the power-off goes on into parts the
  // lab does not have (E130 0x5004cabf; E144's was its IO expander driver's failure reset, 0x5004da5b, X), but on a body with
  // power_to_cut (E144, E148), where SupplyCut follows it to its end. On the bodies without E143's menu-close save (its call's
  // return 0x503f01a4 has no place: E137, E142, E140, E125, E145, E133, E130, E129, E132, E118, E122 and E120) a
  // changed setting is saved here and not at the menu's close (X). The call comes in the lever's step on most, 60 ms
  // after it on E137 (its TRA 974 answered first), about 3.4 s after it on E145, E129 and E132 when their warning screen
  // 0x105 comes first. E134's comes in the step too, once its logger has answered (S-MODACK, H-LOGGERINIT). The call
  // comes during a recording only once that has ended, which the lever does (camapp.mjs lever_off, 4.3.96). Where it does
  // not come, the settings changed since the last save are lost, and not_saved says so. power_save_arm, before the
  // lever's step, watches the call; power_save_wait returns {called: its return address or null, saved: whether M was
  // written, lab_ns: the wait, not_saved: the statement, only without the call}, or null (no S-NVRAM, or the power-off
  // runs natively)
  power_save_arm() {
    const lab = this.lab, nv = lab.store_log.nvram;
    if ((!nv && !POWER_CUT) || this.power_runs()) return;
    this.power_save = { called: null, n0: nv?.saves.length };
    const call = (r) => { this.power_save.called ??= h8(disasm(r.mdr)); };
    if (nv) lab.observe(MM.FLASH_SAVE, (l, r) => call(r), 'obs-power-save');
    else lab.wrap(MM.FLASH_SAVE, () => (h, r) => { call(r); h.finish(r, { d0: 0 }); }, 'S-FLASHSAVE');   // skipped, as H-POWER's (power.mjs)
  }
  power_save_wait() {
    const lab = this.lab, ps = this.power_save;
    if (!ps) return null;
    const t0 = lab.lab_time();
    if (this.supply_cut) this.cut = this.supply_cut.run(() => ps.called !== null, POWER_SAVE_MS);
    else for (let ms = POWER_SAVE_SLICE_MS; ps.called === null && ms <= POWER_SAVE_MS; ms += POWER_SAVE_SLICE_MS) this.idle_slice(t0 + ms * 1e6);
    if (!lab.store_log.nvram) return null;                                         // (the supply cut alone)
    return { called: ps.called, saved: lab.store_log.nvram.saves.slice(ps.n0).some((x) => x.store === 'M'), lab_ns: lab.lab_time() - t0,
      ...(ps.called === null ? { not_saved: `the application did not save its settings within ${POWER_SAVE_MS / 1000} s of the power lever's off (${(this.camapp?.recording ?? null) !== null ? 'a movie was being recorded; ' : ''}S-NVRAM): what was changed since its last save is not kept` } : {}) };
  }
  // the firmware powered the camera off by itself (SupplyCut watch)
  own_power_off() { return !!this.supply_cut?.own; }
  power_down() {
    if (this.own_power_off()) return this.supply_cut.own_record();
    if (this.sleep_over()) this.cut = { ...this.supply_cut.run(() => true, 0), why: 'the sleep\'s time limit' };
    if (this.cut) return this.cut;
    if (!this.power_runs()) return null;
    const lab = this.lab, n0 = lab.log.length;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-power off`);
    this.powering_down = true;                       // (S-SHUTDOWN's own call of shutDown: not the application's)
    // a follow left by an unplug the lever cancelled, and the cable in again: the application makes no shutDown here, so
    // S-SHUTDOWN makes it, on the hooks that follow installed
    const left = this.power_off;
    if (left?.follow && !left.calls.length && this.shutdown_stands_in()) { left.follow = false; left.arm(true); }
    const off = (left ?? new PowerOff(this, POWER_OFF)).run();
    if (this.env.nvram) lab.keep_scpu();                  // (B, which the off saves before E and M, though neither was written)
    this.end('power off', 'power', [], [[0, lab.log.length - n0]], { power_off: off });
    return off;
  }
  // S-USBCABLE (docs/hle-gaps/4.10.md 4.10.1, 4.10.2): the USB cable at the event level. The producer of EV_USB_CONNECTED
  // is the sub-CPU's port scan: PC13 (GIO port 45) is active low, and its change posts the MN the message 0x08 {level}
  // (scpudev.mjs port, D), PER_SCPU's dispatch 0x5005d43e gives it to UI_IN's group-4 producer as the switch 0x0400
  // (H-UIINSCAN's path, X), whose state 0 the application's USB test 0x50abb032 takes as connected (D). The plug drops
  // PC13, the unplug raises it. The cable's state starts at the sub-CPU's PC13 level, USB_IDLE's: 'out' (high) by
  // default on E143, so a session's first cable step is a plug, an unplug with 'in' (S-SCPUDEV's SCAN_IDLE, low; E146,
  // E147). The application's code filter 0x50abafce reads module 9
  // (0x50abb01d) and drops the code at S-TAKEOVER's state 2 (X 2026-11-23); the readers USB_MODULE9_READERS are let
  // through S-TAKEOVER's guard from the first cable step on. Refused: a session without the sub-CPU's model, a scan
  // report not yet enabled (no 0x88 read), a plug with the cable in, an unplug with it out
  usb_input(action, file = null) {
    if (this.opts.usb === 'storage') return this.usb_storage_input(action, file);
    const lab = this.lab, dev = lab.scpu_dev;
    if (!lab.scpu_link || typeof dev?.port !== 'function') throw new ValueError(`usb: ${MODEL} has no sub-CPU model here (S-SCPUDEV)`);
    const why = usbRefusal();
    if (why !== null) throw new ValueError(`usb: ${why}`);
    if (action !== 'plug' && action !== 'unplug') throw new ValueError(`usb: action ${show(action)} (plug, unplug)`);
    const plug = action === 'plug';
    const cable = this.usb_cable_in();                           // the sub-CPU's PC13 low: a cable in
    if (plug === cable) throw new ValueError(`usb ${action}: the cable is ${plug ? 'in' : 'out'} already (the sub-CPU's PC13 ${plug ? 'low' : 'high'})`);
    if (!dev.scanReport) throw new ValueError('usb: the port scan\'s report is not enabled (no 0x88 read, H-UIINSCAN)');
    const tag = `usb ${action}`;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    this.camapp?.sleeper?.wake(tag);
    for (const x of USB_MODULE9_READERS) lab.takeover_allowed.add(x);   // the unplug's code reads 0x50abb01d too (X)
    if (this.camapp?.native_tra) for (const x of USB_CMP_MODULE9_READERS) lab.takeover_allowed.add(x);
    if (this.opts.usb_host && !this.usb_host) this.usb_host_install();   // S-USBHOST
    if (this.opts.usb === 'charger' && !this.usb_charger) this.usb_charger_install();
    if (this.usb_dps) for (const x of USB_PC_MODULE9_READERS) if (readsModule9(lab.image, x)) lab.takeover_allowed.add(x);
    const c0 = lab.uiin_codes.length, f0 = dev.frames.length, m0 = lab.module9_reads?.length ?? 0, state0 = lab.state();
    if (!plug) this.unplug_power();
    dev.port('PC13', plug ? 0 : 1);
    this.usb_plugged = plug;
    this.usb_used = true;
    try {
      return this.input_wait(lab.lab_time() + USB_SETTLE_MS * 1000000, tag,
        { kind: 'usb', extra: () => ({ usb: { cable: plug ? 'in' : 'out', state_before: '0x' + state0.toString(16), state: '0x' + lab.state().toString(16),
          frames: dev.frames.slice(f0).map((f) => f.cmd), uiin_codes: lab.uiin_codes.slice(c0).map(([, x]) => '0x' + (x >>> 0).toString(16)),
          module9: (lab.module9_reads ?? []).slice(m0).map(([, x]) => h8(x)) } }) });
    } finally { this.unplug_done(); }
  }
  // The cable and the computer behind it with --usb storage (src/lab/usbstore.mjs; docs/hle-gaps/4.10.md 4.10.10): plug and
  // unplug, eject (the computer's), and one change to the card's files (put, mkdir, rm, rmtree: file {path, bytes}).
  // The cable's level goes in as S-USBCABLE's where the sub-CPU's port scan runs, else as S-USBSWITCH's bit
  usb_storage_input(action, file) {
    const lab = this.lab, cable = action === 'plug' || action === 'unplug', plug = action === 'plug';
    if (!cable && action !== 'eject' && !USB_FILE_OPS.includes(action)) throw new ValueError(`usb: action ${show(action)} (plug, unplug, eject, ${USB_FILE_OPS.join(', ')})`);
    if (!this.camapp?.started || !this.storage) throw new ValueError(`usb: ${MODEL} has no camera application with a card in this session (S-CAMAPP, src/fw/models.mjs card_fs)`);
    const store = this.usb_store ??= new UsbStorage(this), scan = usbRefusal() === null;
    store.scan = scan;
    const sw = scan ? null : cableSwitch(uiin_layout(lab.image).groups);
    if (!scan) {                                                 // S-USBSWITCH: the cable is what UI_IN's image says
      if (!sw) throw new ValueError(`usb: ${MODEL}'s UI_IN has no switch 0x0400 in its key groups`);
      this.usb_plugged = (this.images[sw[0]][sw[1]] >> sw[2] & 1) === sw[3];
    }
    if (cable && plug === this.usb_cable_in()) throw new ValueError(`usb ${action}: the cable is ${plug ? 'in' : 'out'} already`);
    if (cable && scan && !lab.scpu_dev.scanReport) throw new ValueError('usb: the port scan\'s report is not enabled (no 0x88 read, H-UIINSCAN)');
    const tag = `usb ${action}`, n0 = store.log.length, c0 = lab.uiin_codes.length, m0 = lab.module9_reads?.length ?? 0, state0 = lab.state();
    if (!cable && action !== 'eject') {                         // the computer's own work
      if (typeof file?.path !== 'string' || !file.path) throw new ValueError(`usb ${action}: a card path`);
      if (action === 'put' && !(file.bytes instanceof Uint8Array)) throw new ValueError(`usb put ${file.path}: the file's bytes`);
    }
    // (a refusal comes before the step: the input is answered with it and the session runs on)
    const done = cable || action === 'eject' ? null : store.files({ op: action, path: file.path, bytes: file.bytes });
    if (action === 'eject') store.want(action);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    if (cable) {
      this.camapp.sleeper?.wake(tag);
      if (!this.usb_used) this.usb_storage_start(store);
      this.usb_used = true;
      this.usb_plugged = plug;
      if (scan) {
        if (!plug) this.unplug_power();
        lab.scpu_dev.port('PC13', plug ? 0 : 1);
      } else {                                                   // S-USBSWITCH
        const [g, b, bit, pol] = sw;
        set_bit(this.images[g], b, bit, plug ? pol : 1 - pol);
        this.push_group(g);
      }
    } else if (action === 'eject') store.eject();
    const ms = cable ? USB_STORAGE_MS : action === 'eject' ? USB_SETTLE_MS : USB_FILE_MS;
    const rec = this.input_wait(lab.lab_time() + ms * 1000000, tag, { kind: 'usb', extra: () => ({ usb: {
      cable: this.usb_plugged ? 'in' : 'out', state_before: '0x' + state0.toString(16), state: '0x' + lab.state().toString(16), ...store.status(),
      uiin_codes: lab.uiin_codes.slice(c0).map(([, x]) => '0x' + (x >>> 0).toString(16)),
      events: store.log.slice(n0).map(([, what, v]) => (v === null ? what : `${what} ${v}`)),
      module9: (lab.module9_reads ?? []).slice(m0).map(([, x]) => h8(x)), ...(done ? { file: done } : {}) } }) });
    this.unplug_done();
    return rec;
  }
  // S-WIFIPEER, a station on the camera's own access point (--wifi native; src/lab/wifipeer.mjs, docs/hle-gaps/4.10.md
  // 4.10.20): join (at: its address, or none), leave, get and post (at: the URI, body: the bytes), each until the
  // camera has taken it (WIFI_LINK_MS) or its answer is whole, and frame: until the live view's next whole picture is
  // in, at most WIFI_FRAME_MS
  wifi_input(action, at = null, body = null) {
    const lab = this.lab, peer = this.camapp?.wifi_native?.node.peer;
    if (!peer) throw new ValueError('wifi: no wireless manager in this session (--wifi native; E143, E146, E147)');
    const n0 = peer.receiver.pictures;
    let ms, stop = () => false;
    if (action === 'join') { if (at === null) peer.join(); else peer.join(at); ms = WIFI_LINK_MS; }
    else if (action === 'leave') { peer.leave(); ms = WIFI_LINK_MS; }
    else if (action === 'get' || action === 'post') {
      peer.request(action.toUpperCase(), at, body);
      ms = WIFI_ANSWER_MS; stop = () => peer.asked === null;
    } else if (action === 'frame') {
      if (!peer.stream.open) throw new ValueError('wifi frame: no live view is open: exec_takemisc.cgi?com=startliveview&port=N opens it');
      ms = WIFI_FRAME_MS; stop = () => peer.receiver.pictures > n0;
    } else throw new ValueError(`wifi: action ${show(action)} (join, leave, get, post, frame)`);
    const tag = `wifi ${action}${peer.asked ? ` ${peer.asked.name}` : ''}`, asks = action === 'get' || action === 'post';
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    const rec = this.wait_until(lab.lab_time() + ms * 1000000, tag, true, { kind: 'wifi', slice_ms: WAIT_SLICE_MS, between: () => this.wait_tick(), stop: () => stop() || this.power_off_due() || this.cpu1?.problem() != null,   // (a fault of CPU 1, whose tasks answer, is the step's failure)
      extra: () => ({ wifi: { ...peer.doc(), ...(asks && peer.result ? { result: { ...peer.result, ...(peer.result.body ? { body: peer.result.body.length } : {}) } } : {}) } }) });   // (the bytes: peer.result, peer.receiver.last)
    if (action === 'frame' && peer.receiver.pictures === n0) throw new PlayError(`wifi frame: no picture of the live view came in ${WIFI_FRAME_MS / 1000} s`);
    return rec;
  }
  // S-BLEPEER, the remote or the phone at the other end of the camera's Bluetooth (--wifi native --ble shutter|phone;
  // src/lab/blepeer.mjs, docs/hle-gaps/4.10.md 4.10.21). Each step ends once the camera has given its result for each
  // record, or has had BLE_LINK_MS where it gives none; pair waits for the switch to the remote's own mode, which
  // the camera makes at the first pairing alone (setting 3034 still 0, 0x510846b4)
  ble_peer() {
    const peer = this.camapp?.wifi_native?.node.ble_peer;
    if (!peer) throw new ValueError('ble: no Bluetooth peer in this session (--wifi native with --ble shutter or phone; E143, E146, E147)');
    return peer;
  }
  ble_line(level) {
    const [g, b, bit] = uiin_layout(this.tables.image).groups.flatMap(({ entries }, k) => entries.filter((e) => e[2] === BLE_WAKE_CODE).map((e) => [k, ...e]))[0] ?? [];
    if (g !== SCPU_PORT_GROUP) throw new PlayError(`S-BLEPEER: the module's line 0x1229 is in UI_IN's group ${g} on ${MODEL}, want ${SCPU_PORT_GROUP}`);
    set_bit(this.images[g], b, bit, level);
    return g;
  }
  ble_input(action) {
    const lab = this.lab, peer = this.ble_peer(), node = this.camapp.wifi_native.node;
    if (action === 'wake') return this.ble_wake(peer);
    const first = action === 'pair' && peer.air?.as === 'pairing' && this.get(BLE_PAIRED) === 0, starts = peer.starts;
    const run = { pair: () => peer.pair(), connect: () => peer.connect(), half: () => peer.shutter(1), full: () => peer.shutter(2), up: () => peer.shutter(0), movie: () => peer.movie(),
      sleep: () => peer.rest(true), awake: () => peer.rest(false), drop: () => peer.drop(), key: () => peer.key(true), 'key:wrong': () => peer.key(false), go: () => peer.go(),
      wifi: () => peer.want(true), remote: () => peer.want(false) };
    if (!Object.hasOwn(run, action)) throw new ValueError(`ble: action ${show(action)} (${[...Object.keys(run), 'wake'].join(', ')})`);
    run[action]();
    return this.ble_wait(`ble ${action}`, first ? BLE_SWITCH_MS : action === 'wifi' || action === 'remote' ? BLE_WIFI_MS : BLE_ANSWER_MS,
      () => peer.starts > starts || !first, first ? 'the camera did not switch to its remote\'s mode' : null, node.ble_peer);
  }
  // until the peer's records are taken, their results in and until() holds; late: what is wrong if that does not come
  ble_wait(tag, ms, until, late, peer, extra = {}) {
    const lab = this.lab, node = this.camapp.wifi_native.node, asks = peer.asked.length > 0;
    let since = null;
    const stop = () => {
      if (since === null && !node.out.length && !peer.asked.length && until()) since = lab.lab_time();
      return (since !== null && lab.lab_time() - since >= (asks || late ? BLE_AFTER_MS : BLE_LINK_MS) * 1e6) || this.power_off_due() || this.cpu1?.problem() != null;
    };
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    const rec = this.wait_until(lab.lab_time() + (ms + BLE_LINK_MS) * 1e6, tag, true, { kind: 'ble', slice_ms: WAIT_SLICE_MS, between: () => this.wait_tick(), stop, extra: () => ({ ble: peer.doc(), ...extra }) });
    if (since === null && !this.power_off_due() && !this.cpu1?.problem()) throw new PlayError(`${tag}: ${peer.asked.length ? `the camera gave no result for record ${peer.asked[0][0]}` : late ?? 'the camera did not take the records'} in ${ms / 1000} s (S-BLEPEER)`);
    return rec;
  }
  // the module, with the A53 off, pulls its line low and lets it go: to UI_IN in the running camera, to the sleep's wake
  // loop in the sleeping one (H-SUSPEND)
  ble_wake(peer) {
    peer.wake();
    const n0 = this.lab.uiin_codes.length;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-ble wake`);
    this.push_group(this.ble_line(0));
    if (!this.sleeping()) this.input_wait(this.lab.lab_time() + BLE_LINE_MS * 1e6, 'ble wake', { kind: 'ble' });
    this.push_group(this.ble_line(1));
    return this.end('ble wake', 'ble', [], [], { ble: peer.doc(), uiin: { codes: this.lab.uiin_codes.slice(n0).map(([, c]) => c >>> 0) } });
  }
  // the first cable step's stand-ins: under control camapp 1 the application's main loop (H-OXFMAIN) and module 9 as
  // the components leave it (A-USBMOD9); the computer (S-USBHOST where the driver's state query is placed, S-USBMSC)
  usb_storage_start(store) {
    const lab = this.lab;
    lab.takeover_any = true;                                     // module 9 holds the components' value, not S-TAKEOVER's
    if (!this.camapp.components) {
      this.camapp.highlevel_main();
      lab.call(MM.MODULE_STATE_SET, { d0: MM.TAKEOVER_MODULE, d1: 0 }, null, null, 200);
    }
    if (lab.scpu_link && !this.usb_host && ![USB_STATE_CALL, USB_STATE_QUEUE_WORD, USB_STATE_WORD].some(isUnmapped)) this.usb_host_install();
    store.install((id, v) => lab.call(MM.PROP_SET, { d0: id, d1: v }, null, null, 20000));
  }
  // An unplug the application answers with a power-off of its own (docs/hle-gaps/4.3.md 4.3.32, 4.3.43 and 4.3.124, X
  // under control camapp 3): OLY_USB_DISCONNECTED's shooting-state handler 0x510657db finds no USB selection
  // (getUsbSelectedInfo 0x51056c90 answers 0: a start with the cable in, or the computer's modes) and the application
  // calls shutDown(1, 1) from 0x5107f160, as at the lever's off with no cable. Whether the firmware then powers off is
  // the power switch's: api_system's power-off sequence 0x50044ca8 asks 0x5014c7ee (0x5014e5c8) whether any code of the
  // list startShutDown builds (from 0x50af6aa4) is at its active level.
  //   the lever off (a session kept on, power_kept_on): the list finds nothing, the sequence runs to its last write
  //     (X), and the Player runs it to the end and closes the session (power_off_due), as at the lever's off
  //   the lever on: it returns the power switch's code 12 at 0x50044d3b..0x50044e18 without the 0x85 or the last write,
  //     and startShutDown takes its failure path (0x50af6e59..0x50af6f18, D), after which the application goes back to
  //     shooting (unplug_cancelled; X on E143, E146 and E147, which take S2 then)
  // H-POWER's follow is armed before the step on both, since startShutDown saves the settings and the RAM log before it
  // asks: the armed power-off's stand-ins answer those (without it E143 stops at the flash save 0x503eee94). After the step
  // the follow of a power-off the firmware declined is emptied, so that a later lever's off counts its own calls
  unplug_power() {
    this.unplugging = true;
    if (!this.power_runs() || this.opts.mutant === 'unplug-bare') return;   // (the mutant: test_refusals.mjs)
    this.power_arm(true);
    this.unplug_cancelled = !this.lever_off();
  }
  unplug_done() {
    this.unplugging = false;
    if (this.unplug_cancelled) Object.assign(this.power_off, { calls: [], log: [], polls: 0 });
    this.unplug_cancelled = false;
  }
  // S-USBHOST (USB_STATE_CALL's comment; docs/hle-gaps/4.10.md 4.10.4): the USB host behind the cable, at the USB
  // driver's state query. While S-USBCABLE's cable is in, the query's synchronous command 8 to PC_PD_CMD_EXEC (from
  // USB_STATE_CALL only) is answered E_OK with the request's state halfword +2 set to 1, the value
  // isCommunicateUsbDevice's caller 0x5105160c needs (D); that 1 means a host communicating is I (PCPDC passes the
  // request to the sub-CPU's USB PD side, not modelled). With the cable out, or from any other site, the send stays
  // S-MODACK's (E_OK, nothing written). Installed at the session's first cable step when opts.usb_host is set; the
  // site is checked by its bytes (the call of the synchronous send, the queue word's load, the state's store) and
  // the queue word must hold PC_PD_CMD_EXEC's id. E143, E146 and E147 (the bodies that take a usb input)
  usb_host_install() {
    const lab = this.lab, image = lab.image, sim = lab.sim;
    const why = usbHostRefusal();
    if (why !== null) throw new ValueError(`usb_host: ${why}`);
    const at = (a, n) => [...image.subarray(a - 0x50000000, a - 0x50000000 + n)];
    const le = (v) => [v & 0xFF, v >>> 8 & 0xFF, v >>> 16 & 0xFF, v >>> 24];
    const want = [[USB_STATE_CALL - 11, [0xFC, 0xAC, ...le(USB_STATE_QUEUE_WORD)]], [USB_STATE_RETURN, [0xF8, 0xBD, 0x06]],
      [USB_STATE_RETURN + 4, [0xFC, 0x87, ...le(USB_STATE_WORD)]], [USB_STATE_CALL - 24, [0x80, USB_STATE_CMD, 0xF8]]];
    const bad = want.find(([a, b]) => at(a, b.length).join() !== b.join());
    if (!is_call_to(image, USB_STATE_CALL, D.SYNC_SEND) || bad) throw new PlayError(`S-USBHOST: the state query's site ${h8(USB_STATE_CALL)} is not the synchronous send of command ${USB_STATE_CMD} with the queue word ${h8(USB_STATE_QUEUE_WORD)} and the store to ${h8(USB_STATE_WORD)}${bad ? ` (${h8(bad[0])}: ${bytesHex(Uint8Array.from(at(bad[0], bad[1].length)))})` : ''}`);
    const q = unpack('<H', sim.read(USB_STATE_QUEUE_WORD, 2))[0], pd = pcPdQueue();
    if (q !== pd) throw new PlayError(`S-USBHOST: the queue word ${h8(USB_STATE_QUEUE_WORD)} holds ${q}, not PC_PD_CMD_EXEC's ${pd}`);
    const prev = lab._sync_send.bind(lab);
    this.usb_host = { queue: q, answers: [], mode_word: usbModeChoice(image).word };
    lab._sync_send = (h, r) => {
      if ((r.d0 & 0xFFFF) === q && r.d1 === USB_STATE_CMD && disasm(r.mdr) === USB_STATE_RETURN && this.usb_plugged === true) {
        sim.write((r.a0 >>> 0) + 2, pack('<H', USB_STATE_HOST));
        this.usb_host.answers.push([this.steps.length, lab.lab_time()]);
        h.finish(r, { d0: 0 });
        return;
      }
      return prev(h, r);
    };
  }
  // S-USBCHARGER (docs/hle-gaps/4.10.md 4.10.19): a USB PD adapter behind the cable. At the plug the application asks for
  // the USB power (0x50abb52f(camera, communication) -> 0x5102b37f, X), a synchronous command 3 to PC_PD_CMD_EXEC whose
  // task only passes it to the sub-CPU (0x5102b779, D); the request goes to the sub-CPU's model as it is. The sender
  // leaves out a request like its last one (0x5102b3b9, D), which the unplug makes it forget: UI_IN's callback 0x51026667
  // for the switch 0x0400 (0x5102b5fe). The boot registers it with the PC tasks (0x51023eed), which the lab does not
  // start here, so it is registered at the first plug (0x510266b5; X: without it a second plug gave no supply)
  usb_charger_install() {
    const lab = this.lab, dev = lab.scpu_dev, q = pcPdQueue(), prev = lab._sync_send.bind(lab);
    if (typeof dev.pdSupply !== 'function') throw new ValueError('--usb charger: the sub-CPU\'s own firmware runs (OM_EMU_SCPU=native), and the lab has no PD controller for it');
    dev.adapter = { ...USB_CHARGER };
    this.usb_charger = true;
    lab.call(A(0x510266B5), {}, null, null, 200000);
    lab._sync_send = (h, r) => {
      if ((r.d0 & 0xFFFF) !== q || r.d1 !== PD_SUPPLY) return prev(h, r);
      dev.pdSupply(lab.sim.read(r.a0 >>> 0, 4));
      h.finish(r, { d0: 0 });
    };
  }
  // H-USBSTART (src/lab/usbdev.mjs): the USB device side's tasks, after the application's start as USTART5 starts them
  usb_dev_bring_up() {
    const why = usbHostRefusal();
    if (why !== null) throw new ValueError(`usb_host: ${why}`);
    const usb = new UsbDevice(this, { names: takeQueueNames(), pd: pcPdQueue() });
    usb.bring_up();
    this.usb_dev = usb;
  }
  // S-PTPHOST (src/lab/ptphost.mjs, docs/hle-gaps/4.10.md 4.10.11): a computer that speaks PTP behind --usb host, for a
  // test: called after the start, its connect() once a PTP row of the select screen is chosen. camc: H-CAMCSTART,
  // fadd: H-FADDSTART, view: S-HOSTVIEW. From here on a picture's destination is the application's (rec.mjs destination)
  ptp_host_install({ camc = true, fadd = camc, view = true } = {}) {
    if (this.ptp_host) throw new PlayError('S-PTPHOST: installed already');
    const host = new PtpHost(this, { names: takeQueueNames() });
    host.bring_up({ camc, fadd });
    const to = hostRecordFacts(this.lab.image);
    if (this.storage?.rec) this.storage.rec.to_host = to;
    if (view) host.view = new HostView(this, to.control, PtpHostError);
    return (this.ptp_host = host);
  }
  // What the host's end of the cable shows ({cable, host: 'on', choice, end}; null without S-USBHOST): the PC
  // application's row (null before one is chosen) and, in words, where the camera waits. After a row's OK the firmware
  // starts the connection (startPc), its USB tasks start the controller (S-DWC3) and the GUI stays at "One Moment":
  // no host resets the bus, and after three waits of 5 s the firmware asks for a reboot, which the lab refuses
  // (docs/hle-gaps/4.10.md 4.10.8)
  // The same of a power adapter ({cable, power}; null without S-USBCHARGER): 'supplies the camera', 'charges' or 'off'
  usb_power_doc() {
    if (this.opts.usb !== 'charger') return null;
    const dev = this.lab.scpu_dev;
    return { cable: this.usb_cable_in() ? 'in' : 'out', power: dev?.supply ? 'supplies the camera' : dev?.charging ? 'charges' : 'off' };
  }
  usb_host_doc() {
    if (!this.opts.usb_host) return null;
    const lab = this.lab, gui = lab.state_names.get(lab.state()), cable = this.usb_cable_in() ? 'in' : 'out', h = this.usb_host;
    const mode = h && gui === USB_WAIT_STATE ? lab.sim.u32(h.mode_word) : null;
    const off = 'an unplug makes the application power the camera off: move the power lever off first (with it on the lab stops there, H-POWER, 4.3.43)';
    let choice = null, end = null;
    if (cable === 'in' && h?.answers.length) {
      if (gui === USB_MENU_STATE) end = `the select screen; ${off}`;
      else if (mode) {
        choice = USB_PC_MODES.get(mode) ?? `mode ${mode}`;
        end = `${mode === USB_MODE_EXIT ? 'the firmware waits for the cable to be removed' : this.ptp_host?.linked ? 'a scripted PTP host is connected (S-PTPHOST)' : `the connection stops here: ${this.usb_dev.dev.running ? 'the USB device controller runs (S-DWC3) and the firmware waits for a host\'s reset, which the lab does not have; after three waits of 5 s it asks for a reboot, where the session stops' : 'the USB device controller (S-DWC3) is not started'}`}; ${off}`;
      }
    }
    return { cable, host: 'on', choice, end };
  }
  // A-SHIPDPS (USB_DPS_ID's comment; docs/hle-gaps/4.10.md 4.10.5): the factory's shipping info DPS taken as 1, the
  // value with which the firmware's USB mode Select shows its select screen (D); that a sold camera holds 1 is I.
  // Written once with the firmware's raw property write after the store's init, as S-PERSIST's values are, on a body
  // whose code chooses the mode by it (usbModeChoice)
  usb_dps_install() {
    const lab = this.lab;
    usbModeChoice(lab.image);
    const before = lab.get(USB_DPS_ID);
    lab.call(MM.PROP_SET, { d0: USB_DPS_ID, d1: USB_DPS_SELECT }, null, null, 20000);
    const after = lab.get(USB_DPS_ID);
    if (after !== USB_DPS_SELECT) throw new PlayError(`A-SHIPDPS: property ${USB_DPS_ID} reads ${after} after its write of ${USB_DPS_SELECT}`);
    this.usb_dps = { before, after };
  }
  // The HDMI cable (see HDMI_PLUG_MS): plug, and unplug once it is in (the transmitter's side A-HDMI-1, the device
  // model's header). sink: the sink's name, one of edid.mjs SINKS (a 1080p60 monitor by default). A second plug and an
  // unplug without the cable are refused.
  // An interlaced sink beside S-SCENE's live view under control camapp 3, in either order: the application starts its
  // histogram and the VSC's unit has no form for two fields on channel 0, so the session ended a moment later
  // (HIST_UNMODELLED; X, E143, E146 and E147; docs/hle-gaps/4.9.md 4.9.12). The second of the two is refused here, where
  // the order of the inputs is known: a page sees it only in the next status
  two_fields_refused(sink, what, how) {
    if (sink === '1080i60' && this.opts.camapp_native_tra) throw new ValueError(`${what}: the sink 1080i60 and the scene's live view do not go together, the histogram of two fields is not modelled (docs/hle-gaps/4.9.md 4.9.12): ${how}`);
  }
  hdmi_input(action, sink = null) {
    if (!this.hdmi_port) throw new ValueError('hdmi: the session has no HDMI port (--hdmi on)');
    if (action !== 'plug' && action !== 'unplug') throw new ValueError(`hdmi: action ${show(action)} (plug, unplug)`);
    if (action === 'unplug') {
      if (sink !== null) throw new ValueError('hdmi unplug: takes no sink');
      if (!this.hdmi_plugged) throw new ValueError('hdmi unplug: the cable is out already');
      const lab = this.lab, tag = 'hdmi unplug';
      this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
      this.camapp?.sleeper?.wake(tag);
      const c0 = lab.uiin_codes.length;
      lab.cpu_store(HDMI_DOORBELL, (UNPLUG << 24) >>> 0);
      this.hdmi_plugged = false;
      this.hdmi_sink = null;
      return this.hdmi_settle(tag,
        { kind: 'hdmi', extra: () => ({ hdmi: this.hdmi_status(), uiin_codes: lab.uiin_codes.slice(c0).map(([, x]) => h8(x)) }) });
    }
    if (this.hdmi_plugged) throw new ValueError('hdmi plug: the cable is in already');
    if (this.scene?.liveview) this.two_fields_refused(sink, 'hdmi plug', 'turn the scene\'s live view off first');
    const lab = this.lab, tag = 'hdmi plug', made = sinkByName(sink ?? DEFAULT_SINK), edid = sinkEdid(made);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    this.camapp?.sleeper?.wake(tag);
    lab.sim.write(HDMI_WINDOW + EDID, edid);
    lab.sim.write(HDMI_WINDOW + W_EDID_LEN, pack('<I', edid.length));
    lab.sim.write(HDMI_WINDOW + W_DDC_REFUSE, pack('<I', made.ddc === false ? 0xffffffff : 0));      // (A-HDMINACK)
    const c0 = lab.uiin_codes.length;
    lab.cpu_store(HDMI_DOORBELL, (PLUG << 24) >>> 0);
    this.hdmi_plugged = true;
    this.hdmi_sink = sink ?? DEFAULT_SINK;
    // under control camapp 3 the component's TRA 588 opens the device and CapIod writes the output-device property
    // (16, then 17 at the second open): S-PROP follows its writes (camapp.mjs prop_follow, on for the whole session,
    // as the chain runs past the step), so that setOutputType's read (0x50abd8aa through 0x50ab651a) sees the HDMI
    // output and lays the GUI out for it (X: with the panel's value it prints "not connected to HDMI";
    // docs/hle-gaps/4.9.md 4.9.3, 4.1.md 4.1.23). The step ends with the second open done (hdmi_rest)
    const seen = new Set(this.camapp?.tra_native);
    return this.hdmi_settle(tag, { kind: 'hdmi', extra: () => {
      const rest = this.hdmi_rest(tag, seen);
      return { hdmi: this.hdmi_status(), uiin_codes: lab.uiin_codes.slice(c0).map(([, x]) => h8(x)), ...(rest.slices ? { output_rest: rest } : {}) };
    } });
  }
  // H-CHAINREST for the plug under control camapp 3. The application makes two output changes at a plug: TRA 588 opens
  // the HDMI device alone, and doHdmiAnotherConnectChange then asks for the HDMI device and the display in use together
  // (docs/hle-gaps/4.9.md 4.9.3). The settle ends between them, 2 to 3 ms before the second TRA 588, with that display
  // closed (X, E143, E146 and E147, from the shooting screen, the menu and playback): a plug as a session's first input
  // then reported a refused composite of the TFT. So lab time runs on in input_wait's slices until the opened word
  // names the HDMI device and another one and none of the step's TRA 588 is unanswered (a recording's other
  // transactions go on), at most HDMI_ANOTHER_MS; where no second change comes (S-PROP not following the first) the
  // step ends at the bound. seen: the transactions before the step. Returns {ns, slices, both}. The mutant
  // no-chain-rest leaves it out (test/test_hdmi.mjs hdmiCamapp3Session)
  hdmi_rest(label, seen) {
    const lab = this.lab, t0 = lab.lab_time(), limit = t0 + HDMI_ANOTHER_MS * 1000000;
    const both = () => {
      const opened = lab.sim.u32(D.OPENED_WORD) >>> 0;
      return !!(opened & D.HDMI_MASK) && !!(opened & ~D.HDMI_MASK) && !this.camapp.tra_native.some((x) => x[0] === TRA_OUTPUT_DEVICE && x[2] === null && !seen.has(x));
    };
    let slices = 0;
    if (!this.camapp?.native_tra || this.opts.mutant === 'no-chain-rest') return { ns: 0, slices };
    while (!both() && !this.power_off_due() && lab.lab_time() < limit) {
      try {
        this.elapse_to(lab.lab_time() + WAIT_SLICE_MS * 1000000, N.STEP_HOOKS * 4 + WAIT_SLICE_MS * N.WAIT_HOOKS_PER_MS);
      } catch (e) {
        if (e instanceof FirmwareError) throw new N.NavError(`${label}: H-CHAINREST: ${e.message.slice(0, 600)}\n` + this.diagnose());
        throw e;
      }
      this.wait_tick();
      slices += 1;
    }
    if (slices) this.chain_rests += 1;
    return { ns: lab.lab_time() - t0, slices, both: both() };
  }
  // The plug's and the unplug's HDMI_PLUG_MS. Under control camapp 3 in input_wait's slices, with the camera
  // application's deliveries between them. Under another camapp in one slice: there S-TRAACK answers the application's
  // TRA 588 at its exec and S-OUTDEV opens the device at a tick, while on the camera the exec returns after the open
  // (X, E146 under camapp 3: 588 at 120.3 ms after the plug, CapIod's open to 827.4, the sender's next step at 828.3).
  // One slice keeps that order one way, the open after the application's own work; in slices it hangs on where a tick
  // falls beside the exec. X, E146: a plug up to 10 ms after the start had the open run at the exec, the GUI went on to
  // SS_PLAY_SINGLE (0x505) and its unplug asked S-OUTDEV for device 1; 20 ms to 2 s after it, sliced or not, the GUI
  // stayed in 0x108 (docs/hle-gaps/4.9.md 4.9.6). The mutant hdmi-slices slices it there too
  hdmi_settle(tag, opts) {
    const t_ns = this.lab.lab_time() + HDMI_PLUG_MS * 1000000;
    if (this.camapp?.native_tra || this.opts.mutant === 'hdmi-slices') return this.input_wait(t_ns, tag, opts);
    return this.wait_until(t_ns, tag, true, opts);
  }
  // The camera's tilt (acc.mjs): roll and pitch in degrees, level (0, 0) at the start. ACC_MAIN takes the new sample at
  // its next cycle; the step waits TILT_MS of lab time (ROTATE_TILT_MS with --rotate on, and on the TG-5s, whose gauge
  // is the mean of its last 30 samples, D) and records the sample, the orientation with --rotate on and what the
  // gauge's getter reads then. heading (a TG body: its compass) is the way the lens points, degrees from north through
  // east, kept where null; the field at the compass follows all three (src/lab/tgsensors.mjs face)
  tilt_input(roll, pitch, heading = null) {
    if (this.acc === null) throw new ValueError(`tilt: ${MODEL} has no accelerometer in the lab (src/fw/models.mjs acc_native)`);
    if (heading !== null && !this.sensors) throw new ValueError(`tilt heading: ${MODEL} has no compass in the lab (src/fw/models.mjs field_sensors)`);
    if (heading !== null && !(heading >= 0 && heading < 360)) throw new ValueError(`tilt heading ${heading}: degrees from 0 to below 360`);
    this.acc.set(roll, pitch);
    this.sensors?.face(heading ?? this.sensors.heading, roll, pitch);
    const lab = this.lab, tag = `tilt ${roll} ${pitch}${heading === null ? '' : ` ${heading}`}`;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    return this.input_wait(lab.lab_time() + (this.acc.rotate || this.acc.chip ? ROTATE_TILT_MS : TILT_MS) * 1000000, tag, { kind: 'tilt', extra: () => ({ acc: this.acc.status(), gauge: this.acc.gauge() }) });
  }
  // a sound input reaches a movie's file without the audio hardware (docs/model-survey.md finding 205)
  movie_sound() { return this.audio_hw === null && !!this.lab && !!this.camapp && !!this.storage && movSound(this.lab.image) !== null; }
  // a plug in a jack (JACK_CODES), its switch at the entry's polarity; false on a body whose tables have none
  jack_in(code) {
    const c = BY_ID.get(`fw_${fx(code, 4)}`);
    return c.status !== 'not-wired' && this.bit_of(c.id) === c.uiin[5];
  }
  // The sound at the camera's sound input (S-SOUNDIN, soundin.mjs): a tone on each channel, or null for silence, from
  // the audio port's slot under way on; no lab time of its own. Without the audio hardware it is a movie recording's
  // sound alone, on the bodies whose file S-MOVFILE makes from it (movie_sound), with a gain of its
  // own (camapp.mjs movsound)
  sound_input(source) {
    if (this.audio_hw === null && !this.movie_sound()) throw new ValueError(`sound: this session has no audio hardware (--audio on, or auto where the body runs it: ${MODEL}, src/fw/models.mjs audio)${movSecond() && this.camapp && this.storage ? `, and the sound path of a movie recording is not found in ${MODEL}'s image (movieSound, src/fw/facts-audio.mjs)` : ''}`);
    const hw = this.audio_hw, on = new SoundIn(source, () => (hw ? hw.input_gain() : null)), src = on.source;
    const tag = src === null ? 'sound off' : `sound tone ${src.tone.join('/')} Hz level ${src.level.map((v) => v ?? 'off').join('/')} dB`;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-S-SOUNDIN`);
    if (this.audio_hw) this.audio_hw.port.sound = src === null ? null : on;
    this.sound_in = on;
    return this.end(tag, 'sound', [], [], { sound: src });
  }
  // The flash on the hot shoe (S-SHOEFLASH, shoeflash.mjs): one put on, or null to take it off, where the strobe's tasks
  // run (take.mjs H-STBINIT). The camera finds it, or misses it, at its next polls (every 250 ms or so); no lab time of
  // its own
  flash_input(flash) {
    const take = this.camapp?.take;
    if (!take?.stb_tids) throw new ValueError(`flash: nothing polls the hot shoe in this session (TAKE's tasks run with --take native or probe on ${E143_FAMILY.join(', ')}; this is ${MODEL})`);
    const src = flashSource(flash);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-S-SHOEFLASH`);
    take.shoe.set_flash(src);
    return this.end(src === null ? 'flash off' : `flash ${Object.entries(src).map(([k, v]) => `${k} ${v}`).join(' ')}`, 'flash', [], [], { flash: src });
  }
  // The percent of the body's pack now (S-BATTERY, battery.mjs): one that drains does not while the USB supply feeds
  // the camera
  battery_now() { return this.battery.now(this.lab.lab_time(), !!this.lab.scpu_dev?.supply); }
  // ... and as the play input battery sets it, for the power manager's next check to find; no lab time of its own
  battery_input(percent) {
    if (!this.battery.checks || this.battery.percent === null) throw new ValueError('battery: this session\'s power manager checks its battery at the start alone; start it with a battery (--battery PERCENT, OM_BATTERY)');
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new ValueError(`battery ${show(percent)}: a percent 0 to 100`);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-S-BATTERY`);
    this.battery.set(percent, this.lab.lab_time());
    return this.end(`battery ${percent}`, 'battery', [], [], { battery: { percent } });
  }
  // The play input heat: the IS controller's temperature (what camera; a session with --heat) or the pack's (what pack), for
  // the module's and the power manager's next measurement to find; no lab time of its own
  heat_input(what, value) {
    if (what !== 'camera' && what !== 'pack') throw new ValueError(`heat ${show(what)}: camera or pack`);
    const why = heatRefusal(!!this.opts.camapp_native_tra), unread = what === 'pack' ? packUnmeasured(this.heat, this.battery.checks) : null;
    if (why !== null) throw new ValueError(`${what === 'camera' ? 'heat' : 'pack-temp'}: ${why}`);
    if (what === 'camera' && !this.heat) throw new ValueError('heat: this session does not run the heat module; start it with --heat');
    if (unread !== null) throw new ValueError(`pack-temp: ${unread}`);
    temperatureOf(value);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${what === 'camera' ? 'S-CAMTEMP' : 'S-PACKTEMP'}`);
    (what === 'camera' ? this.heat.sensor : this.pack_temp).set(value, this.lab.lab_time());
    return this.end(`${what === 'camera' ? 'heat' : 'pack-temp'} ${value}`, 'heat', [], [], { heat: this.heat_doc() });
  }
  heat_doc() { return this.heat?.status() ?? { pack: this.pack_temp.status(this.lab.lab_time()) }; }
  // The phone's position (S-PHONEPOS, phonepos.mjs), on the bodies whose image converts one and whose TAKE makes its own
  // fills of the shot; no lab time of its own. position_refusal: why this session takes none, or null
  position_refusal() {
    if (!this.storage?.rec?.own_fills()) return `${MODEL}'s pictures do not take one in the lab: without TAKE's own fills of the shot (with a card) nothing puts it into the file`;
    this.phone_places ??= PhonePosition.placesOf(this.lab.image);
    return this.phone_places ? null : `no conversion of a phone's position in ${MODEL}'s image`;
  }
  position_input(inp) {
    const no = this.position_refusal();
    if (no) throw new ValueError(`position: ${no}`);
    const want = positionOf(inp), ble = this.opts.ble ?? 'none';
    if (ble === 'phone') {                                                 // the peer's records, taken by the camera's own handler
      const peer = this.ble_peer();
      peer.position(want);
      const rec = this.ble_wait(`position ${want.state === 'fix' ? `${want.lat} ${want.lon}` : want.state}`, BLE_ANSWER_MS, () => true, null, peer);
      this.phone_pos ??= new PhonePosition(this.lab, this.phone_places);
      this.phone_pos.last = want; this.phone_pos.by_peer = true;
      rec.position = { ...want, camera: this.phone_pos.block() };
      return rec;
    }
    if (ble !== 'none') throw new ValueError(`position: the peer of this session's Bluetooth is a remote (--ble ${ble}), and a phone gives a position`);
    this.phone_pos ??= new PhonePosition(this.lab, this.phone_places);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-S-PHONEPOS`);
    const position = this.phone_pos.input(want);
    return this.end(`position ${position.state === 'fix' ? `${position.lat} ${position.lon}` : position.state}`, 'position', [], [], { position });
  }
  // The card in a slot (a body with the file system native and its HLS side, src/fw/models.mjs card_fs.hls): 'remove'
  // takes it out (S-SDCARD's card answers no command), 'insert' puts the same card back. The slot's card
  // switch changes as a body's does (S-KEYBITS' bit of UI_IN's group, which UI_IN decodes natively and the file
  // layer's callback takes), and S-MEDIA (media.mjs) runs the media manager's part of the change in the step; then
  // CARD_MS of lab time. slot: 1 (the default), or 2 on a body whose second slot the lab models (card_fs.second_slot):
  // 'insert' into the empty second slot puts a new blank card there (size: its capacity in GiB, the default card's
  // when null), which the host keeps for the player's next sessions where it can (env.card2's put); with the slot's
  // card the card-detect pin changes too (storage.mjs S-SDCARD). 'lock' and 'unlock' move the switch on the side of a
  // card that is out (card_lock)
  card_input(action, slot = 1, size = null) {
    const st = this.storage, media = this.camapp?.media ?? null;
    if (!st || !media) throw new ValueError(`card: ${MODEL} has no card in the lab with its file system and its HLS media side (src/fw/models.mjs card_fs)`);
    const lock = action === 'lock' || action === 'unlock';
    if (action !== 'remove' && action !== 'insert' && !lock) throw new ValueError(`card: action ${show(action)} (remove, insert, lock, unlock)`);
    if (slot !== 1 && !(slot === 2 && st.second)) throw new ValueError(`card: slot ${show(slot)} (${st.second ? '1, 2' : '1: the lab models one card slot on this body'})`);
    const drive = slot - 1, at = drive ? ' (slot 2)' : '';
    let card = st.card_of(drive);
    if (size !== null && !(action === 'insert' && card === null)) throw new ValueError(`card ${action}${at}: a size is a new card's, for an insert into the empty second slot`);
    if (lock) return this.card_lock(action, drive, card, at);
    if ((action === 'remove') !== !!card?.present) throw new ValueError(`card ${action}${at}: the card is ${card?.present ? 'in' : 'out of'} the slot already`);
    if (media.busy()) throw new ValueError(`card ${action}${at}: the media layer is busy (a format or a card change runs)`);
    // (E139 and E125: the HLS side's facts read the first slot's switch and media kind alone, src/fw/facts.mjs
    // mediaHls, so the second slot's change at run time is not modelled there; docs/hle-gaps/4.8.md 4.8.17. E134's
    // second slot comes from src/fw/models.mjs card_fs.hls_second, 4.8.34)
    if (!media.f.slots[drive]) throw new ValueError(`card ${action}${at}: ${slot2Refusal()}`);
    if (action === 'insert' && drive === 0 && card.locked && card.data.size === 0) throw new ValueError('card insert: the card is locked and blank: the firmware cannot format it, and the lab\'s first slot runs no unformatted card (S-CARD); unlock it first');
    const sw = media.f.slots[drive].switch, tag = `card ${action}${drive ? ' 2' : ''}`, lab = this.lab;
    if (card === null) {                                                           // a new card for the second slot
      try { card = new SdCard(size === null ? {} : { sectors: cardSectors(size) }); } catch (e) {
        if (!(e instanceof RangeError)) throw e;
        throw new ValueError(`card ${action}${at}: size ${show(size)}: ${e.message}`);
      }
      card.remove();
      st.put_card(card);
      lab.env.card2?.put?.(card);
    }
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    this.camapp?.sleeper?.wake(tag);
    if (action === 'remove') card.remove(); else card.insert();                 // S-SDCARD
    if (st.f.slots && !this.ioexp_task) st.detect_pins();                          // its card-detect pin
    st.protect_pins();                                                             // and its write-protect pin
    const g = this.card_switch(sw, action === 'insert');                           // the card switch, S-KEYBITS
    const [codes] = this.push_group(g);
    if (st.f.slots && this.ioexp_task) st.detect_pins();                           // (the chip's pin, moved by the push)
    st.protect_check();
    this.camapp.pump();                                                            // S-MEDIA's change, in the step
    return this.input_wait(lab.lab_time() + CARD_MS * 1000000, tag,
      { kind: 'card', extra: () => ({ card: st.status(), slot: st.slot(drive), media: media.status(), uiin_codes: codes.map(h8) }) });
  }
  // Whether files can be put on the first slot's card now (the Player's cardput input): thrown with the reason if not
  card_put_check() {
    const st = this.storage, media = this.camapp?.media ?? null;
    if (!st || !media) throw new ValueError(`cardput: ${MODEL} has no card in the lab with its file system and its HLS media side (src/fw/models.mjs card_fs)`);
    if (!media.f.slots[0]) throw new ValueError(`cardput: ${MODEL}'s HLS media side has no card switch here: the camera cannot be told of new files`);
    // (a card reader's slot has the contact too, and a computer writes nothing on such a card)
    if (st.card.locked) throw new ValueError('cardput: the card\'s lock switch is set, so no file is put on it: unlock it while it is out of the slot (card remove, card unlock)');
  }
  // Files put on the first slot's card while the camera runs (src/lab/cardfs.mjs cardPut's list, checked and the card at
  // rest: Player.card_put), as a user does it with a card reader: the card out of the slot, the files written, the card
  // in again, each change by the card switch (card_input), so the firmware unmounts the volume, mounts it again and
  // reads the new files itself, and nothing it holds of the old volume is written over them. A card already out gets
  // the files and stays out. Written to a copy first: a blank or full card, a name refused or taken (unless replace)
  // leaves the camera and the card as they were. The step's record is the insertion's, with cardput: {files, inserted, playback}
  card_put(files, { replace = false } = {}) {
    const st = this.storage, card = st.card, was_in = card.present, opts = { replace, names: st.f.names };
    let done;
    try { done = cardPut(new SdCard({ sectors: card.sectors, data: card.data.snapshot() }), files, opts); } catch (e) {
      if (!(e instanceof CardFsError)) throw e;
      throw new ValueError(`cardput: ${e.message}`);
    }
    const put = done.map((r, i) => ({ path: r.path, size: r.size, sha256: files[i].sha256, replaced: r.replaced }));
    if (was_in) this.card_input('remove');
    cardPut(card, files.map((f, i) => ({ ...f, path: put[i].path })), opts);
    for (const f of put) if (f.replaced) this.camapp.card_replaced(f.path);
    // playback: whether this session's playback decodes a picture (playmod.mjs), or names and counts it alone
    const cardput = { files: put, inserted: was_in, playback: !!this.camapp.play_native };
    if (was_in) return { ...this.card_input('insert'), cardput };
    const tag = 'cardput';
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    return this.end(tag, 'card', [], [], { cardput, card: st.status(), slot: st.slot() });
  }
  // The lock switch on the side of a slot's card, moved with the card out of the slot, as on a camera: no lab time and
  // nothing for the firmware, which reads the switch's pin at the card's next init (docs/hle-gaps/4.8.md 4.8.50)
  card_lock(action, drive, card, at) {
    const why = lockRefusal(drive), locked = action === 'lock';
    if (why !== null) throw new ValueError(`card ${action}${at}: ${why}`);
    if (card === null) throw new ValueError(`card ${action}${at}: the slot has had no card (card insert puts one in)`);
    if (card.present) throw new ValueError(`card ${action}${at}: the card is in the slot; its lock switch is moved while it is out (card remove)`);
    if (card.locked === locked) throw new ValueError(`card ${action}${at}: the card is ${action}ed already`);
    const tag = `card ${action}${drive ? ' 2' : ''}`;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    card.locked = locked;
    this.lab.harvest();
    return this.end(tag, 'card', [], [], { slot: this.storage.slot(drive) });
  }
  // a card switch's bit in S-KEYBITS' image of its UI_IN group (the switch's entry of CONTROLS), at the level of a
  // card in the slot or of none; returns the group
  card_switch(sw, present) {
    const c = CONTROLS.find((x) => x.kind === 'fwswitch' && x.uiin?.[3] === sw);   // (a row not wired has none)
    if (!c) throw new ValueError(`card: no UI_IN switch control for the card switch 0x${fx(sw, 4)}`);
    const [g, b, bit, , , pol] = c.uiin;
    this.producer_image(g);
    set_bit(this.images[g], b, bit, present ? pol : 1 - pol);
    return g;
  }
  // the port as the lab sees it: the cable, the E-DDC reads the sink answered (and those it refused, if any), the
  // driver's EDID state, the SCDC writes the sink did not acknowledge and, once the firmware opened the HDMI device,
  // the channel's timing (DisplayLab.hdmi_line); the sink's name where it is not the default one
  hdmi_status() {
    if (!this.hdmi_port) return null;
    const lab = this.lab, [address, bytes] = MODEL_INFO.hdmi.state, b = lab.sim.read(address, bytes);
    let state = 0;
    for (let i = bytes - 1; i >= 0; i--) state = state * 256 + b[i];
    const refused = lab.sim.u32(HDMI_WINDOW + W_DDC_REFUSED);
    return { cable: lab.sim.u32(HDMI_WINDOW + W_CABLE) ? 'in' : 'out', ...((this.hdmi_sink ?? DEFAULT_SINK) !== DEFAULT_SINK ? { sink: this.hdmi_sink } : {}), ddc_reads: lab.sim.u32(HDMI_WINDOW + W_DDC_READS), ...(refused ? { ddc_refused: refused } : {}), edid_state: `0x${state.toString(16)}`,
      scdc_writes: lab.sim.u32(HDMI_WINDOW + W_SCDC_WRITES), ...(lab.line_ns.has('hdmi') ? { open: lab.line_ns.get('hdmi') } : {}) };
  }
  bit_of(cid) {
    cid = controlId(cid);
    const c = BY_ID.get(cid);
    if (c === undefined) throw new KeyError(show(cid));
    if (c.status === 'not-wired') throw new PlayError(`${c.name}: not wired (${c.reason})`);
    const [g, b, bit] = c.uiin;
    this.producer_image(g);
    return switch_level(c, (this.images[g][b] >> bit) & 1);          // (its own inverse)
  }
  // A dial's detents: with H-ENCINIT (this.encoder, src/lab/encoder.mjs) each a turn of the dial's encoder channel
  // (A-ENC-1), the block's IRQ's handler and the encoder reader natively; else (H-DIALSTEP) per detent the
  // firmware's counter writer 0x5014bae6(dial id, +1 / -1). UI_IN's dial step posts the dial id natively, and the camera
  // application turns it into the GUI's input. A detent whose counter word the GUI does not read ends the input
  // (dial_unread), but not where the GUI is in a timed wait (gui_busy: a step of a paused movie, about 0.1 s): it comes
  // to the message then and reads what the detents have counted so far (X, docs/hle-gaps/4.8.md 4.8.58), nor where the
  // turn closes the mode name's screen, which takes it as a key without a look at the counter: the count stays for the
  // next turn, as the firmware leaves it (X on E118, E130, E140 and E142; docs/hle-gaps/4.3.md 4.3.124).
  dial_input(which, detents) {
    const c = typeof which === 'string' ? BY_ID.get(`${which.toLowerCase()}_dial`) : undefined;
    if (c?.kind !== 'dial') throw new ValueError(`dial ${show(which)}: ${CONTROLS.filter((x) => x.kind === 'dial').map((x) => x.id.replace(/_dial$/, '')).join(', ')}`);
    if (c.status === 'not-wired') throw new PlayError(`${c.name}: not wired (${c.reason})`);
    if (!detents) throw new ValueError('dial: detents != 0');
    const tag = `${which.toUpperCase()}${detents > 0 ? '+' : ''}${detents}`;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
    this.camapp?.sleeper?.wake(tag);
    const lab = this.lab;
    const [dial_id, row_slot] = c.dial;
    // with H-ENCINIT the slot is the dial's row of the firmware's dial table (E147's main and sub at 0 and 1), else CONTROLS'
    // (a dial with no channel of the block, E118's grip 1 sub dial, has the writer there too)
    const encoder = this.encoder?.takes(dial_id) ? this.encoder : null, slot = encoder ? encoder.slot(dial_id, PlayError) : row_slot;
    // the slot's two counter words (nav.mjs dialSlots; the mutant: E143's 16-byte slots on every body)
    const slots = N.dialSlots(lab.image), words = this.opts.mutant === 'dial-stride16' ? slots.base + 16 * slot + 8 : slots.words(slot);
    const word = words + (detents > 0 ? 0 : 2);
    const posted = [];
    let codes = [], unread = null;
    const nabs = Math.abs(detents);
    for (let k = 0; k < nabs; k++) {
      const n0 = lab.uiin_codes.length, named = lab.state() === STATE_MODE_NAME && this.opts.mutant !== 'dial-named';
      if (encoder) {
        const asleep = this.sleeping(), taken = encoder.detent(dial_id, detents > 0 ? 1 : -1, PlayError);
        if (asleep) this.wake_run(`dial ${which}, asleep`); else this.settle(`dial ${which} detent`);
        const why = taken();
        if (why) throw new PlayError(`dial ${which}, detent ${k + 1} of ${nabs}: H-ENCINIT: ${why}`);
      } else {
        lab.call(DIAL_WRITE, { d0: dial_id, d1: (detents > 0 ? 1 : -1) >>> 0 }, null, null, 200000);
        this.settle(`dial ${which} detent`);
      }
      const got = lab.uiin_codes.slice(n0).map(([, x]) => x);
      codes = codes.concat(got);
      for (const code_ of got) {
        const [idx] = this.keymap(code_);
        if (idx !== null && this.opts.mutant !== 'dial-unread') { this.event(idx); posted.push(idx); }
      }
      const left = lab.sim.read(words, 4);
      if (left.some((x) => x) && !this.gui_busy() && !(named && lab.state() !== STATE_MODE_NAME)) {
        lab.sim.write(words, new Uint8Array(4));
        unread = `dial ${which}: the GUI did not read the counter word ${h8(words)} (${bytesHex(left)}) after detent ${k + 1} of ${nabs} ` +
          `(UI_IN posted ${show(got.map(h8))}); the words are cleared, the input not taken`;
        break;
      }
    }
    return this.end(tag, 'dial', posted, [], { dial: { slot, word: h8(word), count: 1, path: encoder ? 'encoder' : 'writer' },
      uiin: codes.map((x) => ({ code: h8(x), ev: this.tables.ev_name(x) })), dial_unread: unread });
  }
  // LV button / eye sensor (M10B): a live switch with the GUI told. The eye sensor's state is the display the user
  // looks at (asked), the shown device but where the application shows its own: with no value it changes it, value 1 / 0
  // asks for the EVF / the TFT; LV switches to the other device, on an adjust screen (output_held) and with an output
  // the application has fixed (output_fixed) from the one asked.
  display_input(cid, value = null) {
    const c = BY_ID.get(cid);
    if (c.status === 'not-wired') throw new ValueError(`${c.name}: not wired (${c.reason})`);
    let want;
    if (cid === 'eye') {
      const v = typeof value === 'boolean' ? +value : value;       // a boolean counts as 0 or 1
      if (v !== null && v !== 0 && v !== 1) throw new ValueError(`eye: value ${show(value).slice(0, 40)} (0 or 1)`);
      const near = v === null ? (this.eye_word() ?? this.asked) !== 'evf' : v === 1;
      want = near ? 'evf' : 'tft';
    } else {
      if (value !== null) throw new ValueError('lv: a button, it takes no value');
      want = (this.output_held() === null && !this.output_fixed() ? this.device : this.asked) === 'tft' ? 'evf' : 'tft';
    }
    if (this.camapp?.sleeper?.asleep) {
      // A-STANDBY-1: the press of LV wakes the camera and does no more, as a key's (4.7.63: OK); the eye sensor's change
      // wakes it and counts once the application is back from the sleep's own panel (E144, E148: 309) on a screen, where
      // the switch's re-entry has one to come back to
      const tag = `${cid} (wake)`;
      this.begin(`${String(this.steps.length).padStart(2, '0')}-${tag}`);
      this.camapp.sleeper.wake(cid);
      this.follow_output();
      const rec = this.end(tag, 'display', [], [], { device: this.device });
      if (cid === 'lv') return rec;
      const shown = () => this.lab.panels.at(-1)?.[1] ?? 0, slept = shown(), t0 = this.lab.lab_time();
      while ((shown() === slept || !shown() || !this.gate_open()) && this.lab.lab_time() - t0 < WAKE_LIMIT_NS) this.idle_slice(this.lab.lab_time() + WAKE_SLICE_NS);
    }
    // the sensor's own state away from the one asked for, though the display is the one asked for: an eye input the
    // application ignored (native_switch, property 1947 at 0), whose end reaches the sensor alone
    const word = cid === 'eye' ? this.eye_word() : null;
    if (word !== null && word !== want && want === this.device) return this.eye_input(want, cid);
    if (want === this.device && want === this.asked) {
      this.begin(`${String(this.steps.length).padStart(2, '0')}-${cid} (no change)`);
      return this.end(`${cid}: already ${want}`, 'display', [], [], { device: want });
    }
    if (this.device !== this.asked || this.output_held() !== null || this.output_fixed() || this.keeps_evf(want)) return this.eye_input(want, cid);
    return this.live_switch(want, cid);
  }
  // under control camapp 3 the display the eye sensor's state stands for ('evf': an eye at the finder), null at neither
  eye_word() {
    if (!this.camapp?.native_tra) return null;
    const word = this.lab.sim.read(EYE_WORD, 1)[0];
    return Object.keys(EYE_STATE).find((k) => EYE_STATE[k] === word) ?? null;
  }
  // the display an adjust screen holds ('tft' or 'evf'), or null: getOutputDisplay's flags (src/fw/facts.mjs outputHolds;
  // docs/hle-gaps/4.9.md 4.9.11). EVF Adjust shows itself in the viewfinder and Monitor Adjust on the monitor, whichever
  // the user looks at: the flags go before the monitor position and the eye sensor, by which it answers again at the end
  output_held() {
    if (this.lab === null || isUnmapped(OUTPUT_DISPLAY)) return null;
    const h = (this._holds ??= outputHolds(this.lab.image, OUTPUT_DISPLAY)), on = (a) => a !== null && this.lab.sim.u32(a) === 1;
    return on(h.external) || on(h.internal) ? 'evf' : on(h.monitor) ? 'tft' : null;
  }
  // whether the application has fixed its output (facts-controls.mjs fixedOutput: the menu's TFT on ten bodies):
  // getOutputDisplay answers that word whatever the eye sensor says, so an eye or LV input is the eye's state alone
  // (docs/hle-gaps/4.9.md 4.9.13). Never under control camapp 3, nor with the mutant menu-keeps-evf
  output_fixed() {
    const at = this.camapp?.fixed_output ?? null;
    return at !== null && this.opts.mutant !== 'menu-keeps-evf' && this.lab.sim.u32(at) !== 0;
  }
  // whether the application would stay on the EVF with the eye off the finder: with the monitor turned to the body
  // the menu and playback are the EVF's whatever the eye sensor says. Asked of getOutputDisplay with that eye state;
  // under control camapp 3 the switch itself ends so (native_switch)
  keeps_evf(want) {
    if (want !== 'tft' || this.camapp === null || this.camapp.native_tra || this.monitor_position() === null || this.monitor_takes_evf()) return false;
    const lab = this.lab, eye = lab.sim.read(EYE_WORD, 1), asked = this.asked;
    lab.sim.write(EYE_WORD, Uint8Array.of(lookup(EYE_STATE, want)));
    this.asked = want;
    try { return this.output_choice() === 'evf'; } finally { this.asked = asked; lab.sim.write(EYE_WORD, eye); }
  }
  // The eye or LV input while the application shows the display it has chosen itself (follow_output: the monitor closed
  // and the menu up, the USB cable in, an adjust screen): only the eye sensor's state is the input (H-EYESTATE), and
  // what the application makes of it is followed at the step's end
  eye_input(want, cid) {
    const busy = this.gui_busy();
    if (busy) throw new ValueError(`display switch refused: ${busy}`);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${cid} (the eye sensor alone)`);
    this.asked = want;
    const eye = this.set_eye(lookup(EYE_STATE, want));
    this.settle(`${cid} ${want}`);
    this.camapp?.pump();
    this.chain_rest(`${cid} ${want}`);
    this.follow_output();
    const kept = this.device !== want ? { switch_unmade: `${cid}: the application keeps its own output, ${this.output_off() ? 'none' : `the ${this.device}`}` } : {};
    return this.end(`${cid} -> ${want} asked`, 'display', [], [], { device: this.device, eye, ...kept });
  }
  // what getOutputDisplay answers now: 'tft', 'evf' or 'none' (camapp.mjs S-OUTDISP's hook on the way), else its number
  output_choice() {
    const d0 = this.lab.call(OUTPUT_DISPLAY, {}, null, null, 20000).d0 >>> 0;
    return d0 === OUTPUT_NONE ? 'none' : OUTPUT_OF.get(d0) ?? d0;
  }
  // The display the firmware shows, where it is not the one the lab shows: the application changes its output without
  // an eye or LV input too. X: with the monitor closed (turned to the body, no output) MENU and PLAY open the EVF and
  // the way back to the shooting screen closes it (E143, E147: the opened word 2, the property 8, then 0 and 0); the USB
  // cable's plug with the eye at the finder opens the TFT; EVF Adjust and Monitor Adjust open their own display and go
  // back at their end (output_held; E143, E146, E147, E148). Under control camapp 3 the firmware has opened the device
  // itself; else the request is S-TRAACK's, which writes the property and has the asking task open the device (camapp.mjs
  // open_output), and H-RESEND follows here, as after live_switch's OPEN. With no output the display of the last input stands (dark_frame). Called at a step's end
  // and after an idle slice; returns whether it changed something. The mutant output-unfollowed leaves it out
  follow_output() {
    const lab = this.lab, prop = lab.props.get(lab.prop_device);
    if (!this.camapp?.started || this.opts.mutant === 'output-unfollowed') return false;
    const want = prop === 0 ? this.asked : Object.keys(D.DEVICE).find((d) => D.DEVICE[d].prop === prop);
    if (want === undefined) return false;                                    // (the HDMI output's)
    const open = prop !== 0 && lab.device !== want;
    if (this.camapp.native_tra) {
      if (prop !== 0 && (lab.sim.u32(D.OPENED_WORD) >>> 0) !== D.DEVICE[want].mask) return false;      // (not yet open)
      if (open) lab.device = want;
    } else if (prop !== 0) {
      const opened = this.camapp.opened_output === want;                     // within the request (camapp.mjs open_output)
      // the DISPLAY task still at that OPEN: an idle slice may end inside it, before the driver has the device running
      // (D: E137 0x5015f629, the last thing the command does). A palette request then is put off by the display manager
      // (E137 0x502bf176, 0x502bd90c), so the change is followed once the task is back at its receive. The
      // mutant output-early follows it at once, and leaves a playback picture on the display it was drawn for
      if (opened && lab.display_task && !lab.display_task.waiting && this.opts.mutant !== 'output-early') return false;
      this.camapp.opened_output = null;
      if (open) lab.open(want); else if (opened) lab.drain_display_change();
      if ((open || opened) && !D.K3) lab.resend_palettes(want);
    }
    const changed = want !== this.device || open;
    this.device = want;
    if (changed) this.outputs_followed += 1;
    if (prop !== 0 && this.scene?.liveview && (this.lv_waits || (this.lv !== null && this.lv.device !== want))) this.scene_return();
    // a playback picture drawn on the display before, or put off by scene_playview
    if (changed && prop !== 0 && !this.camapp.native_tra && this.opts.mutant !== 'output-early') this.playview_again();
    return changed;
  }
  // CapIod is about to open the panel of the output-device property it writes (control camapp 3): the A15 brackets of the
  // panel's channel start again, as at the lab's own OPEN
  output_change(prop) {
    const dev = Object.keys(D.DEVICE).find((d) => D.DEVICE[d].prop === prop);
    if (dev !== undefined && dev !== this.device) this.lab.native_open_begin(dev);
  }
  // a start on the EVF, on the bodies whose application fixes the monitor for PLAY and MENU (camapp.mjs start): the eye
  // is at the finder from the application's start. With the state at 0 PLAY fixes the monitor; S-OUTDISP then answers
  // for the EVF only until that
  eye_at_start() { this.set_eye(EYE_STATE.evf); }
  // H-EYESTART (src/lab/eye.mjs): the eye sensor's driver. E143 and E146: where its pin set-up and its chip's bus are
  // there (the bus and the deferred calls come with the body IO expander's task, H-IOEXPTASK). The nine bodies whose
  // driver polls (E147, E144 and seven more): where PER_SIO's channel map is set (H-SIOMAP), after S-SIOIIC on a body
  // with devices of its own (own: that place). Else H-EYESTATE's setter or S-EYEWORD
  eye_bring_up(own = false) {
    // (no-prompt-rest too: with the driver's event the clock prompt ends before a switch would wait for it,
    // H-PROMPTREST)
    if (['no-eyedriver', 'no-prompt-rest'].includes(this.opts.mutant)) return;
    const { image } = this.lab, f = !own && this.ioexp_task ? eyeFact(image) : null;
    if (f) this.eye_sensor = new EyeSensor(this, f, EYE_WORD, EYE_STATE);
    else {
      const p = this.sio_map && own === !!MODEL_INFO.sio_devices ? eyePollFact(image) : null;
      if (!p) return;
      this.eye_sensor = new EyePoll(this, p, EYE_WORD, EYE_STATE);
    }
    this.eye_sensor.bring_up();
  }
  // H-EYEPIN, S-EYEPROX, H-EYESTATE or S-EYEWORD: the eye sensor's state (EYE_STATE's), as the switch sets it
  set_eye(state) {
    const lab = this.lab;
    if (this.eye_sensor) return this.eye_sensor.set(state);        // H-EYEPIN, S-EYEPROX
    if (isUnmapped(EYE_SET)) {
      // S-EYEWORD (kind 3, and E140 and E130 without the driver): the eye-state setter is not placed there, so the lab
      // writes the state word the setter writes on E143 (EYE_WORD, placed); nothing native to check it against
      // (docs/hle-gaps/4.9.md 4.9.4). A change is published as their eye driver's update publishes it and E143's setter
      // does, the module event EYE_EVENT with the state as its argument (D; 4.9.5, and for E140 and E130
      // docs/model-survey.md finding 170): the application's EV_EYESENSOR_STATUS, whose dispatch ends the start's
      // clock prompt within the step on kind 3. The mutant k3-no-eye-event leaves the event out
      const changed = lab.sim.read(EYE_WORD, 1)[0] !== state;
      lab.sim.write(EYE_WORD, Uint8Array.of(state));
      if (changed && this.opts.mutant !== 'k3-no-eye-event') lab.call(MODULE_EVENT_PUBLISH, { d0: EYE_EVENT, d1: state, a0: 0 }, null, null, 20000);
      this.eye_word_writes = (this.eye_word_writes ?? 0) + 1;
      return state;
    }
    lab.call(EYE_SET, { d0: state }, null, null, 20000);
    const eye = lab.sim.read(EYE_WORD, 1)[0];
    if (eye !== state) throw new PlayError(`H-EYESTATE: ${h8(EYE_SET)}(${state}) left ${h8(EYE_WORD)} = ${eye}`);
    return eye;
  }
  // ---- M10B: live display switches
  // null when the GUI task waits at its message receive, else why it does not.
  gui_busy() {
    if (this.opts.mutant === 'gui-busy-unchecked') return null;    // a busy GUI task not refused
    const lab = this.lab, tid = lab.gui_tid;
    if (lab.nk.timed_waiters().includes(tid)) {
      return `the GUI task ${tid} is in the kernel's timeout queue (dly_tsk or a timed wait), not at its message receive, so it would not take 131; ${GUI_BUSY_NOTE}`;
    }
    return null;
  }
  // The GUI task and the camera application's event tasks that are in the kernel's timeout queue now (dly_tsk or a
  // timed wait): the tasks a display switch's re-entry and the application's start run on.
  chain_sleepers() {
    const lab = this.lab, timed = lab.nk.timed_waiters();
    return [lab.gui_tid, ...(this.camapp?.event_tids() ?? [])].filter((t) => t !== null && timed.includes(t));
  }
  // what those tasks wait for: the wait's kind and object of each control block (D: src/lab/appwait.mjs)
  chain_waits() {
    const { sim, nk, gui_tid } = this.lab, at = (t, o) => sim.u32(nk.tcb(t) + K.TCB_STATE + o) >>> 16;
    return [gui_tid, ...(this.camapp?.event_tids() ?? [])].filter((t) => t !== null).map((t) => `${t}:${at(t, 0)}:${at(t, 4)}`).join();
  }
  // H-CHAINREST (a body whose touch wake sleeps, chain_sleeps, src/lab/nav.mjs: E146, E147): inside a step whose post-condition is
  // the end of a chain those tasks run (the display switch's re-entry, under control camapp 3 the application's own
  // output change, the application's start; since 2026-12-05 also camapp.tick after it delivered a reply or a timed
  // post, the chain that started, docs/hle-gaps/4.1.md 4.1.39), lab time runs on in CHAIN_SLICE_NS slices while one
  // of them sleeps, the stand-ins' replies delivered after each slice as after an input (camapp.pump: S-DISPQ's,
  // S-MODACK's), at most CHAIN_LIMIT_NS. A settle runs the firmware at one lab time, so a
  // chain with a sleep in it is not at its end when the settle returns: E146's and E147's touch driver sleeps 1 ms
  // after it wakes the controller, at the end of the panel's open, of its close and of each set of the gesture mask
  // (D: the OlyTaSS after the write of the controller's power mode register, which E143's wake does not have, read by
  // src/fw/facts.mjs touchWake; docs/hle-gaps/4.4.md 4.4.4, 4.4.5), so their TFT start ended at the power-on state
  // with no frame and their switch to the TFT before the re-entry (X). Returns {ns, slices, asleep: the tasks still
  // asleep at the bound}; a body whose wake does not sleep, and a chain none of the tasks sleeps in, gets no lab time
  // (slices 0). The mutant no-chain-rest leaves it out (test/test_dispswitch.mjs's control).
  chain_rest(label) {
    const lab = this.lab, t0 = lab.lab_time();
    let slices = 0;
    if (!this.chain_sleeps() || this.opts.mutant === 'no-chain-rest') return { ns: 0, slices, asleep: [] };
    while (this.chain_sleepers().length && lab.lab_time() - t0 < CHAIN_LIMIT_NS) {
      try {
        lab.lt.elapse_until(lab.lab_time() + CHAIN_SLICE_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), (this.settle_hooks ?? N.STEP_HOOKS) + N.WAIT_HOOKS_PER_MS);
      } catch (e) {
        if (e instanceof FirmwareError) throw new N.NavError(`${label}: H-CHAINREST: ${e.message.slice(0, 600)}\n` + this.diagnose());
        throw e;
      }
      this.camapp?.pump();
      slices += 1;
    }
    if (slices) this.chain_rests += 1;
    return { ns: lab.lab_time() - t0, slices, asleep: this.chain_sleepers() };
  }
  // H-CHAINREST for the application's own output change (native_switch) where one of its transactions waits for a device:
  // during a recording with the headphone jack empty, as a session starts, the change's TRA 672 has no answer when the
  // settle returns, and the output change follows it (672's result, then 588 and 1061; X, E143, with the audio hardware
  // on). Runs only where the step has made no change yet and one of its transactions is unanswered: lab time in
  // CHAIN_SLICE_NS slices, the stand-ins' replies after each, until the change is there and none is unanswered, at most
  // CHAIN_LIMIT_NS; a change that has not come by then fails the switch's check. seen: the transactions before the
  // step; changed: () => the output change is there. Returns {ns, slices}. The mutant no-chain-rest leaves it out
  // (test/test_eyeplay.mjs)
  // It runs too where the change has not been made and one of the chain's tasks stands in another wait than before the
  // step (stood: chain_waits() then): within a second of a movie recording's start, with the menu opened and closed, the
  // GUI's task of E146 waits for the DISPLAY task's answer (its receive from queue 0x109 below 0x508000cc), and the
  // DISPLAY task for its device (flag 0x103, 1 s at most), when the settle returns (X; test/test_walkfound.mjs)
  tra_rest(label, seen, changed, stood = null) {
    const lab = this.lab, t0 = lab.lab_time();
    const waiting = () => this.camapp.tra_native.some((x) => x[2] === null && !seen.has(x)) || (stood !== null && !changed() && this.chain_waits() !== stood);
    let slices = 0;
    if (changed() || !waiting() || this.opts.mutant === 'no-chain-rest') return { ns: 0, slices };
    while ((!changed() || waiting()) && lab.lab_time() - t0 < CHAIN_LIMIT_NS) {
      try {
        lab.lt.elapse_until(lab.lab_time() + CHAIN_SLICE_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), (this.settle_hooks ?? N.STEP_HOOKS) + N.WAIT_HOOKS_PER_MS);
      } catch (e) {
        if (e instanceof FirmwareError) throw new N.NavError(`${label}: H-CHAINREST: ${e.message.slice(0, 600)}\n` + this.diagnose());
        throw e;
      }
      this.camapp.pump();
      slices += 1;
    }
    this.chain_rests += 1;
    return { ns: lab.lab_time() - t0, slices };
  }
  // H-PROMPTREST: a display switch at the start's clock prompt ends with the prompt back or gone, not between the two.
  // The re-entry puts the prompt away (ShowPanelEx(0)); the GUI builds it again at the application's display information,
  // message 0xf001. On E144 and E134 the application sends that within the step, from the event it posts at the display
  // change's end (E134 0x0900001d after 0x04000018, X). On E137, E125, E140 and E130 that change's end sends nothing,
  // and the message comes with the application's own timer CBK_TIMER_DISP_INFO_SEND, which sends it every 200 ms while
  // the prompt is up, with or without a switch (E137 0x50c422f7 posts 0x0300006a; X on the four: 66 to 80 ms after the
  // ShowPanelEx(0)). So where the step ends with no panel up, lab time runs on in slices, the stand-ins'
  // replies after each as after an idle slice, until a panel is up, at most PROMPT_LIMIT_NS; a prompt that has not come
  // back by then fails the switch's check. Returns {ns, slices}. The mutant no-prompt-rest leaves it out
  // (docs/hle-gaps/4.9.md 4.9.10; test/test_eyeswitch.mjs)
  prompt_rest(label, panel0) {
    const { lab } = this;
    if (panel0 !== DATE_PROMPT_PANEL || this.opts.mutant === 'no-prompt-rest') return { ns: 0, slices: 0 };
    const rest = this.slices_while(() => lab.panels.at(-1)?.[1] === 0 && lab.state() === STATE_SHOOTING, `${label}: H-PROMPTREST`);
    if (rest.slices) this.prompt_rests += 1;
    return rest;
  }
  // H-RETURNREST: with the eye sensor's driver (H-EYESTART) the application takes the eye's event before the switch's
  // connect. Where it then ends playback or the menu itself (returns_to_shooting) the connect meets the GUI on the
  // black screen, 0x0104, and the shooting screen comes with the application's 0xf000 after the step: at most 100 ms
  // later (X, E144). Lab time runs on, as at the prompt, until it is up. Returns {ns, slices}. The mutant
  // no-return-rest leaves it out (docs/hle-gaps/4.7.md 4.7.72; test/test_eyeplay.mjs)
  return_rest(label, state0, ev0) {
    const { lab } = this;
    if (this.opts.mutant === 'no-return-rest' || !this.returns_to_shooting(state0, ev0)) return { ns: 0, slices: 0 };
    const rest = this.slices_while(() => lab.state() === STATE_BLACK_SCREEN, `${label}: H-RETURNREST`);
    if (rest.slices) this.return_rests += 1;
    return rest;
  }
  // the GUI has left the screen of state0 on the application's message 0x9052, by its own state log from the event ev0
  // on
  returns_to_shooting(state0, ev0) {
    return state0 !== STATE_SHOOTING && this.lab.events.slice(ev0).some(([k, msg, from, to]) => k === 'state' && msg === h4(GUI_TO_SHOOTING) && from.startsWith(h4(state0)) && to.startsWith(h4(STATE_BLACK_SCREEN)));
  }
  // lab time in slices with the stand-ins' replies after each while waits(), at most limit
  slices_while(waits, what, limit = PROMPT_LIMIT_NS) {
    const lab = this.lab, t0 = lab.lab_time();
    let slices = 0;
    while (waits() && lab.lab_time() - t0 < limit) {
      try {
        lab.lt.elapse_until(lab.lab_time() + CHAIN_SLICE_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), (this.settle_hooks ?? N.STEP_HOOKS) + N.WAIT_HOOKS_PER_MS);
      } catch (e) {
        if (e instanceof FirmwareError) throw new N.NavError(`${what}: ${e.message.slice(0, 600)}\n` + this.diagnose());
        throw e;
      }
      if (this.camapp?.started) this.camapp.tick();
      slices += 1;
    }
    return { ns: lab.lab_time() - t0, slices };
  }
  // The camera application's tasks (camapp.mjs CA_TASK_ENTRIES) that are in a dly_tsk(0) now: in the kernel's timeout
  // queue, with lab time not yet past the tick of their last dly_tsk(0) (a later timed wait of theirs is not a yield)
  yielders() {
    const lab = this.lab, now = lab.lab_time(), timed = lab.nk.timed_waiters().map((t) => t & 0xFFF), out = [];
    if (this.camapp === null || !this.yields.size) return out;
    for (const [t, [e]] of lab.nk.tasks()) {
      const id = t & 0xFFF;
      if (CA_TASK_ENTRIES.includes(e) && this.yields.has(id) && now - this.yields.get(id) < YIELD_TICK_NS && timed.includes(id)) out.push(id);
    }
    return out;
  }
  // The GUI task where it waits for a semaphore with a timeout: inside a call whose work other tasks do (X, E143: the
  // menu's opening, up to 1 s for the background picture's job); none under the stand-in for its background draw
  gui_job() {
    const { lab } = this, { nk, gui_tid: tid } = lab;
    if (!lab.bgdraw_native || tid === null || !nk.timed_waiters().includes(tid)) return [];
    return (lab.sim.u32(nk.tcb(tid) + K.TCB_STATE) >>> 16) === WAIT_SEMAPHORE ? [tid] : [];
  }
  // WAIT:ms, play's own token (a script's, the interactive player's, a Player scenario's): lab time in slices of at most
  // WAIT_SLICE_MS toward the wait's end, each from where the last one ended, with the camera application's deliveries
  // (camapp.tick, as after an idle slice) after each slice but the last, whose step end delivers (end). The stand-ins'
  // replies and timed callbacks are delivered at a tick (emu/FIDELITY-NOTES.md 1.5), so one wait run as one slice held
  // them to its end: X, 2026-12-13, Level Adjust's Adjust under control camapp 3, one WAIT:2000 after OK: TAKE_FUNC's
  // command 29 and the GUI's way back to the shooting screen at the wait's end (2052 ms) on E143, E146 and E147; in
  // 40 WAIT:50 inputs, and now in the one WAIT, back at 951 ms on E143 and E146, 400.5 ms on E147, on the same end
  // frame (emu/FIDELITY-NOTES.md 1.5). A wait of at most WAIT_SLICE_MS is one slice, as before. The mutant
  // wait-one-slice runs the wait as one slice (test/test_waitslice.mjs's control).
  wait(ms, tag = null) {
    if (!(Number.isFinite(ms) && Math.trunc(ms * 1000000) > 0)) throw new ValueError(`${tag || 'WAIT'}: WAIT:ms takes a finite duration of at least 1 ns, not ${ms}`);
    if (this.opts.mutant === 'wait-one-slice') return super.wait(ms, tag);
    if (tag === null) this.begin(`${String(this.steps.length).padStart(2, '0')}-WAIT:${ms}`);
    return this.wait_until(this.lab.lab_time() + Math.trunc(ms * 1000000), tag || `WAIT:${ms}`, true, { slice_ms: WAIT_SLICE_MS, between: () => this.wait_tick(),
      ...(this.sleep || this.camapp?.sleeper ? { stop: () => this.power_off_due() || this.sleep_due() !== null || this.sleep_over() } : {}) });     // (the camera's own sleep ends it)
  }
  // Every wait of lab time ends where the application has called for a power-off of its own (own_off_watch): the follow
  // (power_down) runs on from there. (NavSession's, which the inputs' settles and WAIT_UNTIL come through)
  wait_until(t_ns, tag, begun, opts = {}) { return super.wait_until(t_ns, tag, begun, { ...opts, stop: opts.stop ?? (() => this.own_off !== null && this.power_off_due()) }); }
  // S-STANDBY's time limit passed (standby.mjs): the application powers the camera off. The step ends there and the
  // Player follows the power-off to its last write (power_down), as at the lever's off
  sleep_over() { return !!this.camapp?.sleeper?.over; }
  // the camera application's deliveries between two slices of a wait (camapp.tick, as after an idle slice)
  wait_tick() { if (this.sleeping()) return; this.usb_store?.tick(); this.zoom_tick(); if (this.camapp !== null && this.camapp.started) this.camapp.tick(); }
  // The settle inside one Player input (the tilt's TILT_MS or ROTATE_TILT_MS, the card's CARD_MS, the USB cable's
  // USB_SETTLE_MS, under control camapp 3 the HDMI cable's HDMI_PLUG_MS, hdmi_settle; the step begun): lab time to
  // t_ns in WAIT:ms's slices of at most WAIT_SLICE_MS with the camera application's deliveries after each but the last
  // (emu/FIDELITY-NOTES.md 1.5), so a stand-in's reply or timed callback due inside the settle is delivered at the slice it falls in, not held
  // to the input's end. A delivery that has the application call shutDown with H-POWER's follow armed (power_off_due: the USB
  // unplug with the lever off) ends the settle there: the follow (power_down) runs the power-off's lab time from that
  // call to its last write, as it does from a shutDown at the step's end; slices run on past it would run the power-off
  // inside the settle (X, 2026-12-14, E143, test/test_usbcable.mjs: shutDown at the first tick, 50 ms). opts:
  // wait_until's kind and extra. The mutant input-one-slice runs the settle as one slice with no deliveries before its
  // end, as before 2026-12-14 (test/test_waitslice.mjs's control)
  input_wait(t_ns, tag, opts) {
    if (this.opts.mutant === 'input-one-slice') return this.wait_until(t_ns, tag, true, opts);
    return this.wait_until(t_ns, tag, true, { ...opts, slice_ms: WAIT_SLICE_MS, between: () => this.wait_tick(), stop: () => this.power_off_due() });
  }
  // --replay (player.mjs run_replay): lab time to an input's logged lab time t_ns, a wait step that ends at it with no
  // rest after it (K-DISPVSYNC's vsync_rest, H-YIELDREST's yield_rest). The session's step before the input ran its
  // rests before the input's lab time was logged, so the replay's one wait meets the firmware there already; a rest of
  // its own could only run past the logged time. X, 2026-12-03, control camapp 3 the default on E143: the session's
  // WAIT before S1's release ended at its frame's boundary through the Player's frame (an idle slice, which ends at its
  // target with the DISPLAY task's vsync wait open), so the replay's wait to that time found the wait open and settled
  // on to the next frame, its release 16,642,058 ns late (test/test_mtime.mjs mtimeReplay). The mutant
  // replay-wait-rest keeps the rests (that test's control)
  replay_wait(t_ns, mutant = null) {
    this.rest_off = mutant !== 'replay-wait-rest';
    try { return this.wait_until(t_ns, 'replay'); } finally { this.rest_off = false; }
  }
  // K-DISPVSYNC (src/lab/disptask.mjs): a step that ends with the DISPLAY task waiting for a frame in the kernel (its
  // wait began in an idle slice or a rest, which end at their target) settles on: a settle runs lab time at the idle
  // point while that wait is open (kernel.mjs idle_time), so the step ends with the task back in its receive or past
  // its waits, as the stand-in's wait ended it. Returns {ns} or null (no such wait)
  vsync_rest(label) {
    const lab = this.lab, t0 = lab.lab_time();
    if (!lab.display_task?.resting()) return null;
    this.settle(`${label}: K-DISPVSYNC`);
    return { ns: lab.lab_time() - t0 };
  }
  // H-YIELDREST: a step ends with lab time run on, in kernel-tick slices with the stand-ins' replies delivered after
  // each (camapp.tick, as after an idle slice), while one of the camera application's tasks is in a dly_tsk(0), at
  // most YIELD_LIMIT_NS. The OXF loop of the task with entry 0x50abbf0c (the one that reads the application's queue 6)
  // yields one tick before an event it did not take from its queue (D: 0x503ea2c3 asks 0x503eb42f for one, 0x503ea2e3
  // jumps on a non-zero one to 0x503ea38b, which calls the sleep wrapper 0x503ec074 with 0, OlyTaSS(0), and the event
  // is dispatched from 0x503ea391 on; with none it receives on its queue at 0x503ea303; that the event is a deferred
  // one is I). A settle runs the firmware at one lab time and ends at the idle point with that task in the timeout
  // queue, so with no idle time after the step (idle off: tests, replays) the event, and everything it starts, never
  // ran. X, control camapp 3 with the DISPLAY task (K-DISPTASK): at S2 the task (164) yielded with the shot's second
  // TRA 944 and DISPLAY cmd 18 still to come, the shot did not end, and a later lens attach did not enter the
  // sequence's STANDBY (test/test_c3power.mjs standbySession). On the camera the event runs a tick later; which other
  // tasks run in that tick there is not modelled (the lab's idle runs them as lab time allows). A key's step (key), with
  // the GUI's background draw native (bgdraw_native), runs on too while the GUI waits for a job (gui_job): MENU's step
  // ran past that wait only while a DISPLAY command waited for a frame, and without the draw's stand-in it ended in it,
  // the GUI at ID_ST_MENU_ENTRY, so with idle off the next keys were lost (X, E143; test/test_web.mjs pageInputsTests).
  // A job still on at the bound is left to the idle time. The tokens' steps end at the idle point (OPEN:
  // docs/hle-gaps/4.3.md 4.3.27). Returns {ns, slices, tasks: the tasks waited for at the start}
  yield_rest(label, key = false) {
    const lab = this.lab, t0 = lab.lab_time(), job = () => (key ? this.gui_job() : []);
    const tasks = lab.lt?.time_mode ? [...this.yielders(), ...job()] : [];
    let slices = 0;
    while (tasks.length && (this.yielders().length || job().length)) {
      if (lab.lab_time() - t0 >= YIELD_LIMIT_NS) {
        if (!this.yielders().length) break;
        throw new PlayError(`${label}: H-YIELDREST: the camera application's event task(s) ${show(this.yielders())} still yield in dly_tsk(0) after ${(lab.lab_time() - t0) / 1e6} ms of lab time (${slices} slices)\n` + this.diagnose());
      }
      try {
        lab.lt.elapse_until(lab.lab_time() + YIELD_TICK_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), (this.settle_hooks ?? N.STEP_HOOKS) + N.WAIT_HOOKS_PER_MS);
      } catch (e) {
        if (e instanceof FirmwareError) throw new N.NavError(`${label}: H-YIELDREST: ${e.message.slice(0, 600)}\n` + this.diagnose());
        throw e;
      }
      if (this.camapp?.started) this.camapp.tick();
      slices += 1;
    }
    if (slices) this.yield_rests += 1;
    return { ns: lab.lab_time() - t0, slices, tasks };
  }
  // A-TPMASK-1 (docs/hle-gaps/4.4.md 4.4.4): a switch to the TFT from the shooting state must leave the driver's
  // gesture mask (TP_MASK_WORD) at the GUI's for the screen that is up. Two firmware tasks set it in the switch's
  // re-entry, each through TP_MASK followed by the driver's dly_tsk(1): the GUI's screen build and the application's
  // touch module's start, 0x1f1 twice a tick or two apart (E146 0x5106b79b and 0x5106b868 from 0x5106c147's sequence).
  // Which writes last is the tasks' timing at a shared tick (the higher-priority GUI first); the camera's order is not
  // known. The watch records each TP_MASK call of the step (its mask value and the current task); tp_mask_check takes
  // the screen's own mask (screen_mask), or 0x1f1 only where the record shows a write of the screen's and after it only
  // 0x1f1 writes from another task. The screen's own is 0x11f1 on the live view (E118 0x1f1), and 0x1f1 on the Super
  // Control Panel (after |o| or a custom mode's recall; flatpanda/om-emu issue 14, docs/hle-gaps/4.7.md 4.7.48) and
  // while a movie is recorded (E118 0x1b1, where the switch ends on the race's 0x1f1; docs/hle-gaps/4.9.md 4.9.10), with
  // or without a switch. Returns null where the check does
  // not apply (touch off, not to the TFT, not from the shooting state) or the mask is the live view's; for another
  // screen's own mask {screen, mask, writes}, for the race {mask, writes}
  tp_mask_watch(want, state0) {
    const lab = this.lab;
    if (!(this.touch_on && want === 'tft' && state0 === STATE_SHOOTING)) return null;
    const key = runtime(TP_MASK), saved = lab.hooks.get(key), log = [], cur = lab.nk.kcb(96);
    const f = (r) => log.push([lab.sim.u32(r.a0 >>> 0) >>> 0, lab.sim.u32(cur) >>> 0]);
    if (saved) lab.wrap(TP_MASK, (prev) => (h, r) => { f(r); return prev(h, r); });
    else lab.observe(TP_MASK, (l, r) => f(r), 'obs-tpmask');
    return { log, stop: () => { if (saved === undefined) lab.hooks.delete(key); else lab.hooks.set(key, saved); } };
  }
  // the values module 9 gave the components' sequence reader during the step (native_switch: any but S-TAKEOVER's 2
  // makes that reader return at once); none where the place the port gives is not such a read (every body but E143, D).
  // Returns {read, stop}
  sequence_reader_watch() {
    const lab = this.lab, read = [];
    if (isUnmapped(MODULE9_SEQUENCE_READER) || !readsModule9(lab.image, MODULE9_SEQUENCE_READER) || lab.hooks.has(runtime(MODULE9_SEQUENCE_READER))) return { read, stop: () => {} };
    lab.observe(MODULE9_SEQUENCE_READER, (l, r) => read.push(this.opts.mutant === 'sequence-reader-2' ? MM.TAKEOVER_STATE : r.d0 >>> 0), 'obs-module9-sequence');
    return { read, stop: () => lab.hooks.delete(runtime(MODULE9_SEQUENCE_READER)) };
  }
  // The gesture mask of the GUI's screen up, as the GUI's gesture set for a screen (0x5126dcec) builds it on the TFT: the
  // eight flags of the screen's record (its getter 0x5125f139: table[halfword at the screen object's +12]), the pointer
  // at the record's +12, through HFW's mask builder (src/fw/facts.mjs guiTouch). Returns {screen, mask}, or null where
  // the GUI has no screen object
  screen_mask() {
    const u32 = (a) => this.lab.sim.u32(a >>> 0) >>> 0;
    const object = u32(GUI_TOUCH.screen);
    if (object === 0) return null;
    const screen = u32(object + 12) & 0xFFFF, flags = u32(u32(GUI_TOUCH.table + 4 * screen) + 12);
    return { screen, mask: SCREEN_FLAG_BITS.reduce((m, bit, k) => (u32(flags + 4 * k) === 1 ? m | bit : m), 0) };
  }
  tp_mask_check(watch, problems, off = false, hdmi = false) {
    if (watch === null) return null;
    watch.stop();
    if (off) return null;                                          // no display: no screen is built
    const mask = this.lab.sim.u32(TP_MASK_WORD) >>> 0, log = watch.log, up = this.screen_mask();
    const writes = log.map(([v, t]) => [h8(v), h8(t)]);
    // the touch panel switched off (MODE_TOUCH_PANEL_ONOFF not 1): the GUI's set returns at once and nothing writes the mask,
    // which the driver's start left 0 (D: E143 0x5126dcf2; X)
    if (mask === 0 && log.length === 0 && this.get(GUI_TOUCH.setting) !== 1 && this.opts.mutant !== 'touch-off-unread') return { screen: up?.screen ?? null, mask: h8(mask), writes, touch_setting: 0 };
    // the HDMI output open too: the GUI sets no mask, and the touch module's stands as after a plug on the TFT (X:
    // E143, E146 and E147; docs/hle-gaps/4.9.md 4.9.9)
    if (hdmi && mask === TP_MASK_START && log.every(([v]) => v === TP_MASK_START)) return { screen: up?.screen ?? null, mask: h8(mask), writes };
    if (up !== null && mask === up.mask) return up.screen === SCREEN_LIVE_VIEW ? null : { screen: up.screen, mask: h8(mask), writes };
    const g = up === null ? -1 : log.map(([v]) => v).lastIndexOf(up.mask), after = g < 0 ? [] : log.slice(g + 1);
    if (mask === TP_MASK_START && after.length && after.every(([v, t]) => v === TP_MASK_START && t !== log[g][1])) return { mask: h8(mask), writes };
    problems.push(`TFT shooting screen rebuilt with gesture mask 0x${mask.toString(16)}, not ${up === null ? 'any screen\'s (no screen up)' : `the 0x${up.mask.toString(16)} of the GUI's screen ${up.screen}`} (TP_MASK writes ${show(writes.map(([v, t]) => `${v} by ${t}`))})`);
    return null;
  }
  // H-MODEEND (docs/hle-gaps/4.3.md 4.3.124): the ART and SCN selections and Live Guide take no connect message; the
  // application ends the screen before it sends its own (X, control camapp 3: 0x9735 at the ART selection, E130 and E140;
  // 0x9736 at the SCN selection, E130, E137, E140 and E144; 0x9734, EVT_END_LV_CONTROL, in Live Guide, E125, E137 and
  // E144, whose 0x9733, EVT_END_LV_GUIDE, leaves the screen up, X on E122; each then 0x9601, 0x9b01 and 0xf001). The
  // lab's switch posts that event as the application does, before its connect. Returns the event, or null on another
  // screen. The mutant no-mode-end leaves it out (test/test_refusals.mjs)
  mode_end(label) {
    const lab = this.lab, name = lab.state_names.get(lab.state()) ?? '', row = MODE_ENDS.find(([re]) => re.test(name));
    if (row === undefined || this.opts.mutant === 'no-mode-end') return null;
    const event = ruleOf(lab.image, `guiEvent ${row[1]}`, () => guiEvent(lab.image, row[1]));
    lab.call(MM.SET_EVENT, { d0: 0, d1: 0 }, pack('<7I', event, 0xFFFFFFFE, 0, 0, 0, 0, 0), null, 2000000);
    this.settle(`${label}: H-MODEEND`);
    this.camapp?.pump();
    this.mode_ends += 1;
    return event;
  }
  // SWITCH (M10B): DISPLAY cmd 2 OPEN of want, H-RESEND, H-EYESTATE, H-CONNECT 131 with the sender's lOutput, then the
  // post-conditions; the camera application ends and re-enters the screen itself (with S-OUTDISP off the normal
  // monitor position; at it the application's getOutputDisplay answers the EVF itself, docs/hle-gaps/4.7.md 4.7.32).
  live_switch(want, cause) {
    const lab = this.lab;
    if (!this.gate_open()) throw new PlayError(`display switch while the GUI awaits event 0x${lab.sim.u32(B7_GATE).toString(16)} (B7)`);
    const busy = this.gui_busy();
    if (busy) throw new ValueError(`display switch refused: ${busy}`);
    // "Pairing in progress": the application makes no output change on the eye sensor's event (X: E143, E146, E147), and
    // the lab's own 131 makes the GUI's page ask the camera (X: E144, E148); what the camera does there is not read, so
    // the input is not taken (docs/hle-gaps/4.10.md 4.10.12)
    const pairing = lab.mutant === 'pairing-unchecked' ? null : this.camapp?.ble_start_due() ?? null;
    if (pairing !== null) throw new ValueError(`display switch refused: a Bluetooth start (Start Pairing) has no answer for another ${Math.max(0, Math.ceil((pairing - lab.lab_time()) / 1e6))} ms, and what the camera does with the ${cause === 'eye' ? 'eye sensor' : 'LV button'} until then is not read`);
    // with the native manager the page is also up with no answer due: on E147 between the first failure and command 12,
    // with a peer until its remote pairs, and then on "Pairing is complete." until OK or MENU. All of it is the panel
    // PAIRING_PANEL, and the panel after it is the shooting screen's (X: E143, E146, E147; 4.10.21)
    if (this.camapp?.wifi_native && lab.mutant !== 'pairing-unchecked' && lab.panels.at(-1)?.[1] === PAIRING_PANEL) throw new ValueError(`display switch refused: Start Pairing's page is up, and what the camera does with the ${cause === 'eye' ? 'eye sensor' : 'LV button'} until it ends is not read`);
    if (this.camapp?.native_tra) return this.native_switch(want, cause);
    const state0 = lab.state();
    const panel0 = lab.panels.length ? lab.panels[lab.panels.length - 1][1] : null;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-SWITCH:${want}`);
    const tp_watch = this.tp_mask_watch(want, state0);                 // A-TPMASK-1
    lab.harvest();
    const e0 = lab.exec_history.length, m9 = lab.module9_reads.length, ev0 = lab.events.length;
    const mode_end = this.mode_end(`SWITCH:${want}`);
    const layout0 = lab.b2_snapshot();
    lab.open(want);
    // H-RESEND: not on kind 3, whose palette request takes a device type, not E143's mask (display.mjs DEVICE's note;
    // PALETTE_RESEND is not placed there, docs/hle-gaps/4.9.md 4.9.4)
    // the mutant resend-return expects a return address no send has (test/test_eyeswitch.mjs's control)
    const sends = D.K3 ? [] : lab.resend_palettes(want, this.opts.mutant === 'resend-return' ? 0 : undefined);
    let eye = null;
    const np0 = lab.panels.length;
    // S-OUTDISP's answer from here on: with the sensor's driver the event is taken inside set_eye
    this.device = this.asked = want;
    // H-EYEPIN, S-EYEPROX or H-EYESTATE on every switch (fix3; LV too): the eye state follows the shown device
    // (lv-no-eyestate skips it for LV; eye-inverted swaps the states)
    if (cause === 'eye' || this.opts.mutant !== 'lv-no-eyestate') {
      eye = this.set_eye(this.opts.mutant !== 'eye-inverted' ? lookup(EYE_STATE, want) : 3 - lookup(EYE_STATE, want));
    }
    const info = this.connect(want);
    // S-PLAYSEQ's answer to the redraw the 131 asked for: until the single frame's callback posts its end the GUI is in
    // 0x0106 (SS_COMMON/ID_ST_CHANGE_OUTLINE), from which it goes back to the screen it left (docs/hle-gaps/4.9.md 4.9.10)
    if (info.play_requests && this.opts.mutant !== 'play-unfinished') this.camapp.pump();
    const chain = this.chain_rest(`SWITCH:${want}`);              // H-CHAINREST: the re-entry's sleeps
    const prompt_rest = this.prompt_rest(`SWITCH:${want}`, panel0), return_rest = this.return_rest(`SWITCH:${want}`, state0, ev0);
    const on_connect = lab.panels.slice(np0).map(([, p]) => p);
    lab.harvest();
    const engine = lab.exec_history.length - e0;
    const layout = lab.b2_snapshot();
    const reads = lab.module9_reads.slice(m9).map(([, site]) => site);
    const problems = [];
    const panel1 = lab.panels.length ? lab.panels[lab.panels.length - 1][1] : null;
    // From S2's rec view (S-RELSEQ's START_RECVIEW to END_RECVIEW) the GUI is in 0x0108 on its rec view screen (E143
    // 0x511f9fc1: its panel word 0x60371628 set to 475, 477 or 481 by 0x511fa2fb), which asks getRecViewState (API
    // 0x20146) and, with the rec view component in standby (S-RVSTANDBY: no rec view), shows no panel, ShowPanelEx(0)
    // at 0x511fa2e0 (D; X on E143, E146 and E147). The application's re-entry ends that screen (ShowPanelEx(0) at
    // 0x512054a6) and builds the shooting screen, panel 10 (0x511eb186), as it does from the shooting screen (X): the
    // switch holds it to the shooting screen, not the rec view. The mutant recview-unheld leaves the rule out
    // (test/test_dispswitch.mjs's control).
    const recview = state0 === STATE_SHOOTING && panel0 === 0 && this.camapp?.in_recview === true && this.opts.mutant !== 'recview-unheld';
    // From the start's date prompt (0x0108 panel 324, the unset clock's prompt over the shooting screen) the re-entry
    // builds the prompt again (ShowPanelEx(324) at 0x5124357f), and the prompt gives way to the shooting screen (panel
    // 10 by 0x511eb186) at the application's next event dispatched through 0x50ab8974. Within the switch's step that
    // event is the switch's own: the eye sensor's module event 0x02022301 (the lab sets the eye sensor's state for LV
    // and the eye sensor alike), which the application's event task (164) reads through its receive 0x503eaabd (called
    // at 0x503ea2b9), parks there in its event ring (push 0x503eb5a0 at 0x503eaba6) and takes from the ring
    // (0x503eb42f at 0x503ea2c3), posting EV_EYESENSOR_STATUS 198 (0x50b79aae). The ring's size, 300 at 0x62a5fc88, is written by
    // the settings init chain's step 10 (0x503ea27e -> 0x503eb3df); with the size 0 the push drops the event
    // (0x503eb5c9), so the narrow H-STOREINIT path, which leaves it 0, ended the prompt 78 ms later at the next
    // event, EV_CHANGE_ZOOM_RING 176, after the step. The chain is the boot's own init: the end within the step is the
    // firmware's (D; X on E143, E146 and E147: the ring's size zeroed after the start gives the narrow path's run,
    // test/test_promptend.mjs; docs/hle-gaps/4.6.md 4.6.10). The switch holds the re-entry to the prompt rebuilt and
    // the shooting screen after it. The event task may take that event before the re-entry has built the prompt again:
    // with the tasks' interrupts taken inside them (H-TASKPSW, docs/hle-gaps/4.1.md 4.1.27) it posts 198 0.16 ms after
    // the re-entry's ShowPanelEx(0) and the re-entry builds the shooting screen at once, no prompt between (X: camapp
    // 1's LV at the start's prompt, test/test_c3power.mjs; 1.4 ms before the prompt's ShowPanelEx(324) came first).
    // The switch takes either order.
    const ended = on_connect.lastIndexOf(DATE_PROMPT_PANEL) === on_connect.length - 2 && on_connect.lastIndexOf(0) === on_connect.length - 3;
    const before = !on_connect.includes(DATE_PROMPT_PANEL) && on_connect.lastIndexOf(0) === on_connect.length - 2;
    const prompt = state0 === STATE_SHOOTING && panel0 === DATE_PROMPT_PANEL && lab.state() === STATE_SHOOTING && panel1 === SHOOT_PANEL
      && (ended || before);
    // The application may itself end playback or the menu at the eye sensor's event: its state's row for the event sends
    // the GUI the return to the shooting screen, message 0x9052 (sendEvent 64 with 1), at which the GUI leaves the
    // screen for 0x0104 (SS_COMMON/ID_ST_BLACK_SCREEN), where the eye is at the finder and the monitor's position does
    // not restrict the eye sensor (D: E118 0x50b85217, isEyeSensorRestrictSubAppMdlDispDevice 0x50b6e10f; E120 and E122
    // have the same row; X on E118, from both, and in playback on E120, E122, E139 and E144 at the monitor's normal
    // position: docs/hle-gaps/4.9.md 4.9.10; with the eye sensor's driver on E125, E130, E134, E137 and E140 too, whose
    // switch came before the event without it: 4.7.72). The switch then holds the re-entry to the
    // shooting screen, only where the GUI's own state log has it leave the screen on that message. The mutant
    // app-return-unheld leaves the rule out
    const returned = lab.state() === STATE_SHOOTING && panel1 === SHOOT_PANEL && this.opts.mutant !== 'app-return-unheld' && this.returns_to_shooting(state0, ev0);
    // The GUI may itself leave its screen for the shooting screen in the switch: the ART, SCN and movie selections of
    // E130 and E140 on the connect message, by its own state log, and the mode's name that a turn of the mode dial shows
    // for about two seconds on E118, E120, E130 and E140 (0x0109, SS_COMMON/ID_ST_CA_REQ_DISP_RES; X,
    // docs/model-survey.md finding 212). The switch then holds the re-entry to the shooting screen with the mode's panel
    // on it (10, 11 for a movie, 165). The mutant connect-return-unheld leaves the rule out
    const back = lab.state() === STATE_SHOOTING && !!panel1 && this.opts.mutant !== 'connect-return-unheld' && (state0 === STATE_MODE_NAME
      || (state0 !== STATE_SHOOTING && lab.events.slice(ev0).some(([k, msg, from, to]) => k === 'state' && msg === h4(N.CONNECT_MESSAGE) && from.startsWith(h4(state0)) && to.startsWith(h4(STATE_SHOOTING)))));
    // (from a screen H-MODEEND ended, to the shooting screen, with its own panel)
    const left_mode = mode_end !== null && lab.state() === STATE_SHOOTING && panel1 === SHOOT_PANEL;
    // (E120's screen of the |o| button, panel 27, is the TFT's: LV from it builds the shooting screen's own panel on the
    // finder, and LV back builds it again, X)
    const info_screen = state0 === STATE_SHOOTING && lab.state() === STATE_SHOOTING && this.opts.mutant !== 'info-unheld'
      && (want === 'evf' ? panel0 === INFO_PANEL && panel1 === SHOOT_PANEL : panel0 === SHOOT_PANEL && panel1 === INFO_PANEL);
    // (the mode dial turned to or from Movie right before: the shooting screen comes back with the new mode's panel, X, E137)
    const modes = [SHOOT_PANEL, MOVIE_PANEL], turned = state0 === STATE_SHOOTING && lab.state() === STATE_SHOOTING && modes.includes(panel0) && modes.includes(panel1) && this.opts.mutant !== 'dial-unheld';
    const same = state0 === 0x0401 ? SCP_STATES.includes(lab.state())
      : recview ? lab.state() === STATE_SHOOTING && panel1 === SHOOT_PANEL
        : prompt || returned || back || left_mode || info_screen || turned || (lab.state() === state0 && panel1 === panel0);
    if (!same) {
      const left = recview ? `the shooting screen the application re-enters from S2's rec view (${h4(STATE_SHOOTING)} panel ${SHOOT_PANEL})` : `the screen the switch left (${h4(state0)} panel ${panel0})`;
      problems.push(`the re-entry landed on GUI state ${h4(lab.state())} panel ${panel1}, not ${left}` +
        (chain.asleep.length ? `; task(s) ${show(chain.asleep)} still sleep after ${Math.round(chain.ns / 1e6)} ms of lab time (H-CHAINREST's bound)` : '') +
        (prompt_rest.slices && panel1 === 0 ? `; the clock prompt was not built again in ${Math.round(prompt_rest.ns / 1e6)} ms of lab time (H-PROMPTREST's bound)` : '') +
        // E146's and E147's touch close waits for the touch task before its release (src/fw/models.mjs)
        (!this.touch_on && D.HAS_TOUCH ? '; the touch task does not run (touch off): where the touch driver\'s close waits for it (E146, E147), the application\'s event task stays in that close and the screen is not built again; run with the touch on' : ''));
    }
    // the module-9 reads a switch may make: ChangeOutline's first (S-TAKEOVER's state 2 ends it there, X) and the
    // application's; under control camapp 3, where the components write the state themselves (0x50ca4ae1), also
    // the second reads that state 0 reaches (MODULE9_SECOND_READS), not the other readers of the session's
    // S-TAKEOVER scope (camapp.mjs CMP_MODULE9_READERS: none is read at a switch, X; docs/hle-gaps/4.3a.md 4.3.6)
    const may = new Set([MM.TAKEOVER_READERS[0], ...CA_MODULE9_READERS,
      ...(this.opts.mutant === 'no-switch-readers' ? [] : MODULE9_BODY_READERS),   // the mutant: test/test_eyeswitch.mjs's control
      ...(this.camapp?.native_tra || this.takeover_ended ? MODULE9_SECOND_READS : [])]);   // (state 0: also after S-TAKEOVEREND)
    if (reads.some((x) => !may.has(x))) problems.push(`module 9 read from ${show(reads.map(hex))}`);
    const tp_mask = this.tp_mask_check(tp_watch, problems, info.output === 'none');
    if (problems.length && !['no-connect', 'tft-loutput-1'].includes(this.opts.mutant)) throw new PlayError(`SWITCH:${want}: ` + problems.join('; '));
    this.switches += 1;
    if (this.scene !== null && this.scene.liveview) this.scene_attach();
    this.playview_again();
    const ctrl3 = {};
    for (const d of Object.keys(D.DEVICE)) ctrl3[d] = lab.vsc.bank(D.DEVICE[d].channel, true).get('CTRL3') ?? null;
    const rec = { cause, connect: info, layout_before: layout0, layout_after: layout, module9_reads: reads.map(h8), eye, engine, problems,
      panels_on_connect: on_connect, ctrl3, resend: sends.map(([c, d, r]) => [c, bytesHex(d), h8(r)]),
      ...(chain.slices ? { chain_rest: chain } : {}), ...(prompt_rest.slices ? { prompt_rest } : {}), ...(return_rest.slices ? { return_rest } : {}), ...(recview ? { from_recview: true } : {}), ...(prompt ? { prompt_ended: true } : {}), ...(returned ? { app_return: true } : {}), ...(mode_end !== null ? { mode_end: h4(mode_end) } : {}),
      ...(tp_mask ? { [tp_mask.screen ? 'tp_mask_screen' : 'tp_mask_race']: tp_mask } : {}) };
    const indices = [this.connect_index()];
    return this.end(`${cause} -> SWITCH:${want}`, 'display', indices, [], { device: want, switch: rec, state_from: h4(state0) });
  }
  // SWITCH under control camapp 3 (docs/hle-gaps/4.3a.md 4.3.10): the firmware's own output change. The lab gives two
  // inputs: the eye sensor's state (H-EYESTATE, whose setter publishes EV_EYESENSOR_STATUS natively) and the
  // application's choice of output (S-OUTDISP answers INTERNAL_EVF while this.device is the EVF; at the normal monitor
  // position with the eye at the finder the firmware's getOutputDisplay answers it itself, 4.7.32). From there the
  // firmware runs (X): the application's display change asks getOutputDisplay, on the way to the EVF stops the VSC
  // histogram (TRA 937, DISPLAY cmd 15) and sends the GUI request 131 itself (0x5105053c); the GUI's
  // ConnectChangePlay calls the camera API's output change, which sends TRA 588; CapIod_IODevice opens the device
  // (the opened word) and writes the output-device property, which S-PROP follows (camapp.mjs); on the way back to
  // the TFT the application starts the histogram again (TRA 938). The lab's own DISPLAY cmd 2 OPEN, H-RESEND and
  // H-CONNECT stand in for that chain in camapp 1 and 2 and are not made here: made here, the OPEN closed the TFT
  // under the running histogram before the application's stop (errlog 0x37001418, 4.3.6). Post-conditions: the
  // device the firmware opened, the property, the GUI's connect state, no error log, the module-9 readers. The screen
  // the GUI is on afterwards is recorded and not judged: the lab's switch re-enters the screen it left, the
  // application's own change picks its screen (X: from the Super Control Panel it goes to the shooting screen; the
  // step takes the chain's lab time, about 0.13 s to the EVF, in which the start's date prompt, panel 324, gives way
  // to the shooting screen's panel as in an idle slice).
  // The application's eye handler asks for its output only while property 1947 is not 0 (X: at 0 it sends no 131 and
  // nothing opens; I: the EVF auto switch off, where the camera switches by its EVF button, EV_PRESS_EVFSW, which
  // has no producer in the lab): the step then records that no change was made and the device stays (the eye state
  // stays the one set by an eye input, whose end eye_input gives the sensor; an LV input's is put back). No change with 1947 not 0 has no reason read and is an error.
  // A VSC kind 3 body is refused: the lab's OPEN sets such a channel's line time for the device it opens (display.mjs
  // open), the firmware's own open does not.
  // On E146 and E147 (chain_sleeps()) the output change sleeps in the touch driver's wake (the panel's close on the way
  // to the EVF): after the settle the application's event task is in its 1 ms OlyTaSS (X, E146: returns 0x501eaad4,
  // 0x501eb0c8, 0x501ea7c3), so H-CHAINREST runs lab time on as for the lab's own switch's re-entry (live_switch);
  // without it the step saw no output change (docs/hle-gaps/4.1.md 4.1.36).
  native_switch(want, cause) {
    const lab = this.lab, d = lookup(D.DEVICE, want), from = this.device;
    // (through-no-resend is S-THROUGH's and bgdraw-stand-in S-BGDRAW's, not a switch's; no-chain-rest leaves
    // H-CHAINREST out here as in the lab's own;
    // monpins-selfie, lvstate-default and lvstate-prop-only are the start's, A-MONPINS-2's and H-LVSTATE's; wait-one-slice a WAIT's,
    // input-one-slice an input's settle's; lv-scaled is H-REQ's fixed layout, lv_geometry; hist-unfollowed hist_message's;
    // change-standin K-CHGTASK's, kernel_display)
    if (this.opts.mutant && !['through-no-resend', 'bgdraw-stand-in', 'no-chain-rest', 'monpins-selfie', 'lvstate-default', 'lvstate-prop-only', 'wait-one-slice', 'input-one-slice', 'lv-scaled', 'hist-unfollowed', 'sequence-reader-2', 'output-unfollowed', 'touch-off-unread', 'change-standin', 'no-eyedriver', 'refused-unread', 'app-return-unheld', 'palette-unread', 'no-animation-end'].includes(this.opts.mutant)) throw new ValueError(`display switch: the mutant ${show(this.opts.mutant)} is the lab's own switch's, which control camapp 3 does not make`);
    if (BOARD.vsc.kind === 3) throw new ValueError(`display switch under control camapp 3 on ${MODEL} (VSC kind 3): the channel's line time at the firmware's own open is not set`);
    // the sensor in that state already (an eye input ignored with property 1947 at 0, which reads 1 again): its driver
    // publishes a change alone, so the application would hear of nothing
    if (this.eye_word() === want && this.get(EYE_SWITCH_PROPERTY) !== 0) {
      throw new ValueError(`${cause}: the eye sensor is in the ${want}'s state already, so the application would hear of no change; take the eye ${want === 'evf' ? 'away (eye 0)' : 'to the finder (eye 1)'} first`);
    }
    const state0 = lab.state();
    const panel0 = lab.panels.length ? lab.panels[lab.panels.length - 1][1] : null;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-SWITCH:${want}`);
    const tp_watch = this.tp_mask_watch(want, state0);                 // A-TPMASK-1
    lab.harvest();
    const e0 = lab.exec_history.length, m9 = lab.module9_reads.length, err0 = lab.kernel.errors.length, ev0 = lab.events.length;
    const b0 = lab.b2_trace.length, np0 = lab.panels.length;
    const layout0 = lab.b2_snapshot(), opened0 = lab.sim.u32(D.OPENED_WORD) >>> 0, prop0 = lab.props.get(lab.prop_device);
    const seq9 = this.sequence_reader_watch();
    lab.native_open_begin(want);
    const seen = new Set(this.camapp.tra_native), stood = this.chain_waits();
    this.device = this.asked = want;                               // S-OUTDISP's answer from here on (off the normal position)
    const state = lookup(EYE_STATE, want), eye0 = lab.sim.read(EYE_WORD, 1)[0];
    const eye = this.set_eye(state);                               // H-EYESTATE
    this.settle(`SWITCH:${want}`);                                 // S-PROP follows CapIod's write (camapp.mjs prop_follow)
    this.camapp.pump();
    const chain = this.chain_rest(`SWITCH:${want}`);              // H-CHAINREST: the output change's sleeps
    const refused = () => this.camapp.tra_native.some((x) => x[0] === TRA_OUTPUT_DEVICE && !seen.has(x) && x[2] !== null && x[2] >>> 0 === TRA_REFUSED);
    const waited = this.tra_rest(`SWITCH:${want}`, seen, () => refused() || (lab.sim.u32(D.OPENED_WORD) >>> 0 !== opened0 && lab.props.get(lab.prop_device) !== prop0), stood);
    const return_rest = this.return_rest(`SWITCH:${want}`, state0, ev0);   // H-RETURNREST
    // The application ends playback itself at the eye on seven bodies before the OM-1 (as in live_switch; X,
    // docs/model-survey.md finding 213) and goes to the shooting screen on the display it opens. It then reads module 9
    // where it does when a key ends playback (X: the same readers on E137, E139, E140 and E144), any of the session's
    // list, and sets the new display's palettes twice. As the eye leaves the finder it takes playback up again
    // on the monitor (`resumed`) and sets them twice there too (X)
    const returned = this.opts.mutant !== 'app-return-unheld' && this.returns_to_shooting(state0, ev0);
    const resumed = state0 === STATE_SHOOTING && lab.events.slice(ev0).some(([k, , , to]) => k === 'state' && !to.startsWith(h4(STATE_SHOOTING)) && !to.startsWith(h4(STATE_BLACK_SCREEN)));
    seq9.stop();
    lab.harvest();
    const trace = lab.b2_trace.slice(b0), names = trace.map((t) => t[1]);
    const vt20 = trace.filter((t) => t[1] === 'vt+20 ret').map((t) => t[2]);
    const states = trace.filter((t) => t[1] === 'SetConnectState').map((t) => t[2]);
    const layout = lab.b2_snapshot(), opened = lab.sim.u32(D.OPENED_WORD) >>> 0, prop = lab.props.get(lab.prop_device);
    // where nothing was on (the monitor turned to the body, the eye away), the firmware sets the EVF's two palettes once
    // more as it opens it, and notes each as set already, at level 3 (D: 0x501dc785..0x501dc7a7; X: the same two lines
    // where a press of MENU opens the EVF there). The bodies before the OM-1 note theirs in LV's step soon after the
    // start too, with the TFT open (X, E144; docs/hle-gaps/4.3.md 4.3.124)
    const errlog = lab.kernel.errors.slice(err0).filter(([c]) => !D.EXPECTED_ERRLOG.has(c) && !(c === PALETTE_AGAIN && (opened0 === 0 || returned || resumed)) && !(c === PALETTE_AGAIN_OLD && this.opts.mutant !== 'palette-unread'));
    const reads = lab.module9_reads.slice(m9).map(([, site]) => site);
    const shown = trace.map((t) => [t[1], '0x' + t[2].toString(16), typeof t[3] === 'number' ? '0x' + t[3].toString(16) : t[3]]).slice(0, 24);
    const problems = [];
    if (errlog.length) problems.push(`firmware error log: ${errlog.map(([c, , , caller]) => `${h8(c)} from ${caller}`).join('; ')}`);
    const may = new Set([MM.TAKEOVER_READERS[0], ...CA_MODULE9_READERS, ...MODULE9_SECOND_READS, ...MODULE9_BODY_READERS,
      ...(seq9.read.length && seq9.read.every((v) => v !== MM.TAKEOVER_STATE) ? [MODULE9_SEQUENCE_READER] : [])]);
    if (!returned && reads.some((x) => !may.has(x))) problems.push(`module 9 read from ${show(reads.map(hex))}`);
    // the screen after it is the firmware's (recorded, not a post-condition: the application's display change picks
    // it, e.g. it leaves the Super Control Panel for the shooting screen on the way to the EVF, X)
    const panel1 = lab.panels.length ? lab.panels[lab.panels.length - 1][1] : null;
    const base = { cause, native: true, ...(chain.slices ? { chain_rest: chain } : {}), ...(waited.slices ? { tra_rest: waited } : {}), ...(return_rest.slices ? { return_rest } : {}), opened: [h8(opened0), h8(opened)], property: prop, layout_before: layout0, layout_after: layout,
      screen: { from: [h4(state0), panel0], to: [h4(lab.state()), panel1] },
      connect_trace: shown, module9_reads: reads.map(h8), eye, engine: lab.exec_history.length - e0, panels_on_connect: lab.panels.slice(np0).map(([, p]) => p) };
    // The components refuse the output change while a release runs (TRA 588 answers TRA_REFUSED); the application asks
    // again at the release's end, and follow_output follows it there (X: E143, E146, E147; docs/hle-gaps/4.7.md
    // 4.7.70). The mutant refused-unread takes the refusal for a change gone wrong, as the lab did
    if (refused() && opened === opened0 && prop === prop0 && layout.connect === layout0.connect && !this.camapp.end_rest() && this.opts.mutant !== 'refused-unread') {
      if (problems.length) throw new PlayError(`SWITCH:${want} (the firmware's own, control camapp 3): ` + problems.join('; '));
      this.device = from;                                          // (asked stays the display the user looks at)
      return this.end(`${cause} -> SWITCH:${want} (not yet)`, 'display', [], [], { device: from, switch: { ...base, changed: false, problems }, state_from: h4(state0),
        switch_unmade: `${cause}: the camera keeps its display, the ${from}, until the exposure under way is done` });
    }
    if (!names.includes('ConnectChangePlay') && opened === opened0 && prop === prop0 && layout.connect === layout0.connect) {
      // the application made no output change on the eye sensor's event
      if (problems.length) throw new PlayError(`SWITCH:${want} (the firmware's own, control camapp 3): ` + problems.join('; '));
      const auto = this.get(EYE_SWITCH_PROPERTY);
      // the application's own choice stands (X: the USB screen on the TFT, whatever the eye sensor says)
      if (auto !== 0 && opened === lookup(D.DEVICE, from).mask && this.output_choice() === from) {
        this.device = from;
        const kept = `${cause}: the application keeps its output on the ${from} at the eye sensor's event (state ${state}): getOutputDisplay answers it`;
        return this.end(`${cause} -> SWITCH:${want} (not made)`, 'display', [], [], { device: from, switch: { ...base, changed: false, problems }, switch_unmade: kept, state_from: h4(state0) });
      }
      if (auto !== 0) {
        throw new PlayError(`SWITCH:${want} (the firmware's own, control camapp 3): the application made no output change on the eye sensor's event (state ${eye0} -> ${state}) with property ${EYE_SWITCH_PROPERTY} at ${auto}` +
          (chain.asleep.length ? `; task(s) ${show(chain.asleep)} still sleep after ${Math.round(chain.ns / 1e6)} ms of lab time (H-CHAINREST's bound)` : '') +
          (!this.touch_on && D.HAS_TOUCH ? '; the touch task does not run (touch off): where the touch driver\'s close waits for it (E146, E147), the application\'s event task stays in that close; run with the touch on'
            : this.opts.mutant === 'no-chain-rest' && this.chain_sleeps() ? '; H-CHAINREST left out (the mutant no-chain-rest): the application\'s event task sleeps in the touch driver\'s wake' : ': no reason read'));
      }
      this.device = this.asked = from;
      if (cause === 'lv' && eye0 !== state && Object.values(EYE_STATE).includes(eye0)) { this.set_eye(eye0); this.settle('lv: the eye sensor as it was'); }   // (no eye moved)
      const unmade = `${cause}: the application made no output change to the ${want} on the eye sensor's event (state ${state}); ` +
        `property ${EYE_SWITCH_PROPERTY} reads 0, and its eye handler asks for the output only while that is not 0`;
      return this.end(`${cause} -> SWITCH:${want} (not made)`, 'display', [], [], { device: from, switch: { ...base, changed: false, problems }, switch_unmade: unmade, state_from: h4(state0) });
    }
    // the eye off the finder with the monitor turned to the body: no output, the application's own answer (D, its
    // no-output branch at position 5)
    const off = want === 'tft' && prop === 0 && opened === 0 && this.output_choice() === 'none', hdmi = (opened0 & D.HDMI_MASK) >>> 0;
    const connect = off ? 0 : lookup(hdmi ? HDMI_CONNECT_STATE : CONNECT_STATE, want), mask = (hdmi | d.mask) >>> 0, of = d.prop | (hdmi ? HDMI_PROP : 0);
    if (off) base.output = 'none';
    if (!off && opened !== mask) problems.push(`the firmware's output change left the opened word ${h8(opened)} (${h8(opened0)} before), not the ${want}'s ${h8(mask)}`);
    if (!off && prop !== of) problems.push(`the output-device property is ${show(prop)}, not the ${want}'s ${of}`);
    if (!names.includes('ConnectChangePlay')) problems.push('ConnectChangePlay did not run (the application sent the GUI no 131)');
    if (vt20.length && vt20[vt20.length - 1] !== 0) problems.push(`ChangeOutline vt+20 returned ${show(vt20)}`);
    if (!states.length || states[states.length - 1] !== connect) problems.push(`SetConnectState ${show(states)}, expected ${connect}`);
    if (layout.connect !== connect) problems.push(`connect state ${show(layout.connect)}, expected ${connect}`);
    const tp_mask = this.tp_mask_check(tp_watch, problems, off, hdmi !== 0);
    if (tp_mask) base[tp_mask.screen ? 'tp_mask_screen' : 'tp_mask_race'] = tp_mask;
    if (problems.length) throw new PlayError(`SWITCH:${want} (the firmware's own, control camapp 3): ` + problems.join('; ') + `; trace ${show(shown)}`);
    if (!off) lab.device = want;
    this.switches += 1;
    // (or keeps, E148: the monitor's picture is drawn after the switch, X)
    if (resumed || (this.lv_waits && lab.state() !== STATE_SHOOTING)) this.play_opens = true;
    if (this.scene !== null && this.scene.liveview && !off) this.scene_return();
    this.playview_again();
    const ctrl3 = {};
    for (const dev of Object.keys(D.DEVICE)) ctrl3[dev] = lab.vsc.bank(D.DEVICE[dev].channel, true).get('CTRL3') ?? null;
    return this.end(`${cause} -> SWITCH:${want}`, 'display', [], [], { device: want, switch: { ...base, changed: true, problems, ctrl3 }, state_from: h4(state0) });
  }
  // ---- touch
  // down / move / up at pixel (x, y) of the TFT panel (MODEL_INFO.panels: E143's 0..899, 0..599). A place that is no pixel
  // of it is refused, as the session's touch: tokens refuse it (host/session.mjs): until 2026-12-24 it was moved to the
  // edge without a word, and the firmware had a touch there
  touch(action, x, y) {
    if (!this.touch_on) throw new PlayError('touch is off (--touch off)');
    if (!['down', 'move', 'up'].includes(action)) throw new ValueError(`touch: action ${show(action)} (down, move, up)`);
    const [w, h] = MODEL_INFO.panels.tft;
    if (!Number.isInteger(x) || !Number.isInteger(y)) throw new ValueError(`touch: ${x},${y}: not whole pixels`);
    if (x < 0 || x >= w || y < 0 || y >= h) throw new ValueError(`touch: ${x},${y} is off ${MODEL}'s panel (0..${w - 1}, 0..${h - 1})`);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-touch ${action} ${x},${y}`);
    this.camapp?.sleeper?.wake(`touch ${action}`);
    const lab = this.lab;
    const now = lab.lab_time();
    if (action === 'down') lab.tp_down_ns = now;
    lab.tp_touch = { action, x, y, held_ns: now - (lab.tp_down_ns ?? now) };
    lab.tp_flip = this.opts.mutant !== 'no-flip';                    // no-flip: E143's raw y served unflipped
    const g0 = lab.gestures.length, s0 = lab.tp_status.length, r0 = lab.tp_reads.length;
    // A-TPINT: the controller's INT low; IRQ 132 sets the flag. No sample and no INT from a controller the driver has put
    // to sleep or while it has the panel closed (tp_deaf; the mutant tp-never-stops: all the same)
    if (lab.tp_deaf() && this.opts.mutant !== 'tp-never-stops') lab.tp_slave = null;
    else if (lab.tp_int) {
      lab.tp_int.gio.setLevel(lab.tp_int.pin, 0);
      lab.tp_int.raised++;
    } else {                                           // S-TPINT
      const flag = unpack('<h', lab.sim.read(TP_FLAG, 2))[0];
      lab.call(OLYEVST, { d0: flag, d1: 1 }, null, null, 5000);
    }
    this.settle(`touch ${action}`);
    // the report of the controller the driver read (none read: none)
    lab.tp_image = lab.tp_slave === null ? new Uint8Array(0) : TOUCH_CONTROLLERS.get(lab.tp_slave).report(lab.tp_touch, h, lab.tp_flip);
    const extra = this.touch_extra(g0, s0, r0);            // posts the GUI touches (S-TOUCHMAP)
    const rec = this.end(`touch ${action} ${x},${y}`, 'touch', [], [], extra);
    this.status_reported = lab.tp_status.length;
    return rec;
  }
  touch_extra(g0, s0, r0) {
    const lab = this.lab;
    const posted = this.touch_to_gui();
    this.gesture_reported = lab.gestures.length;
    return { gestures: lab.gestures.slice(g0), tp_status: lab.tp_status.slice(s0).map(([, st]) => st), touch_posted: posted,
      cafwd: lab.cafwd.filter((c) => c.step === lab.step_tag), tp_image: bytesHex(lab.tp_image), tp_reads: lab.tp_reads.slice(r0) };
  }
  // S-TOUCHMAP: post index 109 for every HFW status not yet posted; returns the posts (none where the application
  // forwards the touches itself, app_touch).
  touch_to_gui() {
    const lab = this.lab;
    const posted = [];
    while (this.touch_mapped < lab.tp_status.length) {
      const [, st] = lab.tp_status[this.touch_mapped];
      const gs = lab.status_gesture.get(this.touch_mapped) ?? null;
      this.touch_mapped += 1;
      const km = TOUCHMAP.get(st);
      if ((this.opts.touch ?? 'gui') !== 'gui' || this.app_touch || !km || gs === null) continue;
      this.post_touch(km[0], gs.x, gs.y);
      posted.push({ status: st, kind: km[0], name: km[1], x: gs.x, y: gs.y });
    }
    return posted;
  }
  pending_touch() { return this.touch_on && (this.touch_mapped < this.lab.tp_status.length || this.gesture_reported < this.lab.gestures.length); }
  // After lab time that produced gestures (the driver's timers): one step with the gestures and their GUI posts.
  touch_gui_step() {
    const lab = this.lab;
    this.begin(`${String(this.steps.length).padStart(2, '0')}-touch gesture`);
    this.camapp?.sleeper?.wake('touch gesture');
    const g0 = this.gesture_reported, s0 = this.status_reported;
    const posted = this.touch_to_gui();
    this.gesture_reported = lab.gestures.length;
    this.status_reported = lab.tp_status.length;
    return this.end('touch gesture', 'touch-gui', posted.map(() => this.touch_index), [], { gestures: lab.gestures.slice(g0),
      tp_status: lab.tp_status.slice(s0).map(([, st]) => st), touch_posted: posted, cafwd: lab.cafwd.filter((c) => c.step === lab.step_tag) });
  }
  screen() {
    const s = this.lab.state(), st = this.lab.state_names.get(s) ?? '?';
    if (s === STATE_SHOOTING) return 'shooting';
    if (SCP_STATES.includes(s)) return 'scp';
    if (s >> 8 === 0x05) return 'playback';
    if (st.includes('MENU_LV')) return 'direct';
    if (s === N.STATE_CLOSED) return 'closed';
    if (s === MM.STATE_MENU) return 'menu';
    if (s === MM.STATE_POWER_ON) return 'power-on';
    return 'other';
  }
  // The harness logs trim() bounds: [object, name] (test_lab's trim-growth check: every array that grows while the
  // session idles must be one of them).
  trim_lists() {
    const lab = this.lab;
    let lists = [[lab, 'log'], [lab, 'time_log'], [lab, 'events'], [lab, 'draw_log'], [lab, 'exec_history'], [lab.kernel, 'events'],
      [lab.kernel, 'errors'], [lab, 'settings_log'], [lab, 'rpc_log'], [lab, 'panels'], [lab, 'var226_steps'], [lab, 'native_calls'],
      [lab, 'i2c'], [lab, 'notes'], [lab, 'steps'], [lab, 'dropped_sends'], [lab, 'gui_log'], [lab.lt, 'idle_events'],
      [lab.lt, 'settle_log'], [lab.lt, 'elapse_log'], [lab, 'uiin_codes'], [lab, 'uiin_decoded'], [lab, 'tp_reads'], [lab, 'cafwd'],
      [lab, 'b2_trace'], [lab, 'module9_reads'], [lab, 'xcpu_log'], [this, 'steps'], [lab.kernel, '_delivered'],
      [lab, 'display_sends'], [lab, 'dispq'], [lab, 'dispq_replies'], [lab.lt, 'started']];
    if (lab.nk.intc !== null) lists.push([lab.nk.intc, 'log']);
    // the records of the lab's models that grow with lab time (their counts, *_n, are kept whole for the summaries)
    if (lab.display_task) lists.push([lab.display_task, 'taken']);
    if (lab.change_task) lists.push([lab.change_task, 'taken']);
    if (this.lens) lists.push([this.lens.mcu, 'frames']);
    if (this.cpu2) lists.push([this.cpu2, 'started'], [this.cpu2, 'posts'], [this.cpu2, 'flushes']);
    if (this.cpu3) lists.push([this.cpu3, 'started'], [this.cpu3, 'posts'], [this.cpu3, 'df_turns'], [this.cpu3, 'display_msgs']);
    if (this.cpu1) lists.push([this.cpu1, 'started'], [this.cpu1, 'posts']);
    if (this.camapp?.mdet) lists.push([this.camapp.mdet, 'requests']);
    if (this.camapp?.take) lists.push([this.camapp.take, 'requests']);
    if (this.cpu2?.mvrec) lists.push([this.cpu2.mvrec, 'log']);
    if (this.cpu2?.osd) lists.push([this.cpu2.osd, 'taken'], [this.cpu2.osd, 'replies']);
    if (this.camapp?.take?.shoe) lists.push([this.camapp.take.shoe, 'transfers']);
    // TAKE's log, which the next step's record takes like S-CAMAPP's below (two lines for each frame of --lv-frames on, X),
    // and BC's API calls that go to BC
    if (this.camapp?.take) lists.push([this.camapp.take, 'log'], [this.camapp.take, 'bc_native']);
    // S-CAMAPP's log: the next step's record takes it (take_log); between inputs an idle player grows it (about 10
    // entries a second on the idle shooting screen, X), so that record keeps the last ones
    if (this.camapp) lists.push([this.camapp, 'log']);
    if (!lab.write_sites.size) lists.push([lab, 'writes']);
    if (lab.value_sites.size) lists = lists.filter((x) => x[1] !== 'settings_log');
    return lists;
  }
  // Bounded memory: keep the last `keep` entries of the harness logs (begin() re-marks every step).
  trim(keep = 2000) {
    const lab = this.lab;
    if (this.opts.mutant === 'no-trim') return;
    const small = new Set(['idle_events', 'settle_log', 'elapse_log']);
    // the kernel's native deliveries index the controller's log: take them in before that log is cut, re-index after
    if (lab.nk.intc !== null) lab.kernel._sync_native();
    for (const [obj, name] of this.trim_lists()) {
      const v = obj[name];
      const k = obj === lab.lt && small.has(name) ? 50 : keep;
      if (Array.isArray(v) && v.length > k) {
        const cut = v.length - k;
        v.splice(0, cut);
        if (obj === lab && name === 'exec_history') { lab.menu_first = Math.max(0, lab.menu_first - cut); this.exec_trimmed += cut; }
        if (obj === lab && name === 'draw_log') lab.menu_draw_first = Math.max(0, lab.menu_draw_first - cut);
        if (obj === lab && name === 'dispq') this.dispq_total += cut;
      }
    }
    if (lab.nk.intc !== null) lab.kernel._native_seen = lab.nk.intc.log.length;
    if (lab.tp_status.length > keep) {                     // tp_status indices are kept in step with status_gesture
      const cut = lab.tp_status.length - keep;
      if (this.touch_mapped >= cut && this.status_reported >= cut) {
        lab.tp_status.splice(0, cut);
        const sg = new Map();
        for (const [k, v] of lab.status_gesture) if (k >= cut) sg.set(k - cut, v);
        lab.status_gesture = sg;
        this.touch_mapped -= cut;
        this.status_reported -= cut;
      }
    }
    if (lab.gestures.length > keep && this.gesture_reported >= lab.gestures.length - keep) {
      const cut = lab.gestures.length - keep;
      lab.gestures.splice(0, cut);
      this.gesture_reported -= cut;
    }
    this.marks = null;
  }
  // --debug-api tokens: WINDOWS[:width] (the shown device's displayed GUI windows, zlib + base64; the deflate is
  // env.deflate, node's zlib on the node side), STORE (every scalar store id without a key selector through the
  // firmware's getter, as a digest; src/lab/settings_ids.mjs), INTC, VSC, B2, EYE and XCALL:ctrl_or:ch:en.
  debug_token(tok) {
    const lab = this.lab;
    const isWindows = tok === 'WINDOWS' || tok.startsWith('WINDOWS:');
    // a host without zlib (the browser player) refuses WINDOWS before anything runs (player.mjs env.refuseUnported)
    if (isWindows && !this.env.deflate) throw new Unported('the WINDOWS token without env.deflate (zlib level 6)');
    let planes = {}, err = null;
    if (isWindows) {
      // lab time to the next boundary and the composite first; a token's composite is not a shown frame (a15_frames kept)
      try {
        const n = this.a15_frames;
        this.frame();
        this.a15_frames = n;
        planes = this.last_planes.planes;
      } catch (e) {
        if (!(e instanceof PlayError)) throw e;
        err = e.message.slice(0, 200);
      }
    }
    this.begin(`${String(this.steps.length).padStart(2, '0')}-${tok}`);
    let info = {};
    const ctrl3 = (d) => lab.vsc.bank(D.DEVICE[d].channel, true).get('CTRL3') ?? null;
    if (isWindows) {
      let win;
      if (tok.includes(':')) {
        const width = decimalInt(tok.split(':')[1]);
        if (width !== 800 && width !== 900) throw new ValueError(`token ${show(tok)}: width 800 or 900`);
        const full = displayed_windows(lab, this.device, width);
        win = new Map([0, 1, 2].map((k) => [k, [width, 600, full.get(k)]]));
      } else {
        // each GUI layer as the VSC samples it in the latched bank (A6, the model's rule)
        if (!Object.keys(planes).length) throw new PlayError(`WINDOWS: no composite to take the plane geometry from (${err})`);
        const shown = osd_fetches(lab, this.device);
        win = new Map();
        for (let k = 0; k < 3; k++) {
          const n = `OSD${k + 1}`;
          const pr = planes[n] || {};
          let [w, h] = pr.result === 'drawn' ? [pr.w || 0, pr.h || 0] : [0, 0];
          const bk = (word) => { const v = shown[k][word]; if (v === null) throw new PlayError(`WINDOWS: ${n}'s ${word} is not latched`); return v; };
          const rsz1 = shown[k].rsz1 || 0;
          if (w && rsz1 & 1) w = Math.floor(((w - 1) * bk('rsz2') + 2048) / 4096) + 1;
          if (h && rsz1 & 0x10) h = Math.floor((h - 1) * bk('rsz4') / 4096) + 1;
          const stride = bk('stride'), base = bk('base');
          w = Math.min(w, stride);
          const buf = new Uint8Array(w * h);
          if (w) for (let y = 0; y < h; y++) buf.set(lab.sim.read(base + y * stride, w), y * w);
          win.set(k, [w, h, buf]);
        }
      }
      const sha16 = (b) => this.env.createHash('sha256').update(b).digest('hex').slice(0, 16);
      const sizes = {}, layers = {}, pl = {};
      for (const [k, v] of win) {
        sizes[k] = [v[0], v[1]];
        layers[k] = { w: v[0], h: v[1], sha: sha16(v[2]), z: base64(this.env.deflate(v[2], 6)) };
      }
      for (const [k, v] of Object.entries(planes)) pl[k] = Object.fromEntries(['result', 'x0', 'y0', 'w', 'h'].map((f) => [f, v[f] ?? null]));
      info = { device: this.device, sizes, planes: pl, layers };
    } else if (tok === 'STORE') {
      const ids = new SettingsIds(this.env.rom).store_ids();
      const vals = ids.map((i) => [i, lab.get(i)]);
      info = { ids: ids.length, sha: this.env.createHash('sha256').update(new TextEncoder().encode(spacedJson(vals))).digest('hex').slice(0, 16) };
    } else if (tok === 'INTC') {
      const intc = lab.nk.intc;
      const [total, rows] = intc.xcpu();
      const [acc_total, acc] = intc.accepted();
      info = { pending: [0, 1, 2, 3].map((b) => intc.ipi_pending(b)), xcpu_total: total,
        xcpu: rows.map(([b, v, pc]) => [b, v, h8(pc)]).slice(-8), level2_accepted: acc.filter(([lv]) => lv === 2).length,
        accepted_total: acc_total, irq324_level: intc.level(IRQ.IRQ_IPI), line324: intc.line(IRQ.IRQ_IPI)[0],
        services: lab.xcpu_log.slice(-8).map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'snapshot'))),
        snapshots: lab.xcpu_log.slice(-8).map((x) => x.snapshot), waiting: lab.xcpu_waiting, handler_runs: lab.ipi_handler_runs };
    } else if (tok === 'VSC') {
      const c3 = {}, verdict = {}, bits = {};
      for (const d of Object.keys(D.DEVICE)) c3[d] = ctrl3(d);
      for (const d of Object.keys(D.DEVICE)) verdict[d] = lab.a15_verdict(d);
      for (const d of Object.keys(D.DEVICE)) bits[d] = lab.vsc.assumed(D.DEVICE[d].channel);
      info = { ctrl3: c3, verdict, last: this.a15_last, frames: this.a15_frames, assumed_bits: bits };
    } else if (tok === 'B2') {
      info = { trace: lab.b2_trace.slice(-40).map((t) => t.slice(0, 5)), module9_reads: lab.module9_reads.slice(-20), snapshot: lab.b2_snapshot() };
    } else if (tok === 'EYE') {
      const bank = lab.vsc.bank(D.DEVICE.evf.channel, true);
      const tb = lab.sim.read(EYE_TIMER, 2);
      info = { eye: lab.sim.read(EYE_WORD, 1)[0], word: h8(EYE_WORD), timer: tb[0] | tb[1] << 8, callback: h8(lab.sim.u32(EYE_CALLBACK)),
        evf_osd_planc: [1, 2, 3].map((n) => bank.get(`OSD${n}PLANC`) ?? null), store_first: lab.store_first };
    } else {
      const parts = tok.split(':');
      if (parts.length !== 4 || parts[1] !== 'ctrl_or' || !parts.slice(2).every((x) => /^[0-9]+$/.test(x))) throw new ValueError(`token ${show(tok)}: XCALL:ctrl_or:<ch>:<en>`);
      const ch = Number(parts[2]), en = Number(parts[3]);
      if (!(ch === 1 || ch === 2) || !(en === 0 || en === 1)) throw new ValueError(`token ${show(tok)}: channel 1 (EVF) or 2 (TFT), en 0 or 1`);
      lab.call(CTRL_OR, { d0: ch, d1: en }, null, null, 2000);
      info = { called: `${h8(CTRL_OR)}(${ch}, ${en})`, verdict: lab.a15_verdict(Object.keys(D.DEVICE).find((d) => D.DEVICE[d].channel === ch)) };
    }
    return this.end(tok, 'debug', [], [], { info });
  }
  // ---- S-SCENE: a stand-in for the image sensor (scene.mjs) feeding the live view through the firmware's own
  // through-image path (M7: the through permit 0x501c40d0, the bank element written through the bus window, the TH API
  // 0x501c3f4d with the harness-chosen scaled request, H-REQ). Off until a scene input turns it on; the composite then
  // shows IMG1, which needs A15 (the TH path sets CTRL3 0x41). S1, S2 and REC also act on the scene: S1 focuses on the
  // layer under the AF point, S2 records a capture with the exposure in use, REC starts and ends a clip. That is the
  // harness's, not the firmware's; the camera application, which every play session runs since 2026-10-15, does the AF,
  // the release and the movie recording itself beside it (docs/om1-shutter-spec.md section 7 item 57).
  // a new scene with the lens asked for on the mount, or the built-in lens (lenses.mjs); without either, a free thin lens
  new_scene() { return { ...SC.startScene(this.scene_lens), liveview: false, captures: [], clips: [], frame_no: 0 }; }
  scene_input(change) {
    const lab = this.lab;
    const on0 = this.scene !== null && this.scene.liveview;
    let c = change;
    let want = null;
    if (c !== null && typeof c === 'object' && !Array.isArray(c) && Object.hasOwn(c, 'liveview')) {
      want = c.liveview;
      if (typeof want !== 'boolean') throw new ValueError(`scene: liveview ${show(want)}: true or false`);
      c = { ...c }; delete c.liveview;
    }
    if (want && !on0) this.two_fields_refused(this.hdmi_sink, 'scene: liveview on', 'unplug the display first');
    let drive = null;                                                       // S-ZOOMDRV's lever
    if (c !== null && typeof c === 'object' && !Array.isArray(c) && Object.hasOwn(c, 'zoom_drive')) {
      drive = c.zoom_drive;
      if (!ZOOM_DIRS.includes(drive)) throw new ValueError(`scene: zoom_drive ${show(drive)}: 1 (tele), -1 (wide) or 0 (stop)`);
      c = { ...c }; delete c.zoom_drive;
    }
    const base = this.scene ?? this.new_scene();
    const no = drive ? zoomDriveRefusal(base.lens.mount) : null;
    if (no !== null) throw new ValueError(no);
    const next = { ...SC.applySceneChange(this.zoom_now(base) ?? base, c, lab.lab_time() / 1e9), liveview: base.liveview, captures: base.captures, clips: base.clips, frame_no: base.frame_no };
    if (want !== null) next.liveview = want;
    if (next.meter === 'frame' && !this.camapp?.can_meter()) throw new ValueError(`scene: meter frame: ${this.camapp ? `the metering job of ${MODEL} is not read (S-METER)` : 'the camera application does not run'}`);
    if (next.hot_pixels && !this.camapp?.take?.still) throw new ValueError(`scene: hot_pixels on: the lab makes a still's Bayer frame only where TAKE_MAIN's still states run (${this.camapp ? `not on ${MODEL}` : 'the camera application does not run'}; docs/hle-gaps/4.3.md 4.3.108)`);
    const dark = next.light && !this.scene_light ? lightRefusal(this) : null;
    if (dark) throw new ValueError(`scene: light: ${dark}`);
    this.begin(`${String(this.steps.length).padStart(2, '0')}-S-SCENE`);
    if (next.light) (this.scene_light ??= new SceneLight(this)).ready(next.light);
    this.scene = next;
    if (drive !== null) this.zoom_run(drive);
    else if (c !== null && Object.hasOwn(c, 'focal_mm')) this.zoom_drive = null;   // (moved by hand: the motor stops)
    if (next.liveview && !on0) this.scene_return();
    else if (!next.liveview && on0) { this.lv_waits = false; this.scene_blank(); }
    if (next.liveview !== on0) this.playview_again();
    if (next.light) this.scene_light.live_ready();
    lab.harvest();
    return this.end('S-SCENE', 'scene', [], [], { scene: SC.sceneReport(next), liveview: next.liveview });
  }
  // S-ZOOMDRV (zoomdrv.mjs): the lever pressed toward tele (1) or wide (-1), or let go (0), at this lab time
  zoom_run(dir) {
    this.zoom_drive = dir ? { dir, from_ns: this.lab.lab_time(), from_mm: this.scene.lens.focal_mm } : null;
    if (dir) this.zoom_driven = true;
  }
  // A built-in lens's zoom keys (ZOOM_KEYS), once UI_IN has had them: the motor runs while one is held, from a press on a
  // screen the camera shoots from (camapp.mjs exposes); in the menu and in playback the firmware alone has the key
  zoom_key(cid, action) {
    const dir = this.scene_lens?.builtin ? ZOOM_KEYS[cid] : undefined;
    if (dir === undefined) return;
    if (action === 'down') {
      if (!this.camapp?.started || !this.camapp.exposes()) return;
      this.scene ??= this.new_scene();
      this.scene = this.zoom_now() ?? this.scene;
      this.zoom_run(dir);
    } else if (this.zoom_drive?.dir === dir) {
      this.scene = this.zoom_now() ?? this.scene;
      this.zoom_run(0);
    }
  }
  // the scene with the focal length the motor has reached now, or null where it has not moved since
  zoom_now(sc = this.scene) {
    const d = this.zoom_drive;
    if (!d || !sc?.lens.mount) return null;
    const { focal_mm } = zoomDriveAt(sc.lens.mount, d, this.lab.lab_time());
    return focal_mm === sc.lens.focal_mm ? null : SC.zoomTo(sc, focal_mm, this.lab.lab_time() / 1e9);
  }
  // The native lens (lens.mjs) moved to another zoom step, which it tells the camera in its next state reply, up to 100 ms
  // after: the exposure is planned again then (zoom_tick), as the plan made at the move is the step before's (X, E143
  // with the 12-50). Called where the lens moves (camapp.mjs lens_zoom, in the plan's run), and not where the scene
  // changes: a zoom made in playback or in the menu moves the lens at the return to the shooting screen, and the start's
  // plan moves it from its wide end to the scene's 25 mm. The mutant no-zoomreplan: no second plan
  // (test/test_zoom.mjs's control)
  lens_moved() { if (this.opts.mutant !== 'no-zoomreplan') this.zoom_replan = this.lab.lab_time() + LENS_REPORT_NS; }
  // The motor's run up to now, after an idle slice, a wait's slice and a step: the scene's focal length, and at a new zoom
  // step the camera's (S-EXPOSE's plan with its lens_zoom; between two steps the firmware sees nothing). At the end of
  // the range it stops. True where the focal length moved or the camera planned again: the slice is then one a --replay runs (on_idle_tick)
  zoom_tick() {
    const due = !!this.zoom_replan && this.lab.lab_time() >= this.zoom_replan;
    if (due) {
      this.zoom_replan = null;
      if (this.camapp) this.camapp.planned_for = null;       // (on a setting screen too, where the scene is the last plan's)
      this.camapp?.expose();
    }
    if (!this.zoom_drive) return due;
    const next = this.zoom_now();
    if (next !== null) {
      const step = this.scene.lens.mount.step_mm;
      this.scene = next;
      if (next.lens.mount.step_mm !== step) this.camapp?.expose();
    }
    if (zoomDriveAt(this.scene.lens.mount, this.zoom_drive, this.lab.lab_time()).end) this.zoom_drive = null;
    return due || next !== null;
  }
  // S-SCENE's autofocus: on the person whose face or eye the AF library aims at (face.mjs aim), or on the detected
  // subject LAF has chosen, where the camera's subject detection has one (mdet.mjs focus_depth), else on the layer under
  // the AF point (AF OK), or AF NG. At S1, and at the AF the AFL button asks (take.mjs fcs_report)
  scene_focus() {
    const sc = this.scene;
    if (sc === null || !sc.liveview) return null;
    const [w, h] = this.lv_frame(), z = this.cpu3?.face?.aim()?.depth_m ?? this.camapp?.mdet?.focus_depth() ?? SC.focusAt(sc, this.lab.lab_time() / 1e9, h / w, this.lv_window());
    if (z === null) sc.af = 'ng';
    else { sc.lens.focus_m = z; sc.af = 'ok'; SC.touchScene(sc); }
    return { af: sc.af, focus_m: sc.lens.focus_m };
  }
  // S1 down: that focus, or, where the release's S1 runs no AF (the camera application's focus mode, camapp.mjs HALF_AF),
  // nothing: the lens stays where it is (nor yet, where that AF's result has still to come: camapp.mjs af_native); S2
  // down: a capture with the exposure in use (on S-TAKEPIC's native route at the capture's start instead); REC down: a clip starts or ends.
  scene_key(cid, action) {
    const sc = this.scene;
    if (sc === null || !sc.liveview || action !== 'down') return null;
    if (this.camapp?.keys_refused.includes(cid)) return null;          // a press the release did not take (camapp.mjs key)
    if (cid === 's1' && this.camapp?.s1_af === false) return { af: sc.af, focus_m: sc.lens.focus_m, ...(this.camapp.s1_waits ? {} : { half_af: false }) };
    if (cid === 's1' && this.af) return { af: sc.af, focus_m: sc.lens.focus_m, by_result: true };   // --af native: with the AF's result (afnative.mjs reported, take.mjs fcs_report)
    if (cid === 's1') return this.scene_focus();
    if (cid === 's2') {
      // S-TAKEPIC's native route: the release takes the scene when its capture starts (camapp.mjs takepic_start), which
      // is after this press (50 ms on E143, X; the self-timer's delay) or has none (a touch release), and a press that
      // takes no picture takes no scene
      if (this.camapp?.relseq_retired()) return null;
      if (this.camapp && this.camapp.timer !== null) return null;   // S-RELSEQ's self timer: at its own exposure
      const view = this.scene_capture();
      this.camapp?.card_view(view);                // S-CARD: the scene the image keeps, for S-PLAYVIEW
      return { capture: view.capture };
    }
    if (cid === 'rec') {                 // REC down starts a clip, the next REC down ends it
      const now = this.lab.lab_time(), open = sc.clips.at(-1);
      if (open && open.end_ns === null) { open.end_ns = now; open.seconds = +((now - open.start_ns) / 1e9).toFixed(3); return { clip: open }; }
      const clip = { n: sc.clips.length + 1, start_ns: now, end_ns: null, seconds: null };
      sc.clips.push(clip);
      return { clip };
    }
    return null;
  }
  // S-SCENE's capture now, with the exposure in use: recorded, its frame held for the rec view (S-RECVIEW), and the view
  // S-CARD keeps with the picture; null without the live view. noise: the seed of the picture's noise, else the capture's
  // number: not the count of the frames rendered so far, which a --replay has lower. camera: the exposure the picture is
  // taken with, else S-EXPOSE's plan (a scene whose exposure is set by hand keeps its own). lab_ns: the time of the scene,
  // now but for Live ND's frames (camapp.mjs takepic_nd_expose). flash: the light {gv} the flash on the shoe gives to it
  // (scene.mjs A-FLASHLIGHT), null without one
  scene_capture(noise = null, camera = null, lab_ns = this.lab.lab_time(), flash = null) {
    if (this.scene === null || !this.scene.liveview) return null;
    const { open, ease, ...plan } = this.scene.exposure.camera ?? {}, taken = camera ?? (this.scene.exposure.camera ? plan : null);
    // (open, ease: the live view's aperture and its exposure on the way to the plan's alone)
    const sc = taken || flash ? { ...this.scene, ...(taken && { exposure: { ...this.scene.exposure, camera: taken } }), ...(flash && { flash }) } : this.scene;
    const e = SC.exposureOf(sc);
    const cap = { n: sc.captures.length + 1, lab_ns, shutter_s: e.shutter_s, aperture: e.aperture, iso: e.iso, ev_offset: +e.ev_offset.toFixed(2), focus_m: sc.lens.focus_m, af: sc.af, ...(flash && { flash }) };
    sc.captures.push(cap);
    // window: the Digital Tele-converter's (record_picture takes the shot record's ratio where TAKE filled one); magnify
    // is the live view's alone
    const view = { scene: structuredClone({ ...sc, captures: [], clips: [] }), t: lab_ns / 1e9, frame_no: noise ?? cap.n, capture: cap, window: this.tele_window(), ...shotLight(this) };
    this.capture_frame = this.scene_render(lab_ns / 1e9, sc, view.window, null, view.frame_no);
    return view;
  }
  // S-LIVEEXP: the view of the scene over a part of a long exposure, from one lab time to another, at the camera's aperture
  // and ISO: the light of that time alone, a moving layer smeared over it. A scene whose exposure is set by hand keeps its
  // aperture and ISO. flash: as scene_capture's. No capture of its own; null without the live view
  scene_span(from_ns, to_ns, { aperture, iso }, noise, flash = null) {
    const sc = this.scene;
    if (sc === null || !sc.liveview) return null;
    const own = sc.exposure.mode === 'auto' ? { aperture, iso } : { aperture: sc.lens.aperture, iso: sc.exposure.iso };
    const exposure = { ...sc.exposure, mode: 'auto', camera: { ...own, shutter_s: (to_ns - from_ns) / 1e9 } };
    return { scene: structuredClone({ ...sc, exposure, captures: [], clips: [], ...(flash && { flash }) }), t: (from_ns + to_ns) / 2e9, frame_no: noise, window: this.tele_window(), ...shotLight(this) };
  }
  // window: the part of the frame drawn (lvarea.mjs), by default the live view's now; into: a buffer for the rows
  // (SC.frameBuffer), else the frame has one of its own; noise: its seed (a capture's), else a still scene's own
  // (SC.stillSeed), and for one that moves the count of the frames rendered, which a --replay may have lower
  // (emu/README.md, "What a replay does not repeat")
  scene_render(t_s = this.lab.lab_time() / 1e9, sc = this.scene, window = this.lv_window(), into = null, noise = null) {
    const src = this.lv_frame();
    this.scene.frame_no += 1;
    return SC.renderFrame(sc, src[0], src[1], t_s, noise ?? (SC.moves(sc) ? this.scene.frame_no : SC.stillSeed(sc)), 2, window, into, liveLight(this));
  }
  // The part of the sensor the live view shows now (lvarea.mjs: magnify's area, else the Digital Tele-converter's), null
  // for all of it, without a call of the firmware. The mutant lv-unzoomed ignores magnify and tele-unzoomed the converter,
  // as the lab did before (test/test_lvloupe.mjs's controls)
  lv_window() { return this.lv_magnify() ?? this.tele_window(); }
  // magnify's part alone, null while it shows no enlarged picture; with one H-REQ's rectangle is the whole view
  // (lv_geometry)
  lv_magnify() {
    if (this.opts.mutant === 'lv-unzoomed') return null;
    const g = this.lv?.full ? this.lv.geometry : null;
    return LV.magnifyWindow(this.lab.sim, LV.zoomFns(this.lab.image).magnify, this.lv_tele?.magnify, g?.src.map((n, i) => n / g.frame[i]));
  }
  // (the mutant magnify-in-aspect keeps the aspect ratio's rectangle, as the lab did before 4.2.22)
  lv_full() { return this.opts.mutant !== 'magnify-in-aspect' && this.lv_native() && this.lv_magnify() !== null; }
  tele_window() { return this.lv_tele === null || this.opts.mutant === 'tele-unzoomed' ? null : LV.teleWindow(this.lv_tele.on, this.lv_tele.ratio); }
  // a picture's view (an HDR merge's, a focus stack's: its captures' views) with the converter's ratio (percent) TAKE left in the shot's
  // record, null where none is read
  view_tele(view, ratio) {
    if (ratio === null || this.opts.mutant === 'tele-unzoomed') return;
    for (const v of [view, ...(view.merge ?? view.stack ?? [])]) v.window = LV.teleWindow(1, ratio);
  }
  // The converter's two settings and, on the bodies that keep magnify in settings (E118, E120, E122: facts.mjs
  // liveZoom, docs/model-survey.md finding 187), its three: read with the application's getter at each attach, then
  // followed at every write of the camera states that keep them (STATE_WRITE: d0 kind, d1 index, a1 the value), since
  // a histogram run asks for the frame where the lab may not call the firmware. The reads move no lab time
  tele_read() {
    const { lab } = this, { tele: T, magnify } = LV.zoomFns(lab.image), kept = Object.entries(magnify?.settings ?? {});
    if (T === undefined || isUnmapped(STATE_WRITE)) return;
    const mt = lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false, u16 = (v) => v & 0xFFFF;
    const call = (fn, d0, a0 = 0) => lab.call(fn, { d0, a0 }, null, null, 2000000).d0 >>> 0, value = (v, k) => k === 'at' ? v >>> 0 : u16(v);
    try {
      this.lv_tele = { on: u16(call(T.get, T.on)), ratio: u16(call(T.get, T.ratio)), magnify: kept.length ? Object.fromEntries(kept.map(([k, id]) => [k, value(call(T.get, id), k)])) : null };
      if (this.tele_watched) return;
      this.tele_watched = true;
      const out = lab.alloc(new Uint8Array(4), 4), at = (id) => [u16(call(T.kind, id, out)), u16(call(T.index, id))], on = at(T.on), ratio = at(T.ratio);
      const states = kept.map(([k, id]) => [k, at(id)]), is = (r, [kind, index]) => u16(r.d0) === kind && u16(r.d1) === index;
      lab.observe(STATE_WRITE, (l, r) => {
        if (is(r, on)) this.lv_tele.on = u16(r.a1);
        else if (is(r, ratio)) this.lv_tele.ratio = u16(r.a1);
        else for (const [k, s] of states) if (is(r, s)) this.lv_tele.magnify[k] = value(r.a1, k);
      }, 'obs-lv-tele');
    } finally { if (mt?.machineTime) mt.timeHold(held); }
  }
  // The size of S-SCENE's live-view frame: the whole 4:3 sensor, which the firmware's own area places (lvarea.mjs);
  // under the mutant lv-scaled the lab's 3:2 frame (LV_SCALED)
  lv_frame() { return this.lv_native() ? LV.SENSOR_FRAME : D.LV_SCALED[this.device][0]; }
  lv_native() { return this.opts.mutant !== 'lv-scaled' && LV.areaFns(this.lab.image) !== undefined; }
  // H-REQ's geometry on the lab's device now: the frame, the crop of it shown ([x, y], [w, h]) and the rectangle of the
  // display it fills ([w, h], [x, y]); pixel where the panel's are not square (lvarea.mjs pixelShape). While magnify
  // shows its picture the rectangle is the whole view, or with the HDMI output open the whole panel (D, E143
  // 0x50452c05..0x50452c2f; docs/hle-gaps/4.2.md 4.2.22): the application's histogram lies inside either
  lv_geometry() {
    const frame = this.lv_frame(), full = this.lv_full(), panel = MODEL_INFO.panels[this.device];
    let area = this.lv_native() && !full ? this.hist_area(D.DEVICE[this.device].mask) : null;
    if (area === null && this.lv_native()) area = LV.lvArea(this.lab, this.device);
    if (area !== null && !area.asked && this.hdmi_view?.open()) area = full ? { size: panel, at: [0, 0] } : LV.areaOn(area, panel);   // (the area is the HDMI output's)
    else if (full && area !== null) area = { ...area.full, pixel: area.pixel };
    if (area === null) { const [src, size, at] = this.lab.lv_scaled(this.device); return { frame, crop: [0, 0], src, size, at }; }
    const { size, at, pixel = 1 } = area, [crop, src] = LV.sensorCrop([size[0] * pixel, size[1]], frame);
    return { frame, crop, src, size, at, ...(pixel !== 1 && { pixel }) };
  }
  // The live view's step and its time (s): a moving scene is rendered once per 1/15 s of lab time, at the step's
  // start (so the subjects of subject.mjs are where the shown frame has them); a still one at step 0, now.
  scene_step() {
    const sc = this.scene, now = this.lab.lab_time();
    if (!sc.layers.some((l) => l.speed)) return { step: 0, t: now / 1e9 };
    const step = Math.floor(now / SCENE_STEP_NS);
    return { step, t: (step * SCENE_STEP_NS) / 1e9 };
  }
  // The scene's frame for the next composite: rendered again when the scene changed or one of its layers moves (then
  // at most every 1/15 s of lab time). The VSC's histogram unit asks for it too, at the end of the frame it measures
  // (src/dev/vsc.mjs histSource; in_event: inside a device event, so the rows go through the bus device): its bins
  // are then the scene's of that lab time, whether or not a composite was taken since (a --replay takes fewer).
  scene_frame(in_event = false) {
    const sc = this.scene, lv = this.lv;
    if (lv === null || !(lv.play || sc?.liveview)) return;
    // S-K3IMG: a GUI redraw takes IMG1 off on kind 3 (DMA7 bit 0x20); the lab's attach again, outside a device event
    if (D.K3 && !in_event && lv.device === this.device && this.opts.mutant !== 'k3-no-img1' && !this.lab.k3_attached(this.device, lv.start)) {
      this.k3_attach(lv.geometry);
    }
    if (this.recview_hold || this.playview_hold || this.live_frame) return;   // S-RECVIEW / S-PLAYVIEW / S-LIVEEXP: the shown capture stays
    const direct = in_event ? lv.address : null;
    if (this.through_off) {                        // S-THROUGH: black until the application starts the through image
      if (lv.key !== 'through off') { lv.key = 'through off'; this.lv_load(this.black_frame(), direct); }
      return;
    }
    const { step, t } = this.scene_step();
    this.aperture_follow();
    const key = liveKey(this, sc), window = this.lv_window();   // the scene's fields (recomputed only after a change), the step
    const fresh = key !== lv.key || !deepEqual(window, lv.window), asked = this.nd_asked(sc, in_event);
    if (!fresh && step === lv.step && asked === lv.asked) return;
    lv.key = key; lv.step = step; lv.window = window; lv.asked = asked;
    if (window !== null) this.lv_zoomed = true;
    // each of these frames is in the bank before the next is rendered, so they share one buffer
    this.lv_bytes = SC.frameBuffer(...this.lv_frame(), undefined, this.lv_bytes);
    this.lv_load(this.nd_frame(step, sc, window, asked, fresh) ?? this.scene_render(t, sc, window, this.lv_bytes), direct);
  }
  // Live ND with LV Simulation (ndlive.mjs, A-NDLV-1; docs/hle-gaps/4.2.md 4.2.20): how many of its frames the firmware
  // asks a moving scene's live view to be made of, 0 for none. Inside a device event, where the firmware may not be
  // called, the last answer. The mutant nd-lvsharp does not ask (test/test_ndlive.mjs's control)
  nd_asked(sc, in_event) {
    if (!SC.moves(sc) || this.opts.mutant === 'nd-lvsharp') return 0;
    return in_event ? this.lv.asked ?? 0 : askedFrames(this.lab);
  }
  // ... and the mean of them; null where it is one frame alone. fresh: the scene, its exposure or its window changed, or
  // another picture was shown: the frames are counted from here
  nd_frame(step, sc, window, count, fresh) {
    const now = step * ND_FRAMES_A_STEP;
    if (count < 2) { this.lv_nd = null; return null; }
    if (fresh || this.lv_nd?.count !== count) this.lv_nd = { count, first: now, kept: fresh ? null : this.lv_nd?.kept ?? null, frames: 1 };
    const nd = this.lv_nd, numbers = framesOf(now, count, nd.first);
    nd.frames = numbers.length;
    if (numbers.length < 2) return null;
    this.scene.frame_no += 1;
    this.lv_nd_shown = true;
    const { kept, picture } = SC.meanFrame(nd.kept, sc, ...this.lv_frame(), numbers, SCENE_STEP_NS / ND_FRAMES_A_STEP / 1e9, this.scene.frame_no, 2, window, this.lv_bytes, liveLight(this));
    nd.kept = kept;
    return picture;
  }
  // The live view's blur follows the lens's aperture where the body's lens driver runs (lens.mjs, lensmcu.mjs stopTo;
  // docs/hle-gaps/4.7.md 4.7.70): wide open, the plan's f-number while PREVIEW holds it closed. A movie keeps the
  // plan's: the firmware sends the lens no aperture drive for it in the lab (X), where a camera films at the set
  // aperture (I). The mutant preview-ignored has the plan's all the time, the picture before
  aperture_follow() {
    const cam = this.scene?.exposure.camera;
    if (!cam) return;
    const open = this.lens && !this.movie_shooting() && this.opts.mutant !== 'preview-ignored' ? this.lens.mcu.fnumber() : null;
    if ((cam.open ?? null) === open) return;
    if (open === null) delete cam.open; else cam.open = open;
    SC.touchScene(this.scene);
  }
  // What the live-view plane shows in place of the scene, in words, or null while it shows the scene: a capture or a card
  // image held (S-RECVIEW, S-PLAYVIEW; the frame's sha), black (S-THROUGH), or, on kind 1, IMG1 off or at another buffer
  // than the scene's frame. X, E143 at play's defaults: the rec view clears DMAEN's IMG1 bit (0x2f to 0x0f), playback
  // points IMG1 at its own page (0x98d4d800, the scene's frame at 0x9930a980). On kind 3 IMG1 off is the lab's to put
  // back at the next composite (scene_frame), so it counts as the scene
  scene_covered() {
    const { lab, lv } = this, img = lab.img;
    if (this.recview_hold || this.playview_hold || this.live_frame) return `held ${img?.sha256}`;
    if (this.through_off) return 'black';
    if (this.lv_waits && this.img1_taken()) return 'the firmware\'s own picture';
    if (BOARD.vsc.kind !== 1 || lv === null || lv.device !== this.device || !img?.bus) return null;
    const m = lab.sim.m.devices.vsc.ch[lookup(D.DEVICE, lv.device).channel].m, at = (m[IMG1_DMASADR / 4] << 4) >>> 0;
    if (!(m[VSC_DMAEN / 4] & 0x20)) return 'IMG1 off';
    return at >= img.base && at < img.base + img.height * img.stride ? null : `IMG1 at ${h8(at)}`;
  }
  // S-RECVIEW (camapp mode, at the application's START_RECVIEW / END_RECVIEW callbacks): while the GUI shows its rec
  // view, the live-view plane holds the frame of the last capture instead of the live scene (I: same plane, same
  // scaling). On S-TAKEPIC's native route the application shows the rec view on IMG2, over this plane, which the hold
  // keeps still: its picture is recview_image's.
  scene_recview(on) {
    const sc = this.scene, lv = this.lv;
    if (!on) { if (this.recview_hold) { this.recview_hold = false; if (lv) lv.key = null; } return; }
    if (sc === null || !sc.liveview || lv === null || !this.capture_frame) return;
    this.recview_hold = true;                      // (before the load: a held picture has no peaking, k3_load)
    this.lv_load(this.capture_frame);
  }
  // S-LIVEEXP: the picture ([w, h, rows]) of LIVE TIME or LIVE COMP so far in the live view's plane, in place of the scene until
  // null. On the camera REC_PREPRO's development, which the lab does not run, goes to the same plane (IMG1) by the TH API
  scene_liveexp(picture) {
    const lv = this.lv;
    if (picture === null) {
      if (this.live_frame && lv) lv.key = null;
      this.live_frame = null;
    } else if (this.scene?.liveview && lv !== null && !lv.play) {
      this.live_frame = this.fit_frame(picture, lv.geometry);
      if (!this.through_off && !this.recview_hold && !this.playview_hold) this.lv_load(this.live_frame);
    }
  }
  // S-RECVIEW on S-TAKEPIC's native route (camapp.mjs recview_draw; docs/hle-gaps/4.1.md 4.1.53): the picture ([w, h,
  // rows]) into the element the application's request names, reduced to the size and at the place the request gives, as
  // REC_VIEW's destination record has them. MM gives the element's address and size. The application's DISPLAY cmd 5 then
  // shows the element as IMG2, over the live view's plane. mirrored: the picture's left and right change places
  recview_image({ handle, view, centre, size: [w, h], mirrored = false }, picture) {
    const lab = this.lab, bus = lab.sim.m.devices.bus, name = `S-RECVIEW: the rec view's image, handle ${h4(handle)}`;
    const out = lab.alloc(new Uint8Array(8), 4);
    const status = lab.call(D.MM_SIZE, { d0: handle, a0: out, a1: out + 2, d1: out + 4 }).d0 & 0xFFFF, [W, H] = unpack('<2H', lab.sim.read(out, 4));
    const address = status ? 0 : lab.call(D.MM_ADDRESS, { d0: handle }).d0 >>> 0;
    const at = [(centre[0] - (w >> 1)) & ~1, centre[1] - (h >> 1)], wide = w & ~1, [pw, ph] = picture;
    if (!address || !bus.span(address, 2 * W * H)) throw new FirmwareError(`${name}: MM gives no element in the bus's memory (status ${status}, ${W} x ${H} at ${h8(address)})`);
    if (!wide || !h || at[0] < 0 || at[1] < 0 || at[0] + w > view[0] || at[1] + h > view[1] || view[0] > W || view[1] > H) {
      throw new FirmwareError(`${name}: ${w} x ${h} centred at ${centre.join(', ')} does not fit the view ${view.join(' x ')} in ${W} x ${H}`);
    }
    // (the size is in panel pixels, not square on E129, E132 and E145: 852 x 480 of 960 x 480 for 4:3, X)
    const off = (pixel) => Math.abs(w * pixel * ph - h * pw) > 2 * Math.max(pw, ph);
    if (off(1) && off(this.panel_pixel())) throw new FirmwareError(`${name}: ${w} x ${h} has not the picture's shape, ${pw} x ${ph}`);
    this.reduce_frame(picture, [wide, h]).forEach((row, y) => {
      // (a pair of pixels keeps its Cb and Cr)
      const out = !mirrored ? row : Uint8Array.from(row, (_, i) => row[2 * wide - 4 - (i & ~3) + (i & 1 ? i & 3 : 2 - (i & 3))]);
      bus.write(address + 2 * (W * (at[1] + y) + at[0]), out);
    });
    return { address, at };
  }
  // a frame (YC422 rows) at another size, two-tap linear each way between the samples' centres; the rows alone
  reduce_frame([w, h, rows], [W, H]) {
    if (w === W && h === H) return rows;
    // the taps of one axis: [the first sample, the second, the second's weight of 256]
    const taps = (n, N) => Array.from({ length: N }, (_, i) => {
      const p = Math.max(0, Math.min(n - 1, (i + 0.5) * n / N - 0.5)), a = Math.floor(p);
      return [a, Math.min(n - 1, a + 1), Math.round((p - a) * 256)];
    });
    const luma = taps(w, W), chroma = taps(w >> 1, W >> 1);
    return taps(h, H).map(([a, b, f]) => {
      const p = rows[a], q = rows[b], out = new Uint8Array(2 * W);
      const mix = (i, j, g) => ((p[i] * (256 - g) + p[j] * g) * (256 - f) + (q[i] * (256 - g) + q[j] * g) * f + 32768) >> 16;
      luma.forEach(([i, j, g], x) => { out[2 * x] = mix(2 * i, 2 * j, g); });
      chroma.forEach(([i, j, g], x) => { for (const c of [1, 3]) out[4 * x + c] = mix(4 * i + c, 4 * j + c, g); });
      return out;
    });
  }
  // S-PLAYVIEW (at the finish of S-PLAYSEQ's startSingleFrame, moveCurrent and updateImage, and at endPlayService): while
  // the GUI shows a card image, the live-view plane holds it: view { frame } (camapp.mjs play_show: the picture's file,
  // decoded), false for one with nothing to show (the grey), null: the play service ended. place { box, screen }: the
  // request's box on the display. H-REQ's request is for the whole display in every view, whatever area the live view has
  // there (Image Aspect, the EVF's style) and whatever the picture's shape: the camera's window of IMG1 stays the whole
  // display, and the bars of a picture of another shape lie in the plane's frame (X: E120's DISPLAY task writes its area
  // 720 wide for a 4:3 picture at PLAY, before S-K3IMG's; the 13 bodies of kind 2 likewise with their own play module;
  // the addresses are in test/test_playwindow.mjs). In the plane the picture is fitted to the display (fit_frame) or boxed (INFO's detail view, box_frame).
  // The mutant playview-window asks for the picture's own shape. The service's end makes the live view's own due again.
  // The camera decodes the file onto its image plane (I: same plane; the fit as the play module's own view, X on E143:
  // 1600 x 1200 to 800 x 600 at x 50 of 900, and to 450 x 338 in INFO's box).
  // With S-SCENE's live view off the plane is attached for the picture (lv.play) and left at the display's grey at the
  // service's end; not with --a15 off, under which no composite with the plane can be shown
  // part: the enlarged view's window in the file's pixels (playzoom.mjs zoomWindow), which fills the display instead
  // (nav: with the whole file small in the navigator's place, as the camera's module draws it in the same plane, X)
  scene_playview(view, place = null, part = null) {
    if (view === null) {
      if (!this.playview_hold) return;
      this.playview_hold = false;
      if (this.lv?.play) { this.scene_blank(PLAY_GREY); return; }
      this.lv_area_due = true;
      if (this.lv) this.lv.key = null;
      return;
    }
    if (this.output_pending()) { this.playview_hold = true; return; }
    const attach = this.playview_attach(!!view);
    if (attach === null) return;
    const lv = this.lv, whole = part !== null || place === null || deepEqual(place.box.slice(2), place.screen);
    const picture = view ? view.frame : this.black_frame(undefined, PLAY_GREY), g = this.playview_geometry(part?.view ?? (whole && this.opts.mutant === 'playview-window' ? picture : squareView(this.lab.panel_size(lv.device), this.panel_pixel()))), same = !attach && deepEqual(g, lv.geometry);
    if (D.K3) this.playview_hold = true;           // (before the load, for k3_load)
    const address = this.lv_load(!view ? picture : part ? this.part_frame(picture, g, part) : whole ? this.fit_frame(picture, g) : this.box_frame(picture, g, place), null, same ? null : g);
    if (attach) lv.address = address;
    if (!same) this.lv_request(g);
    this.playview_hold = true;
  }
  // whether the application's own change of display is still to be followed. The request that shows a picture may come
  // before that (PLAY with the output fixed to the monitor, E118: the plane would be attached to the display just
  // closed), so it is followed here; with the DISPLAY task still at the open the picture is drawn once it is
  // (follow_output). So is one asked for within a switch (live_switch's connect) while S-SCENE's plane is still on the
  // display just closed: a request of its own shape there was one outside that display's view on kind 3 (X, E118, the
  // enlarged view: the session ended in S-K3IMG). The switch attaches the plane and draws the picture again
  output_pending() {
    if (this.opts.mutant === 'output-early') return false;
    if (this.camapp?.opened_output) {
      this.follow_output();
      if (this.camapp.opened_output) return true;
    }
    return this.lv !== null && !this.lv.play && this.lv.device !== this.device;
  }
  // the plane for a picture or a page (scene_playview): whether it is attached for it now, null where it cannot be, or
  // where nothing is to be shown (some) and it is not attached
  playview_attach(some) {
    if (this.lv !== null && !(this.lv.play && this.lv.device !== this.device)) return false;
    if (!some || this.a15_mode === 'off') return null;
    this.lab.through_permit(this.device, 1);
    this.playview_attached = true;
    this.lv = { device: this.device, address: null, start: null, geometry: this.lv_geometry(), area: null, key: null, step: null, play: true };
    return true;
  }
  // the picture or the page held, again: the plane was attached for another display or for the live view meanwhile
  playview_again() { if (this.playview_hold) this.camapp?.play_redraw(); }
  // ... and where the firmware took it off or opened the other display meanwhile (img[0] no longer the request's frame):
  // attached and drawn again, at a step's end (through_resend). Kind 3's attach is scene_frame's
  playview_kept() {
    const lv = this.lv;
    if (lv === null || D.K3 || (lv.device === this.device && this.lv_held())) return;
    if (lv.play) this.lv = null; else this.scene_attach();
    this.playview_again();
  }
  // a frame in a box of the display (scene_playview), in the live-view bank's frame: as large as fits in the box, its
  // size in the display's pixels as playhist.mjs fit gives it (X, E143: 450 x 338 and 252 x 338 of 474 x 338), its
  // samples the nearest, and around it the grey E143's native module has there (Y 0x0b, X)
  box_frame([w, h, rows], { crop: [cx, cy], src: [sw, sh], size, at }, { box: [mx, my, bw, bh], screen }) {
    const [fw, fh] = fit(w, h * this.panel_pixel(), [bw, bh]);
    const [W, H, grey] = this.black_frame(undefined, PLAY_GREY), out = grey.map((r) => r.slice());
    // (kind 3: S-K3IMG has the plane's whole frame on the whole view, whatever the geometry says)
    const [vw, vh] = D.K3 ? screen : size, [vx, vy] = D.K3 ? [0, 0] : at;
    const px = (x) => cx + 2 * Math.round((x - vx) * sw / vw / 2), py = (y) => cy + Math.round((y - vy) * sh / vh);
    const x0 = px(mx - (fw >> 1)), x1 = px(mx - (fw >> 1) + fw), y0 = py(my - (fh >> 1)), y1 = py(my - (fh >> 1) + fh);
    const from = Array.from({ length: x1 - x0 }, (_, i) => Math.floor((i + 0.5) * w / (x1 - x0)));
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
      const r = rows[Math.floor((y - y0 + 0.5) * h / (y1 - y0))];
      for (let i = Math.max(0, -x0); i < from.length && x0 + i < W; i++) {
        out[y][2 * (x0 + i)] = r[2 * from[i]];
        out[y][2 * (x0 + i) + 1] = r[2 * (from[i] & ~1) + 1 + 2 * (i & 1)];
      }
    }
    return [W, H, out];
  }
  // S-PLAYVIEW's index view (S-PLAYSEQ's requests 26, 29 and 31): the page's pictures, each fitted into its cell of the
  // GUI's request (cells: [{x, y, w, h, frame}], in the display's pixels, X: the GUI draws its cursor's frame on the same
  // rectangles; frame: playpic.mjs cell's, none for a picture that cannot be shown), over the grey E143's native module
  // fills the plane with (Y 0x0b, X). Where the plane shows a part of the display only (playview_geometry without the TH
  // API), the pictures' parts in it
  scene_playindex(cells) {
    this.scene_page(cells.length > 0, ([pw, ph]) => {
      const [, , rows] = this.black_frame([pw, ph]), page = rows.map((r) => r.map((v, k) => (k & 1 ? v : INDEX_GREY)));
      for (const { x, y, w, h, frame } of cells) {
        if (!frame) continue;
        const [fw, fh, cell] = frame, x0 = (x + ((w - fw) >> 1)) & ~1, y0 = y + ((h - fh) >> 1);
        if (x0 < 0 || y0 < 0 || x0 + fw > pw || y0 + fh > ph) throw new FirmwareError(`S-PLAYVIEW: the index view's cell ${w} x ${h} at (${x}, ${y}) is not on the ${pw} x ${ph} display`);
        cell.forEach((r, n) => page[y0 + n].set(r, 2 * x0));
      }
      return page;
    });
  }
  // a page over the whole display in the live view's plane (S-PLAYVIEW's index view, S-QRPAGE), held until
  // scene_playview(null): paint gives its lines for the display's size and a pixel's width by its height; some: whether
  // anything is to be shown (playview_attach)
  scene_page(some, paint) {
    if (some && this.output_pending()) { this.playview_hold = true; return; }
    const attach = this.playview_attach(some);
    if (attach === null) return;
    const lv = this.lv, { size: [pw, ph] } = this.lab.panel_view(lv.device), pixel = this.panel_pixel();
    const g = this.playview_geometry([pw * pixel, ph]), same = !attach && deepEqual(g, lv.geometry), page = paint([pw, ph], pixel);
    const { size: [w, h], at: [x, y] } = g;
    // (kind 3: the request is always the page's own, for the whole view)
    const part = D.K3 || g !== lv.geometry ? [pw, ph, page] : [w, h, page.slice(y, y + h).map((r) => r.subarray(2 * x, 2 * (x + w)))];
    if (D.K3) this.playview_hold = true;           // (before the load, for k3_load)
    const address = this.lv_load(this.fit_frame(part, g, true), null, same ? null : g);
    if (attach) lv.address = address;
    if (!same) this.lv_request(g);
    this.playview_hold = true;
  }
  // a pixel's width by its height on the lab's display (lvarea.mjs pixelShape): the live view's, or without one the
  // firmware's view getter's, called where the GUI's canvas is scaled (E129, E132 and E145: no other panel is not square)
  panel_pixel() {
    const g = this.lv?.geometry;
    if (g) return g.pixel ?? 1;
    return this.lab.panel_view(this.device).scaled ? LV.lvArea(this.lab, this.device)?.pixel ?? 1 : 1;
  }
  // H-REQ's geometry for a picture held (S-PLAYVIEW). The live view's own where the TH API may not be asked (the
  // through permit off; kind 3 has the lab's attach): the picture is fitted into that
  playview_geometry([w, h]) {
    if (!D.K3 && !this.lab.through_permitted(this.lv.device)) return this.lv.geometry;
    const { pixel = 1 } = this.lv.geometry;
    const frame = this.lv_frame(), [crop, src] = LV.sensorCrop([w, h], frame), [size, at] = this.lab.panel_fit(this.lv.device, src, pixel);
    return { frame, crop, src, size, at, ...(pixel !== 1 && { pixel }) };
  }
  // a frame of any size (YC422 rows) in the live-view bank's, as large as fits in the part a request shows of it (the
  // geometry's crop), its samples the nearest, the display's grey around; stretch: over all of that part, whatever its shape
  fit_frame([w, h, rows], { crop: [cx, cy], src: [sw, sh] }, stretch = false) {
    const [W, H, grey] = this.black_frame(undefined, PLAY_GREY), k = Math.min(sw / w, sh / h), kx = stretch ? sw / w : k, ky = stretch ? sh / h : k;
    if (w === W && h === H && sw === W && sh === H) return [w, h, rows];
    const fw = 2 * Math.round(w * kx / 2), fh = Math.round(h * ky), x0 = cx + ((sw - fw) >> 2 << 1), y0 = cy + ((sh - fh) >> 1);
    const at = Array.from({ length: fw }, (_, x) => Math.min(w - 1, Math.floor((x + 0.5) / kx)));
    return [W, H, grey.map((b, y) => {
      if (y < y0 || y >= y0 + fh) return b;
      const from = rows[Math.min(h - 1, Math.floor((y - y0 + 0.5) / ky))], out = b.slice();
      for (let x = 0; x < fw; x++) {
        out[2 * (x0 + x)] = from[2 * at[x]];
        out[2 * (x0 + x) + 1] = from[2 * (at[x] & ~1) + 1 + 2 * (x & 1)];
      }
      return out;
    })];
  }
  // the window at (px, py), pw x ph, of a picture (YC422 rows) in the live-view bank's frame, over the largest place of
  // the window's shape in the part a request shows of it, and over that the whole picture in the navigator's place (nav,
  // on a screen of the size `screen`); the samples the nearest, outside the picture the display's grey (I: as at 1x)
  part_frame([w, h, rows], { crop: [cx, cy], src: [sw, sh] }, { at, size: [pw, ph], screen, nav }) {
    const [W, H, grey] = this.black_frame(undefined, PLAY_GREY), k = Math.min(sw / pw, sh / ph), out = grey.map((b) => b.slice());
    const draw = (x0, y0, fw, fh, [px, py], [dx, dy]) => {
      const from = Array.from({ length: fw }, (_, x) => Math.floor(px + (x + 0.5) * dx / fw));
      for (let y = Math.max(0, y0); y < Math.min(H, y0 + fh); y++) {
        const v = Math.floor(py + (y - y0 + 0.5) * dy / fh), row = rows[v];
        if (v < 0 || v >= h) continue;
        for (let x = 0; x < fw; x++) {
          const u = from[x];
          if (u < 0 || u >= w || x0 + x >= W) continue;
          out[y][2 * (x0 + x)] = row[2 * u];
          out[y][2 * (x0 + x) + 1] = row[2 * (u & ~1) + 1 + 2 * (x & 1)];
        }
      }
    };
    const fw = 2 * Math.round(pw * k / 2), fh = Math.round(ph * k), x0 = cx + ((sw - fw) >> 2 << 1), y0 = cy + ((sh - fh) >> 1);
    draw(x0, y0, fw, fh, at, [pw, ph]);
    if (nav) {
      const [nx, ny, nw, nh] = nav, sx = fw / screen[0], sy = fh / screen[1];
      draw(x0 + 2 * Math.round((nx - nw / 2) * sx / 2), y0 + Math.round((ny - nh / 2) * sy), 2 * Math.round(nw * sx / 2), Math.round(nh * sy), [0, 0], [w, h]);
    }
    return [W, H, out];
  }
  // S-THROUGH (camapp mode, at the application's ctrlAutoThrough 0x50abd373(ctrl)): ctrl 0 (the menu opens) stops the
  // through image, and the live-view plane shows black until ctrl 1 (I: what the camera's plane shows meanwhile). Called
  // while the firmware runs: the frame changes at the next composite (scene_frame). ctrl 1 also makes H-REQ's request
  // due again, which the step's end sends (through_resend, from CamApp.pump)
  scene_through(on) {
    this.through_off = !on;
    if (on && this.lv !== null) this.through_restart = true;
    if (on && this.hdmi_view) this.hdmi_view.due = true;
  }
  // The application's histogram of the live view and H-REQ's rectangle: the unit measures IMG1 alone, so while that
  // histogram runs IMG1 has the area it asked for last, whatever the aspect ratio's setting says by then. The application
  // computes a new one only at its own next view (X, E143: at the super control panel's end, 0x50bb6c05 with the new
  // aspect, then 0x503ed528; a shot stops the histogram and starts it again with the old area). words: a message DISPLAY
  // takes, before its handler runs: a set keeps its area, a stop ends the histogram, and a start with an area IMG1 does
  // not have sends H-REQ's request for it first, on the DISPLAY task's time (as disptask.mjs's HDMI line time): the
  // start then waits for its own registers to latch, and IMG1's latch with them. On the camera the through image's
  // requests come with its frames (through_resend); in which order the two change there is not read (?). True when it
  // called the firmware. The mutant hist-unfollowed sends nothing and takes the setting's area (test/test_lvarea.mjs's
  // control)
  hist_message([, , cmd, param]) {
    const h = this.app_hist, lab = this.lab;
    if (cmd === HIST_STOP) h.on = false;
    else if (cmd === HIST_SET) {
      const b = lab.sim.read(param, 24), [x, y, w, height] = unpack('<4H', b.subarray(16));
      Object.assign(h, { live: b[4] === HIST_LIVE, size: [w, height], at: [x, y] });
    } else if (cmd === HIST_START) {
      h.on = h.live;
      h.mask = lab.sim.u32(param);
      if (h.on && this.opts.mutant !== 'hist-unfollowed') return this.lv_follow();
    }
    return false;
  }
  // the area of the application's running histogram on the display with this device mask, else null
  hist_area(mask) {
    const { on, size, at, mask: of } = this.app_hist;
    return on && (of & mask) && this.opts.mutant !== 'hist-unfollowed' ? { size, at, asked: true } : null;
  }
  // H-REQ's request for the area the application's histogram starts on, where IMG1 holds the scene's frame with another
  // (where the application took IMG1 off or the through permit is off, through_resend sends it once it may)
  lv_follow() {
    const { lab, lv, hdmi_view: hv } = this, own = lv === null || !this.lv_native() || lv.device !== this.device ? null : this.hist_area(D.DEVICE[lv.device].mask);
    let sent = false;
    if (own !== null && lab.through_permitted(lv.device) && this.lv_held()) {
      const g = this.lv_geometry();
      if (!deepEqual(g, lv.geometry)) { this.lv_request(g, true); sent = true; }
    }
    return hv?.follow() || sent;
  }
  // Whether IMG1's area is still the request's: startPaintBlack takes the image off and leaves its registers, while the
  // command that opens playback (DISPLAY cmd 6, X) fits IMG1's area, scaler and burst count to playback's own picture,
  // and cmd 5 then gives the address and the burst count alone. A request of the lab's in between left the live view's
  // area and scaler under playback's burst count (DMABN_SHORT at every composite, X). The through permit does not tell:
  // it goes off with the image, in a cmd 18 before cmd 6, but where a shot's black has taken the image off already only
  // with that cmd 5 (X, PLAY while Interval Shooting runs, test/test_interval.mjs); nor does the GUI's state, which is
  // still the shooting screen's then on E146 (X)
  lv_area_kept() { return deepEqual(this.lv_area(), this.lv.area); }
  lv_area() {
    const { w } = this.lab.sim.m.devices.vsc.ch[lookup(D.DEVICE, this.lv.device).channel];
    if (BOARD.vsc.kind === 2) return [0x0A4, 0x0A8, 0x0AC].map((off) => w[off / 4] >>> 0);   // IMG1's AREA1 to AREA3 (vsccompose2.mjs)
    const reg = (n) => w[this.lab.vsc.offsets.get(n) / 4] >>> 0;
    return [reg('IMG1AREA1'), this.lab.frame_area2(reg('IMG1AREA2'), reg)];
  }
  // whether the channel's img[0] holds the request's frame
  lv_held() { return this.lab.sim.u32(D.IMG_STATE + D.IMG_STATE_STRIDE * lookup(D.DEVICE, this.lv.device).channel) === this.lv.start; }
  // H-REQ again: on the camera MVR_IMG's tasks call the TH API for the through image's frames (docs/hle-gaps/4.2.md 4.2,
  // D), so once the through image runs again IMG1 holds its frame whatever a request of the application's did to it
  // meanwhile (I: per frame, from the callers' task code). H-REQ asks the TH API once, at the attach; so when the
  // channel's img[0] no longer holds the request's frame, its request is sent again. Under control camapp 3 the menu's
  // DISPLAY cmd 28 on the EVF carries an IMG1 entry with the address 0 (img[0] = 0, IMG1 off) and the close's carries
  // none (docs/hle-gaps/4.3.md 4.3.41, X); a shot's startPaintBlack and playback's entry take IMG1 off on both panels.
  // When it is due: with the application's draw native (bgdraw_native, camapp 3) whenever the through permit is on,
  // the TH API's one gate on the TFT and the EVF (0x501c41a5, docs/om1-vsc-spec.md 10.2, D), which the application
  // clears with the image planes (setThroughPermit(0), startPaintBlack) and sets again (setThroughPermit(1) from
  // rcvShtDrawThrough and endPaintBlack, with IMG1 "keep": docs/hle-gaps/4.2.md 4.2.11, D, X); else once per
  // S-THROUGH restart, as before. Where img[0] still holds the frame it is sent only after a restart or a write of the
  // aspect ratio or the EVF's style (scene_attach) that changed the image's area (lvarea.mjs). Called at a step's end
  // (CamApp.pump), where the harness may call the firmware; true when it sent. The mutant through-no-resend sends
  // nothing (test/test_subject.mjs's control)
  through_resend() {
    const lab = this.lab, lv = this.lv, sc = this.scene, by_permit = lab.bgdraw_native && !D.K3;
    if (this.playview_hold) this.playview_kept();
    if (lv !== null && !lv.play && lv.full !== this.lv_full()) {   // magnify's picture came or went: another rectangle
      this.lv_area_due = true;
      if (this.hdmi_view) this.hdmi_view.due = true;
    }
    if (!this.through_restart && !this.lv_area_due && !by_permit) return false;
    if (['through-no-resend', 'k3-no-img1'].includes(this.opts.mutant) || lv === null || sc === null || !sc.liveview) {
      this.through_restart = this.lv_area_due = false;
      return false;
    }
    // not now, and a restart or a changed area waits
    if (this.through_off || this.playview_hold || lv.device !== this.device || (by_permit && !lab.through_permitted(lv.device))) return false;
    // (kind 3: the lab's own IMG1 attach, S-K3IMG, whose state is the channel's registers, not IMG_STATE. A redraw that
    // took it off is mended at the next composite, scene_frame, with the last geometry, so a changed area goes first)
    const on = D.K3 ? (this.lv_area_due && !this.through_restart) || lab.k3_attached(lv.device, lv.start) : this.lv_held();
    if (on) {
      if (!this.through_restart && !this.lv_area_due) return false;
      this.through_restart = false;
      // while the application's histogram runs IMG1 keeps its area (hist_message), and the setting's waits for its stop
      this.lv_area_due &&= this.lv_native() && this.hist_area(D.DEVICE[lv.device].mask) !== null;
      lv.full = this.lv_full();
      if (deepEqual(this.lv_geometry(), lv.geometry)) return false;
    } else if (!this.through_restart && !(by_permit && this.lv_area_kept())) return false;   // (IMG1 is playback's)
    this.through_restart = false;
    this.through_resends += 1;
    this.scene_attach();
    return true;
  }
  // The peaking's part of H-REQ (docs/hle-gaps/4.2.md 4.2.16). The application's through command, TAKE_FUNC's command 29
  // (E143 0x5042404f's send at 0x50424544, its one sender 0x50bcc339), has the flag 0x4000 in its parameter's halfword +2
  // while the peaking is on (0x5042419e, from CapThr's colour +388 at 0x50bcc39a; D, X). On the camera the flag goes
  // through EXP to MVR_IMG, whose builder of the peaking's request fields (0x50453e43, D) then writes egpk_exec 1, the
  // frame's Sv and the parts of display.mjs egpkParts. Neither runs here, so H-REQ takes the flag from the command
  through_command(command, param) {
    if (command === THROUGH_UPDATE && param) this.peak_flag = !!(this.lab.sim.u32(param) >>> 16 & THROUGH_PEAKING);
  }
  // { sv, level, colour, highlight } of the live view's request now, or null: the three settings as MVR reads them, by
  // their camera-state kinds (its property table, E143 0x60652d70, D: the same three on all 19 bodies; the settings
  // MODE_PEAKING_COLOR, _LEVEL and _HIGHLIGHT), and the exposure's Sv (S-EXPOSE's plan, APEX x 256 as the rows of the TH
  // API's threshold table 0x602c16e4: 1280 for ISO 100). A held picture and a stopped through image have none (D:
  // rec_misc's request leaves the field 0). The mutant peaking-unsent leaves the request as it was before (the control)
  egpk_now() {
    if (!this.peak_flag || this.opts.mutant === 'peaking-unsent' || !this.scene?.liveview || this.through_off || this.recview_hold || this.playview_hold) return null;
    const sv = this.camapp?.plan?.sv ?? Math.round(256 * Math.log2(SC.exposureOf(this.scene).iso / 3.125));
    const [level, colour, highlight] = ['level', 'colour', 'highlight'].map((n) => this.state_of(PEAKING_KINDS[n]));
    return { sv, level, colour, highlight };
  }
  // the camera state of a setting's kind (its low byte), as MVR reads the ones above
  state_of(kind) { return this.lab.call(STATE_READ, { d0: kind, d1: 0, a0: 0 }, null, null, 200000).d0 & 0xFF; }
  // H-REQ's request again where the peaking changed (the key, a setting, the ISO): on the camera the next frame's
  // request has it. Called at a step's end (CamApp.pump); true when it sent
  peak_resend() {
    const { lab, lv } = this;
    if (lv === null || lv.start === null || lv.device !== this.device || (!this.peak_flag && !lv.egpk)) return false;
    if (D.K3 ? this.recview_hold || this.playview_hold || this.through_off : !lab.through_permitted(lv.device) || !this.lv_held()) return false;
    this.peak = this.egpk_now();
    if (deepEqual(this.peak, lv.egpk)) return false;
    if (D.K3) {                                     // S-ENGPEAK: the outline is drawn into the frame, so the frame again
      lv.egpk = this.peak;
      this.lv_load(this.live_frame ?? this.scene_render(), null, lv.geometry);
      return true;
    }
    this.lv_request(lv.geometry);
    return true;
  }
  // S-RECFILE (storage.mjs): the frame of a picture's file, S-SCENE's frame rendered again from the scene kept with the
  // capture (camapp.mjs S-CARD's view), or black for a capture without the live view, at the size the camera records
  // (rec.mjs H-PICSIZE; 3:2 where REC_FILE is not native, S-RECFILE). Its field is the part of the live view's frame
  // (lv_frame) that the aspect keeps: of the 4:3 sensor the whole width, as H-REQ's crop of it (lvarea.mjs sensorCrop);
  // of the lab's 3:2 frame the whole height where the picture is narrower (the sides cut; D, 4:3: 800 x 600 of its 900 x
  // 600 at x 50, docs/hle-gaps/4.2.md 4.2.7), else the whole width (the renderer keeps the middle rows)
  picture_frame(view, [w, h] = this.storage?.rec?.picture_size() ?? D.LV_SCALED[this.device][0]) {
    if (!view || (view.stack && !view.picture)) return this.black_frame([w, h]);    // (a focus stack's is made as REC runs: focusrun.mjs)
    if (view.picture) return view.picture[0] === w && view.picture[1] === h ? view.picture : resized(view.picture, [w, h]);   // a multiple exposure's sum (rec.mjs multi_sum)
    const src = this.lv_frame(), full = Math.max(w, 2 * Math.round(h * src[0] / src[1] / 2));
    const x = (full - w) >> 2 << 1;
    // (an HDR merge's: the lab's picture of its captures, A-HDRMERGE-1)
    const [, , rows] = view.merge ? SC.mergeFrame(view.merge, full, h, view.frame_no) : SC.renderFrame(view.scene, full, h, view.t, view.frame_no, 2, view.window, null, view.light ?? null);
    return [w, h, full === w ? rows : rows.map((r) => r.subarray(2 * x, 2 * (x + w)))];
  }
  get jpeg_full() { return this.opts.jpeg === 'full' || this.rec_wb_develop(); }
  // The same picture for a file with all its detail (--jpeg full; docs/hle-gaps/4.3.md 4.3.113), a row at a time
  // (stillrows.mjs), at the size [w, h] the image library asks its codec for. A picture made of Bayer frames of the
  // live view's detail (view.picture) and black are enlarged. scale: the file's pixels a drawn one takes
  picture_rows(view, [w, h], scale) {
    if (!view || view.picture || view.stack) return frameRows(view?.picture ?? this.black_frame([16, 12]), [w, h]);
    const src = this.lv_frame();
    return sceneRows(view, [w, h], Math.max(w, 2 * Math.round(h * src[0] / src[1] / 2)), { scale });
  }
  black_frame([w, h] = this.lv_frame(), luma = 0) {
    const row = new Uint8Array(2 * w).fill(luma);
    for (let x = 0; x < row.length; x += 2) row[x + 1] = 128;
    return [w, h, Array.from({ length: h }, () => row)];
  }
  // Whether IMG1 of the display shown is the firmware's own: under control camapp 3 playback's module draws its picture
  // there, with the device's through permit off (X, E143, E146 and E147, the eye in playback: the opened display's
  // img[0] at a page of playback's, the closed one's 0, both permits off; in the menu and on the shooting screen img[0]
  // is 0 until the lab's request)
  img1_taken() {
    const { lab, device } = this, img = lab.img;
    if (!this.camapp?.native_tra || D.K3 || lab.through_permitted(device)) return false;
    const at = lab.sim.u32(D.IMG_STATE + D.IMG_STATE_STRIDE * lookup(D.DEVICE, device).channel) >>> 0;
    if (at === 0 || at === this.th_start) return false;                                                // (the scene's own frame)
    // on E144 and E148 playback's bank begins in the last rows of the scene's frame (X)
    return !(img?.bus && at >= img.base && at < img.base + img.height * img.stride) || (lab.img_decoded?.() ?? []).some((d) => d.dst === at);
  }
  // The live view on the display shown, after a change of it or as the scene is turned on: attached, or, where IMG1 is
  // the firmware's, once that is over (follow_output, at each step's end and after each idle slice). Attached at once it
  // stood in the picture's place until the next one, and on E147 left its area under playback's burst count
  // (DMABN_SHORT). Playback that ends in the menu leaves it waiting there too: the application has stopped its through
  // image, and with no change of display the menu gets no request (X, E143 and E147: attached in the menu, E147's
  // shooting screen after it was another than with the eye at the finder from the start). Playback the application opens
  // in the switch itself (native_switch, `resumed`) has the live view wait before its picture is there too
  // (play_opens), until that is up or the shooting screen is back
  scene_return() {
    const taken = this.img1_taken();
    if (taken || this.lab.state() === STATE_SHOOTING) this.play_opens = false;
    this.lv_waits = taken || this.play_opens || (this.lv_waits && this.through_off);
    if (!this.lv_waits) this.scene_attach();
  }
  scene_attach() {
    const lab = this.lab, dev = this.device;
    lab.through_permit(dev, 1);
    this.tele_read();
    this.aperture_follow();
    const frame = this.through_off ? this.black_frame() : this.recview_hold ? this.capture_frame : this.live_frame ?? this.scene_render(), g = this.lv_geometry();
    if (D.K3) { this.lv = null; this.peak = this.egpk_now(); }
    const address = this.lv_load(frame, null, g);
    this.lv = { device: dev, address, start: null, geometry: null, full: this.lv_full(), area: null, egpk: null, key: this.through_off ? 'through off' : null, step: null, window: null };
    this.peak = this.egpk_now();
    this.lv_request(g);
    // a write of the aspect ratio or of the EVF's style (the super control panel's too, which stops no through image):
    // H-REQ's request due again, sent where the area changed (through_resend); I: the camera's next frame has the new area
    const fns = this.lv_native() ? LV.areaFns(lab.image) : undefined;
    if (fns !== undefined && !this.lv_watched) {
      this.lv_watched = true;
      lab.observe(MM.PROP_SET, (l, r) => { if ([fns.aspect, fns.finder].includes(r.d0 & 0xFFFF) && this.lv !== null) this.lv_area_due = true; }, 'obs-lv-area');
    }
    // the VSC's histogram unit reads the bank at the end of the frame it measures: the scene's frame of that time
    lab.sim.m.devices.vsc.histSource = () => this.scene_frame(true);
    this.hdmi_view?.attach();                      // and on the HDMI output, where it is open
  }
  // S-SCENE's frame into the bank, at the lab's place in the buffer (LV_SCALED_CROP), the same for each frame of an
  // attach. g: the geometry of the request to come. On kinds 2 and 3 the place is moved left by up to 30 pixels, so
  // that the request's crop starts on a 64-byte boundary: on kind 2 the TH API leaves the rest of the start to the
  // plane's position register, whose effect vsccompose2.mjs does not have (SPOS_UNMODELLED; 1:1 and 3:4 start at x 180
  // and 314), and S-K3IMG writes no such register
  lv_load(frame, direct = null, g = null) {
    if (g !== null) this.lv_origin = [D.LV_SCALED_CROP[0] - (BOARD.vsc.kind !== 1 ? g.crop[0] % 32 : 0), D.LV_SCALED_CROP[1]];
    // the element is MM's own allocation, held until the plane is blanked (scene_blank; 4.3.96). Not on kind 3, whose
    // element only holds the lab's own buffer (S-K3IMG), nor under the mutant lv-unallocated (the lab until 4.3.96)
    if (this.lv_element === null && direct === null && !D.K3 && this.opts.mutant !== 'lv-unallocated') {
      this.lv_element = this.lab.lv_alloc(SCENE_BANK);
    }
    if (D.K3) return this.k3_load(frame, direct, g ?? this.lv?.geometry ?? null);
    return this.lab.load_lv_frame(frame, SCENE_BANK, this.lv_element ?? 1, this.lv_origin, direct);
  }
  // Kind 3's part of lv_load: with the peaking on, the part of the frame the request shows, at the size it is shown at
  // and with the outline drawn in (S-ENGPEAK, engpeak.mjs), in the place where that part begins. The attach follows
  // where the bank's frame changes its form. Inside a device event (direct) the form stays
  k3_load(frame, direct, g) {
    const had = this.k3_peak, [x, y] = this.lv_origin;
    if (direct === null) this.k3_peak = g === null || this.through_off || this.recview_hold || this.playview_hold ? null : this.peak;
    const peak = g === null ? null : this.k3_peak;
    if (peak) this.engpeak_used = true;
    const address = peak ? this.lab.load_lv_frame(engineOutline(shownPart(frame, g.crop, g.src, g.size), engineParams(this.lab, peak)), SCENE_BANK, 1, [x + g.crop[0], y + g.crop[1]], direct)
      : this.lab.load_lv_frame(frame, SCENE_BANK, 1, this.lv_origin, direct);
    if (!had !== !this.k3_peak && this.lv?.geometry) this.k3_attach(this.lv.geometry);
    return address;
  }
  // H-REQ: the TH API's request for the frame in the bank, with this geometry (nested: display.mjs live_view), and with
  // the peaking where it is on. The API looks its threshold up by the level of the request before (0x501daec5 reads it
  // before 0x501dcfb9 stores this one's, D), so on the camera the next frame's request brings a new level into force: the
  // lab, which sends one per change, sends that second one too
  lv_request(g, nested = false) {
    const { lab, lv } = this, { device: dev, address } = lv, [x, y] = this.lv_origin, peak = this.peak;
    const send = () => lab.live_view(dev, D.ThRequest.scaled(D.deviceMask(dev), address, [x + g.crop[0], y + g.crop[1]], g.src, g.size, g.at).with_egpk(peak), [], [], nested);
    if (peak && !D.K3 && this.peak_levels.get(dev) !== peak.level) { send(); this.peak_levels.set(dev, peak.level); }
    lv.egpk = peak;
    // S-K3IMG: no TH API on kind 3 (docs/hle-gaps/4.9.md 4.9.4); the mutant k3-no-img1 leaves IMG1 as the firmware has
    // it, and th-no-request does where the TH API is (test/test_k2lv.mjs's control)
    const th = D.K3 ? (this.opts.mutant === 'k3-no-img1' ? { img0: address, start: address } : this.k3_attach(g))
      : this.opts.mutant === 'th-no-request' ? { img0: address, start: address }
        : send();
    if (th.img0 !== th.start) throw new PlayError(`S-SCENE: the TH API left img[0] = ${h8(th.img0)}, not the request's start ${h8(th.start)}`);
    lv.start = this.th_start = th.start;
    lv.geometry = g;
    if (BOARD.vsc.kind !== 3) lv.area = this.lv_area();
  }
  // S-K3IMG's attach of the frame in the bank with H-REQ's geometry
  k3_attach({ crop, src, size, at }) {
    const [x, y] = this.lv_origin;
    return this.lab.live_view_k3(this.lv.device, this.lv.address, [x + crop[0], y + crop[1]], this.k3_peak ? size : src, size, at);
  }
  scene_blank(luma = 0) {
    if (D.K3) this.peak = null;
    this.lv_load(this.black_frame(undefined, luma));
    this.lv = null;
    if (this.lv_element !== null) { this.lab.lv_free(SCENE_BANK, this.lv_element); this.lv_element = null; }
  }
  // the body set to film (the mode dial at MOVIE, E147's still / movie switch off still), or a movie being recorded
  movie_shooting() {
    const at = this.posswitch_at.get('still_movie'), sw = at === undefined ? null : BY_ID.get('still_movie');
    return this.dial_at_movie() || !!this.camapp?.filming() || (sw?.status === 'wired' && !/still/i.test(sw.labels[at]));
  }
  dial_at_movie() { return MODE_DIAL.names[this.mode_index]?.name === 'MOVIE'; }
  // (asked: the display the eye sensor and the LV button ask for, which is not device where the application shows its own)
  status() {
    const lab = this.lab, s = lab.state();
    let menu = null;
    if (s === MM.STATE_MENU && lab.var226 !== null) {
      // the page's reading of the menu (property getters the lab calls), as the step records' (H-LABWAIT, nav.mjs end):
      // it moves no lab time. X, 2026-12-22, E143: each status with the menu open took 3,436 ns, so an input in the
      // menu ran that much after its logged lab time in a --replay
      const mt = lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false;
      let st;
      try { st = this.state(); } finally { if (mt?.machineTime) mt.timeHold(held); }
      const m = st.menu ?? {};
      menu = { screen: st.screen, tab_id: m.tab_id ?? null, page: m.page ?? null, pages: m.pages ?? null, row: m.cursor_row ?? null, f: m.f ?? null };
    }
    const lists = [lab.log, lab.time_log, lab.events, lab.draw_log, lab.exec_history, lab.kernel.events, lab.settings_log, lab.native_calls,
      lab.i2c, lab.lt.idle_events, lab.lt.elapse_log, lab.lt.settle_log, this.steps].reduce((n, v) => n + v.length, 0);
    const mask = this.touch_on ? lab.sim.u32(TP_MASK_WORD) : null;
    const heap = {};
    for (const [k, v] of lab.heap_stats.entries()) heap[k] = v;
    heap.top = lab.heap - HLE.HEAP;
    const bits = {};
    // (null for a switch the model's UI_IN does not read: E142 has no Fn lever or monitor switch, apply_uiin_layout)
    for (const c of ['lever', 'monitor', 'rotate', 'strobe', 'grip', 'profile_control']) bits[c] = BY_ID.get(c).status === 'not-wired' ? null : this.bit_of(c);
    return { gui: h4(s), gui_name: lab.state_names.get(s) ?? '?', panel: lab.panels.length ? lab.panels[lab.panels.length - 1][1] : null,
      screen: this.screen(), device: this.device, asked: this.asked, tp_mask: mask,
      tp_gestures: [...GESTURES].sort((a, b) => a[0] - b[0]).filter(([b]) => mask && (mask & b)).map(([, n]) => n),
      lab_ns: lab.lab_time(), gate: lab.sim.u32(B7_GATE), pressed: [...this.pressed].sort(), mode_dial: this.mode_index,
      mode_dial_positions: MODE_DIAL.names, bits,
      ...(this.cdial_index !== null ? { creative_dial: this.cdial_index, creative_dial_positions: BY_ID.get('creative_dial').labels } : {}),
      ...Object.fromEntries(KEPT_SWITCHES.filter((id) => this.posswitch_at.has(id)).flatMap((id) => [[id, this.posswitch_at.get(id)], [`${id}_positions`, BY_ID.get(id).labels]])),
      ...(this.carried !== null ? { carried: this.carried } : {}),
      dispq: this.dispq_total + (lab.dispq ? lab.dispq.length : 0), menu, engine_total: lab.exec_history.length + this.exec_trimmed,
      harness_entries: lists, heap, layout: lab.b2_snapshot(), a15: this.a15_status(), a15_frames: this.a15_frames, switches: this.switches,
      eye: lab.sim.read(EYE_WORD, 1)[0], xcpu: lab.xcpu_log ? lab.xcpu_log.length : 0, xcpu_waiting: lab.xcpu_waiting ?? 0,
      ...(this.camapp !== null ? { camapp: this.camapp.status() } : {}),
      ...(this.lens_mount !== null ? { lens_mount: this.lens_mount } : {}),
      ...(this.acc?.tilt.some((deg) => deg !== 0) ? { tilt: this.acc.tilt.slice() } : {}),       // [roll, pitch], while the camera is not level
      ...(this.sensors?.heading ? { heading: this.sensors.heading } : {}),
      ...(this.camapp?.take?.shoe?.flash_used ? { flash: this.camapp.take.shoe.flash?.flash ?? null } : {}),       // S-SHOEFLASH, once one was on the shoe
      ...(this.scene !== null ? { scene: { ...SC.sceneReport(this.scene), liveview: this.scene.liveview, captures: this.scene.captures.slice(-5), clips: this.scene.clips.slice(-5) } } : {}) };
  }
  // The page's A15 line: the text while the shown frame rests on A15, else the guard's verdict.
  a15_status() {
    const a = this.a15_last ?? {};
    return { mode: this.a15_mode, assumed: !!a.assumed, verdict: a.verdict ?? null, why: a.why ?? null,
      text: a.assumed && this.a15_mode === 'auto' ? a15_text(a) : (a.assumed ? 'A15 assumed (--a15 on): CTRL3 bit 6 meaning unknown' : null) };
  }
}
PlaySession.SET_HOOKS = 2000;

