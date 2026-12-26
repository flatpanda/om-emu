// What a photo is made with, read from a body's own code (host/photosettings.mjs runs it; docs/photo-settings.md): the
// firmware's names for the fields of the shot's record, TAKE's fill of that record from the settings store, and the
// functions that turn the record into the image library's request and job. Everything here is a function of the
// expanded image alone (src/fw/expand.mjs); offsets are image offsets, and nothing is guessed: a part that is not found
// in its shape, or is found twice, is null with the reason in why, and the reader of the part refuses by that reason.
//
// The parts, D on E148 (run-time addresses; image base 0x60021020):
// - fields: the play module prints the record's fields under its own names ("exifparam", 0x61653303, and "TPC RAW
//   PARAM->exifparam", 0x61653884), each as `load (OFF,An),d0; mov NAME,a0; [extb | exth d0]; call print`: movbu, movhu
//   or mov gives the size, the ext the sign. The union of every such line within NAMES_SPAN of a line that names
//   mode_color_tone. A name at two offsets is a contradiction and refuses the part
// - fill: TAKE's fill of the shot's record (0x602c8139, frame [0xf0, 20]), the one function that reads the picture mode's
//   setting 38017, stores it at mode_color_tone's offset and opens with a call, the record's getter by the shot's id
//   (0x602bc593; E143, E146 and E147 keep its two arguments in d2 and d3 first): run from the instruction after that
//   call with a0 a record of the caller's, it needs no shot. The play module's fill for its RAW development
//   (0x614d06ee) reads the same setting and does not open so
// - make: rec_jpeg_make_image's calls in order (fact rec_file jpeg.make_image, 0x60424ebb): the trace, the clear of the
//   request (d1 its size, 32), rec_ImgPro_CreateParam (a0 the packet, a1 the request, 0x6041e8dc), the library's create
//   (d0 0, a0 the request, a1 a status halfword; answers the job in d0, 0x60389587), ..., and last the release.
//   CreateParam reads the packet's record pointer (+0x1c) and mode (+0xc2) and has the request's key (+8) and effect
//   flags (+12) filled by one call each; the release passes the packet's job (+0x24) to the library's delete (d0 the
//   job, 0x603899bf)
// - job: where the job keeps its work list, from the end of the library's planner selector (0x6038a565): `mov COUNT,a0;
//   add a2,a0; movhu (a0),d1; add LIST,a2; mulqu 12,d1; mov STEP,d2; mov d2,(d1,a2)`: LIST 0x2ae8 of 12-byte rows
//   {step, callback, ?}, COUNT 0x2c32, STEP the step it adds last (0x6038bef1); and gate, the function the create calls next (0x6038a584), which builds the
//   effects' resources from MM: the create is stopped at its entry
import { callAt } from './facts-scan.mjs';
import { insnLength } from '../core/cpu.mjs';
import { u16, u32 } from '../util/bytes.mjs';

export const TONE = 'mode_color_tone', TONE_SETTING = 38017, STEP_ROW = 12, JOB_AT = 0x24;
const NAMES_SPAN = 0x600, FN_SPAN = 0x1000, FIELDS_MIN = 20;
const le32 = (v) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24];
const isRet = (b, o) => b[o] === 0xdf || b[o] === 0xde || (b[o] === 0xf0 && b[o + 1] === 0xfc);
const stepLen = (b, o) => callAt(b, o)?.len ?? insnLength(b[o], b[o + 1]);
// every offset of a byte pattern (null: any byte) in b
export function findAll(b, pat, from = 0, to = b.length) {
  const out = [], k = pat.findIndex((x) => x !== null);
  for (let p = b.indexOf(pat[k], from + k); p >= 0 && p - k + pat.length <= to; p = b.indexOf(pat[k], p + 1)) {
    const o = p - k;
    if (pat.every((x, i) => x === null || b[o + i] === x)) out.push(o);
  }
  return out;
}
const text = (s) => [...s].map((c) => c.charCodeAt(0));

// The offset an address register An holds at o: the last `mov OFF16,An; add Ab,An` before it
function arrayAt(b, o, n) {
  for (let p = o - 5; p >= o - 0x180; p--) if (b[p] === (0x24 | n) && b[p + 3] === 0xf1 && (b[p + 4] & 0xf3) === (0x70 | n)) return u16(b, p + 1);
  return null;
}
// One printed line at `mov NAME,a0` (o its offset): {name, off, size, signed}, or null for another shape
function printed(b, base, o) {
  const at = u32(b, o + 2) - base;
  if (at < 0 || at >= b.length || b[at] !== 0x20) return null;
  let end = at + 1;
  while (end < b.length && end - at < 64 && b[end] > 0x20 && b[end] < 0x7f) end++;
  if (b[end] !== 0x20 || end === at + 1) return null;
  const name = String.fromCharCode(...b.subarray(at + 1, end));
  const ext = b[o + 6] === 0x10 ? 1 : b[o + 6] === 0x18 ? 2 : 0;
  if (!callAt(b, o + 6 + (ext ? 1 : 0))) return null;
  // the load before it into d0: d16 or d32 off the record, or (An) and (d8,An) off an array's address in the record
  for (const [op, len, rows] of [[0xf8, 3, true], [0xf0, 2, true], [0xfa, 4], [0xfc, 6]]) {
    const kind = { 0x00: 4, 0x40: 1, 0x60: 2 }[b[o - len + 1] & 0xfc];
    if (b[o - len] !== op || kind === undefined || (ext && ext !== kind)) continue;
    if (rows) {
      const head = arrayAt(b, o - len, b[o - len + 1] & 3);
      if (head === null) continue;
      return { name, off: head + (len === 3 ? b[o - 1] : 0), size: kind, signed: ext !== 0 };
    }
    return { name, off: len === 4 ? u16(b, o - 2) : u32(b, o - 4), size: kind, signed: ext !== 0 };
  }
  return null;
}
export function photoFields(b, base) {
  const strings = findAll(b, text(` ${TONE} `)).map((o) => (o + base) >>> 0);
  const refs = strings.flatMap((a) => findAll(b, [0xfc, 0xdc, ...le32(a)]));
  if (!refs.length) return { why: `no code prints "${TONE}"` };
  const fields = new Map();
  for (const r of refs) for (const o of findAll(b, [0xfc, 0xdc], Math.max(8, r - NAMES_SPAN), Math.min(b.length - 16, r + NAMES_SPAN))) {
    const f = printed(b, base, o);
    if (f === null || !/^(?:mode_|cwb_|mwb_|exprev_|digital_)/.test(f.name)) continue;
    const g = fields.get(f.name);
    if (g && (g.off !== f.off || g.size !== f.size)) return { why: `${f.name} is printed at +${g.off} and at +${f.off}` };
    if (!g) fields.set(f.name, f);
  }
  if (!fields.has(TONE) || fields.size < FIELDS_MIN) return { why: `${fields.size} printed fields, want ${FIELDS_MIN} and ${TONE} among them` };
  return { fields: [...fields.values()].sort((x, y) => x.off - y.off) };
}

// The functions entered by a CALL in [lo, hi): {entry: [mask, size] or null where its call sites differ}
function entries(b, lo, hi) {
  const out = new Map();
  for (let o = 0; o + 7 <= b.length; o++) {
    if (b[o] !== 0xdd && b[o] !== 0xcd) continue;
    const c = callAt(b, o);
    if (c === null || c.to < lo || c.to >= hi) continue;
    const f = [b[o + c.len - 2], b[o + c.len - 1]], g = out.get(c.to);
    out.set(c.to, g === undefined || (g && g[0] === f[0] && g[1] === f[1]) ? f : null);
  }
  return out;
}
export function photoFill(b, base, fields) {
  const tone = fields.find((f) => f.name === TONE).off, found = [];
  const reads = [...findAll(b, [0xfc, 0xcc, ...le32(TONE_SETTING)]), ...findAll(b, [0x2c, TONE_SETTING & 255, TONE_SETTING >> 8])];
  // the read's site keeps mode_color_tone's offset within its next instructions
  const near = reads.filter((o) => { for (let k = o; k < o + 48; k++) if (u16(b, k) === tone) return true; return false; });
  for (const at of near) {
    for (const [e, frame] of entries(b, at - FN_SPAN, at)) {
      // opens with the record's getter, after at most two moves that keep its arguments: mov An,Dm (f1 d.) or mov Dm,Dn
      let open = e;
      for (let k = 0; k < 2; k++) {
        if (b[open] === 0xf1 && (b[open + 1] & 0xf0) === 0xd0) open += 2;
        else if ((b[open] & 0xf0) === 0x80 && (b[open] >> 2 & 3) !== (b[open] & 3)) open++;
      }
      const c = callAt(b, open);
      if (c === null) continue;
      let p = e;
      while (p < at && !isRet(b, p)) p += stepLen(b, p);
      if (p === at) found.push({ entry: e, from: open + c.len, frame });
    }
  }
  if (found.length !== 1) return { why: `${found.length} functions open with a call and store setting ${TONE_SETTING} at +${tone}, want one` };
  if (found[0].frame === null) return { why: 'the shot-record fill\'s call sites use several frames' };
  return found[0];
}

// The calls of the function at e up to its first return: [{at, to, len}]
function callsOf(b, e) {
  const out = [];
  for (let p = e; p < e + FN_SPAN && !isRet(b, p); p += stepLen(b, p)) { const c = callAt(b, p); if (c) out.push({ at: p, ...c }); }
  return out;
}
// CreateParam's own offsets: `mov MODE,d2; add a3,d2` and `mov (RECORD,a3),d3` of the packet (a3) before its first call,
// and the request's (a2) key and flags words, `mov OFF,a1; add a2,a1; call` in this order
function paramAt(b, e) {
  const calls = callsOf(b, e), head = calls[0]?.at ?? e, at = {};
  for (let p = e; p < head; p += stepLen(b, p)) {
    if (b[p] === 0x2e && b[p + 3] === 0xf1 && b[p + 4] === 0x5e) at.mode ??= u16(b, p + 1);
    if (b[p] === 0xf8 && b[p + 1] === 0x0f) at.record ??= b[p + 2];
  }
  const outs = calls.filter((c) => b[c.at - 4] === 0x95 && b[c.at - 2] === 0xf1 && b[c.at - 1] === 0x79).map((c) => b[c.at - 3]);
  if (at.mode === undefined || at.record === undefined || outs.length !== 2) return { why: `CreateParam's packet and request offsets are not in their known shape (${JSON.stringify(at)}, ${outs.length} request fields)` };
  return { ...at, key: outs[0], flags: outs[1] };
}
export function photoMake(b, make) {
  const c = callsOf(b, make);
  if (c.length < 7) return { why: `rec_jpeg_make_image makes ${c.length} calls, want at least 7` };
  let size = null;                                                // the clear's `mov SIZE,d1` (imm8 or imm16) before it
  for (let p = c[0].at + c[0].len; p < c[1].at; p += stepLen(b, p)) if (b[p] === 0x85) size = b[p + 1]; else if (b[p] === 0x2d) size = u16(b, p + 1);
  if (size === null || size < 16 || size > 256) return { why: `the request's clear gives no size (${size})` };
  // the delete: the release's call right after `mov (JOB,An),d0`, the packet's job
  const del = callsOf(b, c.at(-1).to).find((x) => b[x.at - 3] === 0xf8 && b[x.at - 2] < 4 && b[x.at - 1] === JOB_AT);
  if (!del) return { why: `the release passes no job (+${JOB_AT}) to a call` };
  const param = c[2].to, at = paramAt(b, param);
  if (at.why) return at;
  return { size, param, create: c[3].to, release: c.at(-1).to, del: del.to, ...at };
}
const SELECTOR = [0x24, null, null, 0xf1, null, 0xf0, null, 0xfa, null, null, null, 0xf9, null, STEP_ROW, 0xfc, null, null, null, null, null, 0xf3, null];
export function photoJob(b, { create, del }) {
  const hits = findAll(b, SELECTOR);
  if (hits.length !== 1) return { why: `${hits.length} planner selectors, want one` };
  const [s] = hits;
  // the create's call of the selector, and its next one but the delete of a refused job: the gate
  const sel = [], span = create + 0x800;
  for (let o = create; o < span; o++) { const c = callAt(b, o); if (c && c.to <= s && c.to > s - 0x100) sel.push({ at: o, ...c }); }
  const gates = new Set(sel.map(({ at, len }) => { for (let p = at + len; p < at + len + 0x30; p += stepLen(b, p)) { const c = callAt(b, p); if (c && c.to !== del) return c.to; } return null; }));
  if (gates.size !== 1 || gates.has(null)) return { why: `the create calls ${gates.size} functions after the planner selector, want one` };
  return { list: u16(b, s + 9), count: u16(b, s + 1), last: u32(b, s + 16), selector: sel[0].to, gate: [...gates][0] };
}

// All the parts of one image: {fields, fill, make, job}, each null where it is not read, with why[part]
export function photoFacts(b, base, make = null) {
  const why = {}, out = { fields: null, fill: null, make: null, job: null, why };
  const take = (part, r) => { if (r.why) { why[part] = r.why; return null; } out[part] = r; return r; };
  const n = photoFields(b, base);
  if (n.why) { why.fields = n.why; why.fill = 'the record\'s fields are not read'; } else { out.fields = n.fields; take('fill', photoFill(b, base, n.fields)); }
  if (make === null) why.make = why.job = 'no rec_jpeg_make_image (fact rec_file)';
  else if (take('make', photoMake(b, make))) take('job', photoJob(b, out.make)); else why.job = why.make;
  return out;
}
