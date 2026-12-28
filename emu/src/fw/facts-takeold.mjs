// TAKE's own fills of a still's shot on the E118 family (E118, E120, E122), as H-TAKEFILLS runs them after S-EXIFPRM
// (src/lab/rec.mjs take_fills_old; docs/model-survey.md finding 211). Asked by the lab at the first picture, so no
// table of bin/port.mjs holds them. The addresses in the comments are E122's, D unless tagged; X: every form below read
// once on each of the three images, and on no other of the 19.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, le32 } from './facts-scan.mjs';

const D = (o) => h8(0x50000000 + o), any = (n) => Array(n).fill(null);
export function allAt(img, pat, from = 0, to = img.length) {
  const at = [], k = pat.findIndex((x) => x !== null);
  for (let o = img.indexOf(pat[k], from + k); o >= 0 && o - k + pat.length <= to; o = img.indexOf(pat[k], o + 1)) if (bytesAt(img, o - k, pat)) at.push(o - k);
  return at;
}
// a call as these images make them: `call d32` (7 bytes) or `call d16` (5)
export const call = (img, o) => (img[o] === 0xdd || img[o] === 0xcd ? callAt(img, o) : null);
const STATE_BYTES = 20, STATES_MAX = 64, STATE_SPAN = 0x340;
// the entry of TAKE's state `name`: the row {number, name, entry, ..} of 20 bytes whose table counts up from 0
export function stateEntry(img, base, name, rule) {
  const text = [0, ...[...name].map((c) => c.charCodeAt(0)), 0], rows = [];
  for (const s of allAt(img, text)) for (const w of allAt(img, le32((base + s + 1) >>> 0))) {
    const row = w - 4, n = row >= 0 ? u32(img, row) : STATES_MAX;
    if (n < STATES_MAX && row - STATE_BYTES * n >= 0 && [...Array(n).keys()].every((k) => u32(img, row - STATE_BYTES * (n - k)) === k)) rows.push(row);
  }
  if (rows.length !== 1) throw new Error(`${rule}: ${rows.length} rows of TAKE's state table are named ${name}, want one`);
  return u32(img, rows[0] + 8) - base;
}

// takeFillsOld(img, {base, copy}): base the image's run-time address, copy rec_file's template copy (exif.copy). The
// single still's states Standby, StlRdy2 and StlTake, the last two by their names in the state table (STATE_SPAN: how
// far a state's code is looked through):
// - context, packet, build: Standby's last function takes a packet into the still states: `movm [d2,d3,a2,a3],(sp);
//   add -8,sp; mov a0,a2` (0x50229674), in it `mov CTX,a3`, then `mov a0,a1; mov a1,(PK); [mov CTX,a3;] mov a3,a0;
//   call BUILD` (0x50229686: CTX 0x61868d18, PK 0x61868d10, BUILD 0x5022f24b, the context's modes from the settings
//   store; kind {at, value}: it returns at once unless the packet's +52 is 11, or 18 on E122). What it calls next (the
//   strobe's plan, 0x50230be5; E120 has it in the function itself, 0x5020df0d) can write a setting and gives the
//   record nothing (X, E122: the same record without it), so it is left out
// - ring {get, fill, flags, setting, free}: StlRdy2's `call GET; mov (PK),a1` and its `mov (60,a1),a0; [mov FLAGS,d0;]
//   call FILL` (0x502299c8, 0x502299f6: 0x5023200b, 0x50237625, 256): a slot of the exposure ring, kept at the packet's
//   +60. setting: the one E122 hands the fill in d1, `mov ID,d0; mov a0,(60,a1)` (52794); null on the other two. free:
//   `clr d0; movbu d0,(n,a0); movbu (n + 1,a0),d0; movbu d0,(INDEX); retf`, INDEX the byte GET reads first (0x50232074)
// - strobe: StlRdy2's `mov a2,a0; mov (PK),a1; [clr d0;] call REQUEST` (0x50229a94: 0x5022fb68), the exposure's request
//   to the strobe sequence, the only call of that form in it
// - record, lookup {fn, table, entry, ids, flag, at}: StlRdy2's shot-record fill, the one function that opens `call
//   LOOKUP; mov a0,d2; call COPY` (0x502324ec), COPY the template's; LOOKUP gives the record of a shot's id from TAKE's
//   table (0x50228c02: table 0x618689b8, 20 bytes a shot, ids 1..40, bit 4 of the entry's first halfword, the record
//   at +12)
// - take {capture, key, after}: StlTake's `mov a2,a0; mov (PK),a1; clr d0; call CAPTURE` (0x5022a58c: 0x5023322c) and
//   its two `mov (PK),a0; mov (a0),d0; mov a2,a0; call` (0x5022a6a5, 0x5022a6e6): the shot's key 0x50231d76 and the
//   fill after it 0x50232db3
// - pic [fn, fn, fn]: the shot's last three fills, called in a row with the same registers (the second with `clr d0`
//   on E122) wherever the third is: 0x50233645, 0x50233aae, 0x50233f96 at 0x50231888 and five more places. The third
//   opens `mov (a1),d0; call LOOKUP; [mov a0,a2;] call SET`, SET the EXIF set, the function right after COPY
// - fired: the first of the three can ask the strobe module whether the flash fired, and the module answers and logs
//   0x2400013e unless its exposure ran for the shot (E118 0x50295d5b, `movbu (FLAG),d1`; the exposure 0x50295d03, which
//   STB_SEQ calls, sets it): FLAG (E118 0x61869414, E120 0x61868a9c, E122 0x6188f260; X: a shot logs it on E118 and
//   E120 and not on E122)
// - precon: IMG_PRECON's module init (preconInit)
// - points: the AF module's init of its two tables of focus points (pointsInit)
// {skip} on a body without the family's record fill; throws where another form is missing or found twice.
const LOOKUP_FORM = [0xa0, 0x01, 0xc4, null, 0xa0, null, 0xc6, null, 0x81, 0xf9, 0x15, null, 0xf1, 0xe4, 0xfc, 0xd0, ...any(4),
  0xf0, 0x64, 0xf8, 0xed, null, 0xc9];
const LOOKUP_END = [0xf8, 0x20, null, 0xdf, 0x00, null], TAIL_HEAD = [0xcf, null, 0xf8, 0xfe, null, 0x92], TAIL_SPAN = 0x30;
const COPY_SPAN = 0x20, KIND_SPAN = 0x20, ASK_SPAN = 0x24, RING_SPAN = 0x30, STROBE_LOG = 0x2400013e, PACKET_SLOT = 60;
const THIRD_HEAD = [0x71, 0xdd, ...any(4), 0x00, 0x14];
export function takeFillsOld(img, { base, copy }) {
  const rule = 'takeFillsOld', fn = (o) => 0x50000000 + o;
  const one = (found, what) => {
    if (found.length !== 1) throw new Error(`${rule}: ${found.length} ${what}${found.length ? ` (${found.map(D).join(', ')})` : ''}, want one`);
    return found[0];
  };
  const to = (o, what) => { const c = call(img, o); if (c === null) throw new Error(`${rule}: no call at ${D(o)}, ${what}`); return c.to; };
  // the record's fill, the lookup and the EXIF set, about the template's copy
  const cp = copy - 0x50000000, REC = [0xdd, ...any(4), 0x00, 0x14, 0xf1, 0xd2, 0xdd];
  const fills = allAt(img, REC).filter((o) => call(img, o + REC.length - 1)?.to === cp);
  if (!fills.length) return { skip: `${rule}: no shot-record fill of the E118 family's form copies the template by ${h8(copy)}` };
  const record = one(fills, 'shot-record fills with the template\'s copy');
  const look = to(record, 'the lookup');
  if (!bytesAt(img, look, LOOKUP_FORM)) throw new Error(`${rule}: the lookup ${D(look)} of the shot-record fill ${D(record)} is not the family's form`);
  const end = look + 25 + (img[look + 26] << 24 >> 24);
  if (!bytesAt(img, end, LOOKUP_END)) throw new Error(`${rule}: the lookup ${D(look)} does not end with the record's load and return at ${D(end)}`);
  const ret = allAt(img, [0xde, 0x00, 0x00], cp, cp + COPY_SPAN)[0];
  if (ret === undefined) throw new Error(`${rule}: no return in the template's copy ${h8(copy)}`);
  const set = ret + 3;
  const [s2, st] = ['StlRdy2', 'StlTake'].map((n) => stateEntry(img, base, n, rule));
  // the packet word, from StlTake's capture call, and the states' other calls through it
  const cap = one(allAt(img, [0x98, 0xfc, 0xa1, ...any(4), 0x00], st, st + STATE_SPAN).filter((o) => call(img, o + 8)), 'capture fill calls in StlTake');
  const packet = u32(img, cap + 3), PK = le32(packet);
  const ids = allAt(img, [0xfc, 0xa0, ...PK, 0x70, 0x98], st, st + STATE_SPAN).filter((o) => call(img, o + 8));
  if (ids.length !== 2) throw new Error(`${rule}: StlTake ${D(st)} makes ${ids.length} calls with the packet's id and the context, want 2`);
  const keep = one(allAt(img, [0x91, 0xfc, 0x84, ...PK]), 'keeps of a packet for the still states');
  const head = one(allAt(img, TAIL_HEAD, keep - TAIL_SPAN, keep), 'heads of the function that keeps the packet');
  const ctxs = allAt(img, [0xfc, 0xdf], head, keep + 14), context = u32(img, one(ctxs, 'contexts in the function that keeps the packet') + 2);
  const b = keep + 7 + (ctxs[0] > keep ? 6 : 0);
  if (img[b] !== 0x9c) throw new Error(`${rule}: the packet's keep ${D(keep)} is not followed by a call with the context`);
  const strobe = one(allAt(img, [0x98, 0xfc, 0xa1, ...PK], s2, s2 + STATE_SPAN).map((o) => o + 7 + (img[o + 7] === 0x00 ? 1 : 0)).filter((o) => call(img, o)), 'strobe requests in StlRdy2');
  // the exposure ring's slot: its getter, the keep at the packet's +60 and the fill, between the two calls
  const slot = one(allAt(img, [0xf8, 0x31, PACKET_SLOT], s2, s2 + STATE_SPAN), `keeps of a slot at the packet's +${PACKET_SLOT} in StlRdy2`);
  const gets = allAt(img, [0xfc, 0xa1, ...PK], slot - RING_SPAN, slot).flatMap((o) => [o - 7, o - 5].filter((c) => call(img, c)?.len === o - c));
  const get = to(one(gets, 'ring getter calls before the slot\'s keep'), 'the ring\'s getter');
  const take = one(allAt(img, [0xf8, 0x21, PACKET_SLOT], slot, slot + RING_SPAN), 'reads of the slot after its keep'), wide = img[take + 3] === 0x2c;
  const fill = to(take + (wide ? 6 : 3), 'the ring slot\'s fill'), flag = wide ? take + 3 : slot - 3;
  if (img[flag] !== 0x2c) throw new Error(`${rule}: no flags for the ring slot's fill ${D(fill)} at ${D(flag)}`);
  const setting = bytesAt(img, slot - 6, [0xfc, 0xcc]) ? u32(img, slot - 4) : null;
  if (setting === null && slot - 3 !== flag) throw new Error(`${rule}: neither a setting nor the flags stand before the slot's keep ${D(slot)}`);
  const g = one(allAt(img, [0xfc, 0xa8], get, get + 3), 'index reads at the ring getter\'s head');
  const free = one(allAt(img, [0x00, 0xf8, 0x50, null, 0xf8, 0x40, null, 0xfc, 0x82, ...img.subarray(g + 2, g + 6), 0xde, 0x00, 0x00]), 'frees of the ring\'s slots');
  // the last three fills, by the calls of the third
  const thirds = [], pics = new Map();
  for (let o = 0; o < img.length - 8; o++) {
    const c = call(img, o);
    if (c === null || !bytesAt(img, c.to, THIRD_HEAD) || call(img, c.to + 1)?.to !== look) continue;
    const s = c.to + 8 + (img[c.to + 8] === 0x92 ? 1 : 0);
    if (call(img, s)?.to === set) thirds.push(o);
  }
  // regs: the bytes that load the registers before a call, the same before each of the three
  const before = (o, regs) => { for (const n of [7, 5]) for (const r of [regs, [...regs, 0x00]]) if (call(img, o - n)?.len === n && bytesAt(img, o - n - r.length, r)) return [o - n - r.length, call(img, o - n).to]; return null; };
  for (const o of thirds) for (const n of [4, 3]) {
    const regs = [...img.subarray(o - n, o)], second = before(o - n, regs), first = second && before(second[0], regs);
    if (first) { pics.set([first[1], second[1], call(img, o).to].join(), [first[1], second[1], call(img, o).to]); break; }
  }
  if (pics.size !== 1) throw new Error(`${rule}: ${pics.size} rows of three fills end in the EXIF set ${D(set)} (${thirds.length} calls of the last), want one`);
  // the strobe module's answer that logs without its exposure, where the first fill asks for it
  const row = [...pics.values()][0], log = one(allAt(img, [0xfc, 0xcc, ...le32(STROBE_LOG)]), 'logs of the strobe module\'s missing exposure');
  const ask = one(allAt(img, [0xfc, 0xa9], log - ASK_SPAN, log), 'reads of the exposure\'s flag before the log');
  let asks = 0; for (let o = row[0]; o < row[1]; o++) if (call(img, o)?.to === ask) asks += 1;
  if (asks !== 1) throw new Error(`${rule}: the fill ${D(row[0])} asks the strobe module ${D(ask)} ${asks} times, want once`);
  // the packet's kind the builder takes: `add AT,d0; ..; mov (a0),d0; cmp KIND,d0; beq`
  const build = to(b + 1, 'the builder'), field = one(allAt(img, [0x28, null, 0x42], build, build + KIND_SPAN), 'fields of the packet at the builder\'s head');
  const kind = one(allAt(img, [0x70, 0xa0, null, 0xc8], build, build + KIND_SPAN), 'kinds the builder tests');
  return {
    context, packet, build: fn(build), kind: { at: img[field + 1], value: img[kind + 2] },
    ring: { get: fn(get), fill: fn(fill), flags: img[flag + 1] | img[flag + 2] << 8, setting, free: fn(free) },
    strobe: fn(to(strobe, 'the strobe request')), record: fn(record),
    lookup: { fn: fn(look), table: u32(img, look + 16), entry: img[look + 11], ids: img[look + 5], flag: img[look + 24], at: img[end + 2] },
    take: { capture: fn(to(cap + 8, 'the capture fill')), key: fn(to(ids[0] + 8, 'the shot\'s key')), after: fn(to(ids[1] + 8, 'the fill after the key')) },
    pic: row.map(fn), set: fn(set), fired: u32(img, ask + 2), precon: preconInit(img), points: pointsInit(img),
  };
}

// preconInit(img): IMG_PRECON's module init, which H-RECPRECON runs on E143 (src/lab/rec.mjs PRECON_INIT), by its form,
// one on each of E118, E120, E122 and E143 (X): two `movhu (I),d0; movhu (F),d1; exth d0; exth d1; mov 1,a0; call`
// (the queues bound to the flag), `call RESET; exthu d0; ret` (0x501a8328), and RESET (0x50212525) calls the builder of
// the white-balance preset table (0x5021361e, table 0xa1c5854c), by whose rows the EXIF set divides (0x50212ef5)
const PRECON_BIND = [0xfc, 0xac, ...any(4), 0xfc, 0xad, ...any(4), 0x18, 0x19, 0x90, 0x01, 0xdd, ...any(6)];
const PRECON_FORM = [...PRECON_BIND, ...PRECON_BIND, 0xdd, ...any(6), 0x1c, 0xdf, 0x00, 0x04], PRECON_RESET = 2 * PRECON_BIND.length, RESET_SPAN = 0xc0;
export const PRESET_HEAD = [0x00, 0x42, 0x0c, 0xfc, 0xcc, ...any(4), 0x42, 0x04, 0xfc, 0xcc, ...any(4), 0x42, 0x08, 0x0c];
export function preconInit(img) {
  const builds = (o) => { for (let p = o; p < o + RESET_SPAN; p++) { const c = call(img, p); if (c && bytesAt(img, c.to, PRESET_HEAD)) return true; } return false; };
  const at = allAt(img, PRECON_FORM).filter((o) => builds(call(img, o + PRECON_RESET).to));
  if (at.length !== 1) throw new Error(`preconInit: ${at.length} inits of IMG_PRECON's form${at.length ? ` (${at.map(D).join(', ')})` : ''}, want one`);
  return 0x50000000 + at[0];
}

// pointsInit(img): the init of the AF module that makes its two tables of the 81 focus points, two bytes a point {its
// number in the other order, 1: valid}, from the two lists of numbers in the image (D: E122 0x504654b7, the lists
// 0x605ef5a0 and 0x605ef5f1; E118 0x5044b5a7, E120 0x50428065, which the start function calls at 0x5016bf42). The first
// of the shot's last fills looks the selected point (setting 34994) up in the first table and logs 0x0f814001 for one
// that is not valid (E120 0x504390ad), so for every point but the middle one, 40, before the init has run. By its form: `clr
// d0`, three or four words cleared, a block of 32 bytes and the two tables of 162 cleared, `clr d2; clr d3; exthu d2;
// mov d2,a2; add LIST,a2; movbu (a2),d0; cmp 81,d0`
const POINTS_CLEAR = (n) => [0xfc, 0xdc, ...any(4), ...n, 0xdd, ...any(6)];
const POINTS_FORM = [0x00, 0xfc, 0x81, ...any(4), 0xfc, null, ...any(4), 0xfc, null, ...any(4)];
const POINTS_TAIL = [...POINTS_CLEAR([0x85, 0x20]), 0xfc, 0xdc, ...any(4), 0x00, 0x2d, 0xa2, 0x00, 0xdd, ...any(6), 0xfc, 0xdf, ...any(4), 0x9c, 0x00, 0x2d, 0xa2, 0x00, 0xdd, ...any(6),
  0x08, 0x0c, 0x1e, 0xf1, 0xea, 0xfc, 0xd2, ...any(4), 0xf0, 0x42, 0xa0, 0x51];
export function pointsInit(img) {
  const at = [[], any(6)].flatMap((more) => allAt(img, [...POINTS_FORM, ...more, ...POINTS_TAIL]));
  if (at.length !== 1) throw new Error(`pointsInit: ${at.length} inits of the AF module's focus points${at.length ? ` (${at.map(D).join(', ')})` : ''}, want one`);
  return 0x50000000 + at[0];
}

// lensWidest(img, first, last): the lens driver's derivation of the widest apertures, which its own derivations run as
// a row of five calls (X: twice on each of the three images, 0x50135bbb and 0x50137e07): first and last the row's ends
// as the lab knows them (src/lab/camapp.mjs LENS_DERIVE), between them the three that give the apertures
// (0x50139b66, 0x50139b94, 0x50139b1b), which the shot's lens fill (0x50155209) reads. Returns the three
export function lensWidest(img, first, last) {
  const rule = 'lensWidest', a = first - 0x50000000, z = last - 0x50000000, rows = new Map();
  for (let o = 0; o < img.length - 7; o++) {
    if (call(img, o)?.to !== a) continue;
    const row = []; let p = o;
    for (let c; row.length < 5 && (c = call(img, p)) !== null; p += c.len) row.push(c.to);
    if (row.length === 5 && row[4] === z) rows.set(row.join(), row);
  }
  if (rows.size !== 1) throw new Error(`${rule}: ${rows.size} rows of five calls from ${h8(first)} to ${h8(last)}, want one`);
  return [...rows.values()][0].slice(1, 4).map((o) => 0x50000000 + o);
}
