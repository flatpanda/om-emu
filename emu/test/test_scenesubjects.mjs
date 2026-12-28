// The scene's own subjects (src/lab/scenesubjects.mjs, scene.mjs applySceneChange `subject`; docs/om1-subject-spec.md):
//   sceneSubjectUnits (pure)  each drawing's extent and parts against what its pattern draws; an added subject where the
//                        change puts it, against the pixels renderFrame changes for it, still, moving and to the left;
//                        the order by distance; one that has gone round many times stands where it was once it is stopped or
//                        zoomed on, and is never cut nor there twice; a box marked in the user's
//                        picture; none gives the scene back; the refusals; the session's tokens; the page's part
//   sceneSubjectSession  a headless Player on E143, E146 or E147 before a grey wall: each kind's drawing gets MDET's one
//                        frame at the camera's setting for it (E143: round the subject; E146 and E147: round the head of
//                        a bird, an animal or a person, else round the subject) and S1 focuses on it where the AF point
//                        is on the wall beside it. The control: the setting at another kind, no record, no frame, and S1
//                        focuses on the wall
//   sceneSubjectReplay   bin/play.mjs on E143: a dog added while it moves; --replay ends on the same frame and scene
//   [OM_EMU_MODEL=E147] node emu/test/test_scenesubjects.mjs [--pure | --replay]
import fs from 'node:fs';
import path from 'node:path';
import * as SC from '../src/lab/scene.mjs';
import { DRAWN } from '../src/lab/scenesubjects.mjs';
import { lensOf } from '../src/lab/lenses.mjs';
import { KINDS } from '../src/lab/subject.mjs';
import { keepPhoto, dropPhotos } from '../src/lab/scenephoto.mjs';
import { SENSOR_FRAME } from '../src/lab/lvarea.mjs';
import { parseToken } from '../host/session.mjs';
import { sceneCarry } from '../web/ui.mjs';
import { onPanel, edgeCoverBy } from './test_subject.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname), J = JSON.stringify;
const kindOf = (name) => Number(Object.keys(KINDS).find((k) => KINDS[k] === DRAWN[name].subject));
const near = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);

export function sceneSubjectUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const px = new Float64Array(4), base = SC.defaultScene(), add = (s, subject, t = 0) => SC.applySceneChange(s, { subject: subject.box ? subject : { at: [0.5, 0.5], ...subject } }, t);
  ok(J([...new Set(Object.values(DRAWN).map((d) => d.subject))].sort()) === J(Object.values(KINDS).sort()), `a drawing for each kind of the detection: ${Object.values(DRAWN).map((d) => d.subject)}`);
  // each drawing over a grid wider than its extent: opaque points reach the extent on every side, and none lies outside
  for (const [name, d] of Object.entries(DRAWN)) {
    const [X0, Y0, X1, Y1] = d.extent, n = 500, step = Math.max(X1 - X0, Y1 - Y0) * 1.2 / n, seen = [Infinity, Infinity, -Infinity, -Infinity];
    let over = 0, colours = new Set();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const X = (i - n / 2) * step, Y = (j - n / 2) * step;
      d.pattern(X, Y, px);
      if (px[3] !== 0 && px[3] !== 1 || [px[0], px[1], px[2]].some((v) => !(v >= 0 && v <= 1))) over++;
      if (!px[3]) continue;
      colours.add([px[0], px[1], px[2]].map((v) => v.toFixed(2)).join());
      seen[0] = Math.min(seen[0], X); seen[1] = Math.min(seen[1], Y); seen[2] = Math.max(seen[2], X); seen[3] = Math.max(seen[3], Y);
    }
    ok(over === 0 && near(seen, d.extent, 2 * step) && near([X0 + X1, Y0 + Y1], [0, 0], 1e-9) && colours.size > 40, `${name}: drawn in ${seen.map((v) => v.toFixed(3))}, its extent ${d.extent.map((v) => v.toFixed(3))}, ${colours.size} colours, ${over} points out of range`);
    ok(Object.values(d.parts).length > 0 && Object.values(d.parts).every((p) => p[0] >= X0 - 1e-9 && p[1] >= Y0 - 1e-9 && p[2] <= X1 + 1e-9 && p[3] <= Y1 + 1e-9 && p[2] > p[0] && p[3] > p[1]), `${name}: its parts lie in it: ${J(d.parts)}`);
  }
  for (const k of ['dog', 'cat', 'bird']) { const { head: h, eye: e } = DRAWN[k].parts; ok(e[0] > h[0] && e[1] > h[1] && e[2] < h[2] && e[3] < h[3], `${k}: the eye lies in the head`); }
  // in the frame: the pixels the subject changes on a grey wall against its box (the noise is the frame number's)
  const W = 864, H = 648, grey = SC.applySceneChange(base, { preset: 'grey' });
  const changed = (a, b) => {
    const box = [W, H, -1, -1];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[2][y][2 * x] !== b[2][y][2 * x]) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x + 1); box[3] = Math.max(box[3], y + 1); }
    return box;
  };
  const inPx = (b) => b.map((v, i) => v * (i % 2 ? H : W));
  for (const [what, subject, t] of [['still', { kind: 'dog' }, 0], ['at a place', { kind: 'bird', at: [0.3, 0.35] }, 0], ['moving', { kind: 'cat', speed: 1, at: [0.6, 0.5] }, 7.4], ['to the left', { kind: 'car', speed: -8, at: [0.4, 0.5] }, 3.3]]) {
    const s = add(grey, subject, t), depth_m = s.layers[1].depth_m, focused = (x) => SC.applySceneChange(x, { focus_m: depth_m, mode: 'manual', shutter_s: 1 / 8000, iso: 12800 });
    const [sub, ...more] = SC.subjectsAt(s, t, H / W), drawn = changed(SC.renderFrame(focused(grey), W, H, t, 1, 1), SC.renderFrame(focused(s), W, H, t, 1, 1)), at = subject.at ?? [0.5, 0.5];
    const mid = sub && [(sub.box[0] + sub.box[2]) / 2, (sub.box[1] + sub.box[3]) / 2];
    ok(more.length === 0 && sub?.subject === DRAWN[subject.kind].subject && sub.depth_m === depth_m && near(mid, at, 0.002) && near(inPx(sub.box), drawn, 3), `${what}: ${subject.kind} at ${J(mid)}, wanted ${J(at)}, its box ${J(sub && inPx(sub.box).map(Math.round))}, drawn ${J(drawn)}`);
    ok(Math.abs(Math.max(sub.box[2] - sub.box[0], sub.box[3] - sub.box[1]) - 0.45) < 0.01, `${what}: without a distance it fills 0.45 of the frame: ${J(sub.box.map((v) => +v.toFixed(3)))}`);
  }
  // without a place: SUBJECT_AT, where the pages' sliders start too
  const [own] = SC.subjectsAt(SC.applySceneChange(grey, { subject: { kind: 'dog' } }), 0, H / W);
  ok(near([(own.box[0] + own.box[2]) / 2, (own.box[1] + own.box[3]) / 2], SC.SUBJECT_AT, 0.002), `without a place: ${J(own.box)}, wanted round ${SC.SUBJECT_AT}`);
  // one that goes to the left looks to the left: its parts on the other side
  const head = (speed) => { const [s] = SC.subjectsAt(add(grey, { kind: 'dog', speed }, 2), 2, H / W); return (s.parts.head[0] + s.parts.head[2]) / 2; };
  ok(head(0) > 0.6 && head(2) > 0.6 && head(-2) < 0.4 && Math.abs(head(2) + head(-2) - 1) < 1e-6, `the head to the right, and to the left at -2 m/s: ${[0, 2, -2].map((v) => head(v).toFixed(3))}`);
  // a new speed goes on from the place it has
  const s0 = add(grey, { kind: 'dog', speed: 1 }, 10), s1 = SC.applySceneChange(s0, { layer: { index: 1, speed: -0.5 } }, 11), box = (s) => SC.subjectsAt(s, 11, H / W)[0].box;
  ok(near(box(s0), box(s1), 1e-6) && box(s0)[0] > 0.4, `a changed speed: from ${J(box(s0))} on, ${J(box(s1))}`);
  // one that has gone round many times: stopped, it stands where it was (a frame of it moving is the frame of it standing
  // there); it is whole, and one at a time, however close or enlarged it is; a zoom leaves it where it is
  const LONG = [['dog', 25, undefined, 2], ['dog', 100, 3, 0.5], ['train', 25, 10, 6], ['cat', 40, 0.5, 1], ['airplane', 60, 90, 50]], grid = { cols: 6, rows: 6, field: [1, 1], spot: [0.1, 0.1] };
  for (const [kind, focal_mm, depth_m, speed] of LONG) {
    const still = { mode: 'manual', shutter_s: 1 / 32000, aperture: 8 }, s = SC.applySceneChange(add(grey, { kind, speed, ...(depth_m ? { depth_m } : {}) }, 10), { focal_mm, ...still }, 10), z = s.layers[1].depth_m;
    const width = 17.4 * z / focal_mm, [X0, , X1] = DRAWN[kind].extent, wrong = [], places = new Set();
    let most = 0, seen = 0, whole = 0;
    for (let k = 0; k < 40; k++) {
      const t = 200 + k * (width + X1 - X0) / speed / 13, stopped = SC.applySceneChange(s, { layer: { index: 1, speed: 0 } }, t), now = SC.subjectsAt(s, t, H / W), then = SC.subjectsAt(stopped, t + 5, H / W);
      const at = stopped.layers[1].x_m, inside = Math.min(X1 + at, width / 2) - Math.max(X0 + at, -width / 2), v = [0.3, 0.45, 0.6].map((y) => [0.2, 0.5, 0.8].map((x) => [s, stopped].map((q, i) => SC.focusAt({ ...q, af_point: [x, y] }, t + 5 * i, H / W)))).flat();
      most = Math.max(most, now.length); seen += now.length; places.add(at.toFixed(3));
      if (now.length && Math.abs((now[0].box[2] - now[0].box[0]) * width - inside) < 1e-6) whole++;
      const light = [SC.sceneLight(s, t, H / W, grid), SC.sceneLight(stopped, t + 5, H / W, grid)].map((l) => [...l.cells, l.spot]);
      const pic = [SC.renderFrame(s, 216, 162, t, 1, 1), SC.renderFrame(stopped, 216, 162, t + 5, 1, 1)].map((f) => f[2].map((r) => Array.from(r)).flat()), off = pic[0].filter((x, i) => Math.abs(x - pic[1][i]) > 2).length;
      if (now.length !== then.length || now.some((x, i) => !near(x.box, then[i].box, 1e-6)) || v.filter(([x, y]) => x !== y).length > 1 || !near(light[0], light[1], 0.03) || off > 60) wrong.push(`${t.toFixed(1)} s: ${J(now.map((x) => x.box))}, stopped ${J(then.map((x) => x.box))}, ${off} bytes of the picture`);
    }
    ok(!wrong.length && places.size > 12, `${kind} at ${z} m, ${focal_mm} mm, stopped after many rounds, is not where it was (${wrong.length} of 40): ${wrong.slice(0, 2).join('; ')}`);
    ok(most === 1 && seen > 12 && whole === seen, `${kind} at ${z} m, ${focal_mm} mm: ${most} at once, whole in ${whole} of ${seen} pictures`);
  }
  // (from 25 to 26 mm: the middle of its box moves away from the frame's as the picture grows)
  const walk = add(SC.mountLens(grey, lensOf('olympus-12-50-3.5-6.3')), { kind: 'cat', speed: 0.7, depth_m: 6, at: [0.4, 0.5] }, 3), jumps = [];
  for (let t = 60; t < 90; t += 1.7) for (const zoom of [(x) => SC.applySceneChange(x, { focal_mm: 26 }, t), (x) => SC.zoomTo(x, 26, t)]) {
    const [a] = SC.subjectsAt(walk, t, H / W), [b] = SC.subjectsAt(zoom(walk), t, H / W), mid = (x) => (x.box[0] + x.box[2]) / 2 - 0.5;
    if (a && Math.abs(mid(a)) < 0.4 && !(b && Math.abs(mid(b) - mid(a) * 26 / 25) < 1e-6)) jumps.push(`${t.toFixed(1)} s: ${J(a.box)} to ${J(b?.box)}`);
  }
  ok(!jumps.length, `a zoom moves the cat aside: ${jumps.slice(0, 3).join('; ')}`);
  // the order by distance, in the focus as in the picture; without an added subject the list's own
  const far = add(base, { kind: 'airplane', depth_m: 120, at: [0.5, 0.5] }), both = add(far, { kind: 'dog', depth_m: 4 });
  ok(SC.layersByDepth(base) === base.layers && SC.layersByDepth(both).map((l) => l.depth_m).join() === '200,120,8,4,1.5' && both.layers.map((l) => l.name).join() === 'background,midground,foreground,airplane,dog', `the layers by distance: ${SC.layersByDepth(both).map((l) => `${l.name} ${l.depth_m}`)}`);
  const focus = (s) => SC.focusAt(SC.applySceneChange(s, { af_point: [0.5, 0.5] }), 0, H / W);
  const wall = SC.applySceneChange(grey, {});
  ok(focus(add(wall, { kind: 'train', depth_m: 60 })) === 60 && focus(add(add(wall, { kind: 'dog', depth_m: 4 }), { kind: 'train', depth_m: 60 })) === 4 && focus(wall) === 3, 'the AF point finds the nearest of them, whatever was added last');
  const light = (s) => SC.sceneLight(s, 0, H / W, { cols: 3, rows: 3, field: [1, 1], spot: [0.05, 0.05] }).spot;
  ok(Math.abs(light(wall) - 1) < 1e-9 && Math.abs(light(add(wall, { kind: 'train', depth_m: 40 })) - 1) > 0.04, `the meter sees it: ${light(wall)}, ${light(add(wall, { kind: 'train', depth_m: 40 }))}`);
  ok(J(SC.applySceneChange(both, { subject: null })) === J(base) && J(SC.applySceneChange(both, { subject: 'none' })) === J(base), 'none: the scene as it was');
  ok(J(add(add(grey, { kind: 'dog' }), { kind: 'dog' }).layers.map((l) => l.name)) === '["background","dog","dog 2"]', 'a second one has its own name');
  const refused = (change, re, from = grey) => { try { SC.applySceneChange(from, change); return false; } catch (e) { return e instanceof RangeError && re.test(e.message); } };
  const eight = Array.from({ length: 8 }).reduce((s) => add(s, { kind: 'cat' }), grey);
  ok(refused({ subject: { kind: 'fish' } }, /"fish": one of car, airplane/) && refused({ subject: { kind: 'dog', depth_m: 0.1 } }, /depth_m/) && refused({ subject: { kind: 'dog', size: 2 } }, /field "size"/) && refused({ subject: { kind: 'dog', at: [2, 0] } }, /fractions/)
    && refused({ subject: { kind: 'dog', at: [0, 0], x_m: 1 } }, /one of the two/) && refused({ subject: { kind: 'dog', box: [0, 0, 1, 1] } }, /no picture/) && refused({ subject: { kind: 'dog' } }, /no more than 8/, eight) && refused({ subject: 'dog' }, /object/)
    && refused({ layer: { index: 0, x_m: 1 } }, /layer field "x_m"/), 'the refusals');
  // a box marked in the user's picture (twice as wide as high here: cut by the frame), at two focal lengths
  try {
    const photo = keepPhoto({ w: 200, h: 100, rgb: new Uint8Array(60000).fill(120) }), pic = SC.applySceneChange(base, { photo });
    const marked = add(pic, { kind: 'bird', box: [0.45, 0.4, 0.55, 0.6] }), [b] = SC.subjectsAt(marked, 0, 0.75), [z] = SC.subjectsAt(SC.applySceneChange(marked, { focal_mm: 50 }), 0, 0.75);
    ok(SC.subjectsAt(pic).length === 0 && b.subject === 'birds' && b.depth_m === 3 && near(b.box, [0.425, 0.4, 0.575, 0.6], 1e-9) && near(z.box, [0.35, 0.3, 0.65, 0.7], 1e-9), `a mark in the picture: ${J(b.box)}, zoomed in ${J(z.box)}`);
    ok(refused({ subject: { kind: 'dog', box: [0.5, 0, 0.4, 1] } }, /left, top/, pic) && refused({ subject: { kind: 'dog', box: [0, 0, 1, 1], speed: 1 } }, /no other field/, pic) && J(SC.applySceneChange(marked, { subject: null })) === J(pic), 'a wrong mark is refused, and none takes it away');
    const again = (s) => sceneCarry({ ...SC.sceneReport(s), liveview: true }).reduce((x, { liveview: _, ...c }) => SC.applySceneChange(x, c), base);
    const full = add(add(marked, { kind: 'dog', speed: -1, at: [0.2, 0.6] }, 5), { kind: 'person' });
    ok(J(again(full).layers) === J(full.layers) && J(again(both).layers) === J(both.layers), 'a lens change carries the subjects and the marks');
  } finally { dropPhotos(); }
  // the tokens and the page
  const token = (t) => { try { return parseToken(t).change; } catch (e) { return e.message; } };
  ok(J(token('scene:subject=dog,subject.depth_m=4,subject.speed=-1.5,subject.at=0.4/0.6')) === J({ subject: { kind: 'dog', depth_m: 4, speed: -1.5, at: [0.4, 0.6] } }) && J(token('scene:subject=none')) === '{"subject":null}'
    && J(token('scene:subject=cat,subject.box=0.1/0.2/0.3/0.4')) === J({ subject: { kind: 'cat', box: [0.1, 0.2, 0.3, 0.4] } }) && /is not 2 numbers/.test(token('scene:subject=dog,subject.at=0.4')) && /given twice/.test(token('scene:subject=dog,subject=cat')) && /not a number/.test(token('scene:subject=dog,subject.speed=fast')), `the tokens: ${J(token('scene:subject=dog,subject.at=0.4'))}`);
  for (const page of ['play.html', 'index.html']) {
    const h = fs.readFileSync(path.join(EMU, 'web', page), 'utf8'), menu = /<select id="sc-sub">(.*?)<\/select>/s.exec(h)?.[1] ?? '';
    ok(J([...menu.matchAll(/value="(\w+)"/g)].map((m) => m[1])) === J(Object.keys(DRAWN)) && ['sc-subm', 'sc-subx', 'sc-suby', 'sc-subs', 'sc-subadd', 'sc-subnone', 'sc-mark'].every((id) => h.split(`id="${id}"`).length === 2), `${page}: the menu has every drawing, and its controls: ${menu.slice(0, 80)}`);
    const from = ['sc-subx', 'sc-suby'].map((id) => Number(new RegExp(`id="${id}"[^>]* value="([^"]*)"`).exec(h)?.[1]));
    ok(J(from) === J(SC.SUBJECT_AT), `${page}: its sliders start at ${from}, the token's place is ${SC.SUBJECT_AT}`);
  }
  return { checks, bad };
}

// The AF point lies on the wall just beside the part the frame goes round, which reaches into the AF target's area: the
// dog's body above its middle (between the legs), and where the frame goes round the head, the head below or beside it
const WALL_M = 3, BESIDE = { E143: [['dog', [0.5, 0.36]]], E146: [['dog', [0.44, 0.67]], ['person', [0.5, 0.746]]], E147: [['dog', [0.44, 0.67]], ['person', [0.5, 0.746]]] };
export async function sceneSubjectSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  if (!Object.hasOwn(BESIDE, MODEL)) throw new Error(`test_scenesubjects: ${MODEL} has no subject detection`);
  const SETTING = settingNames(MODEL).id('MODE_SUBJECT_DETECT'), GREY = (128 << 16) | (128 << 8) | 170;       // DISP_FRAME's colour 3
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, card: 'off', nvram: 'off' },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, idle = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6), offers = (n) => { for (let i = 0; i < n; i++) idle(70); };
    const go = (inp) => { pl.apply({ ...inp, seq: ++pl.input_seq, t_wall: pl.wall() }); if (pl.input_error) throw new Error(pl.input_error); };
    // S1 pressed and let go: the distance it focused at (the scene's before: 100 m)
    const s1 = () => { go({ type: 'scene', change: { focus_m: 100 } }); go({ type: 'key', id: 's1', action: 'down' }); idle(150); const m = s.scene.lens.focus_m; go({ type: 'key', id: 's1', action: 'up' }); idle(300); return m; };
    go({ type: 'scene', change: { liveview: true, preset: 'grey' } });
    idle(500); s1(); idle(300);                                                      // (the date prompt goes)
    // the setting at a kind with no subject in the scene until the last one's track is dropped (spec 5.6), then the
    // subject added and as many offers as register a track and show its frame
    const show = (kind, subject) => {
      go({ type: 'scene', change: { subject: null } });
      s.step(`SET:${SETTING}=${kind}`);
      offers(10);
      go({ type: 'scene', change: { subject } });
      offers(11);
      const m = s.camapp.mdet, [sub] = SC.subjectsAt(s.scene, 0, SENSOR_FRAME[1] / SENSOR_FRAME[0]), [w, h, words] = s.frame('boundary', false);
      const head = sub.parts.head ?? sub.parts.face, cover = (b) => edgeCoverBy((x, y) => x >= 0 && y >= 0 && x < w && y < h && words[y * w + x] === GREY, onPanel(b, 'tft'));
      return { m, sub, body: cover(sub.box), head: head ? cover(head) : null, frames: m.frames_status(), subjects: m.subjects() };
    };
    const all = (c) => c.every((v) => v >= 0.7), none = (c) => !c || c.every((v) => v < 0.35), fmt = (c) => c?.map((v) => v.toFixed(2)).join(' ') ?? '-';
    for (const name of Object.keys(DRAWN)) {
      const kind = kindOf(name);
      if (kind === 6 && MODEL === 'E143') continue;                                  // (HUMAN: E146 and E147 alone)
      const r = show(kind, { kind: name, at: [0.5, 0.5] }), byHead = MODEL !== 'E143' && r.head !== null;
      const parts = r.subjects[0]?.parts.filter((p) => p[5] === 1).length;            // (the person's: the face; the eyes' 4 pixels are none, X)
      ok(r.subjects.length === 1 && parts === (kind === 6 ? 1 : Object.keys(DRAWN[name].parts).length) && r.frames.frames === 1 && (byHead ? all(r.head) && !all(r.body) : all(r.body) && (r.head === null || !all(r.head))),
        `${MODEL}, kind ${kind}: one frame round the ${name}${byHead ? '\'s head' : ''}: edges ${fmt(r.body)}, the head's ${fmt(r.head)}, ${J(r.frames.boxes)}, MDET ${J(r.subjects)}`);
    }
    for (const [name, at] of BESIDE[MODEL]) {
      const kind = kindOf(name), subject = { kind: name, at }, r = show(kind, subject), depth = s.scene.layers[1].depth_m, z = s1();
      ok(r.frames.frames === 1 && depth !== WALL_M && z === depth, `${MODEL}: S1 focuses on the ${name} at ${depth} m, the AF point on the wall beside it: ${z} m, ${J(r.m.laf_status())}`);
      const other = kind === 4 ? 5 : 4, c = show(other, subject), zc = s1();
      ok(c.m.kind === other && c.frames.frames === 0 && c.subjects.length === 0 && none(c.body) && none(c.head) && zc === WALL_M, `${MODEL}, the control, kind ${other}: no frame on the ${name} (edges ${fmt(c.body)}, ${c.subjects.length} records) and S1 focuses on the wall: ${zc} m`);
    }
    go({ type: 'scene', change: { subject: null } });
    const used = pl.stand_ins_in_use();
    ok(pl.phase === 'running' && used.includes('S-DML') && !used.includes('S-SUBJECT'), `${MODEL}: ${pl.phase}, ${used.filter((x) => /DML|MDET|SUBJ/.test(x))}`);
  } catch (e) { ok(false, `${MODEL}: ${e.stack.slice(0, 900)}`); }
  try { pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

export async function sceneSubjectReplay() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const out = path.join(EMU, 'out/test-scenesubjects');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  process.env.OM_CHECK_OUT = out;
  const { withPlay } = await import('../checks/lib/playhttp.mjs');
  let last = null, dir = null, scene = null;
  const layers = (st) => J(st.scene?.layers);
  try {
    // (--lv-frames off: the list's frames; with them the dog is LAF's main subject, drawn as the main frame)
    await withPlay('scenesubjects', ['--idle', 'off', '--a15', 'on', '--debug-api', '--lv-frames', 'off'], async (pl) => {
      dir = pl.out;
      await pl.input({ type: 'scene', change: { liveview: true, preset: 'grey' } });
      await pl.input({ type: 'token', token: 'WAIT:100' });
      await pl.key('s1', 'down'); await pl.key('s1', 'up');
      await pl.input({ type: 'token', token: 'SET:1682=5' });
      await pl.input({ type: 'token', token: 'WAIT:300' });
      await pl.input({ type: 'scene', change: { subject: { kind: 'dog', speed: 0.4, at: [0.4, 0.5] } } });
      for (let i = 0; i < 9; i++) await pl.input({ type: 'token', token: 'WAIT:67' });
      await pl.input({ type: 'scene', change: { layer: { index: 1, speed: 0 } } });            // (a still scene: its noise is a replay's too)
      for (let i = 0; i < 2; i++) await pl.input({ type: 'token', token: 'WAIT:67' });
      const st = await pl.status();
      [last] = await pl.frame();
      scene = layers(st);
      ok(st.camapp?.subject?.frames === 1 && st.scene.layers[1].subject === 'dog', `the dog has its frame: ${J(st.camapp?.subject ?? null)}`);
    });
    await withPlay('scenesubjects-replay', ['--a15', 'on', '--debug-api', '--lv-frames', 'off', '--replay', path.join(dir, 'session.json')], async (pl) => {
      await pl.wait_phase((st) => st.phase === 'stopped' || st.phase === 'running', 120);
      const st = await pl.status(), [f] = await pl.frame();
      ok(layers(st) === scene && Buffer.compare(Buffer.from(f), Buffer.from(last)) === 0, `the replay ends on the same frame and scene: ${layers(st)}, ${scene}`);
    });
  } catch (e) { ok(false, `replay: ${e.message.slice(0, 600)}`); }
  fs.rmSync(out, { recursive: true, force: true });
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await (process.argv.includes('--pure') ? sceneSubjectUnits : process.argv.includes('--replay') ? sceneSubjectReplay : sceneSubjectSession)();
  console.log(`the scene's own subjects: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
