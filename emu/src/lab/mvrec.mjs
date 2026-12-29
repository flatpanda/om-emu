// The movie recorder's commands from TAKE natively (--mvr native and --mvr avm, off by default; docs/hle-gaps/4.3.md
// 4.3.90, 4.3.112, 4.3.115).
//
// TAKE's through start sends MOV_COMMAND 1 to MVR_MAIN on CPU 2, its through stop 2 and REC 16. By default S-TAKEREQ
// (take.mjs) answers them and MVR_MAIN stays in its state 0. With this option MVR_MAIN takes them, in the states read
// (E143's numbers; MVR_MAIN's 13 to 22 are 3 to 12 on E146 and E147, and MVR_MOVIE's 13 to 16 are 1 to 4):
//
//   1 in 0        0x50463635 -> state 1, which waits for the through's first picture before it replies: for a movie by
//                 a movie frame (0x5046437f, which posts it to the image stages) and their note 49 (0x5046442c: the
//                 reply, state 16), for stills by the still development's note 1 (0x50463ae5: the reply, state 2)
//   2 in 2, 16    0x504645e5 -> state 15: MVR ends its stages one after the other (command 3 to each, notes 7, 50, 9),
//                 then command 2 to the image stages; note 52 is the reply and state 0 (0x5046503e)
//   16 in 16      0x50464488 -> command 21 to MVR_MOVIE, state 17; MVR_MOVIE (0x50468ad3) -> its state 13, and it
//                 flushes the caches of every core (K-CFLUSH2). The next frame has MVR_MAIN send it command 22
//                 (0x50465378): AVM's init and run (0x504495cf, 0x50449e69), note 2, its state 14. On that note
//                 MVR_MAIN puts the recording byte to 3 (0x50465192), and the next frame, the first with the byte in
//                 its record, is the reply and state 18 (0x50465232). The last image stage hands it to MVR_MOVIE
//                 (command 23, 0x5045d699), whose flag 0x20 (0x50469032) lets MVR_MAIN take command 26
//   26 in 18      0x504654b0 -> the reply at once, state 19
//   17 in 19      0x5046564d -> command 26 to MVR_MOVIE, state 20: MVR_MOVIE waits for one more frame (0x5046908e),
//                 then for the frames and the sound up to it, note 3; command 2 to the image stages, their note 52 is
//                 the reply (0x5046577a), state 21, and the recording byte 0
//   23 in 21      0x50465704 -> command 27 to MVR_MOVIE (0x5046940d): AVM's stop and free, note 4, the reply and state
//                 16 (0x504657e7), where the next REC finds it
//   18 in any     0x50463742 -> four places of the record it points to copied (0x5042eb4f, 0x50433440, 0x50433938,
//                 0x504339e6), the reply at once, the state as it was
//   the dial      TAKE sends neither 1 nor 2 (after a power-on at Movie 27 and 28, S-TAKEREQ's here too): it goes on
//                 with the same through, whose frames change their kind. CPU 0's 0x5042d793, which begins each frame,
//                 sees the record's kind word (+352; +364 on E146 and E147) change and posts event 25 (0x5042d812):
//                 state 13, the stages' notes 12, 51, 14 and 52, state 14, and the first frame of the new kind posted
//                 there leads to 16 (0x50465b95) or 2 (0x50465b55)
//
// H-MVRFRAME  the frames of TAKE's through at the points above, which the lab does not run (4.3.51): one begun
//             (0x5042d793, on the camera from TAKE_MOV at 0x506e4453) after each command 1, at a recording's command 23, at each change of the
//             through's kind and in state 14; posted too (0x5042d4cb, from its take job at 0x506e47a1) are a movie's
//             after command 1 and the one of state 14. Each has a record of its own, empty but for +10 = 1, the frame
//             rate +24, the kind word, 1 for a movie, and a movie's codec (facts-moviemode.mjs frameCodec). The rate is
//             60 for a still's kind (assumed), a movie's by EXP's table: the recorded rate or the playback rate, at high
//             speed 60 in standby (form). E147 leaves out a movie frame without one (X). A posted one is begun
//             again while the begin leaves it out (its byte +660; +672 on E146 and E147). The kind is the byte of
//             TAKE's through setting (0x62a3f15e: 3 at the dial's Movie, 1 at P, X); at another kind no frame is made
//             and MOV_COMMAND 1 stays S-TAKEREQ's. A recording gets the three frames its states wait for and no more:
//             one at command 21, one at note 2 and one when MVR_MOVIE stops; MVR_ENC repeats the last one (0x50449c20)
//             to a clip of a second. A posted movie frame has the front end's code at +4, by EXP's table (frame_code_of:
//             the movie mode, the codec, the picture mode, the size), and on E146 and E147 the format TAKE_MOV makes of it
//             (+718): with 0 there a recording refuses it (0x5043b0b4, X). The picture memories a begin takes (0x504378ce) are given back by 0x5045a188:
//             at once for a frame not posted; for a movie's with note 49, for the image stages that would have used it;
//             a still's is MVR's own business (0x504517d0 on CPU 2, X). With --lv-frames on none of them is made: each
//             frame of the through is TAKE_MOV's own (take.mjs S-THRSRC), begun and posted by it at 0x506e4453 and
//             0x506e46f0, and the recording has all its frames, which MVR counts (docs/hle-gaps/4.2.md 4.2.23)
// S-MVRIMG    MVR's stages on CPU 2 that the lab does not run: the three image stages (MVR_IMG_PRE, MVR_IMG_EXE and
//             MVR_IMG_AFT), the still development and the task behind it. A post of MVR_MAIN's to one of their queues
//             is taken off (0x5044ec1b) and answered after the step with its own token as the note, status 0; a still
//             through gets note 1 {status 0, kind 1}. A frame begun while the recording byte is 3 goes on to MVR_MOVIE
//             by the last stage's own function (0x5045d11f), without a picture; that and the free of its record run on
//             CPU 2, as the stage does (Cpu2.finish_series). On E146 and E147 a stage, and not MVR_MAIN, sends MVR_MOVIE
//             command 22, by a function of its own (facts-rec.mjs movieStart)
// S-MVRAVM    the AV middleware, which --mvr native does not run. Every request of MVR's to it goes by 0x5045090f: init
//             0x1001, run 0x1002, stop 0x1003, free 0x1004, a video frame 0x1005, a sound frame 0x1006 and the first
//             frame's metadata 0x1008. It is not posted; after the step its queue gets {status 0, the token, the
//             parameter}, the words the readers take: 0x50450aab compares the token and frees the parameter, the
//             frames' notes (MVR_MOVIE's 24 and 25) free it too. Nothing is encoded
// S-MVRTHUMB  after AVM's init MVR loads a picture of the NAND resources (group 3, item 597), decodes it and makes it
//             small (0x5044b771, 0x5044b7d2, 0x5044b941; read as the clip's first thumbnail, I). The three return 0 and
//             make nothing: the first one's flash read rings a doorbell that nothing serves in the lab (X), and the
//             other two work on its picture. A high speed clip (a recorded rate) has them at the stop instead, with a
//             fourth, which makes the recording's first picture small by the image library (0x504453ae): the stages
//             made no picture, and the library's pipeline block is not CPU 2's in the lab (a write there is a fault,
//             0x50481bc8, X), so it returns 0 too and the clip has no thumbnail of its own (4.8.md 4.8.62)
//
// Where --mvr native ends: nothing is encoded and the recorder makes no file, so the recording's file stays S-MOVFILE's
// (camapp.mjs, by api_movie's start and stop).
//
// --mvr avm (docs/hle-gaps/4.3.md 4.3.115): the AV middleware's own tasks serve the requests instead of S-MVRAVM. They
// run already for Play Movie (playmod.mjs H-MOVPSTART): AVM_COM2 takes the commands, AVM_V2 the video frames and AVM_A0
// the sound's, and CPU 1's encoder driver and muxer make the file, which the firmware's file system writes to the
// card. What the option adds:
//   MVR_EXEC      the task that starts and ends the recording's sound (MVR_EXEC below), which no request 0x1006 comes
//                 without; it waits for TAKE_MOV's call at a frame's exposure (expose)
//   the frames    H-MVRFRAME's at the recording's rate, not three (film)
//   S-VENC        the encoder unit's own work (src/dev/venc.mjs), which every session has for the time-lapse movie
// The recorder's file is then the recording's: no S-MOVFILE. The movie module's end of a file puts its name into the
// recorder's table (0x5042e60f -> 0x5044b036: +8 on, 64 bytes each, their count at +12808), whose reader 0x5045b550
// logs 0x39002607 when there is none.
import { A } from '../fw/model.mjs';
import { frameCodec, frameCodes } from '../fw/facts-moviemode.mjs';
import { frameFormat, movieStart } from '../fw/facts-rec.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { ISR_CALLER, ISR_SP, runtime } from './hle.mjs';
import { in_interrupt } from './kernel.mjs';
import { FirmwareError } from './errors.mjs';
import { Venc } from '../dev/venc.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const MVR = {
  // the id words: MOV_COMMAND (0x2001), MVR_MAIN's own queue (0x2002), and its stages': the first image stage (0x2015;
  // 0x2016 on E146 and E147), the still development (0x2009) and the task behind it (0x200f)
  commands: A(0x60043674), notes: A(0x60043676), images: A(0x6004369C), still: A(0x60043684), behind: A(0x60043690),
  post: A(0x5044EC1B),           // MVR's post: a0 -> {.., +4 the message, +8 its size, +12 the queue, +16 the timeout}
  through: A(0x50463635),        // command 1's handler: d0 MVR_MAIN's context, whose +0 is the state
  standby: A(0x50464471),        // `mov 16,d0`, the state note 49 stores
  turned: A(0x50465B1A),         // `mov 14,d0`, the state the last note of a change of kind stores
  prepare: A(0x50468AD3),        // MVR_MOVIE's handler of command 21: d0 its context
  // the movie module's frame, begun, posted, and its picture memories given back (their ids are the words the begin
  // puts at the record's +10 to +18, 0x504378ce): a0 the frame's record
  begin: A(0x5042D793), frame: A(0x5042D4CB), release: A(0x5045A188),
  movie: A(0x5042D7BF),          // `mov 352,a2` in the begin, the record's movie word (364 on E146 and E147)
  skipped: A(0x5042D90D),        // `mov 660,a1` there, the record's byte that is not 0 for a frame the movie leaves out
  kind: A(0x62A3F15E),           // TAKE_FUNC's context +22, the through's kind
  // the recording byte's setter: in state 17 MVR_MAIN calls it with 3 at the end of its handler of MVR_MOVIE's note 2
  // (0x504651ae)
  recording: A(0x5044BE0F),
  stop: A(0x50469051),           // MVR_MOVIE's handler of command 26 in state 14, which waits for one more frame
  // the begin puts each frame's parameters in a ring of eight (0x5043a9b6), the post takes the oldest: a0 where to. Its
  // first instruction, `movbu (GOT),d0`, names the ring's next slot to read; the next one to write is the byte before
  taken: A(0x504377B4),
  setup: A(0x5042D8DD),          // `mov SETUP,a1`, the frame's parameters as the begin fills them (0x5045ac88)
  // `mov 708,d0`, the place of those parameters in the record, behind the part 0x50460aa6 copies first (740 on E146 and
  // E147); the last image stage's post of a recorded frame to MVR_MOVIE (command 23); the free of the record
  part: A(0x50460AB5), encode: A(0x5045D11F), free: A(0x5000300E),
  exposed: A(0x5042E1B3),        // TAKE_MOV's call at a frame's exposure (0x506e4868): d0 the frame's number
  // after AVM's init: the picture 597 of the resources loaded, decoded (640 x 480) and made small (160 x 120)
  load: A(0x5044B771), decode: A(0x5044B7D2), scale: A(0x5044B941),
  shrink: A(0x504453AE),         // at the stop of a high speed clip its first picture made 640 x 360 (0x504694cb)
  // the view assist on its way to DISPLAY's request (view_assist): the picture kind of a setting, the kind the assist
  // converts, the outputs it is for, a request's lut_onoff and its prm_pic_mode
  picture: A(0x50449476), assist: A(0x504343FF), outputs: A(0x50434414), lut: A(0x50454147), picmode: A(0x50454161),
  avm: A(0x5045090F),            // MVR's request to the AV middleware: a0 -> {reply queue, token, command, parameter}
};
// the setting 7793 as TAKE_FUNC keeps it: 3 at the dial's Movie, 10 from the start of a recording at the size code 9
// (X). TAKE_MOV's own test has every kind but 1 a movie's where the frame's settings say so (0x506dc039, D); others are not
// seen here
const KIND_MOVIE = 3, KIND_MOVIE9 = 10, KIND_STILL = 1, STATE_THROUGH = 2, NOTE_FRAME = 49;
// a recording's commands of TAKE's: what follows each. TAKE sends 17 before MVR_MAIN has taken 26 off its queue (X), so
// its state does not tell
const RECORD_NEXT = { 16: 26, 26: 17, 17: 23 };
// the command that has MVR_MAIN copy the picture's words out of TAKE's record: at a change of the display's place (the
// eye sensor, the LV key), also in a recording (X)
const WORDS = 18;
// The front end's code of a movie frame (the record's +4), which TAKE_MOV copies from the front end's frame
// (0x506db8d7): EXP chooses it (0x50569e76, facts-moviemode.mjs frameCodes, D; docs/hle-gaps/4.8.md 4.8.62). MVR's
// 0x5043292c refuses a frame whose code is not one of its size's: 2 or 3 at 3 and 6, 8 or 10 at 8, 9 or 11 at 9, and the
// high speed's 4 and 6 at 6 alone (D)
const RECORD_CODE = 4, PART_SIZE = 17;
// the settings EXP takes for it, as {kind, element 0}: the codec (2103), the picture mode's switch and value (1325, 1606), RAW
// over HDMI while it is out (15275)
const CODEC = 0x6C31, PICTURE_ON = 0x9361, PICTURE = 0x1D41, RAW_OUT = 0x3341, ASSIST = 0x1D51;
const HIGH_SPEED = 8, SIZE_1080P = 6, H265 = 1;
// S: {mode the movie mode, codec, picture the picture mode's value or null with it off, raw, size, recording, rate the
// packet's rate}; C: the body's tables. The frame's {code, rate}, or null where the firmware's tables have none
export function frame_code_of(C, { mode, codec = 0, picture = null, raw = false, size, recording = false, rate }) {
  let row;
  if (mode === HIGH_SPEED) {
    if (size === SIZE_1080P) row = (codec === H265 ? C.high_hq : C.high)[recording ? 1 : 0];
  } else row = (raw ? C.raw : codec === H265 || C.logs.includes(picture) ? C.hq : C.plain)[C.rows[size]];
  return row ? { code: row[0], rate: row[1] || rate } : null;
}
// for the live view's white balance (livewb.mjs A-WBFRAME-1), which works without the recorder: the lower of the codes
// 0x5043292c takes for each size, and whether the through is a movie's
export const THROUGH = { codes: { 3: 2, 6: 2, 8: 8, 9: 9 } };
export const throughMovie = (sim) => { const k = sim.read(MVR.kind, 1)[0]; return k === KIND_MOVIE || k === KIND_MOVIE9; };
// (recordable)
const SIZE_NO_END = 3;
// in the parameters: the recording byte at the begin, and the byte of a frame that is not recorded (0x5045d699)
const PART_RECORDING = 11, PART_SKIP = 21, RECORDING = 3, FEED_MAX = 4;
const RECORD = 1024, PART = 128, RECORD_COUNT = 10, RECORD_RATE = 24, RATE = 60, LIMIT = 5000000, FRAMES_MAX = 16;

// --mvr avm: the task that starts the recording's sound, as H-CPU2TASKS starts the others (its start site is in
// USTART2's stage, before MVR_MAIN's: cpu2.mjs CPU2_STARTS)
export const MVR_EXEC = [A(0x60043612), A(0x501E9341), A(0x5045AA03), 'MVR_EXEC', null];
const INIT = 0x1001;             // MVR's first request to AVM in a recording

export class MvRec {
  constructor(cpu2) {
    this.c2 = cpu2; this.s = cpu2.s; this.lab = cpu2.lab;
    const q = Object.fromEntries(['commands', 'notes', 'images', 'still', 'behind'].map((k) => [k, this.u16(MVR[k])]));
    for (const [k, v] of Object.entries(q)) {
      if (v >> 12 === 2) continue;
      throw new FirmwareError(`--mvr native: MVR's ${k} queue 0x${v.toString(16)} is not one of CPU 2's`);
    }
    this.queues = q;
    this.stages = new Map([[q.images, 'the image stages'], [q.still, 'the still development'],
      [q.behind, 'the task behind it']]);
    this.standby = this.imm8(MVR.standby); this.turned = this.imm8(MVR.turned);
    this.movie_at = this.imm16(MVR.movie, 0x26); this.skipped_at = this.imm16(MVR.skipped, 0x25);
    this.part_at = this.imm16(MVR.part, 0x2C);
    this.slots = this.imm32(MVR.taken, 0xA8) - 1; this.setup = this.imm32(MVR.setup, 0xDD);
    this.format = ruleOf(this.lab.image, 'frameFormat', () => frameFormat(this.lab.image));   // (null on E143)
    this.start = ruleOf(this.lab.image, 'movieStart', () => movieStart(this.lab.image));      // (null on E143)
    this.codes = ruleOf(this.lab.image, 'frameCodes', () => frameCodes(this.lab.image));
    this.codec_at = ruleOf(this.lab.image, 'frameCodec', () => frameCodec(this.lab.image));
    if (!this.codes || this.codec_at === null) throw new FirmwareError('--mvr native: EXP\'s choice of a movie frame\'s code is not found');
    this.films = this.s.opts.mvr === 'avm';    // AVM's own tasks encode and write the file
    this.asked = new Map();                    // --mvr avm: MVR's requests to AVM, command -> how many
    this.inits = [];                           // and the lab times of its inits, the newest one
    this.sent = 0;                             // the frames of the running recording so far
    this.main = null; this.movie = null;       // the two contexts, from their handlers' d0
    this.kind = null;                          // the kind of the last frame begun
    this.tc = null;                            // the raw time code of the recording's first frame, {first}
    this.declined = false;                     // the last command 16 was S-TAKEREQ's: MVR does not record that one
    this.log = [];                             // [lab ns, what], the last ones (PlaySession.trim)
    this.frames = 0; this.notes = 0; this.requests = 0; this.encoded = 0; this.thumbs = 0;
    this.shrunk = 0;                           // the high speed clips' thumbnails not made (S-MVRTHUMB)
    this.over = false;                         // the last recording's standby frame asked for (takes)
    this.movie_asked = 0;                      // the movie frames S-THRSRC asked movie_frame for
    cpu2.add_stops([
      [runtime(MVR.post), 'S-MVRIMG', (api) => this.post(api)],
      [runtime(MVR.through), 'MVR_MAIN command 1', (api) => {
        this.main = api.R[0] >>> 0; this.through();
        return 'step';
      }],
      [runtime(MVR.turned), 'MVR_MAIN state 14', () => { this.picture(true); return 'step'; }],
      [runtime(MVR.prepare), 'MVR_MOVIE command 21', (api) => {
        this.movie = api.R[0] >>> 0; this.tc = null; this.note('MVR_MOVIE takes command 21');
        this.take.thr_on_time(); this.picture(true);
        return 'step';
      }],
      [runtime(MVR.recording), 'MVR_MAIN note 2', (api) => {
        if (api.R[0] !== RECORDING || this.main_state() !== this.standby + 1) return 'step';
        this.note('MVR_MAIN has MVR_MOVIE\'s note 2'); this.picture(true);
        return 'step';
      }],
      [runtime(MVR.stop), 'MVR_MOVIE command 26', () => {
        this.note('MVR_MOVIE takes command 26'); this.picture(true);
        return 'step';
      }],
      ...[MVR.load, MVR.decode, MVR.scale].map((at) => [runtime(at), 'S-MVRTHUMB', (api) => {
        this.thumbs += 1; api.R[0] = 0;
        return this.c2.finish(api);
      }]),
      [runtime(MVR.shrink), 'S-MVRTHUMB (high speed)', (api) => {
        if (this.s.opts.mutant === 'no-clipthumb') return 'step';                    // (a test's control)
        this.shrunk += 1; this.note('a high speed clip\'s thumbnail, not made'); api.R[0] = 0;
        return this.c2.finish(api);
      }],
      [runtime(MVR.avm), 'S-MVRAVM', (api) => {
        const w = [0, 4, 8, 12].map((k) => api.u32((api.R[4] >>> 0) + k) >>> 0);
        if (this.films) { this.request(w); return 'step'; }
        this.avm(w); api.R[0] = 0;
        return this.c2.finish(api);
      }]]);
    this.lab.hook(MVR.avm, (h, r) => {
      const w = [0, 4, 8, 12].map((k) => this.lab.sim.u32((r.a0 >>> 0) + k) >>> 0);
      if (this.films) { this.request(w); this.lab.passthrough(r); return; }
      this.avm(w); h.finish(r, { d0: 0 });
    }, 'S-MVRAVM (CPU 0)');
    if (this.films) {
      const { vdec, imgpipe } = this.lab.sim.m.devices;
      this.encoder = vdec.encoder ??= new Venc(vdec, imgpipe);      // (the movie editor's too: playmod.mjs MoviePlayer)
    }
  }
  u16(a) { const b = this.lab.sim.read(a, 2); return b[0] | b[1] << 8; }
  imm8(at) {
    const b = this.lab.sim.read(runtime(at), 2);
    if (b[0] !== 0x80) throw new FirmwareError(`--mvr native: ${h8(at)} is not mov imm8,d0`);
    return b[1];
  }
  // imm16 of `mov imm16,An` (its first byte 0x24 + n) or `mov imm16,Dn` (0x2c + n)
  imm16(at, op) {
    const b = this.lab.sim.read(runtime(at), 3);
    if (b[0] !== op) throw new FirmwareError(`--mvr native: ${h8(at)} is not mov imm16,${op & 8 ? 'd' : 'a'}${op & 3}`);
    return b[1] | b[2] << 8;
  }
  // imm32 of a six-byte instruction 0xfc, op
  imm32(at, op) {
    const b = this.lab.sim.read(runtime(at), 6);
    if (b[0] !== 0xFC || b[1] !== op) {
      throw new FirmwareError(`--mvr native: ${h8(at)} is not 0xfc 0x${op.toString(16)}`);
    }
    return (b[2] | b[3] << 8 | b[4] << 16 | b[5] << 24) >>> 0;
  }
  note(what) { this.log.push([this.lab.lab_time(), what]); }
  main_state() { return this.main === null ? 0 : this.u16(this.main); }
  movie_state() { return this.movie === null ? 0 : this.u16(this.movie); }
  // the kind TAKE's through has now, a movie's as KIND_MOVIE, or null for one not read
  through_kind() {
    const k = this.lab.sim.read(MVR.kind, 1)[0];
    return k === KIND_MOVIE9 ? KIND_MOVIE : k === KIND_MOVIE || k === KIND_STILL ? k : null;
  }
  through_movie() { return this.through_kind() === KIND_MOVIE; }
  // the last command of TAKE's that went to MVR_MAIN, but for the picture's words, which change no state
  last_command() {
    const q = [...(this.take.last_sent.get(this.queues.commands)?.values() ?? [])].findLast((r) => r.command !== WORDS);
    return q && q.answer.startsWith('native') ? q.command : null;
  }
  // whether MVR_MAIN takes this command of TAKE's itself. A synchronous request asks twice (take.mjs cpu2_sync). It
  // takes 16 in the movie's standby alone: a REC at P (E147's switch at stills) comes while it is in the stills' state,
  // and that recording is not MVR's (16 comes before S-MOVFRAMES' start of the recording, X, the three bodies)
  takes(q, command) {
    if (q !== this.queues.commands) return false;
    const own = this.takes_command(command);
    if (command === 16) { this.declined = !own; this.over = false; }
    // the through's next frame after a recording, the first without its recording byte: a begin numbers a recording's
    // frames anew only where the frame before had none, and MVR_MAIN's state 18 (8) comes with the first one so
    // numbered. It matters at E147's S&Q up to 60 a second, where MVR_MOVIE starts AVM at command 21 itself (D), so that
    // the first frame begun has the byte: without this one each S&Q recording after another stayed in the state 7 (X;
    // docs/hle-gaps/4.8.md 4.8.62)
    if (own && command === 23 && !this.over) { this.over = true; if (this.s.opts.mutant !== 'no-standbyframe') this.picture(false); }
    return own;
  }
  takes_command(command) {
    if (command === WORDS) return true;
    const st = this.main_state(), last = this.last_command(), next = RECORD_NEXT[last];
    if (next !== undefined) {
      if (command === next || command === last) return true;
      throw new FirmwareError(`--mvr native: TAKE sends MOV_COMMAND ${command} after ${last}, in MVR_MAIN's state `
        + `${st}`);
    }
    return (command === 1 && st === 0 && this.through_kind() !== null) || (command === 16 && st === this.standby)
      || (command === 2 && (st === STATE_THROUGH || st === this.standby)) || (command === 23 && last === 23);
  }
  get take() { return this.s.camapp.take; }
  later(what, run) { this.take.pending.push({ what, run }); }
  // command 1 at MVR_MAIN: what its state 1 waits for, after the step
  through() {
    this.note('MVR_MAIN takes command 1');
    const movie = this.through_kind() === KIND_MOVIE;
    if (!movie) this.later('S-MVRIMG: the still development\'s note 1', () => this.answer(1, 1));
    this.picture(movie);
  }
  // TAKE_FUNC answered a request (take.mjs send): a mode update may have changed the through's kind
  mode_update() {
    const k = this.through_kind(), st = this.main_state();
    if (k === null || k === this.kind || (st !== STATE_THROUGH && st !== this.standby)) return;
    this.note(`the through's kind ${this.kind} -> ${k}`);
    this.picture(false);
  }
  release(record) { this.lab.call(MVR.release, { a0: record }, null, [0xA0, 12], LIMIT); }
  // H-MVRFRAME: one frame of the through, begun; `posted`, or its picture memories given back
  picture(posted) {
    if (this.take.thr_frames) { this.kind = this.through_kind() ?? this.kind; return; }
    const kind = this.kind = this.through_kind() ?? this.kind, movie = kind === KIND_MOVIE ? 1 : 0;
    const run = (fn, regs, frame) => this.lab.call(fn, regs, null, frame, LIMIT);
    this.later(`H-MVRFRAME: a frame of the kind ${kind}`, () => {
      const form = movie ? this.form() : null;                                     // (calls of its own: not in a stop)
      for (let n = 1; ; n++) {
        const rec = new Uint8Array(RECORD);
        rec[RECORD_COUNT] = 1; rec[RECORD_RATE] = form?.rate ?? RATE; rec[this.movie_at] = movie;
        if (form) rec[this.codec_at] = form.codec;
        const a0 = this.lab.alloc(rec, 4);
        // in an interrupt's context, as TAKE_MOV's callback runs: the begin sets MVR's flag, CPU 2's, by the call that
        // sends it to another CPU only from an interrupt, and logs an error for each frame from a task (X; docs 4.2.18)
        in_interrupt(this.lab.lt, () => this.lab.call(MVR.begin, { a0, d0: 0 }, null, [0xF0, 60], LIMIT, null,
          [ISR_CALLER, ISR_SP]));
        const skipped = this.lab.sim.read(a0 + this.skipped_at, 1)[0];
        this.frames += 1; this.note(`a frame of the kind ${kind} begun${skipped ? ', left out' : ''}`);
        if (posted && !skipped) {
          if (movie) this.frame_code(a0, form);
          run(MVR.frame, { a0 }, [0, 4]); this.note('posted');
          if (this.films) this.expose(this.lab.sim.u32(a0));
          return;
        }
        this.release(a0);
        const [put, got] = this.lab.sim.read(this.slots, 2);
        if (put !== got) run(MVR.taken, { a0: this.lab.alloc(new Uint8Array(PART), 4) }, null);
        if (!posted) return;
        if (n === FRAMES_MAX) throw new FirmwareError(`H-MVRFRAME: ${n} frames of the kind ${kind} were left out`);
      }
    });
  }
  // --mvr avm: the movie module told of a frame's exposure, by its number, as TAKE_MOV tells it: at a recording's first
  // one it has MVR_EXEC start the sound (0x5045c1ce, 0x5045c1ee on CPU 2, 0x5045aaac)
  expose(id) { this.lab.call(MVR.exposed, { d0: id }, null, null, LIMIT); }
  // what S-THRSRC's record says of a movie frame (A-THRSRC-3), or null at a still's kind: its code, its rate, its
  // length in lab time and its settings, which TAKE_MOV copies into MVR's record (+89 the movie flag; +75, +76 and
  // +91 as it takes them for a frame without settings)
  movie_frame() {
    if (this.through_kind() !== KIND_MOVIE) return null;
    const f = this.form(), S = new Uint8Array(176);
    this.movie_asked += 1;
    this.recordable(f);
    S[89] = 1; S[91] = 254; S[75] = S[76] = 6; S[92] = f.codec;
    return { code: f.code, rate: f.rate, frame_ns: 1e9 / f.fps, size: f.size, settings: this.lab.alloc(S, 4) };
  }
  // a movie frame of the settings as they are: its code and rate by EXP's table, what the code follows from, and the
  // frames a second. In standby the high speed's frames come at 60 (the table's own rate)
  form() {
    const { mode, code, rec, fps } = this.s.camapp.movie_speed(), ca = this.s.camapp, size = ca.movie_size(mode);
    const codec = ca.movie_setting(CODEC), picture = ca.movie_setting(PICTURE_ON) === 1 ? ca.movie_setting(PICTURE) : null;
    const S = { mode, codec, picture, raw: ca.movie_setting(RAW_OUT) === 1, size, recording: this.main_state() > this.standby,
      rate: rec || (code === 23 ? 24 : code) };
    if (S.raw) throw new FirmwareError('--mvr native: a movie frame with RAW over HDMI: not modelled');
    const got = frame_code_of(this.codes, S);
    if (!got) {
      throw new FirmwareError(`--mvr native: a movie frame of the size code ${size} in the movie mode ${mode}: no frame code for it`);
    }
    return { ...S, ...got, fps: got.rate === S.rate ? fps : got.rate * 1000 / 1001 };
  }
  // recordings refused at their first frame. At the size code 3 AVM is asked for no frame, and after TAKE's command 17
  // MVR_MAIN stays in its state 20 (10 on E146 and E147; X, the three bodies; docs/hle-gaps/4.2.md 4.2.23). In H.265 the
  // encoder's operations are of another group (venc.mjs)
  recordable({ mode, size, codec }) {
    if (this.main_state() <= this.standby) return;
    if (size === SIZE_NO_END) {
      throw new FirmwareError(`S-MVRIMG: a recording at the size code ${size} does not end in MVR_MAIN (mode ${mode}): not `
        + 'modelled; it is without --mvr native');
    }
    if (this.films && codec === H265) {
      throw new FirmwareError('S-VENC: a recording in H.265 (the encoder\'s operation group 10): not modelled; H.264 is, and '
        + '--mvr native without an encoder');
    }
  }
  // What MVR would give DISPLAY's through request for the picture mode and the view assist (0x1d51) as they are set, by its
  // own functions (called here: the stages that build the request are S-MVRIMG's, and H-REQ's has both words 0): kind the
  // picture kind, and for the outputs of `mask` (bit 0 the panel, 1 the EVF, 2 HDMI), `word` being the outputs shown,
  // lut_onoff (+21) and prm_pic_mode (+22). hdmi_raw: the byte +30 of the frame's settings, which leaves HDMI out
  // (0x5045e6d7..0x5045e709, D; docs/hle-gaps/4.8.md 4.8.62). Not to be called in a stop
  view_assist(mask, word = mask, hdmi_raw = 0) {
    const ca = this.s.camapp, sim = this.lab.sim, call = (fn, regs) => this.lab.call(fn, regs, null, null, LIMIT).d0 & 0xFF;
    const kind = call(MVR.picture, { d0: ca.movie_setting(PICTURE_ON), d1: ca.movie_setting(PICTURE) });
    const frame = this.lab.alloc(new Uint8Array(128), 4), request = this.lab.alloc(new Uint8Array(224), 4);
    call(MVR.assist, { d0: ca.movie_setting(ASSIST), d1: kind, a0: frame + 116 });
    const converts = sim.read(frame + 116, 1)[0];
    call(MVR.outputs, { d0: word, d1: hdmi_raw, a0: frame + 120, a1: converts });
    // the display record's +120 and +124 are the two words
    const outputs = sim.u32(frame + 120);
    sim.write(frame + 120, new Uint8Array([converts, 0, 0, 0, outputs, 0, 0, 0]));
    sim.write(request, new Uint8Array([mask]));
    call(MVR.lut, { a0: frame, a1: request });
    return { kind, lut_onoff: sim.read(request + 21, 1)[0], prm_pic_mode: call(MVR.picmode, { d0: kind }) };
  }
  // the front end's code of a movie frame at a0, and on E146 and E147 the format TAKE_MOV works out of it by the movie
  // module's own function (+8 the rate, +12 the codec; the other words it takes are 0 in this record)
  frame_code(a0, form) {
    const size = this.lab.sim.read(this.setup + PART_SIZE, 1)[0];
    if (size !== form.size) throw new FirmwareError(`H-MVRFRAME: the begin gives a frame the size code ${size}, its setting is ${form.size}`);
    this.recordable(form);
    this.lab.sim.write(a0 + RECORD_CODE, new Uint8Array([form.code, 0, 0, 0]));
    if (!this.format) return;
    const ask = new Uint8Array(16);
    ask[0] = form.code; ask[8] = form.rate; ask[12] = form.codec;
    const got = this.lab.call(this.format.format, { a0: this.lab.alloc(ask, 4) }, null, null, LIMIT).d0 & 0xFF;
    this.lab.sim.write(a0 + this.format.at, new Uint8Array([got]));
  }
  // MVR's post helper: to one of its stages, taken off and answered after the step
  post(api) {
    const a = api.R[4] >>> 0, to = this.stages.get(api.u32(a + 12) & 0xFFFF);
    if (!to) return 'step';
    const m = api.u32(a + 4) >>> 0, [reply, token, command, record] = [0, 4, 8, 12].map((k) => api.u32(m + k) >>> 0);
    if (reply !== this.queues.notes) {
      throw new FirmwareError(`S-MVRIMG: command ${command} to ${to} asks its answer on queue ${h8(reply)}, `
        + 'not on MVR_MAIN\'s');
    }
    this.note(`command ${command} to ${to}, token ${token}`);
    this.later(`S-MVRIMG: note ${token} (${to}, command ${command})`, () => this.answer(token, 0));
    if (token === NOTE_FRAME) return this.c2.finish_series(api, this.image(record));
    api.R[0] = 0;
    return this.c2.finish(api);
  }
  // the last image stage's end of a frame (0x5045d699), the calls of it: on E146 and E147 the first one after REC has
  // the stage start the encoder (facts-rec.mjs movieStart); a recorded one goes to MVR_MOVIE; the picture memories and
  // the record are given back. On CPU 2, as there: the record is MVR_MAIN's copy (0x50460b82) and the message to
  // MVR_MOVIE, which that task frees (0x50469046), another block of the malloc of the core that runs it (0x5000319c and
  // 0x50003466 pick its bank by the core's number). Freed on CPU 0 a record stays taken, and after some 25 frames CPU 2's
  // 32 blocks are gone (X)
  image(record) {
    const part = record + this.part_at, byte = (k) => this.lab.sim.read(part + k, 1)[0], calls = [];
    const add = (fn, frame = this.lab.frame(fn)) => calls.push([runtime(fn), frame, record]);
    if (this.start && this.lab.sim.read(record + this.start.flag, 1)[0] === 1) {
      add(this.start.send); this.note('the encoder\'s start to MVR_MOVIE');
    }
    if (byte(PART_RECORDING) === RECORDING && byte(PART_SKIP) === 0) {
      this.tc ??= this.s.camapp.movtc_first();                                       // (0x50449c38 reads it, then counts)
      add(MVR.encode); this.encoded += 1; this.note('a recorded frame to MVR_MOVIE');
    }
    add(MVR.release, [0xA0, 12]); add(MVR.free, [0, 4]);
    return calls;
  }
  // --mvr avm: a request that goes to AVM's own queues
  request([, token, command]) {
    if (!this.s.camapp.play_native?.movie) throw new FirmwareError('--mvr avm: AVM\'s tasks do not run (H-MOVPSTART)');
    this.asked.set(command, (this.asked.get(command) ?? 0) + 1);
    if (command === INIT) {
      this.inits = [this.lab.lab_time()];
      // (none of a recording's pictures is made: what the image pipeline left at their addresses is not theirs)
      this.encoder.pipe?.pictures_made.clear();
    }
    this.note(`AVM command 0x${command.toString(16)}, token ${token}, to AVM`);
  }
  // whether AVM has made the file of a recording that started at the lab time t0 (camapp.mjs movfile_run)
  filmed(t0) { return this.films && this.inits.some((t) => t >= t0); }
  // --mvr avm: the recording's frames at its own rate, from the time both contexts record until api_movie's stop: those
  // that are due since the last tick (camapp.mjs tick), all of them: a slice of an idle session can take the time of
  // eight. They come FEED_MAX at a time with the answers run in between, as a begun frame's picture memories come back
  // with its note 49 (image), and a frame begun with none left is left out (X, from six on). Those due since the last
  // tick before the stop are not made; MVR_ENC fills the last group of pictures
  film(m) {
    if (!this.films || !m || m.stopped !== null) { this.sent = 0; return; }
    if (this.main_state() !== this.standby + 2) return;
    const due = Math.floor((this.lab.lab_time() - m.t0) / 1e9 * m.fps);
    if (!this.sent) this.sent = due - 1;
    while (this.sent < due && m.stopped === null) {
      for (const to = Math.min(due, this.sent + FEED_MAX); this.sent < to; this.sent++) this.picture(true);
      if (this.sent < due) this.s.camapp.pump();
    }
  }
  // S-MVRAVM: a request to the AV middleware, not posted; its answer after the step
  avm([reply, token, command, parameter]) {
    this.requests += 1; this.note(`AVM command 0x${command.toString(16)}, token ${token}`);
    this.later(`S-MVRAVM: the answer to 0x${command.toString(16)}`, () => {
      this.take.reply(reply & 0xFFFF, [0, token, parameter]); this.note(`AVM's answer to token ${token}`);
    });
  }
  answer(token, kind) {
    this.take.reply(this.queues.notes, [0, token, 0], kind);
    this.notes += 1; this.note(`note ${token}`);
  }
  status() {
    return { main: this.main_state(), movie: this.movie_state(), kind: this.kind, frames: this.frames,
      notes: this.notes, encoded: this.encoded, requests: this.requests, thumbs: this.thumbs, shrunk: this.shrunk,
      ...(this.films && { asked: Object.fromEntries(this.asked), encoder: this.encoder.status() }) };
  }
}
