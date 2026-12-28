// The reader of the IS driver's record in a picture's maker note, tag 0x1600 (refs/isnote.mjs, bin/isnote.mjs;
// docs/hle-gaps/4.7.md 4.7.73), on files made here, no firmware:
//   isnoteUnits    an ordinary record's words at their places (E143's version 15, E146's 13), in a JPEG and in an ORF;
//                  a tripod's eight frames and a handheld one's twelve and sixteen; the tool's print and exit codes.
//                  The notes on what a writer leaves out: the lens's own stabiliser's fields (ordinary, handheld), the
//                  panning data (version 15 alone); a tripod's record has none. Refused by name: another version, a handheld record of a body whose count is not known, a record cut
//                  short, a file of another kind; a file without the tag has none
// A lab picture's own record is in test_ismcu.mjs isMcuOptics. Run alone: node emu/test/test_isnote.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isRecord, readIsRecord } from '../refs/isnote.mjs';

const TOOL = fileURLToPath(new URL('../bin/isnote.mjs', import.meta.url));
// a TIFF block: IFD0 {Model, Exif}, the Exif IFD {MakerNote}, the note's IFD {FocusInfo}, FocusInfo {tag}
function tiff(model, record, { tag = 0x1600, head = 'OM SYSTEM\0\0\0II\x04\0', magic = 'II*\0' } = {}) {
  const b = new Uint8Array(400 + record.length), v = new DataView(b.buffer), str = (at, s) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0); });
  const ifd = (at, rows) => { v.setUint16(at, rows.length, true); rows.forEach(([t, type, n, val], i) => { const e = at + 2 + 12 * i; v.setUint16(e, t, true); v.setUint16(e + 2, type, true); v.setUint32(e + 4, n, true); v.setUint32(e + 8, val, true); }); };
  const NOTE = 200, FOCUS = 60, DATA = 100;
  str(0, magic); v.setUint32(4, 8, true);
  ifd(8, [[0x110, 2, model.length + 1, 60], [0x8769, 4, 1, 100]]);
  str(60, model);
  ifd(100, [[0x927C, 7, DATA + record.length, NOTE]]);
  str(NOTE, head);
  ifd(NOTE + head.length, [[0x2050, 13, 1, FOCUS]]);
  ifd(NOTE + FOCUS, [[0x0301, 3, 1, 7], [tag, 7, record.length, DATA]]);
  b.set(record, NOTE + DATA);
  return b;
}
function jpeg(t) {
  const n = t.length + 8;
  return Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE1, n >> 8, n & 0xFF, 0x45, 0x78, 0x69, 0x66, 0, 0, ...t, 0xFF, 0xDA, 0, 2, 0xFF, 0xD9]);
}

export function isnoteUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
  const rec = (version, set) => { const b = new Uint8Array(1024), v = new DataView(b.buffer); b[0] = version; set(b, (at, x) => v.setUint16(at, x, true)); return b; };
  const field = (list, name) => list.find(([n]) => n === name)?.[1];
  // the places are the disassembly's, by hand: +8 the focal length in 1/32 mm, +10 the magnification, +68 a byte, so
  // that START_Y is at 69, +111, +167, and the last at 197
  const words = [['SUB_CPU_FW_VER', 1], ['OPT_PARAM', 8], ['OBJ_MAG', 10], ['ANALOG_POWER_TIME', 13], ['ACC_THERMISTOR', 18], ['ZERO_YAW', 26], ['MOVE_STEP_MAX_YAW', 56], ['START_Y', 69],
    ['STAB_MIN_Y', 81], ['MAX_DEFLECTION_Y', 93], ['STAB_REM_COR_R_ABS_MAX', 109], ['SHIFT_MODE', 111], ['ANG_VEL_YAW', 141], ['HPF_RESET_TIME_ROLL', 164], ['PAN_TV', 167], ['B_IS_CONT', 169], ['L_IS_EXIF0', 177], ['L_IS_EXIF11', 197]];
  const ordinary = (version) => rec(version, (b, put) => { words.forEach(([, at], i) => put(at, 0x8100 + i)); b[3] = 5; b[68] = 9; b[176] = 200; });
  for (const [version, model, file] of [[15, 'OM-1', (t) => jpeg(t)], [13, 'OM-3', (t) => t]]) {
    const r = isRecord(file(tiff(model, ordinary(version), { magic: 'IIRO' }))), x = r && readIsRecord(r.bytes, r.model);
    ok(r?.model === model && r.bytes.length === 1024 && x.version === version && x.kind === 'ordinary' && x.fields.length === 107 - 0 && words.every(([n], i) => field(x.fields, n) === 0x8100 + i)
      && field(x.fields, 'ANTI_SHAKE_MODE') === 5 && field(x.fields, 'INITIAL_MODE') === 9 && field(x.fields, 'OFFSET_PITCH') === 200, `an ordinary record of version ${version}: ${r?.model}, ${x?.fields.length} fields, ${words.filter(([n], i) => field(x?.fields ?? [], n) !== 0x8100 + i)}`);
  }
  // what the writer leaves out without a stabiliser record of the lens's own: from B_IS_CONT on (the word behind PAN_TV),
  // and in a handheld record each frame's L_* and the tail; without panning data, version 15 alone
  const noted = (x) => [/PAN_STATUS/, /from B_IS_CONT on \(RATIO_\*, OFFSET_\*, L_IS_EXIF\*\)/, /L_\* of each frame and those behind the last frame \(B_IS_CONT, RATIO_\*, OFFSET_\*\)/].map((re) => x.notes.filter((n) => re.test(n)).length).join('');
  const notes = [[15, 'OM-1'], [13, 'OM-3'], [7, 'OM-1'], [12, 'OM-1MarkII'], [6, 'OM-1'], [11, 'OM-3']].map(([v, m]) => noted(readIsRecord(rec(v, () => {}), m)));
  ok(notes.join() === '110,010,001,001,000,000', `the notes on what the camera left out, by version: ${notes}`);
  for (const version of [6, 11]) {
    const x = readIsRecord(rec(version, (b, put) => { put(6, 77); for (let f = 0; f < 8; f++) { put(12 + 16 * f + 4, 100 + f); b[12 + 16 * f + 15] = 256 - f; } }));
    ok(x.kind === 'tripod' && field(x.fields, 'HALL_GAIN_Y') === 77 && x.frames.length === 8 && x.frames.every((v, f) => field(v, 'START_Y') === 100 + f && field(v, 'MIN_DEFLECTION_X2') === (f ? -f : 0)), `a tripod's record of version ${version}: ${JSON.stringify(x.frames[1])}`);
  }
  const hand = (version, n) => rec(version, (b, put) => { for (let f = 0; f < n; f++) { put(12 + 52 * f + 18, 300 + f); put(12 + 52 * f + 36, f); put(12 + 52 * f + 38, 1); b[12 + 52 * f + 51] = 255; } put(12 + 52 * n, 4242); b[12 + 52 * n + 7] = 3; });
  for (const [version, model, n] of [[7, 'OM-1', 12], [12, 'OM-1MarkII', 12], [7, 'OM-5', 16]]) {
    const x = readIsRecord(hand(version, n), model);
    ok(x.kind === 'handheld' && x.frames.length === n && x.frames.every((v, f) => field(v, 'STAB_REM_COR_X') === 300 + f && field(v, 'L_IS_STATUS') === 0x10000 + f && field(v, 'L_MIN_DEFLECTION_Y') === -1) && field(x.tail, 'B_IS_CONT') === 4242 && field(x.tail, 'OFFSET_PITCH') === 3,
      `a handheld record of version ${version} on ${model}: ${x.frames.length} frames, ${JSON.stringify(x.tail)}`);
  }
  ok(/version 14 is not/.test(thrown(() => readIsRecord(rec(14, () => {})))), 'refused: another version');
  ok(/"OM-5MarkII" is not known/.test(thrown(() => readIsRecord(hand(7, 12), 'OM-5MarkII'))), 'refused: a handheld record whose count is not known');
  ok(/lies outside the record's 192 bytes/.test(thrown(() => readIsRecord(ordinary(15).subarray(0, 192)))), 'refused: a record cut short');
  ok(/neither a JPEG nor an ORF/.test(thrown(() => isRecord(new Uint8Array(64)))), 'refused: another file');
  const t = tiff('OM-1', ordinary(15));
  new DataView(t.buffer).setUint32(200 + 60 + 2 + 12 + 8, 0x7000, true);
  ok(/tag 0x1600 lies outside/.test(thrown(() => isRecord(jpeg(t)))), 'refused: a tag that points out of the file');
  ok(isRecord(jpeg(tiff('OM-1', ordinary(15), { tag: 0x1601 }))) === null && isRecord(jpeg(tiff('X', ordinary(15), { head: 'ANOTHER MAKER\0\0\0' }))) === null, 'a file without the tag, or of another maker, has none');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isnote-'));
  try {
    const at = path.join(dir, 'a.jpg'), none = path.join(dir, 'b.jpg'), run = (...a) => spawnSync(process.execPath, [TOOL, ...a], { encoding: 'utf8' });
    fs.writeFileSync(at, jpeg(tiff('OM-1', rec(15, (b, put) => { put(8, 800); put(10, 6); put(69, 65526); }))));
    fs.writeFileSync(none, jpeg(tiff('OM-1', ordinary(15), { tag: 0x1601 })));
    const one = run(at), two = run(none), use = run();
    ok(one.status === 0 && /OM-1, version 15, an ordinary picture/.test(one.stdout) && /OPT_PARAM \/ 32: 25 mm/.test(one.stdout) && /START_Y 65526 \(-10\)/.test(one.stdout) && /note: the fields from B_IS_CONT on/.test(one.stdout), `the tool: ${one.status}, ${one.stdout.slice(0, 200)}${one.stderr}`);
    ok(two.status === 1 && /no maker note with the tag/.test(two.stderr) && use.status === 2 && fs.readdirSync(dir).length === 2, `the tool on a file without it ${two.status}, on none ${use.status}, and nothing written`);
  } finally { fs.rmSync(dir, { recursive: true }); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = isnoteUnits();
  r.bad.forEach((x) => console.log(`  FAIL ${x}`));
  console.log(`isnote: ${r.checks - r.bad.length}/${r.checks}`);
  process.exit(r.bad.length ? 1 : 0);
}
