// The settings a photo taken now would be made with, without taking it (docs/photo-settings.md; bin/session.mjs's photo
// token): the firmware's own code fills the record a shot starts with from the settings store, and turns that record
// into the image library's request, each run by the debug call op (src/debug/call.mjs) in its own scratch, which is put
// back. No shutter, no exposure and no picture. The code and the offsets are read from the image the session runs by
// rule (src/fw/facts-photo.mjs); a part a body has in another shape is refused by its reason, never guessed.
//
//   readPhoto({ image, base, make, call, read, steps }) -> {
//     settings   {name: value}: the record's fields under the names the firmware prints them with ("mode_" left out)
//     unwritten  [name...]: the fields TAKE's fill leaves as it finds them (a run on zeros and one on 0xff bytes
//                differ there): not among settings
//     later      [name...]: the fields a shot sets after the fill (LATER below): not among settings either
//     request    {mode, format, flags}: the image library's picture-mode key, the format halfword before it and the
//                effect flags word (0x text), or null
//     steps      with steps: [address...], the job's work list as the library's planner leaves it, in the image's notation
//                (a patch's own step among them), or null
//     why        {part: reason} for each null part }
//   Throws PhotoRefused where the settings cannot be read (the body's reason, or the call's failure).
//
// What this is not. The settings are the store's at this moment: what a shot decides after TAKE's fill (the exposure,
// the ISO, the white balance the camera measured, a bracket's frame) is not in them. A-PHOTOPKT: the request is made for
// a packet that is zero but for the record and the mode 0x1001 (the still's), so its other words, not reported, are not
// a shot's. steps runs the library's create, which takes memory for a job, up to its resources (the gate) and then its
// delete: native calls on the running session, kept to a caller that asks.
import { photoFacts, STEP_ROW } from '../src/fw/facts-photo.mjs';
import { bytesHex, hexBytes, u16, u32 } from '../src/util/bytes.mjs';

export class PhotoRefused extends Error { constructor(m) { super(m); this.name = 'PhotoRefused'; } }
// the scratch: the record (E147's is 0x16738 bytes, 0x50433b27 and 0x50433b4c), a guard behind it, the packet, the request, the create's status halfword
const RECORD = 0, RECORD_LEN = 0x18000, GUARD = RECORD_LEN, GUARD_LEN = 0x100, PACKET = GUARD + GUARD_LEN, PACKET_LEN = 0x200, REQUEST = PACKET + PACKET_LEN, STATUS = REQUEST + 0x100, SIZE = STATUS + 0x10;
const STILL_MODE = 0x1001, NOTATION = 0x50000000, LIMIT = 1000000, STEPS_MAX = 256;
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;
const sc = (o) => `scratch+${o}`;
const hex16 = (v) => bytesHex(Uint8Array.of(v & 255, v >>> 8 & 255));

// A field's value in a record: signed as the firmware prints it
export function fieldValue(b, { off, size, signed }) {
  let v = 0;
  for (let i = size - 1; i >= 0; i--) v = v * 256 + b[off + i];
  return signed && v >= 2 ** (8 * size - 1) ? v - 2 ** (8 * size) : v;
}
// The fields that hold another value in a real shot's record than its fill leaves there (X, E147, 2026-12-24: three
// shots, at the creative dial's MONO, COLOR and ART; the other 51 fields were the same in each)
export const LATER = ['mwb_kelvin', 'cwb_kelvin', 'digital_shift_focal_length'];
// Two fills of the record, over zeros and over 0xff: {settings, unwritten, later}
export function recordSettings(fields, zeros, ones) {
  const settings = {}, unwritten = [], later = [];
  for (const f of fields) {
    const name = f.name.replace(/^mode_/, ''), v = fieldValue(zeros, f);
    if (LATER.includes(name)) later.push(name);
    else if (v === fieldValue(ones, f)) settings[name] = v; else unwritten.push(name);
  }
  return { settings, unwritten, later };
}

// b's non-zero bytes as the call op's mem entries at scratch+at (the scratch starts zeroed), gaps under 16 bytes kept
export function runsOf(b, at = 0) {
  const out = [];
  for (let i = 0; i < b.length; i++) {
    if (!b[i]) continue;
    let end = i + 1;
    for (let k = end; k < b.length && k < end + 16; k++) if (b[k]) end = k + 1;
    out.push([sc(at + i), bytesHex(b.subarray(i, end))]);
    i = end;
  }
  return out;
}

const images = new WeakMap();                      // an image's facts, read once
const factsOf = (image, base, make) => {
  if (!images.has(image)) images.set(image, photoFacts(image, base, make));
  return images.get(image);
};
// image: the stock run-time image, where the rules read (a patch may stand on that code; the calls run what the session
// runs); base: its run-time address; make: rec_jpeg_make_image's offset, or null;
// call(request) -> the call op's answer, or throws; read(address, length) -> bytes of the running session's memory
export function readPhoto({ image, base, make, call, read, steps = false }) {
  const facts = factsOf(image, base, make), why = {}, at = (o) => h8(NOTATION + o);
  if (!facts.fill) throw new PhotoRefused(`the photo's settings are not read on this body: ${facts.why.fill}`);
  if (facts.fields.at(-1).off + 4 > RECORD_LEN) throw new PhotoRefused(`the record's fields run to +${facts.fields.at(-1).off}, past the ${RECORD_LEN} bytes kept for it`);
  const run = (q) => call({ scratch: SIZE, limit: LIMIT, ...q });
  const fill = (mem) => hexBytes(run({ fn: at(facts.fill.entry), entry: at(facts.fill.from), frame: facts.fill.frame, regs: { a0: sc(RECORD), d2: 2, d3: 0 },
    mem: [...mem, [sc(GUARD), 'a5'.repeat(GUARD_LEN)]], read: [[sc(RECORD), RECORD_LEN + GUARD_LEN]] }).reads[0].hex);
  // d2 and d3 are the getter's own arguments where the fill keeps them there (E143, E146, E147): the shot's id and, 0,
  // the template copied by the CPU (0x50433b21) and not by the DMA path (0x50433b34), which waits for an interrupt
  const filled = fill([]), record = filled.subarray(0, RECORD_LEN), ones = fill(facts.fields.map((f) => [sc(RECORD + f.off), 'ff'.repeat(f.size)]));
  if (filled.subarray(GUARD).some((v) => v !== 0xa5)) throw new PhotoRefused(`the fill writes past the ${RECORD_LEN} bytes kept for the record`);
  const out = { ...recordSettings(facts.fields, record, ones), request: null, ...(steps ? { steps: null } : {}), why };
  if (!facts.make) { why.request = facts.why.make; if (steps) why.steps = facts.why.make; return out; }
  const m = facts.make, input = [...runsOf(record, RECORD), [sc(PACKET + m.record), `=${sc(RECORD)}`], [sc(PACKET + m.mode), hex16(STILL_MODE)]];
  const made = run({ fn: at(m.param), regs: { a0: sc(PACKET), a1: sc(REQUEST) }, mem: input, read: [[sc(REQUEST), m.size]] });
  const req = hexBytes(made.reads[0].hex);
  out.request = { mode: u16(req, m.key + 2), format: u16(req, m.key), flags: h8(u32(req, m.flags)) };
  if (!steps) return out;
  if (!facts.job) { why.steps = facts.why.job; return out; }
  // the create, up to the gate's entry, where a0 is the job
  const j = facts.job;
  const probe = run({ fn: at(m.create), regs: { d0: 0, a0: sc(REQUEST), a1: sc(STATUS) }, mem: [...input, ...runsOf(req, REQUEST)], read: [[sc(STATUS), 2]], stops: [at(j.gate)] });
  if (probe.end !== 'stop') { why.steps = `the library's create refused the job (status 0x${h8(u16(hexBytes(probe.reads[0].hex), 0)).slice(6)})`; return out; }
  const job = Number(probe.regs.a0);
  try {
    // the request points at its packet: the create's scratch has to lie where CreateParam's did
    if (probe.scratch !== made.scratch) { why.steps = `the create's scratch is at ${probe.scratch}, CreateParam's at ${made.scratch}, where the request points`; return out; }
    const n = u16(read(job + j.count, 2), 0);
    if (n > STEPS_MAX) { why.steps = `the job's work list counts ${n} steps, over ${STEPS_MAX}`; return out; }
    const rows = n ? read(job + j.list, STEP_ROW * n) : [];
    out.steps = Array.from({ length: n }, (_, i) => { const a = u32(rows, STEP_ROW * i), o = a - base; return h8(o >= 0 && o < image.length ? NOTATION + o : a); });
  } finally { run({ fn: at(m.del), regs: { d0: job } }); }
  return out;
}

// the names expect:photo: takes: a setting's, or a word of the request
export const NAME = '[a-z0-9_]+(?:\\[\\d+\\])?|request\\.(?:mode|format|flags)';
// a report's value by such a name, or undefined
export function photoValue(r, name) {
  if (name.startsWith('request.')) { const v = r.request?.[name.slice(8)]; return v === undefined ? undefined : Number(v); }
  return Object.hasOwn(r.settings, name) ? r.settings[name] : undefined;
}
