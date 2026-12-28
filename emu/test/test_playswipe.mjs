// Playback's touch swipe, and PLAY after a Pro Capture series, on the body of OM_EMU_MODEL (E143, E146, E147;
// docs/hle-gaps/4.8.md 4.8.51; X on all three)
//   CASES, one session each, --case NAME:
//     swipe        two pictures of the test's own frames (H-TESTFRAME), PLAY, a finger from left to right: during the swipe
//                  IMG1 shows a window of the scroll plane (five slots side by side, whose first is copied to the last),
//                  each picture copied into a slot is the test's own scale of its file, the composite's rows are the
//                  plane's, and the view after it is the previous picture's
//     vert         the same with a finger from top to bottom: the frame composes during it and the view after it is the
//                  same picture's
//     procap       Pro Capture (drive 39) with the menu opened and closed first, which gives the application the drive's
//                  sequence: numbered files, TAKE_MAIN back in Idle, PLAY's view is the last file's and LEFT the one
//                  before
//     procap-set   the drive written by the setting alone, the application's sequence the single drive's: the lab refuses
//                  its first capture by name (test_silentseq.mjs written), so here with the refusal off (the mutant
//                  procap-setting): the application goes on counting pictures not yet recorded, and PLAY takes its buffer
//                  from MM's bank 0; the same views
//     no-copy      (control, E143) swipe with the imgpro unit's copies left out of the display guard's frames: no frame
//     no-bank0     (control, E143) procap-set with MM's bank 0 unknown to the pipeline block: the decode is refused
//     displaced    (control, E143) procap with the open request displaced while a picture is recorded, as until 4.8.51:
//                  the session stops at one of TAKE's messages in those 5.3 ms. They come at the frames' starts, so S1's
//                  hold is stepped by 4 ms over a frame till one does (X: at the third). With S-IOEXP: under the
//                  expanders' own tasks, the default since, none came at any hold tried (500 to 900 ms, X)
//   node emu/test/test_playswipe.mjs [--case NAME]
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { expectedView } from './test_imgpipe.mjs';
import { open, consecutive, ownFrames, viewer, DRIVE, PLAY_SINGLE as SINGLE, VIEW } from './test_seqframes.mjs';

const SWIPING = 'SS_PLAY_SINGLE/ID_ST_T_PREV_NEXT';
const PRO_CAPTURE = 39, IDLE = 0;
const BANK0 = 0xB8000000;                      // MM's bank 0 on the three bodies (X)
const SLOT = 1940, SLOTS = 5, PLANE = 9856;    // the scroll plane (X): 970 pixels a slot, 4928 a row

export const CASES = {
  swipe: { drag: [200, 300, 700, 300], shows: 0 }, vert: { drag: [450, 150, 450, 450], shows: 1 },
  procap: { menu: true }, 'procap-set': { menu: false, mutant: 'procap-setting' },
  'no-copy': { drag: [200, 300, 700, 300], control: true }, 'no-bank0': { menu: false, control: true, mutant: 'procap-setting' }, displaced: { menu: true, control: true, env: { OM_IOEXP_TASK: 'off' } },
};
export const casesOf = (model) => Object.keys(CASES).filter((c) => model === 'E143' || !CASES[c].control);

export async function swipeSession(name) {
  const bad = [], c = CASES[name], tag = `${MODEL} ${name}`;
  let checks = 0, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try {
    Object.assign(process.env, c.env);
    x = await open([DRIVE, c.drag ? 0 : PRO_CAPTURE], c.mutant ?? null);
    for (const k of Object.keys(c.env ?? {})) delete process.env[k];
    const { pl, s, lab, ca, sim } = x, { imgpipe, imgpro } = sim.m.devices;
    ownFrames(x);
    const press = (k) => { x.key(k, 'down'); x.idle(150); x.key(k, 'up'); x.idle(1500); };
    const { read, differ, picture, compose, views } = await viewer(x);

    if (c.drag) {
      x.shoot(60); x.shoot(60);
      const files = x.files().map((f) => f.number);
      press('play');
      const before = views(files[1]);
      ok(files.length === 2 && x.gui() === SINGLE && before.ok, `${tag}: PLAY shows the second of ${files.length} pictures: ${x.gui()}, ${JSON.stringify(before)}`);
      if (name === 'no-copy') { const all = lab.img_filled; lab.img_filled = () => all().filter((f) => f.mode !== 1); }
      const runs0 = imgpro.runs, touch = (action, px, py) => {
        const q = pl.submit({ type: 'touch', action, x: Math.round(px), y: Math.round(py) });
        pl.tick();
        const r = pl.pop_result(q);
        if (!r || r.ok === false) throw new Error(r ? JSON.stringify(r).slice(0, 600) : `touch ${action}: no result after its tick`);
      };
      const settle = (ms) => { for (let t = 0; t < ms; t += 20) { x.idle(20); if (s.pending_touch()) pl.after_lab_time(pl.marks()); } };
      const [x0, y0, x1, y1] = c.drag, N = 6;
      touch('down', x0, y0);
      for (let i = 1; i <= N; i++) { x.idle(50); touch('move', x0 + (x1 - x0) * i / N, y0 + (y1 - y0) * i / N); x.idle(20); }
      touch('up', x1, y1);
      settle(60);
      // during it: the plane's slots, the picture in each and the window shown
      const e = compose(), img1 = e.planes?.IMG1 ?? {}, during = x.gui();
      if (c.control) {
        ok(during === SWIPING && e.errors.some((q) => q.name === 'IMG_EDGE_UNKNOWN'), `${tag} (control): the frame is refused: ${during}, ${e.status}, ${JSON.stringify(e.errors)}`);
        return { checks, bad };
      }
      const copies = imgpro.log.filter((r) => r.mode === 1 && r.n > runs0), wrap = copies.find((r) => r.src === BANK0 && r.dst === BANK0 + (SLOTS - 1) * SLOT);
      ok(during === SWIPING && e.status === 'NONE' && img1.result === 'drawn' && img1.base >= BANK0 && img1.base + 2 * VIEW[0] <= BANK0 + SLOT * SLOTS && img1.stride === PLANE && img1.w === VIEW[0],
        `${tag}: the frame composes from the scroll plane during the swipe: ${during}, ${e.status}, ${JSON.stringify(e.errors)}, ${JSON.stringify(img1)}`);
      ok(wrap?.bytes === SLOT && wrap.rows === VIEW[1] && wrap.pitch === PLANE && wrap.src_pitch === PLANE, `${tag}: the first slot is copied to the last: ${JSON.stringify(copies)}`);
      // each copied picture: the test's scale of one of the two files, at its place; both files are there
      const pics = files.map(picture), found = copies.filter((r) => r !== wrap && r.dst >= BANK0 && r.dst < BANK0 + PLANE).map((r) => {
        const run = imgpipe.log.findLast((q) => q.dst === r.src), got = read(r.dst, r.pitch, r.bytes >> 1, r.rows);
        return pics.findIndex((p) => run && differ(got, expectedView(p, ...VIEW, run.taps?.[0] ?? null, run.reduction ?? null).out) === 0);
      });
      ok(found.length >= 2 && found.every((k) => k >= 0) && new Set(found).size === 2, `${tag}: each slot written holds the test's scale of a file, both files among them: ${found}`);
      // the composite's rows are the plane's from one column on, both pictures or the one
      const w = SLOT * SLOTS >> 1, plane = read(BANK0, PLANE, w, VIEW[1]), top = img1.y0 ?? 0;
      const same = (dx, y) => { for (let q = 0; q < VIEW[0]; q++) if ((e.words[(y + top) * e.header.width + q] & 0xff) !== plane[2 * (y * w + dx + q)]) return false; return true; };
      // (IMG1's address is a multiple of 16: the window starts there or up to 7 pixels on; the plane may hold the same
      // two pictures twice)
      const from = (img1.base - BANK0) / 2, at = Array.from({ length: 8 }, (_, k) => from + k).find((dx) => same(dx, 0) && same(dx, 77));
      const rows = at === undefined ? 0 : Array.from({ length: VIEW[1] }, (_, y) => y).filter((y) => same(at, y)).length;
      ok(rows === VIEW[1], `${tag}: the composite is the plane's from column ${at}, IMG1's address column ${from}: ${rows} rows`);
      settle(2400);
      const after = views(files[c.shows]);
      ok(x.gui() === SINGLE && after.ok, `${tag}: after it the view is the file ${files[c.shows]}'s: ${x.gui()}, ${JSON.stringify(after)}`);
      ok(['S-IMGPRO', 'A-IMGPRO-2', 'S-IMGPIPE'].every((q) => pl.stand_ins_in_use().includes(q)), `${tag}: S-IMGPRO, A-IMGPRO-2 and S-IMGPIPE listed`);
      return { checks, bad };
    }

    if (c.menu) { press('menu'); press('menu'); }
    if (name === 'displaced') {
      // (the race needs the AF maker-note fill without its copy's 1 ms, A-IMGPRO-1: as test_seqframes.mjs's quick controls)
      lab.hook(A(0x509B08F0), (h, r) => h.finish(r, {}), 'test: the AF maker-note fill at once', true);
      const own = ca.takepic_burst_picture.bind(ca);
      ca.takepic_burst_picture = (shot) => { const held = ca.takepic_held; ca.takepic_held = { id: shot, used: false, native: true }; own(shot); ca.takepic_held = held; };
      let said = null, s1 = 600;
      for (; said === null && s1 < 620; s1 += 4) try { x.shoot(700, 2500, s1); } catch (e) { said = String(e?.message ?? e); }
      ok(/reading '0'/.test(said ?? ''), `${tag} (control): the session stops at a message of TAKE's (takepic_open finds no words of the request): ${said}, S1 held up to ${s1 - 4} ms, ${x.files().length} files`);
      return { checks, bad };
    }
    x.shoot(700, 6000);
    const files = x.files(), last = files.at(-1)?.number;
    ok(files.length > 2 && consecutive(files) && files.length === ca.images.length && x.state() === IDLE, `${tag}: ${files.length} files one after the other for ${ca.images.length} pictures, TAKE_MAIN in ${x.state()}`);
    if (name === 'no-bank0') {
      imgpipe.mm_bank0 = () => null;
      let said = null;
      try { press('play'); } catch (e) { said = String(e?.message ?? e); }
      ok(/om1\.imgpipe UNKNOWN write/.test(said ?? '') && imgpipe.runs === 0, `${tag} (control): PLAY's decode is refused: ${said?.slice(0, 200)}`);
      return { checks, bad };
    }
    press('play');
    const v = views(last), inBank0 = v.work === BANK0;
    ok(x.gui() === SINGLE && v.ok && inBank0 === (name === 'procap-set'), `${tag}: PLAY shows the last file, its work buffer ${inBank0 ? '' : 'not '}in MM's bank 0: ${x.gui()}, ${JSON.stringify(v)}`);
    press('left');
    const p = views(last - 1);
    ok(x.gui() === SINGLE && p.ok, `${tag}: LEFT shows the one before: ${x.gui()}, ${JSON.stringify(p)}`);
    // PLAY again leaves, and a single picture is taken
    press('play');
    x.group(DRIVE, 0);
    x.shoot(60);
    ok(x.files().length === files.length + 1 && x.state() === IDLE, `${tag}: a single picture after it: ${files.length} files, then ${x.files().length}, TAKE_MAIN in ${x.state()}`);
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); checks++; }
  finally { try { x?.pl.close_session(); } catch { /* closed */ } }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null;
  if (only && !CASES[only]) { console.error(`test_playswipe.mjs: no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  let failed = 0;
  for (const name of only ? [only] : casesOf(MODEL)) {
    const r = await swipeSession(name);
    console.log(`playback's swipe and Pro Capture, ${MODEL} ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
