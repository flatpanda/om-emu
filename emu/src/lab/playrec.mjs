// H-PLAYREC: the sound memo of a session whose play module does not run (control camapp 1, src/lab/camapp.mjs
// S-PLAYSEQ; docs/hle-gaps/4.5.md 4.5.11). The playback wizard's microphone sends OlyHfwOpePlyRec's requests, which the
// module's component CmpPRec_PlayRecordComponent serves with calls of REC's API. The lab makes the same calls from its
// own task, as H-OBJDEL and H-PLAYEDIT do; REC_MAIN and REC_SOUND (H-RECSOUND, rec.mjs), the audio driver and the file
// module do the rest natively. Addresses are E143's; D, and X from E143's own component under control camapp 3:
//   116 canRecord (0x50b6e098, synchronous): +0 of the response 1 where the API's test answers not 0 (0x50c168f5: the
//       picture has no memo's bar and the card has room), the type is a still's and the picture is not protected
//       (0x50c16936, bit 0 of its attribute)
//   113 start (0x50b6e24e, synchronous): a status alone, which is the send's
//   115 record (0x50b6e195, asynchronous): the start (0x50c14853), whose result is the token of REC's request, 0 where
//       it failed. The request stays open: its notify comes with kind 3 and CBS 3 at each progress of REC_SOUND (the
//       word 0x62a8c830, ms: 0x5055362e; the bar's step from the component's own table, 0x50c147af), and at the end of
//       the record, by the stop or REC's own at the longest time, after the save (0x50c149e2, 0x5041040e), with kind 2
//       and CBS 42 (0x50c14a92), its result 0 or, where REC answers the save with an error, 0xf0000001 (0x50c14a79)
//   293 stop (0x50b6e2b0, synchronous): the abort (0x50c1617b); the component answers after the save, the lab before it
// A reply of REC is taken as the application's event task gets it: {status, the token} on the API's queue. A session
// without a card's recorder or the audio hardware, or a body whose image has not the component's forms (soundMemo,
// src/fw/facts-audio.mjs), answers none of the four, as before: the GUI's warning follows at Start.
import { A, isUnmapped } from '../fw/model.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { soundMemo } from '../fw/facts-audio.mjs';
import { pack } from '../util/bytes.mjs';
import { FirmwareError, SP, disasm } from './hle.mjs';
import { TASK_CALLERS, TASK_STACKS } from './display.mjs';
import { NOTIFY_POST } from './playindex.mjs';

export const MEMO_RECORD = 115, SYNC_MEMO_START = 113, SYNC_MEMO_CAN = 116, SYNC_MEMO_STOP = 293;
const SYNC_RESPONSE = A(0x60360C88), RSB_RESULT = A(0x60360C64), PROGRESS = A(0x62A8C830);
const DRIVE = 0, STILL = 1, PROTECTED = 1, LONGEST_S = 30, NOTIFY_DONE = 2, CBS_PROGRESS = 3, CBS_RECORD_END = 42, API_ERROR_FAIL = 0xF0000001;
const NONE = 0xFFFFFFFF, STOP_SLICE_MS = 5, STOP_LIMIT_MS = 10000;

export class PlayRecord {
  constructor(session, app, queue) {
    this.s = session; this.app = app;
    this.queue = queue;       // REC_EXEC_MAIN's id
    this.run = null;          // the record under way: {pic, notify, rsb, token, back: the queue of REC's
                              // reply, reply: its status or null, saving, at: the progress in ms}
    this.memos = 0;           // memos started
  }
  // the component's calls, or null where the lab leaves its requests unanswered
  facts() {
    const { s } = this;
    if (this.app.play_native || !s.audio_hw || !s.storage?.rec || isUnmapped(PROGRESS)) return null;
    return ruleOf(s.lab.image, 'soundMemo', () => soundMemo(s.lab.image));
  }
  note(text) { this.app.log.push(['playrec', text]); }
  // while the request's transaction runs: true where it is answered here
  answer(p) {
    const memo = p.id === MEMO_RECORD || [SYNC_MEMO_START, SYNC_MEMO_CAN, SYNC_MEMO_STOP].includes(p.sync), f = memo ? this.facts() : null;
    if (!f) return false;
    const { lab } = this.s, res = lab.sim.u32(SYNC_RESPONSE) >>> 0;
    if (p.id === MEMO_RECORD) {
      const wait = lab.sim.u32(RSB_RESULT) >>> 0;
      if (wait) lab.sim.write(lab.sim.u32(wait + 8) >>> 0, pack('<I', 0));            // the send's status
    } else if (p.sync === SYNC_MEMO_CAN) {
      const can = this.can(f);
      lab.sim.write(res, pack('<I', can));
      this.note(`canRecord: ${can}`);
    } else if (p.sync === SYNC_MEMO_STOP) this.app.play_pending.push({ memo: 'stop' });
    return true;
  }
  shown() { const { play_cur: k, play_list } = this.app; return k === null ? null : play_list[k] ?? null; }
  // the transaction's thread waits here, so the call has a stack of its own (camapp.mjs response_block)
  can(f) {
    const { lab } = this.s, { depth } = lab, pic = this.shown();
    if (pic?.index === undefined || pic.kind !== STILL || pic.attr & PROTECTED) return 0;
    if (depth >= TASK_STACKS.length) throw new FirmwareError('H-PLAYREC: no free stack for the API\'s test of the picture');
    return lab.call(f.can, { d0: DRIVE, d1: pic.index }, null, null, 5000000, null, [TASK_CALLERS[depth], TASK_STACKS[depth]]).d0 >>> 0 ? 1 : 0;
  }
  // after the step: true where p is one of the memo's
  finish(p) {
    if (p.memo === 'stop') { this.stop(); return true; }
    if (p.id !== MEMO_RECORD || !this.facts()) return false;
    const { lab } = this.s, f = this.facts(), pic = this.shown();
    if (this.run || !pic) throw new FirmwareError(`H-PLAYREC: a record request ${pic ? 'while one runs' : 'with no picture shown'}`);
    this.run = { pic, notify: p.notify, rsb: lab.alloc(p.head, 4), token: null, back: null, reply: null, saving: false, at: 0 };
    const token = this.ask(f.record, { a0: lab.alloc(pack('<HHHH', LONGEST_S, 1, lab.get(f.quality) === 1 ? 2 : 1, 0), 4) });
    if (!token) throw new FirmwareError('H-PLAYREC: REC\'s record start gave no token; the component\'s way on (0x50c16418) is not made');
    this.memos += 1;
    this.note(`record for index ${pic.index}, REC's token 0x${token.toString(16)}`);
    return true;
  }
  call(fn, regs) { const { d0 } = this.s.lab.call(fn, regs, null, null, 20000000); this.s.settle('H-PLAYREC'); return d0 >>> 0; }
  // one of the component's two calls that ask REC (command 25), and the token of its request (0: none was made)
  ask(fn, regs) {
    const { run } = this;
    Object.assign(run, { token: null, back: null, reply: null });
    const token = this.call(fn, regs);
    if (token && token !== run.token) {
      throw new FirmwareError(`H-PLAYREC: REC's API gave the token 0x${token.toString(16)}, its request had 0x${(run.token ?? 0).toString(16)}`);
    }
    return token;
  }
  // each post to a queue: the request in the making, {the queue of the reply, the token, 25, the packet}, and REC's
  // reply to it there, {status, the token}
  post(r) {
    const { run } = this, { sim } = this.s.lab;
    if (!run || run.reply !== null) return;
    const q = r.d0 & 0xFFFF, m = sim.u32(r.a0 >>> 0) >>> 0;
    if (run.token === null) {
      if (q === this.queue()) Object.assign(run, { back: sim.u32(m) >>> 0, token: sim.u32(m + 4) >>> 0 });
    } else if (q === run.back && sim.u32(m + 4) >>> 0 === run.token) run.reply = sim.u32(m) >>> 0;
  }
  // the record's course: its progress, its save and its end
  tick() {
    const { run, s } = this, { lab } = s;
    if (!run) return;
    const f = this.facts(), at = lab.sim.u32(PROGRESS) >>> 0;
    if (!run.saving && at !== NONE && at > run.at) {
      run.at = at;
      this.notify(run, NOTIFY_POST, CBS_PROGRESS, f.steps.reduce((v, [ms, step]) => (ms <= at ? step : v), 0));
    }
    if (this.run !== run || run.reply === null || !s.storage.settled()) return;
    if (!run.saving) {
      this.note(`REC's record ended with status 0x${run.reply.toString(16)} at ${run.at} ms: the save`);
      run.saving = true;
      this.ask(f.save, { d0: DRIVE, d1: run.pic.index });
      this.app.pump();
      return;
    }
    this.run = null;
    this.note(`REC's save ended with status 0x${run.reply.toString(16)}`);
    this.notify(run, NOTIFY_DONE, CBS_RECORD_END, run.reply ? API_ERROR_FAIL : 0);
  }
  notify(run, kind, cbs, result) {
    const { lab } = this.s;
    lab.sim.write(SP + 4, pack('<I', cbs));                                          // the notify's stack argument
    const regs = { a0: lab.alloc(pack('<IIII', result, 0, 0, 0), 4), a1: run.rsb, d0: MEMO_RECORD, d1: kind };
    lab.calls(disasm(run.notify), regs, undefined, undefined, 50000000);
    this.s.settle(`H-PLAYREC ${cbs}`);
    this.app.pump();
  }
  // the stop, and lab time until the memo is saved: the component's answer comes after it
  stop() {
    const { s } = this, { lab } = s, t0 = lab.lab_time();
    if (!this.run) return;                                                           // (ended by itself before the key)
    if (!this.run.saving && this.run.reply === null) this.call(this.facts().abort, null);
    while (this.run) {
      this.tick();
      if (!this.run) break;
      if (lab.lab_time() - t0 > STOP_LIMIT_MS * 1e6) throw new FirmwareError(`H-PLAYREC: the memo is not saved ${STOP_LIMIT_MS} ms after the stop`);
      lab.elapse(STOP_SLICE_MS, 'H-PLAYREC the save');
      s.settle('H-PLAYREC the save');
      this.app.pump();
    }
  }
}
