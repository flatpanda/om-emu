// Subject detection's frames from S-SCENE's subjects (src/lab/subject.mjs, src/lab/scene.mjs subjectsAt; on E143 drawn
// from MDET's own frame table, src/lab/mdet.mjs, docs/om1-subject-spec.md 5.5):
//   subjectUnits (pure)  the rider's subject box against the pixels renderFrame draws for it, still and moving (its
//                        wrap); the race preset's racers and their helmets against theirs, two subjects apart; the box
//                        taken back through a DISP_FRAME transform and forward again; a record's four corners read back
//                        as FACE's converter reads them (0x50523fe3: centre and size)
//   subjectSession       bin/play.mjs on E143 with --a15 on and the moving scene's rider held still: with the camera's
//                        subject-detection setting (settings id 1682) at OFF no subject frame is drawn; at 1
//                        (MOTOR_SPORTS) none for the first offers (MDET's stabilisation registers the track at its
//                        seventh run, the firmware's delay), then DISP_FRAME draws a frame in its colour 3 along the
//                        rider's box as the panel shows it, from MDET's own frame table (the status's source, its
//                        writer's runs counted, S-SUBJECT not listed); at 16:9 and 3:4 the frame follows the aspect
//                        (LAF's pair from the offer's aspect code) and, with the rider so near that its box crosses
//                        the letterbox's clip, is cut there; on the EVF it lands on the rider too; at 4 (BIRD) the
//                        frame goes; the rider moving, each frame drawn lies on the rider at the scene time of the
//                        offer whose result the table holds, and the frame moves with it (on
//                        E143's default, TAKE's native route at the monitor's normal position, A-MONPINS-2, on the
//                        rider itself); at 0 it goes; --replay of the session log ends on the same frame
//   subjectEvfSession    a headless Player on E143 started on the EVF (E143's default, control camapp 3): MDET's
//                        frame on the rider, the face plane at the application's EVF level (IMG3 FMT 2, PLANC 0x1074:
//                        api_disp's transmittance 70 for the EVF's face layer, docs/hle-gaps/4.3.md 4.3.41); after MENU
//                        in and out IMG1 back on (H-REQ's request sent again at the through image's restart) and the
//                        frame on the rider again
//   subjectEvfSwitchSession  a headless Player on E143 under camapp 1 (the lab's own LV switch) started on the TFT,
//                        LV to the EVF: MDET's table follows, the EVF has no frame plane (the open gap, spec 5.6); MENU
//                        in and out sets it up natively (PLANC 0x1100) and A19 draws the frame on the rider. The same
//                        under camapp 3 (4.3.41): no frame plane after LV either; MENU in takes IMG1 off on the EVF
//                        (the application's cmd 28), MENU out restarts the through image and H-REQ's request puts it
//                        back (S-THROUGH), so the plane at PLANC 0x1074 shows DISP_FRAME's buffer and the frame lies
//                        on the rider
//   subjectRaceSession   a headless Player on E143 with the race preset's two racers held still: no frame after six
//                        offers, then two frames, each on its racer, MDET's subjects with their helmets; at OFF none.
//                        On the default (native) route the monitor's word 0 (the normal position) and no mirror bit
//                        in the frame mode, the frames on the racers; under --take stand-in no bit, on the racers;
//                        the control: the mutant monpins-selfie (position 4) sets the bit and draws the frames on the
//                        racers' mirror images, and with the bit cleared by the lab they come back on the racers
//   subjectStandInSession  a headless Player on E143 with the mdet facts taken away (a body where MDET_DL does not run
//                        natively): S-SUBJECT writes the frame table, the frame drawn on the still rider at once, the
//                        status's source S-SUBJECT's, no MDET request; at OFF the frame goes
//   node emu/test/test_subject.mjs [--pure]
import fs from 'node:fs';
import path from 'node:path';
import * as SC from '../src/lab/scene.mjs';
import { SENSOR_FRAME } from '../src/lab/lvarea.mjs';
import { transformOf, toMdet, corners } from '../src/lab/subject.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
// the rider alone, held still at its preset's distance (8 m), in focus
export const riderScene = (speed = 0) => {
  const s = SC.applySceneChange(SC.defaultScene(), { preset: 'moving', layer: { index: 1, speed } });
  s.layers = s.layers.filter((l) => l.pattern === 'rider');
  return s;
};
// the race preset's two racers held still (name: that layer alone)
const raceScene = (name = null) => {
  let s = SC.applySceneChange(SC.defaultScene(), { preset: 'race' });
  s = SC.applySceneChange(s, { layer: { index: 1, speed: 0 } });
  s = SC.applySceneChange(s, { layer: { index: 2, speed: 0 } });
  if (name) s.layers = s.layers.filter((l) => l.name === name);
  return s;
};

// The monitor's position and the mirrored frames (A-MONPINS-1, A-MONPINS-2, docs/hle-gaps/4.7.md 4.7.21, 4.7.24;
// E143's addresses): the lab's idle image holds UI_IN's monitor switches 0x2403, 0x2402, 0x2401 at 1, 1, 0 since
// 2026-12-13, the normal position (the Shooting module's word 0x6035e87c & 15 reads 0); 0, 1, 0 (the mutant
// monpins-selfie, the start before) gives 4, the selfie position. TAKE's own frame-mode request (the native route)
// sets the mirror bit 0x80 of the frame mode 0xa3209010 exactly at position 4, and DISP_FRAME then draws each subject
// frame mirrored about the TFT panel's centre (x -> 900 - x, its 900-wide output); S-TAKEFRAME's mode (the stand-in
// route) never has the bit
const MONITOR_POSITION = 0x6035e87c, FRAME_MODE = 0xa3209010, FRAME_MIRROR = 0x80, PANEL_W = 900;
// S-SCENE's boxes (fractions of its 4:3 frame) on output dev's panel, where H-REQ's request shows the frame: the
// application's own 4:3 area (src/lab/lvarea.mjs; X, test/test_lvarea.mjs)
const AREA = { tft: [[800, 600], [50, 0]], evf: [[1440, 1080], [80, 4]] };
export const onPanel = (box, dev) => box.map((u, i) => AREA[dev][1][i % 2] + u * AREA[dev][0][i % 2]);
const mirrored = (b) => [PANEL_W - b[2], b[1], PANEL_W - b[0], b[3]];

// (renderFrame keeps a still layer's drawing by its pattern's name: a frame of another scene takes its place)
const forget = () => { SC.renderFrame(SC.applySceneChange(SC.defaultScene(), { preset: 'grey' }), 8, 6, 0, 1, 1); };
// The bounding box [x0, y0, x1, y1] (pixels, x1 / y1 exclusive) of the rider renderFrame draws: its pixels brighter
// than the empty layer's black (than min: a brighter part of it), above the ground strip (the rows whose first pixel
// is bright)
function drawnBox(frame, min = 50) {
  const [w, h, rows] = frame, Y = (x, y) => rows[y][2 * x];
  let x0 = w, x1 = -1, y0 = h, y1 = -1, ground = h;
  for (let y = 0; y < h; y++) {
    if (Y(0, y) > 50) { ground = Math.min(ground, y); continue; }
    for (let x = 0; x < w; x++) if (Y(x, y) > min) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
  }
  return [x0, y0, x1 + 1, min === 50 && ground < h ? ground : y1 + 1];
}

export function subjectUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const W = 324, H = 216, near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
  // still, and moving at two times when the whole rider is in the frame (at 2.0 s through the layer's wrap)
  for (const [speed, t] of [[0, 0], [3, 0.4], [3, 2.0]]) {
    const sc = riderScene(speed);
    const subs = SC.subjectsAt(sc, t, H / W);
    const drawn = drawnBox(SC.renderFrame(sc, W, H, t, 1, 1));
    ok(subs.length === 1 && subs[0].subject === 'motorsports' && subs[0].layer === 'midground',
      `speed ${speed}, t ${t}: one motorsports subject, got ${JSON.stringify(subs)}`);
    const px = subs.length ? subs[0].box.map((v, i) => v * (i % 2 ? H : W)) : null;
    ok(px !== null && near(px, drawn, 1.5), `speed ${speed}, t ${t}: the subject box ${JSON.stringify(px?.map((v) => +v.toFixed(1)))} is the rider renderFrame draws ${JSON.stringify(drawn)}`);
  }
  ok(SC.subjectsAt(SC.applySceneChange(SC.defaultScene(), { preset: 'chart' })).length === 0, 'the chart has no subject');
  // the race preset: each racer alone, its subject box and its helmet's against what renderFrame draws, with white in the
  // place of all of the racer that is no shadow, or of its helmet alone, whatever their colours are; the control: a helmet
  // half its height lower. Both racers in one scene are two subjects with a helmet each, apart
  const white = (name, part, run) => {
    const own = SC.PATTERNS[name], o = [0, 0, 0, 0];
    SC.PATTERNS[name] = (X, Y, p) => { own(X, Y, o); const v = o[3] > 0.9 && (part === null || own.partAt(X, Y) === part) ? 1 : 0; p[0] = p[1] = p[2] = p[3] = v; };
    try { return run(); } finally { SC.PATTERNS[name] = own; }
  };
  for (const name of ['far', 'near']) {
    const sc = raceScene(name), [sub] = SC.subjectsAt(sc, 0, H / W), { pattern } = sc.layers[0];
    const [all, helmet] = [null, 'helmet'].map((part) => { forget(); return drawnBox(white(pattern, part, () => SC.renderFrame(sc, W, H, 0, 1, 1))); });
    forget();
    const px = (b) => b.map((v, i) => v * (i % 2 ? H : W));
    ok(sub?.subject === 'motorsports' && sub.layer === name && near(px(sub.box), all, 1.5) && sub.parts.helmet && near(px(sub.parts.helmet), helmet, 1.5) && !near(px(sub.parts.helmet).map((v, i) => (i & 1 ? v + (helmet[3] - helmet[1]) / 2 : v)), helmet, 1.5),
      `race, ${name}: the subject box ${JSON.stringify(sub && px(sub.box).map(Math.round))} and its helmet ${JSON.stringify(sub?.parts?.helmet && px(sub.parts.helmet).map(Math.round))} are the racer and helmet drawn ${JSON.stringify(all)} ${JSON.stringify(helmet)}`);
  }
  const both = SC.subjectsAt(raceScene(), 0, H / W);
  ok(both.length === 2 && both.every((x) => x.parts.helmet) && (both[0].box[2] <= both[1].box[0] || both[1].box[2] <= both[0].box[0]),
    `race: two motorsport subjects side by side, each with its helmet: ${JSON.stringify(both.map((x) => x.box.map((v) => +v.toFixed(3))))}`);
  ok(JSON.stringify(SC.subjectsAt(riderScene(0), 0, H / W)[0].parts) === '{}', 'the rider has no part');
  // a long lens: the frame on the layer narrower than the pattern's extent, which the picture shows cut at half a wrap
  // (drawLayer). Each column of it is one copy's, so a layer's boxes never overlap: at 150 mm one rider at time 0, with
  // the box that is its extent cut so. The control: a wide lens sees two copies at a time, apart
  const at = (preset, mm) => SC.applySceneChange(SC.applySceneChange(SC.defaultScene(), { preset }), { focal_mm: mm });
  const one = SC.subjectsAt(at('moving', 150), 0, 3 / 4), over = [];
  ok(one.length === 1 && one[0].box[0] === 0 && one[0].box[2] === 1, `moving, 150 mm, t 0: one rider: ${JSON.stringify(one.map((x) => x.box.map((v) => +v.toFixed(2))))}`);
  let pairs = 0;
  for (const [preset, mm] of [['moving', 150], ['moving', 300], ['race', 150], ['race', 25], ['moving', 12]]) for (let i = 0; i < 60; i++) {
    const s = SC.subjectsAt(at(preset, mm), i / 20, 3 / 4);
    s.forEach((a, j) => s.slice(j + 1).filter((b) => b.layer === a.layer).forEach((b) => {
      pairs++;
      if (Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]) > 1e-9) over.push(`${preset} ${mm} mm, t ${i / 20}`);
    }));
  }
  ok(pairs > 0 && !over.length, `the boxes of one layer's copies do not overlap (${pairs} pairs): ${over.slice(0, 4).join('; ') || 'none'}`);
  // DISP_FRAME's TFT transform for 4:3 (the table 0x60365754's first output, row 0: 900 x 600, x 10/8 + 50, y 10/8,
  // clip 50..850 x 0..600, D) as its 24 bytes
  const bytes = new Uint8Array(new Int16Array([900, 600, 10, 8, 10, 8, 50, 0, 50, 0, 850, 600]).buffer);
  const tr = transformOf(bytes);
  ok(tr.x.num === 10 && tr.x.den === 8 && tr.x.off === 50 && tr.y.off === 0 && tr.x.clip[1] === 850 && tr.y.clip[1] === 600, `the transform's fields: ${JSON.stringify(tr)}`);
  const fwd = (m) => [m[0] * 10 / 8 + 50, m[1] * 10 / 8, m[2] * 10 / 8 + 50, m[3] * 10 / 8];
  const plane = [306.25, 255, 596.25, 558.75], m = toMdet(plane, tr);
  ok(near(fwd(m), plane, 1), `a plane box back to MDET's coordinates and forward again: ${JSON.stringify(m)} -> ${JSON.stringify(fwd(m))}`);
  ok(JSON.stringify(toMdet([0, 100, 40, 200], tr)) === 'null', 'a box left of the clip rectangle has no record');
  ok(toMdet([10, -20, 300, 700], tr)[0] === 0 && toMdet([10, -20, 300, 700], tr)[1] === 0 && toMdet([10, -20, 300, 700], tr)[3] === 480, 'a box over the clip rectangle is clipped to it');
  // FACE's converter (0x50523fe3): centre x = w0 + (w2 - w0) / 2, centre y = w1 + (w5 - w1) / 2, width w2 - w0,
  // height w5 - w1, of the record's halfwords w0..w7
  const c = corners([204, 203, 436, 447]);
  ok(JSON.stringify([c[0] + (c[2] - c[0]) / 2, c[1] + (c[5] - c[1]) / 2, c[2] - c[0], c[5] - c[1]]) === '[320,325,232,244]', `the corners read back as FACE reads them: ${JSON.stringify(c)}`);
  return { checks, bad };
}

// The share of each edge of the panel box (x0, y0, x1, y1) that has a frame pixel of colour rgb within tol pixels of it
// (outside the 4:3 image area the frame is clipped: an edge there is checked at the clip), as [left, top, right, bottom]
function edgeCover(png, box, rgb, tol = 4, clip = [50, 0, 850, 600]) {
  const [w, h, rows] = png, is = (x, y) => x >= 0 && y >= 0 && x < w && y < h && rows[y][3 * x] === rgb[0] && rows[y][3 * x + 1] === rgb[1] && rows[y][3 * x + 2] === rgb[2];
  return edgeCoverBy(is, box, tol, clip);
}
// The same over a predicate is(x, y): the pixel is the frame's
export function edgeCoverBy(is, box, tol = 4, clip = [50, 0, 850, 600]) {
  const b = [Math.max(box[0], clip[0]), Math.max(box[1], clip[1]), Math.min(box[2], clip[2]), Math.min(box[3], clip[3])].map(Math.round);
  const band = (fixed, along, vertical) => {
    let hit = 0, n = 0;
    for (let a = along[0] + tol; a < along[1] - tol; a++) {
      n++;
      for (let d = -tol; d <= tol; d++) if (vertical ? is(fixed + d, a) : is(a, fixed + d)) { hit++; break; }
    }
    return n ? hit / n : 0;
  };
  return [band(b[0], [b[1], b[3]], true), band(b[1], [b[0], b[2]], false), band(b[2], [b[1], b[3]], true), band(b[3], [b[0], b[2]], false)];
}

// The outline of the panel box beyond the clip rectangle (more than 2 * tol past it, on a w x h panel): the share of its
// pixels with a frame pixel within tol, and their number
function beyondClip(png, box, rgb, clip, tol = 4) {
  const [w, h, rows] = png, [x0, y0, x1, y1] = box.map(Math.round), pts = [];
  for (let x = x0; x <= x1; x++) pts.push([x, y0], [x, y1]);
  for (let y = y0; y <= y1; y++) pts.push([x0, y], [x1, y]);
  const past = pts.filter(([x, y]) => x >= tol && y >= tol && x < w - tol && y < h - tol && (x < clip[0] - 2 * tol || y < clip[1] - 2 * tol || x > clip[2] + 2 * tol || y > clip[3] + 2 * tol));
  const is = (x, y) => rgb.every((v, k) => rows[y][3 * x + k] === v);
  const hit = ([x, y]) => { for (let d = -tol; d <= tol; d++) if (is(x + d, y) || is(x, y + d)) return true; return false; };
  return { share: past.length ? past.filter(hit).length / past.length : 0, n: past.length };
}

export async function subjectSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const out = path.join(J, 'out/test-subject');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  process.env.OM_CHECK_OUT = out;
  const { withPlay } = await import('../checks/lib/playhttp.mjs');
  const { read_png } = await import('../checks/lib/png.mjs');
  const sha = (b) => Buffer.from(b).toString('base64').length + ':' + Buffer.from(b).subarray(-64).toString('hex');
  const png = (b) => { const f = path.join(out, 'f.png'); fs.writeFileSync(f, b); return read_png(f); };
  // the frame colour: DISP_FRAME's colour 3, grey 170 (its table 0x51016e3e, X: the drawn pixels)
  const GREY = [170, 170, 170];
  // the rider's box on the TFT at scene time t (the larger copy, while the moving layer wraps): S-SCENE's frame is
  // shown in the application's area (onPanel)
  const panelBox = (speed, t, depth_m = null) => {
    const scene = riderScene(speed);
    if (depth_m !== null) scene.layers[0].depth_m = depth_m;
    const [s] = SC.subjectsAt(scene, t, SENSOR_FRAME[1] / SENSOR_FRAME[0]).sort((a, b) => b.area - a.area);
    return s ? onPanel(s.box, 'tft') : null;
  };
  // S-SCENE's frame step (play.mjs SCENE_STEP_NS), S-TAKEMDET's offer pace, rounded up to whole milliseconds
  const STEP_MS = 67;
  // drawn: most of each edge (the GUI's items cover some of it: the exposure scale over the bottom edge, X)
  const drawn = (cover) => cover.every((c) => c >= 0.7), absent = (cover) => cover.every((c) => c < 0.2);
  const fmt = (c) => c.map((v) => v.toFixed(2)).join(' ');
  let last = null, dir = null;
  try {
    // (--lv-frames off: the list's frames, colour 3. With the frames the rider under the AF target is LAF's main subject,
    // drawn as the main frame, colour 4: test_afsubject.mjs, test_thrframes.mjs)
    await withPlay('subject', ['--idle', 'off', '--a15', 'on', '--debug-api', '--lv-frames', 'off'], async (pl) => {
      dir = pl.out;
      await pl.input({ type: 'scene', change: { liveview: true, preset: 'moving', layer: { index: 1, speed: 0 } } });
      await pl.input({ type: 'token', token: 'WAIT:100' });
      await pl.key('s1', 'down'); await pl.key('s1', 'up');         // the date prompt goes, the shooting screen comes
      await pl.input({ type: 'token', token: 'WAIT:300' });
      const still = panelBox(0, 0);
      let [f] = await pl.frame();
      let s = await pl.status();
      ok(absent(edgeCover(png(f), still, GREY)) && !s.camapp?.subject && !s.stand_ins.includes('S-SUBJECT'),
        `setting OFF: no subject frame (${fmt(edgeCover(png(f), still, GREY))}), status ${JSON.stringify(s.camapp?.subject ?? null)}`);
      const set = await pl.input({ type: 'token', token: 'SET:1682=1' });
      ok(set.record?.set?.read_back === 1, `the setting reads back 1 (MOTOR_SPORTS): ${JSON.stringify(set.record?.set ?? set.error)}`);
      // S-TAKEMDET offers a frame at most once per tick and per 1/15 s of lab time. Since 2026-12-13 a WAIT of one frame
      // step is two slices with a tick between (src/lab/play.mjs PlaySession wait), so one WAIT makes one or two offers
      // (X: 3, 5 and 8 offers after the first three WAITs; until then one WAIT was one tick, one offer). After the first
      // WAIT: MDET reports nothing before its seventh run (spec 5.4), so no frame yet
      const offer = async (n) => { for (let i = 0; i < n; i++) await pl.input({ type: 'token', token: `WAIT:${STEP_MS}` }); };
      await offer(1);
      [f] = await pl.frame();
      s = await pl.status();
      ok(absent(edgeCover(png(f), still, GREY)) && s.camapp?.subject?.frames === 0 && s.camapp?.mdet?.offers >= 2,
        `setting 1, the first offers: no frame before MDET registers the track (${fmt(edgeCover(png(f), still, GREY))}), ${JSON.stringify(s.camapp?.subject ?? null)}, offers ${s.camapp?.mdet?.offers}`);
      await offer(7);
      [f] = await pl.frame();
      s = await pl.status();
      const sub = s.camapp?.subject;
      ok(sub?.source === 'mdet' && sub?.kind === 1 && sub?.frames === 1 && sub?.aspect === 1 && sub?.device === 'tft' && sub?.writes > 0,
        `setting 1: MDET's own frame table holds one frame of kind 1 at aspect code 1 (4:3) on the TFT, written by its writer: ${JSON.stringify(sub ?? null)}`);
      ok(!s.stand_ins.includes('S-SUBJECT') && s.stand_ins.includes('S-TAKEMDET') && s.stand_ins.includes('S-TAKEFRAME'),
        `setting 1: S-SUBJECT not listed (it wrote nothing), S-TAKEMDET and S-TAKEFRAME listed: ${s.stand_ins.filter((x) => /SUBJECT|MDET|TAKEFRAME/.test(x))}`);
      // E143's default runs TAKE natively (H-TAKEINIT listed), whose frame mode at the monitor's normal position has no
      // mirror bit (A-MONPINS-2; subjectRaceSession pins the bit at the selfie position and its controls): the moving
      // rider's frame is drawn on the rider. Until 2026-12-13 the start was at position 4 and it was drawn on the
      // rider's mirror image
      const mirror = false;
      ok(s.stand_ins.includes('H-TAKEINIT') && s.stand_ins.includes('A-MONPINS-2') && !s.stand_ins.includes('A-MONPINS-1'),
        `the default session runs TAKE's native route (H-TAKEINIT listed) at the normal position: ${s.stand_ins.filter((x) => /TAKE|MONPINS/.test(x))}`);
      ok(drawn(edgeCover(png(f), still, GREY)), `setting 1: DISP_FRAME draws the frame on the rider's box ${JSON.stringify(still.map(Math.round))}: edges ${fmt(edgeCover(png(f), still, GREY))}`);
      // the still aspects 16:9 and 3:4 (settings id 269: DISP_FRAME's aspect codes 3 and 9): LAF's pair follows the
      // offers' code, while the image keeps its area under the running histogram (play.mjs hist_quiet), and the frame the
      // letterbox's clip (the TFT's rows: 16:9 clip y 47..553, 3:4 clip x 225..675)
      // The rider at 8 m lies inside both clips, so at each aspect it comes nearer too, to where its box crosses the
      // clip: the frame is cut there (S-DML's boxes are taken back through DISP_FRAME's transform, whose clip cuts
      // them), with nothing of its outline drawn beyond. The step is a large one: over a small one MDET keeps the
      // track's centre or its whole box (X: at 16:9 from 8 m to 6.8 m the frame lies 8 pixels above the rider's box)
      const DEPTH = riderScene(0).layers[0].depth_m, depth = async (m) => {
        await pl.input({ type: 'scene', change: { layer: { index: 1, depth_m: m } } });
        await offer(8);                            // (a new track is registered at MDET's seventh run)
      };
      for (const [value, clip, near] of [[3, [0, 47, 900, 553], 5], [9, [225, 0, 675, 600], 4]]) {
        await pl.input({ type: 'token', token: `SET:269=${value}` });
        await offer(2);
        [f] = await pl.frame();
        s = await pl.status();
        const cover = edgeCover(png(f), still, GREY, 4, clip);
        ok(s.camapp?.subject?.aspect === value && s.camapp.subject.frames === 1 && drawn(cover),
          `aspect code ${value}: the frame on the rider: edges ${fmt(cover)}, ${JSON.stringify(s.camapp?.subject ?? null)}`);
        await depth(near);
        [f] = await pl.frame();
        s = await pl.status();
        const box = panelBox(0, 0, near), cut = edgeCover(png(f), box, GREY, 4, clip), past = beyondClip(png(f), box, GREY, clip);
        ok(s.camapp?.subject?.frames === 1 && drawn(cut) && past.n > 60 && past.share < 0.1,
          `aspect code ${value}, the rider at ${near} m, its box ${JSON.stringify(box.map(Math.round))}: the frame cut at the clip ${JSON.stringify(clip)}: edges ${fmt(cut)}, ${past.share.toFixed(2)} of the ${past.n} outline pixels beyond it drawn, ${JSON.stringify(s.camapp?.subject ?? null)}`);
        await depth(DEPTH);
      }
      await pl.input({ type: 'token', token: 'SET:269=1' });
      await offer(1);
      await pl.input({ type: 'token', token: 'SET:1682=4' });
      await pl.input({ type: 'token', token: 'WAIT:200' });
      // with MDET and DISP_FRAME on core 3 (the default since 2026-12-02) the change of kind made at the WAIT's tick is
      // drawn at DISP_FRAME's next turn, after the swap of the frame it drew last (a display frame later, X): one more
      // short WAIT
      await pl.input({ type: 'token', token: 'WAIT:50' });
      [f] = await pl.frame();
      s = await pl.status();
      ok(absent(edgeCover(png(f), still, GREY)) && s.camapp?.subject?.frames === 0, `setting 4 (BIRD): no frame on the rider (${fmt(edgeCover(png(f), still, GREY))}), ${JSON.stringify(s.camapp?.subject ?? null)}`);
      // the rider moving at 3 m/s (about 32 panel pixels per offer; it wraps across the panel every 2.25 s of scene time,
      // and MDET registers each new track after six hits): one offer per WAIT until three frames are drawn while the
      // rider is wholly inside the 4:3 image area, each on the rider at the scene time of the offer whose result the
      // table holds or of the one before: the published frame shows DISP_FRAME's buffer latched at the display boundary
      // it was composed at, and the published status can follow an offer made in the tick at that boundary, whose
      // buffer awaits the next one (spec 5.5), or of the one before that: an offer at which LAF's tracking status
      // changes (the rider entering or leaving the AF area) writes no table, so the table can hold the result of the
      // offer before it (spec 5.7); the frame moving with it, until it has stood at three places. On the rider: its top
      // and bottom edges on the rider's, its two sides centred on the rider's (within 6 pixels) and its width the rider's
      // or up to 15 % less: MDET keeps a track's size from its registration (spec 5.6, tracks across a change of scene),
      // and a track registered as the rider comes in at the panel's left edge can take the size of a detection of the
      // rider partly outside MDET's frame (X, 2026-12-03: 218 wide for the rider's 232 for the whole pass, its sides 10
      // panel pixels inside the rider's), which of the offers registers it following their phase against the scene's time
      const sides = (p, b) => {
        const [w, , rows] = p, y0 = Math.round(b[1]) + 10, y1 = Math.round(b[3]) - 10, xs = [];
        for (let x = Math.max(0, Math.round(b[0]) - 40); x < Math.min(w, Math.round(b[2]) + 40); x++) {
          let n = 0;
          for (let y = y0; y < y1; y++) if (rows[y][3 * x] === GREY[0] && rows[y][3 * x + 1] === GREY[1] && rows[y][3 * x + 2] === GREY[2]) n++;
          if (n >= 0.7 * (y1 - y0)) xs.push(x);
        }
        return xs.length ? [xs[0], xs[xs.length - 1] + 1] : null;
      };
      const onRider = (p, b) => {
        const c = edgeCover(p, b, GREY), sd = sides(p, b), bw = b[2] - b[0];
        const ok = c[1] >= 0.7 && c[3] >= 0.7 && sd !== null && Math.abs((sd[0] + sd[1]) / 2 - (b[0] + b[2]) / 2) <= 6 && sd[1] - sd[0] <= bw + 8 && sd[1] - sd[0] >= 0.85 * bw;
        return [ok, c, sd];
      };
      await pl.input({ type: 'token', token: 'SET:1682=1' });
      await pl.input({ type: 'scene', change: { layer: { index: 1, speed: 3 } } });
      const seen = [];
      for (let i = 0; i < 60 && new Set(seen).size < 3; i++) {
        await offer(1);
        [f] = await pl.frame();
        s = await pl.status();
        const t = s.camapp?.subject?.t ?? null;
        if (!s.camapp?.subject?.frames || t === null) continue;
        const cand = [t, t - 1 / 15, t - 2 / 15].map((u) => [u, panelBox(3, u)]).filter(([, b]) => b && b[0] > 50 && b[2] < 850)   // (a box cut at the area's edge ends on it)
          .map(([u, b]) => [u, mirror ? mirrored(b) : b]);
        // a sample whose newest candidate (the offer's own time) lies outside the 4:3 area cannot be judged: with DISP_FRAME
        // on core 3 (the default since 2026-12-02) the frame drawn is most often that offer's
        if (cand.length < 2 || cand[0][0] !== t) continue;
        const p = png(f), covers = cand.map(([u, b]) => [u, b, ...onRider(p, b)]), hit = covers.find(([, , r]) => r);
        ok(hit, `moving ${seen.length}: the frame lies on the rider${mirror ? '\'s mirror image' : ''} at scene time ${t} or one or two offers before: ${covers.map(([u, b, , c, sd]) => `${u.toFixed(3)} box ${JSON.stringify(b.map(Math.round))} edges ${fmt(c)} sides ${JSON.stringify(sd)}`).join('; ')}`);
        if (hit) seen.push(`${Math.round(hit[1][0])}..${Math.round(hit[1][2])}`);
      }
      ok(new Set(seen).size === 3, `the frame moves with the rider: its sides at ${JSON.stringify(seen)}`);
      await pl.input({ type: 'token', token: 'SET:1682=0' });
      await pl.input({ type: 'token', token: 'WAIT:200' });
      s = await pl.status();
      ok(s.camapp?.subject?.frames === 0, `setting OFF again: the frames go: ${JSON.stringify(s.camapp?.subject ?? null)}`);
      await pl.input({ type: 'token', token: 'SET:1682=1' });
      await pl.input({ type: 'token', token: 'WAIT:120' });
      [last] = await pl.frame();
    });
    const log = path.join(dir, 'session.json');
    await withPlay('subject-replay', ['--a15', 'on', '--debug-api', '--lv-frames', 'off', '--replay', log], async (pl) => {
      await pl.wait_phase((st) => st.phase === 'stopped' || st.phase === 'running', 120);
      const [f] = await pl.frame();
      ok(sha(f) === sha(last), 'the replay ends on the same frame');
    });
  } catch (e) { bad.push(`session: ${e.message.slice(0, 600)}`); }
  fs.rmSync(out, { recursive: true, force: true });
  return { checks, bad };
}

// A headless Player on E143 with the moving scene's rider held still on the live view (race: the race preset's two
// racers instead, both held still), the date prompt gone; device: the output it starts on; mdet: false takes the mdet
// facts away before the session opens (the CamApp reads them once, at its construction) and puts them back after.
// fn({pl, s, idle, cover, boxes, ok}): boxes, the subjects' boxes on that output's panel, the larger first; cover(i)
// composes a frame and gives the share of each edge of box i (default 0) with DISP_FRAME's colour 3 as the composite's
// word (Cr 128, Cb 128, Y 170) on that output (the EVF's plane drawn at twice its size, its 4:3 area the whole panel);
// camapp: the Player's camapp (null: the body's default, control camapp 3 on E143); mutant: the Player's x_mutant
async function inProcess(what, { device = 'tft', mdet = true, race = false, camapp = null, mutant = null, take = null }, fn) {
  const bad = [];
  let checks = 0;
  const ok = (cond, msg) => { checks++; if (!cond) bad.push(msg); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device, ...(camapp ? { camapp } : {}), ...(mutant ? { x_mutant: mutant } : {}), ...(take ? { take } : {}) },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  const facts = MODEL_INFO.mdet, GREY = (128 << 16) | (128 << 8) | 170;
  try {
    if (!mdet) delete MODEL_INFO.mdet;
    try { pl.open_session(); } finally { MODEL_INFO.mdet = facts; }
    const s = pl.session, lab = s.lab;
    const idle = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6);
    // the subjects' boxes on output dev's panel, the larger first; cover(i, dev) on the output shown, dev
    const boxesOn = (dev) => {
      return SC.subjectsAt(race ? raceScene() : riderScene(0), 0, SENSOR_FRAME[1] / SENSOR_FRAME[0]).sort((a, b) => b.area - a.area)
        .map((r) => onPanel(r.box, dev));
    };
    const boxes = boxesOn(device);
    // mirror: the box mirrored about the TFT panel's centre (mirrored above), where DISP_FRAME draws it at the
    // monitor's position 4
    const cover = (i = 0, dev = device, mirror = false, frame = null) => {
      const [w, h, words] = frame ?? s.frame('boundary', false), clip = dev === 'evf' ? [0, 0, 1600, 1200] : [50, 0, 850, 600], b = boxesOn(dev)[i];
      return edgeCoverBy((x, y) => x >= 0 && y >= 0 && x < w && y < h && words[y * w + x] === GREY, mirror ? mirrored(b) : b, 4, clip);
    };
    if (race) {
      s.scene_input({ liveview: true, preset: 'race' });
      s.scene_input({ layer: { index: 1, speed: 0 } });
      s.scene_input({ layer: { index: 2, speed: 0 } });
    } else s.scene_input({ liveview: true, preset: 'moving', layer: { index: 1, speed: 0 } });
    idle(100);
    s.key('s1', 'down'); s.camapp.pump(); idle(100); s.key('s1', 'up'); s.camapp.pump();
    idle(300);
    await fn({ pl, s, idle, cover, boxes, ok });
  } catch (e) { bad.push(`${what}: ${e.stack.slice(0, 900)}`); }
  try { pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

// Two racers (S-SCENE's race preset, held still): no frame after six offers (MDET's stabilisation registers a new
// track at its seventh run), two frames, each on its racer, after the eighth (the seventh's frame drawn into
// DISP_FRAME's other buffer, spec 5.5), from MDET's table of two list records (each racer's helmet combined
// with its body, test_mdet.mjs; the list frames are the bodies'); OFF: both go. The racers stand apart from the
// panel's centre, so a mirrored frame misses its racer: on E143's default (the native route, TAKE's frame mode) at
// the monitor's normal position (A-MONPINS-2, above) each frame is drawn on its racer; under --take stand-in
// (S-TAKEFRAME's mode) on its racer; the controls: the mutant monpins-selfie (the start at the selfie position 4,
// A-MONPINS-1) sets the bit and each frame is drawn on its racer's mirror image, and with the bit cleared in the frame
// mode after the frames came (the lab's write, nothing else changed) each frame is back on its racer at DISP_FRAME's
// next draws
export async function subjectRaceSession() {
  const rs = [await raceSession(null), await raceSession('stand-in'), await raceSession(null, false, true), await raceSession(null, true, true)];
  return { checks: rs.reduce((n, r) => n + r.checks, 0), bad: rs.flatMap((r) => r.bad) };
}
function raceSession(take, unmirror = false, selfie = false) {
  const what = `race session${take ? `, --take ${take}` : ''}${selfie ? ', the control: the selfie position (monpins-selfie)' : ''}${unmirror ? ', the mirror bit cleared' : ''}`;
  return inProcess(what, { race: true, take, ...(selfie && { mutant: 'monpins-selfie' }) }, ({ pl, s, idle, cover, boxes, ok }) => {
    const m = s.camapp.mdet, upTo = (n) => { for (let i = 0; i < 20 && m.offers < n; i++) idle(70); return m.offers; };
    const native = s.opts.take === 'native', fmt = (cs) => cs.map((c) => c.map((v) => v.toFixed(2))).join(' / ');
    ok(native === (take === null), `${what}: the route ${s.opts.take ?? 'stand-in'} (E143's default native, --take stand-in the stand-in route)`);
    s.step('SET:1682=1');
    // the four edges from one frame: each cover() takes a frame at the next boundary, so four of them ran lab time
    // 67 ms on, which since H-AUDSTART ran before the lens's start (docs/hle-gaps/4.1.md 4.1.42) reached the next
    // offer on the stand-in route (X: the sixth at 4540.5 ms, the seventh's step at 4600) and its frames
    const n6 = upTo(6), f0 = s.frame('boundary', false), c0 = [0, 1].flatMap((i) => [cover(i, 'tft', false, f0), cover(i, 'tft', true, f0)]), st0 = s.camapp.status().subject;
    ok(boxes.length === 2 && n6 === 6 && st0?.frames === 0 && c0.every((c) => c.every((v) => v < 0.2)),
      `${what}, ${n6} offers: no frame yet: edges ${fmt(c0)}, ${JSON.stringify(st0 ?? null)}`);
    upTo(8);
    // the firmware's rule: the mirror bit exactly at position 4 on TAKE's own frame mode
    const pos = s.lab.sim.read(MONITOR_POSITION, 1)[0] & 15, mode = s.lab.sim.read(FRAME_MODE, 1)[0];
    let mirror = native && pos === 4;
    ok(pos === (selfie ? 4 : 0) && !!(mode & FRAME_MIRROR) === mirror && mirror === (native && selfie),
      `${what}: the monitor's position ${pos}, the frame mode 0x${mode.toString(16)}: the mirror bit ${mirror ? 'set' : 'clear'}`);
    if (unmirror) {
      s.lab.sim.write(FRAME_MODE, Uint8Array.of(mode & ~FRAME_MIRROR));
      for (let i = 0; i < 3; i++) idle(70);
      mirror = false;
    }
    const c1 = [cover(0, 'tft', mirror), cover(1, 'tft', mirror)], away = [cover(0, 'tft', !mirror), cover(1, 'tft', !mirror)];
    const st1 = s.camapp.status().subject, subs = s.camapp.mdet.subjects();
    ok(st1?.source === 'mdet' && st1.frames === 2 && subs.length === 2 && subs.every((x) => x.parts[1][5] === 1) && c1.every((c) => c.every((v) => v >= 0.7))
      && away.every((c) => !c.every((v) => v >= 0.7)),
      `${what}: two frames, each on its racer${mirror ? '\'s mirror image' : ''} ${JSON.stringify(boxes.map((b) => (mirror ? mirrored(b) : b).map(Math.round)))}: edges ${fmt(c1)} (the other side ${fmt(away)}), ${JSON.stringify(st1 ?? null)}, ${subs.length} subjects with parts`);
    s.step('SET:1682=0');
    idle(100);
    const c2 = [0, 1].flatMap((i) => [cover(i), cover(i, 'tft', true)]);
    ok(s.camapp.status().subject?.frames === 0 && c2.every((c) => c.every((v) => v < 0.2)) && !pl.stand_ins_in_use().includes('S-SUBJECT'),
      `${what}, OFF: both frames go: edges ${fmt(c2)}`);
  });
}

// The EVF (a session started on it): MDET's frame on the rider, after its seven offers (one per idle slice of a frame
// step); the face plane at the level the application's EVF face layer sets (IMG3 FMT 2, PLANC 0x1074: transmittance
// 70, api_disp 0x503e69b8 for output 32; docs/hle-gaps/4.3.md 4.3.41), which A19 draws
export async function subjectEvfSession() {
  return inProcess('EVF session', { device: 'evf' }, ({ pl, s, idle, cover, ok }) => {
    s.step('SET:1682=1');
    for (let i = 0; i < 9; i++) idle(70);
    const c = cover(), st = s.camapp.status().subject, b = s.lab.vsc.bank(1, true), f = b.get('IMG3FMT'), p = b.get('IMG3PLANC');
    ok(s.device === 'evf' && st?.source === 'mdet' && st.device === 'evf' && st.frames === 1 && c.every((v) => v >= 0.7) && !pl.stand_ins_in_use().includes('S-SUBJECT')
      && f === 2 && p === 0x1074,
      `the EVF: MDET's frame on the rider, IMG3 FMT 2 PLANC 0x1074: edges ${c.map((v) => v.toFixed(2))}, IMG3 FMT ${f} PLANC 0x${p?.toString(16)}, ${JSON.stringify(st ?? null)}`);
    // MENU in and out: the menu's cmd 28 takes IMG1 off, H-REQ's request after the through image's restart puts it
    // back (4.3.41), and the frame is on the rider again
    const press = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(300); };
    press('menu'); press('menu');
    for (let i = 0; i < 6; i++) idle(70);
    const c2 = cover(), en2 = s.lab.vsc.bank(1, true).get('DMAEN');
    ok(s.through_resends === 1 && (en2 & 0x20) && c2.every((v) => v >= 0.7),
      `the EVF, MENU in and out: IMG1 back on (DMAEN 0x${en2?.toString(16)}, ${s.through_resends} request sent again), MDET's frame on the rider: edges ${c2.map((v) => v.toFixed(2))}`);
  });
}

// A session started on the TFT and switched to the EVF with LV (spec 5.6, docs/om1-vsc-spec.md 9.11, 9.12): MDET's
// frame on the TFT first; after the switch the frame table follows the EVF but the EVF's IMG3 keeps its generic set-up
// (FMT 0, no frame plane: the switch posts no DISPLAY cmd 18, the open gap); MENU in and out, a shooting-screen
// transition whose face-layer request clears the EVF's frame-state byte, sets the frame plane up natively (FMT 2, PLANC
// 0x1100: the per-pixel alpha bit with the level the switch's cmd 28 left at 128), and A19 draws the frame on the rider.
// The switch is the lab's own, camapp 1's (the Player's camapp '1'); subjectEvfSwitchCamapp3 is camapp 3's
export async function subjectEvfSwitchSession() {
  const r = await inProcess('TFT -> EVF switch', { camapp: '1' }, ({ s, idle, cover, ok }) => {
    const lab = s.lab, img3 = () => { const b = lab.vsc.bank(1, true); return [b.get('IMG3FMT'), b.get('IMG3PLANC')]; };
    const EVF_STATE = 0xa32ddaf4 + 1, fmt = (c) => c.map((v) => v.toFixed(2)).join(' ');
    s.step('SET:1682=1');
    for (let i = 0; i < 9; i++) idle(70);
    const c0 = cover(0, 'tft');
    ok(s.device === 'tft' && s.camapp.status().subject?.frames === 1 && c0.every((v) => v >= 0.7), `the TFT: MDET's frame on the rider: edges ${fmt(c0)}`);
    s.display_input('lv'); s.camapp.pump();
    for (let i = 0; i < 6; i++) idle(70);
    const st1 = s.camapp.status().subject, c1 = cover(0, 'evf'), [f1, p1] = img3();
    ok(s.device === 'evf' && st1?.device === 'evf' && st1.frames === 1 && f1 === 0 && lab.sim.read(EVF_STATE, 1)[0] === 1 && c1.every((v) => v < 0.2),
      `after LV (open, spec 5.6): MDET's table on the EVF but no frame plane (IMG3 FMT ${f1} PLANC 0x${p1?.toString(16)}, the EVF's frame-state byte ${lab.sim.read(EVF_STATE, 1)[0]}): edges ${fmt(c1)}, ${JSON.stringify(st1 ?? null)}`);
    const press = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(300); };
    press('menu'); press('menu');
    for (let i = 0; i < 6; i++) idle(70);
    const c2 = cover(0, 'evf'), [f2, p2] = img3();
    ok(f2 === 2 && p2 === 0x1100 && lab.sim.read(EVF_STATE, 1)[0] === 0 && c2.every((v) => v >= 0.7),
      `MENU in and out on the EVF: the frame plane natively (IMG3 FMT ${f2} PLANC 0x${p2?.toString(16)}), MDET's frame on the rider: edges ${fmt(c2)}`);
  });
  const c = await subjectEvfSwitchCamapp3();
  return { checks: r.checks + c.checks, bad: [...r.bad, ...c.bad] };
}

// The same inputs under control camapp 3 (E143's default; docs/hle-gaps/4.3.md 4.3.41). After LV the EVF
// has its frame plane at once: the GUI's background draw runs natively, and the shooting component's answer asks for the
// EVF's face layer too (rcvShtDrawThrough; docs/hle-gaps/4.2.md 4.2.11). Control: with the draw answered by the lab (the
// mutant bgdraw-stand-in) there is none, as under camapp 1. MENU in takes IMG1 off on the
// EVF (the application's DISPLAY cmd 28 with an IMG1 entry of address 0: DMAEN 0x27 -> 0x17; on the TFT it stays on);
// MENU out restarts the through image (S-THROUGH's ctrl 1), and H-REQ's TH request, sent again because img[0] no longer
// holds its frame, puts IMG1 back (DMAEN bit 5). The face set-up 0x501dcc5f then shows the handle's first buffer
// (0xb5175f80 / 0xb52a1f80, the pair DISP_FRAME draws into, 0x501dccb6..c0) and the frame lies on the rider at PLANC
// 0x1074. Control: the mutant through-no-resend (the lab before 2026-12-03) leaves IMG1 off after the close (DMAEN
// 0x1f), the set-up shows the second buffer (0xb520bf80 / 0xb5337f80) and no frame is seen
export async function subjectEvfSwitchCamapp3() {
  const r = await evfSwitchCamapp3(null);
  const c = await evfSwitchCamapp3('through-no-resend'), d = await evfSwitchCamapp3('bgdraw-stand-in');
  return { checks: r.checks + c.checks + d.checks, bad: [...r.bad, ...c.bad, ...d.bad] };
}
function evfSwitchCamapp3(mutant) {
  return inProcess(`TFT -> EVF switch, control camapp 3${mutant ? `, mutant ${mutant}` : ''}`, { mutant }, ({ s, idle, cover, ok }) => {
    const lab = s.lab, b = () => lab.vsc.bank(1, true), EVF_STATE = 0xa32ddaf4 + 1, fmt = (c) => c.map((v) => v.toFixed(2)).join(' ');
    s.step('SET:1682=1');
    for (let i = 0; i < 9; i++) idle(70);
    s.display_input('lv'); s.camapp.pump();
    for (let i = 0; i < 6; i++) idle(70);
    const c1 = cover(0, 'evf'), f1 = b().get('IMG3FMT');
    const stood = mutant === 'bgdraw-stand-in';
    ok(s.device === 'evf' && f1 === (stood ? 0 : 2) && lab.sim.read(EVF_STATE, 1)[0] === (stood ? 1 : 0) && c1.every((v) => (stood ? v < 0.2 : v >= 0.7)),
      `camapp 3${stood ? `, control ${mutant}` : ''}, after LV: ${stood ? 'no frame plane' : 'the frame plane, the frame on the rider'} (IMG3 FMT ${f1}, the frame-state byte ${lab.sim.read(EVF_STATE, 1)[0]}): edges ${fmt(c1)}`);
    if (stood) return;
    const press = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(300); };
    const sent0 = s.through_resends;
    press('menu');
    const enIn = b().get('DMAEN');
    ok(!(enIn & 0x20) && s.through_off, `camapp 3, MENU in on the EVF: IMG1 off, the through image stopped (DMAEN 0x${enIn?.toString(16)}, through off ${s.through_off})`);
    press('menu');
    for (let i = 0; i < 6; i++) idle(70);
    const c2 = cover(0, 'evf'), f2 = b().get('IMG3FMT'), p2 = b().get('IMG3PLANC'), en = b().get('DMAEN'), sadr = (b().get('IMG3DMASADR') << 4) >>> 0;
    if (mutant) {
      ok(s.through_resends === sent0 && !(en & 0x20) && f2 === 2 && p2 === 0x1074 && [0xb520bf80, 0xb5337f80].includes(sadr) && c2.every((v) => v < 0.2),
        `control ${mutant}, MENU out on the EVF: IMG1 stays off, the set-up shows the second buffer, no frame (IMG3 FMT ${f2} PLANC 0x${p2?.toString(16)}, DMAEN 0x${en?.toString(16)}, IMG3 at 0x${sadr.toString(16)}): edges ${fmt(c2)}`);
      return;
    }
    ok(s.through_resends === sent0 + 1 && (en & 0x20) && f2 === 2 && p2 === 0x1074 && [0xb5175f80, 0xb52a1f80].includes(sadr) && c2.every((v) => v >= 0.7),
      `camapp 3, MENU out on the EVF: H-REQ's request sent again (${s.through_resends - sent0}), IMG1 back on, the plane at PLANC 0x1074 shows DISP_FRAME's buffer, the frame on the rider (IMG3 FMT ${f2} PLANC 0x${p2?.toString(16)}, DMAEN 0x${en?.toString(16)}, IMG3 at 0x${sadr.toString(16)}): edges ${fmt(c2)}`);
  });
}

// S-SUBJECT where MDET_DL does not run natively: no body is so today (E143 gives both the subject and the mdet facts),
// so the session takes the mdet facts away
export async function subjectStandInSession() {
  return inProcess('stand-in session', { mdet: false }, ({ pl, s, idle, cover, ok }) => {
    ok(s.camapp.mdet === null && s.camapp.subject !== null, 'the CamApp has S-SUBJECT and no MDET_DL');
    s.step('SET:1682=1');
    idle(100);
    const c1 = cover(), st = s.camapp.status().subject;
    ok(st?.source === 's-subject' && st.frames === 1 && st.kind === 1 && c1.every((c) => c >= 0.7) && pl.stand_ins_in_use().includes('S-SUBJECT') && !pl.stand_ins_in_use().includes('S-TAKEMDET'),
      `MOTOR_SPORTS: S-SUBJECT's frame on the rider at once: edges ${c1.map((v) => v.toFixed(2))}, ${JSON.stringify(st ?? null)}`);
    s.step('SET:1682=0');
    idle(100);
    const c0 = cover();
    ok(s.camapp.status().subject?.frames === 0 && c0.every((c) => c < 0.2), `OFF: the frame goes: edges ${c0.map((v) => v.toFixed(2))}`);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rs = [['subject units', subjectUnits()]];
  if (!process.argv.includes('--pure')) {
    rs.push(['subject session', await subjectSession()], ['subject frames on the EVF', await subjectEvfSession()],
      ['the frame after a switch to the EVF', await subjectEvfSwitchSession()], ['two racers\' frames', await subjectRaceSession()],
      ['S-SUBJECT without MDET_DL', await subjectStandInSession()]);
  }
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
