// TAKE's request protocol on the bodies before the OM-1 under control camapp 3 (E144, E148, E139 and E134;
// docs/model-survey.md finding 192):
//   takeOldForms   (firmware, the 19 bodies) which of the rules of src/fw/facts.mjs reads each image (takeRequests,
//               takeShot, takeComplete, afResult, takeFree and halfAf): READS; takeProtocol, which gives a body the
//               five together or none; and three changed images of E144's that it refuses.
//   takeOldSession (firmware, the body of OM_EMU_MODEL) SHOTS full presses in one --camapp 3 session: S1 to phase 103
//               by S-TAKERDY's event, S2 to 109 by S-TAKEPIC's reply and S-TAKECMPL's event, the releases to STANDBY
//               (101), a file each, and neither S-RELSEQ nor S-TRAACK in the session's stand-ins. Then MENU opens and
//               closes, S1 in S-AF has S-AFRESULT's result (the sequence posts START_FOCUS and END_FOCUS itself; but on
//               E134, whose test asks for no AF there, X), a shot with MODE_RECVIEW 30 has its rec view's image, and a
//               sequential drive stops by name at S2. The 2 s self timer takes one picture, the custom one stops
//               by name.
//               Controls: with TAKE_MAIN's reply left out S2 stays in 106 and S1 takes no second picture; without
//               SERV_MAIN (the mutant no-servstart) the session stops at the AF events' full queue; on E148, whose
//               shooting screen starts the VSC's histogram, MENU stops it by name without S-HISTWAIT (no-histwait).
//   node emu/test/test_takeold.mjs [--forms]      (the session: OM_EMU_MODEL=E144, E148, E139 or E134)
const J = JSON.stringify, h8 = (v) => '0x' + (v >>> 0).toString(16);
export const TAKEOLD_BODIES = ['E144', 'E148', 'E139', 'E134'];
const RULES = ['takeRequests', 'takeShot', 'takeComplete', 'afResult', 'takeFree', 'halfAf'];
const ALL = '111111', FIVE = '111110';
// (X; 1 where the rule of RULES reads the image, 0 where it refuses it)
export const READS = {
  E143: ALL, E146: ALL, E147: ALL, E148: ALL, E144: FIVE, E139: FIVE, E134: FIVE,
  E137: '111100', E142: '110100', E140: '110100', E125: '001100',
  E130: '000000', E133: '000000', E129: '000000', E132: '000000', E145: '000000', E118: '000000', E120: '000000', E122: '000000',
};
const SHOTS = 6, STANDBY = 101, S1_READY = 103, S2_HELD = 109, WAIT_TAKE = 106;
const SHOOTING_PHASE = 0x50AB57E9;                                                 // the shooting phase query (D, X)

const tester = () => { const t = { bad: [], checks: 0 }; t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); }; return t; };

export async function takeOldForms() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs'), F = await import('../src/fw/facts.mjs'), { OLYQEWR_E143 } = await import('../src/fw/facts-const.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs'), { PORTS, FACTS } = await import('../src/fw/ports.mjs'), { MODELS, romPath } = await import('../src/fw/models.mjs');
  const REPO = new URL('../../', import.meta.url).pathname;
  ok(J(Object.keys(READS).sort()) === J(Object.keys(MODELS).sort()), `every body has a row: ${Object.keys(MODELS)}`);
  for (const [code, want] of Object.entries(READS)) {
    const f = romPath(MODELS[code]), img = expandImage(new Uint8Array(fs.readFileSync(f.startsWith('/') ? f : REPO + f)), { base: MODELS[code].image_base, preload: [] });
    const at = code === 'E143' ? (a) => a : (a) => (PORTS[code][a] === undefined ? a : PORTS[code][a]), qewr = at(OLYQEWR_E143);
    const why = [], got = RULES.map((r) => {
      try { return F[r](img, at, qewr) ? 1 : 0; } catch (e) { why.push(e.message); return 0; }
    }).join('');
    ok(got === want, `${code}: the rules ${RULES.join(', ')} read ${got}, want ${want}: ${why.join(' | ')}`);
    const { skip, ...parts } = F.takeProtocol(img, at, qewr);
    ok(want.startsWith('11111') ? Object.keys(parts).length === 5 : typeof skip === 'string' && !Object.keys(parts).length, `${code}: takeProtocol gives the five or none: ${skip ?? Object.keys(parts)}`);
    if (TAKEOLD_BODIES.includes(code)) ok(Object.entries(parts).every(([k, v]) => J(v) === J(FACTS[code][k])) && FACTS[code].serv_main && FACTS[code].view_bank, `${code}: src/fw/ports.mjs has them: ${J(parts)}`);
    else if (!/^E14[367]$/.test(code)) ok(!FACTS[code].take_requests && !FACTS[code].take_shot, `${code}: src/fw/ports.mjs has none of them`);
    if (code !== 'E144') continue;
    // the event post's `mov imm32,d1` into d0, the record lookup by the entry's bit 2, the take-free event's load into d1
    const event = FACTS.E144.take_requests.event, find = (from, bytes) => { for (let o = from; o < from + 0x400; o++) if (bytes.every((b, k) => img[o + k] === b)) return o; return -1; };
    const le = (v) => [v & 0xFF, v >>> 8 & 0xFF, v >>> 16 & 0xFF, v >>> 24], off = (a) => a - 0x50000000;
    const changed = (o, v) => { const m = img.slice(); m[o] = v; return F.takeProtocol(m, at, qewr).skip ?? 'read'; };
    const post = find(off(0x502AD815), [0xFC, 0xCD, ...le(event)]), bit = find(off(FACTS.E144.take_shot.record.fn), [0xF8, 0xED, 0x04]), free = find(off(0x503F8ED0), le(FACTS.E144.take_free.event));
    const no = post < 0 || bit < 0 || free < 0 ? [post, bit, free].map(String) : [changed(post + 1, 0xCC), changed(bit + 2, 0x02), changed(free - 1, 0xCD)];
    ok(/^takeRequests: /.test(no[0]) && /^takeShot: /.test(no[1]) && /^takeFree: /.test(no[2]), `E144's changed forms refused by their rules: ${J(no)}`);
  }
  return t;
}

async function open(options = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', x_mutant: options.mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  pl.open_session();
  if (pl.phase !== 'running') throw new Error(`the open: ${pl.phase} ${pl.error?.message ?? ''}`);
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, way) => { s.key(k, way); ca.pump(); };
  const x = { pl, s, lab, ca, idle, key,
    phase: () => lab.call(PORTS[MODEL][SHOOTING_PHASE], null, null, null, 200000).d0 >>> 0,
    tap(k) { key(k, 'down'); idle(100); key(k, 'up'); idle(700); return lab.state_names.get(lab.state()); },
    // a full press: the phase at S1, with S2 down and after the releases, and the files then
    shoot() {
      key('s1', 'down'); idle(400);
      const at = [x.phase()];
      key('s2', 'down'); idle(300); at.push(x.phase());
      key('s2', 'up'); key('s1', 'up'); idle(1500); at.push(x.phase());
      return [...at, s.storage.files.length];
    },
    close() { try { pl.close_session(); } catch { /* closed */ } } };
  idle(1500);
  return x;
}

export async function takeOldSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!TAKEOLD_BODIES.includes(MODEL)) { ok(false, `${MODEL}: not a body of this test (${TAKEOLD_BODIES.join(', ')})`); return t; }
  const { CBS, CBS_REQUEST_DISPLAY_RECVIEW } = await import('../src/lab/camapp.mjs'), MM = await import('../src/lab/menu.mjs');
  const { setGroup } = await import('./test_seqframes.mjs'), { driveIds, MODE_RECVIEW } = await import('../src/lab/drive.mjs');
  let x = null;
  try {
    x = await open();
    const { pl, s, lab, ca, idle, key } = x, first = x.phase();
    const shots = Array.from({ length: SHOTS }, () => x.shoot());
    ok(first === STANDBY && J(shots) === J(shots.map((_, k) => [S1_READY, S2_HELD, STANDBY, k + 1])), `${MODEL}: from ${first}, the phases at S1, S2 and after each shot, and the files: ${J(shots)}`);
    ok(s.storage.files.every((f) => /\.JPG$/.test(f.path) && f.size > 10000), `${MODEL}: a JPEG a shot: ${J(s.storage.files.map((f) => [f.path, f.size]))}`);
    const used = pl.stand_ins_in_use(), want = ['S-MODPOST', 'S-TAKERDY', 'S-TAKEPIC', 'S-TAKECMPL', 'S-TAKEFREE', 'S-THRTAKEOVER', 'H-SERVSTART'];
    ok(want.every((n) => used.includes(n)) && !['S-RELSEQ', 'S-TRAACK', 'H-SHOTALLOC'].some((n) => used.includes(n)), `${MODEL}: the stand-ins in use: ${used.join(' ')}`);
    ok([ca.takerdy_events, ca.takepic_replies, ca.takecmpl_events, ca.takefree_events].every((n) => n === SHOTS), `${MODEL}: a take-ready, a reply, a take-complete and a take-free a shot: ${[ca.takerdy_events, ca.takepic_replies, ca.takecmpl_events, ca.takefree_events]}`);
    const take = lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25);
    ok(!take.length, `${MODEL}: TAKE logs no error: ${take.map(([c]) => h8(c))}`);
    const menu = [x.tap('menu'), x.tap('menu')];
    ok(/SS_MENU/.test(menu[0]) && /SS_COMMON/.test(menu[1]) && x.phase() === STANDBY, `${MODEL}: MENU opens and closes after the shots: ${J(menu)}`);
    // S-AF
    const set = (id, v) => { lab.call(MM.API_SET, { d0: id, d1: v }, null, null, 50000000); s.settle('test'); idle(300); };
    set(25, 0);
    const n0 = ca.native_cbs.length, af0 = ca.afresult_events;
    key('s1', 'down'); idle(400);
    const ids = ca.native_cbs.slice(n0).map(([id]) => id), af = MODEL === 'E134' ? 0 : 1;
    ok(x.phase() === S1_READY && ca.afresult_events - af0 === af && [CBS.START_FOCUS, CBS.END_FOCUS].every((id) => ids.filter((i) => i === id).length === af),
      `${MODEL}: S1 with MODE_FOCUS 0: S-AFRESULT's results ${ca.afresult_events - af0} (want ${af}), the sequence's callbacks ${J(ids)}, phase ${x.phase()}`);
    key('s1', 'up'); idle(500);
    // the rec view
    set(MODE_RECVIEW, 30);
    const n1 = ca.native_cbs.length, shot = x.shoot();
    ok(J(shot) === J([S1_READY, S2_HELD, STANDBY, SHOTS + 1]) && ca.recview_native_holds === 1 && ca.recview_images === 1 && ca.native_cbs.slice(n1).some(([id]) => id === CBS_REQUEST_DISPLAY_RECVIEW),
      `${MODEL}: a shot with the rec view on: ${J(shot)}, its view ${ca.recview_native_holds}, its image ${ca.recview_images}`);
    set(MODE_RECVIEW, 0);
    // a sequential drive
    setGroup(s, driveIds(lab.image).drive, 11);
    idle(300);
    key('s1', 'down'); idle(400);
    let stop = 'none';
    try { key('s2', 'down'); idle(300); } catch (e) { stop = e.message; }
    ok(/^S-TAKEPIC: .*: a sequential drive \(setting \d+\) at 11 is not modelled under control camapp 3/.test(stop), `${MODEL}: a sequential drive's S2 stops by name: ${stop.slice(0, 300)}`);
    x.close();
    // the self timers: 2 s takes one picture, the custom one stops by name
    x = await open();
    setGroup(x.s, driveIds(x.lab.image).drive, 30);
    x.idle(300);
    x.shoot(); x.idle(3000);
    ok(x.s.storage.files.length === 1 && x.phase() === STANDBY, `${MODEL}: the 2 s self timer: ${x.s.storage.files.length} files, phase ${x.phase()}`);
    setGroup(x.s, driveIds(x.lab.image).drive, 24);
    x.idle(300);
    stop = 'none';
    try { x.shoot(); x.idle(4000); } catch (e) { stop = e.message; }
    ok(/^S-TAKEPIC: .*: the custom self timer \(setting \d+ at 24\) is not modelled under control camapp 3/.test(stop) && x.s.storage.files.length === 1, `${MODEL}: the custom self timer stops by name: ${stop.slice(0, 300)}, ${x.s.storage.files.length} files`);
  } catch (e) { ok(false, `${MODEL}: ${String(e?.stack ?? e).slice(0, 900)}`); }
  x?.close(); x = null;
  try {
    x = await open();
    x.ca.takepic_reply = () => {};
    const shots = [x.shoot(), x.shoot()];
    ok(shots.every((r) => r[1] === WAIT_TAKE && r[2] !== STANDBY) && shots[1][3] <= 1, `${MODEL}, no reply to the take-picture request: it never ends: ${J(shots)}`);
  } catch (e) { ok(false, `${MODEL}, no reply: ${String(e?.stack ?? e).slice(0, 600)}`); }
  x?.close(); x = null;
  let stop = 'none', n = 0;
  try {
    x = await open({ mutant: 'no-servstart' });
    for (; n < SHOTS; n++) x.shoot();
  } catch (e) { stop = e.message; }
  ok(n >= 3 && n < SHOTS && /tsnd_dtq with timeout -1 waits on a full queue/.test(stop), `${MODEL}, the mutant no-servstart: the AF module's queue fills: ${n} shots, ${stop.slice(0, 200)}`);
  x?.close(); x = null;
  if (MODEL === 'E148') {
    stop = 'none';
    try { x = await open({ mutant: 'no-histwait' }); x.tap('menu'); } catch (e) { stop = e.message; }
    ok(/S-HISTEND from .*: no histogram run/.test(stop), `${MODEL}, the mutant no-histwait: MENU stops by name: ${stop.slice(0, 200)}`);
    x?.close();
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const forms = process.argv.includes('--forms'), r = await (forms ? takeOldForms() : takeOldSession());
  console.log(`TAKE's protocol before the OM-1, ${forms ? 'the rules on 19 images' : 'six shots and more'}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((b) => console.log('  ', b));
  process.exitCode = r.bad.length ? 1 : 0;
}
