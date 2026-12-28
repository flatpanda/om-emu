// TAKE's own fills of a still's shot on the 13 bodies between the E118 family and the OM-1 (E144, E148, E139, E134, E137,
// E142, E140, E125; E130, E133, E129, E132, E145), as H-TAKEFILLS runs them after S-EXIFPRM (src/lab/rec.mjs
// take_fills_old; docs/model-survey.md finding 221). Asked by the lab at the first picture, so no table of bin/port.mjs
// holds them. The addresses in the comments are E144's, D unless tagged; X: every form below read once on each of the 13
// images.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, le32 } from './facts-scan.mjs';
import { allAt, call, preconInit, stateEntry, PRESET_HEAD } from './facts-takeold.mjs';

const D = (o) => h8(0x50000000 + o), any = (n) => Array(n).fill(null), fn = (o) => 0x50000000 + o;
const STATE_SPAN = 0x900, ENTRY_SPAN = 0x80, RING_SPAN = 0x40, ASK_SPAN = 0x24, BUILD_SPAN = 0x20, COUNT_SPAN = 0x20;
const COPY_SPAN = 0x20, PIC_SPAN = 0x600, PACKET_SLOT = 60, STROBE_LOG = 0x2400013e, KIND_AT = 52, KIND_STILL = 11;

// takeFillsMid(img, {base, copy}): base the image's run-time address, copy rec_file's template copy (exif.copy). The
// still states by their names in TAKE's state table:
// - context, packet: StlTake's `mov (PK),a0; mov (a0),d0; mov a2,a0; call` (0x5029de6d, 0x5029deb4) and the context its
//   entry loads, `mov CTX,a2` (0x5029d919: CTX 0x620d0528, PK 0x620d0520)
// - modes: Standby's entry with no packet, which sets the context's mode bytes. Two forms:
//   * eight bodies (E144 to E125): `movm; add -n,sp; mov d1,a1; mov (a1),a2; mov (4,a1),a1` (0x5029c5fb): it takes
//     {packet, record} by d1 and copies the record's bytes into the context. The record is RdyFcsTake's copy
//     (`movhu (BYTES),d0; movhu d0,(REC)`, 0x502aeb03: BYTES 0x620d1ccc, REC 0x620d1ce0) of the bytes RdyStart's
//     first call makes from the packet, `mov BYTES,a1; ..; call BUILD` (0x502acd82: 0x502aced7, MODE_HEAD)
//   * five (E130, E133, E129, E132, E145): `movm; add -4,sp; clr d2; mov d2,(PK)` (E130 0x50299ef9): it reads the
//     settings itself and takes the packet, or 0, by d1. build, bytes, copy and record are null
// - build, kind: the builder of the context's modes from the packet and the settings, which Standby calls where it takes
//   the packet: `mov a0,a1; mov a1,(PK); movbu (F),d0; mov CTX,a3; cmp 0,d0; bne; mov a3,a0; call` (0x5029c963:
//   0x502a3872); it returns at once unless the packet's +52 is 11 or 18. (What Standby calls next, 0x502a3c1e, plans a
//   series and gives the record nothing: left out, as on the E118 family)
// - ring {get, fill, flags, free}: StlRdy1's slot of the exposure ring, kept at the packet's +60: `call GET; mov (PK),a1;
//   ..; mov a0,(60,a1)` and `mov (60,a1),a0; call FILL` (0x5029cdcb, 0x5029cde7: 0x502a6a41, 0x502aaad1), flags the last
//   `mov F,d0` before it (0x40000000; E142 and E140 have another for a mode byte 1, 0x5027cd4f, not taken); the free
//   `clr d0; movbu d0,(n,a0); movbu (n + 1,a0),d0; movbu d0,(INDEX); retf`, INDEX the byte GET reads first (0x502a6aae)
// - strobe: StlRdy1's last call `mov (PK),a1; mov a3,a0; call` (0x5029cefe: 0x502a424a), the request to the strobe
//   sequence
// - record: the shot-record fill, the one function that opens `call LOOKUP; mov a0,d3; call COPY` (0x502a72c1), called
//   with the shot's id by StlRdy2 (0x5029d07d)
// - take {capture, key, count, after}: in StlTake, the last call with the context and the packet before the key
//   (`mov a2,a0; mov (PK),a1; [clr d0;] call`, 0x5029dd5f: 0x502a81d8), the two calls with the id (0x502a6632,
//   0x502a7c7c), and between them the step of the frame count C (`movhu (C),d1; inc d1; movhu d1,(C)`, 0x5029de7c)
// - pic: the shot's last fills. The functions called `mov CTX,a0; mov (PK),a1; clr d0; call`, but for the capture
//   (E133): in the image's order the one that StlTake registers (takepic, 0x502a8412 from 0x5029e8d4) and the lens fill
//   (0x502a875c from 0x502a2bf0), on E145 the attitude's before them (0x50286deb, a part of takepic elsewhere); then
//   the third fill, the function object's call that E143 has too (`mov (4,a3),a2; mov (a2),d0; ..; call`, 0x502a3f66:
//   0x502a8814), which calls SET, the EXIF set, the function right after COPY (0x502a8a8c)
// - fired: the strobe module's answer whether the flash fired logs 0x2400013e unless its exposure ran for the shot
//   (0x5016af2a, `movbu (FLAG),d1`): FLAG where one of the last fills asks it, else null
// - exposed: takepic's AF maker-note fill copies the AE module's calculation for the release (0x50443399, 0x50410ef3 with
//   d0 1): of the four words at TABLE the first with bit 0, `setlb; mov d3,d1; extbu d1; asl2 d1; mov (d1,a0),d1; and
//   d0,d1; bne`; where none has it, it logs and takes the row the byte INDEX names (0x50410f16, 0x50410f26). {table,
//   index} on E144, E148, E139, E142 and E140; null on the eight whose AE module has no such lookup
// - widest: the lens driver's derivation of its widest apertures from the lens's record, `clr d0; call; cmp 0,a0; beq;
//   movbu (n,a0),d0; add m,a0; add -1,d0; asl 4,d0; add a0,d0; mov d0,a1; movhu (2,a1),d1; movhu d1,(RAM)`
//   (0x501f3e96), which the lens step of the lens fill reads (0x501f3e8d); null on E129, E132 and E145, with no mount
// - precon: IMG_PRECON's module init (preconInit); null on E129, E132 and E145, whose init binds the two queues alone
//   (E145 0x501e45de). preset: there the builder of the white-balance preset table, which the EXIF set divides by, in the
//   function that does nothing else (`call BUILD; ret`, E145 0x5026a814: 0x5026bb44); no call of it is in the main
//   block (what calls it is not read, ?). null on the ten, whose init builds the table
// - pools: on the same three the init of the camera driver's four block pools (E145 0x5010e2aa, called at 0x501e4617 as
//   E143's is by its first init, H-CAMINIT): four `mov BLOCKS,d0; mov d0,(BASE)`, then `mov HEAD,a0; mov LIST,a1; mov
//   240,d0; call`. Standby's builder plans the rate of a series there (0x5028456b, the plan 0x50139ff1) and takes two
//   blocks: with no pool made it got the address 0 and logged 0x0a163000 at each free (X, Pro Capture). null on the ten
// {skip} on a body whose copy no such shot-record fill calls; throws where another form is missing or found twice.
const TAKEPIC_HEAD = [null, null, null, 0xf1, 0xe1, 0xfa, 0x40], THIRD_CALL = [0xf8, 0x2b, 0x04, 0x72, 0xf8, 0x06, 0x08, 0xf1, 0xe0, 0xf8, 0x26, 0x04, 0x84];
// the mode bytes' builder: `mov a1,a2; add 8,a0; mov (a0),d1; mov 1,d0; btst 512,d1`
const MODE_HEAD = [0x96, 0x20, 0x08, 0x74, 0x80, 0x01, 0xfa, 0xed, 0x00, 0x02];
const EXPOSED = [0xdb, 0x8d, 0x15, 0x55, 0xf3, 0x14, 0xf2, 0x01, 0xc9], EXPOSED_SPAN = 0x40;
const WIDEST = [0x00, 0xcd, null, null, null, 0x08, 0xb0, 0x00, 0xc8, null, 0xfa, 0x40, null, null, 0xfa, 0xd0, null, null, 0x28, 0xff, 0xf8, 0xc0, 0x04,
  0xf1, 0x50, 0xf1, 0xe1, 0xf8, 0x65, 0x02, 0xfc, 0x87];
const POOL_BASE = [0xfc, 0xcc, ...any(4), 0xfc, 0x81, ...any(4)];
const POOLS = [...POOL_BASE, ...POOL_BASE, ...POOL_BASE, ...POOL_BASE, 0xfc, 0xdc, ...any(4), 0xfc, 0xdd, ...any(4), 0x2c, 0xf0, 0x00, 0xcd];
const GIVEN = [0xcf, null, 0xf8, 0xfe, null, 0xf1, 0xe5, 0xf0, 0x09, 0xf8, 0x25, 0x04];
export function takeFillsMid(img, { base, copy }) {
  const rule = 'takeFillsMid';
  const one = (found, what) => {
    if (found.length !== 1) throw new Error(`${rule}: ${found.length} ${what}${found.length ? ` (${found.map(D).join(', ')})` : ''}, want one`);
    return found[0];
  };
  const to = (o, what) => { const c = call(img, o); if (c === null) throw new Error(`${rule}: no call at ${D(o)}, ${what}`); return c.to; };
  const cp = copy - 0x50000000, REC = [0xdd, ...any(4), 0x00, null, 0xf1, 0xd3, 0xdd];
  const fills = allAt(img, REC).filter((o) => call(img, o + REC.length - 1)?.to === cp);
  if (!fills.length) return { skip: `${rule}: no shot-record fill of the E144 family's form copies the template by ${h8(copy)}` };
  const record = one(fills, 'shot-record fills with the template\'s copy');
  const ret = allAt(img, [0xde, 0x00, 0x00], cp, cp + COPY_SPAN)[0];
  if (ret === undefined) throw new Error(`${rule}: no return in the template's copy ${h8(copy)}`);
  const set = ret + 3;
  const [s0, s1, s2, st] = ['Standby', 'StlRdy1', 'StlRdy2', 'StlTake'].map((n) => stateEntry(img, base, n, rule));
  // StlTake: the context, the packet's word and the state's fills through them
  const context = u32(img, one(allAt(img, [0xfc, 0xde], st, st + ENTRY_SPAN), 'contexts at StlTake\'s entry') + 2);
  const ids = allAt(img, [0xfc, 0xa0, ...any(4), 0x70, 0x98], st, st + STATE_SPAN).filter((o) => call(img, o + 8));
  if (ids.length !== 2 || u32(img, ids[0] + 2) !== u32(img, ids[1] + 2)) throw new Error(`${rule}: StlTake ${D(st)} makes ${ids.length} calls with the packet's id and the context, want 2 of one packet`);
  const packet = u32(img, ids[0] + 2), PK = le32(packet), key = call(img, ids[0] + 8), kept = ids[0] + 8 + key.len;
  // the calls with the context and the packet: d0 as it is, or cleared
  const both = (o) => { const at = o + (img[o] === 0x00 ? 1 : 0); return call(img, at)?.to; };
  const capture = allAt(img, [0x98, 0xfc, 0xa1, ...PK], st, ids[0]).map((o) => both(o + 7)).filter((t) => t !== undefined).at(-1);
  if (capture === undefined) throw new Error(`${rule}: StlTake ${D(st)} makes no capture fill call before the key ${D(ids[0])}`);
  const c = one(allAt(img, [0xfc, 0xad, ...any(4), 0x44, 0xfc, 0x87], kept, kept + COUNT_SPAN), 'steps of the frame count after the key'), count = u32(img, c + 2);
  if (u32(img, c + 9) !== count) throw new Error(`${rule}: the frame count's step ${D(c)} reads ${h8(count)} and writes ${h8(u32(img, c + 9))}`);
  if (!allAt(img, [0xfc, 0xa1, ...PK], s2, s2 + STATE_SPAN).some((o) => call(img, o + 7)?.to === record)) throw new Error(`${rule}: StlRdy2 ${D(s2)} does not call the shot-record fill ${D(record)} with the packet's id`);
  // Standby: its entry's two forms, and the builder where it takes the packet
  let modes;
  if (bytesAt(img, s0, GIVEN)) {
    const rs = stateEntry(img, base, 'RdyStart', rule);
    const load = allAt(img, [0xfc, 0xdd], rs, rs + ENTRY_SPAN)[0] ?? one([], 'mode blocks at RdyStart\'s entry'), bytes = u32(img, load + 2);
    let at = load + 6; while (at < rs + ENTRY_SPAN && !(call(img, at) && bytesAt(img, call(img, at).to, MODE_HEAD))) at += 1;
    const cb = one(allAt(img, [0xfc, 0xac, ...le32(bytes), 0xfc, 0x83]), 'copies of the mode bytes');
    modes = { build: fn(to(at, 'the mode bytes\' builder')), bytes, copy: fn(cb), record: u32(img, cb + 8), standby: fn(s0) };
  } else if (bytesAt(img, s0, [0xcf, null, 0xf8, 0xfe, null, 0x08, 0xfc, 0x89, ...PK])) modes = { build: null, bytes: null, copy: null, record: null, standby: fn(s0) };
  else throw new Error(`${rule}: Standby's entry ${D(s0)} is of neither form`);
  const keep = one(allAt(img, [0x91, 0xfc, 0x84, ...PK, 0xfc, 0xa8, ...any(4), 0xfc, 0xdf, ...le32(context), 0xa0, 0x00, 0xc9, null, 0x9c]), 'keeps of a packet for the still states');
  const build = to(keep + 24, 'the builder');
  if (!allAt(img, [0x70, 0xa0, KIND_STILL, 0xc8], build, build + BUILD_SPAN).length) throw new Error(`${rule}: the builder ${D(build)} does not test the packet's kind ${KIND_STILL}`);
  // StlRdy1: the exposure ring's slot and the strobe request
  const slot = one(allAt(img, [0xf8, 0x31, PACKET_SLOT], s1, s2).filter((o) => allAt(img, [0xfc, 0xa1, ...PK], o - 12, o).length), `keeps of a slot at the packet's +${PACKET_SLOT} in StlRdy1`);
  const word = allAt(img, [0xfc, 0xa1, ...PK], slot - 12, slot)[0];
  const get = to(one([word - 7, word - 5].filter((o) => call(img, o)?.len === word - o), 'ring getter calls before the slot\'s keep'), 'the ring\'s getter');
  const read = one(allAt(img, [0xf8, 0x21, PACKET_SLOT], slot, slot + RING_SPAN).filter((o) => call(img, o + 3)), 'fills of the slot after its keep');
  const flag = [read - 6, slot - 6].find((o) => bytesAt(img, o, [0xfc, 0xcc])) ?? (img[slot - 3] === 0x2c ? slot - 3 : null);
  if (flag === null) throw new Error(`${rule}: no flags for the ring slot's fill at ${D(read)}`);
  const flags = img[flag] === 0x2c ? img[flag + 1] | img[flag + 2] << 8 : u32(img, flag + 2);
  if (!bytesAt(img, get, [0xfc, 0xa8])) throw new Error(`${rule}: the ring's getter ${D(get)} does not open with its index read`);
  const free = one(allAt(img, [0x00, 0xf8, 0x50, null, 0xf8, 0x40, null, 0xfc, 0x82, ...img.subarray(get + 2, get + 6), 0xde, 0x00, 0x00]), 'frees of the ring\'s slots');
  const strobe = one(allAt(img, [0xfc, 0xa1, ...PK, 0x9c], s1, s2).filter((o) => call(img, o + 7)), 'strobe requests in StlRdy1');
  // the last fills
  const direct = [...new Set(allAt(img, [0xfc, 0xdc, ...le32(context), 0xfc, 0xa1, ...PK, 0x00]).map((o) => call(img, o + 13)?.to).filter((t) => t !== undefined && t !== capture))];
  const third = one([...new Set(allAt(img, THIRD_CALL).map((o) => call(img, o + THIRD_CALL.length)?.to).filter((t) => t !== undefined))], 'third fills called by a function object');
  let sets = 0; for (let o = third; o < third + PIC_SPAN; o++) if (call(img, o)?.to === set) { sets += 1; break; }
  if (!sets) throw new Error(`${rule}: the third fill ${D(third)} does not call the EXIF set ${D(set)}`);
  const takepic = one(direct.filter((t) => bytesAt(img, t, TAKEPIC_HEAD)), 'takepics among the last fills');
  const lens = one(direct.filter((t) => img[t] === 0x93), 'lens fills among the last fills');
  const rest = direct.filter((t) => t !== takepic && t !== lens);
  if (rest.length > 1) throw new Error(`${rule}: ${rest.length + 2} last fills called with the context and the packet, want 2 or 3`);
  const pic = [...rest, takepic, lens, third];
  // the strobe module's answer that logs without its exposure
  const log = one(allAt(img, [0xfc, 0xcc, ...le32(STROBE_LOG)]), 'logs of the strobe module\'s missing exposure');
  const ask = one(allAt(img, [0xfc, 0xa9], log - ASK_SPAN, log), 'reads of the exposure\'s flag before the log');
  const asks = pic.some((f) => { for (let o = f; o < f + PIC_SPAN; o++) if (call(img, o)?.to === ask) return true; return false; });
  const looks = allAt(img, EXPOSED);
  if (looks.length > 1) one(looks, 'lookups of the AE module\'s calculation for the release');
  const exposed = looks.length ? { table: u32(img, looks[0] - 4), index: u32(img, one(allAt(img, [0xfc, 0xa8], looks[0], looks[0] + EXPOSED_SPAN), 'reads of the calculation\'s index') + 2) } : null;
  const wide = allAt(img, WIDEST), widest = wide.length ? fn(one(wide, 'derivations of the widest apertures')) : null;
  let precon = null; try { precon = preconInit(img); } catch (e) { if (!/: 0 inits/.test(e.message)) throw e; }
  let preset = null, pools = null;
  if (precon === null) {
    const head = one(allAt(img, PRESET_HEAD), 'builders of the white-balance preset table');
    const alone = allAt(img, [0xdf, 0x00, 0x04]).flatMap((o) => [o - 7, o - 5]).filter((o) => { const c = o >= 0 && call(img, o); return c && c.to === head && bytesAt(img, o + c.len, [0xdf]); });
    preset = fn(one(alone, 'functions that only build the white-balance preset table'));
    pools = fn(one(allAt(img, POOLS), 'inits of the camera driver\'s pools'));
  }
  return {
    context, packet, modes, build: fn(build), kind: { at: KIND_AT, value: KIND_STILL },
    ring: { get: fn(get), fill: fn(call(img, read + 3).to), flags, setting: null, free: fn(free) },
    strobe: fn(to(strobe + 7, 'the strobe request')), record: fn(record), lookup: null,
    take: { capture: fn(capture), key: fn(key.to), count, after: fn(to(ids[1] + 8, 'the fill after the key')) },
    pic: pic.map(fn), set: fn(set), fired: asks ? u32(img, ask + 2) : null, exposed, widest, precon, preset, pools, points: null,
  };
}
