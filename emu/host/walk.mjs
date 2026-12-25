// Walks of a stock body through the scripted session (host/session.mjs), looking for the inputs nobody thought of. The
// command line is bin/walk.mjs, the suite's part test/test_walk.mjs, the stops known and who owns each walkstops.mjs.
// Three walks share this driver:
//   keys        a seeded random walk of the body's own controls: `legs` legs of `steps` tokens, each leg on a session of
//               its own, so a leg's tokens and what they meet do not depend on the others
//   menu        every page of the menu (RIGHT from the first), each on a session of its own: OK on every row, OK on
//               every row of what it opens, a change (DOWN, OK) below that, MENU back
//   functions   every value the setting of a button may take (the firmware's own allowed list): the value set, the
//               button pressed, a detent of the main dial, the button again, a half press
// Each step's record is sorted (sortRecord):
//   stop        the lab or the firmware cannot run on, or the step failed in a way no other kind names
//   refusal     the same, the message naming what the lab does not have (Unported, 'which the lab does not run')
//   blocked     the camera application waits for good (src/lab/appwait.mjs)
//   osd         the OSD engine refused a picture (the record's osd_errors)
//   frame       the frame at the step's end was refused, so the picture stands still (the record's frame_error)
//   frozen      MENU and then a half press left a menu's screen as it was, picture and GUI state, where a half press goes
//               back to the shooting screen: the GUI answers no key (frozen)
//   input       the input was not taken, dropped, or its control is not wired: counted, not a finding
// A finding is any of them but input. It carries the tokens since its session's start, cut by halves (shrink) to the
// shortest script found that still ends in the same finding, printed as a bin/session.mjs command.
// The table (walkstops.mjs) is held both ways: a finding with no row fails the walk (knownRow null), and a row whose
// script no longer ends in its finding fails the replay of the table (held false), so a fix takes its row out.
// Nothing here is random but by the seed and nothing looks at the wall clock: the same arguments give the same tokens.
// Node-only (host/).
import { openSession, TokenError } from './session.mjs';

export const SETTLE = 400;             // --settle of every session here, and of the commands printed
export const FINDINGS = ['stop', 'refusal', 'blocked', 'osd', 'frame', 'frozen'];

// ---- pure: a record's kind, a message's signature, the tokens, the shrinking, the table (test_walk.mjs walkUnits)

const NOT_TAKEN = /^the input was not taken: |^the player dropped |not wired/;
const NAMED = /\bUnported\b|which the lab does not|the lab does not (?:run|have|model)/;
// a session record's {kind, text}, or null for a step that did what it should. frame_error first: a session that fails
// such a step says the same refusal in its error
export function sortRecord(r) {
  if (r.app_blocked) return { kind: 'blocked', text: r.error };
  if (r.osd_errors) return { kind: 'osd', text: `the OSD engine refused ${Object.keys(r.osd_errors).sort().join(', ')}` };
  if (r.frame_error) return { kind: 'frame', text: String(r.frame_error) };
  if (r.ok) return null;
  const text = String(r.error);
  return { kind: NOT_TAKEN.test(text) ? 'input' : NAMED.test(text) ? 'refusal' : 'stop', text };
}

// the last three of a session's records, [the one before, MENU's, S1's], as a frozen menu's finding, or null
export function frozen(records) {
  const [a, menu, s1] = records.slice(-3), still = (x) => x.ok && x.gui === a.gui && x.frame === a.frame;
  if (!s1 || menu.token !== 'menu' || s1.token !== 's1' || !/^SS_MENU\//.test(a.gui ?? '') || !still(menu) || !still(s1)) return null;
  return { kind: 'frozen', text: `MENU and S1 leave ${a.gui} and its picture as they are` };
}

// What of a message is the same however the session came to it: its first line without the error's class, the step's
// name, the counts and times that follow from the script, a blocked task's stack, and the address of an illegal
// instruction (fault 7), where a jump to a wrong address ends (E148's second popup: another one after every other script,
// X), so a body's illegal instructions are one finding, whose places say which; every other address stays
export const signature = (text) => String(text).split('\n')[0].replace(/^(?:[A-Z]\w*(?:Error|Refused): )+/, '')
  .replace(/^UI_IN group \d+(?:'s GIO pins)?: /, '').replace(/^(?:(?:step (?:key|dial|switch) .*?|WAIT:\d+|tick|idle slice to \d+ ns): )+/, '')
  .replace(/\bstep \d+-[^:;,)]*/g, 'step').replace(/\b\d+ sets meanwhile\b/g, 'sets meanwhile')
  .replace(/ for [\d.]+ s of lab time \(since [\d.]+ s\)/, '').replace(/; return addresses .*/, '')
  .replace(/stopped at 0x[0-9a-f]{8} \(disasm 0x[0-9a-f]{8}\) fault=7: .*/, 'stopped at an illegal instruction (fault=7)').replace(/#\d+/g, '#').trim().slice(0, 400);

// 32 bits of a string (FNV-1a and a final mix)
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
// The token of step i of a leg: each of the bag's [token, weight] draws a time from the seed, the leg, the step and its
// own name, and the first one wins (an exponential race: a token's share is its weight's). A control the lab gains or
// loses so changes only the steps it wins or won, not the whole walk
export function pickToken(bag, seed, leg, i) {
  let best = null, at = Infinity;
  for (const [token, w] of bag) {
    const t = -Math.log((hash(`${seed}/${leg}/${i}/${token}`) + 1) / 2 ** 32) / w;
    if (t < at) { at = t; best = token; }
  }
  return best;
}

// The shortest list found that still fails: first the last 2, 4, 8, ... tokens alone (most stops need only what came just
// before, and a short list is a short run), else the whole; then chunks of half of that, of a quarter, ... down to one
// token are left out while fails(list) stays true. The last token, the one that stops, is always kept. limit: fails()'s
// calls at most. {tokens (null: not even the whole list fails), runs, done (false: the runs ran out)}
export async function shrink(tokens, fails, limit = 40) {
  let list = null, runs = 0;
  for (let n = 2; list === null; n *= 2) {
    const last = n < tokens.length ? tokens.slice(-n) : [...tokens];
    if (runs >= limit) return { tokens: null, runs, done: false };
    runs++;
    if (await fails(last)) list = last; else if (last.length === tokens.length) return { tokens: null, runs, done: true };
  }
  for (let n = Math.max(1, (list.length - 1) >> 1); ; n = Math.max(1, n >> 1)) {
    let cut = false;
    for (let i = 0; i < list.length - 1;) {
      const less = [...list.slice(0, i), ...list.slice(Math.min(i + n, list.length - 1))];
      if (runs >= limit) return { tokens: list, runs, done: false };
      runs++;
      if (await fails(less)) { list = less; cut = true; } else i += n;
    }
    if (n === 1 && !cut) return { tokens: list, runs, done: true };
  }
}

// The table's row of a finding on a body: its kind and its text a part of the signature; null: unknown. A message that is
// the same wherever it happens (an event storm's) says nothing of the place: the finding's script, or its tokens, then
// end in the row's script too
const PLACELESS = /^event storm: /;
export const knownRow = (rows, model, f) => rows.find((k) => k.model === model && k.kind === f.kind && signature(f.text).includes(k.text)
  && (!PLACELESS.test(k.text) || (f.script ?? f.tokens ?? []).slice(-k.script.length).join(' ') === k.script.join(' '))) ?? null;
const rowName = (k) => (k ? k.script.join(' ') : null);

export const command = (model, tokens, more = []) => ['node emu/bin/session.mjs', '--model', model, '--nvram off', '--settle', SETTLE, ...more, ...tokens].join(' ');

// The parts of a body's walk (bin/walk.mjs --parts) as one result: each finding once, with its shortest script
export function joinParts(parts) {
  const doc = { ...parts[0], counts: { steps: 0, sessions: 0, input: 0 }, cpu_s: 0, findings: [], rows: [], errors: [] };
  delete doc.trace;
  for (const p of parts) {
    if (p.error) { doc.errors.push(p.error); continue; }
    for (const k of Object.keys(doc.counts)) doc.counts[k] += p.counts[k];
    doc.cpu_s += p.cpu_s;
    doc.rows.push(...p.rows ?? []);
    if (p.functions && p !== parts[0]) { (doc.functions ??= { ...p.functions, tried: [], other: p.functions.other && [] }).tried.push(...p.functions.tried); doc.functions.other?.push(...p.functions.other ?? []); }
    if (p.menu && p !== parts[0]) (doc.menu ??= { pages: p.menu.pages, rows: [] }).rows.push(...p.menu.rows);
    for (const f of p.findings ?? []) {
      const old = doc.findings.find((x) => x.kind === f.kind && signature(x.text) === signature(f.text) && rowName(x.known) === rowName(f.known));
      if (!old) { doc.findings.push({ ...f }); continue; }
      old.times += f.times;
      old.at = [...new Set([...old.at, ...f.at])];
      if (f.script && f.script.length < (old.script?.length ?? Infinity)) old.script = f.script;
    }
  }
  return doc;
}
// what of a result is a failure: a part that did not end, a finding with no row, a row that is not held
export const verdictOf = (doc) => doc.errors.length + doc.findings.filter((f) => !f.known).length + doc.rows.filter((r) => !r.held).length;

// ---- the driver: one session at a time, each step sorted

const HANG_MS = 500, HANG_WAIT = 'wait:5000';         // an endless wait this old at a step's end is given appwait's bound
export class Walk {
  // plant(session): called on each new session (a test's planted fault); known: the table's rows; say(line)
  constructor({ model, known = [], limit = 40, plant = null, say = () => {} }) {
    Object.assign(this, { model, known, limit, plant, say });
    this.s = null; this.alive = false; this.hint = null; this.findings = []; this.counts = { steps: 0, sessions: 0, input: 0 }; this.trace = [];
  }
  async session() {
    const s = await openSession({ model: this.model, nvram: 'off', settle: SETTLE, goOn: true });
    if (s.player) s.player.trim_keep = 20000;           // the menu's texts are read from the draws since the last clear
    this.plant?.(s);
    return s;
  }
  async open() {
    this.close();
    this.s = await this.session();
    this.counts.sessions++;
    this.tokens = [];
    this.alive = this.s.first.ok;
    if (this.alive) return true;
    this.find(sortRecord(this.s.first) ?? { kind: 'stop', text: 'the start failed' }, 'open');
    return false;
  }
  close() { this.alive = false; try { this.s?.close(); } finally { this.s = null; } }
  // one token: its record with sorted ({kind, text} or null) and alive (the session runs on; false at once on one that
  // does not). A token the body does not have is a TokenError, thrown: the walks take their tokens from the body's controls
  step(token, at = null) {
    if (!this.alive) return { ok: false, sorted: null, alive: false };
    let r;
    try { r = this.s.step(token); } catch (e) {
      if (e instanceof TokenError) throw e;
      r = { ok: false, error: `${e.name}: ${e.message}`, gui: null, frame: null };
    }
    this.counts.steps++;
    const sorted = sortRecord(r) ?? frozen(this.s.records), alive = this.alive = !this.s.stopped() && !r.app_blocked && sorted?.kind !== 'frozen';
    if (sorted?.kind === 'input') this.counts.input++; else this.tokens.push(token);
    this.trace.push([token, r.gui, r.frame, sorted?.kind ?? null]);
    if (sorted && sorted.kind !== 'input') this.find(sorted, at);
    const w = alive && token !== HANG_WAIT ? this.s.player?.app_wait?.pending() ?? null : null;
    if (w !== null && w.for_ns >= HANG_MS * 1e6) { const h = this.step(HANG_WAIT, at); if (!h.alive) return h; }
    return { ...r, sorted, alive };
  }
  find(sorted, at) {
    const f = { ...sorted, at: [at], tokens: [...this.tokens], hint: this.hint }, sig = signature(f.text);
    f.known = knownRow(this.known, this.model, f);
    const old = this.findings.find((x) => x.kind === f.kind && signature(x.text) === sig && x.known === f.known);
    if (old) { old.times++; if (!old.at.includes(at)) old.at.push(at); if (f.tokens.length < old.tokens.length) old.tokens = f.tokens; return; }
    this.findings.push({ ...f, times: 1 });
  }
  // what a script ends in on a session of its own, as bin/session.mjs runs it: the first finding's {kind, text}, null
  // where every step passes, or an input refused on the way (kind input)
  async replay(tokens) {
    const s = await this.session();
    this.counts.sessions++;
    let got = s.first.ok ? null : sortRecord(s.first);
    try {
      for (const t of tokens) {
        if (got !== null) break;
        try { got = sortRecord(s.step(t)) ?? frozen(s.records); } catch (e) { if (e instanceof TokenError) throw e; got = { kind: 'stop', text: `${e.name}: ${e.message}` }; }
      }
    } finally {
      const sum = s.close();
      if (got === null && !sum.ok) got = sortRecord({ ...s.records.at(-1), ok: false, error: sum.failed.message });
    }
    return got;
  }
  // a row of the table: its script on a session of its own ends in its finding still: {row, held, got}
  async held(row) {
    const got = await this.replay(row.script);
    return { row, held: got !== null && knownRow([row], row.model, { ...got, tokens: row.script }) !== null, got };
  }
  // the findings against the table: each gets its row (known) or its shortest script (script; null: the tokens without
  // the inputs that were not taken do not end in it again on a session of their own)
  async settle({ all = false } = {}) {
    this.close();
    for (const f of this.findings) {
      const row = f.known = knownRow(this.known, this.model, f);
      if (row && !all) { f.script = row.script; continue; }
      const sig = signature(f.text), fails = async (list) => { const g = await this.replay(list); return g !== null && g.kind === f.kind && signature(g.text) === sig; };
      const from = f.hint && await fails(f.hint) ? f.hint : f.tokens;       // hint: the script a directed walk would have written
      const r = from.length ? await shrink(from, fails, this.limit) : { tokens: null, done: true };
      Object.assign(f, { script: r.tokens, shrunk: r.done });
      if (!row && r.tokens) f.known = knownRow(this.known, this.model, f);        // (a placeless message: the shortest script is a row's)
    }
    return this.findings;
  }
}

// ---- keys

// the weights of the controls a walk presses, by id and by kind; a control in neither is not pressed: the raw UI_IN keys
// (fw_*: the service tools' and the harness's), the power lever (it ends the session), the grips' and the vertical grip's
const WEIGHT = { s1: 2, s2: 2, menu: 4, ok: 5, play: 4, info: 3, up: 3, down: 4, left: 3, right: 4, lv: 0.5, lever: 0.5, monitor: 0.25, rotate: 0.25,
  js_press: 0.5, js_up: 0.25, js_down: 0.25, js_left: 0.25, js_right: 0.25 };
const KIND_WEIGHT = { key: 1, modedial: 1, posswitch: 0.5 };
const TOUCH = { across: 8, down: 6, weight: 1.5 };       // taps on a grid of the panel, their weight together
export async function keyBag() {
  const { CONTROLS } = await import('../src/lab/play.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const { HAS_TOUCH } = await import('../src/lab/display.mjs');
  const bag = [['wait:1000', 1]];
  for (const c of CONTROLS) {
    if (c.status !== 'wired' || c.id.startsWith('grip')) continue;
    if (c.id === 'main_dial' || c.id === 'sub_dial') { bag.push([`${c.id}:+1`, 3], [`${c.id}:-1`, 2]); continue; }
    const w = WEIGHT[c.id] ?? KIND_WEIGHT[c.kind];
    if (w === undefined) continue;
    bag.push([['modedial', 'posswitch'].includes(c.kind) ? `switch:${c.id}+1` : c.kind === 'switch' ? `${c.id}:down` : c.id, w]);   // (a two-level switch's press alone moves it to its other level: the release is no input of it, and as one refused it would leave the token out of the script)
  }
  if (MODEL_INFO.touch !== false && HAS_TOUCH) {
    const [w, h] = MODEL_INFO.panels.tft, n = TOUCH.across * TOUCH.down;
    for (let k = 0; k < n; k++) {
      const x = Math.floor((k % TOUCH.across + 0.5) * w / TOUCH.across), y = Math.floor((Math.floor(k / TOUCH.across) + 0.5) * h / TOUCH.down);
      bag.push([`touch:${x},${y}`, TOUCH.weight / n]);
    }
  }
  return bag;
}
// a leg's start: the shooting screen at rest, on every second leg with a picture on the card
export const legStart = (leg) => (leg % 2 ? ['wait:1500'] : ['wait:1500', 's2', 'wait:1500']);
export async function keysWalk(w, { seed = 1, legs = 2, steps = 25, first = 0 } = {}) {
  for (let leg = first; leg < first + legs; leg++) {
    const at = `seed ${seed} leg ${leg}`;
    if (!await w.open()) continue;
    const bag = await keyBag();
    for (const t of legStart(leg)) w.step(t, at);
    for (let i = 0; i < steps && w.alive; i++) w.step(pickToken(bag, seed, leg, i), at);
  }
}

// ---- functions

// the button whose setting has the longest list of functions, of the keys wired on the body: {key, setting, values}, read
// by the application's own button map (src/fw/buttons.mjs). Where several have it the last of the lab's rows, one of the
// plain function buttons, and not REC: with Lens Info or Live GND set, E147's REC did neither, where AEL/AFL did (X)
export async function functionButton(s) {
  const { A, IMAGE_BASE, isUnmapped } = await import('../src/fw/model.mjs');
  const { buttonMap } = await import('../src/fw/buttons.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { CONTROLS } = await import('../src/lab/play.mjs');
  const at = { lookup: A(0x5104D084), getter: A(0x5104BD2B), xlat: A(0x60E48E60) };
  if (Object.values(at).some(isUnmapped)) return null;
  const map = buttonMap(loadImage(), at, IMAGE_BASE);
  let best = null;
  for (const c of CONTROLS) {
    if (c.kind !== 'key' || c.status !== 'wired' || !c.uiin) continue;
    const setting = map.resolve(c.uiin[3]).row?.[0];
    const d = setting ? s.player.session.lab.descriptor(setting) : null;
    if (!d || d.type === 6 || !d.keys || d.values) continue;
    if (best === null || d.keys.length >= best.values.length) best = { key: c.id, setting, values: [...d.keys] };
  }
  return best;
}
export const PER_SESSION = 8;          // the values tried on one session at most: a stop's script stays short
export async function functionsWalk(w, { part = 1, parts = 1, only = null } = {}) {
  if (!await w.open()) return { button: null, tried: [], other: [] };
  const button = await functionButton(w.s), { BY_ID } = await import('../src/lab/play.mjs');
  w.close();
  if (button === null) return { button, tried: [], other: [] };
  const { A, isUnmapped } = await import('../src/fw/model.mjs'), step = A(0x5104BE42);
  const dial = BY_ID.get('main_dial')?.status === 'wired' ? ['main_dial:+1', 'main_dial:-1'] : [];
  // reads: the values the application's value-to-function step takes at the first press; other: the values it did not
  // take there (the sweep would have pressed something else); null on a body whose build has no place for the step
  const mine = button.values.filter((v) => only === null || only.includes(v)).filter((_, i) => i % parts === part - 1), tried = [], other = isUnmapped(step) ? null : [], reads = [];
  let rest = null, here = 0;
  for (const v of mine) {
    if (!w.alive) {
      if (!await w.open()) break;
      if (other) w.s.player.session.lab.observe(step, (l, r) => reads.push(r.d0 >>> 0), 'T-WALKFN');
      rest = w.step('wait:1500');
      here = 0;
    }
    const at = `${button.key} ${button.setting}=${v}`, set = w.step(`SET:${button.setting}=${v}`, at);
    if (set.ok && set.setting?.value !== v) w.find({ kind: 'stop', text: `${at} reads ${set.setting?.value} back` }, at);
    reads.length = 0;
    w.step(button.key, at);
    if (other && !reads.includes(v)) other.push(v);
    for (const t of [...dial, button.key, 's1']) w.step(t, at);
    const end = w.step('wait:1000', at);
    tried.push(v);
    // a function that leaves the screen other than it was may hide what the next ones do (E147's Lens Info after 2133 and
    // 36 opened nothing, X): the next value then gets a session of its own
    if (end.frame !== rest.frame || end.gui !== rest.gui || ++here === PER_SESSION) w.close();
  }
  return { button, tried, other };
}

// ---- menu

const REASON = /following reason/, ROWS_MAX = 12, PAGES_MAX = 60;
export async function menuWalk(w, { pages = null, part = 1, parts = 1, depth = 2 } = {}) {
  const { MenuWalk, screenTexts } = await import('../src/lab/menuwalk.mjs');
  const { SETTING_SET } = await import('../src/lab/menu.mjs');
  const { STATE_SHOOTING } = await import('../src/lab/play.mjs');
  let sets = [];
  const play = () => w.s.player.session, shooting = () => play().lab.state() === STATE_SHOOTING;
  const reader = new MenuWalk({ press() {}, frame: () => play().frame('boundary'), draws: () => play().lab.draw_log });
  // the screen: its texts (page numbers and single letters left out) and its list's rows and cursor (null: not read)
  const screen = () => {
    let texts = [];
    try { texts = screenTexts(play().lab.draw_log, play().frame('boundary')); } catch { return { texts: [], rows: 1, cursor: null, names: [] }; }
    const list = reader.longest({ texts });
    let cursor = null;
    if (list.length) { try { cursor = reader.list({ texts, frame: play().frame('boundary'), box: (b) => b }, list[0]).cursor; } catch { /* a screen whose list has no bar */ } }
    return { texts: texts.map((t) => t.text).filter((x) => x.length > 1 && !/^\d+\.$/.test(x)), rows: Math.min(ROWS_MAX, Math.max(1, list.length)), cursor, names: list.map((t) => t.text) };
  };
  // two screens are the same page: their texts but the value column's, a refusal's box apart
  const same = (a, b) => {
    if (a.texts.some((x) => REASON.test(x)) !== b.texts.some((x) => REASON.test(x)) || Math.abs(a.texts.length - b.texts.length) > 1) return false;
    if (!a.texts.length || !b.texts.length) return a.texts.length === b.texts.length;
    const B = new Set(b.texts);
    return a.texts.filter((x) => B.has(x)).length >= 0.6 * Math.max(a.texts.length, b.texts.length);
  };
  const press = (k, at) => w.step(k, at).alive;
  const go = async (path) => {
    if (!await w.open()) return false;
    play().lab.observe(SETTING_SET, (l, r) => sets.push(r.d0), 'T-WALKSET');
    return ['wait:1500', ...path].every((t) => press(t, 'the way'));
  };
  const out = { pages: null, rows: [] };
  // the pages: RIGHT from the first until its texts come back
  let todo = pages;
  if (todo === null) {
    if (!await go(['menu'])) return out;
    const first = screen();
    let n = 1;
    for (; n < PAGES_MAX && press('right', `P${n}`); n++) if (same(screen(), first)) break;
    out.pages = n;
    todo = Array.from({ length: n }, (_, k) => k).filter((k) => k % parts === part - 1);
  }
  const row = (at, name, what) => { out.rows.push({ at, name, what }); w.say(`   ${at} ${name ?? '?'}: ${what}`); };
  const show = (x) => x.texts.join('|'), changed = () => (sets.length ? `changed ${[...new Set(sets)].join(', ')}` : 'nothing');
  for (const p of todo) {
    const path = ['menu', ...Array(p).fill('right')], seen = new Set();
    // the cursor to row n of the screen shown; from: where it is if the frame does not say
    const move = (n, from, at) => {
      const c = screen().cursor ?? from;
      for (let k = Math.abs(n - c); k > 0; k--) press(n > c ? 'down' : 'up', at);
      return w.alive;
    };
    // the cursor on row idx.at(-1) of the screen homes.at(-1), which OK on row idx[k] of homes[k] opens: back by MENU
    // where that ends there, else from the page (the menu opened again keeps it), else on a new session
    const reach = async (homes, idx, at) => {
      const last = homes.at(-1), n = idx.at(-1);
      for (let b = 0; w.alive && b < homes.length + 3 && !shooting() && !same(last, screen()); b++) press('menu', at);
      if (w.alive && same(last, screen()) && !shooting()) return move(n, Math.max(0, n - 1), at);
      if (w.alive && !shooting()) w.hint = [...w.hint, 'menu', 's1'];
      if (w.alive && !shooting()) press('s1', at);       // MENU did not lead back: a half press leaves the menu, or it is frozen
      if (w.alive) press('menu', at);
      for (const fresh of [false, true]) {
        if (fresh ? !await go(path) : !w.alive) continue;
        let there = true;
        for (let k = 0; there && k < homes.length; k++) there = same(homes[k], screen()) && move(idx[k], 0, at) && (k === homes.length - 1 || press('ok', at));
        if (there) return true;
      }
      return false;
    };
    const explore = async (homes, idx, name) => {
      const home = homes.at(-1);
      for (let r = 0; r < home.rows; r++) {
        const at = `${name}.${r}`;
        if (r > 0 && !await reach(homes, [...idx, r], at)) { row(at, home.names[r] ?? null, 'not reached'); continue; }
        const here = screen(), label = here.names[here.cursor] ?? home.names[r] ?? null;
        sets = [];
        w.hint = [...path, ...[...idx, r].flatMap((n) => [...Array(n).fill('down'), 'ok'])];
        if (!press('ok', at)) { row(at, label, 'stopped'); continue; }
        const t = screen();
        if (t.texts.some((x) => REASON.test(x))) { row(at, label, `refused: ${t.texts.at(-1).replace(/\s+/g, ' ')}`); continue; }
        if (shooting()) { row(at, label, 'left the menu'); continue; }
        // a value's choices drawn over the page leave its rows on the screen
        const over = t.names.join('|') === home.names.join('|');
        if (over && t.texts.length <= home.texts.length + 1) { row(at, label, changed()); continue; }
        row(at, label, 'opened');
        if (!over && !seen.has(show(t)) && homes.length < depth) {
          seen.add(show(t));
          await explore([...homes, t], [...idx, r], at);
          continue;
        }
        sets = [];
        w.hint = [...w.hint, 'down', 'ok', 'wait:1000'];
        for (const k of ['down', 'ok', 'wait:1000']) press(k, at);
        row(`${at}+`, null, w.alive ? changed() : 'stopped');
      }
    };
    if (await go(path)) await explore([screen()], [], `P${p}`);
  }
  return out;
}
