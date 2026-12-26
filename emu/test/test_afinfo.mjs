// The AF maker-note fill 0x509b08f0 natively on TAKE_MAIN's still states (docs/hle-gaps/4.3.md 4.3.94), E143, E146 and
// E147, no ROM check beyond the session's own:
//   afInfoSession  a chart 3 m away, a picture in S-AF with the AF point in the centre and one with it moved. In each
//                  the fill runs once and returns with no error log of its own; the shot's record has the AF point in
//                  its two crop areas, on the fill's 320 x 240 grid (REC_IMAGE scales it to the picture), and the
//                  file's maker note the same point: CameraSettings 0x0305 (five rationals, the last four the point
//                  twice) and 0x030a (the 640 x 480 grid, then two frames, each about the point), 0x0302 {1, 64} and
//                  0x0301 {0, 65};
//                  FocusInfo 0x0332 is the size of FCS's log, 36472, and 0x0333 1. Then ten words poked at 0xa33b25fc
//                  as the fill starts come back as 0x0305. Then C-AF, whose fill takes the phase-detection branch
//                  (0x0301 {2, 68}, FocusInfo 0x0310 2), and MF (0x0301 {10, 16}, no AF point), by AF Mode in the Super
//                  Control Panel
//                  The control, the fill answered as before 4.3.94 (the full frame as crop areas, no AF field): the
//                  same checks fail and those tags read 0
// Run alone: node emu/test/test_afinfo.mjs (OM_EMU_MODEL for another body; exit 1 on a failure).
import { fileURLToPath } from 'node:url';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';

const CAMERA = 0x2020, FOCUS = 0x2050, LOG_SIZE = 36472, SAF = 0, CAF = 1, MF = 2, PANEL = ['ok', 'wait:300', 'down'], LEAVE = ['wait:500', 'ok', 'wait:500'];
const POKED = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// the one log that falls into the fill's time (X, E143): another task's, which runs while TAKE_MAIN waits for the copy
// of FCS's log; the same shot logs it with the fill answered too, about 0.1 s later (from 0x50534ec2)
const OTHER_TASK = 0x08010005;
// what moves the AF point: the joystick, on E147 the arrows (its UI_IN takes no multi-selector, test_monitorpos.mjs)
const MOVE = (model) => ['left', 'left', 'left', 'up', 'up'].map((k) => (model === 'E147' ? k : `js_${k}`));

// A file's maker note: tag -> numbers of the two IFDs CameraSettings and FocusInfo. The note's offsets count from its
// own start, its IFD follows the 16 bytes "OM SYSTEM" (NUL x 3) "II" and the version
function noteOf(b) {
  const n = readExif(b)?.exif?.get(0x927C);
  if (!n) return null;
  const dv = new DataView(n.buffer, n.byteOffset, n.length), WIDTH = { 3: 2, 4: 4, 5: 4, 8: 2, 9: 4, 10: 4, 13: 4 }, PER = { 5: 2, 10: 2 };
  const ifd = (at) => new Map(Array.from({ length: dv.getUint16(at, true) }, (_, k) => {
    const e = at + 2 + 12 * k, type = dv.getUint16(e + 2, true), w = WIDTH[type] ?? 1, count = dv.getUint32(e + 4, true) * (PER[type] ?? 1);
    const from = w * count > 4 ? dv.getUint32(e + 8, true) : e + 8;
    return [dv.getUint16(e, true), Array.from({ length: count }, (__, i) => (w === 4 ? dv.getUint32(from + 4 * i, true) : w === 2 ? dv.getUint16(from + 2 * i, true) : n[from + i]))];
  }));
  const main = ifd(16);
  return { camera: ifd(main.get(CAMERA)[0]), focus: ifd(main.get(FOCUS)[0]) };
}

export async function afInfoSession() {
  const { openSession } = await import('../host/session.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { runtime, disasm } = await import('../src/lab/hle.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const s = await openSession({ settle: 600 });
  const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
  try {
    const p = s.player.session, lab = p.lab, { af, crop } = p.storage.rec.fills.pic, WORDS = A(0xA33B25C8) + 0x34;
    const mode = () => step('setting:MODE_FOCUS').setting.value;
    let fills = [], entered = 0, returned = null, poke = null, control = false;
    // over the product's own hook, which decides whether the fill runs (take.mjs afinfo)
    lab.wrap(af, (own) => (h, r) => {
      const rec = r.a0 >>> 0, from = lab.kernel.errors.length;
      fills.push(rec);
      // (its one caller, takepic: the hook at the return is put in place once)
      const back = disasm(r.mdr >>> 0);
      entered = from;
      if (!lab.hooks.has(runtime(back))) lab.hook(back, (hle, q) => { returned = lab.kernel.errors.slice(entered).map(([c]) => c >>> 0); lab.passthrough(q); }, 'obs-test: the fill\'s return', true);
      if (control) {
        for (const at of crop) lab.sim.write(rec + at, Uint8Array.of(0, 0, 0, 0, 1, 0, 1, 0));
        return h.finish(r, {});
      }
      if (poke) lab.sim.write(WORDS, new Uint8Array(Uint32Array.from(poke).buffer));
      return own(h, r);
    }, 'test: the AF maker-note fill');
    // one picture: what the fill wrote and what the file has
    const shoot = () => {
      const errors = lab.kernel.errors.length, n = p.camapp.images.length;
      fills = []; returned = null;
      for (const t of ['s1:down', 'wait:700', 's2:down', 'wait:1000', 's2:up', 's1:up', 'wait:1200']) step(t);
      const images = p.camapp.images.slice(n), vol = openVolume((lba, k) => p.storage.card.read(lba, k)), path = images[0]?.file?.path;
      if (images.length !== 1 || fills.length !== 1) throw new Error(`${images.length} pictures and ${fills.length} runs of the fill, not one each`);
      const note = noteOf(vol.data(vol.find(path.split('\\').slice(1).join('/'))));
      const areas = crop.map((at) => { const b = lab.sim.read(fills[0] + at, 8); return Array.from({ length: 4 }, (_, k) => b[2 * k] | b[2 * k + 1] << 8); });
      return { areas, cam: (t) => note.camera.get(t) ?? [], foc: (t) => note.focus.get(t) ?? [], codes: returned };
    };
    // the checks of a picture with an AF point; each a name and whether it holds
    const read = (o, want) => {
      const [zx, zy, x, w, y, h, x2, w2, y2, h2] = o.cam(0x0305), g = o.cam(0x030A), centre = (k) => [g[k] + (g[k + 2] >> 1), g[k + 1] + (g[k + 3] >> 1)];
      const near = ([a, b]) => Math.abs(a - x) <= 1 && Math.abs(b - y) <= 1;
      return {
        kind: o.cam(0x0301).join() === want.kind && o.cam(0x0302).join() === '1,64',
        point: zx === 0 && zy === 0 && w === 640 && h === 480 && x > 0 && y > 0 && [x2, w2, y2, h2].join() === [x, w, y, h].join(),
        frames: g.slice(0, 2).join() === '640,480' && near(centre(2)) && near(centre(6)),
        crop: o.areas.every((a) => a.join() === [x >> 1, y >> 1, 320, 240].join()),
        log: o.foc(0x0332)[0] === LOG_SIZE && o.foc(0x0333)[0] === 1 && o.foc(0x0310)[0] === want.system,
        returns: o.codes?.every((c) => c === OTHER_TASK),
      };
    };
    const text = (o) => `areas ${o.areas.join(' / ')}; 0301 ${o.cam(0x301)}; 0302 ${o.cam(0x302)}; 0305 ${o.cam(0x305)}; 030a ${o.cam(0x30A)}; 0310 ${o.foc(0x310)}; 0332 ${o.foc(0x332)}; 0333 ${o.foc(0x333)}; errors in the fill ${o.codes?.map((c) => c.toString(16)) ?? 'not returned'}`;
    const check = (name, o, want) => { const got = read(o, want), fails = Object.keys(got).filter((k) => !got[k]); ok(!fails.length, `${name}: ${fails.join(', ')}: ${text(o)}`); };
    const S = { kind: '0,65', system: 0 };
    for (const t of ['scene:on', 'scene:preset=chart', 'wait:1000']) step(t);
    ok(mode() === SAF, `the start: MODE_FOCUS ${mode()}`);
    const centre = shoot();
    check('S-AF, the centre', centre, S);
    ok(centre.cam(0x305)[2] === 320 && centre.cam(0x305)[4] === 240, `the centre: 0305 ${centre.cam(0x305)}`);
    control = true;
    const c = shoot(), got = read(c, S);
    control = false;
    ok(['kind', 'point', 'frames', 'crop', 'log'].every((k) => !got[k]) && [0x301, 0x302, 0x305, 0x30A].every((t) => c.cam(t).every((v) => v === 0)) && [0x332, 0x333].every((t) => c.foc(t).every((v) => v === 0)), `the control passes or has AF fields: ${text(c)}`);
    for (const t of MOVE(MODEL)) { step(t); step('wait:100'); }
    const moved = shoot();
    check('S-AF, the AF point moved', moved, S);
    ok(moved.cam(0x305)[2] < 240 && moved.cam(0x305)[4] < 200, `three left and two up: 0305 ${moved.cam(0x305)}`);
    poke = POKED;
    const poked = shoot();
    poke = null;
    ok(poked.cam(0x305).join() === POKED.join(), `the ten words poked: 0305 ${poked.cam(0x305)}`);
    // AF Mode by the panel, on to C-AF and MF
    step('wait:500');
    for (const t of PANEL) step(t);
    const to = (want) => { for (let k = 0; k < 8 && mode() !== want; k++) { step('main_dial:+1'); step('wait:500'); } ok(mode() === want, `AF Mode: MODE_FOCUS ${mode()}, not ${want}`); };
    to(CAF);
    for (const t of LEAVE) step(t);
    check('C-AF', shoot(), { kind: '2,68', system: 2 });
    for (const t of ['ok', 'wait:500']) step(t);
    to(MF);
    for (const t of LEAVE) step(t);
    const mf = shoot();
    ok(mf.cam(0x301).join() === '10,16' && mf.cam(0x305).every((v) => v === 0) && mf.foc(0x332)[0] === LOG_SIZE && mf.codes?.every((c) => c === OTHER_TASK), `MF: ${text(mf)}`);
    const used = s.player.stand_ins_in_use();
    ok(!used.includes('S-AFMKNT'), `S-AFMKNT listed: ${used.filter((x) => /AF/.test(x)).join(' ')}`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const r = await afInfoSession();
  console.log(`the AF maker-note fill natively: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
