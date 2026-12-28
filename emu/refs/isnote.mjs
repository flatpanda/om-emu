// The body image stabiliser's record in a picture's maker note: tag 0x1600 of the FocusInfo IFD (0x2050), which the
// camera's IS driver writes (docs/hle-gaps/4.7.md 4.7.73). Read by the layouts of the firmware's writer (E143
// 0x5013c5e5 an ordinary picture, 0x5013cc71 a High Res Shot on a tripod, 0x5013cdd5 a handheld one) and of its own
// printer (0x5014a7c8), whose names these are; D. Byte 0 is the layout's version, and E146's and E147's records have
// the same places under other numbers. Every word is little-endian; the words' units and most of their meanings are ?.
//   isRecord(bytes)          -> {model, bytes}: the Exif Model and tag 0x1600 of a JPEG or an ORF; null for a file
//                               without the tag; throws by name on another file or a broken IFD
//   readIsRecord(b, model)   -> {version, kind, fields: [name, value], frames: [[name, value]...], tail, notes}
import { jpegSegments } from './exif.mjs';

const EXIF_IFD = 0x8769, MAKER_NOTE = 0x927C, MODEL = 0x110, FOCUS_INFO = 0x2050, IS_RECORD = 0x1600;
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 13: 4 };
const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
// The maker note's own IFD by its heading: the bytes before it. Its offsets count from the note's start
const NOTES = [['OM SYSTEM\0', 16], ['OLYMPUS\0', 12]];

export function isRecord(b) {
  let base = 0;
  if (b[0] === 0xFF && b[1] === 0xD8) {
    const s = jpegSegments(b).find((x) => x.marker === 0xE1 && ascii(b, x.at + 4, 5) === 'Exif\0');
    if (!s) return null;
    base = s.at + 10;
  } else if (!['IIRO', 'IIRS', 'II*\0'].includes(ascii(b, 0, 4))) throw new Error('isRecord: neither a JPEG nor an ORF');
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const need = (at, n, what) => { if (at < 0 || at + n > b.length) throw new Error(`isRecord: ${what} lies outside the file`); return at; };
  if (ascii(b, base, 2) !== 'II') throw new Error('isRecord: an Exif block that is not little-endian');
  // an IFD at `at`, its offsets from `from`: tag -> {at, n}, n in bytes
  const ifd = (at, from, what) => {
    const r = new Map(), n = v.getUint16(need(at, 2, what), true);
    need(at + 2, 12 * n, what);
    for (let e = at + 2; e < at + 2 + 12 * n; e += 12) {
      const size = (SIZE[v.getUint16(e + 2, true)] ?? 0) * v.getUint32(e + 4, true);
      r.set(v.getUint16(e, true), { at: size <= 4 ? e + 8 : from + v.getUint32(e + 8, true), n: size });
    }
    return r;
  };
  const link = (d, tag) => v.getUint32(need(d.get(tag).at, 4, `the pointer of tag 0x${tag.toString(16)}`), true);
  const i0 = ifd(base + v.getUint32(need(base + 4, 4, 'the first IFD\'s offset'), true), base, 'the first IFD');
  const m = i0.get(MODEL), model = m ? ascii(b, need(m.at, m.n, 'the Model'), m.n).replace(/\0[\s\S]*$/, '').trim() : '';
  if (!i0.has(EXIF_IFD)) return null;
  const note = ifd(base + link(i0, EXIF_IFD), base, 'the Exif IFD').get(MAKER_NOTE);
  const head = note && NOTES.find(([h]) => ascii(b, note.at, h.length) === h);
  if (!head) return null;
  const mn = ifd(note.at + head[1], note.at, 'the maker note\'s IFD');
  if (!mn.has(FOCUS_INFO)) return null;
  const rec = ifd(note.at + link(mn, FOCUS_INFO), note.at, 'the FocusInfo IFD').get(IS_RECORD);
  return rec ? { model, bytes: b.slice(need(rec.at, rec.n, 'tag 0x1600'), rec.at + rec.n) } : null;
}

// Layouts: "NAME" a u16, "NAME:1" a byte, "NAME:s" a signed byte, "NAME:4" a u32
const L = (s) => s.trim().split(/\s+/).map((x) => { const [name, t = '2'] = x.split(':'); return { name, size: t === 's' ? 1 : +t, signed: t === 's' }; });
const ORDINARY = L(`IS_EXIF_VER:1 SUB_CPU_FW_VER ANTI_SHAKE_MODE:1 STATUS1 STATUS2 OPT_PARAM OBJ_MAG CHANNEL:1 ANALOG_POWER_TIME
  BASIC_POSITION STILL_START_STATUS:1 ACC_THERMISTOR TEMPERATURE_YAW TEMPERATURE_PITCH TEMPERATURE_ROLL ZERO_YAW ZERO_PITCH
  ZERO_ROLL LAST_ZERO_TEMP_YAW LAST_ZERO_TEMP_PITCH LAST_ZERO_TEMP_ROLL LAST_ZERO_YAW LAST_ZERO_PITCH LAST_ZERO_ROLL
  ZERO_TBL_TEMP_YAW_LOW ZERO_TBL_TEMP_YAW_HIGH ZERO_TBL_TEMP_PITCH_LOW ZERO_TBL_TEMP_PITCH_HIGH ZERO_TBL_TEMP_ROLL_LOW
  ZERO_TBL_TEMP_ROLL_HIGH MOVE_STEP_MAX_YAW MOVE_STEP_MIN_YAW MOVE_STEP_MAX_PITCH MOVE_STEP_MIN_PITCH MOVE_STEP_MAX_ROLL
  MOVE_STEP_MIN_ROLL INITIAL_MODE:1 START_Y START_X1 START_X2 CURRENT_POS_Y CURRENT_POS_X1 CURRENT_POS_X2 STAB_MIN_Y
  STAB_MAX_Y STAB_MIN_X1 STAB_MAX_X1 STAB_MIN_X2 STAB_MAX_X2 MAX_DEFLECTION_Y MIN_DEFLECTION_Y MAX_DEFLECTION_X1
  MIN_DEFLECTION_X1 MAX_DEFLECTION_X2 MIN_DEFLECTION_X2 STAB_REM_COR_X_ABS_MAX STAB_REM_COR_Y_ABS_MAX
  STAB_REM_COR_R_ABS_MAX SHIFT_MODE SHIFT_START_SPEED_X SHIFT_START_SPEED_Y SHIFT_MAX_X SHIFT_MIN_X SHIFT_MAX_Y SHIFT_MIN_Y
  HPF_SLOPE_X HPF_SLOPE_Y RESERVE RESERVE RESERVE RESERVE RESERVE RESERVE ANG_VEL_YAW ANG_VEL_PITCH ANG_VEL_EXPOSE_YAW
  ANG_VEL_EXPOSE_PITCH ANG_VEL_EXPOSE_ROLL TEMP_CORRECT_YAW TEMP_CORRECT_PITCH TEMP_CORRECT_ROLL HPF_YAW:1 HPF_PITCH:1
  HPF_ROLL:1 HPF_RESET_TIME_YAW HPF_RESET_TIME_PITCH HPF_RESET_TIME_ROLL PAN_STATUS:1 PAN_TV B_IS_CONT RATIO_BODY_YAW:1
  RATIO_LENS_YAW:1 RATIO_BODY_PITCH:1 RATIO_LENS_PITCH:1 OFFSET_YAW:1 OFFSET_PITCH:1 L_IS_EXIF0 L_IS_EXIF2 L_IS_EXIF3
  L_IS_EXIF4 L_IS_EXIF5 L_IS_EXIF6 L_IS_EXIF7 L_IS_EXIF8 L_IS_EXIF9 L_IS_EXIF10 L_IS_EXIF11`);
const HEAD = L('IS_EXIF_VER:1 SUB_CPU_FW_VER ANTI_SHAKE_MODE:1 ANALOG_POWER_TIME HALL_GAIN_Y HALL_GAIN_X1 HALL_GAIN_X2');
const TRIPOD = L(`STATUS1 STATUS2 START_Y START_X1 START_X2 MAX_DEFLECTION_Y:s MIN_DEFLECTION_Y:s MAX_DEFLECTION_X1:s
  MIN_DEFLECTION_X1:s MAX_DEFLECTION_X2:s MIN_DEFLECTION_X2:s`);
const HANDHELD = L(`STATUS1 STATUS2 SHIFT_MODE MOVE_STEP_MAX_YAW MOVE_STEP_MIN_YAW MOVE_STEP_MAX_PITCH MOVE_STEP_MIN_PITCH
  MOVE_STEP_MAX_ROLL MOVE_STEP_MIN_ROLL STAB_REM_COR_X STAB_REM_COR_Y STAB_REM_COR_R MAX_DEFLECTION_Y MIN_DEFLECTION_Y
  MAX_DEFLECTION_X1 MIN_DEFLECTION_X1 MAX_DEFLECTION_X2 MIN_DEFLECTION_X2 L_IS_STATUS:4 L_MAX_YAW L_MIN_YAW L_MAX_PITCH
  L_MIN_PITCH L_MAX_DEFLECTION_X:s L_MIN_DEFLECTION_X:s L_MAX_DEFLECTION_Y:s L_MIN_DEFLECTION_Y:s`);
const TAIL = L('B_IS_CONT RATIO_BODY_YAW:1 RATIO_LENS_YAW:1 RATIO_BODY_PITCH:1 RATIO_LENS_PITCH:1 OFFSET_YAW:1 OFFSET_PITCH:1');
// The versions read of the bodies' writers: E143's 15, 6 and 7, E146's and E147's 13, 11 and 12. The tripod's 6 is
// E134's, E139's, E144's and E148's too, and so is the handheld one's 7, with a frame count by body (`cmp` before the
// tail: E143 0x5013ce19). E148's writer closes the record at its twelfth frame, its table of moves is for sixteen: ?
const KINDS = { 15: 'ordinary', 13: 'ordinary', 6: 'tripod', 11: 'tripod', 7: 'handheld', 12: 'handheld' };
const HAND_FRAMES = { 'OM-1': 12, 'E-M1X': 16, 'E-M1MarkIII': 16, 'OM-5': 16 };

// What the writers leave out, which the record does not say (the notes; D):
// - with no stabiliser record of the lens's own (the driver's pointer +24 is 0, as with the 12-40) an ordinary record
//   ends before B_IS_CONT (E143 0x5013cb8e..0x5013cb91, E146 0x5013d5b4..0x5013d5b7, E147 0x50147437), and a handheld
//   frame before L_IS_STATUS, by the way out that skips the tail too (E143 0x5013cfcc..0x5013cfd1, E146
//   0x5013da3d..0x5013da40, E147 0x501478c0..0x501478c5)
// - with no panning data E143's ordinary writer leaves PAN_STATUS and PAN_TV out and goes on in their place
//   (0x5013cb70..0x5013cb78); E146's and E147's write zeros there (0x5013d5a0, 0x50147423), so version 13 has no gap
const NO_LENS = 'only for a lens with a stabiliser record of its own; without one the camera leaves them out, the values shown are not its own, and the record does not say so';
const NOTES_OF = {
  15: ['with no panning data the camera leaves PAN_STATUS and PAN_TV out, and what is behind them stands 3 bytes earlier than read here; the record does not say so'],
  ordinary: [`the fields from B_IS_CONT on (RATIO_*, OFFSET_*, L_IS_EXIF*) are written ${NO_LENS}`],
  handheld: [`the fields L_* of each frame and those behind the last frame (B_IS_CONT, RATIO_*, OFFSET_*) are written ${NO_LENS}`],
  tripod: [],
};

export function readIsRecord(b, model = '') {
  const version = b[0], kind = KINDS[version], v = new DataView(b.buffer, b.byteOffset, b.length);
  if (!kind) throw new Error(`readIsRecord: the record's version ${version} is not one whose layout was read (${Object.keys(KINDS).join(', ')})`);
  const notes = [...(NOTES_OF[version] ?? []), ...NOTES_OF[kind]];
  let at = 0;
  const take = (layout) => layout.map(({ name, size, signed }) => {
    if (at + size > b.length) throw new Error(`readIsRecord: ${name} at ${at} lies outside the record's ${b.length} bytes`);
    const x = size === 4 ? v.getUint32(at, true) : size === 2 ? v.getUint16(at, true) : signed ? v.getInt8(at) : b[at];
    at += size;
    return [name, x];
  });
  if (kind === 'ordinary') return { version, kind, fields: take(ORDINARY), frames: [], tail: [], notes };
  const count = kind === 'tripod' ? 8 : version === 12 ? 12 : HAND_FRAMES[model];
  if (!count) throw new Error(`readIsRecord: how many frames a handheld record of the version ${version} has on "${model}" is not known`);
  const fields = take(HEAD), frames = Array.from({ length: count }, () => take(kind === 'tripod' ? TRIPOD : HANDHELD));
  return { version, kind, fields, frames, tail: kind === 'handheld' ? take(TAIL) : [], notes };
}
