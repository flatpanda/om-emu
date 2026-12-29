// JPEG Edit's saves under control camapp 3 on the bodies before the OM-1 (docs/model-survey.md finding 223;
// OM_EMU_MODEL, one of the thirteen of finding 213): from the keys to the new file, read back by the independent readers
// (refs/volume.mjs, refs/jpeg.mjs). A picture of 1600 x 1200 (H-PICSIZE) is shot; each edit starts at it.
//   resizeEdit   Resize to 1280 x 960: a new file whose three JPEGs (the picture, the second picture, the thumbnail)
//                decode to their sizes, the picture the source at the scale the driver asked for, within the encoder's
//                step (the control: the source a few rows off); the source's file unchanged; the save's stand-ins listed.
//                Then a shot, and a second Resize to 640 x 480. H-EVENTRING on the bodies whose settings init chain does
//                not run, not on E139, E144 and E148
//   ringControl  without H-EVENTRING (the mutant no-eventring) E142's and E145's file is written and the application stays
//                busy: the message that ends the save was dropped
//   cutEdits     Trim after a step of the dial and an arrow, and Aspect 16:9: the same, the picture the part of the
//                source the driver asked for
//   colourEdits  a coloured picture: Black & White (every chroma sample 128), Sepia (117 and 141) and Saturation one step
//                up: the luma the source's, the chroma as asked (the control: the source's own)
//   largeEdit    Black & White of a shot of 2304 x 1728: the edited picture, of more than the 4 MiB of the settings' text
//                buffer, is on the bus to its last row, and its file is saved
//   secondEdit   Black & White of a source little larger than the second picture, 1056 x 792, and of a file of the camera's
//                own size (--jpeg full): the library scales the second picture without its prefilter, and after a reduction;
//                the second picture is the source (the control: the source a few rows off)
//   node emu/test/test_playedit3.mjs [--resize | --ring | --cut | --colour | --large | --second]
import { fileURLToPath } from 'node:url';
import { openPlay } from './test_playfuncs.mjs';

const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', TALL_THUMB = [160, 120];

async function session(tag, opts, body) {
  const bad = [], MODEL = process.env.OM_EMU_MODEL ?? 'E143';
  let checks = 0, p = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}, ${tag}: ${what}`); };
  try { p = await openPlay(opts); await body(p, ok); } catch (e) { checks++; bad.push(`${MODEL}, ${tag}: ${String(e?.stack ?? e).slice(0, 700)}`); }
  finally { try { p?.pl.close_session?.(); } catch { /* the session stopped */ } }
  return { checks, bad };
}
const pictures = (m) => [...m.keys()].filter((k) => /\.JPG$/.test(k)).sort();
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const decoder = async () => (await import('../refs/jpeg.mjs')).decodeJpeg;
// every JPEG that starts in a file's bytes and decodes, largest first. The first picture's stream lies in the file with an
// SOI of its own inside the header's last two bytes (as on E143, A-IMGPIPE-11): left out
const jpegsIn = (data, decode) => {
  const out = [];
  for (let i = data.indexOf(0xff); i >= 0; i = data.indexOf(0xff, i + 1)) if (data[i + 1] === 0xd8 && data[i + 2] === 0xff) { try { out.push({ at: i, ...decode(data.subarray(i)) }); } catch { /* two bytes of a picture */ } }
  return out.filter((x) => !x.at || x.width !== out[0].width).sort((a, b) => b.width - a.width);
};
// the mean luma error of a picture against the source at from + step * (x, y), in 1/4096 pixels, dy rows off
// (turn 1: the part turned a quarter clockwise)
const lumaError = (pic, src, { from, step, turn = 0 }, dy = 0) => {
  const a = pic.components[0], b = src.components[0], at = (x, y) => b.samples[Math.min(b.height - 1, y) * b.width + Math.min(b.width - 1, x)];
  let sum = 0, n = 0;
  for (let y = 0; y < pic.height - 48; y += 3) for (let x = 0; x < pic.width; x += 3) {
    const [px, py] = turn === 1 ? [y, pic.width - 1 - x] : [x, y], sx = (from[0] + step[0] * px) / 4096, sy = (from[1] + step[1] * (py + dy)) / 4096, ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
    sum += Math.abs(a.samples[y * a.width + x] - ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy)); n++;
  }
  return sum / n;
};
// H-TESTFRAME: a coloured picture of the test's in place of the scene's: squares of 80 pixels, brighter downwards, whose
// chroma goes by row and column
const frame = (w, h) => [w, h, Array.from({ length: h }, (_, y) => {
  const r = new Uint8Array(2 * w), row = Math.floor(y / 80);
  for (let x = 0; x < w; x++) { const col = Math.floor(x / 80); r[2 * x] = 60 + 4 * row + 12 * ((col * 3 + row) % 5); r[2 * x + 1] = x & 1 ? 100 + 2 * row : 160 - 2 * col; }
  return r;
})];
const HEAD = ['ok', 'ok'];                       // the wizard, JPEG Edit
const run = (p, keys) => { for (const k of keys) if (k.startsWith('dial')) p.dial('main', +k.slice(4)); else p.press(k); };
// the save's last key, and the time it takes: until a new file is there and the single view is back
function save(p, before) {
  p.press('ok');
  for (let t = 0; t < 40 && !(p.gui() === SINGLE && pictures(p.files()).length > before); t++) p.idle(500);
}
// one edit's file against its source. how: {what, from: the source's name, size, second, thumb, place(log): the run that
// made the picture}
async function check(p, ok, was, { what, from, size, second, luma = true }) {
  const decode = await decoder(), now = p.files(), made = pictures(now).filter((f) => !was.has(f)), log = p.pipe.log;
  ok(made.length === 1 && p.gui() === SINGLE, `${what}: one new file, ${made}, ${p.gui()}`);
  ok([...was].filter(([f]) => /\.JPG$/.test(f)).every(([f, x]) => now.has(f) && same(now.get(f).data, x.data)), `${what}: the files before it are unchanged`);
  if (made.length !== 1) return null;
  const data = now.get(made[0]).data, found = jpegsIn(data, decode), sizes = found.map((x) => `${x.width}x${x.height}`), ats = found.map((x) => x.at), main = decode(data);
  const want = [size, ...(second ? [second] : []), TALL_THUMB].map((x) => x.join('x'));
  ok(sizes.join() === want.join() && `${main.width}x${main.height}` === want[0], `${what}: the file's JPEGs are ${sizes} at ${ats}, not ${want}`);
  const src = decode(was.get(from).data), at = log.filter((r) => r.memory && r.dst_width === size[0] && r.dst_height === size[1] && r.width === src.width)[0];
  if (luma && at) {
    const e = lumaError(main, src, at), off = lumaError(main, src, at, 40);
    ok(e < 3 && off > 3 * e, `${what}: the picture is the source from ${at.from.map((v) => (v / 4096).toFixed(1))} at ${at.step.map((v) => (v / 4096).toFixed(3))}: turn ${at.turn ?? 0}, mean error ${e.toFixed(2)} (40 rows off ${off.toFixed(2)})`);
  } else if (luma) ok(false, `${what}: no run made ${size} of ${src.width} x ${src.height}: ${JSON.stringify(log.map((r) => [r.width, r.height, r.dst_width, r.dst_height]))}`);
  return { main, src, name: made[0], second: found[1] };
}

export const resizeEdit = () => session('Resize', {}, async (p, ok) => {
  p.shoot('chart');
  p.press('play');
  let was = p.files();
  const [one] = pictures(was);
  p.pipe.log.length = 0;
  run(p, [...HEAD, 'up', 'up', 'ok']);
  save(p, 1);
  await check(p, ok, was, { what: 'Resize to 1280 x 960', from: one, size: [1280, 960], second: [1024, 768] });
  const used = p.pl.stand_ins_in_use();
  ok(['S-IMGENCOLD', 'A-IMGENCOLD-1', 'A-IMGENCOLD-2', 'A-IMGENCOLD-3'].every((x) => used.includes(x)), `the session lists the encode: ${used.filter((x) => /ENCOLD/.test(x))}`);
  const chain = ['E139', 'E144', 'E148'].includes(p.MODEL);
  ok(used.includes('H-EVENTRING') === !chain, `the event ring's init, ${chain ? 'made by the settings init chain' : 'at the edit'}: ${used.includes('H-EVENTRING')}`);
  const goes = p.pipe.log.filter((r) => r.encode), next = (r, i) => goes[i + 1];
  ok(goes.length >= 6 && goes[0].measure && !goes.at(-1).measure && goes.every((r, i) => !r.measure || (next(r, i) && !next(r, i).measure)) && goes.filter((r) => r.measure).length === 3, `three encodes, each a measure and then streams: ${goes.map((r) => `${r.measure ? 'm' : 's'}${r.width}`)}`);
  p.shoot('grey');
  ok(pictures(p.files()).length === 3, `a shot after the save: ${pictures(p.files())}`);
  p.press('play');
  run(p, ['left', 'left']);
  was = p.files();
  p.pipe.log.length = 0;
  run(p, [...HEAD, 'up', 'up', 'ok', 'down']);
  save(p, 3);
  await check(p, ok, was, { what: 'a second Resize, to 640 x 480', from: one, size: [640, 480], second: null });
});

const RING_NEEDED = ['E142', 'E145'];              // where the save's end comes together with its last progress (X)
export const ringControl = () => session('without H-EVENTRING', { how: 'no-eventring' }, async (p, ok) => {
  if (!RING_NEEDED.includes(p.MODEL)) { ok(true, ''); return; }
  p.shoot('chart');
  p.press('play');
  run(p, [...HEAD, 'up', 'up', 'ok']);
  save(p, 1);
  ok(pictures(p.files()).length === 2 && p.gui() === 'SS_MENU_MAIN/ID_ST_BUSY_MENU_ENTRY', `${pictures(p.files()).length} pictures, ${p.gui()}`);
});

// the dial's steps to a part of 640 x 480, and the key from 3:2 to 16:9, by the menus (X)
const TRIM_STEPS = { E133: 3 }, ASPECT_KEY = { E148: 'down' };
export const cutEdits = () => session('Trim and Aspect', {}, async (p, ok) => {
  p.shoot('chart');
  p.press('play');
  const [one] = pictures(p.files());
  let was = p.files();
  run(p, [...HEAD, 'down', 'down', 'ok', ...Array(TRIM_STEPS[p.MODEL] ?? 1).fill('dial1'), 'right']);
  p.pipe.log.length = 0;
  p.press('ok');
  save(p, 1);
  await check(p, ok, was, { what: 'Trim', from: one, size: [640, 480], second: null });
  p.press('left');
  was = p.files();
  run(p, [...HEAD, 'down', 'down', 'down', 'ok', ASPECT_KEY[p.MODEL] ?? 'right', 'ok']);
  p.pipe.log.length = 0;
  p.press('ok');
  save(p, 2);
  await check(p, ok, was, { what: 'Aspect 16:9', from: one, size: [1536, 864], second: [1024, 576] });
});

// the eleven matrices of Saturation's levels from E144's own table (11 pointers at run-time 0x6056d024, 9 halfwords each)
// and the rounding of 0x503bf2d8: a row's own is 128 less its others, which are made even in part
async function levels() {
  const { loadImage } = await import('../checks/lib/env.mjs'), img = loadImage(), v = new DataView(img.buffer, img.byteOffset, img.length), RUN = 0x60021020;
  return Array.from({ length: 11 }, (_, i) => {
    const at = v.getUint32(0x6056d024 + 4 * i - RUN, true) - RUN, m = Array.from({ length: 9 }, (_, k) => v.getInt16(at + 2 * k, true));
    m[1] &= ~1; m[7] &= ~1;
    if (m[3] + m[5] & 1) { m[3] &= ~1; m[5] &= ~1; }
    m[0] = 128 - m[1] - m[2]; m[4] = 128 - m[3] - m[5]; m[8] = 128 - m[6] - m[7];
    return m;
  });
}
const chromaMean = (pic) => pic.components.slice(1).map((c) => c.samples.reduce((n, x) => n + Math.abs(x - 128), 0) / c.samples.length);
export const colourEdits = () => session('Black & White, Sepia, Saturation', {}, async (p, ok) => {
  const coloured = frame(1600, 1200);
  p.s.picture_frame = () => coloured;
  p.shoot('chart');
  p.press('play');
  const [one] = pictures(p.files()), size = [1600, 1200], second = [1024, 768], asked = () => p.pipe.log.filter((r) => r.tones).map((r) => r.tones);
  const tint = [['Black & White', 4, [128, 128]], ['Sepia', 5, [117, 141]]];
  for (const [i, [what, down, pair]] of tint.entries()) {
    const was = p.files();
    run(p, [...Array(i).fill('left'), ...HEAD, ...Array(down).fill('down')]);
    p.pipe.log.length = 0;
    p.press('ok');
    save(p, 1 + i);
    const r = await check(p, ok, was, { what, from: one, size, second }), t = asked();
    ok(t.length === 1 && same(t[0].tint, pair) && t[0].m === null, `${what}: one colour run, ${JSON.stringify(t)}`);
    // (the encoder's step is what a flat plane may be off by)
    ok(r && r.main.components.slice(1).every((c, k) => c.samples.every((x) => Math.abs(x - pair[k]) <= 1)), `${what}: every chroma sample is ${pair}: ${r && r.main.components.slice(1).map((c) => [Math.min(...c.samples.subarray(0, 9999)), Math.max(...c.samples.subarray(0, 9999))])}`);
    ok(r && Math.max(...chromaMean(r.src)) > 5, `${what}, control: the source is coloured: ${r && chromaMean(r.src)}`);
  }
  const was = p.files();
  run(p, ['left', 'left', ...HEAD, 'up', 'up', 'up']);
  p.pipe.log.length = 0;
  run(p, ['ok', ...Array(5).fill('up'), ...Array(10).fill('down'), ...Array(6).fill('up')]);
  const got = asked().map((t) => (t.m ?? [128, 0, 0, 0, 128, 0, 0, 0, 128]).join()), order = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -4, -3, -2, -1, 0, 1];
  if (p.MODEL === 'E144') { const table = await levels(); ok(got.join(';') === order.map((n) => table[n + 5].join()).join(';'), `Saturation's levels ${order}: the matrices are not the firmware's table rounded: ${got.join('; ')}`); }
  else ok(got.length === order.length && got[0] === got[10] && new Set(got).size === 11, `Saturation's levels: ${new Set(got).size} matrices in ${got.length} runs`);
  p.press('ok');
  save(p, 3);
  const r = await check(p, ok, was, { what: 'Saturation +1', from: one, size, second }), gain = r && chromaMean(r.main).map((v, i) => v / chromaMean(r.src)[i]);
  ok(r && gain.every((g) => g > 1.05 && g < 1.15), `Saturation +1: the chroma's distance from 128 is ${gain} times the source's`);
  const used = p.pl.stand_ins_in_use();
  ok(['A-IMGCOLOLD-1', 'A-IMGCOLOLD-2'].every((x) => used.includes(x)), `the session lists the colours: ${used.filter((x) => /COLOLD/.test(x))}`);
});

export const largeEdit = () => session('a large picture', {}, async (p, ok) => {
  const big = frame(2304, 1728);
  p.s.picture_frame = () => big;
  p.shoot('grey');
  p.press('play');
  const was = p.files(), decode = await decoder(), src = decode(was.get(pictures(was)[0]).data);
  ok(src.width === 2304 && src.height === 1728, `the picture is ${src.width} x ${src.height}`);
  run(p, [...HEAD, ...Array(4).fill('down')]);
  p.pipe.log.length = 0;
  p.press('ok');
  const r = p.pipe.log.find((x) => x.tones), row = new Uint8Array(2 * 2304), gray = r && [0, 900, 1727].every((y) => { p.bus.read(r.dst + y * r.pitch, row); return row.every((v, i) => (i & 1 ? v === 128 : Math.abs(v - src.components[0].samples[y * 2304 + (i >> 1)]) === 0)); });
  ok(r && r.pitch * 1728 > 0x400000 && gray, `the edited picture, ${r && r.pitch * 1728} bytes at 0x${r?.dst.toString(16)}, is on the bus to its last row`);
  save(p, 1);
  const saved = await check(p, ok, was, { what: 'Black & White of 2304 x 1728', from: pictures(was)[0], size: [2304, 1728], second: [1024, 768] });
  ok(saved?.main.components.slice(1).every((c) => c.samples.every((x) => Math.abs(x - 128) <= 1)), 'its saved chroma is 128');
});

export async function secondEdit() {
  const out = { checks: 0, bad: [] }, near = [1056, 792];
  for (const [what, opts, full] of [['a source little larger than the second picture', {}, false], ['a file of the full size', { options: { jpeg: 'full' } }, true]]) {
    const r = await session(what, opts, async (p, ok) => {
      if (!full) { const drawn = frame(...near); p.s.picture_frame = () => drawn; }
      p.shoot('chart');
      p.press('play');
      const was = p.files(), [one] = pictures(was), own = (await decoder())(was.get(one).data), size = [own.width, own.height], reduced = full ? size.map((n) => n / 2) : null;
      ok(full ? size[0] >= 4000 && size[0] * 3 === size[1] * 4 : size.join() === near.join(), `the picture is ${size}`);
      run(p, [...HEAD, ...Array(4).fill('down'), 'ok']);
      p.pipe.log.length = 0;
      save(p, 1);
      const saved = await check(p, ok, was, { what: `Black & White of ${size}`, from: one, size, second: [1024, 768], luma: false });
      const goes = p.pipe.log.filter((x) => x.encode && x.scaled);
      ok(goes.length >= 2 && goes.every((x) => x.scaled.join() === size.join() && (x.reduced ?? '').toString() === (reduced ?? '').toString()), `the second picture's goes: ${JSON.stringify(goes.map((x) => [x.scaled, x.reduced]))}`);
      if (!saved) return;
      const { second, src } = saved, step = size.map((n, i) => 4096 * n / [1024, 768][i]), from = step.map((v) => (v - 4096) / 2), e = lumaError(second, src, { from, step }), off = lumaError(second, src, { from, step }, 40);
      ok(e < 4 && off > 3 * e && second.components.slice(1).every((c) => c.samples.every((x) => Math.abs(x - 128) <= 1)), `the second picture is the source without its colours: mean error ${e.toFixed(2)} (40 rows off ${off.toFixed(2)})`);
      ok(p.pl.stand_ins_in_use().includes('A-IMGPIPEOLD-4') || !full, 'the session lists the reduction');
    });
    out.checks += r.checks; out.bad.push(...r.bad);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const M = process.env.OM_EMU_MODEL, only = process.argv[2], bad = [];
  let n = 0;
  for (const [flag, f] of [['--resize', resizeEdit], ['--ring', ringControl], ['--cut', cutEdits], ['--colour', colourEdits], ['--large', largeEdit], ['--second', secondEdit]]) if (!only || only === flag) { const r = await f(); n += r.checks; bad.push(...r.bad); }
  console.log(`${M}, JPEG Edit's saves under camapp 3: ${n - bad.length}/${n}`);
  bad.forEach((x) => console.log(`  ${x}`));
  process.exit(bad.length || !n ? 1 : 0);
}
