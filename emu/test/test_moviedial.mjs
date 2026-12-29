// The mode dial's Movie on E143's default path (control camapp 3 with S-TAKEPIC) and the audio port's RX
// (src/dev/audio.mjs, A-AUDIO-2; docs/hle-gaps/4.1.md 4.1.26):
//   movieDialSession  (E143, play sessions) the default turns the dial from P to Movie and back: no stop; at Movie
//                  MODE_EXPOSE reads 76 and AUD_MAIN's RX runs on the port: one start, 48 kHz 16-bit stereo, about one
//                  768-byte slot per 4 ms of lab time recorded as silence, no overrun and no late interrupt; the audio
//                  watchdog logs nothing (0x06106002, 0x06106005); the status lists A-AUDIO-2; the movie screen (its
//                  distinct frames over 600 ms: two while its ISO item blinks) is camapp 1's, as P's is (both draw the
//                  live view's histogram); back at P MODE_EXPOSE reads 3, RX has stopped (RX run cleared
//                  once, nothing recording) and records nothing more. The control (control camapp 1): the same dial
//                  positions with no RX start
//   movieDialControl  (E143) the default with the port's RX interrupt withheld (as the 4.1.25 probe that kept the RX
//                  words as storage): RX records two slots and overruns, and the audio watchdog logs 0x06106002 and
//                  0x06106005 and asks for the camera's reset (src/lab/verdicts.mjs: the sub-CPU's watchdog set to 1 s
//                  at 0x5003cc5d, called from the audio watchdog's 0x50ab2221, which then branches to itself)
//   movieHiresSession (E143; docs/hle-gaps/4.5.md 4.5.5) the same dial with MODE_AUDIO_QUALITY at 1
//                  (MODE_AUDIO_QUALITY_96KHZ_24BIT_2CH), set through the setter at P: the recorder takes its 24-bit ring
//                  (0x50aab2bc's kind 1, which it takes for 24 bits and 96000 Hz alone), RX runs on the 24-bit template at
//                  one 2304-byte slot per 4 ms through a REC and its stop, no overrun, no watchdog log, and stops at P.
//                  The control: the port without its 24-bit row stops at the RX start, naming both words
//   movieRecSession  (E143) REC at the dial's Movie on --take stand-in (the default; named for the flip of
//                  docs/hle-gaps/4.1.md 4.1.32, whose native route test_take_native.mjs recSession checks; 4.3.md 4.3.44,
//                  4.3.45): the press
//                  reaches the shooting sequence as MovieOn (829, phase 101), which enters MOV_READY (113); the movie
//                  recorder's prepare sends TAKE_EXEC its synchronous command 2 (api_movie API 0x50017), which S-MODACK
//                  answers E_OK and S-TAKERDY follows with TAKE's take-ready event 0x04080032 to queue 6, as TAKE_MAIN
//                  does natively (movieRecProbe); the sequence takes 794 and RecReady (344) in 113, the recorder starts
//                  (api_movie's start: TAKE_FUNC 30, S-MODACK's reply), 340 in MOV_READY_FINISH (114) and the sequence
//                  records (MOV_RECORDING, 115), the GUI's REC mark up and its counter counting (S-MOVFRAMES, 4.3.47:
//                  its box alone changes in 1 s); the movie standby's key handler runs RECORDING_MOVIE (function 27) natively,
//                  no S-RELSEQ callbacks for it (docs/hle-gaps/4.1.md 4.1.27). A second REC stops it: 1097 in 115,
//                  api_movie's stop (TAKE_FUNC 31, S-MODACK's reply), 341 in 117, back to STANDBY (101) and the
//                  take-ready's stop (TAKE_EXEC's synchronous command 7), the movie standby screen again. S-MOVFILE's
//                  file on the card (4.3.81; none in the controls). Then eight recordings stopped at the eight 0.5 ms
//                  phases of AUD_MAIN's 4 ms RX slot, each stop with no RX overrun and back in STANDBY (H-TASKPSW: the
//                  stop's tasks take their interrupts, 4.1.27). Back at P a full shot takes its picture. The stand-ins:
//                  S-MODACK, S-TAKERDY, A-AUDIO-2, S-MOVFRAMES, no S-RELSEQ. The controls: the mutant no-taskpsw (on
//                  the default; the lab task's calls and the idle point's dispatch with PSW 0: a stop of the sweep
//                  overruns RX and the audio watchdog's reset request stops the session), the mutant takerdy-no-prepare
//                  (--take stand-in; S-MODACK's E_OK alone, 4.3.44's state: no 344, the sequence left in 113, no
//                  picture at P), and control camapp 1 (S-RELSEQ's recording, RECORDING_MOVIE at the first press, its
//                  recording time off S-CARD's movie time, no file on the card either, and a picture at P after it)
//   recAtPSession  (E143; docs/hle-gaps/4.3.md 4.3.50) REC at the dial's P: the REC key's still function is the setting
//                  MODE_CUSTOM_SW_2 (48), whose blank-store default (754, the default table's; the movie mode's
//                  MODE_MOVIE_CUSTOM_SW_2 1237 is 44, REC) maps to function 123, HIGHRES: on the default its press
//                  handler and release step run once, High Res Shot turns on (MODE_PIXSHIFT_SR_MENU 0 -> 2) and the
//                  second REC turns it off; no MovieOn, every sequence event in STANDBY, no recorder prepare, and the
//                  components' trigger sets carry no MovieOn event. The control (--take stand-in, MODE_CUSTOM_SW_2 set
//                  to 44 through the setter, the dial to Movie and back): the trigger set takes 0x0200120a as MovieOn
//                  at P, REC runs RECORDING_MOVIE (27), and the movie goes as at Movie (829, 113, 344, 340 in 114, 115;
//                  the second REC 1097, 341, back to 101)
//   movieRecProbe  (E143, --take probe with control camapp 3 and --cpu2 native: TAKE_MAIN natively, H-TAKEMAIN) the
//                  firmware's own answer to the prepare: the application's synchronous TAKE_EXEC command 2 goes to
//                  TAKE_MAIN, which takes it in Idle with the handler 0x503a1187 (Idle's command 0's body), replies
//                  status 0 to the send's own queue and then posts its event 0x04080032 to queue 6; the sequence
//                  takes 794 and 344 in 113, the recorder starts, TAKE_FUNC takes command 30 natively and asks
//                  TAKE_FOCUS 0xa03 and TAKE_EXPOSE 0xc00, which asks EXP_MOVIE 1294 and 1289; EXP_MOVIE waits for the
//                  camera's frames, so TAKE_FUNC 30 does not reply and the sequence stays in 114
//   moviePowerSession (E143, --take native and --take stand-in) the power lever's off at the dial's Movie, in the movie
//                  standby (before REC, and after a recording's start and stop) and during a recording: the application's
//                  shutDown and startShutDown followed to the power-off's last write, no error log 0x0e001f04; with a
//                  headphone in the jack also TRA 692 (the movie standby's end) answered 0, which the application
//                  does not send with the jack empty, as a session starts (X; docs/hle-gaps/4.5.md 4.5.8); after a
//                  recording the shutDown comes in lab time after the lever's step (692's UI_OUT close of the audio
//                  input waits for AUD_MAIN's RX stop at the port's next slot, H-POWER's wait);
//                  on the native route TAKE_EXPOSE's state byte is 1 in the standby and 7 while recording, and the
//                  power-off's 0xc01, 0x501 and off reach it natively (docs/hle-gaps/4.1.md 4.1.32's 2026-12-04 note).
//                  The controls: the mutant takeae-500 (TAKE_EXPOSE's 0x500 and 0x501 answered at its queue, 4.1.28's
//                  form: the byte left at 3, the power-off during a recording stops on 0x0e001f04) and the mutant
//                  no-shutdown-wait (the lever's step alone: no shutDown after a recording)
//   movieRecTimeSession (E143, the default and the mutant no-movframes) the recording time under REC at Movie
//                  (docs/hle-gaps/4.3.md 4.3.46, 4.3.47): the GUI polls OlyHfwOpeShoot::getTime every 200 ms, with
//                  getMovieTimeInMedia in the standby and getMovieTime from START_SHOOTING_MOVIE (the shooting state
//                  word 10 at 1) to STOP_SHOOTING_MOVIE; the movie module's set-up and TAKE_MOV's take step never run,
//                  no notification 1325 and no UPDATE_SHOOTING_TIME. On the default S-MOVFRAMES writes the movie
//                  module's copy when it is read: rate code 60 (the module's, 59.94 fps) and the frames since
//                  api_movie's start, so each poll's recorded time is the whole seconds of lab time since the start,
//                  the time left goes down by as much, api_movie's recorded time grows and the REC counter's box alone
//                  changes; after the stop getMovieTimeInMedia again with the count kept at the stop's, and a second
//                  recording counts from 0. The control, the mutant no-movframes (4.3.46's state): recorded 0 at
//                  every poll, the copy at code 0 and 0 frames, the query logging 0x39000903, the counter not
//                  counting; the copy written as a set-up would (code 60, 750 frames) gives 12 s recorded and redraws
//                  the counter's box; written back, 0 s again
//   movieTimeLeftSession (E143, the default) the movie standby's time left and time code (docs/hle-gaps/4.3.md
//                  4.3.52): one 8 GiB card, blank, then with a file over 30100 of its free clusters: the GUI's
//                  getMovieCountdownTime draws the movie time query's +0, DCF remain's word, which the movie module's
//                  remain query computes from the card's free space (whole 4 MiB units less one): lower on the part
//                  filled card, the item redrawn; the record filled by 0x5045ada2 (the copy's +716 at 0), the time
//                  code 0. The controls: getTime's time left forced leaves the item, the countdown's forced redraws it;
//                  the time code's store written redraws the time code item alone
//   movieRemainCalcSession (E143, the default; docs/hle-gaps/4.3.md 4.3.65) the time left's computation (0x5044871c)
//                  called through the debug API's call op in seven movie modes at two free spaces, against the same
//                  arithmetic from the image's tables; the control: a rate table read one column off does not match
//   movieTimeLeftRecSession (E143, E146 and E147 by OM_EMU_MODEL, the default and the mutant no-movleft; 4.3.65,
//                  4.3.77) the time left while recording: down by one a second through the movie module's own store
//                  (S-MOVLEFT), the setting 15209 1 from REC to the stop, back to the card's value after it, held at 0;
//                  the control keeps the standby's value
//   movieHighSpeedSession (E143, E146 by OM_EMU_MODEL; docs/hle-gaps/4.3.md 4.3.82) the FHD 120/60p set chosen by the
//                  camera's keys, the movie module's mode 8: REC counts two clip seconds per lab second, the time left
//                  the second remain word less them by the query's own variant, no second taken off the words, and the
//                  second REC stops it. The controls: no-movframes counts nothing, and a kind word that is not the
//                  mode's speed stops the session at REC
//   movieTimeCodeSession (E143, E146 and E147 by OM_EMU_MODEL; docs/hle-gaps/4.3.md 4.3.82) the time code of a recording:
//                  in Rec Run the count of the frames REC counts (at 60p of every other one) in drop frame, kept at the
//                  stop, gone on from at the next REC, 00:59:29 followed by 01:00:02; Free Run, chosen in the menu with
//                  the clock set, runs in the standby and through a recording (E143, E146). The control, the mutant
//                  no-movtimecode: the counter counts, the time code stands
//   movieFramePathSession (E143, the default and the mutant no-movframes) what S-MOVFRAMES stands for
//                  (docs/hle-gaps/4.3.md 4.3.51): recording, the through request 7 is open with TAKE_MOV's record's
//                  frame callbacks installed behind its event slots (slot +4 at 0x62a415dc, its wrapper at
//                  0x62a416d8), but no event slot runs (the history word 0x62a4164c at 0; no notifier, no slot +4
//                  or +12, no take job), TAKE_FUNC 30's MOV_COMMAND 16 is S-TAKEREQ's (status 0) and MVR's record
//                  start and the recording byte's setter do not run (the byte 0); S-MOVFRAMES counts. The control
//                  (no-movframes): two frames of event 0x500 (bits 1 then 2) called by hand run slot +12, the movie
//                  request's update, slot +4, the take job and the set-up natively (the copy's +720 at 60), and the
//                  count stays 0 because the frame record's +8 is 0, so TAKE_MOV's movie record's +352 is 0
//   movieRecSession on E146 and E147 (OM_EMU_MODEL; docs/hle-gaps/4.3.md 4.3.53) REC at Movie under the body's
//                  default session (control camapp 3, CPUs 2 and 3 native, TAKE's native route): E146's dial to Movie,
//                  E147's still / movie switch to movie (4.1.46). The press is MovieOn (829) in 101, then 794 and
//                  RecReady (344) in 113 on TAKE_MAIN's own take-ready of the prepare (TAKE_EXEC 2), 340 in 114 on
//                  TAKE_FUNC 30 natively, MOV_RECORDING (115); S-MOVFRAMES on the body's fact movie_frames counts at
//                  the mode's rate code (E146 60, E147 30), so the REC counter's box and the time left's change in 1 s; the second
//                  REC is 1097 in 115, TAKE_FUNC 31, 341 in 117, STANDBY (101), the counter's box the standby's again;
//                  S-MOVFILE's file on the card (none in the control); back at the stills position a full shot takes
//                  its picture. The control: the mutant no-movframes (the copy left alone): the same start and stop,
//                  the counter not counting
//   movieSqSession (E147; docs/hle-gaps/4.3.md 4.3.64) REC at the still / movie switch's S&Q under the default: at the
//                  creative dial's start position (COLOR) the application asks for the dial's centre and records
//                  nothing; at the centre the S&Q sets 60 / 30, 15 / 30 and 120 / 60 (recorded / played) and then the
//                  standard movie record and stop, S-MOVFRAMES counting at the recorded rate, so the firmware's movie
//                  time query gives 2, 0.5, 2 and 1 seconds of clip per second of lab time, through its other variant
//                  at 120. The control: the mutant no-movframes, 0 s recorded. Units: the pairs whose kind is no speed
//                  of theirs, a rate and a code without a kind refused
//   movieSoundSession (docs/hle-gaps/4.5.md 4.5.6) S-SOUNDIN's tone at the mode dial's Movie under E143's default, at 16-bit
//                  48 kHz and at 24-bit 96 kHz: -12 and -30 dB give two different meter pictures, a channel alone moves its
//                  own meter alone, off gives the silent frame's again; the session's log replayed gives the same meters. The
//                  controls: without a sound input the meters stand still, and so in the replay of the log without them
//   movieMeterSession (4.5.10) the numbers behind the two meters at Movie, 16-bit and 24-bit: the steps by the image's
//                  limits, the largest step held 1 s and the clip mark 2 s after the sound, the device of the jack
//   node emu/test/test_moviedial.mjs [session|control|hires|rec|recp|power|probe|time|left|calc|leftrec|hs|tc|frames|sound|meters|sq]
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';

const MODE_EXPOSE = 24, WD_MISSED = 0x06106002, WD_RESET = 0x06106005;
// the audio watchdog's reset request as src/lab/verdicts.mjs names it: its call chain and its branch to itself
const AUDIO_RESET = /asked for a reset of the camera: it set the sub-CPU's watchdog to 1 s from \S+ \(disasm 0x5003cc5d\), called from \S+ \(disasm 0x50ab2221\), and waits for it at \S+ \(disasm 0x50ab2228\)/;
// E143's addresses (disassembly notation) for movieRecSession: the shooting sequence's dispatch after its phase read
// (CmpShc_ShootingSequenceBase 0x50c5b2d4: d3 the phase, the halfword at sp+16 the event id), the recorder's start
// (CapMov_MovieRecorderSLR 0x50bf1aad, which calls api_movie's start through 0x50bf1874), api_movie's start and stop
// (0x503f1a00 / 0x503f1af9: TAKE_FUNC commands 30 / 31). The application's function direct is S-RELSEQ's observer's
// (an observer here would replace it): its ids come from the camapp log's 'func' lines
const SEQ_PHASE_EVENT = 0x50c5b313, REC_START = 0x50bf1aad, MOVIE_START = 0x503f1a00, MOVIE_STOP = 0x503f1af9;
const MOVIE_ON = 829, MOVIE_OFF = 900, REC_READY = 344, PHASE_STILL = 101, PHASE_MOV_READY = 113;
// the sequence's events after RecReady on the default (X: 340 follows S-MODACK's reply to TAKE_FUNC 30, 341 its reply to
// 31, 1097 the second REC in 115) and its movie phases (MOV_READY_FINISH, MOV_RECORDING, the stop's 117); TAKE_MAIN's
// Idle handler of TAKE_EXEC command 2 (its state table 0x605bfbc8 run time, Idle's row +12) and TAKE's take-ready event
const TAKE_READY_FINISH = 794, REC_STARTED = 340, REC_STOPPED = 341, REC_STOP = 1097;
const PHASE_MOV_FINISH = 114, PHASE_MOV_RECORDING = 115, PHASE_MOV_STOP = 117, IDLE_PREPARE = 0x503a1187, TAKE_READY_EVENT = 0x04080032;

async function open(camapp, patch = null, extra = {}, host = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...(extra.take === 'probe' ? { scpu: 'off' } : {}), ...host };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(camapp ? { camapp } : {}), ...extra }, env);
  if (extra.take === 'probe') { pl.camapp_components = true; pl.camapp_native_tra = true; }
  pl.open_session();
  const s = pl.session, lab = s.lab, port = lab.sim.m.devices.audio;
  if (patch) patch(port);
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const names = s.status().mode_dial_positions.map((p) => p.name);
  const dial = (name) => { s.switch_input('mode_dial', names.indexOf(name)); s.camapp.pump(); };
  const frame = () => Uint32Array.from(s.frame()[2]);
  // the distinct frames over 600 ms (two at Movie while an item blinks: the ISO's, with the exposure at its range's end)
  const frames = () => { const seen = new Map(); for (let i = 0; i < 6; i++) { const f = frame(); seen.set(Buffer.from(f.buffer).toString('base64'), f); idle(100); } return [...seen.values()]; };
  const wd = () => lab.kernel.errors.map(([c]) => c >>> 0).filter((c) => c === WD_MISSED || c === WD_RESET);
  return { pl, s, lab, port, idle, dial, frame, frames, wd };
}

const differing = (a, b) => { const d = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d.push(i); return d; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export async function movieDialSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const seen = {};
  for (const camapp of [null, '1']) {
    const tag = camapp ? 'control camapp 1' : 'the default';
    let x = null;
    try {
      x = await open(camapp);
      const { s, lab, port, idle, dial, frame, frames, wd } = x;
      idle(1000);
      const p0 = frame();
      ok(lab.get(MODE_EXPOSE) === 3, `${tag}: the session starts at P (MODE_EXPOSE ${lab.get(MODE_EXPOSE)})`);
      const t0 = lab.lab_time();
      dial('MOVIE'); idle(5000);
      const rx = port.status().rx, ms = (lab.lab_time() - t0) / 1e6;
      const movie = frames();
      ok(lab.get(MODE_EXPOSE) === 76 && s.status().gui === '0x0108', `${tag}: at Movie MODE_EXPOSE ${lab.get(MODE_EXPOSE)} (want 76), GUI ${s.status().gui}`);
      ok(movie.length >= 1 && movie.every((f) => differing(p0, f).length > 1000), `${tag}: the movie screen is not P's (${movie.length} distinct frames)`);
      if (!camapp) {
        ok(rx.starts === 1 && rx.running && rx.recording !== null && rx.format === 's16 stereo 48 kHz' && rx.overruns === 0 && rx.late === 0 && rx.slots > (ms - 1000) / 4 && rx.slots <= ms / 4 + 1,
          `${tag}: AUD_MAIN's RX runs, one 768-byte slot per 4 ms of lab time, no overrun (${ms} ms): ${JSON.stringify(rx)}`);
        ok(rx.bytes === rx.slots * 768, `${tag}: each RX slot 768 bytes written as silence: ${rx.bytes} bytes`);
        ok(wd().length === 0, `${tag}: the audio watchdog logs nothing: ${wd().map((c) => c.toString(16))}`);
        ok(x.pl.stand_ins_in_use().includes('A-AUDIO-2'), 'the status lists A-AUDIO-2');
      } else {
        ok(rx === undefined && port.rxStats.starts === 0 && !x.pl.stand_ins_in_use().includes('A-AUDIO-2'), `${tag}: the dial's Movie starts no RX: ${JSON.stringify(rx)}`);
      }
      seen[tag] = { p0, movie };
      dial('P'); idle(2000);
      const back = port.status().rx;
      idle(1000);
      const after = port.status().rx;
      ok(lab.get(MODE_EXPOSE) === 3, `${tag}: back at P MODE_EXPOSE ${lab.get(MODE_EXPOSE)}`);
      if (!camapp) ok(!back.running && back.recording === null && back.stops === 1 && after.slots === back.slots, `${tag}: back at P RX has stopped and records nothing more: ${JSON.stringify(back)} then ${after.slots} slots`);
      ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  const d = seen['the default'], c = seen['control camapp 1'];
  if (d && c) {
    const atP = differing(d.p0, c.p0);
    const matched = d.movie.map((f) => c.movie.findIndex((g) => differing(f, g).length === 0));
    ok(atP.length === 0 && matched.every((k) => k >= 0) && new Set(matched).size === c.movie.length && d.movie.length === c.movie.length,
      `the default's movie frames are camapp 1's: ${matched} of ${c.movie.length}; at P the two differ in ${atP.length} pixels`);
  }
  return { checks, bad };
}

export async function movieDialControl() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = 'the port\'s RX interrupt withheld';
  let x = null;
  try {
    x = await open(null, (port) => { port.pending = () => (port.txStatus & port.reg[0x50 >> 2]) !== 0; });
    const { port, idle, dial, wd } = x;
    idle(1000);
    dial('MOVIE');
    let stop = null;
    try { idle(5000); } catch (e) { stop = e.message; }
    const rx = port.status().rx, w = wd();
    ok(rx.slots === 2 && rx.overruns === 1, `${tag}: RX records its two armed slots and overruns: ${JSON.stringify(rx)}`);
    ok(w.length === 2 && w[0] === WD_MISSED && w[1] === WD_RESET, `${tag}: the audio watchdog logs 0x06106002 then 0x06106005: ${w.map((c) => c.toString(16))}`);
    ok(stop !== null && AUDIO_RESET.test(stop), `${tag}: the session stops at the audio watchdog's reset request: ${stop?.slice(0, 400)}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

// MODE_AUDIO_QUALITY's id by the body's own name table; the recorder's ring set-up (d0 1 for its 2304-byte periods)
const RX_RING = 0x50AAB2BC, RX_SLOT24 = 2304;
export async function movieHiresSession() {
  const { settingNames } = await import('../host/setnames.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const control of [false, true]) {
    const tag = control ? 'the port without its 24-bit row' : 'MODE_AUDIO_QUALITY 1';
    let x = null;
    try {
      x = await open(null, control ? (port) => { const own = port.rxConfig.bind(port); port.rxConfig = () => { const f = own(); return f?.bytes === 3 ? null : f; }; } : null);
      const { s, lab, port, idle, dial, wd } = x, rings = [];
      const id = settingNames(MODEL).id('MODE_AUDIO_QUALITY');
      lab.observe(RX_RING, (l, r) => rings.push(r.d0 >>> 0), 'test: the recorder\'s ring set-up');
      idle(1000);
      const was = lab.get(id);
      s.set(id, 1);
      ok(was === 0 && lab.get(id) === 1, `${tag}: the setting ${id} from ${was} to ${lab.get(id)}`);
      const t0 = lab.lab_time();
      let stop = null;
      try { dial('MOVIE'); idle(3000); } catch (e) { stop = e.message; }
      if (control) {
        ok(stop !== null && /RX start with configuration \+0x04 0x1200201f \+0x0c 0x00000054: not a format the model has/.test(stop), `${tag}: the session stops at the RX start: ${stop?.slice(0, 200)}`);
        x.pl.close_session(); x = null;
        continue;
      }
      if (stop) throw new Error(stop);
      const rx = port.status().rx, ms = (lab.lab_time() - t0) / 1e6;
      ok(rings.length === 1 && rings[0] === 1, `${tag}: the recorder's ring is the 24-bit 96 kHz one: ${rings}`);
      ok(lab.get(MODE_EXPOSE) === 76 && rx.starts === 1 && rx.running && rx.format === 's24 stereo 96 kHz' && rx.bytes === rx.slots * RX_SLOT24 && rx.slots > (ms - 1000) / 4 && rx.slots <= ms / 4 + 1,
        `${tag}: RX runs at 96 kHz, 24 bits, one 2304-byte slot per 4 ms (${ms} ms): ${JSON.stringify(rx)}`);
      const seq = [];
      lab.observe(SEQ_PHASE_EVENT, (l, r) => { seq.push([r.d3 >>> 0, lab.sim.u32((r.sp >>> 0) + 16) & 0xFFFF]); }, 'test: the sequence\'s phase and event');
      const rec = () => { s.key('rec', 'down'); s.camapp.pump(); idle(100); s.key('rec', 'up'); s.camapp.pump(); };
      rec(); idle(2000);
      const on = seq.at(-1)?.[0];
      rec(); idle(2000);
      const after = port.status().rx;
      ok(on === PHASE_MOV_RECORDING && seq.at(-1)?.[0] === PHASE_STILL, `${tag}: REC records (phase ${on}, want ${PHASE_MOV_RECORDING}) and the second REC stops it (phase ${seq.at(-1)?.[0]}, want ${PHASE_STILL})`);
      ok(after.running && after.overruns === 0 && after.late === 0 && wd().length === 0, `${tag}: no overrun, no late interrupt, no watchdog log: ${JSON.stringify(after)} ${wd()}`);
      dial('P'); idle(2000);
      const p = port.status().rx;
      ok(lab.get(MODE_EXPOSE) === 3 && !p.running && p.recording === null && x.pl.phase === 'running', `${tag}: back at P RX has stopped: ${JSON.stringify(p)}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// S-SOUNDIN at the mode dial's Movie on E143's default (docs/hle-gaps/4.5.md 4.5.6): the sound input's tone reaches the
// two level meters, which the firmware computes and draws itself. The left channel's bar is the upper one (X)
const METER = { x: [100, 340], left: [378, 392], right: [402, 416] };
const meterBox = ([y0, y1]) => (i) => { const x = i % 900, y = (i / 900) | 0; return x >= METER.x[0] && x < METER.x[1] && y >= y0 && y <= y1; };
export async function movieSoundSession() {
  const { settingNames } = await import('../host/setnames.mjs');
  const { loadImage, loadBlock, loadNand, createHash, scpuEnv } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const args = (more) => ({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...more });
  const env = (more) => ({ rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, ...scpuEnv(), wallClock: () => performance.now() / 1000, ...more });
  const left = meterBox(METER.left), right = meterBox(METER.right);
  let text = null;                                            // the 16-bit session's log
  const shown = [];                                           // its meters after each tone, and the frame's digest
  for (const hires of [false, true]) {
    const tag = hires ? '24-bit 96 kHz' : '16-bit 48 kHz';
    let pl = null;
    try {
      pl = new Player(args({}), env({ logSink: (name, body) => { if (name === 'session.json' && !hires) text = body; } }));
      pl.open_session();
      const s = pl.session, lab = s.lab, port = s.audio_hw.port;
      const send = (inp) => { pl.submit(inp); pl.tick(); if (pl.input_error || pl.phase !== 'running') throw new Error(`${JSON.stringify(inp)}: ${pl.input_error ?? pl.error?.message}`); };
      const wait = (ms) => send({ type: 'token', token: `WAIT:${ms}` });
      const frame = () => Uint32Array.from(s.frame()[2]);
      const meters = (src) => { if (src !== undefined) send({ type: 'sound', source: src }); wait(1000); const f = frame(), d = differing(silent, f); return { left: d.filter(left).length, right: d.filter(right).length, f }; };
      wait(1000);
      if (hires) send({ type: 'token', token: `SET:${settingNames(MODEL).id('MODE_AUDIO_QUALITY')}=1` });
      send({ type: 'switch', id: 'mode_dial', value: s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE') });
      wait(2500);
      const silent = frame();
      const none = meters();                                  // the control: no source
      ok(none.left === 0 && none.right === 0 && port.sound === null && !pl.stand_ins_in_use().includes('S-SOUNDIN') && !('sound_in' in s.audio_hw.status()),
        `${tag}, control: without a sound input the meters stand still and S-SOUNDIN is not listed: ${none.left}, ${none.right} pixels`);
      const list = [[{ tone: 1000, level: -12 }, 'both'], [{ tone: 1000, level: -30 }, 'both'], [{ tone: 1000, level: [-12, null] }, 'left'], [{ tone: 1000, level: [null, -12] }, 'right'], [null, 'none']];
      const got = list.map(([src]) => meters(src));
      list.forEach(([src, want], i) => {
        const g = got[i], l = want === 'both' || want === 'left', r = want === 'both' || want === 'right';
        ok((g.left > 0) === l && (g.right > 0) === r, `${tag}, ${JSON.stringify(src)}: ${want === 'none' ? 'no meter, the silent frame\'s again' : `the ${want} meter${want === 'both' ? 's' : ''} alone`}: ${g.left} and ${g.right} pixels`);
        if (!hires) shown.push([g.left, g.right]);
      });
      ok(got[0].left > got[1].left && got[0].right > got[1].right && got[2].left === got[0].left && got[3].right === got[0].right,
        `${tag}: -12 dB fills more of each bar than -30 dB, and a channel alone as much as with the other: ${got.map((g) => `${g.left}/${g.right}`)}`);
      const rx = port.status().rx, used = pl.stand_ins_in_use();
      ok(rx.format === (hires ? 's24 stereo 96 kHz' : 's16 stereo 48 kHz') && rx.running && rx.overruns === 0 && rx.late === 0 && used.includes('S-SOUNDIN') && used.includes('A-SOUNDIN-2') && !used.includes('A-SOUNDIN-1'),
        `${tag}: ${JSON.stringify(rx)}, S-SOUNDIN and A-SOUNDIN-2 listed, not A-SOUNDIN-1 (${used.filter((u) => /SOUND/.test(u))})`);
      let refused = null;
      try { pl.run_input({ type: 'sound', source: { tone: 5 } }); } catch (e) { refused = e.message; }
      ok(/20\.\.20000 Hz/.test(refused ?? '') && port.sound === null, `${tag}: a tone of 5 Hz is refused and changes nothing: ${refused}`);
      pl.write_log();
      pl.close_session();
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; pl?.close_session(); }
  }
  // the log replayed: the same meters after each sound input's wait; the control, the log without them
  const inputs = (doc) => doc.inputs.filter((e) => e.input.type === 'sound').map((e) => e.input.source);
  const logged = text === null ? null : JSON.parse(text);
  ok(logged !== null && inputs(logged).length === 5, `the session's log holds the sound inputs: ${logged && JSON.stringify(inputs(logged))}`);
  for (const drop of logged === null ? [] : [false, true]) {
    const tag = drop ? 'control, the replay of the log without its sound inputs' : 'the log\'s replay';
    const log = drop ? JSON.stringify({ ...logged, inputs: logged.inputs.filter((e) => e.input.type !== 'sound') }) : text;
    const p = new Player(args({ replay: 'log/session.json', debug_api: false }), env({ readReplay: () => log }));
    const seen = [], own = p.run_input.bind(p);
    let silent = null, waits = 0;
    p.run_input = (inp) => {
      const rec = own(inp);
      if (inp.type === 'token' && inp.token === 'WAIT:2500') silent = Uint32Array.from(p.session.frame()[2]);
      if (inp.type === 'token' && inp.token === 'WAIT:1000' && silent !== null && waits++ > 0) { const d = differing(silent, Uint32Array.from(p.session.frame()[2])); seen.push([d.filter(left).length, d.filter(right).length]); }
      return rec;
    };
    p.submit({ type: 'control', op: 'quit' });
    let err = null;
    try { p.run(); } catch (e) { err = e.message; }
    err ??= p.error?.message ?? null;
    ok(err === null && seen.length === 5 && (drop ? seen.every(([l, r]) => l === 0 && r === 0) : JSON.stringify(seen) === JSON.stringify(shown)),
      `${tag}: the meters ${JSON.stringify(seen)}, the session's ${JSON.stringify(shown)} ${err ?? ''}`);
  }
  return { checks, bad };
}

// What the meters are drawn from (docs/hle-gaps/4.5.md 4.5.10), read where the GUI's reader of the levels (E143
// 0x50aa9d43) returns, its record in a2 (D): the input device (1 built-in, 4 the jack), then left and right each the
// step of the largest sample since the last read, the step held for 1 s and the clip mark held for 2 s.
// AUD_LEVEL_MONITOR on CPU 2 has made them from S-SOUNDIN's samples. The 21 limits between the steps are read from the
// two step functions (0x50aaadce for 16-bit samples, 0x50aaae9c for 24)
const METER_READ = 0x50AA9DAF, METER_STEPS = [0x50AAADCE, 0x50AAAE9C], METER_HOLD_MS = 1000, METER_CLIP_MS = 2000;
function meterLimits(img, hires) {
  const dv = new DataView(img.buffer, img.byteOffset), out = [], n = hires ? 6 : 4;
  for (let o = METER_STEPS[Number(hires)] - 0x50000000; out.length < 21; o++) {        // cmp imm16,d1 or cmp imm32,d1
    if (img[o] !== (hires ? 0xfc : 0xfa) || img[o + 1] !== 0xc9) continue;
    out.push(hires ? dv.getUint32(o + 2, true) : dv.getUint16(o + 2, true)); o += n - 1;
  }
  return out;
}
export async function movieMeterSession() {
  const { settingNames } = await import('../host/setnames.mjs');
  const { loadImage, loadBlock, loadNand, createHash, scpuEnv } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const hires of [false, true]) {
    const tag = hires ? '24-bit 96 kHz' : '16-bit 48 kHz', limits = meterLimits(loadImage(), hires), full = 2 ** (hires ? 23 : 15) - 1;
    const step = (db) => (db === null ? 0 : limits.filter((l) => Math.round(full * 10 ** (db / 20)) > l).length);
    ok(limits.every((l, i) => !i || l > limits[i - 1]) && step(-46.5) === 0 && step(-45.5) === 1 && step(-1.5) === 20 && step(-0.5) === 21, `${tag}: the image's 21 limits run from -46 to -1 dB of full scale: ${limits}`);
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, ...scpuEnv(), wallClock: () => performance.now() / 1000 });
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, seen = [];
      const send = (inp) => { pl.submit(inp); pl.tick(); if (pl.input_error || pl.phase !== 'running') throw new Error(`${JSON.stringify(inp)}: ${pl.input_error ?? pl.error?.message}`); };
      const wait = (ms) => send({ type: 'token', token: `WAIT:${ms}` });
      lab.observe(METER_READ, (l, r) => { const [device, L, holdL, clipL, R, holdR, clipR] = [0, 4, 8, 12, 16, 20, 24].map((o) => l.sim.u32((r.a2 >>> 0) + o)); seen.push({ t: lab.lab_time() / 1e6, device, level: [L, R], hold: [holdL, holdR], clip: [clipL, clipR] }); }, 'test: the levels read');
      // a source for `ms`: the readings from its start, and that time
      const sound = (level, ms, tone = 1000) => { seen.length = 0; const t = lab.lab_time() / 1e6; send({ type: 'sound', source: { tone, level } }); wait(ms); return { t, all: seen.slice(), last: seen.at(-1) }; };
      const is = (r, device, level, clip) => r !== undefined && r.device === device && same(r.level, level) && same(r.hold, level) && same(r.clip, [clip, clip]);
      wait(1000);
      if (hires) send({ type: 'token', token: `SET:${settingNames(MODEL).id('MODE_AUDIO_QUALITY')}=1` });
      send({ type: 'switch', id: 'mode_dial', value: s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE') });
      wait(2500);
      ok(seen.length > 5 && is(seen.at(-1), 1, [0, 0], 0), `${tag}, control: without a sound the GUI reads step 0 on both sides, no clip, device 1: ${seen.length} readings, ${JSON.stringify(seen.at(-1))}`);
      for (const level of [[-21, -11], [-35, null]]) {
        const g = sound(level, 1600), want = level.map(step);
        ok(is(g.last, 1, want, 0), `${tag}, ${level} dB: the steps ${want}, held alike, no clip: ${JSON.stringify(g.last)}`);
      }
      const loud = sound(0, 1600), quiet = sound(-60, 3000);
      ok(is(loud.last, 1, [21, 21], 1), `${tag}: a tone at full scale has the highest step and the clip mark: ${JSON.stringify(loud.last)}`);
      // the levels fall with the sound; the held step and the mark stay for their own time after it. A reading comes at
      // most one interval of the GUI's after a change, and the last loud period may end in it
      const gap = Math.max(...quiet.all.slice(1).map((r, i) => r.t - quiet.all[i].t)), until = (key) => quiet.all.findLast((r) => r[key].some((v) => v >= (key === 'clip' ? 1 : 21)))?.t - quiet.t;
      const [fell, held, marked] = ['level', 'hold', 'clip'].map(until);
      ok(!(fell > 2 * gap + 10) && Math.abs(held - METER_HOLD_MS) < 2 * gap + 10 && Math.abs(marked - METER_CLIP_MS) < 2 * gap + 10 && is(quiet.last, 1, [0, 0], 0),
        `${tag}: after it the level is down at once, the held step for ${METER_HOLD_MS} ms, the clip mark for ${METER_CLIP_MS}: last seen ${fell}, ${held} and ${marked} ms, read every ${gap} ms at most, then ${JSON.stringify(quiet.last)}`);
      // a plug in the microphone jack: device 4, and at the jack's level 0 the same steps (A-SOUNDIN-1)
      send({ type: 'switch', id: 'fw_1712', value: 0 }); wait(1000);
      const jack = sound([-21, -11], 1600);
      ok(is(jack.last, 4, [-21, -11].map(step), 0), `${tag}: from the microphone jack the device is 4, the steps the same: ${JSON.stringify(jack.last)}`);
      ok(pl.phase === 'running' && pl.stand_ins_in_use().includes('A-SOUNDIN-1'), `${tag}: A-SOUNDIN-1 is listed`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    pl.close_session();
  }
  return { checks, bad };
}

export async function movieRecSession() {
  if (!ON_LAB_MODEL) return movieRecBody();
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openVolume } = await import('../refs/volume.mjs');
  // (S-MODACK's and S-TAKERDY's answers are --take stand-in's, named so that they stay pinned when the default
  // becomes the native TAKE route, docs/hle-gaps/4.1.md 4.1.32, whose REC at Movie test_take_native.mjs recSession checks)
  for (const [tag, camapp, extra] of [['--take stand-in', null, { take: 'stand-in' }], ['the mutant no-taskpsw', null, { x_mutant: 'no-taskpsw' }],
    ['--take stand-in, the mutant takerdy-no-prepare', null, { take: 'stand-in', x_mutant: 'takerdy-no-prepare' }], ['control camapp 1', '1', {}]]) {
    const mutant = extra.x_mutant === 'takerdy-no-prepare', nopsw = extra.x_mutant === 'no-taskpsw';
    let x = null;
    try {
      x = await open(camapp, null, extra);
      const { s, lab, idle, dial, frames, port, wd } = x, ca = s.camapp;
      const seq = [], hits = { start: 0, mstart: 0, mstop: 0 }, log = [];
      let last = null;
      lab.observe(SEQ_PHASE_EVENT, (l, r) => { last = r.d3 >>> 0; seq.push([last, lab.sim.u32((r.sp >>> 0) + 16) & 0xFFFF]); }, 'test: the sequence\'s phase and event');
      lab.observe(REC_START, () => { hits.start += 1; }, 'test: the recorder\'s start');
      lab.observe(MOVIE_START, () => { hits.mstart += 1; }, 'test: api_movie\'s start');
      lab.observe(MOVIE_STOP, () => { hits.mstop += 1; }, 'test: api_movie\'s stop');
      const own = ca.take_log.bind(ca);
      ca.take_log = () => { const o = own(); log.push(...o); return o; };
      const drain = () => { log.push(...ca.log.splice(0)); return log.splice(0); };
      const files = () => {
        const v = openVolume((lba, n) => s.storage.card.read(lba, n)), out = [];
        const walk = (dir, at) => { for (const e of v.list(dir)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster, `${at}${e.name}/`); else out.push(`${at}${e.name} ${e.size}`); } };
        walk(undefined, '');
        return out;
      };
      const rec = () => { s.key('rec', 'down'); s.camapp.pump(); idle(100); s.key('rec', 'up'); s.camapp.pump(); };
      // the stop over AUD_MAIN's RX slot (4 ms, A-AUDIO-2): a recording started, then the second REC's key down k x
      // 0.5 ms after an RX slot's end, k = 0..7, each followed by 500 ms; a phase whose stop overruns RX runs on to the
      // watchdog's reset (up to 3 s) and ends the sweep. (An overrun can also come at a phase's next start, which then
      // records nothing and has no end: X, with UI_IN's A/D polls since 2026-12-13, k = 6, docs/hle-gaps/4.7.md 4.7.30;
      // the watchdog's wait follows any overrun)
      const sweep = () => {
        const out = [];
        for (let k = 0; k < 8; k++) {
          const o = { k, err: null };
          try {
            rec(); idle(600);
            const at = port.recording.end + k * 500000;
            while (lab.lab_time() < at) s.idle_slice(at);
            o.t = lab.lab_time();
            rec(); idle(500);
          } catch (e) { o.err = e.message; }
          const rx = port.status().rx;
          Object.assign(o, { overruns: rx.overruns, late: rx.late, running: rx.running, phase: phase(), wd: wd().length });
          if (rx.overruns) { try { idle(3000); } catch (e) { o.err = e.message; } o.wd = wd().length; }
          out.push(o);
          if (o.err || rx.overruns) break;
        }
        return out;
      };
      const show = (o) => `${o.k}: ${o.overruns} overruns, ${o.late} late, ${o.running ? 'running' : 'stopped'}, phase ${o.phase}, ${o.wd} watchdog codes${o.err ? `, ${o.err.split('\n').filter((l) => /stopped|scpu UNKNOWN|Error/.test(l)).join(' | ').slice(0, 200)}` : ''}`;
      const frame = () => Uint32Array.from(s.frame()[2]);
      // the pixels two frames differ in, all inside the box the lens's focal length shows in at the dial's step (gone
      // by the stop: x 155..222, y 502..529 of the 900 x 600 frame) or the time code's, which keeps its value at the
      // stop (docs/hle-gaps/4.3.md 4.3.82; movieTimeCodeSession checks it)
      const focal = (i) => i % 900 >= 150 && i % 900 < 230 && Math.floor(i / 900) >= 498 && Math.floor(i / 900) < 534;
      const like = (a, b, but = () => false) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !focal(i) && !tcBox(i) && !but(i)) return false; return true; };
      const phase = () => last;
      const events = (list) => list.filter(([, e]) => e !== 944);
      const has = (list, p, e) => list.some(([pp, ee]) => pp === p && ee === e);
      idle(1000);
      dial('MOVIE'); idle(1500);
      if (nopsw) {
        // the control: the lab task's calls and the idle point's dispatch with PSW 0 (docs/hle-gaps/4.1.md 4.1.27's state before), the tasks
        // they wake running with interrupts off up to the next idle point: a phase of the sweep overruns RX at the stop
        // and the audio watchdog asks for the camera's reset (which phase depends on the calls the lab makes: the last of
        // the eight since the time code's, 4.3.82)
        const out = sweep(), last = out[out.length - 1];
        ok(last.overruns === 1 && last.wd === 2 && AUDIO_RESET.test(last.err ?? ''),
          `${tag}: a stop in the sweep overruns RX and the session stops at the watchdog's reset: ${out.map(show).join('; ')}`);
        x.pl.close_session(); x = null;
        continue;
      }
      drain(); seq.length = 0;
      const before = files(), standby = frames();
      rec(); idle(1200);
      const f1 = frame(); idle(1000);
      const f2 = frame(); idle(800);
      const first = seq.splice(0), l1 = drain(), rec1 = s.status().camapp?.recording_s ?? null, p1 = phase();
      rec(); idle(2000);
      const second = seq.splice(0), l2 = drain(), after = files(), st = s.status().camapp, p2 = phase(), rx = x.port.status().rx;
      const stopped = frames();
      const funcs = [...l1, ...l2].filter(([k]) => k === 'func').map(([, d]) => Number(d.replace('function direct ', '')));
      const sync = (list, cmd) => list.filter(([k, d]) => k === 'sync' && new RegExp(`^queue 90 cmd ${cmd} from .*disasm 0x503ec117`).test(d));
      const acked = (list, cmd) => list.filter(([k, d]) => k === 'ack' && new RegExp(`^queue 94 \\[0x00000006 0x[0-9a-f]{8} 0x${cmd.toString(16).padStart(8, '0')} `).test(d));
      // (S-MOVFILE's file, 4.3.81: test_movfile.mjs reads it)
      if (!camapp && !mutant) ok(before.length === 0 && after.length === 1 && /^DCIM\/100OMSYS\/P1010001\.MOV \d{6,8}$/.test(after[0]), `${tag}: the recording's file on the card: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
      else ok(same(after, before), `${tag}: no file is written to the card: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
      if (!camapp) {
        const on = first.findIndex(([p, e]) => p === PHASE_STILL && e === MOVIE_ON);
        ok(on >= 0 && first[on + 1]?.[0] === PHASE_MOV_READY, `${tag}: REC is MovieOn in phase 101, then MOV_READY (113): ${JSON.stringify(events(first).slice(0, 8))}`);
        ok(sync(l1, 2).length === 1, `${tag}: the recorder's prepare sends TAKE_EXEC (90) its synchronous command 2 once, answered by S-MODACK: ${JSON.stringify(l1.filter(([k]) => k === 'sync'))}`);
        // the movie standby's key handler starts RECORDING_MOVIE natively at the first REC (its key events reach the
        // application before the components' 0x0300001b, with the tasks' interrupts taken inside them, H-TASKPSW);
        // S-RELSEQ, retired, posts nothing for it
        const nat = [...l1, ...l2].filter(([k, d]) => k === 'cbs' && /^RECORDING_MOVIE \(function 27\) on S-TAKEPIC's native route/.test(d)).length;
        ok(funcs.length >= 1 && funcs.every((f) => f === 27) && l1.some(([k]) => k === 'func') && nat === funcs.length,
          `${tag}: RECORDING_MOVIE (27) runs natively at the first REC, no S-RELSEQ callbacks for it: functions ${funcs}, ${nat} logged`);
        ok(rec1 === null && st.recording_s === null && st.card_used_s === 0, `${tag}: no lab recording time (S-RELSEQ's): ${rec1}, ${st.recording_s}, ${st.card_used_s} s used`);
        const used = x.pl.stand_ins_in_use();
        if (!mutant) {
          const ev = l1.filter(([k, d]) => k === 'takerdy' && d.startsWith(`TAKE's event 0x${TAKE_READY_EVENT.toString(16).padStart(8, '0')} -> queue 6 (the take-ready of synchronous command 2 finished)`));
          ok(ev.length === 1, `${tag}: S-TAKERDY follows S-MODACK's E_OK with TAKE's take-ready event 0x04080032 to queue 6 once: ${JSON.stringify(l1.filter(([k]) => k === 'takerdy'))}`);
          ok(has(first, PHASE_MOV_READY, TAKE_READY_FINISH) && has(first, PHASE_MOV_READY, REC_READY), `${tag}: the sequence takes 794 and RecReady (344) in 113: ${JSON.stringify(events(first).slice(0, 10))}`);
          ok(hits.start === 1 && hits.mstart === 1 && acked(l1, 30).length === 1, `${tag}: the recorder starts once, api_movie's start once, TAKE_FUNC 30 answered by S-MODACK: ${JSON.stringify(hits)}, ${acked(l1, 30).length} reply`);
          ok(has(first, PHASE_MOV_FINISH, REC_STARTED) && p1 === PHASE_MOV_RECORDING, `${tag}: 340 in MOV_READY_FINISH (114), then MOV_RECORDING (115) to the second REC: ${JSON.stringify(events(first).slice(0, 10))}, phase ${p1}`);
          const d12 = differing(f1, f2);
          ok(standby.every((f) => !like(f, f1)) && d12.some(recBox) && d12.every((i) => recBox(i) || leftBox(i) || tcBox(i)), `${tag}: the GUI's REC screen is up while recording and its counter counts (S-MOVFRAMES, 4.3.47): one frame 1 s apart differs in the counter's box, the time left's (S-MOVLEFT, 4.3.65) and the time code's (4.3.82) alone (${d12.filter(recBox).length} and ${d12.filter(leftBox).length} of ${d12.length} pixels)`);
          ok(has(second, PHASE_MOV_RECORDING, REC_STOP) && hits.mstop === 1 && acked(l2, 31).length === 1 && has(second, PHASE_MOV_STOP, REC_STOPPED),
            `${tag}: the second REC is 1097 in 115, api_movie's stop (TAKE_FUNC 31, S-MODACK's reply), 341 in 117: ${JSON.stringify(events(second).slice(0, 10))}, ${JSON.stringify(hits)}`);
          ok(p2 === PHASE_STILL && second.findIndex(([p]) => p === PHASE_STILL) > second.findIndex(([p, e]) => p === PHASE_MOV_STOP && e === REC_STOPPED) && sync(l2, 7).length === 1,
            `${tag}: back to STANDBY (101) and the take-ready's stop (TAKE_EXEC's synchronous command 7): phase ${p2}, ${JSON.stringify(l2.filter(([k]) => k === 'sync'))}`);
          ok(stopped.every((f) => standby.some((g) => like(f, g, leftBox))) && stopped.every((f) => !like(f, f1)), `${tag}: after the stop the movie standby screen again, but for the focal length shown at the dial's step and the time code and the time left (S-MOVFILE's file takes a second of it) (${stopped.length} frames)`);
          ok(rx.overruns === 0 && rx.running, `${tag}: AUD_MAIN's RX runs on through the recording with no overrun: ${JSON.stringify(rx)}`);
          ok(used.includes('S-MODACK') && used.includes('S-TAKERDY') && used.includes('A-AUDIO-2') && used.includes('S-MOVFRAMES') && !used.includes('S-RELSEQ'), `${tag}: the stand-ins: S-MODACK, S-TAKERDY, A-AUDIO-2, S-MOVFRAMES, no S-RELSEQ: ${used.join(' ')}`);
        } else {
          ok(first.slice(on + 1).every(([p]) => p === PHASE_MOV_READY) && p1 === PHASE_MOV_READY, `${tag}: MOV_READY (113) to the end of the press`);
          ok([...first, ...second].every(([, e]) => e !== REC_READY) && hits.start === 0 && hits.mstart === 0 && hits.mstop === 0,
            `${tag}: no RecReady (344), no recorder start, no api_movie start or stop: ${JSON.stringify(hits)}`);
          ok(has(second, PHASE_MOV_READY, MOVIE_ON) && has(second, PHASE_MOV_READY, MOVIE_OFF) && p2 === PHASE_MOV_READY,
            `${tag}: the second REC is MovieOn and MovieOff in 113, the sequence stays there: ${JSON.stringify(events(second).slice(0, 8))}`);
          ok(used.includes('S-MODACK') && !used.includes('S-TAKERDY') && !used.includes('S-RELSEQ'), `${tag}: the stand-ins: S-MODACK, no S-TAKERDY, no S-RELSEQ: ${used.join(' ')}`);
        }
      } else {
        ok(funcs[0] === 27 && funcs.every((f) => f === 27) && rec1 >= 2.5 && st.recording_s === null && st.card_used_s >= 2.5 && x.pl.stand_ins_in_use().includes('S-RELSEQ'),
          `${tag}: S-RELSEQ's recording: functions ${funcs}, ${rec1} s recording, then ${st.recording_s}, ${st.card_used_s} s used`);
      }
      if (!camapp && !mutant) {
        // the stop at every phase of the RX slot: no overrun, the sequence back in STANDBY (101), RX running on
        const out = sweep();
        for (let k = 0; k < 8; k++) {
          const o = out[k];
          ok(o && !o.err && o.overruns === 0 && o.late === 0 && o.running && o.phase === PHASE_STILL && o.wd === 0,
            `${tag}: the stop ${k * 0.5} ms after an RX slot's end: no RX overrun, back in STANDBY: ${o ? show(o) : 'not reached'}`);
        }
        ok(new Set(out.map((o) => Math.round((o.t - out[0].t) / 1e5) % 40)).size === 8, `${tag}: the sweep's stops at 8 distinct phases of the 4 ms slot: ${out.map((o) => ((o.t - out[0].t) / 1e6 % 4).toFixed(2)).join(' ')}`);
      }
      // back at P: a full shot
      dial('P'); idle(1500);
      const n0 = ca.card_images();
      s.key('s1', 'down'); s.camapp.pump(); idle(600); s.key('s2', 'down'); s.camapp.pump(); idle(700);
      s.key('s2', 'up'); s.camapp.pump(); s.key('s1', 'up'); s.camapp.pump(); idle(2000);
      const pics = ca.card_images() - n0;
      if (mutant) ok(pics === 0 && phase() === PHASE_MOV_READY, `${tag}: back at P the sequence is still in MOV_READY and a full shot takes no picture: ${pics}, phase ${phase()}`);
      else ok(pics === 1, `${tag}: back at P a full shot takes a picture: ${pics}, phase ${phase()}`);
      ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// REC at the mode dial's P (docs/hle-gaps/4.3.md 4.3.50), E143's addresses: the REC key (0x0200120a, the application's
// key 0x01000006 press, 0x01000007 release) is the key table 0x612c36bc's row of key 11, whose function property is
// MODE_CUSTOM_SW_2 (48) in still modes and MODE_MOVIE_CUSTOM_SW_2 (1237) in movie mode; the value maps to a function by
// the table 0x612c388c (754 -> 123, 44 -> 27), whose name is row id of the name table 0x612c303c ({id, 2, name}).
// Function 123 (HIGHRES) runs 0x510692ac -> 0x5106e06e at the press (endCtrlRelease, CLEAR SHOOTING FUNC 123) and
// 0x5106e171 at the release, which writes MODE_PIXSHIFT_SR_MENU (770). The components' trigger set 0x50cb032e takes
// MovieOn's application event at (128,sp) on entry (0x6036497c, which the registration 0x50ca4637 reads)
const KEY_SW2 = 48, KEY_MOVIE_SW2 = 1237, PIXSHIFT_SR = 770, FUNC_NAMES = 0x612C303C, FUNC_HIGHRES = 123, FUNC_MOVIE = 27;
const VAL_HIGHRES = 754, VAL_REC = 44, HIGHRES_PRESS = 0x5106E06E, HIGHRES_RELEASE = 0x5106E171, FUNC_DIRECT = 0x51068E37;
const TRIGGER_SET = 0x50CB032E, REC_EVENT = 0x0200120A, REC_PREPARE = 0x50BF19F9;
export async function recAtPSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { Settings } = await import('../refs/settings.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const ref = new Settings(loadImage());
  // the firmware's own defaults (D: the default table 0x605f9200, no region row sets them)
  ok(ref.raw_default(KEY_SW2)[0] === VAL_HIGHRES && ref.raw_default(KEY_MOVIE_SW2)[0] === VAL_REC,
    `the default table: MODE_CUSTOM_SW_2 ${JSON.stringify(ref.raw_default(KEY_SW2))} (want ${VAL_HIGHRES}), MODE_MOVIE_CUSTOM_SW_2 ${JSON.stringify(ref.raw_default(KEY_MOVIE_SW2))} (want ${VAL_REC})`);
  // the default (--take native) as the camera starts; the control: --take stand-in with MODE_CUSTOM_SW_2 set to REC
  // (44) through the settings' setter and the dial's step to Movie and back (the trigger set follows a mode change)
  for (const [tag, assign, extra] of [['the default', null, {}], ['--take stand-in, MODE_CUSTOM_SW_2 = 44 (REC)', VAL_REC, { take: 'stand-in' }]]) {
    let x = null;
    try {
      x = await open(null, null, extra);
      const { s, lab, idle, dial } = x, ca = s.camapp;
      const str = (a) => { let t = ''; for (let c; (c = lab.sim.read(a + t.length, 1)[0]) && t.length < 32;) t += String.fromCharCode(c); return t; };
      const fname = (id) => (lab.sim.u32(FUNC_NAMES + 12 * id) === id ? str(lab.sim.u32(FUNC_NAMES + 12 * id + 8) >>> 0) : null);
      const seq = [], funcs = [], movieOn = [], hits = { press: 0, release: 0, prepare: 0, start: 0 };
      let last = null;
      lab.observe(SEQ_PHASE_EVENT, (l, r) => { last = r.d3 >>> 0; const e = lab.sim.u32((r.sp >>> 0) + 16) & 0xFFFF; if (e !== 944) seq.push([last, e]); }, 'test: the sequence\'s phase and event');
      lab.observe(FUNC_DIRECT, (l, r) => funcs.push(lab.sim.u32((r.sp >>> 0) + 28)), 'test: the function direct\'s id');
      lab.observe(TRIGGER_SET, (l, r) => movieOn.push(lab.sim.u32((r.sp >>> 0) + 128) >>> 0), 'test: the trigger set\'s MovieOn event');
      lab.observe(HIGHRES_PRESS, () => { hits.press += 1; }, 'test: HIGHRES at the press');
      lab.observe(HIGHRES_RELEASE, () => { hits.release += 1; }, 'test: HIGHRES at the release');
      lab.observe(REC_PREPARE, () => { hits.prepare += 1; }, 'test: the recorder\'s prepare');
      lab.observe(REC_START, () => { hits.start += 1; }, 'test: the recorder\'s start');
      const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
      idle(1000);
      if (assign !== null) {
        const { API_SET } = await import('../src/lab/menu.mjs');
        lab.call(API_SET, { d0: KEY_SW2, d1: assign }, null, null, 50000000);
        s.settle('test MODE_CUSTOM_SW_2');
        idle(300); dial('MOVIE'); idle(1500);
        movieOn.length = 0;
        dial('P'); idle(1500);
        ok(lab.get(24) === 3 && lab.get(KEY_SW2) === VAL_REC && movieOn.length > 0 && movieOn.at(-1) === REC_EVENT,
          `${tag}: back at P (MODE_EXPOSE ${lab.get(24)}) the components' trigger set takes REC (0x0200120a) as MovieOn: ${movieOn.map((v) => v.toString(16))}`);
        seq.length = 0; funcs.length = 0;
        rec(); idle(3000);
        const first = seq.splice(0), f1 = funcs.splice(0);
        ok(f1.length >= 1 && f1.every((f) => f === FUNC_MOVIE) && fname(FUNC_MOVIE) === 'RECORDING_MOVIE' && hits.press === 0,
          `${tag}: REC at P runs RECORDING_MOVIE (${FUNC_MOVIE}, ${fname(FUNC_MOVIE)}), not HIGHRES: functions ${f1}, HIGHRES ${hits.press}`);
        const on = first.findIndex(([p, e]) => p === PHASE_STILL && e === MOVIE_ON);
        ok(on >= 0 && first[on + 1]?.[0] === PHASE_MOV_READY && first.some(([p, e]) => p === PHASE_MOV_READY && e === REC_READY) && first.some(([p, e]) => p === PHASE_MOV_FINISH && e === REC_STARTED) && last === PHASE_MOV_RECORDING && hits.prepare === 1 && hits.start === 1,
          `${tag}: REC at P is MovieOn (829) in 101, MOV_READY, RecReady (344), 340 in 114, MOV_RECORDING (115), as at Movie: ${JSON.stringify(first.slice(0, 14))}, ${JSON.stringify(hits)}, phase ${last}`);
        rec(); idle(2000);
        const second = seq.splice(0);
        ok(second.some(([p, e]) => p === PHASE_MOV_RECORDING && e === REC_STOP) && second.some(([p, e]) => p === PHASE_MOV_STOP && e === REC_STOPPED) && last === PHASE_STILL,
          `${tag}: the second REC stops it: 1097 in 115, 341 in 117, back in STANDBY (101): ${JSON.stringify(second.slice(0, 12))}, phase ${last}`);
      } else {
        ok(lab.get(24) === 3 && lab.get(KEY_SW2) === VAL_HIGHRES && lab.get(KEY_MOVIE_SW2) === VAL_REC && lab.get(PIXSHIFT_SR) === 0,
          `${tag}: at P (MODE_EXPOSE ${lab.get(24)}) MODE_CUSTOM_SW_2 reads ${lab.get(KEY_SW2)} (want ${VAL_HIGHRES}), MODE_MOVIE_CUSTOM_SW_2 ${lab.get(KEY_MOVIE_SW2)} (want ${VAL_REC}), MODE_PIXSHIFT_SR_MENU ${lab.get(PIXSHIFT_SR)}`);
        seq.length = 0; funcs.length = 0; movieOn.length = 0;
        rec(); idle(2000);
        const first = seq.splice(0), f1 = funcs.splice(0), sr1 = lab.get(PIXSHIFT_SR), h1 = { ...hits };
        ok(f1.length === 1 && f1[0] === FUNC_HIGHRES && fname(FUNC_HIGHRES) === 'HIGHRES' && h1.press === 1 && h1.release === 1,
          `${tag}: REC at P runs function ${FUNC_HIGHRES} (${fname(FUNC_HIGHRES)}), its press handler and its release step once each: functions ${f1}, ${JSON.stringify(h1)}`);
        ok(sr1 === 2, `${tag}: HIGHRES turns High Res Shot on: MODE_PIXSHIFT_SR_MENU 0 -> ${sr1}`);
        ok(first.length > 0 && first.every(([p, e]) => p === PHASE_STILL && e !== MOVIE_ON) && h1.prepare === 0 && h1.start === 0 && movieOn.length > 0 && movieOn.every((v) => v === 0),
          `${tag}: no movie: every sequence event in STANDBY (101), no MovieOn (829), no recorder prepare or start; the trigger sets High Res Shot's change makes have no MovieOn event: ${JSON.stringify(first.slice(0, 10))}, ${JSON.stringify(h1)}, ${movieOn.map((v) => v.toString(16))}`);
        rec(); idle(2000);
        const second = seq.splice(0), f2 = funcs.splice(0);
        ok(f2.length === 1 && f2[0] === FUNC_HIGHRES && lab.get(PIXSHIFT_SR) === 0 && hits.press === 2 && second.every(([p, e]) => p === PHASE_STILL && e !== MOVIE_ON) && hits.prepare === 0,
          `${tag}: the second REC runs HIGHRES again and turns High Res Shot off: functions ${f2}, MODE_PIXSHIFT_SR_MENU ${lab.get(PIXSHIFT_SR)}, ${JSON.stringify(hits)}, ${JSON.stringify(second.slice(0, 8))}`);
      }
      ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// REC at Movie on E146 and E147 under the body's default (movieRecSession's header; docs/hle-gaps/4.3.md 4.3.53). The
// sequence's phase and event after its log call are test_take_native.mjs's SEQ_PHASE_EVENT on each body (E143's
// instructions, D; the port's map does not hold the test's address); the movie position is E146's dial MOVIE and
// E147's still / movie switch at movie (1), the stills position the dial's P and the switch's stills (2)
const BODY_SEQ_PHASE_EVENT = { E146: 0x50C68E08, E147: 0x50C753C1 }[MODEL];
const BODY_RATE = { E146: 60, E147: 30 }[MODEL];
const UI_OUT_SOUND = 0x5014F7E0;   // E143's (the port's place on the body): UI_OUT's sound request, a0 the message, its first byte the op
async function movieRecBody() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openVolume } = await import('../refs/volume.mjs');
  for (const [tag, extra] of [[`${MODEL} default`, {}], [`${MODEL} default, the mutant no-movframes`, { x_mutant: 'no-movframes' }]]) {
    const mutant = extra.x_mutant === 'no-movframes';
    let x = null;
    try {
      x = await open(null, null, extra);
      const { pl, s, lab, idle, dial, frames } = x, ca = s.camapp, take = ca.take;
      const seq = [];
      let last = null;
      lab.observe(BODY_SEQ_PHASE_EVENT, (l, r) => { last = r.d3 >>> 0; const e = l.sim.u32((r.sp >>> 0) + 16) & 0xFFFF; if (e !== 944) seq.push(`${last}:${e}`); }, 'test: the sequence\'s phase and event');
      const ui = [];
      lab.observe(A(UI_OUT_SOUND), (l, r) => ui.push(l.sim.read(r.a0 >>> 0, 1)[0]), 'test: UI_OUT\'s sound requests');
      const files = () => {
        const v = openVolume((lba, n) => s.storage.card.read(lba, n)), out = [];
        const walk = (dir, at) => { for (const e of v.list(dir)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster, `${at}${e.name}/`); else out.push(`${at}${e.name} ${e.size}`); } };
        walk(undefined, '');
        return out;
      };
      const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
      const frame = () => Uint32Array.from(s.frame()[2]);
      const box = (f) => f.filter((v, i) => recBox(i));
      const position = (movie) => {
        if (MODEL === 'E147') { pl.run_input({ type: 'switch', id: 'still_movie', value: movie ? 1 : 2 }); ca.pump(); } else dial(movie ? 'MOVIE' : 'P');
      };
      ok(take && take.requests, `${tag}: the default runs TAKE's native route (${s.opts.take})`);
      idle(1000);
      position(true); idle(1500);
      const before = files(), standby = frames();
      seq.length = 0;
      const r0 = take.requests.length;
      rec(); idle(1200);
      const f1 = frame(); idle(1000);
      const f2 = frame(); idle(800);
      const rx = s.audio_hw?.port.status().rx;
      const first = seq.splice(0), p1 = last, rq1 = take.requests.slice(r0), m1 = ca.movframes && { ...ca.movframes };
      const r1 = take.requests.length;
      rec(); idle(2000);
      const second = seq.splice(0), p2 = last, rq2 = take.requests.slice(r1), after = files(), stopped = frames();
      const used = pl.stand_ins_in_use();
      ok(['101:829', '113:794', '113:344', '114:340'].every((e) => first.includes(e)) && p1 === PHASE_MOV_RECORDING,
        `${tag}: REC is MovieOn in 101, 794 and RecReady (344) in 113, 340 in 114, then MOV_RECORDING (115): ${first.slice(0, 12)}, phase ${p1}`);
      ok(rq1.some((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 2) && rq1.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 30),
        `${tag}: TAKE_MAIN takes the prepare (TAKE_EXEC 2) and TAKE_FUNC command 30, natively`);
      ok(['115:1097', '117:341'].every((e) => second.includes(e)) && p2 === PHASE_STILL && rq2.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 31),
        `${tag}: the second REC: 1097 in 115, TAKE_FUNC 31, 341 in 117, back in STANDBY (101): ${second.slice(0, 10)}, phase ${p2}`);
      if (mutant) ok(same(after, before), `${tag}: no file is written to the card: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
      else ok(before.length === 0 && after.length === 1 && /^DCIM\/100OMSYS\/P1010001\.MOV \d{6,8}$/.test(after[0]), `${tag}: the recording's file on the card (S-MOVFILE, 4.3.81): ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
      ok(standby.every((f) => !same(box(f), box(f1))) && stopped.every((f) => !same(box(f), box(f1)) && standby.some((g) => same(box(f), box(g)))),
        `${tag}: the REC counter's box is up while recording and the standby's again after the stop (${standby.length}, ${stopped.length} frames)`);
      const d12 = differing(f1, f2);
      if (!mutant) {
        ok(m1 && m1.code === BODY_RATE && m1.stopped === null && ca.movframes?.stopped !== null && ca.movframes_writes > 0,
          `${tag}: S-MOVFRAMES counts from api_movie's start at the mode's rate code ${BODY_RATE} to the stop: ${JSON.stringify(m1)} then ${JSON.stringify(ca.movframes)}, ${ca.movframes_writes} writes`);
        ok(d12.some(recBox) && d12.some(leftBox) && d12.some(tcBox) && d12.every((i) => recBox(i) || leftBox(i) || tcBox(i) || sqBlink(i)), `${tag}: the REC counter and the time code count and the time left goes down: two frames 1 s apart differ in their boxes and the blinking items alone (${d12.filter(recBox).length} and ${d12.filter(leftBox).length} of ${d12.length} pixels)`);
        ok(used.includes('S-MOVFRAMES') && !used.includes('S-TAKERDY') && !used.includes('S-RELSEQ'), `${tag}: the stand-ins: S-MOVFRAMES, no S-TAKERDY, no S-RELSEQ: ${used.filter((u) => /MOV|TAKERDY|RELSEQ|MODACK/.test(u)).join(' ')}`);
      } else {
        ok(ca.movframes === null && ca.movframes_writes === 0 && !used.includes('S-MOVFRAMES'), `${tag}: no S-MOVFRAMES: ${JSON.stringify(ca.movframes)}, ${ca.movframes_writes} writes`);
        ok(d12.every(sqBlink), `${tag}: the REC counter does not count (two frames 1 s apart differ in no item but the two that blink, whose phase at REC is the session's: ${d12.length} pixels, ${d12.filter((i) => !sqBlink(i)).length} elsewhere)`);
      }
      // the sound input (docs/hle-gaps/4.5.md 4.5.6): UI_OUT opens the audio port's RX at Movie, 750 slots of 768 bytes a
      // second from then on and through the recording, each re-armed in time; closed at the stills position
      ok(ui.some((o) => o === 4) && rx?.running && rx.starts === 1 && rx.overruns === 0 && rx.late === 0 && rx.slots > 750 * 3 / 4,
        `${tag}: UI_OUT's op 4 opened the sound input, which runs on under REC with no overrun: ops ${ui}, ${JSON.stringify(rx)}`);
      position(false); idle(1500);
      const rx0 = s.audio_hw.port.status().rx;
      ok(ui.at(-1) === 5 && !rx0.running && rx0.overruns === 0, `${tag}: back at the stills position UI_OUT's op 5 closes it: ops ${ui}, ${JSON.stringify(rx0)}`);
      const n0 = ca.card_images();
      s.key('s1', 'down'); ca.pump(); idle(600); s.key('s2', 'down'); ca.pump(); idle(700);
      s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(2000);
      ok(ca.card_images() - n0 === 1, `${tag}: back at the stills position a full shot takes a picture: ${ca.card_images() - n0}, phase ${last}`);
      ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// REC at S&Q on E147 (the header; docs/hle-gaps/4.3.md 4.3.64). E147's addresses (disassembly notation, D): the settings
// setter, MODE_IMAGE_QUALITY_MOVIE_SQ, the movie time query after its variant (d2 its record, +12 the ms recorded) and
// the entry of its variant for a copy's +748 of 100 and more; the creative dial's centre and start positions
const SQ_SET = 0x503F835F, SQ_QUALITY = 2237, QUERY_DONE = 0x50437D43, QUERY_FAST = 0x5045DF78, CREATIVE_CENTRE = 2;
// the items that change beside the counter's box (X): the two that blink through a recording at the lab's scene (the mark
// at the top left, the ISO box at the bottom right) and, on the variant for 100 and more, the time left, which counts down
const sqBlink = (i) => (i % 900 >= 50 && i % 900 < 100 && i < 900 * 40) || (i % 900 >= 750 && i >= 900 * 520);
const sqLeft = (i) => i % 900 >= 350 && i % 900 < 450 && i < 900 * 40;
export async function movieSqSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  if (MODEL !== 'E147') return { checks: 1, bad: ['the S&Q session is E147\'s (OM_EMU_MODEL=E147)'] };
  const { movFrames, movieSpeedOf } = await import('../src/lab/camapp.mjs');
  const M = movFrames();
  const speed = (code, v) => { try { const r = movieSpeedOf(M, code, v); return `${r.kind} ${r.fps.toFixed(2)}`; } catch (e) { return e.message; } };
  ok(speed(30, 0) === '100 29.97' && speed(30, 60) === '50 59.94' && speed(30, 15) === '200 14.99' && speed(60, 120) === '50 119.88' && speed(60, 60) === '100 59.94' && speed(24, 1) === '2402 1.00',
    `the kinds and rates: ${[[30, 0], [30, 60], [30, 15], [60, 120], [60, 60], [24, 1]].map(([c, v]) => speed(c, v))}`);
  const no = [speed(50, 60), speed(30, 100), speed(30, 7), speed(31, 60)];
  ok(/the kind 100 is not the pair's speed \(83\.4%\)/.test(no[0]) && /the kind 100 is not the pair's speed/.test(no[1]) && /\+14 7: none of/.test(no[2]) && /a code the movie time query does not convert/.test(no[3]) && no.every((m) => m.startsWith('S-MOVFRAMES: ')),
    `the kinds that are no speed, a rate and a code without a kind are refused by name: ${no.join(' | ')}`);
  for (const mutant of [false, true]) {
    const tag = `E147 S&Q${mutant ? ', the mutant no-movframes' : ''}`;
    let x = null;
    try {
      x = await open(null, null, mutant ? { x_mutant: 'no-movframes' } : {});
      const { pl, s, lab, idle } = x, ca = s.camapp;
      const u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
      let last = null, fast = 0;
      const seq = [], polls = [];
      lab.observe(BODY_SEQ_PHASE_EVENT, (l, r) => { last = r.d3 >>> 0; const e = l.sim.u32((r.sp >>> 0) + 16) & 0xFFFF; if (e !== 944) seq.push(`${last}:${e}`); }, 'test: the sequence\'s phase and event');
      lab.observe(QUERY_FAST, () => { if (ca.movframes?.stopped === null) fast += 1; }, 'test: the movie time query\'s variant');
      lab.observe(QUERY_DONE, (l, r) => polls.push([l.lab_time(), l.sim.u32((r.d2 >>> 0) + 12) >>> 0]), 'test: the movie time query\'s record');
      const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
      const turn = (id, value, ms) => { pl.run_input({ type: 'switch', id, value }); ca.pump(); idle(ms); };
      const frame = () => Uint32Array.from(s.frame()[2]);
      idle(1000);
      turn('still_movie', 0, 1500);
      if (!mutant) {
        seq.length = 0;
        rec(); idle(1500);
        ok(seq.includes('101:829') && !seq.some((e) => e.startsWith('113:')) && last === PHASE_STILL && ca.movframes === null, `${tag}: with the creative dial at COLOR REC records nothing: ${seq}, phase ${last}`);
        idle(3000);
      }
      turn('creative_dial', CREATIVE_CENTRE, 1500);
      // [the set (2237; null: the switch at movie), recorded rate, rate code, kind]
      for (const [set, v, code, kind] of mutant ? [[4, 60, 30, 50]] : [[4, 60, 30, 50], [10, 15, 30, 200], [9, 120, 60, 50], [null, 0, 30, 100]]) {
        const t = `${tag}, ${set === null ? 'back at movie' : `the set ${v} at ${code}`}`;
        turn('still_movie', 1, 1000);
        if (set !== null) {
          lab.call(SQ_SET, { d0: SQ_QUALITY, d1: set }, null, null, 50000000);
          s.settle('test MODE_IMAGE_QUALITY_MOVIE_SQ');
          turn('still_movie', 0, 1500);
        }
        seq.length = 0; polls.length = 0; fast = 0;
        const secs0 = ca.movleft_seconds;
        rec(); idle(1500);
        const f1 = frame(); idle(2100);
        const f2 = frame(), p1 = last, m1 = ca.movframes && { ...ca.movframes }, got = polls.slice(), n = fast, first = seq.splice(0);
        rec(); idle(2000);
        const end = ca.movframes && { ...ca.movframes }, kept = lab.sim.u32(M.copy + M.frames_at) >>> 0, second = seq.splice(0);
        ok(['101:829', '113:344', '114:340'].every((e) => first.includes(e)) && p1 === PHASE_MOV_RECORDING && second.includes('115:1097') && second.includes('117:341') && last === PHASE_STILL,
          `${t}: REC records (115) and the second REC stops it (101): ${first}, phase ${p1}; ${second}, phase ${last}`);
        if (mutant) {
          ok(ca.movframes === null && got.length > 0 && got.every(([, ms]) => ms === 0) && !differing(f1, f2).some(recBox), `${t}: the counter does not count: ${got.length} polls, ${got.at(-1)}, ${differing(f1, f2).filter(recBox).length} of its pixels change`);
          continue;
        }
        ok(m1?.code === code && m1.kind === kind && m1.rec === v && u16(M.copy + M.speed.at) === v, `${t}: the mode's rate code ${code}, kind ${kind} and +14 ${v}: ${JSON.stringify(m1)}, the copy's ${u16(M.copy + M.speed.at)}`);
        // the clip's seconds per second recorded are 100 / kind: each poll while recording, in whole seconds
        const runs = got.filter(([at]) => at > m1.t0), want = ([at]) => Math.floor((at - m1.t0) / 1e9 * 100 / kind + 1e-3);
        ok(runs.length > 3 && runs.at(-1)[1] === want(runs.at(-1)) * 1000 && runs.filter((p) => Math.abs(p[1] - want(p) * 1000) > 1000).length === 0,
          `${t}: the query's recorded time runs at ${100 / kind} of lab time: ${runs.at(-1)} (want ${want(runs.at(-1))} s) over ${runs.length} polls`);
        ok(v >= 100 ? n > 0 : n === 0, `${t}: the query's variant for 100 and more ran ${n} times`);
        const d = differing(f1, f2);
        // (the time left: at 120 the query's variant counts it, at the others S-MOVLEFT, at 60 and 15 one off a clip second)
        ok(d.some(recBox) && d.some(sqLeft) && d.every((i) => recBox(i) || sqBlink(i) || sqLeft(i) || tcBox(i)), `${t}: the REC counter counts: two frames 2.1 s apart differ in its box (${d.filter(recBox).length} of ${d.length} pixels) and in no item but the blinking ones, the time code and the time left (${d.filter(sqLeft).length} of its pixels)`);
        // the seconds taken: the lab's at the standard movie, the clip's in the file step's place up to 60, none above
        const secs = ca.movleft_seconds - secs0, ran = (end.stopped - end.t0) / 1e9, due = v >= 100 ? 0 : Math.floor(ran * 100 / kind + 1e-3);
        ok(v >= 100 ? secs === 0 : secs >= 1 && Math.abs(secs - due) <= 1, `${t}: S-MOVLEFT took ${secs} seconds in ${ran.toFixed(2)} s (want ${due})`);
        ok(end.stopped !== null && kept === Math.floor((end.stopped - end.t0) / 1e9 * (v ? v * 1000 / 1001 : 30000 / 1001)), `${t}: the count kept at the stop's: ${kept}, ${JSON.stringify(end)}`);
      }
      ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// the power lever's off at the dial's Movie (docs/hle-gaps/4.1.md 4.1.32's 2026-12-04 note), on --take native and
// --take stand-in: in the movie standby (before any REC, and after a recording's start and stop) and during a
// recording. TAKE_EXPOSE's state byte and EXP's error log 0x0e001f04 (TAKE_EXPOSE's state checks); TRA 692, the movie
// standby's end with a headphone in the jack, whose UI_OUT close of the audio input waits for AUD_MAIN's RX stop at the
// port's next slot
const EXPOSE_STATE = 0x62ABD78A, EXP_STATE_ERR = 0x0e001f04, TRA_MOVIE_END = 692, APP_SHUTDOWN_FROM = '0x5107f160';
export async function moviePowerSession() {
  const bad = [], waits = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const route of ['native', 'stand-in']) {
    for (const [when, phones] of [['standby', false], ['after a recording', false], ['recording', false], ['after a recording', true]]) {
      const tag = `--take ${route}, the lever's off at Movie (${when}${phones ? ', a headphone in the jack' : ''})`;
      let x = null;
      try {
        x = await open(null, null, { take: route });
        const { pl, s, lab, idle, dial } = x, ca = s.camapp, take = ca.take;
        const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
        if (phones) { s.switch_input('fw_1711', 0); ca.pump(); }
        idle(1000);
        dial('MOVIE'); idle(1500);
        if (when !== 'standby') { rec(); idle(3000); }
        if (when === 'after a recording') { rec(); idle(2000); }
        ok(ca.filming() === (when === 'recording') && (when !== 'after a recording' || ca.movframes?.stopped > 0),
          `${tag}: ${when === 'recording' ? 'a recording runs' : 'no recording runs'} before the lever: ${JSON.stringify(ca.movframes)}`);
        const state = lab.sim.read(EXPOSE_STATE, 1)[0], r0 = take?.requests.length ?? 0, t0 = ca.tra_native.length;
        const errs = () => lab.kernel.errors.filter(([c]) => (c >>> 0) === EXP_STATE_ERR).map(([, , d]) => d?.[1]);
        if (route === 'native') {
          // (TAKE_EXPOSE's 0x400, 0x503 and 0x500 natively at the movie take-ready take it 1 -> 2 -> 3 -> 4, and
          // TAKE_FUNC 30's 0xc00 4 -> 7; the stop's 0xc01 and 0x501 7 -> 4 -> 1)
          ok(state === (when === 'recording' ? 7 : 1), `${tag}: TAKE_EXPOSE's state byte ${state} before the lever (want ${when === 'recording' ? 7 : 1})`);
        }
        const out = pl.power('off');
        const tra = ca.tra_native.slice(t0).filter(([id]) => id === TRA_MOVIE_END), follow = out?.power_off?.follow ?? [];
        ok(pl.phase === 'off' && follow.length === 2 && follow[0].fn === 'shutDown' && follow[0].from.includes(APP_SHUTDOWN_FROM) && follow[1].fn === 'startShutDown',
          `${tag}: the application's shutDown (from ${APP_SHUTDOWN_FROM}) and startShutDown, followed to the last write: ${pl.phase} ${JSON.stringify(follow)}`);
        ok(errs().length === 0, `${tag}: no error log 0x0e001f04 in the session (lines ${errs()})`);
        ok(phones ? tra.length === 1 && tra[0][2] === 0 : tra.length === 0, `${tag}: the application's TRA 692 ${phones ? 'answered 0' : 'not sent'}: ${JSON.stringify(tra)}`);
        // (after a recording the lever's step ends before the shutDown, with a headphone in the jack with TRA 692
        // waiting, X. In the standby before any REC the native route's step runs on to the shutDown; on --take
        // stand-in that depends on the start's phase: with the IO expanders' tasks, whose init holds the start 17 ms,
        // the shutDown comes in the step, and 192 ms after it with the first idle 17 to 40 ms longer; with ioexp_task
        // off 192 ms after it at each, X, docs/hle-gaps/4.7.md 4.7.60. So nothing is asked of it there)
        if (when === 'after a recording') {
          // (with H-F1BLANK's start the native route's step with the headphone runs on to it, the other three do not, X)
          waits.push([route, phones, (out.power_off.shutdown_wait_ns ?? 0) / 1e6]);
        }
        if (route === 'native' && when === 'recording') {
          const cmds = take.requests.slice(r0).filter((q) => q.dir === 'out' && q.name === 'TAKE_EXPOSE').map((q) => `${q.task}:${q.command}:${q.answer}`);
          ok(['TAKE_FUNC:3073:native', 'TAKE_MAIN:1281:native', 'TAKE_FUNC:1:native'].every((c) => cmds.includes(c)),
            `${tag}: TAKE_EXPOSE takes 0xc01, TAKE_MAIN's 0x501 and the off (1) natively: ${cmds.join(' ')}`);
        }
        x = null;
      } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
      if (x?.pl.session) x.pl.close_session();
    }
  }
  ok(waits.length === 4 && waits.filter(([, , ms]) => ms > 0).length >= 3, `the shutDown comes in lab time after the lever's step after a recording: ${JSON.stringify(waits)} ms on`);
  // the controls: the mutant takeae-500 (--take native; S-TAKEAE answering TAKE_EXPOSE's 0x500 and 0x501 at its queue,
  // 4.1.28's form) leaves the state byte at 3, and the lever's off during a recording stops on 0x0e001f04; the mutant
  // no-shutdown-wait (--take stand-in; H-POWER takes the lever's step alone) stops after a recording with no shutDown
  for (const [tag, extra, rec2, want] of [
    ['the mutant takeae-500, the lever\'s off at Movie (recording)', { take: 'native', x_mutant: 'takeae-500' }, false, /firmware error log: 0x0e001f04 from .*disasm 0x50576a2a/],
    ['the mutant no-shutdown-wait, the lever\'s off at Movie (after a recording)', { take: 'stand-in', x_mutant: 'no-shutdown-wait' }, true, /called shutDown 0 and startShutDown 0 times/]]) {
    let x = null;
    try {
      x = await open(null, null, extra);
      const { pl, s, lab, idle, dial } = x, ca = s.camapp;
      const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
      idle(1000);
      dial('MOVIE'); idle(1500);
      rec(); idle(3000);
      if (rec2) { rec(); idle(2000); }
      const state = lab.sim.read(EXPOSE_STATE, 1)[0];
      let err = null;
      try { pl.power('off'); } catch (e) { err = e.message; }
      ok(err !== null && want.test(err) && (rec2 || state === 3), `${tag}: the power-off stops (${rec2 ? '' : `TAKE_EXPOSE's state byte ${state}; `}${String(err).slice(0, 200)})`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    if (x?.pl.session) x.pl.close_session();
  }
  return { checks, bad };
}

export async function movieRecProbe() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = 'TAKE_MAIN natively (--take probe)';
  let x = null;
  try {
    x = await open('1', null, { take: 'probe', cpu2: 'native' });
    const { s, lab, idle, dial } = x, take = s.camapp.take;
    const seq = [], log = [];
    let last = null;
    lab.observe(SEQ_PHASE_EVENT, (l, r) => { last = r.d3 >>> 0; seq.push([last, lab.sim.u32((r.sp >>> 0) + 16) & 0xFFFF]); }, 'test: the sequence\'s phase and event');
    const own = s.camapp.take_log.bind(s.camapp);
    s.camapp.take_log = () => { const o = own(); log.push(...o); return o; };
    idle(1000);
    dial('MOVIE'); idle(1500);
    const r0 = take.requests.length;
    seq.length = 0; log.length = 0;
    s.key('rec', 'down'); s.camapp.pump(); idle(100); s.key('rec', 'up'); s.camapp.pump(); idle(3000);
    log.push(...s.camapp.log.splice(0));
    const rq = take.requests.slice(r0), evs = seq.filter(([, e]) => e !== 944);
    const synced = log.filter(([k, d]) => k === 'take sync' && /synchronous TAKE_EXEC command 2 .* from 0x503ec117: to TAKE_MAIN natively/.test(d));
    ok(synced.length === 1 && !log.some(([k, d]) => k === 'sync' && /^queue 90 /.test(d)), `${tag}: the prepare's synchronous TAKE_EXEC command 2 goes to TAKE_MAIN, not to S-MODACK: ${JSON.stringify(log.filter(([k]) => /sync/.test(k)))}`);
    const k2 = rq.findIndex((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 2);
    const cmd2 = rq[k2];
    ok(cmd2 && cmd2.state === 0 && cmd2.handler === IDLE_PREPARE, `${tag}: TAKE_MAIN takes command 2 in Idle (0) with the handler 0x503a1187: ${JSON.stringify(cmd2)}`);
    const reply = rq.findIndex((q, k) => k > k2 && q.dir === 'out' && q.task === 'TAKE_MAIN' && cmd2 && q.queue === cmd2.reply && q.status === 0 && /^native: TAKE's reply/.test(q.answer));
    const event = rq.findIndex((q, k) => k > k2 && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.queue === 6 && q.event === TAKE_READY_EVENT);
    ok(reply > k2 && event > reply, `${tag}: TAKE_MAIN replies status 0 to the send's own queue (${cmd2?.reply}), then posts 0x04080032 to queue 6: reply at ${reply}, event at ${event}`);
    ok(evs.some(([p, e]) => p === PHASE_MOV_READY && e === TAKE_READY_FINISH) && evs.some(([p, e]) => p === PHASE_MOV_READY && e === REC_READY), `${tag}: the sequence takes 794 and RecReady (344) in 113: ${JSON.stringify(evs.slice(0, 10))}`);
    const t30 = rq.findIndex((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 30);
    const asks = rq.slice(t30).filter((q) => q.dir === 'out').map((q) => `${q.task}>${q.name}:${q.command}`);
    ok(t30 >= 0 && asks.includes('TAKE_FUNC>TAKE_FOCUS:2563') && asks.includes('TAKE_FUNC>TAKE_EXPOSE:3072') && asks.includes('TAKE_EXPOSE>EXP_MOVIE:1294') && asks.includes('TAKE_EXPOSE>EXP_MOVIE:1289'),
      `${tag}: TAKE_FUNC takes command 30 and asks TAKE_FOCUS 0xa03 and TAKE_EXPOSE 0xc00, which asks EXP_MOVIE 1294 and 1289: ${asks.slice(0, 12).join(' ')}`);
    ok(!rq.slice(t30).some((q) => q.dir === 'out' && q.task === 'TAKE_FUNC' && q.queue === 6) && last === PHASE_MOV_FINISH, `${tag}: TAKE_FUNC 30 does not reply (EXP_MOVIE waits for the frames) and the sequence stays in 114: phase ${last}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

// The recording time under REC at Movie (docs/hle-gaps/4.3.md 4.3.46), E143's addresses: the GUI polls
// OlyHfwOpeShoot::getTime (0x50add9c5) every 200 ms; with the application's shooting state word 10 (0x6035ea3c: 1 from
// START_SHOOTING_MOVIE (92) to STOP_SHOOTING_MOVIE (97), the callback table 0x60dc9df0, its setter 0x50ab60b7) it asks
// getMovieTime (0x50adae70), else getMovieTimeInMedia (0x50adaff7); at 0x50adda40 its outputs are (44,sp) the time
// left and (40,sp) the time recorded, in seconds; 0x50adaea0 follows getMovieTime's call of api_movie's recorded time
// (0x503f1cc4, d0 in 1/600 s). The movie time query reads the movie module's copy 0xa32ed128: +720 the frame-rate code,
// +724 the frames, which the module's set-up (0x5045c3fd) fills from TAKE_MOV's take job (its flag's bit 1 step
// 0x506e458b). The reactive's UPDATE_SHOOTING_TIME (108) post for notification 1325 (0x50af4d15) and the one sender of
// 1325 (0x50cadd0e). The REC counter's box on the 900 x 600 frame (x 120..280, y 4..36)
const GET_TIME = 0x50add9c5, GET_MOVIE_TIME = 0x50adae70, GET_MOVIE_TIME_MEDIA = 0x50adaff7, GET_TIME_OUT = 0x50adda40;
const RECORDED_RET = 0x50adaea0, SHOOT_STATE_MOVIE = 0x6035ea3c, MOVIE_INFO = 0xa32ed128, MOVIE_SETUP = 0x5045c3fd;
const TAKE_MOV_STEP = 0x506e458b, POST_UPDATE_TIME = 0x50af4d15, SEND_1325 = 0x50cadd0e, MOVIE_TIME_ERR = 0x39000903;
const recBox = (i) => i % 900 >= 120 && i % 900 < 280 && Math.floor(i / 900) >= 4 && Math.floor(i / 900) < 36;
export async function movieRecTimeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // the default (S-MOVFRAMES: the copy holds the frames counted at the movie module's rate since api_movie's start,
  // docs/hle-gaps/4.3.md 4.3.47) and the mutant no-movframes (4.3.46's state: the copy at 0, the counter at 00:00)
  for (const [tag, extra] of [['the default, REC at Movie: the recording time', {}], ['the mutant no-movframes, REC at Movie: the recording time', { x_mutant: 'no-movframes' }]]) {
    const counted = !extra.x_mutant;
    let x = null;
    try {
      x = await open(null, null, extra);
      const { s, lab, idle, dial, frame } = x, ca = s.camapp;
      const polls = [], recorded = [], hits = { setup: 0, step: 0, post108: 0, send1325: 0 };
      let path = null;
      lab.observe(GET_TIME, () => { path = null; }, 'test: getTime');
      lab.observe(GET_MOVIE_TIME, () => { path = 'movie'; }, 'test: getMovieTime');
      lab.observe(GET_MOVIE_TIME_MEDIA, () => { path = 'media'; }, 'test: getMovieTimeInMedia');
      lab.observe(GET_TIME_OUT, (l, r) => { polls.push({ t: lab.lab_time(), path, left: l.sim.u32((r.sp >>> 0) + 44) >>> 0, rec: l.sim.u32((r.sp >>> 0) + 40) >>> 0, word: l.sim.u32(REMAIN_WORDS + 4) >>> 0, st: l.sim.u32(SHOOT_STATE_MOVIE) >>> 0 }); }, 'test: getTime\'s outputs');
      lab.observe(RECORDED_RET, (l, r) => { recorded.push(r.d0 >>> 0); }, 'test: api_movie\'s recorded time');
      lab.observe(MOVIE_SETUP, () => { hits.setup += 1; }, 'test: the movie module\'s set-up');
      lab.observe(TAKE_MOV_STEP, () => { hits.step += 1; }, 'test: TAKE_MOV\'s bit 1 step');
      lab.observe(POST_UPDATE_TIME, () => { hits.post108 += 1; }, 'test: the reactive\'s UPDATE_SHOOTING_TIME');
      lab.observe(SEND_1325, () => { hits.send1325 += 1; }, 'test: notification 1325\'s send');
      const info = () => [lab.sim.read(MOVIE_INFO + 720, 1)[0], lab.sim.u32(MOVIE_INFO + 724) >>> 0];
      const setInfo = (code, frames) => { const w = new Uint8Array(4); new DataView(w.buffer).setUint32(0, frames, true); lab.sim.write(MOVIE_INFO + 720, Uint8Array.of(code)); lab.sim.write(MOVIE_INFO + 724, w); };
      const errs = () => lab.kernel.errors.filter(([c]) => (c >>> 0) === MOVIE_TIME_ERR).length;
      const span = (list) => list.length ? `${list.length} polls, paths ${[...new Set(list.map((p) => p.path))]}, state ${[...new Set(list.map((p) => p.st))]}, recorded ${[...new Set(list.map((p) => p.rec))]}, left ${[...new Set(list.map((p) => p.left))]}` : 'no poll';
      const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
      idle(1000); dial('MOVIE'); idle(1500);
      polls.length = 0; idle(1000);
      const standby = polls.splice(0), left = standby[0]?.left;
      ok(standby.length >= 4 && standby.every((p) => p.path === 'media' && p.st === 0 && p.rec === 0 && p.left > 0),
        `${tag}: in the movie standby the GUI polls getTime (getMovieTimeInMedia, state word 10 at 0): ${span(standby)}`);
      ok(info()[0] === 0 && info()[1] === 0 && ca.movframes === null, `${tag}: before a recording the movie info holds rate code 0 and 0 frames: ${info()}`);
      rec();
      const t0 = ca.movframes?.t0 ?? null;
      idle(500);
      polls.length = 0; recorded.length = 0;
      const e0 = errs(), ta = lab.lab_time();
      const f1 = frame(); idle(2000);
      const f2 = frame(), during = polls.splice(0), rret = recorded.splice(0), ms = (lab.lab_time() - ta) / 1e6, d12 = differing(f1, f2);
      ok(during.length >= Math.floor(ms / 200) - 1 && during.every((p) => p.path === 'movie' && p.st === 1),
        `${tag}: recording, the GUI polls getTime every 200 ms with getMovieTime (state word 10 at 1, START_SHOOTING_MOVIE): ${span(during)} in ${ms} ms`);
      // S-MOVLEFT's callback publishes the display event 0x04070100 once a second, which sends 1325 and posts 108 (4.3.65)
      const secs = counted ? ca.movleft_seconds : 0;
      ok(hits.setup === 0 && hits.step === 0 && hits.post108 === secs && hits.send1325 === secs && (counted ? secs >= 2 : true),
        `${tag}: the movie module's set-up and TAKE_MOV's take step do not run, one notification 1325 and one UPDATE_SHOOTING_TIME (108) per second taken off the time left (${secs}): ${JSON.stringify(hits)}`);
      const [code, frames] = info();
      if (counted) {
        // each poll's recorded time is the whole seconds of the frames at 59.94 fps counted from api_movie's start up
        // to the poll, and the time left is the remain word less it (getMovieTime: left = total - recorded, 4.3.46; the
        // word goes down by one a second itself, S-MOVLEFT, 4.3.65)
        const want = (p) => Math.floor(Math.floor((p.t - t0) / 1e9 * (60000 / 1001)) / (60000 / 1001));
        const off = during.filter((p) => p.rec !== want(p) || p.left !== p.word - p.rec);
        ok(t0 !== null && t0 < ta && off.length === 0 && during.at(-1).rec >= 2 && during.at(-1).rec > during[0].rec,
          `${tag}: getTime's recorded time follows lab time from api_movie's start (${during.map((p) => `${p.rec}@${((p.t - t0) / 1e9).toFixed(2)}`).join(' ')}), the time left the remain word (${[...new Set(during.map((p) => p.word))]}, from ${left}) less it: ${off.length} off`);
        ok(rret.length >= during.length && rret.at(-1) === during.at(-1).rec * 600 && rret.every((v, i) => i === 0 || v >= rret[i - 1]),
          `${tag}: api_movie's recorded time (1/600 s) grows with the polls: ${[...new Set(rret)]}`);
        const fnow = Math.floor((lab.lab_time() - t0) / 1e9 * (60000 / 1001));
        ok(code === 60 && Math.abs(frames - fnow) <= 12 && errs() === e0,
          `${tag}: the movie info holds the movie module's rate code ${code} (60, 59.94 fps) and ${frames} frames (${fnow} at lab now), and the query logs no 0x39000903 (${errs() - e0})`);
        ok(d12.some(recBox) && d12.some(leftBox) && d12.some(tcBox) && d12.every((i) => recBox(i) || leftBox(i) || tcBox(i)), `${tag}: the REC counter, the time left and the time code count: two frames 2 s apart differ in their boxes alone (${d12.filter(recBox).length} and ${d12.filter(leftBox).length} of ${d12.length} pixels)`);
        ok(x.pl.stand_ins_in_use().includes('S-MOVFRAMES'), `${tag}: the status lists S-MOVFRAMES: ${x.pl.stand_ins_in_use().filter((n) => /MOV/.test(n))}`);
        rec(); idle(1500);
        const kept = info()[1], tstop = ca.movframes?.stopped ?? null;
        polls.length = 0; idle(600);
        const after = polls.splice(0);
        ok(tstop !== null && kept === Math.floor((tstop - t0) / 1e9 * (60000 / 1001)) && after.length > 0 && after.every((p) => p.path === 'media' && p.st === 0 && p.left <= left && p.left >= left - 2),
          `${tag}: after the stop (STOP_SHOOTING_MOVIE) getMovieTimeInMedia again (${span(after)}), the movie info kept at the stop's count ${kept}`);
        // a second recording counts from 0 again (the movie module's request reset at a new take, 0x5042e03b)
        rec(); idle(800);
        polls.length = 0; idle(600);
        const again = polls.splice(0);
        ok(again.length > 0 && again.every((p) => p.path === 'movie' && p.rec <= 2) && info()[1] < kept,
          `${tag}: a second recording counts from 0 again: ${span(again)}, ${info()[1]} frames`);
        rec(); idle(1500);
      } else {
        ok(rret.length >= during.length && rret.every((v) => v === 0) && during.every((p) => p.rec === 0 && p.left === left),
          `${tag}: api_movie's recorded time is 0 at every poll, getTime's recorded 0 s and the time left unchanged (${left} s): ${[...new Set(rret)]}, ${span(during)}`);
        ok(code === 0 && frames === 0 && errs() > e0 && !x.pl.stand_ins_in_use().includes('S-MOVFRAMES'),
          `${tag}: the movie info's rate code ${code} and frames ${frames}, the query's 0x39000903 logged ${errs() - e0} times, no S-MOVFRAMES`);
        ok(same(f1, f2), `${tag}: the REC counter does not count (two frames 2 s apart the same)`);
        // the control: the movie info written as a set-up would (code 60, 59.94 fps; 750 frames) makes the next polls
        // report 12 s recorded and the GUI draw it in the REC counter's box; written back to 0 they report 0 again
        setInfo(60, 750); idle(600);
        const f3 = frame(), wrote = polls.splice(0), rret2 = recorded.splice(0), d3 = differing(f2, f3);
        ok(wrote.length > 0 && wrote.at(-1).rec === 12 && wrote.at(-1).left === left - 12 && rret2.at(-1) > 0,
          `${tag}: the control, the movie info at 750 frames of 59.94 fps: getTime reports 12 s recorded: ${span(wrote)}, api_movie ${rret2.at(-1)}`);
        ok(d3.some(recBox), `${tag}: the control: the REC counter's box redrawn (${d3.filter(recBox).length} of ${d3.length} pixels changed)`);
        setInfo(0, 0); idle(600);
        const back = polls.splice(0);
        ok(back.length > 0 && back.at(-1).rec === 0 && back.at(-1).left === left, `${tag}: the control written back: ${span(back)}`);
        rec(); idle(1500);
        polls.length = 0; idle(600);
        const after = polls.splice(0);
        ok(after.length > 0 && after.every((p) => p.path === 'media' && p.st === 0), `${tag}: after the stop (STOP_SHOOTING_MOVIE) getMovieTimeInMedia again: ${span(after)}`);
      }
      ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// The movie standby's time left and time code (docs/hle-gaps/4.3.md 4.3.52), E143's addresses: the GUI's
// getMovieCountdownTime asks api_movie's 0x503f3cf5, whose outputs at 0x503f3e2a are (a3) the time left and (a2) the
// time recorded in seconds, from the movie time query's record (at 0x503f3dda: sp+32 the record, +0 / +4 the time left
// in ms, the first unless the setting 15209 at (24,sp) is set, +12 the recorded, +16 / +20 the time code's seconds and
// frame); the query's record filled by 0x5045ada2 (the copy's +716 at 0) or 0x5045ae5d (+716 set), the time code by
// 0x5044f25f from 0xa32ec7c0 / 0xa32ec7c4 in the time code's mode 1. The remain words 0xa32ed404 come from the movie
// module's remain query 0x5042dacb (d1 the card's space DCF remain passes, 0x5087e9f5) through 0x5045c4ac (d0, d1).
// The time left item's box and the time code item's box on the 900 x 600 frame, the getTime output (0x50adda40, (44,sp))
const CD_QUERY_RET = 0x503f3dda, CD_OUT = 0x503f3e2a, REMAIN_QUERY = 0x5042dacb, REMAIN_STORE = 0x5045c4ac, REMAIN_WORDS = 0xa32ed404;
const FILL_RECORD = 0x5045ada2, FILL_RECORD_716 = 0x5045ae5d, TIME_CODE_FILL = 0x5044f25f, TC_SEC = 0xa32ec7c0, TC_FRAME = 0xa32ec7c4;
// The card's space DCF remain passes: the free allocation units (UNIT sectors, the volume's 128 clusters) less one for
// its reserve of some 50 clusters (0x5088825f). FILE_CLUSTERS leaves an odd unit count, so whole 8 MiB would not match
const LEFT_FLAG = 15209, FILE_CLUSTERS = 30100, UNIT = 8192;
const leftBox = (i) => i % 900 >= 300 && i % 900 < 480 && Math.floor(i / 900) < 40;
const tcBox = (i) => i % 900 >= 60 && i % 900 < 300 && Math.floor(i / 900) >= 45 && Math.floor(i / 900) < 85;
const boxOf = (f, box) => f.filter((_, i) => box(i));
export async function movieTimeLeftSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { openCardFs, cardDevice } = await import('../src/lab/cardfs.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  // one 8 GiB card through both sessions: blank (the firmware formats it at the first start), then with a file over
  // FILE_CLUSTERS of its free clusters written by the host between them (src/lab/cardfs.mjs fill)
  const card = new SdCard();
  const w32 = (lab, a, v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); lab.sim.write(a, b); };
  const free = () => openVolume((lba, n) => card.read(lba, n)).freeClusters();
  const level = async (tag, controls) => {
    let pl = null;
    try {
      pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
        { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
      pl.open_session();
      const s = pl.session, lab = s.lab;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const names = s.status().mode_dial_positions.map((p) => p.name);
      const cd = [], rec = [], stores = [], space = [], hits = { ada2: 0, ae5d: 0, tc: 0 };
      const force = { cd: null, gt: null, wrote: 0 };
      lab.observe(CD_OUT, (l, r) => { if (force.cd !== null) w32(l, r.a3 >>> 0, force.cd); cd.push([l.sim.u32(r.a3 >>> 0) >>> 0, l.sim.u32(r.a2 >>> 0) >>> 0]); }, 'test: the countdown\'s outputs');
      lab.observe(CD_QUERY_RET, (l, r) => { const sp = r.sp >>> 0; rec.push({ d0: r.d0 & 0xffff, flag: l.sim.u32(sp + 24) >>> 0, w: [0, 4, 12, 16].map((o) => l.sim.u32(sp + 32 + o) >>> 0), frame: l.sim.read(sp + 52, 1)[0] }); }, 'test: the countdown\'s query record');
      lab.observe(REMAIN_STORE, (l, r) => { stores.push([r.d0 >>> 0, r.d1 >>> 0]); }, 'test: the remain words\' store');
      lab.observe(REMAIN_QUERY, (l, r) => { space.push(r.d1 >>> 0); }, 'test: the remain query\'s space');
      lab.observe(FILL_RECORD, () => { hits.ada2 += 1; }, 'test: the record\'s fill');
      lab.observe(FILL_RECORD_716, () => { hits.ae5d += 1; }, 'test: the record\'s +716 fill');
      lab.observe(TIME_CODE_FILL, () => { hits.tc += 1; }, 'test: the time code\'s fill');
      lab.observe(GET_TIME_OUT, (l, r) => { if (force.gt !== null) { w32(l, (r.sp >>> 0) + 44, force.gt); force.wrote += 1; } }, 'test: getTime\'s outputs');
      idle(1000); s.switch_input('mode_dial', names.indexOf('MOVIE')); s.camapp.pump(); idle(2500);
      for (const a of [cd, rec, stores, space]) a.length = 0;
      idle(1000);
      const left = cd[0]?.[0], words = [lab.sim.u32(REMAIN_WORDS) >>> 0, lab.sim.u32(REMAIN_WORDS + 4) >>> 0];
      ok(cd.length >= 3 && cd.every(([l, r]) => l === left && r === 0) && left > 0 && rec.length >= cd.length && rec.every((q) => q.d0 === 0 && q.flag === 0 && lab.get(LEFT_FLAG) === 0),
        `${tag}: the movie standby's countdown polls api_movie's time left: ${cd.length} polls, left ${[...new Set(cd.map((c) => c[0]))]} s, recorded ${[...new Set(cd.map((c) => c[1]))]}; the setting ${LEFT_FLAG} ${lab.get(LEFT_FLAG)} (the record's +0)`);
      ok(rec.every((q) => q.w[0] === words[0] * 1000 && q.w[1] === words[1] * 1000 && q.w[2] === 0 && Math.ceil(q.w[0] / 1000) === left) && stores.length > 0 && stores.every(([a, b]) => a === words[0] && b === words[1]),
        `${tag}: the time left is the query record's +0 (${rec[0]?.w}), the remain words ${words} x 1000 the remain query stored (${JSON.stringify([...new Set(stores.map(String))])})`);
      ok(hits.ada2 > 0 && hits.ae5d === 0 && lab.sim.read(MOVIE_INFO + 716, 2).every((b) => b === 0) && hits.tc > 0 && rec.every((q) => q.w[3] === 0 && q.frame === 0),
        `${tag}: the copy's +716 at 0 so 0x5045ada2 fills the record (${JSON.stringify(hits)}), the time code's seconds and frame 0`);
      const f0 = frame(s);
      const out = { left, words, space: [...new Set(space)], f0 };
      if (controls) {
        // which output is drawn: getTime's time left forced to 3723 s leaves the time left item as it was; the
        // countdown's forced to 3723 s redraws it; unforced, it is back
        force.gt = 3723; idle(600);
        const fg = frame(s); force.gt = null;
        force.cd = 3723; idle(600);
        const fc = frame(s); force.cd = null; idle(600);
        const fb = frame(s);
        ok(force.wrote >= 2 && same(boxOf(f0, leftBox), boxOf(fg, leftBox)), `${tag}: getTime's time left forced to 3723 s (${force.wrote} times): the time left item unchanged (not what it draws)`);
        ok(!same(boxOf(f0, leftBox), boxOf(fc, leftBox)) && same(boxOf(f0, leftBox), boxOf(fb, leftBox)), `${tag}: the countdown's time left forced to 3723 s redraws the time left item, and unforced it is back`);
        // the time code: its seconds and frame written (1:02:03, frame 12) redraw the time code item; written back to 0
        w32(lab, TC_SEC, 3723); lab.sim.write(TC_FRAME, Uint8Array.of(12)); idle(600);
        const ft = frame(s), trec = rec.at(-1);
        w32(lab, TC_SEC, 0); lab.sim.write(TC_FRAME, Uint8Array.of(0)); idle(600);
        const ft0 = frame(s);
        ok(trec?.w[3] === 3723 && trec?.frame === 12 && !same(boxOf(f0, tcBox), boxOf(ft, tcBox)) && same(boxOf(f0, tcBox), boxOf(ft0, tcBox)) && same(boxOf(f0, leftBox), boxOf(ft, leftBox)),
          `${tag}: the time code's seconds and frame written (3723, 12): the record's +16 / +20 ${trec?.w[3]} / ${trec?.frame}, the time code item redrawn alone, then back`);
      }
      ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
      return out;
    } finally { pl?.close_session(); }
  };
  const frame = (s) => Uint32Array.from(s.frame()[2]);
  try {
    const a = await level('a blank 8 GiB card formatted at the start', false);
    for (const k of ['state', 'selected', 'bus4']) card[k] = { state: 'idle', selected: false, bus4: false }[k];
    const freeA = free(), filled = openCardFs(cardDevice(card)).fill('PART.BIN', { clusters: FILE_CLUSTERS }), freeB = free();
    const spc = openVolume((lba, n) => card.read(lba, n)).spc, units = (f) => (Math.floor(f * spc / UNIT) - 1) * UNIT;
    const b = await level(`the card with ${FILE_CLUSTERS} clusters taken`, true);
    const want = Math.floor(a.left * freeB / freeA);
    ok(filled.clusters === FILE_CLUSTERS && freeB === freeA - FILE_CLUSTERS && b.left < a.left && Math.abs(b.left - want) <= 1,
      `the time left follows the card's free space: ${a.left} s at ${freeA} free clusters, ${b.left} s at ${freeB} (${want} in proportion)`);
    // the space DCF remain passes is the free allocation units less one, in sectors: X at both levels
    ok(a.space.length === 1 && b.space.length === 1 && a.space[0] === units(freeA) && b.space[0] === units(freeB) && b.space[0] < a.space[0],
      `the remain query's space (DCF remain's): ${a.space} and ${b.space} sectors, the free clusters' ${freeA * spc} and ${freeB * spc} in whole units of 4 MiB down, less one (${units(freeA)}, ${units(freeB)})`);
    ok(!same(boxOf(a.f0, leftBox), boxOf(b.f0, leftBox)), 'the time left item differs between the two fill levels');
  } catch (e) { bad.push(`the time left: ${e.message.slice(0, 800)}`); checks++; }
  return { checks, bad };
}

// The time left's computation (docs/hle-gaps/4.3.md 4.3.65), E143's: 0x5044871c (d0 the copy's recording byte, a0 a
// block: +0 the slot, +2 the resolution code, +4 the free space in sectors, +8 the free DCF file count; it answers +16
// the header in sectors, +20 the bytes a second, +32 the time left in 1/600 s), the property read and set (d0 the
// object, d1 the element), the movie mode's object and its columns, the codec's and the sound's objects; the tables
// (run time, main block): bits a second by resolution column (40 bytes), rate (8) and long GOP (4) for codec 0 and 1,
// those of a speed movie by rate, the sound's bits a second and the header's bytes by column (60) and rate (12)
const REMAIN_CALC = 0x5044871c, PROP_READ = 0x500417da, PROP_WRITE = 0x5004188b, RESERVE = 0x5045558b, FS_KIND = 0x504556cf;
const MODE_OBJ = 0xf021, RES_OBJ = 0xf031, SIZE_OBJ = 0xf041, FPS_OBJ = 0xf061, SPEED_OBJ = 0x6c22, CODEC_OBJ = 0x6c31, SOUND_OBJ = 0x1d61;
const RATES = [0x606d9840, 0x606d9908], SPEED_RATES = [0x606d98e0, 0x606d99a8], SOUND_RATES = 0x60358de4, HEADERS = 0x606d99d0;
const RES_COL = { 9: 0, 8: 0, 6: 1, 3: 2 }, FPS_ROW = { 60: 0, 50: 1, 30: 2, 25: 3, 24: 4, 23: 4 };
const FILE_LIMIT = 8388608, FILE_SPARE = 81920;
export async function movieRemainCalcSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const img = loadImage(), dv = new DataView(img.buffer, img.byteOffset, img.byteLength), word = (a) => dv.getUint32(a - IMAGE_BASE, true);
  const s = await openSession({ model: MODEL, say: () => {} });
  try {
    s.step('wait:1500');
    const call = (q) => {
      const r = s.input({ type: 'debug', op: 'call', limit: 5000000, ...q }), d = r.debug ?? r;
      if (!d.ok || d.end !== 'return') throw new Error(`the call of 0x${q.fn.toString(16)}: ${JSON.stringify(d.error ?? d).slice(0, 300)}`);
      return d;
    };
    const get = (id, i = 0) => Number(call({ fn: PROP_READ, regs: { d0: id, d1: i, a0: 0 } }).regs.d0) >>> 0;
    const calc = (res, free) => {
      const r = call({ fn: REMAIN_CALC, regs: { d0: 0, a0: 'scratch' }, scratch: 64, mem: [['scratch+2', Buffer.from([res, 0]).toString('hex')], ['scratch+4', `=${free}`], ['scratch+8', '=8999100']], read: [['scratch', 36]] });
      const b = Buffer.from(r.reads[0].hex, 'hex');
      return { ret: Number(r.regs.d0) & 0xffff, header: b.readUInt32LE(16), rate: b.readUInt32LE(20), left: b.readUInt32LE(32) / 600 };
    };
    const sectors = (b) => Math.ceil(b / 512);
    const reserve = Number(call({ fn: RESERVE, regs: { d0: 0 } }).regs.d0) >>> 0, fs = Number(call({ fn: FS_KIND, regs: { d0: 0 } }).regs.d0) & 0xffff;
    ok(fs === 2 && reserve === 4194304, `the card is FAT32 (kind ${fs}, a file's limit ${FILE_LIMIT} sectors), its reserve one unit of ${reserve} bytes`);
    // the firmware's arithmetic: the video's rate and 3 % over it plus the sound's, in bytes; each 4 GiB file's header
    // and 40 MiB are taken off, and the reserve; whole seconds. shift: the control's, a rate column off
    const seconds = (m, free, shift = 0) => {
      const speed = get(SPEED_OBJ, m), codec = get(CODEC_OBJ) === 1 ? 1 : 0, col = RES_COL[get(RES_OBJ, m)], row = FPS_ROW[get(FPS_OBJ, m)], gop = get(SIZE_OBJ, m) === 5 ? 0 : 4;
      const bits = speed ? word(SPEED_RATES[codec] + row * 8 + (speed >= 200 ? 0 : 4)) : word(RATES[codec] + col * 40 + ((row + shift) % 5) * 8 + gop);
      const rate = (Math.floor(bits / 100) * 103 + word(SOUND_RATES + (speed === 0 && get(SOUND_OBJ) === 1 ? 8 : 0))) >>> 3, header = sectors(word(HEADERS + col * 60 + row * 12));
      const left = free <= sectors(reserve) + header + FILE_SPARE ? 0 : Math.floor((free - Math.ceil(free / FILE_LIMIT) * (FILE_SPARE + header) - sectors(reserve)) / sectors(rate));
      return { bits, rate, header, left };
    };
    const mode0 = get(MODE_OBJ), got = {};
    try {
      for (const m of [0, 1, 2, 3, 5, 7, 8]) for (const free of [16646144, 14721024]) {
        call({ fn: PROP_WRITE, regs: { d0: MODE_OBJ, d1: 0, a0: 0, a1: m } });
        const c = calc(get(RES_OBJ, m), free), w = seconds(m, free);
        (got[m] ??= []).push(c.left);
        ok(get(MODE_OBJ) === m && c.ret === 0 && c.rate === w.rate && c.header === w.header && c.left === w.left,
          `movie mode ${m} at ${free} free sectors: ${JSON.stringify(c)}, computed ${JSON.stringify(w)}`);
        if (m === 7 && free === 16646144) ok(seconds(m, free, 3).left !== c.left, `the control: mode 7 with another rate's row does not give ${c.left} s`);
      }
    } finally { call({ fn: PROP_WRITE, regs: { d0: MODE_OBJ, d1: 0, a0: 0, a1: mode0 } }); }
    ok(mode0 === 1 && got[1][0] === 325 && new Set(Object.values(got).map((v) => v[0])).size >= 5, `the default's mode ${mode0} gives ${got[1][0]} s, the seven modes ${JSON.stringify(got)}`);
  } catch (e) { bad.push(`the time left's computation: ${e.message.slice(0, 800)}`); checks++; }
  await s.close();
  return { checks, bad };
}

// The time left while recording (4.3.65): the movie module's once-a-second callback of the audio record and its store's
// return address (0x50431c2d's, run time), the poll's store (0x50448d7c's), the setting 15209 through the property map
// (the same number on the three bodies, D: api_movie's countdown E146 0x503eff98, E147 0x503fdd38). By body: the
// countdown's outputs (CD_OUT), the store, its two calls (their returns 7 bytes on, at run time) and the card's
// seconds on the blank 8 GiB card in the body's default mode (X)
const TIME_LEFT = { E143: { cd: CD_OUT, store: REMAIN_STORE, words: REMAIN_WORDS, second: 0x50431c01, second_store: 0x50431c2d, poll_store: 0x50448d7c, left: 325 },
  E146: { cd: 0x503f0057, store: 0x50450eb0, words: 0xa32e9dc0, second: 0x5042d7f0, second_store: 0x5042d81c, poll_store: 0x5043f948, left: 325 },
  E147: { cd: 0x503fddf7, store: 0x5045f5d7, words: 0xa32e8dec, second: 0x5043bafd, second_store: 0x5043bb29, poll_store: 0x5044dd61, left: 645 } }[MODEL];
export async function movieTimeLeftRecSession() {
  const { IMAGE_BASE } = await import('../src/fw/model.mjs');
  const returnOf = (call) => call + 7 - 0x50000000 + IMAGE_BASE, T = TIME_LEFT, SECOND_RET = returnOf(T.second_store), POLL_RET = returnOf(T.poll_store);
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const [tag, extra] of [[`${MODEL} default, REC at Movie: the time left`, {}], [`${MODEL}, the mutant no-movleft, REC at Movie: the time left`, { x_mutant: 'no-movleft' }]]) {
    const counts = !extra.x_mutant;
    let x = null;
    try {
      x = await open(null, null, extra);
      const { s, lab, idle, dial, frame } = x, ca = s.camapp;
      const cd = [], stores = [];
      let cbs = 0;
      lab.observe(T.cd, (l, r) => { cd.push({ t: lab.lab_time(), left: l.sim.u32(r.a3 >>> 0) >>> 0 }); }, 'test: the countdown\'s outputs');
      lab.observe(T.store, (l, r) => { stores.push([r.d0 >>> 0, r.d1 >>> 0, r.mdr >>> 0]); }, 'test: the remain words\' store');
      lab.observe(T.second, () => { cbs += 1; }, 'test: the audio record\'s once-a-second callback');
      const words = () => [0, 4].map((o) => lab.sim.u32(T.words + o) >>> 0);
      const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
      const movie = () => { if (MODEL === 'E147') { x.pl.run_input({ type: 'switch', id: 'still_movie', value: 1 }); ca.pump(); } else dial('MOVIE'); };
      idle(1000); movie(); idle(1500);
      const left = cd.at(-1)?.left, f0 = lab.get(LEFT_FLAG);
      stores.length = 0;
      rec(); idle(400);
      const t0 = ca.movframes?.t0, a = frame();
      cd.length = 0; stores.length = 0;
      idle(3000);
      const b = frame(), polls = cd.splice(0), st = stores.splice(0), f1 = lab.get(LEFT_FLAG), n = Math.floor((lab.lab_time() - t0) / 1e9), d = differing(a, b);
      ok(left === T.left && f0 === 0 && f1 === 1, `${tag}: ${left} s in the standby with the setting ${LEFT_FLAG} ${f0}, ${f1} while recording`);
      if (counts) {
        ok(cbs === n && n >= 3 && st.length === n && st.every(([p, q, r], i) => p === left - 1 - i && q === p && r === SECOND_RET),
          `${tag}: each second one callback (${cbs} in ${n} s), the only store of the remain words, one less each: ${JSON.stringify(st)}`);
        // a callback runs at the end of the 50 ms slice its second falls in: a poll in that slice still reads the one before
        const off = polls.filter((p) => { const e = (p.t - t0) / 1e9; return p.left !== left - Math.floor(e) && !(e % 1 < 0.1 && p.left === left - Math.floor(e) + 1); });
        ok(polls.length >= 10 && off.length === 0 && polls.at(-1).left === left - n, `${tag}: the countdown follows (${[...new Set(polls.map((p) => p.left))]}), ${off.length} of ${polls.length} polls off`);
        ok(d.some(leftBox), `${tag}: the time left item redrawn (${d.filter(leftBox).length} pixels)`);
        ok(x.pl.stand_ins_in_use().includes('S-MOVLEFT'), `${tag}: the status lists S-MOVLEFT`);
        for (const o of [0, 4]) lab.sim.write(T.words + o, Uint8Array.of(1, 0, 0, 0));
        idle(2500);
        ok(words().every((v) => v === 0) && cd.at(-1).left === 0, `${tag}: from 1 s left the words go to 0 and stay: ${words()}, the countdown ${cd.at(-1)?.left}`);
      } else {
        ok(cbs === 0 && st.length > 0 && st.every(([p, q, r]) => p === left && q === left && r === POLL_RET) && polls.length >= 10 && polls.every((p) => p.left === left),
          `${tag}: every poll stores the card's value again and the countdown stays: ${JSON.stringify([...new Set(st.map(String))])}, ${[...new Set(polls.map((p) => p.left))]}`);
        ok(d.length > 0 && !d.some(leftBox) && !x.pl.stand_ins_in_use().includes('S-MOVLEFT'), `${tag}: the time left item unchanged, no S-MOVLEFT`);
      }
      rec(); idle(1500);
      cd.length = 0; stores.length = 0; idle(600);
      // (less what S-MOVFILE's file takes of the card, 4.3.81: no more than the time recorded)
      const took = Math.ceil((ca.movframes.stopped - t0) / 1e9);
      ok(cd.length > 0 && cd.every((p) => p.left === cd[0].left && p.left <= left && p.left >= left - took) && stores.every(([,, r]) => r === POLL_RET) && lab.get(LEFT_FLAG) === 0,
        `${tag}: after the stop the polls compute from the card again (${[...new Set(cd.map((p) => p.left))]}), the setting ${lab.get(LEFT_FLAG)}`);
      ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// REC in the high-speed set by the camera's keys (E143, and E146 by OM_EMU_MODEL; docs/hle-gaps/4.3.md 4.3.82): at Movie
// OK opens the control panel, its quality item (one down, three right) the sets, whose fourth is FHD 120 / 60p, the movie
// module's mode 8. The countdown's outputs as TIME_LEFT's: the time left at a3, the recorded seconds at a2
const HIGH_SPEED = { mode: 8, code: 60, kind: 50, rec: 120 };
export async function movieHighSpeedSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { movFrames, movieSpeedOf } = await import('../src/lab/camapp.mjs');
  const M = movFrames(), H = HIGH_SPEED, T = TIME_LEFT;
  if (!M?.speed?.words) return { checks: 1, bad: [`the high-speed set's session is E143's and E146's (${MODEL})`] };
  const speed = (code, v, kind) => { try { const r = movieSpeedOf(M, code, v, kind); return `${r.kind} ${r.fps.toFixed(2)}`; } catch (e) { return e.message; } };
  ok(speed(60, 0, 100) === '100 59.94' && speed(60, 120, 50) === '50 119.88' && speed(30, 120, 25) === '25 119.88', `the kinds and rates: ${[speed(60, 0, 100), speed(60, 120, 50), speed(30, 120, 25)]}`);
  const no = [speed(60, 0, 50), speed(60, 120, 100), speed(31, 120, 50)];
  ok(/\+14 0: the kind 50, not 100/.test(no[0]) && /the kind 100 is not the pair's speed \(50\.0%\)/.test(no[1]) && /a code the movie time query does not convert/.test(no[2]) && no.every((m) => m.startsWith('S-MOVFRAMES: ')),
    `a kind with no recorded rate, one that is not its rates' speed and an unknown code are refused by name: ${no.join(' | ')}`);
  for (const control of [false, true]) {
    const tag = `${MODEL} FHD 120/60p${control ? ', the control' : ''}`;
    let x = null;
    try {
      x = await open(null, null, control ? { x_mutant: 'no-movframes' } : {});
      const { pl, s, lab, idle, dial, frame } = x, ca = s.camapp, cd = [];
      const word = (t) => { const p = lab.sim.u32(t.find(([m]) => m === H.mode)[1]) >>> 0, b = lab.sim.read(p, 2); return { p, v: b[0] | b[1] << 8 }; };
      const mode = () => lab.sim.read(lab.sim.u32(M.mode_ptr) >>> 0, 1)[0];
      const press = (k, ms = 300) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
      lab.observe(T.cd, (l, r) => { cd.push({ t: lab.lab_time(), left: l.sim.u32(r.a3 >>> 0) >>> 0, rec: l.sim.u32(r.a2 >>> 0) >>> 0 }); }, 'test: the countdown\'s outputs');
      const words = () => [0, 4].map((o) => lab.sim.u32(T.words + o) >>> 0);
      idle(1000); dial('MOVIE'); idle(1500);
      const m0 = mode();
      press('ok', 600); press('down'); for (let i = 0; i < 3; i++) press('right');
      press('ok', 800); for (let i = 0; i < 3; i++) press('right');
      press('ok', 1000); press('s1', 1000);
      ok(m0 !== H.mode && mode() === H.mode && word(M.kinds).v === H.kind && word(M.speed.words).v === H.rec, `${tag}: the panel's fourth set is the movie module's mode ${mode()} (from ${m0}), kind ${word(M.kinds).v}, recorded at ${word(M.speed.words).v}`);
      cd.length = 0; idle(500);
      const w0 = words(), standby = cd.at(-1)?.left;
      ok(standby === w0[0] && w0[1] > 0 && w0[1] < w0[0], `${tag}: the standby shows the first remain word (${standby} of ${w0})`);
      press('rec', 400);
      const m1 = ca.movframes && { ...ca.movframes };
      idle(800);                 // past the screen's change to a recording's
      cd.length = 0;
      const a = frame(); idle(3000);
      // (the card's access mark and, with the exposure at the range's end, the ISO blink: a frame in the same phases)
      const other = () => differing(a, frame()).some((i) => !recBox(i) && !leftBox(i));
      for (let k = 0; !control && k < 12 && other(); k++) idle(100);
      const b = frame(), d = differing(a, b), polls = cd.splice(0), wn = words();
      ok(pl.phase === 'running' && polls.length >= 10, `${tag}: REC records on: ${pl.phase}, ${polls.length} polls`);
      if (control) {
        ok(m1 === null && polls.every((p) => p.rec === 0) && !d.some(recBox), `${tag}: with no-movframes nothing counts: ${[...new Set(polls.map((p) => p.rec))]}, ${d.filter(recBox).length} of the counter's pixels`);
        press('rec', 1500);
        x.pl.close_session(); x = null;
        continue;
      }
      ok(m1?.code === H.code && m1.kind === H.kind && m1.rec === H.rec, `${tag}: counted at ${JSON.stringify(m1)}`);
      const want = (p) => Math.floor((p.t - m1.t0) / 1e9 * 2 + 1e-3), off = polls.filter((p) => Math.abs(p.rec - want(p)) > 1 || p.left !== w0[1] - p.rec);
      ok(off.length === 0 && polls.at(-1).rec === want(polls.at(-1)) && polls.at(-1).rec >= 6,
        `${tag}: two clip seconds per lab second, the time left the second remain word less them: ${polls.map((p) => `${p.rec}/${p.left}@${((p.t - m1.t0) / 1e9).toFixed(2)}`).join(' ')}, ${off.length} off`);
      ok(same(wn, w0) && ca.movleft_seconds === 0, `${tag}: no writer takes a second off the remain words: ${w0} then ${wn}, ${ca.movleft_seconds} callbacks`);
      ok(d.some(recBox) && d.some(leftBox) && d.every((i) => recBox(i) || leftBox(i)), `${tag}: the REC counter and the time left alone redrawn (${d.filter(recBox).length} and ${d.filter(leftBox).length} of ${d.length} pixels)`);
      ok(['S-MOVFRAMES', 'S-MOVLEFT'].every((n) => pl.stand_ins_in_use().includes(n)), `${tag}: the status lists both stand-ins`);
      press('rec', 1500);
      cd.length = 0; idle(500);
      const end = ca.movframes;
      // (less what S-MOVFILE's file takes of the card, 4.3.81: no more than the clip's time)
      const took = Math.ceil(2 * (end.stopped - m1.t0) / 1e9);
      ok(end.stopped !== null && cd.length > 0 && cd.every((p) => p.left === cd[0].left && p.left <= standby && p.left >= standby - took) && pl.phase === 'running',
        `${tag}: the second REC stops it, the standby's time left again: ${[...new Set(cd.map((p) => p.left))]} of ${standby}, a clip of ${took} s, ${pl.phase}`);
      ok((lab.sim.u32(M.copy + M.frames_at) >>> 0) === Math.floor((end.stopped - end.t0) / 1e9 * 120000 / 1001), `${tag}: the count kept at the stop's: ${lab.sim.u32(M.copy + M.frames_at) >>> 0}`);
      // the control of the kind: its word written as 40, no speed of 60 played over 120 recorded, stops the session at REC
      lab.sim.write(word(M.kinds).p, Uint8Array.of(40, 0));
      let stop = null;
      try { press('rec', 1500); } catch (e) { stop = e.message; }
      ok(/S-MOVFRAMES: .*the kind 40 is not the pair's speed/.test(stop ?? ''), `${tag}: the kind word written as 40 stops the session at REC: ${stop?.slice(0, 200)}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// The recording's time code (docs/hle-gaps/4.3.md 4.3.82; E143, E146 and E147 by OM_EMU_MODEL): the display's words after
// the raw count's (fact movie_timecode), +4 the seconds and +8 the frame, against the drop frame of the count worked out
// here (29.97 fps: the numbers 0 and 1 left out at each minute but the tenth). Free Run is chosen in the menu, with a
// kept state in memory so that the clock is set, as the menu asks
const dropFrame = (n) => {
  const ten = 17982, m = n % ten, k = n + 18 * Math.floor(n / ten) + 2 * Math.max(0, Math.floor((m - 2) / 1798));
  return [Math.floor(k / 30), k % 30];
};
const TC_CLOCK = 1767268800;                                                     // 2026-01-01 12:00:00
export async function movieTimeCodeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { movTimecode } = await import('../src/lab/camapp.mjs');
  const T = movTimecode();
  ok(same(dropFrame(1799), [59, 29]) && same(dropFrame(1800), [60, 2]) && same(dropFrame(17982), [600, 0]), `the test's drop frame: ${[1799, 1800, 17982].map((n) => dropFrame(n))}`);
  const { replayNvram } = await import('../src/lab/nvramdoc.mjs');
  for (const kind of ['Rec Run', 'the control no-movtimecode', ...(MODEL === 'E147' ? [] : ['Free Run'])]) {
    const tag = `${MODEL} time code, ${kind}`, free = kind === 'Free Run', control = kind.startsWith('the control');
    let x = null;
    try {
      x = await open(null, null, control ? { x_mutant: 'no-movtimecode' } : {}, free ? { nvram: replayNvram({ start: null, sessions: [{ clock: TC_CLOCK }] }, 'the time code test') } : {});
      const { pl, s, lab, idle, dial, frame } = x, ca = s.camapp;
      const u32 = (a) => lab.sim.u32(a) >>> 0, shown = () => [u32(T.raw + 4), u32(T.raw + 8) & 0xff];
      const press = (k, ms = 300) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
      idle(1000);
      if (MODEL === 'E147') { pl.run_input({ type: 'switch', id: 'still_movie', value: 1 }); ca.pump(); } else dial('MOVIE');
      idle(1500);
      if (free) {
        // MENU, the video tab, its fifth page, Time Code Settings (third), Count Up (second), Free Run
        press('menu', 1200); s.dial_input('sub', -3); ca.pump(); idle(600);
        for (let i = 0; i < 4; i++) press('right', 400);
        press('down'); press('down'); press('ok', 700); press('down'); press('ok', 600); press('right'); press('ok', 600);
        press('menu', 500); press('menu', 1500);
        const a = shown(), f1 = frame(), t = lab.lab_time();
        idle(3000);
        const b = shown(), d = differing(f1, frame()), secs = (lab.lab_time() - t) / 1e9;
        ok(Math.abs(b[0] - a[0] - secs) <= 1 && b[0] > a[0] && d.some(tcBox), `${tag}: chosen in the menu it runs in the standby: ${a} then ${b} in ${secs.toFixed(2)} s, ${d.filter(tcBox).length} of its item's pixels redrawn`);
        press('rec', 1500);
        const r = shown(), m = ca.movframes?.tc;
        ok(m?.base > 0 && same(r, dropFrame(m.at)) && r[0] >= b[0], `${tag}: REC counts on from the clock's time code: ${r}, ${JSON.stringify(m)}`);
        press('rec', 1500);
        ok(shown()[0] > r[0], `${tag}: after the stop it runs on: ${shown()}`);
        ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
        x.pl.close_session(); x = null;
        continue;
      }
      ok(same(shown(), [0, 0]), `${tag}: 00:00:00:00 in the standby: ${shown()}`);
      press('rec', 400);
      const m = () => ca.movframes, half = m().code >= 50, want = (n) => (half ? n >> 1 : n);
      const f1 = frame(), polls = [];
      for (let i = 0; i < 8; i++) { idle(300); polls.push([ca.movie_frames(), u32(T.raw), shown()]); }
      const d = differing(f1, frame());
      if (control) {
        ok(polls.every(([, , w]) => same(w, [0, 0])) && !d.some(tcBox) && d.some(recBox), `${tag}: the REC counter counts and the time code stands: ${JSON.stringify(polls.at(-1))}`);
        x.pl.close_session(); x = null;
        continue;
      }
      // one a frame, at 60p one per two; the item is run at the end of a slice of 50 ms
      const lag = 2 + Math.ceil(m().fps * 0.05);
      const off = polls.filter(([n, raw, w]) => !same(w, dropFrame(raw)) || raw > want(n) || raw < want(Math.max(0, n - lag)) - 1);
      ok(off.length === 0 && polls.at(-1)[2][0] >= 2, `${tag}: in step with the frames of the REC counter (${m().fps.toFixed(2)} fps, code ${m().code}): ${JSON.stringify(polls)}, off ${JSON.stringify(off)}`);
      ok(d.some(tcBox) && d.some(recBox), `${tag}: the item redrawn with the counter (${d.filter(tcBox).length} pixels)`);
      ok(polls.every(([n, , w]) => Math.abs(w[0] - Math.floor(n / m().fps)) <= 1), `${tag}: its seconds are the counter's`);
      press('rec', 1000);
      const kept = shown(), last = want(Math.max(0, ca.movie_frames() - 1));
      idle(1000);
      ok(same(kept, dropFrame(last + 1)) && same(shown(), kept), `${tag}: the stop keeps the last frame's plus one (${last} + 1): ${kept}, a second later ${shown()}`);
      press('rec', 600);
      const again = m().tc;
      ok(again.base === last + 1 && u32(T.raw) > last + 1 && same(shown(), dropFrame(u32(T.raw))), `${tag}: the next REC goes on from it: ${JSON.stringify(again)}, ${shown()}`);
      press('rec', 1000);
      // a minute's end: the kept time code put at 1785 frames by the firmware's own end of a recording (the harness's call)
      lab.call(T.end, { d0: 1784 }, null, null, 5000000); s.settle('test: the time code kept'); idle(300);
      ok(same(shown(), dropFrame(1785)), `${tag}: the kept time code put at ${shown()}`);
      press('rec', 200);
      const over = [];
      for (let i = 0; i < 20; i++) { idle(50); over.push([u32(T.raw), ...shown()]); }
      ok(over.some(([, sec]) => sec === 59) && over.some(([, sec]) => sec === 60) && over.every(([raw, ...w]) => same(w, dropFrame(raw))) && !over.some(([, sec, f]) => sec === 60 && f < 2),
        `${tag}: over the minute the frames 0 and 1 are left out: ${JSON.stringify(over)}`);
      press('rec', 1000);
      ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

// movieFramePathSession's addresses (E143; docs/hle-gaps/4.3.md 4.3.51, D): the word holding the through request 7
// (0x506da0c0's store), its event slots' offsets (+92 0x500, +96 0x600, +116 0xb00, +124 0xd00) and their run-time
// values; TAKE_MOV's record's copy (0x62a415d8: +4 at 0x62a415dc) and the wrapper record's (0x62a416d4: +4 at
// 0x62a416d8) with their run-time values (0x506da82a, 0x506decf3), the record's branch byte (0x62a411ab = 1) and the
// through's stop word (0x62a41624); the slots' history word; cam.c's notifier, the slot +4 caller, slot +4's body,
// the take job's post, TAKE_MOV's take job, slot +12's body, the movie request's update and its +352 test, MVR's
// record start and the recording byte's setter; the recording byte, the movie module's request (0x62962518) and
// TAKE_MOV's movie record's +352
const THR_REQ_WORD = 0x62a40850, THR_SLOTS = [[92, 0x60700ac0], [96, 0x60700cfe], [116, 0x60700099], [124, 0x60700910]];
const MOV_REC_SLOT4 = 0x62a415dc, MOV_WRAP_SLOT4 = 0x62a416d8, MOV_REC_BRANCH = 0x62a411ab, THR_STOP_WORD = 0x62a41624;
const SLOT_HISTORY = 0x62a4164c, CAM_NOTIFIER = 0x50155e66, SLOT4_CALLER = 0x506dff0d, SLOT4_BODY = 0x506da82f;
const TAKE_JOB_POST = 0x506e43fe, TAKE_JOB = 0x506e4618, SLOT12_BODY = 0x506daed5, MOVREQ_UPDATE = 0x5045ac88;
const MOVREQ_352 = 0x5044e80a, MVR_REC_START = 0x50460dc7, REC_BYTE_SET = 0x5044be0f, REC_BYTE = 0xa32e8d7d;
const MOVIE_REQ = 0x62962518, EV_500 = 0x506dfaa0;
export async function movieFramePathSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const h8 = (v) => '0x' + (v >>> 0).toString(16);
  for (const [tag, extra] of [['the default, REC at Movie: TAKE_MOV\'s frame path', {}], ['the mutant no-movframes, REC at Movie: two 0x500 frames by hand', { x_mutant: 'no-movframes' }]]) {
    const byHand = !!extra.x_mutant;
    let x = null;
    try {
      x = await open(null, null, extra);
      const { s, lab, idle, dial } = x, ca = s.camapp;
      const hits = {}, at352 = [];
      for (const [a, n] of [[CAM_NOTIFIER, 'notifier'], [SLOT4_CALLER, 'slot4caller'], [SLOT4_BODY, 'slot4'], [TAKE_JOB_POST, 'post'], [TAKE_JOB, 'job'],
        [SLOT12_BODY, 'slot12'], [MOVREQ_UPDATE, 'update'], [MOVIE_SETUP, 'setup'], [MVR_REC_START, 'mvrstart'], [REC_BYTE_SET, 'recbyte']]) {
        hits[n] = 0;
        lab.observe(a, () => { hits[n] += 1; }, `test: ${n}`);
      }
      lab.observe(MOVREQ_352, (l, r) => { at352.push(l.sim.u32((r.a0 >>> 0) + 352) >>> 0); }, 'test: the movie request update\'s +352');
      const rec = () => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); };
      idle(1000); dial('MOVIE'); idle(1500);
      const r0 = ca.take.requests.length;
      rec(); idle(1500);
      const req = lab.sim.u32(THR_REQ_WORD) >>> 0, slots = THR_SLOTS.map(([o]) => lab.sim.u32(req + o) >>> 0);
      ok(req !== 0 && THR_SLOTS.every(([, v], i) => slots[i] === v) && lab.sim.read(THR_STOP_WORD, 2)[0] === 0,
        `${tag}: recording, the through request 7 (${h8(req)}) is open with its four event slots (${slots.map(h8)})`);
      ok((lab.sim.u32(MOV_REC_SLOT4) >>> 0) === 0x606fb84a && (lab.sim.u32(MOV_WRAP_SLOT4) >>> 0) === 0x606ffd13 && lab.sim.read(MOV_REC_BRANCH, 1)[0] === 1,
        `${tag}: TAKE_MOV's record's slot +4 (${h8(lab.sim.u32(MOV_REC_SLOT4))}) and its wrapper (${h8(lab.sim.u32(MOV_WRAP_SLOT4))}) installed behind the slots`);
      const movCmd = ca.take.requests.slice(r0).filter((q) => q.name === 'MOV_COMMAND');
      ok(movCmd.length === 1 && movCmd[0].task === 'TAKE_FUNC' && movCmd[0].command === 16 && movCmd[0].sync && movCmd[0].answer === 'status 0' && hits.mvrstart === 0 && hits.recbyte === 0 && lab.sim.read(REC_BYTE, 1)[0] === 0,
        `${tag}: TAKE_FUNC 30's MOV_COMMAND 16 is S-TAKEREQ's (${JSON.stringify(movCmd.map((q) => [q.task, q.command, q.answer]))}), MVR's record start (${hits.mvrstart}) and the recording byte's setter (${hits.recbyte}) do not run, the byte ${lab.sim.read(REC_BYTE, 1)[0]}`);
      ok((lab.sim.u32(SLOT_HISTORY) >>> 0) === 0 && hits.notifier === 0 && hits.slot4caller === 0 && hits.slot4 === 0 && hits.slot12 === 0 && hits.post === 0 && hits.job === 0 && hits.setup === 0,
        `${tag}: no event slot runs while recording (history ${h8(lab.sim.u32(SLOT_HISTORY))}): ${JSON.stringify(hits)}`);
      if (!byHand) {
        ok(x.pl.stand_ins_in_use().includes('S-MOVFRAMES') && ca.movframes?.t0 != null && ca.movframes_writes > 0,
          `${tag}: S-MOVFRAMES counts in their place (${ca.movframes_writes} writes of the copy)`);
      } else {
        // the control: event 0x500's bit 1 (slot +12) and bit 2 (slot +4) on the request, twice, 17 ms apart (the
        // order and the spacing are the test's, I): the frame path runs natively down to the movie module's copy
        const fr = (lab.sim.u32(req + 24) >>> 0) + 128;
        const frDesc = lab.sim.u32(fr + 8) >>> 0;
        for (let k = 0; k < 2; k++) for (const b of [1, 2]) { lab.calls(EV_500, { a0: req, d1: b, d0: 0 }, undefined, undefined, 2000000); idle(17); }
        const code = lab.sim.read(MOVIE_INFO + 720, 1)[0], frames = lab.sim.u32(MOVIE_INFO + 724) >>> 0, r28 = lab.sim.u32(MOVIE_REQ + 28) >>> 0;
        ok((lab.sim.u32(SLOT_HISTORY) >>> 0) === 0x3434 && hits.slot12 === 2 && hits.update === 2 && hits.slot4caller === 2 && hits.slot4 === 2 && hits.post === 2 && hits.job === 2 && hits.setup === 2,
          `${tag}: the two frames run slot +12, the movie request's update, slot +4, the take job's post, the take job and the set-up natively (history ${h8(lab.sim.u32(SLOT_HISTORY))}): ${JSON.stringify(hits)}`);
        ok(code === 60 && frames === 0 && r28 === 0 && frDesc === 0 && at352.length === 2 && at352.every((v) => v === 0),
          `${tag}: the copy gets the movie module's rate code ${code} (60) but ${frames} frames: the request's +28 ${r28}, the frame record's +8 ${h8(frDesc)}, so the movie record's +352 at the update ${at352} (not 1)`);
        ok(!x.pl.stand_ins_in_use().includes('S-MOVFRAMES'), `${tag}: no S-MOVFRAMES`);
      }
      rec(); idle(1500);
      ok(x.pl.phase === 'running', `${tag}: the stop; the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const parts = { session: movieDialSession, control: movieDialControl, hires: movieHiresSession, rec: movieRecSession, recp: recAtPSession, power: moviePowerSession, probe: movieRecProbe, time: movieRecTimeSession, left: movieTimeLeftSession, calc: movieRemainCalcSession, leftrec: movieTimeLeftRecSession, hs: movieHighSpeedSession, tc: movieTimeCodeSession, frames: movieFramePathSession, meters: movieMeterSession, sound: movieSoundSession, sq: movieSqSession };
  const run = which === 'all' ? Object.keys(parts).filter((k) => (k === 'sq') === (MODEL === 'E147') || !['sq', 'hs'].includes(k)) : [which];
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_moviedial.mjs: ${k}: not session, control, hires, rec, recp, power, probe, time, left, calc, leftrec, hs, tc, frames, sound, meters or sq`); process.exit(2); }
    const r = await parts[k]();
    console.log(`the mode dial's Movie (${MODEL}) ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
