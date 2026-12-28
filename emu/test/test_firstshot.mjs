// The first shot of a session on the TGs (src/lab/camapp.mjs H-DEFERHOLD; docs/model-survey.md findings 22 and 179):
//   firstshotUnits    (firmware-free) DeferHold's rule: an event that comes DEFER_PASSES times in a row from one caller
//                     goes on, the next is held, and it is given back once, at the next post without an event from the
//                     same caller; another event, another parameter or another caller between starts the count again,
//                     and so does that caller's post without an event
//   firstshotSession  (firmware) on the body of OM_EMU_MODEL (E145 by default), a session for each order of keys as the
//                     first shot: S2 alone, S2 inside a held S1, OK and S2, and S2 after 1500 ms. Each puts one file on
//                     the card (read by refs/volume.mjs) and PLAY then shows it. On E145 the date prompt closes in the
//                     shot, the application defers the GUI's event 19 and the hold is used and listed; E129, a TG-5
//                     whose start shows the prompt too, needs none. Negative control (the mutant no-deferhold): E145's
//                     S2 runs to the settle's limit, E129's shot is the same
//   node emu/test/test_firstshot.mjs [--units] [--session]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E145';

export const FIRSTSHOT_BODIES = ['E145', 'E129'];
const J = JSON.stringify;
const PLAYING = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE';
// the orders, and whether E145's application defers in them
const ORDERS = [['s2', true], ['s1:down s2 s1:up', true], ['ok s2', true], ['1500 s2', null]];

export async function firstshotUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { DeferHold } = await import('../src/lab/camapp.mjs');
  const FROM = 0x1000, OTHER = 0x2000, EV = 0x04000013;
  const spin = (d, n, from = FROM, event = EV, param = 1) => { let last = null; for (let i = 0; i < n; i++) last = d.post(from, event, param); return J(last); };
  let d = new DeferHold();
  ok(spin(d, 100) === J([EV, 1]) && d.held === null, 'a hundred passes go on');
  ok(J(d.post(FROM, 0, 0)) === J([0, 0]) && d.holds === 0, 'a post without an event gives nothing back with none held');
  ok(spin(d, 100) === J([EV, 1]) && d.holds === 0, 'and ends the row: a hundred more go on');
  ok(spin(d, 1) === J([0, 1]) && d.holds === 1 && d.held.event === EV, 'the next is held');
  ok(J(d.post(OTHER, 0, 0)) === J([0, 0]) && d.held !== null, 'another caller\'s post does not give it back');
  ok(J(d.post(FROM, 5, 6)) === J([5, 6]) && d.held !== null, 'nor does a pass with an event of its own, which goes on');
  ok(J(d.post(FROM, 0, 9)) === J([EV, 1]) && d.held === null, 'the caller\'s next post without one gives it back');
  ok(J(d.post(FROM, 0, 9)) === J([0, 9]), 'once');
  ok(spin(d, 100) === J([EV, 1]) && spin(d, 1) === J([0, 1]) && d.holds === 2, 'the count starts again after it');
  ok(spin(d, 101) === J([0, 1]) && d.holds === 3 && d.list.length === 2, 'a second one deferred meanwhile is held too');
  ok([0, 0].every(() => J(d.post(FROM, 0, 9)) === J([EV, 1])) && d.held === null && J(d.post(FROM, 0, 9)) === J([0, 9]) && d.given === d.holds, 'each given back at a post of its own');
  for (const [what, ...post] of [['event', FROM, 7, 1], ['parameter', FROM, EV, 2], ['caller', OTHER, EV, 1]]) {
    d = new DeferHold();
    spin(d, 99); d.post(...post);
    ok(spin(d, 100) === J([EV, 1]) && d.holds === 0, `another ${what} between starts the count again`);
  }
  return { checks, bad };
}

async function run(order, mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  const r = {};
  try {
    pl.open_session();
    const s = pl.session, cam = s.camapp;
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    const edge = (k, a, ms) => { s.key(k, a); cam.pump(); idle(ms); };
    const press = (k) => { edge(k, 'down', 100); edge(k, 'up', 600); };
    const files = () => {
      const v = openVolume((lba, n) => s.storage.card.read(lba, n)), dcim = v.find('DCIM');
      return dcim ? v.list(dcim).filter((d) => d.dir && /^1/.test(d.name)).flatMap((d) => v.list(d)).filter((f) => /\.JPG$/.test(f.name)).length : 0;
    };
    for (const step of order.split(' ')) {
      const [k, a] = step.split(':');
      if (/^\d+$/.test(step)) idle(+step); else if (a) edge(k, a, 100); else press(k);
    }
    idle(1000);
    r.files = files();
    press('play');
    r.state = s.lab.state_names.get(s.lab.state());
    r.holds = cam.defer?.holds ?? null;
    r.held = !!cam.defer?.held;
    r.used = pl.stand_ins_in_use().includes('H-DEFERHOLD');
  } catch (e) { r.error = e.message.slice(0, 300); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function firstshotSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const defers = MODEL === 'E145';
  for (const [order, held] of defers ? ORDERS : ORDERS.slice(0, 2)) {
    const r = await run(order), what = `${MODEL}, ${order} as the first shot: ${J(r)}`;
    ok(!r.error && r.files === 1, `${what}: one file on the card`);
    ok(r.state === PLAYING, `${what}: PLAY shows it`);
    ok(r.held === false && (defers ? held === null || r.holds > 0 : r.holds === 0) && r.used === r.holds > 0, `${what}: the hold ${defers ? 'used, ended and listed' : 'not used'}`);
  }
  const m = await run('s2', 'no-deferhold');
  if (defers) ok(/START_SHOOTING_PICTURE: more than \d+ stub calls/.test(m.error ?? ''), `${MODEL}, the mutant no-deferhold: the deferral runs to the settle's limit: ${J(m)}`);
  else ok(m.files === 1 && m.state === PLAYING && m.holds === null, `${MODEL}, the mutant no-deferhold: the same shot: ${J(m)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  for (const [flag, name, fn] of [['--units', 'the application\'s deferral, units', firstshotUnits], ['--session', 'the first shot', firstshotSession]]) {
    if (!all && !argv.includes(flag)) continue;
    const u = await fn();
    console.log(`${name}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
