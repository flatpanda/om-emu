// Focus Stacking's arithmetic alone (docs/hle-gaps/4.3.md 4.3.123): the DSP's jobs 3 to 7 as functions
// (src/dev/focusdsp.mjs), the block search in EMS1's place (src/dev/ems1match.mjs) and the lab's scale
// (src/lab/focusrun.mjs rescale), on small planes made here, no firmware; and, of the user's own firmware, the programs
// of the jobs 3 to 7 on the lab's DSP core, whose bytes the functions are to give (E143, E146 and E147). The run
// through the firmware is test_focusbkt.mjs stack's. Usage: node test/test_focusdsp.mjs [unit|programs]
import * as F from '../src/dev/focusdsp.mjs';
import { searchOf, matchBlock, matchBlocks, nearestBlocks, REACH, KEPT, HEAD_BYTES, RECORD_BYTES } from '../src/dev/ems1match.mjs';
import { rescale, FocusRun } from '../src/lab/focusrun.mjs';
import { notRun } from './testrun.mjs';

const noise = (n, seed = 1, lo = 0, hi = 255) => { let s = seed; return Uint8Array.from({ length: n }, () => { s = Math.imul(s, 1103515245) + 12345 >>> 0; return lo + (s >>> 16) % (hi - lo + 1); }); };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export function focusDspUnit() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };

  // jobs 4 and 7: a level taken apart and put together again is the picture where the detail stays within a byte
  const w = 48, h = 32, pic = noise(w * h, 7, 96, 160), detail = new Uint8Array(w * h), half = new Uint8Array((w / 2) * (h / 2)), back = new Uint8Array(w * h);
  F.split(pic, w, w, h, { detail, half, outPitch: w, halfPitch: w / 2 });
  F.join(detail, w, half, w / 2, w, h, back, w);
  ok(same(back, pic), 'jobs 4 and 7: the round trip');
  ok(!same(detail, pic) && detail.some((v) => v !== 128), 'jobs 4: a detail');
  // a flat plane: halved it is the same, its detail 128
  const flat = new Uint8Array(w * h).fill(77);
  F.split(flat, w, w, h, { detail, half, outPitch: w, halfPitch: w / 2 });
  ok(half.every((v) => v === 77) && detail.every((v) => v === 128), 'job 4: a flat plane');
  // one bright sample at (8, 8): the weights 1 4 6 4 1 both ways over 256
  const dot = new Uint8Array(16 * 16), small = new Uint8Array(8 * 8);
  dot[8 * 16 + 8] = 255;
  F.halve(dot, 16, 16, 16, small, 8);
  ok(small[4 * 8 + 4] === (255 * 36 + 128) >> 8 && small[4 * 8 + 3] === (255 * 6 + 128) >> 8 && small[3 * 8 + 3] === (255 + 128) >> 8 && small[2 * 8 + 4] === 0, `job 4: the five weights ${small.subarray(27, 38)}`);
  // job 7's last run: the luma in the low bytes, Cb and Cr by turns in the high ones
  const out = new Uint8Array(2 * 16 * 16), cb = new Uint8Array(64).fill(90), cr = new Uint8Array(64).fill(170);
  F.join(new Uint8Array(256).fill(128), 16, new Uint8Array(64).fill(50), 8, 16, 16, out, 32, 2);
  F.joinChroma([cb, cr], 8, 16, 16, out, 32);
  ok([50, 90, 50, 170].every((v, i) => out[i] === v && out[15 * 32 + 28 + i] === v), `job 7, the last run: ${out.subarray(0, 4)}`);

  // job 5 on 8 x 8: a frame whose detail is larger in the left half alone
  {
    const d = Uint8Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? 128 - 60 : 128 + 10)), best = new Uint8Array(64).fill(20), mask = new Uint8Array(64).fill(128), weight = new Uint8Array(64);
    const low = { weight: new Uint8Array(16), mask: new Uint8Array(16).fill(128), pitch: 4 };
    F.weigh(d, 8, 8, 8, { best, mask, maskPitch: 8, weight, half: low });
    // (a place of the majority: x <= 3; the sum over 3 x 3 of those: 9, 9, 9, 6, 3, 0 across)
    const want = [9, 9, 9, 6, 3, 0, 0, 0].map((k) => (((k * 1820 + 64) >> 7) * 128 + 64) >> 7);
    ok(want.every((v, x) => [0, 3, 7].every((y) => weight[8 * y + x] === v)), `job 5: the weights ${weight.subarray(24, 32)}, not ${want}`);
    ok(want[0] === 128 && best.every((v, i) => v === (i % 8 < 4 ? 60 : 20)), `job 5: the best so far ${best.subarray(0, 8)}`);
    ok(low.weight[4] === 128 && low.weight[7] === 0, `job 5: the remainder's weights ${low.weight.subarray(4, 8)}`);
    // a mask of 0 keeps the picture there, and the best is taken all the same
    const again = new Uint8Array(64).fill(20), none = new Uint8Array(64);
    F.weigh(d, 8, 8, 8, { best: again, mask: none, maskPitch: 8, weight });
    ok(weight.every((v) => v === 0) && same(again, best), 'job 5 under a mask of 0');
    // control: no larger detail anywhere, no weight
    F.weigh(new Uint8Array(64).fill(128), 8, 8, 8, { best: again, mask, maskPitch: 8, weight });
    ok(weight.every((v) => v === 0), 'job 5 of a flat frame');
  }

  // job 6: 0 keeps, 128 takes, 64 is the middle
  {
    const stack = Uint8Array.from([10, 10, 10, 11]), frame = Uint8Array.from([200, 200, 200, 200]);
    F.blend(stack, frame, Uint8Array.from([0, 128, 64, 1]), 4, 4, 1);
    ok(stack.join() === `10,200,105,${(200 + 11 * 127 + 64) >> 7}`, `job 6: ${stack}`);
  }

  // job 3 on a small picture of the same form (the frame 256 larger each way)
  {
    const S = { sw: 1280 + 256, sh: 1088 + 256, w: 1280, h: 1088 }, src = noise(S.sw * S.sh, 3), field = new Uint8Array(8 * F.COLS * F.ROWS), v = new DataView(field.buffer), to = new Uint8Array(S.w * S.h);
    const shifted = (dx, dy) => { let n = 0; for (let y = 0; y < S.h; y += 7) for (let x = 0; x < S.w; x += 5) if (to[y * S.w + x] !== src[(y + 128 + dy) * S.sw + x + 128 + dx]) n++; return n; };
    const run = () => F.warpPlane(src, { pitch: S.sw, sw: S.sw, sh: S.sh }, F.warpBlocks(field, S), S.w, S.h, to, S.w);
    run();
    ok(shifted(0, 0) === 0, 'job 3: a field of 0 is the frame\'s middle');
    for (let k = 0; k < F.COLS * F.ROWS; k++) { v.setInt16(8 * k, 16 * 5, true); v.setInt16(8 * k + 2, -16 * 9, true); }
    run();
    ok(shifted(-9, 5) === 0, 'job 3: the first halfword down, the second right, in 1/16 pixel');
    ok(shifted(5, -9) > 1000, 'job 3, the control: not the other way round');
    for (let k = 0; k < F.COLS * F.ROWS; k++) { v.setInt16(8 * k, 7, true); v.setInt16(8 * k + 2, 8, true); }
    run();
    ok(shifted(1, 0) === 0, 'job 3: whole pixels, half of one rounded up');
    // the grid of the real sizes, as the setter has it (0x50426eae)
    const G = F.warpGrid({ sw: 4736, sh: 3616, w: 4480, h: 3360 });
    ok(G.across === 192 && G.below === 196 && G.x === 352 && G.y === 336, `job 3: the grid ${JSON.stringify(G)}`);
  }

  // the block search: a plane moved by (5, -3), and by half a pixel across
  {
    const W = 192, H = 160, ref = new Uint8Array(W * H), cur = new Uint8Array(W * H), raw = noise(300 * 300, 11), at = (x, y) => raw[(y + 60) * 300 + x + 60];
    // (smooth over 3 x 3, so that a fraction of a pixel has a meaning)
    const soft = (x, y) => { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += at(x + i, y + j); return s / 9; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { ref[y * W + x] = soft(x, y); cur[y * W + x] = soft(x - 5, y + 3); }
    const m = matchBlock(ref, cur, W, 64, 48);
    ok(Math.round(m.x / 256) === 5 && Math.round(m.y / 256) === -3 && Math.abs(m.x - 1280) < 40, `the search: ${m.x / 256}, ${m.y / 256}`);
    ok(m.list.length === KEPT && m.list[0].join() === '0,5,-3' && m.list.every(([c], k) => !k || c >= m.list[k - 1][0]), `the search: the candidates ${m.list.slice(0, 3).join(' ')}`);
    // the same list as a search without the early ends
    const all = [];
    for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) {
      let s = 0;
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) s += Math.abs(ref[(48 + y) * W + 64 + x] - cur[(48 + y + dy) * W + 64 + x + dx]);
      all.push([s, dx, dy]);
    }
    all.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
    ok(all.slice(0, KEPT).join(' ') === m.list.join(' '), 'the search: its candidates are the lowest of all, in order');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cur[y * W + x] = (soft(x, y) + soft(x - 1, y)) / 2;
    const p = matchBlock(ref, cur, W, 64, 48);
    ok(Math.abs(p.x - 128) < 32 && Math.abs(p.y) < 32, `the search, half a pixel: ${p.x} and ${p.y} of 256`);
    // the control: a scene of its own has no place there
    const other = matchBlock(ref, noise(W * H, 99), W, 64, 48);
    ok(other.list[0][0] > 20000 && m.list[KEPT - 1][0] > m.list[0][0], `the search in another scene: the least cost ${other.list[0][0]}`);

    // the runs against the plain search, every place by its pixels: noise, a plane moved, a slope, a flat plane and one with a
    // frame's noise; the bytes are the same, and where the picture has shapes few places' pixels are gone over (all of
    // them until 2026-12-28, which was half of the time of a stack's merge)
    {
      const G = { pitch: W, cols: 2, rows: 2, x: 34, y: 33, across: 58, below: 60 }, mask = (v, m) => v & m, flat = (seed) => noise(W * H, seed).map((v) => 90 + v % 5), slope = (k) => Uint8Array.from({ length: W * H }, (_, i) => (i % W) + k), moved = new Uint8Array(W * H), wide = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const big = (i, j) => raw[((j + 90) >> 3) * 300 + ((i + 90) >> 3)]; wide[y * W + x] = big(x, y); moved[y * W + x] = big(x + 12, y - 7); }
      const all = REACH * 2 + 1, plain = (a, b) => {
        const records = new Uint8Array(HEAD_BYTES + 4 * RECORD_BYTES), candidates = new Uint8Array(4 * KEPT * 8), near = new Uint8Array(HEAD_BYTES + 4 * RECORD_BYTES), [r, c, q] = [records, candidates, near].map((u) => new DataView(u.buffer));
        const fine = (l, o, h) => { const d = l - 2 * o + h; return d > 0 ? Math.max(-128, Math.min(128, Math.round(128 * (l - h) / d))) : 0; }, places = [];
        for (let n = 0; n < 4; n++) {
          const bx = G.x + (n & 1) * G.across, by = G.y + (n >> 1) * G.below, list = [];
          for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) {
            let s = 0;
            for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) s += Math.abs(a[(by + y) * W + bx + x] - b[(by + y + dy) * W + bx + x + dx]);
            list.push([s, dx, dy]);
          }
          const cost = (dx, dy) => (Math.abs(dx) > REACH || Math.abs(dy) > REACH ? null : list[(dy + REACH) * all + dx + REACH][0]), part = (l, o, h) => (l === null || h === null ? 0 : fine(l, o, h));
          const best = [...list].sort((u, v) => u[0] - v[0] || u[2] - v[2] || u[1] - v[1]).slice(0, KEPT), [o, x, y] = best[0], to = HEAD_BYTES + n * RECORD_BYTES;
          r.setUint32(to + 4, mask(256 * x + part(cost(x - 1, y), o, cost(x + 1, y)), 0x1ffff), true);
          r.setUint32(to + 8, mask(256 * y + part(cost(x, y - 1), o, cost(x, y + 1)), 0x1ffff), true);
          best.forEach(([v, i, j], k) => { const e = 8 * (n * KEPT + k); c.setUint32(e, (i & 127 | (j & 127) << 7 | v << 14) >>> 0, true); c.setUint32(e + 4, v >>> 18, true); });
          // A-EMS1-5: the nearest of the places no more than a quarter, or half a level a pixel, over the best
          const over = (v) => Math.max(1.25 * v, v + 512), level = cost(0, 0) <= 512 ? cost(0, 0) : o;
          const [own, i, j] = [...list].sort((u, v) => u[1] ** 2 + u[2] ** 2 - v[1] ** 2 - v[2] ** 2 || u[2] - v[2] || u[1] - v[1]).find(([v]) => v <= over(level)), by4 = [cost(i - 1, j), cost(i + 1, j), cost(i, j - 1), cost(i, j + 1)];
          const half = (l, h) => (l === null || h === null || Math.max(l, h) <= over(own) ? 0 : fine(l, own, h));
          places.push({ x: 256 * i + half(by4[0], by4[1]), y: 256 * j + half(by4[2], by4[3]), plain: by4.every((v) => (v ?? 0) <= over(own)), lost: own > 16384 });
        }
        const few = places.filter((p) => !p.plain && !p.lost).length < 16;
        places.forEach((p, n) => [p.lost || (p.plain && !few) ? 1 << 20 : 0, mask(p.x, 0x1ffff), mask(p.y, 0x1ffff)].forEach((v, k) => q.setUint32(HEAD_BYTES + n * RECORD_BYTES + 4 * k, v, true)));
        return { records, candidates, near };
      };
      const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
      for (const [name, a, b, most] of [['noise', noise(W * H, 21), noise(W * H, 22), 1], ['a plane moved', wide, moved, 0.25], ['a slope', slope(0), slope(3), 1], ['a flat plane', new Uint8Array(W * H).fill(90), new Uint8Array(W * H).fill(90), 1], ['a flat plane with noise', flat(23), flat(24), 1]]) {
        const P = plain(a, b), M = matchBlocks(a, b, G), share = M.compared / (4 * all * all);
        ok(same(M.records, P.records) && same(M.candidates, P.candidates), `the search, ${name}: its bytes are the plain search's`);
        ok(same(nearestBlocks(a, b, G), P.near), `the nearest places, ${name}: their bytes are the plain search's`);
        ok(share > 0 && share <= most, `the search, ${name}: ${(100 * share).toFixed(1)} percent of the places gone over, not ${100 * most} at most`);
      }
    }

    // the registers of the fine search and of the coarse one (X, E143), and the bytes the task reads
    const fine = { 0xc0: 0x3480460, 0x68: 0x18000, 0x6c: 0x18800, 0x78: 0xa40, 0x7c: 0x940, 0x90: 0x1011016, 0x260: 0xe25b90, 0x264: 0x1e33dd0, 0x270: 0x12, 0x280: 0xb3397e0, 0x284: 0xb33e100 };
    const J = searchOf((o) => fine[o] ?? 0);
    ok(J.skip === null && [J.w, J.h, J.pitch, J.cols, J.rows, J.x, J.y, J.across, J.below].join() === '1120,840,1152,22,16,40,36,48,49' && J.records === 0xb33e1000, `the registers: ${JSON.stringify(J)}`);
    ok(/a grid of/.test(searchOf(() => 0).skip) && /blocks from/.test(searchOf((o) => (o === 0x78 ? 0x40 : fine[o] ?? 0)).skip), 'the registers: another form is refused');
    const one = matchBlocks(ref, cur, { ...J, pitch: W, cols: 1, rows: 1, x: 64, y: 48 }), rv = new DataView(one.records.buffer), cv = new DataView(one.candidates.buffer);
    ok(one.records.length === HEAD_BYTES + RECORD_BYTES && rv.getUint32(HEAD_BYTES, true) === 0 && (rv.getUint32(HEAD_BYTES + 8, true) << 15) >> 15 === p.y, 'the record');
    ok(p.list.every(([c, x, y], k) => { const a = cv.getUint32(8 * k, true), b = cv.getUint32(8 * k + 4, true); return (a << 25) >> 25 === x && (a << 18) >> 25 === y && (a >>> 14 | b << 18) === c; }), 'the candidates');
  }

  // the scale: a flat plane stays, a ramp enlarged by four keeps its middle, a plane halved is the mean of four
  {
    const run = (src, sw, sh, w1, h1) => { const o = new Uint8Array(w1 * h1); rescale((y, l) => l.set(src.subarray(y * sw, (y + 1) * sw)), sw, sh, w1, h1, (y, l) => o.set(l, y * w1)); return o; };
    ok(run(new Uint8Array(22 * 16).fill(128), 22, 16, 140, 105).every((v) => v === 128), 'the scale of a flat mask');
    const src = noise(16 * 8, 5), two = run(src, 16, 8, 8, 4);
    ok(two.every((v, i) => { const x = 2 * (i % 8), y = 2 * (i >> 3); return v === Math.floor((src[16 * y + x] + src[16 * y + x + 1] + src[16 * y + 16 + x] + src[16 * y + 17 + x]) / 4 + 0.5); }), 'the scale to a half');
    const ramp = run(Uint8Array.from([0, 100, 200]), 3, 1, 12, 1);
    ok(ramp[0] === 0 && ramp[11] === 200 && ramp.every((v, i) => !i || v >= ramp[i - 1]) && Math.abs((ramp[5] + ramp[6]) / 2 - 100) <= 1, `the scale of a ramp: ${ramp}`);
  }
  return { checks, bad };
}

// The jobs' own programs against the functions, through focusrun.mjs's reading of the setters' windows: planes of
// noise, the words where the setters write them (E143 0x50426eae, 0x5042714a, 0x50427225, 0x504272e1, 0x5042735b). What
// lies in a row beyond the picture's width is not compared: the programs write whole tiles
export async function focusDspPrograms() {
  const { MODEL } = await import('../src/fw/model.mjs'), bad = [], what = 'Focus Stacking\'s jobs 3 to 7 against their programs';
  let checks = 0;
  const ok = (c, text) => { checks++; if (!c) bad.push(`${MODEL}: ${text}`); }, done = () => ({ checks, bad });
  if (!['E143', 'E146', 'E147'].includes(MODEL)) { notRun(what, `${MODEL} has no such engine in the lab`); return done(); }
  const { program, run } = await import('./ndspjobs.mjs'), { BYTES } = await import('../src/dev/ndsp/core.mjs');
  if (!program(3)) { notRun(what, 'no NAND extract of the body'); return done(); }
  const BASE = 0x90000000, SPAN = 0x400000, at = (k) => BASE + k * SPAN;
  // places {k: bytes} in a memory; windows, a list a channel, of [offset, word]; outs [k, pitch, width, rows]
  const job = (name, n, planes, windows, outs, but = null) => {
    const make = () => { const m = new Map(), room = (k) => { let b = m.get(k); if (!b) { b = new Uint8Array(SPAN); if (planes[k]) b.set(planes[k], SPAN >> 1); m.set(k, b); } return b; };
      const span = (a, len) => { const o = a - BASE + (SPAN >> 1), k = Math.floor(o / SPAN); return room(k).subarray(o - k * SPAN, o - k * SPAN + len); };
      return { read: (a, len) => span(a, len).slice(), at: span, write: (a, b) => span(a, b.length).set(b) }; };
    const window = (list) => { const b = new Uint8Array(BYTES), v = new DataView(b.buffer); if (n !== 3) for (let i = 0; i < 32; i++) v.setUint32(4 * i, -2 << i, true); for (const [o, x] of list) v.setUint32(o, x, true); return b; };
    const theirs = make(), ours = make(), all = windows.map(window);
    try { for (const w of all) run(program(n), theirs, w.slice()); } catch (e) { if (e.name !== 'NdspRefused') throw e; return e.message; }
    const self = { jobs: [], read: ours.read, write: ours.write };
    if (but) but(self, ours);
    for (const w of all) FocusRun.prototype.job.call(self, n, w);
    let off = 0, moved = 0;
    for (const [k, pitch, width, rows] of outs) for (let y = 0; y < rows; y++) { const a = theirs.at(at(k) + y * pitch, width), b = ours.at(at(k) + y * pitch, width); for (let x = 0; x < width; x++) { off += a[x] !== b[x]; moved += a[x] !== (planes[k]?.[y * pitch + x] ?? 0); } }
    ok(but ? off > 100 : off === 0 && moved > 100, `job ${n}, ${name}: ${off} bytes differ, ${moved} written${but ? ' (the control: some are to)' : ''}`);
    return null;
  };
  // 560 x 48 in rows of 640, its half in rows of 384, as the level 3 has it; 48 rows of 280 in 384 and 256 for the last
  const w = 560, h = 48, P = 640, HP = 384, N = (n, seed, lo, hi) => noise(n, seed, lo, hi), wh = (a, b) => (b << 16 | a) >>> 0, halfs = wh(w / 2, h / 2);
  const four = (level, planes) => [[0xac, at(0)], [0xb0, at(0) + P * h], [0xb4, at(0) + 2 * P * h], [0xb8, at(1)], [0xbc, at(2)], [0xc0, P], [0xc4, HP], [0xc8, w], [0xcc, h], [0xd0, level], [0xd4, planes], [0xd8, 1280], [0xe0, 1]];
  const refused = job('three planes', 4, { 0: N(3 * P * h, 5) }, [four(3, 3)], [[1, P, w, 3 * h], [2, HP, w / 2, 3 * h / 2]]);
  if (refused) { notRun(what, `the lab's DSP core does not know their operations (${refused})`); return done(); }
  const five = (level) => [[0xbc, at(0)], [0xc0, at(1)], [0xc4, at(2)], [0xc8, at(3)], [0xcc, at(4)], [0xd0, at(5)], [0xd4, at(1)], [0xd8, P], [0xdc, HP], [0xe0, wh(w, h)], [0xe4, halfs], [0xe8, level], [0xec, 1152], [0xf4, 1]];
  const masks = { 0: N(P * h, 9), 1: N(P * h, 10, 0, 90), 2: N(P * h, 11, 0, 128), 3: N(HP * h / 2, 12, 0, 128) };
  job('a level', 5, masks, [five(3)], [[1, P, w, h], [4, P, w, h]]);
  job('the last level, with the remainder\'s weights', 5, masks, [five(5)], [[1, P, w, h], [4, P, w, h], [5, HP, w / 2, h / 2]]);
  const six = (level) => [[0x10, at(0)], [0x14, at(1)], [0x18, at(2)], [0x1c, P], [0x20, h], [0x24, level], [0x28, 1280], [0x2c, 0], [0x30, 1]], both = { 0: N(3 * P * h, 13), 1: N(3 * P * h, 14), 2: N(P * h, 15, 0, 128) };
  job('three planes', 6, both, [six(3)], [[0, P, P, 3 * h]]);
  job('three planes, the weights moved by one', 6, both, [six(3)], [[0, P, P, 3 * h]], (self, m) => { self.read = (a, len) => (a === at(2) ? m.read(a + 1, len) : m.read(a, len)); });
  const seven = (level, last) => [[0xa8, at(0)], [0xac, at(1)], [0xb0, at(2)], [0xb4, P], [0xb8, HP], [0xbc, P], [0xc0, w], [0xc4, h], [0xc8, level], [0xcc, last], [0xd0, 1280]], parts = { 0: N(3 * P * h, 16), 1: N(3 * HP * h / 2, 17) };
  job('three planes', 7, parts, [seven(3, 0)], [[2, P, w, 3 * h]]);
  job('the last run, luma and chroma', 7, parts, [seven(1, 1)], [[2, 2 * P, 2 * w, h]]);
  // job 3 at the lab's unit's size, with a field of its own at each node
  { const S = { sw: 1536, sh: 1344, w: 1280, h: 1088 }, G = F.warpGrid(S), field = new Uint8Array(8 * F.COLS * F.ROWS), v = new DataView(field.buffer), n = noise(2 * F.COLS * F.ROWS, 18), node = (c, o, step) => Math.floor((c - o) / step);
    for (let k = 0; k < F.COLS * F.ROWS; k++) { v.setInt16(8 * k, 3 * (n[2 * k] - 128), true); v.setInt16(8 * k + 2, 3 * (n[2 * k + 1] - 128), true); }
    const xs = [120, 152].map((c) => node(c, G.x, G.across)), ys = [120, 152].map((c) => node(c, G.y, G.below)), CP = 640, mid = Math.ceil(S.h / 64) * 32;
    const three = (from, to) => [[0, at(0)], [4, at(1)], [8, at(2)], [0xc, at(3)], [0x10, at(4)], [0x14, at(5)], [0x18, wh(S.sw, S.sw)], [0x1c, wh(S.sh, S.w)], [0x20, wh(CP, S.w)], [0x24, S.h], [0x28, G.across], [0x2c, G.below],
      [0x30, Math.floor((32768 + G.across / 2) / G.across)], [0x34, Math.floor((32768 + G.below / 2) / G.below)], ...[120, 152].map((c, i) => [0x38 + 4 * i, c - G.x - xs[i] * G.across]), ...[120, 152].map((c, i) => [0x40 + 4 * i, c - G.y - ys[i] * G.below]),
      ...[...xs, ...ys].map((x, i) => [0x48 + 4 * i, x]), [0x58, from], [0x5c, to]];
    job('a field with a vector of its own at each node', 3, { 0: N(S.sw * S.sh, 19), 1: N(S.sw * S.sh / 2, 20), 2: field }, [three(0, mid), three(mid, S.h)], [[3, S.w, S.w, S.h], [4, CP, S.w / 2, S.h / 2], [5, CP, S.w / 2, S.h / 2]]); }
  return done();
}

if (process.argv[1] === (await import('node:url')).fileURLToPath(import.meta.url)) {
  let failed = 0;
  for (const [k, name, run] of [['unit', 'Focus Stacking\'s arithmetic', focusDspUnit], ['programs', 'and against the programs', focusDspPrograms]]) {
    if (process.argv[2] && process.argv[2] !== k) continue;
    const r = await run();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
