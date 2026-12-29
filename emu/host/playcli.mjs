// The play tool on node: its command line, the HTTP server and the PlayerProxy
// on the main thread, Player.run in the lab worker (host/labworker.mjs), the URL line, the signals, the browser, and the
// stop: the 'stopped' status, every waiter answered, the server closed, the stopped line. A switch of the model (POST
// /api/model, src/lab/playapi.mjs) stops the session the same way and then re-executes this process on the chosen
// model (process.execve: the main thread's tables and the worker's lab are bound to the model fixed at import,
// src/fw/model.mjs), on the same port and with the same token (OM_EMU_PLAY_TOKEN), so the page reloads at its URL. So
// do a change of the lens (POST /api/lens) and of the start options (POST /api/start, startopts.mjs), on the same model.
// Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { Worker, MessageChannel } from 'node:worker_threads';
import { REPO, loadImage, loadNandBin, createHash, scpuEnv, exitFor, overlayPatches, patchedFirmware } from '../checks/lib/env.mjs';
import { PatchRefused, patchLine } from '../src/fw/patch.mjs';
import { startUnloaded, unloadedLine, startSecReady } from '../src/lab/patchaudit.mjs';
import { secReadyLine, secReadyReport } from '../src/lab/secready.mjs';
import { parseArgs } from '../checks/lib/args.mjs';
import { RuntimeError, ValueError } from '../src/lab/errors.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { MODELS } from '../src/fw/models.mjs';
import { Tables } from '../src/lab/play.mjs';
import { Player, replayPatchRefusal, replayTimeRefusal, replayCamappRefusal, replayC3dRefusal, replayDspRefusal, replayLvFramesRefusal, replayDml, replayDmlRefusal, replayLensRefusal, lensAsked, lensOption, lensShown, batteryAsked, startFactorAsked, replayNvramRecord, replayCardKept } from '../src/lab/player.mjs';
import { replayModelRefusal, replayFileRefusal, replayBatteryRefusal, replayCards, replayJpeg, replayJpegRefusal, replayPhotos } from '../src/lab/sessionfile.mjs';
import { readScenePhoto } from './scenephoto.mjs';
import { photoDoc } from '../src/lab/scenephoto.mjs';
import { c3dRefusal } from '../src/lab/c3dnative.mjs';
import { dspRefusal } from '../src/lab/dspmodel.mjs';
import { nvramUnsupported } from '../src/lab/menu.mjs';
import { nvramChoice, fileNvram } from './nvram.mjs';
import { PlayApi } from '../src/lab/playapi.mjs';
import { lensOf, lensKeyOf, lensLines } from '../src/lab/lenses.mjs';
import { batteryOf } from '../src/lab/battery.mjs';
import { replayStartFactorRefusal } from '../src/lab/nvramdoc.mjs';
import { newFlags } from './portqueue.mjs';
import { PlayerProxy, wallClock } from './proxy.mjs';
import { createPlayServer, pngCache, pngRgba } from './server.mjs';
import { jpegRgba } from '../web/cardfiles.mjs';
import { cardGiB, cardSectors } from '../src/lab/sdcard.mjs';
import { cardPut, CardFsError } from '../src/lab/cardfs.mjs';
import { cardChoice, openKeptCard, holdCard, cardHolder, secondCard } from './card.mjs';
import { readLocal } from './cardfile.mjs';
import { STORAGE } from '../src/lab/storage.mjs';
import { installSignals, installLabKill } from './signals.mjs';
import { installMemProbe } from './memprobe.mjs';
import { stackOf } from '../checks/lib/errors.mjs';
import { provision } from './firmware.mjs';
import { blocksPresent } from './blobs.mjs';
import { startOptions, startChange, patchFile, overFor, startArgv, startEnv, labAsked } from './startopts.mjs';

export const PROG = 'play.mjs';
const STARTED = Date.now();                // this start of the server: a restart by execve keeps the process id
export const PAGE = path.join(REPO, 'emu/web/play.html');
export const ASSETS = {
  '/ui.css': [path.join(REPO, 'emu/web/ui.css'), 'text/css; charset=utf-8'],
  '/ui.mjs': [path.join(REPO, 'emu/web/ui.mjs'), 'application/javascript; charset=utf-8'],
  // (what ui.mjs imports, by the paths its imports resolve to: test/test_sources.mjs)
  '/addphotos.mjs': [path.join(REPO, 'emu/web/addphotos.mjs'), 'application/javascript; charset=utf-8'],
  '/photo.mjs': [path.join(REPO, 'emu/web/photo.mjs'), 'application/javascript; charset=utf-8'],
  '/zip.mjs': [path.join(REPO, 'emu/web/zip.mjs'), 'application/javascript; charset=utf-8'],
  '/src/lab/jpeg.mjs': [path.join(REPO, 'emu/src/lab/jpeg.mjs'), 'application/javascript; charset=utf-8'],
  '/src/lab/sources.mjs': [path.join(REPO, 'emu/src/lab/sources.mjs'), 'application/javascript; charset=utf-8'],
};
export const OUT = path.join(REPO, 'emu/out/play', MODEL);
// The options, in the order session.json's args keep
export const ACTIONS = [
  { opt: '--lang', type: 'str', default: 'en' },
  { opt: '--device', type: 'str', choices: ['tft', 'evf'], default: 'tft' },
  { opt: '--evf-layout', type: 'flag', default: false },
  { opt: '--a15', type: 'str', bare: 'on', choices: ['auto', 'off', 'on'], default: 'auto' },
  { opt: '--start', type: 'str', choices: ['shooting', 'menu', 'none'], default: 'shooting' },
  { opt: '--tab', type: 'str', default: '7,1,1' },
  { opt: '--idle', type: 'str', choices: ['wall', 'off'], default: 'wall' },
  { opt: '--touch', type: 'str', choices: ['gui', 'driver', 'off'], default: 'gui' },
  { opt: '--us-clock', type: 'str', choices: ['lab', 'reads'], default: 'lab' },
  { opt: '--hdmi', type: 'str', choices: ['off', 'on'], default: 'off' },
  { opt: '--usb', type: 'str', choices: ['cable', 'host', 'storage', 'charger'], default: 'cable' },   // host: S-USBHOST and A-SHIPDPS, the USB select screen; storage: src/lab/usbstore.mjs
  { opt: '--audio', type: 'str', choices: ['auto', 'off', 'on'], default: 'auto' },
  { opt: '--rotate', type: 'str', choices: ['auto', 'off', 'on'], default: 'auto' },
  { opt: '--sleep', type: 'str', choices: ['off', 'on'], default: 'off' },   // the camera's own sleep (src/lab/sleep.mjs: E143, E146, E147; src/lab/standby.mjs: E144, E148)
  { opt: '--heat', type: 'str', default: null, metavar: 'C[:RATE]|raw=N' },        // the heat module, and the camera's temperature (src/lab/heat.mjs)
  { opt: '--pack-temp', type: 'str', default: null, metavar: 'C[:RATE]|raw=N' },   // the battery pack's
  { opt: '--take', type: 'str', choices: ['auto', 'stand-in', 'probe', 'native'], default: 'auto' },
  { opt: '--cpu2', type: 'str', choices: ['auto', 'stand-in', 'native'], default: 'auto' },
  { opt: '--irq', type: 'str', choices: ['any'], default: 'any' },     // interrupt acceptance (src/lab/play.mjs)
  { opt: '--cpu3', type: 'str', choices: ['auto', 'stand-in', 'native'], default: 'auto' },
  { opt: '--cpu1', type: 'str', choices: ['auto', 'stand-in', 'native'], default: 'auto' },
  { opt: '--mvr', type: 'str', choices: ['stand-in', 'native', 'avm'], default: 'stand-in' },   // MOV_COMMAND 1, 2 and 16; avm: the AV middleware too (src/lab/mvrec.mjs)
  { opt: '--wifi', type: 'str', choices: ['stand-in', 'native'], default: 'stand-in' },   // the wireless manager on CPU 1 (src/lab/wifimgr.mjs)
  { opt: '--ble', type: 'str', choices: ['none', 'shutter', 'phone'], default: 'none' },   // with --wifi native: a remote or a phone of the lab's at the other end of the Bluetooth (src/lab/blepeer.mjs)
  { opt: '--lv-frames', type: 'str', choices: ['auto', 'off', 'on'], default: 'auto' },   // the through image's own frames (src/lab/take.mjs S-THRSRC)
  { opt: '--jpeg', type: 'str', choices: ['full', 'blocks'], default: 'full' },   // a picture's file: all its detail, or each 8 x 8 block its mean (src/lab/rec.mjs S-JPEGENC)
  { opt: '--speaker-drc', type: 'str', choices: ['off', 'on'], default: 'off' },   // the sound IC's DRC on the speaker (src/lab/codecfx.mjs A-WM8946-4)
  { opt: '--loader', type: 'str', choices: ['stand-in', 'native'], default: 'stand-in' },   // the section loads by the firmware (src/lab/loader.mjs)
  { opt: '--c3d', type: 'str', choices: ['stand-in', 'model'], default: 'stand-in' },   // the C3D driver's own tasks and library (src/lab/c3dnative.mjs)
  { opt: '--dsp', type: 'str', choices: ['stand-in', 'model'], default: 'stand-in' },   // Live ND's, Live GND's and LIVE COMP's DSP jobs by their own programs (src/lab/dspmodel.mjs)
  { opt: '--af', type: 'str', choices: ['stand-in', 'native'], default: 'stand-in' },   // the phase AF's task on the lab's frames (src/lab/afnative.mjs)
  { opt: '--dml', type: 'str', choices: ['scene', 'net', 'auto'], default: 'scene' },   // what subject detection finds: the scene's subjects, or what the firmware's own network does (src/lab/mdetnet.mjs)
  { opt: '--time', type: 'str', choices: ['lab', 'machine'], default: 'machine' },   // machine-owned time (src/dev/sched.mjs; the default since 2026-12-03)
  { opt: '--insn-ns', type: 'int', default: null, metavar: 'NS' },                 // --time machine's rate (A-INSNTIME)
  { opt: '--camapp', type: 'str', choices: ['auto', '1', '2', '3'], default: 'auto' },   // auto: 3 on E143, E146 and E147, 1 elsewhere (src/lab/camapp.mjs CAMAPP_DEFAULT)
  { opt: '--play-native', type: 'str', choices: ['auto', 'on', 'off'], default: 'auto' },
  { opt: '--creative-dial', type: 'int', default: null, metavar: 'K' },
  { opt: '--held', type: 'str', repeat: true, metavar: 'KEY' },
  { opt: '--no-bgdraw', type: 'flag', default: false },
  { opt: '--compose', type: 'str', choices: ['boundary', 'next'], default: 'boundary' },
  { opt: '--port', type: 'int', default: 0 },
  { opt: '--no-browser', type: 'flag', default: false },
  { opt: '--out', type: 'path', default: null },
  { opt: '--replay', type: 'path', default: null },
  { opt: '--debug-api', type: 'flag', default: false },
  { opt: '--x-mutant', type: 'str', default: null },
  { opt: '--x-trim-keep', type: 'int', default: null },
];
// --patch FILE (repeatable): a patch overlay on the stock blocks (src/fw/patch.mjs), the lab's env rather than the
// Player's options (as OM_EMU_LENS and the others are), so it is not among session.json's args; the overlay's summary
// is its "patch" instead, and the status's.
const PATCH = { opt: '--patch', type: 'path', repeat: true, metavar: 'FILE' };
// --main FILE: a whole patched main code block (caduceus-om3's main.bin), the overlay that makes it from the stock
// block (checks/lib/env.mjs readMainFile), reported as --patch's; not with --patch, the env and session.json the same
const MAIN = { opt: '--main', type: 'path', metavar: 'FILE' };
// --nvram on|off|FILE: where the camera's non-volatile state is kept between sessions (S-NVRAM; host/nvram.mjs
// nvramChoice: on, the default, is the model's own file, ~/.om-emu/nvram-<model>.json, or with --patch or --main the
// patched build's own, ~/.om-emu/nvram-<model>-<its main block's sha256, 8 hex digits>.json; off a blank camera at each
// start), the lab's env too and not among session.json's args, whose nvram records what each session started from
const NVRAM = { opt: '--nvram', type: 'str', metavar: 'on|off|FILE' };
// --card on|off|FILE: where the card in the first slot is kept between runs (src/lab/cardkeep.mjs, host/card.mjs
// cardChoice): on, the default, is the model's own file, ~/.om-emu/card-<model>.omsd, or with --patch or --main the
// patched build's own; off a blank card at each start; the lab's env too, not among session.json's args, whose
// card_kept says that the first session started with a card that was not blank
const CARD = { opt: '--card', type: 'str', metavar: 'on|off|FILE' };
// --card-put DOS/PATH=LOCAL (repeatable): LOCAL's bytes written to the card at DOS/PATH before the first session's
// insertion mounts it (src/lab/cardfs.mjs withCardFiles, in the lab worker), on the kept card (CARD), which must
// be one the firmware formatted (node emu/bin/card.mjs new); the lab's env too, not among session.json's args
const CARD_PUT = { opt: '--card-put', type: 'str', repeat: true, metavar: 'DOS/PATH=LOCAL' };
// --loaded auto|on|off: the loaded-ranges mode (S-STALERAM, src/lab/sim.mjs loadedRanges): the DRAM the boot does not
// load or is not shown to load holds a fill, and code run there stops the session; auto, the default, is on with
// --patch or --main on a body whose section loader the lab reads (every one but E118, E120 and E122), off otherwise. The lab's env too, not among session.json's args
const LOADED = { opt: '--loaded', type: 'str', choices: ['auto', 'on', 'off'], default: 'auto' };
// --sec-ready (with --patch or --main, not on E118, E120 and E122; src/lab/secready.mjs): the static section-order
// pass in a 'play: patch audit: sec-ready: ...' line at the start, and the run-time watch of each session's lab, whose
// records the status's and session.json's patch_audit.sec_ready carry. The lab's env too, not among session.json's
// args
const SEC_READY = { opt: '--sec-ready', type: 'flag', default: false };
// --cpu-faults lenient|strict|report: the CPU's strictness faults (src/core/cpufaults.mjs): lenient, the default since
// 2026-12-02, completes each with its named assumption's value and counts it in the status and session.json
// (cpu_faults); strict stops at each as before; report is lenient and adds the firmware's own NMI report to the error of
// a trap (src/lab/nmi.mjs). The lab's env too, not among session.json's args (give it again with --replay)
const CPU_FAULTS = { opt: '--cpu-faults', type: 'str', choices: ['strict', 'lenient', 'report'], default: 'lenient' };
// --lens KEY|none|list: the lens on the mount (src/lab/lenses.mjs lensKeyOf: a key or a part only one has; none: no
// lens asked for; list prints them and exits), OM_EMU_LENS_MODEL's value, over which it wins; the lab's env too, not
// among session.json's args but its lens_model, which --replay asks for again (src/lab/player.mjs replayLensRefusal)
const LENS = { opt: '--lens', type: 'str', metavar: 'KEY|none|list' };
// --battery: the body's battery (src/lab/battery.mjs), OM_BATTERY's value, over which it wins; the lab's env too, not
// among session.json's args but its battery, which --replay asks for again (src/lab/sessionfile.mjs
// replayBatteryRefusal). none: no battery given, whatever OM_BATTERY is. ownBattery: OM_BATTERY as the user has it,
// which a restart finds again (batteryEnv)
const BATTERY = { opt: '--battery', type: 'str', metavar: 'PERCENT[:RATE]|silent|empty|none' };
let ownBattery;
const batteryEnv = (env, value) => { const e = { ...env }; if ((value ?? null) === null) delete e.OM_BATTERY; else e.OM_BATTERY = value; return e; };
// --scene-photo FILE (repeatable, with --replay): the user's picture a log's scene was (src/lab/scenephoto.mjs), which
// the log names by its digests and does not hold; the lab's env too, not among session.json's args
const SCENE_PHOTO = { opt: '--scene-photo', type: 'path', repeat: true, metavar: 'FILE' };
// The parsed options: every option's key in ACTIONS' order, then no_wait_on_error; the --patch files, if any, as the
// non-enumerable patch, --main's file (null when not given) as the non-enumerable main, --nvram's value (null when
// not given) as the non-enumerable nvram, --card's as card, the --card-put items as the non-enumerable card_put ([]
// when none) and --loaded's as loaded, --sec-ready's as sec_ready, --cpu-faults' as cpu_faults, --lens's key ('' for none, null when
// not given) as lens, the --scene-photo files as scene_photo, whether --jpeg and --dml were given as jpeg_asked and dml_asked.
export function parsePlayArgs(argv) {
  const r = parseArgs(PROG, argv, [...ACTIONS, PATCH, MAIN, NVRAM, CARD, CARD_PUT, LOADED, SEC_READY, CPU_FAULTS, LENS, BATTERY, SCENE_PHOTO]);
  if (r.scene_photo.length && r.replay === null) r.error('--scene-photo goes with --replay (in the page, the scene panel takes a picture)');
  if (r.sec_ready && r.main === undefined && !r.patch.length) r.error('--sec-ready needs --patch or --main (the overlay it watches)');
  if ((r.x_mutant || r.x_trim_keep !== null) && !r.debug_api) r.error('--x-mutant and --x-trim-keep need --debug-api');
  if (r.insn_ns !== null && (r.time !== 'machine' || r.insn_ns < 1)) r.error('--insn-ns NS: a positive integer of ns, with --time machine');
  if (r.main !== undefined && r.patch.length) r.error('--main and --patch exclude each other (--main is the whole change to the main code block)');
  const a = {};
  Object.defineProperty(a, 'patch', { value: r.patch });
  Object.defineProperty(a, 'main', { value: r.main ?? null });
  Object.defineProperty(a, 'nvram', { value: r.nvram ?? null });
  Object.defineProperty(a, 'card', { value: r.card ?? null });
  for (const item of r.card_put) if (!/^[^=]+=.+$/.test(item)) r.error(`--card-put ${item}: DOS/PATH=LOCAL`);
  Object.defineProperty(a, 'card_put', { value: r.card_put });
  Object.defineProperty(a, 'loaded', { value: r.loaded });
  Object.defineProperty(a, 'sec_ready', { value: r.sec_ready });
  Object.defineProperty(a, 'cpu_faults', { value: r.cpu_faults });
  Object.defineProperty(a, 'scene_photo', { value: r.scene_photo });
  Object.defineProperty(a, 'dml_asked', { value: argv.some((v) => /^--dml(=|$)/.test(v)) });
  Object.defineProperty(a, 'jpeg_asked', { value: argv.some((v) => /^--jpeg(=|$)/.test(v)) });
  let lens = null;
  if (r.lens !== undefined && r.lens !== null) try { lens = r.lens === 'list' ? r.lens : lensKeyOf(r.lens); } catch (e) { r.error(`--lens ${e.message}`); }
  Object.defineProperty(a, 'lens', { value: lens });
  if (r.battery !== undefined && r.battery !== null && r.battery !== 'none') try { batteryOf(r.battery); } catch (e) { r.error(`--${e.message}`); }
  Object.defineProperty(a, 'battery', { value: r.battery ?? null });
  for (const x of ACTIONS) {
    const k = x.opt.slice(2).replaceAll('-', '_');
    a[k] = r[k];
  }
  a.no_wait_on_error = false;
  if (a.replay) a.idle = 'off';
  return a;
}
// --jpeg (and --dml) under --replay: the log's own where the user names none, put into the options a; the reason to refuse the one
// the user gave where the log has another, or null (src/lab/sessionfile.mjs)
export function takeReplayJpeg(a, text) {
  if (!a.jpeg_asked) a.jpeg = replayJpeg(a.replay, text) ?? a.jpeg;
  if (!a.dml_asked) a.dml = replayDml(a.replay, text) ?? a.dml;          // --dml the same way (its refusal: replayDmlRefusal)
  return replayJpegRefusal(a.replay, text, a.jpeg);
}
const strftime = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};
// After the terminal hung up, writes to stdout and stderr fail with EIO; they are dropped.
function quietStdio() {
  for (const s of [process.stdout, process.stderr]) s.on('error', () => {});
}
function say(line) {
  try { process.stdout.write(line + '\n'); } catch { /* EIO: the terminal is gone */ }
}
// An error nothing caught: its stack and notes (stackOf). text: that, or the lab worker's crash message's.
function report(text) {
  try { process.stderr.write(`${text}\n`); } catch { /* gone */ }
}

export async function main(argv) {
  let a;
  try { a = parsePlayArgs(argv); } catch (e) { return exitFor(PROG, e); }
  if (a.lens === 'list') {
    say(lensLines().join('\n'));
    return 0;
  }
  if (a.lens !== null) process.env.OM_EMU_LENS_MODEL = a.lens;
  ownBattery = process.env.OM_BATTERY;
  if (a.battery === 'none') delete process.env.OM_BATTERY; else if (a.battery !== null) process.env.OM_BATTERY = a.battery;
  const fw = await provision(PROG);     // the model's firmware on first use; nothing printed when it is there
  if (fw) return fw;
  // --patch (or --main): read, parsed and verified against the stock blocks here, before the server starts; the lab
  // worker applies the same patches (checked again) to its own blocks
  let patches = null, overlay = null;
  if (a.patch.length || a.main !== null) {
    try {
      patches = overlayPatches(a);
      overlay = patchedFirmware(patches);
    } catch (e) {
      if (!(e instanceof PatchRefused)) throw e;
      report(`${PROG}: ${a.main !== null ? '--main' : '--patch'} refused: ${e.message}`);
      return 1;
    }
  }
  // --sec-ready: the static pass here, against the stock image (src/lab/secready.mjs); the worker's labs watch
  // (env.secReady)
  let secReady = null;
  if (a.sec_ready) {
    try { secReady = startSecReady(overlay, loadImage()); } catch (e) {
      if (!(e instanceof ValueError)) throw e;
      report(`${PROG}: ${e.message}`);
      return 1;
    }
  }
  // --replay of a session that ran on patched firmware (its session.json's patch) without --patch: refused here too,
  // before the server starts (src/lab/player.mjs replayPatchRefusal, which the Player applies again); a file that
  // cannot be read is the Player's to report
  let replayText = null;
  if (a.replay) {
    try { replayText = fs.readFileSync(a.replay, 'utf8'); } catch { /* the Player's read raises it */ }
  }
  const whyJpeg = replayText === null ? null : takeReplayJpeg(a, replayText);      // (before the Player's own check of it)
  // a log of another model or firmware release, one without its first inputs, and a saved session under other options
  // (src/lab/sessionfile.mjs, the Player's too)
  const whyFile = replayText === null ? null : replayModelRefusal(a.replay, replayText) ?? replayFileRefusal(a.replay, replayText, a, lensOption({}));
  if (whyFile !== null) {
    report(`${PROG}: ${whyFile}`);
    return 1;
  }
  if (whyJpeg !== null) {
    report(`${PROG}: ${whyJpeg}`);
    return 1;
  }
  if (a.replay && !patches) {
    const why = replayText === null ? null : replayPatchRefusal(a.replay, replayText, null);
    if (why !== null) {
      report(`${PROG}: ${why}`);
      return 1;
    }
  }
  // and of a session whose session.json names another --time (replayTimeRefusal, which the Player applies again)
  const whyTime = replayText === null ? null : replayTimeRefusal(a.replay, replayText, a.time);
  if (whyTime !== null) {
    report(`${PROG}: ${whyTime}`);
    return 1;
  }
  // and of a session whose session.json names another control camapp (replayCamappRefusal, the Player's too)
  const whyCamapp = replayText === null ? null : replayCamappRefusal(a.replay, replayText, a.camapp);
  if (whyCamapp !== null) {
    report(`${PROG}: ${whyCamapp}`);
    return 1;
  }
  // and of a session whose session.json names another --c3d (replayC3dRefusal, the Player's too)
  const whyC3d = replayText === null ? null : replayC3dRefusal(a.replay, replayText, a.c3d);
  if (whyC3d !== null) {
    report(`${PROG}: ${whyC3d}`);
    return 1;
  }
  // and of a session whose session.json names another --lv-frames (replayLvFramesRefusal, the Player's too)
  const whyLvFrames = replayText === null ? null : replayLvFramesRefusal(a.replay, replayText, a.lv_frames);
  if (whyLvFrames !== null) {
    report(`${PROG}: ${whyLvFrames}`);
    return 1;
  }
  // and of a session whose session.json names another --dml (replayDmlRefusal, the Player's too)
  const whyDml = replayText === null ? null : replayDmlRefusal(a.replay, replayText, a.dml);
  if (whyDml !== null) {
    report(`${PROG}: ${whyDml}`);
    return 1;
  }
  // and of a session whose session.json names another --dsp; and --dsp model on a body or with a --cpu1, --cpu2 or --take that does not do
  const whyDsp = (replayText === null ? null : replayDspRefusal(a.replay, replayText, a.dsp)) ?? dspRefusal(a.dsp, a.cpu1, a.cpu2, a.take);
  if (whyDsp !== null) {
    report(`${PROG}: ${whyDsp}`);
    return 1;
  }
  // --c3d model on a body, with a --cpu1 or without a .BIN that does not do: the session would refuse it (PlaySession,
  // the lab worker's loadNandBin), after the server's start
  if (a.c3d === 'model') {
    const why = c3dRefusal(a.c3d, a.cpu1) ?? (await wholeNand(a)).why ?? null;
    if (why !== null) {
      report(`${PROG}: ${why}`);
      return 1;
    }
  }
  // and of a session whose session.json names another lens, or none (replayLensRefusal, the Player's too)
  const whyLens = replayText === null ? null : replayLensRefusal(a.replay, replayText, lensAsked({}));
  if (whyLens !== null) {
    report(`${PROG}: ${whyLens}`);
    return 1;
  }
  // and of one that names another battery, or none (replayBatteryRefusal, the Player's too)
  const whyBattery = replayText === null ? null : replayBatteryRefusal(a.replay, replayText, batteryAsked({}));
  if (whyBattery !== null) {
    report(`${PROG}: ${whyBattery}`);
    return 1;
  }
  // the user's pictures the log's scenes were: what the log says of them, and the files given for them, each of which
  // has to be one of the log's (by the file's digest, or by its pixels'); the lab worker keeps them
  const wanted = replayText === null ? [] : replayPhotos(a.replay, replayText), photos = [], photoLines = [];
  for (const f of a.scene_photo) {
    let p;
    try { p = readScenePhoto(f); } catch (e) { if (!(e instanceof RangeError)) throw e; report(`${PROG}: --scene-photo ${e.message}`); return 1; }
    const { sha256 } = photoDoc(p), same = wanted.find((x) => x.sha256 === sha256), w = same ?? wanted.find((x) => x.file_sha256 === p.file_sha256);
    if (!w) { report(`${PROG}: --scene-photo ${f}: not a picture of the log ${a.replay}${wanted.length ? '' : ', whose scene was no picture of the user\'s'}`); return 1; }
    photos.push(p);
    photoLines.push(`play: --replay: the scene's picture is ${f}${same ? '' : ' (decoded again here: its pixels can differ a little from the session\'s)'}`);
  }
  const without = wanted.filter((x) => !photos.some((p) => (x.file_sha256 && p.file_sha256 === x.file_sha256) || photoDoc(p).sha256 === x.sha256));
  for (const x of without) photoLines.push(`play: --replay: the scene was a picture of the user's own (${x.w} x ${x.h}, sha256 ${x.sha256.slice(0, 16)}), which the log does not hold: a grey card with a cross stands in its place${x.file_sha256 ? ' (--scene-photo FILE gives it)' : ''}`);
  // the camera's non-volatile state (S-NVRAM): kept by default in the model's file, --nvram / OM_EMU_NVRAM to choose,
  // checked here (a file of another model, or one that does not parse, is refused before the server starts); a
  // --replay's is its log's (the Player's: replayNvramRecord, in memory), never a file's
  // (patched firmware: the default file is the patched build's own, keyed by its main block's sha256)
  const build = overlay ? buildOf(overlay.summary) : null;
  // the card in the first slot likewise: a damaged one, or one of another size than OM_EMU_CARD_SIZE's, is refused here
  const kept = keptStart(a, { build });
  if (kept.refuse) {
    report(`${PROG}: ${kept.refuse}`);
    return 1;
  }
  const { nv, cd } = kept;
  let keptNow = kept.card;
  const cardNow = kept.card?.sectors ?? null;          // the kept card's capacity (startopts.mjs card_size)
  process.on('exit', () => kept.release());
  // --card-put: the local files read here, and put on a copy of the kept card in memory, so a refusal (no
  // kept card, a blank or missing card, a name the volume does not take, a full card) stops the start; the lab worker
  // puts the same files on the card it opens
  // (after a restart on the same model they are on the card since the first start, and what the camera wrote to them since stays:
  // restart below; they are read and put again only where that start did not save the card)
  let cardFiles = null;
  const cardPutDone = !!cd.file && process.env.OM_EMU_CARD_PUT_DONE === cd.file;
  delete process.env.OM_EMU_CARD_PUT_DONE;             // before the lab worker copies process.env
  if (a.card_put.length && !cardPutDone) {
    const file = cd.file;
    if (!file) {
      report(`${PROG}: --card-put needs the card kept in a file, OM_EMU_CARD=FILE or --card FILE (a card the firmware formatted: node emu/bin/card.mjs new FILE)`);
      return 1;
    }
    try {
      cardFiles = a.card_put.map((item) => {
        const at = item.indexOf('='), local = item.slice(at + 1);
        try { return { path: item.slice(0, at), bytes: readLocal(local) }; } catch (e) { throw new CardFsError(`${local}: cannot read it (${e.code ?? e.message})`); }
      });
      cardPut(keptNow, cardFiles);
    } catch (e) {
      if (e instanceof TypeError || e instanceof ReferenceError) throw e;     // a bug, not a refusal
      report(`${PROG}: --card-put refused: ${file}: ${e.message}`);
      return 1;
    }
  }
  keptNow = null;                  // the lab worker reads its own
  let replayNvram = null;          // the log's record, for the line and the session line (a malformed one is the Player's to report)
  if (replayText !== null) {
    try { replayNvram = replayNvramRecord(a.replay, replayText, (p) => fs.readFileSync(p, 'utf8')); } catch { /* the Player raises it */ }
    // and of one whose kept state was started with another start factor (A-BCUT; the Player's too)
    const whyFactor = replayStartFactorRefusal(a.replay, replayNvram, startFactorAsked({}));
    if (whyFactor !== null) {
      report(`${PROG}: ${whyFactor}`);
      return 1;
    }
  }
  quietStdio();
  if (a.evf_layout) say('play: --evf-layout is a no-op since M10B (an EVF start and every switch draw the EVF layout)');
  const out = a.out ?? path.join(OUT, strftime(new Date()));
  fs.mkdirSync(out, { recursive: true });
  const token = process.env.OM_EMU_PLAY_TOKEN || crypto.randomBytes(16).toString('base64url');    // a switch's: the page's
  delete process.env.OM_EMU_PLAY_TOKEN;                // before the lab worker copies process.env
  // the user's own command line, and what restarts have put over it (startopts.mjs startArgv; OM_EMU_PLAY_OVER: restart's)
  const { argv: ownArgv, over } = process.env.OM_EMU_PLAY_OVER ? JSON.parse(process.env.OM_EMU_PLAY_OVER) : { argv, over: {} };
  delete process.env.OM_EMU_PLAY_OVER;
  const flags = newFlags();
  const { port1, port2 } = new MessageChannel();
  const proxy = new PlayerProxy(a, flags, port1, { wall: wallClock });
  const holder = { port: 0 };
  const check = { token, get port() { return holder.port; }, noHost: a.x_mutant === 'no-host-check' };
  if (overlay) say(`play: patched firmware: ${patchLine(overlay.summary)}`);
  // the overlay's bytes where the boot does not load or is not shown to load (S-STALERAM's ranges), before the lab
  // starts (src/lab/patchaudit.mjs)
  const unloaded = overlay ? startUnloaded(overlay, a.loaded) : undefined;
  if (unloaded !== undefined) say(`play: patch audit: ${unloadedLine(unloaded)}`);
  if (secReady) say(`play: patch audit: ${secReadyLine(secReadyReport(secReady.static, null))}`);
  if (a.cpu_faults === 'strict') say('play: cpu-faults: strict (each CPU strictness fault stops the lab as before, no assumption taken; src/core/cpufaults.mjs)');
  if (a.time === 'lab') say('play: time: lab (the lab clock moves only by the lab\'s doorbells; machine-owned time, src/dev/sched.mjs, is the default)');
  else if (a.insn_ns !== null) say(`play: time: machine at ${a.insn_ns} ns per instruction of every core (--insn-ns; A-INSNTIME, A-CORETIME; src/dev/sched.mjs)`);
  if (cardFiles) say(`play: --card-put: ${cardFiles.map((f) => `${f.path} (${f.bytes.length} bytes)`).join(', ')} onto ${cd.file} before the first session`);
  if (cardPutDone) say(`play: --card-put: not again: the files were put on ${cd.file} at the first start`);
  const rom = overlay?.rom ?? loadImage();
  let switchTo = null, trying = null, lensTo = null, startTo = null;
  let stays = [nv.file, cd.file];                      // the kept files a restart on this model goes on with
  const pending = () => switchTo ?? trying ?? (lensTo !== null ? lensText(lensTo) : startTo !== null ? 'with other start options' : null);
  // POST /api/model: a reason to refuse, or null (the switch is taken: playapi queues the quit). A switch never
  // downloads or unpacks (the page has no view of the terminal's progress), and starts a new session in the chosen
  // model's default out directory, so --out (its session.json would be overwritten) and --replay (the log is the old
  // model's) refuse it, and so does --card-put (it would put the same files on the other model's card). A model the lab
  // does not load on, whose kept settings or card a start refuses, or whose body does not take the options this server was
  // started with, is refused before this session stops (labLoads).
  const onSwitch = async (code) => {
    if (pending() !== null) return `already switching to ${pending()}`;
    if (over['--patch']) return `a session with a patch cannot switch (it is for ${MODEL}'s blocks): take the patch out in the start options first`;
    if (patches) return `a session with ${a.main !== null ? '--main' : '--patch'} cannot switch (its patches are for ${MODEL}'s blocks): start ${PROG} --model ${code}`;
    if (a.out !== null || a.replay !== null) return `a session with ${a.out !== null ? '--out' : '--replay'} cannot switch: start ${PROG} --model ${code}`;
    if (a.card_put.length) return `a session with --card-put cannot switch (its files are for ${MODEL}'s card): start ${PROG} --model ${code}`;
    if (nv.custom) return `a session whose state is kept in ${nv.file} (${nv.source}) cannot switch (the file is ${MODEL}'s): start ${PROG} --model ${code}`;
    if (!blocksPresent(MODELS[code])) return `no firmware for ${code} (${MODELS[code].name}): run node emu/bin/fetch-fw.mjs --model ${code}`;
    trying = code;
    // (with what the page put over the command line, as far as the new body takes it: restart below)
    const why = await labLoads(code, parsePlayArgs(startArgv(ownArgv, overFor(over, MODELS[code]))));
    trying = null;
    if (why) return why;
    switchTo = code;
    return null;
  };
  // POST /api/lens: a reason to refuse, or null (the change is taken: playapi queues the quit). The lens model is the
  // lab worker's environment (OM_EMU_LENS_MODEL, src/lab/play.mjs lens_model_option), so a change restarts the server
  // on the same model with it, as a switch of model does ('': without it); --out and --replay refuse it (session.json
  // would be overwritten; the log's sessions ran with the lens they had), and so do patch files that are not there any
  // more or do not apply
  const onLens = (key) => {
    if (pending() !== null) return `already switching to ${pending()}`;
    if (a.out !== null || a.replay !== null) return `a session with ${a.out !== null ? '--out' : '--replay'} cannot change the lens: start ${PROG} --lens ${key || 'none'}`;
    // the restart reads the --patch or --main files again: what it would refuse is refused while this session runs
    if (patches) {
      try { patchedFirmware(overlayPatches(a)); } catch (e) {
        if (!(e instanceof PatchRefused)) throw e;
        return `a restart with the lens would refuse ${a.main !== null ? '--main' : '--patch'} now: ${e.message}`;
      }
    }
    lensTo = key;
    return null;
  };
  // GET and POST /api/start: the start options a restart on the same model changes (startopts.mjs), checked as a start
  // checks them before this session stops: the patch against the stock blocks, the kept settings and card with
  // keptStart, the card's size against the card in use too (its file may not have been written yet), and an option the lab
  // itself may refuse beside the session's others (startopts.mjs lab) in a process of its own. --out and --replay
  // refuse them as they refuse a lens. {bad}, {reason}, {same: true} for the session's own, or {} (taken)
  const own = { a, base: parsePlayArgs(ownArgv), nv, cd, patched: over['--patch'] ? path.basename(over['--patch']) : null };
  const startDoc = () => ({ started: STARTED, options: startOptions(own), refused: typeof process.execve !== 'function' ? 'this node cannot restart the play server (process.execve: not on Windows): stop it and start it with other options'
    : a.out !== null || a.replay !== null ? `a session with ${a.out !== null ? '--out' : '--replay'} keeps its start options: start ${PROG} again` : null });
  const onStart = async (body) => {
    if (pending() !== null) return { reason: `already switching to ${pending()}` };
    const { refused } = startDoc(), ch = startChange(body, own, over);
    if (ch.bad) return ch;
    if (refused !== null) return { reason: refused };
    if (ch.reason) return ch;
    if (!ch.changed.length) return { same: true };
    let file = null, sum = null;
    const no = (reason) => { if (file) fs.rmSync(file, { force: true }); return { reason }; };
    if (ch.text !== null) {
      try { file = patchFile(out, ch.text); } catch (e) {
        if (!e.syscall) throw e;
        return no(`the patch cannot be kept in ${out} (${e.code})`);
      }
      ch.over['--patch'] = file;
    }
    const next = parsePlayArgs(startArgv(ownArgv, ch.over)), size = startEnv(ch.over).OM_EMU_CARD_SIZE ?? process.env.OM_EMU_CARD_SIZE ?? '';
    // the patch, the new one or the session's own files, which the restart reads again as after a lens change; the build
    // it makes names the kept files
    if (next.patch.length || next.main !== null) {
      try { sum = buildOf(patchedFirmware(overlayPatches(next)).summary); } catch (e) {
        if (!(e instanceof PatchRefused)) throw e;
        return no(file ? `the patch is refused: ${e.message.replaceAll(file, 'the file')}` : `a restart would refuse ${next.main !== null ? '--main' : '--patch'} now: ${e.message}`);
      }
    }
    const k = keptStart(next, { build: sum, own: process.pid, size });
    if (k.refuse) return no(k.refuse);
    if (body.nvram && !k.nv.file) return no(k.nv.line.replace(/^play: /, ''));
    if (body.card && !k.cd.file) return no(k.cd.line.replace(/^play: /, ''));
    if (size && k.cd.file && k.cd.file === cd.file && cardSectors(size) !== cardNow) return no(`the kept card ${cd.file} is a card of ${cardNow / cardSectors(1)} GiB, and the size asked for is ${cardGiB(size)} GiB (keep no card, for a blank one of that size)`);
    if (a.card_put.length && k.cd.file !== cd.file) return no(`the session was started with --card-put, whose files are on ${cd.file}, and with that patch the card is ${k.cd.file}`);
    if (labAsked(ch.changed)) {
      trying = 'with other start options';
      const why = await labLoads(MODEL, next, { env: startEnv(ch.over), build: sum });
      trying = null;
      if (why) return no(why);
    }
    startTo = ch.over;
    stays = [k.nv.file, k.cd.file];
    return {};
  };
  // the options the lab worker's environment gives it (labworker.mjs, src/lab/play.mjs lens_option), for the page's
  // session line (GET /api/session): fixed for the process, set in the environment before the start. A lens asked for on
  // a body with its lens built in is not on it (lensAsked: null); the environment keeps it for a switch back
  const lensKey = lensAsked({}), lensModel = lensKey !== null ? lensOf(lensKey) : null;     // (an unknown key stops the start)
  const session = { host: 'node', lens: lensShown(process.env.OM_EMU_LENS), lens_model: lensModel?.key ?? null, lens_name: lensModel?.name ?? null, nvram: replayNvram ? `the log ${a.replay}` : nv.file,
    ...(process.env.OM_BATTERY !== undefined ? { battery: process.env.OM_BATTERY } : {}),
    card: cd.file, card_size: process.env.OM_EMU_CARD_SIZE ? cardGiB(process.env.OM_EMU_CARD_SIZE) : null,
    ...(overlay ? { patch: overlay.summary } : {}) };
  overlay = null;                      // the worker makes its own blocks (patches)
  const api = new PlayApi(proxy, { tables: Tables.of(rom), framePng: pngCache(), check, page: new Uint8Array(fs.readFileSync(PAGE)),
    assets: Object.fromEntries(Object.entries(ASSETS).map(([k, [f, t]]) => [k, [new Uint8Array(fs.readFileSync(f)), t]])),
    session, cardImage: jpegRgba, imagePng: pngRgba,     // the Card panel's pictures, decoded here on the main thread
    onPagetest: (body) => {            // <out>/pagetest.json: a write that fails is the request's error (host/server.mjs)
      try { fs.writeFileSync(path.join(out, 'pagetest.json'), JSON.stringify(body)); } catch (e) { throw new RuntimeError(e.message); }
    },
    startDoc, ...(typeof process.execve === 'function' ? { onSwitch, onLens, onStart } : {}) });       // execve: POSIX only
  proxy.api = api;
  let bug = null;
  const srv = createPlayServer(api, { onBug: (e) => { bug ??= e; } });
  await new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(a.port, '127.0.0.1', resolve); }).catch((e) => {
    report(`${PROG}: cannot listen on 127.0.0.1:${a.port}: ${e.message}`);
    process.exit(1);
  });
  holder.port = srv.address().port;
  const url = `http://127.0.0.1:${holder.port}/?t=${token}`;
  say(`play: ${url}`);
  say(a.replay === null ? nv.line : replayNvram ? `play: --replay: each session starts from the kept state its log records (S-NVRAM, in memory)${nv.envIgnored ? '; OM_EMU_NVRAM ignored' : ''}`
    : `play: --replay: the log kept no state, a blank camera at each start (S-SETSAVE)${nv.envIgnored ? '; OM_EMU_NVRAM ignored' : ''}`);
  if (cd.line) say(cd.line);
  else {                               // --replay: a blank card, said where the log or the user has another
    const k = replayText === null ? null : replayCardKept(a.replay, replayText, (p) => fs.readFileSync(p, 'utf8'));
    const cards = replayText === null ? null : replayCards(a.replay, replayText);     // (a saved session has only these)
    if (k) say(`play: --replay: a blank card at each start: the log's first session started with a kept card (${k.stored} sectors written), which the log does not hold, so what the sessions show of its pictures and file numbers differs`);
    if (cards?.note && (!k || cards.card2?.blank === false)) say(`play: --replay: ${cards.note}`);
    if (cards?.put) say(`play: --replay: ${cards.put}`);
    if (cd.envIgnored) say('play: --replay: OM_EMU_CARD ignored, a blank card at each start');
  }
  photoLines.forEach(say);
  say('Ctrl+C to quit');
  let worker = null, second = false;
  const probe = installMemProbe(process.env.OM_HOST_MEM, wallClock, { isolate: 'main' });   // OM_HOST_MEM: main isolate (worker sampled in host/labworker.mjs)
  const finish = (rc, { log = true, keep = [] } = {}) => {
    clearInterval(probe);                     // null (no OM_HOST_MEM): a no-op
    kept.release(keep);                       // but what a restart on this model goes on with: another player may have the others now
    proxy.stopped();
    srv.close();
    srv.closeIdleConnections();
    setTimeout(() => srv.closeAllConnections(), 1000).unref();
    port1.close();
    if (rc === 0 && log) say(`play: stopped; session log ${path.join(out, 'session.json')}`);
    process.exitCode = rc;
  };
  installSignals(flags, () => {        // a second signal: exit 130, no session.json
    if (second) return;
    second = true;
    worker?.terminate();
    finish(130, { log: false });
  });
  if (a.debug_api) installLabKill(flags);
  if (!a.no_browser) {             // the platform's opener
    const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
    try {
      const c = spawn(cmd, args, { stdio: 'ignore', detached: true });
      c.on('error', () => {});
      c.unref();
    } catch { /* no opener: the URL line is printed */ }
  }
  // a 16 MB stack (node's default is 4 MB): headroom for a request body that nests deeply, should a message of the lab
  // show part of it
  worker = new Worker(new URL('./labworker.mjs', import.meta.url), { workerData: { args: a, flags, port: port2, out, argv, patches, nvram: nv.file, card: cd.file, cardFiles, loaded: a.loaded, secReady, cpuFaults: a.cpu_faults, photos }, transferList: [port2],
    resourceLimits: { stackSizeMb: 16 } });
  worker.on('message', (m) => { if (m.type === 'say') say(m.text); else proxy.onMessage(m); });
  const ended = await new Promise((resolve) => {
    worker.on('error', (e) => resolve({ type: 'crash', stack: stackOf(e) }));
    worker.on('exit', () => resolve(proxy.ended ?? { type: 'crash', stack: 'Error: the lab worker exited without a result' }));
  });
  if (second) return 130;
  if (bug) report(stackOf(bug));
  if (ended.type === 'crash') {
    report(ended.stack);
    finish(1);
    return 1;
  }
  const again = (switchTo || lensTo !== null || startTo !== null) && !bug;
  finish(bug ? 1 : 0, { keep: again && !switchTo ? stays : [] });     // (execve is no exit, and the restart finds its own locks)
  if (again) {
    const code = switchTo ?? MODEL, to = switchTo ? overFor(over, MODELS[code]) : startTo ?? { ...over, ...(lensTo !== null ? { '--lens': lensTo || 'none' } : {}) };
    await restart(srv, ownArgv, code, { ...to, '--port': String(holder.port), '--no-browser': true }, token,
      switchTo ? `switching to ${code} (${MODELS[code].name})` : `restarting ${code} (${MODELS[code].name}) ${lensTo !== null ? lensText(lensTo) : 'with other start options'}`,
      cardPutDone || ended.card_put ? cd.file : null);
  }
  return process.exitCode;
}

// a patch overlay's build, which names its own kept settings and card: its main code block's sha256
const buildOf = (summary) => summary.blocks.find((b) => b.block === 'main' || b.block === 'image')?.sha256 ?? MODEL_INFO.rom_sha256;

// What a start of this process's model with play's options a keeps between runs: {nv, cd (nvramChoice's and
// cardChoice's), card (the kept card, read whole, or null), release(keep) (lets go of the holds on the two files, but
// on those of the list keep)}, or {refuse: why the start stops before its server}. The settings' file and the card are
// kept by default in the model's own files; --nvram / OM_EMU_NVRAM and --card / OM_EMU_CARD choose. Another player that
// runs with the same file has it (two would each save its own over the other's): the default then is a blank camera, or
// a blank card, for this one, and a file asked for is refused. own: null, or the process id of a player that asks
// before it restarts on this model (labLoads, onStart): nothing is held then. size: OM_EMU_CARD_SIZE's value ('': none)
export function keptStart(a, { build = null, own = null, size = process.env.OM_EMU_CARD_SIZE ?? '' } = {}) {
  const replay = (a.replay ?? null) !== null;
  const nv = nvramChoice({ arg: a.nvram, env: process.env.OM_EMU_NVRAM || null, model: MODEL, unsupported: nvramUnsupported(),
    scpuNative: process.env.OM_EMU_SCPU === 'native' && !!MODEL_INFO.scpu_lle, replay, build });
  if (nv.refuse) return { refuse: nv.refuse };
  const holds = [], release = (keep = []) => { for (const h of holds.splice(0)) if (keep.includes(h.file)) holds.push(h); else h.release?.(); };
  const hold = (file) => { const h = own === null ? holdCard(file) : cardHolder(file, own); if (h) holds.push({ ...h, file }); return h?.pid ? `${file} is in use by another player (process ${h.pid}, ${h.lock})` : null; };
  if (nv.file) {
    try {
      const by = hold(nv.file);
      if (by !== null) {
        if (nv.explicit) throw new Error(`S-NVRAM ${by}`);
        nv.line = `play: settings not kept: ${by}: a blank camera for this one (--nvram FILE for kept settings of its own)`;
        nv.file = null;
      } else fileNvram(nv.file).load();
    } catch (e) {
      release();
      return { refuse: `${/^S-NVRAM /.test(e.message) ? e.message : `S-NVRAM ${nv.file}: ${e.message}`} (--nvram off for a blank camera)` };
    }
  }
  const cd = cardChoice({ arg: a.card, env: process.env.OM_EMU_CARD || null, model: MODEL, native: !!STORAGE, replay, build });
  if (cd.refuse) { release(); return { refuse: cd.refuse }; }
  if (!cd.file) return { nv, cd, card: null, release };
  try {
    const by = hold(cd.file);
    if (by !== null) {
      if (cd.explicit) throw new Error(`the kept card ${by}`);
      cd.line = `play: card not kept: ${by}: a blank card for this one (--card FILE for a kept card of its own)`;
      cd.file = null;
    }
    const card = cd.file ? openKeptCard(cd.file, size ? { sectors: cardSectors(size) } : {}).open() : null;
    return { nv, cd, card, release };
  } catch (e) {
    release();
    if (e instanceof TypeError || e instanceof ReferenceError) throw e;     // a bug, not a refusal
    return { refuse: `${e.message} (--card off for a blank card, --card FILE for another)` };
  }
}

// Why a start of this process's model with play's options a would not come up, or null; own: the process id of the player
// that asks before it restarts on this model. What it keeps (keptStart), then what the lab worker would meet before a
// lab is made: the second slot's card, the Player's and the session's own refusals of an option this body does not take
// (--device evf, --hdmi on, OM_EMU_CARD2 and the others), which there end the worker or leave the page without a session
// more: what else the lab worker would give the session (labLoads: the whole NAND for --c3d model). build: the patched
// build's name for its kept files (buildOf), null without a patch
export function startRefusal(a, own, more = {}, build = null) {
  const { refuse, cd } = keptStart(a, { own, build });
  if (refuse) return refuse;
  try {
    const second = secondCard(process.env.OM_EMU_CARD2, process.env.OM_EMU_CARD2_SIZE, cd.file);
    second.card2?.open();
    new Player(a, { rom: loadImage(), createHash, ...second, ...scpuEnv(), ...more }).new_session();
  } catch (e) {
    if (e instanceof TypeError || e instanceof ReferenceError) throw e;     // a bug, not a refusal
    return e.message;
  }
  return null;
}

// The .BIN's whole NAND for --c3d model: {nand}, or {why} (no .BIN, or not the pinned one); {} for a session without it
export async function wholeNand(a) {
  if (a.c3d !== 'model' || c3dRefusal(a.c3d, a.cpu1) !== null) return {};
  try { return { nand: await loadNandBin({ any: true }) }; } catch (e) { return { why: `--c3d model: ${e.message}` }; }
}

// Whether a start on a model would come up: a child node imports this module and the worker's Player there as
// bin/play.mjs does (host/modelarg.mjs importLab), so a model that throws at import (src/fw/board.mjs: a board fact its family
// lacks) is refused while this session runs instead of killing the re-executed server; so is one that a start with
// these options would refuse (startRefusal). null, or the child's refusal. env: what the restart puts over this process's
// environment (startEnv: the card's size); build: startRefusal's. Both as the restart has them, or another start is tried
function labLoads(code, a, { env = {}, build = null } = {}) {
  const lab = (u) => `await importLab(${JSON.stringify(PROG)}, ${JSON.stringify(new URL(u, import.meta.url).href)})`;
  const src = `import { importLab } from ${JSON.stringify(new URL('./modelarg.mjs', import.meta.url).href)};` +
    `const { startRefusal, wholeNand } = ${lab('./playcli.mjs')};` +
    `const a = ${JSON.stringify({ ...a, nvram: a.nvram, card: a.card })}, whole = await wholeNand(a), refuse = whole.why ?? startRefusal(a, ${process.pid}, whole, ${JSON.stringify(build)}); if (refuse) { process.stderr.write(refuse.replaceAll('\\n', ' ')); process.exitCode = 1; }`;
  return new Promise((resolve) => {
    const c = spawn(process.execPath, ['--input-type=module', '-e', src], { env: { ...batteryEnv(process.env, a.battery === 'none' ? null : a.battery ?? ownBattery), ...env, OM_EMU_MODEL: code }, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => { err += d; });
    c.on('error', (e) => resolve(`${code}: ${e.message}`));
    c.on('close', (rc) => resolve(rc === 0 ? null : err.trim().split('\n').pop().replace(`${PROG}: `, '') || `${code}: the lab's import exited ${rc}`));
  });
}

// a lens change's lens as the messages name it
const lensText = (key) => (key ? `with the ${lensOf(key).name}` : 'with no lens asked for');

// The switch: once the server is closed and stdout flushed, this process becomes the same tool on the chosen model, with
// the user's own command line (argv) and what the page's changes put over it (over: startopts.mjs startArgv and
// startEnv; the last --model wins), on the same port. what: the line that says so.
// cardPut: the kept card's file, which has --card-put's files already (OM_EMU_CARD_PUT_DONE), or null.
async function restart(srv, argv, code, over, token, what, cardPut = null) {
  const closed = new Promise((resolve) => srv.once('close', resolve));     // finish() closed the listener just now
  srv.closeAllConnections();
  await closed;
  say(`play: ${what}`);
  await new Promise((resolve) => process.stdout.write('', resolve));
  process.execve(process.execPath, [process.execPath, ...process.execArgv, process.argv[1], ...startArgv(argv, over), '--model', code],
    { ...batteryEnv(process.env, ownBattery), ...startEnv(over), OM_EMU_PLAY_TOKEN: token, OM_EMU_PLAY_OVER: JSON.stringify({ argv, over }), ...(cardPut ? { OM_EMU_CARD_PUT_DONE: cardPut } : {}) });
}
