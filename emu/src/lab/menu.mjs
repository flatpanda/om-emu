// A real menu page: the firmware's own GUI task on K-native with the display stack
// (MenuLab: K-native boot, RTOS routing, CTORS, the native and the empty (S-STORE) settings store
// and its stand-ins, S-PERSIST, the dial-table init, GUI creation and settle, the observers, B2's S-TAKEOVER and
// H-CONNECT; persist_ids, state_names, inputs_for). Addresses are disassembly notation unless marked run-time.
import { A, isUnmapped, refuseUnmapped, MODEL_INFO, IMAGE_BASE, ON_LAB_MODEL, fact, knob } from '../fw/model.mjs';
import { BOARD } from '../fw/board.mjs';
import { strictCacheFlush, strictCacheRange } from '../core/mem.mjs';
import * as D from './display.mjs';
import * as K from './kernel.mjs';
import * as M from './menudata.mjs';
import * as F from './osdfmt.mjs';
import * as R from './resources.mjs';
import * as T from './text.mjs';
import { FirmwareError, disasm, runtime, where } from './hle.mjs';
import { EXEC_SLOTS, GUI_GUARDS, KIND3_RECORD, NRECORDS, REGISTRY, STRIDE, EngineError } from './osd.mjs';
import { RTOS } from './rtos.mjs';
import { ScpuDev, ScpuMemory, SCAN_IDLE } from './scpudev.mjs';
import { ScpuLink, PER_SCPU_TASK } from './scpulink.mjs';
import { ValueError, RuntimeError } from './errors.mjs';
import { sectionsFact } from './sim.mjs';
import { show } from '../util/show.mjs';
import { pack, unpack, unpackFrom, bytesHex } from '../util/bytes.mjs';
import { hex, hexDigits as fx, hex8 as h8, hex4 as h4 } from '../util/hex.mjs';
import { Tally } from '../util/tally.mjs';
import { BOOT_E143, PROP_STORE_E143, CTORS_E143, STATE_PARENTS_E143, SETTINGS_CHAIN_E143, NVRAM_E143 } from '../fw/facts-const.mjs';
import { moreModuleQueues } from '../fw/facts-play.mjs';
import { sectionEnds, objectNameId } from '../fw/facts-scan.mjs';
import { cacheRange, settingsChain, exposureParams, EXPOSURE_PARAMS_E143, versionStore, VERSION_STORE_E143, VERSION_KIND, eventSlot } from '../fw/facts-ui.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { bootLoads } from '../fw/sections.mjs';
import { parseHead } from '../fw/olyfw.mjs';
import { dpcInit, sioStart, powerTaskStart } from './bodystart.mjs';
import { bindFactoryStores, startDamageRecorder, lastPowerStep, watchErrorRecords } from './nvstate.mjs';
import { NvAreas, flashStoresOf, imageGood } from './nvareas.mjs';
import { maskDocument } from './nvmask.mjs';
import { resetWatch } from './verdicts.mjs';
import { nmiReport, coreFaultText } from './nmi.mjs';
// an om1.scpu command line on stderr (src/dev/scpu.mjs): its value, pc and count
const SCPU_COMMAND = /^om-emu: scpu command 0x([0-9a-f]+) pc 0x([0-9a-f]+) #([0-9]+)(?: |$)/;

const GUI_CREATOR = A(0x5108BC37);
export const GUI_TASK = A(0x5115BA0C), GENIFA_TIMER_TASK = A(0x510C1D01), EMPTY_TASK = A(0x50023A0C);
export const EYEFI_TASK = A(0x50ABA579), CHANGE_TASK = D.CHANGE_LOOP;
export const SEND_EVENT = A(0x5115B286), MENU_EVENT = 0x87, EV_MAP = A(0x614B5A14), SET_EVENT = A(0x510BA2C2), DISPATCH = A(0x510C2A2E);
const STATE_LOG = A(0x5124BA59);
export const GUICALLER = A(0x60368B88);
const STATE_TABLE = A(0x61596FB8);
// the state table's parents, as many as the firmware's name lookup searches (src/fw/facts.mjs stateTableBound: E143's
// 12, D; read when the names are first built)
const stateParents = () => fact('gui_states.parents', STATE_PARENTS_E143);
// the registers STATE_LOG takes the old and the new GUI state in: E143's caller passes them as its third and fourth
// arguments, a0 and a1 (D); a build whose log takes one argument fewer passes them in d1 and a0 (src/fw/facts.mjs
// stateLog, fact 'state_log.regs')
const stateLogRegs = () => fact('state_log.regs', ['a0', 'a1']);
// STATE_MENU: the menu's GUI state, the one the firmware's state table names SS_MENU/ID_ST_MENU (src/fw/facts.mjs
// menuState, fact 'gui_states.menu'): E143's and E148's ListMenu 0x0b02, the Menu_Viewer builds' 0x1102 (D)
export const STATE_POWER_ON = 0x0102, STATE_MENU = fact('gui_states.menu', 0x0B02);
export const MODULE_STATE_SET = A(0x50AB6299), MODULE_STATE_GET = A(0x50AB5780), TAKEOVER_MODULE = 9, TAKEOVER_STATE = 2, TAKEOVER_STATE_KIND0 = 1;
export const TAKEOVER_READERS = [A(0x50ABCFD7), A(0x50ABCFE2)];
export const CONNECT_EVENT = 0x83, CONNECT_LOUTPUT = 7, LAYOUT_BYTE = A(0x60368BA4);
const CCOMMON = A(0x60368BAC);
// the connect state's offset in the common display record *(CCOMMON), which SetConnectState writes (src/fw/facts.mjs
// connectStateAt): E143's +16, the E118 family's +12, +20 on E145, E129 and E132
const CONNECT_STATE_AT = fact('connect_state.at', 16);
const B2_OBSERVED = [[A(0x510C412A), 'ConnectChangePlay'], [A(0x50AFCD3A), 'vt+20'], [A(0x510C4946), 'SetConnectState'],
  [A(0x510C812D), 'ChangeFinderStyle'], [A(0x510C2DB4), 'SetLayoutMode'], [A(0x501E04B7), 'ctrl_or']];
const B2_RETURNS = new Set([A(0x50AFCD3A)]);
const GATE_WORD = A(0x60375A9C);
const B2_POINTS = [[A(0x510C9232), ['vt+56', 'a1']], [A(0x510C9234), ['vt+56 ret', 'd0']], [A(0x510C4235), ['0x510c91eb ret', 'd0']]];
const DRAW_TEXT = A(0x510AB0F9);
const GPI_DRAW_BITMAP = A(0x510BD223), GPI_DRAW_RECT = A(0x510BCEBA), GPI_DRAW_COPY = A(0x510BD0B7);
const GPI_DRAW_CHAR = A(0x510BD32F), GPI_SET_PALETTE = A(0x510BCB4F), GPI_UPDATE = A(0x510BD4EE);
const SET_PALETTE_KIND = A(0x51241FD5), PALETTE_PENDING = A(0x510BCC16), EXEC_START = A(0x5101393F), EXEC_END = A(0x5101395B);
const GPIFONT_FILE = new TextEncoder().encode('gpifont.c\0');
export const SETUP_TAB = 7;
const PROP_GUI_SITES = [A(0x503EFF61)];
export const DROPPED_SENDS = [[A(0x600431D8), 10, A(0x50045474)]];
export const LAB_PRI = 60;
const GUI_START_MS = 2000, GUI_START_SLICE_MS = 100;
// the kernel prints a bring-up may make after the power module's start (power_start): the USB charger detection's
// result, which the GUI's read of the power source makes (E129 0x50003132: "USBTOP_MAC_IF:" with the USB block's word
// 0x98f20038 at 0x500031d5, then "BC:SDP" at 0x500031f7 for its bit 16 clear, D); the block is a lab-stub page
// (src/fw/board.mjs FAMILIES.E144 stub_pages), and a play session's start prints the same two (X, E129)
export const POWER_START_PRINTS = [['printf_d', 'USBTOP_MAC_IF:'], ['puts2', 'BC:SDP\n']];
const EV_WRAPPERS = new Set(['OlyEvSt', 'iOlyEvSt', 'OlyEvWt', 'OlyEvCl', 'OlyEvDl']);
// the boot's state the lab's start leaves unset (src/fw/facts.mjs bootState): UI_IN's boot key (S-BOOTKEY,
// src/lab/play.mjs) and the stages' ready word (S-BOOTSTAGE); read where used
export const bootFacts = () => fact('boot', BOOT_E143);
const REGISTRY_INIT = A(0x50040AEB), SETTINGS_DB_INIT = A(0x503C5473);
export const GETTER = A(0x503C49AB), PROP_SET = A(0x503EE412);
// the firmware's own setting write (d0 id, d1 value): the working copy's write 0x503ee8d7, then PROP_SET (X, the
// monitor button's MODE_LV_STATE toggle, 2026-12-14; the menu's writes, test_menureset.mjs). A mode change reloads the
// properties from the working copy (docs/hle-gaps/4.7.md 4.7.47)
// It is the wrapper right after the getter's, `exthu d0; call; ret [],4` of 9 bytes each, on all 19 bodies (E143
// 0x503c49b4; D). The map places E143's address on another wrapper of the row on E144, E139 and E134
// (docs/model-survey.md finding 180), so it is taken from the getter's place
export const SETTING_SET = GETTER + 9;
// the property store's module init and its three object words (src/fw/facts.mjs propStore; H-STOREINIT): read where the
// store starts
export const propStoreInit = () => fact('prop_store', PROP_STORE_E143);
// the settings init chain (E143's 0x503dae30, called once from the boot at 0x501e9060): 14 inits called while each
// returns 0, then three unconditional calls (docs/hle-gaps/4.6.md 4.6.8, 4.6.9). The body's chain is read from its
// image by src/fw/facts.mjs settingsChain from the property store's init (E143, E146, E147, E144, E148, E139: one;
// the other bodies: none, X); on E143 the rule's reading is checked against E143's own
export function settingsChainOf(rom) {
  const { init } = propStoreInit(), chain = ruleOf(rom, `settingsChain ${init}`, () => settingsChain(rom, init));
  if (ON_LAB_MODEL && JSON.stringify(chain) !== JSON.stringify(SETTINGS_CHAIN_E143)) throw new MenuError(`settingsChain: E143's chain read as ${show(chain)}, not ${show(SETTINGS_CHAIN_E143)}`);
  return chain ?? null;
}
// the exposure module's parameter init, the boot's next call after that chain (E143's 0x502d03a7 at 0x501e9067;
// docs/hle-gaps/4.3.md 4.3.76), read from the body's image by src/fw/facts.mjs exposureParams; null where it reads none
export function exposureParamsOf(rom) {
  const f = ruleOf(rom, 'exposureParams', () => exposureParams(rom));
  if (ON_LAB_MODEL && JSON.stringify(f) !== JSON.stringify(EXPOSURE_PARAMS_E143)) throw new MenuError(`exposureParams: E143's init read as ${show(f)}, not ${show(EXPOSURE_PARAMS_E143)}`);
  return f ?? null;
}
// the boot's firmware version step (S-FWVERSION, version_store below), read from the body's image by src/fw/facts.mjs
// versionStore; null where it reads none
export function versionStoreOf(rom) {
  const f = ruleOf(rom, 'versionStore', () => versionStore(rom));
  if (ON_LAB_MODEL && JSON.stringify(f) !== JSON.stringify(VERSION_STORE_E143)) throw new MenuError(`versionStore: E143's step read as ${show(f)}, not ${show(VERSION_STORE_E143)}`);
  return f ?? null;
}
export const API_SET = A(0x50AC4AFE), API_WRITE = A(0x50B4F28B);
const DESC_LOOKUP = A(0x503DA999), CUSTOM_LOOKUP = A(0x503C681F);
export const KEY_SELECTORS = new Map([[A(0x503C589B), 64], [A(0x503C58B9), 141]]);
const DIAL_INIT = A(0x5014B7C7), DIAL_TABLE_PTR = A(0xA32DAAB0), DIAL_BOARD = BOARD.core_byte;
// the dial-table select (src/fw/facts.mjs dialSelect, or dialStore for the forms it does not read; read when the
// dial init runs): E143's is DIAL_INIT itself, its pointer store 0x1a bytes in, board 0's id table 0x60223DBC
export const dialSelect = () => fact('dial', { select: 0x5014B7C7, select_end: 0x1A, table_ptr: 0xA32DAAB0, table0: 0x60223DBC });
export const DIAL_COUNTERS = A(0xA32DAAB4), SCPU = 0x98E00000;
// the SCPU's clock counter word (src/fw/board.mjs scpu.clock: E143's 0xe8, the E144 family's 0x98)
export const SCPU_CLOCK = SCPU + BOARD.scpu.clock[0];
export const K_CFLUSH = A(0x5004E68A), K_CFLUSH_RETURN = A(0x5004086A);
const K_CRT_134D = A(0x3FFE134D), CLOCK_START = A(0x5005A6CB), CLOCK_SET = 42;
// K-CRT-134D: the C-runtime window call K_CRT_134D, which the lab does not map, is `mov (SCPU_CLOCK),d0; retf`
// (docs/om1-cores-spec.md 8; the E144 family's window reads its own clock word, src/fw/board.mjs scpu): it reads
// the SCPU counter, and the hook reads the same word. E143 calls it once,
// to keep the counter at a start (return 0x5005a6d2, after its 7-byte call); a later body also reads it to count the
// time since that start (E137, docs/om1-settings-spec.md K-CRT-134D)
// SCPU_REQUEST: the firmware's SCPU request API, which posts each request to PER_SCPU (observed; src/lab/scpulink.mjs)
export const FLASH_SAVE = A(0x503EEE94);
const FLASH_SAVE_RETURN = A(0x503C5537);
export const SCPU_REQUEST = A(0x5005CD17);
// the requesters' waits for their completion flags, {flag id word -> the wait's return}: the backed-up word write
// (0xf5) and read (0xf6), the date set (0xf7) and get (0xf8); they run natively, observed as they return
const SCPU_WAITS = new Map([[A(0x6004315A), A(0x5005A7F9)], [A(0x6004315C), A(0x5005A85F)], [A(0x6004315E), A(0x5012C87D)], [A(0x60043160), A(0x5012C8D3)]]);
// whether the SCPU keeps the camera's backup words and clock, which the store init requests through SCPU_REQUEST
// (src/fw/facts.mjs scpuBackup, its request names; E143's do, D); the request API, its senders and PER_SCPU's
// completion call are E143's on E146, E147, E139 and E134, the bodies with them (X: their disassembly)
const SCPU_BACKUP = fact('scpu.backup', true);
// the readers of the replies (the backed-up word, the date), observed
const SCPU_REPLY_READERS = new Map([[A(0x5005A86C), [A(0xA32C6502), 4]], [A(0x5012C8E0), [A(0xA32D7290), 8]]]);
const STORE_PROP_SITES = [A(0x503D72C5), A(0x503D2551)];
export const REGISTRY_PRINTS = ['FlD.', 'BlD.', 'ElD.', 'MlD.'];
// S-NVRAM (env.nvram: a host that keeps the camera's non-volatile state between sessions; the players' default, a
// replay's from its log, src/lab/nvramdoc.mjs; nvramUnsupported below names the bodies it cannot run on). The stores'
// flash
// images: the registry bootstrap 0x50040aeb validates each store's mirror (format byte at +0, the u16 sum 0, 0x5003f7d4)
// and copies it into the store (print 'xlR.') or builds the store from its template ('xlD.'); the boot loads the
// mirrors from NAND before it (0x5000941f -> 0x5003e0a1), which the lab runs where it keeps the banks (E143, E146,
// E147: src/lab/nvareas.mjs) and otherwise fills the mirrors from the kept images. A save (0x5003f5dd) writes the
// store through 0x5003d9da(d0 size, d1 0x10100, a0 source, a1 mirror), or posts it to the flash task (0x5003d95c, the
// callback a stack argument, which the task calls with the write's result: 0x5003d8eb); 0x5003d9da programs the NAND
// (controller 0x98d01800) and reads the page back into the mirror (D). The write's op, the post (null: the build's save
// has no such branch), the save's cache-flush return (null: it flushes none), the mirrors with their sizes, the B
// store's format and words, the replace-info state 0x5003e4da leaves for a NAND whose page 0x4f8a0000 lists no replaced area (the
// pointer pair and the empty page it points to; none on a build without it) and whether the DB init saves restored
// stores too are read from each build (src/fw/facts.mjs nvramStores; null where the port does not place its functions)
const NV = fact('nvram', NVRAM_E143) ?? null;
const STORE_SAVE = A(0x5003F5DD), NAND_WRITE = A(0x5003D9DA), NAND_POST = NV?.post ?? null, STORE_SAVE_CFLUSH_RETURN = NV?.cflush_return ?? null;
const STORE_MIRRORS = NV?.mirrors ?? {}, REPLACE_INFO = NV?.replace_info ?? [];
// the DB init's save marks: E and M (the damage check in the save prints nothing once H-DAMAGEINIT has run,
// src/lab/nvstate.mjs)
const DB_PRINTS = ['ES.', 'MS.'];
// the SCPU words the camera keeps across power-off: the clock signature 0x00 (bits 7..2 = 42 once a clock set was
// verified, 0x5005a59e) and the B store (E143: 0x08..0x3c, 14 words; E118: 0x04..0x3c, 15 words)
export const B_WORDS = Array.from({ length: NV?.b.words ?? 0 }, (_, i) => NV.b.at + 4 * i), B_FORMAT = NV?.b.format ?? null;
const SCPU_BACKED = [0x00, ...B_WORDS];
// The B store has no NAND mirror: its 56 bytes (the registry bootstrap's `mov 56,d0` at 0x50040ba4) are the SCPU
// window's words 0x08..0x3c. The bootstrap's B load 0x5003f578 reads them (0x5003f918 -> 0x5004e4de, word i at
// 0x98e00008 + 4 i) into a buffer and checks them (0x5003f389 -> 0x5003f831): the first u16 equals the store's format
// byte (the template's halfword 0x60097964, 0x000a, which 0x50040b71 gives the store; 0x5003f353 takes its low byte)
// and the 28 u16 sum to 0; a valid image is copied into the store ('BlR.', 0x601151c4), any other is built from the
// template ('BlD.', 0x601151be; D). The save 0x5003f5a2 counts at +4 (0x5003f8a6), sets the check u16 at +2
// (0x5003f87c) and writes the words out (0x5003f930 -> 0x5004e4c9; D); the native power-off saves it (X: the words
// zero after the start, an image after the power lever's off), a menu close does not. The format is the body's own
// (B_FORMAT: 0x000a on most, E118's 0x0009, E129's 0x000c, E145's 0x000d)
export function backupImageValid(words, format) {
  if (words.length !== B_WORDS.length) return false;
  let sum = 0;
  for (const w of words) sum += (w & 0xFFFF) + (w >>> 16);
  return (words[0] & 0xFFFF) === (format & 0xFF) && (sum & 0xFFFF) === 0;
}
// The module queues of this body's API target table that E143's has no counterpart of, [[queue id, name]] (none on
// E143), whose tasks do not run in the lab: S-MODACK answers their requests (camapp.mjs module_queues) and their
// synchronous sends (_sync_send); what each asks and what goes unanswered without it: src/fw/facts.mjs moreModuleQueues
let more_queues = null;
export function more_module_queues(image) {
  return more_queues ??= ON_LAB_MODEL ? [] : moreModuleQueues(image, fact('api'), IMAGE_BASE);
}
// Why S-NVRAM cannot run on this model, or null: one of the functions the stores' facts are read at has no place in the
// build (src/fw/model.mjs A). The hosts keep no state there and say why (host/nvram.mjs, web/worker.mjs). Every ported
// body has them all (docs/model-survey.md finding 173)
export function nvramUnsupported() {
  const missing = [['the registry bootstrap', REGISTRY_INIT], ['the store save', STORE_SAVE], ['the NAND write', NAND_WRITE], ['the DB init', SETTINGS_DB_INIT]]
    .filter(([, a]) => isUnmapped(a)).map(([what]) => what);
  if (missing.length) return `S-NVRAM's sites are not placed in ${MODEL_INFO.name}'s build (${missing.join(', ')})`;
  return NV === null ? `S-NVRAM: the settings stores' form is not read in ${MODEL_INFO.name}'s build (src/fw/facts.mjs nvramStores)` : null;
}
// a kept document as a session's record keeps it: without the passwords store E is known to hold (nvmask.mjs)
export function nvramMasked(rom, doc) {
  const f = doc?.areas ? flashStoresOf(rom, NAND_WRITE, K_CFLUSH) : null;
  return maskDocument(doc, rom, REGISTRY_INIT, f ? f.table.slice(0, 2).map((e) => e.nand) : []);
}
// the SCPU's date requests (Sctime, through 0x5005cd17): 0x01 sets it (0x5012c7d9), 0x81 gets it (0x5012c88d), in
// 9 bytes {u16 year, month, day, hour, minute, second, u16 status} (D); the sub-CPU's RTC keeps it (src/lab/scpudev.mjs
// ScpuMemory), in S-NVRAM's file when there is one
const PANEL_FLAG = A(0x60043188);                                   // the panel driver's serial completion flag id (E143's EVF panel; S-PANELDONE)
// uITRON event-flag wait modes (OlyEvWt's a1, low byte; D: wai_flg / twai_flg, as in mdet.mjs and scenarios/kernel.mjs)
export const TWF_ANDW = 0, TWF_ORW = 1;
// Whether a uITRON event-flag wait (waiptn, wfmode) is already satisfied by flgptn and returns without blocking.
// A zero wait pattern or an unknown wait mode is never satisfied (wai_flg returns E_PAR).
export function flagSatisfied(flgptn, waiptn, wfmode) {
  const cur = flgptn >>> 0, want = waiptn >>> 0;
  if (want === 0) return false;
  if (wfmode === TWF_ORW) return ((cur & want) >>> 0) !== 0;
  if (wfmode === TWF_ANDW) return ((cur & want) >>> 0) === want;
  return false;
}
// Read an event flag's current flgptn from the native kernel's FLGCB table (kcb[212][idx - 1] + 20, allocated when
// u16 at +0 is non-zero; kcb[60] + 10 holds the CPU's flag-id bound; D: wai_flg). Returns null when the native kernel
// is absent, the flag belongs to another CPU, the id is out of range, or the slot is unallocated.
export const KCB_LIMITS = 60, KCB_FLGCB = 212, FLG_LIMIT_OFF = 10, FLGCB_PTN = 20;
export function readFlagPattern(nk, sim, flgid) {
  const flgcb = flagControlBlock(nk, sim, flgid);
  return flgcb === null ? null : sim.u32(flgcb + FLGCB_PTN);
}
// The flag's FLGCB address in the native kernel's table, or null as readFlagPattern
export function flagControlBlock(nk, sim, flgid) {
  if (!nk || !sim || typeof nk.kcb !== 'function') return null;
  const id = flgid & 0xFFFF;
  const cpu = (id >> 12) & 7, idx = id & 0xFFF;
  if (cpu !== nk.cpu || idx < 1) return null;
  const limits = nk.kcb(KCB_LIMITS);
  if (!limits) return null;
  const lim = sim.read(limits + FLG_LIMIT_OFF, 2);
  if (idx > (lim[0] | lim[1] << 8)) return null;
  const table = nk.kcb(KCB_FLGCB);
  if (!table) return null;
  const flgcb = sim.u32(table + 4 * (idx - 1));
  if (!flgcb) return null;
  const hdr = sim.read(flgcb, 2);
  if ((hdr[0] | hdr[1] << 8) === 0) return null;
  return flgcb;
}
const NATIVE_HOOK_LIMIT = 2000000;
// the static constructor tables the lab runs after the memory managers' (src/lab/osd.mjs mm_ctors), as [table, count]
// (src/fw/facts.mjs ctorTables): the modules' tables after the first and before the last, E143's modules 6 and 7 (the
// last, E143's module 8, the lab's start does not load). The counts are the loader's: E143 48 and 64, E122 39 and 63,
// E146 49 and 69, E144 47 and 69 (X; before 2026-10-30 the lab ran E143's counts on every build, which called past
// the end of shorter tables and left the rest of longer ones unrun)
export const CTOR_TABLES = fact('ctors', CTORS_E143).slice(1, -1);
if (ON_LAB_MODEL && CTOR_TABLES.map(([t]) => t).join() !== [A(0x60EF9AD0), A(0x615C71D4)].join()) throw new Error('CTOR_TABLES: not E143\'s tables of modules 6 and 7');
export const RPC_ENTRIES = [[A(0x50AF8487), A(0x50AF848C)], [A(0x50AC7347), A(0x50AC734C)]];
// The two GUI calls S-RPC's log names as a request's origin (`origin`), each [call, its length]: the return address is
// the call's end (`call (a1)`, 2 bytes, 0x5120cc9a; `call d32`, 7, 0x512504f8; D, the same forms wherever the call has
// a place), not a port of its own: the port places 0x5120cc9a off the call on E130, E133, E140 and E142. The return
// address is also where the firmware goes round the finder-style call: `beq` at 0x5120cc67 (the halfword at (112,sp) is
// 1) and `bne` at 0x5120cc79 (0x510e1ba1 answers other than 0) jump to 0x5120cc9a itself (D; the same two on E146,
// E147, E144 and E148), the first at the Lens Info Settings screen's open (X); no branch reaches 0x512504f8 (D). So a
// mark carries its call's sp, and the return takes only the mark its own call left (_pop_marker)
export const RPC_ORIGINS = [['finder-style', [A(0x5120CC98), 2]], ['background-jpeg', [A(0x512504F1), 7]]];
const RES_BITMAPS_CALLERS = [A(0x51251C22), A(0x51251C53)];   // the bitmaps record's loads (E143 record 37)

// S-SASIC (_sync_send): the slave ASIC's queue and the task that reads it, by their names in the object-name table
// (E134: queue 221, task 145, entry 0x5003994a, which the boot starts at 0x500218aa and logs as "SASIC"; D,
// docs/hle-gaps/4.8.md 4.8.29), and a task's dormant state (kernel.mjs TTS)
export const SASIC_SLAVE_NAMES = ['SASIC_SLAVE', 'SYS_SASIC_SLAVE'];
const TTS_DMT = 0x10;
const RT = IMAGE_BASE;
const u16i = (img, a) => img[a - RT] | img[a - RT + 1] << 8;
// The last index sendEvent takes from the event map EV_MAP, read from its own bound: `cmp imm16,d0; ble` over a return,
// then `cmp 1,d0; bge` over another (fa c8 lo hi, c3 05 df f0, a byte, a0 01 c2) before the lookup. E143 334, after
// 0x5115b2a5; the other bodies' maps are shorter or longer (209 on E120 to 344 on E147 and E148; found once on each of
// the 19, X), and what follows a map is other data, so nothing may be looked up past it.
const EVENT_BOUND = [0xfa, 0xc8, null, null, 0xc3, 0x05, 0xdf, 0xf0, null, 0xa0, 0x01, 0xc2], EVENT_BOUND_SPAN = 0x60;
const eventMapLasts = new WeakMap();
export function eventMapLast(image) {
  let last = eventMapLasts.get(image);
  if (last !== undefined) return last;
  const at = runtime(SEND_EVENT) - RT, found = [];
  for (let o = at; o < at + EVENT_BOUND_SPAN; o++) if (EVENT_BOUND.every((b, k) => b === null || image[o + k] === b)) found.push(o);
  if (found.length !== 1) throw new MenuError(`sendEvent ${h8(SEND_EVENT)}: ${found.length} bounds of its event map in its first ${EVENT_BOUND_SPAN} bytes, want one`);
  last = image[found[0] + 2] | image[found[0] + 3] << 8;
  eventMapLasts.set(image, last);
  return last;
}
const u32i = (img, a) => { const o = a - RT; return (img[o] | img[o + 1] << 8 | img[o + 2] << 16 | img[o + 3] << 24) >>> 0; };
const latin1 = (b) => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; };
const cstrBytes = (b) => { const z = b.indexOf(0); return z < 0 ? b : b.subarray(0, z); };
export const s16 = (v) => { v &= 0xFFFF; return v & 0x8000 ? v - 0x10000 : v; };

// Whether the menus are the ListMenu framework whose tab and page tables menudata.mjs decodes (src/fw/facts.mjs
// listMenu; E143: its tab menu's class strings, 0x68 bytes past the tab table, D). A build on the older Menu_Viewer /
// Cursor_2CNL framework has no such tables: no tab entries to persist, no experiment inputs.
const LIST_MENU = fact('menu.list_menu', true);
// [tab, page]: the store ids of the tab and page the ListMenu open starts at, which the experiment inputs set
// (src/fw/facts.mjs menuMemory; E143's 1881 and 1882, D); null without ListMenu (not identified there)
export const MENU_MEMORY = LIST_MENU ? [fact('menu.tab_memory', 1881), fact('menu.page_memory', 1882)] : null;
// the ids S-PERSIST takes besides the tab entries' cursor memories: the language and the menu memory
const PERSIST_FIXED = [T.LANG_SETTING, ...(MENU_MEMORY ?? [])];
// S-PERSIST's listed ids: PERSIST_FIXED and every tab entry's cursor-memory list.
export function persist_ids(img) {
  const out = new Set(PERSIST_FIXED);
  if (!LIST_MENU) return out;
  for (const t of M.tabs(img)) for (const sid of t.aux) out.add(sid);
  return out;
}
const NAMES = new WeakMap();
// GUI state number (parent << 8 | child) -> 'PARENT/CHILD', from the firmware's name tables: the state table's first
// stateParents() rows (before 2026-11-02 E143's 12 on every body, which left E142's and E145's SS_MENU unnamed).
export function state_names(image) {
  let out = NAMES.get(image);
  if (out) return out;
  const cstr = (a) => { const o = a - RT; return latin1(image.subarray(o, image.indexOf(0, o))); };
  out = new Map();
  for (let i = 0, n = stateParents(); i < n; i++) {
    const a = STATE_TABLE + 12 * i;
    const parent = u16i(image, a), name = u32i(image, a + 4), sub = u32i(image, a + 8);
    for (let j = 0; u16i(image, sub + 8 * j) !== 0xFFFF; j++) {
      out.set((parent << 8 | u16i(image, sub + 8 * j)) >>> 0, cstr(name) + '/' + cstr(u32i(image, sub + 8 * j + 4)));
    }
  }
  NAMES.set(image, out);
  return out;
}
// Experiment inputs: the tab and page memories (MENU_MEMORY) and the page's cursor memory unless cursor is 0. [page
// id, cursor id, Map].
export function inputs_for(img, tab, page, cursor) {
  if (!LIST_MENU) return [null, null, new Map()];
  const [pageId, cursorId] = M.page_of(img, tab, page);
  const inputs = new Map([[MENU_MEMORY[0], tab], [MENU_MEMORY[1], page]]);
  if (cursor) inputs.set(cursorId, cursor);
  return [pageId, cursorId, inputs];
}

export class MenuError extends FirmwareError {}

// GUI task on K-native + display stack. Construct, then bring_up(device). opts: lang, inputs (Map), seed (Map),
// key_mode, store, store_first, evf_layout, time.
export class MenuLab extends T.TextDisplayLab {
  static INSN_LIMIT = 200000000;
  static own_kernel = true;
  constructor(env, opts = {}) {
    super(env, { ...opts, kernel: 'native' });
  }
  preinit(opts) {
    const store = opts.store ?? 'native';
    if (store !== 'native' && store !== 'empty') throw new ValueError(`store ${show(store)}: native or empty`);
    if (opts.store_first && store !== 'native') throw new ValueError('store_first needs the native store');
    this.store = store;
    this.store_first = !!opts.store_first;
    this.evf_layout = !!opts.evf_layout;
    this.mutant = null;                              // a play session's mutant (PlaySession.lab_created)
    this.b2_options = {};
    this.takeover_log = null;
    this.inputs = new Map(opts.inputs ?? []);
    this.seed = new Map(opts.seed ?? []);
    this.lv_state = null;                            // H-LVSTATE: [id, value] (a play session's lab_created, src/lab/play.mjs MODE_LV_STATE)
    this.lv_state_written = null;
    this.prop_sites = [...PROP_GUI_SITES, ...(store === 'native' ? STORE_PROP_SITES : []), ...(MODEL_INFO.prop_sites ?? [])];
    this.store_log = { phases: [], persist: [], scpu_waits: [], scpu_requests: [], scpu_replies: [], scpu_frames: [], cflush: new Map(), crange: new Map(), crt134d: [], flash_save: [], dropped_saves: [], dial: null };
    this.mod_flushes = [];              // H-MODCODE: the run-time return addresses of cache flushes a modification's loaded code called
    this.patch_flushes = [];            // H-PATCHFLUSH: the return addresses (disassembly notation) of a patch's own cache flushes
    this.key_mode_wanted = opts.key_mode ?? 'refuse';
    this.settings_log = [];
    this.language_changes = [];
    this.gui_log = [];
    this.rpc_log = [];
    this.events = [];
    this.draw_log = [];
    this.exec_history = [];
    this.exec_lost = 0;
    this.key_hits = 0;
    this.markers = [];
    this.display_runs = 0;
    this.route_log = new Tally();
    this.native_calls = [];
    this.ctor_results = [];
    this.dropped_sends = [];
    this.modack_sends = [];             // S-MODACK's synchronous sends to more_module_queues' (_sync_send)
    this.sasic_sends = [];              // S-SASIC's synchronous sends to the slave ASIC's queue (_sync_send)
    this.power_started = null;          // power_start
    this.gui_sleep_ms = 0;              // H-GUISLEEP (gui_sleep)
    this.gui_props = new Tally();
    this.value_sites = new Map();
    this.phase = 'init';
    this.stub_hits = new Tally();
    this.persist_ids = persist_ids(new M.Image(this.image));
    this.event_slot = eventSlot(this.image, SET_EVENT);   // GESetEvent's event: 28 above its sp, E148 32 (D)
    super.preinit({ ...opts, kernel: 'native' });
  }
  // ---- hook helpers
  on_stub(name) {
    super.on_stub(name);
    if (name.startsWith('obs-')) return;
    if (this.hit_texts?.phase !== this.phase) this.hit_texts = { phase: this.phase, gui: new Map(), display: new Map() };
    const run = this.in_display_run() ? 'display' : 'gui', key = [this.phase, name, run], texts = this.hit_texts[run];
    let text = texts.get(name);
    if (text === undefined) texts.set(name, text = JSON.stringify(key));
    this.stub_hits.add(key, 1, text);
  }
  // Let the hooked instruction at r.pc run natively once (a step ignores breakpoints).
  passthrough(r) { this.sim.run([], true); }
  // fn(lab, r) and then the instruction at r.pc natively. An obs- name (the lab's observers, which on_stub leaves out of
  // stub_hits: fn only reads and records) makes it a pass-through hook (src/lab/hle.mjs hook); an S-/H- one does not,
  // since fn feeds a stand-in there (S-ACCSAMPLE and S-TPINTWAIT write memory first)
  observe(address, fn, name, pass = name.startsWith('obs-')) { this.hook(address, (hle, r) => { fn(this, r); this.passthrough(r); }, name, pass); }
  // observe() where a hook may be already: the hook there runs after fn, under its own name
  observe_too(address, fn, name) {
    const prev = this.hooks.get(runtime(address));
    if (!prev) return this.observe(address, fn, name);
    this.hook(address, (hle, r) => { fn(this, r); prev[0](hle, r); }, prev[1], prev[2]);
  }
  stack_args(r, n) {
    const call = this.sim.read(r.mdr - 7, 7);
    if (call[0] !== 0xDD && call[2] !== 0xCD) throw new MenuError(`stack arguments at ${where(r.pc)}: not reached by CALL (mdr ${where(r.mdr)})`);
    return unpack(`<${n}I`, this.sim.read(r.sp + call[6] + 4, 4 * n));
  }
  // ---- bring-up, step 1 (inside OsdLab's init): K-native
  native_init() {
    this.state_names = state_names(this.image);
    resetWatch(this);
    if (this.sim.env.cpuFaults === 'report') this.fault_report = (r) => nmiReport(this, r);
    if (this.sim.m.cores) this.sim.m.cores.faultText = (...x) => coreFaultText(this, ...x);
    this.nk = new K.NativeKernel(this);
    this.nk.boot();
    this.kernel.go_native(this.nk.intc);
    this.lt = new K.LabTask(this.nk, LAB_PRI, null, 0x60000, [GUI_TASK, GENIFA_TIMER_TASK, EMPTY_TASK, EYEFI_TASK, ...(D.HAS_CHANGE ? [CHANGE_TASK] : []),
      ...(D.CHANGE_ENTRY !== null ? [D.CHANGE_ENTRY] : [])]);
    this.lt.start();
    this.lt.make_settle_sem();
    R.load(this.sim, this.block);
    this.hook(T.SETTINGS_READ, (h, r) => this._s_set(h, r), this.store === 'empty' ? 'S-STORE' : 'obs-setting');
    this.hook(T.RES_GET, (h, r) => this._s_res(h, r), 'S-RES');
    this.hook(T.GPIFONT_LOG, (h, r) => this._s_log(h, r), 'S-LOG');
    GUI_GUARDS.forEach(([base, height], slot) => this.engine.set_guard(slot, base, STRIDE, height));
    this.engine.set_key_mode(this.key_mode_wanted);
    for (const [callsEntry, callEntry] of RPC_ENTRIES) {
      this.hook(callEntry, (h, r) => this._s_rpc(h, r), 'S-RPC');
      this.hook(callsEntry, (h, r) => this._s_rpc(h, r), 'S-RPC');
    }
    this.install_observers();
    this.records = [];
    for (let i = 0; i < NRECORDS; i++) this.records.push(this.sim.u32(REGISTRY + 8 * i));
    this.records.push(KIND3_RECORD);
    this.surfaces = [];
  }
  // ---- RTOS routing on K-native
  // (with K-DISPTASK, src/lab/disptask.mjs, the DISPLAY task's own running is one too)
  in_display_run() { return (this.depth ?? 0) > 0 || this.display_runs > 0 || !!this.display_task?.running(); }
  // S-LABSLEEP's display-run case (OlyTaSS on the lab clock) holds for the run's own task only: a native task that
  // preempts it (an interrupt's dispatch inside the run, which --irq any allows anywhere) sleeps natively. On the lab
  // clock such a task never blocks: E143's PER_SLOPE (task 78, OlyTaSS(20) in a loop), dispatched inside the HDMI
  // open's run, looped 40,000 times while the interrupts' handlers filled the handler-proc queue (0x50053505, 32
  // entries); its full path (0x50053600) returns with ssc lock 0x15 still taken, and the next post spun on it (fault 7)
  // While the DISPLAY task sleeps in the kernel (K-CHGTASK, src/lab/disptask.mjs) whatever runs is another task, also in
  // the lab's own OPEN, a display run: PER_SLOPE's loop, on the lab clock there, kept the CHANGE task from running (X)
  // So too in a call of the lab task's own outside a display run, although step() counts every step as one: a task whose
  // sleep ends inside the call sleeps natively again. On the lab clock it never blocked, and the tasks below it waited
  // for good: E143's 59 and 121 (OlyTaSS(100) and (80) in a loop), awake in the 2 ms of the power manager's later init
  // (H-PWRLATER), kept PER_SCPU from its transfer until its timer ran out and it asked for a reset (X, with nand_ctl
  // native and the audio off; whether a sleep ends there is the start's timing alone). DISPLAY's and CHANGE's own sleeps
  // stay as K-CHGTASK has them, and those of the CHANGE task a body's EVF creates at its first open (display.mjs
  // CHANGE_ENTRY): DISPLAY waits for it in the lab's OPEN, where no lab time runs, and natively asleep it left every
  // task blocked (E144 at a start on the EVF, X). Without K-DISPTASK a step may itself be the display's run (the lab's
  // OPEN), as before
  preempts_lab_call() {
    return !!this.display_task && (this.call_depth ?? 0) > 0 && !this.lt.settling && this.lt.time_mode && (this.depth ?? 0) === 0
      && !this.display_task.running() && !this.change_task?.running() && !this.created_change_runs() && this.lt.current() !== this.lt.tcb(this.lt.tid);
  }
  created_change_runs() { return D.CHANGE_ENTRY !== null && this.nk.running_entry() === D.CHANGE_ENTRY; }
  sleeps_on_lab_clock() {
    if (this.display_task?.sleeping() || this.preempts_lab_call()) return false;
    if (this.lab_task_call() || this.display_runs > 0 || this.display_task?.running()) return true;
    return (this.depth ?? 0) > 0 && (this.run_task == null || this.lt.current() === this.run_task);
  }
  // S-LABSLEEP: the lab task runs a harness call of its own (not a settle, where it waits for the firmware's tasks):
  // a sleep there (OlyTaSS) is the lab clock's, as in a display run. Natively the lab task would wait for kernel ticks
  // that no lab time brings inside the call, and the idle would find every task blocked (E145's HighLevel create
  // reaches the measurement on the block src/fw/board.mjs stub_pages names through API 0xa0004, which sleeps 1 to
  // 50 ms between its register writes, X; the addresses are in docs/model-survey.md)
  lab_task_call() { return (this.call_depth ?? 0) > 0 && !this.lt.settling && this.lt.current() === this.lt.tcb(this.lt.tid); }
  route_rtos() {
    const vsync = new Set([...D.VSYNC_FLAG_IDS, ...D.VSYNC_ALIAS_IDS].map((a) => { const b = this.sim.read(a, 2); return b[0] | b[1] << 8; }));
    const change = D.HAS_CHANGE ? this._queue(D.CHANGE_QUEUE) : null;
    const panel = this._queue(PANEL_FLAG);
    this.panel_answered = 0;                       // S-PANELDONE: the waits answered so far (the player lists it once one was)
    // S-FRAMEWAIT's flag (src/fw/facts.mjs frameWait, the word the device open waits on per frame); E143's null: the
    // lab leaves its open's wait native, as before (its start does not reach it, X); null too on a build with no such
    // wait (E120, X; fact() gives a read null as undefined, hence the ?? null)
    // the display waits' stand-ins, on a board that takes them (src/fw/board.mjs display_wait_stand_ins)
    const standIns = BOARD.display_wait_stand_ins;
    const frameWord = standIns ? fact('display.frame_wait', null) ?? null : null, frameFlag = frameWord === null ? null : this._queue(frameWord);
    this.vsync_ids = vsync;
    const scoped = (name, stub, useStub) => {
      const ours = [name, 'stand-in'], native = [name, 'native'], oursText = JSON.stringify(ours), nativeText = JSON.stringify(native);
      return (hle, r) => {
        if (useStub(r)) { this.route_log.add(ours, 1, oursText); return stub(hle, r); }
        this.route_log.add(native, 1, nativeText);
        this.passthrough(r);
      };
    };
    for (const [address, name] of RTOS) {
      if (name === 'OlyEvWt') this.wrap(address, (stub) => {
        const inner = scoped(name, stub, (r) => vsync.has(r.d0 & 0xFFFF));
        // S-PANELDONE (with S-MODACK, camapp.mjs): the wait for the EVF panel command's completion (flag id at
        // PANEL_FLAG; DISPLAY cmd 7's 0x501c64b9 on the EVF, after the request 0x50047313), made by a display run nested
        // in another harness call, is answered at once: S-MODACK answers module requests only after the step, and
        // natively the wait would dispatch away from the outer call, which then returns into a trampoline no loop is
        // watching (E143's EVF playback, X). A display run of its own waits natively, as before, except on a board with
        // the display waits' stand-ins (BOARD.display_wait_stand_ins): there every display run's wait for the flag is
        // answered at once, because the lab models no serial channel. The flag is the one the panel driver's serial
        // transfers complete with, and natively only the channel's completion interrupt sets it after a send (the
        // TG-5 bodies' TFT open: their panel driver sends its command list over a serial channel and waits for the
        // flag its completion callback sets, D; the port's place of PANEL_FLAG there is that flag, X; the addresses
        // are in docs/model-survey.md). Their wait for the channel's grant, on the same flag, which the request's own
        // callback sets before the request returns (D), is answered too
        return (hle, r) => {
          // K-DISPVSYNC (src/lab/disptask.mjs): the DISPLAY and the CHANGE task's own vsync waits block in the kernel
          if (vsync.has(r.d0 & 0xFFFF) && (this.display_task?.vsync_wait(r) || this.change_task?.vsync_wait(r))) { this.route_log.add([name, 'K-DISPVSYNC']); return; }
          // S-FRAMEWAIT (a later model): the display code's wait for frames through a flag its VSC frame callback sets
          // (E144: the callback 0x5018220c, registered by 0x50185044, sets 0x600416ac; the open waits at 0x50181d17):
          // the lab clock runs to the channel's next frame boundary and the wait runs natively, so the frame IRQ's
          // native ISR sets the flag. The callback is registered on the channel of the device opened (D), which the
          // lab knows where the TFT and the EVF share one (VSC kind 2, D.DEVICE); elsewhere it refuses
          if ((r.d0 & 0xFFFF) === frameFlag && this.in_display_run()) {
            const c = D.DEVICE.tft.channel, from = `OlyEvWt 0x${frameFlag.toString(16)} from ${where(r.mdr)}`;
            if (D.DEVICE.evf.channel !== c) throw new FirmwareError(`S-FRAMEWAIT ${from}: the TFT and the EVF are on two VSC channels, and the device opened is not known`);
            this.route_log.add([name, 'S-FRAMEWAIT']);
            this.run_to_frame(c, `S-FRAMEWAIT ${from}`);
            inner(hle, r);
            return;
          }
          if ((r.d0 & 0xFFFF) === panel && this.in_display_run() && (standIns || (this.panel_done && this.call_depth >= 2))) {
            const cur = readFlagPattern(this.nk, this.sim, panel);
            if (cur !== null && flagSatisfied(cur, r.d1 >>> 0, r.a1 & 0xFF)) {
              inner(hle, r);
              return;
            }
            this.route_log.add([name, 'S-PANELDONE']);
            this.panel_answered += 1;
            if (r.a0) this.sim.write(r.a0, pack('<I', r.d1 >>> 0));
            hle.finish(r, { d0: 0 });
            return;
          }
          // S-IRQFIRST: a wait in a display run takes the interrupts the lab's devices present before it runs natively.
          // The lab accepts a native interrupt at every instruction boundary PSW allows (since 2026-12-02; until then only
          // at the idle point) but not in the harness's stub code (H-IRQSTUB), and inside a display run the harness still
          // delivers what the camera takes when presented: a device modelled as done at once (the VSC serial engine,
          // src/dev/vsc.mjs) presents its
          // completion before the wait for the flag its ISR sets, so on the camera the flag is set first (I). Natively
          // the wait would dispatch to a ready task first (E142's DISPLAY cmd 26 waits for the serial engine's flag,
          // which the VSC ISR's INTST1 bit-15 branch sets, D; the application task the sender had made ready then read
          // its reply inside the display run, X; the addresses are in docs/model-survey.md)
          if (this.in_display_run() && this.pending_irq()) {
            this.route_log.add([name, 'S-IRQFIRST']);
            const saved = { ...r };
            this.kernel.deliver();
            this.sim.put_registers(saved);
            r = saved;
          }
          inner(hle, r);
        };
      }, name + '(scoped)');
      else if (name === 'OlyEvSt' || name === 'iOlyEvSt') this.wrap(address, (stub) => {
        const inner = scoped(name, stub, (r) => vsync.has(r.d0 & 0xFFFF));
        // K-DISPVSYNC: a set of the flag either task waits on in the kernel is the host flags' and the kernel's
        return (hle, r) => { if (!(vsync.has(r.d0 & 0xFFFF) && (this.display_task?.vsync_set(name, r) || this.change_task?.vsync_set(name, r)))) inner(hle, r); };
      }, name + '(scoped)');
      else if (EV_WRAPPERS.has(name)) this.wrap(address, (stub) => scoped(name, stub, (r) => vsync.has(r.d0 & 0xFFFF)), name + '(scoped)');
      else if (name === 'OlyQeWr') this.wrap(address, (stub) => scoped(name, stub, (r) => (r.d0 & 0xFFFF) === change), name + '(scoped)');
      else if (name === 'OlyTaSS') this.wrap(address, (stub) => scoped(name, stub, (r) => !this.display_task?.sleeps_natively(r) && this.sleeps_on_lab_clock()), name + '(scoped)');
      // K-CHGTASK (src/lab/disptask.mjs): the CHANGE task's receive
      else if (name === 'OlyQeRd' && this.change_task) this.observe(address, (lab, r) => { lab.change_task.receive(r); lab._native_call(name, r); }, name + '(native)', true);
      else this.observe(address, (lab, r) => lab._native_call(name, r), name + '(native)', true);
    }
    // S-TPINTWAIT (the touch driver of the E118 and E144 families, src/fw/facts.mjs touchIntWait): the touch panel
    // controller's INT, a GIO pin (E120's 30, E144's 120), which the lab does not model (no GIO interrupt on those
    // boards). The driver waits for it in 2 ms sleeps until a word is 1, which the pin's callback stores while the
    // driver waits, with a timeout on the us clock; the device open's command list ends in such a wait (150 ms; the
    // EVF's open waits 40 ms more), and the touch task's power-up commands wait 40 or 100 ms. Without the INT every wait
    // runs to its timeout: 150 ms of lab time since the us clock runs on lab time from the reset (A-USLAB; E120's TFT
    // open 0.34 s instead of 0.19 s, the E144 family's start 150 ms longer on the TFT and 190 ms on the EVF, X), 300 s
    // while it counted CPU reads before the play bring-up (H-USCOUNT). At the wait's poll the lab stores 1 in the word as
    // the callback would: the INT comes within the wait's first sleep (I: how long the controller takes is ?). E118's
    // waits are inline in its touch task's power-up command list, each polling the word through one getter (2, 10 or
    // 50 ms sleeps): there the poll is the getter (docs/model-survey.md finding 86)
    const tpInt = fact('touch_int', null) ?? null;                // (fact() gives a read null as undefined)
    this.tp_ints = 0;
    if (tpInt !== null) this.observe(tpInt.poll, (lab) => {
      if (lab.sim.u32(tpInt.word) === 1) return;
      lab.sim.write(tpInt.word, pack('<I', 1));
      lab.tp_ints += 1;
      lab.route_log.add(['touch INT wait', 'S-TPINTWAIT']);
    }, 'S-TPINTWAIT');
    // S-TIMERSLEEP (a later model): the display code's sleep on the software timer (src/fw/facts.mjs timerSleep), d0
    // ms (I) on a one-shot timer slot whose callback sets the flag it then waits for without timeout. Outside time
    // mode the lab's software timer does not run (H-TIMER leaves its tick's hardware unprogrammed; E134's TFT open
    // blocked in it, X), so in a display run, called with no callback (a0 null), it is OlyTaSS's stand-in: the lab
    // clock moves d0 ms and it returns 0; otherwise it runs natively. None on a board without the stand-ins
    const timerSleep = standIns ? fact('display.timer_sleep', null) : null;
    if (timerSleep !== null) this.hook(timerSleep, (hle, r) => {
      if (r.a0 !== 0 || !this.in_display_run()) { this.passthrough(r); return; }
      this.route_log.add(['timer sleep', 'S-TIMERSLEEP']);
      this._sleep(hle, { ...r, d0: r.d0 & 0xFFFF }, 'S-TIMERSLEEP');
    }, 'S-TIMERSLEEP');
    this.wrap(D.GET_TID, (tidStub) => scoped('get_tid', tidStub, () => this.in_display_run()), 'get_tid(scoped)');
    const orig = this.kernel.deliver;
    this.kernel.deliver = (bound = 8) => K.in_interrupt(this.lt, () => orig(bound));
    this._deliver_raw = orig;
  }
  _native_call(name, r) {
    this.route_log.add([name, 'native']);
    this.native_calls.push([name, r.d0 & 0xFFFF, where(r.mdr)]);
  }
  step(name, action, allow_errors = [], allow_errlog = []) {
    this.display_runs += 1;
    try { return super.step(name, action, allow_errors, allow_errlog); } finally { this.display_runs -= 1; }
  }
  pending_irq() { return this.kernel.sources.some(([, check]) => check()); }
  // kernel.mjs's settle with this session's interrupt sources; the GUI must not be left mid-paint.
  settle(label) {
    try { return this.lt.settle(this._deliver_raw, () => this.pending_irq()); } catch (e) {
      if (e instanceof FirmwareError) e.addNote(`during ${label}; GUI state ${this.state_name(this.state())}; tasks ${show(this.task_states())}`);
      throw e;
    }
  }
  // Time mode: lab time runs ms milliseconds forward with the lab task waiting (ELAPSE); returns the idle log.
  elapse(ms, label = 'elapse', limit = 2000000) {
    if (!this.time_mode) throw new MenuError('elapse needs time mode (a MenuLab with time: true)');
    const target = this.lab_time() + Math.trunc(ms * 1000000);
    try { return this.lt.elapse_until(target, () => this.lab_time(), (x) => this.run_to_event(x), limit); } catch (e) {
      if (e instanceof FirmwareError) e.addNote(`during ${label}; GUI state ${this.state_name(this.state())}; tasks ${show(this.task_states())}`);
      throw e;
    }
  }
  task_states() {
    const out = new Map();
    for (const [tid, [entry, state]] of this.nk.tasks()) if (state !== 'DMT' && entry !== null) out.set(tid, `${h8(entry)} ${state}`);
    return out;
  }
  // ---- bring-up, step 2
  kernel_display(device = 'tft', ctors = true, before_open = null) {
    this.route_rtos();
    if (ctors) { if (this.native_loader) this.native_loader(); else this.run_static_ctors(); }   // (src/lab/loader.mjs)
    if (D.HAS_CHANGE) {
      this.hooks.delete(runtime(D.CHANGE_WAIT_POLL));
      refuseUnmapped(CHANGE_TASK, 'CHANGE task');
      const ids = [];
      for (const [t, [e]] of this.nk.tasks()) if (e === CHANGE_TASK) ids.push(t);
      if (ids.length !== 1) throw new MenuError(`CHANGE task: static tasks with entry ${h8(CHANGE_TASK)}: ${show(ids)}`);
      this.change_tid = ids[0];
      this.change_task?.begin(this.change_tid);
      const [rc] = this.nk.svc('act_tsk', { d0: this.change_tid });
      if (rc !== K.E_OK || this.nk.state(this.change_tid) !== 4 || this.nk.timed_waiters().length) {
        throw new MenuError(`act_tsk(CHANGE task ${this.change_tid}) = ${rc}, state ${show(this.task_states())}`);
      }
      this.change_task?.check_started();
    }
    this.start();
    if (before_open) before_open();
    this.open(device);
  }
  bring_up(device = 'tft') {
    if (this.evf_layout && device !== 'evf') throw new ValueError('evf_layout: the EVF layout inputs apply to the EVF only');
    this.phase = 'display';
    if (this.store_first) {
      this.kernel_display(device, true, () => { this.store_init(); this.phase = 'display'; });
    } else {
      this.kernel_display(device);
      if (this.store === 'native') this.store_init();
    }
    if (this.store === 'native') { this.persist_inputs(); this.dial_init(); }
    this.phase = 'bring-up';
    if (this.gui_by_app) {                         // H-GUIBYAPP: the application creates the GUI (gui_adopt after it)
      this.records = []; this.surfaces = []; this.gui_tid = null; this.timer_tid = null;
      this.init_log = [...this.exec_history]; this.init_commands = this.init_log.length + this.exec_lost;
      this.init_loaded = []; this.bringup_prints = []; this.init_prints_seen = [];
      return [];
    }
    this.power_start();                              // H-DPCINIT, S-SIOIIC, H-PWRTASK where the body has the power task
    const out = this.alloc(new Uint8Array(16), 4);
    const prints0 = this.kernel.events.filter((e) => e[0] === 'print').length;
    this.call(GUI_CREATOR, { a0: out }, null, null, 200000);
    this.creator_out = [this.sim.u32(out), this.sim.u32(out + 4)];
    this.bringup_settle = this.settle('GUI bring-up');
    this.gui_sleep();                                // H-GUISLEEP
    this.harvest();
    this.harvest_gui_records();
    const bitmaps = R.layout(this.block).images[1];
    this.init_loaded = this.loaded.filter((x) => !(x[0] === bitmaps && x[1] === 1));
    this.init_log = [...this.exec_history];
    this.init_commands = this.init_log.length + this.exec_lost;
    const problems = this.check_init();
    const tasks = this.nk.tasks();
    const gui = [], timer = [];
    for (const [t, [e]] of tasks) { if (e === GUI_TASK) gui.push(t); if (e === GENIFA_TIMER_TASK) timer.push(t); }
    // The tasks started: each of the lab's own once (wantStarted), and besides them only once each a task the lab task
    // lets the kernel start without being the lab's (K.LabTask: the model's extra_tasks, src/fw/models.mjs, which the
    // display task init starts on E146, E147 and the E118 family, E125's battery manager thread; HLS_EYEFI, whose
    // singleton the E144 family's GUI creation reaches through API 0x10125, X on E144, docs/model-survey.md finding
    // 160). E143 starts none of them (X), and the kernel refuses any other task (K.LabTask _task_start)
    // The empty task is the display task init's task whose entry returns at once (E143's EMPTY_TASK, `retf [],0`, D):
    // the one bare-return entry started, wherever it lies (E134's, where the port places E143's at another
    // bare return, X); none where the build has no such task (the E118 family: E143's unplaced, no bare return started,
    // X). The power task is the lab's where power_start started it (H-PWRTASK)
    const started = this.lt.started.slice(1).map(K.disasm_of);
    const bare = started.includes(EMPTY_TASK) ? [EMPTY_TASK] : this.lt.started.slice(1).filter((e) => this.lt._bare_return(e)).map(K.disasm_of);
    const wantStarted = [...(D.HAS_CHANGE ? [CHANGE_TASK] : []), ...(bare.length === 1 ? bare : bare.length === 0 && isUnmapped(EMPTY_TASK) ? [] : [EMPTY_TASK]), GUI_TASK, GENIFA_TIMER_TASK, ...(this.time_mode && !this.skip_defer ? [D.DEFER_TASK] : []), ...(this.scpu_link ? [PER_SCPU_TASK] : []), ...(this.power_started ? [fact('power.task')] : [])];
    const sortNum = (xs) => [...xs].sort((a, b) => a - b);
    const own = started.filter((t) => wantStarted.includes(t)), more = started.filter((t) => !wantStarted.includes(t));
    if (JSON.stringify(sortNum(own)) !== JSON.stringify(sortNum(wantStarted)) || new Set(more).size !== more.length) problems.push(`tasks started: ${show(started.map(hex))}${own.length < wantStarted.length ? `, not ${show(wantStarted.filter((t) => !own.includes(t)).map(hex))}` : ''}`);
    if (gui.length !== 1 || timer.length !== 1 || tasks.get(gui[0])[1] !== 'WAI' || tasks.get(timer[0])[1] !== 'WAI') {
      problems.push(`GUI/timer tasks: ${show(this.task_states())}`);
    }
    this.gui_tid = gui.length ? gui[0] : null;
    this.timer_tid = timer.length ? timer[0] : null;
    if (this.state() !== STATE_POWER_ON) problems.push(`GUI state ${this.state_name(this.state())}, not 0x0102 POWER_ON`);
    const prints = this.kernel.events.filter((e) => e[0] === 'print').slice(prints0);
    this.bringup_prints = prints.map((e) => [e[1], e[2]]);
    const unexpected = this.bringup_prints.filter(([fn, text]) => !(this.power_started && POWER_START_PRINTS.some(([f, t]) => f === fn && t === text)));
    if (unexpected.length) problems.push(`kernel prints: ${show(unexpected.slice(0, 4))}`);
    const bad = this.ctor_results.filter((c) => c.status !== 'ok');
    if (bad.length) problems.push(`${bad.length} static constructors failed: ${show(bad.slice(0, 2))}`);
    this.check_engine(this.init_log, 'bring-up');
    if (this.store === 'native') {
      const langReads = this.settings_log.filter(([sid, , k]) => sid === T.LANG_SETTING && k === 'native').map(([, v]) => v);
      if (!langReads.length || new Set(langReads).size !== 1 || langReads[0] !== this.setting) {
        problems.push(`native reads of ${T.LANG_SETTING} during bring-up ${show(langReads)}, the session language ${this.lang} is ${this.setting}`);
      }
    }
    if (problems.length) throw new MenuError('bring-up: ' + problems.join('; '));
    this.init_prints_seen = prints;
    if (this.evf_layout) this.evf_layout_inputs(this.b2_options);
    return problems;
  }
  // The OSD drawing records the GUI's creation registers (REGISTRY) and their surfaces.
  harvest_gui_records() {
    this.records = [];
    for (let i = 0; i < NRECORDS; i++) this.records.push(this.sim.u32(REGISTRY + 8 * i));
    this.records.push(KIND3_RECORD);
    this.surfaces = [];
    for (let i = 0; i <= NRECORDS; i++) this.surfaces.push(this.record(i));
  }
  // H-GUIBYAPP: the application's start can wait in lab time before it creates the GUI. E139's first reads a source
  // state (the charge source, I) through a measurement in 50 ms steps on the block src/fw/board.mjs stub_pages names
  // (D), where E143's query answers 0 at once (`clr d0; retf`, D); its CA_MAIN waits there after its settle and the GUI
  // exists 100 ms on (X).
  // Lab time runs in GUI_START_SLICE_MS slices until the GUI task exists, at most GUI_START_MS: a start that creates
  // the GUI within its settle (E143, E144) runs none.
  gui_await() {
    const created = () => [...this.nk.tasks()].some(([, [e]]) => e === GUI_TASK);
    for (let ms = 0; !created() && ms < GUI_START_MS; ms += GUI_START_SLICE_MS) this.elapse(GUI_START_SLICE_MS, 'H-GUIBYAPP start');
  }
  // The power module's start before the lab's own creation of the GUI, on a body with the power task (fact
  // 'power.task': E144, E148, E137, E142, E140, E145, E129, E132), with play's steps (src/lab/bodystart.mjs) in play's
  // order: H-DPCINIT on a board with the deferred-call triggers, S-SIOIIC where the body has PER_SIO devices (the
  // TG-5's charger, S-CHARGER), H-PWRTASK. The GUI's POWER_ON entry reads the power source (H-GUISLEEP below); on the
  // TG-5s that read sets up the internal charger for the source found: a request to the charger's channel (E129
  // 0x5003face -> 0x500520f2 with 9 and the callback 0x5003fdd6) whose completion the GUI then waits for on a flag
  // (0x604212aa, 3000 ms, 0x5003fc32, D). Without one of the three the GUI did not reach POWER_ON (X, E129: without
  // H-PWRTASK the session stopped at a sub-CPU command, 0x20041001, the lab does not answer; without S-SIOIIC, or
  // without H-DPCINIT (no transfer reached S-SIOIIC), the flag's wait ran past GUI_START_MS). E145 reaches POWER_ON
  // without them (X) and takes them as play does. In time mode only: the power task then sleeps in lab time (E145,
  // E144, E137, X), which a settle outside time mode refuses; outside it the lab starts none, as before (E144, E148,
  // E137, E142 and E140 open the menu so, X; E145, E129 and E132 need time mode). power_started: null, or what ran
  // ({dpc, sio: the SioBus or null, tid: the power task})
  power_start() {
    this.power_started = null;
    if (!this.time_mode || fact('power.task', null) == null) return;             // (null or undefined: no power task)
    const dpc = this.sim.m.devices.dpc ? dpcInit(this, MenuError) : false;
    const sio = MODEL_INFO.sio_devices ? sioStart(this) : null;
    const tid = powerTaskStart(this, (label) => this.settle(label), MenuError);
    this.power_started = { dpc, sio, tid };
  }
  // H-GUISLEEP (time mode, the lab's own creation of the GUI): the creator's settle can end with the GUI task asleep in
  // lab time before its message loop (the settle's "timed" entry). On E145, E129 and E132 the GUI's set-up enters
  // POWER_ON, whose entry reads the power source through the measurement on API 0xa0004 (E145: POWER_ON's entry
  // 0x50d9347a -> 0x50deebcf -> the source query 0x506f04fd -> 0x506a8bb6 -> 0x502ce4c1 -> 0x5003ffef, X), which
  // sleeps between its register writes (S-LABSLEEP's measurement); the caller word GUICALLER is stored only after that
  // entry returns (E145 0x50c380a2), so the state read 0 (docs/model-survey.md finding 162). Lab time runs in
  // GUI_START_SLICE_MS slices while the GUI task is in a timed wait, at most GUI_START_MS, as H-GUIBYAPP's gui_await
  // does for the application's creation (X: E145 100 ms, E129 and E132 1600 ms); a creation that settles with the GUI
  // task waiting untimed (E143 and the 15 other bodies, X) runs none. gui_sleep_ms: the lab time it ran
  gui_sleep() {
    this.gui_sleep_ms = 0;
    if (!this.time_mode) return;
    const asleep = () => this.nk.timed_waiters().some((t) => this.nk.entry(t) === GUI_TASK);
    while (asleep() && this.gui_sleep_ms < GUI_START_MS) {
      this.elapse(GUI_START_SLICE_MS, 'H-GUISLEEP');
      this.gui_sleep_ms += GUI_START_SLICE_MS;
    }
  }
  // H-GUIBYAPP: after the application's start has created the GUI (its own call of the creator, 0x510609ce ->
  // GUI_CREATOR, from CA_MAIN's code): its records, its GUI task and timer task, one of each.
  gui_adopt() {
    this.harvest_gui_records();
    const gui = [], timer = [];
    for (const [t, [e]] of this.nk.tasks()) { if (e === GUI_TASK) gui.push(t); if (e === GENIFA_TIMER_TASK) timer.push(t); }
    if (gui.length !== 1 || timer.length !== 1) throw new MenuError(`H-GUIBYAPP: GUI tasks ${show(gui)}, timer tasks ${show(timer)} after the application's start, not one each`);
    this.gui_tid = gui[0];
    this.timer_tid = timer[0];
  }
  // ---- B2 inputs
  b2_snapshot() {
    const cc = this.sim.u32(CCOMMON);
    return { layout: this.sim.read(LAYOUT_BYTE, 1)[0], connect: cc ? this.sim.u32(cc + CONNECT_STATE_AT) : null };
  }
  install_b2_observers(extraReaders = []) {
    this.b2_trace = [];
    this.module9_reads = [];
    const allowed = this.takeover_allowed = new Set([...TAKEOVER_READERS, ...extraReaders]);   // S-CAMAPP adds its own
    const tag = () => this.step_tag ?? this.phase;
    const entry = (name, address) => (lab, r) => {
      const ra = r.mdr;
      this.b2_trace.push([tag(), name, r.d0 >>> 0, r.d1 >>> 0, disasm(ra)]);
      if (B2_RETURNS.has(address)) {
        if (this.hooks.has(ra)) throw new MenuError(`${name} returns to ${where(ra)}, already hooked: return value not observable`);
        const back = (hle, r2) => {
          this.b2_trace.push([tag(), name + ' ret', r2.d0 >>> 0, null, null]);
          this.hooks.delete(ra);
          this.passthrough(r2);
        };
        this.hook_rt(ra, back, 'obs-b2-return', true);
      }
    };
    // (ctrl_or, the VSC's CTRL3 read-modify-write, only where the port places it: the kind-3 VSC's builds, the E118
    // family's, have no counterpart the map finds, X; src/lab/nav.mjs install_brackets)
    for (const [address, name] of B2_OBSERVED) if (name !== 'ctrl_or' || !isUnmapped(address)) this.observe(address, entry(name, address), `obs-${name}`);
    const point = (name, reg) => (lab, r) => {
      const v = r[reg] >>> 0;
      let extra = null;
      if (name === 'vt+56 ret') extra = unpack('<4I', this.sim.read(r.sp + 12, 16));
      else if (name === '0x510c91eb ret') extra = unpack('<I', this.sim.read(GATE_WORD, 4))[0];
      this.b2_trace.push([tag(), name, reg === 'a1' ? disasm(v) : v, extra, null]);
    };
    for (const [address, [name, reg]] of B2_POINTS) if (!isUnmapped(address)) this.observe(address, point(name, reg), `obs-${name}`);
    const moduleRead = (lab, r) => {
      if ((r.d0 & 0xFFFF) !== TAKEOVER_MODULE || this.takeover_log === null) return;
      const site = disasm(r.mdr);
      this.module9_reads.push([tag(), site]);
      if (!this.takeover_any && !allowed.has(site)) {        // (takeover_any: play.mjs usb_storage_start, S-TAKEOVER's value replaced)
        throw new MenuError(`S-TAKEOVER scope: module ${TAKEOVER_MODULE} state read from ${where(r.mdr)}, not one of the listed readers ${show([...allowed].sort((a, b) => a - b).map(hex))}`);
      }
    };
    this.observe(MODULE_STATE_GET, moduleRead, 'obs-module-state');
  }
  // S-TAKEOVER then H-CONNECT; records takeover_log.
  evf_layout_inputs({ takeover = true, loutput = CONNECT_LOUTPUT, extra_readers = [] } = {}) {
    if (this.b2_trace === undefined) this.install_b2_observers(extra_readers);
    const before = this.b2_snapshot();
    const log = { before, takeover: null, connect: null };
    this.phase = 'b2';
    if (takeover) {
      this.call(MODULE_STATE_SET, { d0: TAKEOVER_MODULE, d1: TAKEOVER_STATE }, null, null, 200);
      log.takeover = { module: TAKEOVER_MODULE, state: TAKEOVER_STATE,
        label: 'S-TAKEOVER 0x50ab6299(9, 2): the value API 70405 writes at 0x50ae0048 (boot take-over 0x501e6adb); the camera\'s state at menu time is not known' };
    }
    this.takeover_log = log;
    const n0 = this.b2_trace.length, r0 = this.rpc_log.length, e0 = this.kernel.errors.length;
    const msg = this.alloc(pack('<8I', CONNECT_EVENT, loutput, 0, 0, 0, 0, 0, 0), 4);
    this.calls(SEND_EVENT, { a0: 0, a1: msg }, undefined, undefined, 20000);
    this.settle('H-CONNECT');
    log.connect = { index: CONNECT_EVENT, loutput, message: h4(this.message_for(CONNECT_EVENT)), trace: this.b2_trace.slice(n0),
      rpc: this.rpc_log.slice(r0), errlog: this.kernel.errors.slice(e0).map(([c]) => h8(c)), after: this.b2_snapshot(),
      label: 'H-CONNECT sendEvent(0x83, 7): lOutput 7, the sender 0x5105053c\'s INTERNAL_EVF row (its EVF row is lOutput 3); which row the camera takes is not traced' };
    if (this.state() !== STATE_POWER_ON) throw new MenuError(`H-CONNECT: GUI state ${this.state_name(this.state())}, not POWER_ON`);
    return log;
  }
  run_static_ctors() {
    for (const [m, [table, n]] of CTOR_TABLES.entries()) {
      for (let i = 0; i < n; i++) {
        const fn = disasm(this.sim.u32(table + 4 * i));
        const ev0 = this.kernel.events.length;
        let status;
        try {
          this.calls(fn, null, A(0xA2200000) - 32, undefined, 100000);
          status = 'ok';
        } catch (e) {
          if (!(e instanceof FirmwareError)) throw e;
          status = `FAIL ${e.message}`.slice(0, 300);
        }
        const prints = this.kernel.events.slice(ev0).filter((e) => e[0] === 'print').map((e) => e[2].trim());
        this.ctor_results.push({ module: m, index: i, fn: h8(fn), status, prints });
      }
    }
  }
  // Engine results must be clean, except BMP_TRANSPARENCY in the default (refuse) U1 mode.
  check_engine(log, label) {
    const allowed = this.key_mode_wanted === 'refuse' ? new Set([F.ERROR_CODE.BMP_TRANSPARENCY]) : new Set();
    const bad = new Map();
    for (const e of log) if (e.result && !allowed.has(e.result)) bad.set(F.ERRORS[e.result], (bad.get(F.ERRORS[e.result]) ?? 0) + 1);
    if (bad.size) throw new EngineError(`${label}: engine errors ${show(bad)}`);
  }
  // ---- settings store (M6)
  stub_pages() {
    const out = [];
    for (let i = 0; i < 32; i++) {
      const [page, size, enabled] = unpack('<III', this.sim.read(D.STUB + 0x100 + 12 * i, 12));
      if (enabled) out.push([page, size]);
    }
    return out;
  }
  // CALL fn natively in the lab task; record prints and errlog.
  native(fn, regs = null, label = '', limit = NATIVE_HOOK_LIMIT) {
    const ev0 = this.kernel.events.length, err0 = this.kernel.errors.length, t0 = performance.now();
    const rec = { label, fn: h8(fn) };
    try {
      const r = this.call(fn, regs, null, null, limit);
      Object.assign(rec, { ok: true, d0: r.d0 });
    } catch (e) {
      if (!(e instanceof FirmwareError)) throw e;
      Object.assign(rec, { ok: false, error: e.message.slice(0, 1500) });
      const err = new MenuError(`${label}: ${e.message}`);
      throw err;
    } finally {
      rec.prints = this.kernel.prints_since(ev0);
      rec.errlog = this.kernel.errors.slice(err0).map(([c, , , caller]) => [h8(c), caller]);
      rec.seconds = Math.round((performance.now() - t0) / 100) / 10;
      this.store_log.phases.push(rec);
    }
    return rec;
  }
  // The firmware's own blank-store path: registry bootstrap, then settings-DB init, natively, with the stand-ins.
  store_init() {
    this.phase = 'store';
    const cover = this.stub_pages().filter(([p, n]) => p <= SCPU && SCPU < p + n);
    if (cover.length) throw new MenuError(`lab stub page ${show(cover)} covers the SCPU block ${h8(SCPU)}`);
    this.hook(K_CFLUSH, (h, r) => this._k_cflush(h, r), 'K-CFLUSH');
    // K-CRANGE: the kernel's cache maintenance of an address range (src/fw/facts.mjs cacheRange) returns its 0 at once, as
    // K-CFLUSH; the strict mode's checks see the range
    const range = ruleOf(this.image, 'cacheRange', () => cacheRange(this.image));
    for (const op of ['cleanInvalidate', 'clean', 'invalidate']) if (range?.[op]) this.hook(disasm(range[op]), (h, r) => this._k_crange(h, r, op), 'K-CRANGE');
    this.hook(K_CRT_134D, (h, r) => this._k_crt_134d(h, r), 'K-CRT-134D');
    // S-NVRAM: the kept state, then the host's local time, read once per session (the clock below advances from it
    // with lab time, so a session is a function of these two and its inputs: src/lab/nvramdoc.mjs records both)
    const nvram = this.env.nvram ?? null, saved = nvram ? nvram.load() : null, hostT0 = nvram ? nvram.now() : null, labT0 = this.lab_time();
    const f = nvram?.saveAreas && nvramUnsupported() === null ? flashStoresOf(this.env.rom, NAND_WRITE, K_CFLUSH) : null;
    this.nv_areas = f ? new NvAreas(this, f, saved?.areas ?? null, (changes) => nvram.saveAreas(changes)) : null;
    const loaded = nvram ? this.nvram_load(saved) : null;
    if (nvram) {                                      // S-NVRAM: the stores' saves run natively down to the NAND write
      if (!this.nv_areas) {                           // (nvareas.mjs: with the banks modelled the write itself runs too)
        this.hook(NAND_WRITE, (h, r) => this._s_nand_write(h, r, false), 'S-NVRAM');
        if (NAND_POST !== null) this.hook(NAND_POST, (h, r) => this._s_nand_write(h, r, true), 'S-NVRAM (flash task)');
      }
    } else {
      this.hook(FLASH_SAVE, (h, r) => this._s_flash_save(h, r), 'S-FLASHSAVE');
      if (nvramUnsupported() === null) {              // S-SETSAVE: a store the firmware saves at once, not kept
        this.hook(NAND_WRITE, (h, r) => this._s_nand_write(h, r, false), 'S-SETSAVE (store)');
        if (NAND_POST !== null) this.hook(NAND_POST, (h, r) => this._s_nand_write(h, r, true), 'S-SETSAVE (store, flash task)');
      }
    }
    // the sub-CPU's memory: S-NVRAM's, kept in its file, its date the host's local time at the session's start
    // advancing with lab time, else a blank one whose date advances with lab time (a session stays hermetic)
    this.scpu_memory = nvram ? new ScpuMemory(() => hostT0 + Math.floor((this.lab_time() - labT0) / 1e9), { clock_offset: saved?.clock_offset ?? 0, clock_status: saved?.clock_status ?? 0, words: saved?.scpu_words ?? {} }, (st) => nvram.saveScpuMemory(st))
      : new ScpuMemory(() => Math.floor(this.lab_time() / 1e9));
    // H-SCPUSTART, S-SIO2, S-SCPUDEV: PER_SCPU started natively with the sub-CPU at the far end of its link
    // (src/lab/scpulink.mjs, src/lab/scpudev.mjs); the requests (the API's entry), the requesters' waits (OlyEvWt
    // 0x5002bdd8 on their flags) and the replies' readers run natively and are observed. A model whose SCPU keeps no
    // backup words or clock (SCPU_BACKUP; E144: no Sctime/ScpuBkup requests, D) has none of these sites, and the lab
    // does not start its PER_SCPU. The sub-CPU is S-SCPUDEV, or its own firmware (scpu_native). S-SCPUDEV takes the
    // power manager's 0x14, the battery check's 0x11 and the joystick init's 0xa1 on the bodies whose sub-CPU image
    // (scpu_lle's digest, else scpu_sha256) is one their handlers are read from (scpudev.mjs SCPU_IMAGES: 0x14 and 0x11
    // E143, E146, which carries E143's byte for byte, and E147, docs/hle-gaps/4.7.md 4.7.6, 4.7.19, 4.7.45, 4.7.53; 0xa1
    // E134 and E139, 4.7.49)
    if (SCPU_BACKUP) {
      this.scpu_dev = this.scpu_native() ? this.scpu_m4(nvram)
        : new ScpuDev(this.scpu_memory, { words: fact('scpu.words', [[2, 0]]), quiet: fact('scpu.quiet', []), image: MODEL_INFO.scpu_lle?.sha256 ?? MODEL_INFO.scpu_sha256 ?? null, scan: this.scan_idle ?? SCAN_IDLE, battery: this.battery ?? null });
      if (this.pack_kelvin && 'batteryKelvin' in this.scpu_dev) this.scpu_dev.batteryKelvin = this.pack_kelvin;   // S-PACKTEMP
      this.store_log.scpu_frames = this.scpu_dev.frames;
      this.scpu_link = new ScpuLink(this, this.scpu_dev);
      this.scpu_link.bring_up();
      this.observe(SCPU_REQUEST, (lab, r) => lab.store_log.scpu_requests.push({ caller: where(r.mdr), request: bytesHex(lab.sim.read(r.a0 >>> 0, 28)) }), 'obs-scpu-request');
      for (const [reader, [address, size]] of SCPU_REPLY_READERS) {
        this.observe(reader, (lab) => lab.store_log.scpu_replies.push({ reader: h8(reader), address: h8(address), bytes: bytesHex(lab.sim.read(address, size)) }), 'obs-scpu-reply');
      }
      for (const [a, ra] of SCPU_WAITS) {
        refuseUnmapped(a, 'SCPU wait flag id word'); refuseUnmapped(ra, 'SCPU wait site');
        const b = this.sim.read(a, 2), flag = '0x' + (b[0] | b[1] << 8).toString(16);
        this.observe(ra, (lab, r) => lab.store_log.scpu_waits.push({ flag, site: h8(ra), rc: r.d0 | 0 }), 'obs-scpu-wait');
      }
    }
    this.boot_stage();
    this.sections_loaded();
    const reg = this.native(REGISTRY_INIT, null, 'registry bootstrap 0x50040aeb');
    // with saved images (M, E; B in the SCPU words) the bootstrap restores those stores ('xlR.'). One it rejects is a
    // broken save, not a blank camera, and stops the session here on the bodies without banks. With them (nvareas.mjs)
    // the firmware's load falls back to the other bank, and with none good it starts at the template as the camera would:
    // `loaded` follows its choice, and nvram_load names the store in store_log.nvram.rejected
    const wantPrints = REGISTRY_PRINTS.map((p) => (loaded?.has(p[0]) ? p.replace('lD.', 'lR.') : p));
    if (JSON.stringify(reg.prints) !== JSON.stringify(wantPrints) || reg.errlog.length) {
      throw new MenuError(`registry bootstrap: prints ${show(reg.prints)}, errlog ${show(reg.errlog)}; expected ${show(wantPrints)} and none`);
    }
    // H-DAMAGEINIT and H-F1BLANK, the boot's next steps for what the camera keeps (src/lab/nvstate.mjs)
    this.damage_recorder = startDamageRecorder(this);
    this.factory_stores = bindFactoryStores(this, REGISTRY_INIT);
    // The settings init chain, which the boot runs after the registry bootstrap and before the DB init (E143: the
    // chain 0x503dae30 at 0x501e9060, the DB init through 0x501eac35 at 0x501e907b, D), or, where it does not run
    // (settings_chain null), H-STOREINIT: the property store's own module init alone, the chain's sixth call (src/fw/
    // facts.mjs propStore; the chain's other inits do not run then). The store's init keeps the mode
    // store's three data pointers (the banks, the recalled rows, the working copy); without them a mode change staged
    // the working copy from address 0 and wrote zeros into every setting it holds (X: 612 settings read 0 once the
    // dial had left P, docs/om1-settings-spec.md section 2.2)
    // By default the whole chain runs natively in that place where the body's image holds it (settings_chain): all
    // fourteen steps, the store's init the sixth, and the three after them; E143's comparison with the narrow call (the
    // settings by the getter at the start and after a mode change, the frames, the lab time: the same; the memory each
    // step writes, docs/hle-gaps/4.6.md 4.6.9, X)
    const ps = propStoreInit(), chain = this.settings_chain();
    const si = chain ? this.native(chain.entry, null, `settings init chain ${h8(chain.entry)}`)
      : this.native(ps.init, null, `property store init ${h8(ps.init)}`);
    this.store_chain = chain;
    const objects = [0, 4, 8].map((k) => this.sim.u32(ps.objects + k));
    if (si.d0 !== 0 || si.prints.length || si.errlog.length || objects.includes(0)) {
      throw new MenuError(`${chain ? `settings init chain ${h8(chain.entry)}` : `H-STOREINIT ${h8(ps.init)}`}: d0 ${si.d0}, prints ${show(si.prints)}, errlog ${show(si.errlog)}, object words ${h8(ps.objects)}: ${objects.map(h8).join(' ')}`);
    }
    // The exposure module's parameter init, natively in its place between the two (E143 0x501e9067, D): it gives the
    // shutter limiter the getter of its parameters. Without it the limiter read a mode of 0 and no dial B, so the
    // settings store's rules left MODE_SHUTTER at its timed value in B, where the limits hold BULB, TIME or COMPOSITE
    // alone (MODE_RECENTLY_DIAL_B_SHUTTER's), and no mode had a shutter range (X, docs/hle-gaps/4.3.md 4.3.76)
    const ep = exposureParamsOf(this.env.rom);
    if (ep !== null) {
      const r = this.native(ep.init, null, `exposure parameter init ${h8(ep.init)}`), kept = this.sim.u32(ep.word);
      if (r.prints.length || r.errlog.length || kept !== ep.getter) {
        throw new MenuError(`exposure parameter init ${h8(ep.init)}: prints ${show(r.prints)}, errlog ${show(r.errlog)}, getter word ${h8(ep.word)} ${h8(kept)}, not ${h8(ep.getter)}`);
      }
    }
    const db = this.native(SETTINGS_DB_INIT, null, 'settings-DB init 0x503c5473');
    if (nvram) this.nvram_clock();
    else if (this.store_log.flash_save.length !== 1) {
      throw new MenuError(`settings-DB init returned with S-FLASHSAVE hit ${this.store_log.flash_save.length} times, expected once`);
    }
    // S-NVRAM: the blank path's saves of E and M run natively and print their marks
    const dbPrints = nvram && (!loaded.has('M') || NV.restore_saves) ? DB_PRINTS : [];
    // A model whose SCPU keeps no backup words (SCPU_BACKUP false) keeps its backup store B in flash: where its DB
    // reset writes a setting B holds, the write saves B natively and the store save prints its mark "BS." (E144 and
    // E145, through their resets' clock-settings write, X; E143 sends the same write to the SCPU, silently). Whether a
    // reset makes that write is the body's (E142's reset calls a bare retf in its place, D; E137 and E140 print
    // nothing, X), so that one mark is allowed besides the expected prints.
    // With S-NVRAM the mark comes before E's and M's (X: E144, E145, E129 and E132 print it, the others not).
    const backupSave = !SCPU_BACKUP && !loaded?.has('M') && JSON.stringify(db.prints) === JSON.stringify(['BS.', ...dbPrints]);
    // the logs a step expects (display.mjs EXPECTED_ERRLOG) are expected here too: a body whose settings getter reads a
    // device state logs that slot's fill on first read (E140)
    const dbErrlog = db.errlog.filter(([c]) => !D.EXPECTED_ERRLOG.has(parseInt(c, 16)));
    if ((JSON.stringify(db.prints) !== JSON.stringify(dbPrints) && !backupSave) || dbErrlog.length) throw new MenuError(`settings-DB init: prints ${show(db.prints)}, errlog ${show(dbErrlog.slice(0, 4))}`);
    this.version_store();
    this.last_power = nvram ? lastPowerStep(this, loaded.has('B'), this.env.start_factor ?? globalThis.process?.env?.OM_EMU_START_FACTOR ?? 0) : null;     // A-BCUT (nvstate.mjs)
    this.kept_errors = watchErrorRecords(this);
    this.store_log.scpu = this.scpu_registers();
  }
  // S-FWVERSION: the release the camera shows as its Firmware Version and writes in every file's Exif Software. The boot
  // reads the main code block's container tail, 32 bytes, from its place in flash and, after the settings-DB init and
  // before the EXIF module's init, stores the tail's version field (u16 at +16, BCD) in the camera state kind 0xc082
  // through the state write (src/fw/facts.mjs versionStore, the addresses; docs/hle-gaps/4.7.md 4.7.58). The lab does
  // not run those two boot steps: here the tail the host read from the user's .BIN (env.romTail) is put in the buffer
  // the flash read fills, and the firmware's own state write stores the field, in the boot's order. The tail must be the
  // block's whose place the boot reads. A host that gives no tail leaves the state at its template, 0 ("0.0")
  version_store() {
    const tail = this.env.romTail ?? null, f = tail === null ? null : versionStoreOf(this.env.rom);
    if (f === null) return;
    const h = parseHead(tail);
    if (h.load + h.len + tail.length !== f.flash) throw new MenuError(`S-FWVERSION: the tail given is of a block whose tail lies at ${h8(h.load + h.len + tail.length)} in flash, and the boot reads ${h8(f.flash)}`);
    this.sim.write(f.buffer, tail);
    const r = this.native(f.set, { d0: VERSION_KIND, d1: 0, a0: 0, a1: h.ver }, `firmware version ${h4(h.ver)} to state 0xc082`);
    if (r.prints.length || r.errlog.length) throw new MenuError(`S-FWVERSION: the state write ${h8(f.set)}: prints ${show(r.prints)}, errlog ${show(r.errlog)}`);
    this.fw_version = h.ver;
  }
  // S-BOOTSTAGE: the boot's stages readied, their bits set in the stages' ready word (fact 'boot.stage',
  // src/fw/facts.mjs bootState) before the store's start, as the boot's stage steps would have set them, which the
  // lab, ending the init task (src/lab/kernel.mjs), does not run (stage_bits: which). The lab's image holds every
  // stage's code, so the stages are in place; the steps' other work is not done (E129: the stage's loaded mark, the
  // current stage, the region set-up of a block the lab does not model and the stage's hook list, empty for stage 1;
  // E143, E146, E147: the same region set-up and the highest section done, a word only the step reads; D). E129's
  // settings flash read waits for bit 0 (2 ms sleeps, no timeout, D), and without it the store's registry bootstrap
  // blocked (X); the other bodies' starts test the bits at most. The addresses are in docs/model-survey.md (E129) and
  // docs/hle-gaps/4.6.md 4.6.4 (E143, E146, E147)
  stage_word() { return bootFacts().stage; }
  boot_stage() {
    if (bootFacts().stage === null || this.native_loader) return;   // a build without the stage test (the E118 family's); --loader native
    const word = bootFacts().stage, bits = this.stage_bits(), v = this.sim.u32(word);
    if (v & bits) throw new MenuError(`S-BOOTSTAGE: the stage word ${h8(word)} holds ${h8(v)} before the store's start`);
    this.sim.write(word, pack('<I', (v | bits) >>> 0));
    this.sim.secReady?.staged(bits);                 // --sec-ready: the watch's records from here on say so (src/lab/secready.mjs)
    this.boot_staged = true;
    this.stage_bits_set = bits;
  }
  // The stages whose step the lab performs, as bits of the stages' ready word (bit n - 1 for stage n). On the bodies
  // whose section loader src/fw/facts.mjs sectionLoader reads (E143, E146, E147) stage n is section n: CPU 2's
  // USTART_L2 copies the sections in order and after each posts the per-section step for it, to CPU 0 but for section
  // 8's, which goes to CPU 1; it waits for stage 7's bit before posting section 8's step and for stage 8's before
  // section 9's, and posts section 10's after that (D; the addresses in docs/hle-gaps/4.6.md 4.6.4). The step's work the lab has to do is the section's static constructors (its table in the
  // section's loaded range, src/fw/facts.mjs ctorTables; sections 1, 4 and 9 have empty tables, 3, 5 and 10 none):
  // section 2's run at the lab's start (src/lab/osd.mjs mm_ctors), 6's and 7's in run_static_ctors (CTOR_TABLES), 8's
  // are CPU 1's and do not run. So the bits are those of the sections in order up to the first whose constructors the
  // lab has not run (all of them ok): 0x7f where run_static_ctors ran, 0x1f where it did not; section 8's bit and
  // those after it stay clear (their steps follow section 8's on the camera). Elsewhere the stage step is another form
  // (E129's, docs/model-survey.md), read for stage 1 alone: bit 0. So too on the flash-copy family's loader (board
  // fact reset_head: every body but E143, E146 and E147 that has a loader): there the boot calls the per-section step from other
  // places (the start tasks, src/fw/facts.mjs sectionOrder, D) and the lab does not read their constructor blocks
  stage_bits() {
    const f = sectionsFact();
    if (f === null || BOARD.reset_head === 'flash-copy') return 1;
    const tables = fact('ctors', CTORS_E143), ran = new Set([tables[0][0], ...this.ctor_tables_ran()]);
    let bits = 0;
    for (const s of bootLoads(this.env.rom, IMAGE_BASE, f).sections) {
      if (tables.some(([t]) => t >= s.start && t < s.end && !ran.has(t))) break;
      bits |= 1 << (s.n - 1);
    }
    return bits;
  }
  // the tables of CTOR_TABLES run_static_ctors ran, every constructor of each ok
  ctor_tables_ran() {
    return CTOR_TABLES.filter(([, n], m) => { const r = this.ctor_results.filter((c) => c.module === m); return r.length === n && r.every((c) => c.status === 'ok'); })
      .map(([t]) => t);
  }
  // S-SECLOADED: the boot's sections copied, one bit per section in the section loader's copied mask (fact
  // 'sections.copied', src/fw/facts.mjs sectionLoader), as load_section sets bit n - 1 after section n's copy on CPU 2
  // (USTART_L2; on the flash-copy family the boot task's calls, src/fw/facts.mjs sectionLoader), which the lab does
  // not run (docs/hle-gaps/4.6.md 4.6.3): the lab's image is in place from the machine's creation, every section of it
  // (S-STALERAM leaves out only what lies past a section's end). The count is the image's own, the cases of its end
  // switch (patched firmware's as it is: 10 on E143, E146, E147, E137, E139, E144, E148 and E134, 9 on the others). On
  // E143, E146 and E147 no stock instruction reads the word (X); on the flash-copy family the per-section step waits
  // for its bit (D), a step the lab does not run either. Code a patch adds may read it (caduceus-om3's half-press
  // gate tests it for every section, their editor.s pr_gate; caduceus-ep7's SD loader tests E142's nine bits before
  // its stores, X: test/fieldfail-cases-ep7-e139.mjs ep7-test7a-section3-store). Before the store's start, beside S-BOOTSTAGE, which sets the stages' ready
  // word for the sections whose per-section step the lab performs (stage_bits). no_secloaded (set
  // in lab_created): the stand-in left out, a negative control
  sections_loaded() {
    const f = sectionsFact();
    if (f === null || this.no_secloaded || this.native_loader) return;     // a build without the loader the rule reads (the E118 family)
    const count = sectionEnds(this.env.rom, IMAGE_BASE, f.switch, 'S-SECLOADED').length, word = this.sim.u32(f.copied);
    if (word !== 0) throw new MenuError(`S-SECLOADED: the copied mask ${h8(f.copied)} holds ${h8(word)} before the store's start`);
    this.sim.write(f.copied, pack('<I', (2 ** count - 1) >>> 0));
    this.sections_copied = count;
  }
  // The sub-CPU's own firmware at the far end of the link (src/lab/scpum4.mjs; docs/om1-scpu-spec.md section 8 step 6),
  // opt-in (env.scpu 'native', node's OM_EMU_SCPU=native) on a body whose SCPU image the STM32L4 machine is known to
  // boot (src/fw/models.mjs scpu_lle: E143, E146 with the same image, E147 with its own); the host passes the image
  // (env.scpuImage) and constructor (env.ScpuM4; node: checks/lib/env.mjs scpuEnv). Elsewhere, and by default, S-SCPUDEV
  // The settings init chain run whole in H-STOREINIT's place: {entry, steps, tail} (settingsChainOf) where the body's
  // image holds it, by default; null for the narrow H-STOREINIT, where the image holds no chain the rule reads or the
  // host turns it off (env.settings_chain, node's OM_EMU_SETTINGS_CHAIN: '0' off, '1' on, refused where no chain is
  // read; docs/hle-gaps/4.6.md 4.6.8, 4.6.9)
  settings_chain() {
    const want = this.env.settings_chain ?? globalThis.process?.env?.OM_EMU_SETTINGS_CHAIN;
    if (want !== undefined && want !== '0' && want !== '1') throw new MenuError(`OM_EMU_SETTINGS_CHAIN ${show(want)}: '0' (the narrow H-STOREINIT) or '1' (the chain whole)`);
    if (want === '0') return null;
    const chain = settingsChainOf(this.env.rom);
    if (chain === null && want === '1') throw new MenuError(`OM_EMU_SETTINGS_CHAIN=1: ${MODEL_INFO.name}'s image holds no settings init chain src/fw/facts.mjs settingsChain reads`);
    return chain;
  }
  scpu_native() { return !!MODEL_INFO.scpu_lle && (this.env.scpu ?? globalThis.process?.env?.OM_EMU_SCPU) === 'native'; }
  scpu_m4(nvram) {
    if (nvram) throw new MenuError('OM_EMU_SCPU=native with S-NVRAM: the sub-CPU\'s own backup domain (its RTC and backup registers) is not kept between sessions; use one or the other');
    const image = this.env.scpuImage;
    if (!image) throw new MenuError(`OM_EMU_SCPU=native: the host passed no SCPU image (env.scpuImage: ${MODEL_INFO.name}'s ${MODEL_INFO.scpu_lle.block}; node: checks/lib/env.mjs scpuEnv)`);
    const ScpuM4 = this.env.ScpuM4;
    if (!ScpuM4) throw new MenuError('OM_EMU_SCPU=native: the host passed no ScpuM4 constructor (env.ScpuM4; node: checks/lib/env.mjs scpuEnv)');
    return new ScpuM4(image, { now: () => this.lab_time(), lle: MODEL_INFO.scpu_lle, board: { drive: this.scan_idle ?? SCAN_IDLE } });
  }
  // S-NVRAM's boot: the saved images (nvram.load()) into their mirrors (the NAND read the lab does not run), the
  // replace-info state, the SCPU window's backed-up words. Returns the set of restored store letters: M and E for their
  // images, B when the restored words hold an image the bootstrap's check takes (B_WORDS; the mutant nvram-b-unread
  // leaves B out, the bootstrap check's control). store_log.nvram.rejected: the stores the state has something of but no
  // image that passes the bootstrap's test, which therefore start at their template (nvstate.mjs rejectedText)
  nvram_load(saved) {
    const out = new Set();
    this.store_log.nvram = { loaded: [], saves: [], rejected: [] };
    // at every start, a camera that never saved too: the menu's close saves only while the page's first word counts
    // fewer than 27 replaced areas, and without the words the firmware reads that count at address 0
    if (this.nv_areas) for (const name of this.load_areas(saved)) out.add(name);
    else for (const [a, v] of REPLACE_INFO) this.sim.word(a, v);
    if (!saved) return out;
    if (!this.nv_areas) for (const [name, [mirror, size]] of Object.entries(STORE_MIRRORS)) {
      const img = saved[name];
      if (!img) continue;
      if (img.length !== size) throw new MenuError(`S-NVRAM: saved store ${name} is ${img.length} bytes, not ${size}`);
      this.sim.write(mirror, img);
      out.add(name);
    }
    // (SCPU words through CPU stores: the debugger's writes do not reach a device)
    if (saved.scpu) for (const off of SCPU_BACKED) if (saved.scpu[off] !== undefined) this.cpu_store(SCPU + off, saved.scpu[off] >>> 0);
    const bWords = B_WORDS.map((off) => this.sim.u32(SCPU + off));
    if (!backupImageValid(bWords, B_FORMAT)) { if (B_WORDS.some((off) => saved.scpu?.[off])) this.store_log.nvram.rejected.push('B'); } else if (this.mutant !== 'nvram-b-unread') out.add('B');
    this.store_log.nvram.loaded = [...out];
    return out;
  }
  // The stores' banks (src/lab/nvareas.mjs, A-NVAREA): the kept blocks, an earlier version's images put among them, the
  // access answered for them, the boot's load of the stores natively (E143 0x5003e0a1, called at 0x5000941f by CPU 3's
  // start, whose call H-CPU3JOBS skips) and the flash task started for the saves the firmware posts (0x5003d8eb). A
  // store is loaded where its mirror then passes the bootstrap's test (0x5003f7d4: the halfwords sum to 0; a spoiled
  // bank's is the other bank's image, by the firmware's own choice). Returns the letters of those
  load_areas(saved) {
    const a = this.nv_areas, f = a.f;
    this.store_log.nvram.adopted = a.adopt({ M: saved?.M, E: saved?.E });
    a.hook((name, img, r) => this.area_saved(name, img, r));
    this.store_log.nvram.load = this.native(f.load, null, `the settings stores' load from flash ${h8(f.load)}`).prints;
    this.observe(NAND_WRITE, (lab, r) => { lab.nv_write = { from: where(r.mdr), posted: disasm(r.mdr) > f.task && disasm(r.mdr) < f.task + 0x71 }; }, 'obs-nvram-write');
    const t = [...this.nk.tasks()].filter(([, [en]]) => en === f.task).map(([id]) => id);
    const state = () => this.nk.state(t[0]);
    // (the kernel starts it with the static tasks, so it stands ready here, and the lab would end it at its first
    // dispatch: X, state 2)
    if (t.length !== 1 || ![0x2, 0x10].includes(state())) throw new MenuError(`S-NVRAM: static tasks with the flash task's entry ${h8(f.task)}: ${show(t.map((id) => [id, this.nk.state(id)]))}, not one ready or dormant`);
    this.lt.allow.add(f.task);
    const rc = state() === 0x2 ? 0 : this.nk.svc('act_tsk', { d0: t[0] })[0];
    if (rc !== 0) throw new MenuError(`S-NVRAM: act_tsk(${t[0]}) of the flash task = ${rc}`);
    this.settle('S-NVRAM the flash task');
    if (state() !== 0x4) throw new MenuError(`S-NVRAM: the flash task ${h8(f.task)} is in state 0x${state().toString(16)} after its start, not waiting for a request`);
    const names = Object.keys(STORE_MIRRORS), good = names.filter((name) => imageGood(this.sim.read(...STORE_MIRRORS[name])));
    this.store_log.nvram.rejected.push(...names.filter((name) => !good.includes(name) && (saved?.[name] || a.written(name))));
    return good;
  }
  // a store's bank programmed (nvareas.mjs hook): the host keeps the image and the SCPU words beside the areas
  area_saved(name, img) {
    this.env.nvram.save(name, img);
    this.keep_scpu();
    this.store_log.nvram.saves.push({ store: name, ...this.nv_write });
  }
  // the SCPU window's backed-up words to the host, as they stand (B's save changes them alone)
  keep_scpu() {
    const scpu = {};
    for (const off of SCPU_BACKED) scpu[off] = this.sim.u32(SCPU + off);
    this.env.nvram.saveScpu(scpu);
  }
  // S-NVRAM's clock: the SCPU counter (SCPU_CLOCK) at the sub-CPU's date (seconds since 1970-01-01, 0x5012bf86): the
  // host's local time plus the offset the camera's last clock setting left, as the camera's backed-up clock would read
  // after power-off (the boot's date read, which the lab does not run, would set it from the sub-CPU's date when its
  // status is 0; S-NVRAM sets it whatever the status, so a kept camera starts without the date prompt). With it goes
  // the signature a verified clock set leaves in word 0 (bits 7..2 = 42: E143 0x5005a59e's test, E137's set 0x5004d6ab
  // -> 0x50043190, D): on a blank camera the DB init has left it on E143, E144, E139, E134, E145 and E129, not on
  // E148, E137, E142, E140, E125, E133, E130, E132, E118, E122 and E120 (X), and the application's clock getter sets a
  // clock without it back to 0 (E137 0x5004d3ce -> 0x5004d3ac, D; reached, X). And where the lab does not run the power
  // manager (MODELS power_native), its init's first call: the keeper of the clock at the start (E143 0x50044c83 ->
  // 0x5005a6cb, E137 0x5003e1be -> 0x5004d521, D), which the operating-time count of the later bodies subtracts at a
  // clock set (E137 0x5004d531: a NAND record the lab does not have; its counter stands still there, so the count finds
  // no time gone and leaves the NAND alone, D)
  nvram_clock() {
    const t = this.scpu_memory.seconds() >>> 0, sig = this.sim.u32(SCPU);
    this.cpu_store(SCPU_CLOCK, t);
    if (((sig >>> 2) & 63) !== CLOCK_SET) this.cpu_store(SCPU, ((sig & ~0xFC) | CLOCK_SET << 2) >>> 0);
    if (!MODEL_INFO.power_native) this.native(CLOCK_START, null, `the clock at the start ${h8(CLOCK_START)}`);
    this.store_log.nvram.clock = t;
  }
  // S-NVRAM's save: the store image goes to its mirror (the NAND write's read-back) and to the host; a posted save
  // calls its callback with the write's result as the flash task does. Only a write of a listed store is modelled.
  // Without a kept state (S-SETSAVE) the write is answered the same and its image goes to the mirror alone, which the
  // session's next save compares the store with (0x5003f61b, D): the save is lost with the session, listed in
  // store_log.dropped_saves and handed to save_dropped (src/lab/camapp.mjs). Another write than a store's runs natively
  // there, as before, into the flash controller the lab does not have
  _s_nand_write(hle, r, posted) {
    const size = r.d0 >>> 0, dst = r.a1 >>> 0;
    const name = Object.keys(STORE_MIRRORS).find((k) => STORE_MIRRORS[k][0] === dst);
    if (!name && !this.env.nvram) { this.passthrough(r); return; }
    if (!name || (r.d1 >>> 0) !== NV.write_op || size !== STORE_MIRRORS[name][1]) {
      throw new MenuError(`S-NVRAM: NAND write d0 0x${size.toString(16)} d1 0x${(r.d1 >>> 0).toString(16)} to ${h8(dst)} from ${where(r.mdr)}: not a store save`);
    }
    const cb = posted ? this.stack_args(r, 1)[0] : 0;
    const img = this.sim.read(r.a0 >>> 0, size).slice();
    this.sim.write(dst, img);
    const nvram = this.env.nvram ?? null, save = { store: name, from: where(r.mdr), posted };
    if (nvram) {
      nvram.save(name, img);
      this.keep_scpu();
      this.store_log.nvram.saves.push(save);
    } else {
      this.store_log.dropped_saves.push(save);
      this.save_dropped?.(save);
    }
    if (cb) hle.finish_after(r, disasm(cb), { d0: 0 }); else hle.finish(r, { d0: 0 });
  }
  scpu_registers() {
    const out = {};
    for (const o of [...SCPU_BACKED, ...BOARD.scpu.clock, BOARD.scpu.command]) out['0x' + fx(o, 2)] = this.sim.u32(SCPU + o);
    return out;
  }
  // om1.scpu command lines on stderr (all of it, read whole): [value, pc, count].
  scpu_commands() {
    const out = [];
    for (const line of this.sim.stderrLines()) {
      if (!line.startsWith('om-emu: scpu command ')) continue;
      const m = SCPU_COMMAND.exec(line);
      if (!m) throw new ValueError(`not an scpu command line: ${show(line)}`);
      out.push([Number.parseInt(m[1], 16), Number.parseInt(m[2], 16), Number(m[3])]);
    }
    return out;
  }
  // A caller on bytes a patch overlay changed (src/lab/patchaudit.mjs) is answered too: the calling instruction's last
  // byte (the one before the return address) and the instruction at the return address both on changed bytes, so no
  // stock caller's code is there and it is the patch's own flush, not a stock flow the lab has not read; a stock call
  // followed by a patched instruction (a hook placed right after it) stays refused (H-PATCHFLUSH, listed in
  // patch_flushes by its return address). A caller in a modification's loaded code (H-MODCODE) is answered too and
  // listed in mod_flushes
  // The store save's flush (E143 0x5003f677, before its NAND write) is answered with and without a kept state: the
  // firmware saves a store at once from some menu actions too (Reset Wi-Fi Settings, E148's Pixel Mapping), and the write
  // after it has its answer in both (the mutant cflush-kept-only: with one alone, the lab before 2026-12-24)
  // cflush_listed: the returns another stand-in lists for the code it starts (H-WIFISTART's doorbell handler)
  _k_cflush(hle, r) {
    const k = disasm(r.mdr), saves = k === STORE_SAVE_CFLUSH_RETURN && (this.env.nvram || this.mutant !== 'cflush-kept-only');
    if (this.modCode?.has(r.mdr)) {
      if (!this.mod_flushes.includes(r.mdr >>> 0)) this.mod_flushes.push(r.mdr >>> 0);
    } else if (k !== K_CFLUSH_RETURN && !knob('cflush_returns', []).includes(k) && !saves && !this.cflush_listed?.has(k) && k !== this.nv_areas?.f.flush) {
      const patched = this.patch && this.patch.code(r.mdr) !== null && this.patch.hit((((r.mdr >>> 0) - this.patch.base) | 0) - 1, 1) !== null;
      if (!patched) throw new MenuError(`K-CFLUSH: 0x5004e68a called from ${where(r.mdr)}; only 0x50040863 (return ${h8(K_CFLUSH_RETURN)}) is listed`);
      if (!this.patch_flushes.includes(k)) this.patch_flushes.push(k);
    }
    this.store_log.cflush.set(k, (this.store_log.cflush.get(k) ?? 0) + 1);
    strictCacheFlush();                                 // --strict cache: the data-cache model's write-back and invalidate
    hle.finish(r);
  }
  _k_crange(hle, r, op) {
    const a = r.d0 >>> 0, n = r.d1 >>> 0;
    if (a === 0) { hle.finish(r, { d0: 0xffffffff }); return; }   // the routines' own test
    if (op === 'invalidate') this.sim.strict?.invalidate(a, n, r.mdr >>> 0);
    strictCacheRange(op, a, n);
    this.store_log.crange.set(op, (this.store_log.crange.get(op) ?? 0) + 1);
    hle.finish(r, { d0: 0 });
  }
  _k_crt_134d(hle, r) {
    // (any caller: E143's one call is at 0x5005a6cb, E137's count calls it too)
    this.store_log.crt134d.push(h8(disasm(r.mdr)));
    hle.finish(r, { d0: this.sim.u32(SCPU_CLOCK) });
  }
  _s_flash_save(hle, r) {
    // (a later model's application saves at more places, read by a rule: src/fw/facts.mjs appSaves; E143's lab takes
    // the DB init's only, as before, and the returns a stand-in lists for the path it runs: flash_save_listed, the
    // power-off's settings save, src/lab/power.mjs)
    if (disasm(r.mdr) !== FLASH_SAVE_RETURN && !fact('store.app_saves', []).includes(disasm(r.mdr)) && !this.flash_save_listed?.has(disasm(r.mdr))) {
      throw new MenuError(`S-FLASHSAVE: 0x503eee94 called from ${where(r.mdr)}; only the DB init's last call (return 0x503c5537) is listed: the flash controller is not modelled`);
    }
    this.store_log.flash_save.push(h8(disasm(r.mdr)));
    // the function's own answer, `clr d0` before its ret (all 19 bodies, D): E144's and E148's application checks it before
    // the sleep and waits for good on another one (docs/hle-gaps/4.7.md 4.7.63)
    hle.finish(r, { d0: 0 });
  }
  // The firmware's own descriptor lookup 0x503da999 (after the DB init built the hash).
  descriptor(sid) {
    const a = this.call(DESC_LOOKUP, { d0: sid }, null, null, 1000).a0;
    if (!a) return null;
    const [sid_, key, allowed, values, nbytes, elem, , dtype] = unpack('<HHIIHHBB', this.sim.read(a, 18));
    const c = this.call(CUSTOM_LOOKUP, { d0: sid }, null, [0, 0], 1000).a0;
    const keyFn = c && this.sim.u32(c + 20) ? disasm(this.sim.u32(c + 20)) : 0;
    let keys = null;
    if (elem === 1 || elem === 2) {
      const raw = nbytes ? this.sim.read(allowed, nbytes) : new Uint8Array(0);
      keys = elem === 1 ? Array.from(raw) : unpack(`<${nbytes >> 1}H`, raw);
    }
    return { address: a, id: sid_, key, key_fn: keyFn, type: dtype, keys, values };
  }
  scalar_keys(sid, what) {
    const d = this.descriptor(sid);
    if (d === null || d.type === 6 || d.keys === null || d.values) throw new MenuError(`${what} ${sid}: descriptor ${show(d)}: not a scalar id with an allowed list`);
    if (d.key_fn) {
      const prop = KEY_SELECTORS.get(d.key_fn) ?? null;
      throw new MenuError(`${what} ${sid}: key selector ${h8(d.key_fn)} (property ${show(prop)}) picks the descriptor record by its +2 key (0x503da9a2): the allowed list depends on that key, not modelled`);
    }
    return d.keys;
  }
  get(sid) { return this.call(GETTER, { d0: sid }, null, null, 20000, null, this.asleep_at()).d0; }
  // where a read of the settings runs while CPU 0 sleeps (H-SUSPEND): a nested run's free slot, as the sleep's own calls
  // are open on the others; the interrupts are off then and stay so, and the readers use RAM alone. Else null
  asleep_at() { return this.asleep != null ? [D.TASK_CALLERS[0], D.TASK_STACKS[0]] : null; }
  // S-PERSIST: raw property write 0x503ee412(id, value) before the GUI exists.
  persist(sid, value, why) {
    if (this.phase !== 'store' && this.phase !== 'persist') throw new MenuError(`S-PERSIST ${sid}=${value} in phase ${this.phase}: only before GUI creation`);
    if (!this.persist_ids.has(sid) && why !== 'seed') throw new MenuError(`S-PERSIST ${sid}: not a listed input id`);
    const keys = sid === T.LANG_SETTING ? [...this.langs.values()].map((e) => e.setting).sort((a, b) => a - b) : this.scalar_keys(sid, 'S-PERSIST');
    if (!keys.includes(value)) throw new MenuError(`S-PERSIST ${sid}=${value}: not in the allowed list ${show(keys)}`);
    const before = this.get(sid);
    this.call(PROP_SET, { d0: sid, d1: value }, null, null, 20000);
    const after = this.get(sid);
    this.store_log.persist.push({ id: sid, value, why, before, after });
    if (after !== value) throw new MenuError(`S-PERSIST ${sid}=${value}: the getter reads ${after}`);
  }
  persist_inputs() {
    this.phase = 'persist';
    if (this.get(T.LANG_SETTING) !== this.setting) this.persist(T.LANG_SETTING, this.setting, `language ${this.lang}`);
    for (const [sid, value] of this.inputs) this.persist(sid, value, 'input');
    for (const [sid, value] of this.seed) this.persist(sid, value, 'seed');
    // H-LVSTATE: the monitor button's state written on a blank store (none of S-NVRAM's M store restored, whose
    // saved value stands), through the firmware's setting write as the button's own toggle, before the GUI and the
    // application exist. The raw property write alone did not last: a mode dial change reloads the properties from
    // the working copy, which held the reset's 0 (4.7.47, flatpanda/om-emu issue 14)
    if (this.lv_state && !this.store_log.nvram?.loaded?.includes('M')) {
      const [sid, value] = this.lv_state, before = this.get(sid);
      this.call(this.mutant === 'lvstate-prop-only' ? PROP_SET : SETTING_SET, { d0: sid, d1: value }, null, null, 20000);   // (the mutant: the write before 2026-12-14)
      const after = this.get(sid);
      if (after !== value) throw new MenuError(`H-LVSTATE ${sid}=${value}: the getter reads ${after}`);
      this.lv_state_written = { id: sid, value, before };
    }
  }
  // The dial init, natively: DIAL_INIT clears the dial slots (and on E143 selects the table). Where the select is
  // another function, E139's encoder init (src/fw/facts.mjs dialSelect), that function runs through its pointer store
  // and returns there: the rest drives the encoder's registers, and no E143 session runs E143's encoder init (X, a
  // passthrough hook on it never fired through a tft start).
  // A build whose dial init takes one fixed table (MODELS dial table_ptr null, with the table as table0: E118, E120)
  // runs DIAL_INIT alone; there is no pointer to read back.
  dial_init() {
    const board = this.sim.read(DIAL_BOARD, 1)[0], sel = dialSelect();
    if (sel.table_ptr === null) {
      this.call(DIAL_INIT, null, null, null, 1000);
      this.store_log.dial = { board, table: h8(sel.table0) };
      return;
    }
    if (sel.table_ptr !== DIAL_TABLE_PTR) throw new MenuError(`dial-table init: the select stores ${h8(sel.table_ptr)}, the map's pointer is ${h8(DIAL_TABLE_PTR)}`);
    this.call(DIAL_INIT, null, null, null, 1000);
    if (sel.select !== DIAL_INIT) {
      const end = sel.select + sel.select_end, frame = this.frame(sel.select);
      this.hook(end, (h, r) => { this.hooks.delete(runtime(end)); h.return_here(r, frame); }, 'dial-table select end');
      this.call(sel.select, null, null, frame, 1000);
    }
    const table = this.sim.u32(DIAL_TABLE_PTR);
    this.store_log.dial = { board, table: h8(table) };
    // the board byte is 0 but where the lab's start decodes the board's strap pins (sel.board, MODELS dial)
    if (board !== (sel.board ?? 0) || table !== sel.table0) throw new MenuError(`dial-table init: board byte ${board}, table ${h8(table)} (expected ${sel.board ?? 0}, ${h8(sel.table0)})`);
  }
  // ---- the menu
  // EVENT: sendEvent(0x87) from the lab task, then settle; the GUI must reach 0x0b02.
  open_menu() {
    this.harvest();
    this.phase = 'menu';
    this.menu_first = this.exec_history.length;
    this.menu_draw_first = this.draw_log.length;
    const msg = this.alloc(pack('<8I', MENU_EVENT, 0, 0, 0, 0, 0, 0, 0), 4);
    this.calls(SEND_EVENT, { a0: 0, a1: msg }, undefined, undefined, 20000);
    this.menu_settle = this.settle('menu paint');
    this.harvest();
    if (this.exec_lost) throw new MenuError(`${this.exec_lost} engine commands fell out of the execution-log ring between harvests`);
    if (this.state() !== STATE_MENU) throw new MenuError(`menu event: GUI state ${this.state_name(this.state())}, not 0x0b02 SS_MENU/ID_ST_MENU`);
    this.check_engine(this.exec_history.slice(this.menu_first), 'menu paint');
    return this.message_for(MENU_EVENT);
  }
  state() {
    const gc = this.sim.u32(GUICALLER);
    if (!gc) return 0;
    const b = this.sim.read(gc, 2);
    return b[0] << 8 | b[1];
  }
  state_name(s) { return `${h4(s)} ` + (this.state_names.get(s) ?? '?'); }
  message_for(index) { return u16i(this.image, EV_MAP + 8 * index + 4); }
  // the last index of the build's event map, and the first index whose message is `message` (null: the map has none)
  get event_last() { return eventMapLast(this.image); }
  index_for(message) {
    for (let i = 1; i <= this.event_last; i++) if (this.message_for(i) === message) return i;
    return null;
  }
  // ---- settings reads
  // The settings read behind API vtable +12: with the native store every read runs the firmware getter; with the empty
  // store (S-STORE) inputs and seeds are answered here, every other read runs the getter on the empty store.
  _s_set(hle, r) {
    const sid = r.d0 & 0xFFFF;
    if (this.store === 'native') return this._native_read(sid, r);
    if (sid === T.LANG_SETTING || this.inputs.has(sid)) {
      const value = sid === T.LANG_SETTING ? this.setting : this.inputs.get(sid);
      this.setting_reads.push(sid);
      this.settings_log.push([sid, value, 'input', where(r.mdr)]);
      hle.finish(r, { d0: value });
      return;
    }
    if (this.seed.has(sid)) {
      this.settings_log.push([sid, this.seed.get(sid), 'seed', where(r.mdr)]);
      hle.finish(r, { d0: this.seed.get(sid) });
      return;
    }
    this._native_read(sid, r);
  }
  _native_read(sid, r) {
    this.settings_log.push([sid, null, 'native', where(r.mdr)]);
    const ra = r.mdr;
    if (!this.value_sites.has(ra)) {
      if (this.hooks.has(ra)) throw new MenuError(`S-STORE read ${sid} returns to ${where(ra)}, which is already hooked: value not observable`);
      this.value_sites.set(ra, []);
      this.hook_rt(ra, (h, r2) => this._on_setting_value(h, r2), 'obs-setting-value', true);
    }
    this.value_sites.get(ra).push(this.settings_log.length - 1);
    this.passthrough(r);
  }
  // One-shot observer at a native read's return address: d0 is the value of the latest pending read returning there.
  _on_setting_value(hle, r) {
    const pending = this.value_sites.get(r.pc);
    const i = pending.pop();
    const [sid, , kind, caller] = this.settings_log[i];
    this.settings_log[i] = [sid, r.d0, kind, caller];
    if (!pending.length) { this.value_sites.delete(r.pc); this.hooks.delete(r.pc); }
    this.passthrough(r);
  }
  _prop(hle, r) {
    const pid = r.d0 & 0xFFFF;
    if (this.props.has(pid) && this.in_display_run()) {
      this.prop_reads.set(pid, (this.prop_reads.get(pid) ?? 0) + 1);
      hle.finish(r, { d0: this.props.get(pid) });
      return;
    }
    if (pid === this.prop_device) {
      const site = disasm(r.mdr);
      if (!this.prop_sites.includes(site)) {
        throw new MenuError(`property ${pid} read from ${where(r.mdr)} outside the display stack: not an S-PROP site ${show(this.prop_sites.map(hex))}`);
      }
      this.gui_props.add([pid, h8(site)]);
      hle.finish(r, { d0: this.props.get(pid) });
      return;
    }
    this.settings_log.push([pid, null, 'prop-native', where(r.mdr)]);
    this.passthrough(r);
  }
  _sync_send(hle, r) {
    const q = r.d0 & 0xFFFF, cmd = r.d1, site = disasm(r.mdr);
    if (q === this._queue(D.DISPLAY_QUEUE)) return super._sync_send(hle, r);
    // H-PWRCHECK (src/lab/battery.mjs): the application's requests to the power manager go to its task
    if (this.power_checks && q === this._queue(DROPPED_SENDS[0][0]) && this.pwr_main_tid != null && this.nk.state(this.pwr_main_tid) !== TTS_DMT) {
      this.kernel.events.push(['send', `queue ${q} cmd ${cmd} (H-PWRCHECK, native)`, `param 0x${r.a0.toString(16)}`, where(r.mdr)]);
      this.power_checks.push([cmd, h8(site)]);
      this.passthrough(r);
      return;
    }
    for (const [qa, c, ra] of DROPPED_SENDS) {
      if (q === this._queue(qa) && cmd === c && site === ra) {
        // H-PWRSEND: where the power manager runs (H-PWRSTART, src/lab/power.mjs), its queue's send goes to it
        if (this.pwr_main_tid != null && this.lt?.tid != null && this.nk.state(this.pwr_main_tid) !== TTS_DMT) {
          this.kernel.events.push(['send', `queue ${q} cmd ${cmd} (H-PWRSEND, native)`, `param 0x${r.a0.toString(16)}`, where(r.mdr)]);
          (this.pwr_sends ??= []).push([q, cmd, h8(site)]);
          this.passthrough(r);
          return;
        }
        this.kernel.events.push(['send', `queue ${q} cmd ${cmd}`, `param 0x${r.a0.toString(16)}`, where(r.mdr)]);
        this.dropped_sends.push([q, cmd, h8(site)]);
        hle.finish(r, { d0: 0 });
        return;
      }
    }
    // S-MODACK's synchronous sends (src/lab/camapp.mjs, the play session's), for the module queues E143's API target
    // table has no counterpart of (more_module_queues): E_OK, nothing written back (I). E132's
    // menu open asks CATEGORY_MAIN (0xe6) through 0x50299470 (from 0x5029ca1c, the queue word 0x60421552, D), which
    // a play session's S-MODACK answers so (X: its menu opens)
    if (more_module_queues(this.image).some(([id]) => id === q)) {
      this.kernel.events.push(['send', `queue ${q} cmd ${cmd}`, `param 0x${r.a0.toString(16)}`, where(r.mdr)]);
      this.modack_sends.push([q, cmd, h8(site)]);
      hle.finish(r, { d0: 0 });
      return;
    }
    // S-SASIC: the slave ASIC's queue (SASIC_SLAVE_NAMES, read in the object-name table: E134's 221, no other body's
    // table names it), whose task the boot starts and the lab does not (docs/hle-gaps/4.8.md 4.8.29)
    const sasic = this.sasic_ids();
    if (sasic && q === sasic.queue && this.nk && this.nk.state(sasic.task) !== TTS_DMT) return this.passthrough(r);   // its task runs
    if (sasic && q === sasic.queue) {
      const msg = r.a0 ? unpack('<II', this.sim.read(r.a0, 8)) : [];
      this.kernel.events.push(['send', `queue ${q} cmd ${cmd} (S-SASIC)`, `param 0x${r.a0.toString(16)} [${msg.map(hex).join(', ')}]`, where(r.mdr)]);
      this.sasic_sends.push([q, cmd, msg, h8(site)]);
      hle.finish(r, { d0: 0 });
      return;
    }
    throw new MenuError(`synchronous send to queue ${q} cmd ${cmd} (param 0x${r.a0.toString(16)}) from ${where(r.mdr)}: not a DISPLAY message and not an S-SEND drop; its receiver does not run in the lab`);
  }
  // S-SASIC's queue and task ({queue, task}, both by name in the object-name table), or null where the table names
  // neither; read once, at the first send no other path takes
  sasic_ids() {
    if (this._sasic !== undefined) return this._sasic;
    const [queue, task] = SASIC_SLAVE_NAMES.map((n) => ruleOf(this.image, `objectNameId ${n}`, () => objectNameId(this.image, n)));
    if ((queue === null) !== (task === null)) throw new MenuError(`S-SASIC: the object-name table names ${queue === null ? 'the task and not the queue' : 'the queue and not the task'} (${SASIC_SLAVE_NAMES.join(', ')})`);
    return (this._sasic = queue === null ? null : { queue, task });
  }
  _s_res(hle, r) {
    if (RES_BITMAPS_CALLERS.map(runtime).includes(r.mdr)) {
      const bitmaps = R.layout(this.block).images[1];
      if ((r.d0 & 0xFFFF) !== bitmaps || (r.d1 & 0xFFFF) !== 1) throw new MenuError(`S-RES from ${where(r.mdr)}: (${r.d0 & 0xFFFF}, ${r.d1 & 0xFFFF})`);
      this.loaded.push([bitmaps, 1]);
      if (R.overlap(this.block)) R.rewrite(this.sim, this.block, 1);   // the bitmaps record as loaded now (R.overlap)
      hle.finish_calls(r, { d0: R.BLOB_LOADS[1] });
      return;
    }
    if (this.store === 'native' && !['init', 'display', 'bring-up', 'b2', 'store', 'persist'].includes(this.phase)) this._follow_language(r);
    super._s_res(hle, r);
  }
  // A language change made in the GUI: the session language follows the latest native read of 3009.
  _follow_language(r) {
    const record = r.d0 & 0xFFFF, kind = r.d1 & 0xFFFF;
    if (kind !== 0 && kind !== 2) return;
    const reads = this.settings_log.filter(([sid, v, k]) => sid === T.LANG_SETTING && k === 'native' && v !== null).map(([, v]) => v);
    if (!reads.length) return;
    let lang = null;
    for (const [n, e] of this.langs) if (e.setting === reads[reads.length - 1]) { lang = n; break; }
    if (lang === null || lang === this.lang) return;
    const entry = this.langs.get(lang);
    if (record !== (kind === 0 ? entry.font_record : entry.strings_record)) return;
    this.language_changes.push([this.lang, lang, record, kind, where(r.mdr)]);
    this.lang = lang;
    this.setting = entry.setting;
  }
  // The generic GUI logger 0x5124b173: record the format string and return; gpifont's call keeps text.mjs's S-LOG
  // record.
  _s_log(hle, r) {
    let text, a1;
    try {
      const size = this.sim.read(r.mdr - 1, 1)[0];
      let fmt;
      [fmt, a1] = unpack('<II', this.sim.read(r.sp + size + 4, 8));
      text = latin1(cstrBytes(this.sim.read(fmt, 100)));
    } catch (e) {
      if (!(e instanceof RuntimeError)) throw e;
      text = '?'; a1 = 0;
    }
    try {
      const b = this.sim.read(a1, 10);
      if (b.every((x, i) => x === GPIFONT_FILE[i])) return super._s_log(hle, r);
    } catch (e) {
      if (!(e instanceof RuntimeError)) throw e;
    }
    this.gui_log.push([text, where(r.mdr)]);
    hle.finish(r);
  }
  _s_rpc(hle, r) {
    const req = r.a1;
    const vt = req ? this.sim.u32(req) : 0;
    this.rpc_log.push({ entry: h8(disasm(r.pc)), request: h8(req), vtable: h8(vt), caller: where(r.mdr),
      origin: this.markers.length ? this.markers[this.markers.length - 1].label : null });
    if (RPC_ENTRIES.some(([e]) => e === disasm(r.pc))) this.finish_calls(r, { d0: 0 });
    else this.finish(r, { d0: 0 });
  }
  // ---- observers
  install_observers() {
    for (const [label, [site, length]] of RPC_ORIGINS) {
      if (isUnmapped(site)) continue;      // a diagnostic marker a ported model may not have
      this.observe(site, (lab, r) => lab.markers.push({ label, sp: r.sp >>> 0 }), `obs-${label}`);
      this.observe(site + length, (lab, r) => lab._pop_marker(label, r.sp >>> 0), `obs-${label}-return`);
    }
    const onSet = (lab, r) => { const w = unpack('<7I', lab.sim.read(r.sp + lab.event_slot, 28)); lab.events.push(['set', h4(w[0])]); };
    const onTake = (lab, r) => {
      const w = unpack('<7I', lab.sim.read(r.sp + 396, 28));
      lab.events.push(['take', h4(w[0])]);
      lab.draw_log.push({ op: 'message', id: w[0] });
    };
    const [from, to] = stateLogRegs();
    const onState = (lab, r) => lab.events.push(['state', h4(r.d0), lab.state_name(r[from]), lab.state_name(r[to])]);
    this.observe(SET_EVENT, onSet, 'obs-GESetEvent');
    this.observe(DISPATCH, onTake, 'obs-dispatch');
    this.observe(STATE_LOG, onState, 'obs-state');
    const rect = (lab, r) => {
      const [h, colour, layer] = lab.stack_args(r, 3);
      lab.draw_log.push({ op: 'rect', x: s16(r.d0), y: s16(r.d1), w: s16(r.a1), h: s16(h), colour, layer: layer & 0xFFFF, record: r.a0 });
    };
    const bitmap = (lab, r) => {
      const [w, h, , table, layer] = lab.stack_args(r, 5);
      const header = lab.sim.read(r.a1, 4);
      const [width, lines, fmt] = F.bitmap_header(header);
      const lut = table ? lab.sim.read(table, fmt === 0x02 || fmt === 0x0A ? 16 : 256) : null;
      lab.draw_log.push({ op: 'bitmap', x: s16(r.d0), y: s16(r.d1), record: r.a0, data: r.a1, width, lines, fmt, scale: [w, h], lut, layer: layer & 0xFFFF });
    };
    const char = (lab, r) => lab.draw_log.push({ op: 'char', x: s16(r.d0), y: s16(r.d1) });
    const copy = (lab, r) => {
      const args = lab.stack_args(r, 5);
      lab.draw_log.push({ op: 'copy', x: s16(r.d0), y: s16(r.d1), src: r.a0, dst: r.a1, args: args.map(s16) });
    };
    const text = (lab, r) => {
      const style = lab.sim.read(r.d0, 24);
      const [colour, s4, s8, ha, va] = unpackFrom('<IIIBB', style);
      const margins = unpackFrom('<4H', style, 14);
      const box = unpack('<4h', lab.sim.read(r.a1, 8));
      let t;
      try { t = lab.read_utf16(r.d1, 400); } catch (e) { if (!(e instanceof FirmwareError)) throw e; t = null; }
      const gc = r.a0;
      lab.draw_log.push({ op: 'text', text: t, colour, style4: s4, style8: s8, align: [ha, va], margins, edge: style[22], box,
        draw_offset: unpack('<2h', lab.sim.read(T.DRAW_OFFSET, 4)), gc, gc_id: lab.sim.u32(gc),
        origin: unpack('<2h', lab.sim.read(gc + 12, 4)), clip: unpack('<4h', lab.sim.read(gc + 24, 8)),
        device: lab.sim.u32(gc + 72), mode684: lab.sim.read(gc + 684, 1)[0], attr_gc: lab.attr_gc(gc) });
    };
    const setpal = (lab, r) => {
      const lb = lab.sim.read(lab.sim.u32(r.a0 + 72), 2), layer = lb[0] | lb[1] << 8;
      const n = r.d1 & 0xFFFF;
      const raw = n ? lab.sim.read(r.a1, 4 * n) : new Uint8Array(0);
      lab.draw_log.push({ op: 'GPISetPalette', layer, start: r.d0 & 0xFFFF, count: n, sha: lab.env.createHash('sha256').update(raw).digest('hex').slice(0, 16) });
    };
    const palkind = (lab, r) => lab.draw_log.push({ op: 'palette kind', kind: r.d0 });
    const palpend = (lab, r) => {
      const colours = unpack('<256I', lab.sim.read(r.a0, 1024));
      lab.draw_log.push({ op: 'palette pending', layer: r.d0 & 0xFFFF, palette: lab.palette_id(colours) });
    };
    const upd = (lab, r) => lab.draw_log.push({ op: 'gpiUpdateDisplay', d0: r.d0, caller: disasm(r.mdr) });
    const ex = (name) => (lab) => {
      if (name === 'exec_start') lab.harvest();
      lab.draw_log.push({ op: name, seq: lab.exec_history.length });
    };
    for (const [addr, fn, nm] of [[GPI_DRAW_RECT, rect, 'rect'], [GPI_DRAW_BITMAP, bitmap, 'bitmap'], [GPI_DRAW_CHAR, char, 'char'],
      [GPI_DRAW_COPY, copy, 'copy'], [DRAW_TEXT, text, 'text'], [GPI_SET_PALETTE, setpal, 'GPISetPalette'],
      [SET_PALETTE_KIND, palkind, 'palette kind'], [PALETTE_PENDING, palpend, 'palette pending'], [GPI_UPDATE, upd, 'gpiUpdateDisplay'],
      [EXEC_START, ex('exec_start'), 'exec_start'], [EXEC_END, ex('exec_end'), 'exec_end']]) {
      this.observe(addr, fn, 'obs-' + nm);
    }
  }
  // A call site's return address reached (RPC_ORIGINS): with the site's own mark on top (its label and its sp, which a
  // call leaves as it was) the call returned; with no such mark a branch came here past the call, and nothing is taken;
  // with it below another the marks do not nest, an error (as is every return without its mark for the mutant
  // marker-pop, the lab before 2026-12-24)
  _pop_marker(label, sp) {
    const own = this.markers.findLastIndex((m) => m.label === label && m.sp === sp);
    if (own < 0 && this.mutant !== 'marker-pop') return;
    if (own < 0 || own !== this.markers.length - 1) throw new MenuError(`call-site marker ${label}: stack ${show(this.markers.map((m) => m.label))}`);
    this.markers.pop();
  }
  // Move the engine's execution log into exec_history and clear it.
  harvest() {
    const total = this.engine.exec_total();
    this.key_hits += this.engine.key_hits();
    if (!total) { this.engine.clear(); return; }
    const log = T.execEntries(this.engine, F.decode_command);
    this.exec_lost += Math.max(0, total - EXEC_SLOTS);
    const base = this.exec_history.length;
    for (const e of log) this.exec_history.push({ ...e, seq: base + e.seq });
    this.engine.clear();
  }
  // ---- results
  menu_draws() { return this.draw_log.slice(this.menu_draw_first); }
  menu_commands() { return this.exec_history.slice(this.menu_first); }
  // GUI palette ids (1..130) whose colours equal these.
  palette_id(colours) {
    const out = [];
    for (let pid = 1; pid < 131; pid++) {
      let pal;
      try { pal = F.gui_palette(this.image, pid); } catch (e) { if (!(e instanceof ValueError)) throw e; continue; }
      if (pal.length < colours.length) continue;
      let same = true;
      for (let i = 0; same && i < colours.length; i++) if (pal[i] !== colours[i]) same = false;
      if (same) out.push(pid);
    }
    return out;
  }
}

// scpu_commands reads stderr whole, so the machine keeps every stderr line of a MenuLab.
MenuLab.KEEP_STDERR = true;

// A seed value is accepted only for a store mode a row of this page reads through the getter (M.store_reads) and only
// if it is a key of that row's decoded value list; anything else raises. seed: Map (or [[mode, value]]); returns a Map.
// pageId null (a build whose menus are not ListMenu, inputs_for) has no page to read through: an empty seed passes,
// any other raises.
export function validate_seed(img, pageId, seed) {
  const out = new Map();
  if (pageId === null) {
    const given = [...seed];
    if (given.length) throw new ValueError(`seed ${show(given[0][0])} = ${show(given[0][1])}: this build's menus are not ListMenu; no page reads a seed`);
    return out;
  }
  const reads = M.store_reads(img, pageId);
  for (const [mode, value] of seed) {
    if (!Number.isSafeInteger(mode) || !Number.isSafeInteger(value)) throw new ValueError(`seed ${show(mode)} = ${show(value)}: not integers`);
    if (!reads.has(mode)) throw new ValueError(`seed ${mode}: not read through the getter by a row of page 0x${pageId.toString(16)} (readable: ${show([...reads.keys()].sort((a, b) => a - b))})`);
    const rd = reads.get(mode);
    if (!rd.keys.includes(value)) throw new ValueError(`seed ${mode} = ${value}: not a key of row ${rd.row}'s value list ${show(rd.keys)}`);
    out.set(mode, value);
  }
  return out;
}

// Fresh MenuLab: bring-up, menu event, composite. Returns [lab, result]; the caller closes lab. kw: tab, page, cursor,
// lang, device, u1, seed (Map or null), lab_hook, store, evf_layout, a15 (the image is in the
// env).
export function run_session(env, kw = {}) {
  const k = { tab: SETUP_TAB, page: 1, cursor: 1, lang: 'en', device: 'tft', u1: 'refuse', seed: null, lab_hook: null, store: 'native',
    evf_layout: false, a15: false, ...kw };
  const img = new M.Image(env.rom);
  const [pageId, cursorId, inputs] = inputs_for(img, k.tab, k.page, k.cursor);
  const seed = validate_seed(img, pageId, k.seed ?? new Map());
  const t0 = performance.now();
  const lab = new MenuLab(env, { lang: k.lang, inputs, seed, key_mode: k.u1, store: k.store, evf_layout: k.evf_layout });
  try {
    if (k.lab_hook) k.lab_hook(lab);
    if (k.a15) lab.assume('A15', true);
    lab.bring_up(k.device);
    const msg = lab.open_menu();
    const comp = lab.compose(k.device);
    const result = { tab: k.tab, page: k.page, page_id: pageId, cursor: k.cursor, cursor_id: cursorId, lang: k.lang, device: k.device,
      u1: k.u1, seed, inputs, message: msg, comp, evf_layout: k.evf_layout, layout_byte: lab.sim.read(LAYOUT_BYTE, 1)[0],
      takeover: lab.takeover_log, seconds: Math.round((performance.now() - t0) / 100) / 10 };
    return [lab, result];
  } catch (e) {
    try {
      const r = lab.sim.registers();
      if (e && typeof e.addNote === 'function') e.addNote(`pc ${where(r.pc)} mdr ${where(r.mdr)}; GUI state ${lab.state_name(lab.state())}`);
    } catch { /* the note is best effort */ }
    lab.close();
    throw e;
  }
}
