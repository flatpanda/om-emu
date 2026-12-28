// The index view and the calendar in playback where the play module does not run natively (src/lab/camapp.mjs S-PLAYSEQ
// with src/lab/playindex.mjs; docs/hle-gaps/4.8.md 4.8.47; the native module's own views: test_playindex.mjs):
//   playIndexUnits   (firmware-free) a request's grid read, getIndexInfo's answer in the three record sizes, and the
//                    page's and the calendar's moves against the positions E143's native module answered (camapp 3, X)
//                    for the same keys, with 30 and 63 pictures and with pictures of six days in four months
//   playOldSession   (firmware) on the body of OM_EMU_MODEL (E143 by default, there camapp 1) three pictures of three
//                    scenes, PLAY, the key that opens the index view (KEYS: the main dial's -1 detent, the zoom lever's
//                    W on the TGs, Exposure on E133), LEFT and RIGHT, the key back to the picture chosen, the index view
//                    again, the calendar behind it, a day chosen, the index view, MENU and PLAY: each step's GUI state,
//                    the picture S-PLAYSEQ shows, the frame changed where the cursor moved, the pictures in the cells of
//                    the GUI's request and nothing in the empty ones, no A-CPU-DIV0. On E143 the same keys under camapp 3
//                    too: the same states, and the same footer pixels (the picture's date, time and number, which the
//                    GUI draws from the answers) after every key. Control: with request 26 ended by kind 2 as before
//                    (the mutant index-kind2) the GUI stays in ID_ST_INDEX_PREPARE and PLAY does not leave it. On the
//                    bodies with My Clips between the index view and the calendar (CLIPS; 4.8.52) the same keys and
//                    states: the card has no album, so the GUI goes on to the calendar. Their control ends 483 by kind 2
//                    (the mutant clips-kind2): My Clips stays, and PLAY and MENU do not leave it
//   leftoverSession  (firmware) on the bodies whose application asks the play module for the still information
//                    (ASKS_MODULE), 16 pictures: INFO four times and the index view and back give the same screens
//                    again (with the answers of the requests between, getHistogram's and getIndexInfo's, left in the
//                    response block they do not: shooting data of its own, a share mark), and OK opens the wizard
//                    after them. Control: the mutant still-leftover
//   node emu/test/test_playold.mjs [--units]    (OM_EMU_MODEL=E144 etc.; exit 1 on a failure)
import { fileURLToPath } from 'node:url';
import { IndexPage, CalendarPage, readGrid, indexInfo, RECORDS_AT, NO_PICTURE } from '../src/lab/playindex.mjs';

const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', INDEX = 'SS_PLAY_INDEX/ID_ST_INDEX_DISPLAY', CALENDAR = 'SS_PLAY_INDEX/ID_ST_CALENDAR_DISPLAY';
// E143's sessions set the camera's clock before each release (2025-11-08 12:34:56, a minute on each time): with the clock not set the native module's record has the
// file's empty Exif date and S-PLAYSEQ's the build's default (docs/hle-gaps/4.3.md 4.3.68), so the footers differ. The
// release follows about half a second after the token, amid a second in both sessions (with 500 ms more it fell on the
// tick, a second apart in the two, X)
const CLOCK = 1762605296;
const PREPARE = 'SS_PLAY_INDEX/ID_ST_INDEX_PREPARE';
// [toward the index view and the calendar, back]: E133 has one dial, which moves the cursor there; its key 0x1208
// leads back (X, each of its wired keys pressed in the index view)
export const INDEX_KEYS = { E129: ['afon', 'zoom_up'], E132: ['afon', 'zoom_up'], E145: ['afon', 'zoom_up'], E133: ['exp', 'custom_key'] };
export const indexKeys = (model) => INDEX_KEYS[model] ?? ['main_dial:-1', 'main_dial:+1'];
// a start that waits at a prompt: S1 leaves it (E145's and E129's), but E132's date and time setting has no Cancel
// (test/test_erase.mjs START_KEYS)
export const START_KEYS = { E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };

export function playIndexUnits() {
  const bad = [];
  let checks = 0;
  const eq = (got, want, what) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  const throws = (fn, what) => { checks++; try { fn(); bad.push(`${what}: no throw`); } catch (e) { if (!(e instanceof RangeError)) bad.push(`${what}: ${e.message}`); } };
  // the grid: E143's request, 5 x 5 cells of 144 x 108
  const grid = new Uint8Array(4 + 8 * 25), v = new DataView(grid.buffer);
  v.setUint16(0, 5, true); v.setUint16(2, 5, true);
  for (let k = 0; k < 25; k++) [126 + 158 * (k % 5), 58 + 113 * Math.floor(k / 5), 144, 108].forEach((x, i) => v.setUint16(4 + 8 * k + 2 * i, x, true));
  const g = readGrid(grid);
  eq([g.rows, g.cols, g.cells.length, g.cells[0], g.cells[6]], [5, 5, 25, { x: 54, y: 4, w: 144, h: 108 }, { x: 212, y: 117, w: 144, h: 108 }], 'the grid');
  throws(() => readGrid(new Uint8Array(12)), 'a grid of no cells');
  // the page and the cursor: the picture's number @ the cursor's position after each direction, * where the page changed,
  // - where it cannot move (X, the native module's answers to 5, 28, 31 and 335)
  const walk = (n, image, moves) => {
    const p = new IndexPage(g);
    let i = image - 1;
    p.open(n, i);
    return [`${image}@${p.position(i)}`, ...[...moves].map((d) => {
      const to = p.move(n, i, 'UDLR'.indexOf(d) + 1);
      if (to === null) return '-';
      const page = to.first !== p.first;
      i = to.image; p.first = to.first;
      return `${i + 1}@${p.position(i)}${page ? '*' : ''}`;
    })].join(' ');
  };
  eq(walk(30, 30, 'UUDRUUUUULLU'), '30@24 25@19 20@14 25@19 26@20 21@15 16@10 11@5 6@0 1@0* 30@24* 29@23 24@18', '30 pictures');
  eq(walk(30, 30, 'UUUULLLLLLRUDRDRRRDRLD'), '30@24 25@19 20@14 15@9 10@4 9@3 8@2 7@1 6@0 5@4* 4@3 5@4 10@4* 15@9 16@10 21@15 22@16 23@17 24@18 29@23 30@24 29@23 24@23*', '30 pictures again');
  eq(walk(63, 61, 'LUUUUUULLLLLLDRRR'), '61@20 60@19 55@14 50@9 45@4 20@4* 5@4* 45@4* 44@3 43@2 42@1 41@0 40@24* 39@23 63@22* 1@0* 2@1 3@2', '63 pictures');
  eq(walk(63, 62, 'ULLDDUDRD'), '62@21 57@16 56@15 55@14 60@19 63@22 58@17 63@22 1@0* 6@5', '63 pictures, the last row not full');
  eq(walk(7, 7, 'UUDLLDD'), '7@6 2@1 - 7@6 6@5 5@4 7@6 -', '7 pictures, one page');
  eq(walk(1, 1, 'ULD'), '1@0 - - -', 'one picture');
  throws(() => new IndexPage(g).move(7, 0, 5), 'a fifth direction');
  // getIndexInfo's answer
  for (const stride of [64, 68, 76]) {
    const out = indexInfo({ rows: 1, cols: 2 }, [{ type: 1, protect: 1, size: [1620, 1080] }, null], stride), o = new DataView(out.buffer), a = RECORDS_AT, b = a + stride;
    eq([out.length, o.getUint16(4, true), o.getUint16(6, true), out[a + 9], o.getUint16(a + 12, true), o.getUint16(a + 32, true), o.getUint16(a + 34, true), o.getUint32(b + 4, true), stride === 76 ? o.getUint32(a + 72, true) : 1],
      [8 + 2 * stride, 1, 2, 1, 1, 1620, 1080, NO_PICTURE, 1], `getIndexInfo with records of ${stride} bytes`);
  }
  // the calendar: the cursor's cell after each control, * where the month changed (X, E143's native module)
  const days = [[2022, 1, 1], [2021, 11, 5], [2021, 11, 5], [2021, 11, 20], [2022, 1, 1], [2022, 1, 15], [2022, 3, 31], [2022, 4, 2]];
  const cal = (image, controls) => { const c = new CalendarPage(days, image); return [c.position, ...controls.map((k) => { const t = c.move(k); return `${c.position}${t ? '*' : ''}`; })].join(' '); };
  eq(cal(7, Array(14).fill(0)), '6 27* 20 13 6 34* 27 20 13 6 27* 20 13 6 34*', 'the calendar, up through the four months and round');
  eq(cal(7, [1, 1, 1, 3, 3, 3, 3, 3, 3, 3, 3]), '6 13 20 27 28 29 30 31 32 33 34 5*', 'the calendar, right past the last month');
  eq(cal(1, [2, 2, 2, 2, 2, 2, 2, 2]), '5 4 3 2 1 6* 5 32* 31', 'the calendar, left past the first month');
  eq(cal(6, [2, 1]), '32 31 10*', 'the calendar, down past the month');
  eq([cal(1, [1, 1, 1, 4]), cal(5, [0, 2, 4])], ['5 12 19 26 20', '20 13 12 20'], "the calendar, the day with a picture after the cursor's, else the last");
  const c = new CalendarPage(days, 2);
  eq([c.start, c.end, c.date(0), c.date(c.position), c.image(c.position), c.image(6)], [1, 30, [2021, 10, 31], [2021, 11, 5], 1, null], "the calendar's month and a day's first picture");
  throws(() => c.move(5, 31), 'a position outside the month');
  throws(() => new CalendarPage([null], 0), 'no dates');
  // a directory entry with the date 0, and 31 February: no date, so they make no month, and every control ends on a day
  const odd = [[1980, 0, 0], [2022, 2, 31], [2022, 5, 9]];
  for (const image of [0, 1, 2]) {
    const p = new CalendarPage(odd, image), seen = [2, 3, 4, 0, 1, 4].map((k) => { p.move(k); return p.position; });
    eq([p.months, new CalendarPage(odd, image).position, seen.every(Number.isInteger)], [[12 * 2022 + 4], 8, true], `the calendar opened at picture ${image + 1} of one with a date`);
  }
  throws(() => new CalendarPage(odd.slice(0, 2), 0), 'dates that are no days');
  return { checks, bad };
}

// The bodies whose next key past the index view asks for My Clips (startShortMovieView, 483: SS_SHORT_MOVIE) before the
// calendar (X)
const CLIPS = new Set(['E118', 'E120', 'E122', 'E125', 'E130', 'E133', 'E137']), CLIPS_VIEW = 'SS_SHORT_MOVIE/ID_ST_SM_VIEW_INDEX_DISPLAY';
// the range of the luma in a cell, 8 pixels inside its edges (a raw composite's words hold Y in their low byte)
const lumaRange = ([w, , raw], { x, y, w: cw, h: ch }) => {
  let lo = 255, hi = 0;
  for (let j = y + 8; j < y + ch - 8; j += 3) for (let i = x + 8; i < x + cw - 8; i += 3) { const v = raw[4 * (j * w + i)]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return hi - lo;
};
// the ms to 200 ms past a second of the sub-CPU's clock, whose tick a CLOCK keeps: the two controls take their pictures at
// other times after it, and a tick between them gave the footers two seconds
const secondWait = (s) => 1200 - Math.floor(s.player.session.lab.sim.m.devices.scpu.elapsed()[1] / 1e6);
async function run(camapp, mutant = undefined) {
  process.env.OM_EMU_CARD = 'off';
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const [into, back] = indexKeys(MODEL), steps = [];
  const s = await openSession({ model: MODEL, nvram: 'off', camapp, goOn: true, tokens: [], say() {}, onRecord() {} });
  const step = async (token, keep = true) => {
    const r = await s.step(token), ps = s.player.session, ca = ps?.camapp;
    if (!keep) { if (!r.ok) throw new Error(`${MODEL}: ${token}: ${r.error}`); return r; }
    const f = r.ok ? ps.frame('boundary', true) : null;
    steps.push({ token, ok: r.ok, error: r.error ?? null, faults: r.cpu_faults ?? null, gui: r.gui?.trim() ?? null, frame: r.frame, image: ca?.play_cur ?? null, f, cells: ca?.play_index?.cells ?? null });
    return r;
  };
  try {
    for (const t of ['wait:2500', ...(START_KEYS[MODEL] ?? ['s1']), 'scene:on']) await step(t, false);
    if (mutant) s.player.session.opts.mutant = mutant;
    for (const [k, scene] of ['preset=window', 'preset=chart', 'preset=window,focal_mm=50'].entries()) for (const t of [`scene:${scene}`, 'wait:300', ...(MODEL === 'E143' ? ['', `CLOCK:${CLOCK + 60 * k}`] : []), 's1:down', 's2', 's1:up', 'wait:2000']) await step(t || `wait:${secondWait(s)}`, false);
    const keys = mutant === 'clips-kind2' ? ['play', into, into, 'left', 'menu', 'play'] : mutant ? ['play', into, 'left', 'play'] : ['play', into, 'left', 'left', 'right', back, into, into, 'right', 'left', 'ok', into, 'menu', 'menu'];
    for (const k of keys) { await step(k); await step('wait:300', false); }
  } finally { await s.close(); }
  return { MODEL, steps };
}

export async function playOldSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, steps } = await run('1');
  const at = (k) => steps[k] ?? { gui: null, f: null }, say = (k) => `${MODEL}: step ${k + 1} ${at(k).token}: ${at(k).error ?? `${at(k).gui}, image ${at(k).image === null ? '-' : at(k).image + 1}`}`;
  const menu = 12;
  const want = [[SINGLE, 2], [INDEX, 2], [INDEX, 1], [INDEX, 0], [INDEX, 1], [SINGLE, 1], [INDEX, 1],
    [CALENDAR, 1], [CALENDAR, 1], [CALENDAR, 1], [SINGLE, 0], [INDEX, 0]];
  want.forEach(([gui, image], k) => ok(at(k).ok && at(k).gui === gui && at(k).image === image, `${say(k)}; want ${gui}, image ${image + 1}`));
  ok(at(menu).ok && /^SS_MENU\//.test(at(menu).gui) && at(menu + 1).gui !== at(menu).gui && !/PLAY/.test(at(menu + 1).gui), `${say(menu)} and ${at(menu + 1).gui}: MENU opens and closes`);
  ok(new Set([1, 2, 3].map((k) => at(k).frame)).size === 3 && at(4).frame === at(2).frame, `${MODEL}: the frame follows the index view's cursor`);
  ok(at(8).frame !== at(7).frame && at(9).frame === at(7).frame, `${MODEL}: the frame follows the calendar's cursor`);
  // (in playback: E118's live view divides by 0 at 0x60556c60 about every 200 ms, before the first key too, X)
  // E145's compass library branches on the flags of a udf00 (bin/modelcheck.mjs CPU_FAULTS), at that one place
  const { cpuFaultsDoc } = await import('../src/core/cpufaults.mjs'), { runtime } = await import('../src/lab/hle.mjs');
  const undef = MODEL === 'E145' ? cpuFaultsDoc().hits['A-CPU-UNDEF'] : null, site = `0x${(runtime(0x50186d97) >>> 0).toString(16)}`;
  const known = undef?.first_pc === site && undef.last_pc === site;
  const faults = steps.slice(0, menu + 1).filter((x) => x.faults && !(known && Object.keys(x.faults).join() === 'A-CPU-UNDEF'));
  ok(!faults.length, `${MODEL}: no CPU assumption in playback: ${faults.map((x) => `${x.token} ${JSON.stringify(x.faults)}`)}`);
  const cells = at(1).cells;
  if (cells && at(1).f) {
    const r = cells.map((c) => lumaRange(at(1).f, c));
    ok(r.slice(0, 3).every((x) => x > 40) && r.slice(3, cells.length - cells.length % 5 - 5).every((x) => x < 12), `${MODEL}: the three pictures stand in the first cells of the request alone: ${r}`);
  } else ok(false, `${MODEL}: the index view's cells`);
  if (MODEL === 'E143') {
    const native = await run('3');
    // the footer's rows below the last cells: the date, the time and the number
    const foot = ({ f: [w, h, raw] }) => Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength).subarray(4 * w * (h - 30));
    native.steps.forEach((n, k) => {
      ok(n.gui === at(k).gui, `${MODEL}: step ${k + 1} ${n.token}: ${at(k).gui}, camapp 3 ${n.gui}`);
      if (n.gui === INDEX && at(k).f) ok(foot(n).equals(foot(at(k))), `${MODEL}: step ${k + 1} ${n.token}: the footer is camapp 3's`);
    });
  }
  return { checks, bad };
}
export async function playOldControl() {
  const { MODEL, steps } = await run('1', 'index-kind2');
  const bad = steps.slice(1).filter((x) => x.gui !== PREPARE).map((x) => `${MODEL}, the control: ${x.token}: ${x.gui}, want ${PREPARE}`);
  const r = { checks: 3, bad: steps.length === 4 ? bad : [`${MODEL}, the control: ${steps.length} steps`] };
  if (!CLIPS.has(MODEL)) return r;
  const { steps: c } = await run('1', 'clips-kind2');
  r.checks += 4;
  if (c.length !== 6) r.bad.push(`${MODEL}, My Clips' control: ${c.length} steps`);
  else r.bad.push(...c.slice(2).filter((x) => x.gui !== CLIPS_VIEW).map((x) => `${MODEL}, My Clips' control: ${x.token}: ${x.gui}, want ${CLIPS_VIEW}`));
  return r;
}

// the bodies whose PlyCom::getStillInfo asks the play module and no component (S-PLAYSEQ's sync 3, X)
const ASKS_MODULE = new Set(['E118', 'E120', 'E122']);
export async function leftoverSession() {
  process.env.OM_EMU_CARD = 'off';
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const bad = [];
  let checks = 0;
  if (!ASKS_MODULE.has(MODEL)) return { checks, bad };
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const [into, back] = indexKeys(MODEL);
  for (const mutant of [undefined, 'still-leftover']) {
    const name = mutant ? `${MODEL}, the mutant ${mutant}` : MODEL, seen = [];
    const s = await openSession({ model: MODEL, nvram: 'off', camapp: '1', goOn: true, tokens: [], say() {}, onRecord() {} });
    const step = async (token) => { const r = await s.step(token); if (!r.ok) throw new Error(`${token}: ${r.error}`); return r; };
    try {
      // (the chart: what the mutant leaves behind holds the picture's histogram, and a flat picture's leaves the same screens)
      for (const t of ['wait:2500', 's1', 'scene:preset=chart,liveview=1']) await step(t);
      if (mutant) s.player.session.opts.mutant = mutant;
      for (let k = 0; k < 16; k++) for (const t of ['s1:down', 's2', 's1:up', 'wait:1200']) await step(t);
      for (const k of ['play', 'info', 'info', 'info', 'info', 'info', 'info', into, back, 'ok']) {
        const r = await step(k);
        seen.push([r.gui.trim().split('/').pop(), r.frame]);
        await step('wait:300');
      }
      const [play, detail, , again, detail2, , third, , after, wizard] = seen, all = seen.map(([g, f]) => `${g} ${f.slice(0, 8)}`).join(', ');
      const same = [play[1] === again[1] && again[1] === third[1], detail[1] === detail2[1] && detail[1] !== play[1], after[1] === play[1], wizard[0] === 'ID_ST_WIZARD_MENU_ENTRY'];
      ok(JSON.stringify(same) === JSON.stringify(mutant ? [false, false, false, false] : [true, true, true, true]), `${name}: the picture's screen, its details, the picture after the index view, the wizard: ${same} (${all})`);
    } catch (e) { ok(false, `${name}: ${e.message.slice(0, 400)}`); } finally { await s.close(); }
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = playIndexUnits(), units = process.argv.includes('--units');
  const r = units ? { checks: 0, bad: [] } : await playOldSession(), c = units ? { checks: 0, bad: [] } : await playOldControl(), l = units ? { checks: 0, bad: [] } : await leftoverSession();
  const n = u.checks + r.checks + c.checks + l.checks, bad = [...u.bad, ...r.bad, ...c.bad, ...l.bad];
  console.log(`the index view without the native play module: ${n - bad.length}/${n}`);
  bad.forEach((x) => console.log('  ', x));
  process.exit(bad.length ? 1 : 0);
}
