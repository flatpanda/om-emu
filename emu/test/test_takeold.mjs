// TAKE's request protocol on the bodies before the OM-1 under control camapp 3 (every body but E143, E146, E147 and the
// E118 family; docs/model-survey.md findings 192 and 198):
//   takeOldForms   (firmware, the 19 bodies) which of the rules of src/fw/facts.mjs reads each image (takeRequests,
//               takeShot, takeComplete, afResult, takeFree and halfAf): READS; takeProtocol, which gives a body the
//               five together or none; and changed images that it refuses, three of E144's and CHANGED.
//   takeOldSession (firmware, the body of OM_EMU_MODEL) SHOTS full presses in one --camapp 3 session: S1 to phase 103
//               by S-TAKERDY's event, S2 to 109 by S-TAKEPIC's reply and S-TAKECMPL's event, the releases to STANDBY
//               (101; PHASES has the numbers of the bodies without a sequence controller), a file each, and neither
//               S-RELSEQ nor S-TRAACK in the session's stand-ins. Then MENU opens and closes, S1 in S-AF has
//               S-AFRESULT's result (the sequence posts START_FOCUS and END_FOCUS itself; on the bodies before E139
//               only with MODE_LOCK_SAF at 0 or 1, not at 2, E134's blank store's, where their test asks for no AF:
//               finding 200), a shot with MODE_RECVIEW 30 has its rec view's image (the sequential drives, the AE
//               bracket and BULB: test_takeseries.mjs). The 2 s and the 12 s self timer take one picture each, the 12 s
//               one not before its time, and the custom one its three, the interval apart, and no fourth (finding 210);
//               E125's stops by name while its own setting has it focus at the timer's end. S-HISTWAIT is in use on
//               E148 alone. Controls: without TAKE's exposure events (takepic-no-exposure; E144 and E142) the custom
//               timer's pictures do not end; with TAKE_MAIN's reply left out S2 stays in 106 and S1 takes no second
//               picture; without SERV_MAIN (the mutant no-servstart) the session stops at the AF events' full queue; on
//               E148, whose shooting screen starts the VSC's histogram, MENU stops it by name without S-HISTWAIT
//               (no-histwait); and E145's first S1 without H-DEFERHOLD (no-deferhold).
//   node emu/test/test_takeold.mjs [--forms]      (the session: OM_EMU_MODEL a body of TAKEOLD_BODIES)
const J = JSON.stringify, h8 = (v) => '0x' + (v >>> 0).toString(16);
export const TAKEOLD_BODIES = ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E133', 'E130', 'E129', 'E132'];
const RULES = ['takeRequests', 'takeShot', 'takeComplete', 'afResult', 'takeFree', 'halfAf'];
const ALL = '111111';
// (X; 1 where the rule of RULES reads the image, 0 where it refuses it)
export const READS = {
  E143: ALL, E146: ALL, E147: ALL, E148: ALL, E144: ALL, E139: ALL, E134: ALL,
  E137: ALL, E142: ALL, E140: ALL, E125: ALL, E130: ALL, E133: ALL, E129: ALL, E132: ALL, E145: ALL,
  E118: '000101', E120: '000001', E122: '010001',
};
// S1's AF in S-AF by MODE_LOCK_SAF (66): at 2 the bodies before E139 ask for none (D: the test E134 0x509fa94b, E137
// 0x50970ce6), while E139, E144 and E148 have a half press setting of their own for it
const MODE_LOCK_SAF = 66, HALF_RELEASE = ['E144', 'E148', 'E139'];
// one byte changed in an image (its place, disassembly notation), and the reason takeProtocol then gives (D, the forms of
// finding 198), one for each form those bodies add
const CHANGED = {
  E137: [[0x503E124E, 0x78, /^takeFree: REC_MAIN's still handler at 0x503dae7d does not set HandleTarget \+120 /], [0x503E1286, 0x01, /^takeFree: 0 publishes of 0x040800f0 /]],
  // Standby's keep into another word; command 16's arm for command 17
  E142: [[0x5028471D, 0x48, /^takeComplete: 0 posts to the queue Standby's keep 0x5028470c has in 0x6223e348 /], [0x503C0396, 0x11, /^takeFree: 0 cases of command 16 /]],
  // the kind's choice with a branch elsewhere
  E125: [[0x502FBCA8, 0x12, /^takeShot: api_rec's allocation 0x502fbc76 selects no kind /]],
  // the take-complete event's load into d0; the keep of another field into another word
  E129: [[0x5026E594, 0xCC, /^takeComplete: 0 posts to the queue /], [0x5027B3A5, 0x98, /^takeRequests: 0 loads from the packet kept in 0x62626694/]],
  // TAKE_FUNC 29's traced call; the two in-focus branches with two codes
  E133: [[0x5027D250, 0xDC, /^takeRequests: TAKE_FUNC 29's sender at 0x5027d24c is not E143's form/], [0x5065F30F, 0x26, /^afResult: the 2 traces iafok:N: .* want one in-focus code/]],
  // the not-in-focus load with the in-focus code
  E130: [[0x5066CDA3, 0x24, /^afResult: the in-focus and the not-in-focus publishes both load 0x04040024/]],
  // the state table ended before StlEnd2: its row's number
  E132: [[0x503E2E40, 0xFF, /^takeComplete: 0 states named StlEnd2 /]],
  // the callback's call of TAKE_FOCUS's own, one byte on
  E145: [[0x505C8541, 0x4B, /^afResult: no call of TAKE_FOCUS's result callback 0x505c818a /]],
};
// the keys that leave the date and time setting the start ends in on an unset clock (X, docs/model-survey.md findings 17, 170)
const START_KEYS = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// where an S1 of the session has the application post an event to itself again and again (H-DEFERHOLD): E145's first and
// E132's after a shot's rec view (X). E145's S1 without the hold ends the session, the control no-deferhold
const DEFERS = ['E145', 'E132'];
const SHOTS = 6;
// the setting with which the custom self timer focuses once more as it runs out (X, D: camapp.mjs TIMER_FOCUS)
const TIMER_FOCUS = { E125: 678 };
// the shooting phase at rest, at S1, with S2 held and while TAKE's reply is out: the sequence controller's numbers, or
// the word's that the parts of a body without one store (the fact shooting_end; D: E137's setter 0x507a4914, "SEQ=%d")
const PHASES = { controller: [101, 103, 109, 106], word: [1, 4, 10, 7] };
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
    const changed = (o, v) => { const m = img.slice(); m[o] = v; return F.takeProtocol(m, at, qewr).skip ?? 'read'; };
    const kept = (CHANGED[code] ?? []).map(([a, v]) => changed(a - 0x50000000, v));
    ok(kept.every((k, n) => CHANGED[code][n][2].test(k)), `${code}'s changed forms refused by their rules: ${J(kept)}`);
    if (code !== 'E144') continue;
    // the event post's `mov imm32,d1` into d0, the record lookup by the entry's bit 2, the take-free event's load into d1
    const event = FACTS.E144.take_requests.event, find = (from, bytes) => { for (let o = from; o < from + 0x400; o++) if (bytes.every((b, k) => img[o + k] === b)) return o; return -1; };
    const le = (v) => [v & 0xFF, v >>> 8 & 0xFF, v >>> 16 & 0xFF, v >>> 24], off = (a) => a - 0x50000000;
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
  for (const k of START_KEYS[MODEL] ?? []) x.tap(k);
  return x;
}

export async function takeOldSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs'), { FACTS } = await import('../src/fw/ports.mjs');
  if (!TAKEOLD_BODIES.includes(MODEL)) { ok(false, `${MODEL}: not a body of this test (${TAKEOLD_BODIES.join(', ')})`); return t; }
  const { CBS, CBS_REQUEST_DISPLAY_RECVIEW } = await import('../src/lab/camapp.mjs'), MM = await import('../src/lab/menu.mjs');
  const { setGroup } = await import('./test_seqframes.mjs'), { driveIds, MODE_RECVIEW, DRIVE_SELF, DRIVE_CUSTOM } = await import('../src/lab/drive.mjs');
  const [STANDBY, S1_READY, S2_HELD, WAIT_TAKE] = PHASES[FACTS[MODEL].shooting_end ? 'word' : 'controller'];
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
    ok(pl.stand_ins_in_use().includes('S-HISTWAIT') === (MODEL === 'E148') && (ca.hist_waits > 0) === (MODEL === 'E148'), `${MODEL}: the histogram's end waited out on E148 alone, S-HISTWAIT listed there: ${ca.hist_waits} waits, ${pl.stand_ins_in_use().filter((n) => /HIST/.test(n))}`);
    // S-AF
    const set = (id, v) => { lab.call(MM.API_SET, { d0: id, d1: v }, null, null, 50000000); s.settle('test'); idle(300); };
    set(25, 0);
    const half = (af) => {
      const n0 = ca.native_cbs.length, af0 = ca.afresult_events;
      key('s1', 'down'); idle(400);
      const ids = ca.native_cbs.slice(n0).map(([id]) => id), rule = ca.half_af();
      ok(x.phase() === S1_READY && ca.afresult_events - af0 === af && [CBS.START_FOCUS, CBS.END_FOCUS].every((id) => ids.filter((i) => i === id).length === af) && rule === (af === 1),
        `${MODEL}: S1 with MODE_FOCUS 0 and MODE_LOCK_SAF ${lab.get(MODE_LOCK_SAF)}: S-AFRESULT's results ${ca.afresult_events - af0} (want ${af}), the sequence's callbacks ${J(ids)}, phase ${x.phase()}; HALF_AF's own answer ${rule}`);
      key('s1', 'up'); idle(500);
    };
    const lock = lab.get(MODE_LOCK_SAF), none = !HALF_RELEASE.includes(MODEL) && lock === 2;
    half(none ? 0 : 1);
    if (none) { setGroup(s, MODE_LOCK_SAF, 0); idle(300); half(1); setGroup(s, MODE_LOCK_SAF, lock); idle(300); half(0); }
    // the rec view (E137's blank store has it on: a view and an image a shot from the first on)
    const stored = lab.get(MODE_RECVIEW), views = [ca.recview_native_holds, ca.recview_images];
    ok(J(views) === J(stored ? [SHOTS, SHOTS] : [0, 0]), `${MODEL}: with MODE_RECVIEW ${stored} as opened, the views and images of ${SHOTS} shots: ${views}`);
    set(MODE_RECVIEW, 30);
    const n1 = ca.native_cbs.length, shot = x.shoot();
    ok(J(shot) === J([S1_READY, S2_HELD, STANDBY, SHOTS + 1]) && ca.recview_native_holds - views[0] === 1 && ca.recview_images - views[1] === 1 && ca.native_cbs.slice(n1).some(([id]) => id === CBS_REQUEST_DISPLAY_RECVIEW),
      `${MODEL}: a shot with the rec view on: ${J(shot)}, its view ${ca.recview_native_holds - views[0]}, its image ${ca.recview_images - views[1]}`);
    set(MODE_RECVIEW, 0);
    ok(ca.defer.held === null && ca.defer.given === ca.defer.holds, `${MODEL}: H-DEFERHOLD at rest: the event held ${J(ca.defer.held)}, ${ca.defer.given} given back of ${ca.defer.holds} held`);
    key('s1', 'down'); idle(400); key('s1', 'up'); idle(500);                      // (E132's hold: the S1 after a rec view)
    ok((ca.defer.holds > 0) === DEFERS.includes(MODEL), `${MODEL}: H-DEFERHOLD's holds: ${ca.defer.holds}`);
    x.close();
    if (MODEL === 'E145') {
      x = await open({ mutant: 'no-deferhold' });
      let stop = 'none';
      try { x.key('s1', 'down'); x.idle(400); } catch (e) { stop = e.message; }
      ok(/more than \d+ stub calls/.test(stop), `${MODEL}, the control no-deferhold: S1 runs to the settle's limit: ${stop.slice(0, 300)}`);
      x.close();
    }
    // the self timers: 2 s and 12 s take one picture each, the custom one three
    x = await open();
    const drives = driveIds(x.lab.image);
    const timer = (kind) => [...drives.records].find(([, r]) => r.drive === kind && (kind === DRIVE_CUSTOM || r.seconds === 2))[0];
    setGroup(x.s, drives.drive, timer(DRIVE_SELF));
    x.idle(300);
    x.shoot(); x.idle(3000);
    ok(x.s.storage.files.length === 1 && x.phase() === STANDBY, `${MODEL}: the 2 s self timer: ${x.s.storage.files.length} files, phase ${x.phase()}`);
    const twelve = [...drives.records].find(([, r]) => r.drive === DRIVE_SELF && r.seconds === 12)?.[0];
    setGroup(x.s, drives.drive, twelve);
    x.idle(300);
    x.shoot(); x.idle(9000);                                                       // 10.8 s after S2
    const early = x.s.storage.files.length;
    x.idle(3000);
    ok(early === 1 && x.s.storage.files.length === 2 && x.phase() === STANDBY, `${MODEL}: the 12 s self timer (drive ${twelve}): ${early - 1} new files 10.8 s after S2, ${x.s.storage.files.length - 1} 3 s later, phase ${x.phase()}`);
    // three frames 0.5 s apart, 1 s after S2, and time for more: the pictures' lab ms after S1. E148 starts the next
    // timer some 150 ms after a picture, the others after 15 to 20 (X)
    const custom = (y) => {
      const at = [], record = y.ca.record_picture, n = y.s.storage.files.length;
      y.ca.record_picture = function (...a) { at.push(y.lab.lab_time() / 1e6); return record.apply(this, a); };
      setGroup(y.s, drives.drive, timer(DRIVE_CUSTOM));
      [3, 5, 1].forEach((v, k) => y.s.set(drives.custom + k, v));
      y.idle(300);
      const s2 = y.lab.lab_time() / 1e6;
      y.shoot(); y.idle(5000);
      return { at: at.map((v) => Math.round(v - s2)), files: y.s.storage.files.length - n };
    };
    if (TIMER_FOCUS[MODEL]) {
      let stop = 'none';
      try { custom(x); } catch (e) { stop = e.message; }
      ok(/^S-TAKEPIC: the sequence's START_SELF_TIMER: the custom self timer \(setting \d+ at \d+\) with an AF at its end \(setting 678 at 1\) is not modelled/.test(stop) && x.s.storage.files.length === 2, `${MODEL}: the custom self timer with an AF at its end stops by name: ${stop.slice(0, 300)}`);
      x.close();
      x = await open();
      x.s.set(TIMER_FOCUS[MODEL], 0);
    }
    const three = custom(x), gaps = three.at.slice(1).map((v, k) => v - three.at[k]);
    ok(three.files === 3 && three.at[0] >= 1000 && gaps.every((g) => g >= 500 && g < 900) && x.phase() === STANDBY && x.ca.takepic_shots.size === 0, `${MODEL}: the custom self timer, 3 frames: ${three.files} files, the pictures ${three.at} ms on, phase ${x.phase()}`);
    if (['E144', 'E142'].includes(MODEL)) {
      x.close();
      x = await open({ mutant: 'takepic-no-exposure' });
      const more = custom(x);
      ok(more.files > 4, `${MODEL}, the mutant takepic-no-exposure: the custom self timer's pictures do not end: ${more.files} files in 5 s`);
    }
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
