// The card and the file system (src/lab/sdcard.mjs, src/lab/storage.mjs, refs/fat.mjs):
//   storageUnits    without firmware: every body's card_fs (src/fw/models.mjs: native, or not with its reason); the
//                   card's registers as the firmware reads them (CSD 2.0's C_SIZE at bits 69..48, the host's response
//                   words: bits 127..8; CRC7), its command state machine (CMD0, CMD8's pattern,
//                   ACMD41, CMD2, CMD3's RCA, CMD9, CMD7, CMD13's state, reads and writes, CMD6, ACMD13 / ACMD51, erase,
//                   UHS-II and unknown commands unanswered, out of range), the saved card's round trip and refusals,
//                   a card out of the slot and back (nothing answered while out; back in idle, its sectors kept); an
//                   SDXC card by its capacity (C_SIZE above 32 GiB, the SCR's SD_SECURITY 4, its AU), the size option
//                   (cardSectors) and the capacity limits, a 128 GiB card that stores only what is written and erases
//                   to its end by its stored sectors; the independent FAT reader on a FAT32 volume this test builds
//                   (MBR, BPB, FSInfo, a directory, a long name, a two-cluster file), with a looping chain and an
//                   exFAT volume refused; the independent exFAT reader (refs/exfat.mjs) on an exFAT volume this test
//                   builds (MBR type 0x07, the boot region and its checksum, the FAT, the allocation bitmap, a
//                   compressed up-case table, the label, a benign entry and a deleted set skipped, a contiguous
//                   directory and file, a two-name-entry file whose chain skips a cluster, its valid data length),
//                   each checksum and the name hash refused when wrong, a looping chain, a cluster the bitmap does
//                   not allocate and one it leaks reported; refs/volume.mjs picking the reader; the picture
//                   file's JPEG through the independent decoder (refs/jpeg.mjs): its size, sampling and block means;
//                   the independent Exif reader (refs/exif.mjs) on an APP1 this test builds, and its refusals; the
//                   menu walker (src/lab/menuwalk.mjs) on menus this test draws: the screen's texts, a list's rows,
//                   the cursor's row in both looks, the walks to the Format's Yes and their refusals
//   storageSession  (firmware) play sessions on the body of OM_EMU_MODEL (E143 by default; its card_fs native): the
//                   file system's bring-up and the card's insertion (H-FILEINIT, S-SDCARD, S-CARD) leave the drive
//                   mounted by the firmware's own path, on a blank card the firmware formatted itself; the card read
//                   independently (refs/fat.mjs): an MBR with one FAT32 partition, the firmware's boot sector (FAT32;
//                   on E143 'OM SYSTEM'), FSInfo's free count against the FAT's; the firmware's
//                   remaining shots and movie time from the card (the queries S-CARD answered before), smaller on a 4 GiB
//                   card; a saved card (env.card) mounts in the next session without a format, and a player keeps
//                   its card across a power cycle; S2 with the live view writes the picture's file (REC_FILE
//                   natively on every body, the clock set first; S-RECFILE where a body has no rec_native): its
//                   directory entry, size and bytes
//                   read back independently (natively the firmware's header, its Make, the body's Model and Exif
//                   version, dates, maker notes and thumbnail slot read by refs/exif.mjs (its length S-JPEGENC's
//                   thumbnail's where REC_IMAGE runs natively, else 0), then the lab's stream;
//                   REC_IMAGE's own task made it from S-RECREQ's packet: the encode in task 28 (S-JPEGENC from
//                   ImageParam's parameter set on; before it no error log: ImageParam's four sources find their
//                   buffers in the shot H-SHOTALLOC allocated, whose id, entry and record are checked, and its
//                   entry freed after the shot; the still path's coverage, STILL_PATH: CreateParam's calls, the create, its stage-table
//                   fill on a request with the picture mode's format word (E143 and E146 2: the still constructor;
//                   E147 at the creative dial's start, COLOR, 11: the extension's apply, the constructor and the
//                   second step's stub for bit 19, which the create sets), kind and option 0, the second step once,
//                   the other constructors and stubs, the library's run, its generic kind handler,
//                   TAKE's shot-record fill once (H-TAKEFILLS), takepic never, the per-shot EXIF fill once as the observers'
//                   control), the header area cleared by the imgpro unit's fill natively, REC_FILE's reply, pAlive
//                   cleared, the aspect from the setting and the ISO from the record's +38174 (REC_IMAGE's converter's
//                   answer at the rule's place for the Sv, its 320 for Sv 1706 the control), the EXIF set run
//                   natively once after IMG_PRECON's init (H-RECPRECON's, H-EXPINIT's on TAKE's native route; its
//                   resolution, zoom ratio and its conversions of the template's zero exposure in the file; a fresh block with the clock moved gets the new date from the set and
//                   none without it), H-TAKEFILLS and S-EXIFPRM in the list where they ran (on TAKE's native route
//                   neither, both counts 0; the same recorder as the stand-in route's lists both; 4.3.55), on E143,
//                   E146 and E147; on the E118 family REC_FILE's own four requests to the file module
//                   each answered 0, its own cluster allocation of the file's bytes and its reply taken, the whole
//                   stream after the header, the directory entry's stamp the clock's, then a second picture, PLAY
//                   and back and a third: the firmware's own numbers, counts, clusters and the FAT's free count
//                   follow each), the JPEG decoded
//                   (refs/jpeg.mjs) to the capture's block means, and the next session's DCF numbering mount and
//                   image count find it; where the body runs the HLS media side (card_fs.hls) Card Formatting from
//                   the menu (S-MDACTRL on E143, E146, E147 and E148; S-MDAEND where the application formats the card
//                   itself), the menu's path walked by what the firmware draws (src/lab/menuwalk.mjs): the card read
//                   back is freshly formatted, the counts reset and the application returns to the menu; the card out
//                   and back in (S-MEDIA): the drive unmounted and the screen without the counts, then mounted again
//                   by the firmware with the counts back
//   storageSdxc     (firmware) blank 64 and 128 GiB SDXC cards on the body of OM_EMU_MODEL: formatted and mounted by
//                   the firmware as exFAT, read back independently (refs/volume.mjs) and
//                   consistent, S2's file found with its bytes, the remaining shots counted; where the body runs the
//                   HLS media side, on a 64 GiB card Card Formatting from the menu (the volume formatted again with
//                   the file system it had, consistent, the counts reset) and the card out and in (unmounted, then
//                   mounted again without a format, the counts back); what the firmware chose (docs/hle-gaps/4.8.md
//                   4.8.6: the layout, the cluster size), the lab times and the counts are reported
//                   as notes
//   storageHls      (firmware, --hls) the HLS media side alone on the body of OM_EMU_MODEL (bin/test.mjs: E139 and
//                   E140, which have no --session run; the E118 and E144 families' line: Format from Card Setup, then
//                   S2's picture on the formatted card; the card out, the camera's no-card state, the card in, its
//                   count back, then S2's picture on it; E143's line: Card Formatting, the card out and in)
//   storageSlots    (firmware, --slot2) the second card slot on the body of OM_EMU_MODEL (card_fs.second_slot: E143,
//                   E146; docs/hle-gaps/4.8.md 4.8.12): with one card the SD driver's detect, the drive status and the
//                   media status give slot 2 empty, its port gets no command, S-CARD's media flags are 1 and 0, the
//                   firmware's remaining shots are 0 with the save slot at slot 2 and S2 makes no file there, and
//                   the first slot's card is refused for the second; with two cards both mount, each from its own
//                   card, the menu's movie Card Slot Settings row is enabled, S2's file lands on the card of the
//                   save slot (read back independently on that card alone), each card goes out and in while the
//                   camera runs; a blank card put into the empty slot stays unformatted (out and in again too) until
//                   Card Formatting formats it from the menu, and the player keeps it for its next session; the
//                   double-slot save modes record on both cards (Dual Same; Dual Independent on E143 and E146, with
//                   the slots' settings alike one image, different two, each card its own: docs/hle-gaps/4.8.md
//                   4.8.14, 4.8.20, 4.8.24, 4.8.28); on E143 under control camapp 3 the firmware's own media
//                   manager does the same: one card, its menu camapp 1's, a blank card in and out; two cards mounted
//                   by it, S2 on the second, the second out and in
//   node emu/test/test_storage.mjs [--session] [--sdxc] [--hls] [--slot2]      (no part named: the units)
import { SdCard, NO_RESPONSE, SECTOR, crc7, r2Words, cardImage, cardFromImage, cardSectors, memorySlot } from '../src/lab/sdcard.mjs';
import { FatVolume, mbrPartition } from '../refs/fat.mjs';
import { openCardFs } from '../src/lab/cardfs.mjs';
import { ExfatVolume } from '../refs/exfat.mjs';
import { openVolume } from '../refs/volume.mjs';
import { jpegOfFrame } from '../src/lab/jpeg.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { readExif, jpegSegments } from '../refs/exif.mjs';
import { recordOf, foldFile } from './test_exifold.mjs';
import { MODELS } from '../src/fw/models.mjs';
import { CamApp } from '../src/lab/camapp.mjs';
import { FACTS } from '../src/fw/ports.mjs';
import { screenTexts, rowsOf, bandColour, cursorOf, canvasOf, MenuWalk, TEXT_LAYER, CLEAR_COLOUR } from '../src/lab/menuwalk.mjs';

const throwsLike = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };
const cmd = (index, rt, acmd = false) => index | (acmd ? 0x40 : 0) | rt << 8;
// the remaining-shots and movie time queries (S-CARD's queries before: camapp.mjs SHOTS_QUERY, MOVIE_TIME_QUERY), at
// the model's addresses (A: src/fw/model.mjs)
export const cardQueries = (A) => ({ SHOTS: A(0x50419164), MOVIE: A(0x5042DA58) });
// ExposureTime, FNumber, ISO and FocalLength of a picture of the default scene (EV 12) where the lab converts the plan
// for the file (src/lab/rec.mjs exif_values; X, 2026-12-23, and the shooting screen's shutter, f-number and ISO on the
// same frame): the E144 family, the older bodies and E122 (its compensation dial at 0 EV; 1/100 F3.5 at +2.7) 1/250
// F5.6, E118's and E120's f-number rounded down, and the built-in lenses' wide end at 4.5 mm
const SHOWN = [[1, 250], [56, 10], 200, [25, 1]], SHOWN_E118 = [[1, 250], [50, 10], 200, [25, 1]], SHOWN_TG = [[1, 500], [28, 10], 100, [450, 100]];
const EXIF_SHOWN = {
  ...Object.fromEntries(['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133'].map((m) => [m, SHOWN])),
  E118: SHOWN_E118, E120: SHOWN_E118, E122: SHOWN, E145: SHOWN_TG, E129: SHOWN_TG, E132: SHOWN_TG,
};
// What each body's firmware writes in the file's Exif where REC_FILE runs natively (src/lab/rec.mjs): IFD0's Model
// and the Exif version (X, read by refs/exif.mjs and exiftool, 2026-11-08; the Model strings are in each image, D:
// E143 'OM-1' at body 0x76da8, E146 'OM-1MarkII' at 0x8c300, E147 'OM-3' at 0x74a84), the maker notes' 'OM SYSTEM'
// on all three; the E144 family's (X, 2026-11-10, refs/exif.mjs and exiftool): Make 'OM Digital Solutions', the maker
// notes 'OM SYSTEM' and an XMP segment after the Exif on E144 and E148, Make 'OLYMPUS CORPORATION', 'OLYMPUS' and no
// XMP on the six others; E130's, E133's and E129's (X, 2026-11-11, refs/exif.mjs and exiftool: the REC version before
// the family's, src/fw/facts.mjs recFileInline; the Model strings in each image, D: E130 'E-M10 Mark III' at body
// 0x60a74, E133 'E-PL9' at 0x589c0, E129 'TG-5' at 0x5cdd0), as the six; the E118 family's (X, 2026-11-10 with the
// header maker alone, 2026-11-11 with REC_FILE natively; refs/exif.mjs): the Make and Model the EXIF template's init
// takes from the settings store (the Model strings are in each image, D: E122 'PEN-F' at 0x6009698c, E118 'E-M5MarkII'
// at 0x600a8560, E120 'E-M10MarkII' at 0x600a5bec; E118's Make is not a string of its main block, X), the Exif version
// '0230', the maker notes' 'OLYMPUS' and no XMP on all three; E145's and E132's (X, 2026-11-16, refs/exif.mjs and
// exiftool: recFileQueue's inlined loop and recFileInline's destination record; the Model strings in each image, D:
// E145 'TG-7' at 0x5f420, E132 'TG-5K' at 0x5cda8), E145's as E144's (Make 'OM Digital Solutions', 'OM SYSTEM',
// XMP), E132's as the six (its maker notes' CameraType2 'TG-5')
const OM = { make: 'OM Digital Solutions', notes: 'OM SYSTEM', xmp: true }, OLY = { make: 'OLYMPUS CORPORATION', notes: 'OLYMPUS', xmp: false };
const EXIF_BODY = { E143: { model: 'OM-1', version: '0231', ...OM }, E146: { model: 'OM-1MarkII', version: '0231', ...OM }, E147: { model: 'OM-3', version: '0300', ...OM },
  E144: { model: 'OM-5', version: '0231', ...OM }, E148: { model: 'OM-5MarkII', version: '0300', ...OM }, E139: { model: 'E-M1MarkIII', version: '0231', ...OLY },
  E134: { model: 'E-M1X', version: '0231', ...OLY }, E137: { model: 'E-M5MarkIII', version: '0231', ...OLY }, E142: { model: 'E-P7', version: '0231', ...OLY },
  E140: { model: 'E-M10MarkIV', version: '0231', ...OLY }, E125: { model: 'E-M1MarkII', version: '0230', ...OLY },
  E130: { model: 'E-M10 Mark III', version: '0231', ...OLY }, E133: { model: 'E-PL9', version: '0231', ...OLY }, E129: { model: 'TG-5', version: '0231', ...OLY },
  E145: { model: 'TG-7', version: '0231', ...OM }, E132: { model: 'TG-5K', version: '0231', ...OLY },
  E122: { model: 'PEN-F', version: '0230', ...OLY }, E118: { model: 'E-M5MarkII', version: '0230', ...OLY, make: 'OLYMPUS IMAGING CORP.' },
  E120: { model: 'E-M10MarkII', version: '0230', ...OLY } };
// The still path below S2 where REC_IMAGE runs natively (docs/hle-gaps/4.3.md 4.3.12): what of it runs in one shot, per
// body, [what, address, runs]; each address's first instructions read on its body (D; E146's and E147's placed by the
// cross-build map). rec_ImgPro_CreateParam and its four calls, which fill the request's format word (+8), flags (+12)
// and kind byte and apply the request's extensions; the extensions' test, from CreateParam and from the release; the
// image library's create, the constructor its stage-table fill picks (through a stub) and the create's second step;
// ImageParam. The format word follows the shot record's picture mode (S-EXIFPRM writes it as TAKE's fill does, since
// 2026-11-14): E143 and E146 2 {0, 0, 2}, the still constructor, its stub and the constructor stub; E147 at the
// creative dial's start, COLOR, 11 {0, 0, 11}, for which the create sets the copy's bit 19 of the flags, so the fill
// takes the constructor for byte +8 1 or bit 19 and the second step its stub (E147 0x50496710, Caduceus' .hook_su),
// after E147's extension test passed for the picture mode 11 or 12 and its apply allocated the request's two buffers
// (with S-RECREQ's Command 16). Never run: the extension's apply on E143 and E146 (byte +8 is 0), the other
// constructors, the second step's call for the kind byte, the library's run and its generic kind handler (S-JPEGENC),
// TAKE's exposure-record fill (StlRdy1's), its shot-record fill (StlRdy2's), takepic (its AF maker-note fill stood in
// by S-AFMKNT), the lens fill and the third fill run once each, in H-TAKEFILLS (src/fw/facts.mjs takeExposure and
// takeFills, docs/hle-gaps/4.3.md 4.3.13; takepic since 2026-11-17, before it never). TAKE's shot allocation and its free run once each,
// under api_rec's calls that H-SHOTALLOC makes as the application's CapBuf_TakeBuff does (src/fw/facts.mjs takeShot;
// each body's pair read on its body, D). The per-shot EXIF fill inside the EXIF set is the
// observers' control: it runs once. select: the stage-table fill, whose a0 is the create's handle with the request's
// copy at +4 (size bytes; kind and option its bytes the fill tests first and second); request: the copy's format word
// (+8) and flags (+12) there. dial (E147): per creative-dial position [position, label, format word, flags, the
// constructor taken], X 2026-11-14 (test/test_stillsetup.mjs shoots at each): MONO 12 (bits 19 and 23) and COLOR 11
// with bit 19, ART {1, 1, 100} (byte +8 1), the constructor for them; position 2's 2 and CRT's 9 the still constructor
export const STILL_PATH = {
  E143: { select: 0x504934A6, size: 48, kind: 37, option: 42, request: { format: 0x20000, flags: 0 }, at: [
    ['CreateParam', 0x50542363, 1], ['its call of the format word', 0x50542394, 1], ['its call of the flags', 0x5054239E, 1],
    ['its call of the kind byte', 0x505423C1, 1], ['its call of the extensions', 0x505423FE, 1], ["the extension's test", 0x50543F93, 2],
    ["the extension's apply", 0x50543FBB, 0], ['the create', 0x50491699, 1], ['the constructor stub', 0x504A7027, 1],
    ['the still constructor', 0x504A8E07, 1], ["the create's second step", 0x50493541, 1], ['ImageParam', 0x50542528, 1],
    ['the constructor for the kind byte', 0x5049CB5C, 0], ['the constructor for the option byte', 0x504953B9, 0],
    ['the constructor for byte +8 1 or bit 19', 0x504953A9, 0], ["the second step's stub for byte +8 1 or bit 19", 0x504953C2, 0],
    ["the second step's call for the kind byte", 0x5049CD1A, 0], ["the library's run", 0x50492758, 0], ['the generic kind handler', 0x5046D994, 0],
    ["TAKE's shot-record fill (H-TAKEFILLS)", 0x503BBA51, 1], ['takepic (H-TAKEFILLS)', 0x503BCD51, 1], ["TAKE's lens fill (H-TAKEFILLS)", 0x503BD137, 1], ["TAKE's third fill (H-TAKEFILLS)", 0x503BD1FA, 1], ['the per-shot EXIF fill (control)', 0x5042C2D5, 1], ["TAKE's exposure-record fill (S-EXIFPRM)", 0x503BF619, 1],
    ["TAKE's shot allocation (H-SHOTALLOC)", 0x503AF59E, 1], ["TAKE's shot free (H-SHOTALLOC)", 0x503AF80B, 1]] },
  E146: { select: 0x50485F48, size: 56, kind: 45, option: 50, request: { format: 0x20000, flags: 0 }, at: [
    ['CreateParam', 0x5051F5AF, 1], ['its call of the format word', 0x5051F5E0, 1], ['its call of the flags', 0x5051F5EA, 1],
    ['its call of the kind byte', 0x5051F60D, 1], ['its call of the extensions', 0x5051F64A, 1], ["the extension's test", 0x505216CF, 2],
    ["the extension's apply", 0x505216F7, 0], ['the create', 0x50483F0D, 1], ['the constructor stub', 0x5049A01A, 1],
    ['the still constructor', 0x5049BFDB, 1], ["the create's second step", 0x50485FE3, 1], ['ImageParam', 0x5051F7C2, 1],
    ['the constructor for the kind byte', 0x5048F852, 0], ['the constructor for the option byte', 0x50487EA9, 0],
    ['the constructor for byte +8 1 or bit 19', 0x50487E99, 0], ["the second step's stub for byte +8 1 or bit 19", 0x50487EB2, 0],
    ["the second step's call for the kind byte", 0x5048FA10, 0], ["the library's run", 0x50485182, 0], ['the generic kind handler', 0x5045F338, 0],
    ["TAKE's shot-record fill (H-TAKEFILLS)", 0x503BC37E, 1], ['takepic (H-TAKEFILLS)', 0x503BD6AB, 1], ["TAKE's lens fill (H-TAKEFILLS)", 0x503BDA91, 1], ["TAKE's third fill (H-TAKEFILLS)", 0x503BDB54, 1], ['the per-shot EXIF fill (control)', 0x50428252, 1], ["TAKE's exposure-record fill (S-EXIFPRM)", 0x503BFE9C, 1],
    ["TAKE's shot allocation (H-SHOTALLOC)", 0x503AF63E, 1], ["TAKE's shot free (H-SHOTALLOC)", 0x503AF8B1, 1]] },
  E147: { select: 0x504947A6, size: 60, kind: 45, option: 50, request: { format: 0xB0000, flags: 0x80000 }, at: [
    ['CreateParam', 0x5052E69F, 1], ['its call of the format word', 0x5052E6D0, 1], ['its call of the flags', 0x5052E6DA, 1],
    ['its call of the kind byte', 0x5052E6FD, 1], ['its call of the extensions', 0x5052E73A, 1], ["the extension's test", 0x505307C8, 2],
    ["the extension's apply", 0x50530805, 1], ['the create', 0x5049272B, 1], ['the constructor stub', 0x504A88F1, 0],
    ['the still constructor', 0x504AA8B2, 0], ["the create's second step", 0x50494841, 1], ['ImageParam', 0x5052E8B2, 1],
    ['the constructor for the kind byte', 0x5049E129, 0], ['the constructor for the option byte', 0x50496707, 0],
    ['the constructor for byte +8 1 or bit 19', 0x504966F7, 1], ["the second step's stub for byte +8 1 or bit 19", 0x50496710, 1],
    ["the second step's call for the kind byte", 0x5049E2E7, 0], ["the library's run", 0x504939E0, 0], ['the generic kind handler', 0x5046DBA4, 0],
    ["TAKE's shot-record fill (H-TAKEFILLS)", 0x503C660C, 1], ['takepic (H-TAKEFILLS)', 0x503C793B, 1], ["TAKE's lens fill (H-TAKEFILLS)", 0x503C7D21, 1], ["TAKE's third fill (H-TAKEFILLS)", 0x503C7DE4, 1], ['the per-shot EXIF fill (control)', 0x50436558, 1], ["TAKE's exposure-record fill (S-EXIFPRM)", 0x503C9DB8, 1],
    ["TAKE's shot allocation (H-SHOTALLOC)", 0x503B98CF, 1], ["TAKE's shot free (H-SHOTALLOC)", 0x503B9B42, 1]],
    dial: [[0, 'MONO', 0xC0000, 0x880000, 'the constructor for byte +8 1 or bit 19'], [1, 'COLOR', 0xB0000, 0x80000, 'the constructor for byte +8 1 or bit 19'],
      [2, 'position 2', 0x20000, 0, 'the still constructor'], [3, 'ART', 0x640101, 0, 'the constructor for byte +8 1 or bit 19'],
      [4, 'CRT', 0x90000, 0, 'the still constructor']] },
};

// A FAT32 volume built here, for the reader: [read(lba, n), the files' bytes]. 70000 sectors at LBA 2048, 512-byte
// clusters: 68880 clusters, past FAT16's 65524, so FAT32 by the specification's cluster count; FSInfo's free count
// the FAT's (68876). Also the host writer's FAT32 volume (test/test_cardfs.mjs)
export function buildFat32() {
  const disk = new Uint8Array(72048 * SECTOR), put16 = (o, v) => { disk[o] = v & 255; disk[o + 1] = v >> 8 & 255; };
  const put32 = (o, v) => { for (let i = 0; i < 4; i++) disk[o + i] = (v >>> (8 * i)) & 255; };
  const start = 2048, total = 70000, reserved = 32, fatSize = 544, spc = 1;
  // the MBR
  disk[446] = 0x80; disk[446 + 4] = 0x0c; put32(446 + 8, start); put32(446 + 12, total); disk[510] = 0x55; disk[511] = 0xaa;
  const b = start * SECTOR;
  disk.set([0xeb, 0x58, 0x90], b); disk.set([...'TESTFAT '].map((c) => c.charCodeAt(0)), b + 3);
  put16(b + 11, 512); disk[b + 13] = spc; put16(b + 14, reserved); disk[b + 16] = 2; put16(b + 17, 0); put16(b + 19, 0);
  disk[b + 21] = 0xf8; put16(b + 22, 0); put32(b + 32, total); put32(b + 36, fatSize); put32(b + 44, 2); put16(b + 48, 1); put16(b + 50, 6);
  disk[b + 66] = 0x29; put32(b + 67, 0x1234abcd); disk.set([...'TEST LABEL '].map((c) => c.charCodeAt(0)), b + 71);
  disk.set([...'FAT32   '].map((c) => c.charCodeAt(0)), b + 82); disk[b + 510] = 0x55; disk[b + 511] = 0xaa;
  const fi = (start + 1) * SECTOR;
  put32(fi, 0x41615252); put32(fi + 484, 0x61417272); put32(fi + 488, 68876); put32(fi + 492, 6); disk[fi + 510] = 0x55; disk[fi + 511] = 0xaa;
  const fat = (start + reserved) * SECTOR, firstData = start + reserved + 2 * fatSize;
  const setFat = (c, v) => { put32(fat + 4 * c, v); put32(fat + fatSize * SECTOR + 4 * c, v); };
  setFat(0, 0x0ffffff8); setFat(1, 0x0fffffff);
  setFat(2, 0x0fffffff);                        // root
  setFat(3, 0x0fffffff);                        // DCIM
  setFat(4, 5); setFat(5, 0x0fffffff);          // the file: two clusters
  const entry = (at, name, attr, cluster, size) => {
    disk.set([...name].map((c) => c.charCodeAt(0)), at); disk[at + 11] = attr;
    put16(at + 20, cluster >>> 16); put16(at + 26, cluster & 0xffff); put32(at + 28, size);
  };
  const root = firstData * SECTOR, dcim = (firstData + 1) * SECTOR;
  entry(root, 'TEST LABEL ', 0x08, 0, 0);
  entry(root + 32, 'DCIM       ', 0x10, 3, 0);
  // 'Long Name.jpg' as one LFN entry, then its short entry
  const lfn = root + 64, chars = [...'Long Name.jpg'].map((c) => c.charCodeAt(0)).concat([0]);
  while (chars.length < 13) chars.push(0xffff);
  disk[lfn] = 0x41; disk[lfn + 11] = 0x0f;
  chars.forEach((c, i) => { const o = i < 5 ? 1 + 2 * i : i < 11 ? 14 + 2 * (i - 5) : 28 + 2 * (i - 11); put16(lfn + o, c); });
  const data = new Uint8Array(700).map((_, i) => (i * 7 + 3) & 255);
  entry(root + 96, 'LONGNA~1JPG', 0x20, 4, data.length);
  disk.set(data.subarray(0, 512), (firstData + 2) * SECTOR); disk.set(data.subarray(512), (firstData + 3) * SECTOR);
  entry(dcim, '.          ', 0x10, 3, 0); entry(dcim + 32, '..         ', 0x10, 0, 0);
  const read = (lba, n) => disk.slice(lba * SECTOR, (lba + n) * SECTOR);
  return { read, data, disk, start, fat, setFat };
}

// An exFAT volume built here from the exFAT specification, for the reader, with this test's own checksums: an MBR with
// one partition (type 0x07) at LBA 64 of 1024 sectors; the FAT at +24 (8 sectors), the cluster heap at +32: 992
// one-sector clusters. Cluster 2 the allocation bitmap, 3 a compressed up-case table (0xffff 0x61: the code points
// below 'a' to themselves, then a..z to A..Z), 4 the root (the label 'TEST', the bitmap, the up-case table, a volume
// GUID, DCIM, 'A Long Picture Name.jpg', a deleted set), 5 DCIM (contiguous: its FAT entry 0), 6 and 8 the long-named
// file's chain (700 bytes, 600 valid; 7 free and filled with 0xee), 9 and 10 DCIM's P1010001.JPG (1000 bytes,
// contiguous). Also the Card panel's exFAT volume (test/test_web.mjs cardTests)
export function buildExfat() {
  const start = 64, length = 1024, fatOffset = 24, fatLength = 8, heap = 32, count = length - heap;
  const disk = new Uint8Array((start + length) * SECTOR);
  const put16 = (o, v) => { disk[o] = v & 255; disk[o + 1] = v >> 8 & 255; };
  const put32 = (o, v) => { for (let i = 0; i < 4; i++) disk[o + i] = (v >>> (8 * i)) & 255; };
  const put64 = (o, v) => { put32(o, v % 0x100000000); put32(o + 4, Math.floor(v / 0x100000000)); };
  const sec = (s) => (start + s) * SECTOR, cl = (c) => sec(heap + c - 2);
  const sum32 = (b, skip = []) => { let c = 0; b.forEach((v, i) => { if (!skip.includes(i)) c = ((c & 1 ? 0x80000000 : 0) + (c >>> 1) + v) >>> 0; }); return c; };
  const sum16 = (b, skip = []) => { let c = 0; b.forEach((v, i) => { if (!skip.includes(i)) c = ((c & 1 ? 0x8000 : 0) + (c >>> 1) + v) & 0xffff; }); return c; };
  const utf16 = (t) => Uint8Array.from([...t].flatMap((ch) => [ch.charCodeAt(0) & 255, ch.charCodeAt(0) >> 8]));
  const ts = (46 << 25 | 10 << 21 | 28 << 16 | 12 << 11 | 34 << 5 | 5) >>> 0;   // 2026-10-28 12:34:10
  // the MBR
  disk[446 + 4] = 0x07; put32(446 + 8, start); put32(446 + 12, length); disk[510] = 0x55; disk[511] = 0xaa;
  // the boot sector and the extended boot sectors' signatures
  const b = sec(0);
  disk.set([0xeb, 0x76, 0x90], b); disk.set([...'EXFAT   '].map((ch) => ch.charCodeAt(0)), b + 3);
  put64(b + 64, start); put64(b + 72, length); put32(b + 80, fatOffset); put32(b + 84, fatLength); put32(b + 88, heap);
  put32(b + 92, count); put32(b + 96, 4); put32(b + 100, 0x1234abcd); put16(b + 104, 0x100);
  disk[b + 108] = 9; disk[b + 109] = 0; disk[b + 110] = 1; disk[b + 111] = 0x80; disk[b + 112] = 1; disk[b + 510] = 0x55; disk[b + 511] = 0xaa;
  for (let s = 1; s <= 8; s++) { disk[sec(s) + 510] = 0x55; disk[sec(s) + 511] = 0xaa; }
  // the FAT: the bitmap, the up-case table, the root and the long-named file's 6 -> 8 chained; DCIM and the picture not
  const fat = sec(fatOffset), setFat = (c, v) => put32(fat + 4 * c, v);
  setFat(0, 0xfffffff8); setFat(1, 0xffffffff);
  for (const c of [2, 3, 4, 8]) setFat(c, 0xffffffff);
  setFat(6, 8);
  for (const c of [2, 3, 4, 5, 6, 8, 9, 10]) disk[cl(2) + ((c - 2) >> 3)] |= 1 << ((c - 2) & 7);
  const up = [0xffff, 0x61, ...Array.from({ length: 26 }, (_, i) => 0x41 + i)];
  up.forEach((v, i) => put16(cl(3) + 2 * i, v));
  const upBytes = disk.slice(cl(3), cl(3) + 2 * up.length);
  // a file's entry set: the file entry, the stream extension, its name entries; sealed with its set checksum
  const reseal = (at) => put16(at + 2, sum16(disk.subarray(at, at + 32 * (1 + disk[at + 1])), [2, 3]));
  const fileSet = (at, name, attr, cluster, size, { contiguous = false, valid = size } = {}) => {
    const n = Math.ceil(name.length / 15);
    disk[at] = 0x85; disk[at + 1] = 1 + n; put16(at + 4, attr); put32(at + 8, ts); put32(at + 12, ts); put32(at + 16, ts);
    const st = at + 32;
    disk[st] = 0xc0; disk[st + 1] = 1 | (contiguous ? 2 : 0); disk[st + 3] = name.length; put16(st + 4, sum16(utf16(name.toUpperCase())));
    put64(st + 8, valid); put32(st + 20, cluster); put64(st + 24, size);
    for (let i = 0; i < name.length; i++) { const e = at + 64 + 32 * Math.floor(i / 15); disk[e] = 0xc1; put16(e + 2 + 2 * (i % 15), name.charCodeAt(i)); }
    reseal(at);
    return at + 32 * (2 + n);
  };
  let r = cl(4);
  disk[r] = 0x83; disk[r + 1] = 4; disk.set(utf16('TEST'), r + 2); r += 32;
  disk[r] = 0x81; put32(r + 20, 2); put64(r + 24, Math.ceil(count / 8)); r += 32;
  disk[r] = 0x82; put32(r + 4, sum32(upBytes)); put32(r + 20, 3); put64(r + 24, upBytes.length); r += 32;
  disk[r] = 0xa0; r += 32;                      // the volume GUID: benign, no secondaries
  const dcimAt = r;
  r = fileSet(r, 'DCIM', 0x10, 5, SECTOR, { contiguous: true });
  const longAt = r;
  r = fileSet(r, 'A Long Picture Name.jpg', 0x20, 6, 700, { valid: 600 });
  const goneAt = r;
  fileSet(r, 'GONE.JPG', 0x20, 7, 10);
  for (let k = 0; k < 3; k++) disk[goneAt + 32 * k] &= 0x7f;     // deleted: the set's in-use bits clear
  const picAt = cl(5);
  fileSet(picAt, 'P1010001.JPG', 0x20, 9, 1000, { contiguous: true });
  const long = Uint8Array.from({ length: 700 }, (_, i) => (i * 7 + 3) & 255), pic = Uint8Array.from({ length: 1000 }, (_, i) => (i * 13 + 1) & 255);
  disk.set(long.subarray(0, 512), cl(6)); disk.fill(0xee, cl(7), cl(8)); disk.set(long.subarray(512), cl(8));
  disk.set(pic.subarray(0, 512), cl(9)); disk.set(pic.subarray(512), cl(10));
  // the boot checksum over sectors 0..10 (VolumeFlags and PercentInUse left out) repeated over sector 11; the backup
  // boot region a copy of the main one
  const bootSum = sum32(disk.subarray(sec(0), sec(11)), [106, 107, 112]);
  for (let i = 0; i < 128; i++) put32(sec(11) + 4 * i, bootSum);
  disk.copyWithin(sec(12), sec(0), sec(12));
  const read = (lba, n) => disk.slice(lba * SECTOR, (lba + n) * SECTOR);
  return { read, disk, start, count, sec, cl, setFat, reseal, ts, long, pic, dcimAt, longAt, picAt };
}

export function storageUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // every body says whether its card's file system runs natively, and why not where it does not (src/fw/models.mjs card_fs)
  for (const [code, m] of Object.entries(MODELS)) {
    const cf = m.card_fs;
    ok(cf && typeof cf.native === 'boolean' && (cf.native || (typeof cf.why === 'string' && cf.why.length > 0)), `${code}: card_fs ${JSON.stringify(cf)}, want native true, or false with its reason`);
  }
  // the lab's records of the pictures (S-CARD): each card's own, the second's of the same number left alone by the
  // first's erase, format and replaced file, and the reverse; a picture's view goes with its last record
  const app = (drives) => {
    const c = Object.create(CamApp.prototype), images = drives.map(([drive, number, release]) => ({ drive, folder: 100, number, release, file: { path: `${'CD'[drive]}:\\DCIM\\100OMSYS\\P101000${number}.JPG` } }));
    return Object.assign(c, { log: [], images, play_list: [{ folder: 100, number: 1 }], play_cur: 0, views: new Map(images.map((im) => [im.release, {}])) });
  };
  const left = (c) => `${c.images.map((im) => `${im.drive}-${im.number}`).join(' ')} / ${[...c.views.keys()].join(' ')} / ${c.play_list.length}`, two = [[1, 1, 1], [0, 1, 2], [0, 2, 3]];
  const results = [(c) => c.card_formatted(1), (c) => c.card_formatted(0), (c) => c.card_replaced('DCIM/100OMSYS/P1010001.jpg'), (c) => c.card_replaced('DCIM/100OMSYS/P1010009.JPG'),
    (c) => { c.card_list = (drive) => (drive === 1 ? [] : [{ folder: 100, number: 2 }]); c.card_erased(1); }, (c) => { c.card_list = () => [{ folder: 100, number: 2 }]; c.card_erased(); }].map((f) => { const c = app(two); f(c); return left(c); });
  ok(JSON.stringify(results) === JSON.stringify(['0-1 0-2 / 2 3 / 1', '1-1 / 1 / 0', '1-1 0-2 / 1 3 / 1', '1-1 0-1 0-2 / 1 2 3 / 1', '0-1 0-2 / 2 3 / 1', '1-1 0-2 / 1 3 / 0'])
    && app(two).record_of({ folder: 100, number: 1 }).release === 2, `the records left on the two cards after a format, a replaced file and an erase all: ${JSON.stringify(results)}`);
  const burst = app([[0, 1, 7], [0, 2, 7]]);
  burst.drop_records((im) => im.number === 1);
  ok(left(burst) === '0-2 / 7 / 1', `two pictures of one release, one erased: ${left(burst)}`);
  // the play module's own erase (camapp 3), seen at the next picture: 1 is off the card and held a developed picture, 2
  // is on it, 3 held none, 4 has the next picture's release; without the native module, or with the card out, nothing goes
  const erased = (on_card, play_native = {}) => {
    const c = app([[0, 1, 1], [0, 2, 2], [0, 3, 3], [0, 4, 4]]);
    for (const r of [1, 2, 4]) c.views.set(r, { picture: [] });
    Object.assign(c, { play_native, pictures: { on_card } }).drop_erased(4);
    return left(c);
  };
  const seen = [erased((im) => im.number === 2), erased(() => null), erased(() => false, null)];
  ok(JSON.stringify(seen) === JSON.stringify(['0-2 0-3 0-4 / 2 3 4 / 1', '0-1 0-2 0-3 0-4 / 1 2 3 4 / 1', '0-1 0-2 0-3 0-4 / 1 2 3 4 / 1']), `the records after an erase of the play module's own: ${JSON.stringify(seen)}`);
  // registers as the firmware reads them: CSD_STRUCTURE at word 3 bits 22..23, C_SIZE (word 1 >> 8) & 0x3fffff,
  // capacity (C_SIZE + 1) << 10 sectors (sdmem_format 0x508b338e)
  const card = new SdCard();
  const w = r2Words(card.csd());
  ok(((w[3] >>> 22) & 3) === 1, `CSD: structure 1 (2.0) in the fourth response word: ${(w[3] >>> 22) & 3}`);
  ok((((w[1] >>> 8) & 0x3fffff) + 1) * 1024 === card.sectors, `CSD: the firmware's capacity read gives ${card.sectors} sectors`);
  ok(crc7(Uint8Array.of(0x40, 0, 0, 0, 0)) === 0x4a, 'CRC7 of CMD0 is 0x4a');
  ok(crc7(Uint8Array.of(0x51, 0, 0, 0, 0)) === 0x2a, 'CRC7 of CMD17 with argument 0 is 0x2a');
  const cid = card.cid(), csd = card.csd();
  ok((cid[15] & 1) === 1 && cid[15] >> 1 === crc7(cid.subarray(0, 15)) && csd[15] >> 1 === crc7(csd.subarray(0, 15)), 'CID and CSD end in their CRC7 and the stop bit');
  const r2 = r2Words(Uint8Array.from({ length: 16 }, (_, i) => i));
  ok(r2[0] === 0x0b0c0d0e && r2[1] === 0x0708090a && r2[3] === 0x000102, `R2 words: bits 39..8 first, 127..104 last: ${r2.map((x) => x.toString(16))}`);
  // the state machine
  const c = new SdCard({ sectors: 8388608 });
  ok(c.exec(cmd(0, 3), 0).status === 0, 'CMD0');
  ok(c.exec(cmd(8, 4), 0x1aa).resp[0] === 0x1aa, 'CMD8 echoes the voltage and the check pattern');
  ok(c.exec(cmd(8, 4), 0x2aa).status === NO_RESPONSE, 'CMD8 outside 2.7-3.6 V: no response');
  ok(c.exec(cmd(2, 6), 0).status === NO_RESPONSE, 'CMD2 before ACMD41: no response');
  ok(c.exec(cmd(41, 7, true), 0x40300000).resp[0] >>> 30 === 3, 'ACMD41: power-up done and CCS (SDHC)');
  ok(c.exec(cmd(2, 6), 0).resp.join() === r2Words(c.cid()).join(), 'CMD2: the CID');
  const r6 = c.exec(cmd(3, 4), 0).resp[0], rca = r6 >>> 16;
  ok(rca !== 0 && ((r6 >> 9) & 0xf) === 2, `CMD3: an RCA and the ident state: 0x${r6.toString(16)}`);
  ok(c.exec(cmd(9, 6), rca << 16).resp.join() === r2Words(c.csd()).join(), 'CMD9: the CSD');
  ok(c.exec(cmd(17, 4), 0).status === NO_RESPONSE, 'CMD17 in stand-by: no response');
  c.exec(cmd(7, 5), rca << 16);
  ok(((c.exec(cmd(13, 4), rca << 16).resp[0] >> 9) & 0xf) === 4, 'CMD7 then CMD13: transfer state');
  ok(c.exec(cmd(13, 4), (rca + 1) << 16).status === NO_RESPONSE, 'CMD13 to another RCA: no response');
  ok(c.exec(cmd(6, 4, true), 2).status === 0 && c.bus4 && (c.ssr()[0] >> 6) === 2, 'ACMD6: a 4-bit bus, which the SD Status reports');
  ok(c.exec(cmd(51, 4, true), 0).data.length === 8 && c.exec(cmd(13, 4, true), 0).data.length === 64, 'ACMD51 and ACMD13 return 8 and 64 bytes');
  const sw = c.exec(cmd(6, 4), 0x80fffff1).data;
  ok(sw.length === 64 && (sw[16] & 0xf) === 1 && (sw[13] & 3) === 3, 'CMD6 set: high speed selected, group 1 supports default and high speed');
  ok((c.exec(cmd(6, 4), 0x80fffff3).data[16] & 0xf) === 0xf, 'CMD6 for an unsupported access mode: 0xf');
  const wr = c.exec(cmd(25, 4), 100, 2, 512);
  ok(wr.status === 0 && wr.write, 'CMD25 takes the host\'s blocks');
  c.writeSector(100, new Uint8Array(512).fill(7)); c.writeSector(101, new Uint8Array(512));
  const rd = c.exec(cmd(18, 4), 100, 2, 512).data;
  ok(rd.length === 1024 && rd[0] === 7 && rd[600] === 0 && !c.data.has(101), 'CMD18 reads them back; an all-zero sector is not stored');
  ok((c.exec(cmd(17, 4), c.sectors).resp[0] >>> 31) === 1, 'a read past the capacity: OUT_OF_RANGE');
  c.exec(cmd(32, 4), 100); c.exec(cmd(33, 4), 100); c.exec(cmd(38, 5), 0);
  ok(!c.data.has(100) && c.read(100, 1)[0] === 0, 'CMD32, CMD33, CMD38 erase to 0');
  ok(c.exec(cmd(2, 6) | (1 << 30), 0).status === NO_RESPONSE && c.exec(cmd(5, 4), 0).status === NO_RESPONSE, 'UHS-II and unknown commands: no response');
  ok(throwsLike(() => new SdCard({ sectors: 4194304 }), /SDHC/) && throwsLike(() => new SdCard({ sectors: 8388609 }), /SDHC/), 'a capacity that is not SDHC is refused');
  // the saved card
  c.writeSector(5, new Uint8Array(512).fill(9));
  const back = cardFromImage(cardImage(c));
  ok(back.sectors === c.sectors && back.data.size === c.data.size && back.read(5, 1)[3] === 9, 'cardImage round trip');
  ok(throwsLike(() => cardFromImage(new Uint8Array(20)), /OMSD/) && throwsLike(() => cardFromImage(cardImage(c).subarray(0, 500)), /bytes for/), 'a broken card image is refused');
  ok(c.take_dirty() === true && c.take_dirty() === false, 'take_dirty reports a write once');
  // out of the slot and back: no command is answered while it is out; back in, the card is idle with its sectors
  const o = new SdCard({ sectors: 8388608 });
  o.exec(cmd(0, 3), 0); o.exec(cmd(41, 7, true), 0x40300000); o.exec(cmd(2, 6), 0);
  const orca = o.exec(cmd(3, 4), 0).resp[0] >>> 16;
  o.exec(cmd(7, 5), orca << 16); o.writeSector(9, new Uint8Array(512).fill(3));
  o.remove();
  ok(!o.present && o.exec(cmd(0, 3), 0).status === NO_RESPONSE && o.exec(cmd(13, 4), orca << 16).status === NO_RESPONSE, 'a card out of the slot answers nothing');
  o.insert();
  ok(o.present && o.state === 'idle' && o.exec(cmd(13, 4), orca << 16).status === NO_RESPONSE, 'back in, the card is idle: CMD13 to its old RCA gets no response');
  ok(o.exec(cmd(17, 4), 9).status === NO_RESPONSE && o.read(9, 1)[0] === 3, 'no read before the card init; its sectors are kept');
  // an SDXC card: the capacity alone makes it one (the same OCR and CSD version, C_SIZE above 32 GiB), its SCR says
  // SD_SECURITY 4 (version 3.xx) where SDHC says 3, its AU the lab's 16 MiB (32 MiB above 128 GiB)
  const xc = new SdCard({ sectors: cardSectors('64G') }), xw = r2Words(xc.csd());
  ok(xc.kind === 'SDXC' && card.kind === 'SDHC' && xc.sectors === 134217728, `64 GiB: ${xc.kind} of ${xc.sectors} sectors; the default card ${card.kind}`);
  ok(((xw[3] >>> 22) & 3) === 1 && (((xw[1] >>> 8) & 0x3fffff) + 1) * 1024 === xc.sectors && xc.csd()[15] >> 1 === crc7(xc.csd().subarray(0, 15)), 'SDXC CSD: structure 1 (2.0), the firmware\'s capacity read gives its sectors, its CRC7');
  ok(xc.ocr() === card.ocr() && (xc.ocr() >>> 30) === 3, 'SDXC OCR: the same as SDHC\'s (power-up done, CCS)');
  ok(((xc.scr()[1] >> 4) & 7) === 4 && ((card.scr()[1] >> 4) & 7) === 3 && (xc.scr()[1] & 0xf) === 5 && (xc.scr()[2] & 0x80) !== 0, `SCR: SD_SECURITY 4 on SDXC, 3 on SDHC, 1- and 4-bit bus, SD_SPEC3: ${xc.scr()[1].toString(16)} / ${card.scr()[1].toString(16)}`);
  const au = (sectors) => new SdCard({ sectors }).ssr()[10] >> 4;
  ok(card.ssr()[10] >> 4 === 9 && xc.ssr()[10] >> 4 === 0xc && au(cardSectors(128)) === 0xc && au(cardSectors(256)) === 0xe, 'SD Status AU_SIZE: 4 MiB on SDHC, 16 MiB on SDXC to 128 GiB, 32 MiB above');
  ok(cardSectors(8) === 16777216 && cardSectors('128GiB') === 268435456 && cardSectors(' 64g ') === 134217728 && throwsLike(() => cardSectors('64 MB'), /GiB/), 'cardSectors: GiB as a number or text');
  ok(new SdCard({ sectors: 4294705152 }).kind === 'SDXC' && throwsLike(() => new SdCard({ sectors: 4294705152 + 1024 }), /SDXC/) && new SdCard({ sectors: cardSectors(32) }).kind === 'SDHC' && new SdCard({ sectors: cardSectors(32) + 1024 }).kind === 'SDXC', 'the capacity limits: SDHC to 32 GiB, SDXC above it to C_SIZE 0x3FFEFF, one 512 KiB unit past that refused');
  // a 128 GiB card stores only the sectors written, and an erase to its end goes by them
  const big = new SdCard({ sectors: cardSectors(128) });
  big.exec(cmd(0, 3), 0); big.exec(cmd(41, 7, true), 0x40300000); big.exec(cmd(2, 6), 0);
  const brca = big.exec(cmd(3, 4), 0).resp[0] >>> 16;
  big.exec(cmd(7, 5), brca << 16);
  big.writeSector(big.sectors - 1, new Uint8Array(512).fill(1)); big.writeSector(1000, new Uint8Array(512).fill(2));
  ok(big.data.size === 2 && cardFromImage(cardImage(big)).sectors === big.sectors && cardImage(big).length === 16 + 2 * 516, 'a 128 GiB card holds two sectors after two writes, and saves as them');
  ok(big.exec(cmd(17, 4), big.sectors - 1).data[0] === 1 && (big.exec(cmd(17, 4), big.sectors).resp[0] >>> 31) === 1, 'its last sector reads; one past it is OUT_OF_RANGE');
  big.take_dirty();
  big.exec(cmd(32, 4), 2000); big.exec(cmd(33, 4), big.sectors - 1); big.exec(cmd(38, 5), 0);
  ok(!big.data.has(big.sectors - 1) && big.data.has(1000) && big.take_dirty(), 'an erase from sector 2000 to the end: the stored sector in range gone, the one before kept');
  // the FAT reader on the test's own volume
  const f = buildFat32(), p = mbrPartition(f.read(0, 1));
  ok(p && p.type === 0x0c && p.start === f.start && p.active, `MBR: one FAT32 LBA partition at ${f.start}: ${JSON.stringify(p)}`);
  const v = new FatVolume(f.read, p.start);
  ok(v.type === 'FAT32' && v.label === 'TEST LABEL ' && v.fsType === 'FAT32   ' && v.spc === 1, `the boot sector: ${v.type} '${v.label}' '${v.fsType}'`);
  const names = v.list().map((e) => e.name);
  ok(JSON.stringify(names) === JSON.stringify(['DCIM', 'Long Name.jpg']), `the root directory (label skipped, LFN joined): ${names}`);
  const e = v.find('long name.JPG');
  ok(e && e.size === 700 && JSON.stringify(v.chain(e.cluster)) === '[4,5]', 'find by the long name, the two-cluster chain');
  ok(e && v.data(e).every((x, i) => x === f.data[i]), 'the file\'s bytes');
  ok(v.find('DCIM')?.dir && v.list(v.find('DCIM').cluster).length === 2, 'a subdirectory with its dot entries');
  ok(v.freeClusters() === v.clusters - 4 && v.fsInfo()?.next === 6, `free clusters by the FAT ${v.freeClusters()} of ${v.clusters}; FSInfo`);
  f.setFat(5, 4);
  ok(throwsLike(() => v.chain(4), /loops/), 'a looping chain is refused');
  // a chain that leaves the volume: the long-named file's first link, then the root's own
  const broken = (c, to) => { const g = buildFat32(); g.setFat(c, to); return new FatVolume(g.read, g.start); };
  for (const to of [0, 1, v.clusters + 2, 0x0ffffff7]) {
    const w = broken(4, to), re = new RegExp(`from cluster 4 reaches ${to}, outside 2\\.\\.${v.clusters + 1}`);
    ok(throwsLike(() => w.chain(4), re) && throwsLike(() => w.data(w.find('Long Name.jpg')), re), `a link to ${to}: refused by chain() and data()`);
    const r = broken(2, to), problems = r.check();
    ok(throwsLike(() => r.list(), /from cluster 2 reaches/) && /^the root directory: its chain reaches/.test(problems[0]) && !problems.some((p) => /taken by nothing/.test(p)), `the root's link to ${to}: list() refuses, check() reports it, and no lost clusters: ${problems}`);
  }
  const last = buildFat32();
  last.setFat(4, v.clusters + 1); last.setFat(v.clusters + 1, 0x0fffffff);
  ok(new FatVolume(last.read, last.start).chain(4).join() === `4,${v.clusters + 1}`, 'control: a link to the last cluster is followed');
  ok(v.chain(0).length === 0 && v.data({ name: 'EMPTY', size: 0, cluster: 1 }).length === 0, 'an empty file has no chain to read');
  // '.' and '..' in a path (a '..' that names the root holds cluster 0)
  for (const [what, vol2] of [['FAT32', new FatVolume(f.read, f.start)], ['exFAT', openVolume(buildExfat().read)]]) {
    for (const p of ['DCIM/..', 'DCIM/../DCIM', './DCIM', 'DCIM\\.']) ok(throwsLike(() => vol2.find(p), /'\.' and '\.\.' are not taken in a path here/), `${what}: find('${p}') is refused`);
  }
  // a volume at sector 0, no partition table: boot code where an MBR's first entry would be is no partition
  {
    const g = buildFat32(), at0 = g.disk.slice(g.start * 512), read0 = (lba, n) => at0.slice(lba * 512, (lba + n) * 512);
    at0.fill(0x4d, 446, 462);
    const whole = openVolume(read0), w = openCardFs({ read: read0, write: () => {} });
    ok(mbrPartition(read0(0, 1)) === null && whole.start === 0 && whole.find('Long Name.jpg')?.size === 700 && w.start === 0, 'a boot sector at 0 with its BPB: no partition, read and written from sector 0');
    at0[0] = 0x33;                               // no jump: an MBR's own code, whose bytes 11..12 may read 512
    ok(mbrPartition(read0(0, 1))?.start === 0x4d4d4d4d, 'control: without the jump byte it is a partition table');
  }
  const ex = new Uint8Array(512); ex.set([...'EXFAT   '].map((ch) => ch.charCodeAt(0)), 3);
  ok(throwsLike(() => new FatVolume(() => ex, 0), /exFAT/), 'an exFAT volume is refused');
  ok(openVolume(f.read) instanceof FatVolume && openVolume(f.read).start === f.start, 'refs/volume.mjs reads the FAT32 card with refs/fat.mjs');
  // the exFAT reader on the test's own volume
  const x = buildExfat(), xp = mbrPartition(x.read(0, 1)), xv = openVolume(x.read);
  ok(xp && xp.type === 0x07 && xp.start === x.start, `MBR: one exFAT partition (type 0x07) at ${x.start}: ${JSON.stringify(xp)}`);
  ok(xv instanceof ExfatVolume && xv.type === 'exFAT' && xv.start === x.start && xv.label === 'TEST' && xv.spc === 1 && xv.clusters === x.count && xv.serial === 0x1234abcd && xv.fsType === 'EXFAT   ',
    `refs/volume.mjs reads it with refs/exfat.mjs: ${xv.type} '${xv.label}', ${xv.spc} sector(s) a cluster, ${xv.clusters} clusters`);
  const xnames = xv.list().map((e) => e.name);
  ok(JSON.stringify(xnames) === JSON.stringify(['DCIM', 'A Long Picture Name.jpg']), `the root (the label, bitmap, up-case table, volume GUID and a deleted set skipped): ${xnames}`);
  const lp = xv.find('a long picture NAME.JPG'), lwant = Uint8Array.from(x.long).fill(0, 600);
  ok(lp && !lp.dir && !lp.contiguous && lp.size === 700 && lp.validSize === 600 && JSON.stringify(xv.chain(lp.cluster)) === '[6,8]', `found by its name up-cased by the volume's table; its FAT chain skips cluster 7: ${JSON.stringify(lp && { size: lp.size, valid: lp.validSize, cluster: lp.cluster })}`);
  ok(lp && xv.data(lp).every((v, i) => v === lwant[i]), 'its bytes, zeros past its valid data length');
  const pe = xv.find('dcim/p1010001.jpg');
  ok(pe && pe.contiguous && pe.size === 1000 && pe.date === x.ts >>> 16 && pe.time === (x.ts & 0xffff) && xv.data(pe).every((v, i) => v === x.pic[i]), 'a contiguous (NoFatChain) file in a contiguous directory, its FAT entries 0: its bytes and its modified time');
  ok(xv.find('DCIM')?.dir && xv.list(xv.find('DCIM')).length === 1 && xv.find('DCIM/NONE.JPG') === null && xv.find('DCIM/P1010001.JPG/X') === null, 'a subdirectory by its entry; a missing name and a path through a file: null');
  ok(xv.freeClusters() === x.count - 8 && xv.fsInfo() === null && xv.backupMatches() && xv.check().length === 0, `free clusters by the bitmap ${xv.freeClusters()} of ${x.count}; no FSInfo; the backup boot region the main one's; consistent: ${xv.check()}`);
  // what the reader refuses or reports: each on a fresh volume with one thing changed
  const changed = (change) => { const y = buildExfat(); change(y); return y; };
  const vol = (y) => new ExfatVolume(y.read, y.start);
  ok(throwsLike(() => vol(changed((y) => { y.disk[y.sec(0) + 100] ^= 1; })), /boot checksum/), 'a changed volume serial: the boot checksum refused');
  const flagged = vol(changed((y) => { y.disk[y.sec(0) + 106] = 2; y.disk[y.sec(0) + 112] = 50; }));
  ok(flagged.dirty && flagged.percentInUse === 50, 'VolumeFlags and PercentInUse are outside the boot checksum (a dirty volume opens)');
  ok(throwsLike(() => vol(changed((y) => { y.disk[y.cl(3) + 10] ^= 1; })), /up-case/), 'a changed up-case table: its checksum refused');
  ok(throwsLike(() => vol(changed((y) => { y.disk[y.dcimAt + 4] ^= 1; })).list(), /set checksum/), 'a changed file entry: its set checksum refused');
  ok(throwsLike(() => vol(changed((y) => { y.disk[y.dcimAt + 36] ^= 1; y.reseal(y.dcimAt); })).list(), /name hash/), 'a wrong name hash under a right set checksum: refused');
  ok(throwsLike(() => vol(changed((y) => y.setFat(8, 6))).chain(6), /loops/), 'a looping chain is refused');
  const unmarked = vol(changed((y) => { y.disk[y.cl(2) + 1] &= 0xfe; })).check();
  ok(unmarked.length === 1 && /cluster 10 .*P1010001\.JPG.* free in the bitmap/.test(unmarked[0]), `a file's cluster free in the bitmap is reported: ${unmarked}`);
  const leaked = vol(changed((y) => { y.disk[y.cl(2)] |= 1 << 5; })).check();
  ok(leaked.length === 1 && /1 cluster\(s\) allocated .*the first 7/.test(leaked[0]), `a cluster the bitmap allocates to nothing is reported: ${leaked}`);
  // the picture file's JPEG (src/lab/jpeg.mjs) through the independent decoder: a 4:2:2 frame of 37 x 21 (edges
  // replicated), each 8 x 8 block its mean in every component
  const fw = 37, fh = 21, frows = [];
  for (let y = 0; y < fh; y++) { const r = new Uint8Array(2 * fw); for (let x = 0; x < fw; x++) { r[2 * x] = (x * 7 + y * 3) & 255; r[2 * x + 1] = x & 1 ? 200 - y : 60 + x; } frows.push(r); }
  const jp = jpegOfFrame([fw, fh, frows]), dj = decodeJpeg(jp);
  ok(jp[0] === 0xff && jp[1] === 0xd8 && jp[jp.length - 2] === 0xff && jp[jp.length - 1] === 0xd9, 'the JPEG starts with SOI and ends with EOI');
  ok(dj.width === fw && dj.height === fh && JSON.stringify(dj.components.map((c) => [c.id, c.h, c.v, c.width])) === '[[1,2,1,37],[2,1,1,19],[3,1,1,19]]', `decoded: ${dj.width} x ${dj.height}, components ${JSON.stringify(dj.components.map((c) => [c.id, c.h, c.v, c.width]))}`);
  const clampY = (x, y) => frows[Math.min(y, fh - 1)][2 * Math.min(x, fw - 1)];
  let ym = 0; for (let y = 8; y < 16; y++) for (let x = 16; x < 24; x++) ym += clampY(x, y);
  ok(Math.abs(dj.components[0].samples[10 * fw + 20] - Math.round(ym / 64)) <= 1, `a luma block decodes to its mean: ${dj.components[0].samples[10 * fw + 20]} for ${ym / 64}`);
  let cm = 0; for (let y = 0; y < 8; y++) for (let cx = 0; cx < 8; cx++) cm += frows[y][2 * (2 * cx + 1) + 1];
  ok(Math.abs(dj.components[2].samples[2 * 19 + 3] - Math.round(cm / 64)) <= 1, `a Cr block decodes to its mean: ${dj.components[2].samples[2 * 19 + 3]} for ${cm / 64}`);
  const prog = Uint8Array.from(jp); prog[jp.indexOf(0xc0, 2)] = 0xc2;
  ok(throwsLike(() => decodeJpeg(prog), /not baseline/), 'a progressive JPEG is refused');
  // the independent Exif reader (refs/exif.mjs) on an APP1 this test builds (big-endian, TIFF 6.0 and CP-3451's
  // layout): IFD0 with Make (ASCII), Orientation (SHORT) and the Exif IFD's pointer, which holds DateTimeOriginal and
  // FNumber (RATIONAL); a bad TIFF magic and an offset out of the segment are refused
  {
    const be16 = (v) => [v >> 8 & 255, v & 255], be32 = (v) => [v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255];
    const ent = (tag, type, n, v) => [...be16(tag), ...be16(type), ...be32(n), ...v];
    const make = [...'Lab Make\0'].map((c) => c.charCodeAt(0)), dto = [...'2026:11:08 12:34:56\0'].map((c) => c.charCodeAt(0));
    // TIFF header 8, IFD0 at 8 (3 entries: 2 + 36 + 4 = 42) -> Make's bytes at 50, the Exif IFD at 60 (2 entries: 30)
    // -> DateTimeOriginal at 90, FNumber at 110
    const tiff = [0x4d, 0x4d, ...be16(42), ...be32(8), ...be16(3), ...ent(0x10f, 2, make.length, be32(50)), ...ent(0x112, 3, 1, [...be16(6), 0, 0]),
      ...ent(0x8769, 4, 1, be32(60)), ...be32(0), ...make, 0, ...be16(2), ...ent(0x9003, 2, dto.length, be32(90)), ...ent(0x829d, 5, 1, be32(110)),
      ...be32(0), ...dto, ...be32(28), ...be32(10)];
    const app1 = (t) => [0xff, 0xe1, ...be16(t.length + 8), 0x45, 0x78, 0x69, 0x66, 0, 0, ...t];
    const file = (t) => Uint8Array.from([0xff, 0xd8, ...app1(t), 0xff, 0xda, 0, 2]);
    const x = readExif(file(tiff));
    ok(x?.order === 'MM' && x.ifd0.get(0x10f) === 'Lab Make' && x.ifd0.get(0x112) === 6 && x.exif?.get(0x9003) === '2026:11:08 12:34:56'
      && JSON.stringify(x.exif.get(0x829d)) === '[28,10]' && x.ifd1 === null, `refs/exif.mjs reads the built APP1: ${x && JSON.stringify([x.order, x.ifd0.get(0x10f), x.ifd0.get(0x112), x.exif?.get(0x9003), x.exif?.get(0x829d)])}`);
    ok(jpegSegments(file(tiff)).map((g) => g.marker).join() === [0xd8, 0xe1, 0xda].join(), 'the segments: SOI, APP1, SOS');
    const bad42 = [...tiff]; bad42[3] = 43;
    ok(throwsLike(() => readExif(file(bad42)), /magic/), 'a TIFF header without 42 is refused');
    const far = [...tiff]; far.splice(18, 4, ...be32(500));
    ok(throwsLike(() => readExif(file(far)), /out of the segment/), 'a tag\'s value out of the segment is refused');
    ok(readExif(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2])) === null, 'a JPEG without an Exif APP1 reads as none');
  }
  menuWalkUnits(ok);
  // the second slot's holder between a player's sessions (memorySlot): empty until a card is put in, then that card
  {
    const slot = memorySlot(), c = new SdCard();
    ok(slot.open() === null, 'memorySlot: no card until one is put in');
    slot.put(c);
    c.remove();
    ok(slot.open() === c && slot.open().present === false, 'memorySlot: the card put in, out of the slot as it was left');
    slot.save(c);
    ok(slot.open() === c, 'memorySlot: save keeps the card');
  }
  return { checks, bad };
}

// The menu walker (src/lab/menuwalk.mjs) on menus this test draws: each a set of screens {title, rows, cursor (a row
// or null: on the tabs), page (the page's colour)}, drawn as the lab's observers record a body's (a full clear of the
// text layer, the title, the rows; the graphics context's origin negated) into a frame of 320 x 240. Two looks:
// 'frame', the Menu_Viewer bodies' (the cursor a mark over the page, the menu opened on the tabs, the dialogs on a page
// of another colour, the selected row's text in another colour), and 'bar', the ListMenu bodies' (every row a bar, the
// cursor's of another colour; a title drawn as the rows are; a card choice whose rows are pictures)
function menuWalkUnits(ok) {
  const W = 320, H = 240, X = 40, ROW = [200, 20], PITCH = 26, SEL = 0xcc3366, BAR = 0x333333;
  const menu = (look, screens, start) => {
    const m = { at: start, draws: [], keys: [], done: false };
    const draw = () => {
      const scr = screens[m.at], text = (t, y, colour) => m.draws.push({ op: 'text', text: t, colour, box: [0, 0, ROW[0] - 1, ROW[1] - 1], origin: [-X, -y], draw_offset: [0, 0] });
      m.draws.push({ op: 'rect', x: 0, y: 0, w: W, h: H, colour: CLEAR_COLOUR, layer: TEXT_LAYER });
      if (look === 'bar') text(scr.title, 0, 16); else m.draws.push({ op: 'text', text: scr.title, colour: 25, box: [0, 0, 279, 19], origin: [-20, -4], draw_offset: [0, 0] });
      scr.rows.forEach((t, i) => text(t, scr.top + PITCH * i, look === 'frame' && i === scr.cursor ? 34 : 22));
    };
    m.frame = () => {
      const scr = screens[m.at], words = new Uint32Array(W * H).fill(scr.page);
      scr.rows.forEach((t, i) => {
        const colour = i === scr.cursor ? SEL : look === 'bar' ? BAR : null, y = scr.top + PITCH * i;
        if (colour !== null) for (let yy = y; yy < y + ROW[1]; yy++) words.fill(colour, yy * W + X - 14, yy * W + X + ROW[0]);
      });
      return [W, H, words];
    };
    m.press = (key) => {
      const scr = screens[m.at];
      m.keys.push(key);
      if (scr.cursor === null) {
        if (key === 'down') m.at = scr.next; else if (key === 'right') scr.cursor = 0; else throw new Error(`${key} on the tabs`);
      } else if (key === 'down' || key === 'up') scr.cursor = (scr.cursor + (key === 'down' ? 1 : scr.rows.length - 1)) % Math.max(scr.rows.length, 1);
      else if (key === 'ok') { const to = scr.ok[scr.rows.length ? scr.rows[scr.cursor] : '']; if (to === 'done') m.done = true; else if (to === undefined) throw new Error(`OK on ${scr.rows[scr.cursor]}`); else m.at = to; }
      else throw new Error(`${key} in a list`);
      draw();
    };
    draw();
    return m;
  };
  const GOALS = [{ row: ['Card Formatting', 'Card Setup'] }, { pass: ['Select Card to Set Up'], key: 'ok' }, { row: ['Format Card', 'Format'] }, { row: ['Yes'] }];
  const walk = (m) => { const w = new MenuWalk({ press: m.press, frame: m.frame, draws: () => m.draws }); w.to(GOALS); return w; };
  const viewer = () => menu('frame', {
    shoot: { title: 'Shooting Menu 1', rows: ['Reset', 'Picture Mode', 'Image Aspect'], cursor: null, top: 40, page: 0, next: 'setup' },
    setup: { title: 'Setup Menu', rows: ['Clock', 'Card Setup', 'Language', 'Firmware'], cursor: null, top: 40, page: 0, next: 'shoot', ok: { 'Card Setup': 'card' } },
    card: { title: 'Card Setup', rows: ['All Erase', 'Format'], cursor: 0, top: 100, page: 0x0a0a0a, ok: { Format: 'yes' } },
    yes: { title: 'Format', rows: ['Yes', 'No'], cursor: 1, top: 120, page: 0x0a0a0a, ok: { Yes: 'done' } },
  }, 'shoot');
  const list = (slots) => menu('bar', {
    main: { title: '1.Card/Folder/File', rows: ['Card Formatting', 'Assign Save Folder', 'File Name', 'Edit Filename'], cursor: 0, top: 60, page: 0x0a0a0a, ok: { 'Card Formatting': slots === 2 ? 'select' : 'card' } },
    select: { title: 'Select Card to Set Up', rows: [], cursor: 0, top: 100, page: 0x0a0a0a, ok: { '': 'card' } },
    card: { title: 'Card Formatting', rows: ['Format Card', 'No'], cursor: 1, top: 150, page: 0x0a0a0a, ok: { 'Format Card': 'yes' } },
    yes: { title: 'Format Card', rows: ['Yes', 'No'], cursor: 1, top: 150, page: 0x0a0a0a, ok: { Yes: 'done' } },
  }, 'main');
  // the screen's texts and a list's rows
  const v = viewer(), texts = screenTexts(v.draws, [W, H]), reset = texts.find((t) => t.text === 'Reset');
  ok(texts.length === 4 && reset.box.join() === [X, 40, X + ROW[0] - 1, 40 + ROW[1] - 1].join(), `screenTexts: the title and three rows, each at its box on the screen: ${JSON.stringify(texts.map((t) => [t.text, t.box]))}`);
  ok(rowsOf(texts, reset).map((t) => t.text).join() === 'Reset,Picture Mode,Image Aspect' && rowsOf(texts, texts.find((t) => t.text === 'Shooting Menu 1')).length === 1, 'rowsOf: the three rows from the top; the title is a list of its own');
  v.draws.push({ op: 'rect', x: 0, y: 60, w: W, h: 60, colour: CLEAR_COLOUR, layer: TEXT_LAYER }, { op: 'text', text: 'Art', colour: 22, box: [0, 0, ROW[0] - 1, ROW[1] - 1], origin: [-X, -66], draw_offset: [0, 0] });
  ok(screenTexts(v.draws, [W, H]).map((t) => t.text).join() === 'Shooting Menu 1,Reset,Art', `a partial clear takes the texts it covers, a later draw at a place replaces the earlier: ${screenTexts(v.draws, [W, H]).map((t) => t.text)}`);
  ok(throwsLike(() => screenTexts(v.draws.filter((e) => e.w !== W), [W, H]), /no full clear/), 'no full clear of the text layer among the draws: refused');
  const l = list(1), lt = screenTexts(l.draws, [W, H]), lrows = rowsOf(lt, lt.find((t) => t.text === 'File Name'));
  ok(lrows.length === 4 && lrows[0].text === 'Card Formatting', `rowsOf: a title drawn as the rows are, off their pitch, is not a row: ${lrows.map((t) => t.text)}`);
  // the cursor
  const bands = lrows.map((r) => bandColour(l.frame(), r.box));
  ok(bands.join() === [SEL, BAR, BAR, BAR].join() && bandColour(l.frame(), [4, 0, 40, 19]) === null, 'bandColour: the bar left of each row\'s text; no band where the strip leaves the frame');
  ok(JSON.stringify(cursorOf(bands, 0x0a0a0a, null)) === JSON.stringify({ cursor: 0, bar: BAR }) && cursorOf([0, 0, 0], 0x202020, null).cursor === null && cursorOf([0, 0, 0], 0, null).bar === null,
    'cursorOf, three rows or more: the row off the common band; none off, the cursor is not in the list; bars are learned where the common band is not the page\'s');
  ok(cursorOf([SEL, 7], 7, null).cursor === 0 && cursorOf([7, 7], 7, null).cursor === null && cursorOf([BAR, SEL], 7, BAR).cursor === 1 && cursorOf([BAR], 7, BAR).cursor === null,
    'cursorOf, one or two rows: the row off the page\'s colour, or with bars the row off the learned bar colour');
  ok(throwsLike(() => cursorOf([BAR, SEL], 7, null), /no bar colour learned/) && throwsLike(() => cursorOf([1, 2, 3], 7, null), /2 of 3 rows off/) && throwsLike(() => cursorOf([SEL, 7], null, null), /no page above/) && throwsLike(() => cursorOf([null, 7], 7, null), /no band/),
    'cursorOf refuses two barred rows with no bar learned, two rows off the common band, a short list with no page above it, a row with no band');
  // the walks
  const wv = viewer();
  ok(walk(wv) && wv.done && wv.keys.join() === 'down,right,down,ok,down,ok,up,ok', `the Menu_Viewer look: the tabs down to the one with Card Setup, into its list, Format, Yes: ${wv.keys}`);
  const w1 = list(1), w2 = list(2);
  ok(walk(w1) && w1.done && w1.keys.join() === 'ok,up,ok,up,ok', `the ListMenu look with one slot: Card Formatting, Format Card, Yes: ${w1.keys}`);
  ok(walk(w2) && w2.done && w2.keys.join() === 'ok,ok,up,ok,up,ok', `with two slots: the card choice passed with OK: ${w2.keys}`);
  const none = viewer(), lone = list(1);
  ok(throwsLike(() => new MenuWalk({ press: none.press, frame: none.frame, draws: () => none.draws }).to([{ row: ['Sensor Cleaning'] }]), /none of the goals on any of the 2 tabs/) && none.keys.join() === 'down,down', `a goal on no tab: refused after the tabs came round: ${none.keys}`);
  lone.at = 'card'; lone.press('down'); lone.press('down');
  ok(throwsLike(() => walk(lone), /no bar colour learned/) && lone.keys.length === 2, 'a walk that starts in a list of two bars: refused, no key pressed');
  // a canvas the VSC scales onto a wider frame (the TG-5s: their 640-wide canvas on a 960-wide TFT area, the
  // horizontal step 2728, X): the canvas's size behind the frame, a canvas box's frame pixels (those whose sampled
  // column is in the box: 60..359 for 40..239), one to one at 4096
  const c1 = canvasOf([W, H], [4096, 4096]), c2 = canvasOf([960, 480], [2728, 4096]);
  ok(c1.size.join() === `${W},${H}` && c1.box([X, 40, X + 199, 59]).join() === [X, 40, X + 199, 59].join() && c2.size.join() === '640,480' && c2.box([40, 40, 239, 59]).join() === '60,40,359,59',
    `canvasOf: one to one at 4096; 640 x 480 behind 960 x 480 at 2728, the box 40..239 on 60..359: ${c2.size}, ${c2.box([40, 40, 239, 59])}`);
  // the Menu_Viewer look on a frame 1.5 times as wide (320 to 480, the step 4 ceil(319 x 1024 / 480) = 2724, as the
  // firmware's form): walked with the steps; without them the canvas's full clear does not cover the frame
  const wide = (m, sh) => ({ ...m, frame: () => { const [, , words] = m.frame(), out = new Uint32Array(480 * H); for (let y = 0; y < H; y++) for (let i = 0; i < 480; i++) out[y * 480 + i] = words[y * W + Math.floor((i * sh + 2048) / 4096)]; return [480, H, out]; } });
  const ws = viewer(), wsm = wide(ws, 2724), wn = viewer(), wnm = wide(wn, 2724);
  const ww = new MenuWalk({ press: ws.press, frame: wsm.frame, draws: () => ws.draws, steps: () => [2724, 4096] });
  ww.to(GOALS);
  ok(ws.done && ws.keys.join() === 'down,right,down,ok,down,ok,up,ok' && throwsLike(() => new MenuWalk({ press: wn.press, frame: wnm.frame, draws: () => wn.draws }).to(GOALS), /no full clear/)
    && throwsLike(() => new MenuWalk({ press: wn.press, frame: wnm.frame, draws: () => wn.draws, steps: () => null }).to(GOALS), /scaler is not read/),
  `a scaled canvas: walked with the OSD steps (${ws.keys}); without them refused (no full clear covers the frame), with an unread scaler refused`);
  // a tab of one row (the TG-5s' Custom Menu, X): read at the first row's place a longer tab showed; a walk that starts
  // there has no such place and is refused
  const oneTab = (start) => menu('frame', {
    shoot: { title: 'Shooting Menu 1', rows: ['Reset', 'Picture Mode', 'Image Aspect'], cursor: null, top: 40, page: 0, next: 'custom' },
    custom: { title: 'Custom Menu', rows: ['MF Assist'], cursor: null, top: 40, page: 0, next: 'setup' },
    setup: { title: 'Setup Menu', rows: ['Clock', 'Card Setup', 'Language', 'Firmware'], cursor: null, top: 40, page: 0, next: 'shoot', ok: { 'Card Setup': 'card' } },
    card: { title: 'Card Setup', rows: ['All Erase', 'Format'], cursor: 0, top: 100, page: 0x0a0a0a, ok: { Format: 'yes' } },
    yes: { title: 'Format', rows: ['Yes', 'No'], cursor: 1, top: 120, page: 0x0a0a0a, ok: { Yes: 'done' } },
  }, start);
  const ot = oneTab('shoot'), os = oneTab('custom');
  ok(walk(ot) && ot.done && ot.keys.join() === 'down,down,right,down,ok,down,ok,up,ok' && throwsLike(() => walk(os), /screen with no list/) && os.keys.length === 0,
    `a tab of one row: passed at the place of a longer tab's first row (${ot.keys}); a walk starting there refused`);
}

// (firmware) the play session's card on the model of OM_EMU_MODEL (E143 by default), a body whose file system runs
// natively (src/fw/models.mjs card_fs); the HLS media side's parts where it runs that too (card_fs.hls)
export async function storageSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const P = await import('../src/lab/play.mjs');
  const { labEnv, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { A, MODEL, ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  if (!STORAGE) return { checks: 1, bad: [`${MODEL}: src/fw/models.mjs card_fs does not run the card's file system natively`] };
  const resBlock = loadBlock();
  const { SHOTS, MOVIE } = cardQueries(A);
  // the first picture's file: the DCF module's initial names (src/fw/facts.mjs fileSystem names)
  // the bodies whose DCF remain movie time answers 0 on the card (the E144 family but the E142 lineage, and E134: the
  // blank store's 4K 60p mode has no rate in their tables, docs/hle-gaps/4.8.md 4.8.5; E134 X, its mode 1 at 60 and the
  // rate check's logs 0x3a040001 and 0x39000105): strictly, so an answer flags the table; S-SCENE's live view on the
  // E143 family only (its banks are E143's: on the E144 family 0x50534dd1's address is not the table's, X)
  const MOVIE_ZERO = ['E144', 'E139', 'E137', 'E125', 'E134'].includes(MODEL), LIVE_VIEW = BOARD.family === 'E143';
  const names = STORAGE.names, DIR = `DCIM/100${names.folder}`, FILE1 = `${DIR}/${names.file}0001.${names.ext}`;
  let saved = null;
  const session = (card) => {
    const env = { ...labEnv({ resBlock, nand: loadNand() }), card };
    const s = new P.PlaySession(env, { opts: { start: 'shooting', touch: 'off', us_clock: 'lab' }, lang: 'en', device: 'tft', start: [7, 1, 1], out: null, tag: 'play', png: 'none' });
    s.enter();
    return s;
  };
  // the firmware's counts once the shooting screen shows them (S1 leaves the date prompt; X: E146's movie time query
  // answers 0 before, at the date prompt; why is not read)
  const native = (s) => {
    s.key('s1', 'down'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 150e6); s.key('s1', 'up'); s.camapp.pump();
    s.idle_slice(s.lab.lab_time() + 1500e6);
    const lab = s.lab, shots = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0;
    const buf = lab.alloc(new Uint8Array(24), 4);
    lab.call(MOVIE, { a0: buf }, null, null, 2000000);
    const b = lab.sim.read(buf, 24);
    return { shots, movie_ms: (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0 };
  };
  // a blank 8 GiB card, kept by the host at the end
  const host = (card) => ({ open: () => card, save: (c) => { saved = cardImage(c); } });
  const blank = new SdCard();
  let s = session(host(blank)), first;
  try {
    const st = s.steps.find((x) => x.storage)?.storage;
    ok(st && st.mounted && st.formatted, `the insertion formatted the blank card and mounted it: ${JSON.stringify(st && { mounted: st.mounted, formatted: st.formatted, drive_status: st.drive_status })}`);
    ok(st && st.dcf?.folder === 100 && st.dcf?.file === 1, `the DCF numbering mount: folder 100, file 1 next: ${JSON.stringify(st?.dcf)}`);
    ok(st && st.log.some(([k, d]) => k === 'mount' && /^error 0xe08/.test(d)), 'the first mount found no file system (0xe08)');
    ok((s.storage.status_word() & 0x1000) !== 0, 'the drive status has the mount bit natively');
    const vol = new FatVolume((lba, n) => blank.read(lba, n), mbrPartition(blank.read(0, 1))?.start ?? 0);
    ok(mbrPartition(blank.read(0, 1))?.type === 0x0c && vol.type === 'FAT32', `MBR and boot sector: one FAT32 partition: ${vol.type}`);
    ok((ON_LAB_MODEL ? vol.label === 'OM SYSTEM  ' : vol.label.trim() !== '') && vol.fsType === 'FAT32   ', `the firmware's label and type: '${vol.label}' '${vol.fsType}'`);
    const fsi = vol.fsInfo(), free = vol.freeClusters();
    ok(fsi !== null && fsi.free === free, `FSInfo's free count ${fsi?.free} is the FAT's ${free}`);
    ok(vol.total <= blank.sectors - vol.start, 'the partition fits the card');
    first = native(s);
    ok(first.shots > 0 && (MOVIE_ZERO ? first.movie_ms === 0 : first.movie_ms > 0), `the firmware's remaining shots and movie time from the card${MOVIE_ZERO ? ' (the movie time 0, hle-gaps/4.8.md 4.8.4)' : ''}: ${JSON.stringify(first)}`);
  } catch (e) { bad.push(`8 GiB session: ${e.message.slice(0, 400)}`); }
  s.close();
  ok(saved !== null, 'the host kept the card the firmware wrote');
  // the saved card mounts without a format
  if (saved) {
    s = session(host(cardFromImage(saved)));
    try {
      const st = s.steps.find((x) => x.storage)?.storage;
      ok(st && st.mounted && !st.formatted, `a saved card mounts without a format: ${JSON.stringify(st && { mounted: st.mounted, formatted: st.formatted })}`);
      ok(first && JSON.stringify(native(s)) === JSON.stringify(first), 'the same card, the same count and movie time');
    } catch (e) { bad.push(`saved card session: ${e.message.slice(0, 400)}`); }
    s.close();
  }
  // a player keeps the card in the slot across its sessions (a power cycle): the second start mounts it unformatted
  {
    const { loadImage, createHash } = await import('../checks/lib/env.mjs');
    const { Player } = await import('../src/lab/player.mjs');
    const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
      { rom: loadImage(), resBlock, nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
    const st = () => pl.session.steps.find((x) => x.storage)?.storage;
    try {
      pl.open_session();
      const a = st();
      ok(pl.stand_ins_in_use().includes('S-SDCARD') && pl.stand_ins_in_use().includes('H-FILEINIT'), 'the player lists the card\'s stand-ins');
      pl.close_session(); pl.open_session();
      const b = st();
      ok(a?.formatted === true && b?.formatted === false && b?.mounted === true, `a power cycle keeps the card: formatted ${a?.formatted}, then ${b?.formatted}`);
    } catch (e) { bad.push(`player: ${e.message.slice(0, 400)}`); }
    try { pl.close_session(); } catch { /* closed */ }
  }
  // S2 with S-SCENE's live view: the picture's file through the file module's own requests (S-RECFILE; on E143
  // REC_FILE natively from REC_IMAGE's packet, src/lab/rec.mjs, with the clock set first through the firmware's clock
  // setting 0x5012b7a7, so the header the firmware builds carries its date), read back independently; the next
  // session's DCF numbering mount and image count find it
  {
    const { loadImage, createHash } = await import('../checks/lib/env.mjs');
    const { Player } = await import('../src/lab/player.mjs');
    const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
    const { jpegOfFrame } = await import('../src/lab/jpeg.mjs');
    const { decodeJpeg } = await import('../refs/jpeg.mjs');
    const { readExif, jpegSegments } = await import('../refs/exif.mjs');
    const { runtime, disasm } = await import('../src/lab/hle.mjs');
    const { encoderStream, REC_STAND_INS } = await import('../src/lab/rec.mjs');
    const { pack } = await import('../src/util/bytes.mjs');
    const card = new SdCard();
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true },
      { rom: loadImage(), resBlock, nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    try {
      pl.open_session();
      // E132 stays in its start's date and time setting, where S-EXPOSE does not plan, until its fields are answered
      if (MODEL === 'E132') familyStart(pl.session, MODEL);
      const rec = pl.session.storage.rec, DATE = [2026, 11, 8, 12, 34, 56], HEADER = rec?.header, body = EXIF_BODY[MODEL], setRuns = [], stamps = Object.assign([], { harness: [] });
      let fold = null;
      let clockSet = null;
      const still = rec?.image?.encode && STILL_PATH[MODEL] ? { ...STILL_PATH[MODEL], runs: new Map(), requests: [] } : null;
      // the DCF name: the file letter, the month in hex and the day of the capture's stamp (docs/hle-gaps/4.8.md 4.8.9)
      const file1 = rec ? `${DIR}/P${DATE[1].toString(16).toUpperCase()}${String(DATE[2]).padStart(2, '0')}0001.${names.ext}` : FILE1;
      if (rec) {
        const early = pl.stand_ins_in_use().filter((n) => REC_STAND_INS.includes(n) && !['H-EXIFINIT', 'H-STBPROP'].includes(n));
        ok(!pl.stand_ins_in_use().includes('S-RECFILE') && !early.length, `${MODEL}: REC_FILE natively, S-RECFILE not in use; no stand-in of the recorder's listed before a picture (docs/hle-gaps/4.3.md 4.3.67): ${early.join(' ')}`);
        const lab = pl.session.lab, at = lab.alloc(new Uint8Array(10), 4);
        lab.sim.write(at, pack('<HBBBBBBH', ...DATE, 0, 0));
        lab.call(rec.R.clock_set, { a0: at }, null, null, 2000000);
        pl.session.settle('the clock setting');
        // the shot's clock read (rec.mjs clock_read): its lab time and what the clock gave into a0 (year u16, month,
        // day, hour, minute, second). S-EXIFPRM's call of it (lab.call: the bodies whose EXIF block the lab fills), else
        // the firmware's own reads (TAKE's still states natively, E143's default: seen at their returns, mdr at entry)
        clockSet = lab.lab_time();
        const date = (a) => { const b = lab.sim.read(a, 7); return [b[0] | b[1] << 8, ...b.subarray(2, 7)]; };
        const call = lab.call.bind(lab), into = [], rets = new Set();
        lab.call = (fn, regs, ...more) => {
          const r = call(fn, regs, ...more);
          if (fn === rec.clock_read) stamps.harness.push({ t: lab.lab_time(), date: date(regs.a0 >>> 0) });
          return r;
        };
        lab.observe(rec.clock_read, (l, r) => {
          into.push(r.a0 >>> 0);
          const ret = disasm(r.mdr >>> 0);
          if (rets.has(ret)) return;
          rets.add(ret);
          l.observe(ret, (l2) => { if (into.length) stamps.push({ t: l2.lab_time(), date: date(into.pop()) }); }, 'test: the clock read\'s return');
        }, 'test: the clock read');
        // the EXIF set's runs, seen at its entry (where the rule reads it: S-EXIFPRM runs it natively)
        if (rec.exif_set()) lab.observe(rec.R.exif.set, (l, r) => setRuns.push(r.a0 >>> 0), 'obs-exif-set');
        else fold = recordOf(lab, rec.R.exif.size);        // (the shot's record as the serializer is given it: test_exifold.mjs)
        // the still path's landmarks (STILL_PATH), counted through the shot; the request's copy at the stage-table fill
        if (still) {
          for (const [what, at] of still.at) { still.runs.set(what, 0); lab.observe(at, () => still.runs.set(what, still.runs.get(what) + 1), 'obs-still'); }
          lab.observe(still.select, (l, r) => still.requests.push(l.sim.read((r.a0 >>> 0) + 4, still.size)), 'obs-still-select');
        }
      }
      const SHOT = [{ type: 'token', token: 'WAIT:100' }, { type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' },
        { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }];
      // on S-TAKEPIC's route (control camapp 3, E143's default) the shot is the application's, which frees it through
      // api_rec's free at the next S1 (docs/hle-gaps/4.1.md 4.1.19): an S1 after the shot, so H-SHOTALLOC's checks below
      // find the entry freed and TAKE's free run once, as where H-SHOTALLOC frees the shot itself
      const route = !!pl.session.camapp.takepic_on, NEXT_S1 = [{ type: 'token', token: 'WAIT:300' }, { type: 'key', id: 's1', action: 'down' }, { type: 'token', token: 'WAIT:300' }, { type: 'key', id: 's1', action: 'up' }];
      for (const inp of [...(LIVE_VIEW ? [{ type: 'scene', change: { liveview: true } }] : []), ...SHOT, ...(route ? NEXT_S1 : [])]) pl.run_input(inp);
      const s2 = pl.session, img = s2.camapp.images[0];
      if (rec) ok(rec.started && rec.waiting(), `REC_FILE (task ${rec.R.task.id}) started at the picture and waiting on its input again`);
      ok(img?.file?.path === `${names.drive}:\\${file1.replaceAll('/', '\\')}`, `S2 wrote the picture's file: ${JSON.stringify(img?.file)}`);
      // with the play module natively (control camapp 3, E143's default) the stream carries the firmware's DHT
      // (A-JPEGDHT-1, src/lab/camapp.mjs record_picture), as S-CARD's file does
      const dht = s2.camapp.play_native ? { dht: s2.camapp.play_native.dht } : {};
      const jfif = img ? jpegOfFrame(s2.picture_frame(s2.camapp.views.get(img.release) ?? null), dht) : null;
      // natively the file is the firmware's header and the encoder's stream after it (src/lab/rec.mjs S-JPEGENC)
      const stream = jfif && rec ? encoderStream(jfif) : null, want = jfif && (rec ? { length: HEADER + stream.length } : jfif);
      const vol = new FatVolume((lba, n) => card.read(lba, n), mbrPartition(card.read(0, 1)).start);
      const e = vol.find(file1);
      ok(e && !e.dir && want && e.size === want.length, `the directory entry ${file1}: ${JSON.stringify(e && { size: e.size, cluster: e.cluster })}, the file ${want?.length} bytes`);
      const data = e ? vol.data(e) : null;
      if (rec) {
        // the header maker runs after the encode, and its XMP segment's last 2 bytes overwrite the stream's SOI
        ok(data && stream && data.subarray(HEADER + 2).every((b, i) => b === stream[i + 2]), 'the bytes after the header are the lab\'s JPEG stream (but its SOI)');
        const segs = data ? jpegSegments(data) : [], x = data ? readExif(data) : null, t = (m, k) => m?.get(k)?.trim?.();
        const tables = body?.xmp ? 3 : 2;
        ok(segs[1]?.marker === 0xE1 && (!body?.xmp || segs[2]?.marker === 0xE1) && segs[tables]?.at === HEADER + 2, `SOI, APP1 Exif, ${body?.xmp ? 'APP1 XMP, ' : ''}then the stream's tables: ${segs.slice(0, 4).map((g) => `${g.marker.toString(16)}@${g.at}`).join(' ')}`);
        // the dates the clock gave at the shot's read: the set's, its second counted on from the set (the clock's own
        // seconds start there, X: 12:34:57 1.00 s after it). The read comes about 1 s after the set, so which second
        // it gives follows where the shot falls (X: 0.95 s after the set until H-AUDSTART ran before the lens's
        // start, 1.03 s since, the WAIT:100 before S1 then ending 183.5 ms after it began, not 116.7;
        // docs/hle-gaps/4.1.md 4.1.42), and the check compares the file's dates with the read's
        const fmt = (d) => `${d[0]}:${d.slice(1, 3).map((v) => String(v).padStart(2, '0')).join(':')} ${d.slice(3).map((v) => String(v).padStart(2, '0')).join(':')}`;
        const reads = stamps.harness.length ? stamps.harness : stamps, stamp = reads.length === 1 ? reads[0] : null;
        const elapsed = stamp ? Math.floor((stamp.t - clockSet) / 1e9) : null, dt = stamp ? fmt(stamp.date) : null;
        ok(stamp && fmt(stamp.date.slice(0, 5)) === fmt(DATE.slice(0, 5)) && stamp.date[5] === DATE[5] + elapsed,
          `the shot's clock read: ${stamps.harness.length} by S-EXIFPRM, ${stamps.length} by the firmware, ${dt} ${stamp ? ((stamp.t - clockSet) / 1e6).toFixed(1) : '?'} ms after the clock's set to ${fmt(DATE)}`);
        ok(body && t(x?.ifd0, 0x10F) === body.make && t(x?.ifd0, 0x110) === body.model, `the firmware's Make and Model (refs/exif.mjs): '${t(x?.ifd0, 0x10F)}' '${t(x?.ifd0, 0x110)}', ${MODEL}'s '${body?.make}' '${body?.model}'`);
        ok(dt && x?.ifd0.get(0x132) === dt && x?.exif?.get(0x9003) === dt && x?.exif?.get(0x9004) === dt, `the firmware's dates are the clock's ${dt}: ${x?.ifd0.get(0x132)}, ${x?.exif?.get(0x9003)}, ${x?.exif?.get(0x9004)}`);
        const version = x?.exif ? String.fromCharCode(...x.exif.get(0x9000)) : null;
        // IFD1's thumbnail length: where REC_IMAGE runs natively Jpeg_Result's own write of the thumbnail record's
        // length, S-JPEGENC's thumbnail's (docs/hle-gaps/4.3.md 4.3.58; test_exifsrc.mjs pins the tags against the
        // records), else the one S-JPEGENC writes in its place (docs/model-survey.md finding 178; test_exif_old.mjs)
        const whole = !!rec.image && !rec.image.encode;       // (the bodies before the OM-1: src/lab/rec.mjs image_queue)
        const thumbLen = (rec.result ?? rec.images[0]?.results?.[0])?.thumb?.len ?? null;
        ok(version === body?.version && x.makernote?.header === body.notes && x.ifd1?.has(0x201) && thumbLen > 0 && x.ifd1.get(0x202) === thumbLen,
          `ExifVersion ${version} (${MODEL}'s ${body?.version}), the maker notes '${x?.makernote?.header}' (${MODEL}'s '${body?.notes}', ${x?.makernote?.length} bytes), IFD1's thumbnail slot of length ${thumbLen} (S-JPEGENC's thumbnail): ${x?.ifd1?.get(0x202)}`);
        // REC_IMAGE's own task made the picture where REC is recFile's version, E143, E146 and E147 (src/lab/rec.mjs
        // H-RECIMAGE, S-RECREQ; docs/hle-gaps/4.3.md 4.3.3, 4.3.5), and on the 16 bodies before them
        // (test_recimage_old.mjs has their brackets)
        if (whole) {
          const used = pl.stand_ins_in_use(), run = rec.images[0], y = run?.reply;
          ok(['H-RECFILE', 'H-RECIMAGE', 'S-RECREQ', 'S-JPEGENC'].every((n) => used.includes(n)) && !used.includes('S-RECIMAGE'), `REC_IMAGE natively, S-RECIMAGE not in use: ${used.filter((n) => /REC|JPEG/.test(n)).join(' ')}`);
          ok(rec.images.length === 1 && run.task === rec.image.task.id && run.encoded === 1 && rec.waiting(rec.image.task.id) && y?.status === 0 && y.free === 1 && y.header === HEADER && y.size === HEADER + stream.length && y.aspect === run.take[12417] && run.alive === 0,
            `the encode ran once in REC_IMAGE's task (${rec.image.task.id}), which waits again; REC_FILE's reply ${JSON.stringify(y)}, pAlive ${run?.alive}`);
        } else if (rec.image) {
          const used = pl.stand_ins_in_use(), run = rec.images[0], y = run?.reply, fill = run?.fills;
          const hx8 = (v) => (v == null ? String(v) : `0x${(v >>> 0).toString(16).padStart(8, '0')}`);
          // the imgpro unit's init H-RECIMGPRO's at the picture, or H-IMGPROINIT's at the start where control camapp 3
          // ran it (rec.mjs imgpro_by_rec; docs/hle-gaps/4.3.md 4.3.30)
          ok(['H-RECFILE', 'H-RECSHARED', rec.imgpro_by_rec() ? 'H-RECIMGPRO' : 'H-IMGPROINIT', 'H-RECIMAGE', 'S-RECREQ', 'S-IMGPRO'].every((n) => used.includes(n)) && !used.includes('S-RECIMAGE'), `REC_IMAGE natively, S-RECIMAGE not in use: ${used.filter((n) => /REC|IMGPRO|JPEG/.test(n)).join(' ')}`);
          ok(rec.images.length === 1 && run.task === rec.image.task.id && run.encoded === 1 && rec.waiting(rec.image.task.id), `the encode ran once in REC_IMAGE's task (${rec.image.task.id}), which waits on its queue again: ${JSON.stringify(run && { task: run.task, encoded: run.encoded })}`);
          // S-JPEGENC from ImageParam's parameter set on, at the points the rule reads (fact rec_image encode; E146
          // and E147 since 2026-11-11): CreateParam, the create (its handle in the packet, on E146 and E147 in the
          // image record), ImageParam's body and the release natively (docs/hle-gaps/4.3.md 4.3.4, 4.3.9); the handle read
          // at the rule's id the one ImageParam hands the set
          const steps = run?.steps;
          ok(steps && steps.set === 1 && steps.run === 1 && steps.result === 1 && steps.id !== 0 && steps.id === steps.handle && steps.released === 1, `S-JPEGENC's steps: the parameter set skipped once, the run and Jpeg_Result stood in once, the create's id (the set's handle) and the release native: ${JSON.stringify(steps)}`);
          // ImageParam's four sources natively find their buffers in the shot H-SHOTALLOC allocated: no error log from
          // the post to the parameter set's call (until 2026-11-14, with no shot in TAKE's table, each source's lookup
          // logged TAKE's 0x25000402 and MM's handle-to-address 0x08010004 for handle 0: four pairs a shot, on E146
          // and E147 the first lookup's log twice; that is what this check gives with H-SHOTALLOC taken out, X)
          ok(JSON.stringify(run?.errlog) === '[]', `no error log up to the parameter set's call (ImageParam's sources find the shot's buffers): ${JSON.stringify(run?.errlog)}`);
          // H-SHOTALLOC (src/fw/facts.mjs takeShot; docs/hle-gaps/4.3.md 4.3.13): the shot api_rec's allocation gave, its
          // entry as TAKE's allocation left it (the flags of the Bayer and thumbnail handles 1, the record 4, and the
          // buffers 0x10 and 0x40, which ImageParam's sources look up; each handle not 0), its record the block the
          // EXIF set ran on (the packet's pExifParam) and the one TAKE's own lookup gives while it is allocated;
          // after the shot api_rec's free has left the entry's flags 0, and the lookup then gives none (its log)
          const T = rec.shot, sh = run?.shot, eb = sh?.entry ?? new Uint8Array(32), h16 = (o) => eb[o] | eb[o + 1] << 8;
          const flagsNow = T && sh ? ((b) => b[0] | b[1] << 8)(s2.lab.sim.read(T.record.table + T.record.entry * sh.id, 2)) : null;
          ok(T && sh && used.includes('H-SHOTALLOC') === !pl.session.camapp?.takepic_replies && sh.id >= 1 && sh.id < T.record.ids && (sh.flags & 0x55) === 0x55 && [2, 10, 12, 16, 24].every((o) => h16(o) !== 0)
            && sh.record === setRuns[0] && sh.record === ((eb[T.record.at] | eb[T.record.at + 1] << 8 | eb[T.record.at + 2] << 16 | eb[T.record.at + 3] << 24) >>> 0) && flagsNow === 0,
            `H-SHOTALLOC: the shot ${sh?.id} of TAKE's table (ids below ${T?.record.ids}), its flags 0x${sh?.flags?.toString(16)} (want the bits 0x55), its handles ${[2, 10, 12, 16, 24].map((o) => `+${o} 0x${h16(o).toString(16)}`).join(' ')} (each not 0), its record ${hx8(sh?.record)} the EXIF set's block ${hx8(setRuns[0])}; the entry's flags after the shot ${flagsNow} (want 0: freed)`);
          // the still path's coverage (STILL_PATH; docs/hle-gaps/4.3.md 4.3.12): each landmark's runs in the shot, the
          // control (the per-shot EXIF fill) once, so an observer that never fires cannot pass
          const runs = still ? still.at.map(([what, , n]) => [what, n, still.runs.get(what)]) : [];
          const off = runs.filter(([, n, got]) => got !== n).map(([what, n, got]) => `${what} ${got} (want ${n})`);
          ok(still && off.length === 0, still ? `the still path runs as pinned: ${off.length ? off.join('; ') : runs.map(([what, , got]) => `${what} ${got}`).join(', ')}` : `${MODEL}: no still-path table (STILL_PATH) for a body whose REC_IMAGE runs natively`);
          // the stage-table fill once, on the request as CreateParam and the create leave it for a still in the lab's
          // record: the format word (+8) from the record's picture mode and the flags (+12; bit 19 the create's for 11
          // and 12) as STILL_PATH gives them; the kind and option bytes 0 (4.3.12)
          const q = still?.requests ?? [], b = q[0] ?? new Uint8Array(0), word = (o) => `0x${((b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0).toString(16)}`;
          const wq = still?.request ?? {}, hx = (v) => `0x${(v >>> 0).toString(16)}`;
          ok(q.length === 1 && word(8) === hx(wq.format) && word(12) === hx(wq.flags) && b[still.kind] === 0 && b[still.option] === 0,
            `the stage-table fill once (${q.length}), the request's format word ${word(8)} (want ${hx(wq.format)}), flags ${word(12)} (want ${hx(wq.flags)}), kind byte (+${still?.kind}) ${b[still?.kind]}, option byte (+${still?.option}) ${b[still?.option]} (want 0)`);
          ok(y && y.status === 0 && y.free === 1 && y.header === HEADER && y.size === HEADER + stream.length && run.alive === 0, `REC_FILE's reply (S-RECREQ): ${JSON.stringify(y)}, pAlive ${run?.alive}`);
          ok(fill?.length === 1 && fill[0].mode === 4 && fill[0].dst === y?.addr && fill[0].bytes === HEADER && fill[0].value === 0, `the header area cleared by the imgpro unit natively (one linear fill of 0 over the buffer's ${HEADER} bytes): ${JSON.stringify(fill)}`);
          ok(y?.aspect === run.take[12417] && run.take[40401] === 1, `ImgAspect from the record's aspect, TAKE's setting 12417 (${run?.take?.[12417]}): ${y?.aspect}; the bracket's 40401 ${run?.take?.[40401]}`);
          ok(x?.exif?.get(0x8827) === 200 && x?.exif?.get(0x8831) === 200, `the ISO REC_IMAGE derives from the record's +38174, the strobe decision's Sv (setting 50522, StlRdy1's request since 2026-11-22; 25 when it was 0) (rec_bracket_after_trig 0x5053bfe2: the shot's record's +38174, on E146 and E147 +37826; on E143 also the SvAdj rec_bracket_update_iso 0x5053bca6 sets), ISO and StandardOutputSensitivity: ${x?.exif?.get(0x8827)} ${x?.exif?.get(0x8831)}`);
          // and that ISO is REC_IMAGE's converter's answer for the Sv, at the place src/fw/facts.mjs recImage reads on
          // each body (fact rec_image iso; docs/hle-gaps/4.3.md 4.3.56), the Sv the strobe decision's setting 50522 at
          // the picture (test_exifsrc.mjs pins the record's Sv to it); the converter's 320 for Sv 1706 the control that
          // the place converts and does not answer 200 for every input
          const conv = (sv) => s2.lab.call(rec.image.iso, { d0: sv, d1: 0, a0: 0 }, null, null, 2000000).d0;
          const sv50522 = s2.lab.call(rec.image.settings, { d0: 50522, d1: 0, a0: 0 }, null, null, 2000000).d0 & 0xFFFF;
          const isoConv = conv(sv50522), isoCtl = conv(1706);
          ok(x?.exif?.get(0x8827) === isoConv && isoConv === 200 && isoCtl === 320, `the file's ISO ${x?.exif?.get(0x8827)} is REC_IMAGE's converter's (${hx8(rec.image.iso)}) answer ${isoConv} for setting 50522's Sv ${sv50522}; the converter's control, Sv 1706: ${isoCtl} (want 320)`);
        }
        // the EXIF set natively where the rule reads it (E143, E146, E147; src/lab/rec.mjs S-EXIFPRM after IMG_PRECON's
        // init, H-RECPRECON's or on TAKE's native route H-EXPINIT's,
        // docs/hle-gaps/4.3.md 4.3.11): run once for the shot, on the packet's block, seen at its entry; in the file
        // (refs/exif.mjs) what it writes over the template's: X and Y resolution 350/1 (the template's 0/0), the
        // digital zoom ratio from the record's +38028 (100/100 since 2026-11-16: the shot-record fill's 100 where
        // setting 33729 is not 1, 0x503bbca3, H-TAKEFILLS; 0/100 on S-EXIFPRM's copies before), the time offsets; and its conversions of takepic's
        // shooting values. Tv and Av come from TAKE's exposure record, which S-EXIFPRM fills with TAKE's own fill from
        // the settings store and copies as takepic does, with TAKE_EXPOSE's shutter range (src/fw/facts.mjs
        // takeExposure, docs/hle-gaps/4.3.md 4.3.13): on E143 S-EXPOSE's plan published them, Tv 2052 for the default
        // scene, which the set gives as 1/250 s (X); E146's and E147's own plan has Tv 1924, which their set gives as
        // 1/200 s (X). Until 2026-11-14 their start ended at a GUI state where S-EXPOSE does not plan, and this shot
        // (S1 and S2 from the start) found Tv 0, the set's 1 s; since then it ends on the shooting screen
        // (src/lab/play.mjs H-CHAINREST). FNumber was 0/10 until 2026-11-17 (the lens flag +37982 bit 12 is the lens
        // fill's lens step's); since then the lens fill and the third fill run (H-TAKEFILLS, the EXIF set from the
        // third fill) and FNumber is the set's of the plan's Av: E143 Av 1276, 56/10; E146 and E147 Av 1404, 63/10 (X)
        if (rec.exif_set()) {
          const used = pl.stand_ins_in_use();
          const EXPOSURE_TIME = { E143: '[1,250]', E146: '[1,200]', E147: '[1,200]' }[MODEL];
          const F_NUMBER = { E143: '[56,10]', E146: '[63,10]', E147: '[63,10]' }[MODEL];
          const want = `[350,1] [350,1] [100,100] ${EXPOSURE_TIME} ${F_NUMBER}`;
          const tags = [[0x011A, 'ifd0'], [0x011B, 'ifd0'], [0xA404, 'exif'], [0x829A, 'exif'], [0x829D, 'exif']].map(([k, d]) => JSON.stringify(x?.[d]?.get(k)));
          // (IMG_PRECON's module init 0x502a49b3, whose white-balance table the set's gains read, runs once before the
          // first picture: on TAKE's native route H-EXPINIT runs it at the start, as USTART2's stage does (0x501e8ec0),
          // and H-RECPRECON does not run; on the stand-in route H-RECPRECON runs it at the first picture. The set runs
          // once either way: from the lab's S-EXIFPRM, in TAKE's third fill where H-TAKEFILLS runs (docs/hle-gaps/4.1.md
          // 4.1.32); with TAKE_MAIN's still states natively (take_still, E143's default since 4.1.33 round 3) TAKE_MAIN
          // takes the take-picture request and runs its third fill itself, so the lab's count is 0 and the one run is
          // the one seen at the set's entry (X, 2026-12-05)
          const precon = rec.precon_by_rec() ? 'H-RECPRECON' : 'H-EXPINIT';
          const preconRan = precon === 'H-RECPRECON' ? rec.precon_init : !rec.precon_init && !used.includes('H-RECPRECON');
          const labSets = pl.session.camapp?.take?.still ? 0 : 1;
          ok(used.includes(precon) && preconRan && rec.exif_sets === labSets && setRuns.length === 1, `the EXIF set ran natively once, after IMG_PRECON's init by ${precon} (${used.filter((n) => /PRECON|EXPINIT|EXIF/.test(n)).join(' ')}): ${rec.exif_sets} by the lab's count, ${setRuns.length} seen at its entry 0x${rec.R.exif.set.toString(16)}`);
          // H-TAKEFILLS and S-EXIFPRM listed where they ran (rec.mjs recStandIns, docs/hle-gaps/4.3.md 4.3.55, 4.3.67):
          // on TAKE's native still route TAKE_MAIN made the shot's fills and the lab ran neither (both counts 0)
          const twoOf = ['H-TAKEFILLS', 'S-EXIFPRM'].filter((n) => used.includes(n)).join(' '), still2 = !!pl.session.camapp?.take?.still;
          ok(still2 ? twoOf === '' && rec.take_fill_runs === 0 && rec.exif_params === 0 : twoOf === 'H-TAKEFILLS S-EXIFPRM' && rec.take_fill_runs === 1 && rec.exif_params === 1,
            `H-TAKEFILLS and S-EXIFPRM in the list where they ran (${still2 ? 'native' : 'stand-in'} route): '${twoOf}', runs ${rec.take_fill_runs} and ${rec.exif_params}`);
          ok(tags.join(' ') === want && x?.exif?.get(0x9010) === x?.exif?.get(0x9011) && /^[+-]\d\d:\d\d$/.test(x?.exif?.get(0x9010) ?? ''),
            `the EXIF set's values: X and Y resolution, DigitalZoomRatio, ExposureTime and FNumber ${tags.join(' ')} (want ${want}), OffsetTime ${x?.exif?.get(0x9010)}`);
          // TAKE's exposure record as S-EXIFPRM copied it: its Tv (+6) and Av (+10) the settings 41002 and 41018 as
          // the fill reads them (the rule's settings read), on E143 S-EXPOSE's plan's (camapp.mjs AE_PLAN +6, +14)
          const ex = rec.images[0]?.exposure ?? {}, setting = (id) => (s2.lab.call(rec.image.settings, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 << 16) >> 16;
          const plan = s2.camapp.plan, tv = setting(41002), av = setting(41018);
          ok(rec.exposure && ex[6] === tv && ex[10] === av && (MODEL !== 'E143' || (tv === plan?.tv && av === plan?.av && tv === 2052)),
            `TAKE's exposure record copied into the shot's: Tv ${ex[6]}, Av ${ex[10]} (settings 41002 ${tv}, 41018 ${av}; S-EXPOSE's plan ${JSON.stringify(plan && { tv: plan.tv, av: plan.av })})`);
          // the control: the dates are the EXIF set's, from its block's time record; a fresh copy of the template with
          // the clock read after the clock is set to another date gets that date from the set, and keeps the
          // template's empty DateTimeOriginal without it
          const lab = s2.lab, X = rec.R.exif, D2 = [2025, 3, 4, 5, 6, 8], at = lab.alloc(new Uint8Array(10), 4);
          const block = (set) => {
            const b = lab.alloc(new Uint8Array(X.size), 64);
            lab.call(X.copy, { a0: b }, null, null, 2000000);
            lab.call(rec.clock_read, { a0: b + X.time }, null, null, 2000000);
            if (set) lab.call(X.set, { a0: b }, null, null, 2000000);
            return rec.text(b + X.date.original, 20);
          };
          lab.sim.write(at, pack('<HBBBBBBH', ...D2, 0, 0));
          lab.call(rec.R.clock_set, { a0: at }, null, null, 2000000);
          const withSet = block(true), without = block(false);
          lab.sim.write(at, pack('<HBBBBBBH', ...DATE, 0, 0));
          lab.call(rec.R.clock_set, { a0: at }, null, null, 2000000);
          ok(withSet === '2025:03:04 05:06:08' && without === '', `a fresh block with the clock at 2025-03-04 05:06:08: the EXIF set's DateTimeOriginal '${withSet}', without it '${without}' (the template's)`);
        }
        // the bodies whose EXIF set the lab does not run (rec.mjs exif_values, fact exif_shot; docs/model-survey.md
        // finding 175): ExposureTime, FNumber, ISO and FocalLength in the file are the plan's and the lens's. The plan
        // to a third of a stop: the firmware's conversions round to its nominal values, the E118 family's f-number down
        // (Av 1276, F5.6, is F5.0 in the file and on E118's screen, X), and exactly as the shooting screen shows them
        // at the default scene (X, EXIF_SHOWN). Then two more blocks from S-EXIFPRM without a picture: at EV 8 they
        // follow the plan there, and with the fact taken away (a build the rule does not read) they are the template's 0/100, 0/10, 0 and 0/10
        if (!rec.exif_set()) {
          const lab = s2.lab, E = FACTS[MODEL].exif_shot, KEYS = [0x829A, 0x829D, 0x8827, 0x920A], J = JSON.stringify;
          const NEAR = 0.36;            // a third of a stop, and what a nominal value differs from its step by (F5.0: Av 1189)
          const near = (v, w) => Math.abs(Math.log2(v / w)) < NEAR;
          const follows = ([t, f, iso, fl], p) => !!p && near(t[0] / t[1], p.shutter_s) && Math.abs(2 * Math.log2(f[0] / f[1] / p.aperture)) < NEAR && near(iso, p.iso) && fl[0] / fl[1] === s2.camapp.lens_focal();
          const inFile = KEYS.map((k) => x?.exif?.get(k)), plan = s2.camapp.plan;
          ok(E && inFile.every((v) => v !== undefined) && follows(inFile, plan) && J(inFile) === J(EXIF_SHOWN[MODEL]), `ExposureTime, FNumber, ISO and FocalLength ${J(inFile)} are the plan's (${J(plan && [plan.shutter_s, plan.aperture, plan.iso])}), the lens's ${s2.camapp.lens_focal()} mm and what the screen shows (${J(EXIF_SHOWN[MODEL])})`);
          const block = () => {
            const at = rec.exif_param().x, two = (o) => [lab.sim.u32(at + o) >>> 0, lab.sim.u32(at + o + 4) >>> 0], b = lab.sim.read(at + E.iso.at, 2);
            return [two(E.tv.at), two(E.av.at), b[0] | b[1] << 8, two(E.focal.at)];
          };
          pl.run_input({ type: 'scene', change: { ev: 8 } });
          const dark = s2.camapp.expose(), at8 = block();
          ok(follows(at8, dark) && J(at8) !== J(inFile) && dark.shutter_s > plan.shutter_s, `at EV 8 the four values are that plan's: ${J(at8)}, ${J(dark && [dark.shutter_s, dark.aperture, dark.iso])}`);
          FACTS[MODEL].exif_shot = null;
          let none;
          try { none = block(); } finally { FACTS[MODEL].exif_shot = E; }
          ok(J(none) === '[[0,100],[0,10],0,[0,10]]' && rec.exif_shot === null, `the control: without the rule's fact the four values stay the template's: ${J(none)}`);
          // every tag of the file against the shot's record, by the body's own lists (test_exifold.mjs, finding 211)
          foldFile(ok, { model: MODEL, lab, rec, block: data.subarray(12), seen: fold });
        }
        // the REC version before the family's (src/fw/facts.mjs recFileInline: E130, E133, E129, E132): REC_FILE's reply to
        // the requester taken with status 0, and the file's context, on rec_make_file's stack, read at the
        // registration: its stamp the FAT stamp of the clock's date, as the directory entry's. Where REC_IMAGE runs
        // natively too (all four) the reply is S-RECREQ's (checked above) and the stamp the registration's block's
        if (rec.R.reply && !rec.frame) {
          const fat = ((DATE[0] - 1980) << 25 | DATE[1] << 21 | DATE[2] << 16 | DATE[3] << 11 | DATE[4] << 5 | DATE[5] >> 1) >>> 0;
          const reply = whole ? rec.images[0]?.reply : rec.reply, held = whole ? rec.images[0]?.files[0] : rec.context;
          ok(rec.R.contexts === null && reply?.status === 0 && held?.stamp === fat && img?.file?.stamp === fat && e?.date === fat >>> 16 && e?.time === (fat & 0xFFFF),
            `REC_FILE's reply taken (${whole ? 'S-RECREQ' : 'S-RECIMAGE'}) with status ${reply?.status}, its stamp at the registration ${held?.stamp} (the clock's ${fat}, the directory entry's ${e && (e.date << 16 | e.time) >>> 0})`);
        }
        // the E118 family's REC version (src/lab/rec.mjs frame; docs/model-survey.md findings 143 to 146): REC_FILE's
        // own steps seen where they reach the file module and the file system, and the file's whole stream
        if (rec.frame) {
          const used = pl.stand_ins_in_use(), run = rec.records[0], C = STORAGE.rec.codes, hexs = (v) => v.map((n) => `0x${n.toString(16)}`).join(' ');
          ok(['H-EXIFINIT', 'H-RECINIT', 'H-RECFILE', 'H-RECIMAGE', 'S-EXIFPRM', 'S-RECREQ', 'S-JPEGENC'].every((n) => used.includes(n)) && !used.includes('S-RECHDR'), `${MODEL}: rec_jpeg_exec and REC_FILE natively: ${used.filter((n) => /REC|EXIF|JPEG/.test(n)).join(' ')}`);
          const own = run?.requests.filter(([c]) => [C.open, C.write, C.entry, C.register, C.cancel, C.reserve].includes(c)) ?? [];
          ok(rec.records.length === 1 && JSON.stringify(own) === JSON.stringify([C.open, C.write, C.entry, C.register].map((c) => [c, 0])), `REC_FILE's requests to the file module, each answered 0: the open, the chain write, the entry, the registration (${hexs([C.open, C.write, C.entry, C.register])}; no reservation request 0x${C.reserve.toString(16)}): ${JSON.stringify(run?.requests.map(([c, v]) => [`0x${c.toString(16)}`, v]))}`);
          ok(run?.allocs.length === 1 && run.allocs[0].drive === 0 && run.allocs[0].bytes === want?.length && run.allocs[0].mode === 2, `the reservation is REC_FILE's own call of the file system's allocation, once, for drive 0, the file's ${want?.length} bytes, mode 2: ${JSON.stringify(run?.allocs)}`);
          ok(run?.reply && run.reply.status === 0 && run.reply.free === 1 && run.reply.dst === 0, `REC_FILE's reply to the packet's ObjResponse taken (S-RECREQ), status 0 with Free 1, which REC_IMAGE sets for the shot's last frame, and Dst 0: ${JSON.stringify(run?.reply)}`);
          // the header maker leaves APP1's last 2 bytes, the stream's SOI (on E143 the XMP's end overwrites them, X)
          ok(data && stream && data.subarray(HEADER).every((b, i) => b === stream[i]) && segs[1].at === 2 && segs[1].length === HEADER - 2, `after the ${HEADER}-byte header the bytes are the lab's whole JPEG stream, its SOI as APP1's last 2 bytes (APP1 of ${segs[1]?.length} bytes)`);
          // the directory entry's stamp is the capture's, packed from the shot's time record (the FAT date and time)
          const fd = (DATE[0] - 1980) << 9 | DATE[1] << 5 | DATE[2], ft = DATE[3] << 11 | DATE[4] << 5 | DATE[5] >> 1;
          ok(e && e.date === fd && e.time === ft && (e.attr & 0x20) !== 0 && img.file.stamp === ((fd << 16 | ft) >>> 0), `the directory entry's date and time 0x${e?.date.toString(16)} 0x${e?.time.toString(16)} are the clock's (0x${fd.toString(16)} 0x${ft.toString(16)}), an archive (attribute 0x${e?.attr.toString(16)}); the DCF block's stamp 0x${img.file.stamp?.toString(16)}`);
        }
      } else ok(data && want && data.every((b, i) => b === want[i]), 'the file\'s bytes are the JPEG the lab handed the file module');
      const d = data ? decodeJpeg(data) : null, [w, h, rows] = want ? s2.picture_frame(s2.camapp.views.get(img.release)) : [0, 0, []];
      ok(d && d.width === w && d.height === h && d.components.length === 3, `the file decodes (refs/jpeg.mjs): ${d?.width} x ${d?.height}, frame ${w} x ${h}`);
      if (d) {
        let worst = 0;
        for (const [bx, by] of [[0, 0], [10, 7], [Math.floor(w / 16), Math.floor(h / 16)]]) {
          let sum = 0;
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) sum += rows[by * 8 + y][2 * (bx * 8 + x)];
          worst = Math.max(worst, Math.abs(d.components[0].samples[(by * 8 + 3) * d.width + bx * 8 + 3] - sum / 64));
        }
        ok(worst <= 1, `the decoded luma is the capture frame's block means (worst difference ${worst})`);
      }
      // where REC's recorder records it (S-RECFILE's DCF steps) or REC_FILE natively: the DCF database counts it in the
      // same session, and its fnode of index 1 is the file's
      if (STORAGE.recorder || rec) {
        const lab = s2.lab, key = runtime(A(0x503FEEA4));
        // (S-PLAYSEQ's hook there, without the play module, answers for the movies of a card without a picture and passes
        // every other kind)
        const count = lab.hooks.get(key)?.[1] ?? null;
        ok([null, 'S-PLAYSEQ (movies)'].includes(count), `with the DCF database the media API's image count runs natively, no S-CARD hook: ${count}`);
        const n = lab.call(A(0x503FEEA4), { d0: 0, d1: 1 }, null, null, 2000000).d0, f1 = s2.storage.fnode(1, 'test');
        ok(n === 1 && s2.camapp.card_images() === 1, `the firmware's own image count right after S2: ${n}, S-CARD's ${s2.camapp.card_images()}`);
        ok(f1 && f1.folder === img.file.folder && f1.number === img.file.number && s2.storage.fnode(2, 'test') === null, `the database's picture 1: ${JSON.stringify(f1)}, the file's ${img.file.folder}-${img.file.number}`);
        ok(e && e.cluster === img.file.cluster, `the directory entry's first cluster ${e?.cluster}, the reservation's ${img.file.cluster}`);
      }
      // the E118 family: a second picture, then PLAY and back and a third: each recorded by REC_FILE under the
      // firmware's next number, counted by its database, on the card under its own directory entry, the FAT's free
      // count less each file's clusters (refs/fat.mjs)
      if (rec?.frame) {
        const lab = s2.lab, cam = s2.camapp, shooting = lab.state(), per = vol.spc * 512, free0 = vol.freeClusters();
        const press = (k) => { for (const inp of [{ type: 'key', id: k, action: 'down' }, { type: 'token', token: 'WAIT:150' }, { type: 'key', id: k, action: 'up' }, { type: 'token', token: 'WAIT:1200' }]) pl.run_input(inp); };
        const shot = (n, what) => {
          for (const inp of SHOT) pl.run_input(inp);
          pl.run_input({ type: 'token', token: 'WAIT:1200' });
          const im = cam.images[n - 1], name = `${DIR}/P${DATE[1].toString(16).toUpperCase()}${String(DATE[2]).padStart(2, '0')}${String(n).padStart(4, '0')}.${names.ext}`;
          const v = new FatVolume((lba, k) => card.read(lba, k), mbrPartition(card.read(0, 1)).start), en = v.find(name), bytes = en ? v.data(en) : null, x = bytes ? readExif(bytes) : null;
          const count = lab.call(A(0x503FEEA4), { d0: 0, d1: 1 }, null, null, 2000000).d0, fnode = s2.storage.fnode(n, 'test'), d = bytes ? decodeJpeg(bytes) : null;
          ok(cam.images.length === n && im?.file?.path === `${names.drive}:\\${name.replaceAll('/', '\\')}` && im.file.number === n && count === n && cam.card_images() === n && fnode?.number === n && fnode.folder === 100,
            `${what}: picture ${n} is the firmware's next number: ${JSON.stringify(im?.file && { path: im.file.path, number: im.file.number })}, its image count ${count}, its fnode ${JSON.stringify(fnode)}`);
          ok(en && en.size === im?.file?.size && en.cluster === im.file.cluster && x?.exif?.get(0x9003) === x?.ifd0.get(0x132) && d?.width > 0, `${what}: its directory entry ${JSON.stringify(en && { size: en.size, cluster: en.cluster })} is the fnode's (${im?.file?.size} bytes from cluster ${im?.file?.cluster}), its Exif dated ${x?.exif?.get(0x9003)} and its JPEG decoding (${d?.width} x ${d?.height})`);
          const used = cam.images.slice(1, n).reduce((a, i) => a + Math.ceil(i.file.size / per), 0);
          ok(v.freeClusters() === free0 - used && v.fsInfo()?.free === v.freeClusters(), `${what}: the FAT's free clusters ${v.freeClusters()}, ${used} less than after the first picture (${free0}); FSInfo's ${v.fsInfo()?.free}`);
          // (taken at EV 8, the brightness the checks of the first picture left: that plan's values, not the first's)
          const shows = [0x829A, 0x829D, 0x8827, 0x920A].map((k) => x?.exif?.get(k)), v8 = rec.exif_shot;
          ok(v8 && JSON.stringify(shows) === JSON.stringify([v8.time, v8.fnumber, v8.iso, v8.focal]) && v8.tv === cam.plan?.tv && v8.av === cam.plan?.av && v8.sv === cam.plan?.sv && JSON.stringify(shows) !== JSON.stringify(EXIF_SHOWN[MODEL]),
            `${what}: its ExposureTime, FNumber, ISO and FocalLength ${JSON.stringify(shows)} are the conversions of the plan at EV 8 (Tv ${cam.plan?.tv}, Av ${cam.plan?.av}, Sv ${cam.plan?.sv})`);
          ok(rec.records.length === n && rec.waiting(), `${what}: REC_FILE handled ${rec.records.length} packets and waits on its queue again`);
        };
        shot(2, 'a second S2');
        press('play');
        ok(lab.state_names.get(lab.state()) === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE' && cam.play_cur === 1, `PLAY shows the newest of the two pictures: ${lab.state_names.get(lab.state())}, image ${cam.play_cur + 1}`);
        press('play');
        ok(lab.state() === shooting, `PLAY again returns to the shooting screen (0x${lab.state().toString(16)}, 0x${shooting.toString(16)} before)`);
        shot(3, 'S2 after playback');
      }
      const taken = s2.camapp.images.length;
      pl.close_session();
      pl.open_session();
      const st = pl.session.steps.find((x) => x.storage)?.storage, lab = pl.session.lab;
      ok(st?.dcf?.folder === 100 && st?.dcf?.file === taken + 1, `the next session's DCF numbering mount finds the ${taken === 1 ? 'file' : `${taken} files`}: next ${JSON.stringify(st?.dcf)}`);
      const key = runtime(A(0x503FEEA4)), hook = lab.hooks.get(key);   // S-CARD's image count (camapp.mjs IMAGE_COUNT) aside
      lab.hooks.delete(key);
      const n = lab.call(A(0x503FEEA4), { d0: 0, d1: 1 }, null, null, 2000000).d0;
      if (hook) lab.hooks.set(key, hook);
      ok(n === taken, `the firmware's own image count (type 1) in the next session: ${n}`);
    } catch (e) { bad.push(`S2 picture: ${e.message.slice(0, 400)}`); }
    try { pl.close_session(); } catch { /* closed */ }
  }
  // the HLS media side (Card Formatting, the card out and in) where the body runs it (src/fw/models.mjs card_fs.hls)
  if (STORAGE.hls) {
    const notes = [];
    await hlsFormat(new SdCard(), MODEL, ok, bad, notes);
    await hlsOutIn(new SdCard(), MODEL, ok, bad, notes);
  }
  // a 4 GiB card: the firmware's count follows the card
  s = session(host(new SdCard({ sectors: 8388608 })));
  try {
    const four = native(s);
    ok(first && four.shots < first.shots && (MOVIE_ZERO ? four.movie_ms === 0 : four.movie_ms < first.movie_ms), `a 4 GiB card has fewer shots and less movie time: ${JSON.stringify(four)} against ${JSON.stringify(first)}`);
  } catch (e) { bad.push(`4 GiB session: ${e.message.slice(0, 400)}`); }
  s.close();
  return { checks, bad };
}

// The HLS media side on a card (src/fw/models.mjs card_fs.hls: E143, E146, E147 and E148 by hand; the E118 family's
// and the E144 family's read by the rule, src/fw/facts.mjs mediaHls), whichever file system the firmware gave it at
// the insertion (refs/volume.mjs reads either). ok(cond, what) counts a check, bad collects a throw, notes what the
// firmware did (the layout, the lab times).
//
// The menu's path to the Format's Yes is not a list of keys: the walker (src/lab/menuwalk.mjs) finds it on the screen
// the firmware draws, by the items' English names: the row Card Formatting (the ListMenu bodies) or Card Setup (the
// Menu_Viewer bodies, on whichever tab holds it: the walker goes down the tabs), the card choice of a body with two
// slots in use (passed with OK: its cursor starts on the first card, X; the format's media 0 checks it), the row
// Format Card or Format, and Yes. A body with one slot opens Card Formatting without the card choice (E147, E148), an
// empty card's Card Setup the confirm without All Erase (the E118 family, X). The path is checked by what the
// application does at its end: the media control's start with the format's command (a wrong row starts no format, or
// another command, which stops the session)
//
// Card Formatting from the menu (S-MDACTRL, media.mjs) after a picture: the format reaches the card from the
// firmware's own request, the card read back independently is freshly formatted with the file system it had (its
// label, an empty root, the free count of the volume as the insertion's format left it; FAT32's FSInfo with it, an
// exFAT volume consistent with its backup boot region), the counts reset, the application leaves Busy for the menu;
// the card input is refused while the format runs, and after MENU S2's picture lands on the card as the first file
const FORMAT_GOALS = [{ row: ['Card Formatting', 'Card Setup'] }, { pass: ['Select Card to Set Up'], key: 'ok' }, { row: ['Format Card', 'Format'] }, { row: ['Yes'] }];
// from the menu MENU opened to the Format's Yes taken: the keys and what the walker read for each
async function walkToFormat(s, press) {
  const { MenuWalk } = await import('../src/lab/menuwalk.mjs');
  const walk = new MenuWalk({ press: (k) => press(s, k), frame: () => s.frame('boundary'), draws: () => s.lab.draw_log, steps: () => s.osd_steps() });
  walk.to(FORMAT_GOALS);
  return walk.log;
}
// The file system the firmware gives a card (X, each body run: docs/hle-gaps/4.8.md 4.8.6, 4.8.7, 4.8.19): exFAT above
// 32 GiB, else FAT32
export const volumeType = (card) => (card.sectors > cardSectors(32) ? 'exFAT' : 'FAT32');
export async function hlsFormat(card, tag, ok, bad, notes) {
  const { STORAGE: F } = await import('../src/lab/storage.mjs');
  if (F.hls.cab) return hlsFormatFamily(card, tag, ok, bad, notes);
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const names = STORAGE.names, FILE1 = `DCIM/100${names.folder}/${names.file}0001.${names.ext}`;
  const read = (lba, n) => card.read(lba, n);
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  const press = (s, k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 100e6); s.key(k, 'up'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 400e6); };
  const frame = (s) => { const [w, h, words] = s.frame('boundary'); return { w, h, words }; };
  const rows = (f, y0, y1) => { const a = f.words.slice(y0 * f.w, y1 * f.w), b = []; for (const x of a) b.push(x); return b.join(','); };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    s.idle_slice(lab.lab_time() + 1500e6);
    const first = openVolume(read), fresh = first.freeClusters();
    ok(first.type === volumeType(card), `${tag}: the insertion's volume is ${volumeType(card)}: ${first.type}`);
    notes.push(`${tag}: before the menu's format: ${layout(mbrPartition(read(0, 1)), first)}`);
    press(s, 's2'); s.idle_slice(lab.lab_time() + 1000e6);
    const vol0 = openVolume(read), shooting = lab.state();
    ok(vol0.find(FILE1) && vol0.freeClusters() < fresh && s.camapp.images.length === 1, `${tag}: before the format: the picture's file on the card, ${vol0.freeClusters()} of ${fresh} clusters free`);
    press(s, 'menu');
    const menu = frame(s);
    // (with one card a body whose second slot the lab models shows no "Select Card to Set Up" panel, X,
    // docs/hle-gaps/4.8.md 4.8.12: the walker passes that panel only where it shows)
    notes.push(`${tag}: the menu's path to the format: ${(await walkToFormat(s, press)).join('; ')}`);
    const busy = frame(s), media = s.camapp.media, t0 = lab.lab_time();
    ok((media.ctrl !== null || media.formats === 1) && media.started?.cmd === media.f.ctrl.format && media.started.media === 0, `${tag}: Format Card, Yes: the media control's start reached S-MDACTRL with the format's command for the first card: ${JSON.stringify(media.started)}`);
    // the format runs (S-MDACTRL's start seen, its end not yet): the card input is refused
    let held = false;
    try { pl.run_input({ type: 'card', action: 'remove' }); } catch (e) { held = /media layer is busy/.test(e.message); }
    ok(media.ctrl !== null && held && s.storage.card.present, `${tag}: while the format runs the card input is refused (S-MDACTRL ${media.ctrl === null ? 'done' : 'running'})`);
    for (let i = 0; i < 100 && media.formats === 0; i++) s.idle_slice(lab.lab_time() + 50e6);
    const took = lab.lab_time() - t0;
    s.idle_slice(lab.lab_time() + 1000e6);
    ok(media.formats === 1 && media.ctrl === null, `${tag}: the format finished: ${JSON.stringify(media.status())}`);
    const vol = openVolume(read);
    notes.push(`${tag}: the menu's format done within ${(took / 1e6).toFixed(0)} ms of lab time (50 ms steps): ${layout(mbrPartition(read(0, 1)), vol)}`);
    ok(vol.type === first.type && vol.label.trim() === 'OM SYSTEM' && vol.list().length === 0, `${tag}: read back: a ${vol.type} 'OM SYSTEM' volume (the insertion's ${first.type}) with an empty root: '${vol.label.trim()}', ${JSON.stringify(vol.list().map((e) => e.name))}`);
    ok(!vol.find(FILE1) && vol.freeClusters() === fresh, `${tag}: the picture is gone: ${vol.freeClusters()} clusters free, a fresh volume's ${fresh}`);
    if (vol.type === 'exFAT') {
      const problems = vol.check();
      ok(problems.length === 0 && vol.backupMatches(), `${tag}: the formatted exFAT volume is consistent and its backup boot region the main one's: ${problems.slice(0, 5).join('; ')}`);
    } else ok(vol.fsInfo()?.free === fresh, `${tag}: FSInfo's free count ${vol.fsInfo()?.free}, a fresh volume's ${fresh}`);
    const key = runtime(A(0x503FEEA4)), hook = lab.hooks.get(key);   // S-CARD's image count (camapp.mjs IMAGE_COUNT) aside
    lab.hooks.delete(key);
    const n = lab.call(A(0x503FEEA4), { d0: 0, d1: 1 }, null, null, 2000000).d0;
    if (hook) lab.hooks.set(key, hook);
    ok(n === 0 && s.camapp.images.length === 0 && s.storage.next_file === 1, `${tag}: the counts reset: the firmware's image count ${n}, S-CARD's ${s.camapp.images.length}, next file ${s.storage.next_file}`);
    const after = frame(s);
    ok(rows(after, 0, 130) === rows(menu, 0, 130) && rows(after, 200, 600) !== rows(busy, 200, 600), `${tag}: the application left Busy for the menu (its tab bar and title as before the format)`);
    ok(pl.stand_ins_in_use().includes('S-MDACTRL'), `${tag}: the player lists S-MDACTRL`);
    press(s, 'menu'); s.idle_slice(lab.lab_time() + 500e6);
    press(s, 's2'); s.idle_slice(lab.lab_time() + 1000e6);
    const e = openVolume(read).find(FILE1);
    ok(lab.state() === shooting && e && e.size > 0 && s.camapp.images.length === 1, `${tag}: MENU, then S2 as before the format (state 0x${lab.state().toString(16)}, 0x${shooting.toString(16)} then): its picture on the card as ${FILE1} again (${e?.size} bytes)`);
  } catch (e) { bad.push(`${tag}: menu format: ${e.message.slice(0, 400)}`); }
  try { pl.close_session(); } catch { /* closed */ }
}

// The card taken out and put back while the camera runs (S-MEDIA, media.mjs): the card switch through UI_IN, the
// firmware unmounts and the screen loses the card's counts; back in, the firmware initialises and mounts the card again
// (without a format: the volume it had, read back the same) and the counts come back; then S2's picture lands on the
// card
export async function hlsOutIn(card, tag, ok, bad, notes) {
  const { STORAGE: F } = await import('../src/lab/storage.mjs');
  if (F.hls.cab) return hlsOutInFamily(card, tag, ok, bad, notes);
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const { SHOTS } = cardQueries(A), read = (lba, n) => card.read(lba, n);
  const FILE1 = `DCIM/100${F.names.folder}/${F.names.file}0001.${F.names.ext}`;
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  const box = (s) => { const [w, , words] = s.frame('boundary'), out = []; for (let y = 0; y < 45; y++) for (let x = 230; x < 460; x++) out.push(words[y * w + x]); return out.join(','); };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, st = s.storage, media = s.camapp.media;
    s.idle_slice(lab.lab_time() + 1500e6);
    s.key('s1', 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 100e6); s.key('s1', 'up'); s.camapp.pump();   // the date prompt off
    s.idle_slice(lab.lab_time() + 1000e6);
    const counts = box(s), shots = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0, cmds = st.commands;
    const detect = lab.sim.read(st.f.detect, 2)[0], boot = openVolume(read).boot.slice();
    const out = pl.run_input({ type: 'card', action: 'remove' });
    s.idle_slice(lab.lab_time() + 500e6);
    ok(!st.card.present && !st.mounted && lab.sim.read(st.f.detect, 2)[0] === 1 && media.mount_state(4) === 0, `${tag}: out: the drive unmounted (detect state ${lab.sim.read(st.f.detect, 2)[0]}, HLS mount state ${media.mount_state(4)}, ${out?.card?.drive_status})`);
    ok(out?.uiin_codes?.includes('0x02021506') && media.level() === 1, `${tag}: out: UI_IN decoded the card switch (${JSON.stringify(out?.uiin_codes)}), level ${media.level()}`);
    ok(box(s) !== counts, `${tag}: out: the screen lost the card's counts`);
    let refused = false;
    try { pl.run_input({ type: 'card', action: 'remove' }); } catch (e) { refused = /out of the slot already/.test(e.message); }
    ok(refused, `${tag}: a second removal is refused`);
    const logged = st.log.length, t0 = lab.lab_time(), writes = card.writes;
    const back = pl.run_input({ type: 'card', action: 'insert' });
    s.idle_slice(lab.lab_time() + 500e6);
    ok(st.card.present && st.mounted && st.insertions === 1 && lab.sim.read(st.f.detect, 2)[0] === detect && media.mount_state(4) === 8, `${tag}: in: the firmware mounted the card again (${back?.card?.drive_status}, detect state ${lab.sim.read(st.f.detect, 2)[0]}, ${detect} at the start)`);
    ok(st.commands - cmds > 20 && card.log.some(([i]) => i === 2), `${tag}: in: sd_mount initialised the card again (${st.commands - cmds} SD commands, CMD2 among them)`);
    // (a format writes the boot sector it had, the volume serial being constant, docs/hle-gaps/4.8.md 4.8.6: so the writes)
    const vol = openVolume(read), wrote = card.writes - writes, formats = st.log.slice(logged).filter(([k]) => k === 'format').length;
    ok(wrote === 0 && formats === 0 && vol.boot.every((b, i) => b === boot[i]) && (vol.type !== 'exFAT' || vol.check().length === 0), `${tag}: in: the card's ${vol.type} volume as it was, not formatted (${formats} formats, ${wrote} sectors written, its boot sector compared)`);
    notes.push(`${tag}: the card put back at ${(t0 / 1e9).toFixed(3)} s of lab time: ${st.log.slice(logged).filter(([k]) => ['mount', 'format', 'drive'].includes(k)).map(([k, d]) => `${k} ${d}`).join('; ') || 'no mount, format or drive entry in the storage log'}`);
    const shots2 = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0;
    ok(shots2 === shots && box(s) === counts, `${tag}: in: the counts are back (${shots2} shots, ${shots} before; the screen's counts as before)`);
    notes.push(`${tag}: the card out and in: ${shots} remaining shots before, ${shots2} after`);
    s.key('s2', 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 100e6); s.key('s2', 'up'); s.camapp.pump();
    s.idle_slice(lab.lab_time() + 1400e6);
    const e = openVolume(read).find(FILE1);
    ok(e && e.size > 0 && s.camapp.images.length === 1, `${tag}: S2 after the card came back: its picture on the card as ${FILE1} (${e?.size} bytes)`);
    ok(pl.stand_ins_in_use().includes('S-MEDIA'), `${tag}: the player lists S-MEDIA`);
  } catch (e) { bad.push(`${tag}: card out and in: ${e.message.slice(0, 400)}`); }
  try { pl.close_session(); } catch { /* closed */ }
}

// The HLS side of the bodies whose application runs the media control itself (S-MDAEND and S-MEDIA,
// src/lab/media.mjs; the E118 family, docs/model-survey.md findings 124 to 129, and the E144 family but E148,
// findings 151 and 152), in a player on the body of OM_EMU_MODEL. The menu's path is walked (walkToFormat): on the
// E118 family MENU opens Shooting Menu 1, whose first row is Card Setup, on the E144 family Card Setup is the Setup
// Menu's first row, five tabs down; Card Setup offers All Erase and Format while the card holds a picture, and the
// confirm's cursor is on No (X, the walker's notes). The path is checked by what the application does at its end: the
// media control's start with the format's command, which S-MDAEND reads where the application makes it
const familyPress = (s, k, probe = () => {}) => { s.key(k, 'down'); s.camapp.pump(); probe(); s.idle_slice(s.lab.lab_time() + 150e6); probe(); s.key(k, 'up'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 600e6); probe(); };
// The bodies whose start ends in the date and time setting on an unset clock (GUI state 0x1103), and the keys that
// leave it, as bin/modelcheck.mjs START_PROMPT answers it (docs/model-survey.md findings 17 and 24; X, frames): the
// TG-7's and the TG-5's Cancel on MENU, the industrial TG-5's five fields given their first values with UP and taken
// with OK, the fifth OK setting the clock. S1 then leaves the clock warning (familyStart)
export const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// the start, its date and time setting answered where the body opens one (held strictly: a start that ends elsewhere
// fails), then S1 where it did (the clock warning off)
const familyStart = (s, model) => {
  s.idle_slice(s.lab.lab_time() + 1500e6);
  const keys = START_PROMPT[model];
  if (!keys) return;
  if (s.lab.state() !== 0x1103) throw new Error(`${model}: the start ended in GUI state 0x${s.lab.state().toString(16)}, not the date and time setting 0x1103`);
  for (const k of keys) familyPress(s, k);
  familyPress(s, 's1'); s.idle_slice(s.lab.lab_time() + 1000e6);
};
const familyPlayer = async (card) => {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  return new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
};
// Format from the menu after a picture: the firmware formats the card from the application's own start; read back
// independently, the volume the insertion's format gave (its type, its label), its root empty, the picture gone and the
// free count a fresh volume's; the counts reset (the firmware's image count 0, its next file 1, the remaining shots the
// fresh card's); the application leaves Busy for the shooting screen (X in the lab; where the camera returns is ?,
// docs/model-survey.md finding 129); then S2's picture lands on the card as the first file again
async function hlsFormatFamily(card, tag, ok, bad, notes) {
  const { runtime } = await import('../src/lab/hle.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const { SHOTS } = cardQueries(A), names = STORAGE.names, FILE1 = `DCIM/100${names.folder}/${names.file}0001.${names.ext}`;
  const read = (lba, n) => card.read(lba, n), pl = await familyPlayer(card);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, media = s.camapp.media;
    familyStart(s, MODEL);
    const first = openVolume(read), fresh = first.freeClusters(), shots0 = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0;
    ok(first.type === volumeType(card), `${tag}: the insertion's volume is ${volumeType(card)}: ${first.type}`);
    familyPress(s, 's2'); s.idle_slice(lab.lab_time() + 1000e6);
    const vol0 = openVolume(read), shooting = lab.state();
    ok(vol0.find(FILE1) && vol0.freeClusters() < fresh && s.camapp.images.length === 1, `${tag}: before the format: the picture's file on the card, ${vol0.freeClusters()} of ${fresh} clusters free`);
    familyPress(s, 'menu');
    ok(lab.state() !== shooting, `${tag}: MENU left the shooting screen (state 0x${lab.state().toString(16)})`);
    // the format runs (S-MDAEND's start seen, its end not yet): the card input is refused, as E143's during S-MDACTRL.
    // Tried at the first look after the start, as Yes goes down: E133's format process sends its end 185 ms after that
    // with DISPLAY as a kernel task, 380 ms with the lab's runs, whose vsync waits hold it up (X; docs/hle-gaps/4.1.md
    // 4.1.52), and the look 150 ms into the press then comes after the end
    // The format's time: from the press of the key whose press saw the start (Yes) to the first look that sees its end
    let held = null, pressed = null, yes = null, done = null;
    const probe = () => {
      if (yes === null && media.started) yes = pressed;
      if (done === null && media.formats) done = lab.lab_time();
      if (held !== null || media.mda === null) return;
      held = false;
      try { pl.run_input({ type: 'card', action: 'remove' }); } catch (e) { held = /media layer is busy/.test(e.message); }
    };
    notes.push(`${tag}: the menu's path to the format: ${(await walkToFormat(s, (x, k) => { pressed = lab.lab_time(); familyPress(x, k, probe); })).join('; ')}`);
    ok(media.started?.cmd === media.f.cab.format && media.started.media === 0 && held === true && s.storage.card.present, `${tag}: the application's start with the format's command for the first card; while the format runs the card input is refused (start ${JSON.stringify(media.started)}, the input ${held === null ? 'not tried' : held ? 'refused' : 'taken'})`);
    notes.push(`${tag}: the media control's start (the application's own): ${JSON.stringify(media.started)}, the format ${media.mda === null ? 'over' : 'running'} after the walk`);   // camapp's pump takes the log meanwhile
    for (let i = 0; i < 100 && media.formats === 0; i++) s.idle_slice(lab.lab_time() + 50e6);
    const took = (done ?? lab.lab_time()) - (yes ?? NaN);
    s.idle_slice(lab.lab_time() + 1000e6);
    const log = media.log.concat(s.camapp.log.filter(([k]) => k.startsWith('media')).map(([k, d]) => [k.slice(6), d]));
    ok(media.formats === 1 && media.ended === 1 && media.mda === null, `${tag}: Format, Yes: the application's media control started the format and S-MDAEND ran its end: ${JSON.stringify(media.status())}`);
    const vol = openVolume(read);
    notes.push(`${tag}: the menu's format done within ${(took / 1e6).toFixed(0)} ms of lab time after Yes's press (looks as it goes down, 150 and 750 ms into the press, then every 50 ms): ${layout(mbrPartition(read(0, 1)), vol)}`);
    ok(vol.type === first.type && vol.label === first.label && vol.list().length === 0, `${tag}: read back: a ${vol.type} '${vol.label.trim()}' volume (the insertion's ${first.type} '${first.label.trim()}') with an empty root: ${JSON.stringify(vol.list().map((e) => e.name))}`);
    ok(!vol.find(FILE1) && vol.freeClusters() === fresh, `${tag}: the picture is gone: ${vol.freeClusters()} clusters free, a fresh volume's ${fresh}`);
    if (vol.type === 'exFAT') ok(vol.check().length === 0 && vol.backupMatches(), `${tag}: the formatted exFAT volume is consistent`);
    else ok(vol.fsInfo()?.free === fresh, `${tag}: FSInfo's free count ${vol.fsInfo()?.free}, a fresh volume's ${fresh}`);
    const key = runtime(A(0x503FEEA4)), hook = lab.hooks.get(key);   // S-CARD's image count (camapp.mjs IMAGE_COUNT) aside
    lab.hooks.delete(key);
    const n = lab.call(A(0x503FEEA4), { d0: 0, d1: 1 }, null, null, 2000000).d0;
    if (hook) lab.hooks.set(key, hook);
    const shots = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0;
    ok(n === 0 && s.camapp.images.length === 0 && s.storage.next_file === 1 && shots === shots0, `${tag}: the counts reset: the firmware's image count ${n}, S-CARD's ${s.camapp.images.length}, next file ${s.storage.next_file}, ${shots} shots (${shots0} on the fresh card)`);
    ok(lab.state() === shooting, `${tag}: the application left Busy for the shooting screen: state 0x${lab.state().toString(16)}`);
    ok(pl.stand_ins_in_use().includes('S-MDAEND') && !pl.stand_ins_in_use().includes('S-MDACTRL'), `${tag}: the player lists S-MDAEND, not S-MDACTRL`);
    familyPress(s, 's2'); s.idle_slice(lab.lab_time() + 1000e6);
    const vol2 = openVolume(read), e = vol2.find(FILE1);
    ok(e && e.size > 0 && s.camapp.images.length === 1, `${tag}: S2 after the format: its picture on the card as ${FILE1} again (${e?.size} bytes)`);
    notes.push(`${tag}: the media control: ${log.filter(([k]) => k === 'control' || k === 'end').map(([k, d]) => `${k} ${d}`).join('; ')}`);
  } catch (e) { bad.push(`${tag}: menu format: ${e.message.slice(0, 400)}`); }
  try { pl.close_session(); } catch { /* closed */ }
}
// The card out and in on the family (S-MEDIA), from the shooting screen (S1 leaves the start's clock warning): out, the
// drive unmounted and the camera's no-card state (the screen changed; X, its frames: "No Card" and the card icon, 0 and
// 00:00:00 in orange; the remaining-shots query itself still answers the count, X, so the screen's 0 is the
// application's); in, the card initialised and mounted again without a format, the screen as before (the whole frame)
// and the count the same; then S2's picture lands on the card
async function hlsOutInFamily(card, tag, ok, bad, notes) {
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const { SHOTS } = cardQueries(A), names = STORAGE.names, FILE1 = `DCIM/100${names.folder}/${names.file}0001.${names.ext}`;
  const read = (lba, n) => card.read(lba, n), pl = await familyPlayer(card);
  const screen = (s) => { const [w, h, words] = s.frame('boundary'); return `${w}x${h}:${words.join(',')}`; };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, st = s.storage, media = s.camapp.media, slot = media.f.slots[0];
    familyStart(s, MODEL);
    familyPress(s, 's1'); s.idle_slice(lab.lab_time() + 1000e6);
    const before = screen(s), shots = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0, cmds = st.commands;
    const detect = lab.sim.read(st.f.detect, 2)[0], boot = openVolume(read).boot.slice();
    const out = pl.run_input({ type: 'card', action: 'remove' });
    s.idle_slice(lab.lab_time() + 500e6);
    const code = `0x${(media.f.switch_event | slot.switch).toString(16).padStart(8, '0')}`;
    ok(!st.card.present && !st.mounted && lab.sim.read(st.f.detect, 2)[0] === 1 && media.mount_state(slot.kind) === 0, `${tag}: out: the drive unmounted (detect state ${lab.sim.read(st.f.detect, 2)[0]}, HLS mount state ${media.mount_state(slot.kind)}, ${out?.card?.drive_status})`);
    ok(out?.uiin_codes?.includes(code) && media.level() === 1, `${tag}: out: UI_IN decoded the card switch (${JSON.stringify(out?.uiin_codes)}, want ${code}), level ${media.level()}`);
    ok(screen(s) !== before, `${tag}: out: the no-card state: the screen changed`);
    let refused = false;
    try { pl.run_input({ type: 'card', action: 'remove' }); } catch (e) { refused = /out of the slot already/.test(e.message); }
    ok(refused, `${tag}: a second removal is refused`);
    const logged = st.log.length, t0 = lab.lab_time(), writes = card.writes;
    const back = pl.run_input({ type: 'card', action: 'insert' });
    s.idle_slice(lab.lab_time() + 1500e6);
    ok(st.card.present && st.mounted && st.insertions === 1 && lab.sim.read(st.f.detect, 2)[0] === detect && media.mount_state(slot.kind) === media.f.mount.mounted, `${tag}: in: the firmware mounted the card again (${back?.card?.drive_status}, detect state ${lab.sim.read(st.f.detect, 2)[0]}, ${detect} at the start)`);
    ok(st.commands - cmds > 20 && card.log.some(([i]) => i === 2), `${tag}: in: sd_mount initialised the card again (${st.commands - cmds} SD commands, CMD2 among them)`);
    const wrote = card.writes - writes, formats = st.log.slice(logged).filter(([k]) => k === 'format').length;   // (as hlsOutIn: the boot sector alone does not show a format)
    ok(wrote === 0 && formats === 0 && openVolume(read).boot.every((b, i) => b === boot[i]), `${tag}: in: the card's volume as it was, not formatted (${formats} formats, ${wrote} sectors written, its boot sector compared)`);
    const shots2 = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0;
    // E132 blinks a LOG indicator at (61..120, 362..391) after the card comes back, 200 ms on in a 450 ms period (X, a
    // 50 ms trace over 3 s, the same with and without H-QUEUEBIND, docs/hle-gaps/4.6.md 4.6.20): the screen as before is
    // looked for over one period, in 50 ms slices, from the 1.5 s on (the other bodies match at once)
    let same = screen(s) === before;
    for (let k = 0; !same && k < 10; k++) { s.idle_slice(lab.lab_time() + 50e6); same = screen(s) === before; }
    ok(shots2 === shots && same, `${tag}: in: the count back (${shots2} shots, ${shots} before) and the screen as before the removal`);
    notes.push(`${tag}: the card put back at ${(t0 / 1e9).toFixed(3)} s of lab time: ${st.log.slice(logged).filter(([k]) => ['mount', 'format', 'drive'].includes(k)).map(([k, d]) => `${k} ${d}`).join('; ')}`);
    familyPress(s, 's2'); s.idle_slice(lab.lab_time() + 1000e6);
    const e = openVolume(read).find(FILE1);
    ok(e && e.size > 0 && s.camapp.images.length === 1, `${tag}: S2 after the card came back: its picture on the card as ${FILE1} (${e?.size} bytes)`);
    ok(pl.stand_ins_in_use().includes('S-MEDIA'), `${tag}: the player lists S-MEDIA`);
  } catch (e) { bad.push(`${tag}: card out and in: ${e.message.slice(0, 400)}`); }
  try { pl.close_session(); } catch { /* closed */ }
}

// The HLS media side alone (--hls): Card Formatting from the menu and the card out and in on a blank 8 GiB card each,
// on the body of OM_EMU_MODEL whose card_fs runs it. --session runs the same two, so bin/test.mjs runs this on the bodies
// alone whose --session it does not run (E139 and E140)
export async function storageHls() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  if (!STORAGE?.hls) return { checks: 1, bad: [`${MODEL}: src/fw/models.mjs card_fs runs no HLS media side`], notes };
  await hlsFormat(new SdCard(), MODEL, ok, bad, notes);
  await hlsOutIn(new SdCard(), MODEL, ok, bad, notes);
  return { checks, bad, notes };
}

// A card's volume in one line: the MBR's partition and the file system's layout (for the notes)
function layout(p, v) {
  const part = p ? `MBR partition type 0x${p.type.toString(16)} at ${p.start} (${p.sectors} sectors)` : 'no MBR';
  const geo = v.type === 'exFAT'
    ? `FAT at +${v.fatOffset} (${v.nfats} x ${v.fatLength} sectors), cluster heap at +${v.heapOffset}, root at cluster ${v.rootCluster}, revision ${v.revision >> 8}.${v.revision & 0xff}, serial 0x${v.serial.toString(16)}, PercentInUse ${v.percentInUse}`
    : `${v.reserved} reserved sectors, ${v.nfats} FATs of ${v.fatSize} sectors, serial 0x${v.serial.toString(16)}`;
  return `${part}; ${v.type} '${v.label.trim()}', ${v.spc * SECTOR / 1024} KiB clusters, ${v.clusters} of them, ${v.freeClusters()} free; ${geo}`;
}

// An SDXC card's volume: exFAT, and on 64 and 128 GiB the clusters the firmware's format gives (X: E143, 4.8.6; 64 GiB on
// E146, E147, E148 and E139, 4.8.19)
const EXFAT_CLUSTERS = { 64: 523008, 128: 1047296 };
export function exfatLayout(card, gib, tag, ok) {
  let v = null, why = '';
  try { v = openVolume((lba, n) => card.read(lba, n)); } catch (e) { why = e.message; }
  const want = EXFAT_CLUSTERS[gib];
  ok(v?.type === 'exFAT' && (want === undefined || (v.spc === 256 && v.clusters === want)), `${tag}: the volume is exFAT${want ? `, ${want} clusters of 256 sectors` : ''}: ${v ? `${v.type}, ${v.clusters} of ${v.spc}` : why}`);
}

// (firmware) blank SDXC cards (64 and 128 GiB) in a player on the body of OM_EMU_MODEL (E143 by default; its card_fs
// native). The firmware's code for a card above 32 GiB is not read; the format gives the card exFAT in an MBR
// partition on E143, whose layout is checked (exfatLayout), and on each other body run (X, docs/hle-gaps/4.8.md 4.8.6).
// This checks that type (volumeType) and what holds whichever file system the firmware picks (the insertion formats the blank card and mounts it, the volume
// reads back independently through refs/volume.mjs and is consistent, S2's picture file is found with its bytes, the
// firmware counts remaining shots from the card) and reports what it finds as notes: the insertion's lab times, the
// partition and the file system's layout, the remaining shots and the movie time (803 shots and 5:25 on the 8 GiB
// card, docs/hle-gaps/4.8.md 4.8.2; the shooting screen draws the query's answer, modelcheck's count probe)
export async function storageSdxc(sizes = [64, 128], hlsSizes = [64]) {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  if (!STORAGE) return { checks: 1, bad: [`${MODEL}: src/fw/models.mjs card_fs does not run the card's file system natively`], notes };
  const { SHOTS, MOVIE } = cardQueries(A), rom = loadImage(), resBlock = loadBlock();
  const names = STORAGE.names, FILE1 = `DCIM/100${names.folder}/${names.file}0001.${names.ext}`, LIVE_VIEW = BOARD.family === 'E143';
  for (const gib of sizes) {
    const card = new SdCard({ sectors: cardSectors(gib) }), tag = `${MODEL} ${gib} GiB ${card.kind}`;
    const read = (lba, n) => card.read(lba, n);
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true },
      { rom, resBlock, nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    try {
      pl.open_session();
      const st = pl.session.steps.find((x) => x.storage)?.storage;
      ok(st && st.mounted && st.formatted, `${tag}: the insertion formatted the blank card and mounted it: ${JSON.stringify(st && { mounted: st.mounted, formatted: st.formatted, drive_status: st.drive_status })}`);
      notes.push(`${tag}: the insertion: ${(st?.log ?? []).filter(([k]) => ['mount', 'format', 'drive'].includes(k)).map(([k, d]) => `${k} ${d}`).join('; ')}`);
      const vol = openVolume(read);
      ok(vol.type === volumeType(card), `${tag}: the firmware's volume is ${volumeType(card)}: ${vol.type}`);
      notes.push(`${tag}: ${layout(mbrPartition(read(0, 1)), vol)}`);
      if (MODEL === 'E143') exfatLayout(card, gib, tag, ok);
      ok(vol.start + vol.total <= card.sectors, `${tag}: the volume (${vol.total} sectors at ${vol.start}) fits the card's ${card.sectors}`);
      if (vol.type === 'exFAT') {
        const problems = vol.check();
        ok(problems.length === 0 && vol.backupMatches(), `${tag}: the firmware's exFAT volume is consistent (refs/exfat.mjs check) and its backup boot region the main one's: ${problems.slice(0, 5).join('; ')}`);
      } else {
        const fsi = vol.fsInfo(), free = vol.freeClusters();
        ok(fsi !== null && fsi.free === free, `${tag}: FSInfo's free count ${fsi?.free} is the FAT's ${free}`);
      }
      // S2 with S-SCENE's live view (the E143 family): the picture's file through the file module (S-RECFILE)
      for (const inp of [...(LIVE_VIEW ? [{ type: 'scene', change: { liveview: true } }] : []), { type: 'token', token: 'WAIT:100' }, { type: 'key', id: 's1', action: 'down' },
        { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' }, { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' },
        { type: 'token', token: 'WAIT:300' }]) pl.run_input(inp);   // (the capture's end: test_cardfs.mjs cardfsSession's SHOT)
      const s = pl.session, lab = s.lab, img = s.camapp.images[0];
      const want = img ? jpegOfFrame(s.picture_frame(s.camapp.views.get(img.release) ?? null), s.camapp.play_native ? { dht: s.camapp.play_native.dht } : {}) : null;   // A-JPEGDHT-1
      // with REC_FILE natively (src/lab/rec.mjs): the firmware's header, then the stream but its SOI, which the header's
      // XMP segment ends over
      const { encoderStream } = await import('../src/lab/rec.mjs');
      const es = want && s.storage.rec ? encoderStream(want) : null, skip = es ? s.storage.rec.header + 2 : 0, body = es ? es.subarray(2) : want;
      const vol2 = openVolume(read), e = vol2.find(FILE1);
      ok(e && !e.dir && want && e.size === skip + body.length && vol2.data(e).subarray(skip).every((b, i) => b === body[i]), `${tag}: S2's file ${FILE1} read back with the JPEG's bytes: ${JSON.stringify(e && { size: e.size, cluster: e.cluster })}, the JPEG ${want?.length} bytes`);
      if (vol2.type === 'exFAT') {
        const problems = vol2.check();
        ok(problems.length === 0, `${tag}: the volume is consistent after the file: ${problems.slice(0, 5).join('; ')}`);
      }
      // the counts once the shooting screen shows them (S1 has left the date prompt)
      s.idle_slice(lab.lab_time() + 1500e6);
      const shots = lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0, buf = lab.alloc(new Uint8Array(24), 4);
      lab.call(MOVIE, { a0: buf }, null, null, 2000000);
      const m = lab.sim.read(buf, 24), movie = (m[0] | m[1] << 8 | m[2] << 16 | m[3] << 24) >>> 0;
      ok(shots > 0, `${tag}: the firmware counts remaining shots from the card: ${shots}`);
      notes.push(`${tag}: remaining shots ${shots}, movie time ${movie} (the query's first word, as storageSession reads it), with one picture on the card`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 400)}`); }
    try { pl.close_session(); } catch { /* closed */ }
  }
  // the HLS media side with an SDXC card where the body runs it (card_fs.hls): Card Formatting from the menu and the
  // card out and in, each on a blank card the insertion formats (docs/hle-gaps/4.8.md 4.8.6)
  if (STORAGE.hls) {
    for (const gib of hlsSizes) {
      const tag = `${MODEL} ${gib} GiB`;
      for (const run of [hlsFormat, hlsOutIn]) {
        const card = new SdCard({ sectors: cardSectors(gib) });
        await run(card, tag, ok, bad, notes);
        if (MODEL === 'E143') exfatLayout(card, gib, `${tag}, ${run.name}`, ok);
      }
    }
  }
  return { checks, bad, notes };
}

// The second card slot (src/lab/storage.mjs S-SDCARD's slots, src/lab/media.mjs S-MEDIA and S-CARD's flags,
// src/lab/camapp.mjs S-CARD's save slot; docs/hle-gaps/4.8.md 4.8.12) on the body of OM_EMU_MODEL (card_fs.second_slot:
// E143, E146). X unless tagged; the row's pixels are E143's (test_camapp.mjs FRAMES_SLOT_ROW pinned them between
// camapp 3 and camapp 1 while one card answered both ports)
const SLOT_ROW = { pixels: 4602, box: [38, 283, 871, 327] };
// the media status's bits (api_media 0x503f0bd7's, D): no card (the drive status 1), a card with no file system (X),
// the card present, the DCF mount
const MS_NO_CARD = 1, MS_UNFORMATTED = 4, MS_CARD = 0x80, MS_MOUNTED = 0x1000;
// the still Card Slot Settings' Save Settings by the menu's English texts (the icon codes the firmware draws before
// them, @A030@: the still's, X), and the panel's six settings as it titles them, by position (@A032@ the arrow down,
// @A033@ up; X, E143 and E146): Standard, Auto Switch, Dual Independent and Dual Same, each one's position its value
// of setting 1129 (X for 4 and 5 here; the rest D, docs/hle-gaps/4.8.md 4.8.12's reading of the record controller)
const SAVE_GOALS = [{ row: ['@A030@Card Slot Settings'] }, { row: ['@A030@Save Settings'] }];
// rec_file_record_DoubleSlot, validateAutoCardSwitch and the application's error factor of each slot (E143's, D:
// docs/hle-gaps/4.8.md 4.8.10, 4.8.12 and 4.8.14), and the auto switch's own setting (1134: 1 in the lab's store, X)
const DOUBLE_SLOT_E143 = 0x5053F97D, AUTO_SWITCH_E143 = 0x5107DCF5, SLOT_FACTOR_E143 = 0x603661A8, AUTO_ON = 1134;
const SAVE_NAMES = ['Standard', 'Auto Switch', 'Dual Independent@A032@', 'Dual Independent@A033@', 'Dual Same@A032@', 'Dual Same@A033@'];
// Dual Independent with the slots' settings different (docs/hle-gaps/4.8.md 4.8.24, E143): MODE_QUALITY_SLOT2 (1096,
// the firmware's name table), a group of itself and MODE_RAW_SLOT2 (1097), set through the store's group setter with
// one of its descriptor's allowed records: (0, 0), the quality SQ2 (MODE_SQ2_S / MODE_SQ2_Q are the quality data's
// index 0), whose value-table entry the getter then reads (13, X); (1, 0), HQ, the store's default of both slots (the
// getter's 11, X). The maker notes' AspectFrame (ImageProcessing 0x1113) and CompressionFactor (CameraSettings
// 0x050d) of each card's file as the firmware's header maker writes them for HQ and SQ2 (X, exiftool and
// olympusNote below)
const QUALITY_SLOT2 = 1096, SQ2 = 0, SQ2_VALUE = 13, HQ = 1;
const SLOT_FRAMES = [[0, 0, 5183, 3887], [0, 0, 3199, 2399]], SLOT_COMPRESSION = [[4, 1], [8, 1]];
// An independent reader of an OM / Olympus maker note (the published layout: the 12-byte "OM SYSTEM" name, II, the
// version, then an IFD at 16 whose offsets, and its sub-IFDs', count from the maker note's start; CameraSettings at
// tag 0x2020, ImageProcessing at 0x2040): {frame: ImageProcessing's AspectFrame 0x1113, compression: CameraSettings'
// CompressionFactor 0x050d [num, den]}, or null
function olympusNote(jpeg) {
  const x = readExif(jpeg), mn = x?.exif?.get(0x927C);
  if (!mn || String.fromCharCode(...mn.subarray(0, 9)) !== 'OM SYSTEM' || mn[12] !== 0x49 || mn[13] !== 0x49) return null;
  const u16 = (o) => mn[o] | mn[o + 1] << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0;
  const entry = (ifd, tag) => { for (let k = 0, n = u16(ifd); k < n; k++) { const e = ifd + 2 + 12 * k; if (u16(e) === tag) return { type: u16(e + 2), count: u32(e + 4), e }; } return null; };
  const sub = (tag) => { const t = entry(16, tag); return t ? u32(t.e + 8) : null; };
  const cs = sub(0x2020), ip = sub(0x2040);
  const fr = ip !== null ? entry(ip, 0x1113) : null, cf = cs !== null ? entry(cs, 0x050d) : null;
  return {
    frame: fr && fr.type === 3 && fr.count === 4 ? [0, 1, 2, 3].map((i) => u16(u32(fr.e + 8) + 2 * i)) : null,
    compression: cf && cf.type === 5 && cf.count === 1 ? [u32(u32(cf.e + 8)), u32(u32(cf.e + 8) + 4)] : null,
  };
}
export async function storageSlots() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A, MODEL, ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  const { STORAGE: F, SECOND, DRIVE_NO_CARD } = await import('../src/lab/storage.mjs');
  if (!F?.slots) return { checks: 1, bad: [`${MODEL}: the lab does not model a second card slot (src/fw/models.mjs card_fs.second_slot)`], notes };
  const H = F.hls, FLAG = H.ctrl.flag[1], { mode: MODE, slot: SAVE } = F.slots.record, { SHOTS } = cardQueries(A);
  const { runtime } = await import('../src/lab/hle.mjs');
  const names = F.names, names0 = names, DIR = `DCIM/100${names.folder}`, file = (n) => `${DIR}/${names.file}${String(n).padStart(4, '0')}.${names.ext}`;
  const hx = (v) => '0x' + (v >>> 0).toString(16), J = JSON.stringify;
  const holder = (card) => ({ open: () => card, save() {} });
  const env = () => ({ rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  const player = (card, card2 = null, camapp = 1) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' },
      { ...env(), card: holder(card), ...(card2 ? { card2: holder(card2) } : {}) });
    if (camapp === 3) { pl.camapp_components = true; pl.camapp_native_tra = true; }
    pl.open_session();
    return pl;
  };
  const idle = (s, ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
  const press = (s, k) => { s.key(k, 'down'); s.camapp.pump(); idle(s, 100); s.key(k, 'up'); s.camapp.pump(); idle(s, 500); };
  const shoot = (s) => { s.key('s1', 'down'); s.camapp.pump(); idle(s, 600); s.key('s2', 'down'); s.camapp.pump(); idle(s, 1200); s.key('s2', 'up'); s.key('s1', 'up'); s.camapp.pump(); idle(s, 800); };
  const frame = (s) => s.frame('boundary')[2];
  const menu = (s) => { press(s, 'menu'); const f = frame(s); press(s, 'menu'); return f; };
  const diff = (a, b, w = 900) => {
    const at = [];
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) at.push([i % w, Math.floor(i / w)]);
    return { pixels: at.length, box: at.length ? at.reduce((r, [x, y]) => [Math.min(r[0], x), Math.min(r[1], y), Math.max(r[2], x), Math.max(r[3], y)], [1e9, 1e9, -1, -1]) : null };
  };
  // the slots as the firmware has them: the SD driver's detect, the file layer's drive status, api_media's status, the
  // media flags, the HLS mount states, the card switches' levels (UI_IN's getter), and the commands each port got
  const state = (s) => {
    const lab = s.lab, st = s.storage, m = s.camapp.media, two = [0, 1];
    return { det: two.map((d) => st.detect(d)), drive: two.map((d) => st.status_word(d)), api: two.map((d) => lab.call(H.ctrl.status, { d0: d }, null, null, 2000000).d0 & 0xFFFF),
      flags: two.map((i) => lab.get(FLAG + i)), mount: H.slots.map((x) => m.mount_state(x.kind)), level: two.map((i) => m.level(i)), ports: [...st.port_commands] };
  };
  const show = (x) => J({ ...x, drive: x.drive.map(hx), api: x.api.map(hx) });
  const shots = (s) => s.lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0;
  const vol = (card) => { try { return openVolume((lba, n) => card.read(lba, n)); } catch (e) { return null; } };
  const has = (card, n) => vol(card)?.find(file(n)) ?? null;
  const mounted = (x, d) => (x.api[d] & (MS_CARD | MS_MOUNTED)) === (MS_CARD | MS_MOUNTED) && x.det[d] === 0;
  const empty = (x, d) => x.det[d] !== 0 && x.drive[d] === DRIVE_NO_CARD && x.api[d] === MS_NO_CARD;
  const cardA = new SdCard(), cardB = new SdCard();
  let menu1 = null, menu2 = null;
  // the still Save Settings panel (MENU, then the walker to Card Slot Settings and Save Settings; the panel opens with
  // its cursor on the setting's value): its titles from the first position to the last where names is given (LEFT
  // to the first, RIGHT on), then the position pos taken with OK, and MENU back to the shooting screen. Returns the
  // title taken
  const top = (s) => screenTexts(s.lab.draw_log, s.frame('boundary')).find((t) => t.box[1] === 0)?.text ?? null;
  const choose = (s, pos, names = null) => {
    press(s, 'menu');
    new MenuWalk({ press: (k) => press(s, k), frame: () => s.frame('boundary'), draws: () => s.lab.draw_log }).to(SAVE_GOALS);
    for (let i = s.lab.get(MODE); i > 0; i--) press(s, 'left');
    if (names) {
      names.push(top(s));
      for (let i = 1; i < SAVE_NAMES.length; i++) { press(s, 'right'); names.push(top(s)); }
      for (let i = SAVE_NAMES.length - 1; i > 0; i--) press(s, 'left');
    }
    for (let i = 0; i < pos; i++) press(s, 'right');
    const title = top(s);
    press(s, 'ok'); press(s, 'menu'); idle(s, 300);
    return title;
  };
  // the node host's second card (host/card.mjs secondCard): none without an option, a blank card of the size asked
  // for, a file's card, and the first slot's file refused
  {
    const { secondCard } = await import('../host/card.mjs');
    const sized = secondCard(undefined, '64', undefined).card2?.open(), same = (() => { try { secondCard('/tmp/x.omsd', undefined, '/tmp/./x.omsd'); return null; } catch (e) { return e.message; } })();
    ok(J(secondCard(undefined, undefined, '/tmp/x.omsd')) === '{}' && sized?.kind === 'SDXC' && typeof secondCard('/tmp/y.omsd', undefined, '/tmp/x.omsd').card2?.open === 'function'
      && /a card of its own/.test(same ?? ''), `secondCard: no option, no card; a size, a blank card (${sized?.kind}); the first slot's file refused: ${same}`);
  }

  // ---- one card (the default): the second slot empty
  let pl = null;
  try {
    pl = player(cardA);
    const s = pl.session, lab = s.lab;
    idle(s, 1500);
    const x = state(s);
    ok(x.det[0] === 0 && empty(x, SECOND) && x.ports[0] > 0 && x.ports[1] === 0 && x.level.join() === '0,1',
      `one card: the SD driver's detect answers a card in slot 1 and none in slot 2, whose drive status is ${DRIVE_NO_CARD} and media status ${MS_NO_CARD}; its port gets no command; the card switches' levels 0 and 1: ${show(x)}`);
    ok(mounted(x, 0) && x.flags.join() === '1,0' && x.mount.join() === '8,8' && s.storage.second.card === null && !('second' in s.storage.status()),
      `one card: slot 1 mounted, S-CARD's media flags ${FLAG} / ${FLAG + 1} as the manager's update leaves them (1, 0), the mount states 8 and 8: ${show(x)}`);
    let refused = null;
    try { s.storage.put_card(s.storage.card); } catch (e) { refused = e.message; }
    ok(/each slot takes a card of its own/.test(refused ?? ''), `the first slot's card is refused for the second slot: ${refused}`);
    menu1 = menu(s);
    // the count and the record destination follow the save slot (the firmware's own query and S-CARD's record_cards)
    const n0 = shots(s);
    s.set(SAVE, 1); idle(s, 300);
    const n1 = shots(s);
    shoot(s);
    const none = s.storage.files.length === 0 && s.camapp.images.length === 0 && s.camapp.card_images(0) === 0;
    ok(n0 > 0 && n1 === 0 && none, `one card, the save slot (setting ${SAVE}) at slot 2: the firmware's remaining shots ${n1} (slot 1: ${n0}), and S2 makes no file: ${J(s.storage.files.map((f) => f.path))}`);
    s.set(SAVE, 0); idle(s, 300);
    shoot(s);
    const f1 = has(cardA, 1);
    ok(s.storage.files.length === 1 && s.storage.files[0].path.startsWith(`${names.drive}:`) && f1 && f1.size === s.storage.files[0].size && s.camapp.card_images(0) === 1,
      `one card, the save slot back at slot 1: S2's file ${s.storage.files[0]?.path} on the card (${f1?.size} bytes, read independently), the firmware's image count ${s.camapp.card_images(0)}`);
    // Dual Independent with one card is refused (the application's card check refuses it, and what the release then
    // does is not read: src/lab/camapp.mjs record_cards); with two each gets its JPEG (docs/hle-gaps/4.8.md 4.8.24)
    s.set(MODE, 2); idle(s, 300);
    let stop = null;
    try { shoot(s); } catch (e) { stop = e.message; }
    ok(/Dual Independent/.test(stop ?? ''), `the save mode (setting ${MODE}) 2: S2 stops the session, Dual Independent not made: ${(stop ?? 'no stop').slice(0, 160)}`);
  } catch (e) { bad.push(`one card: ${e.message.slice(0, 500)}`); }
  try { pl?.close_session(); } catch { /* closed */ }
  for (const c of [cardA]) { c.state = 'idle'; c.selected = false; c.bus4 = false; }

  // ---- two cards: a blank one in slot 1, the card with the picture in slot 2
  try {
    pl = player(cardB, cardA);
    const s = pl.session, st = s.storage;
    idle(s, 1500);
    const x = state(s), writes = cardA.writes;
    ok(mounted(x, 0) && mounted(x, 1) && x.ports[1] > 0 && x.flags.join() === '1,1' && x.level.join() === '0,0' && st.second.mounted && !st.second.formatted,
      `two cards: both mounted (S-CARD's request for drive 1 the DCF numbering mount alone), the second on its own port, not formatted by the lab, flags 1, 1: ${show(x)}`);
    ok(st.second.dcf?.file === 2 && s.camapp.card_images(0) === 0 && s.camapp.card_images(1) === 1,
      `two cards: the second card's DCF database has its picture (count ${s.camapp.card_images(1)}, next file ${st.second.dcf?.file}), the first card's none (${s.camapp.card_images(0)})`);
    menu2 = menu(s);
    const row = menu1 && diff(menu1, menu2);
    ok(row && row.pixels > 0 && (!ON_LAB_MODEL || (row.pixels === SLOT_ROW.pixels && J(row.box) === J(SLOT_ROW.box))),
      `the menu with two cards against one: the movie Card Slot Settings row enabled, ${row?.pixels} pixels in ${J(row?.box)}${ON_LAB_MODEL ? ` (want ${SLOT_ROW.pixels} in ${J(SLOT_ROW.box)})` : ''}`);
    // the save slot picks the card
    s.set(SAVE, 1); idle(s, 300);
    const other = cardB.writes;
    shoot(s);
    const f2 = has(cardA, 2), second = st.files[0], stray = cardB.writes - other;
    ok(st.files.length === 1 && second.path.startsWith(`${String.fromCharCode(names.drive.charCodeAt(0) + 1)}:`) && second.number === 2 && f2 && f2.size === second.size && has(cardA, 1) && stray === 0 && vol(cardB) && !has(cardB, second.number)
      && cardA.writes > writes && s.camapp.card_images(1) === 2 && s.camapp.card_images(0) === 0,
      `the save slot at slot 2: S2's file ${second?.path} is on the second card (${f2?.size} bytes beside its first picture, read independently) and not on the first (${stray} sectors written); the image counts ${s.camapp.card_images(0)} and ${s.camapp.card_images(1)}`);
    s.set(SAVE, 0); idle(s, 300);
    const other2 = cardA.writes;
    shoot(s);
    const f1 = has(cardB, 1), stray2 = cardA.writes - other2;   // (the picture is number 1 here: a copy would replace the second card's own)
    ok(st.files.length === 2 && st.files[1].path.startsWith(`${names.drive}:`) && f1 && f1.size === st.files[1].size && stray2 === 0 && s.camapp.card_images(0) === 1,
      `the save slot at slot 1: S2's file ${st.files[1]?.path} is on the first card (${f1?.size} bytes) and the second card got none (${stray2} sectors written)`);
    // the second card out and in while the camera runs, then the first
    const out = pl.run_input({ type: 'card', action: 'remove', slot: 2 });
    idle(s, 1000);
    let y = state(s);
    ok(out && mounted(y, 0) && empty(y, SECOND) && y.flags.join() === '1,0' && y.level.join() === '0,1' && s.camapp.card_images(1) === 0,
      `the second card out: slot 2 empty to the firmware, its flag 0, the first card still mounted: ${show(y)}`);
    pl.run_input({ type: 'card', action: 'insert', slot: 2 });
    idle(s, 1500);
    y = state(s);
    ok(mounted(y, 0) && mounted(y, 1) && y.flags.join() === '1,1' && y.ports[1] > x.ports[1] && s.camapp.card_images(1) === 2,
      `the second card in again: mounted by the firmware from its own card (its two pictures counted), flags 1, 1: ${show(y)}`);
    pl.run_input({ type: 'card', action: 'remove' });
    idle(s, 1000);
    y = state(s);
    ok(empty(y, 0) && mounted(y, 1) && y.flags.join() === '0,1', `the first card out: slot 1 empty to the firmware (drive status ${hx(y.drive[0])}), the second still mounted: ${show(y)}`);
    const wB = cardB.writes;
    pl.run_input({ type: 'card', action: 'insert' });
    idle(s, 1500);
    y = state(s);
    ok(mounted(y, 0) && mounted(y, 1) && y.flags.join() === '1,1' && cardB.writes === wB && has(cardB, 1)?.size === f1?.size && s.camapp.card_images(0) === 1,
      `the first card in again: both mounted, its picture still there (${has(cardB, 1)?.size} bytes, count ${s.camapp.card_images(0)}, ${cardB.writes - wB} sectors written): ${show(y)}`);
    let twice = null;
    try { pl.run_input({ type: 'card', action: 'insert', slot: 2 }); } catch (e) { twice = e.message; }
    ok(/in the slot already/.test(twice ?? ''), `a second insert into slot 2 is refused: ${twice}`);
  } catch (e) { bad.push(`two cards: ${e.message.slice(0, 500)}`); }
  try { pl?.close_session(); } catch { /* closed */ }

  // ---- the save settings from the camera's own menu (Card Slot Settings, Save Settings; docs/hle-gaps/4.8.md 4.8.14),
  // both cards in (the first formatted by the firmware above, the second with its two pictures): the six settings'
  // names as the panel titles them, each position the setting's value; Dual Same (the arrow down, then up) records S2's
  // picture on both cards through REC_FILE's double-slot record, the same bytes under each card's own next DCF
  // number; with the arrow up and the second card out, on the first card alone; with the arrow down (set through the
  // store's setter) and one card, a stop (the second card is put back in its slot for the sessions after)
  try {
    for (const c of [cardA, cardB]) { c.state = 'idle'; c.selected = false; c.bus4 = false; }
    pl = player(cardB, cardA);
    const s = pl.session, st = s.storage;
    idle(s, 1500);
    const names = [], t4 = choose(s, 4, names);
    ok(J(names) === J(SAVE_NAMES) && t4 === SAVE_NAMES[4] && s.lab.get(MODE) === 4,
      `Save Settings: the panel's six settings ${J(names)} (want ${J(SAVE_NAMES)}); the fifth (${t4}) taken with OK sets ${MODE} = ${s.lab.get(MODE)} (want 4)`);
    // (alike false: two images, one per card, whose bytes the caller checks)
    const two = (mode, before, alike = true) => {
      const seen = [];
      if (ON_LAB_MODEL) s.lab.observe(DOUBLE_SLOT_E143, () => seen.push(s.lab.lab_time()), 'obs-test-double');
      shoot(s);
      if (ON_LAB_MODEL) s.lab.hooks.delete(runtime(DOUBLE_SLOT_E143));
      const [f0, f1] = st.files.slice(before);
      const v0 = vol(cardB), v1 = vol(cardA), e0 = f0 && v0?.find(file(f0.number)), e1 = f1 && v1?.find(file(f1.number));
      const d0 = e0 && v0.data(e0), d1 = e1 && v1.data(e1);
      ok(st.files.length === before + 2 && f0.path.startsWith(`${names0.drive}:`) && f1.path.startsWith(`${String.fromCharCode(names0.drive.charCodeAt(0) + 1)}:`) && d0 && d1
        && d0.length === f0.size && d1.length === f1.size && (!alike || (d0.length === d1.length && d0.every((b, i) => b === d1[i]))) && (!ON_LAB_MODEL || seen.length === 1),
        `${alike ? 'Dual Same' : 'Dual Independent'} (${MODE} = ${mode}): S2's picture on both cards, ${f0?.path} and ${f1?.path}, ${d0?.length} and ${d1?.length} bytes read back independently${alike ? ', the same bytes' : ''}${ON_LAB_MODEL ? `; REC_FILE's double-slot record ran ${seen.length} time(s)` : ''}`);
      return [f0, f1];
    };
    const n0 = [s.camapp.card_images(0), s.camapp.card_images(1)];
    const [a, b] = two(4, 0);
    // (the file layer numbers across the two drives, docs/hle-gaps/4.8.md 4.8.12: one number, the next after the larger)
    ok(a?.number === Math.max(...n0) + 1 && b?.number === a?.number && s.camapp.card_images(0) === n0[0] + 1 && s.camapp.card_images(1) === n0[1] + 1,
      `Dual Same: one DCF number on both cards (${a?.number} and ${b?.number}, the cards holding ${n0[0]} and ${n0[1]} pictures), both cards' DCF databases count it: ${s.camapp.card_images(0)}, ${s.camapp.card_images(1)}`);
    const t5 = choose(s, 5);
    ok(t5 === SAVE_NAMES[5] && s.lab.get(MODE) === 5, `the sixth (${t5}) sets ${MODE} = ${s.lab.get(MODE)} (want 5)`);
    two(5, 2);
    // Dual Independent with the arrow up (docs/hle-gaps/4.8.md 4.8.20): TAKE's shot record fill writes the second slot's
    // image settings natively; with the two slots' settings alike (the store's defaults) REC_IMAGE makes one image and
    // REC_FILE's double-slot record writes it on both cards, as Dual Same. On E143 and E146 (the second slot's settings
    // at the offsets src/fw/facts.mjs dualSlot reads; docs/hle-gaps/4.8.md 4.8.28 for E146)
    const indep = MODEL === 'E143' || MODEL === 'E146';
    if (indep) {
      s.set(MODE, 3); idle(s, 300);
      two(3, 4);
      const ds = st.rec?.dual_settings ?? null;
      ok(ds && ds.one.join() === ds.two.join(), `Dual Independent (${MODE} = 3): the shot record's first- and second-slot image settings ${J(ds)}, alike`);
      // the slots' settings different (docs/hle-gaps/4.8.md 4.8.24): the second slot's quality SQ2 through the store's
      // group setter (MODE_QUALITY_SLOT2 and MODE_RAW_SLOT2 the record (0, 0)), the first slot's left HQ: TAKE's fill
      // writes the second slot's quality, size and compression, REC_IMAGE makes the image twice (SlotNo 0, then 1
      // into BuffAddrDoubleSlot) and REC_FILE's double-slot record writes each on its own card under one DCF number.
      // Read back independently: the encoder's stream (the lab's, S-JPEGENC) the same on both, the header the
      // firmware's own for each slot, its maker notes' AspectFrame and CompressionFactor the slot's (X)
      const set = s.set_group(QUALITY_SLOT2, [SQ2, 0]).set;
      idle(s, 300);
      const [g0, g1] = two(3, 6, false);
      const d2 = st.rec?.dual_settings ?? null, enc = st.rec?.images?.at(-1)?.encodes ?? [];
      ok(set.read_back === SQ2_VALUE && d2 && d2.two[0] === SQ2 && d2.one.join() === ds?.one.join() && d2.one.join() !== d2.two.join() && J(d2.types) === '[0,0]',
        `Dual Independent, the second slot's quality set to SQ2 (${J(set)}): the shot record's first-slot settings ${J(d2?.one)} (as before), the second slot's ${J(d2?.two)}, both JPEG (${J(d2?.types)})`);
      ok(enc.length === 2 && J(enc.map((e) => e.slot)) === '[0,1]' && enc[0].addr !== enc[1].addr,
        `Dual Independent with the settings different: REC_IMAGE made the image twice, SlotNo ${J(enc.map((e) => e.slot))}, into two buffers: ${J(enc)}`);
      const rd = (card, f) => { const v = vol(card), e = f && v?.find(file(f.number)); return e ? v.data(e) : null; };
      const b0 = rd(cardB, g0), b1 = rd(cardA, g1), H = g0?.header ?? 0;
      const m0 = b0 && olympusNote(b0), m1 = b1 && olympusNote(b1);
      const same = b0 && b1 && b0.length === b1.length && b0.subarray(H).every((v, i) => v === b1[H + i]);
      ok(b0?.length === g0?.size && b1?.length === g1?.size && g0?.number === g1?.number && same && !b0.every((v, i) => v === b1[i]),
        `Dual Independent with the settings different: ${g0?.path} (${b0?.length} bytes) and ${g1?.path} (${b1?.length} bytes) read back independently, one DCF number (${g0?.number}, ${g1?.number}), the encoder's stream past the ${H}-byte header the same, the headers different`);
      ok(J(m0?.frame) === J(SLOT_FRAMES[0]) && J(m1?.frame) === J(SLOT_FRAMES[1]) && J(m0?.compression) === J(SLOT_COMPRESSION[0]) && J(m1?.compression) === J(SLOT_COMPRESSION[1]),
        `Dual Independent with the settings different: each card's maker notes hold its slot's size and compression: AspectFrame ${J(m0?.frame)} and ${J(m1?.frame)} (want ${J(SLOT_FRAMES)}), CompressionFactor ${J(m0?.compression)} and ${J(m1?.compression)} (want ${J(SLOT_COMPRESSION)})`);
      notes.push(`Dual Independent with the settings different: ${g0?.path} and ${g1?.path}, ${b0?.length} bytes each; maker notes ${J(m0)} and ${J(m1)}`);
      s.set_group(QUALITY_SLOT2, [HQ, 0]); idle(s, 300);
    }
    // the arrow up with the second card out: the record controller names the first card alone (Media 0, Media2 none)
    pl.run_input({ type: 'card', action: 'remove', slot: 2 });
    idle(s, 1000);
    const k1 = s.camapp.card_images(0), wA = cardA.writes;
    shoot(s);
    const nf = indep ? 9 : 5, f = st.files[nf - 1], e = f && vol(cardB)?.find(file(f.number));
    ok(st.files.length === nf && f.path.startsWith(`${names0.drive}:`) && e?.size === f.size && s.camapp.card_images(0) === k1 + 1 && cardA.writes === wA && vol(cardA) && !has(cardA, f.number),
      `Dual Same with the arrow up, the second card out: S2's picture ${f?.path} on the first card alone (${e?.size} bytes; ${cardA.writes - wA} sectors written on the second), its count ${s.camapp.card_images(0)}`);
    s.set(MODE, 4); idle(s, 300);
    let stop = null;
    try { shoot(s); } catch (x) { stop = x.message; }
    ok(s.lab.get(MODE) === 4 && /Dual Same with the arrow down/.test(stop ?? ''), `Dual Same with the arrow down and one card: S2 stops the session: ${(stop ?? 'no stop').slice(0, 160)}`);
  } catch (e) { bad.push(`the save settings: ${e.message.slice(0, 500)}`); }
  try { pl?.close_session(); } catch { /* closed */ }
  cardA.insert();

  // ---- Auto Switch (docs/hle-gaps/4.8.md 4.8.14), with the first card full: a 3 GiB card the firmware formats, then
  // filled by the host's writer (src/lab/cardfs.mjs fill: one file over every free cluster, read back consistent),
  // in slot 1, the second card in slot 2. The setting from the menu; the application's own error factor of slot 1 is
  // set (E143), and at S2 its setRecordMedia moves the save slot (1130) to slot 2, where the picture goes, the full
  // card untouched
  try {
    const cardF = new SdCard({ sectors: cardSectors(3) });
    pl = player(cardF);
    idle(pl.session, 1500);
    pl.close_session();
    for (const c of [cardF, cardB]) { c.state = 'idle'; c.selected = false; c.bus4 = false; }
    const { openCardFs, cardDevice } = await import('../src/lab/cardfs.mjs');
    const filled = openCardFs(cardDevice(cardF)).fill('FILL.BIN'), v = vol(cardF), problems = v?.check?.() ?? null;
    ok(v?.find('FILL.BIN')?.size === filled.size && v.freeClusters() === 0 && Array.isArray(problems) && problems.length === 0,
      `a full card: ${filled.clusters} clusters of FILL.BIN (${filled.size} bytes), read back with ${v?.freeClusters()} free and consistent (${J(problems)})`);
    pl = player(cardF, cardB);
    const s = pl.session, st = s.storage, seen = [];
    idle(s, 1500);
    const title = choose(s, 1), before = s.lab.get(SAVE), armed = s.lab.get(AUTO_ON), factor = ON_LAB_MODEL ? [0, 1].map((i) => s.lab.sim.u32(SLOT_FACTOR_E143 + 4 * i) >>> 0) : null;
    if (ON_LAB_MODEL) s.lab.observe(AUTO_SWITCH_E143, () => seen.push(s.lab.lab_time()), 'obs-test-auto');
    const writes = cardF.writes, k2 = s.camapp.card_images(1);
    shoot(s);
    if (ON_LAB_MODEL) s.lab.hooks.delete(runtime(AUTO_SWITCH_E143));
    const f = st.files[0], e = f && vol(cardB)?.find(file(f.number));
    ok(title === SAVE_NAMES[1] && s.lab.get(MODE) === 1 && armed === 1 && before === 0 && (!ON_LAB_MODEL || (factor[0] !== 0 && factor[1] === 0)),
      `Auto Switch from the menu (${title}): ${MODE} = ${s.lab.get(MODE)}, ${AUTO_ON} = ${armed}, the save slot at slot ${before + 1}${ON_LAB_MODEL ? `, the application's error factors of the slots ${J(factor)}` : ''}`);
    // (the switch sets the save slot and 1132 to the other slot and 1134 to 0, 0x5107dd31..0x5107dd4b, D)
    ok(s.lab.get(SAVE) === 1 && s.lab.get(AUTO_ON) === 0 && st.files.length === 1 && f.path.startsWith(`${String.fromCharCode(names.drive.charCodeAt(0) + 1)}:`) && e?.size === f.size && s.camapp.card_images(1) === k2 + 1
      && cardF.writes === writes && !has(cardF, f.number) && (!ON_LAB_MODEL || seen.length > 0),
      `Auto Switch, the first card full: the application moves the save slot to slot ${s.lab.get(SAVE) + 1} (${AUTO_ON} now ${s.lab.get(AUTO_ON)})${ON_LAB_MODEL ? ` (validateAutoCardSwitch ran ${seen.length} time(s))` : ''}, S2's picture ${f?.path} on the second card (${e?.size} bytes), the full card not written (${cardF.writes - writes} sectors)`);
  } catch (e) { bad.push(`Auto Switch: ${e.message.slice(0, 500)}`); }
  try { pl?.close_session(); } catch { /* closed */ }

  // ---- a new blank card put into the empty second slot while the camera runs; the Player keeps it for its next
  // session. Under camapp 1, as player() above: S-MEDIA takes the second slot's change there, where under control
  // camapp 3 (E143's default since 2026-12-03) the firmware's media manager does (checked below)
  try {
    for (const c of [cardB]) { c.state = 'idle'; c.selected = false; c.bus4 = false; }
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' }, { ...env(), card: holder(cardB) });
    pl.open_session();
    let s = pl.session;
    idle(s, 1500);
    pl.run_input({ type: 'card', action: 'insert', slot: 2 });
    idle(s, 1500);
    const x = state(s), c2 = s.storage.second.card;
    ok(c2 && c2 !== cardB && c2.present && x.det[1] === 0 && (x.api[1] & MS_UNFORMATTED) && !(x.api[1] & MS_MOUNTED) && c2.writes === 0 && x.ports[1] > 0 && x.flags.join() === '1,1',
      `a blank card into slot 2: the firmware finds no file system (media status ${hx(x.api[1])}), does not format it (${c2?.writes} sectors written) and leaves it unmounted; the update's rule flags it: ${show(x)}`);
    // the blank card out and in again before its format: out, slot 2 empty, its flag 0 and its mount state 0, as the
    // manager leaves them under control camapp 3 (below), and S-MEDIA in use; in, the same unformatted card again
    pl.run_input({ type: 'card', action: 'remove', slot: 2 });
    idle(s, 1000);
    const xo = state(s);
    ok(empty(xo, SECOND) && mounted(xo, 0) && xo.flags.join() === '1,0' && xo.mount[1] === 0 && pl.stand_ins_in_use().includes('S-MEDIA'),
      `the blank card out again: slot 2 empty, its flag 0, its mount state 0, S-MEDIA in the stand-ins in use: ${show(xo)}`);
    pl.run_input({ type: 'card', action: 'insert', slot: 2 });
    idle(s, 1500);
    const xi = state(s);
    ok(s.storage.second.card === c2 && (xi.api[1] & MS_UNFORMATTED) && !(xi.api[1] & MS_MOUNTED) && c2.writes === 0 && xi.flags.join() === '1,1' && xi.ports[1] > x.ports[1],
      `the blank card in again: unformatted and unmounted as before, flags 1, 1: ${show(xi)}`);
    // Card Formatting from the menu: with two cards the panel "Select Card to Set Up", its second card, Format Card,
    // Yes
    shoot(s);
    press(s, 'menu');
    for (const k of ['ok', 'down', 'ok', 'up', 'ok', 'up', 'ok']) press(s, k);
    const media = s.camapp.media, records = s.camapp.images.length;
    for (let i = 0; i < 200 && media.formats === 0; i++) idle(s, 50);
    idle(s, 1000);
    const y = state(s), v = vol(c2);
    ok(media.formats === 1 && mounted(y, 1) && mounted(y, 0) && v && v.label.trim() !== '' && v.list().length === 0 && has(cardB, 1) && c2.writes > 0,
      `Card Formatting, the second card: formatted by the firmware's own request (media 1), '${v?.label.trim()}' ${v?.type} with an empty root, mounted; the first card keeps its picture: ${show(y)}`);
    ok(records > 0 && s.camapp.images.length === records && s.camapp.images.every((im) => im.drive === 0), `Card Formatting, the second card: the lab's records of the first card's pictures stay (${s.camapp.images.length} of ${records})`);
    press(s, 'menu');
    pl.close_session();
    for (const c of [cardB, c2]) { c.state = 'idle'; c.selected = false; c.bus4 = false; }
    pl.open_session();
    s = pl.session;
    idle(s, 1500);
    const z = state(s);
    ok(s.storage.second.card === c2 && mounted(z, 0) && mounted(z, 1) && !s.storage.second.formatted, `the player's next session starts with the same second card, mounted: ${show(z)}`);
  } catch (e) { bad.push(`a new second card: ${e.message.slice(0, 500)}`); }
  try { pl?.close_session(); } catch { /* closed */ }

  // ---- control camapp 3 (E143): the firmware's own media manager
  if (ON_LAB_MODEL) {
    for (const [tag, cards] of [['one card', [new SdCard()]], ['two cards', [new SdCard(), cardA]]]) {
      try {
        for (const c of cards) { c.state = 'idle'; c.selected = false; c.bus4 = false; }
        pl = player(cards[0], cards[1] ?? null, 3);
        const s = pl.session;
        idle(s, 2000);
        const x = state(s), m = menu(s), same = diff(m, cards.length === 1 ? menu1 : menu2);
        if (cards.length === 1) {
          ok(mounted(x, 0) && empty(x, SECOND) && x.flags.join() === '1,0' && x.ports[1] === 0 && x.mount.join() === '8,8' && same.pixels === 0,
            `camapp 3, one card: the media manager finds slot 2 empty, clears its flag and sends its port nothing; its menu is camapp 1's word for word (${same.pixels} pixels differ): ${show(x)}`);
          // a blank card into the empty slot and out again: the manager's flags and mount states, the ones S-CARD and
          // S-MEDIA give in camapp 1 (above); S-MEDIA is not in use
          pl.run_input({ type: 'card', action: 'insert', slot: 2 });
          idle(s, 2500);
          const xi = state(s);
          pl.run_input({ type: 'card', action: 'remove', slot: 2 });
          idle(s, 1500);
          const xo = state(s);
          ok((xi.api[1] & MS_UNFORMATTED) && !(xi.api[1] & MS_MOUNTED) && xi.flags.join() === '1,1' && xi.mount[1] === 8 && empty(xo, SECOND) && xo.flags.join() === '1,0'
            && xo.mount[1] === 0 && s.storage.slot(SECOND).insertions === 1 && s.storage.slot(SECOND).removals === 1 && !pl.stand_ins_in_use().includes('S-MEDIA'),
            `camapp 3, a blank card into slot 2 and out: the manager flags it, then clears its flag and mount state; S-MEDIA not in use: ${show(xi)} ${show(xo)}`);
          continue;
        }
        ok(mounted(x, 0) && mounted(x, 1) && x.flags.join() === '1,1' && x.ports[1] > 0 && x.mount.join() === '8,8' && same.pixels === 0,
          `camapp 3, two cards: the media manager mounts the second card itself (${x.ports[1]} commands on its port), both flags 1; its menu is camapp 1's with two cards (${same.pixels} pixels differ): ${show(x)}`);
        // the second card out and in: the manager's own unmount and mount, with the sequence in its standby (101) and
        // the save slot at slot 1. (The removal of the card the save slot names stopped under camapp 3 until the sequence
        // parts' read of module 9's state, 0x50c8a335, joined CMP_MODULE9_READERS, docs/hle-gaps/4.3.md 4.3.10; the
        // first slot's is test_nocard.mjs's.) Before S2, not after it: the sequence parts hand a card switch's change on
        // to the manager only in the phases 101, 102 and 103 (0x50c93ac7's test at 0x50c93b82..0x50c93ba7, D); in
        // 106, where S-TAKERDY's unanswered take-picture request leaves the sequence after S2, the phase's own case
        // (vt +5024, 0x50cc00d4) takes it and the manager neither unmounts nor mounts the card (X, docs/hle-gaps/4.1.md
        // 4.1.12)
        pl.run_input({ type: 'card', action: 'remove', slot: 2 });
        idle(s, 1500);
        let y = state(s);
        ok(mounted(y, 0) && empty(y, SECOND) && y.flags.join() === '1,0' && y.mount[1] === 0, `camapp 3, the second card out: the manager unmounts it and clears its flag: ${show(y)}`);
        pl.run_input({ type: 'card', action: 'insert', slot: 2 });
        idle(s, 2500);
        y = state(s);
        ok(mounted(y, 0) && mounted(y, 1) && y.flags.join() === '1,1' && y.mount[1] === 8 && s.storage.slot(SECOND).mounted, `camapp 3, the second card in: the manager mounts it again: ${show(y)}`);
        const before = s.camapp.card_images(1);
        s.set(SAVE, 1); idle(s, 300);
        shoot(s);
        const got = s.storage.files[0], f = got && has(cardA, got.number);
        ok(s.storage.files.length === 1 && got.path.startsWith(`${String.fromCharCode(names.drive.charCodeAt(0) + 1)}:`) && f && f.size === got.size && s.camapp.card_images(1) === before + 1,
          `camapp 3, the save slot at slot 2: S2's file ${got?.path} on the second card (${f?.size} bytes), its image count ${before} + 1`);
      } catch (e) { bad.push(`camapp 3, ${tag}: ${e.message.slice(0, 500)}`); }
      try { pl?.close_session(); } catch { /* closed */ }
    }
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let n = 0;
  if (!['--session', '--hls', '--slot2', '--sdxc'].some((x) => process.argv.includes(x))) {
    const u = storageUnits();
    console.log(`card, FAT and exFAT reader units: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n = u.bad.length;
  }
  if (process.argv.includes('--session')) {
    const s = await storageSession();
    console.log(`card and file system in play: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  if (process.argv.includes('--hls')) {
    const x = await storageHls();
    console.log(`the HLS media side in play: ${x.checks - x.bad.length}/${x.checks}`);
    x.notes.forEach((t) => console.log('   note:', t));
    x.bad.forEach((t) => console.log('  ', t));
    n += x.bad.length;
  }
  if (process.argv.includes('--slot2')) {
    const x = await storageSlots();
    console.log(`the second card slot in play: ${x.checks - x.bad.length}/${x.checks}`);
    x.notes.forEach((t) => console.log('   note:', t));
    x.bad.forEach((t) => console.log('  ', t));
    n += x.bad.length;
  }
  if (process.argv.includes('--sdxc')) {
    const x = await storageSdxc();
    console.log(`SDXC cards in play: ${x.checks - x.bad.length}/${x.checks}`);
    x.notes.forEach((t) => console.log('   note:', t));
    x.bad.forEach((t) => console.log('  ', t));
    n += x.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
