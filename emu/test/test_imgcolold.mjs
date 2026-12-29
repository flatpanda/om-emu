// The colour program of the older bodies' pipeline block (src/dev/imgcolold.mjs; docs/model-survey.md finding 223),
// firmware-free, in the words E144's driver writes for JPEG Edit's Black & White (X), on a picture of the test's own: the
// identity copies it, the chroma control puts its pair in every pair of pixels, a matrix (made up; its rows make 128)
// gives what R, G, B through it give, computed here from BT.601 apart from the model; a gray picture is unchanged by it.
// Refused: rows that do not make 128, both together, a stage's word changed or left out, the page without its mask.
//   node emu/test/test_imgcolold.mjs
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { ImgPipeOld, KINDS } from '../src/dev/imgpipeold.mjs';
import { PowerDomains, PD } from '../src/dev/pwrdom.mjs';
import { RUN_NS } from '../src/dev/imgpipe.mjs';
import { picture } from './test_imgpipe.mjs';

const ALL = 0xffffffff, SRC = 0xa2000000, DST = 0xa3000000, PITCH = 384, w = 160, h = 96;
const CFG = { base: 0x9F000000, codec: 0x99910000, irq: 148, irq_work: 149, irq_codec: 146 };
const ONE = [128, 0, 0, 0, 128, 0, 0, 0, 128], WARM = [150, -18, -4, -6, 138, -4, -10, -20, 158];
const half = (a, b) => ((b & 0xffff) << 16 | (a & 0xffff)) >>> 0, words = (m) => [[0x1090, half(m[0], m[1])], [0x1094, half(m[2], m[3])], [0x1098, half(m[4], m[5])], [0x109c, half(m[6], m[7])], [0x10a0, half(m[8], 0)]];
const round = (v) => Math.min(255, Math.max(0, Math.floor(v + 0.5 + 1e-9)));

export function imgcolOldUnits() {
  const bad = [], t = { checks: 0, said: '' };
  try { units(bad, t); } catch (e) { if (e !== BUS) throw e; t.checks++; bad.push(`stopped by a bus error: ${t.said}`); }
  return { bad, checks: t.checks };
}
function units(bad, t) {
  const ok = (c, what) => { t.checks++; if (!c) bad.push(what); };
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { intc, clock, bus } = m.devices;
  m.stderr = (s) => { t.said = s; };
  const p = m.devices.pwrdom ?? new PowerDomains(m, { base: 0x99F00000 }), u = m.devices.imgpipeold ?? new ImgPipeOld(m, clock, intc, bus, p, CFG);
  const wr = (o, v) => u.write(o, v >>> 0, 4, false), rd = (o) => u.read(o, 4, false);
  for (const [o, v] of [[PD.ask, 1], [PD.next, 1], [PD.go, 1]]) p.write(o, v, 4, false);
  p.read(PD.done, 4, false); p.write(PD.done, 1, 4, false); p.write(PD.run, 1, 4, false);
  const [py, pb, pr] = picture(w, h), rows = new Uint8Array(2 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { rows[2 * (y * w + x)] = py[y * w + x]; rows[2 * (y * w + x) + 1] = (x & 1 ? pr : pb)[y * w + (x & ~1)]; }
  const gray = rows.map((v, i) => (i & 1 ? 128 : v));
  const place = (r) => { for (let y = 0; y < h; y++) bus.write(SRC + y * PITCH, r.subarray(2 * w * y, 2 * w * (y + 1))); };
  const kind = (a, b) => KINDS.find((k) => k.a === a && k.b === b);
  const issue = ({ tint = 0, matrix = ONE, over = [], a = 0x3009 } = {}) => {
    wr(0x104, 0x100000); wr(0x10c, 0x100000); wr(0x11c, rd(0x11c) | 0x11); rd(0x11c);
    for (const [o, v] of [[0xdc, 0x18e], [0x004, a], [0x00c, 4], [0xe4, a === 0x3009 ? 0x80000409 : 0x80000401], [0xec, 0x400]]) wr(o, v);
    const put = new Map([...kind(0x3009, 4).fixed, [0x108c, tint], ...words(matrix), [0x26c, PITCH], [0x28c, 0], [0x30a4, PITCH], [0x30d0, 0x20], [0x9c70, 0], [0x9c74, 0], [0x9cd8, h << 16 | w], [0x9ce0, SRC], [0x9ce4, PITCH / 2 * h], [0x9cf0, DST], [0x9d18, 0],
      [0x9d20, -(w - 1) << 11], [0x9d24, -(h - 1) << 11], [0x9d28, h << 16 | w], [0x9d2c, h], [0x9d30, 0x400200], [0x9d34, (h - 1) << 16 | (w - 1)], ...over]);
    for (const [o, v] of put) if (v !== null) wr(o, v);
    wr(0x9c24, 0);
    for (let i = 0; i < 3369; i++) wr(0x10000 + 4 * i, i);
    for (const [o, v] of [[0xe0, 8], [0x1c, 4], [0x14, 0x3000], [0x7c, 0x2000], [0x14000, 2], [0x14004, ALL], [0x58, 0x800]]) wr(o, v);
  };
  const out = (o) => {
    bus.write(DST, new Uint8Array(PITCH * h).fill(0x5a));
    issue(o); clock.advance(clock.t + RUN_NS, false);
    ok(intc.line[148] === 1 && rd(0x70) === 0x2000 && !u.busy(), `${JSON.stringify(o)}: its end on IRQ 148`);
    wr(0x70, 0x2000); wr(0x7c, 0);
    const all = new Uint8Array(PITCH * h), got = new Uint8Array(2 * w * h);
    bus.read(DST, all);
    let beside = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < PITCH; x++) if (x < 2 * w) got[y * 2 * w + x] = all[y * PITCH + x]; else beside += all[y * PITCH + x] !== 0x5a;
    ok(beside === 0, `${JSON.stringify(o)}: ${beside} bytes beside the picture changed`);
    return got;
  };
  const differ = (a, b) => a.reduce((n, v, i) => n + (v !== b[i]), 0);
  place(rows);
  ok(differ(out(), rows) === 0 && u.colour_runs === 1 && u.matrix_runs === 0, 'the identity copies the picture');
  for (const [v, cb, cr] of [[0x808001, 128, 128], [0x8d7501, 117, 141]]) { const g = out({ tint: v }); ok(g.every((x, i) => x === (i & 1 ? (i & 2 ? cr : cb) : rows[i])), `the chroma control ${v.toString(16)}: every pair ${cb}, ${cr}, the luma the source's`); }
  // R, G, B of each pixel with its pair's chroma, through the matrix, and back
  const want = rows.slice(), K = [0.299, 0.587, 0.114], luma = (c) => c[0] * K[0] + c[1] * K[1] + c[2] * K[2];
  for (let i = 0; i < rows.length; i += 2) {
    const o = i & ~3, cb = rows[o + 1] - 128, cr = rows[o + 3] - 128, y = rows[i], rgb = [y + 1.402 * cr, y - (0.114 * 1.772 * cb + 0.299 * 1.402 * cr) / 0.587, y + 1.772 * cb];
    const to = [0, 3, 6].map((r) => (WARM[r] * rgb[0] + WARM[r + 1] * rgb[1] + WARM[r + 2] * rgb[2]) / 128), y2 = luma(to);
    want[i] = round(y2);
    if (i === o) { want[o + 1] = round(128 + (to[2] - y2) / 1.772); want[o + 3] = round(128 + (to[0] - y2) / 1.402); }
  }
  const got = out({ matrix: WARM });
  ok(differ(got, want) === 0 && differ(got, rows) > rows.length / 4 && u.matrix_runs === 1, `the matrix: ${differ(got, want)} bytes other than R, G, B through it give (${differ(got, rows)} other than the source's)`);
  place(gray);
  ok(differ(out({ matrix: WARM }), gray) === 0, 'the matrix leaves a gray picture as it is');
  const no = (what, o, re) => { t.said = ''; const n = u.runs; let r = false; try { issue(o); } catch (e) { if (e !== BUS) throw e; r = re.test(t.said); } ok(r && !u.busy() && u.runs === n, `${what} is refused: ${t.said || 'taken'}`); };
  no('a row that makes 129', { matrix: [129, ...ONE.slice(1)] }, /do not add up to 128/);
  no('the matrix with the chroma control', { tint: 0x808001, matrix: WARM }, /together with/);
  no('a chroma control of another form', { tint: 0x808003 }, /chroma control/);
  no('a stage\'s word changed', { over: [[0x1050, 1]] }, /\+0x1050/);
  no('a stage\'s word left out', { over: [[0x1050, null]] }, /\+0x1050 not written/);
  no('the page under the copy\'s masks', { a: 0x3001 }, /stage 7, which \+0x4 0x00003001 has off/);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { bad, checks } = imgcolOldUnits();
  console.log(`the older boards' colour program: ${checks - bad.length}/${checks}`);
  bad.forEach((x) => console.log(`  ${x}`));
  process.exit(bad.length ? 1 : 0);
}
