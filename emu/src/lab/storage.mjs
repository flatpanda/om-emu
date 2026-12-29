// The card and the file system (docs/hle-gaps/4.8.md 4.8, 4.8.4): an SD card in the first slot behind the firmware's SD
// command layer, and the firmware's own storage stack above it, natively: sdmem, sd_mount, sdmem_format, logsec, dosfat
// (FAT / exFAT), the DCF modules, fileif, and the file tasks FILECLBK, FILEFGND and DCFPROC_SUB. On a body whose MODELS
// entry runs it (card_fs native: E143, E146, E147, E144, E139, E137, E142, E140, E125, E130, E133, E145, E134, E129,
// E132 and the E118 family's E122, E118 and E120: every body since 2026-10-30), at the seams src/fw/facts.mjs
// fileSystem reads in its firmware (with the evidence; STORAGE_E143 for the lab's build); a body that did not run it
// would keep S-CARD's card without a file system (src/lab/camapp.mjs), its card_fs with the reason.
//
//   H-FILEINIT  the file system's bring-up (the boot task's call, storage.init) natively before the application starts:
//               its queues and semaphores, logsec's and the SD host's init, the file layer, the card driver's detect
//               states, and the tasks it starts (FILEFGND, DCFPROC_SUB and on some bodies a third, by the static ids
//               their starts read: storage.tasks); then FILECLBK, the file module's task, started (act_tsk; the boot's
//               start of it is not traced)
//   S-SDHOST    the SD host's registers (the board's pages, src/fw/board.mjs sd: both ports' and the GPIO page of the
//               card's pins and power) are lab-stub pages that keep what the firmware writes; the SD core's SD_INFO2
//               reads its clock-divider bit set, the one bit the host's set-up polls (I: TMIO's SCLKDIVEN, the bus
//               idle). No interrupt is ever raised: the UHS-II PHY's link-up wait runs out (about 120 ms of lab time),
//               as with a card without UHS-II, and the firmware falls back to the SD interface
//   S-SDPOWER   the SD driver's card supply request (storage.card_power), a synchronous send to a queue whose receiver
//               does not run in the lab (which task it is, ?), is answered 0 at its send (the send from that request
//               only; the E144 family's E144, E137, E142, E140, E125 and E130 meet it once at the bring-up, X; E143's,
//               E146's, E147's and E139's requests return before their send, X)
//   S-SDSWITCH  the SD driver's switch of a card line by a request to the sub-CPU (storage.card_switch: E118's,
//               whose request goes out over the sub-CPU's serial link, which the lab does not model; E122 and E120 set
//               a GIO pin), answered at its send: the request's callback is called with status 0, as the sub-CPU's
//               answer would have it called (I: that the sub-CPU answers 0), and the send returns 0. Without it the
//               driver's poll for the callback slept 1 ms at a time for good (X: E118's bring-up, to the 2,000,000-call limit)
//   S-SDCARD    the card (src/lab/sdcard.mjs: an 8 GiB SDHC card, or the host's capacity, SDXC above 32 GiB) at the
//               SD command layer (storage.command): each command the firmware sends is answered there, its response,
//               its data and its status written into the command (at its fields, storage.command_fields: the E118
//               family's lie 4 to 12 bytes lower than E143's) and its completion called at once, as the layer itself
//               does for a busy port; sd_mount's card init, the transfers and the format run natively above it.
//               On a body with the second slot's facts (src/fw/models.mjs card_fs.second_slot: E143, E146, E139,
//               E134, E125; fact 'card.slots', src/fw/facts.mjs cardSlots, docs/hle-gaps/4.8.md 4.8.12) the lab has two
//               card slots, and
//               each command goes to the card of its port (the command's port index, storage.slots.port): the first
//               slot's card to port 0, the second slot's to port 1, an empty slot answering nothing. The second slot
//               is empty unless the host gives a second card (env.card2, node's OM_EMU_CARD2 / OM_EMU_CARD2_SIZE) or
//               the Player's card input puts one in; it is never the first slot's card (refused). Each slot's
//               card-detect pin follows its card: the SD driver's detect (storage.slots.detect) reads the body IO
//               expander's input shadow, which the expander's task fills from the chip, whose pin the card switch's
//               level is (H-IOEXPTASK, src/lab/ioexpchip.mjs); with ioexp_task off no task fills it (S-IOEXP,
//               src/lab/power.mjs) and the lab writes the pin's bit there, 0 with a card in the slot and 1 without
//               (D: the detect answers "no card" for a pin that does not read 0); and its card switch, the same pin
//               as UI_IN names it (I), is at the no-card level in S-KEYBITS' image (src/lab/play.mjs). On E139, E134
//               and E125 (since 2026-11-22, docs/hle-gaps/4.8.md 4.8.17) the detect reads that UI_IN level alone (D), so
//               the switch in S-KEYBITS' image is the slot's detect and no pin is written. On the other bodies the
//               one card answers every port and no pin is written, as before.
//               A card has a lock switch (sdcard.mjs locked; the host's holder's locked at the start, or the Player's
//               card input while the card is out), which only the slot's contact reads: where src/fw/facts.mjs
//               cardProtect finds the pin the SD driver's write-protect read asks for (fact 'card.protect': E143,
//               E146, E147), the lab sets it with the card in the slot, 1 for a locked card (D: the read answers
//               protected for a pin that is not 0), and all else is the firmware's own (docs/hle-gaps/4.8.md 4.8.50):
//               sdmem's card init marks the card, its write commands end with 0x1410 and send the card nothing. On
//               the other bodies a locked card is refused
//   S-SASICFILE (E134, src/fw/models.mjs card_fs.slave_file; since 2026-12-01, docs/hle-gaps/4.8.md 4.8.31) the second
//               slot's card is the slave ASIC's: the file layer sends drive 1's requests to the slave over its
//               mailbox and moves the data over CCI, so port 1 gets no command; src/lab/sasicfile.mjs answers them
//               with the second slot's card
//   S-FSNAND    the file system's NAND area (storage.nand.area: 512 KiB of NAND on E143, 384 or 256 KiB of the E144
//               family's flash, the E118 family's two file-layer records in flash) behind its access
//               (storage.nand.access): it reads erased (0xff) on a camera that
//               never saved it (the lab's NAND and flash are not modelled), and the firmware's writes are kept for the
//               session. On a body whose AF library keeps an area for the starry sky AF (starNand: E143, E146, E147,
//               128 KiB) that one as well: erased, its byte sum does not hold, and the library starts from a cleared
//               table, as on a camera that never saved one
//   S-ALBM      the album manager's per-drive init (where the rule finds one) returns at once: ALBM_MAIN, which it
//               would start, sends its first request to the image engine (0x5048ee61 on E143, a kind 14 fill on the
//               imgpro unit 0x9c600000, whose model S-IMGPRO the IRQ attach of camapp 3's H-IMGPROINIT serves only
//               after the mount: docs/hle-gaps/4.3a.md 4.3.1), and the movie module it asks does not run
//   S-RECFILE   (on no body since 2026-11-16: REC_FILE runs natively in its task from REC_IMAGE's packet on all 19,
//               src/lab/rec.mjs) the picture's file at a release's
//               END_SHOOTING_PICTURE
//               (src/lab/camapp.mjs S-CARD),
//               the JPEG the capture pipeline would hand REC_FILE, which does not run: a JPEG the lab encodes
//               (src/lab/jpeg.mjs: S-SCENE's frame at the capture, each 8 x 8 block its mean, or a black frame). On a
//               build whose recorder the rule reads (fact 'recorder', src/fw/facts.mjs; E144 and E148 until REC_FILE
//               ran natively there, 2026-11-10: no body since) the file is
//               recorded as REC_FILE's modules record one (record()): their requests, sent to the file module, which
//               runs each natively: the camera's clock read for the time stamp, the fnode of the next DCF number (its
//               name from the stamp's month and day, the folder made where it is new), the cluster reservation, the
//               chain write of the bytes, the directory entry and the fnode's registration in the DCF database, whose
//               counts and next number then follow the picture in the same session. Elsewhere the file module's own
//               file requests (mkdir, fopen 'wb', fwrite in chunks, fclose; the FlashAir configuration writer's calls)
//               put the JPEG at the DCF name the numbering mount gave (folder 100: C:\DCIM\100OMSYS or 100OLYMP, file
//               P1010001.JPG and on; the DCF module's initial names, storage.names, D), and the DCF database learns of
//               the file at the next mount
//   S-MOVFILE   (every ported body; since 2026-12-24, docs/hle-gaps/4.3.md 4.3.81, docs/model-survey.md finding 203) a movie
//               recording's .MOV file, which the AVM movie recorder writes on the camera and which does not run here
//               (write_movie below; the file's content src/lab/movfile.mjs)
//   S-CARD      (the insertion) the media control's requests on a card insertion, sent to the file module's queue as
//               the HLS media layer would send them (it does not run in the lab; which requests it sends, and in which
//               order, is I): the FAT mount; on a card with no file system the format (the request Card Formatting
//               makes, I) and the mount again; the DCF process's card-in and list commands; the DCF numbering mount,
//               which leaves the drive mounted (the drive status's bit 0x1000). With a card in the second slot (a
//               body whose second slot the lab models) and no media manager, the manager's own request for drive
//               1, the DCF numbering mount alone (insert_second; control camapp 3's manager sends it itself, X).
//               The same at a runtime insertion
//               (src/lab/media.mjs S-MEDIA), and at a removal the DCF process's card out; after a format from the menu
//               the DCF numbering mount again, for the next file number (src/lab/media.mjs S-MDACTRL; on the bodies
//               whose application runs the media control itself S-MDAEND). With the first slot empty at the start
//               (the card holder's out) none: the media manager sends an empty slot's port nothing (X, the second
//               slot under control camapp 3)
import { FirmwareError, where, disasm, runtime } from './hle.mjs';
import { LabError } from './errors.mjs';
import { pack } from '../util/bytes.mjs';
import { RTOS } from './rtos.mjs';
import { K_CFLUSH } from './menu.mjs';
import { strictCacheFlush } from '../core/mem.mjs';
import { STUB } from './display.mjs';
import { SdCard, SECTOR, NO_RESPONSE } from './sdcard.mjs';
import { A, MODEL, MODEL_INFO, ON_LAB_MODEL, fact } from '../fw/model.mjs';
import { FACTS } from '../fw/ports.mjs';
import { RecFile, REC_NATIVE } from './rec.mjs';
import { SlaveFile } from './sasicfile.mjs';
import { pieces } from './movfile.mjs';
import { openCardFs, cardDevice, CardFsError } from './cardfs.mjs';
import { ALBUM_FILE, ALBUM_COUNT_AT } from './playindex.mjs';
import { BOARD } from '../fw/board.mjs';
import { valueAt, STORAGE_E143, STORAGE_LIB, CARD_DETECT_E143, CARD_SLOTS_E143, CARD_PROTECT_E143, RECORDER_E143, MEDIA_LIB } from '../fw/facts-const.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

class StorageError extends FirmwareError {}
// The card slots of a body with the second slot's facts (docs/hle-gaps/4.8.md 4.8.12, D): slot n is drive n, the SD host's
// port n (the drive-to-port map 0x508accba gives 0 and 1 themselves) and the file layer's letter 'C' + n (0x508a8149,
// X for C and D); the detect pin's level without a card (the detect answers 1, no card, for a pin that does not read
// 0, 0x508b0859); the drive status of a slot whose detect answers so (0x508a835f)
const CPU_VIEWS = 0x40000000;          // the CPU's views of the DRAM lie above (0x60000000, 0xa0000000 and their mirrors)
const SLOTS = 2;
export const SECOND = 1;
const PIN_NO_CARD = 1, PIN_LOCKED = 1;
export const DRIVE_NO_CARD = 1;
const MODULE_EVENT_POST = 0x50025095;      // E143's module event post (mediaFacts)

// The facts of this body's file system, or null where its MODELS entry does not run it (card_fs, each body's with its
// reason): the seams src/fw/facts.mjs fileSystem reads (fact 'storage'), the storage library's own numbers
// (STORAGE_LIB there, with their evidence), the card driver's detect table (fact 'card.detect'), its board's SD host
// pages (src/fw/board.mjs sd), the HLS side (src/lab/media.mjs) where the entry gives it, and REC's recorder (fact
// 'recorder', null where the rule reads none)
function storageFacts() {
  const cf = MODEL_INFO.card_fs;
  if (!cf?.native) return null;
  const f = fact('storage', STORAGE_E143);
  if (!f) throw new StorageError(`${MODEL}: src/fw/models.mjs card_fs is native but src/fw/facts.mjs fileSystem found no file system`);
  const { drive, ...lib } = STORAGE_LIB;
  return { ...f, ...lib, names: { ...f.names, drive }, detect: fact('card.detect', CARD_DETECT_E143).table, host: BOARD.sd, hls: cf.hls === 'rule' ? mediaFacts() : cf.hls ?? null,
    recorder: fact('recorder', RECORDER_E143) ?? null, slots: cf.second_slot ? slotFacts() : null, protect: protectFacts(), slave: cf.slave_file ?? null };
}
// The slots' write-protect pins, null on a body whose build the rule reads none in (src/fw/facts.mjs cardProtect)
const protectFacts = () => (ON_LAB_MODEL ? CARD_PROTECT_E143 : valueAt(FACTS[MODEL] ?? {}, 'card.protect') ?? null);
// The second card slot where the MODELS entry gives it (card_fs.second_slot): the rule's facts (src/fw/facts.mjs
// cardSlots, fact 'card.slots'; a body whose forms the rule does not read has none, and fact() throws here)
// (pins null: a body whose detect reads UI_IN's level alone, E139, E134 and E125, docs/hle-gaps/4.8.md 4.8.17)
function slotFacts() {
  const f = fact('card.slots', CARD_SLOTS_E143);
  if ((f.detect.pins !== null && f.detect.pins.length !== SLOTS) || f.detect.switches.length !== SLOTS) throw new StorageError(`${MODEL}: src/fw/facts.mjs cardSlots read ${f.detect.pins?.length} card-detect pins and ${f.detect.switches.length} switches, want ${SLOTS}`);
  return f;
}
// The HLS side where the rule reads it (card_fs.hls 'rule': the E118 family and the E144 family but E148):
// src/fw/facts.mjs mediaHls (fact 'media') with the library's numbers (MEDIA_LIB) and the module event post, the
// port's place of E143's 0x50025095 (the post S-LONGTIMER publishes through on every body). No S-MDACTRL part: the
// application starts the media control itself there (src/lab/media.mjs S-MDAEND). The MODELS entry's card_fs.cab adds
// what the rule does not read: the copy all's command (copy_all, E139 and E125); card_fs.hls_second the second slot's
// media kind (E134, docs/hle-gaps/4.8.md 4.8.34), whose card switch is the one the SD driver's detect names for port 1
// (card.slots), so that S-MEDIA takes the second slot's change at run time
function mediaFacts() {
  const m = fact('media', undefined), second = MODEL_INFO.card_fs.hls_second ?? null;
  if (!m) throw new StorageError(`${MODEL}: src/fw/models.mjs card_fs.hls is 'rule' but src/fw/facts.mjs mediaHls read no HLS media side`);
  if (second && (m.slots.length !== 1 || !MODEL_INFO.card_fs.second_slot)) throw new StorageError(`${MODEL}: src/fw/models.mjs card_fs.hls_second wants the rule's one slot (${m.slots.length}) and the second slot's facts (card_fs.second_slot)`);
  return { ...m, mount: { ...m.mount, ...MEDIA_LIB.mount }, switch_event: MEDIA_LIB.switch_event, publish: A(MODULE_EVENT_POST), ctrl: null,
    cab: { ...m.cab, ...MEDIA_LIB.cab, ...MODEL_INFO.card_fs.cab },
    ...(second ? { slots: [...m.slots, { kind: second.kind, switch: slotFacts().detect.switches[SECOND] }] } : {}) };
}
export const STORAGE = storageFacts();
// Why a slot's card cannot be locked in the lab on this body (drive 0 or 1), or null
export function lockRefusal(drive = DRIVE) {
  if (!STORAGE?.hls) return `${MODEL} has no card with its HLS media side in the lab (src/fw/models.mjs card_fs.hls)`;
  if (!STORAGE.protect) return `the rule reads no write-protect pin in ${MODEL}'s build (src/fw/facts.mjs cardProtect), so a locked card is not modelled there`;
  if (!STORAGE.protect.pins[drive]) return `${MODEL}'s write-protect read has no pin for slot ${drive + 1}`;
  return null;
}
// a card's lock switch as its holder kept it (env.card's, env.card2's locked, set at a session's end below; undefined:
// the card's own state); a locked card on a body with no pin for its slot is refused
export function holderLock(host, card, drive = DRIVE) {
  if (card && host?.locked !== undefined) card.locked = host.locked;
  if (card?.locked && lockRefusal(drive) !== null) throw new StorageError(`S-SDCARD: a locked card in slot ${drive + 1}: ${lockRefusal(drive)}`);
  return card;
}

const OLYQEWR = [...RTOS].find(([, n]) => n === 'OlyQeWr')[0];
const ALLOW = 0x100, NALLOW = 32, PRESET = 0x400, NPRESET = 128;   // the lab stub's tables (src/dev/stub.mjs)
const WAI = 4, REQUEST_SLICE_MS = 5, REQUEST_LIMIT_MS = 10000, FOREVER = -1 >>> 0;
const DRIVE = 0, DRIVE_MOUNTED = 0x1000;
const DCF_CARD_IN = 1, DCF_LISTS = 3;
// the DCF process's command 5, a picture's fnode by its index (from 1) in the drive's list: {u16 5, u16 drive, u32 the
// index, the fnode back at +8, u16 1 at +12}, as the fnode getter 0x50874bc9 sends it from another task (D)
const DCF_FNODE = 5, DCF_FNODE_AT = 8, DCF_FNODE_FLAG = 1;
const ERASED = 0xff, WRITE_CHUNK = 32768;
const SWITCH_BYTE = 16;           // S-SDSWITCH: the request's switch byte (src/fw/facts.mjs fileSystem card_switch, D)
// the word of the lab's FILECLBK messages, its low half a count; a reply of REQUEUE puts the message back on the queue
// (`cmp 0xfff0,d0` at the reply's caller, docs/hle-gaps/4.8.md 4.8.8, D)
const REQUEST_TAG = 0x4C41 << 16, REQUEUE = 0xFFF0;
// S-RECFILE's REC requests (record(); STORAGE_LIB rec, src/fw/facts.mjs; D from E143's recorder 0x519f9dd7 and the
// builders it calls, unless tagged). The DCF block (64 bytes, 0x519f9df5; kept from the open to the registration):
// +2 drive, +4 the folder's 8.3 name with 'xxx' for its number (0x5054a903), +16 and +20 the file's time stamp
// (0x5054a922, 0x5054a92a), +32 flags (0 for a JPEG, 0x5054a93c), the fnode back at +24 (0x50879108). The fnode:
// +8 its folder's dnode, +12 its name's eight letters (0x5087a253: the file letter, the stamp's month in hex, its
// day, the number), +20 its extension (0x5054a9b8), +38 its number, +44 the first cluster and +48 the size
// (0x5054aeaa, 0x5054aeb0), +86 flags, +88 its DCF kind (0x5054aea4); the dnode: +8 its 8.3 name, +22 its number,
// +28 its directory's cluster, +32..+47 its entry's place (0x50872238). The reservation's block: +4 3, +6 drive,
// +16 the size, +36 the mode, the first cluster back at +0 (0x5088885c..0x50888880). The chain write's (116 bytes):
// +6 drive, +8 the cluster, +12 the sector in it, +16 the sectors, +20 the buffer, +28 the mode, +32 the cluster, +36
// the bytes (0x5054aa8d..0x5054aad5). The entry's (100 bytes): +4 4, +6 drive, +8 the folder's cluster, +16 the name
// (eight letters and the extension's word), +20 the mode, +24 the size, +32 and +36 the stamp, +40 the first cluster,
// +46 the attribute (0x20, an archive), +84.. the dnode's entry place (0x5054adda..0x5054ae30)
const REC = {
  block: 64, chain: 116, entry: 100, folder: 'xxx', drive: 2, folder_name: 4, stamp: [16, 20], flags: 32, fnode: 24,
  // (+89 the fnode's attribute: bit 0 the DCF edit's lock, 0x50872e87, read by the media API's attribute 0x503fdd28)
  f: { dnode: 8, name: 12, ext: 20, number: 38, cluster: 44, size: 48, stamp: 52, flags: 86, kind: 88, attr: 89 },
  d: { name: 8, number: 22, cluster: 28, place: 32 },
  // the reservation's modes: 2 first, then 0 where it finds no cluster (0x5087e21a, from 0x5054a9e3); the entry's
  // flag of a JPEG recorded in mode 2 (fnode +86 bit 2, 0x5054ad8a)
  reserve_op: 3, modes: [2, 0], flag_mode2: 4, entry_op: 4, archive: 0x20,
};
// S-MOVFILE: the movie recorder's requests to the DCF number module at a recording's end (src/fw/facts.mjs movieFile):
// the register's op in its block, and the op and code that cancel the fnode of a file it removed
const MOV_REGISTER_OP = 2, MOV_CANCEL = { op: 8, code: 56 };
const SECTORS = (bytes) => Math.ceil(bytes / SECTOR);   // 0x50880d1c's 512-byte form (the port state's +168 0, X)
// the FAT time stamp of a clock record {u16 year, month, day, hour, minute, second} (0x5012ba46)
const fatStamp = ([y, mo, d, h, mi, s]) => ((y - 1980) << 25 | mo << 21 | d << 16 | h << 11 | mi << 5 | s >> 1) >>> 0;
// ... and a stamp's day [year, month, day]
const fatDay = (v) => [1980 + (v >>> 25), v >>> 21 & 15, v >>> 16 & 31];
const CLOCK_RECORD = 10, CLOCK_STATUS = 8;

// The NAND area of the starry sky AF, by the AF library's own load of it (D; E143, E146 and E147 have the one place, the
// other 16 none): `movbu (loaded),d0; cmp 0,d0; bne`, two calls for the area's address and size, each `mov imm32,d0;
// retf`, and the read (the NAND access's operation 0x10200) into the library's buffer. A byte sum the firmware checks
// and clears the table on follows. {at, size}, or null where the image has no such place; throws for more than one
export function starNand(image) {
  const found = [], u32 = (o) => (image[o] | image[o + 1] << 8 | image[o + 2] << 16 | image[o + 3] << 24) >>> 0;
  const LOAD = [0xFC, 0xA8, null, null, null, null, 0xA0, 0x00, 0xC9, null], READ = [0x99, 0xFC, 0xA0, null, null, null, null, 0xFC, 0xCD, 0x00, 0x02, 0x01, 0x00];
  const is = (o, form) => form.every((v, k) => v === null || image[o + k] === v);
  // a call at o that saves nothing (dd rel32 00 00, cd rel16 00 00) of a `mov imm32,d0; retf`: {value, end}
  const getter = (o) => {
    const n = image[o] === 0xDD ? 7 : image[o] === 0xCD ? 5 : 0;
    if (!n || image[o + n - 2] || image[o + n - 1]) return null;
    const f = o + (n === 7 ? u32(o + 1) | 0 : (image[o + 1] | image[o + 2] << 8) << 16 >> 16);
    return image[f] === 0xFC && image[f + 1] === 0xCC && image[f + 6] === 0xDE ? { value: u32(f + 2), end: o + n } : null;
  };
  for (let o = image.indexOf(0xFC); o >= 0; o = image.indexOf(0xFC, o + 1)) {
    if (!is(o, LOAD)) continue;
    const at = getter(o + LOAD.length), size = at && image[at.end] === 0xF1 && image[at.end + 1] === 0xE2 ? getter(at.end + 2) : null;
    if (size && is(size.end, READ)) found.push({ at: at.value, size: size.value });
  }
  if (found.length > 1) throw new StorageError(`S-FSNAND: ${found.length} loads of the starry sky AF's NAND area, want one`);
  return found[0] ?? null;
}

export class Storage {
  // session: the PlaySession; f: STORAGE. The card: the host's (env.card: {open() -> SdCard, save(card), out}; the
  // players' kept one, src/lab/cardkeep.mjs), else a blank one for the session. The holder's out (true: the first
  // slot is empty) is the slot's state between sessions, as the last session left it (close()) or as the host starts
  // it (a session with no card: host/session.mjs --no-card): the card stays out of the slot at the next start, as a
  // camera powered on without its card
  constructor(session, f) {
    this.s = session; this.lab = session.lab; this.f = f;
    this.host = this.lab.env.card ?? null;
    this.card = this.host ? this.host.open() : new SdCard();
    this.card_start = { sectors: this.card.sectors, blank: this.card.data.size === 0 };    // before the insertion's format (the session log)
    if (this.host?.out) this.card.remove(); else this.card.insert();
    holderLock(this.host, this.card);
    // the second slot (f.slots: a body with its facts), empty unless the host gives its card (env.card2: {open() ->
    // SdCard or null, save(card)}) or the Player's card input puts one in (put_card); its own state, as the first
    // slot's below (inserted: held(), its mount request sent and no removal since)
    this.second = f.slots ? { host: this.lab.env.card2 ?? null, card: null, mounted: false, removals: 0, insertions: 0, formatted: false, dcf: null,
      next_file: null, drive_status: null, inserted: false } : null;
    this.card2_start = session.card2 ? { sectors: session.card2.sectors, blank: session.card2.data.size === 0 } : null;
    if (this.second) this.put_card(session.card2 ?? null);         // (the session opened the host's, play.mjs)
    this.port_commands = [0, 0];   // S-SDCARD: the commands of each port
    this.pins = null;              // the card-detect pins' levels the lab wrote (f.slots), checked at each later write
    this.locks = null;             // the write-protect pins' levels likewise (f.protect)
    this.lock_preset = null;       // the stub's preset of an SoC write-protect pin's word, once a card was locked
    this.nand = new Uint8Array(f.nand.area[1]).fill(ERASED);
    this.nand_writes = 0;
    this.star_nand = undefined;    // the starry sky AF's area {at, bytes} (starNand), or null: from the first access outside
    this.log = [];                 // [kind, detail] of every stand-in action at the bring-up and the insertion
    this.commands = 0;             // SD commands answered
    this.flushes = 0;              // K-CFLUSH calls from the file system answered
    this.powered = 0;              // S-SDPOWER: the card supply requests answered
    this.switches = 0;             // S-SDSWITCH: the card line's requests answered
    this.fileclbk = null;          // FILECLBK's task id
    this.mounted = false;          // the drive status's mount bit after the insertion (false while the card is out)
    this.removals = 0;             // runtime removals and insertions (src/lab/media.mjs)
    this.insertions = 0;
    this.formatted = false;        // the insertion formatted the card
    this.dcf = null;               // the DCF numbering mount's next folder and file
    this.next_file = null;         // S-RECFILE: the next picture's file number
    this.files = [];               // S-RECFILE: the pictures' files written, {path, size}
    this.drive_status = null;
    this.slave = null;             // S-SASICFILE (f.slave: E134), from the bring-up
    this.tag = 0;                  // the lab's dosfat requests read by the reply: the last one's tag and its status
    this.reply = null;
    // REC_FILE natively where the body gives rec_native (src/lab/rec.mjs; MODELS), in S-RECFILE's place
    this.rec = REC_NATIVE ? new RecFile(this) : null;
  }
  // H-FILEINIT, H-FILECLBK, S-SDHOST, S-SDCARD, S-FSNAND, S-ALBM, then the insertion (S-CARD); in the play bring-up,
  // before the application starts
  bring_up() {
    const lab = this.lab, f = this.f;
    this.install_host();
    lab.hook(f.command, (h, r) => this._command(h, r), 'S-SDCARD');
    const nand = (prev) => (h, r) => this._nand(h, r, prev);
    if (this.s.nand_ctl) { /* S-NANDCTL (nandctl.mjs) runs the access itself */ }
    else if (lab.hooks.has(runtime(f.nand.access))) lab.wrap(f.nand.access, nand, `${lab.hooks.get(runtime(f.nand.access))[1]}, S-FSNAND`);
    else lab.hook(f.nand.access, nand(null), 'S-FSNAND');
    if (f.card_power !== null) {
      const { send, ret } = f.card_power, power = (prev) => (h, r) => {
        if (r.mdr >>> 0 !== runtime(ret)) return prev(h, r);
        const b = lab.sim.read(r.a0 >>> 0, 4);
        this.powered += 1;
        this.log.push(['power', `the card's supply request {${b[1]}, ${b[2]}, ${b[3]}}: answered`]);
        return h.finish(r, { d0: 0 });
      };
      if (lab.hooks.has(runtime(send))) lab.wrap(send, power);   // (the hook keeps its name)
      else lab.hook(send, power((h, r) => lab.passthrough(r)), 'S-SDPOWER');
    }
    if (f.card_switch) {
      const { send, ret, callback } = f.card_switch, sw = (prev) => (h, r) => {
        if (r.mdr >>> 0 !== runtime(ret)) return prev(h, r);
        const req = r.a0 >>> 0, on = lab.sim.read(req + SWITCH_BYTE, 1)[0], id = lab.sim.read(req, 2);
        this.switches += 1;
        this.log.push(['switch', `the card line's request ${id[0] | id[1] << 8} (switch ${on}): answered`]);
        return h.finish_after(r, callback, { a0: req, d0: 0 });
      };
      if (lab.hooks.has(runtime(send))) lab.wrap(send, sw);
      else lab.hook(send, sw((h, r) => lab.passthrough(r)), 'S-SDSWITCH');
    }
    if (f.album_init !== null) lab.hook(f.album_init, (h, r) => { this.log.push(['albm', `drive ${r.d0 & 0xFF}: not started`]); h.finish(r, { d0: 0 }); }, 'S-ALBM');
    lab.wrap(K_CFLUSH, (prev) => (h, r) => {
      if (disasm(r.mdr) !== f.cflush) return prev(h, r);
      this.flushes += 1;
      strictCacheFlush();                               // (the data-cache model's, as every caller menu.mjs answers)
      return h.finish(r);
    }, 'K-CFLUSH');
    // the tasks the bring-up starts, by their static ids (the words of the image the starts read)
    const entries = new Map([...lab.nk.tasks()].map(([t, [e]]) => [t, e]));
    const tids = f.tasks.map((w) => { const b = lab.sim.read(w, 2); return b[0] | b[1] << 8; });
    for (const t of tids) {
      if (!entries.has(t)) throw new StorageError(`H-FILEINIT: the bring-up starts task ${t}, which is not a static task`);
      lab.lt.allow.add(entries.get(t));
    }
    if (f.slots) this.detect_pins();                                 // before logsec's init asks the detect
    this.protect_pins();                                             // and before the card's init asks the lock switch
    // S-SASICFILE: the second slot's card behind the slave ASIC (E134; src/lab/sasicfile.mjs)
    if (f.slave && this.second) this.slave = new SlaveFile(this, f.slave).install();
    lab.call(f.init, null, null, null, 2000000);
    for (const t of tids) this._task(entries.get(t), 'H-FILEINIT');
    this.s.settle('H-FILEINIT');
    lab.lt.allow.add(f.fileclbk.entry);
    const tid = this._tid(f.fileclbk.entry, 'H-FILECLBK');
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== 0) throw new StorageError(`H-FILECLBK: act_tsk(${tid}) = ${rc}`);
    this.fileclbk = tid;
    this.s.settle('H-FILECLBK');
    if (!this.idle()) throw new StorageError(`H-FILECLBK: FILECLBK (task ${tid}) is not waiting on its queue after its start`);
    // an empty first slot: no insertion's requests (the firmware's media manager sends an empty slot's port nothing at
    // its start, X: the second slot under control camapp 3, docs/hle-gaps/4.8.md 4.8.12), the drive left as the bring-up
    // left it
    if (this.card.present) this.insert();
    else {
      this.drive_status = this.status_word();
      this.log.push(['drive', `the first slot is empty: no insertion; status ${h8(this.drive_status)}`]);
    }
    // the second slot's card where no media manager runs: control camapp 3's mounts it itself at its start (X)
    if (this.second?.card?.present && !this.s.opts?.camapp_native_tra) this.insert_second();
  }
  // The second slot's card (null: none): never the first slot's, nor a card that shares its sector store
  put_card(card) {
    if (!this.second) throw new StorageError(`${MODEL}: no second card slot in the lab (src/fw/models.mjs card_fs.second_slot)`);
    if (card !== null && (card === this.card || card.data === this.card.data)) throw new StorageError('S-SDCARD: the second slot\'s card is the first slot\'s (the same card or the same sector store): each slot takes a card of its own');
    this.second.card = card;
  }
  // the card of a slot (null: an empty second slot) and the slot's state (the first slot's fields are this object's)
  card_of(drive) { return drive === DRIVE ? this.card : this._slot(drive).card; }
  _slot(drive) {
    if (drive === DRIVE) return this;
    if (drive !== SECOND || !this.second) throw new StorageError(`${MODEL}: drive ${drive} is no card slot of the lab`);
    return this.second;
  }
  // S-SDCARD's card-detect pins: each slot's bit of the body IO expander's input shadow (f.slots.detect.pins), 0 with a
  // card in the slot. With ioexp_task off the expander's driver does not run (S-IOEXP) and its words are the lab's: a
  // bit that no longer holds what the lab wrote was written by the firmware, and the session stops. A body whose detect
  // reads UI_IN's level alone (pins null: E139, E134, E125) has no pin: its detect follows the card switches' levels in
  // S-KEYBITS' image, which the session sets (play.mjs card_switch). With H-IOEXPTASK (the default) the pins are the
  // chip's, which the card switches' levels move (play.mjs gio_push), and the driver fills the shadow: checked here,
  // nothing written
  detect_pins() {
    const sim = this.lab.sim, pins = this.f.slots.detect.pins;
    if (pins === null) return;
    if (this.s.ioexp_task) {
      pins.forEach(([word, bit], i) => {
        const level = this.card_of(i)?.present ? 0 : PIN_NO_CARD;
        if (((sim.u32(word) >>> bit) & 1) !== level) throw new StorageError(`S-SDCARD: slot ${i + 1}'s card-detect pin (${h8(word)} bit ${bit}) reads ${1 - level} in the IO expander's input shadow, not its card's ${level}`);
      });
      return;
    }
    if (this.pins) pins.forEach(([word, bit], i) => {
      if (((sim.u32(word) >>> bit) & 1) !== this.pins[i]) throw new StorageError(`S-SDCARD: slot ${i + 1}'s card-detect pin (${h8(word)} bit ${bit}) no longer reads ${this.pins[i]}: the firmware wrote the IO expander's input shadow`);
    });
    this.pins = pins.map(([word, bit], i) => {
      const level = this.card_of(i)?.present ? 0 : PIN_NO_CARD, w = sim.u32(word) >>> 0;
      sim.write(word, pack('<I', level ? w | 1 << bit : w & ~(1 << bit)));
      return level;
    });
  }
  // S-SDCARD's write-protect pins (f.protect, src/fw/facts.mjs cardProtect): each slot's reads 1 with a locked card in
  // the slot, else 0 (an empty slot's level on the camera is ?; the driver reads the pin only at a card's init). Three
  // places: the body IO expander's input shadow (E143, E146), beside the card-detect pins and checked as they are; with
  // H-IOEXPTASK the chip's pins, whose change the driver reads into the shadow itself (play.mjs card_input: before the
  // card switch's push, whose settle runs it; protect_check after it); E147's a word of the SoC's in S-SDHOST's GPIO
  // page, a preset of the lab stub from the first locked card on (without one the word reads as before)
  lock_level(drive) { const c = drive === DRIVE ? this.card : this.second?.card; return c?.present && c.locked ? PIN_LOCKED : 0; }
  protect_pins() {
    const p = this.f.protect, sim = this.lab.sim;
    if (!p) return;
    const want = p.pins.map((_, i) => this.lock_level(i));
    if (p.expander === null) {
      const [[word, bit]] = p.pins;
      if (this.lock_preset === null && !want[DRIVE]) return;
      this.lock_preset ??= this._stub_free(PRESET, NPRESET, 16);
      sim.write(STUB + PRESET + 16 * this.lock_preset, pack('<IIII', word, want[DRIVE] << bit, 0, 1));
    } else if (this.s.ioexp_task) p.expander.forEach((pin, i) => this.s.ioexp_task.chip.set_pin(pin, want[i]));
    else {
      if (this.locks) this.protect_check(this.locks, 'the firmware wrote the IO expander\'s input shadow');
      p.pins.forEach(([word, bit], i) => {
        const w = sim.u32(word) >>> 0;
        if (((w >>> bit) & 1) !== want[i]) sim.write(word, pack('<I', want[i] ? w | 1 << bit : w & ~(1 << bit)));
      });
    }
    this.locks = want;
  }
  protect_check(want = this.locks, why = 'the IO expander\'s driver did not read its chip\'s pin') {
    if (!this.f.protect?.expander || !want) return;
    this.f.protect.pins.forEach(([word, bit], i) => {
      if (((this.lab.sim.u32(word) >>> bit) & 1) !== want[i]) throw new StorageError(`S-SDCARD: slot ${i + 1}'s write-protect pin (${h8(word)} bit ${bit}) does not read ${want[i]}: ${why}`);
    });
  }
  // the SD driver's own card detect of a slot's port, natively: 0 a card in the slot
  detect(drive) { return this.lab.call(this.f.slots.detect.fn, { d0: drive }, null, null, 200000).d0 & 0xFFFF; }
  // S-SDHOST: the pages in the stub's allow table and the polled bit in its presets, in their first free entries
  install_host() {
    const sim = this.lab.sim, free = (base, n, size) => this._stub_free(base, n, size);
    for (const [page, size] of this.f.host.pages) sim.write(STUB + ALLOW + 12 * free(ALLOW, NALLOW, 12), pack('<III', page, size, 1));
    for (const [addr, value] of this.f.host.idle) sim.write(STUB + PRESET + 16 * free(PRESET, NPRESET, 16), pack('<IIII', addr, value, 0, 1));
  }
  _stub_free(base, n, size) {
    for (let i = 0; i < n; i++) if (!(this.lab.sim.u32(STUB + base + size * i + size - 4) & 1)) return i;
    throw new StorageError(`S-SDHOST: the lab stub's table at +0x${base.toString(16)} is full`);
  }
  _tid(entry, who) {
    const tids = [...this.lab.nk.tasks()].filter(([, [e]]) => e === entry).map(([t]) => t);
    if (tids.length !== 1) throw new StorageError(`${who}: ${tids.length} static tasks with entry ${h8(entry)}, want one`);
    return tids[0];
  }
  _task(entry, who) {
    const tid = this._tid(entry, who), st = this.lab.nk.state(tid) & 0xF;
    if (st !== WAI && st !== 2) throw new StorageError(`${who}: task ${tid} (${h8(entry)}) is in state 0x${st.toString(16)} after the init, not started`);
    return tid;
  }
  // FILECLBK waits on its queue with no message in hand
  idle() {
    const lab = this.lab, t = this.fileclbk;
    return (lab.nk.state(t) & 0xF) === WAI && !lab.nk.timed_waiters().includes(t) && lab.sim.u32(this.f.fileclbk.busy) === 0;
  }
  // One message to the file module's queue, with no reply queue (FILECLBK replies to queue 0 with nothing), and lab
  // time runs in slices until FILECLBK waits on its queue again; word: the message's word; returns the parameter
  // block's bytes and the lab time it took
  request(code, param, size, label, who = 'S-CARD', word = 0) {
    const lab = this.lab, s = this.s;
    const payload = lab.alloc(pack('<IIII', 0, word, code, param), 4);
    const desc = lab.alloc(pack('<II', payload, 16), 4);
    const r = lab.call(OLYQEWR, { d0: this.f.fileclbk.queue, d1: FOREVER, a0: desc }, null, null, 2000000);
    if (r.d0 !== 0) throw new StorageError(`${who}: ${label}: OlyQeWr to the file module's queue = ${r.d0 | 0}`);
    const t0 = lab.lab_time();
    for (;;) {
      s.settle(`${who} ${label}`);
      if (this.idle()) break;
      if (lab.lab_time() - t0 > REQUEST_LIMIT_MS * 1e6) throw new StorageError(`${who}: ${label}: FILECLBK still busy after ${REQUEST_LIMIT_MS} ms of lab time`);
      lab.elapse(REQUEST_SLICE_MS, `${who} ${label}`);
    }
    const ms = Math.round((lab.lab_time() - t0) / 1e5) / 10;
    return [lab.sim.read(param, size), ms];
  }
  // A dosfat request: its error, in the block where dosfat stores it (storage.fat_error, +48), else the status
  // FILECLBK replies with (the E118 family's dosfat does not store it, docs/hle-gaps/4.8.md 4.8.8, D)
  _fat(code, label, who) {
    const blk = this.lab.alloc(new Uint8Array(128), 4);
    this.lab.sim.write(blk + 4, pack('<HH', 0, DRIVE));
    const at = this.f.fat_error;
    let b, ms, err;
    if (at !== null) {
      [b, ms] = this.request(code, blk, 128, label, who);
      err = b[at] | b[at + 1] << 8;
    } else ({ status: err, ms } = this.ask(code, blk, 128, label, who));
    this.log.push([label, `error 0x${err.toString(16)} after ${ms} ms`]);
    return err;
  }
  // A request and the status FILECLBK replies with (a0 the message, d0 its status), observed while the request is
  // out: its word is the tag. Returns {status, bytes (the block's), ms}
  ask(code, blk, size, label, who) {
    const lab = this.lab, reply = this.f.fileclbk.reply, tag = (REQUEST_TAG | (this.tag = (this.tag + 1) & 0xFFFF)) >>> 0;
    let bytes, ms;
    this.reply = null;
    lab.observe(reply, (l, r) => {
      if (l.sim.u32((r.a0 >>> 0) + 4) === tag && (r.d0 & 0xFFFF) !== REQUEUE) this.reply = r.d0 & 0xFFFF;
    }, 'obs-fileclbk-reply');
    try { [bytes, ms] = this.request(code, blk, size, label, who, tag); } finally { lab.hooks.delete(runtime(reply)); }
    if (this.reply === null) throw new StorageError(`${who}: ${label}: FILECLBK made no reply`);
    return { status: this.reply, bytes, ms };
  }
  // A request one of the firmware's own API functions posts to the file module, with the API's reply queue (the
  // application's event task takes the reply there): call() makes the call natively and returns the API's token, the
  // word of the message it posted (0xf0000000 | slot << 16, the sender 0x503eb960, D). FILECLBK's reply to that word
  // is observed, and lab time runs in slices until FILECLBK waits on its queue again. Returns {status, ms}
  api_request(call, label, who) {
    const lab = this.lab, s = this.s, reply = this.f.fileclbk.reply, seen = [];
    if (!this.idle()) throw new StorageError(`${who}: ${label}: FILECLBK is busy before the request`);
    lab.observe(reply, (l, r) => { if ((r.d0 & 0xFFFF) !== REQUEUE) seen.push([l.sim.u32((r.a0 >>> 0) + 4) >>> 0, r.d0 & 0xFFFF]); }, 'obs-fileclbk-reply');
    let token;
    const t0 = lab.lab_time();
    try {
      token = call();
      for (;;) {
        s.settle(`${who} ${label}`);
        if (this.idle()) break;
        if (lab.lab_time() - t0 > REQUEST_LIMIT_MS * 1e6) throw new StorageError(`${who}: ${label}: FILECLBK still busy after ${REQUEST_LIMIT_MS} ms of lab time`);
        lab.elapse(REQUEST_SLICE_MS, `${who} ${label}`);
      }
    } finally { lab.hooks.delete(runtime(reply)); }
    const mine = seen.filter(([word]) => word === token);
    if (mine.length !== 1) throw new StorageError(`${who}: ${label}: ${mine.length} replies of FILECLBK to the API's token ${h8(token)} (replies to ${seen.map(([w]) => h8(w)).join(', ') || 'none'})`);
    return { status: mine[0][1], ms: Math.round((lab.lab_time() - t0) / 1e5) / 10 };
  }
  // The insertion's requests (S-CARD); at runtime (who S-MEDIA) the card is S-SDCARD's again before them
  insert(who = 'S-CARD', drive = DRIVE) {
    if (drive !== DRIVE) return this.insert_second(who);
    const f = this.f, c = f.codes;
    if (!this.card.present) throw new StorageError(`${who}: the insertion's requests with the card out of the slot`);
    let err = this._fat(c.mount, 'mount', who);
    if (err === f.unformatted) {
      // a locked card is not formatted: sdmem's writes end with 0x1410 (D), so the insertion's format would fail
      if (this.card.locked) throw new StorageError(`${who}: the card is locked and has no file system ${MODEL}'s firmware takes (mount 0x${err.toString(16)}): the firmware cannot format it, and the lab's first slot runs no unformatted card (S-CARD)`);
      // a card kept in a file (src/lab/cardkeep.mjs, or a scripted session's --card FILE, host/card.mjs fileCard) with
      // anything on it is the user's: never formatted without the user, as the session's end would write it back
      if (this.host?.file && this.card.data.size) throw new StorageError(`${who}: ${MODEL}'s firmware does not take the file system on the kept card ${this.host.file} (mount 0x${err.toString(16)}), and the insertion would format it: the card is left as it is (start with another card, or a blank one)`);
      err = this._fat(c.format, 'format', who);
      if (err !== 0) throw new StorageError(`${who}: the format returned 0x${err.toString(16)}`);
      this.formatted = true;
      err = this._fat(c.mount, 'mount', who);
    }
    if (err !== 0) throw new StorageError(`${who}: the FAT mount returned 0x${err.toString(16)}`);
    for (const [cmd, label] of [[DCF_CARD_IN, 'dcf card in'], [DCF_LISTS, 'dcf lists']]) this._dcf(cmd, label, who);
    this.renumber(who);
    this.drive_status = this.status_word();
    this.mounted = (this.drive_status & DRIVE_MOUNTED) !== 0;
    this.log.push(['drive', `status ${h8(this.drive_status)}`]);
    if (!this.mounted) throw new StorageError(`${who}: the drive status after the insertion is ${h8(this.drive_status)}, not mounted (0x1000)`);
  }
  // The second slot's insertion: the one request the firmware's media manager sends for the slot's mount, the DCF
  // numbering mount of drive 1 (X under control camapp 3: FILECLBK 0x31 {0, drive 1} from the API sender and no
  // other request for the drive; docs/hle-gaps/4.8.md 4.8.12), which mounts the volume and reads the card's lists itself.
  // A card with no file system stays as the manager leaves it, not formatted and not mounted (X: the drive status
  // 0x8704, the media status's bit 2); Card Formatting from the menu formats it
  insert_second(who = 'S-CARD') {
    const st = this.second;
    if (!st?.card?.present) throw new StorageError(`${who}: drive ${SECOND}: the insertion's request with no card in the second slot`);
    this.renumber(who, SECOND);
    this.refresh(SECOND);
    // A card whose first sector holds a partition table (the MBR's 0x55aa) is one the firmware's mount takes (X: E139,
    // E134 and E125 here, test/test_slot2_rule.mjs; E143 and E146 in test_storage.mjs --slot2's two cards). Left
    // unmounted, the drive's file requests went a way the lab does not run (as E134's went to the slave ASIC over CCI
    // before S-SASICFILE, docs/hle-gaps/4.8.md 4.8.29, 4.8.31), so the session stops here rather than show the card
    // unmounted
    const mbr = st.card.data.get(0);
    if (!st.mounted && mbr && mbr[510] === 0x55 && mbr[511] === 0xaa) {
      throw new StorageError(`${who}: drive ${SECOND}: the firmware left the second card unmounted (drive status ${h8(st.drive_status)}, ${this.port_commands[SECOND]} commands on its port) though it holds a partition table: its file requests do not reach the lab's card`);
    }
    st.inserted = true;
    this.log.push(['drive', `drive ${SECOND}: status ${h8(st.drive_status)}${st.mounted ? '' : ', not mounted'}`]);
  }
  // A slot the insertion's requests went to, with no removal since (S-MEDIA's removal): the first slot's card
  // mounted; the second slot's sent its mount request (insert_second), mounted or left unmounted by the firmware (a
  // card with no file system)
  held(drive) { return drive === DRIVE ? this.mounted : this._slot(drive).inserted; }
  // The second slot's state as the firmware has it now (control camapp 3: its media manager mounts and unmounts the
  // slot itself): the drive status read natively
  refresh(drive = SECOND) {
    const st = this._slot(drive);
    st.drive_status = this.status_word(drive);
    st.mounted = st.drive_status !== DRIVE_NO_CARD && (st.drive_status & DRIVE_MOUNTED) !== 0;
    return st;
  }
  // A DCF process command {u16 command, u16 drive}
  _dcf(cmd, label, who, drive = DRIVE) {
    const lab = this.lab, prm = lab.alloc(pack('<HHIII', cmd, drive, 0, 0, 0), 4);
    const [, ms] = this.request(this.f.codes.dcf, prm, 16, label, who);
    this.log.push([label, `${drive === DRIVE ? '' : `drive ${drive}: `}detect state ${lab.sim.read(this.f.detect + 2 * drive, 2)[0]} after ${ms} ms`]);
  }
  // A file of the DCF database by its index (from 1 to the table's total, movies too: docs/model-survey.md finding 203):
  // {folder, number, attr, kind, path, fnode} from its fnode (kind: its DCF kind, REC.f.kind; attr: its byte
  // +89, whose bit 0 is the DCF edit's lock, the picture's protection; date: the day of its directory entry's stamp,
  // +52, X: E143 and E144 with stamps of six days, +56 the same) and its folder's dnode, or null where the DCF process
  // answers none
  fnode(index, who = 'S-CARD', drive = DRIVE) {
    const lab = this.lab, sim = lab.sim, prm = lab.alloc(new Uint8Array(16), 4);
    sim.write(prm, pack('<HHI', DCF_FNODE, drive, index));
    sim.write(prm + 12, pack('<H', DCF_FNODE_FLAG));
    const { status } = this.ask(this.f.codes.dcf, prm, 16, 'dcf fnode', who);
    const fn = status === 0 ? sim.u32(prm + DCF_FNODE_AT) >>> 0 : 0, dn = fn ? sim.u32(fn + REC.f.dnode) >>> 0 : 0;
    if (!dn) return null;
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    const text = (a, n) => String.fromCharCode(...sim.read(a, n)).replace(/[\0 ].*$/s, '');
    const path = `DCIM/${text(dn + REC.d.name, 8)}/${text(fn + REC.f.name, 8)}.${text(fn + REC.f.ext, 3)}`;
    return { folder: u16(dn + REC.d.number), number: u16(fn + REC.f.number), attr: sim.read(fn + REC.f.attr, 1)[0], kind: sim.read(fn + REC.f.kind, 1)[0], path, fnode: fn, date: fatDay(sim.u32(fn + REC.f.stamp) >>> 0) };
  }
  // The short-movie albums on the cards, which the album manager would answer (it does not run, S-ALBM): the count byte
  // of its file, read from each card's own sectors, 0 where a card has none (playindex.mjs ALBUM_FILE). Both slots'
  // together: the manager answers for the slot played, and the one use of a count above 0 is to refuse the view. A
  // volume or a path to the file that does not hold together is an error by the card's name: what the manager answers
  // there is not read
  albums() {
    let n = 0;
    for (const [slot, card] of [this.card, this.second?.card].entries()) {
      if (!card?.present || !card.data.size) continue;
      let f;
      try { f = openCardFs(cardDevice(card), { read: true }).head(ALBUM_FILE); } catch (e) {
        if (!(e instanceof CardFsError)) throw e;
        throw new StorageError(`S-PLAYSEQ: the short-movie albums' file ${ALBUM_FILE} of the card in slot ${slot + 1} cannot be read: ${e.message}`);
      }
      if (f && f.bytes.length > ALBUM_COUNT_AT) n += f.bytes[ALBUM_COUNT_AT];
    }
    return n;
  }
  // The DCF numbering mount: the next folder and file (S-RECFILE's names)
  renumber(who, drive = DRIVE) {
    const lab = this.lab, blk = lab.alloc(pack('<HH', 0, drive), 4), st = this._slot(drive);
    lab.sim.write(blk + 4, new Uint8Array(124));
    const [b, ms] = this.request(this.f.codes.number, blk, 48, 'dcf number', who);
    st.dcf = { folder: b[42] | b[43] << 8, file: b[44] | b[45] << 8 };
    st.next_file = st.dcf.file;
    this.log.push(['dcf number', `${drive === DRIVE ? '' : `drive ${drive}: `}next folder ${st.dcf.folder}, file ${st.dcf.file} after ${ms} ms`]);
  }
  // S-MEDIA's removal: the card is out of the slot (S-SDCARD answers nothing), then the DCF process's card out and
  // sdmem's card info cleared (the next mount initialises the card again)
  remove(who = 'S-MEDIA', drive = DRIVE) {
    const st = this._slot(drive), of = drive === DRIVE ? '' : `drive ${drive}: `;
    this._dcf(this.f.card_out, 'dcf card out', who, drive);
    // the drive's sdmem card info cleared: the request's +0 u16 is its drive (D: the clear, src/fw/facts.mjs
    // STORAGE_LIB card_info's handler, maps it to its port)
    const blk = new Uint8Array(128);
    blk[0] = drive;
    const req = this.lab.alloc(blk, 4);
    const [b] = this.request(this.f.card_info, req, 64, 'sdmem card info', who);
    this.log.push(['sdmem card info', `${of}status 0x${(b[60] | b[61] << 8).toString(16)}`]);
    st.drive_status = this.status_word(drive);
    st.mounted = false;
    if (drive !== DRIVE) st.inserted = false;
    st.removals += 1;
    this.log.push(['drive', `${of}status ${h8(st.drive_status)}`]);
  }
  // A fileif request (storage.fileif, src/fw/facts.mjs STORAGE_LIB): the block's result word
  fileif(code, args, label) {
    const prm = this.lab.alloc(pack('<IIIII', 0, ...[...args, 0, 0, 0, 0].slice(0, 4)), 4);
    const [b] = this.request(code, prm, 4, label);
    return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0;
  }
  cstr(text) {
    const b = new Uint8Array(text.length + 1);
    for (let i = 0; i < text.length; i++) b[i] = text.charCodeAt(i);
    return this.lab.alloc(b, 4);
  }
  // S-RECFILE: the picture's bytes to a file of the DCF; returns {path, size, folder, number} (record() also the
  // cluster, the stamp and the clock record)
  // drives: the slots the firmware's save settings name (camapp.mjs record_cards: one, or both for the double-slot
  // record), mode the save mode (setting 1129) REC's packet carries; the second slot's only where REC_FILE records
  // natively. Returns the first drive's file (each one's is in files)
  write_picture(bytes, drives = [DRIVE], mode = 0) {
    if (drives.some((d) => d !== DRIVE) && !this.rec) throw new StorageError(`S-RECFILE: a picture for drive ${drives.join(' and ')}: the lab records on the second slot only where REC_FILE runs natively (src/fw/models.mjs rec_native)`);
    return this.rec ? this.rec_picture(bytes, drives, mode) : this.f.recorder ? this.record(bytes) : this.fileif_picture(bytes);
  }
  // REC_FILE natively (src/lab/rec.mjs): its file on each drive, with the header REC_IMAGE's header maker builds
  rec_picture(bytes, [drive, drive2] = [DRIVE], mode = 0) {
    const files = this.rec.record(bytes, drive, drive2, mode);
    return files && this.rec_files(files, drive, drive2);                          // (null: it waits for the PC; undefined: none was made)
  }
  rec_files(files, drive = DRIVE, drive2 = drive) {
    for (const [i, file] of files.entries()) {
      // (a RAW picture's one or two files name their drive: both on the first)
      this._slot(file.drive ?? (i ? drive2 : drive)).next_file = file.number + 1;
      this.files.push(file);
      this.log.push(['rec', `${file.path}: ${file.size} bytes (header ${file.header}) from cluster ${file.cluster}, dated '${file.date}'`]);
    }
    return files[0];
  }
  rec_layout() { return REC; }       // the fnode's and the dnode's fields (src/lab/rec.mjs)
  // S-RECFILE where the rule reads the build's recorder: the file as REC_FILE's modules record one (the recorder
  // E143 0x519f9dd7), each of its requests to the file module (REC; STORAGE_LIB rec) with REC's block, which FILECLBK
  // runs natively; the recorder's lock (0x5054a850) is not taken, nothing else records in the lab. The camera's
  // clock read (fact recorder.time) gives the time stamp; the fnode of the next DCF number (open: dcfnum op 1, which
  // makes the folder where it is new and names the file by the stamp's month and day), its extension; the
  // reservation of the file's first cluster (mode 2, then 0 where it finds none); the chain write of the bytes from
  // it (dosfat op 4; the bytes padded with 0 to whole sectors, the size the bytes'); the directory entry in the
  // fnode's folder; the fnode's kind, first cluster and size, and its registration (dcfnum op 2: the DCF database's
  // counts, its next number). A status not 0 stops the session (the recorder would cancel the fnode, 0x519f9ea7: its
  // error path is not modelled)
  record(bytes) {
    const lab = this.lab, sim = lab.sim, f = this.f, c = f.rec.codes, who = 'S-RECFILE';
    const ok = (code, blk, size, label) => {
      const { status } = this.ask(code, blk, size, label, who);
      if (status !== 0) throw new StorageError(`${who}: ${label}: FILECLBK's status 0x${status.toString(16)}`);
    };
    const cstr = (text, n) => { const b = new Uint8Array(n); for (let i = 0; i < text.length; i++) b[i] = text.charCodeAt(i); return b; };
    const text = (a, n) => String.fromCharCode(...sim.read(a, n)).replace(/[\0 ]+$/, '');
    // the time stamp: the camera's clock read into the time record
    const rec = lab.alloc(new Uint8Array(CLOCK_RECORD), 4);
    lab.call(f.recorder.time, { a0: rec }, null, null, 2000000);
    const t = sim.read(rec, CLOCK_RECORD), date = [t[0] | t[1] << 8, t[2], t[3], t[4], t[5], t[6]], stamp = fatStamp(date);
    // the fnode
    const blk = lab.alloc(new Uint8Array(REC.block), 4);
    sim.write(blk + REC.drive, pack('<H', DRIVE));
    sim.write(blk + REC.folder_name, cstr(`${REC.folder}${f.names.folder}`.padEnd(11), 12));
    for (const at of REC.stamp) sim.write(blk + at, pack('<I', stamp));
    ok(c.open, blk, REC.block, 'dcf open');
    const fn = sim.u32(blk + REC.fnode) >>> 0, dn = fn ? sim.u32(fn + REC.f.dnode) >>> 0 : 0;
    if (!fn || !dn) throw new StorageError(`${who}: dcf open: fnode ${h8(fn)}, its folder ${h8(dn)}`);
    sim.write(fn + REC.f.ext, cstr(f.names.ext, 4));
    // the first cluster
    const res = lab.alloc(new Uint8Array(48), 4);
    let cluster = 0, mode;
    for (mode of REC.modes) {
      sim.write(res, new Uint8Array(48));
      sim.write(res + 4, pack('<HH', REC.reserve_op, DRIVE));
      sim.write(res + 16, pack('<I', bytes.length));
      sim.write(res + 36, pack('<I', mode));
      ok(c.reserve, res, 48, 'reserve');
      if ((cluster = sim.u32(res) >>> 0) !== 0) break;
    }
    if (!cluster) throw new StorageError(`${who}: reserve: no free cluster`);
    // the bytes
    const sectors = SECTORS(bytes.length), data = new Uint8Array(sectors * SECTOR);
    data.set(bytes);
    const chain = lab.alloc(new Uint8Array(REC.chain), 4);
    sim.write(chain + 6, pack('<HIIII', DRIVE, cluster, 0, sectors, lab.alloc(data, 64)));
    sim.write(chain + 28, pack('<III', mode, cluster, bytes.length));
    ok(c.write, chain, REC.chain, 'chain write');
    // the directory entry
    const name = lab.alloc(new Uint8Array(12), 4);
    sim.write(name, sim.read(fn + REC.f.name, 8));
    sim.write(name + 8, sim.read(fn + REC.f.ext, 4));
    const entry = lab.alloc(new Uint8Array(REC.entry), 4), place = sim.read(dn + REC.d.place, 16);
    const pl = (o) => place[o] | place[o + 1] << 8 | place[o + 2] << 16 | place[o + 3] << 24;
    sim.write(entry + 4, pack('<HHIII', REC.entry_op, DRIVE, sim.u32(dn + REC.d.cluster), 0, name));
    sim.write(entry + 20, pack('<IIIIII', mode, bytes.length, 0, stamp, stamp, cluster));
    sim.write(entry + 46, Uint8Array.of(REC.archive));
    // the dnode's entry place (0x50872238): its +12, +0 | 0x4000, +2 | 0x8000, +4, +8
    sim.write(entry + 84, pack('<IHHII', pl(12), (place[0] | place[1] << 8 | 0x4000), (place[2] | place[3] << 8 | 0x8000), pl(4), pl(8)));
    if (mode === REC.modes[0]) { const fl = sim.read(fn + REC.f.flags, 2); sim.write(fn + REC.f.flags, pack('<H', (fl[0] | fl[1] << 8) | REC.flag_mode2)); }
    ok(c.entry, entry, REC.entry, 'directory entry');
    // the registration
    sim.write(fn + REC.f.kind, Uint8Array.of(f.rec.kind));
    sim.write(fn + REC.f.cluster, pack('<II', cluster, bytes.length));
    ok(c.register, blk, REC.block, 'dcf register');
    const folder = sim.read(dn + REC.d.number, 2), num = sim.read(fn + REC.f.number, 2);
    const file = { path: `${f.names.drive}:\\DCIM\\${text(dn + REC.d.name, 11)}\\${text(fn + REC.f.name, 8)}.${f.names.ext}`, size: bytes.length,
      folder: folder[0] | folder[1] << 8, number: num[0] | num[1] << 8, cluster, stamp, clock: { date, status: t[CLOCK_STATUS] | t[CLOCK_STATUS + 1] << 8 } };
    this.next_file = file.number + 1;
    this.files.push(file);
    this.log.push(['recfile', `${file.path}: ${file.size} bytes from cluster ${cluster} (mode ${mode}), stamped ${date.join('-')}`]);
    return file;
  }
  // S-RECFILE elsewhere: the picture's bytes to its DCF file through fileif; returns {path, size, folder, number}
  fileif_picture(bytes) {
    const { fileif: c, names: n } = this.f, lab = this.lab;
    if (this.next_file === null || this.next_file > 9999) throw new StorageError(`S-RECFILE: no DCF file number (${this.next_file})`);
    const dcim = `${n.drive}:\\DCIM`, dir = `${dcim}\\${this.dcf.folder}${n.folder}`;
    const path = `${dir}\\${n.file}${String(this.next_file).padStart(4, '0')}.${n.ext}`;
    for (const d of [dcim, dir]) this.fileif(c.mkdir, [this.cstr(d)], 'mkdir');    // a folder that exists: an error result, no change
    const fp = this.fileif(c.open, [this.cstr(path), this.cstr('wb')], 'fopen');
    if (!fp) throw new StorageError(`S-RECFILE: fopen(${path}, wb) failed`);
    for (let o = 0; o < bytes.length; o += WRITE_CHUNK) {
      const part = bytes.subarray(o, Math.min(bytes.length, o + WRITE_CHUNK));
      const n2 = this.fileif(c.write, [lab.alloc(part, 64), 1, part.length, fp], 'fwrite');
      if (n2 !== part.length) throw new StorageError(`S-RECFILE: fwrite of ${part.length} bytes to ${path} wrote ${n2}`);
    }
    const rc = this.fileif(c.close, [fp], 'fclose');
    if (rc !== 0) throw new StorageError(`S-RECFILE: fclose(${path}) = ${rc}`);
    const file = { path, size: bytes.length, folder: this.dcf.folder, number: this.next_file };
    this.next_file += 1;
    this.files.push(file);
    return file;
  }
  // S-MOVFILE: a recording's file on a drive, in the movie recorder's own steps (F: fact 'movie_file', src/fw/facts.mjs
  // movieFile, or 'movie_second_file', movieSecondFile, whose opening takes the index as an argument): its opening of the
  // first file, natively (the next DCF number's fnode, the folder where it is new, the path), the bytes through the file
  // module's file requests, then its completion: the file opened again to fill the
  // fnode's cluster and size, the fnode's kind, its registration in the DCF database. make(): the file's {size, runs}
  // (src/lab/movfile.mjs), asked for before the opening: what it throws leaves no fnode open. Returns {path, size, folder, number}, or null, with the reason logged, where the firmware
  // opens none or the card is full: the file is then removed and its fnode cancelled, as the completion does with a
  // recording too short (I: a camera ends the recording before the card is full and keeps the file)
  write_movie(F, drive, make) {
    const { lab, f } = this, sim = lab.sim, c = f.fileif, who = 'S-MOVFILE', codes = f.rec.codes;
    const status = (code, op, label) => {
      sim.write(F.block, pack('<H', op));
      const st = this.ask(code, F.block, REC.block, label, who).status;
      if (st !== 0) throw new StorageError(`${who}: ${label}: FILECLBK's status 0x${st.toString(16)}`);
    };
    const mov = make();
    const path = lab.alloc(new Uint8Array(REC.block), 4), u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    if (F.index !== null) sim.write(F.index, Uint8Array.of(0));                    // (its start's store: the first file)
    if (F.drive !== null) sim.write(F.drive, Uint8Array.of(drive));
    const rc = lab.call(F.open, F.index !== null ? { a0: path } : { d0: 0, d1: 0, a0: path } /* the path 0, the file 0 */, null, null, 2000000).d0 & 0xFFFF;
    this.s.settle(who);
    if (rc !== 0) { this.log.push(['movfile', `the recorder's opening of a file on drive ${drive} answers 0x${rc.toString(16)}: no file`]); return null; }
    const fn = sim.u32(F.block + REC.fnode) >>> 0, dn = fn ? sim.u32(fn + REC.f.dnode) >>> 0 : 0, raw = sim.read(path, REC.block);
    const name = String.fromCharCode(...raw.subarray(0, raw.indexOf(0)));
    if (!fn || !dn || !name) throw new StorageError(`${who}: the opening answers 0 with the fnode ${h8(fn)}, its folder ${h8(dn)}, the path ${JSON.stringify(name)}`);
    const number = u16(fn + REC.f.number);
    const kind = () => sim.write(fn + REC.f.kind, Uint8Array.of(F.kind));
    const fp = this.fileif(c.open, [path, this.cstr('wb')], 'fopen');
    let done = 0;
    if (fp) {
      const mem = lab.alloc(new Uint8Array(WRITE_CHUNK), 64);
      for (const part of pieces(mov.runs, WRITE_CHUNK)) {
        sim.write(mem, part);
        const n = this.fileif(c.write, [mem, 1, part.length, fp], 'fwrite');
        done += n;
        if (n !== part.length) break;
      }
      const rcc = this.fileif(c.close, [fp], 'fclose');
      if (rcc !== 0) throw new StorageError(`${who}: fclose(${name}) = ${rcc}`);
    }
    if (done !== mov.size) {
      if (fp) lab.call(F.remove, { a0: path }, null, null, 2000000);
      kind();
      status(MOV_CANCEL.code, MOV_CANCEL.op, 'dcf cancel');
      this._slot(drive).next_file = number + 1;                                    // (a cancelled fnode's number is not given again, X)
      this.log.push(['movfile', `${name}: ${fp ? `${done} of ${mov.size} bytes fit on the card` : 'fopen failed'}: no file`]);
      return null;
    }
    const again = this.fileif(c.open, [path, this.cstr('rb')], 'fopen');
    const filled = again ? lab.call(F.fill, { a0: fn, a1: again }, null, null, 2000000).d0 & 0xFFFF : -1;
    if (again) this.fileif(c.close, [again], 'fclose');
    if (filled !== 0) throw new StorageError(`${who}: ${name}: the fnode's fill from the file answers ${filled}`);
    kind();
    status(codes.register, MOV_REGISTER_OP, 'dcf register');
    const file = { path: name, size: mov.size, folder: u16(dn + REC.d.number), number };
    this._slot(drive).next_file = file.number + 1;
    this.files.push(file);
    return file;
  }
  // the file layer's drive status, natively
  status_word(drive = DRIVE) { return this.lab.call(this.f.status, { d0: drive }, null, null, 200000).d0 >>> 0; }
  // S-SDCARD: one SD command answered by the card
  _command(h, r) {
    const sim = this.lab.sim, c = r.a0 >>> 0, L = this.f.command_fields;
    const code = sim.u32(c + L.code), arg = sim.u32(c + L.arg), buf = sim.u32(c + L.buffer), count = sim.u32(c + L.count), bsize = sim.u32(c + L.block);
    // the card of the command's port where the lab has two slots (an empty slot answers nothing); else the one card
    let card = this.card;
    if (this.f.slots) {
      const p = sim.read(c + this.f.slots.port, 2), port = p[0] | p[1] << 8;
      if (port >= SLOTS) throw new StorageError(`S-SDCARD: a command for port ${port} from ${where(r.mdr)}: the lab has the ports of ${SLOTS} card slots`);
      card = this.card_of(port);
      this.port_commands[port] += 1;
    }
    const x = card ? card.exec(code, arg, count, bsize) : { status: NO_RESPONSE };
    this.commands += 1;
    if (x.status === 0) {
      sim.write(c + L.resp, pack('<IIII', ...x.resp));
      // (the host's DMA takes a bus address: a pool of MM's below the DRAM's views, where a High Res Shot's file is made,
      // docs/hle-gaps/4.3.md 4.3.97, is there for it and not for the CPU; before the OM-1 that pool lies past the DRAM)
      const dma = sim.m?.devices.bus, bus = buf < CPU_VIEWS || dma?.backs(buf) ? dma : null, pool = (n) => !!bus?.span(buf, n);
      if (x.data) { const b = x.data.subarray(0, Math.min(x.data.length, count * bsize || x.data.length)); if (pool(b.length)) bus.write(buf, b); else sim.write(buf, b); }
      if (x.write) {
        const n = count * SECTOR, b = pool(n) ? new Uint8Array(n) : sim.read(buf, n);
        if (pool(n)) bus.read(buf, b);
        for (let i = 0; i < count; i++) card.writeSector(arg + i, b.subarray(SECTOR * i, SECTOR * (i + 1)));
      }
    }
    sim.write(c + L.status, pack('<H', x.status));
    h.finish_after(r, disasm(sim.u32(c + 8)), { a0: c, d0: x.status });
  }
  // S-FSNAND: the NAND access for the file system's area: read (op f.nand.read) or write (f.nand.write) of d0 bytes
  // between a0 (memory) and a1 (flash); any other access stops the session
  _nand(h, r, prev = null) {
    const sim = this.lab.sim, { area: [base, size], read, write } = this.f.nand;
    const mem = r.a0 >>> 0, flash = r.a1 >>> 0, n = r.d0 >>> 0, op = r.d1 >>> 0, off = flash - base;
    if (off < 0 || off + n > size || (op !== read && op !== write)) {
      if (this.star_nand === undefined) { const w = starNand(this.lab.image); this.star_nand = w && { at: w.at, bytes: new Uint8Array(w.size).fill(ERASED) }; }
      const star = this.star_nand, to = star ? flash - star.at : -1;
      if (star && to >= 0 && to + n <= star.bytes.length && (op === read || op === write)) {
        if (op === read) sim.write(mem, star.bytes.subarray(to, to + n));
        else { star.bytes.set(sim.read(mem, n), to); this.nand_writes += 1; }
        this.log.push(['nand', `${op === read ? 'read' : 'write'} ${n} bytes of the starry sky AF's area at ${h8(flash)} from ${where(r.mdr)}`]);
        return h.finish(r, { d0: 0 });
      }
      if (prev) return prev(h, r);
      throw new StorageError(`S-FSNAND: NAND access 0x${op.toString(16)} of ${n} bytes at flash ${h8(flash)} from ${where(r.mdr)}: only the file system's area (${h8(base)}, ${size} bytes)${star ? ` and the starry sky AF's (${h8(star.at)}, ${star.bytes.length} bytes)` : ''} is modelled`);
    }
    if (op === read) sim.write(mem, this.nand.subarray(off, off + n));
    else { this.nand.set(sim.read(mem, n), off); this.nand_writes += 1; }
    this.log.push(['nand', `${op === read ? 'read' : 'write'} ${n} bytes at +0x${off.toString(16)} from ${where(r.mdr)}`]);
    h.finish(r, { d0: 0 });
  }
  // The card is at rest: FILECLBK waits with nothing in hand, no format or card change runs (media.mjs) and the
  // recorder's tasks, once started, wait for a picture or a sound memo (rec.mjs). False in a lab that can no longer be read
  settled() {
    const rec = this.rec;
    try {
      return this.fileclbk === null || (this.idle() && !this.s.camapp?.media?.busy()
        && (!rec?.started || (rec.waiting() && (!rec.image || rec.waiting(rec.image.task.id)) && rec.sound_tids.every((t) => rec.waiting(t)))));
    } catch (e) { if (!(e instanceof LabError)) throw e; return false; }
  }
  // the host keeps the card when the session ends, if the firmware wrote to it, and the first slot's state (out); a
  // host that keeps it in a file or a store (its unsettled(): src/lab/cardkeep.mjs, host/card.mjs fileCard) only at
  // rest, either slot's: a FAT cut in the middle of a write would take the place of the user's card
  _keep(host, card) {
    if (host.unsettled && card.dirty && !this.settled()) host.unsettled();
    else if (card.take_dirty()) host.save(card);
  }
  close() {
    if (this.host) this._keep(this.host, this.card);
    if (this.host) { this.host.out = !this.card.present; this.host.locked = this.card.locked; }
    const c2 = this.second?.card ?? null;
    if (c2 && this.second.host) { this._keep(this.second.host, c2); this.second.host.locked = c2.locked; }
  }
  take_log() { return this.log.splice(0); }
  // the slot at run time (a card input's record, src/lab/play.mjs)
  slot(drive = DRIVE) {
    const st = drive === DRIVE ? this : this.refresh(drive);    // (the second slot's as the firmware has it now)
    return { present: !!this.card_of(drive)?.present, ...(this.card_of(drive)?.locked && { locked: true }), mounted: st.mounted, removals: st.removals, insertions: st.insertions };
  }
  status() {
    return { mounted: this.mounted, formatted: this.formatted, dcf: this.dcf, drive_status: this.drive_status === null ? null : h8(this.drive_status),
      card: { kind: this.card.kind, sectors: this.card.sectors, stored: this.card.data.size, reads: this.card.reads, writes: this.card.writes },
      commands: this.commands, flushes: this.flushes, nand_writes: this.nand_writes, files: this.files.length, next_file: this.next_file,
      // the second slot, once it holds a card (a session with the default empty slot keeps the document it had)
      ...(this.second?.card ? { second: this.second_status() } : {}) };
  }
  second_status() {
    const st = this.second, card = st.card;
    return { present: card.present, mounted: st.mounted, formatted: st.formatted, dcf: st.dcf, drive_status: st.drive_status === null ? null : h8(st.drive_status),
      card: { kind: card.kind, sectors: card.sectors, stored: card.data.size, reads: card.reads, writes: card.writes }, commands: this.port_commands[SECOND],
      next_file: st.next_file };
  }
}
