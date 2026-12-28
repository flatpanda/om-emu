// The walks of stock bodies (host/walk.mjs, bin/walk.mjs) and their table of known stops (host/walkstops.mjs):
//   walkUnits      (no firmware) a record's kind and a message's signature, the seeded choice of a token (the same seed
//                  the same tokens; a control taken out of the bag moves only the steps it had won), the shrinking
//                  (the shortest list, its bound), the parts of a walk joined, the verdict in both directions, and the
//                  table's rows: a body, a kind, an owner, a script the token grammar has, no row twice; the starts of
//                  a walk (still, movie, play)
//   walkGate       the table held: every row's script replayed on its body ends as the row says (a row whose stop is
//                  gone fails by its name: take it out); and one short leg of the key walk at a fixed seed on a body of
//                  each lineage, which may meet nothing that is not in the table, takes its inputs and is in more
//                  than one GUI state; the same seed twice on E122 gives the same tokens, GUI states and frames
//   walkControls   the negative controls on E122: a stop planted in the lab (the setter of a setting, by an observer
//                  that throws) is met by the walk, is not in the table, is cut to a script that still meets it, and
//                  fails the verdict; a made-up row whose script passes is not held, and fails it too; the function sweep
//                  of one value meets the plant, and nothing without it
//   functionsGate  every function a button can take, on E143, E146 and E147: every value tried, nothing met but the
//                  table's (part [i, n]: every n-th body from the i-th on)
//   menuGate       a page of the menu on each of E143, E146, E147 and E148, and a tab's list on E142, whose menu opens on
//                  a column of tabs: its rows and what they open, each reached, nothing met but the table's (all pages: node emu/bin/walk.mjs E143 --walk menu --parts 8 --jobs 4)
//   node emu/test/test_walk.mjs [--units | --gate | --controls | --functions | --menu]
import { spawnSync } from 'node:child_process';
import { partNamed, partOf, spawnPool } from './testrun.mjs';
import { FINDINGS, SETTLE, Walk, WalkError, command, frozen, joinParts, knownRow, leftOut, legStart, pickToken, shrink, signature, sortRecord, startTokens, verdictOf } from '../host/walk.mjs';
import { STOPS } from '../host/walkstops.mjs';
import { parseToken } from '../host/session.mjs';
import { MODELS } from '../src/fw/models.mjs';

const WALK = new URL('../bin/walk.mjs', import.meta.url).pathname, SELF = new URL(import.meta.url).pathname;
// a body of each lineage (docs/model-survey.md): E143's family, E144's, the E-P7's, the TGs', E118's
export const LINEAGES = ['E143', 'E148', 'E142', 'E129', 'E122'];
export const GATE = ['--seed', '1', '--legs', '1', '--first', '1', '--steps', '15'];
// the inputs of that leg that the camera does not take, at the most (X): the front dial right after the mode dial. On
// E142 and E129 its step only closes the screen that turn opened (ID_ST_CA_REQ_DISP_RES), 1.5 s later too; on E148 it is
// taken 1.5 s later
const INPUTS_LOST = { E143: 0, E148: 1, E142: 1, E129: 1, E122: 0 };
export const FUNCTION_BODIES = ['E143', 'E146', 'E147'], FUNCTION_PARTS = 3;
// the least number of functions each button's list holds on the three bodies (X): a sweep that tried fewer is no sweep
export const FUNCTIONS_MIN = 40;
// a page of the menu with few rows, one of which changes a setting (X), and no stop
export const MENU_PAGES = { E143: 27, E146: 20, E147: 20, E148: 20, E142: 1 };
// the rows of E142's Shooting Menu 2, five by DOWN (X): each entered by RIGHT from the tab and opened by OK
const TAB_ROWS = { E142: 5 };

const tester = () => {
  const t = { checks: 0, bad: [] };
  t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); };
  return t;
};

export async function walkUnits() {
  const t = tester();
  // the kinds
  const rec = (error, more = {}) => ({ ok: false, error, ...more });
  for (const [r, kind] of [
    [{ ok: true }, null],
    [rec('NavError: UI_IN group 1: event storm: more than 810 GESetEvent calls in step 528-key ok up\n  step 528'), 'stop'],
    [rec('TakeError: High Res Shot: TAKE_MAIN hands a frame to the merge, which the lab does not run: no picture is written'), 'refusal'],
    [rec('Unported: a path'), 'refusal'],
    [rec('the input was not taken: dial sub: the GUI did not read the counter word'), 'input'],
    [rec('the player dropped {"type":"key"} (busy)'), 'input'],
    [rec('ValueError: bkt: not wired (no key)'), 'input'],
    [rec('the camera application is blocked', { app_blocked: { task: 'x' } }), 'blocked'],
    [rec('the OSD engine refused 2 picture(s)', { osd_errors: { B: 1, A: 1 } }), 'osd'],
    [{ ok: true, frame_error: 'composite NONE: x' }, 'frame'],
    [rec('a refused picture fails the step', { frame_error: 'composite NONE: x' }), 'frame'],
  ]) t.ok((sortRecord(r)?.kind ?? null) === kind, `sortRecord(${JSON.stringify(r).slice(0, 90)}) is ${sortRecord(r)?.kind}, want ${kind}`);
  // the signature: the step's name and the counts go, the addresses stay
  const sig = [['NavError: UI_IN group 1: event storm: more than 810 GESetEvent calls in step 528-key ok up\n  more', 'event storm: more than 810 GESetEvent calls in step'],
    ['NavError: UI_IN group 1: the GUI awaits event 0x00009ac6 for more than 2000 ms of lab time, deferring its messages (2 sets meanwhile, step 24-key ok down)',
      'the GUI awaits event 0x00009ac6 for more than 2000 ms of lab time, deferring its messages (sets meanwhile, step)'],
    ['NavError: step key ok down: H-YIELDREST: S-RESNAND: a read of 88576 bytes at 0x4e22b800', 'H-YIELDREST: S-RESNAND: a read of 88576 bytes at 0x4e22b800'],
    ['NavError: idle slice to 9528522908 ns: S-FSNAND: NAND access 0x10200', 'S-FSNAND: NAND access 0x10200'], ['NavError: tick: WAIT:50: x', 'x'],
    ['the camera application is blocked: HIGHLEVEL_MAIN (task 58) has waited for the data queue 0x103 without a timeout for 6.0 s of lab time (since 12.305 s), not for its own event flag 0x12b; return addresses 0x5002cfd7, 0x50054fd8',
      'the camera application is blocked: HIGHLEVEL_MAIN (task 58) has waited for the data queue 0x103 without a timeout, not for its own event flag 0x12b'],
    ['NavError: UI_IN group 1: stopped at 0x60d41bca (disasm 0x50d20baa) fault=7: om-emu: x #1', 'stopped in a loop without an end (fault=7)'],
    ["NavError: UI_IN group 1's GIO pins: stopped at 0x00008940 (disasm 0xeffe7920) fault=3: om-emu: x #1", 'stopped at 0x00008940 (disasm 0xeffe7920) fault=3: om-emu: x #']];
  for (const [a, b] of sig) t.ok(signature(a) === b, `signature: ${JSON.stringify(signature(a))}, want ${JSON.stringify(b)}`);
  t.ok(signature('NavError: stopped at 0x1') !== signature('NavError: stopped at 0x2'), 'control: two addresses have one signature');
  // a frozen menu: MENU and S1 with the same state and picture, in a menu alone
  const at = (token, gui, frame) => ({ ok: true, token, gui, frame }), M = 'SS_MENU/ID_ST_MENU';
  t.ok(frozen([at('ok', M, 'a'), at('menu', M, 'a'), at('s1', M, 'a')])?.kind === 'frozen', 'MENU and S1 that change nothing in the menu are not found');
  t.ok([[at('ok', M, 'a'), at('menu', M, 'a'), at('s1', 'SS_COMMON/ID_ST_CA_REQ_DISP', 'b')], [at('ok', M, 'a'), at('menu', M, 'b'), at('s1', M, 'b')], [at('menu', M, 'a'), at('s1', M, 'a')],
    ['SS_COMMON/ID_ST_CA_REQ_DISP'].flatMap((g) => [at('up', g, 'a'), at('menu', g, 'a'), at('s1', g, 'a')])].every((x) => frozen(x) === null), 'control: a menu that is left, or no menu, is frozen');
  // the tokens of a seed
  const bag = [['a', 5], ['b', 3], ['c', 1], ['d', 0.25]], n = 400, seq = (b, seed, leg = 0) => Array.from({ length: n }, (_, i) => pickToken(b, seed, leg, i));
  const one = seq(bag, 1);
  t.ok(one.join() === seq(bag, 1).join(), 'the same seed gives two token lists');
  t.ok(one.join() !== seq(bag, 2).join() && one.join() !== seq(bag, 1, 1).join(), 'control: another seed or leg gives the same tokens');
  const count = (x) => one.filter((y) => y === x).length;
  t.ok(count('a') > count('b') && count('b') > count('c') && count('c') > count('d') && count('d') > 0, `the shares do not follow the weights: ${['a', 'b', 'c', 'd'].map((x) => `${x} ${count(x)}`).join(', ')}`);
  const less = seq(bag.filter(([x]) => x !== 'c'), 1);
  t.ok(one.every((x, i) => (x === 'c' ? less[i] !== 'c' : less[i] === x)), 'a control taken out of the bag moves steps it had not won');
  // the shrinking: 'x' after 'm' after 'k' stops, whatever stands between
  const stops = (list) => { const i = list.indexOf('k'), j = list.indexOf('m', i + 1); return i >= 0 && j > i && list.at(-1) === 'x'; };
  const long = [...'abcdkefghijabmcdefgh'].concat('x'), cut = await shrink(long, stops, 200);
  t.ok(cut.done && cut.tokens.join('') === 'kmx', `shrink gives ${cut.tokens.join('')} (done ${cut.done}, ${cut.runs} runs), want kmx`);
  const few = await shrink(long, stops, 6);
  t.ok(!few.done && few.runs === 6 && stops(few.tokens), `shrink bounded at 6: ${few.runs} runs, done ${few.done}, ${few.tokens?.join('')}`);
  let longest = 0;
  const near = await shrink([...'abcdefghijabcdefghkm'].concat('x'), (l) => { longest = Math.max(longest, l.length); return stops(l); }, 99);
  t.ok(near.tokens.join('') === 'kmx' && longest === 4, `a stop of the last tokens is looked for there first: ${near.tokens.join('')}, the longest list run ${longest}`);
  const never = await shrink(long, () => false, 99);
  t.ok(never.tokens === null && never.done, `control: a list that never fails is cut to ${JSON.stringify(never.tokens)}`);
  const alone = await shrink(['x'], () => true, 9);
  t.ok(alone.done && alone.runs === 1 && alone.tokens.join() === 'x', 'shrink of one token');
  // the table's match, the parts joined, the verdict in both directions
  const rows = [{ model: 'E143', kind: 'stop', text: 'at 0x1', owner: 'o', script: ['menu'] }], f = (text, more = {}) => ({ kind: 'stop', text, at: ['here'], tokens: ['a', 'b'], times: 1, ...more });
  t.ok(knownRow(rows, 'E143', f('NavError: stopped at 0x1')) === rows[0], 'a listed stop is not known');
  t.ok(knownRow(rows, 'E146', f('NavError: stopped at 0x1')) === null && knownRow(rows, 'E143', f('stopped at 0x3')) === null
    && knownRow(rows, 'E143', { ...f('stopped at 0x1'), kind: 'frame' }) === null, 'control: another body, message or kind passes as known');
  const part = (more) => ({ model: 'E143', walk: 'keys', counts: { steps: 2, sessions: 1, input: 0 }, cpu_s: 1, findings: [], ...more });
  // an event storm's message names no place: known only at the end of the row's script
  const storm = [{ model: 'E148', kind: 'stop', text: 'event storm: more than 810 GESetEvent calls', owner: 'o', script: ['ok', 'ok'] }], S = 'NavError: UI_IN group 1: event storm: more than 810 GESetEvent calls in step 84-key ok up';
  t.ok(knownRow(storm, 'E148', f(S, { tokens: ['menu', 'ok', 'ok'] })) === storm[0] && knownRow(storm, 'E148', f(S, { tokens: ['menu', 'play'], script: ['menu', 'ok', 'ok'] })) === storm[0], 'a listed storm is not known');
  t.ok([{ tokens: ['menu', 'ok', 'play'] }, { tokens: ['ok'] }, { tokens: ['ok', 'ok'], script: ['play'] }].every((x) => knownRow(storm, 'E148', f(S, x)) === null), 'control: a storm in another place passes as the listed one');
  const w = new Walk({ model: 'E148', known: storm });
  for (const x of [['menu', 'ok', 'ok'], ['menu', 'play'], ['a', 'ok', 'ok']]) { w.tokens = x; w.find({ kind: 'stop', text: S }, 'here'); }
  t.ok(w.findings.length === 2 && w.findings[0].known === storm[0] && w.findings[0].times === 2 && w.findings[1].known === null, `two storms in one walk: ${JSON.stringify(w.findings)}`);
  const two = (x) => part({ findings: [f(S, x)] });
  t.ok(verdictOf(joinParts([two({ known: storm[0], script: ['ok', 'ok'] }), two({ known: null, script: ['menu', 'play'] })])) === 1, 'an unknown storm of another part is joined with a known one');
  const doc = joinParts([part({ findings: [f('stopped at 0x1', { known: rows[0], script: ['a', 'b', 'c'] })] }), part({ findings: [f('NavError: stopped at 0x1', { known: rows[0], script: ['b'] })] })]);
  t.ok(doc.findings.length === 1 && doc.findings[0].times === 2 && doc.findings[0].script.join() === 'b' && doc.counts.steps === 4 && verdictOf(doc) === 0, `the parts joined: ${JSON.stringify(doc)}`);
  t.ok(verdictOf(joinParts([part({ findings: [f('new', { known: null })] })])) === 1, 'a finding with no row passes');
  t.ok(verdictOf(joinParts([part({ rows: [{ row: rows[0], held: false, got: null }] })])) === 1 && verdictOf(joinParts([part({ rows: [{ row: rows[0], held: true }] })])) === 0, 'a row whose stop is gone passes, or one still there fails');
  t.ok(verdictOf(joinParts([part({}), { model: 'E143', error: 'part 2: exit 1' }])) === 1, 'a part that did not end passes');
  // a function whose press took another one fails, and is named; so are the menu's rows not reached, which do not fail
  const swept = (other, tried) => part({ walk: 'functions', functions: { button: { key: 'fn', setting: 7, values: [1, 2, 3] }, tried, other } });
  const odd = joinParts([swept([], [1, 3]), swept([2], [2])]), sound = joinParts([swept([], [1, 3]), swept([], [2])]), unread = joinParts([swept(null, [1, 2, 3])]);
  t.ok(verdictOf(odd) === 1 && leftOut(odd).some((l) => /^FAILED fn 7=2: /.test(l)), `a press that takes another function passes: ${JSON.stringify(leftOut(odd))}`);
  t.ok(verdictOf(sound) === 0 && leftOut(sound).join() === 'fn, setting 7: 3 of its 3 functions set and pressed', `control: ${JSON.stringify(leftOut(sound))}`);
  t.ok(verdictOf(unread) === 0 && /not checked on this body$/.test(leftOut(unread)[0]), `a body without the function step: ${JSON.stringify(leftOut(unread))}`);
  const late = joinParts([part({ walk: 'functions', functions: { button: null, tried: [], other: [] } }), swept([2], [2])]);
  t.ok(verdictOf(late) === 1 && leftOut(late).some((l) => /^FAILED fn 7=2: /.test(l)), `a first part whose session did not start hides the others' button: ${JSON.stringify(leftOut(late))}`);
  const menu = joinParts([part({ walk: 'menu', menu: { pages: 1, rows: [{ at: 'P0.1', name: null, what: 'not reached' }, { at: 'P0.2', name: null, what: 'opened' }] } })]);
  t.ok(verdictOf(menu) === 0 && leftOut(menu).join() === '1 menu row(s) not reached: P0.1' && leftOut(part({})).length === 0, `the menu's rows not reached: ${JSON.stringify(leftOut(menu))}`);
  // a keys walk has no parts: with them no session would start
  for (const a of ['--parts 4 --part 2', '--parts 2', '--part 1']) {
    const r = spawnSync(process.execPath, [WALK, 'E143', '--legs', '1', '--steps', '1', ...a.split(' ')], { encoding: 'utf8', timeout: 60000 });
    t.ok(r.status === 2 && /^walk\.mjs: --parts and --part split a /.test(r.stderr) && r.stdout === '', `walk.mjs E143 ${a}: exit ${r.status} ${r.stderr.slice(0, 200)}`);
  }
  t.ok(command('E143', ['menu', 'ok']) === `node emu/bin/session.mjs --model E143 --nvram off --settle ${SETTLE} menu ok`, command('E143', ['menu', 'ok']));
  // the starts of a walk
  const starts = async (m, s, leg) => (await startTokens(m, s, leg)).join(' '), dial = /switch:mode_dial=1\b/;
  const { MODE_DIAL } = await import('../src/lab/play.mjs'), names = MODE_DIAL.names.splice(0, Infinity, { name: 'P' }, { name: 'MOVIE' });   // (a session's start reads them)
  t.ok(await starts('E143', 'still', 1) === 'wait:1500' && await starts('E143', 'still', 2) === legStart(2).join(' '), `from still: ${await starts('E143', 'still', 2)}`);
  t.ok(dial.test(await starts('E143', 'movie', 1)) && !/ rec/.test(await starts('E143', 'movie', 1)) && / rec wait:3000 rec /.test(await starts('E143', 'movie', 2)), `from movie: ${await starts('E143', 'movie', 2)}`);
  t.ok(/ s2 .* s2 .* rec wait:3000 rec wait:1500 play wait:1500$/.test(await starts('E143', 'play', 1)), `from play: ${await starts('E143', 'play', 1)}`);
  for (const m of ['E145', 'E129', 'E132']) t.ok(/^wait:1500 .*\bs1$/.test(await starts(m, 'still', 1)), `${m} is left in its date and time setting: ${await starts(m, 'still', 1)}`);
  for (const s of ['still', 'movie', 'play']) t.ok((await startTokens('E132', s, 2)).every((x) => { try { parseToken(x); return true; } catch { return false; } }), `the ${s} start has a token the grammar does not`);
  MODE_DIAL.names.splice(0, Infinity, { name: 'P' });
  t.ok(await starts('E143', 'movie', 1).then(() => false, (e) => /no dial position and no switch for movies/.test(e.message)), 'control: a dial without Movie starts a walk of movies');
  MODE_DIAL.names.splice(0, Infinity, ...names);
  // the table itself
  const parses = (x) => { try { parseToken(x); return true; } catch { return false; } };
  for (const k of STOPS) {
    const what = `${k.model} ${k.kind} ${JSON.stringify(k.text)}`;
    t.ok(Object.hasOwn(MODELS, k.model) && FINDINGS.includes(k.kind) && !!k.text && !!k.owner, `the table: ${what} (${k.owner}): no such body or kind, or no text or owner`);
    t.ok(Array.isArray(k.script) && k.script.length > 0 && k.script.every(parses), `the table: ${what}: its script ${JSON.stringify(k.script)}`);
    t.ok(signature(`NavError: ${k.text}`) === k.text, `the table: ${what}: the text holds what a signature leaves out`);
    t.ok(STOPS.filter((x) => x.model === k.model && x.script.join(' ') === k.script.join(' ')).length === 1, `the table: ${what}: another row has its script`);
  }
  return t;
}

// bin/walk.mjs on one body with --json: {doc (null: no result), status, why}
async function walk(model, args) {
  const r = await spawnPool(process.execPath, [WALK, model, '--json', ...args]);
  let doc = null;
  try { doc = JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { /* the status and stderr say why */ }
  return { doc, status: r.status, why: `exit ${r.status}: ${(r.stderr + r.stdout).trim().slice(-600)}` };
}
const short = (f) => `${f.kind} at ${f.at.join(', ')}: ${signature(f.text).slice(0, 300)}; ${f.script ? command(f.model, f.script) : `not met again on its own: ${f.tokens.join(' ')}`}`;
// a walk that must meet nothing but the table's
function clean(t, { doc, status, why }, what) {
  t.ok(doc !== null && doc.errors.length === 0, `${what}: ${doc ? doc.errors.join('; ') : why}`);
  if (doc === null) return;
  const fresh = doc.findings.filter((f) => !f.known);
  t.ok(fresh.length === 0, `${what}: NEW ${fresh.map((f) => short({ ...f, model: doc.model })).join('\n      NEW ')}`);
  t.ok((status === 0) === (verdictOf(doc) === 0), `${what}: exit ${status} with ${verdictOf(doc)} failure(s)`);
}

export async function walkGate() {
  const t = tester();
  const known = [...new Set(STOPS.map((k) => k.model))].map(async (m) => {
    const w = await walk(m, ['--walk', 'known']), rows = STOPS.filter((k) => k.model === m);
    t.ok(w.doc !== null && w.doc.errors.length === 0 && w.doc.rows.length === rows.length, `${m}, the known stops: ${w.doc?.errors.join('; ') || w.why}`);
    for (const r of w.doc?.rows ?? []) {
      t.ok(r.held, `${m}: the known ${r.row.kind} ${JSON.stringify(r.row.text)} (${r.row.owner}) no longer happens (${r.got ? `now ${r.got.kind} ${signature(r.got.text).slice(0, 200)}` : 'its script passes'}): `
        + `take its row out of emu/host/walkstops.mjs; ${command(m, r.row.script)}`);
    }
  });
  const legs = LINEAGES.map(async (m) => {
    const w = await walk(m, GATE);
    clean(t, w, `${m}, keys ${GATE.join(' ')}`);
    const steps = legStart(1).length + 15;
    t.ok(w.doc?.findings.length || w.doc?.counts.steps >= steps, `${m}: ${w.doc?.counts.steps} steps, want ${steps}`);
    // a walk that is not cut short presses something: the camera takes its inputs, and its screens change
    if (w.doc && !w.doc.findings.length) {
      const lost = w.doc.trace.filter((x) => x[3] === 'input').map((x) => x[0]), states = new Set(w.doc.trace.map((x) => x[1]));
      t.ok(lost.length === w.doc.counts.input && lost.length <= INPUTS_LOST[m], `${m}: ${w.doc.counts.input} inputs not taken, at most ${INPUTS_LOST[m]}: ${lost.join(' ')}`);
      t.ok(states.size > 1, `${m}: the walk stays in one GUI state: ${[...states]}`);
    }
    return w.doc;
  });
  const again = await walk('E122', GATE), docs = await Promise.all(legs), first = docs[LINEAGES.indexOf('E122')];
  await Promise.all(known);
  t.ok(first?.trace.length > 10 && JSON.stringify(first.trace) === JSON.stringify(again.doc?.trace), `E122: the same seed gives two walks: ${JSON.stringify(first?.trace)} and ${JSON.stringify(again.doc?.trace)}`);
  t.rows = STOPS.length;
  return t;
}

// in a child of its own (--controls): the lab's model is fixed at its first import
export async function walkControls() {
  const t = tester();
  const { Walk, functionsWalk, keysWalk } = await import('../host/walk.mjs');
  const { LabError } = await import('../src/lab/errors.mjs');
  const { SETTING_SET } = await import('../src/lab/menu.mjs');
  const PLANT = 'a stop planted by test_walk.mjs';
  const plant = (s) => s.player.session.lab.observe(SETTING_SET, () => { throw new LabError(PLANT); }, 'T-WALKPLANT');
  // the function sweep, one value of the button's list: met with the plant, clean without it
  for (const [p, want] of [[plant, 1], [null, 0]]) {
    const w = new Walk({ model: 'E122', known: STOPS, plant: p }), { button, tried, other } = await functionsWalk(w, { part: 2, parts: 99 });
    w.close();
    const met = w.findings.filter((x) => signature(x.text).includes(PLANT) && x.at.join() === `${button?.key} ${button?.setting}=${tried[0]}`);
    t.ok(tried.length === 1 && w.findings.length === want && met.length === want, `the function sweep ${want ? 'misses the planted stop' : 'with no plant is not clean'}: ${JSON.stringify([button, tried, w.findings])}`);
    t.ok(!other?.length, `the function sweep ${want ? 'with the planted stop counts it again' : 'with no plant'}: other ${JSON.stringify(other)}`);
  }
  // a value that is not in the button's list
  const none = new Walk({ model: 'E122', known: STOPS }), refused = await functionsWalk(none, { only: [99999] }).then(() => null, (e) => e);
  none.close();
  t.ok(refused instanceof WalkError && /^E122: 99999 not in the functions of /.test(refused.message), `the function sweep of 99999: ${refused}`);
  const w = new Walk({ model: 'E122', known: STOPS, plant, limit: 12 });
  await keysWalk(w, { seed: 1, legs: 1, first: 1, steps: 40 });
  await w.settle();
  const f = w.findings.find((x) => signature(x.text).includes(PLANT));
  t.ok(f !== undefined, `the planted stop is not met in ${w.counts.steps} steps: ${JSON.stringify(w.trace.map((x) => x[0]))}`);
  if (f) {
    t.ok(f.kind === 'stop' && f.known === null && verdictOf({ errors: [], rows: [], findings: w.findings }) > 0, `the planted stop passes the verdict: ${JSON.stringify(f)}`);
    t.ok(f.script?.length > 0 && f.script.length < f.tokens.length, `the planted stop's script is not cut: ${JSON.stringify(f.script)} of ${JSON.stringify(f.tokens)}`);
    const row = { model: 'E122', kind: 'stop', text: PLANT, owner: 'test_walk.mjs', script: f.script ?? f.tokens };
    t.ok((await w.held(row)).held, 'the planted stop\'s own row is not held');
    // the plant taken out, as a fix would: the same row is refused
    w.plant = null;
    const gone = await w.held(row);
    t.ok(!gone.held && verdictOf({ errors: [], findings: [], rows: [gone] }) === 1, `a listed stop that no longer happens passes: ${JSON.stringify(gone)}`);
  }
  // a stop that needs a switch moved: the walk's own token of it is taken, stays in the tokens and in the script
  const { keyBag } = await import('../host/walk.mjs'), bag = (await keyBag()).map(([x]) => x);
  for (const id of ['monitor', 'rotate']) t.ok(bag.includes(`${id}:down`) && !bag.includes(id), `the walk's tokens of ${id}: ${bag.filter((x) => x.split(':')[0] === id)}`);
  let seen = null;
  const plantTurned = (s) => {
    const step = s.step.bind(s);
    let was = false;
    s.step = (x) => {
      if (x === 'info' && was) throw new LabError(PLANT);
      const r = step(x);
      if (x.startsWith('rotate')) { was = true; seen = r.error ?? null; }
      return r;
    };
  };
  const turned = new Walk({ model: 'E122', known: STOPS, limit: 12, plant: plantTurned });
  await turned.open();
  for (const x of ['wait:500', bag.find((y) => y.startsWith('rotate')), 'wait:500', 'info']) turned.step(x);
  await turned.settle();
  t.ok(turned.counts.input === 0 && turned.findings.length === 1 && turned.findings[0].script?.join(' ') === 'rotate:down info', `a stop past a turned monitor: ${turned.counts.input} inputs not taken (${seen}), ${JSON.stringify(turned.findings)}`);
  return t;
}
export async function walkControlsChild() {
  const r = await spawnPool(process.execPath, [SELF, '--controls'], { env: { ...process.env, OM_EMU_MODEL: 'E122' } });
  try { return JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { return { checks: 1, bad: [`the controls' child: exit ${r.status}: ${(r.stderr + r.stdout).slice(-600)}`] }; }
}

export async function functionsGate(part = null) {
  const t = tester();
  await Promise.all(partOf(FUNCTION_BODIES, part).map(async (m) => {
    const docs = await Promise.all(Array.from({ length: FUNCTION_PARTS }, async (_, i) => {
      const w = await walk(m, ['--walk', 'functions', '--parts', String(FUNCTION_PARTS), '--part', String(i + 1)]);
      clean(t, w, `${m}, functions ${i + 1}/${FUNCTION_PARTS}`);
      return w.doc;
    }));
    const b = docs[0]?.functions?.button, tried = docs.flatMap((d) => d?.functions?.tried ?? []);
    t.ok(b?.values.length >= FUNCTIONS_MIN && b.values.every((v) => tried.includes(v)), `${m}: ${tried.length} functions tried of ${b?.key}'s ${b?.values.length} (setting ${b?.setting}; at least ${FUNCTIONS_MIN})`);
    const other = docs.flatMap((d) => d?.functions?.other ?? []);
    t.ok(other.length === 0, `${m}: ${b?.key}'s press takes another function than the one set: ${JSON.stringify(other)}`);
  }));
  return t;
}

export async function menuGate() {
  const t = tester();
  await Promise.all(Object.entries(MENU_PAGES).map(async ([m, page]) => {
    const w = await walk(m, ['--walk', 'menu', '--pages', String(page)]), rows = w.doc?.menu?.rows ?? [];
    clean(t, w, `${m}, menu page ${page}`);
    const lost = rows.filter((r) => r.what === 'not reached').map((r) => r.at);
    t.ok(!lost.length, `${m}, menu page ${page}: rows not reached: ${lost.join()}`);
    t.ok(rows.filter((r) => r.what === 'opened').length >= 2 && rows.some((r) => r.what.startsWith('changed')), `${m}, menu page ${page}: ${rows.length} rows, none opened or changed: ${JSON.stringify(rows).slice(0, 600)}`);
    if (TAB_ROWS[m]) t.ok(rows.filter((r) => r.what !== 'not reached' && /^P\d+\.\d+$/.test(r.at)).length === TAB_ROWS[m], `${m}, menu tab ${page}: not its ${TAB_ROWS[m]} rows: ${rows.map((r) => r.at).join()}`);
  }));
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? null;
  partNamed(which, ['--units', '--gate', '--controls', '--functions', '--menu']);
  if (which === '--controls') console.log(JSON.stringify(await walkControls()));
  else {
    let bad = 0;
    for (const [opt, name, fn] of [['--units', 'walk units', walkUnits], ['--gate', 'known stops and a leg per lineage', walkGate], ['--gate', 'walk controls', walkControlsChild],
      ['--functions', 'every function of a button', functionsGate], ['--menu', 'a menu page per body', menuGate]]) {
      if (which !== null && which !== opt) continue;
      const r = await fn();
      console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
      r.bad.forEach((x) => console.log('  ', x));
      bad += r.bad.length;
    }
    process.exitCode = bad ? 1 : 0;
  }
}
