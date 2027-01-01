// The scripted, headless play session: the supported scripting API of om-emu (bin/session.mjs is its command line).
// A project that modifies the firmware drives a whole verification from a shell script or a small module through
// this one module, with no import of the lab's internals and no HTTP server. It runs the play runtime's Player
// (src/lab/player.mjs) in this process with play's semantics (idle off: lab time moves only by the script's tokens),
// and every token becomes the JSON inputs of play's POST /api/input (key, dial, switch, token 'WAIT:ms', debug read,
// call and write, control), so nothing here is a second runtime.
//
//   const { openSession } = await import('.../emu/host/session.mjs');
//   const s = await openSession({ model: 'E147', patch: ['patch.json'], card: 'card.omsd', nvram: 'nv.json', out: 'run' });
//   for (const t of ['wait:1500', 's1', 'expect:gui~SHOOTING']) if (!s.step(t).ok) break;
//   const summary = s.close();          // summary.ok, summary.pokes, summary.patch_audit, ...
//
// openSession(options) -> a session (the lab's model is fixed at its first import: options.model, else OM_EMU_MODEL,
// else E143; a model other than the one already imported is refused). options:
//   model, patch [FILE...] | main FILE, card FILE (the card in the slot, written back in place at each session's end as
//   play's OM_EMU_CARD; absent: a blank card in memory that the firmware formats), cardPut ['DOS/PATH=LOCAL'...] (on
//   the card FILE before the first session mounts it), noCard (the first slot empty at the start, the card out of it
//   until a card:in token; a restart keeps the slot as the last session left it, card:out included, and restart:card=
//   FILE puts that card in), cardLocked (that card's lock switch set at the start, on a body whose write-protect pin the
//   rule reads: E143, E146, E147; card:lock and card:unlock move it while the card is out), cardDir
//   [DIR...] (every file under DIR onto the card FILE at the same path, as cardPut puts one: a mod's release folder),
//   cardGet ['DOS/PATH=LOCAL'...] (copied off at close), modCode ['0xLO-0xHI'...] (RAM a modification loads its own
//   code into: tasks may start there, H-MODCODE, src/lab/patchaudit.mjs), nvram 'off' (the default: a blank camera at each start) | FILE (kept there between sessions and runs, S-NVRAM),
//   nvramDefault true (in its place: the file bin/play.mjs keeps by default, a patched build's own; host/mcpworker.mjs),
//   loaded 'auto'|'on'|'off' (S-STALERAM), secReady true (--sec-ready, src/lab/secready.mjs: the static section-order
//   pass at the start, said and in the audit, and the run-time watch; needs patch or main), strict 'on'|'cache'|'off'
//   (src/lab/strict.mjs; absent: OM_STRICT), cpuFaults 'lenient'|'strict'|'report' (src/core/cpufaults.mjs; lenient,
//   the default, gives the summary's cpu_faults), creativeDial K, held [KEY...] (keys held down at power-on, released once
//   the start is done: H-STARTKEY reads MENU's), a15 'auto'|'off'|'on' and device 'tft'|'evf' (play's --a15
//   and --device), lens KEY (play's --lens: the lens on the mount, a key of src/lab/lenses.mjs or a part only one has;
//   'none': no lens asked for; absent: OM_EMU_LENS_MODEL; refused on a body with a built-in lens), hdmi 'off'|'on' (play's --hdmi: the HDMI port, off by default; the hdmi: and shot:hdmi: tokens need it), usb 'cable'|'host'|'storage' (play's --usb: storage, a computer that takes the card as a drive, src/lab/usbstore.mjs; host, a USB host behind the cable, S-USBHOST and A-SHIPDPS; each record then has usb; 'charger', a USB PD supply), battery 'PERCENT[:RATE]'|'silent'|'empty' (play's --battery, src/lab/battery.mjs; absent: OM_BATTERY), rotate 'auto'|'off'|'on' (play's --rotate: PER_ROTATE natively, H-ROTINIT; auto, the default, on where the body
//   has it: E143, E146, E147), sleep 'off'|'on' (play's --sleep: the camera's own sleep, off by default; src/lab/sleep.mjs), heat and packTemp C | C:RATE | raw=N (play's --heat and --pack-temp: the heat module, off by default, and the temperatures it measures; packTemp needs battery, usb 'charger' or heat; src/lab/heat.mjs), cpu2 'auto'|'stand-in'|'native', camapp 'auto'|'1'|'2'|'3' (auto, the default: 3 on E143, E146 and E147, 1 elsewhere), playNative 'auto'|'on'|'off'
//   (play's --cpu2, --camapp and --play-native), loader 'stand-in'|'native' (play's --loader, src/lab/loader.mjs),
//   jpeg 'blocks'|'full' (play's --jpeg, there full: a picture's file with all its detail),
//   lvFrames 'auto'|'off'|'on' (play's --lv-frames, the live view's frames through TAKE's sequencer: src/lab/take.mjs S-THRSRC),
//   speakerDrc 'off'|'on' (play's --speaker-drc, the sound IC's DRC on the speaker: src/lab/codecfx.mjs A-WM8946-4),
//   af 'stand-in'|'native' (play's --af, the phase AF's own task on the lab's frames: src/lab/afnative.mjs),
//   dml 'scene'|'net'|'auto' (play's --dml, what subject detection finds: the scene's subjects, or what the firmware's own
//   network finds in the picture; auto: the network for a picture of the user's own without marks: src/lab/mdetnet.mjs),
//   wifi 'stand-in'|'native' (play's --wifi, the wireless manager on CPU 1: src/lab/wifimgr.mjs), ble 'none'|'shutter'|'phone' (play's --ble, with wifi native: a peer for its Bluetooth, src/lab/blepeer.mjs), irq 'any' (play's --irq, interrupt acceptance at every instruction
//   boundary PSW allows; the TB-layout look model, tb, was removed on 2026-12-14),
//   time 'machine' (the default since 2026-12-03; machine-owned time: every core's
//   instructions move the lab clock at insnNs ns each, 2 by default, and the timer units and the cores' wakes run on
//   the device event scheduler; src/dev/sched.mjs, A-INSNTIME, A-CORETIME, H-LABWAIT; the summary's time) | 'lab' (the
//   lab clock moves only by the lab's doorbells), lang CODE (play's --lang; default 'en', validated against the model's supported
//   languages and kept across restart), osdErrors 'fail' (the default: a step with an OSD engine refusal fails) | 'report'
//   (the step's record only lists it), frameErrors 'report' (the default: a step with a refused composite, and
//   a shot: of the older frame that is left, only say so, and the summary counts them) | 'fail' (they fail),
//   maskReport true (each record's masked and the summary's masked_longest: the longest stretches with interrupts
//   masked, src/core/maskwin.mjs), imageRequests true (each record's image_requests: the image library's requests since
//   the last record, src/lab/imgwatch.mjs; the boot's in open's),
//   onReset 'fail' (the default: a step in which the firmware asks for the camera's
//   reset fails, src/lab/verdicts.mjs) | 'restart' (the camera starts again within that step, with the card, the
//   nvram FILE and the controls' positions as they were, the USB cable out: A-RESET-1; the rest of the step is
//   dropped, its record has reset; so too after a power-off with a start alarm, which else leaves the session off; a
//   reset asked for before the start is done still fails, so a build that resets at every start does not go on for
//   ever), nand 'extract'
//   (the default: unpacked/<code>'s NAND extract, whose records stop
//   at 64 KiB but for the images and the few src/fw/nand.mjs names) | 'bin' (the whole NAND read from the model's
//   .BIN, checks/lib/env.mjs loadNandBin: a record the extract does not keep),
//   out DIR (session-N.json logs; relative paths of the tokens resolve
//   against it), settle MS (the lab time after a press, a dial or a switch; default 600), tokens [TEXT...]
//   (checked before the boot: a token the grammar or the model does not have throws TokenError), say(line) (the human
//   lines: the patched firmware, the patch audit, the kept state, the card), onRecord(record) (each step's record as
//   it ends, in step order: a debug stop's record ends at the stop, before the records of the tokens run there),
//   atStop(record) (a debug stop's tokens for a lone step(): called at the stop and after each token run there, it
//   returns the next token's text, 'resume' to let the firmware go on, or null to end the run at the stop),
//   goOn true (for a caller that decides each token from the last record, bin/mcp.mjs: a failed step does not end the
//   session while the camera still runs, and after a lab error a restart token starts a new one; the record's ok and
//   error and the summary's ok, failed (the first failure) and errors are as without it; absent: the run ends there).
// It throws TokenError (a usage error) or SessionRefused (an option refused: a patch, the nvram file, a --card-put, an
// --out it cannot make; a local file a step cannot write is that step's failure, 'FILE: cannot write it (CODE)');
// a lab error during the boot is the first step's failure, not a throw.
// The session's methods (each step's record is the JSON line bin/session.mjs prints):
//   step(text)   one token -> {step, token, ok, phase, lab_ns, gui, frame, ...its result, cpu_faults? (lenient: the
//                assumptions the step hit, {id: count}), play_unanswered? (the playback requests the step met that the
//                stand-ins of the play module have no answer for, {id or name: count}), app_blocked? (the camera application blocked for good, which
//                fails the step: src/lab/appwait.mjs), error?}; after a failed step
//                (a firmware or lab error, a refused input, a failed expect) the session takes no more steps; a step
//                that met a debug stop returns the record that ran last (resume's), the others went to onRecord
//   run(texts)   the tokens in order until one fails; their records (a debug stop takes its tokens from texts)
// Traces and stops (the live debug route's probe, break and watch ops, src/debug/live.mjs; the armed sets are the
// script's: sent whole at each trace: or break: token and again after each restart): trace:PC[,PC...] and
// trace:mem:ADDR:LEN[:r|w|rw] record each hit while later steps run (a step's record: hits, the first HITS_PER_STEP,
// hits_dropped, hit_counts), trace:off disarms; trace:PC@N records core N's arrivals alone (a stop at a pc holds CPU 0
// only, so break:PC takes none); core:N reads native CPU 1, 2 or 3 (the route's core op); break:PC[,PC...] and
// break:mem:ADDR:LEN[:r|w|rw] (any core's access: stopped.watch.core) stop the firmware inside
// the step that meets one (its record: stopped), where only the AT_STOP kinds run until resume, whose record carries the
// rest of that step; break:off disarms. A run that ends at a stop (its tokens done) or fails there ends
// with the firmware held (StopEnd unwinds the tick: nothing runs after the stop) and the summary's ended_at_stop.
//   input(inp)   one raw input as POST /api/input takes it, its result; listed in the summary as the tokens' are
//                (a debug write, setReg(s) or call with mem among pokes, a harness token among harness_inputs, a
//                call that ran among calls; a poke's token is 'input', the others' entries have via 'input')
//   status()     the Player's status document (play's GET /api/status)
//   summary()    {summary, ok, model, patch, patch_audit, stand_ins, pokes, harness_inputs, calls, card, nvram, errors,
//                steps, failed, play_unanswered? (their sum over the run), traces ({armed: the arming steps, now, counts, hits_dropped, stops} or null),
//                ended_at_stop ({step, token, kind, pc, lab_ns} or null)}
//   close()      the session closed, --card-get's files copied off, the logs written; the summary
// Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { UsageError, intValue } from '../checks/lib/args.mjs';
import { soundSource } from '../src/lab/soundin.mjs';
import { flashSource } from '../src/lab/shoeflash.mjs';
import { SINKS } from '../src/lab/edid.mjs';
import { TEMPERATURE_FORMS, temperatureOf } from '../src/lab/temperature.mjs';
import { TEXT_KINDS } from '../src/fw/settext.mjs';
import { readPhoto, photoValue, PhotoRefused, NAME as PHOTO_NAME } from './photosettings.mjs';

export const PRESS_MS = 150, HOLD_MS = 2000, SETTLE_MS = 600, DIAL_MAX = 8, READ_MAX = 0x10000;
export const DRAG_MS = 300;             // touch:X,Y-X2,Y2's time on the panel, a move each WAIT_SLICE_MS of it
export const HITS_PER_STEP = 100;      // a record's hits: the first this many, the rest counted (hits_dropped)
// trace:PC:stack=N's bound (src/debug/live.mjs STACK_WORDS_MAX, which the live route checks); dump:'s, in bytes (the
// debug read's READ_MAX at a time)
export const STACK_WORDS = 256, DUMP_MAX = 64 * 1024 * 1024;
export class TokenError extends UsageError {}
const RESTART_ALARM_S = 1;             // the start alarm of the firmware's power-off with a restart (hle-gaps/4.7.md 4.7.64)

// usb:put's local file, or every file of a local directory below the card path: [{path, data: base64}]
function usbFiles({ text, path: at, file }) {
  const one = (local, dos) => {
    let stat;
    try { stat = fs.statSync(local); } catch (e) { throw new SessionRefused(`${text}: cannot read ${local} (${e.code ?? e.message})`); }
    if (stat.isDirectory()) return fs.readdirSync(local).sort().flatMap((n) => one(path.join(local, n), `${dos}/${n}`));
    return [{ path: dos, data: fs.readFileSync(local).toString('base64') }];
  };
  const files = one(file, at);
  if (!files.length) throw new SessionRefused(`${text}: ${file} holds no files (usb:mkdir:DOS/PATH makes a directory)`);
  return files;
}
export class SessionRefused extends Error {}
export function validateLang(lang, supported) {
  const code = lang === undefined ? 'en' : lang;
  if (typeof code !== 'string' || !code) throw new TokenError(`--lang ${JSON.stringify(code)}: not a language code`);
  if (supported && !supported.includes(code)) {
    throw new TokenError(`--lang ${code}: one of ${[...supported].sort().join(', ')}`);
  }
  return code;
}
export const CPU2_CHOICES = ['auto', 'stand-in', 'native'];
export const LOADER_CHOICES = ['stand-in', 'native'];
export const CAMAPP_CHOICES = ['auto', '1', '2', '3'];
export const PLAY_NATIVE_CHOICES = ['auto', 'on', 'off'];
export function validateCpu2(cpu2) {
  const v = cpu2 === undefined ? 'auto' : cpu2;
  if (typeof v !== 'string' || !CPU2_CHOICES.includes(v)) throw new TokenError(`--cpu2 ${v}: one of ${CPU2_CHOICES.join(', ')}`);
  return v;
}
export function validateCamapp(camapp) {
  const v = camapp === undefined ? 'auto' : (typeof camapp === 'number' ? String(camapp) : camapp);
  if (typeof v !== 'string' || !CAMAPP_CHOICES.includes(v)) throw new TokenError(`--camapp ${camapp}: one of ${CAMAPP_CHOICES.join(', ')}`);
  return v;
}
export function validatePlayNative(playNative) {
  const v = playNative === undefined ? 'auto' : playNative;
  if (typeof v !== 'string' || !PLAY_NATIVE_CHOICES.includes(v)) throw new TokenError(`--play-native ${v}: one of ${PLAY_NATIVE_CHOICES.join(', ')}`);
  return v;
}
// The files under a host folder as cardPut takes them ([{path, bytes}], '/' between the parts, in name order): what a
// card mod's release folder holds. A link or another special file is refused, not followed.
export function dirFiles(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name), r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(p, r);
      else if (e.isFile()) out.push({ path: r, bytes: new Uint8Array(fs.readFileSync(p)) });
      else throw new SessionRefused(`--card-dir ${dir}: ${r} is neither a file nor a folder`);
    }
  };
  walk(dir, '');
  return out;
}
class StopEnd extends Error {}          // unwinds a held debug stop at the script's end or a failure there
// the steps that run at a debug stop (the firmware held inside a tick): reads, pokes, checks, the card, arming, resume
const AT_STOP = new Set(['read', 'dump', 'write', 'call', 'setting', 'expect', 'card-ls', 'card-get', 'exif', 'shot', 'core', 'trace', 'break', 'resume']);

// ---- the token grammar (firmware-free) --------------------------------------------------------------------------
// A script's text as tokens: '#' at a token's start comments out the rest of its line; tokens are separated by white
// space, and a double-quoted part ("FILM 1") keeps its spaces (the quotes dropped; \" and \\ inside quotes).
export function splitScript(text) {
  const out = [];
  for (const line of String(text).split(/\r\n|\r|\n/)) {
    let cur = null, q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '\\' && (line[i + 1] === '"' || line[i + 1] === '\\')) cur += line[++i];
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') { cur ??= ''; q = true; }
      else if (/\s/.test(c)) { if (cur !== null) out.push(cur); cur = null; }
      else if (c === '#' && cur === null) break;
      else cur = (cur ?? '') + c;
    }
    if (q) throw new TokenError(`unclosed quote in ${JSON.stringify(line)}`);
    if (cur !== null) out.push(cur);
  }
  return out;
}

const ID = '[a-z][a-z0-9_]*';
const PLAY_TOKEN = /^(?:(?:WAIT|WAIT_UNTIL|EV|SET|CLOCK|GET|XCALL|WINDOWS):\S+|OPEN|CLOSE|WINDOWS|INTC|VSC|B2|EYE|STORE)$/;
// play's tokens that are harness inputs, not the camera's (the summary lists them): a GUI event posted, a setting
// set through its native setter, the clock set, a native call of the lab's
const HARNESS_TOKEN = /^(?:EV:|SET:|CLOCK:|XCALL:|OPEN$|CLOSE$)/;
const RESERVED = ['wait', 'hold', 'tilt', 'touch', 'scene', 'sound', 'flash', 'position', 'battery', 'heat', 'pack-temp', 'usb', 'hdmi', 'wifi', 'ble', 'switch', 'restart', 'shot', 'read', 'dump', 'write', 'call', 'setting', 'settings-save', 'settings-load', 'photo', 'exif', 'expect', 'core', 'trace', 'break', 'resume'];
// a setting as a token gives it: an id (decimal or 0x) or a name of the firmware's own (MODE_MOVIE), resolved per body
// by openSession (src/fw/setnames.mjs; the names read from the user's firmware, host/setnames.mjs)
const SETTING = '(?:\\d+|0x[0-9a-fA-F]+|[A-Z][A-Z0-9_]*)';
const settingOf = (s) => (/^[A-Z]/.test(s) ? s : Number(s));
const CALL_KEYS =['d0', 'd1', 'd2', 'd3', 'a0', 'a1', 'a2', 'a3', 'mdr', 'limit', 'space', 'entry', 'stop', 'frame'];
// the fields of a call:@FILE request (src/debug/call.mjs callSpec's)
export const CALL_FILE_KEYS = ['fn', 'space', 'entry', 'stops', 'regs', 'sp', 'mdr', 'stack', 'frame', 'mem', 'read', 'restore', 'limit', 'scratch'];
export const EXIF_FIELDS = {
  ifd0: { Make: 0x010f, Model: 0x0110, ImageDescription: 0x010e, Orientation: 0x0112, Software: 0x0131, DateTime: 0x0132, Artist: 0x013b, Copyright: 0x8298 },
  exif: { ExposureTime: 0x829a, FNumber: 0x829d, ExposureProgram: 0x8822, ISO: 0x8827, DateTimeOriginal: 0x9003, DateTimeDigitized: 0x9004,
    ExposureBias: 0x9204, Flash: 0x9209, FocalLength: 0x920a, UserComment: 0x9286, ColorSpace: 0xa001, PixelXDimension: 0xa002, PixelYDimension: 0xa003 },
};
const FIELD_NAMES = new Set([...Object.keys(EXIF_FIELDS.ifd0), ...Object.keys(EXIF_FIELDS.exif)]);
const addrOf = (t, s, what) => {
  const v = intValue(s);
  if (v === null || v < 0 || v > 0xffffffff) throw new TokenError(`${t}: ${what} ${JSON.stringify(s)} is not a 32-bit address`);
  return v;
};
// a trace: or break: token's PC[@N]: the pc, or {pc, core}; break: holds CPU 0 alone
const pcOf = (t, s, kind) => {
  const m = /^(.*)@([^@]*)$/.exec(s), pc = addrOf(t, m ? m[1] : s, 'the pc');
  if (!m) return pc;
  const core = /^[0-3]$/.test(m[2]) ? Number(m[2]) : null;
  if (core === null) throw new TokenError(`${t}: the core ${JSON.stringify(m[2])} is not 0..3`);
  if (kind === 'trace') return { pc, core };
  if (core !== 0) throw new TokenError(`${t}: a debug stop holds CPU 0 alone; trace:${m[1]}@${core} records core ${core}'s arrivals`);
  return pc;
};
const hexOf = (t, s) => {
  if (!/^(?:[0-9a-fA-F]{2})+$/.test(s)) throw new TokenError(`${t}: ${JSON.stringify(s)} is not hex bytes (an even number of hex digits)`);
  return s.toLowerCase();
};
const dosPath = (t, s) => {
  const p = String(s).replace(/^[/\\]+/, '').replaceAll('\\', '/');
  if (!p || /[:"<>|]/.test(p) || /[*?]/.test(p.split('/').slice(0, -1).join('/'))) throw new TokenError(`${t}: ${JSON.stringify(s)} is not a card path (DOS/PATH, '*' and '?' in its last part only)`);
  return p;
};

// A scene: token's fields as the change the page sends (src/lab/play.mjs scene_input). The keys and their ranges are the
// scene's own (scene.mjs applySceneChange), checked by openSession's checkScenes, so a field it gains needs nothing
// here; only the forms are the token's: liveview 1|0, on|off or true|false; a number, or A/B as the quotient
// (shutter_s=1/125); af_point=X/Y; layer.N.FIELD=V, a field of the preset's layer N (one layer a token); photo=FILE.jpg,
// a picture of the user's own as the scene (openSession's checkStep reads the file: host/scenephoto.mjs); subject=KIND
// with subject.FIELD=V, a subject added to the scene (scene.mjs subjectDoc), or subject=none
const SCENE_FORMS = 'scene:on, scene:off or scene:KEY=VALUE[,KEY=VALUE] (preset, liveview, ev, meter, hot_pixels=on, light=2850K or neutral, focal_mm, aperture, focus_m, mode, shutter_s, iso, comp_ev, noise=off, af_point=X/Y, layer.N.depth_m, layer.N.speed, photo=FILE.jpg, photo_mm, subject=KIND or none, subject.depth_m, subject.speed, subject.at=X/Y or subject.x_m and subject.y_m, subject.box=X0/Y0/X1/Y1)';
const NUM = '-?\\d+(?:\\.\\d+)?';
function sceneChange(t, text) {
  if (text === 'on' || text === 'off') return { liveview: text === 'on' };
  const change = {}, bad = (why) => new TokenError(`${t}: ${why}: ${SCENE_FORMS}`);
  const put = (o, k, v) => { if (Object.hasOwn(o, k)) throw bad(`${k}= given twice`); o[k] = v; };
  for (const kv of text.split(',')) {
    const sub = /^subject(?:\.(depth_m|speed|at|x_m|y_m|box))?=([^=]+)$/.exec(kv);
    if (sub) {
      const [, field = 'kind', v] = sub, list = v.split('/').map(Number), n = { at: 2, box: 4 }[field];
      if (field !== 'kind' && (list.length !== (n ?? 1) || !v.split('/').every((x) => new RegExp(`^${NUM}$`).test(x)))) throw bad(`subject.${field}=${v} is not ${n ? `${n} numbers with / between` : 'a number'}`);
      if (field === 'kind' && v === 'none') { put(change, 'subject', null); continue; }
      if (change.subject === null) throw bad('subject=none has no fields');
      change.subject ??= {};
      put(change.subject, field, field === 'kind' ? v : n ? list : list[0]);
      continue;
    }
    const m = /^([a-z][a-z0-9_]*)(?:\.(\d+)\.([a-z][a-z0-9_]*))?=([^=]+)$/.exec(kv);
    if (!m || (m[2] !== undefined) !== (m[1] === 'layer')) throw bad(`${JSON.stringify(kv)} is not KEY=VALUE`);
    const [, k, index, field, v] = m, q = new RegExp(`^(${NUM})/(${NUM})$`).exec(v);
    if (k === 'liveview') {
      const on = /^(?:1|on|true)$/.test(v);
      if (!on && !/^(?:0|off|false)$/.test(v)) throw bad(`liveview=${v} is not 1 or 0`);
      put(change, k, on);
      continue;
    }
    if (k === 'af_point' && !q) throw bad(`af_point=${v} is not X/Y, fractions of the frame`);
    const value = k === 'af_point' ? [Number(q[1]), Number(q[2])] : q ? Number(q[1]) / Number(q[2]) : new RegExp(`^${NUM}$`).test(v) ? Number(v) : v;
    if (index === undefined) { put(change, k, value); continue; }
    change.layer ??= { index: Number(index) };
    if (change.layer.index !== Number(index)) throw bad(`layers ${change.layer.index} and ${index} in one token`);
    put(change.layer, field, value);
  }
  return change;
}

// A sound: token's fields as the input's source (src/lab/soundin.mjs, which checks the ranges): V, or L/R for the
// left and the right channel; a level 'off' is a silent channel
const SOUND_FORMS = 'sound:off or sound:tone=HZ[/HZ][,level=DB[/DB]] (dB of full scale, off for a silent channel; L/R: left and right)';
function soundOf(t, text) {
  if (text === 'off') return null;
  const source = {}, bad = (why) => new TokenError(`${t}: ${why}: ${SOUND_FORMS}`);
  for (const kv of text.split(',')) {
    const m = /^(tone|level)=([^=/]+)(?:\/([^=/]+))?$/.exec(kv);
    if (!m) throw bad(`${JSON.stringify(kv)} is not tone= or level=`);
    if (Object.hasOwn(source, m[1])) throw bad(`${m[1]}= given twice`);
    const value = (v) => {
      if (m[1] === 'level' && v === 'off') return null;
      if (!new RegExp(`^${NUM}$`).test(v)) throw bad(`${m[1]} ${JSON.stringify(v)} is not a number`);
      return Number(v);
    };
    source[m[1]] = m[3] === undefined ? value(m[2]) : [value(m[2]), value(m[3])];
  }
  try { soundSource(source); } catch (e) { if (e instanceof RangeError) throw new TokenError(`${t}: ${e.message}`); throw e; }
  return source;
}

// A flash: token's fields as the input's flash (src/lab/shoeflash.mjs, which checks them); flash:on is its default
const FLASH_FORMS = 'flash:on, flash:off or flash:KEY=VALUE[,KEY=VALUE] (mode=ttl|auto|manual|fp-ttl|fp-manual|multi, charge=flash|camera, code=N, caps=MODE[+MODE], form=old|new|relative, ready, manual_light, warning or closed=1|0)';
function flashOf(t, text) {
  if (text === 'off') return null;
  const flash = {}, bad = (why) => new TokenError(`${t}: ${why}: ${FLASH_FORMS}`);
  if (text !== 'on') for (const kv of text.split(',')) {
    const m = /^(mode|charge|ready|code|caps|form|manual_light|warning|closed)=([^=]+)$/.exec(kv), yes = m && ['ready', 'manual_light', 'warning', 'closed'].includes(m[1]);
    if (!m) throw bad(`${JSON.stringify(kv)} is not mode=, charge=, code=, caps=, form=, ready=, manual_light=, warning= or closed=`);
    if (Object.hasOwn(flash, m[1])) throw bad(`${m[1]}= given twice`);
    if (yes && !/^[01]$/.test(m[2])) throw bad(`${m[1]}=${m[2]} is not 1 or 0`);
    if (m[1] === 'code' && !/^\d+$/.test(m[2])) throw bad(`code=${m[2]} is not a number`);
    flash[m[1]] = yes ? m[2] === '1' : m[1] === 'code' ? Number(m[2]) : m[1] === 'caps' ? m[2].split('+') : m[2];
  }
  try { return flashSource(flash); } catch (e) { if (e instanceof RangeError) throw new TokenError(`${t}: ${e.message}`); throw e; }
}

// One token -> its step: {text, kind, ...}. TokenError for a token the grammar does not have.
export function parseToken(t) {
  if (typeof t !== 'string' || !t) throw new TokenError(`a token is a non-empty string, not ${JSON.stringify(t)}`);
  let m;
  const step = (kind, more = {}) => ({ text: t, kind, ...more });
  if ((m = /^wait:(\d+)$/.exec(t))) return step('wait', { ms: Number(m[1]) });
  if ((m = new RegExp(`^hold:(${ID})(?::(\\d+))?$`).exec(t))) return step('hold', { id: m[1], ms: m[2] === undefined ? HOLD_MS : Number(m[2]) });
  if ((m = new RegExp(`^switch:(${ID})(?:=(\\d+)|([+-]\\d+))$`).exec(t))) return step('switch', { id: m[1], ...(m[2] !== undefined ? { value: Number(m[2]) } : { by: Number(m[3]) }) });
  if (t === 'power:off') return step('power');
  // tilt:roll=R[,pitch=P][,heading=H], in any order: the play input tilt (degrees; a roll or pitch left out is 0, a
  // heading left out stays as it is), which waits its own lab time
  if ((m = /^tilt:((?:roll|pitch|heading)=-?\d+(?:\.\d+)?(?:,(?:roll|pitch|heading)=-?\d+(?:\.\d+)?){0,2})$/.exec(t))) {
    const v = Object.fromEntries(m[1].split(',').map((kv) => kv.split('=')).map(([k, x]) => [k, Number(x)]));
    if (m[1].split(',').length !== Object.keys(v).length) throw new TokenError(`${t}: roll=, pitch= or heading= given twice`);
    return step('tilt', { roll: v.roll ?? 0, pitch: v.pitch ?? 0, ...(v.heading !== undefined && { heading: v.heading }) });
  }
  if (/^tilt(?::|$)/.test(t)) throw new TokenError(`${t}: tilt:roll=R[,pitch=P][,heading=H] (degrees)`);
  // touch:X,Y[:MS] a tap (or a press held MS), touch:X,Y-X2,Y2[:MS] a drag, touch:down|move|up:X,Y one sample; pixels
  // of the TFT panel, whose size openSession checks
  if ((m = /^touch:(?:(down|move|up):)?(\d+),(\d+)(?:-(\d+),(\d+))?(?::(\d+))?$/.exec(t)) && !(m[1] && (m[4] !== undefined || m[6] !== undefined))) {
    const ms = m[6] === undefined ? null : Number(m[6]), at = [Number(m[2]), Number(m[3])], to = m[4] === undefined ? null : [Number(m[4]), Number(m[5])];
    return step('touch', m[1] ? { action: m[1], at } : { at, ...(to ? { to } : {}), ms: ms ?? (to ? DRAG_MS : PRESS_MS) });
  }
  if (/^touch(?::|$)/.test(t)) throw new TokenError(`${t}: touch:X,Y[:MS], touch:X,Y-X2,Y2[:MS] or touch:down|move|up:X,Y (pixels of the TFT panel)`);
  if ((m = /^scene:(.+)$/.exec(t))) return step('scene', { change: sceneChange(t, m[1]) });
  if (/^scene(?::|$)/.test(t)) throw new TokenError(`${t}: ${SCENE_FORMS}`);
  if ((m = /^sound:(.+)$/.exec(t))) return step('sound', { source: soundOf(t, m[1]) });
  if (/^sound(?::|$)/.test(t)) throw new TokenError(`${t}: ${SOUND_FORMS}`);
  if ((m = /^flash:(.+)$/.exec(t))) return step('flash', { flash: flashOf(t, m[1]) });
  if (/^flash(?::|$)/.test(t)) throw new TokenError(`${t}: ${FLASH_FORMS}`);
  // position:lat=DEG,lon=DEG (south and west negative), position:search, position:off: the play input position (S-PHONEPOS)
  if ((m = /^position:(lat|lon)=(-?\d+(?:\.\d+)?),(lat|lon)=(-?\d+(?:\.\d+)?)$/.exec(t)) && m[1] !== m[3]) return step('position', { [m[1]]: Number(m[2]), [m[3]]: Number(m[4]) });
  if ((m = /^position:(search|off)$/.exec(t))) return step('position', { state: m[1] });
  if (/^position(?::|$)/.test(t)) throw new TokenError(`${t}: position:lat=DEG,lon=DEG (south and west negative), position:search or position:off`);
  if ((m = /^battery:(\d{1,3})$/.exec(t)) && Number(m[1]) <= 100) return step('battery', { percent: Number(m[1]) });
  if (/^battery(?::|$)/.test(t)) throw new TokenError(`${t}: battery:PERCENT, 0 to 100 (a session with --battery)`);
  // heat:VALUE and pack-temp:VALUE: the play input heat (src/lab/heat.mjs)
  if ((m = /^(heat|pack-temp)(?::(.+))?$/.exec(t))) {
    try { temperatureOf(m[2] ?? ''); } catch (e) { throw new TokenError(`${t}: ${TEMPERATURE_FORMS}`); }
    return step('heat', { what: m[1] === 'heat' ? 'camera' : 'pack', value: m[2] });
  }
  if ((m = /^(usb|hdmi):(plug|unplug)$/.exec(t))) return step('cable', { port: m[1], action: m[2] });
  if ((m = /^hdmi:plug:(.+)$/.exec(t))) {
    if (!Object.hasOwn(SINKS, m[1])) throw new TokenError(`${t}: hdmi:plug:SINK, SINK one of ${Object.keys(SINKS).join(', ')}`);
    return step('cable', { port: 'hdmi', action: 'plug', sink: m[1] });
  }
  // the computer behind the cable (--usb storage): its eject, and its changes to the card's files
  if (t === 'usb:eject') return step('usbhost', { action: 'eject' });
  if ((m = /^usb:put:([^=]+)=(.+)$/.exec(t))) return step('usbhost', { action: 'put', path: m[1], file: m[2] });
  if ((m = /^usb:(mkdir|rm|rmtree):(.+)$/.exec(t))) return step('usbhost', { action: m[1], path: m[2] });
  if (/^usb:(eject|put|mkdir|rm|rmtree)(?::|$)/.test(t)) throw new TokenError(`${t}: usb:eject, usb:put:DOS/PATH=LOCAL, usb:mkdir:DOS/PATH, usb:rm:DOS/PATH or usb:rmtree:DOS/PATH`);
  // S-WIFIPEER, a station on the camera's own Wi-Fi (--wifi native; src/lab/wifipeer.mjs)
  if ((m = /^wifi:join(?::([\d.]+))?$/.exec(t))) return step('wifi', { action: 'join', ...(m[1] ? { at: m[1] } : {}) });
  if (t === 'wifi:leave') return step('wifi', { action: 'leave' });
  if ((m = /^wifi:get:(\/.+)$/.exec(t))) return step('wifi', { action: 'get', at: m[1] });
  if ((m = /^wifi:post:(\/.+)=([^=]+)$/.exec(t))) return step('wifi', { action: 'post', at: m[1], file: m[2] });
  if ((m = /^wifi:frame:(.+\.jpe?g)$/i.exec(t))) return step('wifi', { action: 'frame', file: m[1] });
  if (/^wifi(?::|$)/.test(t)) throw new TokenError(`${t}: wifi:join[:IP], wifi:leave, wifi:get:/NAME.cgi?QUERY, wifi:post:/NAME.cgi?QUERY=FILE or wifi:frame:FILE.jpg`);
  // S-BLEPEER, a wireless shutter release or a phone on the camera's Bluetooth (--wifi native --ble; src/lab/blepeer.mjs)
  if ((m = /^ble:(pair|connect|half|full|up|movie|sleep|awake|drop|wake|key(?::wrong)?|go|wifi|remote)$/.exec(t))) return step('ble', { action: m[1] });
  if (/^ble(?::|$)/.test(t)) throw new TokenError(`${t}: ble:pair, ble:connect, ble:half, ble:full, ble:up, ble:movie, ble:sleep, ble:awake or ble:wake (--ble shutter), ble:key[:wrong], ble:go, ble:wifi or ble:remote (--ble phone), ble:drop`);
  if ((m = /^(usb|hdmi)(?::|$)/.exec(t))) throw new TokenError(`${t}: ${m[1]}:plug or ${m[1]}:unplug`);
  if ((m = /^restart(?::card=(.+))?$/.exec(t))) return step('restart', { card: m[1] ?? null });
  if ((m = /^shot:(?:(hdmi):)?(.+\.png)$/i.exec(t))) return step('shot', { file: m[2], ...(m[1] ? { hdmi: true } : {}) });
  if ((m = /^read:([^:]+):([^:]+)$/.exec(t))) {
    const len = intValue(m[2]);
    if (len === null || len < 1 || len > READ_MAX) throw new TokenError(`${t}: the length ${JSON.stringify(m[2])} is not 1..${READ_MAX}`);
    return step('read', { addr: addrOf(t, m[1], 'the address'), len });
  }
  if ((m = /^write:([^=]+)=(.*)$/.exec(t))) return step('write', { addr: addrOf(t, m[1], 'the address'), hex: hexOf(t, m[2]) });
  if ((m = new RegExp(`^setting:(${SETTING})(?::bank=(\\d+)(?:,row=([01]))?)?$`).exec(t))) {
    return step('setting', { setting: settingOf(m[1]), ...(m[2] !== undefined ? { bank: Number(m[2]), row: Number(m[3] ?? 0) } : {}) });
  }
  if (/^setting(?::|$)/.test(t)) throw new TokenError(`${t}: setting:ID or setting:NAME (setting:44, setting:MODE_MOVIE), and :bank=N[,row=0|1] for a custom mode's bank`);
  // the settings text (src/debug/settext.mjs H-SETTEXT): settings-save:[SECTION[,SECTION...]=]FILE, settings-load:FILE
  if ((m = /^settings-save:(?:([^=]*)=)?([^=]+)$/.exec(t))) {
    const save = (m[1] ?? 'current').split(','), odd = save.filter((x) => !(Object.hasOwn(TEXT_KINDS, x) || (x === 'all' && save.length === 1)));
    if (odd.length) throw new TokenError(`${t}: ${odd.map((x) => JSON.stringify(x)).join(', ')} is no section (${Object.keys(TEXT_KINDS).join(', ')}; or all by itself)`);
    return step('settings-save', { save, file: m[2] });
  }
  if ((m = /^settings-load:(.+)$/.exec(t))) return step('settings-load', { file: m[1] });
  if (/^settings-(?:save|load)(?::|$)/.test(t)) throw new TokenError(`${t}: settings-save:FILE, settings-save:SECTION[,SECTION...]=FILE (${Object.keys(TEXT_KINDS).join(', ')}, or all) or settings-load:FILE`);
  if (t === 'photo' || t === 'photo:steps') return step('photo', { steps: t !== 'photo' });
  if (/^photo:/.test(t)) throw new TokenError(`${t}: photo or photo:steps`);
  if ((m = /^call:@(.+)$/.exec(t))) return step('call', { file: m[1] });      // the request's JSON (read once the lab is in)
  if ((m = /^call:([^:]+)(?::(.*))?$/.exec(t))) {
    const regs = {}, stops = [];
    let limit = null, space = null, entry = null, frame = null, mdr = null;
    for (const kv of (m[2] ?? '').split(',').filter(Boolean)) {
      const [k, v, more] = kv.split('=');
      if (more !== undefined || v === undefined || !CALL_KEYS.includes(k)) throw new TokenError(`${t}: ${JSON.stringify(kv)} is not one of ${CALL_KEYS.map((x) => `${x}=`).join(', ')}`);
      if (k === 'space') { if (v !== 'notation' && v !== 'runtime') throw new TokenError(`${t}: space=notation or space=runtime`); space = v; continue; }
      if ((k === 'entry' && entry !== null) || (k === 'frame' && frame !== null) || (k === 'mdr' && mdr !== null)) throw new TokenError(`${t}: ${k}= given twice`);
      if (k === 'frame') {
        const f = /^([^/]+)\/([^/]+)$/.exec(v), [mask, size] = f ? [intValue(f[1]), intValue(f[2])] : [null, null];
        if (mask === null || size === null || mask < 0 || mask > 255 || size < 0 || size > 255) throw new TokenError(`${t}: frame=MASK/SIZE, two bytes (frame=0xf0/20)`);
        frame = [mask, size];
        continue;
      }
      const n = intValue(v);
      if (n === null || n < 0 || n > 0xffffffff) throw new TokenError(`${t}: ${k}=${v} is not a 32-bit value`);
      if (k === 'limit') limit = n; else if (k === 'entry') entry = n; else if (k === 'stop') stops.push(n); else if (k === 'mdr') mdr = n; else regs[k] = n;
    }
    return step('call', { fn: addrOf(t, m[1], 'the function'), regs, limit, space, ...(entry !== null ? { entry } : {}), ...(stops.length ? { stops } : {}), ...(frame ? { frame } : {}), ...(mdr !== null ? { mdr } : {}) });
  }
  if ((m = /^(trace|break):(?:(off)|mem:([^:]+):([^:]+)(?::(r|w|rw))?|([^:]+)(?::stack=([^:]*))?)$/.exec(t))) {
    if (m[2]) return step(m[1], { off: true });
    if (m[7] !== undefined) {                     // trace:PC[,PC...]:stack=N: each hit at these pcs carries N stack words
      const n = intValue(m[7]);
      if (m[1] !== 'trace') throw new TokenError(`${t}: stack=N is trace's (a stop's read: reads the stack there)`);
      if (n === null || n < 1 || n > STACK_WORDS) throw new TokenError(`${t}: stack=${m[7]} is not 1..${STACK_WORDS} words`);
      return step('trace', { pcs: m[6].split(',').map((a) => pcOf(t, a, 'trace')), stack: n });
    }
    if (m[6] !== undefined) return step(m[1], { pcs: m[6].split(',').map((a) => pcOf(t, a, m[1])) });
    const len = intValue(m[4]), lo = addrOf(t, m[3], 'the address');
    if (len === null || len < 1 || lo + len > 2 ** 32) throw new TokenError(`${t}: the length ${JSON.stringify(m[4])} is not 1.. bytes within 32 bits`);
    return step(m[1], { mem: { addr: lo, len, kind: m[5] ?? 'w' } });
  }
  if ((m = /^(trace|break):/.exec(t))) throw new TokenError(`${t}: ${m[1]}:PC[,PC...]${m[1] === 'trace' ? '[:stack=N]' : ''}, ${m[1]}:mem:ADDR:LEN[:r|w|rw] or ${m[1]}:off${m[1] === 'trace' ? ' (PC@N: core N)' : ''}`);
  if ((m = /^dump:([^:]+):([^:]+):(.+)$/.exec(t))) {   // dump:ADDR:LEN:FILE: LEN bytes from ADDR into FILE (under --out)
    const len = intValue(m[2]), lo = addrOf(t, m[1], 'the address');
    if (len === null || len < 1 || len > DUMP_MAX) throw new TokenError(`${t}: the length ${JSON.stringify(m[2])} is not 1..${DUMP_MAX} bytes`);
    if (lo + len > 2 ** 32) throw new TokenError(`${t}: ${JSON.stringify(m[1])}+${len} runs past 32 bits`);
    return step('dump', { addr: lo, len, file: m[3] });
  }
  if ((m = /^dump(?::|$)/.exec(t))) throw new TokenError(`${t}: dump:ADDR:LEN:FILE (LEN 1..${DUMP_MAX} bytes)`);
  if ((m = /^core:([1-3])$/.exec(t))) return step('core', { core: Number(m[1]) });
  if (/^core(?::|$)/.test(t)) throw new TokenError(`${t}: core:1, core:2 or core:3 (CPU 0's registers are in a stop's record)`);
  if (t === 'resume') return step('resume');
  if ((m = /^card:(out|in)(?::([12]))?$/.exec(t))) return step('card', { action: m[1] === 'out' ? 'remove' : 'insert', slot: Number(m[2] ?? 1) });
  if ((m = /^card:in:2:size=(\d+)$/.exec(t))) return step('card', { action: 'insert', slot: 2, size: Number(m[1]) });
  if ((m = /^card:(lock|unlock)(?::([12]))?$/.exec(t))) return step('card', { action: m[1], slot: Number(m[2] ?? 1) });
  if (/^card:/.test(t)) throw new TokenError(`${t}: card:out or card:in, card:lock or card:unlock (the lock switch of the card that is out), :2 for the second slot (card:in:2:size=GIB: a new card's capacity)`);
  if (t === 'card-ls') return step('card-ls');
  // files put on the running camera's card (the Player's cardput): card-put:DOS/PATH=LOCAL as it is, replacing one of
  // that name; card-photo:LOCAL a JPEG made ready for playback (web/photo.mjs), under the next DCF name (the record's put)
  if ((m = /^card-put:([^=]+)=(.+)$/.exec(t))) {
    if (/[*?]/.test(m[1])) throw new TokenError(`${t}: ${JSON.stringify(m[1])} is not one card path (DOS/PATH, no '*' or '?')`);
    return step('card-put', { path: dosPath(t, m[1]), local: m[2] });
  }
  if ((m = /^card-photo:(.+)$/.exec(t))) return step('card-put', { photo: true, local: m[1] });
  if (/^card-(?:put|photo)(?::|$)/.test(t)) throw new TokenError(`${t}: card-put:DOS/PATH=LOCAL (the file as it is) or card-photo:LOCAL (a JPEG for playback, under the next DCF name)`);
  if ((m = /^card-get:([^=]+)=(.+)$/.exec(t))) return step('card-get', { path: dosPath(t, m[1]), local: m[2] });
  if ((m = /^exif:(.+)$/.exec(t))) return step('exif', { path: dosPath(t, m[1]) });
  if (t.startsWith('expect:')) return step('expect', { expect: parseExpect(t) });
  if (PLAY_TOKEN.test(t)) return step('token', { token: t });
  if (RESERVED.includes(t.split(':')[0])) throw new TokenError(`${t}: ${t.split(':')[0]} is a token's name, not a control (${t.split(':')[0]}:...)`);
  if ((m = new RegExp(`^(${ID}):(down|up)$`).exec(t))) return step('edge', { id: m[1], action: m[2] });
  if ((m = new RegExp(`^(${ID}):([+-]\\d+)$`).exec(t))) {
    const n = Number(m[2]);
    if (n === 0 || Math.abs(n) > DIAL_MAX) throw new TokenError(`${t}: a dial step of 1..${DIAL_MAX} detents either way (the player's cap)`);
    return step('dial', { id: m[1], detents: n });
  }
  if (new RegExp(`^${ID}$`).test(t)) return step('press', { id: t });
  throw new TokenError(`${t}: not a token (keys and KEY:down|up, hold:KEY[:MS], DIAL:+N|-N, wait:MS, tilt:roll=R[,pitch=P][,heading=H], touch:X,Y[:MS]|X,Y-X2,Y2[:MS]|down:X,Y|move:X,Y|up:X,Y, scene:on|off|KEY=VALUE[,..], sound:off|tone=HZ[,level=DB], flash:on|off|KEY=VALUE[,..], position:lat=DEG,lon=DEG|search|off, battery:PERCENT, heat:VALUE, pack-temp:VALUE, usb:plug|unplug|eject|put:DOS/PATH=LOCAL|mkdir:|rm:|rmtree:DOS/PATH, hdmi:plug[:SINK]|unplug, wifi:join[:IP]|leave|get:URI|post:URI=FILE|frame:FILE.jpg, play's WAIT:/EV:/SET:/... tokens, switch:ID=V|+N|-N, power:off, restart[:card=FILE], card:out|in[:2], card:in:2:size=GIB, shot:[hdmi:]FILE.png, read:ADDR:LEN, dump:ADDR:LEN:FILE, write:ADDR=HEX, call:FN[:d0=..,mdr=..,entry=..,stop=..], call:@FILE, setting:ID|NAME, photo[:steps], settings-save:[SECTION,..=]FILE, settings-load:FILE, card-ls, card-get:DOS=LOCAL, card-put:DOS=LOCAL, card-photo:LOCAL, exif:DOS, expect:..., trace:PC[@CORE][,PC..][:stack=N]|mem:ADDR:LEN[:r|w|rw]|off, break:..., resume, core:N)`);
}
// A call:@FILE token's request: the file's text (name: the file, for the refusals) as a JSON object of the call op's
// fields (CALL_FILE_KEYS; src/debug/call.mjs checks their values), else TokenError
export function callFileRequest(t, name, text) {
  let q;
  try { q = JSON.parse(text); } catch (e) { throw new TokenError(`${t}: ${name}: not JSON (${e.message})`); }
  if (q === null || typeof q !== 'object' || Array.isArray(q)) throw new TokenError(`${t}: ${name}: a JSON object of the call op's fields (${CALL_FILE_KEYS.join(', ')})`);
  const bad = Object.keys(q).filter((k) => !CALL_FILE_KEYS.includes(k));
  if (bad.length) throw new TokenError(`${t}: ${name}: ${bad.map((k) => JSON.stringify(k)).join(', ')} not among the call op's fields (${CALL_FILE_KEYS.join(', ')})`);
  return q;
}
function parseExpect(t) {
  let m;
  if ((m = /^expect:gui([=~])(.+)$/.exec(t))) return { what: 'gui', op: m[1], text: m[2] };
  if ((m = /^expect:mem:([^=!]+)(!?=)(.*)$/.exec(t))) return { what: 'mem', addr: addrOf(t, m[1], 'the address'), op: m[2], hex: hexOf(t, m[3]) };
  if ((m = new RegExp(`^expect:setting:(${SETTING})(!?=)(-?(?:\\d+|0x[0-9a-fA-F]+))$`).exec(t))) return { what: 'setting', setting: settingOf(m[1]), op: m[2], value: m[3].startsWith('-') ? -Number(m[3].slice(1)) : Number(m[3]) };
  if ((m = new RegExp(`^expect:photo:(${PHOTO_NAME})(!?=)(-?(?:\\d+|0x[0-9a-fA-F]+))$`).exec(t))) return { what: 'photo', name: m[1], op: m[2], value: m[3].startsWith('-') ? -Number(m[3].slice(1)) : Number(m[3]) };
  if ((m = /^expect:card:(.+)$/.exec(t))) return { what: 'card', path: dosPath(t, m[1]) };
  if ((m = /^expect:standin:([A-Z0-9][A-Z0-9-]*)$/.exec(t))) return { what: 'standin', name: m[1] };
  if ((m = /^expect:exif:([^:]+):([A-Za-z0-9]+)([=~])(.*)$/.exec(t))) {
    if (!FIELD_NAMES.has(m[2])) throw new TokenError(`${t}: field ${m[2]} is not one of ${[...FIELD_NAMES].join(', ')}`);
    return { what: 'exif', path: dosPath(t, m[1]), field: m[2], op: m[3], text: m[4] };
  }
  throw new TokenError(`${t}: expect:gui=NAME|~TEXT, expect:mem:ADDR=HEX|!=HEX, expect:setting:ID|NAME=V|!=V, expect:photo:SETTING=V|!=V, expect:card:DOS/PATH, expect:standin:NAME, expect:exif:DOS/PATH:FIELD=TEXT|~TEXT`);
}

// A step's Player inputs (play's POST /api/input documents) for the kinds that are inputs; settle: the lab time after a
// press, a dial or a switch (card:out / card:in: the Player's card input, which waits its own lab time). Each wait of a
// step (wait:MS, a press's, a hold's, the settle) is a {type: 'wait', ms} of the session's, which openSession sends as
// 'WAIT:ms' tokens of at most WAIT_SLICE_MS toward the wait's end, as the idle player runs lab time (src/lab/player.mjs
// SLICE_NS, idle_slice toward its target): the camera application's stand-ins deliver at the end of each Player input
// (src/lab/play.mjs PlaySession end: camapp.tick, the DISPLAY and module replies, S-BOOTDONE, the timed callbacks), so
// one long WAIT held them to its end, and when the application's start-up finished depended on how a script divided its
// waits (X, 2026-11-14: 'wait:2000' and 'wait:1500 wait:500' before S1 gave Caduceus v0.29.1 two different Picture Mode
// pages). Each slice is what is left to the end, at most WAIT_SLICE_MS, measured from where the last one ended: an
// input can end past its lab time (the frame it publishes at the shown device's boundary), and slices of a fixed 50 ms
// added those overruns up (X, 2026-11-14, E143's shooting screen: wait:1500 took 1634.8 ms, wait:3000 3203.1 ms; one
// WAIT:1500 1534.8 ms). A play token 'WAIT:ms' is sent as written.
export const WAIT_SLICE_MS = 50;
export function stepInputs(st, settle = SETTLE_MS) {
  const wait = (ms) => [{ type: 'wait', ms }];
  const key = (id, action) => ({ type: 'key', id, action });
  switch (st.kind) {
    case 'press': return [key(st.id, 'down'), ...wait(PRESS_MS), key(st.id, 'up'), ...wait(settle)];
    case 'hold': return [key(st.id, 'down'), ...wait(st.ms), key(st.id, 'up'), ...wait(settle)];
    case 'edge': return [key(st.id, st.action)];
    case 'display': return [key(st.id, 'down'), ...wait(settle)];      // a display control's press (openSession: lv, eye)
    case 'dial': return [{ type: 'dial', id: st.id.replace(/_dial$/, ''), detents: st.detents }, ...wait(settle)];   // the Player's dial ids: main, sub, grip2_main, ...
    case 'wait': return wait(st.ms);
    case 'token': return [{ type: 'token', token: st.token }];
    case 'switch': return [{ type: 'switch', id: st.id, ...('value' in st ? { value: st.value } : { step: st.by }) }, ...wait(settle)];
    case 'power': return [{ type: 'switch', id: 'power', value: 0 }];
    case 'tilt': return [{ type: 'tilt', roll: st.roll, pitch: st.pitch, ...(st.heading !== undefined && { heading: st.heading }) }];
    case 'card': return [{ type: 'card', action: st.action, ...(st.slot !== 1 ? { slot: st.slot } : {}), ...(st.size !== undefined ? { size: st.size } : {}) }];
    // (the player spaces the samples itself: H-TOUCHGAP, player.mjs touch_gap)
    case 'touch': {
      const at = (action, [x, y]) => ({ type: 'touch', action, x, y });
      if (st.action) return [at(st.action, st.at)];
      const out = [at('down', st.at)], n = st.to ? Math.max(1, Math.ceil(st.ms / WAIT_SLICE_MS)) : 0;
      if (!n) out.push(...wait(st.ms));
      for (let i = 1; i <= n; i++) out.push(...wait(Math.floor(st.ms * i / n) - Math.floor(st.ms * (i - 1) / n)), at('move', [0, 1].map((k) => Math.round(st.at[k] + (st.to[k] - st.at[k]) * i / n))));
      return [...out, at('up', st.to ?? st.at), ...wait(settle)];
    }
    case 'scene': return [{ type: 'scene', change: st.change }];
    case 'card-put': return [{ type: 'cardput', files: st.files, ...(st.photo ? {} : { replace: true }) }];   // (files: openSession's putFile)
    case 'sound': return [{ type: 'sound', source: st.source }];
    case 'flash': return [{ type: 'flash', flash: st.flash }];
    case 'battery': return [{ type: 'battery', percent: st.percent }];
    case 'heat': return [{ type: 'heat', what: st.what, value: st.value }];
    case 'position': return [{ type: 'position', ...(st.state !== undefined ? { state: st.state } : { lat: st.lat, lon: st.lon }) }];
    case 'cable': return [{ type: st.port, action: st.action, ...(st.sink ? { sink: st.sink } : {}) }];       // the player's step waits its own lab time
    case 'usbhost': return st.action === 'put' ? (st.files ?? []).map(({ path: p, data }) => ({ type: 'usb', action: 'put', path: p, data }))
      : [{ type: 'usb', action: st.action, ...(st.path !== undefined ? { path: st.path } : {}) }];
    case 'ble': return [{ type: 'ble', action: st.action }];
    case 'wifi': return [{ type: 'wifi', action: st.action, ...(st.at !== undefined ? { at: st.at } : {}), ...(st.data !== undefined ? { data: st.data } : {}) }];
    case 'read': return [{ type: 'debug', op: 'read', addr: st.addr, size: st.len }];
    case 'setting': return [{ type: 'debug', op: 'setting', setting: st.id ?? st.setting, ...(st.bank !== undefined ? { bank: st.bank, row: st.row } : {}) }];
    case 'settings-save': return [{ type: 'debug', op: 'settext', save: st.save }];
    case 'settings-load':
      if (st.data === undefined) throw new TokenError(`${st.text}: the text is read from the file by openSession`);
      return [{ type: 'debug', op: 'settext', load: st.data }];
    case 'write': return [{ type: 'debug', op: 'write', addr: st.addr, hex: st.hex }];
    case 'call':
      if (st.file !== undefined && !st.request) throw new TokenError(`${st.text}: the request is read from the file by openSession (callFile)`);
      return [st.request ?{ type: 'debug', op: 'call', ...st.request } : { type: 'debug', op: 'call', fn: st.fn, regs: st.regs, ...(st.limit !== null ? { limit: st.limit } : {}), ...(st.space ? { space: st.space } : {}),
      ...(st.entry !== undefined ? { entry: st.entry } : {}), ...(st.stops ? { stops: st.stops } : {}), ...(st.frame ? { frame: st.frame } : {}), ...(st.mdr !== undefined ? { mdr: st.mdr } : {}) }];
    default: return [];
  }
}

// An expect against what the session shows: null when it holds, else what was found. got: {gui, mem(addr, len) ->
// hex, photo() -> readPhoto's report, card(path) -> entry or null, exif(path) -> fields or null, standins: [...]}
export function expectFails(e, got) {
  const text = (op, have, want) => (op === '=' ? have === want : typeof have === 'string' && have.includes(want));
  if (e.what === 'gui') return text(e.op, got.gui, e.text) ? null : `GUI ${JSON.stringify(got.gui)}, want ${e.op === '=' ? '' : 'one containing '}${JSON.stringify(e.text)}`;
  if (e.what === 'mem') {
    const h = got.mem(e.addr, e.hex.length / 2);
    return (h === e.hex) === (e.op === '=') ? null : `0x${e.addr.toString(16).padStart(8, '0')} holds ${h}, want ${e.op === '=' ? '' : 'anything but '}${e.hex}`;
  }
  if (e.what === 'setting') {
    const r = got.setting(e.id ?? e.setting);
    return (r.value === e.value) === (e.op === '=') ? null : `setting ${r.id}${r.name ? ` (${r.name})` : ''} reads ${r.value}${r.value_name ? ` (${r.value_name})` : ''}, want ${e.op === '=' ? '' : 'anything but '}${e.value}`;
  }
  if (e.what === 'photo') {
    const r = got.photo(), v = photoValue(r, e.name);
    if (v === undefined) return `the photo's settings have no ${e.name}${e.name.startsWith('request.') ? `: ${r.why.request}` : ` (they have ${Object.keys(r.settings).join(', ')})`}`;
    return (v === e.value) === (e.op === '=') ? null : `the photo's ${e.name} is ${v}, want ${e.op === '=' ? '' : 'anything but '}${e.value}`;
  }
  if (e.what === 'card') return got.card(e.path) ? null : `no ${e.path} on the card`;
  if (e.what === 'standin') return got.standins.includes(e.name) ? null : `${e.name} is not among the stand-ins in use`;
  if (e.what === 'exif') {
    const f = got.exif(e.path);
    if (f === null) return `no ${e.path} on the card`;
    const have = f[e.field];
    return text(e.op, have === undefined ? undefined : String(have), e.text) ? null : `${e.field} ${have === undefined ? 'absent' : JSON.stringify(String(have))}, want ${e.op === '=' ? '' : 'one containing '}${JSON.stringify(e.text)}`;
  }
  throw new Error(`expect ${e.what}`);
}

// The fields of a JPEG's Exif (refs/exif.mjs readExif's IFD0 and Exif IFD) by name: ASCII as text, a RATIONAL as
// 'num/den', UserComment as its text after the 8-byte character code
export function exifFields(x) {
  const out = {};
  const val = (v) => (Array.isArray(v) && v.length === 2 && v.every(Number.isInteger) ? `${v[0]}/${v[1]}` : v instanceof Uint8Array ? [...v] : v);
  for (const [ifd, names] of Object.entries(EXIF_FIELDS)) {
    const tags = x?.[ifd];
    if (!tags) continue;
    for (const [n, tag] of Object.entries(names)) {
      if (!tags.has(tag)) continue;
      const v = tags.get(tag);
      out[n] = n === 'UserComment' && v instanceof Uint8Array ? String.fromCharCode(...v.subarray(8)).replace(/\0+$/, '') : val(v);
    }
  }
  return out;
}

// ---- the session (the lab imported here, after the model is fixed) ----------------------------------------------
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const BUG = (e) => e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError || e instanceof RangeError;
// a local file the session writes (shot, card-get, --card-get), its directory made; one it cannot write is refused
// with the reason, as bin/card.mjs's get refuses it
const writeLocal = (file, bytes) => {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  } catch (e) { throw new SessionRefused(`${file}: cannot write it (${e.code ?? e.message})`); }
};

export async function openSession(o = {}) {
  if (o.model) process.env.OM_EMU_MODEL = o.model;      // effective only before the lab's first import
  const { MODEL, MODEL_INFO, IMAGE_BASE, fact } = await import('../src/fw/model.mjs');
  if (o.model && o.model !== MODEL) throw new SessionRefused(`model ${o.model}: the lab in this process is ${MODEL}'s (fixed at its first import; another model needs another process)`);
  const E = await import('../checks/lib/env.mjs');
  const { PatchRefused, patchLine } = await import('../src/fw/patch.mjs');
  const { startUnloaded, unloadedLine, startSecReady, ModCode, modCodeRange } = await import('../src/lab/patchaudit.mjs');
  const { probeKinds } = await import('../src/lab/imgwatch.mjs');
  const { keptOfRun } = await import('../src/lab/nvstate.mjs');
  const { secReadyLine, secReadyReport } = await import('../src/lab/secready.mjs');
  const { StrictLog, strictOn, strictCache, strictLine } = await import('../src/lab/strict.mjs');
  const { BOUND_NS: APP_BOUND, blockedText } = await import('../src/lab/appwait.mjs');
  const { cpuFaultMode, cpuFaultsDoc, cpuFaultCounts, resetCpuFaultHits } = await import('../src/core/cpufaults.mjs');
  const { Player, startFactorAsked } = await import('../src/lab/player.mjs');
  const { INSN_NS_DEFAULT } = await import('../src/dev/sched.mjs');
  const { codePc, notationOf, pcLabel } = await import('../src/debug/live.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { BY_ID, controlId, usbRefusal, usbHostRefusal, batteryRefusal, heatRefusal, packTempRefusal, slot2Refusal, USB_ENDS } = await import('../src/lab/play.mjs');
  const { sleepRefusal } = await import('../src/lab/sleep.mjs');
  const { requestRefusal } = await import('../src/lab/wifipeer.mjs');
  const { BLE_CHOICES } = await import('../src/lab/blepeer.mjs');
  const { batteryOf } = await import('../src/lab/battery.mjs');
  const { LENS_MOUNT, camappOf } = await import('../src/lab/camapp.mjs');
  const { applySceneChange, startScene } = await import('../src/lab/scene.mjs');
  const { readScenePhoto } = await import('./scenephoto.mjs');
  const { lensOf, lensKeyOf, builtinLens, BUILTIN_LENSES, BUILTIN_RANGE } = await import('../src/lab/lenses.mjs');
  const { ZOOM_DIRS, zoomDriveRefusal } = await import('../src/lab/zoomdrv.mjs');
  const { HAS_TOUCH } = await import('../src/lab/display.mjs');
  const { BODY_ALIASES } = await import('../src/lab/playui.mjs');
  const { STORAGE, lockRefusal } = await import('../src/lab/storage.mjs');
  const { REC_FILE_E143 } = await import('../src/fw/facts-const.mjs');
  const { nvramUnsupported } = await import('../src/lab/menu.mjs');
  const { LabError, ValueError } = await import('../src/lab/errors.mjs');
  const { memoryCard, SdCard, cardSectors } = await import('../src/lab/sdcard.mjs');
  const { cardPut, withCardFiles, CardFsError } = await import('../src/lab/cardfs.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const { fileCard, holdCard } = await import('./card.mjs');
  const { cameraPhoto } = await import('../web/photo.mjs');
  const { bytesBase64 } = await import('../src/util/bytes.mjs');
  const { readLocal } = await import('./cardfile.mjs');
  const { nvramChoice, fileNvram } = await import('./nvram.mjs');
  const { clearLog } = await import('./logfiles.mjs');
  const { pngRaw } = await import('./server.mjs');
  const { callSpec } = await import('../src/debug/call.mjs');
  const { frameSource, SOURCES } = await import('../src/lab/sources.mjs');
  const { onMachine } = await import('../src/machine.mjs');
  const { maskDoc } = await import('../src/lab/maskreport.mjs');
  const { languages } = await import('../src/lab/resources.mjs');
  const { settingNames } = await import('./setnames.mjs');
  const { debugHost } = await import('./debughost.mjs');
  const { SettingNameError } = await import('../src/fw/setnames.mjs');
  const say = o.say ?? (() => {});
  const settle = o.settle ?? SETTLE_MS;
  const out = o.out ? path.resolve(o.out) : null;
  const local = (p) => path.resolve(out ?? '.', p);

  const hdmiArg = o.hdmi ?? 'off';
  if (!['off', 'on'].includes(hdmiArg)) throw new TokenError(`--hdmi ${hdmiArg}: off or on`);
  const usbArg = o.usb ?? 'cable';
  if (!USB_ENDS.includes(usbArg)) throw new TokenError(`--usb ${usbArg}: one of ${USB_ENDS.join(', ')}`);
  if (usbArg === 'storage' && !STORAGE) throw new TokenError(`--usb storage: ${MODEL} has no card with a file system in the lab (S-CARD)`);
  if (hdmiArg === 'on' && !MODEL_INFO.hdmi) throw new TokenError(`--hdmi on: ${MODEL} has no HDMI port in the lab (src/fw/models.mjs hdmi)`);

  // --battery: the lab's env (src/lab/battery.mjs), which wins over OM_BATTERY; undefined: not given
  let batteryArg;
  if ((o.battery ?? null) !== null) {
    try { batteryOf(o.battery); batteryArg = String(o.battery); } catch (e) { throw e instanceof ValueError ? new TokenError(`--${e.message}`) : e; }
  }
  // --lens: the lab's env (play.mjs lens_model_option), which wins over OM_EMU_LENS_MODEL; undefined: not given
  let lensArg;
  if (o.lens !== undefined && o.lens !== null) {
    try { lensArg = lensKeyOf(String(o.lens)); } catch (e) { throw e instanceof RangeError ? new TokenError(`--lens ${e.message}`) : e; }
    if (lensArg && !LENS_MOUNT) throw new TokenError(`--lens ${o.lens}: ${MODEL} has a built-in lens: no lens to change`);
  }

  // the tokens given up front, checked before the boot: the grammar, then the controls this model has
  const checkStep = (st) => {
    const rawId = st.kind === 'power' ? 'power' : st.id;
    const id = rawId === undefined ? undefined : controlId(rawId);
    if (id !== rawId && BY_ID.has(id)) st = { ...st, id };
    if (id !== undefined && !BY_ID.has(id)) {
      const aliases = Object.keys(BODY_ALIASES[MODEL] ?? {});
      throw new TokenError(`${st.text}: ${MODEL} has no control ${JSON.stringify(rawId)} (${[...BY_ID.keys()].filter((k) => !k.startsWith('fw_')).concat(aliases).join(', ')}, fw_<code>)`);
    }
    if (st.kind === 'dial' && BY_ID.get(id).kind !== 'dial') throw new TokenError(`${st.text}: ${id} is not a dial (${[...BY_ID.values()].filter((c) => c.kind === 'dial').map((c) => c.id).join(', ')})`);
    // a display control (lv, eye): the Player switches the display at its key's down and takes no up (player.mjs), so
    // the token is the down and the settle (a toggle); an edge or a hold of it is refused
    if (id !== undefined && BY_ID.get(id).kind === 'display' && ['press', 'hold', 'edge'].includes(st.kind)) {
      if (st.kind !== 'press') throw new TokenError(`${st.text}: ${id} switches the display at its press (the token ${id}${id === 'eye' ? ', or switch:eye=1|0' : ''}); it has no down, up or hold of its own`);
      return { ...st, kind: 'display' };
    }
    if (['card-ls', 'card-get', 'card-put', 'exif'].includes(st.kind) || st.expect?.what === 'card' || st.expect?.what === 'exif') {
      if (!STORAGE) throw new TokenError(`${st.text}: ${MODEL} has no card with a file system in the lab (S-CARD)`);
    }
    if (['card', 'card-put'].includes(st.kind) && !STORAGE?.hls) throw new TokenError(`${st.text}: ${MODEL} has no card with its HLS media side in the lab (src/fw/models.mjs card_fs.hls)`);
    if (st.kind === 'card' && st.slot === 2 && slot2Refusal() !== null) throw new TokenError(`${st.text}: ${slot2Refusal()}`);
    if (st.kind === 'card' && (st.action === 'lock' || st.action === 'unlock') && lockRefusal(st.slot - 1) !== null) throw new TokenError(`${st.text}: ${lockRefusal(st.slot - 1)}`);
    if (st.size !== undefined && st.kind === 'card') {
      try { new SdCard({ sectors: cardSectors(st.size) }); } catch (e) { if (e instanceof RangeError) throw new TokenError(`${st.text}: ${e.message}`); throw e; }
    }
    if (st.kind === 'touch') {
      if (MODEL_INFO.touch === false || !HAS_TOUCH) throw new TokenError(`${st.text}: ${MODEL} has no touch panel in the lab`);
      const [w, h] = MODEL_INFO.panels.tft;
      for (const [x, y] of [st.at, ...(st.to ? [st.to] : [])]) if (x >= w || y >= h) throw new TokenError(`${st.text}: ${x},${y} is off ${MODEL}'s panel (0..${w - 1}, 0..${h - 1})`);
    }
    if (st.kind === 'usbhost' && usbArg !== 'storage') throw new TokenError(`${st.text}: no computer is behind the cable without --usb storage`);
    if (st.kind === 'ble' && (o.ble ?? 'none') === 'none') throw new TokenError(`${st.text}: nobody is at the other end of the camera's Bluetooth without --wifi native --ble shutter or phone`);
    if (st.kind === 'wifi') {
      if (o.wifi !== 'native') throw new TokenError(`${st.text}: no access point comes up without --wifi native`);
      if (st.action === 'get') { const why = requestRefusal('GET', st.at, null); if (why) throw new TokenError(`${st.text}: ${why}`); }
    }
    if (st.kind === 'cable' && st.port === 'usb' && usbArg !== 'storage' && usbRefusal() !== null) throw new TokenError(`${st.text}: ${usbRefusal()}`);
    if (((st.kind === 'cable' && st.port === 'hdmi') || (st.kind === 'shot' && st.hdmi)) && hdmiArg !== 'on') {
      throw new TokenError(`${st.text}: ${MODEL_INFO.hdmi ? 'the session has no HDMI port without --hdmi on' : `${MODEL} has no HDMI port in the lab (src/fw/models.mjs hdmi)`}`);
    }
    // a setting by name (setting:, expect:setting:, play's GET: and SET:): resolved in this body's table now, an unknown
    // name refused before the boot; the step carries the id and the name
    const named = (text, v) => {
      if (typeof v === 'number') { const n = namesOr(); return { id: v, name: n ? n.name(v) : null }; }
      try { return settingNames(MODEL).resolve(v); } catch (e) {
        if (e instanceof SettingNameError) throw new TokenError(`${text}: ${e.message}`);
        throw e;
      }
    };
    if (st.kind === 'setting') return { ...st, ...named(st.text, st.setting) };
    if (['settings-save', 'settings-load'].includes(st.kind) && !MODEL_INFO.res_nand) throw new TokenError(`${st.text}: the settings text needs the setting names in the camera's NAND, which the lab does not have for ${MODEL} (src/fw/models.mjs res_nand)`);
    if (st.expect?.what === 'setting') return { ...st, expect: { ...st.expect, ...named(st.text, st.expect.setting) } };
    const gs = st.kind === 'token' ? /^(GET|SET):([^=]+)(=.*)?$/.exec(st.token) : null;
    if (gs) {
      const s = named(st.text, /^[A-Z]/.test(gs[2]) ? gs[2] : intValue(gs[2]) ?? gs[2]);
      return { ...st, token: `${gs[1]}:${s.id ?? gs[2]}${gs[3] ?? ''}`, setting: s };
    }
    if (st.kind === 'scene' && st.change.photo !== undefined) {  // scene:photo=FILE.jpg: the file read and decoded now
      try { return { ...st, change: { ...st.change, photo: readScenePhoto(local(String(st.change.photo))) } }; } catch (e) {
        if (e instanceof RangeError) throw new TokenError(`${st.text}: ${e.message}`);
        throw e;
      }
    }
    if (st.kind === 'call' && st.file !== undefined) {           // call:@FILE: the request read and checked now
      const file = local(st.file);
      let text;
      try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new TokenError(`${st.text}: ${file}: cannot read it (${e.code ?? e.message})`); }
      const request = callFileRequest(st.text, file, text);
      try { callSpec(request); } catch (e) { if (e?.name !== 'BadRequest') throw e; throw new TokenError(`${st.text}: ${file}: ${e.message}`); }
      return { ...st, request };
    }
    return st;
  };
  // the names where an id is printed (null where the body's firmware offers none: an id needs no name)
  const namesOr = () => { try { return settingNames(MODEL); } catch (e) { if (e instanceof SettingNameError) return null; throw e; } };
  const parse = (t) => checkStep(parseToken(t));
  const planned = (o.tokens ?? []).map(parse);
  // the scene: tokens given up front, each applied to a scene of the session's kind as its Player will (scene_input),
  // from the default again after a restart or a power-off: a key, a value or a layer the scene does not have is a usage
  // error before the boot. A body with a built-in lens has it on the scene from the start (play.mjs new_scene): here
  // with its ends for steps, which refuse what its own do, as the firmware is not read yet
  const newScene = () => {
    if (!LENS_MOUNT && BUILTIN_LENSES[MODEL]) return startScene(builtinLens(MODEL, BUILTIN_RANGE));
    const lens = LENS_MOUNT ? (lensArg ?? process.env.OM_EMU_LENS_MODEL) || null : null;
    if (lens === null) return startScene(null);
    try { return startScene(lensOf(lens)); } catch { return startScene(null); }     // (a lens it does not know: the session says so)
  };
  let sc = null;
  for (const st of planned) {
    if (st.kind === 'restart' || st.kind === 'power') sc = null;
    if (st.kind !== 'scene') continue;
    const { liveview: _, zoom_drive = 0, ...change } = st.change;
    if (!ZOOM_DIRS.includes(zoom_drive)) throw new TokenError(`${st.text}: scene: zoom_drive ${JSON.stringify(zoom_drive)}: 1 (tele), -1 (wide) or 0 (stop)`);
    sc ??= newScene();
    const no = zoom_drive ? zoomDriveRefusal(sc.lens.mount) : null;
    if (no !== null) throw new TokenError(`${st.text}: ${no}`);
    try { sc = applySceneChange(sc, change); } catch (e) { if (e instanceof RangeError) throw new TokenError(`${st.text}: ${e.message}`); throw e; }
  }
  const pairs = (list, what) => (list ?? []).map((item) => {
    const at = item.indexOf('=');
    if (at <= 0 || at === item.length - 1) throw new TokenError(`${what} ${item}: DOS/PATH=LOCAL`);
    return { path: item.slice(0, at), local: item.slice(at + 1) };
  });
  const puts = pairs(o.cardPut, '--card-put'), gets = pairs(o.cardGet, '--card-get');
  const modCode = (o.modCode ?? []).map((t) => {
    const r = modCodeRange(t);
    if (!r) throw new TokenError(`--mod-code ${t}: 0xLO-0xHI`);
    return r;
  });
  if (modCode.length) try { new ModCode(modCode); } catch (e) { if (e instanceof ValueError) throw new TokenError(`--mod-code: ${e.message}`); throw e; }
  // play's --a15 and --device: the A15 guard's mode (auto: under play's bracket guard) and the device shown at the start
  // (the eye sensor's or LV's switch tokens change it later; shot: takes the shown device's frame)
  const a15Arg = o.a15 ?? 'auto', rotateArg = o.rotate ?? 'auto', deviceArg = o.device ?? 'tft', langArg = validateLang(o.lang), osdPolicy = o.osdErrors ?? 'fail', framePolicy = o.frameErrors ?? 'report', resetPolicy = o.onReset ?? 'fail';
  let cpuFaultsArg;
  try { cpuFaultsArg = cpuFaultMode(o.cpuFaults); } catch (e) { throw new TokenError(`--${e.message}`); }
  resetCpuFaultHits();                          // the run's hits, over every session (cpu_faults in the summary)
  // lenient: a step's record carries cpu_faults, {id: count} of the assumptions it hit, when it hit one
  let faultCounts = {};
  const stepFaults = (rec) => {
    if (cpuFaultsArg === 'strict') return;
    const now = cpuFaultCounts(), d = {};
    for (const [id, n] of Object.entries(now)) if (n !== (faultCounts[id] ?? 0)) d[id] = n - (faultCounts[id] ?? 0);
    faultCounts = now;
    if (Object.keys(d).length) rec.cpu_faults = d;
  };
  // a step's record carries play_unanswered, {id or name: count} of the playback requests it met that S-PLAYSEQ and
  // S-PLAYCOMP have no answer for (src/lab/camapp.mjs play_unanswered); the summary their sum over the run
  let playApp = null, playCounts = {};
  const playTotals = {};
  const stepPlay = (rec) => {
    const app = pl?.session?.camapp ?? playApp;
    if (app !== playApp) { playApp = app; playCounts = {}; }
    if (!app) return;
    const d = {};
    for (const [id, n] of Object.entries(app.play_unanswered)) if (n !== (playCounts[id] ?? 0)) d[id] = n - (playCounts[id] ?? 0);
    playCounts = { ...app.play_unanswered };
    for (const [id, n] of Object.entries(d)) playTotals[id] = (playTotals[id] ?? 0) + n;
    if (Object.keys(d).length) rec.play_unanswered = d;
  };
  const nandArg = o.nand ?? 'extract';
  if (!['extract', 'bin'].includes(nandArg)) throw new TokenError(`--nand ${nandArg}: extract or bin`);
  const irqArg = o.irq ?? 'any';
  if (irqArg !== 'any') throw new TokenError(`--irq ${irqArg}: any (the TB-layout look model, tb, was removed on 2026-12-14)`);
  const wifiArg = o.wifi ?? 'stand-in';
  if (!LOADER_CHOICES.includes(wifiArg)) throw new TokenError(`--wifi ${wifiArg}: one of ${LOADER_CHOICES.join(', ')}`);
  const bleArg = o.ble ?? 'none';
  if (!BLE_CHOICES.includes(bleArg)) throw new TokenError(`--ble ${bleArg}: one of ${BLE_CHOICES.join(', ')}`);
  if (bleArg !== 'none' && wifiArg !== 'native') throw new TokenError(`--ble ${bleArg}: needs --wifi native`);
  const loaderArg = o.loader ?? 'stand-in';
  if (!LOADER_CHOICES.includes(loaderArg)) throw new TokenError(`--loader ${loaderArg}: one of ${LOADER_CHOICES.join(', ')}`);
  const jpegArg = o.jpeg ?? 'blocks';
  if (!['blocks', 'full'].includes(jpegArg)) throw new TokenError(`--jpeg ${jpegArg}: blocks or full`);
  const lvFramesArg = o.lvFrames ?? 'auto';
  if (!['auto', 'off', 'on'].includes(lvFramesArg)) throw new TokenError(`--lv-frames ${lvFramesArg}: auto, off or on`);
  const dmlArg = o.dml ?? 'scene';
  if (!['scene', 'net', 'auto'].includes(dmlArg)) throw new TokenError(`--dml ${dmlArg}: scene, net or auto`);
  const speakerDrcArg = o.speakerDrc ?? 'off';
  if (!['off', 'on'].includes(speakerDrcArg)) throw new TokenError(`--speaker-drc ${speakerDrcArg}: off or on`);
  const afArg = o.af ?? 'stand-in';
  if (!LOADER_CHOICES.includes(afArg)) throw new TokenError(`--af ${afArg}: one of ${LOADER_CHOICES.join(', ')}`);
  const cpu2Arg = validateCpu2(o.cpu2), camappArg = validateCamapp(o.camapp), playNativeArg = validatePlayNative(o.playNative);
  if (usbArg === 'host' || usbArg === 'charger') { const why = usbHostRefusal(camappOf(camappArg) === 3); if (why !== null) throw new TokenError(`--usb ${usbArg}: ${why}`); }
  const batteryText = batteryArg ?? process.env.OM_BATTERY ?? null;
  if (batteryText !== null) { const why = batteryRefusal(batteryText, camappOf(camappArg) === 3, process.env.OM_POWER_LATER !== 'off'); if (why !== null) throw new TokenError(`--battery ${batteryText}: ${why}`); }
  const sleepArg = o.sleep ?? 'off';
  if (!['off', 'on'].includes(sleepArg)) throw new TokenError(`--sleep ${sleepArg}: off or on`);
  const heatArgs = {};
  for (const [opt, key, v] of [['--heat', 'heat', o.heat ?? null], ['--pack-temp', 'pack_temp', o.packTemp ?? null]]) {
    if (v === null) continue;
    const why = heatRefusal(camappOf(camappArg) === 3, process.env.OM_POWER_LATER !== 'off');
    if (why !== null) throw new TokenError(`${opt} ${v}: ${why}`);
    try { temperatureOf(v); } catch (e) { throw new TokenError(`${opt} ${e.message}`); }
    const unread = key === 'pack_temp' ? packTempRefusal({ heat: o.heat, battery: batteryText, usb: usbArg }) : null;
    if (unread !== null) throw new TokenError(`${opt} ${v}: ${unread}`);
    heatArgs[key] = String(v);
  }
  const noSleep = sleepArg === 'on' ? sleepRefusal(camappOf(camappArg) === 3) : null;
  if (noSleep !== null) throw new TokenError(`--${noSleep}`);

  const timeArg = o.time ?? 'machine', insnNs = o.insnNs ?? null;
  if (!['lab', 'machine'].includes(timeArg)) throw new TokenError(`--time ${timeArg}: lab or machine`);
  if (insnNs !== null && (timeArg !== 'machine' || !Number.isInteger(insnNs) || insnNs < 1)) throw new TokenError(`--insn-ns ${insnNs}: a positive integer of ns, with --time machine`);
  const timeOpt = timeArg === 'machine' ? { nsPerInsn: insnNs ?? INSN_NS_DEFAULT } : null;
  if (!['fail', 'report'].includes(osdPolicy)) throw new TokenError(`--osd-errors ${osdPolicy}: fail or report`);
  if (!['fail', 'report'].includes(framePolicy)) throw new TokenError(`--frame-errors ${framePolicy}: fail or report`);
  if (!['fail', 'restart'].includes(resetPolicy)) throw new TokenError(`--on-reset ${resetPolicy}: fail or restart`);
  if (!['auto', 'off', 'on'].includes(a15Arg)) throw new TokenError(`--a15 ${a15Arg}: auto, off or on`);
  if (!['auto', 'off', 'on'].includes(rotateArg)) throw new TokenError(`--rotate ${rotateArg}: auto, off or on`);
  if (!['tft', 'evf'].includes(deviceArg)) throw new TokenError(`--device ${deviceArg}: tft or evf`);
  if (deviceArg === 'evf' && BY_ID.get('eye').status === 'not-wired') throw new TokenError(`--device evf: ${BY_ID.get('eye').reason} to start on`);
  if (o.main && o.patch?.length) throw new TokenError('--main and --patch exclude each other (--main is the whole change to the main code block)');
  if ((gets.length || puts.length || o.cardDir?.length) && !STORAGE) throw new TokenError(`--card-put / --card-dir / --card-get: ${MODEL} has no card with a file system in the lab (S-CARD)`);

  // the overlay (as play's: checked against the stock blocks, refused with its reason)
  let fw = null, startAudit = null;
  if (o.patch?.length || o.main) {
    try { fw = E.patchedFirmware(E.overlayPatches({ patch: o.patch ?? [], main: o.main ?? null })); } catch (e) {
      if (e instanceof PatchRefused) throw new SessionRefused(`${o.main ? '--main' : '--patch'} refused: ${e.message}`);
      throw e;
    }
    say(`patched firmware: ${patchLine(fw.summary)}`);
    const u = startUnloaded(fw, o.loaded ?? 'auto');
    if (u !== undefined) say(`patch audit: ${unloadedLine(u)}`);
    // the summary's audit until a session's bring-up gives the whole one: hooks and ports not audited (null)
    startAudit = { hooks: null, ported: null, unloaded: u ?? null, tasks: [] };
  }
  const rom = fw?.rom ?? E.loadImage(), resBlock = fw?.resBlock ?? E.loadBlock();
  validateLang(langArg, languages(rom, resBlock).map((e) => e.lang));
  // --image-requests: refused before the boot on a body whose requests the probe cannot see
  if (o.imageRequests) {
    try { probeKinds(rom); } catch (e) {
      if (e instanceof ValueError) throw new SessionRefused(e.message);
      throw e;
    }
  }
  // --sec-ready: the static pass now, against the stock image; the watch in each session's lab (src/lab/secready.mjs)
  let secReady = null;
  if (o.secReady) {
    try { secReady = startSecReady(fw, E.loadImage()); } catch (e) {
      if (e instanceof ValueError) throw new SessionRefused(e.message);
      throw e;
    }
    say(`patch audit: ${secReadyLine(secReadyReport(secReady.static, null))}`);
  }
  // the kept state: off (a blank camera at each start) unless a file is named
  if (o.nvram === 'on') throw new SessionRefused('--nvram on: name the file (--nvram FILE), or off');
  // (nvramDefault: the player's own choice of file, the patched build's own with --patch or --main, keyed as
  // host/playcli.mjs keys it)
  const nv = nvramChoice({ arg: o.nvramDefault ? 'on' : o.nvram ?? 'off', env: null, model: MODEL, unsupported: nvramUnsupported(), scpuNative: process.env.OM_EMU_SCPU === 'native' && !!MODEL_INFO.scpu_lle,
    build: fw ? fw.summary.blocks.find((b) => b.block === 'main' || b.block === 'image')?.sha256 ?? MODEL_INFO.rom_sha256 : null });
  if (nv.refuse) throw new SessionRefused(nv.refuse);
  if (nv.file) {
    try { fileNvram(nv.file).load(); } catch (e) { throw new SessionRefused(`${/^S-NVRAM /.test(e.message) ? e.message : `S-NVRAM ${nv.file}: ${e.message}`} (--nvram off for a blank camera)`); }
  }
  say(nv.line.replace(/^play: /, ''));
  // the card: a file (written back in place), else one in memory for the whole run; --card-put on a copy first
  // (a session that ends in the middle of a write leaves the file as it was, and a file something else changed
  // meanwhile is not replaced: said, and in the summary's card_notes)
  const cardNotes = [], cardNote = (text) => { cardNotes.push(text); say(text); };
  const cardOf = (file, files = []) => {
    if (!file) return memoryCard();
    const fc = fileCard(path.resolve(file), { note: cardNote });
    if (!files.length) return fc;
    try { cardPut(fileCard(path.resolve(file)).open(), files); } catch (e) {
      if (BUG(e)) throw e;
      throw new SessionRefused(`--card-put refused: ${file}: ${e.message}`);
    }
    return withCardFiles(fc, files);
  };
  if (puts.length && !o.card) throw new SessionRefused('--card-put needs --card FILE (a card the firmware formatted: node emu/bin/card.mjs new FILE)');
  const putFiles = puts.map(({ path: p, local: l }) => {
    try { return { path: p, bytes: readLocal(l) }; } catch (e) { throw new SessionRefused(`--card-put ${p}=${l}: cannot read it (${e.code ?? e.message})`); }
  });
  if (o.cardDir?.length && !o.card) throw new SessionRefused('--card-dir needs --card FILE (a card the firmware formatted: node emu/bin/card.mjs new FILE)');
  for (const dir of o.cardDir ?? []) {
    let files;
    try { files = dirFiles(dir); } catch (e) { if (e instanceof SessionRefused) throw e; throw new SessionRefused(`--card-dir ${dir}: cannot read it (${e.code ?? e.message})`); }
    if (!files.length) throw new SessionRefused(`--card-dir ${dir}: no file in it`);
    for (const f of files) {
      const twice = putFiles.find((x) => x.path.toUpperCase() === f.path.toUpperCase());
      if (twice) throw new SessionRefused(`--card-dir ${dir}: ${f.path} is put on the card twice`);
      putFiles.push(f);
    }
  }
  let cardFile = o.card ? path.resolve(o.card) : null, card = cardOf(o.card, putFiles);
  // --no-card: the first slot empty at the start (src/lab/storage.mjs, the holder's out); the card is put in by card:in
  if (o.noCard) {
    if (!STORAGE?.hls) throw new SessionRefused(`--no-card: ${MODEL} has no card with its HLS media side in the lab (src/fw/models.mjs card_fs.hls)`);
    card.out = true;
  }
  // --card-locked: the card's lock switch set at the start (the holder's locked; docs/hle-gaps/4.8.md 4.8.50). A blank
  // card in the slot is refused: the firmware formats no locked card
  if (o.cardLocked) {
    if (lockRefusal() !== null) throw new SessionRefused(`--card-locked: ${lockRefusal()}`);
    if (!o.noCard && card.open().data.size === 0) throw new SessionRefused('--card-locked needs --card FILE with a card the firmware formatted (node emu/bin/card.mjs new FILE): it cannot format a locked one');
    card.locked = true;
  }
  if (STORAGE) say(`${cardFile ? `card ${cardFile} (written back in place)${putFiles.length ? `; --card-put ${putFiles.map((f) => `${f.path} (${f.bytes.length} bytes)`).join(', ')}` : ''}` : 'card: a blank card in memory (the firmware formats it)'}${o.noCard ? '; the slot empty at the start (--no-card; card:in puts it in)' : ''}${o.cardLocked ? '; its lock switch set (--card-locked)' : ''}`);
  if (out) { try { fs.mkdirSync(out, { recursive: true }); } catch (e) { throw new SessionRefused(`--out ${out}: cannot make it (${e.code ?? e.message})`); } }

  // the strict mode (src/lab/strict.mjs): o.strict 'on' / 'cache' / 'off', else OM_STRICT; one log for the whole run
  let strictLog;
  try { strictLog = o.strict instanceof StrictLog ? o.strict : strictOn(o.strict, process.env) ? new StrictLog({ model: MODEL, cache: strictCache(o.strict, process.env) }) : null; } catch (e) { throw new TokenError(`--${e.message}`); }
  if (strictLog) say(`strict: on (misaligned accesses, stores into the code image, reads of boot-copied or unloaded image words, long interrupt holds, code stored over a cache line's end, unaligned range invalidates, kind-table swaps${strictLog.cacheOpts ? '; the data-cache model: stale cached reads, lost write-backs, stale uncached reads, devices reading what only the cache holds' : ''}; src/lab/strict.mjs)`);
  // the Player's options and env, as play's lab worker makes them (host/labworker.mjs), idle off
  const a = { ...PLAYER_PARSER, no_browser: true, idle: 'off', debug_api: true, out: out ?? '<out>', no_wait_on_error: true, hdmi: hdmiArg, usb: usbArg, audio: 'auto', rotate: rotateArg, sleep: sleepArg, ...heatArgs,
    take: 'auto', cpu2: cpu2Arg, camapp: camappArg, play_native: playNativeArg, creative_dial: o.creativeDial ?? null, held: (o.held ?? []).map(controlId), a15: a15Arg, device: deviceArg, lang: langArg,
    ...(wifiArg !== 'stand-in' ? { wifi: wifiArg } : {}), ...(bleArg !== 'none' ? { ble: bleArg } : {}), ...(loaderArg !== 'stand-in' ? { loader: loaderArg } : {}), ...(jpegArg !== 'blocks' ? { jpeg: jpegArg } : {}), lv_frames: lvFramesArg, ...(dmlArg !== 'scene' ? { dml: dmlArg } : {}), ...(speakerDrcArg !== 'off' ? { speaker_drc: speakerDrcArg } : {}), ...(afArg !== 'stand-in' ? { af: afArg } : {}), ...(irqArg !== 'any' ? { irq: irqArg } : {}), time: timeArg, ...(insnNs !== null ? { insn_ns: insnNs } : {}) };
  let frame = null, sessionNo = 0, cpu2Said = false;
  if (lensArg) say(`lens: the ${lensOf(lensArg).name} (--lens ${lensArg})`);
  if (!timeOpt) say('time: lab (the lab clock moves only by the lab\'s doorbells; machine-owned time, src/dev/sched.mjs, is the default)');
  else if (insnNs !== null) say(`time: machine at ${timeOpt.nsPerInsn} ns per instruction of every core (--insn-ns; A-INSNTIME, A-CORETIME; src/dev/sched.mjs)`);
  const imageLog = o.imageRequests ? [] : null;
  const baseEnv = { rom, resBlock, nand: nandArg === 'bin' ? await E.loadNandBin() : E.loadNand(), romTail: E.loadRomTail(), createHash: E.createHash, ...E.scpuEnv(),
    ...(fw ? { patch: fw.summary, patchRanges: fw.changed, stockRom: E.loadImage() } : {}), loaded: o.loaded ?? 'auto', ...(modCode.length ? { modCode } : {}), cpuFaults: cpuFaultsArg, ...(imageLog ? { image_requests: imageLog } : {}), ...(lensArg !== undefined ? { lens_model: lensArg } : {}), ...(batteryArg !== undefined ? { battery: batteryArg } : {}), ...(secReady ? { secReady } : {}), ...(strictLog ? { strict: strictLog } : { strict: 'off' }),
    deflate: (b, level) => new Uint8Array(zlib.deflateSync(b, { level })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)),
    wallClock: () => Number(process.hrtime.bigint()) / 1e9, debugHost: { ...debugHost, holdStop: (r) => holdStop(r) },
    onFrame: (w, h, raw, meta) => { frame = { w, h, raw, sha16: meta.sha16, device: meta.device }; }, onAudio: () => {} };
  // the settings' file is this run's alone from here to close(), as a player's (host/playcli.mjs keptStart)
  let hold = null;
  if (nv.file) {
    try { hold = holdCard(nv.file); } catch (e) { throw new SessionRefused(`S-NVRAM ${nv.file}: ${e.message} (--nvram off for a blank camera)`); }
    if (hold.pid) throw new SessionRefused(`S-NVRAM ${nv.file} is in use by another player (process ${hold.pid}, ${hold.lock}); name another file, or --nvram off for a blank camera`);
  }
  // one for the run: a save the file did not take goes on into the next session, and is tried again (host/nvram.mjs)
  const nvram = nv.file ? fileNvram(nv.file, { note: say }) : null;
  // the card's file is this run's alone from its first session to close(), as a player's (host/playcli.mjs keptStart):
  // each would save its own pictures over the other's. In a directory that cannot be written there is no lock to make,
  // and nothing to save over
  let cardHold = null;
  const lockCard = (file) => {                    // the lock, or null in such a directory; cardHold stays as it is
    let h = null;
    try { h = holdCard(file); } catch (e) { if (!['EACCES', 'EPERM', 'EROFS'].includes(e.code)) throw new SessionRefused(`--card ${file}: ${e.message}`); }
    if (h?.pid) throw new SessionRefused(`--card ${file} is in use by another player or session (process ${h.pid}, ${h.lock}): copy the file and name the copy`);
    return h;
  };
  const envFor = (k) => ({ ...baseEnv, card, ...(nvram ? { nvram, note: say } : {}),
    ...(out ? { logSink: (name, text) => { const f = path.join(out, `session-${k}${name.slice('session'.length)}`); if (name.endsWith('.jsonl')) fs.appendFileSync(f, text); else fs.writeFileSync(f, text); } } : {}) });

  const records = [], pokes = [], harness = [], calls = [], resets = [], errors = [], standins = new Set();
  let update = null;                               // the last firmware update's record (src/lab/fwupdate.mjs doc), kept past its session
  const keptBefore = [];         // what the closed Players' sessions had to say of the kept state (src/lab/nvstate.mjs)
  let keptOf = null;             // the Player whose own are not in it yet
  let pl = null, failed = null, tasks = new Set(), modTasks = new Set(), audit = null, closed = false, lastFrameError = null;
  // traces and stops: the armed sets (run-time pcs, ranges {addr, len, kind}), the arming steps, the hits' totals; the
  // record whose inputs run now (a stop ends it, resume's takes over), the stop held now and the one the run ended at,
  // where a held stop's tokens come from (run()'s list; else options.atStop), the records completed
  const traced = { pcs: [], mem: [], stack: new Map() }, stops = { pcs: [], mem: [] }, armedLog = [], hitTotals = new Map(), completed = new WeakSet();
  let hitsDropped = 0, stopCount = 0, running = null, held = null, ended = null, source = null, stopError = null;
  // the camera cannot run on: a lab error, or a host error inside a call: (the phase stays, the machine refuses to run)
  const stopped = () => pl?.phase === 'error' || (pl?.session?.lab?.sim?.m?.failed?.() ?? null) !== null;
  const fail = (rec, message) => { rec.ok = false; rec.error = message; failed ??= { step: rec.step, token: rec.token, message }; errors.push(`step ${rec.step} (${rec.token}): ${message}`); };
  const labMessage = () => pl?.error?.message ?? 'the session stopped';
  // the OSD engine's refusals since the last record ({NAME: count}, src/dev/engine.mjs failures), or null; the firmware
  // goes on after one and the picture is not drawn, so a record says so. A restart's machine has its own engine
  let osdEngine = null, osdSeen = {};
  const osdErrors = () => {
    const eng = pl?.session?.lab?.sim?.m?.devices?.engine ?? null;
    if (eng !== osdEngine) { osdEngine = eng; osdSeen = {}; }
    if (!eng) return null;
    const d = {};
    for (const [k, v] of Object.entries(eng.failures)) if (v > (osdSeen[k] ?? 0)) d[k] = v - (osdSeen[k] ?? 0);
    osdSeen = { ...eng.failures };
    return Object.keys(d).length ? d : null;
  };
  // --osd-errors fail (the default): a step whose OSD engine refused a picture fails, as a picture the lab could not
  // draw is not verified; report: the record only lists them. Stock firmware met none in 8,859 steps over the 19 bodies
  // (275 to 570 each: INFO, the Super Control Panel, the menu's tabs and pages, playback with INFO's views, its menu
  // and the erase, the dials and a random walk of the keys, on the TFT and, but on E133 and E145, the EVF; X,
  // 2026-12-23). Playback's magnified and index views were not drawn there
  const osdFail = (rec, osd) => {
    rec.osd_errors = osd;
    const n = Object.values(osd).reduce((x, y) => x + y, 0);
    if (osdPolicy === 'fail' && rec.ok) fail(rec, `the OSD engine refused ${n} picture(s) (${Object.entries(osd).map(([k, v]) => `${k} ${v}`).join(', ')}), not drawn; --osd-errors report only reports them`);
  };
  // the display's composites refused since the last record (src/lab/player.mjs publish_frame: the frame stays the last
  // one drawn, the other display's even after a switch). The record: frames_refused, how many, and frame_error, the
  // error that stands after the step, once when it changes, or the first one of a step whose last composite was drawn.
  // --frame-errors report (the default): the records, the summary and the last line say so; fail: the step fails, as with
  // the OSD engine's refusals. Not the default, since stock screens have refused ones: SCN's and ART's selection in the
  // viewfinder of E125, E130 and E140 (RSZ_UNMODELLED, X)
  const frameRefused = { policy: framePolicy, refused: 0, first: null, stale_shots: [] };
  const frameFail = (rec) => {
    const { count = 0, first = null } = pl?.take_frames_refused() ?? {}, now = pl?.frame_error ?? null;
    if (now !== null ? now !== lastFrameError : count) rec.frame_error = now ?? first;
    lastFrameError = now;
    if (!count) return;
    rec.frames_refused = count;
    frameRefused.refused += count;
    frameRefused.first ??= { step: rec.step, token: rec.token, error: first };
    if (framePolicy === 'fail' && rec.ok) fail(rec, `${count} composite(s) of the display refused${now !== null ? ', the frame is an older one' : ''}: ${first}; --frame-errors report only reports them`);
  };
  // --mask-report: the longest stretches with interrupts masked since the last record (src/core/maskwin.mjs), the boot's
  // in open's. A report, never a failure
  let maskSim = null, maskImage = null, maskLongest = null;
  const offMask = o.maskReport ? onMachine((m) => { m.setMaskWatch(true); maskSim = m; }) : null;
  const maskStep = (rec) => {
    const t = maskSim?.takeMasked(), img = pl?.session?.lab?.image ?? maskImage;
    if (!t || !img) return;
    maskImage = img;
    rec.masked = maskDoc(img, t);
    for (const r of [rec.masked.longest[0], rec.masked.open]) if (r && (maskLongest === null || r.insns > maskLongest.insns)) maskLongest = { step: rec.step, token: rec.token, ...r };
  };
  // --image-requests: the image library's since the last record, the newest 256; dropped, how many older ones the step had
  const imageStep = (rec) => {
    if (!imageLog) return;
    rec.image_requests = imageLog.splice(0).map(({ at, from, source, ...h }) => ({ ...h, at: h8(at), from: h8(from), source: h8(source) }));
    if (imageLog.dropped) { rec.image_requests_dropped = imageLog.dropped; imageLog.dropped = 0; }
  };
  const note = () => {                             // what the run used, kept across sessions
    if (!pl) return;
    for (const x of pl.stand_ins_in_use()) standins.add(x);
    for (const t of modCode.length ? pl.mod_tasks_doc() : []) modTasks.add(t);
    if (pl.patch_audit) { const d = pl.patch_audit_doc(); for (const t of d.tasks) tasks.add(t); audit = { ...d, tasks: [...tasks] }; }
  };
  // Shadow Adj ran in this script, in this session or one before a restart (S-SATMAP: its files have no tone correction)
  const shadowRan = () => standins.has('S-SATMAP') || !!pl?.stand_ins_in_use().includes('S-SATMAP');
  // positions: the physical controls' positions a power:off left (src/lab/player.mjs power), which the next session's
  // start reads: a restart after power:off is the same camera powered on
  const open = (positions = null) => {
    sessionNo += 1;
    frame = null;
    if (out) {                                     // an earlier run's log would go on in this session's (host/logfiles.mjs)
      try { clearLog(out, `session-${sessionNo}`); } catch (e) { throw new SessionRefused(`--out ${out}: ${e.message}`); }
    }
    pl = keptOf = new Player(a, envFor(sessionNo));
    pl.off_positions = positions;
    pl.open_session();
    if (pl.session?.cpu2_note && !cpu2Said) { say(pl.session.cpu2_note); cpu2Said = true; }   // --strict cache's CPU 2 fallback (play.mjs)
  };
  const closePlayer = () => {
    if (!pl) return;
    note();
    pl.unwound = ended !== null;
    try { pl.close_session(); } finally {
      if (keptOf !== null) keptBefore.push(...keptOf.kept_notes());
      keptOf = null;
      pl.write_log();
    }
  };
  // onReset 'restart': the session the firmware ended with a reset request (pl.reset_asked), started again as the same
  // camera; false for any other end. rec: the step's record, which gets the request and the new session
  const resetStart = (rec) => {
    const asked = resetPolicy === 'restart' ? pl.reset_request() ?? pl.reset_asked : null;        // a call:'s request leaves the session open
    if (asked === null) return false;
    const { positions, ...reset } = asked;
    startAgain(rec, positions, reset);
    return true;
  };
  // the same after a power-off that left the start alarm running (supply_cut's alarm_s, src/lab/power.mjs), as the
  // firmware's own power-off with a restart does: its alarm is 1 s. The one the sleep's time limit leaves is 14100 s (X): the
  // camera is off until then, and stays off here
  const alarmStart = (rec) => {
    const { alarm_s, usb, lab_ns } = rec.supply_cut;
    if (resetPolicy === 'restart' && alarm_s === RESTART_ALARM_S) startAgain(rec, pl.off_positions, { seconds: alarm_s, from: 'by the start alarm its power-off set', lab_ns: lab_ns[1], usb });
  };
  const startAgain = (rec, positions, reset) => {
    drain(rec);
    closePlayer();
    open(positions);
    standins.add('A-RESET-1');
    rec.reset = { ...reset, session: sessionNo };
    resets.push({ step: rec.step, token: rec.token, ...rec.reset });
    say(`${rec.token}: the firmware restarted the camera (${reset.from}); started again as session ${sessionNo}${reset.usb === 'in' ? ', with the USB cable out (it was in)' : ''}`);
    if (pl.phase === 'error') fail(rec, `the start after the firmware's restart: ${labMessage()}`);
    else sendArmedAgain(rec);
  };
  // the script's traces and stops, on the new session
  const sendArmedAgain = (rec) => {
    if (traced.pcs.length || traced.mem.length || stops.pcs.length || stops.mem.length) sendArmed(rec, true, true);
  };
  // stepInputs' list as the Player's inputs: each {type: 'wait', ms} as WAIT tokens toward the wait's end (stepInputs),
  // the next slice taken after the last one ran (a generator); with no session (after power:off) one WAIT:ms, which
  // the Player answers as before
  function* playerInputs(list) {
    const now = () => pl?.session?.lab?.lab_time() ?? null;
    for (const inp of list) {
      if (inp.type !== 'wait') { yield inp; continue; }
      const t0 = now();
      if (t0 === null) { yield { type: 'token', token: `WAIT:${inp.ms}` }; continue; }
      const end = t0 + inp.ms * 1e6;
      for (let t = t0; t !== null && t < end; t = now()) yield { type: 'token', token: `WAIT:${Math.min(WAIT_SLICE_MS, Math.ceil((end - t) / 1e6))}` };
    }
  }
  // one input through the Player's own loop (submit, then the tick that takes it): its result; at a debug stop (held,
  // inside a tick) a debug input is taken as the live route takes one there (live.mjs stopped)
  const apply = (inp) => {
    const seq = pl.submit(inp);
    if (held) {
      const x = pl.next_debug(false, false);
      if (x?.seq !== seq) throw new Error(`session: at a debug stop the Player took ${JSON.stringify(x)}, not input ${seq}`);
      pl.debug_input(x);
    } else pl.tick();
    const res = pl.pop_result(seq);
    if (res === null) throw new SessionRefused(`input ${JSON.stringify(inp)}: no result (an answer the player defers, such as a debug cont, is not scripted)`);
    return res;
  };
  // the card in the first slot now: the session's (its sectors between ticks) or the one kept while none runs
  const cardNow = () => pl?.session?.storage?.card ?? card.open();
  const volume = () => {
    const c = cardNow(), read = (lba, n) => c.read(lba, n);
    if (read(0, 1).every((v) => v === 0)) throw new SessionRefused('the card is blank (not formatted)');
    return openVolume(read);
  };
  const rootOf = (vol) => (vol.type === 'exFAT' ? null : vol.rootCluster);
  const dirOf = (vol, e) => (vol.type === 'exFAT' ? e : e.cluster);
  const listing = () => {
    const vol = volume(), rows = [];
    const walk = (dir, prefix) => {
      for (const e of vol.list(dir)) {
        if (e.name === '.' || e.name === '..') continue;
        const p = prefix ? `${prefix}/${e.name}` : e.name;
        rows.push(e.dir ? { path: p, dir: true } : { path: p, size: e.size });
        if (e.dir) walk(dirOf(vol, e), p);
      }
    };
    walk(rootOf(vol), '');
    return rows;
  };
  // a card path, '*' and '?' allowed in its last part (the last match by name): {vol, e, path} or null
  const find = (p) => {
    const vol = volume(), parts = p.split('/'), last = parts.pop();
    if (!/[*?]/.test(last)) { const e = vol.find(p); return e ? { vol, e, path: p } : null; }
    const dir = parts.length ? vol.find(parts.join('/')) : null;
    if (parts.length && (!dir || !dir.dir)) return null;
    const re = new RegExp(`^${last.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.')}$`, 'i');
    const hits = vol.list(dir ? dirOf(vol, dir) : rootOf(vol)).filter((e) => !e.dir && re.test(e.name)).sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
    return hits.length ? { vol, e: hits.at(-1), path: [...parts, hits.at(-1).name].join('/') } : null;
  };
  const fileBytes = (p) => {
    const f = find(p);
    if (!f) return null;
    if (f.e.dir) throw new SessionRefused(`${p} is a directory`);
    return { path: f.path, bytes: f.vol.data(f.e) };
  };
  // card-put:'s and card-photo:'s local file, read when the step runs (an earlier step may have written it)
  const putFile = (st) => {
    const file = local(st.local);
    let bytes;
    try { bytes = new Uint8Array(fs.readFileSync(file)); } catch (e) { throw new SessionRefused(`${file}: cannot read it (${e.code ?? e.message})`); }
    if (!st.photo) return { path: st.path, base64: bytesBase64(bytes) };
    try { return { base64: bytesBase64(cameraPhoto(bytes).bytes) }; } catch (e) { if (e instanceof RangeError) throw new SessionRefused(`${file}: ${e.message}`); throw e; }
  };
  const exifOf = (p) => {
    const f = fileBytes(p);
    if (!f) return null;
    const x = readExif(f.bytes);
    if (!x) throw new SessionRefused(`${f.path}: no Exif APP1`);
    return { path: f.path, fields: exifFields(x) };
  };
  const memHex = (addr, len) => {
    const r = apply({ type: 'debug', op: 'read', addr, size: len });
    if (!r.debug?.ok) throw new SessionRefused(`read ${h8(addr)}+${len}: ${r.debug?.error?.message ?? r.error}`);
    return r.debug.hex;
  };
  // dump:ADDR:LEN:FILE: the debug read READ_MAX bytes at a time (a read that fails fails the step, the file unwritten);
  // the record names the ranges of it the boot does not load or is not shown to load under the loaded-ranges mode
  // (S-STALERAM): their bytes are the lab's fill, not anything the camera holds
  const dump = (st, rec) => {
    const out = new Uint8Array(st.len);
    for (let o = 0; o < st.len; o += READ_MAX) {
      const n = Math.min(READ_MAX, st.len - o);
      out.set(Buffer.from(memHex(st.addr + o, n), 'hex'), o);
    }
    const file = local(st.file);
    writeLocal(file, out);
    const un = pl?.session?.lab?.sim?.unloaded ?? null, hi = st.addr + st.len;
    const overlap = un ? un.gaps.filter((g) => g.lo < hi && g.hi > st.addr) : [];
    Object.assign(rec, { file, addr: h8(st.addr), len: st.len, sha256: createHash('sha256').update(out).digest('hex'),
      ...(overlap.length ? { unloaded: overlap.map((g) => ({ lo: h8(Math.max(g.lo, st.addr)), hi: h8(Math.min(g.hi, hi)), kind: g.kind ?? 'gap' })), fill: `0x${un.fill.toString(16)}` } : {}) });
  };

  // photo, expect:photo: the settings a photo taken now would be made with (host/photosettings.mjs), the calls listed
  const photo = (steps = false) => {
    if (!pl?.session) throw new SessionRefused(`no session (${pl?.phase ?? 'none'})`);
    if (held) throw new SessionRefused('photo: not at a debug stop (the stand-ins its calls reach are in the middle of the tick); resume first');
    const make = fact('rec_file', REC_FILE_E143)?.jpeg?.make_image;
    try {
      return readPhoto({ image: E.loadImage(), base: IMAGE_BASE, make: make ? make - 0x50000000 : null, steps,
        read: (addr, len) => Uint8Array.from(Buffer.from(memHex(addr, len), 'hex')),
        call: (q) => {
          const r = debugOp('call', q);
          calls.push({ step: running.step, fn: r.fn.notation, via: 'photo' });
          return r;
        } });
    } catch (e) { if (e instanceof PhotoRefused) throw new SessionRefused(`photo: ${e.message}`); throw e; }
  };

  // one step: its record (the JSON line); a failure ends the run
  const run = (st) => {
    const rec = { step: records.length, token: st.text, ok: true };
    records.push(rec);
    running = rec;
    try {
      if (failed && !(o.goOn && (st.kind === 'restart' || !stopped()))) throw new SessionRefused(`the run failed at step ${failed.step}`);
      if (ended) throw new SessionRefused(`the run ended at the debug stop of step ${ended.step}`);
      if (held && !AT_STOP.has(st.kind)) {
        throw new SessionRefused(`${st.text}: at a debug stop only read:, dump:, write:, call:, expect:, card-ls, card-get:, exif:, shot:, trace:, break:, setting:, core: and resume run (the firmware is held inside a tick); resume first`);
      }
      if (st.kind === 'restart') {
        const positions = pl?.phase === 'off' ? pl.off_positions : null;    // after power:off; else a battery pull, a fresh start
        const file = st.card ? path.resolve(local(st.card)) : null, next = file !== null ? lockCard(file) : null;      // (refused: the session runs on)
        try {
          drain(rec);                              // the old session's last hits, before its Player goes
          closePlayer();
          if (file !== null) card = cardOf(file);
        } catch (e) { if (next && next.lock !== cardHold?.lock) next.release(); throw e; }
        if (file !== null) {                       // the old card's file is let go once its session has saved it
          if (cardHold && cardHold.lock !== next?.lock) cardHold.release();
          cardHold = next; cardFile = file; rec.card = file;
        }
        open(positions);
        rec.session = sessionNo;
        if (pl.phase === 'error') fail(rec, labMessage());
        else sendArmedAgain(rec);
      } else if (st.kind === 'trace' || st.kind === 'break') arm(st, rec);
      else if (st.kind === 'core') {
        const { id: _id, ok: _ok, ...core } = debugOp('core', { core: st.core });
        rec.core = core;
      } else if (st.kind === 'resume') {
        if (!held) throw new SessionRefused('resume: the session is not at a debug stop');
      } else if (st.kind === 'shot' && st.hdmi) {        // the HDMI output's channel, composed now (play.mjs hdmi_frame)
        if (held) throw new SessionRefused(`${st.text}: not at a debug stop (the picture is composed between ticks); resume first`);
        if (!pl?.session) throw new SessionRefused(`no session (${pl?.phase ?? 'none'})`);
        const [w, h, raw] = pl.session.hdmi_frame(), file = local(st.file);
        writeLocal(file, pngRaw(w, h, raw));
        Object.assign(rec, { file, size: [w, h], device: 'hdmi', source: frameSource('hdmi', !!pl.scene_used, shadowRan()), sha16: createHash('sha256').update(raw).digest('hex').slice(0, 16) });
      } else if (st.kind === 'shot') {
        if (!frame) throw new SessionRefused('no frame published yet in this session');
        const file = local(st.file);
        writeLocal(file, pngRaw(frame.w, frame.h, frame.raw));
        rec.file = file;
        rec.size = [frame.w, frame.h];
        rec.device = frame.device;
        rec.source = frameSource(frame.device, !!pl.scene_used, shadowRan());     // what the picture is, in words (src/lab/sources.mjs)
        if (pl.frame_error) {                      // the display's composite is refused: this is the last one drawn before
          rec.stale = pl.frame_error;
          frameRefused.stale_shots.push({ step: rec.step, file });
          if (framePolicy === 'fail') fail(rec, `the picture is an older frame, the display's composite was refused: ${pl.frame_error}; --frame-errors report only reports it`);
        }
      } else if (st.kind === 'photo') rec.photo = photo(st.steps);
      else if (st.kind === 'dump') dump(st, rec);
      else if (st.kind === 'card-ls') rec.card = listing();
      else if (st.kind === 'card-get') {
        const f = fileBytes(st.path);
        if (!f) throw new SessionRefused(`no ${st.path} on the card`);
        const file = local(st.local);
        writeLocal(file, f.bytes);
        Object.assign(rec, { path: f.path, size: f.bytes.length, file, ...(shadowRan() ? { source: SOURCES.shadow } : {}) });
      } else if (st.kind === 'exif') {
        const x = exifOf(st.path);
        if (!x) throw new SessionRefused(`no ${st.path} on the card`);
        Object.assign(rec, { path: x.path, exif: x.fields });
      } else if (st.kind === 'expect') {
        const e = st.expect;
        let read = null;                           // what expect:setting: read, for its record
        const why = expectFails(e, { gui: pl?.session ? (pl.publish_status(), pl.status_doc.gui_name ?? null) : null, mem: memHex,
          photo, card: (p) => find(p), exif: (p) => exifOf(p)?.fields ?? null, standins: pl ? pl.stand_ins_in_use() : [],
          setting: (v) => (read = debugOp('setting', { setting: v }).setting) });
        if (e.what === 'setting') rec.setting = { id: e.id, name: e.name, ...(read ? { value: read.value, value_name: read.value_name ?? null } : {}) };
        rec.expect = e.what;
        if (why !== null) fail(rec, `expect failed: ${why}`);
      } else {
        let last = null;
        if (st.kind === 'card-put') st = { ...st, files: [putFile(st)] };
        if (st.kind === 'usbhost' && st.action === 'put') st = { ...st, files: usbFiles({ ...st, file: local(st.file) }) };
        if (st.kind === 'wifi' && st.action === 'post') {
          const file = local(st.file);
          try { st = { ...st, data: bytesBase64(fs.readFileSync(file)) }; } catch (e) { throw new SessionRefused(`${st.text}: ${file}: cannot read it (${e.code ?? e.message})`); }
        }
        if (st.kind === 'settings-load') {         // read now: an earlier step may have written it (one byte a character)
          const file = local(st.file);
          try { st = { ...st, data: fs.readFileSync(file, 'latin1') }; } catch (e) { throw new SessionRefused(`${st.text}: ${file}: cannot read it (${e.code ?? e.message})`); }
        }
        const t0 = pl.session?.lab?.lab_time() ?? 0, dropped0 = pl.session?.lab?.store_log?.dropped_saves?.length ?? 0;
        for (const inp of playerInputs(stepInputs(st, settle))) {
          const before = pl.dropped.toObject(), res = apply(inp);
          last = res;
          const r = running;                       // after a debug stop and resume, resume's record carries the rest
          if (pl.phase === 'error' && resetStart(r)) { last = null; break; }
          if (pl.phase === 'error') { fail(r, labMessage()); if (pl.error?.stderr_tail) r.stderr_tail = pl.error.stderr_tail; break; }
          if (res.error) { fail(r, res.error); break; }
          if (res.dropped) { fail(r, `the player dropped ${JSON.stringify(inp)} (${Object.keys(pl.dropped.toObject()).filter((k) => pl.dropped.toObject()[k] !== before[k]).join(', ') || 'no reason counted'})`); break; }
          if (pl.input_error && inp.type !== 'debug') { fail(r, `the input was not taken: ${pl.input_error}`); break; }
          // the power lever's own token (switch:power=0, power, hold:power) powered the camera off, as power:off does:
          // no camera is left for the settle or the lever's up. The input above took it: at a camera that was already
          // off the Player refuses it ('no session (off)'), and with the USB cable in the session goes on
          if (pl.phase === 'off' && (BY_ID.get(st.id)?.kind === 'power' || res.record?.own_off)) break;     // (or the camera switched itself off)
          if (res.debug) {
            // a call:@FILE request with mem writes memory the firmware did not (a poke, as input()'s call with mem)
            if (st.kind === 'call' && st.request?.mem?.length) pokes.push({ step: rec.step, token: st.text, mem: st.request.mem });
            if (!res.debug.ok && resetStart(r)) { last = null; break; }
            if (!res.debug.ok) { fail(r, `${inp.op}: ${res.debug.error?.type ?? 'error'}: ${res.debug.error?.message ?? JSON.stringify(res.debug.error)}`); break; }
            if (st.kind === 'read') r.hex = res.debug.hex;
            if (st.kind === 'setting') r.setting = res.debug.setting;
            if (st.kind === 'settings-save') {
              const file = local(st.file), { text, sections } = res.debug;
              writeLocal(file, Buffer.from(text, 'latin1'));
              r.settings_text = { file, bytes: text.length, sections };
            }
            if (st.kind === 'settings-load') {
              const { result, not_taken, other_camera, sections } = res.debug;
              r.settings_text = { file: local(st.file), bytes: st.data.length, sections, result, not_taken, ...(other_camera ? { other_camera } : {}) };
              harness.push({ step: rec.step, token: st.text });
              if (other_camera) say(`${st.text}: ${other_camera}`);
              if (not_taken.length) say(`${st.text}: the camera did not take ${not_taken.length} line(s): ${not_taken.slice(0, 5).join(' | ')}${not_taken.length > 5 ? ' ...' : ''}`);
            }
            if (st.kind === 'call') {
              const d = res.debug;
              Object.assign(r, { fn: d.fn.notation, d0: d.regs.d0, steps: d.steps, stubs: d.stubs, regs: d.regs });
              // a mid-function call's entry, how it ended (a stop: which), a call:@FILE request's reads and scratch
              Object.assign(r, { ...(d.entry ? { entry: d.entry.notation } : {}), end: d.end, ...(d.stop ? { stop: d.stop } : {}),
                ...(d.reads.length ? { reads: d.reads } : {}), ...(d.scratch !== null ? { scratch: d.scratch } : {}) });
              calls.push({ step: rec.step, fn: d.fn.notation });
            }
            if (st.kind === 'write') pokes.push({ step: rec.step, token: st.text, addr: h8(st.addr), hex: st.hex });
          }
        }
        const r = running;                         // (as in the loop: after a stop and resume, resume's record)
        // the power lever's off (S-NVRAM, src/lab/play.mjs power_save_wait): whether the settings were saved
        if (last?.record?.power_save) {
          r.power_save = last.record.power_save;
          if (r.power_save.not_saved) say(`${st.text}: ${r.power_save.not_saved}`);
        }
        if (last?.record?.sleep) {                 // the camera's own sleep (--sleep on): the session is over
          r.sleep = last.record.sleep;
          say(`${st.text}: the camera switched itself off (${r.sleep.how}); restart or a key wakes it as a new session`);
        }
        if (last?.record?.own_off) {               // the application's own power-off (src/lab/play.mjs own_off_watch): likewise
          r.own_off = last.record.own_off;
          say(`${st.text}: ${pl.own_off.text}`);
        }
        // a store the firmware saved at once with --nvram off (S-SETSAVE, src/lab/menu.mjs _s_nand_write): not kept
        const lost = (pl.session?.lab?.store_log?.dropped_saves ?? []).slice(dropped0);
        if (lost.length) {
          r.settings_dropped = lost.map((x) => x.store);
          say(`${st.text}: the camera saved its settings (store ${r.settings_dropped.join(', ')}), which this run does not keep (--nvram off, S-SETSAVE; --nvram FILE keeps them)`);
        }
        // a firmware update from the card (src/lab/fwupdate.mjs): how far it is, its record of writes that were not done
        const up = pl.session?.fwupdate?.doc() ?? null;
        if (up !== null) {
          r.update = up;
          if (up.verdict !== null && up.verdict !== update?.verdict) say(`${st.text}: ${up.text}`);
          update = up;
        }
        // a power-off followed to the supply cut (src/lab/power.mjs SupplyCut): the lever's, or a sleep's at its limit
        if (last?.record?.supply_cut) {
          r.supply_cut = last.record.supply_cut;
          if (r.supply_cut.why) say(`${st.text}: the camera powered itself off (${r.supply_cut.why})`);
          alarmStart(r);
        }
        if (st.kind === 'token' && HARNESS_TOKEN.test(st.token)) harness.push({ step: rec.step, token: st.token });
        if (st.kind === 'card-put' && r.ok && last?.record?.cardput) r.put = last.record.cardput.files;     // (none: the camera reset in it and started again)
        if (r.ok && pl.session) Object.assign(r, inputState(st, t0));
        // play's GET: and SET: (by id or by name): the setting with its name, and what the Player's record read
        if (st.kind === 'token' && st.setting && r.ok) {
          const got = last?.record?.get ?? last?.record?.set ?? null, value = got ? got.read_back ?? got.value : null;
          r.setting = { id: st.setting.id, name: st.setting.name, ...(got ? { value, value_name: namesOr()?.valueName(st.setting.id, value) ?? null } : {}) };
        }
      }
    } catch (e) {
      if (e instanceof StopEnd) {                // the script ended at a debug stop, or a step there failed: nothing ran after it
        if (stopError) { const u = stopError; stopError = null; throw u; }
        return running;
      }
      if (BUG(e) && !(e instanceof LabError)) throw e;
      fail(running, e instanceof SessionRefused || e instanceof CardFsError ? e.message : `${e.name}: ${e.message}`);
    }
    if (running.ok) {
      const b = appBlocked();
      if (b !== null) { running.app_blocked = b; fail(running, blockedText(b)); }
    }
    return complete(running, st.kind);
  };
  // what a wifi: step's record says of S-WIFIPEER (src/lab/wifipeer.mjs): the station; a request's answer, its body in
  // a file under --out and as text where it is one and short; the live view's picture, written to FILE, with the items
  // of its extension, by number
  const TEXT_MAX = 4096;
  const wifiDone = (st, peer) => {
    const doc = peer.doc(), sha16 = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);
    if (st.action === 'frame') {
      const p = peer.receiver.last, file = local(st.file);
      writeLocal(file, p.jpeg);
      return { ...doc, file, bytes: p.jpeg.length, sha16: sha16(p.jpeg), items: p.items };
    }
    if (st.action !== 'get' && st.action !== 'post') return doc;
    const { body = null, ns, slot, ...r } = peer.result ?? {}, type = r.head?.find((x) => /^content-type:/i.test(x)) ?? '';
    const answer = { ...r, ...(ns !== undefined ? { ms: Math.round(ns / 1e6) } : {}) };
    if (body?.length) {
      const text = /text|xml/i.test(type), ext = /jpe?g/i.test(type) ? 'jpg' : /xml/i.test(type) ? 'xml' : text ? 'txt' : 'bin';
      Object.assign(answer, { bytes: body.length, sha16: sha16(body), ...(text && body.length <= TEXT_MAX ? { text: Buffer.from(body).toString('latin1') } : {}) });
      if (out) { answer.file = local(`wifi-${String(running.step).padStart(3, '0')}-${r.name}.${ext}`); writeLocal(answer.file, body); }
    } else if (body) answer.bytes = 0;
    if (r.name === 'set_mcon') answer.note = 'a setting written past the application, which gets no event: what the camera does from here on may be something it never does by itself';
    return { ...doc, answer };
  };
  // the camera application blocked for good (src/lab/appwait.mjs): the step that ends while it is fails, and so does
  // each later one of a goOn run: no key reaches it. finish: the run's end, where it waits for something else than
  // its queue but not yet BOUND_NS: lab time runs on until the wait ends or is that long
  const appBlocked = (finish = false) => {
    if (!pl?.session || pl.phase === 'error' || held || ended || !pl.app_wait) return null;
    let w = pl.app_wait.pending();
    if (w === null) return null;
    for (let from = w.since_ns; finish && w !== null && w.since_ns === from && w.for_ns < APP_BOUND; w = pl.app_wait.pending()) {
      const res = apply({ type: 'token', token: `WAIT:${WAIT_SLICE_MS}` });
      if (pl.phase === 'error' || res.error || res.dropped || !pl.session) return null;
    }
    return pl.app_blocked();
  };
  // what the lab holds after a touch:, scene:, sound:, usb:, hdmi: or card: step, read from the lab's own records (no
  // lab time): the gestures HFW's touch callback took since the step began, the scene, the sound, the cable, the slot
  const inputState = (st, t0) => {
    const s = pl.session;
    if (st.kind === 'touch') return { gestures: s.lab.gestures.filter((g) => g.lab_ns >= t0).map(({ name, x, y }) => ({ name, x, y })) };
    if (st.kind === 'scene') return { scene: { liveview: !!s.scene?.liveview, preset: s.scene?.preset ?? null, ...(s.scene?.layers[0]?.photo ? { photo: s.scene.layers[0].photo } : {}),
      ...(s.scene?.layers.some((l) => l.subject) ? { subjects: s.scene.layers.filter((l) => l.subject).map(({ name, depth_m, speed, x_m, y_m }) => ({ name, depth_m, speed, x_m, y_m })) } : {}) } };
    if (st.kind === 'sound') return { sound: s.sound_in?.report().source ?? null };
    if (st.kind === 'flash') return { flash: s.camapp?.take?.shoe?.flash?.flash ?? null };
    if (st.kind === 'battery') return { battery: { percent: s.battery.percent } };
    if (st.kind === 'heat') return { heat: s.heat_doc() };
    if (st.kind === 'position') return { position: s.phone_pos && { ...s.phone_pos.last, camera: s.phone_pos.block() } };
    if (st.kind === 'usbhost') return { usb: { cable: s.usb_cable_in() ? 'in' : 'out', ...s.usb_store?.status() } };
    if (st.kind === 'wifi') return { wifi: wifiDone(st, s.camapp.wifi_native.node.peer) };
    if (st.kind === 'ble') return { ble: s.camapp.wifi_native.node.ble_peer.doc() };
    if (st.kind === 'cable') return { [st.port]: st.port === 'usb' ? s.usb_host_doc() ?? s.usb_power_doc() ?? { cable: s.usb_cable_in() ? 'in' : 'out', ...s.usb_store?.status() } : s.hdmi_status() };
    if (st.kind === 'card-put') return { slot: { slot: 1, present: !!s.storage?.card.present } };
    if (st.kind === 'card') { const c = s.storage?.card_of(st.slot - 1); return { slot: { slot: st.slot, present: !!c?.present, ...(c?.locked && { locked: true }) } }; }
    return {};
  };
  // a step's record finished: the session's state after it, the probes' hits, and onRecord (once per record)
  const complete = (rec, kind = null) => {
    if (completed.has(rec)) return rec;
    completed.add(rec);
    try {
      if (pl?.session) pl.publish_status();
    } catch (e) { if (BUG(e)) throw e; }
    const st2 = pl?.status_doc ?? {};
    Object.assign(rec, { phase: pl?.phase ?? null, lab_ns: pl?.session?.lab?.lab_time() ?? null, gui: pl?.session ? st2.gui_name ?? null : null, frame: pl?.frame?.[3] ?? null, ...(pl?.session && st2.usb ? { usb: st2.usb } : {}) });
    stepFaults(rec);
    stepPlay(rec);
    if (kind === 'restart' || rec.reset) {
      rec.nvram = st2.nvram ?? null;          // the stores the new session restored (S-NVRAM)
      rec.carried = st2.carried ?? null;      // the controls' positions carried from power:off (null: a fresh start)
    }
    frameFail(rec);
    maskStep(rec);
    imageStep(rec);
    const osd = osdErrors();
    if (osd) osdFail(rec, osd);
    drain(rec);
    note();
    o.onRecord?.(rec);
    return rec;
  };

  // ---- traces and stops (trace:, break:, resume): the live debug route's probe, break and watch ops on the
  // session's Player (src/debug/live.mjs), the script's armed sets sent whole at each change and after each restart
  const label = (w) => `${h8(w.addr)}+${w.len}:${w.kind}`;
  const describe = () => ({ trace: { pcs: traced.pcs.map(pcLabel), mem: traced.mem.map(label),
      ...(traced.stack.size ? { stack: Object.fromEntries([...traced.stack].map(([pc, n]) => [h8(notationOf(pc)), n])) } : {}) },
    break: { pcs: stops.pcs.map((pc) => h8(notationOf(pc))), mem: stops.mem.map(label) } });
  const debugOp = (op, body) => {
    const r = apply({ type: 'debug', op, ...body });
    if (!r.debug?.ok) throw new SessionRefused(`${op}: ${r.debug?.error?.message ?? r.error ?? 'refused'}`);
    return r.debug;
  };
  const sendArmed = (rec, probes, breaks) => {
    if (!pl?.session) throw new SessionRefused(`no session to arm (${pl?.phase ?? 'none'}): restart first`);
    if (breaks) {
      // a pc the lab hooks stops before the hook answers (the stop's record names it, stopped.hook)
      const hooks = pl.session.lab?.hooks ?? new Map(), hooked = stops.pcs.filter((pc) => hooks.has(pc));
      if (hooked.length) rec.hooked_breaks = hooked.map((pc) => ({ pc: h8(notationOf(pc)), hook: hooks.get(pc)[1] }));
      debugOp('break', { pcs: stops.pcs });
      debugOp('watch', { list: stops.mem.map((w, i) => ({ id: i, addr: w.addr, len: w.len, kind: w.kind, action: 'stop' })) });
    }
    if (probes) {
      const p = debugOp('probe', { pcs: traced.pcs, mem: traced.mem.map((w) => ({ addr: w.addr, len: w.len, kind: w.kind })), stack: [...traced.stack] });
      if (p.hooked.length) rec.hooked = p.hooked;
    }
    rec.armed = describe();
  };
  const arm = (st, rec) => {
    const set = st.kind === 'trace' ? traced : stops, was = { pcs: [...set.pcs], mem: [...set.mem], stack: new Map(set.stack ?? []) };
    if (st.kind === 'break' && !st.off && !source && !o.atStop) throw new SessionRefused('break: a debug stop runs the script\'s next tokens where it is held: run() (bin/session.mjs) or options.atStop gives them, a lone step() does not');
    if (st.off) { set.pcs = []; set.mem = []; set.stack?.clear(); } else {
      for (const a of st.pcs ?? []) {
        const pc = codePc(a.pc ?? a, 'pc'), x = a.core === undefined ? pc : { pc, core: a.core };
        if (!set.pcs.some((y) => pcLabel(y) === pcLabel(x))) set.pcs.push(x);
        if (set.stack) { if (st.stack) set.stack.set(pc, st.stack); else set.stack.delete(pc); }   // the pc's last trace: token's stack=
      }
      if (st.mem) set.mem.push(st.mem);
    }
    try { sendArmed(rec, st.kind === 'trace', st.kind === 'break'); } catch (e) { set.pcs = was.pcs; set.mem = was.mem; if (set.stack) set.stack = was.stack; throw e; }
    armedLog.push({ step: rec.step, token: st.text });
  };
  // the probes' hits since the last record onto rec (at most HITS_PER_STEP, the rest counted), and their counts
  const drain = (rec) => {
    const L = pl?.live ?? null;
    if (L === null || (armedLog.length === 0 && !L.hitLog.length && !L.hitDropped)) return;
    const h = L.take_hits(HITS_PER_STEP);
    const key = (k) => (k.startsWith('mem:') ? `mem ${traced.mem[Number(k.slice(4))] ? label(traced.mem[Number(k.slice(4))]) : k}` : k);
    if (h.hits.length) rec.hits = h.hits.map((x) => (x.kind === 'mem' ? { ...x, range: traced.mem[x.range] ? label(traced.mem[x.range]) : x.range } : x));
    if (h.dropped) { rec.hits_dropped = h.dropped; hitsDropped += h.dropped; }
    const c = Object.entries(h.counts).map(([k, v]) => [key(k), v]);
    if (c.length) rec.hit_counts = Object.fromEntries(c);
    for (const [k, v] of c) hitTotals.set(k, (hitTotals.get(k) ?? 0) + v);
  };
  // the live route's holdStop: the firmware is held at a debug stop inside the tick of running's input; the record ends
  // there, the script's next tokens run at the stop until resume (whose record carries the rest of that step), and the
  // script's end or a failure there ends the run at the stop (StopEnd unwinds the tick: nothing runs after it)
  const holdStop = (srec) => {
    const rec = running, rt = Number(srec.regs.pc);
    rec.stopped = { kind: srec.stop, pc: h8(notationOf(rt)), lab_ns: srec.lab_ns, regs: srec.regs, ...(srec.hook ? { hook: srec.hook } : {}),
      ...(srec.watch ? { watch: { range: stops.mem[srec.watch.id] ? label(stops.mem[srec.watch.id]) : srec.watch.id, addr: srec.watch.addr, size: srec.watch.size, dir: srec.watch.dir, value: srec.watch.value, pc: h8(notationOf(Number(srec.watch.pc))), ...(srec.watch.core !== undefined ? { core: srec.watch.core } : {}) } } : {}) };
    stopCount += 1;
    held = { step: rec.step, token: rec.token, kind: srec.stop, pc: rec.stopped.pc, lab_ns: srec.lab_ns };
    try {
      complete(rec);
      for (;;) {
        const t = source ? source.next() : o.atStop ? o.atStop(rec) ?? null : null;
        if (t === null) { ended = held; throw new StopEnd(); }
        let st2;
        try { st2 = parse(t); } catch (e) { stopError = e; ended = held; throw new StopEnd(); }
        if (st2.kind === 'resume') {
          const r = { step: records.length, token: st2.text, ok: true, resumed: { step: held.step, pc: held.pc } };
          records.push(r);
          running = r;
          return;
        }
        const r = run(st2);
        if (!r.ok) { ended = held; throw new StopEnd(); }
      }
    } finally { held = null; }
  };

  if (cardFile) { try { cardHold = lockCard(cardFile); } catch (e) { hold?.release(); throw e; } }
  // the first session; a lab error during its boot is step 'open''s failure
  {
    const rec = { step: 0, token: 'open', ok: true };
    records.push(rec);
    try {
      open();
      if (pl.phase === 'error') fail(rec, labMessage());
    } catch (e) {
      if (BUG(e) && !(e instanceof LabError)) { hold?.release(); cardHold?.release(); throw e; }
      fail(rec, `${e.name}: ${e.message}`);
    }
    if (pl?.session) pl.publish_status();
    Object.assign(rec, { phase: pl?.phase ?? null, lab_ns: pl?.session?.lab?.lab_time() ?? null, gui: pl?.session ? pl.status_doc.gui_name ?? null : null, frame: pl?.frame?.[3] ?? null,
      session: sessionNo, ...(pl?.status_doc?.nvram ? { nvram: pl.status_doc.nvram } : {}) });
    stepFaults(rec);
    stepPlay(rec);
    frameFail(rec);
    maskStep(rec);
    imageStep(rec);
    const osd = osdErrors();
    if (osd) osdFail(rec, osd);
    note();
  }

  const summary = () => {
    let cardRows = null;
    if (STORAGE) { try { cardRows = listing(); } catch (e) { if (BUG(e)) throw e; cardRows = { error: e.message }; } }
    // of every session of the run: what the firmware itself kept as errors, how the one before it ended, the stores
    // without a good image; and the start factor, where one was given (src/lab/nvstate.mjs)
    const kept = keptOfRun([...keptBefore, ...(keptOf?.kept_notes() ?? [])]), factor = nvram ? startFactorAsked({}) : null;
    return { summary: true, ok: failed === null, model: MODEL, osd_errors_policy: osdPolicy, frame_errors: { ...frameRefused, stale_shots: [...frameRefused.stale_shots] }, ...(o.maskReport ? { masked_longest: maskLongest } : {}), patch: fw ? patchLine(fw.summary) : null, patch_audit: audit ?? startAudit, ...(modCode.length ? { mod_tasks: [...modTasks] } : {}), stand_ins: [...standins], pokes, harness_inputs: harness, calls, ...(resetPolicy === 'restart' ? { resets } : {}),
      card: cardRows, card_file: cardFile && card.file, ...(cardNotes.length ? { card_notes: [...cardNotes] } : {}), nvram: nv.file, errors: [...errors], steps: records.length, failed, ...(strictLog ? { strict: strictLog.doc() } : {}),
      ...(cpuFaultsArg !== 'strict' ? { cpu_faults: cpuFaultsDoc() } : {}), ...(update !== null ? { update } : {}),
      ...kept, ...(factor !== null ? { start_factor: factor } : {}),
      ...(Object.keys(playTotals).length ? { play_unanswered: { ...playTotals } } : {}),
      traces: armedLog.length ? { armed: armedLog, now: describe(), counts: Object.fromEntries(hitTotals), hits_dropped: hitsDropped, stops: stopCount } : null, ended_at_stop: ended,
      ...(timeOpt ? { time: pl?.session?.lab?.sim?.m?.timeState() ?? null } : {}) };
  };
  return {
    model: MODEL,
    records,
    get failed() { return failed; },
    get player() { return pl; },
    first: records[0],
    step: (t) => run(parse(t)),
    run: (texts) => {
      const list = texts ?? planned.map((x) => x.text), n0 = records.length, prev = source;
      let i = 0;
      source = { next: () => (i < list.length ? list[i++] : null) };      // a debug stop's tokens: the list's next ones
      try {
        while (i < list.length) { const r = run(parse(list[i++])); if (!r.ok || failed || ended) break; }
      } finally { source = prev; }
      return records.slice(n0);
    },
    planned: planned.map((x) => x.text),
    input: (inp) => {
      if (inp?.type === 'debug' && (['write', 'setReg', 'setRegs'].includes(inp.op) || (inp.op === 'call' && inp.mem?.length))) pokes.push({ step: records.length, token: 'input', input: inp });
      const res = apply(inp);
      if (inp?.type === 'token' && typeof inp.token === 'string' && HARNESS_TOKEN.test(inp.token)) harness.push({ step: records.length, token: inp.token, via: 'input' });
      if (inp?.type === 'debug' && inp.op === 'call' && res.debug?.ok) calls.push({ step: records.length, fn: res.debug.fn.notation, via: 'input' });
      return res;
    },
    status: () => pl.status_doc,
    stopped,
    summary,
    close: () => {
      if (closed) return summary();
      closed = true;
      let bug = null;                              // thrown once the card and the settings are saved and their files let go
      for (const g of gets) {
        try {
          const f = fileBytes(dosPath('--card-get', g.path));
          if (!f) throw new SessionRefused(`--card-get: no ${g.path} on the card`);
          const file = path.resolve(g.local);
          writeLocal(file, f.bytes);
          say(`--card-get: ${f.path} (${f.bytes.length} bytes) -> ${file}${shadowRan() ? `. ${SOURCES.shadow}` : ''}`);
        } catch (e) {
          if (BUG(e)) throw e;
          errors.push(e.message);
          failed ??= { step: null, token: '--card-get', message: e.message };
        }
      }
      if (failed === null) {
        try {
          // the script is over: a stop it left armed has no tokens to go on with (stops keeps them for the summary)
          if (pl?.session && !stopped() && !held && !ended && (stops.pcs.length || stops.mem.length)) { debugOp('break', { pcs: [] }); debugOp('watch', { list: [] }); }
          const b = appBlocked(true), rec = records.at(-1);
          if (b !== null) { rec.app_blocked = b; fail(rec, blockedText(b)); }
          frameFail(rec);                          // (what input() or the wait above ran since the last record)
        } catch (e) { bug = e; }
      }
      note();
      offMask?.();
      let s = summary();
      try {
        try {
          closePlayer();
          const no = card.flush?.() ?? null;       // a card a session's end before this one could not save
          if (no !== null) throw new LabError(no);
        } finally { cardHold?.release(); }
      } catch (e) {
        if (BUG(e) && !(e instanceof LabError)) { hold?.release(); throw bug ?? e; }
        errors.push(`close: ${e.message}`);
        failed ??= { step: null, token: 'close', message: e.message };
        s = summary();
      }
      const lost = nvram?.flush() ?? null;             // --nvram's file did not take the settings
      hold?.release();
      if (lost !== null) {
        errors.push(lost);
        failed ??= { step: null, token: '--nvram', message: lost };
        Object.assign(s, { ok: false, errors: [...errors], failed });
      }
      if (cardNotes.length) Object.assign(s, { card_file: cardFile && card.file, card_notes: [...cardNotes] });      // (what the end itself said)
      if (bug !== null) throw bug;
      return s;
    },
  };
}
