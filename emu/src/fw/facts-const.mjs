// Lightweight runtime constants and pure helpers split out of src/fw/facts.mjs.
// Zero dependencies on the offline firmware-rule scanner so browser/runtime modules
// can import E143 constants and address helpers without pulling in facts.mjs.
export const valueAt = (o, path) => path.split('.').reduce((v, k) => (v != null && Object.hasOwn(v, k) ? v[k] : undefined), o);
export const RESET_HEAD = 0x400, BASE_PAGE_OFFSET = 0x020;
export const cached = (a) => (a >= 0xA0000000 && a < 0xC0000000 ? a - 0x40000000 : a) >>> 0;
export const alias = (a) => (a >= 0xA0000000 ? a - 0x40000000 : a + 0x40000000) >>> 0;
export const HEAD_COPY_MODE = 0x10200, FLASH_VIEW = 0x50000000;
// E143: the last table store 0x149 bytes past the entry, the count 0x4a past the sizes; E144's 0x1cb, E134's 0x1d2 (D)
export const RES_TABLES_SPAN = 0x1e0, RES_SUB_SPAN = 0x60;
export const INDEX_READ = 0x800, LOADER_SPAN = 0x800;   // the span: E143's string limit is 0x3d0 bytes after the index read
export const GUI_TAKE_E143 = 0x510C2A2E;
export const GUICALLER_E143 = 0x60368B88;
export const GUI_TASK_E143 = 0x5115BA0C;
export const MENU_TABLES_E143 = { custom_values: 0x6152D6C0, mode_alias: 0x60373F64 };
export const STATE_LOG_E143 = 0x5124BA59;
export const SET_CONNECT_E143 = 0x510C4946, MODULE9_OUTLINE_E143 = 0x50ABCFD7, MODULE9_PAIR_E143 = 0x50ABB039;
export const PALETTE_RESEND_E143 = 0x503E52C7, DISPLAY_SYNC_SEND_E143 = 0x503EC094, SYNC_SEND_E143 = 0x5002E39D;
export const RESEND_RETURN_E143 = 0x503EC117;
// the GUI's gesture set for a screen and its getter of the screen's record (facts.mjs guiTouch)
export const GUI_TOUCH_SET_E143 = 0x5126DCEC, GUI_SCREEN_RECORD_E143 = 0x5125F139;
export const GUI_TOUCH_E143 = { screen: 0x60375B3C, table: 0x615AB914, setting: 425 };
export const STATE_TABLE_E143 = 0x61596FB8, STATE_PARENTS_E143 = 12;
export const MENU_STATE_NAMES = ['SS_MENU', 'ID_ST_MENU'];
export const ICON_RETURN_E143 = 0x51257D3D, ICON_TABLE_E143 = 0x62B3E364, ICON_AUX_E143 = 0x60370AF8;
export const FONT_ATTRS_E143 = 0x62B3E3BC;
export const API_METHODS_E143 = { write: 0x50B4F28B, draw: 0x50B3DCCA };
export const API_OBJECT_E143 = 0x603613B0;
export const GUI_DEVICES_E143 = 0x62B3DC94, GPI_TEXT_CALLBACK_E143 = 0x510BC7D8;
export const DISPLAY_TASK_INIT_E143 = 0x501C2F13;
export const THROUGH_E143 = { api: 0x501C3F4D, state: 0xA32DB480 };
export const OLYQEWR_E143 = 0x5002C151;
export const DISPLAY_SYNC_E143 = { request: 0x503E4DD5, image_sync: 0x503E50EC, sync_set: 0x50AB43CD, kind: 1, panels: [2] };
export const VSC_LEVEL_WORDS = [0x2E0, 0x2E4, 0x2E8];
export const RECVIEW_E143 = { word: 0x6035E9C8, standby: 1 };
export const CBS_E143 = { START_FOCUS: 213, END_FOCUS: 214, START_SHOOTING_PICTURE: 210, START_EXPOSE: 136, END_EXPOSE: 21,
  END_SHOOTING_PICTURE: 211, START_RECVIEW: 89, END_RECVIEW: 27, START_READY_MOVIE: 205, END_READY_MOVIE: 206,
  START_RECORDING_MOVIE: 216, END_RECORDING_MOVIE: 217, START_SHOOTING_MOVIE: 92, STOP_SHOOTING_MOVIE: 97,
  UPDATE_SHOOTING_TIME: 108, START_THROUGH_IMAGE_PROCESS: 258, START_SELF_TIMER: 220, END_SELF_TIMER: 221, REQUEST_PLAY: 203 };
// S-RELSEQ's rec view and self timer (fact 'release', src/fw/facts.mjs releaseCalls): the application's cancelRecview at
// its opening trace, the word its getSelfTimerCount reads, and the camera application's abort of the timer
export const RELEASE_E143 = { cancel_recview: 0x50AD6A15, self_timer: 0x6035EF3E, abort_timer: 0x5107BBD2 };
export const SOUND_LEVEL_E143 = { request: 671, end: 0x50B8398E };
export const MODE_DIAL_E143 = { table: 0x602243A0, names: [[1, 'P'], [2, 'A'], [3, 'S'], [4, 'M'], [10, 'MOVIE'], [53, 'MY_MODE1'],
  [54, 'MY_MODE2'], [55, 'MY_MODE3'], [56, 'MY_MODE4'], [62, 'B']] };
export const PIC_SIZES_E143 = 0x50E56170;
export const PROP_STORE_E143 = { init: 0x503EE2D6, objects: 0x62A65E0C };
export const SETTINGS_CHAIN_E143 = { entry: 0x503DAE30, steps: [0x503EB7F4, 0x50424AB5, 0x504221BA, 0x5041F937, 0x503EDEEA, 0x503EE2D6, 0x503F0304,
  0x5040E420, 0x5042539D, 0x503EA27E, 0x504219FA, 0x503DE4FB, 0x503ED252, 0x503F55CA], tail: [0x503E8E8F, 0x50421080, 0x503ED455] };
export const CTORS_E143 = [[0x60714E78, 15], [0x60EF9AD0, 48], [0x615C71D4, 64], [0x617D0310, 6]];
export const ERRLOG_E143 = 0x50047313;
export const HANDLER_TABLE_E143 = 0xA32600C0;
export const IPI_DESC_E143 = 0x60092CD4, IPI_REGS_E143 = 0x60092DD4, IPI_POST_E143 = 0x50035AFD;
export const MUTEX_E143 = { loc: 0x500112F2, unl: 0x500168FB };
export const LEVEL_POST_RETURN_E143 = 0x50AA9D55, LEVEL_FUNC_E143 = 0x50AAA173;
export const KCB0_E143 = 0x6004381C, INIT_TASK_E143 = 0x5002CCA5;
export const OLYQERD_E143 = 0x5002C067, DISPLAY_LOOP_E143 = 0x501C3035;
export const DISPLAY_START_E143 = [0x501C3075], DISPLAY_RECEIVE_E143 = [0x501C308B, 0x501C3092];
export const DISPLAY_REPLIES_E143 = [0x501C4913, 0x501C4974];
export const UI_IN_E143 = 0x5014B736, UI_IN_FLAG_E143 = 0x60043010;
export const UI_INJECT_E143 = 0x5014C12E;
export const UI_IN_POST_E143 = 0x5014C956, UI_IN_SINK_E143 = 0xA32DABA4;
export const POWER_OFF_E143 = {
  pwr: { init: 0x50044EB6, id_word: 0x60042D3A },
  shutdown: { object: 0x50AFCCD5, slot: 2, entry: 0x50AFD2D7, mode: 1, reason: 1 },
  flash_save: 0x50AF6A15, start_shutdown: 0x50AF654B, log: { nand: [0x4E820000, 0x200000], ret: 0x518F742F }, end: 0x50044DEE,
  ioexp: { body: { post: 0x50056A85, flag: 0x60043170 }, pbh: { post: 0x50054EDE, flag: 0x60043180 } },
  poll: { at: 0x5005CEAF, pin: 102 },
};
export const POWER_OFF_LIB = { ioexp_write: 1, ioexp_held: 2 };
export const POWER_LATER_E143 = { handler: 0x5004408F, early: 0x50044ED7, late: 0x50044F7D, a: 0xA32BFB58, c: 0xA32BFB59 };
export const ACC_E143 = {
  init: 0x50048CAD, device: 0x50048CB4, ptrs: [0x62963F58, 0x62963F5C], main: 0x50048EC2, probed: 0x62963FB8,
  reg: { open: 0x5004C971, read: 0x5004CB57, write: 0x5004CB6D, close: 0x5004CB4C },
  dev: [6, 107], who_am_i: [0x0F, 0x6A], setup: [[0x10, 0x10], [0x0D, 0x01]], cycle_ms: 80,
  copy: 0x50049201, correct: 0x500493DC, words: [0x62963FD6, 0x62963FDE], counter: 0x6034D9D4, refs: 0x6034D9B0, axes: 0x6034E170,
  slope: { init: 0x5005FB31, main: 0x5005FB9C, get: 0x5005F982 },
  rotate: { init: 0x5005A08C, main: 0x5005A17E, get: 0x5005A155, pose: 0xA32C64F8, index: 0xA32C64F4, publish: 0x50025088, event: 0x04020310 },
  pool: { get: 0x5000314C, put: 0x50003156, bytes: 16512 },
};
export const PIXEL_MAP_E143 = { from: 0x503A8E5C, refused: 0x5100 };
// UI_OUT's init, which the boot calls at 0x501e8f31, and its static task's entry (facts.mjs uiOutStart)
export const UI_OUT_START_E143 = { init: 0x5014F4E9, task: 0x5014F56C };
export const POWER_SLEEP_E143 = { task: 0x5012ABFD, save: 0x50AF7532, queue: 0x6004324C };
export const TOUCH_INIT_E143 = 0x501E3DCA, TOUCH_TASK_E143 = 0x501E3EAC, TOUCH_TASK_ID_E143 = 0x60042DCC, OLYTAST_E143 = 0x5002C546;
export const OLYEVWT_E143 = 0x5002BDD8, TP_FLAG_E143 = 0x6004306C;
export const OLYTASS_E143 = 0x5002C6E5;
export const TOUCH_TASK_QUEUE_E143 = { flag: 0x6004306C, queue: 0x600432E8, bit: 8 };
export const SETTING_GET_E143 = 0x503C49AB, SETTING_SET_E143 = 0x503C49B4;
export const WUP_TSK_E143 = 0x50016BF0, OLYTAWU_E143 = 0x5002C6A7;
export const TSND_DTQ_E143 = 0x50016578;
export const DB_INIT_E143 = 0x503C5473, FLASH_SAVE_E143 = 0x503EEE94, DB_SAVE_RETURN_E143 = 0x503C5537;
// The settings stores' save and set-up (fact 'nvram', src/fw/facts.mjs nvramStores; S-NVRAM, src/lab/menu.mjs): the
// places the rule reads at (the registry bootstrap, the store save, the NAND write, the kernel's cache flush) and what
// it reads on E143, equal to the values src/lab/menu.mjs named by hand before the rule (D: the bootstrap 0x50040aeb..
// 0x50040cd6, the save's calls at 0x5003f677, 0x5003f69f and 0x5003f6bd, the replace-info set-up
// 0x5003e4da..0x5003e4ec, the B words' getter 0x5004e4de, the DB init's bne at 0x503c5524 over its flash save)
export const REGISTRY_INIT_E143 = 0x50040AEB, STORE_SAVE_E143 = 0x5003F5DD, NAND_WRITE_E143 = 0x5003D9DA, K_CFLUSH_E143 = 0x5004E68A;
export const NVRAM_E143 = {
  write_op: 0x10100, post: 0x5003D95C, cflush_return: 0x5003F67E,
  mirrors: { M: [0xA36FD280, 0x40000], E: [0xA377D280, 0x30000] }, b: { format: 0x000A, at: 0x08, words: 14 },
  replace_info: [[0xA32A9788, 0xA3212700], [0xA32A978C, 0xA3212704], [0xA3212700, 0]], restore_saves: false, damage_check: true,
};
export const DIAL_INIT_E143 = 0x5014B7C7, DIAL_TABLE_PTR_E143 = 0xA32DAAB0;
export const TOUCH_E143 = { i2c_write: 0x501E4DFD, i2c_read: 0x501E4F2A }, TOUCH_WALK = 0x20;
export const TP_OPEN_E143 = 0x501E40DA;
export const TP_MASK_E143 = 0x501E41D1, TP_MASK_WORD_E143 = 0x62A3EBC0;
export const LENS_COMMAND_QUEUE_E143 = 0x60043226;
export const LENS_DRIVER_E143 = {
  module_init: 0x502A5D10, cache_init: 0x502A6371, task_vars: 0x502A5DFF,
  tasks: [0x502A5E37, 0x50115A08, 0x502A8193], exec_queue: 0x60043220,
  flags: { valid: 0xA32D4B98, attach: 0xA32D4B9A, ready: 0xA32D4B94, lock: 0xA32CAAC0 }, cache_area: [0x416E0000, 0x1C0000],
};
export const LENS_STATE_E143 = 0x50127BA2;
export const LENS_FOCAL_NOW_E143 = 0x50129980, LENS_ZOOM_TABLE_E143 = 1164;
export const LENS_RECORD_E143 = 0xA32CAA8C;
export const LENS_APERTURE_E143 = 0x502A63C2, LENS_FOCUS_E143 = 8;
export const AE_PLAN_E143 = 0x62A919DC, AE_PLAN_FIELDS_E143 = { bv: 2, tv: 6, sv: 10, av: 14 };
// The AE result's writer and the record fields it takes, and the metering job's request (src/fw/facts.mjs aeResult and
// aeMeter; S-EXPOSE and S-METER, src/lab/camapp.mjs)
export const AE_RESULT_E143 = { writer: 0x50596187, spot: 0, esp: 2, esp_alone: 128, centre: 4, mean: 6, inner: 8, outer: 10, limit: 12, face_max: 196, face_min: 198, faces: 208 };
export const AE_RESULT_IDS = { spot: 0xC12A, esp: 0xC0BA, esp_alone: 0xC57A, centre: 0xC0CA, mean: 0xC2EA, inner: 0xC2DA, outer: 0xC2CA, limit: 0xC4BA, face_max: 0xCDCA, face_min: 0xCDDA, faces: 0xCDB1 };
export const AE_METER_E143 = { job: 0x5058391C, state: 2620, record: 2060, buffers: 240, std: 52, cells: 196, grid: 200, black: 216,
  areas: 1296, area: { row: 10, gains: 180, sums: 188 }, zoom: 1762, offset: 1772, spots: 1964,
  movie: { mode: 0x5059A54A, size: 0x5059A579, pick: 0x50569E4E, kind: 0x5056B7C9, row: 0x5056C663, on: 0x506E6475, group: 0x62A91D30 },
  place: { fn: 0x5059880D, at: 20, mode: 0x50599F20, spot: 0x50599F61, user: 0x62ABDB38 } };
export const AE_LOOP_E143 = { state: 0x62ABD78A, lock: 0x62ABD9C0 };
export const AE_SMOOTH_E143 = { filter: 0x5058A892, reset: 0x5058A79C, set: 0x5058A867, state: 0x62ABD0A4, ctx: 0x5058890E, ctx_size: 140, fill: 0x50596D19,
  movie: 70, mode: 13, other: 0x50588847, other_at: 21, same: 501 };
export const ANIMATION_END_E143 = 0x9AC9;
export const IIC_WAITS_E143 = [0x5004CBF6];
export const TOUCH_ARGS_E143 = { write_len: { sp: 20 }, read_len: { reg: 'a1' }, read_addr: ['d1'] };
export const FACE_COLOUR_SET_E143 = 0x501E061A;
export const SHOOTING_E143 = { start: 0x50AE1124, end: 0x50AD7E8A, auto_through: 0x50ABD373 };
export const SHOTS_QUERY_E143 = 0x50419164;
export const CARD_DETECT_E143 = { table: 0xA33AF3D4, drives: 2 };
export const CARD_SLOTS_E143 = { port: 12, detect: { fn: 0x508B0221, switches: [0x1506, 0x1518], pins: [[0xA32C5314, 7], [0xA32C5318, 0]] },
  record: { mode: 1129, slot: 1130 } };
export const CARD_PROTECT_E143 = { fn: 0x508B01F7, pins: [[0xA32C5318, 5], [0xA32C5318, 6]], expander: [21, 22] };
export const DPC_E143 = { init: 0x50050279 };
export const AD_E143 = { init: 0x5004D3C3, configs: 0x60118724, table: 0xA32BFF10, count: 0xA32BFF14, irq: 319 };
export const STROBE_CHARGE_E143 = { init: 0x501AF518, id_word: 0x60042D6C, props: { fill: 0x501C20B0, table: 0x60350410, count: 122 } };
export const SIO_E143 = { tx_start: 0x5005DC03, rx_start: 0x5005DEF6, done: [0xA32C96B0, 0xA32C96DC], dispatch: 0x5005ED65, restart: 0xA32C9760, channels: 0xA32C9E48, map_init: 0x5005F0B2 };
export const BOOT_E143 = { key: 0xA32DAB30, stage: 0xA32DF1F4 };
// The sub-CPU's watchdog: its set (n << 10 into +0xdc of the SCPU window; src/fw/facts.mjs scpuWatchdog, D)
export const WATCHDOG_E143 = { set: 0x5000275E, word: 0x98E000DC };
export const SECTIONS_E143 = { loader: 0x50024E6B, switch: 0x50024E02, table: 0x60029B1C, copied: 0xA32DF1F8,
  ends: [0x60045E3A, 0x60045E42, 0x60045E7A, 0x60045E4A, 0x60045E6A, 0x60045E52, 0x60045E5A, 0x60045E72, 0x60045E62, 0x60045E83],
  head: [0x50000155, 0x50000178, 0x5000019B, 0x500001BA, 0x500001DC] };
// each section's load tier by the start tasks' waits (src/fw/facts.mjs sectionOrder, D); none names section 5
export const SECTION_TIERS_E143 = [0, 0, 0, 0, null, 1, 1, 2, 2, 2];
export const SECTION_SWITCH = [0x04, 0xa0, 0x01, 0xc0, null, 0xa0, null, 0xc1, null, 0x28, 0xff, 0x54, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x80, 0xf0, 0xf4];
export const SECTION_ROW = 12;
export const STORAGE_E143 = {
  init: 0x5088FC8D, tasks: [0x60042D42, 0x60042D2A], fileclbk: { entry: 0x5088FCFC, queue: 0x1F, busy: 0x62AE4CD0, reply: 0x508900C4 },
  fat_error: 48, nand: { access: 0x500022C2, area: [0x41A00000, 0x80000], read: 0x10200, write: 0x10100 },
  command: 0x508AD03C, command_fields: { code: 24, arg: 28, resp: 32, buffer: 48, count: 52, block: 56, status: 74 },
  album_init: 0x508B67E8, status: 0x508A8327, cflush: 0x508881FA,
  card_power: { send: 0x50059656, ret: 0x508B033C }, card_switch: null,
  names: { folder: 'OMSYS', file: 'P101', ext: 'JPG' },
};
export const STORAGE_LIB = {
  codes: { mount: 0x51, format: 0x55, dcf: 0xF0, number: 0x31 }, unformatted: 0xE08, card_out: 2, card_info: 0x12,
  fileif: { open: 0x10001, close: 0x10002, write: 0x10003, mkdir: 0x1000C }, drive: 'C',
  rec: { codes: { open: 0x32, reserve: 0xF1, write: 0x54, entry: 0x66, register: 0x33, cancel: 0x36 }, kind: 1 },
};
export const MEDIA_LIB = { mount: { unmounted: 0, mounted: 8, rec_end: 2, end: 8 }, switch_event: 0x02020000, cab: { closure: 28, fn: 16, format: 1 } };
export const RECORDER_E143 = { time: 0x5012B7CD };
export const DCF_COUNTS_E143 = 0xA33AA5B4;
export const ERASE_E143 = { object_delete: 0x503FD974, attribute: 0x503FDCB1, erase_all: 0x503FDAF6, unlock_all: 0x503FF28B, rating_erase: 0x5040263E };
export const PICTURE_EDIT_E143 = { lock: 0x503FDD97, share_set: 0x50400A78, share_get: 0x50400CB4, share_size: 1857 };
export const MEDIA_STATUS_E143 = 0x60360BEC;
export const MOUNT_STATE_E143 = 0x60360BFC;
export const REC_FILE_E143 = {
  exif: {
    init: 0x504298BD, cflush: 0x504298F6, template: 0x62A6C358, copy: 0x504298F9, size: 92252, time: 37800,
    date: { format: 0x5012BD20, code: 0x4200, copy: 0x50003843, original: 4089, created: 4109, modified: 1364 },
    tags: { make: 1480, model: 1504, zoom: 4228 }, crop: [40858, 40866], set: 0x5042992D,
  },
  init: 0x50539665,
  task: { id: 27, entry: 0x5053F1A4, flag: 0x60043182, queue: 0x6004324E, handled: 0x5053F20D },
  packet: {
    size: 316, post: 0x5053990F,
    fields: { pExifParam: 28, HandleTarget: 116, BuffAddr1: 144, BuffSize1: 148, HeaderSize: 184, Status: 208, Mode: 210,
      Media: 214, Media2: 216, RecordDevice: 218, ImgAspect: 299, Free: 302, FileType: 314, Command: 52, RecordMediaMode: 297 },
  },
  jpeg: {
    make_image: 0x50549B42, header: 41984,
    image: { record: null, addr: 188, size: 192 },
  },
  contexts: [0x62A8C4E4, 0x62A8C540], clock_set: 0x5012B7A7,
};
export const REC_IMAGE_E143 = {
  task: { id: 28, entry: 0x50541C45, queue: 0x60043250 },
  shared: { init: 0x5054DBE8, done: 0xA332CE59 },
  imgpro: [0x5048C3A0, 0x5048BA3A, 0x5050A6B2],
  reply: { fn: 0x5053984B, from: 0x5053F3C0 },
  alive: 0,
  settings: 0x500417DA,
  take: [[35217, 38074, 2], [38737, 38076, 2], [38769, 38078, 2], [38785, 38080, 2], [40401, 38086, 1], [12417, 38122, 1],
    [38017, 38037, 1, 6, 40209], [49169, 38008, 2], [17601, 38772, 1]],
  encode: { set_call: 0x50542C97, set: 0x50491C9F, run: 0x50542407, result: 0x50542CE1, release: 0x5054322E, id: 36, packet: 24 },
  iso: 0x50590CA6,
};
export const IMGPRO_UNIT_E143 = 0x9C600000;
export const DUAL_SLOT_E143 = { slot: { record: null, at: 313 }, addr: 168, size: 172, one: [37998, 38014, 38018], two: [38000, 38016, 38020],
  types: [37896, 37898] };
export const TAKE_REQUESTS_E143 = { api_post: 0x503EBE71, take_send: 0x502CE58C, control_post: 5, func29: { command: 29, param: 0x62A3F2BE },
  kind_at: 8, queue_at: 4, event: 0x04080032 };
export const TAKE_API_POST_E143 = 0x503EBE46, TAKE_SEND_E143 = 0x502CE57B, TAKE_CONTROL_40_E143 = 0x50417EFD;
export const TAKE_FUNC29_E143 = 0x503A05FB, TAKE_API_E143 = 0x50417CD9, TAKE_PACKET_KEEP_E143 = 0x503C275C;
export const TAKE_EVENT_POST_E143 = 0x503C3262, TAKE_REPLY_E143 = 0x502CE5E6, TAKE_MAIN_E143 = 0x503996C3;
export const TAKE_COMMANDS = { Idle: [0, 7], RdyTrig2Wait: [7, 11, 18] };
// TAKE's take-complete event (fact 'take_complete', src/fw/facts.mjs takeComplete; S-TAKECMPL): E143's values, and the
// two sites the rule reads at: StlEnd2's deferred post (0x503b41e1) and Standby's keep of the packet's queue word
// after its command 11 / 18 test (0x503b7901)
export const TAKE_COMPLETE_E143 = { event: 0x04080033, queue_at: 4 };
export const TAKE_COMPLETE_POST_E143 = 0x503B41E1, TAKE_COMPLETE_KEEP_E143 = 0x503B7901;
// TAKE_FOCUS's AF result (fact 'af_result', src/fw/facts.mjs afResult; S-AFRESULT): E143's codes, the AF library's
// result callback (0x509ad97d), its in-focus and not-in-focus publishes (0x509ade22, 0x509ade4c: `mov CODE,d0; clr
// d1; call`), the system's publish they call (0x50025088) and TAKE_FOCUS's result callback the function calls after
// them (0x509ad948, from 0x509aded9)
export const AF_RESULT_E143 = { ok: 0x04040024, ng: 0x04040025 };
export const AF_RESULT_CB_E143 = 0x509AD97D, AF_RESULT_OK_E143 = 0x509ADE22, AF_RESULT_NG_E143 = 0x509ADE4C;
export const AF_PUBLISH_E143 = 0x50025088, AF_TAKE_CB_E143 = 0x509AD948;
// Whether S1 runs an AF, the sequence parts' own focus-mode test (fact 'half_af', src/fw/facts.mjs halfAf; HALF_AF in
// src/lab/camapp.mjs): E143's ids (the property MODE_FOCUS, the store's MODE_FOCUS and its two star values,
// MODE_HALF_RELEASE_AF_SAF, MODE_HALF_RELEASE_AF_CAF, MODE_START_STAR_AF), the test (0x50ccef3c), its star-mode test
// (0x50bcacce) and the property getter the test calls (0x503ee3bf; its setting reads call 0x503c4ba8)
export const HALF_AF_E143 = { prop: 25, store: 25, star: [11, 12], saf: 1933, caf: 1934, star_start: 2092 };
export const HALF_AF_TEST_E143 = 0x50CCEF3C, HALF_AF_STAR_E143 = 0x50BCACCE, HALF_AF_PROP_GET_E143 = 0x503EE3BF;
// The touch shutter's two requests on a body whose shooting component does not run (fact 'touch_shoot',
// src/fw/facts.mjs touchShoot, which has the evidence; src/lab/camapp.mjs S-MOVAREA and S-RELSEQ): E143's
export const TOUCH_SHOOT_E143 = { exec: 0x50AF7CBE, area: { tra: 988, fn: 0x50BCD19D, object: 0x60362B4C, alloc: 0x50D9BA50 },
  gesture: { tra: 984, kind: 1 } };
// REC_IMAGE's take-free event for the still record request (fact 'take_free', src/fw/facts.mjs takeFree; S-TAKEFREE):
// E143's values (the request's command and the parameter block's HandleTarget and flag offsets), and the three sites
// the rule reads at: REC_MAIN's receive's 15-word copy of the parameter block (its store 0x50539c5f), the still
// handler's HandleTarget set (0x5053a339) and REC_IMAGE's publish (0x505421db, before 0x50542219's call of the module
// event post 0x50025095)
export const TAKE_FREE_E143 = { command: 16, handle_at: 8, flag_at: 86, event: 0x040800F0 };
export const TAKE_FREE_COPY_E143 = 0x50539C5F, TAKE_FREE_HANDLE_E143 = 0x5053A339, TAKE_FREE_POST_E143 = 0x505421DB;
export const MODULE_EVENT_POST_E143 = 0x50025095;
// REC_MAIN's receive of a request (fact 'rec_request', src/fw/facts.mjs recRequest; S-RECREQ for an HDR merge): E143's
// function that builds REC's packet from the requester's message, and its call of the queue receive with its return
export const REC_REQUEST_E143 = { build: 0x50539B9C, receive: 0x5054DD40, back: 0x50539BC1 };
// The wireless manager's request path as S-WIFIMNGR answers it (fact 'wifi_manager', src/fw/facts.mjs wifiManager,
// which has the evidence): E143's values
export const WIFI_MANAGER_E143 = { wait: 0x50A6BF22, ready: 0xA33EBF34, queue: 0x60043580, free: 0x50003090, ble_off: 0xA3212170 };
// The movie module's copy as S-MOVFRAMES writes it (fact 'movie_frames', src/fw/facts.mjs movieFrames; MOVFRAMES_E143
// in src/lab/camapp.mjs; docs/hle-gaps/4.3.md 4.3.47, 4.3.53): E143's values (the copy and its size, its one reader, the
// rate code's and the frame count's offsets in it, the movie module's mode byte's pointer, the rate getter's and the
// kind getter's word for each mode (the kind getter 0x5044d5f0, the request fill's +8: kind_form 'getter'), the +14's
// (the recorded rate of a mode that has one, else 0: its getter 0x5044d649) and its offset in the copy,
// api_movie's start after its post of TAKE_FUNC 30 and its stop at its post of 31), and the sites the rule reads at:
// the take job's set-up (0x5045c3fd), the copy's reader (0x5045c4bb), the rate getter (0x5044d53e), the movie time
// query's rate code conversion (0x5044949b) and its rate table's accessor (0x50447ca1, the doubles MOVIE_RATES at
// 0x60654934)
export const MOVIE_FRAMES_E143 = { copy: 0xA32ED128, size: 728, copy_out: 0x5045C4BB, code_at: 720, frames_at: 724, mode_ptr: 0xA32EC610,
  rates: [[1, 0xA32EC6A0], [2, 0xA32EC6A4], [3, 0xA32EC6A8], [4, 0xA32EC6AC], [7, 0xA32EC6B0], [8, 0xA32EC6B4]],
  kinds: [[1, 0xA32EC6D0], [2, 0xA32EC6D4], [3, 0xA32EC6D8], [4, 0xA32EC6DC], [7, 0xA32EC6E0], [8, 0xA32EC6E4]],
  kind_form: 'getter', speed: { at: 716, words: [[1, 0xA32EC6E8], [2, 0xA32EC6EC], [3, 0xA32EC6F0], [4, 0xA32EC6F4], [7, 0xA32EC6F8], [8, 0xA32EC6FC]] },
  started: 0x503F1AB8, stop: 0x503F1B80 };
// TAKE_FUNC's wait for a frame of the movie mode's live view as S-MOVZOOM ends it (fact 'movie_zoom', src/fw/facts.mjs
// movieZoom, which has the evidence): E143's values (the return of the wait's 1 ms delay, the byte it waits on)
export const MOVIE_ZOOM_E143 = { back: 0x503A7C4D, flag: 0x62A484A4 };
export const MOVIE_SETUP_E143 = 0x5045C3FD, MOVIE_COPY_OUT_E143 = 0x5045C4BB, MOVIE_RATE_GETTER_E143 = 0x5044D53E;
export const MOVIE_RATE_CODES_E143 = 0x5044949B, MOVIE_RATE_TABLE_E143 = 0x50447CA1;
// (the count's increment at each take job, 1 for every kind but 100, 4.3.47)
export const MOVIE_INCREMENT_E143 = 0x5044C310;
export const MOVIE_START_POST_E143 = 0x503F1AB8, MOVIE_STOP_POST_E143 = 0x503F1B80;
// The movie's time left counted down while recording as S-MOVLEFT runs it (fact 'movie_left', src/fw/facts.mjs
// movieLeft; MOVLEFT_E143 in src/lab/camapp.mjs; docs/hle-gaps/4.3.md 4.3.65, 4.3.77): E143's values (the recording
// byte's offset in the movie module's copy and the value a recording's start gives it, the audio record's once-a-second
// callback, that record and the remain words, and the highest recorded rate at which the movie file's step 0x5045a933
// takes the seconds in the callback's place, 4.3.82), and the two sites the rule reads at beside movieFrames': the
// callback (0x50431c01) and the recording byte's setter (0x5044be0f)
export const MOVIE_LEFT_E143 = { rec_at: 711, rec: 3, second: 0x50431C01, record: 0xA32E22C0, words: [0xA32ED404, 0xA32ED408], file_to: 0 };
// The time code of a recording as S-MOVFRAMES runs it (fact 'movie_timecode', src/fw/facts.mjs movieTimecode;
// docs/hle-gaps/4.3.md 4.3.82): E143's values (the movie module's functions for a recording's start, each frame and its
// end, the raw count's word, and the highest recorded rate they count at), and the file writer's frame function, whose
// count of the raw word the rule reads
export const MOVIE_TIMECODE_E143 = { begin: 0x5044EFA6, update: 0x5044EEE3, end: 0x5044F02B, raw: 0xA32EC7BC, to: 0 };
export const MOVIE_FRAME_FILE_E143 = 0x50449C20;
export const MOVIE_SECOND_E143 = 0x50431C01, MOVIE_REC_SET_E143 = 0x5044BE0F;
// The movie recorder's file as S-MOVFILE makes it (fact 'movie_file', src/fw/facts.mjs movieFile, which has the
// evidence; src/lab/camapp.mjs movfile_run; docs/hle-gaps/4.3.md 4.3.81): E143's values, and the sites the rule reads
// at (the file's opening is open's; the start's byte stores from 0x5052d06f on, the drive's 12 bytes on; the stop's
// completion from its frames' minimum on, 0x5052d47a; the fnode's fill; the settings the movie module collects,
// 0x504648aa; the time code's store as it is copied, 0x5044f290, and the drop frame byte's getter 0x5044d6ad)
export const MOVIE_FILE_E143 = { open: 0x5052EF51, index: 0xA32FC102, drive: 0xA32FC103, block: 0xA32F7600, fill: 0x50876993, remove: 0x50895796, kind: 4,
  least: [[23, 27, 5], [24, 27, 27], [25, 27, 5], [30, 33, 6], [50, 51, 9], [60, 63, 11]],
  tc: { store: 0xA32EC7C0, drop: 0xA32EC704 }, settings: { mode: 61473, size: 61489, slot: 21201 } };
export const MOVIE_DRIVE_E143 = 0x5052D06F, MOVIE_LEAST_E143 = 0x5052D47A, MOVIE_SETTINGS_E143 = 0x504648AA;
export const MOVIE_TC_E143 = 0x5044F290, MOVIE_DROP_E143 = 0x5044D6AD;
// the query's rate codes in their order (its index into the rate table) and the table's doubles (E143's, D)
export const MOVIE_RATE_CODES = [23, 24, 25, 30, 50, 60], MOVIE_RATES = [23.97602, 24, 25, 29.97, 50, 59.94];
export const TAKE_EXPOSURE_E143 = { record: { size: 96, fill: 0x503BF619, flags: 0x40000000, reads: [[41002, 6], [41034, 8], [41018, 10], [41082, 12]] },
  range: { fn: 0x50599812, low: 38166, high: 38168 }, copy: [[6, 38164], [8, 38172], [10, 38178], [56, 38170], [60, 38180], [58, 38176]] };
export const TAKE_COPY_E143 = 0x503BCDAC, TAKE_FILL_E143 = 0x503BBD26;
export const TAKE_SHOT_E143 = { alloc: 0x5040F43A, free: 0x5040F52E, kind: { setting: 49698, value: 2 }, take: { alloc: 0x503AF59E, free: 0x503AF80B },
  record: { fn: 0x503AFC3E, table: 0x62A494A4, entry: 32, ids: 116, flag: 4, at: 20 } };
export const TAKE_FILLS_E143 = { context: 0x62A4A358, packet: 0x62A4A350,
  mode: { build: 0x503C28C7, bytes: 0x62A4CE68, copy: 0x503C4509, record: 0x62A4CE80, standby: 0x503B09DD },
  ring: { get: 0x503BAEB6, free: 0x503BAF23 }, record: { fn: 0x503BBA51, modes: [0x62A4B190, 0x62A4B1BC] },
  take: { capture: 0x503BCAA2, key: 0x503BAA2D, count: 0x62A4AF68, after: 0x503BC4FE },
  pic: { fn: 0x503BCD51, mode: 3122, af: 0x509B08F0, crop: [40858, 40866], lens: 0x503BD137, third: 0x503BD1FA },
  strobe: { request: 0x503B8126, at: 3144, status: 3140, decision: 0x501BC976, props: { fill: 0x501C20B0, table: 0x60350410, count: 122 } } };
// CPU 3's MDET_DL and the subject frames as src/lab/mdet.mjs and subject.mjs run them (facts 'mdet' and 'subject',
// src/fw/facts.mjs mdetFacts; E143's values are its entry's in src/fw/models.mjs, with their evidence): the E143
// functions the rule takes at their places (fns), and the instructions it reads an operand of (words: the
// instruction, its opcode bytes). src/lab/mdet.mjs names them too, for the port
export const MDET_E143 = {
  setter: 0x50839EDE, poster: 0x5080AD65, post_fn: 0x5080AEC7, setting: 0x5039AC95, aspect: 0x5083A368, active: 0x50839ED0,
  address: 0x50534DD1, learn: 0x5080CA14, object: 0x5100D08D, kinds: 5,
  api: { change_mode: 0x5080A79A, offer: 0x5080A912 }, post: { done: 0x5080AEE5, busy: 0x5080ADE0 },
  tasks: [['MDET_DL_REQ', 0x5080BAE8], ['MDET_DL_LDL', 0x5080C8A1], ['MDET_E_SEND_CPU3', 0x50800FE2], ['MDET_CALC_MAIN_CPU3', 0x50800B03],
    ['MDET_PDT_CPU3', 0x50842033], ['MDET_TRC_CPU3', 0x50848822]],
  events: { laf_init: 0x50802B6D, laf_start: 0x50802C2D, laf_start_request: 0x50802CED, laf_end: 0x50802DA5,
    laf_end_request: 0x50802E65, laf_end_frame: 0x50802F1D, laf_moving_object_detect: 0x50802FDD,
    laf_chase_object_trc_e1: 0x5080309D, laf_end_wait_clear: 0x508033F5, laf_start_still: 0x508034AD,
    laf_end_still: 0x5080356D, ems2_info_clear: 0x508251D2 },
  posts: { pdt_dispatch: 0x50841EDD, trc_dispatch: 0x508486C6 },
  init: [0x50855239, 0x507F9C18, 0x507FBDD9], fcs_init: [0x509748D7, 0x508C70C0, 0x5099CBD9],
  observe: { end_frame_calc: 0x50825B54, exec_trace: 0x50825CEB, internal_start: 0x50835002, offer_data: 0x50829B5E },
  take: 0x506D98ED, source: 0x506D9101, lv_kind: 0x506D93D0, mode_set: 0x503A47AE, irq_handler: 0x507F6ABD, writer: 0x5083A766,
  prop_read: 0x500417DA, up_face: 0x50025747, aspect_code: 0x5100D469, state: 0x5100DFBC,
  transform: { index: 0x500258E8, device: 0x500258D4, row: 0x50025931 },
  words: {
    req: [0x5080BB09, 0xAC], fcs_movie: [0x5080C304, 0xA8], ldl: [0x5080C8B7, 0xAC], dml_free: [0x5080C93A, 0xAC], e_send: [0x50801316, 0xAC],
    pdt: [0x50842051, 0xAC], trc: [0x50848840, 0xAC], nested: [0x5083A9D2, 0xAC], queue: [0x50800B1F, 0xAC],
    cpu3_deferred: [0x500502A6, 0xD0], cpu3_handlers: [0x500094B0, 0xDC],
    area: [0x508375F3, 0xAD], candidates: [0x508375DC, 0xA8], tracking: [0x506E6ABA, 0xA8], tracking_seen: [0x5083942E, 0xA9],
    main_state: [0x508231A1, 0x82], cb_record: [0x506E691B, 0x88], ctx: [0x502CD07B, 0x81],
    laf_mode: [0x503A425B, 0x83], laf_wait: [0x50801C63, 0xAC], target: [0x508C33F4, 0xDF], transform: [0x5100D799, 0xDC],
  },
};
export const AF_MKNT_E143 = 0x509B08F0;
export const BROKER_E143 = 0x502A48B6;
export const FUNC_DIRECT_E143 = 0x51068E37;
export const dramSize = ({ banks: [[base, size, count]] }) => cached(base) + size * count - 0x60000000;
export const COMPONENT_GETTER_E143 = 0x50D7570B;
export const STILL_CONVERT_E143 = 0x50ACC981, STILL_WRAPPER_E143 = 0x50ACF1FA;
export const STILL_E143 = { convert: STILL_CONVERT_E143, focal: { at: 148, size: 4 }, iso: { at: 100, size: 4 } };
export const INDEX_RECORD_E143 = 76;
export const ENLARGE_CONVERT_E143 = 0x50B6F751, ENLARGE_STATUS_E143 = 56;
export const ZOOM_STEPS_E143 = { table: 0x60E636D8, rows: 6 };
export const AE_INTERP = 0x50563138, AE_INIT_E143 = 0x50560B29;
export const FRAME_PERIOD_E143 = { tft: { vtotal: 0x501D8ABA, word: 0xA32DB47C }, evf: { vtotal: 0x50023BAB, word: 0xA32DB428 } };
export const HW_TIMER_INIT_E143 = 0x500642DD, HW_TIMER_PTR_E143 = 0xA32CA47C;
export const K_CRT_CALL_E143 = 0x5005A6CB, K_CRT_134D_E143 = 0x3FFE134D;
export const TAKE_FRAME_E143 = 0x5039F583, FRAME_MODE_SET_E143 = 0x500256D9;
export const AF_UPLOAD_E143 = 0x500257CE;
export const PROP_DEVICE_SITES_E143 = [0x503EFF61, 0x50B76DBE];
export const EVF_PROP_VALUE = 8;
export const API_SEND_RETURN_E143 = 0x503EBA07;
export const API_TARGETS_E143 = { XTC_APP_EXEC: 0, PLAY_EXEC: 3, TFT_EXEC: 4, TAKE_EXEC: 6, REC_EXEC_MAIN: 12,
  FILECLBK_UEXEC: 14, ADJ_SLF_EXEC: 33, BC_EXEC: 34, UI_OUT_EXEC: 39, LENS_EXEC: 18, ADJ_EXEC: 24, TAKE_FUNC: 25,
  ZOOM_EXEC: 26, FCS_EXEC: 27, PWR_EXEC: 28, AUD_EXEC: 37, LENS_COMMAND: 40, MOVE_MAIN: 41, C3D: 42 };
// the targets E143's table gives API_DUMMY (queue 5, whose place API_DUMMY_TARGET holds on every body) and some bodies'
// a module queue (src/fw/facts.mjs moreModuleQueues)
export const API_TARGETS_MORE = { CATEGORY_MAIN: 38, LOGGER_MAIN: 43 }, API_DUMMY_TARGET = 1;
export const PC_PD_NAME = 'PC_PD_CMD_EXEC';
export const PLAY_TASK_NAMES = ['PLAY_MAIN', 'PLAY_LOAD', 'PLAY_IMAGE', 'PLAY_SOUND', 'PLAY_DECODE', 'PLAY_LOADDRAW'];
export const PLAY_TASKS_E143 = [[0x60042D58, 'PLAY_MAIN'], [0x60042D56, 'PLAY_LOAD'], [0x60042D54, 'PLAY_IMAGE'], [0x60042D5A, 'PLAY_SOUND'],
  [0x60042E12, 'PLAY_DECODE'], [0x60042E14, 'PLAY_LOADDRAW']];
export const PLAY_DECODE_E143 = {
  issue: 0x5048F331, issue_from: [0x518B4476, 0x518B4792], wait: 0x5048F6E4, wait_from: [0x518B4484, 0x518B47A0],
  request: { src: 0, format: 8, width: 12, height: 14, area_width: 16, area_height: 18, work: 28, bytes: 36 },
  dest: { addr: 0, format: 8, pitch: 10, width: 12, height: 14, x: 16, y: 18 },
};
export const REACTIVE_VT_E143 = { camera: 0x60EF0B88, still: 0x60EF81D0 };
export const PLAY_ISSUE_E143 = PLAY_DECODE_E143.issue, PLAY_DHT_E143 = 0x60626338;
export const SHOOT_HIST_E143 = { event: 944, off: 64,
  osd: { queue_word: 0x60043698, check: 0x51015E30, draw: 0x51015F9A, done: 0x5101608A, series: 68, masks: 60 } };
