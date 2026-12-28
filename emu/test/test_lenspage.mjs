// The page's lens part (web/ui.mjs: the line under the focal length, the focal length slider, the aperture control and
// read-out, the scene carried across a lens change; web/play.html: the lens picker; src/lab/scene.mjs mountLens,
// mountFollow, sceneReport; docs/hle-gaps/4.4.md 4.4.12):
//   lenspageUnits (firmware-free)
//     focal length slider (focalSlider): the lens's range; the page's default 25 mm on the 150-600 is 150 mm and its
//         text "150 mm" (the slider showed "25 mm" at the lens's 150 mm); held at either end; a prime's one focal
//         length; no mount, no change of the slider's range
//     zoom control above the camera (zoomControl): on every lens of the catalogue its range, its ends' focal lengths and
//         widest f-numbers, a prime off with one end; no lens asked for: 8..150, no apertures, the scene's focal length
//         as it is; a lever (W and T) on the four power zooms alone; both pages have it, the same, before the camera's body and not in it
//     zoom step (nearestStep): exact, the nearer of two, the first of two as near, held at either end, the catalogue's
//     lens line (lensText): a variable-aperture zoom's ends, its step and widest there, its source; an estimated step
//         marked and the measured focal lengths named; a constant aperture "at every focal length"; a prime
//     aperture menu (apMenu): no stop wider than the step's widest; the widest added "(wide open)" where it is no stop,
//         ", estimated" where estimated; a stop not doubled; the value set added where it is no entry; sorted, once
//         each
//     aperture label (apLabel): "f/4.7 at 28 mm" where the lens's widest varies; the f-number alone on a constant
//         aperture, a prime, no mount or no focal length; the focal length rounded
//     the camera's f-number (cameraFnumber): the ten cases read on the OM-5 II's shooting screen against its plan
//         (CAMERA_SCREEN: P, S and A with the Lumix 12-60), the nominal names of every third stop, never wider than
//         the widest given, none given
//     shutter time and ISO as the camera writes them (cameraShutter, cameraIso): the OM-5 II's screen against its plan
//         (CAMERA_TV, CAMERA_SV), every third stop's name; the controls and the read-out in auto (off on 'auto', the
//         camera's values) and in manual (the values set, not rounded)
//     aperture control from a scene (sceneAperture, apInUse; the scene as the server reports it, sceneReport): in auto
//         (the camera's exposure) off on its 'auto' entry and the camera's f-number as its screen shows it: before the
//         camera has planned, the scene's; with the camera's plan of F5.6 on the 12-60 at 12 mm "auto f/5.6" (the panel
//         showed f/5); the control's text and the read-out's the same, at every step of every lens of the catalogue for
//         plans from f/1 to f/22; in manual, asked at 28 mm on the 12-60, the value and its label kept at 42, 60, 12
//         and 35 mm, the menu at each step, the aperture in use following; no mount: the scene's aperture
//     no lens asked for: the panel as before the lens models: the scene's focal length and aperture free, the aperture
//         control on with the page's stops in auto too, no lens line, the session line's words; a lens given up carries
//         its scene with the focal length held to the page's slider; the pages' menus open on "no lens asked for"
//     aperture control before a scene (apBeforeScene): auto, off on 'auto'; manual, the scene's default held at the
//         widest at the focal length, no ratchet; once picked, the value and where it was asked kept; every lens at its
//         ends and the default, what the scene takes when it starts there
//     scene carried (sceneCarry): no scene and no lens, nothing; no scene, the new lens's shortest focal length and the
//         default aperture; a scene, its values (its mode too), the aperture as asked, the new lens's shortest focal
//         length, its layers; without the new lens, the focal length kept
//     lens changes (the carry replayed on the new session's scene, then the panel from the scene's report):
//         - the 12-60 at 35 mm with f/4.7 asked at 28 mm, in manual, to the 150-600: 150 mm, "f/5 at 150 mm", f/5 in
//           use, live view, brightness, preset, layers, mode and exposure carried; then on to the 12-50 (f/5 asked,
//           the camera's value on the 150-600, kept: "f/5 at 12 mm"), to the 45mm prime ("f/5"), back to the 12-60
//           ("f/5 at 12 mm"): a chain of four changes
//         - the same chain in auto: the control off on 'auto' at each lens, its text the camera's f-number for the
//           scene's aperture until the camera plans, then for the plan the camera makes there (F5.6 asked: "auto
//           f/5.6")
//         - the 150-600 at 400 mm to the 12-50: 12 mm, not held at 50; f/8 asked, kept on any lens
//         - no scene, to the 150-600 and the 12-60: a scene at the shortest focal length, the default asked there
//           (f/5 at 150 mm, f/3.5 at 12 mm: not the default asked at the scene's own 25 mm), live view off, auto
//         - every pair of lenses of a set of six (zooms of either kind, a prime, a long zoom), from either end of the
//           first, in auto and in manual, with and without a scene: the shortest focal length on the slider and in the
//           scene, the line at its step, the mode carried, in manual the aperture asked held to the widest there and
//           asked there, in auto the control off and its text the read-out's
//         - from the 12-60 at 60 mm to each of the catalogue's lenses, in either mode: the shortest focal length, the
//           aperture asked held to the widest there
//     wiring (the sources): play.html keeps ui.carryScene() before the restart and gives ui.restoreScene the {scene}
//         it kept; ui.mjs carries the status's scene and asks sceneCarry with the new lens's shortest focal length; the
//         read-out writes the aperture with apInUse; the panel's helpers are module-level (a helper declared below its
//         first call stopped the page in Chrome)
//   lenspageBrowser (firmware E118 and Chrome) the node player (bin/play.mjs --model E118 --lens 150-600 --nvram off),
//         started with the 150-600 and the page in headless Chrome, driven by its own controls, the panel read against
//         the server's status: before a scene the slider 150..600 at 150 mm, "150 mm", the line at 150 mm, the aperture
//         off on 'auto'; the 12-60 picked with no scene: the page back on it, the slider and the scene at 12 mm, live
//         view off, the aperture "auto" and the camera's f-number for its plan, the read-out's the same; live view on,
//         the zoom to 60 and 12 mm: the control following the camera's plan; every position of the camera's mode dial
//         at 30 mm (by number: E118's build names none): in each the control the camera's f-number for its plan (one
//         rule for every mode); the scene in manual: the
//         control on, the menu from the widest at 30 mm, f/4.9 picked, "f/4.9 at 30 mm" kept at 60 and 12 mm; the
//         12-50 picked: 12 mm, "f/4.9 at 12 mm", manual, live view and brightness carried; the scene back in auto and
//         the 150-600 picked: 150 mm, the control "auto" with the camera's f-number, never wider than f/5; "no lens
//         asked for" picked: no mount, no lens line, the slider 8..150, the aperture control on in auto, the scene
//         carried; running. The zoom control: its ends with the 150-600, the 12-60 and no lens; moved, the scene and the
//         scene panel's slider follow, and it follows that one; let go, it gives the focus back
//   node emu/test/test_lenspage.mjs [--units] [--browser]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LENSES, lensOf, stepOf, builtinLens, BUILTIN_LENSES } from '../src/lab/lenses.mjs';
import * as SC from '../src/lab/scene.mjs';
import { notRun } from './testrun.mjs';
import { sceneCarry, focalSlider, focalBeforeScene, zoomControl, nearestStep, lensText, apMenu, apLabel, sceneAperture, apBeforeScene, apInUse, cameraFnumber, cameraShutter, cameraIso, shutterSync, shutterInUse, isoSync, isoInUse, formatSessionText, STOPS, AP_DEFAULT, AP_AUTO } from '../web/ui.mjs';
import { atEnd } from '../host/atend.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const J = JSON.stringify;
const fnum = (n) => String(Number(n.toFixed(1)));
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
// The OM-5 II's shooting screen (E148, the Lumix 12-60, the node player's frames) against the camera's plan read from
// the status at the same moment: [mode, focal length, the plan's aperture as APEX x 256, the step's widest, the
// f-number on the screen]. The plan's apertures are the firmware's own (2 ** (av / 512)).
export const CAMERA_SCREEN = [
  ['P', 12, 974, 3.5, 3.5], ['P', 17, 1005, 3.8, 4], ['P', 25, 1152, 4.5, 5], ['P', 60, 1288, 5.6, 5.6],
  ['S', 28, 1152, 4.7, 5], ['S', 30, 1184, 4.9, 5], ['S', 33, 1216, 5.1, 5.1], ['S', 36, 1232, 5.3, 5.3], ['S', 42, 1264, 5.5, 5.6],
  ['A', 12, 1280, 3.5, 5.6],
];
// The same screen's shutter time and ISO against the plan (E148 with the 12-40, frames of an in-process session: P from
// EV 3 to EV 12.8, S over the main dial from 1/6400 to 2.5", SCN Nightscape; the ISO also from S with the 12-60): [Tv x
// 256, shown], [Sv x 256, shown]. The screen adds an L to an ISO under 200.
export const CAMERA_TV = [[1539, '1/60'], [1543, '1/60'], [1547, '1/60'], [1552, '1/60'], [1556, '1/60'], [1560, '1/60'], [1565, '1/60'], [1569, '1/60'],
  [1617, '1/80'], [1706, '1/100'], [1796, '1/125'], [1885, '1/160'], [1975, '1/200'], [2065, '1/250'], [2154, '1/320'],
  [2048, '1/250'], [2133, '1/320'], [2218, '1/400'], [2304, '1/500'], [2389, '1/640'], [2474, '1/800'], [2560, '1/1000'], [2645, '1/1250'],
  [2730, '1/1600'], [2816, '1/2000'], [2901, '1/2500'], [2986, '1/3200'], [3072, '1/4000'], [3157, '1/5000'], [3242, '1/6400'],
  [1877, '1/160'], [1536, '1/60'], [1365, '1/40'], [1194, '1/25'], [1024, '1/15'], [853, '1/10'], [682, '1/6'], [512, '1/4'], [341, '1/2.5'],
  [170, '1/1.6'], [0, '1"'], [-170, '1.6"'], [-341, '2.5"'], [2094, '1/320']];
export const CAMERA_SV = [[2816, 6400], [2645, 4000], [2474, 2500], [2304, 1600], [2133, 1000], [1962, 640], [1792, 400], [1621, 250], [1536, 200],
  [1616, 250], [1712, 320], [1872, 500], [1968, 640], [2048, 800], [2128, 1000], [2224, 1250], [1520, 200], [1344, 125], [1184, 80], [1116, 64],
  [2176, 1250], [2256, 1250], [2288, 1600]];
// a scene input as play.mjs scene_input takes it (liveview apart), and a new session's scene before any input
const step = (x, { liveview, ...c }) => ({ ...SC.applySceneChange(x, c), liveview: liveview ?? x.liveview });
const fresh = (lens) => ({ ...SC.mountLens(SC.defaultScene(), lens), liveview: false, captures: [], clips: [], frame_no: 0 });
// the camera's plan as S-EXPOSE puts it on the scene (camapp.mjs expose), its aperture N
const planned = (sc, N) => ({ ...sc, exposure: { ...sc.exposure, camera: { shutter_s: 1 / 250, aperture: N, iso: 200 } } });
// what the panel shows from a scene: its report as the status carries it (sceneSync, lensLine)
const panel = (sc) => {
  const r = SC.sceneReport(sc), m = r.lens.mount, slider = focalSlider(m, r.lens.focal_mm);
  return { slider, line: m ? lensText(m, slider.value) : null, ap: sceneAperture(r), inUse: apInUse(r), report: r };
};
// a lens change: the carry from the old scene (or null), replayed on the new lens's fresh scene
const change = (sc, lens) => sceneCarry(sc, lens.zoom[0]).reduce(step, fresh(lens));
const widestAt = (L, f) => L.wide[stepOf(L, f)];
const clampAp = (L, n, f) => Math.min(L.narrow, Math.max(n, widestAt(L, f)));

export function lenspageUnits() {
  const t = tester(), { ok } = t;
  const P60 = lensOf('panasonic-12-60-3.5-5.6'), O600 = lensOf('olympus-150-600-5-6.3'), L50 = lensOf('olympus-12-50-3.5-6.3');
  const L40 = lensOf('olympus-12-40-2.8'), P45 = lensOf('olympus-45-1.8');
  const mount = (L) => SC.mountLens(SC.defaultScene(), L).lens.mount;   // the status's lens_mount (play.mjs)
  const M60 = mount(P60), M600 = mount(O600), M50 = mount(L50), M40 = mount(L40), M45 = mount(P45);

  // ---- focal length slider
  ok(J(focalSlider(M600, 25)) === J({ min: 150, max: 600, value: 150, text: '150 mm' }),
    `the 150-600 from the page's default 25 mm: the slider 150..600 at 150 mm, "150 mm": ${J(focalSlider(M600, 25))}`);
  ok(J(focalSlider(M60, 35)) === J({ min: 12, max: 60, value: 35, text: '35 mm' }) && focalSlider(M60, 100).value === 60 && focalSlider(M60, 1).value === 12,
    `the 12-60: 35 mm kept, 100 mm held at 60, 1 mm at 12: ${J([focalSlider(M60, 35), focalSlider(M60, 100), focalSlider(M60, 1)])}`);
  ok(J(focalSlider(M45, 25)) === J({ min: 45, max: 45, value: 45, text: '45 mm' }), `a prime: its one focal length: ${J(focalSlider(M45, 25))}`);
  ok(focalSlider(null, 25) === null, 'no mount: the slider keeps its own range');

  // ---- zoom step
  const z42 = M60.zoom.indexOf(42);
  ok(z42 >= 0 && nearestStep(M60, 42) === z42 && nearestStep(M60, 1) === 0 && nearestStep(M60, 999) === M60.zoom.length - 1,
    `the 12-60's steps: 42 mm exact, held at either end: ${J([nearestStep(M60, 42), nearestStep(M60, 1), nearestStep(M60, 999)])}`);
  const mid = { zoom: [10, 20], wide: [2, 2] };
  ok(nearestStep(mid, 14) === 0 && nearestStep(mid, 16) === 1 && nearestStep(mid, 15) === 0, 'the nearer of two steps, the first of two as near');
  ok(M60.zoom.every((f) => nearestStep(M60, f) === stepOf(P60, f) && nearestStep(M60, f + 0.4) === stepOf(P60, f + 0.4))
    && [150, 157, 158, 399, 400, 528, 600].every((f) => nearestStep(M600, f) === stepOf(O600, f)),
  'the page\'s step is the catalogue\'s (src/lab/lenses.mjs stepOf) at every step and just past it');

  // ---- lens line
  const l42 = lensText(M60, 42);
  ok(l42.startsWith('Panasonic Lumix G Vario 12-60mm F3.5-5.6') && l42.includes('12-60 mm, widest f/3.5 at 12 mm to f/5.6 at 60 mm')
    && l42.includes('\nzoom step 42 mm: f/5.5 wide open, f/22 narrowest') && l42.endsWith("widest f-numbers: measured on a user's lens"),
  `the 12-60 at 42 mm: its ends, the step and its widest, the source: ${J(l42)}`);
  const zEst = L50.est.indexOf(true), lEst = lensText(M50, L50.zoom[zEst]);
  ok(zEst >= 0 && lEst.includes(`zoom step ${L50.zoom[zEst]} mm: f/`) && lEst.includes('wide open (estimated)')
    && lEst.includes('widest f-numbers measured at 12, 25, 50 mm (') && lEst.endsWith('), estimated between') && !lensText(M50, 25).includes('(estimated)'),
  `the 12-50: an estimated step marked, the measured focal lengths named, 25 mm not marked: ${J(lEst)}`);
  ok(lensText(M40, 30).includes('widest f/2.8 at every focal length'), `a constant aperture: ${J(lensText(M40, 30))}`);
  ok(!lensText(M45, 45).includes('zoom step') && lensText(M45, 45).includes('· 45 mm, widest f/1.8\nf/1.8 wide open'), `a prime: ${J(lensText(M45, 45))}`);

  // ---- aperture menu
  const m47 = apMenu(4.7, 4.7);
  ok(m47[0][0] === 'f/4.7 (wide open)' && m47[0][1] === 4.7 && m47.slice(1).every(([, n]) => STOPS.includes(n) && n > 4.7) && m47.length === 1 + STOPS.filter((n) => n > 4.7).length,
    `widest f/4.7: "(wide open)" first, then the stops above it: ${J(m47)}`);
  ok(J(apMenu(2.8, 2.8).map(([, n]) => n)) === J(STOPS.filter((n) => n >= 2.8)) && apMenu(2.8, 2.8)[0][0] === 'f/2.8', 'widest f/2.8, a stop: not doubled, no "(wide open)" entry');
  const m55 = apMenu(5.5, 4.7);
  ok(m55[0][0] === 'f/4.7' && m55[1][0] === 'f/5.5 (wide open)' && new Set(m55.map(([, n]) => n)).size === m55.length && m55.every((e, i) => i === 0 || m55[i - 1][1] < e[1]),
    `f/4.7 set where the widest is f/5.5: added, sorted, each once: ${J(m55)}`);
  ok(apMenu(5.1, 5.1, true)[0][0] === 'f/5.1 (wide open, estimated)', 'an estimated widest is marked');
  ok(apMenu(5.6, 8).filter(([, n]) => n === 8).length === 1, 'a value set that is a stop is not added again');

  // ---- aperture label
  ok(apLabel(M60, 4.7, 28) === 'f/4.7 at 28 mm' && apLabel(M60, 4.7, 27.6) === 'f/4.7 at 28 mm' && apLabel(M60, 5, 150) === 'f/5 at 150 mm',
    `the 12-60: "f/4.7 at 28 mm", the focal length rounded: ${apLabel(M60, 4.7, 27.6)}`);
  ok(apLabel(M40, 2.8, 25) === 'f/2.8' && apLabel(M45, 1.8, 45) === 'f/1.8' && apLabel(null, 8, 25) === 'f/8' && apLabel(M60, 4.7, null) === 'f/4.7' && apLabel(M60, 4.7, undefined) === 'f/4.7',
    'the f-number alone: a constant aperture, a prime, no mount, no focal length');

  // ---- the camera's f-number
  const screen = CAMERA_SCREEN.map(([mode, f, av, w, shown]) => [mode, f, cameraFnumber(2 ** (av / 512), w), shown]);
  ok(screen.every(([, , got, shown]) => got === shown), `the OM-5 II's screen against its plan, ten cases: ${J(screen.filter(([, , g, s]) => g !== s))}`);
  ok(CAMERA_SCREEN.every(([, f, , w]) => widestAt(P60, f) === w), 'the cases\' widest f-numbers are the 12-60\'s at their focal lengths');
  const names = Array.from({ length: 28 }, (_, k) => cameraFnumber(2 ** (k / 6)));
  ok(J(names) === J([1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22]),
    `every third stop by its nominal name, f/1 to f/22: ${J(names)}`);
  ok(cameraFnumber(4.6, 4.7) === 4.7 && cameraFnumber(5.04, 4.7) === 5 && cameraFnumber(2.83) === 2.8 && cameraFnumber(2 ** (13.5 / 6)) === 5
    && cameraFnumber(2 ** (1493 / 512)) === 8 && cameraFnumber(2 ** (1492 / 512)) === 7.1,
    'never wider than the widest given (its value then), none given, half way the narrower (Av 1493, F8.0 on the OM-1\'s screen with the 12-50 at 50 mm)');

  // ---- the shutter time and the ISO as the camera's screen shows them
  const tvBad = CAMERA_TV.filter(([tv, want]) => cameraShutter(2 ** (-tv / 256)) !== want), svBad = CAMERA_SV.filter(([sv, want]) => cameraIso(3.125 * 2 ** (sv / 256)) !== want);
  ok(!tvBad.length, `the OM-5 II's shutter times against its plan, ${CAMERA_TV.length} cases: ${J(tvBad)}`);
  ok(!svBad.length, `the OM-5 II's ISO against its plan, ${CAMERA_SV.length} cases: ${J(svBad)}`);
  // every nominal name is its own third stop's (within a sixth of a stop of the exact one), 60" to 1/32000 and ISO 50
  // to 102400
  const secs = (x) => (x.startsWith('1/') ? 1 / Number(x.slice(2)) : Number(x.slice(0, -1)));
  const tvNames = Array.from({ length: 64 }, (_, i) => [i - 18, cameraShutter(2 ** (-(i - 18) / 3))]), svNames = Array.from({ length: 34 }, (_, i) => [i, cameraIso(50 * 2 ** (i / 3))]);
  ok(new Set(tvNames.map(([, x]) => x)).size === 64 && tvNames.every(([k, x]) => Math.abs(-Math.log2(secs(x)) - k / 3) < 1 / 6), `64 third stops of shutter time, a name each: ${J(tvNames.filter(([k, x]) => Math.abs(-Math.log2(secs(x)) - k / 3) >= 1 / 6))}`);
  ok(new Set(svNames.map(([, x]) => x)).size === 34 && svNames.every(([k, x]) => Math.abs(Math.log2(x / 50) - k / 3) < 1 / 6), `34 third stops of ISO, a name each: ${J(svNames.filter(([k, x]) => Math.abs(Math.log2(x / 50) - k / 3) >= 1 / 6))}`);
  const eAuto = { mode: 'auto', shutter_s: 2 ** (-2052 / 256), iso: 3.125 * 2 ** (1704 / 256) }, eMan = { mode: 'manual', shutter_s: 1 / 45, iso: 800 };
  const shOf = (e) => shutterSync(e, [1 / 60, 1 / 250]);
  ok(shOf(eAuto).text === 'auto 1/250' && shOf(eAuto).disabled && shutterInUse(eAuto) === '1/250' && J(isoSync(eAuto)) === J({ value: '', disabled: true, text: 'auto ISO 320' }) && isoInUse(eAuto) === 'ISO 320',
    `auto: the shutter and ISO controls off on 'auto', their texts the camera's and the read-out's: ${J([shOf(eAuto), isoSync(eAuto), shutterInUse(eAuto)])}`);
  ok(shOf(eMan).text === '1/45' && shutterInUse(eMan) === '1/45' && J(isoSync(eMan)) === J({ value: '800', disabled: false, text: 'ISO 800' }) && shutterInUse({ mode: 'manual', shutter_s: 2, iso: 200 }) === '2.0"',
    `manual: the values set, not rounded: ${J([shOf(eMan), isoSync(eMan)])}`);

  // ---- aperture control from a scene
  let sc = step(fresh(P60), { focal_mm: 12 });
  let pa = panel(sc);
  ok(pa.ap.disabled && pa.ap.value === '' && J(pa.ap.list) === J(AP_AUTO) && pa.ap.text === `auto f/${fnum(cameraFnumber(sc.lens.aperture, 3.5))}` && pa.ap.text === `auto ${pa.inUse}`,
    `auto, before the camera has planned: off on 'auto', the scene's aperture as the camera writes it, the read-out's: ${J(pa.ap)}`);
  sc = planned(step(sc, { aperture: 5 }), 2 ** (1280 / 512));
  pa = panel(sc);
  ok(pa.ap.text === 'auto f/5.6' && pa.inUse === 'f/5.6' && pa.report.exposure.aperture > 5.6,
    `auto with the camera's plan of F5.6 on the 12-60 at 12 mm, f/5 set in the scene: "auto f/5.6", as the camera's screen (the panel showed f/5): ${J([pa.ap.text, pa.inUse])}`);
  const differs = [];
  for (const L of Object.values(LENSES)) {
    for (const f of L.zoom) {
      for (const k of [0, 9, 13, 15, 16, 18, 27]) {
        const p = panel(planned(step(fresh(L), { focal_mm: f }), 2 ** (k / 6))), w = widestAt(L, f), shown = Number(p.ap.text.slice('auto f/'.length));
        if (p.ap.text !== `auto ${p.inUse}` || shown < Number(fnum(w)) || !p.ap.disabled) differs.push([L.key, f, k, p.ap.text, p.inUse]);
      }
    }
  }
  ok(differs.length === 0, `auto, every step of every lens, plans from f/1 to f/22: the control off, its f-number the read-out's, never wider than the step's widest (as written, one decimal): ${J(differs.slice(0, 4))}`);
  let man = [{ mode: 'manual' }, { focal_mm: 28 }, { aperture: 4.7 }].reduce(step, fresh(P60));
  const seen = [42, 60, 12, 35].map((f) => { man = step(man, { focal_mm: f }); const p = panel(man); return [f, p.ap.value, p.ap.text, p.ap.list[0][1], p.ap.disabled, man.lens.aperture, p.inUse]; });
  ok(seen.every(([f, v, text, first, off, inUse, read]) => v === 4.7 && text === 'f/4.7 at 28 mm' && !off && first === Math.min(4.7, widestAt(P60, f)) && inUse === clampAp(P60, 4.7, f) && read === `f/${fnum(inUse)}`),
    `manual, f/4.7 asked at 28 mm: "f/4.7 at 28 mm" and the menu from it at 42, 60, 12 and 35 mm, the aperture in use following in the read-out: ${J(seen)}`);
  const free = [{ mode: 'manual' }, { aperture: 8 }].reduce(step, fresh(null)), fa = panel(free).ap;
  ok(fa.value === 8 && fa.text === 'f/8' && !fa.disabled, `no mount, manual: the scene's aperture, the f-number alone: ${J(fa)}`);

  // ---- aperture control before a scene
  const bAuto = apBeforeScene(M60, 25, AP_DEFAULT, false, null, 'auto');
  ok(bAuto.disabled && bAuto.value === '' && J(bAuto.list) === J(AP_AUTO) && bAuto.text === 'auto', `auto before a scene: off on 'auto': ${J(bAuto)}`);
  const b25 = apBeforeScene(M60, 25, AP_DEFAULT, false, null), b60 = apBeforeScene(M60, 60, b25.value, false, b25.at), b12 = apBeforeScene(M60, 12, b60.value, false, b60.at);
  ok(b25.value === 4.5 && b25.at === 25 && b25.text === 'f/4.5 at 25 mm' && !b25.disabled && b60.text === 'f/5.6 at 60 mm' && b12.value === 3.5 && b12.text === 'f/3.5 at 12 mm',
    `manual, not picked: the default held at the widest where the slider is, no ratchet back at 12 mm: ${J([b25.text, b60.text, b12.text])}`);
  const p60 = apBeforeScene(M60, 60, 4.7, true, 28), p12 = apBeforeScene(M60, 12, 4.7, true, 28);
  ok(p60.value === 4.7 && p60.at === 28 && p60.text === 'f/4.7 at 28 mm' && p60.list[0][1] === 4.7 && p12.text === 'f/4.7 at 28 mm', `manual, picked f/4.7 at 28 mm: kept at 60 and 12 mm: ${J([p60.text, p12.text])}`);
  const differ = [];
  for (const L of Object.values(LENSES)) {
    const m = mount(L);
    for (const f of new Set([L.zoom[0], L.zoom.at(-1), Math.min(L.zoom.at(-1), Math.max(L.zoom[0], 25))])) {
      const start = SC.mountLens({ ...SC.defaultScene(), lens: { ...SC.defaultScene().lens, focal_mm: f } }, L), b = apBeforeScene(m, f, AP_DEFAULT, false, null);
      if (b.value !== start.lens.mount.set_aperture || b.text !== apLabel(m, start.lens.mount.set_aperture, start.lens.mount.set_focal_mm)) differ.push([L.key, f, b.text, start.lens.mount.set_aperture]);
    }
  }
  ok(differ.length === 0, `manual before a scene, every lens at its ends and the default: what the scene takes when it starts there: ${J(differ.slice(0, 5))}`);

  // ---- scene carried
  ok(J(sceneCarry(null)) === '[]' && J(sceneCarry(null, 150)) === J([{ focal_mm: 150, aperture: AP_DEFAULT }]), 'no scene: nothing, or the new lens\'s shortest focal length with the default aperture asked there');
  const base = (mode) => [{ liveview: true, ev: 7, preset: 'moving', mode }, { focal_mm: 28 }, { aperture: 4.7 }, { focal_mm: 35 }, { layer: { index: 2, depth_m: 3, speed: 1 } }, { iso: 800, comp_ev: 1 }].reduce(step, fresh(P60));
  const before = base('manual'), c = sceneCarry(before, 150);
  ok(c[0].focal_mm === 150 && c[0].aperture === 4.7 && c[0].mode === 'manual' && c[0].liveview === true && c[0].ev === 7 && c[0].preset === 'moving' && c[0].iso === 800 && c[0].comp_ev === 1
    && c.slice(1).every((x) => Object.keys(x).join() === 'layer') && c.length === 1 + before.layers.length && c.filter((x) => 'focal_mm' in x).length === 1,
  `a scene: its values and mode, f/4.7 as asked, 150 mm, then its layers, one focal length: ${J(c[0])}`);
  ok(sceneCarry(before)[0].focal_mm === 35, 'without the new lens: the focal length kept');

  // ---- no lens asked for: the panel as before the lens models
  const none0 = { ...SC.defaultScene(), liveview: false, captures: [], clips: [], frame_no: 0 };
  const fr = [{ focal_mm: 150 }, { aperture: 1.4 }].reduce(step, none0), fp = panel(planned(fr, 5.6));
  ok(!Object.hasOwn(fr.lens, 'mount') && fr.lens.focal_mm === 150 && fr.lens.aperture === 1.4 && fp.slider === null && fp.line === null,
    `the scene's focal length and aperture free, no lens line: ${J(fr.lens)}`);
  ok(fp.ap.value === 1.4 && !fp.ap.disabled && fp.ap.text === 'f/1.4' && J(fp.ap.list.map(([, n]) => n)) === J(STOPS) && fp.inUse === 'f/5.6',
    `the aperture control on with the page's stops in auto too, the read-out the camera's: ${J([fp.ap, fp.inUse])}`);
  let refusedFocal = false;
  try { SC.applySceneChange(none0, { focal_mm: 600 }); } catch (_) { refusedFocal = true; }
  const far = step(change(before, O600), { focal_mm: 600 }), gave = sceneCarry(far).reduce(step, none0);
  ok(refusedFocal && gave.lens.focal_mm === 150 && gave.lens.aperture === 5 && gave.ev === 7 && gave.liveview, `the 150-600 at 600 mm given up: a scene of no lens takes the carry, at 150 mm: ${J(gave.lens)}`);
  const line = (d, used = []) => formatSessionText({ host: 'node', nvram: null, card: null, hdmi: 'off', audio: 'off', rotate: 'off', ...d }, { stand_ins: used });
  ok(line({ lens: 'native' }).includes('the lens stood in (S-LENS: this body has no native lens') && line({ lens: 'stand-in' }).includes('the lens stood in (S-LENS), as asked')
    && line({ lens: 'native' }, ['S-LENSMCU']).includes('S-LENSMCU answers as the 12-40mm F2.8 PRO;') && line({ lens: 'native', lens_name: L50.name }).includes(`(S-LENS, the ${L50.name}: this body`),
  `the session line names a lens asked for, and is as before without one: ${J(line({ lens: 'native' }).slice(0, 200))}`);

  // ---- lens changes
  // a chain in manual: the 12-60 -> the 150-600 -> the 12-50 -> the 45mm prime -> the 12-60
  const chain = [[O600, 'f/5 at 150 mm', 5], [L50, 'f/5 at 12 mm', 5], [P45, 'f/5', 5], [P60, 'f/5 at 12 mm', 5]];
  let x = before;
  const went = chain.map(([L, text, inUse]) => {
    x = change(x, L);
    const p = panel(x);
    return { lens: L.key, ok: x.lens.focal_mm === L.zoom[0] && p.slider.value === L.zoom[0] && p.slider.text === `${L.zoom[0]} mm` && p.line.startsWith(L.name)
      && p.ap.text === text && !p.ap.disabled && x.lens.aperture === inUse && x.exposure.mode === 'manual' && x.liveview && x.ev === 7 && x.layers[2].depth_m === 3,
    focal: x.lens.focal_mm, text: p.ap.text, inUse: x.lens.aperture };
  });
  ok(went.every((w) => w.ok), `manual, f/4.7 asked at 28 mm on the 12-60, four lens changes: the 150-600 "f/5 at 150 mm", then f/5 kept: ${J(went)}`);
  const to600 = change(before, O600);
  ok(to600.preset === 'moving' && to600.layers[2].speed === 1 && to600.exposure.iso === 800 && to600.exposure.comp_ev === 1,
    `the preset, layers and exposure carried: ${J([to600.preset, to600.layers[2], to600.exposure])}`);
  // the same chain in auto: the control is the camera's, before and after the camera plans at the new lens
  x = base('auto');
  const wentAuto = chain.map(([L]) => {
    x = change(x, L);
    const p0 = panel(x), w = widestAt(L, L.zoom[0]), plan = panel(planned(x, 2 ** (1280 / 512)));
    return { lens: L.key, ok: x.lens.focal_mm === L.zoom[0] && p0.ap.disabled && p0.ap.text === `auto ${p0.inUse}` && x.exposure.mode === 'auto'
      && plan.ap.text === `auto f/${fnum(Math.max(5.6, w > 5.66 ? w : 0))}` && plan.ap.text === `auto ${plan.inUse}`, before: p0.ap.text, planned: plan.ap.text };
  });
  ok(wentAuto.every((w) => w.ok), `auto, the same four lens changes: off on 'auto', the camera's f-number, F5.6 planned "auto f/5.6": ${J(wentAuto)}`);
  const at400 = step(change(before, O600), { focal_mm: 400 }), to50 = change(at400, L50);
  ok(to50.lens.focal_mm === 12 && panel(to50).slider.value === 12 && panel(to50).ap.text === 'f/5 at 12 mm', `the 150-600 at 400 mm to the 12-50: 12 mm, not held at 50: ${J([to50.lens.focal_mm, panel(to50).ap.text])}`);
  const f8 = change(step(at400, { aperture: 8 }), L40);
  ok(f8.lens.focal_mm === 12 && f8.lens.aperture === 8 && panel(f8).ap.text === 'f/8', `f/8 asked, to the 12-40: kept, the f-number alone: ${J(f8.lens)}`);
  const none = change(null, O600), none60 = change(null, P60), nm = (y) => step(y, { mode: 'manual' });
  ok(none.lens.focal_mm === 150 && none.liveview === false && none.exposure.mode === 'auto' && panel(none).ap.disabled && panel(nm(none)).ap.text === 'f/5 at 150 mm',
    `no scene, to the 150-600: a scene at 150 mm, live view off, auto; in manual "f/5 at 150 mm": ${J([none.lens.focal_mm, none.liveview, panel(nm(none)).ap.text])}`);
  ok(none60.lens.focal_mm === 12 && panel(nm(none60)).ap.text === 'f/3.5 at 12 mm' && none60.lens.aperture === 3.5,
    `no scene, to the 12-60: the default asked at 12 mm, not at the scene's own 25 mm (f/4.5): ${J(none60.lens.mount)}`);
  // every pair of six lenses, from either end of the first, in either mode, with and without a scene
  const SIX = [P60, O600, L50, L40, P45, lensOf('panasonic-14-140-3.5-5.6')];
  const bad = [];
  for (const A of SIX) for (const B of SIX) for (const end of [A.zoom[0], A.zoom.at(-1)]) for (const mode of ['auto', 'manual']) for (const withScene of [true, false]) {
    const from = withScene ? [{ liveview: true, ev: 8, mode }, { focal_mm: end }, { aperture: 4 }].reduce(step, fresh(A)) : null;
    const y = change(from, B), p = panel(y), f0 = B.zoom[0];
    const asked = withScene ? clampAp(A, 4, end) : AP_DEFAULT;
    const good = y.lens.focal_mm === f0 && p.slider.value === f0 && p.slider.text === `${f0} mm` && p.line.startsWith(B.name) && (B.zoom.length === 1 || p.line.includes(`zoom step ${f0} mm`))
      && y.exposure.mode === (withScene ? mode : 'auto') && y.liveview === withScene
      && y.lens.mount.set_aperture === clampAp(B, asked, f0) && y.lens.mount.set_focal_mm === f0
      && (y.exposure.mode === 'auto' ? p.ap.disabled && p.ap.text === `auto ${p.inUse}` : !p.ap.disabled && p.ap.text === apLabel(y.lens.mount, clampAp(B, asked, f0), f0));
    if (!good) bad.push([A.key, B.key, end, mode, withScene, y.lens.focal_mm, p.ap.text]);
  }
  ok(bad.length === 0, `every pair of six lenses (${SIX.length ** 2 * 8} changes), from either end, auto and manual, with and without a scene: ${J(bad.slice(0, 4))}`);
  for (const mode of ['auto', 'manual']) {
    const from60 = step(base(mode), { focal_mm: 60 }), wrong = [];
    for (const L of Object.values(LENSES)) {
      const y = change(from60, L), p = panel(y), f0 = L.zoom[0];
      if (y.lens.focal_mm !== f0 || p.slider.value !== f0 || p.slider.text !== `${f0} mm` || y.lens.mount.set_aperture !== clampAp(L, 4.7, f0) || !p.line.startsWith(L.name)
        || y.exposure.mode !== mode || (mode === 'auto') !== p.ap.disabled) wrong.push([L.key, y.lens.focal_mm, p.slider, y.lens.mount.set_aperture]);
    }
    ok(wrong.length === 0, `${mode}, from the 12-60 at 60 mm to each of the ${Object.keys(LENSES).length} lenses: its shortest focal length, the aperture asked held to its widest there: ${J(wrong.slice(0, 4))}`);
  }

  // ---- the zoom control above the camera
  const wrongZoom = Object.values(LENSES).filter((L) => {
    const z = zoomControl(L, 1), t = zoomControl(L, 5000), prime = L.zoom.length === 1, a = L.zoom[0], b = L.zoom.at(-1);
    const ends = [[a, L.wide[0]], [b, L.wide.at(-1)]].slice(0, prime ? 1 : 2).map(([f, n]) => ({ focal: `${f} mm`, aperture: `f/${fnum(n)}` }));
    return !(z.min === a && z.max === b && z.value === a && z.text === `${a} mm` && t.value === b && z.disabled === prime && z.tag === (prime ? 'prime' : '') && J(z.ends) === J(ends));
  });
  ok(wrongZoom.length === 0, `the zoom control on the ${Object.keys(LENSES).length} lenses: the range, held at either end, each end's focal length and widest f-number: ${J(wrongZoom.map((L) => L.key))}`);
  ok(J(zoomControl(P60, 30).ends) === J([{ focal: '12 mm', aperture: 'f/3.5' }, { focal: '60 mm', aperture: 'f/5.6' }]) && J(zoomControl(P45, 45).ends) === J([{ focal: '45 mm', aperture: 'f/1.8' }]),
    `the zoom control's ends: the 12-60 F3.5-5.6, the 45mm F1.8: ${J([zoomControl(P60, 30), zoomControl(P45, 45)])}`);
  const builtin = Object.keys(BUILTIN_LENSES).map((m) => builtinLens(m, [450, 640, 900, 1270, 1800]));   // (made-up zoom steps)
  const starts = [null, ...Object.values(LENSES), ...builtin].map((L) => [L?.key ?? null, focalBeforeScene(L, 25), SC.startScene(L).lens.focal_mm]);
  ok(starts.every(([, page, scene]) => page === scene) && builtin.every((L) => focalBeforeScene(L, 25) === 4.5),
    `the focal length shown before a scene: the one the scene starts at, on every lens, a built-in one at its wide end: ${J(starts.filter(([, page, scene]) => page !== scene))}`);
  const zfree = zoomControl(null, 25), zfar = zoomControl(null, 300);
  ok(zfree.min === 8 && zfree.max === 150 && zfree.value === 25 && !zfree.disabled && zfree.tag === 'no lens' && J(zfree.ends) === J([{ focal: '8 mm', aperture: '–' }, { focal: '150 mm', aperture: '–' }])
    && zfar.value === 150 && zfar.text === '300 mm', `the zoom control with no lens asked for: 8..150, no apertures, the scene's own focal length: ${J([zfree, zfar])}`);
  const levers = Object.values(LENSES).filter((L) => zoomControl(L, 1).lever).map((L) => L.key);
  ok(levers.length === 4 && levers.every((k) => LENSES[k].power && zoomControl(LENSES[k], 1).lever === 'lens') && zfree.lever === '', `W and T on the power zooms alone: ${J(levers)}`);
  const bars = ['web/play.html', 'web/index.html'].map((f) => fs.readFileSync(path.join(EMU, f), 'utf8')).map((h) => [/<span class="lensbar"[\s\S]*?\n<\/span>\n/.exec(h)?.[0], h.indexOf('id="lensbar"'), h.indexOf('class="cam"')]);
  ok(bars.every(([b, at, cam]) => b && at > 0 && at < cam) && bars[0][0] === bars[1][0], 'both pages have the same zoom control, before the camera\'s body');

  // ---- wiring
  const html = fs.readFileSync(path.join(EMU, 'web/play.html'), 'utf8'), ui = fs.readFileSync(path.join(EMU, 'web/ui.mjs'), 'utf8');
  const keep = html.indexOf('sessionStorage.setItem(CARRY, JSON.stringify(ui.carryScene()))'), reload = html.indexOf('location.reload()', keep);
  ok(keep > 0 && reload > keep, 'play.html keeps ui.carryScene() before the page reloads into the new session');
  ok(/Object\.hasOwn\(carry, 'scene'\)\) ui\.restoreScene\(carry\)/.test(html), 'play.html gives ui.restoreScene the {scene} it kept');
  ok(ui.includes('const carryScene = () => ({ scene: STATUS.scene ?? null });') && ui.includes('sceneCarry(carry.scene, STATUS.lens_mount?.zoom[0])'),
    'ui.mjs carries the status\'s scene and asks sceneCarry with the new lens\'s shortest focal length');
  ok(ui.includes('exposure in use ${shutterInUse(e)} ${apInUse(sc)} ${isoInUse(e)}'), 'the read-out writes the shutter, aperture and ISO in use as the controls do');
  ok(ui.includes("put('sc-iso', iso.value, iso.text, iso.disabled)") && ui.includes("for (const id of ['sc-sh', 'sc-iso'])"), "the ISO control syncs through isoSync and has the 'auto' entry");
  ok(html.includes('<option value="">no lens asked for</option>') && fs.readFileSync(path.join(EMU, 'web/index.html'), 'utf8').includes("sel.add(new Option('no lens asked for', ''))"),
    'both pages\' lens menus open on "no lens asked for"');
  // the browser page's lens change: the carry kept, the session stopped (leave), then the page loaded again
  const web = fs.readFileSync(path.join(EMU, 'web/index.html'), 'utf8'), from = web.indexOf('async function changeLens(sel)');
  const order = ['if (!fwCached) { refuse(', 'await loseCard(', 'sessionStorage.setItem(CARRY, ', 'await leave(', "location.replace('?' + next.toString())", 'async function leave(', "postMessage({ type: 'quit' })", 'PP.waitFor(() => PP.stopped'].map((t) => web.indexOf(t, from));
  ok(from > 0 && order.every((x, i) => x > (order[i - 1] ?? from)), `index.html's lens change: refused without a cached firmware, asked for a card in memory, the carry kept, the session stopped, the page loaded again: ${J(order)}`);
  const worker = fs.readFileSync(path.join(EMU, 'web/worker.mjs'), 'utf8'), saved = worker.indexOf('while (nvram?.pending()) await nvram.pending()');
  ok(saved > 0 && worker.indexOf("post({ type: 'stopped' })", saved) > saved, 'the Worker answers stopped after the last save of the settings');
  const NOTE = '<div class="lensinfo" id="sc-apnote" hidden>aperture set by the camera: at A and M, turn its dials</div>';
  ok([html, fs.readFileSync(path.join(EMU, 'web/index.html'), 'utf8')].every((h) => h.includes(NOTE)), 'both pages have the aperture note, hidden until the control is off');
  const page = ui.indexOf('export function createPlayerUI');
  const helpers = ['nearestStep', 'focalSlider', 'lensText', 'apMenu', 'apLabel', 'cameraFnumber', 'apInUse', 'sceneAperture', 'apBeforeScene', 'sceneCarry'].map((n) => [n, ui.search(new RegExp(`export (function|const) ${n}\\b`))]);
  ok(helpers.every(([, i]) => i > 0 && i < page), `the panel's helpers are module-level, before the page's code: ${J(helpers)}`);
  return t;
}

// ---- the node player and its page in Chrome ----------------------------------------------------------------------------
export async function lenspageBrowser() {
  const t = tester(), { ok } = t, notes = [];
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const chrome = defaultChrome();
  if (!chrome) return { ...t, notes, not_run: NO_CHROME };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const child = spawn(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--model', 'E118', '--lens', '150-600', '--no-browser', '--nvram', 'off', '--card', 'off'],
    { env: testCards(), stdio: ['ignore', 'pipe', 'pipe'] });         // (in the test's process group: what stops the test stops it)
  let log = '';
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  const prof = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'lenspage-'));
  let c = null;
  const stop = () => { child.kill('SIGTERM'); c?.cleanup(); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  const off = atEnd(stop);   // (also when a signal ends this test alone, which the player does not get)
  try {
    let url = null;
    for (let i = 0; i < 120 && !url; i++) { await sleep(500); url = /play: (http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(log)?.[1] ?? null; }
    if (!url) { ok(false, `the player gave no address within 60 s: ${log.slice(-400)}`); return { ...t, notes }; }
    c = await startChrome({ chrome, prof, name: 'lenspage' });
    const p = await openPage(c, url, { waitLoad: true });
    const ev = async (expr) => { for (let i = 0; ; i++) { try { return await p.ev(expr); } catch (e) { if (i > 20) throw e; await sleep(500); } } };   // (across a reload)
    // what the page shows, and the server's status: the scene, the camera's plan (the exposure in use in auto)
    const read = () => ev(`(async () => { const q = (id) => document.getElementById(id), out = (id) => q(id).parentElement.querySelector('output').textContent;
      const s = await fetch('/api/status', { headers: { 'X-Token': new URLSearchParams(location.search).get('t') } }).then((r) => r.json());
      return { zoom: [q('lens-zoom').min, q('lens-zoom').max, q('lens-zoom').value, out('lens-zoom'), q('lens-wide').innerText.trim().split(/\\s*\\n\\s*/).join(' '), q('lens-tele').innerText.trim().split(/\\s*\\n\\s*/).join(' '), q('lens-tag').textContent], lens: q('lens').value, min: q('sc-focal').min, max: q('sc-focal').max, focal: q('sc-focal').value, focalText: out('sc-focal'), ap: q('sc-ap').value, apOff: q('sc-ap').disabled, apText: out('sc-ap'), note: !q('sc-apnote').hidden,
        readout: (/exposure in use \\S+ (f\\/[\\d.]+)/.exec(q('sc-read').textContent) || [])[1] ?? null, line: q('sc-lens').textContent, phase: s.phase, frame: s.frame_seq, mount: s.lens_mount?.key ?? null,
        mode: s.mode_dial ?? null, modes: s.mode_dial_positions?.length ?? 0,
        scene: s.scene ? { focal: s.scene.lens.focal_mm, lv: s.scene.liveview, ev: s.scene.ev, mode: s.scene.exposure.mode, inUse: s.scene.exposure.aperture, widest: s.scene.lens.max_aperture, set: s.scene.lens.mount?.set_aperture, at: s.scene.lens.mount?.set_focal_mm } : null }; })()`);
    const until = async (pred, ms = 60000) => { let r = null; for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { r = await read(); if (pred(r)) return r; } catch (_) { /* reloading */ } await sleep(500); } return r; };
    // a control used as the page's user would: its value, then its change event
    const use = (id, value) => ev(`(() => { const el = document.getElementById(${J(id)}); el.focus(); el.value = ${J(String(value))}; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); el.blur(); return el.value; })()`);
    const pick = (key) => ev(`(() => { const s = document.getElementById('lens'); s.value = ${J(key)}; s.dispatchEvent(new Event('change')); return s.value; })()`);
    const modeDial = (k) => ev(`fetch('/api/input?sync=1', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': new URLSearchParams(location.search).get('t') },
      body: JSON.stringify({ type: 'switch', id: 'mode_dial', value: ${k} }) }).then((r) => r.status)`);
    // in auto the control and the read-out are the camera's f-number for its plan, as its screen writes it
    const camera = (r) => r?.scene && `f/${fnum(cameraFnumber(r.scene.inUse, r.scene.widest))}`;
    const mirrors = (r) => !!r?.scene && r.scene.mode === 'auto' && r.apOff && r.note && r.apText === `auto ${camera(r)}` && r.readout === camera(r);

    let r = await until((x) => x.phase === 'running' && x.frame >= 1 && x.line.includes('zoom step'));
    ok(r?.min === '150' && r.max === '600' && r.focal === '150' && r.focalText === '150 mm' && r.line.includes('zoom step 150 mm: f/5 wide open') && r.scene === null && r.apOff && r.apText === 'auto' && r.note,
      `before a scene, the 150-600: the slider 150..600 at 150 mm, "150 mm", the line at 150 mm, the aperture off on 'auto' with its note: ${J(r)}`);
    ok(J(r?.zoom) === J(['150', '600', '150', '150 mm', '150 mm f/5', '600 mm f/6.3', '']), `the zoom control with the 150-600: ${J(r?.zoom)}`);
    await pick('panasonic-12-60-3.5-5.6');
    r = await until((x) => x.mount === 'panasonic-12-60-3.5-5.6' && x.scene !== null && x.phase === 'running' && x.readout !== null, 90000);
    ok(r?.lens === 'panasonic-12-60-3.5-5.6' && r.min === '12' && r.max === '60' && r.focal === '12' && r.focalText === '12 mm' && r.line.includes('zoom step 12 mm: f/3.5 wide open')
      && r.scene.focal === 12 && r.scene.lv === false && mirrors(r),
    `the 12-60 picked without a scene: 12 mm, live view off, the aperture "auto" with the camera's f-number, the read-out's: ${J(r)}`);
    await use('sc-lv', '1'); await use('sc-ev', 7);
    const zoomed = [];
    for (const f of [60, 12]) { await use('sc-focal', f); r = await until((x) => x.scene?.lv && x.scene.focal === f && x.line.includes(`zoom step ${f} mm`) && mirrors(x)); zoomed.push([f, r?.apText, camera(r), r?.scene?.widest]); }
    ok(zoomed.every(([, text, cam, w]) => text === `auto ${cam}` && Number(cam.slice(2)) >= w), `live view on, the zoom to 60 and 12 mm: the control following the camera's plan: ${J(zoomed)}`);
    // the zoom control: the same focal length, from either side
    await use('lens-zoom', 40);
    const both = await ev(`['sc-focal', 'lens-zoom'].map((id) => document.getElementById(id).value)`);
    r = await until((x) => x.scene?.focal === 40 && x.zoom[2] === '40');
    ok(J(both) === J(['40', '40']) && r?.scene?.focal === 40 && r.focal === '40' && r.focalText === '40 mm' && r.line.includes('zoom step') && J(r.zoom) === J(['12', '60', '40', '40 mm', '12 mm f/3.5', '60 mm f/5.6', '']),
      `the zoom control to 40 mm: the scene, the panel's slider at once and after the status: ${J([both, r?.scene?.focal, r?.focal, r?.zoom])}`);
    const focus = await ev(`(() => { const el = document.getElementById('lens-zoom'); el.focus(); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); const during = document.activeElement === el;
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); return [during, document.activeElement === el]; })()`);
    ok(J(focus) === J([true, false]), `the zoom control let go gives the focus back to the camera's keys: ${J(focus)}`);
    await use('sc-focal', 30);
    r = await until((x) => x.scene?.focal === 30 && x.zoom[2] === '30');
    ok(r?.zoom[2] === '30' && r.zoom[3] === '30 mm', `the panel's slider to 30 mm: the zoom control follows: ${J(r?.zoom)}`);
    const start = r?.mode ?? 0, modes = [];
    for (let k = 0; k < (r?.modes ?? 0); k++) {     // (E118's positions have no names in its build: by number)
      await modeDial(k);
      r = await until((x) => x.mode === k && x.scene?.focal === 30 && mirrors(x), 20000);
      modes.push([k, r?.mode, r?.apText, camera(r), mirrors(r), r?.phase]);
    }
    ok(modes.length >= 8 && modes.every(([k, mode, , , m, ph]) => mode === k && m && ph === 'running'),
      `every position of the camera's mode dial at 30 mm: the control the camera's f-number in each, the session running: ${J(modes)}`);
    notes.push(`the mode dial's positions at 30 mm: ${modes.map(([k, , text]) => `${k} ${text}`).join(', ')}`);
    await modeDial(start);
    await use('sc-mode', 'manual');
    r = await until((x) => x.scene?.mode === 'manual' && !x.apOff);
    const menu = await ev(`[...document.getElementById('sc-ap').options].map((o) => o.textContent)`);
    ok(r && !r.note && menu.includes('f/4.9 (wide open)') && !menu.includes('f/4') && !menu.includes('auto'), `the scene in manual: the control on, its note gone, the menu from the widest at 30 mm, f/4.9, no f/4: ${J([r?.apText, menu])}`);
    await use('sc-ap', 4.9);
    r = await until((x) => x.scene?.set === 4.9 && x.apText === 'f/4.9 at 30 mm');
    ok(r?.scene.at === 30, `manual, f/4.9 picked at 30 mm: "f/4.9 at 30 mm": ${J(r)}`);
    const kept = [];
    for (const f of [60, 12]) { await use('sc-focal', f); r = await until((x) => x.scene?.focal === f && x.line.includes(`zoom step ${f} mm`)); kept.push([f, r?.apText, r?.ap, r?.readout]); }
    ok(kept.every(([f, text, ap, read]) => text === 'f/4.9 at 30 mm' && ap === '4.9' && read === (f === 60 ? 'f/5.6' : 'f/4.9')),
      `manual, the zoom to 60 and 12 mm: "f/4.9 at 30 mm" kept, the read-out the aperture in use (f/5.6 at 60 mm): ${J(kept)}`);
    await pick('olympus-12-50-3.5-6.3');
    r = await until((x) => x.mount === 'olympus-12-50-3.5-6.3' && x.scene?.lv && x.scene.focal === 12 && x.scene.set === 4.9, 90000);
    ok(r?.min === '12' && r.max === '50' && r.focal === '12' && r.focalText === '12 mm' && r.apText === 'f/4.9 at 12 mm' && r.scene.mode === 'manual' && r.scene.ev === 7 && r.line.includes('zoom step 12 mm'),
      `the 12-50 picked in manual: 12 mm, "f/4.9 at 12 mm", manual, live view and brightness carried: ${J(r)}`);
    // its lever: T held from the page until the slider has moved a few times (the motor runs in lab time, which a busy
    // computer slows), let go off the button; then W to the wide end, where it stops by itself
    const lever = (id, until) => ev(`(async () => { const b = document.getElementById(${J(id)}), o = { pointerId: 9, bubbles: true, button: 0 }, v = () => Number(document.getElementById('lens-zoom').value), seen = [b.hidden];
      b.dispatchEvent(new PointerEvent('pointerdown', o)); for (const t0 = Date.now(); Date.now() - t0 < 30000 && !(${until});) { await new Promise((r) => setTimeout(r, 100)); if (seen.at(-1) !== v()) seen.push(v()); }
      document.body.dispatchEvent(new PointerEvent('pointerup', o)); return seen; })()`);
    const tele = await lever('zoom-t', 'seen.length >= 5');
    await sleep(700);
    r = await read(); await sleep(500);
    const still = await read();
    ok(tele[0] === false && tele.length >= 4 && tele.slice(1).every((v, i) => i === 0 || v > tele[i]) && r.scene.focal > 12 && still.scene.focal === r.scene.focal && still.zoom[2] === String(r.scene.focal),
      `the 12-50's T held: the slider rises, and stays where T was let go: ${J([tele, r.scene?.focal, still.scene?.focal, still.zoom])}`);
    await lever('zoom-w', 'v() === 12');
    r = await until((x) => x.scene?.focal === 12 && x.zoom[2] === '12', 10000);
    ok(r?.scene?.focal === 12 && r.zoom[2] === '12' && r.focal === '12', `W held to the wide end: ${J([r?.scene?.focal, r?.zoom])}`);
    // a click no pointer made (Enter, a screen reader) is a short press of the lever, as of a camera button
    const pulse = await ev(`(async () => { const b = document.getElementById('zoom-w'), on = () => b.classList.contains('down'); b.click(); const at = on(); await new Promise((r) => setTimeout(r, 1000)); return [at, on()]; })()`);
    ok(J(pulse) === J([true, false]), `W clicked without a pointer: pressed, then let go: ${J(pulse)}`);
    await use('sc-mode', 'auto');
    await until((x) => x.scene?.mode === 'auto' && mirrors(x));
    await pick('olympus-150-600-5-6.3');
    r = await until((x) => x.mount === 'olympus-150-600-5-6.3' && x.scene?.focal === 150 && x.scene.lv && mirrors(x), 90000);
    ok(r?.focal === '150' && r.focalText === '150 mm' && mirrors(r) && Number(camera(r).slice(2)) >= 5 && r.scene.ev === 7,
      `the scene back in auto, the 150-600 picked: 150 mm, the control "auto" with the camera's f-number, never wider than f/5: ${J(r)}`);
    await pick('');
    r = await until((x) => x.lens === '' && x.mount === null && x.scene?.lv && x.scene.focal === 150 && x.phase === 'running' && x.readout !== null, 90000);
    const hidden = await ev(`document.getElementById('sc-lens').hidden`);
    ok(r?.lens === '' && r.mount === null && hidden && r.min === '8' && r.max === '150' && r.focalText === '150 mm' && !r.apOff && !r.note && !r.apText.startsWith('auto') && r.scene.ev === 7,
      `"no lens asked for" picked: no mount, no lens line, the slider 8..150, the aperture control on in auto without its note, the scene carried: ${J([hidden, r])}`);
    ok(J(r?.zoom) === J(['8', '150', '150', '150 mm', '8 mm –', '150 mm –', 'no lens']), `the zoom control with no lens asked for: ${J(r?.zoom)}`);
    // (read again some time later: the status above is the one that was waited for)
    await sleep(1500);
    r = await read();
    ok(r?.phase === 'running' && r.readout !== null, `the session running at the end: ${J([r?.phase, r?.readout])}`);
    notes.push(`player ${url.replace(/\?t=.*/, '')}`);
    ok(p.thrown.length === 0, `thrown on the page, caught by nothing: ${J(p.thrown)}`);
  } catch (e) {
    ok(false, `${e.stack || e}`.slice(0, 600));
  } finally { off(); stop(); }
  return { ...t, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--browser');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = lenspageUnits();
    console.log(`the page's lens part: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--browser')) {
    const b = await lenspageBrowser();
    console.log(`the page's lens change in Chrome (E118): ${b.checks - b.bad.length}/${b.checks}`);
    b.notes.forEach((x) => console.log('   note:', x));
    b.bad.forEach((x) => console.log('  ', x));
    if (b.not_run) notRun('the lens page on E118 in Chrome', b.not_run);
    n += b.bad.length;
  }
  process.exitCode = n ? 1 : 0;
  process.exit();
}
