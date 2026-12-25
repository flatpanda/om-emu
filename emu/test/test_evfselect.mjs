// The mode dial's ART and SCN selections in the EVF of the E144 family (docs/hle-gaps/4.2.md 4.2.17): the GUI has
// C3D's GPU draw into an IMG plane in format 3, which the EVF's scaler takes from 640 x 480 to 1024 x 768. The lab does
// not make the drawing (S-C3DREQ, src/lab/c3d.mjs), so the plane is transparent throughout and the screen composes
// without it (src/dev/vsccompose2.mjs; its units are test_vsc2img.mjs's)
//   evfSelectUnits    c3dTableEnd on synthetic images: a table of five commands a kind to 28 and to 48; controls: a
//                     fifth entry with a target of its own, another entry with the fifth's, a bound off the form, two
//                     tables (refused), none
//   evfSelectSession  (the process's model: E125, E130, E140, E144 and the family's others whose dial has ART or SCN)
//                     after a still, the mode dial round in the viewfinder: at each ART and SCN selection no frame is refused, a new
//                     frame is published, one IMG plane is in format 3 at the scaler's 0x11 and shows nothing, and the
//                     session names the missing drawing. The still pipe left bytes in the plane's memory (X, but on
//                     E130), which the START clears. Control: a pixel of alpha 1 in the plane's buffer is refused,
//                     RSZ_UNMODELLED at the plane's scaler, and the player keeps the frame before
//   node emu/test/test_evfselect.mjs [--units] [--session]       (OM_EMU_MODEL=E130, ... for the session)
import { c3dTableEnd } from '../src/lab/c3d.mjs';

const h = (x) => '0x' + (x >>> 0).toString(16);
const tester = (tag = '') => {
  const t = { checks: 0, bad: [], check: (cond, what) => { t.checks++; if (!cond) t.bad.push(tag + what); } };
  return t;
};

export function evfSelectUnits() {
  const t = tester(), { check } = t;
  const BASE = 0x60020020, NONE = 0x60020500;
  // the dispatcher at `at` with its bound n, its table at `table`; edit changes the entries
  const put = (b, at, table, n, edit = () => {}) => {
    b.set([0xA0, n, 0xC7, 0x05, 0xCC, 0x00, 0x04, 0x54, 0xFC, 0xDC], at);
    const dv = new DataView(b.buffer), T = Array.from({ length: n + 1 }, (_, k) => (k % 5 === 4 ? NONE : BASE + 0x100 + 8 * k));
    dv.setUint32(at + 10, BASE + table, true);
    b.set([0xF3, 0x80, 0xF0, 0xF4], at + 14);
    edit(T);
    T.forEach((x, k) => { if (table + 4 * k + 4 <= b.length) dv.setUint32(table + 4 * k, x, true); });
    return b;
  };
  const image = () => new Uint8Array(0x1000), end = (b) => { try { return c3dTableEnd(b, BASE); } catch (e) { return e.message; } };
  for (const n of [28, 48]) check(end(put(image(), 0x40, 0x200, n)) === n, `a table to ${n}: ${end(put(image(), 0x40, 0x200, n))}`);
  check(end(image()) === null, 'no table');
  check(end(put(image(), 0x40, 0x200, 28, (T) => { T[9] = BASE; })) === null, 'a fifth entry of its own');
  check(end(put(image(), 0x40, 0x200, 28, (T) => { T[7] = NONE; })) === null, "another entry with the fifth's target");
  check(end(put(image(), 0x40, 0x200, 27)) === null, 'a bound off the form');
  check(end(put(image(), 0x40, 0xFF0, 28)) === null, 'a table past the image');
  check(/2 jump tables/.test(end(put(put(image(), 0x40, 0x200, 28), 0x80, 0x400, 48))), 'two tables are refused');
  return { checks: t.checks, bad: t.bad };
}

const SELECT = /\/ID_ST_(ART_SELECT|SCN_TOP)_MODE_/, NAMES = { ART_SELECT: 'ART_FILTER', SCN_TOP: 'SCN_TOP' };
const RSZ = [0x104, 0x118, 0x130], POSITIONS = 13;

export async function evfSelectSession() {
  process.env.OM_EMU_CARD = 'off';
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const t = tester(`${MODEL}: `), { check } = t;
  const s = await openSession({ nvram: 'off', osdErrors: 'report', goOn: true });
  const seen = new Set();
  try {
    const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
    ['wait:1500', 's1', 's2', 'wait:2500', 's1', 'switch:eye=1', 'wait:300'].forEach(step);
    const pl = s.player, held = [];
    check(pl.session.camapp.images.length === 1, `a still: ${pl.session.camapp.images.length} files`);
    const c3d = pl.session.camapp.c3d, started = c3d.started.bind(c3d);
    c3d.started = (cmd, a0) => { const name = started(cmd, a0); if (name !== null) held.push(c3d.held); return name; };
    const lab = pl.session.lab, v = lab.sim.m.devices.vsc, c = v.ch[0].m;
    for (let k = 0; k < POSITIONS; k++) {
      const seq = pl.frame_seq, r = step('switch:mode_dial+1'), what = SELECT.exec(r.gui ?? '')?.[1];
      if (!what || seen.has(what)) continue;
      seen.add(what);
      check(!r.frame_error && pl.frame_seq > seq, `${what}: ${r.frame_error ?? 'no refusal'}, ${pl.frame_seq - seq} new frames`);
      const p = [0, 1, 2].filter((q) => c[0x30 / 4] & (0x20 >> q) && (c[(0x194 + 4 * q) / 4] >>> 20 & 15) === 3);
      check(p.length === 1 && c[RSZ[p[0]] / 4] === 0x11, `${what}: the planes in format 3 ${p}, scaler ${h(c[RSZ[p[0]] / 4])}`);
      const undrawn = pl.session.camapp.c3d.undrawn;
      check(undrawn.includes(NAMES[what]) && pl.stand_ins_in_use().includes('S-C3DREQ'), `${what}: the drawings asked for: ${undrawn}`);
      const compose = () => lab.compose('evf', false, true), base = c[(0x38 + 4 * p[0]) / 4] >>> 0;
      const clear = compose();
      check(!clear.errors.length && !(clear.header.drawn >>> p[0] & 1) && !(clear.header.skipped >>> p[0] & 1), `${what}: ${JSON.stringify(clear.errors)}`);
      const was = lab.sim.read(base, 1);
      lab.sim.write(base, Uint8Array.of(1));
      const dot = compose(), published = pl.frame_seq;
      pl.publish_frame();
      check(dot.errors.length === 1 && dot.errors[0].name === 'RSZ_UNMODELLED' && dot.errors[0].offset === RSZ[p[0]] && pl.frame_seq === published,
        `${what}, one pixel of alpha 1: ${JSON.stringify(dot.errors).slice(0, 300)}, ${pl.frame_seq - published} new frames`);
      lab.sim.write(base, was);
      pl.publish_frame();
      pl.take_frames_refused();                                  // (the control's, not the next step's)
    }
    check(held.length > 0 && held[0] !== null && (MODEL === 'E130' || held[0] > 0) && held.slice(1).every((n) => n === 0), `the bytes the STARTs cleared: ${held}`);
    check(seen.size > 0, 'the dial reached no ART or SCN selection');
  } catch (e) { t.bad.push(`${MODEL}: ${String(e.stack).slice(0, 600)}`); }
  finally { try { s.close(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad, seen: [...seen] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.slice(2);
  let bad = 0;
  for (const [flag, what, run] of [['--units', "C3D's commands", evfSelectUnits], ['--session', "the EVF's mode selections", evfSelectSession]]) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}${r.seen ? ` (${r.seen.join(', ')})` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
