// A sweep of playback's keys on a body (docs/hle-gaps/4.8.md 4.8.47): no screen may hold the camera, and the requests of
// the play module and its component that the stand-ins have no answer for are named:
//   playSweepUnits    (firmware-free) the judge on made-up steps: a state not listed, a request not answered, a state that takes no key for two
//                     presses, PLAY that does not leave playback, a stopped session; a known failure passes, a row of
//                     KNOWN that no longer fails is a failure itself
//   playSweepSession  (firmware) on the body of OM_EMU_MODEL, its default --camapp: two shots, then PATHS: LEFT, RIGHT
//                     and INFO's round, the index view and back, the magnified view, OK and
//                     MENU, Delete and back, each path left by PLAY; last the view behind the index view. After each key the GUI's state is one of LISTED. A
//                     state whose frame and name stay for two presses in a row takes no key. The failures are KNOWN's, no more and no fewer. On the bodies with the play
//                     module native (E143, E146, E147) the session's record names no unanswered request
//   playSweepControl  request 26 ended as before 4.8.47 (the mutant index-kind2): the sweep fails by the state's name
//   node emu/test/test_playsweep.mjs [--units | --control]      (exit 1 on a failure)
import { fileURLToPath } from 'node:url';
import { indexKeys, START_KEYS } from './test_playold.mjs';
import { NO_DELETE_KEY } from './test_erase.mjs';

export const SWEEP_BODIES = ['E118', 'E120', 'E122', 'E125', 'E129', 'E130', 'E132', 'E133', 'E134', 'E137', 'E139', 'E140', 'E142', 'E143', 'E144', 'E145', 'E146', 'E147', 'E148'];
const NATIVE = new Set(['E143', 'E146', 'E147']);
const SHOOTING = /^SS_COMMON\/ID_ST_CA_REQ_DISP$/;
// the states a key may leave the GUI in, by name
export const LISTED = [SHOOTING, /^SS_PLAY_SINGLE\/ID_ST_(DISP_(SIMPLE|DETAIL|OFF|HISTOGRAM|HILIGHT_SHADOW)|ZOOM_MODE\d)$/, /^SS_PLAY_INDEX\/ID_ST_(INDEX|CALENDAR)_DISPLAY$/,
  /^SS_MENU_MAIN\/ID_ST_WIZARD_MENU_ENTRY$/, /^SS_MENU\/ID_ST_MENU$/];
// Known failures, exact (2026-12-24, X on the 19 bodies): body -> {the judge's words: why}. A request that a stand-in
// answers later leaves its body's list below
const WHY = {
  13: 'a request of INFO\'s two last views; its name was not read', 18: 'getEnlargeInfo as a request: the magnified view', getEnlargeInfo: 'the magnified view\'s wrapper',
  285: 'OlyHfwOpePlySel::start, at OK and Delete', 286: 'OlyHfwOpePlySel::singleMode, at OK and Delete', 290: 'OlyHfwOpePlySel::getCurrentInfo, in Protect',
  298: 'the protection itself, at Protect\'s UP', 299: 'canProtect, at Protect\'s UP', 334: 'getFocusPosition, INFO\'s detailed view', 391: 'updateImage, at LEFT and RIGHT',
  483: 'startShortMovieView: My Clips, whose callback takes kind 3 alone; the CBS it hands on was not read', getSelectPicNumber: 'the marked pictures\' count: S-PLAYCOMP gives 0',
  getSelectPicNumberSpecifyMedia: 'the marked pictures\' count: S-PLAYCOMP gives 0', isMovementAllowed: 'S-PLAYCOMP gives 0',
  'wrapper 0x507a4405': 'E125\'s, not named: S-PLAYCOMP gives 0', 'wrapper 0x5068cdb1': 'E132\'s, not named: S-PLAYCOMP gives 0',
};
const EVERY = [13, 285, 286, 334, 391], ZOOM = 'getEnlargeInfo', MARKED = 'getSelectPicNumber', MEDIA = 'getSelectPicNumberSpecifyMedia';
const UNANSWERED = {
  E118: [...EVERY, 18, 483], E120: [...EVERY, 18, 483], E122: [...EVERY, 18, 483], E125: [...EVERY, ZOOM, MARKED, 'wrapper 0x507a4405', 483],
  E129: [...EVERY, ZOOM], E130: [...EVERY, ZOOM, 483], E132: [...EVERY, ZOOM, 'wrapper 0x5068cdb1'], E133: [...EVERY, 483], E134: [...EVERY, ZOOM, MARKED, MEDIA],
  E137: [...EVERY, ZOOM, 'isMovementAllowed', 483], E139: [...EVERY, ZOOM, MARKED, MEDIA], E140: [...EVERY, ZOOM, 'isMovementAllowed'],
  E142: [...EVERY, ZOOM, 'isMovementAllowed'], E144: [...EVERY, ZOOM, MARKED, MEDIA, 290, 298, 299], E145: [...EVERY, ZOOM], E148: [...EVERY, ZOOM, MARKED, MEDIA],
};
// My Clips stands behind the index view on the bodies that send 483 and takes no key there, PLAY and MENU included
const CLIPS = 'SS_SHORT_MOVIE/ID_ST_SM_VIEW_INDEX_DISPLAY';
export const KNOWN = Object.fromEntries(Object.entries(UNANSWERED).map(([body, ids]) => [body, Object.fromEntries([
  ...ids.map((id) => [`request ${id} is not answered`, WHY[id]]),
  ...(ids.includes(483) ? [indexKeys(body)[0], 'right', 'left', 'play'].map((k) => `${CLIPS} after ${k}`).concat(`${CLIPS} takes no key`, `play leaves the path at ${CLIPS}`).map((x) => [x, WHY[483]]) : []),
])]));

// More paths of a body. E144's: Protect in OK's menu, its UP (request 299)
const EXTRA = { E144: [['play', 'ok', 'down', 'down', 'ok', 'up', 'ok', 'play']] };
const PATHS = (model) => {
  const [into, back] = indexKeys(model);
  return [['play', 'left', 'right', 'info', 'info', 'info', 'play'], ['play', into, 'left', 'right', back, 'play'],
    ['play', back, into, 'play'], ['play', 'ok', 'down', 'play'], ['play', 'menu', 'down', 'menu'],
    ...(NO_DELETE_KEY.has(model) ? [] : [['play', 'delete', 'up', 'menu', 'play']]), ...(EXTRA[model] ?? []), ['play', into, into, 'right', 'left', 'play']].map((p) => p.filter((k) => k !== null));
};

// steps: [{path, token, ok, error, gui, frame}]; what fails, each once
export function judge(steps) {
  const out = new Set();
  let still = 0;
  steps.forEach((x, k) => {
    const last = steps[k - 1], first = !last || last.path !== x.path, end = steps[k + 1]?.path !== x.path;
    if (!x.ok) { out.add(`stopped at ${x.token}: ${x.error}`); return; }
    for (const id of Object.keys(x.unanswered ?? {})) out.add(`request ${id} is not answered`);
    if (!LISTED.some((re) => re.test(x.gui))) out.add(`${x.gui} after ${x.token}`);
    still = !first && last.gui === x.gui && last.frame === x.frame ? still + 1 : 0;
    if (still >= 2) out.add(`${x.gui} takes no key`);
    if (end && !SHOOTING.test(x.gui)) out.add(`${x.token} leaves the path at ${x.gui}`);
  });
  return [...out];
}
export function held(found, known = {}) {
  return [...found.filter((x) => !Object.hasOwn(known, x)), ...Object.keys(known).filter((x) => !found.includes(x)).map((x) => `KNOWN lists "${x}", which no longer fails: take the row out`)];
}

export function playSweepUnits() {
  const bad = [];
  let checks = 0;
  const eq = (got, want, what) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  const S = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', H = 'SS_COMMON/ID_ST_CA_REQ_DISP', P = 'SS_PLAY_INDEX/ID_ST_INDEX_PREPARE';
  const run = (...rows) => rows.map(([token, gui, frame, error]) => ({ path: 0, token, gui, frame, ok: !error, error }));
  const good = run(['play', S, 'a'], ['left', S, 'b'], ['up', S, 'b'], ['play', H, 'c']), wedged = run(['play', S, 'a'], ['main_dial:-1', P, 'b'], ['left', P, 'b'], ['play', P, 'b']);
  eq(judge(good), [], 'a path with one key not taken');
  eq(judge(wedged), [`${P} after main_dial:-1`, `${P} after left`, `${P} after play`, `${P} takes no key`, `play leaves the path at ${P}`], 'the index view not finished');
  eq(judge([{ ...good[0], unanswered: { 299: 2 } }, ...good.slice(1)]), ['request 299 is not answered'], 'a request with no answer');
  eq(judge([...run(['menu', H, 'a']), ...run(['play', H, 'a'], ['play', H, 'a']).map((x) => ({ ...x, path: 1 }))]), [], 'the count starts again with a path');
  eq(Object.values(UNANSWERED).flat().filter((id) => !WHY[id]), [], 'a known gap with no reason');
  eq([held(['x', 'y'], { x: 'why' }), held([], { x: 'why' }).length, held(['x'], { x: 'why' })], [['y'], 1, []], 'the known failures: one more, a stale row, one held');
  return { checks, bad };
}

async function sweep(mutant = undefined) {
  process.env.OM_EMU_CARD = 'off';
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', goOn: true, tokens: [], say() {}, onRecord() {} }), steps = [];
  let taken = null, unanswered = null;
  try {
    for (const t of ['wait:2500', ...(START_KEYS[MODEL] ?? ['s1']), 's1:down', 's2', 's1:up', 'wait:1000', 's1:down', 's2', 's1:up', 'wait:1500']) await s.step(t);
    if (mutant) s.player.session.opts.mutant = mutant;
    taken = s.player.session.camapp.card_images();
    paths: for (const [path, keys] of PATHS(MODEL).entries()) {
      for (const token of keys) {
        const a = await s.step(token), r = a.ok ? await s.step('wait:300') : a;
        steps.push({ path, token, ok: a.ok && r.ok, error: (a.error ?? r.error ?? '').split('\n')[0].slice(0, 200), gui: r.gui?.trim() ?? null, frame: r.frame, unanswered: { ...a.play_unanswered, ...r.play_unanswered } });
        if (!steps.at(-1).ok) break paths;
      }
      if (mutant && path === 1) break;
    }
    unanswered = s.player.status_doc.play_unanswered ?? {};
  } finally { await s.close(); }
  return { MODEL, steps, taken, unanswered, summary: s.summary() };
}

export async function playSweepSession({ verbose = false } = {}) {
  const { MODEL, steps, taken, unanswered, summary } = await sweep(), bad = held(judge(steps), KNOWN[MODEL]).map((x) => `${MODEL}: ${x}`);
  if (verbose) for (const x of steps) console.log(`   ${x.path} ${x.token}: ${x.gui} ${x.frame?.slice(0, 8)} ${x.error} ${JSON.stringify(x.unanswered)}`);
  if (!steps.some((x) => x.gui === 'SS_PLAY_INDEX/ID_ST_INDEX_DISPLAY')) bad.push(`${MODEL}: the index view never opened`);
  if (taken !== 2) bad.push(`${MODEL}: ${taken} pictures on the card, want 2`);
  if (JSON.stringify(unanswered) !== JSON.stringify(summary.play_unanswered ?? {})) bad.push(`${MODEL}: the status document's unanswered requests ${JSON.stringify(unanswered)}, the summary's ${JSON.stringify(summary.play_unanswered)}`);
  if (NATIVE.has(MODEL) && summary.play_unanswered !== undefined) bad.push(`${MODEL}: the play module is native and the summary names unanswered requests: ${JSON.stringify(summary.play_unanswered)}`);
  return { checks: steps.length + 4, bad, model: MODEL, unanswered: summary.play_unanswered ?? {} };
}
export async function playSweepControl() {
  const { MODEL, steps } = await sweep('index-kind2'), found = judge(steps), want = 'SS_PLAY_INDEX/ID_ST_INDEX_PREPARE takes no key';
  return { checks: 1, bad: found.includes(want) ? [] : [`${MODEL}, the control: "${want}" is not among ${JSON.stringify(found)}`] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2), u = playSweepUnits(), none = { checks: 0, bad: [] };
  const r = only.includes('--units') || only.includes('--control') ? none : await playSweepSession({ verbose: only.includes('--verbose') });
  const c = only.includes('--control') ? await playSweepControl() : none, bad = [...u.bad, ...r.bad, ...c.bad], n = u.checks + r.checks + c.checks;
  console.log(`playback's keys: ${n - bad.length}/${n}${r.model ? `; not answered on ${r.model}: ${Object.entries(r.unanswered).map(([k, v]) => `${k} x${v}`).join(', ') || 'none'}` : ''}`);
  bad.forEach((x) => console.log('  ', x));
  process.exit(bad.length ? 1 : 0);
}
