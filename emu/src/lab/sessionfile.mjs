// The session as one file a user can attach to a report (the players' Save session, GET /api/session-log,
// src/lab/player.mjs session_log): session.json's document (Player.session_doc) as bin/play.mjs --replay reads it, made
// for giving away. Only what is named here goes into it:
//   - the options that move the lab (SAVED_ARGS): no output directory, replay path, port or other host option;
//   - the inputs without the page's id, its count and its clock (PAGE_FIELDS), which a replay does not read;
//   - a patch overlay's summary with its files' names, not their paths; not the patch itself;
//   - the kept state each session started from (S-NVRAM, src/lab/nvramdoc.mjs) with the host's local time then: the
//     camera's settings as they were, whatever was entered in its menus among them. A replay needs it;
//   - of the card only its capacity and whether it was blank: its files are not in the document, and files put on it
//     while the camera ran are there by their names on the card, sizes and digests (src/lab/player.mjs card_put);
//   - of a picture of the user's own put before the lens (S-SCENE, src/lab/scenephoto.mjs) its size and digests, in the
//     input and once more in the document's pictures, which says that a replay needs it: never the picture.
// An error's text is left out (it may name a file of the host), and so are environment variables: the lens stand-in, the
// lens model and the battery, which can come from one, are recorded as the options they are.
// And what --replay refuses of a log that names its model, options or missing inputs (replay*Refusal; the others are
// player.mjs's). Pure: no host APIs.
import { MODEL, MODEL_INFO, LENS_DEFAULT } from '../fw/model.mjs';
import { MODELS } from '../fw/models.mjs';
import { show } from '../util/show.mjs';

export const SESSION_FORMAT = 'om-emu session', SESSION_VERSION = 1;
// the play options a session depends on, with their defaults (host/playcli.mjs ACTIONS; test_sessionlog.mjs compares)
export const SAVED_ARGS = Object.freeze({ lang: 'en', device: 'tft', a15: 'auto', start: 'shooting', tab: '7,1,1', idle: 'wall', touch: 'gui',
  us_clock: 'lab', hdmi: 'off', usb: 'cable', audio: 'auto', rotate: 'auto', sleep: 'off', heat: null, pack_temp: null, take: 'auto', cpu2: 'auto', irq: 'any', cpu3: 'auto', cpu1: 'auto', mvr: 'stand-in', wifi: 'stand-in', ble: 'none', c3d: 'stand-in', dsp: 'stand-in', loader: 'stand-in', lv_frames: 'auto', jpeg: 'full', speaker_drc: 'off', af: 'stand-in', dml: 'scene', time: 'machine',
  insn_ns: null, camapp: 'auto', play_native: 'auto', creative_dial: null, held: Object.freeze([]), no_bgdraw: false, compose: 'boundary', debug_api: false,
  x_mutant: null });
const PAGE_FIELDS = ['client', 'cseq', 't_client'];
// session_doc's fields that go into the file as they are
const AS_IS = ['model', 'firmware', 'stand_ins', 'assumptions_in_use', 'lens_model', 'battery', 'patch_audit', 'nvram', 'carried', 'card_out', 'card_locked', 'card', 'card2', 'inputs_dropped', 'cpu_faults'];
const NOT_COMPARED = ['idle', 'time', 'camapp', 'lv_frames', 'dml', 'debug_api', 'jpeg'];     // a replay's own (idle), player.mjs's refusals, one-sided, replayJpegRefusal

// --c3d native is an option of another om-emu (xulfr's fork: the OpenVG library replaced in software), under the same
// name in its logs' args: the reason to refuse such a log under either --c3d of this one, or null
export const replayOtherC3d = (file, doc) => (doc?.args?.c3d === 'native'
  ? `--replay ${file}: the session ran with --c3d native, another om-emu's drawing of the C3D screens, which this one does not have (--c3d stand-in or model): refused` : null);
const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const fileName = (p) => String(p).split(/[/\\]/).at(-1);
export const firmwareDoc = (code = MODEL) => ({ bin: MODELS[code].bin, version: MODELS[code].version });
const called = (code, fw) => `${code}${MODELS[code] ? ` (${MODELS[code].name})` : ''}${fw?.version ? ` firmware ${fw.version}` : ''}`;

export function savedArgs(a) {
  return Object.fromEntries(Object.entries(SAVED_ARGS).map(([k, d]) => [k, a[k] ?? d]));
}
// an option as play.mjs's command line gives it; [] for its default
function optionWords(k, v) {
  if (same(v, SAVED_ARGS[k])) return [];
  const opt = `--${k.replaceAll('_', '-')}`;
  if (v === true) return [opt];
  return Array.isArray(v) ? v.flatMap((x) => [opt, String(x)]) : [opt, String(v)];
}
// a patch summary (src/fw/patch.mjs applyPatches) with each file's name in place of its path, wherever a text gives it
export function patchNames(patch) {
  const files = [...patch.files].sort((x, y) => y.length - x.length);
  const text = (s) => files.reduce((t, f) => t.replaceAll(f, fileName(f)), s);
  const walk = (v) => (typeof v === 'string' ? text(v) : Array.isArray(v) ? v.map(walk)
    : isDict(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
  return walk(patch);
}
// the command that plays the file back, FILE in its place
function replayCommand(doc) {
  const words = Object.entries(doc.args).flatMap(([k, v]) => (k === 'idle' ? [] : optionWords(k, v)));
  return [...(doc.lens ? [`OM_EMU_LENS=${doc.lens}`] : []), ...(doc.nvram?.start_factor ? [`OM_EMU_START_FACTOR=${doc.nvram.start_factor}`] : []), 'node emu/bin/play.mjs --model', doc.model, ...words, ...(doc.lens_model ? ['--lens', doc.lens_model] : []),
    ...(doc.battery !== undefined ? ['--battery', doc.battery] : []), '--replay FILE'].join(' ') + (doc.patch ? ` (and the session's --patch or --main file: ${doc.patch.files.join(', ')})` : '');
}
// a slot's card at the first session's start ({sectors, blank}: Storage.card_start) as the log keeps it
export const cardDoc = (c) => (c.blank ? c : { ...c, note: 'the card was not blank: its files are not in this document, and a replay starts with a blank card of its capacity' });

// The user's pictures a log's inputs put before the lens, each once: [{sha256, w, h, file_sha256?}] (scenephoto.mjs)
export function scenePhotos(inputs) {
  const seen = new Map();
  for (const e of inputs) {
    const p = e?.input?.type === 'scene' ? e.input.change?.photo : null;
    if (isDict(p) && typeof p.sha256 === 'string') seen.set(p.sha256, p);
  }
  return [...seen.values()];
}
const PICTURES_NOTE = 'the scene was a picture of the user\'s own: it is not in this document, only its size and digests; a replay shows a grey card with a cross in its place unless play.mjs --scene-photo gives it the file';

// base: Player.session_doc()'s document; end: {phase, entry (the log's last entry, at the moment of the save: --replay
// runs on to it; null with no session), lens (the lens option where it was not the body's default,
// src/fw/model.mjs LENS_DEFAULT: 'stand-in', or 'native' where the native lens is an option; else null)}
export function sessionFile(base, end) {
  const doc = { format: SESSION_FORMAT, version: SESSION_VERSION, replay: null, phase: end.phase, args: savedArgs({ jpeg: 'blocks', lv_frames: 'off', ...base.args }) };   // (a Player without those options writes blocks, and ran with off)
  for (const k of AS_IS) if (base[k] !== undefined) doc[k] = base[k];
  if (base.patch) doc.patch = patchNames(base.patch);
  if (end.lens) doc.lens = end.lens;
  doc.inputs = [...base.inputs, ...(end.entry ? [end.entry] : [])].map((e) => ({ ...e, input: Object.fromEntries(Object.entries(e.input).filter(([k]) => !PAGE_FIELDS.includes(k))) }));
  const photos = scenePhotos(doc.inputs);
  if (photos.length) doc.pictures = { note: PICTURES_NOTE, photos };
  doc.replay = replayCommand(doc);
  return doc;
}

// The document of a --replay file named *.json, or null (a session.jsonl, or a file replayEntries refuses)
function documentOf(file, text) {
  const name = String(file).split('/').at(-1);
  if (!name.endsWith('.json') || name === '.json') return null;
  try { const doc = JSON.parse(text); return isDict(doc) ? doc : null; } catch { return null; }
}
// The reason to refuse a --replay of another model's log, or of another firmware release's, or null. A log that names
// no model (a session.jsonl, a session.json made before 2026-12-23) is not checked.
export function replayModelRefusal(file, text) {
  const doc = documentOf(file, text);
  if (typeof doc?.model !== 'string') return null;
  if (doc.model !== MODEL) return `--replay ${file}: the session ran on ${called(doc.model, doc.firmware)}: refused on ${called(MODEL, MODEL_INFO)} (give --model ${doc.model})`;
  const bin = doc.firmware?.bin;
  if (typeof bin === 'string' && bin !== MODEL_INFO.bin) return `--replay ${file}: the session ran on ${called(MODEL, doc.firmware)} (${bin}): refused on firmware ${MODEL_INFO.version} (${MODEL_INFO.bin})`;
  return null;
}
// The reason to refuse a --replay of a log without its first inputs (the Player keeps the last 20,000), or of a saved
// session (SESSION_FORMAT) under other options than its own, or null: a: this run's options, lens: its lens option
// ('native' or 'stand-in'). A session.json's options are its user's to give again, as before.
export function replayFileRefusal(file, text, a, lens) {
  const doc = documentOf(file, text);
  if (doc === null) return null;
  if (doc.inputs_dropped) return `--replay ${file}: the first ${show(doc.inputs_dropped)} inputs of the session are not in it (the player keeps the last 20,000): refused, the rest does not repeat the session (its session.jsonl, where the play server wrote one, has them all)`;
  if (doc.format !== SESSION_FORMAT) return null;
  if (doc.version !== SESSION_VERSION) return `--replay ${file}: a saved session of version ${show(doc.version)}, not ${SESSION_VERSION}: refused`;
  const otherC3d = replayOtherC3d(file, doc);
  if (otherC3d !== null) return otherC3d;
  const run = savedArgs(a), args = savedArgs(isDict(doc.args) ? doc.args : {});
  const other = Object.keys(SAVED_ARGS).filter((k) => !NOT_COMPARED.includes(k) && !same(args[k], run[k]));
  if (args.debug_api && !run.debug_api) other.push('debug_api');
  const why = other.map((k) => { const w = optionWords(k, args[k]); return w.length ? w.join(' ') : `no --${k.replaceAll('_', '-')}`; });
  if (MODEL_INFO.lens_native && (doc.lens ?? LENS_DEFAULT) !== lens) why.push(doc.lens ? `OM_EMU_LENS=${doc.lens}` : `no OM_EMU_LENS=${lens}`);
  return why.length ? `--replay ${file}: the session ran with ${why.join(', ')}: refused with other options (give them as its replay field does)` : null;
}
// A --replay document's battery (S-BATTERY, src/lab/battery.mjs) against this run's (battery: --battery's text, null: not
// given): the reason to refuse the replay, or null. A document made before the field was (2026-12-27) does not say what
// its session had, so one without it is not said to have run with none: where its session ran the periodic check
// (H-PWRCHECK) without the charger it had a percent, and this run needs one, whatever its value was; else (none, silent,
// empty, or a percent with the charger, which has the check by itself) it runs without the option, and the refusal of
// one says how to name it. A session.jsonl is not checked
export function replayBatteryRefusal(file, text, battery) {
  const doc = documentOf(file, text);
  if (doc === null) return null;
  const logged = doc.battery ?? null;
  if (logged === null && Array.isArray(doc.stand_ins) && doc.stand_ins.includes('H-PWRCHECK') && doc.args?.usb !== 'charger') {
    return battery === null ? `--replay ${file}: the session ran with a --battery that the file does not name: refused with none (give the session's own)` : null;
  }
  if (logged === battery) return null;
  if (logged === null) {
    return `--replay ${file}: the file names no --battery: refused with --battery ${battery} (leave it out; if the file is from before 2026-12-27, which did not name it, and the session had it, add "battery": ${JSON.stringify(battery)} to the file)`;
  }
  return `--replay ${file}: the session ran with --battery ${show(logged)}: refused with ${battery === null ? 'none' : `--battery ${battery}`} (give --battery ${show(logged)})`;
}
// The --jpeg a --replay file's session ran with: play.mjs replays under it where its user names none, whatever its
// own default (bin/session.mjs has another, and a log from before the option ran with blocks). null: a session.jsonl, which
// names no option
export function replayJpeg(file, text) {
  const doc = documentOf(file, text);
  return doc === null ? null : (isDict(doc.args) ? doc.args.jpeg : null) ?? 'blocks';
}
// A --replay document's --jpeg against this run's (absent is 'blocks', a Player's default): the reason to refuse the
// replay, or null. PLAY shows the pictures taken, so their files' detail is on the screen of the session too
export function replayJpegRefusal(file, text, jpeg) {
  const logged = replayJpeg(file, text), run = jpeg ?? 'blocks';
  return logged === null || logged === run ? null : `--replay ${file}: the session ran with --jpeg ${logged}: refused with --jpeg ${run} (give --jpeg ${logged}, or no --jpeg)`;
}
// The user's pictures a --replay file's log needs (scenePhotos), of a document or a session.jsonl; [] for a file that
// is neither, which the Player refuses with its reason
export function replayPhotos(file, text) {
  try {
    const inputs = String(file).endsWith('.json') ? JSON.parse(text)?.inputs : text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
    return Array.isArray(inputs) ? scenePhotos(inputs) : [];
  } catch { return []; }
}
// The cards a log's first session started with, {card, card2} ({sectors, blank} or null), so that a replay starts with blank
// ones of their capacities; note: what a card that was not blank means for the replay, or null; put: the same for
// files put on the card while the camera ran, whose bytes the log does not hold
export function replayCards(file, text) {
  const doc = documentOf(file, text);
  const of = (c) => (isDict(c) && Number.isSafeInteger(c.sectors) ? { sectors: c.sectors, blank: c.blank !== false } : null);
  const card = of(doc?.card), card2 = of(doc?.card2);
  const kept = [[card, 'first'], [card2, 'second']].filter(([c]) => c && !c.blank).map(([, n]) => n);
  const files = (Array.isArray(doc?.inputs) ? doc.inputs : []).flatMap((e) => (e?.input?.type === 'cardput' && Array.isArray(e.input.files) ? e.input.files : []));
  const put = files.length ? `${files.length} file(s) put on the running camera's card are not in the log: the replay takes the card out and in without them, so what depends on them differs` : null;
  return { card, card2, put, note: kept.length ? `the card in the ${kept.join(' and the ')} slot was not blank when the session began and its files are not in the log: the replay starts with a blank one, so what depends on them (playback, file numbers, the space left) differs` : null };
}
