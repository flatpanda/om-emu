// The rules of facts.mjs for taking a picture or a movie: TAKE's requests and fills, REC_IMAGE, REC_FILE, the recorder.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import {
  AF_MKNT_E143, AF_PUBLISH_E143, AF_RESULT_CB_E143, AF_RESULT_NG_E143, AF_RESULT_OK_E143, AF_TAKE_CB_E143,
  HALF_AF_PROP_GET_E143, HALF_AF_STAR_E143, HALF_AF_TEST_E143, IMGPRO_UNIT_E143, MODULE_EVENT_POST_E143,
  MOVIE_COPY_OUT_E143, MOVIE_DRIVE_E143, MOVIE_DROP_E143, MOVIE_FILE_E143, MOVIE_FRAME_FILE_E143,
  MOVIE_INCREMENT_E143, MOVIE_LEAST_E143, MOVIE_RATES, MOVIE_RATE_CODES, MOVIE_RATE_CODES_E143,
  MOVIE_RATE_GETTER_E143, MOVIE_RATE_TABLE_E143, MOVIE_REC_SET_E143, MOVIE_SECOND_E143, MOVIE_SETTINGS_E143,
  MOVIE_SETUP_E143, MOVIE_START_POST_E143, MOVIE_STOP_POST_E143, MOVIE_TC_E143, MOVIE_TIMECODE_E143, STORAGE_LIB,
  TAKE_API_E143, TAKE_API_POST_E143, TAKE_COMMANDS, TAKE_COMPLETE_KEEP_E143, TAKE_COMPLETE_POST_E143,
  TAKE_CONTROL_40_E143, TAKE_COPY_E143, TAKE_EVENT_POST_E143, TAKE_FILL_E143, TAKE_FREE_COPY_E143, TAKE_FREE_E143,
  TAKE_FREE_HANDLE_E143, TAKE_FREE_POST_E143, TAKE_FUNC29_E143, TAKE_MAIN_E143, TAKE_PACKET_KEEP_E143,
  TAKE_REPLY_E143, TAKE_SEND_E143,
} from './facts-const.mjs';
import {
  EXIF_TAG_TYPES, REC_ALLOC_GAP, REC_BIND, REC_BUILD, REC_CALLS, REC_CALL_WALK, REC_DUMP_SPAN, REC_EXEC_SPAN,
  REC_SPAN, REC_TAG_SPAN, bytesAt, callAt, callScan, callsTo, entryOf, findBytes, findString, halfLoads, hasString,
  imageBase, isRet, le32, loadsOf, oneAt, recorder, runsTo, taskRows, wordsOf,
} from './facts-scan.mjs';

// REC_FILE's task natively (fact 'rec_file', src/lab/rec.mjs; docs/hle-gaps/4.8.md 4.8.10): the EXIF module's template,
// REC's module init, REC_FILE's task and the packet REC_IMAGE posts it, REC_IMAGE's rec_jpeg_exec with the image
// pipeline's seams, and REC_FILE's file contexts, read at the port's place of E143's CPU 0 kcb (KCB0_E143). D on E143
// (REC_FILE_E143: the values src/lab/rec.mjs gave by hand before the rule) unless tagged:
// - REC's functions by their traces: REC keeps a table of {name, id} pairs that opens {"ERROR TRACE ID", 1},
//   {"rec_main", 2} (E143 0x506bdb88; another module's table opens with the same string, E146 0x50a00f3c, X), and a
//   trace call loads `or K,d0; ...; mov (id - 1) << 16 | line,d1` (rec_jpeg_exec 0x505497f6: K 0x31000000,
//   0x00880069, its id 0x89).
//   K 0x31000000 in rec_jpeg_exec, rec_jpeg_make_image and rec_file_record, at their entries, 0x10020000 in "REC
//   post_msg" (0x50539943); each is the function that holds its trace (0x505497e5, 0x50549b42, 0x5053fec0,
//   0x5053990f; one each on E146 and E147, X; that the code is the id less one is X on these, not read in the call)
// - task {id, entry, flag, queue, handled}: REC_FILE receives its queue with the file name "rec_file.c", `movhu
//   (Q),d0; mov a2,a0; exth d0; mov SIZE,d1; mov "rec_file.c",a1; call; cmp 0,d0; bne; mov a2,a0; call H` (0x5053f1eb,
//   the one such receive), handled H's return (0x5053f20d), packet.size SIZE (316); the task, the static task
//   (taskRows) that runs to it (27, 0x5053f1a4); right before its entry the init that binds the queue to its flag,
//   `movhu (Q),d0; movhu (F),d1; exth d0; exth d1; mov 2,a0; call; clr d0; ret` (0x5053f189), flag F; init, REC's
//   module init, the one caller of that bind (0x50539665, the call 0x5053967f)
// - packet.post: "REC post_msg"'s function, which a load of Q outside REC_FILE's own leads to (REC_IMAGE's posts
//   0x50541f16 and 0x50542359; the object-name list's load leads to a print, 0x50002f6d)
// - packet.fields: by the packet dump (the function that loads the field name "pExifParam ", 0x50541561): each field
//   is read and its padded name loaded before the call that prints them, `mov`, `movhu` or `movbu` to d0 from a3, the
//   packet, a2, a3 + N (`mov N,a2; add a3,a2`), or a1, the record a3 points at once moved past the packet's fields
//   (`add P,a3; mov (a3),a1`: E146 and E147, after a return a conditional branch skips, X); the fields the lab writes
//   or reads with their widths, which must lie in the packet; and Command (4 bytes, +52; E146 and E147 +36), which
//   REC_MAIN copies from the requester's message and dispatches on, the still's handler being Command 16's case (D on
//   the three: its jump table's entry 16, for the request's Mode 4113, the handler that sets Mode 4097), and which
//   rec_ImgPro_CreateParam's extension reads for the size of its first buffer (S-RECREQ gives it 16; this version's
//   dump only: the other versions' rules do not read it); and RecordMediaMode (1 byte, +297; E146 and E147 +267), the
//   save mode REC_MAIN copies from the request and REC_FILE's double-slot test reads (0x5053dcf8; S-RECREQ gives it
//   the setting's value, docs/hle-gaps/4.8.md 4.8.14; this version's dump only too)
// - jpeg: make_image (S-JPEGENC) by its trace; rec_jpeg_exec by its trace too, read as the form but not given since
//   2026-11-11 (no stand-in reads it: REC_IMAGE's task runs it); header, the size rec_jpeg_exec clears before the
//   encode, the
//   first `mov H,d1` below 0x10000 in it (41984, 0x5054986f), its next call the header clear (0x5054c982), whose first
//   call into the image is the image engine's fill (0x5048ee61, its return 0x5054c9da: read as the form, not given,
//   since the imgpro unit runs the fill natively and no stand-in reads it, 2026-11-11); image: the dump's Addr and
//   Size, in the packet on E143 (188 and 192, record null), in the record on E146 and E147 (8 and 12; X: rec_jpeg_exec
//   stores the buffer there and reads the size from there after the header maker), with the record's init, the
//   function that ends `mov 1,d0; movbu d0,(48,a2); mov a2,(P,a3); ret` after clearing N bytes, `mov N,d1` (E146
//   0x5052b008, 52 bytes; REC_IMAGE calls it with a record on its stack, 0x5051ee45, D): {record: {init, bytes, at: P}}
// - contexts: rec_file_record's (by its trace) file contexts for Media 0 and Media 1 (the drive: the second where
//   Media is 1; not Media2's, as said before 2026-11-11), `movhu (Media,a3),d0; mov C0,a2; cmp 1,d0; bne; mov C1,a2`
//   (0x5053ff29)
// - exif: the template's copy, `mov T,a1; mov -N,d1; setlb; mov (a1),d0; inc4 a1; mov d0,(a0); inc4 a0; inc d1; lne;
//   retf` (0x504298f9; size 4N, 92252), right after the template init's `call cflush; ret` (cflush its return,
//   0x504298f6), a function that loads T into a0 first and that the module init `call; clr d0; ret` right before it
//   calls (init 0x504298bd); the EXIF set's dates, `add DTO,a2; add TIME,d3; mov a2,a0; mov d3,a1; mov CODE,d0; call
//   FORMAT`, then DTO copied twice, `mov (..,sp),a0; mov a2,a1; add TO,a0; call COPY` (0x5042c16a: time 37800, code
//   0x4200, original 4089, created 4109, modified 1364); tags: the EXIF module's tag table ({u16 tag, u16 type, u32
//   bytes, u32 offset}, the entries around DateTime's {0x0132, 2, 20}, body 0x6058e0): Make's, Model's and
//   DigitalZoomRatio's offsets, its three dates the date set's; crop, the crop areas of a JPEG and a RAW, `cmp 3,d0;
//   bne; mov (..,sp),a0; add RAW,a0; bra; mov (..,sp),a0; add JPEG,a0; movhu (a0),d0; movhu (4,a0),d1` after the
//   FileType's read (0x5053efd4 and 0x50542a3a, the same areas); set, the EXIF set as TAKE's takepic calls it
//   (0x503bd48e, a0 the shot's block): the module's wrapper `call S; ret [],4` (0x5042992d), the one call to S, the
//   function that holds the date set (S 0x5042b50d, its entry within EXIF_SET_SPAN bytes before it)
// - clock_set: the camera's clock setting, the function that ends right before the clock read (fact 'recorder') with
//   `mov 10499,d0; movhu d0,(8,a2); ret` (0x5012b7a7; the storage test sets the clock with it, X)
// E146 and E147 read every part (X: their sessions record S2's file natively with them; E146's values as read by hand
// before the rule, D). The E144 family's REC is another version (docs/hle-gaps/4.8.md 4.8.10: its REC_FILE receives without
// the file name, its EXIF init has no cache flush), where no part past the trace table reads (recFileQueue below
// reads that version). Returns the parts in
// E143's shape, or undefined where the trace table, the receive or a part is not found in its shape; throws for a
// trace table, a receive, a traced function, a template copy or a date set found twice.
const REC_TRACE_HEAD = 'ERROR TRACE ID', REC_TRACE_NEXT = 'rec_main', REC_FILE_SOURCE = 'rec_file.c', REC_DUMP_FIELD = 'pExifParam ';
const REC_ENTRY_TRACE = 0x3100, REC_POST_TRACE = 0x1002, REC_TRACE_GAP = 16, REC_FN_SPAN = 0x100, REC_TASK_SPAN = 0x100;
const REC_FIELDS = { pExifParam: 4, HandleTarget: 4, BuffAddr1: 4, BuffSize1: 4, HeaderSize: 4, Status: 2, Mode: 2, Media: 2,
  Media2: 2, RecordDevice: 2, ImgAspect: 1, Free: 1, FileType: 1 };
const REC_WIDTH = { 0: 4, 4: 1, 6: 2 };
const EXIF_COPY = [0xfc, 0xdd, null, null, null, null, 0x2d, null, null, 0xdb, 0x71, 0x51, 0x60, 0x50, 0x44, 0xd9, 0xde, 0x00, 0x00];
const EXIF_INIT = [0xcd, 0x09, 0x00, null, null, 0x00, 0xdf, 0x00, 0x04];
const EXIF_DATES = [0xfa, 0xd2, null, null, 0xfc, 0xc3, null, null, null, null, 0x98, 0xf1, 0xed, 0x2c, null, null, 0xdd];
const EXIF_DATE_COPY = [0x5c, null, 0x99, 0xfa, 0xd0, null, null, 0xdd];
// the EXIF set: its body's entry at most this far before the date set (E143 0xc5d, X), the wrapper's `ret [],4`
const EXIF_SET_SPAN = 0x1000, EXIF_SET_RET = [0xdf, 0x00, 0x04];
const EXIF_CROP = [0xa0, 0x03, 0xc9, 0x0c, 0x5c, null, 0xfc, 0xd0, null, null, null, null, 0xca, 0x0a, 0x5c, null, 0xfc, 0xd0, null, null,
  null, null, 0xf0, 0x60, 0xf8, 0x64, 0x04];
const REC_CONTEXTS = [0xfa, 0x63, null, null, 0xfc, 0xde, null, null, null, null, 0xa0, 0x01, 0xc9, 0x08, 0xfc, 0xde];
const CLOCK_UNSET = [0x2c, null, null, 0xf8, 0x72, 0x08];
// REC's trace table and the trace calls (recFile, recImage): {ids: name -> id, traces: 'kind:code' -> the offsets of
// their `or K,d0`}, read once per image; null where the image holds no trace table. Throws for two tables. The name
// follows a table of pointers on E134, E137 and E125 (body offsets 0x53c170, 0x51e354, 0x533288, D), so what stands
// before it is not asked: the entry after it, {"rec_main", 2}, tells the table from iseq's.
const recTraceScans = new WeakMap();
function recTraceScan(img, rule) {
  if (recTraceScans.has(img)) return recTraceScans.get(img);
  const { base } = imageBase(img), D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const heads = findString(img, REC_TRACE_HEAD, { nul: true }).flatMap((o) => wordsOf(img, (base + o) >>> 0))
    .filter((p) => u32(img, p + 4) === 1 && text(u32(img, p + 8) - base) === REC_TRACE_NEXT && u32(img, p + 12) === 2);
  if (heads.length > 1) throw new Error(`${rule}: ${heads.length} trace tables (${heads.map(D).join(', ')}), want one`);
  let scan = null;
  if (heads.length) {
    const ids = new Map();
    for (let p = heads[0]; ; p += 8) {
      const a = u32(img, p) - base, id = u32(img, p + 4);
      if (a < 0 || a >= img.length || id === 0 || id > 0xffff || !/^[ -~]+$/.test(text(a))) break;
      ids.set(text(a), id);
    }
    // the trace calls by kind and code (`or K,d0` with K's low half 0, then `mov code << 16 | line,d1`): offsets
    const traces = new Map();
    for (let o = img.indexOf(0xe4); o >= 0; o = img.indexOf(0xe4, o + 1)) {
      const t = o - 1;
      if (img[t] !== 0xfc || img[t + 2] || img[t + 3]) continue;
      for (let q = t + 6; q < t + REC_TRACE_GAP; q++) {
        if (img[q] !== 0xfc || img[q + 1] !== 0xcd) continue;
        const key = `${u16(t + 4)}:${u16(q + 4)}`;
        traces.set(key, [...(traces.get(key) ?? []), t]);
        break;
      }
    }
    scan = { ids, traces };
  }
  recTraceScans.set(img, scan);
  return scan;
}
// The function a trace call at t calls: the first call after its `mov code << 16 | line,d1`, undefined where none
// follows within REC_TRACE_STEPS instructions
const REC_TRACE_STEPS = 6;
function recTraceCallee(img, t) {
  let p = t + 6;
  while (img[p] !== 0xfc || img[p + 1] !== 0xcd) p++;
  for (let k = 0; k < REC_TRACE_STEPS; k++) {
    p += insnLength(img[p], img[p + 1]);
    const c = callAt(img, p);
    if (c) return c.to;
  }
  return undefined;
}
// REC's trace calls of name with kind K's high half (the offsets of their `or K,d0`). iseq numbers its codes from 1 as
// well, through a trace function of its own (E118 0x504df25f for REC's 0x504f478d, D), so that on the E118 family some
// of its calls have the key of one of REC's: those that call another function than "REC post_msg_main"'s trace
// (kind 0x1101) are left out.
function recTraceSites(img, scan, name, kind) {
  const of = (n, k) => scan.traces.get(`${k}:${(scan.ids.get(n) ?? 0) - 1}`) ?? [];
  if (scan.fn === undefined) {
    const fns = new Set(of('REC post_msg_main', 0x1101).map((t) => recTraceCallee(img, t)));
    scan.fn = fns.size === 1 ? [...fns][0] ?? null : null;
  }
  return of(name, kind).filter((t) => scan.fn === null || recTraceCallee(img, t) === scan.fn);
}
// The function that holds REC's trace of name with kind K's high half (its entry's offset), undefined where the name
// or its trace is not found; throws for a trace in two functions.
function recTraced(img, scan, rule, name, kind) {
  if (!scan.ids.has(name)) return undefined;
  const fns = new Set(recTraceSites(img, scan, name, kind).map((t) => entryOf(img, t, REC_FN_SPAN)));
  if (fns.size > 1 || fns.has(undefined)) throw new Error(`${rule}: the trace of "${name}" in ${fns.size} functions, want one`);
  return fns.size ? [...fns][0] : undefined;
}
// The packet's fields by REC's packet dump (the function that loads the field name "pExifParam ", E143 0x50541561;
// recFile, dualSlot): each field's read and its padded name's load before the call that prints them, a3 the packet,
// a2 a3 + N (`mov N,a2; add a3,a2`), a1 the record a3 points at once moved past the packet's last field (`add P,a3;
// mov (a3),a1`, or `mov (a3),a0` for its last field, SlotNo: E146 and E147's image record). Returns name -> {ptr, at, width} (ptr null: the packet's +at; else the
// record whose pointer is the packet's +ptr, its +at), or undefined where the dump is not found in its shape.
function recDump(img) {
  const { base } = imageBase(img), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const dumps = findString(img, REC_DUMP_FIELD, { after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0)).filter((p) => img[p + 1] === 0xdc);
  const dump = dumps.length === 1 ? entryOf(img, dumps[0], REC_FN_SPAN) : undefined;
  if (dump === undefined || img[dump] !== 0x93) return undefined;
  const named = new Map(), reg = { 0: null, 1: null, 2: null, 3: { ptr: null, at: 0 } };
  const read = (q) => {
    let x, d = 0;
    if (img[q] >= 0x70 && img[q] <= 0x73) x = img[q] & 3;
    else if (img[q] === 0xf0 && img[q + 1] >= 0x40) x = img[q + 1];
    else if (img[q] === 0xf8) { x = img[q + 1]; d = img[q + 2] << 24 >> 24; } else if (img[q] === 0xfa) { x = img[q + 1]; d = s16(q + 2); } else return null;
    const r = reg[x & 3], w = REC_WIDTH[x >> 4];
    return (x & 0x0c) || w === undefined || !r ? null : { ptr: r.ptr, at: r.at + d, width: w };
  };
  // (a return that a conditional branch right before it skips does not end the dump: E146's before its record's part)
  const skipped = (p) => img[p - 2] >= 0xc0 && img[p - 2] <= 0xca && p - 2 + (img[p - 1] << 24 >> 24) === p + 3;
  for (let p = dump + 1, name = null, f = null, pend = null; p < dump + REC_DUMP_SPAN && !(isRet(img, p) && !skipped(p)); p = step(p)) {
    const op = img[p], o2 = img[p + 1];
    if (op === 0x9a) pend = o2;
    else if (op === 0xf1 && o2 === 0x7e) reg[2] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + pend };
    else if (op === 0xfa && o2 === 0xd3) reg[3] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + s16(p + 2) };
    else if (op === 0xf0 && (o2 === 0x07 || o2 === 0x03)) reg[o2 >> 2] = reg[3]?.ptr === null ? { ptr: reg[3].at, at: 0 } : null;
    else if (op === 0xfc && o2 === 0xdc) name = text(u32(img, p + 2) - base).trim();
    else if (callAt(img, p)) { if (name !== null && f) named.set(name, f); name = null; f = null; } else f = read(p) ?? f;
  }
  return named;
}
export function recFile(img, kcb) {
  const rule = 'recFile', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // REC's trace table and the functions that hold its traces
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  const traced = (name, kind) => recTraced(img, scan, rule, name, kind);
  // the task: its receive with "rec_file.c", its static task, the bind before its entry, REC's module init
  const recvs = [];
  for (const o of findString(img, REC_FILE_SOURCE, { nul: true, after: true })) {
    for (const p of loadsOf(img, (base + o) >>> 0)) {
      const r = p - 11, c = callAt(img, p + 6), after = c ? p + 6 + c.len : -1, h = after >= 0 ? callAt(img, after + 5) : null;
      if (img[p + 1] !== 0xdd || !bytesAt(img, r, [0xfc, 0xac, null, null, null, null, 0x98, 0x18, 0x2d]) || !h || !bytesAt(img, after, [0xa0, 0x00, 0xc9, null, 0x98])) continue;
      recvs.push({ at: r, queue: u32(img, r + 2), size: s16(r + 9), handled: after + 5 + h.len });
    }
  }
  if (recvs.length > 1) throw new Error(`${rule}: ${recvs.length} receives with "${REC_FILE_SOURCE}" (${recvs.map((r) => D(r.at)).join(', ')}), want one`);
  if (!recvs.length) return undefined;
  const [recv] = recvs, Q = recv.queue;
  const rows = taskRows(img, kcb, rule).filter(({ entry }) => { const t = entry - 0x50000000; return t < recv.at && recv.at - t <= REC_TASK_SPAN && runsTo(img, t, recv.at); });
  if (rows.length > 1) throw new Error(`${rule}: ${rows.length} static tasks run to REC_FILE's receive ${D(recv.at)}, want one`);
  if (!rows.length) return undefined;
  const task = rows[0], e = task.entry - 0x50000000, bind = e - REC_BIND;
  if (!bytesAt(img, bind, [0xfc, 0xac, ...le32(Q), 0xfc, 0xad, null, null, null, null, 0x18, 0x19, 0x90, 0x02, 0xdd, null, null, null, null, null, null, 0x00, 0xdf, 0x00, 0x04])) return undefined;
  const flag = u32(img, bind + 8), binders = callsTo(img, bind), init = binders.length === 1 ? entryOf(img, binders[0], REC_FN_SPAN) : undefined;
  if (init === undefined) return undefined;
  // the post: "REC post_msg"'s function, which a load of Q outside the task leads to (REC_IMAGE's posts)
  const post = traced('REC post_msg', REC_POST_TRACE);
  const posts = halfLoads(img, Q).filter((p) => p < bind || p >= e + REC_TASK_SPAN).filter((p) => {
    let q = p, c = null;
    for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q);
    return c?.to === post;
  });
  if (post === undefined || !posts.length) return undefined;
  // the packet's fields by its dump (recDump)
  const named = recDump(img);
  if (named === undefined) return undefined;
  const fields = {};
  for (const [name, width] of Object.entries({ ...REC_FIELDS, Command: 4, RecordMediaMode: 1 })) {
    const f = named.get(name);
    if (f?.width !== width || f.ptr !== null) return undefined;
    fields[name] = f.at;
  }
  const addr = named.get('Addr'), size = named.get('Size');
  if (addr?.width !== 4 || size?.width !== 4 || addr.ptr !== size.ptr) return undefined;
  // rec_jpeg_exec: the header clear and its fill
  const exec = traced('rec_jpeg_exec', REC_ENTRY_TRACE), make = traced('rec_jpeg_make_image', REC_ENTRY_TRACE);
  const record = traced('rec_file_record', REC_ENTRY_TRACE);
  if ([exec, make, record].includes(undefined)) return undefined;
  const ins = [];
  for (let p = exec; p < exec + REC_EXEC_SPAN; p = step(p)) ins.push(p);
  const h = ins.findIndex((p) => img[p] === 0xfc && img[p + 1] === 0xcd && u32(img, p + 2) < 0x10000), ci = ins.findIndex((p, k) => k > h && callAt(img, p));
  if (h < 0 || ci < 0 || !ins.some((p) => callAt(img, p)?.to === make)) return undefined;
  const header = u32(img, ins[h] + 2), clear = callAt(img, ins[ci]).to;
  // the image record's init (E146, E147): `mov 1,d0; movbu d0,(48,a2); mov a2,(P,a3); ret` after its clear of N bytes
  let image = { record: null, addr: addr.at, size: size.at };
  if (addr.ptr !== null) {
    const set = oneAt(img, [0x80, 0x01, 0xf8, 0x52, null, 0xfa, 0x3b, addr.ptr & 0xff, addr.ptr >> 8, 0xdf], rule, 'image record inits');
    const ri = set === null ? undefined : entryOf(img, set, REC_FN_SPAN);
    let bytes = null;
    for (let p = ri; ri !== undefined && p < set && !callAt(img, p); p = step(p)) if (img[p] === 0x85) bytes = img[p + 1];
    if (bytes === null) return undefined;
    image = { record: { init: 0x50000000 + ri, bytes, at: addr.ptr }, addr: addr.at, size: size.at };
  }
  let fill = null;
  for (let p = clear; p < clear + REC_FN_SPAN && !isRet(img, p) && fill === null; p = step(p)) {
    const c = callAt(img, p);
    if (c && c.to >= 0 && c.to < img.length) fill = { to: c.to, ret: p + c.len };
  }
  if (fill === null) return undefined;
  // the file contexts
  const cx = oneAt(img, REC_CONTEXTS, rule, 'file context picks', record, record + REC_FN_SPAN);
  if (cx === null || u16(cx + 2) !== fields.Media) return undefined;
  // the EXIF module: the template's copy after its init, the dates, the tag table, the crop areas
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const c = o - 1, t = u32(img, c + 2);
    if (!bytesAt(img, c, EXIF_COPY) || !bytesAt(img, c - 3, [0xdf, 0x00, 0x04]) || callAt(img, c - 10)?.len !== 7) continue;
    const inner = entryOf(img, c - 3, REC_FN_SPAN);
    if (inner !== undefined && bytesAt(img, inner, [0xfc, 0xdc, ...le32(t)]) && bytesAt(img, inner - EXIF_INIT.length, EXIF_INIT)) copies.push({ c, t, init: inner - EXIF_INIT.length });
  }
  if (copies.length > 1) throw new Error(`${rule}: ${copies.length} EXIF template copies after their init, want one`);
  const dt = oneAt(img, EXIF_DATES, rule, 'EXIF date sets');
  if (!copies.length || dt === null) return undefined;
  const [{ c: copy, t: template, init: exifInit }] = copies, fmt = callAt(img, dt + 16), c1 = dt + 16 + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) return undefined;
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + 14), copy: 0x50000000 + callAt(img, c1 + 7).to, original: u16(dt + 2), created: u16(c1 + 5), modified: u16(c2 + 5) };
  // the EXIF set: the module's wrapper, the one call to the function that holds the date set
  const body = entryOf(img, dt, EXIF_SET_SPAN), calls = body === undefined ? [] : callsTo(img, body);
  if (calls.length !== 1 || !bytesAt(img, calls[0] + callAt(img, calls[0]).len, EXIF_SET_RET) || !isRet(img, calls[0] - 3)) return undefined;
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) return undefined;
  const tag = new Map(), entry = (o) => ({ tag: u16(o), type: u16(o + 2), at: u32(img, o + 8) });
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) { const t = entry(o); if (!tag.has(t.tag)) tag.set(t.tag, t.at); }
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110, 0xa404].every((t) => tag.has(t))) return undefined;
  const crops = new Set();
  for (let o = img.indexOf(0xa0); o >= 0; o = img.indexOf(0xa0, o + 1)) if (bytesAt(img, o, EXIF_CROP)) crops.add(`${u32(img, o + 18)},${u32(img, o + 8)}`);
  if (crops.size !== 1) return undefined;
  // the clock setting before the recorder's clock read
  const time = recorder(img)?.time, t = time === undefined ? -1 : time - 0x50000000;
  const set = t > 0 && isRet(img, t - 3) && bytesAt(img, t - 3 - CLOCK_UNSET.length, CLOCK_UNSET) ? entryOf(img, t - 3, REC_FN_SPAN) : undefined;
  if (set === undefined) return undefined;
  return {
    exif: {
      init: 0x50000000 + exifInit, cflush: 0x50000000 + copy - 3, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4,
      time: u32(img, dt + 6), date, tags: { make: tag.get(0x010f), model: tag.get(0x0110), zoom: tag.get(0xa404) }, crop: [...crops][0].split(',').map(Number),
      set: 0x50000000 + calls[0],
    },
    init: 0x50000000 + init,
    task: { id: task.id, entry: task.entry, flag, queue: Q, handled: 0x50000000 + recv.handled },
    packet: { size: recv.size, post: 0x50000000 + post, fields },
    jpeg: { make_image: 0x50000000 + make, header, image },
    contexts: [u32(img, cx + 6), u32(img, cx + 16)], clock_set: 0x50000000 + set,
  };
}

// REC_IMAGE's task natively (fact 'rec_image', src/lab/rec.mjs H-RECSHARED, H-RECIMGPRO, H-RECIMAGE, S-RECREQ,
// S-EXIFPRM; docs/hle-gaps/4.3a.md 4.3.3, 4.3.5), read where recFile reads REC_FILE's parts (rec, its result), at the port's
// place of E143's CPU 0 kcb. D on E143 (REC_IMAGE_E143: the values src/lab/rec.mjs gave by hand before the rule) unless
// tagged; REC's traced functions by recTraced (rec_bracket_entry 0x5053b1dc and rec_make_image_finish 0x50541ec5 with K
// 0x31010000, rec_bracket_update 0x5053b39c with 0x31000000, "REC post_msg_main" 0x5053984b with 0x11010000):
// - task {id, entry, queue}: the static task (taskRows) whose code runs to a call of rec_bracket_entry within
//   REC_IMAGE_SPAN bytes (28, 0x50541c45; the call 0x50541c95), opening `movm [d2,d3,a2,a3],(sp); add -N,sp; mov
//   (0x8050),d1; movhu (Q),Dn` (Q: the word of CPU 0's queue REC_EXEC_IMAGE 70, 0x60043250; the next `movhu` is CPU
//   2's, 0x6004369a, taken when (0x8050) is not 0), the packet at sp + 4 (`mov sp,a2; inc4 a2`), its first call REC's
//   receive of rec's packet.size bytes (`mov SIZE,d1` in its first REC_RECV_SPAN bytes: 0x505398bf, 316); where rec's
//   packet points at REC_IMAGE's image record (rec.jpeg.image.record), the task calls the record's init before
//   rec_bracket_entry (E146 0x5051ee45, D), else not
// - alive: pAlive's offset in the packet, the word REC_IMAGE clears after rec_make_image_finish, `mov (4 +
//   alive,sp),a0; clr d0; mov d0,(a0)` (0x50541d5f; the packet dump's first field on all three, D)
// - shared {init, done}: REC's shared objects' init, the function that binds REC_FILE's flag (rec.task.flag) to entry 7
//   of its bind table, `movhu (F),d2; mov 7,d0; exth d2; mov d2,a0; clr d1; mov 1,a1; call` (0x5054dcc4, in
//   0x5054dbe8), and its done byte, the one byte it sets to 1 after that, `mov 1,d0; movbu d0,(B)` (0xa332ce59)
// - imgpro [attach, clear, unit]: the imgpro unit's init, `mov 1,d2; mov d2,(U + 4); mov d2,(U + 0x30)` with U
//   IMGPRO_UNIT_E143 (src/fw/board.mjs imgpro; 0x5050a6b2), one function; the units' init, its one caller's function
//   (0x50481211); the image library's init, the one caller of that, `call A; call C; call UNITS; call; clr d0; ret`
//   after a return (0x5046d7ab): A the IRQ attach (0x5048c3a0) and C the id bitmap's clear (0x5048ba3a)
// - reply {fn, from}: REC_FILE's handler (the call that returns to rec.task.handled) ends with REC's reply to the
//   packet's ObjResponse when Free is set, `movbu (Free,a3),d1; cmp 0,d1; beq L; ...; call R; L:` (0x5053f3a5), R
//   "REC post_msg_main"'s function (0x5053984b) and from L (0x5053f3c0)
// - settings, take: the record fields REC_IMAGE reads that TAKE fills from the settings store, [id, offset, bytes]:
//   rec_bracket_entry's bracket test, `movhu (B0,a2),d0; cmp 0,d0; bne; movhu (B1,a2),d0; cmp 0,d0; bne; movbu
//   (B4,a2),d0; cmp 1,d0; beq` and after it `movhu (B2,a2),Dn; movhu (B3,a2),Dm; movbu (B4,a2),Dk` (0x5053b321,
//   0x5053b345), rec_bracket_update's aspect, `movbu (AS,An),d0; bra; mov 1,d0; mov (8,sp),a0; movbu
//   d0,(ImgAspect,a0)` (0x5053b45d); each one's TAKE fill, `mov ID,d0; mov 0,a0; call S; mov (4,sp),a0; clr d1;
//   movhu d0,(B,a0)` (`movbu` for a byte; 0x503bbd26..0x503bbd98, 0x503bc035), one site each, S one settings read
//   (0x500417da); then the picture mode and the two fields the library's format mapper reads with it, the record
//   offsets rec_ImgPro_CreateParam's format helper (its call after its trace) adds before its first call, `add
//   OFF,Rn` three times: the picture mode (+38037), the code (+38008) and the art parameter (+38772; E146 and E147
//   +37689, +37660, +38224, D on the three); TAKE fills the code and the parameter in the form above (`movhu` or
//   `movbu`, one site each), and the picture mode in its own, `mov ID,d0; mov 0,a0; call S; mov (4,sp),a2; add
//   OFF,a2; movbu d0,(a2); extbu d0; cmp W,d0; bne; mov ID2,d0; mov 0,a0; clr d1; call S; movbu d0,(a2)`, one site,
//   which reads ID2 instead where ID gives W: [ID, OFF, 1, W, ID2] (38017 and 40209 where it gives 6, D on the three)
// - encode {set_call, set, run, result, release, id, packet}: S-JPEGENC's points (src/lab/rec.mjs; hle-gaps/4.3a.md
//   4.3.4, 4.3.9; given there by hand for E143 before the rule, REC_ENCODE_E143). rec_jpeg_make_image (rec's
//   jpeg.make_image) calls, to its return, its trace, a clear, rec_ImgPro_CreateParam (by its trace, K 0x31000000),
//   the image library's create, rec_ImgPro_ImageParam (by its trace), an error log, the run, rec_ImgPro_Jpeg_Result
//   (by its trace) and the release: run the call before Jpeg_Result's, result Jpeg_Result, release the call after it,
//   the last (0x50542407, 0x50542ce1, 0x5054322e). id: where the create's handle is kept in the image (the packet, or
//   REC_IMAGE's image record where rec has one), `mov d0,(ID,a3)` right after the create's call (36, 0x50549b8d), with
//   a record `mov (P,a3),a1; mov d0,(a1)` (0; E146 0x50527c76). ImageParam opens `mov a0,(N,sp)`, packet N its frame
//   slot of the packet (24); its second call is the library's handle-to-context getter (0x50491c98), and set_call is
//   its one call, `mov (An),d0; call d32; mov d0,d2; mov d2,d1; exthu d1; cmp 0,d1; beq`, of the function right after
//   the getter's 7 bytes, set, the library's parameter set (0x50542c97, 0x50491c9f)
// - iso: REC_IMAGE's ISO converter (d0 an Sv in 1/256 EV, answering the nominal ISO), the function
//   rec_bracket_after_trig (by its trace, K 0x31000000; 0x5053bfe2) calls on the Sv in d2 before it writes the record's
//   ISO, `exth d2; mov d2,d0; call C; mov d0,d2; cmp 65535,d2` (0x5053c018), and once more on the base speed, `mov
//   1536,d0; call; exth d0; call C` (0x5053c047): C 0x50590ca6 (docs/hle-gaps/4.3a.md 4.3.4, 4.3.md 4.3.56)
// E146 and E147 read every part (X: their sessions make S2's picture in REC_IMAGE's task with them; D: E146's task
// 0x5051ee03 and the rest at docs/hle-gaps/4.3a.md 4.3.5; the encode's points D on E146: 0x5051ff50, 0x50484597,
// 0x5051f653, 0x5051ff9a, 0x50520568). Returns the parts in REC_IMAGE_E143's shape; throws where a part is not found
// in its shape or is found twice.
const REC_IMAGE_SPAN = 0x200, REC_RECV_SPAN = 0x20, REC_SHARED_SPAN = 0x200, IMGPRO_UNITS_SPAN = 0x200, REC_HANDLER_SPAN = 0x200;
const REC_PARAM_SPAN = 0x900, IMGPRO_GETTER = 7;
const REC_SET_TEST = [0x82, 0x89, 0x1d, 0xa5, 0x00, 0xc8];
const REC_TASK_OPEN = [0xcf, 0xf0, 0xfa, 0xfe, null, null, 0x31, 0x50, 0x80, 0xfc];
const REC_BRACKET = [0xfc, 0x62, null, null, null, null, 0xa0, 0x00, 0xc9, null, 0xfc, 0x62, null, null, null, null, 0xa0, 0x00,
  0xc9, null, 0xfc, 0x42, null, null, null, null, 0xa0, 0x01, 0xc8];
export function recImage(img, kcb, rec) {
  const rule = 'recImage', D = (o) => h8(0x50000000 + o), s8 = (o) => img[o] << 24 >> 24;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const scan = recTraceScan(img, rule);
  if (scan === null) throw new Error(`${rule}: no REC trace table`);
  const traced = (name, kind) => {
    const fn = recTraced(img, scan, rule, name, kind);
    if (fn === undefined) throw new Error(`${rule}: no function holds the trace of "${name}" (kind 0x${kind.toString(16)})`);
    return fn;
  };
  const bracketEntry = traced('rec_bracket_entry', 0x3101), bracketUpdate = traced('rec_bracket_update', 0x3100);
  const finish = traced('rec_make_image_finish', 0x3101), reply = traced('REC post_msg_main', 0x1101);
  // the calls a function makes from `from` to its first return, within span bytes: [{at, to, len}]
  const callsIn = (from, span) => {
    const out = [];
    for (let p = from; p < from + span && !isRet(img, p); p = step(p)) { const c = callAt(img, p); if (c) out.push({ at: p, to: c.to, len: c.len }); }
    return out;
  };
  // the task
  const rows = taskRows(img, kcb, rule).filter(({ entry }) => callsIn(entry - 0x50000000, REC_IMAGE_SPAN).some((c) => c.to === bracketEntry));
  if (rows.length !== 1) throw new Error(`${rule}: ${rows.length} static tasks call rec_bracket_entry ${D(bracketEntry)} within 0x${REC_IMAGE_SPAN.toString(16)} bytes, want one`);
  const [task] = rows, e = task.entry - 0x50000000, calls = callsIn(e, REC_IMAGE_SPAN);
  if (!bytesAt(img, e, REC_TASK_OPEN) || (img[e + 10] & 0xfc) !== 0xac) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} does not open with its queue's read after (0x8050)`);
  const queue = u32(img, e + 11), recv = calls[0];
  let pk = -1;
  for (let p = e; p < recv.at && pk < 0; p = step(p)) if (img[p] === 0x3e && img[p + 1] === 0x52) pk = p;
  if (pk < 0) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} keeps no packet at sp + 4 before its receive ${D(recv.at)}`);
  let sized = false;
  for (let p = recv.to; p < recv.to + REC_RECV_SPAN; p = step(p)) if (img[p] === 0x2d && (img[p + 1] | img[p + 2] << 8) === rec.packet.size) sized = true;
  if (!sized) throw new Error(`${rule}: REC_IMAGE's receive ${D(recv.to)} does not take ${rec.packet.size}-byte packets`);
  const record = rec.jpeg.image.record, bi = calls.findIndex((c) => c.to === bracketEntry);
  const inits = record ? calls.slice(0, bi).filter((c) => c.to === record.init - 0x50000000).length : 0;
  if (inits !== (record ? 1 : 0)) throw new Error(`${rule}: REC_IMAGE's task calls the image record's init ${inits} times before rec_bracket_entry, want ${record ? 1 : 0}`);
  const fi = calls.findIndex((c) => c.to === finish), after = fi < 0 ? -1 : calls[fi].at + calls[fi].len;
  if (after < 0 || !bytesAt(img, after, [0x5c, null, 0x00, 0x60]) || img[after + 1] < 4) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} clears no word through the packet after rec_make_image_finish ${D(finish)}`);
  const alive = img[after + 1] - 4;
  // REC's shared objects' init and its done byte
  const binds = [];
  const bind = [0xfc, 0xae, ...le32(rec.task.flag), 0x80, 0x07, 0x1a, 0xf1, 0xe8, 0x04, 0x95, 0x01];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) if (bytesAt(img, o, bind)) binds.push(o);
  if (binds.length !== 1) throw new Error(`${rule}: ${binds.length} binds of REC_FILE's flag ${h8(rec.task.flag)} to entry 7, want one`);
  const shared = entryOf(img, binds[0], REC_SHARED_SPAN), dones = [];
  if (shared === undefined) throw new Error(`${rule}: the bind of REC_FILE's flag at ${D(binds[0])} is in no called function`);
  for (let p = binds[0]; !isRet(img, p); p = step(p)) if (bytesAt(img, p, [0x80, 0x01, 0xfc, 0x82])) dones.push(u32(img, p + 4));
  if (dones.length !== 1) throw new Error(`${rule}: REC's shared init ${D(shared)} sets ${dones.length} bytes to 1 after the bind, want one`);
  // the image library's IRQ attach, id bitmap clear and the imgpro unit's init
  const U = IMGPRO_UNIT_E143, unit = oneAt(img, [0x8a, 0x01, 0xfc, 0x89, ...le32(U + 4), 0xfc, 0x89, ...le32(U + 0x30)], rule, 'imgpro unit inits');
  const unitCalls = unit === null ? [] : callsTo(img, unit), units = unitCalls.length === 1 ? entryOf(img, unitCalls[0], IMGPRO_UNITS_SPAN) : undefined;
  const libCalls = units === undefined ? [] : callsTo(img, units), c = libCalls[0];
  if (libCalls.length !== 1) throw new Error(`${rule}: the imgpro unit's init ${unit === null ? 'is not found' : `${D(unit)} is called ${unitCalls.length} times`}, or its units' init ${units === undefined ? 'has no entry' : `${D(units)} ${libCalls.length} times`}, want one each`);
  const lib = [callAt(img, c - 14), callAt(img, c - 7), callAt(img, c), callAt(img, c + 7)];
  if (lib.some((x) => x?.len !== 7) || !isRet(img, c - 17) || img[c + 14] !== 0x00 || !isRet(img, c + 15)) throw new Error(`${rule}: the image library's init around ${D(c)} is not four calls and a return`);
  // REC_FILE's reply at its handler's end
  const hc = [callAt(img, rec.task.handled - 0x50000000 - 5), callAt(img, rec.task.handled - 0x50000000 - 7)].find((x, k) => x?.len === 5 + 2 * k);
  if (!hc) throw new Error(`${rule}: no call returns to REC_FILE's handled ${h8(rec.task.handled)}`);
  const F = rec.packet.fields.Free, frees = [];
  for (let p = hc.to; p < hc.to + REC_HANDLER_SPAN; p++) if (bytesAt(img, p, [0xfa, 0x47, F & 0xff, F >> 8, 0xa5, 0x00, 0xc8])) frees.push(p);
  if (frees.length !== 1) throw new Error(`${rule}: REC_FILE's handler ${D(hc.to)} tests Free (+${F}) ${frees.length} times, want once`);
  const from = frees[0] + 6 + s8(frees[0] + 7), rc = [callAt(img, from - 5), callAt(img, from - 7)].find((x, k) => x?.len === 5 + 2 * k);
  if (rc?.to !== reply) throw new Error(`${rule}: REC_FILE's handler's last call before ${D(from)} is ${rc ? D(rc.to) : 'none'}, not "REC post_msg_main" ${D(reply)}`);
  // the record fields REC_IMAGE reads and TAKE's fill of each from the settings store
  const bt = oneAt(img, REC_BRACKET, rule, 'bracket tests', bracketEntry, bracketEntry + REC_IMAGE_SPAN);
  if (bt === null) throw new Error(`${rule}: rec_bracket_entry ${D(bracketEntry)} has no bracket test`);
  const B4 = u32(img, bt + 22);
  let pair = -1;
  for (let p = bt + 29; p < bt + 0x40 && pair < 0; p++) if (img[p] === 0xfc && (img[p + 1] & 0xf3) === 0x62 && img[p + 6] === 0xfc && (img[p + 7] & 0xf3) === 0x62 && img[p + 12] === 0xfc && (img[p + 13] & 0xf3) === 0x42 && u32(img, p + 14) === B4) pair = p;
  if (pair < 0) throw new Error(`${rule}: rec_bracket_entry's bracket test at ${D(bt)} reads no product of its fields after it`);
  const IA = rec.packet.fields.ImgAspect;
  const as = oneAt(img, [0xfc, null, null, null, null, null, 0xca, 0x04, 0x80, 0x01, 0x5c, 0x08, 0xfa, 0x50, IA & 0xff, IA >> 8], rule, 'aspect reads', bracketUpdate, bracketUpdate + REC_IMAGE_SPAN);
  if (as === null || (img[as + 1] & 0xf0) !== 0x40) throw new Error(`${rule}: rec_bracket_update ${D(bracketUpdate)} sets ImgAspect (+${IA}) from no record field`);
  const fields = [[u32(img, bt + 2), 2], [u32(img, bt + 12), 2], [u32(img, pair + 2), 2], [u32(img, pair + 8), 2], [B4, 1], [u32(img, as + 2), 1]];
  const take = [], reads = new Set();
  // TAKE's fills of the record's +at in the plain form, of n bytes (null: either width, taken from the store)
  const fills = (at, n) => {
    const sites = [];
    for (let o = img.indexOf(0x90); o >= 0; o = img.indexOf(0x90, o + 1)) {
      for (const w of n === null ? [2, 1] : [n]) {
        if (!bytesAt(img, o, [0x90, 0x00, 0xdd, null, null, null, null, null, null, 0x5c, 0x04, 0x04, 0xfc, w === 2 ? 0x70 : 0x50, ...le32(at)])) continue;
        const id = img[o - 6] === 0xfc && img[o - 5] === 0xcc ? u32(img, o - 4) : img[o - 3] === 0x2c ? img[o - 2] | img[o - 1] << 8 : null;
        if (id !== null) sites.push({ o, id, n: w, read: callAt(img, o + 2).to });
      }
    }
    if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} fills of the record's +${at} from the settings store, want one`);
    take.push([sites[0].id, at, sites[0].n]); reads.add(sites[0].read);
  };
  for (const [at, n] of fields) fills(at, n);
  // the picture mode, the code and the art parameter (CreateParam's format helper's record offsets)
  const createParam = traced('rec_ImgPro_CreateParam', 0x3100), cpc = callsIn(createParam, REC_FN_SPAN);
  const helper = cpc[1]?.to, adds = [];
  for (let p = helper ?? 0; helper !== undefined && p < helper + REC_FN_SPAN && !callAt(img, p) && !isRet(img, p); p = step(p)) {
    if (img[p] === 0xfc && ((img[p + 1] & 0xfc) === 0xc0 || (img[p + 1] & 0xfc) === 0xd0)) adds.push(u32(img, p + 2));
  }
  if (adds.length !== 3) throw new Error(`${rule}: CreateParam's format helper ${helper === undefined ? 'is not called' : D(helper)} adds ${adds.length} record offsets before its first call, want three`);
  const [pm, code, param] = adds, pms = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, [0xfc, 0xcc, null, null, null, null, 0x90, 0x00, 0xdd, null, null, null, null, null, null, 0x5e, 0x04, 0xfc, 0xd2, ...le32(pm),
      0xf0, 0x52, 0x14, 0xa0, null, 0xc9, null, 0xfc, 0xcc, null, null, null, null, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf0, 0x52])) continue;
    if (o + 28 + s8(o + 29) !== o + 48) continue;
    pms.push(o);
  }
  if (pms.length !== 1) throw new Error(`${rule}: ${pms.length} fills of the picture mode (+${pm}) with its second read, want one`);
  const po = pms[0];
  take.push([u32(img, po + 2), pm, 1, img[po + 27], u32(img, po + 32)]);
  reads.add(callAt(img, po + 8).to); reads.add(callAt(img, po + 39).to);
  fills(code, null); fills(param, null);
  if (reads.size !== 1) throw new Error(`${rule}: TAKE's fills call ${reads.size} settings reads, want one`);
  // S-JPEGENC's points: rec_jpeg_make_image's calls, the create's handle in the image, ImageParam's call of the set
  const make = rec.jpeg.make_image - 0x50000000, mk = callsIn(make, REC_FN_SPAN);
  const imageParam = traced('rec_ImgPro_ImageParam', 0x3100);
  const result = traced('rec_ImgPro_Jpeg_Result', 0x3100);
  const ci = mk.findIndex((x) => x.to === createParam), ii = mk.findIndex((x) => x.to === imageParam), ri = mk.findIndex((x) => x.to === result);
  if (ci < 0 || ii !== ci + 2 || ri < ii + 2 || ri !== mk.length - 2) throw new Error(`${rule}: rec_jpeg_make_image ${D(make)} does not call CreateParam, the create, ImageParam, the run, Jpeg_Result and the release in turn (calls ${ci}, ${ii}, ${ri} of ${mk.length})`);
  const created = mk[ci + 1].at + mk[ci + 1].len;
  let id = null;
  if (record === null && bytesAt(img, created, [0xf8, 0x13, null]) && img[created + 2] < 0x80) id = img[created + 2];
  if (record !== null && bytesAt(img, created, [0xfa, 0x27, record.at & 0xff, record.at >> 8, 0x61])) id = 0;
  if (id === null) throw new Error(`${rule}: rec_jpeg_make_image keeps the create's handle at ${D(created)} in another form`);
  const ip = callsIn(imageParam, REC_PARAM_SPAN);
  if (img[imageParam] !== 0x43 || ip.length < 3) throw new Error(`${rule}: rec_ImgPro_ImageParam ${D(imageParam)} does not open with its packet's store, or makes ${ip.length} calls`);
  const getter = ip[1].to;
  const sets = ip.filter((x) => x.to === getter + IMGPRO_GETTER && x.len === 7 && (img[x.at - 1] & 0xfc) === 0x70 && bytesAt(img, x.at + 7, REC_SET_TEST));
  if (sets.length !== 1) throw new Error(`${rule}: rec_ImgPro_ImageParam ${D(imageParam)} calls the function after the library's getter ${D(getter)} ${sets.length} times in the set's form, want once`);
  // the ISO converter: rec_bracket_after_trig's call on the Sv, `exth d2; mov d2,d0; call C; mov d0,d2; cmp 65535,d2`,
  // one site, and C called once more there, on the base speed (`mov 1536,d0; call; exth d0; call C`)
  const afterTrig = traced('rec_bracket_after_trig', 0x3100), at = callsIn(afterTrig, REC_FN_SPAN);
  const convs = at.filter((x) => bytesAt(img, x.at - 2, [0x1a, 0x88]) && bytesAt(img, x.at + x.len, [0x82, 0xfc, 0xca, 0xff, 0xff, 0x00, 0x00]));
  if (convs.length !== 1) throw new Error(`${rule}: rec_bracket_after_trig ${D(afterTrig)} converts the Sv in d2 at ${convs.length} calls in the converter's form, want one`);
  const iso = convs[0].to, isos = at.filter((x) => x.to === iso);
  if (isos.length !== 2 || !bytesAt(img, isos[1].at - 1, [0x18]) || !bytesAt(img, isos[1].at - 11, [0x2c, 0x00, 0x06])) throw new Error(`${rule}: rec_bracket_after_trig ${D(afterTrig)} calls its converter ${D(iso)} ${isos.length} times, not once more on the base speed 1536`);
  return {
    task: { id: task.id, entry: task.entry, queue },
    shared: { init: 0x50000000 + shared, done: dones[0] },
    imgpro: [0x50000000 + lib[0].to, 0x50000000 + lib[1].to, 0x50000000 + unit],
    reply: { fn: 0x50000000 + reply, from: 0x50000000 + from },
    alive,
    settings: 0x50000000 + [...reads][0],
    take,
    encode: { set_call: 0x50000000 + sets[0].at, set: 0x50000000 + sets[0].to, run: 0x50000000 + mk[ri - 1].to, result: 0x50000000 + result,
      release: 0x50000000 + mk[ri + 1].to, id, packet: img[imageParam + 1] },
    iso: 0x50000000 + iso,
  };
}

// REC_IMAGE's task natively on the 16 bodies before the OM-1 (fact 'rec_image' where recFileQueue, recFileInline or
// recFileFrame reads REC_FILE: rec, its result; src/lab/rec.mjs image_queue; docs/model-survey.md findings 177, 186 and
// 196). D on E144 unless tagged; the functions by their traces, as recImage finds them:
// - task {id, entry, queue}: the one static task whose code calls rec_bracket_entry (0x503f2982) within
//   REC_IMAGE_SPAN bytes (32, 0x503f89f8; the call 0x503f8a32), its loop
//   opening `movhu (Q),d0; mov a2,a0; exth d0; call RECV` (0x503f8a06): one queue with no test of (0x8050) (E143's
//   REC runs on two CPUs, this one on one), RECV REC_FILE's own receive (0x503f1206). The packet lies in one of three
//   places, set before that read: a2 = sp + 4 (`mov sp,a2; inc4 a2`: E144, E148, E139, E145, E129, E132 and E134
//   0x5040d68d), a3 = sp + 16 (`mov sp,a3; add 16,a3`, the receive's `mov a3,a0`: E142 0x503c5d41, E140, E137, E130
//   0x503d9d03, E133, E118 0x504f7704, E120, E122), a2 = sp + 12 (E125 0x503fc721)
// - alive: as recImage's, the clear after rec_make_image_finish (0x503f8ad5), less the packet's place. The last two
//   forms inline the finish: its trace is in the task (E142 0x503c5ee7, E125 0x503fc8ef) and the clear, `mov
//   (16,sp),a0; clr d0; mov d0,(a0)`, follows it (E142 0x503c5f51, E125 0x503fca8d at sp + 12): packet + 0 on all
// - reply {fn, from}: REC_FILE's task answers the packet's ObjResponse itself after its finish, `movbu (4 + Free,sp),
//   d1; cmp 0,d1; beq L; ..; mov a2,a0; mov d2,d0; exthu d0; call R; L:` (0x503f5e0c, the call 0x503f5e21), R "REC
//   post_msg_main"'s function (0x503f1192), L from. E145's loop, which inlines the start and the finish, keeps the
//   packet at sp + 8 and has the same test (0x503cf4e6, the call 0x503cf4fb). E129 and E132: recFileInline's reply and
//   its Dst, {fn, from, dst}: their loop answers where Free is set or Dst is 0 (E129 0x503a9165..0x503a9185, E132
//   0x503acb3e..0x503acb5e; E130 0x503d949a..0x503d94ba, E133), so with Dst 0 each frame of a bracketed shot is
//   answered. The E118 family's (recFileFrame) is the same with the packet in a2 (E118 0x504f6568..0x504f6588, at sp +
//   4, E120 sp + 8, E122 sp + 4)
// - settings: the settings read TAKE's fills go through: each fill calls a wrapper for its type (0x5029b30d for a byte,
//   0x5029b3b2 for a signed halfword), which tests the id's low four bits and calls it with the id, a0 and d1 as given
//   (0x5003ea6d); one for all. E139's fills call it themselves (0x5003ea7c), as do the ten bodies' of
//   finding 196
// - take: the bracket test's five fields and the aspect in recImage's order (0x503f2aa9, 0x503f2ac5; 0x503f2bc9), then
//   what the frames differ by: the white-balance steps' A-B and G-M (rec_bracket_update_wb's two bytes, 0x503f32e0,
//   0x503f32f8: +28761, +28762) and the ISO step (+28778, rec_bracket_set_sv's, 0x503f35c3: taken from the record's Sv
//   in the second frame, added in the third; the Sv first and the step taken from it, `sub d1,d0`, on E145 0x503cc57e,
//   E129 0x503a6db9 and E132 0x503a9e0d), each with TAKE's one fill of it, `mov ID,d0; mov 0,a0; clr d1; call S;
//   mov d3,a0; [extbu d0;] movhu d0,(B,a0)` (0x502a753d..0x502a75c1, 0x502a7810); last the record's exposed Sv
//   (+28864, which the ISO's digital gain is taken from, 0x503f3609), TAKE's exposure record's +8 (0x502a843a),
//   setting 41034 by StlRdy1's fill of the record (0x502aab8c); the E118 family's exposure record holds it at +6 (E118
//   0x50222c4d, the copy 0x50213aaf), and its fills have the record in d2 (`mov d2,a0`, 0x5021eb85). Another function
//   there takes the aspect's setting to the same offset through a3 (0x50b126d2, 0x50b126d9): not a fill of this form
// - sv: the record's Sv (+28866, 0x503f35bf), from which REC_IMAGE makes the ISO; TAKE fills it from its own state
// Its shared objects' init, the imgpro unit's init and S-JPEGENC's points are recFile's version's: null (REC_FILE waits
// on its queue alone, the header clear asks no image engine, and S-JPEGENC's points are rec.mjs jpegPoints'). Returns
// the parts, or undefined where the trace table is not found or REC_IMAGE's task or REC_FILE's opens otherwise (none of
// the 16 bodies); throws where a part of it is not found in its shape or is found twice.
const REC_BRACKET_Q = [0xfa, null, null, null, 0xa0, 0x00, 0xc9, null, 0xfa, null, null, null, 0xa0, 0x00, 0xc9, null,
  0xfa, null, null, null, 0xa0, 0x01, 0xc8];
// the same with the ISO count compared with d3, which holds 1 (`mov 1,d3` 0x503d68f6, `cmp d3,d0` 0x503d699c: E130,
// E133 and the E118 family); REC_D3_WRITES: the moves into d3. That one must be the function's first, and none may lie
// between the test and the last return before it (the parts for ART and pixel shift use d3 and return, E118
// 0x504f2d6d..0x504f2dd8)
const REC_BRACKET_D3 = [...REC_BRACKET_Q.slice(0, 20), 0xac, 0xc8], REC_D3_ONE = [0x8f, 0x01], REC_D3_WRITES = [0x0c, 0x2f, 0x83, 0x87, 0x8b, 0x8f];
// the second ISO frame's Sv, `movhu (SV,a2),d1; movhu (STEP,a2),d0; sub d0,d1; movhu d1,(a0)` or `movhu (SV,a2),d0; movhu
// (STEP,a2),d1; sub d1,d0; movhu d0,(a0)` (E145 into (a3)); the exposed Sv after it, `mov EXPOSED,a0; add a2,a0; mov
// a0,(..,sp); ..; movhu (a0),d0; ..; sub d0,d2` in three orders (E144 0x503f3609, E145 0x503cc5bf, E129 0x503a6dff)
const REC_ISO_LESS = [[0xfa, 0x66, null, null, 0xfa, 0x62, null, null, 0xf1, 0x01, 0xf0, 0x74],
  [0xfa, 0x62, null, null, 0xfa, 0x66, null, null, 0xf1, 0x04, 0xf0, 0x70],
  [0xfa, 0x62, null, null, 0xfa, 0x66, null, null, 0xf1, 0x04, 0xf0, 0x73]];
const REC_ISO_BASE = [[0x24, null, null, 0xf1, 0x78, 0x43, null, 0xf0, 0x60, 0x5c, null, 0x1a, 0x18, 0xf1, 0x02],
  [0x24, null, null, 0xf1, 0x78, 0x43, null, 0xf0, 0x60, 0x1a, 0x18, 0xf1, 0x02],
  [0x24, null, null, 0xf1, 0x78, 0x43, null, 0x5b, null, 0xf0, 0x60, 0x2b, 0x08, 0xf1, 0xec, 0xf1, 0x02]];
// rec_bracket_update's aspect: `movbu (ASPECT,am),d0; bra; mov 1,d0; [mov (8,sp),a0;] movbu d0,(ImgAspect,an)`
// (the last: the E118 family's, `movbu (ASPECT,a3),d0; add ImgAspect,d3; bra; mov (8,sp),d3; mov 1,d0; add
// ImgAspect,d3; mov d3,a0; movbu d0,(a0)`, E118 0x504f2f2e); each from ImgAspect's two bytes
const REC_ASPECT_Q = [(lo, hi) => [0xfa, null, null, null, 0xca, 0x04, 0x80, 0x01, 0x5c, 0x08, 0xfa, null, lo, hi],
  (lo, hi) => [0xfa, null, null, null, 0xca, 0x04, 0x80, 0x01, 0xfa, null, lo, hi],
  (lo, hi) => [0xfa, null, null, null, 0xfa, 0xc3, lo, hi, 0xca, 0x0a, 0x5b, null, 0x80, 0x01, 0xfa, 0xc3, lo, hi, 0xf1, 0xec, 0xf0, 0x50]];
// takepic's copy of the exposure record's Sv at +from to the shot's record, from the record's offset's two bytes:
// `movhu (8,am),d0; mov B,a0; add an,a0`, am the exposure record, an the shot's (a2, a3; E139 a3, a2; E142 a0, reloaded
// from the stack, 0x50289270, and a2, as E140, E134, E137, E125, E130 and E133); the E118 family's holds it at +6,
// `movhu (6,a1),d0; movhu d0,(B,a0)` (E118 0x50213aaf)
const TAKE_SV_COPY = [[8, (lo, hi) => [0xf8, 0x62, 0x08, 0x24, lo, hi, 0xf1, 0x7c]], [8, (lo, hi) => [0xf8, 0x63, 0x08, 0x24, lo, hi, 0xf1, 0x78]],
  [8, (lo, hi) => [0xf8, 0x60, 0x08, 0x24, lo, hi, 0xf1, 0x78]], [6, (lo, hi) => [0xf8, 0x61, 0x06, 0xfa, 0x70, lo, hi]]];
const SHOT_SV_EXPOSED = 41034, REC_WRAPPER_SPAN = 0x40;
// StlRdy1's fill of the exposure record from the settings read, `mov 0,a0; clr d1; call; movhu d0,(from,a2)`
const TAKE_SV_FILL = (from) => [0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf8, 0x72, from];
// TAKE's fill of the shot's record: the same read, then `mov d3,a0` or `mov d2,a0` (the E118 family, 0x5021eb85)
const TAKE_FIELD_FILL = [0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf1], TAKE_FIELD_REGS = [0xec, 0xe8];
const REC_ALIVE_CLEAR = [0x5c, null, 0x00, 0x60];
export function recImageQueue(img, kcb, rec) {
  const rule = 'recImageQueue', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  const bracketEntry = recTraced(img, scan, rule, 'rec_bracket_entry', 0x3101);
  if (bracketEntry === undefined) return undefined;
  // the code from `from` to its first return, within span bytes: the instructions, and the calls among them
  const walk = (from, span) => { const v = []; for (let p = from; p < from + span && !isRet(img, p); p = step(p)) v.push(p); return v; };
  const callsIn = (from, span) => walk(from, span).filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) }));
  // the task
  const rows = taskRows(img, kcb, rule).filter(({ entry }) => callsIn(entry - 0x50000000, REC_IMAGE_SPAN).some((c) => c.to === bracketEntry));
  if (rows.length > 1) throw new Error(`${rule}: ${rows.length} static tasks call rec_bracket_entry ${D(bracketEntry)}, want one`);
  if (!rows.length) return undefined;
  const [task] = rows, e = task.entry - 0x50000000, calls = callsIn(e, REC_IMAGE_SPAN), recv = calls[0];
  // where a loop's receive at c has its packet: `movhu (Q),d0; mov aN,a0; exth d0; call`, aN (a2 or a3) set before it
  // by `mov sp,aN; inc4 aN` or `mov sp,aN; add K,aN`: {at: the packet's place from sp, inlined: whether aN is a3}; else
  // null
  const packetAt = (t, c) => {
    if (!c || c.to !== recv.to || c.at - t < 8) return null;
    const inlined = bytesAt(img, c.at - 8, REC_INLINE_RECV), n = inlined ? 3 : 2;
    if (!inlined && !bytesAt(img, c.at - 8, REC_QUEUE_RECV)) return null;
    const set = walk(t, c.at - t).filter((p) => img[p] === (0x3c | n)).pop();
    if (set === undefined) return null;
    const at = img[set + 1] === (0x50 | n) ? 4 : img[set + 1] === (0x20 | n) ? img[set + 2] : null;
    return at === null ? null : { at, inlined };
  };
  // (REC_FILE's loop keeps the packet in a2, or, where it inlines the start and the finish, in a3)
  const file = rec.task.entry - 0x50000000, fileCalls = callsIn(file, REC_INLINE_SPAN);
  const packet = packetAt(e, recv), filePacket = packetAt(file, fileCalls[0]);
  if (packet === null || filePacket === null) return undefined;
  // the one place of one of the forms from `from` to `to`, or null
  const oneOf = (forms, what, from, to) => {
    const at = forms.map((f) => oneAt(img, f, rule, what, from, to)).filter((o) => o !== null);
    if (at.length > 1) throw new Error(`${rule}: ${what} at ${at.map(D).join(', ')}, want one`);
    return at.length ? at[0] : null;
  };
  const traced = (name, kind) => {
    const fn = recTraced(img, scan, rule, name, kind);
    if (fn === undefined) throw new Error(`${rule}: no function holds the trace of "${name}" (kind 0x${kind.toString(16)})`);
    return fn;
  };
  const queue = u32(img, recv.at - 6);
  // pAlive's clear, `mov (K,sp),a0; clr d0; mov d0,(a0)`: right after the call of rec_make_image_finish, or, where the
  // task inlines it, the one after its trace in the task
  const loop = walk(e, REC_INLINE_SPAN), inTask = new Set(loop), traces = recTraceSites(img, scan, 'rec_make_image_finish', 0x3101).filter((t) => inTask.has(t));
  let clear;
  if (traces.length) {
    const clears = loop.filter((p) => p > traces[0] && bytesAt(img, p, REC_ALIVE_CLEAR));
    if (traces.length > 1 || clears.length !== 1) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} has ${traces.length} traces of rec_make_image_finish and ${clears.length} clears of a word through the packet after it, want one each`);
    [clear] = clears;
  } else {
    const finish = traced('rec_make_image_finish', 0x3101), fin = calls.find((c) => c.to === finish);
    clear = fin ? fin.at + fin.len : -1;
    if (clear < 0 || !bytesAt(img, clear, REC_ALIVE_CLEAR)) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} clears no word through the packet after rec_make_image_finish ${D(finish)}`);
  }
  const alive = img[clear + 1] - packet.at;
  if (alive < 0) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} clears a word through sp + ${img[clear + 1]}, before its packet at sp + ${packet.at}`);
  // REC_FILE's reply in its task's loop
  const reply = traced('REC post_msg_main', 0x1101), body = walk(file, REC_INLINE_SPAN), rc = fileCalls.filter((c) => c.to === reply);
  let answer;
  if (rec.reply) {
    const { Free, Dst } = rec.packet.fields, P = filePacket.at, end = body.filter((p) => bytesAt(img, p, REC_INLINE_END.with(REC_INLINE_END_REG, filePacket.inlined ? 0x9c : 0x98)));
    if (end.length !== 1 || img[end[0] + 2] - P !== Free || (Dst !== undefined && img[end[0] + 9] - P !== Dst) || rc.length !== 1 || rec.reply.fn !== 0x50000000 + reply || rec.reply.from !== 0x50000000 + rc[0].at + rc[0].len) throw new Error(`${rule}: REC_FILE's task ${D(file)} ends ${end.length} times in the tests of Free (sp + ${P + Free}) and Dst and calls "REC post_msg_main" ${D(reply)} ${rc.length} times, want fact rec_file's one reply ${h8(rec.reply.fn)}`);
    answer = { ...rec.reply, dst: img[end[0] + 9] - P };
  } else {
    const { at: P, inlined } = filePacket, F = P + rec.packet.fields.Free, free = body.filter((p) => bytesAt(img, p, [0xfa, 0xb9, F & 0xff, F >> 8, 0xa5, 0x00, 0xc8]));
    // (the last test: E145's loop tests Free once more before it, with the packet's halfword +204, 0x503cf4af)
    const last = free[free.length - 1];
    if (rc.length !== 1 || free.length !== (inlined ? 2 : 1) || last + 6 + (img[last + 7] << 24 >> 24) !== rc[0].at + rc[0].len) throw new Error(`${rule}: REC_FILE's task ${D(file)} replies by "REC post_msg_main" ${D(reply)} ${rc.length} times and tests Free (sp + ${F}) ${free.length} times, want one reply that the test skips`);
    answer = { fn: 0x50000000 + reply, from: 0x50000000 + rc[0].at + rc[0].len };
  }
  // the record fields the task reads
  const bracketUpdate = traced('rec_bracket_update', 0x3100);
  // (An the record: a3 on E144, a2 on E139 0x503effa5)
  const tests = [2, 3].map((r) => oneOf([REC_BRACKET_Q, REC_BRACKET_D3].map((f) => f.with(1, 0x60 | r).with(9, 0x60 | r).with(17, 0x40 | r)), 'bracket tests', bracketEntry, bracketEntry + REC_IMAGE_SPAN));
  const an = tests[0] !== null ? 2 : 3, bt = tests[0] !== null && tests[1] !== null ? null : tests[an - 2];
  if (bt !== null && img[bt + 20] === REC_BRACKET_D3[20]) {
    const sets = [];
    let ret = -1;
    for (let p = bracketEntry; p < bt; p = step(p)) if (isRet(img, p)) ret = p; else if (REC_D3_WRITES.includes(img[p])) sets.push(p);
    if (!sets.length || !bytesAt(img, sets[0], REC_D3_ONE) || (sets.length > 1 && sets[sets.length - 1] > ret)) throw new Error(`${rule}: rec_bracket_entry ${D(bracketEntry)} compares the ISO count with d3, which it does not keep at 1 (its writes ${sets.map(D).join(', ')})`);
  }
  // (the ISO count into d0; E129 and E132 into d1)
  const pair = bt === null ? null : oneOf([0x40 | an, 0x44 | an].map((r) => [0xfa, null, null, null, 0xfa, null, null, null, 0xfa, r, img[bt + 18], img[bt + 19]]), 'products of the bracket counts', bt + 22, bt + 0x40);
  if (pair === null || (img[pair + 1] & 0xf3) !== (0x60 | an) || (img[pair + 5] & 0xf3) !== (0x60 | an)) throw new Error(`${rule}: rec_bracket_entry ${D(bracketEntry)} has no bracket test with a product of its counts after it`);
  const IA = rec.packet.fields.ImgAspect;
  const as = oneOf(REC_ASPECT_Q.map((f) => f(IA & 0xff, IA >> 8)), 'aspect reads', bracketUpdate, bracketUpdate + REC_IMAGE_SPAN);
  if (as === null || (img[as + 1] & 0xfc) !== 0x40) throw new Error(`${rule}: rec_bracket_update ${D(bracketUpdate)} sets ImgAspect (+${IA}) from no record field`);
  // the ISO frames: the record's Sv less its step, and the exposed Sv behind it; the white balance's: the two bytes of
  // the nine-frame part
  const setSv = traced('rec_bracket_set_sv', 0x3101), less = oneOf(REC_ISO_LESS, "ISO bracket's second frames", setSv, setSv + REC_IMAGE_SPAN);
  const base = less === null ? null : oneOf(REC_ISO_BASE, "ISO bracket's exposed Sv", less, setSv + REC_IMAGE_SPAN);
  if (base === null) throw new Error(`${rule}: rec_bracket_set_sv ${D(setSv)} has no ISO bracket's step`);
  const sv = u16(less + 2), wb = traced('rec_bracket_update_wb', 0x3101), steps = walk(wb, REC_IMAGE_SPAN).filter((p) => img[p] === 0xfa && img[p + 1] === 0x42).map((p) => u16(p + 2));
  if (steps.length !== 2 || steps[0] === steps[1]) throw new Error(`${rule}: rec_bracket_update_wb ${D(wb)} reads the steps +${steps.join(', +')} for its nine frames, want two`);
  const fields = [[u16(bt + 2), 2], [u16(bt + 10), 2], [u16(pair + 2), 2], [u16(pair + 6), 2], [u16(bt + 18), 1], [u16(as + 2), 1], [steps[0], 1], [steps[1], 1], [u16(less + 6), 2]];
  // TAKE's fill of each; the settings read, or the one a wrapper of it ends in: `exthu d2; mov d2,d1; mov a2,a0; mov
  // d3,d0; call`
  const reads = new Set(), take = [];
  const readOf = (w) => { const c = callsIn(w, REC_WRAPPER_SPAN).pop(); reads.add(c && bytesAt(img, c.at - 4, [0x1e, 0x89, 0x98, 0x8c]) ? c.to : w); };
  const idBefore = (o) => (img[o - 6] === 0xfc && img[o - 5] === 0xcc ? u32(img, o - 4) : img[o - 3] === 0x2c ? u16(o - 2) : null);
  for (const [at, n] of fields) {
    const sites = [];
    for (let o = img.indexOf(0x90); o >= 0; o = img.indexOf(0x90, o + 1)) {
      if (!bytesAt(img, o, TAKE_FIELD_FILL) || !TAKE_FIELD_REGS.includes(img[o + TAKE_FIELD_FILL.length])) continue;
      const w = o + (img[o + 12] === 0x14 ? 13 : 12), id = idBefore(o);
      if (id !== null && bytesAt(img, w, [0xfa, n === 2 ? 0x70 : 0x50, at & 0xff, at >> 8])) sites.push({ id, wrapper: callAt(img, o + 3).to });
    }
    if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} fills of the record's +${at} from the settings store, want one`);
    take.push([sites[0].id, at, n]); readOf(sites[0].wrapper);
  }
  // the exposed Sv: takepic's copy of the exposure record's +8 (or +6), which StlRdy1's fill takes from the settings
  // store
  const exposed = u16(base + 1), copies = TAKE_SV_COPY.filter(([, f]) => oneAt(img, f(exposed & 0xff, exposed >> 8), rule, "copies of the exposure record's Sv") !== null), from = copies[0]?.[0] ?? 8;
  const svs = [];
  for (let o = img.indexOf(0x90); o >= 0; o = img.indexOf(0x90, o + 1)) if (bytesAt(img, o, TAKE_SV_FILL(from)) && idBefore(o) === SHOT_SV_EXPOSED) svs.push(o);
  if (copies.length !== 1 || svs.length !== 1) throw new Error(`${rule}: ${copies.length} copies of the exposure record's Sv into the record's +${exposed}, and ${svs.length} fills of its +${from} from setting ${SHOT_SV_EXPOSED}, want one each`);
  take.push([SHOT_SV_EXPOSED, exposed, 2]); readOf(callAt(img, svs[0] + 3).to);
  if (reads.size !== 1) throw new Error(`${rule}: TAKE's fills end in ${reads.size} settings reads, want one`);
  return {
    task: { id: task.id, entry: task.entry, queue }, shared: null, imgpro: null, reply: answer,
    alive, settings: 0x50000000 + [...reads][0], take, sv, encode: null,
  };
}

// Dual Independent's second image (fact 'dual_slot', src/lab/rec.mjs record and image_native; docs/hle-gaps/4.8.md
// 4.8.24, 4.8.28), read where recFile reads REC_FILE (rec, its result: E143, E146, E147). D on E143 and E146 unless
// tagged:
// - one, two, types: REC_IMAGE's settings copy for a double-slot mode with Media 1 alone, `mov T2,a0; add a2,a0; movhu
//   (a0),d0; mov ET,d3; add d2,d3; mov d3,a1; movhu d0,(a1); movhu (a0),d0; movhu d0,(T1,a2); movhu (a0),d0; movhu
//   d0,(abs); movhu (B,a2),d0; movhu d0,(A,a2)` three times (E143 0x5053de93, E146 0x5051b739), one site: the shot
//   record's file types of the first and the second slot [T1, T2] (+37896, +37898; E146 +37548, +37550: TAKE's fill
//   writes 0 for a JPEG quality there, 0x503bbb19, E146 0x503bc446), the second slot's image settings two [B] and the
//   first slot's one [A] (+38000, +38016, +38020 and +37998, +38014, +38018; E146 +37652, +37668, +37672 and +37650,
//   +37666, +37670), ET the packet's ExifFileType
// - the double-slot test (E143 0x5053dd22, E146 0x5051b5c8): rec_jpeg_exec's (rec's traced) call of it that, where it
//   answers, reads SlotNo and tests it for 1, `call T; exthu d0; cmp 0,d0; beq; [mov d3,a0; mov (a0),a0;] movbu
//   (S,An),d0; cmp 1,d0; bne`, one call; T reads the shot record's two in turn, `movhu (B,a0),d2` (0x5053dd4a..), and
//   the packet's ExifFileType and ExifFileTypeDoubleSlot, `movhu (ET,a2),d1` (0x5053dd78, 0x5053dd80)
// - slot {record, at}, addr, size: SlotNo, BuffAddrDoubleSlot and BuffSizeDoubleSlot by the packet dump's names
//   (recDump): SlotNo the packet's +313 on E143 (record null), on E146 the image record's +49 (record: the packet's
//   word that points at it, +180, rec.jpeg.image.record.at; rec_jpeg_exec's d3 is the packet + 180, E146 0x50527887);
//   the SlotNo read above at the dump's offset, in the record's form (`mov d3,a0; mov (a0),a0`) where the dump's is
//   the record's; after it, up to rec_jpeg_exec's `jmp`, its two stores `mov Dm,(d16,An)` at the dump's
//   BuffSizeDoubleSlot and BuffAddrDoubleSlot, in this order (E143 0x505499a9, 0x505499ad: +172, +168; E146 0x50527a72,
//   0x50527a78: +160, +156)
// Returns the parts in DUAL_SLOT_E143's shape; throws where a part is not found in its shape or is found twice.
const DUAL_COPY = [0x24, null, null, 0xf1, 0x78, 0xf0, 0x60, 0x2f, null, null, 0xeb, 0xf1, 0xed, 0xf0, 0x71, 0xf0, 0x60, 0xfc, 0x72, null, null, null, null,
  0xf0, 0x60, 0xfc, 0x83, null, null, null, null,
  0xfc, 0x62, null, null, null, null, 0xfc, 0x72, null, null, null, null, 0xfc, 0x62, null, null, null, null, 0xfc, 0x72, null, null, null, null,
  0xfc, 0x62, null, null, null, null, 0xfc, 0x72, null, null, null, null];
const DUAL_EXEC_SPAN = 0x800, DUAL_TEST_SPAN = 0x80, DUAL_STORE_SPAN = 0x20;
export function dualSlot(img, rec) {
  const rule = 'dualSlot', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // REC_IMAGE's settings copy: the types, two and one
  const cp = oneAt(img, DUAL_COPY, rule, 'settings copies for Media 1 alone');
  if (cp === null) throw new Error(`${rule}: no settings copy for Media 1 alone in REC_IMAGE's form`);
  const et = u16(cp + 8), types = [u32(img, cp + 19), u16(cp + 1)];
  const two = [0, 1, 2].map((k) => u32(img, cp + 33 + 12 * k)), one = [0, 1, 2].map((k) => u32(img, cp + 39 + 12 * k));
  // the dump's names
  const named = recDump(img), field = (name, width) => {
    const f = named?.get(name);
    if (f?.width !== width) throw new Error(`${rule}: the packet dump names no ${width}-byte ${name} (${JSON.stringify(f)})`);
    return f;
  };
  const slotNo = field('SlotNo', 1), addr = field('BuffAddrDoubleSlot', 4), size = field('BuffSizeDoubleSlot', 4);
  const ft = field('ExifFileType', 2), ft2 = field('ExifFileTypeDoubleSlot', 2);
  if ([addr, size, ft, ft2].some((f) => f.ptr !== null)) throw new Error(`${rule}: the dump's BuffAddrDoubleSlot, BuffSizeDoubleSlot, ExifFileType or ExifFileTypeDoubleSlot is not the packet's`);
  if (ft.at !== et || ft2.at !== et + 2) throw new Error(`${rule}: the settings copy ${D(cp)} writes ExifFileType at +${et}, the dump names +${ft.at} and +${ft2.at}`);
  const record = slotNo.ptr;
  if (record !== null && record !== rec.jpeg.image?.record?.at) throw new Error(`${rule}: the dump's SlotNo is in a record at the packet's +${record}, not REC_IMAGE's image record (+${rec.jpeg.image?.record?.at})`);
  // rec_jpeg_exec's call of the double-slot test before its SlotNo test, and the two stores after it
  const scan = recTraceScan(img, rule), exec = scan && recTraced(img, scan, rule, 'rec_jpeg_exec', REC_ENTRY_TRACE);
  if (exec == null) throw new Error(`${rule}: no rec_jpeg_exec by its trace`);
  const read = record === null ? [0xfa, null, slotNo.at & 0xff, slotNo.at >> 8] : [0xf1, 0xec, 0xf0, 0x00, 0xf8, 0x40, slotNo.at];
  const hits = [];
  for (let p = exec; p < exec + DUAL_EXEC_SPAN; p = step(p)) {
    const c = callAt(img, p);
    if (!c) continue;
    const q = p + c.len, r = q + 5;
    if (!bytesAt(img, q, [0x1c, 0xa0, 0x00, 0xc8, null]) || !bytesAt(img, r, read) || !bytesAt(img, r + read.length, [0xa0, 0x01, 0xc9])) continue;
    if (record === null && (img[r + 1] & 0xfc) !== 0x40) continue;          // movbu (d16,An),d0
    const stores = [];
    for (let s = r + read.length + 4; s < r + read.length + 4 + DUAL_STORE_SPAN && img[s] !== 0xcc; s = step(s)) if (img[s] === 0xfa && (img[s + 1] & 0xf0) === 0x10) stores.push(u16(s + 2));
    hits.push({ at: p, test: c.to, stores });
  }
  if (hits.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} tests SlotNo (+${slotNo.at}${record === null ? '' : ` of the record at +${record}`}) for 1 after ${hits.length} calls, want one`);
  const [{ test, stores }] = hits;
  if (stores.length !== 2 || !stores.includes(addr.at) || !stores.includes(size.at)) throw new Error(`${rule}: rec_jpeg_exec's stores after its SlotNo test are at +${stores.join(', +')}, not BuffAddrDoubleSlot +${addr.at} and BuffSizeDoubleSlot +${size.at}`);
  // the double-slot test's reads
  const reads = [], typeReads = [];
  for (let p = test; p < test + DUAL_TEST_SPAN && !isRet(img, p); p = step(p)) {
    if (img[p] === 0xfc && img[p + 1] === 0x68) reads.push(u32(img, p + 2));
    if (img[p] === 0xfa && img[p + 1] === 0x66) typeReads.push(u16(p + 2));
  }
  if (JSON.stringify(reads) !== JSON.stringify(two) || JSON.stringify(typeReads) !== JSON.stringify([ft.at, ft2.at])) {
    throw new Error(`${rule}: the double-slot test ${D(test)} reads the shot record's +${reads.join(', +')} and the packet's +${typeReads.join(', +')}, not the second slot's +${two.join(', +')} and ExifFileType +${ft.at}, +${ft2.at}`);
  }
  return { slot: { record, at: slotNo.at }, addr: addr.at, size: size.at, one, two, types };
}

// TAKE's request protocol as S-MODPOST and S-TAKERDY take it (fact 'take_requests', src/lab/camapp.mjs; docs/hle-gaps/4.1.md
// 4.1.11, 4.1.12, 4.1.13), read at the E143 functions' places where recFile reads REC_FILE (E143, E146, E147). D on
// E143 unless tagged; each site is E143's instructions with addresses, displacements and the values read left open
// (the direct post's first stack store too: no form here is a 32-byte run of the firmware's bytes, bin/pubaudit.mjs;
// X: E146 and E147 hold every form):
// - api_post: OlyQeWr's return in the API's direct post (TAKE_API_POST_E143, the call 36 bytes on), through which the
//   take API's control 0x40 posts TAKE_EXEC {0, 0, control_post, 0}: `mov (24,sp),d0; clr d1; mov imm8,a0; call` at
//   TAKE_CONTROL_40_E143 (control_post the imm8); take_send: OlyQeWr's return in TAKE's send (TAKE_SEND_E143, 10 on)
// - func29: TAKE_FUNC's command 29 from its one-shot sender (TAKE_FUNC29_E143): the start-up flag tested, set to 1
//   (the same byte), the command stored at (12,sp), the parameter's mov imm32 at (16,sp), and the call of TAKE's send
// - kind_at: the take API's (TAKE_API_E143) default branch `clr d0; mov d0,(44,sp); mov d0,(d8,a2); exthu d2; mov d2,d0;
//   call`, one in its first TAKE_API_SPAN bytes: the request's command (44,sp) and the packet's kind (+d8) both 0
// - queue_at: TAKE_MAIN's keep of the packet's event queue `mov (d8,a2),d1; mov d1,(abs32)` (TAKE_PACKET_KEEP_E143);
//   event: RdyFcsRdy2's post of its module event `mov (abs32),d0; mov imm32,d1; mov 0,a0; call` to TAKE's reply helper
//   (TAKE_EVENT_POST_E143, TAKE_REPLY_E143) from the word the keep wrote
// - TAKE_MAIN's state table, loaded at its loop's head (TAKE_MAIN_E143: 15 bytes of frame set-up, then `mov
//   imm32,a3`; 20 bytes a state, +4 its name, +12 its command table of 8-byte {u16 command, u16, handler} rows ended by
//   0xffff): Idle's table holds the take-ready and its stop (0, 7), RdyTrig2Wait's the stop, takePicture and High Res
//   Shot's take-picture request (7, 11, 18; TAKE_COMMANDS, docs/hle-gaps/4.3.md 4.3.75); X on E143 and E147: the rows the probe's TAKE_MAIN dispatches (docs/hle-gaps/4.1.md 4.1.7)
// The bodies before the OM-1 (docs/model-survey.md finding 192; D on E144, E148 and E139) hold two sites in another form:
// - the one-shot sender stores 255 beside its flag, an imm16, where E143 stores 63, an imm8 (FUNC29_OLD_FORM, E144
//   0x5028ecb5), so what follows stands one byte on
// - the keep, where the port does not place it (E144), is found by its word, the one the event post reads: the one
//   store of it that a load from the packet feeds (keepForms; E144 0x502acd62, an address load between the two)
// Further back the same code has other stack frames, so the frame bytes are left open and one slot is checked against
// the next, and three sites have another form (finding 198; D):
// - the one-shot sender traces its call first (`mov 102,d0; mov 128,d1; call`: E130 0x5028f404, E129 0x5026082d, E132
//   0x502608c9, E145 0x5027165b; `mov 14,d1` on E133, 0x5027d24c): FUNC29_TRACES, stepped over
// - the keep is `mov (4,a2),d0; mov d0,(W)` on E129, E132 and E145 (0x5027b3a0, 0x5028c6ee; the store 0x5027b76d)
// - the state table has 33 rows on E130, E129, E132 and E145, 34 to 37 on the others: it ends at the first row whose
//   first word is not its number (takeStates)
// Throws where a form or a command row is missing
const takeStates = (img, table) => {
  let n = 0;
  while (table + TAKE_STATE_BYTES * (n + 1) <= img.length && u32(img, table + TAKE_STATE_BYTES * n) === n) n += 1;
  return n;
};
const TAKE_API_SPAN = 0x400, TAKE_STATES = 35, TAKE_STATE_BYTES = 20, TAKE_ROWS_MAX = 64;
const API_POST_FORM = [0x93, 0x90, 0x10, 0xf1, 0x7c, 0x43, 0x10, 0x70, 0x95, 0x08, 0x42, null, 0xf1, 0x7d, 0x47, 0x0c, 0x71, 0x9d,
  0x42, 0x1c, 0x51, 0x71, 0x3c, 0x20, 0x18, 0x04, 0xa4, 0xc8, 0x08, 0x85, 0xff, 0xa4, 0xc8, 0x03, 0x75, 0x73, 0xdd, null, null, null, null, 0xf0, null];
// API 0x20030, the application's zoom requests (S-MODPOST; E143 0x504100f2): by its kind 1, 3, 2, 4 and two more it
// chooses the command 2, 9, 1, 8, 7 or 6 (`mov command,d2; cmp kind,d3; beq`, the chain below) and posts {0, 0,
// command, 0} to ZOOM_EXEC through the API's direct post; its kind 0 is command 3, a synchronous send. The zoom's task
// answers a post only where its word 0 is not 0 (the receive and the test: E120 0x501ef050 and 0x501ef0d2, E130
// 0x50281862 and 0x502818fa, the same bytes on the others). {post: OlyQeWr's return in the direct post, commands}: read
// so on every body but the TGs, whose zoom API chooses by a table (E145 0x502d1346) and has other commands: null there
const ZOOM_CHAIN = [0x8a, 2, 0xaf, 1, 0xc8, null, 0x8a, 9, 0xaf, 3, 0xc8, null, 0x8a, 1, 0xaf, 2, 0xc8, null, 0x8a, 8, 0xaf, 4, 0xc8, null, 0x8a, 7];
const ZOOM_POST_SPAN = 0xa4;
export function zoomPosts(img) {
  const rule = 'zoomPosts', chains = findBytes(img, ZOOM_CHAIN);
  if (!chains.length) return null;
  const posts = findBytes(img, API_POST_FORM);
  if (chains.length !== 1 || posts.length !== 1) throw new Error(`${rule}: ${chains.length} command chains and ${posts.length} direct posts, want one each`);
  const [o] = chains, [post] = posts, last = o + ZOOM_CHAIN.length;                 // then `cmp`, 1 or 2 bytes, and `beq`
  if (![3, 4].some((k) => bytesAt(img, last + k, [0x8a, 6]))) throw new Error(`${rule}: no command 6 at the end of the chain at ${h8(0x50000000 + o)}`);
  let n = 0;
  for (let k = last; k < last + ZOOM_POST_SPAN; k++) if (callAt(img, k)?.to === post) n += 1;
  if (n !== 1) throw new Error(`${rule}: ${n} calls of the direct post after the chain at ${h8(0x50000000 + o)}, want 1`);
  return { post: 0x50000000 + post + API_POST_FORM.length, commands: [2, 9, 1, 8, 7, 6] };
}
const TAKE_SEND_FORM = [0x83, 0x43, null, 0x46, null, 0x3c, 0x20, null, 0xf1, 0xd5, 0xdd, null, null, null, null, 0xf0, null];
const CONTROL_POST_FORM = [0x58, 0x18, 0x04, 0x90, null, 0xdd, null, null, null, null, 0xe0, 0x10];
const FUNC29_FORM = [0xfc, 0xa8, null, null, null, null, 0xa0, 0x00, 0xc9, null, 0x80, 0x01, 0xfc, 0x82, null, null, null, null,
  0x80, 0x3f, 0xfc, 0x83, null, null, null, null, 0x80, null, 0x42, 0x0c, 0xfc, 0xcc, null, null, null, null, 0x42, 0x10, 0x00,
  0x42, 0x08, 0x42, 0x04, 0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x50, 0x85, 0x10, 0xfc, 0xdd, 0xff, 0xff, 0xff, 0xff,
  0xdd, null, null, null, null, 0xc0, null];
const FUNC29_TRACES = [[0x80, 0x66, 0x2d, 0x80, 0x00, 0xdd, null, null, null, null, null, null], [0x80, 0x66, 0x85, 0x0e, 0xdd, null, null, null, null, null, null]];
const FUNC29_OLD_FORM = [...FUNC29_FORM.slice(0, 18), 0x2c, null, null, ...FUNC29_FORM.slice(20)];
const keepForms = (w) => [[0xf8, 0x06, null, 0xfc, 0x85, ...le32(w)], [0xf8, 0x02, null, 0xfc, 0xdd, null, null, null, null, 0xfc, 0x81, ...le32(w)],
  [0xf8, 0x02, null, 0xfc, 0x81, ...le32(w)]];
const KIND_FORM = [0x00, 0x42, null, 0xf8, 0x12, null, 0x1e, 0x88, 0xcd];
const KEEP_FORM = [0xf8, 0x06, null, 0xfc, 0x85, null, null, null, null];
const EVENT_FORM = [0xfc, 0xa4, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x90, 0x00, 0xdd, null, null, null, null, null, null];
const MAIN_FORM = [0xcf, 0xf0, 0xf8, 0xfe, null, 0x3c, 0x20, null, 0x43, null, 0x3c, 0x20, null, 0x43, null, 0xfc, 0xdf];
export function takeRequests(img, at, qewr) {
  const rule = 'takeRequests', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const site = (e143, back, form, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    const o = p - 0x50000000 - back;
    if (!bytesAt(img, o, form)) throw new Error(`${rule}: ${what} at ${D(o)} is not E143's form`);
    return o;
  };
  const callTo = (o, to, what) => { const c = callAt(img, o); if (!c || c.to !== to) throw new Error(`${rule}: ${what}'s call at ${D(o)} is not to ${D(to)}`); return o + c.len; };
  if (qewr === null) throw new Error(`${rule}: OlyQeWr is not placed`);
  const q = qewr - 0x50000000, post = site(TAKE_API_POST_E143, 0, API_POST_FORM, 'the API\'s direct post'), send = site(TAKE_SEND_E143, 0, TAKE_SEND_FORM, 'TAKE\'s send');
  if (img[send + 4] !== img[send + 2] + 4 || img[send + 7] !== img[send + 2]) throw new Error(`${rule}: TAKE's send at ${D(send)} stores its words at +${img[send + 2]} and +${img[send + 4]} and sends +${img[send + 7]}`);
  const api_post = 0x50000000 + callTo(post + 36, q, 'the API\'s direct post'), take_send = 0x50000000 + callTo(send + 10, q, 'TAKE\'s send');
  const c40 = site(TAKE_CONTROL_40_E143, 0, CONTROL_POST_FORM, 'the take API\'s control-0x40 post');
  const f29at = at(TAKE_FUNC29_E143), trace = f29at === null ? 0 : FUNC29_TRACES.find((f) => bytesAt(img, f29at - 0x50000000, f))?.length ?? 0;
  const wide = f29at !== null && bytesAt(img, f29at - 0x50000000 + trace, FUNC29_OLD_FORM) ? 1 : 0;
  const f29 = site(TAKE_FUNC29_E143, -trace, wide ? FUNC29_OLD_FORM : FUNC29_FORM, 'TAKE_FUNC 29\'s sender');
  if (u32(img, f29 + 2) !== u32(img, f29 + 14)) throw new Error(`${rule}: TAKE_FUNC 29's sender ${D(f29)} tests ${h8(u32(img, f29 + 2))} and sets ${h8(u32(img, f29 + 14))}`);
  callTo(f29 + wide + 60, send, 'TAKE_FUNC 29\'s sender');
  const apiAt = at(TAKE_API_E143);
  if (apiAt === null) throw new Error(`${rule}: the take API (E143 ${h8(TAKE_API_E143)}) is not placed`);
  const kind = oneAt(img, KIND_FORM, rule, 'default kind stores in the take API', apiAt - 0x50000000, apiAt - 0x50000000 + TAKE_API_SPAN);
  if (kind === null) throw new Error(`${rule}: no default kind store in the take API ${h8(apiAt)}'s first 0x${TAKE_API_SPAN.toString(16)} bytes`);
  const ev = site(TAKE_EVENT_POST_E143, 14, EVENT_FORM, 'TAKE_MAIN\'s event post');
  let keep, kept;
  if (at(TAKE_PACKET_KEEP_E143) !== null) {
    keep = site(TAKE_PACKET_KEEP_E143, 3, KEEP_FORM, 'TAKE_MAIN\'s packet keep');
    kept = u32(img, keep + 5);
  } else {
    kept = u32(img, ev + 2);
    const found = keepForms(kept).map((f) => oneAt(img, f, rule, `keeps of the packet's queue in ${h8(kept)}`)).filter((o) => o !== null);
    if (found.length !== 1) throw new Error(`${rule}: ${found.length} loads from the packet kept in ${h8(kept)}, the word of TAKE_MAIN's event post ${D(ev)}, want one`);
    [keep] = found;
  }
  const reply = at(TAKE_REPLY_E143);
  if (reply === null) throw new Error(`${rule}: TAKE's reply helper (E143 ${h8(TAKE_REPLY_E143)}) is not placed`);
  callTo(ev + 14, reply - 0x50000000, 'TAKE_MAIN\'s event post');
  if (u32(img, ev + 2) !== kept) throw new Error(`${rule}: TAKE_MAIN's event post ${D(ev)} reads ${h8(u32(img, ev + 2))}, its packet keep ${D(keep)} writes ${h8(kept)}`);
  const main = site(TAKE_MAIN_E143, 0, MAIN_FORM, 'TAKE_MAIN\'s loop'), table = u32(img, main + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const rows = (t) => { const out = []; for (let k = 0, p = t - base; k < TAKE_ROWS_MAX && p >= 0 && p + 2 <= img.length; k++, p += 8) { const c = img[p] | img[p + 1] << 8; if (c === 0xffff) return out; out.push(c); } return null; };
  for (const [name, want] of Object.entries(TAKE_COMMANDS)) {
    const n = [...Array(takeStates(img, table)).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === name);
    if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${name} in TAKE_MAIN's table ${h8(table + base)}, want one`);
    const got = rows(u32(img, table + TAKE_STATE_BYTES * n[0] + 12));
    if (!got || !want.every((c) => got.includes(c))) throw new Error(`${rule}: TAKE_MAIN's ${name} takes the commands ${got?.join(', ') ?? '(no ended table)'}, not ${want.join(', ')}`);
  }
  return { api_post, take_send, control_post: img[c40 + 4], func29: { command: img[f29 + wide + 27], param: u32(img, f29 + wide + 32) },
    kind_at: img[kind + 5], queue_at: img[keep + 2], event: u32(img, ev + 8) };
}

// TAKE's take-complete module event as S-TAKECMPL posts it (fact 'take_complete', src/lab/camapp.mjs; docs/hle-gaps/4.1.md
// 4.1.17, 4.1.19), read at the E143 places where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; each
// site is E143's instructions with the addresses and values read left open (X: E146 and E147 hold both forms):
// - the post: StlEnd2's deferred function (0x503b409c) posts the event to the requester's queue, `mov 0,a0; mov
//   (W),d0; mov EVENT,d1; call` to TAKE's reply helper (TAKE_COMPLETE_POST_E143, TAKE_REPLY_E143: 0x503b41e1..ef), and
//   is one of the functions StlEnd2's entry registers (`mov F,a0` with F the function's run-time address, in the first
//   TAKE_CMPL_ENTRY_SPAN bytes of the entry TAKE_MAIN's state table names StlEnd2, the table as takeRequests reads it;
//   the post TAKE_CMPL_SPAN bytes after F at most)
// - queue_at: Standby's command 11 handler's keep of the take-picture request packet's queue word, `cmp 11,d0; beq;
//   cmp 18,d0; beq; jmp; mov (OFF,a3),d0; ..; mov d0,(W)` (TAKE_COMPLETE_KEEP_E143: 0x503b7901..0x503b7911), whose
//   word W must be the one the post reads
// The bodies without a sequence controller (docs/model-survey.md finding 198; D) hold the packet in a1, `mov (OFF,a1),d0`,
// their store of W four or five bytes on (E142 0x5028470c, E140 0x50293753, E130 0x502a0a46, E133 0x5028fe48, E129
// 0x50271468, E132 0x50271597, E145 0x502825b0). Of the twenty posts through
// the keep's W, `mov (W),d0; mov EVENT,d1; [mov 0,a0;] call`, one is in a function StlEnd2's entry registers: the
// take-complete one, taken where the port has no place for it (E142 0x50280387, E140 0x5028f3ca, E129 0x5026e58d, E145
// 0x5027f6ed). On E129, E132 and E145 `mov 0,a0` follows the event (CMPL_LATE_FORM)
// Throws where a form is missing or the words differ
const TAKE_CMPL_STATE = 'StlEnd2', TAKE_CMPL_SPAN = 0x200, TAKE_CMPL_ENTRY_SPAN = 0x100;
const CMPL_POST_FORM = [0x90, 0x00, 0xfc, 0xa4, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0xdd];
const CMPL_LATE_FORM = [0xfc, 0xa4, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x90, 0x00, 0xdd];
const CMPL_KEEP_FORM = [0xa0, 0x0b, 0xc8, 0x09, 0xa0, 0x12, 0xc8, 0x05, 0xcc, null, null, 0xf8, 0x03, null, null, null, 0xfc, 0x81];
const CMPL_KEEP_FORMS = [CMPL_KEEP_FORM, ...[1, 2].map((n) => [...CMPL_KEEP_FORM.slice(0, 12), 0x01, null, ...Array(n).fill(null), 0xfc, 0x81])];
export function takeComplete(img, at) {
  const rule = 'takeComplete', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  // (site: the place and which of the forms it holds)
  const site = (e143, forms, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    const o = p - 0x50000000, form = forms.find((f) => bytesAt(img, o, f));
    if (!form) throw new Error(`${rule}: ${what} at ${D(o)} is not E143's form`);
    return [o, form];
  };
  const reply = at(TAKE_REPLY_E143), [keep, kform] = site(TAKE_COMPLETE_KEEP_E143, CMPL_KEEP_FORMS, 'Standby\'s keep of the packet\'s queue word');
  const kept = u32(img, keep + kform.length);
  // the functions StlEnd2's entry registers that can hold a post
  const [main] = site(TAKE_MAIN_E143, [MAIN_FORM], 'TAKE_MAIN\'s loop'), table = u32(img, main + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const n = [...Array(takeStates(img, table)).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === TAKE_CMPL_STATE);
  if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${TAKE_CMPL_STATE} in TAKE_MAIN's table ${h8(table + base)}, want one`);
  const entry = u32(img, table + TAKE_STATE_BYTES * n[0] + 8) - base;
  const holders = (post) => {
    const regs = [];
    for (let o = entry; o < entry + TAKE_CMPL_ENTRY_SPAN; o++) {
      if (img[o] !== 0xfc || img[o + 1] !== 0xdc) continue;
      const f = u32(img, o + 2) - base;
      if (f <= post && post < f + TAKE_CMPL_SPAN && img[f] === 0xcf) regs.push(f);
    }
    return regs;
  };
  let post, late;
  if (at(TAKE_COMPLETE_POST_E143) !== null) {
    const [o, form] = site(TAKE_COMPLETE_POST_E143, [CMPL_POST_FORM, CMPL_LATE_FORM], 'StlEnd2\'s take-complete post');
    [post, late] = [o, form === CMPL_LATE_FORM];
  } else {
    const found = [], load = [0xfc, 0xa4, ...le32(kept), 0xfc, 0xcd];
    for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
      if (!bytesAt(img, o, load) || !holders(o).length) continue;
      for (const [l, a, form] of [[false, o - 2, CMPL_POST_FORM], [true, o, CMPL_LATE_FORM]]) if (bytesAt(img, a, form) && callAt(img, a + 14)?.to === reply - 0x50000000) found.push([a, l]);
    }
    if (found.length !== 1) throw new Error(`${rule}: ${found.length} posts to the queue Standby's keep ${D(keep)} has in ${h8(kept)} in the functions ${TAKE_CMPL_STATE}'s entry ${D(entry)} registers (E143's ${h8(TAKE_COMPLETE_POST_E143)} is not placed), want one`);
    [[post, late]] = found;
  }
  const c = callAt(img, post + 14), word = u32(img, post + (late ? 2 : 4)), regs = holders(post);
  if (reply === null || !c || c.to !== reply - 0x50000000) throw new Error(`${rule}: the take-complete post's call at ${D(post + 14)} is not to TAKE's reply helper`);
  if (kept !== word) throw new Error(`${rule}: the take-complete post ${D(post)} reads ${h8(word)}, Standby's keep ${D(keep)} writes ${h8(kept)}`);
  if (regs.length !== 1) throw new Error(`${rule}: ${TAKE_CMPL_STATE}'s entry ${D(entry)} registers ${regs.length} functions holding the post ${D(post)}, want one`);
  return { event: u32(img, post + (late ? 8 : 10)), queue_at: img[keep + 13] };
}

// The movie module's copy as S-MOVFRAMES writes it (fact 'movie_frames', src/lab/camapp.mjs MOVFRAMES_E143;
// docs/hle-gaps/4.3.md 4.3.47, 4.3.53), read at the E143 places where recFile reads REC_FILE (E143, E146, E147). D on
// E143 unless tagged; each site is E143's instructions with the values read left open (X: E146 and E147 hold every form,
// their copy 32 bytes longer and E147's getters with two modes more):
// - copy, size: the copy's one reader (MOVIE_COPY_OUT_E143) `mov imm32,a1; mov imm16,d0; call` (the system's memcpy);
//   the take job's set-up (MOVIE_SETUP_E143) copies the same copy, the same size, into its frame at sp + B (`mov sp,a0;
//   mov a0,d2; add B,d2`, then `mov imm32,d3; mov d3,a1; mov imm16,d0`)
// - code_at, frames_at: the set-up's stores of the request's +12 and +28 into that frame, `movbu (12,a2),d0; movbu
//   d0,(L,sp)` and `mov (28,a2),d0; mov d0,(L,sp)`, each L - B, within MOVIE_SETUP_SPAN bytes
// - mode_ptr, rates: the rate getter (MOVIE_RATE_GETTER_E143), `mov (P),a0; movbu (a0),d0`, a run of `cmp MODE,d0;
//   beq T` and a `bra` to the answer 0, at each T `mov (W),a0` (the mode's word) and then `movbu (a0),d0` (a byte,
//   the rate code); each mode once
// - kinds, kind_form: the movie module's request fill, the one caller of the rate getter that stores its answer at
//   the request's +12 (`call; movbu d0,(12,a2)`), stores the kind at +8 (`call K; movhu d0,(8,a2)`) and +14 (`call V;
//   movhu d0,(14,a2)`) within MOVIE_FILL_SPAN bytes after it. kind_form 'getter' (E143 0x5044d5f0, E146): K is a
//   getter of the rate getter's form on the same P and modes answering `movhu (a0),d0`, kinds its words. kind_form
//   'speed' (E147 0x50451069): K is `call V; movhu d0,(20,sp); call` the rate getter `; extbu d0; movhu d0,(22,sp);
//   movhu (20,sp),d0; mov 100,a3; cmp 0,d0; mov 6,d3; bne; jmp E` and E `mov a3,d0; exthu d0; ret`: the kind is
//   100 where V answers 0, else the table below; V is a getter of that form, kinds its words
// - speed (docs/hle-gaps/4.3.md 4.3.64, 4.3.82): at, where the set-up stores the request's +14 in the copy (`movhu
//   (14,a2),d0; movhu d0,(L,sp)`, L - B); under kind_form 'getter' words, V's word per mode (E143 0x5044d649, a getter
//   of the kind getter's form on the same P and modes); under 'speed' kinds, a [V's answer, K's answer per
//   MOVIE_RATE_CODES] row for each of V's answers 1..240 K's table names (movieSpeeds below). The count's increment
//   (the place of MOVIE_INCREMENT_E143) must be the one that gives 1 for every kind but 100
// - the rate codes: the movie time query's conversion (MOVIE_RATE_CODES_E143) compares MOVIE_RATE_CODES in their
//   order (`cmp CODE,d1; beq`), and its rate table's accessor (MOVIE_RATE_TABLE_E143, `mov imm32,a0; retf`) holds
//   MOVIE_RATES (the lab's frame rates for the codes, MOVFRAMES_E143 fps, are those)
// - started, stop: api_movie's start after its post of TAKE_FUNC 30 (MOVIE_START_POST_E143: `mov 25,d0; mov 16,d1;
//   call S; mov d0,d2; mov d2,(4,sp); clr d0` and four stores, then the place) and its stop at its post of TAKE_FUNC
//   31 (MOVIE_STOP_POST_E143: `mov 977,d0; mov d0,(8,sp); mov 25,d0; mov 16,d1`, then `call S` at the place), S the
//   same API sender for both
// Throws where a site is not placed or not its form.
// E147's kind function K from its test of V's answer on (o: `cmp 1,d0`, E147 0x50451088): 1..240 are looked up in 32
// {answer, case} pairs, from the pair answer & 31 on to the next pair and round until the answer or a 0 is met; each case
// gives a row (`mov N,d0`, `clr d0` for 0, `mov d3,d0` for d3's 6) and goes on to the default's end, which finds the
// rate code's column (MOVIE_RATE_CODES in order) and answers the halfword at column * 2 + row * 12 of the kinds' table
const MOVIE_SPEED_MAX = 240, MOVIE_SPEED_PAIRS = 32;
function movieSpeeds(img, o, base, rule) {
  const D = (x) => h8(0x50000000 + x), n = null;
  const lookup = [0xa0, 0x01, 0xc0, n, 0xfa, 0xc8, MOVIE_SPEED_MAX, 0x00, 0xc1, n, 0x85, 0x1f, 0xf2, 0x01, 0xf8, 0xc1, 0x03, 0xfc, 0xdd, n, n, n, n, 0x94, 0xf1, 0x64,
    0x74, 0xa1, 0xc8, 0x15, 0xdb, 0xa5, 0x00, 0xc8, n, 0x20, 0x08, 0xfc, 0xd8, n, n, n, n, 0xc4, 0x03, 0x94, 0x74, 0xa1, 0xd9, 0xf8, 0x20, 0x04, 0xf0, 0xf4];
  if (!bytesAt(img, o, lookup)) throw new Error(`${rule}: the kind function's lookup at ${D(o)} is not E147's form`);
  const pairs = u32(img, o + 19) - base, none = o + 2 + img[o + 3], end = none + 2;
  if (u32(img, o + 39) - base !== pairs + 8 * MOVIE_SPEED_PAIRS || o + 8 + img[o + 9] !== none || o + 33 + img[o + 34] !== none) throw new Error(`${rule}: the kind function's lookup at ${D(o)} does not hold ${MOVIE_SPEED_PAIRS} pairs with one default`);
  const column = MOVIE_RATE_CODES.flatMap((c, k) => [...(k ? [0x8a, k] : [0x08]), 0xa5, c, 0xc8, n]);
  const e = end + 3 + column.length;
  if (!bytesAt(img, none, [0x80, 0x10, 0xf8, 0xbd, 0x16, ...column, 0x8e, 0xa0, 0x10, 0xc8, 0x05, 0xae, 0xc9, n])) throw new Error(`${rule}: the kind function's column at ${D(none)} does not compare ${MOVIE_RATE_CODES} in order`);
  const take = e + 6 + img[e + 7];
  if (!bytesAt(img, take, [0xea, 0xf9, 0x00, 0x0c, 0xfc, 0xc0, n, n, n, n, 0xf1, 0xe0, 0xf4, 0x98, 0xf1, 0xe7])) throw new Error(`${rule}: the kind function's answer at ${D(take)} is not a halfword of 12-byte rows`);
  const table = u32(img, take + 6) - base, rows = [];
  for (let v = 1; v <= MOVIE_SPEED_MAX; v++) {
    let k = v & MOVIE_SPEED_PAIRS - 1, left = MOVIE_SPEED_PAIRS;
    while (u32(img, pairs + 8 * k) !== v && u32(img, pairs + 8 * k) !== 0 && left--) k = (k + 1) % MOVIE_SPEED_PAIRS;
    if (u32(img, pairs + 8 * k) !== v) continue;
    const c = u32(img, pairs + 8 * k + 4) - base;
    const [row, len] = img[c] === 0x80 ? [img[c + 1], 2] : img[c] === 0x00 ? [0, 1] : img[c] === 0x8c ? [6, 1] : [null, 0];
    if (row === null || img[c + len] !== 0xca || c + len + (img[c + len + 1] << 24 >> 24) !== end) throw new Error(`${rule}: the kind function's case for ${v} at ${D(c)} is not a row`);
    rows.push([v, MOVIE_RATE_CODES.map((_, r) => img[table + 12 * row + 2 * r] | img[table + 12 * row + 2 * r + 1] << 8)]);
  }
  if (!rows.length) throw new Error(`${rule}: the kind function's pairs at ${h8(pairs + base)} name no answer`);
  return rows;
}
const MOVIE_SETUP_SPAN = 0x80, MOVIE_GETTER_MODES = 12, MOVIE_FILL_SPAN = 0x60;   // (E143: the stores within 0x6c and 0x33 bytes; E147's getters 8 modes)
export function movieFrames(img, at) {
  const rule = 'movieFrames', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const site = (e143, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    return p - 0x50000000;
  };
  const u16 = (o) => img[o] | img[o + 1] << 8, data = (a) => a - base;
  // the copy's reader
  const out = site(MOVIE_COPY_OUT_E143, 'the copy\'s reader');
  if (!bytesAt(img, out, [0xfc, 0xdd, null, null, null, null, 0x2c, null, null]) || !callAt(img, out + 9)) throw new Error(`${rule}: the copy's reader at ${D(out)} is not E143's form`);
  const copy = u32(img, out + 2), size = u16(out + 7);
  // the set-up's frame and copy, then its two stores
  const setup = site(MOVIE_SETUP_E143, 'the take job\'s set-up');
  let frame = null, copied = null;
  for (let o = setup; o < setup + MOVIE_SETUP_SPAN && (frame === null || copied === null); o++) {
    if (frame === null && bytesAt(img, o, [0x3c, 0xf1, 0xd2, 0x2a, null])) frame = img[o + 4];
    if (copied === null && bytesAt(img, o, [0xfc, 0xcf, null, null, null, null, 0xf1, 0xed, 0x2c, null, null])) copied = [u32(img, o + 2), u16(o + 9)];
  }
  if (frame === null || !copied || copied[0] !== copy || copied[1] !== size) {
    throw new Error(`${rule}: the take job's set-up at ${D(setup)} copies ${copied ? `${h8(copied[0])}, ${copied[1]} bytes` : 'nothing'} into ${frame === null ? 'no frame' : `sp + ${frame}`}, the reader ${h8(copy)}, ${size} bytes`);
  }
  const store = (pat, what) => {
    const hits = [];
    for (let o = setup; o < setup + MOVIE_SETUP_SPAN; o++) if (bytesAt(img, o, pat)) hits.push(u16(o + 5) - frame);
    if (hits.length !== 1) throw new Error(`${rule}: ${hits.length} stores of the request's ${what} in the set-up at ${D(setup)}, want one`);
    return hits[0];
  };
  const codeAt = store([0xf8, 0x42, 0x0c, 0xfa, 0x92, null, null], '+12 (movbu (12,a2),d0; movbu d0,(L,sp))');
  const framesAt = store([0xf8, 0x02, 0x1c, 0xfa, 0x91, null, null], '+28 (mov (28,a2),d0; mov d0,(L,sp))');
  if (codeAt < 0 || framesAt + 4 > size) throw new Error(`${rule}: the set-up's stores at ${codeAt} and ${framesAt} fall outside the ${size}-byte copy`);
  // the getters: the mode byte's pointer, each mode's word, the answer's width
  const getter = (o0, load, what) => {
    if (!bytesAt(img, o0, [0xfc, 0xa0, null, null, null, null, 0xf0, 0x40])) throw new Error(`${rule}: ${what} at ${D(o0)} is not E143's form`);
    const ptr = u32(img, o0 + 2), words = [];
    let o = o0 + 8, last = -1;
    while (img[o] === 0xa0 && img[o + 2] === 0xc8 && words.length < MOVIE_GETTER_MODES) {
      const t = o + 2 + (img[o + 3] << 24 >> 24);
      if (!bytesAt(img, t, [0xfc, 0xa0])) throw new Error(`${rule}: ${what}'s case for mode ${img[o + 1]} at ${D(t)} is not \`mov (W),a0\``);
      words.push([img[o + 1], u32(img, t + 2)]);
      last = Math.max(last, t);
      o += 4;
    }
    if (!words.length || img[o] !== 0xca || new Set(words.map(([m]) => m)).size !== words.length) throw new Error(`${rule}: ${what} at ${D(o0)} has no run of distinct modes ended by a bra`);
    // (the last case falls through to the load, the others branch to it)
    if (!bytesAt(img, last + 6, load)) throw new Error(`${rule}: ${what}'s answer at ${D(last + 6)} is not ${load.map((b) => b.toString(16)).join(' ')}`);
    return { ptr, words };
  };
  const rateAt = site(MOVIE_RATE_GETTER_E143, 'the rate getter'), rate = getter(rateAt, [0xf0, 0x40], 'the rate getter');
  // the request fill: the rate getter's one caller that stores its answer at +12, then its +8 and +14
  const fills = [];
  for (let o = 0; o + 8 < img.length; o++) {
    const c = callAt(img, o);
    if (c && c.to === rateAt && bytesAt(img, o + c.len, [0xf8, 0x52, 0x0c])) fills.push(o);
  }
  if (fills.length !== 1) throw new Error(`${rule}: ${fills.length} calls of the rate getter ${D(rateAt)} store its answer at the request's +12, want one`);
  const stored = (at) => {
    const hits = [];
    for (let o = fills[0]; o < fills[0] + MOVIE_FILL_SPAN; o++) {
      const c = callAt(img, o);
      if (c && bytesAt(img, o + c.len, [0xf8, 0x72, at])) hits.push(c.to);
    }
    if (hits.length !== 1) throw new Error(`${rule}: ${hits.length} calls stored at the request's +${at} within ${MOVIE_FILL_SPAN} bytes of the request fill's ${D(fills[0])}, want one`);
    return hits[0];
  };
  const K = stored(0x08), V = stored(0x0e);
  const inc = site(MOVIE_INCREMENT_E143, 'the count\'s increment');
  if (!bytesAt(img, inc, [0x95, 0x08, 0xf1, 0x71, 0xf8, 0x41, 0x08, 0x85, 0x01, 0xf8, 0x92, 0x04, 0x00, 0xf8, 0x92, 0x0c, 0xf8, 0x68, 0x06, 0xaa, 0x64, 0xc9]) ||
    !bytesAt(img, inc + 21 + img[inc + 22], [0x84, 0x14, 0xdf])) throw new Error(`${rule}: the count's increment at ${D(inc)} does not give 1 for every kind but 100`);
  const speedAt = store([0xf8, 0x62, 0x0e, 0xfa, 0x93, null, null], '+14 (movhu (14,a2),d0; movhu d0,(L,sp))');
  const recorded = getter(V, [0xf0, 0x60], 'the request\'s +14 getter');
  const sameModes = (g, what) => {
    if (rate.ptr !== g.ptr || rate.words.map(([m]) => m).join() !== g.words.map(([m]) => m).join()) {
      throw new Error(`${rule}: the rate getter reads ${h8(rate.ptr)} for the modes ${rate.words.map(([m]) => m)}, ${what} ${h8(g.ptr)} for ${g.words.map(([m]) => m)}`);
    }
  };
  sameModes(recorded, 'the request\'s +14\'s');
  let kind, kindForm, speed;
  if (bytesAt(img, K, [0xfc, 0xa0])) {
    kind = getter(K, [0xf0, 0x60], 'the kind getter');
    kindForm = 'getter';
    sameModes(kind, 'the kind\'s');
    speed = { at: speedAt, words: recorded.words };
  } else {
    const c1 = callAt(img, K), c2 = c1 && callAt(img, K + c1.len + 3), o = K + (c1?.len ?? 0) + 3 + (c2?.len ?? 0);
    const form = c1 && c2 && c1.to === V && c2.to === rateAt && bytesAt(img, K + c1.len, [0xf8, 0x93, 0x14]) &&
      bytesAt(img, o, [0x14, 0xf8, 0x93, 0x16, 0xf8, 0xbc, 0x14, 0x9f, 0x64, 0xa0, 0x00, 0x8f, 0x06, 0xc9, 0x05, 0xcc]);
    const end = form ? o + 15 + (u16(o + 16) << 16 >> 16) : -1;
    if (!form || !bytesAt(img, end, [0xf1, 0xdc, 0x1c, 0xdf])) throw new Error(`${rule}: the request's kind ${D(K)} is neither a getter nor 100 where ${D(V)} answers 0`);
    kind = recorded;
    kindForm = 'speed';
    speed = { at: speedAt, kinds: movieSpeeds(img, o + 18, base, rule) };
  }
  // the query's rate codes and its rate table
  const conv = site(MOVIE_RATE_CODES_E143, 'the movie time query\'s rate code conversion');
  const codes = MOVIE_RATE_CODES.flatMap((c) => [0xa5, c, 0xc8, null]);
  if (!bytesAt(img, conv, [0x08, 0x81, 0x1d, ...codes])) throw new Error(`${rule}: the rate code conversion at ${D(conv)} does not compare ${MOVIE_RATE_CODES} in order`);
  const acc = site(MOVIE_RATE_TABLE_E143, 'the rate table\'s accessor');
  if (!bytesAt(img, acc, [0xfc, 0xdc, null, null, null, null, 0xde, 0x00, 0x00])) throw new Error(`${rule}: the rate table's accessor at ${D(acc)} is not \`mov imm32,a0; retf\``);
  const table = data(u32(img, acc + 2)), dv = new DataView(img.buffer, img.byteOffset);
  const rates = MOVIE_RATE_CODES.map((c, k) => dv.getFloat64(table + 8 * k, true));
  if (rates.some((r, k) => r !== MOVIE_RATES[k])) throw new Error(`${rule}: the rate table ${h8(u32(img, acc + 2))} holds ${rates}, not ${MOVIE_RATES}`);
  // api_movie's start and stop posts, to the same API sender
  const started = site(MOVIE_START_POST_E143, 'api_movie\'s start after its post');
  if (!bytesAt(img, started - 21, [0x80, 0x19, 0x85, 0x10, 0xcd, null, null, null, null, 0x82, 0x4a, 0x04, 0x00, 0x42, 0x08, 0x42, 0x0c, 0x42, 0x10, 0x42, 0x14])) {
    throw new Error(`${rule}: api_movie's start before ${D(started)} is not E143's post of TAKE_FUNC 30`);
  }
  const stop = site(MOVIE_STOP_POST_E143, 'api_movie\'s stop at its post');
  if (!bytesAt(img, stop - 9, [0x2c, 0xd1, 0x03, 0x42, 0x08, 0x80, 0x19, 0x85, 0x10, 0xcd])) throw new Error(`${rule}: api_movie's stop at ${D(stop)} is not E143's post of TAKE_FUNC 31`);
  const s1 = callAt(img, started - 17), s2 = callAt(img, stop);
  if (!s1 || !s2 || s1.to !== s2.to) throw new Error(`${rule}: api_movie's start calls ${s1 ? D(s1.to) : 'nothing'}, its stop ${s2 ? D(s2.to) : 'nothing'}`);
  return { copy, size, copy_out: 0x50000000 + out, code_at: codeAt, frames_at: framesAt, mode_ptr: rate.ptr, rates: rate.words, kinds: kind.words,
    kind_form: kindForm, speed, started: 0x50000000 + started, stop: 0x50000000 + stop };
}

// TAKE_FUNC's wait for a frame of the movie mode's live view (fact 'movie_zoom', src/lab/camapp.mjs S-MOVZOOM), by its
// form in one place of the block, D on E143, E146 and E147:
// - the wait (E143 0x503a7c3c): `mov 1,d0; movbu d0,(F)`, then `mov 1,d0; call delay; movbu (F),d0; cmp 0,d0; bne` back
//   to the delay, `ret`. back is the delay's return, flag is F
// - the end of TAKE_MOV's take job (E143 0x506e4832): `clr d0; movhu d0,(F + 2); movbu d0,(F)`, F + 2 the halfword the
//   job sets at its begin where its frame has the new area: the wait ends with the first such frame and by nothing
//   else (the init of TAKE_MOV's state at boot clears the byte too, 0x506e4235)
// Throws where either is not there once
const MOVIE_ZOOM_WAIT = [0x80, 0x01, 0xfc, 0x82, null, null, null, null, 0x80, 0x01, 0xdd, null, null, null, null, 0x80, 0x08, 0xfc, 0xa8, null, null, null, null, 0xa0, 0x00, 0xc9, 0xef, 0xdf, 0x00, 0x04];
export function movieZoom(img) {
  const rule = 'movieZoom', wait = oneAt(img, MOVIE_ZOOM_WAIT, rule, 'waits for a movie frame');
  if (wait === null) throw new Error(`${rule}: no wait for a movie frame`);
  const flag = u32(img, wait + 4);
  if (u32(img, wait + 19) !== flag) throw new Error(`${rule}: the wait at ${h8(0x50000000 + wait)} sets ${h8(flag)} and reads ${h8(u32(img, wait + 19))}`);
  if (oneAt(img, [0x00, 0xfc, 0x83, ...le32(flag + 2), 0xfc, 0x82, ...le32(flag)], rule, 'ends of the wait') === null) throw new Error(`${rule}: no take job clears ${h8(flag)}`);
  return { back: 0x50000000 + wait + 17, flag };
}

// TAKE_FOCUS's wait for a run of the subject's AF at AF-ON in the movie mode, on E146 and E147 (src/lab/camapp.mjs
// S-MOVAFRUN; D). Before it locks the AF for AF-ON the task waits, without a limit, for bit 0x100 of its flag, which the
// firmware's own table of flag names calls LAF_OBJECT_CPU0_EXEC_WAIT (E146 0x5081204c..0x508120f5 for its bits,
// 0x50811ef7 for the flag before it): the wait (E146 0x5084ab8d, E147 0x5085318c; the one caller 0x509b69d3) is `movhu
// (F),d0; mov sp,a0; exth d0; add 24,a0; mov 0x100,d1; mov -1,a1; call`, F the halfword with the flag's id. The bit is
// set at every end of the run of that AF on a frame (E146 0x5084ac64 and 0x5084adbc, called at 0x5080b08d) and as it is
// turned off (0x5084ae77): `movhu (F),d0; mov 0x100,d1; exth d0`. Returns {wait, flag: F}, or null on a body without
// such a wait (E143 among them)
const OBJECT_AF_WAIT = [0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x18, 0x2d, 0x00, 0x01, 0xfc, 0xdd, 0xff, 0xff, 0xff, 0xff, 0xdd];
export function objectAfWait(img) {
  const rule = 'objectAfWait', wait = oneAt(img, OBJECT_AF_WAIT, rule, 'waits for the subject\'s AF');
  if (wait === null) return null;
  const flag = u32(img, wait + 2), set = [0xfc, 0xac, ...le32(flag), 0x2d, 0x00, 0x01, 0x18];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) if (bytesAt(img, o, set)) return { wait: 0x50000000 + wait, flag };
  throw new Error(`${rule}: nothing sets bit 0x100 of the flag at ${h8(flag)}`);
}

// The movie's time left counted down while recording as S-MOVLEFT runs it (fact 'movie_left', src/lab/camapp.mjs
// MOVLEFT_E143; docs/hle-gaps/4.3.md 4.3.65, 4.3.77), read where movieFrames reads. D on E143 unless tagged; each site is
// E143's instructions with the values read left open (X: E146 and E147 hold every form):
// - second: the audio record's once-a-second callback (MOVIE_SECOND_E143), whole: it returns for a0 0 and for the
//   record's mode byte at 3 (the video's frames count then), loads two words, takes 1 off each and stores them
// - words: the two words its load (`mov W,a1; mov 8,d0; call`) and its store (`mov d0,(W); mov d1,(W + 4); retf`) name
// - record: the callback's run-time address is written in one place, into the record's +56 (`mov F,d0; mov d0,(R + 56)`:
//   MOVIE_RECORD_SECOND, the slot the audio driver calls, E143 0x50aad4d4), and R is what the record's users hand on
//   (`mov R,d0; mov d0,(12,aN)`, one or more)
// - rec_at: the byte the take job's set-up copies the request's +11 to (`movbu (11,a2),d0; movbu d0,(L,sp)`, L less its
//   frame), and the same byte gates the words' store in the card's remain computation: of the store's callers one is
//   `mov (G,sp),d0; cmp 0,d0; bne` past it, in a function that keeps its d0 (`movbu d0,(K,sp)` at its entry, `movbu
//   (K,sp),d0; mov d0,(G,sp)`) and which one caller of the copy's reader hands the copy's +rec_at (`movbu
//   (rec_at,aN),d0`, on E143 a `mov (n,sp),a0` more, then the call)
// - rec: the recording byte's setter (MOVIE_REC_SET_E143) takes 0, 1 and 3; its callers pass one constant but 0
// - file_to: the words' third store is the movie file writer's (E143 0x5045a933, docs/hle-gaps/4.3.md 4.3.82): it takes
//   the seconds of a recording the callback keeps out of (`cmp 3,d0; beq` on the same mode byte), and only where the
//   file's recorded rate (the request's +14) passes `movhu (W,sp),d0; cmp N,d0` and a `beq` (N 0: E143, E146) or a
//   `ble` (E147, 60): file_to is N, the highest such rate. It must do what the callback does: load and store the same
//   words by the same functions, 1 off each, and call the same three functions after the store (the second word's
//   keeper, the log, the display event)
// Throws where a site is not placed or not its form
const MOVIE_FILE_MODE = 0x12e, MOVIE_FILE_RATE = 0x11b, MOVIE_FILE_LOAD = 0x21;      // (before the step's store: E143 0x5045a805, 0x5045a818, 0x5045a912)
const MOVIE_RECORD_SECOND = 56, MOVIE_REMAIN_SPAN = 0x900, MOVIE_REMAIN_CALL_SPAN = 0x40;   // (E143: the store 0x660 bytes into the computation, its call 0x2c after the reader's)
export function movieLeft(img, at, frames) {
  const rule = 'movieLeft', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), n = null;
  const site = (e143, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    return p - 0x50000000;
  };
  const u16 = (o) => img[o] | img[o + 1] << 8;
  const second = site(MOVIE_SECOND_E143, 'the audio record\'s once-a-second callback');
  const load = callAt(img, second + 19), store = callAt(img, second + 44);
  if (!load || !store || !bytesAt(img, second, [0xf8, 0xfe, 0xf4, 0xb0, 0x00, 0xc8, 0x4e, 0xfc, 0xa8, n, n, n, n, 0xa0, 0x03, 0xc8, 0x44, 0x3c, 0x50, 0xdd, n, n, n, n, 0x00, 0x04,
    0x58, 0x04, 0x85, 0x01, 0xf1, 0x04, 0x42, 0x04, 0x59, 0x08, 0x80, 0x01, 0xf1, 0x01, 0x46, 0x08, 0x58, 0x04, 0xdd])) {
    throw new Error(`${rule}: the audio record's callback at ${D(second)} does not take 1 off two words`);
  }
  if (!bytesAt(img, load.to, [0xfc, 0xdd, n, n, n, n, 0x80, 0x08]) || !callAt(img, load.to + 8)) throw new Error(`${rule}: the words' load at ${D(load.to)} is not E143's form`);
  if (!bytesAt(img, store.to, [0xfc, 0x81, n, n, n, n, 0xfc, 0x85, n, n, n, n, 0xde, 0x00, 0x00])) throw new Error(`${rule}: the words' store at ${D(store.to)} is not E143's form`);
  const words = [u32(img, store.to + 2), u32(img, store.to + 8)];
  if (u32(img, load.to + 2) !== words[0] || words[1] !== words[0] + 4) throw new Error(`${rule}: the callback loads ${h8(u32(img, load.to + 2))} and stores ${words.map(h8)}`);
  // the copy's recording byte in the set-up
  const setup = site(MOVIE_SETUP_E143, 'the take job\'s set-up');
  let frame = null;
  const recs = [];
  for (let o = setup; o < setup + MOVIE_SETUP_SPAN; o++) {
    if (frame === null && bytesAt(img, o, [0x3c, 0xf1, 0xd2, 0x2a, n])) frame = img[o + 4];
    if (bytesAt(img, o, [0xf8, 0x42, 0x0b, 0xfa, 0x92, n, n])) recs.push(u16(o + 5) - frame);
  }
  if (frame === null || recs.length !== 1 || recs[0] < 0 || recs[0] >= frames.size) throw new Error(`${rule}: the set-up at ${D(setup)} stores the request's +11 at ${recs} of the ${frames.size}-byte copy, want one`);
  // one pass over the block: the callback's address, the callers of the store, of the copy's reader and of the setter
  const setter = site(MOVIE_REC_SET_E143, 'the recording byte\'s setter');
  if (!bytesAt(img, setter, [0x82, 0x00, 0x89, 0x15, 0xa5, 0x03, 0xc8, 0x09, 0xa5, 0x01, 0xc8, 0x05, 0xa1, 0xc9, 0x0a, 0xfc, 0x8a])) throw new Error(`${rule}: the recording byte's setter at ${D(setter)} does not take 0, 1 and 3`);
  const fn = (base + second) >>> 0, reader = frames.copy_out - 0x50000000, slots = [], stores = [], reads = [], sets = new Set();
  for (let o = 0; o + 8 < img.length; o++) {
    if (img[o] === (fn & 255) && u32(img, o) === fn) slots.push(o);
    const c = callAt(img, o);
    if (!c) continue;
    if (c.to === store.to) stores.push(o);
    if (c.to === reader) reads.push(o);
    if (c.to === setter && img[o - 2] === 0x80 && img[o - 1] !== 0) sets.add(img[o - 1]);
  }
  if (slots.length !== 1 || !bytesAt(img, slots[0] - 2, [0xfc, 0xcc, n, n, n, n, 0xfc, 0x81])) throw new Error(`${rule}: the callback ${h8(fn)} is named at ${slots.map(D)}, want one \`mov F,d0; mov d0,(abs)\``);
  const record = (u32(img, slots[0] + 6) - MOVIE_RECORD_SECOND) >>> 0;
  let handed = 0;
  for (let o = 0; o + 9 < img.length; o++) if (img[o] === 0xfc && img[o + 1] === 0xcc && u32(img, o + 2) === record && img[o + 6] === 0xf8 && (img[o + 7] & 0xfc) === 0x10 && img[o + 8] === 12) handed++;
  if (!handed) throw new Error(`${rule}: no user of the audio record hands on ${h8(record)}, the callback's slot less ${MOVIE_RECORD_SECOND}`);
  // the store's gate, and the copy's byte it tests
  const gates = stores.filter((o) => bytesAt(img, o - 9, [0x58, n, 0xa0, 0x00, 0xc9, 0x0c]));
  if (gates.length !== 1) throw new Error(`${rule}: ${gates.length} of the words' stores ${stores.map(D)} are behind a test of a frame word, want one`);
  const gate = gates[0], word = img[gate - 8], handedTo = [];
  for (const r of reads) for (let o = r; o < r + MOVIE_REMAIN_CALL_SPAN; o++) {
    if (img[o] !== 0xfa || (img[o + 1] & 0xfc) !== 0x40) continue;               // movbu (d16,aN),d0
    const c = callAt(img, o + 4) ?? (img[o + 4] === 0x5c ? callAt(img, o + 6) : null);
    if (c && c.to < gate && gate - c.to < MOVIE_REMAIN_SPAN) handedTo.push([u16(o + 2), c.to]);
  }
  if (handedTo.length !== 1 || handedTo[0][0] !== recs[0]) throw new Error(`${rule}: the remain computation before ${D(gate)} is handed the copy's ${handedTo.map(([k]) => `+${k}`)}, the set-up stores the recording byte at +${recs[0]}`);
  const calc = handedTo[0][1], kept = bytesAt(img, calc, [0xf8, 0x92, n]) ? img[calc + 2] : null;
  let passed = 0;
  for (let o = calc; o < gate; o++) if (bytesAt(img, o, [0xf8, 0xb8, kept, 0x42, word])) passed++;
  if (kept === null || passed !== 1) throw new Error(`${rule}: the remain computation ${D(calc)} does not test its d0 at ${D(gate - 9)}`);
  if (sets.size !== 1) throw new Error(`${rule}: the recording byte's setter ${D(setter)} is called with ${[...sets]}, want one constant but 0`);
  // the file writer's step
  const files = stores.filter((o) => o !== gate && o !== second + 44);
  if (files.length !== 1) throw new Error(`${rule}: the words' stores but the callback's and the poll's are at ${files.map(D)}, want one`);
  const step = files[0], after = (o) => { const to = []; for (let p = o; p < o + 0x30 && to.length < 3; p++) { const c = callAt(img, p); if (c) { to.push(c.to); p += c.len - 1; } } return to.join(); };
  if (!bytesAt(img, step - MOVIE_FILE_MODE, [0xf8, 0xb8, n, 0xa0, 0x03, 0xc8, 0x05]) || !bytesAt(img, step - MOVIE_FILE_RATE, [0xf8, 0xbc, n, 0xa0, n, n, 0x05, 0xcc])
    || ![0xc8, 0xc3].includes(img[step - MOVIE_FILE_RATE + 5]) || (img[step - MOVIE_FILE_RATE + 5] === 0xc8 && img[step - MOVIE_FILE_RATE + 4] !== 0)) {
    throw new Error(`${rule}: the movie file's step before ${D(step)} does not test the mode 3 and the recorded rate`);
  }
  if (callAt(img, step - MOVIE_FILE_LOAD)?.to !== load.to || !bytesAt(img, step - MOVIE_FILE_LOAD + 5, [0xfa, 0xb4, n, n, 0x85, 0x01, 0xf1, 0x04, 0xfa, 0x91, n, n, 0xfa, 0xb5, n, n, 0x80, 0x01, 0xf1, 0x01, 0xfa, 0x95])
    || after(step + 5) !== after(second + 44 + store.len)) throw new Error(`${rule}: the movie file's step at ${D(step)} does not take its second as the callback at ${D(second)}`);
  return { rec_at: recs[0], rec: [...sets][0], second: 0x50000000 + second, record, words, file_to: img[step - MOVIE_FILE_RATE + 4] };
}

// The time code of a recording as S-MOVFRAMES runs it (fact 'movie_timecode', src/lab/camapp.mjs movtc_run;
// docs/hle-gaps/4.3.md 4.3.82): the movie module's functions by E143's places, each checked by its form. D on E143, E146
// and E147:
// - begin (0x5044efa6, d0 the copy's +14): gives the raw count's word the time code's from the settings (the library's
//   command 4), or 0 where `cmp N,d2` and a `bne` (N 0: E143, E146) or a `bgt` (E147, 60) finds a recorded rate above N:
//   to. Its one caller hands on the copy's +14 on the recording's first frame (the copy's +74 at 1)
// - update (0x5044eee3, d0 the copy's recording byte): where that is not 0 the library's command 1 on the raw word, whose
//   seconds and frame it stores for the display; one caller hands on the byte on each frame
// - end (0x5044f02b, d0 the last frame's count): the raw count kept in the settings, in Rec Run alone (`cmp 1,d0`). Its
//   one caller tests the recorded rate against the same N
// - the raw word's count, by the file writer's frame function (0x50449c20, d1 the frame's number from 1): one per frame,
//   at the rate codes 50 and 60 one per even frame (`btst 1`), none at a recorded rate its test keeps out (E143 not 0,
//   E147 from 100 on), which must leave every rate up to N in
// Throws where a site is not placed or not its form
const MOVIE_FRAME_COUNT_SPAN = 0x140;
export function movieTimecode(img, at) {
  const rule = 'movieTimecode', D = (o) => h8(0x50000000 + o), n = null;
  const site = (e143, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    return p - 0x50000000;
  };
  const T = MOVIE_TIMECODE_E143, begin = site(T.begin, 'the time code\'s start'), update = site(T.update, 'the time code\'s frame'), end = site(T.end, 'the time code\'s end');
  const above = (o) => (img[o] === 0xc9 ? 0 : img[o] === 0xc1 ? 1 : null);                    // bne, bgt
  if (!bytesAt(img, begin, [0x82, 0x2c, 0x00, 0x20, 0xfc, 0xdc, n, n, n, n, 0xdd, n, n, n, n, 0x00, 0x04, 0x1e, 0xaa, n, n, n]) || above(begin + 20) === null || (above(begin + 20) === 0 && img[begin + 19] !== 0)) {
    throw new Error(`${rule}: the time code's start at ${D(begin)} does not test the recorded rate`);
  }
  const to = img[begin + 19], none = begin + 20 + img[begin + 21];
  if (!bytesAt(img, none, [0x00, 0xfc, 0x81])) throw new Error(`${rule}: the time code's start at ${D(begin)} does not give the raw count 0 at ${D(none)}`);
  const raw = u32(img, none + 3), rawBytes = [raw & 255, raw >>> 8 & 255, raw >>> 16 & 255, raw >>> 24];
  if (!bytesAt(img, update, [0x83, 0x2c, 0x00, 0x20, 0xfc, 0xdc]) || !bytesAt(img, update + 26, [0x17, 0xaf, 0x00, 0xc9, 0x25]) || !bytesAt(img, update + 82, [0xfc, 0xa4, ...rawBytes, 0x8a, 0x01])
    || !bytesAt(img, update + 147, [0xaf, 0x00, 0xc8, n, 0x58, n, 0xfc, 0x81, ...rawBytes])) throw new Error(`${rule}: the time code's frame at ${D(update)} does not take the raw count ${h8(raw)}`);
  if (!bytesAt(img, end, [0x3e, 0x22, 0x24, 0xfc, 0xdc]) || !bytesAt(img, end + 26, [0xf8, 0xb8, n, 0xa0, 0x01, 0xc8, 0x05, 0xdf])) throw new Error(`${rule}: the time code's end at ${D(end)} does not test the count up for Rec Run`);
  // their callers
  const calls = { [begin]: [], [update]: [], [end]: [] };
  for (let o = 0; o + 8 < img.length; o++) { const c = callAt(img, o); if (c && calls[c.to]) calls[c.to].push(o); }
  const [b] = calls[begin], frames = calls[update].filter((o) => bytesAt(img, o - 3, [0xf8, 0x43, 0x0b])), [e] = calls[end];
  if (calls[begin].length !== 1 || !bytesAt(img, b - 7, [0xa0, 0x01, 0xc9, 0x0c, 0xf8, 0x60, 0x0e])) throw new Error(`${rule}: the time code's start is called at ${calls[begin].map(D)}, want one with the copy's +14 on the first frame`);
  if (frames.length !== 1) throw new Error(`${rule}: the time code's frame is called with the copy's recording byte at ${frames.map(D)}, want one`);
  const bound = calls[end].length !== 1 ? null : bytesAt(img, e - 9, [0xf8, 0xbd, n, 0xa9, 0xc9, n, 0xf8, 0x02, 0x04]) ? 0 : bytesAt(img, e - 10, [0xf8, 0xbd, n, 0xa5, n, 0xc1, n, 0xf8, 0x02, 0x04]) ? img[e - 6] : null;
  if (bound !== to) throw new Error(`${rule}: the time code's end is called at ${calls[end].map(D)} up to the recorded rate ${bound}, its start counts up to ${to}`);
  // the raw count
  const file = site(MOVIE_FRAME_FILE_E143, 'the movie file\'s frame'), counts = [];
  for (let o = file; o < file + MOVIE_FRAME_COUNT_SPAN; o++) {
    if (bytesAt(img, o, [0xf8, 0x66, 0x0e, 0xa5, n, n, n, 0x22, 0x10, 0xf0, 0x62, 0xa0, 0x32, 0xc8, 0x08, 0xf0, 0x66, 0xa5, 0x3c, 0xc9, 0x24, 0x58, n, 0xf8, 0xec, 0x01, 0xc9, 0x12, 0x5c, n, 0x2c, 0x00, 0x20, 0x74, 0x44, 0x64])
      && bytesAt(img, o + 55, [0x5c, n, 0x2c, 0x00, 0x20, 0x74, 0x44, 0x64])) counts.push(o);
  }
  if (counts.length !== 1) throw new Error(`${rule}: ${counts.length} counts of a frame, halved at 50 and 60, in the movie file's frame at ${D(file)}, want one`);
  const out = img[counts[0] + 5], lim = img[counts[0] + 4];
  if (!((out === 0xc9 && lim === 0 && to === 0) || (out === 0xc2 && lim > to))) throw new Error(`${rule}: the raw count's test of the recorded rate at ${D(counts[0])} keeps out one up to ${to}`);
  return { begin: 0x50000000 + begin, update: 0x50000000 + update, end: 0x50000000 + end, raw, to };
}
// The movie recorder's file as S-MOVFILE makes it (fact 'movie_file'; docs/hle-gaps/4.3.md 4.3.81), read at the E143
// places on the three bodies of recFile (E143, E146, E147). D on E143; each site is E143's instructions with the values
// read left open:
// - open (0x5052ef51), the first file's opening of the AVM recorder's path callback 0x5052daec: for file index (its
//   byte) it fills the block at block + 64 * index (+0 op 1, +2 the drive's byte, +4 the folder's name, +16 and +20 the
//   camera's clock), has the file module's DCF number open the fnode (code 58) and answers the path in a0's buffer,
//   "%c:\\DCIM\\%s\\%s" with the extension MOV; 0 is its good answer
// - drive (0x5052d06f): the recorder's start clears three bytes, index the first, and stores its request's +3 in drive
// - least (0x5052d47a), the stop's completion: the frames recorded (0x50528221) below a number by the movie's rate code
//   (23, 24, 25, 30, 50, 60) and its record rate: [code, the least frames, the least where the record rate is 100, 120,
//   200 or 240 (the two of them the code has: 100 and 200 at 25 and 50, else 120 and 240; none at 24)]. Below it the
//   completion removes the file (remove, 0x5052d634) and cancels the fnode (op 8, code 56); else, for each file, it
//   opens the file again to read, fills the fnode's cluster and size from it (fill, 0x50876993), stores op 2 in the
//   block and kind in the fnode's +88, and registers it (code 51)
// - settings (0x504648aa; the slot's, stored at +40, 0x50464ad3): the property ids the movie module collects a
//   recording's settings by: the movie mode, the mode's picture size, and the slot movies are recorded to
// - tc (0x5044f290, 0x5044d6ad): the time code's store, whole seconds and at +4 the frame's byte, as it is copied, and
//   the pointer to the drop frame setting's byte
// Throws where a site is not placed or not its form
// (E143: the ladder to the completion's register, 0x5052d47a..0x5052d5f7; the settings to the slot's, 0x229 bytes)
const MOVIE_FEW_AT = 0x1BA, MOVIE_DONE_SPAN = 0x1C0, MOVIE_SET_SPAN = 0x2C0;
export function movieFile(img, at) {
  const rule = 'movieFile', n = null, D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const site = (e143, what, form) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    if (!bytesAt(img, p - 0x50000000, form)) throw new Error(`${rule}: ${what} at ${h8(p)} is not E143's form`);
    return p - 0x50000000;
  };
  const open = site(MOVIE_FILE_E143.open, 'the file\'s opening', [0x43, 0x14, 0xfc, 0xa8, n, n, n, n, 0xfc, 0xde, n, n, n, n, 0xf8, 0xc0, 0x06, 0x98, 0xf1, 0x60, 0x80, 0x01, 0xf0, 0x70,
    0xfc, 0xa8, n, n, n, n, 0x3f, 0xf8, 0x70, 0x02]);
  const index = u32(img, open + 4), block = u32(img, open + 10), drive = u32(img, open + 26);
  const start = site(MOVIE_DRIVE_E143, 'the recorder\'s start', [0xfc, 0x82, n, n, n, n, 0xfc, 0x82, n, n, n, n, 0xf8, 0x42, 0x03, 0x9b, 0xfc, 0x82, n, n, n, n]);
  if (u32(img, start + 2) !== index || u32(img, start + 18) !== drive) throw new Error(`${rule}: the recorder's start at ${D(start)} stores ${h8(u32(img, start + 2))} and ${h8(u32(img, start + 18))}, the opening reads ${h8(index)} and ${h8(drive)}`);
  // the ladder: at each code its record rates' two tests and the two numbers
  const pair = (a, least, b, few) => [0xf8, 0x04, 0x04, 0xfa, 0xc9, a, 0x00, 0xc8, 0x08, 0x8a, least, 0xa5, b, 0xc9, n, 0x8a, few];
  const l = site(MOVIE_LEAST_E143, 'the stop\'s least frames', [0xf8, 0x00, 0x08, 0xa0, 23, 0xc8, 0x1c, 0xfa, 0xc8, 0x5e, 0x09, 0xc8, 0x16, 0x8a, n, 0xa0, 24, 0xc8, 0x69, 0xa0, 25, 0xc8, 0x1d,
    0xa0, 30, 0xc8, 0x2a, 0xa0, 50, 0xc8, 0x39, 0xca, 0x4a, 0xf8, 0x04, 0x04, 0xfa, 0xc9, 240, 0x00, 0xc8, 0x17, 0x8a, n, 0xa5, 120, 0xc9, 0x4c, 0xca, 0x0f,
    0xf8, 0x04, 0x04, 0xfa, 0xc9, 200, 0x00, 0xc8, 0x06, 0xa5, 100, 0xc9, 0x3d, 0x8a, n, 0xca, 0x39, ...pair(240, n, 120, n), 0xca, 0x26, ...pair(200, n, 100, n), 0xca, 0x13, ...pair(240, n, 120, n)]);
  const least = [[23, img[l + 43], img[l + 64]], [24, img[l + 14], img[l + 14]], [25, img[l + 14], img[l + 64]], [30, img[l + 77], img[l + 83]], [50, img[l + 96], img[l + 102]], [60, img[l + 115], img[l + 121]]];
  const fill = site(MOVIE_FILE_E143.fill, 'the fnode\'s fill', [0x92, 0x97, 0x3c, 0x20, 0x08, 0x43, 0x04, 0x9c, 0x3d, 0x21, 0x0c, 0x4b, 0x14, 0x3e]);
  // the completion's register: the block's op 2, the fnode (the block's +24) its kind at +88; code 51
  const done = [0xf8, 0xc2, 0x06, 0xf1, 0xe8, 0xfc, 0xd0, n, n, n, n, 0x80, 0x02, 0xf0, 0x70, 0xf8, 0x24, 0x18, 0x80, n, 0xf8, 0x51, 0x58, 0xfc, 0xac, n, n, n, n, 0x85, 51], regs = [];
  let fills = 0;
  for (let o = l; o < l + MOVIE_DONE_SPAN; o++) {
    if (bytesAt(img, o, done) && u32(img, o + 7) === block) regs.push(img[o + 19]);
    if (callAt(img, o)?.to === fill) fills++;
  }
  if (regs.length !== 1 || fills !== 1) throw new Error(`${rule}: the stop's completion after ${D(l)} registers ${regs.length} files and fills ${fills} fnodes, want one of each`);
  // below the least: `mov imm32,a0; call` the remove, op 8 in the block and the fnode's kind
  const r = l + MOVIE_FEW_AT;
  if (!bytesAt(img, r, [0xfc, 0xdc, n, n, n, n, 0xdd, n, n, n, n, n, n, 0x82, 0x80, 0x08, 0xfc, 0x83, n, n, n, n, 0xfc, 0xa0, n, n, n, n, 0x80, regs[0], 0xf8, 0x50, 0x58]) || u32(img, r + 18) !== block) {
    throw new Error(`${rule}: the stop's removal at ${D(r)} is not E143's form`);
  }
  const remove = 0x50000000 + callAt(img, r + 6).to;
  const set = site(MOVIE_SETTINGS_E143, 'the movie\'s settings', [0x43, 0x08, 0x47, 0x04, 0xfc, 0xcc, n, n, 0x00, 0x00, 0x90, 0x00, 0x04, 0xdd, n, n, n, n, 0xc0, 0x0c, 0xf8, 0x92, 0x10, 0xf8, 0xba, 0x10,
    0xfc, 0xcc, n, n, 0x00, 0x00, 0x89, 0x90, 0x00, 0xdd, n, n, n, n, 0xc0, 0x0c, 0x5c, 0x04]);
  const asks = [0x2c, n, n, 0x90, 0x00, 0xdd, n, n, n, n, 0xc0, 0x0c, 0x5c, 0x04, 0x04, 0xf8, 0x50, 0x28], slots = [];
  for (let o = set; o < set + MOVIE_SET_SPAN; o++) if (bytesAt(img, o, asks)) slots.push(u16(o + 1));
  if (slots.length !== 1) throw new Error(`${rule}: the movie's settings at ${D(set)} store ${slots.length} answers at +40, want one`);
  const tc = site(MOVIE_TC_E143, 'the time code\'s copy', [0xfc, 0xa4, n, n, n, n, 0xf8, 0x12, 0x10, 0xfc, 0xa8, n, n, n, n]), store = u32(img, tc + 2);
  if (u32(img, tc + 11) !== store + 4) throw new Error(`${rule}: the time code's copy at ${D(tc)} reads ${h8(store)} and ${h8(u32(img, tc + 11))}`);
  const drop = u32(img, site(MOVIE_DROP_E143, 'the drop frame setting\'s getter', [0xfc, 0xa0, n, n, n, n, 0xf0, 0x40, 0xde, 0x00, 0x00]) + 2);
  return { open: 0x50000000 + open, index, drive, block, fill: 0x50000000 + fill, remove, kind: regs[0], least, tc: { store, drop }, settings: { mode: u16(set + 6), size: u16(set + 28), slot: slots[0] } };
}

// TAKE_FOCUS's AF result as S-AFRESULT publishes it (fact 'af_result', src/lab/camapp.mjs; docs/hle-gaps/4.1.md 4.1.18,
// 4.1.21), read at the E143 places where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; each site
// is E143's instructions with the values read left open (X: E146 and E147 hold both forms):
// - ok / ng: the AF library's result callback (AF_RESULT_CB_E143) publishes `mov CODE,d0; clr d1; call P` at
//   AF_RESULT_OK_E143 and AF_RESULT_NG_E143 (`call` d32 or d16), both to the place of E143's system publish
//   (AF_PUBLISH_E143), both within AF_RESULT_SPAN bytes after the callback's entry
// - the callback then calls TAKE_FOCUS's result callback (the place of AF_TAKE_CB_E143) within AF_RESULT_SPAN bytes
//   after the not-in-focus publish (`call` d16 or d32), as E143's does at 0x509aded9
// Where the port does not place both publishes (docs/model-survey.md finding 198; D) the code after the callback's own
// traces gives them (afTraced): from `mov TEXT,a0` of each text `iafok:N:` and `iafng:N:` in it, along the fall-through, `bra`
// and `jmp`, the last `mov CODE,d0` before the first call of the publish; every `iafok` must give one code and every
// `iafng` one other:
// - E130 and E133 end their branches in one `clr d1; call` (E130 0x5066cda7, E133 0x5065f32d): in focus 0x5066cd65 and
//   0x5066cd87, not in focus 0x5066cda1, which is where the port puts E143's in-focus load
// - E129, E132 and E145 have another callback (known by its trace `result_post:`; 0x5059895c, 0x5059c9e7, 0x505c831a),
//   which takes the result's kind by its first byte: 1 in focus (0x50598a17), 2, 3 and others not (0x50598b12)
// and TAKE_FOCUS's result callback, where it has no place, is the one function `mov (P),a0; mov (OFF,a0),a0; cmp 0,a0;
// beq; clr d0; mov 'result:0',a0` (E129 0x505987cc, E132 0x5059c857, E145 0x505c818a)
// - on E120 and E122 AF_RESULT_SPAN reaches a second function with the traces, the same two codes and no call of that
//   callback (E122 0x504750a1), so the call is looked for from the first `iafng` on (docs/model-survey.md finding 216)
// Throws where a form is missing or a call goes elsewhere
const AF_RESULT_SPAN = 0x600, AF_TRACED_STEPS = 24;
const AF_PUBLISH_FORM = [0xfc, 0xcc, null, null, null, null, 0x04];
const AF_TAKE_CB_FORM = [0xfc, 0xa0, null, null, null, null, 0xf8, 0x20, null, 0xb0, 0x00, 0xc8, null, 0x00, 0xfc, 0xdc];
function afTraced(img, at, publish) {
  const rule = 'afResult', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const texts = (t) => { const b = [...t].map((ch) => ch.charCodeAt(0)), out = []; for (let o = img.indexOf(b[0]); o >= 0; o = img.indexOf(b[0], o + 1)) if (bytesAt(img, o, b)) out.push(o); return out; };
  const loads = (o) => { const w = [0xfc, 0xdc, ...le32(base + o)], out = []; for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (bytesAt(img, p, w)) out.push(p); return out; };
  // the callback, or where it has no place its own trace
  let cb = at(AF_RESULT_CB_E143);
  if (cb === null) {
    const own = texts('result_post:\0').flatMap(loads);
    if (own.length !== 1) throw new Error(`${rule}: ${own.length} functions with the trace result_post: (the AF library's result callback, E143 ${h8(AF_RESULT_CB_E143)}, is not placed), want one`);
    [cb] = own;
  } else cb -= 0x50000000;
  // the code a trace's branch publishes, and where it is loaded
  const walk = (from) => {
    let p = from, load = null;
    for (let k = 0; k < AF_TRACED_STEPS; k++) {
      const c = callAt(img, p);
      if (c?.to === publish) return load === null ? null : { o: load, code: u32(img, load + 2) };
      if (img[p] === 0xca) p += img[p + 1] << 24 >> 24;
      else if (img[p] === 0xcc) p += (img[p + 1] | img[p + 2] << 8) << 16 >> 16;
      else { if (img[p] === 0xfc && img[p + 1] === 0xcc) load = p; p += c?.len ?? insnLength(img[p], img[p + 1]); }
    }
    return null;
  };
  const one = (stem, what) => {
    const sites = texts(stem).flatMap(loads).filter((o) => o >= cb && o < cb + AF_RESULT_SPAN), got = sites.map(walk);
    if (!got.length || got.includes(null) || new Set(got.map((g) => g.code)).size !== 1) {
      throw new Error(`${rule}: the ${sites.length} traces ${stem}N: (${sites.map(D).join(', ')}) lead to ${got.map((g) => (g ? h8(g.code) : 'no publish')).join(', ') || 'nothing'}, want one ${what} code`);
    }
    return got[0];
  };
  const ok = one('iafok:', 'in-focus'), ng = one('iafng:', 'not-in-focus');
  let take = at(AF_TAKE_CB_E143);
  if (take === null) {
    const hits = texts('result:0\0').flatMap(loads).map((p) => p - AF_TAKE_CB_FORM.length + 2).filter((o) => bytesAt(img, o, AF_TAKE_CB_FORM));
    if (hits.length !== 1) throw new Error(`${rule}: ${hits.length} functions with the trace result:0 (TAKE_FOCUS's result callback, E143 ${h8(AF_TAKE_CB_E143)}, is not placed), want one`);
    take = 0x50000000 + hits[0];
  }
  return { ok, ng, take: take - 0x50000000 };
}
export function afResult(img, at) {
  const rule = 'afResult', D = (o) => h8(0x50000000 + o);
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const publish = place(AF_PUBLISH_E143, 'the system\'s publish'), traced = at(AF_RESULT_OK_E143) === null || at(AF_RESULT_NG_E143) === null ? afTraced(img, at, publish) : null;
  const take = traced?.take ?? place(AF_TAKE_CB_E143, 'TAKE_FOCUS\'s result callback');
  const site = (e143, what) => {
    const cb = place(AF_RESULT_CB_E143, 'the AF library\'s result callback'), o = place(e143, what);
    if (!bytesAt(img, o, AF_PUBLISH_FORM)) throw new Error(`${rule}: ${what} at ${D(o)} is not E143's \`mov CODE,d0; clr d1\``);
    const c = callAt(img, o + 7);
    if (!c || c.to !== publish) throw new Error(`${rule}: ${what}'s call at ${D(o + 7)} is not to the system's publish ${D(publish)}`);
    if (o < cb || o >= cb + AF_RESULT_SPAN) throw new Error(`${rule}: ${what} at ${D(o)} is not in the result callback ${D(cb)}'s first 0x${AF_RESULT_SPAN.toString(16)} bytes`);
    return { o, code: u32(img, o + 2) };
  };
  const ok = traced?.ok ?? site(AF_RESULT_OK_E143, 'the in-focus publish'), ng = traced?.ng ?? site(AF_RESULT_NG_E143, 'the not-in-focus publish');
  if (ok.code === ng.code) throw new Error(`${rule}: the in-focus and the not-in-focus publishes both load ${h8(ok.code)}`);
  let hand = null;
  for (let o = ng.o + 7; o < ng.o + AF_RESULT_SPAN && hand === null; o++) { const c = callAt(img, o); if (c && c.to === take && (img[o] === 0xcd || img[o] === 0xdd)) hand = o; }
  if (hand === null) throw new Error(`${rule}: no call of TAKE_FOCUS's result callback ${D(take)} in the 0x${AF_RESULT_SPAN.toString(16)} bytes after the not-in-focus publish ${D(ng.o)}`);
  return { ok: ok.code, ng: ng.code };
}

// The wireless manager's request path as S-WIFIMNGR answers it (fact 'wifi_manager', src/lab/camapp.mjs;
// docs/hle-gaps/4.10.md 4.10.7): {wait, ready, queue, free, ble_off}. D on E143, each form once on E143 to E148 (X);
// undefined on a body without the wait (E118 to E142; E133 has a wifi_mngr_start without it, E134 to E142 one with
// another compare, wifiSetup below), throws where
// the wait is there and another form is not:
// - wait: wifi_mngr_start (0x50a6bf00) sleeps `mov 100,d0; call OlyTaSS` (0x50a6bf22) and asks the manager-ready getter
//   (0x50a6c216) again while it answers 0: `call G; extbu d0; cmp 0,d0; beq WAIT`
// - ready: the byte the getter reads, `movbu (READY),d0; retf`. WIFI_MNGR's start alone sets it (0x517eb20d, the
//   setter 0x50a6c20d)
// - queue: the halfword with WIFI_MNGR_API_EXEC's id in the manager API's post (0x50a6be7d, the WIFI_POST_SPAN bytes
//   before the wait): `movhu (QUEUE),d0; mov sp,a0; exth d0; add 8,a0; call OlyQeWr`, then `mov d0,d3; mov a2,a0; call
//   FREE`
// - free: that FREE, the kernel memory's release, which the manager calls on a start's parameter block too (0x517eb2b8)
// - ble_off: the word with the application's callback for a Bluetooth that is off, `mov (BLE_OFF),a0; cmp 0,a0; beq;
//   mov S,a0` before each use of the text S of BLE_HDLR's handler_received (0x518f54ad and three more), all of one word
const WIFI_POST_SPAN = 0x200, WIFI_BLE_OFF_TEXT = '[BLE_HDLR] ble_disable_notify';
export function wifiManager(img) {
  const rule = 'wifiManager', D = (o) => h8(0x50000000 + o), waits = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (img[o + 1] !== 100) continue;
    const sleep = callAt(img, o + 2), get = sleep && callAt(img, o + 2 + sleep.len), q = get && o + 2 + sleep.len + get.len;
    if (!get || !bytesAt(img, q, [0x14, 0xa0, 0x00, 0xc8]) || q + 3 + (img[q + 4] << 24 >> 24) !== o) continue;
    if (bytesAt(img, get.to, [0xfc, 0xa8, null, null, null, null, 0xde])) waits.push({ o, ready: u32(img, get.to + 2) });
  }
  if (!waits.length) return undefined;
  if (waits.length > 1) throw new Error(`${rule}: ${waits.length} waits for a ready byte (${waits.map((w) => D(w.o)).join(', ')})`);
  const [{ o: wait, ready }] = waits, posts = [], words = new Set();
  for (let o = Math.max(0, wait - WIFI_POST_SPAN); o < wait; o++) {
    if (!bytesAt(img, o, [0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x08])) continue;
    const send = callAt(img, o + 10), p = send && o + 10 + send.len, free = send && bytesAt(img, p, [0x83, 0x98]) ? callAt(img, p + 2) : null;
    if (free) posts.push({ queue: u32(img, o + 2), free: 0x50000000 + free.to });
  }
  if (posts.length !== 1) throw new Error(`${rule}: ${posts.length} posts to the manager's queue before the wait ${D(wait)}`);
  const base = imageBase(img).base;
  for (const s of findString(img, WIFI_BLE_OFF_TEXT, { nul: true })) for (const p of loadsOf(img, base + s)) {
    if (!bytesAt(img, p - 10, [0xfc, 0xa0, null, null, null, null, 0xb0, 0x00, 0xc8, null])) throw new Error(`${rule}: the text's use at ${D(p)} does not follow a callback's test`);
    words.add(u32(img, p - 8));
  }
  if (words.size !== 1) throw new Error(`${rule}: the callback for a Bluetooth that is off in ${words.size} words (${[...words].map(h8).join(', ')})`);
  return { wait: 0x50000000 + wait, ready, ...posts[0], ble_off: [...words][0] };
}

// The end of a Bluetooth start and stop as the HLS component CmpCst_Function gives it to the application, for S-WIFIMNGR
// where S-TRAACK answers the application's transactions and the component does not run (src/lab/camapp.mjs wifi_ask;
// docs/hle-gaps/4.10.md 4.10.12): {start, stop, pairing, props, set, event, get, post, on}. D on E148 (addresses E148's)
// and E137, the same form on E137 to E148 (X: this rule):
// - the component's handler of a Bluetooth that is off (0x50a66f04) first clears the Bluetooth's properties, `mov
//   PROP,d0; clr d1; call SET` (0x50a66f05, 0x50a66f10): props and their one setter, two on E143, E144 and E146 to E148,
//   one on E140, E142 and E145, none on E137 and E139 (set null); then its own state (BLE_OFF_STATE)
// - then it tests its two pending requests, `mov OFF,a1; add a3,a1; mov (a1),d0; cmp 0,d0; beq NEXT; clr d0; mov
//   d0,(a1)`: a start that waits (0x50a66f44) and a stop that waits (0x50a66fc5). To answer one it builds the request
//   again with the transaction's own constructor (0x5084009b, 0x508400d2), whose id is the transaction's: start,
//   connectBle's `movhu ID,(4,a0); mov d2,(32,a0); mov d3,(36,a0)`, kind and wait, and stop, disconnectBle's `movhu
//   ID,(4,a0); mov d2,(32,a0)`, wait
// - event, get, post: with neither pending `call GET; mov EVENT,d0; clr d1; call POST` (0x50a6702c): the application's
//   event, posted through the object GET returns
// - what leads there is the module event BLE_OFF_EVENT: the component's dispatch, `cmp EVENT,d0; beq` (0x50a64af4) to a
//   call of the handler. On E137, E139 and E140 that test is in a component of its own, which builds an event of an id N
//   (E137 0x509a1b4c, 1478 by its constructor 0x5085d803), and CmpCst_Function's dispatch leads N to the handler: by a
//   test of N before the call (BLE_OFF_HOP, E137 0x509a4d93, E140 0x5095749a), or by a table of pairs of N less a base and
//   the case's address, at N's low bits (BLE_OFF_TABLE, E139 0x50a2157e; its pair 0x50be5934)
// - pairing: the start's kind the Wireless Shutter Setting's pairing asks, the one that becomes the module's mode
//   BLE_PAIRING_MODE (X on E143: 0x400 in the pairing's parameter block). The component makes an index of the kind
//   (0x50a66b7f), and its call (0x50a66c3f) of the camera API makes the mode of the index (0x502e0083; BLE_MODES the
//   cases of 0x200, 0x400 and 0x800), each by a table of addresses, on E145 by tests in a row (0x508bb880, 0x502bad4c).
//   Null where no kind leads to it. The kind matters: for the modes 0x10 (kind 0, Device Connection's setup) and 0x100 the
//   module's task reports a Bluetooth that is on before it asks the radio (E148 0x514fa8ec, E143 0x518f36f3)
// - on: {event, prop}, the end of a start whose Bluetooth came on (4.10.17). The component's handler of that (E148
//   0x50a66e5d, the module event 0x041a0005) sits right before the other: with no start pending it ends `call GET; mov
//   EVENT,d0; clr d1; call POST; ret` with the same GET and POST (0x50a66ef6), and it first sets the last of the
//   properties, `mov PROP,d0; mov 1,d1; call SET` (0x50a66e5e), on E143, E144 and E146 to E148; prop null elsewhere
// Undefined on a body without a test of the module event (E118 to E134); throws where the test is there and another form
// is not
const BLE_OFF_EVENT = 0x041a0006, BLE_PENDING = [0x25, null, null, 0xf1, 0x7d, 0x71, 0xa0, 0x00, 0xc8, null, 0x00, 0x61];
const BLE_OFF_STATE = [0xa0, 0x02, 0xc8, 0x06, 0xa0, 0x03, 0xc9], BLE_OFF_SPAN = 0x60;
const BLE_OFF_OWN = [0x80, 0x1c, 0xfc, 0xdc, null, null, null, null, 0x2d, null, null, 0xdd, null, null, null, null, 0x00, 0x04, 0x9a, 0x00, 0xb8, 0xc8, 0x0a];
const BLE_OFF_TABLE = [0xfa, 0xc0, null, null, 0xfc, 0xdd, null, null, null, null, 0x94, 0x85, 0x7f, 0xf2, 0x01, 0xf8, 0xc1, 0x03, 0xf1, 0x64, 0x74, 0xa1, 0xc8];
const BLE_MODES = [0x2c, 0x00, 0x02, 0xca, null, 0x2c, 0x00, 0x04, 0xca, null, 0x2c, 0x00, 0x08, 0xca], BLE_CASES_SPAN = 0xe0;
const BLE_OFF_HOP = [0xf8, 0x25, 0x08, 0xf0, 0xf1, 0xa8, 0xc8, null, 0x5c, 0x08];
const BLE_ON_RET = [0xdf, 0x30, 0x0c], BLE_ON_SPAN = 0xc0;
// the cases of the switches in from..to: [value, the case's offset], by a table of addresses or by tests in a row
function casesOf(img, base, from, to) {
  const out = [];
  for (let p = from; p < to; p++) {
    if ((img[p] & 0xf0) === 0xa0 && bytesAt(img, p + 2, [0xc1, null, null, 0xfc, 0xdc, null, null, null, null, 0xf3, null, 0xf0, 0xf4])) {
      for (let k = 0; k <= img[p + 1]; k++) out.push([k, u32(img, u32(img, p + 7) - base + 4 * k) - base]);
    } else if ((img[p] & 0xf0) === 0xa0 && img[p + 2] === 0xc8) out.push([img[p + 1], p + 2 + (img[p + 3] << 24 >> 24)]);
  }
  return out;
}
function pairingKind(img, rule) {
  const { base } = imageBase(img), kinds = [];
  for (const at of findBytes(img, BLE_MODES)) {
    const index = casesOf(img, base, at - BLE_CASES_SPAN, at).filter(([, to]) => to === at + 5).map(([k]) => k);
    if (index.length !== 1) continue;
    // the call of the function around the cases, whose entry is `mov d0,d2`, and the component's cases before it: `mov
    // INDEX,a2`, `mov INDEX,d3`, or `mov d0,d3` for the kind itself
    for (let o = at - BLE_CASES_SPAN; o < at; o++) if (img[o] === 0x82) for (const c of callsTo(img, o)) {
      const same = (k, to) => (img[to] === 0x83 ? k : img[to] === 0x9a || img[to] === 0x8f ? img[to + 1] : -1) === index[0];
      kinds.push(...casesOf(img, base, c - BLE_CASES_SPAN, c).filter(([k, to]) => same(k, to)).map(([k]) => k));
    }
  }
  if (kinds.length > 1) throw new Error(`${rule}: the kinds ${kinds.join(', ')} of a start give the pairing's mode, want one`);
  return kinds[0] ?? null;
}
export function bluetoothEnds(img) {
  const rule = 'bluetoothEnds', D = (o) => h8(0x50000000 + o), half = (o) => img[o] | img[o + 1] << 8;
  const one = (at, what) => { if (at.length !== 1) throw new Error(`${rule}: ${at.length} ${what} (${at.map(D).join(', ')}), want one`); return at[0]; };
  const taken = (beq) => beq + (img[beq + 1] << 24 >> 24);
  const tests = findBytes(img, [0xfc, 0xc8, ...le32(BLE_OFF_EVENT), 0xc8]);
  if (!tests.length) return undefined;
  const to = taken(one(tests, `tests of the event ${h8(BLE_OFF_EVENT)}`) + 6);
  // the two pending tests, one after the other
  const second = (o) => taken(o + 8), pending = findBytes(img, BLE_PENDING);
  const start = one(pending.filter((o) => pending.includes(second(o))), 'pairs of a waiting start\'s and a waiting stop\'s test'), stop = second(start), end = second(stop);
  // the handler from its entry
  const opens = (o) => {
    if (img[o] !== 0x93) return null;
    const props = [], set = new Set();
    let p = o + 1, c = null;
    for (; bytesAt(img, p, [0x2c, null, null, 0x04]) && (c = callAt(img, p + 4)); p += 4 + c.len) { props.push(half(p + 1)); set.add(c.to); }
    const object = callAt(img, p), state = object && img[p + object.len] === 0x92 ? callAt(img, p + object.len + 1) : null;
    return state && bytesAt(img, p + object.len + 1 + state.len, BLE_OFF_STATE) ? { props, set } : null;
  };
  const entries = [];
  for (let o = Math.max(0, start - BLE_OFF_SPAN); o < start; o++) if (opens(o)) entries.push(o);
  const handler = one(entries, `entries of the handler before ${D(start)}`), { props, set } = opens(handler);
  if (set.size > 1) throw new Error(`${rule}: the handler ${D(handler)} clears its properties with ${set.size} setters`);
  // the module event leads to it
  if (callAt(img, to)?.to !== handler) {
    const make = bytesAt(img, to, BLE_OFF_OWN) ? callAt(img, to + BLE_OFF_OWN.length) : null;
    const id = make && make.to >= 0 ? oneAt(img, [0x2c, null, null, 0xf8, 0x70, 0x04, 0xdf], rule, 'ids of the component\'s event', make.to, make.to + 0x20) : null;
    if (id === null) throw new Error(`${rule}: the event's test at ${D(tests[0])} leads neither to the handler ${D(handler)} nor to an event of its own`);
    const { base } = imageBase(img), n = half(id + 1), hop = [0x2c, img[id + 1], img[id + 2], ...BLE_OFF_HOP];
    const led = findBytes(img, hop).filter((o) => callAt(img, o + hop.length)?.to === handler);
    for (const o of findBytes(img, BLE_OFF_TABLE)) {
      const key = n + (half(o + 2) << 16 >> 16), pair = u32(img, o + 6) - base + (key & 0x7f) * 8;
      if (pair < 0 || pair + 8 > img.length || u32(img, pair) !== key) continue;
      const at = u32(img, pair + 4) - base;
      if (img[at] === 0x9c && callAt(img, at + 1)?.to === handler) led.push(o);
    }
    one(led, `ways from the event ${n} to the handler ${D(handler)}`);
  }
  // the request built again in each answer: the one constructor called there
  const request = (from, upTo, before, head, tail, what) => {
    const at = oneAt(img, [...before, 0xdd], rule, `calls of ${what}'s constructor`, from, upTo), fn = at === null ? -1 : callAt(img, at + before.length).to;
    const c = bytesAt(img, fn, head) ? callAt(img, fn + head.length) : null, b = c && fn + head.length + c.len;
    if (!c || !bytesAt(img, b, [0xfc, 0xcc, null, null, null, null, 0x60, 0x2c, null, null, 0xf8, 0x70, 0x04, 0xf8, 0x18, 0x20, ...tail])) throw new Error(`${rule}: no constructor of ${what} in ${D(from)}..${D(upTo)}`);
    return half(b + 8);
  };
  const ids = [request(start, stop, [0x99, 0x00, 0x81], [0x87, 0x82], [0xf8, 0x1c, 0x24, 0xdf], 'connectBle'), request(stop, end, [0x99, 0x00], [0x82], [0xdf], 'disconnectBle')];
  if (ids[0] === ids[1]) throw new Error(`${rule}: both constructors have the id ${ids[0]}`);
  const get = callAt(img, end), at = get && end + get.len, post = get && bytesAt(img, at, [0x2c, null, null, 0x04]) ? callAt(img, at + 4) : null;
  if (!post) throw new Error(`${rule}: no event to the application at ${D(end)}`);
  // the handler before: its event, and the property it sets
  const send = [7, 5].map((n) => handler - BLE_ON_RET.length - n).find((o) => bytesAt(img, handler - BLE_ON_RET.length, BLE_ON_RET) && callAt(img, o)?.to === post.to && bytesAt(img, o - 4, [0x2c, null, null, 0x04]));
  if (send === undefined || ![7, 5].some((n) => callAt(img, send - 4 - n)?.to === get.to)) throw new Error(`${rule}: no event of a Bluetooth that is on before the handler ${D(handler)}`);
  const sets = findBytes(img.subarray(send - BLE_ON_SPAN, send), [0x2c, null, null, 0x85, 0x01]).map((o) => o + send - BLE_ON_SPAN).filter((o) => set.has(callAt(img, o + 5)?.to));
  if (sets.length > 1) throw new Error(`${rule}: ${sets.length} properties set for a Bluetooth that is on (${sets.map(D).join(', ')})`);
  const on = { event: half(send - 3), prop: sets.length ? half(sets[0] + 1) : null };
  return { start: ids[0], stop: ids[1], pairing: pairingKind(img, rule), props, set: props.length ? 0x50000000 + [...set][0] : null, event: half(at + 1), get: 0x50000000 + get.to, post: 0x50000000 + post.to, on };
}

// The application's side of Device Connection's setup, for S-WIFIMNGR under control camapp 1 (src/lab/camapp.mjs;
// docs/hle-gaps/4.10.md 4.10.17): {wait, ready, queue, free, init, callbacks, random}. D on E145 and E144, the same form
// once on E137 to E148 (X: this rule); throws where one is missing:
// - queue, free: the manager API's post as wifiManager reads it, the only one of its form in the image (WIFI_POST: E145
//   0x5060f546, E137 0x50b9dfce)
// - wait, ready: wifi_mngr_start's wait for the manager's ready byte, also in the form wifiManager does not read, `cmp
//   d2,d0` or `cmp d3,d0` with the register cleared at the function's start (E137 0x50b9e044, E142 0x50727144)
// - init: the function (E145 0x502b51bd, E144 0x502d7794) that clears the block a Wi-Fi start's parameters are made in,
//   `mov BLOCK,a0; clr d0; mov 216,d1; call`, and puts the application's callbacks in it, one for each kind, from
//   BLOCK + 172 on (callbacks: that word; WIFI_CALLBACKS_AT in camapp.mjs). It is the last step of the settings init
//   chain (settingsChain), which the lab runs on E139, E143, E144 and E146 to E148 alone
// - random: on E145 to E148 the set-up of the random generator the Wi-Fi password and the Bluetooth passcode are made
//   with, by a seed of the image's own (WIFI_SEED, `mov 9,d0; call; mov 1,d0; mov d0,(abs32); mov LO,d0; mov HI,d1`:
//   E148 0x513ef1dd). WIFI_MNGR's start calls it (0x514058e8); without it the generator answers 1 and both stay empty
//   (0x5140a314, X). Null on the others, whose digits come from the C library's rand (E144 0x514081fe)
const WIFI_POST = [0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x08];
const WIFI_SEED = [0xfc, 0xcc, 0xee, 0xff, 0xab, 0x64, 0xfc, 0xcd, 0x02, 0x91, 0x83, 0x83], WIFI_SEED_AT = 8, WIFI_SEED_HEAD = 0x16;
const WIFI_BLOCK = 216, WIFI_CALLS = 172, WIFI_INIT = [0xfc, 0xcc, 0x08, 0x00, 0x0b, 0x00], WIFI_INIT_HEAD = 0x1f;
export function wifiSetup(img) {
  const rule = 'wifiSetup', posts = [], inits = [], waits = [];
  for (const o of findBytes(img, [0x80, 100])) {
    const sleep = callAt(img, o + 2), get = sleep && callAt(img, o + 2 + sleep.len), q = get && o + 2 + sleep.len + get.len;
    if (!get || img[q] !== 0x14) continue;
    const beq = q + (img[q + 1] === 0xa8 || img[q + 1] === 0xac ? 2 : bytesAt(img, q + 1, [0xa0, 0x00]) ? 3 : NaN);
    if (img[beq] !== 0xc8 || beq + (img[beq + 1] << 24 >> 24) !== o || !bytesAt(img, get.to, [0xfc, 0xa8, null, null, null, null, 0xde])) continue;
    waits.push({ wait: 0x50000000 + o, ready: u32(img, get.to + 2) });
  }
  if (waits.length !== 1) throw new Error(`${rule}: ${waits.length} waits for the manager's ready byte, want one`);
  for (const o of findBytes(img, WIFI_POST)) {
    const send = callAt(img, o + 10), p = send && o + 10 + send.len, free = send && bytesAt(img, p, [0x83, 0x98]) ? callAt(img, p + 2) : null;
    if (free) posts.push({ queue: u32(img, o + 2), free: 0x50000000 + free.to });
  }
  if (posts.length !== 1) throw new Error(`${rule}: ${posts.length} posts of the wireless manager's form, want one`);
  for (const o of findBytes(img, [0xfc, 0xdc, null, null, null, null, 0x00, 0x2d, WIFI_BLOCK, 0x00])) {
    const c = callAt(img, o + 10), w = c && o + 10 + c.len, callbacks = u32(img, o + 2) + WIFI_CALLS;
    if (c && bytesAt(img, w, [0xfc, 0xcc, null, null, null, null, 0xfc, 0x81, ...le32(callbacks)])) inits.push({ at: o - WIFI_INIT_HEAD, callbacks });
  }
  if (inits.length !== 1 || !bytesAt(img, inits[0].at, WIFI_INIT)) throw new Error(`${rule}: ${inits.length} set-ups of the Wi-Fi start's callbacks, want one from its entry`);
  const seeds = findBytes(img, WIFI_SEED).filter((o) => bytesAt(img, o - WIFI_SEED_AT, [0x80, 0x01, 0xfc, 0x81]) && isRet(img, o - WIFI_SEED_HEAD - WIFI_SEED_AT - 3));
  if (seeds.length > 1) throw new Error(`${rule}: ${seeds.length} set-ups of a random generator by its seed, want at most one`);
  const random = seeds.length ? 0x50000000 + seeds[0] - WIFI_SEED_HEAD - WIFI_SEED_AT : null;
  return { ...waits[0], ...posts[0], init: 0x50000000 + inits[0].at, callbacks: inits[0].callbacks, random };
}

// Whether S1 runs an AF as HALF_AF asks it (fact 'half_af', src/lab/camapp.mjs; docs/hle-gaps/4.1.md 4.1.24), read at
// the E143 places on E143, E146, E147 and E148; the 15 bodies before them hold another form (halfAfLock below, asked
// first). D on E143; the sites are E143's instructions with the ids read left open (X: E146, E147 and E148 hold both
// forms, E147 and E148 with other setting ids):
// - the sequence parts' focus-mode test (HALF_AF_TEST_E143, 0x60 bytes): `mov PROP,d0` (imm8) and a call of the
//   property getter's place; the switch on 0 and 2; a call, a call of the star-mode test's place and its test; then
//   `mov SAF,d0`, `mov STAR,d0` and `mov CAF,d0` (imm16), each followed by a call of the setting getter, and E143's
//   compares (SAF with 1, STAR with 0, CAF with 1)
// - the star-mode test (HALF_AF_STAR_E143): `mov STORE,d0` (imm8), a call of the setting getter, `cmp A,d0; beq;
//   cmp B,d0; bne`: star = [A, B]
// The setting getter is the one function all four setting reads call, not the property getter (E143 0x503c4ba8; the
// port does not place it, D: E146 0x503c53db, E147 0x503cf37d). Throws where a form is missing or a call goes
// elsewhere
const HALF_AF_FORM = [
  0x80, null, ...Array(7).fill(null),                                   // +0 mov PROP,d0; +2 call the property getter
  0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x02, 0xc8, 0x39, 0xca, 0x4b,           // +9 the switch on 0 and 2
  ...Array(14).fill(null),                                              // +19 a call; +26 call the star-mode test
  0xa0, 0x00, 0xc9, 0x14,                                               // +33
  0x2c, null, null, ...Array(7).fill(null), 0x81, 0x00, 0xa5, 0x01, 0xc9, 0x2a, 0xca, 0x23,   // +37 SAF, +40 its read
  0x2c, null, null, ...Array(7).fill(null), 0x81, 0x00, 0xa1, 0xc9, 0x19, 0xca, 0x12,         // +55 STAR, +58 its read
  0x2c, null, null, ...Array(7).fill(null), 0x81, 0x00, 0xa5, 0x01, 0xc9, 0x07,               // +72 CAF, +75 its read
  0x80, 0x01, 0xca, 0x03, 0x00, 0xdf, 0x00, 0x04,
];
const HALF_AF_STAR_FORM = [0x80, null, ...Array(7).fill(null), 0xa0, null, 0xc8, 0x06, 0xa0, null, 0xc9];
export function halfAf(img, at) {
  const lock = halfAfLock(img, at);
  if (lock !== undefined) return lock;
  const rule = 'halfAf', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const test = place(HALF_AF_TEST_E143, 'the sequence parts\' focus-mode test'), star = place(HALF_AF_STAR_E143, 'its star-mode test');
  const propGet = place(HALF_AF_PROP_GET_E143, 'the property getter'), setGet = callAt(img, test + 40)?.to;
  if (setGet === undefined || setGet === propGet) throw new Error(`${rule}: the S-AF setting read at ${D(test + 40)} is no call of a setting getter`);
  if (!bytesAt(img, test, HALF_AF_FORM)) throw new Error(`${rule}: the focus-mode test at ${D(test)} is not E143's form`);
  if (!bytesAt(img, star, HALF_AF_STAR_FORM)) throw new Error(`${rule}: the star-mode test at ${D(star)} is not E143's form`);
  const calls = [[test + 2, propGet, 'the property getter'], [test + 26, star, 'the star-mode test'], [test + 40, setGet, 'the setting getter'],
    [test + 58, setGet, 'the setting getter'], [test + 75, setGet, 'the setting getter'], [star + 2, setGet, 'the setting getter']];
  for (const [o, to, what] of calls) {
    const c = callAt(img, o);
    if (!c || c.len !== 7 || c.to !== to) throw new Error(`${rule}: the call at ${D(o)} is not to ${what} ${D(to)}`);
  }
  if (callAt(img, test + 19)?.len !== 7) throw new Error(`${rule}: no call at ${D(test + 19)} before the star-mode test's`);
  return { prop: img[test + 1], store: img[star + 1], star: [img[star + 10], img[star + 14]], saf: u16(test + 38), caf: u16(test + 73), star_start: u16(test + 56) };
}

// The same question on the bodies before E148 (docs/model-survey.md finding 200; D on E139 and E134; X: one test and one
// method on each of the 15 images, none on E143, E146, E147 and E148): READY's test for the AF (E139 0x509e12f6, E134
// 0x509fa8ea) asks the sequence parts for the AF lock mode, a virtual method, and decides on it:
// - the test, after `calls (a1)` of the vtable's word V (E139 0x509e1361, V 4512; E134 0x509fa94b, V 4516): `mov d0,d1;
//   extbu d1; cmp 3,d1; beq; cmp 4,d1; beq`, 5 answers 0. At 3 and 4 E144 and E139 answer whether the property HALF is
//   1 (LOCK_TEST_HALF_FORM: `mov HALF,d0`, the property getter), the 13 others 0 (LOCK_TEST_FORM); anything else 1
// - the method (E139 0x509e1195, E134 0x509fa7b6): the property PROP (imm8, the property getter) 0 takes the setting
//   SAF: 0, 1, 2 give the mode 1, 2, 3; 2 takes the setting CAF: 0 to 3 give 1 to 4; 1 gives 5; the rest gives 0. E144
//   and E139 ask a star-mode test first (E139 0x50904528: the setting STORE at A or B), then the setting STAR: 0 gives
//   1, 1 and 2 give 3 (LOCK_MODE_STAR_FORM; LOCK_MODE_FORM without it)
// - the method is the test's: every table that holds its entry (LOCK_ENTRY before the read) is, V bytes lower, an
//   address the code loads (X: the 8 to 12 tables of each image)
// The setting reads all call one function other than the property getter. Returns {prop, lock_saf, lock_caf}, with
// {store, star, lock_star, half} on E144 and E139; undefined on an image without such a test. Throws where it is there
// and another part is not
const CALL7 = Array(7).fill(null), LOCK_ENTRY = [0xcf, 0x80, 0xf8, 0xfe, 0xfc];   // (movm [d2],(sp); add -4,sp)
const LOCK_CALLED = [0xfa, 0x25, null, null, 0xf0, 0xf1];                       // mov (V,a1),a1; calls (a1)
const LOCK_TEST_FORM = [...LOCK_CALLED, 0x81, 0x15, 0xa5, 0x03, 0xc8, 0x0c, 0xa5, 0x04, 0xc8, 0x08, 0x80, 0x01, 0xa5, 0x05, 0xc9, 0x03, 0x00, 0xdf];
const LOCK_TEST_HALF_FORM = [...LOCK_CALLED, 0x81, 0x15, 0xa5, 0x03, 0xc8, 0x0d, 0xa5, 0x04, 0xc8, 0x09, 0x00, 0xa5, 0x05, 0xc8, 0x19, 0xca, 0x15,
  0x2c, null, null, ...CALL7, 0x81, 0x80, 0x01, 0xa1, 0xc8, 0x07, 0x00, 0xca, 0x04, 0x80, 0x01, 0xdf];   // +23 HALF, +26 its read
const LOCK_TAIL = [0x80, null, ...CALL7, 0x8a, 0x01, 0xa0, 0x00, 0xc8, 0x19, 0x8a, 0x02, 0xa0, 0x01, 0xc8, 0x13,   // CAF and its read
  0x8a, 0x03, 0xa0, 0x02, 0xc8, 0x0d, 0x8a, 0x04, 0xa0, 0x03, 0xc8, 0x07, 0x08, 0xca, 0x04, 0x8a, 0x05, 0x88, 0x14, 0xdf];
const lockSaf = (d) => [0x80, null, ...CALL7, 0x8a, 0x01, 0xa0, 0x00, 0xc8, d, 0x8a, 0x02, 0xa0, 0x01, 0xc8, d - 6, 0x8a, 0x03, 0xa0, 0x02, 0xc8, d - 12, 0xca, d - 19];
const LOCK_MODE_FORM = [0x08, 0x80, null, ...CALL7, 0xa8, 0xc8, 0x0c, 0xa0, 0x02, 0xc8, 0x25, 0xa0, 0x01, 0xc8, 0x45, 0xca, 0x45,
  ...lockSaf(0x36), ...LOCK_TAIL];                                      // +23 SAF, +25 its read; +52 CAF, +54 its read
const LOCK_MODE_STAR_FORM = [0x08, 0x80, null, ...CALL7, 0xa8, 0xc8, 0x0c, 0xa0, 0x02, 0xc8, 0x52, 0xa0, 0x01, 0xc8, 0x72, 0xca, 0x72,
  ...CALL7, ...CALL7, 0xa8, 0xc9, 0x1f, ...lockSaf(0x52),               // +30 the star-mode test; +40 SAF, +42 its read
  0x2c, null, null, ...CALL7, 0x8a, 0x01, 0xa0, 0x00, 0xc8, 0x34, 0x8a, 0x03, 0xa0, 0x01, 0xc8, 0x2e, 0xa0, 0x02, 0xc8, 0x2a, 0xca, 0x23,   // +69 STAR
  ...LOCK_TAIL];                                                        // +97 CAF, +99 its read
export function halfAfLock(img, at) {
  const rule = 'halfAf', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const old = findBytes(img, LOCK_TEST_FORM), later = findBytes(img, LOCK_TEST_HALF_FORM), tests = [...old, ...later];
  if (!tests.length) return undefined;
  if (tests.length > 1) throw new Error(`${rule}: ${tests.length} tests of the AF lock mode (${tests.map(D).join(', ')}), want one`);
  const test = tests[0], star = later.length === 1, V = u16(test + 2);
  const modes = findBytes(img, star ? LOCK_MODE_STAR_FORM : LOCK_MODE_FORM);
  if (modes.length !== 1) throw new Error(`${rule}: ${modes.length} methods of the AF lock mode for the test at ${D(test)}, want one`);
  const m = modes[0], entry = m - LOCK_ENTRY.length, propGet = at(HALF_AF_PROP_GET_E143);
  if (!bytesAt(img, entry, LOCK_ENTRY)) throw new Error(`${rule}: the AF lock mode's method at ${D(m)} has not the known entry`);
  const { base } = imageBase(img), tables = wordsOf(img, base + entry).map((o) => base + o - V);
  if (!tables.length || !tables.every((t) => loadsOf(img, t).length)) throw new Error(`${rule}: the method ${D(entry)} is not the word ${V} of the tables the code loads (${tables.map((t) => h8(t)).join(', ')})`);
  if (propGet === null) throw new Error(`${rule}: the property getter (E143 ${h8(HALF_AF_PROP_GET_E143)}) is not placed`);
  const caf = star ? 97 : 52, saf = star ? 40 : 23, to = (o) => callAt(img, o)?.to, setGet = to(m + saf + 2);
  if (setGet === undefined || setGet === propGet - 0x50000000) throw new Error(`${rule}: the S-AF lock setting's read at ${D(m + saf + 2)} is no call of a setting getter`);
  const calls = [[m + 3, propGet - 0x50000000, 'the property getter'], [m + caf + 2, setGet, 'the setting getter']];
  const out = { prop: img[m + 2], lock_saf: img[m + saf + 1], lock_caf: img[m + caf + 1] };
  if (star) {
    const s = to(m + 30);
    if (s === undefined || !bytesAt(img, s, HALF_AF_STAR_FORM)) throw new Error(`${rule}: the star-mode test called at ${D(m + 30)} is not E143's form`);
    calls.push([s + 2, setGet, 'the setting getter'], [m + 72, setGet, 'the setting getter'], [test + 26, propGet - 0x50000000, 'the property getter']);
    Object.assign(out, { store: img[s + 1], star: [img[s + 10], img[s + 14]], lock_star: u16(m + 70), half: u16(test + 24) });
  }
  for (const [o, want, what] of calls) if (to(o) !== want) throw new Error(`${rule}: the call at ${D(o)} is not to ${what} ${D(want)}`);
  return out;
}

// REC_IMAGE's take-free event for the application's still record request as S-TAKEFREE publishes it (fact 'take_free',
// src/lab/camapp.mjs; docs/hle-gaps/4.1.md 4.1.19, 4.1.21), read at the E143 places where recFile reads REC_FILE (E143,
// E146, E147). D on E143 unless tagged; the sites are E143's instructions with the offsets read left open (X: E146 and
// E147 hold every form; their packets differ, the parameter block's offsets do not):
// - REC_IMAGE's publish (TAKE_FREE_POST_E143): `mov d2,a0; movhu (a0),d0; add HT,a3; mov (a3),a0` (HT the packet's
//   HandleTarget), then within TAKE_FREE_SPAN bytes `mov (a3),d1; mov EVENT,d0; mov 0,a0; call` to the place of the
//   module event post (MODULE_EVENT_POST_E143); the gate before it, the last `movhu (FLAG,a3),d0; cmp 0,d0` within
//   TAKE_FREE_SPAN bytes, gives the packet's flag offset FLAG (E143 +220, E146 and E147 +196)
// - REC_MAIN's still handler (TAKE_FREE_HANDLE_E143): `mov HT,a3; add a2,a3; mov (SRC,a2),d0; mov d0,(a3)`, the same
//   HT, SRC the packet's word it takes HandleTarget from
// - REC_MAIN's receive (TAKE_FREE_COPY_E143): the copy loop of 15 words from the parameter block's +B to the packet's
//   +DST (`add B,a1` or `mov B,a1; add a2,a1`, then `mov DST,a0; add a3,a0; setlb; exthu d0; asl2 d0; mov (d0,a1),d1;
//   inc d2; mov d1,(d0,a0)`), SRC within its 15 words: handle_at = B + SRC - DST; and after it, within TAKE_FREE_COPY_SPAN
//   bytes, the one store `movhu d0,(FLAG,a3)` of the gate's FLAG, whose `movhu (OFF,aN),d0` at most 6 bytes before
//   gives flag_at = OFF
// The bodies before the OM-1 hold other forms of two of them (docs/model-survey.md findings 192 and 198; D):
// - the publish, where the port does not place it (E144, E148, E137): the image's one `mov (aH),d1; mov EVENT,d0; mov
//   0,a0; call` of the module event post, EVENT E143's number, with FREE_HANDLE_FORMS' `mov (aH),a0` of HandleTarget
//   and the gate before it within TAKE_FREE_BACK bytes. The packet is in a3 on E137 (`add HT,a3`, 0x503e124d, the event
//   0x503e127f, the gate 0x503e1243); in d2 on E144 and E148 (`mov HT,a2; add d2,a2`, E144 0x503f8ed4, E148
//   0x503fd79c, the gate through a0). E142, E140, E125 and E145 have E137's; E130, E133, E129 and E132 an imm16
//   (`add 148,a3`, E130 0x503d9f78) and the gate's flag at +84, an imm8 (`movhu (84,a3),d0`, 0x503d9f6f; the halfword
//   +168 tested before it is a second copy of the same field)
// - the receive keeps the packet's address on its stack: the copy is `mov B,a1; ..; add a2,a1; ..; mov (P,sp),a0; clr d0;
//   add DST,a0; setlb` (FREE_COPY_OLD_TAIL, E144 0x503f1548, E148 0x503f5e19), FLAG's store is through a0. On E139 the
//   parameter block's too: `mov (Q,sp),a1; mov (P,sp),a0; add B,a1; add DST,a0; clr d0; setlb` (FREE_COPY_STACK_TAIL,
//   0x503ee99f), and the address of the flag's word waits in a slot: `mov (S,sp),a0; movhu (a0),d0; mov (P,sp),a0`
//   before FLAG's store (0x503eea75), where `mov (Q,sp),d0; add OFF,d0; mov d0,(S,sp)` before the copy filled it. All
//   nine of finding 198 have E139's form, those with an imm8 flag with a byte counter and 9 words, in d0 or in d1
//   (E133 0x503c9a65, E130 0x503d5760): their block is E143's with 9 handles for 15, every field after them 24 bytes
//   lower (the receive's own trace names it usDst: +62 and +86). Each image has one such copy (X), so it is found by its
//   form where the port has no place (E130, E129)
// - no still handler on E142, E140, E130, E133, E129, E132 and E145: the receive's own case of command 16 sets HandleTarget
//   from the first handle, `cmp 16,d0; beq` to `mov (P,sp),r; mov (P,sp),r'; add SRC,r; mov (r),d0; add HT,r'; mov
//   d0,(r')` (FREE_ARM_FORMS: E142 0x503c03b7, E140 0x503cd2e8, E130 0x503d5a1b, E133 0x503c9d23; one arm of the four
//   in each image, X), P the packet's slot of the copy. Mode 4098 and 4101 then take the second handle, as on E143
// command (16) stays E143's: the application's API sender asks it (X on each body in play). Throws where a form is
// missing, found twice or the offsets disagree
const TAKE_FREE_SPAN = 0x60, TAKE_FREE_COPY_SPAN = 0x200, TAKE_FREE_WORDS = 15;
const FREE_POST_FORM = [0xf1, 0xe8, 0xf0, 0x60, 0x23, null, 0xf0, 0x03];
const FREE_COPY_TAIL = [0x90, null, 0xf1, 0x7c, 0xdb, 0x1c, 0x54, 0xf3, 0x11, 0x48, 0xf3, 0x50];
// (the forms of HandleTarget's address before a publish the port does not place: its register, the bytes, the packet's
// register in the gate)
const TAKE_FREE_BACK = 0x70;
const FREE_HANDLE_FORMS = [[3, [0x23, null, 0xf0, 0x03], 3], [3, [0xfa, 0xd3, null, 0x00, 0xf0, 0x03], 3], [2, [0x9a, null, 0xf1, 0x6a, 0xf0, 0x02], 0]];
const FREE_COPY_LOOP = [0xdb, 0x1c, 0x54, 0xf3, 0x11, 0x48, 0xf3, 0x50];
const FREE_COPY_OLD_TAIL = [0x5c, null, 0x00, 0x20, null, ...FREE_COPY_LOOP], FREE_COPY_STACK_HEAD = [0x5d, null, 0x5c, null, 0x21, null, 0x20, null];
// (the stack form's loops, up to their `cmp WORDS,d2; llt`: a halfword counter in d0, a byte counter in d0 and in d1)
const FREE_COPY_STACK_TAILS = [[0x00, ...FREE_COPY_LOOP, 0x88, 0x1e], [0x00, 0xdb, 0x14, 0x54, 0xf3, 0x11, 0x48, 0xf3, 0x50, 0x88, 0x16],
  [0x04, 0xdb, 0x15, 0x55, 0xf3, 0x05, 0x48, 0xf3, 0x44, 0x89, 0x16]].map((loop) => [...FREE_COPY_STACK_HEAD, ...loop, 0xaa, null, 0xd0]);
const FREE_COPY_STACK_STORE = 15, FREE_COPY_STACK_WORDS = FREE_COPY_STACK_TAILS[0].length - 2;   // (from the form's start: the loop's store, WORDS)
// (command 16's arms: the bytes, the places of SRC and HT, both the packet's)
const FREE_ARM_FORMS = [[[0x5e, null, 0x5f, null, 0x22, null, 0x72, 0x23, null, 0x63], 5, 8], [[0x5f, null, 0x5a, null, 0x23, null, 0x73, 0x2a, null, 0xf1, 0xe8, 0x60], 5, 8],
  [[0x5a, null, 0x5f, null, 0x2a, null, 0xf1, 0xe8, 0x70, 0xfa, 0xd3, null, 0x00, 0x63], 5, 11], [[0x5f, null, 0x5a, null, 0x23, null, 0x73, 0xfa, 0xc2, null, 0x00, 0xf1, 0xe8, 0x60], 5, 9]];
const TAKE_FREE_ARM_SPAN = 0x400;                                // (E130's arm 0x2ac after its copy's store, E142's 0x2c3)
const TAKE_FREE_BASE_SPAN = 0x20, TAKE_FREE_SLOT_SPAN = 0x300;   // (E144: `mov 8,a1` 23 bytes before the loop's load; E139: the slot filled 0x1c5 before)
export function takeFree(img, at) {
  const rule = 'takeFree', D = (o) => h8(0x50000000 + o);
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const events = place(MODULE_EVENT_POST_E143, 'the module event post');
  // the publish: HandleTarget's and the flag's offsets in the packet, and the event
  let ht = null, flagPk = null, event = null;
  if (at(TAKE_FREE_POST_E143) !== null) {
    const post = place(TAKE_FREE_POST_E143, 'REC_IMAGE\'s take-free publish'), calls = [];
    if (!bytesAt(img, post, FREE_POST_FORM)) throw new Error(`${rule}: REC_IMAGE's take-free publish at ${D(post)} is not E143's form`);
    ht = img[post + 5];
    for (let o = post + 8; o < post + TAKE_FREE_SPAN; o++) {
      if (bytesAt(img, o, [0x77, 0xfc, 0xcc, null, null, null, null, 0x90, 0x00]) && callAt(img, o + 9)?.to === events) calls.push(u32(img, o + 3));
    }
    if (calls.length !== 1) throw new Error(`${rule}: ${calls.length} publishes of HandleTarget through the module event post in the 0x${TAKE_FREE_SPAN.toString(16)} bytes after ${D(post)}, want one`);
    [event] = calls;
    for (let o = post - TAKE_FREE_SPAN; o < post; o++) if (bytesAt(img, o, [0xfa, 0x63, null, null, 0xa0, 0x00])) flagPk = img[o + 2] | img[o + 3] << 8;
    if (flagPk === null) throw new Error(`${rule}: no load and test of the packet's flag in the 0x${TAKE_FREE_SPAN.toString(16)} bytes before the publish ${D(post)}`);
  } else {
    const found = [];
    for (const [r, form, g] of FREE_HANDLE_FORMS) {
      const pub = [0x74 | r, 0xfc, 0xcc, ...le32(TAKE_FREE_E143.event), 0x90, 0x00];
      for (let o = img.indexOf(pub[0]); o >= 0; o = img.indexOf(pub[0], o + 1)) {
        if (!bytesAt(img, o, pub) || callAt(img, o + pub.length)?.to !== events) continue;
        const hs = [], gates = [], ld = 0x60 | g;
        for (let k = o - TAKE_FREE_BACK; k < o; k++) if (bytesAt(img, k, form)) hs.push(k);
        if (hs.length !== 1) continue;
        for (let k = o - TAKE_FREE_BACK; k < hs[0]; k++) {
          if (bytesAt(img, k, [0xfa, ld, null, null, 0xa0, 0x00])) gates.push(img[k + 2] | img[k + 3] << 8);
          if (bytesAt(img, k, [0xf8, ld, null, 0xa0, 0x00])) gates.push(img[k + 2]);
        }
        if (gates.length) found.push({ o, ht: img[hs[0] + (form[0] === 0xfa ? 2 : 1)], flag: gates.at(-1) });
      }
    }
    if (found.length !== 1) throw new Error(`${rule}: ${found.length} publishes of ${h8(TAKE_FREE_E143.event)} with a packet's HandleTarget and flag before them (${found.map(({ o }) => D(o)).join(', ')}), want one`);
    [{ ht, flag: flagPk }] = found;
    event = TAKE_FREE_E143.event;
  }
  let cp = at(TAKE_FREE_COPY_E143), src = null;
  if (cp === null) {
    const hits = FREE_COPY_STACK_TAILS.map((f) => oneAt(img, f, rule, 'copies of REC_MAIN\'s parameter block')).filter((o) => o !== null);
    if (hits.length !== 1) throw new Error(`${rule}: ${hits.length} copies of REC_MAIN's parameter block by the older form (E143 ${h8(TAKE_FREE_COPY_E143)} is not placed), want one`);
    cp = hits[0] + FREE_COPY_STACK_STORE;
  } else cp -= 0x50000000;
  const loop = cp - 10, body = cp - 6, by = body - 5, of = body - 9;
  // the copy's form: the packet's offset, the block's, the packet's register in FLAG's store, the block's and the packet's slots
  let dst, b = null, base = 0x73, block = null, packet = null, words = TAKE_FREE_WORDS;
  if (bytesAt(img, loop, FREE_COPY_TAIL)) {
    dst = img[loop + 1];
    b = img[loop - 2] === 0x21 ? img[loop - 1] : bytesAt(img, loop - 4, [0x95, null, 0xf1, 0x79]) ? img[loop - 3] : null;
  } else if (FREE_COPY_STACK_TAILS.some((f) => bytesAt(img, of, f))) {
    [block, packet, b, dst, words] = [img[of + 1], img[of + 3], img[of + 5], img[of + 7], img[of + FREE_COPY_STACK_WORDS]];
    base = 0x70;
  } else if (bytesAt(img, by, FREE_COPY_OLD_TAIL)) {
    dst = img[by + 4];
    base = 0x70;
    const set = [];
    for (let o = by - TAKE_FREE_BASE_SPAN; o < by; o++) if (img[o] === 0x95) for (let k = o + 2; k < by; k++) if (bytesAt(img, k, [0xf1, 0x79])) set.push(img[o + 1]);
    if (set.length === 1) [b] = set;
  } else throw new Error(`${rule}: REC_MAIN's parameter copy at ${D(cp)} is not a loop of a form known here`);
  if (b === null) throw new Error(`${rule}: REC_MAIN's parameter copy ${D(body)} has no source offset (\`add B,a1\` or \`mov B,a1; add a2,a1\`) before it`);
  // HandleTarget's source: the still handler's, or where there is none command 16's arm in the receive
  if (at(TAKE_FREE_HANDLE_E143) !== null) {
    const hd = place(TAKE_FREE_HANDLE_E143, 'REC_MAIN\'s still handler');
    if (!bytesAt(img, hd - 4, [0x9f, ht, 0xf1, 0x7b, 0xf8, 0x02, null, 0x63])) throw new Error(`${rule}: REC_MAIN's still handler at ${D(hd)} does not set HandleTarget +${ht} from a packet word`);
    src = img[hd + 2];
  } else {
    const arms = [];
    for (let o = cp; o < cp + TAKE_FREE_ARM_SPAN; o++) {
      if (!bytesAt(img, o, [0xa0, TAKE_FREE_E143.command, 0xc8, null])) continue;
      const arm = o + 2 + (img[o + 3] << 24 >> 24);
      for (const [form, s, h] of FREE_ARM_FORMS) if (bytesAt(img, arm, form) && img[arm + 1] === packet && img[arm + 3] === packet && img[arm + h] === ht) arms.push(img[arm + s]);
    }
    if (arms.length !== 1) throw new Error(`${rule}: ${arms.length} cases of command ${TAKE_FREE_E143.command} after REC_MAIN's parameter copy ${D(cp)} set HandleTarget +${ht} from a packet word (E143's still handler ${h8(TAKE_FREE_HANDLE_E143)} is not placed), want one`);
    [src] = arms;
  }
  if (src < dst || src >= dst + 4 * words || (src - dst) % 4) throw new Error(`${rule}: HandleTarget's source +${src} is not one of the copy's words +${dst}..`);
  // the block's offset behind the slot S on the stack: `mov (Q,sp),d0; add OFF,d0; mov d0,(S,sp)`, once before the copy
  const slotOf = (S) => {
    const got = [];
    for (let o = body - TAKE_FREE_SLOT_SPAN; o < body; o++) {
      if (bytesAt(img, o, [0x58, block, 0x28, null, 0x42, S])) got.push(img[o + 3]);
      if (bytesAt(img, o, [0x58, block, 0xfa, 0xc0, null, null, 0x42, S])) got.push(img[o + 4] | img[o + 5] << 8);
    }
    return got.length === 1 ? got[0] : null;
  };
  const stores = [];
  const store = flagPk > 127 ? [0xfa, base, flagPk & 0xff, flagPk >> 8] : [0xf8, base, flagPk];
  for (let o = cp; o < cp + TAKE_FREE_COPY_SPAN; o++) {
    if (!bytesAt(img, o, store)) continue;
    if (block !== null) { stores.push(bytesAt(img, o - 6, [0x5c, null, 0xf0, 0x60, 0x5c, packet]) ? slotOf(img[o - 5]) : null); continue; }
    const r = [6, 5, 4, 3].map((k) => o - k).filter((k) => img[k] === 0xf8 && (img[k + 1] & 0xfc) === 0x60);
    stores.push(r.length ? img[r.at(-1) + 2] : null);
  }
  if (stores.length !== 1 || stores[0] === null) throw new Error(`${rule}: ${stores.length} stores of the packet's +${flagPk} after REC_MAIN's parameter copy ${D(cp)}${stores.length === 1 ? ' with no parameter load before it' : ''}, want one`);
  return { command: TAKE_FREE_E143.command, handle_at: b + src - dst, flag_at: stores[0], event };
}

// REC_MAIN's receive as S-RECREQ runs it for an HDR merge's request (fact 'rec_request', src/lab/rec.mjs
// request_packet; docs/hle-gaps/4.3.md 4.3.79): the function that holds the parameter copy takeFree reads
// (TAKE_FREE_COPY_E143), called with a0 the packet and d0 the wait. D on E143, E146 and E147: it opens with the receive
// of the 16-byte message {reply queue, token, command, parameter block} from REC_EXEC_MAIN's queue to its stack, `mov
// d0,(4,sp); mov N,d0; mov d0,(8,sp); movhu (QUEUE),d0; mov a0,a3; mov sp,a0; mov a0,d2; add 48,d2; exth d0; mov d2,a0;
// mov 16,d1; mov NAME,a1; call RECEIVE`, then `cmp 0,d0; beq` (E143 0x50539b9c..0x50539bc3, E146 0x50517142, E147
// 0x5052622a). Returns {build: the function, receive: RECEIVE, back: the call's return}; throws where the copy lies in
// no one function or the opening is another
const REC_REQUEST_SPAN = 0x200, REC_REQUEST_CALL = 30;
const REC_REQUEST_FORM = [0x42, 0x04, 0x2c, null, null, 0x42, 0x08, 0xfc, 0xac, null, null, null, null, 0x93, 0x3c, 0xf1, 0xd2, 0x2a, 0x30, 0x18,
  0xf1, 0xe8, 0x85, 0x10, 0xfc, 0xdd, null, null, null, null];
export function recRequest(img, at) {
  const rule = 'recRequest', D = (o) => h8(0x50000000 + o), p = at(TAKE_FREE_COPY_E143);
  if (p === null) throw new Error(`${rule}: REC_MAIN's parameter copy (E143 ${h8(TAKE_FREE_COPY_E143)}) is not placed`);
  const copy = p - 0x50000000, e = entryOf(img, copy, REC_REQUEST_SPAN);
  if (e === undefined) throw new Error(`${rule}: no called function runs to REC_MAIN's parameter copy ${D(copy)}`);
  const c = callAt(img, e + REC_REQUEST_CALL), back = e + REC_REQUEST_CALL + (c?.len ?? 0);
  if (!bytesAt(img, e, REC_REQUEST_FORM) || !c || !bytesAt(img, back, [0xa0, 0x00, 0xc8])) throw new Error(`${rule}: REC_MAIN's function at ${D(e)} does not open with E143's receive`);
  return { build: 0x50000000 + e, receive: 0x50000000 + c.to, back: 0x50000000 + back };
}

// TAKE's exposure for a still's record as S-EXIFPRM gives it (fact 'take_exposure', src/lab/rec.mjs; docs/hle-gaps/4.3a.md
// 4.3.13), read where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; the single still's TAKE_MAIN
// states in order are StlRdy1, StlRdy2 and StlTake (the state table as takeRequests reads it, by name):
// - record {size, fill, flags, reads}: StlRdy1's entry takes an exposure record from TAKE's ring and fills it, `call G;
//   mov (P),a1; [mov F,d0;] mov a0,(60,a1); mov (P),a1; mov (60,a1),a0; call FILL` (0x503b12d5..0x503b12f4; P the word
//   that holds the take-picture request's packet, whose +60 keeps the record): size the ring's slot, G's `udfu01
//   N,d0` (96, 0x503baec2); fill FILL (0x503bf619) and flags F, the still's (0x40000000), or null where the call
//   passes none (E146, E147: their fill takes the record alone, X); reads, FILL's reads of the settings store into the
//   record, [id, offset] of each `mov ID,d0; mov 0,a0; clr d1; call S; movhu d0,(OFF,a2)` in its first
//   TAKE_EXP_FILL_SPAN bytes, which must hold the shutter's and the aperture's (41002 at +6, 41018 at +10)
// - range {fn, low, high}: StlRdy2's shot-record fill (0x503bba51) copies TAKE_EXPOSE's shutter range into the
//   record, `mov (4,sp),a0; mov (4,sp),a1; add LOW,a0; add HIGH,a1; call R` (0x503bbf75: 38166, 38168, R 0x50599812,
//   two halfword copies `movhu (W),d0; movhu d0,(a0); movhu (W2),d0; movhu d0,(a1); retf`), in the TAKE_RANGE_SPAN
//   bytes after its bracket's settings read (TAKE_FILL_E143, recImage's take); the EXIF set clamps Tv to it
//   (0x505735d4 from 0x50573517, I for the names)
// - copy [[from, to]]: StlTake's takepic copies the record into the shot's record (TAKE_COPY_E143, 0x503bcdac):
//   `movhu (6,a3),d0; mov TV,a0; add d2,a0; mov a0,(16,sp); movhu d0,(a0); movhu (8,a3),d0; mov d2,a0; movhu
//   d0,(B,a0); movhu (10,a3),d0; clr d1; movhu d0,(AV,a0)` (+6 to 38164, +8 to 38172, +10 to 38178), then `mov
//   (12,sp),d0; add N,a3` and `mov a3,(8,sp); mov a3,a0; movhu (a0),d3; movhu (D1,a0),d0; mov d0,a3; movhu (D2,a0),d0;
//   mov d2,a0; movhu d0,(28,sp); movhu d3,(X,a0); mov a3,d0; movhu d0,(Y,a0); movhu (28,sp),d0; movhu d0,(Z,a0)`
//   (0x503bce15: N 56, +56 to 38170, +60 to 38180, +58 to 38176)
// The offsets read are the instructions' displacements (none is assumed). Throws where a form is missing or found twice
const TAKE_EXP_SPAN = 0x600, TAKE_EXP_FILL_SPAN = 0x140, TAKE_RANGE_SPAN = 0x400, TAKE_COPY_SPAN = 0x80, TAKE_RING_SPAN = 0x20;
const TAKE_EXP_STATE = 'StlRdy1', TAKE_EXP_TV = 41002, TAKE_EXP_AV = 41018;
const EXP_COPY_FORM = [0xf8, 0x63, null, 0x24, null, null, 0xf1, 0x68, 0x43, 0x10, 0xf0, 0x70, 0xf8, 0x63, null, 0xf1, 0xe8, 0xfc, 0x70,
  null, null, null, null, 0xf8, 0x63, null, 0x04, 0xfc, 0x70, null, null, null, null];
const EXP_COPY_TAIL = [0x4f, 0x08, 0x9c, 0xf0, 0x6c, 0xf8, 0x60, null, 0xf1, 0xe3, 0xf8, 0x60, null, 0xf1, 0xe8, 0xf8, 0x93, 0x1c,
  0xfc, 0x7c, null, null, null, null, 0xf1, 0xdc, 0xfc, 0x70, null, null, null, null, 0xf8, 0xbc, 0x1c, 0xfc, 0x70, null, null, null, null];
const EXP_RANGE_FORM = [0x5c, 0x04, 0x5d, 0x04, 0xfc, 0xd0, null, null, null, null, 0xfc, 0xd1, null, null, null, null, 0xdd];
const EXP_RANGE_COPY = [0xfc, 0xac, null, null, null, null, 0xf0, 0x70, 0xfc, 0xac, null, null, null, null, 0xf0, 0x71, 0xde, 0x00, 0x00];
export function takeExposure(img, at) {
  const rule = 'takeExposure', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  // StlRdy1's entry, from TAKE_MAIN's state table
  const main = place(TAKE_MAIN_E143, 'TAKE_MAIN\'s loop');
  if (!bytesAt(img, main, MAIN_FORM)) throw new Error(`${rule}: TAKE_MAIN's loop at ${D(main)} is not E143's form`);
  const table = u32(img, main + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const n = [...Array(TAKE_STATES).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === TAKE_EXP_STATE);
  if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${TAKE_EXP_STATE} in TAKE_MAIN's table ${h8(table + base)}, want one`);
  const entry = u32(img, table + TAKE_STATE_BYTES * n[0] + 8) - base;
  // its record: the ring's getter, the packet word's keep of the record at +60 and the fill's call, with or without
  // the flags' `mov imm32,d0`
  const sites = [];
  for (let o = img.indexOf(0xdd, entry); o >= 0 && o < entry + TAKE_EXP_SPAN; o = img.indexOf(0xdd, o + 1)) {
    if (!bytesAt(img, o + 7, [0xfc, 0xa1])) continue;
    const P = u32(img, o + 9), flagged = bytesAt(img, o + 13, [0xfc, 0xcc]), k = o + 13 + (flagged ? 6 : 0);
    if (bytesAt(img, k, [0xf8, 0x31, 0x3c, 0xfc, 0xa1, ...le32(P), 0xf8, 0x21, 0x3c, 0xdd])) sites.push({ o, getter: callAt(img, o).to, flags: flagged ? u32(img, o + 15) : null, fill: callAt(img, k + 12).to });
  }
  if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} exposure-record fills in ${TAKE_EXP_STATE}'s entry ${D(entry)}, want one`);
  const [{ getter, flags, fill }] = sites;
  const ring = oneAt(img, [0xf9, 0x14], rule, 'slot strides in the ring\'s getter', getter, getter + TAKE_RING_SPAN);
  if (ring === null) throw new Error(`${rule}: the exposure ring's getter ${D(getter)} has no slot stride`);
  const reads = [];
  for (let o = img.indexOf(0xfc, fill); o >= 0 && o < fill + TAKE_EXP_FILL_SPAN; o = img.indexOf(0xfc, o + 1)) {
    if (img[o + 1] === 0xcc && bytesAt(img, o + 6, [0x90, 0x00, 0x04, 0xdd]) && bytesAt(img, o + 16, [0xf8, 0x72])) reads.push([u32(img, o + 2), img[o + 18]]);
  }
  for (const [id, what] of [[TAKE_EXP_TV, 'shutter'], [TAKE_EXP_AV, 'aperture']]) {
    if (reads.filter(([r]) => r === id).length !== 1) throw new Error(`${rule}: the exposure record's fill ${D(fill)} reads the ${what}'s setting ${id} ${reads.filter(([r]) => r === id).length} times, want once`);
  }
  // the shot-record fill's copy of TAKE_EXPOSE's shutter range
  const fillAt = place(TAKE_FILL_E143, 'the shot-record fill\'s bracket read');
  const rg = oneAt(img, EXP_RANGE_FORM, rule, 'shutter range copies', fillAt, fillAt + TAKE_RANGE_SPAN);
  if (rg === null) throw new Error(`${rule}: no shutter range copy in the ${TAKE_RANGE_SPAN} bytes after the shot-record fill's ${D(fillAt)}`);
  const rangeFn = callAt(img, rg + 16).to;
  if (!bytesAt(img, rangeFn, EXP_RANGE_COPY)) throw new Error(`${rule}: the shutter range's copy ${D(rangeFn)} is not two halfword copies`);
  // takepic's copy
  const cp = place(TAKE_COPY_E143, 'takepic\'s copy');
  if (!bytesAt(img, cp, EXP_COPY_FORM)) throw new Error(`${rule}: takepic's copy at ${D(cp)} is not E143's form`);
  const add = oneAt(img, [0x58, 0x0c, 0x23], rule, 'record steps after takepic\'s copy', cp + EXP_COPY_FORM.length, cp + EXP_COPY_FORM.length + TAKE_RING_SPAN);
  const tail = oneAt(img, EXP_COPY_TAIL, rule, 'second copies in takepic', cp, cp + TAKE_COPY_SPAN + EXP_COPY_TAIL.length);
  if (add === null || tail === null) throw new Error(`${rule}: takepic's copy at ${D(cp)} has no ${add === null ? 'record step' : 'second copy'}`);
  const N = img[add + 3];
  return {
    record: { size: img[ring + 2], fill: 0x50000000 + fill, flags, reads },
    range: { fn: 0x50000000 + rangeFn, low: u32(img, rg + 6), high: u32(img, rg + 12) },
    copy: [[img[cp + 2], u16(cp + 4)], [img[cp + 14], u32(img, cp + 19)], [img[cp + 25], u32(img, cp + 29)],
      [N, u32(img, tail + 20)], [N + img[tail + 7], u32(img, tail + 28)], [N + img[tail + 12], u32(img, tail + 37)]],
  };
}

// TAKE's shot for a still as H-SHOTALLOC allocates it (fact 'take_shot', src/lab/rec.mjs; hle-gaps/4.3a.md 4.3.13),
// read where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged (E146's and E147's callers, intake
// and still states read against E143's: docs/hle-gaps/4.3a.md 4.3.13). A normal still's shot is not
// TAKE_MAIN's to allocate: its still states allocate one only under TAKE context bytes of other modes (StlRdy1
// 0x503b1365 kind 8, 0x503b1341, 0x503b1391), and keep the take-picture request's own id, the packet's +0, which
// api_rec's takePicture (0x5040ee43) stores from its second argument. The id is the take buffer the application's
// CapBuf_TakeBuff allocates through api_rec before the request and frees through it afterwards:
// - alloc, kind, take.alloc: api_rec's allocation (API 0x20019, the one function that opens `mov 0x20019,d0; call`, its
//   API trace's entry; 0x5040f43a, called by CapBuf_TakeBuff's 0x50b87891 alone, D). In its first TAKE_SHOT_SPAN bytes
//   `mov ID,d0; mov 0,a0; clr d1; call S; cmp V,d0; bne; mov 1,d0; bra; clr d0; call ALLOC` (0x5040f469): TAKE's
//   allocation ALLOC (0x503af59e) with the kind 1 where the setting ID (49698) reads V (2), else 0; it answers the
//   shot's id in d0, 0 where TAKE's allocation gave none (255). kind {setting, value}
// - free, take.free: api_rec's free (API 0x2001a, `mov d0,d2; mov 0x2001a,d0; call`; 0x5040f52e, CapBuf_TakeBuff's
//   0x50b84bb8 and 0x50b875c4 among its four callers), which hands its d0 to TAKE's free, `mov d2,d0; call FREE,[d2],28`
//   (0x5040f57c: 0x503af80b)
// - record {fn, table, entry, ids, flag, at}: TAKE's lookup of a shot's record by its id (0x503afc3e; REC's and TAKE's
//   own, takepic's 0x503bcd64 and the shot-record fill's 0x503bba54 among its callers), the one `mov d0,d1; asl K,d1;
//   mov d1,a0; add TABLE,a0; movhu (a0),d1; btst 4,d1; bne` of the image (0x503afc46: the entry's flags, bit 4 the
//   record's) whose branch goes to `mov (AT,a0),a0; ret [],24` and which follows the id's range test `cmp 1,d0; bcs;
//   cmp IDS,d0; bcc` (IDS an imm8 or an imm16: E146's 233): entry 1 << K bytes (32), ids IDS (116: the ids 1..115;
//   E146 233, E147 110), flag 4, at AT (20, the record's address). X: the allocation leaves the entry's flags 0x7d on
//   the three with the lab's settings (the Bayer and thumbnail handles, the record, and the buffers of the flags 8,
//   0x10, 0x20 and 0x40), and the free 0
// On the bodies before the OM-1 (docs/model-survey.md finding 192; D on E144 0x5029b9cb, E148 0x5029b573, E139
// 0x50296571) the lookup multiplies, `udfu01 SIZE,d1` in place of `asl K,d1`: entry SIZE (20), at 12. On E125, E130,
// E133, E129, E132 and E145 (finding 198; D) each branch of the kind's choice traces its call first, `mov d3,d0; clr d1;
// mov 1|2,a0; call` (E125 0x502fbca9 and 0x502fbcb8, E129 0x502bd3f9: SHOT_KIND_TRACED), and E130, E133, E129 and E132
// have other stack frames (the free's and the lookup's last bytes, left open)
// On E118 and E120 api_rec does not trace its APIs' numbers (finding 216; D): the allocation (E118 0x502c36eb, E120
// 0x502b8399) opens with its own trace, SHOT_BARE_HEAD, before the kind's setting, and the free is the function after
// it (0x502c3738, 0x502b83e6), `mov d0,d2` and the same (shotApiBare)
// Throws where a form is missing or found twice
const TAKE_SHOT_SPAN = 0x60, API_SHOT_ALLOC = 0x20019, API_SHOT_FREE = 0x2001A;
const SHOT_KIND_FORM = [0xfc, 0xcc, null, null, null, null, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, 0x00, 0x04, 0xa0, null, 0xc9, 0x06, 0x80, 0x01,
  0xca, 0x03, 0x00, 0xdd];
const SHOT_KIND_CALL = (n) => [0x8c, 0x04, 0x90, n, 0xdd, null, null, null, null, null, null];
const SHOT_KIND_TRACED = [...SHOT_KIND_FORM.slice(0, 19), 0x11, ...SHOT_KIND_CALL(1), 0x80, 0x01, 0xca, 0x0e, ...SHOT_KIND_CALL(2), 0x00, 0xdd];
const SHOT_FREE_FORM = [0x88, 0xdd, null, null, null, null, 0x80, null];
const SHOT_LOOK_FORM = [0x81, 0xf8, 0xc1, null, 0xf1, 0xe4, 0xfc, 0xd0, null, null, null, null, 0xf0, 0x64, 0xf8, 0xed, 0x04, 0xc9];
const SHOT_LOOK_OLD_FORM = [0x81, 0xf9, 0x15, ...SHOT_LOOK_FORM.slice(3)];
const SHOT_LOOK_END = [0xf8, 0x20, null, 0xdf, 0x00, null];
const SHOT_BARE_HEAD = [0x80, 0x01, 0xfc, 0xdc, null, null, null, null, 0xdd, null, null, null, null, null, null];
// {alloc, free} of the untraced form, or null where the kind's selection does not follow that head
function shotApiBare(img, rule) {
  const kind = oneAt(img, [...SHOT_BARE_HEAD, ...SHOT_KIND_FORM], rule, 'untraced allocations of a take buffer');
  if (kind === null) return null;
  const free = oneAt(img, [0xdf, null, null, 0x82, ...SHOT_BARE_HEAD], rule, 'frees after the untraced allocation', kind, kind + TAKE_SHOT_SPAN + SHOT_BARE_HEAD.length);
  if (free === null) throw new Error(`${rule}: no free of a take buffer follows the untraced allocation ${h8(0x50000000 + kind)}`);
  return { alloc: kind, free: free + 3 };
}
export function takeShot(img) {
  const rule = 'takeShot', D = (o) => h8(0x50000000 + o);
  const api = (id, head, what) => {
    const o = oneAt(img, [...head, 0xfc, 0xcc, ...le32(id), 0xdd], rule, `${what} (API ${h8(id)})`);
    if (o === null) throw new Error(`${rule}: no ${what} (API ${h8(id)}: no function opens with its trace's entry)`);
    return o;
  };
  const bare = shotApiBare(img, rule), alloc = bare?.alloc ?? api(API_SHOT_ALLOC, [], 'api_rec allocations of a take buffer'), free = bare?.free ?? api(API_SHOT_FREE, [0x82], 'api_rec frees of a take buffer');
  const kinds = [SHOT_KIND_FORM, SHOT_KIND_TRACED].map((f) => [oneAt(img, f, rule, 'kind selections in the allocation', alloc, alloc + TAKE_SHOT_SPAN + f.length), f.length - 1]);
  const [kind, give] = kinds.find(([o]) => o !== null) ?? [null];
  if (kind === null) throw new Error(`${rule}: api_rec's allocation ${D(alloc)} selects no kind by a setting in its first 0x${TAKE_SHOT_SPAN.toString(16)} bytes`);
  const hand = oneAt(img, SHOT_FREE_FORM, rule, 'calls of TAKE\'s free in the free', free, free + TAKE_SHOT_SPAN + SHOT_FREE_FORM.length);
  if (hand === null) throw new Error(`${rule}: api_rec's free ${D(free)} hands its id to no free in its first 0x${TAKE_SHOT_SPAN.toString(16)} bytes`);
  const shift = oneAt(img, SHOT_LOOK_FORM, rule, 'lookups of a shot\'s record'), look = shift ?? oneAt(img, SHOT_LOOK_OLD_FORM, rule, 'lookups of a shot\'s record');
  if (look === null) throw new Error(`${rule}: no lookup of a shot's record by the entry's bit 4`);
  const end = look + 17 + (img[look + 18] << 24 >> 24);
  if (!bytesAt(img, end, SHOT_LOOK_END)) throw new Error(`${rule}: the record lookup ${D(look)} does not end with the record's load and return at ${D(end)}`);
  // the id's range test before it: cmp 1,d0; bcs; cmp IDS,d0 (imm8 or imm16); bcc
  const wide = bytesAt(img, look - 6, [0xfa, 0xc8]), head = look - (wide ? 10 : 8);
  if (img[look - 2] !== 0xc6 || !bytesAt(img, head, [0xa0, 0x01, 0xc4]) || !(wide || img[look - 4] === 0xa0)) throw new Error(`${rule}: the record lookup ${D(look)} has no id range test before it`);
  return {
    alloc: 0x50000000 + alloc, free: 0x50000000 + free, kind: { setting: u32(img, kind + 2), value: img[kind + 17] },
    take: { alloc: 0x50000000 + callAt(img, kind + give).to, free: 0x50000000 + callAt(img, hand + 1).to },
    record: { fn: 0x50000000 + head, table: u32(img, look + 8), entry: shift === null ? img[look + 3] : 1 << img[look + 3], ids: wide ? img[look - 4] | img[look - 3] << 8 : img[look - 3], flag: img[look + 16], at: img[end + 2] },
  };
}

// SERV_MAIN, the AF module's event service (fact 'serv_main', H-SERVSTART in src/lab/play.mjs), on a body that has no
// serv_main in src/fw/models.mjs: its init clears eight subscriber words and their count, a byte, and its static task's
// code follows it: E143's instructions (0x509b2281 and 0x509b229f) at E144 0x50779b3f and 0x50779b5d, E139 0x50740f8c
// and 0x50740faa (D). Returns {init, task}, or undefined where not one place has the form
const SERV_INIT = [0x00, 0x04, 0xfc, 0xdc, null, null, null, null, 0xdb, 0x1c, 0x54, 0x08, 0xf3, 0x60, 0x44, 0x84, 0x1d, 0xa5, 0x08, 0xd0,
  0x00, 0xfc, 0x82, null, null, null, null, 0xde, 0x80, 0x04, 0xcf, 0xf0, 0xf8, 0xfe, 0xcc, 0x3c, 0x20, 0x10, 0x43, 0x0c, 0x3f, 0x23, 0x14],
  SERV_TASK_AT = 0x1E;
export function servMain(img) {
  const hits = [];
  for (let p = img.indexOf(SERV_INIT[2]); p >= 0; p = img.indexOf(SERV_INIT[2], p + 1)) if (p >= 2 && bytesAt(img, p - 2, SERV_INIT)) hits.push(p - 2);
  return hits.length === 1 ? { init: 0x50000000 + hits[0], task: 0x50000000 + hits[0] + SERV_TASK_AT } : undefined;
}

// TAKE's protocol on a body before the OM-1 (docs/model-survey.md finding 192): the five parts S-TAKERDY, S-TAKEPIC,
// S-TAKECMPL, S-AFRESULT and S-TAKEFREE need together, {take_requests, take_complete, af_result, take_free, take_shot},
// or {skip: the first rule's reason}. One of them alone would leave the sequence waiting in another phase, so it is all
// or none. X, test_facts.mjs: read on the thirteen of them but E118, E120 and E122
export function takeProtocol(img, at, qewr) {
  try {
    return { take_requests: takeRequests(img, at, qewr), take_complete: takeComplete(img, at), af_result: afResult(img, at), take_free: takeFree(img, at), take_shot: takeShot(img) };
  } catch (e) {
    if (!/^(takeRequests|takeComplete|afResult|takeFree|takeShot): /.test(e.message)) throw e;
    return { skip: e.message };
  }
}

// TAKE's own fills of a still's shot as H-TAKEFILLS runs them (fact 'take_fills', src/lab/rec.mjs; hle-gaps/4.3a.md
// 4.3.13), read where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; the still states by name in
// TAKE_MAIN's state table (as takeExposure reads it), each fill a function of TAKE's context and the take-picture
// request's packet or its shot id:
// - context, packet: TAKE's context (StlTake's entry opens with `mov CTX,a2`, 0x503b1e3f: 0x62a4a358) and the word
//   that holds the packet (P, 0x62a4a350), the same in each of StlTake's three fill calls, StlRdy2's shot-record fill
//   call and Standby's store `mov d2,(P)` (0x503b0af3)
// - mode {build, bytes, copy, record, standby}: RdyStart's entry builds the Rdy states' mode bytes, `mov a2,a0; mov
//   BYTES,a1; call BUILD` (0x503c27be: 0x503c28c7 on 0x62a4ce68, a0 the request); RdyFcsTake's exit copies them into
//   the record it hands Standby, the one function that opens `movhu (BYTES),d0; movhu d0,(REC)` (0x503c4509: REC
//   0x62a4ce80; E146 and E147 put REC 26 bytes on, X); Standby's entry (STANDBY, 0x503b09dd) takes {packet, REC} by
//   d1, `movm [d2,a2],(sp); add -4,sp; mov d1,a1; mov (a1),a2; mov (4,a1),a1` (a function reached by `calls` from
//   TAKE_MAIN's table), and copies the record into TAKE's context (0x503b09e4..0x503b0af1)
// - ring {get, free}: the exposure ring's getter (takeExposure's G, the call before `mov (P),a1; [mov F,d0;] mov
//   a0,(60,a1)`, 0x503baeb6; its first `movbu (IDX),d0`) and its
//   free, the one function `clr d0; movbu d0,(92,a0); movbu (93,a0),d0; movbu d0,(IDX); retf` (0x503baf23, StlEnd's)
// - record {fn, modes}: StlRdy2's shot-record fill, `mov (P),a1; movbu (B1),d3; mov (a1),d0; mov d3,a0; movbu (B2),d1;
//   call FN` (0x503b14fa: 0x503bba51 with the shot's id and the context bytes 0x62a4b190 and 0x62a4b1bc)
// - take {capture, key, count, after}: StlTake's entry's three calls `mov (P),a0; mov (a0),d0; mov a2,a0; call F`, in
//   order its capture fill (0x503b22dc: 0x503bcaa2, the clock read into the record's +37800 among them), the shot's
//   key (0x503b23dc: 0x503baa2d) and its fill after the key (0x503b240b: 0x503bc4fe); after the key's call, `movhu
//   (C),d1; inc d1; movhu d1,(C)` steps the frame count C (0x503b23e3: 0x62a4af68, the context's +3088)
// - pic {fn, mode, af, crop, lens, third}: takepic and the lens fill, the two functions called `mov CTX,a0; mov (P),a1;
//   clr d0; call F` (StlTake's registered function 0x503b2e60 and its reply 37's 0x503b6be2, the only two): takepic
//   (0x503bcd51) the one whose code holds takeExposure's copy (placed, TAKE_COPY_E143) within TAKE_COPY_SPAN of its
//   entry, opening `mov d0,(4,sp); mov a0,(12,sp); movbu (MODE,a0),d0` (MODE the context's mode byte +3122, Standby's
//   copy of the mode record's +13; E146 and E147 +3324, X), with the one call of the AF maker-note fill (AF, placed,
//   AF_MKNT_E143: 0x509b08f0 from 0x503bceee) within TAKE_PIC_SPAN; AF opens `mov a0,a3; call F2` and F2's first two
//   `mov N,a0; add a2,a0` are the record's crop areas (crop: +40858, +40866; E146 +40312, +40320, E147 +40576,
//   +40584); the lens fill (0x503bd137) the other, reading settings 22257, 22289 and 22305 (`mov ID,d0`, imm16) in
//   that order within TAKE_LENS_SPAN; and TAKE's third fill (third, 0x503bd1fa), the one call of a function object's
//   `mov (4,a3),a2; mov (a2),d0; mov (8,a2),d1; mov d0,a0; mov (4,a2),a1; mov d1,d0; call T` (0x503b7e32), which
//   calls the EXIF set (exif.set, recFile's) once within TAKE_PIC_SPAN (0x503bd48e)
// - strobe {request, at, status, decision, props: {fill, table, count}} (2026-11-22, H-TAKEFILLS' strobe request and
//   H-STBPROP): StlRdy1's request to the strobe sequence, the one call `mov (P),a1; mov a3,a0; call REQ` in StlRdy1's
//   code (0x503b1396: 0x503b8126, StlRdy1's function's last call), REQ opening `mov a1,d3; mov a0,a2; mov AT,a3; add
//   a0,a3; mov a3,a0; mov a2,a1; mov d3,d0; clr d1` (AT the exposure request's offset in TAKE's context, +3144; E146
//   and E147 +3348, X), then its build call, `mov a3,a0`, the strobe sequence's still decision (DECISION,
//   0x501bc976) and `movhu d0,(STATUS,a2)` (the decision's status, +3140; E146 and E147 +3344); the decision's one
//   call of the strobe module's property read within TAKE_STB_SPAN (0x501bca10: 0x501c20e0, opening `cmp COUNT,d0;
//   bge; mov d0,d1; asl 3,d1; mov d1,a0; add TABLE,a0`: TABLE 0x60350410, rows of 8 bytes {id, size, pointer},
//   COUNT 122); and the module's fill of the table's pointers (fill, 0x501c20b0, the strobe module's boot init's call
//   at 0x501c225c), the one function `mov d0,d3; clr d2; mov TABLE,a2; movhu (a2),d0; call; mov a0,(4,a2); inc d2;
//   add 8,a2; cmp COUNT,d2`
// Throws where a form is missing or found twice
const TAKE_FILL_SPAN = 0x800, TAKE_CTX_SPAN = 0x80, TAKE_COUNT_SPAN = 0x20, TAKE_PIC_SPAN = 0x400, TAKE_LENS_SPAN = 0x60, TAKE_STB_SPAN = 0x100;
const STB_REQUEST_FORM = [0xf1, 0xd7, 0x92, 0x27, null, null, 0xf1, 0x73, 0x9c, 0x99, 0x8c, 0x04];
const TAKE_THIRD_CALL = [0xf8, 0x2b, 0x04, 0x72, 0xf8, 0x06, 0x08, 0xf1, 0xe0, 0xf8, 0x26, 0x04, 0x84];
const TAKE_LENS_IDS = [22257, 22289, 22305];
const STANDBY_FORM = [0xcf, 0xa0, 0xf8, 0xfe, 0xfc, 0xf1, 0xe5, 0xf0, 0x09, 0xf8, 0x25, 0x04];
export function takeFills(img, at, exif) {
  const rule = 'takeFills', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const main = at(TAKE_MAIN_E143);
  if (main === null) throw new Error(`${rule}: TAKE_MAIN's loop (E143 ${h8(TAKE_MAIN_E143)}) is not placed`);
  if (!bytesAt(img, main - 0x50000000, MAIN_FORM)) throw new Error(`${rule}: TAKE_MAIN's loop at ${h8(main)} is not E143's form`);
  const table = u32(img, main - 0x50000000 + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const entry = (name) => {
    const n = [...Array(TAKE_STATES).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === name);
    if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${name} in TAKE_MAIN's table ${h8(table + base)}, want one`);
    return u32(img, table + TAKE_STATE_BYTES * n[0] + 8) - base;
  };
  const all = (pat, from, to) => { const out = []; for (let o = img.indexOf(pat[0], from); o >= 0 && o + pat.length <= to; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) out.push(o); return out; };
  // StlTake: its context and its three fill calls through P
  const st = entry('StlTake');
  const cx = oneAt(img, [0xfc, 0xde], rule, 'context loads in StlTake\'s entry', st, st + TAKE_CTX_SPAN);
  if (cx === null) throw new Error(`${rule}: StlTake's entry ${D(st)} loads no context into a2`);
  const context = u32(img, cx + 2);
  const calls = all([0xfc, 0xa0, null, null, null, null, 0x70, 0x98], st, st + TAKE_FILL_SPAN).filter((o) => callAt(img, o + 8));
  if (calls.length !== 3) throw new Error(`${rule}: StlTake's entry ${D(st)} makes ${calls.length} fill calls with the packet's id and the context, want 3`);
  const packet = u32(img, calls[0] + 2);
  if (calls.some((o) => u32(img, o + 2) !== packet)) throw new Error(`${rule}: StlTake's fill calls read the packet from ${calls.map((o) => h8(u32(img, o + 2))).join(', ')}`);
  const [capture, key, after] = calls.map((o) => callAt(img, o + 8).to);
  const kc = calls[1] + 8 + callAt(img, calls[1] + 8).len;
  const cnt = oneAt(img, [0xfc, 0xad, null, null, null, null, 0x44, 0xfc, 0x87], rule, 'frame count steps after the key', kc, kc + TAKE_COUNT_SPAN);
  if (cnt === null || u32(img, cnt + 2) !== u32(img, cnt + 9)) throw new Error(`${rule}: no step of the frame count after the key's call ${D(calls[1])}`);
  // StlRdy2's shot-record fill
  const s2 = entry('StlRdy2');
  const rf = oneAt(img, [0xfc, 0xa1, ...le32(packet), 0xfc, 0xab, null, null, null, null, 0x71, 0xf1, 0xec, 0xfc, 0xa9], rule, 'shot-record fill calls in StlRdy2\'s entry', s2, s2 + TAKE_FILL_SPAN);
  if (rf === null || !callAt(img, rf + 21)) throw new Error(`${rule}: StlRdy2's entry ${D(s2)} makes no shot-record fill call through ${h8(packet)}`);
  // the mode bytes: RdyStart's builder, RdyFcsTake's copy, Standby's entry
  const rs = entry('RdyStart');
  const bd = all([0x98, 0xfc, 0xdd], rs, rs + TAKE_FILL_SPAN).filter((o) => callAt(img, o + 7));
  if (bd.length !== 1) throw new Error(`${rule}: RdyStart's entry ${D(rs)} makes ${bd.length} calls with the request and a mode block, want 1`);
  const bytes = u32(img, bd[0] + 3);
  const cp = oneAt(img, [0xfc, 0xac, ...le32(bytes), 0xfc, 0x83], rule, 'copies of the mode bytes');
  if (cp === null) throw new Error(`${rule}: no copy of the mode bytes ${h8(bytes)}`);
  const sb = entry('Standby');
  if (!bytesAt(img, sb, STANDBY_FORM)) throw new Error(`${rule}: Standby's entry ${D(sb)} does not take {packet, record} by d1`);
  if (all([0xfc, 0x89, ...le32(packet)], sb, sb + TAKE_FILL_SPAN).length !== 1) throw new Error(`${rule}: Standby's entry ${D(sb)} does not store the packet word ${h8(packet)} once`);
  // the exposure ring's getter (StlRdy1's, as takeExposure reads it) and its free
  const s1 = entry('StlRdy1');
  const gs = all([0xfc, 0xa1, ...le32(packet)], s1, s1 + TAKE_EXP_SPAN).map((o) => o - 7)
    .filter((o) => img[o] === 0xdd && bytesAt(img, o + 13 + (bytesAt(img, o + 13, [0xfc, 0xcc]) ? 6 : 0), [0xf8, 0x31, 0x3c]));
  if (gs.length !== 1) throw new Error(`${rule}: StlRdy1's entry ${D(s1)} has ${gs.length} ring getter calls before its packet keep, want 1`);
  const get = callAt(img, gs[0]).to;
  if (!bytesAt(img, get, [0xfc, 0xa8])) throw new Error(`${rule}: the ring's getter ${D(get)} does not open with its index read`);
  const idx = u32(img, get + 2);
  const fr = oneAt(img, [0x00, 0xf8, 0x50, 0x5c, 0xf8, 0x40, 0x5d, 0xfc, 0x82, ...le32(idx), 0xde, 0x00, 0x00], rule, 'frees of the ring\'s slots');
  if (fr === null) throw new Error(`${rule}: no free of the ring's slots by its index ${h8(idx)}`);
  // takepic, the lens fill and the third fill
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const callsTo = (from, to, target) => { const out = []; for (let o = from; o < to; o++) if ((img[o] === 0xdd || img[o] === 0xcd) && callAt(img, o).to === target) out.push(o); return out; };
  const pics = all([0xfc, 0xdc, ...le32(context), 0xfc, 0xa1, ...le32(packet), 0x00], 0, img.length).filter((o) => img[o + 13] === 0xdd || img[o + 13] === 0xcd);
  if (pics.length !== 2) throw new Error(`${rule}: ${pics.length} calls with TAKE's context and the packet word's packet (${pics.map(D).join(', ')}), want 2`);
  const copyAt = place(TAKE_COPY_E143, 'takepic\'s copy'), afAt = place(AF_MKNT_E143, 'the AF maker-note fill');
  const holds = (t) => copyAt - t >= 0 && copyAt - t < TAKE_COPY_SPAN, fns = pics.map((o) => callAt(img, o + 13).to);
  const pic = fns.find(holds), lens = fns.find((t) => !holds(t));
  if (pic === undefined || lens === undefined) throw new Error(`${rule}: ${fns.filter(holds).length} of ${fns.map(D).join(' and ')} hold takepic's copy ${D(copyAt)}, want one`);
  if (!bytesAt(img, pic, [0x42, 0x04, 0x43, 0x0c, 0xfa, 0x40, null, null])) throw new Error(`${rule}: takepic ${D(pic)} does not open with its mode byte's read`);
  const mode = img[pic + 6] | img[pic + 7] << 8;
  if (callsTo(pic, pic + TAKE_PIC_SPAN, afAt).length !== 1) throw new Error(`${rule}: takepic ${D(pic)} does not call the AF maker-note fill ${D(afAt)} once`);
  const af2 = img[afAt] === 0x93 ? callAt(img, afAt + 1) : null;
  if (af2 === null) throw new Error(`${rule}: the AF maker-note fill ${D(afAt)} does not open with \`mov a0,a3; call\``);
  const crop = all([0x24, null, null, 0xf1, 0x78], af2.to, af2.to + TAKE_LENS_SPAN * 2).slice(0, 2).map((o) => img[o + 1] | img[o + 2] << 8);
  if (crop.length !== 2) throw new Error(`${rule}: the AF maker-note fill's first call ${D(af2.to)} stores no two areas`);
  const ids = []; for (let o = lens; o < lens + TAKE_LENS_SPAN; o++) if (img[o] === 0x2c) ids.push(img[o + 1] | img[o + 2] << 8);
  if (ids.filter((v) => TAKE_LENS_IDS.includes(v)).join() !== TAKE_LENS_IDS.join()) throw new Error(`${rule}: the lens fill ${D(lens)} does not read the settings ${TAKE_LENS_IDS.join(', ')} in order`);
  const thirds = all(TAKE_THIRD_CALL, 0, img.length).filter((o) => img[o + TAKE_THIRD_CALL.length] === 0xdd || img[o + TAKE_THIRD_CALL.length] === 0xcd);
  if (thirds.length !== 1) throw new Error(`${rule}: ${thirds.length} function-object calls of TAKE's third fill, want 1`);
  const third = callAt(img, thirds[0] + TAKE_THIRD_CALL.length).to;
  if (exif?.set === undefined || callsTo(third, third + TAKE_PIC_SPAN, exif.set - 0x50000000).length !== 1) throw new Error(`${rule}: TAKE's third fill ${D(third)} does not call the EXIF set ${exif?.set === undefined ? '(not read)' : h8(exif.set)} once`);
  // StlRdy1's request to the strobe sequence, the decision's property read and the module's fill of its table
  const rqs = all([0xfc, 0xa1, ...le32(packet), 0x9c], s1, s1 + TAKE_EXP_SPAN).filter((o) => img[o + 7] === 0xdd || img[o + 7] === 0xcd);
  if (rqs.length !== 1) throw new Error(`${rule}: StlRdy1's code from ${D(s1)} makes ${rqs.length} calls \`mov (P),a1; mov a3,a0; call\`, want 1`);
  const req = callAt(img, rqs[0] + 7).to;
  if (!bytesAt(img, req, STB_REQUEST_FORM)) throw new Error(`${rule}: StlRdy1's strobe request ${D(req)} does not open with its exposure request's setup`);
  const build = callAt(img, req + STB_REQUEST_FORM.length), dc = build && req + STB_REQUEST_FORM.length + build.len;
  const decide = dc && img[dc] === 0x9c ? callAt(img, dc + 1) : null, kept = decide && dc + 1 + decide.len;
  if (!decide || !bytesAt(img, kept, [0xfa, 0x72])) throw new Error(`${rule}: StlRdy1's strobe request ${D(req)} does not build, decide and keep the status`);
  const PROP_READ = [0xa0, null, 0xc2, null, 0x81, 0xf8, 0xc1, 0x03, 0xf1, 0xe4, 0xfc, 0xd0];
  const reads = []; for (let o = decide.to; o < decide.to + TAKE_STB_SPAN; o++) { const c = (img[o] === 0xdd || img[o] === 0xcd) && callAt(img, o); if (c && bytesAt(img, c.to, PROP_READ)) reads.push(c.to); }
  if (new Set(reads).size !== 1) throw new Error(`${rule}: the strobe decision ${D(decide.to)} calls ${new Set(reads).size} property reads in its first 0x${TAKE_STB_SPAN.toString(16)} bytes, want 1`);
  const ptab = u32(img, reads[0] + 12), count = img[reads[0] + 1];
  const fill = oneAt(img, [0x83, 0x08, 0xfc, 0xde, ...le32(ptab), 0xf0, 0x62, 0xdd, null, null, null, null, null, null, 0xf8, 0x32, 0x04, 0x48, 0x22, 0x08, 0xaa, count], rule, 'fills of the strobe module\'s property table');
  if (fill === null) throw new Error(`${rule}: no fill of the strobe module's property table ${h8(ptab)} (${count} rows)`);
  return {
    context, packet,
    mode: { build: 0x50000000 + callAt(img, bd[0] + 7).to, bytes, copy: 0x50000000 + cp, record: u32(img, cp + 8), standby: 0x50000000 + sb },
    ring: { get: 0x50000000 + get, free: 0x50000000 + fr },
    record: { fn: 0x50000000 + callAt(img, rf + 21).to, modes: [u32(img, rf + 8), u32(img, rf + 17)] },
    take: { capture: 0x50000000 + capture, key: 0x50000000 + key, count: u32(img, cnt + 2), after: 0x50000000 + after },
    pic: { fn: 0x50000000 + pic, mode, af: 0x50000000 + afAt, crop, lens: 0x50000000 + lens, third: 0x50000000 + third },
    strobe: { request: 0x50000000 + req, at: img[req + 4] | img[req + 5] << 8, status: img[kept + 2] | img[kept + 3] << 8, decision: 0x50000000 + decide.to,
      props: { fill: 0x50000000 + fill, table: ptab, count } },
  };
}

// REC_FILE's task natively, the E144 family's REC version (fact 'rec_file' in recFile's shape, read where recFile
// reads none; src/lab/rec.mjs; docs/hle-gaps/4.8.md 4.8.10, docs/model-survey.md findings 118 to 123). D on E144 unless
// tagged; at the port's place of E143's CPU 0 kcb (KCB0_E143):
// - REC's trace table and functions as recFile reads them, but the table's first name may follow other bytes than a
//   NUL (E134 0x6055d190, E137, E125: the word before it; X)
// - task {id, entry, flag: null, queue, handled}: REC_FILE waits on its queue alone, no event flag: the static task
//   (taskRows) whose loop, to its first return, makes its calls in this order: the receive RECV of the queue Q, `movhu
//   (Q),d0; mov a2,a0; exth d0; call RECV` before it; a trace; rec_file_start_process; for NoRecord the buffers'
//   free; the record step, whose return is handled (d0 the status: rec_file_destination_record on E144, rec_make_file
//   on E137); rec_file_finish_process (E144 task 31 0x503f5dc0: Q 0x60041864, its calls 0x503f5dd0, 0x503f5de1,
//   0x503f5de7, 0x503f5df5, 0x503f5e00, 0x503f5e07). packet.size: RECV's `mov SIZE,d1; mov FILE,a1` before its
//   kernel receive (0x503f1210: 300 bytes, "rec.c"), the same in the post's send (0x503f12ad). E145's loop inlines the
//   start and the finish, as E130's (recFileInline's version) does, in this version (the dump's string): the static
//   task whose own code holds the two traces (each once, in no function of its own), its packet in a3 at sp + 8 and
//   its loop opening `movhu (Q),d0; mov a3,a0; exth d0; call RECV`, the record step the last call before the finish's
//   trace with `mov d0,d2` after it (task 30 0x503cf34b: Q 0x60041682, RECV 0x503ca2b6, rec_file_destination_record
//   0x503cf915, handled 0x503cf432; its Free test and reply 0x503ca242 the family's, from 0x503cf500, D)
// - packet.post: "REC post_msg"'s function (0x503f1256), which REC_IMAGE's rec_make_image_finish calls with Q for a
//   still (`movhu (Q),d0; mov a3,a0; exth d0; call POST`, 0x503f8da9; at least one load of Q outside the task leads
//   to it); fields: recFile's packet dump read, every field in the packet (the image's address and size too: no
//   image record)
// - init: REC's module init, the function that ends `mov 8191,d0; ret` right before the function that holds the
//   "rec_main" trace (kind 0x1000: E144 0x503f0fa9 before 0x503f1010; E143's 0x50539665 has the same place, D)
// - jpeg: exec, make_image by their traces; header, rec_jpeg_make_header's `mov H,d0; mov d0,(HeaderSize,a0)`
//   (0x503fff59: 41984); fill null: rec_jpeg_exec clears no header area through the image engine before the encode
//   (its calls between the buffer's allocation 0x50401673 and the header maker: by Mode rec_ImgPro_Ycc2Jpeg
//   0x503f9e56, or the ePortrait test 0x50401033 and then rec_ePortrait_make_image 0x503f4b80 or the encode, then the
//   work area's free 0x50401965, D; on the seven others the same by their traces, E142 and E140 with an EXIF call for
//   Mode 4114 before rec_ImgPro_Ycc2Jpeg, X: a scan of the calls; not read by the rule)
// - contexts: rec_file_record's file contexts of 92 bytes (E143's layout: X, the file's fnode and folder read through
//   them match the card): where it picks one by Media (REC_CTX_PICK, the double-slot bodies E139, E134, E125) the
//   two, else the one `mov C,An` of a data address in it whose +52 and +78 it stores to by address (REC_CTX_STORES),
//   the one it passes on (0x503f60ff: C 0x62127124, a slot
//   of `udf00 92,d1; add C,d1` at 0x503f79ac, for Media 0 only; E142's `mov C,a2` its next call takes in a0): [C]
// - exif: the template's copy, recFile's form, right after the template init's `ret` with no cache flush before it
//   (0x5030b3b9, size 4 x 7925 = 31700; the init 0x5030b384, the template 0x620eb760 loaded first by 0x5030b38d;
//   cflush null); the EXIF set's dates, `add DTO,a2; mov a2,a0; add TIME,d3; mov d3,a1; mov CODE,d0; call FORMAT`
//   (16-bit adds; EXIF_DATES_Q's four forms), then DTO copied twice as recFile reads it (0x5030dc6a: time 28508,
//   code 0x4200, original 4089, created 4109, modified 1364); tags, recFile's tag table (Make 1480, Model 1504,
//   DigitalZoomRatio 4224); crop, the
//   area rec_jpeg_make_header and rec_raw_make_header each divide by, `add A,a0; movhu (a0),d0; movhu (4,a0),d1; add
//   OUT,a1; inc d0; udf00 W,d0` ({x, y, xden, yden}: 0x503ffa31 and 0x503ffa6e the JPEG's 31550, 0x50405d8c the
//   RAW's 31558): [JPEG, RAW], the RAW's where rec_raw_make_header holds it; [] for the inlined loop (E145), whose
//   header maker makes its area itself from ImgAspect and an aspect code it sets at the record's +7314 (from its
//   +25148, or 1), dividing by nothing where both are 1 (0x503d6c0e..0x503d6d12, D), and which must hold no such
//   divide
// - clock_set: the camera's clock setting, the one function of the image that ends `mov 10499,d0; movhu d0,(8,a2);
//   ret` (0x500f022e, the one recFile reads before the recorder's clock read); clock_read, the function right after
//   it, which opens with a call (0x500f024e; the port's place of E143's 0x5012b7cd on all 19 images, X), the
//   one S-EXIFPRM calls (src/lab/rec.mjs; recFile's facts leave it to the recorder's, fact 'recorder')
// Returns undefined where the trace table, the start, finish and post traces or the task of this form is not found;
// throws for a part of the task's form not found or found twice (for the inlined loop, a task that holds a trace but
// not the loop's opening and record step).
const CLOCK_UNSET_RET = [0x2c, 0x03, 0x29, 0xf8, 0x72, 0x08, 0xdf];   // mov 10499,d0; movhu d0,(8,a2); ret
const REC_QUEUE_RECV = [0xfc, 0xac, null, null, null, null, 0x98, 0x18], REC_QUEUE_CALLS = 6, REC_CTX_SLOT = 92;
// two fields of a file context rec_file_record stores, on E143 too (docs/model-survey.md finding 120: the size and the
// type)
const REC_CTX_STORES = [52, 78];
// rec_file_record's pick of Media's context, `mov C0,d0; mov d0,(..,sp); add Media,a0; movhu (a0),d0; cmp 1,d0; bne;
// mov C1,d0` (E139 0x503f4a61)
const REC_CTX_PICK = [0xfc, 0xcc, null, null, null, null, 0x42, null, 0xfa, 0xd0, null, null, 0xf0, 0x60, 0xa0, 0x01, 0xc9, null, 0xfc, 0xcc];
// the EXIF set's date formatting, `add DTO,a2` then the time record into a1 and `mov CODE,d0` before the call, of three
// forms: E144's `mov a2,a0; add TIME,d3; mov d3,a1` (0x5030dc6a), E137's `add TIME,a3; mov a2,a0; mov a3,a1`
// (0x502fcdfe), E142's `add TIME,d0; mov d0,(12,sp); mov a2,a0; mov d0,a1` (0x502e26c3), E145's E142's with the
// block reloaded first, `mov (8,sp),d0; add TIME,d0; ..` (0x502ed925; X, a scan: one hit of the four on each of the
// nine); code: CODE's offset
const EXIF_DATES_Q = [
  { pat: [0xfa, 0xd2, null, null, 0x98, 0xfa, 0xc3, null, null, 0xf1, 0xed, 0x2c, null, null], time: 7, code: 12 },
  { pat: [0xfa, 0xd2, null, null, 0xfa, 0xd3, null, null, 0x98, 0x9d, 0x2c, null, null], time: 6, code: 11 },
  { pat: [0xfa, 0xd2, null, null, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0x98, 0xf1, 0xe1, 0x2c, null, null], time: 6, code: 14 },
  { pat: [0xfa, 0xd2, null, null, 0x58, 0x08, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0x98, 0xf1, 0xe1, 0x2c, null, null], time: 8, code: 16 },
];
// the double-slot test of REC_FILE's packet, a function of its own: `movhu (RecordDevice,a0),d1; clr d0; btst 1,d1; beq;
// mov MODE,a1; add a0,a1; movbu (a1),d1; cmp d0,d1; beq; cmp 1,d1; beq; movhu (Media2,a0),d1; cmp 65535,d1; beq; mov 1,d0`
// (E139 0x503f1fff, E134 0x504082fc, E125 0x503f762d, MODE 281 on the three; E143 0x5053dcf8, where the dump names
// it; once on each two-slot body and on none of the other 13: X, a scan of the 19)
const REC_DOUBLE_SLOT = [0xfa, 0x64, null, null, 0x00, 0xf8, 0xed, 0x01, 0xc8, null, 0x25, null, null, 0xf1, 0x71, 0xf0, 0x45, 0xa1, 0xc8, null, 0xa5, 0x01, 0xc8, null,
  0xfa, 0x64, null, null, 0xfc, 0xc9, 0xff, 0xff, 0x00, 0x00, 0xc8, null, 0x80, 0x01];
const EXIF_CROP_Q = [0xfa, 0xd0, null, null, 0xf0, 0x60, 0xf8, 0x64, 0x04, 0xfa, 0xd1, null, null, 0x40, 0xfb, 0x00];
export function recFileQueue(img, kcb) {
  const rule = 'recFileQueue', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8, text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // the instructions of the function from `from` to its first return (calls stepped over)
  const walk = (from, span = REC_DUMP_SPAN) => { const v = []; for (let p = from; p < from + span && !isRet(img, p); p = step(p)) v.push(p); return v; };
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  // the function that holds a name's trace, one or none
  const traced = (name, kind) => recTraced(img, scan, rule, name, kind);
  // the task: the static task whose loop calls the receive, a trace, the start, the free, the record, the finish
  // (a start or finish whose one trace lies in no function a walk back finds, inlined into a longer one, is not this
  // form's: E130's, in its REC_FILE loop; nor is a table that names no post: E118's loop has the form, its "REC
  // post_msg" holds no trace, the post's 0x1002 trace's code naming the name before it, X); any other set of its
  // traces that is not in one function throws (traced)
  const one = (name, kind = REC_ENTRY_TRACE) => {
    const at = recTraceSites(img, scan, name, kind);
    return at.length === 1 && entryOf(img, at[0], REC_FN_SPAN) === undefined ? undefined : traced(name, kind);
  };
  const start = one('rec_file_start_process'), finish = one('rec_file_finish_process'), post = one('REC post_msg', REC_POST_TRACE);
  if (post === undefined) return undefined;
  // the loop that inlines the start and the finish (E145's), where each has one trace in no function a walk back
  // finds, in this version alone (the packet dump's string; recFileInline reads the version without it)
  const sites = (name) => recTraceSites(img, scan, name, REC_ENTRY_TRACE);
  const inlined = start === undefined && finish === undefined && sites('rec_file_start_process').length === 1 && sites('rec_file_finish_process').length === 1 && hasString(img, REC_DUMP_FIELD);
  if (!inlined && (start === undefined || finish === undefined)) return undefined;
  const tasks = [];
  for (const row of taskRows(img, kcb, rule)) {
    const e = row.entry - 0x50000000;
    if (e < 0 || e >= img.length) continue;
    if (inlined) {
      // the task whose own code holds both traces; its loop opens `movhu (Q),d0; mov a3,a0; exth d0; call RECV`, and
      // its record step is the last call before the finish's trace, its status kept, `call RECORD; mov d0,d2`
      const body = walk(e, REC_INLINE_SPAN), at = new Set(body), [s] = sites('rec_file_start_process'), [f] = sites('rec_file_finish_process');
      if (!at.has(s) && !at.has(f)) continue;
      const calls = body.filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) })), recv = calls[0], r = calls.filter((c) => c.at < f).pop();
      if (!at.has(s) || !at.has(f) || !recv || recv.at - e < 8 || !bytesAt(img, recv.at - 8, REC_INLINE_RECV) || !r || img[r.at + r.len] !== 0x82) {
        throw new Error(`${rule}: REC_FILE's task ${D(e)} holds the start's or the finish's trace but not its loop's opening \`movhu (Q),d0; mov a3,a0; exth d0; call\` and a record step \`call; mov d0,d2\` before the finish`);
      }
      tasks.push({ row, e, calls, Q: u32(img, recv.at - 6), handled: r.at + r.len, end: body[body.length - 1] });
      continue;
    }
    const calls = walk(e, REC_TASK_SPAN).filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) }));
    const recv = calls[0], Q = recv && recv.at - e >= 8 && bytesAt(img, recv.at - 8, REC_QUEUE_RECV) ? u32(img, recv.at - 6) : null;
    // the record step: the call right before the finish's, its status kept, `mov d0,d2; mov a2,a0; call FINISH`
    const f = calls.findIndex((c) => c.to === finish), r = calls[f - 1];
    if (Q !== null && f >= REC_QUEUE_CALLS - 1 && calls[2].to === start && r.at + r.len === calls[f].at - 2 && bytesAt(img, calls[f].at - 2, [0x82, 0x98])) tasks.push({ row, e, calls, Q, handled: calls[f].at - 2 });
  }
  if (tasks.length > 1) throw new Error(`${rule}: ${tasks.length} static tasks of REC_FILE's loop (${tasks.map((t) => D(t.e)).join(', ')}), want one`);
  if (!tasks.length) {
    if (inlined) throw new Error(`${rule}: no static task holds the inlined start's and finish's traces`);
    return undefined;
  }
  const [{ row, e, calls, Q, handled, end: inlineEnd }] = tasks, recv = calls[0].to;
  // the size a send or receive passes the kernel with its file name: `mov SIZE,d1; mov FILE,a1`, one in the function
  const sizeIn = (fn, what) => {
    const at = walk(fn, REC_FN_SPAN).filter((p) => img[p] === 0x2d && img[p + 3] === 0xfc && img[p + 4] === 0xdd);
    if (at.length !== 1) throw new Error(`${rule}: ${at.length} sizes with a file name in ${what} ${D(fn)}, want one`);
    return s16(at[0] + 1);
  };
  const size = sizeIn(recv, "REC_FILE's receive");
  // the post's size, and REC_IMAGE's call of it with Q outside the task
  if (sizeIn(post, 'the post') !== size) throw new Error(`${rule}: the post ${D(post)} sends another size than REC_FILE's receive (${size})`);
  const span = walk(e, REC_TASK_SPAN), end = inlineEnd ?? span[span.length - 1];
  const posts = halfLoads(img, Q).filter((p) => p < e || p > end).filter((p) => {
    let q = p, c = null;
    for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q);
    return c?.to === post;
  });
  if (!posts.length) throw new Error(`${rule}: no post of REC_FILE's queue ${h8(Q)} through ${D(post)} outside its task`);
  // REC's module init: `mov 8191,d0; ret` right before the function of the "rec_main" trace
  const mainTrace = recTraceSites(img, scan, REC_TRACE_NEXT, 0x1000);
  let init;
  for (const t of mainTrace) for (let p = t; p > t - REC_FN_SPAN && init === undefined; p--) if (bytesAt(img, p - 6, [0x2c, 0xff, 0x1f]) && isRet(img, p - 3) && runsTo(img, p, t)) init = entryOf(img, p - 6, REC_FN_SPAN);
  if (mainTrace.length !== 1 || init === undefined) throw new Error(`${rule}: ${mainTrace.length} "rec_main" traces, no REC module init ending right before its function`);
  // the packet's fields by its dump (recFile's read; here every field is the packet's)
  const dumps = findString(img, REC_DUMP_FIELD, { after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0)).filter((p) => img[p + 1] === 0xdc);
  const dump = dumps.length === 1 ? entryOf(img, dumps[0], REC_FN_SPAN) : undefined;
  if (dump === undefined || img[dump] !== 0x93) throw new Error(`${rule}: ${dumps.length} loads of "${REC_DUMP_FIELD.trim()}", no packet dump`);
  const named = new Map(), reg = { 1: null, 2: null, 3: { ptr: null, at: 0 } };
  const read = (q) => {
    let x, d = 0;
    if (img[q] >= 0x70 && img[q] <= 0x73) x = img[q] & 3;
    else if (img[q] === 0xf0 && img[q + 1] >= 0x40) x = img[q + 1];
    else if (img[q] === 0xf8) { x = img[q + 1]; d = img[q + 2] << 24 >> 24; } else if (img[q] === 0xfa) { x = img[q + 1]; d = s16(q + 2); } else return null;
    const r = reg[x & 3], w = REC_WIDTH[x >> 4];
    return (x & 0x0c) || w === undefined || !r ? null : { ptr: r.ptr, at: r.at + d, width: w };
  };
  const skipped = (p) => img[p - 2] >= 0xc0 && img[p - 2] <= 0xca && p - 2 + (img[p - 1] << 24 >> 24) === p + 3;
  for (let p = dump + 1, name = null, f = null, pend = null; p < dump + REC_DUMP_SPAN && !(isRet(img, p) && !skipped(p)); p = step(p)) {
    const op = img[p], o2 = img[p + 1];
    if (op === 0x9a) pend = o2;
    else if (op === 0xf1 && o2 === 0x7e) reg[2] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + pend };
    else if (op === 0xfa && o2 === 0xd3) reg[3] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + s16(p + 2) };
    else if (op === 0xf0 && o2 === 0x07) reg[1] = null;
    else if (op === 0xfc && o2 === 0xdc) name = text(u32(img, p + 2) - base).trim();
    else if (callAt(img, p)) { if (name !== null && f) named.set(name, f); name = null; f = null; } else f = read(p) ?? f;
  }
  const fields = {};
  for (const [name, width] of Object.entries({ ...REC_FIELDS, Addr: 4, Size: 4 })) {
    const f = named.get(name);
    if (f?.width !== width || f.ptr !== null || f.at + width > size) throw new Error(`${rule}: the packet dump ${D(dump)} gives ${name} ${JSON.stringify(f)}, want a ${width}-byte field of the ${size}-byte packet`);
    fields[name] = f.at;
  }
  const { Addr: addr, Size: imageSize, ...packetFields } = fields;
  // RecordMediaMode, on the bodies with two slots: the byte REC_FILE's double-slot test reads between two fields the dump names
  const ds = oneAt(img, REC_DOUBLE_SLOT, rule, 'double-slot tests');
  if (ds !== null) {
    if (u16(ds + 2) !== packetFields.RecordDevice || u16(ds + 26) !== packetFields.Media2 || u16(ds + 11) >= size) throw new Error(`${rule}: the double-slot test ${D(ds)} reads the packet's +${u16(ds + 2)}, +${u16(ds + 11)} and +${u16(ds + 26)}, not RecordDevice, a byte of the ${size} and Media2`);
    packetFields.RecordMediaMode = u16(ds + 11);
  }
  // rec_jpeg_exec, the encode, the header maker's HeaderSize and crop area, the RAW header's
  const exec = traced('rec_jpeg_exec', REC_ENTRY_TRACE), make = traced('rec_jpeg_make_image', REC_ENTRY_TRACE);
  const header = traced('rec_jpeg_make_header', REC_ENTRY_TRACE), raw = traced('rec_raw_make_header', REC_ENTRY_TRACE);
  if ([exec, make, header].includes(undefined) || !walk(exec).some((p) => callAt(img, p)?.to === make)) throw new Error(`${rule}: rec_jpeg_exec ${exec === undefined ? 'none' : D(exec)} does not call rec_jpeg_make_image (${make === undefined ? 'none' : D(make)}), or no header maker`);
  const sets = walk(header).filter((p) => img[p] === 0xfc && img[p + 1] === 0xcc && bytesAt(img, p + 6, [0xfa, 0x10, ...le32(packetFields.HeaderSize).slice(0, 2)]));
  if (sets.length !== 1) throw new Error(`${rule}: ${sets.length} stores of HeaderSize (+${packetFields.HeaderSize}) in rec_jpeg_make_header ${D(header)}, want one`);
  const areas = (fn) => new Set(walk(fn).filter((p) => bytesAt(img, p, EXIF_CROP_Q)).map((p) => u16(p + 2)));
  const jpegArea = areas(header), rawArea = raw === undefined ? new Set() : areas(raw);
  // (the inlined loop's header maker makes its crop area itself, as recFileInline's, and divides by none TAKE fills)
  if (inlined ? jpegArea.size || rawArea.size : jpegArea.size !== 1 || rawArea.size > 1) throw new Error(`${rule}: ${jpegArea.size} crop areas in rec_jpeg_make_header ${D(header)} and ${rawArea.size} in rec_raw_make_header, want ${inlined ? 'none (the inlined loop\'s form)' : 'one and at most one'}`);
  // the file contexts: Media's pick of two (E139's form), or the one rec_file_record passes (E144's)
  const record = traced('rec_file_record', REC_ENTRY_TRACE), recWalk = record === undefined ? [] : walk(record);
  const picks = recWalk.filter((p) => bytesAt(img, p, REC_CTX_PICK) && u16(p + 10) === packetFields.Media && u32(img, p + 20) - u32(img, p + 2) === REC_CTX_SLOT);
  // (E144's `mov C,a1; call`; E142's `mov C,a2`, which its next call takes in a0: the one data address C the record
  // loads with `mov imm32,An` whose +52 and +78 it also stores to by address, the fields E143's rec_file_record
  // stores in a context (REC_CTX_STORES; E144 0x503f6083 and 0x503f6093, E142 0x503c491f and 0x503c4919, D); X: the
  // file's fnode and folder read through it match the card)
  const stored = (v) => recWalk.some((p) => img[p] === 0xfc && (img[p + 1] & 0xf0) === 0x80 && u32(img, p + 2) === v);
  const ctxAt = [...new Set(recWalk.filter((p) => img[p] === 0xfc && (img[p + 1] & 0xfc) === 0xdc && u32(img, p + 2) >= base).map((p) => u32(img, p + 2)))]
    .filter((c) => REC_CTX_STORES.every((o) => stored(c + o)));
  let contexts = null;
  if (picks.length === 1) contexts = [u32(img, picks[0] + 2), u32(img, picks[0] + 20)];
  else if (!picks.length && ctxAt.length === 1) contexts = ctxAt;
  if (contexts === null) throw new Error(`${rule}: rec_file_record ${record === undefined ? 'none' : D(record)} picks ${picks.length} pairs of file contexts by Media and loads ${ctxAt.length} contexts whose +${REC_CTX_STORES.join(' and +')} it stores, want one of either`);
  // the EXIF module: the template's copy right after its init's return, no cache flush before it
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const c = o - 1, t = u32(img, c + 2);
    if (!bytesAt(img, c, EXIF_COPY) || !bytesAt(img, c - 3, [0xdf, 0x00, 0x04]) || callAt(img, c - 10)?.len === 7) continue;
    const inner = entryOf(img, c - 3, REC_FN_SPAN);
    if (inner !== undefined && bytesAt(img, inner, [0xfc, 0xdc, ...le32(t)]) && bytesAt(img, inner - EXIF_INIT.length, EXIF_INIT)) copies.push({ c, t, init: inner - EXIF_INIT.length });
  }
  const dts = [];
  for (let o = img.indexOf(0xfa); o >= 0; o = img.indexOf(0xfa, o + 1)) {
    for (const f of EXIF_DATES_Q) if (bytesAt(img, o, f.pat) && callAt(img, o + f.pat.length)) dts.push({ o, f });
  }
  if (copies.length !== 1 || dts.length !== 1) throw new Error(`${rule}: ${copies.length} EXIF template copies after an init without a cache flush and ${dts.length} date sets of the 16-bit forms, want one each`);
  const [{ c: copy, t: template, init: exifInit }] = copies, [{ o: dt, f: form }] = dts, fmt = callAt(img, dt + form.pat.length);
  const c1 = dt + form.pat.length + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) throw new Error(`${rule}: the date set ${D(dt)} does not copy its date twice`);
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + form.code), copy: 0x50000000 + callAt(img, c1 + 7).to, original: u16(dt + 2), created: u16(c1 + 5), modified: u16(c2 + 5) };
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) throw new Error(`${rule}: ${dtTag.length} EXIF DateTime tag entries, want one`);
  const tag = new Map(), entry = (o) => ({ tag: u16(o), type: u16(o + 2), at: u32(img, o + 8) });
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) { const t = entry(o); if (!tag.has(t.tag)) tag.set(t.tag, t.at); }
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110, 0xa404].every((t) => tag.has(t))) throw new Error(`${rule}: the EXIF tag table ${D(lo)} does not hold the date set's dates`);
  // the camera's clock setting, the one function that ends `mov 10499,d0; movhu d0,(8,a2); ret`, and its clock read,
  // the function right after it, which opens with its call of the RTC's read
  const unset = oneAt(img, CLOCK_UNSET_RET, rule, 'clock settings'), clockRead = unset === null ? -1 : unset + CLOCK_UNSET_RET.length + 2;
  const set = unset !== null && callAt(img, clockRead) ? entryOf(img, unset, REC_FN_SPAN) : undefined;
  if (set === undefined) throw new Error(`${rule}: no clock setting ending \`mov 10499,d0; movhu d0,(8,a2); ret\` before a clock read`);
  return {
    exif: {
      init: 0x50000000 + exifInit, cflush: null, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4,
      time: u16(dt + form.time), date, tags: { make: tag.get(0x010f), model: tag.get(0x0110), zoom: tag.get(0xa404) }, crop: [...jpegArea, ...rawArea],
    },
    init: 0x50000000 + init,
    task: { id: row.id, entry: row.entry, flag: null, queue: Q, handled: 0x50000000 + handled },
    packet: { size, post: 0x50000000 + post, fields: packetFields },
    jpeg: { exec: 0x50000000 + exec, make_image: 0x50000000 + make, header: u32(img, sets[0] + 2), fill: null, fill_return: null, image: { record: null, addr, size: imageSize } },
    contexts, clock_set: 0x50000000 + set, clock_read: 0x50000000 + clockRead,
  };
}
// REC_FILE's task natively, the REC version before the E144 family's (fact 'rec_file' in recFile's shape but for its
// file context and its reply, read where recFile and recFileQueue read none; src/lab/rec.mjs; docs/model-survey.md
// findings 131 to 136). D on E130 unless tagged; at the port's place of E143's CPU 0 kcb (KCB0_E143):
// - the version: REC's packet has no dump (no "pExifParam " string in the image, which recFileQueue's version holds:
//   undefined with one), REC_MAIN's request has one (usMode, usMedia, .., 0x503d53c8..0x503d5759, where it fills the
//   packet from the request: Mode +72 from usMode, Media +76, Media2 +78, RecordDevice +82, the shot's handle +148
//   and its record from TAKE's getter +152, 0x503d5a1b..0x503d5a4f); the packet's names here are E143's for the same
//   uses (I)
// - task {id, entry, flag: null, queue, handled}: the static task (taskRows) whose own code, to its first return,
//   holds the traces of rec_file_start_process and rec_file_finish_process (one each: inlined, where recFileQueue's
//   loop calls them; undefined where no task holds them). It keeps the packet at sp + P (`mov sp,a3; add P,a3`, P 8)
//   and opens its loop `movhu (Q),d0; mov a3,a0; exth d0; call RECV` (task 30 0x503d9350: Q 0x60420eae, RECV
//   0x503d50e5, no event flag); the record step is its last call before the finish's trace, after NoRecord's branch,
//   `movhu (Status + P,sp),d2; bra; mov a3,a0; call RECORD; mov d0,d2` (0x503d941e: Status 14, RECORD 0x503d94e1,
//   handled its return 0x503d9429), and RECORD is rec_make_file (below) or rec_file_destination_record, the function
//   of its trace (kind 0x3101), which keeps RecordDevice's address and calls rec_make_file for its bit 0 (E132
//   0x503acf1e: `mov a0,a3; ..; mov 82,a0; add a3,a0; mov 0,a1; ..; mov a0,(16,sp)` from 0x503acf1e, and `mov
//   (16,sp),a0; movhu (a0),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call 0x503acb85` at 0x503ad015, D; bit 1 is
//   rec_file_wifi_record_start's part, 0x503acfb1; RecordDevice +82 is then read). packet.size: RECV's `mov SIZE,d1; mov "rec.c",a1` (0x503d50ef: 284), the
//   same in the post's send (E133's post loads it as its line number, `mov SIZE,d0; mov d0,(8,sp); mov d0,d1; mov
//   d2,d0; mov "rec.c",a1`, 0x503c9441)
// - reply {fn, from} and the fields Free and Mode: the loop ends `movhu (Free + P,sp),d1; cmp 0,d1; bne; movhu (Dst +
//   P,sp),d1; cmp 0,d1; bne SKIP; movhu (Mode + P,sp),d1; mov 62,d0; call; mov a3,a0; mov d2,d0; exthu d0; call
//   REPLY; SKIP: exthu d2; cmp 8064,d2` (0x503d949a: Free 168, Dst 84, Mode 72, REPLY 0x503d5071, the function of
//   the "REC post_msg_main" trace, from 0x503d94ba): REC_FILE answers the requester's ObjResponse queue (+8) with the
//   status where Free is set or Dst is 0. Free is REC_IMAGE's: its task stores rec_bracket_update's result there, 1
//   for the frame that ends a shot (0x503d9d3c..0x503d9d44, 0x503d6b93..0x503d6ba7)
// - packet.post: "REC post_msg"'s function (0x503d5134), which REC_IMAGE's task calls with Q after its image
//   (rec_make_image_finish inlined, 0x503d9e33 for Mode 4097; at least one load of Q outside the task leads to it)
// - packet.fields: pExifParam, the shot's record the loop loads before its finish trace, `movhu (Mode + P,sp),d0;
//   mov (pExifParam + P,sp),a2; or ..` (0x503d942a: 152), which rec_jpeg_exec takes from the packet before its first
//   call (`mov a0,a2`, then `mov (152,a2),a3`, 0x503df01e, or `mov 152,a0; add a2,a0`, E133 0x503d3777) and the
//   header maker serializes (0x503df1d4, 0x503df6db); HandleTarget, the receive's `mov (H,a2),d1; call` (0x503d5119:
//   148, the handle whose abort it tests, 1..27); Addr, Size, BuffAddr1 and BuffSize1 by rec_jpeg_exec: `mov
//   d0,(8,sp); mov d0,(Addr,a2)` after the buffer's allocation (0x503df064: 260) and after the header maker `mov
//   (Size,a2),d1; mov d1,(..,sp); movbu (R,a2),d0; cmp 0,d0; beq; mov d1,(..,a2); mov (8,sp),d0; mov d0,(..,a2); bra;
//   mov d1,(BuffSize1,a2); mov (8,sp),d0; mov d0,(BuffAddr1,a2)` (0x503df0cc: Size 264, the second buffer +224 / +228
//   where the byte +192 is set, else BuffAddr1 216 and BuffSize1 220); E132's rec_jpeg_exec keeps the packet in a3
//   and the buffer in d3 and has a third pair, +248 / +252 where the packet's +206 is 2 (0x503b3092, `mov a0,a3;
//   mov (152,a3),a2`; 0x503b30ea, 0x503b3186; REC_INLINE_EXEC; the lab's packet, zeroed, leaves +206 0, and what
//   sets it on the camera is not read); HeaderSize, rec_jpeg_make_header's `mov H,d0;
//   mov d0,(HeaderSize,a0)` (0x503df699: 41984 at +256); ImgAspect, rec_bracket_update's `mov 1,d0; movbu
//   d0,(ImgAspect,a3)` (0x503d6a46: 164), which the header maker reads (`movbu (ImgAspect,a0),d0`, 0x503df234); Media
//   and FileType, rec_make_file's fill of its context, `movhu (Media,a0),d0; movhu d0,(..,sp); movhu
//   (FileType,a0),d0; movhu d0,(..,sp)` (0x503d9566: 76 and 272; FileType 1 is JPG with DCF kind 1 by its tables
//   0x60911ee0 and 0x60911f08). Media2 null: this form's record path does not read it (rec_make_file takes Media
//   alone), nor RecordDevice where the record step is rec_make_file (null)
// - jpeg: exec, make_image and the header maker by their traces (0x503df01e, 0x503df122, 0x503df1d2); header H;
//   fill null (no header clear through the image engine: exec's calls are the size estimate 0x503e3bf7 and
//   0x503e3c1d, the buffer 0x503e0a4f, by Mode the encode, the work area's free 0x503e0bfa and the header maker);
//   image {record: null, addr, size}
// - context {at, dcf, fnode}, contexts null: rec_make_file keeps its file context on its own stack (84 bytes at sp +
//   28, 0x503d952d..0x503d957c: +8 the DCF block, +12 the chain write's and +28 the entry's blocks, +36 pExifParam,
//   +40 the time record, +44 HeaderSize, +48 the size, +56 / +60 this write's bytes and buffer, +68 Media, +70
//   FileType, +72 the colour space, +74 the status) and passes it to each builder in a0. The builders are the
//   whole-file recorder's (the one function with blocks of 64, 96 and 116 bytes, 0x512dd4a3: its calls after them
//   the lock 0x503df6e9, the clock read, the open 0x503df720, the reservation 0x503df8ee, the chain write
//   0x503df963, the entry 0x503dfabf and the registration 0x503dfbf1, whose three send FILECLBK's codes 0x32, 0x66
//   and 0x33 once each, to their first return); rec_make_file is the one other function that calls the open. at: the
//   registration's entry, where a0 is the context with the file's fnode; dcf: the DCF block's place in it, the
//   open's `mov 1,d0; mov (dcf,a0),a3; movhu d0,(a3)` (0x503df785: 8); fnode: `mov (24,a3),d1; mov d1,(fnode,a0)`
//   after its send (0x503df7f4: 32, the fnode the DCF block's +24 returns)
// - init: REC's module init as recFileQueue reads it (0x503d4eaa before REC_MAIN's task 0x503d4f08)
// - exif: the template's copy after its init with no cache flush, the tag table and the dates as recFileQueue reads
//   them (the copy 0x5030362b, 26320 bytes, the template 0x62667fe4); the date set in recFileQueue's third order,
//   E142's (E130 0x50305c65, time 22708, original 1785; E133 0x502f7a0b), or one more of the same instructions (E129
//   0x502d92ef, E132 0x502db5cc), EXIF_DATES_I (X, a scan of the four forms: one hit on each of the four); crop []: the header
//   maker divides by no crop area (it makes the area from ImgAspect and the image size's code, 0x503df290..)
// - clock_set, clock_read: as recFileQueue reads them (0x500de2c8, 0x500de2e8, the recorder's clock read)
// E130, E133, E129 and E132 read every part (X: their sessions record S2's file natively with them). Returns
// undefined where the image holds the E144 version's dump (E145, whose loop inlines the two as well: recFileQueue),
// no trace table or no task of this form (the E118 family); throws for a part of the task's form not found or found
// twice, and for a record step that is neither rec_make_file nor a destination record of E132's form.
const REC_ALLOC96 = [[0x80, 0x40, 0xdd], [0x80, 0x60, 0xdd], [0x80, 0x74, 0xdd]], REC_INLINE_SPAN = 0x400;
// the loop's open, record step, end and load of the shot's record; rec_jpeg_exec's buffer and results; rec_make_file's
// fill of Media and FileType
const REC_INLINE_RECV = [0xfc, 0xac, null, null, null, null, 0x9c, 0x18];
const REC_INLINE_STEP = [0xf8, 0xbe, null, 0xca, 0x09, 0x9c];
const REC_INLINE_END = [0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, 0x09, 0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, 0x14, 0xf8, 0xbd, null, 0x80, 0x3e, 0xcd, null,
  null, null, null, 0x9c, 0x88, 0x1c, 0xcd, null, null, null, null, 0x1e, 0xfa, 0xca, 0x80, 0x1f];
// (that end's `mov a3,a0` before the reply: `mov a2,a0` where the packet is in a2, the E118 family)
const REC_INLINE_END_REG = 24;
const REC_INLINE_SHOT = [0xf8, 0xbc, null, 0x5e, null, 0xfc, 0xe4];
// rec_jpeg_exec's keep of the file's buffer and its sets of the buffers from Size, in two forms: E130's, the packet in
// a2 and the buffer at (8,sp) (`mov d0,(8,sp); mov d0,(Addr,a2)`, 0x503df064; the set 0x503df0cc), and E132's, the
// packet in a3 and the buffer in d3 (`mov d0,(Addr,a3); mov (8,sp),a0; mov d0,d3`, 0x503b30ea), with a third pair
// where the packet's +206 is 2 (`mov (Size,a3),d1; mov d1,(12,sp); movbu (R,a3),d0; cmp 0,d0; beq; movhu (206,a3),d0;
// cmp 2,d0; beq; mov d1,(..,a3); mov d3,(..,a3); bra; movhu (206,a3),d0; cmp 2,d0; bne; mov d1,(252,a3); mov
// d3,(248,a3); bra; mov d1,(BuffSize1,a3); mov d3,(BuffAddr1,a3)`, 0x503b3186); {keep, addr: Addr's offset in it,
// buffs, size, bsize, baddr: the offsets of Size, BuffSize1 and BuffAddr1 in it}
const REC_INLINE_EXEC = [
  { keep: [0x42, 0x08, 0xfa, 0x12], addr: 4, what: 'mov d0,(8,sp); mov d0,(Addr,a2)', size: 2, bsize: 28, baddr: 34,
    buffs: [0xfa, 0x06, null, null, 0x46, null, 0xfa, 0x42, null, null, 0xa0, 0x00, 0xc8, 0x0e, 0xfa, 0x16, null, null, 0x58, 0x08,
      0xfa, 0x12, null, null, 0xca, 0x0c, 0xfa, 0x16, null, null, 0x58, 0x08, 0xfa, 0x12] },
  { keep: [0xfa, 0x13, null, null, 0x5c, 0x08, 0x83], addr: 2, what: 'mov d0,(Addr,a3); mov (8,sp),a0; mov d0,d3', size: 2, bsize: 52, baddr: 56,
    buffs: [0xfa, 0x07, null, null, 0x46, 0x0c, 0xfa, 0x43, null, null, 0xa0, 0x00, 0xc8, null, 0xfa, 0x63, null, null, 0xa0, 0x02, 0xc8, null,
      0xfa, 0x17, null, null, 0xfa, 0x1f, null, null, 0xca, null, 0xfa, 0x63, null, null, 0xa0, 0x02, 0xc9, null, 0xfa, 0x17, null, null,
      0xfa, 0x1f, null, null, 0xca, null, 0xfa, 0x17, null, null, 0xfa, 0x1f] },
];
const REC_INLINE_FILL = [0xf8, 0x60, null, 0xf8, 0x93, null, 0xfa, 0x60, null, null, 0xf8, 0x93];
// rec_file_destination_record's test of RecordDevice's bit 0 before its call of rec_make_file, `mov (K,sp),a0; movhu
// (a0),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0` (E132 0x503ad015), K where it keeps the field's address, `mov a0,(K,sp)`
// within REC_DEST_KEEP bytes of `mov RD,a0; add a3,a0; mov 0,a1` (0x503acf26, 0x503acf30)
const REC_DEST_BIT0 = [0x5c, null, 0xf0, 0x60, 0xf8, 0xe0, 0x01, 0xa0, 0x01, 0xc9, null, 0x9c], REC_DEST_KEEP = 16;
// the EXIF set's date formatting in this version's two orders (the first is recFileQueue's third, E142's): `add DTO,a2;
// add TIME,d0; mov d0,(12,sp); mov a2,a0; mov d0,a1` (E130 0x50305c65) and `add DTO,a2; mov a2,a0; add TIME,d0; mov
// d0,(12,sp); mov d0,a1` (E129 0x502d92ef), then `mov CODE,d0` and the call
const EXIF_DATES_I = [
  { pat: [0xfa, 0xd2, null, null, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0x98, 0xf1, 0xe1, 0x2c, null, null], time: 6, code: 14 },
  { pat: [0xfa, 0xd2, null, null, 0x98, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0xf1, 0xe1, 0x2c, null, null], time: 7, code: 14 },
];
export function recFileInline(img, kcb) {
  const rule = 'recFileInline', D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // the instructions of the function from `from` to its first return (calls stepped over), and its calls
  const walk = (from, span = REC_DUMP_SPAN) => { const v = []; for (let p = from; p < from + span && !isRet(img, p); p = step(p)) v.push(p); return v; };
  const callsIn = (v) => v.filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) }));
  const hits = (v, pat) => v.filter((p) => bytesAt(img, p, pat));
  // the one hit of a form in a function's instructions, or a throw that names it
  const one = (v, pat, what) => {
    const at = hits(v, pat);
    if (at.length !== 1) throw new Error(`${rule}: ${at.length} ${what}${at.length ? ` (${at.map(D).join(', ')})` : ''}, want one`);
    return at[0];
  };
  if (hasString(img, REC_DUMP_FIELD)) return undefined;
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  const sites = (name, kind) => recTraceSites(img, scan, name, kind);
  const traced = (name, kind) => {
    const fn = recTraced(img, scan, rule, name, kind);
    if (fn === undefined) throw new Error(`${rule}: no function holds the trace of "${name}" (kind 0x${kind.toString(16)})`);
    return fn;
  };
  // the task: the static task whose own code holds the start's and the finish's traces
  const starts = sites('rec_file_start_process', REC_ENTRY_TRACE), finishes = sites('rec_file_finish_process', REC_ENTRY_TRACE);
  const tasks = [];
  for (const row of taskRows(img, kcb, rule)) {
    const e = row.entry - 0x50000000;
    if (e < 0 || e >= img.length) continue;
    const body = walk(e, REC_INLINE_SPAN), at = new Set(body);
    const s = starts.filter((t) => at.has(t)), f = finishes.filter((t) => at.has(t));
    if (s.length || f.length) tasks.push({ row, e, body, s, f });
  }
  if (!tasks.length) return undefined;
  if (tasks.length > 1 || tasks[0].s.length !== 1 || tasks[0].f.length !== 1 || starts.length !== 1 || finishes.length !== 1) {
    throw new Error(`${rule}: ${tasks.length} static tasks hold ${starts.length} start and ${finishes.length} finish traces (${tasks.map((t) => D(t.e)).join(', ')}), want one task with one of each`);
  }
  const [{ row, e, body, f: [finish] }] = tasks, calls = callsIn(body), recv = calls[0];
  const pk = body.findIndex((p) => img[p] === 0x3f && img[p + 1] === 0x23);
  if (!recv || pk < 0 || body[pk] > recv.at || !bytesAt(img, recv.at - 8, REC_INLINE_RECV)) {
    throw new Error(`${rule}: REC_FILE's task ${D(e)} does not keep its packet at sp + P in a3 and open with \`movhu (Q),d0; mov a3,a0; exth d0; call\``);
  }
  const P = img[body[pk] + 2], Q = u32(img, recv.at - 6);
  // the record step: the last call before the finish's trace, its status kept
  const rc = calls.filter((c) => c.at < finish).pop();
  if (!rc || img[rc.at + rc.len] !== 0x82 || !bytesAt(img, rc.at - 6, REC_INLINE_STEP)) throw new Error(`${rule}: REC_FILE's task ${D(e)} has no record step \`movhu (Status + P,sp),d2; bra; mov a3,a0; call; mov d0,d2\` before its finish trace ${D(finish)}`);
  const Status = img[rc.at - 4] - P, handled = rc.at + rc.len;
  // the whole-file recorder's builders; the record step is rec_make_file, the one other function that calls its open
  const recs = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (!bytesAt(img, o, REC_ALLOC96[0])) continue;
    let p = o;
    for (const pat of REC_ALLOC96.slice(1)) {
      let q = -1;
      for (let k = p + 3; k < p + REC_ALLOC_GAP && q < 0; k++) if (bytesAt(img, k, pat)) q = k;
      p = q;
      if (p < 0) break;
    }
    if (p < 0) continue;
    const cs = [];
    for (let q = p + 2; q < p + REC_SPAN && cs.length < REC_CALLS; q = step(q)) { const c = callAt(img, q); if (c) cs.push({ at: q, to: c.to }); }
    recs.push({ at: o, calls: cs });
  }
  if (recs.length !== 1 || recs[0].calls.length < REC_CALLS) throw new Error(`${rule}: ${recs.length} whole-file recorders with blocks of 64, 96 and 116 bytes (${recs.map((r) => D(r.at)).join(', ')}), want one that makes ${REC_CALLS} calls after them`);
  const [, , clock, open, , , entry, register] = recs[0].calls, c = STORAGE_LIB.rec.codes;
  for (const [fn, code, what] of [[open, c.open, 'open'], [entry, c.entry, 'entry'], [register, c.register, 'registration']]) {
    const sends = walk(fn.to, REC_INLINE_SPAN).filter((o) => img[o] === 0x85 && img[o + 1] === code && (callAt(img, o + 2) || (img[o + 2] === 0x18 && callAt(img, o + 3)))).length;
    if (sends !== 1) throw new Error(`${rule}: the recorder's ${what} ${D(fn.to)} sends code 0x${code.toString(16)} ${sends} times to its first return, want once`);
  }
  const opens = callsTo(img, open.to).filter((p) => p !== open.at), mk = opens.length === 1 ? entryOf(img, opens[0], REC_INLINE_SPAN) : undefined;
  if (mk === undefined) throw new Error(`${rule}: ${opens.length} calls of the recorder's open ${D(open.to)} outside the recorder, want one in a called function (rec_make_file)`);
  // the record step: rec_make_file, or (E132's) rec_file_destination_record, the function of its trace, which takes
  // the packet in a3 and RecordDevice's address first, `mov a0,a3; .. mov RD,a0; add a3,a0`, keeps it at (16,sp) and
  // calls rec_make_file for its bit 0, `mov (16,sp),a0; movhu (a0),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call MK`
  let RecordDevice = null;
  if (rc.to !== mk) {
    const dest = recTraced(img, scan, rule, 'rec_file_destination_record', 0x3101), dw = dest === rc.to ? walk(dest, REC_INLINE_SPAN) : [];
    const rd = dw.find((p) => img[p] === 0x90 && bytesAt(img, p + 2, [0xf1, 0x7c, 0x95, 0x00]));
    // (the call after the test, past the function's early return: the one call of rec_make_file in its span)
    const bit0 = callsTo(img, mk).filter((p) => p > dest && p < dest + REC_INLINE_SPAN && bytesAt(img, p - REC_DEST_BIT0.length, REC_DEST_BIT0));
    const kept = rd === undefined ? undefined : dw.find((p) => p > rd && p < rd + REC_DEST_KEEP && img[p] === 0x43);
    if (dest !== rc.to || img[dest] !== 0x93 || kept === undefined || bit0.length !== 1 || img[bit0[0] - REC_DEST_BIT0.length + 1] !== img[kept + 1]) {
      throw new Error(`${rule}: REC_FILE's record step ${D(rc.to)} is neither rec_make_file ${D(mk)} nor a rec_file_destination_record that keeps RecordDevice's address and calls it for its bit 0`);
    }
    RecordDevice = img[rd + 1];
  }
  const mf = walk(mk);
  // the loop's end: Free, the reply
  const end = one(body, REC_INLINE_END, `ends of REC_FILE's loop ${D(e)} (Free's and Dst's tests, the reply)`);
  const Free = img[end + 2] - P, Mode = img[end + 16] - P, replyFn = callAt(img, end + 27).to, replyFrom = end + 32;
  if (traced('REC post_msg_main', 0x1101) !== replyFn) throw new Error(`${rule}: REC_FILE's reply ${D(replyFn)} is not the function of the "REC post_msg_main" trace`);
  // the size a send or receive passes the kernel with its file name: `mov SIZE,d1; mov FILE,a1`, one in the function
  const sizeIn = (fn, what) => {
    const v = walk(fn, REC_FN_SPAN), names = v.filter((p) => img[p] === 0xfc && img[p + 1] === 0xdd);
    const sizes = names.map((p) => (img[p - 3] === 0x2d ? p - 3 : bytesAt(img, p - 2, [0x81, 0x88]) ? v.filter((q) => q < p && bytesAt(img, q, [0x2c, null, null, 0x42, 0x08])).pop() : undefined));
    if (sizes.length !== 1 || sizes[0] === undefined) throw new Error(`${rule}: ${sizes.length} sizes with a file name in ${what} ${D(fn)}, want one`);
    return s16(sizes[0] + 1);
  };
  const size = sizeIn(recv.to, "REC_FILE's receive"), post = traced('REC post_msg', REC_POST_TRACE);
  if (sizeIn(post, 'the post') !== size) throw new Error(`${rule}: the post ${D(post)} sends another size than REC_FILE's receive (${size})`);
  const last = body[body.length - 1];
  const posts = halfLoads(img, Q).filter((p) => p < e || p > last).filter((p) => {
    let q = p, c = null;
    for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q);
    return c?.to === post;
  });
  if (!posts.length) throw new Error(`${rule}: no post of REC_FILE's queue ${h8(Q)} through ${D(post)} outside its task`);
  const ht = one(walk(recv.to, REC_FN_SPAN), [0xfa, 0x06, null, null, 0xcd], `reads of the shot's handle before a call in REC_FILE's receive ${D(recv.to)}`);
  // REC's module init: `mov 8191,d0; ret` right before the function of the "rec_main" trace
  const mainTrace = sites(REC_TRACE_NEXT, 0x1000);
  let init;
  for (const t of mainTrace) for (let p = t; p > t - REC_FN_SPAN && init === undefined; p--) if (bytesAt(img, p - 6, [0x2c, 0xff, 0x1f]) && isRet(img, p - 3) && runsTo(img, p, t)) init = entryOf(img, p - 6, REC_FN_SPAN);
  if (mainTrace.length !== 1 || init === undefined) throw new Error(`${rule}: ${mainTrace.length} "rec_main" traces, no REC module init ending right before its function`);
  // rec_jpeg_exec: the packet's shot record and Mode, the buffer, the results; the header maker's HeaderSize
  const exec = traced('rec_jpeg_exec', REC_ENTRY_TRACE), make = traced('rec_jpeg_make_image', REC_ENTRY_TRACE), header = traced('rec_jpeg_make_header', REC_ENTRY_TRACE);
  const ex = walk(exec), hd = walk(header);
  if (!bytesAt(img, finish - 5, REC_INLINE_SHOT) || img[finish - 3] - P !== Mode) throw new Error(`${rule}: REC_FILE's finish trace ${D(finish)} does not follow \`movhu (Mode + P,sp),d0; mov (pExifParam + P,sp),a2\` with the loop's Mode (+${Mode})`);
  const pExifParam = img[finish - 1] - P, first = callsIn(ex)[0]?.at ?? exec;
  // (E130's form keeps the packet in a2, E132's in a3: REC_INLINE_EXEC)
  const takes = ex.filter((p) => p < first && ((img[p] === 0x92 && ((bytesAt(img, p + 1, [0xfa, 0x2e]) && s16(p + 3) === pExifParam) || bytesAt(img, p + 1, [0x90, pExifParam, 0xf1, 0x78])))
    || (img[p] === 0x93 && bytesAt(img, p + 1, [0xfa, 0x2b]) && s16(p + 3) === pExifParam)));
  if (takes.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} does not take the shot's record from the packet's +${pExifParam} (\`mov a0,a2\`, then \`mov (d16,a2),a3\` or \`mov imm8,a0; add a2,a0\`; or \`mov a0,a3; mov (d16,a3),a2\`) before its first call`);
  if (!callsIn(ex).some((c) => c.to === make) || !callsIn(ex).some((c) => c.to === header)) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} does not call rec_jpeg_make_image ${D(make)} and rec_jpeg_make_header ${D(header)}`);
  const xf = REC_INLINE_EXEC[img[takes[0]] === 0x92 ? 0 : 1];
  const keep = one(ex, xf.keep, `keeps of the file's buffer \`${xf.what}\` in rec_jpeg_exec ${D(exec)}`);
  const bf = one(ex, xf.buffs, `sets of the buffers from Size in rec_jpeg_exec ${D(exec)}`);
  const hs = one(hd.filter((p) => img[p] === 0xfc && img[p + 1] === 0xcc && u32(img, p + 2) < 0x10000 && bytesAt(img, p + 6, [0xfa, 0x10])), [0xfc], `stores of HeaderSize in rec_jpeg_make_header ${D(header)}`);
  const ia = one(walk(traced('rec_bracket_update', REC_ENTRY_TRACE)), [0x80, 0x01, 0xfa, 0x53], 'sets of ImgAspect to 1 in rec_bracket_update');
  const ImgAspect = s16(ia + 4);
  if (!hits(hd, [0xfa, 0x40, ImgAspect & 0xff, ImgAspect >> 8]).length) throw new Error(`${rule}: rec_jpeg_make_header ${D(header)} does not read ImgAspect (+${ImgAspect})`);
  const fl = one(mf, REC_INLINE_FILL, `fills of the file context's Media and FileType in rec_make_file ${D(mk)}`);
  if (img[fl + 12] !== img[fl + 5] + 2) throw new Error(`${rule}: rec_make_file ${D(mk)} does not store FileType right after Media in its context`);
  const ob = walk(open.to, REC_INLINE_SPAN);
  const dcf = one(ob, [0x80, 0x01, 0xf8, 0x2c, null, 0xf0, 0x73], `sets of the DCF block's op through the context in the open ${D(open.to)}`);
  const fn = one(ob, [0xf8, 0x07, 0x18, 0xf8, 0x14], `stores of the DCF block's fnode in the context in the open ${D(open.to)}`);
  // the EXIF module: the template's copy right after its init's return, no cache flush before it; the dates; the tags
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const cp = o - 1, t = u32(img, cp + 2);
    if (!bytesAt(img, cp, EXIF_COPY) || !bytesAt(img, cp - 3, [0xdf, 0x00, 0x04]) || callAt(img, cp - 10)?.len === 7) continue;
    const inner = entryOf(img, cp - 3, REC_FN_SPAN);
    if (inner !== undefined && bytesAt(img, inner, [0xfc, 0xdc, ...le32(t)]) && bytesAt(img, inner - EXIF_INIT.length, EXIF_INIT)) copies.push({ cp, t, init: inner - EXIF_INIT.length });
  }
  const dts = [];
  for (let o = img.indexOf(0xfa); o >= 0; o = img.indexOf(0xfa, o + 1)) {
    for (const form of EXIF_DATES_I) if (bytesAt(img, o, form.pat) && callAt(img, o + form.pat.length)) dts.push({ o, form });
  }
  if (copies.length !== 1 || dts.length !== 1) throw new Error(`${rule}: ${copies.length} EXIF template copies after an init without a cache flush and ${dts.length} date sets of this version's forms, want one each`);
  const [{ cp: copy, t: template, init: exifInit }] = copies, [{ o: dt, form }] = dts, fmt = callAt(img, dt + form.pat.length);
  const c1 = dt + form.pat.length + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) throw new Error(`${rule}: the date set ${D(dt)} does not copy its date twice`);
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + form.code), copy: 0x50000000 + callAt(img, c1 + 7).to, original: u16(dt + 2), created: u16(c1 + 5), modified: u16(c2 + 5) };
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) throw new Error(`${rule}: ${dtTag.length} EXIF DateTime tag entries, want one`);
  const tag = new Map();
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) if (!tag.has(u16(o))) tag.set(u16(o), u32(img, o + 8));
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110, 0xa404].every((t) => tag.has(t))) throw new Error(`${rule}: the EXIF tag table ${D(lo)} does not hold the date set's dates`);
  // the camera's clock setting and its clock read, the one the recorder calls
  const unset = oneAt(img, CLOCK_UNSET_RET, rule, 'clock settings'), clockRead = unset === null ? -1 : unset + CLOCK_UNSET_RET.length + 2;
  const set = unset !== null && callAt(img, clockRead) ? entryOf(img, unset, REC_FN_SPAN) : undefined;
  if (set === undefined || clock.to !== clockRead) throw new Error(`${rule}: no clock setting ending \`mov 10499,d0; movhu d0,(8,a2); ret\` before the recorder's clock read ${D(clock.to)}`);
  const fields = { pExifParam, HandleTarget: s16(ht + 2), BuffAddr1: s16(bf + xf.baddr), BuffSize1: s16(bf + xf.bsize), HeaderSize: s16(hs + 8), Status, Mode,
    Media: img[fl + 2], Media2: null, RecordDevice, ImgAspect, Free, FileType: s16(fl + 8) };
  for (const [name, at] of Object.entries(fields)) if (at !== null && (at < 0 || at + REC_FIELDS[name] > size)) throw new Error(`${rule}: ${name} (+${at}) does not lie in the ${size}-byte packet`);
  return {
    exif: {
      init: 0x50000000 + exifInit, cflush: null, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4,
      time: u16(dt + form.time), date, tags: { make: tag.get(0x010f), model: tag.get(0x0110), zoom: tag.get(0xa404) }, crop: [],
    },
    init: 0x50000000 + init,
    task: { id: row.id, entry: row.entry, flag: null, queue: Q, handled: 0x50000000 + handled },
    packet: { size, post: 0x50000000 + post, fields },
    jpeg: { exec: 0x50000000 + exec, make_image: 0x50000000 + make, header: u32(img, hs + 2), fill: null, fill_return: null, image: { record: null, addr: s16(keep + xf.addr), size: s16(bf + xf.size) } },
    contexts: null, context: { at: 0x50000000 + register.to, dcf: img[dcf + 4], fnode: img[fn + 5] },
    reply: { fn: 0x50000000 + replyFn, from: 0x50000000 + replyFrom },
    clock_set: 0x50000000 + set, clock_read: 0x50000000 + clockRead,
  };
}
// The E118 family's REC header maker (recFileFrame's part of fact 'rec_file', below; docs/model-survey.md findings 102
// to 104): REC_IMAGE's header maker of an older REC version than E143's, whose packet has no dump (no "pExifParam " in
// the image) and whose REC_FILE receives in another form than recFile's (no load of "rec_file.c", finding 93; rec.c
// has a 216-byte receive, 0x5050bbec with eight callers, of which recFileFrame reads REC_FILE's). D on E122 unless
// tagged:
// - REC's functions by their traces, as recFile reads them (the table {"ERROR TRACE ID", 1}, {"rec_main", 2}, E122
//   0x5061cde8, 165 names; a trace `or 0x31000000,d0; ...; mov (id - 1) << 16 | line,d1`): exec, the traced
//   rec_jpeg_exec that calls the traced rec_jpeg_make_image (E122 0x50515ab1, its call 0x50515b4f to 0x50515c18);
//   make_header, the traced rec_jpeg_make_header that exec calls (0x50515b67 -> 0x50515cbb, where the encode left the
//   packet's +14 0). Another function has the key of rec_jpeg_make_header's trace on E118, and of its and
//   rec_jpeg_exec's on E120 (X): it traces through iseq's own trace function, with a string in a0 (E118 0x504e732e ->
//   0x504df25f; E120 0x504c15d8 -> 0x504b9a22, whose first 48 bytes are the same, D), and recTraceSites leaves it out
// - packet.fields: rec_jpeg_exec opens `mov a0,a3; mov (P,a3),d3; mov M,a2; add a0,a2; movhu (a2),d0`, pExifParam P,
//   the shot's EXIF parameter block (124 on E122, 188 on E118 and E120), and Mode M (68), which rec_make_image
//   dispatches on (0x50510ca8: 4097 to rec_make_image_exec 0x50510d0e, which calls rec_jpeg_exec at 0x50510da6); it
//   keeps the file's buffer from REC's pool (0x50517600) at Addr, `mov d0,(8,sp); mov d0,(B,a3)` (200; 264), which the
//   header maker loads, `mov (S,sp),a0; mov (B,a0),d0`, and HeaderSize, the header maker's `mov H,d0; mov d0,(F,a0)`
//   (196; 260). The names are E143's for the same uses (I: no dump names them here). size, the bytes REC's post sends
//   (the function of the "REC post_msg_main" trace, `mov SIZE,d1; mov "rec.c",a1; call`: 216 on E122, 0x5050bcaf; 280
//   on E118 and E120)
// - jpeg.header: H (41984 on the three), after which the header maker writes SOI and APP1's head to the buffer, `mov
//   0xd8ff,d0; movhu d0,(a0)`, 0xe1ff at +2, the length 41982 at +4 and "Exif\0\0" (0x5051623c..0x5051626d), then has
//   the EXIF module's serializer write the TIFF data at +12 (0x5052b526, the port's place of E143's 0x50429935, X)
// - exif: the EXIF module's init `call; clr d0; ret` (0x5052b4d9), the template's init right after it, which loads the
//   template T into a0 first (`mov T,a0`, 0x5052b4e2; it ends in three stores, without E143's cache flush), and the
//   template's copy right after that one's ret, `mov T,a1; mov -N,d1; setlb; mov (a1),d0; inc4 a1; mov d0,(a0); inc4
//   a0; inc d1; lne; retf` (0x5052b50b; size 4N: 22080 on E122, 20084 on E118, 20004 on E120); the EXIF set's dates,
//   `mov (8,sp),a2; mov (8,sp),a3; add DTO,a2; add TIME,a3; mov a2,a0; mov a3,a1; mov CODE,d0; call FORMAT`
//   (0x5052dcff: the time record TIME 18404, E118 18340, E120 18284; CODE 0x4200, DateTimeOriginal 2313), then DTO
//   copied twice as E143's (CreateDate 2333, DateTime 1364); tags: Make's and Model's offsets in the EXIF tag table
//   (as recFile reads it: 1480 and 1504 on the three), whose three dates must be the date set's
// - clock: the camera's clock setting, the one function of the image that ends `mov 10499,d0; movhu d0,(8,a2); ret`
//   (E122 0x50167f55; E143's 0x5012b7a7 ends so), and the clock read right after it (0x50167f73, the port's place of
//   E143's 0x5012b7cd, X: one such end on each of the three)
// Found on E122, E118 and E120, none on the other 16 images (X). Returns undefined where no traced rec_jpeg_exec of
// that opening calls rec_jpeg_make_image; throws where one does and a part after it is not found, or found twice.
const REC_HDR_OPEN = [[0x93, 0xf8, 0x0f], [0x93, 0xfa, 0x0f]];       // mov a0,a3; mov (d8 / d16,a3),d3
const REC_HDR_SIZE = [0xfc, 0xcc, null, null, 0x00, 0x00, 0xfa, 0x10];   // mov H,d0 (H below 0x10000); mov d0,(d16,a0)
const REC_HDR_SOI = [0xfc, 0xcc, 0xff, 0xd8, 0x00, 0x00, 0xf0, 0x70], REC_HDR_APP1 = [0xfc, 0xcc, 0xff, 0xe1, 0x00, 0x00, 0xf8, 0x70, 0x02];
const EXIF_DATES_OLD = [0x5e, null, 0x5f, null, 0xfa, 0xd2, null, null, 0xfa, 0xd3, null, null, 0x98, 0x9d, 0x2c, null, null, 0xdd];
const CLOCK_SET_END = [0x2c, 0x03, 0x29, 0xf8, 0x72, 0x08];
const REC_HDR_SPAN = 0x700, REC_HDR_POST_SPAN = 0x60, REC_HDR_TEMPLATE_SPAN = 0x40;
export function recHeader(img) {
  const rule = 'recHeader', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8, text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const body = (fn, span = REC_HDR_SPAN) => { const at = []; for (let p = fn; p < fn + span && !isRet(img, p); p = step(p)) at.push(p); return at; };
  const calls = (fn) => body(fn).map((p) => callAt(img, p) && { at: p, to: callAt(img, p).to }).filter(Boolean);
  // REC's trace table, and the functions that hold each name's trace of a kind
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  const traced = (name, kind) => new Set(recTraceSites(img, scan, name, kind).map((t) => entryOf(img, t, REC_FN_SPAN)));
  const makes = [...traced('rec_jpeg_make_image', REC_ENTRY_TRACE)].filter((e) => e !== undefined);
  const execs = [...traced('rec_jpeg_exec', REC_ENTRY_TRACE)].filter((e) => e !== undefined && REC_HDR_OPEN.some((o) => bytesAt(img, e, o))
    && calls(e).some((c) => makes.includes(c.to)));
  if (execs.length > 1) throw new Error(`${rule}: ${execs.length} traced rec_jpeg_exec of the family's opening call rec_jpeg_make_image (${execs.map(D).join(', ')}), want one`);
  if (!execs.length) return undefined;
  const [exec] = execs, wide = img[exec + 1] === 0xfa, pParam = wide ? s16(exec + 3) : img[exec + 3] << 24 >> 24, m = exec + (wide ? 5 : 4);
  if (!bytesAt(img, m, [0x9a, null, 0xf1, 0x72, 0xf0, 0x62])) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} does not take Mode as \`mov M,a2; add a0,a2; movhu (a2),d0\` at ${D(m)}`);
  const pMode = img[m + 1] << 24 >> 24, make = calls(exec).find((c) => makes.includes(c.to)).to;
  const keep = body(exec).filter((p) => bytesAt(img, p, [0x42, 0x08, 0xfa, 0x13]));
  if (keep.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} keeps ${keep.length} results as \`mov d0,(8,sp); mov d0,(B,a3)\`, want one (the buffer)`);
  const pAddr = s16(keep[0] + 4);
  // the header maker: the traced rec_jpeg_make_header exec calls; its buffer, HeaderSize, SOI and APP1's head
  const headerFns = traced('rec_jpeg_make_header', REC_ENTRY_TRACE), mh = calls(exec).filter((c) => headerFns.has(c.to));
  if (mh.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} calls ${mh.length} traced rec_jpeg_make_header, want one`);
  const hdr = mh[0].to, hb = body(hdr);
  const sizes = hb.filter((p) => bytesAt(img, p, REC_HDR_SIZE)), sois = hb.filter((p) => bytesAt(img, p, REC_HDR_SOI));
  const bufs = hb.filter((p) => img[p] === 0x5c && bytesAt(img, p + 2, [0xfa, 0x00]) && s16(p + 4) === pAddr);
  const param = hb.slice(0, 4).some((p) => (bytesAt(img, p, [0xf1, 0xd0, 0x28]) && img[p + 3] << 24 >> 24 === pParam) || (bytesAt(img, p, [0xf1, 0xd0, 0xfa, 0xc0]) && s16(p + 4) === pParam));
  const app1 = sois.length === 1 && hb.some((p) => p > sois[0] && p < sois[0] + REC_TRACE_GAP && bytesAt(img, p, REC_HDR_APP1));
  if (sizes.length !== 1 || sois.length !== 1 || !app1 || !bufs.length || !param) {
    throw new Error(`${rule}: the header maker ${D(hdr)}: ${sizes.length} HeaderSize stores, ${sois.length} SOI writes${sois.length === 1 ? ` (APP1's head ${app1 ? '' : 'not '}after it)` : ''}, ${bufs.length} loads of Addr (+${pAddr}), the EXIF parameters ${param ? '' : 'not '}from +${pParam}`);
  }
  const header = u32(img, sizes[0] + 2), pHeader = s16(sizes[0] + 8);
  // the packet's size: what REC's post sends
  const posts = [...traced('REC post_msg_main', REC_POST_TRACE)];
  if (posts.length !== 1 || posts[0] === undefined) throw new Error(`${rule}: the trace of "REC post_msg_main" in ${posts.length} functions, want one`);
  const sends = body(posts[0], REC_HDR_POST_SPAN * 4).filter((p) => img[p] === 0x2d && bytesAt(img, p + 3, [0xfc, 0xdd]) && callAt(img, p + 9) && /\.c$/.test(text(u32(img, p + 5) - base)));
  if (sends.length !== 1) throw new Error(`${rule}: REC's post ${D(posts[0])} sends ${sends.length} times with \`mov SIZE,d1; mov FILE,a1; call\`, want once`);
  const size = s16(sends[0] + 1);
  if (Math.max(pParam + 4, pMode + 2, pAddr + 4, pHeader + 4) > size) throw new Error(`${rule}: the packet's fields (+${pParam}, +${pMode}, +${pAddr}, +${pHeader}) do not lie in its ${size} bytes`);
  // the EXIF module: its init, the template's init right after it, the template's copy right after that
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const c = o - 1, t = u32(img, c + 2);
    if (!bytesAt(img, c, EXIF_COPY) || !bytesAt(img, c - 3, [0xdf, 0x00, 0x04])) continue;
    const init = [...Array(REC_HDR_TEMPLATE_SPAN).keys()].map((k) => c - 3 - k).find((e) => bytesAt(img, e - EXIF_INIT.length, EXIF_INIT) && bytesAt(img, e, [0xfc, 0xdc, ...le32(t)]) && runsTo(img, e, c - 3));
    if (init !== undefined) copies.push({ c, t, init: init - EXIF_INIT.length });
  }
  if (copies.length !== 1) throw new Error(`${rule}: ${copies.length} EXIF template copies right after a template init that loads the template, want one`);
  const [{ c: copy, t: template, init: exifInit }] = copies;
  const dt = oneAt(img, EXIF_DATES_OLD, rule, 'EXIF date sets of the family\'s form');
  if (dt === null) throw new Error(`${rule}: no EXIF date set of the family's form`);
  const fmt = callAt(img, dt + 17), c1 = dt + 17 + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) throw new Error(`${rule}: the EXIF date set ${D(dt)} is not followed by its two copies`);
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + 15), copy: 0x50000000 + callAt(img, c1 + 7).to, original: s16(dt + 6), created: s16(c1 + 5), modified: s16(c2 + 5) };
  const time = s16(dt + 10);
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) throw new Error(`${rule}: ${dtTag.length} EXIF tag tables' DateTime, want one`);
  const tag = new Map();
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) if (!tag.has(u16(o))) tag.set(u16(o), u32(img, o + 8));
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110].every((t) => tag.has(t))) {
    throw new Error(`${rule}: the EXIF tag table's dates (${[0x0132, 0x9003, 0x9004].map((t) => tag.get(t)).join(', ')}) are not the date set's (${date.modified}, ${date.original}, ${date.created}), or it has no Make or Model`);
  }
  // the camera's clock setting and its clock read right after it
  const ends = [];
  for (let o = img.indexOf(0x2c); o >= 0; o = img.indexOf(0x2c, o + 1)) if (bytesAt(img, o, CLOCK_SET_END) && isRet(img, o + 6)) ends.push(o);
  if (ends.length !== 1) throw new Error(`${rule}: ${ends.length} clock settings' ends (\`mov 10499,d0; movhu d0,(8,a2); ret\`), want one`);
  const read = ends[0] + 9, set = entryOf(img, ends[0], REC_FN_SPAN);
  if (set === undefined || !callAt(img, read) || !isRet(img, read + callAt(img, read).len)) throw new Error(`${rule}: the clock setting's end ${D(ends[0])} has no entry, or no clock read (a call and a return) right after it`);
  return {
    exif: { init: 0x50000000 + exifInit, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4, time, date, tags: { make: tag.get(0x010f), model: tag.get(0x0110) } },
    clock: { set: 0x50000000 + set, read: 0x50000000 + read },
    packet: { size, fields: { pExifParam: pParam, Mode: pMode, Addr: pAddr, HeaderSize: pHeader } },
    jpeg: { exec: 0x50000000 + exec, make_image: 0x50000000 + make, make_header: 0x50000000 + hdr, header },
  };
}
// The E118 family's REC_FILE task (fact 'rec_file' in recFile's shape, src/lab/rec.mjs; docs/model-survey.md findings
// 143 to 145), read where recHeader reads the family's header maker (its exif, clock, jpeg and the packet's
// pExifParam, Mode, Addr and HeaderSize are that rule's), at the port's place of E143's CPU 0 kcb. The family's REC is
// neither recFile's version (no "rec_file.c" receive, no flag) nor recFileQueue's (no packet dump, no "REC post_msg"
// trace, no static file context): REC_FILE keeps the packet on its task's stack and rec_file_record its file context
// in its own frame. D on E122 unless tagged (E118 and E120: X, the rule; their forms differ where said):
// - packet.size, the receive: REC's receive wrapper, `mov a0,a2; mov -1,d1; mov d1,(4,sp); mov LINE,d1; mov d1,(8,sp);
//   mov SIZE,d1; mov "rec.c",a1; call` (0x5050bbec: SIZE 216, recHeader's packet.size; REC's queue read below it
//   0x5051869e), one such function, which then tests the shot's abort word, `mov (HandleTarget,a2),d1; udfu01
//   N,d0` (0x5050bc20: the table 0x618b9be4 by the packet's +12 and HandleTarget - 1, so HandleTarget is from 1; N
//   320, a row of 40 shots, on E118 and E120 224)
// - task {id, entry, queue, handled}: the static task (taskRows) that opens `movm [d2,a2],(sp); add -N,sp; mov sp,a2;
//   inc4 a2` (E120 `add 8,a2`: the packet at sp + 4, E120 sp + 8) `; movhu (Q),d0; mov a2,a0; exth d0; call RECEIVE`
//   (33, 0x5050ff06; Q 0x60041136, the word of the queue the object-name table names REC_EXEC_FILE, 78, X) and whose
//   record step reaches the DCF open's builder within REC_FRAME_REACH calls. Its loop: `movhu (Mode,sp),d1; mov 60,d0;
//   call` (0x5051062a: a note of the running task), on E118 rec_file_start_process (0x504f70fd), then `movhu
//   (NoRecord,sp),d0; cmp 1,d0; bne L`: 1 frees the buffers and takes the packet's Status (`movhu (Status,sp),d2`),
//   else L: `mov a2,a0; call RECORD; mov d0,d2` (handled: that `mov`, d0 the status; RECORD rec_make_file 0x5050ff88,
//   on E118 rec_file_destination_record 0x504f6bae, which calls it); rec_file_finish_process (0x50510583; none on
//   E120); then the reply's test, `movhu (Free,sp),d1; cmp 0,d1; bne R; movhu (Dst,sp),d1; cmp 0,d1; bne SKIP; R:
//   movhu (Mode,sp),d1; mov 62,d0; call; mov a2,a0; mov d2,d0; exthu d0; call REPLY` (0x5050ff4b: the reply unless
//   Free is 0 and Dst is not; the names E143's for the same uses, I: E143's REC_FILE tests Free alone, 0x5053f3a5, and
//   its rec_bracket_update the word at Dst's place with Mode 4097 as the family's does, 0x5053b42f and 0x5050d14c);
//   the loop ends on a status of 8064 to 8191
// - reply {fn, from}: REPLY, REC's reply to the packet's ObjResponse, `mov (8,a2),d0` then 12 bytes {Status, the
//   packet's +16, +20} sent with "rec.c" (0x5050bb96, the send 0x505186eb), and its return in REC_FILE (0x5050ff6b)
// - packet.post: REC's post of a packet (a0) to a queue (d0), the one `mov d2,d0; mov SIZE,d1; mov "rec.c",a1; call`
//   (0x5050bc4a, the send at 0x5050bcae), which REC_IMAGE's task calls with Q for a still (0x50510c2b: every load of Q
//   outside REC_FILE's task but the object-name list's leads to it, X)
// - packet.fields past recHeader's: Status, NoRecord, Free and Dst from the task (less the packet's place in its
//   frame); HandleTarget from the receive; ImgAspect, rec_jpeg_exec's `movbu (ImgAspect,a3),d1` before its buffer's
//   size (0x50515ae1: the size's table takes ImgAspect - 1, 0x50519ec5); Size, its `mov (Size,a3),d1; mov d1,(12,sp)`
//   after the header maker, and BuffSize1 and BuffAddr1, `mov (12,sp),d0; mov d0,(BuffSize1,a3); mov (8,sp),d0; mov
//   d0,(BuffAddr1,a3)` (0x50515b6c, 0x50515ba0); Media and FileType, the two halfwords the record's code copies into
//   the file context, `movhu (Media,aN),d0; movhu d0,(S,sp); movhu (FileType,aN),d0; movhu d0,(S + 2,sp)` (0x505100ec:
//   the context's +64, which the open's builder makes the DCF block's drive, and +66, the index of the extension's
//   table 0x6063e664, 1 `JPG`); RecordDevice where the task's record step is rec_file_destination_record (E118),
//   `movhu (a2),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call rec_make_file` with a2 the packet's field, `mov N,a2; add
//   a0,a2` (0x504f6c22, N 74: bit 0 the card, as E143's 0x50540392; bit 2 another destination, 0x504f6ce0; the count
//   of its bits must be 1, 0x504f6bd7), none where the step is rec_make_file itself. E122: Status 14, Mode 68, Media
//   72, Dst 76, NoRecord 106, HandleTarget 120, pExifParam 124, ImgAspect 136, Free 140, BuffAddr1 172, BuffSize1 176,
//   HeaderSize 196, Addr 200, Size 204, FileType 208; E118 and E120 (X, the rule): the same to NoRecord, then
//   HandleTarget 184, pExifParam 188, ImgAspect 200, Free 204, BuffAddr1 236, BuffSize1 240, HeaderSize 260, Addr 264,
//   Size 268, FileType 272
// - record: the DCF steps rec_file_record makes with its file context (a0, `mov (K,sp),a0; call`): open, the one
//   function that loads `xxxO` (0x505162f8: the DCF block +2 Media, +4 `xxxOLYMP`, +16 and +20 the stamp packed from
//   the time record, sent synchronously with code 0x32 to the queue of the word file_queue, 0x600410de, the
//   file module's, through 0x5004c303; the fnode back at +24, its letter `_` where the record's +18594 is 1, its
//   extension by FileType); reserve, the call after it (0x50516481: mode 2 at the context's +72, then alloc, the file
//   system's own allocation, `mov 2,d0; mov d0,(a1); movhu (a3),d0; mov (48,a2),d1; mov (36,a2),a0; call`,
//   0x50566a01 -> 0x5056f91d in REC_FILE's task, with mode 0 where 2 finds none; the first cluster to the context's
//   +16 and +20, 0x50516911); write, the next (0x50516511: post, 0x50516530, builds the chain write's block, +6 Media,
//   +8 the cluster, +12 the sector in it, +16 the sectors, +20 the buffer, +28 the mode, +32 the cluster, +36 the
//   bytes, and sends {the id of the word reply_queue, , 0x54, the block} to file_queue with no wait, `mov 84,d0; mov
//   d0,(20,sp); movhu (reply_queue),d0`; wait, 0x5051661b, receives 12 bytes from reply_queue, 0x60041144, the queue
//   named REC_POST_FILE, 85, and returns their first halfword; the loop repeats while that is 0xbb01); entry and
//   register, the two that send 0x66 and 0x33 synchronously (0x50516667: the block of the 96-byte recorder's form,
//   docs/model-survey.md finding 122; 0x5051679a: the fnode's +88 kind, +44 first cluster, +48 size). FILECLBK
//   answers reply_queue: its reply (fact 'storage' fileclbk.reply, 0x50577e41) sends {status, the message's +4, its
//   block} to the message's +0 where that is not 0 (0x50577e41..0x50577e5e). On E120 rec_make_file holds the steps
//   itself (no rec_file_record function, 0x504d08f7)
// - init: REC's module init, the function that ends `mov 8191,d0; ret` right before REC_MAIN's task, the function of
//   the "rec_main" trace (0x5050b8d0 before 0x5050b912, recFileQueue's read with the family's trace kind 0x1001)
// - contexts null: the file context is rec_file_record's frame's (0x505100bb: sp + 20 of 364 bytes), so the lab takes
//   the file from the registration's block at FILECLBK's reply; exif.cflush, jpeg.fill null, exif.crop [] and
//   exif.tags.zoom null: no cache flush, no fill, and the header maker divides by none of the block's zeros (X)
// Returns undefined where recHeader reads no header maker; throws where it does and a part is not found in its form,
// or is found twice.
const REC_FRAME_RECV = [0x92, 0x85, 0xff, 0x46, 0x04, 0x2d, null, null, 0x46, 0x08, 0x2d, null, null, 0xfc, 0xdd];
const REC_FRAME_TASK = [0xcf, 0xa0, 0xfa, 0xfe, null, null, 0x3e], REC_FRAME_QUEUE = [0xfc, 0xac, null, null, null, null, 0x98, 0x18];
const REC_FRAME_OPEN = [0xfc, 0xcc, 0x78, 0x78, 0x78, 0x4f], REC_FRAME_ALLOC = [0x80, 0x02, 0x61, 0xf0, 0x63, 0xf8, 0x06, null, 0xf8, 0x22, null];
const REC_FRAME_WRITE = [0x80, 0x54, 0x42, 0x14, 0xfc, 0xac], REC_FRAME_REPLY = [0x80, 0x3e], REC_FRAME_REPLY_ARGS = [0x98, 0x88, 0x1c];
const REC_FRAME_SPAN = 0x400, REC_FRAME_LOOP = 0x100, REC_FRAME_REACH = 3, REC_FRAME_FILL = 0x80;
const REC_FRAME_FIELDS = { pExifParam: 4, Mode: 2, Addr: 4, HeaderSize: 4, Status: 2, NoRecord: 2, Free: 2, Dst: 2, HandleTarget: 4, ImgAspect: 1, Size: 4,
  BuffAddr1: 4, BuffSize1: 4, Media: 2, FileType: 2, RecordDevice: 2 };
export function recFileFrame(img, kcb) {
  const hdr = recHeader(img);
  if (hdr === undefined) return undefined;
  const rule = 'recFileFrame', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8, text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const need = (v, what) => { if (v === undefined || v === null) throw new Error(`${rule}: ${what}`); return v; };
  // the instructions of a function (calls stepped over) to its end, the return that a called offset follows (an
  // error path's return in its middle does not end it: E118's rec_file_destination_record), and its calls
  const entries = new Set(callScan(img).to);
  const body = (fn, span = REC_FRAME_SPAN) => { const at = []; for (let p = fn; p < fn + span && !(isRet(img, p) && entries.has(p + 3)); p = step(p)) at.push(p); return at; };
  const called = new Map();
  const calls = (fn) => { if (!called.has(fn)) called.set(fn, body(fn).map((p) => callAt(img, p) && { at: p, to: callAt(img, p).to }).filter(Boolean)); return called.get(fn); };
  // a function's sends of a code, `mov CODE,d1; [exth d0;] call`: the offsets of their `mov`
  const sendsOf = (fn, code) => body(fn).filter((p) => img[p] === 0x85 && img[p + 1] === code && (callAt(img, p + 2) || (img[p + 2] === 0x18 && callAt(img, p + 3))));
  const off = (a) => a - 0x50000000, P = hdr.packet.fields, size = hdr.packet.size;
  const exec = off(hdr.jpeg.exec), makeHeader = off(hdr.jpeg.make_header);
  // REC's receive of the packet, and HandleTarget in its abort test
  const rv = need(oneAt(img, REC_FRAME_RECV, rule, 'receive wrappers'), 'no receive wrapper of REC\'s form');
  if (s16(rv + 11) !== size || text(u32(img, rv + 15) - base) !== 'rec.c') throw new Error(`${rule}: the receive ${D(rv)} takes ${s16(rv + 11)} bytes with "${text(u32(img, rv + 15) - base)}", want recHeader's ${size} with "rec.c"`);
  const recC = u32(img, rv + 15), queueRead = need(callAt(img, rv + 19), `the receive ${D(rv)} makes no call after its file name`).to;
  const udf = (p) => img[p + 1] === 0x14 && (img[p] === 0xfb || img[p] === 0xf9);          // udfu01 imm16 / imm8,d0
  const ht = body(rv, REC_FN_SPAN).filter((p) => (bytesAt(img, p, [0xf8, 0x06]) && udf(p + 3)) || (bytesAt(img, p, [0xfa, 0x06]) && udf(p + 4)));
  if (ht.length !== 1) throw new Error(`${rule}: the receive ${D(rv)} indexes its abort table by ${ht.length} fields (\`mov (HandleTarget,a2),d1; udfu01 N,d0\`), want one`);
  const HandleTarget = img[ht[0]] === 0xf8 ? img[ht[0] + 2] : u16(ht[0] + 2);
  // REC's post and reply, by what they send with "rec.c": the packet (`mov d2,d0; mov SIZE,d1`), 12 bytes (`mov 12,d1`)
  const sendAt = (pat, what) => {
    const at = need(oneAt(img, [...pat, 0xfc, 0xdd, ...le32(recC)], rule, what), `no ${what}`);
    return need(entryOf(img, at, REC_FN_SPAN), `the ${what} at ${D(at)} lies in no function`);
  };
  const post = sendAt([0x88, 0x2d, size & 0xff, size >> 8], 'post of a packet'), reply = sendAt([0x85, 0x0c], 'reply of 12 bytes');
  // the DCF open's builder, and the synchronous send of its code
  const C = STORAGE_LIB.rec.codes, openAt = need(oneAt(img, REC_FRAME_OPEN, rule, 'loads of `xxxO`'), 'no DCF open builder (no load of `xxxO`)');
  const open = need(entryOf(img, openAt, REC_FN_SPAN), `the load of \`xxxO\` at ${D(openAt)} lies in no function`);
  // a builder's synchronous send of code: `movhu (W),d0; ...; mov CODE,d1; [exth d0;] call`: {queue: W, send}
  const sends = (fn, code, what) => {
    const at = sendsOf(fn, code);
    if (at.length !== 1) throw new Error(`${rule}: the ${what} ${D(fn)} sends code 0x${code.toString(16)} ${at.length} times, want once`);
    const q = [...Array(16).keys()].map((k) => at[0] - 6 - k).find((p) => bytesAt(img, p, [0xfc, 0xac]));
    return { queue: u32(img, need(q, `the ${what} ${D(fn)} loads no queue word before its send`) + 2), send: (callAt(img, at[0] + 2) ?? callAt(img, at[0] + 3)).to };
  };
  const opened = sends(open, C.open, 'DCF open');
  // the task: REC's loop on a packet in its frame whose record step reaches the open's builder
  const reaches = (fn, depth) => fn === open || (depth > 0 && fn >= 0 && fn < img.length && calls(fn).some((c) => reaches(c.to, depth - 1)));
  const tasks = [];
  for (const row of taskRows(img, kcb, rule)) {
    const e = row.entry - 0x50000000;
    if (e < 0 || e >= img.length || !bytesAt(img, e, REC_FRAME_TASK)) continue;
    let p = e + REC_FRAME_TASK.length, at;
    if (img[p] === 0x52) { at = 4; p += 1; } else if (img[p] === 0x22) { at = img[p + 1]; p += 2; } else continue;
    if (!bytesAt(img, p, REC_FRAME_QUEUE) || callAt(img, p + 8)?.to !== rv) continue;
    const Q = u32(img, p + 2), loop = body(p + 8, REC_FRAME_LOOP);
    // `movhu (NoRecord,sp),d0; cmp 1,d0; bne L`, and at L `mov a2,a0; call RECORD; mov d0,d2`
    const nr = loop.filter((q) => bytesAt(img, q, [0xf8, 0xbc]) && bytesAt(img, q + 3, [0xa0, 0x01, 0xc9]));
    if (nr.length !== 1) continue;
    const L = nr[0] + 5 + (img[nr[0] + 6] << 24 >> 24), rec = img[L] === 0x98 ? callAt(img, L + 1) : null;
    if (!rec || img[L + 1 + rec.len] !== 0x82 || !reaches(rec.to, REC_FRAME_REACH)) continue;
    tasks.push({ row, e, at, Q, loop, nr: nr[0], record: rec.to, handled: L + 1 + rec.len });
  }
  if (tasks.length !== 1) throw new Error(`${rule}: ${tasks.length} static tasks of REC's loop whose record step reaches the DCF open ${D(open)} (${tasks.map((t) => D(t.e)).join(', ')}), want one`);
  const [T] = tasks, sp8 = (q, what) => { if (img[q + 2] < T.at) throw new Error(`${rule}: ${what} at ${D(q)} reads sp + ${img[q + 2]}, below the packet (sp + ${T.at})`); return img[q + 2] - T.at; };
  const NoRecord = sp8(T.nr, 'the NoRecord test');
  // the branch not taken: the packet's Status as the loop's status, `movhu (Status,sp),d2`
  const st = T.loop.filter((q) => q > T.nr && q < T.handled && bytesAt(img, q, [0xf8, 0xbe]));
  if (st.length !== 1) throw new Error(`${rule}: REC_FILE ${D(T.e)} takes ${st.length} halfwords of its frame as its status between its NoRecord test and its record step, want one`);
  const Status = sp8(st[0], 'the status');
  // the reply: `movhu (Free,sp),d1; cmp 0,d1; bne; movhu (Dst,sp),d1; cmp 0,d1; bne; movhu (Mode,sp),d1; mov 62,d0;
  // call; mov a2,a0; mov d2,d0; exthu d0; call REPLY`
  const rp = T.loop.filter((q) => q > T.handled && bytesAt(img, q, REC_FRAME_REPLY) && callAt(img, q + 2) && bytesAt(img, q + 2 + callAt(img, q + 2).len, REC_FRAME_REPLY_ARGS));
  if (rp.length !== 1) throw new Error(`${rule}: REC_FILE ${D(T.e)} has ${rp.length} replies of the form \`mov 62,d0; call; mov a2,a0; mov d2,d0; exthu d0; call\` after its record step, want one`);
  const rc = rp[0] + 2 + callAt(img, rp[0] + 2).len + REC_FRAME_REPLY_ARGS.length, replied = callAt(img, rc), t = rp[0] - 17;
  if (replied?.to !== reply) throw new Error(`${rule}: REC_FILE's reply call at ${D(rc)} is not of REC's reply ${D(reply)}`);
  if (!bytesAt(img, t, [0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, 0x09, 0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, null, 0xf8, 0xbd]) || sp8(t + 14, 'the reply\'s Mode') !== P.Mode) {
    throw new Error(`${rule}: REC_FILE ${D(T.e)} does not test Free and Dst before its reply at ${D(rp[0])}`);
  }
  const Free = sp8(t, 'the Free test'), Dst = sp8(t + 7, 'the Dst test');
  // every other load of Q but one leads to the post (REC_IMAGE's), the one left is the object-name list's
  const end = T.loop[T.loop.length - 1], others = halfLoads(img, T.Q).filter((p) => p < T.e || p > end);
  const posts = others.filter((p) => { let q = p, c = null; for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q); return c?.to === post; });
  if (!posts.length || others.length - posts.length > 1) throw new Error(`${rule}: of the ${others.length} loads of REC_FILE's queue word ${h8(T.Q)} outside its task ${posts.length} lead to the post ${D(post)}, want all but the name list's`);
  // rec_jpeg_exec's fields
  const eb = body(exec), keep = eb.find((p) => bytesAt(img, p, [0x42, 0x08, 0xfa, 0x13]) && s16(p + 4) === P.Addr), mh = eb.find((p) => callAt(img, p)?.to === makeHeader);
  const aspects = eb.filter((p) => p < keep && (bytesAt(img, p, [0xfa, 0x47]) || bytesAt(img, p, [0xf8, 0x47])));
  const sizes = eb.filter((p) => p > mh && bytesAt(img, p, [0xfa, 0x07]) && bytesAt(img, p + 4, [0x46, 0x0c]));
  const buffs = eb.filter((p) => p > mh && bytesAt(img, p, [0x58, 0x0c, 0xfa, 0x13]) && bytesAt(img, p + 6, [0x58, 0x08, 0xfa, 0x13]));
  if (keep === undefined || mh === undefined || aspects.length !== 1 || sizes.length !== 1 || buffs.length !== 1) {
    throw new Error(`${rule}: rec_jpeg_exec ${D(exec)}: ${aspects.length} reads of ImgAspect before its buffer, ${sizes.length} of Size and ${buffs.length} stores of BuffSize1 and BuffAddr1 after its header maker, want one each`);
  }
  const ImgAspect = img[aspects[0]] === 0xfa ? s16(aspects[0] + 2) : img[aspects[0] + 2], Size = s16(sizes[0] + 2), BuffSize1 = s16(buffs[0] + 4), BuffAddr1 = s16(buffs[0] + 10);
  // the record's code: the calls of the open's builder with the file context, `mov (K,sp),a0; call OPEN`, the two
  // steps after each, and before each the context's Media and FileType
  const sites = callsTo(img, open).filter((p) => img[p - 2] === 0x5c);
  if (!sites.length) throw new Error(`${rule}: no call of the DCF open ${D(open)} with a file context of the caller's frame (\`mov (K,sp),a0\`)`);
  // (the context's steps after the open's call at p: the calls with the same `mov (K,sp),a0` before them)
  const stepsAfter = (p) => body(step(p)).filter((q) => img[q - 2] === 0x5c && img[q - 1] === img[p - 1] && callAt(img, q)).map((q) => callAt(img, q).to);
  const next2 = sites.map((p) => stepsAfter(p).slice(0, 2).join());
  if (new Set(next2).size !== 1 || next2[0].split(',').length !== 2) throw new Error(`${rule}: the steps after the DCF open's ${sites.length} calls differ or are not two (${next2.join('; ')})`);
  const [reserve, write] = next2[0].split(',').map(Number);
  // (`movhu (d8 / d16,aN),d0` and `movhu d0,(d8 / d16,sp)` at q: [the register or 'sp', the displacement, the length])
  const half = (q) => (img[q] === 0xf8 && (img[q + 1] & 0xfc) === 0x60 ? [img[q + 1] & 3, img[q + 2], 3] : img[q] === 0xfa && (img[q + 1] & 0xfc) === 0x60 ? [img[q + 1] & 3, u16(q + 2), 4]
    : img[q] === 0xf8 && img[q + 1] === 0x93 ? ['sp', img[q + 2], 3] : img[q] === 0xfa && img[q + 1] === 0x93 ? ['sp', u16(q + 2), 4] : null);
  const fills = [];
  for (const p of sites) {
    for (let q = p - REC_FRAME_FILL; q < p; q++) {
      const a = half(q), b = a && half(q + a[2]), c = b && half(q + a[2] + b[2]), d = c && half(q + a[2] + b[2] + c[2]);
      if (d && a[0] !== 'sp' && b[0] === 'sp' && c[0] === a[0] && d[0] === 'sp' && d[1] === b[1] + 2) fills.push({ at: q, media: a[1], type: c[1] });
    }
  }
  if (fills.length !== 1) throw new Error(`${rule}: ${fills.length} copies of the packet's Media and FileType into a file context before the DCF open's calls, want one`);
  const [{ media: Media, type: FileType }] = fills;
  // the reservation's allocation, the chain write's post and wait
  const al = body(reserve, REC_FN_SPAN).filter((p) => bytesAt(img, p, REC_FRAME_ALLOC) && callAt(img, p + REC_FRAME_ALLOC.length));
  if (al.length !== 1) throw new Error(`${rule}: the reservation ${D(reserve)} makes ${al.length} allocations of the form \`mov 2,d0; mov d0,(a1); ...; call\`, want one`);
  const alloc = callAt(img, al[0] + REC_FRAME_ALLOC.length).to, wc = calls(write);
  if (wc.length !== 2) throw new Error(`${rule}: the chain write ${D(write)} makes ${wc.length} calls, want its post and its wait`);
  const [{ to: wpost }, { to: wait }] = wc, wm = oneAt(img, REC_FRAME_WRITE, rule, 'chain write messages', wpost, wpost + REC_BUILD);
  // (from the message's code to its send: the reply queue's word, then the file module's)
  const words = [];
  for (let q = wm === null ? -1 : wm + 4; q >= 0 && q < wm + REC_FRAME_FILL && !callAt(img, q); q = step(q)) if (bytesAt(img, q, [0xfc, 0xac])) words.push(u32(img, q + 2));
  if (words.length !== 2 || words[1] !== opened.queue) throw new Error(`${rule}: the chain write's post ${D(wpost)} does not send code 0x${C.write.toString(16)} with a reply queue to the open's queue ${h8(opened.queue)} (${words.map(h8).join(', ')})`);
  const replyQueue = words[0], wr = body(wait, REC_FN_SPAN);
  if (!wr.some((p) => bytesAt(img, p, [0xfc, 0xac, ...le32(replyQueue)])) || !wr.some((p) => callAt(img, p)?.to === queueRead)) throw new Error(`${rule}: the chain write's wait ${D(wait)} does not read the reply queue ${h8(replyQueue)} through REC's queue read ${D(queueRead)}`);
  // the entry and the registration: the context's steps that send their codes as the open sends its own
  const ctxCalls = [...new Set(sites.flatMap(stepsAfter))];
  const sender = (code, what) => {
    const fns = ctxCalls.filter((fn) => sendsOf(fn, code).length === 1);
    if (fns.length !== 1) throw new Error(`${rule}: ${fns.length} of the file context's steps send code 0x${code.toString(16)} (the ${what}), want one`);
    const s = sends(fns[0], code, what);
    if (s.queue !== opened.queue || s.send !== opened.send) throw new Error(`${rule}: the ${what} ${D(fns[0])} does not send as the DCF open does (queue ${h8(opened.queue)}, send ${D(opened.send)})`);
    return fns[0];
  };
  const entry = sender(C.entry, 'directory entry'), register = sender(C.register, 'registration');
  // REC's module init: `mov 8191,d0; ret` right before the function of the "rec_main" trace
  const scan = need(recTraceScan(img, rule), 'no REC trace table');
  need(scan.ids.get(REC_TRACE_NEXT), 'the trace table names no "rec_main"');
  const mainTrace = [0x1000, 0x1001].flatMap((k) => recTraceSites(img, scan, REC_TRACE_NEXT, k));
  let init;
  for (const tr of mainTrace) for (let p = tr; p > tr - REC_FN_SPAN && init === undefined; p--) if (bytesAt(img, p - 6, [0x2c, 0xff, 0x1f]) && isRet(img, p - 3) && runsTo(img, p, tr)) init = entryOf(img, p - 6, REC_FN_SPAN);
  if (mainTrace.length !== 1 || init === undefined) throw new Error(`${rule}: ${mainTrace.length} "rec_main" traces, no REC module init ending right before its function`);
  // RecordDevice, where the task's record step is rec_file_destination_record (E118): its bit 0 the card, `movhu
  // (a2),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call rec_make_file`, a2 the packet's field (`mov N,a2; add a0,a2`)
  const rb = body(T.record), dev = rb.filter((p) => bytesAt(img, p, [0xf0, 0x62, 0xf8, 0xe0, 0x01, 0xa0, 0x01, 0xc9, null, 0x9c]) && callAt(img, p + 10));
  const devAt = rb.filter((p) => bytesAt(img, p, [0x9a, null, 0xf1, 0x72]));
  if (dev.length > 1 || (dev.length === 1 && (devAt.length !== 1 || devAt[0] > dev[0] || !reaches(callAt(img, dev[0] + 10).to, REC_FRAME_REACH - 1)))) {
    throw new Error(`${rule}: REC_FILE's record step ${D(T.record)} tests ${dev.length} device bits before a call and takes ${devAt.length} packet fields into a2, want none, or one of each before the record's call`);
  }
  const RecordDevice = dev.length ? img[devAt[0] + 1] : undefined;
  // (recFile's fields in its order, then the family's own)
  const fields = { pExifParam: P.pExifParam, HandleTarget, BuffAddr1, BuffSize1, HeaderSize: P.HeaderSize, Status, Mode: P.Mode, Media, ...(RecordDevice !== undefined && { RecordDevice }),
    ImgAspect, Free, FileType, NoRecord, Dst };
  for (const [name, at] of Object.entries({ ...fields, Addr: P.Addr, Size })) if (!(at >= 0 && at + REC_FRAME_FIELDS[name] <= size)) throw new Error(`${rule}: the packet's ${name} +${at} does not lie in its ${size} bytes`);
  const X = hdr.exif;
  return {
    exif: { init: X.init, cflush: null, template: X.template, copy: X.copy, size: X.size, time: X.time, date: X.date, tags: { ...X.tags, zoom: null }, crop: [] },
    init: 0x50000000 + init,
    task: { id: T.row.id, entry: T.row.entry, flag: null, queue: T.Q, handled: 0x50000000 + T.handled },
    packet: { size, post: 0x50000000 + post, fields },
    jpeg: { exec: hdr.jpeg.exec, make_image: hdr.jpeg.make_image, make_header: hdr.jpeg.make_header, header: hdr.jpeg.header, fill: null, fill_return: null, image: { record: null, addr: P.Addr, size: Size } },
    contexts: null, clock_set: hdr.clock.set, clock_read: hdr.clock.read,
    reply: { fn: 0x50000000 + reply, from: 0x50000000 + rc + replied.len },
    record: { open: 0x50000000 + open, reserve: 0x50000000 + reserve, alloc: 0x50000000 + alloc, write: 0x50000000 + write, post: 0x50000000 + wpost,
      wait: 0x50000000 + wait, entry: 0x50000000 + entry, register: 0x50000000 + register, file_queue: opened.queue, reply_queue: replyQueue },
  };
}

// The JPEG of a shot that the application asks REC for in place of, or beside, the rec view's picture, for a computer
// with the shooting control (src/lab/rec.mjs view_jpeg; D, E143's addresses; docs/hle-gaps/4.10.md 4.10.13 has the
// request and the other bodies'). One place each on E143, E146 and E147:
// - index: where api_rec's request (API 0x200d2, 0x5041656e) writes the size's index in the shot's record (0x50416743):
//   +40990. look (0x503afc3e) gives a shot's record by its id
// - size: the JPEG's length in the record, which REC stores (0x50543157) and the application reads for the host
//   (0x503f80a1), the one field read so within VIEW_FIELDS bytes after the index: +40996
// - wide, high, row, rows: REC's two tables of the sizes, u16 by aspect and index, by their two functions, one after the
//   other (0x5054f8c3, 0x5054f8d7: d0 the aspect from 1 on, d1 the index; called for the destination at 0x505475cd)
// - own, aspect: REC_VIEW's packet has the record's byte ASPECT, or 1 (4:3) where the byte OWN is 0 (0x5053d78c)
// - room: the size of the buffer the application allocates (API 0x20062, 0x50411b32, called at 0x50bd677d)
// Returns these, the functions in the disassembly notation, or {skip: why}
const VIEW_API = 0x200D2, VIEW_ROOM_API = 0x20062, VIEW_SPAN = 0x300, VIEW_FIELDS = 16;
const VIEW_INDEX = [0x27, null, null, 0x70, 0xdd, null, null, null, null, 0x00, 0x18, 0x92, 0xf1, 0x7b, 0x80, 0x06, 0xf0, 0x73];
const VIEW_SIZE = [0xdd, null, null, null, null, 0x00, 0x18, 0xfc, 0x00, null, null, 0x00, 0x00];
const VIEW_TABLE = [0x1c, 0xf9, 0x00, null, 0xfc, 0xc0, null, null, null, null, 0x28, null, 0xe5, 0xf1, 0xe0, 0xf4, 0x84, 0xde, 0x00, 0x00];
const VIEW_ASPECT = [0xfc, 0x42, null, null, 0x00, 0x00, 0xa0, 0x00, 0xc8, 0x0a, 0xfc, 0x42, null, null, 0x00, 0x00, 0xca, 0x04, 0x80, 0x01,
  0xfa, 0x92, null, null, 0xf8, 0xbc, null, 0xfa, 0xc8, 0x01, 0x20];
export function viewJpeg(img) {
  const u16 = (o) => img[o] | img[o + 1] << 8;
  const all = (pat, from = 0, to = img.length) => {
    const at = [];
    for (let o = img.indexOf(pat[0], from); o >= 0 && o + pat.length <= to; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) at.push(o);
    return at;
  };
  const api = (id) => all([0xfc, 0xcc, ...le32(id), 0xdd]);
  const ask = api(VIEW_API), room = api(VIEW_ROOM_API);
  if (ask.length !== 1 || room.length !== 1) return { skip: `${ask.length} requests of a rec view (API ${h8(VIEW_API)}) and ${room.length} sizes of its JPEG's buffer (API ${h8(VIEW_ROOM_API)}), want one each` };
  const put = all(VIEW_INDEX, ask[0], ask[0] + VIEW_SPAN);
  if (put.length !== 1) return { skip: `the request writes ${put.length} size indexes into the record, want one` };
  const index = u16(put[0] + 1), look = callAt(img, put[0] + 4).to;
  const sizes = [...new Set(all(VIEW_SIZE).filter((o) => callAt(img, o).to === look).map((o) => u16(o + 9)).filter((v) => v > index && v < index + VIEW_FIELDS))];
  if (sizes.length !== 1) return { skip: `the JPEG's length is read at ${sizes.length} offsets (${sizes}), want one` };
  const tables = all(VIEW_TABLE).filter((o) => img[o + 11] === (256 - img[o + 3] & 255));
  const [w, h] = tables, pair = tables.length === 2 && h === w + VIEW_TABLE.length, [wide, high] = pair ? [w, h].map((o) => u32(img, o + 6)) : [];
  const row = img[w + 3], rows = (high - wide) / row;
  if (!pair || img[h + 3] !== row || !Number.isInteger(rows) || rows < 1) return { skip: `${tables.length} functions of REC's size tables, want two in a row` };
  const shape = all(VIEW_ASPECT);
  if (shape.length !== 1) return { skip: `${shape.length} aspects of REC_VIEW's packet, want one` };
  return { look: 0x50000000 + look, index, size: sizes[0], wide, high, row, rows, own: u16(shape[0] + 2), aspect: u16(shape[0] + 12), room: 0x50000000 + room[0] };
}

// Where the still record request holds its Mode (src/lab/camapp.mjs raw_edit_request; docs/hle-gaps/4.3.md 4.3.91),
// read in the play module's RAW edit for the screen: `mov 4099,d0; movhu d0,(MODE,aN)`, the one such store with the
// synchronous send's command, `mov 16,d1; call`, within RAW_EDIT_SPAN bytes after it. D: +72 (E143 0x518bb9fc), +48 on
// E129, E130, E132 and E133 (E130 0x50bbfaf6), +40 on E118, E120 and E122 (E118 0x50b1c555)
const RAW_EDIT_SPAN = 0x20;
export function rawEditMode(img) {
  const found = [];
  for (let o = img.indexOf(0x2c); o >= 0; o = img.indexOf(0x2c, o + 1)) {
    if (!bytesAt(img, o, [0x2c, 0x03, 0x10, 0xf8, null, null]) || (img[o + 4] & 0xfc) !== 0x70) continue;
    for (let k = o + 6; k < o + 6 + RAW_EDIT_SPAN; k++) if (bytesAt(img, k, [0x85, 0x10, 0xdd])) { found.push(o); break; }
  }
  if (found.length !== 1) throw new Error(`rawEditMode: ${found.length} requests of a RAW edit for the screen (${found.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return img[found[0] + 5];
}

// REC's tasks by their names in the image's table of task names, rows of TASK_ROW bytes {24-byte name, u16 id}, where
// REC_FILE, REC_IMAGE, REC_MAIN and REC_PREPRO follow each other (src/lab/rawedit.mjs; docs/hle-gaps/4.8.md 4.8.60). D:
// ids 27 to 30 on E143 (0x51a1ba20), E146 (0x51a2b0a0) and E147 (0x51a35c80); rawnr: REC_RAWNR's, two rows on (32 on
// E146 and E147), null where the body has none. Returns {main, prepro, rawnr} or {skip}
const TASK_ROW = 26, TASK_NAME = 24;
export function recTaskIds(img) {
  const name = (o) => { let s = ''; for (let k = 0; k < TASK_NAME && img[o + k]; k++) s += String.fromCharCode(img[o + k]); return s; };
  const first = [...'REC_FILE\0'].map((c) => c.charCodeAt(0)), found = [];
  for (let o = img.indexOf(first[0]); o >= 0; o = img.indexOf(first[0], o + 1)) {
    if (bytesAt(img, o, first) && ['REC_IMAGE', 'REC_MAIN', 'REC_PREPRO'].every((n, k) => name(o + TASK_ROW * (k + 1)) === n)) found.push(o);
  }
  if (found.length !== 1) return { skip: `${found.length} tables of REC's task names, want one` };
  const id = (k) => u16(found[0] + TASK_ROW * k + TASK_NAME), u16 = (o) => img[o] | img[o + 1] << 8;
  return { main: id(2), prepro: id(3), rawnr: name(found[0] + TASK_ROW * 5) === 'REC_RAWNR' ? id(5) : null };
}
// The word that holds the queue a REC task of REC_IMAGE's opening takes its packets from, by the task's entry
// (disassembly notation): `mov (0x8050),d1; movhu (Q),d0` behind the registers and the frame, as recImage reads
// REC_IMAGE's. D: REC_RAWNR's 0x600432a0 on E146 (0x5052fedd) and 0x60043212 on E147 (0x5053f112). null in another form
export function recTaskQueue(img, entry) {
  const e = entry - 0x50000000;
  return bytesAt(img, e, REC_TASK_OPEN) && (img[e + 10] & 0xfc) === 0xac ? u32(img, e + 11) : null;
}

// REC's white-balance cache, as the restore REC_PREPRO's step asks first reads it (src/lab/rawedit.mjs; docs/hle-gaps/4.8.md
// 4.8.60): the low half of the record's key against the key of each slot, `mov (RECORD,a0),d2; clr d1; and 65535,d2;
// setlb; mov d1,d3; exthu d3; mov d3,d0; mulu STRIDE,d0; mov d0,a2; add BASE,a2; mov (KEY,a2),d0; cmp d0,d2; bne`, and
// `exthu d1; inc d1; mov d1,d0; exthu d0; cmp SLOTS,d0; llt` at the branch. D: E143 0x50538812 {38532, 0xa332065c, 336,
// 320, 33}, E146 0x50515b81 {38184, 0xa3319060, 404, 388, 33}, E147 0x50524c69 (the same, 0xa33180d0). Returns {record:
// the key's offset in the shot's record, base, stride, key, slots} or {skip}
const WB_CACHE = [0xfc, 0x08, null, null, null, null, 0x04, 0xfa, 0xe2, 0xff, 0xff, 0xdb, 0x87, 0x1f, 0x8c, 0xfb, 0x14, null, null, 0xf1, 0xe2, 0xfc, 0xd2, null, null, null, null,
  0xfa, 0x02, null, null, 0xa2, 0xc9, null], WB_CACHE_NEXT = [0x1d, 0x44, 0x84, 0x1c, 0xa0, null, 0xd0];
export function recWbCache(img) {
  const next = (o) => o + WB_CACHE.length - 2 + img[o + WB_CACHE.length - 1], u16 = (o) => img[o] | img[o + 1] << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0, found = [];
  for (let o = img.indexOf(WB_CACHE[0]); o >= 0; o = img.indexOf(WB_CACHE[0], o + 1)) if (bytesAt(img, o, WB_CACHE) && bytesAt(img, next(o), WB_CACHE_NEXT)) found.push(o);
  if (found.length !== 1) return { skip: `${found.length} places compare a record's key with REC's white-balance cache, want one` };
  const [o] = found;
  return { record: u32(o + 2), base: u32(o + 23), stride: u16(o + 17), key: u16(o + 29), slots: img[next(o) + 5] };
}

// Where TAKE_MOV puts the format of a through's frame into its record, before the movie recorder's begin (src/lab/mvrec.mjs
// H-MVRFRAME; docs/hle-gaps/4.3.md 4.3.112): the end of its fill of the record, `call FORMAT; mov d2,a0; movbu d0,(AT,a0);
// ret [d2,d3,a2,a3],68`. D, E146 (0x506c0a53) and E147 (0x506e2218), AT 718; FORMAT takes a0 -> {+0 the front end's code,
// +4 and +6 two of the record's u16, +8 the frame rate, +10 to +13 four of its bytes}. Returns {format, at}; null where
// there is none (E143, whose recorder works the format out of the record itself, 0x504327e8); throws on two
export function frameFormat(img) {
  const r = [];
  for (let p = img.indexOf(0xdd); p >= 0; p = img.indexOf(0xdd, p + 1)) {
    if (bytesAt(img, p + 5, [0x80, 0x18, 0xf1, 0xe8, 0xfa, 0x50, null, null, 0xdf, 0xf0, 0x44])) r.push(p);
  }
  if (r.length > 1) throw new Error(`frameFormat: ${r.length} places (${r.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return r.length ? { format: 0x50000000 + callAt(img, r[0]).to, at: img[r[0] + 11] | img[r[0] + 12] << 8 } : null;
}

// Who asks MVR_MOVIE to start the encoder (its command 22) at the first frame after REC (src/lab/mvrec.mjs S-MVRIMG;
// docs/hle-gaps/4.3.md 4.3.112). On E146 and E147 it is an image stage, on a byte the begin copied from MVR_MAIN's
// context (+34) behind the record's first 800: `movbu (FLAG,a0),d0; cmp 1,d0; bne; mov (n,sp),a0; call SEND`, a0 the
// record. D: E146 0x50453000 (3267), E147 0x50461747 and 0x504619ce (3295; one SEND). SEND holds `mov 22,d0; mov
// d0,(n,sp)`. Returns {send, flag}, flag from the record's start; null where there is none (E143, whose MVR_MAIN sends
// it itself, 0x5046529b); throws on two
const START_FLAG = [0xfa, 0x40, null, null, 0xa0, 0x01, 0xc9, null, 0x5c, null], START_FLAG_BASE = 800, START_SEND_SPAN = 110;
export function movieStart(img) {
  const found = new Map();
  for (let p = img.indexOf(0xfa); p >= 0; p = img.indexOf(0xfa, p + 1)) {
    if (img[p + 1] !== 0x40 || !bytesAt(img, p, START_FLAG)) continue;
    const to = callAt(img, p + START_FLAG.length)?.to;
    if (to === undefined || to < 0) continue;
    for (let k = to; k < to + START_SEND_SPAN; k++) {
      if (!bytesAt(img, k, [0x80, 22, 0x42])) continue;
      const r = { send: 0x50000000 + to, flag: START_FLAG_BASE + (img[p + 2] | img[p + 3] << 8) };
      found.set(`${h8(r.send)} at +${r.flag}`, r);
      break;
    }
  }
  if (found.size > 1) throw new Error(`movieStart: ${found.size} places (${[...found.keys()].join(', ')}), want one`);
  return found.size ? [...found.values()][0] : null;
}
