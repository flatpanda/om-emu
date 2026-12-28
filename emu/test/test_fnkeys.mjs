// The body's Fn-type buttons (src/lab/play.mjs CONTROLS iso .. front2): each press reaches the camera application's
// button mapping, whose value-to-function step (0x5104be42) reads the button's setting value, and the buttons with a
// screen of their own open it:
//   fnKeySessions  one session (on a fresh S-NVRAM file, so no date prompt): ISO opens the ISO bar (GUI 0x0414), Drive
//                  and AF/metering open SETVAL (0x0202), each closed by a half press; +/- opens SETVAL too with the
//                  native lens on the mount (E143's default; with S-LENS, which leaves the application without a lens,
//                  it leaves the shooting screen); AF-ON, |o| and the two front buttons leave the shooting screen; AEL/AFL
//                  and BKT are refused as not wired. |o|'s value is its function property 1256 as the store holds it:
//                  678 (MODE_SELF_SHOT) follows the start's monitor position (X): at the normal start (A-MONPINS-2,
//                  E143's default since 2026-12-13, docs/hle-gaps/4.7.md 4.7.24) it reads 0 and 1256 keeps its
//                  default 452; at the selfie start (the mutant monpins-selfie) under control camapp 3 the components
//                  set 678 to 1 (task 57, through the HLS setter 0x50ab4f90 and the setter 0x503c6511) and 678's rule
//                  writes 1256 = 3200 (no function) and 19 = 30
//                  (docs/hle-gaps/4.3.md 4.3.26 has the same for the arrow keys' 50..53)
//   node emu/test/test_fnkeys.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const J = path.resolve(new URL('..', import.meta.url).pathname);
const VALUE_TO_FUNCTION = 0x5104BE42, RAW_GET = 0x503EE3BF;
// |o|'s function property, the property whose rule writes it, and the rule's value: no function
const LVKEY_FUNCTION = 1256, LVKEY_RULE = 678, NO_FUNCTION = 3200, LVKEY_DEFAULT = 452;
// [control, the button setting's default value (|o|: the store's, read at the start), the GUI state the press leaves]
const KEYS = [['iso', 6, 0x0414], ['exp', 3341, 0x0202], ['drive', 3412, 0x0202], ['afmeter', 3413, 0x0202],
  ['afon', 69, 0x0108], ['lvkey', 452, 0x0108], ['front1', 84, 0x0108], ['front2', 106, 0x0108]];

export async function fnKeySessions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const out = path.join(J, 'out/test-fnkeys');
  fs.rmSync(out, { recursive: true, force: true });
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000, nvram: fileNvram(path.join(out, 'nvram.json')) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  s.idle_slice(lab.lab_time() + 1500e6);
  const values = [];
  lab.observe(VALUE_TO_FUNCTION, (L, r) => values.push(r.d0 >>> 0), 'T-FNVALUE');
  const press = (k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 1200e6); };
  const gui = () => `0x${lab.state().toString(16)}`;
  ok(lab.state() === 0x0108, `the session starts on the shooting screen: GUI ${gui()}`);
  ok(Boolean(s.lens), 'the lens on the mount is not native, E143\'s default');
  if (!s.lens) return { checks, bad };                                                       // (+/- opens nothing then)
  const raw = (id) => lab.call(RAW_GET, { d0: id }, null, null, 200000).d0 >>> 0;
  const lv = raw(LVKEY_FUNCTION), rule = raw(LVKEY_RULE);
  // (the normal start's: 678 at 0, so its rule leaves 1256 at its default; NO_FUNCTION and 1 at the selfie start)
  ok(lv === LVKEY_DEFAULT && rule === 0, `|o|'s property ${LVKEY_FUNCTION} ${lv} (want ${LVKEY_DEFAULT}; ${NO_FUNCTION} at the selfie start), ${LVKEY_RULE} ${rule} (want 0)`);
  for (const [k, def, want] of KEYS) {
    const value = k === 'lvkey' ? lv : def;
    values.length = 0;
    press(k);
    ok(values.includes(value), `${k}: the mapping reads ${value}: ${JSON.stringify([...new Set(values)])}`);
    ok(lab.state() === want, `${k}: GUI ${gui()}, want 0x${want.toString(16)}`);
    if (lab.state() !== 0x0108) { press('s1'); ok(lab.state() === 0x0108, `${k}: a half press closes it: GUI ${gui()}`); }
  }
  for (const k of ['ael', 'bkt']) {
    let e = null;
    try { s.key(k, 'down'); } catch (x) { e = x; }
    ok(/: not wired \(/.test(e?.message ?? ''), `${k} is refused as not wired: ${e?.message ?? 'accepted'}`);
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await fnKeySessions();
  console.log(`Fn-type buttons: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
