// The play runtime's Player (session lifecycle, status and frame publishing,
// the input FIFO with its gating rules, lab time between inputs (after_lab_time, the B7 gate
// hold, H-TOUCHGAP), every input type, power and control, the session log and --replay, and the wall
// pacing of --idle wall (pace_step, H-IDLE) and wait_result), without threads or HTTP: submit() queues, tick() takes one
// input or one paced slice. The input queue has put, get_nowait, get(timeout), qsize and items:
// headless it is an ArrayQueue, whose get never waits (nothing can arrive while the loop runs), so run() refuses to
// spin with nothing queued and a host that runs the loop on an event loop (the browser player's web/driver.mjs) waits
// between ticks instead; the node host (host/labworker.mjs) runs Player.run in a worker thread on a queue that blocks
// (host/portqueue.mjs). The mutants (--x-mutant, negative
// controls) sit at the sites they break.
// env: the lab env (rom, resBlock, createHash, beginSession, ...) plus wallClock() (monotonic seconds:
// the wall-clock fields, which the recordings strip, the 0.3 s page-order deadline, and under --idle wall the pacing and
// touch_gap's user gap when the page sends no t_client), logSink(name, text) (session.jsonl / session.json; optional),
// readReplay(path) (the --replay file's text, and for a .jsonl the S-NVRAM record and the controls' start positions
// beside it: a missing one throws an error whose code is 'ENOENT', replayNvramRecord, replayCarried, replayCardOut), and for a host that publishes (the browser player):
// onStatus(doc) after
// every published status, onFrame(w, h, raw, meta) after every published frame (raw: the composite's little-endian
// words, the host's to keep, one array per frame; meta {seq, device, lab_ns, sha16}), and asyncHost (true: an input that overtook its
// page's order makes a blocking next_input return null instead of polling until the deadline, so the host's own wait
// lets the missing input arrive), and refuseUnported (true: a debug token whose implementation throws
// Unported before it ran anything, WINDOWS on a host without env.deflate, is answered as a refused input, the session
// running on, instead of ending the host's loop; the browser player sets it, the node gates keep the throw). The node
// host (host/) adds queue (a blocking queue), flags (an Int32Array on shared memory: [1] stop, [2] signalled, read and
// written through the stop and signalled fields), onResult(seq, res) (finish: the host keeps the results), onStop()
// (set_stop), and onLogEntry(entry) / onLogUpdate(entry) / onLogTrim(n) (the in-memory session log: an entry appended,
// its frame field set after the lab time that followed it, the oldest n dropped), and debugHost ({openSink, disasm,
// resolvePath}: the live debug route's trace files and disassembler, host/debughost.mjs). Either host may add patch:
// the summary of the patch overlay rom and resBlock were made with (src/fw/patch.mjs applyPatches), which the status
// and session.json then carry as their patch field (absent without one), so a patched run is never taken for stock.
// note(text): a line for the user, where a --replay leaves its log (run_replay; optional).
// Debug inputs ({type: 'debug', op, ...}, --debug-api only) go to the live debug route (src/debug/live.mjs), made at the
// first one: they run between ticks, outside the session log and the B7 gate, and answer with the result's debug field;
// a halted session ticks only debug inputs and controls (the others wait held, in their order).
// Card reads ({type: 'cardfiles', op, path?}, the players' Card panel) go to env.cardView (web/cardfiles.mjs, the
// host's reader of the card's files): between ticks, with or without a session, outside the session log and the B7
// gate, answering with the result's card field (card_files). So does {type: 'sessionlog'} (the players' Save session,
// session_log): the session so far as a file --replay runs, in the result's log field. And {type: 'hdmiframe', after?}
// (the players' HDMI picture, hdmi_picture): the HDMI output's picture as it stands, its size, lab time and sha in the
// result's hdmi field, its pixels to the host's onHdmiFrame(w, h, raw, meta) just before (raw and meta as onFrame's).
// Files put on the running camera's card ({type: 'cardput', files: [{path?, base64, date?}], replace?}, the Card panel's
// Add pictures, a session's card-put: and card-photo:) are an input of the camera's (card_put): in the log by their
// names on the card, sizes and digests, without their bytes, so that a replay cannot put them (replay_put).
import * as P from './play.mjs';
import { PlaySession, PlayError, E143_FAMILY, BY_ID, KEPT_SWITCHES, KEPT_BODY_SWITCHES, MODE_DIAL, B7_GATE, envVar, usbRefusal, batteryRefusal, slot2Refusal } from './play.mjs';
import { fromBase64 } from './usbstore.mjs';
import { LabError, ValueError, KeyError } from './errors.mjs';
import { Unported } from '../core/mem.mjs';
import { HostStopped } from '../machine.mjs';
import { S } from '../core/cpu.mjs';
import { PORT_EXPANDER_CHANNEL } from './portexp.mjs';
import { MODEL, MODEL_INFO, LENS_DEFAULT, fact } from '../fw/model.mjs';
import { show } from '../util/show.mjs';
import { decimalInt, intLiteral } from '../util/parse.mjs';
import { base64Bytes, bytesBase64 } from '../util/bytes.mjs';
import { setKey } from '../util/tracejson.mjs';
import { LiveDebug, sessionSettext } from '../debug/live.mjs';
import { Debugger } from '../debug/debugger.mjs';
import { withoutSerial } from '../fw/settext.mjs';
import { memoryCard, memorySlot, cardImage } from './sdcard.mjs';
import { STORAGE, lockRefusal } from './storage.mjs';
import { fatStamp, CardFsError } from './cardfs.mjs';
import { recStandIns } from './rec.mjs';
import { AudioRing } from './audio.mjs';
import { patchLine } from '../fw/patch.mjs';
import { patchAudit } from './patchaudit.mjs';
import { nvramMasked, STATE_POWER_ON } from './menu.mjs';
import { recordNvram, replayNvram, replayStartFactorRefusal, nvramRecord } from './nvramdoc.mjs';
import { SLEEP_SETTING, SLEPT_TEXT } from './sleep.mjs';
import { EMPTY_TEXT, SHUTDOWN_REASON_EMPTY } from './battery.mjs';
import { HEAT_TEXT } from './heat.mjs';
import { CPU2_STAND_INS } from './cpu2.mjs';
import { CPU3_STAND_INS } from './cpu3.mjs';
import { CPU1_STAND_INS } from './cpu1.mjs';
import { WIFI_NATIVE_STAND_INS } from './wifimgr.mjs';
import { LOADER_STAND_INS } from './loader.mjs';
import { PLAY_NATIVE, PLAY_NATIVE_STAND_INS } from './playmod.mjs';
import { camappOf, LENS_MOUNT } from './camapp.mjs';
import { LATER } from './display.mjs';
import { sceneKey } from './scene.mjs';
import { takePhoto } from './scenephoto.mjs';
import { cpuFaultMode, cpuFaultsDoc } from '../core/cpufaults.mjs';
import { watchApp } from './appwait.mjs';
import { lastEnd, keptNotes, rejectedText } from './nvstate.mjs';
import { dspRead } from './dspmodel.mjs';
import { sessionFile, firmwareDoc, cardDoc, replayModelRefusal, replayFileRefusal, replayBatteryRefusal, replayJpegRefusal, replayOtherC3d, replayCards } from './sessionfile.mjs';

export const PNG_CACHE = 8, SLICE_NS = 50000000;
const GATE_SLICE_NS = 10000000, GATE_LIMIT_NS = 2000000000;
const SHORTEST_WAIT_NS = 2000;               // --replay (run_replay): a wait shorter than this ends after its target
export const BEHIND_NS = 250000000;
const CARD_SETTLE_NS = 3000000000;       // card_settle, card_put: H, longer than a picture's write takes
const CARD_PART = 8 << 20;              // H: card_part's bytes in one answer
// one cardput input: a file at most as large as the Card panel reads back (web/cardfiles.mjs FILE_MAX), all of them, and
// their number (H: each input is one JSON text, and the lab stands still while its files are written)
const PUT_FILE_MAX = 16 << 20, PUT_MAX = 64 << 20, PUT_FILES = 100;
const DIAL_CAP = 8, TOUCH_MIN_NS = 20000000, TOUCH_GAP_CAP_NS = 2000000000, TOUCH_TAP_CAP_NS = 320000000;
const ORDER_WAIT_S = 0.3;
export const TRIM_EVERY = 100;
const TIMER_MAX_MS = 2 ** 31 - 1;                // the longest setTimeout delay
// An input the JS lab cannot run and refuses before anything ran (env.refuseUnported): not a LabError.
class RefusedInput extends Error { constructor(m) { super(m); this.name = 'RefusedInput'; } }

// The input queue of a loop nothing can feed while it runs (the gates, the replays, the browser's Worker): get never
// waits. An Array, so the gates and the browser driver read its length and items as before.
export class ArrayQueue extends Array {
  static get [Symbol.species]() { return Array; }
  get canBlock() { return false; }
  put(x) { this.push(x); }
  get_nowait() { return this.length ? this.shift() : null; }     // null: empty
  get(_timeout) { return this.get_nowait(); }
  qsize() { return this.length; }
  items() { return [...this]; }
}

// The ?sync=1 results (by input seq, pruned to the newest 500) and their waiters: the Player's own when it
// runs headless or in the browser, the node host's main thread (host/proxy.mjs) when the Player runs in a worker.
// wait() is a promise of the result, or of null after timeout seconds or when stopped() holds at a notify: 0 or less
// answers at once, Infinity waits for the result (no timer). setTimeout holds at most 2^31 - 1 ms (a longer delay
// fires after 1 ms), so a longer wait re-arms.
export class ResultBox {
  constructor(stopped) {
    this.results = new Map();        // input seq -> result
    this.waiters = new Map();        // input seq -> [{resolve, timer}]
    this.stopped = stopped;
  }
  put(seq, res) {
    this.results.set(seq, res);
    if (this.results.size > 500) for (const k of [...this.results.keys()].sort((x, y) => x - y).slice(0, -500)) this.results.delete(k);
    if (this.waiters.size) this.notifyAll();
  }
  wait(seq, timeout = 120) {
    if (this.results.has(seq) || this.stopped() || timeout <= 0) return Promise.resolve(this.pop(seq));
    return new Promise((resolve) => {
      const w = { resolve, timer: null };
      const fire = () => { this.drop(seq, w); resolve(this.pop(seq)); };
      if (Number.isFinite(timeout)) {
        const end = performance.now() + timeout * 1000;
        const arm = () => {
          const left = end - performance.now();
          w.timer = left > TIMER_MAX_MS ? setTimeout(arm, TIMER_MAX_MS) : setTimeout(fire, Math.max(0, left));
        };
        arm();
      }
      if (!this.waiters.has(seq)) this.waiters.set(seq, []);
      this.waiters.get(seq).push(w);
    });
  }
  pop(seq) {
    const r = this.results.get(seq) ?? null;
    this.results.delete(seq);
    return r;
  }
  drop(seq, w) {
    const ws = this.waiters.get(seq);
    if (!ws) return;
    const i = ws.indexOf(w);
    if (i >= 0) ws.splice(i, 1);
    if (!ws.length) this.waiters.delete(seq);
  }
  // Wake the waiters whose result is in, or all of them once the Player stopped; each answers its result or null.
  // Stopping alone wakes nobody: a waiter answers at the next notify after it (a status or frame published, an input
  // finished, the host's own stop), so one whose input finishes first gets its record.
  notifyAll() {
    for (const k of [...this.waiters.keys()]) {
      if (!this.results.has(k) && !this.stopped()) continue;
      const ws = this.waiters.get(k);
      this.waiters.delete(k);
      for (const w of ws) { clearTimeout(w.timer); w.resolve(this.pop(k)); }
    }
  }
}
// A copy of an input without the given keys (its own '__proto__' key too, an ordinary key here).
function without(inp, drop) {
  const o = {};
  for (const [k, v] of Object.entries(inp)) if (!drop.includes(k)) setKey(o, k, v);
  return o;
}

// The first n code points of s; the JSON type of a value (as the messages name it).
const cut = (s, n) => { const cs = [...s]; return cs.length > n ? cs.slice(0, n).join('') : s; };
const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array);
const has = (o, k) => isDict(o) && Object.hasOwn(o, k);
const get = (o, k, d = null) => (has(o, k) ? o[k] : d);
export function jsonType(v) {
  if (v === null || v === undefined) return 'null';
  return Array.isArray(v) ? 'array' : typeof v;
}
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const round = (x, digits) => Math.round(x * 10 ** digits) / 10 ** digits;
// A JSON value in a message: its JSON text, at most n code points (JSON.stringify does not recurse, and an input may
// nest deeply); label(v) is a string as it is, another value so.
const brief = (v, n = 80) => cut(JSON.stringify(v) ?? 'null', n);
const label = (v) => (typeof v === 'string' ? v : brief(v));
const field = (inp, k, n = 80) => brief(get(inp, k), n);
const typeOf = (inp) => label(get(inp, 'type'));

// integer / detents_of / bit_value / client_key / control_of: input fields, or ValueError. integer and detents_of take
// integers only.
export function integer(inp, key) {
  const v = get(inp, key);
  if (!Number.isInteger(v)) throw new ValueError(`${typeOf(inp)} ${key}: ${brief(v)} is not an integer`);
  return v + 0;
}
function detents_of(inp) {
  const v = has(inp, 'detents') ? inp.detents : 1;
  return Number.isInteger(v) ? v + 0 : null;
}
function bit_value(inp, key = 'value') {
  const v = integer(inp, key);
  if (v !== 0 && v !== 1) throw new ValueError(`${typeOf(inp)} ${key}: ${field(inp, key, 40)} is not 0 or 1`);
  return v;
}
// The page an input comes from when it says which and its place in that page's order: client (1 to 64 characters)
// and cseq (a positive integer).
function client_key(inp) {
  const c = get(inp, 'client'), n = get(inp, 'cseq');
  if (typeof c === 'string' && [...c].length > 0 && [...c].length <= 64 && Number.isSafeInteger(n) && n > 0) return c;
  return null;
}
function control_of(inp) {
  const raw = get(inp, 'id'), cid = typeof raw === 'string' ? P.controlId(raw) : null;
  if (cid === null || !BY_ID.has(cid)) throw new ValueError(`${typeOf(inp)}: unknown control id ${field(inp, 'id')}`);
  return BY_ID.get(cid);
}
// The integer after the colon of a token (WAIT_UNTIL:ns, GET:id), by parse (src/util/parse.mjs), or ValueError.
function tokenInt(tok, parse) {
  const [name, text = '', ...rest] = tok.split(':');
  if (rest.length) throw new ValueError(`${name}: ${show(tok.slice(name.length + 1))} is not an integer`);
  const v = parse(text);
  if (v === null) throw new ValueError(`${name}: ${show(text)} is not an integer`);
  return v;
}
// The parts of a step record the page and the session log keep.
const LIGHT_KEEP = ['n', 'token', 'kind', 'indices', 'messages', 'state_before', 'state_after', 'panels', 'engine_commands', 'errlog',
  'writes', 'seconds', 'control', 'action', 'uiin', 'camseq', 'gestures', 'tp_status', 'touch_posted', 'cafwd', 'mode_dial_index', 'position', 'device',
  'set', 'wait', 'get', 'tp_image', 'held_ms', 'uiin_decoded', 'dial_unread', 'dispq', 'keymap', 'switch', 'info', 'state_from', 'from_state',
  'ca_posts', 'power_save', 'cardput', 'sleep', 'own_off', 'supply_cut', 'settings_text', 'battery', 'heat'];
export function light(rec) {
  if (rec === null || rec === undefined) return null;
  const st = rec.state || {};
  const out = {};
  for (const k of LIGHT_KEEP) if (Object.hasOwn(rec, k)) out[k] = rec[k];
  out.writes = (rec.writes ?? []).map((w) => [w.id, w.d1, w.a1, w.ret]);
  out.state = { gui: st.gui ?? null, gui_name: st.gui_name ?? null, panel: st.panel ?? null, screen: st.screen ?? null, menu: st.menu ?? null };
  return out;
}
// A log entry for the status: a settings file's text is in the log alone
const forStatus = (e) => (e.input.type === 'settingstext' ? { ...e, input: textSize(e.input) } : e);
const textSize = (inp) => (typeof inp.load === 'string' ? { ...inp, load: `${inp.load.length} bytes` } : inp);
// Counts by reason in first-seen order (the dropped inputs), published as an object.
class Counts extends Map {
  add(k, n = 1) { this.set(k, (this.get(k) ?? 0) + n); }
  toObject() { return Object.fromEntries(this); }
}
// A --replay file: one document {inputs: [entry, ...]} when its name ends in .json (session.json), else one entry per
// non-blank line (session.jsonl). An entry is {input: {...}, lab_ns?, idx?, idle_slices?}; lab_ns, when given, an
// integer; idle_slices a list of them (log_input). A malformed file is a ValueError.
function replayEntries(file, text) {
  const name = String(file).split('/').at(-1);
  const parse = (t, where) => {
    try { return JSON.parse(t); } catch (e) { throw new ValueError(`--replay ${file}${where}: ${e.message}`); }
  };
  let entries;
  if (name.endsWith('.json') && name !== '.json') {
    const doc = parse(text, '');
    if (!isDict(doc)) throw new ValueError(`--replay ${file}: a JSON ${jsonType(doc)}, not an object`);
    entries = has(doc, 'inputs') ? doc.inputs : [];
    if (!Array.isArray(entries)) throw new ValueError(`--replay ${file}: inputs is a JSON ${jsonType(entries)}, not an array`);
  } else {
    entries = [];
    text.split(/\r\n|\r|\n/).forEach((line, i) => { if (line.trim()) entries.push(parse(line, ` line ${i + 1}`)); });
  }
  entries.forEach((e, i) => {
    if (!isDict(e) || !isDict(e.input)) throw new ValueError(`--replay ${file}: entry ${i + 1}: not an object with an input object`);
    const t = get(e, 'lab_ns');
    if (t !== null && !Number.isSafeInteger(t)) throw new ValueError(`--replay ${file}: entry ${i + 1}: lab_ns ${brief(t)} is not an integer`);
    const slices = get(e, 'idle_slices');
    if (slices !== null && !(Array.isArray(slices) && slices.every(Number.isSafeInteger)))
      throw new ValueError(`--replay ${file}: entry ${i + 1}: idle_slices ${brief(slices)} is not a list of integers`);
  });
  return entries;
}
// A --replay document's patch overlay against this run's (env.patch, src/fw/patch.mjs): the reason to refuse the
// replay, or null. A session.json that records a patch (its patch field: the session ran on patched firmware) is
// refused without one, so its inputs never replay silently on the stock blocks; a session.jsonl records no patch and
// is not checked, and a malformed file is replayEntries' to report.
export function replayPatchRefusal(file, text, patch) {
  const name = String(file).split('/').at(-1);
  if (patch || !name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  if (get(doc, 'patch') === null) return null;
  let what;
  try { what = patchLine(doc.patch); } catch { what = 'a patch overlay'; }
  return `--replay ${file}: the session ran on patched firmware (${what}): refused without --patch (give the same --patch FILE, or --main FILE, again)`;
}

// A --replay document's time model against this run's (play's --time, src/dev/sched.mjs): the reason to refuse the
// replay, or null. Under machine time the instructions move the lab clock, so the logged lab times of the inputs
// fall elsewhere in the firmware's run under the other model; a session.json whose args name a time other than this
// run's is refused. A log that names none (a session.jsonl, a session.json made before --time was recorded) is not
// checked.
export function replayTimeRefusal(file, text, time) {
  const name = String(file).split('/').at(-1);
  if (!name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  const logged = isDict(doc) && isDict(doc.args) ? doc.args.time ?? null : null;
  if (logged === null || logged === time) return null;
  return `--replay ${file}: the session ran with --time ${show(logged)}: refused with --time ${time} (give --time ${show(logged)} again)`;
}
// A --replay document's control camapp against this run's (play's --camapp; 'auto' and absent are the body's default,
// camapp.mjs CAMAPP_DEFAULT): the reason to refuse the replay, or null. The camapps run different code for the same
// inputs, so a session.json whose args name a camapp other than this run's is refused; a log of play before
// 2026-12-03 names '1', the default then, so on E143 it asks for --camapp 1 (docs/hle-gaps/4.3.md 4.3.30). A log that
// names none (a session.jsonl, a session.json made before --camapp was recorded) is not checked.
export function replayCamappRefusal(file, text, camapp) {
  const name = String(file).split('/').at(-1);
  if (!name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  const logged = isDict(doc) && isDict(doc.args) ? doc.args.camapp ?? null : null;
  if (logged === null || camappOf(logged) === camappOf(camapp)) return null;
  return `--replay ${file}: the session ran with control camapp ${camappOf(logged)} (--camapp ${show(logged)}): refused with control camapp ${camappOf(camapp)} (give --camapp ${camappOf(logged)})`;
}
// A --replay document's --c3d against this run's (absent is 'stand-in', the default): the reason to refuse the replay,
// or null. With model the firmware's own tasks answer the C3D queue, so the same inputs give another session. A
// session.json whose args name none, one made before --c3d too, ran with the stand-in; one that names native is another
// om-emu's (sessionfile.mjs replayOtherC3d). A session.jsonl is not checked.
export function replayC3dRefusal(file, text, c3d) {
  const name = String(file).split('/').at(-1);
  if (!name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!isDict(doc) || !isDict(doc.args)) return null;
  const other = replayOtherC3d(file, doc), logged = doc.args.c3d ?? 'stand-in', run = c3d ?? 'stand-in';
  if (other !== null || logged === run) return other;
  return `--replay ${file}: the session ran with --c3d ${logged}: refused with --c3d ${run} (give --c3d ${logged})`;
}
// A --replay document's --lv-frames against this run's: the reason to refuse the replay, or null. With detection on the
// through image's frames give the AF another area and the display another subject frame (docs/hle-gaps/4.4.md 4.4.24), so
// the same inputs give another session. 'off' was the default before 'auto' was; a log whose args name none, one made
// before the option too, ran without the frames, as a Player without the key does. A session.jsonl is not checked, nor
// is a body whose TAKE is never native: no value of the option changes anything there
export function replayLvFramesRefusal(file, text, lvFrames) {
  const name = String(file).split('/').at(-1);
  if (!E143_FAMILY.includes(MODEL) || !name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!isDict(doc) || !isDict(doc.args)) return null;
  const logged = doc.args.lv_frames ?? 'off', run = lvFrames ?? 'off';
  if (logged === run) return null;
  return `--replay ${file}: the session ran with --lv-frames ${show(logged)}: refused with --lv-frames ${run} (give --lv-frames ${logged})`;
}
// ... and its --dml in the same way: with net or auto subject detection finds other subjects (docs/hle-gaps/4.6.md
// 4.6.42). A log whose args name none, one made before the option too, ran with the scene's
// (replayDml: the log's, which play.mjs takes where its user names none, as a session saved on the page has auto; null: a
// file that names no options)
export function replayDml(file, text) {
  const name = String(file).split('/').at(-1);
  if (!name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  return isDict(doc) && isDict(doc.args) ? doc.args.dml ?? 'scene' : null;
}
export function replayDmlRefusal(file, text, dml) {
  const logged = replayDml(file, text), run = dml ?? 'scene';
  if (logged === null || logged === run) return null;
  return `--replay ${file}: the session ran with --dml ${show(logged)}: refused with --dml ${run} (give --dml ${logged})`;
}
// ... and its --dsp against this run's in the same way: with model the pictures of the jobs are other ones
export function replayDspRefusal(file, text, dsp) {
  const name = String(file).split('/').at(-1);
  if (!name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!isDict(doc) || !isDict(doc.args)) return null;
  const logged = doc.args.dsp ?? 'stand-in', run = dsp ?? 'stand-in';
  return logged === run ? null : `--replay ${file}: the session ran with --dsp ${logged}: refused with --dsp ${run} (give --dsp ${logged})`;
}
// The lens a session on this body asks for (play.mjs lens_model_option: a key of src/lab/lenses.mjs), or null: none
// asked for, or a body with a built-in lens, where the option does nothing
export const lensAsked = (env) => (LENS_MOUNT ? envVar(env, 'lens_model', 'OM_EMU_LENS_MODEL') || null : null);
// The lens option (play.mjs lens_option): 'native' or 'stand-in'; as the session line has it (ui.mjs formatSessionText,
// v: what was asked for, if anything), 'option' where none was asked for and the native lens is an option
export const lensOption = (env) => envVar(env, 'lens', 'OM_EMU_LENS', LENS_DEFAULT);
export const lensShown = (v) => v || (LENS_DEFAULT === 'stand-in' ? 'option' : 'native');
// The battery a session asks for (--battery, OM_BATTERY; battery.mjs), or null: not given
export const batteryAsked = (env) => envVar(env, 'battery', 'OM_BATTERY', null);
// The start factor a session asks for (A-BCUT, nvstate.mjs) as its record of the kept state names it, since a replay
// needs the same (nvramdoc.mjs replayStartFactorRefusal): a text, or null for the default, 0
export function startFactorAsked(env) {
  const v = envVar(env, 'start_factor', 'OM_EMU_START_FACTOR', null), n = Number(v);
  return v === null || (n === 0 && v !== '') ? null : v === '' || Number.isNaN(n) ? String(v) : String(n);
}
// A --replay document's lens against this run's (lens: lensAsked): the reason to refuse the replay, or null. The lens
// sets the zoom steps and the apertures the exposure plan and the scene take, so the same inputs give another session
// with another lens. session.json's lens_model field names the lens asked for; a session.json without one ran with none
// asked for (one made on 2026-12-23, between the option and this field, may not have). A session.jsonl is not checked
export function replayLensRefusal(file, text, lens) {
  const name = String(file).split('/').at(-1);
  if (!name.endsWith('.json') || name === '.json') return null;
  let doc;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!isDict(doc)) return null;
  const logged = doc.lens_model ?? null;
  if (logged === lens) return null;
  const ran = logged === null ? 'no lens asked for' : `the lens ${show(logged)}`;
  return `--replay ${file}: the session ran with ${ran}: refused with ${lens === null ? 'none' : show(lens)} (give --lens ${logged ?? 'none'})`;
}
// A --replay file's record of the camera's kept state (S-NVRAM, src/lab/nvramdoc.mjs recordNvram): session.json's nvram
// field; for a session.jsonl, the session.nvram.json beside it (the Player writes it at each session's start, so a log
// whose session.json was never written replays too). null: the session ran without S-NVRAM, a blank camera at each
// start. read(path): the host's file read (env.readReplay); a missing companion is null, any other failure raises.
export function replayNvramRecord(file, text, read) {
  const name = String(file).split('/').at(-1);
  if (name.endsWith('.json') && name !== '.json') {
    let doc;
    try { doc = JSON.parse(text); } catch { return null; }          // replayEntries reports it
    return isDict(doc) && doc.nvram !== undefined ? nvramRecord(doc.nvram, file) : null;
  }
  const side = String(file).replace(/(\.jsonl)?$/, '.nvram.json');
  let t;
  try { t = read(side); } catch (e) { if (e?.code === 'ENOENT') return null; throw e; }
  let rec;
  try { rec = JSON.parse(t); } catch (e) { throw new ValueError(`--replay ${file}: ${side}: ${e.message}`); }
  return nvramRecord(rec, side);
}

// A --replay file's record of where the physical controls stood at its first session's start (the status's carried:
// a host that opens a Player per power-on, host/session.mjs, starts one after power:off with the positions the off
// left): session.json's carried field; for a session.jsonl, the session.carried.json beside it (open_session writes
// it at the first session's start). null: a start at the idle positions (no field, no companion). The shape is
// checked here, the positions against the body by PlaySession (play.mjs carried).
export function replayCarried(file, text, read) {
  const name = String(file).split('/').at(-1);
  let rec, where = file;
  if (name.endsWith('.json') && name !== '.json') {
    let doc;
    try { doc = JSON.parse(text); } catch { return null; }          // replayEntries reports it
    if (!isDict(doc) || doc.carried === undefined) return null;
    rec = doc.carried;
  } else {
    where = String(file).replace(/(\.jsonl)?$/, '.carried.json');
    let t;
    try { t = read(where); } catch (e) { if (e?.code === 'ENOENT') return null; throw e; }
    try { rec = JSON.parse(t); } catch (e) { throw new ValueError(`--replay ${file}: ${where}: ${e.message}`); }
  }
  const keys = ['mode_dial', 'creative_dial', ...KEPT_SWITCHES, ...KEPT_BODY_SWITCHES, 'lever'];
  if (!isDict(rec) || !Object.keys(rec).every((k) => keys.includes(k) && Number.isInteger(rec[k])) || !Number.isInteger(rec.mode_dial))
    throw new ValueError(`--replay ${file}: ${where === file ? 'its carried field' : where} ${show(rec)}: the controls' start positions ({${keys.slice(0, -1).join(', ')} or lever}, integers)`);
  return rec;
}

// A --replay file's record of the first card slot at its first session's start: true when the slot was empty (the
// host's card holder out: host/session.mjs --no-card, or a card:out that a power:off and restart carried), false when
// the card was in (no record: every start with the card in, and the logs written before the record existed).
// session.json's card_out field; for a session.jsonl, the session.card.json beside it (open_session writes it at the
// first session's start when the slot is empty).
export function replayCardOut(file, text, read) {
  const name = String(file).split('/').at(-1);
  let rec, where = file;
  if (name.endsWith('.json') && name !== '.json') {
    let doc;
    try { doc = JSON.parse(text); } catch { return false; }         // replayEntries reports it
    if (!isDict(doc) || doc.card_out === undefined) return false;
    rec = doc.card_out;
  } else {
    where = String(file).replace(/(\.jsonl)?$/, '.card.json');
    let t;
    try { t = read(where); } catch (e) { if (e?.code === 'ENOENT') return false; throw e; }
    try { rec = JSON.parse(t); } catch (e) { throw new ValueError(`--replay ${file}: ${where}: ${e.message}`); }
    rec = isDict(rec) ? rec.out : rec;
  }
  if (rec !== true && rec !== false) throw new ValueError(`--replay ${file}: ${where === file ? 'its card_out field' : where} ${show(rec)}: the first slot at the start (true: empty)`);
  return rec;
}

// Whether the first slot's card was locked then (host/session.mjs --card-locked, or a card:lock a restart carried):
// session.json's card_locked field; for a session.jsonl, the session.card.json beside it. A record that does not parse
// is replayCardOut's to report
export function replayCardLocked(file, text, read) {
  try {
    const json = /[^/]\.json$/.test(String(file));
    return (json ? JSON.parse(text).card_locked : JSON.parse(read(String(file).replace(/(\.jsonl)?$/, '.card.json'))).locked) === true;
  } catch { return false; }
}

// A --replay file's record of a kept card that was not blank at its first session's start (src/lab/cardkeep.mjs):
// {sectors, stored (sectors written)}, or null. session.json's card_kept field; for a session.jsonl, the
// session.card.json beside it. The card itself is not in the log and a replay starts with a blank one, so the host says
// so (host/playcli.mjs); nothing else reads it, and a record that does not parse is replayCardOut's to report.
export function replayCardKept(file, text, read) {
  try {
    const json = /[^/]\.json$/.test(String(file));
    const k = json ? JSON.parse(text).card_kept : JSON.parse(read(String(file).replace(/(\.jsonl)?$/, '.card.json'))).kept;
    return isDict(k) && Number.isInteger(k.sectors) && Number.isInteger(k.stored) ? k : null;
  } catch { return null; }
}

export class Player {
  constructor(a, env) {
    this.a = a;
    // the card in the first slot (storage.mjs) stays in or out of the slot across the player's sessions (a power
    // cycle) as the last session left it (the holder's out): the host's (env.card, OM_EMU_CARD), else one in memory
    // for the player's life
    this.env = STORAGE && !env.card ? { ...env, card: memoryCard() } : env;
    if (a.device === 'evf' && BY_ID.get('eye').status === 'not-wired') throw new ValueError(`--device evf: ${BY_ID.get('eye').reason}`);
    // the second slot (a body whose second slot the lab models): the host's card (env.card2, OM_EMU_CARD2), else
    // empty until a card input puts a card in, which then stays for the player's life; a host's second card on a
    // body whose second slot the lab does not model is refused, not left out
    if (env.card2 && !STORAGE?.slots) throw new ValueError(`a second card (OM_EMU_CARD2, OM_EMU_CARD2_SIZE): ${MODEL}'s second card slot is not modelled (src/fw/models.mjs card_fs.second_slot)`);
    if (STORAGE?.slots && !this.env.card2) this.env = { ...this.env, card2: memorySlot() };
    this.host_cards = { card: !!env.card, card2: !!env.card2 };
    this.nvram_record = null;        // S-NVRAM: what each session started from (session.json's nvram, nvram_use)
    if (env.nvram) this.nvram_use(env.nvram);
    this.wall = env.wallClock ?? (() => performance.now() / 1000);
    this.q = env.queue ?? new ArrayQueue();
    this.stop = false;
    this.stop_seen = false;          // the stop as the ?sync=1 waiters see it (set_stop)
    this.session = null;
    this.app_wait = null;            // the session's watch of the camera application's wait (src/lab/appwait.mjs), or null
    const cm = camappOf(a.camapp);                   // 'auto' or absent: camapp.mjs CAMAPP_DEFAULT (3 on E143, E146 and E147)
    this.camapp_components = cm === 2 || cm === 3;   // S-BOOTDONE / S-CPU3 too (control camapp 2): the HLS components run
    this.camapp_native_tra = cm === 3;               // control camapp 3: the components with the transaction path native (camapp.mjs TRAACK_KEPT)
    const pn = a.play_native ?? (cm === 3 ? 'auto' : 'off');
    this.camapp_play_native = pn === 'on' || (pn === 'auto' && cm === 3 && PLAY_NATIVE); // with camapp 3: auto-on where PLAY_NATIVE holds
    this.take_reply = cm === 3;      // S-TAKEPIC (camapp.mjs): control camapp 3's take-picture request answered; on with camapp 3 since 2026-12-03 (4.3.30; a test's control sets it false)
    this.cam_fe = false;             // --take probe or native: the camera front end (S-CAMFE; take.mjs H-CAMINIT2); off by default
    this.take_still = true;          // --take native: the take-picture request to TAKE_MAIN's still states (take.mjs, 4.1.33); the default since 4.1.33 round 3 (a test's control sets it false, or the mutant takepic-hold: S-TAKEPIC's hold before TAKE_MAIN)
    // --lv-frames: the through request's frames run (take.mjs S-THRSRC, 4.2.18, 4.2.21; with --mvr native a recording's too, 4.2.23), under auto while subject detection
    // does on the scene's live view (4.4.24). auto is the players' default; without the key (a recording made before
    // it, a test) off
    this.through_frames = { on: true, auto: 'auto' }[a.lv_frames ?? 'off'] ?? false;
    this.usb_start = null;           // 'out': the session starts with no USB cable, PC13 high (play.mjs; set by its tests)
    this.usb_host = false;           // S-USBHOST alone: a USB host behind the cable answers the driver's state query (set by its tests; --usb host sets both)
    this.usb_dps = false;            // A-SHIPDPS: the factory's shipping info DPS (4517) taken as 1, the USB select screen's (set by its tests)
    this.dial_writer = false;        // H-DIALSTEP for the dials in place of H-ENCINIT's encoder path (play.mjs dial_input; set by its tests, the control)
    this.phase = 'starting';
    this.error = null;
    this.status_seq = 0;
    this.status_doc = {};
    this.frame_seq = 0;
    this.frame = null;               // [png (null: no PNG here), device, lab_ns, sha16]
    this.box = new ResultBox(() => this.stop_seen);
    this.results = this.box.results; // input seq -> the result (?sync=1); empty when the host keeps them (env.onResult)
    this.answered_seq = undefined;   // with env.onResult: the seq of the last input answered
    this.frame_from = 0;             // the lab time its composite was asked for at (session_log)
    this.log = [];
    this.log_written = 0;
    this.log_count = 0;
    this.input_seq = 0;
    this.idle = a.idle;
    this.down = new Set();
    this.dropped = new Counts();
    this.last = { input: null, latency_ms: null, record: null };
    this.pace = [];                  // [wall, lab], the last 200 (pace_step)
    this.touch_last = null;
    this.client_next = new Map();
    this.client_wait = new Map();    // `${page}\0${cseq}` -> [page, cseq, wall deadline]
    this.current = null;
    this.held = [];
    this.signalled = false;
    this.out = a.out;
    this.slices = 0;
    this.frame_error = null;
    this.frames_refused = { count: 0, first: null };      // the composites refused since take_frames_refused()
    this.input_error = null;
    this.idle_taken = new Map();
    this.trim_keep = a.x_trim_keep || 2000;
    this.replay_m = null;
    this.replay_limit = null;
    this.idle_slices = [];           // the idle slices since the last log entry whose tick acted (log_input)
    this.log_ns = 0;                 // the lab time of the session's last log entry (session_log)
    this.a15_frames_closed = 0;
    this.replaying = false;
    this.live = null;                // the live debug route (debug_input), made at the first debug input
    this.patch_audit = null;         // a patch overlay's audit (open_session), and the patch's tasks started in any session
    this.slept = null;               // the camera switched itself off (sleep_end): {how, after_s, text}, until the next session
    this.own_off = null;             // its application powered it off (own_end): {reason, after, text}, likewise
    this.last_input = null;          // the session's last input but waits: {what, gui: the screen it was given on}
    this.woke_by = null;             // the key whose press woke it (wake), until its release
    this.reset_asked = null;         // the reset request the last session that failed ended with, or null (fail)
    this.off_positions = null;       // the physical controls' positions the power lever's off left, for the next power-on (power)
    this.settings_not_saved = null;  // the last power lever's off without the application's settings save: the statement (power)
    this.carried_record = null;      // where the first session's controls started (off_positions then): session.json's carried
    this.card_out_record = false;    // the first slot empty at the first session's start: session.json's card_out
    this.card_locked_record = false; // and its card locked: session.json's card_locked
    this.cards_start = { card: null, card2: null };   // the slots' cards then, {sectors, blank}: session.json's card, card2
    this.card_kept_record = null;    // the kept card at the first session's start, unless blank: session.json's card_kept
    this.unwound = false;            // a scripted session ended at a debug stop: nothing of it runs on (card_settle)
    this.opened = false;             // a session was opened (the first one's start is the log's)
    this.patch_tasks = new Set();
    this.mod_tasks = new Set();                   // H-MODCODE, over every session
    this.rec_ran = new Set();        // the recorder's stand-ins that ran in the closed sessions (rec.mjs): the card keeps their pictures
    this.shadow_ran = false;         // Shadow Adj ran in a closed session (S-SATMAP): the card keeps its files
    this.closed_stand_ins = null;    // the last closed session's stand_ins_in_use()
    this.closed_kept = [];           // what each closed session had to say of its kept state (nvstate.mjs keptNotes)
    this.scene_used = false;         // a scene input turned S-SCENE's live view on in any session (stays: S-SCENE in use)
    this.scene_published = null;     // the session's S-SCENE state at its last published frame (scene_moved)
    this.scene_published_step = 0;   // the moving layers' 1/15 s step at that frame
    this.blink_published = null;     // the highlight warning's blink at the last published frame (blink_turned)
    this.audio = new AudioRing();    // the sessions' sound as published (publish_audio), for GET /api/audio
    // --cpu-faults (env.cpuFaults, src/core/cpufaults.mjs): lenient, the default, the realm's assumption hits (the host
    // resets them at its start) in the status and session.json (cpu_faults); strict, neither has the key
    this.cpu_faults_lenient = cpuFaultMode(env.cpuFaults) !== 'strict';
    if (env.flags) {                 // the node host: stop and signalled live in shared memory (host/labworker.mjs)
      const f = env.flags;
      Object.defineProperty(this, 'stop', { get: () => Atomics.load(f, 1) !== 0, set: (v) => { Atomics.store(f, 1, v ? 1 : 0); }, enumerable: true });
      Object.defineProperty(this, 'signalled', { get: () => Atomics.load(f, 2) !== 0, set: (v) => { Atomics.store(f, 2, v ? 1 : 0); }, enumerable: true });
    }
  }
  // S-NVRAM through its recorder (src/lab/nvramdoc.mjs): the record goes into session.json and, at each session's
  // start, into session.nvram.json beside session.jsonl; null: none (S-SETSAVE)
  nvram_use(nv) {
    if (nv === null) {
      const { nvram: _, ...rest } = this.env;
      this.env = rest;
      this.nvram_record = null;
      return;
    }
    const r = recordNvram(nv, (rec) => this.env.logSink?.('session.nvram.json', JSON.stringify(rec)), (doc) => nvramMasked(this.env.rom, doc), startFactorAsked(this.env));
    this.env = { ...this.env, nvram: r.nvram };
    this.nvram_record = r.record;
  }
  // ---- session lifecycle
  opts() {
    const a = this.a;
    return { start: a.start, touch: a.touch, us_clock: a.us_clock, bgdraw: !a.no_bgdraw, mutant: a.x_mutant, a15: a.a15 ?? 'auto', hdmi: a.hdmi ?? 'off', audio: a.audio ?? 'auto',
      ...((a.usb ?? 'cable') !== 'cable' ? { usb: a.usb } : {}),   // --usb host: S-USBHOST and A-SHIPDPS, storage: usbstore.mjs (play.mjs PlaySession); absent by default
      ...((a.sleep ?? 'off') !== 'off' ? { sleep: a.sleep } : {}),   // the camera's own sleep (sleep.mjs); absent when off (the default, H-AWAKE)
      ...((a.heat ?? null) !== null ? { heat: a.heat } : {}), ...((a.pack_temp ?? null) !== null ? { pack_temp: a.pack_temp } : {}),   // the temperatures (heat.mjs); absent by default
      ...((a.rotate ?? 'auto') !== 'auto' ? { rotate: a.rotate } : {}),   // absent when auto (the default since 2026-11-23)
      ...((a.take ?? 'auto') !== 'auto' ? { take: a.take } : {}),   // TAKE's route (take.mjs); absent when auto (play.mjs: native on E143_FAMILY's camapp 3)
      ...((a.cpu2 ?? 'auto') !== 'auto' ? { cpu2: a.cpu2 } : {}),   // CPU 2 natively (cpu2.mjs); absent when auto (native on E143, E146 and E147)
      ...((a.irq ?? 'any') !== 'any' ? { irq: a.irq } : {}),   // another value goes on to PlaySession, which refuses it; absent by default (any)
      ...((a.cpu3 ?? 'auto') !== 'auto' ? { cpu3: a.cpu3 } : {}),   // CPU 3 natively (cpu3.mjs); absent when auto (native on E143_FAMILY with CPU 2)
      ...((a.cpu1 ?? 'auto') !== 'auto' ? { cpu1: a.cpu1 } : {}),   // CPU 1 natively (cpu1.mjs); absent when auto (native on E143_FAMILY with CPU 2)
      ...((a.wifi ?? 'stand-in') !== 'stand-in' ? { wifi: a.wifi } : {}),   // the wireless manager on CPU 1 (wifimgr.mjs); absent by default
      ...((a.ble ?? 'none') !== 'none' ? { ble: a.ble } : {}),   // a peer for its Bluetooth (blepeer.mjs); absent by default
      ...((a.mvr ?? 'stand-in') !== 'stand-in' ? { mvr: a.mvr } : {}),   // MOV_COMMAND at MVR_MAIN (mvrec.mjs); absent by default
      ...((a.jpeg ?? 'blocks') !== 'blocks' ? { jpeg: a.jpeg } : {}),   // a picture's file with all its detail (rec.mjs full_stream); absent when blocks (both players give full)
      ...((a.loader ?? 'stand-in') !== 'stand-in' ? { loader: a.loader } : {}),   // the section loads by the firmware (loader.mjs); absent when stand-in (the default)
      ...((a.c3d ?? 'stand-in') !== 'stand-in' ? { c3d: a.c3d } : {}),   // the C3D driver's own tasks (c3dnative.mjs); absent by default
      ...((a.dsp ?? 'stand-in') !== 'stand-in' ? { dsp: a.dsp } : {}),   // the image engine's jobs by their programs (dspmodel.mjs); absent by default
      ...((a.speaker_drc ?? 'off') !== 'off' ? { speaker_drc: a.speaker_drc } : {}),   // the sound IC's DRC on the speaker (codecfx.mjs, A-WM8946-4); absent by default
      ...((a.af ?? 'stand-in') !== 'stand-in' ? { af: a.af } : {}),   // FCS_IP, the phase AF's task (afnative.mjs); absent by default
      ...((a.dml ?? 'scene') !== 'scene' ? { dml: a.dml } : {}),   // what subject detection finds (mdetnet.mjs); absent by default
      ...((a.time ?? 'machine') !== 'machine' ? { time: a.time } : {}),   // lab: the lab clock alone (play.mjs PlaySession); absent when machine (the default since 2026-12-03, src/dev/sched.mjs)
      ...((a.insn_ns ?? null) !== null ? { insn_ns: a.insn_ns } : {}),   // its rate (A-INSNTIME); absent: 2 ns
      ...((a.creative_dial ?? null) !== null ? { creative_dial: a.creative_dial } : {}),   // the creative dial's start position
      ...((a.held ?? []).length ? { held: a.held } : {}),   // keys held down at power-on (play.mjs PlaySession: opts.held)
      ...(this.off_positions !== null ? { carried: this.off_positions } : {}),   // a power-on after the lever's off (power)
      ...(this.camapp_components ? { camapp_components: true } : {}), ...(this.camapp_native_tra ? { camapp_native_tra: true } : {}),
      ...(this.camapp_native_tra && this.camapp_play_native ? { camapp_play_native: true } : {}), ...(this.cam_fe ? { cam_fe: true } : {}), ...(this.take_still ? { take_still: true } : {}),
      ...(this.through_frames ? { through_frames: this.through_frames } : {}),
      ...(this.camapp_native_tra && this.take_reply ? { camapp_take_reply: true } : {}),
      ...(this.usb_start !== null ? { usb_start: this.usb_start } : {}), ...(this.usb_host ? { usb_host: true } : {}), ...(this.usb_dps ? { usb_dps: true } : {}), ...(this.dial_writer ? { dial_writer: true } : {}) };
  }
  start_tab() {
    const a = this.a, tab = a.tab.split(',').map(decimalInt);
    if (tab.length !== 3 || tab.includes(null)) throw new ValueError(`--tab ${show(a.tab)}: three integers T,P,C`);
    return tab;
  }
  // the session open_session enters, no lab made yet: an option this body does not take is refused here (a ValueError),
  // which a host can ask before it starts one (host/playcli.mjs startRefusal)
  new_session(tab = this.start_tab()) {
    const a = this.a;
    return new PlaySession(this.env, { opts: this.opts(), lang: a.lang, device: a.device, start: tab, out: `${a.out}/shots`, tag: 'play',
      a15: (a.a15 ?? 'auto') === 'on' });
  }
  open_session() {
    this.lever_off_kept = false;                      // power(): the lever's off a session kept on (the USB cable in)
    this.slept = this.woke_by = null;                 // sleep_end, wake
    this.own_off = this.last_input = null;            // own_end
    this.set_phase('starting');
    const tab = this.start_tab();
    const first = !this.opened;
    if (first) {                               // the log's start: a replay starts its first session there (replayCarried)
      this.opened = true;
      this.carried_record = this.off_positions;
      if (this.off_positions !== null) this.env.logSink?.('session.carried.json', JSON.stringify(this.off_positions));
      // and the first card slot, when it starts empty (the holder's out; replayCardOut)
      this.card_out_record = !!STORAGE && this.env.card?.out === true;
      // and its card's lock switch, when it is set (the holder's locked; replayCardLocked)
      this.card_locked_record = !!STORAGE && this.env.card?.locked === true;
      // and a kept card with something on it (replayCardKept)
      const kept = STORAGE && this.env.card?.kept ? this.env.card.open() : null;
      if (kept?.data.size) this.card_kept_record = { sectors: kept.sectors, stored: kept.data.size };
      if (this.card_out_record || this.card_kept_record || this.card_locked_record) this.env.logSink?.('session.card.json', JSON.stringify({ out: this.card_out_record, ...(this.card_locked_record ? { locked: true } : {}), ...(this.card_kept_record ? { kept: this.card_kept_record } : {}) }));
    }
    const s = this.new_session(tab);
    // env.onPlaySession (the session replayer's recorder): the session and its lab as they stand right
    // after enter returned or raised (a failed enter closes and nulls the lab).
    try { s.enter(); } finally {
      if (first && s.storage) this.cards_start = { card: s.storage.card_start, card2: s.storage.card2_start };
      this.env.onPlaySession?.(this, s, s.lab ?? null);
    }
    const rejected = s.lab?.store_log?.nvram?.rejected ?? [];
    if (rejected.length) this.env.note?.(rejectedText(rejected));
    this.off_positions = null;                 // taken by this session (its status: carried)
    this.settings_not_saved = null;
    this.frame_from = 0;
    this.log_ns = 0;
    this.idle_slices = [];
    s.on_idle_tick = (t) => { this.idle_slices.push(t); };
    this.session = s;
    this.app_wait = watchApp(s.lab, () => !!s.camapp?.sleeper?.asleep || s.sleeping());   // the application stands in its own queue's wait here, at the shooting screen
    this.patch_audit = patchAudit(s.lab);      // a patch overlay's audit after the bring-up (src/lab/patchaudit.mjs)
    this.down.clear();
    this.touch_last = null;
    this.pace = [];                            // the new session's lab time starts again
    this.anchor();
    this.publish_frame();
    // the start's step can end with the GUI still in POWER_ON and nothing drawn yet (docs/hle-gaps/4.1.md 4.1.32; X: E147
    // restarted with its settings kept): there is no picture then, which is not a composite refused
    if (this.frame_error !== null && s.lab.state() === STATE_POWER_ON) {
      this.frame_error = null;
      this.frames_refused.count -= 1;
      if (this.frames_refused.count === 0) this.frames_refused.first = null;
    }
    this.set_phase('running');
  }
  close_session() {
    if (this.patch_audit) this.patch_audit_doc();      // the session's patch tasks, kept for session.json
    if (this.live !== null) this.live.closed();
    if (this.session !== null) {
      this.card_settle();
      this.publish_audio();
      this.a15_frames_closed += this.session.a15_frames;
      for (const n of this.session.storage?.rec?.ran ?? []) this.rec_ran.add(n);
      if (this.session.lab?.sim?.m?.devices?.imgpipe?.sat_runs) this.shadow_ran = true;
      this.closed_stand_ins = this.stand_ins_in_use();
      try { this.closed_kept = this.kept_notes(); } catch (x) { if (!(x instanceof LabError || x instanceof Unported || x instanceof HostStopped)) throw x; }   // (a machine that refuses its reads: the session still closes)
      try { this.session.close(); } finally { this.session = null; this.app_wait = null; }
    }
    this.scene_published = null;                       // the next session's scene is its own
    this.scene_published_step = 0;
  }
  // what the player's sessions had to say of the kept state, the open one's last (nvstate.mjs keptOfRun takes them)
  kept_notes() {
    const lab = this.session?.lab ?? null, now = lab !== null && lab.sim?.m?.current?.() !== false ? keptNotes(lab) : null;     // (a machine another one has taken the place of reads nothing)
    return now === null ? [...this.closed_kept] : [...this.closed_kept, now];
  }
  // A session that ends (a stop, a restart, a lens change) while its card is being written runs on until the card is at
  // rest, CARD_SETTLE_NS of lab time at most, so that the kept card (src/lab/cardkeep.mjs), or a card in a file in
  // either slot (host/card.mjs fileCard), has the last picture. Not after an error, not where a debug stop's end left
  // the machine inside a call (unwound, host/session.mjs), and not in a session whose cards are in memory, whose lab
  // time and log stay as they were
  card_settle() {
    const s = this.session, st = s.storage;
    const writes = [[this.env.card, st?.card], [this.env.card2, st?.second?.card]].some(([host, card]) => host?.unsettled && card?.dirty);
    if (!writes || this.phase === 'error' || this.unwound) return;
    try {
      const end = s.lab.lab_time() + CARD_SETTLE_NS;
      while (!st.settled() && s.lab.lab_time() < end) s.idle_slice(s.lab.lab_time() + SLICE_NS);
    } catch (e) { if (!(e instanceof LabError)) throw e; }     // not at rest: Storage.close keeps the card before it
  }
  anchor() {
    this.w_a = this.wall();
    this.l_a = this.session ? this.session.lab.lab_time() : 0;
  }
  // ---- publishing
  set_phase(phase, error = null) {
    if (this.replaying && ['running', 'busy', 'waiting-gui', 'off'].includes(phase)) phase = 'replaying';
    this.phase = phase;
    if (error !== null) this.error = error;
    this.publish_status();
  }
  publish_status() {
    const s = this.session, a = this.a;
    const idle_taken = {};
    for (const [k, v] of this.idle_taken) idle_taken[typeof k === 'number' ? '0x' + k.toString(16).padStart(4, '0') : String(k)] = v;
    const doc = { phase: this.phase, ...(this.replaying ? { replaying: true } : {}), error: this.error, queue: this.q.qsize() + this.held.length, idle: this.idle, last: this.last,
      dropped: this.dropped.toObject(), frame_seq: this.frame_seq, pace: this.pace_ratio(), stand_ins: this.stand_ins_in_use(), ...(this.a.jpeg === 'full' ? { jpeg: 'full' } : {}),   // (jpeg: for sources.mjs)
      ...(s?.camapp && Object.keys(s.camapp.play_unanswered).length ? { play_unanswered: { ...s.camapp.play_unanswered } } : {}),   // S-PLAYSEQ's and S-PLAYCOMP's gaps met (camapp.mjs), absent with none
      us_clock: a.us_clock, touch: a.touch, mutant: a.x_mutant, frame_error: this.frame_error, input_error: this.input_error,
      idle_taken, log_tail: this.log.slice(-12).map(forStatus), ...(this.camapp_components ? { camapp_components: true } : {}),   // absent when off: the recorded documents
      ...(s?.hdmi_port && s.lab ? { hdmi: s.hdmi_status() } : {}),                                        // --hdmi on only, likewise
      ...(s?.opts?.usb_host && s.lab ? { usb: s.usb_host_doc() } : {}),                                   // --usb host only, likewise
      ...(s?.audio_hw ? { audio: s.audio_hw.status() } : {}),                                           // --audio on only, likewise
      ...(s?.movie_sound?.() ? { movie_sound: { source: s.sound_in?.source ?? null } } : {}),            // the 16 bodies whose movies alone take a sound input (camapp.mjs movsound)
      ...(this.live !== null ? { debug: this.live.status() } : {}),                                     // after a debug input only
      ...(this.env.patch ? { patch: this.env.patch } : {}),                                              // a patch overlay only
      ...(this.patch_audit ? { patch_audit: this.patch_audit_doc() } : {}),                              // likewise, once the lab is up
      ...(s?.lab?.sim?.strict ? { strict: s.lab.sim.strict.doc() } : {}),                                // --strict on only (src/lab/strict.mjs)
      ...(this.slept !== null ? { slept: this.slept } : {}),                                             // likewise: the camera's own sleep (--sleep on)
      ...(s?.sleeping?.() ? { asleep: true } : {}),                                                      // likewise: it sleeps within the session (H-SUSPEND)
      ...(s?.fwupdate?.running ? { update: s.fwupdate.doc() } : {}),                                     // likewise: a firmware update from the card (fwupdate.mjs)
      ...(this.own_off !== null ? { own_off: this.own_off } : {}),                                       // likewise: its application's own power-off
      ...(s !== null && this.lever_off_kept ? { power_lever: 'off' } : {}),                              // only while the lever is off and the session goes on (power)
      ...(this.settings_not_saved !== null ? { settings_not_saved: this.settings_not_saved } : {}),        // likewise, until the next session
      ...(this.cpu_faults_lenient ? { cpu_faults: cpuFaultsDoc() } : {}),                                  // --cpu-faults lenient only
      ...(this.env.nvram && s?.lab?.store_log?.nvram ? { nvram: { loaded: [...s.lab.store_log.nvram.loaded], saves: s.lab.store_log.nvram.saves.length, ...(s.lab.store_log.nvram.rejected.length ? { rejected: [...s.lab.store_log.nvram.rejected] } : {}), ...(lastEnd(s.lab) ? { last_end: lastEnd(s.lab) } : {}) } } : {}) };   // S-NVRAM only: the stores restored, the saves, the stores with no good image
    if (s !== null && s.lab !== null) {
      const blocked = this.phase === 'error' ? null : this.app_blocked();
      if (blocked !== null) doc.app_blocked = blocked;                                                   // only while it is
      try { Object.assign(doc, s.status()); } catch (e) {
        if (!(e instanceof LabError)) throw e;          // a JS failure is never a status_error
        doc.status_error = cut(e.message, 300);
      }
    }
    this.status_seq += 1;
    doc.seq = this.status_seq;
    this.status_doc = doc;
    if (this.env.onStatus) this.env.onStatus(doc);
    this.box.notifyAll();
  }
  // the camera application blocked for good (src/lab/appwait.mjs), or null
  app_blocked() {
    if (this.session?.fwupdate?.running) return null;          // the update's request waits for a reply that never comes (fwupdate.mjs)
    try { return this.app_wait?.blocked() ?? null; } catch (e) { if (!(e instanceof LabError)) throw e; return null; }
  }
  // the tasks that started in a modification's loaded code (H-MODCODE), as run-time addresses
  mod_tasks_doc() {
    for (const t of this.session?.lab?.lt?.mod_tasks ?? []) this.mod_tasks.add(t);
    return [...this.mod_tasks].map((t) => '0x' + (t >>> 0).toString(16).padStart(8, '0'));
  }
  // the audit after the bring-up and the tasks the patch made that started (H-PATCHTASK)
  patch_audit_doc() {
    for (const t of this.session?.lab?.lt?.patch_tasks ?? []) this.patch_tasks.add(t);
    return { ...this.patch_audit, tasks: [...this.patch_tasks].map((t) => '0x' + (t >>> 0).toString(16).padStart(8, '0')) };
  }
  pace_ratio() {
    if (this.pace.length < 2) return null;
    const [w0, l0] = this.pace[0], [w1, l1] = this.pace[this.pace.length - 1];
    return w1 > w0 ? round((l1 - l0) / 1e6 / Math.max(1e-6, (w1 - w0) * 1000), 3) : null;
  }
  // machine-owned time in use (--time machine, the default; src/dev/sched.mjs): the session's machine, else the options
  machine_time() { return this.session?.lab?.sim?.m?.machineTime ?? ((this.a.time ?? 'machine') === 'machine'); }
  // whether the body takes H-JSINJECT (UI_IN's code entry branches on the multi-selector's codes: play.mjs
  // uiin_inject_codes, apply_uiin_layout; E147's and most older builds' do not, docs/hle-gaps/4.7.md 4.7.33)
  js_wired() { return [...BY_ID.values()].some((c) => c.kind === 'inject' && c.status !== 'not-wired'); }
  // the open session's; with none open the last one's, as it was at its close: what a step that then failed had used
  // stays in its summary (most rows below are read from the session)
  stand_ins_in_use() {
    if (this.session === null && this.closed_stand_ins !== null) return [...this.closed_stand_ins];
    const a = this.a;
    const used = [this.session?.uiin_init ? 'H-UIININIT' : 'H-UIINRING', 'H-UIIN', 'S-KEYBITS', 'H-G4SET', ...(this.session?.encoder ? ['H-ENCINIT', 'A-ENC-1'] : []), ...(this.session?.encoder?.rows.every((r) => r.channel !== null) ? [] : ['H-DIALSTEP']), ...(this.js_wired() ? ['H-JSINJECT'] : []), 'SWITCH', 'H-POWER', 'S-HEAP',
      'S-TAKEOVER', 'H-CONNECT', ...(this.session?.eye_sensor ? ['H-EYESTART', ...(this.session.eye_sensor.f.poll ? ['S-EYEPROX'] : ['H-EYEPIN', 'S-EYECHIP'])] : ['H-EYESTATE']), 'H-IPIINIT', 'A-IPI', ...(this.session?.cpu2 ? CPU2_STAND_INS.filter((x) => x !== 'H-CPU2LOADER' || !this.session.loader) : ['S-CPU2']), ...(this.session?.loader ? LOADER_STAND_INS : []),
      ...(this.session?.cpu3 ? CPU3_STAND_INS.filter((x) => x !== 'S-DISPQ3' || !this.session.lab?.display_task) : []), ...(this.session?.cpu1 ? this.session.cpu1.standIns ?? CPU1_STAND_INS.filter((x) => (x !== 'H-SEG910' || this.session.cpu1.segs_after8.length) && (x !== 'H-CPU1SEG8' || !this.session.loader)) : [])];
    if (this.session?.cpu3?.face?.queues.size) used.push('H-CPU3FACE', 'S-FACEDICT');          // the block has the face tasks (face.mjs)
    if (this.session?.cpu3?.face?.offers) used.push('S-TAKEFACE', 'S-FACEENG', 'A-FACEENG-1');  // an image was given to them
    if (this.session?.cpu1?.dsp?.ready) used.push('H-DSPINIT', 'S-DSPLOAD');                 // CPU 1's AF second stage, High Res Shot's composition, Live ND's sum or Live GND's asked for (dspeng.mjs; S-HIRESCOMP, S-NDSUM and S-GNDSUM are rec.mjs's)
    if (this.session?.cpu1?.dsp?.unit?.runs) used.push('S-DSPENG', 'A-DSPENG-1');
    if (this.session?.af) used.push('H-FCSTASKS', 'H-AFFRAME', 'H-AFLENS', 'H-AFSYNC', 'A-AFFRAME-1');                      // --af native (afnative.mjs)
    if (this.session?.af?.jobs) used.push('S-PFC', 'A-PFC-1', 'A-PFC-2', 'S-AFMAP', 'A-AFMAP-1');                          // it has ranged
    if (a.x_mutant !== 'no-aeinit') used.push('H-AEINIT');
    if ((a.a15 ?? 'auto') !== 'off') used.push('A15');
    if (this.session?.lab) used.push('H-IRQSTUB');                                        // interrupts at any boundary (kernel.mjs)
    if (this.session?.lab?.fault_report) used.push('S-NMIREPORT', 'A-NMIPC');                // --cpu-faults report (nmi.mjs)
    if (this.session?.lab?.lt?.task_psw) used.push('H-TASKPSW');                            // kernel.mjs TASK_PSW (the mutant no-taskpsw: 0)
    if (a.x_mutant !== 'no-dispq') used.push('S-DISPQ');                                     // with K-DISPTASK too: the DISPLAY task's replies to queue 6 (disptask.mjs)
    if (this.session?.lab?.display_task) used.push('K-DISPTASK', 'H-DISPSEND');            // OM_EMU_DISPLAY=task (disptask.mjs)
    if (this.session?.lab?.change_task) used.push('K-CHGTASK');                            // DISPLAY_CHANGE as a kernel task (disptask.mjs)
    if (this.session?.lab?.display_task?.vsync_waits) used.push('K-DISPVSYNC');            // the DISPLAY task's vsync waits in the kernel (disptask.mjs)
    used.push('H-GUIBYAPP', 'S-CAMAPP', 'S-MODACK', 'S-RVSTANDBY', ...(this.camapp_native_tra ? [] : ['S-TRAACK']), ...(this.session?.camapp?.relseq_retired?.() ? [] : ['S-RELSEQ']), 'S-CARD', ...(this.session?.lens ? [] : ['S-LENS']), 'S-EXPOSE', ...(this.session?.sleep ? ['H-TTIMER', ...(this.session.sleep.suspend ? ['H-SUSPEND', ...(this.session.sleep.suspend.precon_tid !== null ? ['H-PRECONTASK'] : [])] : ['H-SLEEP'])] : ['S-LONGTIMER']), ...(this.session?.camapp?.kept_awake ? ['H-AWAKE'] : []), ...(this.session?.cpu3 ? [] : ['S-DISPFRAME']), ...(this.session?.camapp?.df_task ? ['H-DFTASK'] : []), 'S-TAKEFRAME', ...(this.session?.camapp?.take?.native_route ? [] : ['S-AFOSD']), ...(this.session?.cpu3 ? [] : ['S-CPU3']), 'S-RECVIEW', this.env.nvram ? 'S-NVRAM' : 'S-SETSAVE', ...(this.session?.lab?.store_chain ? [] : ['H-STOREINIT']), ...(this.session?.monitor_normal && !this.session?.camapp?.outdisp_answers ? [] : ['S-OUTDISP']), ...(this.session?.camapp?.animation_ends ? ['S-ANIMATION'] : []), 'S-THROUGH', ...(this.session?.camapp?.play_native ? PLAY_NATIVE_STAND_INS : ['S-PLAYSEQ', 'S-PLAYCOMP', 'S-PLAYVIEW']), ...(this.camapp_components && !this.camapp_native_tra ? ['S-BOOTDONE'] : []));   // the camera application runs natively
    if ((a.device ?? 'tft') === 'evf' && a.x_mutant !== 'evf-store-after-open') used.push('H-STOREFIRST');   // :2521
    if (!a.no_bgdraw && !this.session?.lab?.bgdraw_native) used.push('S-BGDRAW');     // (control camapp 3: native)
    if (this.idle === 'wall') used.push('H-IDLE');
    if (a.touch !== 'off') used.push('H-TPINIT', ...(this.session?.tp_start === false ? [] : ['H-TPSTART']), 'S-TPREG', this.session?.lab?.tp_int ? 'A-TPINT' : 'S-TPINT', ...(this.session?.gpio_tp_native ? [] : ['S-GPIO-TP']), 'H-TOUCHGAP');   // A-TPINT: the INT on GIO pin 110 (play.mjs tp_int_check)
    if (a.touch === 'gui' && !this.session?.app_touch) used.push('S-TOUCHMAP');   // not where the application forwards them (play.mjs app_touch)
    used.push(a.us_clock === 'reads' ? 'H-USCOUNT' : 'A-USLAB');                              // the us clock from the reset
    const mtime = this.machine_time();
    if (mtime) used.push('A-INSNTIME', 'A-TIMESLICE', 'H-RUNTOPAST', 'H-LABWAIT');   // machine-owned time (--time machine, the default)
    if (mtime && (this.session?.cpu2 || this.session?.cpu1)) used.push('A-CORETIME', 'A-COREWAKE');   // ... with the other cores
    if (this.session?.lab?.sim?.m?.devices?.timer2) used.push('A-TMR2');                    // the E118 family's second timer unit
    // the image sensor stand-in's live view: through the TH API (H-REQ), or on the kind-3 VSC the lab's IMG1 attach
    if (this.scene_used) used.push('S-SCENE', 'A-SCENENOISE-1');
    if (this.scene_used || this.session?.playview_attached) used.push(...(this.session?.lab?.img_path?.includes('S-K3IMG') ? ['S-K3IMG'] : ['H-REQ']));   // (attached: S-PLAYVIEW's picture without S-SCENE's live view)
    if (this.session?.camapp?.magnify?.runs) used.push('S-LVMAGNIFY');                      // magnify's requests answered (lvmagnify.mjs)
    if (this.session?.camapp?.peaking?.runs) used.push('S-LVPEAKING');                      // the Peaking button's (lvpeaking.mjs)
    if (this.session?.engpeak_used) used.push('S-ENGPEAK');                                 // its outline on kind 3 (engpeak.mjs)
    if (this.session?.lv_zoomed) used.push('A-LVZOOM');                                     // a part of the sensor shown enlarged (4.2.12)
    if (this.session?.lv_nd_shown) used.push('A-NDLV-1');                                   // Live ND's LV Simulation (4.2.20)
    if (this.session?.camapp?.plans_looped) used.push('S-AELOOP');                          // planned again between inputs
    if (this.session?.camapp?.lights_filmed && !this.session.camapp.plans_looped) used.push('S-AELOOP');   // the light followed in a recording alone
    if (this.session?.camapp?.smoothed) used.push('S-AESMOOTH', 'A-AESMOOTH-1', 'A-AESMOOTH-2');   // an exposure on its way to another
    if (this.session?.camapp?.s1_held_light) used.push('A-AELOCKOLD');                      // S1 kept the exposure as the light changed
    if (this.session?.camapp?.metered) used.push('S-METER');                                // a scene metered by its frame
    if (this.session?.zoom_driven) used.push('S-ZOOMDRV');                                  // the zoom lever of a power zoom held
    if (this.session?.eye_word_writes) used.push('S-EYEWORD');                             // no eye-state setter placed: the eye state written by the lab
    if (this.session?.dpc_init && !this.session?.lens) used.push('H-DPCINIT', 'A-DPC-1');  // the deferred calls' init at the bring-up (the lens's below)
    if (this.session?.lab?.queue_bind) used.push('H-QUEUEBIND');                            // the queue bind tables' init (display.mjs boot_time)
    if (this.session?.lab?.stage0) used.push('H-STAGE0');                                  // the stage 0_3..0_l's other calls (display.mjs boot_time)
    if (this.session?.ad_init) used.push('H-ADINIT', 'A-ADC-1', 'A-ADC-2', 'A-ADC-3', 'S-PACKTEMP', 'A-PACKTEMP-1', 'A-ADC-5');   // the A/D driver's init and the converter (play.mjs)
    if (this.session?.uiin_start) used.push('H-UIINSTART');                                // UI_IN's start stage's A/D call and its polls (play.mjs)
    if (this.session?.ad_init && this.session.ad_reference_samples()) used.push('A-ADC-6');   // the reference channel, once sampled (play.mjs)
    const update = this.session?.fwupdate;                                                  // the firmware update from the card, once a file was looked at (fwupdate.mjs)
    if (update?.started) used.push('H-FWUPSTART', 'H-EFFECTSTART', ...(update.first_look ? ['H-FWUPWAIT'] : []), ...(update.writes.length ? ['S-FWUPDATE'] : []), ...(update.boot ? ['S-SCPUBOOT'] : []));
    if (this.session?.sys_wdt) used.push('H-SYSWDT', 'K-WDTKICK');                         // the system's watchdog tasks (syswdt.mjs, opt-in)
    if (this.session?.power_tid) used.push('H-PWRTASK');                                    // the power task started
    if (this.session?.stb_charge_tid) used.push('H-STBCHARGE');                             // the strobe's charge task started
    if (MODEL_INFO.boot_drivers) used.push('H-DRVINIT');                                    // the reset path's early driver inits (display.mjs)
    if (fact('mm_init', null)) used.push('H-MMINIT');                                       // the boot chain's stage-3 module init (osd.mjs)
    if (MODEL_INFO.frame_period_us) used.push('A-PERIOD');                                  // a frame period the build keeps nowhere
    if (this.session?.port_expander) used.push('H-PORTEXPTASK', this.session.sio.devices.get(PORT_EXPANDER_CHANNEL).assumption);
    const standby = this.session?.camapp?.sleeper;
    if (standby?.asleep || standby?.sleeps.length) used.push('S-STANDBY', 'A-STANDBY-1');
    const suspend = this.session?.sleep?.suspend;
    if (suspend?.asleep || suspend?.sleeps.length) used.push('A-SUSPEND-1', 'A-SUSPEND-2', 'A-SUSPEND-3', ...(suspend.eye_starts ? ['S-EYEWAKE'] : []), ...(this.session.lab?.sim?.m?.devices?.adc?.scans ? ['A-ADC-7'] : []));   // the camera slept in its session (suspend.mjs)
    if (standby?.fills) used.push('S-SLEEPFILL');
    if (this.session?.sio?.labels.length) used.push('H-SIOMAP', 'S-SIOIIC', 'A-SIOIIC-1', ...this.session.sio.labels);   // PER_SIO's devices (sio.mjs)
    if (this.session?.sensors) used.push('H-PRESSINIT', 'A-PRESS-1', 'H-COMPASSINIT', 'A-COMPASS-1');   // the TG bodies' field sensors (tgsensors.mjs; the chips' labels with the bus's)
    if (!this.session?.sio?.labels.length && this.session?.sio_map) used.push('H-SIOMAP');                                   // PER_SIO's channel map alone (play.mjs)
    if (this.session?.ui_out_tid) used.push('H-UIOUTSTART');                                // UI_OUT started (MODELS ui_out)
    if (this.session?.logger_flag) used.push('H-LOGGERINIT');                               // the logger's flag set (E129, E132, E134, E145)
    if (this.session?.serv_tid) used.push('H-SERVSTART');                                   // SERV_MAIN started (E143, E146, E147; camapp 3 on the older)
    if (this.session?.lab?.sasic_sends?.length) used.push('S-SASIC');                      // a send to the slave ASIC's queue answered (E134, menu.mjs)
    if (this.session?.storage?.slave?.requests?.length) used.push('S-SASICFILE');           // a file request to the slave ASIC answered (E134, sasicfile.mjs)
    if (this.session?.start_key?.state !== undefined) used.push('H-STARTKEY');              // USTART5's MENU state step (play.mjs)
    if (this.session?.mec?.runs) used.push('H-MECCOUNT');                                  // the mechanism driver's count (mec.mjs)
    const old = this.session?.lab?.sim?.m?.devices?.imgpipeold;                             // the older boards' block (imgpipeold.mjs)
    if (old?.runs) used.push('S-IMGPIPEOLD', 'A-IMGPIPEOLD-1', 'A-IMGPIPEOLD-2');
    if (old?.work_runs) used.push('A-IMGPIPEOLD-3');                                        // the codec's picture in its work buffer
    if (old?.reduced_runs) used.push('A-IMGPIPEOLD-4');                                     // a run through the reduction unit
    if (old?.plain_runs) used.push('A-IMGPIPEOLD-5');                                       // a run without the map (the index view)
    if (old?.luma_runs) used.push('A-IMGPIPEOLD-6');                                        // an output of the luma alone
    if (old?.turned_runs) used.push('A-IMGPIPEOLD-7');                                      // a turned one
    if (old?.parts_runs) used.push('A-IMGPIPEOLD-8');                                       // a stream given in parts
    if (old?.v420_runs) used.push('A-IMGPIPEOLD-9');                                        // a 4:2:0 file
    if (old?.odd_runs) used.push('A-IMGPIPEOLD-10');                                        // one of an odd size
    if (old?.many_runs) used.push('A-IMGPIPEOLD-11');                                       // one picture to several (the scale's outputs 2 to 5)
    if (old?.after_still) used.push('A-IMGPIPEOLD-12');                                     // playback's programs with words that a computed still left
    if (old?.colour_runs) used.push('A-IMGCOLOLD-1');                                       // an edit's colours (imgcolold.mjs)
    if (old?.matrix_runs) used.push('A-IMGCOLOLD-2');                                       // Saturation's
    if (old?.enc?.runs) used.push('S-IMGENCOLD', 'A-IMGENCOLD-1', 'A-IMGENCOLD-3');         // the save of an edit (imgencold.mjs)
    if (old?.enc?.scaled) used.push('A-IMGENCOLD-2');                                       // scaled and encoded in one go
    if (this.session?.camapp?.play_native?.effects) used.push('H-EFFECTSTART');            // the slideshow's fade tasks (playmod.mjs)
    if (this.session?.camapp?.play_native?.ring_inits) used.push('H-EVENTRING');           // the application's event ring at an edit (playmod.mjs)
    if (this.session?.camapp?.play_native?.bgm_reads) used.push('S-PLAYBGM');              // its music, not in the update (playmod.mjs)
    if (this.session?.camapp?.play_native?.rows_off) used.push('H-REQEND');                 // the through image's vertical scaler taken off (playmod.mjs)
    if (this.session?.lab?.sim?.m?.devices?.pwrdom?.touched) used.push('A-PWRDOM-1');       // the older boards' switch of domains (pwrdom.mjs)
    const pipe = this.session?.lab?.sim?.m?.devices?.imgpipe;                               // S-IMGPIPE's direct and memory programs (imgpipe.mjs)
    if (pipe?.direct_runs) used.push('A-IMGPIPE-3');
    if (pipe?.memory_runs) used.push('A-IMGPIPE-4');
    if (pipe?.full_runs) used.push('A-IMGPIPE-5');                                          // the full-size decode (OK in playback)
    if (pipe?.full_runs || pipe?.copy_runs) used.push('A-IMGPIPE-6');                       // it, or a copy by the memory program
    if (pipe?.planar_runs) used.push('A-IMGPIPE-7');                                        // a run into the format 3079 (E146, E147)
    if (pipe?.luma_runs) used.push('A-IMGPIPE-22');                                         // a run into the format 3076 (E143's face picture)
    if (pipe?.planar_sources) used.push('A-IMGPIPE-25');                                    // a run from the format 3079 (a movie's picture)
    if (pipe?.means_runs) used.push('A-IMGPIPE-23', 'A-IMGPIPE-24');                        // Shadow Adj's block means into the format 4101
    if (pipe?.sat_runs || this.shadow_ran) used.push('S-SATMAP');                           // Shadow Adj's last request: a copy, no tone correction
    if (pipe?.reduced_runs) used.push('A-IMGPIPE-8');                                       // a decode through the reduction unit (INFO's detail view)
    if (pipe?.offset_runs) used.push('A-IMGPIPE-9');                                        // a run into a row's middle (INFO's detail view, the index view)
    if (pipe?.limited_runs) used.push('A-IMGPIPE-10');                                      // a decode of a stream given in parts (a file above 0x40000 bytes)
    if (pipe?.encodes) used.push('A-IMGPIPE-11', 'A-IMGPIPE-12');                              // the encode program (an edit's save in playback)
    if (pipe?.zero_quants) used.push('A-IMGPIPE-13');                                       // a quantization table entry of 0 in it
    if (pipe?.work_runs) used.push('A-IMGPIPE-14');                                         // the view decode's picture in its work buffer
    if (pipe?.partial_runs) used.push('A-IMGPIPE-15');                                      // a reduction with a remainder (the enlarged view's navigator)
    if (pipe?.turned_runs) used.push('A-IMGPIPE-16');                                       // a turned output (Rotate, a picture with an Orientation)
    if (pipe?.rounded_runs) used.push('A-IMGPIPE-17');                                      // one from a row's end that is no multiple of 16 pixels
    if (pipe?.colour_runs) used.push('A-IMGPIPE-18');                                       // the colour program (playback's Black & White, Sepia, Saturation)
    if (pipe?.matrix_runs) used.push('A-IMGPIPE-19');                                       // its matrix other than the identity (Saturation at a level)
    if (pipe?.v420_runs) used.push('A-IMGPIPE-20');                                        // a decode of a 4:2:0 file put on the card
    if (pipe?.odd_runs) used.push('A-IMGPIPE-21');                                         // a decode of a picture of an odd size
    if (this.session?.lab?.sim?.m?.devices?.imgsat?.runs) used.push('S-IMGSAT', 'A-IMGSAT-1', 'A-IMGSAT-2');   // the local tone correction unit (JPEG Edit's Shadow Adj; imgsat.mjs)
    if (pipe?.texture_runs) used.push('S-PIPETEX', 'A-IMGPIPE-1');                          // the texture program (E147's Grainy Film)
    if (pipe?.raw_runs) used.push('A-IMGRAW-1');                                             // the raw programs (a multiple exposure's sum; imgraw.mjs)
    if (pipe?.dark_runs) used.push('A-IMGRAW-2');                                            // an exposure less its dark frame (4.3.108; imgraw.mjs)
    if (this.session?.camapp?.play_faces) used.push('S-PLAYFACE', 'A-PLAYFACE-1');           // the play module's face detection answered (E146, E147)
    if (this.session?.camapp?.erased) used.push('H-OBJDEL');                                 // a picture erased in playback (camapp.mjs)
    if (this.session?.camapp?.playrec.memos) used.push('H-PLAYREC');                          // a sound memo recorded without the play module (playrec.mjs)
    if (this.session?.camapp?.edited) used.push('H-PLAYEDIT');                               // a picture protected or its share order changed in playback (camapp.mjs)
    if (this.session?.camapp?.aflock_fed) used.push('S-AFLOCK');                             // an AF lock fed (camapp 1)
    if (this.session?.camapp?.standby_answers || this.session?.camapp?.end_answers) used.push('S-SEQSTANDBY');   // the standby gate answered (E143), endShootingService's (E142's kind)
    if (this.session?.camapp?.movarea_answers) used.push('S-MOVAREA');                       // the area a touch may name answered (control camapp 1 and 2)
    if (this.session?.camapp?.sound_answers) used.push('S-SNDLEVEL');                        // a sound level readout's end notified
    if (this.session?.camapp?.defer?.holds) used.push('H-DEFERHOLD');                        // an event the application defers held between passes
    if (this.session?.camapp?.modpost_taken) used.push('S-MODPOST');                         // a direct module post taken (E143)
    if (this.session?.camapp?.wifi_native?.started) used.push(...WIFI_NATIVE_STAND_INS);     // --wifi native (wifimgr.mjs)
    if (this.session?.camapp?.wifi_native?.started && !this.session.camapp.wifi_native.node.ble_peer) used.push('A-A53NORADIO');
    if (this.session?.camapp?.wifi_native?.node.ble_peer) used.push('S-BLEPEER', 'A-BLEPEER');   // a remote or a phone of the lab's (blepeer.mjs)
    if (this.session?.camapp?.wifi_native?.node.peer.used) used.push('S-WIFIPEER');          // a station of the lab's joined (wifipeer.mjs)
    if (this.session?.camapp?.wifi_native?.view.made && !this.session.ptp_host?.view?.made) used.push('S-HOSTVIEW');   // and got the live view
    if (this.session?.camapp?.wifi_requests) used.push('S-WIFIMNGR');                       // the wireless manager's request path answered
    if (this.session?.camapp?.wifi_callbacks && !this.session.camapp.wifi_native) used.push('A-WIFIAP');   // Device Connection's Wi-Fi started
    if (this.session?.camapp?.qr_pages) used.push('S-QRPAGE');                               // and its page with the QR code shown (camapp 1)
    if (this.session?.camapp?.takerdy_events) used.push('S-TAKERDY');                        // a take-ready finished (E143, camapp 3)
    if (this.session?.camapp?.c3d?.draws) used.push('S-C3D');                                // Color Creator wheel drawn (c3d.mjs)
    if (this.session?.camapp?.c3d?.tid) used.push('H-C3DSTART');                            // C3D started at its first request (c3dtask.mjs)
    if (this.session?.camapp?.c3d?.pictures) used.push('S-C3DEXE');                         // a picture asked of the GPU answered (c3dtask.mjs)
    if (this.session?.camapp?.c3d?.drawn) used.push('S-C3DDRAW');                           // and drawn (c3ddraw.mjs)
    if (this.session?.camapp?.c3d?.undrawn.length || this.session?.camapp?.c3d?.refused?.length) used.push('S-C3DREQ');                    // a GPU drawing asked for and missing (c3dtask.mjs)
    if (this.session?.c3d) used.push('H-C3DBOOT', ...(this.session.c3d.reads.some((n) => n) ? ['S-C3DSHEET'] : []), ...(this.session.c3d.erased.length ? ['A-C3DERASED'] : []));                            // the C3D driver's own tasks (c3dnative.mjs)
    const c3d = this.session?.lab?.sim?.m?.devices?.c3d, vg = c3d?.core;                     // the C3D vector core (c3d.mjs): what its work so far rests on
    if (c3d && (c3d.refused || c3d.clockRegs.size || vg.open || c3d.counts.ends || c3d.counts.fills || c3d.counts.copies)) used.push('S-SMAPHF', ...(c3d.clockRegs.size ? ['A-C3D-CLOCK'] : []),
      ...(c3d.counts.ends || c3d.counts.fills || c3d.counts.copies ? ['A-C3D-TIME'] : []), ...(c3d.counts.ends ? ['A-C3D-DONE'] : []), ...(vg.paths ? ['A-C3D-SAMPLE'] : []), ...(vg.draws ? ['A-C3D-ROUND'] : []),
      ...(vg.draws || c3d.counts.copies ? ['A-C3D-SURFACE'] : []), ...(vg.strokes ? ['A-C3D-CURVE'] : []), ...(vg.images ? ['A-C3D-FILTER'] : []));
    if (this.session?.camapp?.takepic_replies) used.push('S-TAKEPIC');                       // a take-picture request answered (camapp 3: the default of E143, E146 and E147)
    if (this.session?.camapp?.takecmpl_events) used.push('S-TAKECMPL');                      // TAKE's take-complete event posted (with S-TAKEPIC)
    if (this.session?.camapp?.takefree_events) used.push('S-TAKEFREE');                      // REC_IMAGE's take-free event published (with S-TAKEPIC)
    if (this.session?.camapp?.aebkt_frames) used.push('S-AEBKT');                            // a picture taken in an AE bracket (camapp 1; camapp 3 on the 13 bodies of S-TAKEPIC's series before the OM-1)
    if (this.session?.camapp?.movframes_writes) used.push('S-MOVFRAMES');                    // a recording's frame count written in the movie module's copy (E143, E146, E147)
    if (this.session?.camapp?.movie_record) used.push('S-MOVPLAY');                         // a movie in playback without the native play module
    if (this.session?.camapp?.movie_heard) used.push('A-MOVSOUND');                          // ... and its sound
    if (this.session?.camapp?.movzoom_waits) used.push('S-MOVZOOM');                         // the movie mode's live view enlarged: TAKE_FUNC's wait for a frame ended
    if (this.session?.camapp?.movafrun_waits) used.push('S-MOVAFRUN');                       // AF-ON in the movie mode: TAKE_FOCUS's wait for a run of the subject's AF ended
    if (this.session?.camapp?.movfiles) used.push('S-MOVFILE', 'A-MOVPIC');                 // a recording's .MOV file written
    if (this.session?.camapp?.movleft_seconds || this.session?.camapp?.movleft_byte) used.push('S-MOVLEFT');   // a recording's byte set, its seconds taken off the movie's time left, on the bodies of movie_second added to the recorded time
    if (this.session?.camapp?.afresult_events) used.push('S-AFRESULT');                      // TAKE_FOCUS's AF result published (with S-TAKEPIC)
    if (this.session?.boot_key !== undefined) used.push('S-BOOTKEY');                       // UI_IN's boot key: the power switch
    if (this.session?.uiin_init) used.push('S-WAKEFACTOR');                                  // the power button's wake factor (play.mjs H-UIININIT)
    if (this.session?.uiin_init?.keys) used.push('H-GIOKEYS');                              // UI_IN's GIO key pins read and armed (play.mjs, src/dev/gio.mjs)
    if (this.session?.lab?.boot_staged) used.push('S-BOOTSTAGE');                          // the boot's first stage readied
    if (this.session?.lab?.sections_copied) used.push('S-SECLOADED');                      // the boot's sections copied (menu.mjs)
    if (this.session?.lab?.factory_stores?.length) used.push('H-F1BLANK');                    // what the camera keeps beside the settings (nvstate.mjs)
    if (this.session?.lab?.nv_areas) used.push('A-NVAREA');
    if (this.session?.lab?.last_power) used.push('A-BCUT');
    if (this.session?.lab?.damage_recorder) used.push('H-DAMAGEINIT');
    if (this.session?.lab?.fw_version !== undefined) used.push('S-FWVERSION');             // the release from the .BIN's block tail (menu.mjs)
    if (this.session?.lab?.sim?.loads) used.push('S-STALERAM');                            // the loaded-ranges mode (sim.mjs)
    if (this.patch_tasks.size || this.session?.lab?.lt?.patch_tasks?.length) used.push('H-PATCHTASK');   // a task a patch overlay made started (kernel.mjs), in any session
    if (this.mod_tasks_doc().length || this.session?.lab?.mod_flushes?.length) used.push('H-MODCODE');     // a task or a cache flush of code a modification loaded (patchaudit.mjs ModCode)
    if (this.session?.lab?.patch_flushes?.length) used.push('H-PATCHFLUSH');                // a patch overlay's own cache flush answered (menu.mjs K-CFLUSH)
    if (this.session?.lab?.store_log?.crange.size) used.push('K-CRANGE');                    // the kernel's range cache maintenance answered (menu.mjs)
    if (this.session?.lab?.iic_answered) used.push('S-IICWAIT');                            // a body whose firmware waits on the IIC bus
    if (this.session?.camapp?.dispsync_released || this.session?.camapp?.dispsync_cleared) used.push('S-DISPSYNC');                   // a body whose GUI synced its display updates
    if (this.session?.camapp?.subject?.used) used.push('S-SUBJECT');                         // subject detection's frames drawn (subject.mjs)
    const mdet = this.session?.camapp?.mdet;                                                 // CPU 3's MDET_DL natively with the DML's model (mdet.mjs)
    if (mdet?.used) used.push('S-TAKEMDET', ...(mdet.native ? ['H-CPU3MDET'] : ['S-MDETDL']), 'S-DML', 'A-DML-1', ...(mdet.unloaded ? ['S-LEARNDATA'] : []), ...(mdet.installed ? ['H-FCSAF', 'H-MDETINIT', 'S-PDT'] : []),
      ...(mdet.installed && Object.values(mdet.pdt.e).some((x) => x.runs) ? ['A-PDT-1'] : []));
    else if (mdet?.installed) used.push('H-CPU3MDET', 'H-FCSAF', 'H-MDETINIT', 'S-PDT', ...(mdet.pdt.e.trc.runs ? ['A-PDT-1'] : []));   // for C-AF + TR alone (--lv-frames on, not auto)
    if (mdet?.net?.used) used.push('A-DMLNET-1', 'A-DMLNET-2', 'A-DMLNET-3', 'A-DMLNET-4');   // --dml net, auto: the subject network ran (mdetnet.mjs, 4.6.42)
    if (mdet?.trc?.used) used.push('S-TRCRESULT', 'A-TRCRESULT-1');                          // LAF's tracking from the scene's subjects (trcsrc.mjs, 4.4.23)
    if (mdet?.ems?.used) used.push('S-EMSMOTION', 'A-EMSMOTION-1');                          // (emssrc.mjs)
    const ems1 = this.session?.lab?.sim?.m?.devices?.ems1;                                  // the EMS1 engine (ems1.mjs)
    if (ems1?.touched) used.push('S-EMS1', ...(ems1.runs ? ['A-EMS1-1'] : []));
    if (this.session?.lab?.sim?.m?.devices?.engine?.wraps) used.push('A-BMPWRAP');         // a picture run drawn across a row end (engine.mjs)
    if (this.session?.camapp?.shutter_sound?.opened) used.push('S-SHUTTERSND');              // a release's shutter sound emitted (shuttersnd.mjs)
    if (this.session?.lab?.panel_answered) used.push('S-PANELDONE');                        // a panel driver's serial completion wait answered
    if (this.session?.lab?.tp_sends?.length) used.push('S-TPSEND');                         // a send to the touch task the lab runs it for
    if (this.session?.lab?.tp_ints) used.push('S-TPINTWAIT');                              // a wait for the touch controller's INT answered
    if (this.session?.lab?.tp_reglists) used.push('S-TPREGLIST');                          // a touch register list written (E118)
    if (this.session?.lab?.scpu_link) used.push('H-SCPUSTART', 'S-SIO2', ...this.session.lab.scpu_dev.labels, 'A-LINKPINS-1');   // a body whose PER_SCPU runs natively against the sub-CPU's model (S-SCPUDEV) or its own firmware (scpum4.mjs)
    if (this.session?.scpu_port) used.push('H-SCPUIRQ', 'H-UIINPORT', 'H-SCPUPORT');        // a body whose group 0 comes through the SCPU's ports
    if (this.session?.joystick_init) used.push('H-JSINIT');                                  // the joystick init over the link (E134, E139)
    if (this.session?.uiin_scan) used.push('H-UIINSCAN');                                    // UI_IN's port scan over the link
    // the power manager natively, its IO expanders' stand-in where the body has them, and the power-off at the lever's
    // off (power.mjs): S-SHUTDOWN's call of shutDown while the USB cable is in, but under control camapp 3, where the
    // lever's off then makes no power-off (play.mjs power_kept_on); with it out the application calls it itself and
    // H-POWER follows that call (play.mjs power_arm)
    if (this.session?.ioexp_irq) used.push('H-IOEXPIRQ', 'A-IOEXP-1');                    // the body expander's IRQ 320 callback, its chip's FIFO (play.mjs, power.mjs)
    if (this.session?.ioexp_task) used.push('H-IOEXPTASK', 'S-IOEXPCHIP', 'A-IOEXP-1', ...(this.session.ioexp_task.chip.reset_reads.size ? ['A-IOEXP-2'] : []), ...(this.session.ioexp_task.chip.pins.size ? ['A-IOEXP-3'] : []));   // the body expander's task natively, its chip (play.mjs, ioexpchip.mjs)
    if (this.session?.ioexp_pbh) used.push('H-IOEXPPBH');                                  // the PBH expander's task natively, no holder (play.mjs)
    if (this.session?.is_mcu) used.push('H-ISINIT', 'H-ISTASK', 'S-ISMCU', 'A-ISMCU-1', 'A-ISMCU-2', 'A-SIOIIC-1', 'A-LINKPINS-1');   // the IS controller's model and the BC driver's start (ismcu.mjs)
    if (this.session?.power_manager) used.push('H-PWRSTART', ...(this.session.ioexp && !this.session.ioexp_task ? ['S-IOEXP'] : []), ...(this.session.shutdown_stands_in?.() ? ['S-SHUTDOWN'] : []), 'S-PWRLOG', 'H-SCPUPOLL');
    if (this.session?.power_manager?.later) used.push('H-PWRLATER');                    // the power manager's later inits (power.mjs)
    if (this.session?.charge) used.push('H-CHARGE', 'S-CHARGEPACK', 'A-PACKRATIO-1', 'A-CHARGEPACK-1');   // charge.mjs
    if (this.session?.heat) used.push('H-CCDTEMP', 'A-CAMTEMP-1', 'S-CAMTEMP');       // heat.mjs
    if (this.session?.battery?.checks) used.push('H-PWRCHECK');                       // battery.mjs
    if (this.session?.battery?.checks && this.session.battery.percent === 0) used.push('A-BATTERY-1');
    if (this.session?.power_manager?.later && this.session.battery.volts) used.push('S-BATTERY');   // the battery they check (play.mjs batteryStart)
    if (this.session?.lab?.pwr_sends?.length) used.push('H-PWRSEND');                      // the menu entry's queue 10 send to the power manager (menu.mjs)
    if (this.session?.hdmi_port || this.session?.lab?.scpu_link || this.session?.lab?.tp_gio_slots || this.session?.sensors) used.push('H-GIOSLOTS');   // the GIO slots, for the HDMI pin, the link's pin 102, the compass's pin (tgsensors.mjs) or the touch INT's pin (A-TPINT)
    if (this.session?.hdmi_port) used.push('S-HDMISINK', 'A-HDMI-1');                       // --hdmi on: the HDMI port, its sink
    if (this.session?.lab?.sim?.m?.devices?.hdmi?.scdcWrites()) used.push('A-HDMIDDCW');     // the HDMI open's SCDC write taken (hdmi.mjs)
    if (this.session?.lab?.sim?.m?.devices?.hdmi?.ddcRefused()) used.push('A-HDMINACK');     // an E-DDC read nothing acknowledged (hdmi.mjs)
    if (this.session?.usb_charger) used.push('S-USBCHARGER');                              // the power adapter plugged in
    if (this.session?.usb_host?.answers.length) used.push('S-USBHOST');                    // the USB state query answered
    if (this.session?.usb_dev) used.push('H-USBSTART', 'S-DWC3', 'A-USBLINK', 'S-USBPD');   // the USB device side (usbdev.mjs)
    if (this.session?.ptp_host) used.push('S-PTPHOST', ...(this.session.ptp_host.linked ? ['A-PTPLINK'] : []), ...(this.session.ptp_host.camc_tid !== null ? ['H-CAMCSTART'] : []), ...(this.session.ptp_host.fadd_tid !== null ? ['H-FADDSTART'] : []), ...(this.session.ptp_host.view?.made ? ['S-HOSTVIEW'] : []));   // a test's PTP host (ptphost.mjs)
    if (this.session?.usb_store && this.session.usb_used) used.push(...this.session.usb_store.stand_ins());   // --usb storage
    if (this.session?.usb_dps) used.push('A-SHIPDPS');                                     // the DPS shipping info written
    if (this.session?.usb_used && usbRefusal() === null) used.push('S-USBCABLE');   // a usb input ran
    if (this.session?.camapp?.outdev_done?.length) used.push('S-OUTDEV');                   // an output-device change taken (camapp.mjs)
    if (this.session?.camapp?.hdmi_aud_answered) used.push('S-HDMIAUD');                  // the HDMI driver's AUD_EXEC reply answered (camapp.mjs)
    if (this.session?.camapp?.calib_answered) used.push('A-HDMICAL');                      // the calibration word taken as set (camapp.mjs)
    if (this.session?.camapp?.hist_waits) used.push('S-HISTWAIT');                          // the same without the unit (kind 3)
    if (this.session?.camapp?.hist_ends) used.push('S-HISTEND');                            // camapp 3 (camapp.mjs)
    const vsc = this.session?.lab?.sim?.m?.devices?.vsc;                                     // the VSC's histogram (vsc.mjs)
    if (vsc?.histRuns()) used.push('A-VSCHIST-1', ...(vsc.histZeroReads() > vsc.histKeptReads() ? ['A-VSCHIST-2'] : []));
    if (vsc?.histMeasured()) used.push('A-VSCHIST-4', ...(vsc.histColour() ? ['A-VSCHIST-6'] : []), ...(vsc.histParts() ? ['A-VSCHIST-7'] : []));   // bins counted
    if (vsc?.histKeptReads()) used.push('A-VSCHIST-5');                                     // a sourceless run's, kept
    if (vsc?.histAssumed()) used.push('A-VSCHIST-3');                                     // camapp 3 (vsccompose.mjs)
    if (vsc?.levelAssumed()) used.push(LATER ? 'A-EVFLEVEL-2' : 'A-EVFLEVEL-1');          // an EVF OSD level drawn (vsccompose2.mjs; camapp 3, vsccompose.mjs)
    if (vsc?.imgLevelAssumed()) used.push('A-IMGLEVEL-1');                                 // IMG2 drawn at a level (vsccompose.mjs)
    if (vsc?.hilightOff()) used.push('A-HILIGHT-1');                                      // the highlight unit set up and off (vsccompose.mjs)
    if (vsc?.hilightOn()) used.push(LATER ? 'A-HILIGHT-3' : 'A-HILIGHT-2');                // and on, drawn (vsccompose2.mjs on kinds 2 and 3)
    if (vsc?.fieldsAssumed()) used.push('A-EVFFIELDS-1');                                 // the EVF's two-field scan (vsccompose.mjs)
    if (vsc?.argbAssumed()) used.push('A-IMGARGB-1');                                     // the plane C3D draws into, shown (vsccompose.mjs)
    if (vsc?.argbScaled()) used.push('A-IMGARGB-2');                                      // that plane scaled, on the EVF or HDMI (kinds 1 and 2)
    if (vsc?.osdBlinkAssumed()) used.push('A-OSDBLINK-1');                                // a blinking pixel of the GUI's (vsccompose.mjs)
    if (vsc?.peakingAssumed()) used.push(LATER ? 'A-PEAK-2' : 'A-PEAK-1');                // the peaking unit set up (vsccompose2.mjs on kind 2)
    if (vsc?.framePlaneAssumed()) used.push('A-AFPLANE-2');                               // the AF frame's plane on kind 2 (vsccompose2.mjs)
    if (this.session?.camapp?.imgpro_inited) used.push('H-IMGPROINIT');                     // camapp 3 (camapp.mjs)
    if (this.session?.camapp?.boot_part_set) used.push('S-USTART5');                         // camapp 3 on E120 (camapp.mjs)
    if (this.session?.camapp?.stage9_set) used.push('S-STAGE9');                             // camapp 3 without H-SEG910 (camapp.mjs)
    if (this.session?.camapp?.imglib?.fills) used.push('S-IMGLIB');                          // the E118 family's (imglib.mjs)
    const imgpro = this.session?.lab?.sim?.m?.devices?.imgpro;                              // the imgpro unit (imgpro.mjs)
    if (imgpro?.touched) used.push('S-IMGPRO', ...(imgpro.runs ? ['A-IMGPRO-1'] : []));
    if (imgpro?.rect_copies) used.push('A-IMGPRO-2');                                        // a rectangle copy (the index view's thumbnails, the swipe's slots)
    if (imgpro?.copies) used.push('S-PROCOPY');                                              // a linear copy off the bus's memory (imgpro.mjs)
    if (this.session?.audio_hw) used.push('H-AUDSTART', ...(this.session.audio_hw.stood_in() ? ['S-AUDCPU2'] : []), 'S-WM8946', 'A-AUDIO-1', 'H-AUDTIME',
      ...(this.session.audio_hw.codec?.cpu2_calls ? ['A-WM8946-1'] : []),
      ...(this.session.audio_hw.codec?.chip.sequences ? ['A-WM8946-2'] : []),
      ...(this.session.audio_hw.port.stats.starts ? ['A-WM8946-3'] : []),
      ...(this.session.audio_hw.stage?.speaker.leveled ? ['A-WM8946-4'] : []),
      ...(this.session.audio_hw.port.rxStats.starts ? ['A-AUDIO-2'] : []),
      ...(this.session.audio_hw.port.heldEnds ? ['A-AUDIO-3'] : []),
      ...(this.session.audio_hw.port.scaStats.runs ? [this.session.audio_hw.port.states ? 'A-SCA-2' : 'A-SCA-1'] : []),
      ...(this.session.sound_in ? ['S-SOUNDIN', ...(this.session.audio_hw.port.states && !this.session.audio_hw.port.rxStats.starts ? [] : ['A-SOUNDIN-2']), ...(this.session.camapp?.movsounds ? ['A-SOUNDIN-3'] : []), ...(this.session.sound_in.ungained || this.session.audio_hw.jack.used ? ['A-SOUNDIN-1'] : [])] : []));   // --audio on (auto on E143): the audio hardware (audiohw.mjs); with --cpu2 native both CPU 2 starts run natively and core 2's codec calls are served (A-WM8946-1); A-AUDIO-2 once the port's RX has started (src/dev/audio.mjs)
    else if (this.session?.sound_in) used.push('S-SOUNDIN', ...(this.session.sound_in.slots > this.session.sound_in.ungained ? ['A-SOUNDIN-3'] : []),
      ...(this.session.sound_in.ungained ? ['A-SOUNDIN-1'] : []));                         // a movie's sound on the bodies without it (camapp.mjs movsound)
    if (this.session?.phone_pos?.last && !this.session.phone_pos.by_peer) used.push('S-PHONEPOS');   // a phone's position (phonepos.mjs)
    if (this.session?.storage) used.push('H-FILEINIT', 'H-FILECLBK', 'S-SDHOST', 'S-SDCARD', ...(this.session.nand_ctl ? [] : ['S-FSNAND']), ...(this.session.storage.f.album_init !== null ? ['S-ALBM'] : []), ...(this.session.storage.rec ? recStandIns(this.session.storage.rec, this.rec_ran) : ['S-RECFILE']));   // the file system native on a card (storage.mjs; S-ALBM where the body has an album manager; REC_FILE natively on E143, E146, E147, the E118 family and the E144 family but E145 and E132, REC_IMAGE on E143, E146 and E147, rec.mjs)
    if (this.session?.scene_light?.live?.frames) used.push('S-WBFRAME', 'A-WBFRAME-1');         // the live view's white balance (livewb.mjs)
    if (this.session?.scene_light?.live?.asked) used.push('S-WBMOVOLD', 'A-WBMOVOLD-1');         // ... on E137, E144 and E148 (livewbold.mjs)
    if (this.session?.scene_light?.live?.fired) used.push('A-WBMOV-1');
    if (this.session?.scene_light?.live?.gains) used.push('A-LIVEWB-1', 'A-SCENELIGHT-1');
    if (this.session?.nand_ctl) used.push('S-NANDCTL', 'H-NANDBBM', 'A-NANDBLANK', 'A-NANDCHIP', 'A-NANDTIME');   // the NAND access natively down to the controller (nandctl.mjs, opt-in)
    if (this.session?.resnand) used.push('H-RESINIT', ...(this.session.nand_ctl && !(mdet?.native && mdet.loads.length > mdet.unloaded) ? [] : ['S-RESNAND']));   // the resource tables from the host's NAND (resnand.mjs)
    if (this.session?.settings_text) used.push('H-SETTEXT');                              // the settings text saved or restored (debug/settext.mjs)
    if (this.session?.resnand && this.session.sound_area === 'S-SOUNDRES') used.push('S-SOUNDRES');   // the lab-made sound area (soundres.mjs)
    if (this.session?.storage?.powered) used.push('S-SDPOWER');                           // a card supply request answered
    if (this.session?.chain_rests) used.push('H-CHAINREST');                               // lab time run on through a chain's sleeps (play.mjs chain_rest)
    if (this.session?.mode_ends) used.push('H-MODEEND');                                   // the end of the ART or SCN selection, or of Live Guide, at a display switch (play.mjs mode_end)
    if (this.session?.return_rests) used.push('H-RETURNREST');                             // lab time run on until the application's return to the shooting screen is through (play.mjs return_rest)
    if (this.session?.prompt_rests) used.push('H-PROMPTREST');                             // lab time run on until the clock prompt is back (play.mjs prompt_rest)
    if (this.session?.lab?.sim?.m?.devices.bus?.nach_flushes) used.push('A-NACH-1');          // a NACH unit's flush (bus.mjs)
    if (this.session?.lab?.sim?.m?.devices.bus?.twin_stores) used.push('A-BUSWIN-1');         // REC's own mapping of the bus window (bus.mjs)
    if (this.session?.lab?.sim?.m?.devices.vdec?.touched) used.push('A-VDEC-1');              // the movie decoder's set-up (vdec.mjs)
    if (this.session?.lab?.sim?.m?.devices.vdec?.jobs) used.push('S-VDEC', 'A-VDECIE', 'A-VDECDONE', 'A-VDECTIME', 'A-VDECCODE', 'A-VDECPATH');   // a stream's headers read, and its pictures decoded (vdec.mjs)
    if (this.session?.lab?.sim?.m?.devices.vdec?.pictures > 1) used.push('A-VDECREF');        // a P picture among them
    if (this.session?.camapp?.play_native?.movie) used.push('H-MOVPSTART', ...(this.session.camapp.play_native.movie.move === null ? [] : ['H-MOVESTART'])); // the movie player's tasks (playmod.mjs MoviePlayer)
    if (this.session?.lab?.cpu0_serves) used.push('H-CPU0SERVE');                         // another core's idle step ended for CPU 0's kick (cpu2.mjs cpu0_serve)
    if (this.session?.yield_rests) used.push('H-YIELDREST');                               // lab time run on through the application's one-tick yields (play.mjs yield_rest)
    if (this.session?.storage?.switches) used.push('S-SDSWITCH');                         // a card line request answered
    const media = this.session?.camapp?.media;
    if (media?.f.ctrl && (media.formats || media.erases || media.unlocks || media.copies || media.ctrl)) used.push('S-MDACTRL');   // a Card Formatting, Erase All, Reset Protect or copy all from the menu (media.mjs)
    if (media?.ended) used.push('S-MDAEND');                                                 // the application's own media control's end (media.mjs)
    // a card taken out or put back (media.mjs): the first slot's, or the second slot's where no media manager runs
    const card2 = this.session?.storage?.second, media2 = !media?.manager() && (card2?.removals || card2?.insertions);
    if (this.session?.storage?.removals || this.session?.storage?.insertions || media2) used.push('S-MEDIA');
    if (this.session?.lens) used.push('H-DPCINIT', 'H-LENSINIT', ...(this.session.nand_ctl ? [] : ['S-LENSNAND']), 'H-LENSON', 'S-LENSMCU', 'A-LENSSSC-1', 'A-LENSMCU-1', 'A-LENSMCU-2', 'A-LENSMCU-3', 'A-LENSMCU-4', 'A-LENSMCU-5', ...(this.session.lens.mcu.margin ? ['A-LENSMCU-6'] : []), 'A-DPC-1');   // the lens on the mount natively (lens.mjs)
    if (this.session?.power_chip) used.push('H-RAILSTART', 'S-PWRSIO');                      // E118's (rails.mjs startPower)
    if (this.session?.rails) used.push('H-RAILSTART');                                       // its power's task (rails.mjs; S-PWRIC is the device's own label above)
    if (this.session?.acc) used.push(...this.session.acc.names);                                // a body with the accelerometer's module (acc.mjs)
    if (this.session?.acc?.rotate_tid != null) used.push('H-ROTINIT');                       // --rotate on: PER_ROTATE natively (acc.mjs)
    if (this.session?.cpu2?.mvrec?.frames) used.push('H-MVRFRAME');                         // --mvr native (mvrec.mjs): a movie's through
    if (this.session?.cpu2?.mvrec?.notes) used.push('S-MVRIMG');
    if (this.session?.cpu2?.mvrec?.requests) used.push('S-MVRAVM');                         // a recording's
    if (this.session?.cpu2?.mvrec?.thumbs) used.push('S-MVRTHUMB');
    if (this.session?.lab?.sim?.m?.devices?.vdec?.encoder?.jobs) used.push('S-VENC', 'A-VENCDONE', 'A-VENCTIME', 'A-VENCPIC', 'A-VENCSTAT');   // a recording with --mvr avm, a time-lapse movie (venc.mjs)
    if (this.session?.camapp?.take) used.push('H-TAKEINIT', 'S-TAKEREQ', 'S-TAKECAM', 'S-TAKEUSF');   // --take probe and native: TAKE_FUNC natively (take.mjs)
    if (this.session?.camapp?.take?.nb_tids) used.push('H-TAKENBINIT');   // --take probe and native, round 2 (take.mjs)
    if (this.session?.camapp?.take?.ae_answers || this.session?.camapp?.take?.ae_frames) used.push('S-TAKEAE');   // --take native: TAKE_EXPOSE's frame-bound work answered (take.mjs)
    if (this.session?.camapp?.take?.mov_tid != null) used.push('H-TAKEMOV');                 // --take native: TAKE_MOV natively (take.mjs)
    if (this.session?.monitor_position?.() === 4) used.push('A-MONPINS-1');   // the Shooting module's monitor position reads the selfie position (play.mjs, 4.7.21, 4.7.24)
    if (this.session?.monitor_normal) used.push('A-MONPINS-2');                // the monitor's switches at the normal position at the start (play.mjs MONITOR_NORMAL, 4.7.24)
    if (this.session?.takeover_ended) used.push('S-TAKEOVEREND');             // module 9's state 0 before the first monitor switch input (play.mjs takeover_end)
    if (this.session?.lab?.lv_state_written) used.push('H-LVSTATE');          // MODE_LV_STATE written 1 on a blank store at the normal start (play.mjs MODE_LV_STATE, menu.mjs, 4.7.24)
    if (this.session?.camapp?.take?.fcs_req_answers) used.push('S-FCSREQ');
    if (this.session?.camapp?.take?.thr_ready_sets) used.push('S-THRREADY');                 // --take native: TAKE_FUNC_CP's through-frame flag (take.mjs)                  // --take native: FCS_MOVIE's and FCS_IP's replies (take.mjs)
    if (this.session?.camapp?.take?.main_tids) used.push('H-TAKEMAIN');                      // --take probe and native: TAKE_MAIN natively (take.mjs)
    if (this.session?.camapp?.take?.focus_tid) used.push('H-TAKEFOCUS');                     // --take probe and native: TAKE_FOCUS natively (take.mjs)
    if (this.session?.camapp?.take?.thr_takeover_set || this.session?.camapp?.thr_takeover_set) used.push('S-THRTAKEOVER');   // --take probe under camapp 3 (take.mjs), S-TAKEPIC's route (camapp.mjs)
    if (this.session?.camapp?.take?.cam_inited) used.push('H-CAMINIT');                      // --take probe and native (take.mjs)
    if (this.session?.camapp?.take?.stbseq_tid != null) used.push('H-STBSEQ');               // take_still (take.mjs, 4.1.33)
    if (this.session?.camapp?.take?.proxy_tid) used.push('H-TAKEPROXY');                     // TAKE_PROXY natively (take.mjs)
    if (this.session?.camapp?.take?.iseq) used.push('H-ISEQ');                               // the ISEQ tasks natively (take.mjs)
    if (this.session?.camapp?.take?.still_caps?.length) used.push('S-STLCAP');
    if (this.session?.camapp?.take?.pixclean?.runs) used.push('S-PIXCLEAN');                 // Setup's Pixel Mapping (pixclean.mjs)
    if (this.session?.camapp?.lever_stops) used.push('A-RELSEQ-1');                          // the lever's off ended a recording (camapp.mjs lever_off)
    if (this.session?.camapp?.take?.uhs_frames) used.push('S-UHSCAP');                       // a SH1 burst's frames
    if (this.session?.camapp?.take?.prepros) used.push('S-RECPREPRO');                       // a series' frames (take.mjs, 4.3.73)
    if (this.session?.camapp?.take?.bc_answers?.length) used.push('S-TAKEBC');
    if (this.session?.camapp?.take?.thr_frame_sets?.length) used.push('S-THRFRAME');         // between a sequential's frames (take.mjs, 4.6.29)
    if (this.session?.camapp?.take?.thr_run?.frames) used.push('S-THRSRC', 'A-THRSRC-1', 'A-THRSRC-2');   // --lv-frames auto, on (take.mjs, 4.2.18)
    if (this.session?.cpu2?.mvrec?.movie_asked) used.push('A-THRSRC-3');                             // and --mvr native (mvrec.mjs movie_frame, 4.2.23)
    if (this.session?.camapp?.take?.lock_posts) used.push('S-LVLOCKON');                     // the tracking frame's posts (take.mjs, 4.4.23)
    if (this.session?.camapp?.ems1_ready) used.push('H-EMS1INIT');                           // with those frames, a handheld High Res Shot or a focus stack
    if (this.session?.lab?.focus_block) used.push('H-FOCUSBLOCK');                           // a focus series' next target (take.mjs, 4.4.15)
    if (this.session?.camapp?.take?.darksubs) used.push('S-DARKSUB');                        // a shot with a dark frame (take.mjs, 4.3.76)
    if (this.session?.camapp?.take?.cam_fe_inited) used.push('H-MECINIT', 'H-CAMINIT2', 'H-CAMINIT3', 'S-CAMFE', 'S-IMGSENSOR', 'S-CAMAE', 'A-CAMFE-1', 'A-CAMFE-2',
      'A-CAMFE-3', 'A-CAMFE-4', 'A-CAMFE-5', 'A-CAMFE-6', 'A-CAMFE-7', 'A-CAMFE-8', 'A-MECWAVE-1');   // and cam_fe
    if (this.session?.camapp?.take?.mec_refusals?.()) used.push('A-CAMFE-9');                  // and a power-on after the menu or playback
    if (this.session?.camapp?.take?.exp_tid != null) used.push('H-EXPINIT');                 // and --cpu2 native
    const stb = this.session?.camapp?.take;                                                  // --take probe: the strobe natively (take.mjs, shoe.mjs)
    if (stb?.stb_tids) used.push('H-STBINIT', 'S-HOTSHOE', ...(stb.shoe.mapped ? ['H-SIOMAP'] : []), 'A-HOTSHOE-1', 'A-HOTSHOE-2');
    if (stb?.shoe?.flash_used) used.push('S-SHOEFLASH', 'A-SHOEFLASH-1', 'A-SHOEFLASH-2', 'A-FLASHLIGHT');   // the input put a flash on the shoe (shoeflash.mjs, 4.7.66)
    if (stb?.shoe?.flash_forms) used.push('A-SHOEFLASH-3');                                  // one of the other two forms
    if (stb?.stb_frames?.length) used.push('S-STBCAM', 'A-STBCAM-1');                        // and the camera metered it (take.mjs, 4.7.68)
    if (this.session?.lab?.sim?.m?.devices?.stbunit?.lights_n) used.push('S-STBUNIT', 'A-STBUNIT-1');   // the strobe's trigger unit has timed a light (stbunit.mjs, 4.7.74)
    if (this.session?.stb_props) used.push('H-STBPROP');                                    // the strobe's property table filled at the play bring-up (play.mjs, 4.3.48)
    // the model's own stand-ins (src/fw/models.mjs return_stubs and call_skips, src/lab/play.mjs), each by its name
    for (const [, , name] of MODEL_INFO.return_stubs ?? []) used.push(name);
    for (const [, name] of MODEL_INFO.call_skips ?? []) used.push(name);
    const read = dspRead(a.dsp);                                                               // (--dsp model: the programs' own work, not a stand-in's reading of it)
    return [...new Set(used)].filter((n) => !read.includes(n));   // (CPU 3 and CPU 1 name the shared core rules CPU 2 already listed)
  }
  // Compose and publish (PERF2's raw path: the frame is the sha of the raw composite); a composite error other than
  // PAL_UNWRITTEN keeps the previous frame and shows the error.
  publish_frame(policy = null) {
    const s = this.session;
    policy = policy || this.a.compose;
    let w, h, pixels;
    const from = s.lab.lab_time();                     // (the composite runs lab time on to its boundary)
    try { [w, h, pixels] = s.frame(policy, true); } catch (e) {
      if (!(e instanceof PlayError)) throw e;
      this.blink_published = s.blinks?.() ?? null;
      this.frame_error = cut(e.message, 600);
      this.frames_refused.count += 1;
      this.frames_refused.first ??= this.frame_error;
      return null;
    }
    this.frame_error = null;
    this.blink_published = s.blinks?.() ?? null;
    const sha = this.env.createHash('sha256').update(pixels).digest('hex').slice(0, 16);
    this.frame_seq += 1;
    this.frame_from = from;
    this.frame = [null, s.device, s.lab.lab_time(), sha];
    if (this.env.onFrame) this.env.onFrame(w, h, pixels, { seq: this.frame_seq, device: s.device, lab_ns: this.frame[2], sha16: sha });
    this.box.notifyAll();
    return sha;
  }
  // The composites publish_frame() was refused since the last call: {count, first: the first one's error, or null}. One
  // may be refused and the next drawn, which frame_error, the last one's, does not show
  take_frames_refused() {
    const r = this.frames_refused;
    this.frames_refused = { count: 0, first: null };
    return r;
  }
  // The session's sound since the last call (src/lab/audio.mjs), numbered and handed to the host in one batch: after
  // every tick and as a session closes. Nothing to do (no host that plays sound, or nothing emitted) costs one test.
  // A --replay's sound is dropped (taken and not published): the replay runs outside tick() and faster than wall time,
  // so its clicks would reach the page as one overlapping burst.
  publish_audio() {
    const ev = this.session?.audio?.take();
    if (!ev || this.replaying) return;
    this.env.onAudio(this.audio.add(ev));
  }
  // Engine commands and display steps so far (taken before lab work; trim() runs only after the comparison).
  marks() {
    const lab = this.session.lab;
    lab.harvest();
    return [lab.exec_history.length, lab.steps.length, this.session.device, this.session.fwupdate?.pictures ?? 0];   // (the update's pictures need neither)
  }
  // ---- inputs
  submit(inp) {
    if (!isDict(inp)) throw new ValueError(`an input is a JSON object, not ${jsonType(inp)}`);
    this.input_seq += 1;
    const seq = this.input_seq;
    this.q.put({ ...inp, seq, t_wall: this.wall() });
    return seq;
  }
  // q.put of an input that has its seq already (the /api/quit handler's control, seq 0).
  enqueue(inp) { this.q.put(inp); }
  // The input's result once finish() has it: ResultBox.wait.
  wait_result(seq, timeout = 120) { return this.box.wait(seq, timeout); }
  pop_result(seq) { return this.box.pop(seq); }
  // Wake the wait_result waiters (the host's own stop: every waiter answers).
  notify() { this.box.notifyAll(); }
  // Stop (a quit control, the host's own stop): the loop ends after this tick; the waiters see it at their next
  // notify (stopping wakes nobody). A quit control's stop (withResult) reaches them with its own result (finish),
  // as the node host's waiters see it (host/proxy.mjs): the status published in between wakes
  // nobody to a stop, so the control's ?sync=1 waiter answers its record (the browser's Worker, a headless Player).
  set_stop(withResult = false) {
    this.stop = true;
    if (!withResult) this.stop_seen = true;
    this.env.onStop?.();
  }
  // ---- the loop
  // Move every queued input to the tail of held, so gating sees one FIFO, each page's inputs in its own order.
  drain() {
    const n = this.held.length;
    for (let x; (x = this.q.get_nowait()) !== null;) this.held.push(x);
    if (this.held.length !== n) this.order_held();
  }
  // The inputs of one page keep the places they hold in the FIFO but take them in the page's order (cseq).
  order_held() {
    const places = new Map();
    this.held.forEach((x, i) => {
      const c = client_key(x);
      if (c !== null) { if (!places.has(c)) places.set(c, []); places.get(c).push(i); }
    });
    for (const idx of places.values()) {
      const items = idx.map((i) => this.held[i]).sort((x, y) => x.cseq - y.cseq);
      idx.forEach((i, k) => { this.held[i] = items[k]; });
    }
  }
  // An input leaves the FIFO (run, dropped or coalesced): its page's next expected cseq moves past it.
  took(inp) {
    const c = client_key(inp);
    if (c === null) return;
    const prev = this.client_next.get(c) ?? 1, after = inp.cseq + 1;
    const nxt = after > prev ? after : prev;
    this.client_next.set(c, nxt);
    for (const [k, [kc, kn]] of [...this.client_wait]) if (kc === c && kn < nxt) this.client_wait.delete(k);
    if (this.client_next.size > 64) {
      const old = this.client_next.keys().next().value;
      this.client_next.delete(old);
      for (const [k, [kc]] of [...this.client_wait]) if (kc === old) this.client_wait.delete(k);
    }
  }
  // True while inp must wait for an earlier input of its page that has not arrived (at most ORDER_WAIT_S of wall time).
  overtook(inp) {
    const c = client_key(inp);
    if (c === null) return false;
    const want = this.client_next.get(c) ?? 1;
    if (inp.cseq <= want) return false;
    const key = `${c}\0${want}`;
    if (!this.client_wait.has(key)) this.client_wait.set(key, [c, want, this.wall() + ORDER_WAIT_S]);
    if (this.wall() < this.client_wait.get(key)[2]) return true;
    this.client_wait.delete(key);
    this.dropped.add('page input missing', inp.cseq - want);
    return false;
  }
  // The next input in arrival order with gating applied: key repeats dropped, a run of touch moves coalesced to its
  // newest, dial detents capped. The waits: with nothing held, block waits 20 ms
  // for one input; an input that overtook its page's order waits 10 ms (block) or 2 ms for the next one, until its
  // order deadline. On an ArrayQueue get returns at once; with env.asyncHost (the browser) a blocking call with an
  // overtaking input returns null instead, so the host's own wait lets the missing input arrive.
  next_input(block) {
    for (;;) {
      this.drain();
      if (!this.held.length) {
        if (!block) return null;
        const x = this.q.get(0.02);
        if (x === null) return null;
        this.held.push(x);
        continue;
      }
      if (this.overtook(this.held[0])) {
        if (block && this.env.asyncHost) return null;
        const x = this.q.get(block ? 0.01 : 0.002);
        if (x !== null) { this.held.push(x); this.order_held(); } else if (!block) return null;
        continue;
      }
      let inp = this.held.shift();
      this.took(inp);
      this.current = inp;
      const t = get(inp, 'type');
      const cid = typeof get(inp, 'id') === 'string' ? P.controlId(inp.id) : null;
      if (t === 'key' && get(inp, 'action') === 'down' && ['key', 'shutter', 'gui', 'fwkey', 'inject'].includes(BY_ID.get(cid)?.kind)) {
        if (this.down.has(cid)) {               // a held key: the host's auto-repeat is dropped
          this.dropped.add('key repeat');
          this.finish(inp, null);
          continue;
        }
      }
      if (t === 'touch' && get(inp, 'action') === 'move') {
        while (this.held.length && get(this.held[0], 'type') === 'touch' && get(this.held[0], 'action') === 'move') {
          this.dropped.add('touch moves coalesced');
          this.finish(inp, null);
          inp = this.held.shift();
          this.took(inp);
          this.current = inp;
        }
      }
      if (t === 'dial') {
        const n = detents_of(inp);
        if (n === null) {
          this.finish(inp, null, `dial: detents ${field(inp, 'detents')} is not an integer`);
          continue;
        }
        const name = `dial ${label(cid)}`;
        if (Math.abs(n) > DIAL_CAP) {
          this.dropped.add(name, Math.abs(n) - DIAL_CAP);
          inp.detents = n > 0 ? DIAL_CAP : -DIAL_CAP;
        }
        const waiting = [...this.q.items(), ...this.held];
        const queued = waiting.filter((x) => get(x, 'type') === 'dial' && get(x, 'id') === get(inp, 'id')).reduce((sum, x) => sum + Math.abs(detents_of(x) || 0), 0);
        if (queued >= DIAL_CAP) {
          this.dropped.add(name, Math.abs(detents_of(inp)));
          this.finish(inp, null);
          continue;
        }
      }
      return inp;
    }
  }
  // A debug input's answer: the live route's response object, as the result's debug field.
  finish_debug(inp, answer) { this.finish(inp, null, null, { debug: answer }); }
  // extra: the fields an answer that is not a record adds to the result (a debug input's debug, a card read's card);
  // an input with one is not dropped
  finish(inp, rec, error = null, extra = null) {
    if (inp === this.current) this.current = null;
    const lr = rec ? light(rec) : null;
    if (lr !== null && error === null) lr.frame = this.frame ? this.frame[3] : null;
    const res = { record: lr, error, dropped: !rec && error === null && extra === null, frame_seq: this.frame_seq };
    if (extra !== null) Object.assign(res, extra);
    if (this.stop) this.stop_seen = true;                // a quit control's stop takes effect with its result
    // a host that keeps the results (env.onResult: the node host's main thread, host/proxy.mjs) has its own box; a
    // second copy here would hold the last 500 results (a Card panel read's file among them) on the lab's heap
    if (this.env.onResult) this.answered_seq = inp.seq;
    else this.box.put(inp.seq, res);
    this.env.onResult?.(inp.seq, res);
  }
  stopping() { return this.stop || this.signalled; }
  // The first debug input or control in the FIFO, the others left held in their order (a halted or stopped session
  // takes only these): a debug input is taken out of it, a control too when take_controls (else it stays, for the
  // stopped session to see and let its stop go); null when there is none (block: after a blocking queue's 20 ms wait
  // for one).
  next_debug(block, take_controls) {
    for (;;) {
      this.drain();
      const i = this.held.findIndex((x) => ['debug', 'control'].includes(get(x, 'type')));
      if (i >= 0) return get(this.held[i], 'type') === 'control' && !take_controls ? this.held[i] : this.held.splice(i, 1)[0];
      if (!block || !this.q.canBlock) return null;
      const x = this.q.get(0.02);
      if (x === null) return null;
      this.held.push(x);
      this.order_held();
    }
  }
  // Whether a debug input or control waits (web/driver.mjs: a halted session's next tick).
  debug_ready() { return [...this.q.items(), ...this.held].some((x) => ['debug', 'control'].includes(get(x, 'type'))); }
  // A debug input: refused without --debug-api, else the live route's answer (now, or later for a cont).
  debug_input(inp) {
    if (!this.a.debug_api) { this.finish(inp, null, 'debug inputs need --debug-api'); return; }
    this.live ??= new LiveDebug(this, this.env.debugHost ?? {});
    const answer = this.live.handle(inp);
    if (answer !== null) this.finish_debug(inp, answer);
  }
  // A read of the card's files ({type: 'cardfiles', op: 'list'} or {op: 'read', path}: the players' Card panel,
  // src/lab/playapi.mjs /api/card): the card in the first slot as its sectors stand between ticks (the session's,
  // in the slot or out of it, or the one the host keeps while no session runs), read by the host's reader
  // (env.cardView, web/cardfiles.mjs: refs/fat.mjs or refs/exfat.mjs, not the firmware). Nothing of the lab runs; it
  // stays outside the session log, the GUI's event gate and --replay, as a debug input does. The answer is the result's
  // card field: {slot: {present, mounted, session, file, kind ('SDHC' or 'SDXC'), sectors (its capacity)}, ...the
  // reader's answer} (its error field when the volume cannot be read);
  // the result's error is a refusal (no reader, no card on this body, an unknown op). op 'copy' and 'part' read the whole
  // card instead: card_copy, card_part.
  card_files(inp) {
    const view = this.env.cardView ?? null, op = get(inp, 'op'), path = get(inp, 'path');
    let why = null;
    if (view === null) why = 'cardfiles: this host reads no card files (env.cardView)';
    else if (!STORAGE || !this.env.card) why = `cardfiles: ${MODEL} has no card with a file system in the lab (S-CARD)`;
    else if (!['list', 'read', 'copy', 'part'].includes(op)) why = `cardfiles: op ${field(inp, 'op', 40)} (list, read, copy, part)`;
    else if (op === 'read' && (typeof path !== 'string' || !path)) why = `cardfiles read: path ${field(inp, 'path', 80)} is not a file's path`;
    if (why !== null) { this.finish(inp, null, why); return; }
    const st = this.session?.storage ?? null, card = st ? st.card : this.env.card.open();
    const read = (lba, count) => card.read(lba, count);
    const slot = { present: card.present, ...(card.locked && { locked: true }), mounted: st ? st.mounted : false, session: st !== null, file: this.env.card.file ?? null,
      kind: card.kind, sectors: card.sectors };
    if (op === 'copy' || op === 'part') { this.finish(inp, null, null, { card: { slot, ...(op === 'copy' ? this.card_copy(st, card) : this.card_part(inp)) } }); return; }
    this.finish(inp, null, null, { card: { slot, ...(op === 'list' ? view.list(read) : view.read(read, path)) } });
  }
  // The whole card as one saved file (src/lab/sdcard.mjs cardImage: what bin/card.mjs and a kept card's file hold), for
  // the user to take away. A copy of it at rest (Storage.settled) is made and held, then read in parts, so that no
  // message holds all of a large card, and what the camera writes meanwhile is not in it. op copy: {id, size, part}, or
  // {busy} while the camera writes to it (no lab time runs for it: asked again); op part {id, at}: {at, size, base64}.
  // The last part, or another copy, lets the copy go
  card_copy(st, card) {
    if (st ? !st.settled() : this.env.card.torn) return { busy: st ? 'the camera is writing to the card' : 'the session ended while the card was being written: start one, and the camera reads what is there' };
    this.copy = null;                                // (the one before goes first: two may be more than the host holds)
    let bytes;
    try { bytes = cardImage(card); } catch (e) {
      if (!(e instanceof RangeError)) throw e;       // (no memory for a second copy of a large card)
      return { error: `no copy of the card could be made: ${e.message}` };
    }
    this.copy = { id: (this.copy_no = (this.copy_no ?? 0) + 1), bytes };
    return { id: this.copy.id, size: this.copy.bytes.length, part: CARD_PART };
  }
  card_part(inp) {
    const c = this.copy ?? null, at = get(inp, 'at');
    if (c === null || get(inp, 'id') !== c.id) return { error: 'this copy of the card is no longer held: save the card again' };
    if (!Number.isInteger(at) || at < 0 || at >= c.bytes.length) return { error: `the copy has ${c.bytes.length} bytes: none at ${field(inp, 'at', 40)}` };
    const bytes = c.bytes.subarray(at, at + CARD_PART);
    if (at + bytes.length === c.bytes.length) this.copy = null;
    return { at, size: bytes.length, base64: bytesBase64(bytes) };
  }
  // A cardput input's files as src/lab/cardfs.mjs cardPut takes them: {path (null: the next DCF name), bytes, stamp,
  // sha256}, checked before the card is touched
  put_files(inp) {
    const files = get(inp, 'files'), bad = (why) => new ValueError(`cardput: ${why}`);
    if (!Array.isArray(files) || !files.length || files.length > PUT_FILES) throw bad(`files: a list of 1 to ${PUT_FILES} {path, base64, date}`);
    let total = 0;
    return files.map((f, i) => {
      const path = get(f, 'path'), date = get(f, 'date'), b64 = get(f, 'base64');
      if (path !== null && (typeof path !== 'string' || !path)) throw bad(`file ${i + 1}: path ${field(f, 'path', 80)} is not a card path`);
      const bytes = typeof b64 === 'string' ? base64Bytes(b64) : null, what = path ?? `file ${i + 1}`;
      if (bytes === null || !bytes.length) throw bad(`${what}: base64 is not a file's bytes`);
      if (bytes.length > PUT_FILE_MAX) throw bad(`${what}: ${bytes.length} bytes, past the ${PUT_FILE_MAX} of one file`);
      if ((total += bytes.length) > PUT_MAX) throw bad(`the files are more than ${PUT_MAX} bytes together: put them in parts`);
      let stamp;
      if (date !== null) {
        const m = typeof date === 'string' ? /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(date) : null;
        if (!m) throw bad(`${what}: date ${field(f, 'date', 40)} is not YYYY:MM:DD HH:MM:SS`);
        try { stamp = fatStamp(m.slice(1).map(Number)); } catch (e) { if (!(e instanceof CardFsError)) throw e; throw bad(`${what}: ${e.message}`); }
      }
      return { path, bytes, stamp, sha256: this.env.createHash('sha256').update(bytes).digest('hex') };
    });
  }
  // Files put on the first slot's card while the camera runs (play.mjs card_put: the card out, written, in again). The
  // camera may be writing to it (a picture, a format, a movie until its file is there, camapp.mjs movfile_run): lab time
  // runs on until the card is at rest (Storage.settled), CARD_SETTLE_NS at most, else the input is refused and nothing
  // was done (a movie being recorded)
  card_put(inp) {
    const s = this.session, st = s.storage, replay = this.replaying && !get(inp, 'files')?.some?.((f) => has(f, 'base64'));
    const files = replay ? [] : this.put_files(inp), end = s.lab.lab_time() + CARD_SETTLE_NS;
    s.card_put_check();
    while (!st.settled() || s.camapp?.movfile) {
      if (s.lab.lab_time() >= end) throw new ValueError(`cardput: the camera is still writing to the card after ${CARD_SETTLE_NS / 1e9} s: nothing was put on it, try again when it is done`);
      s.idle_slice(s.lab.lab_time() + SLICE_NS);
    }
    // a replay has the files' names and digests alone: the card goes out and in as it did, without them
    if (replay) this.dropped.add('replay: files put on the card, which the log does not hold');
    const rec = s.card_put(files, { replace: get(inp, 'replace') === true });
    this.env.card?.soon?.();
    return rec;
  }
  // The session so far as one file ({type: 'sessionlog'}: GET /api/session-log, the pages' Save session), read between
  // ticks as a card's files are, with or without a session: the session goes on as if it had not been asked. The log
  // ends with an entry at the lab time the frame shown was asked for at (or the last input's, when nothing was drawn
  // since), so a replay runs on past the last input and ends on that frame. Not the save's own lab time: the frame
  // before it can be a step of a moving scene behind it (X, 2026-12-23, E143 paused: the replay then ended one step on).
  // The noise of a scene that is moving there can still differ on a replay: its seed counts the frames rendered (play.mjs
  // scene_render), and a replay renders fewer (X: 7 for 8). A still scene's, and a picture's, does not.
  session_log(inp) {
    const s = this.session;
    let entry = null;
    if (s !== null) {
      const lab_ns = Math.max(this.frame_from, this.log_ns);
      const slices = this.idle_slices.filter((t) => t <= lab_ns);      // as log_input, taking nothing
      entry = { seq: null, idx: this.log_count + 1, lab_ns, ...(slices.length ? { idle_slices: slices } : {}),
        input: { type: 'internal', what: 'saved' }, record: null, frame: this.frame ? this.frame[3] : null };
    }
    const opt = lensOption(this.env), lens = MODEL_INFO.lens_native && opt !== LENS_DEFAULT ? opt : null;
    this.finish(inp, null, null, { log: sessionFile(this.session_doc(), { phase: this.phase, entry, lens }) });
  }
  // What the USB port and the second card slot hold ({type: 'ports'}: the Card panel's rows, src/lab/playapi.mjs
  // /api/ports), or why this body has none of it in the lab: a read as cardfiles is (nothing of the lab runs, not in the
  // log or --replay). The answer is the result's ports field: {session, usb: {cable: 'in' | 'out' | null (no session)}
  // (with --usb host also host, choice and end: play.mjs usb_host_doc; with --usb storage computer) or {refused}, card2: {present, kind, sectors, file} (kind and sectors null while the slot never held a card) or
  // {refused}, lock: why each slot's card has no lock switch in the lab, or null, settings: why the settings are no text
  // here, or null (settings_file), position: S-PHONEPOS's {state, lat, lon}, {state: null} with no session, or
  // {refused}}, battery: {percent (null: no level to move), rate? (it loses that
  // much a minute), state? ('silent' or 'empty': the session was started with such a pack; without it, and with no
  // percent, a full one that is checked at the start alone, or no session)} or {refused}. Not in the status: its documents stay what they were
  ports(inp) {
    const s = this.session, usb = usbRefusal(), slot2 = slot2Refusal();
    const card = s ? s.storage?.second?.card ?? null : this.env.card2?.open() ?? null;
    this.finish(inp, null, null, { ports: { session: s !== null,
      usb: usb !== null && s?.opts.usb !== 'storage' ? { refused: usb } : s === null ? { cable: null, ...(this.a.usb === 'host' ? { host: 'on' } : {}) } : s.usb_host_doc() ?? s.usb_power_doc() ?? { cable: s.usb_cable_in() ? 'in' : 'out', ...(s.opts.usb === 'storage' ? { computer: s.usb_store?.lent() ? 'has the card' : 'without the card' } : {}) },
      card2: slot2 !== null ? { refused: slot2 } : { present: !!card?.present, ...(card?.locked && { locked: true }), kind: card?.kind ?? null, sectors: card?.sectors ?? null, file: this.env.card2?.file ?? null },
      lock: [lockRefusal(0), slot2 ?? lockRefusal(1)], settings: this.settings_refusal(), battery: this.battery_doc(),
      position: s === null ? { state: null } : s.position_refusal() === null ? s.phone_pos?.last ?? { state: 'off' } : { refused: `${MODEL}'s pictures take no position in the lab (S-PHONEPOS)` } } });
  }
  battery_doc() {
    const why = batteryRefusal('empty'), s = this.session, b = s?.battery;       // ('empty': what any battery needs of the body)
    if (why !== null) return { refused: why };
    return b?.checks && b.percent !== null ? { percent: b.peek(s.lab.lab_time(), !!s.lab.scpu_dev?.supply), ...(b.rate ? { rate: b.rate } : {}) }
      : { percent: null, ...(b && b.percent === null ? { state: b.volts ? 'silent' : 'empty' } : {}) };
  }
  settings_refusal() {
    if (!MODEL_INFO.res_nand) return `${MODEL}'s settings are no text in the lab: it has no NAND for their names (src/debug/settext.mjs)`;
    return this.session?.nand_ctl ? 'not with the NAND flash controller native (OM_NAND_CTL=native)' : null;
  }
  // The camera's settings as a file ({type: 'settingstext'}: every section saved; with load, a text given back; the
  // pages' settings file, src/lab/playapi.mjs /api/settings-text): the debug route's op settext (src/debug/settext.mjs
  // H-SETTEXT) without --debug-api. Between ticks, no lab time. A save is a read as ports is (not in the log or
  // --replay); a load is an input of the session, its text in the log with the serial numbers as zeros
  settings_file(q) {
    const s = this.session;
    if (s === null) throw new ValueError('no session');
    const why = this.settings_refusal();
    if (why !== null) throw new ValueError(why);
    try {
      return this.live?.lab === s.lab ? this.live._settext(q) : sessionSettext(s, Debugger.attach(s.lab.sim, { lab: s.lab }), q);
    } catch (e) {                                    // (as the debug route: the call put the machine back)
      if (e instanceof LabError) throw e;
      throw new ValueError(e.message.replace(/^settext: /, ''));
    }
  }
  settings_save(inp) {
    let settings = null, error = null;
    try { settings = this.settings_file({ save: ['all'] }); } catch (e) {
      if (!(e instanceof ValueError)) throw e;
      error = e.message;
    }
    this.anchor();                                   // (it takes the host seconds: no lab time to catch up)
    this.finish(inp, null, error, settings === null ? null : { settings });
  }
  // The HDMI output's picture as it stands between ticks ({type: 'hdmiframe', after?}: the pages' HDMI row,
  // src/lab/playapi.mjs /api/hdmi-frame): a read as cardfiles is (nothing of the lab runs, no lab time passes, not in
  // the log or --replay; play.mjs hdmi_frame). The answer is the result's hdmi field, {w, h, lab_ns, sha16, same}, and
  // the pixels, 8 MB of them, go to the host beside it (env.onHdmiFrame), so that no kept result holds a picture; none
  // where the sha is the one asked about (after: same true). The result's error is why there is no picture: no port,
  // the cable out, the output not open, or what the composite refuses, which leaves the session as it is.
  hdmi_picture(inp) {
    const s = this.session;
    let w, h, raw;
    try { [w, h, raw] = s.hdmi_frame(); } catch (e) {
      if (!(e instanceof LabError || e instanceof Unported)) throw e;
      this.finish(inp, null, cut(e.message, 600));
      return;
    }
    const lab_ns = s.lab.lab_time(), sha16 = this.env.createHash('sha256').update(raw).digest('hex').slice(0, 16), same = get(inp, 'after') === sha16;
    if (!same) this.env.onHdmiFrame?.(w, h, raw, { seq: inp.seq, device: 'hdmi', lab_ns, sha16 });
    this.finish(inp, null, null, { hdmi: { w, h, lab_ns, sha16, same } });
  }
  run() {
    // the --replay file's entries (env.readReplay: the host's file read); a read error, a malformed file or a patched
    // session's log without the overlay (replayPatchRefusal) is raised out of run(), before the session starts
    const text = this.a.replay ? this.env.readReplay(this.a.replay) : null;
    const whyFile = text !== null ? replayModelRefusal(this.a.replay, text) ?? replayFileRefusal(this.a.replay, text, this.a, lensOption(this.env)) : null;
    if (whyFile !== null) throw new ValueError(whyFile);
    const why = text !== null ? replayPatchRefusal(this.a.replay, text, this.env.patch ?? null) : null;
    if (why !== null) throw new ValueError(why);
    const whyTime = text !== null ? replayTimeRefusal(this.a.replay, text, this.a.time ?? 'machine') : null;
    if (whyTime !== null) throw new ValueError(whyTime);
    const whyCamapp = text !== null ? replayCamappRefusal(this.a.replay, text, this.a.camapp) : null;
    if (whyCamapp !== null) throw new ValueError(whyCamapp);
    const whyC3d = text !== null ? replayC3dRefusal(this.a.replay, text, this.a.c3d) : null;
    if (whyC3d !== null) throw new ValueError(whyC3d);
    const whyJpeg = text !== null ? replayJpegRefusal(this.a.replay, text, this.a.jpeg) : null;
    if (whyJpeg !== null) throw new ValueError(whyJpeg);
    const whyLvFrames = text !== null ? replayLvFramesRefusal(this.a.replay, text, this.a.lv_frames) : null;
    if (whyLvFrames !== null) throw new ValueError(whyLvFrames);
    const whyDml = text !== null ? replayDmlRefusal(this.a.replay, text, this.a.dml) : null;
    if (whyDml !== null) throw new ValueError(whyDml);
    const whyDsp = text !== null ? replayDspRefusal(this.a.replay, text, this.a.dsp) : null;
    if (whyDsp !== null) throw new ValueError(whyDsp);
    const whyLens = text !== null ? replayLensRefusal(this.a.replay, text, lensAsked(this.env)) : null;
    if (whyLens !== null) throw new ValueError(whyLens);
    const whyBattery = text !== null ? replayBatteryRefusal(this.a.replay, text, batteryAsked(this.env)) : null;
    if (whyBattery !== null) throw new ValueError(whyBattery);
    const replay = text !== null ? replayEntries(this.a.replay, text) : null;
    // a replay's camera starts from what the log's sessions started from, held in memory (the host's own kept state,
    // if it passed one, is neither read nor written), or blank when the log kept none
    if (text !== null) {
      const rec = replayNvramRecord(this.a.replay, text, (p) => this.env.readReplay(p));
      const whyFactor = replayStartFactorRefusal(this.a.replay, rec, startFactorAsked(this.env));
      if (whyFactor !== null) throw new ValueError(whyFactor);
      this.nvram_use(rec ? replayNvram(rec, `the log ${this.a.replay}`) : null);
      // and its controls from where the log's first session's started (a power-on after power:off), else the idle ones
      this.off_positions = replayCarried(this.a.replay, text, (p) => this.env.readReplay(p));
      // and its first card slot as it was then: empty, or the card in (the host's card, else the player's in memory)
      const out = replayCardOut(this.a.replay, text, (p) => this.env.readReplay(p));
      if (out && !this.env.card) throw new ValueError(`--replay ${this.a.replay}: its first session started with the first card slot empty, and ${MODEL} has no card in the lab (S-CARD)`);
      // (the log's cards: blank ones of their capacities, unless the host gives its own)
      const { card, card2 } = replayCards(this.a.replay, text);
      if (card && this.env.card && !this.host_cards.card) this.env.card = memoryCard({ sectors: card.sectors });
      if (card2 && this.env.card2 && !this.host_cards.card2) this.env.card2 = memoryCard({ sectors: card2.sectors });
      if (this.env.card) this.env.card.out = out;
      // and its card locked, as it was: with its files, which a log does not hold, or out of the slot
      if (replayCardLocked(this.a.replay, text, (p) => this.env.readReplay(p))) {
        if (!this.env.card || (!out && !this.host_cards.card)) throw new ValueError(`--replay ${this.a.replay}: its first session started with a locked card in the slot, whose files the log does not hold, and the firmware cannot format a locked blank one`);
        this.env.card.locked = true;
      }
    }
    this.replaying = replay !== null;
    try { this.open_session(); } catch (e) {
      if (!(e instanceof LabError)) throw e;
      this.replaying = false;
      this.set_phase('error', this.describe(e));
      if (this.a.no_wait_on_error) throw e;
    }
    if (replay !== null && this.session !== null) {
      this.replaying = true;
      this.set_phase('replaying');
      try { this.run_replay(replay); } catch (e) {               // a lab error between two inputs, as one in an input
        if (!(e instanceof LabError)) throw e;
        this.fail(e);
        if (this.a.no_wait_on_error) throw e;
      } finally { this.publish_audio(); this.replaying = false; }   // the replay's sound dropped
      if (this.session !== null) this.set_phase('running');
      else if (this.phase !== 'error') this.set_phase('off');
      else this.publish_status();
    }
    while (!this.stopping()) {
      if (!this.q.canBlock && !this.q.qsize() && !this.held.length && this.current === null) throw new Error('Player.run: no input queued and not stopping (headless)');
      try { this.tick(); } catch (e) {
        if (!(e instanceof LabError)) throw e;
        this.fail(e);
      }
    }
    this.close_session();
    this.write_log();
  }
  describe(e) {
    const s = this.session;
    let tail = '';
    try { if (s !== null && s.lab !== null) tail = s.lab.stderr_tail(800); } catch (x) { if (!(x instanceof LabError)) throw x; }
    return { message: `${e.name}: ${cut(e.message, 2500)}`, stderr_tail: tail, traceback: '' };
  }
  // the USB cable of the running session: 'in', 'out', or null on a body whose cable the lab does not have
  cable() { return usbRefusal() !== null ? null : this.session.usb_cable_in() ? 'in' : 'out'; }
  // the running session's reset request, or null: {seconds, from, lab_ns, positions, usb}
  reset_request() {
    const s = this.session, asked = s?.lab?.reset_asked ?? null;
    return asked === null ? null : { ...asked, positions: s.positions(), usb: this.cable() };
  }
  fail(e) {
    this.set_phase('error', this.describe(e));
    // a reset the firmware asked for (verdicts.mjs resetWatch): the request and what stays as it is over it, the
    // controls' positions and the USB cable, for a host that starts the camera again (host/session.mjs onReset)
    this.reset_asked = this.reset_request();
    // a session the browser's Driver fails on a host error (Unported, HostStopped) may not close cleanly either
    try { this.close_session(); } catch (x) { if (!(x instanceof LabError || x instanceof Unported || x instanceof HostStopped)) throw x; }
    if (this.current !== null) this.finish(this.current, null, this.error.message);
    // the inputs behind it are answered with the error; a control (quit, restart, power) needs no session and still runs,
    // in its order: a host that queued one waits for it (host/playcli.mjs pending). took: a kept control does not wait
    // for an input of its page answered here
    const held = this.held, control = (x) => get(x, 'type') === 'control';
    this.held = held.filter(control);
    for (const x of held) if (!control(x)) { this.took(x); this.finish(x, null, this.error.message); }
  }
  tick() {
    try { this._tick(); } catch (e) { if (!this.cut_by_firmware(e)) throw e; }
    this.publish_audio();
    this.env.card?.tick?.(this.session?.storage ?? null);     // a kept card, saved once at rest (src/lab/cardkeep.mjs)
  }
  _tick() {
    if (this.live !== null) {                       // the live debug route: a cont's maxMs, a halted session
      this.live.poll();
      if (this.live.halted) { this.live.tick_halted(); return; }
    }
    const s = this.session;
    if (s === null) {                               // off or error: only control inputs
      const inp = this.next_input(true);
      if (inp === null) return;
      if (get(inp, 'type') === 'control') this.control(inp);
      else if (get(inp, 'type') === 'cardfiles') this.card_files(inp);    // the card stays readable while off
      else if (get(inp, 'type') === 'sessionlog') this.session_log(inp);
      else if (get(inp, 'type') === 'ports') this.ports(inp);
      else if (this.wakes(inp)) this.wake(inp);
      else this.finish(inp, null, `no session (${this.phase}${this.slept !== null ? `: ${SLEPT_TEXT}` : this.own_off !== null ? `: ${this.own_off.text}` : ''})`);
      return;
    }
    let inp = this.next_input(false);
    if (inp !== null) { this.apply(inp); return; }
    if (this.idle === 'wall') this.pace_step();
    else {
      inp = this.next_input(true);
      if (inp !== null) this.apply(inp);
    }
  }
  // H-IDLE (--idle wall): lab time follows the wall clock from the anchor (w_a, l_a), in slices of at most SLICE_NS; a
  // lab more than BEHIND_NS behind re-anchors (dropped 'pacing re-anchored'). Lab time ahead: wait for an input
  // (no 20 ms q.get here: next_input returns at once and the host waits).
  pace_step() {
    const s = this.session;
    const now_w = this.wall();
    const lab = s.lab.lab_time();
    let target = this.l_a + Math.trunc((now_w - this.w_a) * 1e9);   // int() of the same double
    if (lab >= target) {
      const inp = this.next_input(true);
      if (inp !== null) this.apply(inp);
      return;
    }
    if (target - lab > BEHIND_NS) {
      this.anchor();
      target = this.l_a + 1000000;
      this.dropped.add('pacing re-anchored');
    }
    const m = this.marks();
    const e0 = s.lab.events.length;
    s.idle_slice(Math.min(target, lab + SLICE_NS));          // (the firmware's own power-off in it: tick, cut_by_firmware)
    if (s.sleep_over?.()) { this.cut_idle(); return; }       // the sleep's time limit: the camera is off
    for (const e of s.lab.events.slice(e0)) if (e[0] === 'take') this.idle_taken.set(e[1], (this.idle_taken.get(e[1]) ?? 0) + 1);
    if (this.sleep_idle()) return;
    this.after_lab_time(m);
    this.flush_log();
    this.pace.push([this.wall(), s.lab.lab_time()]);
    if (this.pace.length > 200) this.pace.shift();            // the last 200
    this.slices += 1;
    if (this.slices % TRIM_EVERY === 0) s.trim(this.trim_keep);
    if (this.slices % 10 === 0 || s.zoom_drive) this.publish_status();   // (each slice of a zoom: the page's slider follows)
  }
  // After lab work: touch gestures to the GUI, a new frame if something drew.
  // S-SCENE's live view changed since the last published frame (its scene, or a moving layer's 1/15 s step): the frame
  // is published although no GUI step or engine command happened (a recording clears the GUI). False with no live view.
  // While the plane shows something else (play.mjs scene_covered) a moving layer makes no new frame: one when that
  // begins, one when it changes, one when it ends.
  scene_moved() {
    const sc = this.session?.scene;
    if (!sc || !sc.liveview) return false;
    this.session.aperture_follow?.();
    const moving = sc.layers.some((l) => l.speed);
    const k = sceneKey(sc), step = !moving ? 0 : this.session.scene_covered() ?? Math.floor(this.session.lab.lab_time() / (1e9 / 15));
    if (k === this.scene_published && step === this.scene_published_step) return false;
    this.scene_published = k;
    this.scene_published_step = step;
    return true;
  }
  // The highlight warning and the GUI's blinking pixels blink by themselves (the VSC, A-HILIGHT-2, A-OSDBLINK-1): a turn
  // is a new frame with a still GUI
  blink_turned() {
    const b = this.session?.blinks?.() ?? null;
    return b !== null && b !== this.blink_published;
  }
  after_lab_time(m, force = false) {
    const s = this.session;
    if (s === null) return;
    if (s.pending_touch()) {
      const t0 = s.lab.lab_time();
      const rec = s.touch_gui_step();
      this.log_input({ type: 'internal', what: 'touch gesture' }, rec, t0);
    }
    const now = this.marks();
    const scene = this.scene_moved();                // S-SCENE: a new live-view frame is a new frame even with a still GUI
    if (force || scene || this.blink_turned() || now.length !== m.length || now.some((x, i) => x !== m[i])) {
      if (this.replay_limit !== null && this.a.x_mutant !== 'replay-no-limit') {   // --replay (replay-no-limit drops the limit)
        const nb = s.next_boundary();
        if (nb !== null && nb > Math.max(this.replay_limit, s.lab.lab_time())) {
          if (this.replay_m === null) this.replay_m = m;
          return;
        }
      }
      this.publish_frame();
    }
  }
  // B7: the GUI awaits an event ((0x603710f8) != 0): run 10 ms slices until it is taken (at most 2 s of lab time).
  hold_for_gate(inp) {
    const s = this.session;
    if (['control', 'token'].includes(get(inp, 'type')) || this.a.x_mutant === 'no-gate') return 0;
    if (get(inp, 'type') === 'key' && get(inp, 'action') === 'up') return 0;
    const t0 = s.lab.lab_time();
    if (s.gate_open()) return 0;
    this.set_phase('waiting-gui');
    while (!s.gate_open()) {
      if (s.lab.lab_time() - t0 > GATE_LIMIT_NS) {
        throw new PlayError(`the GUI still awaits event 0x${s.lab.sim.u32(B7_GATE).toString(16)} after ${Math.floor(GATE_LIMIT_NS / 1000000)} ms of lab time`);
      }
      const m = this.marks();
      s.idle_slice(s.lab.lab_time() + GATE_SLICE_NS);
      if (this.sleep_idle()) return 0;
      this.after_lab_time(m);
    }
    this.set_phase('running');
    return s.lab.lab_time() - t0;
  }
  // One input; a lab failure anywhere in it closes the session (error status), then answers the input with the error.
  // The firmware's own power-off in the lab time before or after it (hold_for_gate, touch_gap, after_lab_time) is none:
  // the camera is off
  apply(inp) {
    try { this._apply(inp); } catch (e) {
      if (!(e instanceof LabError)) throw e;
      const answered = this.env.onResult ? this.answered_seq === inp.seq : this.results.has(inp.seq);
      if (this.cut_by_firmware(e)) {
        if (!answered) this.finish(inp, null, 'no session: the firmware powered the camera off');
        return;
      }
      if (this.current === inp) this.current = null;
      this.fail(e);
      if (!answered) this.finish(inp, null, `${e.name}: ${cut(e.message, 2000)}`);
    }
  }
  _apply(inp) {
    const s = this.session;
    const t = get(inp, 'type');
    if (t === 'control') { this.control(inp); return; }
    if (t === 'debug') { this.debug_input(inp); return; }
    if (t === 'cardfiles') { this.card_files(inp); return; }
    if (t === 'sessionlog') { this.session_log(inp); return; }
    if (t === 'ports') { this.ports(inp); return; }
    if (t === 'settingstext' && !has(inp, 'load')) { this.settings_save(inp); return; }
    if (t === 'hdmiframe') { this.hdmi_picture(inp); return; }
    const held_ns = this.hold_for_gate(inp);
    if (this.session === null) { this.finish(inp, null, 'no session'); return; }
    this.set_phase('busy');
    const early = this.a.x_mutant === 'touch-lab-ns-early';     // lab_ns logged before the gap slice
    if (t === 'touch' && !early) this.touch_gap(inp);   // before lab_ns: the log holds the lab time the sample ran at
    const lab_ns = s.lab.lab_time();
    if (t === 'touch' && early) this.touch_gap(inp);
    let rec = null;
    if (t !== 'token' && !['up', 'move'].includes(get(inp, 'action')) && s.power_runs?.()) {     // (own_end's text)
      this.last_input = { what: [t, get(inp, 'id') ?? get(inp, 'action')].filter((x) => typeof x === 'string').join(' '), gui: s.lab.state_names?.get(s.lab.state()) ?? '?' };
    }
    const m = this.replay_m === null ? this.marks() : this.replay_m;
    this.replay_m = null;
    try {
      try { rec = this.run_input(inp); } catch (e) { if (!(e instanceof LabError) || !s.own_power_off?.()) throw e; rec = this.power_close({ kind: 'power', state: {} }); }
      if (rec && this.session?.sleep_over?.()) rec = this.power_close(rec);         // the sleep's time limit: the camera is off
    } catch (e) {
      if (e instanceof ValueError || e instanceof KeyError || e instanceof RefusedInput) {     // a bad request, not a lab failure
        this.input_error = e instanceof RefusedInput ? e.message : `${e.name}: ${e.message}`;
        this.set_phase('running');
        this.finish(inp, null, this.input_error);
        return;
      }
      if (e instanceof PlayError && (e.message.includes('not wired') || e.message.includes('no LONG_ON') || e.message.includes('touch is off'))) {
        this.input_error = e.message;
        this.set_phase('running');
        this.finish(inp, null, e.message);
        return;
      }
      throw e;
    }
    if (rec !== null && held_ns) rec.held_ms = round(held_ns / 1e6, 3);
    if (rec !== null && this.session !== null) this.sleep_end(rec);   // the camera's own sleep in it (a WAIT)
    if (this.session === null) {                     // power off
      this.log_input(inp, rec, lab_ns);
      this.flush_log();
      this.publish_status();
      this.finish(inp, rec);
      return;
    }
    if (rec === null) {                              // nothing ran (a switch's release, a display key's release)
      this.set_phase('running');
      this.finish(inp, null);
      return;
    }
    // S-EXPOSE: the camera plans again after the input; not after a wait (WAIT:, WAIT_UNTIL:), which changes nothing it
    // plans from (the scene, the lens) and which the live player's idle slices, the scripted waits' counterpart, never
    // follow with a plan either (under machine time a plan after each scripted wait slice would move lab time that a
    // --replay, waiting once to the next input, does not)
    if (!(t === 'token' && /^WAIT(_UNTIL)?:/.test(get(inp, 'token') ?? '')) && !s.sleeping?.()) s.camapp?.expose();
    this.input_error = rec.dial_unread ?? rec.switch_unmade ?? null;   // switch_unmade: play.mjs native_switch
    // (a put's files by name, size and digest: neither the log nor the status holds a picture)
    const kept = t === 'cardput' && rec.cardput ? { ...inp, files: rec.cardput.files.length ? rec.cardput.files.map(({ path, size, sha256 }) => ({ path, size, sha256 })) : inp.files } : inp;
    const entry = this.log_input(kept, rec, lab_ns);
    this.after_lab_time(m);
    entry.frame = this.frame ? this.frame[3] : null;
    this.env.onLogUpdate?.(entry);                   // the one log entry changed after it was appended
    if (get(inp, 'type') === 'touch') {
      this.touch_last = { action: inp.action, lab_ns, end_ns: s.lab.lab_time(), t_wall: inp.t_wall, client: client_key(inp), t_client: get(inp, 't_client') };
    }
    s.trim(this.trim_keep);
    this.anchor();
    const latency = round((this.wall() - inp.t_wall) * 1000, 1);
    this.last = { input: without(t === 'settingstext' ? textSize(kept) : kept, ['t_wall', 'seq']), latency_ms: latency, record: light(rec) };
    this.flush_log();
    this.set_phase('running');
    this.finish(inp, rec);
  }
  // while the camera sleeps in its session (play.mjs H-SUSPEND): why an input is not taken, or null. Of the tokens, the
  // waits and the setting's read are
  sleep_refusal(inp) {
    const t = get(inp, 'type');
    if (t === 'ble' && get(inp, 'action') === 'wake') return this.session.sleep_refusal('ble wake', null);   // the module's line (S-BLEPEER)
    if (t === 'token') return /^(WAIT(_UNTIL)?|GET):/.test(String(get(inp, 'token'))) ? null : this.session.sleep_refusal('token', null);
    const c = ['key', 'switch'].includes(t) ? control_of(inp) : t === 'dial' ? BY_ID.get(`${String(get(inp, 'id')).toLowerCase()}_dial`) ?? null : null;
    return this.session.sleep_refusal(t, c);
  }
  run_input(inp) {
    const s = this.session;
    if (!has(inp, 'type')) throw new KeyError(show('type'));
    const t = inp.type;
    const why = s.sleeping?.() ? this.sleep_refusal(inp) : null;
    if (why !== null) throw new RefusedInput(why);
    if (t === 'key') {
      const c = control_of(inp);
      const act = has(inp, 'action') ? inp.action : 'down';
      if (!['down', 'up', 'long'].includes(act)) throw new ValueError(`key ${c.id}: action ${field(inp, 'action', 40)} (down, up, long)`);
      if (this.woke_by !== null) {                  // the release of the press that woke the camera (wake)
        const woke = this.woke_by;
        this.woke_by = null;
        if (act === 'up' && c.id === woke) return null;
      }
      const was_down = this.down.has(c.id);
      if (act === 'down') this.down.add(c.id);
      else if (act === 'up') this.down.delete(c.id);
      if (c.kind === 'switch' || c.kind === 'fwswitch') {
        if (act !== 'down') return null;
        return s.switch_input(c.id, 1 - s.bit_of(c.id));
      }
      if (c.kind === 'modedial') return s.switch_input('mode_dial', (s.mode_index + (act === 'down' ? 1 : 0)) % MODE_DIAL.positions.length);
      if (c.kind === 'posswitch') {                 // a press steps it on, wrapping (not wired: refused with its reason)
        if (act !== 'down') return null;
        return s.switch_input(c.id, c.positions ? (s.posswitch_at.get(c.id) + 1) % c.positions.length : 0);
      }
      if (c.kind === 'display') return act === 'down' ? s.display_input(c.id) : null;
      if (c.kind === 'power') return act === 'down' ? this.power(act) : null;
      if (c.kind === 'dial') throw new ValueError('dials take {type: dial}');
      let rec;
      try { rec = s.key(c.id, act); } catch (e) { if (act === 'down' && !was_down) this.down.delete(c.id); throw e; }   // (refused: not held)
      const sc = s.scene_key(c.id, act);
      if (sc !== null && rec !== null && typeof rec === 'object') rec.scene = sc;
      return rec;
    }
    if (t === 'scene') {
      if (!has(inp, 'change')) throw new KeyError(show('change'));
      try {
        // a picture's pixels are kept by the lab (scenephoto.mjs) and leave the input here, for its digest: the session
        // log, the status and a saved session never have them
        inp.change = takePhoto(inp.change);
        const rec = s.scene_input(inp.change);
        if (s.scene?.liveview) this.scene_used = true;
        return rec;
      } catch (e) {
        if (e instanceof RangeError) throw new ValueError(e.message);
        throw e;
      }
    }
    if (t === 'switch') {
      const c = control_of(inp);
      if (c.kind === 'power') return this.power(bit_value(inp) ? 'on' : 'off');
      if (c.kind === 'display') return s.display_input(c.id, has(inp, 'value') ? bit_value(inp) : null);
      if (c.kind === 'modedial' && has(inp, 'step')) {               // step positions on, either way, wrapping
        const n = MODE_DIAL.positions.length;                           // 10 on E143, the model's own count elsewhere
        return s.switch_input(c.id, (((s.mode_index + (integer(inp, 'step') % n)) % n) + n) % n);
      }
      if (c.kind === 'modedial') return s.switch_input(c.id, integer(inp, 'value'));
      if (c.kind === 'posswitch' && c.positions && has(inp, 'step')) {  // a position switch: step as the mode dial
        const n = c.positions.length;
        return s.switch_input(c.id, (((s.posswitch_at.get(c.id) + (integer(inp, 'step') % n)) % n) + n) % n);
      }
      if (c.kind === 'posswitch') return s.switch_input(c.id, c.positions ? integer(inp, 'value') : 0);
      return s.switch_input(c.id, bit_value(inp));
    }
    if (t === 'dial') {
      const n = detents_of(inp);
      if (n === null) throw new ValueError(`dial: detents ${field(inp, 'detents')} is not an integer`);
      return s.dial_input(get(inp, 'id'), n);
    }
    if (t === 'touch') {
      const act = get(inp, 'action');
      if (!['down', 'move', 'up'].includes(act)) throw new ValueError(`touch: action ${field(inp, 'action', 40)} (down, move, up)`);
      const x = integer(inp, 'x'), y = integer(inp, 'y');
      return s.touch(act, x, y);
    }
    if (t === 'hdmi') return s.hdmi_input(get(inp, 'action'), inp.sink ?? null);
    if (t === 'usb') {
      // an unplug with the lever off from a session kept on: the application's own power-off, followed to its last
      // write (play.mjs unplug_power, power_off_due; docs/hle-gaps/4.3.md 4.3.43), then the session closed
      const bytes = has(inp, 'data') ? fromBase64(get(inp, 'data')) : null;
      const rec = s.usb_input(get(inp, 'action'), has(inp, 'path') ? { path: get(inp, 'path'), bytes } : null);
      return s.power_off_due() && !s.own_off ? this.power_close(rec) : rec;
    }
    if (t === 'wifi') return s.wifi_input(get(inp, 'action'), has(inp, 'at') ? get(inp, 'at') : null, has(inp, 'data') ? fromBase64(get(inp, 'data')) : null);   // S-WIFIPEER
    if (t === 'ble') return s.ble_input(get(inp, 'action'));          // S-BLEPEER
    if (t === 'card') {                                              // action: remove, insert, lock, unlock; slot: 1 (the default) or 2; size: a new second card's GiB
      const slot = has(inp, 'slot') ? get(inp, 'slot') : 1, size = has(inp, 'size') ? get(inp, 'size') : null;
      return s.card_input(get(inp, 'action'), slot, size);
    }
    if (t === 'cardput') return this.card_put(inp);
    if (t === 'tilt') {                                              // degrees, fractions kept; a field left out is 0
      const deg = (k, none = 0) => {
        if (!has(inp, k)) return none;
        const v = get(inp, k);
        if (!isNum(v)) throw new ValueError(`tilt ${k}: ${brief(v)} is not a number`);
        return v + 0;
      };
      return s.tilt_input(deg('roll'), deg('pitch'), deg('heading', null));   // (a heading left out stays as it is)
    }
    if (t === 'sound') {                                             // S-SOUNDIN (soundin.mjs): null is silence
      if (!has(inp, 'source')) throw new KeyError(show('source'));
      try { return s.sound_input(get(inp, 'source')); } catch (e) { if (e instanceof RangeError) throw new ValueError(e.message); throw e; }
    }
    if (t === 'flash') {                                             // S-SHOEFLASH (shoeflash.mjs): null is an empty shoe
      if (!has(inp, 'flash')) throw new KeyError(show('flash'));
      try { return s.flash_input(get(inp, 'flash')); } catch (e) { if (e instanceof RangeError) throw new ValueError(e.message); throw e; }
    }
    if (t === 'settingstext') {
      const { steps: _, ...settings_text } = this.settings_file({ load: inp.load = withoutSerial(String(get(inp, 'load'))) });
      s.begin(`${String(s.steps.length).padStart(2, '0')}-H-SETTEXT`);
      return s.end('settings load', 'settings', [], [], { settings_text });
    }
    if (t === 'battery') return s.battery_input(get(inp, 'percent'));   // S-BATTERY (battery.mjs)
    if (t === 'heat') return s.heat_input(get(inp, 'what'), get(inp, 'value'));   // S-CAMTEMP, S-PACKTEMP (heat.mjs)
    if (t === 'position') return s.position_input(inp);              // S-PHONEPOS (phonepos.mjs): degrees, or a state
    if (t === 'request') throw new ValueError('request: the camera application sends the GUI its own requests');
    if (t === 'token') {
      const tok = get(inp, 'token');
      // a --replay runs a logged wait (WAIT:, WAIT_UNTIL:) without --debug-api too: it moves lab time only, and the
      // session's step ends are where the camera application's stand-ins delivered (play.mjs end: camapp.tick), so a
      // replay that dropped them ran one wait to the next input and delivered elsewhere (X, 2026-12-04, E143's native
      // TAKE route: S-TAKEPIC's capture end ran at the replay's wait end, the S2 release 5,668,252 ns late;
      // test/test_mtime.mjs mtimeReplay)
      if (!this.a.debug_api && !(this.replaying && typeof tok === 'string' && /^WAIT(_UNTIL)?:/.test(tok))) throw new ValueError('tokens need --debug-api');
      if (typeof tok !== 'string') throw new ValueError(`token ${field(inp, 'token')}: a string`);
      if (tok.startsWith('EV:') || tok.startsWith('SET:') || tok.startsWith('WAIT:') || tok.startsWith('CLOCK:') || tok === 'OPEN' || tok === 'CLOSE') return s.step(tok);
      if (tok.startsWith('WAIT_UNTIL:')) return s.wait_until(tokenInt(tok, decimalInt), tok);
      if (tok.startsWith('GET:')) {
        const sid = tokenInt(tok, intLiteral);
        s.begin(`${String(s.steps.length).padStart(2, '0')}-${tok}`);
        return s.end(tok, 'get', [], [], { get: { id: sid, value: s.get(sid) } });
      }
      if (['WINDOWS', 'INTC', 'VSC', 'B2', 'EYE', 'STORE'].includes(tok) || tok.startsWith('XCALL:') || tok.startsWith('WINDOWS:')) {
        if (!this.env.refuseUnported) return s.debug_token(tok);
        const n0 = s.steps.length, i0 = S.insns;  // read without touching the lab (its Stats see nothing)
        try { return s.debug_token(tok); } catch (e) {
          // refused only when nothing ran: no step begun, no instruction executed
          if (e instanceof Unported && s.steps.length === n0 && S.insns === i0) throw new RefusedInput(`Unported: ${e.message.replace(/^unported: /, '')}`);
          throw e;
        }
      }
      throw new ValueError(`token ${show(tok)}: EV, SET, WAIT, WAIT_UNTIL, CLOCK, OPEN, CLOSE, GET, WINDOWS[:width], INTC, VSC, B2, EYE, STORE, XCALL:ctrl_or:ch:en`);
    }
    throw new ValueError(`input type ${field(inp, 'type')}`);
  }
  // H-TOUCHGAP before a touch sample: at least TOUCH_MIN_NS of lab time after the previous sample ended; with --idle wall
  // also at least the user's gap after the lab time the previous sample ran at (capped).
  touch_gap(inp) {
    const s = this.session, last = this.touch_last, act = get(inp, 'action');
    if (last === null || !['down', 'move', 'up'].includes(act)) return;
    let want = last.end_ns + TOUCH_MIN_NS;
    const inside = (act === 'move' || act === 'up') && (last.action === 'down' || last.action === 'move');
    const between = act === 'down' && last.action === 'up' && this.a.x_mutant !== 'tap-floor-only';
    if (this.idle === 'wall' && (inside || between)) {
      const c = client_key(inp);
      const t1 = get(inp, 't_client'), t0 = last.t_client;
      const gap = c !== null && c === last.client && isNum(t0) && isNum(t1) ? (t1 - t0) * 1e6 : (inp.t_wall - last.t_wall) * 1e9;
      const cap = inside ? TOUCH_GAP_CAP_NS : TOUCH_TAP_CAP_NS;
      want = Math.max(want, last.lab_ns + Math.trunc(Math.min(cap, Math.max(0, gap))));
    }
    if (want > s.lab.lab_time()) {
      const m = this.marks();
      s.idle_slice(want);
      this.after_lab_time(m);
    }
  }
  power(act) {
    const s = this.session;
    if (act === 'down') act = this.lever_off_kept ? 'on' : 'off';   // a press flips the lever
    // with the USB cable in under control camapp 3 the lever's off makes no power-off (play.mjs power_kept_on;
    // docs/hle-gaps/4.3.md 4.3.32): the lever's step only, the session kept; the lever's on is then a step as well
    if (act === 'off' && this.lever_off_kept) return null;         // off already, the cable still in or out since
    if (act === 'off' && s.power_kept_on?.()) {
      const rec = s.switch_input('power', 1 - s.bit_of('power'));
      rec.power_off = null;
      rec.kept_on = s.fwupdate?.running ? 'a firmware update runs, which looks at the lever only at its end' : 'the USB cable in: the application gets OLY_POWER_SW_ON and makes no power-off';
      this.lever_off_kept = true;
      return rec;
    }
    if (act === 'on' && this.lever_off_kept && s) {
      this.lever_off_kept = false;
      return s.switch_input('power', 1 - s.bit_of('power'));
    }
    if (act === 'off') {
      s.power_arm();                                 // with no USB cable: the application's own shutdown followed (play.mjs)
      s.power_save_arm?.();                            // S-NVRAM without power_native: until the application's save
      const rec = s.switch_input('power', 1 - s.bit_of('power'));
      const save = s.power_save_wait?.() ?? null;
      if (save !== null) rec.power_save = save;
      this.settings_not_saved = save?.not_saved ?? null;
      return this.power_close(rec);
    }
    return null;
  }
  // after the step that powers the camera off (the lever's off, or an unplug with the lever off): the firmware's
  // power-off to its last write, where the body runs it, into the step's record, then the session closed
  // (run false: the camera's sleep, which makes no power-off: sleep_end)
  power_close(rec, run = true) {
    const s = this.session;
    const off = run ? s.power_down() : null;
    if (off?.supply_cut) rec.supply_cut = { lab_ns: off.lab_ns, errlog: off.errlog, ...(off.why && { why: off.why }), ...(off.alarm_s !== undefined && { alarm_s: off.alarm_s, usb: this.cable() }) };
    else if (off !== null) rec.power_off = { lab_ns: off.lab_ns, frames: off.frames, pins: off.pins, ready: off.ready, scpu: off.scpu, request_word: off.request_word, ...(off.follow && { follow: off.follow }), ...(off.shutdown_wait_ns && { shutdown_wait_ns: off.shutdown_wait_ns }) };
    // the physical controls stay where they are while the camera is off: the next power-on (control power) starts
    // there; a restart or camapp is a fresh start at the idle positions
    this.off_positions = s.positions();
    this.close_session();
    this.set_phase('off');
    return rec;
  }
  // The camera's own sleep (--sleep on; src/lab/sleep.mjs H-SLEEP): when the lab time that just ran put it to sleep, or
  // had its application power it off (then the firmware's power-off to its last write), the session is closed as at the
  // lever's off, rec.sleep and the status's slept say how. sleep_idle: the same in an idle slice, logged as an internal
  // entry, at which --replay ends the session there too. Both: whether it did
  sleep_end(rec) {
    const s = this.session, due = s?.sleep_due?.() ?? null;
    if (due === null) return this.own_end(rec);
    rec.sleep = { ...due, setting: s.lab.get(SLEEP_SETTING) };
    this.slept = { how: due.how, after_s: rec.sleep.setting, text: SLEPT_TEXT };
    this.power_close(rec, due.how === 'power off');
    return true;
  }
  sleep_idle() {
    const s = this.session, what = s?.sleep_due?.() ? 'sleep' : s?.own_off && s.power_off_due() ? 'power off' : null;
    if (what === null) return false;
    const rec = { kind: what === 'sleep' ? 'sleep' : 'power', token: what, state: {} }, lab_ns = s.lab.lab_time();
    this.sleep_end(rec);
    this.log_input({ type: 'internal', what }, rec, lab_ns);
    this.flush_log();
    this.publish_status();
    return true;
  }
  // The camera off by itself outside an input (E144, E148): the firmware reached the supply cut (play.mjs own_power_off),
  // or the standby's time limit passed (sleep_over). The session is closed as at the lever's off, and an internal entry
  // says so in the log, at which --replay ends the session there too. cut_by_firmware: whether the lab error e was the
  // former, the session then closed
  cut_idle() {
    const rec = { kind: 'power', token: 'supply cut', state: {} }, lab_ns = this.session.lab.lab_time();   // (before power_close, which runs a sleep's power-off)
    this.power_close(rec);
    this.log_input({ type: 'internal', what: 'supply cut' }, rec, lab_ns);
    this.flush_log();
    this.publish_status();
  }
  cut_by_firmware(e) {
    if (!(e instanceof LabError) || !this.session?.own_power_off?.()) return false;
    this.cut_idle();
    return true;
  }
  // The application's own power-off (play.mjs own_off_watch; docs/hle-gaps/4.9.md 4.9.15), called for in the lab time that
  // just ran: followed to its last write and the session closed, as at the lever's off; rec.own_off and the status's
  // own_off say who asked and after which input. A key does not wake that camera: the lever's off and on does
  // (control power, or a restart)
  own_end(rec) {
    const s = this.session, own = s?.own_off ?? null;
    if (own === null || !s.power_off_due()) return false;
    const after = this.last_input, text = own.reason === SHUTDOWN_REASON_EMPTY ? EMPTY_TEXT : s.heat?.off(own) ? HEAT_TEXT : `the camera switched itself off: its application called for a power-off (reason ${own.name})${after ? ` after the input ${after.what} on the screen ${after.gui}` : ''}; the power lever, or a restart, starts it again`;
    rec.own_off = { mode: own.mode, reason: own.name, from: own.from, lab_ns: own.lab_ns, ...(after ? { after } : {}) };
    this.power_close(rec);
    this.own_off = { reason: own.name, ...(after ? { after } : {}), text };
    return true;
  }
  // a camera that switched itself off is woken by a key's press (the power lever's: control power) as a new session from
  // the controls' positions, the press itself not given to it; logged as control power, which --replay runs
  wakes(inp) {
    if (this.slept === null || get(inp, 'type') !== 'key' || (get(inp, 'action') ?? 'down') !== 'down') return false;
    const c = BY_ID.get(P.controlId(inp.id));
    return c?.id === 'lv' || ['key', 'shutter', 'gui', 'fwkey', 'inject', 'power'].includes(c?.kind);
  }
  wake(inp) {
    const id = P.controlId(inp.id);
    this.control({ type: 'control', op: 'power', value: 1, woken_by: id, seq: inp.seq, t_wall: inp.t_wall });
    if (this.session !== null) this.woke_by = id;
  }
  // restart, power (value 0, false or null the lever's off, anything else its on; on when absent: a new session, or the
  // lever's step where the lever's off kept the session on, power), camapp (value 2: a new session with
  // the HLS components running, 3: with their transactions native too, 'auto': the body's default, camapp.mjs
  // CAMAPP_DEFAULT; other values, 1 when absent: one without), pause, resume, quit; the status is published before
  // the answer.
  control(inp) {
    const op = get(inp, 'op');
    // the session's lab time and pending idle slices as the control finds them, for the log: what the session did until
    // then (a self-timer's picture still being taken) is the replay's to do too
    const s = this.session, lab_ns = s?.lab.lab_time() ?? null, slices = this.idle_slices;
    let res = { kind: 'control', token: op, state: {} }, err = null;
    try {
      const value = has(inp, 'value') ? inp.value : 1;
      if (op === 'camapp') {                         // a new session with (2; 3: their transactions native) or without the components
        const cm = value === 'auto' ? camappOf(value) : Number(value);
        this.camapp_components = cm === 2 || cm === 3;
        this.camapp_native_tra = cm === 3;
        const pn = this.a.play_native ?? (cm === 3 ? 'auto' : 'off');
        this.camapp_play_native = pn === 'on' || (pn === 'auto' && cm === 3 && PLAY_NATIVE);
        this.take_reply = cm === 3;                  // S-TAKEPIC with camapp 3 (4.3.30)
        this.close_session();
        this.error = null;
        this.off_positions = null;
        this.open_session();
        res.token = `camapp ${this.camapp_native_tra ? 'native transactions' : this.camapp_components ? 'components' : 'on'}`;
      } else if (op === 'power' && value !== 0 && value !== false && value !== null && s !== null && this.lever_off_kept) {
        this.power('on');
      } else if (op === 'restart' || (op === 'power' && value !== 0 && value !== false && value !== null)) {
        this.close_session();
        this.error = null;
        if (op === 'restart') this.off_positions = null;      // power on keeps what the lever's off left (power)
        this.open_session();
      } else if (op === 'power') {
        if (this.session !== null) this.power('off');
        res.token = 'power off';
      } else if (op === 'pause') this.idle = 'off';
      else if (op === 'resume') { this.idle = 'wall'; this.anchor(); }
      else if (op === 'quit') this.set_stop(true);
      else { res = null; err = `control ${field(inp, 'op')}`; }
    } catch (e) {
      if (!(e instanceof LabError)) throw e;
      this.fail(e);
      res = null;
      err = cut(e.message, 2000);
    }
    if (err === null && (op === 'restart' || op === 'power' || op === 'camapp')) {   // in the session log: --replay restarts and powers off there too
      this.log_input(inp, null, lab_ns, slices);
      if (this.session !== s) this.log_ns = 0;               // (a new session's lab time starts again)
      this.flush_log();
    }
    this.publish_status();
    this.finish(inp, res, err);
  }
  // Append to the session log (in memory, the last 20,000; every entry also goes to session.jsonl).
  log_input(inp, rec, lab_ns = null, pending = this.idle_slices) {
    this.log_count += 1;
    // the idle slices since the last entry whose tick acted (a stand-in's reply or timed callback delivered there), by
    // their targets: --replay runs a slice to each (run_replay). The other slices' ticks found nothing due, so one wait
    // over them runs the same (X, 2026-12-22, E143: every slice's target logged gave the same replay)
    const slices = lab_ns === null ? [] : pending.filter((t) => t <= lab_ns);
    this.idle_slices = [];
    this.log_ns = lab_ns ?? 0;
    const entry = { seq: has(inp, 'seq') ? inp.seq : null, idx: this.log_count, lab_ns, ...(slices.length ? { idle_slices: slices } : {}),
      input: without(inp, ['t_wall', 'seq']), record: light(rec), frame: this.frame ? this.frame[3] : null };
    this.log.push(entry);
    this.env.onLogEntry?.(entry);
    if (this.log.length > 20000) {
      this.flush_log();
      this.log.splice(0, 1000);
      this.log_written -= 1000;
      this.env.onLogTrim?.(1000);
    }
    return entry;
  }
  flush_log() {
    const fresh = this.log.slice(this.log_written);
    if (fresh.length) {
      if (this.env.logSink) this.env.logSink('session.jsonl', fresh.map((e) => JSON.stringify(e) + '\n').join(''));
      this.log_written = this.log.length;
    }
  }
  // session.json's document (the model, arguments, stand-ins in use, the inputs in memory), at any time of the session.
  session_doc() {
    const s = this.session, dropped = this.log_count - this.log.length;
    const frames = this.a15_frames_closed + (s !== null ? s.a15_frames : 0);
    const args = { ...this.a }, lens = lensAsked(this.env), battery = batteryAsked(this.env);
    return { model: MODEL, firmware: firmwareDoc(), args, stand_ins: this.stand_ins_in_use(), assumptions_in_use: frames ? { A15: { frames, mode: this.a.a15 ?? 'auto' } } : {}, inputs: this.log,
      ...(dropped ? { inputs_dropped: dropped } : {}),              // the oldest inputs, trimmed from memory (log_input)
      ...(this.env.patch ? { patch: this.env.patch } : {}),        // the patch overlay the firmware ran with (src/fw/patch.mjs)
      ...(lens !== null ? { lens_model: lens } : {}),              // the lens asked for (src/lab/lenses.mjs; --replay)
      ...(battery !== null ? { battery } : {}),                    // the battery's option (battery.mjs; --replay)
      ...(this.patch_audit ? { patch_audit: this.patch_audit_doc() } : {}),   // and its audit (src/lab/patchaudit.mjs)
      ...(this.nvram_record ? { nvram: this.nvram_record } : {}),    // S-NVRAM: what each session started from (--replay)
      ...(this.carried_record ? { carried: this.carried_record } : {}),     // the first session's controls (--replay)
      ...(this.card_out_record ? { card_out: true } : {}),               // and its first card slot empty (--replay)
      ...(this.card_locked_record ? { card_locked: true } : {}),         // and its card locked (--replay)
      ...Object.fromEntries(Object.entries(this.cards_start).filter(([, c]) => c).map(([k, c]) => [k, cardDoc(c)])),   // the slots' cards: their capacity, blank or not
      ...(this.card_kept_record ? { card_kept: this.card_kept_record } : {}),   // and a kept card not blank (--replay)
      ...(this.cpu_faults_lenient ? { cpu_faults: cpuFaultsDoc() } : {}) };   // --cpu-faults lenient: the assumption hits
  }
  // At exit: session.json.
  write_log() {
    this.flush_log();
    const doc = this.session_doc();
    if (this.env.logSink) this.env.logSink('session.json', JSON.stringify(doc));
  }
  // --replay: the logged inputs at their lab times (idle off between them); internal entries post the touch gestures at
  // the lab time the session did, or end the session where it ended by itself (sleep_idle, cut_idle); a frame waits for a
  // later entry when its boundary lies past the next entry's lab time; restart, power and camapp run where they were
  // logged, at the lab time the session had
  // reached (none: no session was open, or a log from before 2026-12-24, whose controls run right after the entry before).
  // A log holds only inputs the session took, so one that is refused here is where the replay leaves it: said (env.note).
  // A touch off the panel, in a page's log from before 2026-12-24 on a body whose monitor is smaller than 900 x 600, is
  // held to the edge, where the lab put it then (play.mjs touch), and that is said too (E129 and E132, whose entry gives
  // no panel size, have no touch).
  run_replay(entries) {
    const say = (text) => this.env.note?.(`--replay: ${text}`), [pw, ph] = MODEL_INFO.panels.tft ?? [Infinity, Infinity];
    let edge = 0;
    const onPanel = (inp, e) => {
      if (inp.type !== 'touch' || !isNum(inp.x) || !isNum(inp.y)) return inp;
      const at = (v, n) => Math.max(0, Math.min(n - 1, Math.trunc(v))), x = at(inp.x, pw), y = at(inp.y, ph);
      if (x === inp.x && y === inp.y) return inp;
      if (!edge++) say(`log entry ${label(get(e, 'idx'))}, a touch at ${inp.x},${inp.y}, is off the ${pw} x ${ph} panel: it and others like it are held to the edge, as the lab did when it was recorded`);
      return { ...inp, x, y };
    };
    this.idle = 'off';
    const slicesOf = (e) => (this.a.x_mutant === 'replay-one-wait' ? [] : get(e, 'idle_slices') ?? []);
    const waitFor = (e) => {                         // the session's lab time to the entry's
      const s = this.session, lab_ns = get(e, 'lab_ns');
      this.replay_limit = lab_ns || s.lab.lab_time();
      if (!lab_ns || lab_ns <= s.lab.lab_time()) return;
      const m = this.marks();
      // the session's idle slices that delivered, to the same targets (one already past: no slice); a log without
      // them, or the mutant replay-one-wait, waits once and delivers at the input
      for (const t of slicesOf(e)) s.idle_slice(t);
      // the input came right after such a slice, one that ran to a frame's boundary: the time between is that frame's
      // composite, by the lab's own calls (X: 618 ns), less than a wait can run (its settle alone 1.6 us, X)
      if (slicesOf(e).length && lab_ns > s.lab.lab_time() && lab_ns - s.lab.lab_time() < SHORTEST_WAIT_NS) this.publish_frame('here');
      if (lab_ns > s.lab.lab_time()) s.replay_wait(lab_ns, this.a.x_mutant);    // ends there, no step rest after it (play.mjs)
      if (this.a.x_mutant === 'replay-frame-wait') this.publish_frame();     // a frame after each wait
      else if (this.replay_m === null) this.replay_m = m;
    };
    try {
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        let inp = e.input;
        const nxt = i + 1 < entries.length ? get(entries[i + 1], 'lab_ns') : null;
        if (inp.type === 'control') {
          if (['restart', 'power', 'camapp'].includes(inp.op)) {
            const s = this.session;
            if (s !== null && get(e, 'lab_ns')) waitFor(e);
            this.replay_limit = null;
            this.control({ ...inp, seq: -1, t_wall: this.wall() });
            if (this.phase === 'error') return;
            if (this.session !== s) this.replay_m = null;    // (a session kept on, power: its frame is still due)
          }
          continue;
        }
        const s = this.session, cut_there = inp.type === 'internal' && inp.what === 'supply cut';
        if (cut_there && s === null) continue;       // (it came in the lab time of the input before: apply)
        if (s === null) {
          const what = label(get(inp, 'id') || get(inp, 'action') || get(inp, 'what') || '');
          this.fail(new PlayError(`--replay: log entry ${label(get(e, 'idx'))} (${typeOf(inp)} ${what}) needs a session, and there is none (${this.phase}): no restart or power on is logged before it`));
          return;
        }
        if (cut_there) {
          // the cut stops the lab at its own lab time, which a wait to that time may end just short of: a slice more
          const off = () => s.own_power_off?.() || s.sleep_over?.();
          try {
            waitFor(e);
            if (!off()) s.idle_slice(s.lab.lab_time() + SLICE_NS);
          } catch (x) { if (!(x instanceof LabError) || !s.own_power_off?.()) throw x; }
          this.replay_m = null;
          if (!off()) {
            this.fail(new PlayError(`--replay: log entry ${label(get(e, 'idx'))}: the firmware powered the camera off there in the session, and it is on here`));
            return;
          }
          this.cut_idle();
          continue;
        }
        waitFor(e);
        // a frame does not run past the next entry's lab time, nor past an idle slice's delivery before it
        const due = i + 1 < entries.length ? slicesOf(entries[i + 1]).find((t) => t > s.lab.lab_time()) : undefined;
        this.replay_limit = due ?? (nxt || null);
        if (inp.type === 'internal' && (inp.what === 'sleep' || inp.what === 'power off')) {
          this.replay_m = null;
          if (!this.sleep_idle()) {
            this.fail(new PlayError(`--replay: log entry ${label(get(e, 'idx'))}: the camera ${inp.what === 'sleep' ? 'slept' : 'switched itself off'} there in the session, and is awake here`));
            return;
          }
          continue;
        }
        if (inp.type === 'internal') {
          const m = this.replay_m || this.marks();
          this.replay_m = null;
          this.after_lab_time(m);                    // the gestures pending at this lab time go to the GUI
          continue;
        }
        inp = { ...onPanel(inp, e), seq: -1, t_wall: this.wall() };
        const before = this.input_error, logged = this.log_count;
        this.input_error = null;
        this.apply(inp);                             // a failure closes the session (the loop then ends)
        if (this.session === null && this.phase === 'error') return;
        if (this.log_count === logged) {             // (nothing ran: refused, or a release that does nothing)
          if (this.input_error === null) this.input_error = before;
          else say(`log entry ${label(get(e, 'idx'))} (${typeOf(inp)}), which the session took, is refused here, and the replay goes on without it: ${cut(this.input_error, 300)}`);
        }
      }
    } finally {
      this.replay_limit = null;
    }
    if (this.replay_m !== null && this.session !== null) {
      const m = this.replay_m;
      this.replay_m = null;
      this.after_lab_time(m);
    }
  }
}
export { P };
