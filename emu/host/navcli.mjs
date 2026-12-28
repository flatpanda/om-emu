// The nav tool on node: its command line (--start and --blank exclude each other, --evf-layout needs --device evf), one
// stdout line per token, a PNG per step (--png each|end|none; the .ycc removed), session.json (JSON with a one-space
// indent), 'error: ...' on stderr and rc 1 for a FirmwareError or ValueError. Wall seconds print with two decimals
// per step and one for the whole run. --patch FILE (repeatable) runs the stock blocks with FILE's patches
// (src/fw/patch.mjs; a refusal is 'error: --patch refused: ...', rc 1, before the lab starts), --main FILE a whole
// patched main code block as the same overlay (checks/lib/env.mjs readMainFile; not with --patch): a 'patched: ...'
// line first, a 'patch audit: ...' line after the bring-up (src/lab/patchaudit.mjs), and session.json's patch the
// overlay's summary, its patch_audit the audit. --loaded auto|on|off: the loaded-ranges mode (S-STALERAM,
// src/lab/sim.mjs loadedRanges; auto, the default, on with --patch or --main on a body whose section loader the lab
// reads, a run in the unloaded ranges or those not shown loaded then an 'error: ...' line and rc 1). --sec-ready (with
// --patch or --main, on E143, E146 and E147; src/lab/secready.mjs): the static section-order pass in a 'patch audit:
// sec-ready: ...' line before the lab and in the audit, the run-time watch's records in a 'sec-ready: ...' line at the
// end and in session.json's patch_audit.sec_ready. Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';
import { MODEL } from '../src/fw/model.mjs';
import { REPO, loadImage, loadBlock, loadRomTail, createHash, exitFor, overlayPatches, patchedFirmware, envMachine, strictEnv } from '../checks/lib/env.mjs';
import { PatchRefused, patchLine } from '../src/fw/patch.mjs';
import { patchAudit, auditLine, startUnloaded, unloadedLine, startSecReady } from '../src/lab/patchaudit.mjs';
import { secReadyLine, secReadyReport } from '../src/lab/secready.mjs';
import { parseArgs, intValue } from '../checks/lib/args.mjs';
import { write_outputs, jsonText } from '../checks/lib/png.mjs';
import { isValueError } from '../checks/lib/errors.mjs';
import * as N from '../src/lab/nav.mjs';
import { FirmwareError, ValueError } from '../src/lab/errors.mjs';
import { show } from '../src/util/show.mjs';
import { decimalInt } from '../src/util/parse.mjs';
import { installChildTrace } from '../checks/lib/childtrace.mjs';
import { provision } from './firmware.mjs';
import { STAND_INS } from '../src/lab/playui.mjs';
import { K3 } from '../src/lab/display.mjs';

export const PROG = 'nav.mjs';
const OUT = path.join(REPO, 'emu/out/nav', MODEL);
// The stand-in texts for the keys main() records (m8_inputs)
const M8_TEXTS = {
  "H-BOOTTIME": "time mode: 0x5003121c, 0x500642dd and 0x50058959 run natively in boot order at display start, in place of H-TIMER (the init task that calls them at 0x5002ccd7/0x5002cd7b/0x5002cd82 is replaced by the lab task)",
  "H-DEFER": "time mode: task 16's init 0x5005304d runs natively after the boot steps and its entry 0x500530f7 may start; its caller 0x500248e2 in the boot function 0x500248b4 is not traced",
  "ELAPSE": "time mode: the lab task waits while lab time runs to a target (RUN_TO_EVENT); the timers' IRQs are accepted wherever PSW allows; inside display steps OlyTaSS (A10) moves the clock without servicing them (overruns counted)",
  "H-TIMER": "M8: the software-timer boot step 0x50058959 (called at 0x5002cd82) runs natively in display start; the hardware-timer init 0x500642dd (0x5002cd7b) does not: table pointer 0xa32ca47c = 0 and the low-RAM u16 at 6 * ch + 2 = 0 for ch 16..31 are asserted, so 0x50064323/0x50064352/0x5006437d return 0x5201/0x5202/0 without touching hardware; 0x50064478/0x5006449b/0x500644fa raise if reached",
  "store-first": "M8 option (--store-first): the store init runs after display task init and before the first DISPLAY OPEN (boot order, settings spec section 4); the default keeps M6's order",
  "S-TAKEOVER": "M8, evf_layout, and on a body other than E143 the EVF's connect (H-GUICONNECT, src/lab/nav.mjs gui_takeover): 0x50ab6299(9, 2) natively after GUI creation, the value API 70405 writes at 0x50ae0048 (boot take-over 0x501e6adb); module 9 may then be read (0x50ab5780) only by ChangeOutline (returns 0x50abcfd7, 0x50abcfe2); the camera's state at menu time is not known",
  "H-CONNECT": "M8, evf_layout only: sendEvent(0x83, 7) in POWER_ON, then settle: GUI message 0x9601, lOutput 7, the INTERNAL_EVF row of the sender 0x5105053c (its EVF row is lOutput 3); which row the camera takes is not traced",
  "H-RESEND": "M8 (the SWITCH token): 0x503e52c7(kind 1 TFT / 32 EVF, {1, 1, 1}) natively, the request openDevice 0x50d83338 makes after its open (0x50d8350d..0x50d83535); openDevice's caller is not traced",
  "H-UPDATE": "M8 (the SWITCH token): the GUI's re-display wrapper 0x510bd84b (gpiUpdateDisplay(1)) from the lab task after the switch; which code updates the display after a switch on the camera is not traced",
  "S-DISPSYNC": "(nav, the lab's own creation of the GUI: a body whose GUI asks for the application's display sync at its start: E137, E142, E140, E125, E130, E133, E145, E129, E132 and the E118 family) the GUI's synced display requests (type 3; E120's record form type 5) leave the device's buffers pending until an image sync only the application's stopRecView sends, so nav's frames stayed the start's (X; docs/model-survey.md findings 160, 162). The session observes the request from before the GUI's creation and, at the bring-up's end and each step's end, releases each device with such a request as play's S-DISPSYNC does (src/lab/dispsync.mjs, src/lab/camapp.mjs): both panels' sync words cleared through the application's setter, then the image sync of the fact's kind (src/fw/facts.mjs displaySync). The camera releases it with the image's next update, which nav does not run (I)",
  "S-MODACK": "(a body whose API target table names module queues E143's has no counterpart of, src/fw/facts.mjs moreModuleQueues: E129, E132, E134 and E145) a synchronous send to one of those queues, whose tasks do not run in the lab, returns E_OK with nothing written back, as a play session's S-MODACK answers it (src/lab/menu.mjs _sync_send; E132's menu open asks CATEGORY_MAIN)",
};
export const ACTIONS = [
  { name: 'script', positional: true },
  { opt: '--lang', type: 'str', default: 'en' },
  { opt: '--device', type: 'str', choices: ['tft', 'evf'], default: 'tft' },
  { opt: '--u1', type: 'str', choices: ['refuse', 'skip', 'write'], default: 'skip' },
  { opt: '--start', type: 'str' },                        // default 7,1,1; not with --blank
  { opt: '--blank', type: 'flag', default: false },
  { opt: '--seed', type: 'path', default: null },
  { opt: '--png', type: 'str', choices: ['each', 'end', 'none'], default: 'each' },
  { opt: '--clock', type: 'int', default: null },
  { opt: '--no-open', type: 'flag', default: false },
  { opt: '--store-first', type: 'flag', default: false },
  { opt: '--evf-layout', type: 'flag', default: false },
  { opt: '--a15', type: 'flag', default: false },
  { opt: '--time', type: 'flag', default: false },          // time mode; the default without --time or --no-time: N.NAV_TIME_DEFAULT
  { opt: '--no-time', type: 'flag', default: false },
  { opt: '--out', type: 'path', default: null },
  { opt: '--tag', type: 'str', default: 'nav' },
  { opt: '--patch', type: 'path', repeat: true, metavar: 'FILE' },
  { opt: '--main', type: 'path', metavar: 'FILE' },
  { opt: '--loaded', type: 'str', choices: ['auto', 'on', 'off'], default: 'auto' },
  { opt: '--sec-ready', type: 'flag', default: false },
];
const say = (line) => process.stdout.write(line + '\n');
// --seed FILE: a JSON object of setting id: value, both integers (an id as its decimal key), seeded in ascending id
// order (a JSON object's integer keys come in that order)
function readSeed(file) {
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new ValueError(`--seed ${file}: ${e.message}`); }
  const seed = new Map();
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) throw new ValueError(`--seed ${file}: not a JSON object`);
  for (const k of Object.keys(doc)) {
    const id = intValue(k), v = typeof doc[k] === 'number' ? doc[k] : intValue(String(doc[k]));
    if (id === null || !Number.isSafeInteger(v)) throw new ValueError(`--seed ${file}: ${JSON.stringify(k)}: ${String(doc[k])}: an integer id and value`);
    seed.set(id, v);
  }
  return seed;
}
const pad = (s, n) => (s.length >= n ? s : s + ' '.repeat(n - s.length));
const words = (s) => s.split(/\s+/).filter(Boolean);
const cmpTuple = (a, b) => { for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };

export async function main(argv) {
  let a;
  try { a = parseArgs(PROG, argv, ACTIONS); } catch (e) { return exitFor(PROG, e); }
  const fw = await provision(PROG, { make: false });      // no fetch here: a model without its blocks is refused
  if (fw) return fw;
  try { return run(a); } catch (e) {
    return exitFor(PROG, e);                 // a usage error exits 2, an uncaught error prints its stack, rc 1
  }
}

function run(a) {
  if (a.blank && a.start !== undefined) a.error('--start and --blank exclude each other');
  if (a.time && a.no_time) a.error('--time and --no-time exclude each other');
  // time mode: --time on, --no-time off, else nav's default (src/lab/nav.mjs NAV_TIME_DEFAULT: on but on E143)
  a.time = a.time ? true : a.no_time ? false : N.NAV_TIME_DEFAULT;
  const start = a.blank ? null : (a.start ?? '7,1,1').split(',').map(decimalInt);
  if (start !== null && (start.length !== 3 || start.includes(null))) a.error('--start: three integers T,P,C');
  const seed = a.seed ? readSeed(a.seed) : new Map();    // in the file's order
  if (a.main !== undefined && a.patch.length) a.error('--main and --patch exclude each other (--main is the whole change to the main code block)');
  let fw = null;
  if (a.patch.length || a.main !== undefined) {
    try { fw = patchedFirmware(overlayPatches(a)); } catch (e) {
      if (!(e instanceof PatchRefused)) throw e;
      process.stderr.write(`error: ${a.main !== undefined ? '--main' : '--patch'} refused: ${e.message}\n`);
      return 1;
    }
    say(`patched: ${patchLine(fw.summary)}`);
    // the overlay's bytes the boot does not load or is not shown to load, before the lab
    const unloaded = startUnloaded(fw, a.loaded);
    if (unloaded !== undefined) say(`patch audit: ${unloadedLine(unloaded)}`);
  }
  let secReady = null;
  if (a.sec_ready) {
    try { secReady = startSecReady(fw, loadImage()); } catch (e) {
      if (!(e instanceof ValueError)) throw e;
      process.stderr.write(`error: ${e.message}\n`);
      return 1;
    }
    say(`patch audit: ${secReadyLine(secReadyReport(secReady.static, null))}`);
  }
  const out = a.out ?? path.join(OUT, a.tag);
  fs.mkdirSync(out, { recursive: true });
  const doc = { script: a.script, lang: a.lang, device: a.device, u1: a.u1, start, seed, clock: a.clock,
    nav_pri: N.NAV_PRI, budgets: { post: N.POST_HOOKS, step: N.STEP_HOOKS, storm: N.STORM, wait_storm_per_ms: N.WAIT_STORM_PER_MS, wait_hooks_per_ms: N.WAIT_HOOKS_PER_MS },
    steps: [], ...(fw ? { patch: fw.summary } : {}) };
  const t0 = performance.now();
  let rc = 0;
  if (a.evf_layout && a.device !== 'evf') a.error('--evf-layout needs --device evf');
  if (a.evf_layout && words(a.script).some((t) => t.startsWith('SWITCH'))) a.error('SWITCH with --evf-layout is not defined');
  // OM_CHILD_TRACE (golden traces of child labs, checks/lib/childtrace.mjs): every lab of this process traced, written at exit
  const trace = installChildTrace({ argv: process.argv.slice(2), install: false });
  if (trace) process.on('exit', (code) => trace.finish(code));
  // machine: OM_MACHINE's options, as for the checks (time=lab: the lab clock alone; machine time is the default)
  const env = { rom: fw?.rom ?? loadImage(), resBlock: fw?.resBlock ?? loadBlock(), romTail: loadRomTail(), createHash, machine: envMachine(), ...(trace?.fields ?? {}),
    ...(fw ? { patch: fw.summary, patchRanges: fw.changed, stockRom: loadImage() } : {}), loaded: a.loaded, ...(secReady ? { secReady } : {}), ...strictEnv(),
    writeOutputs: (lab, name, device, comp, dump, dir) => write_outputs(lab, name, device, comp, dump, dir) };
  const nav = new N.NavSession(env, { lang: a.lang, device: a.device, u1: a.u1, start, seed, open_menu: false, out, tag: a.tag,
    store_first: a.store_first, evf_layout: a.evf_layout, a15: a.a15, time: a.time });
  let tokens = words(a.script);
  try {
    nav.enter();
    try {
      const lab = nav.lab;
      doc.bring_up_seconds = nav.bringup_seconds;
      const audit = patchAudit(lab);
      if (audit) {
        say(`patch audit: ${auditLine(audit)}`);
        doc.patch_audit = audit;
      }
      const store = {};
      for (const [k, v] of Object.entries(lab.store_log)) if (k !== 'cflush') store[k] = v;
      store.cflush = {};
      for (const [k, v] of lab.store_log.cflush) store.cflush['0x' + (k >>> 0).toString(16).padStart(8, '0')] = v;
      doc.store = store;
      if (a.clock !== null) nav.clock(a.clock);
      if (!a.no_open) tokens = ['OPEN', ...tokens];
      for (let n = 0; n < tokens.length; n++) {
        const tok = tokens[n];
        const rec = nav.step(tok);
        if (a.png === 'each' || (a.png === 'end' && n === tokens.length - 1)) {
          const png = nav.screenshot(nav.device, path.join(out, `${String(rec.n).padStart(2, '0')}-${tok.replaceAll(':', '_').replaceAll('=', '_')}`));
          fs.rmSync(png.replace(/\.png$/, '.ycc'), { force: true });
          rec.png = png;
        }
        const st = rec.state, mn = st.menu ?? {};
        const g = (k) => String(mn[k] ?? null);
        // the tab: the menu tables' id (ListMenu), else the tab column's place '#n' (the Menu_Viewer's record, which
        // holds no id of the menu tables; src/lab/nav.mjs decode_viewer)
        const tab = mn.tab_id ?? (mn.tab_index === undefined || mn.tab_index === null ? null : `#${mn.tab_index}`);
        const writes = show(rec.writes.map((w) => [w.id, w.d1, w.a1, w.ret]));
        say(`${String(rec.n).padStart(2, '0')} ${pad(tok, 10)} ${rec.state_before.slice(0, 6)} -> ${st.gui} ${st.gui_name}: panel ` +
          `${st.panel} tab ${tab}${mn.sub_tab === undefined || mn.sub_tab === null ? '' : ` sub #${mn.sub_tab}`} page ${g('page')}/${g('pages')} row ${g('cursor_row')}; writes ${writes}; ` +
          `${rec.engine_commands} engine cmds, hooks ${show(rec.hooks)}, ${rec.seconds.toFixed(2)} s` + (rec.png ? `; ${rec.png}` : ''));
      }
      const hits = lab.stub_hits.entries().filter(([[ph]]) => ['store', 'persist', 'menu', 'bring-up'].includes(ph)).sort((x, y) => cmpTuple(x[0], y[0]));
      doc.stand_ins = {};
      for (const [[, n, w], v] of hits) doc.stand_ins[`${n} (${w})`] = v;
      // the bring-up's body steps (src/lab/menu.mjs power_start and gui_sleep, src/lab/nav.mjs gui_connect; their
      // texts the play session's, src/lab/playui.mjs STAND_INS), nav's S-DISPSYNC releases (dispsync_release) and
      // S-MODACK's synchronous sends where they ran
      const ps = lab.power_started;
      const body = [...(ps?.dpc ? ['H-DPCINIT', 'A-DPC-1'] : []), ...(ps?.sio ? ['H-SIOMAP', 'S-SIOIIC', 'A-SIOIIC-1', ...ps.sio.labels] : []),
        ...(ps ? ['H-PWRTASK'] : []), ...(lab.gui_sleep_ms ? ['H-GUISLEEP'] : []), ...(nav.gui_connected ? ['H-GUICONNECT', ...(nav.gui_connected.takeover ? ['S-TAKEOVER'] : []), ...(lab.brackets && lab.assumptions_in_use.has('A15') ? ['A15'] : [])] : []),
        ...(nav.dispsync_released.length ? ['S-DISPSYNC'] : []), ...(nav.gui_rests.length ? ['H-CHAINREST'] : []),
        ...(lab.modack_sends.length ? ['S-MODACK'] : [])];
      const used = [...(a.time ? ['H-BOOTTIME', 'H-DEFER', 'ELAPSE'] : ['H-TIMER']), ...(a.store_first ? ['store-first'] : []),
        ...(a.evf_layout ? ['S-TAKEOVER', 'H-CONNECT'] : []), ...(tokens.some((t) => t.startsWith('SWITCH')) ? [...(K3 ? [] : ['H-RESEND']), 'H-UPDATE'] : []), ...body];
      doc.m8_inputs = {};
      for (const k of used) doc.m8_inputs[k] = M8_TEXTS[k] ?? STAND_INS[k];
      doc.h_timer = lab.timer_log;
      if (a.time) {
        const timer = {};
        for (const [n, c] of lab.timer.running()) timer[n] = { expiries: c.expiries, overruns: c.overruns };
        doc.time = { boot: lab.time_log_boot, lab_time: lab.lab_time(), timer };
      } else doc.time = null;
      doc.b2 = lab.takeover_log;
      // the tasks the patch made that started (H-PATCHTASK, src/lab/kernel.mjs)
      if (doc.patch_audit) doc.patch_audit.tasks = lab.lt.patch_tasks.map((t) => '0x' + t.toString(16).padStart(8, '0'));
      if (doc.patch_audit?.sec_ready) say(secReadyLine(doc.patch_audit.sec_ready));
    } finally { nav.close(); }
  } catch (e) {
    if (!(e instanceof FirmwareError || isValueError(e))) throw e;
    doc.error = [...e.message].slice(0, 3000).join('');
    process.stderr.write(`error: ${[...e.message].slice(0, 2000).join('')}\n`);
    rc = 1;
  }
  doc.steps = nav.steps;
  doc.seconds = Math.round((performance.now() - t0) / 100) / 10;
  const file = path.join(out, 'session.json');
  fs.writeFileSync(file, jsonText(doc, 1));
  say(`${file} (${doc.seconds.toFixed(1)} s)`);
  return rc;
}
