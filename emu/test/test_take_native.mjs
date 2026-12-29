// TAKE natively on E143 (--take native; src/lab/take.mjs, src/lab/camapp.mjs take_native_post; docs/hle-gaps/4.1.md
// 4.1.28, 4.1.29): under control camapp 3 with S-TAKEPIC and CPU 2 native, the probe's tasks natively (TAKE_FUNC,
// TAKE_FUNC_CP, TAKE_MAIN, TAKE_MAIN_CP, TAKE_FOCUS, TAKE_EXPOSE, TAKE_POWER_MANAGER, the strobe's, TAKE_MOV), S-TAKEAE
// for TAKE_EXPOSE's frame-bound work, S-FCSREQ for the AF library's requests to FCS_MOVIE and FCS_IP and the result and
// end of the AF at a half press (4.4.19), S-TAKECAM's end of the through request and S-TAKEPIC's capture taken off before
// TAKE_MAIN, at the default lever (API_LEVER_SW_1, S-AF); the boot take-over's kind 0 gives the power-on TAKE's through
// start (TAKE_FUNC 25, LV_START; 4.1.30) and S-THRREADY answers TAKE_FUNC_CP 85's through-frame wait at a mode change
// (4.1.31); the start's S-EXPOSE runs where the GUI reaches the shooting screen (4.1.32). Since 2026-12-04 the route is
// E143's default (--take auto, 4.1.32); --take stand-in (S-TAKERDY's route) is the opt-out and the control. On E146 and
// E147 (OM_EMU_MODEL) the same sessions run opt-in (4.1.34), with the still states since 4.1.35
//   nativeSession   S-MODACK answers neither TAKE queue; the power-on's through start (module 9 state 1, TAKE_FUNC 25,
//                   LV_START, no S-THRTAKEOVER); two full
//                   shots: S1 is TAKE_MAIN's own take-ready with the AF (TAKE_FOCUS's RELEASE_READY_START leaves its
//                   relays armed, S-FCSREQ gives the AF library the result and the end, whose callbacks publish 781 and
//                   run both relays, TAKE_MAIN's tokens 2 and 3; on the first S1 TAKE_EXPOSE's 0x400 asks EXP_MOVIE
//                   0x502, which S-TAKEAE answers; 0x04080032,
//                   794), S2's take-picture request goes to TAKE_MAIN's still states (the default since 4.1.33 round 3:
//                   TAKE_EXPOSE's 0x600 natively, the 0x601's AE open until TAKE_MAIN's still end, StlTake's TAKE_FOCUS
//                   0x501, not RELEASE_END), the releases' stop is TAKE_MAIN's command 7 in RdyTrig2Wait, a picture a
//                   shot, TAKE_MAIN back in Idle; TAKE_EXPOSE's 0x500 (its EXP_MOVIE 0x509 answered by S-TAKEAE, then
//                   TAKE_EXPOSE's own reply) and RdyAbort's 0x501 natively, its state back at 1 after each shot, no
//                   error log 0x0e001f04 (4.1.32); S-RELSEQ, S-TAKERDY, S-TAKECMPL not in use. The mutant takepic-hold
//                   (S-TAKEPIC's hold before TAKE_MAIN, the default until round 3): two shots as before, the request
//                   never reaching TAKE_MAIN
//   throughSession  the through start at the menu's close and at the return from playback: TAKE_FOCUS's LV_START asks
//                   FCS_MOVIE_EXEC and FCS_IP_EXEC 0x1700 (S-FCSREQ answers both); at playback TAKE_FUNC's through stop
//                   (command 26) ends the through request (S-TAKECAM) and hands TAKE_MOV its function; a full shot after
//                   each, whose S1 now makes the AF library's request (FCS_MOVIE_EXEC 0x1100, S-FCSREQ)
//   recSession      after the power-on, after the menu's close and with the through image's frames (4.2.18): the dial's change to Movie (TAKE_FUNC_CP 85,
//                   S-THRREADY; the frames set it themselves), then REC at the dial's Movie: the prepare (TAKE_EXEC 2) is TAKE_MAIN's movie take-ready (794, 344 in 113),
//                   TAKE_FUNC 30 starts the recording (340 in 114), REC again stops it (TAKE_FUNC 31: 1097 in 115, 341
//                   in 117, STANDBY); back at P a full shot takes a picture; then (after the power-on) REC at P twice:
//                   TAKE_POWER_MANAGER's slot 1 (the A53) to state 2 and back to 0 through CA53_POWER_MNG_REQ, which
//                   S-TAKEREQ answers (4.1.32)
//   recAtPSession   (E143, E146, E147) REC at the mode dial's P by the REC key's still function MODE_CUSTOM_SW_2's
//                   blank-store default (docs/hle-gaps/4.3.md 4.3.50): HIGHRES on E143 and E146 (High Res Shot on, then
//                   off; no MovieOn, no prepare), RECORDING_MOVIE on E147; on E143 and E146 with the setting at REC
//                   (44) too: MovieOn, MOV_READY, TAKE_MAIN's prepare, whose TAKE_FUNC 80 waits for the through frame
//                   bit (S-THRREADY, 4.3.63), RecReady and the recording; the second REC stops it, twice, then a full
//                   shot; the mutant thrready-cp-only stays in MOV_READY (4.3.50's open state)
//   controls        the mutants on the native route: no-fcsresult (TAKE_MAIN stays in RdyFcsRdy1 with the result and end
//                   pending, 0x42, no 781 or 794), no-takeae (TAKE_EXPOSE's 0x400 posts EXP_MOVIE 0x502 natively and
//                   TAKE_MAIN waits for its token 11 in RdyFcsRdy1, no 794; the session is closed before EXP_MOVIE's 2 s
//                   frame wait ends), no-fcsreq (the menu's close stops at FCS_MOVIE_EXEC), no-throughend (the return to
//                   playback leaves TAKE_FUNC in its through stop: no reply to command 26), no-thrready (TAKE_FUNC_CP 85
//                   never replies, REC brings no RecReady); the start's plan and the lens's zoom event (0x01020001,
//                   then the GUI timer's 0x03000059) in 0.7 s, where the mutant no-exposeshoot (the start's S-EXPOSE
//                   alone, before the shooting screen) has neither (4.1.32); AF-ON's TAKE_EXPOSE reply to TAKE_FOCUS's
//                   TAKE_FCS_POST natively (4.1.32); the default session resolves to native (to stand-in with
//                   --cpu3 stand-in), and --take stand-in's full shot on S-TAKERDY's route
//   powerSession    (E143, E146, E147) a power-on in movie mode: TAKE_FUNC's through start waits for the through frame
//                   bit, S-THRREADY sets it, the start reaches the shooting screen and the lever's off powers off; the
//                   mutant no-thrready stays on the power-on screen with no power-off (4.1.41). (E143) the power lever's
//                   off and a power-on: TAKE_FUNC_CP's stop asks BC_EXEC command 1 (no completion in its
//                   parameter; S-TAKEREQ replies alone), LENS_MAIN's camera-off saves the lens cache (S-LENSNAND) and
//                   sends b1 ff; the power-on's start asks BC_EXEC with TAKE's completion; the mutant bc-completion-all
//                   stops at the stop's 0xffffffff (4.1.32)
//   stillSession    (take_still, 4.1.33) S2's take-picture request to TAKE_MAIN: RdyFcsTake, StlRdy1 and StlRdy2
//                   natively (H-STBSEQ, S-STLCAP, S-TAKEBC), then StlTake to StlEnd2 natively with S-TAKEPIC at
//                   StlTake's capture and readout requests, BC_EXEC 2 and 25 in BC's reply form, TAKE_EXPOSE 0x601's
//                   callback and the AF maker-note fill natively (4.3.94): the picture on the card, TAKE_MAIN's reply after it, StlEnd2's take-complete
//                   event natively, 791, 790, 786 and the standby (round 2); the mutant no-takebc leaves StlRdy2 on
//                   its pending bit 0x20000. Round 3: S1 released during the still: TAKE_EXPOSE's still end 5 -> 1, no
//                   RdyAbort 0x401, the shot's 782 at the next S1, and with the power manager's status event posted
//                   after the shot at the event on E143, whose application cancels the rec view for it, still at the
//                   next S1 on E146 and E147; the mutant no-aehold (the 0x601's AE answered after its step) leaves
//                   TAKE_EXPOSE in 5, StlTake's TAKE_FOCUS RELEASE_END, and the next S1's 0x400 logs 0x0e001f04
//   node emu/test/test_take_native.mjs [session|through|rec|recp|power|still|control]
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { QID } from '../src/lab/take.mjs';
import { settingNames } from '../host/setnames.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16);
// E146 and E147 (OM_EMU_MODEL; docs/hle-gaps/4.1.md 4.1.34): the route needs control camapp 3 and CPUs 2 and 3
// native, each opt-in there (their defaults camapp 1 and stand-in, which 4.1.35 measured and keeps); the still states
// run there too since 4.1.35
const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };
// (TAKE_MAIN's context: its state at +0, its pending word at +0x24, 4.1.10)
const MAIN_STATE = A(0x62A3F018), MAIN_STATES = A(0x605BFBC8), MAIN_PENDING = MAIN_STATE + 0x24;
// the sequence's phase and event (d3, (16,sp)) after its log call: E143's, E146's and E147's the same instructions
// (D; the port's map does not hold the test's address)
// TAKE_MAIN's handler of the stop (command 7) in RdyTrig2Wait: E143's, E146's and E147's the same instructions (D)
const STOP_HANDLER = { E143: 0x503C4047, E146: 0x503C4823, E147: 0x503CE736 }[MODEL];
// StlEnd2's post of the take-complete event 0x04080033 (its call's return, 0x18 before StlEnd2's exit 0x503b420e, the
// port's STILL.exp601.stlend2_exit): E143's, E146's and E147's the same instructions (D; 4.1.35)
const STLEND2_EVENT = { E143: 0x503B41F6, E146: 0x503B4899, E147: 0x503BEAFE }[MODEL];
const SEQ_PHASE_EVENT = { E143: 0x50C5B313, E146: 0x50C68E08, E147: 0x50C753C1 }[MODEL], HISTOGRAM = 944;
// the application's event lookup (d0 the event; test_c3keys.mjs's), the lens's zoom change as the application takes it
// and the GUI timer's event after it (4.1.32)
// (E143, where recSession's dial has Movie) the frame sequencer's six entries of 368 bytes (+0 the id, -1 free), TAKE_MOV's
// list of free contexts, the through bit's guard and its store after the announcement's request (4.2.18)
const THR = { entries: 0x62A41720, contexts: 0x62A484A8, guard: 0x62A415BF, store: 0x506DDF2B };
const APP_LOOKUP = A(0x5107E5ED), ZOOM_EVENT = 0x01020001, TIMER_EVENT = 0x03000059;
// TAKE_POWER_MANAGER's slot 1, the A53 (24-byte slots from 0x62a48764: +0 state, +1 target, +3 busy; 4.1.32)
const TPM_SLOT1 = A(0x62A48764) + 24;
// TAKE_EXPOSE's state byte (1 on; the take-ready's 0x400, 0x503, 0x500 step it 1 -> 2 -> 3 -> 4, 0x501 back to 1,
// a movie's 0xc00 4 -> 7; 4.1.32) and its refusal of a command in the wrong state, logged through EXP
const EXPOSE_STATE = A(0x62ABD78A), EXPOSE_REFUSED = 0x0E001F04;
// the module event post (src/lab/camapp.mjs MODULE_EVENT_PUBLISH) and the power manager's status event, which its 1 s
// poll (0x500441b8 -> 0x500445c8) publishes at the poll after the status changes (4.1.33 round 4)
const MODULE_EVENT_POST = A(0x50025095), POWER_STATUS = 0x040A0074;
// the application's rec view cancel check (checkCancelRecviewSubAppMdlRecview, E143 0x51057ab7) on the key code the
// status publish reaches it as ("Other Key Pressed": 0x0300006e on E143 and E146, 0x0300006f on E147, X): of E143's
// compares (0x51057bb7..0x51057be3) only those with 0x0900001f (0x51057bcd) and 0x06000001 (0x51057bd5) keep the rec
// view (the cancel flag a2 cleared, 0x51057bf5); this code is in none of them, so 0x5105a09a decides (its answer 1
// cancels, 0x51057bed) and the publish cancels the rec view (TRA 997, the sequence's END_RECVIEW), and 782 follows;
// E146 and E147 compare it too (`cmp 0x0300006e,d3` / `cmp 0x0300006f,d3; beq` to the same clear, D: the sites below),
// so the rec view stays until the next S1 (docs/hle-gaps/4.1.md 4.1.39)
const RECVIEW_KEPT = { E146: [0x51064CD8, 0x6E], E147: [0x5106E90A, 0x6F] }[MODEL] ?? null;

async function open(extra = {}, still = false, frames = false) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, ...extra }, env);
  if (still) pl.take_still = true;
  if (frames) pl.through_frames = true;                       // (S-THRSRC, docs/hle-gaps/4.2.md 4.2.18)
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, take = ca.take;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
  const str = (a) => { let t = ''; for (let c; (c = lab.sim.read(a + t.length, 1)[0]) && t.length < 32;) t += String.fromCharCode(c); return t; };
  const state = () => str(lab.sim.u32(MAIN_STATES + 20 * u16(MAIN_STATE) + 4) >>> 0);
  const seq = [];
  // the rec view on (MODE_RECVIEW not 0, by the body's own name table): the selfie start's (above S2_NORV)
  const recviewId = settingNames(MODEL).id('MODE_RECVIEW'), rv = () => lab.get(recviewId) !== 0;
  lab.observe(SEQ_PHASE_EVENT, (l, r) => { const e = l.sim.u32((r.sp >>> 0) + 16) & 0xFFFF; if (e !== HISTOGRAM) seq.push(`${r.d3 >>> 0}:${e}`); }, 'test: the sequence\'s phase and event');
  // one full shot: the sequence's events by key, the record of TAKE from S1 on, the pictures
  const shot = () => {
    const n0 = ca.card_images(), r0 = take.requests.length, f0 = take.fcs_results.length, out = { rv: rv() };
    const refused = () => lab.kernel.errors.filter(([c]) => (c >>> 0) === EXPOSE_REFUSED).length, e0 = refused();
    seq.length = 0; s.key('s1', 'down'); ca.pump(); idle(600); out.s1 = seq.splice(0);
    out.after_s1 = [state(), lab.sim.u32(MAIN_PENDING) >>> 0];
    out.fcs = take.fcs_results.slice(f0);
    s.key('s2', 'down'); ca.pump(); idle(700); out.s2 = seq.splice(0);
    s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(3000); out.up = seq.splice(0);
    out.pics = ca.card_images() - n0;
    out.rq = take.requests.slice(r0);
    out.state = state();
    out.expose = lab.sim.read(EXPOSE_STATE, 1)[0];
    out.errs = refused() - e0;
    return out;
  };
  const press = (k) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); };
  const names = s.status().mode_dial_positions.map((p) => p.name);
  const dial = (name) => { s.switch_input('mode_dial', names.indexOf(name)); ca.pump(); };
  return { pl, s, lab, ca, take, idle, shot, press, dial, seq, state, rv };
}
const has = (rq, f) => rq.findIndex(f);
// The sessions start at the lever's API_LEVER_SW_1 (S-AF), E146 and E147 too since 2026-12-05 (src/lab/play.mjs
// idle_images, E143_FAMILY; docs/hle-gaps/4.1.md 4.1.38). Until then the bodies kept the lever's bit 0, SW_2, MF under
// control camapp 3: RELEASE_READY_START called TAKE_MAIN's relays at once (4.1.8), so no AF was asked for and
// no 781 came, and TAKE_EXPOSE's 0x500 was a post that it answered itself on TAKE_POST, asking EXP nothing (X, 4.1.34);
// SW1 false keeps those checks for a body that starts there
const SW1 = true;
const S1_AF = SW1 ? ['101:826', '102:781', '102:794'] : ['101:826', '102:794'];
const S2 = ['103:824', '106:791', '106:790', '109:786'];
// S2 on TAKE_MAIN's still states (4.1.33): 792, the capture's 1169 and 789, then 791, 790 and 786
const S2_STILL = ['103:824', '106:792', '106:1169', '106:789', '106:791', '106:790', '109:786'];
const UP = ['109:828', '110:827', '111:793', '111:1078', '101:1168', '101:782'];
// Without the rec view (docs/hle-gaps/4.7.md 4.7.24): at the monitor's normal start a blank store's MODE_RECVIEW
// (setting 19) is 0, the rec view controller answers no rec view (0x50bdbba8) and nothing holds the shot, so the
// application frees it within S2 and the sequence takes BufferFree (782) twice in phase 109 before 786 (X; what the
// second frees is not read, ?); the releases end at 793 and 1078 in phase 111, with no 1168 and no 782 at STANDBY (X).
// The lists above are the rec view's (MODE_RECVIEW 30, which the setting rule writes while MODE_SELF_SHOT is 1: the
// selfie start, the mutant monpins-selfie): its end frees the shot at the releases or at the next S1
const BUFFER_FREE_S2 = ['109:782', '109:782'];
const S2_NORV = [...S2.slice(0, -1), ...BUFFER_FREE_S2, S2.at(-1)];
const S2_STILL_NORV = [...S2_STILL.slice(0, -1), ...BUFFER_FREE_S2, S2_STILL.at(-1)];
const UP_NORV = UP.slice(0, 4);

// the checks of one full shot at the default lever (o: shot()'s result; held: the mutant takepic-hold's route; E146
// and E147 run the still states as E143 since 4.1.35)
function shotChecks(ok, tag, o, first = false, held = false) {
  const rq = o.rq, s2 = o.rv ? S2 : S2_NORV, s2Still = o.rv ? S2_STILL : S2_STILL_NORV, up = o.rv ? UP : UP_NORV;
  ok(JSON.stringify(o.s1) === JSON.stringify(S1_AF), `${tag}: S1 is 826 in 101, the AF's 781 and TAKE_MAIN's take-ready 794 in 102: ${o.s1}`);
  const ready = has(rq, (q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 0);
  const rrs = has(rq, (q, k) => k > ready && q.dir === 'in' && q.task === 'TAKE_FOCUS' && q.command === 0x300);
  const tok2 = has(rq, (q, k) => k > rrs && q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'mailbox' && q.token === 2);
  const tok3 = has(rq, (q, k) => k > tok2 && q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'mailbox' && q.token === 3);
  const armed = SW1 ? o.fcs.length === 1 && o.fcs[0].armed?.result > 0 && o.fcs[0].armed.end > 0 && o.fcs[0].left?.result === 0 && o.fcs[0].left.end === 0 : o.fcs.length === 0;
  ok(ready >= 0 && rrs > ready && tok2 > rrs && tok3 > tok2 && armed,
    `${tag}: TAKE_MAIN takes command 0, TAKE_FOCUS RELEASE_READY_START ${SW1 ? 'with its relays armed, which the AF\'s result and end take' : 'calling the relays itself (MF: no AF asked for)'} and TAKE_MAIN takes its tokens 2 and 3: ${ready} ${rrs} ${tok2} ${tok3} ${JSON.stringify(o.fcs)}`);
  // (the first S1 after power-on: TAKE_EXPOSE's 0x400 starts the AE, EXP_MOVIE 0x502, which S-TAKEAE answers; later
  // ones find it started, X)
  const ae = has(rq, (q) => q.dir === 'out' && q.task === 'TAKE_EXPOSE' && q.name === 'EXP_MOVIE' && q.command === 0x502 && /^S-TAKEAE/.test(q.answer ?? ''));
  const ev = has(rq, (q, k) => k > tok3 && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.event === 0x04080032);
  const ae5 = has(rq, (q, k) => k > ev && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_EXPOSE' && q.command === 0x500 && q.answer === 'native');
  const ae9 = has(rq, (q, k) => k > ae5 && q.dir === 'out' && q.task === 'TAKE_EXPOSE' && q.name === 'EXP_MOVIE' && q.command === 0x509 && /^S-TAKEAE/.test(q.answer ?? ''));
  if (SW1) {
    const r5 = has(rq, (q, k) => k > ae9 && q.dir === 'out' && q.task === 'TAKE_EXPOSE' && q.name === 'TAKE_IMDFUNC' && /^native: TAKE's reply/.test(q.answer ?? ''));
    ok((!first || ae >= 0) && ev > tok3 && ae5 > ev && ae9 > ae5 && r5 > ae9, `${tag}: ${first ? 'TAKE_EXPOSE asks EXP_MOVIE 0x502 (S-TAKEAE), ' : ''}TAKE_MAIN posts 0x04080032, then TAKE_EXPOSE takes 0x500 natively, asks EXP_MOVIE 0x509 (S-TAKEAE) and replies itself: ${ae} ${ev} ${ae5} ${ae9} ${r5}`);
  } else {
    const r5 = has(rq, (q, k) => k > ae5 && q.dir === 'out' && q.task === 'TAKE_EXPOSE' && q.name === 'TAKE_POST' && q.token === rq[ae5]?.token && /^native: TAKE's reply/.test(q.answer ?? ''));
    // (asking EXP nothing before its reply: on the still states StlTake's 0x601 asks EXP_MOVIE 0x509 later, 4.1.35)
    ok(ae < 0 && (ae9 < 0 || ae9 > r5) && ev > tok3 && ae5 > ev && r5 > ae5, `${tag}: TAKE_MAIN posts 0x04080032, then TAKE_EXPOSE takes 0x500 natively and replies itself on TAKE_POST, asking EXP nothing: ${ae} ${ev} ${ae5} ${ae9} ${r5}`);
  }
  ok(o.after_s1[0] === 'RdyTrig2Wait' && o.after_s1[1] === 0, `${tag}: after S1 TAKE_MAIN waits in RdyTrig2Wait with no pending bit: ${o.after_s1[0]} ${h8(o.after_s1[1])}`);
  if (held) {
    ok(JSON.stringify(o.s2) === JSON.stringify(s2), `${tag}: S2 is 824 in 103, then 791, 790${o.rv ? '' : ", the shot's BufferFree 782 twice (no rec view)"} and 786 (S-TAKEPIC, S-TAKECMPL): ${o.s2}`);
    ok(!rq.some((q) => q.dir === 'in' && q.queue === 'TAKE_EXEC' && q.command === 11), `${tag}: the take-picture request (TAKE_EXEC 11) never reaches TAKE_MAIN`);
  } else {
    ok(JSON.stringify(o.s2) === JSON.stringify(s2Still), `${tag}: S2 is 824 in 103, 792, the capture's 1169 and 789, then 791, 790${o.rv ? '' : ", the shot's BufferFree 782 twice (no rec view)"} and 786 (TAKE_MAIN's still states): ${o.s2}`);
    // (4.1.33 round 3) RdyFcsTake's TAKE_EXPOSE 0x600 natively (4 -> 5); StlTake's 0x601 opens the still's AE, whose
    // EXP_MOVIE 0x509 S-TAKEAE answers at TAKE_MAIN's still end; then StlTake's TAKE_FOCUS 0x501 (token 83), not
    // RELEASE_END (0xe01), which the still end's flag 0x62a4b874 picks (0x503b6aa3)
    const c11 = has(rq, (q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 11 && q.state === 5);
    const a6 = has(rq, (q, k) => k > c11 && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_EXPOSE' && q.command === 0x600 && q.answer === 'native');
    const a61 = has(rq, (q, k) => k > a6 && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_EXPOSE' && q.command === 0x601 && q.answer === 'native');
    const e9 = has(rq, (q, k) => k > a61 && q.dir === 'out' && q.task === 'TAKE_EXPOSE' && q.name === 'EXP_MOVIE' && q.command === 0x509 && /at TAKE_MAIN's still end/.test(q.answer ?? ''));
    const f5 = has(rq, (q, k) => k > e9 && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_FOCUS' && q.token === 0x53);
    ok(c11 >= 0 && a6 > c11 && a61 > a6 && e9 > a61 && f5 > e9 && rq[f5].command === 0x501,
      `${tag}: TAKE_MAIN takes TAKE_EXEC 11 in RdyTrig2Wait; TAKE_EXPOSE 0x600 natively, 0x601 with its EXP_MOVIE 0x509 answered at the still end, then TAKE_FOCUS 0x501 (${f5 >= 0 ? h8(rq[f5].command) : 'none'}): ${c11} ${a6} ${a61} ${e9} ${f5}`);
  }
  const stop = has(rq, (q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 7 && q.handler === STOP_HANDLER);
  ok(stop >= 0, `${tag}: the stop is TAKE_MAIN's command 7 in RdyTrig2Wait (0x503c4047)`);
  // (on the still states 1168 can be missing: the power manager's 1 s poll (0x500441b8 -> 0x500445c8) publishes its
  // status 0x200 (0x040a0074) at the poll after it changes; where that poll falls after the release, as in the through
  // session's shot after the menu's close, 782 follows the publish at once and 1168 does not come (X; why, ?))
  const upOk = JSON.stringify(o.up) === JSON.stringify(up) || (o.rv && !held && JSON.stringify(o.up) === JSON.stringify(UP.filter((e) => e !== '101:1168')));
  ok(upOk, `${tag}: the releases, 793 and 1078, back in STANDBY${o.rv ? '' : ' (no rec view: no 1168, no 782)'}: ${o.up}`);
  ok(o.pics === 1 && o.state === 'Idle', `${tag}: one picture (${o.pics}), TAKE_MAIN back in Idle (${o.state})`);
  const ab = has(rq, (q) => q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_EXPOSE' && q.command === 0x501 && q.answer === 'native');
  ok(ab > stop && o.expose === 1 && o.errs === 0, `${tag}: RdyAbort's TAKE_EXPOSE 0x501 runs natively after the stop and leaves its state at 1 (${o.expose}; 3 or 4 refuses the next 0x400 and 0x503 and the power-off's command 1), no error log 0x0e001f04 (${o.errs})`);
}

export async function nativeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = '--take native';
  let x = null;
  try {
    x = await open();
    const { pl, s, ca, take, idle, shot } = x;
    ok(s.opts.take === 'native' && !ca.module_queues.has(QID.TAKE_FUNC) && !ca.module_queues.has(QID.TAKE_EXEC) && take?.native_route && ca.take_native && !ca.takerdy_on && ca.takepic_on,
      `${tag}: S-MODACK answers neither TAKE_FUNC (0x5e) nor TAKE_EXEC (0x5a); S-TAKERDY off, S-TAKEPIC on: ${s.opts.take}`);
    idle(1000);
    // (4.1.30, 4.1.31: the boot take-over's kind 0, so the shooting component starts CapThr, whose start sends TAKE_FUNC 25)
    const c25 = has(take.requests, (q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 25);
    const lv = has(take.requests, (q, k) => k > c25 && q.dir === 'in' && q.task === 'TAKE_FOCUS' && q.command === 0x700);
    ok(c25 >= 0 && lv > c25 && s.lab.takeover_log?.takeover?.state === 1 && !pl.stand_ins_in_use().includes('S-THRTAKEOVER'),
      `${tag}: the power-on's through start natively: module 9 in state 1 (kind 0), TAKE_FUNC 25 and TAKE_FOCUS's LV_START, no S-THRTAKEOVER: ${c25} ${lv}`);
    for (const n of [1, 2]) shotChecks(ok, `${tag} shot ${n}`, shot(), n === 1);
    const used = pl.stand_ins_in_use();
    // (the still states, the default since 4.1.33 round 3; on E146 and E147 too since 4.1.35)
    const route = take.still ? ['H-STBSEQ', 'S-STLCAP', 'S-TAKEBC'] : ['S-TAKECMPL'];
    ok(take.still && ['S-FCSREQ', 'S-TAKEAE', 'S-TAKEPIC', 'H-TAKEMAIN', 'H-TAKEFOCUS', 'H-TAKEINIT', 'S-TAKEREQ', ...route].every((n) => used.includes(n)) && !['S-AFRESULT', 'S-RELSEQ', 'S-TAKERDY', ...(take.still ? ['S-TAKECMPL'] : ['H-STBSEQ', 'S-STLCAP', 'S-TAKEBC'])].some((n) => used.includes(n)),
      `${tag}: the stand-ins (the still states ${take.still ? 'on' : 'off'}): ${used.filter((n) => /TAKE|RELSEQ|AFRES|FCS|STB|STL/.test(n)).join(' ')}`);
    ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  // the mutant takepic-hold: S-TAKEPIC's hold before TAKE_MAIN (the default until 4.1.33 round 3)
  const htag = '--take native, the mutant takepic-hold';
  x = null;
  try {
    x = await open({ x_mutant: 'takepic-hold' });
    const { pl, take, idle, shot } = x;
    ok(!take.still, `${htag}: the still states off`);
    idle(1000);
    for (const n of [1, 2]) shotChecks(ok, `${htag} shot ${n}`, shot(), n === 1, true);
    const used = pl.stand_ins_in_use();
    ok(used.includes('S-TAKECMPL') && !['H-STBSEQ', 'S-STLCAP', 'S-TAKEBC'].some((n) => used.includes(n)), `${htag}: S-TAKECMPL, none of the still states' stand-ins: ${used.filter((n) => /TAKECMPL|STB|STL|TAKEBC/.test(n)).join(' ')}`);
  } catch (e) { bad.push(`${htag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

// the still states (take_still, 4.1.33; the default since round 3; E146 and E147 since 4.1.35, their addresses by the
// port's map): S2's take-picture request reaches TAKE_MAIN, which walks RdyFcsTake,
// StlRdy1 and StlRdy2 natively (STB_SEQ's command 1 natively, H-STBSEQ; the still request 7's events, S-STLCAP; BC's
// command 7, S-TAKEBC) and enters StlTake, where the capture's request 7 (0x503b89f7) stops the run; the mutant
// no-takebc leaves StlRdy2 waiting on the pending bit 0x20000 (token 55)
export async function stillSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const mutant of [null, 'no-takebc']) {
    const tag = `--take native, take_still${mutant ? ` (mutant ${mutant})` : ''}`;
    let x = null;
    try {
      x = await open(mutant ? { x_mutant: mutant } : {}, true);
      const { pl, s, lab, ca, take, idle, seq, state, rv } = x;
      const { mec, stbunit } = lab.sim.m.devices;
      ok(take.still && take.stbseq_tid !== null && mec.mec.words.get(0x2c) === 4 && stbunit.words.get(0x24) === 1 && stbunit.words.get(0x0) === 1,
        `${tag}: H-STBSEQ: STB_SEQ's init left the mechanism unit's +0x02c at 4 and the strobe unit's +0x024 at 1 (closed), STB_SEQ waits: ${JSON.stringify([mec.status(), stbunit.status()])}`);
      idle(1000);
      seq.length = 0; s.key('s1', 'down'); ca.pump(); idle(600);
      ok(JSON.stringify(seq.splice(0)) === JSON.stringify(S1_AF) && state() === 'RdyTrig2Wait', `${tag}: S1 as on the default route, TAKE_MAIN in RdyTrig2Wait: ${state()}`);
      const r0 = take.requests.length;
      let stop = null;
      try { s.key('s2', 'down'); ca.pump(); idle(700); } catch (e) { stop = e.message; }
      const rq = take.requests.slice(r0);
      const took = (q, k = -1) => has(rq, (r, j) => j > k && r.dir === 'in' && r.task === 'TAKE_MAIN' && q(r));
      const c11 = took((r) => r.queue === 'TAKE_EXEC' && r.command === 11 && r.state === 5);
      const stb = has(rq, (r, j) => j > c11 && r.dir === 'out' && r.name === 'STB_SEQ' && r.command === 1 && r.token === 45 && r.answer === 'native');
      const t45 = took((r) => r.queue === 'TAKE_POST' && r.token === 45 && r.state === 13, stb);
      ok(c11 >= 0 && stb > c11 && t45 > stb, `${tag}: TAKE_MAIN takes TAKE_EXEC 11 in RdyTrig2Wait; StlRdy2's STB_SEQ command 1 natively, its reply (token 45) taken in StlRdy2: ${c11} ${stb} ${t45}`);
      const cap = has(rq, (r) => /StlRdy2, the still/.test(r.name ?? '') && /^S-STLCAP/.test(r.answer));
      const toks = [0x57, 0x17, 0x16].map((t) => took((r) => r.queue === 'mailbox' && r.token === t && r.state === 13, cap));
      ok(cap > c11 && toks.every((k) => k > cap) && toks[0] < toks[1] && toks[1] < toks[2], `${tag}: S-STLCAP: the still request 7's tokens 87, 23 and 22 taken in StlRdy2 in that order: ${cap} ${toks}`);
      const bc = has(rq, (r) => r.name === 'BC API command 7');
      const t55 = took((r) => r.queue === 'mailbox' && r.token === 55 && r.state === 13);
      if (!mutant) {
        ok(bc > c11 && /^S-TAKEBC/.test(rq[bc].answer) && t55 > bc, `${tag}: S-TAKEBC answers BC's command 7, TAKE_MAIN takes token 55 in StlRdy2: ${bc} ${t55}`);
        // round 2: StlTake to StlEnd2 natively, S-TAKEPIC at StlTake's capture request
        const capq = has(rq, (r) => /StlTake, the capture, type 1/.test(r.name ?? '') && /^S-TAKEPIC/.test(r.answer));
        const rdq = has(rq, (r) => /StlTake, the readout, type 6/.test(r.name ?? '') && /^S-TAKEPIC/.test(r.answer));
        ok(stop === null && capq > t55 && rdq > capq, `${tag}: S-TAKEPIC takes StlTake's capture request 7 (type 1) and the readout's (type 6): ${capq} ${rdq} ${(stop ?? '').slice(0, 200)}`);
        const bcx = [[2, 58], [25, 61]].map(([c, t]) => has(rq, (r, j) => j > capq && r.dir === 'out' && r.name === 'BC_EXEC' && r.command === c && r.token === t && /^S-TAKEREQ: BC's reply/.test(r.answer)));
        ok(bcx.every((k) => k > capq), `${tag}: StlTake's BC_EXEC 2 (token 58, then its driver completion) and 25 (token 61) in BC's reply form: ${bcx}`);
        const states = [19, 20].map((st) => took((r) => r.state === st, capq));
        const reply = has(rq, (r, j) => j > capq && r.dir === 'out' && r.task === 'TAKE_MAIN' && r.queue === 6 && /^S-TAKEPIC: TAKE_MAIN's reply/.test(r.answer));
        const cmpl = has(rq, (r, j) => j > reply && r.dir === 'out' && r.task === 'TAKE_MAIN' && r.event === 0x04080033 && r.from === STLEND2_EVENT);
        ok(states.every((k) => k > capq) && reply > capq && cmpl > reply, `${tag}: TAKE_MAIN walks StlEnd1 and StlEnd2, its reply after the lab's picture, StlEnd2's take-complete event 0x04080033 natively: ${states} ${reply} ${cmpl}`);
        ok(ca.card_images() === 1 && seq.includes('106:791') && seq.includes('106:790') && seq.includes('109:786'), `${tag}: the picture on the card; 791, 790 and 786: ${ca.card_images()} ${seq}`);
        try { s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(3000); } catch (e) { stop = e.message; }
        // (the shot's BufferFree 782: at the releases with the rec view, within S2 in phase 109 without it, S2_NORV)
        ok(stop === null && state() === 'Idle' && seq.includes(rv() ? '101:782' : '109:782'), `${tag}: the releases back to STANDBY, TAKE_MAIN Idle, the shot's 782 ${rv() ? 'at the releases' : 'in phase 109 (no rec view)'}: ${state()} ${seq} ${(stop ?? '').slice(0, 200)}`);
        const used = pl.stand_ins_in_use();
        ok(['H-STBSEQ', 'S-STLCAP', 'S-TAKEBC', 'S-TAKEPIC'].every((n) => used.includes(n)) && !used.includes('S-TAKECMPL') && !used.includes('S-AFMKNT') && s.storage.rec.take_fill_runs === 0, `${tag}: the stand-ins (no S-TAKECMPL, no S-AFMKNT, H-TAKEFILLS not run: TAKE_MAIN's own fills): ${used.filter((n) => /STB|STL|BC|TAKEPIC|TAKECMPL|AFMKNT/.test(n)).join(' ')} ${s.storage.rec.take_fill_runs}`);
        ok(take.exp601_calls === 1, `${tag}: S-TAKEAE's 0x601 callback once: ${take.exp601_calls}`);
      } else {
        ok(bc < 0 && t55 < 0 && stop === null && state() === 'StlRdy2' && (lab.sim.u32(MAIN_PENDING) >>> 0) === 0x20000, `${tag}: BC's command 7 runs natively, no token 55: TAKE_MAIN waits in StlRdy2 on 0x20000: ${state()} ${h8(lab.sim.u32(MAIN_PENDING))} ${stop ?? ''}`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  // round 3 (4.1.33): S1 and S2 released 30 ms into the still: TAKE_MAIN keeps the stop (0x62a4b5b0), its still end
  // asks TAKE_EXPOSE's 0x50594512 (5 -> 1), StlTake sends TAKE_FOCUS RELEASE_END and StlEnd2 goes to RdyAbort, which
  // skips its TAKE_FOCUS 0x401 (0x503c3cce..0x503c3cea); the next S1 is refused nowhere. The shot's 782 below follows
  // the end of its rec view, so the session starts at the selfie position (the mutant monpins-selfie: MODE_RECVIEW 30,
  // docs/hle-gaps/4.7.md 4.7.24; at the normal start 782 comes within S2, S2_NORV). Twice: with the power manager's
  // status publish where the session has it (none in the releases' wait of any body now, X), and with the same event
  // given to the firmware's module event post by the test once the shot's 786 is in
  for (const post of [false, true]) {
    const tag = `--take native, the still with S1 released during it${post ? ', the status event posted after 786' : ''}`;
    let x = null;
    try {
      x = await open({ x_mutant: 'monpins-selfie' }, true);
      const { lab, s, ca, take, idle, seq, state, rv } = x;
      ok(rv(), `${tag}: the selfie start's rec view on (MODE_RECVIEW ${lab.get(settingNames(MODEL).id('MODE_RECVIEW'))})`);
      const refused = () => lab.kernel.errors.filter(([c]) => (c >>> 0) === EXPOSE_REFUSED).length;
      // the power manager's status publish (POWER_STATUS through the module event post): whether it fell after the
      // shot's 786, i.e. in the releases' wait
      const pubs = [];
      lab.wrap(MODULE_EVENT_POST, (prev) => (h, r) => { if ((r.d0 >>> 0) === POWER_STATUS) pubs.push(seq.includes('101:786')); return prev(h, r); });
      idle(1000);
      s.key('s1', 'down'); ca.pump(); idle(600);
      const r0 = take.requests.length;
      const q0 = seq.length;
      // (the 30 ms is the lab's: S2 through its GIO pin (H-GIOKEYS' inputs, 2026-12-14) reached UI_IN's old state 84
      // ms into its step here and its release 25 ms into its own (X, E146 and E147; why the press takes 84 ms in the
      // still is not traced), too late for the still's stop, so S2's steps take S-KEYBITS' pushes from here, as the
      // mutant no-giopress, whose slot monpins-selfie holds)
      s.gio_route = null;
      s.key('s2', 'down'); ca.pump(); idle(30); s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump();
      if (post) {
        for (let i = 0; i < 60 && !seq.includes('101:786'); i++) idle(50);
        lab.call(MODULE_EVENT_POST, { d0: POWER_STATUS, d1: 0x200, a0: 0 }, null, null, 50000000); s.settle('the test\'s status event');   // (as 0x500445d9..0x500445e1 posts it, D)
      }
      idle(post ? 1000 : 3000);                  // (short of the rec view's own end, 3 s after 786, which brings 1168 and 782, X)
      const rq = take.requests.slice(r0), releases = seq.slice(q0), afterShot = pubs.includes(true);
      const fe = rq.find((q) => q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_FOCUS' && q.token === 0x53);
      const f401 = rq.some((q) => q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_FOCUS' && q.command === 0x401);
      const e0 = refused();
      ok(ca.card_images() === 1 && state() === 'Idle' && fe?.command === 0xE01 && !f401 && lab.sim.read(EXPOSE_STATE, 1)[0] === 1,
        `${tag}: a picture, TAKE_MAIN Idle, StlTake's TAKE_FOCUS RELEASE_END (${h8(fe?.command ?? 0)}), no 0x401, TAKE_EXPOSE back at 1 (${lab.sim.read(EXPOSE_STATE, 1)[0]}): ${ca.card_images()} ${state()}`);
      // the shot's BufferFree 782 follows the end of its rec view: where the power manager's status publish falls after
      // the shot (786) and the body's cancel check lets its key cancel the rec view (E143; RECVIEW_KEPT), at the
      // releases; else at the next S1, in phase 102 after 826 (4.1.19's free at the next S1). Where the publish falls is
      // the 1 s poll's phase at the test's S1 (X, 4.1.36, 4.1.39)
      if (RECVIEW_KEPT) {
        const { runtime } = await import('../src/lab/hle.mjs');
        const [site, code] = RECVIEW_KEPT, b = [...lab.sim.read(runtime(site), 8)];
        ok(JSON.stringify(b) === JSON.stringify([0xfc, 0xcb, code, 0, 0, 3, 0xc8, b[7]]), `${tag}: ${h8(site)} is the cancel check's cmp 0x30000${code.toString(16)},d3; beq (${b.map((x) => x.toString(16)).join(' ')})`);
      }
      const cancels = afterShot && !RECVIEW_KEPT;
      if (post) ok(afterShot, `${tag}: the event fell after 786 (${pubs}): ${releases}`);
      const at782 = releases.indexOf('101:782');
      ok(cancels ? at782 > releases.indexOf('101:786') : at782 < 0, `${tag}: 782 at the releases ${cancels ? 'after 786, the status published after the shot' : `not, the status published ${afterShot ? 'after the shot and its key keeping the rec view' : 'before the shot'}`}: ${releases}`);
      seq.length = 0; s.key('s1', 'down'); ca.pump(); idle(600);
      const s1 = seq.splice(0), want = cancels ? S1_AF : ['101:826', '102:782', ...S1_AF.slice(1)];
      ok(JSON.stringify(s1) === JSON.stringify(want) && refused() === e0,
        `${tag}: the next S1 as the first${cancels ? '' : ', 782 in 102 after 826'} (${s1}), no 0x0e001f04 (${refused() - e0})`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  // the mutant no-aehold: the 0x601's AE answered after its step (round 2's order): StlTake's TAKE_FOCUS RELEASE_END,
  // TAKE_EXPOSE left in 5 (the still end finds the AE ended: 0x50591b10..0x50591b24), and the next S1's 0x400 refused
  {
    const tag = '--take native, the mutant no-aehold';
    let x = null;
    try {
      x = await open({ x_mutant: 'no-aehold' }, true);
      const { lab, s, ca, take, idle } = x;
      const refused = () => lab.kernel.errors.filter(([c]) => (c >>> 0) === EXPOSE_REFUSED).length;
      idle(1000);
      s.key('s1', 'down'); ca.pump(); idle(600);
      const r0 = take.requests.length;
      s.key('s2', 'down'); ca.pump(); idle(700); s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(3000);
      const fe = take.requests.slice(r0).find((q) => q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_FOCUS' && q.token === 0x53);
      const st = lab.sim.read(EXPOSE_STATE, 1)[0], e0 = refused();
      s.key('s1', 'down'); ca.pump(); idle(600);
      ok(ca.card_images() === 1 && fe?.command === 0xE01 && st === 5 && refused() > e0,
        `${tag}: StlTake's TAKE_FOCUS ${h8(fe?.command ?? 0)}, TAKE_EXPOSE left in ${st}, the next S1 refused (${refused() - e0} times 0x0e001f04)`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

export async function throughSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = '--take native, the through start';
  let x = null;
  try {
    x = await open();
    const { pl, take, idle, shot, press } = x;
    idle(1000);
    for (const [what, key] of [['the menu\'s close', 'menu'], ['the return from playback', 'play']]) {
      const r0 = take.requests.length;
      press(key); idle(1500); press(key); idle(1500);
      const rq = take.requests.slice(r0);
      const lv = has(rq, (q) => q.dir === 'in' && q.task === 'TAKE_FOCUS' && q.command === 0x700);
      const fm = has(rq, (q, k) => k > lv && q.name === 'FCS_MOVIE_EXEC' && q.command === 0x1700 && /^S-FCSREQ/.test(q.answer));
      const fi = has(rq, (q, k) => k > lv && q.name === 'FCS_IP_EXEC' && q.command === 0x1700 && /^S-FCSREQ/.test(q.answer));
      ok(lv >= 0 && fm > lv && fi > lv, `${tag}, ${what}: TAKE_FOCUS's LV_START asks FCS_MOVIE_EXEC and FCS_IP_EXEC 0x1700, S-FCSREQ answers: ${lv} ${fm} ${fi}`);
      if (key === 'play') ok(rq.some((q) => /the through start\), its end/.test(q.name) && /^S-TAKECAM/.test(q.answer)) && rq.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 26),
        `${tag}, ${what}: TAKE_FUNC's through stop (command 26) ends the through request, S-TAKECAM calls its completion`);
      const o = shot();
      shotChecks(ok, `${tag}, after ${what}`, o);
      ok(o.rq.some((q) => q.name === 'FCS_MOVIE_EXEC' && q.command === 0x1100 && /^S-FCSREQ/.test(q.answer)) === SW1, `${tag}, after ${what}: S1's RELEASE_READY_START ${SW1 ? 'makes' : 'makes no (MF)'} AF library's request FCS_MOVIE_EXEC 0x1100 (S-FCSREQ)`);
    }
    ok(pl.stand_ins_in_use().includes('S-FCSREQ') && pl.phase === 'running', `${tag}: S-FCSREQ in use; the session runs on (${pl.phase})`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

export async function recSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // after the power-on, and after a menu's open and close: the dial's change asks TAKE_FUNC 29 -> TAKE_FUNC_CP 85,
  // which waits for the through frame path's flag (S-THRREADY, 4.1.31); and with the through image's frames (S-THRSRC,
  // 4.2.18), where TAKE's own request to BC sets it (the setter's guard store at 0x506ddf2b) and S-THRREADY is not used
  for (const how of ON_LAB_MODEL ? ['', ' after the menu\'s close', ', the through image\'s frames'] : ['']) {
  const menu = how.includes('menu'), frames = how.includes('frames');
  const tag = `--take native, REC at ${ON_LAB_MODEL ? 'Movie' : 'P'}${how}`;
  let x = null;
  try {
    x = await open({}, false, frames);
    const { pl, s, ca, take, idle, dial, seq, shot, press } = x, guards = [], sim = x.lab.sim;
    if (frames) x.lab.observe(THR.store, () => guards.push(x.lab.lab_time()), 'test: the announcement\'s guard store');
    idle(1000);
    if (menu) { press('menu'); idle(1500); press('menu'); idle(1500); }
    // (E146 and E147, 4.1.34: REC at P alone. E146's dial to Movie with CPU 2 native waits for CPU 2's reply to the
    // GUI's post on either TAKE route (X), CPU 2's audio side being E143's (the audio port, A-AUDIO-2); E147's dial has
    // no Movie, its still / movie switch moves it)
    if (ON_LAB_MODEL) {
    const d0 = take.requests.length;
    dial('MOVIE'); idle(1500);
    const drq = take.requests.slice(d0);
    const cp = drq.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC_CP' && q.command === 85), answered = drq.some((q) => /^S-THRREADY/.test(q.answer ?? ''));
    if (frames) {
      ok(cp && !answered && take.thr_ready_sets === 0 && !pl.stand_ins_in_use().includes('S-THRREADY') && guards.length === 1 && sim.read(THR.guard, 1)[0] === 1 && pl.stand_ins_in_use().includes('S-THRSRC'),
        `${tag}: the dial's change: TAKE_FUNC_CP 85 goes on with S-THRREADY not in use, the guard set at 0x506ddf2b: ${cp} ${answered} ${take.thr_ready_sets} ${guards.length}`);
      // 60 frames and more, then the through image's stop (PLAY): every entry and every context is back
      const n0 = take.thr_run.frames;
      for (let k = 0; k < 100 && take.thr_run.frames - n0 < 60; k++) idle(50);      // (at most one a slice)
      const n = take.thr_run.frames - n0;
      press('play'); idle(1000);
      const ids = Array.from({ length: 6 }, (_, k) => sim.u32(THR.entries + 368 * k) >>> 0), free = sim.read((sim.u32(THR.contexts) >>> 0) + 12, 1)[0];
      const logs = x.lab.kernel.errors.map(([c]) => c >>> 0).filter((c) => [0x250029, 0x250031].includes(c >>> 8));
      ok(n >= 60 && ids.every((id) => id === 0xFFFFFFFF) && free === 5 && logs.length === 0, `${tag}: ${n} frames and a stop leave six entries free (${ids.map((v) => v.toString(16))}), five contexts in the list (${free}) and no log 0x250029xx or 0x250031xx (${logs.map((v) => v.toString(16))})`);
      press('play'); idle(1500);
    } else ok(cp && answered, `${tag}: the dial's change: TAKE_FUNC_CP 85 waits for the through frame path's flag, S-THRREADY sets it`);
    const r0 = take.requests.length;
    seq.length = 0;
    s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(3000);
    const start = seq.splice(0), rq = take.requests.slice(r0);
    ok(['113:794', '113:344', '114:340'].every((e) => start.includes(e)) && start.some((e) => e.startsWith('115:')), `${tag}: the prepare's take-ready (794), RecReady (344) in 113, the recording's start (340) in 114, phase 115: ${start}`);
    ok(rq.some((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 2) && rq.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 30),
      `${tag}: TAKE_MAIN takes the prepare (TAKE_EXEC 2), TAKE_FUNC takes command 30`);
    ok(!rq.some((q) => q.name === 'through frame-path flag'), `${tag}: no through-frame wait at REC (the dial's change made the movie live view; REC at P waits, recAtPSession)`);
    const r1 = take.requests.length;
    s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(2000);
    const stop = seq.splice(0), rq2 = take.requests.slice(r1);
    ok(['115:1097', '117:341'].every((e) => stop.includes(e)) && stop.at(-1)?.startsWith('101:'), `${tag}: the stop: 1097 in 115, 341 in 117, back in STANDBY: ${stop}`);
    ok(rq2.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 31) && rq2.some((q) => q.dir === 'out' && q.name === 'MOV_COMMAND' && q.command === 17 && /TAKE_FUNC_POST/.test(q.answer)),
      `${tag}: TAKE_FUNC 31 posts MOV_COMMAND 17, answered on TAKE_FUNC_POST`);
    dial('P'); idle(1500);
    const o = shot();
    ok(o.pics === 1 && o.state === 'Idle', `${tag}: back at P a full shot takes a picture (${o.pics}), TAKE_MAIN in ${o.state}`);
    }
    // REC at P (4.1.32's CA53_POWER_MNG_REQ note): TAKE_FUNC 29 at REC's up asks TAKE_POWER_MANAGER slot 1 (the A53)
    // state 2, whose request to CPU 1's SYS_CA53_PWR_MNG (0x1018) S-TAKEREQ answers in the manager's form; the reply
    // ends the slot's change (state 2, not busy); REC again asks state 0 the same way
    if (!menu && !frames) {
      const slot = () => [...x.lab.sim.read(TPM_SLOT1, 4)];
      for (const [n, cmd, st] of [[1, 1, 2], [2, 0, 0]]) {
        const r2 = take.requests.length;
        s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(n === 1 ? 3000 : 2000);
        const ca53 = take.requests.slice(r2).filter((q) => q.name === 'CA53_POWER_MNG_REQ'), sl = slot();
        // (E147: REC at P asks TAKE_POWER_MANAGER nothing, X; which of 4.1.32's settings 61633 and 7729 differs is not read)
        if (MODEL === 'E147') { ok(ca53.length === 0 && sl.join() === '0,0,0,0', `${tag}: REC ${n} at P: no CA53_POWER_MNG_REQ on E147: ${JSON.stringify(ca53)} slot ${sl}`); continue; }
        ok(ca53.length === 1 && ca53[0].task === 'TAKE_POWER_MANAGER' && ca53[0].command === cmd && ca53[0].token === 1 && /^reply \{1, token 0x1, 0x[0-9a-f]+\} to TAKE_POWER_MANAGER_POST/.test(ca53[0].answer) && sl[0] === st && sl[1] === st && sl[3] === 0,
          `${tag}: REC ${n} at P: TAKE_POWER_MANAGER asks CA53_POWER_MNG_REQ ${cmd}, S-TAKEREQ replies, slot 1 in state ${st} and not busy: ${JSON.stringify(ca53)} slot ${sl}`);
      }
    }
    ok(!pl.stand_ins_in_use().includes('S-TAKERDY') && pl.phase === 'running', `${tag}: no S-TAKERDY; the session runs on (${pl.phase})`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  }
  return { checks, bad };
}

// REC at the mode dial's P (docs/hle-gaps/4.3.md 4.3.50): the REC key's function in still modes is the setting
// MODE_CUSTOM_SW_2 (the key table's row of key 11, E143's 0x612c36bc; ids by the body's own name table), whose
// blank-store default makes REC at P function HIGHRES on E143 and E146 (754) and RECORDING_MOVIE on E147 (44; X).
// The function's name is its row in the image's function name table ({id, 2, name} rows from NONE's, found by the
// rule funcNames below). HIGHRES toggles High Res Shot (MODE_PIXSHIFT_SR_MENU) and starts no movie; RECORDING_MOVIE
// at P goes the components' movie route (MovieOn, MOV_READY) and the prepare's take-ready runs in TAKE_MAIN. Its
// TAKE_FUNC 80 is the first live-view mode update to movie there and waits in TAKE_FUNC for the through frame bit,
// which S-THRREADY sets (4.3.63); unanswered (thrready-cp-only) TAKE_MAIN waits for TAKE_FUNC's reply, posts no
// take-ready event and the sequence is left in MOV_READY
const FUNC_DIRECT_RUN = A(0x51068E37);
const PHASE_STILL = 101, PHASE_MOV_READY = 113, MOVIE_ON = 829, REC_READY = 344, TAKE_READY_EVENT = 0x04080032;
function funcNames(image, base) {
  const b = Buffer.from(image.buffer, image.byteOffset, image.byteLength), s = b.indexOf(Buffer.from('NONE\0TEST_TAKE\0'));
  if (s < 0) throw new Error('funcNames: no NONE / TEST_TAKE strings in the image');
  for (let i = 0; i + 24 <= b.length; i += 4) {
    if (b.readUInt32LE(i) !== 0 || b.readUInt32LE(i + 4) !== 0 || b.readUInt32LE(i + 8) !== base + s || b.readUInt32LE(i + 12) !== 1 || b.readUInt32LE(i + 16) !== 2 || b.readUInt32LE(i + 20) !== base + s + 5) continue;
    const names = new Map();
    for (let o = i; o + 12 <= b.length; o += 12) {
      const id = b.readUInt32LE(o), p = b.readUInt32LE(o + 8) - base;
      if (p < 0 || p >= b.length || id > 1000) break;
      let t = ''; for (let k = p; b[k] && t.length < 48; k++) t += String.fromCharCode(b[k]);
      names.set(id, t);
    }
    return names;
  }
  throw new Error('funcNames: no {0, 0, NONE}, {1, 2, TEST_TAKE} rows in the image');
}
export async function recAtPSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { IMAGE_BASE, fact } = await import('../src/fw/model.mjs');
  const names = funcNames(loadImage(), IMAGE_BASE), ids = settingNames(MODEL);
  const SW2 = ids.id('MODE_CUSTOM_SW_2'), PIXSHIFT = ids.id('MODE_PIXSHIFT_SR_MENU');
  const fd = fact('func_direct.id', { sp: 28 });
  // the body's default; on E143 and E146 also MODE_CUSTOM_SW_2 set to REC (44) through the settings' setter and the
  // dial's step to another position and back (the components' trigger set follows the mode change; E146's to A, its
  // Movie waits for CPU 2, recSession); then the control
  const REC44 = MODEL === 'E147' ? null : 44;
  for (const [assign, mutant] of [...(REC44 === null ? [] : [[null, null]]), [REC44, null], [REC44, 'thrready-cp-only']]) {
    const tag = `--take native, REC at P${assign === null ? '' : `, MODE_CUSTOM_SW_2 = ${assign}`}${mutant ? `, the mutant ${mutant}` : ''}`;
    let x = null;
    try {
      x = await open(mutant ? { x_mutant: mutant } : {});
      const { pl, s, lab, ca, take, idle, dial, seq, state, shot } = x;
      const funcs = [];
      lab.observe(FUNC_DIRECT_RUN, (l, r) => funcs.push(fd.reg ? r[fd.reg] >>> 0 : lab.sim.u32((r.sp >>> 0) + fd.sp)), 'test: the function direct\'s id');
      idle(1000);
      if (assign !== null) {
        const { API_SET } = await import('../src/lab/menu.mjs');
        lab.call(API_SET, { d0: SW2, d1: assign }, null, null, 50000000);
        s.settle('test MODE_CUSTOM_SW_2');
        idle(300); dial(ON_LAB_MODEL ? 'MOVIE' : 'A'); idle(1500); dial('P'); idle(1500);
      }
      const sw2 = lab.get(SW2), sr0 = lab.get(PIXSHIFT), r0 = take.requests.length;
      seq.length = 0; funcs.length = 0;
      s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(3000);
      const first = seq.splice(0), f1 = funcs.splice(0), rq = take.requests.slice(r0), fname = names.get(f1[0]);
      const want = MODEL === 'E147' || assign !== null ? 'RECORDING_MOVIE' : 'HIGHRES';
      ok(f1.length >= 1 && f1.every((f) => f === f1[0]) && fname === want, `${tag}: MODE_CUSTOM_SW_2 ${sw2}: REC at P runs function ${f1} (${fname}; want ${want})`);
      if (want === 'HIGHRES') {
        const sr1 = lab.get(PIXSHIFT);
        ok(sr0 === 0 && sr1 !== 0, `${tag}: HIGHRES turns High Res Shot on: MODE_PIXSHIFT_SR_MENU ${sr0} -> ${sr1}`);
        ok(first.length > 0 && first.every((e) => e.startsWith(`${PHASE_STILL}:`) && e !== `${PHASE_STILL}:${MOVIE_ON}`) && !rq.some((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 2),
          `${tag}: no movie: every sequence event in STANDBY (101), no MovieOn (829), no prepare (TAKE_EXEC 2): ${first.slice(0, 10)}`);
        seq.length = 0;
        s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(2000);
        ok(lab.get(PIXSHIFT) === 0 && funcs.length === 1 && funcs[0] === f1[0] && seq.every((e) => e.startsWith(`${PHASE_STILL}:`)), `${tag}: the second REC turns it off: MODE_PIXSHIFT_SR_MENU ${lab.get(PIXSHIFT)}, functions ${funcs}, ${seq.slice(0, 8)}`);
      } else {
        const on = first.indexOf(`${PHASE_STILL}:${MOVIE_ON}`);
        ok(on >= 0 && first[on + 1]?.startsWith(`${PHASE_MOV_READY}:`), `${tag}: REC at P is MovieOn (829) in 101, then MOV_READY (113): ${first.slice(0, 10)}`);
        const prep = rq.findIndex((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 2);
        ok(prep >= 0 && rq[prep].state === 0, `${tag}: TAKE_MAIN takes the prepare (TAKE_EXEC 2) in Idle: ${JSON.stringify(rq[prep])}`);
        const waits = (l) => l.filter((q) => q.name === 'through frame-path flag' && q.task === 'TAKE_FUNC' && /^S-THRREADY/.test(q.answer));
        const ev = rq.findIndex((q) => q.dir === 'out' && q.task === 'TAKE_MAIN' && q.event === TAKE_READY_EVENT);
        if (mutant) {
          ok(waits(rq).length === 0 && ev < 0 && !first.includes(`${PHASE_MOV_READY}:${REC_READY}`) && first.at(-1)?.startsWith(`${PHASE_MOV_READY}:`),
            `${tag}: TAKE_FUNC 80's wait unanswered: no 0x04080032, no RecReady (344), left in MOV_READY (113): ${first.slice(-6)}, TAKE_MAIN in ${state()}`);
        } else {
          const w = rq.indexOf(waits(rq)[0]);
          ok(waits(rq).length === 1 && w > prep && ev > w, `${tag}: the prepare's TAKE_FUNC 80 waits once for the through frame bit (S-THRREADY), then TAKE_MAIN posts 0x04080032: ${prep} ${w} ${ev}`);
          const started = (l) => ['113:794', `${PHASE_MOV_READY}:${REC_READY}`, '114:340'].every((e) => l.includes(e)) && l.at(-1)?.startsWith('115:');
          const rec = (ms) => { seq.length = 0; s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(ms); return seq.splice(0); };
          const stopped = (l) => ['115:1097', '117:341'].every((e) => l.includes(e)) && l.at(-1)?.startsWith(`${PHASE_STILL}:`);
          ok(started(first), `${tag}: 794 and RecReady (344) in 113, the start (340) in 114, MOV_RECORDING (115): ${first}`);
          const stop = rec(2000), again = rec(3000), stop2 = rec(2000);
          ok(stopped(stop), `${tag}: the second REC stops it: 1097 in 115, 341 in 117, back in STANDBY: ${stop}`);
          ok(started(again) && stopped(stop2), `${tag}: a second recording starts and stops: ${again} / ${stop2}`);
          const o = shot();
          ok(o.pics === 1 && o.state === 'Idle', `${tag}: after it a full shot takes a picture (${o.pics}), TAKE_MAIN in ${o.state}`);
        }
      }
      ok(pl.phase === 'running', `${tag}: the session runs on (${pl.phase})`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// the power lever's off and a power-on on the native route (4.1.32's power-cycle note): TAKE_FUNC_CP's stop (its command
// 1) asks BC_EXEC command 1, whose parameter holds no completion (BC's command 1 reads none: S-TAKEREQ replies with its
// token 0x40 alone), and LENS_EXEC 2, LENS_MAIN's camera-off, which saves the lens data cache (S-LENSNAND: two areas
// erased and written) and sends the lens type 5's b1 ff [01 00]; the power-on's start asks BC_EXEC with TAKE's
// completion again. Control: the mutant bc-completion-all (the completion called for every BC_EXEC command) stops the
// power-off at the stop's command 1 and its 0xffffffff
export async function powerSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  let tag = '--take native power on in movie mode';
  let x = null;
  // the power-on in movie mode (the dial's Movie; E147's still / movie switch at movie, position 1), E143, E146 and E147
  // (4.1.41): TAKE_FUNC's through start waits on TAKE_FUNC_CP's flag for the through frame bit, which S-THRREADY sets
  // after the start's step; the start reaches the movie standby's shooting screen and the lever's off makes the
  // application's power-off. Control: a Player opened with the mutant no-thrready on the positions that off left stays
  // on the power-on screen and the lever's off makes no power-off
  let left = null;
  try {
    x = await open();
    const { pl, idle, dial } = x;
    idle(1000);
    if (MODEL === 'E147') pl.run_input({ type: 'switch', id: 'still_movie', value: 1 }); else dial('MOVIE');
    pl.session.camapp.pump(); idle(1500);
    pl.power('off');
    left = pl.off_positions;
    pl.control({ type: 'control', op: 'power', value: 1 });
    pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
    const st = pl.session.status(), waits = pl.session.camapp.take.requests.filter((q) => q.name === 'through frame-path flag');
    ok(st.gui_name === 'SS_COMMON/ID_ST_CA_REQ_DISP' && pl.session.get(44) === 1 && waits.length === 1 && waits[0].task === 'TAKE_FUNC' && /^S-THRREADY/.test(waits[0].answer),
      `${tag}: the start reaches ${st.gui_name} (panel ${st.panel}) in movie mode (44: ${pl.session.get(44)}), TAKE_FUNC's through-frame wait answered by S-THRREADY: ${JSON.stringify(waits.map((q) => [q.task, q.answer]))}`);
    let err = null;
    try { pl.power('off'); } catch (e) { err = e.message; }
    ok(err === null, `${tag}: the lever's off makes the application's power-off: ${String(err).slice(0, 200)}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  if (x?.pl.session) x.pl.close_session();
  tag = 'the mutant no-thrready, a power-on in movie mode';
  try {
    const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
    const { Player } = await import('../src/lab/player.mjs');
    const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, x_mutant: 'no-thrready' }, env);
    pl.off_positions = left;
    pl.open_session();
    pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
    const st = pl.session.status();
    let err = null;
    try { pl.power('off'); } catch (e) { err = e.message; }
    ok(left !== null && st.gui_name === 'SS_COMMON/ID_ST_POWER_ON' && /H-POWER: the application called shutDown 0/.test(err ?? ''),
      `${tag}: the start stays on ${st.gui_name}, the lever's off makes no power-off: ${String(err).slice(0, 200)}`);
    if (pl.session) pl.close_session();
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  tag = '--take native power off and on';
  x = null;
  // (E146 and E147 start with the USB cable in, where under camapp 3 the lever's off makes no power-off, play.mjs
  // power_kept_on, and a start with no cable needs the sub-CPU's model, E143's alone: not run there, 4.1.34)
  if (!ON_LAB_MODEL) return { checks, bad };
  try {
    x = await open();
    const { pl, s, take, idle } = x;
    idle(1000);
    const r0 = take.requests.length, lens = s.lens;
    pl.power('off');
    const rq = take.requests.slice(r0), stop = has(rq, (q) => q.dir === 'in' && q.task === 'TAKE_FUNC_CP' && q.command === 1);
    const bc = rq.find((q, k) => k > stop && q.task === 'TAKE_FUNC_CP' && q.name === 'BC_EXEC');
    const saved = lens.log.filter(([k]) => k === 'nand').map(([, d]) => d.split(' from ')[0]);
    ok(stop >= 0 && bc?.command === 1 && bc.token === 0x40 && /^reply \{0, token 0x40, 0\} to TAKE_FUNC_CP_POST$/.test(bc.answer),
      `${tag}: TAKE_FUNC_CP's stop asks BC_EXEC command 1 (token 0x40), answered with the reply alone: ${JSON.stringify(bc)}`);
    ok(['erase 262144 bytes at 0x41720000', 'write 251904 bytes at 0x41720000', 'erase 262144 bytes at 0x416e0000', 'write 2048 bytes at 0x416e0000'].every((d) => saved.includes(d)) && lens.mcu.counts.get('b1 ff') === 1,
      `${tag}: LENS_MAIN's camera-off saves the lens cache (S-LENSNAND ${saved.join('; ')}) and sends b1 ff (${lens.mcu.counts.get('b1 ff')})`);
    pl.control({ type: 'control', op: 'power', value: 1 });
    const t2 = pl.session.camapp.take;
    pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
    const start = t2.requests.find((q) => q.task === 'TAKE_FUNC_CP' && q.name === 'BC_EXEC');
    ok(pl.phase === 'running' && [0, 29].includes(start?.command) && new RegExp(`then BC's callback ${h8(A(0x502CDC0B))}$`).test(start.answer),
      `${tag}: the power-on's start asks BC_EXEC ${start?.command} with TAKE's completion, the session runs (${pl.phase})`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  tag = 'the mutant bc-completion-all';
  x = null;
  try {
    x = await open({ x_mutant: 'bc-completion-all' });
    x.idle(1000);
    let err = null;
    try { x.pl.power('off'); } catch (e) { err = e.message; }
    ok(err !== null && /BC_EXEC's parameter 0x[0-9a-f]+ holds the callback 0xffffffff/.test(err), `${tag}: the power-off stops at the stop's BC_EXEC command 1: ${String(err).slice(0, 200)}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  if (x?.pl.session) x.pl.close_session();
  return { checks, bad };
}

export async function nativeControl() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // S1 alone, 600 ms, on a mutant; [sequence, TAKE_MAIN's state and pending bits, the record]
  const s1 = async (mutant, before = null) => {
    const x = await open({ x_mutant: mutant });
    try {
      x.idle(1000);
      if (before) before(x);
      const r0 = x.take.requests.length;
      x.seq.length = 0; x.s.key('s1', 'down'); x.ca.pump(); x.idle(600);
      return { seq: x.seq.splice(0), state: x.state(), pending: x.lab.sim.u32(MAIN_PENDING) >>> 0, rq: x.take.requests.slice(r0), all: x.take.requests, used: x.pl.stand_ins_in_use() };
    } finally { x.pl.close_session(); }
  };
  let tag = 'the mutant no-fcsresult';
  if (SW1) try {
    const o = await s1('no-fcsresult');
    ok(o.state === 'RdyFcsRdy1' && o.pending === 0x42 && !o.seq.includes('102:781') && !o.seq.includes('102:794'),
      `${tag}: TAKE_MAIN waits in RdyFcsRdy1 for TAKE_FOCUS's result and end (pending 0x42), no 781 or 794: ${o.state} ${h8(o.pending)} ${o.seq}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  tag = 'the mutant no-takeae';
  try {
    const o = await s1('no-takeae');
    const exp = o.all.filter((q) => q.task === 'TAKE_EXPOSE' && q.dir === 'out' && q.name === 'EXP_MOVIE' && q.answer === 'native').map((q) => h8(q.command));
    ok(exp.length > 0 && !o.seq.includes('102:794') && !o.used.includes('S-TAKEAE'),
      `${tag}: TAKE_EXPOSE's requests go to EXP_MOVIE natively (${exp.join(' ')}) and S1 brings no 794: ${o.state} ${h8(o.pending)} ${o.seq}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  tag = 'the mutant no-fcsreq';
  {
    let x = null;
    try {
      let err = null;
      try { x = await open({ x_mutant: 'no-fcsreq' }); } catch (e) { err = e.message; }
      ok(err !== null && /FCS_MOVIE_EXEC/.test(err), `${tag}: the power-on's through start stops at TAKE_FOCUS's post to FCS_MOVIE_EXEC: ${String(err).slice(0, 200)}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  tag = 'the mutant no-throughend';
  {
    let x = null;
    try {
      x = await open({ x_mutant: 'no-throughend' });
      x.idle(1000);
      const r0 = x.take.requests.length;
      x.press('menu'); x.idle(1500);
      const rq = x.take.requests.slice(r0);
      ok(rq.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 26) && !rq.some((q) => q.task === 'TAKE_FUNC' && q.dir === 'out' && q.status === 0 && /reply to the requester/.test(q.answer) && q.token === rq.find((y) => y.dir === 'in' && y.command === 26)?.token),
        `${tag}: the menu's open: TAKE_FUNC takes the through stop (command 26) and does not reply: the through request does not end`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  tag = 'the mutant no-thrready';
  if (ON_LAB_MODEL) {
    let x = null;
    try {
      x = await open({ x_mutant: 'no-thrready' });
      x.idle(1000);
      const r0 = x.take.requests.length;
      x.dial('MOVIE'); x.idle(1500);
      x.seq.length = 0;
      x.s.key('rec', 'down'); x.ca.pump(); x.idle(100); x.s.key('rec', 'up'); x.ca.pump(); x.idle(2000);
      const rq = x.take.requests.slice(r0), c85 = rq.find((q) => q.dir === 'in' && q.task === 'TAKE_FUNC_CP' && q.command === 85);
      ok(c85 && !rq.some((q) => q.task === 'TAKE_FUNC_CP' && q.dir === 'out' && q.token === c85.token && /reply to the requester/.test(q.answer)) && !x.seq.includes('113:344'),
        `${tag}: TAKE_FUNC_CP 85 does not reply, REC brings no RecReady: ${x.seq}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  // the native route and the mutant no-exposeshoot: the start's S-EXPOSE at the shooting screen (4.1.32). The GUI
  // leaves ID_ST_POWER_ON only after TAKE's power-on through start, after the start's step: S-EXPOSE runs at the
  // first pump that finds the screen, its plan (ISO 200) and the lens's zoom ring at S-SCENE's 25 mm, whose state
  // change the lens driver publishes (0x04060051) and the application takes as 0x01020001, then its GUI timer's
  // 0x03000059 (the stand-in route's start events, test_c3keys.mjs's touch at 0.6 s). The mutant keeps the start's
  // call alone: no plan, the lens at 12 mm, neither event
  // (the lookups are watched from the application's start: the lens's poll comes about 100 ms after the bring-up, so
  // 0x01020001 can fall inside the open's step, as it does on E146 with the audio hardware before the lens's start,
  // docs/hle-gaps/4.1.md 4.1.37; a watch set after the open missed it there)
  const startEvents = async (extra, tag, want) => {
    let x = null;
    const { runtime } = await import('../src/lab/hle.mjs');
    const { CamApp } = await import('../src/lab/camapp.mjs');
    const events = [], start0 = CamApp.prototype.start;
    CamApp.prototype.start = function () {
      const lab = this.s.lab, f = (l, r) => events.push(r.d0 >>> 0);
      if (lab.hooks.has(runtime(APP_LOOKUP))) lab.wrap(APP_LOOKUP, (prev) => (hh, r) => { f(lab, r); return prev(hh, r); });
      else lab.observe(APP_LOOKUP, f, 'test: the application\'s event lookup');
      return start0.call(this);
    };
    try {
      try { x = await open(extra); } finally { CamApp.prototype.start = start0; }
      const { s, lab, ca, idle } = x;
      idle(700);
      const plan0 = ca.plan;
      const got = { take: s.opts.take, native: !!(ca.take?.native_route && ca.take_native && !ca.takerdy_on), iso: plan0?.iso ?? null,
        focal: s.lens?.mcu.focal() ?? null, events: [ZOOM_EVENT, TIMER_EVENT].map((e) => events.includes(e)) };
      ok(JSON.stringify(got) === JSON.stringify(want), `${tag}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  };
  await startEvents({}, 'the start\'s S-EXPOSE at the shooting screen: the plan, the lens at 25 mm, 0x01020001 and 0x03000059 in 0.7 s',
    { take: 'native', native: true, iso: 200, focal: 25, events: [true, true] });
  await startEvents({ x_mutant: 'no-exposeshoot' }, 'the mutant no-exposeshoot: no plan at the start, the lens at 12 mm, neither event',
    { take: 'native', native: true, iso: null, focal: 12, events: [false, false] });
  // AF-ON (4.1.32): TAKE_FUNC 42, TAKE_FOCUS 0x100, its post to TAKE_EXPOSE 0xb00 naming TAKE_FCS_POST, whose reply
  // goes there natively (before, the probe stopped at it: not a queue it knew)
  // (E146 and E147 at their old lever SW_2 made no TAKE request at AF-ON, X; at SW_1 since 4.1.38 they do as E143)
  tag = 'AF-ON';
  if (SW1) {
    let x = null;
    try {
      x = await open();
      x.idle(1000);
      const r0 = x.take.requests.length;
      x.press('afon'); x.idle(500);
      const rq = x.take.requests.slice(r0);
      const fcs = has(rq, (q) => q.dir === 'out' && q.task === 'TAKE_FOCUS' && q.name === 'TAKE_EXPOSE' && q.command === 0xB00);
      const back = has(rq, (q, k) => k > fcs && q.dir === 'out' && q.task === 'TAKE_EXPOSE' && q.queue === QID.TAKE_FCS_POST && /^native: TAKE's reply/.test(q.answer));
      ok(rq.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 42) && fcs >= 0 && back > fcs,
        `${tag}: TAKE_FUNC 42, TAKE_FOCUS's 0xb00 to TAKE_EXPOSE and TAKE_EXPOSE's reply to TAKE_FCS_POST natively: ${fcs} ${back}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  // --take auto, the default since 2026-12-04 (4.1.32): native on E143 under control camapp 3 with S-TAKEPIC and CPUs
  // 1, 2 and 3 native; stand-in where one of them is not (here CPU 3: the route's TAKE_FUNC sends to FACE_FD on it). On
  // E146 and E147 (4.1.34) native under camapp 3 with CPUs 2 and 3 native (the rule does not ask for CPU 1, native
  // there too since 2026-12-23), their defaults since 2026-12-05 (4.1.41), so native by default there too
  const autos = [[{}, 'native'], [{ cpu3: 'stand-in' }, 'stand-in'], ...(ON_LAB_MODEL ? [] : [[{ cpu2: undefined, cpu3: undefined }, 'native'], [{ camapp: undefined, cpu2: undefined, cpu3: undefined }, 'native']])];
  for (const [extra, want] of autos) {
    tag = `the default session (no --take${extra.cpu3 ? ', --cpu3 stand-in' : ''}${'cpu2' in extra ? ', the body\'s default CPUs' : ''}${'camapp' in extra ? ' and camapp' : ''})`;
    let x = null;
    try {
      x = await open({ take: undefined, ...extra });
      const got = x.s.opts.take ?? 'stand-in';
      ok(got === want && (want === 'native' ? !!x.ca.take?.native_route && !x.ca.takerdy_on : !x.ca.take && x.ca.takerdy_on === !('camapp' in extra)),
        `${tag}: --take auto resolves to ${want} (4.1.32): ${got}, TAKE's tasks ${x.ca.take ? 'run' : 'do not run'}, S-TAKERDY ${x.ca.takerdy_on ? 'on' : 'off'}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  tag = '--take stand-in (the opt-out)';
  {
    let x = null;
    try {
      x = await open({ take: 'stand-in' });
      const { pl, s, ca, idle, seq } = x;
      ok((s.opts.take ?? 'stand-in') === 'stand-in' && !ca.take && ca.takerdy_on && ca.module_queues.has(QID.TAKE_FUNC) && ca.module_queues.has(QID.TAKE_EXEC),
        `${tag}: no TAKE task runs; S-MODACK keeps TAKE_FUNC and TAKE_EXEC, S-TAKERDY on`);
      idle(1000);
      const n0 = ca.card_images();
      seq.length = 0; s.key('s1', 'down'); ca.pump(); idle(600);
      s.key('s2', 'down'); ca.pump(); idle(700); s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(3000);
      const used = pl.stand_ins_in_use();
      ok(used.includes('S-TAKERDY') && used.includes('S-THRTAKEOVER') && !used.some((n) => ['S-FCSREQ', 'S-TAKEAE', 'H-TAKEMAIN', 'H-TAKEMOV', 'S-THRREADY'].includes(n)) && ca.card_images() - n0 === 1 && seq.includes('102:794'),
        `${tag}: a full shot on S-TAKERDY's route (794, a picture), none of the native route's stand-ins: ${used.filter((n) => /TAKE|FCS|THR/.test(n)).join(' ')}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv.slice(2);                       // some of the parts, or none for all
  const parts = { session: nativeSession, through: throughSession, rec: recSession, recp: recAtPSession, power: powerSession, still: stillSession, control: nativeControl };
  const run = which.length ? which : Object.keys(parts);
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_take_native.mjs: ${k}: not session, through, rec, recp, power, still or control`); process.exit(2); }
    const r = await parts[k]();
    console.log(`TAKE natively on ${MODEL} (--take native) ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
