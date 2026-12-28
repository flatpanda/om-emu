// Turned pictures in playback under control camapp 3 (S-IMGPIPE's output directions, src/dev/imgpipe.mjs A-IMGPIPE-16
// and -17; docs/hle-gaps/4.8.md 4.8.41), on E143, E146 and E147:
//   rotateSession  (firmware) a play session on the body of OM_EMU_MODEL: a picture taken with the camera at roll 52
//                  (Orientation 8), one level. PLAY shows the level one upright. The playback wizard's Rotate: at each
//                  UP the preview is the picture a quarter turn further counterclockwise, then upright again, and the
//                  file's Orientation, by the independent Exif reader (refs/exif.mjs), is 8, 3, 6, 1 and 8: each UP
//                  writes it (the request 383). OK: the view shows it turned; Rotate again, UP, OK: 3, upside down;
//                  the file's size and its picture stay.
//                  LEFT: the tilted shot, turned by its own Orientation; the camera tilted again, it lies upright in
//                  the frame (the firmware's own choice by the camera's attitude). Each frame's luma is compared with
//                  the file's samples (refs/jpeg.mjs) turned by the test's own quarter turns, inside the rectangle the
//                  turned picture takes, and beside it is black. Control: the other three directions' error, at the
//                  same rectangle, is above twice the right one's and above 8
//   OM_EMU_MODEL=E147 node emu/test/test_playrotate.mjs
export const ROTATE_BODIES = ['E146', 'E147'];
const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', ORIENTATION = 0x112;
// the frame's rows compared: under the wizard's title and above its bar and the view's information lines
const [TOP, BOTTOM] = [64, 500], W = 900, H = 600;
// the wizard's < and > at the frame's sides (two pictures): the columns left out of the look beside the picture
const ARROWS = 50;
// the turns, in quarters clockwise, and the output's direction word for each
const DIRECTION = { 0: undefined, 1: 1, 2: 3, 3: 2 };
// and the Exif Orientation that asks for each (CP-3451: 6 the row 0 at the right, 3 at the bottom, 8 at the left)
const TAG = { 0: 1, 1: 6, 2: 3, 3: 8 };

export async function rotateSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs'), { decodeJpeg } = await import('../refs/jpeg.mjs'), { readExif } = await import('../refs/exif.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '3' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, m = lab.sim.m, pipe = m.devices.imgpipe;
  const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); idle(1200e6); };
  const keys = (...ks) => { for (const k of ks) press(k); };
  const name = () => lab.state_names.get(lab.state());
  const file = (n) => { const v = openVolume((l, c) => s.storage.card.read(l, c)), e = v.list(v.find('DCIM/100OMSYS')).find((x) => x.name.endsWith(`${String(n).padStart(4, '0')}.JPG`)); return e ? v.data(e) : null; };
  const said = [], stderr = m.stderr;
  m.stderr = (x) => { said.push(String(x)); return stderr.call(m, x); };
  // H-TESTFRAME: the shots' picture is the test's own (as test_erase.mjs's): no turn of it is like another
  const frame = [1620, 1080, Array.from({ length: 1080 }, (_, y) => { const r = new Uint8Array(3240); for (let x = 0; x < 1620; x++) { r[2 * x] = 40 + 8 * Math.floor(y / 72) + 12 * ((Math.floor(x / 72) * 3 + Math.floor(y / 72)) % 5); r[2 * x + 1] = x & 1 ? 100 + 2 * Math.floor(y / 72) : 160 - 2 * Math.floor(x / 72); } return r; })];
  s.picture_frame = () => frame;
  const luma = (bytes) => { const c = decodeJpeg(bytes), y = c.components[0]; return { w: c.width, h: c.height, at: (x, j) => y.samples[j * y.width + x] }; };
  const quarter = (p) => ({ w: p.h, h: p.w, at: (x, y) => p.at(y, p.h - 1 - x) });                       // clockwise
  const turned = (p, n) => { let q = p; for (let k = 0; k < n; k++) q = quarter(q); return q; };
  // the shown frame against the picture turned n quarters clockwise
  const shows = (n, pic, what) => {
    const e = lab.compose('tft', false, false), last = pipe.last();
    if (!e.words) { ok(false, `${MODEL}: ${what}: no frame (${e.status})`); return; }
    const tall = n & 1, bw = tall ? 400 : 900, x0 = (W - bw) / 2;
    const err = (k) => { const q = turned(pic, k); let sum = 0, c = 0; for (let y = TOP; y < BOTTOM; y += 5) for (let x = 4; x < bw - 4; x += 5) { sum += Math.abs((e.words[y * W + x0 + x] & 0xff) - q.at(Math.floor(((x + 0.5) * q.w) / bw), Math.floor(((y + 0.5) * q.h) / H))); c++; } return sum / c; };
    const errs = [0, 1, 2, 3].map(err), others = Math.min(...errs.filter((_, k) => k !== n));
    let beside = 0;
    for (let y = TOP; y < BOTTOM; y += 5) for (let x = ARROWS; x < x0 - 1; x += 5) beside = Math.max(beside, e.words[y * W + x] & 0xff, e.words[y * W + W - 1 - x] & 0xff);
    ok(errs[n] < 4 && others > 8 && others > 2 * errs[n] && beside <= 16 && last?.turn === DIRECTION[n] && last.dst_width === bw && last.dst_height === H,
      `${MODEL}: ${what}: ${n} quarters clockwise, mean luma error ${errs[n].toFixed(2)} (the four turns ${errs.map((v) => v.toFixed(1)).join(', ')}), at most ${beside} beside it; the last run's turn ${last?.turn}, ${last?.dst_width} x ${last?.dst_height}`);
  };
  const orientation = (n) => { const f = file(n); return f ? readExif(f)?.ifd0.get(ORIENTATION) : null; };
  try {
    idle(1500e6);
    s.tilt_input(52, 0); keys('s1', 's2');
    s.tilt_input(0, 0); keys('s1', 's2');
    const f1 = file(1), f2 = file(2);
    ok(!!f1 && !!f2 && orientation(1) === 8 && orientation(2) === 1, `${MODEL}: two pictures, Orientation ${orientation(1)} (roll 52) and ${orientation(2)} (level)`);
    const pic = luma(f2);
    press('play');
    ok(name() === SINGLE, `${MODEL}: PLAY ${name()}`);
    shows(0, pic, 'the level picture');
    ok(!pipe.turned_runs && !pl.stand_ins_in_use().includes('A-IMGPIPE-16'), `${MODEL}: no turned run so far (${pipe.turned_runs})`);
    // the turned picture's view is a decode and a copy by the memory program without the map, no full-size decode
    press('left');
    const viewed = pl.stand_ins_in_use();
    ok(pipe.turned_runs > 0 && pipe.copy_runs > 0 && pipe.full_runs === 0 && viewed.includes('A-IMGPIPE-6') && !viewed.includes('A-IMGPIPE-5'), `${MODEL}: LEFT, the picture taken at roll 52: ${pipe.copy_runs} copies, ${pipe.full_runs} full-size decodes, listed ${viewed.filter((x) => /^A-IMGPIPE-[56]$/.test(x))}`);
    press('right');
    shows(0, pic, 'RIGHT, the level picture again');
    const rotate = () => keys('ok', 'up', 'up', 'up', 'ok');
    rotate();
    ok(name() === WIZARD, `${MODEL}: OK, UP three times, OK: ${name()} (Rotate)`);
    for (const [k, n] of [[1, 3], [2, 2], [3, 1], [4, 0], [5, 3]]) {
      press('up'); shows(n, pic, `Rotate, UP ${k}`);
      ok(orientation(2) === TAG[n] && orientation(1) === 8, `${MODEL}: Rotate, UP ${k}: the file's Orientation ${orientation(2)} (${TAG[n]} expected), the other's ${orientation(1)}`);
    }
    press('ok');
    ok(name() === SINGLE && !said.some((x) => /UNKNOWN/.test(x)), `${MODEL}: Rotate's OK: ${name()}; ${said.filter((x) => /UNKNOWN/.test(x)).join(' ').slice(0, 200) || 'no bus error'}`);
    shows(3, pic, 'the view after OK');
    const a = file(2);
    ok(orientation(2) === 8 && a.length === f2.length && pipe.last().full === true, `${MODEL}: the file's Orientation ${orientation(2)} (8 expected), ${a.length} bytes (${f2.length} before); the view's turn is the program without the map`);
    rotate(); press('up'); press('ok');
    shows(2, pic, 'the view after a second Rotate');
    const b = file(2), c = luma(b);
    let differ = 0;
    for (let y = 0; y < pic.h; y += 7) for (let x = 0; x < pic.w; x += 7) if (pic.at(x, y) !== c.at(x, y)) differ++;
    ok(orientation(2) === 3 && orientation(1) === 8 && differ === 0, `${MODEL}: then ${orientation(2)} (3 expected), the other file's ${orientation(1)}; the picture's own samples ${differ ? 'changed' : 'kept'}`);
    const used = pl.stand_ins_in_use();
    ok(['A-IMGPIPE-6', 'A-IMGPIPE-16', 'A-IMGPIPE-17'].every((x) => used.includes(x)), `${MODEL}: the turns' assumptions are listed as in use`);
    press('left');
    shows(3, luma(f1), 'LEFT, the shot taken at roll 52');
    s.tilt_input(52, 0); idle(1000e6);
    shows(0, luma(f1), 'the same with the camera at roll 52');
  } catch (e) { bad.push(`${MODEL}: ${String(e?.message ?? e).slice(0, 300)} (${name()})`); }
  finally { m.stderr = stderr; }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await rotateSession();
  console.log(`turned pictures in playback: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
