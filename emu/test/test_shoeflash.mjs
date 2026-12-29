// A flash on the hot shoe (src/lab/shoeflash.mjs S-SHOEFLASH, src/lab/shoe.mjs) and the strobe's charge task on the
// E143 family (src/lab/play.mjs H-STBCHARGE); docs/hle-gaps/4.7.md 4.7.66.
//   shoeFlashUnits      (no firmware; bin/test-pure.mjs too) the flash's replies to the firmware's requests, their
//                       lengths and sums, each field of the description in its bit; the refusals (an unknown command, a
//                       wrong sum, another length, a charge for a flash that charges itself); the description's own
//                       checks; the tokens flash:on, flash:off and flash:KEY=VALUE
//   chargeSession       (firmware; the body of OM_EMU_MODEL: E143 by default, E146, E147) the empty shoe: the charge
//                       request (the function behind the charge module's init; E143 0x501af586) with 257 and with 256
//                       returns, so STB_CHARGE answered each. The control no-stbcharge, the lab before 4.7.66: the
//                       same call with 257 does not come back: every task blocked
//   shoeFlashSession    a manual flash: a picture before it (Exif Flash 0x9209 says not fired: 8, the mode of
//                       the default settings alone; the maker note's FlashType 0x1000 0 and FlashMode 0x400 bit 0
//                       clear), then the flash on the shoe: the strobe unit's state word
//                       1 -> 2, MODE_STB_ONOFF (1701 on E143) 1, the identification once and the status and mode set
//                       every 253 ms; two pictures, the second at another aperture and ISO: each one main light
//                       command, Exif Flash 9 (fired, the same mode), the maker note's FlashType, FlashModel and
//                       FlashFirmwareVersion the flash's, and the mode set before each picture says the file's Sv and
//                       Av, which differ; the flash taken off: state 2 through three failed polls, then 1,
//                       MODE_STB_ONOFF 0. The control: a flash whose status has a wrong sum is not found
//   shoeChargeSession   a TTL flash the camera charges: STB_CHARGE switches it on (55 08 01) through STB_EXTERNAL, the
//                       next status is charged, MENU opens and closes (the live view's restart pauses the charge and
//                       switches it on again), a TTL picture has its pre-flashes, its main light and no error of the
//                       metering's; the same flash with the mutant no-stbcharge is found, but MENU no longer
//                       answers. The control: a flash that has no answer to the mode set stops the session, by name
//   flashLightUnits     (no firmware; bin/test-pure.mjs too) A-FLASHLIGHT (src/lab/scene.mjs; docs/hle-gaps/4.7.md
//                       4.7.68) against this file's own arithmetic, on scenes of its own: a card near and a card far,
//                       by the guide value, the distance, the aperture and the ISO; a moving layer without the smear;
//                       the meter's cells; the light commands' bytes. Without a flash the frame's bytes are as before
//   flashSceneSession   (firmware) the flash lights the scene: a grey card near on a far grey wall, in the dark: M at
//             1/1
//                       and at 1/16 (MODE_STB_QUANTITY) light the card by the inverse square law, more and less, the
//                       wall not; a wall alone at 1.5, 3 and 6 m with a TTL flash comes out mid-grey each time, by the
//                       firmware's own metering of the lab's frames (S-STBCAM); the bright scene's shutter, faster than
//                       the sync without a flash, is 1/250 with one. The control no-stbcam, the frames as before
//                       4.7.68: the wait runs out (0x23000112) and the main flash is at full power
//   followSession       (firmware; 4.7.74) the flash that follows the camera, against the strobe module's own words for
//                       each picture (its request, the sequence's type, the shot record): manual stays while the camera
//                       allows it; a setting that leaves manual out makes it ttl, Focus Stacking makes ttl manual, and
//                       back; super FP and multi where they are left out; multi and a manual flash without light
//                       commands, only triggered; a warning (one event, no flash in the picture), closed, and a flash the camera charges
//   syncSession         (firmware; 4.7.74) no model of its own: slow sync off holds P's time in the dark at 1/64, on
//             lets it
//                       go; the second curtain's setting in the mode set, the request and the file, by the flash's
//                       mode; a series meters every frame; the sync limit by the flash's code
//   flashFormsSession   (firmware; 4.7.74) the new and the relative form: the commands asked, the metering's frames,
//             mid-grey
//                       at 1.5, 3 and 6 m, 1/16 in manual as bright as with the old form. The controls: a relative
//                       flash that says manual in its status, one that cannot go from its pre-flash, a new one without
//                       0x8d
//   node emu/test/test_shoeflash.mjs [units|charge|flash|camera|light|follow|sync|forms]     (all; OM_EMU_MODEL=E143 |
//             E146 | E147)
import { fileURLToPath } from 'node:url';
import { ShoeFlash, flashSource, FLASH_MODES, lightOf } from '../src/lab/shoeflash.mjs';
import { PATTERNS, defaultScene, renderFrame, sceneLight, touchScene } from '../src/lab/scene.mjs';
import { parseToken, TokenError } from '../host/session.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { partNamed } from './testrun.mjs';

export const SHOEFLASH_BODIES = ['E143', 'E146', 'E147'];
const CHARGE_ON = 257, CHARGE_OFF = 256, MODE_STROBE = 16, PREFLASH_LOG = 0x23000112, STB_QUANTITY = 104;
// MODE_STB_ONOFF and MODE_STB_ONOFF_MODE by the firmware's setting names (block 2)
const STB_IDS = { E143: [1701, 1766], E146: [1701, 1766], E147: [1729, 1794] };
// another aperture at the mode dial's A, then another ISO: by the ISO key, on E147, which has none, in OK's panel
const APERTURE = { E143: ['sub', -3], E146: ['sub', -3], E147: ['main', 3] };
const ISO_WAY = { E143: [['iso'], 'iso'], E146: [['iso'], 'iso'], E147: [['ok', 'up', 'up', 'left'], 's1'] };
const J = JSON.stringify, hex = (a) => Buffer.from(a).toString('hex');
const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };

export function shoeFlashUnits() {
  const t = tester(), { ok } = t;
  const ask = (f, tx, n) => { const r = f.answer(Buffer.from(tx, 'hex'), n); return r === null ? null : hex(r); };
  const is = (f, tx, n, want) => { let r; try { r = ask(f, tx, n); } catch (e) { r = e.message; } ok(r === want, `${J(f.flash)}: ${tx} (${n}): ${r}, want ${want}`); };
  const no = (f, tx, n, want) => { let r; try { r = J(ask(f, tx, n)); } catch (e) { r = e instanceof RangeError ? e.message : `${e.name} ${e.message}`; } ok(want.test(r), `${J(f.flash)}: ${tx} (${n}): ${r}, want ${want}`); };
  const ttl = new ShoeFlash({}), man = new ShoeFlash({ mode: 'manual', code: 7 }), cam = new ShoeFlash({ charge: 'camera' }), low = new ShoeFlash({ ready: false });
  is(ttl, '00', 0, null);
  is(ttl, '5582', 9, '905018003c1800ffcd');
  is(man, '5582', 9, '905018033c1800ffd0');
  is(low, '5582', 9, '105018003c1800ff4d');
  is(ttl, '5586', 7, '14680000001c1e');
  is(man, '5586', 7, '07680000001c11');
  is(cam, '5586', 7, '14684000001c5e');
  is(ttl, '5588', 13, '0a0505050505050505000000ba');
  is(ttl, '55d655aa', 9, '0000000000000000d5');
  is(ttl, '55d755aa', 5, '10000000e6');
  is(ttl, '55d855aa', 5, '00000001d8');
  is(ttl, '558720a836df34203d207450d9', 1, '5a');
  ok(ttl.mode_set === '558720a836df34203d207450d9', `the mode set kept: ${ttl.mode_set}`);
  is(ttl, '55035053', 1, '5a');
  is(ttl, '5502282a', 1, '5a');
  ok(ttl.light === '5502282a', `the last light command kept: ${ttl.light}`);
  is(ttl, '557f', 1, '7f');
  is(ttl, '557f', 0, null);
  // the mode set: byte 5 which of ttl, auto and manual are allowed, byte 8 one mode or all that are allowed
  // (0x501b9a05, 0x501b9c43). Its own mode where it is allowed; else the one of byte 8, where it has it; and back
  const set = (allowed, asked) => { const b = [0x87, 0x20, 0xa8, 0x36, allowed << 4 | 0xf, 0x34, 0x20, asked, 0x20, 0x74, 0x50]; return `55${hex([...b, b.reduce((p, q) => p + q, 0) & 0xff])}`; };
  const follow = (d, list) => { const f = new ShoeFlash(d); return J(list.map(([a, m]) => { ask(f, set(a, m), 1); return [f.mode, parseInt(ask(f, '5582', 9).slice(6, 8), 16)]; })); };
  ok(follow({ mode: 'manual' }, [[13, 61], [13, 1], [1, 1], [1, 17], [13, 1]]) === J([[8, 3], [8, 3], [1, 0], [1, 0], [8, 3]]), 'a manual flash: ttl only where manual is not allowed');
  ok(follow({ mode: 'ttl' }, [[8, 8], [13, 61]]) === J([[8, 3], [1, 0]]) && follow({ mode: 'fp-manual' }, [[13, 1], [1, 1]]) === J([[32, 5], [1, 0]]) && follow({ mode: 'multi' }, [[13, 1], [8, 8]]) === J([[128, 7], [8, 3]]), 'ttl, fp-manual and multi');
  // multi goes by ttl and manual: the camera takes auto out for a flash without it, and in a state of its own
  for (const caps of [['ttl', 'manual', 'multi'], ['auto', 'multi'], null]) ok(follow({ mode: 'multi', caps }, [[9, 0x89], [9, 1], [0, 128]]) === J([[128, 7], [128, 7], [128, 7]]), `multi with ${caps}: stays without auto in the mask`);
  ok(follow({ mode: 'multi', caps: ['ttl', 'manual', 'multi'] }, [[8, 8], [9, 1]]) === J([[8, 3], [128, 7]]), 'multi without auto: manual where only that is allowed, and back');
  // byte 5 without ttl: byte 8 is all that is allowed, and super FP is not in it; before a picture the present mode
  ok(follow({ mode: 'fp-manual' }, [[8, 8], [8, 8], [13, 61], [0, 32]]) === J([[8, 3], [8, 3], [32, 5], [32, 5]]), 'fp-manual where only manual is allowed');
  // the row 13: 0x87 says ttl as before, then ttl alone before a picture, then all that is allowed
  for (const mode of ['multi', 'fp-manual']) ok(follow({ mode }, [[13, 1], [1, 1], [13, 13], [13, 13], [13, 189]]) === J([mode === 'multi' ? [128, 7] : [32, 5], [1, 0], [1, 0], [1, 0], mode === 'multi' ? [128, 7] : [32, 5]]), `${mode} left out, and allowed again`);
  // several modes in byte 8 and not its own: ttl, or manual
  ok(follow({ mode: 'manual' }, [[1, 17]]) === J([[1, 0]]) && follow({ mode: 'auto' }, [[9, 57]]) === J([[1, 0]]) && follow({ mode: 'auto', caps: ['auto', 'manual'] }, [[9, 9]]) === J([[8, 3]]), 'a set of modes in byte 8, its own not among them');
  ok(follow({ mode: 'manual', caps: ['manual'] }, [[1, 1]]) === J([[8, 3]]), 'a mode it does not have');
  // what the description sets: its modes, light commands in the manual modes, a warning, closed
  is(new ShoeFlash({ mode: 'multi' }), '5586', 7, '14680000003c3e');
  is(new ShoeFlash({ mode: 'multi' }), '5582', 9, '905018073c1800ffd4');
  is(new ShoeFlash({ caps: ['ttl', 'fp-ttl'] }), '5586', 7, '142800000004c6');
  is(new ShoeFlash({ manual_light: false }), '5586', 7, '14600000001c16');
  is(new ShoeFlash({ warning: true }), '5582', 9, '915018003c1800ffce');
  is(new ShoeFlash({ closed: true }), '5582', 9, '905018003c9800ff4d');
  // the other two forms: the new one's status with its generation, the bit for its light commands and four bytes more,
  // its mode set; the relative one's kind and limits, and its mode the camera's alone
  is(new ShoeFlash({ form: 'new' }), '558d', 13, '945018803c1800ff000000005c');
  is(new ShoeFlash({ form: 'new', mode: 'fp-ttl' }), '5582', 9, '945018843c1800ff55');
  is(new ShoeFlash({ form: 'new' }), '550b20a836df34203d207450100000006d', 1, '5a');
  is(new ShoeFlash({ form: 'new' }), '5586', 7, '14280000000cce');
  is(new ShoeFlash({ form: 'relative' }), '5586', 7, '14080000000daf');
  is(new ShoeFlash({ form: 'relative' }), '558a', 7, '3828102800385a');
  ok(follow({ form: 'relative' }, [[13, 8], [13, 1]]) === J([[8, 0], [1, 0]]) && follow({ form: 'new', mode: 'manual' }, [[13, 1]]) === J([[8, 0x83]]), 'the camera\'s mode with relative values, its switch\'s with the new form');
  // the new form's own mode set has all that is allowed in byte 8: the row 17 has no manual, the row 13 no super FP
  const long = (allowed, asked) => { const b = [0x0b, 0x20, 0xa8, 0x36, allowed << 4 | 0xf, 0x34, 0x20, asked, 0x20, 0x74, 0x50, 0x10, 0, 0, 0]; return `55${hex([...b, b.reduce((p, q) => p + q, 0) & 0xff])}`; };
  const modes = (d, list) => { const f = new ShoeFlash({ form: 'new', ...d }); return J(list.map(([a, m]) => { ask(f, long(a, m), 1); return f.mode; })); };
  ok(modes({ mode: 'manual' }, [[9, 25], [1, 17], [9, 25], [0, 8]]) === J([8, 1, 8, 8]), 'the new form, manual left out');
  ok(modes({ mode: 'fp-ttl' }, [[9, 25], [9, 9], [8, 8], [1, 17], [0, 16]]) === J([16, 1, 8, 16, 16]), 'the new form, super FP left out');
  no(new ShoeFlash({ form: 'new' }), '55035053', 1, /a command this flash does not have/);
  no(ttl, '558d', 13, /a command this flash does not have/);
  // the charge the camera switches: ready only once it has been on
  is(cam, '5582', 9, '105018003c1800ff4d');
  is(cam, '55080109', 1, '5a');
  is(cam, '5582', 9, '905018003c1800ffcd');
  is(cam, '5508020a', 1, '5a');
  ok(cam.charging === 'pause' && cam.status().charged, `after a pause: ${J(cam.status())}`);
  // each reply's last byte is the sum rule's, against a count of the bytes themselves
  for (const mode of Object.keys(FLASH_MODES)) for (const [tx, n] of [['5582', 9], ['5586', 7], ['5588', 13]]) {
    const q = Buffer.from(tx, 'hex'), r = new ShoeFlash({ mode }).answer(q, n);
    ok(r.at(-1) === ([...q.subarray(1), ...r.subarray(0, -1)].reduce((a, b) => a + b, 0) & 0xff), `${mode}: ${tx}: the sum of ${hex(r)}`);
  }
  no(ttl, '5583', 9, /5583 .*a command this flash does not have/);
  no(ttl, '5582', 8, /the flash answers 9/);
  no(ttl, '55035054', 1, /its sum is wrong/);
  no(ttl, '55080109', 1, /a flash that charges itself/);
  no(ttl, '55d65500', 9, /0x55 and 0xaa/);
  no(ttl, '5682', 9, /not 0x55 and a command/);
  no(ttl, '00', 1, /the wake has no reply/);
  no(ttl, '5503500053', 1, /5 bytes, not 4/);
  ok(!('83' in ttl.asked) && ttl.asked['82'] === 1, `the commands counted: ${J(ttl.asked)}`);
  for (const [f, want] of [[{ mode: 'x' }, /mode "x"/], [{ charge: 1 }, /charge 1/], [{ ready: 1 }, /ready 1/], [{ warning: 1 }, /warning 1/], [{ caps: ['fp-ttl'] }, /with ttl, auto or manual in it/], [{ caps: 'ttl' }, /caps "ttl"/], [{ form: 'x' }, /form "x"/], [{ form: 'new', mode: 'fp-manual' }, /mode fp-manual with form new: the camera names no light/], [{ form: 'relative', mode: 'manual' }, /the camera sets the mode/], [{ form: 'relative', caps: ['ttl', 'auto'] }, /mode auto with form relative/], [{ caps: ['auto'] }, /mode ttl is not one of its caps auto/], [{ code: 53 }, /code 53: 1\.\.52/], [{ power: 1 }, /power: the fields are/], [undefined, /undefined/], [[], /\[\]/], ['on', /"on"/]]) {
    let r = null; try { flashSource(f); } catch (e) { r = e instanceof RangeError ? e.message : `${e.name} ${e.message}`; }
    ok(r !== null && want.test(r), `flashSource(${J(f)}): ${r}`);
  }
  ok(flashSource(null) === null && J(flashSource({})) === J({ mode: 'ttl', charge: 'flash', ready: true, code: 20, caps: null, manual_light: true, warning: false, closed: false, form: 'old' }), 'the empty shoe and the default');
  for (const [tok, want] of [['flash:on', flashSource({})], ['flash:off', null], ['flash:mode=manual,code=3', flashSource({ mode: 'manual', code: 3 })], ['flash:charge=camera,ready=0', flashSource({ charge: 'camera', ready: false })], ['flash:mode=multi,caps=ttl+manual+multi,manual_light=0,warning=1,closed=1', flashSource({ mode: 'multi', caps: ['ttl', 'manual', 'multi'], manual_light: false, warning: true, closed: true })]]) {
    const st = parseToken(tok); ok(st.kind === 'flash' && J(st.flash) === J(want), `${tok}: ${J(st)}`);
  }
  for (const [tok, want] of [['flash', /flash:on, flash:off/], ['flash:', /flash:on, flash:off/], ['flash:mode=x', /mode "x"/], ['flash:mode=ttl,mode=ttl', /given twice/], ['flash:ready=yes', /not 1 or 0/], ['flash:closed=yes', /closed=yes is not 1 or 0/], ['flash:caps=ttl+x', /caps \["ttl","x"\]/], ['flash:code=x', /not a number/], ['flash:lamp=1', /is not mode=/], ['flash:code=60', /1\.\.52/]]) {
    let r = null; try { parseToken(tok); } catch (e) { r = e instanceof TokenError ? e.message : `${e.name} ${e.message}`; }
    ok(r !== null && want.test(r), `${tok}: ${r}`);
  }
  return { bad: t.bad, checks: t.checks };
}

// CameraSettings' FlashMode (0x400) and Equipment's FlashType, FlashModel and FlashFirmwareVersion (0x1000..0x1002) of
// a JPEG's maker note, with its Exif Flash, FNumber and ISO; the note's offsets count from its own start
function flashTags(jpeg) {
  const x = readExif(jpeg), mn = x?.exif?.get(0x927C);
  if (!mn || String.fromCharCode(...mn.subarray(0, 9)) !== 'OM SYSTEM') return null;
  const u16 = (o) => mn[o] | mn[o + 1] << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0, one = (v) => (Array.isArray(v) ? v[0] : v);
  // (0x404: FlashControlMode's first word; 0x400 bit 4: super FP)
  const entry = (ifd, tag) => { for (let k = 0, n = u16(ifd); k < n; k++) { const e = ifd + 2 + 12 * k; if (u16(e) === tag) return e; } return null; };
  const value = (ifd, tag) => { const i = entry(16, ifd), e = i === null ? null : entry(u32(i + 8), tag); return e === null ? null : u16(e + 2) === 4 ? u32(e + 8) : u16(e + 8); };
  const f = [x.exif.get(0x829D)].flat(2);
  return { flash: one(x.exif.get(0x9209)), type: value(0x2010, 0x1000), model: value(0x2010, 0x1001), firmware: value(0x2010, 0x1002), mode: value(0x2020, 0x400), control: value(0x2020, 0x404),
    fnumber: f[0] / f[1], iso: one(x.exif.get(0x8827)) };
}

// Two cards of mid-grey for A-FLASHLIGHT, this file's own: a wall over the whole frame and a square of 0.4 m before it
PATTERNS.flashwall = (X, Y, o) => { o[0] = o[1] = o[2] = 0.18; o[3] = 1; };
PATTERNS.flashcard = (X, Y, o) => { o.fill(Math.abs(X) < 0.2 && Math.abs(Y) < 0.2 ? 0.18 : 0); o[3] = o[0] ? 1 : 0; };
const WALL = (depth_m) => ({ name: 'background', depth_m, speed: 0, pattern: 'flashwall' });
const CARD = (depth_m, speed = 0) => ({ name: 'foreground', depth_m, speed, pattern: 'flashcard' });
// the display value of mid-grey at an exposure, and the exposure a guide value gives at d metres, both again here
const shown = (k) => 255 * Math.min(1, 0.18 * k) ** (1 / 2.2), flashed = (gv, d, N, iso) => 2 ** (gv / 8) * iso / 100 / (N * d) ** 2;
// the mean luma of a part of a frame's rows Y Cb Y Cr, in fractions of it
function lumaOf(rows, w, [x0, y0, x1, y1]) {
  let sum = 0, n = 0;
  for (let y = Math.floor(y0 * rows.length); y < y1 * rows.length; y++) for (let x = Math.floor(x0 * w); x < x1 * w; x++) { sum += rows[y][2 * x]; n++; }
  return sum / n;
}
const MIDDLE = [0.49, 0.49, 0.51, 0.51], CORNER = [0, 0, 0.15, 0.15];

export function flashLightUnits() {
  const t = tester(), { ok } = t, W = 480, H = 320;
  const scene = (layers, ev, camera, flash) => { const s = defaultScene(); return { ...s, layers, ev, lens: { ...s.lens, focal_mm: 25, focus_m: 2 }, exposure: { ...s.exposure, camera }, ...(flash === undefined ? {} : { flash }) }; };
  const frame = (s) => renderFrame(s, W, H, 0, 7)[2], near = (a, b, tol) => Math.abs(a - b) <= tol;
  const cam = (aperture, iso, shutter_s = 1 / 128) => ({ aperture, iso, shutter_s });
  const ambient = (ev, c) => 2 ** ev * c.shutter_s * c.iso / 100 / c.aperture ** 2;
  for (const [gv, d, c] of [[80, 2, cam(8, 100)], [80, 4, cam(8, 100)], [48, 2, cam(8, 100)], [64, 2, cam(8, 100)], [64, 2, cam(4, 100)], [64, 4, cam(8, 400)]]) {
    const rows = frame(scene([WALL(200), CARD(d)], 5, c, { gv })), k = ambient(5, c);
    const card = lumaOf(rows, W, MIDDLE), wall = lumaOf(rows, W, CORNER), want = [k + flashed(gv, d, c.aperture, c.iso), k + flashed(gv, 200, c.aperture, c.iso)].map(shown);
    ok(near(card, want[0], 2) && near(wall, want[1], 4), `the light of ${gv} at ${d} m, F${c.aperture} ISO ${c.iso}: the card ${card.toFixed(1)}, the wall ${wall.toFixed(1)}, want ${want.map((v) => v.toFixed(1))}`);
  }
  const c = cam(8, 100), two = [WALL(200), CARD(2)], flat = (s) => Buffer.concat(frame(s).map((r) => Buffer.from(r)));
  ok(flat(scene(two, 5, c)).equals(flat(scene(two, 5, c, null))) && !flat(scene(two, 5, c)).equals(flat(scene(two, 5, c, { gv: 80 }))), 'without a flash the frame is as before');
  // the light goes by each layer's own distance where an added subject has them drawn by distance, not as they are listed
  const added = lumaOf(frame(scene([WALL(200), { ...CARD(2), subject: 'dog' }, { ...CARD(20), subject: 'cat' }], 5, c, { gv: 80 })), W, MIDDLE), alone = lumaOf(frame(scene([WALL(200), CARD(2)], 5, c, { gv: 80 })), W, MIDDLE);
  ok(near(added, alone, 1), `the near card listed before a far one: ${added.toFixed(1)}, alone ${alone.toFixed(1)}`);
  // a card crossing at 4 m/s in 1/8 s, 2 m away: half a metre of smear in the ambient light, none in the flash's
  const run = [WALL(200), CARD(2, 4)], slow = cam(8, 100, 1 / 8);
  const wide = (s, v) => { const row = frame(s)[H / 2]; let n = 0; for (let x = 0; x < W; x++) n += row[2 * x] > v; return n; };
  const px = 0.4 / (17.4 / 25 * 2) * W, lit = wide(scene(run, -8, slow, { gv: 64 }), 40);
  ok(near(lit, px, 6), `the moving card in the flash's light is ${lit} pixels wide, not smeared: ${px.toFixed(0)}`);
  // the meter's cells: the wall alone is mid-grey under the scene's EV, 1; the flash adds its own light by its share
  const grid = { cols: 18, rows: 18, field: [0.94, 0.94], spot: [0.1, 0.1] }, cells = sceneLight(scene([WALL(3)], 5, c, { gv: 64 }), 0, 2 / 3, grid);
  const share = 1 + flashed(64, 3, 8, 100) / ambient(5, c);
  ok([...cells.cells, cells.spot].every((v) => near(v / share, 1, 1e-6)) && near(sceneLight(scene([WALL(3)], 5, c), 0, 2 / 3, grid).cells[0], 1, 1e-6), `the meter's cells under the flash: ${cells.cells[0]}, want ${share}`);
  const of = (hexed) => J(lightOf(Buffer.from(hexed, 'hex')));
  const form = (hexed, ...how) => { try { const l = lightOf(Buffer.from(hexed, 'hex'), ...how); return l && [l.pre ? 'pre' : 'main', Math.round(10 * l.gv) / 10, l.fp].join(' '); } catch (e) { return e instanceof RangeError ? e.message : `${e.name}`; } };
  // (new: 8 x (EV + 3); relative: 8 x (the difference in EV + 6) from the pre-flash of bit 7; manual: 3 x log2 of the
  // quantity + 2)
  const said = [['55021719', 'new'], ['550a4852', 'new', true], ['550ac8d2', 'new', true], ['550a4852', 'new'], ['550a0e18', 'new'], ['55027f81', 'relative'], ['5502ff01', 'relative'], ['55094049', 'relative', true], ['5509c0c9', 'relative', true], ['55090e17', 'relative'], ['55035053', 'new']].map((a) => form(...a));
  ok(J(said) === J(['pre 23 false', 'main 71 false', 'main 71 true', 'main 48 false', 'main 48 false', 'pre 40 false', 'pre 24 false', 'main 56 false', 'main 40 false', 'main 48 false', null]), `the other forms' light commands: ${J(said)}`);
  ok(/the camera names no light/.test(form('550a000a', 'new')) && /the form "x"/.test(form('55035053', 'x')), `the value 0: ${form('550a000a', 'new')}`);
  ok(of('5502282a') === J({ pre: true, gv: 40, fp: false }) && of('55033033') === J({ pre: false, gv: 48, fp: false }) && of('5503b9bc') === J({ pre: false, gv: 57, fp: true }) && of('55040004') === 'null' && of('55e02300030306') === 'null' && of('5582') === 'null' && of('00') === 'null', `the light commands' bytes: ${of('5502282a')} ${of('55033033')} ${of('5503b9bc')}`);
  return t;
}

export async function open(mutant = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { fact } = await import('../src/fw/model.mjs');
  const { STROBE_CHARGE_E143 } = await import('../src/fw/facts-const.mjs');
  const { PROP_GET } = await import('../src/lab/display.mjs');
  const rom = loadImage(), card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant ? { x_mutant: mutant } : {}) },
    { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.open_session();
  const s = pl.session, lab = s.lab, shoe = s.camapp.take.shoe, M = process.env.OM_EMU_MODEL ?? 'E143';
  // the charge request: the function right after the charge module's init, which ends `ret [],4` (df 00 04)
  const { init } = fact('strobe_charge', STROBE_CHARGE_E143), from = init - 0x50000000;
  let r = from;
  while (r < from + 0x400 && !(rom[r] === 0xdf && rom[r + 1] === 0 && rom[r + 2] === 4)) r++;
  if (!(r < from + 0x400)) throw new Error(`${M}: no ret [],4 within 1 KiB of the charge module's init 0x${init?.toString(16)}`);
  // the strobe unit's state word (1 no flash, 2 a flash): the one function that answers "is it 2",
  // `movhu (W),d1; mov 1,d0; cmp 2,d1; beq; clr d0; exthu d0; retf [],0` (E143 0x501ba67e, W 0x62a29ad4)
  const tail = Buffer.from('8001a502c803001cde0000', 'hex'), at = [], b = Buffer.from(rom.buffer, rom.byteOffset, rom.length);
  for (let k = b.indexOf(tail); k >= 0; k = b.indexOf(tail, k + 1)) if (b[k - 6] === 0xfc && b[k - 5] === 0xad) at.push(b.readUInt32LE(k - 4));
  const word = at.filter((a) => a >>> 24 === 0x62);
  if (word.length !== 1) throw new Error(`${M}: ${word.length} functions read a word against 2: ${word.map((a) => a.toString(16))}`);
  const run = (inp) => { pl.run_input(inp); if (pl.error) throw pl.error; };
  const last = () => { const f = s.storage.files.at(-1), v = openVolume((lba, k) => card.read(lba, k)), e = v.find(f.path.slice(3).replaceAll('\\', '/')); return v.data(e).subarray(0, e.size); };
  const idle = (ms) => run({ type: 'token', token: `WAIT:${ms}` });
  const key = (id, action) => run({ type: 'key', id, action });
  const press = (id) => { key(id, 'down'); idle(150); key(id, 'up'); idle(600); return s.status().gui; };
  const debug = (q) => { const seq = pl.submit({ type: 'debug', ...q }); pl.tick(); return pl.pop_result(seq).debug; };
  return {
    pl, s, lab, shoe, M, run, idle, press, debug, last, request: 0x50000000 + r + 3,
    state: () => { const x = lab.sim.read(word[0], 2); return x[0] | x[1] << 8; },
    setting: () => debug({ op: 'setting', setting: STB_IDS[M][0] }).setting?.value,
    put: (flash) => run({ type: 'flash', flash }),
    // Exif Flash's mode bits as STB_SEQ makes them (0x501b449a) from its own reads of two settings: 2 with
    // MODE_STB_ONOFF_MODE 0, else 1 with MODE_STROBE 1, 3 with 0, 0 with any other
    mode: () => {
      const p = (n) => lab.call(PROP_GET, { d0: n }, null, null, 2000000).d0 & 0xFFFF, m = p(MODE_STROBE);
      return p(STB_IDS[M][1]) === 0 ? 2 : m === 1 ? 1 : m === 0 ? 3 : 0;
    },
    // one picture: its file's tags and what went over the shoe from S2 on
    shoot: () => {
      const n = s.storage.files.length;
      key('s1', 'down'); idle(700);
      const t0 = lab.lab_time();
      key('s2', 'down'); idle(1500); key('s2', 'up'); key('s1', 'up'); idle(1500);
      const f = s.storage.files.slice(n);
      if (f.length !== 1) throw new Error(`${M}: ${f.length} files after one picture`);
      const v = openVolume((lba, k) => card.read(lba, k)), e = v.find(f[0].path.slice(3).replaceAll('\\', '/'));
      return { ...flashTags(v.data(e).subarray(0, e.size)), sent: shoe.transfers.filter((x) => x.t_ns >= t0), before: shoe.transfers.filter((x) => x.t_ns < t0) };
    },
  };
}
const ofCmd = (list, c) => list.filter((x) => x.tx.startsWith(`55${c}`));

export async function chargeSession() {
  const t = tester(), { ok } = t;
  const ask = async (mutant, cmds) => {
    const x = await open(mutant);
    try {
      ok(x.pl.stand_ins_in_use().includes('H-STBCHARGE') === (mutant === null), `${x.M} ${mutant}: H-STBCHARGE is ${mutant === null ? 'not ' : ''}listed`);
      return { M: x.M, at: x.request, r: cmds.map((c) => { const d = x.debug({ op: 'call', fn: `0x${x.request.toString(16)}`, regs: { d0: c, d1: 0, a0: 0 } }); return d.ok ? 'returned' : `not: ${d.error?.message ?? J(d).slice(0, 300)}`; }) };
    } finally { x.pl.close_session(); }
  };
  const a = await ask(null, [CHARGE_ON, CHARGE_OFF]), c = await ask('no-stbcharge', [CHARGE_ON]);
  ok(J(a.r) === J(['returned', 'returned']), `${a.M}: the charge request 0x${a.at.toString(16)} with 257 and 256: ${J(a.r)}`);
  ok(/all tasks blocked \(lab task \d+ state WAI\)/.test(c.r[0]), `${c.M} no-stbcharge: 257 does not leave every task blocked: ${J(c.r)}`);
  t.note = `the control: ${c.r[0].slice(0, 140)}`;
  return t;
}

export async function shoeFlashSession() {
  const t = tester(), { ok } = t, x = await open(), M = x.M, FLASH = { mode: 'manual', code: 23 };
  try {
    x.run({ type: 'scene', change: { liveview: true } });
    x.idle(1500);
    ok(x.state() === 1 && x.setting() === 0 && !x.pl.stand_ins_in_use().includes('S-SHOEFLASH'), `${M}: the empty shoe: state ${x.state()}, MODE_STB_ONOFF ${x.setting()}`);
    const p0 = x.shoot();
    const mode = x.mode();
    ok(p0.flash === mode << 3 && p0.type === 0 && (p0.mode & 1) === 0 && ofCmd(p0.sent, '03').length === 0, `${M}: a picture without a flash: ${J({ ...p0, sent: null, before: null })}`);
    let n = x.shoe.transfers_n, t0 = x.lab.lab_time();
    x.put(FLASH);
    x.idle(1600);
    const got = x.shoe.transfers.slice(-(x.shoe.transfers_n - n)), polls = ofCmd(got, '82'), sets = ofCmd(got, '87');
    ok(x.state() === 2 && x.setting() === 1, `${M}: a flash on the shoe: state ${x.state()}, MODE_STB_ONOFF ${x.setting()} (want 2, 1)`);
    ok(['86', '88', 'd6', 'd7', 'd8'].every((c) => ofCmd(got, c).length === 1), `${M}: the identification: ${got.map((g) => g.tx).join(' ')}`);
    const gaps = polls.slice(2).map((p, k) => (p.t_ns - polls[k + 1].t_ns) / 1e6);
    ok(polls.length >= 4 && polls.length === sets.length && (polls[0].t_ns - t0) / 1e6 < 400 && gaps.every((g) => g > 250 && g < 256) && got.every((g) => g.reply), `${M}: the polls ${gaps.map((g) => g.toFixed(1))} ms apart, ${sets.length} mode sets`);
    ok(['S-SHOEFLASH', 'A-SHOEFLASH-1', 'A-SHOEFLASH-2'].every((k) => x.pl.stand_ins_in_use().includes(k)), `${M}: the flash's stand-ins are listed`);
    // the mode set (0x501b9c43, 0x501b9a05): byte 2 the Sv, eighths of a stop from 2 on; byte 3 bits 0..6 the Av in eighths
    const says = (p) => { const m = Buffer.from(ofCmd(p.before, '87').at(-1).tx, 'hex'); return { sv: (m[2] & 0x7f) + 16, av: m[3] & 0x7f, file: { sv: 8 * Math.log2(p.iso / 3.125), av: 16 * Math.log2(p.fnumber) } }; };
    const near = (v) => Math.abs(v.sv - v.file.sv) <= 1.5 && Math.abs(v.av - v.file.av) <= 1.5;
    const fired = (p, what) => {
      const { sent, before, ...tags } = p, v = says(p);
      ok(ofCmd(sent, '03').length === 1 && ofCmd(sent, '02').length === 0, `${M} ${what}: the light commands ${sent.map((g) => g.tx).filter((g) => /^550[2-4]|^55e0/.test(g))}`);
      ok(p.flash === (mode << 3 | 1) && p.type === 4 && p.model === FLASH.code && p.firmware === 0x1000 && (p.mode & 1) === 1, `${M} ${what}: the file's tags ${J(tags)}`);
      ok(near(v), `${M} ${what}: the mode set's Sv and Av in eighths ${J(v)}`);
      return v;
    };
    const a = fired(x.shoot(), 'with the flash');
    x.run({ type: 'switch', id: 'mode_dial', value: 1 });
    x.idle(1000);
    x.run({ type: 'dial', id: APERTURE[M][0], detents: APERTURE[M][1] });
    x.idle(800);
    ISO_WAY[M][0].forEach((k) => x.press(k));
    x.run({ type: 'dial', id: 'main', detents: 6 });
    x.idle(800);
    x.press(ISO_WAY[M][1]);
    const b = fired(x.shoot(), 'at another aperture and ISO');
    ok(a.sv !== b.sv && a.av !== b.av, `${M}: the mode set follows the aperture and the ISO: ${J([a, b])}`);
    t.note = `the mode set's Sv and Av in eighths ${J([a, b])}`;
    // off the shoe: the state after each poll that fails
    n = x.shoe.transfers_n;
    x.put(null);
    const seen = [];
    for (let k = 0; k < 200 && x.state() !== 1; k++) { x.idle(5); if (seen.at(-1)?.[0] !== x.shoe.transfers_n - n || seen.at(-1)[1] !== x.state()) seen.push([x.shoe.transfers_n - n, x.state()]); }
    ok(J(seen) === J([[0, 2], [1, 2], [2, 2], [3, 2], [3, 1]].filter(([k]) => k > 0 || seen[0][0] === 0)), `${M}: the flash taken off, [polls, state]: ${J(seen)}`);
    x.idle(1000);
    ok(x.state() === 1 && x.setting() === 0, `${M}: the shoe empty again: state ${x.state()}, MODE_STB_ONOFF ${x.setting()}`);
    x.put(FLASH);
    const own = x.shoe.flash.answer.bind(x.shoe.flash);
    x.shoe.flash.answer = (tx, c) => { const r = own(tx, c); if (tx[1] === 0x82) r[r.length - 1] ^= 1; return r; };
    x.idle(1600);
    ok(x.state() === 1 && x.setting() === 0 && x.shoe.flash.status().asked['82'] > 3, `${M}: the control, a status with a wrong sum: state ${x.state()}, ${J(x.shoe.flash.status().asked)}`);
  } finally { x.pl.close_session(); }
  return t;
}

export async function shoeChargeSession() {
  const t = tester(), { ok } = t, FLASH = { charge: 'camera' };
  const x = await open(), M = x.M;
  try {
    x.run({ type: 'scene', change: { liveview: true } });
    x.idle(1500);
    const n = x.shoe.transfers_n;
    x.put(FLASH);
    x.idle(1600);
    const got = x.shoe.transfers.slice(-(x.shoe.transfers_n - n)), on = got.findIndex((g) => g.tx === '55080109'), ready = ofCmd(got, '82').map((g) => [got.indexOf(g) > on, parseInt(g.reply.slice(0, 2), 16) >> 7]);
    ok(on > 0 && ofCmd(got, '08').length === 1 && ready.every(([after, c]) => c === (after ? 1 : 0)) && ready.some(([a]) => !a) && ready.some(([a]) => a) && x.state() === 2, `${M}: the camera charges the flash: ${got.map((g) => `${g.tx}>${g.reply}`).join(' ')}`);
    const c0 = x.shoe.transfers_n, m = [x.press('menu'), x.press('menu')], ch = ofCmd(x.shoe.transfers.slice(-(x.shoe.transfers_n - c0)), '08').map((g) => g.tx);
    ok(m[0] !== '0x0108' && m[1] === '0x0108' && ch.join() === '5508020a,55080109', `${M}: MENU and back ${m}, the charge ${ch}`);
    const e = x.lab.kernel.errors.length, p = x.shoot(), { sent, before, ...tags } = p, logs = x.lab.kernel.errors.slice(e).filter(([c]) => c >>> 0 === PREFLASH_LOG).length;
    ok((p.flash & 7) === 1 && p.type === 4 && ofCmd(sent, '02').length === 2 && ofCmd(sent, '03').length === 1 && logs === 0, `${M}: a TTL picture: ${J(tags)}, ${sent.map((g) => g.tx).filter((g) => /^550[2-48]/.test(g))}, the pre-flash's wait given up ${logs}`);
    // the control: no answer to the mode set
    const own = x.shoe.flash._body.bind(x.shoe.flash);
    x.shoe.flash._body = (c, tx, no) => (c === 0x87 ? no('the test takes it away') : own(c, tx, no));
    let r = null;
    try { x.idle(600); } catch (err) { r = err.message; }
    ok(r !== null && /the request 5587.*the test takes it away/.test(r), `${M}: a request without an answer: ${r}`);
  } finally { x.pl.close_session(); }
  const y = await open('no-stbcharge');
  try {
    y.idle(1500);
    y.put(FLASH);
    y.idle(1600);
    ok(y.state() === 2 && y.shoe.transfers.some((g) => g.tx === '5586' && g.reply), `${M} no-stbcharge: the flash is found all the same: state ${y.state()}, ${y.shoe.transfers.slice(-20).map((g) => g.tx).join(' ')}`);
    const m = [y.press('menu'), y.press('menu')];
    ok(!y.shoe.transfers.some((g) => g.tx.startsWith('5508')) && m.every((g) => g === '0x0108'), `${M} no-stbcharge: MENU answers although nothing charged the flash: ${J(m)}`);
    t.note = `no-stbcharge: MENU twice ${m.join(' ')}`;
  } finally { y.pl.close_session(); }
  return t;
}

// a session whose scene's layers the test sets, and pictures measured in the card's middle and the wall's corner
async function sceneSetup(mutant, notes) {
  const x = await open(mutant), S = x.s;
  // the scene's layers are this test's; the plan follows the scene and the settings as it does after a page's input
  const scene = (layers, ev) => { x.run({ type: 'scene', change: { preset: 'grey', ev, liveview: true } }); S.scene.layers = layers; touchScene(S.scene); S.camapp.expose(); x.idle(400); };
  const flash = (f) => { x.put(f); x.idle(1600); S.camapp.expose(); x.idle(300); };
  const shoot = (what) => {
    const e = x.lab.kernel.errors.length, p = x.shoot(), jpeg = x.last(), d = decodeJpeg(jpeg), Y = d.components[0], one = readExif(jpeg).exif.get(0x829A).flat(2);
    const mean = ([x0, y0, x1, y1]) => { let sum = 0, n = 0; for (let y = Math.floor(y0 * d.height); y < y1 * d.height; y++) for (let k = Math.floor(x0 * d.width); k < x1 * d.width; k++) { sum += Y.samples[y * Y.width + k]; n++; } return sum / n; };
    const r = { card: mean(MIDDLE), wall: mean(CORNER), time: one[0] / one[1], N: p.fnumber, iso: p.iso, fired: p.flash & 1, light: p.sent.map((g) => g.light).filter((l) => l), sent: p.sent.map((g) => g.tx), logs: x.lab.kernel.errors.slice(e).filter(([c]) => c >>> 0 === PREFLASH_LOG).length };
    notes.push(`${what}: ${r.card.toFixed(0)}/${r.wall.toFixed(0)}, 1/${(1 / r.time).toFixed(0)} F${r.N} ISO ${r.iso}, light ${r.light.map((l) => (l.pre ? 'pre ' : '') + l.gv)}`);
    return r;
  };
  const dial = (name) => { x.run({ type: 'switch', id: 'mode_dial', value: S.status().mode_dial_positions.findIndex((d) => d.name === name) }); x.idle(800); };
  return { ...x, scene, flash, shoot, dial };
}

export async function flashSceneSession() {
  const t = tester(), { ok } = t, near = (a, b, tol) => Math.abs(a - b) <= tol, notes = [];
  const x = await sceneSetup(null, notes), M = x.M;
  try {
    // M as it stands, 1/250 F5.6 and the ISO on auto, in the dark
    x.dial('M');
    x.scene([WALL(200), CARD(3)], 2);
    const dark = x.shoot('no flash');
    x.flash({ mode: 'manual' });
    const full = x.shoot('M 1/1');
    x.run({ type: 'token', token: `SET:${STB_QUANTITY}=160` });
    x.idle(600);
    const part = x.shoot('M 1/16');
    // (the camera's ISO is on auto: 25600 without a flash, 200 with one)
    const EV = 2, own = (r) => 2 ** EV * r.time * r.iso / 100 / r.N ** 2, want = (r) => shown(own(r) + flashed(r.light.at(-1).gv, 3, r.N, r.iso));
    ok(full.light.length === 1 && full.light[0].gv === 80 && part.light.length === 1 && part.light[0].gv === 48, `${M}: the main light commands of 1/1 and 1/16: ${J([full.light, part.light])}, four stops of eighths apart`);
    ok(dark.fired === 0 && full.fired === 1 && near(dark.card, dark.wall, 4) && part.card > part.wall + 40 && full.card > part.card + 40, `${M}: the card without a flash, at 1/16 and at 1/1: ${[dark, part, full].map((r) => r.card.toFixed(1))}`);
    ok([full, part].every((r) => near(r.card, want(r), 4)), `${M}: the card by the inverse square law: ${[full, part].map((r) => `${r.card.toFixed(1)} want ${want(r).toFixed(1)}`)}`);
    ok([dark, full, part].every((r) => near(r.wall, shown(own(r)), 7)) && full.wall < 20, `${M}: the wall at 200 m has the ambient light alone: ${[dark, part, full].map((r) => `${r.wall.toFixed(1)} want ${shown(own(r)).toFixed(1)}`)}`);
    ok(near(full.time, dark.time, 1e-4) && full.time >= 1 / 260, `${M}: the shutter time in M with the flash: ${full.time}, ${dark.time} without`);
    // TTL: the wall alone, at three distances
    x.flash({ mode: 'ttl' });
    const ttl = [1.5, 3, 6].map((d) => { x.scene([WALL(d)], 2); return { d, ...x.shoot(`TTL ${d} m`) }; }), main = ttl.map((r) => r.light.at(-1).gv);
    ok(ttl.every((r) => near(r.card, shown(1), 6) && r.logs === 0 && r.light.filter((l) => l.pre).length === 2), `${M}: TTL gives mid-grey (${shown(1).toFixed(0)}) at 1.5, 3 and 6 m: ${ttl.map((r) => r.card.toFixed(1))}, waits given up ${ttl.map((r) => r.logs)}`);
    ok(near(main[1] - main[0], 16, 1) && near(main[2] - main[1], 16, 1), `${M}: TTL's main light, two stops more for twice the distance: ${main}`);
    ok(x.pl.stand_ins_in_use().filter((k) => ['S-STBCAM', 'A-STBCAM-1', 'A-FLASHLIGHT'].includes(k)).length === 3, `${M}: the metering's stand-ins are listed`);
    // S, bright, the shutter dialled to faster than the sync
    x.flash(null);
    x.dial('S');
    x.scene([WALL(3)], 14);
    for (const n of [9, -18]) { if (1 / x.s.camapp.plan.shutter_s > 900) break; x.run({ type: 'dial', id: 'main', detents: n }); x.idle(600); x.s.camapp.expose(); }
    const fast = x.shoot('S, no flash');
    x.flash({ mode: 'ttl' });
    const held = x.shoot('S, TTL');
    ok(fast.time < 1 / 800 && held.fired === 1 && held.time >= 1 / 260 && held.time <= 1 / 240, `${M}: the shutter in S, 1/${(1 / fast.time).toFixed(0)} without a flash, 1/${(1 / held.time).toFixed(0)} with one`);
  } finally { x.pl.close_session(); }
  const y = await sceneSetup('no-stbcam', notes);
  try {
    y.scene([WALL(3)], 2);
    y.flash({ mode: 'ttl' });
    const r = y.shoot('no-stbcam');
    ok(r.logs === 1 && r.light.at(-1).gv === 80 && r.card > 200, `${M} no-stbcam: the control, no frame for the metering: ${J(r)}`);
  } finally { y.pl.close_session(); }
  t.note = notes.join('; ');
  return t;
}

// the flash mode's property, its value fill-in, and the one by which the camera has the flash in manual (X: property
// 34209, the strobe module's 31, 0x501ba57b, follows it)
const FLASH_MODE = 33137, FILL_IN = 5, MANUAL = 28;
// The other two forms of a flash (docs/hle-gaps/4.7.md 4.7.74): what the camera asks and names, the metering's frames,
// mid-grey at three distances as with the old form, 1/16 in manual, a status 0x8d that does not come, and the control:
// a flash that says its light cannot go from its pre-flash, whose main light then stays there and the ISO makes up for
// it
export async function flashFormsSession() {
  const t = tester(), { ok } = t, near = (a, b, tol) => Math.abs(a - b) <= tol, notes = [], x = await sceneSetup(null, notes), M = x.M;
  const { settingIds } = await import('../src/lab/drive.mjs'), { setGroup } = await import('./test_seqframes.mjs');
  const mode = settingIds(x.lab.image)(FLASH_MODE), cmds = (r) => r.sent.map((h) => h.slice(2, 4)), of = (r, ...c) => cmds(r).filter((k) => c.includes(k)).join(), frames = () => x.s.camapp.take.stb_frames.map((f) => f.number), listed = () => x.pl.stand_ins_in_use().includes('A-SHOEFLASH-3');
  const manual = (on) => { setGroup(x.s, mode, on ? MANUAL : FILL_IN); x.s.settle('the flash mode'); x.idle(1200); };
  try {
    x.dial('M');
    x.scene([WALL(3)], 2);
    x.flash({ mode: 'ttl' });
    ok(!listed(), `${M}: the old form does not list A-SHOEFLASH-3`);
    // the old form's picture at 1/16 and 6 m, for the others'
    x.scene([WALL(6)], 2);
    x.flash({ mode: 'manual' });
    x.run({ type: 'token', token: `SET:${STB_QUANTITY}=160` }); x.idle(800);
    const by_old = x.shoot('old M 1/16').card;
    x.run({ type: 'token', token: `SET:${STB_QUANTITY}=10` });
    for (const [form, ask, set, main, order, pre] of [['new', '8d', '0b', '0a', [0, 5, 1], ['02']], ['relative', '82', '87', '09', [0, 5, 1, 2], ['02', '02']]]) {
      x.flash(null); x.flash({ form });
      const asked = x.shoe.flash.status().asked, ways = form === 'new' ? ['8d', '0b'] : ['8a', '87'];
      ok(ways.every((k) => asked[k] > 0) && listed() && x.state() === 2, `${M} ${form}: found, and asked ${J(asked)}`);
      const pics = [1.5, 3, 6].map((d) => {
        x.scene([WALL(d)], 2);
        const n = frames().length, r = x.shoot(`${form} TTL ${d} m`);
        return { d, ...r, frames: frames().slice(n < 32 - order.length ? n : -order.length) };
      });
      ok(pics.every((r) => near(r.card, shown(1), 6) && r.logs === 0 && r.fired === 1), `${M} ${form}: mid-grey (${shown(1).toFixed(0)}) at 1.5, 3 and 6 m: ${pics.map((r) => r.card.toFixed(1))}, waits given up ${pics.map((r) => r.logs)}`);
      ok(pics.every((r) => of(r, '02', '03', '09', '0a') === [...pre, main].join() && J(r.frames) === J(order) && [ask, set].every((k) => cmds(r).includes(k))), `${M} ${form}: the commands and the metering's frames ${J(pics.map((r) => [of(r, '02', '03', '09', '0a'), r.frames]))}`);
      const gv = pics.map((r) => r.light.at(-1).gv);
      ok(near(gv[1] - gv[0], 16, 1) && near(gv[2] - gv[1], 16, 1) && pics.every((r) => r.time >= 1 / 260), `${M} ${form}: the main light ${gv}, 1/${pics.map((r) => (1 / r.time).toFixed(0))}`);
      // manual, by the switch of the new form and by the camera's flash mode for the relative
      if (form === 'new') x.flash({ form, mode: 'manual' }); else manual(true);
      x.run({ type: 'token', token: `SET:${STB_QUANTITY}=160` });
      x.idle(800);
      const part = x.shoot(`${form} M 1/16`);
      ok(x.shoe.flash.mode === FLASH_MODES.manual && of(part, '02', '03', '09', '0a') === main && near(part.light.at(-1)?.gv, 48, 1.5) && near(part.card, by_old, 4), `${M} ${form}: 1/16 in manual, the mode ${x.shoe.flash.mode}: ${of(part, '02', '03', '09', '0a')} ${J(part.light)}, the card ${part.card.toFixed(1)}, with the old form ${by_old.toFixed(1)}, the mode set ${x.shoe.flash.mode_set}`);
      x.run({ type: 'token', token: `SET:${STB_QUANTITY}=10` });
      if (form === 'new') {
        // its switch at ttl and the camera's menu at manual: no pre-flash, and a guide value too
        manual(true);
        x.flash({ form });
        x.run({ type: 'token', token: `SET:${STB_QUANTITY}=160` }); x.idle(800);
        const menu = x.shoot('new, the menu at M 1/16');
        ok(of(menu, '02', '03', '09', '0a') === main && near(menu.card, by_old, 4), `${M} new: 1/16 by the menu: ${J(menu.light)}, the card ${menu.card.toFixed(1)}`);
        x.run({ type: 'token', token: `SET:${STB_QUANTITY}=10` });
        manual(false);
        // the camera leaves manual out (36657 at 2, the row 17): its first mode set then names ttl alone, the next
        // ones ttl and fp-ttl, and the flash stays at ttl
        const { set: write } = await strobeView(x);
        x.flash({ form, mode: 'manual' });
        write(CONTACT, 2);
        // (it reaches the mask with the picture, X)
        const metered = x.shoot('new, manual left out'), left = x.shoe.flash.status(), told = metered.sent.filter((g) => /^550b/.test(g)).map((g) => Buffer.from(g, 'hex')).find((g) => g[8] === 17) ?? [];
        write(CONTACT, 0);
        x.shoot('new, manual again');
        const again = x.shoe.flash.status().mode_now;
        ok(left.mode_now === 'ttl' && told[5] >> 4 === 1 && of(metered, '02', '03', '09', '0a') === '02,0a' && again === 'manual', `${M} new: manual left out: ${left.mode_now}, ${left.mode_set}, ${of(metered, '02', '03', '09', '0a')}, then ${again}`);
        continue;
      }
      // the control: a relative flash that says manual in its status does not keep the camera there
      const asks = () => { const n = x.shoe.transfers.length; x.idle(2500); return [...new Set(x.shoe.transfers.slice(n).filter((g) => /^5587/.test(g.tx)).map((g) => g.tx[10]))].sort().join(); };
      const steady = asks(), was = ShoeFlash.prototype._body;
      ShoeFlash.prototype._body = function (c, tx, no) { const r = was.call(this, c, tx, no); if (c === 0x82) r[3] |= Math.log2(this.mode); return r; };
      let flaps;
      try { flaps = asks(); } finally { ShoeFlash.prototype._body = was; }
      ok(steady === '8' && flaps === '1,8', `${M}: the modes allowed with ttl in the status: ${steady}; the control, with the mode it is in: ${flaps}`);
      manual(false);
    }
    // the control: no way from the pre-flash
    x.flash(null);
    x.scene([WALL(6)], 2);
    const was = ShoeFlash.prototype._body;
    ShoeFlash.prototype._body = function (c, tx, no) { const r = was.call(this, c, tx, no); return c === 0x8a ? [r[0], r[1], 0, 0, 0, 0] : r; };
    try { x.flash({ form: 'relative' }); } finally { ShoeFlash.prototype._body = was; }
    const stuck = x.shoot('relative, no way');
    ok(stuck.light.at(-1).gv === 40 && stuck.iso > 1600 && near(stuck.card, shown(1), 6), `${M}: the control, a relative flash that stays at its pre-flash: the ISO goes up for it, ${stuck.iso}, ${stuck.card.toFixed(1)} at 6 m, ${J(stuck.light)}`);
    // no answer to 0x8d: the camera goes on as with generation 4
    x.flash(null);
    x.scene([WALL(3)], 2);
    x.flash({ form: 'new' });
    const g = x.shoe.flash, answer = g.answer.bind(g);
    g.answer = (tx, n) => (tx[1] === 0x8d ? null : answer(tx, n));
    x.idle(1500);
    const old = x.shoot('new, no 8d');
    ok(x.state() === 2 && cmds(old).includes('82') && cmds(old).includes('87') && !cmds(old).includes('0b') && old.fired === 1 && near(old.card, shown(1), 6), `${M}: without an answer to 0x8d: state ${x.state()}, ${[...new Set(cmds(old))]}, the card ${old.card.toFixed(1)}`);
  } finally { x.pl.close_session(); }
  t.note = notes.join('; ');
  return t;
}

// The strobe module's own view of a picture: its request, the sequence's state and its shot record as the Exif step has
// them (0x501b4688, a0 the state; without a flash 0x501b45a8, a0 the request), the sync limit's function 0x501b3883 and
// the property function 0x501c20e0. The first bytes of the three, which each image has once, find them
const STROBE = { exif: '70f1d24204f1e0f8281c', none: '4304f8281c00cd', limit: '14a001c9132eaa0515a501c9' };
export async function strobeView(x) {
  const { settingIds } = await import('../src/lab/drive.mjs'), { API_SET } = await import('../src/lab/menu.mjs'), { A } = await import('../src/fw/model.mjs');
  const { lab } = x, sim = lab.sim, b = Buffer.from(lab.image.buffer, lab.image.byteOffset, lab.image.length), ids = settingIds(lab.image), at = {}, seen = [], events = [];
  for (const [k, h] of Object.entries(STROBE)) {
    const p = Buffer.from(h, 'hex'), o = b.indexOf(p);
    if (o < 0 || b.indexOf(p, o + 1) >= 0) throw new Error(`${x.M}: the function '${k}' is not in the image once`);
    at[k] = 0x50000000 + o;
  }
  // where the body keeps them, by the Exif step's own instructions: the record's words after the calls of 0x501b3a38 and
  // 0x501b385e, and stb_ae_ratio, the request's +194 on E143, which places select (+180) and second (+200) beside it
  const e = at.exif - 0x50000000, own = b.readUInt16LE(e + 17), charged = b.readUInt16LE(e + 44), back = 194 - b.readUInt16LE(e + 23);
  const u16 = (a) => { const r = sim.read(a, 2); return r[0] | r[1] << 8; };
  const take = (q, state) => seen.push({ q, state, select: u16(q + 180 - back), type: state && sim.u32(state + 17284), info: state && sim.u32(state + 17296) });
  lab.observe(at.exif, (l, r) => take(sim.u32(r.a0) >>> 0, r.a0 >>> 0), 'obs-the test: the strobe\'s Exif');
  lab.observe(at.none, (l, r) => take(r.a0 >>> 0, 0), 'obs-the test: the Exif without a flash');
  lab.observe(A(0x50025088), (l, r) => { if (r.d0 >>> 16 === 0x0401) events.push(r.d0 & 0xFFFF); }, 'obs-the test: an event posted');
  const words = (rec) => ({ flash: u16(rec + 4180), mode: u16(rec + 5332), control: u16(rec + 5344), own: u16(rec + own), charged: u16(rec + charged) });
  return {
    seen, events,
    set: (property, value) => { const id = ids(property); if (id === null) throw new Error(`${x.M}: no setting for the property ${property}`); lab.call(API_SET, { d0: id, d1: value }, null, null, 20000000); x.s.settle('the test\'s setting'); x.idle(1200); return id; },
    get: (property) => lab.get(ids(property)),
    limit: () => lab.call(at.limit, { d0: 0, d1: 0 }, null, null, 200000).d0 & 0xFFFF,
    // the last picture's: with its shot record's words and the request's second-curtain word, as they are after it
    picture: () => { const v = seen.at(-1); return { ...v, second: u16(v.q + 200 - back), ...words(sim.u32(v.q + 28) >>> 0) }; },
  };
}
// the flash's mode in the shot record, 1..8 (0x501b475c)
const SEQUENTIAL = 11;                                 // the drive's value of Sequential (group 3265)
const CONTROL = (mode) => Math.log2(FLASH_MODES[mode]) + 1;
const LIGHTS = /^550[2-4]/, STACK = 37665, CONTACT = 36657, NO_FP = 61697, SLOW = 33153, SECOND = 33169;
const lights = (p) => p.sent.map((g) => g.tx).filter((g) => LIGHTS.test(g)), modeAsked = (x) => Buffer.from(x.shoe.flash.mode_set, 'hex');

export async function followSession() {
  const t = tester(), { ok } = t, x = await open(), { M } = x, v = await strobeView(x), notes = [];
  const put = (f) => { x.put(null); x.idle(1500); x.put(f); x.idle(1600); }, now = () => x.shoe.flash.status().mode_now;
  const shoot = () => { const n = v.seen.length, p = x.shoot(); return { ...v.picture(), tags: { flash: p.flash, mode: p.mode, type: p.type }, sent: lights(p), steps: v.seen.length - n }; };
  try {
    x.run({ type: 'scene', change: { liveview: true } });
    x.idle(1200);
    ok(v.limit() === 2133, `${M}: the sync limit without a flash: ${v.limit()}`);
    // a manual flash: the camera asks for ttl and allows manual; it stays. Focus Stacking allows manual alone
    put({ mode: 'manual' });
    const asked = modeAsked(x);
    ok(now() === 'manual' && asked[5] >> 4 === 13 && asked[8] === 1, `${M}: manual, allowed, stays although ttl is asked for: ${now()}, ${asked.toString('hex')}`);
    const man = shoot();
    ok(man.tags.flash % 8 === 1 && man.type === 1 && man.control === CONTROL('manual') && man.own === 1 && man.charged === 0 && man.select & 2 && J(man.sent) === J(['55035053']), `${M}: its picture: ${J(man)}`);
    // MODE 36657 at 2 (setting 109 on E143) leaves manual out (mask 0x11): the flash goes to ttl, the picture and its
    // Exif with it, and back
    v.set(CONTACT, 2);
    const was = now(), p1 = shoot(), masked = now();
    // (the control: a flash without ttl stays in manual, and the picture is not metered)
    x.shoe.flash.caps = [FLASH_MODES.manual]; x.shoe.flash.mode = FLASH_MODES.manual; x.idle(600);
    const stuck = shoot();
    x.shoe.flash.caps = [1, 4, 8, 16, 32];
    ok(stuck.type === 1 && stuck.control === CONTROL('manual') && stuck.sent.length === 1, `${M}: the control, a flash that does not follow: ${J(stuck)}`);
    v.set(CONTACT, 0);
    x.idle(1000);
    const back = shoot();
    ok(was === 'manual' && masked === 'ttl' && p1.type === 2 && p1.control === CONTROL('ttl') && p1.sent.length === 3 && p1.sent[0].startsWith('5502'), `${M}: a mode the camera leaves out: ${was} to ${masked}, ${J(p1)}`);
    ok(now() === 'manual' && back.type === 1 && back.control === CONTROL('manual') && back.sent.length === 1, `${M}: and back: ${now()}, ${J(back)}`);
    put({});
    v.set(STACK, 1);
    const stack = now(), order = modeAsked(x);
    v.set(STACK, 0);
    ok(stack === 'manual' && order[5] >> 4 === 8 && order[8] === 8 && now() === 'ttl', `${M}: Focus Stacking asks a ttl flash for manual: ${stack}, ${order.toString('hex')}, then ${now()}`);
    // super FP is left out too: the lights of the series have no super FP bit, and back
    put({ mode: 'fp-manual' });
    const own = now();
    v.set(STACK, 1);
    const plain = now(), told = modeAsked(x), t0 = x.lab.lab_time();
    x.run({ type: 'key', id: 's1', action: 'down' }); x.idle(700); x.run({ type: 'key', id: 's2', action: 'down' }); x.idle(1500); x.run({ type: 'key', id: 's2', action: 'up' }); x.run({ type: 'key', id: 's1', action: 'up' }); x.idle(6000);
    const lit = x.shoe.transfers.filter((g) => g.t_ns >= t0 && LIGHTS.test(g.tx)).map((g) => g.tx);
    v.set(STACK, 0);
    ok(own === 'fp-manual' && plain === 'manual' && told[5] >> 4 === 8 && told[8] === 8 && lit.length > 1 && lit.every((g) => g === '55035053') && now() === 'fp-manual', `${M}: Focus Stacking and fp-manual: ${own}, ${plain}, ${told.toString('hex')}, ${[...new Set(lit)]} (${lit.length}), then ${now()}`);
    // super FP: its bit in the light byte and in the maker note's FlashMode
    put({ mode: 'fp-ttl' });
    const fp = shoot();
    ok(fp.control === CONTROL('fp-ttl') && fp.mode & 16 && fp.tags.mode & 16 && lightOf(Buffer.from(fp.sent.at(-1), 'hex')).fp && fp.second === 0, `${M}: super FP: ${J(fp)}`);
    // multi, and a manual flash that takes no light commands: triggered only, and fired
    for (const f of [{ mode: 'multi' }, { mode: 'multi', caps: ['ttl', 'manual', 'multi'] }, { mode: 'manual', manual_light: false }]) {
      put(f);
      const p = shoot();
      ok(p.sent.length === 0 && p.tags.flash % 8 === 1 && p.type === 1 && p.control === CONTROL(f.mode) && p.select & 2, `${M} ${J(f)}: no light command, and fired: ${J(p)}`);
    }
    // property 61697 at 1 leaves super FP and multi out (mask 13) and has no flash in its pictures: a multi flash is
    // told ttl before the picture and stays there, and goes back
    put({ mode: 'multi' });
    v.set(NO_FP, 1);
    shoot();
    const out = [now()], sum13 = modeAsked(x);
    x.idle(1000); out.push(now());
    v.set(NO_FP, 0);
    x.idle(1000); out.push(now());
    ok(out.join() === 'ttl,ttl,multi' && sum13[5] >> 4 === 13 && sum13[8] === 13, `${M}: multi left out: ${out}, ${sum13.toString('hex')}`);
    // a warning that comes up on the shoe: event 0x04010001 once, none as it goes; no flash for the picture between
    put({});
    const count = () => v.events.filter((e) => e === 1).length, n0 = count();
    ok(v.limit() === 2048, `${M}: the limit with a flash of code 20: ${v.limit()}`);
    x.shoe.flash.flash.warning = true; x.idle(900);
    const n1 = count(), shutOff = v.limit(), w = shoot();
    x.shoe.flash.flash.warning = false; x.idle(900);
    const n2 = count(), still = x.setting();
    // (no event tells the camera that it has gone: MODE_STB_ONOFF stays 0 until the next one, X)
    put({});
    const after = shoot();
    ok(n1 - n0 === 1 && n2 === n1 && still === 0 && shutOff === 2133, `${M}: a warning's events: ${[n0, n1, n2]}, MODE_STB_ONOFF after it ${still}, the limit ${shutOff}`);
    ok(!(w.select & 2) && w.sent.length === 0 && w.tags.flash % 8 === 0 && x.state() === 2 && after.sent.length === 3 && after.tags.flash % 8 === 1, `${M}: a picture under the warning and after it: ${J(w)} ${J(after)}`);
    // there and closed: not usable
    put({ code: 2 });
    const open2 = v.limit();
    x.shoe.flash.flash.closed = true; x.idle(900);
    const shut = v.limit(), c = shoot();
    ok(open2 === 2048 && shut === 2133 && c.own === 0 && c.sent.length === 0 && c.tags.flash % 8 === 0, `${M}: closed: the limit ${open2} (code 2), then ${shut}, ${J(c)}`);
    // a flash the camera charges is a tube to the camera
    put({ charge: 'camera' });
    const cam = shoot();
    ok(cam.own === 0 && cam.charged === 1 && cam.tags.flash % 8 === 1 && cam.sent.length === 3, `${M}: a flash the camera charges: ${J(cam)}`);
    notes.push(`limits ${open2} ${shut}`);
  } finally { x.pl.close_session(); }
  t.note = notes.join('; ');
  return t;
}

export async function syncSession() {
  const t = tester(), { ok } = t, x = await open(), { M } = x, v = await strobeView(x), S = x.s, notes = [], tv = (r) => 1 / r.time;
  const scene = (ev) => { x.run({ type: 'scene', change: { preset: 'grey', ev, liveview: true } }); S.camapp.expose(); x.idle(400); };
  const put = (f) => { x.put(null); x.idle(1500); x.put(f); x.idle(1600); S.camapp.expose(); x.idle(300); };
  const shoot = () => { const p = x.shoot(), one = readExif(x.last()).exif.get(0x829A).flat(2); return { ...v.picture(), time: one[0] / one[1], iso: p.iso, tag: p.mode, sent: lights(p), curtain: Buffer.from(ofCmd(p.before, '87').at(-1).tx, 'hex')[3] >> 7 }; };
  try {
    // P in the dark: slow sync off holds the Tv at the slow limit, 1/64 (setting 174); on, the mode's own slowest
    scene(-2);
    put({});
    const off = shoot();
    v.set(SLOW, 1);
    S.camapp.expose();
    const slow = shoot();
    v.set(SLOW, 0);
    ok(Math.abs(tv(off) - 60) < 6 && !(off.mode & 8) && !(off.tag & 8), `${M}: P in the dark, slow sync off: 1/${tv(off).toFixed(1)}, ${J(off)}`);
    ok(slow.time > 4 * off.time && slow.mode & 8 && slow.tag & 8 && slow.info === 0x101, `${M}: slow sync on: ${slow.time} s, ${J(slow)}`);
    // the second curtain: the mode set's bit, the request's word and the file's
    ok(off.second === 0 && off.curtain === 1 && !(off.mode & 32), `${M}: the first curtain: ${J(off)}`);
    v.set(SECOND, 1);
    // [the flash, the request's word, the setting]: the camera itself takes the setting back for fp-manual and multi (X), so
    // there the mode set and the file say the first curtain; for a manual flash that the camera charges the setting
    // stays, and with it the file's bit, but the light goes with the first (0x501bead2..0x501beae5)
    for (const [f, want, setting] of [[{}, 1, 1], [{ mode: 'manual' }, 1, 1], [{ charge: 'camera' }, 1, 1], [{ charge: 'camera', mode: 'manual' }, 0, 1], [{ mode: 'fp-manual' }, 0, 0], [{ mode: 'multi' }, 0, 0]]) {
      put(f);
      const p = shoot();
      ok(p.second === want && v.get(SECOND) === setting && p.curtain === 1 - setting && [p.mode, p.tag].every((m) => (m >> 5 & 1) === setting), `${M}: the second curtain, ${J(f)}: ${p.second}, want ${want}, the setting ${v.get(SECOND)}: ${J(p)}`);
    }
    v.set(SECOND, 0);
    notes.push(`1/${tv(off).toFixed(0)}, slow ${slow.time.toFixed(2)} s`);
    // a series: every frame is metered (seq_expose_info 0x101) and has its own lights, before its exposure
    put({});
    const { driveIds } = await import('../src/lab/drive.mjs'), { setGroup } = await import('./test_seqframes.mjs'), drive = driveIds(x.lab.image).drive;
    const choose = (n) => { setGroup(S, drive, n); x.idle(1200); };
    choose(SEQUENTIAL);
    const n = S.storage.files.length, m = v.seen.length, t0 = x.lab.lab_time(), key = (id, action) => x.run({ type: 'key', id, action });
    key('s1', 'down'); x.idle(700); key('s2', 'down'); x.idle(1500); key('s2', 'up'); key('s1', 'up'); x.idle(3000);
    const files = S.storage.files.length - n, series = v.seen.slice(m), sent = x.shoe.transfers.filter((g) => g.t_ns >= t0 && LIGHTS.test(g.tx)).map((g) => g.tx.slice(0, 4));
    choose(0);
    ok(files >= 2 && series.length === files && series.every((p) => p.info === 0x101 && p.type === 2) && J(sent) === J(Array(files).fill(['5502', '5502', '5503']).flat()), `${M}: a series of ${files} files with TTL: ${J(series.map((p) => p.info))}, ${sent}`);
    notes.push(`a series of ${files}`);
    // the mechanical limit is 1/250 with a usable flash of any code: 0x501b3904..0x501b391e has 2048 on every way out
    const limits = [23, 2, 6].map((code) => { put({ code }); return v.limit(); });
    ok(J(limits) === J([2048, 2048, 2048]), `${M}: the mechanical limit by the code: ${limits}`);
  } finally { x.pl.close_session(); }
  t.note = notes.join('; ');
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const M = process.env.OM_EMU_MODEL ?? 'E143', what = process.argv[2] ?? null;
  partNamed(what, ['units', 'lightunits', 'charge', 'flash', 'camera', 'light', 'follow', 'sync', 'forms']);
  let bad = 0;
  const parts = [['units', shoeFlashUnits], ['lightunits', flashLightUnits], ['charge', chargeSession], ['flash', shoeFlashSession], ['camera', shoeChargeSession], ['light', flashSceneSession], ['follow', followSession], ['sync', syncSession], ['forms', flashFormsSession]].filter(([n]) => what === null || n === what || (what === 'units' && n === 'lightunits'));
  if (!parts.length) { console.error(`test_shoeflash.mjs: ${what}: not one of units, lightunits, charge, flash, camera, light, follow, sync, forms`); process.exit(2); }
  for (const [k, f] of parts) {
    const r = await f();
    console.log(`a flash on the hot shoe (${M} ${k}): ${r.checks - r.bad.length}/${r.checks}${r.note ? ` (${r.note})` : ''}`);
    r.bad.forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
