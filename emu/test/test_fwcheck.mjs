// The camera's own verdict on an update file: the firmware's updater runs its validation natively on a .BIN put in lab
// DRAM (docs/firmware-container.md; analysis/oly-fw-analysis/README.md 2.2 and 7). It says what the updater's code
// answers to the file's bytes. It says nothing about finding and reading the file on a card, the flash write, or
// whether the result boots: no flash, no sub-CPU and no camera is behind it.
//
// The function (E143 0x5103565f, notation; D, and X for each row below): a0 the file in memory, d0 its size, a1 a result
// record or 0, d1 the mode: 0 validate, then write (an SD card's request), 1 write without validating (the USB route,
// after a request in mode 2), 2 validate only. The update service calls it (jump table 0x612bcd18, request types 0, 1, 2,
// 3, 4, 10, 14, 15, 16, 18). In the order it runs:
//   the splitter 0x5012a71a: rows {start, load address, body length + 64} from the heads' lengths alone, at most 32. It
//     compares no type and refuses only a 32nd block that overruns the file (0x3321, answered as 0x3322); blocks after
//     the 32nd are not seen;
//   then for each block, in file order, the first error ending it:
//   1. byte 0x15 of the head is 1: descrambled in place (0x5103496d), refused when body + 64 is not a multiple of 16 or
//      not over 64 (0x3201);
//   2. the first five words of head and tail agree (0x510348eb, 0x3202): type, model, pad, load address, length,
//      version. The kind (0x14) and what follows are not compared;
//   3. the u32 sum over head, body and tail is 0 (0x5012a6a0). A wrong sum is 0x3210 / 0x3211 / 0x3212 / 0x3213 for type
//      letter A / E / L / F, else 0x3203. A block of kind 0x10 (a boot loader's) leaves the head out, and its error takes
//      a body byte for the letter;
//   4. type letter E: the type starts with 'O' (0x3202), the model is the body's own (0x1430; 0x3202; E146 takes
//      E143's 0x1430 beside its own 0x1460, its 0x51042188, X), and the kind picks the block's slot, a later block of
//      the same kind replacing the earlier; an unknown kind is only printed.
//      Other letters have their own rows; an unknown letter is only printed.
// It compares no version, no load address and no list of blocks that must be there: the tests below show each accepted.
// The load address is where it writes the block, so --bin says of a file it takes where the heads differ from the
// release's (src/fw/identify.mjs releaseDiffs); the exit status stays the updater's.
//
// Harness, beside src/lab/hle.mjs's own (this test's, not a session's): the kernel's prints are recorded, and its cache
// flush returns at once (the lab has no caches; K-CFLUSH of src/lab/menu.mjs answers only its listed callers). The
// interrupt lock around the flush runs natively. The file lies where the SD updater loads it, 0xa5530000 (E143
// 0x51034abd).
//   fwcheckUnits    (firmware-free) the packer against olyfw.mjs, olyfw.mjs's and --main's refusal of a head and tail that
//                   differ, the validator's rule on made-up code
//   fwcheckSession  (OM_EMU_MODEL=E143, E146 or E147) made-up small files, one per check, and with the model's .BIN the
//                   stock file; on E143 also the no-op repack (the same bytes), the ND128 candidate built here from
//                   artifacts/nd128/manifest.json, and mode 0 up to its first write. (With --quick E142, E144 and E148
//                   give the same answers, and E122 all but two: it does not know kind 0x10, and type XE is 0x0001; X
//                   2026-12-23, not in bin/test.mjs)
//   node emu/test/test_fwcheck.mjs [--units] [--session] [--quick] [--bin FILE]
//     --quick     without the whole files (22 s of CPU each)
//     --bin FILE  only this: the validator's answer to a .BIN of the user's, for OM_EMU_MODEL's camera; exit status 0
//                 only where its checks pass and it takes a block; 1 for an error code, an empty file, a file with no
//                 block it knows and one its code stops on
import fs from 'node:fs';
import path from 'node:path';
import * as F from '../src/fw/olyfw.mjs';
import { callAt } from '../src/fw/facts.mjs';
import { mainFilePatches } from '../src/fw/patch.mjs';
import { releaseDiffs, releaseHead } from '../src/fw/identify.mjs';
import { BIN_BLOCKS } from '../src/fw/binblocks.mjs';
import { notRun } from './testrun.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const h4 = (v) => `0x${(v >>> 0).toString(16).padStart(4, '0')}`;
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;
const same = (a, b) => a.length === b.length && Buffer.compare(a, b) === 0;
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

// ---- the packer: olyfw.mjs's inverse ------------------------------------------------------------------------------
// descramble's inverse, whole groups only
export function scramble(src) {
  if (src.length % 16) throw new Error(`scramble: ${src.length} bytes, not whole groups of 16`);
  const out = new Uint8Array(src.length);
  for (let g = 0; g < src.length; g += 16) for (let k = 0; k < 16; k++) out[g + F.PERM[k]] = src[g + k] ^ 0xff;
  return out;
}
// A block from its 32 head bytes (a stock block's, or makeHead's) and its descrambled body: the tail is the head with the
// checksum that makes the sum 0. edit(tail) changes tail bytes first, so its change is summed too. headless: the sum
// without the head (kind 0x10's)
export function packBlock(head, body, { edit = null, headless = false } = {}) {
  const tail = head.slice();
  if (edit) edit(tail);
  const dv = new DataView(tail.buffer);
  dv.setUint32(28, 0, true);
  dv.setUint32(28, -((headless ? 0 : F.sum32(head)) + F.sum32(body) + F.sum32(tail)) >>> 0, true);
  return cat(head, head[0x15] === 1 ? scramble(body) : body, tail);
}
export function makeHead({ typ = 'OE', model, load = 0x50000000, len, ver = 0x1900, kind = 0, scrambled = 1 }) {
  const h = new Uint8Array(32), dv = new DataView(h.buffer);
  h[0] = typ.charCodeAt(0); h[1] = typ.charCodeAt(1);
  dv.setUint16(2, model, false); dv.setUint32(8, load, true); dv.setUint32(12, len, true); dv.setUint16(16, ver, true);
  h[0x14] = kind; h[0x15] = scrambled;
  return h;
}
// n made-up bytes (never the firmware's)
export function noise(n, seed = 1) {
  const out = new Uint8Array(n);
  for (let i = 0, s = seed >>> 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; out[i] = s >>> 24; }
  return out;
}

// ---- the validator's place in a main code block ---------------------------------------------------------------------
// The splitter ends in `mov 0x3321,d0; bra +3; clr d0; ret` once in a block (X, all 33 unpacked bodies). Its one caller
// that answers 0x3322 (`mov 0x3322,d0` within 0x30 bytes of the call) is the validator, whose entry is the one call
// target after a return or a jmp in the 0x80 bytes before that call. img: the run-time image (E139, E144 and E148 hold
// this code compressed). {entry, site, splitter} as body offsets; throws on none or two
export function validatorOf(img) {
  const one = (list, what) => { if (list.length !== 1) throw new Error(`validatorOf: ${list.length} ${what}, want 1`); return list[0]; };
  const at = (o, pat) => pat.every((x, i) => img[o + i] === x), ends = [];
  for (let o = img.indexOf(0x2c); o >= 0; o = img.indexOf(0x2c, o + 1)) if (at(o, [0x2c, 0x21, 0x33, 0xca, 0x03, 0x00]) && (img[o + 6] === 0xdf || img[o + 6] === 0xde)) ends.push(o);
  const end = one(ends, 'ends of a splitter'), sites = [], targets = new Set();
  const calls = (visit) => { for (const op of [0xdd, 0xcd]) for (let o = img.indexOf(op); o >= 0; o = img.indexOf(op, o + 1)) { const c = callAt(img, o); if (c) visit(o, c); } };
  calls((o, c) => {
    if (c.to >= end || c.to < end - 0x80) return;
    for (let p = o + c.len; p < o + 0x30; p++) if (at(p, [0x2c, 0x22, 0x33])) { sites.push({ site: o, splitter: c.to }); return; }
  });
  const { site, splitter } = one(sites, 'callers of the splitter that answer 0x3322');
  calls((o, c) => { if (c.to <= site && c.to > site - 0x80 && [0xdf, 0xde, 0xcc].includes(img[c.to - 3])) targets.add(c.to); });
  return { entry: one([...targets], 'call targets before the splitter\'s call'), site, splitter };
}

// ---- firmware-free ------------------------------------------------------------------------------------------------
export async function fwcheckUnits() {
  const t = tester(), { bad, ok } = t;
  const verdict = async (u8) => {
    try {
      const { blocks, end } = await F.walk((o, n) => u8.subarray(o, o + n), u8.length);
      for (const b of blocks) if (!F.decodeBlock(u8.subarray(b.off, b.off + 64 + b.len), b).cksum_ok) return 'sum';
      return end === u8.length ? 'ok' : 'end';
    } catch (e) { return e instanceof F.ContainerRefused ? e.message : `${e.name}: ${e.message}`; }
  };
  const body = noise(256), head = makeHead({ model: 0x1430, len: 256 }), good = packBlock(head, body);
  ok(same(F.descramble(scramble(body)), body) && !same(scramble(body), body), 'scramble is descramble\'s inverse');
  ok(await verdict(good) === 'ok' && same(F.decodeBlock(good, { off: 0, ...F.parseHead(good) }).data, body), `a packed block reads back: ${await verdict(good)}`);
  { const b = good.slice(); b[40] ^= 1; ok(await verdict(b) === 'sum', 'a changed body byte: the sum'); }
  // a tail field that differs with the sum made 0 again: refused, at each of the 28 bytes; the checksum word is free
  for (let i = 0; i < F.ENDS_SAME; i++) {
    const v = await verdict(packBlock(head, body, { edit: (x) => { x[i] ^= 0x40; } }));
    ok(/^block at 0x00000000: its head and tail differ at byte 0x/.test(v) && v.includes(`byte 0x${i.toString(16).padStart(2, '0')} `), `tail byte ${i} changed: ${v}`);
  }
  // --main's resource block (src/fw/patch.mjs): a tail that differs is a named refusal there, the same block whole is not
  const main = noise(256, 5), whole = (o) => cat(packBlock(makeHead({ model: 0x1430, len: 256 }), main), packBlock(makeHead({ model: 0x1430, len: 256, kind: 1 }), body, o));
  const taken = (u8) => {
    const id = { kind: 'container', status: 'modified', model: 'EX', main, blocks: 2, checksum_ok: true, reason: 'made up' };
    try { return mainFilePatches(noise(256, 6), u8, 'X.BIN', id, 'EX', { res: body, layout: { resource: { off: 320, len: 256 } } }).length; } catch (e) { return `${e.name}: ${e.message}`; }
  };
  ok(taken(whole({})) >= 1, `--main's file with whole blocks: ${taken(whole({}))}`);
  ok(/^PatchRefused: X\.BIN: its resource block at 0x00000140: its head and tail differ at byte 0x10 /.test(taken(whole({ edit: (x) => { x[16] ^= 1; } }))), `--main's resource block with another tail: ${taken(whole({ edit: (x) => { x[16] ^= 1; } }))}`);
  // --bin's remarks on a file the updater takes (a made-up answer here): none for the release's blocks, one for each
  // thing it does not check; none where it answers an error, whose reason comes first
  const blocksOf = (edit = {}, drop = []) => cat(...BIN_BLOCKS.E143.filter(([f]) => !drop.includes(f)).map(([f, load]) => packBlock(makeHead({ model: 0x1430, len: 256, kind: f & 0xff, load, ...(edit[f] ?? {}) }), body)));
  const said = (u8, code = 0) => { const a = binAnswer({ verdict: () => ({ code, prints: ['USR Gets'] }) }, 'E143', 'X.BIN', u8); return { code: a.code, warn: a.text.split('\n').filter((l) => /WARNING, not checked by the updater: /.test(l)).map((l) => l.replace(/^.*updater: /, '')) }; };
  for (const [what, u8, res] of [['the release\'s heads', blocksOf(), []],
    ['another load address', blocksOf({ 0x0100: { load: 0x41ec0000 } }), [/^the head of its block of flags 0x0100 gives the load address 0x41ec0000, the release's 0x50000000: the camera's updater writes the block where its head says$/]],
    ['a block missing', blocksOf({}, [0x0106]), [/^its 5 block\(s\) are of flags 0x0100, 0x0101, 0x010e, 0x0102, 0x0107, the release's 6 of 0x0100, 0x0101, 0x0106, /]],
    ['another version', blocksOf({ 0x0100: { ver: 0x1745 } }), [/^its main code block's version field is 0x1745, the release's 0x1900$/]]]) {
    const a = said(u8);
    ok(a.code === 0 && a.warn.length === res.length && res.every((re, i) => re.test(a.warn[i])), `--bin's warnings, ${what}: ${JSON.stringify(a)}`);
  }
  { const a = said(blocksOf({ 0x0100: { load: 0x41ec0000 } }), 0x3211); ok(a.code === 1 && a.warn.length === 0, `--bin's warnings, a file the updater refuses: ${JSON.stringify(a)}`); }
  // the rule on made-up code: a splitter, its caller, and a caller of that; none and two are refused
  const code = () => {
    const c = new Uint8Array(0x400).fill(0xcb), call = (o, to) => { c[o] = 0xcd; c[o + 1] = (to - o) & 0xff; c[o + 2] = ((to - o) >> 8) & 0xff; };
    c.set([0x2c, 0x21, 0x33, 0xca, 0x03, 0x00, 0xdf, 0xf0, 0x1c], 0x140);
    c.set([0xdf, 0, 0], 0x1fd); call(0x230, 0x100); c.set([0x2c, 0x22, 0x33], 0x240); call(0x300, 0x200); call(0x320, 0x100);
    return c;
  };
  const rule = (c) => { try { return JSON.stringify(validatorOf(c)); } catch (e) { return e.message; } };
  ok(rule(code()) === JSON.stringify({ entry: 0x200, site: 0x230, splitter: 0x100 }), `the rule: ${rule(code())}`);
  { const c = code(); c[0x241] = 0; ok(/0 callers of the splitter/.test(rule(c)), `without 0x3322: ${rule(c)}`); }
  { const c = code(); c.set(c.subarray(0x140, 0x149), 0x380); ok(/2 ends of a splitter/.test(rule(c)), `two splitters: ${rule(c)}`); }
  return { bad, checks: t.checks };
}

// ---- on the firmware ----------------------------------------------------------------------------------------------
const LOAD = 0xa5530000;
// A lab on the model's stock image with the validator found in it: verdict(file, opts) -> {code, prints, insns, writes}.
// mode: d1; writes: {address: name}, functions answered 0 and recorded (the updater's writers, for mode 0); stop: an
// address the run ends at, with the registers there in at
export async function openChecker() {
  const { HLE, runtime, BASE, SAVED } = await import('../src/lab/hle.mjs');
  const { PRINTS } = await import('../src/lab/rtos.mjs');
  const { K_CFLUSH } = await import('../src/lab/menu.mjs');
  const { labEnv, loadImage } = await import('../checks/lib/env.mjs');
  class CheckLab extends HLE {}
  CheckLab.INSN_LIMIT = 0;                                          // a whole file is 1.5 billion instructions
  const at = validatorOf(loadImage()), entry = BASE + at.entry;
  const lab = new CheckLab(labEnv());
  lab.install_base_stubs();
  let prints = [], log = [];
  for (const [address, name] of PRINTS) {
    lab.hook(address, (h, r) => {
      let s = '';
      for (let p = r.a0; ; p++) { const c = h.sim.read(p, 1)[0]; if (!c) break; s += String.fromCharCode(c); }
      prints.push(s.trim());
      h.finish(r);
    }, name);
  }
  lab.hook(K_CFLUSH, (h, r) => h.finish(r), 'the kernel\'s cache flush');
  const verdict = (file, { mode = 2, size = file.length, writes = null, stop = null, d3 = SAVED.d3 } = {}) => {
    prints = []; log = [];
    for (const [a, name] of Object.entries(writes ?? {})) lab.hook(Number(a), (h, r) => { log.push({ name, a0: r.a0, a1: r.a1, d0: r.d0 }); h.finish(r, { d0: 0 }); }, name);
    lab.sim.m.dbgWrite(LOAD, file);
    const r = lab.call(entry, { a0: LOAD, d0: size, a1: 0, d1: mode, d3, insns: 0 }, null, null, 5000, stop === null ? null : new Set([runtime(stop)]));
    for (const a of Object.keys(writes ?? {})) lab.hooks.delete(runtime(Number(a)));
    const stopped = stop !== null && r.pc === runtime(stop);
    // what follows the file must not be this file's at the next, shorter one
    lab.sim.m.dbgWrite(LOAD, new Uint8Array(Math.min(file.length, 0x10000)));
    return { code: stopped ? null : r.d0 & 0xffff, prints, insns: r.insns >>> 0, writes: log, at: stopped ? r : null };
  };
  return { verdict, entry, close: () => lab.close() };
}

// What the heads of a file the updater takes say that the model's release does not: phrases, none for the release's. The
// main block's version field is one (E-M1-Miii's builder writes its test builds' numbers there on purpose)
export function headRemarks(model, u8) {
  const walked = F.walkBytes(u8), out = releaseDiffs(walked, u8.length, model), main = walked.blocks.find((b) => b.typ === 'OE' && b.flags === 0x0100), rel = releaseHead(model);
  if (main && main.ver !== rel.ver) out.push(`its main code block's version field is ${h4(main.ver)}, the release's ${h4(rel.ver)}`);
  return out;
}
// --bin: what is said of the user's file, {text, code (the exit status)}. The splitter gives an empty file no block, so
// the validator finds nothing wrong with it: refused here, not passed on. Bytes that are no blocks can fill the
// validator's rows (d3 0, as for 32 blocks in fwcheckSession) or stop its code (0xff bytes: a length past the memory)
export function binAnswer(C, model, name, u8) {
  if (u8.length === 0) return { text: `${name}: refused: the file is empty`, code: 1 };
  let r;
  try { r = C.verdict(u8, { d3: 0 }); } catch (e) {
    if (e instanceof TypeError || e instanceof ReferenceError) throw e;     // a bug, not the firmware's stop
    return { text: `${name}: no answer: ${model}'s updater stops on it: ${e.message.split('\n')[0].slice(0, 300)}`, code: 1 };
  }
  // a file of zeros is 32 blocks of length 0 of no known type to it: each sum is 0, and an unknown type is only printed
  const took = r.prints.some((l) => / Gets\b/.test(l)), prints = [...new Set(r.prints)];
  const what = r.code ? '' : took ? ' (its checks pass; the flash write and the boot are not run)' : ', but it took none of the blocks for one it writes (no "Gets" line)';
  const unchecked = r.code || !took ? [] : headRemarks(model, u8).map((x) => `WARNING, not checked by the updater: ${x}`);
  return { text: `${name}: ${model}'s updater answers ${h4(r.code)}${what}\n   ${[...prints, ...unchecked].join('\n   ')}`, code: r.code || !took ? 1 : 0 };
}

// The model's .BIN: its pinned place, else $OM_FW_DIR's; null when it is not here
async function binOf(info) {
  const { binPin } = await import('../host/blobs.mjs');
  const pin = binPin(info), dir = process.env.OM_FW_DIR;
  const file = [pin && path.join(REPO, pin.rel), dir && path.join(path.resolve(REPO, dir), info.bin), dir && path.resolve(dir, info.bin)].find((f) => f && fs.existsSync(f));
  return { file: file ?? null, sha256: pin?.sha256 ?? null };
}

export async function fwcheckSession({ quick = false } = {}) {
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { sha256, readPatched, ND128_MANIFEST } = await import('../checks/lib/env.mjs');
  const t = tester(), { bad, ok } = t, not_run = [], notes = [];
  const C = await openChecker();
  const check = (cond, what) => ok(cond, `${MODEL}: ${what}`);
  const model = parseInt(releaseHead(MODEL).model, 16);
  const olyfw = (u8) => {                                           // our reader on the same bytes
    try {
      const { blocks, end } = F.walkBytes(u8);
      return end === u8.length && blocks.length > 0 && blocks.every((b) => F.decodeBlock(u8.subarray(b.off, b.off + 64 + b.len), b).cksum_ok);
    } catch (e) { if (e instanceof F.ContainerRefused) return false; throw e; }
  };
  const body = noise(1024, 7);
  const block = (o = {}, p = {}) => packBlock(makeHead({ model, len: (o.body ?? body).length, ...o }), o.body ?? body, p);
  const flip = (u8, at) => { const b = u8.slice(); b[at] ^= 1; return b; };
  // want: the firmware's answer; ours: whether olyfw.mjs reads the file; print: a line the firmware printed
  const row = (what, file, want, ours, { print = null, no = null, ...opts } = {}) => {
    let r;
    try { r = C.verdict(file, opts); } catch (e) { check(false, `${what}: ${e.name}: ${e.message.slice(0, 200)}`); return null; }
    check(r.code === want, `${what}: the updater answers ${r.code === null ? 'nothing' : h4(r.code)}, want ${h4(want)} (${r.prints.join(' | ')})`);
    check(olyfw(file) === ours, `${what}: olyfw.mjs ${ours ? 'refuses' : 'reads'} it`);
    if (print) check(r.prints.some((l) => l.includes(print)), `${what}: "${print}" not printed (${r.prints.join(' | ')})`);
    if (no) check(!r.prints.some((l) => l.includes(no)), `${what}: "${no}" printed`);
    return r;
  };
  try {
    const good = block();
    row('a good main block', good, 0, true, { print: 'USR Gets' });
    row('the same, not scrambled', block({ scrambled: 0 }), 0, true, { print: 'USR Gets', no: 'DeSecramble' });
    // 1. the descrambler's length
    row('an empty body', block({ body: new Uint8Array(0) }), 0x3201, true);
    { const b = new Uint8Array(64 + 24); b.set(makeHead({ model, len: 24 })); b.set(b.subarray(0, 32), 56); row('a body of 24 bytes', b, 0x3201, false); }
    // 2. head against tail, the sum made 0 again
    for (const [i, what] of [[2, 'model'], [4, 'pad'], [8, 'load address'], [12, 'length'], [16, 'version']]) {
      row(`a tail with another ${what}`, block({}, { edit: (x) => { x[i] ^= 1; } }), 0x3202, false);
    }
    row('a tail with another kind (not compared by the camera)', block({}, { edit: (x) => { x[0x14] ^= 1; } }), 0, false, { print: 'USR Gets' });
    row('a tail with another last pad (not compared by the camera)', block({}, { edit: (x) => { x[0x18] ^= 1; } }), 0, false);
    // 3. the sum, by the type letter
    for (const [typ, want] of [['OA', 0x3210], ['OE', 0x3211], ['OL', 0x3212], ['OF', 0x3213], ['OM', 0x3203]]) row(`type ${typ} with a wrong sum`, flip(block({ typ }), 100), want, false);
    row('a wrong checksum word', flip(good, good.length - 4), 0x3211, false);
    row('kind 0x10 summed without its head', block({ kind: 0x10 }, { headless: true }), 0, false, { print: 'BOOT Gets' });
    // (the letter for its error is then read 32 bytes on, in the body: 0x3203 unless that byte is one of the four)
    row('kind 0x10 summed with its head', block({ kind: 0x10 }), 0x3203, true);
    // 4. type and model: the sum comes first
    row('type XE', block({ typ: 'XE' }), 0x3202, false, { print: 'OLY or O jya Nai' });
    row('another body\'s model', block({ model: model + 0x10 }), 0x3202, true);
    for (const m of [0x1420, 0x1430, 0x1440, 0x1450, 0x1460, 0x1470, 0x1480]) {   // E146 takes the E143's blocks too
      row(`model ${h4(m)}`, block({ model: m }), m === model || (MODEL === 'E146' && m === 0x1430) ? 0 : 0x3202, true);
    }
    row('another body\'s model and a wrong sum', flip(block({ model: model + 0x10 }), 100), 0x3211, false);
    // a later block is checked as the first is
    row('two blocks', cat(good, block({ kind: 1 })), 0, true, { print: 'OSD Gets' });
    row('a wrong sum in the second block', cat(good, flip(block({ kind: 1 }), 100)), 0x3211, false, { print: 'USR Gets', no: 'OSD Gets' });
    row('a file cut in its second block', cat(good, block({ kind: 1 })).subarray(0, 2 * good.length - 64), 0x3202, false);
    // 32 rows fill the validator's array, and the splitter's end mark (a size of 0 in the next row) lands on the saved d3
    // of its caller, which comes back 0 (X): these two calls start with d3 0. A 33rd block is neither checked nor written
    const many = (n) => cat(...Array.from({ length: n }, () => good));
    row('32 blocks and a cut in the last', many(32).subarray(0, 32 * good.length - 64), 0x3322, false, { print: 'SEARCH_ERROR', d3: 0 });
    row('a wrong sum in the 33rd block', flip(many(33), 33 * good.length - 100), 0, false, { d3: 0 });
    // what it does not check: each is taken
    row('another version', block({ ver: 0x0001 }), 0, true, { print: 'USR Gets' });
    row('another load address', block({ load: 0x12340000 }), 0, true, { print: 'USR Gets' });
    row('no main block', block({ kind: 1 }), 0, true, { no: 'USR Gets' });
    row('the main block twice', cat(good, good), 0, true);
    row('an unknown kind', block({ kind: 0x0f }), 0, true, { print: 'NO_KIND_ERROR' });
    row('an unknown type letter', block({ typ: 'OX' }), 0, false, { print: 'USER_NASHI!' });

    // the vendor's file whole, and the repacks of it
    const { file, sha256: pin } = await binOf(MODEL_INFO);
    if (quick) notes.push('whole files not run (--quick)');
    else if (!file) not_run.push([`${MODEL}'s stock file and its repacks`, `${MODEL_INFO.bin} is not in fw/ nor $OM_FW_DIR`]);
    else {
      const stock = new Uint8Array(fs.readFileSync(file)), { blocks, end } = F.walkBytes(stock);
      check(sha256(stock) === pin && end === stock.length, `${file} is the pinned release`);
      const cut = (b) => stock.subarray(b.off, b.off + 64 + b.len);
      const again = cat(...blocks.map((b) => packBlock(cut(b).slice(0, 32), F.decodeBlock(cut(b), b).data)));
      check(same(again, stock), 'the no-op repack is the vendor\'s file byte for byte');
      const r = row('the stock file, which is the no-op repack', again, 0, true, { print: 'USR Gets' });
      if (r) notes.push(`stock file ${stock.length} bytes, ${blocks.length} blocks: ${h4(r.code)} in ${r.insns} instructions`);
      if (MODEL === 'E143') {
        const m = JSON.parse(fs.readFileSync(ND128_MANIFEST, 'utf8')), nd = again;
        nd.set(packBlock(stock.slice(0, 32), readPatched()), 0);
        check(sha256(nd) === m.output_sha256, 'the ND128 candidate built here is the manifest\'s file');
        const q = row('the ND128 candidate', nd, 0, true, { print: 'USR Gets' });
        if (q) notes.push(`ND128 candidate ${nd.length} bytes: ${h4(q.code)} in ${q.insns} instructions`);
        // controls on the same file: the stock tail's checksum left in place, and one patched byte put back
        const main = nd.subarray(0, 64 + blocks[0].len), old = main.slice();
        old.set(cut(blocks[0]).subarray(main.length - 4), main.length - 4);
        row('the ND128 main block under the stock checksum', old, 0x3211, false);
        row('the ND128 main block with one bit changed', flip(main, 0x2d00f1 + 32), 0x3211, false);
      }
    }
    if (MODEL === 'E143') modeZero(C, check, block, good);
    // --bin's words for files that are no update at all (the 0xff file stops the firmware's code: last on this lab)
    for (const [what, u8, code, text] of [['a good block', good, 0, / answers 0x0000 \(its checks pass;/], ['an empty file', new Uint8Array(0), 1, /: refused: the file is empty$/],
      ['a file of zeros', new Uint8Array(0x100000), 1, / answers 0x0000, but it took none of the blocks/], ['a file of 0xff', new Uint8Array(0x200000).fill(0xff), 1, /: no answer: E\d+'s updater stops on it: /]]) {
      const a = binAnswer(C, MODEL, 'X.BIN', u8);
      check(a.code === code && text.test(a.text), `--bin, ${what}: ${a.code}, ${a.text.slice(0, 300)}`);
    }
  } finally { C.close(); }
  return { bad, checks: t.checks, not_run, notes };
}

// Mode 0 (the SD card's) on E143: a broken block stops it before any writer, a good file goes to the writers in the
// updater's own order, whatever the file's, each NAND block to its head's load address; the first flash call of a file
// with only the main block. Writers (D): the sub-CPU's 0x5103655b, the 'LUKE' part's 0x51036510, NAND 0x510363b3, whose
// flash call is 0x500022c2 with mode 0x10101 (0x51036494).
function modeZero(C, check, block, good) {
  const writes = { 0x5103655b: 'scpu', 0x51036510: 'luke', 0x510363b3: 'nand' };
  const loads = { 0: 0x50000000, 1: 0x41ec0000, 6: 0x458c0000, 0x0e: 0, 2: 0x4e1e0000, 7: 0x08000000 };       // the stock heads'
  const file = cat(...[0, 1, 6, 0x0e, 2, 7].map((kind) => block({ kind, load: loads[kind] })));
  const r = C.verdict(file, { mode: 0, writes });
  const got = r.writes.map((w) => (w.name === 'nand' ? h8(w.a1) : w.name)).join(' ');
  check(r.code === 0 && got === ['scpu', 'luke', ...[2, 6, 1, 0].map((k) => h8(loads[k]))].join(' '), `mode 0's writes in order: ${got} (${h4(r.code)})`);
  const broken = file.slice(); broken[broken.length - 100] ^= 1;
  const b = C.verdict(broken, { mode: 0, writes });
  check(b.code === 0x3211 && b.writes.length === 0, `mode 0 with a wrong sum in the last block: ${h4(b.code)}, ${b.writes.length} writes`);
  const s = C.verdict(good, { mode: 0, stop: 0x500022c2 });
  check(s.at !== null && s.at.a0 === LOAD && s.at.a1 === loads[0] && s.at.d0 === good.length && s.at.d1 === 0x10101,
    `the first flash call of a main-only file: ${s.at ? [s.at.a0, s.at.a1, s.at.d0, s.at.d1].map(h8).join(' ') : `none (${h4(s.code)})`}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const has = (o) => process.argv.includes(o), bin = process.argv.indexOf('--bin');
  if (bin >= 0) {
    const file = process.argv[bin + 1], C = await openChecker(), { MODEL } = await import('../src/fw/model.mjs');
    const a = binAnswer(C, MODEL, file, new Uint8Array(fs.readFileSync(file)));
    console.log(a.text);
    process.exit(a.code);
  }
  let failed = 0;
  if (has('--units') || !has('--session')) {
    const u = await fwcheckUnits();
    console.log(`update validator units: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    failed += u.bad.length;
  }
  if (has('--session') || !has('--units')) {
    const s = await fwcheckSession({ quick: has('--quick') });
    console.log(`update validator session: ${s.checks - s.bad.length}/${s.checks}`);
    [...s.bad, ...s.notes.map((x) => `note ${x}`)].forEach((x) => console.log('  ', x));
    s.not_run.forEach(([name, why]) => notRun(name, why));
    failed += s.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
