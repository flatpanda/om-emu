// The tilt in a session's status (firmware E143), which the page's tilt sliders show (web/ui.mjs showTilt): none while the
// camera is level, the input's roll and pitch after a tilt, those still after a refused one, none after a restart and
// after a power off and on.
//   node emu/test/test_tiltstatus.mjs
import { openSession } from '../host/session.mjs';

export async function tiltStatus() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const ses = await openSession({ card: false }), pl = ses.player;
  try {
    const tilt = () => { pl.publish_status(); return JSON.stringify(pl.status_doc.tilt); };
    const step = (t) => { const r = ses.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); };
    const control = (...inputs) => { for (const i of inputs) pl.control({ type: 'control', ...i }); return pl.phase; };
    ok(tilt() === undefined, `at the start: ${tilt()}`);
    step('tilt:roll=30,pitch=-7.5');
    ok(tilt() === '[30,-7.5]', `after a tilt: ${tilt()}`);
    let why = null;
    try { pl.session.tilt_input(181, 0); } catch (e) { why = e.message; }
    ok(/within 180/.test(why ?? '') && tilt() === '[30,-7.5]', `after a refused one: ${tilt()} (${why})`);
    ok(control({ op: 'restart' }) === 'running' && tilt() === undefined && pl.session.acc.tilt.every((v) => v === 0), `after a restart: ${pl.phase}, ${tilt()}`);
    pl.session.tilt_input(30, 0);
    ok(tilt() === '[30,0]', `after a tilt there: ${tilt()}`);
    ok(control({ op: 'power', value: 0 }) === 'off' && tilt() === undefined && control({ op: 'power', value: 1 }) === 'running' && tilt() === undefined, `after a power off and on: ${pl.phase}, ${tilt()}`);
  } catch (e) { ok(false, `${e.stack || e}`.slice(0, 500)); } finally { ses.close?.(); }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await tiltStatus();
  console.log(`the tilt in the status: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
