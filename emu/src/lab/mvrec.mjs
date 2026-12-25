// The movie recorder's commands from TAKE natively (--mvr native, off by default; docs/hle-gaps/4.3.md 4.3.90).
//
// TAKE's through start sends MOV_COMMAND 1 to MVR_MAIN on CPU 2, its through stop 2 and REC 16. By default S-TAKEREQ
// (take.mjs) answers them and MVR_MAIN stays in its state 0. With this option MVR_MAIN takes them, in the states read
// (E143's numbers; MVR_MAIN's 13 to 17 are 3 to 7 on E146 and E147, and MVR_MOVIE's 13 is 1):
//
//   1 in 0        0x50463635 -> state 1, which waits for the through's first picture before it replies: for a movie by
//                 a movie frame (0x5046437f, which posts it to the image stages) and their note 49 (0x5046442c: the
//                 reply, state 16), for stills by the still development's note 1 (0x50463ae5: the reply, state 2)
//   2 in 2, 16    0x504645e5 -> state 15: MVR ends its stages one after the other (command 3 to each, notes 7, 50, 9),
//                 then command 2 to the image stages; note 52 is the reply and state 0 (0x5046503e)
//   16 in 16      0x50464488 -> command 21 to MVR_MOVIE, state 17; MVR_MOVIE (0x50468ad3) -> its state 13, and it
//                 flushes the caches of every core (K-CFLUSH2)
//   the dial      TAKE sends neither 1 nor 2 (after a power-on at Movie 27 and 28, S-TAKEREQ's here too): it goes on
//                 with the same through, whose frames change their kind. CPU 0's 0x5042d793, which begins each frame,
//                 sees the record's kind word (+352; +364 on E146 and E147) change and posts event 25 (0x5042d812):
//                 state 13, the stages' notes 12, 51, 14 and 52, state 14, and the first frame of the new kind posted
//                 there leads to 16 (0x50465b95) or 2 (0x50465b55)
//
// H-MVRFRAME  the frames of TAKE's through at the points above, which the lab does not run (4.3.51): one begun
//             (0x5042d793, on the camera from TAKE_MOV at 0x506e4453) after each command 1, at each change of the
//             through's kind and in state 14; posted too (0x5042d4cb, from its take job at 0x506e47a1) are a movie's
//             after command 1 and the one of state 14. Each has a record of its own, empty but for +10 = 1, the frame
//             rate +24 = 60 and the kind word, 1 for a movie. The rate is assumed: TAKE_MOV copies it from the
//             through's setting (0x506e2aa6), and E147 leaves out a movie frame without one (X). A posted one is begun
//             again while the begin leaves it out (its byte +660; +672 on E146 and E147). The kind is the byte of
//             TAKE's through setting (0x62a3f15e: 3 at the dial's Movie, 1 at P, X); at another kind no frame is made
//             and MOV_COMMAND 1 stays S-TAKEREQ's. The picture memories a begin takes (0x504378ce) are given back by
//             0x5045a188: at once for a frame not posted; for a movie's with note 49, for the image stages that would
//             have used it; a still's is MVR's own business (0x504517d0 on CPU 2, X)
// S-MVRIMG    MVR's stages on CPU 2 that the lab does not run: the three image stages (MVR_IMG_PRE, MVR_IMG_EXE and
//             MVR_IMG_AFT), the still development and the task behind it. A post of MVR_MAIN's to one of their queues
//             is taken off (0x5044ec1b) and answered after the step with its own token as the note, status 0; a still
//             through gets note 1 {status 0, kind 1}
//
// Where it ends: MVR_MAIN answers command 16 only after MVR_MOVIE's note 2, which waits for AVM's init and run
// (0x504495cf, 0x50449e69), and one more frame. The lab does not run AVM's encoder: once MVR_MOVIE has taken command
// 21, S-TAKEREQ gives command 16's reply, and every later command of TAKE's to this queue is S-TAKEREQ's again.
import { A } from '../fw/model.mjs';
import { runtime } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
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
};
const KIND_MOVIE = 3, KIND_STILL = 1, STATE_THROUGH = 2, NOTE_FRAME = 49;
const RECORD = 1024, RECORD_COUNT = 10, RECORD_RATE = 24, RATE = 60, LIMIT = 5000000, FRAMES_MAX = 16;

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
    this.main = null; this.movie = null;       // the two contexts, from their handlers' d0
    this.kind = null;                          // the kind of the last frame begun
    this.recording = false;                    // command 16 taken: the queue is S-TAKEREQ's again
    this.log = [];                             // [lab ns, what], the last ones (PlaySession.trim)
    this.frames = 0; this.notes = 0;
    cpu2.add_stops([
      [runtime(MVR.post), 'S-MVRIMG', (api) => this.post(api)],
      [runtime(MVR.through), 'MVR_MAIN command 1', (api) => {
        this.main = api.R[0] >>> 0; this.through();
        return 'step';
      }],
      [runtime(MVR.turned), 'MVR_MAIN state 14', () => { this.picture(true); return 'step'; }],
      [runtime(MVR.prepare), 'MVR_MOVIE command 21', (api) => {
        this.movie = api.R[0] >>> 0; this.note('MVR_MOVIE takes command 21');
        return 'step';
      }]]);
  }
  u16(a) { const b = this.lab.sim.read(a, 2); return b[0] | b[1] << 8; }
  imm8(at) {
    const b = this.lab.sim.read(runtime(at), 2);
    if (b[0] !== 0x80) throw new FirmwareError(`--mvr native: ${h8(at)} is not mov imm8,d0`);
    return b[1];
  }
  // imm16 of `mov imm16,An` (its first byte 0x24 + n)
  imm16(at, op) {
    const b = this.lab.sim.read(runtime(at), 3);
    if (b[0] !== op) throw new FirmwareError(`--mvr native: ${h8(at)} is not mov imm16,a${op & 3}`);
    return b[1] | b[2] << 8;
  }
  note(what) { this.log.push([this.lab.lab_time(), what]); }
  main_state() { return this.main === null ? 0 : this.u16(this.main); }
  movie_state() { return this.movie === null ? 0 : this.u16(this.movie); }
  // the kind TAKE's through has now, or null for one not read
  through_kind() {
    const k = this.lab.sim.read(MVR.kind, 1)[0];
    return k === KIND_MOVIE || k === KIND_STILL ? k : null;
  }
  // whether MVR_MAIN takes this command of TAKE's itself
  takes(q, command) {
    if (q !== this.queues.commands || this.recording) return false;
    const st = this.main_state();
    return (command === 1 && st === 0 && this.through_kind() !== null) || (command === 16 && st === this.standby)
      || (command === 2 && (st === STATE_THROUGH || st === this.standby));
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
    if (this.recording || k === null || k === this.kind || (st !== STATE_THROUGH && st !== this.standby)) return;
    this.note(`the through's kind ${this.kind} -> ${k}`);
    this.picture(false);
  }
  release(record) { this.lab.call(MVR.release, { a0: record }, null, [0xA0, 12], LIMIT); }
  // H-MVRFRAME: one frame of the through, begun; `posted`, or its picture memories given back
  picture(posted) {
    const kind = this.kind = this.through_kind() ?? this.kind, movie = kind === KIND_MOVIE ? 1 : 0;
    const run = (fn, regs, frame) => this.lab.call(fn, regs, null, frame, LIMIT);
    this.later(`H-MVRFRAME: a frame of the kind ${kind}`, () => {
      for (let n = 1; ; n++) {
        const rec = new Uint8Array(RECORD);
        rec[RECORD_COUNT] = 1; rec[RECORD_RATE] = RATE; rec[this.movie_at] = movie;
        const a0 = this.lab.alloc(rec, 4);
        run(MVR.begin, { a0, d0: 0 }, [0xF0, 60]);
        const skipped = this.lab.sim.read(a0 + this.skipped_at, 1)[0];
        this.frames += 1; this.note(`a frame of the kind ${kind} begun${skipped ? ', left out' : ''}`);
        if (posted && !skipped) { run(MVR.frame, { a0 }, [0, 4]); this.note('posted'); return; }
        this.release(a0);
        if (!posted) return;
        if (n === FRAMES_MAX) throw new FirmwareError(`H-MVRFRAME: ${n} frames of the kind ${kind} were left out`);
      }
    });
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
    this.later(`S-MVRIMG: note ${token} (${to}, command ${command})`, () => {
      if (token === NOTE_FRAME) this.release(record);          // the picture the image stages would have used
      this.answer(token, 0);
    });
    api.R[0] = 0;
    return this.c2.finish(api);
  }
  answer(token, kind) {
    this.take.reply(this.queues.notes, [0, token, 0], kind);
    this.notes += 1; this.note(`note ${token}`);
  }
  // a command posted natively and synchronously, w its message {reply queue, token, command, parameter}: 16's reply
  asked(w) {
    if (w[2] !== 16) return;
    this.later('S-TAKEREQ: MOV_COMMAND 16\'s reply (MVR_MAIN\'s waits for AVM)', () => {
      this.s.settle('MOV_COMMAND 16');
      if (this.movie === null) {
        throw new FirmwareError(`--mvr native: MVR_MAIN is in state ${this.main_state()} after command 16 and `
          + 'MVR_MOVIE got no command 21');
      }
      this.recording = true;
      this.take.reply(w[0], [0, w[1], 0]);
    });
  }
  status() {
    return { main: this.main_state(), movie: this.movie_state(), kind: this.kind, frames: this.frames,
      notes: this.notes, recording: this.recording };
  }
}
