// The consumers of the live ND info {number, tv, step} (E143 0x62a4b1b0, written by 0x502d0302 at the call 0x50553f48)
// for step 7 (ND128, number 128), run by the call op on E143 and on E146, which has step 7 natively
// (analysis/nd128/README.md, "The ND info consumer behind 0x553f48"). Addresses are D, the values below X.
//   frames   iseq_nd's frame list (the still composite): store and read of a frame's bayer by index, 64 entries on
//            E143 and 128 on E146, 0x9c02 past the end with nothing written; the guard before a frame is added
//            (0x9c0a with the list full) and the one before the composite starts (1 to the list's length)
//   ring     iseq_ndlv's ring of past frames (live view): 960 entries on both, its length from the Tv's frame_max
//            table (960 at most), not from step
//   copies   the still set-up's copy of number to the exposure request and the EXIF block's number and stop value on
//            both, and the picture parameters' {tv, number, step} on E143 alone (E146's copy is not run): plain copies,
//            128 and 7 unchanged
//   gain     the level adjustment by step: E143 takes steps 6 and 7 as 5 (-960), E146 has -1152 and -1344
// The control: the same readings held to the other body's list length and gains must fail.
//   node emu/test/test_ndinfo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const EMU = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const le16 = (...v) => Buffer.from(Uint16Array.from(v).buffer).toString('hex');
const BAD_INDEX = 0x9c02, LIST_FULL = 0x9c0a;
export const BODIES = {
  E143: {
    limit: 64, ring: [0x506e9e46, 0xa3390dc4], gain: { 5: -960, 6: -960, 7: -960 }, adjust: 0x50483e82, stack: [],
    list: 0xa3390810, set: 0x5086754b, get: 0x508675a3, add: 0x50865f4b, exec: 0x50865ff8,
    request: [0x503aa97f, 0x503aac2d, 0x503aac43], picture: [0x503bc4fe, 0x503bc767, 0x503bc7a2], info: 3640, param: 40752,
    exif: [0x50866ce3, 0x50866d4d, 0x50866d6d], exifSp: 4, stop: 14612,
  },
  E146: {
    limit: 128, ring: [0x506ce491, 0xa33c3a34], gain: { 5: -960, 6: -1152, 7: -1344 }, adjust: 0x50475fc7, stack: [0],
    list: 0xa33c2cfc, set: 0x508810e6, get: 0x50881140, add: 0x5087fbdb, exec: 0x5087fc8c,
    request: [0x503aab66, 0x503aae14, 0x503aae2a], picture: null, info: 0, param: 40206,
    exif: [0x50880881, 0x508808ea, 0x5088090a], exifSp: 20, stop: 14264,
  },
};

// The calls for one body: [name, the call op's request].
function requests(b) {
  const q = [], full = { limit: 200000, restore: true };
  const frame = (i) => h8(b.list + 8 + 10 * i);
  for (const i of [63, 64, 127, 128]) {
    q.push([`set ${i}`, { fn: h8(b.set), regs: { d0: i, d1: 0x1234 }, mem: [[frame(i), '0000']], read: [[frame(i), 2]], ...full }]);
    q.push([`get ${i}`, { fn: h8(b.get), regs: { d0: i, a0: 'scratch' }, scratch: 16, mem: [[frame(i), '3412']], read: [['scratch', 2]], ...full }]);
  }
  for (const i of [959, 960]) q.push([`ring ${i}`, { fn: h8(b.ring[0]), regs: { d0: i, a0: 'scratch' }, scratch: 16,
    mem: [[h8(b.ring[1] + 10 * i), '3412']], read: [['scratch', 2]], ...full }]);
  // the start bayer at +4 (non-zero: a set is open), the count at +6; the request's kind byte 0 is the light list
  for (const n of [63, 64, 65, 127, 128, 129]) {
    for (const g of ['add', 'exec']) q.push([`${g} ${n}`, { fn: h8(b[g]), regs: { a0: 'scratch' }, scratch: 16, mem: [[h8(b.list + 4), le16(1, n)]], ...full }]);
  }
  for (const s of [5, 6, 7]) q.push([`gain ${s}`, { fn: h8(b.adjust), regs: { d0: 1280, d1: 1280, a0: 0, a1: s }, stack: b.stack, ...full }]);
  q.push(['gain 0', { fn: h8(b.adjust), regs: { d0: 1280, d1: 1280, a0: 0, a1: 0 }, stack: b.stack, ...full }]);
  // Slices: sp at the entry is the given sp less 4 (frame 0/0), so (N,sp) is the stack word (N-4)/4.
  const slice = ([fn, entry, stop]) => ({ fn: h8(fn), entry: h8(entry), stops: [h8(stop)], frame: [0, 0], sp: 'scratch+512', ...full });
  const words = (at) => { const s = Array(8).fill(0); for (const [n, v] of Object.entries(at)) s[(n - 4) / 4] = v; return s; };
  for (const s of [6, 7]) {
    const info = le16(1 << s, 0x155, s);
    // the exposure request: a2 the request, +20 and +44 its two targets; (16,sp) the ND block, its +32 the info
    q.push([`request ${s}`, { ...slice(b.request), scratch: 2048, regs: { a2: 'scratch+1024' }, stack: words({ 16: 'scratch+1280' }),
      mem: [['scratch+1312', info], ['scratch+1044', '=scratch+1536'], ['scratch+1068', '=scratch+1600']], read: [['scratch+1544', 2], ['scratch+1600', 2]] }]);
    if (b.picture) {
      q.push([`picture ${s}`, { ...slice(b.picture), scratch: 65536, stack: words({ 20: 'scratch+8192', 24: 'scratch+1024' }),
        mem: [[`scratch+${1024 + b.info}`, '01'], [`scratch+${1024 + b.info + 32}`, info]], read: [[`scratch+${8192 + b.param}`, 6]] }]);
    }
    q.push([`exif ${s}`, { ...slice(b.exif), scratch: 65536, regs: { a3: 'scratch+1024' }, stack: words({ [b.exifSp]: 'scratch+8192' }),
      mem: [[`scratch+${8192 + b.param}`, le16(0x155, 1 << s, s)]], read: [[`scratch+${8192 + 6140}`, 8], [`scratch+${8192 + b.stop}`, 1]] }]);
  }
  return q;
}

// What is wrong with a body's readings held to b: [] when they are b's.
export function judge(r, b) {
  const bad = [], want = (n, got, exp) => { if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push(`${n}: ${JSON.stringify(got)}, not ${JSON.stringify(exp)}`); };
  const d0 = (n) => Number(r[n]?.regs?.d0), reads = (n) => r[n]?.reads?.map((x) => x.hex);
  for (const i of [63, 64, 127, 128]) {
    const ok = i < b.limit;
    want(`set ${i}`, [d0(`set ${i}`), reads(`set ${i}`)], [ok ? 0 : BAD_INDEX, [ok ? '3412' : '0000']]);
    want(`get ${i}`, [d0(`get ${i}`), reads(`get ${i}`)], [ok ? 0 : BAD_INDEX, [ok ? '3412' : '0000']]);
  }
  for (const i of [959, 960]) want(`ring ${i}`, [d0(`ring ${i}`), reads(`ring ${i}`)], i < 960 ? [0, ['3412']] : [BAD_INDEX, ['0000']]);
  for (const n of [63, 64, 65, 127, 128, 129]) {
    want(`add with ${n} held`, d0(`add ${n}`), n < b.limit ? 0 : LIST_FULL);
    want(`exec of ${n}`, d0(`exec ${n}`), n <= b.limit ? 0 : LIST_FULL);
  }
  for (const s of [5, 6, 7]) want(`gain ${s}`, (d0(`gain ${s}`) - d0('gain 0')) << 16 >> 16, b.gain[s]);
  for (const s of [6, 7]) {
    const n = 1 << s, end = (k) => r[`${k} ${s}`]?.end;
    want(`request ${s}`, [end('request'), reads(`request ${s}`)], ['stop', [le16(n), le16(n)]]);
    if (b.picture) want(`picture ${s}`, [end('picture'), reads(`picture ${s}`)], ['stop', [le16(0x155, n, s)]]);
    want(`exif ${s}`, [end('exif'), reads(`exif ${s}`)], ['stop', ['03000000' + le16(n, 0), le16(s).slice(0, 2)]]);
  }
  return bad;
}

export function ndInfo() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`ND info: ${what}`); };
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-ndinfo-' + process.pid);
  try {
    for (const [model, b] of Object.entries(BODIES)) {
      const out = path.join(tmp, model), q = requests(b);
      fs.mkdirSync(out, { recursive: true });
      q.forEach(([, x], i) => fs.writeFileSync(path.join(out, `q${i}.json`), JSON.stringify(x)));
      const p = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', model, '--out', out, 'wait:500', ...q.map((_, i) => `call:@q${i}.json`)],
        { encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 26 });
      const steps = new Map((p.stdout ?? '').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } }).map((x) => [x.token, x]));
      const r = Object.fromEntries(q.map(([n], i) => [n, steps.get(`call:@q${i}.json`)]));
      ok(p.status === 0, `${model}: rc ${p.status} ${(p.stderr ?? '').slice(-600)}`);
      const wrong = judge(r, b);
      ok(wrong.length === 0, `${model}: ${wrong.join('; ')}`);
      const other = BODIES[model === 'E143' ? 'E146' : 'E143'], n = judge(r, { ...b, limit: other.limit, gain: other.gain }).length;
      // 64 and 127 for set and get; add of 64, 65, 127; exec of 65, 127, 128; gains 6 and 7
      ok(n === 12, `${model}, the control: ${n} readings differ under the other body's limits, not 12`);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { bad, checks };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = ndInfo();
  console.log(`ND info: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  if (r.bad.length) process.exitCode = 1;
}
