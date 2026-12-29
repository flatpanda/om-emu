// The rules of facts.mjs for the system: card slots, live view, tasks, the start, media manager, DCF.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import {
  N4, SLOT_DETECT, SLOT_GIO_MAP, SLOT_GIO_MAP_SPAN, SLOT_GIO_READ, SLOT_HELPER, SLOT_HELPER_NONE, SLOT_LEVEL,
  SLOT_PIN_READ, SLOT_PORT, SLOT_RECORD, SLOT_SHADOW, SLOT_SHADOW_SPAN, UTF8_ENC, bytesAt, callAt, callScan,
  callsTo, callsWhere, entryOf, fileSystem, findBytes, findString, hasString, imageBase, isRet, le32, loadAt,
  loadsOf, oneAt, runsTo, s32, sectionLoader,
} from './facts-scan.mjs';

// The display module's step timer on E120 and E122 (src/lab/display.mjs EXPECTED_ERRLOG): the module arms it for its next
// step with a kind by the delay, 0 below 100 ms and 2 above (`cmp 100,d1; bcc; clr d0; bra; mov 2,d0; exthu d1; mov
// <callback>,a0`, E122 0x502f5d3d, E120 0x502c374d) and keeps the handle it gets (E122 word 0xa1c5a7c4), and the next
// step cancels it as kind 1 (`mov (handle),d1 .. mov 1,d0; exthu d1; call`, E122 0x502f5bcd). The cancel of kinds 1
// and 2 (E122 0x50066413) looks in another table than kind 0's arming (0x50065f4b), so while a short step's timer runs
// it finds another handle in the slot, logs 0x19001806 and returns (0x50066483..0x50066498): the firmware's own log.
// Returns {word, short, cancels} (cancels: how many steps cancel it as kind 1), or null where no module arms so (the
// other 17 bodies)
const STEP_TIMER_ARM = [0xa5, 100, 0xc6, 5, 0x00, 0xca, 4, 0x80, 2, 0x1d, 0xfc, 0xdc], STEP_TIMER_SPAN = 0x20;
export function stepTimer(img) {
  const rule = 'stepTimer', at = findBytes(img, STEP_TIMER_ARM);
  if (!at.length) return null;
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} armings of the form, want one`);
  let word = null;
  for (let k = at[0] + STEP_TIMER_ARM.length; k < at[0] + STEP_TIMER_ARM.length + STEP_TIMER_SPAN && word === null; k++) if (bytesAt(img, k, [0x1c, 0xfc, 0x81])) word = u32(img, k + 3);
  if (word === null) throw new Error(`${rule}: the arming at ${h8(0x50000000 + at[0])} stores no handle`);
  const cancels = findBytes(img, [0xfc, 0xa5, ...le32(word)]).filter((o) => {
    for (let k = o + 6; k < o + 6 + STEP_TIMER_SPAN; k++) if (bytesAt(img, k, [0x80, 1, 0x1d, 0xdd])) return true;
    return false;
  });
  return { word, short: 100, cancels: cancels.length };
}

// The erase all's second step in the application's media control process (mediaHls's handler; src/lab/media.mjs
// S-MDAEND, docs/model-survey.md finding 212; D at E122's addresses, E125's in brackets): on nine bodies the handler
// takes one more event than the file module's progress, `cmp 0x041e0002,d0` (0x506a7d82, [0x507a04e0]) within ALBUM_SPAN
// bytes after its compare with the progress 0x04020011. After an erase without an error the command 3 alone goes on
// (0x506a7e6d): it asks the album manager to rebuild its list, api_album's Reconst_Album, `clr d0; call; exthu d0; cmp
// 0,d0; bne; mov (n,sp),a0` (0x506a7ea5 -> 0x502bd7c9, [0x507a0686 -> 0x502c9002]), and waits in state 3 for that event,
// whose status 0, 5 or 6 is the end and any other an error (0x506a7f05.., [0x507a06e7..]). The manager's status is 6
// where its file counts no album (E122 0x5058ab12..0x5058ab1b). Returns {call, event}, or null where the handler takes no
// such event (E129, E132, E134, E139, E144 and E145, and the four bodies without the process)
const ALBUM_EVENT = 0x041e0002, ALBUM_SPAN = 0x180, ALBUM_ASK_SPAN = 0x280, FILE_PROGRESS = 0x04020011;
export function eraseAlbum(img) {
  const rule = 'eraseAlbum', near = (o) => findBytes(img, [0xfc, 0xc8, ...le32(FILE_PROGRESS)]).some((p) => p < o && o - p < ALBUM_SPAN);
  const at = findBytes(img, [0xfc, 0xc8, ...le32(ALBUM_EVENT)]).filter(near);
  if (!at.length) return null;
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} compares with the album manager's event, want one`);
  const calls = [];
  for (let o = at[0]; o < at[0] + ALBUM_ASK_SPAN; o++) {
    const c = img[o] === 0x00 ? callAt(img, o + 1) : null, k = c ? o + 1 + c.len : 0;
    if (c && img[k] === 0x1c && [0xa8, 0xac].includes(img[k + 1]) && img[k + 2] === 0xc9 && img[k + 4] === 0x5c) calls.push(c.to);
  }
  if (calls.length !== 1) throw new Error(`${rule}: ${calls.length} requests to the album manager after ${h8(0x50000000 + at[0])}, want one`);
  return { call: 0x50000000 + calls[0], event: ALBUM_EVENT };
}

const SLOT_SHOTS_SPAN = 0x100, SLOT_SHOTS_IDS = 3;
export function cardSlots(img, command, { drives = 2, shots = null } = {}) {
  const rule = 'cardSlots', D = (o) => h8(0x50000000 + o);
  const scan = (form) => { const at = []; for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) at.push(o); return at; };
  if (drives < 2) return undefined;
  // the helpers of H's form (E143 has two: the write-protect read's, cardProtect below, reads pins 21 and 22 so)
  const helpers = new Set(scan(SLOT_HELPER));
  if (!helpers.size) return levelSlots(img, command, shots);
  const fns = scan(SLOT_DETECT).filter((o) => helpers.has(callAt(img, o + SLOT_DETECT.length)?.to));
  if (fns.length !== 1) throw new Error(`${rule}: ${fns.length} functions of the detect's form call a helper (${[...helpers].map(D).join(', ')}), want one`);
  const F = fns[0], H = callAt(img, F + SLOT_DETECT.length).to;
  const switches = [0x1f, 0x2f].map((k) => (img[F + k] === 0x2c ? img[F + k + 1] | img[F + k + 2] << 8 : null));
  if (switches.includes(null)) throw new Error(`${rule}: the detect ${D(F)} does not load its two switch codes at +0x1f and +0x2f`);
  const pins = slotPins(img, H, rule).map(({ word, bit }) => [word, bit]);
  const C = command - 0x50000000;
  if (!bytesAt(img, C, SLOT_PORT)) throw new Error(`${rule}: the SD command layer ${h8(command)} does not index its ports by a field of the command`);
  const rec = scan(SLOT_RECORD).filter((o) => callAt(img, o + 5).to === callAt(img, o + 16).to);
  if (rec.length !== 1) throw new Error(`${rule}: ${rec.length} functions of the record controller's card choice's form, want one`);
  const id = (o) => img[o] | img[o + 1] << 8;
  return { port: img[C + 9], detect: { fn: 0x50000000 + F, switches, pins }, record: { mode: id(rec[0] + 3), slot: id(rec[0] + 14) } };
}
// The pins of a helper of H's form (SLOT_HELPER at H, an offset): for port 0 and port 1 {word (its word of the body IO
// expander's input shadow), bit, pin (the expander's)}
function slotPins(img, H, rule) {
  const { base } = imageBase(img), D = (o) => h8(0x50000000 + o), word = (a) => u32(img, a - base);
  const gio = [u32(img, H + 14), u32(img, H + 22)], R = callAt(img, H + 26).to;
  if (!bytesAt(img, R, SLOT_GIO_READ)) throw new Error(`${rule}: ${D(R)} is not the GIO read`);
  const readers = u32(img, R + 30), M = callAt(img, R).to;
  let mapAt = -1;
  for (let o = M; o < M + SLOT_GIO_MAP_SPAN; o++) if (bytesAt(img, o, SLOT_GIO_MAP)) { mapAt = o; break; }
  if (mapAt < 0) throw new Error(`${rule}: the GIO code map ${D(M)} has no class table`);
  const map = u32(img, mapAt + SLOT_GIO_MAP.length);
  return gio.map((code, port) => {
    const cls = code >>> 24, pin = code & 0xffff;
    if (word(map + 12 * cls + 4) !== 0 || code >= word(map + 12 * cls + 8)) throw new Error(`${rule}: port ${port}'s GIO code ${h8(code)} is not a pin of a class without a board table (${h8(map)})`);
    const rd = word(readers + 4 * cls) - base;
    if (!bytesAt(img, rd, SLOT_PIN_READ)) throw new Error(`${rule}: class ${cls}'s reader ${D(rd)} is not the masked shadow read`);
    const mask = word(u32(img, rd + 7) + 4 * pin), P = callAt(img, rd + 13).to;
    let sh = -1;
    for (let o = P; o < P + SLOT_SHADOW_SPAN; o++) if (bytesAt(img, o, SLOT_SHADOW)) { sh = o; break; }
    if (sh < 0) throw new Error(`${rule}: ${D(P)} reads no input shadow`);
    const index = mask & 0xff ? 0 : mask & 0xff00 ? 1 : mask & 0xff0000 ? 2 : -1, bits = index < 0 ? 0 : (mask >>> (8 * index)) & 0xff;
    if (index < 0 || (bits & (bits - 1)) !== 0) throw new Error(`${rule}: port ${port}'s pin ${pin} has the mask ${h8(mask)}, not one bit of the shadow's three bytes`);
    return { word: (u32(img, sh + 4) + 4 * index) >>> 0, bit: Math.log2(bits), pin };
  });
}
// The card's lock switch (fact 'card.protect', absent where the rule reads none; src/lab/storage.mjs S-SDCARD's
// write-protect pins; docs/hle-gaps/4.8.md 4.8.50): the SD driver's write-protect read of a port, beside its detect
// (E143 0x508b01f7, E146 0x508c9ff3, E147 0x508ce817: `mov d0,d2; mov 2,d0; movhu d0,(4,sp); exthu d2; mov d2,d0; mov
// sp,a0; inc4 a0; call H`, then where H returns 0 `mov d2,d0; call B`, and 1 for an answer that is not 0). Its one
// caller (E143 0x508b360f, from sdmem's card init 0x508b2af7) puts the answer in bit 0 of the port's card info +8
// beside the card's own marks (the SD Status's card type, the CSD's PERM_ and TMP_WRITE_PROTECT), and sdmem's write
// commands end with 0x1410 where that bit is set (0x508b2323, 0x508b2189, D). Two forms (D):
// - E143, E146: H is a helper of the card detect's form (E143 0x508b0824) over the body IO expander's pins 21 and 22,
//   so B (`mov 1,d0`) is never asked: pins, each port's shadow word and bit, and expander, their numbers on the chip
// - E147: H is `clr d0; retf` and B (0x508cec25) reads a pin of the SoC for port 0 and answers 1 for any other:
//   `mov C,d0; mov d0,(A+4); mov (A),d0; mov 0x100,d1; and d0,d1`: pins [[A, 8]], expander null
// In both a pin that reads 1 is a protected card. E139, E140, E142, E144 and E148 have the same opening and H `clr d0`,
// then ask the GIO driver for a pin by its number (`mov N,d0` at +0x14: 9 and 94 on E139, 142 on E140 and E142, 99 on
// E144 and E148, D); the other eleven images have no such opening (X, a byte scan). Undefined for both.
const PROTECT_READ = [0x82, 0x80, 0x02, 0xf8, 0x93, 0x04, 0x1e, 0x88, 0x3c, 0x50], PROTECT_ELSE = [0x1c, 0xa0, 0x00, 0xc9, null, 0x88];
const PROTECT_PIN = [0x85, 0x01, 0x1c, 0xa0, 0x00, 0xc9, 0x19, 0xfc, 0xcc, ...N4, 0xfc, 0x81, ...N4, 0xfc, 0xa4, ...N4, 0x2d, 0x00, 0x01, 0xf2, 0x01, 0x84, 0x1c];
export function cardProtect(img) {
  const rule = 'cardProtect', D = (o) => h8(0x50000000 + o), fns = [];
  for (let o = img.indexOf(PROTECT_READ[0]); o >= 0; o = img.indexOf(PROTECT_READ[0], o + 1)) if (bytesAt(img, o, PROTECT_READ) && callAt(img, o + PROTECT_READ.length)) fns.push(o);
  if (!fns.length) return undefined;
  if (fns.length > 1) throw new Error(`${rule}: ${fns.length} functions of the write-protect read's form (${fns.map(D).join(', ')}), want one`);
  const F = fns[0], at = F + PROTECT_READ.length, H = callAt(img, at), fn = 0x50000000 + F;
  if (bytesAt(img, H.to, SLOT_HELPER)) {
    const pins = slotPins(img, H.to, rule);
    return { fn, pins: pins.map(({ word, bit }) => [word, bit]), expander: pins.map(({ pin }) => pin) };
  }
  if (!bytesAt(img, H.to, SLOT_HELPER_NONE)) throw new Error(`${rule}: the write-protect read ${D(F)} calls ${D(H.to)}, neither a pin helper nor one that answers 0`);
  const other = at + H.len, B = bytesAt(img, other, PROTECT_ELSE) ? callAt(img, other + PROTECT_ELSE.length) : null;
  if (!B) return undefined;                                                 // (E144's and its siblings': a GIO pin by number)
  const word = u32(img, B.to + 21);
  if (!bytesAt(img, B.to, PROTECT_PIN) || u32(img, B.to + 15) !== word + 4) throw new Error(`${rule}: the write-protect read ${D(F)} asks ${D(B.to)}, which is not the read of a pin's word`);
  return { fn, pins: [[word, 8]], expander: null };
}
// cardSlots' UI_IN forms (E139, E134, E125): the detect, the port index, and record by the remaining-shots query's
// settings (shots: fact card.shots_query, disassembly notation). Returns undefined where neither form is held
function levelSlots(img, command, shots) {
  const rule = 'cardSlots', D = (o) => h8(0x50000000 + o), id = (o) => img[o] | img[o + 1] << 8;
  const scan = (form) => { const at = []; for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) at.push(o); return at; };
  // E139's: the detect of E143's form with the helper that answers 0; E134's and E125's own
  const a = scan(SLOT_DETECT).filter((o) => { const c = callAt(img, o + SLOT_DETECT.length); return c && bytesAt(img, c.to, SLOT_HELPER_NONE); });
  const b = scan(SLOT_LEVEL);
  if (!a.length && !b.length) return undefined;
  if (a.length + b.length !== 1) throw new Error(`${rule}: ${a.length} detects of E143's form with a helper that answers 0 and ${b.length} UI_IN-level detects, want one`);
  const F = a.length ? a[0] : b[0], at = a.length ? [0x1f, 0x2f] : [0x0f, 0x1f];
  const switches = at.map((k) => (img[F + k] === 0x2c ? id(F + k + 1) : null));
  const levels = at.map((k) => callAt(img, F + k + 3)?.to);
  if (switches.includes(null) || levels[0] === undefined || levels[0] !== levels[1]) throw new Error(`${rule}: the detect ${D(F)} does not ask one level getter for two switch codes at +0x${at[0].toString(16)} and +0x${at[1].toString(16)}`);
  const C = command - 0x50000000;
  if (!bytesAt(img, C, SLOT_PORT)) throw new Error(`${rule}: the SD command layer ${h8(command)} does not index its ports by a field of the command`);
  // the settings the remaining-shots query loads, `mov ID,d0; call G` with one G, in first-load order
  if (shots === null) throw new Error(`${rule}: the UI_IN-level detect ${D(F)} needs the remaining-shots query for the save settings`);
  const ids = [], getters = new Set();
  for (let p = shots - 0x50000000, end = p + SLOT_SHOTS_SPAN; p < end && ids.length < SLOT_SHOTS_IDS; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
    const c = img[p] === 0x2c ? callAt(img, p + 3) : null;
    if (!c) continue;
    getters.add(c.to);
    if (!ids.includes(id(p + 1))) ids.push(id(p + 1));
  }
  if (ids.length !== SLOT_SHOTS_IDS || getters.size !== 1) throw new Error(`${rule}: the remaining-shots query ${h8(shots)} loads ${ids.length} settings through ${getters.size} getters within 0x${SLOT_SHOTS_SPAN.toString(16)} bytes, want ${SLOT_SHOTS_IDS} through one`);
  return { port: img[C + 9], detect: { fn: 0x50000000 + F, switches, pins: null }, record: { mode: ids[0], slot: ids[2] } };
}

// The movie record time's division by the movie info's frame rate (fact 'card.movie_rate'; bin/modelcheck.mjs
// CPU_FAULTS and test/test_cpufaults.mjs movieRateSession place A-CPU-DIV0's hit there, S-MOVRATE's until 2026-12-14):
// the movie time query (E143's MOVIE_TIME_QUERY 0x5042da58, the place E118 0x5051875a) fills the movie
// module's record time into its caller's struct through a function (E118 0x50535bf4) that opens `mov a0,a2; clr d2;
// cmp 0,a2; bne; mov E,d2` (E: its answer for no struct) and divides a frame count by the frame rate byte R without a
// test, `mov (W),d1; movbu (R),d0; divu d0,d1; mul 1000,d1` (0x50535c34..0x50535c42, D), the quotient stored at +20.
// The rate is the movie recorder's set-up's (0x50535c83, its +6), which runs on CPU 2 at a movie take's start or a
// movie's playback (docs/model-survey.md finding 59, D): until then it is 0 on the camera too, and the divide is the
// MN103's DIVU by 0 (emu/FIDELITY-NOTES.md 3.2). One such division on E118, none on the other 17 images (X, a byte
// scan: E122's and E120's record time multiplies a word by 1000 there). Returns {div (the divu), rate} or null where
// none; throws where the division is not in a function of that opening.
const MOVIE_RATE_DIV = [0xfc, 0xa8, null, null, null, null, 0xf2, 0x71, 0xfb, 0x15, 0xe8, 0x03];
const MOVIE_RATE_OPEN = [0x92, 0x08, 0xba, 0x00, 0xc9, 0x0a, 0xfc, 0xce], MOVIE_RATE_SPAN = 0x80;
export function movieRate(img) {
  const at = oneAt(img, MOVIE_RATE_DIV, 'movieRate', 'divisions by a frame rate byte');
  if (at === null) return null;
  for (let o = at; o > at - MOVIE_RATE_SPAN; o--) {
    if (bytesAt(img, o, MOVIE_RATE_OPEN)) return { div: 0x50000000 + at + 6, rate: u32(img, at + 2) };
  }
  throw new Error(`movieRate: the division by the frame rate at ${h8(0x50000000 + at)} has no opening within 0x${MOVIE_RATE_SPAN.toString(16)} bytes`);
}

// The deferred calls (board dpc, src/dev/dpc.mjs; fact 'dpc.init', src/lab/play.mjs H-DPCINIT): a post puts a call on
// its core's ring, enables the ring's IRQ for that core and writes 1 to the IRQ's trigger word, and the IRQ's handler
// runs the ring (E143 0x500503d4, IRQ 53; E132 0x5004a236: the ring 0x5004a34c, the enable 0x5004be41(29, core), the
// word 0x9b800030, D). The init, which the boot head calls before the kernel (E143 0x50050279 from 0x50000270, E132
// 0x5004a115 from 0x500002ea, D), clears the rings, writes 0 to the first two words, `mov d0,(W); mov d0,(W+4)`,
// attaches their IRQs on every core and disables them, then writes 0 to the other four, `mov d0,(W+8)` .. `(W+20)`,
// and attaches theirs on its own core, each IRQ loaded by `mov N,d0` before its attach (E143: W 0x9b880044, IRQs
// 53..58; E132: W 0x9b800030, IRQs 29..34, on three cores, D). The E118 family's init has four words, two of each kind:
// W 0x9b8000f4 and W+4 with IRQs 30 and 31 on every core, W+8 and W+12 with 32 and 33 on its own (E122 0x5005f419,
// E118 0x50061d01; its posts write 1 to them, E118 0x50061e42, and the handlers of 30 and 31 disable their IRQ, those
// of 32 and 33 write 0, 0x50061f37..0x50061fcb, as E143's, D). One such init on each of the 18 expanded images (X, a
// byte scan: W 0x9b880044 and IRQs 53..58 on the E143 family, W 0x9b8000f4 and 30..33 on the E118 family, W
// 0x9b800030 and 29..34 on the others). Returns {init (disassembly notation), triggers: W, irqs: the IRQs in their
// words' order}, or undefined where no init stores four or six words so and loads as many consecutive IRQs; throws
// for two, or one that no call enters.
const DPC_WORDS = 6, DPC_FORMS = [4, 6], DPC_SPAN = 0x180, MMIO = [0x90000000, 0xA0000000];
export function deferredCalls(img) {
  const store = (o, w) => img[o] === 0xfc && img[o + 1] === 0x81 && u32(img, o + 2) === w;
  const found = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 12 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    const w = u32(img, p + 2);
    if (img[p + 1] !== 0x81 || w < MMIO[0] || w >= MMIO[1] || !store(p + 6, w + 4) || store(p - 6, w - 4) || store(p + 12, w + 8)) continue;
    // the run of the other words' stores, from W+8: four on the E143 and E144 families, two on the E118 family's
    let q = p + 12;
    const end = Math.min(img.length, p + DPC_SPAN);
    while (q + 12 <= end && !(store(q, w + 8) && store(q + 6, w + 12))) q++;
    if (q + 12 > end) continue;
    let k = 2;
    while (k < DPC_WORDS - 2 && store(q + 6 * k, w + 8 + 4 * k)) k++;
    // the IRQs: the operands of `mov imm8,d0` (80 NN) from the first store to the init's return, in first-load order
    const irqs = [];
    let r = p;
    for (; r - p <= DPC_SPAN && (r < q + 6 * k || !isRet(img, r)); r += callAt(img, r)?.len ?? insnLength(img[r], img[r + 1])) {
      if (img[r] === 0x80 && !irqs.includes(img[r + 1])) irqs.push(img[r + 1]);
    }
    // the words' IRQs are as many consecutive lines (E143 53..58, E132 29..34, E122 30..33, D)
    if (r - p <= DPC_SPAN && irqs.length === 2 + k && DPC_FORMS.includes(irqs.length) && irqs.every((n, i) => n === irqs[0] + i)) found.push({ p, w, irqs });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`deferredCalls: ${found.length} trigger inits (${found.map((f) => h8(0x50000000 + f.p)).join(', ')}), want one`);
  const { p, w, irqs } = found[0], init = entryOf(img, p, DPC_SPAN);
  if (init === undefined) throw new Error(`deferredCalls: the trigger init's stores at ${h8(0x50000000 + p)} have no entry a call reaches`);
  return { init: 0x50000000 + init, triggers: w, irqs };
}
// The queue bind tables' init (H-QUEUEBIND, src/lab/display.mjs boot_time; docs/hle-gaps/4.6.md 4.6.20): the call the
// boot makes between its marks "QIS" and "QIE" at stage 0_3..0_l, `mov QIS,a0; call MARK; call INIT; mov QIE,a0` (E143
// 0x50023f85..0x50023f99: INIT 0x5002bfb9, D). The mark string is found in the block (once, NUL-ended, on every unpacked
// body), its one `mov imm32,a0` (fc dc) gives the site and the second call after it the init. Two forms (D): the E143
// and E144 families' sets the per-CPU pointers of the queue-to-flag records (`call GETTER; mov a0,(PTR)` per CPU, then
// `ret`: E143 0x5002bfb9, four, PTR 0xa3258350..5c; E144 0x50030320, three, PTR 0xa2627690..98), which OlyQeWr and the
// bind (E143 0x5002c246, 0x5002c285) read; E134's, E125's and the E118 family's clears the bound flag word (+4) of 255
// 12-byte records for each of three CPUs of a fixed array (`clr d1; mov BASE+4,a1; ...; add 3060,a1; cmp 3,d1`: E134
// 0x500302c9, E129 0x5003133b, E118 0x5004827f), where their binds index the array itself (E129 0x50031600: BASE
// 0xa2ac1700 + 3060 x the id's bits 12..14). Returns {init, site, form: 'pointers' | 'clear', ptrs (the pointers' words,
// form 'pointers'), base (the first cleared word, form 'clear')}, disassembly notation and words; undefined where the
// block has no "QIS" mark; throws where the mark's site or the init has neither form.
const QIS_MARK = 'QIS';
export function queueBindInit(img) {
  const rule = 'queueBindInit', D = (o) => h8(0x50000000 + o);
  const at = findString(img, QIS_MARK, { nul: true, after: true });
  if (!at.length) return undefined;
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} "${QIS_MARK}" marks, want one`);
  const { base } = imageBase(img), sites = loadsOf(img, base + at[0]).filter((p) => img[p + 1] === 0xdc);
  if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} loads of the mark ${h8(base + at[0])} into a0, want one`);
  const site = sites[0], mark = callAt(img, site + 6), call = mark && callAt(img, site + 6 + mark.len);
  if (!mark || !call) throw new Error(`${rule}: the mark's load at ${D(site)} is not followed by two calls`);
  const o = call.to;
  if (img[o] === 0xcd) {
    const ptrs = [];
    let p = o;
    for (; img[p] === 0xcd && img[p + 5] === 0xfc && img[p + 6] === 0x80; p += 11) ptrs.push(u32(img, p + 7));
    if (!ptrs.length || !isRet(img, p) || ptrs.some((w, i) => w !== ptrs[0] + 4 * i)) throw new Error(`${rule}: the init ${D(o)} (called at ${D(site + 6 + mark.len)}) has the getter form only in part`);
    return { init: 0x50000000 + o, site: 0x50000000 + site + 6 + mark.len, form: 'pointers', ptrs };
  }
  if (bytesAt(img, o, [0x04, 0xfc, 0xdd]) && bytesAt(img, o + 7, [0x00, 0x94, 0xdb, 0x08, 0x68, 0x40, 0x20, 0x0c, 0xfa, 0xc8, 0xff, 0x00, 0xd4, 0x44, 0xfa, 0xd1, 0xf4, 0x0b, 0xa5, 0x03])) {
    return { init: 0x50000000 + o, site: 0x50000000 + site + 6 + mark.len, form: 'clear', base: u32(img, o + 3) };
  }
  throw new Error(`${rule}: the init ${D(o)} (called at ${D(site + 6 + mark.len)}) has neither form`);
}

// The live view's image area on the display as the application computes it (src/lab/lvarea.mjs; docs/hle-gaps/4.9.md
// 4.9.8; D, the addresses E143's). CapHis asks DISPLAY cmd 13 for a histogram of the live view's image: 0x50bb6092
// takes the display's image view from its display component (the virtual at +24 of the object at +280: 0x50d85921(d0
// the area, a1 {width, height}, d1 {ratio}); CapHis is the only reader followed), fits the aspect ratio into it
// (0x50bb6a08, `fit` below) and centres the result. Two forms, each found once or not at all (no more than one, else a
// throw):
// - fit (0x50bb6a08, on all 19 images read, the E118 family's too): `mov d1,d2; mov a1,(4,sp); mov d0,d3; mov a0,a3;
//   mov d2,a0; mov (a0),d0; cmp 0,d0; bne; mov (280,a3),a0`, and at +0x37 `cmp 2,d1; bne; mov ID,d0; call GETTER`: the still
//   aspect's property (269 MODE_ASPECT_RATIO; the E118 family 270) and the property getter;
// - view (0x50d85921, the `movm` its virtual call enters, five bytes before `mov d1,a3; mov a1,(24,sp); mov d0,d3; mov
//   a0,a2; call; cmp 0,d0; beq`), and in it `cmp 32,d0; bne; mov a2,a0; call STYLE; cmp 0,d0; beq; mov sp,a2; add N,a2;
//   mov 4,d0; mov a2,a0; call CORNERS`: on the EVF (32) with the finder style that leaves room for the shooting data
//   (STYLE 0x50d85a63) the view is record 4 of the layout table (CORNERS 0x503e42e0), else the whole display.
// The eight bodies E143, E146, E147, E139, E140, E142, E144 and E148 hold that view. The other eleven hold it in an
// older form (AREA_VIEW_8), the same virtual at +24 of the same component's vtable (D: E118 0x5092995d, the vtable
// 0x60a5aca8; E125 0x50a57d36; E134 0x50ad5dfb), whose EVF is the device 8: `movm; add -N,sp; mov d1,a3; mov a1,Dn`
// and within AREA_VIEW_SPAN bytes `cmp 8,Dn; bne; mov a2,a0; call STYLE` and the same reads of record 4. A few other
// functions open so; none has that branch. An image holds one view, of one form.
// Returns {fit, view, style, corners, getter, aspect, finder} (disassembly notation; aspect and finder the ids of the
// two properties, finder MODE_FINDER_STYLE_MENU, `mov ID,d0; call; cmp 1,d0; beq; cmp 2,d0; bne` in STYLE), undefined
// without a view
const AREA_FIT = [0x86, 0x47, 0x04, 0x83, 0x93, 0xf1, 0xe8, 0x70, 0xa0, 0x00, 0xc9, 0x12, 0xfa, 0x23, 0x18, 0x01];
const AREA_FIT_ASPECT = [0xa5, 0x02, 0xc9, 0x0c, 0x2c, null, null, 0xdd];
const AREA_VIEW = [0xcf, 0xf0, 0xf8, 0xfe, null, 0xf1, 0xe7, 0x47, 0x18, 0x83, 0x92, 0xdd, null, null, null, null, null, null, 0xa0, 0x00, 0xc8];
const AREA_VIEW_EVF = [0xa0, 0x20, 0xc9, null, 0x98, 0xcd, null, null, null, null, 0xa0, 0x00, 0xc8, null, 0x3e, 0x22, null, 0x80, 0x04, 0x98, 0xdd];
const AREA_VIEW_8 = [0xcf, 0xf0, 0xf8, 0xfe, null, 0xf1, 0xe7, 0xf1], AREA_VIEW_SPAN = 0x60;
// (the device in d0 or d2: cmp 8,d0 on seven bodies and E134, cmp 8,d2 on the E118 family)
const AREA_VIEW_EVF_8 = [[0xa0, 0x08], [0xaa, 0x08]].map((cmp) => [...cmp, ...AREA_VIEW_EVF.slice(2)]);
const AREA_STYLE = [0x2c, null, null, 0xdd, null, null, null, null, null, null, 0xa0, 0x01, 0xc8, null, 0xa0, 0x02, 0xc9];
export function liveArea(img) {
  const rule = 'liveArea', D = (o) => h8(0x50000000 + o);
  const find = (pat, from, to) => { const out = []; for (let p = img.indexOf(pat[0], from); p >= 0 && p < to; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) out.push(p); return out; };
  // each view with its EVF branch's place
  const evfOf = (v, forms) => forms.flatMap((f) => find(f, v, v + AREA_VIEW_SPAN));
  const views = [...find(AREA_VIEW, 0, img.length).map((v) => [v, evfOf(v, [AREA_VIEW_EVF])]),
    ...find(AREA_VIEW_8, 0, img.length).map((v) => [v, evfOf(v, AREA_VIEW_EVF_8)]).filter(([, evf]) => evf.length)];
  if (!views.length) return undefined;
  const fits = find(AREA_FIT, 0, img.length);
  if (views.length !== 1 || fits.length !== 1) throw new Error(`${rule}: ${views.length} view getters (${views.map(([v]) => D(v))}) and ${fits.length} aspect fits (${fits.map(D)}), want one of each`);
  const [[view, evf]] = views, [fit] = fits, ids = find(AREA_FIT_ASPECT, fit, fit + 0x60);
  if (ids.length !== 1 || evf.length !== 1) throw new Error(`${rule}: ${ids.length} reads of the aspect's property in ${D(fit)} and ${evf.length} EVF branches in ${D(view)}, want one of each`);
  const n = (o) => 0x50000000 + callAt(img, o).to, style = n(evf[0] + 5), menu = find(AREA_STYLE, style - 0x50000000, style - 0x50000000 + 0x40);
  if (menu.length !== 1) throw new Error(`${rule}: ${menu.length} tests of the finder style in ${h8(style)}, want one`);
  return { fit: 0x50000000 + fit, view: 0x50000000 + view, style, corners: n(evf[0] + 20), getter: n(ids[0] + 7),
    aspect: img[ids[0] + 5] | img[ids[0] + 6] << 8, finder: img[menu[0] + 1] | img[menu[0] + 2] << 8 };
}

// The part of the sensor the live view shows (src/lab/lvarea.mjs lvWindow; docs/hle-gaps/4.2.md 4.2.12; D, the addresses
// E143's): magnify's area and the Digital Tele-converter's ratio. Undefined for the half an image has no form of; a form
// found twice throws.
// magnify, four forms:
// - store: the capture driver keeps what the application's setMagnifyAfFrame hands it (0x50418dab -> 0x503a04da ->
//   0x50599836): `movbu d2,(ON); movhu d3,(X); mov a2,d0; movhu d0,(Y); mov a3,d0; movhu d0,(RATE); ret` (0x50599874; ON
//   0x62abdb38, X, Y and RATE the halfwords at +2, +4, +6);
// - unit: that driver's conversion of X and Y into the sensor's pixels (0x50572c7c): X * 5184 / 200 + 2592 and Y * 3888 /
//   200 + 1944, that is the area's middle in half percents of the whole frame from its middle: a `mov 200,dn` with the
//   products `udf00 W` and `udf00 H` (W : H 4 : 3) within 40 bytes;
// - shown: the word the LiveViewZoomController sets to 1 once it gave the through image its rate (setZoomImage 0x50c82d45:
//   `exthu d2; mov 1,d0; call SET; mov 1403,d0; mov d2,d1; call`, 0x50c82df1; SET 0x50ab5f9a `mov d0,(WORD); retf`) and to
//   0 where the area's frame alone is shown (0x50c82e98) or magnify ends (0x50c82d1a). The store does not tell the two
//   apart: it is on from the first press.
// E118, E120 and E122 (docs/model-survey.md finding 187) move the area and change its rate without telling that driver
// (its words are the first press's until setMagnifyAfFrame runs again, X, E118) and keep all three in settings, which
// the application reads for the through image: `settings` in the answer, not the words:
// - shown (979, 961 and 1207): `exthu d2; mov ID,d0; mov 1,d1; call; mov ID,d0; mov 1,d1; call` (E118 0x508001c1, E120
//   0x507ac16e, E122 0x507efd5a), cleared where it reads 1 at the end and at the area's frame (E118 0x50800109,
//   0x5080022a);
// - at (336 on the three): the middle, X in the high half and Y in the low, `mov ID,d0; call GET; mov d0,d1; lsr 16,d1;
//   movhu d1,(a3); movhu d0,(2,a3)` (E118 0x507966c8, E120 0x50742dac, E122 0x507872be);
// - rate (156 on the three): what setMagnifyAfFrame hands the driver with that middle, `mov ID,d0; call GET; mov
//   a2,a0; mov 4,d1; mov d0,d2; clr d0; call` (E118 0x5079241f and five more, all of one ID).
// On E118 a movie, and a word of the capability's object (+312), have the middle kept elsewhere (0x5079666f,
// 0x5079669d): not read.
// tele (0x50bcde95): `mov ON,d0; call GET; cmp 1,d0; bne; mov RATIO,d0; call GET; cmp 100,d0; bls; mov 1,d0; bra; clr d0`:
//   whether the converter is on, by the settings 34 and 33, the second its ratio in percent (0x50bd300c); once on every
//   image (on E139, E144 and E148 in a container of the block, as `shown`: the run-time image has them). GET's inner
//   function (0x503ee3c8) asks two others for the camera state a setting is kept in, its kind and its index there:
//   `mov d2,d0; mov sp,a0; inc4 a0; call KIND; mov d0,d3; mov d2,d0; call INDEX` (0x503ee3e5: 0x503ee4f0, 0x503ee740),
//   once in its first 64 bytes: a write of the setting is a write of that state
// Returns {magnify: {on, x, y, rate, shown, unit: 200} or {settings: {shown, at, rate}, unit: 200}, tele: {active,
// get, kind, index, on, ratio}} (run-time addresses of the words; disassembly notation for the functions; the ids of
// the settings)
const ZOOM_STORE = [0xfc, 0x8a, null, null, null, null, 0xfc, 0x8f, null, null, null, null, 0xf1, 0xd8, 0xfc, 0x83, null, null, null, null,
  0xf1, 0xdc, 0xfc, 0x83, null, null, null, null, 0xdf, 0xf0];
const ZOOM_SHOWN = [0x1e, 0x80, 0x01, 0xdd, null, null, null, null, 0x00, 0x00, 0x2c, null, null, 0x89, 0xdd];
const ZOOM_SETTING = [0x1e, 0x2c, null, null, 0x85, 0x01, 0xdd, null, null, null, null, 0x00, 0x04, 0x2c, null, null, 0x85, 0x01, 0xdd];
const ZOOM_AT = [0x2c, null, null, 0xdd, null, null, null, null, 0x00, 0x04, 0x81, 0xf8, 0xc5, 0x10, 0xf0, 0x77, 0xf8, 0x73, 0x02];
const ZOOM_RATE = [0x2c, null, null, 0xdd, null, null, null, null, 0x00, 0x04, 0x98, 0x85, 0x04, 0x82, 0x00, 0xdd];
const ZOOM_UNIT = 200, ZOOM_TELE = [0x80, null, 0xdd, null, null, null, null, 0x00, 0x04, 0xa0, 0x01, 0xc9, null,
  0x80, null, 0xdd, null, null, null, null, 0x00, 0x04, 0xa0, 0x64, 0xc7, null, 0x80, 0x01, 0xca, 0x03, 0x00];
export function liveZoom(img) {
  const rule = 'liveZoom', D = (o) => h8(0x50000000 + o), u16 = (b, o) => b[o] | b[o + 1] << 8;
  // the one place of a form, looked for by the byte at `by`; undefined for none
  const one = (what, pat, by, also = () => true) => {
    const out = [];
    for (let p = img.indexOf(pat[by], by); p >= 0; p = img.indexOf(pat[by], p + 1)) if (bytesAt(img, p - by, pat) && also(p - by)) out.push(p - by);
    if (out.length > 1) throw new Error(`${rule}: ${out.length} places of the form ${what} (${out.map(D)}), want one`);
    return out[0];
  };
  const store = one('store', ZOOM_STORE, 13, (o) => [8, 16, 24].every((k, i) => u32(img, o + k) === u32(img, o + 2) + 2 * (i + 1)));
  // the products `udf00 imm16,dn` within 40 bytes of the divisor
  const products = (o) => { const out = []; for (let p = o - 40; p < o + 40; p++) if (img[p] === 0xfb && img[p + 1] < 4 && p + 4 <= img.length) out.push(img[p + 2] | img[p + 3] << 8); return out; };
  const unit = [0x2c, 0x2d, 0x2e, 0x2f].map((op) => one('unit', [op, ZOOM_UNIT, 0x00], 1,
    (o) => { const n = products(o); return n.some((w) => w > 1024 && w % 4 === 0 && n.includes(w / 4 * 3)); })).filter((o) => o !== undefined);
  if (unit.length > 1) throw new Error(`${rule}: ${unit.length} places of the form unit (${unit.map(D)}), want one`);
  const shown = one('shown', ZOOM_SHOWN, 13), set = shown === undefined ? null : callAt(img, shown + 3).to;
  if (set !== null && !(img[set] === 0xfc && img[set + 1] === 0x81 && img[set + 6] === 0xde)) throw new Error(`${rule}: ${D(set)}, called at ${D(shown + 3)}, does not store one word`);
  const setting = set !== null ? undefined : one('setting', ZOOM_SETTING, 18, (o) => u16(img, o + 2) === u16(img, o + 14));
  const ids = (pat) => { const out = new Set(); for (let p = img.indexOf(pat[0]); p >= 0; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) out.add(u16(img, p + 1)); return [...out]; };
  let area = null;
  if (set !== null) { if (store !== undefined) area = { on: u32(img, store + 2), x: u32(img, store + 8), y: u32(img, store + 16), rate: u32(img, store + 24), shown: u32(img, set + 2) }; }
  else if (setting !== undefined) {
    const at = one('at', ZOOM_AT, 11), rate = ids(ZOOM_RATE);
    if (at === undefined || rate.length !== 1) throw new Error(`${rule}: a setting for the picture (${D(setting)}), ${at === undefined ? 'none' : 'one'} for the area's middle and ${rate.length} for its rate (${rate}), want one of each`);
    area = { settings: { shown: u16(img, setting + 2), at: u16(img, at + 1), rate: rate[0] } };
  }
  const tele = one('tele', ZOOM_TELE, 23), get = tele === undefined ? null : [2, 15].map((k) => callAt(img, tele + k).to);
  if (get !== null && get[0] !== get[1]) throw new Error(`${rule}: ${D(tele)} reads its two settings with ${get.map(D)}`);
  const state = [];
  if (get !== null) {
    const inner = callAt(img, get[0] + 1)?.to ?? -1;
    for (let p = inner; inner >= 0 && p < inner + 64; p++) {
      if (!bytesAt(img, p, [0x88, 0x3c, 0x50])) continue;
      const kind = callAt(img, p + 3), index = kind && bytesAt(img, p + 3 + kind.len, [0x83, 0x88]) ? callAt(img, p + 5 + kind.len) : null;
      if (index) state.push([kind.to, index.to]);
    }
    if (state.length !== 1) throw new Error(`${rule}: ${state.length} pairs of state calls in ${D(get[0])}, want one`);
  }
  return {
    magnify: area === null || !unit.length ? undefined : { ...area, unit: ZOOM_UNIT },
    tele: get === null ? undefined : { active: 0x50000000 + tele, get: 0x50000000 + get[0], kind: 0x50000000 + state[0][0], index: 0x50000000 + state[0][1], on: img[tele + 1], ratio: img[tele + 14] },
  };
}

// The shooting component's part in magnify (S-LVMAGNIFY, src/lab/lvmagnify.mjs; docs/model-survey.md finding 187; D,
// the addresses E143's, E118's in brackets). OlyHfwOpeShoot sends the component five requests, each built by a
// constructor of its own (`mov ID,d0; movhu d0,(4,a0)`, the arguments at +32 and +36), and the component hands them to
// CtrLVZoomController (its functions' traces "(CMP)startZoomFrame", "(CMP)endZoomFrame", "(CMP)setThroughTypeZoom",
// "(CMP)zoomThrough" and "(CMP)scrollZoomThrough" are loaded at 0x50cba488, 0x50cb9966, 0x50cba162, 0x50cbae20 and
// 0x50cba8b9 [0x50826cdf, 0x50826284, 0x508269b9, 0x5082754d and 0x50827108]):
// - ids: start (966 [16433], startZoomFrame), end (967, endZoomFrame), through (968, zoomThrough: the rate's index) and
//   type (989 [16457], setThroughType) by the function's own trace, whose request's constructor is the first call after
//   the first `calls (a1)` behind the trace's load; scroll (969: the direction, a pointer) is through's id + 1, the one
//   constructor that stores it with two arguments (0x50ac105c);
// - instance: the controller's getter with its word (0x50c641be, 0x603645bc [0x507e2acd, 0x615e2614]): `mov (WORD),d1;
//   cmp 0,d1; bne; mov 196,d0` and the allocation of 196 bytes, a0 the parent (stored, 0 taken);
// - create: its createLiveViewParts() (0x50c64040 [0x507e294f]), called by one method of its own (at [0x507e31dd]),
//   which joins the controller's parts to the capability: `call PARTS; mov a0,(188,a2); mov (192,a2),a1; call; clr d0; clr d0;
//   ret`; until then the word at +188 is 0 and every method works on a null capability;
// - normal, frame, zoom, rate, scroll: its methods, each `mov N,d0; call REQUEST; mov a2,a0; call TABLE; asl 3,d0`
//   with N 1 to 5 (0x50c640dc, 0x50c64076, 0x50c64143, 0x50c63fd5, 0x50c64310 [0x507e29eb, 0x507e2985, 0x507e2a52,
//   0x507e28e4, 0x507e2c1f]): zoom and rate take the rate's index in d0, scroll the direction and the pointer in a1;
// - mode: `mov (188,a0),a0; mov (a1),d0; call` (0x50c6438a [0x507e2c99]), which stores who asked, 1 for these requests;
// - state: the state word of the through image's capability CapThr_ThroughImage (0x60362b38 [0x615e1d70]), the last
//   word its setCapThrState stores: `mov (A),d1; mov d0,(STATE); cmp 1,d1; bne`, up to `ret [],12; mov d0,(308,a0);
//   retf; mov d0,(312,a0); retf` right before setMagnifyAfFrame (0x50bcecec [0x50792383]).
// A function is {fn, mask, size}: its entry (disassembly notation) and its CALL's register mask and frame size, as its
// own `ret` has them. Returns {ids, instance: {fn, mask, size, word}, create, normal, frame, zoom, rate, scroll, mode,
// state}; each found once on the 19 bodies; undefined where the image has no trace of startZoomFrame, a throw for
// anything else.
const MAGNIFY_TRACES = { start: 'OlyHfwOpeShoot::startZoomFrame start', end: 'OlyHfwOpeShoot::endZoomFrame start',
  through: 'OlyHfwOpeShoot::zoomThrough start rate =%d', type: 'OlyHfwOpeShoot::setThroughType start = %d' };
const MAGNIFY_METHODS = { normal: 1, frame: 2, zoom: 3, rate: 4, scroll: 5 };
const MAGNIFY_INSTANCE = [0xfc, 0xa5, null, null, null, null, 0xa5, 0x00, 0xc9, null, 0x2c, 0xc4, 0x00, 0x2d];
const MAGNIFY_CREATE = [0x08, 0xfa, 0x32, 0xbc, 0x00, 0xfa, 0x26, 0xc0, 0x00, 0xdd, null, null, null, null, 0x00, 0x00, 0xdf];
const MAGNIFY_MODE = [0xfa, 0x20, 0xbc, 0x00, 0x71];
const MAGNIFY_STATE = [0xfc, 0xa5, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0xa5, 0x01, 0xc9];
const MAGNIFY_STATE_END = [0xdf, 0x00, 0x0c, 0xfa, 0x10, 0x34, 0x01, 0xde, 0x00, 0x00, 0xfa, 0x10, 0x38, 0x01, 0xde, 0x00, 0x00];
export function liveMagnify(img) {
  const rule = 'liveMagnify', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8, step = (o) => insnLength(img[o], img[o + 1]);
  const places = (pat, from = 0, to = img.length) => { const out = []; for (let p = img.indexOf(pat[0], from); p >= 0 && p < to; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) out.push(p); return out; };
  const one = (what, list) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} places of ${what}${list.length ? ` (${list.slice(0, 8).map(D)})` : ''}, want one`); return list[0]; };
  if (!hasString(img, MAGNIFY_TRACES.start)) return undefined;
  const { base } = imageBase(img), ids = {};
  for (const [name, trace] of Object.entries(MAGNIFY_TRACES)) {
    const at = one(`the trace ${trace}`, findString(img, trace, { nul: true, after: true }));
    let p = one(`${trace}'s load`, loadsOf(img, base + at)), end = p + 0x140, ctor = null;
    for (; p < end && !bytesAt(img, p, [0xf0, 0xf1]); p += step(p));         // calls (a1): the reply handler
    for (p += 2; p < end && ctor === null; p += step(p)) ctor = callAt(img, p);
    const id = ctor === null ? [] : places([0x2c, null, null, 0xf8, 0x70, 0x04], ctor.to, ctor.to + 32);
    ids[name] = u16(one(`the id in ${trace}'s request`, id) + 1);
  }
  const next = ids.through + 1;
  one('the constructor of the scroll request', places([0x2c, next & 0xff, next >> 8, 0xf8, 0x70, 0x04, 0xf8, 0x18, 0x20, 0xf8, 0x38, 0x24, 0xdf]));
  ids.scroll = next;
  // the function around `site`: its first `ret` from there on, and the nearest place at or before it that calls with
  // that ret's mask and size reach
  const func = (what, site) => {
    let e = site;
    while (e < site + 0x100 && img[e] !== 0xdf) e += step(e);
    const mask = img[e + 1], size = img[e + 2], entries = new Set();
    const look = (op, len, from, to) => { for (let p = img.indexOf(op, Math.max(0, from)); p >= 0 && p < to; p = img.indexOf(op, p + 1)) {
      if (img[p + len - 2] !== mask || img[p + len - 1] !== size) continue;
      const { to: t } = callAt(img, p) ?? {}; if (t <= site && t >= site - 0x60) entries.add(t); } };
    look(0xcd, 5, site - 0x8100, site + 0x8100); look(0xdd, 7, 0, img.length - 7);
    if (!entries.size) throw new Error(`${rule}: no call reaches ${what} (${D(site)}) with [0x${mask?.toString(16)}],${size}`);
    return { fn: 0x50000000 + Math.max(...entries), mask, size };
  };
  // call REQUEST with [d2,a2],28; mov an,a0; call TABLE with [a2],20; asl 3,d0
  const method = (p) => { const c = callAt(img, p + 2); if (!c || c.len < 5 || !bytesAt(img, p + c.len, [0xa0, 0x1c])) return false;
    const q = p + 3 + c.len, t = callAt(img, q); return !!t && t.len >= 5 && bytesAt(img, q + t.len - 2, [0x20, 0x14, 0xf8, 0xc0, 0x03]); };
  const out = { ids };
  for (const [name, n] of Object.entries(MAGNIFY_METHODS)) out[name] = func(name, one(`the method ${name}`, places([0x80, n]).filter(method)));
  const inst = one('the controller\'s getter', places(MAGNIFY_INSTANCE)), create = one('createLiveViewParts', places(MAGNIFY_CREATE)), mode = one('the mode\'s setter', places(MAGNIFY_MODE).filter((o) => callAt(img, o + 5)));
  const last = one('the end of setCapThrState', places(MAGNIFY_STATE_END));
  return { ...out, instance: { ...func('the getter', inst), word: u32(img, inst + 2) }, create: func('createLiveViewParts', create + 1), mode: func('mode', mode), state: u32(img, one('setCapThrState', places(MAGNIFY_STATE, last - 48, last)) + 8) };
}

// The shooting component's part in the Peaking button (S-LVPEAKING, src/lab/lvpeaking.mjs; docs/hle-gaps/4.2.md
// 4.2.22; D, the addresses E144's). OlyHfwOpeShoot sends two requests, startMfAssist's (960) and endMfAssist's (959),
// each built by a constructor of its own (`mov ID,d0; movhu d0,(4,a0)`, 0x508403c5) that is called between the
// function's traces "start" and "end"; the first's stores the colour, its stack argument, last: `mov (16,sp),d0; mov
// d0,(40,a0); ret` (0x508403d1). The component's start stores the colour in the through
// image's capability and has the live view's command sent again (0x50a34a4e): `mov (a3),d1; mov (36,a2),d0; mov d1,a0;
// call SET; mov (a3),a0; call SEND`, SET `mov d0,(388,a0); retf` (0x50950ba9), SEND 0x509515d6; its end stores 0 the
// same way (0x50a34bb2). The capability is the getter's in the application's own wrapper of SET (0x50843117): `mov
// d0,d2; mov 0,a0; call GET; mov d2,d0; call SET; ret [d2],8`.
// {ids: {start, end}, arg: the colour's offset in the request, colour: its word's in the capability, get, set, send:
// {fn, mask, size}}; undefined where the image has no trace of startMfAssist, a throw for anything else.
const PEAKING_TRACES = { start: 'OlyHfwOpeShoot::startMfAssist start', end: 'OlyHfwOpeShoot::endMfAssist start' };
const PEAKING_START = [0x77, 0xf8, 0x02, 0x24, 0xf1, 0xe4];
export function livePeaking(img) {
  const rule = 'livePeaking', D = (o) => h8(0x50000000 + o), step = (o) => insnLength(img[o], img[o + 1]);
  const one = (what, list) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} places of ${what}${list.length ? ` (${list.slice(0, 8).map(D)})` : ''}, want one`); return list[0]; };
  const fn = (p) => { const c = callAt(img, p); return c && c.len >= 5 ? { fn: 0x50000000 + c.to, mask: img[p + c.len - 2], size: img[p + c.len - 1], next: p + c.len } : null; };
  if (!hasString(img, PEAKING_TRACES.start)) return undefined;
  const { base } = imageBase(img), ids = {};
  let arg = null;
  const load = (trace) => one(`${trace}'s load`, loadsOf(img, base + one(`the trace ${trace}`, findString(img, trace, { after: true }))));
  for (const [name, trace] of Object.entries(PEAKING_TRACES)) {
    const from = load(trace), to = load(trace.replace(/start$/, 'end')), found = new Set();
    for (let p = from; p < to; p += step(p)) { const c = callAt(img, p); if (!c) continue;
      for (let q = c.to; q < c.to + 24; q++) if (bytesAt(img, q, [0x2c, null, null, 0xf8, 0x70, 0x04])) found.add(q); }
    const id = one(`the id in ${trace}'s request`, [...found]);
    ids[name] = img[id + 1] | img[id + 2] << 8;
    if (name === 'start') for (let q = id + 6, e = id + 24; q < e && img[q] !== 0xdf; q += step(q)) if (bytesAt(img, q, [0x58, null, 0xf8, 0x10, null, 0xdf])) arg = img[q + 4];
  }
  if (arg === null) throw new Error(`${rule}: startMfAssist's request does not store its stack argument last`);
  const pick = (f) => f && { fn: f.fn, mask: f.mask, size: f.size };
  const starts = findBytes(img, PEAKING_START).map((p) => { const set = fn(p + PEAKING_START.length), send = set && bytesAt(img, set.next, [0xf0, 0x03]) ? fn(set.next + 2) : null;
    return send && bytesAt(img, set.fn - 0x50000000, [0xfa, 0x10, null, null, 0xde, 0x00, 0x00]) ? { at: p, set, send } : null; }).filter((x) => x);
  one('the component\'s start', starts.map((x) => x.at));
  const { set, send } = starts[0], to = set.fn - 0x50000000;
  const gets = callsTo(img, to).map((p) => { for (const len of [5, 7]) { const q = p - 1 - len - 3, get = q >= 0 && bytesAt(img, q, [0x82, 0x90, 0x00]) && img[p - 1] === 0x88 ? fn(q + 3) : null; if (get?.next === p - 1) return { at: q, get }; } return null; }).filter((x) => x);
  one('the wrapper that stores the colour', gets.map((x) => x.at));
  return { ids, arg, colour: img[to + 2] | img[to + 3] << 8, get: pick(gets[0].get), set: pick(set), send: pick(send) };
}

// Where the live view's command gets the peaking's flag (S-LVPEAKING, used on E118, E120 and E122; other bodies have
// the form too; D, the addresses E122's): the sender 0x5078084f stores the halfword without flags, `movhu d0,(38,sp);
// mov (28,sp),a0; call COLOUR; cmp 0,d0; beq; mov (28,sp),a0; mov 240,d0; call TYPE; cmp 0,d0; bne` (0x50780886), and
// where the capability has a colour and none of those types, `movhu (38,sp),d0; or 0x4000,d0; movhu d0,(38,sp)` (the
// `or` 0x507808a5). {none, on} or undefined
const THROUGH_FLAG = [0xf8, 0x93, 0x26, 0x5c, null, 0xcd, null, null, 0x00, 0x00, 0xa0, 0x00, 0xc8, null, 0x5c, null, 0x2c, 0xf0, 0x00, 0xcd, null, null, 0x00, 0x00, 0xa0, 0x00, 0xc9, null,
  0xf8, 0xbc, 0x26, 0xfa, 0xe4, 0x00, 0x40, 0xf8, 0x93, 0x26];
export function throughFlag(img) {
  const at = findBytes(img, THROUGH_FLAG);
  if (at.length > 1) throw new Error(`throughFlag: ${at.length} senders, want one`);
  return at.length ? { none: 0x50000000 + at[0], on: 0x50000000 + at[0] + 31 } : undefined;
}

// The peaking the image engine draws on the kind-3 VSC (S-ENGPEAK, src/lab/engpeak.mjs; docs/hle-gaps/4.2.md 4.2.26; D,
// the addresses E122's): job 14's setter (0x504793bc; E118 0x5046070a) looks the threshold up by the Sv, `mov
// LIMITS,a0; mov (4,sp),a1; setlb; movhu (a0),d0; cmp d0,a1; blt; inc d1; add 2,a0; cmp 11,d1; llt` (0x5047944e), then
// loads the offset from OFFSETS + 4 colour + 2 highlight, the threshold from THRESHOLDS + 24 level + 2 step and the
// colour from COLOURS + 4 colour, and stores them in the program's window at +0xa8 and +0xac.
// {limits, thresholds, colours, offsets: run-time addresses, steps, row}; undefined where the image has no such setter
const ENGINE_PEAKING = [0xfc, 0xdc, null, null, null, null, 0x5d, 0x04, 0xdb, 0xf0, 0x60, 0xf1, 0xa1, 0xc0, 0x08, 0x44, 0x20, 0x02, 0xa5, null, 0xd0, 0x57, 0xf1, 0xec,
  0xfc, 0xd0, null, null, null, null, 0xea, 0xf4, 0x88, 0xf1, 0xda, 0xf9, 0x02, null, 0xfc, 0xc2, null, null, null, null, 0xe5, 0xf1, 0xe8, 0xf4, 0x94, 0xf8, 0xc0, 0x10, 0xf2, 0x14,
  0xfc, 0x81, 0xa8, 0x00, 0x00, 0x9d, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x0c, 0xfc, 0x81, 0xac, 0x00, 0x00, 0x9d];
export function enginePeaking(img) {
  const at = findBytes(img, ENGINE_PEAKING);
  if (!at.length) return undefined;
  if (at.length !== 1) throw new Error(`enginePeaking: ${at.length} setters, want one`);
  const [p] = at, out = { limits: u32(img, p + 2) >>> 0, thresholds: u32(img, p + 40) >>> 0, colours: u32(img, p + 62) >>> 0, offsets: u32(img, p + 26) >>> 0, steps: img[p + 19], row: img[p + 37] };
  // (the four tables follow one another: a limit fewer than each row has thresholds, three rows, four colours)
  if (out.row !== 2 * (out.steps + 1) || out.thresholds !== out.limits + out.row || out.colours !== out.thresholds + 3 * out.row || out.offsets !== out.colours + 16) throw new Error(`enginePeaking: the tables do not follow one another: ${JSON.stringify(out)}`);
  return out;
}

// The other calls of the boot's stage 0_3..0_l, next to the queue bind tables' init (H-STAGE0, src/lab/display.mjs
// boot_time; docs/hle-gaps/4.6.md 4.6.22). The stage is a row of marks, `mov MARK,a0; call LOG` with MARK the run-time
// address of a string of its own ("0_3", "0_5", "0_7", "0_9", "0_c", "0_j", "0_k", "QIS", "QIE", "0_l"), each followed
// by its step's calls up to the next mark's load, `clr d0` the only other instruction (0_j's argument) (E143
// 0x50023ede..0x50023fb7, E146 0x50023fbd..0x50024090, E147 0x50023f53..0x50024026, D). The rule reads three of the
// calls' forms (D, the same on E143, E146 and E147); the lab runs the empty functions, the pool and dbg_init, whose
// operation setting opens the system error report's full path (docs/hle-gaps/4.6.md 4.6.22, 4.6.33):
// - dbg_init, 0_7's one call (E143 0x50047287, its first string "dbg_init() start\n" at 0x60116d60 for the compiled-out
//   print 0x50047b3b): `clr d0; mov d0,(W0); mov d0,(W1); mov d0,(W2); mov 1,d2; mov d2,(SET); movbu d0,(GUARD)` (E143
//   W0..W2 0xa31936b8, 0xa31936c0, 0xa31936c4, SET 0xa31936c8 "gdbg_put_operation_setting", GUARD 0xa32bfb5c, the
//   system error report's once-only byte, 0x500473b0), then a 568-byte copy and the log slots' registration
//   0x50047cad; W1, "gdbg_put_exec_state", is set to 1 after it when the SCPU word's bit 10 is set (0x500472cc);
// - the empty functions among 0_9's five calls, `retf` or `clr d0; retf` (E143 0x5005f404, 0x500647e9, 0x5005373b);
//   the other two are PER_SIO's channel init (E143 0x5005f03f) and the serial channels' init (0x5005f464);
// - pool, 0_l's one call (E143 0x5002e30d): count halfword ids from a table copied to words, `movhu (SRC),d0; ...;
//   exth d0; mov d0,(DST)` per id (E143 SRC 0x60042d14.., DST 0x62963bec..), then a loop `setlb; ...; add REC,a0;
//   ...; cmp count,d3; llt` that writes each id and a free byte 0 to count 8-byte records (E143 REC 0xa325ea3c,
//   count 8: the ids 0x80f5..0x80fc), the reply queues the inter-module call 0x5002e39d takes for an id with bit 15
//   (`0x5002e457..0x5002e4bd`).
// Returns {steps: {mark: [{at, to, d0}]} (to the callee in disassembly notation, d0 0 after a `clr d0`, else null),
// dbg_init: {init, zero: [W0, W2], exec: W1, set: SET, guard: GUARD}, empty: [callee], skipped: [0_9's other callees],
// pool: {init, src: [...], dst: [...], records: REC, count}}, undefined where the block lacks one of the marks (the
// E144 family has no "0_k", D: a string scan of E144, E129 and E134); throws where a mark is doubled or out of order, a
// step's calls are not as above, or a form is not met.
const STAGE0_MARKS = ['0_3', '0_5', '0_7', '0_9', '0_c', '0_j', '0_k', 'QIS', 'QIE', '0_l'];
export function stageZeroCalls(img) {
  const rule = 'stageZeroCalls', D = (o) => h8(0x50000000 + o);
  // three searches, not twenty: the strings that begin as the marks do ("0_", "QI"), and the loads of a0
  const heads = new Map([...new Set(STAGE0_MARKS.map((m) => m.slice(0, 2)))].map((h) => [h, findString(img, h, { after: true })]));
  const found = STAGE0_MARKS.map((m) => { const s = UTF8_ENC.encode(m + '\0'); return heads.get(m.slice(0, 2)).filter((o) => bytesAt(img, o, s)); });
  if (found.some((at) => !at.length)) return undefined;
  const { base } = imageBase(img), sites = [], a0Loads = findBytes(img, [0xfc, 0xdc]);
  for (const [i, m] of STAGE0_MARKS.entries()) {
    const at = found[i];
    if (at.length !== 1) throw new Error(`${rule}: ${at.length} "${m}" marks, want one`);
    const loads = a0Loads.filter((p) => loadAt(img, p) === base + at[0]);
    if (loads.length !== 1) throw new Error(`${rule}: ${loads.length} loads of the mark "${m}" into a0, want one`);
    sites.push(loads[0]);
  }
  for (let i = 1; i < sites.length; i++) if (sites[i] <= sites[i - 1]) throw new Error(`${rule}: the mark "${STAGE0_MARKS[i]}" at ${D(sites[i])} is not after "${STAGE0_MARKS[i - 1]}"`);
  const steps = {};
  STAGE0_MARKS.forEach((m, i) => {
    const log = callAt(img, sites[i] + 6);
    if (!log) throw new Error(`${rule}: the mark "${m}"'s load at ${D(sites[i])} is not followed by a call`);
    const calls = [];
    let p = sites[i] + 6 + log.len, d0 = null;
    for (; !(img[p] === 0xfc && img[p + 1] === 0xdc); ) {
      if (img[p] === 0x00) { d0 = 0; p += 1; continue; }
      const c = callAt(img, p);
      if (!c || p - sites[i] > 0x80) throw new Error(`${rule}: step "${m}" has an instruction other than a call or clr d0 at ${D(p)}`);
      calls.push({ at: 0x50000000 + p, to: 0x50000000 + c.to, d0 });
      d0 = null;
      p += c.len;
    }
    if (i + 1 < sites.length && p !== sites[i + 1]) throw new Error(`${rule}: step "${m}" ends at ${D(p)}, not at the next mark's load ${D(sites[i + 1])}`);
    steps[m] = calls;
  });
  const one = (m) => { if (steps[m].length !== 1) throw new Error(`${rule}: step "${m}" has ${steps[m].length} calls, want one`); return steps[m][0].to - 0x50000000; };
  // dbg_init
  const g = one('0_7'), st = [1, 7, 13];
  if (!(img[g] === 0x00 && st.every((k) => bytesAt(img, g + k, [0xfc, 0x81])) && bytesAt(img, g + 19, [0x8a, 0x01, 0xfc, 0x89]) && bytesAt(img, g + 27, [0xfc, 0x82]))) {
    throw new Error(`${rule}: 0_7's call ${D(g)} has not the form of dbg_init`);
  }
  const w = (k) => u32(img, g + k + 2);
  const dbg_init = { init: 0x50000000 + g, zero: [w(1), w(13)], exec: w(7), set: u32(img, g + 23), guard: w(27) };
  // 0_9's empty functions
  const isEmpty = (o) => bytesAt(img, o, [0xde, 0x00, 0x00]) || bytesAt(img, o, [0x00, 0xde, 0x00, 0x00]);
  const empty = steps['0_9'].filter((c) => isEmpty(c.to - 0x50000000)).map((c) => c.to);
  const skipped = steps['0_9'].filter((c) => !isEmpty(c.to - 0x50000000)).map((c) => c.to);
  // the reply queue pool
  const q = one('0_l'), src = [], dst = [];
  let p = q, a1 = null;
  for (; img[p] !== 0xdb && p < q + 0x100; ) {
    if (bytesAt(img, p, [0xfc, 0xac])) { src.push(u32(img, p + 2)); p += 6; }
    else if (bytesAt(img, p, [0xfc, 0x81])) { dst.push(u32(img, p + 2)); p += 6; }
    else if (bytesAt(img, p, [0xfc, 0xdd])) { a1 = u32(img, p + 2); p += 6; }
    else if (img[p] === 0x18 || img[p] === 0x08 || img[p] === 0x0c) p += 1;
    else throw new Error(`${rule}: 0_l's call ${D(q)} has an instruction out of the pool init's form at ${D(p)}`);
  }
  let records = null, count = null;
  for (let k = p; k < p + 0x20; k++) {
    if (records === null && bytesAt(img, k, [0xfc, 0xd0])) records = u32(img, k + 2);
    if (bytesAt(img, k, [0xaf]) && img[k + 2] === 0xd0) { count = img[k + 1]; break; }
  }
  if (img[p] !== 0xdb || records === null || count === null || src.length !== count || dst.length !== count || a1 !== dst[0] || dst.some((x, i) => x !== dst[0] + 4 * i)) {
    throw new Error(`${rule}: 0_l's call ${D(q)} has the pool init's form only in part (${src.length} ids, ${dst.length} copies, records ${records && h8(records)}, count ${count})`);
  }
  return { steps, dbg_init, empty, skipped, pool: { init: 0x50000000 + q, src, dst, records, count } };
}

// The boot's and the modules' task starts by the tasks' own names (src/lab/cpu1.mjs H-CPU1TASKS, H-CPU1AVM;
// docs/hle-gaps/4.6.md 4.6.27). A start is `movhu (WORD),d0; exth d0` or, for an id given as an immediate, `mov
// imm16,d0`, then `call OlyTaSt` and the log mark of the start, `mov NAME,a0; call MARK,[d2],8`, whose string is the
// task's name (E143 0x501e917a: WORD 0x60043476, "DSP0", MARK 0x5002cdb7; D, the same form on E143, E146 and E147). A
// start without the mark, or with the stages' other mark (`call 0x500039f7,[],4`), is not listed. taSt: OlyTaSt's place
// (disassembly notation). Returns [{site: the id's load, word (null for an immediate), id (null for a word), name,
// next: the address after the mark's call}] in the block's order; throws where the marks go to more than one function,
// or where no start has the form.
export function taskStarts(img, taSt) {
  const rule = 'taskStarts', to = taSt - 0x50000000, { base } = imageBase(img), out = [], marks = new Set();
  const nameAt = (v) => {
    const o = v - base;
    if (o < 0 || o >= img.length) return null;
    let s = '';
    for (let k = o; k < img.length && img[k] >= 0x20 && img[k] < 0x7f && s.length < 64; k++) s += String.fromCharCode(img[k]);
    return s.length && img[o + s.length] === 0 ? s : null;
  };
  for (let p = img.indexOf(0xdd, 7); p >= 0 && p + 20 <= img.length; p = img.indexOf(0xdd, p + 1)) {
    if (p + s32(img, p + 1) !== to) continue;
    const word = bytesAt(img, p - 7, [0xfc, 0xac]) && img[p - 1] === 0x18, imm = !word && img[p - 3] === 0x2c;
    if (!(word || imm) || !bytesAt(img, p + 7, [0xfc, 0xdc]) || !bytesAt(img, p + 13, [0xdd]) || !bytesAt(img, p + 18, [0x80, 0x08])) continue;
    const name = nameAt(u32(img, p + 9));
    if (name === null) continue;
    marks.add(p + 13 + s32(img, p + 14));
    const site = p - (word ? 7 : 3);
    out.push({ site: 0x50000000 + site, word: word ? u32(img, site + 2) : null, id: word ? null : img[site + 1] | img[site + 2] << 8, name, next: 0x50000000 + p + 20 });
  }
  if (marks.size !== 1) throw new Error(`${rule}: the starts through ${h8(taSt)} log their names with ${marks.size} functions (${[...marks].map((m) => h8(0x50000000 + m)).join(', ')}), want one`);
  return out;
}

// The face detector's two CPU 3 tasks, their boot step and their queues (src/lab/face.mjs H-CPU3FACE; docs/hle-gaps/4.6.md
// 4.6.30), read from the block. starts: taskStarts' of the block. All of it is D, E143's addresses:
//   - the starts are those of the names "TSK_FACE_FD" (0x501e9685) and "TSK_FACE_MAIN" (0x501e96a7);
//   - the boot step (0x505171ae, its one call at 0x5002427b in USTART_L, mark FDS) reads the dictionary, the two items
//     of resource 0x800b, each to a constant place (`mov ITEM's size + 1024 on the stack; mov 0x800b,d0; ...; mov DEST,a0;
//     mov 0,a1; call res_read`), attaches the detector's interrupt and binds FACE_FD's queue to its flag (0x50524e30:
//     `movhu (QUEUE),d0; movhu (FLAG),d1`), without which a message there wakes nobody;
//   - the queues' id words are those of the object creates by name (0x5052489f: `movhu (WORD),d0; mov NAME,a0; exth d0`)
//     for "FACE_EXEC" (FACE_MAIN's) and "FACE_FD".
// What the tasks do, for face.mjs and src/dev/faceeng.mjs: FACE_FD (0x505174e7) dispatches 17 commands through
// 0x606d6d3c, FACE_MAIN (0x50510b2d) takes 1, 2, 4, 5 and 11; TAKE_FUNC sends FACE_EXEC 1 at 0x506d95be and 2 at
// 0x506d95ee; TAKE_MAIN sends FACE_FD 16 or 15 by the test at 0x503c29d6. An image comes through FACE_FD's ring
// (0x50523aa5; the live view's frame path 0x506de80c -> 0x5052183d). The engines: 0x99600000's driver is
// 0x505201eb..0x50520f36, IRQ 287 (0x50524c5a), its handler 0x50520e84 with the acknowledge 0x50520e7b; 0x99a00000's
// 0x50524ff7..0x50525480, IRQ 286 (0x50524cfb), 0x5052554e with 0x5052548f. The init between the two starts, 0x50510afd
// at 0x501e96a0, is SDET's row's (src/lab/cpu2.mjs)
// offer: the entry TAKE_MOV's frame step gives a live-view image to (0x5052183d, a0 its record of 48 bytes) and the
// mode byte it tests first (0xa32f3e06, 1 while a face mode is on; else it only counts the image), by the entry's
// opening (FACE_OFFER). Null on a build that opens it another way: every one before E143's (their images are not
// studied)
// Returns {fd, main: {site, word}, init, call, loads: [the two calls of res_read], queues: {exec, fd, flag}, offer:
// {entry, mode}}, or null for a build that starts neither task (E146 and E147: X, and none of the names is in their
// blocks). Throws where one of the parts is there without the others, twice, or in another form
const FACE_CALL = (regs, size) => [0xdd, null, null, null, null, regs, size], FACE_RES = [0xfc, 0xcc, 0x0b, 0x80, 0, 0], FACE_A0 = [0xfc, 0xdc, null, null, null, null];
const FACE_INIT_FORM = [...FACE_RES, 0x85, 1, ...FACE_CALL(0xe0, 0x10), 0x2e, 0, 4, 0xe8, 0x42, 4,
  ...FACE_RES, 0x85, 1, ...FACE_A0, 0x95, 0, ...FACE_CALL(0xf0, 0x28),
  ...FACE_RES, 0x04, ...FACE_CALL(0xe0, 0x10), 0xe8, 0x42, 4,
  ...FACE_RES, 0x04, ...FACE_A0, 0x95, 0, ...FACE_CALL(0xf0, 0x28),
  ...FACE_A0, ...FACE_CALL(0, 4), ...FACE_CALL(0xc0, 0x0c), 0xdf, 0x80, 0x0c];
const FACE_LOADS = [0x25, 0x4c], FACE_BIND = 0x60;
// movbu (MODE),d1; mov a0,a2; clr d2; cmp 1,d1; bne ..; mov (COUNT),d1; mov 32,a0; inc d1; mov d1,(COUNT); add a2,a0;
// movhu (a0),d0
const FACE_OFFER = [0xfc, 0xa9, null, null, null, null, 0x92, 0x08, 0xa5, 0x01, 0xc9, null, 0xfc, 0xa5, null, null, null, null,
  0x90, 0x20, 0x44, 0xfc, 0x85, null, null, null, null, 0xf1, 0x78, 0xf0, 0x60];
export function faceTasks(img, starts) {
  const rule = 'faceTasks', { base } = imageBase(img), D = (o) => 0x50000000 + o;
  const one = (hits, what) => { if (hits.length !== 1) throw new Error(`${rule}: ${what}: ${hits.length} of them (${hits.slice(0, 4).map((x) => h8(x)).join(', ') || 'none'}), want one`); return hits[0]; };
  const start = (name) => starts.filter((x) => x.name === name && x.word !== null);
  const [fds, mains] = [start('TSK_FACE_FD'), start('TSK_FACE_MAIN')];
  if (!fds.length && !mains.length) return null;
  const at = (hits, name) => { const s = one(hits.map((x) => x.site), `the starts of ${name}`), x = hits.find((y) => y.site === s); return { site: x.site, word: x.word }; };
  const fd = at(fds, 'TSK_FACE_FD'), main = at(mains, 'TSK_FACE_MAIN');
  const inits = [];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (img[p + 1] === 0xcc && img[p + 2] === 0x0b && bytesAt(img, p, FACE_INIT_FORM)) inits.push(p);
  const init = one(inits.map(D), 'the dictionary steps') - 0x50000000, calls = [];
  for (let p = img.indexOf(0xdd); p >= 0 && p + 5 <= img.length; p = img.indexOf(0xdd, p + 1)) if (p + s32(img, p + 1) === init) calls.push(D(p));
  const call = one(calls, `the calls of ${h8(D(init))}`);
  const bind = init + FACE_BIND + s32(img, init + FACE_BIND + 1);
  if (!bytesAt(img, bind, [0xfc, 0xac, null, null, null, null, 0xfc, 0xad, null, null, null, null, 0x18, 0x19])) throw new Error(`${rule}: ${h8(D(bind))} does not bind a queue to a flag`);
  const words = { FACE_EXEC: [], FACE_FD: [] };
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xac || !bytesAt(img, p + 6, [0xfc, 0xdc, null, null, null, null, 0x18])) continue;
    const o = u32(img, p + 8) - base;
    for (const [name, out] of Object.entries(words)) if (o > 0 && o + name.length < img.length && img[o + name.length] === 0 && [...name].every((c, k) => img[o + k] === c.charCodeAt(0))) out.push(u32(img, p + 2));
  }
  const exec = one(words.FACE_EXEC, 'the creates of the queue FACE_EXEC'), queue = one(words.FACE_FD, 'the creates of the queue FACE_FD');
  if (u32(img, bind + 2) !== queue) throw new Error(`${rule}: ${h8(D(bind))} binds the queue at ${h8(u32(img, bind + 2))}, not FACE_FD's ${h8(queue)}`);
  const offers = [];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (img[p + 1] === 0xa9 && bytesAt(img, p, FACE_OFFER)) offers.push(p);
  const offer = offers.length ? one(offers.map(D), 'the entries of a live-view image') - 0x50000000 : null;
  return { fd, main, init: D(init), call, loads: FACE_LOADS.map((o) => D(init + o)), queues: { exec, fd: queue, flag: u32(img, bind + 8) },
    offer: offer === null ? null : { entry: D(offer), mode: u32(img, offer + 2) } };
}

// The boot stage of the OM-1 generation's four ISEQ tasks (src/lab/take.mjs H-ISEQ; docs/hle-gaps/4.3.md 4.3.85): the
// module's init, `call INIT,[],4`, right before the first of four starts in a row, ISEQ_MAIN, ISEQ_PROC, ISEQ_COMP and
// ISEQ_COMP2 (E143 0x501e9ad3: INIT 0x50863cb5; D, the same form on E146 and E147). starts: taskStarts' list. Returns
// {init, tasks: [{name, word}]}; undefined on a body without an ISEQ_PROC (the older ones name other tasks, ISEQ_MAI and
// its like); throws where the four are not in a row or no call stands before them.
const ISEQ_TASKS = ['ISEQ_MAIN', 'ISEQ_PROC', 'ISEQ_COMP', 'ISEQ_COMP2'];
export function iseqTasks(img, starts) {
  const rule = 'iseqTasks', D = (o) => h8(0x50000000 + o);
  if (!starts.some((x) => x.name === ISEQ_TASKS[1])) return undefined;
  const k = starts.findIndex((x) => x.name === ISEQ_TASKS[0]), four = k < 0 ? [] : starts.slice(k, k + ISEQ_TASKS.length);
  if (four.map((x) => x.name).join() !== ISEQ_TASKS.join() || four.some((x, i) => x.word === null || (i > 0 && x.site !== four[i - 1].next))) {
    throw new Error(`${rule}: the starts ${four.map((x) => `${x.name} ${h8(x.site)}`).join(', ')} are not ${ISEQ_TASKS.join(', ')} in a row by id words`);
  }
  const at = four[0].site - 0x50000000 - 7, c = callAt(img, at);
  if (!c || c.len !== 7 || img[at + 5] !== 0 || img[at + 6] !== 4) throw new Error(`${rule}: ${D(at)}, before ISEQ_MAIN's start, is not call INIT,[],4`);
  return { init: 0x50000000 + c.to, tasks: four.map(({ name, word }) => ({ name, word })) };
}
// The EMS1 driver's init (src/lab/take.mjs H-EMS1INIT; docs/hle-gaps/4.2.md 4.2.21), from the boot stage that calls it:
// `call INIT,[],4; mov TEXT,a0; call TRACE,[],4; call TAKE_MOV's init,[],8; call TAKE_MAIN's init,[],4` (E143 0x501e8f60,
// D, the same form on E146 and E147). main: TAKE_MAIN's init. Throws unless exactly one place has it.
export function ems1Init(img, main) {
  const at = [], call = (o, room) => { const c = callAt(img, o); return c?.len === 7 && img[o] === 0xdd && img[o + 5] === 0 && img[o + 6] === room ? c.to : null; };
  for (let p = img.indexOf(0xdd, 27); p >= 0; p = img.indexOf(0xdd, p + 1)) {
    if (call(p, 4) === main - 0x50000000 && call(p - 7, 8) !== null && call(p - 14, 4) !== null && bytesAt(img, p - 20, [0xfc, 0xdc]) && call(p - 27, 4) !== null) at.push(p - 27);
  }
  if (at.length !== 1) throw new Error(`ems1Init: ${at.length} boot stages call an init before TAKE_MOV's and TAKE_MAIN's ${h8(main)}: ${at.map((o) => h8(0x50000000 + o)).join(', ')}`);
  return 0x50000000 + call(at[0], 4);
}
// The two functions a frame of the pixel-shift merge goes through, from the tasks' entries (disassembly notation):
// main_frame, ISEQ_MAIN's for its message 2 with the kind 1 (E143 0x50867d4f), and proc_frame, ISEQ_PROC's for its own
// with the kind 2 (0x50867ddf), both with the frame's number in d0. ISEQ_MAIN reads its queue with the function it calls
// for its flag's bit 1, `btst 1,d0; beq; movhu (WORD),d0; exth d0; call` (0x508651b8 -> 0x5086554d); there, and in
// ISEQ_PROC's own loop, stands `mov (a2),d0; cmp KIND,d0; bne` and, within 0x28 bytes, `mov (4,a2),d0; call` (0x508655bc,
// 0x50864faa; D, the same forms on E146 and E147). One place each, or it throws.
export function iseqFrames(img, main, proc) {
  const rule = 'iseqFrames', D = (o) => h8(0x50000000 + o);
  const one = (what, list) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} places of ${what} (${list.map((o) => D(o)).join(', ')}), want one`); return list[0]; };
  const within = (from, len, f) => Array.from({ length: len }, (_, k) => from + k).map(f).filter((x) => x !== null);
  const read = one(`ISEQ_MAIN's queue read after ${h8(main)}`, within(main - 0x50000000, 0x80, (p) => {
    const c = bytesAt(img, p, [0xf8, 0xec, 0x01, 0xc8]) && bytesAt(img, p + 5, [0xfc, 0xac]) && img[p + 11] === 0x18 ? callAt(img, p + 12) : null;
    return c && c.to;
  }));
  const frame = (from, len, kind) => one(`kind ${kind} after ${D(from)}`, within(from, len, (p) => {
    if (!bytesAt(img, p, [0x72, 0xa0, kind, 0xc9])) return null;
    for (let q = p + 5; q < p + 0x28; q++) if (bytesAt(img, q, [0xf8, 0x02, 0x04])) return callAt(img, q + 3)?.to ?? null;
    return null;
  }));
  return { main_frame: 0x50000000 + frame(read, 0x100, 1), proc_frame: 0x50000000 + frame(proc - 0x50000000, 0x180, 2) };
}
// The image library's two steps that name a pipeline job (src/lab/take.mjs H-ISEQ; 4.3.85; D, the same bytes on E143, E146
// and E147): dispatch, `movbu (KIND,a0),d0; mov TABLE,a1; asl2 d0; mov (d0,a1),a1; calls (a1); exthu d0; ret [],4`, which
// calls the handler of the request's kind (a0 the request, KIND 16; E143 0x5046d814), and go, `mov (8,a0),a1; mov
// (4,a1),d0; btst 0xb00000,d0; beq`, which starts the program the set-up wrote (0x504814d2). Returns {dispatch, kind_at,
// go}; undefined where there is no go and at most one dispatch (E118, E120 and E122 have neither, the other 13 bodies
// the dispatch alone; X, a byte scan); throws on a go without its dispatch, or on two places of either.
export const LIB_DISPATCH = [0xf8, 0x40, null, 0xfc, 0xdd, null, null, null, null, 0x54, 0xf3, 0x91, 0xf0, 0xf1, 0x1c, 0xdf, 0x00, 0x04];
const LIB_GO = [0xf8, 0x24, 0x08, 0xf8, 0x01, 0x04, 0xfc, 0xec, 0x00, 0x00, 0xb0, 0x00, 0xc8];
export function imageLibrary(img) {
  const rule = 'imageLibrary', D = (o) => h8(0x50000000 + o);
  const find = (form) => { const r = []; for (let p = img.indexOf(form[0]); p >= 0; p = img.indexOf(form[0], p + 1)) if (img[p + 1] === form[1] && bytesAt(img, p, form)) r.push(p); return r; };
  const d = find(LIB_DISPATCH), g = find(LIB_GO);
  if (!g.length && d.length <= 1) return undefined;
  if (d.length !== 1 || g.length !== 1) throw new Error(`${rule}: ${d.length} dispatches (${d.map(D).join(', ')}) and ${g.length} goes (${g.map(D).join(', ')}), want one of each`);
  return { dispatch: 0x50000000 + d[0], kind_at: img[d[0] + 2], go: 0x50000000 + g[0] };
}

// Where a request of the image library has its pictures (src/lab/focusrun.mjs S-FOCUSDEV; 4.3.123): its kind 21, a
// development chained behind another, holds the second's own request at `inner`: its handler (row 21 of the dispatch's table;
// E143 0x5046dfaa, E146 0x5045f94e, E147 0x5046e1ba) adds it to the request's address, `add INNER,d0; mov d0,(Q,sp); add
// 16,d0` (D). The offsets go with it (X, the requests of a focus stack): form, a picture record's word of format and pitch,
// behind the addresses; dests, the first destination by kind (0 development, 3 scale); stride, from one to the next.
// Undefined where there is no imageLibrary; throws on another form
const REQUEST_FORMS = { 456: { form: 8, dests: { 0: 916, 3: 596 }, stride: 56 }, 504: { form: 16, dests: { 0: 1084, 3: 704 }, stride: 68 } };
export function libraryRequest(img) {
  const L = imageLibrary(img);
  if (!L) return undefined;
  const { base } = imageBase(img), table = u32(img, L.dispatch - 0x50000000 + 5), h = u32(img, table - base + 4 * 21) - base, r = new Set();
  for (let p = h; p < h + 0x50; p++) if (bytesAt(img, p, [0xfa, 0xc0, null, null, 0x42, null, 0x28, 0x10])) r.add(img[p + 2] | img[p + 3] << 8);
  const [inner] = r;
  if (r.size !== 1 || !REQUEST_FORMS[inner]) throw new Error(`libraryRequest: the handler ${h8(0x50000000 + h)} of kind 21 adds ${[...r].join(', ') || 'nothing'}, not one of ${Object.keys(REQUEST_FORMS).join(', ')}`);
  return { inner, ...REQUEST_FORMS[inner] };
}

// The DSP driver's function of a job whose program it loads at its first call: job 8, a High Res Shot's composition on a
// tripod (src/lab/hirescomp.mjs S-HIRESCOMP; docs/hle-gaps/4.3.md 4.3.93), job 9, the sum of Live ND's frames
// (src/lab/dspeng.mjs S-NDSUM; 4.3.100), and job 2, LIVE COMP's merge (S-LIVECOMP; 4.3.107), whose btst has the short form
// and whose SIZE is `clr d1`. D, the same bytes but the addresses on E143 (0x504264ad, 0x504264f4 and 0x504262fc), E146
// (0x50421eaa, 0x50421ef1 and 0x50421cf9) and E147 (0x5043017f, 0x504301c6 and 0x5042ffce): `mov (CONTROL),d0; mov a0,a2;
// btst 1 << JOB,d0; beq` over `clr d0; mov d0,(4,sp); mov 0x8007,d0; mov JOB,d1; mov PROGRAM,a0; mov 0,a1; call LOAD`, the program's load, to `mov
// JOB,d0; mov SIZE,d1; mov a2,a0; call SUBMIT`, a0 the job's record. Returns {at, load, program}: the function, its call of
// LOAD and PROGRAM; undefined where there is none; throws on two
const DSP_JOB = (job, size, level = null) => {
  const bit = 1 << job, test = job < 8 ? [0xf8, 0xec, bit] : job < 16 ? [0xfa, 0xec, bit & 0xff, bit >> 8] : [0xfc, 0xec, 0, 0, bit >> 16, 0], a = test.length;   // (btst of 8 bits, 16 or 32)
  return { job, head: [0xfc, 0xa4, null, null, null, null, 0x92, ...test, 0xc8, null, 0x00, 0x42, 0x04, 0xfc, 0xcc, 0x07, 0x80, 0x00, 0x00, 0x85, job, 0xfc, 0xdc, null, null, null, null, 0x95, 0x00, 0xdd],
    submit: level === null ? [0x80, job, ...(size ? [0x85, size] : [0x04]), 0x98] : [0xf8, 0x02, level, 0x85, size, 0xa0, 3, 0xc4, 3, 0x04, 0x80, job, 0x98], skip: a + 7, program: a + 22, load: a + 28 };
};
const DSP_JOB2 = DSP_JOB(2, 0), DSP_JOB8 = DSP_JOB(8, 0x20), DSP_JOB9 = DSP_JOB(9, 0x10), DSP_JOB18 = DSP_JOB(18, 0x10), DSP_JOB19 = DSP_JOB(19, 0x10);
function dspJob(img, { job, head, submit, skip, program, load }) {
  const r = [];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xa4 || !bytesAt(img, p, head)) continue;
    const q = p + skip + img[p + skip + 1];                                        // (the beq's target)
    if (bytesAt(img, q, submit) && callAt(img, q + submit.length)) r.push(p);
  }
  if (r.length > 1) throw new Error(`dspJob${job}: ${r.length} places (${r.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  if (!r.length) return undefined;
  return { at: 0x50000000 + r[0], load: 0x50000000 + r[0] + load, program: u32(img, r[0] + program) };
}
export const dspJob2 = (img) => dspJob(img, DSP_JOB2);
export const dspJob8 = (img) => dspJob(img, DSP_JOB8), dspJob9 = (img) => dspJob(img, DSP_JOB9);
// Live GND's two, the composition of its frames and the blend after it (src/lab/gndsum.mjs; 4.3.106); E143 has neither
export const dspJob18 = (img) => dspJob(img, DSP_JOB18), dspJob19 = (img) => dspJob(img, DSP_JOB19);
// Focus Stacking's five (src/lab/focusrun.mjs S-FOCUSDSP; docs/hle-gaps/4.3.md 4.3.123), one after the other (E143
// 0x50426341, 0x50426387, 0x504263d5, 0x5042641a, 0x50426468): the jobs 4 and 6 take one channel more below level 3, which
// is a word of the record: `mov (LEVEL,a2),d0; mov 16,d1; cmp 3,d0; bcs; clr d1` before the submit. {3: {at, load,
// program}, ..}, or undefined where there is none of them; throws on some
const STACK_JOBS = [DSP_JOB(3, 0x10), DSP_JOB(4, 0x10, 40), DSP_JOB(5, 0), DSP_JOB(6, 0x10, 28), DSP_JOB(7, 0)];
export function stackJobs(img) {
  const jobs = Object.fromEntries(STACK_JOBS.map((J) => [J.job, dspJob(img, J)])), n = Object.values(jobs).filter(Boolean).length;
  if (n && n !== STACK_JOBS.length) throw new Error(`stackJobs: ${Object.keys(jobs).filter((k) => !jobs[k])} not found, want all of 3 to 7`);
  return n ? jobs : undefined;
}
// Where REC_IMAGE answers a focus stack's request itself, with no file (src/lab/rec.mjs; 4.3.123): its handler of a finished
// packet compares the packet's status with 40662, too many frames left out (E143 0x50541f29: `cmp 40662,d0; beq; jmp`), and
// for a shot of the kind 19 publishes the take-free event, frees the packet's buffers and calls REC's reply, `clr d0; mov
// d3,a0; movhu d0,(a0); mov a3,a0; call REPLY` (0x50541fdc). reply: REC's reply. The call's return address, or undefined where
// no body code has the comparison; throws on two places
export const STACK_LOST = 40662;
export function stackRefusal(img, reply) {
  const cmp = [0xfc, 0xc8, STACK_LOST & 0xff, STACK_LOST >> 8, 0, 0, 0xc8], r = [];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xc8 || !bytesAt(img, p, cmp)) continue;
    for (let q = p; q < p + 0x100; q++) { const c = callAt(img, q); if (c && 0x50000000 + c.to === reply) r.push(0x50000000 + q + c.len); }
  }
  if (r.length > 1) throw new Error(`stackRefusal: ${r.length} places (${r.map(h8).join(', ')}), want one`);
  return r[0];
}

// Live GND in TAKE_MAIN (src/lab/take.mjs; docs/hle-gaps/4.3.md 4.3.106; D, one place each and the same bytes on E146 and
// E147, none on E143):
//   state  its state DigitalGnd's number, by the states' table, records of {number, name, entry, two tokens' tables}: the
//          one record that names the string, whose neighbours have the numbers beside it
//   black  where the sensor's four black levels of a frame lie in the driver's result, the 0x500 slot's packet, by the
//          state's own function at the plane's end (E147 0x503b4a10): `mov (24,d3),a1; mov (BLACK,a1),d0; mov d0,(28,a2)`
//   list   where that packet keeps the list of the frames on their way, by the slot's end (E147 0x503b9087): `mov (LIST,a1),a3;
//          mov a3,a0; inc4 a0; mov (a0),d0; or 0x40000,d0`; an entry's first word is the frame's record, whose first is the shot
// Returns {state, black, list}, or undefined where there is none
const GND_STATE = 'DigitalGnd', STATE_RECORD = 20;
const GND_BLACK = [0xcf, 0xf0, 0xf8, 0xfe, 0xfc, 0xf1, 0xd3, 0xf1, 0xd6, 0xdd, null, null, null, null, 0, 0, 0xaa, 0, 0xc8, 0x2c, 0x9f, 0x18, 0xf1, 0x6f, 0xf0, 0x07, 0x9a, 0x1c, 0xfa, 0x01, null, null, 0xf1, 0x6a, 0x62];
const GND_LIST = [0xf1, 0xd3, 0x9a, 0x18, 0xf1, 0x6e, 0xf0, 0x06, 0x82, 0xfa, 0x2d, null, null, 0x9c, 0x50, 0x70, 0xfc, 0xe4, 0, 0, 4, 0];
export function liveGnd(img) {
  const rule = 'liveGnd', { base } = imageBase(img), all = (form) => {
    const r = [];
    for (let p = img.indexOf(form[0]); p >= 0; p = img.indexOf(form[0], p + 1)) if (bytesAt(img, p, form)) r.push(p);
    return r;
  };
  const one = (r, what) => { if (r.length !== 1) throw new Error(`${rule}: ${what}: ${r.length} places (${r.map((o) => h8(0x50000000 + o)).join(', ')}), want one`); return r[0]; };
  const text = all([0, ...[...GND_STATE].map((c) => c.charCodeAt(0)), 0]);
  if (!text.length) return undefined;
  const v = base + one(text, `the name ${GND_STATE}`) + 1, word = [v, v >>> 8, v >>> 16, v >>> 24].map((x) => x & 0xff);
  const row = one(all(word).filter((p) => p >= STATE_RECORD + 4 && [-1, 0, 1].every((k) => u32(img, p - 4 + k * STATE_RECORD) === u32(img, p - 4) + k)), `the states' record of ${GND_STATE}`);
  const half = (p) => img[p] | img[p + 1] << 8;
  return { state: u32(img, row - 4), black: half(one(all(GND_BLACK), "the frame's black levels") + 30), list: half(one(all(GND_LIST), 'the frames\' list') + 11) };
}
// What the merge of a handheld High Res Shot asks of units the lab stands in for (src/lab/hireshand.mjs; docs/hle-gaps/4.3.md
// 4.3.104; D, the same bytes but the addresses on E143, E146 and E147):
//   jobs   the DSP driver's functions of the jobs 11 to 14, in dspJob8's form (E143 0x50426547, 0x5042658e, 0x504265d5 and
//          0x5042661c, one after the other)
//   ask    the function that asks the A53 for a frame's transform (0x50484f39): `mov (W),d1; mov a0,a2; add -24,sp; call;
//          cmp 0,d0; bne; mov 100,d0; mov d0,(4,sp); mov 4,d0; mov 30,d1; mov sp,a1; mov 48,a0 ..; mov 30,d0; call`, a0 the request
//   ems1   the init of EMS1's driver (0x501a6827), which the boot calls: three halfwords and a word of its queue cleared, the
//          queue's 92 bytes, then the engine's own, `mov 276,d0; mov 5,d1; mov HANDLER,a0`, which attaches its interrupt
// Returns {jobs: {11: {at, load, program}, ..}, ask, ems1}; undefined where there is none of them; throws on some, or on two
// places of one
const HAND_JOBS = [11, 12, 13, 14].map((job) => DSP_JOB(job, 0x20));
const HAND_ASK = [0xfc, 0xac, null, null, null, null, 0x92, 0x18, 0xdd, null, null, null, null, null, null, 0x82, 0xaa, 0x00, 0xc9, null,
  0x80, 0x64, 0x42, 0x04, 0x80, 0x04, 0x85, 0x1e, 0x98, 0x95, 0x30, 0xdd];
const HAND_EMS1 = [0x00, 0xfc, 0x81, null, null, null, null, 0xfc, 0x83, null, null, null, null, 0xfc, 0x83, null, null, null, null, 0xfc, 0x83, null, null, null, null,
  0xfc, 0xdc, null, null, null, null, 0x85, 0x5c, 0xdd, null, null, null, null, null, null, 0xcd], HAND_EMS1_IRQ = [0x2c, 0x14, 0x01, 0x85, 0x05, 0xfc, 0xdc];
export function handMerge(img) {
  const at = (r, what) => { if (r.length > 1) throw new Error(`handMerge: ${r.length} places of ${what} (${r.map((o) => h8(0x50000000 + o)).join(', ')}), want one`); return r.length ? 0x50000000 + r[0] : undefined; };
  const jobs = Object.fromEntries(HAND_JOBS.map((J) => [J.job, dspJob(img, J)])), ask = [], init = [];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] === 0xac && bytesAt(img, p, HAND_ASK)) ask.push(p);
    if (img[p + 1] !== 0x81 || !bytesAt(img, p - 1, HAND_EMS1)) continue;
    const c = callAt(img, p + HAND_EMS1.length - 2);
    if (c && bytesAt(img, c.to, HAND_EMS1_IRQ)) init.push(p - 1);
  }
  const H = { jobs, ask: at(ask, "the A53's request"), ems1: at(init, "EMS1's init") }, all = [...Object.values(jobs), H.ask, H.ems1], n = all.filter((v) => v === undefined).length;
  if (n === all.length) return undefined;
  if (n) throw new Error(`handMerge: jobs ${Object.keys(jobs).filter((k) => jobs[k])}, the A53's request ${H.ask && h8(H.ask)}, EMS1's init ${H.ems1 && h8(H.ems1)}: want all`);
  return H;
}

// How the body IS moves the sensor for the eight frames of a High Res Shot on a tripod (src/lab/hirescomp.mjs;
// docs/hle-gaps/4.3.md 4.3.102; D, the same bytes on E143, E146, E147 and ten other bodies). After each frame
// HsContTake sends BC_EXEC command 2, whose handler (E143 0x5014009f) asks, in the stage mode 4, for the record of the
// next frame's number (0x5014010d): `cmp 8,d2; beq; exthu d0; udfu01 6,d0; mov d0,a1; add TABLE,a1; movhu (4,a1),d0;
// mov 1,d3; movhu d0,(4,a0); movhu (a1),d0; movhu d0,(a0); movhu (2,a1),d0; movhu d0,(2,a0)` (0x50149fa0), a row of
// three halfwords a frame. The controller's command 0x23 ("super-resolution drive" by its own debug text, amount_x and
// amount_y) gets the first and the third (0x50149e52); the second is the first again. Returns the rows' [x, y], signed,
// from the first frame's to the eighth's, in thirds of a um; undefined where there is no such function; throws
// on two, and on a table that is not of this form or does not start at the centre
const STAGE_ROW = [0xaa, 0x08, 0xc8, 0x20, 0x1c, 0xf9, 0x14, 0x06, 0xf1, 0xe1, 0xfc, 0xd1, null, null, null, null, 0xf8, 0x61, 0x04, 0x8f, 0x01, 0xf8, 0x70, 0x04,
  0xf0, 0x61, 0xf0, 0x70, 0xf8, 0x61, 0x02, 0xf8, 0x70, 0x02];
const STAGE_TABLE = 12, STAGE_FRAMES = 8;
export function stageShifts(img) {
  const r = [];
  for (let p = img.indexOf(0xaa); p >= 0; p = img.indexOf(0xaa, p + 1)) if (img[p + 1] === 0x08 && bytesAt(img, p, STAGE_ROW)) r.push(p);
  if (r.length > 1) throw new Error(`stageShifts: ${r.length} places (${r.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  if (!r.length) return undefined;
  const at = u32(img, r[0] + STAGE_TABLE) - imageBase(img).base, half = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  if (at < 0 || at + 6 * STAGE_FRAMES > img.length) throw new Error(`stageShifts: the table of ${h8(0x50000000 + r[0])} lies outside the block`);
  const rows = Array.from({ length: STAGE_FRAMES }, (_, k) => [0, 2, 4].map((o) => half(at + 6 * k + o)));
  if (rows.some(([x, again]) => x !== again) || rows[0].some(Boolean)) throw new Error(`stageShifts: the table of ${h8(0x50000000 + r[0])} is not eight rows of x, x and y from the centre on`);
  return rows.map(([x, , y]) => [x, y]);
}
// How the body IS moves the sensor between the frames of a handheld High Res Shot (src/lab/ismcu.mjs A-ISMCU-2;
// docs/hle-gaps/4.7.md 4.7.73; D). After each frame but the last the correction's end goes out as the controller's
// command 0x27 ("handheld super-resolution drive" by the driver's own text) with the row of the frame's number from 0,
// two signed bytes x and y in thirds of a um, relative steps: `exthu d0; inc d0; cmp FRAMES,d0; bcc` and, 85 bytes
// behind it, `exthu d0; add d0,d0; mov TABLE,a2; movbu (d0,a2),d0; movbu d0,(operand); call NUMBER; exthu d0; add
// d0,d0; add d0,a2; movbu (1,a2),d0` (E143 0x50147045 and 0x5014709a). Returns the rows [x, y], one fewer than the
// frames: 11 on E143, E146 and E147, 15 on E134, E139, E144 and E148, which take sixteen frames; undefined where there
// is no such code (the other bodies of the 19); throws on two, and on a table outside the block
const HAND_COUNT = [0x1c, 0x40, 0xa0, null, 0xc6], HAND_BACK = 85;
const HAND_ROW = [0x1c, 0xe0, 0xfc, 0xde, null, null, null, null, 0xf4, 0x02, 0xfc, 0x82, null, null, null, null, 0xcd, null, null, null, null, 0x1c, 0xe0, 0xf1, 0x62, 0xf8, 0x42, 0x01];
export function handShifts(img) {
  const r = [];
  for (let p = img.indexOf(0x1c); p >= 0; p = img.indexOf(0x1c, p + 1)) if (img[p + 1] === 0xe0 && bytesAt(img, p, HAND_ROW) && bytesAt(img, p - HAND_BACK, HAND_COUNT)) r.push(p);
  if (r.length > 1) throw new Error(`handShifts: ${r.length} places (${r.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  if (!r.length) return undefined;
  const at = u32(img, r[0] + 4) - imageBase(img).base, n = img[r[0] - HAND_BACK + 3] - 1, s8 = (o) => img[o] << 24 >> 24;
  if (n < 1 || at < 0 || at + 2 * n > img.length) throw new Error(`handShifts: the table of ${h8(0x50000000 + r[0])} lies outside the block`);
  return Array.from({ length: n }, (_, k) => [s8(at + 2 * k), s8(at + 2 * k + 1)]);
}
// The returns of the data-cache flush in the two functions that move the CPU's bus window for REC, to a buffer outside the
// DRAM and back (src/dev/bus.mjs; docs/hle-gaps/4.3.md 4.3.97; D, the same bytes on E143, 0x4e871 and 0x4edf3 of the block,
// E146 and E147): `mov 8,d0; mov d0,(4,sp); call FLUSH`, then the window's register 0x98100058 read, or written with the word
// kept. Returns [map, back]; undefined where one is missing; throws on two of one
const FLUSH_CALL = [0x80, 0x08, 0x42, 0x04, 0xcd, null, null, 0xc0, 0x10];
const WINDOW_MAP = [...FLUSH_CALL, 0xf8, 0xbc, 0x08, 0xf1, 0xe0, 0xb8, 0xc9, 0x10, 0xfc, 0xa7, 0x58, 0x00, 0x10, 0x98];
const WINDOW_BACK = [...FLUSH_CALL, 0x1e, 0xaa, 0x00, 0xc9, 0x10, 0xfc, 0xa5, 0x58, 0x00, 0x10, 0x98];
export function windowFlushes(img) {
  const out = [WINDOW_MAP, WINDOW_BACK].map((form) => {
    const r = [];
    for (let p = img.indexOf(0x80); p >= 0; p = img.indexOf(0x80, p + 1)) if (img[p + 1] === 0x08 && bytesAt(img, p, form)) r.push(0x50000000 + p + FLUSH_CALL.length);
    if (r.length > 1) throw new Error(`windowFlushes: ${r.length} places (${r.map(h8).join(', ')}), want one`);
    return r[0];
  });
  return out.includes(undefined) ? undefined : out;
}

// MM's address of a handle in 64 bits, d0 the low word and d1 the high one, where MM has one: a Bayer buffer past the first
// 4 GB has no other (Live ND's frames, docs/hle-gaps/4.3.md 4.3.100; D). REC's source of a shot (E146 0x5052af73, E147
// 0x5053a19a) asks it for a handle of bank 0 and MM_ADDR for another: `btst 0xff00,d0; bne; mov (a2),d0; call BAYER; exthu
// d0; call ADDR64; bra; mov (a2),d0; call BAYER; exthu d0; call MM_ADDR; clr d1`. Returns {addr64, bayer, mm_addr};
// undefined on E143, whose addresses have 32 bits; throws on two
const ADDR64 = [0xfa, 0xec, 0x00, 0xff, 0xc9, 0x14, 0x72, 0xdd, null, null, null, null, null, null, 0x1c, 0xdd, null, null, null, null, null, null,
  0xca, 0x13, 0x72, 0xdd, null, null, null, null, null, null, 0x1c, 0xdd, null, null, null, null, null, null, 0x04, 0x5c];
export function mmAddr64(img) {
  const r = [];
  for (let p = img.indexOf(0xfa); p >= 0; p = img.indexOf(0xfa, p + 1)) if (img[p + 1] === 0xec && bytesAt(img, p, ADDR64) && callAt(img, p + 7).to === callAt(img, p + 25).to) r.push(p);
  if (r.length > 1) throw new Error(`mmAddr64: ${r.length} places (${r.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return r.length ? { addr64: 0x50000000 + callAt(img, r[0] + 15).to, bayer: 0x50000000 + callAt(img, r[0] + 7).to, mm_addr: 0x50000000 + callAt(img, r[0] + 33).to } : undefined;
}

// The position a phone sends over Bluetooth (src/lab/phonepos.mjs S-PHONEPOS; docs/hle-gaps/4.3.md 4.3.98), in CPU 1's
// BLE handler. Its conversion takes the state in d0 (0 no position, 2 none yet, 3 the packet's) and hands the 28-byte
// position to gps_main_set_locate (the firmware's name for it) through a wrapper: `clr d1; mov d1,(4,sp); mov d1,(8,sp);
// mov ZERO,a1; mov sp,a0; add 12,a0; mov -7,d2; ..; movhu d0,(STATE); mov sp,a2; add 12,a2; movhu d0,(36,sp); exthu d0;
// cmp 0,d0; bne; mov d0,(ON); jmp TAIL; cmp 3,d0; beq; jmp TAIL; movbu (PACKET),d0`, TAIL `mov a2,a0; call`. The check
// of the same packet's ranges answers 0 or 1: `clr d2; clr d0; mov d0,(4,sp); mov d0,(8,sp); movbu (PACKET + 5),d0`.
// set_locate copies its argument to BLOCK first: `mov BLOCK,a1; mov -7,d1; setlb; mov (a0),d0; ..`. All D: E143
// 0x518f61b3, 0x518f6115, 0x518f7ed4, E146 0x51908de6, 0x51908d48, 0x5190af12, E147 0x51911012, 0x51910f74, 0x5191325e.
// Returns {convert, check, set, on, packet, block}, the data run-time; undefined where the conversion is not there;
// throws where it stands twice or a part is of another form
const PHONE_CONVERT = [0x04, 0x46, 0x04, 0x46, 0x08, 0xfc, 0xdd, ...N4, 0x3c, 0x20, 0x0c, 0x8a, 0xf9, 0xdb, 0x75, 0x51, 0x64, 0x50, 0x48, 0xd9, 0xfc, 0x83, ...N4,
  0x3e, 0x22, 0x0c, 0xf8, 0x93, 0x24, 0x1c, 0xa0, 0x00, 0xc9, null, 0xfc, 0x81];
const PHONE_PACKET = [0xcc, null, null, 0xa0, 0x03, 0xc8, null, 0xcc, null, null, 0xfc, 0xa8], PHONE_SET = [0xfc, 0xdd, ...N4, 0x85, 0xf9, 0xdb, 0x70, 0x50, 0x61, 0x51, 0x44, 0xd9];
export function phonePosition(img) {
  const rule = 'phonePosition', c = oneAt(img, PHONE_CONVERT, rule, 'conversions of a phone\'s position');
  if (c === null) return undefined;
  const bad = (what) => { throw new Error(`${rule}: ${h8(0x50000000 + c)} ${what}`); };
  const on = c + PHONE_CONVERT.length, p = on + 4;
  if (!bytesAt(img, p, PHONE_PACKET)) bad('does not go on to a packet');
  const packet = u32(img, p + PHONE_PACKET.length), tail = p + ((img[p + 1] | img[p + 2] << 8) << 16 >> 16);
  const wrap = img[tail] === 0x98 ? callAt(img, tail + 1) : null, set = wrap && callAt(img, wrap.to);
  if (!set || !bytesAt(img, set.to, PHONE_SET)) bad('does not end in a call of set_locate');
  const check = oneAt(img, [0x08, 0x00, 0x42, 0x04, 0x42, 0x08, 0xfc, 0xa8, ...le32(packet + 5)], rule, 'range checks of its packet');
  if (check === null) bad('has no range check of its packet');
  return { convert: 0x50000000 + c, check: 0x50000000 + check, set: 0x50000000 + set.to, on: u32(img, on), packet, block: u32(img, set.to + 2) };
}

// The C3D module's words (src/lab/c3d.mjs S-C3DEXE; docs/hle-gaps/4.2.md 4.2.19), by the play API's drawn-buffer
// function, the one place that loads its log id 0x30063 into d0. The function it asks lies in the module and has one
// form: `movhu (H),d0; movhu (W),d1; mov d0,a0; mov (DRAWN),d0; call HOOK; mov (DRAWN),d0; ret [],4`. DISPLAY's
// question follows it at once: `mov (STATUS),d1; clr d0; cmp d0,d1; beq; mov (DEVICE),d1; mov 2,d0; cmp 9,d1; bne`.
// The layer info function before it stores its argument in DEVICE and loads the 24-byte record it answers in:
// `mov d1,(DEVICE); exth d1; cmp 9,d1; bne; mov LAYER,a2`. The copy of START's two buffers is a function of its own,
// `mov BUFFERS,a1; mov (a0),d0; mov (4,a0),d1; mov d0,(a1); mov d1,(4,a1); retf`. All D: E143 0x504085a7, 0x5101d985,
// 0x5101d9a9, 0x5101d902 and 0x510193de; E146 0x50403e4e, 0x51027c99; E147 0x50411e4d, 0x5103106e. Returns {drawn,
// status, device, width, height, layer, buffers} (run-time addresses); undefined on a body whose drawn-buffer function
// calls none of that form; throws where a part is met in part or twice.
const C3D_DRAWN_ID = 0x30063, C3D_API_SPAN = 0x60, C3D_LAYER_SPAN = 0xa0;
const C3D_DRAWN = [0xfc, 0xac, null, null, null, null, 0xfc, 0xad, null, null, null, null, 0xf1, 0xe0, 0xfc, 0xa4, null, null, null, null,
  0xdd, null, null, null, null, null, null, 0xfc, 0xa4, null, null, null, null, 0xdf, 0x00, 0x04];
const C3D_STATUS = [0xfc, 0xa5, null, null, null, null, 0x00, 0xa1, 0xc8, 0x11, 0xfc, 0xa5, null, null, null, null, 0x80, 0x02, 0xa5, 0x09, 0xc9];
const C3D_LAYER = [0xfc, 0x81, null, null, null, null, 0x15, 0xa5, 0x09, 0xc8, null, 0xfc, 0xde];
const C3D_BUFFERS = [0xfc, 0xdd, null, null, null, null, 0x70, 0xf8, 0x04, 0x04, 0x61, 0xf8, 0x15, 0x04, 0xde, 0x00, 0x00];
export function c3dModule(img) {
  const rule = 'c3dModule', D = (o) => h8(0x50000000 + o);
  const apis = loadsOf(img, C3D_DRAWN_ID).filter((p) => img[p + 1] === 0xcc);
  if (apis.length !== 1) { if (!apis.length) return undefined; throw new Error(`${rule}: ${apis.length} loads of the log id ${h8(C3D_DRAWN_ID)}, want one`); }
  const asked = new Set();
  for (let p = apis[0]; p < apis[0] + C3D_API_SPAN; p++) { const c = callAt(img, p); if (c && bytesAt(img, c.to, C3D_DRAWN)) asked.add(c.to); }
  if (!asked.size) return undefined;
  const [q] = asked, end = q + C3D_DRAWN.length, drawn = u32(img, q + 16);
  if (asked.size !== 1 || u32(img, q + 29) !== drawn) throw new Error(`${rule}: the drawn-buffer function ${D(apis[0])} asks ${[...asked].map(D).join(', ')}, want one that answers one word`);
  if (!bytesAt(img, end, C3D_STATUS)) throw new Error(`${rule}: no status question after ${D(q)}`);
  const status = u32(img, end + 2), device = u32(img, end + 12), layers = [], copies = [];
  for (let p = q - C3D_LAYER_SPAN; p < q; p++) if (bytesAt(img, p, C3D_LAYER) && u32(img, p + 2) === device) layers.push(u32(img, p + 13));
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (bytesAt(img, p, C3D_BUFFERS)) copies.push(u32(img, p + 2));
  if (layers.length !== 1 || copies.length !== 1) throw new Error(`${rule}: ${layers.length} layer records before ${D(q)} and ${copies.length} copies of two buffers in the block, want one of each`);
  return { drawn, status, device, width: u32(img, q + 8), height: u32(img, q + 2), layer: layers[0], buffers: copies[0] };
}

// The C3D module's sprite tables (src/lab/c3ddraw.mjs; docs/hle-gaps/4.2.md 4.2.19), by the two functions that index them
// (D: E143 0x5101ce87 and 0x5101cd04, E146 0x51027141 and 0x51026fbe, E147 0x5103070e and 0x5103050c). The look-up of a
// sprite is found by the three places it takes a number from, one before the other: `cmp COUNT,d2; bge` (E143
// 0x5101ce8f); within 0x20 bytes `asl 3,d0; mov d0,a0; add SETS,a0` (0x5101cea3); within 0x40 more `lsr 16,d0; asl 3,d0;
// mov RECTS,a0; mov (d0,a0),a1` (0x5101ced5). The load of a drawing's atlases, `cmp LISTS,d1; blt; ret; .. add
// LISTS,d0`. SETS holds {u32 entries, u16 count} of 8 bytes a set, an entry {u32 id, u32 atlas << 16 | rectangle}; RECTS
// {u32 rectangles} of 8 bytes an atlas, a rectangle {x, y, w, h} u16; the lists {u32 rows, u16 count} of 8 bytes, a row
// {atlas, width, height} u16. Partial Color's drawing takes its marker's id from a table of u16 by the hue, `movhu
// (a2),d1; mov HUES,a0; add d1,d1; movhu (d1,a0),d0; mov -16.0,d1` (D: E143 0x5101b86a, E146 0x510259da, E147
// 0x5102f75b). Returns {sets, count, rects, lists, listCount, hues} (run-time addresses); undefined where the block has
// neither function; throws for one alone, two of one, or without that one load of HUES.
const C3D_COUNT = [0xaa, null, 0xc2], C3D_SETS = [0xf8, 0xc0, 0x03, 0xf1, 0xe0, 0xfc, 0xd0], C3D_RECTS = [0xf8, 0xc4, 0x10, 0xf8, 0xc0, 0x03, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x90];
const C3D_SETS_SPAN = 0x40, C3D_COUNT_SPAN = 0x20;
const C3D_ATLASES = [0x04, 0x46, 0x28, 0x46, 0x2c, 0x46, 0x30, 0x81, 0x1d, 0xa5, null, 0xc0, 0x05, 0xdf, 0xf0, 0x44, 0x1c, 0xf8, 0xc0, 0x03, 0xfc, 0xc0];
const C3D_HUES = [0xf0, 0x66, 0xfc, 0xdc, null, null, null, null, 0xe5, 0xf4, 0x84, 0xfc, 0xcd, 0x00, 0x00, 0x80, 0xc1];
export function c3dSprites(img) {
  const rule = 'c3dSprites', places = (form) => {
    const at = [];
    for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) at.push(o);
    return at;
  };
  const within = (form, from, to) => { const at = []; for (let o = Math.max(from, 0); o < to; o++) if (bytesAt(img, o, form)) at.push(o); return at; };
  const look = places(C3D_RECTS).flatMap((rects) => within(C3D_SETS, rects - C3D_SETS_SPAN, rects).flatMap((sets) => within(C3D_COUNT, sets - C3D_COUNT_SPAN, sets).map((count) => ({ rects, sets, count }))));
  const load = places(C3D_ATLASES);
  if (!look.length && !load.length) return undefined;
  if (look.length !== 1 || load.length !== 1) throw new Error(`${rule}: ${look.length} sprite look-ups and ${load.length} atlas loads, want one of each`);
  const hues = places(C3D_HUES);
  if (hues.length !== 1) throw new Error(`${rule}: ${hues.length} loads of a marker's id by the hue, want one`);
  const { rects, sets, count } = look[0];
  return { sets: u32(img, sets + C3D_SETS.length), count: img[count + 1], rects: u32(img, rects + 8), lists: u32(img, load[0] + C3D_ATLASES.length), listCount: img[load[0] + 10],
    hues: u32(img, hues[0] + 4) };
}

// The A/D driver's init (fact 'adc', src/lab/play.mjs H-ADINIT; docs/hle-gaps/4.7.md 4.7.20), which the boot calls at
// stage 0_3..0_l (E143 0x5004d3c3 from 0x50023f55, D) and which alone fills the channel table the driver's requests
// look their channel up in (0x5004d62d). Its form (E143 0x5004d3c3..0x5004d42b, D): `clr d0` and three stores of the
// driver's state, the core byte's getter, `extbu d0; asl 4,d0; mov d0,a1; add CONFIGS,a1` (16-byte records by the
// core byte), `mov (4,a1),d0; mov RING,a0; mov d0,(TABLE); movbu (8,a1),d0; movbu d0,(COUNT)` (the table of 3-byte
// entries {channel, converter channel, completion kind} and its count), the request ring cleared, `mov (12,a1),d0;
// call CONV; ret [],4`, where the converter's init CONV opens `mov d0,d1; clr d0; movbu d0,(abs); mov IRQ,d0` and
// attaches the converter's IRQ (E143 0x5004ccc7, 319). E143's (AD_E143): CONFIGS 0x60118724, TABLE 0xa32bff10, COUNT
// 0xa32bff14, IRQ 319. One such init on every expanded image of the E143 and E144 families (X, a byte scan of the
// table's load and stores: E143 0x5004d3e9, E146 0x5004ee6b, E147 0x5004ec07, E144 0x500474c8, E145 0x50045536,
// E148 0x50048228, E142 0x50046262, E140 0x5004583b, E132 0x50045243; none on E122). Returns {init, configs, table,
// count, irq} (disassembly notation and the words), undefined where no init has the form; throws for two.
const AD_TABLE_LOAD = [0xf8, 0x01, 0x04, 0xfc, 0xdc, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0xf8, 0x41, 0x08, 0xfc, 0x82];
const AD_HEAD = [0x00, 0xfc, 0x81, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0xfc, 0x82, null, null, null, null];
const AD_SPAN = 0x80;
export function adDriver(img) {
  const rule = 'adDriver', D = (o) => h8(0x50000000 + o), found = [];
  for (let o = img.indexOf(0xf8); o >= 0 && o + AD_TABLE_LOAD.length + 4 <= img.length; o = img.indexOf(0xf8, o + 1)) {
    if (!bytesAt(img, o, AD_TABLE_LOAD)) continue;
    // before it: `extbu d0; asl 4,d0; mov d0,a1; add imm32,a1` (14 f8 c0 04 f1 e1 fc d1 imm32), after the head and the
    // core byte's call (d32 call, 7 bytes)
    const add = o - 6, getter = add - 6 - 7;
    if (!bytesAt(img, add - 6, [0x14, 0xf8, 0xc0, 0x04, 0xf1, 0xe1]) || !bytesAt(img, add, [0xfc, 0xd1]) || img[getter] !== 0xdd) continue;
    const init = getter - AD_HEAD.length;
    if (!bytesAt(img, init, AD_HEAD)) continue;
    found.push({ init, configs: u32(img, add + 2), table: u32(img, o + 11), count: u32(img, o + 20) });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`${rule}: ${found.length} A/D inits (${found.map((f) => D(f.init)).join(', ')}), want one`);
  const f = found[0];
  if (!callsTo(img, f.init).length) throw new Error(`${rule}: the A/D init ${D(f.init)} is called by nothing`);
  // the converter's init: the init's last call, `mov (12,a1),d0; call CONV; ret [],4`
  let conv;
  for (let p = f.init; p < f.init + AD_SPAN; p++) {
    if (bytesAt(img, p, [0xf8, 0x01, 0x0c])) { const c = callAt(img, p + 3); if (c && bytesAt(img, p + 3 + c.len, [0xdf, 0x00, 0x04])) conv = c.to; break; }
  }
  if (conv === undefined) throw new Error(`${rule}: the A/D init ${D(f.init)} does not end calling the converter's init with the record's word +12`);
  if (!bytesAt(img, conv, [0x81, 0x00, 0xfc, 0x82, null, null, null, null, 0x2c])) throw new Error(`${rule}: the converter's init ${D(conv)} does not open mov d0,d1; clr d0; movbu d0,(abs); mov imm16,d0`);
  return { init: 0x50000000 + f.init, configs: f.configs, table: f.table, count: f.count, irq: img[conv + 9] | img[conv + 10] << 8 };
}
// The serial controller's driver under PER_SIO's channels (fact 'sio', src/lab/sio.mjs S-SIOBUS), the layer that
// PER_SIO's IIC calls start their transfers through (E132: the IIC write 0x5004ba70 and write-read 0x5004bac8 call
// the transfer start 0x500506cb, the write-read the receive start 0x500509be before it, D):
// - tx_start and rx_start, the controller index's transfer and receive starts: the index's mode byte from its record
//   picks the start of that mode, `mov d0,d2; extbu d2; <scale> d2; mov a1,d3; mov d2,a1; add REC,a1; clr d2; movbu
//   d2,(2,a1); movbu (1,a1),d2; mov TX,a1; asl2 d2; mov (d2,a1),a2; extbu d0; exthu d1; extbu d3; mov d3,a1; calls
//   (a2)`, and the receive start the same with `mov 1,d2` and its own table (E132 0x500506cb and 0x500509be, records
//   of 8 bytes, `asl 3,d2`; E143 0x5005dc03 and 0x5005def6, of 20, `udfu01 20,d2`; D);
// - done, the two completion tables [transfer, receive], by the index, that the registration `extbu d1; cmp 1,d1;
//   bne; ... mov T1,a1; mov a0,(d2,a1); cmp 2,d1; bne; ... mov T2,a1; mov a0,(d0,a1); retf` fills (E132 0x50051145,
//   which PER_SIO's IIC configuration 0x5004b96e calls with its own completions; the other registration of that form
//   before it, 0x50051124, fills tables no dispatch reads so, D), and dispatch, the function the controller's
//   interrupt calls a completion through, `mov T1,a0; call D` with d0 the index and d1 the status, 0 or 0xffff (E132
//   0x50051814 from 0x5005176c and 0x5005166c; it reads the table's entry with interrupts locked and calls it with
//   d0 and d1, D);
// - restart, the table of each index's restart list {count, positions} (the control 0x500505e1's mode 2 stores it,
//   `extbu d0; asl2 d0; mov RS,a1; mov a0,(d0,a1); ret`, E132 0x50050644; a transfer's loop restarts before the
//   byte at each position, 0x50050866, and the interrupt clears the entry at the transfer's end, 0x5005171d, D);
// - channels, the word that points to the channel map, a byte per channel's halfword: PER_SIO's channel to its
//   controller index, `extbu d0; mov (M),a0; add d0,d0; movbu (d0,a0),d0; retf` (E132 0x5005238c, M 0xa2b1c84c, D),
//   and map_init, the function that sets the word, the one store `mov d0,(M)`: it picks the running core's map from
//   the board's table (E132 0x50052089, its store at 0x500520bc; the end of PER_SIO's channel init 0x50052016, which
//   the boot calls at 0x50022205; E143 0x5005f0b2 and 0x5005f03f, D).
// Each part exactly once on each of the 15 expanded images but the E118 family's, whose driver has the starts and
// registration but no such dispatch, restart store or map (X, a byte scan of the 18). Returns {tx_start, rx_start,
// done, dispatch, restart, channels, map_init} (code in disassembly notation, the tables and the word run-time
// addresses), or undefined where a part is missing; throws for two of one.
const SIO_W = [null, null, null, null];
const SIO_REG = [0x15, 0xa5, 0x01, 0xc9, 0x0d, 0x82, 0x16, 0x56, 0xfc, 0xdd, ...SIO_W, 0xf3, 0xc9, 0xa5, 0x02, 0xc9, 0x0c, 0x14, 0x54, 0xfc, 0xdd, ...SIO_W, 0xf3, 0xc1, 0xde, 0x80, 0x04];
const SIO_TX = [0xf1, 0xd7, 0xf1, 0xe9, 0xfc, 0xd1, ...SIO_W, 0x08, 0xf8, 0x59, 0x02, 0xf8, 0x49, 0x01, 0xfc, 0xdd, ...SIO_W, 0x56, 0xf3, 0xa9, 0x14, 0x1d, 0x17, 0xf1, 0xed, 0xf0, 0xf2];
const SIO_RX = [0xf1, 0xea, 0xfc, 0xd2, ...SIO_W, 0x8a, 0x01, 0xf8, 0x5a, 0x02, 0xf8, 0x4a, 0x01, 0xfc, 0xde, ...SIO_W, 0x56, 0xf3, 0xaa, 0x14, 0x19, 0xf1, 0xd6, 0x1a, 0xf1, 0xe9, 0xf0, 0xf2];
const SIO_RESTART = [0x14, 0x54, 0xfc, 0xdd, ...SIO_W, 0xf3, 0xc1, 0xdf, 0x00, 0x04];
const SIO_MAP = [0x14, 0xfc, 0xa0, ...SIO_W, 0xe0, 0xf4, 0x00, 0xde, 0x00, 0x00];
const SIO_HEAD = [0x82, 0x16], SIO_SCALE = 3;          // a start's `mov d0,d2; extbu d2` and its 3-byte scale before the pattern
const SIO_MAP_SPAN = 0x80;
export function sioDriver(img) {
  const all = (pat) => { const at = []; for (let p = img.indexOf(pat[0]); p >= 0 && p + pat.length <= img.length; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) at.push(p); return at; };
  const one = (what, at) => { if (at.length > 1) throw new Error(`sioDriver: ${at.length} ${what} (${at.map((p) => h8(0x50000000 + p)).join(', ')}), want one`); return at[0]; };
  // the registrations whose first table a dispatch is called with: `mov T1,a0` (fc dc T1) then a call
  const dispatches = (t) => new Set(loadsOf(img, t).filter((p) => img[p + 1] === 0xdc).map((p) => callAt(img, p + 6)?.to).filter((to) => to !== undefined));
  const regs = all(SIO_REG).map((p) => ({ p, done: [u32(img, p + 10), u32(img, p + 24)] })).map((r) => ({ ...r, to: dispatches(r.done[0]) })).filter((r) => r.to.size);
  const reg = one('completion registrations with a dispatch', regs.map((r) => r.p));
  const tx = one('transfer starts', all(SIO_TX)), rx = one('receive starts', all(SIO_RX));
  const restart = one('restart-list stores', all(SIO_RESTART)), map = one('channel maps', all(SIO_MAP));
  if ([reg, tx, rx, restart, map].includes(undefined)) return undefined;
  const r = regs.find((x) => x.p === reg);
  if (r.to.size !== 1) throw new Error(`sioDriver: the completion table ${h8(r.done[0])} is dispatched through ${r.to.size} functions, want one`);
  const start = (p, what) => {
    const e = p - SIO_SCALE - SIO_HEAD.length;
    if (!bytesAt(img, e, SIO_HEAD)) throw new Error(`sioDriver: the ${what} at ${h8(0x50000000 + p)} does not open with mov d0,d2; extbu d2`);
    return 0x50000000 + e;
  };
  if (u32(img, tx + 6) !== u32(img, rx + 4)) throw new Error(`sioDriver: the transfer and receive starts index records ${h8(u32(img, tx + 6))} and ${h8(u32(img, rx + 4))}`);
  const channels = u32(img, map + 3), set = all([0xfc, 0x81, ...[0, 8, 16, 24].map((s) => (channels >>> s) & 0xff)]);   // mov d0,(M)
  if (set.length !== 1) throw new Error(`sioDriver: ${set.length} stores of d0 to the channel map's word ${h8(channels)}, want one`);
  const mapInit = entryOf(img, set[0], SIO_MAP_SPAN);
  if (mapInit === undefined) throw new Error(`sioDriver: the store of the channel map's word at ${h8(0x50000000 + set[0])} is in no called function`);
  return { tx_start: start(tx, 'transfer start'), rx_start: start(rx, 'receive start'), done: r.done, dispatch: 0x50000000 + [...r.to][0],
    restart: u32(img, restart + 4), channels, map_init: 0x50000000 + mapInit };
}
// The boot's state that the lab's start leaves unset because the boot steps that set it do not run (fact 'boot',
// src/lab/menu.mjs S-BOOTSTAGE, src/lab/play.mjs S-BOOTKEY):
// - stage, the ready word of the image's stages: the boot readies the run-time image in stages, and code that needs a
//   stage's part waits for or tests its bit, n - 1 for stage n, through the one test `mov (W),d1; add -1,d0; mov 1,d2;
//   asl d0,d2; mov d2,d0; and d1,d0; beq; mov 1,d0; bra; clr d0; retf [d2],4` (E143 0x50024dcf, W 0xa32df1f4, which
//   the per-segment step 0x50024eda sets after CPU 2's overlay loader has read the segment, docs/om1-cores-spec.md
//   3.6; E129 0x50022e30, W 0xa2b4d2cc, which the stage step 0x50022f51(n) sets once the loader 0x50022ec0 has marked
//   the stage's part read in 0xa2b4d2d0, D);
// - key, UI_IN's boot key, the code of the key that started the camera: UI_IN's init (E143 0x5014e3ab, from its start
//   stage) takes it from its key table at the sub-CPU's wake factor, `asl2 d0; mov (d0,a0),d0; mov d0,(W); cmp
//   0x1000003,d0`, or stores 0x1000001 for a factor past the table (E143 0x5014e4bb..d4, W 0xa32dab30; E133
//   0x500f5e8c..ba, W 0xa2ae718c, D), and UI_IN's getter answers it (E143 0x5014c3bf, E133 0x500f45ce: the camera
//   application's wake-up judgement, the display start and the power path read it, D).
// Each test and store exactly once on each of the 15 expanded images but the E118 family's, which hold neither (X, a
// byte scan of the 18). Returns {key, stage}, the two run-time words, both null where neither is held (the lab then
// sets neither: no code of the build tests a stage bit or reads a boot key of this form); throws for two of either,
// or one without the other.
const STAGE_TEST = [0xfc, 0xa5, null, null, null, null, 0x28, 0xff, 0x8a, 0x01, 0xf2, 0x92, 0x88, 0xf2, 0x04, 0xc8, 0x06,
  0x80, 0x01, 0xca, 0x03, 0x00, 0xde, 0x80, 0x04];
const BOOT_KEY_STORE = [0x54, 0xf3, 0x00, 0xfc, 0x81, null, null, null, null, 0xfc, 0xc8, 0x03, 0x00, 0x00, 0x01];
export function bootState(img) {
  const stage = oneAt(img, STAGE_TEST, 'bootState', 'stage-bit tests'), key = oneAt(img, BOOT_KEY_STORE, 'bootState', 'boot key stores');
  if (stage === null && key === null) return { key: null, stage: null };
  if (stage === null || key === null) throw new Error(`bootState: ${stage === null ? 'no stage-bit test' : 'no boot key store'}, but the other`);
  return { key: u32(img, key + 5), stage: u32(img, stage + 2) };
}
// The wait for the end of a serial NOR read in the flash driver's poll routine (src/dev/snor.mjs S-SNOR, src/lab/loader.mjs
// H-SNORPOLL; docs/hle-gaps/4.6.md 4.6.34): `mov START,a0; mov (a0),d0; btst 1,d0; beq END; L: nop; mov (a0),d0; btst 1,d0;
// bne L; END: mov 1,d0; mov d0,(DONE); clr d0; mov d0,(UNIT)` (E143 0x50001e7e, L 0x50001e8a; E146 one byte on, E147
// 0x50001e6d; D). Returns {loop: L (disassembly notation), start, done, unit: the registers}, or null where the build has no
// such wait (the bodies whose main block lies in NAND); throws for two.
const SNOR_POLL = [0xfc, 0xdc, null, null, 0xd0, 0x98, 0x70, 0xf8, 0xec, 0x01, 0xc8, 0x09, 0xcb, 0x70, 0xf8, 0xec, 0x01, 0xc9, 0xfb,
  0x80, 0x01, 0xfc, 0x81, null, null, 0xd0, 0x98, 0x00, 0xfc, 0x81, null, null, 0xd0, 0x98];
export function snorPoll(img) {
  const at = oneAt(img, SNOR_POLL, 'snorPoll', 'waits for the end of a serial NOR read');
  return at === null ? null : { loop: 0x50000000 + at + 12, start: u32(img, at + 2), done: u32(img, at + 23), unit: u32(img, at + 30) };
}
// What the section loader's task (E143's USTART_L2 0x50024572, entry) does after its tenth post: `call CREQ; call TAIL,[],8;
// mov imm,a0; call PRINT; mov imm,a0; call MARK; ret` (E143 0x50024889..0x500248b1, TAIL 0x504262b5, PRINT 0x50002dd8; D).
// entry, creq (the post, E143 0x50036120) and the answer {tail} in disassembly notation; throws on another form.
const LOADER_POSTS = 10, LOADER_TASK_SPAN = 0x600;
export function loaderTail(img, entry, creq) {
  const callee = (o) => (0x50000000 + o + u32(img, o + 1)) >>> 0, from = entry - 0x50000000, posts = [];
  for (let o = from; o < from + LOADER_TASK_SPAN && posts.length < LOADER_POSTS; o++) if (img[o] === 0xdd && callee(o) === creq) posts.push(o);
  const o = posts.at(-1) + 7;
  if (posts.length !== LOADER_POSTS || !bytesAt(img, o, [0xdd, null, null, null, null, 0, 8, 0xfc, 0xdc, null, null, null, null, 0xdd]) || !bytesAt(img, o + 20, [0xfc, 0xdc, null, null, null, null, 0xdd, null, null, null, null, 0, 4, 0xdf])) {
    throw new Error(`loaderTail: the task ${h8(entry)} posts ${posts.length} times to ${h8(creq)} and does not end as read`);
  }
  return { tail: callee(o) };
}
// The load tier of each section (fact 'section_tiers', src/lab/secready.mjs's audit): how far the boot's start tasks
// have come when they first need it. The five tasks, USTART to USTART5, each open with the trace mark "UsrN\n" and end
// with "PrN\n", each mark held and loaded once (X, a byte scan of the 16 images with a section loader: USTART4's
// E143 0x501e9d57 and 0x501e9e7d, E142 0x50171a62 and 0x50171b3d). Between its marks a task names its sections in one
// of two ways, `mov n,d0` and a call (D):
// - of the stage wait, the function after bootState's stage test, which sleeps until bit n - 1 of the stages' ready word
//   is set (E143, E146, E147, whose loader task posts the per-section steps to the cores: E143 USTART 1, USTART2 2,
//   USTART3 3 and 4, USTART4 6 and 7, USTART5 8, 9 and 10, 0x500248d0 .. 0x501e9eee);
// - of the per-section step itself, the function that runs to the one store of the ready word; it waits for the
//   section's bit of COPIED first (the flash-copy bodies: E142 USTART 1 0x50025287, USTART2 2 0x50170df8, USTART3 3 and
//   4 0x50171327, 0x5017133d, USTART4 5 and 6 0x50171a8b, 0x50171adb, USTART5 7, 8 and 9 0x50171b82 .. 1bae).
// Either way nothing after the call runs before the section is in RAM. The tier is the task's: 0 for USTART to USTART3,
// 1 for USTART4, 2 for USTART5, which USTART3 starts after its sections' stages (E142 0x501719ff, 0x50171a27). null for
// a section no start task names, its order not read: 5 on E143, E146 and E147 (posted by the loader task, no wait for
// it anywhere) and on E139, E144 and E148 (stepped by the loader task itself after the copy, E139 0x50024e55).
// sectionOrder(img): {wait, step (null where no start task calls it), sites: [{n, task, at, by: 'wait' | 'step'}],
// tiers: [section 1's first]}, in the disassembly notation, or null where the image holds no section loader or stage
// test (the E118 family); throws for a mark not held and loaded once, a second step, a section two tasks name, or tiers
// that fall with the section number (the sections are copied in number order).
const START_TIERS = [0, 0, 0, 1, 2];     // USTART .. USTART5
const STEP_SPAN = 0x140;                 // the step's store of the ready word after its entry (E142 0xdd, E145 0x10e)
export function sectionOrder(img, stage = bootState(img).stage, sections = sectionLoader(img)) {
  if (sections === null || stage === null) return null;
  const { base } = imageBase(img), test = oneAt(img, STAGE_TEST, 'sectionOrder', 'stage-bit tests'), wait = test + STAGE_TEST.length;
  if (callAt(img, wait + 2)?.to !== test) throw new Error(`sectionOrder: no stage wait after the stage test ${h8(0x50000000 + test)}`);
  const store = oneAt(img, [0xfc, 0x81, ...le32(stage)], 'sectionOrder', "stores of the stages' ready word");
  if (store === null) throw new Error(`sectionOrder: no store of the stages' ready word ${h8(stage)}`);
  const mark = (name) => {
    const held = findString(img, `${name}\n`, { nul: true, after: true }), at = held.flatMap((o) => loadsOf(img, base + o));
    if (held.length !== 1 || at.length !== 1) throw new Error(`sectionOrder: the start task mark "${name}" is held ${held.length} times and loaded ${at.length} times, want once`);
    return at[0];
  };
  const sites = [], tiers = sections.ends.map(() => null);
  let step = null;
  START_TIERS.forEach((tier, i) => {
    const from = mark(`Usr${i + 1}`), to = mark(`Pr${i + 1}`);
    if (to <= from) throw new Error(`sectionOrder: start task ${i + 1} ends at ${h8(0x50000000 + to)}, before its start ${h8(0x50000000 + from)}`);
    let n = null;                        // the constant of a `mov n,d0` right before
    for (let p = from; p < to;) {
      const c = callAt(img, p), len = c?.len ?? insnLength(img[p], img[p + 1]);
      if (c && n !== null) {
        const by = c.to === wait ? 'wait' : c.to < store && store - c.to <= STEP_SPAN && runsTo(img, c.to, store) ? 'step' : null;
        if (by === 'step' && step !== null && step !== c.to) throw new Error(`sectionOrder: the start tasks call two steps, ${h8(0x50000000 + step)} and ${h8(0x50000000 + c.to)}`);
        if (by === 'step') step = c.to;
        if (by !== null) {
          if (n < 1 || n > tiers.length) throw new Error(`sectionOrder: ${h8(0x50000000 + p)} names section ${n} of ${tiers.length}`);
          if (sites.some((s) => s.n === n)) throw new Error(`sectionOrder: section ${n} named twice, at ${h8(sites.find((s) => s.n === n).at)} and ${h8(0x50000000 + p)}`);
          sites.push({ n, task: i + 1, at: 0x50000000 + p, by });
          tiers[n - 1] = tier;
        }
      }
      n = img[p] === 0x80 ? img[p + 1] : null;
      p += len;
    }
  });
  const read = tiers.filter((t) => t !== null);
  if (!read.length || read.some((t, i) => i && t < read[i - 1])) throw new Error(`sectionOrder: the start tasks give the sections the tiers ${JSON.stringify(tiers)}, not one order`);
  return { wait: 0x50000000 + wait, step: step === null ? null : 0x50000000 + step, sites, tiers };
}

// The boot chain's stage-3 module init that the lab's start skips (fact 'mm_init', src/lab/osd.mjs H-MMINIT): the
// chain traces each step, `mov <"3_8">,a0; call trace`, and then starts the step. The E143 and E144 families start a
// task there, `movhu (id),d0; exth d0; call` (E143 0x501e96f1, E144 0x5018f813, D); the E118 family calls a module's
// init directly, the call right after the trace's (E122 0x50186771 -> 0x50483a1f, which sets up two slot managers at
// 0xa18a37f4 and 0xa18a382c, their ids from the static words 0x60040e58.., whose methods the application's property
// reads reach, 0x502caa17 -> 0x50483c43 -> 0x504854cf `calls ((36,a2))`: without it E122's application start called
// address 0, X; E118 0x501765c7 -> 0x5046ae65 and E120 0x5016c018 ->
// 0x50447041, the same module's init in another form, two slots set up and then the slots' calls, D; the three
// near one place of E143's code, 0x50532e62, X: bin/xwhere.mjs). "3_8" is held, NUL-led and loaded once, on E143,
// E146, E147, E144, E139, E142, E140 and the E118 family, on no other of the 18 (X, a byte scan). Returns the init
// (disassembly notation), or null where the string is not held or a task is started there; throws for a string
// loaded more than once or a load not followed by a call.
const MM_INIT_TRACE = '3_8';
export function mmInit(img) {
  const { base } = imageBase(img);
  const loads = findString(img, MM_INIT_TRACE, { nul: true, after: true }).flatMap((o) => loadsOf(img, base + o));
  if (!loads.length) return null;
  if (loads.length > 1) throw new Error(`mmInit: "${MM_INIT_TRACE}" loaded at ${loads.map((p) => h8(0x50000000 + p)).join(', ')}, want one`);
  const trace = callAt(img, loads[0] + 6);
  if (!trace) throw new Error(`mmInit: the load of "${MM_INIT_TRACE}" at ${h8(0x50000000 + loads[0])} is not followed by a call`);
  const step = callAt(img, loads[0] + 6 + trace.len);
  return step ? 0x50000000 + step.to : null;
}

// The HLS media side of the card on the bodies whose application runs the media control itself (fact 'media',
// src/lab/media.mjs S-MEDIA and S-MDAEND; docs/model-survey.md findings 124 to 129 and 151). D at E122's addresses
// unless tagged, the E144 family's forms at E144's; the others by the same rule (X). On E143, E146, E147 and E148 the
// HLS function component formats the card and src/fw/models.mjs gives their addresses by hand (card_fs.hls); here the
// application has an event manager's process for it (OlyHfwOpeMdaCtrlProcessEvFw, a class those four do not hold), so
// the rule starts there:
// - the process's event handler (E122 0x506a7d08, E144 0x5084a3a1): the one function that compares the event with the
//   file module's progress 0x04020011 (`cmp imm32,d0`, fc c8 11 00 02 04) within MDA_HEAD bytes after its `movm
//   [..],(sp); add -n,sp` and allocates (operator new with the process's source file, `mov FILE,a0`) within MDA_FILE
//   bytes after the compare; it ends at the first `ret` with its movm's registers and frame. new: operator new, the
//   call after that load and the line's `mov imm,d1` (E122 0x5092fa4e)
// - cab: the handler's sends of its requests to the camera base (Cab_CameraBase, an HLS component): `mov
//   0xdeadbeef,d1; call (its trace); mov a3,a0; call POST` (E122 0x506a8002, 0x506a8167; POST 0x5073c573, which gens
//   the event to the camera base's reactive, D), the return addresses of POST's calls so placed (sites) and of its
//   other calls in the handler (other: 0x506a8101's, on the path of another command or an error, 0x506a80a2). The
//   E144 family's handler has a third site, on that other path after its `other` send (E144 0x5084a8d9, after
//   0x5084a864), and its last send is shared with it (0x5084a995), so a format's two sends are still the first and the
//   last. start, the media control's start (E122 0x506a819b, E144 0x5084a9bb; X: d0 the command, 1 at Format, d1 the
//   media), which opens `mov a0,(N,sp); mov a1,(N+4,sp); movbu d0,(N+8,sp)` (N 24, and 28 on E144, E139, E134, E137
//   and E125, X; E144's start takes a second media on the stack, `movhu (104,sp),d0`, D) and allocates the process
//   with its file within MDA_FILE bytes; one such opening on each of the 15 images that hold the class (X)
// - reception: OlyHfwReception's singleton creator, which returns the object in a0. Either it allocates it, `mov
//   (S),a0; cmp 0,a0; bne; mov n,d0; mov FILE,a0` with the class's source file (E122 0x506d0e75; the application's
//   getter 0x5069b01c, E143's 0x50abc5a3, caches what it returns), or the object is static and constructed in place
//   once, `mov (F),d0; cmp 0,d0; bne; inc d0; mov d0,(F); mov OBJ,a0; call CTOR; mov OBJ,a0; ret` (E144 0x50878729,
//   the object 0x6218ae04; also E139, E142 and E140, X), where the class is told by its vtable: one of its first
//   MDA_VT slots loads the class's file within MDA_VT_FILE bytes (E144 slot 5, 0x50878ada, at 0x50878b37). sync_slot:
//   the slot of the vtable (the ctor's `mov a0,a2; mov VT,d0; mov d0,(a2)`, E144 0x5087868c) that calls the receive
//   body with `mov 1,d0` where another slot calls it with `clr d0` (E122 slot 2, 0x506d119e, E143's 0x50af8c96's form;
//   E144 slot 2, 0x50878a66, and slot 1, 0x508787b5)
// - events.mount: the media manager's mount notification (E143's 711, E122's 13596, E144's 712): of the constructors
//   of the form `mov a1,a2; mov d1,d3; mov d0,d2; call; mov VT,d0; mov d0,(a0); mov ID,d0; movhu d0,(4,a0); mov
//   d2,(28,a0); mov d3,(32,a0); mov a2,(36,a0); ret` called within MDA_SEND bytes after an operator new with
//   CapMed_MediaManager.cpp (two on E122, X: 0x506a670d and 0x50771482, id 5627), the one whose sends give it the
//   mount states 2, 4 and 8 (`mov N,a1` just before the call; E144 0x5084a059 from 0x509379c4, 0x50937930 and
//   0x50937841); with that new's size (`mov 40,d0`, E122 0x5076f154): [ctor, size]
// - mount: the HLS mount state's getter and setter by media kind (E122 0x506a7488, 0x506a7597; E143 0x50aca51d,
//   0x50aca6b1; E144 0x508491e1, 0x508493a5): `clr d2; call; cmp 4,d0; beq; cmp 1,d0; beq; cmp K,d0; beq ...; bra; mov
//   (W),d2` and `cmp 4,d0; beq; cmp 1,d0; beq; cmp K,d0; beq ...; bra; mov (a0),d0; mov imm32,d1; mov d0,(W)`, with
//   three kinds or four; one setter, and of the getters of the form (three or more tables, X) the one with the
//   setter's kinds whose first word W the setter writes; kinds [4, 1, 32] (E143's third is 8), and [4, 1, 32, 8] on
//   E144, E139, E134, E137 and E125, whose getter reads kind 8 from kind 1's word (E144 0x61e4336c)
// - slots: the first slot's card switch code, of those the file layer registers with UI_IN, `mov CODE,d0; mov 3,d1;
//   mov FN,a0; call` (E122 0x50562ce6, 0x1506; E143 0x50877e75 and 0x50877e87; E144 0x5066d7e5 and 0x5066d7f7), the
//   ones the SD driver asks UI_IN's level getter for, `mov CODE,d0; call LEVEL; cmp 0,d0` (E122 0x50582a1d ->
//   0x50177e44, E144 0x506a3e96 -> 0x5010f862, the port's place of E143's 0x5014c015), with the media kind 4 (SD, the
//   getter's first); switch_level: that getter, one. The SD driver's asks are the ones within MDA_SD bytes of the
//   storage rule's command layer (X, the 19 images: 0x17db to 0x3214 bytes after it; the bodies register 0x121c,
//   0x101 and 0x2006 with UI_IN the same way and ask for them, or not, at least 0x57616 bytes away, and E139, E125,
//   E130, E133, E129 and E132 register 0x80 with another module and ask other getters for it, E139 0x509c5579). The
//   second slot (0x1518) is not read
// Returns undefined where the image holds no OlyHfwOpeMdaCtrlProcessEvFw (E143, E146, E147, E148, X), no file system
// (storage: fileSystem's fact) or a part is not read; complete on the 15 images that hold the class (X: the E118
// family, E144, E139, E134, E137, E142, E140, E125, E130, E145, E133, E129 and E132); throws for two handlers or a
// handler without its end or its operator new.
// The library numbers the lab adds to the fact (src/lab/storage.mjs storageFacts; D at E122's addresses and at
// E144's, the sessions X on each body that runs the side): the mount states as E143's (unmounted 0,
// unmountPreprocess's; mounted 8, S-CARD's start value; 2 and 8 the states of notifyRecMountEnd and mountProcEnd,
// which the application's handler (E122 0x506a8722, E143's 0x50acaeb5 by the map) turns into 193 and 195 as E143's),
// UI_IN's switch event 0x02020000 | code; the request event's closure at +28 (its base constructor 0x50697afc, E144
// 0x508372d6, stores a1 there), the closure's argument at +12 and function at +16 (its constructor 0x506d164f; its
// vt[0] 0x506d1691 calls fn(arg) when fn is not 0; E144's 0x50878f17 and 0x50878f59, the same instruction for
// instruction), and the media control's command 1, the format (getMediaCtrlCBC's 1 -> 16 in the application,
// 0x506a844c)
const MDA_PROC_FILE = 'OlyHfwOpeMdaCtrlProcessEvFw.cpp', MDA_RECEPTION_FILE = 'OlyHfwReception.cpp', MDA_MANAGER_FILE = 'CapMed_MediaManager.cpp';
const MDA_HEAD = 0x20, MDA_FILE = 0x60, MDA_BODY = 0x1000, MDA_SEND = 0x40, MDA_SLOTS = 4, MDA_SLOT_SPAN = 0x30;
const MDA_VT = 6, MDA_VT_FILE = 0x80, MDA_SD = 0x8000;
const MDA_PROGRESS = [0xfc, 0xc8, 0x11, 0x00, 0x02, 0x04], MDA_TRACE = [0xfc, 0xcd, 0xef, 0xbe, 0xad, 0xde];
const MDA_START = (n) => [0x43, n, 0x47, n + 4, 0xf8, 0x92, n + 8];
const MDA_STATIC = [0xfc, 0xa4, null, null, null, null, 0xa0, 0x00, 0xc9, null, 0x40, 0xfc, 0x81, null, null, null, null, 0xfc, 0xdc];
const MDA_MOUNT_CTOR = [0x96, 0x87, 0x82, 0xcd, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0x60, 0x2c, null, null, 0xf8, 0x70, 0x04,
  0xf8, 0x18, 0x1c, 0xf8, 0x1c, 0x20, 0xf8, 0x38, 0x24, 0xdf];
const MDA_KINDS = [0xa0, 0x04, 0xc8, null, 0xa0, 0x01, 0xc8, null, 0xa0, null, 0xc8], MDA_GET_HEAD = [0x08, 0xcd];
const MDA_GET_WORD = [0xca, null, 0xfc, 0xa6], MDA_SET_WORD = [0xca, null, 0x70, 0xfc, 0xcd, null, null, null, null, 0xfc, 0x81];
export function mediaHls(img, storage = fileSystem(img)) {
  const rule = 'mediaHls', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), A = (o) => (o === null ? null : 0x50000000 + o);
  const fileAt = (name) => {
    const at = findString(img, name, { nul: true });
    if (at.length > 1) throw new Error(`${rule}: "${name}" held ${at.length} times, want one`);
    return at.length ? base + at[0] : null;
  };
  const procFile = fileAt(MDA_PROC_FILE);
  if (procFile === null) return undefined;
  const one = (list) => (list.length === 1 ? list[0] : null);
  const loads = (file) => new Set(file === null ? [] : loadsOf(img, file).filter((p) => img[p + 1] === 0xdc));   // mov FILE,a0
  const procLoads = loads(procFile);
  const loadsIn = (set, from, to) => [...set].filter((p) => p >= from && p < to).sort((x, y) => x - y);
  const next = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // the handler: its compare with the progress event, its entry and its end
  const handlers = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, MDA_PROGRESS) || !loadsIn(procLoads, o, o + MDA_FILE).length) continue;
    let e = -1;
    for (let k = 5; k <= MDA_HEAD && e < 0; k++) if (img[o - k] === 0xcf && bytesAt(img, o - k + 2, [0xf8, 0xfe])) e = o - k;
    if (e >= 0) handlers.push(e);
  }
  if (handlers.length !== 1) throw new Error(`${rule}: ${handlers.length} media control process handlers (${handlers.map(D).join(', ')}), want one`);
  const entry = handlers[0], mask = img[entry + 1], nregs = [...Array(8).keys()].filter((k) => mask & (1 << k)).length;
  const ret = [0xdf, mask, (256 - img[entry + 4]) + 4 * nregs];
  let end = -1;
  for (let p = entry; p < entry + MDA_BODY && end < 0; p++) if (bytesAt(img, p, ret)) end = p;
  if (end < 0) throw new Error(`${rule}: the handler ${D(entry)} has no ret [${mask.toString(16)}],${ret[2]} within 0x${MDA_BODY.toString(16)} bytes`);
  const first = loadsIn(procLoads, entry, end)[0], newCall = callAt(img, next(next(first)));
  if (!newCall) throw new Error(`${rule}: the handler's allocation at ${D(first)} calls no operator new`);
  // its sends to the camera base
  const traced = new Set(), posts = new Set();
  for (let p = entry; p < end; p++) {
    if (!bytesAt(img, p, MDA_TRACE)) continue;
    const c = callAt(img, p + 6), q = c ? p + 6 + c.len : -1, post = q >= 0 && img[q] === 0x9c ? callAt(img, q + 1) : null;
    if (c?.len === 7 && post) { posts.add(post.to); traced.add(q + 1 + post.len); }
  }
  const post = one([...posts]), sites = [], other = [];
  if (post !== null) for (const c of callsWhere(img, (t) => t === post)) if (c.at >= entry && c.at < end) (traced.has(c.at + c.len) ? sites : other).push(0x50000000 + c.at + c.len);
  const starts = [];
  for (let o = img.indexOf(0x43); o >= 0; o = img.indexOf(0x43, o + 1)) if (bytesAt(img, o, MDA_START(img[o + 1])) && loadsIn(procLoads, o, o + MDA_FILE).length) starts.push(o);
  const start = one(starts);
  // the reception's creator and its synchronous slot
  const recLoads = loads(fileAt(MDA_RECEPTION_FILE));
  const syncOf = (ctor) => {
    if (ctor === null || !bytesAt(img, ctor, [0x92, 0xfc, 0xcc, null, null, null, null, 0x62])) return null;
    const vt = u32(img, ctor + 3) - base, bodies = [];
    for (let i = 0; i < MDA_SLOTS; i++) {
      const fn = u32(img, vt + 4 * i) - base;
      for (let p = fn; p < fn + MDA_SLOT_SPAN && !isRet(img, p); p = next(p)) {
        const c = callAt(img, p);
        if (c && img[p - 1] === 0x00) bodies.push({ i, to: c.to, sync: false });
        else if (c && [1, 3, 5].some((k) => bytesAt(img, p - k - 2, [0x80, 0x01]))) bodies.push({ i, to: c.to, sync: true });
      }
    }
    const slot = one(bodies.filter((x) => x.sync && bodies.some((y) => !y.sync && y.to === x.to)))?.i ?? null;
    return slot === null ? null : { slot, vt };
  };
  // a heap singleton (E122): the creator allocates it with the class's file
  let creator = one([...recLoads].map((p) => p - 12).filter((e) => bytesAt(img, e, [0xfc, 0xa0, null, null, null, null, 0xb0, 0x00, 0xc9, null, 0x80, null])));
  let syncSlot = null;
  if (creator !== null) {
    let ctor = null;
    for (let p = next(next(next(creator + 12))), n = 0; n < 8 && ctor === null; n++, p = next(p)) {
      const c = callAt(img, p);
      if (c && c.to !== newCall.to) ctor = c.to;
    }
    syncSlot = syncOf(ctor)?.slot ?? null;
  } else {
    // a static one (E144): the creator constructs it in place once; the class is told by a slot of its vtable that
    // loads its file
    const statics = [];
    for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
      if (!bytesAt(img, o, MDA_STATIC)) continue;
      const c = callAt(img, o + MDA_STATIC.length + 4);
      if (!c || !bytesAt(img, o + MDA_STATIC.length + 4 + c.len, [0xfc, 0xdc, ...img.subarray(o + MDA_STATIC.length, o + MDA_STATIC.length + 4), 0xdf])) continue;
      const sync = syncOf(c.to);
      if (sync === null) continue;
      const fns = [...Array(MDA_VT).keys()].map((i) => u32(img, sync.vt + 4 * i) - base);
      if (fns.some((fn) => loadsIn(recLoads, fn, fn + MDA_VT_FILE).length)) statics.push({ o, slot: sync.slot });
    }
    const st = one(statics);
    if (st !== null) { creator = st.o; syncSlot = st.slot; }
  }
  // the mount notification: of the constructors of its form called after an allocation with the media manager's file,
  // the one its sends give the mount states 2, 4 and 8 (`mov N,a1` within the five bytes before a call, E122
  // 0x5076f37b, 0x5076f426, 0x5076f48e); with that allocation's size
  const ctors = new Map();
  for (const p of loads(fileAt(MDA_MANAGER_FILE))) {
    const size = img[p - 2] === 0x80 ? img[p - 1] : null, at = next(next(p)), nw = callAt(img, at);
    if (size === null || nw?.to !== newCall.to) continue;
    for (let q = next(at); q < p + MDA_SEND; q = next(q)) {
      const c = callAt(img, q);
      if (c && bytesAt(img, c.to, MDA_MOUNT_CTOR)) { ctors.set(c.to, size); break; }
    }
  }
  const states = (to) => new Set(callsWhere(img, (t) => t === to).flatMap((c) => [0, 1, 2, 3].filter((k) => img[c.at - k - 2] === 0x95).map((k) => img[c.at - k - 1])));
  const mount = one([...ctors].filter(([to]) => [2, 4, 8].every((n) => states(to).has(n))));
  // the mount state's getter and setter, by their compares of the media kinds, three or four (several getters of the
  // form read as many tables, X: the one with the setter's kinds whose SD word, `mov (W),d2` after the compares, the
  // setter's `mov d0,(W)` writes)
  const gets = [], sets = [];
  for (let o = img.indexOf(0xa0); o >= 0; o = img.indexOf(0xa0, o + 1)) {
    if (!bytesAt(img, o, MDA_KINDS)) continue;
    const kinds = [];
    let p = o;
    for (; img[p] === 0xa0 && img[p + 2] === 0xc8; p += 4) kinds.push(img[p + 1]);
    if (bytesAt(img, p, MDA_SET_WORD)) sets.push({ o, kinds, word: u32(img, p + MDA_SET_WORD.length) });
    if (o >= 6 && bytesAt(img, o - 6, MDA_GET_HEAD) && bytesAt(img, p, MDA_GET_WORD)) gets.push({ o: o - 6, kinds, word: u32(img, p + MDA_GET_WORD.length) });
  }
  const set = one(sets);
  const get = set === null ? null : one(gets.filter((g) => g.word === set.word && g.kinds.join() === set.kinds.join()));
  // the card slots' switch codes: those the file layer registers with UI_IN and the SD driver, the code within MDA_SD
  // bytes of the storage rule's command layer, asks UI_IN's level getter for (the bodies' other switches registered
  // the same way are asked from elsewhere, X)
  const sd = storage ? storage.command - 0x50000000 : null, asks = new Map();
  for (let o = img.indexOf(0x2c); o >= 0 && sd !== null; o = img.indexOf(0x2c, o + 1)) {
    const c = callAt(img, o + 3), code = img[o + 1] | img[o + 2] << 8;
    if (c && Math.abs(o - sd) < MDA_SD && bytesAt(img, o + 3 + c.len, [0xa0, 0x00])) asks.set(code, [...(asks.get(code) ?? []), c.to]);
  }
  const codes = [];
  for (let o = img.indexOf(0x2c); o >= 0; o = img.indexOf(0x2c, o + 1)) {
    const code = img[o + 1] | img[o + 2] << 8;
    if (bytesAt(img, o + 3, [0x85, 0x03, 0xfc, 0xdc]) && callAt(img, o + 11) && asks.has(code) && !codes.includes(code)) codes.push(code);
  }
  const level = one([...new Set(codes.flatMap((code) => asks.get(code)))]);
  if ([creator, syncSlot, mount, get, level, post, start].includes(null)) return undefined;
  return {
    reception: A(creator), sync_slot: syncSlot, new: 0x50000000 + newCall.to, events: { mount: [0x50000000 + mount[0], mount[1]] },
    mount: { get: A(get.o), set: A(set.o), kinds: set.kinds },
    slots: [{ kind: 4, switch: codes[0] }], switch_level: A(level),
    cab: { start: A(start), post: A(post), sites, other },
  };
}

// REC's whole-file recorder (fact 'recorder', src/lab/storage.mjs S-RECFILE): the function that records a file from a
// buffer as REC_FILE's modules record one (E143 0x519f9dd7, D). It takes its requests' blocks, `mov 64,d0; call ALLOC;
// mov a0,(..,sp); mov 100,d0; call ALLOC; mov a0,(..,sp); mov 116,d0; call ALLOC` (the DCF numbering block, the
// directory entry's and the chain write's), then calls in turn the recorder's lock (E143 0x5054a850), the camera's
// clock read into its time record (0x5012b7cd: the sub-CPU's RTC through 0x5005a59e; X, the record {u16 year, month,
// day, hour, minute, second, pad, u16 status at +8} of the lab's clock, 2022-01-01 00:00:00 status 10501 while it is
// not set), the new file's fnode (0x5054a894: FILECLBK's code 0x32), the cluster reservation (0x5054a9e3), the chain
// write (0x5054aa51: 0x54), the directory entry (0x5054acea: 0x66), the fnode's registration (0x5054ae50: 0x33), on an
// error the fnode's cancel (0x5054af1d: 0x36) instead, and the unlock (0x5054a860). The open's, the entry's and the
// registration's builders each send their code by `mov CODE,d1; call` (85 CODE, then the call, on E144 and E148
// after an `exth d0`, 18) once within REC_BUILD bytes (E143 0x5054a947, 0x5054ae40, 0x5054aebc; E144's registration
// 0x50400745). One such recorder on E143, E146, E147, E144 and E148, none on the other 14
// images (X, a byte scan of this form alone: eleven of them hold the recorder with a block of 96 bytes where this has
// 100, the E118 family has neither; docs/model-survey.md finding 122), whose recording modules build the same requests
// in their own functions (not read). Returns {time: the clock read's entry}, the one the lab calls for a picture's time
// stamp, or null where no recorder is found; throws for two, or for one whose builders do not send STORAGE_LIB's codes.
// The DCF database's picture counts (fact 'dcf.counts', src/lab/camapp.mjs S-CARD): a table of 52 bytes a slot, +0
// the total and +4 + 4 * type the count of each type 1..8 (+40 type 255, +44 type 9, +48 type 33), which the
// database's count update adds to (E143 0x50874b48, from the registration 0x50879bc7) and the media API's image count
// (0x503feea4) reads through its getter, `mov d1,d2; extbu d2; cmp 255,d2; bne; exthu d0; udfu01 52,d0; add
// T,d0; mov d0,a0; mov (40,a0),d0` (E143 0x502d1799, T 0xa33aa5b4, D). One such getter on each of the 18 expanded
// images (X, a byte scan). Returns T; throws for none or two.
const DCF_COUNT_GET = [0x86, 0x16, 0xfa, 0xca, 0xff, 0x00, 0xc9, null, 0x1c, 0xf9, 0x14, 0x34, 0xfc, 0xc0, null, null, null, null, 0xf1, 0xe0,
  0xf8, 0x00, 0x28];
export function dcfCounts(img) {
  const at = oneAt(img, DCF_COUNT_GET, 'dcfCounts', 'count getters');
  if (at === null) throw new Error('dcfCounts: no DCF count getter');
  return u32(img, at + 14);
}
// The picture file API's erase calls (fact 'erase', src/lab/camapp.mjs H-OBJDEL; docs/model-survey.md findings 137
// and 140). D on E143, api_picfile.c, whose functions each open by loading their own API id for the trace's enter
// call (`mov ID,d0; call`), the id its other trace calls carry in a0:
// - object_delete (id 0x7000f, 0x503fd974: d0 drive, d1 the picture's index, a0 the part) builds the DCF edit's
//   request: for a part 1, 2 or 3 the option 4, 2 or 1 and FILECLBK's code 40 (0x28, DCFED_OBJ_DEL_PART), else the
//   option 0 and the code 33 (0x21, DCFED_OBJ_DEL: `mov 33,d0; mov d0,(M,sp)`, 0x503fda48), then the fnode of the
//   index (0x50874bc9) to the block's +4 and the API's sender (0x503eb960, target 17: FILECLBK's queue, the reply to
//   the API's queue);
// - attribute (id 0x70012, 0x503fdcb1: d0 drive, d1 the index) answers the fnode's byte +89 (`movbu (89,aN),dM`,
//   0x503fdd28), whose bit 0 the DCF edit's lock sets and its unlock clears (0x50872e87, 0x50872ea8) and whose
//   object delete erases nothing where it is set (0x508728bc);
// - erase_all (id 0x70010, 0x503fdaf6: d0 the media; 2 or more returns 0) builds the DCF edit's ALL_DELETE request:
//   +2 the media, +12 0, FILECLBK's code 37 (0x25: `mov 37,d0; mov d0,(40,sp)`, 0x503fdba2), and posts it through
//   the API's sender with the API's reply queue (0x503fdbdc), returning the token (src/lab/media.mjs S-MDACTRL's
//   erase all; docs/hle-gaps/4.8.md 4.8.15). An image without it gives erase_all null;
// - unlock_all (id 0x70025, 0x503ff28b: d0 the media, d1 1 to lock, else unlock; a media 2 or more, or 0x8010,
//   returns 0) builds the DCF edit's request for every picture: +2 the media, +12 the option 0x40000 (the edit's
//   walk of all objects, 0x50872dfc: option bits 0x60000), FILECLBK's code 35 (0x23, OBJ_LOCK) for d1 1, else 36
//   (0x24, OBJ_UNLOCK: `mov 36,d0`, 0x503ff365), posted as the erase all's (src/lab/media.mjs S-MDACTRL's unlock
//   all, the media control's command 5). An image without it gives unlock_all null;
// - rating_erase (id 0x7004e, 0x5040263e: d0 the media) builds the erase all's ALL_DELETE request with +12 the option
//   0x10 (`or 16,d0`, 0x504026ad) and +20 1, FILECLBK's code 37 (`mov 37,d0`, 0x504026e6), posted as the erase
//   all's: with the option bit 0x10 the edit's walk keeps every picture whose Exif Rating (tag 0x4746) is +20 or
//   more (0x508734aa, 0x50873fbc; S-MDACTRL's rating-exclusive erase all, command 6). An image without it gives
//   rating_erase null.
// The entry of each is the greatest call target within API_ENTRY bytes before its id's load that starts a function. One
// load of each id in d0 on 17 images, none on E118 and E120 (X, a byte scan; E144's and E130's functions read as E143's, D: E144
// 0x502dfa9f.., E130 0x502d7450..).
// Those two builds trace with the function's name instead of the id (`mov 1,d0; mov NAME,a0; call`, D: E118
// 0x502babe1, "api_picfile_Erase_Object"), which the other images but E122 do not hold (X); E122 loads both, in the
// same functions. So where an image loads neither of the first two ids, each function is the one that loads its name:
// - api_picfile_Erase_Object (E118 0x502babdd, E120 0x502af026) is the object delete, E143's instruction for
//   instruction but for the traces: parts 1, 2, 3 to the options 4, 2, 1 and code 40, else 0 and 33 (0x502bac3a);
// - api_picfile_Get_AttrObject (0x502bad05, 0x502af15c) reads the byte +89 (0x502bad2b, 0x502af182; E120's clears
//   bit 0 on a medium whose state, its 0x502abde6, is 2);
// - api_picfile_EraseAll_Object (0x502bac7c, 0x502af0cc) sends 37 (0x502bacc5, 0x502af115);
// - api_picfile_LockAll_Object (0x502bb4f6, 0x502af9f1) sends 35 for d1 1, else 36, with the option 0x40000, in d1
//   (`mov 35,d1; bra; mov 36,d1`, 0x502bb55d, 0x502afa58), after a `mov 36,d1` that is its block's length.
// The rating's erase has no name there and is null.
// Returns {object_delete, attribute, erase_all, unlock_all, rating_erase}, or null where neither the first two ids nor
// their names are loaded; throws for an id or a name loaded twice, a load with no call target before it, or a function
// without its code or its read within API_BODY bytes of whole instructions.
const API_OBJECT_DELETE = 0x7000F, API_ATTRIBUTE = 0x70012, API_ERASE_ALL = 0x70010, API_UNLOCK_ALL = 0x70025, API_RATING_ERASE = 0x7004E,
  API_LOCK = 0x70013, API_SHARE_SET = 0x70036, API_SHARE_GET = 0x70038, API_ENTRY = 0x20, API_BODY = 0x200;
const API_NAMES = new Map([[API_OBJECT_DELETE, 'Erase_Object'], [API_ATTRIBUTE, 'Get_AttrObject'], [API_ERASE_ALL, 'EraseAll_Object'], [API_UNLOCK_ALL, 'LockAll_Object'],
  [API_LOCK, 'Lock_Object'], [API_SHARE_SET, 'ChangeSelect_ShareObject'], [API_SHARE_GET, 'Get_ShareObject']]);
const DCFED_OBJ_DEL = 0x21, DCFED_OBJ_UNLOCK = 0x24, DCFED_ALL_DELETE = 0x25, FNODE_ATTR = 89, FNODE_FLAGS = 86;
const LOCK_OR_UNLOCK = [0x85, DCFED_OBJ_UNLOCK - 1, 0xca, 0x04, 0x85, DCFED_OBJ_UNLOCK];   // mov 35,d1; bra; mov 36,d1
// The functions of the picture file API by their ids (pictureErase's comment): {named: whether the build traces with
// the names, fn(id, what, has): the function's address, null where its id or name is not loaded; has(q): the code it
// must hold, at offset q}
function pictureApi(img, rule) {
  const D = (o) => h8(0x50000000 + o);
  const idLoad = (id) => oneAt(img, [0xfc, 0xcc, ...le32(id)], rule, `loads of the API id 0x${id.toString(16)} in d0`);
  const nameLoad = (id) => {
    if (!API_NAMES.has(id)) return null;
    const { base } = imageBase(img), name = `api_picfile_${API_NAMES.get(id)}`;
    let at = findString(img, name, { nul: true, after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0));
    // (the share state's change of one picture and that of a selection trace with one name: the first is the picture's)
    if (id === API_SHARE_SET && at.length === 2) at = [Math.min(...at)];
    if (at.length > 1) throw new Error(`${rule}: ${at.length} loads of ${name} (${at.map(D).join(', ')}), want one`);
    return at.length ? at[0] : null;
  };
  const named = idLoad(API_OBJECT_DELETE) === null && idLoad(API_ATTRIBUTE) === null, loadOf = named ? nameLoad : idLoad;
  // a function's entry: right after another's return, or after its own `movm [..],(sp); add -n,sp` (callScan reads calls
  // at every byte, so a target can lie inside an instruction: E122's 0x502d735c, X)
  const starts = (o) => isRet(img, o - 3) || (img[o - 5] === 0xcf && img[o - 3] === 0xf8 && img[o - 2] === 0xfe);
  const fn = (id, what, has) => {
    const load = loadOf(id);
    if (load === null) return null;
    const { to } = callScan(img);
    let entry = -1;
    for (let i = 0; i < to.length; i++) if (to[i] <= load && to[i] > load - API_ENTRY && to[i] > entry && starts(to[i])) entry = to[i];
    if (entry < 0) throw new Error(`${rule}: no function's call target within 0x${API_ENTRY.toString(16)} bytes before the ${named ? 'name' : 'id'}'s load at ${D(load)}`);
    for (let q = entry; q < entry + API_BODY; q += insnLength(img[q], img[q + 1])) if (has(q)) return 0x50000000 + entry;
    throw new Error(`${rule}: the function at ${D(entry)} (API ${named ? API_NAMES.get(id) : `id 0x${id.toString(16)}`}) has no ${what} within 0x${API_BODY.toString(16)} bytes`);
  };
  return { named, fn };
}
export function pictureErase(img) {
  const { named, fn } = pictureApi(img, 'pictureErase');
  const del = fn(API_OBJECT_DELETE, "`mov 33,d0` (the DCF edit's object delete)", (q) => img[q] === 0x80 && img[q + 1] === DCFED_OBJ_DEL);
  const attr = fn(API_ATTRIBUTE, "`movbu (89,aN),dM` (the fnode's attribute)", (q) => img[q] === 0xf8 && (img[q + 1] & 0xf0) === 0x40 && img[q + 2] === FNODE_ATTR);
  const all = fn(API_ERASE_ALL, "`mov 37,d0` (the DCF edit's ALL_DELETE)", (q) => img[q] === 0x80 && img[q + 1] === DCFED_ALL_DELETE);
  const unlock = fn(API_UNLOCK_ALL, "`mov 36,d0` (the DCF edit's OBJ_UNLOCK)", (q) => (img[q] === 0x80 && img[q + 1] === DCFED_OBJ_UNLOCK) || (named && bytesAt(img, q, LOCK_OR_UNLOCK)));
  const rating = fn(API_RATING_ERASE, "`mov 37,d0` (the DCF edit's ALL_DELETE)", (q) => img[q] === 0x80 && img[q + 1] === DCFED_ALL_DELETE);
  return del === null || attr === null ? null : { object_delete: del, attribute: attr, erase_all: all, unlock_all: unlock, rating_erase: rating };
}
// The picture file API's calls behind the wizard's Protect and Share Order (fact 'picture_edit', src/lab/camapp.mjs
// H-PLAYEDIT), each by its id or its name as the erase calls above:
// - lock (id 0x70013, E143 0x503fdd97: d0 drive, d1 the picture's index, a0 1 to lock, else unlock) builds the DCF
//   edit's request for the index's fnode: +2 the drive, +4 the fnode, +12 the option 0x10000, FILECLBK's code 35 (0x23,
//   OBJ_LOCK) for a0 1, else 36 (0x24, OBJ_UNLOCK: `mov 36,d0`, 0x503fded7), posted with the API's reply queue; it
//   returns the token. D, X: E143's own Protect under control camapp 3 calls it (0x50c34c6d);
// - share_set (id 0x70036, E143 0x50400a78: d0 drive, d1 the index, a0 the state) changes the share state of one
//   picture. Two generations: E143, E146, E147, E144, E148 and E139 have a state for each image size, 0 none, 0x201,
//   0x301 and 0x101 (`cmp 0,d3; beq; cmp 513,d3`, 0x50400ada), the others 0 and 1 (E122 0x502d95aa, E130; D). It
//   answers 0, or 1 where it changed nothing (0x50400ad2, 0x50400b23);
// - share_get (id 0x70038, E143 0x50400cb4: d0 drive, d1 the index) answers the state from the fnode's flags (+86:
//   `mov 86,a3`, 0x50400d0c; the older form's bit 0x100, E130 0x502db20f).
// share_size: the setting whose value picks the state a mark sets, on the bodies with the sizes: 0 0x201, 1 0x301, 2
// 0x101 (the component's own choice, E143 0x50c3bfdb..: `mov ID,d0; call; cmp 1,d3; beq; cmp 2,d3; beq; cmp 0,d3; beq;
// bra; exthu d0; mov 513,d1; cmp 0,d0; beq; mov 769,d1; cmp 1,d0; beq; mov 257,d1; cmp 2,d0`; X: one on each of the six
// images, none on the other 13, a byte scan), else null.
// On E118 and E120 the selection's share function traces with the same name as the single picture's (E118 0x502bbfa6
// and 0x502bc038, D): the first is the picture's.
// Returns {lock, share_set, share_get, share_size}; throws where a call is not read, or where the two signs of the
// sizes disagree.
const SHARE_STATES = [0x201, 0x301, 0x101];
const SHARE_CHOICE = [0x2c, null, null, 0xdd, null, null, null, null, null, null, 0xaf, 0x01, 0xc8, null, 0xaf, 0x02, 0xc8, null, 0xaf, 0x00, 0xc8, null, 0xca, null, 0x1c,
  0x2d, 0x01, 0x02, 0xa0, 0x00, 0xc8, null, 0x2d, 0x01, 0x03, 0xa0, 0x01, 0xc8, null, 0x2d, 0x01, 0x01, 0xa0, 0x02, 0xc8];
export function pictureEdit(img) {
  const rule = 'pictureEdit', { fn } = pictureApi(img, rule), same = (b) => (b >> 2 & 3) === (b & 3);   // same: `op imm,Rn`'s byte
  let sized = false;
  const lock = fn(API_LOCK, "`mov 36,dN` (the DCF edit's OBJ_UNLOCK)", (q) => (img[q] & 0xf0) === 0x80 && same(img[q]) && img[q + 1] === DCFED_OBJ_UNLOCK);
  const share_set = fn(API_SHARE_SET, 'test of the states', (q) => {
    if ((img[q] & 0xf0) !== 0xa0 || !same(img[q]) || img[q + 1] !== 0 || img[q + 2] !== 0xc8) return false;           // cmp 0,dN; beq
    sized = img[q + 4] === 0xfa && (img[q + 5] & 0xfc) === 0xc8 && (img[q + 6] | img[q + 7] << 8) === SHARE_STATES[0];   // cmp 513,dN
    return sized || ((img[q + 4] & 0xf0) === 0xa0 && !same(img[q + 4])) || (same(img[q + 4]) && img[q + 5] === 1);       // cmp 1
  });
  const share_get = fn(API_SHARE_GET, "read of the fnode's flags (+86)", (q) => (img[q] === 0xf8 && (img[q + 1] & 0xf0) === 0x60 && img[q + 2] === FNODE_FLAGS)
    || ((img[q] & 0xf0) === 0x90 && same(img[q]) && img[q + 1] === FNODE_FLAGS));
  if (lock === null || share_set === null || share_get === null) throw new Error(`${rule}: no call of the API's ${lock === null ? 'lock' : 'share state'}`);
  const at = oneAt(img, SHARE_CHOICE, rule, 'choices of the share state by the size');
  if ((at !== null) !== sized) throw new Error(`${rule}: the API's share state ${sized ? 'has' : 'has no'} sizes and the component ${at === null ? 'chooses none' : 'chooses one'}`);
  return { lock, share_set, share_get, share_size: at === null ? null : img[at + 1] | img[at + 2] << 8 };
}
// The HLS media layer's status word of the SD card in the first slot (fact 'media_status', and through bin/port.mjs
// the place of E143's MEDIA_STATUS_E143; src/lab/camapp.mjs S-CARD's CARD_STATUS; docs/model-survey.md finding 138).
// D on E143: the status setter (0x50aca703, which the HLS media manager calls with OK after a mount, 0x50bb8183) opens
// `mov d0,d2; cmp 4,d2; beq; cmp 8,d0; beq; cmp 1,d0; beq` and stores d1 to the word of the medium d0: 4 the SD card
// (0x60360bec, the medium the mount state's setter also takes first, mediaHls), 8 the second slot's, 1 the internal
// one's. The E144 family's and the E118 family's setters have a fourth case, 32, and their four words lie 8 bytes
// apart (D on E130 0x506ff7fd: 4 0x62399b14, 8 0x62399b0c, 1 0x62399b04, 32 0x62399afc; E122 0x506a75e9); the map
// placed E143's word 8 bytes low, on the second slot's, on E137, E142, E140, E130, E145, E133, E129, E132, E122, E118
// and E120 (X: src/fw/ports.mjs before this rule). One such opening on each of the 19 expanded images, its medium-4
// branch to `mov d1,(abs32)` (X, a byte scan). Returns that word; throws unless one opening, or where its branch is not
// that store.
const MEDIA_STATUS_SET = [0x82, 0xaa, 0x04, 0xc8, null, 0xa0, 0x08, 0xc8, null, 0xa0, 0x01, 0xc8];
export function mediaStatus(img) {
  const at = oneAt(img, MEDIA_STATUS_SET, 'mediaStatus', 'media status setters');
  if (at === null) throw new Error('mediaStatus: no media status setter');
  const sd = at + 3 + (img[at + 4] << 24 >> 24);
  if (img[sd] !== 0xfc || img[sd + 1] !== 0x85) throw new Error(`mediaStatus: the setter ${h8(0x50000000 + at)}'s medium 4 branches to ${h8(0x50000000 + sd)}, not a \`mov d1,(abs32)\``);
  return u32(img, sd + 2);
}
// The HLS media layer's mount state word of the SD card in the first slot (fact 'mount_state', and through bin/port.mjs
// the place of E143's MOUNT_STATE_E143; src/lab/camapp.mjs S-CARD's first CARD_STATE word; docs/model-survey.md finding
// 155). D on E143: the mount state's setter (0x50aca6b1, mediaHls's `mount.set` form) compares the medium with 4, 1
// and 8 and branches each to its store, `mov (a0),d0; mov imm32,d1; mov d0,(W)`; medium 4's (the SD card) is the code
// right after the compares' `bra` (0x50aca6bf, W 0x60360bfc at 0x50aca6c6; E122 0x506a75ac, W 0x616022d8). One such
// setter on each of the 19 expanded images, with [4, 1, 8], [4, 1, 32] or [4, 1, 32, 8], medium 4 first and its
// branch to the code after the `bra` (X, a byte scan).
// The map had placed E143's word on E122's 0x601f1e06 and E118's 0x601dd7ca, data bytes it had paired as code, where
// the votes for E122's 0x616022d8 and 0x616022e4 (medium 1's) tied at 4 each (X: bin/port.mjs at master 4e08ef9; the
// earlier ports had 0x616022d8 and 0x615e04a4, the setter's). Returns W; throws unless one setter, or where medium 4
// is not its first medium or does not branch to the code after the compares.
export function mountState(img) {
  const found = [];
  for (let o = img.indexOf(0xa0); o >= 0; o = img.indexOf(0xa0, o + 1)) {
    if (!bytesAt(img, o, MDA_KINDS)) continue;
    const kinds = [];
    let p = o;
    for (; img[p] === 0xa0 && img[p + 2] === 0xc8; p += 4) kinds.push({ kind: img[p + 1], to: p + 2 + (img[p + 3] << 24 >> 24) });
    if (bytesAt(img, p, MDA_SET_WORD)) found.push({ o, p, kinds });
  }
  if (found.length !== 1) throw new Error(`mountState: ${found.length} mount state setters (${found.map((f) => h8(0x50000000 + f.o)).join(', ')}), want one`);
  const [{ o, p, kinds }] = found;
  if (kinds[0].kind !== 4 || kinds[0].to !== p + 2) {
    throw new Error(`mountState: the setter ${h8(0x50000000 + o)}'s first medium ${kinds[0].kind} branches to ${h8(0x50000000 + kinds[0].to)}, not medium 4 to the store after its \`bra\` (${h8(0x50000000 + p + 2)})`);
  }
  return u32(img, p + MDA_SET_WORD.length);
}
// USB Storage (src/lab/usbstore.mjs; docs/hle-gaps/4.10.md 4.10.10), read when a session asks for it: in no port entry.
// In disassembly notation:
// - start, end: the USB driver API's start (d0 the link type, 0 storage) and end, the functions loading the API
//   numbers 0x150014 and 0x150015 for the API log (E148 0x502c4265 and 0x502c443a)
// - post, media: the event poster and the first LUN's media id, from the START STOP UNIT handlers' load case, `mov
//   0x40d00b1,d0; mov 0,a0; call post`, each with its media table, `mov table,a0; add d0,d0; movhu (d0,a0),d1`, just
//   before (E148 one handler, post 0x50025611, table 0x60f5b7f8; E143 and E146 two handlers, which must agree)
// - wake_keys: the question whether a code of the list a0 is at its active level, which api_system's power-off
//   sequence asks last before it tests the answer for 0x1229, `call wake_keys; mov d0,a2; cmp 0,a2; beq; cmp
//   0x1229,a2` (E148 0x501106f5; E143 0x5014c7ee)
// Throws where a pattern is missing or its hits disagree. D on E143, E144, E146 and E148 (a byte scan)
const USB_API_START = 0x150014, USB_API_END = 0x150015, USB_EVENT_LOAD = 0x040d00b1, USB_ENTRY_SPAN = 0x20;
export function usbStorageSites(img) {
  const rule = 'usbStorageSites', { base } = imageBase(img);
  const hits = (pat) => {
    const at = [];
    for (let o = img.indexOf(pat[0]); o >= 0 && o + pat.length <= img.length; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) at.push(o);
    return at;
  };
  const api = (id) => {
    const at = oneAt(img, [0xfc, 0xcc, ...le32(id)], rule, `loads of the API number ${h8(id)}`), e = at === null ? undefined : entryOf(img, at, USB_ENTRY_SPAN);
    if (e === undefined) throw new Error(`${rule}: no called function loads the API number ${h8(id)} near its start`);
    return 0x50000000 + e;
  };
  const loads = hits([0xfc, 0xcc, ...le32(USB_EVENT_LOAD), 0x90, 0x00]).map((o) => {
    const call = callAt(img, o + 8), table = o - 9;
    if (!call || !bytesAt(img, table, [0xfc, 0xdc, null, null, null, null, 0xe0, 0xf4, 0x90])) return null;
    const t = (u32(img, table + 2) - base) >>> 0;
    return { post: 0x50000000 + call.to, media: img[t] | img[t + 1] << 8 };
  }).filter((x) => x);
  if (!loads.length) throw new Error(`${rule}: no START STOP UNIT handler posts ${h8(USB_EVENT_LOAD)}`);
  if (loads.some((x) => x.post !== loads[0].post || x.media !== loads[0].media)) throw new Error(`${rule}: the START STOP UNIT handlers disagree: ${JSON.stringify(loads)}`);
  const asks = new Set(hits([0xf1, 0xe2, 0xba, 0x00, 0xc8, null, 0xfa, 0xda, 0x29, 0x12]).map((o) => [callAt(img, o - 7), callAt(img, o - 5)].find((c, k) => c?.len === 7 - 2 * k)?.to));
  if (asks.size !== 1 || asks.has(undefined)) throw new Error(`${rule}: ${asks.size} questions before a test for 0x1229, want one`);
  return { start: api(USB_API_START), end: api(USB_API_END), ...loads[0], wake_keys: 0x50000000 + [...asks][0] };
}
