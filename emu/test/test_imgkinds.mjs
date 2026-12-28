// The image library's requests by their kinds (docs/hle-gaps/4.3.md 4.3.121; src/fw/facts-imglib.mjs,
// src/dev/imgreq.mjs, src/lab/imgwatch.mjs):
//   kindRules     (each body whose main block is unpacked) imageKinds: the dispatch, its table, the handlers and the
//                 numbers on E143; rawNoise on the bodies without a kind 18. Controls: two entries of the table
//                 exchanged, a kind more or less, a second dispatch, an entry outside the block
//                 (E146, E147) the board's noise_pool against the instructions that load it, and on the bus; the option
//                 --image-requests refused by name on the bodies without a dispatch
//   requestKinds  (pure) requestHead's words for each numbering, and decodeRequest on made-up requests of the kinds 1,
//                 2, 5, 6, 9, 11 and 18, the last in both forms. Controls: each a byte short; the longer form of
//                 another kind; a kind the body has not
//   rawNoiseUnits (pure) src/dev/rawnr.mjs on a small frame: a copy, four black levels moved to one, two passes;
//                 controls: every refusal by its name
//   watchSession  (OM_EMU_MODEL; E118, E120 and E122: refused before the boot; on a body with 19 kinds a picture and PLAY, whose fills are its kind 15) the menu
//                 with --image-requests and without: a fill, a JPEG decoded and a picture scaled among the menu's
//                 requests on a body with 22 kinds, their fields; the records alike but for the list, and none without
//                 it. The still's requests are in test_imgpro11.mjs (driverSession, bodyRunSession), Multiple
//                 Exposure's in test_multiexp.mjs
//   node emu/test/test_imgkinds.mjs [rules] [requests] [noise] [session]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageKinds, rawNoise } from '../src/fw/facts-imglib.mjs';
import { imageBase } from '../src/fw/facts-scan.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { boardOf } from '../src/fw/board.mjs';
import { busRanges } from '../src/dev/bus.mjs';
import { probeKinds } from '../src/lab/imgwatch.mjs';
import { KINDS, REQUEST_BYTES, RequestError, asked, decodeRequest, headText, requestHead } from '../src/dev/imgreq.mjs';
import { noiseRun, CHAINED } from '../src/dev/rawnr.mjs';
import { packRow, unpackRow } from '../src/dev/imgraw.mjs';
import { notRun } from './testrun.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const refuses = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };

// the dispatch, its table at run time, and the handlers' first kinds (found by hand with the table's words, D): the
// pipeline's, 5's own, 6's, 7's, 8's, 9's (E143's numbers), the copies'; then 18 to 21's
const FOUND = {
  E143: [0x5046d814, 0x6065a834, [0x46d994, 0x46db4d, 0x46dc32, 0x46dbc3, 0x46dca7, 0x46dd0b, 0x46daa2], [0x46debd, 0x46df39, 0x46df46, 0x46dfaa]],
  E146: [0x5045f1b8, 0x60640bf4, [0x45f338, 0x45f4f1, 0x45f5d6, 0x45f567, 0x45f64b, 0x45f6af, 0x45f446], [0x45f861, 0x45f8dd, 0x45f8ea, 0x45f94e]],
  E147: [0x5046da24, 0x6065c940, [0x46dba4, 0x46dd5d, 0x46de42, 0x46ddd3, 0x46deb7, 0x46df1b, 0x46dcb2], [0x46e0cd, 0x46e149, 0x46e156, 0x46e1ba]],
  E144: [0x50345646, 0x60524e84, [0x345852, 0x3459ab, 0x345a94, 0x345a21, 0x345b09, 0x345b71, 0x345901], null],
  E148: [0x5034a08c, 0x6052a2b4, [0x34a298, 0x34a3f1, 0x34a4da, 0x34a467, 0x34a54f, 0x34a5b7, 0x34a347], null],
  E137: [0x50333760, 0x604ed1f4, [0x33396c, 0x333ac5, 0x333bae, 0x333b3b, 0x333c23, 0x333c8b, 0x333a1b], null],
  E139: [0x503412fb, 0x604f4310, [0x341507, 0x341660, 0x341749, 0x3416d6, 0x3417be, 0x341826, 0x3415b6], null],
  E125: [0x5035026e, 0x60506760, [0x3503ed, 0x350546, 0x35062f, 0x3505bc, 0x3506a4, 0x35070c, 0x35049c], null],
};
const NO_DISPATCH = ['E118', 'E120', 'E122'];
// REC's work buffer of the noise reduction, where it is a fixed place: mov SIZE,d0; mov d0,(a3); mov ADDRESS,d0; mov d3,d1;
// mov d0,(a2); mov d3,(4,a2), the first instruction's place (D). E143 asks MM for it
const WORK_AT = { E146: 0x50521cb3, E147: 0x50530e9b }, NO_PROBE = /--image-requests: E\d+'s image library has no dispatch of the form the probe reads/;
const workWords = (img) => {
  const v = new DataView(img.buffer, img.byteOffset, img.byteLength), out = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 18 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] === 0xcc && img[p + 6] === 0x63 && img[p + 7] === 0xfc && img[p + 8] === 0xcc && img[p + 13] === 0x8d && img[p + 14] === 0x62 && img[p + 15] === 0xf8) out.push([0x50000000 + p, v.getUint32(p + 2, true), v.getUint32(p + 9, true)]);
  }
  return out;
};
const OF_E143 = [[0, 5, 6, 7, 8, 9, 13], [18, 19, 20, 21]];

export function kindRules() {
  const t = tester(), { ok } = t;
  let read = 0;
  for (const m of Object.keys(MODELS)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`the image library's kinds on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), K = imageKinds(img), noise = rawNoise(img);
    read++;
    if (NO_DISPATCH.includes(m)) { ok(K === undefined && noise === undefined, `${m}: no dispatch of this form: ${JSON.stringify(K)}`); ok(refuses(() => probeKinds(img), NO_PROBE), `${m}: --image-requests is refused by name`); continue; }
    const wide = ['E143', 'E146', 'E147'].includes(m), at = (n) => K.handlers[K.names.indexOf(n)] - 0x50000000;
    ok(K?.count === (wide ? 22 : 19) && K.kind_at === 16 && K.names.length === K.count && K.names.includes(null) === !wide, `${m}: ${K?.count} kinds, the kind at +${K?.kind_at}`);
    ok((noise !== undefined) === wide, `${m}: the function of kind 18 ${JSON.stringify(noise)}`);
    if (wide) {
      const B = boardOf(m), pool = B.noise_pool, W = workWords(img);
      ok(WORK_AT[m] ? W.length === 1 && W[0][0] === WORK_AT[m] && pool?.[0] === W[0][2] && pool[1] - pool[0] === W[0][1] : !W.length && !pool, `${m}: the board's noise_pool ${pool?.map(h8)}, the firmware's ${W.map((w) => w.map(h8))}`);
      if (pool) {
        const on = (b) => busRanges(B.dram_size, b).some(([lo, hi]) => lo <= pool[0] + (pool[1] - pool[0]) / 2 && hi >= pool[1]);
        ok(on({ noise_pool: pool }) && !on({ hires_pool: B.hires_pool, gnd_pool: B.gnd_pool }) && B.gnd_pool[1] === pool[0], `${m}: the second half of the buffer is on the bus's memory; control: not without the range`);
      }
    }
    const F = FOUND[m];
    if (!F) continue;
    ok(K.dispatch === F[0] && K.table === F[1] && OF_E143[0].every((n, i) => at(n) === F[2][i]) && (F[3] === null || OF_E143[1].every((n, i) => at(n) === F[3][i])),
      `${m}: the dispatch ${h8(K.dispatch)}, the table ${h8(K.table)}, the handlers ${K.handlers.map(h8)}`);
    if (!['E143', 'E144'].includes(m)) continue;
    // controls
    const o = K.table - imageBase(img).base, word = (k) => img.slice(o + 4 * k, o + 4 * k + 4), changed = (edit) => { const c = img.slice(); edit(c); return () => imageKinds(c); };
    const swap = (a, b) => changed((c) => { c.set(word(a), o + 4 * b); c.set(word(b), o + 4 * a); });
    ok(refuses(swap(8, 9), /is not after that of/) && refuses(swap(4, 7), /is not the pipeline's|is not after/) && refuses(swap(wide ? 13 : 14, wide ? 15 : 16), /is not the/), `control: ${m} with two entries of the table exchanged is refused`);
    ok(refuses(changed((c) => c.fill(0, o + 4 * (K.count - 1), o + 4 * K.count)), /want 22 or 19/) && refuses(changed((c) => c.set(word(0), o + 4 * K.count)), /is 0x|want 22 or 19/), `control: ${m} with a kind less and a kind more is refused`);
    ok(refuses(changed((c) => c.set([0, 0, 0, 1], o + 12)), /entry 3 is 0x01000000, no code/), `control: ${m} with an entry outside the block is refused`);
    const d = K.dispatch - 0x50000000;
    ok(refuses(changed((c) => c.set(c.subarray(d, d + 18), 0x400)), /2 dispatches/), `control: ${m} with a second dispatch is refused`);
  }
  if (!read) notRun('the image library\'s kinds', 'no main block is unpacked');
  return t;
}

const AT = 0x62480000;
const make = (n, kind) => {
  const b = new Uint8Array(n), v = new DataView(b.buffer);
  b[16] = kind;
  return { b, h: (o, ...x) => x.forEach((y, i) => v.setUint16(o + 2 * i, y & 0xffff, true)), w: (o, ...x) => x.forEach((y, i) => v.setUint32(o + 4 * i, y >>> 0, true)), read: (a, k) => b.slice(a - AT, a - AT + k) };
};
const NAMES_22 = Array.from({ length: 22 }, (_, k) => k), NAMES_19 = NAMES_22.slice(0, 19).map((k) => (k < 5 ? k : k === 5 ? null : k - 1));

export function requestKinds() {
  const t = tester(), { ok } = t;
  // the heads
  const head = make(2160, 6); head.h(12, 0xa100, 0x1000); head.w(20, 0xb8000000);
  const text = (r, names, e143) => headText(requestHead(r.read, AT, names, e143));
  ok(text(head, NAMES_22) === 'kind 6, the merge of two mosaics (unit 7), stage 0xA100', `a head in words: ${text(head, NAMES_22)}`);
  const H = requestHead(head.read, AT, NAMES_22);
  ok(H.stage === 0xa100 && H.mode === 0x1000 && H.source === 0xb8000000 && H.repeat === null && H.e143 === 6, `its fields: ${JSON.stringify(H)}`);
  head.b[16] = 7;
  ok(text(head, NAMES_19, false) === "kind 7, the merge of two mosaics (E143's kind 6), stage 0xA100", `the same on a body with 19 kinds: ${text(head, NAMES_19, false)}`);
  head.b[16] = 18;
  ok(/^kind 18, a scaler \(E143's kind 17\)/.test(text(head, NAMES_19, false)) && /^kind 18, the noise reduction on a mosaic \(unit 11\)/.test(text(head, NAMES_22)), `kind 18 is another on each: ${text(head, NAMES_19, false)} | ${text(head, NAMES_22)}`);
  head.b[16] = 5; const own = text(head, NAMES_19, false); head.b[16] = 16;
  ok(/^kind 5, a step before kind 4 which E143 has not \(the pipeline block\)/.test(own) && /^kind 16, the development with a second plane \(the pipeline block; E143's kind 15\)/.test(text(head, NAMES_19, false)), `the kinds of their own: ${own} | ${text(head, NAMES_19, false)}`);
  head.b[16] = 21; const once = requestHead(head.read, AT, NAMES_22).repeat; head.b[2156] = 1;
  ok(once === false && /, issued again$/.test(text(head, NAMES_22)) && requestHead(head.read, AT, NAMES_22, false).repeat === null, 'a kind 21 given to its handler again is told apart, with E143\'s offset alone');
  head.b[16] = 19; ok(refuses(() => requestHead(head.read, AT, NAMES_19, false), /is of kind 19: this body's library has 19/), 'control: a kind the body has not is refused');
  ok(refuses(() => requestHead((a, n) => head.b.slice(0, n - 1), AT, NAMES_22), /23 of its head's 24 bytes/), 'control: a head cut short is refused');
  ok(Object.keys(KINDS).length === 22 && asked({}) === '' && asked({ image_request: 'kind 6' }) === "; the image library's newest request: kind 6", 'a refusal names the newest request where the probe runs, and says nothing without it');
  // the records
  const src = (r, o, a) => { r.w(o, a); r.h(o + 8, 1031, 5360, 5208, 3912, 5184, 3888, 6, 8, 2604, 1956); }, dst = (r, o, a, f = 1031) => { r.w(o, a); r.h(o + 8, f, 5360, 5208, 3912); };
  const [A, B, C, D] = [0xb8000000, 0xba000000, 0xbc000000, 0xbe000000], addrs = (l) => l.map((x) => x.address).join() , one = {};
  one[1] = make(164, 1); src(one[1], 20, A); dst(one[1], 84, B); one[1].h(140, 1, 2, 3, 4, 264, 225, 128, 129); one[1].h(158, 1024);
  one[2] = make(216, 2); src(one[2], 20, A); src(one[2], 84, B); dst(one[2], 148, C); one[2].h(208, 1536, 1025);
  one[5] = make(784, 5); src(one[5], 20, A); dst(one[5], 84, B, 6144);
  one[6] = make(388, 6); src(one[6], 20, A); src(one[6], 84, B); src(one[6], 212, C); dst(one[6], 276, D, 1035); one[6].b[332] = 2; one[6].h(334, 1536, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7, 8, 128, 129, 130, 131, 132, 133, 134, 135, 11, 12);
  one[9] = make(240, 9); src(one[9], 20, A); src(one[9], 84, B); src(one[9], 148, C); one[9].w(212, 0x100, 0x200, 0x300); one[9].w(228, 4); one[9].h(232, 1536); one[9].b[234] = 1;
  one[11] = make(288, 11); src(one[11], 20, A); src(one[11], 84, B); dst(one[11], 148, C); one[11].h(260, 2048, 1024, 1021, 1022, 1023);
  one[18] = make(272, 18); src(one[18], 20, A); one[18].w(84, B, 0, C, 0x1800000); one[18].h(108, 1, 2, 3, 4, 264, 225, 128, 129); one[18].h(124, ...Array.from({ length: 64 }, (_, i) => 100 + i)); one[18].h(252, 1536, 256); one[18].b.set([1, 2, 3, 4, 0, 5, 6, 0, 2], 256); one[18].h(268, 1032);
  const q = Object.fromEntries(Object.entries(one).map(([k, r]) => [k, decodeRequest(r.read, AT)]));
  ok(Object.entries(q).every(([k, x]) => x.kind === +k && x.bytes === REQUEST_BYTES[k] && x.sources[0].address === A && x.sources[0].used.join() === '5184,3888'), 'each kind\'s first source');
  ok(addrs(q[1].destinations) === `${B}` && q[1].black.join() === '1,2,3,4' && q[1].gains.join() === '264,225,128,129' && q[1].common === 1024, `kind 1: ${JSON.stringify(q[1])}`);
  ok(addrs(q[2].sources) === `${A},${B}` && addrs(q[2].destinations) === `${C}` && q[2].sensitivity === 1536 && q[2].mean === 1025, `kind 2: ${JSON.stringify(q[2])}`);
  ok(!q[5].two && addrs(q[5].destinations) === `${B}` && q[5].destinations[0].format === 6144, `kind 5: ${JSON.stringify(q[5])}`);
  src(one[5], 200, C); src(one[5], 264, D); dst(one[5], 328, A, 14336); dst(one[5], 384, B, 14336); one[5].b[774] = 1;
  const two = decodeRequest(one[5].read, AT);
  ok(two.two && addrs(two.sources) === `${C},${D}` && addrs(two.destinations) === `${A},${B}`, `kind 5 with two maps: ${JSON.stringify(two)}`);
  one[5].b[774] = 2; ok(refuses(() => decodeRequest(one[5].read, AT), /form 2 \(\+774\)/), 'control: a third form of kind 5 is refused'); one[5].b[774] = 0;
  ok(addrs(q[6].sources) === `${A},${B}` && q[6].map.address === C && q[6].destinations[0].format === 1035 && q[6].hdr === 2 && q[6].sensitivity === 1536 && q[6].exposures.join() === '7,8' && q[6].step === 9 && q[6].blacks.join('|') === '1,2,3,4|5,6,7,8'
    && q[6].gains.join('|') === '128,129,130,131|132,133,134,135' && q[6].codes.join() === '11,12', `kind 6: ${JSON.stringify(q[6])}`);
  ok(addrs(q[9].sources) === `${A},${B},${C}` && q[9].work === 0x100 && q[9].outputs.join() === '512,768' && q[9].op === 4 && q[9].sensitivity === 1536 && q[9].hdr === 1, `kind 9: ${JSON.stringify(q[9])}`);
  ok(addrs(q[11].sources) === `${A},${B}` && addrs(q[11].destinations) === `${C}` && q[11].weights.join() === '2048,1024' && q[11].blacks.join() === '1021,1022,1023', `kind 11: ${JSON.stringify(q[11])}`);
  const noise = (x) => [x.output, x.work.address, x.work.bytes, x.black, x.gains, x.shading[0], x.shading[63], x.sensitivity, x.correction, x.hdr, x.pixel_shift, x.handheld, x.live_bulb, x.low_noise, x.shading_cancel, x.chain, x.pass, x.result].flat().join();
  const want = [B, C, 0x1800000, 1, 2, 3, 4, 264, 225, 128, 129, 100, 163, 1536, 256, 1, 2, 3, 4, 5, 6, 0, 2, 1032].join();
  ok(noise(q[18]) === want, `kind 18: ${noise(q[18])}`);
  const long = make(296, 18); long.w(20, A); long.h(36, 1034, 5360, 5208, 3912); long.w(96, B, 0, 0, 0, C, 0, 0x1800000); long.b.set(one[18].b.subarray(108, 252), 132); long.b.set(one[18].b.subarray(252, 272), 276);
  const l = decodeRequest(long.read, AT, 296);
  ok(noise(l) === want && l.bytes === 296 && l.sources[0].address === A && l.sources[0].format === 1034 && l.sources[0].height === 3912, `kind 18 of E146 and E147: ${noise(l)}`);
  long.w(100, 1); ok(refuses(() => decodeRequest(long.read, AT, 296), /\+100 0x1\b.*over 32 bits/), 'control: an address over 32 bits is refused');
  ok(refuses(() => decodeRequest(one[1].read, AT, 296), /of kind 1: only the kinds 18 are read/) && refuses(() => decodeRequest(one[18].read, AT, 280), /of 280 bytes: only 272 and 296/), 'control: another kind of the bodies with the longer one, and another length, are refused');
  ok(Object.entries(one).every(([k, r]) => { try { decodeRequest((a, n) => r.b.slice(0, Math.min(n, r.b.length - 1)), AT); return false; } catch (e) { return e instanceof RequestError && e.message.includes(`${REQUEST_BYTES[k] - 1} of its ${REQUEST_BYTES[k]} bytes`); } }), 'control: each kind a byte short is refused');
  return t;
}

// rawnr.mjs on a frame of 20 x 6 pixels in a memory of its own
export function rawNoiseUnits() {
  const t = tester(), { ok } = t, w = 20, h = 6, base = 0xb8000000, mem = new Uint8Array(0x4000), S = 0, O = 0x1000, P = 0x2000, sp = 128;
  const bus = { span: (a, n) => a >= base && a - base + n <= mem.length, read: (a, b) => b.set(mem.subarray(a - base, a - base + b.length)), write: (a, b) => mem.set(b, a - base) };
  const px = Array.from({ length: h }, (_, y) => Uint16Array.from({ length: w }, (_, x) => (x === 0 ? 0 : x === 1 ? 4095 : 200 + 37 * x + 101 * y)));
  px.forEach((row, y) => packRow(row, mem.subarray(S + y * sp, S + y * sp + 32)));
  const words = (o = {}) => { const m = { 0x00: 0x301, 0x04: w, 0x08: h, 0x1c: (base + S) / 16, 0x2c: (base + O) / 16, 0x34: 8, 0x38: 8, 0x44: 8, 0x5c: 0x7d7, 0x80: 1 << 16 | 0, 0x84: 0, 0xa0: 0, 0xb4: 0, ...o }; return (k) => (m[k] ?? 0) >>> 0; };
  const obs = (a, b, c, d) => ({ 0x80: (b << 16 | a) >>> 0, 0x84: (d << 16 | c) >>> 0 }), go = (o) => { const r = noiseRun(words(o), bus); if (typeof r === 'string') return r; r.run(); return r.rec; };
  const rows = (at) => Array.from({ length: h }, (_, y) => { const a = new Uint16Array(w); unpackRow(mem.subarray(at + y * sp, at + y * sp + 32), a); return a; });
  const same = { ...obs(1024, 1024, 1024, 1024), 0xb4: 1024 << 16 };
  const c = go(same);
  ok(c.copy && c.mode === 1 && c.pass === 0 && c.black === 1024 && rows(O).join('|') === px.join('|'), `four equal levels: the frame as it is: ${JSON.stringify(c)}`);
  const ob = [1020, 1024, 1032, 1016], uneven = { ...obs(...ob), 0xb4: 1032 << 16 };
  const moved = px.map((row, y) => row.map((v, x) => Math.min(4095, Math.max(0, Math.floor((Math.min(16383, Math.max(0, 4 * v - ob[2 * (y & 1) + (x & 1)] + 1032)) + 2) / 4)))));
  const m = go({ ...uneven, 0x00: 0x302 });
  ok(!m.copy && m.mode === 2 && rows(O).join('|') === moved.join('|') && rows(O)[0][0] === 3 && rows(O)[0][1] === 4095, `four levels brought to the largest, cut at 0 and 4095: ${rows(O)[0].slice(0, 6)} for ${moved[0].slice(0, 6)}`);
  mem.fill(0, O, P);
  const first = go({ ...uneven, 0x00: 0x304, 0x2c: (base + P) / 16, 0xa0: 1032 }), second = go({ 0x00: 0x302, 0x1c: (base + P) / 16, 0x34: 8, 0x5c: 0x7dc });
  ok(first.pass === 1 && second.pass === 2 && rows(O).join('|') === moved.join('|'), `two passes give the frame one pass gives: ${JSON.stringify([first, second])}`);
  ok((words({ 0x00: CHAINED | 0x301 })(0) & CHAINED) !== 0, 'a step of the chain is told by bit 28');
  const no = [[{ ...same, 0x00: 0x300 }, /the mode 0 /], [{ ...same, 0x00: 0x303 }, /the mode 3 /], [{ ...same, 0x00: 0x101 }, /the Bayer phase 1/], [{ ...same, 0x5c: 0x9d9 }, /a source of the format code 9/], [{ ...same, 0x5c: 0xad7 }, /an output of the format code 10 from 7/],
    [{ ...uneven, 0x5c: 0xada }, /in a frame of 14 bits/], [{ ...same, 0x00: 0x304, 0x5c: 0xcda }, /the first of two passes over a source of the format code 10/], [{ 0x00: 0x302, 0x5c: 0xadc }, /the second of two passes into the format code 10/], [{ ...same, 0x30: 1 }, /a second output/],
    [{ ...same, 0x04: 19 }, /19 x 6 pixels/], [{ ...same, 0x44: 16 }, /rows of 128 and 256 bytes/], [{ ...same, 0x1c: 0x100 }, /source's 6 rows .* not on the bus/], [{ ...same, 0x2c: (base + 0x3f00) / 16 }, /output's 6 rows .* not on the bus/], [{ ...same, 0x2c: (base + S + 256) / 16 }, /lies over the source/], [{ ...obs(0x4000, 0, 0, 0) }, /the black levels 16384/]];
  const said = no.map(([o, re]) => { const r = noiseRun(words(o), bus); return typeof r === 'string' && re.test(r) ? null : `${re}: ${JSON.stringify(r?.rec ?? r)}`; }).filter(Boolean);
  ok(said.length === 0, `control: each refused by its name: ${said.join('; ')}`);
  return t;
}

export async function watchSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  if (NO_DISPATCH.includes(MODEL)) {
    const { SessionRefused } = await import('../host/session.mjs');
    let e = null;
    try { (await openSession({ model: MODEL, nvram: 'off', camapp: '3', imageRequests: true, say: () => {} })).close(); } catch (x) { e = x; }
    ok(e instanceof SessionRefused && NO_PROBE.test(e.message) && e.message.includes(MODEL), `${MODEL}: --image-requests refused before the boot: ${e?.stack}`);
    return t;
  }
  const WIDE = ['E143', 'E146', 'E147'].includes(MODEL);
  const TOKENS = WIDE ? ['wait:300', 'menu', 'wait:300'] : ['wait:1500', 's1:down', 'wait:500', 's2:down', 'wait:900', 's2:up', 's1:up', 'wait:1500', 'play', 'wait:1000'];
  const run = async (imageRequests) => { const s = await openSession({ model: MODEL, nvram: 'off', camapp: '3', imageRequests, say: () => {} }), recs = [s.first, ...s.run(TOKENS)]; return { recs, sum: s.close() }; };
  const on = await run(true), off = await run(false), list = on.recs.flatMap((r) => r.image_requests ?? []), of = (n) => list.filter((q) => q.e143 === n);
  const strip = (x) => { const { image_requests: _l, ...rest } = x; return JSON.stringify(rest); };
  ok(on.sum.ok && on.recs.every((r) => Array.isArray(r.image_requests)) && list.length > 0, `${MODEL}: the requests of each step: ${JSON.stringify(on.recs.map((r) => r.image_requests?.map((q) => q.kind)))} ${JSON.stringify(on.sum.failed)}`);
  if (!WIDE) ok(of(14).length > 0 && list.every((q) => q.kind === q.e143 + 1 && q.repeat === null) && of(14).every((q) => q.name === KINDS[14][0]), `${MODEL}: PLAY's fills are its kind 15, E143's 14: ${JSON.stringify(list)}`);
  else ok([14, 10, 3].every((n) => of(n).length > 0) && of(10).every((q) => q.name === KINDS[10][0] && /^0x[0-9a-f]{8}$/.test(q.source) && q.source !== '0x00000000' && q.repeat === null && q.lab_ns > 0), `${MODEL}: a fill, the menu's JPEG decoded, and scaled: ${JSON.stringify(list.slice(0, 4))}`);
  // (but for the scheduler's slices: the probe's place ends one, the instructions and the lab time are the same)
  const same = (x) => JSON.stringify(x, (k, v) => (k === 'slices' ? undefined : v));
  ok(off.recs.every((r) => !('image_requests' in r)) && on.recs.map(strip).join() === off.recs.map(strip).join() && same(on.sum) === same(off.sum), `${MODEL}: without it the same session: ${on.recs.map(strip).join().slice(0, 500)} | ${off.recs.map(strip).join().slice(0, 500)}`);
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { rules: kindRules, requests: requestKinds, noise: rawNoiseUnits, session: watchSession }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts), none = which.find((k) => !parts[k]);
  if (none) { console.error(`test_imgkinds.mjs: ${none}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which) {
    const r = await parts[k]();
    console.log(`the image library's requests, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
