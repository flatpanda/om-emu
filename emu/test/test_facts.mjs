// The firmware rules of src/fw/facts.mjs, the board merge of src/fw/board.mjs and the image reader of
// src/fw/image.mjs (firmware-optional; about a second with the four committed models' blocks unpacked):
//   factsTests  imageBase on synthetic reset heads (the jump decoded, none or two refused) and, for every model of
//               src/fw/models.mjs whose main block is unpacked, imageBase(block) === its image_base; mergeBoard's
//               one-level merge, its refusal of a fact given both ways and its UNKNOWN getters, boardOf on every model;
//               every model's own hand overrides as src/fw/ports.mjs gives them (E125's three pinned callees named);
//               on every model with both blocks unpacked: resetHead and coreByte (through readFacts) and resLoader
//               against the values found without them (BOARD_FOUND, LOADER_FOUND), the vectors' page against the port's
//               level slots, readFacts against the model's src/fw/ports.mjs FACTS (E143: its own facts; a model not
//               ported yet: the rules run), the kernel, SCPU, change-task and timer-reload rules against TRAITS_FOUND,
//               the dial select against A() and DIAL_FOUND, the dial lookup and its rows against DIAL_ROWS_FOUND, the DISPLAY queue against A() and DISPLAY_QUEUE_FOUND, the
//               display task init against TASK_INIT_FOUND and A(), the face colour setter against FACE_COLOUR_FOUND and
//               A(), readPlacedFacts (at the places of src/fw/ports.mjs PORTS) with readFacts against FACTS, their byte
//               searches against a plain loop over the image, its
//               DISPLAY sends against DISPQ_FOUND, the DISPLAY task loop against LOOP_FOUND and A(), its start-up
//               against START_FOUND, its replies against REPLIES_FOUND and A(), the UI_IN task against UI_IN_FOUND
//               and A(), its forward sites against UI_IN_FWD_FOUND and A(), the touch task's start against
//               TOUCH_START_FOUND and A(), the touch gesture mask's word against TOUCH_MASK_FOUND and A(), the touch
//               register list against TOUCH_REGS_FOUND, the calls of tsnd_dtq against TSND_COUNT and A(), the display
//               sync against
//               SYNC_FOUND, its module-9 readers against MODULE9_FOUND and E143's lab lists, its language setting
//               against LANG_FOUND, the menu memories against MEMORY_FOUND, the touch-panel driver against
//               NO_TOUCH_DRIVER, the lens mount against NO_LENS_MOUNT, the built-in lens's focal length getter against
//               BUILTIN_FOCAL_FOUND, the lens driver against LENS_DRIVER_FOUND and
//               A() of its flags and queue word, REC_IMAGE's task against REC_IMAGE_FOUND, the play module's start
//               and view decode against PLAY_FOUND, the IIC driver's wait
//               against IIC_FOUND, the
//               touch panel's traced I2C functions against TOUCH_FOUND, the device open's frame wait and the
//               software-timer sleep against FRAME_WAIT_FOUND and TIMER_SLEEP_FOUND, the shooting service's traces
//               against SHOOTING_FOUND, the shooting end's gate against SHOOTING_END_FOUND, the AE init against AE_FOUND and A(), the GUI task's take against TAKE_FOUND,
//               its caller word against CALLER_FOUND and A(), the kernel's interrupt handler tables against HANDLERS_FOUND, the inter-CPU post's against IPI_FOUND and A(), the
//               function it posts for the audio level against LEVEL_FUNC_FOUND and A(), the frame period words against PERIOD_FOUND and A(), the function direct start against DIRECT_FOUND and
//               A(), the event broker init against BROKER_FOUND and A(), the error log against ERRLOG_FOUND and A(),
//               the touch panel's open against TP_OPEN_FOUND and A(), the play component's wrappers against
//               WRAPPERS_FOUND and A(), the GUI state table's bound against STATES_FOUND, the menu's state, the icon words,
//               the API object and the GUI's device records against NAV_FOUND and A(), the still information's
//               layout against STILL_FOUND, the USB-disconnect power-off against POWER_OFF_FOUND, the power manager's
//               start and the power-off sequence against POWER_SEQ_FOUND, the serial controller's driver against
//               SIO_FOUND, the GUI canvas, OSD banks
//               and kind-3 area against GUI_FOUND, MM's bank 0 on the E143 family against MM_BANK0_FOUND, the rec view component's state word against RECVIEW_FOUND, CPU 0's
//               init task and OlyTaWu against RTOS_FOUND and A(), the DB init's and the application's flash saves
//               against STORE_FOUND, APP_SAVES_FOUND and APP_SAVES_COUNT, the settings stores' form against NVRAM_FOUND
//               (with a control: a bootstrap whose E store has no size is refused), the touch I2C length arguments
//               against
//               TOUCH_ARGS_FOUND, the frame display mode set against FRAME_MODE_FOUND and A(), the frame plane's
//               uploads against PLANE_FOUND and A() of the AF upload, the output-device
//               property against PROP_DEVICE_FOUND, the mode dial's table and names against MODE_DIAL_FOUND, the
//               constructor tables against CTORS_FOUND, A() and their 0xFFFFFFFF ends, and the
//               loader's slots and image-record destinations against A() (src/fw/ports.mjs PORTS); imageView's reads
//               and its refusal outside the image
//   node emu/test/test_facts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { lensPort } from '../src/fw/facts-lens.mjs';
import { accelerometer, accelerometerPin, compassPin, lensLock, reactive, modeDial, pictureErase, pictureEdit, nvramStores, queueIds, moreModuleQueues, loggerFlag, menuRecords, menuViewerRecord, eventSlot, playDecode, playTasks, playDht, displaySync, backgroundSync, dialRows, dialCounters, dialPost, encoderInit, ENCODER_E143, wifiManager, outputHolds, smoothMetering } from '../src/fw/facts.mjs';
import { LENS_STATE_E143, REACTIVE_VT_E143, ACC_E143, PIXEL_MAP_E143, PLAY_ISSUE_E143, NVRAM_E143, REGISTRY_INIT_E143, STORE_SAVE_E143, NAND_WRITE_E143, K_CFLUSH_E143, DB_INIT_E143, SHOOT_HIST_E143, UI_OUT_START_E143, WIFI_MANAGER_E143, STROBE_CHARGE_E143 } from '../src/fw/facts-const.mjs';
import { imageBase, funcMovie, movieSecond, movieSecondFile, movieSecondRate, movieSecondTimecode, touchShoot, TOUCH_SHOOT_E143, ipiTables, resLoader, readFacts, readPlacedFacts, callAt, INDEX_READ, TOUCH_ARGS_E143, DISPLAY_START_E143,
  TOUCH_TASK_QUEUE_E143, TP_FLAG_E143, WATCHDOG_E143, CBS_E143, RELEASE_E143, LENS_ZOOM_TABLE_E143, LENS_APERTURE_E143, LENS_FOCUS_E143, AE_PLAN_E143, AE_PLAN_FIELDS_E143, AE_RESULT_E143, AE_METER_E143, AE_LOOP_E143, AE_SMOOTH_E143, ANIMATION_END_E143, aePlanCommit, aeSmooth, aeResult, aeMeter, aeMeterOld, exifShot, lensWords, lensAperture, lensFocus, aePlan, animationEnd, STORAGE_E143, RECORDER_E143, DCF_COUNTS_E143, ERASE_E143, PICTURE_EDIT_E143, MEDIA_STATUS_E143, MOUNT_STATE_E143, SIO_E143, LENS_DRIVER_E143, POWER_OFF_E143, POWER_LATER_E143, MODE_DIAL_E143,
  PIC_SIZES_E143, PROP_STORE_E143, CTORS_E143, REC_FILE_E143, REC_IMAGE_E143, recImage, recImageQueue, recFileQueue, recFileInline, recHeader, recFileFrame, strobeCharge, KCB0_E143, SECTIONS_E143, SECTION_TIERS_E143,
  TAKE_REQUESTS_E143, takeRequests, TAKE_COMPLETE_E143, takeComplete, AF_RESULT_E143, afResult, HALF_AF_E143, halfAf, TAKE_FREE_E143, takeFree, REC_REQUEST_E143, recRequest, MOVIE_ZOOM_E143, movieZoom, objectAfWait, MOVIE_FRAMES_E143, movieFrames, MDET_E143, mdetFacts, MOVIE_LEFT_E143, movieLeft, MOVIE_TIMECODE_E143, movieTimecode, MOVIE_FILE_E143, movieFile, OLYQEWR_E143, TAKE_EXPOSURE_E143, takeExposure, TAKE_SHOT_E143, takeShot,
  TAKE_FILLS_E143, takeFills, mmBank0, lvBank, throughApi, AD_E143, TOUCH_E143, OLYTASS_E143, touchWake, onSearch, exposureParams, EXPOSURE_PARAMS_E143, objectNameId } from '../src/fw/facts.mjs';
import { bluetoothEnds, rawEditMode, wifiSetup } from '../src/fw/facts-rec.mjs';
import { effectTasks, eventRing, playEdits } from '../src/fw/facts-play.mjs';
import { menuTables, pairingCode } from '../src/fw/facts-ui.mjs';
import { loadAddress } from '../src/lab/resources.mjs';
import { SettingsIds, customCount } from '../src/lab/settings_ids.mjs';
import { af_getter } from '../src/lab/camapp.mjs';
import { PLANE_BODIES, NO_AF_UPLOAD } from './test_camapp.mjs';
import { imageView, ImageRangeError } from '../src/fw/image.mjs';
import { expandImage } from '../src/fw/expand.mjs';
import { FAMILIES, UNKNOWN, mergeBoard, boardOf } from '../src/fw/board.mjs';
import { MODELS, romPath, resPath } from '../src/fw/models.mjs';
import { PORTS, SAME, KEPT, FACTS } from '../src/fw/ports.mjs';
import { KNOBS } from '../src/fw/knobs.mjs';
import { nameTable, readNames, records72, checkIds72, descriptorLists, defaultValues, SettingNameError, DESCRIPTORS_E143, DEFAULTS_E143 } from '../src/fw/setnames.mjs';
import { block2, mainBlock, settingNames } from '../host/setnames.mjs';
import { buttonMap, eventTable, evEventTable, defaultsTable, ButtonMapError } from '../src/fw/buttons.mjs';
import { notRun, partOf } from './testrun.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const head = (file, n = 0x400) => {
  const b = new Uint8Array(n), fd = fs.openSync(file, 'r');
  try { return b.subarray(0, fs.readSync(fd, b, 0, b.length, 0)); } finally { fs.closeSync(fd); }
};
const jump = (b, at, target) => b.set([0xfc, 0xdc, target & 0xff, target >>> 8 & 0xff, target >>> 16 & 0xff, target >>> 24, 0xf0, 0xf4], at);
const throws = (f, cls = Error) => { try { f(); return false; } catch (e) { return e instanceof cls; } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
// the first place of the bytes (null: any) within 1 KiB from an offset, or -1
const bytesFrom = (b, from, ...want) => { for (let p = from; p < from + 0x400; p++) if (want.every((x, k) => x === null || b[p + k] === x)) return p; return -1; };
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
// whether a 7-byte call to `to` is at `at` (disassembly notation) of a run-time image
const is7call = (img, at, to) => { const c = callAt(img, at - 0x50000000); return c?.len === 7 && 0x50000000 + c.to === to; };
const hx = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' ? '0x' + x.toString(16) : x));
// The byte searches of the rules (src/fw/facts.mjs findBytes) while f runs: [{img, pat, at}], each search once
const searchesOf = (f) => {
  const seen = new Map();
  onSearch((img, pat, at) => {
    if (!seen.has(img)) seen.set(img, new Map());
    seen.get(img).set([...pat].join(), { img, pat: [...pat], at: [...at] });
  });
  try { f(); } finally { onSearch(null); }
  return [...seen.values()].flatMap((m) => [...m.values()]);
};
// the searches' answers again by a plain loop, without the choice of a byte: every offset of the image, compared from
// the pattern's first byte on. Returns the searches whose answer differs
const searchesOff = (list) => {
  const off = [];
  for (const img of new Set(list.map((s) => s.img))) {
    const mine = list.filter((s) => s.img === img), first = Array.from({ length: 256 }, () => []), want = new Map(mine.map((s) => [s, []]));
    for (const s of mine) first[s.pat[0]].push(s);
    for (let o = 0; o < img.length; o++) {
      const c = first[img[o]];
      for (let i = 0; i < c.length; i++) {
        const pat = c[i].pat;
        let k = 1;
        while (k < pat.length && o + k < img.length && (pat[k] === null || img[o + k] === pat[k])) k++;
        if (k === pat.length) want.get(c[i]).push(o);
      }
    }
    off.push(...mine.filter((s) => !same(s.at, want.get(s))));
  }
  return off;
};
// Values found without the rules of src/fw/facts.mjs, which the rules must give back. bin/port.mjs writes FACTS and
// the loader's PORTS entries with these same rules, so comparing a rule with them only shows the tables are current.
// The boards: E144's core byte, library and preload as src/fw/models.mjs gave them by hand before its port (D: the
// getter 0x5000276d, the library copy 0x5000027d..0x5000028e, the reset head's copies 0x500000f7..0x50000117 and
// 0x5000018b..0x500001c5); the tier A-C bodies' as the step-1 board survey read them (X: its own head walk and getter
// scan, the getter's address given where it named one).
const lib = (image) => ({ base: 0x47000000, size: 0x2000, image });
const BOARD_FOUND = {
  E144: { core_byte: 0x8FF00198, library: lib([0x1681FE0, 0x1800, 0x800]), preload: [[0xE000, 0x984, 0x619E1FE0], [0x2367E0, 0x30BF4, 0x61E32AC0], [0x26E7E0, 0x48C4, 0x61E6AAC0], [0x2767E0, 4, 0x61E72AC0], [0x27A7E0, 0x2D2C, 0x61E76AC0]] },
  E139: { core_byte: 0x8FF0019C, library: lib([0x1627FE0, 0x1800, 0x800]), preload: [[0xE000, 0xD08, 0x61A21FE0], [0x2317E0, 0x331A0, 0x61E72AC0], [0x2697E0, 0x48C4, 0x61EAAAC0], [0x2717E0, 4, 0x61EB2AC0], [0x2757E0, 0x2D2C, 0x61EB6AC0]] },   // getter 0x50002794
  E134: { core_byte: 0x8FF001A0, library: lib([0x167F7E0, 0x1800, 0x800]), preload: [[0xE000, 0xD3C, 0x61C21FE0], [0x24A7E0, 0x324B8, 0x620AB540], [0x2827E0, 0x48C4, 0x620E3540], [0x28A7E0, 4, 0x620EB540], [0x28E7E0, 0x2D2C, 0x620EF540]] },   // getter 0x500021a5
  E137: { core_byte: 0x8FF0019C, library: lib([0x1461FE0, 0x1800, 0x800]), preload: [[0xE000, 0x84C, 0x61A01FE0], [0x22EFE0, 0x32D10, 0x61E8B540], [0x266FE0, 0x48C4, 0x61EC3540], [0x26EFE0, 4, 0x61ECB540], [0x272FE0, 0x2D2C, 0x61ECF540]] },   // getter 0x5000221a
  E142: { core_byte: 0x8FF00198, library: lib([0x141C9E0, 0x1800, 0x800]), preload: [[0xE000, 0x8C8, 0x61B20FE0], [0x2107E0, 0x2E350, 0x61F98540], [0x2507E0, 0x48C4, 0x61FD8540], [0x2587E0, 4, 0x61FE0540], [0x25C7E0, 4, 0x61FE4540]] },   // getter 0x500026d7
  E140: { core_byte: 0x8FF00198, library: lib([0x141C9E0, 0x1800, 0x800]), preload: [[0xE000, 0x8A4, 0x61B20FE0], [0x21F7E0, 0x2D60C, 0x61F98540], [0x25F7E0, 0x48C4, 0x61FD8540], [0x2677E0, 4, 0x61FE0540], [0x26B7E0, 4, 0x61FE4540]] },   // getter 0x500026d7
  E125: { core_byte: 0x8FF00198, library: lib([0x144EFE0, 0x1800, 0x800]), preload: [[0xE000, 0xC70, 0x61B01FE0], [0x244FE0, 0x3569C, 0x61F8B540], [0x27CFE0, 0x4B50, 0x61FC3540], [0x284FE0, 4, 0x61FCB540], [0x288FE0, 0x2D2C, 0x61FCF540]] },   // getter 0x500021d5
  E145: { core_byte: 0x8FF00198, library: lib([0x136B9E0, 0x1800, 0x800]), preload: [[0xE000, 0xC80, 0x615A1FE0], [0x2237E0, 0x287E4, 0x61A2B540], [0x2537E0, 0x48C4, 0x61A5B540], [0x25B7E0, 4, 0x61A63540], [0x25F7E0, 4, 0x61A67540]] },   // getter 0x50002662
  E133: { core_byte: 0x8FF00198, library: lib([0x13BC9E0, 0x1800, 0x800]), preload: [[0xE000, 0x5EC, 0x61F00FE0], [0x21F7E0, 0x2EF18, 0x6238A540], [0x25F7E0, 0x4B50, 0x623BA540], [0x2677E0, 4, 0x623C2540], [0x26B7E0, 4, 0x623C6540]] },   // getter 0x5000234a
  E130: { core_byte: 0x8FF00198, library: lib([0x133C9E0, 0x1800, 0x800]), preload: [[0xE000, 0x608, 0x61F00FE0], [0x2317E0, 0x2D754, 0x6238A540], [0x2717E0, 0x4B50, 0x623BA540], [0x2797E0, 4, 0x623C2540], [0x27D7E0, 4, 0x623C6540]] },   // getter 0x500022d0
  E129: { core_byte: 0x8FF00198, library: lib([0x133C9E0, 0x1800, 0x800]), preload: [[0xE000, 0x6CC, 0x61F00FE0], [0x2147E0, 0x286AC, 0x6238A540], [0x2447E0, 0x4B50, 0x623BA540], [0x24C7E0, 4, 0x623C2540], [0x2507E0, 4, 0x623C6540]] },   // getter 0x500022cb
  E132: { core_byte: 0x8FF00198, library: lib([0x133C9E0, 0x1800, 0x800]), preload: [[0xE000, 0x6CC, 0x61F00FE0], [0x2147E0, 0x29FDC, 0x6238A540], [0x2447E0, 0x4B50, 0x623BA540], [0x24C7E0, 4, 0x623C2540], [0x2507E0, 4, 0x623C6540]] },
  E118: { core_byte: 0x8FF00188, library: lib([0x111D7E0, 0x1000, 0x1000]), preload: [[0xE000, 0x660, 0x61150FE0], [0x1B6FE0, 0x1DAAC, 0x615DC540], [0x1EAFE0, 0x436C, 0x61610540], [0x1F2FE0, 4, 0x61618540]] },
  E122: { core_byte: 0x8FF00188, library: lib([0x113C9E0, 0x1800, 0x800]), preload: [[0xE000, 0x648, 0x61170FE0], [0x1C97E0, 0x20A20, 0x615FC540], [0x1FD7E0, 0x436C, 0x61630540], [0x2057E0, 4, 0x61638540]] },
  E120: { core_byte: 0x8FF00188, library: lib([0x111D7E0, 0x1000, 0x1000]), preload: [[0xE000, 0x638, 0x61150FE0], [0x1AEFE0, 0x1F4CC, 0x615DC540], [0x1E2FE0, 0x436C, 0x61610540], [0x1EAFE0, 4, 0x61618540]] },
};
// The resource loaders, {font: [slot, limit], images: [record 0, last record], string: [slot, limit]} (null: not
// found that way). E143's (D): font 0x501a8f1c, limit at 0x501a8f35; the image records 0x501a8fe2, 0x501a8fec; string
// 0x501a917e, limit at 0x501a9197. E146's, E147's and E144's addresses as the cross-build map placed them before the
// loader rule existed (src/fw/ports.mjs as the survey left it; E146's all E143's), their limits as src/fw/models.mjs gave them by
// hand (D: the cmp at E146 0x501adcfa/0x501adf5c, E147 0x501b5cee/0x501b5f50, E144 0x5015775c/0x501579be). The tier
// A-C bodies' as the step-1 resource survey read them (D: its own slot scan from the index read at the address given;
// E118/E120's last record and E122's font and image records it did not find). E148's as read in its loader (D: the
// font's slot 0x50158027 and limit 0x50158040, the image records 0x501580ed and 0x501580f7, the string's slot
// 0x50158289 and limit 0x501582a2).
const E143_LOADER = { font: [0xA4F63680, 0xC7C00], images: [0xA403D000, 0xA45FD000], string: [0xA502B680, 0x5FC00] };
const LOADER_FOUND = {
  E143: E143_LOADER, E146: E143_LOADER,
  E147: { font: [0xA505D600, 0xC7C00], images: [0xA403D000, 0xA46DD000], string: [0xA5125600, 0x5FC00] },
  E144: { font: [0xA3FDF540, 0x9FC00], images: [0xA3091000, 0xA3791000], string: [0xA407F540, 0x5FC00] },
  E148: { font: [0xA3FDF540, 0x9FC00], images: [0xA3091000, 0xA3791000], string: [0xA407F540, 0x5FC00] },
  E139: { font: [0xA3F63540, 0xC7C00], images: [0xA303D000, 0xA373D000], string: [0xA402B540, null] },       // 0x501589df
  E134: { font: [0xA402F540, 0xC7C00], images: [0xA3109000, 0xA3809000], string: [0xA40F7540, 0x5FC00] },    // 0x501511cd
  E137: { font: [0xA3FDF540, 0x9FC00], images: [0xA3091000, 0xA3801000], string: [0xA407F540, 0x5FC00] },    // 0x50145bf9
  E142: { font: [0xA3FB7540, 0xC7C00], images: [0xA3091000, 0xA3611000], string: [0xA407F540, 0x5FC00] },    // 0x5013ab69
  E140: { font: [0xA3FB7540, 0xC7C00], images: [0xA3091000, 0xA3611000], string: [0xA407F540, 0x5FC00] },    // 0x5013abe6
  E125: { font: [0xA3BB7540, 0xC7C00], images: [0xA2C91000, 0xA3691000], string: [0xA3C7F540, 0x5FC00] },    // 0x501571f1
  E145: { font: [0xA3EB7540, 0x1C7C00], images: [0xA3091000, 0xA3491000], string: [0xA407F540, 0x5FC00] },   // 0x50150b1d
  E129: { font: [0xA3FB7540, 0xC7C00], images: [0xA3091000, 0xA3991000], string: [0xA407F540, 0x5FC00] },    // 0x5013f12b
  E130: { font: [0xA3FB7540, 0xC7C00], images: [0xA3091000, 0xA3611000], string: [0xA407F540, 0x5FC00] },    // 0x50145c26
  E132: { font: [0xA3EB7540, 0x1C7C00], images: [0xA3091000, 0xA3991000], string: [0xA407F540, 0x5FC00] },   // 0x5013f193
  E133: { font: [0xA3FB7540, 0xC7C00], images: [0xA3091000, 0xA3611000], string: [0xA407F540, 0x5FC00] },    // 0x5013f9d6
  E118: { font: [0xA3122C00, 0x7FC00], images: [0xA24E2C00, null], string: [0xA31A2C00, 0x3FC00] },          // 0x50280327
  E120: { font: [0xA3122C00, 0x7FC00], images: [0xA24E2C00, null], string: [0xA31A2C00, 0x3FC00] },          // 0x502768cd
  E122: { font: [null, null], images: [null, null], string: [0xA2CE3C00, null] },                            // 0x5029770a
};
// The kernel's CPUs, the SCPU's backup requests, the display's change task and the timer start's reload,
// [kernel.cpus, scpu.backup, display.change_task, timer.reload_less_one]: the kernel-entry stubs (24 00 02 fc d0 imm32
// f2 f0) counted over each expanded image, whether it holds "ScpuBkupW" and "[CHG] CHG MAIN S" (X, a byte scan and a
// string count; the stubs' runs D on E143 0x5001184c, E144 and E148 0x50011676), and whether the timer start takes one
// off the period after its errlog 0x19000401 (D on E143 0x500644bb, E139 0x50058c47, E144 0x50055f4d and E148
// 0x50056835, X elsewhere by a byte scan; null: the E118 family has no such errlog). E143's change task is
// DISPLAY_CHANGE, static task 143 (D); E144 has none, its DISPLAY task logs the changes (D 0x501711a4); nor has E125,
// whose static tasks hold none of its priority and stack (D)
const TRAITS_FOUND = {
  E143: [4, true, true, false], E146: [4, true, true, true], E147: [4, true, true, true], E144: [3, false, false, true],
  E139: [3, true, false, false], E134: [3, true, false, false], E137: [3, false, false, false], E142: [3, false, false, false],
  E140: [3, false, false, false], E125: [3, false, false, false], E145: [3, false, false, true], E133: [3, false, false, false],
  E130: [3, false, false, false], E129: [3, false, false, false], E132: [3, false, false, false],
  E118: [3, false, false, null], E122: [3, false, false, null], E120: [3, false, false, null], E148: [3, false, false, true],
};
// The dial-table select where it is not the map's pairing of E143's dial init 0x5014b7c7, and board 0's id table
// where it was found without the rule: E143's (D: 0x5014b7d2 indexes 0x60223e3c, whose first word it is), E144's and
// E147's as src/fw/models.mjs overrides of E143's 0x60223dbc gave them by hand before the rule (E144: D, 0x5010f0e2
// indexes 0x601ca2e4 by the board, whose first word it is, 3 slot ids 0x2032103, 0x2031903, 0x2031902 follow, the map
// alone placed 0x601ca2d0; E147: X, the dial init stores it), E139's (D: the select 0x5010f9a1, its encoder init,
// indexes 0x601cbf10, whose first word it is; its 4 slot ids 0x2032105, 0x2031902, 0x2031903, 0x2032104 follow at
// 0x601cbee4), and E134's and E125's, read by dialStore (E134: D, its hand dial before the rule, the first word of the
// board table 0x601bcbac; E125: D, the word table 0x61f8c914's first, for board 0's pair index 0 at 0x601c521a)
const DIAL_FOUND = {
  E143: { table0: 0x60223DBC }, E144: { table0: 0x601CA2A8 }, E147: { table0: 0x602405D8 },
  E139: { select: 0x5010F9A1, table0: 0x601CBEE4 },
  E134: { table0: 0x601BCB8C }, E125: { table0: 0x601C523C },
};
// The dial lookup and board 0's dial rows (src/fw/facts.mjs dialRows; docs/hle-gaps/4.7.md 4.7.42): [lookup, [[code,
// channel] per row]], D from each image (E143's lookup 0x5014bb88 is the one H-DIALSTEP's writer 0x5014bae6 calls;
// E134's 0x50109139 the one its 0x50109097 calls). E134's rows hold the vertical dials 0x02031907 / 0x02031908; E148's
// put the sub dial at index 0 on channel 1, so a slot is the index, not the channel. E118, E122 and E120: rows of 36
// bytes, E118's and E120's at a fixed table (4.7.57)
const DIAL_ROWS_FOUND = {
  E143: [0x5014BB88, [[0x02032104, 0], [0x02032105, 1], [0x02031902, 2], [0x02031903, 3]]],
  E146: [0x5014F8E9, [[0x02032104, 0], [0x02032105, 1], [0x02031902, 2], [0x02031903, 3]]],
  E147: [0x50156C42, [[0x02031902, 0], [0x02031903, 1]]],
  E144: [0x5010F474, [[0x02032103, 0], [0x02031903, 1], [0x02031902, 2]]],
  E148: [0x5010FBB0, [[0x02031903, 1], [0x02031902, 2]]],
  E139: [0x5010FEC2, [[0x02032105, 0], [0x02031902, 1], [0x02031903, 2], [0x02032104, 3]]],
  E134: [0x50109139, [[0x02031903, 0], [0x02031902, 1], [0x02031908, 2], [0x02031907, 3]]],
  E137: [0x500FEE1F, [[0x02032103, 0], [0x02031903, 1], [0x02031902, 2]]],
  E142: [0x500F64EB, [[0x02031902, 0], [0x02031903, 1]]],
  E140: [0x500F652B, [[0x02031902, 0], [0x02031903, 1]]],
  E125: [0x500FF568, [[0x02032105, 0], [0x02032104, 1], [0x02031902, 2], [0x02031903, 3]]],
  E145: [0x50108996, [[0x02031902, 0]]],
  E133: [0x500F3E91, [[0x02031902, 0]]],
  E130: [0x500FAE1E, [[0x02031902, 0], [0x02031903, 1]]],
  E129: [0x500F5645, [[0x02031902, 0]]],
  E132: [0x500F55E8, [[0x02031902, 0]]],
  E118: [0x50166503, [[0x02032104, 0], [0x02032105, 1], [0x02031902, 2], [0x02031903, 3], [0x02032103, 0]]],
  E122: [0x50177987, [[0x02031903, 0], [0x02031902, 1]]],
  E120: [0x5015DD8E, [[0x02031903, 0], [0x02031902, 1]]],
};
// The counter writer's slots (dialCounters: [writer, base, stride, up, down]) and the return of the dial step's post
// (dialPost), D from each image (docs/hle-gaps/4.7.md 4.7.57): 28-byte slots with the words at +20 and +22 on E125,
// E118, E122 and E120, E143's 16 bytes, +8 and +10 on the others. The writer and the base are the map's places too
const DIAL_SLOTS_FOUND = {
  E143: [0x5014BAE6, 0xA32DAAB4, 16, 8, 10, 0x5014BC0C], E146: [0x5014F85C, 0xA32DAAB4, 16, 8, 10, 0x5014F96D],
  E147: [0x50156BB5, 0xA32D9C4C, 16, 8, 10, 0x50156CC6], E144: [0x5010F3E7, 0xA26914F8, 16, 8, 10, 0x5010F4F8],
  E148: [0x5010FB23, 0xA26DE7D0, 16, 8, 10, 0x5010FC34], E139: [0x5010FE20, 0xA26D2F98, 16, 8, 10, 0x5010FF63],
  E134: [0x50109097, 0xA28B9ECC, 16, 8, 10, 0x501091BD], E137: [0x500FED7D, 0xA2652C68, 16, 8, 10, 0x500FEEA3],
  E142: [0x500F6449, 0xA272BA40, 16, 8, 10, 0x500F6569], E140: [0x500F6489, 0xA272BA94, 16, 8, 10, 0x500F65A9],
  E125: [0x500FF2B1, 0xA2764310, 28, 20, 22, 0x500FF399], E145: [0x50108909, 0xA21C2714, 16, 8, 10, 0x50108A1A],
  E133: [0x500F3DEF, 0xA2AE7158, 16, 8, 10, 0x500F3F08], E130: [0x500FAD7C, 0xA2B3D588, 16, 8, 10, 0x500FAE9B],
  E129: [0x500F55A3, 0xA2B21C48, 16, 8, 10, 0x500F56C2], E132: [0x500F5546, 0xA2B21C48, 16, 8, 10, 0x500F5665],
  E118: [0x501660FF, 0xA1C184A8, 28, 20, 22, 0x50166294], E122: [0x50177583, 0xA1C57F3C, 28, 20, 22, 0x50177718],
  E120: [0x5015D98A, 0xA1C17B80, 28, 20, 22, 0x5015DB1F],
};
// The dial encoder's init (encoderInit; docs/model-survey.md findings 182 and 194): [driver init, encoder init, IRQ, slots, whether
// the init is the dial init, and in the form of two parts the positions, the fixed table and a row's size], D from each image's disassembly, the driver inits by a scan of their bytes and
// the encoder init by its call (X); or what the refusal says of a body of another form. The slots and the table are
// the counter writer's and the dial select's (DIAL_SLOTS_FOUND, dial.table_ptr)
const ENCODER_FOUND = {
  E143: [0x50059EC1, 0x5014B7FD, 318, 4, false], E146: [0x5005B943, 0x5014F573, 318, 4, false], E147: [0x50056B2D, 0x501568CC, 318, 2, false],
  E144: [0x501126CA, 0x5010F10D, 165, 3, false], E148: [0x50112F57, 0x5010F849, 165, 2, false], E137: [0x5010205C, 0x500FEA7F, 165, 3, false],
  E142: [0x500F96B4, 0x500F614B, 165, 2, false], E140: [0x500F96E8, 0x500F618B, 165, 2, false], E145: [0x5010BCDD, 0x50108627, 165, 1, false],
  E133: [0x500F6FC1, 0x500F3B11, 165, 1, true], E130: [0x500FDF17, 0x500FAA9E, 165, 2, true], E129: [0x500F894C, 0x500F52BD, 165, 1, true],
  E132: [0x500F8908, 0x500F5260, 165, 1, true],
  E134: 'has no encoder driver init', E139: '0x50113bcb at 0x5010f9c5 is of another form',
  E125: [0x5010326D, 0x500FEC8D, 165, 4, true, 0x500FEE2D, null, 8], E118: [0x5016B9F7, 0x5016558B, 116, 5, true, 0x5016584A, 0x601B1E58, 36],
  E122: [0x5017C1C5, 0x50176F46, 116, 2, true, 0x5017710B, null, 36], E120: [0x50161F9D, 0x5015D3A6, 116, 2, true, 0x5015D518, 0x601A8810, 36],
};
// The display task init (display.task_init; src/fw/facts.mjs displayTaskInit): E143's (D: its boot calls it at
// 0x50024a6c), E144's and E134's as src/fw/models.mjs gave them by hand before the rule (D: E144 called at 0x50024ef2;
// E134 after the ret at 0x5020eab2, called at 0x5002248c), and E145's (D: its one call 0x50022054, its trace call
// first, then E143's opening `clr d0` at 0x501eb18c)
const TASK_INIT_FOUND = { E143: 0x501C2F13, E144: 0x50021444, E134: 0x5020EAB5, E145: 0x501EB17F };
// The face plane's colour setter (display.face_colour; src/fw/facts.mjs faceColourSet), where it is traced: E137's
// as its port placed it and E145's (D: 0x50023161 and 0x5016dc26, each `mov d1,d2; mov a0,a2; call`, then the trace)
const FACE_COLOUR_FOUND = { E137: 0x50023161, E145: 0x5016DC26 };
// The DISPLAY queue's static id as src/lab/play.mjs gave it by hand before the rule (E143, E146, E147: X, the run-time
// word; E144: D, the queue name table)
const DISPLAY_QUEUE_FOUND = { E143: 0x88, E146: 0x89, E147: 0x89, E144: 0x8C };
// The asynchronous DISPLAY sends (dispq.sends) the lab knew before the rule: E144's knob dispq_send_returns, as
// src/fw/models.mjs gave it (D), and E139's, carried from it (src/fw/ports.mjs KNOBS before the rule, X)
const DISPQ_FOUND = { E144: [0x50172492], E139: [0x5017388D] };
// The DISPLAY task loop (dispq.loop; src/fw/facts.mjs displayLoop): E143's as the lab gives it (src/lab/display.mjs
// DISPLAY_LOOP, its task 54, D), E144's as its hand override gave it before the rule (task 59, D), and E145's, which no
// port placed before the rule (task 58: its entry after a `ret [],4`, the trace call first, the receive at 0x501eb289,
// D)
const LOOP_FOUND = { E143: 0x501C3035, E144: 0x50170FFF, E145: 0x501EB256 };
// The DISPLAY task's receive (dispq.receive; src/fw/facts.mjs displayReceive), its call and its return: E143's
// (src/lab/disptask.mjs, D) and the E118 family's, where no map placed E143's (D: the OlyQeRd call after the entry's
// start-up); elsewhere the port's places of E143's two are the rule's (X)
const RECEIVE_FOUND = { E143: [0x501C308B, 0x501C3092], E118: [0x502CF5B8, 0x502CF5BF], E122: [0x502F512F, 0x502F5136], E120: [0x502C2BCB, 0x502C2BD2] };
// The API target table's module queues (src/fw/facts.mjs apiTargets, fact api): the table, its count and the five
// queues the port's queue-id words read as another queue's on the E118 family, each as its name in the object-name
// table ({char name[24], u16 id} records) gives it (X: E143 and the family; docs/model-survey.md finding 99); E120 has
// no C3D target (42 targets). On E143 all 19 of src/lab/camapp.mjs MODULE_QUEUES' target-table queues, the values
// the lab uses there in place of the rule's
const API_FOUND = {
  E143: { table: 0x606214A0, count: 44, queues: { XTC_APP_EXEC: 0x76, PLAY_EXEC: 0x3F, TFT_EXEC: 0x64, TAKE_EXEC: 0x5A, REC_EXEC_MAIN: 0x47, FILECLBK_UEXEC: 0x1F, ADJ_SLF_EXEC: 0x03, BC_EXEC: 0x09, UI_OUT_EXEC: 0x71, LENS_EXEC: 0x2E, ADJ_EXEC: 0x01, TAKE_FUNC: 0x5E, ZOOM_EXEC: 0x7D, FCS_EXEC: 0x1B, PWR_EXEC: 0x7C, AUD_EXEC: 0x08, LENS_COMMAND: 0x31, MOVE_MAIN: 0xAE, C3D: 0x98 } },
  E122: { table: 0x603F957C, count: 43, queues: { XTC_APP_EXEC: 0x80, TFT_EXEC: 0x6E, LENS_COMMAND: 0x34, FCS_EXEC: 0x1E, PWR_EXEC: 0x86, C3D: 0xA2 } },
  E118: { table: 0x603C5558, count: 43, queues: { XTC_APP_EXEC: 0x80, TFT_EXEC: 0x6E, LENS_COMMAND: 0x34, FCS_EXEC: 0x1E, PWR_EXEC: 0x86, C3D: 0xA2 } },
  E120: { table: 0x603A985C, count: 42, queues: { XTC_APP_EXEC: 0x80, TFT_EXEC: 0x6E, LENS_COMMAND: 0x34, FCS_EXEC: 0x1E, PWR_EXEC: 0x86, C3D: null } },
};
// The module queues of the API target table that E143's has no counterpart of (src/fw/facts.mjs moreModuleQueues), each
// the id the queues' run of the object-name table gives its name, and the logger's started flag (loggerFlag), D: the
// tests and the store of each; none on the 15 other bodies (X)
const MORE_QUEUES_FOUND = { E129: [[0xDF, 'LOGGER_MAIN']], E132: [[0xE6, 'CATEGORY_MAIN'], [0xDF, 'LOGGER_MAIN']],
  E134: [[0xD5, 'LOGGER_MAIN']], E145: [[0xE3, 'CATEGORY_MAIN'], [0xDD, 'LOGGER_MAIN']] };
const LOGGER_FLAG_FOUND = { E129: 0xA2B7B1F4, E132: 0xA2B7B770, E134: 0xA293E3EC, E145: 0xA2226004 };
// whether the object-name table has a record {name[24], u16 id}
function objectRecord(img, name, id) {
  const want = [...new TextEncoder().encode(name.padEnd(24, '\0')), id & 0xFF, id >> 8];
  for (let o = img.indexOf(want[0]); o >= 0; o = img.indexOf(want[0], o + 1)) if (want.every((x, k) => img[o + k] === x)) return true;
  return false;
}
// The controls on E134's image: its table with target 43 at API_DUMMY names no queue; without the flag's one store the
// rule refuses
function loggerControl(img, api, base) {
  const x = Uint8Array.from(img), word = api.table + 4 * 43 - base;
  x.set(x.subarray(api.table + 4 - base, api.table + 8 - base), word);
  if (moreModuleQueues(x, api, base).length) return false;
  x[0x14ed75e] = 0;                                                    // `mov 1,d0` at 0x514ed75d -> `mov 0,d0`
  try { loggerFlag(x, base); return false; } catch (e) { return /loggerFlag: 0 stores of 1 to 0xa293e3ec/.test(e.message); }
}
// TAKE's CPU 0 queues by name in the body's queue run (src/fw/facts.mjs queueIds at the place of E143's 0x51a220b2;
// src/lab/take.mjs bind_queues; docs/hle-gaps/4.1.md 4.1.34): from TAKE_FUNC on one id higher on E146 and E147 (X)
const QUEUE_RUN_E143 = 0x51A220B2;
const QUEUE_IDS_FOUND = {
  E143: { BC_EXEC: 0x09, EXP_MOVIE: 0x17, TAKE_EXEC: 0x5A, TAKE_EXPOSE: 0x5B, TAKE_FCS_POST: 0x5C, TAKE_FOCUS: 0x5D, TAKE_FUNC: 0x5E, TAKE_POST: 0x63, TAKE_IMDFUNC: 0xA8 },
  E146: { BC_EXEC: 0x09, EXP_MOVIE: 0x17, TAKE_EXEC: 0x5B, TAKE_EXPOSE: 0x5C, TAKE_FCS_POST: 0x5D, TAKE_FOCUS: 0x5E, TAKE_FUNC: 0x5F, TAKE_POST: 0x64, TAKE_IMDFUNC: 0xA8 },
  E147: { BC_EXEC: 0x09, EXP_MOVIE: 0x17, TAKE_EXEC: 0x5B, TAKE_EXPOSE: 0x5C, TAKE_FCS_POST: 0x5D, TAKE_FOCUS: 0x5E, TAKE_FUNC: 0x5F, TAKE_POST: 0x64, TAKE_IMDFUNC: 0xA8 },
};
// S-MODACK's PC_PD_CMD_EXEC by its name in the object-name table (api.pc_pd, src/fw/facts.mjs objectNameId): the
// queue on the seven bodies that hold the name, the same the port's place of E143's id word read; none on E137 and
// E125, where that place read REC_EXEC_PROGRESS and FMEMEXEC, nor on the ten others (X; docs/model-survey.md 130)
const PC_PD_FOUND = { E143: 0xCF, E146: 0xCF, E147: 0xCF, E144: 0xD6, E148: 0xD6, E139: 0xD6, E134: 0xDC, E137: null,
  E125: null, E142: null, E140: null, E145: null, E133: null, E130: null, E129: null, E132: null, E118: null, E122: null,
  E120: null };
// The GUI's OSD order table: GPISetOsdOrder's mapper's six {code, plane, plane, plane} records (E143 0x60df8352, E122
// 0x60978f77; D), the order codes src/dev/vsccompose2.mjs ORDER_CODES draws (test/test_vsc3.mjs pins them to these
// records). Every body's image holds the 24 bytes exactly once (X: the 19; docs/model-survey.md finding 96)
const ORDER_TABLE = [[0, 2, 1, 0], [1, 1, 2, 0], [2, 2, 0, 1], [3, 0, 2, 1], [4, 1, 0, 2], [5, 0, 1, 2]];
// The DISPLAY task's start-up calls (dispq.start; src/fw/facts.mjs displayStart): E143's as the lab gives it
// (src/lab/display.mjs S-DISPSTART, the call of 0x500239c9, D), E125's (its trace, then the TFT open 0x50229c1a, D) and
// E137's (its trace, then 0x50020d81, D)
const START_FOUND = { E143: DISPLAY_START_E143, E125: [0x50228B02, 0x50228B15], E137: [0x5015E8F1, 0x5015E908] };
// The UI_IN task (ui_in.task; src/fw/facts.mjs uiInTask): E143's as the lab gives it (src/lab/play.mjs UI_IN, its task
// 0x54, D) and E125's, which no port placed before the rule (task 0x5e: a 16 ms poll first, the flag word's load
// 0x32 bytes in, D)
const UI_IN_FOUND = { E143: 0x5014B736, E125: 0x500FEBDE };
// UI_IN's forward sites (ui_in.forward; src/fw/facts.mjs uiInForward): E143's forward as the lab gives it
// (src/lab/play.mjs UI_IN_FWD, D) and E122's three inline tests of the sink in its post (D)
const UI_IN_FWD_FOUND = { E143: [{ at: 0x5014C3EB, reg: 'd0' }],
  E122: [{ at: 0x5017919F, reg: 'd2' }, { at: 0x50179230, reg: 'a2' }, { at: 0x501792BA, reg: 'a2' }] };
// The DISPLAY loop's replies (dispq.replies; src/fw/facts.mjs displayReplies): E143's as the lab gives them
// (src/lab/play.mjs DISPQ_REPLY_RETURNS, D) and E122's in its loop (D)
const REPLIES_FOUND = { E143: [0x501C4913, 0x501C4974], E122: [0x502F5AC7, 0x502F5B26] };
// The modules' constructor tables (ctors; src/fw/facts.mjs ctorTables): E143's and E122's as their runners' blocks
// give them (D: E143 0x501e60ae.., 0x501e6124; E122 0x5004ca97..0x5004cad6)
const CTORS_FOUND = { E143: CTORS_E143, E122: [[0x6069B240, 11], [0x60A4FDD0, 39], [0x60FDC1A0, 63], [0x610F1E1C, 14]] };
// The touch task's start in the boot (touch_start; src/fw/facts.mjs touchStart): E143's as the lab gives it
// (src/lab/play.mjs TOUCH_INIT and TOUCH_TASK_ID, the boot's call at 0x50024ca6, D), and E134's and E125's, where the
// maps placed the init at another start's (D)
const TOUCH_START_FOUND = {
  E143: { init: 0x501E3DCA, id_word: 0x60042DCC }, E134: { init: 0x50217D43, id_word: 0x6004145E },
  E125: { init: 0x5022D065, id_word: 0x60040CAA },
};
// the TG bodies' pressure sensor (pressure; src/fw/facts.mjs pressureSensor), as read in the disassembly (D): the three
// bodies with the module's start, none on another (E134, E139 and the E143 and E144 families name the queue alone)
const PRESSURE_FOUND = {
  E145: { init: 0x5004B8BA, task: 0x5004B9E5, start: 0x5004EABE, get: 0x5004EA50, queue: 0x60041790, record: 0x61ABF8A4, interval: 0x61ABF9F4 },
  E129: { init: 0x5004BBCC, task: 0x5004BCDF, start: 0x5004DC73, get: 0x5004DC0E, queue: 0x60421474, record: 0x6242C9B8, interval: 0x6242CA1C },
  E132: { init: 0x5004BBA8, task: 0x5004BCBB, start: 0x5004DC4F, get: 0x5004DBEA, queue: 0x60421524, record: 0x6242C9AC, interval: 0x6242CA10 },
};
// The compass's data-ready pin and module init (board.compass_int, compass; src/fw/facts.mjs compassPin; docs/model-
// survey.md finding 195), read by hand (D): E145's init 0x500477e3 sets pin 103's mode at 0x5004785f and registers
// {1, 0, 0x5004851e}, which starts COMPASS_MAIN by its id word; E129's 0x5004720e registers {0, 0, 0x50047daa}. The
// pin's record is 0x60026ac8 (E145) and one of the same words on the TG-5s. matrix: the correction table the library's
// call gets (E145 0x50047e3e, E129 0x50047747), and turn, the axes and signs of E145's task (0x50047d04; finding 202)
const COMPASS_INT = { pin: 103, word: 0x9B8010AC, status: 0x9B801E5C, enable: 0x9B801F38, bits: [0x40, 0x80], irq: 44, shared: true };
const COMPASS_FOUND = {
  E145: { gio_slots: 0x500021F1, init: 0x500477E3, callback: 0x5004851E, id_word: 0x600412C4, ready: 0, matrix: 0x600CFAAC, turn: 0x615A2764 },
  E129: { gio_slots: 0x50001D1C, init: 0x5004720E, callback: 0x50047DAA, id_word: 0x60420FC2, ready: 1, matrix: 0x604A3C4F, acc_init: 0x5004176F },
  E132: { gio_slots: 0x50001D1C, init: 0x500471EA, callback: 0x50047D86, id_word: 0x6042106A, ready: 1, matrix: 0x604A7B1F, acc_init: 0x5004174B },
};
// UI_OUT's init and static task (ui_out_start; src/fw/facts.mjs uiOutStart): E143's and E134's as src/fw/models.mjs gave
// them by hand before the rule (D), E146's and E147's as read (D: the same start in the boot; docs/hle-gaps/4.5.md 4.5.6)
const UI_OUT_FOUND = {
  E143: UI_OUT_START_E143, E134: { init: 0x5010CB57, task: 0x5010CBDA },
  E146: { init: 0x5015324A, task: 0x501532CD }, E147: { init: 0x5015A6C7, task: 0x5015A74A },
};
// the AF module's state getter with E143's opening (src/lab/camapp.mjs af_getter, S-AFLOCK and S-AFRESULT's AF state),
// at the port's place; E134's place holds another form, which is refused
const AF_GETTER = 0x509B06F6, AF_GETTER_FOUND = { E143: true, E146: true, E147: true, E134: false };
// The power manager's start and the power-off (power.off; src/fw/facts.mjs powerOff): E143's as src/fw/models.mjs gave
// them by hand before the rule (POWER_OFF_E143, D; the task by its static id word now, not its entry), E146's and
// E147's as read by hand (D, 2026-10-29: E146 the starter's call 0x500241a1 and id word 0x60042d62, the sequence's
// expander commands 0x50057a66 / 0x50055c5b with their waits 0x50058715 / 0x50056b76, the 0x85 sender 0x5005e87f's
// poll 0x5005e931, the last write 0x5004fa52 at 0x500459ee, the RAM log's write 0x5190a062, shutDown 0x50b08199
// loading 0x10102 at +0x10; E147 the starter's 0x50024120 with 0x60042ce2, the sequence 0x50045807 calling no
// expander, the sender 0x500599f7's poll 0x50059aa9, the last write 0x5004f78f at 0x50045923, the RAM log's write
// 0x519123a8; start_shutdown, the entry of the function loading startShutDown's trace, read by the rule 2026-11-24:
// E146 0x50b01313, E147 0x50b0bba1, X), and none on the bodies whose firmware holds no start of PWR_MAIN (X)
const POWER_SEQ_FOUND = {
  E143: POWER_OFF_E143,
  E146: {
    pwr: { init: 0x50045ABD, id_word: 0x60042D62 },
    shutdown: { object: 0x50B07B86, slot: 2, entry: 0x50B08199, mode: 1, reason: 1 },
    flash_save: 0x50B017E1, start_shutdown: 0x50B01313, log: { nand: [0x4E820000, 0x200000], ret: 0x5190A069 }, end: 0x500459F5,
    ioexp: { body: { post: 0x50058507, flag: 0x6004319E }, pbh: { post: 0x50056960, flag: 0x600431AE } },
    poll: { at: 0x5005E931, pin: 102 },
  },
  E147: {
    pwr: { init: 0x500459F2, id_word: 0x60042CE2 },
    shutdown: { object: 0x50B124FA, slot: 2, entry: 0x50B12B11, mode: 1, reason: 1 },
    flash_save: 0x50B0C09E, start_shutdown: 0x50B0BBA1, log: { nand: [0x4E820000, 0x200000], ret: 0x519123AF }, end: 0x5004592A,
    ioexp: null, poll: { at: 0x50059AA9, pin: 102 },
  },
  E144: null, E139: null, E134: null, E137: null, E142: null, E140: null,
};
// The power manager's later inits (power.later; src/fw/facts.mjs powerLater): E143's as H-PWRLATER ran them by hand
// before the rule (D: 0x50044ed7 called at 0x50024d43, 0x50044f7d at 0x501e9943, the handler 0x5004408f, the setters
// 0x50043c63 / 0x50043c6c writing 0xa32bfb58 / 0xa32bfb59), E146's and E147's as read by hand (D, 2026-11-23: E146
// 0x50045ade called at 0x50024e10 and 0x50045b84 at 0x501eff40, the handler 0x50044c96; E147 0x50045a13 at
// 0x50024d8f, which sends the check only, and 0x50045a40 at 0x501f7d10, the handler 0x50044c15, the setters
// 0x500447e9 / 0x500447f2 writing the same bytes)
const POWER_LATER_FOUND = {
  E143: POWER_LATER_E143,
  E146: { handler: 0x50044C96, early: 0x50045ADE, late: 0x50045B84, a: 0xA32BFB58, c: 0xA32BFB59 },
  E147: { handler: 0x50044C15, early: 0x50045A13, late: 0x50045A40, a: 0xA32BFB58, c: 0xA32BFB59 },
};
// The accelerometer's module, PER_SLOPE and PER_ROTATE (acc; src/fw/facts.mjs accelerometer): E143's as the lab gives
// them, E146's and E147's as they were given by hand before the rule (D: docs/hle-gaps/4.7.md 4.7.3), E148's as read by
// hand (D: the probe 0x50043efa, channel 10, 4.4.18). None on a body whose image has no such probe
// The TG bodies' two other forms (facts-scan.mjs accelerometer, facts-controls.mjs accelerometerPin; docs/model-survey.md
// finding 202), read by hand (D): E145's module at 0x50041611, whose copy asks the chip's module at 0x500fafaa; E129's
// and E132's, whose pin 105 starts ACC_MAIN
const ACC_PIN_BOARD = { pin: 105, word: 0x9B8010EC, status: 0x9B801E60, enable: 0x9B801F3C, bits: [4, 8], irq: 45, shared: true };
const ACC_FOUND = {
  E145: { form: 'request', init: 0x50041611, device: 0x50041618, ptrs: [0x61ABE5E8, 0x61ABE5EC], main: 0x50041825, cycle_ms: 80,
    copy: 0x500418AA, correct: 0x50041A91, words: [0xA21C2412, 0xA21C2418], enable: 0xA21C241A, status: 0xA21C2410, no_data: 0x8203,
    reset: 0x500FAF50, counter: 0x615A25A4, refs: 0x615A2580, axes: 0x615A29EC,
    slope: { init: 0x50055664, main: 0x500556CF, get: 0x500554B3 },
    rotate: { init: 0x500521D3, main: 0x500522C5, get: 0x5005229C, pose: 0xA21BA35C, index: 0xA21BA358, publish: 0x500223CE, event: 0x04020310 },
    pool: { get: 0x500027DB, put: 0x500027E5, bytes: 16448 } },
  E129: { form: 'pin', init: 0x5004176F, callback: 0x50042031, id_word: 0x60420FC4, main: 0x50041BE9, ready: 1,
    slope: { init: 0x50052B06, main: 0x50052B64, get: 0x5005292B },
    rotate: { init: 0x5004F68B, main: 0x5004F77D, get: 0x5004F754, pose: 0x6242CA74, index: 0x6242CA5C, publish: 0x5002308C, event: 0x04020310 } },
  E132: { form: 'pin', init: 0x5004174B, callback: 0x5004200D, id_word: 0x6042106C, main: 0x50041BC5, ready: 1,
    slope: { init: 0x50052AE2, main: 0x50052B40, get: 0x50052907 },
    rotate: { init: 0x5004F667, main: 0x5004F759, get: 0x5004F730, pose: 0x6242CA68, index: 0x6242CA50, publish: 0x50023148, event: 0x04020310 } },
  E143: ACC_E143,
  E146: { init: 0x5004999E, device: 0x500499A5, ptrs: [0x6298D750, 0x6298D754], main: 0x50049BB3, probed: 0x6298D7B0,
    reg: { open: 0x5004E3F3, read: 0x5004E5D9, write: 0x5004E5EF, close: 0x5004E5CE },
    dev: [6, 107], who_am_i: [0x0F, 0x6A], setup: [[0x10, 0x10], [0x0D, 0x01]], cycle_ms: 80,
    copy: 0x50049EF2, correct: 0x5004A0CD, words: [0x6298D7CE, 0x6298D7D6], counter: 0x6034D9D4, refs: 0x6034D9B0, axes: 0x6034E2C4,
    slope: { init: 0x500615E7, main: 0x50061652, get: 0x50061436 },
    rotate: { init: 0x5005BB0E, main: 0x5005BC00, get: 0x5005BBD7, pose: 0xA32C64F8, index: 0xA32C64F4, publish: 0x50025153, event: 0x04020310 },
    pool: { get: 0x5000314D, put: 0x50003157, bytes: 16512 } },
  E147: { init: 0x50049416, device: 0x5004941D, ptrs: [0x6298D750, 0x6298D754], main: 0x50049640, probed: 0x6298D7B0,
    reg: { open: 0x5004E19F, read: 0x5004E385, write: 0x5004E39B, close: 0x5004E37A },
    dev: [6, 107], who_am_i: [0x0F, 0x70], setup: [[0x10, 0x03], [0x0D, 0x01]], cycle_ms: 30,
    copy: 0x500499A1, correct: 0x50049B74, words: [0x6298D7CE, 0x6298D7D6], counter: 0x603579D4, refs: 0x603579B0, axes: 0x60357E74,
    slope: { init: 0x5005C730, main: 0x5005C79B, get: 0x5005C57F },
    rotate: { init: 0x50056CF8, main: 0x50056DEA, get: 0x50056DC1, pose: 0xA32C5690, index: 0xA32C568C, publish: 0x500250D2, event: 0x04020310 },
    pool: { get: 0x50003136, put: 0x50003140, bytes: 16512 } },
  E148: { init: 0x50043BA1, device: 0x50043BA8, ptrs: [0x61ED204C, 0x61ED2050], main: 0x50043DCB, probed: 0x61ED20AC,
    reg: { open: 0x50047C39, read: 0x50047E1F, write: 0x50047E35, close: 0x50047E14 },
    dev: [10, 107], who_am_i: [0x0F, 0x70], setup: [[0x10, 0x03], [0x0D, 0x01]], cycle_ms: 30,
    copy: 0x50044126, correct: 0x500442F5, words: [0x61ED20CA, 0x61ED20D2], counter: 0x619E2634, refs: 0x619E2610, axes: 0x619E2944,
    slope: { init: 0x50053F0F, main: 0x50053F7A, get: 0x50053D5E },
    rotate: { init: 0x50051046, main: 0x50051138, get: 0x5005110F, pose: 0xA26CD1EC, index: 0xA26CD1E8, publish: 0x50025604, event: 0x04020310 },
    pool: { get: 0x500028E6, put: 0x500028F0, bytes: 16448 } },
  ...Object.fromEntries(['E134', 'E125', 'E133', 'E130', 'E118', 'E122', 'E120'].map((m) => [m, undefined])),
};
// Pixel Mapping's exposure and the status its detection keeps (pixel_map; src/fw/facts.mjs pixelMapping), as read by hand
// (D: E143 0x503a8e55 and 0x503a91b2, E146 0x503a831f and 0x503a8630, E147 0x503b24d8 and 0x503b27e9); none elsewhere
const PIXEL_MAP_FOUND = { E143: PIXEL_MAP_E143, E146: { from: 0x503A8326, refused: 0x5100 }, E147: { from: 0x503B24DF, refused: 0x5100 } };
// the bodies whose probe reads another sensor's or channel's (acc.dev, acc.who_am_i): the rule's, X
const ACC_DEV = { E144: [10, 0x6A], E139: [9, 0x6A], E137: [10, 0x6A], E142: [9, 0x6A], E140: [10, 0x6A] };
// The camera's own sleep (power.sleep; src/fw/facts.mjs powerSleep), as read by hand (D): SC_TTIMER's entry (E143's
// static task 33), the return address of startSleep's settings save and the sleep task's queue word
const POWER_SLEEP_FOUND = {
  E143: { task: 0x5012ABFD, save: 0x50AF7532, queue: 0x6004324C },
  E146: { task: 0x5012AF2E, save: 0x50B022FE, queue: 0x6004328A },
  E147: { task: 0x50134D53, save: 0x50B0CBAA, queue: 0x600431FC },
};
// The touch task's command queue (touch_task; src/fw/facts.mjs touchQueue): E143's as the lab gives it
// (src/fw/facts.mjs TOUCH_TASK_QUEUE_E143: the flag its loop waits on at 0x501e3ef2, the queue it receives from at
// 0x501e4053, bit 8 tested at 0x501e4038, D), E134's (0x50217e68, 0x50217eb2, D) and E130's, whose flag is not the
// map's place of E143's (0x50207909, 0x50207953, D)
const TOUCH_QUEUE_FOUND = {
  E143: TOUCH_TASK_QUEUE_E143, E134: { flag: 0x60041710, queue: 0x60041972, bit: 8 },
  E130: { flag: 0x60420D54, queue: 0x60420F48, bit: 8 },
};
// The shooting callbacks' ids (cbs; src/fw/facts.mjs cbsIds): E143's as the lab gave them (src/lab/camapp.mjs, D:
// docs/om1-shutter-spec.md item 20), and E142's, E140's and E133's, whose CBS_END_SHOOTING_PICTURE is 369 in their CBS
// name tables (E142 0x60a6c7f4, D)
const CBS_FOUND = { E143: CBS_E143, ...Object.fromEntries(['E142', 'E140', 'E133'].map((m) => [m, { ...CBS_E143, END_SHOOTING_PICTURE: 369 }])) };
// The release's places in the application (release; src/fw/facts.mjs releaseCalls): cancelRecview as a run meets it at
// MENU in a rec view, the self timer's count halfword as getSelfTimerCount reads it, and the camera application's
// abortSelfTimer as a run meets it at MENU in a self timer (X, docs/hle-gaps/4.3.md 4.3.83)
const RELEASE_FOUND = { E143: RELEASE_E143, E144: { cancel_recview: 0x50855B41, self_timer: 0x61E416FE, abort_timer: 0x50D0A0B8 }, E130: { cancel_recview: 0x5070A930, self_timer: 0x6239818A, abort_timer: 0x50C331B8 },
  E118: { cancel_recview: 0x506C0C8F, self_timer: 0x615DED62, abort_timer: 0x50B8053F } };
// The lens record's zoom table (lens_record.zoom_table; src/fw/facts.mjs lensZoomTable): E143's as the lab gave it
// (src/lab/camapp.mjs S-LENS, the focal-length read's `add 1164,a0` at 0x5012998f, D), E140's and E130's (their
// interpolations' index, E140 0x500d9660 `add 1156,a2`, D)
const LENS_TABLE_FOUND = { E143: LENS_ZOOM_TABLE_E143, E140: 1156, E130: 644 };
// The display sync's functions as read at the code (display.sync; D: E137's request 0x502bd2d2 and image sync
// 0x502bd5bc by their API ids, the setter 0x507a2fa4 its release calls at 0x509797ee, released with kind 1 for both
// panels; E122's request 0x502c9c6c by its name, its image sync 0x502c9f95 by its id, the setter 0x50695318 stopRecView
// calls per panel at 0x5081199e and 0x508119c2, released with kind 0; E118's request 0x502b147a and image sync
// 0x502b16ec by their names, the setter 0x506a6b0f stopRecView calls per panel at 0x5082200b and 0x5082202f; E120's
// record form, api_disp_Disp_Sync_Update_Osd_Multi_Ext 0x502a6042 and api_disp_Disp_Sync_Force_Update_Multi_Ext
// 0x502a663b by their names, the setter 0x50653b0f stopRecView calls per panel at 0x507ccd61 and 0x507ccd85 before its
// own calls of the image sync, the request's type at +16 and device at +20 (0x502a6062..0x502a607b), the synced type 5
// (the GUI's 0x5067b98e), the release's code 18 at +0 and device at +4 (0x502a664b..0x502a6693))
const SYNC_FOUND = { E137: { request: 0x502BD2D2, image_sync: 0x502BD5BC, sync_set: 0x507A2FA4, kind: 1, panels: [2] },
  E122: { request: 0x502C9C6C, image_sync: 0x502C9F95, sync_set: 0x50695318, kind: 0, panels: [0, 1] },
  E118: { request: 0x502B147A, image_sync: 0x502B16EC, sync_set: 0x506A6B0F, kind: 0, panels: [0, 1] },
  E120: { request: 0x502A6042, image_sync: 0x502A663B, sync_set: 0x50653B0F, kind: 0, panels: [0, 1],
    record: { type: 16, device: 20, synced: 5, code: 18, code_at: 0, device_at: 4 } } };
// The request whose answer clears both panels' sync words and the two words (src/fw/facts-ui.mjs backgroundSync), as read
// from each expanded image (X; D on E118, its addresses in the rule's comment): the id is of the application's build,
// 12968 or 593; the word +20 of the request's arguments, at +52, and the setter's d1 0 and 1 are every body's
const GROUND_FOUND = {
  E118: [12968, 0x615DEC20, 0x615DEC24], E120: [12968, 0x615E076C, 0x615E0770], E122: [12968, 0x61600A24, 0x61600A28],
  ...Object.fromEntries(['E125', 'E129', 'E130', 'E132', 'E133', 'E134'].map((c) => [c, [12968]])),
  ...Object.fromEntries(['E137', 'E139', 'E140', 'E142', 'E143', 'E144', 'E145', 'E146', 'E147', 'E148'].map((c) => [c, [593]])),
};
// Whether a kind-3 VSC body's code names the OSD level words (board.vsc.levels; D: E122's open stores 0x100 to them at
// 0x503097ba..0x503097c6, E120's at 0x502d6c9c..; E118's open 0x502e1b48 stores none and no word of its image holds
// their addresses) and the bodies of another VSC kind, which have no such fact
const LEVELS_FOUND = { E122: true, E120: true, E118: false };
// The module-9 state readers (app.module9_readers) as src/fw/models.mjs gave them by hand before the rule (E144, E139:
// D, each call checked), and E143's lab lists, which E143's readers must hold (src/lab/camapp.mjs CA_MODULE9_READERS,
// src/lab/menu.mjs TAKEOVER_READERS)
const MODULE9_FOUND = {
  E144: [0x50839A80, 0x5083BF85, 0x5083BF90, 0x5083BFFF, 0x5083CB8F, 0x5083CD3C, 0x5083CF7C, 0x5083D03D, 0x5083D055,
    0x5083D848, 0x5084B32D, 0x5084B33A, 0x50860D47, 0x5086112B, 0x508612CA, 0x508612D7, 0x50861313, 0x508760CE,
    0x5094CD79, 0x509F90AB, 0x50A0B092, 0x50A2640C],
  E139: [0x507F52AF, 0x507F789A, 0x507F78A5, 0x507F7914, 0x507F849C, 0x507F8649, 0x507F8876, 0x507F8935, 0x507F894D,
    0x507F908B, 0x508069BD, 0x508069CA, 0x5081C015, 0x5081C3F9, 0x5081C58A, 0x5081C597, 0x5081C5D3, 0x50830B0F,
    0x509058CC, 0x509B0D94, 0x509C2B18, 0x509DD08E],
};
const E143_MODULE9_LISTED = [0x50ABE026, 0x50AF63F3, 0x50ABB039, 0x50ABA912, 0x50AE0FA3, 0x50AE138C, 0x50AE1559, 0x50AE1566,
  0x50AE15A2, 0x50ABCFD7, 0x50ABCFE2];
// The language's settings-store id (text.lang_setting): E143's (D: mov 3009,d0 at 0x51257c0b in its language
// loader), E147's and E144's as src/lab/text.mjs gave them by hand before the rule (E147: X, the paired loads of the id
// read 3011 at 6 of 9 sites; E144: D, its language getter), E129's and E118's as read at the load (D: 0x50db2655,
// 0x50cd5a8b), E148's at its loader's 0x50ef8d43 (D) and the others' as a walk of each expanded image from the port's
// place of the loader found them (X)
const LANG_FOUND = {
  E143: 3009, E146: 3009, E147: 3011, E144: 3009, E139: 3009, E134: 3009, E137: 3009, E142: 3009, E140: 3009,
  E145: 3009, E125: 1709, E129: 1709, E130: 1709, E132: 1709, E133: 1709, E118: 1509, E120: 1509, E122: 1509,
  E148: 3011,
};
// The ListMenu pages' custom-value handlers and mode aliases (menu.custom_values, menu.mode_alias), [table, count] each as
// read at the look-up loops (D: src/fw/facts-ui.mjs menuTables); the other bodies have none
const MENU_TABLES_FOUND = {
  E143: [0x6152D6C0, 36, 0x60373F64, 14], E146: [0x6154DEE4, 37, 0x60372EC0, 15], E147: [0x615881D0, 39, 0x6037CDE8, 15], E148: [0x611EB354, 39, 0x61E57708, 15],
};
// The ListMenu open's tab and page memories (menu.tab_memory, menu.page_memory) as read at the loads (D: E143
// 0x511bd163/0x511bd183, E146 0x511cbf5e/0x511cbf7e, E147 0x511ddac2/0x511ddae2, E148 0x50e56ac1/0x50e56ae1, whose
// getter is read at the settings object's vtable slot 8 rather than 12); the other 16 bodies have none (X)
const MEMORY_FOUND = { E143: [1881, 1882], E146: [1881, 1882], E147: [1909, 1910], E148: [1909, 1910] };
// The bodies without a touch-panel driver (touch_panel.driver false; src/fw/facts.mjs touchDriver): E145, whose image
// holds no "tp_drv_" string and whose boot calls no touch init where E142's does (X, a string count; D, E142
// 0x5002562d), and E129 and E132 (TG-5), which hold the driver's debug callback's trace but load it nowhere; the
// other 15 load it once (X, a load count)
const NO_TOUCH_DRIVER = ['E145', 'E129', 'E132'];
// The bodies without a lens mount's lens record (lens.mount false; src/fw/facts.mjs lensMount): E145 (TG-7), E129 and
// E132 (TG-5), the built-in-lens bodies, whose application loads no API id 0x20041 (getLensConnection on E143, D:
// 0x504106fc; X, a byte scan); the other 15 hold its one lens record test (X)
const NO_LENS_MOUNT = ['E145', 'E129', 'E132'];
// The built-in lens's focal length getter the EXIF set stores FocalLength from, and the TG-5's zoom number byte with
// the variable init that stores 1 there first, the TG-7's position word with its table (E145 0x500e95f3, 0x500f1bea,
// through 0x500f4943), and where the zoom table's first column starts, the lookups' last arms (E145 0x500f4993, E129
// 0x500e47c1, E132 0x500e4764) (lens.focal; src/fw/facts.mjs builtinFocal), as read in their code (D:
// the stores E145 0x502edd6c, E129 0x502d9732, E132 0x502dba13; the getters' table reads E145 0x500f4943, E129
// 0x500e477d, E132 0x500e4720; the inits' callers E129 0x500e4203, E132 0x500e41a6); null on the 16 with a mount (X)
const BUILTIN_FOCAL_FOUND = {
  E145: { getter: 0x500F4E9D, table: { first: 0x601B278C, row: 56 }, position: { word: 0x61C67B3E, table: 0x601B1F38 } },
  E129: { getter: 0x500E476B, table: { first: 0x6058365C, row: 52 }, zoom: { word: 0x625AF788, init: 0x500E5A69 } },
  E132: { getter: 0x500E470E, table: { first: 0x605836BC, row: 52 }, zoom: { word: 0x625AF788, init: 0x500E5A0C } },
};
// The lens driver's words per lens, aperture derive and focus distance (lens.flags, lens.aperture, lens.focus;
// src/fw/facts.mjs lensWords, lensAperture, lensFocus): E143's derive as the lab gave it (src/lab/camapp.mjs
// LENS_DERIVE); E118's as src/fw/models.mjs gave them by hand before the rules (D and X: docs/hle-gaps/4.4.md 4.4.8 to
// 4.4.10); E120's and E122's as read in their code (D: 4.4.11)
const LENS_PARTS_FOUND = {
  E143: { flags: null, aperture: LENS_APERTURE_E143, focus: LENS_FOCUS_E143 },
  E118: { flags: { attach: 0xA1C00364, valid: 0x6182D0CC }, aperture: 0x50127E05, focus: 8 },
  E120: { flags: { attach: 0xA1BFFDB4, valid: 0x6182D73C }, aperture: 0x50126264, focus: 8 },
  E122: { flags: { attach: 0xA1C3FDEC, valid: 0x6184D730 }, aperture: 0x50138E62, focus: 8 },
  E145: { flags: null, aperture: null, focus: null },
};
// The exposure plan's fields (ae_plan; src/fw/facts.mjs aePlan): E118's as src/fw/models.mjs gave them by hand (D:
// 0x505bb826, 0x505bb85f, 0x505bb893), E145's as read at its publish (D: 0x50404435 on)
const AE_PLAN_FOUND = { E143: AE_PLAN_FIELDS_E143, E118: { bv: 0, tv: 2, sv: 6, av: 10 }, E145: { bv: 0, tv: 4, sv: 8, av: 12 } };
// EXP's metering job and its request (ae_meter; aeMeter), read in the disassembly of the three bodies that have it (D);
// the other 16 have none
const AE_METER_FOUND = { E143: AE_METER_E143,
  E146: { job: 0x505630CF, state: 8152, record: 7256, buffers: 240, std: 52, cells: 200, grid: 204, black: 220, areas: 1300, area: { row: 14, gains: 244, sums: 252 }, zoom: 7062, offset: 7072, spots: 7152,
    movie: { mode: 0x5057B4CD, size: 0x5057B4FC, pick: 0x5054911D, kind: 0x5054AB3C, row: 0x5054B9FA, on: 0x506CACA6, group: 0x62AC0934 },
    place: { fn: 0x5057978F, at: 20, mode: 0x5057AEA3, spot: 0x5057AEE4, user: 0x62B12798 } },
  E147: { job: 0x505733A9, state: 8760, record: 7448, buffers: 256, std: 52, cells: 200, grid: 204, black: 220, areas: 1300, area: { row: 14, gains: 244, sums: 252 }, zoom: 7062, offset: 7072, spots: 7344,
    movie: { mode: 0x5058B924, size: 0x5058B953, pick: 0x5055903F, kind: 0x5055AA8A, row: 0x5055B972, on: 0x506EC482, group: 0x62ABDD90 },
    place: { fn: 0x50589BCD, at: 20, mode: 0x5058B2E1, spot: 0x5058B322, user: 0x62B1005C } } };
// TAKE_EXPOSE's phase byte and its AE lock's word (ae_loop; aeLoop): E143's read in the disassembly (D), the others' by a
// byte scan of its launcher and of its callback (X); the other 11 have another launcher
const AE_LOOP_FOUND = { E143: AE_LOOP_E143, E146: { state: 0x62B123EA, lock: 0x62B1261C }, E147: { state: 0x62B0FC9E, lock: 0x62B0FED8 },
  E139: { state: 0x621729C2, lock: 0x62172BF4 }, E140: { state: 0x6229F006, lock: 0x6229F208 }, E142: { state: 0x622A063E, lock: 0x622A0840 },
  E144: { state: 0x62134A96, lock: 0x62134CCC }, E148: { state: 0x6213874A, lock: 0x62138990 } };
// EXP's smoothing of the exposure (ae_smooth; aeSmooth), read in the disassembly of each (D); the other 16 have another
const AE_SMOOTH_FOUND = { E143: AE_SMOOTH_E143,
  E146: { filter: 0x5056B336, reset: 0x5056B23F, set: 0x5056B30B, state: 0x62B11CFC, ctx: 0x50569154, ctx_size: 144, fill: 0x50577BB3, movie: 70, mode: 13, other: 0x5056908D, other_at: 21, same: 389 },
  E147: { filter: 0x5057B671, reset: 0x5057B57A, set: 0x5057B646, state: 0x62B0F5B0, ctx: 0x5057947C, ctx_size: 148, fill: 0x50587FF9, movie: 72, mode: 13, other: 0x505793B5, other_at: 21, same: 597 } };
// The metering job of the other 16 (ae_meter_old; aeMeterOld), read in the disassembly of each body (D): loop, job, flag,
// kind and record by body, the rest by the form of the request
const OLD_FORM = {
  B: { bit: 0x01000000, frame: true, mode: 8, std: 12, std2: 14, zoom: 50, areas: 688, state: 12, state_size: 672, rows14: [4, 6, 14], frames2: 19, low: 921, linear: false, target: 644, grids: 112 },
  C: { bit: 0x01000000, frame: false, use: 208, areas_used: 13, mode: 8, std: 14, std2: 16, zoom: 16, areas: 704, state: 28, state_size: 672, rows14: [4, 6, 7], frames2: 18, low: 921, linear: false, target: 644, grids: 112 },
  D: { bit: 0x01000000, frame: false, use: 208, areas_used: 9, mode: 4, std: 10, std2: 12, zoom: 16, areas: 700, state: 28, state_size: 668, rows14: [4, 6, 14], frames2: 15, low: 921, linear: false, target: 644, grids: 112 },
  E: { bit: 0x01000000, frame: false, use: 200, areas_used: 8, mode: 4, std: 10, std2: null, zoom: 14, areas: 692, state: 24, state_size: 664, rows14: [1, 2, 12], frames2: null, low: 1049, linear: false, target: 560, grids: 112 },
  F: { bit: 1, frame: false, use: 208, areas_used: 9, mode: 4, std: 10, std2: 12, zoom: 26, areas: 688, state: 24, state_size: 660, rows14: [3], frames2: 7, low: 921, linear: true, target: 161, grids: 112 },
};
// Where TAKE of these bodies places the spot, and the read-outs of their movies (docs/model-survey.md 222), read in each
// body's disassembly (D): [on, mode, spot] alone where nothing places it, else with [fn, at, user] and the AF points'
// [table, stride, at, count]; the sizes are the constants before `mov 18,d0 ... mov 14,d0` in each read-out's function
const OLD_PLACE_FOUND = Object.fromEntries(Object.entries({
  E118: [0x50225FD4, 0x505BC43C, 0x505BC47D, 0x505BBE5E, 0, 0x618ACE3A, 0x605E54B4, 4, 0, 81],
  E120: [0x5021D655, 0x50593633, 0x50593674],
  E122: [0x5023A7CB, 0x505BDC79, 0x505BDCBA, 0x505BD68B, 0, 0x618D2A34, 0x605E6E8C, 4, 0, 81],
  E125: [0x50556A73, 0x50445E0A, 0x50445E4B, 0x50444B16, 144, 0x6227F754, 0x60748410, 16, 8, 121],
  E129: [0x504B4805, 0x503DAF84, 0x503DAFC5],
  E130: [0x5052C3D9, 0x50417411, 0x50417452, 0x50416DFF, 0, 0x626AEE20, 0x60AA2650, 24, 8, 121],
  E132: [0x504C11A8, 0x503DF58F, 0x503DF5D0],
  E133: [0x50525AEA, 0x5040BF9C, 0x5040BFDD, 0x5040B973, 0, 0x6267720C, 0x60A93F44, 24, 8, 121],
  E134: [0x50560D1F, 0x50458060, 0x504580A1, 0x50456B87, 144, 0x6238A164, 0x607A3038, 16, 8, 121],
  E137: [0x5054257C, 0x5042A716, 0x5042A757, 0x50429425, 144, 0x62170C14, 0x6074DBC0, 16, 8, 121],
  E139: [0x50549910, 0x50440C5B, 0x50440C9C, 0x5043F6A1, 144, 0x62172D0C, 0x6079F39C, 16, 8, 121],
  E140: [0x50532D3F, 0x50415800, 0x50415841, 0x504144A9, 144, 0x6229F314, 0x60716FB4, 16, 8, 121],
  E142: [0x50535C60, 0x50409265, 0x504092A6, 0x50407F0E, 144, 0x622A094C, 0x6071760C, 16, 8, 121],
  E144: [0x50579CEC, 0x5044374B, 0x5044378C, 0x5044216E, 144, 0x62134DE8, 0x607D81D8, 12, 8, 121],
  E145: [0x504EDA67, 0x50404F03, 0x50404F44],
  E148: [0x505817A2, 0x5044927A, 0x504492BB, 0x50447C12, 144, 0x62138AB0, 0x607D6698, 12, 8, 121],
}).map(([m, [on, mode, spot, fn = null, at = null, user = null, table, stride, from, count]]) => [m, { on, mode, spot, fn, at, user, points: fn === null ? null : { table, stride, at: from, count } }]));
const OLD_LATE = [[2296, 1326], [4088, 2348], [5192, 2800]], OLD_TG = { full: [4016, 3016], grids: [[1894, 1080], [3788, 2156]] }, OLD_EM10 = { full: [4624, 3472], grids: [[2312, 1330], [4088, 2348]] };
const OLD_MOVIE_FOUND = { E118: { full: [4624, 3472], grids: [[1952, 1104]] }, E120: { full: [4624, 3472], grids: [[1952, 1104]] }, E122: { full: [5200, 3904], grids: [[1926, 1126]] },
  E129: OLD_TG, E132: OLD_TG, E145: OLD_TG, E130: OLD_EM10, E133: OLD_EM10, E140: { full: [5200, 3904], grids: OLD_LATE }, E142: { full: [5200, 3904], grids: OLD_LATE },
  ...Object.fromEntries(['E125', 'E134', 'E137', 'E139', 'E144', 'E148'].map((m) => [m, { full: [5208, 3912], grids: OLD_LATE }])) };
const AE_METER_OLD_FOUND = Object.fromEntries(Object.entries({
  E118: ['F', 0x5059F738, 0x505AD07F, 0x60041392, 0xA1C49BF4, 0xA1C48F80, 0xA1C494E8],
  E120: ['F', 0x505771C4, 0x50584860, 0x600412F4, 0xA1C48FC4, 0xA1C48350, 0xA1C488B8, { use: null }],
  E122: ['F', 0x505A4810, 0x505AE195, 0x600413A8, 0xA1C89DA8, 0xA1C89144, 0xA1C8969C, { bit: 0x01000000, zoom: 16 }],
  E125: ['C', 0x50425B19, 0x504315DB, 0x6004138C, 0xA277AF04, 0xA277A28C, 0xA277A7F0],
  E129: ['E', 0x503C885B, 0x503CFE4D, 0x60421686, 0xA2B5F954, 0xA2B5ECD0, 0xA2B5F228],
  E130: ['D', 0x503FBB4E, 0x504066F8, 0x604211AE, 0xA2B557C8, 0xA2B54B54, 0xA2B550B4],
  E132: ['E', 0x503CCE25, 0x503D4417, 0x60421740, 0xA2B5FEC8, 0xA2B5F244, 0xA2B5F79C],
  E133: ['D', 0x503F04F4, 0x503FB1A5, 0x60421318, 0xA2AFF7F4, 0xA2AFEB80, 0xA2AFF0E0],
  E134: ['C', 0x50437599, 0x50443170, 0x60041C18, 0xA28D25E4, 0xA28D196C, 0xA28D1ED0],
  E137: ['C', 0x50409FAF, 0x50415E26, 0x600412C6, 0xA2668CD8, 0xA2668060, 0xA26685C4],
  E139: ['B', 0x50421617, 0x5042CA53, 0x60041984, 0xA26ECF68, 0xA26EC2C4, 0xA26EC82C, { rows14: [4, 6, 7], frames2: 18 }],
  E140: ['B', 0x503F7588, 0x50402451, 0x60041052, 0xA2741DB4, 0xA2741010, 0xA2741678],
  E142: ['B', 0x503EAEA3, 0x503F5E79, 0x60041082, 0xA2743AA0, 0xA2742CFC, 0xA2743364],
  E144: ['B', 0x504232B1, 0x5042F114, 0x60041B9A, 0xA26B0814, 0xA26AFB4C, 0xA26B00B4, { std: 22, std2: 24, grids: 116, rows14: [4, 6, 7], frames2: 18 }],
  E145: ['E', 0x503F1546, 0x503F90D2, 0x600419D2, 0xA2201F50, 0xA22012CC, 0xA2201824, { low: 1280 }],
  E148: ['B', 0x50428CDC, 0x50434CA1, 0x60041BB4, 0xA26FF9C0, 0xA26FEC34, 0xA26FF260, { std: 22, std2: 24, zoom: 48, grids: 116, rows14: [4, 6, 7], frames2: 18 }],
}).map(([m, [form, loop, job, flag, kind, request, record, own]]) => {
  const v = { loop, job, flag, kind, request, record, ...OLD_FORM[form], ...own, place: OLD_PLACE_FOUND[m], movie: OLD_MOVIE_FOUND[m] };
  return [m, Object.fromEntries(['loop', 'job', 'flag', 'bit', 'kind', 'request', 'record', 'grids', 'frame', 'use', 'areas_used', 'mode', 'std', 'std2', 'zoom', 'areas', 'state', 'state_size', 'rows14', 'frames2', 'low', 'linear', 'target', 'place', 'movie'].filter((k) => k in v).map((k) => [k, v[k]]))];
}));
// The AE result's writer and its record's fields (ae_result; aeResult), read in the disassembly of each body's writer (D)
const aeRecord = (esp, esp_alone, centre, faces, writer) => ({ writer, spot: 0, esp, esp_alone, centre, mean: centre + 2, inner: centre + 4, outer: centre + 6, limit: centre + 8,
  face_max: faces - 12, face_min: faces - 10, faces });
const AE_RESULT_FOUND = { E143: AE_RESULT_E143,
  ...Object.fromEntries(Object.entries({ E144: 0x5043FC18, E146: 0x50577024, E147: 0x50587458, E148: 0x504456B9 }).map(([m, w]) => [m, aeRecord(4, 130, 6, 210, w)])),
  ...Object.fromEntries(Object.entries({ E129: 0x503D86A4, E132: 0x503DCCAF, E145: 0x504023E6 }).map(([m, w]) => [m, aeRecord(2, 124, 4, 202, w)])),
  ...Object.fromEntries(Object.entries({ E118: 0x505B9845, E120: 0x50590D2C, E122: 0x505BAFE0, E125: 0x50442827, E130: 0x50414596, E133: 0x504091B8, E134: 0x504547A8, E137: 0x50427109,
    E139: 0x5043D264, E140: 0x5041211E, E142: 0x50405B83 }).map(([m, w]) => [m, aeRecord(2, 124, 4, 204, w)])) };
// The lens driver's entry points, LENS_EXEC's queue, the lens-0 flags and the lens caches' NAND (lens_driver;
// src/fw/facts.mjs lensDriver) at the port's places: E143's as src/fw/models.mjs gave them by hand before the rule
// (lens_native, D), E146's and E147's as read in their code (D: the boot's starts of LENS_MAIN and LENS_ASKDATA at
// E146 0x50024b7e / 0x50024b9d and E147 0x50024afd / 0x50024b1c, after the module init's call; LENS_COMMAND's receive
// at E146 0x50115a2a and E147 0x5011f84f; the flags' accessors from E146 0x50126cbf and E147 0x50130ae4; the ready
// byte's store after the state poll at E146 0x502db176 and E147 0x502eca36; the lens-cache tables E146 0x602b9f84 and
// E147 0x602cb290, E143's rows); E148's as read in its code and run (D, X: docs/hle-gaps/4.4.md 4.4.21), E144's run (X),
// E139's, E137's, E134's, E125's, E142's and E140's as the rule reads them and run with OM_EMU_LENS=native (X, docs/model-
// survey.md finding 220); none on the other 11 bodies (X: the rule's shapes are not all there, or E129's, E132's and
// E145's more than once)
const LENS_DRIVER_FOUND = {
  E143: LENS_DRIVER_E143,
  E146: { module_init: 0x502BCFA8, cache_init: 0x502BD609, task_vars: 0x502BD097, tasks: [0x502BD0CF, 0x50115A08, 0x502BF42B],
    exec_queue: 0x6004325E, flags: { valid: 0xA32D4B98, attach: 0xA32D4B9A, ready: 0xA32D4B94, lock: 0xA32CAAC0 }, cache_area: [0x416E0000, 0x1C0000] },
  E147: { module_init: 0x502CE868, cache_init: 0x502CEEC9, task_vars: 0x502CE957, tasks: [0x502CE98F, 0x5011F82D, 0x502D0CEB],
    exec_queue: 0x600431D0, flags: { valid: 0xA32D3D30, attach: 0xA32D3D32, ready: 0xA32D3D2C, lock: 0xA32C9C58 }, cache_area: [0x416E0000, 0x1C0000] },
  E144: { module_init: 0x501F2A48, cache_init: 0x501F3095, task_vars: 0x501F2B37, tasks: [0x501F2B6F, 0x500DB12F, 0x501F4BE4],
    exec_queue: 0x60041834, flags: { valid: 0xA268C5E4, attach: 0xA268C5E6, ready: 0x62061830, lock: 0x62061366 }, cache_area: [0x40300000, 0x1C0000] },
  E148: { module_init: 0x501F5548, cache_init: 0x501F5B95, task_vars: 0x501F5637, tasks: [0x501F566F, 0x500DB131, 0x501F76E4],
    exec_queue: 0x6004184E, flags: { valid: 0xA26D98BC, attach: 0xA26D98BE, ready: 0x62063C30, lock: 0x62063766 }, cache_area: [0x40300000, 0x1C0000] },
  E139: { module_init: 0x501F3E14, cache_init: 0x501F4461, task_vars: 0x501F3F03, tasks: [0x501F3F3B, 0x500DAED2, 0x501F5FB0],
    exec_queue: 0x6004162A, flags: { valid: 0xA26CE084, attach: 0xA26CE086, ready: 0x620A1830, lock: 0x620A1366 }, cache_area: [0x40340000, 0x1C0000] },
  E137: { module_init: 0x501E13B4, cache_init: 0x501E1A46, task_vars: 0x501E1496, tasks: [0x501E14CE, 0x500CE41F, 0x501E3497],
    exec_queue: 0x60040F7A, flags: { valid: 0xA264DD88, attach: 0xA264DD8A, ready: 0x620A7C44, lock: 0x620A779A }, cache_area: [0x40300000, 0x1C0000] },
  E134: { module_init: 0x501E9610, cache_init: 0x501E9CA4, task_vars: 0x501E96F4, tasks: [0x501E972C, 0x500D6EE7, 0x501EB7FB],
    exec_queue: 0x600418A6, flags: { valid: 0xA28B5068, attach: 0xA28B506A, ready: 0x622BE554, lock: 0x622BE06E }, cache_area: [0x40320000, 0x1C0000] },
  E125: { module_init: 0x502043B0, cache_init: 0x50204A32, task_vars: 0x50204492, tasks: [0x502044CA, 0x500D19B7, 0x50206483],
    exec_queue: 0x6004104A, flags: { valid: 0xA275F4D0, attach: 0xA275F4D2, ready: 0x621E3558, lock: 0x621E3102 }, cache_area: [0x46F20000, 0x1C0000] },
  E142: { module_init: 0x501CCD5C, cache_init: 0x501CD3BD, task_vars: 0x501CCE4B, tasks: [0x501CCE83, 0x500C823F, 0x501CECB1],
    exec_queue: 0x60040D3C, flags: { valid: 0xA2726B60, attach: 0xA2726B62, ready: 0x621D098C, lock: 0x621D04C6 }, cache_area: [0x40300000, 0xE0000] },
  E140: { module_init: 0x501CCA08, cache_init: 0x501CD069, task_vars: 0x501CCAF7, tasks: [0x501CCB2F, 0x500C8265, 0x501CE95D],
    exec_queue: 0x60040D0E, flags: { valid: 0xA2726BB4, attach: 0xA2726BB6, ready: 0x621D0998, lock: 0x621D04EA }, cache_area: [0x40300000, 0xE0000] },
};
// the peripheral rails' task that powers the lens (src/fw/facts.mjs railControl, on the bodies with a lens driver): E148's
// as read in its code and run (D, X: docs/hle-gaps/4.4.md 4.4.21), the others' run (X), with PER_SIO's channel of the
// power IC (null: E134's is its sub-CPU's); none on the E143 family, whose lens has a power pin of its own (4.4.2)
const RAIL_CONTROL_FOUND = {
  E144: { init: 0x5004F39A, task: 0x5004F552, sio_regs: [0x600CDD88, 132], channel: 11 },
  E148: { init: 0x5004FC66, task: 0x5004FE1E, sio_regs: [0x600D7E5C, 132], channel: 11 },
  E139: { init: 0x5004F3EA, task: 0x5004F5A2, sio_regs: [0x600CFE38, 132], channel: 11 },
  E137: { init: 0x5004BAEF, task: 0x5004BCAD, sio_regs: [0x600C1EE8, 132], channel: 11 },
  E134: { init: 0x50050123, task: 0x50050311, sio_regs: [0x600D0B50, 132], channel: null },
  E125: { init: 0x500507FE, task: 0x500509BC, sio_regs: [0x600CAAC8, 132], channel: 6 },
  E142: { init: 0x5004BC93, task: 0x5004BE4B, sio_regs: [0x600C27D0, 132], channel: 10 },
  E140: { init: 0x5004BCA3, task: 0x5004BE5B, sio_regs: [0x600BF738, 132], channel: 11 },
};
// the lens's controller and detect pin on the E144 family's board (src/fw/facts-lens.mjs lensPort): E148's as read in its
// code by hand before the rule (D), one form with another pin on the other seven (X)
const lensPortAt = (pin, word) => ({ ssc: 0x9BB00000, irq: 3, dma: 'address', detect: { pin, word }, units: [{ name: 'fcs', base: 0x9BF00000, size: 0x770, words: [0x000, 0x068] }] });
// the open's first instruction in a body's image, by its last two stores
const lensOpenAt = (img) => Buffer.from(img.buffer, img.byteOffset, img.length).indexOf(Buffer.from([0xfc, 0x81, 0x00, 0x00, 0xb0, 0x9b, 0xfc, 0x81, 0x04, 0x00, 0xb0, 0x9b])) - 13;
const LENS_PORT_FOUND = Object.fromEntries([...['E144', 'E148', 'E137'].map((m) => [m, lensPortAt(77, 0x9B800BAC)]), ...['E139', 'E134'].map((m) => [m, lensPortAt(80, 0x9B800C0C)]),
  ...['E142', 'E140'].map((m) => [m, lensPortAt(182, 0x9B801A8C)]), ['E125', lensPortAt(64, 0x9B800A0C)]]);
// The lens lock halfword (lens_lock; src/fw/facts.mjs lensLock) and the two reactives S-BOOTDONE watches (reactives;
// reactive), as [lock, camera, still]; a reactive as [its container, its offset there], the container's address where it
// is static and [the word that holds it] where it is allocated (docs/model-survey.md finding 188; D, read before the
// rules by another script: the lens state's first getter, the containers' constructors and getters). The three TGs have
// no lens state
const REACTIVES_FOUND = {
  E143: [0xA32CAAC0, [0x62B21AA0, 1936], [0x62B24B40, 508]], E146: [0xA32CAAC0, null, null], E147: [0xA32C9C58, null, null],
  E144: [0x62061366, [0x621AE6D0, 1884], [0x621B174C, 508]], E148: [0x62063766, [0x621B1C2C, 1940], [0x621B4CB4, 508]],
  E139: [0x620A1366, [0x621EAA6C, 1884], [0x621EDB04, 508]], E142: [0x621D04C6, [0x622F2EE0, 1884], [0x622F5D04, 508]],
  E140: [0x621D04EA, [0x622F188C, 1884], [0x622F46B0, 508]], E134: [0x622BE06E, [[0x620C17B0], 1880], [[0x620C19FC], 508]],
  E137: [0x620A779A, [[0x61E9EEB4], 1880], [[0x61E9F000], 508]], E125: [0x621E3102, [[0x61FA1B8C], 1880], [[0x61FA1CD8], 508]],
  E130: [0x625DC50E, [[0x6239D740], 1872], [[0x6239D87C], 508]], E133: [0x625A4D3E, [[0x6239CDB0], 1872], [[0x6239CEEC], 508]],
  E129: [null, [[0x62398A9C], 1900], [[0x62398BE4], 508]], E132: [null, [[0x62398E90], 1900], [[0x62398FD8], 508]],
  E145: [null, [[0x61A394DC], 1912], [[0x61A39624], 508]], E118: [0x6182DCD6, [[0x615E4258], 1872], [[0x615E434C], 508]],
  E120: [0x6182E336, [[0x615E5D40], 1872], [[0x615E5E34], 508]], E122: [0x6184E33A, [[0x61606084], 1872], [[0x61606178], 508]],
};
// REC_FILE's task natively (rec_file; src/fw/facts.mjs recFile) at the port's place of CPU 0's kcb: E143's as
// src/lab/rec.mjs gave them by hand before the rule (REC_FILE_E143, D), E146's as read by hand before the rule (D,
// 2026-11-08: the EXIF init 0x50425815 and its copy 0x50425851 of 22926 words, the date set 0x504280e7 with the time
// at +37452, REC_FILE task 27 at 0x5051bfa3 with its bind 0x5051bf88 and receive of 276 bytes 0x5051bfea, the post
// 0x50516e45, the dump 0x5051e751 with the image record's fields after its packet's, rec_jpeg_exec 0x5052785e storing
// the buffer at the record's +8, the record's init 0x5052b008, the header clear 0x5052ab6b's fill 0x5048142b, the
// contexts' pick 0x5051cdb5, the crop areas 0x5051fce5), E147's as the rule reads them (X: its session records S2's
// file natively; D: the copy 0x50433b21 of 22990 words, the record's init 0x5053a22f, the crop areas 0x5052eddb, the
// bind before REC_FILE's entry 0x5052b093; the EXIF set's wrapper, E146's 0x5042588c and E147's 0x50433b5c, the
// cross-build map's place of E143's 0x5042992d, X: their sessions run it natively, 2026-11-13), none on the other 15
// bodies (X: the E144 family's REC_FILE receives
// without the file name, the older bodies have no such receive). The E144 family's (src/fw/facts.mjs recFileQueue,
// 2026-11-10): E144's as read by hand (D: the EXIF init 0x5030b384 and its copy 0x5030b3b9 of 7925 words, the date set
// 0x5030dc6a with the time at +28508, REC_FILE task 31 at 0x503f5dc0 waiting on its queue word 0x60041864, its record
// step's return 0x503f5e05, the post 0x503f1256, the dump 0x503f8314, rec_jpeg_exec 0x503ff3e3 with no header fill,
// HeaderSize's store 0x503fff59, the crop areas 0x503ffa31 and the RAW one 0x50405d8c, the context 0x503f60ff, the
// clock setting 0x500f022e), E148, E139, E134, E137, E142, E140 and E125 as the rule reads them (X: their sessions
// record S2's file natively with them). The version before it (src/fw/facts.mjs recFileInline, 2026-11-11): E130's as
// read by hand (D: REC_FILE task 30 at 0x503d9350 with the start's and the finish's traces in its loop, waiting on its
// queue word 0x60420eae for packets of 284 bytes, its record step's return 0x503d9429 from rec_make_file 0x503d94e1,
// which keeps its file context on its stack and passes it to the recorder's builders, the registration 0x503dfbf1;
// its reply 0x503d5071 before 0x503d94ba; the post 0x503d5134; rec_jpeg_exec 0x503df01e keeping the buffer at +260
// and setting +216 / +220 from the size +264, the header maker's store of 41984 at +256, 0x503df699; the EXIF init
// 0x503035f9 and its copy 0x5030362b of 6580 words, the date set 0x50305c65 with the time at +22708; the clock
// setting 0x500de2c8), E133's and E129's as the rule reads them (X: their sessions record S2's file natively with
// them); E145 (the E144 version's dump with an inlined loop) and E132 (its record step rec_file_destination_record)
// since 2026-11-16, below
// the packet's fields (300 bytes; FileType at +298, on E134, E137 and E125 at +296), rec_jpeg_exec's parts and the
// date set's offsets the eight share (D, the rule's reads)
const QF = (FileType) => ({ pExifParam: 28, HandleTarget: 116, BuffAddr1: 136, BuffSize1: 140, HeaderSize: 176, Status: 192, Mode: 194,
  Media: 198, Media2: 200, RecordDevice: 202, ImgAspect: 283, Free: 286, FileType });
const QJ = (exec, make_image) => ({ exec, make_image, header: 41984, fill: null, fill_return: null, image: { record: null, addr: 180, size: 184 } });
const QD = (format, copy, original) => ({ format, code: 0x4200, copy, original, created: original + 20, modified: 1364 });
// recFileInline's packet (284 bytes; Media2 and RecordDevice not read by its record path) and rec_jpeg_exec's parts
// the three share (D on E130, the rule's reads)
const IF = { pExifParam: 152, HandleTarget: 148, BuffAddr1: 216, BuffSize1: 220, HeaderSize: 256, Status: 14, Mode: 72, Media: 76, Media2: null,
  RecordDevice: null, ImgAspect: 164, Free: 168, FileType: 272 };
const IJ = (exec, make_image) => ({ exec, make_image, header: 41984, fill: null, fill_return: null, image: { record: null, addr: 260, size: 264 } });
const REC_FILE_FOUND = {
  E143: REC_FILE_E143,
  E146: {
    exif: { init: 0x50425815, cflush: 0x5042584E, template: 0x62A9B198, copy: 0x50425851, size: 91704, time: 37452,
      date: { format: 0x5012C051, code: 0x4200, copy: 0x50003844, original: 4089, created: 4109, modified: 1364 },
      tags: { make: 1480, model: 1504, zoom: 4228 }, crop: [40312, 40320], set: 0x5042588C },
    init: 0x50516B8A, task: { id: 27, entry: 0x5051BFA3, flag: 0x600431B0, queue: 0x6004328C, handled: 0x5051C00C },
    packet: { size: 276, post: 0x50516E45, fields: { pExifParam: 20, HandleTarget: 100, BuffAddr1: 132, BuffSize1: 136, HeaderSize: 172,
      Status: 184, Mode: 186, Media: 190, Media2: 192, RecordDevice: 194, ImgAspect: 269, Free: 271, FileType: 273, Command: 36, RecordMediaMode: 267 } },
    jpeg: { make_image: 0x50527C29, header: 41984,
      image: { record: { init: 0x5052B008, bytes: 52, at: 180 }, addr: 8, size: 12 } },
    contexts: [0x62ABB0CC, 0x62ABB128], clock_set: 0x5012BAD8,
  },
  E147: {
    exif: { init: 0x50433AE5, cflush: 0x50433B1E, template: 0x62A97CD4, copy: 0x50433B21, size: 91960, time: 37452,
      date: { format: 0x50135E76, code: 0x4200, copy: 0x5000382D, original: 4089, created: 4109, modified: 1364 },
      tags: { make: 1480, model: 1504, zoom: 4228 }, crop: [40576, 40584], set: 0x50433B5C },
    init: 0x50525C72, task: { id: 27, entry: 0x5052B093, flag: 0x60043122, queue: 0x600431FE, handled: 0x5052B0FC },
    packet: { size: 276, post: 0x50525F2D, fields: { pExifParam: 20, HandleTarget: 100, BuffAddr1: 132, BuffSize1: 136, HeaderSize: 172,
      Status: 184, Mode: 186, Media: 190, Media2: 192, RecordDevice: 194, ImgAspect: 269, Free: 271, FileType: 273, Command: 36, RecordMediaMode: 267 } },
    jpeg: { make_image: 0x50536E37, header: 41984,
      image: { record: { init: 0x5053A22F, bytes: 52, at: 180 }, addr: 8, size: 12 } },
    contexts: [0x62AB7D08, 0x62AB7D64], clock_set: 0x501358FD,
  },
  E144: {
    exif: { init: 0x5030B384, cflush: null, template: 0x620EB760, copy: 0x5030B3B9, size: 31700, time: 28508,
      date: QD(0x500F07A1, 0x50002FFB, 4089), tags: { make: 1480, model: 1504, zoom: 4224 }, crop: [31550, 31558] },
    init: 0x503F0FA9, task: { id: 31, entry: 0x503F5DC0, flag: null, queue: 0x60041864, handled: 0x503F5E05 },
    packet: { size: 300, post: 0x503F1256, fields: QF(298) }, jpeg: QJ(0x503FF3E3, 0x503FF598),
    contexts: [0x62127124], clock_set: 0x500F022E, clock_read: 0x500F024E,
  },
  E148: {
    exif: { init: 0x5030F7EC, cflush: null, template: 0x620EF32C, copy: 0x5030F821, size: 31708, time: 28516,
      date: QD(0x500F07C4, 0x50002FFB, 4089), tags: { make: 1480, model: 1504, zoom: 4224 }, crop: [31558, 31566] },
    init: 0x503F587A, task: { id: 31, entry: 0x503FA688, flag: null, queue: 0x6004187E, handled: 0x503FA6CD },
    packet: { size: 300, post: 0x503F5B27, fields: QF(298) }, jpeg: QJ(0x50403CE6, 0x50403E9B),
    contexts: [0x6212ACF0], clock_set: 0x500F0251, clock_read: 0x500F0271,
  },
  E139: {
    exif: { init: 0x5030881F, cflush: null, template: 0x6212A480, copy: 0x50308851, size: 29068, time: 25868,
      date: QD(0x500F1243, 0x50003022, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [28910, 28918] },
    init: 0x503EE061, task: { id: 30, entry: 0x503F3C67, flag: null, queue: 0x6004165A, handled: 0x503F3CCD },
    packet: { size: 300, post: 0x503EE30A, fields: { ...QF(298), RecordMediaMode: 281 } }, jpeg: QJ(0x503FDF6B, 0x503FE1E2),
    contexts: [0x62165420, 0x6216547C], clock_set: 0x500F0D63, clock_read: 0x500F0D89,
  },
  E134: {
    exif: { init: 0x50323E3F, cflush: null, template: 0x6234109C, copy: 0x50323E71, size: 29068, time: 25868,
      date: QD(0x500EA85D, 0x500029A3, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [28910, 28918] },
    init: 0x50404513, task: { id: 30, entry: 0x50409F07, flag: null, queue: 0x600418D8, handled: 0x50409F6D },
    packet: { size: 300, post: 0x504047BC, fields: { ...QF(296), RecordMediaMode: 281 } }, jpeg: QJ(0x50413E50, 0x504140CD),
    contexts: [0x6237BDB8, 0x6237BE14], clock_set: 0x500EA37D, clock_read: 0x500EA3A3,
  },
  E137: {
    exif: { init: 0x502FA6A5, cflush: null, template: 0x62127E34, copy: 0x502FA6D7, size: 27928, time: 24728,
      date: QD(0x500E21CD, 0x50002A6E, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [27778, 27786] },
    init: 0x503D9F11, task: { id: 30, entry: 0x503DF284, flag: null, queue: 0x60040FAC, handled: 0x503DF2C9 },
    packet: { size: 300, post: 0x503DA1B6, fields: QF(296) }, jpeg: QJ(0x503E7052, 0x503E71F6),
    contexts: [0x621627D8], clock_set: 0x500E1D03, clock_read: 0x500E1D23,
  },
  E142: {
    exif: { init: 0x502E0003, cflush: null, template: 0x6225882C, copy: 0x502E0035, size: 27332, time: 23832,
      date: QD(0x500DB977, 0x50002F2B, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [27180] },
    init: 0x503BF77C, task: { id: 30, entry: 0x503C4216, flag: null, queue: 0x60040D6E, handled: 0x503C425B },
    packet: { size: 300, post: 0x503BFA21, fields: QF(298) }, jpeg: QJ(0x503CBAE9, 0x503CBC50),
    contexts: [0x622930F4], clock_set: 0x500DB40E, clock_read: 0x500DB42E,
  },
  E140: {
    exif: { init: 0x502EE43F, cflush: null, template: 0x622573D0, copy: 0x502EE471, size: 26956, time: 23824,
      date: QD(0x500DB95E, 0x50002F2B, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [26804] },
    init: 0x503CC6BE, task: { id: 30, entry: 0x503D1122, flag: null, queue: 0x60040D40, handled: 0x503D1167 },
    packet: { size: 300, post: 0x503CC963, fields: QF(298) }, jpeg: QJ(0x503D894E, 0x503D8AB5),
    contexts: [0x62291B20], clock_set: 0x500DB3E0, clock_read: 0x500DB400,
  },
  E125: {
    exif: { init: 0x50316724, cflush: null, template: 0x6226330C, copy: 0x50316756, size: 27620, time: 23984,
      date: QD(0x500E5411, 0x50002C11, 1785), tags: { make: 1480, model: 1504, zoom: 1900 }, crop: [27462, 27470] },
    init: 0x503F34CD, task: { id: 31, entry: 0x503F9238, flag: null, queue: 0x6004107C, handled: 0x503F929E },
    packet: { size: 300, post: 0x503F3776, fields: { ...QF(296), RecordMediaMode: 281 } }, jpeg: QJ(0x50402BF6, 0x50402E5A),
    contexts: [0x622713A0, 0x622713FC], clock_set: 0x500E4F49, clock_read: 0x500E4F67,
  },
  E130: {
    exif: { init: 0x503035F9, cflush: null, template: 0x62667FE4, copy: 0x5030362B, size: 26320, time: 22708,
      date: QD(0x500DE798, 0x50002A43, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [] },
    init: 0x503D4EAA, task: { id: 30, entry: 0x503D9350, flag: null, queue: 0x60420EAE, handled: 0x503D9429 },
    packet: { size: 284, post: 0x503D5134, fields: IF }, jpeg: IJ(0x503DF01E, 0x503DF122),
    contexts: null, context: { at: 0x503DFBF1, dcf: 8, fnode: 32 }, reply: { fn: 0x503D5071, from: 0x503D94BA },
    clock_set: 0x500DE2C8, clock_read: 0x500DE2E8,
  },
  E133: {
    exif: { init: 0x502F539F, cflush: null, template: 0x62630628, copy: 0x502F53D1, size: 25780, time: 22736,
      date: QD(0x500D6B21, 0x50002ABD, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [] },
    init: 0x503C9169, task: { id: 30, entry: 0x503CD7C4, flag: null, queue: 0x60420FF8, handled: 0x503CD89D },
    packet: { size: 284, post: 0x503C93F3, fields: IF }, jpeg: IJ(0x503D3776, 0x503D38B5),
    contexts: null, context: { at: 0x503D4473, dcf: 8, fnode: 32 }, reply: { fn: 0x503C9330, from: 0x503CD956 },
    clock_set: 0x500D6651, clock_read: 0x500D6671,
  },
  E129: {
    exif: { init: 0x502D6B27, cflush: null, template: 0x62638004, copy: 0x502D6B59, size: 25700, time: 22116,
      date: QD(0x500EA9AE, 0x50002CA5, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [] },
    init: 0x503A4A7A, task: { id: 30, entry: 0x503A900B, flag: null, queue: 0x60421362, handled: 0x503A90F4 },
    packet: { size: 284, post: 0x503A4D04, fields: IF }, jpeg: IJ(0x503AF13D, 0x503AF25B),
    contexts: null, context: { at: 0x503AFCED, dcf: 8, fnode: 32 }, reply: { fn: 0x503A4C41, from: 0x503A9185 },
    clock_set: 0x500EA4BD, clock_read: 0x500EA4DD,
  },
  // E145, the family's version with its loop inlining the start and the finish (recFileQueue, 2026-11-16), and
  // E132, E130's version recording through rec_file_destination_record (recFileInline, 2026-11-16), as the rules read
  // them (X: their sessions record S2's file natively with them; D: E145's task 30 0x503cf34b with the packet at sp +
  // 8, its record step's return 0x503cf432, its date set 0x502ed923; E132's record step 0x503acf1e calling
  // rec_make_file 0x503acb85 for RecordDevice +82's bit 0 at 0x503ad021, its rec_jpeg_exec 0x503b3092 with the packet
  // in a3)
  E145: {
    exif: { init: 0x502EADC2, cflush: null, template: 0x61CF6B34, copy: 0x502EADF4, size: 28120, time: 24844,
      date: QD(0x500F791D, 0x50002EE6, 4089), tags: { make: 1480, model: 1504, zoom: 4224 }, crop: [] },
    init: 0x503CA061, task: { id: 30, entry: 0x503CF34B, flag: null, queue: 0x60041682, handled: 0x503CF432 },
    packet: { size: 300, post: 0x503CA306, fields: QF(296) }, jpeg: QJ(0x503D68F2, 0x503D6A78),
    contexts: [0x61D31528], clock_set: 0x500F742C, clock_read: 0x500F744C,
  },
  E132: {
    exif: { init: 0x502D8C69, cflush: null, template: 0x6263A2A0, copy: 0x502D8C9E, size: 34180, time: 30336,
      date: QD(0x500EA951, 0x50002CA5, 1785), tags: { make: 1480, model: 1504, zoom: 1920 }, crop: [] },
    init: 0x503A7A67, task: { id: 30, entry: 0x503ACA0E, flag: null, queue: 0x60421412, handled: 0x503ACACD },
    packet: { size: 284, post: 0x503A7CF1, fields: { ...IF, RecordDevice: 82 } }, jpeg: IJ(0x503B3092, 0x503B3204),
    contexts: null, context: { at: 0x503B3CD0, dcf: 8, fnode: 32 }, reply: { fn: 0x503A7C2E, from: 0x503ACB5E },
    clock_set: 0x500EA460, clock_read: 0x500EA480,
  },
  // The E118 family's (src/fw/facts.mjs recFileFrame, 2026-11-11; the header maker's parts recHeader's, below): E122's
  // as read by hand (D: REC's receive 0x5050bbec with HandleTarget's read 0x5050bc20, REC_FILE task 33 at 0x5050ff06
  // with the packet at sp + 4, its queue word 0x60041136, its NoRecord test 0x5050ff2c, its record step's return
  // 0x5050ff44, its Free and Dst tests 0x5050ff4b and its reply's call 0x5050ff66 of 0x5050bb96; the post 0x5050bc4a;
  // rec_jpeg_exec's ImgAspect 0x50515ae1, Size 0x50515b6c and BuffSize1 / BuffAddr1 0x50515ba0; rec_file_record
  // 0x50510091 copying Media and FileType at 0x505100ec and calling the open 0x505162f8 at 0x50510121, the reservation
  // 0x50516481 with its allocation 0x50566a01 at 0x505164bb, the chain write 0x50516511 with its post 0x50516530 and
  // wait 0x5051661b, the entry 0x50516667 and the registration 0x5051679a; REC's init 0x5050b8d0 before REC_MAIN
  // 0x5050b912), E118's and E120's as the rule reads them (X: their sessions record S2's files natively with them; D:
  // E118's task 0x504f651d calling rec_file_destination_record 0x504f6bae, whose RecordDevice +74 bit 0 calls
  // rec_make_file 0x504f65a9 at 0x504f6c2c; E120's task 0x504d082c with the packet at sp + 8 and rec_make_file
  // 0x504d08f7 holding the record's steps itself, the open's calls 0x504d09b8 and 0x504d0c42)
  E122: {
    exif: { init: 0x5052B4D9, cflush: null, template: 0x618BB6B8, copy: 0x5052B50B, size: 22080, time: 18404,
      date: { format: 0x5016841D, code: 0x4200, copy: 0x50002CB7, original: 2313, created: 2333, modified: 1364 }, tags: { make: 1480, model: 1504, zoom: null }, crop: [] },
    init: 0x5050B8D0, task: { id: 33, entry: 0x5050FF06, flag: null, queue: 0x60041136, handled: 0x5050FF44 },
    packet: { size: 216, post: 0x5050BC4A, fields: { pExifParam: 124, HandleTarget: 120, BuffAddr1: 172, BuffSize1: 176, HeaderSize: 196, Status: 14, Mode: 68, Media: 72,
      ImgAspect: 136, Free: 140, FileType: 208, NoRecord: 106, Dst: 76 } },
    jpeg: { exec: 0x50515AB1, make_image: 0x50515C18, make_header: 0x50515CBB, header: 41984, fill: null, fill_return: null, image: { record: null, addr: 200, size: 204 } },
    contexts: null, clock_set: 0x50167F55, clock_read: 0x50167F73, reply: { fn: 0x5050BB96, from: 0x5050FF6B },
    record: { open: 0x505162F8, reserve: 0x50516481, alloc: 0x50566A01, write: 0x50516511, post: 0x50516530, wait: 0x5051661B, entry: 0x50516667, register: 0x5051679A,
      file_queue: 0x600410DE, reply_queue: 0x60041144 },
  },
  E118: {
    exif: { init: 0x50514526, cflush: null, template: 0x618966E8, copy: 0x50514558, size: 20084, time: 18340,
      date: { format: 0x50156E5D, code: 0x4200, copy: 0x50002CB0, original: 2313, created: 2333, modified: 1364 }, tags: { make: 1480, model: 1504, zoom: null }, crop: [] },
    init: 0x504F1516, task: { id: 33, entry: 0x504F651D, flag: null, queue: 0x60041122, handled: 0x504F6561 },
    packet: { size: 280, post: 0x504F1892, fields: { pExifParam: 188, HandleTarget: 184, BuffAddr1: 236, BuffSize1: 240, HeaderSize: 260, Status: 14, Mode: 68, Media: 72,
      RecordDevice: 74, ImgAspect: 200, Free: 204, FileType: 272, NoRecord: 106, Dst: 76 } },
    jpeg: { exec: 0x504FE72D, make_image: 0x504FE899, make_header: 0x504FE93E, header: 41984, fill: null, fill_return: null, image: { record: null, addr: 264, size: 268 } },
    contexts: null, clock_set: 0x50156995, clock_read: 0x501569B3, reply: { fn: 0x504F17DE, from: 0x504F6588 },
    record: { open: 0x504FEE8D, reserve: 0x504FF01A, alloc: 0x50556307, write: 0x504FF0AA, post: 0x504FF0C9, wait: 0x504FF1B6, entry: 0x504FF202, register: 0x504FF349,
      file_queue: 0x600410CA, reply_queue: 0x60041130 },
  },
  E120: {
    exif: { init: 0x504ED722, cflush: null, template: 0x618943FC, copy: 0x504ED754, size: 20004, time: 18284,
      date: { format: 0x50152BF8, code: 0x4200, copy: 0x50002CD9, original: 2313, created: 2333, modified: 1364 }, tags: { make: 1480, model: 1504, zoom: null }, crop: [] },
    init: 0x504CBA9E, task: { id: 33, entry: 0x504D082C, flag: null, queue: 0x60041088, handled: 0x504D08AF },
    packet: { size: 280, post: 0x504CBE1A, fields: { pExifParam: 188, HandleTarget: 184, BuffAddr1: 236, BuffSize1: 240, HeaderSize: 260, Status: 14, Mode: 68, Media: 72,
      ImgAspect: 200, Free: 204, FileType: 272, NoRecord: 106, Dst: 76 } },
    jpeg: { exec: 0x504D7D1D, make_image: 0x504D7E89, make_header: 0x504D7F2E, header: 41984, fill: null, fill_return: null, image: { record: null, addr: 264, size: 268 } },
    contexts: null, clock_set: 0x50152730, clock_read: 0x5015274E, reply: { fn: 0x504CBD66, from: 0x504D08D0 },
    record: { open: 0x504D842F, reserve: 0x504D85BC, alloc: 0x5052E7CE, write: 0x504D864C, post: 0x504D866B, wait: 0x504D8758, entry: 0x504D87A4, register: 0x504D88D9,
      file_queue: 0x60041030, reply_queue: 0x60041096 },
  },
};
// The play module's start and view decode (play.tasks, play.decode; src/fw/facts.mjs playTasks, playDecode), where
// recFile reads REC_FILE's parts: E143's as src/lab/playmod.mjs gave them by hand before the rules (D), E146's and
// E147's as read in their code (D, 2026-11-22: USTART5's starts E146 0x501f0514.. / E147 0x501f82e4.., each
// `movhu (W),d0; exth d0; call OlyTaSt` and the log of the task's name; the issue's calls E146 0x518c2dce / 0x518c3180,
// E147 0x518cacb3 / 0x518cb065, the wait after each with the block's `mov 0x62d3b914,a0` (E146) between the play
// module's traces; the request builder's stores E146 0x518c2f2e (`add 36,a2`), 0x518c2fd3, 0x518c2fdb, 0x518c3026:
// a 64-bit source address and the fields after it 8 bytes on; 2026-12-14, docs/hle-gaps/4.1.md 4.1.49: the
// destination's x and y offsets, `movhu d0,(G + 8,An)` and `movhu d1,(G + 10,An)` after its size, E143 0x518b4687 /
// 0x518b4697, E146 0x518c3065 / 0x518c3073, E147 the same form). The bodies before the OM-1 (D, 2026-12-25;
// docs/model-survey.md finding 193): the id words from each start sequence, the issue and the wait and their callers from
// a scan of the calls, the fields from the builders of E144 (0x514b4000..0x514b4138), E130, E145 and E129; on the E118
// family four tasks and no such request. dht: the header maker's DHT segment, the same 420 bytes once in each image (X)
const playTasksAt = (main) => [[main, 'PLAY_MAIN'], [main - 2, 'PLAY_LOAD'], [main - 4, 'PLAY_IMAGE'], [main + 2, 'PLAY_SOUND']];
const PLAY_FOUND = {
  E143: { dht: 0x60626338, tasks: [[0x60042D58, 'PLAY_MAIN'], [0x60042D56, 'PLAY_LOAD'], [0x60042D54, 'PLAY_IMAGE'], [0x60042D5A, 'PLAY_SOUND'], [0x60042E12, 'PLAY_DECODE'], [0x60042E14, 'PLAY_LOADDRAW']],
    decode: { issue: 0x5048F331, issue_from: [0x518B4476, 0x518B4792], wait: 0x5048F6E4, wait_from: [0x518B4484, 0x518B47A0],
      request: { src: 0, format: 8, width: 12, height: 14, area_width: 16, area_height: 18, work: 28, bytes: 36 }, dest: { addr: 0, format: 8, pitch: 10, width: 12, height: 14, x: 16, y: 18 } } },
  E146: { dht: 0x6060ED90, tasks: [[0x60042D80, 'PLAY_MAIN'], [0x60042D7E, 'PLAY_LOAD'], [0x60042D7C, 'PLAY_IMAGE'], [0x60042D82, 'PLAY_SOUND'], [0x60042E3A, 'PLAY_DECODE'], [0x60042E3C, 'PLAY_LOADDRAW']],
    decode: { issue: 0x50481950, issue_from: [0x518C2DD5, 0x518C3187], wait: 0x50481D2A, wait_from: [0x518C2E0A, 0x518C31BC],
      request: { src: 0, format: 16, width: 20, height: 22, area_width: 24, area_height: 26, work: 36, bytes: 48 }, dest: { addr: 0, format: 16, pitch: 18, width: 20, height: 22, x: 24, y: 26 } } },
  E147: { dht: 0x6062A5E0, tasks: [[0x60042D00, 'PLAY_MAIN'], [0x60042CFE, 'PLAY_LOAD'], [0x60042CFC, 'PLAY_IMAGE'], [0x60042D02, 'PLAY_SOUND'], [0x60042DBA, 'PLAY_DECODE'], [0x60042DBC, 'PLAY_LOADDRAW']],
    decode: { issue: 0x50490246, issue_from: [0x518CACBA, 0x518CB06C], wait: 0x50490620, wait_from: [0x518CACEF, 0x518CB0A1],
      request: { src: 0, format: 16, width: 20, height: 22, area_width: 24, area_height: 26, work: 36, bytes: 48 }, dest: { addr: 0, format: 16, pitch: 18, width: 20, height: 22, x: 24, y: 26 } } },
  ...Object.fromEntries([
    ['E144', 0x60041366, 0x6004142E, 0x5036209B, 0x503623E8, 0x514B3F03, 0x514B41DA, 0x60519888],
    ['E148', 0x6004137E, 0x60041446, 0x50366B11, 0x50366E5E, 0x514B630A, 0x514B65E1, 0x6051E4C8],
    ['E139', 0x60041178, 0x60041240, 0x5035DD5A, 0x5035E0A7, 0x5146283B, 0x51462B12, 0x604E94D4],
    ['E134', 0x600413E0, 0x600414AE, 0x50378954, 0x50378CA1, 0x514A78FC, 0x514A7C0F, 0x605014D0],
    ['E137', 0x60040B44, 0x60040C12, 0x503500E3, 0x50350430, 0x51296B87, 0x51296E9A, 0x604E2708],
    ['E142', 0x60040910, 0x600409D4, 0x50331B9C, 0x50331EE9, 0x50C4D20D, 0x50C4D4E4, 0x604DA7E0],
    ['E140', 0x600408E4, 0x600409A8, 0x5033F9F8, 0x5033FD45, 0x50C4AED4, 0x50C4B1AB, 0x604DC170],
    ['E125', 0x60040C2A, 0x60040CFA, 0x5036C243, 0x5036C590, 0x50CA7858, 0x50CA7B6B, 0x604FBEB4],
    ['E145', 0x600411E8, 0x600412AA, 0x50344979, 0x50344CD4, 0x50B82D33, 0x50B8305A, 0x604A158C],
    ['E133', 0x60420BBC, 0x60420C88, 0x5034BF20, 0x5034C26D, 0x50BD3E69, 0x50BD417C, 0x608B0248],
    ['E130', 0x60420A78, 0x60420B44, 0x50359B98, 0x50359EE5, 0x50BB98D3, 0x50BB9BE6, 0x608B9548],
    ['E129', 0x60420EE0, 0x60420FA8, 0x5032CE7E, 0x5032D1CB, 0x50B557A7, 0x50B55AA9, 0x6084C078],
    ['E132', 0x60420F88, 0x60421050, 0x5032FC5B, 0x5032FFA8, 0x50B586CC, 0x50B589DF, 0x608580D4],
  ].map(([code, main, decode, issue, wait, from1, from2, dht]) => [code, { dht, tasks: [...playTasksAt(main), [decode, 'PLAY_DECODE'], [decode + 2, 'PLAY_LOADDRAW']],
    decode: { issue, issue_from: [from1, from2], wait, wait_from: [from1 + 14, from2 + 14],
      request: { src: 0, format: 8, width: 12, height: 14, area_width: 16, area_height: 18, work: 28, bytes: 36 }, dest: { addr: 0, format: 8, pitch: 10, width: 12, height: 14, x: 16, y: 18 } } }])),
  ...Object.fromEntries([['E118', 0x60040CFA, 0x60645B38], ['E122', 0x60040D0E, 0x60641134], ['E120', 0x60040C6E, 0x60618B0C]].map(([code, main, dht]) => [code, { dht, tasks: playTasksAt(main), decode: undefined }])),
};
// The slideshow's two fade tasks (play_effects; src/fw/facts-play.mjs effectTasks; docs/model-survey.md finding 223) on
// the bodies whose decode runs on the older block: EFFECT's queue word, then EFFECT_EXE's and EFFECT's inits and id words
const PLAY_EFFECTS_FOUND = Object.fromEntries([
  ['E125', 0x60041106, 0x50CB58C2, 0x60040C6A, 0x50CB48AB, 0x60040C68],
  ['E129', 0x604213EC, 0x50B62FE3, 0x60420F20, 0x50B6200D, 0x60420F1E],
  ['E130', 0x60420F36, 0x50BC7C3C, 0x60420AB8, 0x50BC6C5E, 0x60420AB6],
  ['E132', 0x6042149C, 0x50B65D30, 0x60420FC8, 0x50B64D5A, 0x60420FC6],
  ['E133', 0x60421080, 0x50BE236F, 0x60420BFC, 0x50BE1391, 0x60420BFA],
  ['E134', 0x60041960, 0x50CB113B, 0x60041420, 0x50CB0124, 0x6004141E],
  ['E137', 0x60041036, 0x50C16446, 0x60040B84, 0x50C1542F, 0x60040B82],
  ['E139', 0x600416E2, 0x50C6E8E9, 0x600411B8, 0x50C6D8D2, 0x600411B6],
  ['E140', 0x60040DC8, 0x50C59332, 0x60040924, 0x50C5831B, 0x60040922],
  ['E142', 0x60040DF6, 0x50C5B673, 0x60040950, 0x50C5A65C, 0x6004094E],
  ['E144', 0x600418EC, 0x50CC1E8D, 0x600413A6, 0x50CC0E76, 0x600413A4],
  ['E145', 0x6004170C, 0x50B904D7, 0x60041228, 0x50B8F4C8, 0x60041226],
  ['E148', 0x60041906, 0x50CC1E2C, 0x600413BE, 0x50CC0DC3, 0x600413BC],
].map(([code, queue, exe, exeId, effect, effectId]) => [code, { tasks: [[exe, exeId, 'EFFECT_EXE'], [effect, effectId, 'EFFECT']], queue }]));
// The init of the application's event ring and its size's address (event_ring; src/fw/facts-play.mjs eventRing; finding
// 223), on the same bodies
const EVENT_RING_FOUND = Object.fromEntries([
  ['E125', 0x502D79F0, 0x6225926C],
  ['E129', 0x502981D8, 0x6262DF60],
  ['E130', 0x502C7F7C, 0x6265DEE0],
  ['E132', 0x50298872, 0x626300F4],
  ['E133', 0x502B7783, 0x626264D8],
  ['E134', 0x502E5AA8, 0x62336138],
  ['E137', 0x502C2E62, 0x6211DE90],
  ['E139', 0x502CAFFE, 0x6211F3E4],
  ['E140', 0x502B80A7, 0x6224CBAC],
  ['E142', 0x502A9065, 0x6224DC08],
  ['E144', 0x502CD84E, 0x620DF77C],
  ['E145', 0x502A8DE7, 0x61CEB750],
  ['E148', 0x502D0C66, 0x620E22F8],
].map(([code, init, size]) => [code, { init, size }]));
// REC_IMAGE's task natively (rec_image; src/fw/facts.mjs recImage), where recFile reads REC_FILE's parts: E143's as
// src/lab/rec.mjs gave them by hand before the rule (REC_IMAGE_E143, D), E146's and E147's as read in their code (D,
// 2026-11-10: REC_IMAGE task 28 at E146 0x5051ee03 / E147 0x5052def3 reading the queue word 0x6004328e / 0x60043200
// and calling the image record's init, E146 0x5051ee45; REC's shared init E146 0x5052c2e8 binding REC_FILE's flag at
// 0x5052c3d8, its done byte set at 0x5052c42b; the image library's init E146 0x5045f14f, the unit's init 0x504fe0d8;
// REC_FILE's handler E146 0x5051c153 replying at 0x5051c20d; TAKE's fills E146 0x503bc653..0x503bc6c5 and 0x503bc962
// with the settings read 0x500423e1, at E143's offsets less 348; X: their sessions make S2's picture in REC_IMAGE's
// task with them; 2026-11-14, D: the picture mode's fill on the three, the same form, and the code's and the art
// parameter's, at the offsets CreateParam's format helper adds), on the other bodies recFile reads no REC_FILE: E144's, E148's and E139's by the
// second form, recImageQueue (D, 2026-12-24: E144's as read in its code, the task 32 at 0x503f89f8, its queue's read
// 0x503f8a06, REC_FILE's reply 0x503f5e21, TAKE's fills 0x502a753d..0x502a7810; E148's and E139's the same forms at
// their offsets, E139's fills calling the settings read themselves; docs/model-survey.md finding 177), and E145's,
// E129's and E132's (D: the tasks 31, their loops' receives 0x503d0aa4, 0x503a99da and 0x503ad5fe, REC_FILE's replies
// 0x503cf4fb, 0x503a9180 and 0x503acb59, the last two with Dst's test before them, TAKE's fills E145
// 0x50285909..0x50285bf9, E129 0x50274792..0x50274a6c, E132 0x502748c3..0x50274bb3; finding 186), and since 2026-12-26
// the ten others' (D, as read in their code before the rule read them: the tasks' packets at sp + 4, 12 or 16, the
// loops' receives E134 0x5040d69c, E142 0x503c5d56, E125 0x503fc736, E130 0x503d9d18, E118 0x504f7719, TAKE's fills
// E142 0x502880c0..0x5028815a, E130 0x502a419e..0x502a4238, E118 0x5021eb5b..0x5021ebf5; finding 196). S-JPEGENC's
// points (encode, 2026-11-11): E143's as src/lab/rec.mjs gave them by hand before the rule (D), E146's and E147's as
// read in their code (D: rec_jpeg_make_image E146 0x50527c29 / E147 0x50536e37 calling CreateParam, the create,
// ImageParam 0x5051f7c2 / 0x5052e8b2, the run, Jpeg_Result and the release, the create's handle stored through the
// image record, `mov (180,a3),a1; mov d0,(a1)`, ImageParam's call of the parameter set E146 0x5051ff50 / E147
// 0x5052f03f). The ISO converter (iso, 2026-12-14; docs/hle-gaps/4.3.md 4.3.56): E143's 0x50590ca6
// (rec_bracket_after_trig 0x5053bfe2's calls 0x5053c018 and 0x5053c047, D), E146's and E147's as read in their code (D:
// the same 19-byte function, a table lookup through the call after its `exth d0`, E146 0x50571b2b / E147 0x50581f24,
// the places bin/xto.mjs pairs E143's at)
const REC_IMAGE_FOUND = {
  E143: REC_IMAGE_E143,
  E146: { task: { id: 28, entry: 0x5051EE03, queue: 0x6004328E }, shared: { init: 0x5052C2E8, done: 0xA332B8F1 },
    imgpro: [0x5047E67F, 0x5047DC11, 0x504FE0D8], reply: { fn: 0x50516D81, from: 0x5051C212 }, alive: 0, settings: 0x500423E1,
    take: [[35217, 37726, 2], [38737, 37728, 2], [38769, 37730, 2], [38785, 37732, 2], [40401, 37738, 1], [12417, 37774, 1],
      [38017, 37689, 1, 6, 40209], [49169, 37660, 2], [17601, 38224, 1]],
    encode: { set_call: 0x5051FF50, set: 0x50484597, run: 0x5051F653, result: 0x5051FF9A, release: 0x50520568, id: 0, packet: 24 },
    iso: 0x50571B2B },
  E147: { task: { id: 28, entry: 0x5052DEF3, queue: 0x60043200 }, shared: { init: 0x5053B50F, done: 0xA3322075 },
    imgpro: [0x5048CF75, 0x5048C507, 0x5050D1AA], reply: { fn: 0x50525E69, from: 0x5052B302 }, alive: 0, settings: 0x50042360,
    take: [[35217, 37726, 2], [38737, 37728, 2], [38769, 37730, 2], [38785, 37732, 2], [40401, 37738, 1], [12417, 37774, 1],
      [38017, 37689, 1, 6, 40209], [49169, 37660, 2], [17601, 38224, 1]],
    encode: { set_call: 0x5052F03F, set: 0x50492DE6, run: 0x5052E743, result: 0x5052F089, release: 0x5052F657, id: 0, packet: 24 },
    iso: 0x50581F24 },
  ...Object.fromEntries([
    ['E144', { id: 32, entry: 0x503F89F8, queue: 0x60041866 }, { fn: 0x503F1192, from: 0x503F5E26 }, 0x5003EA6D, 28764],
    ['E148', { id: 32, entry: 0x503FD2C0, queue: 0x60041880 }, { fn: 0x503F5A63, from: 0x503FA6EE }, 0x5003EA89, 28772],
    ['E139', { id: 31, entry: 0x503F74B1, queue: 0x6004165C }, { fn: 0x503EE246, from: 0x503F3CEE }, 0x5003EA7C, 26124],
    ['E145', { id: 31, entry: 0x503D0A8E, queue: 0x60041684 }, { fn: 0x503CA242, from: 0x503CF500 }, 0x5003DDD3, 25100, 96],
    ['E129', { id: 31, entry: 0x503A99C4, queue: 0x60421364 }, { fn: 0x503A4C41, from: 0x503A9185, dst: 84 }, 0x5003E656, 22372, 96],
    ['E132', { id: 31, entry: 0x503AD5E8, queue: 0x60421414 }, { fn: 0x503A7C2E, from: 0x503ACB5E, dst: 84 }, 0x5003E623, 30592, 96],
    ['E134', { id: 31, entry: 0x5040D686, queue: 0x600418DA }, { fn: 0x504046F8, from: 0x50409F8E }, 0x5004025E, 26124],
    ['E137', { id: 31, entry: 0x503E0D91, queue: 0x60040FAE }, { fn: 0x503DA0F2, from: 0x503DF2EA }, 0x5003BE4B, 24984],
    ['E142', { id: 31, entry: 0x503C5D37, queue: 0x60040D70 }, { fn: 0x503BF95D, from: 0x503C427C }, 0x5003E951, 24090, 94],
    ['E140', { id: 31, entry: 0x503D2BB4, queue: 0x60040D42 }, { fn: 0x503CC89F, from: 0x503D1188 }, 0x5003E94F, 24082, 94],
    ['E125', { id: 32, entry: 0x503FC717, queue: 0x6004107E }, { fn: 0x503F36B2, from: 0x503F92BF }, 0x5003D6AF, 24240],
    ['E130', { id: 31, entry: 0x503D9CF9, queue: 0x60420EB0 }, { fn: 0x503D5071, from: 0x503D94BA, dst: 84 }, 0x5003E388, 22964, 96],
    ['E133', { id: 31, entry: 0x503CE195, queue: 0x60420FFA }, { fn: 0x503C9330, from: 0x503CD956, dst: 84 }, 0x5003E60B, 22992, 96],
    ['E118', { id: 34, entry: 0x504F76FA, queue: 0x60041124 }, { fn: 0x504F17DE, from: 0x504F6588, dst: 76 }, 0x50055BA6, 18540, 86, 40],
    ['E120', { id: 34, entry: 0x504D1319, queue: 0x6004108A }, { fn: 0x504CBD66, from: 0x504D08D0, dst: 76 }, 0x50055B64, 18484, 86, 40],
    ['E122', { id: 34, entry: 0x50510A9F, queue: 0x60041138 }, { fn: 0x5050BB96, from: 0x5050FF6B, dst: 76 }, 0x500540CE, 18632, 86, 40],
  ].map(([code, task, reply, settings, b, x = 100, a = 48]) => [code, { task, shared: null, imgpro: null, reply, alive: 0, settings,
    take: [[35217, b, 2], [38737, b + 2, 2], [38769, b + 4, 2], [38785, b + 6, 2], [40401, b + 12, 1], [12417, b + a, 1],
      [35841, b - 3, 1], [38753, b - 2, 1], [40426, b + 14, 2], [41034, b + x, 2]], sv: b + x + 2, encode: null }])),
};
// a byte of a form recImageQueue takes, changed, and what the rule says of it ('none': not read), on each of the ten
// bodies finding 196 added: the opening's packet place (E142, E125: the add into the other register), the inlined
// finish's clear of pAlive (E140, E137), takepic's copy of the exposed Sv (E134, E125; E118's from +6), StlRdy1's fill
// of it (E118), the ISO count's test against d3 and d3's 1 (E133, E130), the fill's `mov d2,a0` (E118), the aspect's
// store (E122) and the reply's `mov a2,a0` (E120)
const REC_IMAGE_CHANGED = {
  E134: [[0x502BCBDF, 0x0A, /0 copies of the exposure record's Sv/]],
  E142: [[0x503C5D42, 0x22, /^none$/]],
  E140: [[0x503D2DCE, 0x5D, /1 traces of rec_make_image_finish and 0 clears/]],
  E137: [[0x503E1079, 0x5D, /1 traces of rec_make_image_finish and 0 clears/]],
  E125: [[0x503FC722, 0x23, /^none$/], [0x502B2098, 0x0A, /0 copies of the exposure record's Sv/]],
  E130: [[0x503D68F7, 0x02, /compares the ISO count with d3, which it does not keep at 1/]],
  E133: [[0x503CAD1D, 0xAD, /has no bracket test/]],
  E118: [[0x50213AB1, 0x08, /0 copies of the exposure record's Sv/], [0x50222C4F, 0x08, /0 fills of its \+6 from setting 41034/], [0x5021EB86, 0xE9, /0 fills of the record's \+18540/]],
  E120: [[0x504D08C8, 0x99, /ends 0 times in the tests of Free \(sp \+ 212\)/]],
  E122: [[0x5050D188, 0x51, /sets ImgAspect \(\+136\) from no record field/]],
};
// TAKE's request protocol (take_requests; src/fw/facts.mjs takeRequests) where recFile reads: E143's as S-MODPOST's
// and S-TAKERDY's E143 lists use it (src/lab/camapp.mjs MODPOST_E143's API_POST and TAKE_SEND, TAKERDY_E143's event
// and offsets; D, docs/hle-gaps/4.1.md 4.1.11, 4.1.12), E146's and E147's as read in their code by hand (D, 2026-11-13:
// the API's direct post E146 0x503e8038 / E147 0x503f5d3e calling OlyQeWr, E146's 0x5002c1cb, at +36; TAKE's send E146
// 0x502e635e / E147 0x502f7c24 at +10; the take API's control 0x40 `mov 5,a0` at E146 0x504137fb / E147 0x5042191a;
// TAKE_FUNC 29's sender E146 0x5039fb54 / E147 0x503a9c28 with `mov 29,d0` and its parameter's mov imm32; TAKE_MAIN's
// keep `mov (4,a2),d1` at E146 0x503c2f69 / E147 0x503cce7c and its event's `mov 0x04080032,d1` at E146 0x503c3a52 /
// E147 0x503cd965; E147's TAKE_MAIN state table 0x605b1510 with E143's commands state by state). E144, E148, E139 and
// E134, the bodies before the OM-1 on which TAKE's whole protocol reads (takeProtocol; D, docs/model-survey.md finding
// 192): the API's direct post E144 0x502ce2a3, TAKE's send 0x502170a3, TAKE_FUNC 29's sender with an imm16 for the
// packet's kind byte at E144 0x5028ecb5, E148 0x5028e7fc, E139 0x50289a65, the keep E144 0x502acd62, E148 0x502acc1b,
// E139 0x502a755a, the event's post E144 0x502ad815
const TAKE_REQUESTS_FOUND = {
  E143: TAKE_REQUESTS_E143,
  E146: { api_post: 0x503E8063, take_send: 0x502E636F, control_post: 5, func29: { command: 29, param: 0x62A6A23A }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E147: { api_post: 0x503F5D69, take_send: 0x502F7C35, control_post: 5, func29: { command: 29, param: 0x62A67F9A }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E144: { api_post: 0x502CE2CE, take_send: 0x502170B4, control_post: 5, func29: { command: 29, param: 0x620C808C }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E148: { api_post: 0x502D16E6, take_send: 0x50219E00, control_post: 5, func29: { command: 29, param: 0x620C90A4 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E139: { api_post: 0x502CBA47, take_send: 0x502183D0, control_post: 5, func29: { command: 29, param: 0x62107588 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E134: { api_post: 0x502E64F1, take_send: 0x502199E0, control_post: 5, func29: { command: 29, param: 0x6231E500 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E137: { api_post: 0x502C383D, take_send: 0x50206CD6, control_post: 5, func29: { command: 29, param: 0x621079D2 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E142: { api_post: 0x502A9AAE, take_send: 0x501EBEA5, control_post: 5, func29: { command: 29, param: 0x62235242 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E140: { api_post: 0x502B8AF0, take_send: 0x501EB9A9, control_post: 5, func29: { command: 29, param: 0x62235102 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E125: { api_post: 0x502D8340, take_send: 0x5022E94E, control_post: 5, func29: { command: 29, param: 0x62242CA2 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E145: { api_post: 0x502A9813, take_send: 0x501F40B5, control_post: 5, func29: { command: 29, param: 0x61CD50C2 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E133: { api_post: 0x502B815E, take_send: 0x501F9D6D, control_post: 5, func29: { command: 29, param: 0x626154F2 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E130: { api_post: 0x502C8957, take_send: 0x50208FFF, control_post: 5, func29: { command: 29, param: 0x6264CEE6 }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E129: { api_post: 0x50298BB3, take_send: 0x501F1A26, control_post: 5, func29: { command: 29, param: 0x626193DE }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  E132: { api_post: 0x5029924D, take_send: 0x501F1ADE, control_post: 5, func29: { command: 29, param: 0x6261B4FA }, kind_at: 8, queue_at: 4, event: 0x04080032 },
  // (the E118 family by takeProtocolOld, facts-takeask.mjs: the take API's packet has its queue at +4 and its kind at +8,
  // E122 0x502ed569, 0x502ed661, and TAKE_FUNC 29 has no sender; docs/model-survey.md finding 216)
  ...Object.fromEntries([['E118', 0x502B4A70], ['E120', 0x502A93E9], ['E122', 0x502CDD23]].map(([code, api_post]) => [code,
    { api_post, take_send: null, control_post: 5, func29: null, kind_at: 8, queue_at: 4, event: 0x04080032 }])),
};
// the bodies before the OM-1 with TAKE's whole protocol
const OLD_TAKE = ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E133', 'E130', 'E129', 'E132'];
// and those whose TAKE has forms of its own (facts-takeask.mjs)
const FAMILY_TAKE = ['E118', 'E120', 'E122'];
// TAKE's take-complete event (take_complete; src/fw/facts.mjs takeComplete) where recFile reads: E143's as S-TAKECMPL's
// E143 value (src/lab/camapp.mjs TAKECMPL_E143; D, docs/hle-gaps/4.1.md 4.1.17), E146's and E147's as read in their code
// by hand (D, 2026-12-02, docs/hle-gaps/4.1.md 4.1.19): StlEnd2's post `mov 0,a0; mov (W),d0; mov 0x04080033,d1; call`
// at E146 0x503b4884 / E147 0x503beae9, and Standby's `cmp 11,d0; beq; cmp 18,d0; beq; jmp; mov (4,a3),d0; mov
// 0,a0; mov d0,(W)` at E146 0x503b8025 / E147 0x503c22b5, W E146 0x62a78e60 / E147 0x62a7509c in both
const TAKE_COMPLETE_FOUND = {
  E143: TAKE_COMPLETE_E143,
  E146: { event: 0x04080033, queue_at: 4 },
  E147: { event: 0x04080033, queue_at: 4 },
  ...Object.fromEntries([...OLD_TAKE, ...FAMILY_TAKE].map((code) => [code, { event: 0x04080033, queue_at: 4 }])),
};
// TAKE_FOCUS's AF result (af_result; src/fw/facts.mjs afResult) and REC_IMAGE's take-free event (take_free;
// takeFree) where recFile reads: E143's as S-AFRESULT's and S-TAKEFREE's E143 values (docs/hle-gaps/4.1.md 4.1.18,
// 4.1.19), E146's and E147's as read in their code by hand (D, 2026-12-03, docs/hle-gaps/4.1.md 4.1.21): the AF
// library's result callback publishes `mov 0x04040024,d0; clr d1; call` at E146 0x509c6e5c / E147 0x509cbbcd and
// `mov 0x04040025,d0; clr d1; call` at E146 0x509c6e86 / E147 0x509cbbf7, both to the system's publish (E146
// 0x50025153, E147 0x500250d2); REC_MAIN's receive copies the parameter block's 15 words from +8 to the packet's +40
// (E146 0x505171eb..0x505171f9, E147 the same form) and +86 to the packet's +196 (E146 0x50517291..0x50517296), the
// still handler sets HandleTarget +100 from +40 (E146 0x5051782f, E147 0x50526915), and REC_IMAGE publishes
// 0x040800f0 with HandleTarget where +196 is set (E146 0x5051f3e2..0x5051f465, E147 0x5052e4d2..0x5052e555)
const AF_RESULT_FOUND = { E143: AF_RESULT_E143, ...Object.fromEntries(['E146', 'E147', ...OLD_TAKE, ...FAMILY_TAKE].map((code) => [code, { ok: 0x04040024, ng: 0x04040025 }])) };
// the ids of the sequence parts' focus-mode test (half_af; src/fw/facts.mjs halfAf) on every body: E143's as
// HALF_AF's values (docs/hle-gaps/4.3a.md 4.3.8), E146's and E147's as read in their code by hand (D, 2026-12-03,
// docs/hle-gaps/4.1.md 4.1.24): the test E146 0x50cddf7b / E147 0x50ce91e3 reads the property 25 through E146
// 0x503ea5ec / E147 0x503f82f5 and the settings `mov 1933 / 2092 / 1934,d0` (E146) and `mov 1961 / 2120 / 1962,d0`
// (E147) through the setting getter E146 0x503c53db / E147 0x503cf37d; the star-mode test E146 0x50bda14c / E147
// 0x50beaed7 reads the store's 25 and compares 11 and 12. The names are the bodies' own (src/fw/setnames.mjs: E147's
// 1961 MODE_HALF_RELEASE_AF_SAF, 1962 MODE_HALF_RELEASE_AF_CAF, 2120 MODE_START_STAR_AF; X)
const HALF_AF_FOUND = { E143: HALF_AF_E143, E146: { prop: 25, store: 25, star: [11, 12], saf: 1933, caf: 1934, star_start: 2092 },
  E147: { prop: 25, store: 25, star: [11, 12], saf: 1961, caf: 1962, star_start: 2120 },
  E148: { prop: 25, store: 25, star: [11, 12], saf: 1961, caf: 1962, star_start: 2120 },
  // by the AF lock mode (docs/model-survey.md finding 200, the 15 images read by hand there): the method E144 0x50a2a821,
  // E139 0x509e1195, the test E144 0x50a2a9ed, E139 0x509e1361; of the 13 others E134 0x509fa7b6 and 0x509fa94b
  E144: { prop: 25, lock_saf: 66, lock_caf: 67, store: 25, star: [11, 12], lock_star: 1842, half: 1613 },
  E139: { prop: 25, lock_saf: 66, lock_caf: 67, store: 25, star: [11, 12], lock_star: 1841, half: 1612 },
  ...Object.fromEntries(['E134', 'E137', 'E125', 'E142', 'E140', 'E130', 'E133', 'E129', 'E132', 'E145', 'E118', 'E120', 'E122'].map((code) => [code, { prop: 25, lock_saf: 66, lock_caf: 67 }])) };
// (E144's publish 0x503f8ed0, E148's 0x503fd798, E139's 0x503f7a49, E137's 0x503e124d; the block's copy E144 0x503f1553, E148 0x503f5e24,
// E139 0x503ee9ae, whose flag goes through a stack slot filled from +86 at 0x503ee6dd; D. The four whose block has 9
// handles have the flag at +62)
const TAKE_FREE_FOUND = { E143: TAKE_FREE_E143, ...Object.fromEntries(['E146', 'E147', ...OLD_TAKE].map((code) => [code,
  { command: 16, handle_at: 8, flag_at: ['E133', 'E130', 'E129', 'E132'].includes(code) ? 62 : 86, event: 0x040800F0 }])),
  // (the E118 family's nine handles at +4 and its other fields, by the names in REC_MAIN's trace: finding 216; its
    // publish E118 0x504f7af5, E120 0x504d166f, E122 0x50510de4)
  ...Object.fromEntries(FAMILY_TAKE.map((code) => [code, { command: 16, handle_at: 4, flag_at: 50, event: 0x040800F0,
    block: [[72, 40], [84, 48], [86, 50], [88, 52], [90, 54], [94, 56], [98, 60], [102, 64], [124, 74]] }])) };
// what comes with that protocol: MM's bank 0x0e (view_bank; viewBank; D: E144 0x503ec045, E139 0x503e918a, E118 0x50510081,
  // E120 0x504e931b, E122 0x50526fa0) and
// SERV_MAIN (serv_main; servMain; D: E144 0x50779b3f, E139 0x50740f8c)
const VIEW_BANK_FOUND = { ...Object.fromEntries(['E144', 'E148', 'E137', 'E142', 'E140', 'E145'].map((code) => [code, { base: 0xDE450800, size: 0x3F4800, count: 2 }])),
  ...Object.fromEntries(['E139', 'E134', 'E125'].map((code) => [code, { base: 0xF88F3C00, size: 0x1101C00, count: 2 }])),
  ...Object.fromEntries([['E133', 0xBDB543C0], ['E130', 0xBDB543C0], ['E129', 0xBDAC23C0], ['E132', 0xBDA8E3C0], ['E118', 0xBDC943C0], ['E120', 0xBDC943C0], ['E122', 0xADC943C0]].map(([code, base]) => [code, { base, size: 0x3F4800, count: 2 }])) };
const SERV_MAIN_FOUND = { E144: { init: 0x50779B3F, task: 0x50779B5D }, E148: { init: 0x50775AEB, task: 0x50775B09 },
  E139: { init: 0x50740F8C, task: 0x50740FAA }, E134: { init: 0x5074AA04, task: 0x5074AA22 }, E137: { init: 0x506F8FF4, task: 0x506F9012 },
  E142: { init: 0x506B769F, task: 0x506B76BD }, E140: { init: 0x506B70FF, task: 0x506B711D },
  E125: { init: 0x506F22C5, task: 0x506F22E3 }, E145: { init: 0x505C9A7F, task: 0x505C9A9D },
  E133: { init: 0x5066354E, task: 0x5066356C }, E130: { init: 0x50670FE2, task: 0x50671000 },
  E129: { init: 0x5059A0C9, task: 0x5059A0E7 }, E132: { init: 0x5059E154, task: 0x5059E172 },
  E118: { init: 0x504F042F, task: 0x504F044D }, E120: { init: 0x50DF8BED, task: 0x50DF8C0B }, E122: { init: 0x50591050, task: 0x5059106E } };
// ... on the bodies with PLAY_DECODE playback's banks (play_spans; playSpans; D: E144 0x503ec186), the older boards' pool of its work buffers off the DRAM
// (edit_pool; editPool) and the setter that ends the through image's vertical scaling where the attach of a still picture
// does not (play_rows; imgRows; D: E139 0x50188c1f; none on E144 and E148, whose attach does)
const PLAY_SPANS_FOUND = Object.fromEntries([[['E144', 'E137', 'E148'], [[0xB5F40600, 0xBBE80C00], [0xC9F40600, 0xDBD01800], [0xC4000000, 0xC9F40600]]],
  [['E129', 'E132'], [[0xA781B940, 0xADADD540]]],
  [['E139'], [[0xC33C6000, 0xE9ADE000], [0xE9ADE000, 0xF34A4000]]],
  [['E134'], [[0xBBEC0600, 0xF1803C00], [0xEB8C3600, 0xF1803C00]]],
  [['E125'], [[0xB5F40600, 0xEB883C00], [0xEB883C00, 0xF17C4200]]],
  [['E145'], [[0xB0000000, 0xB62C1C00]]],
  [['E130'], [[0xAEBA0740, 0xB6520740]]],
  [['E142', 'E140'], [[0xC6F76000, 0xD2565000]]],
  [['E133'], [[0xB0C22AC0, 0xB85A2AC0]]]]
  .flatMap(([codes, spans]) => codes.map((code) => [code, spans])));
const EDIT_POOL_FOUND = { E139: [0x84000000, 0x87000000], E134: [0x84000000, 0x87000000], E125: [0x84000000, 0x87000000] };
// where its edits put their pictures (play_edits; playEdits; D: E144 0x503ec835, E145 0x503c6226), and Red-eye Fix's pool
const PLAY_EDITS_FOUND = Object.fromEntries([[['E144', 'E148', 'E137', 'E125'], [[0xB0000000, 0xB5F40600]]],
  [['E139'], [[0xB0000000, 0xB99C6000], [0xB99C6000, 0xC33C6000]]], [['E134'], [[0xB0000000, 0xB5F40600], [0xB5F40600, 0xBBEC0600]]],
  [['E145'], [[0xBE74F900, 0xC0000000]]], [['E142', 'E140'], [[0xBD284400, 0xC0000000]]], [['E130'], [[0xACD40740, 0xAEBA0740]]],
  [['E129'], [[0xADEA7200, 0xAF757900]]], [['E132'], [[0xADE73200, 0xAF723900]]], [['E133'], [[0xAD34CAC0, 0xB0C22AC0]]]]
  .flatMap(([codes, spans]) => codes.map((code) => [code, spans])));
const PLAY_ROWS_FOUND = { E129: 0x5016117E, E139: 0x50188C1F, E134: 0x5017A7BA, E125: 0x5018385B, E145: 0x50170227, E130: 0x5016A936,
  E142: 0x50169C98, E132: 0x5016116C, E140: 0x50169C0A, E133: 0x501646D7, E137: 0x5017456B };
// REC_MAIN's receive of a request, which S-RECREQ runs for an HDR merge (rec_request; src/fw/facts.mjs recRequest):
// E143's as the constants, E146's and E147's as read in their code by hand (D, docs/hle-gaps/4.3.md 4.3.79): the function that
// opens with the receive of 16 bytes from REC_EXEC_MAIN's queue, the call at its +30
const REC_REQUEST_FOUND = { E143: REC_REQUEST_E143, E146: { build: 0x50517142, receive: 0x5052c461, back: 0x50517167 },
  E147: { build: 0x5052622a, receive: 0x5053b682, back: 0x5052624f } };
// The movie module's copy as S-MOVFRAMES writes it (movie_frames; src/fw/facts.mjs movieFrames) where recFile reads:
// E143's as S-MOVFRAMES' E143 values (src/lab/camapp.mjs MOVFRAMES_E143; docs/hle-gaps/4.3.md 4.3.47), E146's and
// E147's as read in their code by hand (D, 2026-12-14, docs/hle-gaps/4.3.md 4.3.53): the copy's reader `mov C,a1; mov
// 760,d0; call` at E146 0x50450ebf (C 0xa32e9ac4) / E147 0x5045f5e6 (C 0xa32e8af0); the set-up E146 0x50450e01 / E147
// 0x5045f528 copies C's 760 bytes to sp + 8 and stores the request's +12 at (760,sp) and +28 at (764,sp); the rate
// getter E146 0x50442a48 (modes 1, 2, 3, 4, 7, 8 from (0xa32e8cfc), words 0xa32e8d8c..) / E147 0x50450f87 (modes 1, 2,
// 3, 4, 9, 10, 7, 8 from (0xa32e7fa4), words 0xa32e8034..); the request fill's +8 the kind getter E146 0x50442afa
// (0xa32e8dbc..) and on E147 0x50451069, which answers 100 where the +14 getter 0x50451166 (0xa32e8094..) answers 0;
// api_movie's start and stop posts E146 0x503edce5 / 0x503eddad, E147 0x503fba7c / 0x503fbb44
// (0x5045f57c stores the request's +14 at (756,sp); the pairs at run time 0x606591c0 and the 12-byte rows at 0x60659100,
// docs/hle-gaps/4.3.md 4.3.64: [+14, the kind at the codes 23, 24, 25, 30, 50, 60])
const MOVIE_KINDS_E147 = [[1, [2400, 2402, 2503, 3000, 5005, 6000]], [2, [1200, 1201, 1251, 1500, 2502, 3000]], [3, [800, 801, 834, 1000, 1669, 2000]],
  [6, [400, 400, 417, 500, 835, 1000]], [8, [300, 300, 313, 375, 626, 750]], [12, [200, 200, 208, 250, 417, 500]], [15, [160, 160, 167, 200, 334, 400]],
  [24, [100, 100, 104, 125, 209, 250]], [25, [96, 96, 100, 120, 200, 240]], [30, [80, 80, 83, 100, 167, 200]], [50, [48, 48, 50, 60, 100, 120]],
  [60, [40, 40, 42, 50, 100, 100]], [100, [100, 100, 25, 100, 50, 100]], [120, [20, 100, 100, 25, 100, 50]], [200, [100, 100, 13, 100, 25, 100]],
  [240, [10, 100, 100, 12, 100, 25]]];
// TAKE_FUNC's wait for a frame in the movie mode (movie_zoom), as found by hand (D): the wait E143 0x503a7c3c, E146
// 0x503a7159, E147 0x503b12d1
const OBJECT_AF_WAIT_FOUND = { E146: { wait: 0x5084ab8d, flag: 0x600431d2 }, E147: { wait: 0x5085318c, flag: 0x60043144 } };
const MOVIE_ZOOM_FOUND = { E143: MOVIE_ZOOM_E143, E146: { back: 0x503a716a, flag: 0x62a742a0 }, E147: { back: 0x503b12e2, flag: 0x62a71fbc } };
const MOVIE_FRAMES_FOUND = {
  E143: MOVIE_FRAMES_E143,
  E146: { copy: 0xA32E9AC4, size: 760, copy_out: 0x50450EBF, code_at: 752, frames_at: 756, mode_ptr: 0xA32E8CFC,
    rates: [[1, 0xA32E8D8C], [2, 0xA32E8D90], [3, 0xA32E8D94], [4, 0xA32E8D98], [7, 0xA32E8D9C], [8, 0xA32E8DA0]],
    kinds: [[1, 0xA32E8DBC], [2, 0xA32E8DC0], [3, 0xA32E8DC4], [4, 0xA32E8DC8], [7, 0xA32E8DCC], [8, 0xA32E8DD0]],
    kind_form: 'getter', speed: { at: 748, words: [[1, 0xA32E8DD4], [2, 0xA32E8DD8], [3, 0xA32E8DDC], [4, 0xA32E8DE0], [7, 0xA32E8DE4], [8, 0xA32E8DE8]] }, started: 0x503EDCE5, stop: 0x503EDDAD },
  E147: { copy: 0xA32E8AF0, size: 760, copy_out: 0x5045F5E6, code_at: 752, frames_at: 756, mode_ptr: 0xA32E7FA4,
    rates: [[1, 0xA32E8034], [2, 0xA32E8038], [3, 0xA32E803C], [4, 0xA32E8040], [9, 0xA32E8044], [10, 0xA32E8048], [7, 0xA32E804C], [8, 0xA32E8050]],
    kinds: [[1, 0xA32E8094], [2, 0xA32E8098], [3, 0xA32E809C], [4, 0xA32E80A0], [9, 0xA32E80A4], [10, 0xA32E80A8], [7, 0xA32E80AC], [8, 0xA32E80B0]],
    kind_form: 'speed', speed: { at: 748, kinds: MOVIE_KINDS_E147 }, started: 0x503FBA7C, stop: 0x503FBB44 },
};
// The movie's time left counted down as S-MOVLEFT runs it (movie_left; src/fw/facts.mjs movieLeft) where recFile reads:
// E143's as read for docs/hle-gaps/4.3.md 4.3.65, E146's and E147's as read in their code by hand (D, 2026-12-23,
// 4.3.77): the callback E146 0x5042d7f0 / E147 0x5043bafd loads through 0x50450ed2 / 0x5045f5f9 and stores through
// 0x50450eb0 / 0x5045f5d7 (the words); its address goes to 0xa32e247c / 0xa32e173c (0x5042d558, 0x5043b864), the
// record's +56; the set-up stores the request's +11 at (751,sp), the copy's +743, which 0x50429aa4 / 0x50437da9 hand
// to the remain computation 0x5043f422 / 0x5044d83b; the setter 0x50441ad2 / 0x5044ff37 is called with 3 and 0; the
// file writer's step (4.3.82) lets a recorded rate of 0 through (E143 0x5045a81b `cmp 0,d0; beq`, E146's the same), on
// E147 60 (0x5045d90b `cmp 60,d0; ble`)
const MOVIE_LEFT_FOUND = { E143: MOVIE_LEFT_E143,
  E146: { rec_at: 743, rec: 3, second: 0x5042D7F0, record: 0xA32E2444, words: [0xA32E9DC0, 0xA32E9DC4], file_to: 0 },
  E147: { rec_at: 743, rec: 3, second: 0x5043BAFD, record: 0xA32E1704, words: [0xA32E8DEC, 0xA32E8DF0], file_to: 60 } };
// MDET_DL and the subject frames (subject, mdet; src/fw/facts.mjs mdetFacts; docs/hle-gaps/4.6.md 4.6.31): E143's rule
// gives the MODELS entry back (but subject.face_mode, which nothing reads), E146's and E147's parts that differ from it
// or that the map does not give as found (D; X: the session of test_mdetmk2.mjs runs on them); bits: the events each
// task waits for, MDET_E_SEND_CPU3's 0xe037fffe on both (E146 0x5080b117, E147 0x50815125) for E143's 0xfe77003e
const MDET_PARTS = (S, M) => ({ setting: S.setting, table: S.table, active: S.active, aspect: S.aspect, kinds: M.kinds, start: M.api.start, end: M.api.end, offer: M.api.offer, record: M.record,
  fn: M.post.fn, slot: M.post.slot, result: M.result, mask: M.take.mask, laf_sources: M.take.laf_sources, callback: M.dml.callback, done: M.dml_done[0], writer: M.table_writer,
  bits: M.tasks.map((t) => t.bit ?? null), group: M.learning.group });
const MDET_BITS_MK2 = [1, 2, 0xE037FFFE, null, 1, 0x100];
const MDET_FOUND = {
  E146: { setting: 0x1E71, table: { main: [0xA33B0141, 0xA33B0142], part: [0xA33B015A, 0xA33B015C], count: 0xA33B0174, list: 0xA33B0176, max: 8, size: 24 }, active: 0xA33B0284, aspect: [0xA33A8875, 0xA33A8876],
    kinds: 6, start: 0x50814F58, end: 0x50815056, offer: 0x50815294, record: { size: 112, buff_id: 4, w: 6, h: 8, movie: 13, zoom: 32, aspect: 34, tail: [[108, 0x62A6C390, 1], [109, 0x62A6C4C6, null]] },
    fn: 0x50818609, slot: 0xA33A5CC4, result: { word: 0xA33A6CA4, records: 0xA33A6CA8, count: 8, size: 42, body: 2, parts: [12, 22, 32] }, mask: 0x550, laf_sources: 0x510, callback: 0x5081DFD3, done: 0x6004370E, writer: 0x508494F7, bits: MDET_BITS_MK2, group: 0x800F },
  E147: { setting: 0x1E71, table: { main: [0xA33AC395, 0xA33AC396], part: [0xA33AC3AE, 0xA33AC3B0], count: 0xA33AC3C8, list: 0xA33AC3CA, max: 8, size: 24 }, active: 0xA33AC4D8, aspect: [0xA33A4A01, 0xA33A4A02],
    kinds: 6, start: 0x5081F18F, end: 0x5081F28D, offer: 0x5081F4CB, record: { size: 112, buff_id: 4, w: 6, h: 8, movie: 13, zoom: 32, aspect: 34, tail: [[108, 0x62A6A0E4, 1], [109, 0x62A6A21A, null]] },
    fn: 0x508208DE, slot: 0xA33A1C18, result: { word: 0xA33A2BF8, records: 0xA33A2BFC, count: 8, size: 42, body: 2, parts: [12, 22, 32] }, mask: 0x550, laf_sources: 0x510, callback: 0x508254BA, done: 0x60043680, writer: 0x50851AF4, bits: MDET_BITS_MK2, group: 0x800F } };
// The time code of a recording as S-MOVFRAMES runs it (movie_timecode; src/fw/facts.mjs movieTimecode) where recFile
// reads: E143's as read for docs/hle-gaps/4.3.md 4.3.82, E146's and E147's as read in their code by hand (D, 2026-12-24):
// the start E146 0x5044431c / E147 0x5045298a, called at 0x50458784 / 0x50466f36 with the copy's +14; the frame
// 0x50444259 / 0x504528c7; the end 0x504443a1 / 0x50452a0f, called at 0x5042a61c / 0x50438922, on E147 after `cmp 60,d1;
// bgt`; the raw count's reader 0x50444250 / 0x504528be, `mov RAW,a0`
const MOVIE_TIMECODE_FOUND = { E143: MOVIE_TIMECODE_E143, E146: { begin: 0x5044431C, update: 0x50444259, end: 0x504443A1, raw: 0xA32E8EA8, to: 0 },
  E147: { begin: 0x5045298A, update: 0x504528C7, end: 0x50452A0F, raw: 0xA32E81B8, to: 60 } };
// The movie recorder's file as S-MOVFILE makes it (movie_file; src/fw/facts.mjs movieFile) where recFile reads: E143's
// as read for docs/hle-gaps/4.3.md 4.3.81, E146's and E147's as read in their code by hand (D, 2026-12-24): the opening
// E146 0x5050be43 / E147 0x5051afba (its index, block and drive), the recorder's start 0x50509f61 / 0x505190d8, the
// least frames 0x5050a36c / 0x505194e3 with E143's numbers, the removal 0x5050a526 / 0x5051969d, the fnode's fill, the
// time code's copy 0x50444606 / 0x50452c74, its drop pointer 0x50442bb7 /
// 0x504511e2, the settings 0x50457d3c / 0x504664f6 with E143's ids
const MOVIE_LEAST = MOVIE_FILE_E143.least, MOVIE_IDS = { mode: 61473, size: 61489, slot: 21201 };
const MOVIE_FILE_FOUND = { E143: MOVIE_FILE_E143,
  E146: { open: 0x5050BE43, index: 0xA32F4566, drive: 0xA32F4567, block: 0xA32EFA64, fill: 0x50890764, remove: 0x508AF576, kind: 4, least: MOVIE_LEAST,
    tc: { store: 0xA32E8EAC, drop: 0xA32E8DF0 }, settings: MOVIE_IDS },
  E147: { open: 0x5051AFBA, index: 0xA32F3596, drive: 0xA32F3597, block: 0xA32EEA94, fill: 0x508958A7, remove: 0x508B40CF, kind: 4, least: MOVIE_LEAST,
    tc: { store: 0xA32E81BC, drop: 0xA32E80B8 }, settings: MOVIE_IDS } };
// TAKE's exposure for a still's record (take_exposure; src/fw/facts.mjs takeExposure) where recFile reads: E143's as
// S-EXIFPRM gives it, E146's and E147's as read in their code by hand (D, 2026-11-14: StlRdy1's call of the ring's
// getter E146 0x503bb6f1 / E147 0x503c597f, `udfu01 96,d0`, and of the fill with the record alone, E146 0x503bfe9c /
// E147 0x503c9db8, which read 41002, 41034, 41018 and 41082 into +6..+12 as E143's; the shot-record fill's range copy
// E146 0x503bc8a2 / E147 0x503c6b30 with 37818 and 37820 to E146 0x5057a795 / E147 0x5058abd3; takepic's copy E146
// 0x503bd706 / E147 0x503c7996 and its second E146 0x503bd76f / E147 0x503c79ff, each record offset to E143's block
// offset less 348)
const EXP_READS = [[41002, 6], [41034, 8], [41018, 10], [41082, 12]];
const EXP_COPY_E14X = [[6, 37816], [8, 37824], [10, 37830], [56, 37822], [60, 37832], [58, 37828]];
const TAKE_EXPOSURE_FOUND = {
  E143: TAKE_EXPOSURE_E143,
  E146: { record: { size: 96, fill: 0x503BFE9C, flags: null, reads: EXP_READS }, range: { fn: 0x5057A795, low: 37818, high: 37820 }, copy: EXP_COPY_E14X },
  E147: { record: { size: 96, fill: 0x503C9DB8, flags: null, reads: EXP_READS }, range: { fn: 0x5058ABD3, low: 37818, high: 37820 }, copy: EXP_COPY_E14X },
};
// TAKE's shot for a still (take_shot; src/fw/facts.mjs takeShot) where recFile reads: E143's as H-SHOTALLOC uses it,
// E146's and E147's as read in their code by hand (D, 2026-11-14: api_rec's allocation, the function that opens with
// its API trace's `mov 0x20019,d0`, E146 0x5040b014 / E147 0x5041911b, reads setting 49698 at E146 0x5040b043 / E147
// 0x5041914a and calls TAKE's allocation E146 0x503af63e / E147 0x503b98cf with 1 where it reads 2, else 0; api_rec's
// free, `mov d0,d2; mov 0x2001a,d0`, E146 0x5040b108 / E147 0x5041920f, calls TAKE's free E146 0x503af8b1 / E147
// 0x503b9b42 at E146 0x5040b157 / E147 0x5041925e; TAKE's record lookup E146 0x503afcfa (`cmp 233,d0`, an imm16; its
// table 0x62a75c34) / E147 0x503b9f81 (`cmp 110,d0`; 0x62a72fbc), each `asl 5`, `btst 4` and `mov (20,a0),a0`)
const SHOT_KIND = { setting: 49698, value: 2 };
const TAKE_SHOT_FOUND = {
  E143: TAKE_SHOT_E143,
  E146: { alloc: 0x5040B014, free: 0x5040B108, kind: SHOT_KIND, take: { alloc: 0x503AF63E, free: 0x503AF8B1 }, record: { fn: 0x503AFCFA, table: 0x62A75C34, entry: 32, ids: 233, flag: 4, at: 20 } },
  E147: { alloc: 0x5041911B, free: 0x5041920F, kind: SHOT_KIND, take: { alloc: 0x503B98CF, free: 0x503B9B42 }, record: { fn: 0x503B9F81, table: 0x62A72FBC, entry: 32, ids: 110, flag: 4, at: 20 } },
  // (the entry of 20 bytes by udfu01, its record at +12; D: E144 0x5029b9cb)
  E144: { alloc: 0x502F0A65, free: 0x502F0B59, kind: SHOT_KIND, take: { alloc: 0x5029B466, free: 0x5029B619 }, record: { fn: 0x5029B9CB, table: 0x620D0260, entry: 20, ids: 33, flag: 4, at: 12 } },
  E148: { alloc: 0x502F4E53, free: 0x502F4F47, kind: SHOT_KIND, take: { alloc: 0x5029B00E, free: 0x5029B1C1 }, record: { fn: 0x5029B573, table: 0x620D12B4, entry: 20, ids: 34, flag: 4, at: 12 } },
  E139: { alloc: 0x502EDD4B, free: 0x502EDE3F, kind: SHOT_KIND, take: { alloc: 0x502960A0, free: 0x50296244 }, record: { fn: 0x50296571, table: 0x6210F9D4, entry: 20, ids: 65, flag: 4, at: 12 } },
  E134: { alloc: 0x5030A222, free: 0x5030A2E6, kind: SHOT_KIND, take: { alloc: 0x502AF214, free: 0x502AF3CC }, record: { fn: 0x502AF719, table: 0x62326904, entry: 20, ids: 65, flag: 4, at: 12 } },
  E137: { alloc: 0x502E252A, free: 0x502E25EE, kind: SHOT_KIND, take: { alloc: 0x502901A9, free: 0x50290328 }, record: { fn: 0x50290675, table: 0x6210F62C, entry: 20, ids: 65, flag: 4, at: 12 } },
  E142: { alloc: 0x502C9279, free: 0x502C933D, kind: SHOT_KIND, take: { alloc: 0x5027B4C7, free: 0x5027B666 }, record: { fn: 0x5027B9B1, table: 0x6223D178, entry: 24, ids: 26, flag: 4, at: 12 } },
  E140: { alloc: 0x502D7CDB, free: 0x502D7D9F, kind: SHOT_KIND, take: { alloc: 0x5028A4DA, free: 0x5028A679 }, record: { fn: 0x5028A9C4, table: 0x6223D038, entry: 24, ids: 26, flag: 4, at: 12 } },
  E125: { alloc: 0x502FBC76, free: 0x502FBD5B, kind: SHOT_KIND, take: { alloc: 0x502A5C1D, free: 0x502A5DA1 }, record: { fn: 0x502A60EE, table: 0x6224A9A0, entry: 20, ids: 65, flag: 4, at: 12 } },
  E145: { alloc: 0x502D0781, free: 0x502D0866, kind: SHOT_KIND, take: { alloc: 0x5027AF97, free: 0x5027B131 }, record: { fn: 0x5027B50D, table: 0x61CDD50C, entry: 20, ids: 52, flag: 4, at: 12 } },
  E133: { alloc: 0x502DC731, free: 0x502DC816, kind: SHOT_KIND, take: { alloc: 0x502870C5, free: 0x50287264 }, record: { fn: 0x5028756F, table: 0x6261CF14, entry: 24, ids: 26, flag: 4, at: 12 } },
  E130: { alloc: 0x502EB165, free: 0x502EB24A, kind: SHOT_KIND, take: { alloc: 0x50298F65, free: 0x502990FF }, record: { fn: 0x5029940C, table: 0x62654A24, entry: 20, ids: 26, flag: 4, at: 12 } },
  E129: { alloc: 0x502BD3C6, free: 0x502BD4AB, kind: SHOT_KIND, take: { alloc: 0x50269FB3, free: 0x5026A12D }, record: { fn: 0x5026A44A, table: 0x62621AC4, entry: 20, ids: 187, flag: 4, at: 12 } },
  E132: { alloc: 0x502BEDDC, free: 0x502BEEC1, kind: SHOT_KIND, take: { alloc: 0x5026A07E, free: 0x5026A1F8 }, record: { fn: 0x5026A59B, table: 0x62623C00, entry: 20, ids: 187, flag: 4, at: 12 } },
  // (the E118 family's, D: the settings' `cmp 2,d0` E118 0x502c370a, E120 0x502b83b8, E122 0x502e49a4, the lookup's table 0x50215b10, 0x5020d495, 0x50228c10)
  E118: { alloc: 0x502C36EB, free: 0x502C3738, kind: SHOT_KIND, take: { alloc: 0x502155F8, free: 0x5021580A }, record: { fn: 0x50215B02, table: 0x6184782C, entry: 20, ids: 29, flag: 4, at: 12 } },
  E120: { alloc: 0x502B8399, free: 0x502B83E6, kind: SHOT_KIND, take: { alloc: 0x5020CF7D, free: 0x5020D18F }, record: { fn: 0x5020D487, table: 0x618471A8, entry: 20, ids: 29, flag: 4, at: 12 } },
  E122: { alloc: 0x502E4977, free: 0x502E4A13, kind: SHOT_KIND, take: { alloc: 0x502286F8, free: 0x5022890A }, record: { fn: 0x50228C02, table: 0x618689B8, entry: 20, ids: 41, flag: 4, at: 12 } },
};
// TAKE's own fills of a still's shot (take_fills; src/fw/facts.mjs takeFills) where recFile reads: E143's as
// H-TAKEFILLS runs them, E146's and E147's as read in their code by hand (D, 2026-11-16: StlTake's entry E146
// 0x503b2397 / E147 0x503bc5fc opens with `mov CTX,a2` and calls its capture fill, the key and the fill after it
// through P at E146 0x503b2849, 0x503b2949, 0x503b2978 / E147 0x503bcaae, 0x503bcbae, 0x503bcbdd, the frame count's
// step at E146 0x503b2958 / E147 0x503bcbbd; StlRdy2's shot-record fill call E146 0x503b1a15 / E147 0x503bbc97;
// RdyStart's builder call E146 0x503c2fce / E147 0x503ccee1; the mode bytes' copy, called from RdyFcsTake at E146
// 0x503c41d6 / E147 0x503ce0e9, 26 bytes on where E143's is 24; Standby's entry with E143's prologue and its store
// of P at E146 0x503b0f33 / E147 0x503bb19e; the ring's free right after its getter, by the getter's index word;
// 2026-11-17: takepic E146 0x503bd6ab / E147 0x503c793b, from E146 0x503b33ee / E147 0x503bd653, reading its mode
// byte at the context's +3324 and calling the AF maker-note fill E146 0x509c965d from 0x503bd848 / E147 0x509ce3c7
// from 0x503c7ad8, whose first call E146 0x508e26c6 / E147 0x508e6d7c stores the areas at +40312 and +40320 /
// +40576 and +40584; the lens fill E146 0x503bda91 / E147 0x503c7d21, from E146 0x503b72c5 / E147 0x503c1555; the
// third fill E146 0x503bdb54 / E147 0x503c7de4, from the function object's call E146 0x503b8532 / E147 0x503c27c2;
// 2026-11-22: StlRdy1's strobe request E146 0x503b87fa from 0x503b18b0 / E147 0x503c2a88 from 0x503bbb32, its
// exposure request at the context's +3348 and the decision's status at +3344, the decision E146 0x501c1778 / E147
// 0x501c975c, whose property read E146 0x501c6ee6 from 0x501c1812 / E147 0x501ceed0 from 0x501c97f6 indexes the table
// E146 0x60350580 / E147 0x6035a038 of 122 rows, filled by E146 0x501c6eb6 / E147 0x501ceea0, which the strobe
// module's boot init calls with d0 0 at E146 0x501c7062 / E147 0x501cf04c)
const TAKE_FILLS_FOUND = {
  E143: TAKE_FILLS_E143,
  E146: { context: 0x62A77988, packet: 0x62A77980, mode: { build: 0x503C30D7, bytes: 0x62A7B964, copy: 0x503C4CDB, record: 0x62A7B97E, standby: 0x503B0E14 },
    ring: { get: 0x503BB6F1, free: 0x503BB75E }, record: { fn: 0x503BC37E, modes: [0x62A78840, 0x62A78894] },
    take: { capture: 0x503BD3D7, key: 0x503BB24E, count: 0x62A78664, after: 0x503BCE2B },
    pic: { fn: 0x503BD6AB, mode: 3324, af: 0x509C965D, crop: [40312, 40320], lens: 0x503BDA91, third: 0x503BDB54 },
    strobe: { request: 0x503B87FA, at: 3348, status: 3344, decision: 0x501C1778, props: { fill: 0x501C6EB6, table: 0x60350580, count: 122 } } },
  E147: { context: 0x62A73DB0, packet: 0x62A73DA8, mode: { build: 0x503CCFEA, bytes: 0x62A76870, copy: 0x503CEBEE, record: 0x62A7688A, standby: 0x503BB07F },
    ring: { get: 0x503C597F, free: 0x503C59EC }, record: { fn: 0x503C660C, modes: [0x62A74C68, 0x62A74CBC] },
    take: { capture: 0x503C7667, key: 0x503C54DC, count: 0x62A74A8C, after: 0x503C70BB },
    pic: { fn: 0x503C793B, mode: 3324, af: 0x509CE3C7, crop: [40576, 40584], lens: 0x503C7D21, third: 0x503C7DE4 },
    strobe: { request: 0x503C2A88, at: 3348, status: 3344, decision: 0x501C975C, props: { fill: 0x501CEEA0, table: 0x6035A038, count: 122 } } },
};
// The IIC bus driver's completion wait (iic.waits; src/fw/facts.mjs iicWaits), as read (D: E143's at 0x5004cbf6,
// waiting on (0x60043086), which its callback 0x5004cb95 sets; E145's at 0x50044d60, the compass WHOAMI read's at
// 0x50044c97, callback 0x50044cff, flag (0x60041508)); E134 has another driver and none (D: 0x50042df1); the other
// 15 bodies have one each (X, the rule)
const IIC_FOUND = { E143: [0x5004CBF6], E145: [0x50044D60], E134: [] };
// The E118 family's REC header maker (src/fw/facts.mjs recHeader, whose parts recFileFrame gives the lab in fact
// rec_file; a fact of its own, rec_header, until 2026-11-11): E122's as read by hand (D, 2026-11-10:
// rec_jpeg_exec 0x50515ab1 opening `mov (124,a3),d3; mov 68,a2`, the buffer kept at +200 (0x50515afc), its call of
// rec_jpeg_make_image 0x50515c18 and of the header maker 0x50515cbb, which stores 41984 at +196 (0x50516193) and writes
// SOI and APP1 at 0x5051623c; REC's post sending 216 bytes at 0x5050bcaf; the EXIF init 0x5052b4d9, its template
// 0x618bb6b8 and copy 0x5052b50b of 5520 words; the date set 0x5052dcff with the time record at +18404; the clock
// setting 0x50167f55 and its clock read 0x50167f73), E118's and E120's as the rule reads them (X: their sessions' S2
// files carry the header, with their own Model; D: E118's packet fields 0x504fe72e, 0x504fe77b, 0x504fed96, its copy
// 0x50514558 of 5021 words, E120's copy 0x504ed754 of 5001 words), none on the other 16 bodies (X: no traced
// rec_jpeg_exec of that opening calls rec_jpeg_make_image there)
const REC_HEADER_FOUND = {
  E122: {
    exif: { init: 0x5052B4D9, template: 0x618BB6B8, copy: 0x5052B50B, size: 22080, time: 18404,
      date: { format: 0x5016841D, code: 0x4200, copy: 0x50002CB7, original: 2313, created: 2333, modified: 1364 }, tags: { make: 1480, model: 1504 } },
    clock: { set: 0x50167F55, read: 0x50167F73 },
    packet: { size: 216, fields: { pExifParam: 124, Mode: 68, Addr: 200, HeaderSize: 196 } },
    jpeg: { exec: 0x50515AB1, make_image: 0x50515C18, make_header: 0x50515CBB, header: 41984 },
  },
  E118: {
    exif: { init: 0x50514526, template: 0x618966E8, copy: 0x50514558, size: 20084, time: 18340,
      date: { format: 0x50156E5D, code: 0x4200, copy: 0x50002CB0, original: 2313, created: 2333, modified: 1364 }, tags: { make: 1480, model: 1504 } },
    clock: { set: 0x50156995, read: 0x501569B3 },
    packet: { size: 280, fields: { pExifParam: 188, Mode: 68, Addr: 264, HeaderSize: 260 } },
    jpeg: { exec: 0x504FE72D, make_image: 0x504FE899, make_header: 0x504FE93E, header: 41984 },
  },
  E120: {
    exif: { init: 0x504ED722, template: 0x618943FC, copy: 0x504ED754, size: 20004, time: 18284,
      date: { format: 0x50152BF8, code: 0x4200, copy: 0x50002CD9, original: 2313, created: 2333, modified: 1364 }, tags: { make: 1480, model: 1504 } },
    clock: { set: 0x50152730, read: 0x5015274E },
    packet: { size: 280, fields: { pExifParam: 188, Mode: 68, Addr: 264, HeaderSize: 260 } },
    jpeg: { exec: 0x504D7D1D, make_image: 0x504D7E89, make_header: 0x504D7F2E, header: 41984 },
  },
};
// The touch panel's traced I2C functions (touch, [i2c_write, i2c_read]; src/fw/facts.mjs touchI2c): E134's as read at
// their traces (D: 0x5021843d, 0x5017ca38, each its function's first call after a return), the others' as a byte
// scan of each expanded image found the traces and their functions (X); E137's write is traced inside a larger
// function (0x50177445, D), not read; the other 11 bodies trace neither
const TOUCH_FOUND = {
  E134: [0x5021842D, 0x5017CA2A], E137: [undefined, 0x5017771A], E125: [0x5022D6AB, 0x50185997],
  E133: [0x501F8C5C, 0x50166970], E130: [0x50207E86, 0x5016CAD6], E129: [0x501F08F6, 0x501630F0],
  E132: [0x501F09AE, 0x501630DE],
};
// The device open's per-frame wait flag (display.frame_wait; src/fw/facts.mjs frameWait) as found before the rule:
// E144's as src/fw/models.mjs gave it by hand (D: the open waits at 0x50181d17, the callback 0x5018220c sets it), E139's
// as carried from it then (D: its open waits at 0x5018264c), E134's at its wait (D: 0x50211247, the callback's sets
// 0x50211701, 0x50211713), E143's at its open (D: 0x501d7e78), E129's at its `mov a3,a0` form (D: 0x501ee0ea); and the
// software-timer sleep (display.timer_sleep; timerSleep) read at its opening (D: E143, E144, E139, E134)
const FRAME_WAIT_FOUND = { E143: 0x60043088, E144: 0x600416AC, E139: 0x600414B6, E134: 0x6004172E, E129: 0x604211F4 };
const TIMER_SLEEP_FOUND = { E143: 0x501C2E94, E144: 0x50170F80, E139: 0x50172271, E134: 0x5020EA33 };
// The touch panel's open (touch_api.open; src/fw/facts.mjs touchOpen) at its trace: E143's as src/lab/play.mjs gives it
// (TP_OPEN; D: 0x501e40da loads "[TP]open" at 0x501e40de), E125's, E134's and E137's as their maps placed it before the
// rule (D: 0x5018504a, 0x5017c073 and 0x5017677c load "[TP]OPEN \n" before their first call); by its form E144's as
// its map placed it and E122's and E118's (D: 0x5018a04b, 0x5030bb4c and 0x502e3efc test the open byte, keep the
// callback and set the byte; E122's HFW touch init reaches 0x5030bb4c through the API wrapper 0x502f4a80)
const TP_OPEN_FOUND = { E143: 0x501E40DA, E125: 0x5018504A, E134: 0x5017C073, E137: 0x5017677C, E144: 0x5018A04B, E122: 0x5030BB4C,
  E118: 0x502E3EFC };
// The functions a still's Exif exposure and focal length come from (fact exif_shot; src/fw/facts.mjs exifShot,
// docs/model-survey.md finding 175), as read in the disassembly (D, 2026-12-23): the EXIF set's conversions of Tv and
// Av, REC_IMAGE's of the Sv, TAKE_EXPOSE's shutter range and the focal length's getter; E143, E146 and E147, whose set
// runs natively, have none
const EXIF_SHOT_FOUND = {
  E144: [0x5042357D, 0x5042360A, 0x5043ACB0, 0x50442D5E, 0x500EE2BD], E148: [0x50428FA8, 0x50429035, 0x5044086E, 0x504488F8, 0x500EE2E0],
  E139: [0x504218E3, 0x504219D9, 0x504383BF, 0x5044027B, 0x500EEEAE], E134: [0x5043786B, 0x50437961, 0x5044E860, 0x5045771B, 0x500E84BD],
  E137: [0x5040A27B, 0x5040A308, 0x50421420, 0x50429DD1, 0x500DFC19], E142: [0x503EB16F, 0x503EB1FC, 0x50400D6F, 0x504088B5, 0x500D94E7],
  E140: [0x503F7854, 0x503F78E1, 0x5040D347, 0x50414E50, 0x500D94B9], E125: [0x50425DEB, 0x50425E78, 0x5043CC0A, 0x504454C5, 0x500E2F1B],
  E130: [0x503FBE50, 0x503FBEAB, 0x5040F9BD, 0x50416D29, 0x500DC6F9], E133: [0x503F07F6, 0x503F0851, 0x5040459A, 0x5040B89D, 0x500D4A11],
  E145: [0x503F181A, 0x503F1862, 0x503FF2AF, 0x50404A20, 0x500F4E9D], E129: [0x503C8B35, 0x503C8B7D, 0x503D574F, 0x503DAACD, 0x500E476B],
  E132: [0x503CD0FF, 0x503CD147, 0x503D9D5A, 0x503DF0D8, 0x500E470E], E122: [0x505A4AE0, 0x505A4B3B, 0x505B6264, 0x505BD5B5, 0x501662EC],
  E118: [0x5059F98D, 0x5059F9E8, 0x505B4C9E, 0x505BBD88, 0x50154D26], E120: [0x50577419, 0x50577474, 0x5058C1B9, 0x5059323D, 0x50150AC1],
};
// The AE interpolation's init and form (ae; src/fw/facts.mjs aeInit): E143's as src/lab/play.mjs gives it by hand
// (AE_INIT, AE_REGIONS; D: 0x50560b29's memsets, the div at 0x5056319c), E139's and E134's as read at their inits and
// interpolations (D: 0x50411e84 and 0x50414400's div at 0x50414464; 0x50427066, three memsets then 0x50429171, and
// 0x50429386, which divides nowhere), and E125's and E137's inits, which their maps place elsewhere (D: 0x50415967 and
// 0x503f97c3 open with the memsets of 76, 84 and 16 bytes), and E145's row form (D: 0x503e4fce, which fills the y
// column of the rows at 0x61a31714 and opens with no memset), with the block the exposure calculation of the three
// row-form bodies copies its plan to (aePlanCommit; D: E145 0x5040398a, E129 0x503d9aed, E132 0x503de0f8)
const AE_FOUND = {
  E143: { init: 0x50560B29, regions: [[0x62A919DC, 80], [0x62A91A2C, 88], [0x62A91A84, 16], [0x62A91ABA, 104]], table: true },
  E139: { init: 0x50411E84, regions: [[0x62167D90, 76], [0x62167DDC, 84], [0x62167E30, 16], [0x62167E66, 104]], table: true },
  E134: { init: 0x50427066, regions: [[0x6237CE98, 76], [0x6237CEE4, 84], [0x6237CF38, 16]], table: false },
  E125: { init: 0x50415967 }, E137: { init: 0x503F97C3 },
  E145: { init: 0x503E4FCE, regions: [], table: false, rows: 0x61A31714, plan: 0x61D3AA34 },
  E129: { regions: [], table: false, plan: 0x6267A520 }, E132: { regions: [], table: false, plan: 0x6267E920 },
};
// The shooting service's start and end trace loads and its through-image control's entry (shooting; src/fw/facts.mjs
// shootingService): E139's and E134's as read at the loads (D: 0x5081c17b / 0x5081271b; 0x5084050b, after the
// API_ERROR_FAIL return path, / 0x50836b06) and entries (D: 0x507f7c2c and 0x5081c396 after a `ret [a2],60`, each
// opening `mov a0,a3; mov d1,a2; mov d0,d2` as E143's), and E145's (D: the loads 0x506cd5f7 / 0x506c409a; the entry
// 0x506aad24, which prints its d0)
const SHOOTING_FOUND = { E139: { start: 0x5081C17B, end: 0x5081271B, auto_through: 0x507F7C2C },
  E134: { start: 0x5084050B, end: 0x50836B06, auto_through: 0x5081C396 }, E145: { start: 0x506CD5F7, end: 0x506C409A, auto_through: 0x506AAD24 } };
// endShootingService's standby gate (shooting_end; src/fw/facts.mjs shootingEnd) where the shooting phase is a word (D:
// E142 0x5076a800, E137 0x507c49ee, E140 0x5076a4e7, E133 0x506fc43a, E130 0x5070c14e, E129 0x50694f0a; E145's and
// E132's by the same form), none on the others
const SHOOTING_END_FOUND = { E137: [0x507C49F5, 0x61E99A1C], E142: [0x5076A807, 0x61FA748C], E140: [0x5076A4EE, 0x61FA74FC], E145: [0x506C4147, 0x61A33D8C],
  E133: [0x506FC441, 0x623977A8], E130: [0x5070C155, 0x62398190], E129: [0x50694F11, 0x623932A0], E132: [0x506953A6, 0x62393570] };
// The GUI task's take (menu.take; src/fw/facts.mjs guiTake) as read after its receive loops (D: E143's call
// 0x510c2a2e, the lab's DISPATCH; E144 0x50d1c54d and E139 0x50cc49a6, the calls their maps placed; E134 0x50d04704,
// the compare after the load, where its hand override had the load 0x50d04700; E137 0x50c5ee9a; E118 0x50b93379 and
// E120 0x509140e2, the compares after the loads of their second loops, whose a3 is set before the first)
const TAKE_FOUND = { E143: 0x510C2A2E, E144: 0x50D1C54D, E139: 0x50CC49A6, E134: 0x50D04704, E137: 0x50C5EE9A, E118: 0x50B93379, E120: 0x509140E2 };
// The GUI caller's word (menu.caller; src/fw/facts.mjs guiCaller): E143's as the lab gives it (src/lab/menu.mjs
// GUICALLER), E122's as its port placed it, and E118's and E120's as their GUI tasks load it after the take (D: E118
// 0x50b933d4, E120 0x5091413d), where their ports had placed none of their code's words
const CALLER_FOUND = { E143: 0x60368B88, E122: 0x6160C04C, E118: 0x615E9970, E120: 0x615E81D4 };
// The kernel's interrupt handler tables (kernel.handlers; src/fw/facts.mjs handlerTables): E143's as the lab gives it
// (src/lab/irq.mjs HANDLER_TABLE), the others' where their ports placed E143's before the rule (E146 and E147 at E143's
// own address, kept), each the first of the attach's stores (D: E144 and E148 0x5003408b, E122 0x5004c82e); E118's and
// E120's, which their ports had kept at E143's address, at their attach's stores (D: E118 0x5004c80f, E120 0x5004c7bf)
const HANDLERS_FOUND = { E143: 0xA32600C0, E146: 0xA32600C0, E147: 0xA32600C0, E144: 0xA262EAD8, E139: 0xA266EAD8,
  E134: 0xA2853C1C, E137: 0xA25F08B8, E142: 0xA26CA7BC, E140: 0xA26CA7BC, E125: 0xA2701C0C, E145: 0xA216ADD8,
  E133: 0xA2A8770C, E130: 0xA2ADEF0C, E129: 0xA2ACAF0C, E132: 0xA2ACAF0C, E122: 0xA1BF3984, E118: 0xA1BB3994, E120: 0xA1BB3994,
  E148: 0xA267D058 };
// The inter-CPU post's ring descriptors and, after them, its doorbell registers (kernel.ipi; src/fw/facts.mjs
// ipiTables): E143's as the lab gives them (src/lab/irq.mjs IPI_DESC), the others' as each post's `add imm32,a0` names
// them (D: E144 0x50035377, E125 0x5003707f, E130 0x50037fcc, E118 0x500507e5), whose rows hold the rings' addresses
// and bits 8, 16, 32 (, 64) (D, all 19). MAP_IPI: where the map alone had put the table on the bodies it misplaced
const IPI_FOUND = {
  E143: 0x60092CD4, E146: 0x600953EC, E147: 0x60090528, E144: 0x6007A728, E148: 0x6007B03C, E139: 0x6007D314, E134: 0x6007FCC4,
  E137: 0x60077700, E142: 0x60075F54, E140: 0x60075F64, E125: 0x6007D28C, E145: 0x6007D0B0, E133: 0x604560EC, E130: 0x60456144,
  E129: 0x6045A63C, E132: 0x6045A614, E118: 0x6009FB6C, E122: 0x600944B0, E120: 0x6009D1F8,
};
const MAP_IPI = { E125: 0x6007D2AC, E133: 0x6045610C, E130: 0x60454582, E129: 0x60458A6A, E132: 0x60458A46, E118: 0x6009E555,
  E122: 0x60092EA1, E120: 0x6009BBE1 };
const ipiFound = (code) => ({ desc: IPI_FOUND[code], regs: IPI_FOUND[code] + (['E143', 'E146', 'E147'].includes(code) ? 0x100 : 0x90) });
// The function the audio level's request posts to CPU 2 (xcpu.level_func; src/fw/facts.mjs levelFunc): E143's as the
// lab gives it (src/lab/play.mjs XCPU_FUNC), the others' where their maps placed E143's (D: each opens with E143's `add
// -4,sp; movhu (word),d0`), and the E118 family's, which its maps placed nowhere, at the immediate each post loads (D:
// E118 0x50b0380f, X: the entry S-CPU2 found in ring [2][0], 0x60b24c1f, E120's 0x60e7f27f)
const LEVEL_FUNC_FOUND = {
  E143: 0x50AAA173, E146: 0x50AB4173, E147: 0x50ABE173, E144: 0x50829126, E148: 0x50829126, E139: 0x507E50B9, E134: 0x508098AA,
  E137: 0x50798897, E142: 0x5073F191, E140: 0x5073F191, E125: 0x5077FF46, E145: 0x50698538, E133: 0x506D1102, E130: 0x506E127B,
  E129: 0x5066A380, E132: 0x5066A389, E118: 0x50B03BFF, E122: 0x50AC5548, E120: 0x50E5E25F,
};
// The frame period words (frame_period; src/fw/facts.mjs framePeriod) as found before the rule: E143's as the lab
// gives them (src/lab/display.mjs DEVICE), E144's and E139's as their maps placed them (D: their getters 0x50021935 /
// 0x50022011 and 0x50021740 / 0x5002201a), E134's EVF word as its hand override gave it (D: getter 0x50210666, setter
// 0x5021066f), E137's EVF word at its getter 0x5002106f (D: the setter at 0x50021078 is E144's), E145's at its
// setters (D: TFT 0x501ed5ee, EVF 0x501ec907, which follows a getter of another word), E125's at its setters, which
// store d0 at once (D: TFT 0x5022abad, EVF 0x50172b10, after the getters 0x5022ab9b and 0x50172b07); E122's vtotal
// functions return constants (D: TFT 0x50302e5f 495, EVF 0x502fa8eb 825) with no getter within 4 KiB (X), so none
const PERIOD_FOUND = {
  E122: { tft: null, evf: null },
  E143: { tft: 0xA32DB47C, evf: 0xA32DB428 }, E144: { tft: 0x620C62E8, evf: 0x620BFB98 },
  E139: { tft: 0x621057DC, evf: 0x620FF098 }, E134: { tft: 0x6231C74C, evf: 0x6231682C },
  E137: { tft: 0x62105B8C, evf: 0x620FF45C }, E145: { tft: 0x61CD28D4, evf: 0x61CCC97C },
  E125: { tft: 0x62240D68, evf: 0x6223AB20 },
};
// The hardware-timer table (hw_timer; src/fw/facts.mjs hwTimer) as read at the inits: E143's and E144's pointer words
// (D: stored at 0x500642f4 and 0x50055de4, the lab's HW_TIMER_PTR and E144's map place), E125's fixed table (D:
// `add 0x600cd6d0,a0` at 0x50057695, no pointer word), E122's fixed table of 8-byte entries (D: `asl 3,d2; mov
// d2,a0; add 0x6012fa78,a0` at 0x5006eda3, the enable `movhu (4,a0),d0; cmp 1,d0` at 0x5006edb4)
const HW_TIMER_FOUND = { E143: { ptr: 0xA32CA47C }, E144: { ptr: 0xA2681E2C }, E125: { table: 0x600CD6D0 }, E122: { table: 0x6012FA78, entry: 8, enable: 4 } };
// The display init's second part (display.init_2nd; src/fw/facts.mjs displayInit2nd): E125's (D: the guarded call
// 0x50228cd8 in its DISPLAY loop's OPEN case, guard word 0x61f8f0c4)
const INIT_2ND_FOUND = { E143: null, E144: null, E125: { entry: 0x50170A21, once: 0x61F8F0C4 } };
// The C-runtime clock read (crt.clock_read; src/fw/facts.mjs crtClockRead): the lab's K_CRT_134D on E143, E144's as
// its map placed it, E125's (D: the targets of the calls 0x5005a6cb, 0x50050db9 and 0x50052444)
const CRT_FOUND = { E143: 0x3FFE134D, E144: 0x36FDFCA1, E125: 0x36FDFD0B };
// The frame display mode set (frame_mode.set; src/fw/facts.mjs frameModeSet) as the TAKE requests call it: none on
// E143, whose request maps bits to a mask (D: 0x5039f583..0x5039f622), E144's hand override's (D: the call at
// 0x5028dd90), E125's (D: the call at 0x5029ae3b, after the clamp to 0..3)
const FRAME_MODE_FOUND = { E143: undefined, E144: 0x500257D4, E125: 0x50021E55 };
// The frame plane's uploads on the clamp form (frame_plane; src/fw/facts.mjs framePlane): none read on E143 (the mask
// form); E142's mode byte and its three uploads, E130's AF upload as its hand override gave it before the rule, E145's
// two uploads and no third (D: E142 0x50025ca1, 0x50025ce4, 0x50025d21; E130 0x50022dd8; E145 0x500226e9, 0x5002272c
// and the plane's end after them, 0x50022769 posting flag 256)
const PLANE_FOUND = {
  E143: undefined, E142: { mode: 0xA26A367C, uploads: [0x50025CA1, 0x50025CE4, 0x50025D21] },
  E130: { mode: 0xA2AB74C0, uploads: [0x50022D69, 0x50022DA4, 0x50022DD8] },
  E145: { mode: 0xA213A48C, uploads: [0x500226E9, 0x5002272C, null] },
};
// The output-device property's id (prop.device; src/fw/facts.mjs propDevice), the `mov imm16,d0` before the reads
// S-PROP answers (D: E143 0x503eff59, E134 0x502ebabc, E125 0x502dc5fb, E145 0x502af089)
const PROP_DEVICE_FOUND = { E143: 4513, E134: 4513, E125: 4013, E145: 4013 };
// The EVF's device code (prop.evf_code; src/fw/facts.mjs evfCode), the `cmp imm8,d0` before the property writer's
// `mov prop,d0; mov 8,d1` (D: E143 0x501e8ad4 `cmp 2`, E125 2 before 0x50188f34, E122 0x5018494d `cmp 6`, E118 6
// before 0x50174b39), and its place in the build's device-name switch (E122 0x502fbf76: 6 BI_EVF, D)
const EVF_CODE_FOUND = { E143: 2, E125: 2, E122: 6, E118: 6 };
// The function direct start past its checks and its id's place (func_direct; src/fw/facts.mjs funcDirect) as read at
// the functions (D: E143's lab FUNC_DIRECT_RUN, the id at (28,sp); E146 0x51076f24, E147 0x51081609, E144 0x50cf85ca
// and E134 0x50ce448f, their maps' places, E139 0x50ca35f0, its hand override's; E137 0x50c4413f and E125
// 0x50d29229, which their maps left unplaced; E146, E144, E137 and E125 keep the id in d3), E142 0x50cc0285 (the id
// in d2; it holds no start trace, D) and E118 0x50b78a3a (the id in d3, entry 0x50b78a12, which also keeps its a1 at
// (28,sp); the call there is of E143's 0x5104cd3c's place 0x50b6e6be, D)
const DIRECT_FOUND = {
  E146: { run: 0x51076F24, id: { reg: 'd3' } }, E147: { run: 0x51081609, id: { sp: 28 } },
  E144: { run: 0x50CF85CA, id: { reg: 'd3' } }, E139: { run: 0x50CA35F0, id: { sp: 28 } },
  E134: { run: 0x50CE448F, id: { sp: 28 } }, E137: { run: 0x50C4413F, id: { reg: 'd3' } },
  E125: { run: 0x50D29229, id: { reg: 'd3' } }, E142: { run: 0x50CC0285, id: { reg: 'd2' } },
  E118: { run: 0x50B78A3A, id: { reg: 'd3' } },
};
// RECORDING_MOVIE's function direct id (func_movie; src/fw/facts.mjs funcMovie) as the function name tables give it,
// rows {id, 2, name} after {0, 0, "NONE"} (D: E143's table 0x612c303c, row at 0x612c3180; E147's 0x612f17d8, row at
// 0x612f1928, one MYSET row more; E137's 0x60e65fa8, no AEL_CAMERACONTROL, AFL_CAMERACONTROL, WB_AUTO_LOCK or
// MF_CHANGE_RECORDING rows but AEL_AFL, BKT and MOVIE_TELECON; E125's 0x610219c8 skips id 13), each the id REC was
// seen to start but on E129, E132 and E133, where no REC started a function (X, docs/hle-gaps/4.5.md 4.5.3)
const MOVIE_FOUND = {
  E143: 27, E146: 27, E147: 28, E139: 27, E144: 27, E148: 27, E134: 27, E125: 27,
  E137: 26, E140: 26, E142: 26, E145: 26, E118: 26, E120: 26, E122: 26, E129: 26, E130: 26, E132: 26, E133: 26,
};
// The touch shutter's transactions (touch_shoot; src/fw/facts.mjs touchShoot): [the area question's id, the component's
// function, its object's word, the reply's allocator, the gesture's id, its kind], the exec being the port's place of
// E143's. E143's, E144's and E118's as read in their code by hand (D, docs/hle-gaps/4.3.md 4.3.84), the others' as the
// rule gave them
const TOUCH_SHOOT_REFUSED = [[0x50AC140F, 0x24, /no request built within 0x200 bytes after 0x50adac35/], [0x50AF7D20, 0x14, /the exec 0x50af7cbe does not keep a reply/],
  [0x50BCD19C, 0x08, /no instance getter ends within 8 bytes before 0x50bcd1a1/], [0x50DD5238, 0x50, /the image does not hold "OlyHfwOpeShoot::isTouchShootExc/]];
const TOUCH_SHOOT_FOUND = {
  E143: [988, 0x50BCD19D, 0x60362B4C, 0x50D9BA50, 984, 1],
  E146: [988, 0x50BDC6BD, 0x6036191C, 0x50DACAFF, 984, 1],
  E147: [988, 0x50BED78F, 0x6036B4B4, 0x50DB82C0, 984, 1],
  E144: [994, 0x5094E166, 0x61E45360, 0x50B1EB04, 990, 1],
  E148: [990, 0x50952772, 0x61E45DDC, 0x50B1BB1B, 986, 1],
  E139: [994, 0x50906C22, 0x61E86D50, 0x50AD3478, 990, 1],
  E134: [16456, 0x509203EE, 0x620BF724, 0x50AEC698, 16452, 1],
  E137: [989, 0x508A91D9, 0x61E9CDA0, 0x50A74B85, 985, 1],
  E142: [989, 0x5085A5F5, 0x61FAAA90, 0x50A2EC15, 985, 1],
  E140: [989, 0x5085376C, 0x61FAAAC4, 0x50A27C5D, 985, 1],
  E125: [16456, 0x50893DE8, 0x61F9FAF8, 0x50A6EBAD, 16452, null],
  E145: [999, 0x507AD922, 0x61A37248, 0x509876CA, 995, null],
  E133: [16456, 0x507E51D2, 0x6239AC64, 0x509BA05C, 16452, null],
  E130: [16456, 0x507F08D9, 0x6239B610, 0x509B9DBE, 16452, null],
  E129: [16456, 0x50778813, 0x62396918, 0x5094780C, 16452, null],
  E132: [16456, 0x5077AC35, 0x62396C44, 0x5095124C, 16452, null],
  E118: [16456, 0x507909C1, 0x615E1DF4, 0x5093FA60, 16452, null],
  E122: [16456, 0x507815B7, 0x61603C30, 0x5092FA58, 16452, null],
  E120: [16456, 0x5073D0B3, 0x615E38FC, 0x508E96D0, 16452, null],
};
// The sound component's level request and its readout's end (sound_level; src/fw/facts.mjs soundLevel): E143's and
// E142's as read in their code by hand (D: 0x50b8398e, the id at 0x50ac002d; 0x5080dd03, 0x50753f0d), the others' as
// the rule gave them; the page run on eleven ported bodies (X; test_recvolume.mjs, docs/model-survey.md finding 179)
const SOUND_LEVEL_FOUND = {
  E118: [13530, 0x5075337C], E120: [13530, 0x506FF68F], E122: [13530, 0x50743BF3], E125: [13530, 0x50849E69],
  E129: [13530, 0x50730664], E130: [13530, 0x507A6D28], E132: [13530, 0x50732842], E133: [13530, 0x50798950],
  E134: [13530, 0x508D5B27], E137: [669, 0x5085F956], E139: [671, 0x508BC1C3], E140: [671, 0x50806E34],
  E142: [671, 0x5080DD03], E143: [671, 0x50B8398E], E144: [671, 0x50902FD4], E145: [673, 0x50764AA0],
  E146: [671, 0x50B90D53], E147: [671, 0x50B9CBB2], E148: [671, 0x509036BC],
};
// The recording's seconds (movie_second; src/fw/facts.mjs movieSecond) on every ported body but E143, E146 and E147:
// E144's as read in its code by hand (D, 2026-12-23, docs/hle-gaps/4.3.md 4.3.77), the others' as the rule gave them,
// each callback run in a recording (X, test_movieid.mjs movieCounterSession); run, the recording byte while a movie
// runs, as read at the setter's call (D, a scan of all its callers on each image)
const MOVIE_SECOND_FOUND = {
  E144: { fn: 0x5031308E, time: 0xA269AD90, rec: 0xA269AD70, run: 3 },
  E148: { fn: 0x503175ED, time: 0xA26E94D4, rec: 0xA26E94B4, run: 3 },
  E139: { fn: 0x503101C9, time: 0xA26DD79C, rec: 0xA26DD77C, run: 3 },
  E134: { fn: 0x5032B7CA, time: 0xA28C469C, rec: 0xA28C467C, run: 3 },
  E137: { fn: 0x50300F26, time: 0xA265D4AC, rec: 0xA265D490, run: 3 },
  E142: { fn: 0x502E69E4, time: 0xA2734E00, rec: 0xA2734DE0, run: 3 },
  E140: { fn: 0x502F4E0B, time: 0xA2734E70, rec: 0xA2734E50, run: 3 },
  E125: { fn: 0x5031C9E2, time: 0xA276D52C, rec: 0xA276D510, run: 2 },
  E145: { fn: 0x502F2011, time: 0xA21F619C, rec: 0xA21F6180, run: 2 },
  E133: { fn: 0x502FBA0C, time: 0xA2AF3E84, rec: 0xA2AF3E68, run: 3 },
  E130: { fn: 0x503098E8, time: 0xA2B4A164, rec: 0xA2B4A148, run: 3 },
  E129: { fn: 0x502DDEF9, time: 0xA2B541E0, rec: 0xA2B541C4, run: 2 },
  E132: { fn: 0x502E03B2, time: 0xA2B54744, rec: 0xA2B54728, run: 2 },
  E118: { fn: 0x50520167, time: 0xA1C2FAD4, rec: 0xA1C2FAB8, run: 2 },
  E122: { fn: 0x505310D5, time: 0xA1C6FC1C, rec: 0xA1C6FC00, run: 2 },
  E120: { fn: 0x504F91FB, time: 0xA1C2EECC, rec: 0xA1C2EEB0, run: 2 },
};
// Its rate (movie_second_rate; movieSecondRate): when the rate code 24 is 24.00 a second, and the setting of a slow or
// quick movie, as read on E144, E148 and E118 (D), the others' as the rule gave them; undefined where movie_second is
const MOVIE_SECOND_RATE = (code) => MOVIE_SECOND_FOUND[code] && { true24: ['E118', 'E120', 'E122'].includes(code) ? 'never' : code === 'E148' ? 'always' : 'c4k',
  speed: code === 'E148' ? { setting: 27682, normal: 0 } : { setting: 61554, normal: 100 } };
// Its time code (movie_second_timecode; movieSecondTimecode): the functions as read on E144 and E118 and the others' by
// their trace strings' one user (D); none on E129, E130, E132, E133 and E145, whose strings have no user
const MOVIE_SECOND_TIMECODE_FOUND = {
  E144: { begin: 0x50327B3F, update: 0x50327A4B, end: 0x50327BDA, raw: 0xA269ADA8 },
  E148: { begin: 0x5032C1BB, update: 0x5032C0C7, end: 0x5032C256, raw: 0xA26E94EC },
  E139: { begin: 0x503245ED, update: 0x503244F9, end: 0x50324688, raw: 0xA26DD7B4 },
  E134: { begin: 0x5033F6A9, update: 0x5033F5B5, end: 0x5033F744, raw: 0xA28C46B4 },
  E137: { begin: 0x50317D4F, update: 0x50317C5B, end: 0x50317DEA, raw: 0xA265D4C4 },
  E142: { begin: 0x502FA195, update: 0x502FA0A1, end: 0x502FA230, raw: 0xA2734E18 },
  E140: { begin: 0x5030850C, update: 0x50308418, end: 0x503085A7, raw: 0xA2734E88 },
  E125: { begin: 0x5033461B, update: 0x50334527, end: 0x503346B6, raw: 0xA276D544 },
  E118: { begin: 0x505351B9, update: 0x505350D1, end: 0x50535250, raw: 0xA1C2FAEC },
  E122: { begin: 0x50545C1D, update: 0x50545B35, end: 0x50545CB4, raw: 0xA1C6FC34 },
  E120: { begin: 0x5050DE62, update: 0x5050DD7A, end: 0x5050DEF9, raw: 0xA1C2EEE4 },
};
// Its file's steps (movie_second_file; movieSecondFile): E144's, E142's and E118's as read in their code (D), the others'
// by the same forms; a recording on each leaves a file with them (X, test_movfile.mjs movfileOldSession)
const MOVIE_SECOND_FILE_FOUND = {
  E144: { open: 0x503E747F, block: 0xA26A408C, drive: 0xA26AA48C, fill: 0x5066C315, remove: 0x5068A8E6, kind: 4, quality: 7521 },
  E148: { open: 0x503EBF9E, block: 0xA26F3174, drive: 0xA26F9574, fill: 0x5066B0B0, remove: 0x50689764, kind: 4, quality: 7521 },
  E139: { open: 0x503E4672, block: 0xA26E3B70, drive: 0xA26E41F0, fill: 0x5062DF6D, remove: 0x5064BF68, kind: 4, quality: 7521 },
  E134: { open: 0x503FACFE, block: 0xA28CA550, drive: 0xA28CABD0, fill: 0x5063DC6C, remove: 0x5065F494, kind: 4, quality: 7521 },
  E137: { open: 0x503D0D40, block: 0xA2663518, drive: 0xA2663B98, fill: 0x505F3329, remove: 0x50611308, kind: 4, quality: 7521 },
  E142: { open: 0x503B6515, block: 0xA273CE80, drive: 0xA273D500, fill: 0x505F7459, remove: 0x50615361, kind: 4, quality: null },
  E140: { open: 0x503C3457, block: 0xA273B1BC, drive: 0xA273B83C, fill: 0x505F7212, remove: 0x50615110, kind: 4, quality: null },
  E125: { open: 0x503EA338, block: 0xA2772F00, drive: 0xA2773580, fill: 0x505EE650, remove: 0x5060C20F, kind: 4, quality: null },
  E145: { open: 0x503C112B, block: 0xA21FC064, drive: 0xA21FC6E4, fill: 0x50565F94, remove: 0x50584693, kind: 4, quality: null },
  E133: { open: 0x503C0281, block: 0xA2AF9CA0, drive: 0xA2AFA320, fill: 0x505B050E, remove: 0x505CE56D, kind: 4, quality: null },
  E130: { open: 0x503CC0AB, block: 0xA2B4FC7C, drive: 0xA2B502FC, fill: 0x505BE495, remove: 0x505DC34F, kind: 4, quality: null },
  E129: { open: 0x5039BE58, block: 0xA2B59D44, drive: 0xA2B5A3C4, fill: 0x50537178, remove: 0x505542E0, kind: 4, quality: null },
  E132: { open: 0x5039EE29, block: 0xA2B5A2B0, drive: 0xA2B5A930, fill: 0x505371D1, remove: 0x5055581D, kind: 4, quality: null },
  E118: { open: 0x50467173, block: 0xA1C1FDD4, drive: null, fill: 0x505512D8, remove: 0x5056B8DA, kind: 4, quality: null },
  E120: { open: 0x5044331B, block: 0xA1C1F34C, drive: null, fill: 0x505299CE, remove: 0x50543BD2, kind: 4, quality: null },
  E122: { open: 0x5047FDE3, block: 0xA1C5FB38, drive: null, fill: 0x50561B8F, remove: 0x5057891A, kind: 4, quality: null },
};
// The event broker init (broker.init; src/fw/facts.mjs brokerInit) as read at the functions (D: E143's lab
// BROKER_INIT, E139's hand override's place before the rule, E137's, called by its wrapper 0x501dbcc5), and the
// places of E143's the maps gave (E146, E147, E144, E134, E145), which the rule's agree with (X)
// E122's init opens with two calls on the queue's id and is called by its wrapper 0x501a825a (D)
const BROKER_FOUND = {
  E143: 0x502A48B6, E139: 0x501EE6F6, E137: 0x501DBCDB, E146: 0x502BBB36, E147: 0x502CD3BA, E144: 0x501ECFE6,
  E134: 0x501E3E93, E145: 0x501E44E1, E122: 0x501A8270,
};
// The error log (errlog.entry; src/fw/facts.mjs errlogEntry): E143's as the lab gives it (src/lab/rtos.mjs ERRLOG,
// D), the places of E143's the maps gave (E146, E147, E144, E139, E134, E137, E142, E140, E125, E145), and on the
// bodies whose maps place none the callee of the hardware-timer start's errlog `mov 0x19000401,d0; call` (E133
// 0x5005175b, E130 0x500517dd, E129 0x500562ca, E132 0x500562a6) or, on the E118 family, which has no such call, the
// callee most often called right after `mov imm32,d0` (X, a byte scan; each tests the id's module, D)
const ERRLOG_FOUND = {
  E143: 0x50047313, E146: 0x50047F1A, E147: 0x50047A34, E144: 0x50041D51, E139: 0x50043A9F, E134: 0x500453BD,
  E137: 0x5003E9A9, E142: 0x500417E8, E140: 0x50041672, E125: 0x50041A17, E145: 0x500407F2, E133: 0x50040112,
  E130: 0x5003FDA7, E129: 0x50040967, E132: 0x50040943, E118: 0x5000318E, E122: 0x50003195, E120: 0x500031B7,
  E148: 0x500421E7,
};
// The remaining-shots query (card.shots_query; src/fw/facts.mjs shotsQuery): E143's as the lab gives it
// (src/lab/camapp.mjs SHOTS_QUERY, D), the places of E143's the maps gave (E146, E147, E144, E139, E134, E137, E125),
// and on the other bodies the function their application's getAvailableShootCount calls for the count (D: E142's,
// E140's and E145's module-0x2800c wrapper, which S-CARD answers in their sessions, X; E133's, E130's, E129's and
// E132's wrapper of that module; the E118 family's with no trace)
// The card slots' detect states (card.detect; src/fw/facts.mjs cardDetect): the table the drive status's card-present
// test reads and its drive bound, as a separate byte scan for that test found them (X; E143's D at 0x5087bc22)
const DETECT_FOUND = {
  E143: [0xA33AF3D4, 2], E146: [0xA33E2088, 2], E147: [0xA33C9C50, 1], E144: [0xA27018B8, 1], E139: [0xA27487C0, 2],
  E134: [0xA290FE74, 2], E137: [0xA2680C10, 1], E142: [0xA2787684, 1], E140: [0xA2785998, 1], E125: [0xA27A10F8, 2],
  E145: [0xA2219288, 1], E133: [0xA2B16D0C, 1], E130: [0xA2B6A660, 1], E129: [0xA2B747D8, 1], E132: [0xA2B74D4C, 1],
  E118: [0xA1C47794, 1], E122: [0xA1C878DC, 1], E120: [0xA1C46B78, 1], E148: [0xA2750A68, 1],
};
// The second card slot (card.slots; src/fw/facts.mjs cardSlots; docs/hle-gaps/4.8.md 4.8.12): E143's as read by hand (D:
// the SD driver's detect 0x508b0221 with its helper 0x508b0859, the GIO codes 0x0200000f / 0x02000010 through the
// class-2 reader 0x50052e28 to the IO expander's input shadow 0xa32c5310, the command layer's port index +12, the
// record controller's settings 1129 and 1130 at 0x50c73f16), E146's by the same reading of its code (D: 0x508ca01d,
// 0x508ca655, 0x50c81e24); no other body has the detect helper's form (X: the rule reads none on the 17 others). The
// other two-slot bodies' UI_IN-level detects as read by hand (docs/hle-gaps/4.8.md 4.8.17, D: E139's detect 0x5066466d
// with the helper 0x50664a3d `clr d0; retf`, E134's 0x50678449 and E125's 0x50622561 of their own, each asking for
// 0x1506 and 0x1518; the port index +12 at their command layers) with the save settings their remaining-shots
// queries load (D: E139 0x502f7d26 / 0x502f7d6c, E134 0x50313e68 / 0x50313eae, E125 0x503073b1 / 0x503073f7)
const SLOTS_E143_FAMILY = (fn) => ({ port: 12, detect: { fn, switches: [0x1506, 0x1518], pins: [[0xA32C5314, 7], [0xA32C5318, 0]] }, record: { mode: 1129, slot: 1130 } });
const SLOTS_LEVEL = (fn, mode, slot) => ({ port: 12, detect: { fn, switches: [0x1506, 0x1518], pins: null }, record: { mode, slot } });
const SLOTS_FOUND = { E143: SLOTS_E143_FAMILY(0x508B0221), E146: SLOTS_E143_FAMILY(0x508CA01D), E139: SLOTS_LEVEL(0x5066466D, 1129, 1130),
  E134: SLOTS_LEVEL(0x50678449, 1130, 1131), E125: SLOTS_LEVEL(0x50622561, 1137, 1138) };
// The card's lock switch (card.protect; src/fw/facts.mjs cardProtect; docs/hle-gaps/4.8.md 4.8.50) as read by hand (D):
// E143's write-protect read 0x508b01f7 with its helper 0x508b0824 over the GIO codes 0x02000015 and 0x02000016, whose
// pins 21 and 22 the expander driver keeps in bits 5 and 6 of the shadow word 0xa32c5318; E146's 0x508c9ff3 with
// 0x508ca620, the same; E147's 0x508ce817, whose helper 0x508cec83 answers 0 and whose fallback 0x508cec25 tests bit 8
// of 0x9b880a00 for its one slot. None on the 16 others
const PROTECT_EXPANDER = (fn) => ({ fn, pins: [[0xA32C5318, 5], [0xA32C5318, 6]], expander: [21, 22] });
const PROTECT_FOUND = { E143: PROTECT_EXPANDER(0x508B01F7), E146: PROTECT_EXPANDER(0x508C9FF3), E147: { fn: 0x508CE817, pins: [[0x9B880A00, 8]], expander: null } };
// The card's file system seams (storage; src/fw/facts.mjs fileSystem): E143's as src/fw/models.mjs gave them by hand
// before the rule (D, its storage entry; the tasks then by their entries 0x50894e37 and 0x5087cda8, whose starts read
// the id words), and of a body of each lineage the bring-up, FILECLBK's entry and busy word, the NAND access and the
// drive status as read in their code (D: E146 0x508a9a6d / 0x508a9adc, the busy store at 0x508a9ad3; E144 0x50685108 /
// 0x50685177, its area read 0x5068251a; E134 0x50659a4e / 0x50659ac4, whose FILECLBK sets no byte first; E125's drive
// status after its `clr d2`, 0x5061cb03), and FILECLBK's reply (`mov (a0),d1; cmp 0,d1; beq`: E143 0x508900c4, E146
// 0x508a9ea4, E144 0x50685533, E134 0x50659e95, D); the E118 family's forms as read in E122's code (D: the bring-up
// 0x5057799c called at 0x501867d3, FILECLBK 0x50577a0c and its reply 0x50577e41, the record read 0x5056482c and its
// size 0x50579b21, the command layer 0x50581242 with its status at +62 and its response at +28, the album manager's
// init 0x505885df, the drive status 0x5057e8e3, the flush's return 0x5056f480, dosfat's end 0x5056958e storing no
// error); dosfat's error store E143 0x50881736 (D); the card line's switch by a request, E118's (D: the request built
// at 0x5057e30c, sent through 0x5015ee69 and polled from 0x5057e34a, its callback 0x5057e2fe, code 42), none where
// a pin is set (E122 0x50582b1b, D)
const STORAGE_FOUND = {
  E143: { init: 0x5088FC8D, tasks: [0x60042D42, 0x60042D2A], fileclbk: { entry: 0x5088FCFC, queue: 0x1F, busy: 0x62AE4CD0, reply: 0x508900C4 },
    nand: { access: 0x500022C2, area: [0x41A00000, 0x80000], read: 0x10200, write: 0x10100 }, command: 0x508AD03C,
    command_fields: { code: 24, arg: 28, resp: 32, buffer: 48, count: 52, block: 56, status: 74 }, album_init: 0x508B67E8, status: 0x508A8327,
    fat_error: 48 },
  E146: { init: 0x508A9A6D, fileclbk: { entry: 0x508A9ADC, queue: 0x1F, busy: 0x62B3CDC8, reply: 0x508A9EA4 } },
  E144: { init: 0x50685108, fileclbk: { entry: 0x50685177, queue: 0x22, busy: 0x6214F900, reply: 0x50685533 }, nand: { access: 0x5003B76C, area: [0x406A0000, 0x60000], read: 0x102, write: 0 } },
  E134: { init: 0x50659A4E, fileclbk: { entry: 0x50659AC4, queue: 0x22, busy: 0x623A935C, reply: 0x50659E95 } },
  E125: { status: 0x5061CB03 },
  E122: { init: 0x5057799C, fileclbk: { entry: 0x50577A0C, queue: 0x22, busy: 0x618C8FF8, reply: 0x50577E41 },
    nand: { access: 0x500510C1, area: [0x402A0000, 0xBE00], read: 0x103, write: 0 }, command: 0x50581242,
    command_fields: { code: 20, arg: 24, resp: 28, buffer: 44, count: 48, block: 52, status: 62 }, album_init: 0x505885DF,
    status: 0x5057E8E3, cflush: 0x5056F480, fat_error: null, card_switch: null },
  E118: { card_switch: { send: 0x5015EE69, ret: 0x5057E34A, callback: 0x5057E2FE, code: 42 } },
};
const SHOTS_FOUND = {
  E143: 0x50419164, E146: 0x50414A5F, E147: 0x50422B7E, E144: 0x502FAB48, E139: 0x502F7CEB, E134: 0x50313E2D,
  E137: 0x502EC70F, E142: 0x502C79DB, E140: 0x502D63A0, E125: 0x50307376, E145: 0x502CEB73, E133: 0x502DAB10,
  E130: 0x502E943F, E129: 0x502BB7E3, E132: 0x502BD1C7, E118: 0x502C2877, E122: 0x502E3440, E120: 0x502BD9A9,
  E148: 0x502FED34,
};
// CPU 0's init task and OlyTaWu (rtos.init_task, rtos.ta_wu; src/fw/facts.mjs initTask, taWu) at the port's places of
// the kcb and wup_tsk: E143's as the lab gives them (src/lab/kernel.mjs INIT_TASK_ENTRY, src/lab/rtos.mjs; D: the
// cores spec's BOOT_CPU0), E148's as read there (D: the entry 0x5003112e, the wrapper's call 0x5003099e), E144's as its
// hand overrides gave them before the rules (D: task 1 at 0x60038b78, the wrapper's call 0x5003099e), the places the
// maps or the carry gave on E146, E147, E139, E134, E137 and (OlyTaWu) E142, E140 and E145 (X), and the others as a
// separate read of each table's rows and of each wup_tsk caller's opening found them (X)
const rt = (init_task, ta_wu) => ({ init_task, ta_wu });
const RTOS_FOUND = {
  E143: rt(0x5002CCA5, 0x5002C6A7), E146: rt(0x5002CD1F, 0x5002C721), E147: rt(0x5002CCA5, 0x5002C6A7),
  E144: rt(0x5003112E, 0x5003099B), E139: rt(0x5003112E, 0x5003099B), E134: rt(0x50031155, 0x50030903),
  E137: rt(0x50031127, 0x50030994), E142: rt(0x50032138, 0x500319A5), E140: rt(0x50032138, 0x500319A5),
  E125: rt(0x500311BA, 0x500309BE), E145: rt(0x50031198, 0x5003099B), E133: rt(0x50032177, 0x50031992),
  E130: rt(0x500321A3, 0x500319BE), E129: rt(0x500321A6, 0x500319BE), E132: rt(0x500321A3, 0x500319BE),
  E118: rt(0x50049D7F, 0x500488B7), E122: rt(0x50049D77, 0x500488AF), E120: rt(0x50049D7F, 0x500488B7),
  E148: rt(0x5003112E, 0x5003099B),
};
// The calls of tsnd_dtq (rtos.tsnd_sites; src/fw/facts.mjs tsndSites): how many each body has (X, a byte scan at the
// port's place of tsnd_dtq); E143's are the lab's list (src/lab/play.mjs TSND_SITES, D)
const TSND_COUNT = {
  E143: 11, E146: 11, E147: 11, E144: 11, E139: 11, E134: 11, E137: 11, E142: 11, E140: 11, E125: 11, E145: 9, E133: 8,
  E130: 8, E129: 8, E132: 8, E118: 8, E122: 8, E120: 8, E148: 11,
};
const E143_TSND = [0x5002C187, 0x5002C1F1, 0x5002D516, 0x50031662, 0x509B242A, 0x509B2473, 0x5100B7EC, 0x5100B880, 0x518013FA,
  0x5180A529, 0x518919FA];
// The settings-DB init's flash save return (store.db_save; src/fw/facts.mjs dbSave) at the port's places of the DB init
// and the flash save: E143's as the lab gives it (src/lab/menu.mjs FLASH_SAVE_RETURN, D), the places the maps or the
// carry gave on E147, E144, E146, E139, E134, E125 and E137 (X), and E142's, the return of the save at 0x5029039c that
// S-FLASHSAVE met in its DB init (D, X)
const STORE_FOUND = {
  E143: 0x503C5537, E147: 0x503CFE53, E144: 0x502AF908, E146: 0x503C5EE2, E139: 0x502AA1A9, E134: 0x502C4E8B,
  E125: 0x502B9F83, E137: 0x502A4891, E142: 0x502903A3,
};
// The application's flash saves (store.app_saves; src/fw/facts.mjs appSaves): the returns found without the rule,
// which each body's list must hold (E144's and E139's hand flash_save_returns before the rule, D; E142's two that
// S-FLASHSAVE met in its start, X), and how many each body has (X, a byte scan of the flash save's calls)
const APP_SAVES_FOUND = {
  E144: [0x508766E8], E139: [0x50831128], E142: [0x5078949F, 0x5078995F],
};
const APP_SAVES_COUNT = {
  E143: 3, E147: 3, E146: 3, E144: 3, E139: 3, E134: 3, E125: 5, E137: 5, E142: 5, E140: 5, E145: 5, E133: 5, E130: 5,
  E129: 5, E132: 5, E118: 5, E122: 5, E120: 5, E148: 3,
};
// The settings stores as S-NVRAM keeps them (nvram; src/fw/facts.mjs nvramStores): E143's and E118's as
// src/lab/menu.mjs and src/fw/models.mjs gave them by hand before the rule (D, X), B's format of E146 and E147
// likewise, the save's post of E144 and E134 and the mirrors of E137 as disassembled (D: 0x5003c6e4.., 0x5003ddbf..,
// the bootstrap)
const NVRAM_FOUND = {
  E143: NVRAM_E143, E146: { b: NVRAM_E143.b }, E147: { b: NVRAM_E143.b },
  E118: { write_op: 0, post: null, cflush_return: null, mirrors: { M: [0xA1E92C00, 0x20000], E: [0xA1EB2C00, 0x10000] },
    b: { format: 0x0009, at: 0x04, words: 15 }, replace_info: [], restore_saves: true },
  E144: { write_op: 0, post: 0x5003B841, mirrors: { M: [0xA29D7000, 0x40000], E: [0xA2A57000, 0x10000] }, restore_saves: false },
  E134: { post: 0x5003CEED, replace_info: [] }, E137: { post: null, mirrors: { M: [0xA294E000, 0x40000], E: [0xA298E000, 0x10000] } },
  E129: { b: { format: 0x000C, at: 0x0C, words: 13 } }, E145: { b: { format: 0x000D, at: 0x0C, words: 13 } },
};
// The control: E143's image with store E's size load (`mov 196608,d0` at 0x50040c0e, D) taken out is refused
function nvramControl(img, dbSave) {
  const x = Uint8Array.from(img), a = { boot: REGISTRY_INIT_E143, save: STORE_SAVE_E143, write: NAND_WRITE_E143, cflush: K_CFLUSH_E143, dbInit: DB_INIT_E143, dbSave };
  x.fill(0xcb, 0x40c0e, 0x40c14);
  try { nvramStores(x, a); return false; } catch (e) { return /nvramStores: the registry bootstrap 0x50040aeb sets store E up by/.test(e.message) && same(nvramStores(img, a), NVRAM_E143); }
}
// The touch I2C functions' length arguments (touch_args; src/fw/facts.mjs touchArgs) at the port's places: E143's as the
// lab read them before the rule (src/lab/display.mjs: the write's u16 at sp+20, the read's a1; D, 0x501e4e10 and
// 0x501e4f2e), E144's and E142's driver's (D: E142's write `movhu (292,sp),d2` after `add -268,sp`, its read
// `movhu (40,sp),d0` at 0x5016cc87; E144's the same at 0x5018aab3 and 0x5018ae92) and E134's (X, a walk of each);
// the read's register address, E143's d1 (S-TPREG's register), the E144 driver's d1 and a1 (D: E144's read opens
// `mov a1,d0; movbu d0,(12,sp); movbu d1,(13,sp)` at 0x5018adf5 and sends the two at 0x5018ae80..0x5018ae8c; E142's
// at 0x5016cbea, E134's at its read)
const ta = (w, r) => ({ write_len: { sp: w }, read_len: r === 'a1' ? { reg: 'a1' } : { sp: r }, read_addr: r === 'a1' ? ['d1'] : ['d1', 'a1'] });
const TOUCH_ARGS_FOUND = { E143: TOUCH_ARGS_E143, E147: ta(20, 'a1'), E144: ta(24, 40), E142: ta(24, 40), E134: ta(152, 36) };
// The strobe's charge task STB_CHARGE (strobe_charge; src/fw/facts.mjs strobeCharge) per body, as a byte scan outside the
// rule gave the init and the id word (X, 2026-12-23) and the rule the property table's fill (E143's is takeFills'; E118
// and E120 have none; docs/model-survey.md finding 172)
const STROBE_CHARGE_FOUND = {
  E143: STROBE_CHARGE_E143,
  E146: { init: 0x501B4309, id_word: 0x60042D96, props: { fill: 0x501C6EB6, table: 0x60350580, count: 122 } },
  E147: { init: 0x501BC332, id_word: 0x60042D16, props: { fill: 0x501CEEA0, table: 0x6035A038, count: 122 } },
  E144: { init: 0x5015DBC1, id_word: 0x6004137A, props: { fill: 0x501701B0, table: 0x61E35F3C, count: 116 } },
  E148: { init: 0x5015E4CA, id_word: 0x60041392, props: { fill: 0x50170BCE, table: 0x61E361B0, count: 121 } },
  E139: { init: 0x5015EFCD, id_word: 0x6004118C, props: { fill: 0x501714A3, table: 0x61E76068, count: 117 } },
  E134: { init: 0x501573DA, id_word: 0x600413F4, props: { fill: 0x50169F23, table: 0x620AEB54, count: 117 } },
  E137: { init: 0x5014BCFF, id_word: 0x60040B58, props: { fill: 0x5015D9F4, table: 0x61E8E75C, count: 116 } },
  E142: { init: 0x5014118E, id_word: 0x60040924, props: { fill: 0x50153670, table: 0x61F9AD74, count: 117 } },
  E140: { init: 0x5014120B, id_word: 0x600408F8, props: { fill: 0x501536C6, table: 0x61F9AEDC, count: 117 } },
  E125: { init: 0x5015D2D2, id_word: 0x60040C3E, props: { fill: 0x5016FBD9, table: 0x61F8ED14, count: 117 } },
  E145: { init: 0x50159420, id_word: 0x600411FC, props: { fill: 0x50162454, table: 0x61A2C600, count: 104 } },
  E133: { init: 0x50145972, id_word: 0x60420BD0, props: { fill: 0x501567FD, table: 0x6238D114, count: 113 } },
  E130: { init: 0x501536FA, id_word: 0x60420A8C, props: { fill: 0x5015CD78, table: 0x6238D400, count: 107 } },
  E129: { init: 0x5014794C, id_word: 0x60420EF4, props: { fill: 0x501507D6, table: 0x6238C8EC, count: 104 } },
  E132: { init: 0x501479B4, id_word: 0x60420F9C, props: { fill: 0x501507C4, table: 0x6238C8EC, count: 104 } },
  E118: { init: 0x5029FF0B, id_word: 0x60040D0E, props: null },
  E122: { init: 0x502B1B55, id_word: 0x60040D22, props: { fill: 0x502BA734, table: 0x615FD4F8, count: 106 } },
  E120: { init: 0x50294A16, id_word: 0x60040C82, props: null },
};
// The PC state's USB-disconnect power-off post (power_off.usb_disconnect; src/fw/facts.mjs usbPowerOff) as read at
// the calls (D: E143's after its trace load 0x5106174a; E144's and E139's S-NOPOWEROFF call_skips as src/fw/models.mjs
// gave them by hand before the rule; E137's `mov 7,d0; mov a2,a0; call 0x50c3b781`, which E137's start reaches, X),
// none on E118, which holds no "startPowerOff"
// The change task the EVF's first open creates (display.change_entry; src/fw/facts.mjs displayChangeEntry), the entry
// as the creation loads it (D: E144 0x501747f4, E148 0x50175345, E142 0x50157e7b, E139's packet store 0x50175bde) and
// as the EVF starts of E144, E139, E134, E137, E140 and E130 ask the kernel to start (X); none where the change task is
// static or the name is not held, or held and loaded nowhere (E118, E120 and E122, X)
const CHANGE_ENTRY_FOUND = {
  E143: null, E146: null, E147: null, E144: 0x50173B55, E139: 0x50174F55, E134: 0x5021007A, E137: 0x5016187E,
  E142: 0x50157137, E140: 0x5015713E, E125: null, E145: null, E130: 0x50200556, E133: 0x501F123F, E129: null, E132: null,
  E148: 0x501746A6, E118: null, E122: null, E120: null,
};
const POWER_OFF_FOUND = {
  E143: 0x510617BD, E144: 0x50CF0E21, E139: 0x50C9BDCC, E137: 0x50C3EF76, E118: undefined,
};
// The play component's wrappers (play.wrappers; src/fw/facts.mjs componentWrappers) at the port's place of the getter:
// E143's the lab's PLAY_COMPONENT (D, in its order), E137's ten as read at their getter calls (D), and how many the
// others have (X; E148's as many as its getter 0x50af557a has calls; none on E118, E120 and E122, whose ports place no
// getter); where the map placed all sixteen of E143's (E146, E147, E144, E139, E134, E125) the port's places
// are among the rule's (X)
const WRAPPERS_FOUND = {
  E143: [0x50ACF156, 0x50ACF174, 0x50ACF18E, 0x50ACF1A8, 0x50ACF1E0, 0x50ACF1FA, 0x50ACF217, 0x50ACF233, 0x50ACF251,
    0x50ACF2AF, 0x50ACF2CB, 0x50ACF2E7, 0x50ACF303, 0x50ACF31F, 0x50ACF33C, 0x50ACF356],
  E137: [0x507BC059, 0x507BC077, 0x507BC091, 0x507BC0AB, 0x507BC0C7, 0x507BC0FF, 0x507BC119, 0x507BC13F, 0x507BC15C,
    0x507BC178],
  E146: 16, E147: 16, E144: 16, E139: 16, E134: 18, E125: 17, E142: 10, E140: 10, E132: 9, E133: 9, E129: 8, E130: 8,
  E145: 8, E148: 16, E118: 0, E122: 0, E120: 0,
};
// The GUI canvas, its OSD banks and the kind-3 area (gui; src/fw/facts.mjs guiCanvas): E144's and E139's as
// src/fw/models.mjs gave them by hand before the rule (D: E144 the record creator 0x50ca4d4d..84 and 0x50ca4dd8..e1,
// the bank setup 0x503ebfe3..0x503ec03d; E139 0x50c52548..5d, 0x503e9128..0x503e9176), and E143's as src/lab/osd.mjs
// gives them (D: the creator 0x5101146b..0x51011503, the bank setup 0x50533df2..0x50533e5f), on which E147 ran
// before the rule (X: bin/modelcheck.mjs)
const E143_GUI = { stride: 1664, height: 1200, banks: [[0xB7C31000, 0x1E7800, 2], [0xB7862000, 0x1E7800, 2], [0xB7493000, 0x1E7800, 2]], kind3: [0xB6ECC800, 2400] };
const E144_BANKS = [[0xAFCA0000, 0xD8000, 4], [0xAF940000, 0xD8000, 4], [0xAF5E0000, 0xD8000, 4]];
const GUI_FOUND = {
  E143: E143_GUI, E147: E143_GUI,
  E144: { stride: 1152, height: 768, banks: E144_BANKS, kind3: [0xAF3C3000, 1536] },
  E139: { stride: 1152, height: 768, banks: E144_BANKS, kind3: [0xAF270000, 1536] },
};
// MM's bank 0 pool construction (src/fw/facts.mjs mmBank0, the E143 family's dram_size rule mmDramSize: 512 MiB), as
// read (D: E143 0x50533ba4 `mov 0xa31f4e9c,a0; mov 0xb8000000,d0; mov 0x1ffec00,d1; mov 0,a1; call 0x5053733b`, bank
// 1's `mov 256,a1` at 0x50533bdc; X: the bank table 0x606dc498's entry 0 holds that pool, +8 0xb8000000, +12
// 0x1ffec00, in a live-view session; E146's and E147's sites by the rule, X, 2026-11-23)
const MM_BANK0_FOUND = {
  E143: { pool: 0xA31F4E9C, base: 0xB8000000, block: 0x1FFEC00, at: 0x50533BA4 },
  E146: { pool: 0xA31F4E58, base: 0xB8000000, block: 0x1FFEC00, at: 0x50510D83 },
  E147: { pool: 0xA31F5208, base: 0xB8000000, block: 0x1FFEC00, at: 0x5051FF0C },
};
// MM's live-view bank 0x0a (board.lv_bank; src/fw/facts.mjs lvBank): the element's picture and base in each image, five
// elements everywhere (D: E143 0x50533dc1, E144 0x503ebfa1; X: E144's, E139's and E130's own MM getter gives the first
// element's address there in a session, docs/model-survey.md finding 169)
const LV_BANK_FOUND = Object.fromEntries([['E143 E146 E147', 0x98D4D800, [5568, 2160]], ['E139 E134 E125', 0xFAAF7400, [4128, 2160]],
  ['E144 E148 E137 E142 E140 E145', 0xDEC39800, [1920, 1080]], ['E133 E130', 0xBE33D3C0, [1920, 1080]], ['E129', 0xBE2AB3C0, [1920, 1080]],
  ['E132', 0xBE2773C0, [1920, 1080]], ['E118 E120', 0xBE47D3C0, [1920, 1080]], ['E122', 0xAE47D3C0, [1920, 1080]]]
  .flatMap(([codes, base, area]) => codes.split(' ').map((c) => [c, { base, size: 2 * area[0] * area[1], count: 5, area }])));
// The through-image API of the kind-2 bodies, the display state it fills and its request's layout (display.through;
// src/fw/facts.mjs throughApi; X: each body's live view on through it leaves the request's start in the state's first
// word, test/test_k2lv.mjs). The map had the state unplaced on E134 and E145 and the API on E145, E129 and E132 at the
// getter 29 bytes before it, which returns (D)
const THROUGH_FOUND = {
  E144: { api: 0x5017256E, state: 0xA26920AC, stride: 3624, cut: 0, area: true }, E148: { api: 0x50172C79, state: 0xA26DF38C, stride: 3624, cut: 0, area: true },
  E139: { api: 0x50173969, state: 0xA26D3CD4, stride: 3624, cut: 0, area: true }, E134: { api: 0x5016B245, state: 0xA28BABE8, stride: 3624, cut: 0, area: true },
  E137: { api: 0x501600F7, state: 0xA26538C4, stride: 3624, cut: 0, area: true }, E142: { api: 0x50155AB7, state: 0xA272C538, stride: 3624, cut: 0, area: true },
  E140: { api: 0x50155B24, state: 0xA272C58C, stride: 3624, cut: 0, area: true }, E145: { api: 0x501634A9, state: 0xA21C32AC, stride: 3648, cut: 0, area: true },
  E133: { api: 0x50157948, state: 0xA2AE7D00, stride: 3648, cut: 4, area: true }, E130: { api: 0x5015DEBE, state: 0xA2B3E130, stride: 3648, cut: 4, area: true },
  E129: { api: 0x50151861, state: 0xA2B22440, stride: 3648, cut: 4, area: true }, E132: { api: 0x5015184F, state: 0xA2B22444, stride: 3648, cut: 4, area: true },
  E125: { api: 0x50170EEC, state: 0xA2764DDC, stride: 3648, cut: 4, area: false }, E143: null, E146: null, E147: null, E118: null, E122: null, E120: null };
// The rec view component's state word and standby value (recview; D: E143 entryStandby 0x50c65ff2 -> 0x50c66a25 ->
// 0x50ab5fe7, E142 0x508f1cee -> 0x508f2721 -> 0x5074b31c, whose word E142's getRecViewState gate 0x5074b283 reads)
// and, read by form where the trace is not held, E120's (D: the standby entry 0x507913eb -> 0x50791b40 -> 0x50654c29,
// the word its gate 0x50654ba2 reads, which takes 1 for none), E118's (0x507e4e41 -> 0x506a7cff, its gate 0x506a7c75)
// and E122's (0x507d53b9, its gate 0x50696381)
// The mode dial's code table and the names of its codes (mode_dial; src/fw/facts.mjs modeDial): E143's as the lab gives
// them (D: the table 0x602243a0 its dial-index reader 0x5014c0de reads, the MODEDIAL_ pairs 0x51a389fb), and E147's, whose
// table 0x60240b00 holds MY_MODE5 63 where E143's has MOVIE, named by its modedial_to_code table 0x5034c894 (D);
// E118's and E120's, whose readers 0x501675f2 and 0x5015e30d read theirs through 0x5016a090 and 0x50160c54 (D)
const OLD_DIAL_NAMES = [[1, 'P'], [2, 'A'], [3, 'S'], [4, 'M'], [10, 'MOVIE'], [42, 'SCENE_NAVIGATION'], [49, 'I_AUTO'], [51, 'ARTFILTER'], [57, 'PHOTO_SESSION']];
const MODE_DIAL_FOUND = { E143: MODE_DIAL_E143, E147: { table: 0x60240B00, names: [[1, 'P'], [2, 'A'], [3, 'S'], [4, 'M'], [53, 'MY_MODE1'],
  [54, 'MY_MODE2'], [55, 'MY_MODE3'], [56, 'MY_MODE4'], [62, 'B'], [63, 'MY_MODE5']] },
  E118: { table: 0x601B2BD0, names: OLD_DIAL_NAMES }, E120: { table: 0x601A8FD8, names: OLD_DIAL_NAMES } };
const RECVIEW_FOUND = { E143: { word: 0x6035E9C8, standby: 1 }, E142: { word: 0x61FA73A0, standby: 1 },
  E120: { word: 0x615E07A0, standby: 1 }, E118: { word: 0x615DEC74, standby: 1 }, E122: { word: 0x61600A74, standby: 1 } };
// The touch controller's INT wait (touch_int; src/fw/facts.mjs touchIntWait): E120's and E122's (D: the waits
// 0x502d9b0c and 0x5030c426, called before the "TP INT TIME OUT" trace at 0x502d0296 and 0x50302930, their polls of
// the word the pin-30 callback 0x502da12c / its E122 counterpart sets), E144's of the other form (D: the wait
// 0x5018a924 the open calls at 0x50181efb, its poll of the word the pin-120 callback 0x5018b191 sets) and E125's of
// the first (D: the wait 0x5022d4d4 the open calls at 0x5022a568); E118's inline one (D: its power-up list's loop
// calls the INT word getter 0x502e4764 at 0x502e3ffd, then `cmp 1,d0`, and loads "TP INT TIME OUT" at 0x502e400c);
// none on E143
// The GUI state table's bound (gui_states.parents; src/fw/facts.mjs stateTableBound) at the port's place of E143's
// table: E143's 12 (D: `cmp 12,d3; lcs` at 0x5124b478 in the name lookup that loads the table at 0x5124b467) and
// E145's 18 (D: 0x50de87bf, after the load at 0x50de87ae)
const STATES_FOUND = { E143: 12, E145: 18 };
// The nav bring-up's facts (src/fw/facts.mjs menuState, iconStores, apiObject, guiDevices; docs/model-survey.md
// finding 160): E143's (D: the state table's SS_MENU row 0x0b and its ID_ST_MENU child 2; the icon stores at
// 0x51257d46..53; the API getter 0x50b4e3f0's `mov (0x603613b0),a0`; the device loop 0x510bbcc7..0x510bbd1d), E144's
// (D: its 0x1102; the stores at 0x50f1eb09..14; its getter 0x508cdd5d, the hand override's word; the loop 0x50d30aa9),
// E148's (D: the stores at 0x50ef8e7e..88, its getter 0x508cddb3) and E137's and E122's device loops (D: 0x50c730a6,
// stride 164, the struct of 72 bytes; 0x50baad72, stride 160, the struct at sp + 40)
const NAV_FOUND = {
  E143: { menu: 0x0B02, icons: { table: 0x62B3E364, table_at: 0, aux: 0x60370AF8, aux_at: 4 }, api: { getter: 0x50B4E3F0, word: 0x603613B0 }, devices: { devices: 0x62B3DC94, stride: 168, count: 3, callback_at: 108 } },
  E144: { menu: 0x1102, icons: { table: 0x62319A80, table_at: 'record', aux: 0x61E5BB80, aux_at: 16 }, api: { getter: 0x508CDD5D, word: 0x61E43B5C }, devices: { devices: 0x62319700, stride: 168, count: 3, callback_at: 108 } },
  E148: { menu: 0x0B02, icons: { table: 0x62353EEC, table_at: 0, aux: 0x61E53FE8, aux_at: 4 }, api: { getter: 0x508CDDB3, word: 0x61E44380 } },
  E137: { devices: { devices: 0x6230DB34, stride: 164, count: 3, callback_at: 104 } },
  E122: { icons: { table: 0x61A8E328, table_at: 'record', aux: 0x61618A70, aux_at: 16 }, devices: { devices: 0x61A8DFE8, stride: 160, count: 3, callback_at: 104 } },
};
// The enlarged view's step table (play.zoom_steps; src/fw/facts.mjs zoomSteps) as read at each getter's first loop (D:
// E143's `add 0x60e636d8,a1` at 0x50bc048b), and the status word's place in getEnlargeInfo's record
// (play.enlarge_status; enlargeStatus) as read in each converter (D: E143's `mov (56,a1),d0`, E142's `mov (40,a1),d0`
// at 0x507fae9a)
const ZOOM_FOUND = {
  E143: [0x60E636D8, 56], E146: [0x60E76FBC, 56], E147: [0x60E84378, 56], E144: [0x60BE3B04, 56], E148: [0x60BE35A4, 56],
  E139: [0x60B96434, 56], E134: [0x60BA3444, 56], E125: [0x60B26CC0, 56], E142: [0x60AF6D84, 40], E140: [0x60AE84A8, 40],
  E137: [0x60B28448, 40], E133: [0x60E58E50, 40], E145: [0x60A3E894, 40], E130: [0x60E567D4, 40], E129: [0x60DDBC94, 40],
  E132: [0x60DE65A8, 40], E118: [0x609D9DD0, 40], E120: [0x60B13314, 40], E122: [0x609CA8EC, 40] };
// The still information's layout (play.still; src/fw/facts.mjs stillFields) at the port's place of E143's converter
// 0x50acc981: E143's (D: `mov (148,a3),d0` to the GUI's +56 at 0x50accaf3, `mov (100,a3),d0` to +88 at 0x50accaa4,
// the u32 +100 S-PLAYCOMP's pattern found), E122's (D: 0x506a9e36 and 0x506a9deb, `movhu (90,a3),d0`), E144's at the
// call after its getStillInfo wrapper's (0x5084c88b, its expanded image; X: the rule), and by the record form E134's
// (D: its converter 0x5082c25e, the information in d3, `mov (144,a0),d0` to the GUI's +56 at 0x5082c42e, `movhu
// (98,a0),d0` to +88 at 0x5082c3b9) and E132's (D: 0x5068b037, `mov (136,a0),d0` at 0x5068b1fe, `movhu (90,a0),d0`
// at 0x5068b197)
const STILL_FOUND = { E143: { convert: 0x50ACC981, focal: { at: 148, size: 4 }, iso: { at: 100, size: 4 } },
  E122: { convert: 0x506A9CC9, focal: { at: 136, size: 4 }, iso: { at: 90, size: 2 } },
  E144: { convert: 0x5084C88B, focal: { at: 144, size: 4 }, iso: { at: 98, size: 2 } },
  E134: { convert: 0x5082C25E, focal: { at: 144, size: 4 }, iso: { at: 98, size: 2 } },
  E132: { convert: 0x5068B037, focal: { at: 136, size: 4 }, iso: { at: 90, size: 2 } } };
// The index view's record size (play.index; src/fw/facts.mjs indexRecord, docs/hle-gaps/4.8.md 4.8.47), D: the factor
// nearest the converter's call in convertIndexInfo's loop (E143 `udfu01 76,d2` at 0x50b6c69f, E139 `asl 6,d2` at
// 0x508a5bc9), read by hand on E143, E139 and E118 and by the rule on the others
const INDEX_FOUND = { E118: 68, E120: 68, E122: 68, E125: 68, E129: 68, E130: 68, E132: 68, E133: 68, E134: 68, E137: 68, E139: 64, E140: 68, E142: 68,
  E143: 76, E144: 64, E145: 68, E146: 76, E147: 76, E148: 76 };
const TOUCH_INT_FOUND = { E120: { wait: 0x502D9B0C, poll: 0x502D9B4C, word: 0x61879784 },
  E122: { wait: 0x5030C426, poll: 0x5030C466, word: 0x6189F508 }, E144: { wait: 0x5018A924, poll: 0x5018A972, word: 0x620C662C },
  E125: { wait: 0x5022D4D4, poll: 0x5022D514, word: 0x62241158 }, E118: { wait: 0x502E3FFD, poll: 0x502E4764, word: 0x6187B7E4 },
  E143: null };
// The touch INT's pin, its GIO record and the slot reset (board.tp_int, touch_pin; src/fw/facts.mjs touchIntPin;
// docs/hle-gaps/4.4.md 4.4.7), read by hand (D): E144's set-up 0x5018a7e7 sets pin 120's mode (0x5004a649 -> the class
// table 0x600ccd60's 0x5004af52) and registers the callback 0x5018b191 (0x5004a6ca); the pair table at variant 0
// (0x619e28b8 -> {0x619e2898, 2}: 106 <-> 37) leaves 120, the slot table 0x600256f8 gives slot 213, the record
// 0x600257cc + 32 x 213 {120, 0x9b8012cc, 69, 0x6006c660 (slot 213's own handler, 0x5004b640: mov 213,d0), 0x9b801ec0,
// 0x9b801f9c, 1, 2}, no other record names its status; the slot states 0xa267b6fc, reset at 0x500022e1 (232 of them).
// E122's 0x5030c2bc: pin 23 (0x50062f58 -> 0x6012b7bc's 0x5006368e), the callback 0x5030ca30, the halfword map
// 0x600261b8 + 8 x 23 = 23 at core 0, the slot table 0x6012b8f8 gives 23, the record 0x6012b9b8 + 32 x 23 {23,
// 0x9b8003c0, 35, 0x60084d53, 0x9b801404, 0x9b801468, 0x4000, 0x8000} in a group, the states 0xa1c39900 reset at
// 0x50001d41. E120's slot by its record search (0x500652da: the first of 188 records at 0x60115300 whose +0 byte is 30)
const TP_PIN_FOUND = {
  E144: { board: { pin: 120, word: 0x9B8012CC, status: 0x9B801EC0, enable: 0x9B801F9C, bits: [1, 2], irq: 69, shared: false }, touch_pin: { callback: 0x5018B191, gio_slots: 0x500022E1 } },
  E122: { board: { pin: 23, word: 0x9B8003C0, status: 0x9B801404, enable: 0x9B801468, bits: [0x4000, 0x8000], irq: 35, shared: true }, touch_pin: { callback: 0x5030CA30, gio_slots: 0x50001D41 } },
  E120: { board: { pin: 30, word: 0x9B800484, status: 0x9B801404, enable: 0x9B801468, bits: [0x10000000, 0x20000000], irq: 35, shared: true }, touch_pin: { callback: 0x502DA12C, gio_slots: 0x50001D66 } },
  E143: null, E145: null, E129: null };
// The touch gesture mask's word (touch_mask.word; src/fw/facts.mjs touchMask) at the mask set's store: E143's as
// src/lab/play.mjs gives it (TP_MASK_WORD; D: 0x501e41f2) and E122's (D: `mov d0,(0x6189f370)` at 0x5030bd12, the
// word after the open's byte 0x6189f36c, where the map had placed E143's at 0x6189f2e2)
const TOUCH_MASK_FOUND = { E143: 0x62A3EBC0, E122: 0x6189F370 };
// The touch controller's wake and its sleeps (src/fw/facts.mjs touchWake at the places of E143's touch I2C write and
// OlyTaSS; src/lab/play.mjs chain_sleeps, H-CHAINREST): E143's wake returns with no sleep (D: 0x501e4459, its return
// 0x501e4490), E146's and E147's sleep 1 ms (D: 0x501eaa94 with OlyTaSS(1) at 0x501eaacd, 0x501f2667 at 0x501f26a0,
// the values src/fw/models.mjs gave by hand as chain_sleeps until 2026-12-13); none of the form on the other bodies
// (X; null: the write placed, no wake; E145 places no write; docs/hle-gaps/4.4.md 4.4.5)
const TOUCH_WAKE_FOUND = { E143: { wake: 0x501E4459, sleeps: [] }, E146: { wake: 0x501EAA94, sleeps: [1] }, E147: { wake: 0x501F2667, sleeps: [1] },
  E144: null, E148: null, E139: null, E134: null, E137: null, E142: null, E140: null, E125: null, E133: null, E130: null, E129: null, E132: null,
  E118: null, E122: null, E120: null };
// Where GESetEvent reads the event it is given (src/fw/facts.mjs eventSlot at the places of E143's 0x510ba2c2;
// src/lab/menu.mjs event_slot): 28 bytes above its sp on E143 (D), 32 on E148, whose frame is a word larger (D:
// 0x50d311eb, 0x50d31291), 28 on the 17 others (X)
const SET_EVENT_E143 = 0x510BA2C2, EVENT_SLOT = 28, EVENT_SLOT_E148 = 32;
// The wireless manager's request path (wifi_manager; src/fw/facts.mjs wifiManager): E143's as read by hand (D,
// docs/hle-gaps/4.10.md 4.10.7), the others' as the rule reads them (X); a body not named here has no wait for the
// manager, so no rule
const WIFI_MANAGER_FOUND = {
  E143: WIFI_MANAGER_E143,
  E146: { wait: 0x50A64692, ready: 0xA341F7F4, queue: 0x600435BC, free: 0x50003091, ble_off: 0xA32170A4 },
  E147: { wait: 0x50A6BF6A, ready: 0xA3406624, queue: 0x6004352E, free: 0x5000307A, ble_off: 0xA32166F8 },
  E144: { wait: 0x50808132, ready: 0xA27295F0, queue: 0x60041B02, free: 0x5000282A, ble_off: 0xA25FC3D4 },
  E145: { wait: 0x5060F5BF, ready: 0xA2220738, queue: 0x6004192E, free: 0x5000271F, ble_off: 0xA214151C },
  E148: { wait: 0x508066EE, ready: 0xA2778EB0, queue: 0x60041B1C, free: 0x5000282A, ble_off: 0xA264A9D8 },
};
// The ends of a Bluetooth start and stop by the HLS component (src/fw/facts-rec.mjs bluetoothEnds, which has the forms;
// docs/hle-gaps/4.10.md 4.10.12): E148's and E137's as read by hand (D), the others' as the rule reads them (X); a body
// not named here has no test of the module event, so no rule
const BLUETOOTH_ENDS_FOUND = {
  E143: { start: 1477, stop: 1478, pairing: 5, props: [15280, 15281], set: 0x50AB4F75, event: 292, get: 0x50B797B8, post: 0x50B7A392, on: { event: 291, prop: 15281 } },
  E146: { start: 1476, stop: 1477, pairing: 5, props: [15280, 15281], set: 0x50ABEF30, event: 292, get: 0x50B865D5, post: 0x50B8722A, on: { event: 291, prop: 15281 } },
  E147: { start: 1476, stop: 1477, pairing: 5, props: [15320, 15321], set: 0x50AC8F6B, event: 292, get: 0x50B91A96, post: 0x50B926EB, on: { event: 291, prop: 15321 } },
  E144: { start: 1501, stop: 1502, pairing: 5, props: [15279, 15280], set: 0x502AEFBA, event: 292, get: 0x508F9651, post: 0x508FA32C, on: { event: 291, prop: 15280 } },
  E145: { start: 1529, stop: 1530, pairing: 3, props: [15269], set: 0x5028E3FD, event: 289, get: 0x5075B176, post: 0x5075BDF9, on: { event: 288, prop: null } },
  E148: { start: 1475, stop: 1476, pairing: 5, props: [15320, 15321], set: 0x50834A90, event: 292, get: 0x508F90CF, post: 0x508F9D24, on: { event: 291, prop: 15321 } },
  E137: { start: 1475, stop: 1476, pairing: null, props: [], set: null, event: 288, get: 0x50855CB2, post: 0x50856832, on: { event: 287, prop: null } },
  E139: { start: 1501, stop: 1502, pairing: null, props: [], set: null, event: 292, get: 0x508B2C06, post: 0x508B3829, on: { event: 291, prop: null } },
  E140: { start: 1480, stop: 1481, pairing: null, props: [15269], set: 0x5029F9DA, event: 294, get: 0x507FE626, post: 0x507FF185, on: { event: 293, prop: null } },
  E142: { start: 1480, stop: 1481, pairing: 5, props: [15269], set: 0x5028F9F1, event: 294, get: 0x5080536C, post: 0x50805F06, on: { event: 293, prop: null } },
};
// The application's side of Device Connection's setup (src/fw/facts-rec.mjs wifiSetup; docs/hle-gaps/4.10.md 4.10.17):
// E145's, E144's and E148's set-up of the random generator as read by hand (D), the others' as the rule reads them (X). The
// bodies not named here have no wait for the manager and are refused; nothing asks the rule there
const WIFI_SETUP_FOUND = {
  E143: { wait: 0x50A6BF22, ready: 0xA33EBF34, queue: 0x60043580, free: 0x50003090, init: 0x503F55CA, callbacks: 0xA31F4A10, random: null },
  E146: { wait: 0x50A64692, ready: 0xA341F7F4, queue: 0x600435BC, free: 0x50003091, init: 0x503F17F7, callbacks: 0xA31F4A24, random: 0x517E01DD },
  E147: { wait: 0x50A6BF6A, ready: 0xA3406624, queue: 0x6004352E, free: 0x5000307A, init: 0x503FF5A3, callbacks: 0xA31F4DD8, random: 0x517EA1DD },
  E144: { wait: 0x50808132, ready: 0xA27295F0, queue: 0x60041B02, free: 0x5000282A, init: 0x502D7794, callbacks: 0xA25ED1D8, random: null },
  E145: { wait: 0x5060F5BF, ready: 0xA2220738, queue: 0x6004192E, free: 0x5000271F, init: 0x502B51BD, callbacks: 0xA2133938, random: 0x50AEAF3A },
  E148: { wait: 0x508066EE, ready: 0xA2778EB0, queue: 0x60041B1C, free: 0x5000282A, init: 0x502DB08E, callbacks: 0xA263BF80, random: 0x513EF1DD },
  E137: { wait: 0x50B9E044, ready: 0xA26A9140, queue: 0x60041228, free: 0x500022D7, init: 0x502CC283, callbacks: 0xA25BADB8, random: null },
  E139: { wait: 0x507CEA6B, ready: 0xA2770810, queue: 0x600418EE, free: 0x50002851, init: 0x502D4E25, callbacks: 0xA262D184, random: null },
  E140: { wait: 0x50726AEC, ready: 0xA278D428, queue: 0x60040FB4, free: 0x50002794, init: 0x502C091A, callbacks: 0xA269BE18, random: null },
  E142: { wait: 0x50727144, ready: 0xA278F114, queue: 0x60040FE4, free: 0x50002794, init: 0x502B1BEB, callbacks: 0xA269C018, random: null },
  E134: { wait: 0x507D1B0F, ready: 0xA29396E0, queue: 0x60041B76, free: 0x50002289, init: 0x502F11E2, callbacks: 0xA282417C, random: null },
};
// The QR code of its page (src/fw/facts-ui.mjs pairingCode): [password, SSID, name, passcode, text, modules, the
// encryption's getter], E148's as read by hand (D), the others' as the rule reads them (X), with the sizes and words of its
// two forms and E145's own; E134 has the strings and another library's form, refused; the others have none
const QR_FOUND = {
  E143: [0x503F5825, 0x503F5724, 0x503FAEB2, 0x503FADAA, 0x503FAC4C, 0x517D5F00, 0x503C4BA8],
  E146: [0x503F1A52, 0x503F1951, 0x503F7079, 0x503F6F71, 0x503F6E13, 0x517DFF00, 0x503C53DB],
  E147: [0x503FF7FE, 0x503FF6FD, 0x50404E25, 0x50404D1D, 0x50404BBF, 0x517E9F00, 0x503CF37D],
  E144: [0x502D79EF, 0x502D78EE, 0x502DCECD, 0x502DCDC5, 0x502DCCAC, 0x513EEF00, null],
  E145: [0x502B53F4, 0x502B52F3, 0x502BB2F2, 0x502BB1EA, 0x502BB0D1, 0x50AEAC5D, null],
  E148: [0x502DB2E9, 0x502DB1E8, 0x502E081C, 0x502E0714, 0x502E05B6, 0x513EEF00, 0x502AEFED],
  E137: [0x502CC5A0, 0x502CC3A1, 0x502D0FB6, 0x502D0EAE, 0x502D0D95, 0x511EA700, null],
  E139: [0x502D5068, 0x502D4F67, 0x502DA57D, 0x502DA475, 0x502DA35C, 0x5139C700, null],
  E140: [0x502C0C34, 0x502C0A44, 0x502C5D4C, 0x502C5C44, 0x502C5B2B, 0x50B956EE, null],
  E142: [0x502B1E22, 0x502B1D21, 0x502B6CED, 0x502B6BE5, 0x502B6ACC, 0x50B956EE, null],
};
const qrFound = (code) => {
  if (!QR_FOUND[code]) return undefined;
  const [password, ssid, name, passcode, text, modules, get] = QR_FOUND[code], short = ['E137', 'E139', 'E140', 'E142'].includes(code), small = code === 'E145';
  return { password, ssid, name, passcode, sizes: { password: short ? 9 : 17, made: short ? 76 : get ? 85 : 84, text: small ? 81 : 69 },
    at: { password: 34, passcode: short ? 43 : 51, name: short ? 67 : 75 }, encryption: get ? { at: 84, prop: 3035, get } : null,
    text, words: [1, 4, short ? 1 : 0, 2, small ? 10 : 6], modules, scale: small ? 1.5 : 1 };
};
// The flags of getOutputDisplay by which an adjust screen holds the display (src/fw/facts.mjs outputHolds at the places of
// E143's 0x5104fd44; docs/hle-gaps/4.9.md 4.9.11): [external EVF, internal EVF, monitor], run-time (E143 D, the others
// X); the monitor's only on six bodies
const OUTPUT_DISPLAY_E143 = 0x5104FD44, OUTPUT_HOLDS_FOUND = {
  E143: [0x60366650, 0x6036664C, 0x60366654], E146: [0x6036544C, 0x60365448, 0x60365450],
  E147: [0x6036EDD4, 0x6036EDD0, 0x6036EDD8], E144: [0x61E48D28, 0x61E48D24, null],
  E148: [0x61E49760, 0x61E4975C, 0x61E49764], E139: [0x61E8A620, 0x61E8A61C, null],
  E134: [0x620C2F60, 0x620C2F5C, null], E137: [0x61EA045C, 0x61EA0458, null],
  E142: [0x61FB0DBC, 0x61FB0DB8, 0x61FB0DC0], E140: [0x61FB0698, 0x61FB0694, 0x61FB069C],
  E125: [0x61FA5EC0, 0x61FA5EBC, null], E145: [0x61A3D468, 0x61A3D464, null], E133: [0x623A3D90, 0x623A3D8C, null],
  E130: [0x623A2AF4, 0x623A2AF0, null], E129: [0x6239D4C0, 0x6239D4BC, null], E132: [0x6239D7D0, 0x6239D7CC, null],
  E118: [0x615E78B0, 0x615E78A8, null], E122: [0x6160AB78, 0x6160AB70, null], E120: [0x615E60EC, 0x615E60E8, null] };
// The ListMenu viewers' records (src/fw/facts.mjs menuRecords at the place of E143's variable setter 0x51090ea1;
// src/lab/nav.mjs menuRecord, docs/model-survey.md finding 163): [id, size, label id, label size] in address order.
// E143's two viewers (D: 0x511bc4b3, 0x511be1bc), E146's, E147's and E148's (D: 0x511cd0dd, 0x511dec71, 0x50e57c5d for
// the second); none of the form on the 15 others (X)
const MENU_VAR_SET_E143 = 0x51090EA1;
const MENU_RECORDS_FOUND = { E143: [[184, 1708, 277, 108], [226, 2428, 277, 108]], E146: [[185, 1708, 278, 108], [227, 2428, 278, 108]],
  E147: [[190, 1932, 283, 124], [232, 2684, 283, 124]], E148: [[192, 1708, 285, 108], [234, 2428, 285, 108]],
  ...Object.fromEntries(['E144', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E122', 'E145', 'E129', 'E132', 'E118', 'E120'].map((c) => [c, []])) };
// The Menu_Viewer's info record (src/fw/facts.mjs menuViewerRecord at the port's place of E143's variable setter;
// src/lab/nav.mjs decode_viewer, docs/model-survey.md finding 164): [the setter's call, id, size, the record's offset
// in the viewer, r1, r2, labels, values, the tab part: its flags' offset, or [flags, icons, n] of each tab icons
// branch and the tab table's entries x icons]. E144 (D: 0x50e69b65, 0x50e6a03c, 0x50e69fba) and E122 (D: 0x50c81dba,
// 0x50c821ea, 0x50c82028) read by hand; the calls the setter's probe in nav's OPEN observed on each (X); none on the
// ListMenu bodies (no row part)
const VIEWER_ICONS = [[6, 36, 4], [14, 44, 5], [24, 54, 6]];
const MENU_VIEWER_FOUND = { E143: null, E146: null, E147: null, E148: null,
  E144: [0x50E69B65, 49, 4484, 5752, 94, 108, 122, 640, 4342], E139: [0x50E0F108, 49, 4484, 5752, 94, 108, 122, 640, 4342],
  E134: [0x50E46739, 49, 4484, 5752, 94, 108, 122, 640, 4342],
  E137: [0x50D708D0, 49, 4300, 5548, 66, 80, 94, 612, VIEWER_ICONS, '6x4'], E142: [0x50DEFB1B, 47, 4304, 5556, 66, 80, 94, 612, VIEWER_ICONS, '6x4'],
  E140: [0x50DE8091, 47, 4304, 5556, 66, 80, 94, 612, VIEWER_ICONS, '6x4'], E125: [0x50E59049, 49, 4300, 5548, 66, 80, 94, 612, VIEWER_ICONS, '6x4'],
  E130: [0x50D583FC, 49, 4304, 5556, 66, 80, 94, 612, VIEWER_ICONS, '6x4'], E133: [0x50D8E1F8, 49, 4304, 5556, 66, 80, 94, 612, VIEWER_ICONS, '6x4'],
  E145: [0x50D583C8, 49, 4304, 5568, 66, 80, 94, 612, VIEWER_ICONS, '6x4'], E129: [0x50D1951C, 49, 4304, 5568, 66, 80, 94, 612, VIEWER_ICONS, '6x4'],
  E132: [0x50D2AB82, 49, 4304, 5568, 66, 80, 94, 612, VIEWER_ICONS, '6x4'], E118: [0x50C6C641, 49, 3742, 4992, 66, 80, 94, 612, VIEWER_ICONS, '6x3'],
  E120: [0x509ECEE0, 49, 3742, 4992, 66, 80, 94, 612, VIEWER_ICONS, '6x3'], E122: [0x50C81DBA, 49, 3742, 4992, 66, 80, 94, 612, VIEWER_ICONS, '6x3'] };
// its Custom Menu's sub-tab part (docs/model-survey.md finding 167): [the array's offset, its places, the scroll word]
const menuSubFound = (code) => (['E144', 'E139', 'E134'].includes(code) ? [3230, 8, 4] : ['E118', 'E120', 'E122'].includes(code) ? [3202, 7, 4] : [3202, 8, 4]);
// The touch register list (touch_regs; src/fw/facts.mjs touchRegList): E118's power-up list's op 9 (D: 0x502e4eee,
// the table 0x615de290, `cmp 10,d3; blt`, {0x48, 0x1c, b0, b1}); none on E120, E122 and E143 (X: the transport's
// open has no other caller there)
const TOUCH_REGS_FOUND = { E118: { fn: 0x502E4EEE, table: 0x615DE290, count: 10, slave: 0x48, reg: 0x1C }, E120: null, E122: null, E143: null };
// The property store's module init and its object words (prop_store; src/fw/facts.mjs propStore): E143's (D: the
// settings init chain 0x503dae30 calls 0x503ee2d6 at 0x503dae75; its pointer stores 0x503ee375..0x503ee39b) and E122's
// (D: 0x502cf141, its pointer stores from 0x502cf1d3); the rule finds one on each of the 18 unpacked bodies (X)
// The live view's histogram (shoot_hist; src/fw/facts.mjs shootHistogram), as read (D: the event at getHistogramData's
// make of its transaction, E143 0x50ada57e; `off` in the display drivers, E143 0x501d712d; the box's code in
// OSD_DRAW_CPU2, E143 0x51015e30). E118, E120 and E122 have no `off`, the bodies whose GUI draws the box itself no osd
const osdFound = (queue_word, check, draw, done, series = 68, masks = 60) => ({ queue_word, check, draw, done, series, masks });
const SHOOT_HIST_FOUND = { E143: SHOOT_HIST_E143,
  E144: { event: 948, off: 64, osd: osdFound(0x60041BF6, 0x50CA9E1F, 0x50CA9F89, 0x50CAA079) },
  E139: { event: 948, off: 64, osd: osdFound(0x600419E0, 0x50C57614, 0x50C5777E, 0x50C5786E) },
  E148: { event: 945, off: 64, osd: osdFound(0x60041C10, 0x50CA92A2, 0x50CA940C, 0x50CA94FC) },
  E125: { event: 16410, off: 64, osd: osdFound(0x600413D6, 0x50BDA971, 0x50BDAADB, 0x50BDABCB, 52, 56) },
  E145: { event: 953, off: 64, osd: null }, E137: { event: 943, off: 64, osd: null }, E129: { event: 16410, off: 64, osd: null },
  E118: { event: 16410, off: null, osd: null }, E120: { event: 16410, off: null, osd: null }, E122: { event: 16410, off: null, osd: null } };
// H-PICSIZE's size list (docs/hle-gaps/4.3.md 4.3.69), found by a byte scan of each image
const PIC_SIZES_FOUND = { E143: PIC_SIZES_E143, E146: 0x50E695D0, E147: 0x50E76C88, E118: 0x509C7C44 };
const PROP_STORE_FOUND = { E143: PROP_STORE_E143, E122: { init: 0x502CF141, objects: 0x61896ED4 } };
// The boot's state words (bootState; D: E133's UI_IN init stores its boot key at 0x500f5e95 and its getter 0x500f45ce
// reads it, E129's stage test 0x50022e30 reads its ready word, which the stage step 0x50022f51 sets at 0x5002302e)
// and the deferred calls' init (deferredCalls; D: E132's boot head calls 0x5004a115 at 0x500002ea, which zeroes the
// words 0x9b800030..0x9b800044 and attaches IRQs 29..34); E122 has neither word (X: no stage test or boot key store of
// the forms; its UI_IN keeps its key state elsewhere, D: 0x50176d9e..)
const BOOT_FOUND = { E133: { key: 0xA2AE718C }, E129: { stage: 0xA2B4D2CC }, E122: { key: null, stage: null } };
// The E118 family's init has four words (D: E118 0x50061d01 zeroes 0x9b8000f4..0x9b800100 and attaches IRQs 30..33)
const DPC_FOUND = { E132: { init: 0x5004A115, board: { triggers: 0x9B800030, irqs: [29, 30, 31, 32, 33, 34] } },
  E118: { init: 0x50061D01, board: { triggers: 0x9B8000F4, irqs: [30, 31, 32, 33] } } };
// The movie record time's division by the frame rate (card.movie_rate; src/fw/facts.mjs movieRate): E118's (D: the
// function 0x50535bf4, its divu by the byte 0xa1c2fad8 at 0x50535c40); none on E143
const MOVIE_RATE_FOUND = { E143: null, E122: null, E118: { div: 0x50535C40, rate: 0xA1C2FAD8 } };
// The HLS media side of the bodies whose application runs the media control (media; src/fw/facts.mjs mediaHls): E122's
// as found without the rule (D: the creator
// 0x506d0e75 by its file name, the vtable slot 2 0x506d119e as E143's 0x50af8c96, operator new 0x5092fa4e, the mount
// notification 0x506a670d by its sends 0x5076f37d / 0x5076f429 / 0x5076f491 after new(40), the mount state getter and
// setter 0x506a7488 / 0x506a7597 by the map's pairing with E143's 0x50aca51d / 0x50aca6b1, the switch 0x1506 at
// 0x50562ce6 and the SD driver's ask 0x50582a1d; X: the media control's start 0x506a819b, the handler 0x506a7d08's
// sends 0x506a8010 and 0x506a8175 of the post 0x5073c573, observed at Format's Yes); E118's and E120's the rule's, run
// in their sessions (test_storage --hls); E144's as read in its disassembly (D, docs/model-survey.md finding 151: the
// static creator 0x50878729 of the object 0x6218ae04, its vtable's slot 2 0x50878a66 and slot 1 0x508787b5, operator
// new 0x50b1eafa at the handler 0x5084a3a1's allocations, the mount notification 0x5084a059 (id 712) sent the states
// 2, 4 and 8 at 0x509379c4, 0x50937930 and 0x50937841, the four-kind getter and setter 0x508491e1 / 0x508493a5 on
// the word 0x61e43360, the switch 0x1506 registered at 0x5066d7e5 and asked for at 0x506a3e96, the start 0x5084a9bb
// and the handler's four calls of the post 0x508f89d9, the one at 0x5084a864 without the trace); none where the
// image holds no OlyHfwOpeMdaCtrlProcessEvFw (E143 and E148, X)
const MEDIA_FOUND = {
  E143: undefined, E148: undefined,
  E144: { reception: 0x50878729, sync_slot: 2, new: 0x50B1EAFA, events: { mount: [0x5084A059, 40] }, mount: { get: 0x508491E1, set: 0x508493A5, kinds: [4, 1, 32, 8] },
    slots: [{ kind: 4, switch: 0x1506 }], switch_level: 0x5010F862, cab: { start: 0x5084A9BB, post: 0x508F89D9, sites: [0x5084A76A, 0x5084A8E0, 0x5084A99C], other: [0x5084A86B] } },
  E122: { reception: 0x506D0E75, sync_slot: 2, new: 0x5092FA4E, events: { mount: [0x506A670D, 40] }, mount: { get: 0x506A7488, set: 0x506A7597, kinds: [4, 1, 32] },
    slots: [{ kind: 4, switch: 0x1506 }], switch_level: 0x50177E44, cab: { start: 0x506A819B, post: 0x5073C573, sites: [0x506A8017, 0x506A817C], other: [0x506A8108] } },
  E118: { reception: 0x506DF0C7, sync_slot: 2, new: 0x5093FA56, events: { mount: [0x506B564A, 40] }, mount: { get: 0x506B63BF, set: 0x506B64CE, kinds: [4, 1, 32] },
    slots: [{ kind: 4, switch: 0x1506 }], switch_level: 0x50167517, cab: { start: 0x506B70D2, post: 0x5074BF29, sites: [0x506B6F4E, 0x506B70B3], other: [0x506B703F] } },
  E120: { reception: 0x5068B7D6, sync_slot: 2, new: 0x508E96C6, events: { mount: [0x50662217, 40] }, mount: { get: 0x50662FAE, set: 0x506630BD, kinds: [4, 1, 32] },
    slots: [{ kind: 4, switch: 0x1506 }], switch_level: 0x5015E232, cab: { start: 0x50663CC1, post: 0x506F8413, sites: [0x50663B3D, 0x50663CA2], other: [0x50663C2E] } },
};
// The serial controller's driver (sioDriver; D: E132's IIC write 0x5004ba70 calls the transfer start 0x500506cb, its
// write-read the receive start 0x500509be; the registration 0x50051145 its IIC configuration calls fills 0xa2b19ea8 and
// 0xa2b19ec8, which the interrupt's ends dispatch through 0x50051814; the control 0x500505e1's mode 2 stores the restart
// list at 0xa2b19f28; the channel map word 0xa2b1c84c, set by 0x50052089 at the end of PER_SIO's channel init 0x50052016;
// E143's are E132's places in E143, D: its channel init 0x5005f03f ends in 0x5005f0b2)
const SIO_FOUND = { E132: { tx_start: 0x500506CB, rx_start: 0x500509BE, done: [0xA2B19EA8, 0xA2B19EC8], dispatch: 0x50051814, restart: 0xA2B19F28, channels: 0xA2B1C84C, map_init: 0x50052089 } };
// The GUI task's entry (menu.task; src/fw/facts.mjs guiTask) as read at the functions that load its start trace (D:
// E143's lab GUI_TASK; E118's, the entry its application starts, X; E120's and E122's the same opening), none where the
// trace is not held (E137, E142, E140, X); the port places E143's GUI_TASK there (checked below)
const GUI_TASK_FOUND = { E143: 0x5115BA0C, E122: 0x50C51E56, E118: 0x50B93162, E120: 0x50913ECB, E137: undefined };
// The boot chain's stage-3 module init (mm_init; src/fw/facts.mjs mmInit): the call after the "3_8" trace on the E118
// family (D: E122 0x50186771, E118 0x501765c7, E120 0x5016c018), none where a task is started there or the trace is not
// held (E143 0x501e96f1, E144 0x5018f813, D; E134, X)
const MM_INIT_FOUND = { E143: null, E144: null, E134: null, E122: 0x50483A1F, E118: 0x5046AE65, E120: 0x50447041 };
// The GUI state log's registers (state_log.regs; src/fw/facts.mjs stateLog) as read at its one caller (D: E143
// 0x510c2b0a a0 and a1; E139 0x50cc4a51, its value by hand before the rule, E122 0x50b983a0, E118 0x50b93405 and E120
// 0x5091416e, d1 and a0)
const STATE_LOG_FOUND = { E143: ['a0', 'a1'], E139: ['d1', 'a0'], E122: ['d1', 'a0'], E118: ['d1', 'a0'], E120: ['d1', 'a0'] };
// The connect state's offset (connect_state.at; src/fw/facts.mjs connectStateAt) as read at SetConnectState (D: the store
// at E143 0x510c4948, E118 0x50ba678d, E122 0x50bb24ce, E120 0x509274ff, E142 0x50cf8e78, E129 0x50c1d308), and the
// switch's own module-9 reads (app.module9_switch; switchReaders; D: the two methods that ask module 9 for 2 or 4 after
// a status, E144 0x5083cb7d and 0x5083cf66), none on the bodies whose two methods ask the status alone (E143
// 0x50abdbb5 and 0x50abdf63); ChangeOutline's first read (module9_outline; twoReads; D: E125's call at 0x50794257, whose
// return the map left unplaced) and the first of the two in E143's 0x50abb032 (module9_pair; D: E148's 0x5083a986, by
// hand before the rule), undefined where the build has no such test; the palette request's send (dispq.resend;
// resendReturn; X: the return H-RESEND saw in a session on each body with an EVF)
const CONNECT_AT_FOUND = { E143: 16, E118: 12, E122: 12, E120: 12, E142: 16, E129: 20 };
// the GUI's screen object and its table of screen records (gui_touch; src/fw/facts.mjs guiTouch; D: E143's gesture set
// 0x5126dcec loads the object at 0x5126dd4a and its getter 0x5125f139 holds the table; E144 0x50f32385 and 0x50f25476;
// E118, whose set has the other form, 0x50ce58a8 and 0x50cdacc2); setting: the touch setting the set asks first, E143
// `mov 425,d0` at 0x5126dcf2, E144 425 at 0x50f3232d, E118 426 at 0x50ce5853
const GUI_TOUCH_FOUND = { E143: { screen: 0x60375B3C, table: 0x615AB914, setting: 425 }, E144: { screen: 0x61E5FB28, table: 0x61324048, setting: 425 },
  E118: { screen: 0x615F7D68, table: 0x60FB4280, setting: 426 } };
const SWITCH_READERS_FOUND = { E143: [], E146: [], E148: [], E144: [0x5083CB8F, 0x5083CF7C], E139: [0x507F849C, 0x507F8876],
  E134: [0x5081CC06, 0x5081CFFF], E125: [0x5079509A, 0x50795461], E137: [0x507AB606, 0x507AB9AC], E140: [0x507516BD, 0x50751A63],
  E130: [0x506F39BD, 0x506F3D63], E118: [0x506AD8ED, 0x506ADC1B], E122: [0x5069C251, 0x5069C57F], E120: [0x5065A751, 0x5065AA7F] };
const OUTLINE_FOUND = { E143: 0x50ABCFD7, E144: 0x5083BF85, E125: 0x5079425E, E137: 0x507AA7A8 };
const PAIR_FOUND = { E143: 0x50ABB039, E148: 0x5083A98D, E144: undefined, E118: undefined };
const RESEND_FOUND = { E143: 0x503EC117, E144: 0x502CE574, E139: 0x502CBCDB, E134: 0x502E6785, E137: 0x502C3AC1, E140: 0x502B8D84,
  E125: 0x502D85C4, E130: 0x502C8BDB, E118: undefined };
// The picture file API's object delete and attribute (erase; src/fw/facts.mjs pictureErase), as read (D: E144's code 33
// at 0x502dfb7a and its fnode +89 read at 0x502dfe5a, E130's at 0x502d7564 and 0x502d7899, each after its API id's
// load as E143's), and E118's and E120's by the functions' names, which their builds load instead of the ids (D: E118's
// code 33 at 0x502bac3a and its fnode +89 read at 0x502bad2b, E120's at 0x502af083 and 0x502af182). The unlock all (id
// 0x70025, LockAll_Object) on all 19, the rating-exclusive erase all (id 0x7004e) on E143, E146, E147 and E148 alone
// (X, 2026-11-22: the rule on every body; E146 0x503fb432 and 0x503fe7db, E147 0x504092a8 and 0x5040c651, each the call
// its
// executeUnlockAllStart and executeRatingExclusiveEraseAllStart make, D: E146 0x50cfc533 and 0x50cfc605, E147
// 0x50d07afc and 0x50d07bce)
const ERASE_FOUND = { E143: ERASE_E143, E144: { object_delete: 0x502DFAA5, attribute: 0x502DFDE3, erase_all: 0x502DFC28, unlock_all: 0x502E13BD, rating_erase: null },
  E130: { object_delete: 0x502D7450, attribute: 0x502D7809, erase_all: 0x502D762C, unlock_all: 0x502D9143, rating_erase: null },
  E146: { object_delete: 0x503F9B1B, attribute: 0x503F9E58, erase_all: 0x503F9C9D, unlock_all: 0x503FB432, rating_erase: 0x503FE7DB },
  E147: { object_delete: 0x50407991, attribute: 0x50407CCE, erase_all: 0x50407B13, unlock_all: 0x504092A8, rating_erase: 0x5040C651 },
  E118: { object_delete: 0x502BABDD, attribute: 0x502BAD05, erase_all: 0x502BAC7C, unlock_all: 0x502BB4F6, rating_erase: null },
  E120: { object_delete: 0x502AF026, attribute: 0x502AF15C, erase_all: 0x502AF0CC, unlock_all: 0x502AF9F1, rating_erase: null } };
// The same API's lock and share state of one picture (picture_edit; src/fw/facts.mjs pictureEdit), as read in the
// disassembly: E143's calls also X (its own Protect and Share Order make them, 0x50c34c6d and 0x50c35711), E118's and
// E120's by the names, of whose two share functions the first is the picture's; the share order's size setting where the
// states are three (0x201, 0x301, 0x101), D
const EDIT_FOUND = { E143: PICTURE_EDIT_E143, E144: { lock: 0x502DFEC9, share_set: 0x502E2BAF, share_get: 0x502E2DEB, share_size: 1860 },
  E139: { lock: 0x502DD1DC, share_set: 0x502DFE74, share_get: 0x502E00B0, share_size: 1859 },
  E147: { lock: 0x50407DB4, share_set: 0x5040AA8B, share_get: 0x5040ACC7, share_size: 1885 },
  E130: { lock: 0x502D7914, share_set: 0x502DAF47, share_get: 0x502DB19D, share_size: null },
  E122: { lock: 0x502D74F7, share_set: 0x502D9531, share_get: 0x502D96FA, share_size: null },
  E118: { lock: 0x502BAD39, share_set: 0x502BBF9F, share_get: 0x502BC09C, share_size: null },
  E120: { lock: 0x502AF216, share_set: 0x502B0552, share_get: 0x502B0664, share_size: null } };
// The SD card's HLS media status word (media_status; src/fw/facts.mjs mediaStatus), as read (D: the setter's medium 4
// store, E144 0x5084940a, E137 0x507b72ef, E130 0x506ff7fd, E122 0x506a75e9; the map had E137's, E130's and E122's 8
// bytes low, on the second slot's word)
const MEDIA_STATUS_FOUND = { E143: MEDIA_STATUS_E143, E144: 0x61E43350, E137: 0x61E9B408, E130: 0x62399B14, E122: 0x616022C8 };
// The SD card's HLS mount state word (mount_state; src/fw/facts.mjs mountState), as read (D: the mount state setter's
// medium 4 store, E143 0x50aca6c6, E130 0x506ff7c0, E122 0x506a75ac, E118 0x506b64e3; the map had E122's and E118's on
// 0x601f1e06 and 0x601dd7ca, finding 155; E120's by the rule alone, X)
const MOUNT_STATE_FOUND = { E143: MOUNT_STATE_E143, E130: 0x62399B24, E122: 0x616022D8, E118: 0x615E04A4, E120: 0x615E1FB0 };
// E143's own facts: its loader's limits, its menus are ListMenu (src/lab/menu.mjs LIST_MENU) with their memories, its
// traits and its dial select (src/lab/menu.mjs dialSelect)
// The supply cut's loop, the fill before the sleep and the body's IO expander's start (powerCut, sleepFill, portExpander;
// docs/hle-gaps/4.7.md 4.7.63), read by hand; E146 has the expander's set-up and neither start
const SLEEP_FOUND = {
  E143: { power_cut: undefined, sleep: { fill: 0x504223A4 }, port_expander: undefined },
  E144: { power_cut: { end: 0x47000B6A }, sleep: { fill: 0x50303597 }, port_expander: { task: 0x5004CB07 } },
  E146: { power_cut: undefined, sleep: undefined, port_expander: undefined },
  E148: { power_cut: { end: 0x47000B6A }, sleep: { fill: 0x50307806 }, port_expander: { init: 0x5004D821, id_word: 0x6004144E } },
};
const E143_FACTS = {
  board: { vector_page: 0x60030000, dpc: { triggers: 0x9B880044, irqs: [53, 54, 55, 56, 57, 58] }, encoder: { base: 0x9BA80000, irq: 318 }, dram_size: 512 << 20, lv_bank: LV_BANK_FOUND.E143 },
  res: { font_limit: E143_LOADER.font[1], string_limit: E143_LOADER.string[1] },
  menu: { list_menu: true, tab_memory: 1881, page_memory: 1882, custom_values: { table: 0x6152D6C0, count: 36 }, mode_alias: { table: 0x60373F64, count: 14 }, take: 0x510C2A2E, caller: CALLER_FOUND.E143, task: GUI_TASK_FOUND.E143 },
  kernel: { cpus: 4, handlers: HANDLERS_FOUND.E143, ipi: ipiFound('E143') }, mutex: { loc: 0x500112F2, unl: 0x500168FB }, errlog: { entry: ERRLOG_FOUND.E143 },
  api_methods: { write: 0x50B4F28B, draw: 0x50B3DCCA }, font_attrs: 0x62B3E3BC, scpu: { backup: true, watchdog: WATCHDOG_E143 },
  sleep: { fill: 0x504223A4 },
  display: { change_task: true, change_entry: null, queue_word: 0x600432D4, queue_id: 0x88, task_init: 0x501C2F13, init_2nd: null, frame_wait: 0x60043088, timer_sleep: 0x501C2E94,
    sync: { request: 0x503E4DD5, image_sync: 0x503E50EC, sync_set: 0x50AB43CD, kind: 1, panels: [2] }, through: null },
  timer: { reload_less_one: false }, dial: { select: 0x5014B7C7, select_end: 0x1A, table_ptr: 0xA32DAAB0, table0: 0x60223DBC },
  touch_panel: { driver: true }, lens: { mount: true, focal: null, ...LENS_PARTS_FOUND.E143 }, ae_plan: AE_PLAN_FIELDS_E143, ae_result: AE_RESULT_E143, ae_meter: AE_METER_E143, ae_loop: AE_LOOP_E143, ae_smooth: AE_SMOOTH_E143, gui_events: { animation_end: ANIMATION_END_E143 }, iic: { waits: IIC_FOUND.E143 }, touch_api: { open: TP_OPEN_FOUND.E143 }, shooting: { start: 0x50AE1124, end: 0x50AD7E8A, auto_through: 0x50ABD373 },
  release: RELEASE_FOUND.E143,
  func_direct: { run: 0x51068E37, id: { sp: 28 } }, func_movie: MOVIE_FOUND.E143, touch_shoot: TOUCH_SHOOT_E143,
  sound_level: { request: 671, end: 0x50B8398E },
  broker: { init: 0x502A48B6 }, card: { shots_query: SHOTS_FOUND.E143, detect: { table: DETECT_FOUND.E143[0], drives: DETECT_FOUND.E143[1] }, movie_rate: null, slots: SLOTS_FOUND.E143, protect: PROTECT_FOUND.E143 },
  boot: { key: 0xA32DAB30, stage: 0xA32DF1F4 }, sections: SECTIONS_E143, section_tiers: SECTION_TIERS_E143, mm_init: null, wifi_manager: WIFI_MANAGER_E143, dpc: { init: 0x50050279 }, encoder: ENCODER_E143, adc: AD_E143, sio: SIO_E143, storage: STORAGE_E143, recorder: RECORDER_E143, dcf: { counts: DCF_COUNTS_E143 }, erase: ERASE_E143, picture_edit: PICTURE_EDIT_E143, media_status: MEDIA_STATUS_E143, mount_state: MOUNT_STATE_E143, power_off: { usb_disconnect: 0x510617BD }, gui: E143_GUI, recview: RECVIEW_FOUND.E143, touch_int: null,
  cbs: CBS_FOUND.E143, mode_dial: MODE_DIAL_FOUND.E143, prop_store: PROP_STORE_FOUND.E143, ctors: CTORS_E143,
  hdmi: { calib: null }, strobe_charge: STROBE_CHARGE_FOUND.E143, pic_sizes: PIC_SIZES_FOUND.E143,
  shoot_hist: SHOOT_HIST_E143,
};

// The settings' custom objects on E143, and what the STORE token's id list reads on each body: [records of the
// descriptor DB, custom objects, ids] (X, a count over the image with the rules of src/lab/settings_ids.mjs)
const CUSTOM_E143 = 0x605c4680, STORE_IDS = {
  E118: [774, 316, 643], E120: [753, 311, 622], E122: [968, 460, 829], E125: [1215, 384, 1037], E129: [1230, 272, 1046],
  E130: [1193, 311, 1011], E132: [1231, 273, 1047], E133: [1200, 311, 1018], E134: [1401, 329, 1198], E137: [1215, 386, 1036],
  E139: [1422, 324, 1217], E140: [1214, 314, 1028], E142: [1333, 439, 1143], E143: [1607, 262, 1412], E144: [1439, 327, 1233],
  E145: [1264, 286, 1078], E146: [1622, 262, 1427], E147: [1712, 393, 1508], E148: [1589, 262, 1373],
};

// The setting-name table in block 2 (src/fw/setnames.mjs nameTable): {offset in the body, count of MODE_ names}, as a
// scan of each body's block 2 found it without the rule (X, 2026-11-17: the offset of the record MODE_DRIVE, the records
// counted up to MODE_LABEL_PLAT_END, the next one COUNT_STB_LIGHT on each); for the 72-byte form (docs/hle-gaps/4.6.md
// 4.6.23) {offset of the first record (MODE_DRIVE's id word), count of records, record: 72} (X, 2026-12-14: a walk of
// the records from MODE_DRIVE less 4 to the first that holds no name, their ids strictly rising) and `ids`, what
// host/setnames.mjs takes of the table (checkIds72 against the body's descriptor DB and default table): [the names
// taken, the highest id taken] (X, 2026-12-22: a name only where the evidence around its id is for it; MODE_RESET_TYPE,
// the table's 10003, not taken on any of them: on E129 and E132 the DB holds its list at 10002). `defaults`: of the
// records the DB alone takes with a default other than 0 and 1, [those whose list holds the default of their id, all of
// them], the default table a second witness the DB-only choice does not read (X; at the id plus one at most half).
// `values`: how many settings have value names (docs/hle-gaps/4.6.md 4.6.24), none on E130 and E133;
// `placed`: the 52-byte names by the firmware's own list of ids (placeNames; X, 2026-12-22): [the names with an id, the
// highest such id, the names whose id the list does not fix]; `checked`: the same three where no list is, by the body's
// own tables (checkedNames, 4.6.28; X, 2026-12-23), with MODE_LANGUAGE at the loader's id. null where the rule
// refuses (E120, E140, E142 and E145 hold no MODE_DRIVE)
const NAMES_FOUND = {
  E147: { offset: 0x28803F0, count: 2343, values: 1470, placed: [2468, 15325, 71] },
  E146: { offset: 0x28803F0, count: 2226, values: 1292, placed: [2359, 15285, 63] },
  E143: { offset: 0x28C03F0, count: 2205, values: 1271, placed: [2338, 15285, 63] },
  E148: { offset: 0x18403F0, count: 2352, values: 1272, placed: [2477, 15325, 71] },
  E144: { offset: 0x1C403F0, count: 1966, values: 1245, placed: [2106, 15130, 55] },
  E139: { offset: 0x20403F0, count: 1948, values: 1247, placed: [2088, 15130, 55] },
  E134: { offset: 0x20403F0, count: 1912, values: 1261, placed: [2055, 15130, 54] },
  E133: { offset: 0x1A003E0, count: 1676, values: null, checked: [1446, 2000, 230] },
  E130: { offset: 0x1A003E0, count: 1676, values: null, checked: [1446, 2000, 230] },
  E137: { offset: 0x1EC0400, count: 1298, record: 72, ids: [185, 233], defaults: [41, 46], values: 152 }, E125: { offset: 0x1E80400, count: 1331, record: 72, ids: [921, 1451], defaults: [214, 214], values: 820 },
  E129: { offset: 0x1940400, count: 501, record: 72, ids: [301, 1482], defaults: [81, 81], values: 264 }, E132: { offset: 0x1940400, count: 501, record: 72, ids: [206, 621], defaults: [35, 36], values: 184 },
  E118: { offset: 0x1214400, count: 886, record: 72, ids: [625, 892], defaults: [148, 148], values: 560 },
  E122: { offset: 0x13C0400, count: 1116, record: 72, ids: [770, 1109], defaults: [159, 159], values: 693 },
  E120: null, E140: null, E142: null, E145: null,
};

// part [i, n]: the rules' loop (factsRules, nearly all of the time) over every n-th body from the i-th on, bin/test.mjs
// runs n blocks; all the rest in part 1. null: everything
export function factsTests(part = null) {
  const bad = [];
  let checks = 0, models = 0;
  const not_run = [];                          // [name, why]: the bodies not at hand (bin/test.mjs names them)
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, first = part === null || part[0] === 1;
  if (first) models = factsUnits(ok, not_run);
  const ran = factsRules(ok, not_run, part);
  if (first) factsLast(ok);
  return { checks, bad, models: first ? models : ran, ran, not_run };
}
// the models of a part with both blocks unpacked, [code, model, main block, resource block]; the others in not_run
function factsBodies(not_run, part, has = fs.existsSync) {
  const out = [];
  for (const [code, m] of partOf(Object.entries(MODELS), part)) {
    const file = path.join(REPO, romPath(m)), resFile = path.join(REPO, resPath(m)), lack = !has(file) ? 'main' : !has(resFile) ? 'resource' : null;
    if (lack) not_run.push([`the rules on ${code}`, `its ${lack} block is not unpacked`]); else out.push([code, m, file, resFile]);
  }
  return out;
}
// the units, the tables of MODELS; the number of unpacked main blocks
function factsUnits(ok, not_run) {
  let models = 0;
  // imageBase on synthetic heads
  const b = new Uint8Array(0x400).fill(0xff);
  ok(throws(() => imageBase(b)), 'imageBase: a head without the jump is refused');
  jump(b, 0xb6, 0x604000f9);
  const r = imageBase(b);
  ok(r.base === 0x60400020 && r.at === 0xb6 && r.target === 0x604000f9, `imageBase: jump at 0xb6 to 0x604000f9 gives ${JSON.stringify(r)}`);
  jump(b, 0x200, 0x600210c5);
  ok(throws(() => imageBase(b)), 'imageBase: two jumps are refused');
  // the byte search under the rules (findBytes), through objectNameId's for a name: "AB\0" at the first byte, twice in
  // a row, across the words of its four-byte steps and at the last byte, at each alignment and length of an image
  // small and large (above 1 MiB it chooses the byte to look for by a count). "AB" cut off at the end is none
  for (const size of [0x40, 0x100040]) for (let lead = 0; lead < 4; lead++) for (let more = 0; more < 4; more++) {
    const n = size + more, g = new Uint8Array(lead + n + 4).fill(0x41).subarray(lead, lead + n), want = [0, 3, 0x11, 0x16, n - 3];
    for (const o of want) g.set([0x41, 0x42, 0], o);
    const got = searchesOf(() => objectNameId(g, 'AB')), cut = searchesOf(() => objectNameId(g.subarray(0, n - 1), 'AB'));
    ok(got.length === 1 && same(got[0].at, want) && !searchesOff(got).length, `findBytes: ${n} bytes at offset ${lead}: ${hx(got.map((s) => s.at))}`);
    ok(cut.length === 1 && same(cut[0].at, want.slice(0, -1)) && !searchesOff(cut).length, `findBytes: ${n - 1} bytes at offset ${lead}, the last pattern cut off: ${hx(cut.map((s) => s.at))}`);
  }
  // ipiTables on a synthetic block (base 0x60021020) of 3 CPUs: the post's index run at 0x1000 with its load of the
  // doorbell registers after it, the descriptors at 0x2000 (run-time 0x60023020). Controls: no run, a second one, the
  // map's kind of place (off alignment), a wrong bit, rows of another CPU count, no load of the registers.
  const ipi = (edit = () => {}, cpus = 3) => {
    const g = new Uint8Array(0x4000), w32 = (o, v) => { for (let k = 0; k < 4; k++) g[o + k] = v >>> 8 * k & 0xff; };
    g.set([0xfc, 0xdc, 0xc5, 0x10, 0x02, 0x60, 0xf0, 0xf4], 0x82);
    const run = (o, table) => { g.set([0xf9, 0x15, 48, 0xf1, 0xe4, 0xfc, 0xd0, 0, 0, 0, 0, 0xf8, 0xc2, 4, 0xf1, 0x68], o); w32(o + 7, table); };
    run(0x1000, 0x60023020); g.set([0xfc, 0xdc], 0x1080); w32(0x1082, 0x600230b0);
    for (let k = 0; k < 9; k++) g[0x2000 + 16 * k + 12] = 8 << k % 3;
    edit({ g, w32, run });
    try { return ipiTables(g, cpus); } catch (e) { return e.message; }
  };
  ok(same(ipi(), { desc: 0x60023020, regs: 0x600230b0 }), `ipiTables: the post's tables (${hx(ipi())})`);
  ok(ipi(({ g }) => { g[0x1002] = 32; }) === undefined, 'ipiTables control: no index run, no tables');
  ok(/want one place/.test(ipi(({ run }) => run(0x1800, 0x60023020))), 'ipiTables: two index runs are refused');
  ok(/not word-aligned/.test(ipi(({ w32 }) => w32(0x1007, 0x60023021))), 'ipiTables: a table off word alignment is refused');
  ok(/has the bit/.test(ipi(({ w32 }) => w32(0x1007, 0x60023040))), 'ipiTables: a table two descriptors on is refused');
  ok(/for each of 4 CPUs/.test(ipi(undefined, 4)), 'ipiTables: rows of another CPU count are refused');
  ok(/does not load/.test(ipi(({ g }) => { g[0x1080] = 0; })), 'ipiTables: a post without the registers\' load is refused');
  // funcMovie on a synthetic block (base 0x60021020): the names at 0x1000, the table {0, 0, NONE}, {1, 2, OTHER},
  // {5, 2, RECORDING_MOVIE} at 0x1100; the controls: NONE's name, the row's kind, falling ids, a second table
  const fm = (edit) => {
    const g = new Uint8Array(0x2000).fill(0xff), base = 0x60021020, w32 = (o, v) => { g[o] = v & 0xff; g[o + 1] = v >>> 8 & 0xff; g[o + 2] = v >>> 16 & 0xff; g[o + 3] = v >>> 24; };
    jump(g, 0xb6, 0x600210c5);
    const names = '\0NONE\0OTHER\0RECORDING_MOVIE\0';
    for (let i = 0; i < names.length; i++) g[0x1000 + i] = names.charCodeAt(i);
    const row = (o, id, kind, name) => { w32(o, id); w32(o + 4, kind); w32(o + 8, base + 0x1000 + names.indexOf(`\0${name}\0`) + 1); };
    row(0x1100, 0, 0, 'NONE'); row(0x110c, 1, 2, 'OTHER'); row(0x1118, 5, 2, 'RECORDING_MOVIE');
    edit?.({ g, row, w32 });
    try { return funcMovie(g); } catch (e) { return e.message; }
  };
  ok(fm() === 5, `funcMovie: the row's id 5 (${fm()})`);
  ok(fm(({ row }) => row(0x1100, 0, 0, 'OTHER')) === undefined, 'funcMovie control: no NONE row before the table, no id');
  ok(fm(({ w32 }) => w32(0x111c, 3)) === undefined, 'funcMovie control: RECORDING_MOVIE in a row of kind 3, no id');
  ok(fm(({ row }) => row(0x110c, 6, 2, 'OTHER')) === undefined, 'funcMovie control: the ids fall before the row, no id');
  ok(/want one/.test(fm(({ row }) => { row(0x1200, 0, 0, 'NONE'); row(0x120c, 9, 2, 'RECORDING_MOVIE'); })), 'funcMovie: two tables are refused');
  // every model whose main block is unpacked: the rule gives its MODELS image_base
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(REPO, romPath(m));
    if (!fs.existsSync(file)) { not_run.push([`the image base of ${code}`, 'its main block is not unpacked']); continue; }
    models++;
    let got;
    try { got = imageBase(head(file)).base; } catch (e) { got = e.message; }
    ok(got === m.image_base, `${code}: imageBase 0x${got.toString(16)}, MODELS image_base 0x${m.image_base.toString(16)}`);
  }
  // every model whose block 2 is here (unpacked and pinned, or in its .BIN): the name table's offset and count, or the
  // rule's refusal (host/setnames.mjs block2; a body whose firmware is not here is named as not run)
  ok(Object.keys(NAMES_FOUND).length === Object.keys(MODELS).length && Object.keys(MODELS).every((c) => Object.hasOwn(NAMES_FOUND, c)), 'NAMES_FOUND names every MODELS body');
  // the tables whose checks run only on a body with a row
  for (const [n, t] of Object.entries({ LOADER_FOUND, TRAITS_FOUND, LANG_FOUND, HANDLERS_FOUND, RTOS_FOUND, TSND_COUNT, APP_SAVES_COUNT, CHANGE_ENTRY_FOUND, WRAPPERS_FOUND })) {
    const none = Object.keys(MODELS).filter((c) => !Object.hasOwn(t, c));
    ok(!none.length, `${n} names every MODELS body: none for ${none.join(', ')}`);
  }
  // a body with a block missing is named in the part that holds it (made-up answers of what is unpacked)
  for (const [what, has, lack] of [['no block', () => false, 'main'], ['no resource block', (f) => Object.values(MODELS).some((m) => f.endsWith(romPath(m))), 'resource'], ['all blocks', () => true, null]]) {
    const named = [1, 2, 3].map((i) => { const l = [], run = factsBodies(l, [i, 3], has).map(([c]) => c); return [run, l]; }), codes = partOf(Object.keys(MODELS), null);
    ok(named.every(([run, l], i) => { const mine = partOf(codes, [i + 1, 3]); return same(run, lack ? [] : mine) && same(l, lack ? mine.map((c) => [`the rules on ${c}`, `its ${lack} block is not unpacked`]) : []); }), `the bodies left out, with ${what}: ${JSON.stringify(named)}`);
  }
  for (const code of Object.keys(MODELS)) {
    let block;
    try { block = block2(code); } catch (e) { if (e instanceof SettingNameError && / is here: /.test(e.message)) { not_run.push([`the setting name table of ${code}`, 'neither its block 2 nor its .BIN is here']); continue; } throw e; }
    const blk = block.body;
    let got;
    try { got = nameTable(blk); } catch (e) { if (!(e instanceof SettingNameError)) throw e; got = null; }
    const { ids, defaults, values, placed, checked, ...want } = NAMES_FOUND[code] ?? {};
    ok(same(got, NAMES_FOUND[code] === null ? null : want), `${code}: nameTable ${hx(got)}, found ${hx(NAMES_FOUND[code])}`);
    if (values !== undefined) {
      const n = settingNames(code, { block });
      ok((n.values?.size ?? null) === values && n.valueName(24, 3) === (values === null ? null : 'MODE_EXPOSE_PROGRAM') && n.valueName(24, 0x7fff) === null, `${code}: value names of ${n.values?.size} settings (${n.valuesError}), want ${values}; MODE_EXPOSE 3 ${n.valueName(24, 3)}`);
    }
    if (checked !== undefined) {
      const n = settingNames(code, { block }), at = [...n.names.keys()].filter((i) => n.names[i] !== null), lang = FACTS[code].text.lang_setting;
      ok(same([at.length, at.at(-1), n.unplaced.size], checked) && n.id('MODE_LANGUAGE') === lang && lang === 1709 && n.name(1616) === null,
        `${code}: names checked ${JSON.stringify([at.length, at.at(-1), n.unplaced.size])}, want ${JSON.stringify(checked)}; MODE_LANGUAGE ${n.id('MODE_LANGUAGE')}, the loader's ${lang}, 1616 ${n.name(1616)}`);
    }
    if (placed !== undefined) {
      // the ids past the first range: MODE_ANTI_SHAKE_ORIGINALLY 13 after MODE_THROUGH_CAMERA_CONTROL_PC, EXPOSE_TV
      // 4000; every setting with value names has a name; E134's record 1840 at 1839, its record 1839 with no id; the
      // language, not in the list, refused by name (control: its record's index is not the id the loader reads)
      const n = settingNames(code, { block }), at = [...n.names.keys()].filter((i) => n.names[i] !== null), lang = thrown(() => n.id('MODE_LANGUAGE'));
      ok(same([at.length, at.at(-1), n.unplaced.size], placed), `${code}: names placed ${JSON.stringify([at.length, at.at(-1), n.unplaced.size])}, want ${JSON.stringify(placed)}`);
      ok(n.id('MODE_ANTI_SHAKE_ORIGINALLY') === n.id('MODE_THROUGH_CAMERA_CONTROL_PC') + 13 && n.id('EXPOSE_TV') === 4000 && [...n.values.keys()].every((i) => n.name(i) !== null)
        && (code !== 'E134' || (n.name(1839) === 'MODE_MF_ASSIST_FOCUS_INDICATOR' && thrown(() => n.id('MODE_TAKE_DRIVE_EXIF')) instanceof SettingNameError)),
        `${code}: MODE_ANTI_SHAKE_ORIGINALLY ${n.id('MODE_ANTI_SHAKE_ORIGINALLY')}, EXPOSE_TV ${n.id('EXPOSE_TV')}, 1839 ${n.name(1839)}`);
      const record = readNames(blk, got).indexOf('MODE_LANGUAGE'), id = code === 'E143' ? 3009 : FACTS[code].text.lang_setting;
      ok(lang instanceof SettingNameError && /setting id of MODE_LANGUAGE is not known/.test(lang.message) && record > 0 && record !== id && n.name(record) !== 'MODE_LANGUAGE', `${code}: MODE_LANGUAGE (record ${record}, the loader reads ${id}): ${lang?.message}`);
    }
    if (ids === undefined) continue;
    const img = mainBlock(code), at_ = (a) => PORTS[code][a], recs = records72(blk, got), dflt = defaultValues(img, MODELS[code].image_base, at_(DEFAULTS_E143));
    const byDb = checkIds72(recs, descriptorLists(img, MODELS[code].image_base, at_(DESCRIPTORS_E143)));
    const held = (d) => { const l = recs.filter((q) => byDb.has(q.id) && q.kind === 1 && q.values.length > 1 && dflt(q.id + d) > 1); return [l.filter((q) => q.values.some((x) => (x & 0xffff) === (dflt(q.id + d) & 0xffff))).length, l.length]; };
    const at0 = held(0), at1 = held(1);
    ok(same(at0, defaults) && 2 * at1[0] <= at1[1], `${code}: the DB's ids hold their default in ${at0.join(' of ')}, want ${defaults.join(' of ')}; at the id plus one ${at1.join(' of ')}, want at most half`);
    // the 72-byte form: [names taken, the highest id taken], with
    // MODE_DRIVE 0, MODE_EXPOSE 24 and MODE_SLEEP 32 named and MODE_RESET_TYPE refused as not confirmed at 10003
    let took;
    try {
      const n = settingNames(code, { block }), at = [...n.names.keys()].filter((i) => n.names[i] !== null), rt = thrown(() => n.id('MODE_RESET_TYPE'));
      took = [at.length, at.at(-1)];
      if (n.name(0) !== 'MODE_DRIVE' || n.name(24) !== 'MODE_EXPOSE' || n.name(32) !== 'MODE_SLEEP') took = `0 ${n.name(0)}, 24 ${n.name(24)}, 32 ${n.name(32)}`;
      else if (!(rt instanceof SettingNameError && /names MODE_RESET_TYPE at id 10003, which its descriptor DB does not confirm there/.test(rt.message))) took = `MODE_RESET_TYPE ${rt?.message ?? n.id('MODE_RESET_TYPE')}`;
    } catch (e) {
      if (!(e instanceof SettingNameError)) throw e;
      took = e.message;
    }
    ok(same(took, ids), `${code}: the 72-byte table ${JSON.stringify(took)}, want ${ids[0]} names taken, to id ${ids[1]}`);
  }
  // the STORE token's ids (src/lab/settings_ids.mjs): [descriptor records, custom objects, ids], each table to its own
  // end; E122's third key selector (its setting 6) keeps its id out as the two others do. Control: an image without
  // the loop over the custom objects, and one with two, are refused
  for (const [code, want] of Object.entries(STORE_IDS)) {
    if (!fs.existsSync(path.join(REPO, romPath(MODELS[code])))) { not_run.push([`the STORE ids of ${code}`, 'its main block is not unpacked']); continue; }
    const img = mainBlock(code), at_ = (a) => (code === 'E143' ? a : PORTS[code][a]), custom = at_(CUSTOM_E143), s = new SettingsIds(img, { base: MODELS[code].image_base, descriptors: at_(DESCRIPTORS_E143), custom });
    const ids = s.store_ids(), kept = ids.filter((i) => s.getters.get(i));
    ok(same([s.records, customCount(img, custom), ids.length], want) && !kept.length && (code !== 'E122' || (s.scalar(6) && s.getters.get(6) !== 0 && !ids.includes(6))), `${code}: the STORE ids ${JSON.stringify([s.records, customCount(img, custom), ids.length])}, want ${JSON.stringify(want)}`);
  }
  {
    const loop = [0xfc, 0xdf, 0x80, 0x46, 0x5c, 0x60, 0x23, 60, 0xfa, 0xc9, 0x06, 0x01, 0xc4, 0xcb], img = new Uint8Array(0x200);
    ok(throws(() => customCount(img, CUSTOM_E143)), 'customCount: no loop is refused');
    img.set(loop, 0x20);
    ok(customCount(img, CUSTOM_E143) === 262, 'customCount: the loop\'s bound');
    img.set(loop, 0x120);
    ok(throws(() => customCount(img, CUSTOM_E143)), 'customCount: two loops are refused');
  }
  // mergeBoard: one level deep, hand over family, a fact given both ways refused, UNKNOWN reads throw
  const fam = { a: 1, t: { x: 1, y: 2 }, u: UNKNOWN, v: { w: UNKNOWN, z: 3 } };
  const mb = mergeBoard(fam, { a: 5 }, { t: { y: 4 }, u: 6 }, 'test');
  ok(mb.a === 5 && same(mb.t, { x: 1, y: 4 }) && mb.u === 6 && mb.v.z === 3 && throws(() => mb.v.w) && fam.t.y === 2, 'mergeBoard: one-level merge over the family');
  ok(throws(() => mergeBoard(fam, { a: 5 }, { a: 7 }, 'test')) && throws(() => mergeBoard(fam, { t: { x: 0 } }, { t: { x: 9 } }, 'test')), 'mergeBoard: a fact both read and given by hand is refused');
  ok(!throws(() => mergeBoard(fam, { t: { x: 0 } }, { t: { y: 9 } }, 'test')), 'mergeBoard: read and hand fields of one sub-object merge');
  for (const code of Object.keys(MODELS)) {
    let b;
    try { b = boardOf(code); } catch (e) { b = e.message; }
    ok(b?.family === MODELS[code].board?.family, `boardOf(${code}): ${typeof b === 'string' ? b : b.family}`);
  }
  // A chained port carries its reference's overrides and the knobs it lists in `carry`, nothing else: each other field
  // the reference's MODELS entry gives is the body's to decide, given in its own entry with its evidence or read by a
  // rule (src/fw/ports.mjs FACTS), so a body does not run with a stand-in of its reference's left out unnoticed (E118
  // and E120 through E122 stopped at fact() on g4set, docs/model-survey.md finding 37). Not to decide: the firmware's
  // identity (its sub-CPU image's digest, scpu_sha256, with it) and the port's own fields, the knobs not listed in
  // `carry` and the stand-ins that are a body's own by
  // nature (src/fw/knobs.mjs: return_stubs, call_skips, vsync_alias_flags), ui_out, the lamps' module, which the lab
  // runs where the card's file system is native and needs it (E134; E125, ported through it, keeps S-CARD's card) and
  // where the AF beep asks it for its sound and Movie for its sound input (E143, E146, E147), serv_main, the AF module's event service, which the lab runs where
  // camapp 3 posts to it at every shot and it was seen to drain them (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.31,
  // 4.3.42),
  // res_nand, the resource loader's NAND areas, which lie elsewhere in each body's NAND (E146's and E147's sound index
  // at 0x4e3e0000, D: their loaders) and are given where they were checked (E143, E146, E147), and rec_native, given
  // where the rule reads the body's own REC version (src/fw/facts.mjs recFile, recFileQueue, recFileInline: fact
  // rec_file) and its S2 was seen to record so: E142's REC_FILE runs natively by recFileQueue, E130's and E133's,
  // which port through it, by recFileInline, E145's by recFileQueue's inlined form and E129's and E132's, which port
  // through it, by recFileInline (docs/model-survey.md findings 123, 131 to 136, 156), acc_native, given where the
  // rule finds the accelerometer's probe and Level Adjust was seen to run (fact acc), and engine, the image engine's
  // job facts, read in each body's own firmware where they were checked (E137, host/dspjob.mjs), and lens_native, given
  // where the board's lens values were read and its lens was seen to start (E144, E148; docs/hle-gaps/4.4.md 4.4.21):
  // E139, E137 and E142 keep S-LENS, and audio, the audio driver's hardware, given where its port and SCA were read and
  // AUD_MAIN was seen to start (docs/hle-gaps/4.5.md 4.5.11): E142 and E125, which port through E144 and E134, have none
  const OWN = new Set(['name', 'bin', 'version', 'res_block', 'rom_len', 'rom_sha256', 'image_base', 'res_len', 'res_sha256',
    'scpu_sha256', 'panels', 'card_fs', 'board', 'port_via', 'overrides', 'carry', 'checked', 'return_stubs', 'call_skips', 'power_to_cut', 'sleeps', 'sio_devices',
    'vsync_alias_flags', 'ui_out', 'serv_main', 'res_nand', 'rec_native', 'acc_native', 'engine', 'lens_native', 'audio', ...Object.keys(KNOBS)]);
  for (const [code, m] of Object.entries(MODELS)) {
    if (!m.port_via) continue;
    const open = Object.keys(MODELS[m.port_via]).filter((k) => !OWN.has(k) && !Object.hasOwn(m, k) && !Object.hasOwn(FACTS[code] ?? {}, k));
    ok(!open.length, `${code}: ${m.port_via}'s (port_via) ${open.join(', ')}: neither given in ${code}'s MODELS entry nor read (FACTS)`);
  }
  // A model's own hand overrides are what src/fw/ports.mjs gives for the addresses the lab names (bin/port.mjs: an
  // override wins over the map; SAME: at E143's own value), so a hand pin that the table does not carry, a re-port
  // missing after it, is caught (control: one made up for an address of E118 that the port left at E143's value);
  // E125's three IMG_PRECON callees pinned against c1e2e0c's seed-set move are named so they cannot drop out of the table
  const hexTo = (o) => (o.to === null ? null : parseInt(o.to, 16) >>> 0);
  const portGives = (code, k) => { const a = parseInt(k, 16) >>> 0; return PORTS[code][a] !== undefined ? PORTS[code][a] : SAME[code]?.includes(a) ? a : undefined; };
  const overridesOff = (code, by = {}) => Object.entries(by).filter(([k, o]) => portGives(code, k) !== hexTo(o));
  for (const [code, m] of Object.entries(MODELS)) {
    if (!PORTS[code]) continue;
    const off = overridesOff(code, m.overrides);
    ok(!off.length, `${code}: hand overrides src/fw/ports.mjs does not give: ${off.map(([k, o]) => `${k} -> ${o.to} (table ${hx(portGives(code, k))})`).join(', ')}`);
  }
  const left = `0x${KEPT.E118.find((a) => !Object.keys(MODELS.E118.overrides ?? {}).some((k) => parseInt(k, 16) === a)).toString(16)}`;
  ok(overridesOff('E118', { [left]: { to: '0x50001234' } }).length === 1 && overridesOff('E118', { [left]: { to: left } }).length === 0, `control: E118's ${left} given another place by hand, not ported`);
  ok(['0x50154704', '0x50152f4c', '0x50152495'].every((k) => MODELS.E125.overrides?.[k] && PORTS.E125?.[parseInt(k, 16)] === hexTo(MODELS.E125.overrides[k])),
    `E125: the IMG_PRECON callees pinned in the table: ${['0x50154704', '0x50152f4c', '0x50152495'].map((k) => hx(PORTS.E125?.[parseInt(k, 16)])).join(', ')}`);
  return models;
}
// the rules on every model of the part with both blocks unpacked; how many those are
function factsRules(ok, not_run, part) {
  let ran = 0;
  for (const [code, m, file, resFile] of factsBodies(not_run, part)) {
    ran++;
    const raw = new Uint8Array(fs.readFileSync(file)), img = expandImage(raw, { base: m.image_base, preload: [] });
    // the block's load address, from its index area (src/lab/resources.mjs)
    const resLoad = loadAddress(head(resFile, INDEX_READ));
    let got;
    const searches = searchesOf(() => { try { got = readFacts({ img, family: FAMILIES[m.board.family], resLoad }); } catch (e) { got = e.message; } });
    // the placed rules at the port's places (E143: its own; a model not ported yet: none), on the run-time image with
    // the preload rows read, as bin/port.mjs runs them (dialStore reads E125's word table there)
    const at = (v) => (code === 'E143' ? v : !PORTS[code] ? null : PORTS[code][v] === undefined ? v : PORTS[code][v]);
    const preload = typeof got === 'object' ? got.board?.preload ?? [] : [];
    const run = preload.length ? expandImage(raw, { base: m.image_base, preload }) : img;
    let placed;
    searches.push(...searchesOf(() => { try { placed = readPlacedFacts({ img: run, at }); } catch (e) { placed = e.message; } }));
    // every byte search the rules made gives what a plain loop over the image gives; the controls, on E143: an answer
    // without its last offset is told apart, and an image changed in place after its bytes were counted is read as it
    // is now (exposureParams' init taken out, and put back)
    const off = searchesOff(searches);
    ok(searches.length > 50 && !off.length, `${code}: ${searches.length} byte searches of the rules, not as a plain loop's: ${off.map((s) => `${hx(s.pat)} at ${s.at.length} offsets`).join('; ')}`);
    if (code === 'E143') {
      const s = searches.find((x) => x.at.length), x = img.slice(), o = EXPOSURE_PARAMS_E143.init - 0x50000000;
      ok(searchesOff([{ ...s, at: s.at.slice(0, -1) }]).length === 1, 'byte searches control: an answer one offset short is refused');
      const read = [exposureParams(x)];
      x[o] = 0xcb; read.push(exposureParams(x)); x[o] = 0x00; read.push(exposureParams(x));
      ok(same(read, [EXPOSURE_PARAMS_E143, undefined, EXPOSURE_PARAMS_E143]), `exposureParams on an image changed in place: ${hx(read)}`);
    }
    const facts = code === 'E143' ? E143_FACTS : FACTS[code];
    if (code === 'E143') ok(same(got, facts), `${code}: readFacts ${hx(got)}, its facts ${hx(facts)}`);
    else if (facts) ok(typeof got === 'object' && same({ ...got, ...placed }, facts), `${code}: readFacts and readPlacedFacts ${hx(typeof got === 'object' ? { ...got, ...placed } : got)}, its facts ${hx(facts)}`);
    else ok(typeof got === 'object', `${code} (not ported yet): readFacts ${got}`);
    const bf = BOARD_FOUND[code];
    if (bf) for (const k of Object.keys(bf)) ok(same(got.board?.[k], bf[k]), `${code}: board.${k} read ${hx(got.board?.[k] ?? got)}, found ${hx(bf[k])}`);
    // the vectors' page holds the level slots (src/lab/irq.mjs LEVEL_SLOTS, E143's 0x5000f000) where the port places
    // them, at the body's run-time base
    const slot = at(0x5000F000);
    if (typeof slot === 'number') ok(got.board?.vector_page === ((slot - 0x50000000 + m.image_base) & 0xffff0000) >>> 0, `${code}: board.vector_page ${hx(got.board?.vector_page ?? got)}, the level slot 0 at ${hx(slot)}`);
    const tf = TRAITS_FOUND[code];
    const traits = [got.kernel?.cpus, got.scpu?.backup, got.display?.change_task, got.timer?.reload_less_one ?? null];
    if (tf) ok(same(traits, tf), `${code}: kernel.cpus, scpu.backup, display.change_task, timer.reload_less_one read ${hx(traits)}, found ${hx(tf)}`);
    // the dial select is the map's dial init and stores the map's pointer (where the map places them), or as found
    const df = DIAL_FOUND[code], d = got.dial ?? placed?.dial;
    if (d && (code === 'E143' || PORTS[code])) {
      const a = (v) => (PORTS[code]?.[v] === undefined ? v : PORTS[code][v]);
      ok(d.select === (df?.select ?? a(0x5014B7C7)) && (a(0xA32DAAB0) === null || d.table_ptr === a(0xA32DAAB0)), `${code}: dialSelect ${hx(d)}, A() init ${hx(a(0x5014B7C7))} pointer ${hx(a(0xA32DAAB0))}`);
    }
    // the encoder init as found or refused, its slots and table the other rules', and the block it gives the board; on
    // E143 and E133 (one of each form) a changed byte of the init's loop, of the position read or of the step's `ret`
    // refuses it, and a second driver init throws
    const ef = ENCODER_FOUND[code], e = got.encoder;
    if (typeof ef === 'string') ok(e?.refused?.includes(ef) && got.board.encoder === undefined, `${code}: encoderInit ${hx(e)}, found '${ef}'`);
    else if (ef) {
      const two = ef.length > 5 ? [e?.positions, e?.fixed_table, e?.row] : [];
      ok(same([e?.driver, e?.init, e?.irq, e?.count, e?.selects, ...two], ef) && (two.length > 0 || e?.positions === undefined) && e.slots === DIAL_SLOTS_FOUND[code][1] && e.table === (d ?? MODELS[code].dial)?.table_ptr && (e.fixed_table ?? null) === (e.table === null ? MODELS[code].dial.table0 : null) && same(got.board.encoder, { base: ef[2] === 318 ? 0x9BA80000 : 0x9BD00000, irq: ef[2] }),
        `${code}: encoderInit ${hx(e)}, board.encoder ${hx(got.board?.encoder)}, found ${hx(ef)}`);
    }
    const enc = e && !e.refused;                 // (without one the check above has failed already)
    if (enc && ['E143', 'E133'].includes(code)) {
      const o = (v) => v - 0x50000000, step = o(e.step), wrong = (edit) => { const c = img.slice(); edit(c); try { return encoderInit(c).refused ?? 'read'; } catch (x) { return `throws: ${x.message}`; } };
      const loop = o(e.init) + (e.selects ? 0x33 : 0x2e), len = step + 10;
      const no = [wrong((c) => { c[loop] ^= 1; }), wrong((c) => { c[len] = 0; }), wrong((c) => { c.set(c.subarray(o(e.driver), o(e.driver) + 0x30), 0); })];
      ok(/of another form/.test(no[0]) && /not called once/.test(no[1]) && /^throws: .*want one/.test(no[2]), `${code}: encoderInit with a byte changed: ${hx(no)}`);
    }
    // on E122 and E118 (one of each spelling of the form of two parts) a changed byte of the init's set-up of a channel
    // (the kind's test), of its count, of the positions' row size or of a step's return refuses it
    if (enc && ['E122', 'E118'].includes(code)) {
      const o = (v) => v - 0x50000000, wrong = (at, v) => { const c = img.slice(); c[at] = v; return encoderInit(c).refused ?? 'read'; };
      const at = [bytesFrom(img, o(e.init), 0xa0, 0x00, 0xc9), bytesFrom(img, o(e.init), 0xaa, e.count, 0xc6, 0x05, 0xcc), bytesFrom(img, o(e.positions), 0x2b, 0x24)];
      ok(at.every((p) => p >= 0), `${code}: the bytes to change are in the encoder's code: ${at}`);
      const no = [wrong(at[0] + 1, 1), wrong(at[1] + 1, e.count + 1), wrong(at[2] + 1, 0x20), wrong(o(e.step) + 5, 0)];
      const want = [/no one set-up of a channel/, /do not end at one count/, /steps by .*not 28 and a row/, /called once each by a step/];
      ok(want.every((x, k) => x.test(no[k])), `${code}: encoderInit's form of two parts with a byte changed: ${hx(no)}`);
    }
    // the dial lookup and its rows (dialRows), the slots' words (dialCounters) and the dial step's post (dialPost) as
    // found; on E143 a pointer no lookup reads gives none, and a writer whose second arm's word or slot is changed is
    // refused or read as changed (the controls)
    if (Object.hasOwn(DIAL_ROWS_FOUND, code)) {
      let dr;
      const sel = d ?? m.dial;
      try { dr = sel ? dialRows(run, sel.table_ptr, sel.table0) : undefined; } catch (e) { dr = e.message; }
      const rows = dr && typeof dr === 'object' ? [dr.lookup, dr.rows.map((x) => [x.code, x.channel])] : dr ?? null;
      ok(same(rows, DIAL_ROWS_FOUND[code]), `${code}: dialRows ${hx(rows)}, found ${hx(DIAL_ROWS_FOUND[code])}`);
      let dc;
      try {
        const f = dialCounters(run, dr.lookup);
        dc = [f.writer, f.base, f.stride, f.up, f.down, dialPost(run, { ...dr, ...f }, at(0x50025095))];
      } catch (e) { dc = e.message; }
      ok(same(dc, DIAL_SLOTS_FOUND[code]) && dc[0] === at(0x5014BAE6) && dc[1] === at(0xA32DAAB4), `${code}: dialCounters, dialPost ${hx(dc)}, found ${hx(DIAL_SLOTS_FOUND[code])}, the map's ${hx([at(0x5014BAE6), at(0xA32DAAB4)])}`);
      if (code === 'E143') {
        ok(dialRows(run, d.table_ptr + 4, d.table0) === undefined, `${code}: dialRows of the pointer + 4 finds no lookup`);
        const changed = (o, v) => { const b = run.slice(); b[o - 0x50000000] = v; try { return dialCounters(b, dr.lookup); } catch (e) { return e.message; } };
        ok(/two slots/.test(changed(0x5014BB24, 5)) && changed(0x5014BB21, 12).down === 12 && changed(0x5014BAE6, 0x86) === undefined, `${code}: dialCounters with the second arm's scale, its word, the opening changed`);
      }
    }
    // the DISPLAY queue word is the map's DISPLAY_QUEUE, its id as found
    if (code === 'E143' || PORTS[code]) {
      const q = PORTS[code]?.[0x600432D4] ?? 0x600432D4;
      ok(got.display?.queue_word === q, `${code}: display.queue_word ${hx(got.display ?? got)}, A() ${hx(q)}`);
    }
    if (Object.hasOwn(GUI_TASK_FOUND, code)) ok(got.menu?.task === GUI_TASK_FOUND[code], `${code}: menu.task ${hx(got.menu ?? got)}, found ${hx(GUI_TASK_FOUND[code] ?? 'none')}`);
    // the port places E143's GUI task at the rule's (bin/port.mjs, how 'task-trace')
    if (got.menu?.task !== undefined && PORTS[code]) ok(PORTS[code][0x5115BA0C] === got.menu.task, `${code}: A() of the GUI task ${hx(PORTS[code][0x5115BA0C])}, the rule's ${hx(got.menu.task)}`);
    if (Object.hasOwn(MM_INIT_FOUND, code)) ok(got.mm_init === MM_INIT_FOUND[code], `${code}: mm_init ${hx(got.mm_init ?? got)}, found ${hx(MM_INIT_FOUND[code])}`);
    if (Object.hasOwn(ERASE_FOUND, code)) ok(same(got.erase, ERASE_FOUND[code]), `${code}: erase ${hx(got.erase === undefined ? got : got.erase)}, found ${hx(ERASE_FOUND[code])}`);
    // controls: E122 loads both the ids and the names, and without the first two ids its names give the same functions;
    // on E118 another name for the object delete leaves no erase, and another code in it is refused
    if (code === 'E122' || code === 'E118') {
      const erase = (...bytes) => { const b = new Uint8Array(img); for (const [o, was, to] of bytes) { ok(b[o] === was, `${code} control: byte 0x${o.toString(16)} is 0x${b[o].toString(16)}`); b[o] = to; } try { return pictureErase(b); } catch (e) { return e.message; } };
      if (code === 'E122') { const e = erase([0x2D7235, 0x0F, 0xFF], [0x2D746C, 0x12, 0xFF]); ok(same(e, got.erase), `E122 control: without the ids the names give ${hx(e)}`); }
      else {
        const e = erase([0x3AB4DD, 0x45, 0x46]), c = erase([0x2BAC3B, 0x21, 0x22]);
        ok(e === null, `E118 control: no api_picfile_Erase_Object, erase ${hx(e)}`);
        ok(/API Erase_Object\) has no `mov 33,d0`/.test(c), `E118 control: the code 33 changed: ${hx(c)}`);
      }
    }
    if (Object.hasOwn(EDIT_FOUND, code)) ok(same(got.picture_edit, EDIT_FOUND[code]), `${code}: picture_edit ${hx(got.picture_edit === undefined ? got : got.picture_edit)}, found ${hx(EDIT_FOUND[code])}`);
    // control: the component's choice of the state by the size (0x50c3bff4, `mov 513,d1`) with another state is refused
    if (code === 'E143') {
      const b = new Uint8Array(img);
      ok(b[0xC3BFF4] === 0x2D && b[0xC3BFF5] === 0x01, `E143 control: the choice's bytes ${hx(b[0xC3BFF4])} ${hx(b[0xC3BFF5])}`);
      b[0xC3BFF5] = 0x02;
      let e = null;
      try { pictureEdit(b); } catch (x) { e = x.message; }
      ok(/has sizes and the component chooses none/.test(e ?? ''), `E143 control: another state in the choice: ${e}`);
    }
    if (Object.hasOwn(MEDIA_STATUS_FOUND, code)) ok(got.media_status === MEDIA_STATUS_FOUND[code], `${code}: media_status ${hx(got.media_status ?? got)}, found ${hx(MEDIA_STATUS_FOUND[code])}`);
    // the port places E143's media status word at the rule's (bin/port.mjs, how 'status-setter')
    if (got.media_status !== undefined && PORTS[code]) ok(PORTS[code][MEDIA_STATUS_E143] === got.media_status, `${code}: A() of the media status ${hx(PORTS[code][MEDIA_STATUS_E143])}, the rule's ${hx(got.media_status)}`);
    if (Object.hasOwn(MOUNT_STATE_FOUND, code)) ok(got.mount_state === MOUNT_STATE_FOUND[code], `${code}: mount_state ${hx(got.mount_state ?? got)}, found ${hx(MOUNT_STATE_FOUND[code])}`);
    // the port places E143's mount state word at the rule's (bin/port.mjs, how 'mount-setter')
    if (got.mount_state !== undefined && PORTS[code]) ok(PORTS[code][MOUNT_STATE_E143] === got.mount_state, `${code}: A() of the mount state ${hx(PORTS[code][MOUNT_STATE_E143])}, the rule's ${hx(got.mount_state)}`);
    if (STATE_LOG_FOUND[code]) ok(same(placed?.state_log?.regs, STATE_LOG_FOUND[code]), `${code}: state_log ${hx(placed?.state_log ?? placed)}, found ${hx(STATE_LOG_FOUND[code])}`);
    if (CONNECT_AT_FOUND[code]) ok(placed?.connect_state?.at === CONNECT_AT_FOUND[code], `${code}: connect_state ${hx(placed?.connect_state ?? placed)}, found ${CONNECT_AT_FOUND[code]}`);
    if (GUI_TOUCH_FOUND[code]) ok(same(placed?.gui_touch, GUI_TOUCH_FOUND[code]), `${code}: gui_touch ${hx(placed?.gui_touch ?? placed)}, found ${hx(GUI_TOUCH_FOUND[code])}`);
    if (SWITCH_READERS_FOUND[code]) ok(same(placed?.app?.module9_switch, SWITCH_READERS_FOUND[code]), `${code}: app.module9_switch ${hx(placed?.app?.module9_switch ?? placed)}, found ${hx(SWITCH_READERS_FOUND[code])}`);
    // each also the port's place of its E143 address (bin/port.mjs, how 'module9-pair' and 'sync-send')
    for (const [what, got9, found, e143] of [['app.module9_outline', placed?.app?.module9_outline, OUTLINE_FOUND, 0x50ABCFD7],
      ['app.module9_pair', placed?.app?.module9_pair, PAIR_FOUND, 0x50ABB039], ['dispq.resend', placed?.dispq?.resend, RESEND_FOUND, 0x503EC117]]) {
      if (Object.hasOwn(found, code)) ok(got9 === found[code], `${code}: ${what} ${hx(got9 ?? 'none')}, found ${hx(found[code] ?? 'none')}`);
      if (got9 !== undefined && PORTS[code]) ok((PORTS[code][e143] ?? e143) === got9, `${code}: A() of ${hx(e143)} ${hx(PORTS[code][e143])}, the rule's ${hx(got9)}`);
    }
    if (TASK_INIT_FOUND[code]) ok(got.display?.task_init === TASK_INIT_FOUND[code], `${code}: display.task_init ${hx(got.display ?? got)}, found ${hx(TASK_INIT_FOUND[code])}`);
    // the port places E143's display task init at the rule's (bin/port.mjs, how 'queue-init')
    if (got.display?.task_init !== undefined && PORTS[code]) ok(PORTS[code][0x501C2F13] === got.display.task_init, `${code}: A() of the display task init ${hx(PORTS[code][0x501C2F13])}, the rule's ${hx(got.display.task_init)}`);
    if (FACE_COLOUR_FOUND[code]) ok(got.display?.face_colour === FACE_COLOUR_FOUND[code], `${code}: display.face_colour ${hx(got.display ?? got)}, found ${hx(FACE_COLOUR_FOUND[code])}`);
    // the port places E143's face colour setter at the rule's (bin/port.mjs, how 'cpdata-trace')
    if (got.display?.face_colour !== undefined && PORTS[code]) ok(PORTS[code][0x501E061A] === got.display.face_colour, `${code}: A() of the face colour setter ${hx(PORTS[code][0x501E061A])}, the rule's ${hx(got.display.face_colour)}`);
    if (DISPLAY_QUEUE_FOUND[code]) ok(got.display?.queue_id === DISPLAY_QUEUE_FOUND[code], `${code}: display.queue_id ${hx(got.display ?? got)}, found ${hx(DISPLAY_QUEUE_FOUND[code])}`);
    if (FRAME_WAIT_FOUND[code]) ok(got.display?.frame_wait === FRAME_WAIT_FOUND[code], `${code}: display.frame_wait ${hx(got.display ?? got)}, found ${hx(FRAME_WAIT_FOUND[code])}`);
    if (TIMER_SLEEP_FOUND[code]) ok(got.display?.timer_sleep === TIMER_SLEEP_FOUND[code], `${code}: display.timer_sleep ${hx(got.display ?? got)}, found ${hx(TIMER_SLEEP_FOUND[code])}`);
    if (df) ok(d?.table0 === df.table0, `${code}: dial table0 ${hx(d ?? got)}, found ${hx(df.table0)}`);
    const m9 = placed?.app?.module9_readers;
    if (MODULE9_FOUND[code]) ok(same(m9, MODULE9_FOUND[code]), `${code}: app.module9_readers ${hx(m9 ?? placed)}, found ${hx(MODULE9_FOUND[code])}`);
    if (code === 'E143') ok(Array.isArray(m9) && E143_MODULE9_LISTED.every((x) => m9.includes(x)), `E143: app.module9_readers ${hx(m9 ?? placed)} lacks one of its lab lists' ${hx(E143_MODULE9_LISTED)}`);
    const apiFound = API_FOUND[code], api = placed?.api;
    if (apiFound && (code === 'E143' || PORTS[code])) ok(api?.table === apiFound.table && api.count === apiFound.count && Object.entries(apiFound.queues).every(([k, v]) => api.queues[k] === v), `${code}: api ${hx(api ?? placed)}, found ${hx(apiFound)}`);
    if (api?.table) {
      const base = MODELS[code].image_base, more = moreModuleQueues(img, api, base), flag = loggerFlag(img, base);
      ok(same(more, MORE_QUEUES_FOUND[code] ?? []) && more.every(([q, name]) => objectRecord(img, name, q)), `${code}: moreModuleQueues ${hx(more)}, found ${hx(MORE_QUEUES_FOUND[code] ?? [])}, each in the object-name table`);
      ok(flag === (LOGGER_FLAG_FOUND[code] ?? null), `${code}: loggerFlag ${hx(flag)}, found ${hx(LOGGER_FLAG_FOUND[code] ?? null)}`);
      if (code === 'E134') ok(loggerControl(img, api, base), 'E134: no queue at target 43 set to API_DUMMY, and loggerFlag refuses an image without the store (controls)');
    }
    if (code in PC_PD_FOUND && (code === 'E143' || PORTS[code])) ok(api?.pc_pd === PC_PD_FOUND[code], `${code}: api.pc_pd ${hx(api?.pc_pd ?? placed)}, found ${hx(PC_PD_FOUND[code])}`);
    // the touch controller's wake and its sleeps at the port's places of E143's touch I2C write and OlyTaSS; on E147
    // the controls: its OlyTaSS call made nops reads no sleep, a second copy of the wake's write is refused, and a
    // sleep there with no mov N,d0 before it is refused
    if (Object.hasOwn(TOUCH_WAKE_FOUND, code) && (code === 'E143' || PORTS[code])) {
      const tw = (b) => { try { return touchWake(b, at(TOUCH_E143.i2c_write), at(OLYTASS_E143)) ?? null; } catch (e) { return e.message; } };
      const got = tw(img);
      ok(same(got, TOUCH_WAKE_FOUND[code]), `${code}: touchWake ${hx(got)}, found ${hx(TOUCH_WAKE_FOUND[code])}`);
      if (code === 'E147') {
        const nop = img.slice(); nop.fill(0xcb, 0x1F26A0, 0x1F26A7);
        // (the copy's 5-byte call re-aimed at the write: 0x501f2637 + 0xa3b)
        const two = img.slice(); two.set(img.subarray(0x1F267D, 0x1F2698), 0x1F2621); two.set([0xcd, 0x3b, 0x0a], 0x1F2637);
        const two_at = callAt(two, 0x1F2637)?.to;
        const bare = img.slice(); bare[0x1F269E] = 0xcb; bare[0x1F269F] = 0xcb;
        const [n, t, b] = [tw(nop), tw(two), tw(bare)];
        ok(same(n, { wake: 0x501F2667, sleeps: [] }) && two_at === 0x1F3072 && /2 writes of the power mode register 0/.test(t) && /takes no mov N,d0/.test(b),
          `E147 controls: OlyTaSS made nops ${hx(n)}; the write copied (its call ${hx(two_at)}) ${hx(t)}; the sleep's d0 load made nops ${hx(b)}`);
      }
    }
    // GESetEvent's event slot; on E148 the controls: one read moved to E143's place is refused (two places), and all
    // four of them there (the return's frame does not give it)
    if (code === 'E143' || PORTS[code]) {
      const es = (b) => { try { return eventSlot(b, at(SET_EVENT_E143)); } catch (e) { return e.message; } };
      const got = es(img), want = code === 'E148' ? EVENT_SLOT_E148 : EVENT_SLOT;
      ok(got === want, `${code}: eventSlot ${got}, want ${want}`);
      if (code === 'E148') {
        const reads = [0xD31202, 0xD31226, 0xD3122E, 0xD3127A], put = (n) => { const x = img.slice(); for (const o of reads.slice(0, n)) x[o + 1] = EVENT_SLOT; return es(x); };
        const [one, all] = [put(1), put(4)];
        ok(reads.every((o) => img[o] === 0x20 && img[o + 1] === EVENT_SLOT_E148) && /at \(28,sp\), \(32,sp\), .*frame 28: want one place/.test(one) && /at \(28,sp\), .*frame 28: want one place/.test(all),
          `E148 controls: one read at E143's slot ${one}; all four ${all}`);
      }
    }
    // the wireless manager's request path; on E143 the controls: another sleep than 100 ms reads as a body without the
    // wait (0x50a6bf23), a post of another form (0x50a6beaf, `mov sp,a0`) and one of the four callback words changed
    // (0x518f54af) are refused
    {
      const wm = (b) => { try { return wifiManager(b); } catch (e) { return e.message; } }, got = wm(img);
      ok(same(got, WIFI_MANAGER_FOUND[code]), `${code}: wifi_manager ${hx(got ?? 'none')}, found ${hx(WIFI_MANAGER_FOUND[code] ?? 'none')}`);
      if (code === 'E143') {
        const put = (a, v) => { const x = img.slice(); x[a - 0x50000000] = v; return wm(x); };
        const [sleep, post, word] = [put(0x50A6BF23, 101), put(0x50A6BEAF, 0x3D), put(0x518F54AF, 0x74)];
        ok(sleep === undefined && /^wifiManager: 0 posts to the manager's queue/.test(post) && /in 2 words/.test(word), `E143 controls: ${hx(sleep ?? 'none')}; ${post}; ${word}`);
      }
    }
    // the ends of a Bluetooth start and stop. The controls. E148: another module event (0x50a64af6) reads as a body without
    // the test; the start's pending test of another form (0x50a66f4a), the handler's entry (0x50a66f04), connectBle's id
    // made disconnectBle's (0x508400ac) and the application's event of another form (0x50a67033) are refused, and with the mode of the pairing's case made
    // another (0x502e00af) no kind leads to it. E137: the
    // dispatch's test of the component's own event (0x509a4d94), and E139: the pair's key (0x50be5934), are refused
    {
      const be = (b) => { try { return bluetoothEnds(b); } catch (e) { return e.message; } }, got = be(img);
      ok(same(got, BLUETOOTH_ENDS_FOUND[code]), `${code}: bluetoothEnds ${hx(got ?? 'none')}, found ${hx(BLUETOOTH_ENDS_FOUND[code] ?? 'none')}`);
      const put = (a, v) => { const x = img.slice(); if (x[a - 0x50000000] === v) return 'no change'; x[a - 0x50000000] = v; return be(x); };
      if (code === 'E148') {
        const [event, pending, entry, id, post] = [put(0x50A64AF6, 7), put(0x50A66F4A, 0xA1), put(0x50A66F04, 0x92), put(0x508400AC, 0xC4), put(0x50A67033, 0x2D)], mode = put(0x502E00AF, 0x03);
        ok(event === undefined && /^bluetoothEnds: 0 pairs of a waiting/.test(pending) && /^bluetoothEnds: 0 entries of the handler/.test(entry)
          && /^bluetoothEnds: both constructors have the id 1476/.test(id) && /^bluetoothEnds: no event to the application/.test(post) && mode?.pairing === null, `E148 controls: ${hx(event ?? 'none')}; ${pending}; ${entry}; ${id}; ${post}; ${hx(mode)}`);
      }
      if (code === 'E137' || code === 'E139') {
        const hop = code === 'E137' ? put(0x509A4D94, 0xC7) : put(0x50BE5934, 0x3A);
        ok(/^bluetoothEnds: 0 ways from the event (?:1478|1504) to the handler/.test(hop), `${code} control: ${hop}`);
      }
    }
    // the other end of the start, and the setup's two rules. The controls, all on E148: the `ret` before the off handler
    // (0x50a66f03) of another form is refused, the property set to 0 (0x50a66e62) is none; the sleep of another length
    // (0x508066ef) and the parameter block of another size (0x502db0b5) are refused, another seed (0x513ef1fd) is no set-up;
    // the password of another size (0x50926ce2) is no code, and the modules' call of another form (0x513fe428) is refused
    {
      const said = (rule) => (b) => { try { return rule(b); } catch (e) { return e.message; } }, ws = said(wifiSetup), qr = said(pairingCode), w = ws(img), q = qr(img);
      ok(WIFI_SETUP_FOUND[code] ? same(w, WIFI_SETUP_FOUND[code]) : /^wifiSetup: 0 waits/.test(w), `${code}: wifiSetup ${hx(w)}, found ${hx(WIFI_SETUP_FOUND[code] ?? 'none')}`);
      ok(code === 'E134' ? /^pairingCode: 0 calls that make the modules/.test(q) : same(q, qrFound(code)), `${code}: pairingCode ${hx(q ?? 'none')}, found ${hx(qrFound(code) ?? 'none')}`);
      if (code === 'E148') {
        const put = (rule, a, v) => { const x = img.slice(); if (x[a - 0x50000000] === v) return 'no change'; x[a - 0x50000000] = v; return said(rule)(x); };
        const ret = put(bluetoothEnds, 0x50A66F03, 0x0B), prop = put(bluetoothEnds, 0x50A66E62, 0);
        ok(/^bluetoothEnds: no event of a Bluetooth that is on/.test(ret) && prop?.on?.event === 291 && prop.on.prop === null, `E148 controls: ${hx(ret)}; ${hx(prop)}`);
        const sleep = put(wifiSetup, 0x508066EF, 101), size = put(wifiSetup, 0x502DB0B5, 200), seed = put(wifiSetup, 0x513EF1FD, 0xEF);
        ok(/^wifiSetup: 0 waits/.test(sleep) && /^wifiSetup: 0 set-ups/.test(size) && seed?.random === null && seed.init === w.init, `E148 controls: ${hx(sleep)}; ${hx(size)}; ${hx(seed)}`);
        const pass = put(pairingCode, 0x50926CE2, 18), modules = put(pairingCode, 0x513FE428, 0x43);
        ok(pass === undefined && /^pairingCode: 0 calls that make the modules/.test(modules), `E148 controls: ${hx(pass ?? 'none')}; ${hx(modules)}`);
      }
    }
    // getOutputDisplay's flags; on E143 the control: the internal EVF's answer (`mov 6,d3`, 0x5104fdba) made another
    if (code === 'E143' || PORTS[code]) {
      const oh = (b) => { try { const h = outputHolds(b, at(OUTPUT_DISPLAY_E143)); return [h.external, h.internal, h.monitor]; } catch (e) { return e.message; } };
      const got = oh(img);
      ok(same(got, OUTPUT_HOLDS_FOUND[code]), `${code}: outputHolds ${JSON.stringify(got)}, found ${JSON.stringify(OUTPUT_HOLDS_FOUND[code])}`);
      if (code === 'E143') {
        const x = img.slice(); x[0x104FDBB] = 7;
        ok(img[0x104FDBB] === 6 && /tests flags for the answers 5, 7, 2: want 5, 6 and at most 2/.test(oh(x)), `E143 control: the internal EVF's answer made 7 gives ${oh(x)}`);
      }
    }
    // the ListMenu viewers' records at the port's place of E143's variable setter; on E143 the control: the second
    // record's size load (`mov 2428,d1`, 0x511be1b9) made nops leaves the first alone
    if (Object.hasOwn(MENU_RECORDS_FOUND, code) && (code === 'E143' || PORTS[code])) {
      const mr = (b) => menuRecords(b, at(MENU_VAR_SET_E143)).map((r) => [r.id, r.size, r.label.id, r.label.size]);
      const got = mr(img);
      ok(same(got, MENU_RECORDS_FOUND[code]), `${code}: menuRecords ${JSON.stringify(got)}, found ${JSON.stringify(MENU_RECORDS_FOUND[code])}`);
      if (code === 'E143') {
        const cut = img.slice(); cut.fill(0xcb, 0x11BE1B9, 0x11BE1BC);
        ok(same(mr(cut), [[184, 1708, 277, 108]]), `E143 control: the record's size load made nops reads ${JSON.stringify(mr(cut))}`);
      }
    }
    // the Menu_Viewer's info record; the controls on E122: the record's setter call's size load (`mov 3742,d1`,
    // 0x50c81db7) made nops finds no setter call, and the six-tab branch's table moved one entry on (its `add
    // 0x60f687d0,a0` at 0x50c82055 made 0x60f687d8) reads two tables
    if (Object.hasOwn(MENU_VIEWER_FOUND, code) && (code === 'E143' || PORTS[code])) {
      const mv = (b) => {
        const r = menuViewerRecord(b, at(MENU_VAR_SET_E143));
        if (r === undefined) return null;
        const t = r.tab.kind === 'flags' ? [r.tab.at] : [r.tab.branches.map((x) => [x.flags, x.icons, x.n]), `${r.tab.table.length}x${r.tab.table[0].length}`];
        return [r.site, r.id, r.size, r.offset, r.rows.r1, r.rows.r2, r.labels, r.values, ...t];
      };
      const tryMv = (b) => { try { return mv(b); } catch (e) { return e.message; } };
      const got = tryMv(img);
      ok(same(got, MENU_VIEWER_FOUND[code]), `${code}: menuViewerRecord ${JSON.stringify(got)}, found ${JSON.stringify(MENU_VIEWER_FOUND[code])}`);
      if (MENU_VIEWER_FOUND[code] !== null) {
        const s = menuViewerRecord(img, at(MENU_VAR_SET_E143)).sub;
        ok(same([s.at, s.n, s.scroll], menuSubFound(code)), `${code}: menuViewerRecord's sub-tab part ${JSON.stringify(s)}, found ${JSON.stringify(menuSubFound(code))}`);
      }
      if (code === 'E122') {
        const cut = img.slice(); cut.fill(0xcb, 0xC81DB7, 0xC81DBA);
        const moved = img.slice(); moved[0xC82057] = 0xd8;
        const [c, m] = [tryMv(cut), tryMv(moved)];
        // the sub-tab part's `mov 14,d1` (0x50c8258a) made `mov 12,d1`
        const nosub = img.slice(); nosub[0xC8258B] = 0x0c;
        ok(img[0xC8258B] === 0x0e && /0 sub-tab parts and 1 scroll word stores/.test(tryMv(nosub)), `E122 control: the sub-tab part's size changed ${JSON.stringify(tryMv(nosub))}`);
        ok(img[0xC82055] === 0xfc && img[0xC82057] === 0xd0 && /0 setter calls for the record at 4992/.test(c) && /reads 2 tab tables/.test(m),
          `E122 controls: the setter's size load made nops ${JSON.stringify(c)}; the six-tab branch's table moved ${JSON.stringify(m)}`);
      }
    }
    if (QUEUE_IDS_FOUND[code]) {
      const run = code === 'E143' ? QUEUE_RUN_E143 : PORTS[code]?.[QUEUE_RUN_E143], want = QUEUE_IDS_FOUND[code];
      let q, off;
      try { q = queueIds(img, run, Object.keys(want)); } catch (e) { q = e.message; }
      try { off = queueIds(img, run + 26, ['TAKE_FUNC']); } catch (e) { off = e.message; }
      ok(same(q, want) && typeof off === 'string', `${code}: queueIds at ${hx(run)} ${hx(q)}, found ${hx(want)}; a record later refused (${typeof off === 'string' ? off.slice(0, 60) : hx(off)})`);
      // the API sender's table agrees (api.queues' TAKE_EXEC and TAKE_FUNC)
      if (api?.queues) ok(api.queues.TAKE_EXEC === want.TAKE_EXEC && api.queues.TAKE_FUNC === want.TAKE_FUNC, `${code}: api.queues TAKE_EXEC ${hx(api.queues.TAKE_EXEC)} TAKE_FUNC ${hx(api.queues.TAKE_FUNC)}, queueIds' ${hx(want.TAKE_EXEC)} ${hx(want.TAKE_FUNC)}`);
    }
    const orderPat = Buffer.from(ORDER_TABLE.flat()), view = Buffer.from(img.buffer, img.byteOffset, img.length);
    let orderTables = 0;
    for (let p = view.indexOf(orderPat); p >= 0; p = view.indexOf(orderPat, p + 1)) orderTables++;
    ok(orderTables === 1, `${code}: the GUI's OSD order table found ${orderTables} times, want once`);
    const dq = placed?.dispq?.sends;
    if (DISPQ_FOUND[code]) ok(Array.isArray(dq) && DISPQ_FOUND[code].every((x) => dq.includes(x)), `${code}: dispq.sends ${hx(dq ?? placed)} lacks one of ${hx(DISPQ_FOUND[code])}`);
    // the DISPLAY task loop, and the port's place of E143's at the rule's (bin/port.mjs, how 'queue-receive')
    if (LOOP_FOUND[code] && (code === 'E143' || PORTS[code])) ok(placed?.dispq?.loop === LOOP_FOUND[code], `${code}: dispq.loop ${hx(placed?.dispq ?? placed)}, found ${hx(LOOP_FOUND[code])}`);
    if (code === 'E143' || PORTS[code]) {
      const want = RECEIVE_FOUND[code] ?? [0x501C308B, 0x501C3092].map((v) => PORTS[code][v] ?? null);
      ok(same(placed?.dispq?.receive, want), `${code}: dispq.receive ${hx(placed?.dispq ?? placed)}, found ${hx(want)}`);
    }
    if (START_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(placed?.dispq?.start, START_FOUND[code]), `${code}: dispq.start ${hx(placed?.dispq ?? placed)}, found ${hx(START_FOUND[code])}`);
    if (placed?.dispq?.loop !== undefined && PORTS[code]) ok((PORTS[code][0x501C3035] === undefined ? 0x501C3035 : PORTS[code][0x501C3035]) === placed.dispq.loop, `${code}: A() of the DISPLAY loop ${hx(PORTS[code][0x501C3035])}, the rule's ${hx(placed.dispq.loop)}`);
    // the UI_IN task, and the port's place of E143's at the rule's (bin/port.mjs, how 'flag-wait')
    if (UI_IN_FOUND[code] && (code === 'E143' || PORTS[code])) ok(placed?.ui_in?.task === UI_IN_FOUND[code], `${code}: ui_in.task ${hx(placed?.ui_in ?? placed)}, found ${hx(UI_IN_FOUND[code])}`);
    if (placed?.ui_in?.task !== undefined && PORTS[code]) ok((PORTS[code][0x5014B736] === undefined ? 0x5014B736 : PORTS[code][0x5014B736]) === placed.ui_in.task, `${code}: A() of the UI_IN task ${hx(PORTS[code][0x5014B736])}, the rule's ${hx(placed.ui_in.task)}`);
    // UI_IN's forward sites, and where the port places E143's forward, the rule's one site at it
    if (UI_IN_FWD_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(placed?.ui_in?.forward, UI_IN_FWD_FOUND[code]), `${code}: ui_in.forward ${hx(placed?.ui_in ?? placed)}, found ${hx(UI_IN_FWD_FOUND[code])}`);
    const fwd = PORTS[code]?.[0x5014C3EB];
    if (typeof fwd === 'number') ok(same(placed?.ui_in?.forward, [{ at: fwd, reg: 'd0' }]), `${code}: ui_in.forward ${hx(placed?.ui_in ?? placed)}, A() of the forward ${hx(fwd)}`);
    // the DISPLAY loop's replies, and the port's places of E143's at the rule's (bin/port.mjs, how 'reply-pair')
    if (REPLIES_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(placed?.dispq?.replies, REPLIES_FOUND[code]), `${code}: dispq.replies ${hx(placed?.dispq ?? placed)}, found ${hx(REPLIES_FOUND[code])}`);
    if (placed?.dispq?.replies !== undefined && PORTS[code]) ok(same([0x501C4913, 0x501C4974].map((v) => PORTS[code][v]), placed.dispq.replies), `${code}: A() of the DISPLAY replies ${hx([0x501C4913, 0x501C4974].map((v) => PORTS[code][v]))}, the rule's ${hx(placed.dispq.replies)}`);
    // the touch task's start, and the port's places of E143's touch init and id word at the rule's (how 'task-start')
    const tps = placed?.touch_start;
    if (TOUCH_START_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(tps, TOUCH_START_FOUND[code]), `${code}: touch_start ${hx(tps ?? placed)}, found ${hx(TOUCH_START_FOUND[code])}`);
    if (UI_OUT_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(placed?.ui_out_start, UI_OUT_FOUND[code]), `${code}: ui_out_start ${hx(placed?.ui_out_start ?? placed)}, found ${hx(UI_OUT_FOUND[code])}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.pressure, PRESSURE_FOUND[code]) && !!MODELS[code].field_sensors === !!PRESSURE_FOUND[code], `${code}: pressure ${hx(placed?.pressure ?? placed)}, found ${hx(PRESSURE_FOUND[code])}`);
    if (MODELS[code].ui_out) ok(placed?.ui_out_start !== undefined, `${code}: MODELS ui_out without the rule's ui_out_start`);
    if (AF_GETTER_FOUND[code] !== undefined) {
      const g = code === 'E143' ? AF_GETTER : PORTS[code][AF_GETTER], o = g - 0x50000000, byte = (d) => af_getter(g + d, (a, n) => img.subarray(o + d, o + d + n));
      ok(byte(0) === AF_GETTER_FOUND[code] && byte(1) === false, `${code}: af_getter at ${hx(g)} ${byte(0)} (${AF_GETTER_FOUND[code]}), one byte later ${byte(1)}`);
    }
    if (tps !== undefined && PORTS[code]) ok((PORTS[code][0x501E3DCA] ?? 0x501E3DCA) === tps.init && (PORTS[code][0x60042DCC] ?? 0x60042DCC) === tps.id_word, `${code}: A() of the touch init and id word ${hx([PORTS[code][0x501E3DCA], PORTS[code][0x60042DCC]])}, the rule's ${hx(tps)}`);
    // the touch task's queue, and the port's place of E143's touch flag word at the rule's flag (how 'touch-wait')
    const tq = placed?.touch_task;
    if (TOUCH_QUEUE_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(tq, TOUCH_QUEUE_FOUND[code]), `${code}: touch_task ${hx(tq ?? placed)}, found ${hx(TOUCH_QUEUE_FOUND[code])}`);
    if (tq !== undefined && PORTS[code]) ok((PORTS[code][TP_FLAG_E143] ?? TP_FLAG_E143) === tq.flag, `${code}: A() of the touch flag word ${hx(PORTS[code][TP_FLAG_E143])}, the rule's ${hx(tq)}`);
    // the touch gesture mask's word, and the port's place of E143's at the rule's (how 'mask-store'); the touch
    // register list
    const tm = placed?.touch_mask;
    if (TOUCH_MASK_FOUND[code] && (code === 'E143' || PORTS[code])) ok(tm?.word === TOUCH_MASK_FOUND[code], `${code}: touch_mask ${hx(tm ?? placed)}, found ${hx(TOUCH_MASK_FOUND[code])}`);
    if (tm !== undefined && PORTS[code]) ok(PORTS[code][0x62A3EBC0] === tm.word, `${code}: A() of the touch mask word ${hx(PORTS[code][0x62A3EBC0])}, the rule's ${hx(tm)}`);
    if (Object.hasOwn(TOUCH_REGS_FOUND, code) && (code === 'E143' || PORTS[code])) ok(same(placed?.touch_regs, TOUCH_REGS_FOUND[code]), `${code}: touch_regs ${hx(placed?.touch_regs ?? placed)}, found ${hx(TOUCH_REGS_FOUND[code] ?? 'none')}`);
    if (SLEEP_FOUND[code]) {
      const f = { power_cut: got?.power_cut, sleep: got?.sleep, port_expander: placed?.port_expander };
      ok(same(f, SLEEP_FOUND[code]), `${code}: the supply cut, the sleep's fill and the IO expander ${hx(f)}, found ${hx(SLEEP_FOUND[code])}`);
    }
    // the power-off's facts, where the rule reads them
    if (code in POWER_SEQ_FOUND && (code === 'E143' || PORTS[code])) ok(same(placed?.power?.off, POWER_SEQ_FOUND[code]), `${code}: power.off ${hx(placed?.power ?? placed)}, found ${hx(POWER_SEQ_FOUND[code])}`);
    if (code in POWER_SEQ_FOUND && (code === 'E143' || PORTS[code])) ok(same(placed?.power?.later, POWER_LATER_FOUND[code]), `${code}: power.later ${hx(placed?.power ?? placed)}, found ${hx(POWER_LATER_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.pixel_map, PIXEL_MAP_FOUND[code]), `${code}: pixel_map ${hx(placed?.pixel_map ?? placed)}, found ${hx(PIXEL_MAP_FOUND[code] ?? 'none')}`);
    if (Object.hasOwn(ACC_FOUND, code) && (code === 'E143' || PORTS[code])) ok(same(placed?.acc, ACC_FOUND[code]), `${code}: acc ${hx(placed?.acc ?? placed)}, found ${hx(ACC_FOUND[code] ?? 'none')}`);
    if (ACC_DEV[code] && PORTS[code]) ok(same([placed?.acc?.dev[0], placed?.acc?.who_am_i[1]], ACC_DEV[code]), `${code}: acc ${hx(placed?.acc ?? placed)}, want the probe's ${hx(ACC_DEV[code])}`);
    // the rule finds none without the probe's WHO_AM_I read, and refuses a second probe
    if (code === 'E148' && PORTS[code]) {
      const at = 0x43EFA, kcb = PORTS[code][KCB0_E143] ?? KCB0_E143, no = img.slice(), two = img.slice();
      no[at + 1] ^= 1;
      two.copyWithin(two.length - 0x200, at, at + 0x40);
      let said = '';
      try { accelerometer(two, kcb); } catch (e) { said = e.message; }
      ok(accelerometer(no, kcb) === undefined && /2 probes/.test(said), `E148: acc without a probe ${hx(accelerometer(no, kcb) ?? 'none')}, with two: ${said || 'taken'}`);
    }
    // the TG bodies' forms and the compass's table, each with one thing changed in a copy: none found, or refused
    if (ACC_FOUND[code]?.form && PORTS[code]) {
      const kcb = PORTS[code][KCB0_E143] ?? KCB0_E143, preload = FACTS[code].board.preload, found = COMPASS_FOUND[code], { base } = imageBase(img);
      const says = (at, fn) => { const c = img.slice(); for (const q of at) c[q] ^= 1; try { return hx(fn(c) ?? 'none'); } catch (e) { return e.message; } };
      const table = found.matrix - base;
      const got = [says([table + 5], (c) => compassPin(c, preload)),
        ...(ACC_FOUND[code].form === 'pin' ? [says([ACC_FOUND[code].id_word - base], (c) => accelerometerPin(c, kcb)), says([ACC_FOUND[code].init - 0x50000000 + 0x79], (c) => accelerometerPin(c, kcb))]
          : [says([0x418AF], (c) => accelerometer(c, kcb)), says([0x418AA], (c) => accelerometer(c, kcb))])];
      ok(/correction tables none/.test(got[0]) && (ACC_FOUND[code].form === 'pin' ? /not the id/.test(got[1]) && got[2] === hx('none') : /builders of the request/.test(got[1]) && got[2] === hx('none')), `${code} controls: ${got.join('; ')}`);
    }
    if (code in POWER_SEQ_FOUND && (code === 'E143' || PORTS[code])) ok(same(placed?.power?.sleep, POWER_SLEEP_FOUND[code]), `${code}: power.sleep ${hx(placed?.power ?? placed)}, found ${hx(POWER_SLEEP_FOUND[code] ?? 'none')}`);
    if (LENS_TABLE_FOUND[code] && (code === 'E143' || PORTS[code])) ok(placed?.lens_record?.zoom_table === LENS_TABLE_FOUND[code], `${code}: lens_record ${hx(placed?.lens_record ?? placed)}, found ${LENS_TABLE_FOUND[code]}`);
    // the lens driver, and the port's places of E143's lens flags and LENS_EXEC's queue word (the map's, which S-LENS and
    // the camera application's module queues use) at the rule's
    if (code === 'E143' || PORTS[code]) ok(same(placed?.lens_driver, LENS_DRIVER_FOUND[code]), `${code}: lens_driver ${hx(placed?.lens_driver ?? placed)}, found ${hx(LENS_DRIVER_FOUND[code] ?? 'none')}`);
    // the lens lock and the reactives, the three bodies lensDriver reads against its own; the changed images refused: the
    // second question asked of another getter, a second construction of the member, the getter's accessor gone
    if (code === 'E143' || PORTS[code]) {
      const [lock, ...boxes] = REACTIVES_FOUND[code], want = boxes.map((b) => b && (Array.isArray(b[0]) ? { ptr: b[0][0], offset: b[1] } : { at: b[0] + b[1] }));
      const seen = [placed?.reactives?.camera, placed?.reactives?.still];
      ok(placed?.lens_lock === lock && (!LENS_DRIVER_FOUND[code] || LENS_DRIVER_FOUND[code].flags.lock === lock), `${code}: lens_lock ${hx(placed?.lens_lock ?? placed)}, found ${hx(lock)}`);
      ok(want.every((w, k) => (w ? same(seen[k], w) : typeof seen[k]?.at === 'number')), `${code}: reactives ${hx(seen)}, found ${hx(want)}`);
    }
    if (code === 'E144') {
      const vt = at(REACTIVE_VT_E143.still), state = at(LENS_STATE_E143), why = (fn, change) => { const m = run.slice(); change(m); try { return JSON.stringify(fn(m)); } catch (e) { return e.message; } };
      const o = (a) => a - 0x50000000, got3 = [why((m) => lensLock(m, state), (m) => { m[o(0x500EC854)] += 1; }), why((m) => lensLock(m, state), (m) => { m[o(0x500EC835)] = 2; }),
        why((m) => reactive(m, vt, 'still'), (m) => { m.copyWithin(0x100, o(0x50B19F6D), o(0x50B19F75)); m[0x108] = 0xdd; new DataView(m.buffer, m.byteOffset).setInt32(0x109, o(0x50B1A0FD) - 0x108, true); }),
        why((m) => reactive(m, vt, 'still'), (m) => { m[o(0x50B1A049)] = 0xcb; }), why((m) => reactive(m, vt + 4, 'still'), () => {})];
      ok(/does not ask it again for 0/.test(got3[0]) && got3[1] === 'null' && /2 constructions of still/.test(got3[2]) && /0 getters of still/.test(got3[3]) && /0 constructions of still/.test(got3[4]), `E144's changed lens state and singletons: ${hx(got3)}`);
    }
    if (code === 'E143' || PORTS[code]) ok(same(got.board?.lens, LENS_PORT_FOUND[code]), `${code}: board.lens ${hx(got.board?.lens ?? 'none')}, found ${hx(LENS_PORT_FOUND[code] ?? 'none')}`);
    if (code === 'E148') {                                  // (0x5020dbb4: the open's last store; 0x5020e7fa: a DMA word's)
      const why = (o, b) => { const m = img.slice(); m[o] = b; try { return lensPort(m, got.board.preload)?.ssc ?? 'none'; } catch (e) { return e.message; } }, open = lensOpenAt(img);
      ok(why(open + 21, 0x08) === 'none' && /no attach of the handler/.test(why(open - 0x28, 0)), `E148's changed lens open: ${why(open + 21, 0x08)}, ${why(open - 0x28, 0)}`);
    }
    if (code === 'E143' || PORTS[code]) ok(same(placed?.rail_control, RAIL_CONTROL_FOUND[code]), `${code}: rail_control ${hx(placed?.rail_control ?? placed)}, found ${hx(RAIL_CONTROL_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.rec_file, REC_FILE_FOUND[code]), `${code}: rec_file ${hx(placed?.rec_file ?? placed)}, found ${hx(REC_FILE_FOUND[code] ?? 'none')}`);
    const es = placed?.exif_shot, xf = EXIF_SHOT_FOUND[code];
    if (code === 'E143' || PORTS[code]) ok(xf ? !!es && same([es.tv.fn, es.av.fn, es.iso.fn, es.range, es.focal.getter], xf) && same(es, FACTS[code].exif_shot) : es === undefined, `${code}: exif_shot ${hx(es ?? placed)}, found ${hx(xf ?? 'none')}`);
    // the record's orientation, by PER_ROTATE's getter where the body has the accelerometer, at the tag's place on 13
    // bodies
    if (xf && PORTS[code]) {
      const turn = es?.orientation, acc = placed.acc?.rotate?.get;
      ok(['E118', 'E120', 'E122'].includes(code) ? turn === undefined : turn?.at === 18 && (acc === undefined || turn.getter === acc), `${code}: the Orientation's field and getter ${hx(turn ?? 'none')}, PER_ROTATE's ${hx(acc ?? 'none')}`);
    }
    // the rule refuses what it does not know: E144's image without the bulb store (none: undefined), with a second one,
    // with the set's lower Tv limit read from another halfword than TAKE's fill writes, and without the ISO's store
    if (code === 'E144') {
      const BULB = 0x5030DE9A - 0x50000000, LIMIT = 0x5030DEED - 0x50000000, ISO = 0x503F371E - 0x50000000, read = (change) => {
        const m = img.slice();
        change(m);
        try { return exifShot(m) === undefined ? 'none' : 'read'; } catch (e) { return e.message; }
      };
      // and of the Orientation: written elsewhere than at its tag, stored from a second function, its choice twice
      const TURN = 0x5030DF0E - 0x50000000, STORE = 0x502A871B - 0x50000000, turns = [read((m) => { m[TURN + 23] = 20; }), read((m) => { m.copyWithin(STORE + 0x100000, STORE, STORE + 11); }), read((m) => m.copyWithin(0x100, TURN, TURN + 34))];
      ok(/writes at \+20 and \+18, not the tag's \+18/.test(turns[0]) && /is stored from 2 functions/.test(turns[1]) && /2 choices of the Orientation/.test(turns[2]), `E144's changed Orientation refused: ${JSON.stringify(turns)}`);
      const got4 = [read((m) => { m[BULB + 3] = 0x0b; }), read((m) => m.copyWithin(0x100, BULB, BULB + 25)), read((m) => { m[LIMIT + 2] += 8; }), read((m) => m.fill(0xcb, ISO, ISO + 2)), read(() => {})];
      ok(got4[0] === 'none' && /2 bulb stores/.test(got4[1]) && /does not read Tv's limits/.test(got4[2]) && /0 stores of an Sv's ISO/.test(got4[3]) && got4[4] === 'read', `E144's changed Exif exposure refused: ${JSON.stringify(got4)}`);
    }
    if (code === 'E143' || PORTS[code]) ok(same(placed?.rec_image, REC_IMAGE_FOUND[code] ?? null), `${code}: rec_image ${hx(placed?.rec_image ?? placed)}, found ${hx(REC_IMAGE_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.play?.tasks, PLAY_FOUND[code]?.tasks) && same(placed?.play?.decode, PLAY_FOUND[code]?.decode) && placed.play.dht === PLAY_FOUND[code]?.dht, `${code}: play.tasks, play.decode and play.dht ${hx(placed?.play ? { tasks: placed.play.tasks, decode: placed.play.decode, dht: placed.play.dht } : placed)}, found ${hx(PLAY_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.play_effects, PLAY_EFFECTS_FOUND[code]), `${code}: play_effects ${hx(placed?.play_effects ?? 'none')}, found ${hx(PLAY_EFFECTS_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.event_ring, EVENT_RING_FOUND[code]), `${code}: event_ring ${hx(placed?.event_ring ?? 'none')}, found ${hx(EVENT_RING_FOUND[code] ?? 'none')}`);
    // eventRing takes no other size, and refuses a second init
    if (code === 'E145') {
      const at = EVENT_RING_FOUND.E145.init - 0x50000000, less = img.slice(), two = img.slice();
      less[at + 1] = 0x2B; two.copyWithin(0x100, at, at + 40);
      let why = 'read';
      try { eventRing(two); } catch (e) { why = e.message; }
      ok(eventRing(less) === undefined && /2 inits of the event ring/.test(why), `eventRing: another size not read, two inits refused: ${why}`);
    }
    // effectTasks refuses E144's image with EFFECT's init in another form
    if (code === 'E144') {
      const at = PLAY_EFFECTS_FOUND.E144.tasks[1][0] - 0x50000000, why = [[at + 1, 0xAD]].map(([o, v]) => { const m = img.slice(); m[o] = v; try { effectTasks(m); return 'read'; } catch (e) { return e.message; } });
      ok(img[at + 1] === 0xAC && /does not open with its queue's id word/.test(why[0]), `effectTasks: EFFECT's init without its queue refused: ${why}`);
    }
    // playDecode refuses a builder without the destination's offsets: E143's image with the y offset's store
    // `movhu d1,(18,a2)` (0x518b4697) made `movhu d1,(20,a2)`, a field no rule reads (docs/hle-gaps/4.1.md 4.1.49)
    if (code === 'E143') {
      const m = run.slice();
      m[0x518B4699 - 0x50000000] = 20;
      let why = 'read';
      try { playDecode(m, PLAY_ISSUE_E143); } catch (e) { why = /no u16 store of the destination's pitch, size and offsets at 18 after/.test(e.message) || e.message; }
      ok(run[0x518B4697 - 0x50000000] === 0xF8 && run[0x518B4699 - 0x50000000] === 18 && why === true, `playDecode: the builder without the y offset's store refused: ${why}`);
    }
    // and the older forms' refusals: E144's image with another work buffer store's register, with a format of the OM-1's
    // library beside its own, with three of the four last starts' names (PLAY_DECODE's log name loaded elsewhere), E118's
    // with one of its four, and a DHT whose first table counts 13 codes
    if (code === 'E144' || code === 'E118') {
      const refused = (f, edits, re) => { const m = img.slice(); for (const [at, v] of edits) m[at - 0x50000000] = v; try { f(m); return 'read'; } catch (e) { return re.test(e.message) || e.message; } };
      const dhtAt = PLAY_FOUND[code].dht - MODELS[code].image_base + 0x50000000;
      const got5 = [refused(playDht, [[dhtAt + 5, img[dhtAt + 5 - 0x50000000] + 1]], /0 DHT segments/), ...(code === 'E144' ? [
        refused((m) => playDecode(m, PLAY_FOUND.E144.decode.issue), [[0x514B4012, 0x61]], /0 stores of the work buffer/),
        refused((m) => playDecode(m, PLAY_FOUND.E144.decode.issue), [[0x514B405B, 0x02], [0x514B405C, 0x1C]], /the formats of two libraries/),
        refused(playTasks, [[0x5018FF32 + 4 * 27 + 1, 0xDD]], /no task start logged as PLAY_DECODE/)] : [refused(playTasks, [[0x50176E9A + 27 + 1, 0xDD]], /no task start logged as PLAY_LOAD/)])];
      ok(got5.every((x) => x === true), `${code}'s changed play module refused: ${JSON.stringify(got5)}`);
    }
    // recImage refuses a form it does not know rather than reading it: E143's image with REC_IMAGE's queue read made
    // `mov (Q),d2` (0x50541c4e: fc ae -> fc a2) and with the shared init's bind to entry 6 (0x5054dcca: mov 7,d0 -> 6)
    if (code === 'E143' && placed?.rec_file) {
      const refused = (at, v, re) => {
        const m = run.slice();
        m[at - 0x50000000] = v;
        try { recImage(m, KCB0_E143, placed.rec_file); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const open = refused(0x50541c4f, 0xa2, /does not open with its queue's read/), bind = refused(0x5054dccb, 6, /0 binds of REC_FILE's flag/);
      ok(open === true && bind === true, `recImage: the task's other open and the bind to another entry refused: ${open}, ${bind}`);
      // and S-JPEGENC's points: the create's handle kept through another register (0x50549b8d: mov d0,(36,a3) ->
      // (36,a2)) and the status test after the parameter set's call made `mov d0,d3` (0x50542c9e: 82 -> 83)
      const kept = refused(0x50549b8e, 0x12, /keeps the create's handle at 0x50549b8d in another form/), set = refused(0x50542c9e, 0x83, /0 times in the set's form/);
      ok(kept === true && set === true, `recImage: the create's handle kept in another form and another test after the set's call refused: ${kept}, ${set}`);
    }
    // recImageQueue: a task that opens in another form is not read (E144's receive `mov a2,a0` 0x503f8a0c made `mov
    // a3,a0`); a part of it in another form is refused: the reply's test of Free (0x503f5e0c: 290 -> 291), the bracket
    // test (0x503f2aa9: the A-B field read into d1) and the second ISO frame's Sv (0x503f35c7: its sub made another)
    if (code === 'E144' && placed?.rec_file) {
      const kcb = at(KCB0_E143), read = (change) => { const m = img.slice(); change(m); try { return recImageQueue(m, kcb, placed.rec_file) === undefined ? 'none' : 'read'; } catch (e) { return e.message; } };
      const set = (a, v) => (m) => { m[a - 0x50000000] = v; };
      const got = [read(() => {}), read(set(0x503F8A0C, 0x9C)), read(set(0x503F5E0E, 0x23)), read(set(0x503F2AAA, 0x67)), read(set(0x503F35C8, 0xE1))];
      ok(got[0] === 'read' && got[1] === 'none' && /tests Free \(sp \+ 290\) 0 times/.test(got[2]) && /has no bracket test/.test(got[3]) && /has no ISO bracket's step/.test(got[4]), `recImageQueue: E144's changed forms refused: ${JSON.stringify(got)}`);
    }
    // the inlined loops' forms: E145's opening (0x503cf35d: the packet from a2, which the loop does not set: not read)
    // and its ISO step's sub (0x503cc586), E129's Dst test (0x503a916f: cmp 1) and the exposed Sv's keep (0x503a6e03)
    if (['E145', 'E129'].includes(code) && placed?.rec_file) {
      const kcb = at(KCB0_E143), read = (a, v) => { const m = img.slice(); if (a) m[a - 0x50000000] = v; try { return recImageQueue(m, kcb, placed.rec_file) === undefined ? 'none' : 'read'; } catch (e) { return e.message; } };
      const got = code === 'E145' ? [read(), read(0x503CF35D, 0x98), read(0x503CC587, 0x05)] : [read(), read(0x503A9170, 0x01), read(0x503A6E03, 0x79)];
      const want = code === 'E145' ? /^none$/ : /ends 0 times in the tests of Free/;
      ok(got[0] === 'read' && want.test(got[1]) && /has no ISO bracket's step/.test(got[2]), `recImageQueue: ${code}'s changed forms refused: ${JSON.stringify(got)}`);
    }
    for (const [a, v, want] of REC_IMAGE_CHANGED[code] ?? []) {
      const m = img.slice();
      m[a - 0x50000000] = v;
      let got;
      try { got = recImageQueue(m, at(KCB0_E143), placed.rec_file) === undefined ? 'none' : 'read'; } catch (e) { got = e.message; }
      ok(img[a - 0x50000000] !== v && want.test(got), `recImageQueue: ${code} with 0x${a.toString(16)} made 0x${v.toString(16)}: ${got}`);
    }
    // TAKE's request protocol (take_requests, src/fw/facts.mjs takeRequests) where recFile reads: E143's equals the
    // values S-MODPOST's and S-TAKERDY's E143 lists use; E146's and E147's as found (docs/hle-gaps/4.1.md 4.1.13)
    if (code === 'E143' || PORTS[code]) ok(same(placed?.take_requests, TAKE_REQUESTS_FOUND[code]), `${code}: take_requests ${hx(placed?.take_requests ?? placed)}, found ${hx(TAKE_REQUESTS_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the event's `mov imm32,d1` made `mov imm32,d0`
    // (0x503c325b: fc cd -> fc cc) and with RdyTrig2Wait's row of command 11 or 18 made 13 (its command table's rows, D)
    if (code === 'E143' && placed?.take_requests) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o] = v;
        try { takeRequests(m, at, at(OLYQEWR_E143)); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const { base } = imageBase(run), u32r = (a) => (run[a - base] | run[a - base + 1] << 8 | run[a - base + 2] << 16 | run[a - base + 3] << 24) >>> 0;
      const state5 = 0x605BFBC8 + 20 * 5, rowOf = (c) => { for (let p = u32r(state5 + 12); ; p += 8) if ((run[p - base] | run[p - base + 1] << 8) === c) return p - base; };
      const event = refused(0x503c325b - 0x50000000, 0xcc, /TAKE_MAIN's event post at 0x503c3254 is not E143's form/);
      const row = refused(rowOf(11), 13, /TAKE_MAIN's RdyTrig2Wait takes the commands .* not 7, 11/), row18 = refused(rowOf(18), 13, /TAKE_MAIN's RdyTrig2Wait takes the commands .* not 7, 11, 18/);
      ok(event === true && row === true && row18 === true, `takeRequests: the event's load into another register and RdyTrig2Wait without command 11 or 18 refused: ${event}, ${row}, ${row18}`);
    }
    // TAKE's take-complete event (take_complete, src/fw/facts.mjs takeComplete) where recFile reads: E143's equals the
    // value S-TAKECMPL uses there; E146's and E147's as found (docs/hle-gaps/4.1.md 4.1.19)
    if (code === 'E143' || PORTS[code]) ok(same(placed?.take_complete, TAKE_COMPLETE_FOUND[code]), `${code}: take_complete ${hx(placed?.take_complete ?? placed)}, found ${hx(TAKE_COMPLETE_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the post's `mov imm32,d1` made `mov imm32,d0`
    // (0x503b41ea: fc cd -> fc cc) and with Standby's keep writing another word (0x503b7912: the store's low byte + 4)
    if (code === 'E143' && placed?.take_complete) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { takeComplete(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const post = refused(0x503b41ea, 0xcc, /StlEnd2's take-complete post at 0x503b41e1 is not E143's form/);
      const word = refused(0x503b7913, run[0x503b7913 - 0x50000000] + 4, /reads 0x62a4b5b4, Standby's keep 0x503b7901 writes 0x62a4b5b8/);
      ok(post === true && word === true, `takeComplete: the post's load into another register and the keep's other word refused: ${post}, ${word}`);
    }
    // TAKE_FOCUS's AF result and REC_IMAGE's take-free event (af_result, take_free) where recFile reads: E143's
    // equal S-AFRESULT's and S-TAKEFREE's values there; E146's and E147's as found (docs/hle-gaps/4.1.md 4.1.21)
    if (code === 'E143' || PORTS[code]) ok(same(placed?.af_result, AF_RESULT_FOUND[code]), `${code}: af_result ${hx(placed?.af_result ?? placed)}, found ${hx(AF_RESULT_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.take_free, TAKE_FREE_FOUND[code]), `${code}: take_free ${hx(placed?.take_free ?? placed)}, found ${hx(TAKE_FREE_FOUND[code] ?? 'none')}`);
    if (PORTS[code]) ok(same(placed?.view_bank, VIEW_BANK_FOUND[code]) && same(placed?.serv_main, SERV_MAIN_FOUND[code]), `${code}: view_bank ${hx(placed?.view_bank ?? 'none')}, serv_main ${hx(placed?.serv_main ?? 'none')}, found ${hx(VIEW_BANK_FOUND[code] ?? 'none')}, ${hx(SERV_MAIN_FOUND[code] ?? 'none')}`);
    const held = Object.hasOwn(PLAY_SPANS_FOUND, code);
    if (PORTS[code]) ok(same(placed?.play_spans, PLAY_SPANS_FOUND[code]) && (!held || same(placed?.edit_pool, EDIT_POOL_FOUND[code])) && same(placed?.play_rows, PLAY_ROWS_FOUND[code]),
      `${code}: play_spans ${hx(placed?.play_spans ?? 'none')}, edit_pool ${hx(placed?.edit_pool ?? 'none')}, play_rows ${hx(placed?.play_rows ?? 'none')}, found ${hx(PLAY_SPANS_FOUND[code] ?? 'none')}, ${hx(EDIT_POOL_FOUND[code] ?? 'none')}, ${hx(PLAY_ROWS_FOUND[code] ?? 'none')}`);
    if (PORTS[code]) ok(same(placed?.play_edits, PLAY_EDITS_FOUND[code]), `${code}: play_edits ${hx(placed?.play_edits ?? 'none')}, found ${hx(PLAY_EDITS_FOUND[code] ?? 'none')}`);
    // (E137's image with its bank 0x51's number changed, 0x503d602b + 20: its bank 0x54 holds no picture, so none is found)
    if (code === 'E137' && placed) { const m = run.slice(); m[0x3d602b + 20] = 0x50; ok(playEdits(run)?.length === 1 && playEdits(m) === undefined, 'playEdits: without its bank 0x51 E137 has none'); }
    if (code === 'E143' || PORTS[code]) ok(same(placed?.rec_request, REC_REQUEST_FOUND[code]), `${code}: rec_request ${hx(placed?.rec_request ?? placed)}, found ${hx(REC_REQUEST_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) ok(same(placed?.half_af, HALF_AF_FOUND[code]), `${code}: half_af ${hx(placed?.half_af ?? placed)}, found ${hx(HALF_AF_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the test's S-AF compare made `cmp 2,d1` (0x50ccef6e:
    // a5 01 -> a5 02) and with the star-mode test's setting read going elsewhere (0x50bcacd1: the call's low byte + 1)
    if (code === 'E143' && placed?.half_af) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { halfAf(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const cmp = refused(0x50ccef6e, 0x02, /the focus-mode test at 0x50ccef3c is not E143's form/);
      const call = refused(0x50bcacd1, (run[0x50bcacd1 - 0x50000000] + 1) & 0xff, /the call at 0x50bcacd0 is not to the setting getter/);
      ok(cmp === true && call === true, `halfAf: the S-AF compare's other value and the star-mode test's call elsewhere refused: ${cmp}, ${call}`);
    }
    // and the lock mode's form: E134's image with the test's `cmp 4` made `cmp 6` (0x509fa952), which leaves no test, so
    // E143's form is asked; with the method's mode 3 made 4 (0x509fa7e3); with the test's vtable word 4516 made 4520
    // (0x509fa947); and E139's with its half release read sent elsewhere (0x509e1376)
    if ((code === 'E134' || code === 'E139') && placed?.half_af) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { halfAf(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const got = code === 'E134' ? [refused(0x509fa952, 6, /^halfAf: .*is not (placed|E143's form)|no call of a setting getter/), refused(0x509fa7e3, 4, /0 methods of the AF lock mode for the test at 0x509fa945/),
        refused(0x509fa947, 0xa8, /is not the word 4520 of the tables the code loads/)]
        : [refused(0x509e1376, (run[0x509e1376 - 0x50000000] + 1) & 0xff, /the call at 0x509e1375 is not to the property getter/)];
      ok(got.every((v) => v === true), `${code}: halfAf's lock mode with a changed test, method, table word or call refused: ${got}`);
    }
    // and refuse a form they do not know: E143's image with the in-focus publish's `clr d1` made `clr d0` (0x509ade28:
    // 04 -> 00), and with REC_MAIN's store of the packet's +220 taking another offset (0x50539d1c: dc -> de)
    if (code === 'E143' && placed?.af_result && placed?.take_free) {
      const refused = (fn, o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { fn(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const af = refused(afResult, 0x509ade28, 0x00, /the in-focus publish at 0x509ade22 is not E143's/);
      const free = refused(takeFree, 0x50539d1c, 0xde, /0 stores of the packet's \+220 after REC_MAIN's parameter copy/);
      ok(af === true && free === true, `afResult / takeFree: the publish's other clear and REC_MAIN's store elsewhere refused: ${af}, ${free}`);
      // and recRequest with REC_MAIN's receive asking for 20 bytes (0x50539bb3: 10 -> 14)
      const req = refused(recRequest, 0x50539bb3, 0x14, /REC_MAIN's function at 0x50539b9c does not open with E143's receive/);
      ok(req === true, `recRequest: a receive of another size refused: ${req}`);
    }
    // TAKE_FOCUS's wait for the subject's AF at AF-ON in the movie mode (objectAfWait), on two bodies alone
    { const got = objectAfWait(run), want = OBJECT_AF_WAIT_FOUND[code] ?? null; ok(same(got, want), `${code}: objectAfWait ${hx(got ?? 'none')}, found ${hx(want ?? 'none')}`); }
    // TAKE_FUNC's wait for a frame in the movie mode (movie_zoom), and a wait on another byte than it sets refused
    if (code === 'E143' || PORTS[code]) ok(same(placed?.movie_zoom, MOVIE_ZOOM_FOUND[code]), `${code}: movie_zoom ${hx(placed?.movie_zoom ?? placed)}, found ${hx(MOVIE_ZOOM_FOUND[code] ?? 'none')}`);
    if (code === 'E143') {
      const m = run.slice();
      m[0x3a7c4f] ^= 1;                                                          // movbu (0x62a484a4),d0 -> (0x62a484a5)
      let why = 'read';
      try { movieZoom(m); } catch (e) { why = e.message; }
      ok(/sets 0x62a484a4 and reads 0x62a484a5/.test(why), `movieZoom: a wait on another byte: ${why}`);
    }
    // the movie module's copy (movie_frames, src/fw/facts.mjs movieFrames) where recFile reads: E143's equals the
    // values S-MOVFRAMES uses there; E146's and E147's as found (docs/hle-gaps/4.3.md 4.3.53)
    if (code === 'E143' || PORTS[code]) ok(same(placed?.movie_frames, MOVIE_FRAMES_FOUND[code]), `${code}: movie_frames ${hx(placed?.movie_frames ?? placed)}, found ${hx(MOVIE_FRAMES_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the set-up's store of the request's +28 reading +24
    // (0x5045c467: 1c -> 18) and with api_movie's start posting another function (0x503f1aa4: mov 25,d0 -> 26); E147's
    // with its kind function answering 101 where the +14 getter answers 0 (0x5045107e: mov 100,a3 -> 101), with its rows 14
    // bytes apart (0x50451153: udf00 12 -> 14) and with the count's increment testing the kind 99 (0x5044ff8c)
    if ((code === 'E143' || code === 'E147') && placed?.movie_frames) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { movieFrames(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const got = code === 'E143'
        ? [refused(0x5045c467, 0x18, /0 stores of the request's \+28 .* in the set-up at 0x5045c3fd/), refused(0x503f1aa4, 0x1a, /api_movie's start before 0x503f1ab8 is not E143's post of TAKE_FUNC 30/)]
        : [refused(0x5045107e, 0x65, /the request's kind 0x50451069 is neither a getter nor 100 where 0x50451166 answers 0/),
          refused(0x50451153, 0x0e, /the kind function's answer at 0x50451150 is not a halfword of 12-byte rows/), refused(0x5044ff8c, 0x63, /the count's increment at 0x5044ff78 does not give 1 for every kind but 100/)];
      ok(got.every((r) => r === true), `movieFrames (${code}): ${code === 'E143' ? 'the set-up\'s +28 read elsewhere and the start\'s other post' : 'the kind function\'s other answer, its rows and the increment\'s kind'} refused: ${got.join(', ')}`);
    }
    // MDET_DL and the subject frames (subject, mdet; src/fw/facts.mjs mdetFacts) on the same bodies
    if (code === 'E143' && placed?.mdet) {
      const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
      const { face_mode, ...subject } = MODELS.E143.subject;
      ok(same(sorted(placed.subject), sorted(subject)) && same(sorted(placed.mdet), sorted(MODELS.E143.mdet)), `E143: mdetFacts gives the MODELS entry back: ${hx(placed.subject)} ${hx(placed.mdet)}`);
      // and refuses a form it does not know: the setting's read into another register's test, the poster's caller of
      // kind 1 handing it another kind, and the offer's record copied without its loop
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { mdetFacts(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const setting = refused(MDET_E143.setting, 0x2d, /TAKE's read of the setting at .* is not E143's form/), post = refused(MDET_E143.post_fn, 0xfd, /the poster's post at .* is not E143's form/);
      const loop = bytesFrom(run, MDET_E143.api.offer - 0x50000000, 0x85, null, 0xdb);
      const copy = refused(0x50000000 + loop, 0x84, /no copy of the offer's record/);
      ok(setting === true && post === true && copy === true, `mdetFacts: the setting's other read, another post and the record's other copy refused: ${setting}, ${post}, ${copy}`);
      // a task's mask is its own code's (MDET_E_SEND_CPU3's `mov 0xfe77003e,d1` at 0x50801005: another one, and one
      // into d0)
      const other = run.slice();
      other[0x801007] = 0x3c;
      const bit = mdetFacts(other, at).mdet.tasks[2].bit, none = refused(0x50801006, 0xcc, /no mask before MDET_E_SEND_CPU3's wait/);
      ok(bit === 0xFE77003C && none === true, `mdetFacts: the mask read where the task loads it, refused where it loads none: ${hx(bit)}, ${none}`);
    } else if (PORTS[code]) {
      ok(MDET_FOUND[code] ? placed?.mdet && placed.subject && same(MDET_PARTS(placed.subject, placed.mdet), MDET_FOUND[code]) : !placed?.mdet && !placed?.subject,
        `${code}: subject and mdet ${placed?.mdet ? hx(MDET_PARTS(placed.subject, placed.mdet)) : 'none'}, found ${hx(MDET_FOUND[code] ?? 'none')}`);
    }
    // E147's packer with +108's compare another value (0x503ae436: cmp 1,d1 -> cmp 2,d1)
    if (code === 'E147' && placed?.mdet) {
      const m = run.slice();
      m[0x3ae437] = 2;
      let got = 'read';
      try { mdetFacts(m, at); } catch (e) { got = /the packer's end at 0x503ae426 is not E143's form/.test(e.message) || e.message; }
      ok(got === true, `mdetFacts (E147): the record's packer with another compare refused: ${got}`);
    }
    // the movie's time left counted down (movie_left, src/fw/facts.mjs movieLeft) on the same bodies, none on the others
    if (code === 'E143' || PORTS[code]) ok(same(placed?.movie_left, MOVIE_LEFT_FOUND[code]), `${code}: movie_left ${hx(placed?.movie_left ?? placed)}, found ${hx(MOVIE_LEFT_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the callback testing the mode 2 (0x50431c0e: cmp 3,d0),
    // with its address stored 4 bytes on (0x504319aa), with the remain query handing on the copy's +710 (0x5042db24) and
    // with a recording start setting 1 (0x504651ac: mov 3,d0), and with the movie file's step testing the recorded rate 1
    // (0x5045a81b: cmp 0,d0; beq)
    if (code === 'E143' && placed?.movie_left) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { movieLeft(m, at, placed.movie_frames); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const got = [refused(0x50431c0f, 2, /callback at 0x50431c01 does not take 1 off two words/), refused(0x504319ac, 0xfc, /no user of the audio record hands on 0xa32e22c4/),
        refused(0x5042db26, 0xc6, /is handed the copy's \+710, the set-up stores the recording byte at \+711/), refused(0x504651ad, 1, /setter 0x5044be0f is called with (3,1|1,3), want one/),
        refused(0x5045a81c, 1, /movie file's step before 0x5045a933 does not test the mode 3 and the recorded rate/)];
      ok(got.every((r) => r === true), `movieLeft: the callback's other mode, its slot elsewhere, the copy's other byte, a second recording value and the file step's other rate refused: ${got.join(', ')}`);
    }
    // the recording's time code (movie_timecode, src/fw/facts.mjs movieTimecode) on the same bodies, none on the others
    if (code === 'E143' || PORTS[code]) ok(same(placed?.movie_timecode, MOVIE_TIMECODE_FOUND[code]), `${code}: movie_timecode ${hx(placed?.movie_timecode ?? placed)}, found ${hx(MOVIE_TIMECODE_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the start's test of the recorded rate 1 (0x5044efb8: cmp
    // 0,d2), with the end run in Free Run (0x5044f048: cmp 1,d0), with the file's frame counting the odd frames' halves
    // by another bit (0x50449cfe: btst 1,d0), and E147's with its end called up to the rate 61 (0x5043891b: cmp 60,d1)
    if ((code === 'E143' || code === 'E147') && placed?.movie_timecode) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { movieTimecode(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const got = code === 'E143' ? [refused(0x5044efb9, 1, /the time code's start at 0x5044efa6 does not test the recorded rate/), refused(0x5044f049, 2, /the time code's end at 0x5044f02b does not test the count up for Rec Run/),
        refused(0x50449d00, 2, /0 counts of a frame, halved at 50 and 60/)] : [refused(0x5043891c, 61, /up to the recorded rate 61, its start counts up to 60/)];
      ok(got.every((r) => r === true), `movieTimecode (${code}): ${code === 'E143' ? 'the start\'s other rate, the end\'s other mode and the count\'s other halving' : 'the end\'s other rate'} refused: ${got.join(', ')}`);
    }
    // the movie recorder's file (movie_file, src/fw/facts.mjs movieFile) on the same bodies, none on the others
    if (code === 'E143' || PORTS[code]) ok(same(placed?.movie_file, MOVIE_FILE_FOUND[code]), `${code}: movie_file ${hx(placed?.movie_file ?? placed)}, found ${hx(MOVIE_FILE_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the start clearing another byte (0x5052d06f), the ladder
    // testing another rate (0x5052d495: cmp 50,d0), the register's code another (0x5052d5f5: mov 51,d1), the removal's
    // op 7 (0x5052d642: mov 8,d0) and the time code's frame elsewhere (0x5044f299)
    if (code === 'E143' && placed?.movie_file) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { movieFile(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const got = [refused(0x5052d071, 0x01, /start at 0x5052d06f stores 0xa32fc101/), refused(0x5052d496, 51, /least frames at 0x5052d47a is not E143's form/), refused(0x5052d5f6, 52, /registers 0 files and fills 1 fnodes/),
        refused(0x5052d643, 7, /removal at 0x5052d634 is not E143's form/), refused(0x5044f29b, 0xc8, /reads 0xa32ec7c0 and 0xa32ec7c8/)];
      ok(got.every((r) => r === true), `movieFile: the start's other byte, another rate, another code, another op and the time code's frame elsewhere refused: ${got.join(', ')}`);
    }
    // TAKE's exposure for a still's record (take_exposure, src/fw/facts.mjs takeExposure) where recFile reads: E143's
    // equals the values S-EXIFPRM uses there; E146's and E147's as found (docs/hle-gaps/4.3a.md 4.3.13)
    if (code === 'E143' || PORTS[code]) ok(same(placed?.take_exposure, TAKE_EXPOSURE_FOUND[code]), `${code}: take_exposure ${hx(placed?.take_exposure ?? placed)}, found ${hx(TAKE_EXPOSURE_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the fill's shutter read made another setting
    // (0x503bf6bf: 41002 -> 41003), with takepic's copy storing Tv through a3 (0x503bcdb7: movhu d0,(a0) -> (a3)) and
    // with the shot-record fill's range copied through a2 (0x503bbf75: mov (4,sp),a0 -> a2)
    if (code === 'E143' && placed?.take_exposure) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { takeExposure(m, at); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const tv = refused(0x503bf6bf, 0x2b, /reads the shutter's setting 41002 0 times/);
      const copy = refused(0x503bcdb7, 0x73, /takepic's copy at 0x503bcdac is not E143's form/);
      const range = refused(0x503bbf75, 0x5e, /no shutter range copy/);
      ok(tv === true && copy === true && range === true, `takeExposure: the fill without the shutter's read, takepic's copy through another register and the range copied through another register refused: ${tv}, ${copy}, ${range}`);
    }
    // TAKE's shot for a still (take_shot, src/fw/facts.mjs takeShot) where recFile reads: E143's equals the values
    // H-SHOTALLOC uses there; E146's and E147's as found (docs/hle-gaps/4.3a.md 4.3.13)
    if (code === 'E143' || PORTS[code]) ok(same(placed?.take_shot, TAKE_SHOT_FOUND[code]), `${code}: take_shot ${hx(placed?.take_shot ?? placed)}, found ${hx(TAKE_SHOT_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the allocation's kind for the setting's value made 2
    // (0x5040f47d: mov 1,d0 -> mov 2,d0), with the lookup testing the entry's bit 2 (0x503afc54: btst 4,d1 -> btst
    // 2,d1) and with the free handing on d3 (0x5040f57c: mov d2,d0 -> mov d3,d0)
    if (code === 'E143' && placed?.take_shot) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { takeShot(m); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const kind = refused(0x5040f47e, 0x02, /selects no kind by a setting/), look = refused(0x503afc56, 0x02, /no lookup of a shot's record by the entry's bit 4/);
      const free = refused(0x5040f57c, 0x8c, /hands its id to no free/);
      ok(kind === true && look === true && free === true, `takeShot: another kind for the setting's value, a lookup by another bit and the free handing on another register refused: ${kind}, ${look}, ${free}`);
    }
    // TAKE's own fills (take_fills, src/fw/facts.mjs takeFills) where recFile reads: E143's equals the values
    // H-TAKEFILLS uses there; E146's and E147's as found (docs/hle-gaps/4.3a.md 4.3.13)
    if (code === 'E143' || PORTS[code]) ok(same(placed?.take_fills, TAKE_FILLS_FOUND[code]), `${code}: take_fills ${hx(placed?.take_fills ?? placed)}, found ${hx(TAKE_FILLS_FOUND[code] ?? 'none')}`);
    // and refuses a form it does not know: E143's image with the frame count's step made a decrement (0x503b23e9:
    // inc d1 -> inc d0), with Standby's entry taking its block by d0 (0x503b09e2: mov d1,a1 -> mov d0,a1) and with
    // the ring's free storing its index elsewhere (0x503baf2c: the index word's low byte 0x50 -> 0x51)
    if (code === 'E143' && placed?.take_fills) {
      const refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { takeFills(m, at, placed.rec_file.exif); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const count = refused(0x503b23e9, 0x40, /no step of the frame count after the key's call/);
      const standby = refused(0x503b09e3, 0xe4, /Standby's entry 0x503b09dd does not take \{packet, record\} by d1/);
      const free = refused(0x503baf2c, 0x51, /no free of the ring's slots/);
      ok(count === true && standby === true && free === true, `takeFills: the frame count not stepped, Standby's block by another register and the ring's free on another index refused: ${count}, ${standby}, ${free}`);
      // takepic's AF maker-note fill called elsewhere (0x503bceee: its call's low byte 0x02 -> 0x03), the lens fill
      // reading another setting first (0x503bd155: 22257 -> 22256) and the third fill calling past the EXIF set
      // (0x503bd48f: 0x9f -> 0xa0)
      const af = refused(0x503bceef, 0x03, /does not call the AF maker-note fill 0x509b08f0 once/);
      const lens = refused(0x503bd155, 0xf0, /does not read the settings 22257, 22289, 22305 in order/);
      const third = refused(0x503bd48f, 0xa0, /does not call the EXIF set 0x5042992d once/);
      ok(af === true && lens === true && third === true, `takeFills: takepic not calling the AF fill, the lens fill on another setting and the third fill past the EXIF set refused: ${af}, ${lens}, ${third}`);
      // the strobe request opening with the packet in d2 (0x503b8127: mov a1,d3 -> mov a1,d2), the decision's status
      // kept as a byte (0x503b8140: movhu d0,(d16,a2) 0x72 -> 0x52, movbu) and the property table's fill on 123
      // rows (0x501c20c8: cmp 122,d2 -> cmp 123,d2)
      const req = refused(0x503b8127, 0xd6, /does not open with its exposure request's setup/);
      const kept = refused(0x503b8140, 0x52, /does not build, decide and keep the status/);
      const props = refused(0x501c20c8, 0x7b, /no fill of the strobe module's property table 0x60350410 \(122 rows\)/);
      ok(req === true && kept === true && props === true, `takeFills: the strobe request on another register, its status kept as a byte and the property fill on another count refused: ${req}, ${kept}, ${props}`);
    }
    // recFileInline too: E130's image with the loop's state log before the reply made 63 (0x503d94ab: mov 62,d0)
    // and with the record step's status kept in d3 (0x503d9429: mov d0,d2 -> mov d0,d3)
    if (code === 'E130' && placed?.rec_file) {
      const refused = (addr, v, re) => {
        const m = run.slice();
        m[addr - 0x50000000] = v;
        try { recFileInline(m, at(KCB0_E143)); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const end = refused(0x503d94ac, 0x3f, /0 ends of REC_FILE's loop/), step = refused(0x503d9429, 0x83, /has no record step/);
      ok(end === true && step === true, `recFileInline: the loop's other end and a status kept elsewhere refused: ${end}, ${step}`);
    }
    // recFileQueue's inlined loop and recFileInline's destination record refuse a form they do not know: E145's image
    // with the record step's status kept in d3 (0x503cf432: mov d0,d2 -> mov d0,d3), E132's with the record step
    // testing RecordDevice's bit 1 before its call of rec_make_file (0x503ad01d: cmp 1,d0 -> cmp 2,d0)
    if ((code === 'E145' || code === 'E132') && placed?.rec_file) {
      const [rule, addr, v, re] = code === 'E145' ? [recFileQueue, 0x503cf432, 0x83, /not its loop's opening/] : [recFileInline, 0x503ad01d, 0x02, /neither rec_make_file/];
      const m = run.slice();
      m[addr - 0x50000000] = v;
      let got;
      try { rule(m, at(KCB0_E143)); got = 'read'; } catch (e) { got = re.test(e.message) || e.message; }
      ok(got === true, `${rule.name}: ${code}'s ${code === 'E145' ? 'record step\'s status kept elsewhere' : 'destination record\'s other bit'} refused: ${got}`);
    }
    // recFileFrame refuses a form it does not know rather than reading it: E122's image with REC_FILE's NoRecord test
    // made `cmp 2,d0` (0x5050ff2f: a0 01 -> a0 02: no task of REC's loop left), with the chain write's code 0x55
    // (0x505165a3: 80 54 -> 80 55) and with the registration's code 0x34 (0x505167ff: 85 33 -> 85 34)
    if (code === 'E122' && placed?.rec_file) {
      const kcb = at(KCB0_E143), refused = (o, v, re) => {
        const m = run.slice();
        m[o - 0x50000000] = v;
        try { recFileFrame(m, kcb); return 'read'; } catch (e) { return re.test(e.message) || e.message; }
      };
      const task = refused(0x5050ff30, 0x02, /0 static tasks of REC's loop/), write = refused(0x505165a4, 0x55, /does not send code 0x54/), reg = refused(0x50516800, 0x34, /0 of the file context's steps send code 0x33/);
      ok(task === true && write === true && reg === true, `recFileFrame: another NoRecord test, chain write code and registration code refused: ${task}, ${write}, ${reg}`);
    }
    const ld = placed?.lens_driver;
    if (ld && PORTS[code]) {
      const a = (v) => (PORTS[code][v] === undefined ? v : PORTS[code][v]), e = LENS_DRIVER_E143;
      const got = [e.flags.valid, e.flags.attach, e.flags.ready, e.exec_queue].map(a), want = [ld.flags.valid, ld.flags.attach, ld.flags.ready, ld.exec_queue];
      ok(same(got, want), `${code}: A() of the lens flags and LENS_EXEC's queue word ${hx(got)}, the rule's ${hx(want)}`);
    }
    ok(same(got.strobe_charge, STROBE_CHARGE_FOUND[code]), `${code}: strobe_charge ${hx(got.strobe_charge ?? got)}, found ${hx(STROBE_CHARGE_FOUND[code] ?? 'none')}`);
    // strobeCharge refuses a form it does not know: E140's image with the init's queue attribute changed (mov 16,d1 ->
    // mov 17,d1), with the boot's `exth d0` before OlyTaSt changed, and with the fill's calls taken away
    if (code === 'E140') {
      const refused = (o, v, re) => {
        const m = img.slice();
        v.forEach((b, k) => { m[o + k] = b; });
        try { return JSON.stringify(strobeCharge(m)); } catch (e) { return re.test(e.message) || e.message; }
      };
      const { init, props } = STROBE_CHARGE_FOUND.E140;
      const fill = props.fill - 0x50000000, calls = [];     // the boot init's calls, just after the fill
      for (let o = fill; o < fill + 0x400; o++) if (callAt(img, o)?.to === fill) calls.push(o);
      const got3 = [refused(init - 0x50000000 + 27, [0x11], /1 starts and 0 inits/), refused(0x170D5F, [0x19], /0 starts and 1 inits/), refused(calls[0], [...img.slice(calls[0], calls.at(-1) + 7)].map((b, k) => (calls.includes(calls[0] + k) ? 0xCB : b)), /called by nothing/)];
      ok(calls.length === 2 && got3.every((r) => r === true), `strobeCharge: E140's changed forms refused: ${JSON.stringify(got3)}`);
    }
    if (MODE_DIAL_FOUND[code]) ok(same(got.mode_dial, MODE_DIAL_FOUND[code]), `${code}: mode_dial ${hx(got.mode_dial ?? got)}, found ${hx(MODE_DIAL_FOUND[code])}`);
    if (code === 'E118') {                         // control: the table's own function with another return, no reader
      const cut = new Uint8Array(img), dial = () => { try { return modeDial(cut); } catch (e) { return e.message; } };
      cut[0x16A09A] = 0xdf;
      ok(img[0x16A09A] === 0xde && same(dial(), { table: null, names: [] }), `E118 control: the dial table's function changed: ${JSON.stringify(dial())}`);
    }
    ok(typeof got.prop_store?.init === 'number' && (!PROP_STORE_FOUND[code] || same(got.prop_store, PROP_STORE_FOUND[code])), `${code}: prop_store ${hx(got.prop_store ?? got)}, found ${hx(PROP_STORE_FOUND[code] ?? 'one')}`);
    ok(typeof got.pic_sizes === 'number' && got.pic_sizes === (PIC_SIZES_FOUND[code] ?? got.pic_sizes) && (code === 'E143' || FACTS[code].pic_sizes === got.pic_sizes), `${code}: pic_sizes ${hx(got.pic_sizes)}, found ${hx(PIC_SIZES_FOUND[code] ?? 'one')}, the ports' ${hx(FACTS[code]?.pic_sizes)}`);
    ok(got.shoot_hist?.event > 0 && (!SHOOT_HIST_FOUND[code] || same(got.shoot_hist, SHOOT_HIST_FOUND[code])), `${code}: shoot_hist ${JSON.stringify(got.shoot_hist)}, found ${JSON.stringify(SHOOT_HIST_FOUND[code] ?? 'one')}`);
    // the constructor tables as found, and where the port places E143's three the lab runs (the memory managers' and
    // modules 6 and 7), the rule's first three; every table ended by 0xFFFFFFFF after its count
    if (CTORS_FOUND[code]) ok(same(got.ctors, CTORS_FOUND[code]), `${code}: ctors ${hx(got.ctors ?? got)}, found ${hx(CTORS_FOUND[code])}`);
    const tables = [0x60714E78, 0x60EF9AD0, 0x615C71D4].map((v) => (code === 'E143' ? v : PORTS[code]?.[v]));
    if (code === 'E143' || (PORTS[code] && got.ctors?.length === 4 && !['E118', 'E122'].includes(code))) ok(same(tables, got.ctors?.slice(0, 3).map(([t]) => t)), `${code}: A() of the constructor tables ${hx(tables)}, the rule's ${hx(got.ctors ?? got)}`);
    for (const [t, n] of got.ctors ?? []) ok(u32(run, t - m.image_base + 4 * n) === 0xFFFFFFFF, `${code}: the constructor table ${hx(t)} is not ended after its ${n} pointers`);
    if (CBS_FOUND[code]) ok(same(got.cbs, CBS_FOUND[code]), `${code}: cbs ${hx(got.cbs ?? got)}, found ${hx(CBS_FOUND[code])}`);
    { const rh = recHeader(img); ok(same(rh, REC_HEADER_FOUND[code]), `${code}: recHeader ${hx(rh ?? 'none')}, found ${hx(REC_HEADER_FOUND[code] ?? 'none')}`); }
    // the RAW edit's Mode in the request to REC; on E118 the controls: its command made another, and a second request
    {
      const re = (b) => { try { return rawEditMode(b); } catch (e) { return e.message; } }, want = ['E118', 'E120', 'E122'].includes(code) ? 40 : ['E129', 'E130', 'E132', 'E133'].includes(code) ? 48 : 72;
      ok(re(img) === want, `${code}: rawEditMode ${re(img)}, found ${want}`);
      if (code === 'E118') {
        const other = (change) => { const x = img.slice(); change(x); return re(x); };
        const none = other((x) => { x[0xb1c571] = 17; }), twice = other((x) => x.copyWithin(0x100, 0xb1c555, 0xb1c573));
        ok(img[0xb1c571] === 16 && /^rawEditMode: 0 requests/.test(none) && /^rawEditMode: 2 requests/.test(twice), `E118 controls: ${none}; ${twice}`);
      }
    }
    if (SYNC_FOUND[code]) ok(same(got.display?.sync, SYNC_FOUND[code]), `${code}: display.sync ${hx(got.display ?? got)}, found ${hx(SYNC_FOUND[code])}`);
    // the background draw's answer; on E118 the controls: its `cmp 1,d0` (0x50818852) made another, the view's first
    // clear (0x50779794) made nops, and a second copy of the view's call
    {
      const bg = (b) => { try { return backgroundSync(b, displaySync(run).sync_set); } catch (e) { return e.message; } }, g = bg(run), [id, ...words] = GROUND_FOUND[code];
      ok(g?.request === id && g.args === 32 && g.sync_at === 52 && same(g.panels, [0, 1]) && g.words[1] === g.words[0] + 4 && (!words.length || same(g.words, words)), `${code}: backgroundSync ${hx(g)}, found ${hx(GROUND_FOUND[code])}`);
      if (code === 'E118') {
        const other = (change) => { const x = run.slice(); change(x); return bg(x); };
        const [cmp, clear, twice] = [other((x) => { x[0x818853] = 2; }), other((x) => x.fill(0xcb, 0x779794, 0x77979B)), other((x) => x.copyWithin(0x100, 0x818840, 0x818870))];
        ok(run[0x818853] === 1 && cmp === null && /want the TFT's and the EVF's clear/.test(clear) && /2 views of a drawn background/.test(twice), `E118 controls: ${hx(cmp)}; ${clear}; ${twice}`);
      }
    }
    ok(got.board?.vsc?.levels === LEVELS_FOUND[code], `${code}: board.vsc ${hx(got.board?.vsc ?? got)}, found ${LEVELS_FOUND[code] === undefined ? 'none (not kind 3)' : `levels ${LEVELS_FOUND[code]}`}`);
    ok(got.touch_panel?.driver === !NO_TOUCH_DRIVER.includes(code), `${code}: touch_panel ${hx(got.touch_panel ?? got)}, found ${NO_TOUCH_DRIVER.includes(code) ? 'no driver' : 'a driver'}`);
    ok(got.lens?.mount === !NO_LENS_MOUNT.includes(code), `${code}: lens ${hx(got.lens ?? got)}, found ${NO_LENS_MOUNT.includes(code) ? 'no mount' : 'a mount'}`);
    const lp = LENS_PARTS_FOUND[code], ap = AE_PLAN_FOUND[code];
    if (lp) ok(same({ flags: got.lens?.flags, aperture: got.lens?.aperture, focus: got.lens?.focus }, lp), `${code}: lens ${hx(got.lens ?? got)}, found ${hx(lp)}`);
    if (ap) ok(same(got.ae_plan, ap), `${code}: ae_plan ${hx(got.ae_plan ?? got)}, found ${hx(ap)}`);
    ok(same(got.ae_result, AE_RESULT_FOUND[code]), `${code}: ae_result ${hx(got.ae_result ?? got)}, found ${hx(AE_RESULT_FOUND[code])}`);
    ok(same(got.ae_meter, AE_METER_FOUND[code]), `${code}: ae_meter ${hx(got.ae_meter ?? 'none')}, found ${hx(AE_METER_FOUND[code] ?? 'none')}`);
    ok(same(got.ae_loop, AE_LOOP_FOUND[code]), `${code}: ae_loop ${hx(got.ae_loop ?? 'none')}, found ${hx(AE_LOOP_FOUND[code] ?? 'none')}`);
    ok(same(got.ae_smooth, AE_SMOOTH_FOUND[code]), `${code}: ae_smooth ${hx(got.ae_smooth ?? 'none')}, found ${hx(AE_SMOOTH_FOUND[code] ?? 'none')}`);
    if (AE_SMOOTH_FOUND[code]) {
      const { filter } = AE_SMOOTH_FOUND[code], n = smoothMetering(img, filter), m = img.slice(0, filter - 0x50000000 + 0x200);
      m.fill(0xcb, filter - 0x50000000 + 0x70, filter - 0x50000000 + 0x90);
      let e = null; try { smoothMetering(m, filter); } catch (x) { e = x; }
      ok(n === (code === 'E143' ? 8 : 12) && /keeps no kind/.test(e?.message ?? ''), `${code}: the filter takes the metering's kind at ${n} of its caller's stack; without the store: ${e?.message ?? 'taken'}`);
    }
    // (each part of it changed or doubled: the filter's loads, its head, reset, the record's test, the mode's, the filler, its phase, the setter)
    if (code === 'E143') {
      const tried = [[0x5058A8B4, /^undefined$/], [0x5058A892, /^undefined$/], [0x5058A8E9, /its reset/], [0x5058A925, /record's test/], [0x5058ED82, /exposure mode/], [0x50596D1D, /context's filler/],
        [0x50596D27, /phase aeLoop reads/], [0x5058A867, /state's setter/], [0x50588914, /context's size/]].map(([at, re]) => {
        const m = img.slice();
        m[at - 0x50000000] ^= 0x01;
        try { const r = aeSmooth(m); return re.test(String(r)) || JSON.stringify(r); } catch (e) { return re.test(e.message) || e.message; }
      });
      const two = img.slice(); two.copyWithin(0x1000, 0x58A8AE, 0x58A8C6);
      let e = null; try { aeSmooth(two); } catch (x) { e = x; }
      ok(tried.every((x) => x === true) && /2 loads of the filter's state/.test(e?.message ?? ''), `E143's changed filter refused: ${JSON.stringify(tried)}, two of its loads: ${e?.message ?? 'taken'}`);
    }
    ok(same(got.ae_meter_old, AE_METER_OLD_FOUND[code]), `${code}: ae_meter_old ${hx(got.ae_meter_old ?? 'none')}, found ${hx(AE_METER_OLD_FOUND[code] ?? 'none')}`);
    // and so is E144's: the filler's kind 1, an exposure loaded from elsewhere, std's place, the copy of the kept state,
    // a mode's test, a lower limit of its own, the target's factor, the readers of the metering mode and the spot's kind,
    // the user's place, the placer's call, a read-out's size; with the job's test of its kind changed there is none
    if (code === 'E144') {
      const tried = [[0x5042F103, /stores its kind 1/], [0x5042F131, /four pointers/], [0x5042F1ED, /one std/], [0x5042F684, /copy of the kept state/], [0x5042F816, /14 rows/],
        [0x5040AE94, /one lower limit/], [0x5041EA0E, /one target level/], [0x5044374B, /the reader of its mode/], [0x5044378C, /the reader of its kind/],
        [0x50442FEC, /the user's place/], [0x50442290, /one caller/], [0x5041D781, /its size/], [0x5042F122, /^undefined$/]].map(([at, re]) => {
        const m = img.slice();
        m[at - 0x50000000] ^= 0x01;
        try { const r = aeMeterOld(m); return re.test(String(r)) || JSON.stringify(r); } catch (e) { return re.test(e.message) || e.message; }
      });
      ok(tried.every((x) => x === true), `E144's changed metering job refused: ${JSON.stringify(tried)}`);
    }
    // a changed job is refused: E147's with another state value, without the request's copy, its zoom read and its areas'
    if (code === 'E147') {
      const tried = [[0x505733CD, /without its state/], [0x50572F1B, /without its fill/], [0x50572E51, /without its zoom/], [0x50574416, /without its area/], [0x5055903F, /without the movie's pick/], [0x5058AE8C, /without the user's place/]].map(([at, re]) => {
        const m = img.slice();
        m[at - 0x50000000] ^= 0x01;
        try { return JSON.stringify(aeMeter(m)); } catch (e) { return re.test(e.message) || e.message; }
      });
      ok(tried.every((x) => x === true), `E147's changed metering job refused: ${JSON.stringify(tried)}`);
    }
    // the rules refuse a form they do not know: E118's image with the slot test's second load, the derive's `clr d0`,
    // the distance getter's compare, the publish's Tv field load, the AE result writer's first id
    // and its `mov a0,a3` and the event's name changed
    if (code === 'E118') {
      const refused = (rule, at, v, re) => {
        const m = img.slice();
        m[at - 0x50000000] = v;
        try { return JSON.stringify(rule(m)); } catch (e) { return re.test(e.message) || e.message; }
      };
      const name = [...'EVT_END_ANIMATION'].map((c) => c.charCodeAt(0));
      let at = 0x50F85799 - 0x50000000;
      if (!name.every((c, k) => img[at + k] === c)) at = -1;
      const got5 = [refused(lensWords, 0x5012A872, 0xD0, /does not follow/), refused(lensAperture, 0x50127E05, 0x04, /opening/), refused(lensFocus, 0x50149770, 0xFE, /0 focus/),
        refused(aePlan, 0x505BB826, 0xF9, /0 publishes/),
        refused(aeResult, AE_RESULT_FOUND.E118.writer, 0x92, /0 writers/), refused(aeResult, AE_RESULT_FOUND.E118.writer + 16, 0x2B, /0 writers/), at > 0 ? refused(animationEnd, 0x50000000 + at + 4, 0x58, /0 table entries/) : 'no name'];
      ok(got5.every((x) => x === true), `E118's changed forms refused: ${JSON.stringify(got5)}`);
    }
    ok(same(got.lens?.focal, BUILTIN_FOCAL_FOUND[code] ?? null), `${code}: lens.focal ${hx(got.lens?.focal ?? got.lens)}, found ${hx(BUILTIN_FOCAL_FOUND[code] ?? null)}`);
    if (IIC_FOUND[code]) ok(same(got.iic?.waits, IIC_FOUND[code]), `${code}: iic ${hx(got.iic ?? got)}, found ${hx(IIC_FOUND[code])}`);
    const tp = got.touch && [got.touch.i2c_write, got.touch.i2c_read];
    ok(same(tp, TOUCH_FOUND[code]), `${code}: touch ${hx(tp ?? got)}, found ${hx(TOUCH_FOUND[code] ?? 'none')}`);
    const mem = got.menu && [got.menu.tab_memory, got.menu.page_memory];
    ok(same(mem, MEMORY_FOUND[code] ?? [undefined, undefined]), `${code}: menu memories ${hx(mem ?? got)}, found ${hx(MEMORY_FOUND[code] ?? 'none')}`);
    const mt = got.menu && [got.menu.custom_values?.table, got.menu.custom_values?.count, got.menu.mode_alias?.table, got.menu.mode_alias?.count];
    ok(same(mt, MENU_TABLES_FOUND[code] ?? [undefined, undefined, undefined, undefined]), `${code}: menu tables ${hx(mt ?? got)}, found ${hx(MENU_TABLES_FOUND[code] ?? 'none')}`);
    if (code === 'E147') {                    // (the controls: the last handler no pointer, the alias loop's default another)
      const refused = (o, v) => { const c = img.slice(); c.fill(v, o, o + 1); try { return menuTables(c); } catch (e) { return e.message; } };
      ok(/0 look-ups of the custom-value/.test(refused(0x615881D0 - m.image_base + 8 * 38 + 7, 0)) && /0 look-ups of the mode aliases/.test(refused(0x11DFBE0 - 10, 0x81)), 'E147: menuTables with a handler that is no pointer, or another default, is refused');
    }
    if (SHOOTING_FOUND[code]) ok(same(got.shooting, SHOOTING_FOUND[code]), `${code}: shooting ${hx(got.shooting ?? got)}, found ${hx(SHOOTING_FOUND[code])}`);
    if (got.shooting) {
      const e = got.shooting_end, want = SHOOTING_END_FOUND[code];
      ok(want ? same(e && [e.gate, e.word, e.standby], [...want, 1]) : e === undefined, `${code}: shooting_end ${hx(e ?? 'none')}, found ${hx(want ?? 'none')}`);
    }
    ok(RELEASE_FOUND[code] ? same(got.release, RELEASE_FOUND[code]) : !!got.release, `${code}: release ${hx(got.release ?? got)}, found ${hx(RELEASE_FOUND[code] ?? 'any')}`);
    if (Object.hasOwn(DIRECT_FOUND, code)) ok(same(got.func_direct, DIRECT_FOUND[code]), `${code}: func_direct ${hx(got.func_direct ?? got)}, found ${hx(DIRECT_FOUND[code] ?? 'none')}`);
    if (Object.hasOwn(MOVIE_FOUND, code)) ok(got.func_movie === MOVIE_FOUND[code], `${code}: func_movie ${hx(got.func_movie ?? got)}, found ${MOVIE_FOUND[code]}`);
    if (SOUND_LEVEL_FOUND[code]) ok(same(got.sound_level && [got.sound_level.request, got.sound_level.end], SOUND_LEVEL_FOUND[code]), `${code}: sound_level ${hx(got.sound_level ?? got)}, found ${hx(SOUND_LEVEL_FOUND[code])}`);
    if (code === 'E143' || PORTS[code]) ok(same(got.movie_second, MOVIE_SECOND_FOUND[code]), `${code}: movie_second ${hx(got.movie_second ?? got)}, found ${hx(MOVIE_SECOND_FOUND[code] ?? 'none')}`);
    if (code === 'E143' || PORTS[code]) {
      ok(same(got.movie_second_rate, MOVIE_SECOND_RATE(code)), `${code}: movie_second_rate ${hx(got.movie_second_rate ?? got)}, found ${hx(MOVIE_SECOND_RATE(code) ?? 'none')}`);
      ok(same(got.movie_second_timecode, MOVIE_SECOND_TIMECODE_FOUND[code]), `${code}: movie_second_timecode ${hx(got.movie_second_timecode ?? 'none')}, found ${hx(MOVIE_SECOND_TIMECODE_FOUND[code] ?? 'none')}`);
      ok(same(got.movie_second_file, MOVIE_SECOND_FILE_FOUND[code]), `${code}: movie_second_file ${hx(got.movie_second_file ?? 'none')}, found ${hx(MOVIE_SECOND_FILE_FOUND[code] ?? 'none')}`);
    }
    if (code === 'E143' || PORTS[code]) {
      const t = got.touch_shoot, exec = code === 'E143' ? TOUCH_SHOOT_E143.exec : PORTS[code][TOUCH_SHOOT_E143.exec];
      ok(same(t && [t.area.tra, t.area.fn, t.area.object, t.area.alloc, t.gesture.tra, t.gesture.kind], TOUCH_SHOOT_FOUND[code]) && t.exec === exec,
        `${code}: touch_shoot ${hx(t ?? got)}, found ${hx(TOUCH_SHOOT_FOUND[code] ?? 'none')} with the exec ${hx(exec)}`);
      if (code === 'E143') ok(same(t, TOUCH_SHOOT_E143), `E143: touch_shoot ${hx(t)}, the lab's constant ${hx(TOUCH_SHOOT_E143)}`);
    }
    // and refuses a form it does not know: E143's image with the area's request keeping its first argument at +36,
    // with the exec keeping the reply at +20, with the instance getter's end changed and with the test's trace gone
    if (code === 'E143' && got.touch_shoot) {
      const refused = (o, v, re) => { const m = run.slice(); if (m[o - 0x50000000] === v) return `${hx(o)} holds ${hx(v)}`; m[o - 0x50000000] = v; try { touchShoot(m); return 'read'; } catch (e) { return re.test(e.message) || e.message; } };
      const r = TOUCH_SHOOT_REFUSED.map((x) => refused(...x));
      ok(r.every((x) => x === true), `touchShoot: refused ${r.join(', ')}`);
    }
    // and refuses a form it does not know: E144's image with another address stored (0x50312a90), with the
    // time left's store reading the context's +24 (0x50325949), with the context's getter reading a constant into d1, and
    // with the running value's load (0x503387d5) or the setter's store (0x503281cc) of another register
    if (code === 'E144' && got.movie_second) {
      const refused = (o, v, re) => { const m = run.slice(); m[o - 0x50000000] = v; try { movieSecond(m); return 'read'; } catch (e) { return re.test(e.message) || e.message; } };
      const r = [refused(0x50312a90, 0xaf, /the callback 0x5031308e is stored into a record at , want one/), refused(0x50325949, 0x18, /0 bytes hold the time left's store back/),
        refused(0x503282b2, 0xcd, /no call of the movie context's getter before/), refused(0x503387d5, 0x81, /0 calls set the recording byte at a movie's start/),
        refused(0x503281cd, 0x8b, /0 calls set the recording byte at a movie's start/)];
      ok(r.every((x) => x === true), `movieSecond: the callback not stored, no gated store, another getter, no start's call and another setter refused: ${r.join(', ')}`);
      // the time code's: the end without its count kept (0x50327bda), the start's store at +36 (0x50327bb0), no halving at 60
      // pictures (0x50326a52), the frame's trace loaded nowhere (0x50327a4e); the rate's: the code 24 read at another size
      // (0x50326577), the speed's getter with another end (0x5032a07a)
      const change = (f, o, v) => { const m = run.slice(); m[o - 0x50000000] = v; try { f(m, got.movie_second); return 'read'; } catch (e) { return e.message; } };
      const t = [[movieSecondTimecode, 0x50327bda, 0x83, /does not keep its count/], [movieSecondTimecode, 0x50327bb2, 0x24, /puts the context's \+32 at , want one/], [movieSecondTimecode, 0x50326a53, 0x3d, /no count of a picture/],
        [movieSecondTimecode, 0x50327a50, 0x00, /\*CT ;/], [movieSecondRate, 0x50326578, 0x08, /0 functions of the rate's row/], [movieSecondRate, 0x5032a07a, 0x14, /0 getters of the movie mode's speed/]]
        .map(([f, o, v, re]) => { const e = change(f, o, v); return re.test(e) || e; });
      ok(t.every((x) => x === true), `movieSecondTimecode and movieSecondRate refuse a changed form: ${t.join(', ')}`);
      // the file's: the opening's first byte, the registration's kind and its code 51
      const f = [];
      for (const [o, v, re] of [[0x503e747f, 0x44, /0 openings/], [0x503e6ab6, 5, /the kinds at/], [0x503e6ae0, 50, /0 registrations/]]) { const e = change(movieSecondFile, o, v); f.push(re.test(e) || e); }
      ok(f.every((x) => x === true), `movieSecondFile refuses a changed form: ${f.join(', ')}`);
    }
    // the port places E143's function direct start at the rule's (bin/port.mjs, how 'direct-checks')
    if (got.func_direct && PORTS[code]) ok(PORTS[code][0x51068E37] === got.func_direct.run, `${code}: A() of the function direct start ${hx(PORTS[code][0x51068E37])}, the rule's ${hx(got.func_direct.run)}`);
    // the event broker init, and the port's place of E143's at the rule's (bin/port.mjs, how 'broker-slots')
    if (BROKER_FOUND[code]) ok(got.broker?.init === BROKER_FOUND[code], `${code}: broker ${hx(got.broker ?? got)}, found ${hx(BROKER_FOUND[code])}`);
    if (got.broker && PORTS[code]) ok(PORTS[code][0x502A48B6] === got.broker.init, `${code}: A() of the broker init ${hx(PORTS[code][0x502A48B6])}, the rule's ${hx(got.broker.init)}`);
    // the touch panel's open, and the port's place of E143's at the rule's (bin/port.mjs, how 'open-trace')
    if (TP_OPEN_FOUND[code]) ok(got.touch_api?.open === TP_OPEN_FOUND[code], `${code}: touch_api ${hx(got.touch_api ?? got)}, found ${hx(TP_OPEN_FOUND[code])}`);
    if (got.touch_api && PORTS[code]) ok(PORTS[code][0x501E40DA] === got.touch_api.open, `${code}: A() of the touch open ${hx(PORTS[code][0x501E40DA])}, the rule's ${hx(got.touch_api.open)}`);
    // the error log, and the port's place of E143's at the rule's (bin/port.mjs, how 'module-test')
    ok(got.errlog?.entry === ERRLOG_FOUND[code], `${code}: errlog ${hx(got.errlog ?? got)}, found ${hx(ERRLOG_FOUND[code])}`);
    if (got.errlog && PORTS[code]) ok(PORTS[code][0x50047313] === got.errlog.entry, `${code}: A() of errlog ${hx(PORTS[code][0x50047313])}, the rule's ${hx(got.errlog.entry)}`);
    // the remaining-shots query, and the port's place of E143's at the rule's (bin/port.mjs, how 'shots-method')
    ok(got.card?.shots_query === SHOTS_FOUND[code], `${code}: card ${hx(got.card ?? got)}, found ${hx(SHOTS_FOUND[code])}`);
    // the card slots' detect states (cardDetect)
    ok(same([got.card?.detect?.table, got.card?.detect?.drives], DETECT_FOUND[code]), `${code}: card detect ${hx(got.card?.detect)}, found ${hx(DETECT_FOUND[code])}`);
    // the card's lock switch (cardProtect): the pins of E143, E146 and E147, none elsewhere
    ok(same(got.card?.protect ?? null, PROTECT_FOUND[code] ?? null), `${code}: the write-protect pins ${hx(got.card?.protect)}, found ${hx(PROTECT_FOUND[code] ?? null)}`);
    // the second card slot (cardSlots): E143's, E146's, E139's, E134's and E125's, none elsewhere
    ok(same(got.card?.slots ?? null, SLOTS_FOUND[code] ?? null), `${code}: the second card slot ${hx(got.card?.slots ?? null)}, found ${hx(SLOTS_FOUND[code] ?? null)}`);
    // the card's file system seams (fileSystem): the fields found by reading each body's code
    const sf = STORAGE_FOUND[code];
    if (sf === null) ok(got.storage === undefined, `${code}: storage ${hx(got.storage)}, found none`);
    else if (sf) ok(Object.keys(sf).every((k) => same(got.storage?.[k], sf[k])), `${code}: storage ${hx(got.storage ?? got)}, found ${hx(sf)}`);
    if (got.card && PORTS[code]) ok(PORTS[code][0x50419164] === got.card.shots_query, `${code}: A() of the shots query ${hx(PORTS[code][0x50419164])}, the rule's ${hx(got.card.shots_query)}`);
    // CPU 0's init task and OlyTaWu, and the port's places of E143's at the rules' (bin/port.mjs, how 'task-table',
    // 'wup-opening')
    if (RTOS_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(placed?.rtos && rt(placed.rtos.init_task, placed.rtos.ta_wu), RTOS_FOUND[code]), `${code}: rtos ${hx(placed?.rtos ?? placed)}, found ${hx(RTOS_FOUND[code])}`);
    if (placed?.rtos && PORTS[code]) {
      const a = [0x5002CCA5, 0x5002C6A7].map((v) => (PORTS[code][v] === undefined ? v : PORTS[code][v]));
      ok(same(a, [placed.rtos.init_task, placed.rtos.ta_wu]), `${code}: A() of the init task and OlyTaWu ${hx(a)}, the rules' ${hx(placed.rtos)}`);
    }
    // the calls of tsnd_dtq: E143's the lab's, and on a port as many as found, among them every place the port gives
    // one of E143's at a call of it
    const ts = placed?.rtos?.tsnd_sites;
    if (TSND_COUNT[code] && (code === 'E143' || PORTS[code])) ok(ts?.length === TSND_COUNT[code] && (code !== 'E143' || same(ts, E143_TSND)), `${code}: rtos.tsnd_sites ${hx(ts ?? placed)}, found ${TSND_COUNT[code]}`);
    if (ts && PORTS[code]) {
      const t = PORTS[code][0x50016578] === undefined ? 0x50016578 : PORTS[code][0x50016578], calls = E143_TSND.map((v) => (PORTS[code][v] === undefined ? v : PORTS[code][v])).filter((v) => v !== null && is7call(img, v, t));
      ok(calls.every((v) => ts.includes(v)), `${code}: rtos.tsnd_sites ${hx(ts)} lacks a call A() gives (${hx(calls)})`);
    }
    // the DB init's flash save return, and the port's place of E143's at the rule's (bin/port.mjs, how 'db-save')
    if (STORE_FOUND[code] && (code === 'E143' || PORTS[code])) ok(placed?.store?.db_save === STORE_FOUND[code], `${code}: store ${hx(placed?.store ?? placed)}, found ${hx(STORE_FOUND[code])}`);
    if (APP_SAVES_COUNT[code] && (code === 'E143' || PORTS[code])) ok(placed?.store?.app_saves?.length === APP_SAVES_COUNT[code] && (APP_SAVES_FOUND[code] ?? []).every((ra) => placed.store.app_saves.includes(ra)), `${code}: app saves ${hx(placed?.store?.app_saves ?? placed)}, found ${APP_SAVES_COUNT[code]} with ${hx(APP_SAVES_FOUND[code] ?? [])}`);
    if (placed?.store?.db_save !== undefined && PORTS[code]) ok(PORTS[code][0x503C5537] === placed.store.db_save, `${code}: A() of the DB init's flash save return ${hx(PORTS[code][0x503C5537])}, the rule's ${hx(placed.store.db_save)}`);
    if (code === 'E143' || PORTS[code]) {
      const nv = placed?.nvram, want = NVRAM_FOUND[code] ?? {};
      ok(!!nv && Object.keys(want).every((k) => same(nv[k], want[k])), `${code}: nvram ${hx(nv ?? placed)}, found ${hx(want)}`);
      if (nv && code === 'E143') ok(nvramControl(img, placed.store.db_save), 'nvram: a registry bootstrap that gives store E no size is not refused');
    }
    if (TOUCH_ARGS_FOUND[code] && (code === 'E143' || PORTS[code])) ok(same(placed?.touch_args, TOUCH_ARGS_FOUND[code]), `${code}: touch_args ${hx(placed?.touch_args ?? placed)}, found ${hx(TOUCH_ARGS_FOUND[code])}`);
    if (GUI_FOUND[code]) ok(same(got.gui, GUI_FOUND[code]), `${code}: gui ${hx(got.gui ?? got)}, found ${hx(GUI_FOUND[code])}`);
    if (MM_BANK0_FOUND[code]) {
      let mm; try { mm = mmBank0(img); } catch (e) { mm = e.message; }
      ok(same(mm, MM_BANK0_FOUND[code]) && got.board?.dram_size === 512 << 20, `${code}: MM's bank 0 ${hx(mm)}, found ${hx(MM_BANK0_FOUND[code])}; dram_size ${hx(got.board?.dram_size)}, want 512 MiB`);
    }
    if (LV_BANK_FOUND[code]) {
      // the ported body's board has what the rule reads; the controls: the picture's width moved off the element's size,
      // and the one construction gone, are each refused
      ok(same(got.board?.lv_bank, LV_BANK_FOUND[code]) && (!FACTS[code] || same(FACTS[code].board.lv_bank, got.board?.lv_bank)),
        `${code}: board.lv_bank ${hx(got.board?.lv_bank ?? got)}, found ${hx(LV_BANK_FOUND[code])}, ports.mjs ${hx(FACTS[code]?.board.lv_bank)}`);
      if (code === 'E144') {
        const at = 0x3EBFA1, refused = (o, value) => { const x = img.slice(at, at + 0x40); x[o] = value; try { return JSON.stringify(lvBank(x)); } catch (e) { return e.message; } };
        ok(same(lvBank(img.slice(at, at + 0x40)), LV_BANK_FOUND.E144) && /for 1921 x 1080 pixels/.test(refused(8, 0x81)) && /^lvBank: 0 constructions/.test(refused(42, 0x0B)),
          `${code} control: lvBank on its construction alone, the width 1921, bank 0x0b: ${refused(8, 0x81)}; ${refused(42, 0x0B)}`);
      }
    }
    if (Object.hasOwn(THROUGH_FOUND, code)) {
      const t = THROUGH_FOUND[code];
      ok(same(got.display?.through, t) && (!FACTS[code] || same(FACTS[code].display.through, t)) && (!t || (PORTS[code][0x501C3F4D] === t.api && PORTS[code][0xA32DB480] === t.state)),
        `${code}: display.through ${hx(got.display?.through ?? got)}, found ${hx(t)}, ports.mjs ${hx(FACTS[code]?.display.through)}`);
      if (code === 'E130') {
        // the controls: the device mask's test gone, no API; the HDMI word at 80, a layout nobody read, refused
        const at = 0x15DEBE, w = img.indexOf(0xF8, at + 0x36), x = img.slice(); x[at + 9] = 0xFE;
        const y = img.slice(); y[w + 2] = 80; y[w + 4] = 84;
        let said = 'no error'; try { throughApi(y); } catch (e) { said = e.message; }
        ok(img[w + 2] === 92 && img[w + 4] === 96 && throughApi(x) === undefined && /0x5015debe \(80\)/i.test(said), `${code} control: throughApi without the mask test, with the word at 80: ${said}`);
      }
    }
    if (Object.hasOwn(TOUCH_INT_FOUND, code)) ok(same(got.touch_int, TOUCH_INT_FOUND[code]), `${code}: touch_int ${hx(got.touch_int ?? got)}, found ${hx(TOUCH_INT_FOUND[code] ?? 'none')}`);
    ok(same(got.compass, COMPASS_FOUND[code]) && same(got.board?.compass_int, COMPASS_FOUND[code] && COMPASS_INT) && same(got.board?.acc_int, ACC_FOUND[code]?.form === 'pin' ? ACC_PIN_BOARD : undefined), `${code}: compass ${hx(got.compass ?? 'none')}, board.compass_int ${hx(got.board?.compass_int ?? 'none')}, acc_int ${hx(got.board?.acc_int ?? 'none')}, found ${hx(COMPASS_FOUND[code] ?? 'none')}`);
    if (Object.hasOwn(TP_PIN_FOUND, code)) {
      const f = TP_PIN_FOUND[code];
      ok(f ? same(got.board?.tp_int, f.board) && same(got.touch_pin, f.touch_pin) : got.board?.tp_int === undefined && got.touch_pin === undefined,
        `${code}: board.tp_int ${hx(got.board?.tp_int ?? 'none')}, touch_pin ${hx(got.touch_pin ?? 'none')}, found ${hx(f ?? 'none')}`);
    }
    if (RECVIEW_FOUND[code]) ok(same(got.recview, RECVIEW_FOUND[code]), `${code}: recview ${hx(got.recview ?? got)}, found ${hx(RECVIEW_FOUND[code])}`);
    for (const [k, v] of Object.entries(BOOT_FOUND[code] ?? {})) ok(got.boot?.[k] === v, `${code}: boot.${k} ${hx(got.boot ?? got)}, found ${hx(v)}`);
    const dpcf = DPC_FOUND[code];
    if (dpcf) ok(got.dpc?.init === dpcf.init && same(got.board?.dpc, dpcf.board), `${code}: dpc ${hx(got.dpc ?? got)} board.dpc ${hx(got.board?.dpc)}, found ${hx(dpcf)}`);
    if (Object.hasOwn(MOVIE_RATE_FOUND, code)) ok(same(got.card?.movie_rate, MOVIE_RATE_FOUND[code]), `${code}: card.movie_rate ${hx(got.card?.movie_rate)}, found ${hx(MOVIE_RATE_FOUND[code])}`);
    if (Object.hasOwn(MEDIA_FOUND, code)) ok(same(got.media, MEDIA_FOUND[code]), `${code}: media ${hx(got.media)}, found ${hx(MEDIA_FOUND[code] ?? 'none')}`);
    // its UI_IN level getter is the port's place of E143's 0x5014c015 (bin/port.mjs, the map)
    if (got.media && PORTS[code]) ok(PORTS[code][0x5014C015] === got.media.switch_level, `${code}: A() of UI_IN's level getter ${hx(PORTS[code][0x5014C015])}, the rule's ${hx(got.media.switch_level)}`);
    if (SIO_FOUND[code]) ok(same(got.sio, SIO_FOUND[code]), `${code}: sio ${hx(got.sio ?? got)}, found ${hx(SIO_FOUND[code])}`);
    if (Object.hasOwn(CHANGE_ENTRY_FOUND, code)) ok(got.display?.change_entry === CHANGE_ENTRY_FOUND[code], `${code}: display.change_entry ${hx(got.display?.change_entry)}, found ${hx(CHANGE_ENTRY_FOUND[code])}`);
    if (Object.hasOwn(POWER_OFF_FOUND, code)) ok(got.power_off?.usb_disconnect === POWER_OFF_FOUND[code], `${code}: power_off ${hx(got.power_off ?? got)}, found ${hx(POWER_OFF_FOUND[code] ?? 'none')}`);
    // the play component's wrappers, and every place the port gave one of E143's among them (bin/port.mjs, how
    // 'component-method')
    const wf = WRAPPERS_FOUND[code], pw = placed?.play?.wrappers?.map((w) => w.entry);
    if (wf !== undefined && (code === 'E143' || PORTS[code])) ok(typeof wf === 'number' ? pw?.length === wf : same(pw, wf), `${code}: play.wrappers ${hx(pw ?? placed)}, found ${hx(wf)}`);
    if (pw && PORTS[code]) {
      const off = WRAPPERS_FOUND.E143.map((v) => PORTS[code][v]).filter((t) => t !== null && !pw.includes(t));
      ok(!off.length, `${code}: A() of E143's play component wrappers ${hx(off)}, not among the rule's`);
    }
    // the GUI state table's bound, and the still information's layout at the port's place of E143's converter
    if (Object.hasOwn(STATES_FOUND, code) && (code === 'E143' || PORTS[code])) ok(placed?.gui_states?.parents === STATES_FOUND[code], `${code}: gui_states ${hx(placed?.gui_states ?? placed)}, found ${STATES_FOUND[code]}`);
    const nf = NAV_FOUND[code];
    if (nf && (code === 'E143' || PORTS[code])) {
      if (nf.menu !== undefined) ok(placed?.gui_states?.menu === nf.menu, `${code}: gui_states.menu ${hx(placed?.gui_states ?? placed)}, found ${hx(nf.menu)}`);
      for (const [k, f] of [['icons', 'icons'], ['api', 'api_object'], ['devices', 'gui_devices']]) if (nf[k]) ok(same(placed?.[f], nf[k]), `${code}: ${f} ${hx(placed?.[f] ?? placed)}, found ${hx(nf[k])}`);
    }
    // every body's port places E143's icon words, API object word and device records where the rules read them
    if (PORTS[code] && placed?.icons) ok(PORTS[code][0x62B3E364] === placed.icons.table && PORTS[code][0x60370AF8] === placed.icons.aux, `${code}: A() of the icon words ${hx([PORTS[code][0x62B3E364], PORTS[code][0x60370AF8]])}, the rule's ${hx(placed.icons)}`);
    if (PORTS[code] && placed?.api_object) ok(PORTS[code][0x603613B0] === placed.api_object.word, `${code}: A() of the API object word ${hx(PORTS[code][0x603613B0])}, the rule's ${hx(placed.api_object)}`);
    if (PORTS[code] && placed?.gui_devices) ok(PORTS[code][0x62B3DC94] === placed.gui_devices.devices, `${code}: A() of the GUI's device records ${hx(PORTS[code][0x62B3DC94])}, the rule's ${hx(placed.gui_devices)}`);
    if (Object.hasOwn(STILL_FOUND, code) && (code === 'E143' || PORTS[code])) ok(same(placed?.play?.still, STILL_FOUND[code]), `${code}: play.still ${hx(placed?.play?.still ?? placed)}, found ${hx(STILL_FOUND[code])}`);
    if (code === 'E143' || PORTS[code]) ok(placed?.play?.index?.record === INDEX_FOUND[code], `${code}: play.index ${hx(placed?.play?.index ?? placed)}, found ${INDEX_FOUND[code]}`);
    const zf = ZOOM_FOUND[code], zp = placed?.play;
    if (zf && (code === 'E143' || PORTS[code])) ok(same([zp?.zoom_steps, zp?.enlarge_status], [{ table: zf[0], rows: 6 }, zf[1]]), `${code}: play.zoom_steps ${hx(zp?.zoom_steps ?? placed)}, enlarge_status ${zp?.enlarge_status}, found ${hx(zf)}`);
    if (Object.hasOwn(TAKE_FOUND, code)) ok(got.menu?.take === TAKE_FOUND[code], `${code}: menu.take ${hx(got.menu ?? got)}, found ${hx(TAKE_FOUND[code] ?? 'none')}`);
    if (Object.hasOwn(CALLER_FOUND, code)) ok(got.menu?.caller === CALLER_FOUND[code], `${code}: menu.caller ${hx(got.menu ?? got)}, found ${hx(CALLER_FOUND[code])}`);
    // every body with a take has its caller where its port places E143's (the rule's place)
    if (got.menu?.take !== undefined && PORTS[code]) ok(PORTS[code][0x60368B88] === got.menu.caller, `${code}: A(GUICALLER) ${hx(PORTS[code][0x60368B88])}, the rule's ${hx(got.menu.caller)}`);
    if (Object.hasOwn(HANDLERS_FOUND, code)) ok(got.kernel?.handlers === HANDLERS_FOUND[code], `${code}: kernel.handlers ${hx(got.kernel ?? got)}, found ${hx(HANDLERS_FOUND[code])}`);
    // the inter-CPU post's descriptors and doorbell registers, and the port's places of E143's at the rule's (how
    // 'post-index'); control: where the map had misplaced the table, the rule refuses an image whose post loads it there
    ok(IPI_FOUND[code] !== undefined && same(got.kernel?.ipi, ipiFound(code)), `${code}: kernel.ipi ${hx(got.kernel ?? got)}, found ${hx(ipiFound(code))}`);
    if (PORTS[code]) ok(same([PORTS[code][0x60092CD4], PORTS[code][0x60092DD4]], [got.kernel?.ipi?.desc, got.kernel?.ipi?.regs]), `${code}: A() of the ring descriptors and doorbell registers ${hx([PORTS[code][0x60092CD4], PORTS[code][0x60092DD4]])}, the rule's ${hx(got.kernel?.ipi)}`);
    if (MAP_IPI[code]) {
      const p = [];
      for (let o = 2; o < img.length - 6; o++) if (img[o] === 0xfc && img[o + 1] === 0xd0 && img[o - 2] === 0xf1 && img[o - 1] === 0xe4 && u32(img, o + 2) === IPI_FOUND[code]) p.push(o + 2);
      const x = img.slice();
      if (p.length === 1) for (let k = 0; k < 4; k++) x[p[0] + k] = MAP_IPI[code] >>> 8 * k & 0xff;
      const e = thrown(() => ipiTables(x, got.kernel.cpus))?.message;
      ok(p.length === 1 && /not word-aligned|has the bit/.test(e), `${code} control: the post's load (${p.length} places) at the map's ${hx(MAP_IPI[code])}: ${e ?? 'taken'}`);
    }
    // the function the audio level's request posts to CPU 2, and the port's place of E143's at it ('post-load')
    if (code === 'E143' || PORTS[code]) ok(LEVEL_FUNC_FOUND[code] !== undefined && placed?.xcpu?.level_func === LEVEL_FUNC_FOUND[code] && at(0x50AAA173) === LEVEL_FUNC_FOUND[code], `${code}: xcpu ${hx(placed?.xcpu ?? placed)}, A() ${hx(at(0x50AAA173))}, found ${hx(LEVEL_FUNC_FOUND[code])}`);
    // the frame period words at the port's places of the vtotal functions, and the port's A() of E143's words
    const pf = PERIOD_FOUND[code];
    if (pf && (code === 'E143' || PORTS[code])) {
      ok(same(placed?.frame_period, pf), `${code}: frame_period ${hx(placed?.frame_period ?? placed)}, found ${hx(pf)}`);
      if (PORTS[code]) ok(PORTS[code][0xA32DB47C] === pf.tft && PORTS[code][0xA32DB428] === pf.evf, `${code}: A() of the frame period words ${hx([PORTS[code][0xA32DB47C], PORTS[code][0xA32DB428]])}, the rule's ${hx(pf)}`);
    }
    // the hardware-timer table at the port's place of the init, and the port's A() of E143's pointer word
    const hf = HW_TIMER_FOUND[code];
    if (hf && (code === 'E143' || PORTS[code])) {
      ok(same(placed?.hw_timer, hf), `${code}: hw_timer ${hx(placed?.hw_timer ?? placed)}, found ${hx(hf)}`);
      if (PORTS[code]) ok(PORTS[code][0xA32CA47C] === (hf.ptr ?? null), `${code}: A() of the hardware-timer pointer ${hx(PORTS[code][0xA32CA47C])}, the rule's ${hx(hf)}`);
    }
    const cf = CRT_FOUND[code];
    if (cf && (code === 'E143' || PORTS[code])) {
      ok(placed?.crt?.clock_read === cf, `${code}: crt.clock_read ${hx(placed?.crt ?? placed)}, found ${hx(cf)}`);
      if (PORTS[code]) ok(PORTS[code][0x3FFE134D] === cf, `${code}: A() of the C-runtime clock read ${hx(PORTS[code][0x3FFE134D])}, the rule's ${hx(cf)}`);
    }
    // the frame display mode set at the port's place of the TAKE request, and the port's A() of E143's set
    if (Object.hasOwn(FRAME_MODE_FOUND, code) && (code === 'E143' || PORTS[code])) {
      const fm = FRAME_MODE_FOUND[code];
      ok(placed?.frame_mode?.set === fm, `${code}: frame_mode ${hx(placed?.frame_mode ?? placed)}, found ${hx(fm)}`);
      if (PORTS[code]) ok(PORTS[code][0x500256D9] === fm, `${code}: A() of the frame display mode set ${hx(PORTS[code][0x500256D9])}, the rule's ${hx(fm)}`);
    }
    // the frame plane's uploads, and the port's A() of E143's AF upload at the mode-3 one (null: unplaced)
    if (Object.hasOwn(PLANE_FOUND, code) && (code === 'E143' || PORTS[code])) {
      const fp = PLANE_FOUND[code];
      ok(same(placed?.frame_plane, fp), `${code}: frame_plane ${hx(placed?.frame_plane ?? placed)}, found ${hx(fp)}`);
      if (PORTS[code]) ok(PORTS[code][0x500257CE] === fp.uploads[2], `${code}: A() of the AF upload ${hx(PORTS[code][0x500257CE])}, the rule's ${hx(fp.uploads[2])}`);
    }
    // which bodies have it, and which of those have no AF upload: test_camapp.mjs framePlaneSession runs on those
    if (code === 'E143' || PORTS[code]) ok(!!placed?.frame_plane === PLANE_BODIES.includes(code) && (!placed?.frame_plane || (placed.frame_plane.uploads[2] === null) === NO_AF_UPLOAD.includes(code)),
      `${code}: frame_plane ${hx(placed?.frame_plane ?? placed)}; the clamp-form bodies ${PLANE_BODIES.join(' ')}, with no AF upload ${NO_AF_UPLOAD.join(' ')}`);
    const pd = PROP_DEVICE_FOUND[code];
    if (pd && (code === 'E143' || PORTS[code])) ok(placed?.prop?.device === pd, `${code}: prop.device ${hx(placed?.prop ?? placed)}, found ${pd}`);
    const ec = EVF_CODE_FOUND[code];
    if (ec && (code === 'E143' || PORTS[code])) ok(placed?.prop?.evf_code === ec, `${code}: prop.evf_code ${hx(placed?.prop ?? placed)}, found ${ec}`);
    if (Object.hasOwn(INIT_2ND_FOUND, code)) ok(same(got.display?.init_2nd, INIT_2ND_FOUND[code]), `${code}: display.init_2nd ${hx(got.display ?? got)}, found ${hx(INIT_2ND_FOUND[code])}`);
    const ae = placed?.ae, af = AE_FOUND[code];
    if (af && (code === 'E143' || PORTS[code])) ok(ae && Object.keys(af).every((k) => same(ae[k], af[k])), `${code}: ae ${hx(ae ?? placed)}, found ${hx(af)}`);
    // the port places E143's AE init at the rule's (bin/port.mjs, how 'ae-wrapper')
    if (ae && PORTS[code]) ok(PORTS[code][0x50560B29] === ae.init, `${code}: A() of the AE init ${hx(PORTS[code][0x50560B29])}, the rule's ${hx(ae.init)}`);
    // the port places E143's exposure plan at the row form's (bin/port.mjs, how 'plan-commit'), at the first region the
    // init clears on the others
    if (ae && PORTS[code]) ok(PORTS[code][AE_PLAN_E143] === (ae.plan ?? ae.regions[0]?.[0]), `${code}: A() of the exposure plan ${hx(PORTS[code][AE_PLAN_E143])}, the rule's ${hx(ae.plan ?? ae.regions[0])}`);
    // the plan's rule refuses a form it does not know: E145's image with the copy's length loaded into another register,
    // with a second such copy, and with the publish's call before the copy made a call of another function
    if (code === 'E145') {
      const COPY = 0x5040398A - 0x50000000, CALL = 0x50403949 - 0x50000000, refused = (change, re) => {
        const m = img.slice();
        change(m);
        try { return hx(aePlanCommit(m)); } catch (e) { return re.test(e.message) || e.message; }
      };
      const got3 = [refused((m) => { m[COPY + 11] = 0x84; }, /0 copies/), refused((m) => m.copyWithin(0x100, COPY, COPY + 25), /2 copies/),
        refused((m) => { m[CALL + 2] += 0x10; }, /no call of the plan's publish/)];
      ok(got3.every((x) => x === true), `E145's changed plan copies refused: ${JSON.stringify(got3)}`);
    }
    if (LANG_FOUND[code] && (code === 'E143' || PORTS[code])) ok(placed?.text?.lang_setting === LANG_FOUND[code], `${code}: text.lang_setting ${hx(placed?.text ?? placed)}, found ${LANG_FOUND[code]}`);
    let r;
    try { r = resLoader(img, resLoad); } catch (e) { r = e.message; }
    const read = typeof r === 'object' && { font: [r.font.slot, r.font.limit], images: [r.images.first, r.images.last], string: [r.string.slot, r.string.limit] };
    const lf = LOADER_FOUND[code];
    if (lf) for (const k of Object.keys(lf)) lf[k].forEach((v, i) => { if (v !== null) ok(read && read[k][i] === v, `${code}: resLoader ${k}[${i}] ${hx(read ? read[k][i] : r)}, found ${hx(v)}`); });
    // the lab's A() of E143's loader addresses is this model's loader (E143: no PORTS, A() is the identity)
    if (code === 'E143' || PORTS[code]) {
      const a = (v) => (PORTS[code]?.[v] === undefined ? v : PORTS[code][v]);
      const want = [a(E143_LOADER.font[0]), ...E143_LOADER.images.map(a), a(E143_LOADER.string[0])];
      ok(read && same([read.font[0], ...read.images, read.string[0]], want), `${code}: resLoader ${hx(read || r)}, A() ${hx(want)}`);
    }
  }
  return ran;
}
function factsLast(ok) {
  // imageView over a small image at a base
  const v = imageView(new Uint8Array([1, 2, 3, 4, 0x41, 0]), 0x60400020, 'test');
  ok(v.u32(0x60400020) === 0x04030201 && v.u16(0x60400022) === 0x0403 && v.cstr(0x60400024) === 'A' && v.has(0x60400025) && !v.has(0x60400026), 'imageView: reads at its base');
  ok(throws(() => v.u32(0x60400024), ImageRangeError) && throws(() => v.u8(0x6040001f), ImageRangeError), 'imageView: a read outside the image is refused');
  buttonFacts(ok);
}

// The application's button map's tables on every body (src/fw/buttons.mjs buttonMap at the port's places of E143's
// 0x5104d084, 0x5104bd2b and 0x60e48e60; docs/hle-gaps/4.7.md 4.7.38), as the rule read them 2026-12-14, run-time
// addresses: the event table [address, rows] and its alias table (null: the lookup has no alias step), the button
// table [address, row bytes, rows], the EV id -> event table, the HFW's key table [address, rows to code 0] and the
// store's default table [address, last id] (null: no reader of the form)
const BUTTONS_FOUND = {
  E143: { events: [0x612C4714, 259], alias: [0x612C5C94, 29], buttons: [0x612C36BC, 16, 29], ev_event: [0x6130A960, 426], hfw: [0x60DCC230, 139], defaults: [0x605F9200, 2128] },
  E146: { events: [0x612DD574, 259], alias: [0x612DEAF4, 29], buttons: [0x612DC51C, 16, 29], ev_event: [0x61325CC8, 432], hfw: [0x60DDD400, 139], defaults: [0x605E1588, 2149] },
  E147: { events: [0x612F3100, 259], alias: [0x612F4680, 29], buttons: [0x612F1EE8, 16, 28], ev_event: [0x6133E23C, 435], hfw: [0x60DE8BC0, 139], defaults: [0x605F6D90, 2255] },
  E144: { events: [0x60F84344, 226], alias: null, buttons: [0x60F80440, 16, 29], ev_event: [0x60FC8D20, 395], hfw: [0x60B4DDC0, 134], defaults: [0x604D8F38, 1892] },
  E148: { events: [0x60F68D0C, 259], alias: [0x60F6A25C, 29], buttons: [0x60F67C64, 16, 29], ev_event: [0x60FB1E84, 434], hfw: [0x60B4B608, 134], defaults: [0x604DB258, 2264] },
  E139: { events: [0x60F2711C, 226], alias: null, buttons: [0x60F2326C, 16, 29], ev_event: [0x60F69A20, 387], hfw: [0x60B0239C, 134], defaults: [0x604A8E04, 1875] },
  E134: { events: [0x60F5D814, 224], alias: null, buttons: [0x60F5997C, 16, 29], ev_event: [0x60F9BCE0, 380], hfw: [0x60B1B558, 134], defaults: [0x604C21FC, 1840] },
  E137: { events: [0x60E69304, 141], alias: null, buttons: [0x60E66474, 16, 21], ev_event: [0x60E97FD4, 266], hfw: [0x60AA3A88, 84], defaults: [0x604B20AC, 1649] },
  E142: { events: [0x60F3928C, 142], alias: null, buttons: [0x60F389A8, 16, 21], ev_event: [0x60F6DCA8, 271], hfw: [0x60A690F0, 85], defaults: null },
  E140: { events: [0x60F261AC, 142], alias: null, buttons: [0x60F258D4, 16, 21], ev_event: [0x60F5973C, 268], hfw: [0x60A620EC, 84], defaults: null },
  E125: { events: [0x61024DEC, 141], alias: null, buttons: [0x61021EAC, 16, 21], ev_event: [0x61053700, 265], hfw: [0x60AA17A8, 84], defaults: [0x604CB4F0, 1624] },
  E145: { events: [0x60EB192C, 146], alias: null, buttons: [0x60EAE67C, 16, 21], ev_event: [0x60EE64A0, 295], hfw: [0x609BA044, 85], defaults: null },
  E133: { events: [0x6135DCEC, 140], alias: null, buttons: [0x6135D430, 16, 21], ev_event: [0x6138E4B0, 262], hfw: [0x60DD4520, 84], defaults: null },
  E130: { events: [0x612ECA08, 142], alias: null, buttons: [0x612EC14C, 16, 21], ev_event: [0x61319BAC, 252], hfw: [0x60DD40D0, 84], defaults: null },
  E129: { events: [0x61245704, 146], alias: null, buttons: [0x61242B34, 16, 21], ev_event: [0x61275D44, 279], hfw: [0x60D58D1C, 85], defaults: null },
  E132: { events: [0x6125F430, 146], alias: null, buttons: [0x6125C708, 16, 21], ev_event: [0x61290870, 282], hfw: [0x60D6275C, 85], defaults: null },
  E118: { events: [0x60DB85D8, 120], alias: null, buttons: [0x60DB7548, 12, 17], ev_event: [0x60DD7E94, 214], hfw: [0x609651D4, 70], defaults: [0x60398A54, 1045] },
  E122: { events: [0x60DA1E78, 120], alias: null, buttons: [0x60DA0CD8, 12, 17], ev_event: [0x60DC3B04, 221], hfw: [0x609551CC, 74], defaults: [0x603C8BB0, 1273] },
  E120: { events: [0x60B9A1D0, 120], alias: null, buttons: [0x60B990E8, 12, 17], ev_event: [0x60BB9C5C, 209], hfw: [0x60A9EEEC, 70], defaults: [0x6037BDD8, 1027] },
};
function buttonFacts(ok) {
  const tables = (m) => ({ events: [m.events.table, m.events.count], alias: m.events.alias && [m.events.alias.table, m.events.alias.count],
    buttons: [m.buttons.table, m.buttons.size, m.buttons.count], ev_event: [m.ev_event.table, m.ev_event.count], hfw: [m.hfw.table, m.hfw.count],
    defaults: m.defaults && [m.defaults.table, m.defaults.last] });
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(REPO, romPath(m));
    if (!fs.existsSync(file) || (code !== 'E143' && !PORTS[code])) continue;
    const img = expandImage(new Uint8Array(fs.readFileSync(file)), { base: m.image_base, preload: [] });
    const at = (v) => (code === 'E143' || PORTS[code][v] === undefined ? v : PORTS[code][v]);
    const places = { lookup: at(0x5104D084), getter: at(0x5104BD2B), xlat: at(0x60E48E60) };
    let got;
    try { got = tables(buttonMap(img, places, m.image_base)); } catch (e) { if (!(e instanceof ButtonMapError)) throw e; got = e.message; }
    ok(same(got, BUTTONS_FOUND[code]), `${code}: buttonMap ${hx(got)}, found ${hx(BUTTONS_FOUND[code])}`);
    if (code !== 'E143') continue;
    // the controls, on E143: the getter's place read as the lookup (its first table steps 16 bytes), the reader's
    // row count one off, and a second default reader, each refused
    ok(throws(() => eventTable(img, places.getter), ButtonMapError), 'buttonMap: the getter read as the lookup is refused');
    const reader = evEventTable(img, m.image_base).reader - 0x50000000, off = img.slice();
    for (let p = reader; p < reader + 0x80; p++) if (off[p] === 0x20 && off[p + 1] === 0x08 && off[p + 2] === 0xfa && off[p + 3] === 0xc9) { off[p + 4]++; break; }
    ok(throws(() => evEventTable(off, m.image_base), ButtonMapError), 'buttonMap: an EV -> event reader counting one row more than the run is refused');
    const two = img.slice(), d = defaultsTable(img).reader - 0x50000000;
    two.copyWithin(0x100, d, d + 21);
    ok(throws(() => defaultsTable(two), ButtonMapError), 'buttonMap: two default readers are refused');
  }
  ok(Object.keys(BUTTONS_FOUND).every((c) => c === 'E143' || PORTS[c]), 'BUTTONS_FOUND names ported bodies only');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = factsTests();
  console.log(`facts: ${r.checks - r.bad.length}/${r.checks} (${r.models} unpacked main blocks, the rules on ${r.ran})`);
  r.bad.forEach((x) => console.log('  ', x));
  r.not_run.forEach(([what, why]) => notRun(what, why));
  process.exit(r.bad.length ? 1 : 0);
}
