// Multiple Exposure (settings 266 the frames, 267 Auto Gain; src/lab/multiexp.mjs, src/lab/camapp.mjs multi_request
// and multi_record: S-MULTIEXP, A-MULTIEXP-1; docs/hle-gaps/4.3.md 4.3.80):
//   multiUnits      (firmware-free) the gain function's form, a source's gain, and the frames added: black adds
//                   nothing, two halves of a frame are the frame, white clips, a sum in linear light
//   pairSession     two frames, the menu opened and closed after the setting: the first S2 leaves no file, the second one
//                   file, recorded at the application's Mode 4097 request, behind its Mode 4098 for the two shots;
//                   the shots are free again, and the picture is brighter than the control's; a second pair makes the
//                   second file. With Auto Gain the frames weigh a half each: a single picture's brightness
//   viewSession     the rec view on the composites the page gets (S-RECVIEW): the first frame's own picture (Mode 8194),
//                   then the combination, brighter than it. Control: the mutant recview-unfilled leaves both black
//   burstSession    the same in a burst (SH1, drive 40) and in silent Sequential (32), whose frames come by TAKE_PROXY's events:
//                   no file of a frame's own, one at the Mode 4097 request
//   aloneSession    the setting written without the menu: the application asks for the first shot's own file, and the
//                   next two shots make one
//   overlaySession  after the first shot's rec view the live view is shown again under the overlay plane the application
//                   sets for the frame (IMG2PLANC 0x4e, level 39): each pixel the two planes' at 39 / 128
//                   (A-IMGLEVEL-1). Control: without the assumption the composite is refused (PLANC_UNOBSERVED), as
//                   it was when the display stayed on the black rec view
//   controlSession  the mode off: two shots, two files, neither stand-in in use
//   node emu/test/test_multiexp.mjs [units|pair|view|alone|burst|overlay|control]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { gainFields, sourceGain, combineFrames, COMBINE, GAIN_ONE } from '../src/lab/multiexp.mjs';
import { levelBlend } from '../src/dev/vsccompose.mjs';
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { DRIVE, setGroup } from './test_seqframes.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };       // (test_take_native.mjs's)
const FRAMES = 266, AUTO_GAIN = 267, REC_STILL = 16;
const NAMES = ['S-MULTIEXP', 'A-MULTIEXP-1'];
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

export function multiUnits() {
  const t = tester(), { ok } = t;
  // (made up: a function of the form with its own offsets, in the 32-bit and the 16-bit displacement's encodings)
  const form = (a, f, wide) => [...(wide ? [0xfc, 0x44, a & 255, a >> 8, 0, 0] : [0xfa, 0x44, a & 255, a >> 8]), 0x2c, 0, 1, 0xa5, 1, 0xc9, 0x10,
    ...(wide ? [0xfc, 0x40, f & 255, f >> 8, 0, 0] : [0xfa, 0x40, f & 255, f >> 8]), 0x2d, 0, 1, 0xf2, 0xd1, 0xf2, 0x61, 0x84, 0xf8, 0xc0, 3];
  const image = (...parts) => { const b = new Uint8Array(4096).fill(0x2d); parts.forEach((p, i) => b.set(p, 256 * (i + 1))); return b; };
  for (const [a, f, wide] of [[0x9001, 0x9000, true], [0x5003, 0x5002, false]]) {
    const F = gainFields(image(form(a, f, wide)));
    ok(F.auto === a && F.frames === f && F.at === 0x50000100, `the gain function's offsets, ${wide ? 32 : 16}-bit form: ${JSON.stringify(F)}`);
  }
  ok(/0 places/.test(gainFields(image()).skip) && /2 places/.test(gainFields(image(form(3, 2, true), form(3, 2, true))).skip), 'no place, or two: refused');
  ok(sourceGain({ frames: 2, auto: 0 }) === GAIN_ONE && sourceGain({ frames: 2, auto: 1 }) === GAIN_ONE / 2 && sourceGain({ frames: 3, auto: 1 }) === 680, 'the gains: 1.0 without Auto Gain, 256 / frames (whole) x 8 with it');
  ok(levelBlend(0xC04020, 0x8080C8, 64) === 0xA06074 && levelBlend(0xFFFFFF, 0, 39) === 0x4E4E4E && levelBlend(0, 0x123456, 1) === 0x123455, `A-IMGLEVEL-1's blend: ${[levelBlend(0xC04020, 0x8080C8, 64), levelBlend(0xFFFFFF, 0, 39), levelBlend(0, 0x123456, 1)].map((v) => v.toString(16))}`);
  // 4 x 1 frames: grey levels, then colours
  const row = (...v) => [4, 1, [Uint8Array.from(v)]], grey = (y) => row(y, 128, y, 128, y, 128, y, 128), px = (f) => [...f[2][0]];
  const near = (a, b, d = 1) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= d);
  const colour = row(90, 100, 120, 150, 60, 140, 200, 120), black = grey(0), one = GAIN_ONE;
  ok(near(px(combineFrames([colour, black], [one, one])), px(colour)), `a frame and black: the frame: ${px(combineFrames([colour, black], [one, one]))}`);
  ok(near(px(combineFrames([colour, colour], [one / 2, one / 2])), px(colour)), `two halves of a frame: the frame: ${px(combineFrames([colour, colour], [one / 2, one / 2]))}`);
  const twice = Math.round(255 * (2 * (100 / 255) ** 2.2) ** (1 / 2.2));
  ok(near(px(combineFrames([grey(100), grey(100)], [one, one])), px(grey(twice))), `grey 100 twice: ${twice} (twice the light): ${px(combineFrames([grey(100), grey(100)], [one, one]))}`);
  ok(near(px(combineFrames([grey(220), grey(220)], [one, one])), px(grey(255)), 0), 'the sum clips at white');
  let threw = false;
  try { combineFrames([grey(1), [2, 1, [new Uint8Array(4)]]], [one, one]); } catch { threw = true; }
  ok(threw, 'frames of different sizes: refused');
  return { checks: t.checks, bad: t.bad };
}

async function open(settings, menu = true, opts = {}, onFrame = undefined, drive = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, onFrame };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, ...opts }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, d) => { s.key(k, d); ca.pump(); };
  // the application's still record requests as they come: {mode, shots: the block's +8.. ids, files: on the card then}
  const asked = [], multi_request = ca.multi_request.bind(ca);
  ca.multi_request = (q, w, ...rest) => {
    if (/^REC_EXEC_MAIN/.test(ca.queue_name(q)) && w[2] === REC_STILL) {
      const u32 = (o) => lab.sim.u32((w[3] >>> 0) + o) >>> 0;
      asked.push({ mode: u32(COMBINE.mode_at) & 0xffff, shots: [8, 12, 16].map(u32), files: ca.images.length });
    }
    return multi_request(q, w, ...rest);
  };
  idle(1500);
  for (const [id, v] of settings) { const r = s.step(`SET:${id}=${v}`); if (r && r.ok === false) throw new Error(`SET:${id}=${v}: ${r.error}`); idle(300); }
  if (drive !== null) { setGroup(s, DRIVE, drive); ca.pump(); idle(500); }
  if (menu) for (let k = 0; k < 2; k++) { key('menu', 'down'); key('menu', 'up'); idle(500); }
  pl.run_input({ type: 'scene', change: { liveview: true } });
  idle(400);
  const shot = () => { const n = asked.length; key('s1', 'down'); idle(700); key('s2', 'down'); idle(300); key('s2', 'up'); key('s1', 'up'); idle(2500); return { files: ca.images.length, asked: asked.slice(n) }; };
  return { pl, s, lab, ca, shot, idle };
}
// the mean luma of each picture's file on the card
function lumas(x) {
  const card = x.s.storage.card, v = openVolume((lba, n) => card.read(lba, n));
  return x.ca.images.map((im) => { const y = decodeJpeg(v.data(v.find(im.file.path.replace(/^C:\\/, '').replaceAll('\\', '/')))).components[0].samples; return y.reduce((a, b) => a + b, 0) / y.length; });
}
const card_files = (x) => { const card = x.s.storage.card, v = openVolume((lba, n) => card.read(lba, n)); return v.list(v.find('DCIM/100OMSYS')).filter((e) => !e.dir).length; };
const shot_flags = (x, id) => { const T = x.s.storage.rec.shot.record; return x.lab.sim.u32(T.table + T.entry * id) & 0xffff; };
const modes = (r) => r.asked.map((a) => a.mode).join(', ');

let single = null;                                       // a single picture's mean luma (controlSession)
export async function controlSession() {
  const t = tester(), { ok } = t, tag = 'the mode off';
  let x = null;
  try {
    x = await open([[FRAMES, 0]]);
    const a = x.shot(), b = x.shot();
    ok(a.files === 1 && b.files === 2 && card_files(x) === 2, `${tag}: a file a shot: ${a.files} ${b.files} ${card_files(x)}`);
    ok(modes(a) === '4097' && modes(b) === '4097', `${tag}: one record request a shot, Mode 4097: ${modes(a)}; ${modes(b)}`);
    ok(!NAMES.some((n) => x.pl.stand_ins_in_use().includes(n)), `${tag}: neither ${NAMES.join(' nor ')}`);
    single = lumas(x)[1];
    if (process.env.DBG) console.log('flags', a.asked[0].shots, b.asked[0].shots, [1,2,3].map((i) => shot_flags(x, i).toString(16)));
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function pairSession() {
  const t = tester(), { ok } = t;
  if (single === null) { const c = await controlSession(); t.checks += c.checks; t.bad.push(...c.bad); }
  for (const auto of ON_LAB_MODEL ? [0, 1] : [0]) {
    const tag = `2 frames, Auto Gain ${auto ? 'on' : 'off'}`;
    let x = null;
    try {
      x = await open([[AUTO_GAIN, auto], [FRAMES, 2]]);
      const a = x.shot(), b = x.shot(), [combine, file] = b.asked;
      ok(a.files === 0 && a.asked.length === 0, `${tag}: the first shot: no record request, no file: ${a.files} (${modes(a)})`);
      ok(b.files === 1 && card_files(x) === 1, `${tag}: the second shot: one file: ${b.files} ${card_files(x)}`);
      ok(modes(b) === `${COMBINE.mode}, ${COMBINE.still}` && combine.shots[0] === file.shots[0] && !combine.shots.slice(1).includes(file.shots[0]) && combine.shots[1] !== combine.shots[2], `${tag}: Mode 4098 for a target of two shots, then Mode 4097 of the target: ${JSON.stringify(b.asked)}`);
      ok(combine.files === 0 && file.files === 0, `${tag}: no file before the Mode 4097 request: ${combine.files} ${file.files}`);
      const flags = () => combine.shots.map((id) => shot_flags(x, id));
      ok(flags().slice(1).every((f) => f === 0), `${tag}: the two frames' shots free after the combination: ${flags().map((f) => f.toString(16))}`);
      const [l] = lumas(x);
      ok(auto ? Math.abs(l - single) < 4 : l > single + 20, `${tag}: the file's mean luma ${l.toFixed(1)}, a single picture's ${single?.toFixed(1)}`);
      ok(NAMES.every((n) => x.pl.stand_ins_in_use().includes(n)), `${tag}: ${NAMES.join(', ')} in use`);
      if (!auto) {
        const c = x.shot(), target = flags()[0], d = x.shot();
        ok(target === 0, `${tag}: the combination's shot free after the next one: ${target.toString(16)}`);
        ok(c.files === 1 && d.files === 2 && card_files(x) === 2, `${tag}: the next pair: ${c.files}, then ${d.files} files`);
      }
    } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
    x?.pl.close_session();
  }
  return { checks: t.checks, bad: t.bad };
}

export async function viewSession() {
  const t = tester(), { ok } = t, BLACK = 16;
  for (const mutant of ON_LAB_MODEL ? [null, 'recview-unfilled'] : [null]) {
    const tag = `the rec view of 2 frames${mutant ? `, ${mutant}` : ''}`;
    let x = null, frame = null;
    try {
      x = await open([[AUTO_GAIN, 0], [FRAMES, 2]], true, { x_mutant: mutant }, (w, h, raw) => { frame = { w, h, raw: raw.slice() }; });
      const { pl, s, lab, ca } = x;
      // (through the player's inputs, so that each step's composite is published)
      const idle = (ms) => { for (let n = 0; n < ms; n += 50) { const m = pl.marks(); s.idle_slice(lab.lab_time() + 50e6); pl.after_lab_time(m); } };
      const key = (id, action) => {
        pl.apply({ type: 'key', id, action, seq: ++pl.input_seq, t_wall: pl.wall() });
        if (pl.phase === 'error' || pl.input_error) throw pl.error ?? new Error(pl.input_error);
      };
      // the mean Y of the composite's middle, a second into the shot's rec view (3 s)
      const luma = () => {
        const { w, h, raw } = frame, at = (v, k) => Math.round(v * k / 100);
        let sum = 0, n = 0;
        for (let y = at(h, 20); y < at(h, 80); y += 3) for (let i = at(w, 20); i < at(w, 80); i += 3, n++) sum += raw[4 * (y * w + i)];
        return sum / n;
      };
      const shot = () => {
        const drawn = ca.recview_images;
        key('s1', 'down'); idle(700); key('s2', 'down'); idle(300); key('s2', 'up'); key('s1', 'up'); idle(1000);
        const y = luma();
        idle(3500);
        return { y, drawn: ca.recview_images - drawn };
      };
      const a = shot(), b = shot(), seen = `${a.y.toFixed(1)}, then ${b.y.toFixed(1)}`;
      if (mutant) ok(a.y < BLACK && b.y < BLACK, `${tag}: black (control): the mean Y ${seen}`);
      else {
        ok(a.drawn === 1 && b.drawn === 1, `${tag}: an image drawn a shot: ${a.drawn}, ${b.drawn}`);
        ok(a.y > 100 && b.y > a.y + 20, `${tag}: the frame's picture, then the combination's, brighter: the mean Y ${seen}`);
      }
      ok(ca.images.length === 1, `${tag}: one file: ${ca.images.length}`);
    } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
    x?.pl.close_session();
  }
  return { checks: t.checks, bad: t.bad };
}

export async function overlaySession() {
  const t = tester(), { ok } = t, tag = 'the overlay after the first of 2 frames', TFT = 2, PLANC = 0x4E, IMG2PLANC = 0x624, IMG1 = 1, IMG2 = 2;
  let x = null;
  try {
    x = await open([[FRAMES, 2]]);
    const { lab, s, pl } = x, vsc = lab.vsc, bank = lab.sim.m.devices.vsc.ch[TFT].m;
    x.shot();
    x.idle(1500);                                                                // (the rec view, 3 s, is over)
    ok(vsc.bank(TFT).get('IMG2PLANC') === PLANC, `${tag}: IMG2 at the application's level: 0x${vsc.bank(TFT).get('IMG2PLANC')?.toString(16)}`);
    const compose = (view) => { vsc.set_view(TFT, view); try { return lab.compose('tft', false); } finally { vsc.set_view(TFT, 0x3F); } };
    const errs = (c) => c.errors.filter((e) => e.name !== 'PAL_UNWRITTEN').map((e) => e.name);
    const all = compose(0x3F), below = compose(IMG1), both = compose(IMG1 | IMG2);
    bank[IMG2PLANC / 4] = 0x100;                                                  // (IMG2's own pixels)
    const above = compose(IMG1 | IMG2);
    bank[IMG2PLANC / 4] = PLANC;
    ok(all.status === 'NONE' && !errs(all).length && (all.header.drawn & 3) === 3 && all.header.assumed & 0x200, `${tag}: composed, both image planes drawn: ${all.status} ${errs(all)} ${all.header.drawn} ${all.header.assumed}`);
    const want = below.words.map((b, i) => (above.words[i] === b ? null : levelBlend(above.words[i], b, PLANC / 2)));
    const differ = both.words.filter((w, i) => want[i] !== null && w !== want[i]).length, mixed = want.filter((w) => w !== null).length;
    ok(mixed > 100000 && differ === 0, `${tag}: ${mixed} pixels are the planes' at ${PLANC / 2} / 128: ${differ} are not`);
    ok(new Set(below.words).size > 100 && s.scene_covered() === null, `${tag}: the live view below it: ${new Set(below.words).size} colours`);
    ok(pl.stand_ins_in_use().includes('A-IMGLEVEL-1'), `${tag}: A-IMGLEVEL-1 in use`);
    lab.assume('A-IMGLEVEL-1', false, [TFT]);
    const off = compose(0x3F);
    lab.assume('A-IMGLEVEL-1', true, [TFT]);
    ok(errs(off).join() === 'PLANC_UNOBSERVED' && !(off.header.drawn & IMG2), `${tag}, without the assumption: refused: ${errs(off)}`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function aloneSession() {
  const t = tester(), { ok } = t, tag = '2 frames written without the menu';
  let x = null;
  try {
    x = await open([[FRAMES, 2]], false);
    const a = x.shot(), b = x.shot(), c = x.shot();
    ok(a.files === 1 && modes(a) === '4097', `${tag}: the first shot asked for as a picture (Mode 4097), its file: ${a.files} (${modes(a)})`);
    ok(b.files === 1 && b.asked.length === 0 && c.files === 2 && modes(c) === '4098, 4097', `${tag}: the next two make one: ${b.files} (${modes(b)}), ${c.files} (${modes(c)})`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function burstSession() {
  const t = tester(), { ok } = t;
  for (const drive of [40, 32]) {
    const tag = `2 frames in the drive ${drive}`;
    let x = null;
    try {
      x = await open([[FRAMES, 2]], true, {}, undefined, drive);
      const a = x.shot(), [combine, file] = a.asked;
      ok(x.lab.get(DRIVE) === drive && modes(a) === `${COMBINE.mode}, ${COMBINE.still}` && combine.shots[0] === file.shots[0], `${tag}: the two frames combined, then the file asked for: ${x.lab.get(DRIVE)} ${JSON.stringify(a.asked)}`);
      ok(a.asked.every((q) => q.files === 0) && a.files === 1 && card_files(x) === 1, `${tag}: no file of a frame's own, one of the two: ${a.asked.map((q) => q.files)}, ${a.files} ${card_files(x)}`);
    } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
    x?.pl.close_session();
  }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: multiUnits, control: controlSession, pair: pairSession, view: viewSession, alone: aloneSession, burst: burstSession, overlay: overlaySession }, which = process.argv[2] ?? 'all';
  if (which !== 'all' && !parts[which]) { console.error(`test_multiexp.mjs: ${which}: not units, pair, view, alone, burst, overlay or control`); process.exit(2); }
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    const r = await parts[k]();
    console.log(`Multiple Exposure on ${MODEL} ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
