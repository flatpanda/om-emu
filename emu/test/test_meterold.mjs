// S-METER on a body with the older metering job (fact ae_meter_old; src/lab/camapp.mjs; docs/model-survey.md, finding 222),
// on the body of OM_EMU_MODEL, before scenes of the test's own (bin/test.mjs runs E144, E139, E130, E118 and E145, each in a
// process of its own; it runs on each of the 16):
//   the modes         the grid's middle 4 x 4 cells 3 EV above the rest, and 3 EV below. The spot sees them alone. The
//                     centre-weighted plan gives them 17 % where a plain average has 5 %. ESP has the same weights (X, cell
//                     by cell) and raises the BV with the contrast: it lies above the centre-weighted plan with both
//                     charts, by 16 and 20 of 256, and on it where the two lights are 1 EV apart. On E129, E132 and E145
//                     metering 0 takes the inner zone, 54 % of it the middle, so it lies between the spot and ESP
//   the light         changed with no input in each mode: another plan within 300 ms
//   S1                held while the light changes, by itself and by an input: the plan stays in each mode, and follows
//                     once S1 is up, and the session names A-AELOCKOLD. Control: no-aelock plans under S1
//   the spot          the upper right quarter 2 EV brighter: with the AF target in the middle a quarter of the spot's logs
//                     sees it; moved there, all of it; in a dark quarter none. With the area at "all targets" or the link
//                     off it stays in the middle, and a place of the user interface goes before the target. Control:
//                     meter-centrespot. On E120, E129, E132 and E145 it stays in the middle whatever the settings say
//   a movie           18 x 14 cells of the read-out the resolution takes, the first and the last row spread over the
//                     table's 18: a bright top row is in its rows 0 to 2; an even scene is metered to its BV, also
//                     while it records, where S1 does not hold. Each plan read here is metered anew. Control:
//                     meter-stillgrid has the row elsewhere
//   node emu/test/test_meterold.mjs      (OM_METER_SHOW=1 prints what was read)
import zlib from 'node:zlib';

const J = JSON.stringify, METERING = 0x80A1, LINKS = [0x9681, 0xF931, 0xF941], AREA = 0x84D1, POINT = 0x88B2, SIZE = 0xF031, LEVEL = 1792;
const MODES = { spot: 1, centre: 0, esp: 2 };
// the keys that take the AF target into the bright quarter and from there into a dark one, on three bodies; elsewhere the
// properties the AF area's screen writes are written by hand: a point of 11 x 11, on E122 of 9 x 9. E118 starts with all
// targets on, where `left` takes the rightmost one. On E144 and E139 `left` opens the AF area's screen; `right` alone is
// another setting's key
const LATER = [['left', ...new Array(5).fill('right'), 'up', 'up', 'up'], new Array(7).fill('left')];
const KEYS = { E144: LATER, E139: LATER,
  E118: [['left', 'up', 'up', 'left'], new Array(6).fill('left')] };
const NINE = { middle: 40, bright: 2 * 9 + 7, dark: 2 * 9 + 1 }, ELEVEN = { middle: 60, bright: 2 * 11 + 8, dark: 2 * 11 + 2 };
const UNLINKED = ['E120', 'E129', 'E132', 'E145'], INNER = ['E129', 'E132', 'E145'];
// the read-outs of 14 rows (D, each body's row functions; the sensor behind them), and the capture modes
const LATE = { grids: [[2296, 1326], [4088, 2348], [5192, 2800]], full: [5208, 3912], modes: [4, 6, 7] }, TG = { grids: [[1894, 1080], [3788, 2156]], full: [4016, 3016], modes: [1, 2] };
const EM10 = { grids: [[2312, 1330], [4088, 2348]], full: [4624, 3472], modes: [4, 6] }, EM5 = { grids: [[1952, 1104]], full: [4624, 3472], modes: [3] };
const READOUTS = { E118: EM5, E120: EM5, E122: { grids: [[1926, 1126]], full: [5200, 3904], modes: [3] }, E130: EM10, E133: EM10, E129: TG, E132: TG, E145: TG,
  E140: { ...LATE, full: [5200, 3904], modes: [4, 6, 14] }, E142: { ...LATE, full: [5200, 3904], modes: [4, 6, 14] } };

export async function meterOldSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const M = FACTS[MODEL].ae_meter_old, linked = !UNLINKED.includes(MODEL), R = READOUTS[MODEL] ?? LATE, P = M.linear ? NINE : ELEVEN;
  const field = (n) => { const step = 2 * R.grids[n][0] <= R.full[0] ? 2 : 1; return R.grids[n].map((v, i) => v * step / R.full[i]); };
  const open = (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, cam = s.camapp, call = lab.call.bind(lab), tables = [];
    let seq = 0;
    // the job's table of BVs, 18 rows of 18 halfwords, at the first of its record's pointers
    lab.call = (fn, ...rest) => {
      const r = call(fn, ...rest);
      if (fn === M.job) { const d = new DataView(Uint8Array.from(lab.sim.read(lab.sim.u32(M.record + M.grids), 648)).buffer); tables.push(Array.from({ length: 324 }, (_, i) => d.getInt16(2 * i, true))); }
      return r;
    };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); if (pl.input_error) throw new Error(`${MODEL}: ${J(inp)}: ${pl.input_error}`); idle(ms); };
    const key = (id, action, ms) => input({ type: 'key', id, action }, ms), press = (id, ms = 500) => { key(id, 'down', 150); key(id, 'up', ms); };
    const set = (id, v, n = 0) => call(A(0x5004188B), { d0: id, d1: n, a0: 0, a1: v }, null, null, 2000000), get = (id, n = 0) => call(A(0x500417DA), { d0: id, d1: n, a0: 0 }, null, null, 2000000).d0;
    const plan = (ev = 12) => { input({ type: 'scene', change: { ev } }, 50); return cam.plan.bv; };
    // a wall of the test's pattern: f(x, y) the light, 1 the scene's level, at fractions of the frame from its middle, y down
    const wall = (f) => {
      const [w, h] = s.lv_frame(), width = () => (s.scene.lens.mount?.sensor_mm ?? [17.4])[0] * 3 / s.scene.lens.focal_mm;
      SC.PATTERNS.meterold = (X, Y, o) => { o[0] = o[1] = o[2] = 0.18 * f(X / width(), -Y / width() * w / h); o[3] = 1; };
      s.scene.layers = [{ name: 'background', depth_m: 3, speed: 0, x_m: 0, pattern: 'meterold' }];
      SC.touchScene(s.scene);
    };
    const until = (f, what) => { for (let i = 0; i < 60 && !f(); i++) idle(100); if (!f()) throw new Error(`${MODEL}: ${what} did not come in 6 s: ${lab.state_names.get(lab.state())}`); };
    idle(2000);
    // the prompt the TGs start with, answered as bin/modelcheck.mjs START_PROMPT does
    if (!cam.exposes()) for (const id of MODEL === 'E132' ? new Array(5).fill(['up', 'ok']).flat() : ['menu']) press(id, 1500);
    input({ type: 'scene', change: { preset: 'grey', ev: 12, meter: 'frame' } }, 50);
    return { pl, s, lab, cam, idle, until, input, key, press, set, get, plan, wall, tables };
  };
  const SIDE = 2 / 18 * 0.94;                          // two of the still grid's 18 cells, which cover 94 % of the frame
  const middle = (inside, around) => (x, y) => (Math.abs(x) < SIDE && Math.abs(y) < SIDE ? inside : around), quarter = (x, y) => (x > 0 && y < 0 ? 4 : 1);
  const near = (v, want, by = 4) => Math.abs(v - want) <= by, show = {};

  // the modes, the light and S1
  {
    const r = open(), { cam, s } = r, order = {}, light = {}, hold = {};
    const before = r.pl.stand_ins_in_use().includes('A-AELOCKOLD');
    for (const [name, f] of [['bright', middle(4, 0.5)], ['dark', middle(0.5, 4)], ['low', middle(2 ** 0.5, 2 ** -0.5)]]) { r.wall(f); order[name] = Object.fromEntries(Object.entries(MODES).map(([n, v]) => { r.set(METERING, v); return [n, r.plan()]; })); }
    r.wall(middle(4, 0.5));
    for (const [n, v] of Object.entries(MODES)) {
      r.set(METERING, v);
      const at12 = r.plan(12), at9 = r.plan(9);
      r.plan(12);
      s.scene = { ...s.scene, ev: 9 };                 // no input comes after it
      r.idle(300);
      light[n] = [at12, at9, cam.plan.bv];
      r.plan(12);
      r.key('s1', 'down', 1000);
      const down = cam.plan.bv;
      s.scene = { ...s.scene, ev: 9 };
      r.idle(600);
      const alone = cam.plan.bv, input = r.plan(9);
      r.key('s1', 'up', 1000);
      hold[n] = [down, alone, input, cam.plan.bv];
    }
    const phase = r.pl.phase, named = r.pl.stand_ins_in_use().includes('A-AELOCKOLD');
    r.pl.close_session();
    const c = open('no-aelock');
    c.wall(middle(4, 0.5));
    c.plan(12); c.key('s1', 'down', 1000);
    const under = [c.cam.plan.bv, c.plan(9)];
    c.pl.close_session();
    Object.assign(show, { order, light, hold, under });
    ok(phase === 'running', `${MODEL}: the session runs: ${phase}`);
    ok(near(order.bright.spot, LEVEL + 512) && near(order.dark.spot, LEVEL - 256), `${MODEL}: the spot sees the middle alone, ${LEVEL + 512} and ${LEVEL - 256}: ${J(order)}`);
    // how much of the way from the rest's BV to the middle's a plan goes
    const share = (k, n) => { const [a, b] = k === 'bright' ? [LEVEL - 256, LEVEL + 512] : [LEVEL + 512, LEVEL - 256]; return (order[k][n] - a) / (b - a); };
    const shares = ['bright', 'dark'].map((k) => share(k, 'centre')), want = INNER.includes(MODEL) ? 0.539 : 0.173;
    ok(shares.every((v) => Math.abs(v - want) < 0.01), `${MODEL}: metering 0 gives the middle ${want} of the weight: ${shares}`);
    const [b, d, l] = [order.bright, order.dark, order.low];
    if (INNER.includes(MODEL)) ok(b.spot > b.centre + 50 && b.centre > b.esp + 50 && d.spot < d.centre - 50 && d.centre < d.esp - 50, `${MODEL}: the inner zone between the spot and ESP: ${J(order)}`);
    else {
      ok(b.spot > b.esp + 50 && b.esp > b.centre + 10 && d.spot < d.centre - 50 && d.centre < d.esp - 10, `${MODEL}: 3 EV of contrast: ESP above the centre-weighted plan with both charts, the spot beyond: ${J(order)}`);
      ok(l.spot > l.esp + 50 && Math.abs(l.esp - l.centre) <= 2, `${MODEL}: 1 EV of contrast: ESP on the centre-weighted plan: ${J(order)}`);
    }
    ok(Object.values(light).every(([a, b, now]) => a - b > 600 && now === b), `${MODEL}: in each mode the plan follows the light with no input: ${J(light)}`);
    ok(Object.entries(hold).every(([n, [down, alone, input, up]]) => down === light[n][0] && alone === down && input === down && up === light[n][1]), `${MODEL}: S1 holds the plan in each mode, and lets it go: ${J(hold)}`);
    ok(!before && named, `${MODEL}: the session names A-AELOCKOLD once S1 has held: ${before}, ${named}`);
    ok(under[0] - under[1] > 600, `${MODEL}, the control no-aelock: the plan follows under S1: ${J(under)}`);
  }

  // the spot at the AF target
  {
    const run = (mutant) => {
      const r = open(mutant), { cam, lab } = r, got = {}, see = (name) => { got[name] = [r.plan(), cam.meter_place()]; };
      const to = (name, keys) => { if (KEYS[MODEL]) keys.forEach((k) => r.press(k)); else { r.set(AREA, 0); r.set(POINT, P[name]); } see(name); };
      r.wall(quarter);
      r.set(METERING, MODES.spot);
      LINKS.forEach((id) => r.set(id, 1));
      const area = r.get(AREA) & 0xFF;
      r.set(AREA, 2); see('all'); r.set(AREA, 0); see('middle'); r.set(AREA, area);
      to('bright', KEYS[MODEL]?.[0]);
      got.set = [r.get(AREA), r.get(POINT)];
      LINKS.forEach((id) => r.set(id, 0)); see('unlinked'); LINKS.forEach((id) => r.set(id, 1));
      to('dark', KEYS[MODEL]?.[1]);
      if (KEYS[MODEL]) { r.press('ok'); see('closed'); }
      if (M.place.user !== null) {
        const was = Uint8Array.from(lab.sim.read(M.place.user, 8));
        lab.sim.write(M.place.user, Uint8Array.of(1, 0, 50, 0, 0xCE, 0xFF, 0, 0)); see('user');
        lab.sim.write(M.place.user, was); see('again');
        got.kept = was.every((v) => v === 0);
      }
      r.pl.close_session();
      return got;
    };
    const r = run(), all = J(r), mid = LEVEL + 128;
    show.spot = r;
    ok(near(r.all[0], mid) && r.all[1] === null && (J(r.middle[1]) === '[-0.005,-0.005]' ? r.middle[0] > LEVEL + 50 && r.middle[0] < mid : near(r.middle[0], mid)), `${MODEL}: the middle, with all targets on and with the middle one, ${mid}: ${all}`);
    if (linked) {
      const c = run('meter-centrespot');
      ok(near(r.bright[0], LEVEL + 512) && r.bright[1][0] > 0.1 && r.bright[1][1] < -0.1, `${MODEL}: the target in the bright quarter, ${LEVEL + 512}: ${all}`);
      ok(near(r.dark[0], LEVEL) && r.dark[1][0] < -0.1 && r.dark[1][1] < -0.1 && (!r.closed || J(r.closed) === J(r.dark)), `${MODEL}: the target in a dark quarter, ${LEVEL}: ${all}`);
      ok(near(r.unlinked[0], mid) && r.unlinked[1] === null, `${MODEL}: the link off, the middle again: ${all}`);
      ok(near(r.user[0], LEVEL + 512) && J(r.user[1]) === '[0.25,-0.25]' && J(r.again) === J(r.dark) && r.kept, `${MODEL}: the user interface's place before the target, and the lab leaves none there: ${all}`);
      ok(['bright', 'dark', 'user'].every((k) => near(c[k][0], mid)), `${MODEL}, the control meter-centrespot: the middle: ${J(c)}`);
    } else ok(['bright', 'dark'].every((k) => near(r[k][0], mid) && r[k][1] === null), `${MODEL}, which has no placer: the middle with the target elsewhere: ${all}`);
  }

  // a movie
  {
    const run = (mutant) => {
      const r = open(mutant), { s, cam } = r, got = {};
      const rows = () => { const t = r.tables.at(-1), low = Math.min(...t); return Array.from({ length: 18 }, (_, y) => y).filter((y) => t.slice(18 * y, 18 * y + 18).every((v) => v > low + 300)); };
      r.set(METERING, MODES.esp);
      r.input({ type: 'switch', id: 'mode_dial', value: s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE') }, 1500);
      // (on E144 and E139 a REC within the first second waits for the next key, X: not of the metering)
      // the mode's name stays for 3 s on E118, E130 and E145 (no plan is made there), and E130's choice of the movie mode
      // comes after it, which ok leaves
      r.until(() => cam.exposes() || cam.setting_screen(), 'a screen that plans');
      if (!cam.exposes()) { r.press('ok'); r.until(() => cam.exposes(), 'the shooting screen'); }
      let anew = true;
      const plan = (ev) => { const n = cam.metered, v = r.plan(ev); anew &&= cam.metered > n; return v; };
      const mode = r.get(0xF021) & 0xFF, size = r.get(SIZE, mode), n = Math.min(size === 9 ? 2 : size === 8 ? 1 : 0, R.grids.length - 1);
      got.grid = cam.meter_grid();
      const [fw, fh] = field(n), top = (x, y) => (Math.abs(x) < fw / 2 && y > -fh / 2 && y < -fh / 2 * (1 - 2 / 14) ? 8 : 1);
      got.want = { cols: 18, rows: 14, field: [fw, fh], capture: R.modes[n] };
      r.wall(top); got.top = [plan(), rows()];
      r.wall(() => 1); got.even = plan();
      if (!mutant) {
        got.sizes = R.grids.map((_, i) => { r.set(SIZE, [3, 8, 9][i], mode); const g = cam.meter_grid(); return [g.capture, g.field]; });
        r.set(SIZE, size, mode);
        r.press('rec');
        r.until(() => cam.filming(), 'the recording');
        got.rec = [plan(12), plan(10)];
        r.key('s1', 'down', 600); got.rec.push(plan(12)); r.key('s1', 'up', 600);
        got.still = cam.filming();
        r.press('rec');
        r.until(() => !cam.filming(), 'the end of the recording');
      }
      got.anew = anew;
      r.pl.close_session();
      return got;
    };
    const r = run(), c = run('meter-stillgrid'), all = J(r);
    show.movie = r;
    ok(J(r.grid) === J(r.want), `${MODEL}: the grid of the movie set: ${J(r.grid)}, want ${J(r.want)}`);
    ok(J(r.sizes) === J(R.grids.map((_, i) => [R.modes[i], field(i)])), `${MODEL}: the grid of each resolution: ${all}`);
    ok(J(r.top[1]) === '[0,1,2]' && r.top[0] > LEVEL, `${MODEL}: a bright top row in the table's rows 0 to 2: ${all}`);
    ok(r.anew && c.anew, `${MODEL}: each plan at movie is metered anew: ${r.anew}, ${c.anew}`);
    ok(near(r.even, LEVEL), `${MODEL}: an even scene, ${LEVEL}: ${all}`);
    ok(r.still, `${MODEL}: the movie still records after the plans and S1: ${all}`);
    ok(near(r.rec[0], LEVEL) && near(r.rec[1], LEVEL - 512) && near(r.rec[2], LEVEL), `${MODEL}: metered while it records, S1 down too: ${all}`);
    ok(c.grid.rows === 18 && J(c.top[1]) !== '[0,1,2]', `${MODEL}, the control meter-stillgrid: the row elsewhere: ${J(c)}`);
  }
  if (process.env.OM_METER_SHOW) console.log(`${MODEL}: ${J(show)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await meterOldSession();
  console.log(`the older metering job: the spot's place, S1 and a movie on ${process.env.OM_EMU_MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
