// Functions and words the cross-build map placed wrongly on some body, now placed by a rule of src/fw/facts.mjs:
//   - the kernel's mutex lock and unlock (E148's were another function's and the flag wait's).
// Each rule on every body whose main block is unpacked, and the committed table (src/fw/ports.mjs), against the places
// read without the rules: a byte scan of the expanded images for E143's instructions (X), those of the bodies named
// above in the disassembly (D). The controls change E143's image in memory.
//   node emu/test/test_ruleplaces.mjs
import fs from 'node:fs';
import path from 'node:path';
import { kernelMutex } from '../src/fw/facts.mjs';
import { expandImage } from '../src/fw/expand.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { PORTS } from '../src/fw/ports.mjs';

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
};
// [the key of PLACES, E143's address, what it is, the rule: (image, at) -> address]
const RULES = [
  ['loc', 0x500112F2, "the mutex lock", (img) => kernelMutex(img).loc],
  ['unl', 0x500168FB, "the mutex unlock", (img) => kernelMutex(img).unl],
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
  return { checks, bad, not_run };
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
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = rulePlaceTests();
  console.log(`rule places: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  r.not_run.forEach(([x, why]) => console.log('   NOT RUN', x, why));
  process.exit(r.bad.length ? 1 : 0);
}
