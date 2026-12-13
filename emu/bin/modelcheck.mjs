#!/usr/bin/env node
// The ported models' smoke test: for each model whose firmware is unpacked (src/fw/models.mjs), update its address
// table in src/fw/ports.mjs (bin/port.mjs) and run, in a child on emu/ with OM_EMU_MODEL, a play session on the TFT
// and one on the EVF (a body with one: MODELS panels.evf) through the path every model must take: start, S1, S2 (a
// picture on the card), PLAY (single-frame playback), INFO, PLAY (back to shooting), then on E148 the Super Control
// Panel (OK, OK to its Picture Mode direct screen, MENU, MENU back to shooting: the panel's post to CPU 2 must find its
// ring), then the menu (MENU_PATH: MENU, DOWN, MENU; on the EVF after its last step, MENU_EVF_XFAIL's bodies expected to
// fail). Each step's GUI state (by its name in the model's own state table: the numbers differ, E143's playback is
// 0x508, the E144 family's 0x608) and card count is checked, after S2 a composite of more than one value (the shooting
// screen back after the rec view: the GUIs of the E118 family, E142, E140, E130, E133, E145, E129 and E132 draw none
// until the through image's start, src/lab/camapp.mjs S-RELSEQ), and after S1 the screen's remaining-shots count (the
// count probe below); exit 1 on any failure. The EVF stops after S2 but on EVF_PLAY's bodies. A body whose start
// waits at a prompt S1 does not answer (START_PROMPT: E145's date and time setting) takes the prompt's key after the
// start. The menu's steps are
// judged by what they change: MENU must leave the shooting screen's state for another and change the frame (the menu
// drawn), DOWN keep that state and change the frame (the cursor or the tab moved), the second MENU bring back the
// shooting screen's state.
// The count probe, after S1: three windows of WINDOW frames WINDOW_NS apart, at S-CARD's count, at PROBE_SHOTS and at
// the count again, each after PROBE_NS of idle. A pixel is the count's where it holds one value through the first
// window and another through the second (a pixel that changes within a window, as E146's blinking ISO item, X, is
// not); the screen shows the count the application asks S-CARD for where there is such a pixel and each of them is
// back to its first value through the third window. A "Card Full" warning, a count the screen does not draw and a
// count from another source than S-CARD's query leave no such pixel (X: E142 before the shots-query rule, E144). The
// box of the count's pixels is reported. On a body whose card's file system runs natively (src/fw/models.mjs card_fs)
// the query is the firmware's, which counts from the card: the probe answers it at PROBE_SHOTS for its second window
// with a hook of its own, removed for the third; and the card check follows the path: the card mounted, the shots the
// query answered before the probe from the card, and each picture's file found again on the card with its size by the
// independent reader refs/volume.mjs picks (refs/fat.mjs or refs/exfat.mjs, whichever file system the firmware
// formatted; an exFAT volume must also pass the reader's consistency check). --card-size GiB puts a blank card of that
// capacity in the slot in place of the default 8 GiB SDHC one (src/lab/sdcard.mjs cardSectors: above 32 an SDXC card),
// and the line says which file system the body's firmware gave it. A body whose application asks for the count only
// when its shooting screen is drawn again (PROBE_REDRAW) has the screen redrawn before each window by a key that
// cycles it back to the view it had, as a user would. A body in PROBE_XFAIL is expected to fail the probe, strictly:
// its failure is printed and does not count, its pass does, so a fix forces the table's update.
// --patch FILE (repeatable) or --main FILE runs the path on patched firmware: the one MODEL named (another number of
// models is refused), the overlay made and checked as bin/play.mjs makes it (checks/lib/env.mjs; a refusal fails the
// run before any step), its line printed first, its audit after each device's line (src/lab/patchaudit.mjs); implies
// --no-port (src/fw/ports.mjs stays the stock blocks' tables). The tables above are the stock firmware's.
//   node emu/bin/modelcheck.mjs [MODEL ...] [--no-port] [--card-size GiB] [--patch FILE... | --main FILE]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { SdCard, cardSectors } from '../src/lab/sdcard.mjs';
import { patchLine } from '../src/fw/patch.mjs';
import { auditLine } from '../src/lab/patchaudit.mjs';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const args = process.argv.slice(2);
// the options with a value: --card-size GiB, --patch FILE (repeatable), --main FILE
const valued = new Set(), values = { '--card-size': [], '--patch': [], '--main': [] };
args.forEach((a, i) => {
  if (!(a in values) || valued.has(i)) return;
  if (!(i + 1 < args.length)) { console.error(`modelcheck: ${a} needs ${a === '--card-size' ? 'a size in GiB' : 'a FILE'}`); process.exit(2); }
  values[a].push(args[i + 1]);
  valued.add(i + 1);
});
// the card's capacity in sectors (null: the default card), checked here so that a size the card model refuses stops
// the run before any child
let SECTORS = null, SDXC = false;
if (values['--card-size'].length) {
  try {
    SECTORS = cardSectors(values['--card-size'].at(-1));
    SDXC = new SdCard({ sectors: SECTORS }).kind === 'SDXC';
  } catch (e) { console.error(`modelcheck: --card-size: ${e.message}`); process.exit(2); }
}
const unknown = args.filter((a, i) => a.startsWith('--') && !valued.has(i) && a !== '--no-port' && !(a in values));
if (unknown.length) { console.error(`modelcheck: unknown option ${unknown[0]} (--no-port, --card-size GiB, --patch FILE, --main FILE)`); process.exit(2); }
const want = args.filter((a, i) => !a.startsWith('--') && !valued.has(i));
// --patch / --main: the overlay the child makes (checks/lib/env.mjs overlayPatches), on the one model named
const OVERLAY = values['--patch'].length || values['--main'].length
  ? { patch: values['--patch'].map((f) => path.resolve(f)), main: values['--main'].length ? path.resolve(values['--main'].at(-1)) : null } : null;
if (OVERLAY && OVERLAY.patch.length && OVERLAY.main) { console.error('modelcheck: --main and --patch exclude each other'); process.exit(2); }
if (OVERLAY && want.length !== 1) { console.error(`modelcheck: ${OVERLAY.main ? '--main' : '--patch'} runs on one model, named (an overlay is for one model's blocks): ${want.length} given`); process.exit(2); }
const badModel = want.find((k) => !Object.hasOwn(MODELS, k));
if (badModel) { console.error(`modelcheck: unknown model ${badModel}`); process.exit(2); }
const noPort = args.includes('--no-port') || OVERLAY !== null;
// The reference body, E143: every other body's table is ported from its addresses (bin/port.mjs, which refuses it), so
// it has no port step here and no `checked` flag, and the default set leaves it out. Its sessions are checked by
// golden and bin/test.mjs (the play path's INFO in test/test_playinfo.mjs, test/test_hist.mjs histInfoSession and
// test/test_camapp.mjs playNativeSession, the menu and the card in their own tests). Named, it runs the path like any
// body, its port step skipped, with its known refusals held strictly (FRAME_XFAIL; docs/hle-gaps/4.2.md 4.2.9; its
// MENU_EVF_XFAIL entry is gone since its default is camapp 3, docs/hle-gaps/4.1.md 4.1.43)
const REFERENCE = 'E143';
const models = (want.length ? want : Object.keys(MODELS).filter((k) => k !== REFERENCE && MODELS[k].checked))
  .filter((k) => fs.existsSync(path.join(REPO, romPath(MODELS[k]))));

// [key, GUI state name after it, card images after it]
const PATH = [['start', null, 0], ['s1', null, 0], ['s2', null, 1], ['play', 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', 1],
  ['info', 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL', 1], ['play', null, 1]];
// the menu after the path: [key, null (no state name), card images, what the step must do (see the head)]
const MENU_PATH = [['menu', null, 1, 'open'], ['down', null, 1, 'move'], ['menu', null, 1, 'close']];
// The bodies whose Super Control Panel the TFT path opens and closes once, after the last PLAY has returned to the
// shooting screen and before the menu: model -> the state names its keys must reach, in order (SCP_KEYS). The panel
// posts 0x60acb193 to CPU 2 through the descriptor table whose target row is 16 bytes per CPU (E148's 3: 48,
// src/lab/play.mjs ipi_desc); its first item is Picture Mode on E148, so the second OK reaches the direct screen. MENU
// from the panel opens the menu, and MENU there returns to shooting.
const SCP_KEYS = ['ok', 'ok', 'menu', 'menu'];
const SCP = {
  E148: ['SS_MENU_LV/ID_ST_MENU_DTL_SCP', 'SS_MENU_LV/ID_ST_DIRECT_PICTUREMODE_ART', 'SS_MENU/ID_ST_MENU', 'SS_COMMON/ID_ST_CA_REQ_DISP'],
};
// the bodies whose menu is known not to run on the EVF: model -> [what the step's error must hold, the reason], held
// strictly as PROBE_XFAIL. None now. E143, E146 and E147 were in it while their runs were control camapp 1's: the
// menu's composite has the EVF's dimmed planes, OSD1-3 at PLANC 0xb2 (level 89 from OlyHfwOpeBGrCtl's DISPLAY cmd 30
// mode 2, the firmware's own dim), whose blend is not known (docs/om1-vsc-spec.md section 9 item 12), so the evidence
// rule refused it (PLANC_UNOBSERVED). Their defaults are control camapp 3 (E143's since 4.3.30, E146's and E147's
// since 4.1.41), under which the opt-in A-EVFLEVEL-1 is on for the EVF and draws level 89, the EVF level table's entry
// 9 (docs/hle-gaps/4.3.md 4.3.29). The dim is still written at the same step (X: OSD1-3 PLANC 0xca, level 101, before
// MENU, 0xb2 from MENU on, on the camapp 1 and camapp 3 runs alike; under camapp 3 each of those composites counted as
// A-EVFLEVEL-1's), so the menu's EVF passes on that assumption, not on a blend read (docs/hle-gaps/4.1.md 4.1.43).
// E122 and E120 were in it until the kind-3 VSC's line compare (docs/model-survey.md finding 70): before, their press
// at MENU on the EVF ran to the hook-stop limit
const MENU_EVF_XFAIL = {};
// the bodies whose composite is known to be refused from a step of the path on: model -> {device: {from, the first
// step's key; kind, the error's kind; range [lo, hi], the VSC offsets every error of the refusal must lie in; reason,
// where given, the harness guard's reason every error must carry (src/lab/display.mjs IMG_EDGE_REASONS); why}},
// held strictly as PROBE_XFAIL: from that step on each frame must be refused with errors of that kind in that range
// alone (a frame drawn, or refused for another register, fails the run). Those steps' GUI states and card counts are
// checked as on any body, the menu's steps by their states (open: another state than the shooting screen's; move:
// the menu's state kept; close: the shooting screen's back), their frames' digests not. E143: INFO's detail view
// writes the highlight unit's window HIAREA1-3 (0x48c..0x494; 0x501e1c14, 0x501e1c47, 0x501e1c51, D), which the
// reference's compositor refuses as A13's never-written class; the window stays written, so every frame after it is
// refused too (X: 0x00620384, 0x00080258, 0x00000008 on the TFT; HIAREA1 0x00300640 on the EVF, whose playback the
// path runs since 4.1.44). The ported bodies leave the block unapplied (A21,
// src/fw/models.mjs VSC_UNAPPLIED, I); E143 does not take that assumption (docs/hle-gaps/4.2.md 4.2.7, 4.2.9).
// E146 and E147 (their default, control camapp 3 with the play module native): INFO's detail view asks the image
// library for a 474 x 316 decode of the 1620 x 1080 picture, whose ratios (3504, 3507) take the pipeline block's
// pre-reduction, a unit the lab does not model, so S-PLAYDEC answers the request and writes no pixel
// (src/lab/playmod.mjs). DISPLAY cmd 5 then latches the TFT's IMG1 on that destination, the through image's second
// bank 0x9a43e000, which no decode wrote, and the harness guard refuses the plane (IMG_EDGE_UNKNOWN at IMG1's 0x4f0,
// reason 1). IMG1 stays latched there after PLAY back to shooting and through the menu (X: DMASADR 0x09a43e00 at each
// of those steps, and no attach or decode recorded for that bank). E143 latches the same (X) but its
// composite is refused first by HIAREA above, and the guard runs only on a composite the VSC model drew
// (display.mjs _compose). Under control camapp 1 S-PLAYVIEW draws the views without IMG1 (X: DMASADR never written)
// (docs/hle-gaps/4.1.md 4.1.43)
const PLAYDEC_EDGE = { tft: { from: 'info', kind: 'IMG_EDGE_UNKNOWN', range: [0x4f0, 0x4f0], reason: 1,
  why: 'INFO\'s detail view decode takes the pipeline block\'s pre-reduction, which S-PLAYDEC stands in for without a pixel; IMG1 is latched on that destination from then on, which no decode wrote' } };
const FRAME_XFAIL = {
  E143: { tft: { from: 'info', kind: 'FEATURE_UNOBSERVED', range: [0x48c, 0x494],
    why: 'INFO\'s detail view writes HIAREA1-3 (the highlight unit\'s window), A13\'s never-written class on the reference\'s compositor; the window stays written after it' },
    evf: { from: 'info', kind: 'FEATURE_UNOBSERVED', range: [0x48c, 0x494],
      why: 'INFO\'s detail view writes HIAREA1-3 on the EVF\'s channel too (X: 0x00300640), as on the TFT (docs/hle-gaps/4.1.md 4.1.44)' } },
  E146: PLAYDEC_EDGE, E147: PLAYDEC_EDGE,
};
const PROBE_NS = 1200e6, PROBE_SHOTS = 777, WINDOW = 6, WINDOW_NS = 300e6;
// the remaining-shots query (E143's, src/lab/camapp.mjs SHOTS_QUERY; the child places it through A())
const SHOTS_QUERY = 0x50419164;
// the bodies whose screens are known not to follow the probe's count, on the TFT and the EVF: model -> the reason. The
// E143 and E144 families were in it until S-CARD's card was in slot 1's detect state (docs/model-survey.md finding 18),
// the E118 family until PROBE_REDRAW (finding 61)
const PROBE_XFAIL = {};
// the bodies whose application asks for the count only when the GUI draws the shooting screen again: model -> the
// key that redraws it. The probe presses the key until the screen is back to its frame before the first
// press (at most REDRAW_MAX times: a key that does not cycle back fails the probe), then as many times before each of
// its windows, the first included, so that all three are taken on the same view. The E118 family's shooting screen
// asks the query from its count item (E122 0x50ca1608) when the screen object's update runs all its items
// (0x50c96925), on the GUI's camera events: the start, the shooting information's 3 s timer, the return from
// playback, INFO, a shot; not on an S1 that changes nothing on the screen nor at idle (X: E118, E120, E122,
// docs/model-survey.md finding 61). INFO cycles the four views of the shooting screen back to the first on both
// panels (X); PLAY and back redraws too, and stalled on E120's and E122's EVF before finding 70. "Back to its frame"
// is judged on the pixels a window (window_) finds stable before the first press: since the E118 family's second timer
// unit runs the GUI's software timers (docs/hle-gaps/4.7.md 4.7.14), E120's shooting screen blinks its ISO-A LOW item
// with a 500 ms period (X: TFT [22,208,67,242], EVF [35,334,108,389]), which a press's 1.35 s does not land in phase
const REDRAW_MAX = 8, PROBE_REDRAW = { E118: 'info', E120: 'info', E122: 'info' };
// the bodies whose EVF runs the whole path, playback included. The E118 family's kind-3 compositor draws the EVF's
// playback (the plane's level 0xb2 drawn as full, docs/om1-vsc-spec.md section 12; X: PLAY, INFO and PLAY on the
// three); E120's and E122's ran into their display task's 40 ms poll until the VSC raised its line compare
// (docs/model-survey.md finding 70). The E144 family's EVF (E148, E144, E139, E134, E137, E140, E125, E130) runs it
// too (X, 2026-11-19: PLAY, INFO and PLAY on each, their composites clean). E143, E146 and E147 under their default
// camapp 3 (docs/hle-gaps/4.1.md 4.1.44, X): the play module decodes the view natively for the panel's frame, 1600 x
// 1066 on the 1600 x 1200 EVF of E143 and E146 (a ratio of 1036, the decode without the prefilter, A 0x80201) and 1024
// x 682 on E147's 1024 x 768 (1620, with it), each into a frame the imgpro unit's fill cleared first, which IMG1 shows
// from its first row (the IMG edge guard's fill frame, src/lab/display.mjs decoded_fit); INFO's detail view (948 x
// 632, 606 x 404) needs no pre-reduction there. Under control camapp 1 their EVF playback wrote PLANC 0xb2, which the
// VSC model does not draw (PLANC_UNOBSERVED)
const EVF_PLAY = new Set(['E118', 'E120', 'E122', 'E148', 'E144', 'E139', 'E134', 'E137', 'E140', 'E125', 'E130', 'E143', 'E146', 'E147']);
// the bodies known to stop with an SDXC card (--card-size above 32 GiB), on the TFT and the EVF: model -> [what their
// child's output must hold, the reason]. Strictly, as PROBE_XFAIL: a body that runs the path, or stops elsewhere, fails
// the run. E144: its firmware formats the card exFAT, then at the camera application's start its movie parameters
// (0x5032553f) divide by 0 at 0x5032574f, the firmware's own result for this state (docs/hle-gaps/4.8.md 4.8.7, D): the
// blank store's movie mode, UHD 4K at 60p, has no rate in E144's table, so the first rate query fails and leaves its
// size 0, which this build does not test (E143's, E139's, E137's and E125's do); the second query answers from
// constants for an exFAT volume, so the exFAT branch runs and divides by that size. The manual leaves a divide by 0's
// result undefined (docs/mn10300-isa-spec.md 4.6, 8 item 1), so emu stops there (Fault 6, emu/FIDELITY-NOTES.md 3.2).
// These runs pin --cpu-faults strict (the child's 6th argument): the lenient default completes that divide with
// A-CPU-DIV0's value, which is not evidence (X, 2026-12-02: E144 with a 64 GiB exFAT card runs the open, S1, S2, the
// menu and playback, A-CPU-DIV0 45 times at 0x5032574f; FIDELITY 3.6)
const SDXC_XFAIL = { E144: [/stopped at 0x[0-9a-f]+ \(disasm 0x5032574f\) fault=6/, 'its movie parameters divide by the 4K 60p rate query\'s size 0 at 0x5032574f with an exFAT card (Fault 6; the result is undefined)'] };
// the bodies whose start waits for the user at a prompt S1 does not take to the shooting screen: model -> {state, the
// prompt's GUI state; key, the key that answers it, or keys, the keys in their order; after, the GUI state's name
// after the last; why}, steps of the path after the start, held strictly: a start that ends elsewhere fails, so the
// table follows the firmware
const START_PROMPT = {
  E145: { state: 0x1103, key: 'menu', after: 'SS_COMMON/ID_ST_CA_REQ_DISP',
    why: 'the TG-7 opens its date and time setting at power-on on an unset clock (docs/model-survey.md finding 17); MENU, the screen\'s Cancel, leaves it for the clock warning, which S1 then clears as on the other bodies (S1 too leaves the setting, but only for the warning, X)' },
  E129: { state: 0x1103, key: 'menu', after: 'SS_COMMON/ID_ST_CA_REQ_DISP',
    why: 'the TG-5 opens the same date and time setting as the TG-7 at power-on on an unset clock, with Cancel on MENU (X: frames; docs/model-survey.md finding 24)' },
  E132: { state: 0x1103, keys: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'], after: 'SS_COMMON/ID_ST_CA_REQ_DISP',
    why: 'the industrial TG-5 opens the date and time setting at power-on on an unset clock with Set on OK and no Cancel; UP gives each of the five fields its first value (2017.01.01 00:00) and OK takes the next, the fifth OK sets the clock (X: frames; docs/model-survey.md finding 24)' },
};
const CHILD = `
const J = process.argv[1], DEVICE = process.argv[2], PROBE_NS = ${PROBE_NS}, PROBE_SHOTS = ${PROBE_SHOTS},
  WINDOW = ${WINDOW}, WINDOW_NS = ${WINDOW_NS}, SECTORS = ${SECTORS}, REDRAW = process.argv[4] || null,
  REDRAW_MAX = ${REDRAW_MAX};
const { createHash } = await import('node:crypto');
const zlib = await import('node:zlib');
const { loadImage, loadBlock, loadNand } = await import(J + '/bin/run.mjs');
const { Player } = await import(J + '/src/lab/player.mjs');
const { PLAYER_PARSER } = await import(J + '/scenarios/session_replay.mjs');
const { A } = await import(J + '/src/fw/model.mjs');
const { runtime } = await import(J + '/src/lab/hle.mjs');
const { openVolume } = await import(J + '/refs/volume.mjs');
const { memoryCard } = await import(J + '/src/lab/sdcard.mjs');
const SHOTS_QUERY = ${SHOTS_QUERY}, card = {};
// --patch / --main: the overlay on this model's stock blocks (a refusal is the run's line, no step taken)
const OVERLAY = JSON.parse(process.argv[5] || 'null');
let fw = null;
if (OVERLAY) {
  const E = await import(J + '/checks/lib/env.mjs');
  try { fw = E.patchedFirmware(E.overlayPatches(OVERLAY)); } catch (e) {
    if (e.name !== 'PatchRefused') throw e;
    console.log(JSON.stringify({ refused: e.message }));
    process.exit(0);
  }
}
const env = { rom: fw?.rom ?? loadImage(), resBlock: fw?.resBlock ?? loadBlock(), nand: loadNand(), createHash, ...(SECTORS === null ? {} : { card: memoryCard({ sectors: SECTORS }) }), deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)),
  ...(fw ? { patch: fw.summary, patchRanges: fw.changed, stockRom: loadImage() } : {}), ...(process.argv[6] ? { cpuFaults: process.argv[6] } : {}) };
const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: DEVICE }, { ...env, wallClock: () => performance.now() / 1000 });
pl.open_session();
const s = pl.session, lab = s.lab, out = [];
// a step's record: [key, GUI state, its name, card images, the frame's size (or its error), its digest, its distinct
// values, a refused composite's errors as [kind, VSC offset, the harness guard's reason or null] (the whole list, which
// the frame's text cuts; FRAME_XFAIL)]
const rec = (k) => {
  let frame = null, digest = null, values = 0, errs = null;
  try {
    const [w, h, raw] = s.frame('boundary', true);
    frame = w + 'x' + h; digest = createHash('sha256').update(raw).digest('hex').slice(0, 16);
    values = new Set(new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + 4 * w * h))).size;
  } catch (e) {
    frame = 'error: ' + e.message.split('\\n')[0].slice(0, 120);
    errs = [...e.message.matchAll(/"([A-Z_]+) (?:pc 0x[0-9a-f]+|\\(harness\\)) ch \\d+ off 0x([0-9a-f]+) (?:reason (\\d+))?/g)].map((m) => [m[1], parseInt(m[2], 16), m[3] === undefined ? null : +m[3]]);
  }
  out.push([k, lab.state(), lab.state_names.get(lab.state()) ?? '?', s.camapp.status().card_images, frame, digest, values, errs]);
};
// idle to lab time t in slices that end at each of the camera's timed events due before t: src/lab/camapp.mjs tick
// posts them only at an idle slice's end, so one slice to t would post them as late as the step's end (X: E146's and
// E147's TFT S2 then got END_RECVIEW at the end of its 1200 ms and composed 1.2 ms later, before the GUI's redraw,
// its OSD planes blank; docs/hle-gaps/4.3.md 4.3.5)
const idle = (t) => {
  for (let due; (due = s.camapp.timed.find(([d]) => d > lab.lab_time())?.[0]) !== undefined && due < t;) s.idle_slice(due);
  s.idle_slice(t);
};
idle(lab.lab_time() + 1500e6); rec('start');
// the count probe's window: WINDOW frames (the composite's words) WINDOW_NS apart, each pixel's first value and whether
// it held it through the window
const window_ = () => {
  let w, h, val, stable;
  for (let k = 0; k < WINDOW; k++) {
    if (k) idle(lab.lab_time() + WINDOW_NS);
    const [fw, fh, raw] = s.frame('boundary', true), px = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + 4 * fw * fh));
    if (!k) { [w, h, val, stable] = [fw, fh, px, new Uint8Array(px.length).fill(1)]; continue; }
    if (fw !== w || fh !== h) throw new Error('the frame changed size');
    for (let i = 0; i < px.length; i++) if (px[i] !== val[i]) stable[i] = 0;
  }
  return { w, val, stable };
};
// the box [x0, y0, x1, y1] of the pixels want(i) holds for, or null
const boxOf = (w, n, want) => {
  let box = null;
  for (let i = 0; i < n; i++) if (want(i)) {
    const x = i % w, y = (i - x) / w;
    box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  return box;
};
// a key pressed as a step of the path: 150 ms down, then 1200 ms of idle
const press = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); idle(lab.lab_time() + 1200e6); };
// PROBE_REDRAW's key, where the body has one: pressed until the screen is back to its frame and GUI state before the
// first press, n times; redraw() then presses it n times and checks the GUI state came back
const cycle = () => {
  const f0 = window_(), state = lab.state();
  for (let n = 1; n <= REDRAW_MAX; n++) {
    press(REDRAW);
    const [fw, fh, raw] = s.frame('boundary', true), px = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + 4 * fw * fh));
    if (lab.state() === state && px.length === f0.val.length && px.every((v, i) => !f0.stable[i] || v === f0.val[i])) return { n, state };
  }
  throw new Error(REDRAW + ' did not bring the screen back to its frame in ' + REDRAW_MAX + ' presses');
};
let probe = null;
for (const k of JSON.parse(process.argv[3])) {
  // a step that stops the session ends the path: its error in place of the frame, no step after it (the card is
  // still read back below)
  try { press(k); } catch (e) { out.push([k, lab.state(), lab.state_names.get(lab.state()) ?? '?', s.camapp.status().card_images, 'error: ' + e.message.split('\\n')[0].slice(0, 200), null]); break; }
  rec(k);
  if (k !== 's1') continue;
  try {
    const turn = REDRAW ? cycle() : null, redraw = () => {
      if (!turn) return;
      for (let i = 0; i < turn.n; i++) press(REDRAW);
      if (lab.state() !== turn.state) throw new Error(REDRAW + ' x' + turn.n + ' left GUI state 0x' + lab.state().toString(16));
    };
    // the count the query answers: S-CARD's, or with the card's file system native the firmware's own, which the probe
    // replaces for its second window by an answer of the query at PROBE_SHOTS (a hook of its own, then removed)
    const q = A(SHOTS_QUERY), set = (n) => {
      if (!s.storage) { s.camapp.card_shots = n; return; }
      if (n === null) lab.hooks.delete(runtime(q)); else lab.hook(q, (h, r) => h.finish(r, { d0: n }), 'count probe');
    };
    if (s.storage) card.shots = lab.call(q, { d0: 0 }, null, null, 2000000).d0 | 0;
    const keep = s.storage ? null : s.camapp.card_shots, a = window_();
    set(PROBE_SHOTS); redraw(); idle(lab.lab_time() + PROBE_NS); const b = window_();
    set(keep); redraw(); idle(lab.lab_time() + PROBE_NS); const c = window_();
    const count = (i) => a.stable[i] && b.stable[i] && a.val[i] !== b.val[i], n = a.val.length;
    probe = { count: boxOf(a.w, n, count), back: boxOf(a.w, n, (i) => count(i) && (!c.stable[i] || c.val[i] !== a.val[i])), redraw: turn ? turn.n : 0 };
  } catch (e) { probe = { error: e.message.split('\\n')[0].slice(0, 120) }; }
}
// with the card's file system native: the card read back independently (refs/volume.mjs: refs/fat.mjs or
// refs/exfat.mjs, an exFAT volume checked for consistency), each picture's file found at its path with its size
if (s.storage) {
  const st = s.storage, c = st.card;
  Object.assign(card, { kind: c.kind, gib: c.sectors / 2097152, mounted: st.mounted, formatted: st.formatted, files: st.files.length, found: 0 });
  try {
    const vol = openVolume((lba, n) => c.read(lba, n));
    Object.assign(card, { type: vol.type, label: vol.label.trim(), start: vol.start, cluster_kib: vol.spc / 2 });
    if (vol.type === 'exFAT') { const p = vol.check(); if (p.length) card.error = 'exFAT check: ' + p.slice(0, 3).join('; ').slice(0, 200); }
    for (const f of st.files) { const e = vol.find(f.path.slice(3).replaceAll('\\\\', '/')); if (e && !e.dir && e.size === f.size) card.found += 1; }
  } catch (e) { card.error = e.message.slice(0, 120); }
}
console.log(JSON.stringify({ steps: out, probe, card: s.storage ? card : null, ...(fw ? { patch: fw.summary, audit: pl.patch_audit_doc() } : {}) }));
`;
let bad = 0;
for (const m of models) {
  if (!noPort && m !== REFERENCE) {
    const p = spawnSync(process.execPath, ['--max-old-space-size=10240', path.join(REPO, 'emu/bin/port.mjs'), m], { encoding: 'utf8' });
    if (p.status !== 0) { console.log(`${m}: port failed: ${p.stderr.slice(-400)}`); bad++; continue; }
  }
  // the EVF runs the path up to S2, but on EVF_PLAY's bodies: elsewhere playback on the EVF is refused or stops
  for (const device of MODELS[m].panels?.evf === null ? ['tft'] : ['tft', 'evf']) {
  const prompt = START_PROMPT[m], answer = prompt ? (prompt.keys ?? [prompt.key]).map((k, i, ks) => [k, i === ks.length - 1 ? prompt.after : null, 0]) : [];
  const full = [PATH[0], ...answer, ...PATH.slice(1)];
  const scp = device === 'tft' && SCP[m] ? SCP[m].map((state, i) => [SCP_KEYS[i], state, 1]) : [];
  const path_ = [...(device === 'evf' && !EVF_PLAY.has(m) ? full.slice(0, full.indexOf(PATH[2]) + 1) : full), ...scp, ...MENU_PATH], menuAt = path_.length - MENU_PATH.length;
  const xs = SDXC ? SDXC_XFAIL[m] : null;
  const r = spawnSync(process.execPath, ['--max-old-space-size=6144', '--input-type=module', '-e', CHILD, path.join(REPO, 'emu'), device, JSON.stringify(path_.slice(1).map((p) => p[0])), PROBE_REDRAW[m] ?? '', JSON.stringify(OVERLAY), xs ? 'strict' : ''], { encoding: 'utf8', env: { ...process.env, OM_EMU_MODEL: m }, maxBuffer: 1 << 26 });
  if (xs) {
    const stopped = r.status !== 0 && xs[0].test(r.stdout + r.stderr);
    console.log(`${m} (${MODELS[m].name}) ${device}: ${stopped ? 'xfail' : 'FAILED, expected to stop (update SDXC_XFAIL):'} with a ${SECTORS / 2097152} GiB SDXC card: ${xs[1]}${stopped ? '' : ` | ${(r.stderr || r.stdout).split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 400)}`}`);
    if (!stopped) bad++;
    continue;
  }
  const line = r.stdout.trim().split('\n').pop();
  let steps, probe, card, refused, patch, audit;
  try { ({ steps, probe, card, refused, patch, audit } = JSON.parse(line)); } catch { console.log(`${m} (${MODELS[m].name}) ${device}: FAILED ${(r.stderr || r.stdout).split('\n').filter(Boolean).slice(-3).join(' | ').slice(0, 600)}`); bad++; continue; }
  if (refused) { console.log(`${m} (${MODELS[m].name}): FAILED ${OVERLAY.main ? '--main' : '--patch'} refused: ${refused}`); bad++; break; }
  if (patch && device === 'tft') console.log(`${m} (${MODELS[m].name}): patched: ${patchLine(patch)}`);
  const problems = [], notes = [];
  // FRAME_XFAIL: from its step on, each frame must be refused with its kind of error in its range alone
  const fx = FRAME_XFAIL[m]?.[device], fromAt = fx ? path_.findIndex((p) => p[0] === fx.from) : -1;
  const held = (i) => fromAt >= 0 && i >= fromAt;
  const expected = (errs) => Array.isArray(errs) && errs.length > 0 && errs.every(([kind, off, reason]) => kind === fx.kind && off >= fx.range[0] && off <= fx.range[1] && (fx.reason === undefined || reason === fx.reason));
  const drawn = (k, frame) => `${k}: frame ${frame} drawn, expected refused from ${fx.from.toUpperCase()} on (${fx.why}); update FRAME_XFAIL`;
  let xfailed = 0;
  if (fx && fromAt < 0) problems.push(`FRAME_XFAIL: no step ${fx.from} on the ${device}'s path`);
  if (prompt && steps[0][1] !== prompt.state) problems.push(`start: GUI state 0x${steps[0][1].toString(16)}, want the prompt 0x${prompt.state.toString(16)} (START_PROMPT: ${prompt.why})`);
  steps.forEach(([k, state, name, images, frame, , values, errs], i) => {
    const [, wantState, wantImages] = path_[i];
    if (wantState !== null && name !== wantState) problems.push(`${k}: GUI state 0x${state.toString(16)} ${name}, want ${wantState}`);
    if (images !== wantImages) problems.push(`${k}: ${images} images, want ${wantImages}`);
    if (k !== 'start' && i < menuAt && held(i)) {
      if (/^\d+x\d+$/.test(frame)) problems.push(drawn(k, frame));
      else if (!expected(errs)) problems.push(`${k}: frame ${frame}`);
      else xfailed++;
    } else if (k !== 'start' && i < menuAt && !/^\d+x\d+$/.test(frame)) problems.push(`${k}: frame ${frame}`);
    else if (k === 's2' && values < 2) problems.push(`s2: the frame holds ${values} value(s) after the rec view, want the shooting screen back`);
  });
  // the menu (MENU_PATH): each step against the state and frame before it, held against MENU_EVF_XFAIL on the EVF; a
  // step not run because an earlier one stopped the session is that one's problem
  const menuMissed = [], shoot = steps[menuAt - 1];
  steps.slice(menuAt).forEach(([k, state, , , frame, digest, , errs], j) => {
    const prev = steps[menuAt + j - 1], what = MENU_PATH[j][3];
    // a step FRAME_XFAIL holds: its frame refused as expected, the step judged by its GUI state alone
    if (held(menuAt + j)) {
      if (/^\d+x\d+$/.test(frame)) { problems.push(drawn(`menu ${k.toUpperCase()}`, frame)); return; }
      if (!expected(errs)) { menuMissed.push(`menu ${k.toUpperCase()} (${what}): frame ${frame}`); return; }
      xfailed++;
      if (what === 'open' && state === shoot[1]) menuMissed.push(`menu ${k.toUpperCase()}: GUI state 0x${state.toString(16)}, want the menu over the shooting screen's 0x${shoot[1].toString(16)}`);
      if (what === 'move' && state !== prev[1]) menuMissed.push(`menu ${k.toUpperCase()}: GUI state 0x${state.toString(16)}, want the menu's 0x${prev[1].toString(16)}`);
      if (what === 'close' && state !== shoot[1]) menuMissed.push(`menu ${k.toUpperCase()}: GUI state 0x${state.toString(16)}, want the shooting screen's 0x${shoot[1].toString(16)} back`);
      return;
    }
    if (!/^\d+x\d+$/.test(frame)) { menuMissed.push(`menu ${k.toUpperCase()} (${what}): frame ${frame}`); return; }
    if (what === 'open' && (state === shoot[1] || digest === shoot[5])) menuMissed.push(`menu ${k.toUpperCase()}: GUI state 0x${state.toString(16)}${digest === shoot[5] ? ', the frame unchanged' : ''}, want the menu over the shooting screen's 0x${shoot[1].toString(16)}`);
    if (what === 'move' && (state !== prev[1] || digest === prev[5])) menuMissed.push(`menu ${k.toUpperCase()}: GUI state 0x${state.toString(16)}${digest === prev[5] ? ', the frame unchanged' : ''}, want the menu's 0x${prev[1].toString(16)} with the frame changed`);
    if (what === 'close' && state !== shoot[1]) menuMissed.push(`menu ${k.toUpperCase()}: GUI state 0x${state.toString(16)}, want the shooting screen's 0x${shoot[1].toString(16)} back`);
  });
  const mx = device === 'evf' ? MENU_EVF_XFAIL[m] : null;
  if (!mx) problems.push(...menuMissed);
  else if (menuMissed.some((x) => mx[0].test(x.replace(/^menu \S+ \(\w+\): frame /, '')))) notes.push(`xfail ${menuMissed.join('; ').slice(0, 200)} (${mx[1]})`);
  else if (!menuMissed.length && steps.length === path_.length) problems.push(`menu: passes on the EVF, expected to fail (${mx[1]}); update MENU_EVF_XFAIL`);
  else problems.push(...menuMissed);
  if (xfailed) notes.push(`xfail ${xfailed} frame(s) from ${fx.from.toUpperCase()} refused, ${fx.kind} at 0x${fx.range[0].toString(16)}..0x${fx.range[1].toString(16)} alone (${fx.why})`);
  const box = (b) => b.join(',');
  const missed = [];                     // the count probe's own failures, held against PROBE_XFAIL
  if (!probe) problems.push('count probe: not run');
  else if (probe.error) problems.push(`count probe: ${probe.error}`);
  else {
    if (!probe.count) missed.push(`count probe: the screen does not show the card's count (no change at ${PROBE_SHOTS} shots)`);
    if (probe.back) missed.push(`count probe: the screen did not come back with the count (${box(probe.back)})`);
  }
  const xfail = PROBE_XFAIL[m];
  if (!xfail) problems.push(...missed);
  else if (missed.length) notes.push(`xfail ${missed.join('; ')} (${xfail})`);
  else if (probe && !probe.error) problems.push(`count probe: passes, expected to fail (${xfail}); update PROBE_XFAIL`);
  // the card with its file system native: mounted, counted from, and each picture's file read back
  const pictures = steps[steps.length - 1][3];
  if (card && (!card.mounted || !(card.shots > 0) || card.files !== pictures || card.found !== card.files || card.error)) {
    problems.push(`card: ${JSON.stringify(card)}, want mounted, shots from the card and ${pictures} file(s) read back`);
  }
  const shown = (probe?.count && !probe.back ? `, count at ${box(probe.count)}${probe.redraw ? ` (redrawn by ${probe.redraw} x ${PROBE_REDRAW[m].toUpperCase()})` : ''}` : '')
    + (card ? `; card ${card.gib} GiB ${card.kind}: ${card.type ?? '?'} '${card.label}'${card.cluster_kib ? ` at sector ${card.start} (${card.cluster_kib} KiB clusters)` : ''} ${card.formatted ? 'formatted, ' : ''}${card.shots} shots, ${card.found} file(s) read back` : '');
  console.log(`${m} (${MODELS[m].name}) ${device}: ${problems.length ? 'FAILED ' + problems.join('; ') : 'ok'} — ${steps.map(([k, st, , n, f]) => `${k} 0x${st.toString(16)} ${n} ${f}`).join(', ')}${shown}${notes.length ? '; ' + notes.join('; ') : ''}`);
  if (audit) console.log(`${m} (${MODELS[m].name}) ${device}: patch audit: ${auditLine(audit, audit.tasks)}`);
  if (problems.length) bad++;
  }
}
if (!models.length) {
  console.log(want.length ? `modelcheck: no unpacked firmware for ${want.join(', ')}` : 'modelcheck: no ported model with its firmware unpacked');
  if (want.length) process.exit(1);
}
process.exit(bad ? 1 : 0);
