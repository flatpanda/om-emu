// The lens's state at a capture (src/lab/camapp.mjs LENS_SNAPSHOT, lens_snapshot; src/lab/lensmcu.mjs state): TAKE's lens
// fill takes a picture's focal length from the lens driver's capture snapshot, which the driver fills from the answer to
// one state frame of the capture (c1 80 [00 02]). Until 2026-12-24 the lab never asked for it, and every picture of a
// native lens, and of S-LENS on the same bodies, had the wide end's FocalLength.
//   lenssnapUnits    (firmware-free) S-LENSMCU's answer to the capture's frame is its answer to the poll's, field by field,
//                    at both ends of the 12-50; another second parameter is refused by its name
//   lenssnapSession  (firmware, the body of OM_EMU_MODEL: E143 by default, E146, E147, E118) pictures by S1 and S2, each file's
//                    Exif read back with refs/exif.mjs: with the 12-50 on the native lens at 25, 50 and 12 mm the
//                    FocalLength is the zoom step's, the snapshot was asked for once a picture, and asking logged
//                    no error that the same three pictures have not without it; the same at 50 mm with S-LENS (its copy),
//                    and with the default lens at the scene's 25 mm; the control (the mutant no-lenssnap): at each of the
//                    three the file says 12
//   node emu/test/test_lenssnap.mjs [--units]     (OM_EMU_MODEL=E143 | E146 | E147 | E118)
import { LensMcu } from '../src/lab/lensmcu.mjs';
import { lensOf } from '../src/lab/lenses.mjs';

const J = JSON.stringify, ZOOM = 'olympus-12-50-3.5-6.3', FOCAL_TAG = 0x920A;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export function lenssnapUnits() {
  const t = tester(), { ok } = t, m = new LensMcu(lensOf(ZOOM));
  const ask = (p2) => m.frame({ cls: 0xc1, code: 0x80, p1: 0, p2, tx: [], mode: 0, count: 0, dma: false });
  for (const mm of [12, 50]) {
    m.setFocal(mm);
    const poll = ask(6), shot = ask(2);
    ok(J([...shot]) === J([...poll]) && shot[4] === m.zoom && m.focal() === mm, `${mm} mm: the capture's answer ${J([...shot])}, the poll's ${J([...poll])}, the zoom step ${m.zoom}`);
  }
  let e = null;
  try { ask(4); } catch (x) { e = x; }
  ok(/\[00 04\] is not decoded/.test(e?.message ?? ''), `[00 04] is refused by its name: ${e?.message ?? 'taken'}`);
  return t;
}

// the pictures of a session with the lens option and model, one a focal length (null: the scene's own): [FocalLength of
// each file, the capture's state frames seen, the error]
async function shoot(env, focals, mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', debug_api: true, no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...env });
  const r = { focal: [], asked: 0, logged: [] };
  try {
    pl.open_session();
    let seq = 0;
    // (by the player's own input, which plans after it: the plan moves the native lens to the scene's focal length)
    const run = (inp) => { pl.apply({ ...inp, seq: ++seq, t_wall: 0 }); if (pl.error || pl.input_error) throw pl.error ?? new Error(pl.input_error); };
    const wait = (ms) => run({ type: 'token', token: `WAIT:${ms}` }), key = (id, action) => run({ type: 'key', id, action });
    const s = pl.session, ca = s.camapp;
    // (E118's driver has an entry of its own for it, whose frame is the poll's: the entry's runs are counted)
    const own = MODEL_INFO.lens_driver?.snapshot;
    if (s.lens && own) s.lab.observe(own, () => { r.asked += 1; }, 'test-lenssnap');
    else if (s.lens) { const f = s.lens.mcu.frame.bind(s.lens.mcu); s.lens.mcu.frame = (x) => { if (x.cls === 0xc1 && x.code === 0x80 && x.p2 === 2) r.asked += 1; return f(x); }; }
    r.native = !!s.lens;
    r.fills = !!s.storage?.rec?.fills;
    wait(500);
    for (const mm of focals) {
      run({ type: 'scene', change: mm === null ? { ev: 11 } : { focal_mm: mm } });
      wait(300);
      const n = ca.images.length, e0 = s.lab.kernel.errors.length;
      key('s1', 'down'); wait(300); key('s2', 'down'); wait(700); key('s2', 'up'); key('s1', 'up'); wait(500);
      key('s1', 'down'); wait(300); key('s1', 'up');                                // (the application frees the shot)
      if (ca.images.length !== n + 1) throw new Error(`${mm} mm: ${ca.images.length - n} pictures, want 1`);
      const v = openVolume((lba, k) => s.storage.card.read(lba, k)), e = v.find(ca.images[n].file.path.split('\\').slice(1).join('/'));
      r.fills ||= s.storage.rec.take_fill_runs > 0;                                  // (the E118 family's, take_fills_old)
      r.focal.push(readExif(v.data(e)).exif?.get(FOCAL_TAG) ?? null);
      r.logged.push([...new Set(s.lab.kernel.errors.slice(e0).map(([c]) => (c >>> 0).toString(16)))].sort());
    }
  } catch (e) { r.error = String(e?.message ?? e).slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function lenssnapSession() {
  const t = tester(), { ok } = t, { MODEL } = await import('../src/fw/model.mjs');
  const want = (list) => J(list.map((mm) => [mm, 1]));
  const a = await shoot({ lens: 'native', lens_model: ZOOM }, [25, 50, 12]);
  ok(!a.error && a.native && a.fills && J(a.focal) === want([25, 50, 12]) && a.asked === 3, `${MODEL}: the 12-50 at 25, 50 and 12 mm: FocalLength ${J(a.focal)}, ${a.asked} frames for the snapshot, ${a.error ?? ''}`);
  const c = await shoot({ lens: 'native', lens_model: ZOOM }, [25, 50, 12], 'no-lenssnap');
  ok(!c.error && J(c.focal) === want([12, 12, 12]) && c.asked === 0, `${MODEL}: the control, no snapshot: at 25, 50 and 12 mm FocalLength ${J(c.focal)}, ${c.asked} frames for it, ${c.error ?? ''}`);
  ok(a.logged.length === 3 && c.logged.length === 3 && J(a.logged) === J(c.logged), `${MODEL}: the snapshot logs no error of its own: the three pictures' ${J(a.logged)}, without it ${J(c.logged)}`);
  const b = await shoot({ lens: 'stand-in', lens_model: ZOOM }, [50]);
  ok(!b.error && !b.native && J(b.focal) === want([50]), `${MODEL}: S-LENS at 50 mm: FocalLength ${J(b.focal)}, ${b.error ?? ''}`);
  const d = await shoot({ lens: 'native', lens_model: '' }, [null]);
  ok(!d.error && J(d.focal) === want([25]), `${MODEL}: the default lens at the scene's 25 mm: FocalLength ${J(d.focal)}, ${d.error ?? ''}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = lenssnapUnits(), s = process.argv.includes('--units') ? tester() : await lenssnapSession();
  console.log(`the lens at a capture (${process.env.OM_EMU_MODEL ?? 'E143'}): units ${u.checks - u.bad.length}/${u.checks}; in play ${s.checks - s.bad.length}/${s.checks}`);
  [...u.bad, ...s.bad].forEach((x) => console.log('  ', x));
  process.exit(u.bad.length + s.bad.length ? 1 : 0);
}
