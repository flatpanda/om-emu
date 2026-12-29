// Rear-TFT and EVF output of OM-Emu (VscDebug, DisplayLab: the display
// stand-ins, the lab clock rules, steps, H-TIMER, H-BOOTTIME, start / open, compose, H-RESEND and qewr_posts;
// also the K-native display routing (native_display), the GUI buffers and palettes, the IMG test frame and its
// level-3 attach, the bus window helpers and the live view (ThRequest, the through permit, the TH API), the A6 edge
// guard's IMG branch, dump; the module functions test_card, aspect_code, demo_gui and the colour conversions).
// write_png / write_outputs need zlib and a file system: checks/lib/png.mjs (node), handed to src as env.writeOutputs.
// Addresses are disassembly notation (0x50000000 + body offset) unless marked run-time.
import { A, MODEL, MODEL_INFO, IMAGE_BASE, fact, refuseUnmapped } from '../fw/model.mjs';
import { areaOn } from './lvarea.mjs';
import { BOARD, boardKnows } from '../fw/board.mjs';
import * as IRQ from './irq.mjs';
import { OsdLab, OSD_DEFAULTS } from './osd.mjs';
import { RTOS as RTOS_NAMES } from './rtos.mjs';
import { FirmwareError, disasm, runtime, where } from './hle.mjs';
import { packRegs } from './sim.mjs';
import { ValueError, IndexError, RuntimeError, AssertionError, lookup } from './errors.mjs';
import { vscTables } from '../dev/vscregs.mjs';
import { show } from '../util/show.mjs';
import { deepEqual } from '../util/equal.mjs';
import { pack, unpack, unpackFrom, bytesHex, u32, u16, sameBytes } from '../util/bytes.mjs';
import { hex, hexDigits as fx, hex8 as h8 } from '../util/hex.mjs';
import { gui_palette } from './osdfmt.mjs';
import { TOUCH_ARGS_E143, DISPLAY_START_E143 } from '../fw/facts-const.mjs';
import { queueBindInit, stageZeroCalls, stepTimer } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';

// the model's VSC (src/fw/board.mjs; E143: 0x9bb80000, channels of 0x8000, the output block 0x9bb98000)
// kinds 2 and 3 (LATER): the TFT and the EVF on channel 0, no output block; kind 3 has one timing bank for both
// (src/dev/vsc.mjs), so the channel takes the line time of the device the session opens (DisplayLab.open)
const BV = BOARD.vsc, GEN2 = BV.kind === 2;
export const LATER = GEN2 || BV.kind === 3;
export const K3 = BV.kind === 3;
export const VSC = BV.base, VSC_CHANNEL = Array.from({ length: BV.channels }, (_, c) => BV.base + BV.stride * c);
export const VSC_OUTBLOCK = LATER ? null : 0x9BB98000;
export const OUTPUT = 0x89000000, DEBUG = 0x89800000, DOORBELL = 0x89810000, STUB = 0x89900000, DOORBELL_STUB = A(0xA2100400);
export const CMD_ADVANCE = 1, CMD_RUN_TO_FRAME = 2, CMD_COMPOSE = 3, CMD_CLEAR = 4, CMD_RUN_TO_EVENT = 5;
export const DBG_ERR_TOTAL = 0x08, DBG_NOTE_TOTAL = 0x0C, DBG_T = 0x10, DBG_LAST_RESULT = 0x1C, DBG_ARG0 = 0x20;
export const DBG_EVENT_SOURCES = 0x30, DBG_HIST_ZERO_READS = 0x34, DBG_HIST_ASSUMED = 0x38, DBG_HIST_KEPT_READS = 0x3C, DBG_CHAN = 0x40, DBG_HDR = 0x100, DBG_LEVEL_ASSUMED = 0x140, DBG_HILIGHT_OFF = 0x144, DBG_HILIGHT_ON = 0x148, DBG_PLANE = 0x180, DBG_ERR_RING = 0x400, DBG_NOTE_RING = 0x1000;
export const CH_ASSUME = 0x38, CH_ASSUME2 = 0x36, CH_VIEW = 0x39, DBG_FLAGS = 0x4000, DBG_FLAGS_SIZE = 0x1400, ERR_SLOTS = 64, NOTE_SLOTS = 512;
export const ERRORS = ['NONE', 'REG_UNKNOWN', 'WIDTH', 'MIRROR_WRITE', 'MIRROR_LIVE', 'RO_WRITE', 'DEBUG_CPU_WRITE',
  'DOORBELL', 'NOT_LATCHED', 'FIELD_MODE', 'WINDOW', 'MIX_UNOBSERVED', 'PLANC_UNOBSERVED', 'FMT_UNMODELLED',
  'SPOS_UNMODELLED', 'DMA_FIELD', 'DMABN_SHORT', 'DMA_RANGE', 'RSZ_UNMODELLED', 'PEAK_BC', 'BG_FIELD', 'OSDCP2_FIELD',
  'PAL_UNWRITTEN', 'PAL_FIELD', 'UNWRITTEN', 'NOT_RUNNING', 'ORDER', 'FEATURE_UNOBSERVED', 'HIST_UNMODELLED'];
export const NOTES = ['NONE', 'RESET_READ', 'MIRROR_RESET_READ', 'SRAM_RESET_READ', 'OUT_READ', 'MONI3_IDLE',
  'COMPOSE_RESET', 'ASSUMED', 'SPOS_A18', 'PLANC_ZERO', 'VIEW', 'HIST_NO_SOURCE'];
export const PLANES = ['IMG1', 'IMG2', 'IMG3', 'OSD1', 'OSD2', 'OSD3'];
export const HDR = ['channel', 'width', 'height', 'frame', 'errors', 'pal_unwritten', 'skipped', 'drawn', 'ox', 'oy',
  'mix_flags', 't_lo', 't_hi', 'status', 'assumed', 'view'];
export const PAL_BASE = 0x4400;

// channel: the VSC channel of the device (E143 TFT 2, EVF 1, HDMI 0; kind 2: TFT and EVF on 0, HDMI 1, D 0x5002361c;
// kind 3 as kind 2, src/fw/board.mjs FAMILIES.E118); code: the DISPLAY OPEN's parameter, the display's code of the
// device (E143's mask: TFT 1, EVF 2; the EVF's per build, src/fw/facts.mjs evfCode: 2 on the E143 and E144 families,
// 6 on the E118 family, whose 2 is the NTSC video output; their TFT is 1, D: docs/om1-vsc-spec.md section 12); mask:
// the device's bit in E143's through permit (THROUGH_PERMIT), IMG fit (IMG_FIT) and palette request (H-RESEND, its
// DISPLAY cmd 4), null on the kind-3 VSC's bodies, whose forms of the three take no device mask (deviceMask; D:
// api_disp_Set_Through_Permit stores one byte for its device argument 2 alone, api_disp_Disp_Update_Osd_Color_Pallet
// takes a device type 0..2; the addresses are in docs/model-survey.md finding 101)
export const DEVICE = {
  tft: { mask: K3 ? null : 1, code: 1, channel: LATER ? 0 : 2, prop: 1, vtotal_fn: A(0x501D8ABA), period: A(0xA32DB47C) },
  evf: { mask: K3 ? null : 2, code: fact('prop.evf_code', 2), channel: LATER ? 0 : 1, prop: 8, vtotal_fn: A(0x50023BAB), period: A(0xA32DB428) },
};
// the device's mask (DEVICE), refused where the body's forms take none
export function deviceMask(device) {
  const mask = lookup(DEVICE, device).mask;
  if (mask === null) throw new FirmwareError(`${device}: this body's through permit, IMG fit and palette request take no device mask (E143's THROUGH_PERMIT, IMG_FIT and PALETTE_RESEND have no counterpart of that form here; src/lab/display.mjs DEVICE)`);
  return mask;
}
// the VSC channel of a device's composite and attach, channel 0 for 'hdmi' (which DEVICE, the panels' table, has not)
const channelOf = (device) => (device === 'hdmi' ? HDMI_CHANNEL : lookup(DEVICE, device).channel);
export const PERIODS_US = [16683, 20000, 10000, 8341];
// The HDMI channel of E143, E146 and E147 and its format table's period and vertical-total getters
// (docs/hle-gaps/4.9.md 4.9; D)
export const HDMI_CHANNEL = 0, HDMI_MASK = 0xFF000004, HDMI_TYPE = 4, HDMI_PERIOD_FN = A(0x501D5996), HDMI_VTOTAL_FN = A(0x501D5A67);
// a getter's form: `and 0xff000000,d0; lsr 24,d0; mul 80,d0; add table,d0; mov d0,a0; mov (field,a0),d0` (fc e0 00 00 00
// ff, f8 c4 18, f9 14 50, fc c0 imm32, f1 e0, f8 00 field), the period's field 4, the vertical total's 40 (E143; E146
// 0x501dba41 / 0x501dbb12, E147 0x501e339e / 0x501e346f, the same form, D)
const HDMI_GETTER = [0xfc, 0xe0, 0x00, 0x00, 0x00, 0xff, 0xf8, 0xc4, 0x18, 0xf9, 0x14, 0x50, 0xfc, 0xc0, null, null, null, null, 0xf1, 0xe0, 0xf8, 0x00];
const HDMI_PERIOD_FIELD = 4, HDMI_VTOTAL_FIELD = 40;
export const VSC_IRQ = VSC_CHANNEL.map((_, c) => BOARD.intc.irq_vsc0 + 2 * c);
// the vsync event flag id word of each channel (E143 ch0 HDMI, ch1 EVF, ch2 TFT; kind 2 ch0 TFT and EVF, ch1 HDMI)
const VSYNC_E143 = [A(0x6004305E), A(0x600430DE), A(0x60043178)];
export const VSYNC_FLAG_IDS = LATER ? [VSYNC_E143[1], VSYNC_E143[0]] : VSYNC_E143;
// flags a channel's ISR sets besides its own (E144's ch0 also sets 0x600417b2, waited by another task: MODEL_INFO)
export const VSYNC_ALIAS_IDS = MODEL_INFO.vsync_alias_flags ?? [];
export const OLYEVCL = A(0x5002BEDD), OLYQERD = A(0x5002C067), OLYQEWR = A(0x5002C151), OLYTASS = A(0x5002C6E5);
export const GET_TID = A(0x5001091E), SYNC_SEND = A(0x5002E39D), PROP_GET = A(0x503EE3BF);
export const OLYEVWT = [...RTOS_NAMES].find(([, name]) => name === 'OlyEvWt')[0];
export const TP_I2C_WRITE = A(0x501E4DFD), TP_I2C_READ = A(0x501E4F2A);
// a build without a touch-panel driver (E145, src/fw/facts.mjs touchDriver) has no touch I2C functions to hook and
// runs as --touch off (src/lab/play.mjs touch_on)
export const HAS_TOUCH = fact('touch_panel.driver', true);
// S-TPREGLIST: a register list the touch driver writes over its I2C transport outside the touch I2C write (fact
// 'touch_regs', src/fw/facts.mjs touchRegList: E118's power-up command list's op 9, ten writes to registers 0x1cxx of
// slave 0x48; none on E143 and the other bodies), stood in as the write is: each entry {low byte, value} of its table
// recorded as a write to the slave (the register's high byte, then the entry's two bytes), the transport not run (its
// channel's completions are not modelled on the E118 family's board: run, the transport's open returned and the list's
// first completion wait left the touch task waiting for good, X); returns 0
export const TOUCH_REGS = fact('touch_regs', null) ?? null;
// a touch I2C call's length (which 'write' or 'read'; fact 'touch_args', src/fw/facts.mjs touchArgs: E143's write
// takes it at sp+20 and its read in a1, the E144 driver's at sp+24 and sp+40), looked up when the hook runs; the
// data or buffer is a0 on both
export function tpLength(lab, r, which) {
  const at = fact(`touch_args.${which}_len`, TOUCH_ARGS_E143[`${which}_len`]);
  return at.reg ? r[at.reg] & 0xFFFF : u16(lab.sim.read(r.sp + at.sp, 2), 0);
}
// a touch I2C read's register address: the low bytes of the registers that hold it, the high first (fact
// 'touch_args.read_addr': E143's d1, the E144 driver's d1 and a1)
export function tpAddr(r) {
  return fact('touch_args.read_addr', TOUCH_ARGS_E143.read_addr).reduce((a, k) => a << 8 | (r[k] & 0xFF), 0);
}
export const DISPLAY_TASK_INIT = A(0x501C2F13), DISP_SYNC_INIT = A(0x507F2FE0);
// its call frame is its one call site's (hle frame(): E143 [0, 4]; E144's boot calls it `call 0x50021444,[],16` at
// 0x50024ef2, D; E139's with [d2], 20, X)
// the DISPLAY task's loop, on a port the static task that runs to the DISPLAY queue's receive (fact 'dispq.loop',
// src/fw/facts.mjs displayLoop)
export const DISPLAY_LOOP = A(0x501C3035), DISPLAY_QUEUE = A(0x600432D4), DISPLAY_TID = A(0x60042D92);
export const CHANGE_LOOP = A(0x501C6D8C), CHANGE_QUEUE = A(0x60043378), CHANGE_WAIT_POLL = A(0x501C74E3);
// a model whose DISPLAY task runs the device changes itself has no DISPLAY_CHANGE task (E144: "[CHG] START" .. "[CHG]
// END" at 0x501711a4..0x50171cc6, D): no CHANGE stand-ins (fact display.change_task, src/fw/facts.mjs displayChangeTask).
// Its EVF's first open creates a task of that name, which the kernel starts and runs natively (CHANGE_ENTRY, fact
// display.change_entry, src/fw/facts.mjs displayChangeEntry; null where the build creates none)
export const HAS_CHANGE = fact('display.change_task', true), CHANGE_ENTRY = fact('display.change_entry', null);
export const GPI_UPDATE_DISPLAY = A(0x510BD4EE);
export const PALETTE_RESEND = A(0x503E52C7), RESEND_KIND = { tft: 1, evf: 32 }, RESEND_SEND_RETURN = A(0x503EC117), DISPIF_ASYNC = A(0x60357648);
export const EXPECTED_ERRLOG = new Map([[0x1C005002, 'camera state store 0x500417da empty in the lab (id read 0)'],
  [0x37005208, '0x501d8e24: mode from the state store is 0, not 1/2'],
  // the device-state table (8-byte slots: a registry key and its entry) is filled by its module's init in the boot,
  // which the lab does not run; a slot read first fills itself with the same lookup of its key and logs this code
  // (docs/model-survey.md, E140: D on E140 and E142; the same fill on E143, E144 and E137, X)
  [0x24000615, 'device-state slot filled on first read (the boot\'s fill of the table is not run)'],
  // the device open calls a wait that attaches an interrupt the lab does not model and polls its flag for 150 ms
  // (`mov 150,d1; call W`), and on its timeout logs this code; held on E144, E139, E142 and E140 only (X, a scan of
  // the 18 expanded images for its `mov imm32,d0`; each body's site and IRQ in its src/fw/models.mjs entry, D)
  [0x37005206, 'device open: its 150 ms interrupt wait times out (the interrupt is not modelled)']]);
// a body whose file system runs natively (src/fw/models.mjs card_fs, src/lab/storage.mjs) adds the logs its card's
// queries make in the lab (each with its evidence in the model's entry)
for (const [code, why] of (MODEL_INFO.card_fs?.native && MODEL_INFO.card_fs.errlog) || []) EXPECTED_ERRLOG.set(code, why);
// the TG-5s' accelerometer task asks the A/D driver for its thermistor every tenth sample (src/lab/acc.mjs, form 'pin'),
// and the driver's channel table is empty where H-ADINIT does not run: ten of these a second
if (MODEL_INFO.acc_native && fact('acc', null)?.form === 'pin') EXPECTED_ERRLOG.set(0x19001406, 'the A/D driver\'s table is empty in the lab: no channel for the accelerometer\'s thermistor');
// where the display module cancels its short step timers as another kind (E120, E122: src/fw/facts-system.mjs stepTimer),
// a change of the display within 100 ms of a step makes the firmware log this and go on (D; the open of the EVF, X)
export const STEP_TIMER_LOG = 0x19001806;
export const TASK_STACKS = [A(0xA20F0000), A(0xA20C0000), A(0xA2090000)];
export const TASK_CALLERS = [A(0xA2100300), A(0xA2100340), A(0xA2100380)];
// S-DISPQ: the lab time a display run on a firmware task may run at its idle points
const RUN_TIME_MS = 2000;
export const TIMER_INIT = A(0x50058959);
export const HW_TIMER_PTR = A(0xA32CA47C);
// the table the hardware-timer init walks: the one it keeps in HW_TIMER_PTR, or its fixed table where the build has
// one (fact hw_timer, src/fw/facts.mjs hwTimer)
const hwTimerTable = (sim) => { const t = fact('hw_timer', { ptr: HW_TIMER_PTR }); return t.table ?? sim.u32(t.ptr); };
export const HW_TIMER_GUARD_RETURNS = new Map([[A(0x50064323), 0x5201], [A(0x50064352), 0x5202], [A(0x5006437D), 0]]);
export const HW_TIMER_PROGRAM = [A(0x50064478), A(0x5006449B), A(0x500644FA)];
// the timer facts of the boot steps (src/fw/board.mjs timer): read where a step needs them, so a board that does not
// give them yet still loads (the E118 family's)
const hwTimerChannels = () => BOARD.timer.hw_channels;   // E143 [16, 32)
// the software tick's period in lab ns as the boot step programs it: the tick asks for 2000, its reload (E143: 2.001
// ms, X), or 1999 where the timer start takes one off (2.000 ms; E144/E146/E147: reload 1999, 0x50055f4d, D; E147 X;
// fact timer.reload_less_one, src/fw/facts.mjs timerReloadLessOne)
export const softTickPeriod = () => (fact('timer.reload_less_one', false) ? 2000000 : 2001000);
export const TICK_INIT = A(0x5003121C), HW_TIMER_INIT = A(0x500642DD), TICK_ISR = A(0x50031198);
export const DEFER_INIT = A(0x5005304D), DEFER_TASK = A(0x500530F7);
// H-QUEUEBIND's init, read once per block (the rule scans the whole block)
const queueBinds = new WeakMap();
const queueBindFor = (img) => { if (!queueBinds.has(img)) queueBinds.set(img, ruleOf(img, 'queueBindInit', () => queueBindInit(img))); return queueBinds.get(img); };
// H-STAGE0's calls, read once per block (src/fw/facts.mjs stageZeroCalls), and the bodies it runs on: the E143 family,
// whose stage 0_3..0_l the rule reads with the same forms (D, docs/hle-gaps/4.6.md 4.6.22)
const stageZeros = new WeakMap();
const stageZeroFor = (img) => { if (!stageZeros.has(img)) stageZeros.set(img, ruleOf(img, 'stageZeroCalls', () => stageZeroCalls(img))); return stageZeros.get(img); };
const stepTimers = new WeakMap();
const stepTimerFor = (img) => { if (!stepTimers.has(img)) stepTimers.set(img, ruleOf(img, 'stepTimer', () => stepTimer(img))); return stepTimers.get(img); };
const STAGE0_BODIES = ['E143', 'E146', 'E147'];
export const TIMER_TABLE = A(0xA32C5620), TIMER_SLOTS = 32, HW_TIMER_TABLE = A(0xA32C5500), HW_TIMER_SLOTS = 12;
export const TICK_HANDLE = A(0xA32C5930), TICK_CALLBACK = A(0x50058FFC), EVF_TIMER_HANDLE = A(0xA32C1F4C), TIMER_DELETE = A(0x500589D7);
export const GUI_BUFFER_TABLES = [A(0x62B3DFDC), A(0x62B3DFE4), A(0x62B3DFEC)];
export const IMG_FIT = A(0x501DF31A), IMG_FORMAT = A(0x501E1E95), IMG_ADDRESS = A(0x501E20C6);
export const GUI_PALETTES = [[0, 62], [1, 63], [2, 61]];
export const MM_BANK_TABLE = A(0x606DC498), MM_BANKS = 0x77;
// ---- live view through the firmware's own API (M7)
export const TH_API = A(0x501C3F4D), THROUGH_PERMIT = A(0x501C40D0), PERMIT_WORD = A(0xA32DB3A8), OPENED_WORD = A(0xA32DB39C);
export const IMG_STATE = A(0xA32DB480), CTRL_FIELD_BYTE = A(0xA32DDD3C), CMM_STATE_BYTE = A(0xA32DDB81), MM_ADDRESS = A(0x50534DD1);
// MM's allocation of an element: d0 the bank << 8, a0 where its handle goes (u16), 0 in d0 when done; and its free: d0
// the handle (called at 0x5040c6e0 and 0x50404123, D)
export const MM_ALLOC = A(0x50534A3D), MM_FREE = A(0x50534BBD);
// MM's size of a handle's element: d0 the handle, a0 and a1 where its width and height go (u16), d1 a third output (u32)
// not read; 0 for a handle it knows (rec_misc's call 0x5054c1e4, whose from_area the two are)
export const MM_SIZE = A(0x50535324);
// the state's bytes per channel, what the request has less than E143's before its coordinates and whether they name the
// element's size (fact display.through, src/fw/facts.mjs throughApi; without it E143's)
const THROUGH = fact('display.through', null) ?? { stride: 3112, cut: 0, area: true };
export const IMG_STATE_STRIDE = THROUGH.stride;
export const BUS_WINDOW = A(0x50036DA4), BUS_RESTORE = A(0x50036D95), BUS_WINDOW_REG = 0x98100058, BUS_SEGMENT = 0x08000000;
export const LV_BANK_TABLE = A(0x602C2D61);
// MM's live-view banks, bank -> [base, size, count]: 0x0A the body's own (board fact lv_bank, src/fw/facts.mjs lvBank);
// the other three E143's (the table LV_BANK_TABLE, order 0a, 18, 0e, 75; E146's and E147's are not read), which only
// checks/check_liveview.mjs uses
export const LV_BANKS = new Map([[0x0A, [BOARD.lv_bank.base, BOARD.lv_bank.size, BOARD.lv_bank.count]],
  ...(BOARD.vsc.kind === 1 ? [[0x18, [0x98D4D800, 0x16F0800, 5]], [0x0E, [0x95F6C800, 0x16F0800, 2]], [0x75, [0xEE087500, 0x16F0800, 5]]] : [])]);
export const LV_FROM_AREA = BOARD.lv_bank.area;
export const LV_STRIDE = 2 * LV_FROM_AREA[0];
// S-K3IMG (kind 3, the E118 family): the lab's own live-view buffer in the scene bank's element, which the lab's IMG1
// attach (DisplayLab.live_view_k3) shows: 1920 x 1080 YC422 rows, so the scene's 1440 x 1080 fits (LV_SCALED_CROP)
const LV_FROM_AREA_K3 = [1920, 1080], LV_STRIDE_K3 = 2 * LV_FROM_AREA_K3[0];
export const TH_REQUEST_SIZE = 224;
// What the memory manager's handle -> address logs of an element nobody holds (docs/hle-gaps/4.3.md 4.3.96; D): its status
// method answers 2 where the element's bit of the bank's mask is 0 (the address is computed all the same), 4 for an
// element or a bank there is not. Only a load into an element the lab did not allocate (lv_alloc) allows them
export const MM_UNALLOCATED = new Map([[0x08010004, 'MM handle -> address: no such element or bank (0x50534dd1, status 4)'],
  [0x08010005, 'MM handle -> address: the element is not allocated (0x50534dd1, status 2; the address is computed)']]);
export const A19_BIT = 4, A20_BIT = 8, A_VSCHIST3_BIT = 16, A_EVFLEVEL_BIT = 32, A_HILIGHT_OFF_BIT = 64, A_HILIGHT_ON_BIT = 128, A_IMGLEVEL_BIT = 512, A_IMGARGB_BIT = 2, A_IMGSCALE_BIT = 0x400, A_FIELDS_BIT = 256, A_PEAK_BIT = 0x800, A_OSDBLINK_BIT = 0x1000;
export const OPT_IN = { A15: 'CTRL3 = 0x41, as left by the live-view setup (0x501e04b7(ch, 0) ORs 0x40 into the v1.9 value 1 in progressive scan), does not change the composite of the latched bank',
  A19: 'IMG3 with format 2 and PLANC 0x1000, 0x1100 or 0x1074 (bit 12, the format setter\'s per-pixel alpha bit, with the level field at 0, at A7\'s full 128 or at 58, the EVF face layer\'s transmittance 70 that api_disp 0x503e69b8 sets under camapp 3; the face/AF frame plane CPU 3\'s DISP_FRAME draws, A(0x501dcb1a) setup) is rows of 8-bit indices, nearest-neighbour scaled by its resize steps (output pixel i of row j takes source column floor(i * sh / 4096) of source row floor(j * sv / uv): one per pixel on the TFT, each twice on the EVF, sh = sv = 2048); index 0 leaves the pixel below, 1..7 replace it with the YCbCr word at +0xD00 + 4 * index (Cr << 16 | Cb << 8 | Y, as the channel setup A(0x501db1b4) converts the frame colours of A(0x51016e3e)); +0xD00..+0xD1C then do not change the composite otherwise',
  A20: 'HILIGHT1 (+0x5D0) written 0 shows what HILIGHT1 unwritten shows (A13): highlight and shadow off; its setters only read-modify-write bit 0 (the layer) and bits 0x330 (the two modes) (D)',
  'A-HILIGHT-1': 'the highlight unit\'s registers HIAREA1-3, HIBC and HILIGHT2-4 leave the composite unchanged while HILIGHT1 is written 0, the highlight\'s and the shadow\'s mode off: DISPLAY cmd 7 writes them before cmd 8 sets a mode, and the end, cmd 8 with both modes off, leaves them written (D: A(0x501e1ac2), A(0x501e1b8f)); that the chip looks at none of them then is I',
  'A-HILIGHT-2': 'the highlight unit on (HILIGHT1 [9:8] the highlight\'s and [5:4] the shadow\'s mode: 1 steady, 2 blinking), its registers in the forms of their writers: inside HIAREA the IMG1 pixels whose Y is at or above the highlight\'s level (HILIGHT2 [15:8], 192 + the byte / 4) show HILIGHT3\'s colour and those at or below the shadow\'s ([7:0] / 4) HILIGHT4\'s, under the planes above; a blinking mode shows them for HIBC frames of the channel\'s count and not for the next HIBC (D: the modes, the levels, the colours, the period; I: Y as the level compared, the whole replacement, the layer 0 as IMG1 and 1 as IMG2, the blink\'s phase)',
  'A-EVFFIELDS-1': 'on the EVF (channel 1) a two-field scan (SYNC1 bit 24 clear, SYNC4 the second field\'s lines, every area\'s y and height halved and its AREA3 the same y) shows the picture the progressive scan does: each field every other row, the first the even ones, the planes\' vertical steps being the whole picture\'s; and CTRL2 1, CTRL3 8, VLFRM 0x1110, a blink count of 31 and a kept AREA3, which a change between the two scans leaves, change nothing in either (I)',
  'A-IMGARGB-1': 'IMG2 with format 3 (R8G8B8a8) and PLANC 0x1100 (the per-pixel alpha bit at the full level) is rows of 4-byte pixels alpha, B, G, R, each colour through the full-range BT.601 of the palettes and blended by alpha / 255 over the planes below, at 1:1; a scaled plane shows nothing while every pixel of it has alpha 0, and is refused otherwise, but for A-IMGARGB-2 (I: the byte order, kind 2\'s, and the blend)',
  'A-IMGARGB-2': 'a scaled IMG plane in format 3 with its own alpha (A-IMGARGB-1\'s on kind 1, the same on kind 2) is taken two taps wide and two high, linear, by the steps its registers hold, each of the four stored bytes on its own, the tap past the source\'s last column or row being that one again, and the result is blended as at 1:1 (D: the setters of the steps take no format; I: the taps, the bytes each on their own, the edge)',
  'A-HILIGHT-3': 'the highlight unit of the kind-2 and kind-3 VSC on (HILIGHT1 +0x250, its modes where A-HILIGHT-2 has them), its registers in the forms of their writers: the IMG1 pixels whose Y is at or above HILIGHT2 [15:8] show HILIGHT3\'s colour and those at or below [7:0] HILIGHT4\'s, under the planes above, as A-HILIGHT-2 reads the unit; on kind 2 inside AREA28-30 and a blinking mode for BC3 [7:0] frames of the channel\'s count and not for the next (D: the modes, the levels, the colours, the window, the period; I: what A-HILIGHT-2 infers); on kind 3, whose code writes no window and no period, over the whole video area (I) and a blinking mode held in its shown half (the period is ?)',
  'A-IMGLEVEL-1': 'IMG2 at a PLANC of 2 x a level 1..127 is blended over the planes below it by level / 128 (D: the level is 128 - the image request\'s img_trans; I: the curve); any other PLANC but 0x100 stays PLANC_UNOBSERVED',
  'A-PEAK-1': 'the peaking unit (PEAK1 bit 0) on for IMG1, its registers in the forms of their writers (0x501e25cd, 0x501e27c8, 0x501e2832, 0x501e2967): IMG1 is shown at the request\'s place (its area register starts two lines earlier, D); inside PEAKAREA a pixel whose Y, through the curve PEAK10-14 and the zero-sum 5 x 5 filter PEAK6-8, is above PEAK2 or below PEAK3 shows PEAK4\'s or PEAK5\'s colour, and PEAK9 moves the Y of the plane\'s other pixels (D: the values and their fields; I: the order of the steps, the 8-bit Y, the comparison, the offset\'s use); with PEAK1 written 0 the registers it was left with change nothing (I)',
  'A-PEAK-2': 'the peaking unit of the kind-2 VSC (PEAK1 +0x32c bit 0) on for IMG1, its registers in the forms of their writers: read as A-PEAK-1 reads the OM-1\'s, IMG1 at the request\'s place (its area register starts two lines earlier, D) and inside AREA25-27 the pixels whose Y, through the curve PEAK10-14 and the filter PEAK6-8, is above PEAK2 or below PEAK3 in PEAK4\'s or PEAK5\'s colour, PEAK9 on the Y of the plane\'s other pixels (D: the values and their fields, the filter\'s and the curve\'s words the OM-1\'s; I: what A-PEAK-1 infers); with PEAK1 0 the unit is not looked at (I)',
  'A-AFPLANE-2': 'on the kind-2 VSC IMG3 with format 2, the per-pixel alpha bit and the full level (control 0x201100; the AF frame\'s plane, which DISP_FRAME draws) is rows of 8-bit indices, scaled as the OSD planes are (A6); index 0 leaves the pixel below, 1..7 replace it with the word at +0x2e00 + 4 * index (Cr << 16 | Cb << 8 | Y, converted from DISP_FRAME\'s colour table by the channel\'s set-up, D), as A19 reads the OM-1\'s plane (I)',
  'A-OSDBLINK-1': 'a pixel of an OSD plane with bit 7 set takes the palette entry of its low seven bits for the half period in the plane\'s OnBC [7:0] (frames) and nothing for the next (D: the half period, 128 entries a palette; X: the GUI draws the empty battery\'s sign so; I: that bit 7 is the blink, and the phase)',
  'A-VSCHIST-3': 'the histogram unit\'s registers (HIST1, HISTAREA1-3, HIST2, HIST3) written in the forms of their only writers (the set-up A(0x501e127f), A(0x501e1488), the start A(0x501e14a4)) leave the mixer output unchanged: the unit is a measurement the CPU reads back (bins at +0x4000) and the histogram shown is drawn by CPU 2 into a GUI layer from them (D, X); that the unit adds nothing to the output is I',
  'A-EVFLEVEL-1': 'on the EVF (channel 1) an OSD plane whose PLANC is 2 x a level below 128 of the EVF level table A(0x602ae4b4) (126 .. 38: the brightness steps\' OSD levels, 101 at +-0 and 89 the menu\'s dim among them) shows its palette colours scaled toward black by level / 128, each pixel still blended by its own tra: the level is the OSD\'s own brightness, not its opacity (I: only the EVF\'s brightness path writes it, trading it against the panel\'s byte; the TFT\'s brightness writes none; DISPLAY cmd 5 / 6 name the IMG field a transmittance); any other level, plane or channel stays PLANC_UNOBSERVED',
  'A-EVFLEVEL-2': 'on the kind-2 and kind-3 VSC an OSD plane whose level word (OSD7-9 +0x2e0) is below 0x100 shows its palette colours scaled toward black by level / 0x100, each pixel still blended by its own tra, as A-EVFLEVEL-1 has it: the words\' percentages are written on the EVF alone, by its brightness path (D; X: no TFT session has one below 0x100), and fall as the panel\'s light rises (D, E144); that the level is the OSD\'s own brightness, not its opacity, is I; a level above 0x100 is drawn as full (I)' };
// Whether a composite rests on A15: bit 0 of its header's ASSUMED word on kind 1 alone (src/dev/vsccompose.mjs). The
// kinds without CTRL3 give the word a bit per plane drawn at an assumed level, bit 0 IMG1's (src/dev/vsccompose2.mjs)
export const restsOnA15 = (header) => !LATER && ((header.assumed ?? 0) & 1) !== 0;
// ASSUMPTIONS and STAND_INS_M8: the texts write_outputs records (checks/lib/png.mjs)
export const ASSUMPTIONS = {
  "A1": "OSDCP2 bit 4n = 1 displays palette sel n at +0x400 (0x4800 + 0x800n), 0 the other bank",
  "A2": "the whole written bank latches into the mirror at the frame boundary, before INTST bit 0",
  "A3": "MONI3[14:0] counts lines up from 0 at the boundary",
  "A4": "MONI3 bit 16 = 1 in field 1, always in progressive scan, whatever SYNC4 holds",
  "A5": "plane order bottom->top as configured (default IMG1, IMG2, IMG3, OSD1, OSD2, OSD3)",
  "A6": "OSD nearest: column round_half_up(i*step/4096) (the edge pad 0x501db6d5 / 0x501db824 computes the last column so for a step that is a multiple of 4, as the firmware writes), row floor(j*step/4096); IMG two-tap linear, trusted only for the IMG1 steps, area and DMA geometry 0x501df31a wrote for the attached frame, with the fetched span inside that frame (harness IMG_EDGE_UNKNOWN otherwise); behaviour at the last column/row with a second tap past the source is unknown",
  "A7": "OSD blend (src*tra + dst*(31-tra) + 15) // 31; PLANC 0x100 = plane fully applied; PLANC 0 = plane not drawn (record PLANC_ZERO); IMG fmt 0 opaque",
  "A8": "IMG format 0 bytes Y0 Cb Y1 Cr, full-range BT.601, chroma per pixel pair",
  "A9": "PNG = inverse full-range BT.601 of the mixer output (JFIF integers), no gamma",
  "A10": "frame period from the firmware period word; OlyTaSS argument in ms",
  "A11": "O1BC..O3BC/IMG2BC/IMG3BC = 0x10F (the TFT/EVF open value) does not change the mixer output",
  "A12": "channel 2 IMG1 vertical step RSZ4 is in 1/8192 (all other planes and channels 1/4096)",
  "A13": "registers the model does not read do not change the mixer output in the state the v1.9 TFT/EVF paths leave them in: CTRL2/CTRL3, SRAM1/SRAM3, VIDEOAREA3, HDLY, LPF at their v1.9 values, and the 245 registers those paths never write (AREA3, HIST/PEAK/HIAREA, HIBC, COLMAT, HILIGHT, PEAK2-14, TEST1, CMM, ZEBRA, 8MSK, NV*, YCEXT, OSDTAEN, MONDMA, CTRL1, ...) unwritten (FEATURE_UNOBSERVED otherwise; IMG2AREA3 = 0 under progressive scan passes, the copy 0x501e2484 makes of the unwritten IMG1AREA3); the 142 registers they write with values not checked are listed in spec section 7",
  "A14": "the composite is the mixer output before YGAIN/KNEE/ROT/RGBCNV/CRM/GAM/YCCNV/SETUP/YCCLIP/YCLPF (placed after the mixer by register order only); EVF programs non-identity KNEE/ROT",
  "A16": "VSC and OSD-engine DMA addresses are bus addresses in one flat space (om1.bus): bus 0xa0000000 + n = DRAM offset n (the CPU uncached view), the live-view bank ranges of table 0x602c2d61 are memory, any other bus address is DMA_RANGE",
  "A17": "CPU 0xb8000000..0xbfffffff shows bus segment (byte 3 of 0x98100058) << 27; bytes 0..2 only 14 15 16; reset 0x17161514 (the value 0x50036d95 restores)",
  "A18": "a plane fetches from ((DMASADR << 4) & ~127) + SPOS * Bpp (Bpp 2 IMG format 0, 1 OSD) when the pair is consistent (address bits 6..4 == SPOS * Bpp bits 6..4, SPOS * Bpp < 128, SPOS even for IMG format 0); DMABN counts from the burst start (SPOS_UNMODELLED otherwise; record SPOS_A18); the OSD count of 0x501e00d0/0x501e01b9 does not fit this for a width that is a multiple of 128 (DMABN_SHORT)",
};
export const STAND_INS_M8 = {
  "H-TIMER": "the software-timer boot step 0x50058959 (called at 0x5002cd82) runs natively; the hardware-timer init 0x500642dd (0x5002cd7b) does not, guarded by 0xa32ca47c = 0 and the low-RAM u16 at 6 * ch + 2 = 0 (ch 16..31): 0x50064323/0x50064352/0x5006437d return 0x5201/0x5202/0, returns no caller uses (h_timer: function, channel, return)",
  "H-RESEND": "0x503e52c7(kind, {1, 1, 1}) after a switch, the request openDevice 0x50d83338 makes after its open (0x50d8350d..0x50d83535); openDevice's caller is not traced",
};
export const IMG_BASE = A(0xAD300000), IMG_SIZE = 0xC00000, IMG_STRIDE = 11136;
export const ASPECTS = new Map([['4,3', 0], ['3,2', 1], ['16,9', 2], ['1,1', 3], ['3,4', 4], ['256,135', 5]]);   // 0x501df59e
export const IMG_EDGE_REASONS = new Map([[1, 'plane not attached by a recorded attach (0x501df31a level 3 or the TH API 0x501c3f4d) in this session'],
  [2, 'steps, area, DMA address/stride/bursts, start position or format changed since the attach'],
  [3, 'a fetched column/row (second tap at the last column/row included) lies past the loaded frame'],
  [4, 'latched address/stride do not map onto the loaded frame']]);
// (kind 2: the same words under its names, with AREA3 the plane's height, a byte address in DMA9, the stride and the
// bursts in 64 bytes in DMA15 and DMA21, the start position in DMA27 and the format and level in IMGPLANE1;
// src/dev/vsccompose2.mjs 'IMG plane p in format 0')
export const IMG_STEP_REGS = GEN2 ? ['RSZ1', 'RSZ2', 'RSZ4', 'AREA1', 'AREA3', 'DMA9', 'DMA15', 'DMA21', 'DMA27', 'IMGPLANE1', 'AREA2']
  : ['IMG1RSZ1', 'IMG1RSZ2', 'IMG1RSZ4', 'IMG1AREA1', 'IMG1AREA2', 'IMG1DMASADR', 'IMG1DMALD', 'IMG1DMABN', 'IMGDMASPOS', 'IMG1FMT'];
export const LV_SCALED = { tft: [[1620, 1080], [900, 600], [0, 0]], evf: [[1620, 1080], [1600, 1066], [0, 67]] };
// The scene's place in the bank's element: its middle, x to the nearest 64 pixels (E143 [1984, 540]; [1280, 540] in 4128 x
// 2160, [128, 0] in 1920 x 1080)
export const LV_SCALED_CROP = [64 * Math.round((LV_FROM_AREA[0] - LV_SCALED.tft[0][0]) / 128), (LV_FROM_AREA[1] - LV_SCALED.tft[0][1]) / 2];

// A request's bytes in a build's layout {cut, area}: `cut` bytes less than E143's before the coordinates, and from_area not
// among them where `area` is false (the bytes before the coordinates and the two fields after are 0 in every request
// the lab makes there). blocks: the addresses of the peaking's three parts (egpkParts), at the layout's place on every
// body (D: each one's MVR builder writes egpk_exec, the Sv and them there; docs/hle-gaps/4.2.md 4.2.22 has the places)
export function packThRequest(q, { cut, area }, blocks = null) {
  const r = new Uint8Array(TH_REQUEST_SIZE), at = 40 - cut, after = area ? at : at - 4;
  r.set(pack('<IIIII', q.device_type >>> 0, q.address, q.c_address, q.layer_format, q.resize), 0);
  r.set([q.lut_onoff, q.prm_pic_mode, q.input_color_space, q.output_color_space, q.output_bit_width], 21);
  r.set(pack('<4H', ...q.from_coordinate, ...q.from_area), at);
  r.set(pack('<6H', ...q.from_target, ...q.to_target, ...q.to_coordinate), after + 8);
  r.set(pack('<5H', ...q.fit_coordinate, ...q.fit_size), after + 20);
  r.set(pack('<Ih', q.egpk_exec, q.egpk_sv), after + 32);
  if (blocks) r.set(pack('<4I', q.device_type >>> 0, ...blocks), after + 40);
  r.set(pack('<IB', q.zebra_prm, q.drange_ptn), 216);
  return r;
}
// What the peaking's part of a request points at (D: MVR's builder 0x50453e43 stores them at +84, +88 and +92, the TH
// API copies them at 0x501dcfb9): the target's size, its place, and the bytes {plane 0, level, colour, highlight}
export const egpkParts = (q) => [pack('<2H', ...q.to_target), pack('<2H', ...q.to_coordinate),
  new Uint8Array([0, q.egpk.level, q.egpk.colour, q.egpk.highlight])];

// The 224-byte request of the through-image API 0x501c3f4d (ThRequest: fields in this order,
// pack, rec_view, scaled, replace(); shown as its fields in this order).
const TH_FIELDS = ['device_type', 'address', 'c_address', 'layer_format', 'resize', 'lut_onoff', 'prm_pic_mode',
  'input_color_space', 'output_color_space', 'output_bit_width', 'from_coordinate', 'from_area', 'from_target', 'to_target',
  'to_coordinate', 'fit_coordinate', 'fit_size', 'egpk_exec', 'egpk_sv', 'zebra_prm', 'drange_ptn'];
export class ThRequest {
  constructor(device_type, address, f = {}) {
    Object.assign(this, { device_type, address, c_address: 0, layer_format: 1, resize: 0, lut_onoff: 0, prm_pic_mode: 0,
      input_color_space: 0, output_color_space: 0, output_bit_width: 0, from_coordinate: [0, 0], from_area: [...LV_FROM_AREA],
      from_target: [0, 0], to_target: [0, 0], to_coordinate: [0, 0], fit_coordinate: [0, 0],
      fit_size: [0, 0, 0], egpk_exec: 0, egpk_sv: 0, zebra_prm: 0, drange_ptn: 0 });
    this.egpk = null;
    for (const [k, v] of Object.entries(f)) {
      if (!TH_FIELDS.includes(k)) throw new TypeError(`ThRequest: unknown field ${k}`);
      this[k] = Array.isArray(v) ? [...v] : v;
    }
  }
  // a copy with the fields of f replaced: the constructor validates f's keys and copies every array field
  replace(f) { return new ThRequest(this.device_type, this.address, { ...this.toJSON(), ...f }); }
  toJSON() { return Object.fromEntries(TH_FIELDS.map((k) => [k, this[k]])); }
  pack(blocks = null) { return packThRequest(this, THROUGH, blocks); }
  // the request with the peaking on: egpk { sv, level, colour, highlight } (play.mjs egpk_now), null for off
  with_egpk(egpk) {
    if (egpk === null) return this;
    const q = this.replace({ egpk_exec: 1, egpk_sv: egpk.sv });
    q.egpk = { ...egpk };
    return q;
  }
  // rec_misc 0x5054c1ad's request (centre, size, aspect code; E = 0xFFFE)
  static rec_view(mask, address, centre, size, aspect, area = LV_FROM_AREA) {
    const E = 0xFFFE, [cx, cy] = centre, [w, h] = size;
    const at = [(cx - Math.floor(w / 2)) & E, (cy - Math.floor(h / 2)) & 0xFFFF];
    return new ThRequest(mask, address, { layer_format: 0, from_coordinate: at, from_area: area, from_target: [w & E, h],
      to_target: [w & E, h], to_coordinate: at, fit_coordinate: [cx & E, cy & E], fit_size: [w, h, aspect] });
  }
  // H-REQ: harness-chosen geometry, layer_format 1 (YC422), STILL, colour fields 0
  static scaled(mask, address, crop, src, dst, at, area = LV_FROM_AREA) {
    return new ThRequest(mask, address, { from_coordinate: crop, from_area: area, from_target: src, to_target: dst, to_coordinate: at });
  }
}

// A9: inverse full-range BT.601 (JFIF integer form). Returns [r, g, b].
export function ycc_to_rgb(word) {
  const y = word & 0xFF, cb = (word >>> 8) & 0xFF, cr = (word >>> 16) & 0xFF;
  const r = y + ((91881 * (cr - 128) + 32768) >> 16);
  const g = y + ((-22554 * (cb - 128) - 46802 * (cr - 128) + 32768) >> 16);
  const b = y + ((116130 * (cb - 128) + 32768) >> 16);
  return [r, g, b].map((v) => Math.max(0, Math.min(255, v)));
}
// The firmware's integer BT.601 (BG 0x501de385..d8, palette 0x501e053f, library 0x5048ef33..76)
export function rgb_to_ycc(r, g, b) {
  const y = ((19595 * r + 38470 * g + 7471 * b) >> 16) & 0xFF;
  const cb = ((((-11056 * r - 21712 * g + (b << 15)) >> 16) + 128) & 0xFF);
  const cr = (((((r << 15) - 27440 * g - 5328 * b) >> 16) + 128) & 0xFF);
  return [y, cb, cr];
}
export function words_to_rgb(words) {
  const out = new Uint8Array(3 * words.length), cache = new Map();
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    let v = cache.get(w);
    if (v === undefined) cache.set(w, v = ycc_to_rgb(w));
    out[3 * i] = v[0]; out[3 * i + 1] = v[1]; out[3 * i + 2] = v[2];
  }
  return out;
}
// The rows of words_to_rgb for raw little-endian composite bytes, one RGB Uint8Array per row.
export function ycc_rows_to_rgb(raw, width) {
  const words = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), rows = [];
  for (let o = 0; o < words.length; o += width) rows.push(words_to_rgb(words.subarray(o, o + width)));
  return rows;
}
// Deterministic YC 4:2:2 card: [width, height, rows] (75% bars, luma ramp, Cb ramp, Cr ramp, 16-step grey, 1-px white
// border, 40-px corner markers); rows that are equal share one Uint8Array.
export function test_card(width = 1620, height = 1080) {
  const packRow = (pixels) => {
    const row = new Uint8Array(2 * width);
    for (let x = 0; x < width; x += 2) {
      const [y0, cb0, cr0] = pixels[x], [y1, cb1, cr1] = pixels[x + 1];
      row.set([y0, (cb0 + cb1) >> 1, y1, (cr0 + cr1) >> 1], 2 * x);
    }
    return row;
  };
  const bars = [[191, 191, 191], [191, 191, 0], [0, 191, 191], [0, 191, 0], [191, 0, 191], [191, 0, 0], [0, 0, 191], [0, 0, 0]];
  const ramp = (x) => Math.floor(x * 255 / (width - 1));
  const range = (f) => Array.from({ length: width }, (_, x) => f(x));
  const bands = [[0.6, range((x) => rgb_to_ycc(...bars[Math.floor(x * 8 / width)]))],
    [0.7, range((x) => rgb_to_ycc(ramp(x), ramp(x), ramp(x)))],
    [0.8, range((x) => [128, ramp(x), 128])],
    [0.9, range((x) => [128, 128, ramp(x)])],
    [1.0, range((x) => { const v = Math.floor(x * 16 / width) * 17; return rgb_to_ycc(v, v, v); })]];
  const white = rgb_to_ycc(255, 255, 255), markers = [rgb_to_ycc(255, 0, 0), rgb_to_ycc(0, 255, 0), rgb_to_ycc(0, 0, 255), rgb_to_ycc(255, 255, 255)];
  const rows = [], cache = new Map();
  for (let y = 0; y < height; y++) {
    const k = bands.findIndex(([limit]) => y < limit * height), band = bands[k][1];
    const top = y < 41, bottom = y >= height - 41;
    const key = `${k},${y === 0 || y === height - 1},${top && y > 0},${bottom && y < height - 1}`;
    if (!cache.has(key)) {
      let px = [...band];
      if (y === 0 || y === height - 1) px = Array(width).fill(white);
      else {
        if (top || bottom) {
          for (let i = 1; i < 41; i++) px[i] = markers[top ? 0 : 2];
          for (let i = width - 41; i < width - 1; i++) px[i] = markers[top ? 1 : 3];
        }
        px[0] = px[width - 1] = white;
      }
      cache.set(key, packRow(px));
    }
    rows.push(cache.get(key));
  }
  return [width, height, rows];
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export function aspect_code(width, height) {
  const g = gcd(width, height), ratio = `${width / g},${height / g}`;
  if (!ASPECTS.has(ratio)) {
    throw new ValueError(`${width}x${height}: aspect ${width / g}:${height / g} has no firmware code (0x501df59e: ` + [...ASPECTS.keys()].map((k) => k.replace(',', ':')).join(', ') + ')');
  }
  return ASPECTS.get(ratio);
}

// the stub's pages and presets: the board's (src/fw/board.mjs stub_pages, stub_presets)
export const STUB_PAGES = BOARD.stub_pages, STUB_PRESETS = BOARD.stub_presets;

const inRange = (v, [a, b]) => v >= a && v < b;
export class TaskDone extends Error {}          // _TaskDone: the task body reached its second OlyQeRd
const words = (b, n) => { const out = []; for (let i = 0; i < n; i++) out.push(u32(b, 4 * i)); return out; };
const counter = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
export { counter };

// Debugger view of om1-vsc: no side effects (GDB requester id).
export class VscDebug {
  constructor(sim, image) {
    this.sim = sim;
    let magic;
    try { magic = sim.u32(DEBUG); } catch (e) {
      if (e instanceof RuntimeError) throw new FirmwareError(`the machine has no VSC debug window (${e.message})`);
      throw e;
    }
    if (magic !== 0x4D435356) throw new FirmwareError(`VSC debug window magic ${h8(magic)}: not emu's VSC model`);
    const t = vscTables(image);
    this.names = new Map(t.chan);
    this.offsets = new Map(t.chan.map(([off, name]) => [name, off]));
    this.out_names = new Map(t.out);
  }
  u32(offset) { return this.sim.u32(DEBUG + offset); }
  // line_ns: the line time the channel runs at, on kind 2 its bank's (CH.TIMING: 1, the EVF's at +0x2C), as
  // src/dev/vsc.mjs lineNs has it
  channel(c) {
    const w = words(this.sim.read(DEBUG + DBG_CHAN + 0x40 * c, 48), 12);
    const evf = GEN2 && this.sim.read(DEBUG + DBG_CHAN + 0x40 * c + 0x3A, 1)[0] === 1;
    const order = Array.from(this.sim.read(DEBUG + DBG_CHAN + 0x40 * c + 0x30, 6), (i) => (i < 6 ? PLANES[i] : i));
    return { running: w[0], frames: w[1], field: w[2], moni3: w[3], irq: w[4], line_ns: w[evf ? 11 : 5],
      frame_start: w[6] + w[7] * 4294967296, length: w[8], latched: w[9], compose: w[10], order };
  }
  // kind 1's histogram unit on channel c (src/dev/vsc.mjs): state 0 idle, 1 started (its run begins at the next
  // boundary), 2 running; runs, the runs ended so far
  hist(c) {
    const at = DEBUG + DBG_CHAN + 0x40 * c;
    return { state: this.sim.read(at + 0x3B, 1)[0], runs: this.sim.u32(at + 0x3C) };
  }
  hist_runs() { let n = 0; for (let c = 0; c < VSC_CHANNEL.length; c++) n += this.hist(c).runs; return n; }
  // the bin reads answered 0 for a run without a source plane: all of them (A-VSCHIST-2 where the firmware's discard
  // test is true at the read), and those of them it is false at (A-VSCHIST-5)
  hist_zero_reads() { return this.u32(DBG_HIST_ZERO_READS); }
  hist_kept_reads() { return this.u32(DBG_HIST_KEPT_READS); }
  // the composites that applied A-VSCHIST-3 (the opt-in, src/dev/vsccompose.mjs histForm)
  hist_assumed() { return this.u32(DBG_HIST_ASSUMED); }
  // the composites that drew an EVF OSD plane at a level of its table (A-EVFLEVEL-1, src/dev/vsccompose.mjs)
  level_assumed() { return this.u32(DBG_LEVEL_ASSUMED); }
  // the composites with the highlight unit set up and off (A-HILIGHT-1, src/dev/vsccompose.mjs)
  hilight_off() { return this.u32(DBG_HILIGHT_OFF); }
  // the composites with the unit on, drawn (A-HILIGHT-2)
  hilight_on() { return this.u32(DBG_HILIGHT_ON); }
  irq_line(c) { return this.u32(DBG_CHAN + 0x40 * c + 0x10); }
  set_line_ns(c, value) { this.sim.word(DEBUG + DBG_CHAN + 0x40 * c + 0x14, value); }
  // kind 2: the line time of the channel's EVF bank (SYNC8; set_line_ns gives the SYNC2 bank's); the channel runs from
  // the bank whose vertical total the firmware wrote last (src/dev/vsc.mjs)
  set_line_ns_evf(c, value) { this.sim.word(DEBUG + DBG_CHAN + 0x40 * c + 0x2C, value); }
  set_order(c, order) {
    this.sim.write(DEBUG + DBG_CHAN + 0x40 * c + 0x30, new Uint8Array(order.map((p) => { const i = PLANES.indexOf(p); if (i < 0) throw new ValueError(`${show(p)} is not in list`); return i; })));
  }
  // Lab plane view (not a hardware claim): only the planes of mask (bit p = PLANES[p]) are composited.
  set_view(c, mask) { this.sim.write(DEBUG + DBG_CHAN + 0x40 * c + CH_VIEW, new Uint8Array([mask & 0x3F])); }
  // (the opt-ins above bit 7 have a byte of their own, set_assume2: src/dev/vsccompose.mjs optIns)
  set_assume2(c, bits) { this.sim.write(DEBUG + DBG_CHAN + 0x40 * c + CH_ASSUME2, new Uint8Array([bits])); }
  assumed2(c) { return this.sim.read(DEBUG + DBG_CHAN + 0x40 * c + CH_ASSUME2, 1)[0]; }
  set_assume(c, bits) { this.sim.write(DEBUG + DBG_CHAN + 0x40 * c + CH_ASSUME, new Uint8Array([bits])); }
  assumed(c) { return this.sim.read(DEBUG + DBG_CHAN + 0x40 * c + CH_ASSUME, 1)[0]; }
  time() { const b = this.sim.read(DEBUG + DBG_T, 8); return u32(b, 0) + u32(b, 4) * 4294967296; }
  _ring(totalOffset, base, slots, size) {
    const total = this.u32(totalOffset), recs = [];
    for (let n = Math.max(0, total - slots); n < total; n++) recs.push(words(this.sim.read(DEBUG + base + size * (n % slots), size), size / 4));
    return [total, recs];
  }
  errors() {
    const [total, recs] = this._ring(DBG_ERR_TOTAL, DBG_ERR_RING, ERR_SLOTS, 32);
    return [total, recs.map((r) => ({ code: r[0], name: r[0] < ERRORS.length ? ERRORS[r[0]] : String(r[0]), pc: r[1],
      channel: r[2], offset: r[3], value: r[4], args: r.slice(5, 8) }))];
  }
  notes() {
    const [total, recs] = this._ring(DBG_NOTE_TOTAL, DBG_NOTE_RING, NOTE_SLOTS, 16);
    return [total, recs.map((r) => ({ kind: r[0] < NOTES.length ? NOTES[r[0]] : String(r[0]), pc: r[1], channel: r[2] >>> 16,
      offset: r[2] & 0xFFFF, value: r[3] }))];
  }
  flags(c, which) {
    return this.sim.read(DEBUG + DBG_FLAGS + DBG_FLAGS_SIZE * c + { w: 0, m: 0x400, pal: 0x800 }[which], which !== 'pal' ? 0x3A1 : 0x600);
  }
  // Map {name: value or null}: one read per run of consecutive named, flagged offsets.
  // Kind 2's latched values are the *_VL words (+0x400): its mirror bank lists the registers that have one.
  bank(c, mirror = false) {
    const base = VSC_CHANNEL[c] + (mirror ? (GEN2 ? 0x400 : K3 ? BV.latch : 0x2000) : 0);
    const flags = this.flags(c, mirror ? 'm' : 'w');
    const listed = [...this.names].filter(([off, name]) => !(mirror && (name === 'INTEN1' || name === 'INTST1' || name === 'MONI3'))
      && !(GEN2 && (name.endsWith('_VL') || (mirror && !this.offsets.has(name + '_VL'))))
      && !(K3 && mirror && !BV.latched.includes(off)));
    const wanted = listed.filter(([off]) => flags[off >> 2]).map(([off]) => off).sort((a, b) => a - b);
    const values = new Map();
    let run = [];
    for (const off of [...wanted, null]) {
      if (run.length && (off === null || off !== run[run.length - 1] + 4)) {
        const ws = words(this.sim.read(base + run[0], 4 * run.length), run.length);
        run.forEach((o, i) => values.set(o, ws[i]));
        run = [];
      }
      if (off !== null) run.push(off);
    }
    return new Map(listed.map(([off, name]) => [name, values.has(off) ? values.get(off) : null]));
  }
  // The OSD planes' scaler on channel c, as the firmware wrote it: [sh, sv], the source steps per output pixel in
  // 1/4096 (4096 where the control word's bit 0, horizontal, or bit 4, vertical, is clear), where all three OSD planes
  // have the same; null where one is unwritten or they differ. The words are the compositors' (src/dev/vsccompose.mjs
  // OSD_RSZ1, src/dev/vsccompose2.mjs RSZ: the control, +4 the horizontal step, +12 the vertical, a plane every 0x18
  // bytes), read from the written bank, which a channel the firmware does not reconfigure latches unchanged (I). For a
  // reader of the GUI's canvas on the composite (src/lab/menuwalk.mjs): the TG-5s scale their 640-wide canvas to
  // their 960-wide TFT area, 0x1 and 2728 (X)
  osd_steps(c) {
    const first = LATER ? 0x148 : 0x534, flags = this.flags(c, 'w'), at = (off) => (flags[off >> 2] ? this.sim.u32(VSC_CHANNEL[c] + off) : null);
    const steps = [0, 1, 2].map((q) => {
      const off = first + 0x18 * q, ctl = at(off);
      if (ctl === null) return null;
      const sh = ctl & 1 ? at(off + 4) : 4096, sv = ctl & 0x10 ? at(off + 12) : 4096;
      return sh === null || sv === null ? null : [sh, sv];
    });
    return steps.every((x) => x !== null && x[0] === steps[0][0] && x[1] === steps[0][1]) ? steps[0] : null;
  }
  // 6 banks x 256 words (sel 0..2, bank 0..1) and their written flags: [words, flags]
  palette(c) {
    const data = this.sim.read(VSC_CHANNEL[c] + PAL_BASE, 0x1800);
    return [words(data, 1536), this.flags(c, 'pal')];
  }
  header() {
    const w = words(this.sim.read(DEBUG + DBG_HDR, 64), 16), out = {};
    HDR.forEach((k, i) => { out[k] = w[i]; });
    return out;
  }
  planes() {
    const out = {};
    PLANES.forEach((name, i) => {
      const w = words(this.sim.read(DEBUG + DBG_PLANE + 32 * i, 32), 8);
      if (w[0]) {
        out[name] = { result: w[0] === 0x100 ? 'drawn' : w[0] === 0x101 ? 'not drawn (PLANC 0)' : ERRORS[w[0]],
          x0: w[1], y0: w[2], w: w[3], h: w[4], base: w[5], stride: w[6], palette: w[7] };
      }
    });
    return out;
  }
  output(width, height) { const raw = this.output_raw(width, height); return Array.from(new Uint32Array(raw.buffer, raw.byteOffset, raw.length >> 2)); }
  // The last composite as raw little-endian words (Cr << 16 | Cb << 8 | Y), an array of the caller's own: one debugger
  // read (no side effects).
  output_raw(width, height) { return this.sim.m.dbgRead(OUTPUT, 4 * width * height); }
}

export function format_vsc_error(e) {
  if (e.source === 'harness') return `${e.name} (harness) ch ${e.channel} off 0x${fx(e.offset, 4)} reason ${e.value}: ${e.why}`;
  return `${e.name} pc ${h8(e.pc)} ch ${e.channel} off 0x${fx(e.offset, 4)} value ${h8(e.value)} args ${show(e.args.map(hex))}`;
}

// OsdLab + the display stack. Model errors and unexpected firmware error-log calls raise
// unless a step says otherwise; notes are collected. opts: { props, timer_init, time } (keyword arguments of
// DisplayLab.__init__), applied in preinit (before OsdLab's init runs the subclass's native_init).
export class DisplayLab extends OsdLab {
  constructor(env, opts = {}) {
    super(env, 0, opts.kernel ?? OSD_DEFAULTS.kernel, opts);
    this.vsc = new VscDebug(this.sim, this.image);
    if (this.sim.u32(STUB) !== 0x42555453) throw new FirmwareError("lab stub window missing: not emu's lab stub model");
    this.install_stub();
    // S-PROP's output-device property: E143's id 4513, `mov 4513,d0` before the GUI's read whose return is S-PROP's site
    // (src/lab/menu.mjs PROP_GUI_SITES, D); another build's is read there (src/fw/facts.mjs propDevice: 4013 on E125
    // and E145)
    this.prop_device = fact('prop.device', 4513);
    this.props = new Map(opts.props ? Object.entries(opts.props).map(([k, v]) => [+k, v]) : [[this.prop_device, 1]]);
    this.prop_reads = new Map();
    this.i2c = []; this.change_msgs = []; this.depth = 0;
    this.run_task = null;                // the TCB of the task a display run (task_message) is on; null: none or no lab task
    this.steps = [];
    this.notes = [];
    this.time_log = [];
    this.vsync_waits = new Map(); this.vsync_frames = new Map();
    this.stub_seen = 0;
    for (let c = 0; c < VSC_CHANNEL.length; c++) this.kernel.add_source(VSC_IRQ[c], () => this.vsc.irq_line(c) !== 0);
    this.hook(OLYEVCL, (h, r) => this._evcl(h, r), 'OlyEvCl');
    this.hook(GET_TID, (h, r) => this._get_tid(h, r), 'get_tid');
    if (HAS_TOUCH) {
      this.hook(TP_I2C_WRITE, (h, r) => this._i2c_write(h, r), 'tp_i2c_write');
      this.hook(TP_I2C_READ, (h, r) => this._i2c_read(h, r), 'tp_i2c_read');
      if (TOUCH_REGS !== null) this.hook(TOUCH_REGS.fn, (h, r) => this._tp_reglist(h, r), 'S-TPREGLIST');
    }
    this.tp_reglists = 0;
    this.hook(SYNC_SEND, (h, r) => this._sync_send(h, r), 'sync_send');
    this.hook(PROP_GET, (h, r) => this._prop(h, r), 'prop_get');
    this.hook(OLYTASS, (h, r) => this._sleep(h, r), 'OlyTaSS');
    // S-DISPSTART: the DISPLAY task makes the calls of its start-up (its entry's, before its receive) once, when it
    // starts, and then loops on the receive; the lab runs the task from its entry for each command (task_message), so
    // each such call runs the first time and is stepped over after (fact dispq.start, src/fw/facts.mjs displayStart,
    // which has the evidence). Run in every command, E125's start-up powered the TFT on again, whose open posts to the
    // touch task, which then read its queue inside the display run (X).
    const started = new Set();
    for (const at of fact('dispq.start', DISPLAY_START_E143)) {
      this.hook(at, (h, r) => { if (started.has(at)) h.skip_call(r); else { started.add(at); this.sim.run([], true); } }, 'S-DISPSTART');
    }
    this.chgwait = [];
    this.display_sends = [];
    if (HAS_CHANGE) this.hook(CHANGE_WAIT_POLL, (h, r) => this._chgwait(h, r), 'S-CHGWAIT');
    this._qewr = this.hooks.get(runtime(OLYQEWR));
    this.hook(OLYQEWR, (h, r) => this._olyqewr(h, r), 'OlyQeWr');
    const kernel = this.kernel;
    this._orig_wait = (h, r) => Object.getPrototypeOf(kernel)._wait.call(kernel, h, r);
    kernel._wait = (h, r) => this._wait(h, r);
    this.line_ns = new Map();
    this.img = null;
    this.bank_watch = null;
    this.img_attach = new Map();
    this.img_decoded = null;       // the frames a decode wrote (src/lab/playmod.mjs), for the IMG edge guard
    this.img_cleared = null;       // S-IMGLIB's fills (src/lab/imglib.mjs), for check_img_unchanged
    this.img_filled = null;        // the imgpro unit's fills and copies (the same, decoded_fit)
    this.img_path = null;
    this.assumptions_in_use = new Set();
    this.chgwait_native = [];
    if (this.kernel_mode === 'native' && !this.own_kernel) this.native_display();
  }
  preinit(opts) {
    super.preinit(opts);
    this.timer_init = opts.timer_init ?? true;
    this.timer_log = null;
    this.time_mode = opts.time ?? false;
    this.time_log_boot = null;
    this.queue_bind = null;                          // H-QUEUEBIND's record (boot_time)
    this.stage0 = null;                              // H-STAGE0's record (boot_time)
    this.hdmi = opts.hdmi ?? false;                  // the HDMI port (the machine's hdmi option): H-GIOSLOTS in start()
  }
  static skip_defer = false;
  get skip_defer() { return this.constructor.skip_defer; }
  // K-native display stand-ins (M9 default; MenuLab routes its own): OlyEv* on the three VSC vsync flags keep
  // the host-side flags and clock rules (the rtos.mjs stand-ins, OlyEvCl = _evcl), every other flag runs natively;
  // OlyQeWr to the CHANGE queue stays the synchronous DISPLAY_CHANGE stand-in, OlyTaSS the display clock (A10), get_tid
  // and the synchronous DISPLAY send stay; S-CHGWAIT becomes an observer of the native poll 0x501c74e3 (its return value
  // must be 1); K-CHANGE: the CHANGE task is activated (act_tsk) and must wait at its first receive.
  native_display() {
    const vsync = new Set([...VSYNC_FLAG_IDS, ...VSYNC_ALIAS_IDS].map((a) => u16(this.sim.read(a, 2), 0)));
    this.vsync_ids = vsync;
    const scoped = (name, stub, native) => (hle, r) => ((vsync.has(r.d0 & 0xFFFF) ? stub : native)(hle, r));
    for (const [address, name] of RTOS_NAMES) {
      if (['OlyEvSt', 'iOlyEvSt', 'OlyEvWt', 'OlyEvCl', 'OlyEvDl'].includes(name)) {
        const stub = name === 'OlyEvCl' ? (h, r) => this._evcl(h, r) : this.rtos_stubs.get(address)[0];
        this.hook(address, scoped(name, stub, this.rtos_observer(name)), name + '(scoped)');
      }
    }
    if (!HAS_CHANGE) return;
    const retSites = [runtime(A(0x501C74AA)), runtime(A(0x501C74DB))];       // the two calls of the poll in 0x501c74a4
    const poll = (hle, r) => {
      const ra = r.mdr;
      if (!retSites.includes(ra)) throw new FirmwareError(`CHANGE poll ${h8(CHANGE_WAIT_POLL)} from ${where(ra)}`);
      this.chgwait.push(where(ra));
      const back = (hle2, r2) => {
        this.hooks.delete(ra);
        this.chgwait_native.push(r2.d0 & 0xFF);
        if ((r2.d0 & 0xFF) !== 1) throw new FirmwareError(`native CHANGE poll ${h8(CHANGE_WAIT_POLL)} returned ${r2.d0 & 0xFF}: the DISPLAY_CHANGE task is not waiting to receive`);
        this.sim.run([], true);
      };
      this.hook_rt(ra, back, 'obs-chgwait return', true);
      this.sim.run([], true);
    };
    this.hook(CHANGE_WAIT_POLL, poll, 'obs-chgwait', true);
    refuseUnmapped(CHANGE_LOOP, 'K-CHANGE');
    const ids = [];
    for (const [tid, [entry]] of this.nk.tasks()) if (entry === CHANGE_LOOP) ids.push(tid);
    if (ids.length !== 1) throw new FirmwareError(`K-CHANGE: static tasks with entry ${h8(CHANGE_LOOP)}: ${show(ids)}`);
    this.change_tid = ids[0];
    const [rc] = this.nk.svc('act_tsk', { d0: this.change_tid });
    if (rc !== 0 || this.nk.state(this.change_tid) !== 4) {
      throw new FirmwareError(`K-CHANGE: act_tsk(CHANGE task ${this.change_tid}) = ${rc}, state ${this.nk.state(this.change_tid)}`);
    }
  }

  // ---- lab stub and doorbell
  install_stub() {
    const allow = new Uint8Array(12 * 32), presets = new Uint8Array(16 * 128);
    STUB_PAGES.forEach((page, i) => allow.set(pack('<III', page, 0x1000, 1), 12 * i));
    STUB_PRESETS.forEach(([a, v], i) => presets.set(pack('<IIII', a, v, 0, 1), 16 * i));
    this.sim.write(STUB + 0x100, allow);
    this.sim.write(STUB + 0x400, presets);
  }
  stub_log() {
    const total = this.sim.u32(STUB + 8), cap = this.sim.u32(STUB + 16);
    const out = [];
    for (let n = Math.max(this.stub_seen, total - cap); n < total; n++) {
      const [pc, addr, value, info] = unpack('<4I', this.sim.read(STUB + 0x10000 + 16 * (n % cap), 16));
      out.push({ pc, addr, value, size: info & 15, write: !!(info & 16), denied: !!(info & 32), preset: !!(info & 64), unwritten: !!(info & 128) });
    }
    this.stub_seen = total;
    return out;
  }
  cpu_store(address, value) {
    const after = this.sim.cpu_store(address, value, DOORBELL_STUB);
    if (after.fault || after.pc !== DOORBELL_STUB + 1) throw new FirmwareError(`store 0x${(value >>> 0).toString(16)} to ${h8(address)}: fault ${after.fault} at ${h8(after.pc)}`);
  }
  doorbell(cmd, channel = 0, arg = 0) {
    this.sim.write(DEBUG + DBG_ARG0, pack('<II', arg % 4294967296, Math.floor(arg / 4294967296)));
    this.cpu_store(DOORBELL, cmd | channel << 8);
    return this.vsc.u32(DBG_LAST_RESULT);
  }
  advance(ns, cause) {
    this.doorbell(CMD_ADVANCE, 0, ns);
    this.time_log.push([cause, this.vsc.time()]);
    this.kernel.deliver();
  }
  run_to_frame(c, cause) {
    if (this.doorbell(CMD_RUN_TO_FRAME, c)) {
      throw new FirmwareError(`${cause}: VSC channel ${c} is not running (line_ns ${this.vsc.channel(c).line_ns}, SYNC2 not written?)`);
    }
    counter(this.vsync_frames, c);
    this.time_log.push([cause, this.vsc.time()]);
  }
  // ---- stand-ins
  _wait(hle, r) {
    const ids = VSYNC_FLAG_IDS.map((a) => u16(this.sim.read(a, 2), 0));
    const flag = r.d0 & 0xFFFF;
    if (ids.includes(flag)) {
      const c = ids.indexOf(flag);
      counter(this.vsync_waits, c);
      const saved = { ...r };
      this.kernel.deliver();
      if (!(((this.kernel.flags.get(flag) ?? 0) & saved.d1) >>> 0)) this.run_to_frame(c, `OlyEvWt vsync ch${c} from ${where(saved.mdr)}`);
      if (this.sim.packet('G' + packRegs(saved)) !== 'OK') throw new AssertionError('');
      r = saved;
    }
    return this._orig_wait(hle, r);
  }
  _sleep(hle, r, name = 'OlyTaSS') {
    const ms = r.d0;
    this.kernel.events.push(['rtos', name, `d0=${ms}`, where(r.mdr)]);
    const saved = { ...r };
    this.advance(ms * 1000000, `${name}(${ms}) from ${where(saved.mdr)}`);
    if (this.sim.packet('G' + packRegs(saved)) !== 'OK') throw new AssertionError('');
    hle.finish(saved, { d0: 0 });
  }
  _evcl(hle, r) {
    const flag = r.d0 & 0xFFFF;
    this.kernel.flags.set(flag, ((this.kernel.flags.get(flag) ?? 0) & r.d1) >>> 0);
    this.kernel.events.push(['rtos', 'OlyEvCl', `d0=0x${r.d0.toString(16)} d1=0x${r.d1.toString(16)}`, where(r.mdr)]);
    hle.finish(r, { d0: 0 });
  }
  _chgwait(hle, r) {
    this.chgwait.push(where(r.mdr));
    hle.finish(r, { d0: 1 });
  }
  _get_tid(hle, r) {
    this.sim.write(r.a0, this.sim.read(DISPLAY_TID, 2));
    hle.finish(r, { d0: 0 });
  }
  _prop(hle, r) {
    const pid = r.d0 & 0xFFFF;
    if (!this.props.has(pid)) throw new FirmwareError(`property ${pid} read from ${where(r.mdr)}: no value given`);
    counter(this.prop_reads, pid);
    hle.finish(r, { d0: this.props.get(pid) });
  }
  _i2c_write(hle, r) {
    const n = tpLength(this, r, 'write');
    const data = n ? this.sim.read(r.a0, n) : new Uint8Array(0);
    this.i2c.push(['W', r.d0 & 0xFF, r.d1 & 0xFF, bytesHex(data)]);
    hle.finish(r, { d0: 0 });
  }
  _i2c_read(hle, r) {
    const n = tpLength(this, r, 'read');
    this.sim.write(r.a0, new Uint8Array(n));
    this.i2c.push(['R', r.d0 & 0xFF, r.d1 & 0xFF, n]);
    hle.finish(r, { d0: 0 });
  }
  _tp_reglist(hle, r) {
    const { table, count, slave, reg } = TOUCH_REGS, t = this.sim.read(table, 2 * count);
    for (let i = 0; i < count; i++) this.i2c.push(['W', slave, reg, bytesHex(t.subarray(2 * i, 2 * i + 2))]);
    this.tp_reglists += 1;
    hle.finish(r, { d0: 0 });
  }
  _queue(address) { return u16(this.sim.read(address, 2), 0); }
  _sync_send(hle, r) {
    const q = r.d0 & 0xFFFF;
    this.kernel.events.push(['send', `queue ${q} cmd ${r.d1}`, `param 0x${r.a0.toString(16)}`, where(r.mdr)]);
    if (q === this._queue(DISPLAY_QUEUE) && this.display_task) { this.display_task.sync_send(r); return; }   // K-DISPTASK
    if (q === this._queue(DISPLAY_QUEUE)) {
      const saved = { ...r };
      this.display_sends.push([r.d1, r.a0 ? this.sim.read(r.a0, 16) : new Uint8Array(0), disasm(r.mdr)]);
      this.task_message(DISPLAY_LOOP, DISPLAY_QUEUE, pack('<IIII', 0, 0, r.d1, r.a0), `DISPLAY cmd ${r.d1}`);
      if (this.sim.packet('G' + packRegs(saved)) !== 'OK') throw new AssertionError('');
      r = saved;
    }
    hle.finish(r, { d0: 0 });
  }
  _olyqewr(hle, r) {
    if (HAS_CHANGE && (r.d0 & 0xFFFF) === this._queue(CHANGE_QUEUE)) {
      if (this.change_task) { this.change_task.post(); this.passthrough(r); return; }       // K-CHGTASK (src/lab/disptask.mjs)
      const [ptr, size] = unpack('<II', this.sim.read(r.a0, 8));
      this.change_msgs.push(this.sim.read(ptr, size));
      hle.finish(r, { d0: 0 });
      return;
    }
    this._qewr[0](hle, r);
  }
  // Run a real task body for one message: its first OlyQeRd gets msg, its second ends the run. Nested runs (a
  // handler sending to DISPLAY) get their own stack. wait {flag, bit} (the flag's id word and a mask) is for a task
  // that waits on an event flag before it receives (the touch task, src/fw/facts.mjs touchQueue): its first OlyEvWt
  // on that flag returns bit as the flag's pattern and its second ends the run; its waits on other flags run as
  // before.
  task_message(loop, queueAddress, msg, label, limit = 300000, wait = null) {
    const queue = this._queue(queueAddress);
    let n = 0;
    const level = this.depth, runner = this.lt?.tid != null ? this.lt.current() : null;   // the task the run is on
    const qerd = (hle, r) => {
      // with the kernel native (a lab task), two reads are not the run's and go where they went before it: another
      // task's (a native task the run woke and that preempted the run's task) and the run's own read of another
      // queue (a reply the body waits for). The HDMI open does both: it posts AUD_EXEC, which runs and reads its
      // queue again, and then reads AUD_EXEC's reply (docs/hle-gaps/4.9.md 4.9)
      if (runner !== null && (this.lt.current() !== runner || (r.d0 & 0xFFFF) !== queue)) { if (saved) saved[0](hle, r); else this.passthrough(r); return; }
      if ((r.d0 & 0xFFFF) !== queue) throw new FirmwareError(`OlyQeRd on queue ${r.d0 & 0xFFFF} from ${where(r.mdr)}`);
      n += 1;
      if (n > 1) throw new TaskDone();
      this.sim.write(this.sim.u32(r.a0), msg);
      hle.finish(r, { d0: 0 });
    };
    const key = runtime(OLYQERD), saved = this.hooks.get(key);
    const evKey = runtime(OLYEVWT), evSaved = this.hooks.get(evKey);
    this.hook(OLYQERD, qerd, `OlyQeRd(${label})`);
    if (wait !== null) {
      const flag = this._queue(wait.flag);
      if (!evSaved) throw new FirmwareError(`${label}: OlyEvWt is not hooked, so a wait on another flag has no stand-in to run`);
      let waits = 0;
      this.hook(OLYEVWT, (hle, r) => {
        // (as qerd above, another task's wait on the flag is not the run's: the touch task itself, native in a play
        // session, takes a message the run's command posts to its queue and waits again. E122's and E120's cmd 6, the
        // switch back to the TFT, posts cmd 8 there; taken for the run's, that wait ended the run on the touch task
        // and left the lab task waiting for good, X; docs/hle-gaps/4.9.md 4.9.5)
        if ((r.d0 & 0xFFFF) !== flag || (runner !== null && this.lt.current() !== runner)) { evSaved[0](hle, r); return; }
        waits += 1;
        if (waits > 1) throw new TaskDone();
        if (r.a0) this.sim.write(r.a0, pack('<I', wait.bit));
        hle.finish(r, { d0: 0 });
      }, `OlyEvWt(${label})`);
    }
    const outerTask = this.run_task;
    this.run_task = runner;
    // S-DISPQ: a run on a firmware task (a native sender, not the lab task) is a loop nested in the lab task's call
    // (a settle's wait); at an idle point with a task in a timed wait, lab time runs to the next event, as on the
    // camera, instead of the idle handler beneath (the settle's) waking the lab task, which would return into its own
    // trampoline under this loop (stopped at CALLER + 7). E122's and E120's EVF playback: the run on task 146 (E122)
    // wakes a worker (flag 0xae, 0x502f90c3) and waits for its reply (flag 0xf6, 0x502f90db); the worker, task 80,
    // sleeps 40 ms (OlyTaSS at 0x502f9374), natively since S-LABSLEEP holds for the run's own task only
    const lt = this.lt, idlePrev = lt?.on_idle ?? null;
    const onFirmwareTask = runner !== null && runner !== lt.tcb(lt.tid);
    if (onFirmwareTask) {
      const deadline = this.lab_time() + RUN_TIME_MS * 1e6;
      lt.on_idle = (x) => {
        if (!lt.time_mode || !this.nk.timed_waiters().some((t) => t !== lt.tid)) return idlePrev ? idlePrev(x) : false;
        if (this.lab_time() >= deadline) throw new FirmwareError(`S-DISPQ: ${label} on task ${h8(runner)} had not ended after ${RUN_TIME_MS} ms of lab time; tasks ${JSON.stringify([...(this.task_states?.() ?? [])])}`);
        this.run_to_event(deadline);
        return 'again';
      };
    }
    this.depth += 1;
    try {
      // a fourth nested run raises IndexError (TASK_STACKS has three levels); undefined here would fall back to
      // calls()'s defaults and reuse the outermost call's stack and trampoline
      if (level >= TASK_STACKS.length) throw new IndexError('list index out of range');
      this.calls(loop, null, TASK_STACKS[level], TASK_CALLERS[level], limit);
      throw new FirmwareError(`${label}: task body returned`);
    } catch (e) {
      if (!(e instanceof TaskDone)) throw e;
    } finally {
      this.depth -= 1;
      this.run_task = outerTask;
      if (onFirmwareTask) lt.on_idle = idlePrev;
      if (saved === undefined) this.hooks.delete(key); else this.hooks.set(key, saved);
      if (wait !== null) { if (evSaved === undefined) this.hooks.delete(evKey); else this.hooks.set(evKey, evSaved); }
    }
  }
  display_cmd(cmd, param) {
    const address = param !== null ? this.alloc(param, 16) : 0;
    if (this.display_task) return this.display_task.send(cmd, address);   // H-DISPSEND (src/lab/disptask.mjs)
    this.task_message(DISPLAY_LOOP, DISPLAY_QUEUE, pack('<IIII', 0, 0, cmd, address), `DISPLAY cmd ${cmd}`);
  }
  drain_display_change() {
    while (this.change_msgs.length) {
      const msg = this.change_msgs.shift();
      this.task_message(CHANGE_LOOP, CHANGE_QUEUE, msg, `DISPLAY_CHANGE cmd ${msg[8]}`);
    }
  }
  // ---- steps: run one step; collect firmware error-log calls, model errors and notes, stub accesses.
  step(name, action, allow_errors = [], allow_errlog = []) {
    const ev0 = this.kernel.events.length, err0 = this.kernel.errors.length;
    const result = action();
    const errlog = this.kernel.errors.slice(err0);
    const [total, errors] = this.vsc.errors();
    const [ntotal, notes] = this.vsc.notes();
    this.doorbell(CMD_CLEAR);
    const stub = this.stub_log();
    this.notes.push(...notes);
    if (notes.length) this.labObserver?.dnote(notes);          // the tracer (format /4)
    const unexpected = errlog.filter((e) => !EXPECTED_ERRLOG.has(e[0]) && !allow_errlog.includes(e[0]));
    const bad = errors.filter((e) => !allow_errors.includes(e.name));
    const denied = stub.filter((s) => s.denied);
    const record = { name, errlog: errlog.map(([c, , , caller]) => [h8(c), caller]), vsc_errors: errors,
      vsc_error_total: total, note_total: ntotal, stub, events: this.kernel.events.slice(ev0) };
    this.steps.push(record);
    this.labObserver?.dstep(record);
    const problems = [];
    if (unexpected.length) problems.push('firmware error log: ' + unexpected.map(([c, , , caller]) => `${h8(c)} from ${caller}`).join('; '));
    if (bad.length || total > errors.length) problems.push(`${total} VSC model error(s): ` + errors.map(format_vsc_error).join('; '));
    if (denied.length) {
      problems.push(`${denied.length} lab-stub access(es) denied: ` + denied.slice(0, 5).map((s) => `${s.write ? 'W' : 'R'} ${h8(s.addr)} pc ${where(s.pc)}`).join('; '));
    }
    if (ntotal > NOTE_SLOTS) problems.push(`${ntotal} notes overflowed the ring`);
    if (problems.length) throw new FirmwareError(`step "${name}": ` + problems.join(' | '));
    return result;
  }
  // Boot step 0x50058959 natively under the H-TIMER guard; returns the guard log [(function, channel, return)].
  software_timer_init() {
    refuseUnmapped(HW_TIMER_PTR, 'H-TIMER');
    const ptr = this.sim.u32(HW_TIMER_PTR);
    const low = new Map();
    const [first, end] = hwTimerChannels();
    for (let ch = first; ch < end; ch++) low.set(ch, u16(this.sim.read(6 * ch + 2, 2), 0));
    if (ptr || [...low.values()].some((v) => v)) {
      throw new FirmwareError(`H-TIMER: hardware timer table pointer ${h8(HW_TIMER_PTR)} = 0x${ptr.toString(16)}, low-RAM u16 at 6 * ch + 2 = ${show(low)}: the guard needs 0 and 0`);
    }
    const log = [], saved = new Map();
    const guard = (fn) => (hle, r) => {
      const ra = r.mdr;
      if (this.hooks.has(ra)) throw new FirmwareError(`H-TIMER: ${h8(fn)} returns to ${where(ra)}, already hooked`);
      const rec = [fn, r.d0 & 0xFFFF, null];
      log.push(rec);
      const back = (hle2, r2) => {
        rec[2] = r2.d0 & 0xFFFF;
        this.hooks.delete(ra);
        this.sim.run([], true);
      };
      this.hook_rt(ra, back, 'H-TIMER return', true);
      this.sim.run([], true);
    };
    const program = (fn) => (hle, r) => {
      throw new FirmwareError(`H-TIMER: ${h8(fn)} reached from ${where(r.mdr)}: the software-timer init would program timer hardware`);
    };
    for (const fn of HW_TIMER_GUARD_RETURNS.keys()) {
      saved.set(runtime(fn), this.hooks.get(runtime(fn)) ?? null);
      this.hook(fn, guard(fn), 'H-TIMER guard', true);
    }
    for (const fn of HW_TIMER_PROGRAM) {
      saved.set(runtime(fn), this.hooks.get(runtime(fn)) ?? null);
      this.hook(fn, program(fn), 'H-TIMER stop');
    }
    const err0 = this.kernel.errors.length;
    try {
      this.step('software timer init 0x50058959 (boot step, called at 0x5002cd82; H-TIMER: the hardware timer init 0x500642dd is not run)',
        () => this.call(TIMER_INIT, null, null, null, 20000));
    } finally {
      for (const [address, old] of saved) {
        if (old === null) this.hooks.delete(address);
        else this.hooks.set(address, old);
      }
    }
    const rec = this.steps[this.steps.length - 1];
    const problems = [];
    if (rec.stub.length) problems.push(`lab-stub accesses ${show(rec.stub.slice(0, 4).map((x) => [hex(x.addr), where(x.pc)]))}`);
    if (this.kernel.errors.length > err0) problems.push(`error log ${show(this.kernel.errors.slice(err0).map((e) => hex(e[0])))}`);
    const bad = log.filter(([fn, ch, rv]) => rv !== HW_TIMER_GUARD_RETURNS.get(fn) || !inRange(ch, hwTimerChannels()))
      .map(([fn, ch, rv]) => [h8(fn), ch, rv]);
    if (bad.length || !log.length) {
      const want = [...HW_TIMER_GUARD_RETURNS].map(([k, v]) => `${show(hex(k))}: ${show(hex(v))}`).join(', ');
      problems.push(`hardware-timer calls (function, channel, return) ${bad.length ? show(bad) : 'none'}, expected {${want}}`);
    }
    if (problems.length) throw new FirmwareError('H-TIMER: ' + problems.join('; '));
    this.timer_log = log.map(([fn, ch, rv]) => [h8(fn), ch, rv]);
    return this.timer_log;
  }
  // ---- lab time (M9)
  lab_time() { return this.vsc.time(); }
  run_to_event(limit) {
    // under machine time the doorbell's own store instruction takes nsPerInsn after the jump (A-INSNTIME): the lab
    // rings for that much less, so a run to a limit no event comes before ends at the limit, not one instruction past
    // it (a wait cut into slices then ends where one wait does; an event in between still fires at its time, at the
    // store's commit); a limit closer than that is rung as it is (H-RUNTOPAST may then move nothing). An event due
    // after limit - k and at most at the limit is not rung short of either: the run stops at the event and ends one
    // instruction past it, as a run to a later limit does, so a run to an event's own time (play.mjs to_boundary's
    // idle slice, to the frame's event) and a --replay's run through it meet the firmware at the same instruction
    // (rung short, the event fired at the store's commit at the limit, one instruction before the run through it took
    // it: X, 2026-12-03, test/test_mtime.mjs mtimeReplay, S1's release 2 ns late)
    const k = this.sim.m.devices.time?.nsPerInsn ?? 0;
    const nx = k ? this.sim.m.timeNext() : null, atLimit = nx !== null && nx > limit - k && nx <= limit;
    const ring = k && limit - k > this.vsc.time() && !atLimit ? limit - k : limit;
    if (this.doorbell(CMD_RUN_TO_EVENT, 0, ring)) throw new FirmwareError(`RUN_TO_EVENT(${limit}) refused at lab time ${this.vsc.time()}`);
    const sources = this.vsc.u32(DBG_EVENT_SOURCES);
    this.time_log.push([`RUN_TO_EVENT ${limit}`, this.vsc.time()]);
    return sources;
  }
  // H-BOOTTIME: the timer boot steps natively in boot order, then H-DEFER.
  boot_time() {
    const nk = this.nk;
    if (!nk || nk.intc === null) throw new FirmwareError('time mode needs K-native with native interrupts (NativeKernel irq native)');
    const timer = this.timer = new IRQ.TimerDebug(this.sim);
    const intc = nk.intc;
    this.lt.strict_levels = false;
    this.lt.time_mode = true;
    const problems = [], log = [];
    // status: whether the call's d0 is a status to check (0 for success)
    const run = (label, fn, limit = 20000, status = true) => {
      const r = this.step(label, () => this.call(fn, null, null, null, limit));
      if (status && (r.d0 & 0xFFFF)) problems.push(`${label}: returned 0x${r.d0.toString(16)}`);
      log.push([h8(fn), r.d0 & 0xFFFF]);
    };
    // H-DRVINIT: a build whose reset path runs a table of early driver inits before the kernel (MODELS boot_drivers,
    // with its evidence there), the lab's start, which enters at the kernel, skips; it runs here, natively, before the
    // timers whose pool one of them sets up
    if (MODEL_INFO.boot_drivers) run(`H-DRVINIT early driver inits ${h8(MODEL_INFO.boot_drivers)}`, MODEL_INFO.boot_drivers, 20000, false);
    // the tick init's d0 is no status: the boot does not read it (`mov 3,d0` after the call 0x5002ccd7, D), and builds
    // whose init ends without setting it return the last register value (E130's ends `or 1,d0; mov d0,(a0); ret`, the
    // timer block's IE word, where E143's and E133's clear d0 first, D); its channels are checked below instead
    run('H-BOOTTIME kernel tick timers 0x5003121c (boot call 0x5002ccd7)', TICK_INIT, 20000, false);
    const bad = new Map(), { kernel_ticks: KERNEL_TICK_CHANNELS, soft_tick: SOFT_TICK_CHANNEL } = BOARD.timer;
    for (const n of KERNEL_TICK_CHANNELS) {
      const c = timer.channel(n);
      if (!(c.running === 1 && c.period === 1000000 && c.reload === 999)) bad.set(n, c);
    }
    const tickMask = KERNEL_TICK_CHANNELS.reduce((m, n) => m | 1 << (n - 1), 0);
    if (bad.size || (timer.ie() & tickMask) !== tickMask) problems.push(`kernel tick channels ${bad.size ? show(bad) : 'ok'}, IE 0x${timer.ie().toString(16)}`);
    if (intc.level(IRQ.irq_timer(1)) !== 1 << 5 || this.sim.u32(IRQ.HANDLER_TABLE + 4 * IRQ.irq_timer(1)) !== runtime(TICK_ISR)) {
      problems.push(`IRQ ${IRQ.irq_timer(1)}: level register 0x${intc.level(IRQ.irq_timer(1)).toString(16)}, handler ${h8(this.sim.u32(IRQ.HANDLER_TABLE + 4 * IRQ.irq_timer(1)))}`);
    }
    run('H-BOOTTIME hardware timer init 0x500642dd (boot call 0x5002cd7b)', HW_TIMER_INIT);
    const table = hwTimerTable(this.sim), { entry = 6, enable = 2 } = fact('hw_timer', { ptr: HW_TIMER_PTR });
    const enabled = [];
    for (let ch = 0; ch < BOARD.timer.hw_entries; ch++) if (table && u16(this.sim.read(table + entry * ch + enable, 2), 0) === 1) enabled.push(ch);
    const attached = [];
    for (let ch = 1; ch < 33; ch++) {
      if (IRQ.irq_timer(ch) < 0) continue;                   // no such channel on the model's board
      for (let b = 0; b < IRQ.BANKS.length; b++) if (intc.bank_level(b, IRQ.irq_timer(ch))) { attached.push(ch); break; }
    }
    run('H-BOOTTIME software timer init 0x50058959 (boot call 0x5002cd82)', TIMER_INIT);
    // a board whose software-timer init starts no channel of its own (timer.soft_tick null, src/fw/board.mjs) has
    // nothing to check here
    if (SOFT_TICK_CHANNEL !== null) {
      const soft = timer.channel(SOFT_TICK_CHANNEL);
      if (!soft.running || soft.period !== softTickPeriod() || !((timer.ie() >>> (SOFT_TICK_CHANNEL - 1)) & 1)) {
        problems.push(`software tick channel ${SOFT_TICK_CHANNEL}: ${show(soft)}, IE 0x${timer.ie().toString(16)}`);
      }
      const level = intc.level(IRQ.irq_timer(SOFT_TICK_CHANNEL));
      if (level !== 1 << 3) problems.push(`IRQ ${IRQ.irq_timer(SOFT_TICK_CHANNEL)} level register 0x${level.toString(16)}, want 1 << 3`);
    }
    if (stepTimerFor(this.image)?.cancels) EXPECTED_ERRLOG.set(STEP_TIMER_LOG, 'the display module cancels a step timer below 100 ms as another kind (stepTimer)');
    // H-STAGE0: two kinds of the stage 0_3..0_l's other calls, natively in the boot's order around H-QUEUEBIND's
    // (src/fw/facts.mjs stageZeroCalls; docs/hle-gaps/4.6.md 4.6.22): 0_9's three empty functions, and after QIS/QIE
    // 0_l's reply queue pool (E143 0x5002e30d: the ids 0x80f5..0x80fc into the records 0xa325ea3c that the
    // inter-module call 0x5002e39d takes a reply queue from, all 0 without it), and before them 0_7's dbg_init: its
    // operation setting 1 opens the system error report's full path 0x50047313, which a native core prints on the debug
    // UART (src/dev/uart.mjs; docs/hle-gaps/4.6.md 4.6.33; CPU 0's reports are the lab kernel's, rtos.mjs ERRLOG). Not
    // run: 0_3 and 0_5 (the debug support block 0x99700000, A-DBGSUP's), 0_9's PER_SIO channel init (H-SIOMAP runs its
    // tail) and serial channels' init (0x98300000), 0_c (H-ADINIT, at the bring-up), 0_j (chg_pri of CPU 2's task
    // 0x2021) and 0_k (clock gates and the bus measurement block 0x9c700000). The mutant no-stage0 leaves them out
    const s0 = STAGE0_BODIES.includes(MODEL) && this.mutant !== 'no-stage0' ? stageZeroFor(this.image) : null;
    if (s0 === undefined) throw new FirmwareError(`H-STAGE0: ${MODEL}'s block has not the stage's marks (src/fw/facts.mjs stageZeroCalls)`);
    if (s0) {
      const g = s0.dbg_init, once = () => this.sim.read(g.guard, 1)[0];
      run(`H-STAGE0 0_7 dbg_init ${h8(g.init)}`, g.init, 20000, false);
      if (this.sim.u32(g.set) !== 1 || this.sim.u32(g.exec) !== 0 || once() !== 0) problems.push(`H-STAGE0: dbg_init left the operation setting ${this.sim.u32(g.set)}, the exec state ${this.sim.u32(g.exec)}, the once-only byte ${once()}: want 1, 0, 0`);
      for (const e of s0.empty) run(`H-STAGE0 0_9 empty ${h8(e)}`, e, 100, false);
    }
    // H-QUEUEBIND: the queue bind tables' init, the boot's call between its marks "QIS" and "QIE" at stage 0_3..0_l
    // (E143 0x5002bfb9 from 0x50023f92; src/fw/facts.mjs queueBindInit reads it from each block), natively here, after
    // the timers and before the deferred task's init (stage 1_2), as the boot orders them: that init binds its queue to
    // its flag (E143 0x5005309d, queue 0x25 to flag 0x23), the first bind of the lab's start, and every later bind and
    // OlyQeWr's flag set go through the tables the init sets (the E143 and E144 families' per-CPU pointers) or clears
    // (E134's, E125's and the E118 family's fixed records). Without it the pointers are 0 and the records are low RAM's,
    // 12 x (queue - 1) (docs/hle-gaps/4.6.md 4.6.20, 4.8.md 4.8.11). The mutant no-queuebind leaves it out
    if (this.mutant !== 'no-queuebind') {
      const q = queueBindFor(this.image);
      if (q === undefined) throw new FirmwareError(`H-QUEUEBIND: ${MODEL}'s block has no "QIS" mark (src/fw/facts.mjs queueBindInit)`);
      run(`H-QUEUEBIND queue bind tables ${h8(q.init)} (boot call ${h8(q.site)})`, q.init, 20000, false);
      const words = q.form === 'pointers' ? q.ptrs.map((w) => this.sim.u32(w)) : [];
      if (words.some((w) => w === 0) || new Set(words).size !== words.length) problems.push(`H-QUEUEBIND: the pointers ${q.ptrs.map(h8).join(', ')} read ${words.map(h8).join(', ')}`);
      this.queue_bind = { init: h8(q.init), site: h8(q.site), form: q.form, ...(q.form === 'pointers' ? { tables: words.map(h8) } : { base: h8(q.base) }) };
    }
    if (s0) {
      const q = s0.pool, site = s0.steps['0_l'][0].at;
      run(`H-STAGE0 reply queue pool ${h8(q.init)} (boot call ${h8(site)})`, q.init, 20000, false);
      const u8 = (a) => this.sim.read(a, 1)[0], ids = q.src.map((a) => u16(this.sim.read(a, 2), 0) << 16 >> 16 >>> 0);
      const bad = ids.map((id, i) => [id, this.sim.u32(q.dst[i]), this.sim.u32(q.records + 8 * i), u8(q.records + 8 * i + 4)])
        .filter(([id, d, r, free]) => d !== id || r !== id || free !== 0);
      if (bad.length) problems.push(`H-STAGE0: the reply queue pool (id, copy, record, free byte) ${show(bad.map((x) => x.map(h8)))}`);
      this.stage0 = { dbg_init: h8(s0.dbg_init.init), empty: s0.empty.map(h8), pool: h8(q.init), ids: ids.map((x) => h8(x & 0xffff)), skipped: s0.skipped.map(h8) };
    }
    if (!this.skip_defer) {
      this.lt.allow.add(DEFER_TASK);
      run('H-DEFER task 16 init 0x5005304d', DEFER_INIT, 200000);
    }
    const terr = timer.errors()[0];
    if (terr || intc.errors()[0]) problems.push(`timer errors ${show(timer.errors())}, controller errors ${show(intc.errors())}`);
    if (problems.length) throw new FirmwareError('H-BOOTTIME: ' + problems.join('; '));
    const running = new Map();
    for (const [n, c] of timer.running()) running.set(n, [c.period, c.t0]);
    this.time_log_boot = { steps: log, table: h8(table), enabled, attached, running, ie: h8(timer.ie()) };
    return this.time_log_boot;
  }
  // H-GIOSLOTS (the HDMI port, src/dev/hdmi.mjs; docs/hle-gaps/4.9.md 4.9): the reset of the GIO interrupt slots that the
  // GIO init ends with (src/fw/models.mjs hdmi.gio_slots), natively and before the display init. The GIO init does not
  // run in the lab, so without the reset the display init's registration of the hot-plug pin finds no free slot and
  // gives up without a word (X); after it the registration takes slot and handler and attaches the pin's group IRQ
  // natively (hpd_attached checks the IRQ). The init's other two steps, the board's pin configuration, are not run: they
  // write the pin block, whose pages are the lab stub's
  gio_slots() {
    const port = MODEL_INFO.hdmi;
    if (!port) throw new FirmwareError(`H-GIOSLOTS: ${MODEL} has no HDMI port in the lab (src/fw/models.mjs hdmi)`);
    if (!this.sim.m.devices.hdmi) throw new FirmwareError('H-GIOSLOTS: the machine has no HDMI port (its hdmi option is off)');
    if (!this.nk?.intc) throw new FirmwareError('H-GIOSLOTS: the HDMI port needs K-native with native interrupts');
    this.step('H-GIOSLOTS', () => this.call(port.gio_slots, null, null, null, 20000));
  }
  hpd_attached() {
    const { irq } = BOARD.hdmi.hpd, level = this.nk.intc.level(irq), handler = this.sim.u32(IRQ.HANDLER_TABLE + 4 * irq);
    if (level !== 1 << 5 || !handler) throw new FirmwareError(`H-GIOSLOTS: after the display init the hot-plug pin's IRQ ${irq} has level register 0x${level.toString(16)}, handler ${h8(handler)}: its registration did not take`);
  }
  // Software-timer init (or, in time mode, H-BOOTTIME), display task init + disp_sync init, then the lab clock of
  // channels 1 and 2.
  start() {
    if (this.time_mode) { if (this.time_log_boot === null) this.boot_time(); }   // (--loader native: run before the loads)
    else if (this.timer_init) this.software_timer_init();
    if (this.hdmi) this.gio_slots();
    this.step('display task init 0x501c2f13', () => this.call(DISPLAY_TASK_INIT));
    if (this.hdmi) this.hpd_attached();
    // a build without E143's disp_sync module (MODELS disp_sync_init false, with its evidence) has no init to run
    if (MODEL_INFO.disp_sync_init !== false) this.step('disp_sync init 0x507f2fe0', () => this.call(DISP_SYNC_INIT));
    // H-DISPINIT2: where the display init leaves the devices' setup (their frame period words among it) to the first
    // DISPLAY OPEN, which runs it once behind a guard word, the lab runs it here, between the init and the OPEN as
    // natively, but on the lab task, and sets the guard as the OPEN does, so that the OPEN skips it (fact
    // display.init_2nd, src/fw/facts.mjs displayInit2nd; E143's display task init does that setup itself)
    const init2 = fact('display.init_2nd', null);
    if (init2) this.step('H-DISPINIT2 display init, second part', () => { this.sim.word(init2.once, 1); this.call(init2.entry); });
    for (const [dev, d] of Object.entries(DEVICE)) {
      // A-PERIOD: a build whose vtotal functions return a constant keeps no frame period word (src/fw/facts.mjs
      // framePeriod null); its MODELS entry gives the period the lab assumes for the device (frame_period_us)
      const assumed = MODEL_INFO.frame_period_us?.[dev];
      const period = assumed ?? this.sim.u32(d.period);
      if (!PERIODS_US.includes(period)) {
        throw new FirmwareError(`${dev}: frame period word ${h8(d.period)} = ${period}, not one of (${PERIODS_US.join(', ')}): no line time (no default)`);
      }
      const vtotal = this.call(d.vtotal_fn, { d0: 1 }).d0;
      const line = Math.floor(period * 1000 / vtotal);
      this.line_ns.set(dev, { period_us: period, vtotal, line_ns: line });
      // kind 2's TFT and EVF share channel 0, each with its own bank of timing registers: the channel runs at the
      // line time of the bank whose vertical total the firmware wrote last (src/dev/vsc.mjs), so a switch keeps the
      // shown device's timing until the firmware programs the other's (E144's EVF open first waits for a TFT frame
      // as it powers the TFT down, X)
      if (GEN2 && dev === 'evf') this.vsc.set_line_ns_evf(d.channel, line);
      else if (!K3) this.vsc.set_line_ns(d.channel, line);
    }
  }
  // The HDMI channel's line time (docs/hle-gaps/4.9.md 4.9): once the firmware has opened the HDMI device (mask, the
  // opened word's HDMI part), its frame period and vertical total are fields of the firmware's own format table (the
  // format in the mask's bits 24..31; getters HDMI_PERIOD_FN and HDMI_VTOTAL_FN, D), as the panels' period word and
  // vtotal getter give theirs; the channel then runs at period x 1000 / vtotal ns a line (the harness rule above). On
  // a body whose two getters, as the port places them, have the form HDMI_GETTER with their fields (E143, E146, E147;
  // until 2026-11-23 E143 only)
  hdmi_line(mask) {
    for (const [fn, field] of [[HDMI_PERIOD_FN, HDMI_PERIOD_FIELD], [HDMI_VTOTAL_FN, HDMI_VTOTAL_FIELD]]) {
      refuseUnmapped(fn, 'hdmi_line');
      const b = this.sim.read(runtime(fn), HDMI_GETTER.length + 1);
      if (!HDMI_GETTER.every((x, k) => x === null || b[k] === x) || b[HDMI_GETTER.length] !== field) {
        throw new FirmwareError(`hdmi_line: ${h8(fn)} is not the HDMI format table's getter of field ${field} on ${MODEL}`);
      }
    }
    if (!(mask & HDMI_MASK)) throw new FirmwareError(`hdmi_line: mask 0x${(mask >>> 0).toString(16)} names no HDMI device`);
    // inside another lab call (the DISPLAY run that opened the device ends inside one: play.mjs _dispq_run) the getters
    // run on the free nested-run slot, not on the outer call's trampoline and stack
    if (this.call_depth && this.depth >= TASK_STACKS.length) throw new IndexError('hdmi_line: no free nested-run slot');
    const at = this.call_depth ? [TASK_CALLERS[this.depth], TASK_STACKS[this.depth]] : null;
    const get = (fn) => this.call(fn, { d0: mask }, null, null, 5000, null, at).d0 >>> 0;
    const period = get(HDMI_PERIOD_FN), vtotal = get(HDMI_VTOTAL_FN);
    if (!period || !vtotal) throw new FirmwareError(`hdmi_line: format ${mask >>> 24}: period ${period} us, vtotal ${vtotal}: no line time (no default)`);
    const line = Math.floor(period * 1000 / vtotal);
    this.line_ns.set('hdmi', { period_us: period, vtotal, line_ns: line, format: mask >>> 24 });
    this.vsc.set_line_ns(HDMI_CHANNEL, line);
    return this.line_ns.get('hdmi');
  }
  // The HDMI part of the opened word where the channel does not run at its format's timing yet (the first open, or one of
  // another format: another sink, src/lab/edid.mjs SINKS), else 0
  hdmi_line_due() {
    const mask = (this.sim.u32(OPENED_WORD) & HDMI_MASK) >>> 0;
    return mask && this.line_ns.get('hdmi')?.format !== mask >>> 24 ? mask : 0;
  }
  open(device) {
    if (K3) this.vsc.set_line_ns(lookup(DEVICE, device).channel, this.line_ns.get(device).line_ns);
    const d = lookup(DEVICE, device);
    this.props.set(this.prop_device, d.prop);
    this.step(`DISPLAY cmd 2 OPEN ${device} (${d.code === d.mask ? 'mask' : 'code'} ${d.code})`, () => {
      this.display_cmd(2, pack('<I', d.code));
      this.drain_display_change();
    });
    this.device = device;
  }
  // [(handle, active, mode, period, callback (disassembly), arg)] of a timer table (slot layout of 0x50058a62/0x50058edf)
  timer_slots(table = TIMER_TABLE, n = TIMER_SLOTS) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const b = this.sim.read(table + 24 * i, 24);
      const [handle, active, mode] = unpackFrom('<HHH', b, 0), [period, cb, arg] = unpackFrom('<III', b, 8);
      out.push([handle, active, mode, period, cb ? disasm(cb) : 0, arg]);
    }
    return out;
  }
  // GUI layer L -> (front, back) VRAM records in the tables gpiUpdateDisplay reads; GUI init is not run.
  set_gui_buffers() {
    const recs = this.records, pairs = [[recs[2], recs[3]], [recs[4], recs[5]], [recs[0], recs[1]]];
    GUI_BUFFER_TABLES.forEach((table, i) => this.sim.write(table, pack('<II', ...pairs[i])));
  }
  palettes(label = 'GPISetPalette layers 0/1/2 = palettes 62/63/61') {
    this.step(label, () => { for (const [layer, pid] of GUI_PALETTES) this.set_palette(layer, gui_palette(this.image, pid)); });
  }
  update(label = 'gpiUpdateDisplay(0) 0x510bd4ee') {
    this.step(label, () => this.call(GPI_UPDATE_DISPLAY, { d0: 0 }, null, null, 300000));
  }
  // Draw with the real osddraw path; errors of earlier display steps are not drawing errors.
  draw(body) {
    this.kernel.deliver();
    this.errlog_seen = this.kernel.errors.length;
    const st = this.drawing_enter();
    try { body(); } catch (e) { this.drawing_exit(st, e); }
    return this.drawing_exit(st);
  }
  // ---- IMG plane
  // The IMG region must not meet any memory-manager bank based in the uncached DRAM view 0xA0000000..0xB7FFFFFF.
  check_img_region() {
    const live = [];
    for (let bank = 0; bank < MM_BANKS; bank++) {
      const [, obj] = unpack('<II', this.sim.read(MM_BANK_TABLE + 8 * bank, 8));
      if (!obj) continue;
      const w = words(this.sim.read(obj, 32), 8);
      const base = w[2], size = w[3], count = w[5] & 0xFFFFFF;
      if (size && w[6] >>> 16 === 5568) live.push({ bank, base, size, count, width: w[6] >>> 16, height: w[7] });
      if (base >= 0xA0000000 && base < 0xB8000000 && size) {
        const end = base + size * Math.max(count, 1);
        if (base < IMG_BASE + IMG_SIZE && IMG_BASE < end) throw new FirmwareError(`IMG region meets MM bank 0x${fx(bank, 2)} ${h8(base)}..${h8(end)}`);
      }
    }
    return live;
  }
  _sha(rows) {
    const h = this.env.createHash('sha256');
    for (const r of rows) h.update(r);
    return h.digest('hex');
  }
  load_img(frame) {
    const [width, height, rows] = frame;
    if (rows[0].length > IMG_STRIDE || height * IMG_STRIDE > IMG_SIZE) {
      throw new ValueError(`${width}x${height} does not fit the IMG region (${IMG_STRIDE} B x ${Math.floor(IMG_SIZE / IMG_STRIDE)} rows)`);
    }
    rows.forEach((row, y) => this.sim.write(IMG_BASE + y * IMG_STRIDE, row));
    this.img = this.loaded_frame({ width, height, base: IMG_BASE, stride: IMG_STRIDE }, rows);
  }
  // The record of a loaded frame: its place, its digest (made when it is first asked for: the live view loads 15 frames
  // a second that nobody asks) and, not enumerable, its rows, which stay the caller's, and the bus's watch over them
  loaded_frame(place, rows, watch = null) {
    const lab = this;
    let sha = null;
    return Object.defineProperties({ ...place, get sha256() { return sha ??= lab._sha(rows); } }, { rows: { value: rows }, watch: { value: watch } });
  }
  // The test frame rows still hold what load_img / load_lv_frame wrote (run before every composite); a frame in a
  // live-view bank is re-read through the firmware's bus window, unless the bus had no write there since (the window is
  // mapped all the same: the calls take lab time).
  check_img_unchanged() {
    const n = 2 * this.img.width;
    let same = true;
    if (this.img.bus) this.bus_rows(this.img.base, this.img.stride, n, this.img.height, null, (row, r) => { same &&= sameBytes(row, this.img.rows[r]); }, () => this.sim.m.devices.bus.untouched(this.img.watch));
    else for (let y = 0; y < this.img.height; y++) same &&= sameBytes(this.sim.read(IMG_BASE + y * IMG_STRIDE, n), this.img.rows[y]);
    if (!same) {
      // the firmware's own picture there since: playback's page in the live view's bank (X: the index view's way back
      // fills all of bank 0, 11136 x 2160 bytes, and draws the page in it, docs/hle-gaps/4.8.md 4.8.37). The loaded
      // frame is gone; a plane attached to it is then refused (_th_source), until the lab loads a frame again
      if (this.img.bus && this.unit_overwrote(this.img)) { this.img = null; return; }
      const where_ = this.img.bus ? `live-view bank 0x${fx(this.img.bank, 2)} element ${this.img.element}` : `IMG region ${h8(IMG_BASE)}`;
      throw new FirmwareError(`${where_}: test frame rows changed since they were loaded`);
    }
  }
  // Whether a run of the pipeline block or of the imgpro unit wrote into the rows of the frame `img` since its load
  unit_overwrote(img) {
    const end = img.base + (img.height - 1) * img.stride + 2 * img.width;
    const hit = (r, rows) => r.t_ns >= img.loaded_ns && r.dst < end && r.dst + rows * r.pitch > img.base;
    return (this.img_filled?.() ?? []).some((r) => hit(r, r.rows)) || (this.img_cleared?.() ?? []).some((r) => hit(r, r.rows)) || (this.img_decoded?.() ?? []).some((r) => hit(r, r.dst_height));
  }
  // ---- bus (A16/A17): the firmware's live-view buffers
  // LV_BANKS against the static table 0x602c2d61 in the image (run time address)
  verify_lv_banks() {
    const off = LV_BANK_TABLE - IMAGE_BASE, rows = [];
    for (let i = 0; i < 4; i++) rows.push(unpackFrom('<III', this.image, off + 12 * i));
    const want = [0x0A, 0x18, 0x0E, 0x75].map((b) => [LV_BANKS.get(b)[2], LV_BANKS.get(b)[0], LV_BANKS.get(b)[1]]);
    if (!deepEqual(rows, want)) throw new FirmwareError(`live-view bank table ${h8(LV_BANK_TABLE)} = ${show(rows)}, expected ${show(want)}`);
    return rows;
  }
  // Native 0x50036da4(bus): stores the segment into 0x98100058 and returns the CPU address.
  bus_map(bus) {
    const cpu = this.call(BUS_WINDOW, { d0: bus }).d0 >>> 0;
    if (cpu !== ((0xB8000000 | (bus & (BUS_SEGMENT - 1))) >>> 0)) throw new FirmwareError(`0x50036da4(${h8(bus)}) returned ${h8(cpu)}`);
    return cpu;
  }
  // Native 0x50036d95: restores 0x17161514.
  bus_unmap() { this.call(BUS_RESTORE, null, null, [0, 0]); }
  _bus_pieces(bus, n) {
    const out = [];
    while (n) {
      const k = Math.min(n, BUS_SEGMENT - (bus & (BUS_SEGMENT - 1)));
      out.push([bus, k]);
      bus = (bus + k) >>> 0; n -= k;
    }
    return out;
  }
  bus_read(bus, n) {
    const out = new Uint8Array(n);
    let pos = 0;
    for (const [start, k] of this._bus_pieces(bus, n)) {
      const cpu = this.bus_map(start);
      try { for (let o = 0; o < k; o += 0x10000) out.set(this.sim.read(cpu + o, Math.min(0x10000, k - o)), pos + o); } finally { this.bus_unmap(); }
      pos += k;
    }
    return out;
  }
  bus_write(bus, data) {
    let pos = 0;
    for (const [start, k] of this._bus_pieces(bus, data.length)) {
      const cpu = this.bus_map(start);
      try { for (let o = 0; o < k; o += 0x10000) this.sim.write(cpu + o, data.subarray(pos + o, pos + Math.min(k, o + 0x10000))); } finally { this.bus_unmap(); }
      pos += k;
    }
  }
  // Read (data null) or write `rows` rows of n bytes at bus base + r * stride, mapping the window once per 128 MiB
  // segment with the firmware's own functions. each(row, r): the rows read go to it one by one, in one array for all,
  // and none is returned; skip(): asked before each, a row not to read. A write leaves this.bank_watch, the bus's watch
  // over the rows from the last one's write on (null: none).
  bus_rows(base, stride, n, rows, data = null, each = null, skip = () => false) {
    const bus = this.sim.m.devices.bus, one = each && new Uint8Array(n);
    // kinds 2 and 3: no BUS_WINDOW to map the element with (the kind-3 bodies place none, docs/hle-gaps/4.9.md 4.9.4; the
    // E144 family has no function that sets the window alone, src/fw/overrides-E144.mjs 0x50036da4): the rows go through
    // the bus device
    if (LATER) {
      if (!bus.span(base, (rows - 1) * stride + n)) throw new FirmwareError(`bus_rows: ${h8(base)} is not in the bus's memory`);
      if (data !== null) { data.forEach((row, r) => bus.write(base + r * stride, row)); this.bank_watch = bus.watch(base, (rows - 1) * stride + n); return []; }
      if (each) { for (let r = 0; r < rows; r++) if (!skip()) { bus.read(base + r * stride, one, 0, n); each(one, r); } return []; }
      return Array.from({ length: rows }, (_, r) => { const buf = new Uint8Array(n); bus.read(base + r * stride, buf, 0, n); return buf; });
    }
    const out = [], segMask = ~(BUS_SEGMENT - 1) >>> 0;
    let r = 0;
    if (data !== null) this.bank_watch = null;
    while (r < rows) {
      const a = base + r * stride, seg = (a & segMask) >>> 0;
      if ((((a + n - 1) & segMask) >>> 0) !== seg) {               // this row crosses a segment end
        if (each) each(this.bus_read(a, n), r);
        else if (data === null) out.push(this.bus_read(a, n)); else this.bus_write(a, data[r]);
        r += 1;
        continue;
      }
      this.bus_map(a);
      try {
        while (r < rows) {
          const a2 = base + r * stride;
          if (((a2 & segMask) >>> 0) !== seg || (((a2 + n - 1) & segMask) >>> 0) !== seg) break;
          const cpu = (0xB8000000 | (a2 & (BUS_SEGMENT - 1))) >>> 0;
          if (each) {
            const at = bus.busOf(cpu);
            if (skip()) { /* nothing wrote there */ } else if (bus.span(at, n)) { bus.read(at, one, 0, n); each(one, r); }   // (as the window shows it)
            else each(this.sim.read(cpu, n), r);
          } else if (data === null) out.push(this.sim.read(cpu, n)); else this.sim.write(cpu, data[r]);
          r += 1;
        }
        if (data !== null && r === rows) this.bank_watch = bus.watch(base, (rows - 1) * stride + n);
      } finally { this.bus_unmap(); }
    }
    return out;
  }
  // An element of bank `bank` from MM's own allocation, the lab's until lv_free, so that the firmware's users of the bank
  // get others (docs/hle-gaps/4.3.md 4.3.96): its number
  lv_alloc(bank) {
    this.lv_out ??= this.alloc(new Uint8Array(4), 4);
    const handle = this.step(`MM allocates an element of bank 0x${fx(bank, 2)} (0x50534a3d)`, () => {
      const rc = this.call(MM_ALLOC, { d0: bank << 8, a0: this.lv_out }).d0 & 0xFFFF, h = u16(this.sim.read(this.lv_out, 2), 0);
      if (rc !== 0 || h >> 8 !== bank || !(h & 0xFF)) throw new FirmwareError(`0x50534a3d(0x${fx(bank << 8, 4)}): status ${rc}, handle 0x${fx(h, 4)}`);
      return h;
    });
    (this.lv_elements ??= new Set()).add(handle);
    return handle & 0xFF;
  }
  lv_free(bank, element) {
    const handle = bank << 8 | element;
    this.step(`MM frees the handle 0x${fx(handle, 4)} (0x50534bbd)`, () => {
      const rc = this.call(MM_FREE, { d0: handle }).d0 & 0xFFFF;
      if (rc !== 0) throw new FirmwareError(`0x50534bbd(0x${fx(handle, 4)}): status ${rc}`);
    });
    this.lv_elements.delete(handle);
  }
  // Native MM handle -> address 0x50534dd1(bank << 8 | element), cross-checked with the table.
  bus_address(bank, element) {
    const handle = bank << 8 | element;
    const allowed = this.lv_elements?.has(handle) ? [] : [...MM_UNALLOCATED.keys()];
    const address = this.step(`MM handle 0x${fx(handle, 4)} -> address (0x50534dd1)`, () => this.call(MM_ADDRESS, { d0: handle }).d0 >>> 0, [], allowed);
    // kind 3: E143's bank table (LV_BANKS) is not this build's; the element only has to hold the lab's buffer in the bus
    if (K3) {
      if (!this.sim.m.devices.bus.span(address, LV_FROM_AREA_K3[1] * LV_STRIDE_K3)) throw new FirmwareError(`0x50534dd1(0x${fx(handle, 4)}) = ${h8(address)}: no ${show(LV_FROM_AREA_K3)} buffer there in the bus's memory`);
      return address;
    }
    const [base, size, count] = LV_BANKS.get(bank);
    if (!(element >= 1 && element <= count) || address !== base + (element - 1) * size) {
      throw new FirmwareError(`0x50534dd1(0x${fx(handle, 4)}) = ${h8(address)}, table ${h8(LV_BANK_TABLE)} gives ${h8(base + (element - 1) * size)}`);
    }
    return address;
  }
  // Write a test frame into live-view bank `bank` element `element` at buffer pixel `crop`, through the bus window.
  // direct: the element's address, known from an earlier load; the rows then go through the bus device, with no
  // firmware call and no bus-window mapping (a load made inside a device event, play.mjs scene_frame).
  // kind 3: the lab's own buffer (S-K3IMG: LV_FROM_AREA_K3)
  load_lv_frame(frame, bank = 0x0A, element = 1, crop = [0, 0], direct = null) {
    const [width, height, rows] = frame, [x, y] = crop;
    const area = K3 ? LV_FROM_AREA_K3 : LV_FROM_AREA, stride = K3 ? LV_STRIDE_K3 : LV_STRIDE;
    if (x % 2 || x + width > area[0] || y + height > area[1]) {
      throw new ValueError(`${width}x${height} at ${show([x, y])} does not fit the ${show(area)} live-view buffer`);
    }
    const address = direct ?? this.bus_address(bank, element);
    const base = address + y * stride + 2 * x;
    if (direct === null) this.bus_rows(base, stride, 2 * width, height, rows);
    else {
      const bus = this.sim.m.devices.bus;
      if (!bus.span(base, (height - 1) * stride + 2 * width)) throw new FirmwareError(`load_lv_frame: ${h8(base)} is not in the bus's memory`);
      rows.forEach((row, r) => bus.write(base + r * stride, row));
      this.bank_watch = bus.watch(base, (height - 1) * stride + 2 * width);
    }
    this.img = this.loaded_frame({ width, height, base, stride, bus: true, bank, element, crop: [x, y], address, loaded_ns: this.lab_time() }, rows, this.bank_watch);
    return address;
  }
  // The device's through permit as 0x501c41a5 reads it: (0xa32db3a8 & mask) != 0 (not kind 3's, which takes no mask)
  through_permitted(device) { return !!(this.sim.u32(PERMIT_WORD) & deviceMask(device)); }
  // Native 0x501c40d0(d0 = mask, d1 = on): the through permit the TH API checks (0x501c41a5).
  // Kind 3: none (null); its permit takes no device mask (DEVICE's note) and the lab's IMG1 attach (live_view_k3) does not
  // go through the TH API that checks it.
  through_permit(device, on) {
    if (K3) return null;
    const mask = device === 'hdmi' ? HDMI_TYPE : deviceMask(device);
    this.step(`through permit 0x501c40d0(mask ${mask}, ${on})`, () => this.call(THROUGH_PERMIT, { d0: mask, d1: on }));
    const word = this.sim.u32(PERMIT_WORD);
    if (!!(word & mask) !== !!on) throw new FirmwareError(`through permit ${h8(PERMIT_WORD)} = 0x${word.toString(16)} after 0x501c40d0(${mask}, ${on})`);
    return word;
  }
  // S-K3IMG (kind 3, the E118 family): the live view's IMG1 attach. Those bodies place neither the TH API nor the bus
  // window (docs/hle-gaps/4.9.md 4.9.4), so the lab writes the channel's IMG1 registers itself: the buffer (DMA9) and
  // stride (DMA15), the window (AREA1..3: H-REQ's rectangle in the channel's view, AREA22..24), the scaler steps for
  // src onto it (RSZ1..4), YC422 at the full level (IMGCTL1) and IMG1 on (DMA7 bit 0x20). address: the element's; from:
  // the source's first pixel in it, src its size. Returns {img0, start} as live_view does.
  live_view_k3(device, address, from, src, [vw, vh], at) {
    const c = lookup(DEVICE, device).channel, base = VSC_CHANNEL[c];
    const a22 = this.sim.u32(base + 0x0F8), a23 = this.sim.u32(base + 0x0FC), a24 = this.sim.u32(base + 0x100);
    const ox = (a22 >>> 16) + at[0], oy = (a23 >>> 16) + at[1];
    if (at[0] < 0 || at[1] < 0 || at[0] + vw > (a22 & 0xFFFF) || at[1] + vh > (a24 & 0xFFFF)) throw new ValueError(`S-K3IMG: ${vw}x${vh} at ${show(at)} is not in the ${device}'s view`);
    const start = (address + from[1] * LV_STRIDE_K3 + 2 * from[0]) >>> 0;
    const [sw, sh] = src;
    const stepH = vw === sw ? 4096 : Math.floor(((sw - 1) * 4096) / vw);
    const stepV = vh === sh ? 4096 : Math.floor(((sh - 1) * 4096) / vh);
    const rszCtl = (stepH !== 4096 ? 1 : 0) | (stepV !== 4096 ? 0x10 : 0);
    const vsc = this.sim.m.devices.vsc, ch = vsc.ch[c], mf = vsc.mFlags(c);
    const wreg = (off, val) => {
      vsc.write(c * BV.stride + off, val, 4, false);
      if (ch.latched) { ch.m[off / 4] = val >>> 0; vsc.dbg[mf + off / 4] = 1; }
    };
    wreg(0x038, start);                                          // DMA9: IMG1's buffer
    wreg(0x050, LV_STRIDE_K3 / 64);                              // DMA15: its stride, in 64 B
    wreg(0x0A4, (ox << 16) | vw);                                // AREA1
    wreg(0x0A8, (oy << 16) | oy);                                // AREA2
    wreg(0x0AC, vh);                                             // AREA3
    wreg(0x104, rszCtl);                                         // RSZ1
    if (rszCtl & 1) wreg(0x108, stepH);                          // RSZ2: the horizontal step
    wreg(0x10C, 0);                                              // RSZ3
    if (rszCtl & 0x10) wreg(0x110, stepV);                       // RSZ4: the vertical step
    wreg(0x194, 0x100);                                          // IMGCTL1: format 0 (YC422), level 0x100
    wreg(0x030, this.sim.u32(base + 0x030) | 0x20);              // DMA7: IMG1 on
    this.img_attach.set(c, { regs: null, src: [...src], base: start, stride: LV_STRIDE_K3, path: 'K3', frame: this._frame_rect() });
    this.img_path = 'kind-3 VSC IMG1, the lab\'s attach (S-K3IMG)';
    return { img0: start, start };
  }
  // whether the lab's kind-3 IMG1 attach is still on the device's channel: its buffer in DMA9 and IMG1 on (a GUI redraw
  // clears DMA7 bit 0x20)
  k3_attached(device, start) {
    const base = VSC_CHANNEL[lookup(DEVICE, device).channel];
    return (this.sim.u32(base + 0x038) >>> 0) === start && !!(this.sim.u32(base + 0x030) & 0x20);
  }
  // Native call of the through-image API 0x501c3f4d with `request` (ThRequest) in harness memory; records the attach
  // for the A6 guard when the firmware stored this request's start address as the channel's img[0]. Returns the
  // registers it changed in both banks.
  // nested: called while the DISPLAY task or another lab call runs (play.mjs hist_message): on the free nested-run slot, and
  // not as a step of its own, so what it logs is the running step's
  live_view(device, request, allow_errors = [], allow_errlog = [], nested = false) {
    const c = channelOf(device);
    if (nested && this.call_depth && this.depth >= TASK_STACKS.length) throw new IndexError('live_view: no free nested-run slot');
    const slot = nested && this.call_depth ? [TASK_CALLERS[this.depth], TASK_STACKS[this.depth]] : null;
    const before = [this.vsc.bank(c), this.vsc.bank(c, true)];
    const address = this.alloc(request.pack(request.egpk && egpkParts(request).map((b) => this.alloc(b, 4))), 16);
    const send = () => this.call(TH_API, { a0: address }, null, null, 20000, null, slot);
    if (nested) send(); else this.step(`live-view API 0x501c3f4d (TH) on ${device}`, send, allow_errors, allow_errlog);
    const after = [this.vsc.bank(c), this.vsc.bank(c, true)];
    const changed = before.map((b, i) => {
      const out = new Map();
      for (const [k, v] of after[i]) if (v !== b.get(k)) out.set(k, [b.get(k), v]);
      return out;
    });
    const [x, y] = request.from_coordinate;
    const start = (request.address + y * 2 * request.from_area[0] + 2 * (x & ~1)) >>> 0;
    const img0 = this.sim.u32(IMG_STATE + IMG_STATE_STRIDE * c);
    if (img0 === start && request.address) {
      this.img_attach.set(c, { regs: this.img_steps(c), src: [...request.from_target], base: start, stride: 2 * request.from_area[0], path: 'TH', frame: this._frame_rect() });
      this.img_path = 'level 4: live-view API 0x501c3f4d';
    }
    return { written: changed[0], mirror: changed[1], img0, request: address, start };
  }
  // IMG1's vertical scaler off by the setter fn the through image's attach has (src/fw/facts-play.mjs imgRows), given
  // one height for the source and the area; called while the DISPLAY task runs, as live_view's nested. False where it
  // is off
  img_rows_off(device, fn) {
    const c = channelOf(device), at = this.vsc.offsets.get('RSZ1');
    if (!(this.sim.u32(VSC_CHANNEL[c] + at) & 0x10)) return false;
    if (this.call_depth && this.depth >= TASK_STACKS.length) throw new IndexError('img_rows_off: no free nested-run slot');
    const size = this.alloc(pack('<2H', 2, 2), 4), rec = this.alloc(pack('<4I', 0, size, 0, size), 4);
    this.call(fn, { d0: deviceMask(device), a0: rec }, null, null, 5000, null, this.call_depth ? [TASK_CALLERS[this.depth], TASK_STACKS[this.depth]] : null);
    if (this.sim.u32(VSC_CHANNEL[c] + at) & 0x10) throw new FirmwareError(`img_rows_off: ${h8(fn)} left RSZ1's bit 4 set`);
    return true;
  }
  // The scaled request's source, size and place on the device's panel without the application's own area functions, the
  // layout the mutant lv-scaled asks for: LV_SCALED on kind 1, on kind 2 the largest picture of the source's aspect in
  // the channel's view, on kind 3 the whole view
  lv_scaled(device) {
    const fixed = lookup(LV_SCALED, device), [src] = fixed;
    return GEN2 ? [src, ...this.panel_fit(device, src)] : K3 ? [src, this.view_size(device), [0, 0]] : fixed;
  }
  // the channel's view, AREA22 and AREA24 as its open wrote them (kinds 2 and 3)
  view_size(device) {
    const base = VSC_CHANNEL[lookup(DEVICE, device).channel];
    return [this.sim.u32(base + 0x0F8) & 0xFFFF, this.sim.u32(base + 0x100) & 0xFFFF];
  }
  // [size, at] of a picture's aspect ratio, src [w, h], on the whole display: the largest rectangle, even, in the
  // middle. On kind 2 the panels differ per body (720 x 480, 1024 x 768; 1440 x 480 on E145, 960 x 480 on E129 and
  // E132, whose pixels are not square). pixel: a panel pixel's width by its height (lvarea.mjs pixelShape)
  panel_fit(device, src, pixel = 1) {
    if (!GEN2) { const { size, at } = areaOn({ size: src }, MODEL_INFO.panels[device]); return [size, at]; }
    const [vw, vh] = this.view_size(device), aspect = src[0] / (src[1] * pixel);
    const w = Math.min(vw, Math.floor(vh * aspect) & ~1), h = Math.min(vh, Math.floor(vw / aspect) & ~1);
    return [[w, h], [(vw - w) >> 1, (vh - h) >> 1]];
  }
  // the whole display panel_fit fits into. Kind 3 by the panels' table: its one channel serves both displays, and its view
  // is the other display's until the application has opened this one (X, E118 and E120)
  panel_size(device) { return GEN2 ? this.view_size(device) : MODEL_INFO.panels[device]; }
  // The display as a play view's grid is laid out on it: {size: its pixels, scaled: the GUI's canvas is scaled onto it}.
  // Kind 1: the panels' table. The others: the channel's view and whether its OSD planes have another step than 1:1 (X: the GUI's index cells reach x 1301 on E145, whose view is 1440 x 480, and x 653 on E118 and E130, 720 x 480)
  panel_view(device) {
    if (!GEN2 && !K3) return { size: MODEL_INFO.panels[device], scaled: false };
    const c = lookup(DEVICE, device).channel, base = VSC_CHANNEL[c];
    return { size: [this.sim.u32(base + 0x0F8) & 0xFFFF, this.sim.u32(base + 0x100) & 0xFFFF], scaled: this.vsc.osd_steps(c)?.some((x) => x !== 4096) ?? false };
  }
  _frame_rect() {
    if (!this.img) return null;
    if (this.img.bus) return [this.img.address, ...this.img.crop, this.img.width, this.img.height];
    return [this.img.base, 0, 0, this.img.width, this.img.height];
  }
  // Level 3 (the function-level attach): the firmware's own IMG1 setters, called directly (0x501df31a fit, 0x501e1e95 format,
  // 0x501e20c6 address).
  attach_img(device, aspect) {
    const d = lookup(DEVICE, device);
    const slot = this.alloc(pack('<I', this.img.base), 4);
    const address = this.step(`IMG1 attach on ${device}: 0x501df31a, 0x501e1e95, 0x501e20c6`, () => {
      this.call(IMG_FIT, { d0: deviceMask(device), d1: 0, a0: slot }, pack('<HHBxxxHH', this.img.width, this.img.height, aspect, 0, 0));
      const a = this.sim.u32(slot);
      this.call(IMG_FORMAT, { d0: d.channel, d1: 0, a0: 0 });
      this.call(IMG_ADDRESS, { d0: d.channel, d1: a, a0: 0, a1: 0 });
      return a;
    });
    this.img_path = 'level 3: 0x501df31a + 0x501e1e95 + 0x501e20c6 (direct calls)';
    this.img_attach.set(d.channel, { regs: this.img_steps(d.channel), src: [this.img.width, this.img.height],
      base: this.img.base, stride: this.img.stride, path: 'L3', frame: this._frame_rect() });
    return address;
  }
  // Everything the model's IMG1 fetch depends on (the VSC model's plane setup), recorded at the attach.
  // IMG plane p (1 IMG2, 2 IMG3) of channel c latched with RSZ1 written and its bits 0 and 4 clear (no resize)
  unscaled(c, p) {
    const off = this.vsc.offsets.get(`IMG${p + 1}RSZ1`), flags = this.vsc.flags(c, 'm');
    return !!flags[off >> 2] && (this.sim.u32(VSC_CHANNEL[c] + 0x2000 + off) & 0x11) === 0;
  }
  // IMG1 of channel c latched onto a frame the pipeline block's decode wrote (img_decoded: the play module native,
  // src/lab/playmod.mjs; docs/hle-gaps/4.8.md 4.8.13) and drawn one source pixel per output pixel: no horizontal resize
  // (RSZ1 bit 0 clear) and no vertical one (bit 4 clear, or RSZ4 the channel's unit, A12). The firmware's own DISPLAY
  // cmd 5 attaches it, so no attach of the lab's records it; the guard then measures the fetched span against the
  // frame the newest such run wrote there. A view smaller than the panel's frame (E147's EVF: 1024 x 682 in 1024 x 768,
  // docs/hle-gaps/4.1.md 4.1.44) is decoded into a frame the imgpro unit's rectangle fill (src/dev/imgpro.mjs, kind 14
  // mode 5; img_filled) cleared first, X: IMG1 then starts at the fill's first row, above the decode. Such a fill is
  // the frame where a decode run after it lies inside it (INFO's detail view on the TFT too, since its decode runs
  // through the reduction unit, docs/hle-gaps/4.1.md 4.1.45). Of a decode and a fill that both hold IMG1's address
  // the newer is taken (X: INFO's fill of a bank an older 900 x 600 view was decoded into). null for any other plane.
  // The image library scales a picture to one of its own size by the imgpro unit's rectangle copy (kind 13 mode 1,
  // 0x5048f80a..73, D), and such a copy is the run that wrote its rows as a decode is: the index view's page on the
  // EVF, whose 1600 x 1130 need no trim (the TFT's 565 rows are trimmed to 564 and go to the block), and the enlarged
  // view at one source pixel per output pixel (X; docs/hle-gaps/4.2.md 4.2.17). Playback's touch swipe shows a window of
  // 900 pixels that moves over a plane of five slots side by side, each cleared by a fill of its own, into which the unit
  // copies the pictures (X, docs/hle-gaps/4.8.md 4.8.51): where fills touch in the same rows and a copy or a decode lies
  // in them, the frame is the row of fills, not the one slot's copy that holds IMG1's address. A playing movie's buffer is
  // three pieces, one behind the other: a fill, the picture and a fill (X: 47, 506 and 47 rows of 900 x 600 on the TFT,
  // the fills made once for each of the three buffers; docs/hle-gaps/4.8.md 4.8.57). On the boards before the OM-1 a fill
  // newer than any picture in it is the frame too: with an item of the Playback Menu chosen E130 and E145 clear the frame
  // under the menu, 720 x 480, and draw nothing into it (X; docs/model-survey.md finding 223)
  decoded_fit(c, regs) {
    const decodes = this.img_decoded ? this.img_decoded() : [];
    if (!decodes.length || regs[0] === null || regs[5] === null || regs[6] === null) return null;
    const [rsz1, , rsz4, , , sadr, dmald] = regs, unit = c === 2 ? 8192 : 4096;
    if ((rsz1 & 1) || ((rsz1 & 0x10) && rsz4 !== unit)) return null;
    const fills = this.img_filled ? this.img_filled() : [], copies = fills.filter((f) => f.mode === 1)
      .map((f) => ({ t_ns: f.t_ns, dst: f.dst, dst_width: f.bytes >> 1, dst_height: f.rows, pitch: f.pitch }));
    // (kind 2 gives the address whole and the stride in 64 bytes, IMG1DMA9 and IMG1DMA15)
    const at = GEN2 ? sadr : sadr * 16, stride = GEN2 ? dmald * 64 : (dmald >>> 3) * 128;
    // the newest decode, the newest copy and the newest frame fill that hold IMG1's address: the newest of the three
    // wrote it last (a column of theirs: the scene's crop lies in a decode's rows, right of its columns, X: 4.9.9)
    const holds = (d) => at >= d.dst && at < d.dst + d.dst_height * d.pitch && (at - d.dst) % d.pitch < 2 * d.dst_width;
    const dec = decodes.findLast(holds), copy = copies.findLast(holds), fd = copy && !(dec && dec.t_ns > copy.t_ns) ? copy : dec;
    const ff = fills.findLast((f) => f.mode === 5 && at >= f.dst && at < f.dst + f.rows * f.pitch && (at - f.dst) % f.pitch < f.bytes);
    const own = () => fd.pitch === stride ? { regs, src: [fd.dst_width, fd.dst_height], base: fd.dst, stride: fd.pitch, path: 'decode' } : null;
    // a decode after a fill, from the fill's first column and row, that does not cover it: the frame is the fill (X: a
    // picture 2 columns narrower than the frame, whose half column at the left the firmware rounds to none: 898 of
    // E143's 900 for 1024 x 684, 718 of E144's 720 for 1023 x 683)
    if (dec && ff && fd === dec && dec.t_ns >= ff.t_ns && dec.dst === ff.dst && dec.pitch === ff.pitch && ff.pitch === stride
      && 2 * dec.dst_width <= ff.bytes && dec.dst_height <= ff.rows && (2 * dec.dst_width < ff.bytes || dec.dst_height < ff.rows)) {
      return { regs, src: [ff.bytes >> 1, ff.rows], base: ff.dst, stride, path: 'fill' };
    }
    if (!ff || (dec && dec.t_ns >= ff.t_ns)) return fd ? own() : null;
    // the fills side by side with it in the same rows, made since that decode: one frame
    let lo = ff.dst, hi = ff.dst + ff.bytes;
    const beside = fills.filter((f) => f.mode === 5 && f.pitch === ff.pitch && f.rows === ff.rows && !(dec && f.t_ns < dec.t_ns));
    for (let n = -1; n !== hi - lo;) {
      n = hi - lo;
      for (const f of beside) if (f.dst <= hi && f.dst + f.bytes >= lo && Math.max(hi, f.dst + f.bytes) - Math.min(lo, f.dst) <= ff.pitch) { lo = Math.min(lo, f.dst); hi = Math.max(hi, f.dst + f.bytes); }
    }
    const inside = (d) => d.t_ns > ff.t_ns && d.pitch === ff.pitch && d.dst >= lo && (d.dst - lo) % ff.pitch + 2 * d.dst_width <= hi - lo
      && Math.floor((d.dst - lo) / ff.pitch) + d.dst_height <= ff.rows;
    // a copy newer than the fill under it is the frame, but in a row of fills: there it is one slot's
    if (fd && fd.t_ns >= ff.t_ns && !(hi - lo > ff.bytes && inside(fd))) return own();
    if (ff.pitch !== stride) return null;
    if (decodes.some(inside) || copies.some(inside)) return { regs, src: [(hi - lo) >> 1, ff.rows], base: lo, stride: ff.pitch, path: 'fill' };
    // the fill is the band above a picture, with one below
    const fits = (r, bytes, at) => r.dst === at && bytes === ff.bytes && r.pitch === stride, end = (r, rows) => r.dst + rows * stride;
    const mid = decodes.findLast((d) => fits(d, 2 * d.dst_width, end(ff, ff.rows)));
    const low = mid && fills.findLast((f) => f.mode === 5 && fits(f, f.bytes, end(mid, mid.dst_height)));
    if (low) return { regs, src: [ff.bytes >> 1, ff.rows + mid.dst_height + low.rows], base: ff.dst, stride, path: 'bands' };
    return boardKnows('imgpipeold') && at === ff.dst ? { regs, src: [ff.bytes >> 1, ff.rows], base: ff.dst, stride, path: 'fill' } : null;
  }
  // An IMG AREA2 word x of the bank reg(name) reads (kind 1), as the picture's rows: its y from the window's first line
  // and its height, both doubled in a two-field scan, whose registers hold half of each (A-EVFFIELDS-1,
  // src/dev/vsccompose.mjs). So a picture has one word in either scan, whose windows start at different lines on E147, and
  // a change of EVF Frame Rate leaves an attach valid
  scan_fields(reg) { return !(reg('SYNC1') & 1 << 24) && (reg('SYNC4') & 0x7FFF) ? 2 : 1; }
  frame_area2(x, reg) {
    const rows = this.scan_fields(reg);
    return (rows * ((x >>> 16) - (reg('VIDEOAREA2') >>> 16)) << 16 | rows * (x & 0xFFFF)) >>> 0;
  }
  img_steps(c, mirror = false) {
    const flags = this.vsc.flags(c, mirror ? 'm' : 'w'), base = VSC_CHANNEL[c] + (mirror ? (GEN2 ? 0x400 : 0x2000) : 0);
    return IMG_STEP_REGS.map((n) => {
      const off = this.vsc.offsets.get(n), x = flags[off >> 2] ? this.sim.u32(base + off) : null;
      return n === 'IMG1AREA2' && x !== null && BOARD.vsc.kind === 1 ? this.frame_area2(x, (r) => this.sim.u32(base + this.vsc.offsets.get(r))) : x;
    });
  }
  // The TH attach's source = from_target at the crop origin, clipped to the loaded frame; null when the crop origin
  // or the request's stride does not map onto the loaded frame.
  _th_source(fit) {
    const frame = this._frame_rect();
    if (!frame || !deepEqual(frame, fit.frame) || fit.stride !== this.img.stride) return null;
    const [address, fx_, fy, fw, fh] = frame;
    const offset = fit.base - (address + fy * fit.stride + 2 * fx_);
    if (offset < 0 || offset % fit.stride % 2) return null;
    const y = Math.floor(offset / fit.stride), x = Math.floor((offset % fit.stride) / 2);
    if (x >= fw || y >= fh) return null;
    return [Math.min(fit.src[0], fw - x), Math.min(fit.src[1], fh - y)];
  }
  // Registers (both banks), palette in use, routing: what the composite was made from. The palettes and the output
  // block are read in E143's VSC's layout (PAL_BASE, OSDCP2, VSC_OUTBLOCK); on kinds 2 and 3, whose palettes lie
  // elsewhere (src/dev/vsccompose2.mjs) and which have no output block, they are not read: palette null, the displayed
  // palettes and out_ctrl empty (a nav screenshot on the E144 and E118 families, docs/model-survey.md finding 160)
  dump(device) {
    const c = lookup(DEVICE, device).channel;
    const written = this.vsc.bank(c), mirror = this.vsc.bank(c, true);
    if (LATER) return { written, mirror, palette: null, palette_written: null, displayed_palette: {}, out_ctrl: {}, channel: this.vsc.channel(c) };
    const [pal, palFlags] = this.vsc.palette(c);
    const osdcp2 = mirror.get('OSDCP2') ?? 0;
    const displayed = {};
    for (let n = 0; n < 3; n++) displayed[`OSD${n + 1}`] = PAL_BASE + 0x800 * n + (((osdcp2 >>> (4 * n)) & 1) ? 0x400 : 0);
    const out_ctrl = {};
    for (const [off, name] of this.vsc.out_names) if (name.startsWith('OUT_CTRL')) out_ctrl[name] = this.sim.u32(VSC_OUTBLOCK + off);
    return { written, mirror, palette: pal, palette_written: Array.from(palFlags), displayed_palette: displayed, out_ctrl, channel: this.vsc.channel(c) };
  }
  // OlyQeWr calls outside the CHANGE-queue stand-in so far: stand-in events (kernel-less) plus native calls (K-native
  // routing, menu.mjs).
  qewr_posts() {
    return this.kernel.events.filter((e) => e[0] === 'rtos' && e[1] === 'OlyQeWr').length + (this.route_log ? this.route_log.get(['OlyQeWr', 'native']) : 0);
  }
  // H-RESEND: the display manager's own palette request after the switch, natively (the switch writes zeros into the
  // new channel's palettes, and GPISetPalette with unchanged colours sets no dirty byte).
  resend_palettes(device, ret = RESEND_SEND_RETURN) {
    const mask = deviceMask(device), kind = lookup(RESEND_KIND, device);
    const param = this.alloc(pack('<III', 1, 1, 1), 16);
    const async0 = this.sim.read(DISPIF_ASYNC, 1)[0];
    const n0 = this.display_sends.length, q0 = this.qewr_posts(), dt = this.display_task, t0 = dt?.taken.length ?? 0;
    this.step(`H-RESEND 0x503e52c7(kind ${kind}, {1, 1, 1}) for ${device} (the request openDevice 0x50d83338 makes after its open; openDevice's caller is not traced)`,
      () => this.call(PALETTE_RESEND, { d0: kind, a0: param }, null, null, 300000));
    const sends = this.display_sends.slice(n0);
    const want = pack('<IBBB', mask, 1, 1, 1);
    const got = sends.map(([cmd, data, ret]) => [cmd, data.subarray(0, 7), ret]);
    const same = got.length === 1 && got[0][0] === 4 && got[0][2] === ret && got[0][1].length === want.length && got[0][1].every((b, i) => b === want[i]);
    const problems = [];
    if (!same) problems.push(`DISPLAY sends ${show(got.map(([c, d, r]) => [c, bytesHex(d), hex(r)]))}, expected cmd 4 ${bytesHex(want)} returning to ${h8(ret)}`);
    // with K-DISPTASK (src/lab/disptask.mjs) the synchronous send is the kernel's: its own post (0x5002e40c) and the
    // DISPLAY task's reply to its queue (0x501c490c) are two native OlyQeWr, and the task took the one cmd 4 (D, 4.1.9)
    const posts = this.qewr_posts() - q0 - (dt ? 2 * sends.length : 0);
    if (posts !== 0) problems.push(`${posts} OlyQeWr post(s)${dt ? ' besides the synchronous sends\' own' : ''}: the asynchronous branch ran`);
    if (dt && !(dt.taken.length === t0 + 1 && dt.taken[t0].cmd === 4)) problems.push(`the DISPLAY task took ${show(dt.taken.slice(t0).map((t) => t.cmd))}, not the one cmd 4`);
    if (async0 !== 1 || this.sim.read(DISPIF_ASYNC, 1)[0] !== async0) problems.push(`dispif async byte ${h8(DISPIF_ASYNC)} ${async0} -> ${this.sim.read(DISPIF_ASYNC, 1)[0]} (the image holds 1)`);
    if (problems.length) throw new FirmwareError(`H-RESEND on ${device}: ` + problems.join('; '));
    return sends;
  }
  // Opt-in assumptions in the VSC model's debug window: A15, A19, A20, A-VSCHIST-3, A-EVFLEVEL-1 (which acts on
  // channel 1 alone), A-HILIGHT-1, A-HILIGHT-2, A-IMGLEVEL-1, A-IMGARGB-1, A-IMGARGB-2 (kinds 2 and 3 too), A-PEAK-1,
  // A-OSDBLINK-1 and A-EVFFIELDS-1 (channel 1 alone); on kinds 2 and 3 A-EVFLEVEL-2 and A-HILIGHT-3 in the bits of A-EVFLEVEL-1 and A-HILIGHT-2, on
  // kind 2 A-PEAK-2 in A-PEAK-1's and A-AFPLANE-2 in A19's.
  assume(name, on, channels = [1, 2]) {
    const bit = { A15: 1, A19: A19_BIT, A20: A20_BIT, 'A-VSCHIST-3': A_VSCHIST3_BIT, 'A-EVFLEVEL-1': A_EVFLEVEL_BIT, 'A-EVFLEVEL-2': A_EVFLEVEL_BIT,
      'A-HILIGHT-1': A_HILIGHT_OFF_BIT, 'A-HILIGHT-2': A_HILIGHT_ON_BIT, 'A-IMGLEVEL-1': A_IMGLEVEL_BIT, 'A-HILIGHT-3': A_HILIGHT_ON_BIT,
      'A-IMGARGB-1': A_IMGARGB_BIT, 'A-IMGARGB-2': A_IMGSCALE_BIT, 'A-EVFFIELDS-1': A_FIELDS_BIT, 'A-PEAK-1': A_PEAK_BIT, 'A-PEAK-2': A_PEAK_BIT, 'A-AFPLANE-2': A19_BIT, 'A-OSDBLINK-1': A_OSDBLINK_BIT }[name];
    if (bit === undefined) throw new ValueError(`unknown opt-in assumption ${name}`);
    for (const c of channels) {
      if (bit > 0xFF) this.vsc.set_assume2(c, (this.vsc.assumed2(c) & ~(bit >>> 8)) | (on ? bit >>> 8 : 0));
      else this.vsc.set_assume(c, (this.vsc.assumed(c) & ~bit) | (on ? bit : 0));
    }
    if (on) this.assumptions_in_use.add(name);
    else this.assumptions_in_use.delete(name);
  }
  // whether channel c's latched PEAK1 has the unit on (kinds 1 and 2)
  peaking_on(c) { return !!(this.sim.u32(VSC_CHANNEL[c] + (GEN2 ? 0x400 : 0x2000) + this.vsc.offsets.get('PEAK1')) & 1); }
  // A6 harness guard: every drawn IMG plane must carry exactly the IMG_STEP_REGS the attach left, and the span the model
  // fetches, measured from the latched address and stride, must lie inside the attached source.
  img_edge(c, header) {
    const errors = [];
    for (let p = 0; p < 3; p++) {
      const name = PLANES[p];
      if (!((header.drawn >>> p) & 1)) continue;
      if (p === 2 && (header.assumed & A19_BIT)) continue;             // A19, A-AFPLANE-2: the face/AF frame plane reads its own buffer
      // IMG2 or IMG3 latched with RSZ1 bits 0 and 4 clear: one source pixel per output pixel, so no second tap and no
      // edge question for A6 (no attach records these planes: under camapp 3 DISPLAY cmd 5 shows the through image's
      // bank as IMG2 behind the menu, docs/hle-gaps/4.2.md 4.2.4). IMG1 keeps its attach rule (its 1:1 on channel 2 rests
      // on A12)
      // kind 2 and 3's IMG2 / IMG3 have no attach either: vsccompose2.mjs draws them at 1:1 only (a scaled one
      // shows nothing, transparent throughout, or is refused)
      if (p > 0 && (BOARD.vsc.kind === 2 || BOARD.vsc.kind === 3)) continue;
      // the lab's own kind-3 IMG1 attach (S-K3IMG) has no firmware fit to check
      if (K3 && p === 0 && this.img_attach.get(c)?.path === 'K3') continue;
      if (p > 0 && this.unscaled(c, p)) continue;
      if (p === 1 && (header.assumed & A_IMGSCALE_BIT)) continue;      // A-IMGARGB-2: its own rule for a tap past the edge
      const regs = name === 'IMG1' ? this.img_steps(c, true) : null;
      let fit = name === 'IMG1' ? (this.decoded_fit(c, regs) ?? this.img_attach.get(c) ?? null) : null;
      const source = fit && (fit.path === 'TH' ? this._th_source(fit) : fit.src);
      let reason = fit === null ? 1 : !deepEqual(regs, fit.regs) ? 2 : source === null ? 4 : 0;
      let offset, stride, rsz1, rsz2, rsz4, area1, area2;
      if (!reason) fit = { ...fit, src: source };
      if (!reason) {
        let sadr, dmald;
        [rsz1, rsz2, rsz4, area1, area2, sadr, dmald] = regs;
        const spos = (regs[8] ?? 0) & 0xFF;                            // A18 start, as the model
        const start = GEN2 ? sadr : spos || ((sadr * 16) % 128) ? Math.floor(sadr * 16 / 128) * 128 + 2 * spos : sadr * 16;
        offset = start - fit.base; stride = GEN2 ? dmald * 64 : (dmald >>> 3) * 128;
        if (offset < 0 || stride !== fit.stride || (offset % stride) % 2) reason = 4;
      }
      if (!reason) {
        const row0 = Math.floor(offset / stride), col0 = Math.floor((offset % stride) / 2);
        const unit = c === 2 ? 8192 : 4096;                            // A12, as the model
        const sh = rsz1 & 1 ? rsz2 : 4096, sv = rsz1 & 0x10 ? rsz4 : unit;
        // (the lines the peaking's filter holds back, two in each field, show no row of their own: A-PEAK-1, A-PEAK-2)
        const latched = (n) => this.sim.u32(VSC_CHANNEL[c] + 0x2000 + this.vsc.offsets.get(n));
        const held = p === 0 && !K3 && header.assumed & A_PEAK_BIT && this.peaking_on(c) ? 2 * (GEN2 ? 1 : this.scan_fields(latched)) : 0;
        const hp = ((area1 & 0xFFFF) - 1) * sh, vp = ((area2 & 0xFFFF) - held - 1) * sv;
        const s_ = Math.floor(hp / 4096), f = hp % 4096, r = Math.floor(vp / unit), g = vp % unit;
        const lastCol = col0 + s_ + (f ? 1 : 0), lastRow = row0 + r + (g ? 1 : 0);
        if ((lastCol | 1) >= fit.src[0] || lastRow >= fit.src[1]) reason = 3;   // format 0 reads the pixel pair
      }
      if (reason) {
        errors.push({ code: 0, name: 'IMG_EDGE_UNKNOWN', source: 'harness', pc: 0, channel: c, offset: name === 'IMG1' ? 0x4F0 : 0x504 + 0x18 * (p - 1),
          value: reason, args: [p, ...(fit ? fit.src : [0, 0])], why: IMG_EDGE_REASONS.get(reason) });
      }
    }
    return errors;
  }
  // Harness rule: a composite shows the frame that starts at the channel's next boundary (RUN_TO_FRAME, the firmware
  // ISR runs, then COMPOSE of the latched mirror bank). next_frame=false composes the bank latched at the last
  // boundary. raw=true returns the composite bytes under 'raw' instead of the word list under 'words'.
  compose(device, next_frame = true, raw = false) {
    const n0 = this.notes.length;
    const result = this._compose(device, next_frame, raw);
    if (this.composeObserver) this.composeObserver(device, next_frame, result, n0, this.notes);     // the tracer (format /3)
    return result;
  }
  _compose(device, next_frame, raw) {
    if (device === 'hdmi' && !this.line_ns?.has('hdmi')) throw new ValueError('compose hdmi: the HDMI channel is not running (the firmware has not opened the HDMI device)');
    const c = channelOf(device);
    if (next_frame) {
      this.step(`next frame on ${device} (harness: composite = frame after the next boundary)`, () => {
        this.run_to_frame(c, `compose ${device}`);
        this.kernel.deliver();
      });
    }
    if (this.img !== null) this.check_img_unchanged();
    const status = this.doorbell(CMD_COMPOSE, c);
    const header = this.vsc.header();
    const [total, errors] = this.vsc.errors();
    const [ntotal, notes] = this.vsc.notes();
    this.doorbell(CMD_CLEAR);
    if (ntotal > NOTE_SLOTS) throw new FirmwareError(`compose ${device}: ${ntotal} notes overflowed the ring`);
    this.notes.push(...notes);
    if (notes.length) this.labObserver?.dnote(notes);
    let pixels = header.width ? this.vsc.output_raw(header.width, header.height) : new Uint8Array(0);
    if (!raw) pixels = Array.from(new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length >> 2));
    const edge = !status ? this.img_edge(c, header) : [];
    const out = { status: ERRORS[status], header, planes: this.vsc.planes(), errors: [...errors, ...edge], error_total: total + edge.length };
    out[raw ? 'raw' : 'words'] = pixels;
    return out;
  }
}

// GUI-like content in the three layers through gpiDrawOsdRectangle (canvas coordinates: TFT shows 900 x 600, EVF the
// top-left 800 x 600 scaled 2x).
export function demo_gui(lab) {
  return lab.draw(() => {
    lab.rectangle(0, 0, 900, 56, 33, 1, 2);            // GUI layer 0 -> OSD1, palette 62 (registry 2): black bar
    lab.rectangle(0, 544, 900, 56, 35, 1, 2);          // 62[35] = bb282828, translucent
    [11, 16, 21, 3, 6].forEach((colour, i) => lab.rectangle(24 + 120 * i, 12, 100, 32, colour, 1, 2));
    lab.rectangle(300, 200, 300, 200, 8, 1, 4);        // GUI layer 1 -> OSD2, palette 63 (registry 4)
    lab.rectangle(320, 220, 260, 40, 2, 1, 4);
    lab.rectangle(320, 280, 260, 40, 6, 1, 4);
    lab.rectangle(320, 340, 260, 40, 5, 1, 4);
    lab.rectangle(440, 120, 20, 360, 13, 1, 4);        // white cross
    lab.rectangle(270, 290, 360, 20, 13, 1, 4);
    lab.rectangle(40, 470, 180, 50, 4, 1, 0);          // GUI layer 2 -> OSD3, palette 61 (registry 0)
    lab.rectangle(680, 470, 180, 50, 17, 1, 0);
    lab.rectangle(820, 80, 60, 360, 9, 1, 0);          // 61[9] green, TFT-only columns 820..879
  });
}
