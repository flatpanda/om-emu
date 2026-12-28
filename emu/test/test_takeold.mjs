// TAKE's request protocol on the bodies before the OM-1 under control camapp 3 (every body but E143, E146 and E147;
// docs/model-survey.md findings 192, 198 and, for the E118 family, 216):
//   takeOldForms   (firmware, the 19 bodies) which of the rules of src/fw/facts.mjs reads each image (takeRequests,
//               takeShot, takeComplete, afResult, takeFree and halfAf): READS; takeProtocol, which gives a body the
//               five together or none, by takeProtocolOld on the E118 family; and changed images that they refuse,
//               three of E144's and CHANGED.
//   imageLibraryUnits (firmware-free) S-IMGLIB's reading of a fill's request, and its fills over the lab's test frame
//   familyPlayback (firmware, the E118 family, after takeOldSession) three pictures and PLAY with the same keys under
//               camapp 1 and 3: INFO's Detail and what follows after 9 s, the enlarged view, and the deletion of the
//               middle picture, then of the others from Detail and with no display, give the same states, files and
//               screens (but the first one after PLAY, whose date is missing, and the wizard's); then a picture and
//               PLAY. The wizard's Protect gives the same states and files. Controls: with the play component's
//               answers in place of the lab's (play-component) INFO leaves the application waiting; with the erase made
//               and finished by both (erase-twice) one Delete takes two pictures. A shot after INFO's Detail stops by
//               name (S-RECVIEW, the form 1)
//   takeOldSession (firmware, the body of OM_EMU_MODEL) SHOTS full presses in one --camapp 3 session: S1 to phase 103
//               by S-TAKERDY's event, S2 to 109 by S-TAKEPIC's reply and S-TAKECMPL's event, the releases to STANDBY
//               (101; PHASES has the numbers of the bodies without a sequence controller), a file each, and neither
//               S-RELSEQ nor S-TRAACK in the session's stand-ins. Then MENU opens and closes, S1 in S-AF has
//               S-AFRESULT's result (the sequence posts START_FOCUS and END_FOCUS itself; on the bodies before E139
//               only with MODE_LOCK_SAF at 0 or 1, not at 2, E134's blank store's, where their test asks for no AF:
//               finding 200), and ten more in focus fill no queue; a shot with MODE_RECVIEW 30 has its rec view's image (the sequential drives, the AE
//               bracket and BULB: test_takeseries.mjs). The 2 s and the 12 s self timer take one picture each, the 12 s
//               one not before its time, and the custom one its three, the interval apart, and no fourth (finding 210);
//               E125's own setting has it focus before each (finding 215), and the E118 family's, which has it too,
//               stops by name. E148 alone starts the VSC's histogram at the shooting screen, and MENU waits for the
//               run's end (S-HISTEND), not S-HISTWAIT's 50 ms. Controls: without TAKE's exposure events (takepic-no-exposure; E144 and E142) the custom
//               timer's pictures do not end; without TAKE's events of E125's AF (takepic-no-once) none is taken, and
//               without UI_OUT (no-uiout) its second series stops at the lamp requests' full queue; with
//               TAKE_MAIN's reply left out S2 stays in 106 and S1 takes no second picture; without SERV_MAIN (the mutant no-servstart) the session stops at the AF events' full queue;
//               E145's first S1 without H-DEFERHOLD (no-deferhold); on the E118 family the rec view's
//               fill without S-IMGLIB (no-imglib), and E120's start without S-USTART5 (no-ustart5).
//   node emu/test/test_takeold.mjs [--forms]      (the session: OM_EMU_MODEL a body of TAKEOLD_BODIES or FAMILY)
const J = JSON.stringify, h8 = (v) => '0x' + (v >>> 0).toString(16);
export const TAKEOLD_BODIES = ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E133', 'E130', 'E129', 'E132'];
// the E118 family, whose own forms takeProtocolOld reads (src/fw/facts-takeask.mjs, finding 216)
export const FAMILY = ['E118', 'E120', 'E122'];
const RULES = ['takeRequests', 'takeShot', 'takeComplete', 'afResult', 'takeFree', 'halfAf'];
const ALL = '111111';
// (X; 1 where the rule of RULES reads the image, 0 where it refuses it)
export const READS = {
  E143: ALL, E146: ALL, E147: ALL, E148: ALL, E144: ALL, E139: ALL, E134: ALL,
  E137: ALL, E142: ALL, E140: ALL, E125: ALL, E130: ALL, E133: ALL, E129: ALL, E132: ALL, E145: ALL,
  E118: '010101', E120: '010101', E122: '010101',
};
// S1's AF in S-AF by MODE_LOCK_SAF (66): at 2 the bodies before E139 ask for none (D: the test E134 0x509fa94b, E137
// 0x50970ce6), while E139, E144 and E148 have a half press setting of their own for it
const MODE_LOCK_SAF = 66, HALF_RELEASE = ['E144', 'E148', 'E139'];
// one byte changed in an image (its place, disassembly notation), and the reason takeProtocol then gives (D, the forms of
// finding 198), one for each form those bodies add. The OM-1's family, E148, E139, E134, E140 and the E118 family have
// none of their own: E144's three in takeOldForms are the control for the form the bodies share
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
  // the family's own forms: the take API's kinds, the take-complete event's code, the take-free event's, and an
  // untraced allocation's entry (E122's is traced)
  E118: [[0x502CA705, 0x51, /^takeRequestsOld: /], [0x50218D51, 0x37, /^takeCompleteOld: 0 posts of the take-complete event/], [0x504F7AF7, 0xF1, /^takeFreeOld: 0 publishes of 0x040800f0 /], [0x502C36EB, 0xCB, /^takeShot: no api_rec allocations /]],
  E120: [[0x502BBE09, 0x51, /^takeRequestsOld: /], [0x502105E8, 0x37, /^takeCompleteOld: 0 posts of the take-complete event/], [0x504D1671, 0xF1, /^takeFreeOld: 0 publishes of 0x040800f0 /], [0x502B8399, 0xCB, /^takeShot: no api_rec allocations /]],
  E122: [[0x502ED5A2, 0x51, /^takeRequestsOld: /], [0x5022C773, 0x37, /^takeCompleteOld: 0 posts of the take-complete event/], [0x50510DE6, 0xF1, /^takeFreeOld: 0 publishes of 0x040800f0 /]],
  // the callback's call of TAKE_FOCUS's own, one byte on
  E145: [[0x505C8541, 0x4B, /^afResult: no call of TAKE_FOCUS's result callback 0x505c818a /]],
};
// the keys that leave the date and time setting the start ends in on an unset clock (X, docs/model-survey.md findings 17, 170)
const START_KEYS = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// where an S1 of the session has the application post an event to itself again and again (H-DEFERHOLD): E145's first and
// E132's after a shot's rec view (X). E145's S1 without the hold ends the session, the control no-deferhold
const DEFERS = ['E145', 'E132'];
// whose AF state getter is E143's form (camapp.mjs af_getter; X): the AF beep would play there with S-AFRESULT's AF state
const BEEPS = ['E144', 'E148'];
const SHOTS = 6;
// the setting with which the custom self timer focuses once more as it runs out (X, D: camapp.mjs TIMER_FOCUS)
const TIMER_FOCUS = { E125: 678, E118: 678, E120: 678, E122: 678 };
// the shooting phase at rest, at S1, with S2 held and while TAKE's reply is out: the sequence controller's numbers, or
// the word's that the parts of a body without one store (the fact shooting_end; D: E137's setter 0x507a4914, "SEQ=%d")
const PHASES = { controller: [101, 103, 109, 106], word: [1, 4, 10, 7] };
const SHOOTING_PHASE = 0x50AB57E9;                                                 // the shooting phase query (D, X)

const tester = () => { const t = { bad: [], checks: 0 }; t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); }; return t; };

export async function takeOldForms() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs'), F = await import('../src/fw/facts.mjs'), { MODULE_EVENT_POST_E143, OLYQEWR_E143 } = await import('../src/fw/facts-const.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs'), { PORTS, FACTS } = await import('../src/fw/ports.mjs'), { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { imageRequest } = await import('../src/fw/facts-imglib.mjs'), { bootPart } = await import('../src/fw/facts-bootpart.mjs');
  const REPO = new URL('../../', import.meta.url).pathname;
  ok(J(Object.keys(READS).sort()) === J(Object.keys(MODELS).sort()), `every body has a row: ${Object.keys(MODELS)}`);
  ok(Object.keys(CHANGED).length === 11 && Object.entries(CHANGED).every(([c, l]) => [...TAKEOLD_BODIES, ...FAMILY].includes(c) && l.length > 0), `the changed forms are eight bodies' of TAKEOLD_BODIES and the E118 family's: ${Object.keys(CHANGED)}`);
  for (const [code, want] of Object.entries(READS)) {
    const f = romPath(MODELS[code]), img = expandImage(new Uint8Array(fs.readFileSync(f.startsWith('/') ? f : REPO + f)), { base: MODELS[code].image_base, preload: [] });
    const at = code === 'E143' ? (a) => a : (a) => (PORTS[code][a] === undefined ? a : PORTS[code][a]), qewr = at(OLYQEWR_E143);
    const why = [], got = RULES.map((r) => {
      try { return F[r](img, at, qewr) ? 1 : 0; } catch (e) { why.push(e.message); return 0; }
    }).join('');
    ok(got === want, `${code}: the rules ${RULES.join(', ')} read ${got}, want ${want}: ${why.join(' | ')}`);
    const old = FAMILY.includes(code), protocol = (m) => (old ? F.takeProtocolOld(m, at, qewr, at(MODULE_EVENT_POST_E143)) : F.takeProtocol(m, at, qewr));
    const { skip, ...parts } = protocol(img);
    if (old) ok(/^takeRequests: /.test(F.takeProtocol(img, at, qewr).skip), `${code}: takeProtocol leaves it to takeProtocolOld`);
    ok(want.startsWith('11111') || old ? Object.keys(parts).length === 5 : typeof skip === 'string' && !Object.keys(parts).length, `${code}: takeProtocol gives the five or none: ${skip ?? Object.keys(parts)}`);
    if (old || TAKEOLD_BODIES.includes(code)) ok(Object.entries(parts).every(([k, v]) => J(v) === J(FACTS[code][k])) && FACTS[code].serv_main && FACTS[code].view_bank, `${code}: src/fw/ports.mjs has them: ${J(parts)}`);
    const changed = (o, v) => { const m = img.slice(); m[o] = v; return protocol(m).skip ?? 'read'; };
    if (CHANGED[code]) {
      const kept = CHANGED[code].map(([a, v]) => changed(a - 0x50000000, v));
      ok(kept.every((k, n) => CHANGED[code][n][2].test(k)), `${code}'s changed forms refused by their rules: ${J(kept)}`);
    }
    const lib = imageRequest(img), part = bootPart(img);
    ok((lib !== null) === old && (part !== null) === (code === 'E120'), `${code}: the image library's request call and the boot's part: ${J([lib, part])}`);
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

// S-IMGLIB's reading of a fill's request (src/lab/imglib.mjs)
export async function imageLibraryUnits() {
  const t = tester(), { ok } = t;
  const { fillOf } = await import('../src/lab/imglib.mjs'), { IMGLIB_FILL: F } = await import('../src/fw/facts-imglib.mjs');
  const request = (o) => { const b = new Uint8Array(F.bytes), v = new DataView(b.buffer); b[F.kind_at] = F.kind; for (const [k, x] of Object.entries(o)) v[['dst', 'count', 'value'].includes(k) ? 'setUint32' : 'setUint16'](F[k], x, true); return fillOf(b); };
  const shape = ({ dst, rows, bytes, pitch, value }) => [dst, rows, bytes, pitch, value], refused = (o) => { try { return J(shape(request(o))); } catch (e) { return e.message; } };
  ok(J(shape(request({ dst: 0x1000, count: 0x200, value: 0x80108010 }))) === J([0x1000, 1, 0x200, 0x200, 0x80108010]), 'a range');
  // 6 pixels of 2 bytes from the fourth on in rows of 32 pixels, 10 rows: the columns in halves of the pixels
  ok(J(shape(request({ dst: 0x1000, count: 640, value: 1, column: 2, width: 3, pitch: 16 }))) === J([0x1008, 10, 12, 64, 1]), 'a rectangle in rows of a pitch');
  ok(/not whole words/.test(refused({ dst: 0x1002, count: 8 })) && /not whole words/.test(refused({ dst: 0x1000, count: 6 })), 'an odd address or count refused');
  // the display's check of the loaded frame hears of a fill over it (display.mjs unit_overwrote), of none before the load
  const { installImageLibrary } = await import('../src/lab/imglib.mjs'), { DisplayLab } = await import('../src/lab/display.mjs');
  ok(typeof installImageLibrary === 'function' && typeof DisplayLab?.prototype.unit_overwrote === 'function', 'the display class has unit_overwrote');
  const img = { base: 0x1000, height: 4, stride: 64, width: 16, loaded_ns: 10 }, over = (f) => DisplayLab.prototype.unit_overwrote.call({ img_cleared: () => [f] }, img);
  ok(J([{ t_ns: 11, dst: 0x1000, rows: 4, pitch: 64 }, { t_ns: 9, dst: 0x1000, rows: 4, pitch: 64 }, { t_ns: 11, dst: 0x2000, rows: 4, pitch: 64 }].map(over)) === J([true, false, false]), 'a fill over the loaded frame, one before the load, one elsewhere');
  ok(/not rows of an image/.test(refused({ dst: 0, count: 640, column: 14, width: 3, pitch: 16 })) && /not rows of an image/.test(refused({ dst: 0, count: 100, width: 3, pitch: 16 })), 'a row past the pitch, or a part of a row, refused');
  return t;
}

async function open(options = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: options.camapp ?? '3', x_mutant: options.mutant },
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
      x.s2_down = lab.lab_time() / 1e6;
      key('s2', 'down'); idle(300); at.push(x.phase());
      key('s2', 'up'); key('s1', 'up'); idle(1500); at.push(x.phase());
      return [...at, s.storage.files.length];
    },
    close() { try { pl.close_session(); } catch { /* closed */ } } };
  idle(1500);
  for (const k of START_KEYS[MODEL] ?? []) x.tap(k);
  return x;
}

// The keys of playback's part on the E118 family, and each step's [GUI state, the image shown, the files, the screen]
const DETAIL = 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL', SIMPLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE';
const PLAY_KEYS = ['play', 'info', 'wait', 'info', 'wait', 'info', 'main+', 'main+', 'main-', 'main-',
  'left', 'delete', 'up', 'ok', 'wait', 'info', 'delete', 'up', 'ok', 'wait', 'info', 'delete', 'up', 'ok', 'wait', 'shot', 'play'];
const PROTECT_KEYS = ['play', 'ok', 'down', 'down', 'ok', 'up', 'ok', 'wait'];   // the wizard's Protect (finding 216)
async function playbackSteps(camapp, keys, mutant) {
  const { createHash } = await import('node:crypto'), steps = [];
  let x = null, stop = null;
  try {
    x = await open({ camapp, mutant });
    for (let i = 0; i < 3; i++) x.shoot();
    for (const k of keys) {
      if (k === 'wait') x.idle(9000);
      else if (k === 'shot') x.shoot();
      else if (/[-+]$/.test(k)) { x.s.dial_input(k.slice(0, -1), k.endsWith('+') ? 1 : -1); x.ca.pump(); x.idle(900); }
      else { x.tap(k); x.idle(400); }
      const { s, lab, ca } = x, card = ca.card_list().map((p) => `${p.number}${p.attr & 1 ? ' protected' : ''}`);
      steps.push({ key: k, state: lab.state_names.get(lab.state()), image: ca.play_cur, card: J(card), files: s.storage.files.length,
        screen: createHash('sha256').update(s.frame('boundary', true)[2]).digest('hex').slice(0, 12) });
    }
  } catch (e) { stop = e.message; }
  x?.close();
  return { steps, stop };
}
export async function familyPlayback() {
  const t = tester(), { ok } = t, { MODEL } = await import('../src/fw/model.mjs');
  if (!FAMILY.includes(MODEL)) return t;
  const [one, three] = [await playbackSteps('1', PLAY_KEYS), await playbackSteps('3', PLAY_KEYS)];
  ok(one.stop === null && three.stop === null && three.steps.length === PLAY_KEYS.length, `${MODEL}, playback: no stop: camapp 1 ${one.stop?.slice(0, 300)}; camapp 3 ${three.stop?.slice(0, 300)} after ${three.steps.length} keys`);
  const at = (r, k, n = 0) => r.steps.filter((q) => q.key === k)[n] ?? {}, shape = (q) => [q.state, q.image, q.card, q.files];
  for (const [i, q] of three.steps.entries()) {
    const p = one.steps[i] ?? {}, what = `${MODEL}, playback, key ${i + 1} ${q.key}`;
    ok(J(shape(p)) === J(shape(q)), `${what}: ${J(shape(q))}, under camapp 1 ${J(shape(p))}`);
    // the first screen lacks the date; under the wizard's dialog the empty picture has the firmware's fill, Y 11 in a corner,
    // where camapp 1 has the buffer's 0 (X)
    if (i > 0 && q.key !== 'play' && q.key !== 'shot' && !/WIZARD/.test(q.state)) ok(p.screen === q.screen, `${what} (${q.state}): the screen is not camapp 1's`);
  }
  ok(at(three, 'info').state === DETAIL && at(three, 'info', 2).state === SIMPLE && /ID_ST_ZOOM/.test(at(three, 'main+', 1).state), `${MODEL}, playback: INFO's Detail, back, the enlarged view: ${J([at(three, 'info'), at(three, 'info', 2), at(three, 'main+', 1)].map((q) => q.state))}`);
  const [key1, key3] = [await playbackSteps('1', PROTECT_KEYS), await playbackSteps('3', PROTECT_KEYS)];
  ok(key1.stop === null && key3.stop === null && J(key1.steps.map(shape)) === J(key3.steps.map(shape)) && at(key3, 'ok', 1).card === J(['1', '2', '3']) && key3.steps.at(-1)?.card === J(['1', '2', '3 protected']) && key3.steps.at(-1).state === SIMPLE,
    `${MODEL}, playback: Protect: ${key3.stop?.slice(0, 300) ?? J(key3.steps.map(shape))}`);
  const cards = [0, 1, 2].map((n) => JSON.parse(at(three, 'ok', n).card ?? '[]'));
  ok(J(cards[0]) === J(['1', '3']) && cards[1].length === 1 && cards[2].length === 0, `${MODEL}, playback: the cards after three deletions: ${J(cards)}`);
  const stuck = await playbackSteps('3', ['play', 'info', 'wait', 'info'], 'play-component');
  ok(stuck.stop !== null || stuck.steps.at(-1).state === DETAIL, `${MODEL}, the mutant play-component: INFO after Detail: ${stuck.steps.at(-1)?.state}`);
  const twice = await playbackSteps('3', ['play', 'left', 'delete', 'up', 'ok', 'wait'], 'erase-twice');
  ok(twice.stop !== null ? /database has 1 pictures after/.test(twice.stop) : J(shape(twice.steps.at(-1))) !== J([SIMPLE, 1, J(['1', '3']), 2]), `${MODEL}, the mutant erase-twice: ${twice.stop?.slice(0, 200) ?? J(twice.steps.at(-1))}`);
  const form = await playbackSteps('3', ['play', 'info', 'shot']);
  ok(form.steps.length === 2 && /S-RECVIEW: .*The form 1 is the rec view with playback's INFO display at Detail/.test(form.stop), `${MODEL}, a shot after Detail: ${form.stop?.slice(0, 300)}`);
  return t;
}

export async function takeOldSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs'), { FACTS } = await import('../src/fw/ports.mjs');
  if (![...TAKEOLD_BODIES, ...FAMILY].includes(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...TAKEOLD_BODIES, ...FAMILY].join(', ')})`); return t; }
  const { CBS, CBS_REQUEST_DISPLAY_RECVIEW } = await import('../src/lab/camapp.mjs'), MM = await import('../src/lab/menu.mjs');
  const { setGroup } = await import('./test_seqframes.mjs'), { driveIds, MODE_RECVIEW, DRIVE_SELF, DRIVE_CUSTOM } = await import('../src/lab/drive.mjs');
  const [STANDBY, S1_READY, S2_HELD, WAIT_TAKE] = PHASES[FACTS[MODEL].shooting_end || FAMILY.includes(MODEL) ? 'word' : 'controller'];
  let x = null;
  try {
    x = await open();
    const { pl, s, lab, ca, idle, key } = x, first = x.phase();
    const shots = Array.from({ length: SHOTS }, () => x.shoot());
    ok(first === STANDBY && J(shots) === J(shots.map((_, k) => [S1_READY, S2_HELD, STANDBY, k + 1])), `${MODEL}: from ${first}, the phases at S1, S2 and after each shot, and the files: ${J(shots)}`);
    ok(s.storage.files.every((f) => /\.JPG$/.test(f.path) && f.size > 10000), `${MODEL}: a JPEG a shot: ${J(s.storage.files.map((f) => [f.path, f.size]))}`);
    const used = pl.stand_ins_in_use(), want = ['S-TAKERDY', 'S-TAKEPIC', 'S-TAKECMPL', 'S-TAKEFREE', 'H-SERVSTART', ...(FAMILY.includes(MODEL) ? ['S-IMGLIB'] : ['S-MODPOST', 'S-THRTAKEOVER'])];
    ok(want.every((n) => used.includes(n)) && !['S-RELSEQ', 'S-TRAACK', 'H-SHOTALLOC'].some((n) => used.includes(n)), `${MODEL}: the stand-ins in use: ${used.join(' ')}`);
    ok([ca.takerdy_events, ca.takepic_replies, ca.takecmpl_events, ca.takefree_events].every((n) => n === SHOTS), `${MODEL}: a take-ready, a reply, a take-complete and a take-free a shot: ${[ca.takerdy_events, ca.takepic_replies, ca.takecmpl_events, ca.takefree_events]}`);
    const take = lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25);
    ok(!take.length, `${MODEL}: TAKE logs no error: ${take.map(([c]) => h8(c))}`);
    const menu = [x.tap('menu'), x.tap('menu')];
    ok(/SS_MENU/.test(menu[0]) && /SS_COMMON/.test(menu[1]) && x.phase() === STANDBY, `${MODEL}: MENU opens and closes after the shots: ${J(menu)}`);
    const hist = pl.stand_ins_in_use().filter((n) => /HIST/.test(n)), runs = lab.sim.m.devices.vsc.histRuns();
    ok(ca.hist_waits === 0 && !hist.includes('S-HISTWAIT') && (MODEL === 'E148' ? runs > 0 && ca.hist_ends > 0 && hist.includes('S-HISTEND') : runs === 0 && !hist.length), `${MODEL}: the histogram runs on E148 alone, MENU waits for its end: ${runs} runs, ${ca.hist_ends} ends, ${ca.hist_waits} waits, ${hist}`);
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
    // ten more in focus: no module's queue fills (UI_OUT's AF beep would fill AUD_EXEC, which nothing takes here, at the
    // fifth: the mutant afstate-any), and the pictures below are still taken
    const halves = (y, n) => {
      const af = y.ca.afresult_events;
      let done = 0;
      try { for (; done < n; done++) { y.key('s1', 'down'); y.idle(400); y.key('s1', 'up'); y.idle(500); } } catch (e) { return { done, af: y.ca.afresult_events - af, stop: e.message }; }
      return { done, af: y.ca.afresult_events - af, stop: null };
    };
    if (none) { setGroup(s, MODE_LOCK_SAF, 0); idle(300); }
    const ten = halves(x, 10);
    ok(ten.stop === null && ten.af === 10 && !ca.afstate && x.phase() === STANDBY, `${MODEL}: ten half presses in S-AF, in focus: ${ten.done} done, ${ten.af} results, the AF state ${ca.afstate}, ${String(ten.stop).slice(0, 300)}`);
    if (none) { setGroup(s, MODE_LOCK_SAF, lock); idle(300); }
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
    if (BEEPS.includes(MODEL)) {
      x = await open({ mutant: 'afstate-any' });
      x.lab.call(MM.API_SET, { d0: 25, d1: 0 }, null, null, 50000000); x.s.settle('test'); x.idle(300);
      const full = halves(x, 10);
      ok(full.done === 4 && x.ca.afstate && /waits on a full queue: queue 8 /.test(full.stop ?? ''), `${MODEL}, the mutant afstate-any: the AF beep's commands fill AUD_EXEC at the fifth half press: ${full.done} done, ${String(full.stop).slice(0, 200)}`);
      x.close();
    }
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
    // three frames 0.5 s apart, 1 s after S2, and time for more: the pictures' lab ms after S2. E148 starts the next
    // timer some 150 ms after a picture, the others after 15 to 20 (X)
    const custom = (y) => {
      const at = [], record = y.ca.record_picture, n = y.s.storage.files.length;
      y.ca.record_picture = function (...a) { at.push(y.lab.lab_time() / 1e6); return record.apply(this, a); };
      setGroup(y.s, drives.drive, timer(DRIVE_CUSTOM));
      [3, 5, 1].forEach((v, k) => y.s.set(drives.custom + k, v));
      y.idle(300);
      y.shoot(); y.idle(5000);
      return { at: at.map((v) => Math.round(v - y.s2_down)), files: y.s.storage.files.length - n };
    };
    if (TIMER_FOCUS[MODEL] && FAMILY.includes(MODEL)) {
      let stop = 'none';
      try { custom(x); } catch (e) { stop = e.message; }
      ok(/^S-TAKEPIC: the sequence's START_SELF_TIMER: the custom self timer \(setting \d+ at \d+\) with an AF at its end \(setting 678 at 1\) is not modelled/.test(stop) && x.s.storage.files.length === 2, `${MODEL}: the custom self timer with an AF at its end stops by name: ${stop.slice(0, 300)}`);
      x.close();
      x = await open();
      x.s.set(TIMER_FOCUS[MODEL], 0);
    } else if (TIMER_FOCUS[MODEL]) {
      // with an AF at each frame's end, the value at the start: TAKE's three events, in focus and (the AF point on
      // nothing) not; without them the sequence waits for good (the mutant takepic-no-once)
      for (const focus of [true, false]) {
        x.ca.focus_ok = () => focus;
        const events = [], call = x.lab.call, once = x.ca.take_once;
        x.ca.take_once = function () {
          x.lab.call = function (at, r, ...a) { if (r?.d0 >= 0x04000000) events.push('0x0' + r.d0.toString(16)); return call.call(this, at, r, ...a); };
          try { once.call(this); } finally { x.lab.call = call; }
        };
        const r = custom(x);
        x.ca.take_once = once;
        ok(x.s.get(TIMER_FOCUS[MODEL]) === 1 && r.files === 3 && x.phase() === STANDBY && events.join() === Array(3).fill(`${focus ? '0x04040024' : '0x04040025'},0x04030021,0x04080040`).join(), `${MODEL}: the custom self timer with an AF at its end (setting ${TIMER_FOCUS[MODEL]} at 1, ${focus ? '' : 'not '}in focus): ${r.files} files, the pictures ${r.at} ms on, phase ${x.phase()}, TAKE's events ${events}`);
      }
      x.close();
      x = await open({ mutant: 'takepic-no-once' });
      const none = custom(x);
      ok(none.files === 0 && x.phase() !== STANDBY, `${MODEL}, the mutant takepic-no-once: no AF result at the timer's end, so no picture: ${none.files} files, phase ${x.phase()}`);
      x.close();
      // UI_OUT not run: the self timer's lamp requests fill its queue in the second series
      x = await open({ mutant: 'no-uiout' });
      let full = 'none';
      try { custom(x); custom(x); } catch (e) { full = e.message; }
      ok(/waits on a full queue: queue 118 /.test(full), `${MODEL}, the mutant no-uiout: the second series stops at UI_OUT's full queue: ${full.slice(0, 200)}`);
      x.close();
      x = await open();
      x.s.set(TIMER_FOCUS[MODEL], 0);
    }
    const three = custom(x), gaps = three.at.slice(1).map((v, k) => v - three.at[k]);
    ok(three.files === 3 && three.at[0] >= 1000 && three.at[0] < 1400 && gaps.every((g) => g >= 500 && g < 900) && x.phase() === STANDBY && x.ca.takepic_shots.size === 0, `${MODEL}: the custom self timer, 3 frames: ${three.files} files, the pictures ${three.at} ms after S2, phase ${x.phase()}`);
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
  if (FAMILY.includes(MODEL)) {
    stop = 'none';
    try { x = await open({ mutant: 'no-imglib' }); x.shoot(); } catch (e) { stop = e.message; }
    ok(/DENIED write 0x9e00011c/.test(stop), `${MODEL}, the mutant no-imglib: the first shot stops at the image library's block: ${stop.slice(0, 300)}`);
    x?.close(); x = null;
  }
  if (MODEL === 'E120') {
    stop = 'none';
    try { x = await open({ mutant: 'no-ustart5' }); } catch (e) { stop = e.message; }
    ok(/all tasks blocked/.test(stop), `${MODEL}, the mutant no-ustart5: the application waits for the boot's loader: ${stop.slice(0, 200)}`);
    x?.close(); x = null;
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const forms = process.argv.includes('--forms');
  let played = { bad: [], checks: 0 };
  const r = await (forms ? takeOldForms() : takeOldSession());
  if (!forms) played = await familyPlayback();
  const bad = [...r.bad, ...played.bad], checks = r.checks + played.checks;
  console.log(`TAKE's protocol before the OM-1, ${forms ? 'the rules on 19 images' : 'six shots and more'}: ${checks - bad.length}/${checks}`);
  bad.forEach((b) => console.log('  ', b));
  process.exitCode = bad.length ? 1 : 0;
}
