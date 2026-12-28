// Functions and words the cross-build map placed wrongly on some body, now placed by a rule of src/fw/facts.mjs:
//   - the kernel's mutex lock and unlock (E148's were another function's and the flag wait's);
//   - the font attribute table's word (E148's was the word before it);
//   - the menu's setting write and the GUI's paint question (E148's and E145's were other methods of the class);
//   - the setting write (E144's, E139's and E134's was the step to the next value);
//   - UI_IN's code entry (six bodies' was the reader before it, E118's and E120's nowhere).
// Each rule on every body whose main block is unpacked, and the committed table (src/fw/ports.mjs), against the places
// read without the rules: a byte scan of the expanded images for E143's instructions (X), those of the bodies named
// above in the disassembly (D). The controls change E143's image in memory. Then bin/xto.mjs, which answers the table's
// place where the map has another (it reads the map from emu/out/port, which bin/port.mjs writes), and says where the
// port found no place (xtoUnits, on a made-up map).
//   node emu/test/test_ruleplaces.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { kernelMutex, fontAttrs, apiMethods, settingSet, uiInject } from '../src/fw/facts.mjs';
import { expandImage } from '../src/fw/expand.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { KEPT, PORTS, SAME } from '../src/fw/ports.mjs';
import { notRun } from './testrun.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const hx = (v) => (typeof v === 'number' ? `0x${v.toString(16)}` : String(v));
const PLACES = {
  // the mutex lock
  loc: {
    E143: 0x500112F2, E146: 0x500112F2, E147: 0x500112F2, E144: 0x50016EC3, E148: 0x50016EC3, E139: 0x50016EC3,
    E134: 0x500170E7, E137: 0x50016EC3, E142: 0x50017D36, E140: 0x50017D36, E125: 0x50016FB7, E145: 0x5001701D,
    E133: 0x50017FB7, E130: 0x50017FB7, E129: 0x50017FB7, E132: 0x50017FB7, E118: 0x50017A29, E122: 0x50017A29,
    E120: 0x50017A29,
  },
  // the mutex unlock
  unl: {
    E143: 0x500168FB, E146: 0x500168FB, E147: 0x500168FB, E144: 0x500174AF, E148: 0x500174AF, E139: 0x500174AF,
    E134: 0x50017595, E137: 0x500174AF, E142: 0x50018322, E140: 0x50018322, E125: 0x50017617, E145: 0x50017609,
    E133: 0x50018617, E130: 0x50018617, E129: 0x50018617, E132: 0x50018617, E118: 0x50018015, E122: 0x50018015,
    E120: 0x50018015,
  },
  // the font attribute table's word
  attrs: {
    E143: 0x62B3E3BC, E146: 0x62B965F4, E147: 0x62B8FAE4, E144: 0x62319E18, E148: 0x62353F44, E139: 0x6233F498,
    E134: 0x6253F55C, E137: 0x6230E238, E142: 0x6246AE60, E140: 0x62469508, E125: 0x62462290, E145: 0x61EF58D8,
    E133: 0x628288B8, E130: 0x6285FDD8, E129: 0x62829BE8, E132: 0x62832374, E118: 0x6198A564, E122: 0x61A8E6C0,
    E120: 0x618C883C,
  },
  // the menu's setting write
  write: {
    E143: 0x50B4F28B, E146: 0x50B5B5DA, E147: 0x50B667FF, E144: 0x508CEBD8, E148: 0x508CEC33, E139: 0x508886AD,
    E134: 0x508A07E1, E137: 0x5082C9A5, E142: 0x507DA109, E140: 0x507D37C0, E125: 0x50816150, E145: 0x50731534,
    E133: 0x50765197, E130: 0x50773EEF, E129: 0x506FEC5B, E132: 0x506FFCFB, E118: 0x50724D81, E122: 0x50715393,
    E120: 0x506D1196,
  },
  // the GUI's paint question
  draw: {
    E143: 0x50B3DCCA, E146: 0x50B49C2C, E147: 0x50B54ED7, E144: 0x508BD560, E148: 0x508BD678, E139: 0x508772C6,
    E134: 0x5088F62B, E137: 0x5081D227, E142: 0x507C8E9F, E140: 0x507C2782, E125: 0x508050E6, E145: 0x5071F836,
    E133: 0x50754CA7, E130: 0x50763D90, E129: 0x506EE533, E132: 0x506EF1ED, E118: 0x50715AFF, E122: 0x50705FBE,
    E120: 0x506C1F14,
  },
  // the setting write
  setting: {
    E143: 0x503C49B4, E146: 0x503C51E7, E147: 0x503CF0FA, E144: 0x502AEE19, E148: 0x502AED56, E139: 0x502A968E,
    E134: 0x502C4428, E137: 0x502A3F28, E142: 0x5028F870, E140: 0x5029F859, E125: 0x502B95EB, E145: 0x5028E27C,
    E133: 0x5029BA56, E130: 0x502AC1E1, E129: 0x5027CE42, E132: 0x5027D20C, E118: 0x5028190A, E122: 0x50298D8C,
    E120: 0x50277EB0,
  },
  // UI_IN's code entry
  inject: {
    E143: 0x5014C12E, E146: 0x5014FE8F, E147: 0x50157246, E144: 0x5010F962, E148: 0x50110098, E139: 0x50110A4D,
    E134: 0x50109CB4, E137: 0x500FF307, E142: 0x500F69CD, E140: 0x500F6A07, E125: 0x500FF829, E145: 0x50108E91,
    E133: 0x500F43AD, E130: 0x500FB340, E129: 0x500F5B67, E132: 0x500F5B23, E118: 0x50167640, E122: 0x50178019,
    E120: 0x5015E35B,
  },
};
// [the key of PLACES, E143's address, what it is, the rule: (image, at) -> address]
const RULES = [
  ['loc', 0x500112F2, "the mutex lock", (img) => kernelMutex(img).loc],
  ['unl', 0x500168FB, "the mutex unlock", (img) => kernelMutex(img).unl],
  ['attrs', 0x62B3E3BC, "the font attribute table's word", fontAttrs],
  ['write', 0x50B4F28B, "the menu's setting write", (img) => apiMethods(img).write],
  ['draw', 0x50B3DCCA, "the GUI's paint question", (img) => apiMethods(img).draw],
  ['setting', 0x503C49B4, "the setting write", (img, at) => settingSet(img, at(0x503C49AB))],
  ['inject', 0x5014C12E, "UI_IN's code entry", uiInject],
];

export function rulePlaceTests() {
  const bad = [], not_run = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const image = (code) => {
    const m = MODELS[code], file = path.join(REPO, romPath(m));
    return fs.existsSync(file) ? expandImage(new Uint8Array(fs.readFileSync(file)), { base: m.image_base, preload: [] }) : null;
  };
  for (const code of Object.keys(MODELS)) {
    const at = (v) => (code === 'E143' || PORTS[code][v] === undefined ? v : PORTS[code][v]), img = image(code);
    if (!img) not_run.push([`the placing rules on ${code}`, 'its main block is not unpacked']);
    for (const [key, e143, what, rule] of RULES) {
      const want = PLACES[key][code];
      ok(at(e143) === want, `${code}: src/fw/ports.mjs has ${what} at ${hx(at(e143))}, it is ${hx(want)}`);
      if (!img) continue;
      let got;
      try { got = rule(img, at); } catch (e) { got = e.message; }
      ok(got === want, `${code}: the rule reads ${what} at ${hx(got)}, it is ${hx(want)}`);
    }
  }
  const img = image('E143');
  if (img) controls(ok, img);
  if (fs.existsSync(path.join(REPO, 'emu/out/port/E144/rev.bin'))) {
    const r = spawnSync(process.execPath, [path.join(REPO, 'emu/bin/xto.mjs'), 'E144', '0x503c49b4', '0x500169d6'], { encoding: 'utf8' });
    const [set, flg] = r.stdout.split('\n');
    ok(/^0x503c49b4 E144 502aee19 \(src\/fw\/ports\.mjs; the map: 502aedfe/.test(set) && flg === '0x500169d6 E144 5001648e', `xto.mjs E144: ${r.stdout}${r.stderr}`);
  } else not_run.push(['bin/xto.mjs against the table', 'no emu/out/port/E144/rev.bin (node emu/bin/port.mjs E144)']);
  xtoUnits(ok);
  return { checks, bad, not_run };
}
// bin/xto.mjs on E144 in a copy with a made-up map, which pairs E143's 0x50000100 with 0x50000300, 0x50000200 with
// 0x50000380 and nothing else
function xtoUnits(ok) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-xto-')), T = PORTS.E144, hex = (v) => (v >>> 0).toString(16);
  try {
    for (const x of ['bin/xto.mjs', 'src/fw']) fs.cpSync(path.join(REPO, 'emu', x), path.join(root, 'emu', x), { recursive: true });
    fs.mkdirSync(path.join(root, 'emu/out/port/E144'), { recursive: true });
    const rev = new Int32Array(0x400).fill(-1);
    rev[0x300] = 0x100; rev[0x380] = 0x200;
    fs.writeFileSync(path.join(root, 'emu/out/port/E144/rev.bin'), rev);
    const kept = KEPT.E144[0], same = 0x5000F000, a = MODELS.E143.image_base, b = MODELS.E144.image_base, NONE = "no place in E144's build (src/fw/ports.mjs";
    for (const [what, v, want] of [
      ['a run-time address the table has', 0x60E48E60, `E144 ${hex(T[0x60E48E60])} (src/fw/ports.mjs; the map: unpaired)`],
      ['one the table has in disassembly notation', 0x503C49B4 - 0x50000000 + a, `E144 ${hex(T[0x503C49B4] - 0x50000000 + b)} (src/fw/ports.mjs; the map: unpaired)`],
      ['one the port found no place for', 0x5000010B, `${NONE}; the map: 5000030b, paired at -0xb)`],
      ["one kept at E143's", kept, `${NONE}, which keeps E143's address; the map: unpaired)`],
      ["one the port left at E143's value", same, `E144 ${hex(same)} (src/fw/ports.mjs; the map: unpaired)`],
      ['control: one the lab does not name', 0x50000101, 'E144 50000301 (paired at -0x1)'],
    ]) {
      const r = spawnSync(process.execPath, [path.join(root, 'emu/bin/xto.mjs'), 'E144', hx(v)], { encoding: 'utf8' });
      ok(r.stdout === `${hx(v)} ${want}\n`, `xto.mjs E144, ${what}: ${r.stdout}${r.stderr.slice(-300)}, want ${want}`);
    }
    ok(T[0x5000010B] === null && T[kept] === undefined && SAME.E144.includes(same) && !KEPT.E144.includes(same) && T[0x50000101] === undefined, 'the made-up map: the addresses are not what they stand for');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
// the controls, on E143's image: changed(rows, f) is f of a copy with the bytes of rows ([address, byte]) changed, or
// its refusal; copy(from, n, to) the rows that copy n bytes
function controls(ok, img) {
  const changed = (rows, f) => {
    const m = img.slice();
    for (const [a, b] of rows) m[a - 0x50000000] = b;
    try { return f(m); } catch (e) { return e.message; }
  };
  const copy = (from, n, to = 0x50000100) => [...Array(n).keys()].map((k) => [to + k, img[from - 0x50000000 + k]]);
  const { loc, unl } = PLACES;
  ok(changed([[loc.E143 + 17, 0x14]], (m) => kernelMutex(m).loc) === null, 'a lock that tests another context byte is not found');
  ok(/2 mutex unlocks/.test(changed(copy(unl.E143, 0x20), kernelMutex)), 'two unlocks are refused');
  const ALLOC = 0x510BE93C;
  ok(changed([[ALLOC + 5, 12]], fontAttrs) === undefined && /2 allocations/.test(changed(copy(ALLOC, 0x20), fontAttrs)), 'an allocation of 12 bytes a font is not the table, two of 24 are refused');
  const { write, draw } = PLACES, WRITE_ID = write.E143 + 0x1C + 2, DRAW_ID = draw.E143 + 0x11 + 2;
  ok(changed([[WRITE_ID, 0x35]], (m) => apiMethods(m).write) === undefined, 'a method that sends the id 0x10235 (E148 0x508cf4b8) is not the write');
  ok(/2 methods send/.test(changed([[DRAW_ID, 0x02], [DRAW_ID + 1, 0x02]], apiMethods)), 'two methods that send 0x10202 are refused');
  ok(settingSet(img, 0x503C49B4) === undefined && settingSet(img, 0x503C49AB - 9) === undefined, 'a wrapper before or after the getter is not taken for it');
  const LOOP = 0x5014C109;
  ok(changed([[LOOP + 4, 0x02]], uiInject) === undefined && /want one/.test(changed(copy(LOOP, 0x10), uiInject)), "a loop over another code is not the mode dial's, two are refused");
  ok(/makes a call/.test(changed([...copy(0x5014C12B, 3, 0x5014C12E), ...copy(0x5014C12B, 3, 0x5014C131)], uiInject)), 'two functions after the loop that call nothing are refused');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = rulePlaceTests();
  console.log(`rule places: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  r.not_run.forEach(([x, why]) => notRun(x, why));
  process.exit(r.bad.length ? 1 : 0);
}
