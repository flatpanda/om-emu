// INFO's still information in playback (src/lab/camapp.mjs still_record: S-PLAYSEQ's getStillInfo and getHistogram,
// S-PLAYCOMP's getStillInfo, S-CARD's capture record; docs/model-survey.md findings 57, 80 and 94):
//   playInfoSession  (firmware) a play session on the body of OM_EMU_MODEL (E143 by default): start, S1, S2 twice (two
//                    pictures on the card), PLAY (the newest shown), RIGHT (the other picture: the image S-PLAYSEQ
//                    shows moves and the GUI's frame changes), LEFT (back: the frame PLAY drew), INFO three times
//                    (the detail view, the view without information, the simple view again) and PLAY back to the
//                    shooting screen, each step's GUI state checked (frames are compared before INFO only;
//                    test_hilight.mjs compares those after it), and at
//                    the detail view the GUI's still information record as
//                    the firmware's own converter (fact play.still's convert: src/fw/facts.mjs stillFields) fills it,
//                    read at the converter's last return. Where PlyCom asks the play module (the E118 family:
//                    S-PLAYSEQ's answer to the synchronous request 3) or the play component (E143's, E146's, E147's and
//                    the E144 family's PlyCom: S-PLAYCOMP's answer in the component's struct), the record is the
//                    picture's own: the date the camera's clock gave at the capture (its read called again here,
//                    camapp's clock(): the clock is not set in the lab, so each build's default), the size of its
//                    file's JPEG (S-RECFILE, read back from the card by refs/volume.mjs and decoded by refs/jpeg.mjs),
//                    the focal length of the lens at the capture (S-LENS's zoom step, the native lens's, or on a body
//                    with a built-in lens the getter its EXIF set calls, in tenths of a mm: 4.5 mm, finding 158) and the
//                    release's exposure time (1/125 s without S-SCENE); and the histogram request answered with the
//                    file's own bins (black without S-SCENE; playHistSession has pictures with a scene).
//                    Between LEFT and INFO, OK opens the playback wizard (SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY, its
//                    screen drawn: the frame changes) where the body's OK opens one (not on OK_OPENS_NOTHING's),
//                    PLAY from it returns to the shooting screen (it called a null screen before the image type
//                    was answered, docs/model-survey.md finding 108) and PLAY shows the newest picture again with
//                    PLAY's frame. At the end, on ERASE_DIALOG's bodies, Delete opens the erase dialog, UP moves its
//                    cursor and OK sends PlaySingleFrame::eraseCurrent (21): on ERASE_NATIVE's bodies S-PLAYSEQ
//                    performs it (test/test_erase.mjs has the erase's checks: here one picture left, counted and on
//                    the card), on the others it refuses it (findings 110 and 140): the session stops with that
//                    refusal and both pictures stay on the card (the E118 family's OK acts on a GUI timer, which
//                    runs on the second timer unit, src/dev/timer2.mjs, finding 155). The session is camapp 1's
//                    (the Player's camapp '1'): S-PLAYSEQ and S-PLAYCOMP are its stand-ins, and under control
//                    camapp 3 (E143's default) the play module runs natively and installs neither
//                    (docs/hle-gaps/4.3.md 4.3.37). On E143, E146 and E147 a camapp 3 session follows
//                    (wizardSession): OK in playback opens the wizard over a copy of the picture the native play
//                    module makes on S-IMGPIPE (a full-size decode into MM's bank 0x22, then a scale into a second
//                    view bank, 4.3.38; on E146 and E147 between them the face detection's 3079 picture, 4.3.42),
//                    then a second (infoSession3): INFO's checks with the native play module answering, two shots,
//                    PLAY, RIGHT, LEFT, INFO three times, the record against the file's Exif and SOF and the
//                    histogram request's answer against the VSC unit's runs (4.3.59), the first picture before the
//                    clock is set and the second after it and at another compensation (4.3.68)
//   playHistSession  (firmware) INFO's detail view on four pictures, control camapp 1 (docs/hle-gaps/4.2.md 4.2.15): one
//                    put on the card before the session, turned (Orientation 6), one without a scene, two of the static scene at two
//                    exposures. On each the response's four series are the ones counted here from the card's file (read
//                    by refs/volume.mjs, decoded by refs/jpeg.mjs) at the size it has in the request's box, no two
//                    pictures' the same; on HIST_PANELS' bodies each column of the four panels has the height of its
//                    bin. Negative control: the mutant hist-unfilled, the empty answer as it was, has no column.
//                    The record the GUI gets for the two of the scene has its file's exposure time, not the scene's
//                    own (the scene panel's here, which the camera does not know)
//   playHistUnits    (firmware-free) the size in the box, the count, the request's form (src/lab/playhist.mjs); an exposure time as a
//                    fraction
//   node emu/test/test_playinfo.mjs [--hist | --units]   (with OM_EMU_MODEL=E122 etc.; exit 1 on a failure)
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
// the bodies whose Delete in playback opens the erase dialog (test/test_erase.mjs ERASE_DIALOG: X, 2026-11-10, and
// E143, E137 and E125 since their media status is OK, finding 138; E145's, E129's and E132's UI_IN tables hold no
// Delete key), and
// those whose eraseCurrent runs natively (ERASE_NATIVE there)
import { ERASE_DIALOG, ERASE_NATIVE } from './test_erase.mjs';

// the GUI's still information record (OlyHfwOpePlyCom's dump 0x50acd02d names the fields: createDate.year +0, month
// +2, date +3, hour +4, minute +5, pictureSize +8 / +10, expTime +40 / +44, focalLength +56; D, src/fw/facts.mjs
// stillFields)
const GUI = { year: 0, month: 2, day: 3, width: 8, height: 10, exp: 40, focal: 56 };
// the built-in lens's focal length at a capture, the getter's answer / 100 (src/fw/facts.mjs builtinFocal; the zoom
// number 1's row of its table, D: E145 0x601b278c, E129 0x6058365c, E132 0x605836bc, each 450; the TG-7 and TG-5
// at their wide end, 4.5 mm; on E129 and E132 with S-ZOOMNO's zoom number, X: 0 without it reads a pointer's half,
// 2203 and 2110): docs/model-survey.md finding 158
const BUILTIN_FOCAL_MM = { E145: 4.5, E129: 4.5, E132: 4.5 };
// a start that waits at a prompt S1 does not leave: the keys that answer it (bin/modelcheck.mjs START_PROMPT: E132's
// date and time setting has no Cancel, UP and OK five times set the clock; E145's and E129's S1 leaves theirs)
export const START_KEYS = { E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// the bodies whose OK in playback opens nothing, held strictly: a body that opens the wizard fails here until it is
// taken out. E147, E144, E139, E134 and E148 were (X, 2026-11-10) until the idle image released every type-2 UI_IN key
// (play.mjs TYPE2_KEYS, 2026-11-22): each held one pressed from the start (E147's 0x120b), and with it held again OK
// opens nothing (X, E147 and E144). None is left
const OK_OPENS_NOTHING = new Set([]);
// getHistogram's response (the flags and the series PlyCom's copy reads, E143 0x50acdeb0..0x50acdf8e, D)
const HIST_RESPONSE = { flags: [4, 1032, 2060, 3088], series: [8, 1036, 2064, 3092], bins: 32 };
function histogramResponse(lab, A) {
  const res = lab.sim.u32(A(0x60360C88)) >>> 0, words = (a, n) => Array.from({ length: n }, (_, i) => lab.sim.u32(a + 4 * i) >>> 0);
  return { flags: HIST_RESPONSE.flags.map((o) => lab.sim.read(res + o, 1)[0]), series: HIST_RESPONSE.series.map((o) => words(res + o, HIST_RESPONSE.bins)) };
}
// the box INFO's detail view asks the histogram of (X: the request's words at +4 and +6 of its parameters)
const histBox = (MODEL) => (['E143', 'E146', 'E147'].includes(MODEL) ? [474, 338] : [344, 258]);
// The four series of a decoded JPEG as the box shows it, in this file's own arithmetic: the largest size of its aspect
// in the box (an even width), each pixel the nearest of the picture, whose Cb and Cr are its pair's even pixel's; Y and full-range BT.601's R, G and B in 32 bins,
// scaled to a sum of 128 with the driver's rounding (the factor 2 * floor(2^23 / area)) and cut at 32
function countedSeries(jpeg, [bw, bh]) {
  const { width: W, height: H, components: [Y, Cb, Cr] } = jpeg;
  const w = Math.min(bw, Math.floor(bh * W / H)) & ~1, h = Math.min(bh, Math.floor(bw * H / W)), n = [0, 1, 2, 3].map(() => new Array(32).fill(0));
  const of = (c, x, y) => c.samples[Math.floor(y * c.height / H) * c.width + Math.floor(x * c.width / W)], cut = (v) => Math.max(0, Math.min(255, v));
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = Math.floor((2 * i + 1) * W / (2 * w)), y = Math.floor((2 * j + 1) * H / (2 * h)), l = of(Y, x, y), b = of(Cb, x & ~1, y) - 128, r = of(Cr, x & ~1, y) - 128;
      [l, l + 1.402 * r, l - 0.344136 * b - 0.714136 * r, l + 1.772 * b].forEach((v, k) => { n[k][cut(Math.round(v)) >> 3] += 1; });
    }
  }
  const factor = 2 * Math.floor(8388608 / (w * h));
  return n.map((bins) => bins.map((v) => Math.min(32, Math.floor(v * factor / 131072))));
}
// a decoded JPEG turned as an Orientation shows it, by quarter turns of its planes: 6 one clockwise, 3 two, 8 three
function turnedJpeg(jpeg, code) {
  const quarter = ({ width: w, height: h, samples }) => {
    const out = new samples.constructor(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + h - 1 - y] = samples[y * w + x];
    return { width: h, height: w, samples: out };
  };
  let p = jpeg;
  for (let n = { 1: 0, 6: 1, 3: 2, 8: 3 }[code]; n > 0; n--) p = { width: p.height, height: p.width, components: p.components.map(quarter) };
  return p;
}
// cameraPhoto's Exif with another Orientation: its IFD0's first entry, a SHORT of the value 1
function withOrientation(bytes, code) {
  const b = Uint8Array.from(bytes), at = 2 + 4 + 6 + 8 + 2;
  if (b[at] !== 0x12 || b[at + 1] !== 1 || b[at + 8] !== 1) throw new Error('cameraPhoto\'s first entry is not the Orientation');
  b[at + 8] = code;
  return b;
}
const WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE';
export async function playInfoSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A, MODEL, fact } = await import('../src/fw/model.mjs');
  const { STILL_E143 } = await import('../src/fw/facts.mjs');
  const { LENS_MOUNT } = await import('../src/lab/camapp.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '1' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  // the converter's calls: the GUI's record as the converter leaves it, read at its return (the record is the
  // caller's stack frame's)
  const calls = [], rd = (a, n) => lab.sim.read(a, n), still = fact('play.still', STILL_E143);
  if (!still) return { checks: 1, bad: [`${MODEL}: no still information layout (fact play.still ${JSON.stringify(still)})`] };
  lab.observe(still.convert, (l, r) => {
    const rec = r.a1 >>> 0, ret = r.mdr >>> 0;
    lab.hook_rt(ret, (h, rr) => { lab.hooks.delete(ret); calls.push(rd(rec, GUI.focal + 4)); lab.passthrough(rr); }, 'test still converter return');
  }, 'test still converter');
  const press = (k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 1200e6); };
  const name = () => lab.state_names.get(lab.state()), digest = () => createHash('sha256').update(s.frame('boundary', true)[2]).digest('hex');
  s.idle_slice(lab.lab_time() + 1500e6);
  for (const k of [...(START_KEYS[MODEL] ?? []), 's1', 's2', 's1', 's2']) press(k);
  const shooting = lab.state(), cam = s.camapp;
  ok(cam.images.length === 2 && cam.card_images() === 2 && s.storage?.files.length === 2, `${MODEL}: two pictures on the card (${cam.images.length} taken, ${cam.card_images()} counted, ${s.storage?.files.length} files)`);
  // PLAY shows the newest, RIGHT the other one (the images wrap around), LEFT the newest again: the image S-PLAYSEQ
  // shows (play_cur, which S-PLAYSEQ's getNumber and S-PLAYCOMP's answer from) and the GUI's frame, whose file number
  // follows it (X: 100-0002, then 100-0001)
  press('play');
  ok(name() === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE' && cam.play_cur === 1, `${MODEL}: PLAY ${name()}, image ${cam.play_cur + 1} of 2 shown`);
  const f0 = digest();
  press('right');
  const f1 = digest();
  ok(name() === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE' && cam.play_cur === 0 && f1 !== f0, `${MODEL}: RIGHT ${name()}, image ${cam.play_cur + 1} shown, the frame ${f1 === f0 ? 'unchanged' : 'changed'}`);
  press('left');
  // (one composite: a frame at the boundary runs the lab to the next boundary first, play.mjs frame)
  const f2 = digest();
  ok(name() === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE' && cam.play_cur === 1 && f2 === f0, `${MODEL}: LEFT ${name()}, image ${cam.play_cur + 1} shown, the frame ${f2 === f0 ? "PLAY's" : 'another'}`);
  // OK's playback wizard, and PLAY from it (finding 108)
  press('ok');
  const fw = digest(), opens = !OK_OPENS_NOTHING.has(MODEL);
  ok(opens ? name() === WIZARD && fw !== f2 : name() === SINGLE && fw === f2, `${MODEL}: OK ${name()}, the frame ${fw === f2 ? 'unchanged' : 'changed'} (${opens ? 'the wizard drawn' : 'nothing opens'} expected)`);
  press('play');
  ok(lab.state() === shooting, `${MODEL}: PLAY from OK's ${opens ? 'wizard' : 'playback'} to 0x${lab.state().toString(16)} ${name()}, the shooting screen's 0x${shooting.toString(16)}`);
  press('play');
  const f3 = digest();
  ok(name() === SINGLE && cam.play_cur === 1 && f3 === f0, `${MODEL}: PLAY again ${name()}, image ${cam.play_cur + 1} shown, the frame ${f3 === f0 ? "PLAY's" : 'another'}`);
  const before = calls.length;
  press('info');
  ok(name() === 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL', `${MODEL}: INFO ${name()}`);
  ok(calls.length > before, `${MODEL}: INFO converts the still information (${calls.length - before} calls)`);
  const img = cam.images[cam.play_cur], file = s.storage?.files[cam.play_cur], log = [...s.steps.flatMap((x) => x.camapp ?? []), ...cam.log];
  const answers = (kind) => log.filter(([k, d]) => k === kind && /^getStillInfo/.test(d)).length;
  if (!calls.length || !img || !file) return { checks, bad: [...bad, `${MODEL}: no conversion or no picture (${calls.length}, ${cam.images.length}, ${s.storage?.files.length})`] };
  const b = calls[calls.length - 1], byte = (o) => b[o], u16 = (o) => b[o] | b[o + 1] << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0;
  const got = { date: [u16(GUI.year), byte(GUI.month), byte(GUI.day)], size: [u16(GUI.width), u16(GUI.height)], exp: [u32(GUI.exp), u32(GUI.exp + 4)], focal: u32(GUI.focal) };
  // who answered: the play module (S-PLAYSEQ) or the component (S-PLAYCOMP), one of them
  const seq = answers('play'), comp = answers('playcomp');
  ok((seq > 0) !== (comp > 0), `${MODEL}: getStillInfo answered by one of S-PLAYSEQ (${seq}) and S-PLAYCOMP (${comp})`);
  // the picture's file read back independently: its JPEG's size
  const st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
  const e = vol.find(file.path.slice(3).replaceAll('\\', '/')), jpeg = decodeJpeg(vol.data(e));
  ok(got.size.join('x') === `${jpeg.width}x${jpeg.height}`, `${MODEL}: the record's size ${got.size.join('x')}, the card's JPEG ${jpeg.width}x${jpeg.height}`);
  // the camera's clock now (it is not set in the lab: each build's default, which does not advance), as at the capture
  const clock = s.camapp.clock();
  ok(clock && got.date.join() === clock.date.slice(0, 3).join() && clock.date[0] > 0, `${MODEL}: the record's date ${got.date.join('-')}, the camera's clock ${clock?.date.join('-')} (status ${clock?.status})`);
  // the lens at the capture: a mounted one's focal length (S-LENS or the native lens), or the built-in lens's as the
  // getter its EXIF set calls answers it (fact lens.focal), the wide end's 4.5 mm on the three (BUILTIN_FOCAL_MM)
  const lens = LENS_MOUNT || !!s.lens, builtin = BUILTIN_FOCAL_MM[MODEL];
  ok(got.focal === Math.round((img.focal_mm ?? 0) * 10) && img.focal_mm > 0 && (builtin === undefined) === lens && (builtin === undefined || img.focal_mm === builtin),
    `${MODEL}: the record's focal length ${got.focal / 10} mm, the lens's at the capture ${img.focal_mm} mm (${lens ? 'a mounted lens' : `a built-in lens, ${builtin} mm expected`})`);
  ok(got.exp.join('/') === '1/125', `${MODEL}: the record's exposure time ${got.exp.join('/')} s`);
  // the histogram request answered by S-PLAYSEQ on every body: the series of the file's picture, here black (a capture
  // without S-SCENE)
  const hist = histogramResponse(lab, A), black = countedSeries(jpeg, histBox(MODEL));
  ok(hist.flags.every((x) => x === 1) && JSON.stringify(hist.series) === JSON.stringify(black) && black.every((x) => x[0] === 32 && x.every((v, i) => !i || !v)),
    `${MODEL}: the histogram's flags ${hist.flags}, its series ${JSON.stringify(hist.series)}, the black file's ${JSON.stringify(black)}`);
  // INFO's other views: the picture without information, then the simple view; PLAY back to the shooting screen
  press('info');
  ok(name() === 'SS_PLAY_SINGLE/ID_ST_DISP_OFF', `${MODEL}: INFO again ${name()}`);
  press('info');
  ok(name() === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', `${MODEL}: INFO a third time ${name()}`);
  press('play');
  ok(lab.state() === shooting, `${MODEL}: PLAY back to 0x${lab.state().toString(16)} ${name()}, the shooting screen's 0x${shooting.toString(16)}`);
  // the erase dialog, and the erase (S-PLAYSEQ's eraseCurrent natively, finding 137) or its refusal (findings 110
  // and 140): no silent success, both files kept
  if (ERASE_DIALOG.has(MODEL)) {
    const native = ERASE_NATIVE.has(MODEL);
    press('play');
    press('delete');
    ok(name() === WIZARD, `${MODEL}: Delete ${name()} (the erase dialog)`);
    press('up');
    let refusal = null;
    try { press('ok'); } catch (e) { refusal = e; }
    const vol2 = openVolume((lba, n) => st.card.read(lba, n)), kept = s.storage.files.filter((x) => vol2.find(x.path.slice(3).replaceAll('\\', '/')));
    if (native) {
      ok(refusal === null && name() === SINGLE && cam.play_cur === 0, `${MODEL}: OK in the erase dialog: ${refusal ? refusal.message.slice(0, 160) : `${name()}, image ${cam.play_cur === null ? '-' : cam.play_cur + 1} shown`}`);
      ok(kept.length === 1 && cam.card_images() === 1 && cam.erased === 1, `${MODEL}: after the erase ${kept.length} of the 2 files on the card, ${cam.card_images()} counted, ${cam.erased} erased`);
    } else {
      ok(refusal !== null && /S-PLAYSEQ: play request 21 \(PlaySingleFrame::eraseCurrent\)/.test(refusal.message), `${MODEL}: OK in the erase dialog: ${refusal ? refusal.message.slice(0, 160) : 'no refusal'}`);
      ok(kept.length === 2 && cam.card_images() === 2, `${MODEL}: after the refusal ${kept.length} of the 2 files on the card, ${cam.card_images()} counted`);
    }
  }
  if (WIZARD_C3.has(MODEL)) {
    // (E146, E147: with CPU 3's work stood in too, where the face detection's request reaches the lab, S-PLAYFACE)
    for (const cpu3 of MODEL === 'E143' ? [null] : [null, 'stand-in']) {
      const c3 = await wizardSession(Player, PLAYER_PARSER, env, MODEL, cpu3);
      checks += c3.checks; bad.push(...c3.bad.map((x) => (cpu3 ? `CPU 3 stood in: ${x}` : x)));
    }
  }
  if (INFO_C3.has(MODEL)) {
    const c3 = await infoSession3(Player, PLAYER_PARSER, env, MODEL);
    checks += c3.checks; bad.push(...c3.bad);
  }
  return { checks, bad };
}

// The camapp 3 counterpart of playInfoSession's INFO checks (E143's default; E146 and E147 with camapp 3;
// docs/hle-gaps/4.3.md 4.3.59): two shots, PLAY, RIGHT, LEFT, INFO three times and PLAY back, with no stand-in
// answering the play requests (neither S-PLAYSEQ nor S-PLAYCOMP in use: the native play module and its component).
// The first picture is taken with the clock unset and no compensation; then the clock is set (CLOCK_SET), the sub dial
// turned two detents (the compensation at P) and the second picture taken, so the two files differ in the date, the
// exposure time, the FNumber and the ExposureBiasValue and the record itself tells which file is shown (4.3.68).
// Checked: each step's GUI state; the component's getNumber (OlyHfwOpePlyCom's wrapper, the index, file number and
// folder at its return) 2, 1, 2 for PLAY, RIGHT and LEFT, RIGHT's frame another and LEFT's PLAY's; at PLAY, RIGHT,
// LEFT and INFO's detail view the record the converter (fact play.still convert) leaves against the file shown, read
// back from the card by refs/volume.mjs, and against the other file (the control: the date, exposure time, FNumber and
// bias are not that one's): the date its Exif DateTimeOriginal holds (0000:00:00 00:00:00 with the clock unset, X; with
// it set, between the camera's clock read before and after the shot), the picture's size its SOF's (refs/jpeg.mjs), the
// exposure time its ExposureTime, the focal length its FocalLength in tenths of a mm, the ISO (the GUI's +88,
// src/fw/facts.mjs STILL_GUI) its ISOSpeedRatings, the bias its ExposureBiasValue and the FNumber its FNumber, the size
// and the exposure not 0; and the histogram request (PlyCom's getHistogram,
// sync 7: its copy reads the response's flag at +4 and the four series of `d2` u32 bins at +8, +1036, +2064, +3092,
// E143 0x50acdeb0..0x50acdf8e, D) answered by the play component: the flag 1 and the four series the VSC histogram
// unit's last four runs on the TFT channel (Y, R, G, B, docs/hle-gaps/4.2.md 4.2.7), each with a bin set, as the
// device ended them
const INFO_C3 = new Set(['E143', 'E146', 'E147']);
// the GUI record's ISO (src/fw/facts.mjs STILL_GUI, D), its hour, minute and second, its expBias and its FNumber (the
// fields the dump 0x50acd02d names; the offsets X, 4.3.68), and the Exif tags read (refs/exif.mjs)
const GUI_ISO = 88, GUI_TIME = [4, 5, 6], GUI_BIAS = 48, GUI_FNUMBER = 80;
const EXIF = { date: 0x9003, exp: 0x829A, focal: 0x920A, iso: 0x8827, bias: 0x9204, fnumber: 0x829D };
// the clock setting: the lab's S-SCPU-CLOCK (src/lab/nav.mjs clock), seconds since 1970 of the date the camera then has
const CLOCK_SET = Date.UTC(2026, 9, 7, 10, 30, 0) / 1000;
// OlyHfwOpePlyCom's getNumber wrapper (src/lab/camapp.mjs PLAY_COMPONENT) and getHistogram's first read of the
// response (`movbu (4,a0),d0`, a0 the response; E143's, ported by A), the response's series (D, above) and the TFT
// channel (docs/om1-vsc-spec.md section 1)
const GET_NUMBER = 0x50ACF1A8, HIST_COPY = 0x50ACDEB0, HIST_SERIES = [8, 1036, 2064, 3092], HIST_FLAG = 4, TFT_CH = 2, FOLDER = 100;
async function infoSession3(Player, PLAYER_PARSER, env, MODEL) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { A, fact } = await import('../src/fw/model.mjs');
  const { STILL_E143 } = await import('../src/fw/facts.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device: 'tft', camapp: '3' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, vsc = lab.sim.m.devices.vsc, still = fact('play.still', STILL_E143);
  const tag = `${MODEL} camapp 3`, rd = (a, n) => lab.sim.read(a, n), u32 = (a) => lab.sim.u32(a) >>> 0;
  const le = (b, o, n) => (n === 2 ? b[o] | b[o + 1] << 8 : (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0);
  const words = (a, n) => Array.from({ length: n }, (_, i) => u32(a + 4 * i));
  const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); idle(1200e6); };
  const name = () => lab.state_names.get(lab.state()), digest = () => createHash('sha256').update(s.frame('boundary', true)[2]).digest('hex');
  // the converter's record at its return, getNumber's answer at its return, the histogram response at its copy
  const records = [], numbers = [], hists = [], runs = [];
  lab.observe(still.convert, (l, r) => {
    const rec = r.a1 >>> 0, ret = r.mdr >>> 0;
    lab.hook_rt(ret, (h, rr) => { lab.hooks.delete(ret); records.push(rd(rec, GUI_ISO + 4)); lab.passthrough(rr); }, 'test still converter return');
  }, 'test still converter');
  lab.observe(A(GET_NUMBER), (l, r) => {
    const p = [r.a1 >>> 0, r.d0 >>> 0, r.d1 >>> 0], ret = r.mdr >>> 0;
    lab.hook_rt(ret, (h, rr) => { lab.hooks.delete(ret); numbers.push(p.map(u32)); lab.passthrough(rr); }, 'test getNumber return');
  }, 'test getNumber');
  lab.observe(A(HIST_COPY), (l, r) => {
    const a = r.a0 >>> 0, n = r.d2 >>> 0;
    hists.push({ flag: rd(a + HIST_FLAG, 1)[0], n, series: HIST_SERIES.map((o) => words(a + o, n)), runs: runs.slice(-4) });
  }, 'test getHistogram copy');
  // the unit's runs as the device ends them (its own bins, no read counted)
  const histEnd = vsc.histEnd.bind(vsc);
  vsc.histEnd = (c) => { histEnd(c); const b = c === TFT_CH ? vsc.histBins(c) : null; if (b?.bins) runs.push(b.bins); };
  try {
    s.idle_slice(lab.lab_time() + 1500e6);
    const clock = () => s.camapp.clock(), sec = (d) => Date.UTC(d[0], d[1] - 1, ...d.slice(2)) / 1000;
    const unset = clock();
    for (const k of ['s1', 's2']) press(k);
    pl.run_input({ type: 'token', token: `CLOCK:${CLOCK_SET}` });
    if (pl.error) throw pl.error;
    for (let k = 0; k < 2; k++) { s.dial_input('sub', 1); idle(500e6); }
    const before = clock();
    for (const k of ['s1', 's2']) press(k);
    const after = clock();
    ok(unset?.status !== 0 && before?.status === 0 && after?.status === 0 && sec(before.date) >= CLOCK_SET && sec(after.date) > sec(before.date) && sec(after.date) < CLOCK_SET + 60,
      `${tag}: the camera's clock unset at the first shot (status ${unset?.status}), then set by CLOCK:${CLOCK_SET}: ${JSON.stringify(before)} before the second shot, ${JSON.stringify(after)} after it`);
    const shooting = lab.state(), used = pl.stand_ins_in_use(), files = s.storage?.files ?? [];
    ok(files.length === 2 && used.includes('H-PLAYSTART') && !used.includes('S-PLAYSEQ') && !used.includes('S-PLAYCOMP'),
      `${tag}: two files (${files.length}), the play module native (H-PLAYSTART ${used.includes('H-PLAYSTART')}, S-PLAYSEQ ${used.includes('S-PLAYSEQ')}, S-PLAYCOMP ${used.includes('S-PLAYCOMP')})`);
    const vol = openVolume((lba, n) => s.storage.card.read(lba, n));
    const pictures = files.map((f) => {
      const e = vol.find(f.path.slice(3).replaceAll('\\', '/')), b = e ? vol.data(e) : null;
      return b && { number: Number(f.path.match(/(\d{4})\.JPG$/i)?.[1]), jpeg: decodeJpeg(b), exif: readExif(b)?.exif ?? new Map() };
    });
    // what each file holds in the record's terms, and what the record holds
    const wants = pictures.map((p) => {
      const x = p?.exif ?? new Map(), focal = x.get(EXIF.focal);
      return { date: (x.get(EXIF.date) ?? '').split(/[: ]/).map(Number), size: [p?.jpeg.width, p?.jpeg.height], exp: x.get(EXIF.exp),
        focal: focal ? Math.round(focal[0] * 10 / focal[1]) : null, iso: x.get(EXIF.iso), bias: x.get(EXIF.bias), fnumber: x.get(EXIF.fnumber) };
    });
    const held = (g) => ({ date: [le(g, GUI.year, 2), g[GUI.month], g[GUI.day], ...GUI_TIME.map((o) => g[o])], size: [le(g, GUI.width, 2), le(g, GUI.height, 2)],
      exp: [le(g, GUI.exp, 4), le(g, GUI.exp + 4, 4)], focal: le(g, GUI.focal, 4), iso: le(g, GUI_ISO, 4),
      bias: [le(g, GUI_BIAS, 4) | 0, le(g, GUI_BIAS + 4, 4) | 0], fnumber: [le(g, GUI_FNUMBER, 4), le(g, GUI_FNUMBER + 4, 4)] });
    const same = (p, q) => JSON.stringify(p) === JSON.stringify(q), [w1, w2] = wants;
    ok(w1 && w2 && ['exp', 'fnumber', 'bias'].every((f) => w1[f] && w2[f] && !same(w1[f], w2[f])) && w1.bias[0] === 0 && w2.bias[0] < 0,
      `${tag}: the two files' exposures differ by the compensation: ${JSON.stringify(w1)}, ${JSON.stringify(w2)}`);
    ok(w1 && w2 && same(w1.date, [0, 0, 0, 0, 0, 0]) && w2.date.length === 6 && sec(w2.date) >= sec(before.date) && sec(w2.date) <= sec(after.date),
      `${tag}: the files' Exif dates: ${w1?.date.join(' ')} with the clock unset, ${w2?.date.join(' ')} with it set (between ${before.date.join(' ')} and ${after.date.join(' ')})`);
    const step = (k, gui, index) => {
      numbers.length = 0; records.length = 0;
      press(k);
      const n = numbers.at(-1), pic = pictures[index - 1], g = records.at(-1), got = g ? held(g) : null, want = wants[index - 1], other = wants[2 - index];
      ok(name() === gui && JSON.stringify(n) === JSON.stringify([index, pic?.number, FOLDER]),
        `${tag}: ${k.toUpperCase()} ${name()}, getNumber ${JSON.stringify(n)} (${JSON.stringify([index, pic?.number, FOLDER])} expected)`);
      ok(got && same(got, want) && got.size[0] > 0 && got.exp[0] > 0 && got.exp[1] > 0 && ['date', 'exp', 'fnumber', 'bias'].every((f) => !same(got[f], other?.[f])),
        `${tag}: ${k.toUpperCase()}'s record ${JSON.stringify(got)} (${records.length} conversions), file ${index}'s ${JSON.stringify(want)}, the other's ${JSON.stringify(other)}`);
    };
    step('play', SINGLE, 2);
    const f0 = digest();
    step('right', SINGLE, 1);
    const f1 = digest();
    step('left', SINGLE, 2);
    const f2 = digest();
    ok(f1 !== f0 && f2 === f0, `${tag}: RIGHT's frame ${f1 === f0 ? "PLAY's" : 'another'}, LEFT's ${f2 === f0 ? "PLAY's" : 'another'}`);
    hists.length = 0;
    step('info', 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL', 2);
    // the histogram request: the component's answer is the unit's four runs
    const hst = hists.at(-1), sum = (b) => b.reduce((p, q) => p + q, 0);
    ok(hst && hst.flag === 1 && hst.runs.length === 4 && hst.series.every((b, k) => b.length === hst.runs[k].length && b.every((v, i) => v === hst.runs[k][i]) && sum(b) > 0),
      `${tag}: getHistogram's response ${hst ? `flag ${hst.flag}, ${hst.n} bins, sums ${hst.series.map(sum)}; the unit's last runs ${hst.runs.length}, sums ${hst.runs.map(sum)}` : 'not read'} (${hists.length} requests)`);
    // and the picture's own bins as the lab counts them under camapp 1 (its file at the size it has in the box, 4.2.15),
    // but for the display's filters: no bin more than 3 of 32 away
    const own = pictures[1] ? countedSeries(pictures[1].jpeg, histBox(MODEL)) : null;
    const far = own && hst ? Math.max(...own.flatMap((b, k) => b.map((v, i) => Math.abs(v - hst.series[k][i])))) : null;
    ok(far !== null && far <= 3, `${tag}: getHistogram's series are the file's own bins, at most ${far} away: ${JSON.stringify(hst?.series)}, counted ${JSON.stringify(own)}`);
    press('info');
    ok(name() === 'SS_PLAY_SINGLE/ID_ST_DISP_OFF', `${tag}: INFO again ${name()}`);
    press('info');
    ok(name() === SINGLE, `${tag}: INFO a third time ${name()}`);
    press('play');
    ok(lab.state() === shooting, `${tag}: PLAY back to 0x${lab.state().toString(16)} ${name()}, the shooting screen's 0x${shooting.toString(16)}`);
  } catch (e) { bad.push(`${tag}: ${e.message.split('\n').find((l) => /Error|refus/.test(l)) ?? e.message.slice(0, 300)} (${name()})`); }
  finally { vsc.histEnd = histEnd; }
  return { checks, bad };
}

// The camapp 3 session (E143's default; E146 and E147 with camapp 3; docs/hle-gaps/4.3.md 4.3.37, 4.3.38, 4.3.42): two shots, PLAY's view decoded natively
// (S-IMGPIPE's decode), then OK in playback opens the playback wizard, as under camapp 1. Before the wizard is drawn
// the native play module copies the picture shown into a second view bank in two image programs: a full-size decode
// (the unit masks A 0x80001, B 0x100001, C 0x107: the decode's without the prefilter and the map) of the play buffer's
// 1620 x 1080 picture into MM's bank 0x22 (0xcfbd5400, 1664 pixels a row; the codec's work in bank 0x5a,
// 0xc620f400), then the memory program with the prefilter (A 0x80301, B 0x100001, C 0) scaling it to 900 x 600 into
// the live-view bank's second element 0x9a43e000, which IMG1 shows under the wizard. Checked: the wizard's state and
// a changed frame, the two runs' words, the full-size bytes as the independent decoder's samples (3074 pairs), the
// view bank's as the test's own prefilter and interpolation of them (test_imgpipe.mjs expectedView, the taps of the
// library's row for 1620 to 900), IMG1 on that bank; PLAY from the wizard back to the shooting screen and PLAY showing
// the view again with one more view decode. E146 and E147 (4.3.42): their banks 0x5a and 0x22 at 0xc917e480 and
// 0xd2b44480; between the full-size decode and the view the play module asks for its face detection on a 640 x 426
// picture of the image format 3079 (a memory program with the taps 50, 33, 6 into a 640 x 480 buffer, its luma at
// 0xbc866a00, its chroma plane 640 x 480 bytes on, rows of 640 bytes), which S-PLAYFACE answers: three runs, the
// planes checked as the test's own computation (expectedView's pairs, the luma and the even rows' chroma pairs)
const WIZARD_C3 = new Set(['E143', 'E146', 'E147']);
const PICTURE = [1620, 1080], VIEW = [900, 600], TAPS = [68, 34, -4];
// MM's bank 0x5a (the codec's work) and bank 0x22's first element (the full-size picture), and the live-view bank
// 0x0a's second element (the wizard's view): src/fw/board.mjs play_banks; the addresses and pitches X
const FULL_PITCH = 2 * 1664, WIZARD_VIEW = 0x9A43E000, VIEW_PITCH = 2 * 5568;
const BANKS = { E143: [0xC620F400, 0xCFBD5400], E146: [0xC917E480, 0xD2B44480], E147: [0xC917E480, 0xD2B44480] };
// the face detection's picture (E146, E147; X): the format 3079's luma and chroma planes, the size, pitch and taps
const FACE = { dst: 0xBC866A00, dst2: 0xBC8B1A00, size: [640, 426], pitch: 640, taps: [50, 33, 6] };
async function wizardSession(Player, PLAYER_PARSER, env, MODEL, cpu3 = null) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { expectedView, framesAt1620 } = await import('./test_imgpipe.mjs');
  const { decodeJpeg: refDecode } = await import('../refs/jpeg.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '3', ...(cpu3 && { cpu3 }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, pipe = lab.sim.m.devices.imgpipe, bus = lab.sim.m.devices.bus;
  framesAt1620(s);                                                                  // H-TESTFRAME
  const [FULL_WORK, FULL_DST] = BANKS[MODEL], face = MODEL !== 'E143', want = face ? 3 : 2;
  // the 1.2 s after a key in 50 ms idle slices, as the Player's own loop runs them: CamApp's tick (S-TAKEPIC's capture,
  // TAKE's answers) comes at each slice's end, and a release whose S2 meets TAKE_MAIN's take-ready (RdyFastTrig2Wait)
  // needs more than one tick before the application's stop (docs/hle-gaps/4.1.md 4.1.32)
  const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); idle(1200e6); };
  const name = () => lab.state_names.get(lab.state()), digest = () => createHash('sha256').update(s.frame('boundary', true)[2]).digest('hex');
  const rows = (a, pitch, w, h) => { const row = 2 * w, out = new Uint8Array(row * h); for (let y = 0; y < h; y++) bus.read(a + y * pitch, out, y * row, row); return out; };
  try {
    s.idle_slice(lab.lab_time() + 1500e6);
    for (const k of ['s1', 's2', 's1', 's2']) press(k);
    const shooting = lab.state();
    press('play');
    const runs = pipe.runs, f0 = digest();
    // the picture's stream as PLAY's view decode read it: on E146 and E147 the face detection's planes overwrite the
    // copy the full-size decode reads (X: both at 0xbc866a00), so its bytes are taken here
    const seen = pipe.last(), shown = new Uint8Array(seen?.bytes ?? 0);
    if (seen) bus.read(seen.stream, shown);
    ok(name() === SINGLE && runs >= 1, `${MODEL} camapp 3: PLAY ${name()}, ${runs} decodes on S-IMGPIPE`);
    press('ok');
    const fw = digest(), ran = pipe.log.slice(-want), [full, mem] = [ran[0], ran.at(-1)], fp = face ? ran[1] : null, added = pipe.runs - runs;
    ok(name() === WIZARD && fw !== f0 && added === want, `${MODEL} camapp 3: OK ${name()}, the frame ${fw === f0 ? 'unchanged' : 'changed'}, ${added} runs (the wizard drawn and ${want} runs expected)`);
    if (face) {
      ok(fp?.memory === true && fp.format === 3079 && fp.src === FULL_DST && fp.dst === FACE.dst && fp.dst2 === FACE.dst2 && fp.pitch === FACE.pitch
        && fp.dst_width === FACE.size[0] && fp.dst_height === FACE.size[1] && JSON.stringify(fp.taps) === JSON.stringify([FACE.taps, FACE.taps]) && s.camapp.play_faces === 1,
        `${MODEL} camapp 3: OK's second run scales the picture to the face detection's 3079 planes, answered by S-PLAYFACE once (${s.camapp.play_faces}): ${JSON.stringify(fp)}`);
    }
    ok(full?.full === true && full.width === PICTURE[0] && full.height === PICTURE[1] && full.work === FULL_WORK && full.dst === FULL_DST && full.pitch === FULL_PITCH
      && full.dst_width === PICTURE[0] && full.dst_height === PICTURE[1],
      `${MODEL} camapp 3: OK's first run is the full-size decode into bank 0x22: ${JSON.stringify(full)}`);
    ok(mem?.memory === true && mem.src === FULL_DST && mem.src_pitch === FULL_PITCH && mem.width === PICTURE[0] && mem.height === PICTURE[1] && mem.dst === WIZARD_VIEW
      && mem.pitch === VIEW_PITCH && mem.dst_width === VIEW[0] && mem.dst_height === VIEW[1] && JSON.stringify(mem.taps) === JSON.stringify([TAPS, TAPS]),
      `${MODEL} camapp 3: OK's second run scales it with the prefilter into the view bank 0x9a43e000: ${JSON.stringify(mem)}`);
    // the bytes: the full-size picture as the independent decoder's samples, the view as the test's own computation
    const stream = full?.bytes === shown.length ? shown : new Uint8Array(0);
    const pic = full?.full ? refDecode(stream) : null;
    if (pic && mem?.memory) {
      const got = rows(FULL_DST, FULL_PITCH, ...PICTURE), [cy, cb, cr] = pic.components, w = PICTURE[0];
      let wrong = 0;
      for (let y = 0; y < PICTURE[1]; y++) for (let x = 0; x < w; x += 2) {
        const o = 2 * (y * w + x), c = y * cb.width + (x >> 1);
        if (got[o] !== cy.samples[y * w + x] || got[o + 1] !== cb.samples[c] || got[o + 2] !== cy.samples[y * w + x + 1] || got[o + 3] !== cr.samples[c]) wrong++;
      }
      ok(wrong === 0, `${MODEL} camapp 3: bank 0x22's full-size picture is the independent decoder's samples as 3074 pairs (${wrong} pairs differ)`);
      const view = rows(WIZARD_VIEW, VIEW_PITCH, ...VIEW), want = expectedView(pic, ...VIEW, TAPS).out;
      let off = 0;
      for (let i = 0; i < view.length; i++) if (view[i] !== want[i]) off++;
      ok(off === 0, `${MODEL} camapp 3: the wizard's view bank is the test's own computation from those samples (${off} of ${view.length} bytes differ)`);
      if (fp?.format === 3079) {
        // the format 3079: the luma a byte a pixel, then each even row's Cb Cr pairs in the chroma plane
        const [fw2, fh] = FACE.size, pairs = expectedView(pic, fw2, fh, FACE.taps).out, plane = (a, n) => { const o = new Uint8Array(fw2 * n); for (let y = 0; y < n; y++) bus.read(a + y * FACE.pitch, o, y * fw2, fw2); return o; };
        const y = plane(FACE.dst, fh), c = plane(FACE.dst2, (fh + 1) >> 1);
        let ly = 0, lc = 0;
        for (let j = 0; j < fh; j++) for (let x = 0; x < fw2; x++) if (y[j * fw2 + x] !== pairs[2 * (j * fw2 + x)]) ly++;
        for (let j = 0; j < fh; j += 2) for (let x = 0; x < fw2; x += 2) {
          const o = 2 * (j * fw2 + x), q = (j >> 1) * fw2 + x;
          if (c[q] !== pairs[o + 1] || c[q + 1] !== pairs[o + 3]) lc++;
        }
        ok(ly === 0 && lc === 0, `${MODEL} camapp 3: the face detection's planes are the test's own computation (${ly} luma bytes, ${lc} chroma pairs differ)`);
      }
    } else ok(false, `${MODEL} camapp 3: no runs to read (${JSON.stringify(full)}, ${JSON.stringify(mem)})`);
    const img1 = s.last_planes?.planes?.IMG1 ?? {};
    ok(img1.result === 'drawn' && img1.base === WIZARD_VIEW && img1.stride === VIEW_PITCH && img1.w === VIEW[0] && img1.h === VIEW[1],
      `${MODEL} camapp 3: IMG1 shows the wizard's view bank: ${JSON.stringify(img1)}`);
    press('play');
    ok(lab.state() === shooting, `${MODEL} camapp 3: PLAY from OK's wizard to 0x${lab.state().toString(16)} ${name()}, the shooting screen's 0x${shooting.toString(16)}`);
    press('play');
    const last = pipe.last();
    ok(name() === SINGLE && pipe.runs === runs + want + 1 && !last?.full && !last?.memory,
      `${MODEL} camapp 3: PLAY again ${name()}, ${pipe.runs - runs - want} runs after the wizard's (one view decode expected): ${JSON.stringify(last)}`);
  } catch (e) { bad.push(`${MODEL} camapp 3: ${e.message.split('\n').find((l) => /om1\.imgpipe|Error/.test(l)) ?? e.message.slice(0, 300)} (${name()})`); }
  return { checks, bad };
}

// (firmware-free) the picture's side of S-PLAYSEQ's getHistogram (src/lab/playhist.mjs)
export async function playHistUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, J = JSON.stringify;
  const { fit, frame_picture, picture_series, histogram_request, PlayHist } = await import('../src/lab/playhist.mjs');
  const { jpegFrame, PlayPictures } = await import('../src/lab/playpic.mjs'), own = await import('../src/lab/jpeg.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { encodeJpeg, picture } = await import('./test_imgpipe.mjs');
  ok(J([fit(1600, 1200, [474, 338]), fit(1620, 1080, [474, 338]), fit(1080, 1620, [344, 258]), fit(9000, 10, [344, 258])]) === '[[450,338],[474,316],[172,258],[344,1]]',
    `the sizes in the box: 450 x 338 and 474 x 316 are E143's own (X): ${J([fit(1600, 1200, [474, 338]), fit(1620, 1080, [474, 338]), fit(1080, 1620, [344, 258])])}`);
  // the still information's exposure time where the picture's file has none: a time with no 1/n near it in tenths of a second
  const { exposureTime } = await import('../src/lab/camapp.mjs'), times = [0.794, 0.63, 0.5, 0.397, 1 / 3, 0.25, 1 / 128, 1, 2.52].map(exposureTime);
  ok(J(times) === '[[8,10],[6,10],[1,2],[4,10],[1,3],[1,4],[1,128],[10,10],[25,10]]', `the exposure times as fractions: ${J(times)}`);
  // three samplings, against this file's count
  const ask = { box: [344, 258], bins: 32, luminance: false };
  for (const s of [[2, 1], [2, 2], [1, 1]]) {
    const file = encodeJpeg(480, 320, picture(480, 320), s, 4), got = picture_series(frame_picture(jpegFrame(own.decodeJpeg(file))), ask);
    ok(J(got) === J(countedSeries(decodeJpeg(file), ask.box)) && new Set(got.map(J)).size === 4, `sampling ${s}: ${J(got)}`);
  }
  // turned as the file's Orientation asks; a value the play module shows no picture for
  const { cameraPhoto } = await import('../web/photo.mjs'), photo = cameraPhoto((await import('./test_playphoto.mjs')).encodeJpeg(480, 320, picture(480, 320), [2, 1], 4)).bytes;
  const shownBy = (code) => Object.assign(new PlayPictures({}), { read: () => withOrientation(photo, code) }).shown({ path: 'P' }, false, 1);
  const byCode = [1, 3, 6, 8].map((code) => { const { frame } = shownBy(code); return [code, frame, picture_series(frame_picture(frame), ask)]; });
  ok(byCode.every(([code, p, got]) => J(got) === J(countedSeries(turnedJpeg(decodeJpeg(photo), code), ask.box)) && J(p.slice(0, 2)) === (code < 6 ? '[480,320]' : '[320,480]')) && new Set(byCode.map((x) => J(x[2][0]))).size > 1,
    `Orientation 1, 3, 6 and 8: ${J(byCode.map(([code, p, got]) => [code, p[0], p[1], got[0].slice(0, 12)]))}`);
  ok([0, 2, 5, 9].every((code) => { const p = shownBy(code); return !p.frame && /Orientation/.test(p.why); }), 'Orientation 0, 2, 5 and 9: no picture');
  // a picture of 20 million pixels keeps its scale (the factor of its own area would be 0)
  const flat = (w, h, word) => ({ w, h, at: () => word });
  ok(picture_series(flat(5184, 3888, 0x8080FF), ask).every((b) => b[31] === 32), 'a full-size white picture: the last bin at the clip');
  const y = [64, 128].map((bins) => picture_series(flat(300, 200, 0x808000), { box: [344, 258], bins, luminance: true }));
  ok(J(y.map((x) => [x.length, x[0].length, x[0][0]])) === '[[1,64,64],[1,128,128]]', `the luminance alone in 64 and 128 bins: ${J(y.map((x) => [x.length, x[0].length, x[0][0]]))}`);
  // the request's form
  const request = (id, w, h, bins, lum) => {
    const at = new Map([[0x1000 + 188, 0x2000], [0x2000, id], [0x2000 + 36, lum]]), b = new Uint8Array(18);
    [[4, w], [6, h], [16, bins]].forEach(([o, v]) => { b[o] = v & 0xFF; b[o + 1] = v >> 8; });
    try { return J(histogram_request({ u32: (a) => at.get(a) ?? 0, read: () => b }, 0x1000, 7)); } catch (e) { return e.message; }
  };
  ok(request(7, 474, 338, 32, 0) === '{"box":[474,338],"bins":32,"luminance":false}' && request(7, 474, 338, 128, 1) === '{"box":[474,338],"bins":128,"luminance":true}', `the request: ${request(7, 474, 338, 32, 0)}`);
  ok(/has the id 5, not 7/.test(request(5, 474, 338, 32, 0)) && [request(7, 0, 338, 32, 0), request(7, 474, 338, 33, 0), request(7, 474, 338, 32, 1), request(7, 474, 338, 64, 0)].every((m) => /not a form read/.test(m)),
    `another request's id, no box, 33 bins and the wrong pairs are refused: ${request(7, 474, 338, 33, 0)}`);
  // no image, a capture without a file, the mutant
  const black = [1600, 1200, Array.from({ length: 1200 }, () => Uint8Array.from({ length: 3200 }, (_, i) => (i & 1) << 7))];
  const h = (mutant) => new PlayHist({ opts: { mutant }, storage: null, picture_frame: () => black }), one = h().series({ number: 1, release: 1 }, false, ask);
  ok(h().series(null, false, ask) === null && one.every((b) => b[0] === 32 && b.every((v, i) => !i || !v)) && h('hist-unfilled').series({ number: 1, release: 1 }, false, ask) === null
    && h().series({ number: 1 }, false, ask) === null, `no image and a picture whose file is not read: no series; a capture without a view: the black picture's: ${J(one)}`);
  return { checks, bad };
}

// The four panels of the detail view on the 720 x 480 screen (X, the bodies tried): the left column of each, its bottom
// row, four columns a bin; a bin's column stands floor(HEIGHT * bin / 32) + 1 rows high, at most HEIGHT, none below a row (D, E122
// 0x50cf0f2b..0x50cf0f59, 0x50cf105a)
const HIST_PANELS = { bodies: new Set(['E118', 'E120', 'E122', 'E125', 'E139', 'E144']), at: [[47, 367], [185, 367], [47, 431], [185, 431]], height: 58 };
export async function playHistSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A, MODEL, fact } = await import('../src/fw/model.mjs');
  const { STILL_E143 } = await import('../src/fw/facts.mjs'), still = fact('play.still', STILL_E143);
  const { formatCard } = await import('../host/card.mjs');
  const { cameraPhoto } = await import('../web/photo.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const fileShown = (b) => turnedJpeg(decodeJpeg(b), readExif(b)?.ifd0.get(0x112) ?? 1);
  const { picture } = await import('./test_imgpipe.mjs'), { encodeJpeg } = await import('./test_playphoto.mjs');
  // (the folder's name as the body makes it: src/fw/facts.mjs, the picture's first name)
  const dir = `DCIM/100${['E143', 'E146', 'E147', 'E144', 'E145', 'E148'].includes(MODEL) ? 'OMSYS' : 'OLYMP'}`;
  const DETAIL = 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL', seen = new Map();
  for (const mutant of [undefined, 'hist-unfilled']) {
    const who = `${MODEL}${mutant ? `, the mutant ${mutant}` : ''}`, { card } = await formatCard();
    const photo = encodeJpeg(960, 640, picture(960, 640), [2, 1], 4);
    cardPut(card, [{ path: `${dir}/P1010001.JPG`, bytes: withOrientation(cameraPhoto(photo, { date: '2026:12:23 10:20:30' }).bytes, 6) }]);
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '1', x_mutant: mutant },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    pl.open_session();
    const s = pl.session, lab = s.lab, cam = s.camapp, name = () => lab.state_names.get(lab.state());
    // the exposure time of the GUI's record as the converter leaves it
    let time = null;
    lab.observe(still.convert, (l, r) => {
      const rec = r.a1 >>> 0, ret = r.mdr >>> 0;
      lab.hook_rt(ret, (h, rr) => { lab.hooks.delete(ret); time = [0, 4].map((o) => lab.sim.u32(rec + GUI.exp + o) >>> 0); lab.passthrough(rr); }, 'test still converter return');
    }, 'test still converter');
    // (through the Player, which keeps the scene of a release for the picture)
    const press = (id) => { for (const [action, ms] of [['down', 150], ['up', 1200]]) { pl.run_input({ type: 'key', id, action }); s.idle_slice(lab.lab_time() + ms * 1e6); } };
    const scene = (change) => { pl.run_input({ type: 'scene', change }); s.idle_slice(lab.lab_time() + 500e6); };
    try {
      s.idle_slice(lab.lab_time() + 1500e6);
      for (const k of [...(START_KEYS[MODEL] ?? []), 's1', 's2']) press(k);
      for (const ev of [8, 10]) { scene({ preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 125, ev }); press('s1'); press('s2'); }
      press('play'); press('info');
      const vol = openVolume((lba, n) => s.storage.card.read(lba, n)), n = cam.card_images();
      ok(n === 4 && name() === DETAIL, `${who}: ${n} pictures on the card, ${name()}`);
      for (let k = 0; k < 4; k++) {
        if (k) press('left');
        const img = cam.shown(), path = `${dir}/P101${String(img?.number).padStart(4, '0')}.JPG`;
        const got = histogramResponse(lab, A), want = mutant ? got.series.map((b) => b.map(() => 0)) : countedSeries(fileShown(vol.data(vol.find(path))), histBox(MODEL));
        ok(name() === DETAIL && got.flags.every((x) => x === (mutant ? 0 : 1)) && JSON.stringify(got.series) === JSON.stringify(want),
          `${who}: ${path}, ${name()}: flags ${got.flags}, series ${JSON.stringify(got.series)}, counted ${JSON.stringify(want)}`);
        if (!mutant) seen.set(JSON.stringify(got.series), path);
        // (the pictures of the scene are the third and the fourth; the newest is shown first)
        const taken = readExif(vol.data(vol.find(path))).exif.get(EXIF.exp);
        if (k < 2) ok(taken?.[0] > 0 && time?.join() === taken.join(), `${who}: ${path}: the record's exposure time ${time?.join('/')}, the file's ${taken?.join('/')}`);
        if (!HIST_PANELS.bodies.has(MODEL)) continue;
        const [W, , px] = s.frame('boundary');
        const off = HIST_PANELS.at.flatMap(([x0, y0], p) => want[p].flatMap((v, i) => {
          const x = x0 + 4 * i + 2, back = px[(y0 - HIST_PANELS.height) * W + x0], rows = Math.floor(HIST_PANELS.height * v / 32);
          let r = 0;
          while (r <= HIST_PANELS.height && px[(y0 - r) * W + x] !== back) r++;
          return r === (rows ? Math.min(HIST_PANELS.height, rows + 1) : 0) ? [] : [[p, i, v, r]];
        }));
        ok(!off.length, `${who}: ${path}: ${off.length} columns of the panels are not their bins' heights [panel, bin, its value, rows]: ${JSON.stringify(off.slice(0, 8))}`);
      }
    } catch (e) { ok(false, `${who}: ${e.stack.slice(0, 500)}`); }
    try { pl.close_session(); } catch { /* closed */ }
  }
  ok(seen.size === 4, `${MODEL}: four pictures, ${seen.size} histograms of their own`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [what, fn] = process.argv.includes('--hist') ? ['histogram', playHistSession] : process.argv.includes('--units') ? ['histogram, units', playHistUnits] : ['still information', playInfoSession];
  const r = await fn();
  console.log(`INFO's ${what}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
