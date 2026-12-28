// The audio hardware in a play session (--audio auto, the default, or on; E143; with --audio on also E134, E137, E139,
// E144 and E148, whose port and SCA are src/dev/audiosca.mjs's, 4.5.11; docs/hle-gaps/4.5.md 4.5, where the
// firmware addresses cited here are listed): the machine's audio serial port and SCA page (src/dev/audio.mjs), the
// sound IC on PER_SIO's channel 14 (S-WM8946, src/lab/wm8946.mjs), the CPU 2 side of AUD_MAIN's start (S-AUDCPU2),
// AUD_MAIN's start (H-AUDSTART) and the sink that hands the port's PCM to the session's audio output
// (src/lab/audio.mjs). With --audio off, and on a body without MODELS audio, the machine has no port and nothing here
// runs.
//
// H-AUDSTART: AUD_MAIN (task 0x52, entry 0x50a62a05), which the boot's USTART3 starts with OlyTaSt at 0x501e950b and
// the lab, ending the init task, does not, is started natively at the play bring-up (act_tsk of its static task). Its
// entry runs its own init (0x50a628ac, 0x50a62ddc), starts AUD_WAKEUP (0x2017) on CPU 2 and waits for flag 0xf9, waits
// for the image's stage 6 (0x50024de8(6): 2 ms sleeps until bit 5 of the stages' ready word (0xa32df1f4) is set, which
// the boot's per-segment step 0x50024eda sets once CPU 2's overlay loader has read the segment), then the driver's init
// (0x50aabe14: the SCA's 0x50aaee3c, the port's 0x50aa8ce9, which attaches IRQ 43; 0x50aab67e attaches IRQ 45), starts
// AUD_COPY_DATA (0x51), AUD_LEVEL_MONITOR (0x200e, CPU 2) and AUD_WATCH_DOG (0x07) and waits on its queue AUD_EXEC
// (0x08) (D: 0x50a62a05..0x50a62aca). The lab allows the two CPU 0 tasks' starts (their id words
// AUDIO_E143.starts) and checks after the start that AUD_MAIN and AUD_COPY_DATA wait. USTART3 calls 0x501553fa
// just before (0x501e94fd): that is the still-image and power modules' step (0x50167b3a, 0x50858656), not the audio
// module's, and the lab does not run it (D). Stage 6's bit is S-BOOTSTAGE's (src/lab/menu.mjs stage_bits), set before
// the store's start once the lab has run segment 6's constructors, the per-segment step's work; H-AUDSTART checks it
// is set (before 2026-11-14 H-AUDSTART set it itself, at AUD_MAIN's start).
//
// S-AUDCPU2: CPU 2 is not in the lab. AUD_MAIN's starts of its CPU 2 tasks go through OlyTaSt to OlyTaStCpu
// 0x5002d325 (cpu_conn kind 9, docs/om1-cores-spec.md); the stand-in answers that call, from AUD_MAIN's task and for
// the two ids AUD_MAIN starts there (their id words AUDIO_E143.cpu2: AUD_WAKEUP 0x2017, AUD_LEVEL_MONITOR
// 0x200e), with E_OK, as the remote act_tsk's result (I), and for AUD_WAKEUP posts what that task posts when it ends
// (0x50a62d5a: the sound IC's power-on list 0x50a62e27, then 0x50035afd(0, 0x60a83d95, 0)): the call of 0x50a62d75
// (set_flg 0xf9) on ring [0][2] with bank-0's bit, as S-CPU2 posts CPU 2's reply. CPU 0 then takes IRQ 324 natively
// and the drain sets flag 0xf9, which AUD_MAIN waits for. The power-on list does not run (its codec writes are CPU
// 2's). Any other OlyTaStCpu call runs natively; a second start of the same id is an error.
// AUD_LEVEL_MONITOR waits for the flag its id word (LEVEL_FLAG) names (E144 0x50829951): 1 clears its 92 bytes of peaks
// and starts them, 2 stops them, 4 | n << 8 takes slot n's, 3 is the GUI's (S-CPU2, play.mjs). The driver sends the
// first two at the start and the end of a sound input and the third at each slot, all through the cross-core post with
// one of three small functions (E144 0x5082e62e, 0x5082e65d, 0x5082e644; D). Where CPU 2 is not there the stand-in takes
// such a call off its ring at the post, acknowledges it and measures nothing: the GUI reads levels of 0 (_level_post).
// With --cpu2 native (src/lab/cpu2.mjs; docs/hle-gaps/4.6.md 4.6.7) neither start is stood in: both go to CPU 2's CPUCONN
// (cpu_conn kind 9) and its proxy starts the task there. AUD_WAKEUP's power-on list then runs on core 2, its
// PER_SIO calls of channel 14 served by S-WM8946 at core 2's stops (wm8946.mjs serve_cpu2), and its list's waits
// (kind 1 entries: 0x50a630de..0x50a6310b close the channel and sleep the entry's ms, 0x50a644fd) take lab time, so
// H-AUDSTART runs lab time a ms at a time until AUD_MAIN, woken by AUD_WAKEUP's own 0x50035afd(0, 0x60a83d95, 0),
// has made its later starts and waits on its queue. The mutants cpu2-no-audmon and cpu2-no-audwakeup keep the one
// start stood in (test_cpu2.mjs's controls).
//
// H-AUDTIME (time_steps below): while the port plays or records (RX since 2026-12-03: its period callback's flag feeds
// AUD_WATCH_DOG, which resets the camera when RX stalls; docs/hle-gaps/4.1.md 4.1.26), the lab's one-jump time moves go
// from clock event to clock event and deliver IRQ 43 at each slot's end. The debug API's advance and run-to-frame ring the VSC's doorbell directly
// (src/debug/debugger.mjs) and are not stepped: one of them past several slot ends while the port plays underruns it.
// run_to_frame's boundary is computed from the published VSC window (frame_start + length x line_ns), a second copy of
// src/dev/vsc.mjs nextBoundary's arithmetic; a channel that becomes runnable only at the native command's chanSync
// takes the one-jump path.
//
// The sink: after each step and idle slice the session hands the port's played slots (src/dev/audio.mjs take()) to its
// audio output as events of source 'native', consecutive slots merged into one event (at most AUDIO_MAX_S each), at the
// lab time each slot started playing; with no audio output (a host that plays no sound) they are counted and dropped.
// The output takes 16-bit samples (src/lab/audio.mjs): a 24-bit slot's (3 bytes each, low byte first) go out as their
// upper 16 bits, the low 8 dropped. Between the two the sound IC's gains, mono mix and mute are applied, each sample
// with those of its own lab time (codecgain.mjs OutputStage; A-WM8946-3).
import { A, MODEL_INFO, refuseUnmapped } from '../fw/model.mjs';
import { FirmwareError, disasm, runtime, where } from './hle.mjs';
import { IPI_STORE } from './irq.mjs';
import * as K from './kernel.mjs';
import { pack } from '../util/bytes.mjs';
import { show } from '../util/show.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { AUDIO_MAX_S } from './audio.mjs';
import { CodecLink } from './wm8946.mjs';
import { OutputStage, inputGain, micGain } from './codecgain.mjs';
import { audioStage, jackStage } from '../fw/facts-audio.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { bootFacts } from './menu.mjs';
import { BOARD } from '../fw/board.mjs';

class AudioHwError extends FirmwareError {}

// a played slot's samples as the output's 16-bit ones, with no sound IC between (width: bytes a sample, 2 or 3)
function samples16(b, width) {
  if (width === 2) return new Int16Array(b.buffer, b.byteOffset, b.length >> 1);
  const out = new Int16Array(b.length / 3);
  for (let i = 0; i < out.length; i++) out[i] = b[3 * i + 1] | b[3 * i + 2] << 8;
  return out;
}

export const NATIVE_SOURCE = 'native';
// H-CPU0SERVE: CPU 0 gets the port's interrupt at the latest this long before the slot that would overrun (RX) or
// underrun (TX) ends (a turn of another core moves lab time by up to 1 ms, X)
const DUE_NS = 2e6;
// AUD_MAIN's entry 0x50a62a05 and its id word 0x60042dca (USTART3's OlyTaSt at 0x501e950b); the id words of the CPU 0
// tasks it starts, AUD_COPY_DATA 0x60042dc8 (0x50a62a72) and AUD_WATCH_DOG 0x60042d34 (0x50a62aa0), and of its CPU 2
// tasks, AUD_WAKEUP 0x60043614 (0x50a62a14) and AUD_LEVEL_MONITOR 0x60043602 (0x50a62a90); OlyTaStCpu 0x5002d325,
// which OlyTaSt calls for another core's id (0x5002c552); AUD_WAKEUP's reply 0x50a62d75 (the run-time 0x60a83d95 it
// posts at 0x50a62d6b); the image stage AUD_MAIN waits for, 6 (0x50024de8(6) at 0x50a62a48); the id word of its queue
// AUD_EXEC, 0x600431d4 (its receive at 0x50a62aca; UI_OUT's sends at 0x5014f900), D. On E146 and E147 by the port's
// map (A()): their audio module is E143's (src/fw/models.mjs audio, docs/hle-gaps/4.1.md 4.1.35)
export const AUDIO_E143 = {
  main: A(0x50A62A05), main_id: A(0x60042DCA), starts: [A(0x60042DC8), A(0x60042D34)],
  cpu2: [[A(0x60043614), 'AUD_WAKEUP'], [A(0x60043602), 'AUD_LEVEL_MONITOR']],
  task_start_cpu: A(0x5002D325), reply: A(0x50A62D75), stage_wait: A(0x50024DE8), exec_queue: A(0x600431D4) };
// the head of a function that sets the level monitor's flag, `add -4,sp; movhu (LEVEL_FLAG),d0`, and the flag's id word,
// read from the GUI's own such function 0x50aaa173 (S-CPU2's); the instruction after the post's doorbell store
const LEVEL_POST = [0xF8, 0xFE, 0xFC, 0xFC, 0xAC], LEVEL_SET = A(0x50AAA173), AFTER_DOORBELL = IPI_STORE + 1;
const CPU2 = 2, TIME_STEPS_MAX = 100000, WAKEUP_MS = 1000;

export class AudioHw {
  // session: the PlaySession, whose machine has the audio option on
  constructor(session) {
    this.s = session; this.lab = session.lab;
    this.f = MODEL_INFO.audio ? AUDIO_E143 : null;
    this.port = this.lab.sim.m.devices.audio;
    if (!this.f || !this.port) throw new AudioHwError('--audio on: the model has no audio facts (src/fw/models.mjs audio) or the machine no audio port');
    this.lab.cpu0_due = () => this.port.rxDue(DUE_NS) || this.port.txDue(DUE_NS);   // H-CPU0SERVE (cpu2.mjs)
    this.main_tid = null;
    this.cpu2 = new Map();         // CPU 2 id -> {name, lab_ns, reply}
    this.events = 0; this.frames = 0; this.unplayed = 0;   // the sink's: events emitted, frames, frames with no output
    this.blocks = 0;
    this.level_posts = [0, 0];     // S-AUDCPU2: the level monitor's calls taken, and the last one's argument
    this.steps = 0;                // H-AUDTIME: the time jumps taken event by event
    this.log = [];
    this.stage = null;             // the sound IC's output (codecgain.mjs), from the bring-up on
    this.jack = { level: null, used: false };   // A-SOUNDIN-1: the jack's pin as last driven; a sound was recorded from the jack
  }
  id(word) { const b = this.lab.sim.read(word, 2); return b[0] | b[1] << 8; }
  // AUD_EXEC, AUD_MAIN's queue (S-MODACK leaves it to AUD_MAIN, src/lab/camapp.mjs)
  exec_queue() { return this.id(this.f.exec_queue); }
  // H-AUDSTART, with S-AUDCPU2 installed first
  bring_up() {
    const lab = this.lab, f = this.f;
    for (const a of [f.main, f.main_id, ...f.starts, ...f.cpu2.map(([w]) => w), f.task_start_cpu, f.reply, f.stage_wait, f.exec_queue]) refuseUnmapped(a, 'H-AUDSTART');
    const tasks = new Map([...lab.nk.tasks()].map(([t, [e]]) => [t, e]));
    const main = this.id(f.main_id);
    if (tasks.get(main) !== f.main || lab.nk.state(main) !== 0x10) throw new AudioHwError(`H-AUDSTART: AUD_MAIN's static task ${main} (the id word ${h8(f.main_id)}): entry ${h8(tasks.get(main) ?? 0)}, state 0x${lab.nk.state(main).toString(16)}: not ${h8(f.main)}, dormant`);
    this.main_tid = main;
    this.starts = f.starts.map((w) => { const t = this.id(w); if (!tasks.has(t)) throw new AudioHwError(`H-AUDSTART: no static task ${t} (the id word ${h8(w)})`); return [t, tasks.get(t)]; });
    this.cpu2_ids = new Map(f.cpu2.map(([w, name]) => [this.id(w), name]));
    for (const id of this.cpu2_ids.keys()) if ((id >> 12) !== CPU2) throw new AudioHwError(`S-AUDCPU2: the id 0x${id.toString(16)} is not a CPU 2 task`);
    // the stage AUD_MAIN waits for (0x50024de8(stage) at 0x50a62a48: 2 ms sleeps until the stage's bit is set), which
    // S-BOOTSTAGE has set once the lab ran the section's constructors (src/lab/menu.mjs stage_bits)
    const stage = ruleOf(lab.image, 'audioStage', () => audioStage(lab.image, f.main, f.stage_wait));
    const word = bootFacts().stage, bit = 1 << (stage - 1);
    // on the flash-copy family S-BOOTSTAGE sets stage 1's bit alone (menu.mjs stage_bits): AUD_MAIN's is set here
    if (BOARD.reset_head === 'flash-copy') {
      lab.sim.write(word, Uint8Array.of(lab.sim.read(word, 1)[0] | bit));
      this.log.push(['H-AUDSTART', `stage ${stage}'s bit set in ${h8(word)}`]);
    }
    if (!(lab.sim.read(word, 1)[0] & bit)) throw new AudioHwError(`H-AUDSTART: the stage word ${h8(word)} lacks stage ${stage}'s bit, which AUD_MAIN waits for (S-BOOTSTAGE sets it once the lab has run the section's constructors)`);
    this.codec = new CodecLink(lab);                // S-WM8946
    this.codec.bring_up();
    this.stage = new OutputStage(this.codec.chip, () => lab.lab_time(), () => this.port.format?.rate ?? 48000, this.s.opts.speaker_drc === 'on');
    this.port.startTap = (t) => this.codec.chip.tx_start(t);
    if (this.s.cpu2) this.codec.serve_cpu2(this.s.cpu2);   // --cpu2 native: core 2's calls of channel 14 too
    lab.hook(f.task_start_cpu, (h, r) => this._start_cpu(h, r), 'S-AUDCPU2');
    if (!this.s.cpu2) lab.observe(AFTER_DOORBELL, () => this._level_post(), 'S-AUDCPU2 level');
    this.time_steps();
    lab.lt.allow.add(f.main);
    for (const [, e] of this.starts) lab.lt.allow.add(e);
    const [rc] = lab.nk.svc('act_tsk', { d0: main });
    if (rc !== K.E_OK) throw new AudioHwError(`H-AUDSTART: act_tsk(${main}) = ${rc}`);
    this.s.settle('H-AUDSTART');
    let waiting = [main, this.starts[0][0]].filter((t) => (lab.nk.state(t) & 0xF) !== 4);
    let missing = [...this.cpu2_ids.keys()].filter((id) => !this.cpu2.has(id));
    // --cpu2 native: AUD_WAKEUP's power-on list sleeps between its writes on core 2 (its executor's waits, D below),
    // so AUD_MAIN's wait for flag 0xf9 lasts that lab time: lab time runs a ms at a time, as an idle slice runs it,
    // until AUD_MAIN has made its later starts and waits on its queue (at most WAKEUP_MS)
    const wakeup = this.cpu2.get(this.id(f.cpu2[0][0]));
    if (wakeup?.native) {
      const t0 = lab.lab_time();
      for (let ms = 0; (waiting.length || missing.length) && ms < WAKEUP_MS; ms++) {
        lab.lt.elapse_until(lab.lab_time() + 1000000, () => lab.lab_time(), (t) => lab.run_to_event(t), 200000);
        waiting = [main, this.starts[0][0]].filter((t) => (lab.nk.state(t) & 0xF) !== 4);
        missing = [...this.cpu2_ids.keys()].filter((id) => !this.cpu2.has(id));
      }
      const reply = this.s.cpu2.posts.find((p) => p.path === 'sys_callrequest' && p.task === `0x${this.id(f.cpu2[0][0]).toString(16)}` && p.fn === h8(f.reply));
      wakeup.ended = { lab_ns: lab.lab_time() - t0, reply: reply ? { fn: reply.fn, target: reply.target, lab_ns: reply.lab_ns - t0 } : null };
      this.log.push(['S-AUDCPU2', `AUD_WAKEUP natively on CPU 2: AUD_MAIN went on after ${(lab.lab_time() - t0) / 1e6} ms of lab time; its reply ${reply ? `${reply.fn} at +${(reply.lab_ns - t0) / 1e6} ms` : 'not posted'}`]);
    }
    if (waiting.length || missing.length) {
      throw new AudioHwError(`H-AUDSTART: after AUD_MAIN's start: tasks ${show(waiting)} not waiting, CPU 2 starts ${show(missing.map((x) => '0x' + x.toString(16)))} not made; tasks ${show(lab.task_states())}`);
    }
    this.log.push(['H-AUDSTART', `AUD_MAIN ${main} and the tasks it starts (${this.starts.map(([t]) => t).join(', ')}) wait; port ${show(this.port.status())}`]);
  }
  // H-AUDTIME: the lab's stand-ins that move lab time in one jump while a task holds the CPU (the vsync wait's
  // run_to_frame and the sleeps' advance, src/lab/display.mjs) go from clock event to clock event while the port plays
  // or records (port.busy()),
  // and after each run the kernel's deliveries, IRQ 43 among them (its handler the firmware attached, run as the
  // kernel's lab-delivered sources run, in interrupt context): its re-arm then keeps pace, where one jump past several
  // slot ends left the port to underrun (X: the vsync wait's 16.7 ms jumps, two slot ends with no interrupt between)
  time_steps() {
    const lab = this.lab, port = this.port, irq = lab.sim.m.devices.audio.cfg.irq;
    lab.kernel.add_source(irq, () => port.pending());
    lab.kernel.add_source(port.cfg.sca_irq, () => port.scaPending());
    const step = (target) => {
      for (let n = 0; lab.lab_time() < target; n++) {
        if (n > TIME_STEPS_MAX) throw new AudioHwError(`H-AUDTIME: more than ${TIME_STEPS_MAX} clock events before ${target} ns`);
        lab.run_to_event(target);
        if (port.pending() || port.scaPending()) lab.kernel.deliver();
      }
    };
    const advance = lab.advance.bind(lab), runToFrame = lab.run_to_frame.bind(lab);
    lab.advance = (ns, cause) => {
      if (!port.busy()) return advance(ns, cause);
      step(lab.lab_time() + ns);
      lab.time_log.push([cause, lab.vsc.time()]);
      lab.kernel.deliver();
      this.steps += 1;
    };
    lab.run_to_frame = (c, cause) => {
      const ch = lab.vsc.channel(c);
      if (!port.busy() || !ch.running || !ch.line_ns) return runToFrame(c, cause);
      step(ch.frame_start + ch.length * ch.line_ns);
      lab.vsync_frames.set(c, (lab.vsync_frames.get(c) ?? 0) + 1);
      lab.time_log.push([cause, lab.vsc.time()]);
      this.steps += 1;
    };
  }
  // S-AUDCPU2: OlyTaStCpu(d0 = the id)
  _start_cpu(h, r) {
    const lab = this.lab, id = r.d0 & 0xFFFF, name = this.cpu2_ids.get(id);
    if (name === undefined) return lab.passthrough(r);
    const cur = lab.lt.current();
    if (cur !== lab.nk.tcb(this.main_tid)) throw new AudioHwError(`S-AUDCPU2: the start of 0x${id.toString(16)} (${name}) from ${where(r.mdr)} outside AUD_MAIN's task`);
    if (this.cpu2.has(id)) throw new AudioHwError(`S-AUDCPU2: a second start of 0x${id.toString(16)} (${name})`);
    const rec = { name, lab_ns: lab.lab_time(), reply: null };
    // --cpu2 native (cpu2.mjs): AUD_LEVEL_MONITOR's and AUD_WAKEUP's starts go natively to CPU 2 (cpu_conn kind 9,
    // its CPUCONN); the mutants cpu2-no-audmon and cpu2-no-audwakeup keep one stood in (test_cpu2.mjs's controls)
    if (this.s.cpu2 && id === this.id(this.f.cpu2[1][0]) && this.s.opts.mutant !== 'cpu2-no-audmon'
      || this.s.cpu2 && id === this.id(this.f.cpu2[0][0]) && this.s.opts.mutant !== 'cpu2-no-audwakeup') {
      rec.native = true;
      this.cpu2.set(id, rec);
      this.log.push(['S-AUDCPU2', `${name} 0x${id.toString(16)}: started natively on CPU 2 (--cpu2 native)`]);
      return lab.passthrough(r);
    }
    if (id === this.id(this.f.cpu2[0][0])) rec.reply = this._post_reply();
    this.cpu2.set(id, rec);
    this.log.push(['S-AUDCPU2', `${name} 0x${id.toString(16)} started on CPU 2${rec.reply ? `; its reply ${rec.reply.func} on ring ${rec.reply.ring} [${rec.reply.index}]` : ''}`]);
    h.finish(r, { d0: K.E_OK });
  }
  // S-AUDCPU2: the driver's posts to AUD_LEVEL_MONITOR, at the instruction after the doorbell's store
  _level_post() {
    const { lab } = this, { sim } = lab, intc = lab.nk.intc;
    if (!intc.ipi_pending(CPU2)) return;
    const [wp, rp, ring, bit] = lab.ipi_desc(CPU2, 0), w = sim.read(wp, 1)[0], k = sim.read(rp, 1)[0];
    if (w === k) return;
    const at = (n) => sim.u32(ring + 8 * (k % 32) + n) >>> 0, code = sim.read(at(0), 9), flag = sim.read(runtime(LEVEL_SET), 9);
    if (disasm(at(0)) === LEVEL_SET || LEVEL_POST.some((b, i) => flag[i] !== b) || flag.some((b, i) => code[i] !== b)) return;
    if ((k + 1) % 32 !== w) throw new AudioHwError(`S-AUDCPU2: ${(w - k + 32) % 32} calls wait on CPU 2's ring at a level monitor's post`);
    intc.ipi_request(CPU2, 0, bit);
    sim.write(rp, Uint8Array.of(w));
    lab.xcpu_seen = intc.xcpu()[0];
    this.level_posts = [this.level_posts[0] + 1, at(4)];
  }
  // AUD_WAKEUP's 0x50035afd(0, reply, 0): the call on ring [0][2] and bank 0's bit (as PlayLab._s_cpu2's reply)
  _post_reply() {
    const lab = this.lab, intc = lab.nk.intc, func = runtime(this.f.reply);
    const [wp0, rp0, ring0, bit0] = lab.ipi_desc(0, CPU2);
    const w0 = lab.sim.read(wp0, 1)[0], r0 = lab.sim.read(rp0, 1)[0];
    if ((w0 + 1) % 32 === r0) throw new AudioHwError('S-AUDCPU2: ring [0][2] is full (0x50035afd would log 0x43006002 and return -1)');
    lab.sim.write(ring0 + 8 * w0, pack('<II', func, 0));
    lab.sim.write(wp0, new Uint8Array([(w0 + 1) % 32]));
    intc.ipi_request(0, bit0);
    return { func: h8(func), ring: h8(ring0), index: w0, bit: bit0 };
  }
  // the level on the pin of the jack's stage (A-SOUNDIN-1), 0 or 1, by the driver's own record of it (jackStage,
  // src/fw/facts-audio.mjs): the byte it computes for a recording level, on the pin once nothing is pending; while a
  // raised level waits for the end of its transfer, the pin's level before. null where that is not known
  jack_pin() {
    const f = ruleOf(this.lab.image, 'jackStage', () => jackStage(this.lab.image));
    if (f === null) return null;
    if (this.lab.sim.read(f.pending, 1)[0] === 0) {
      const v = this.lab.sim.read(f.level, 1)[0];
      if (v > 1) throw new AudioHwError(`A-SOUNDIN-1: the driver's level of the jack's pin at ${h8(f.level)} is ${v}, not 0 or 1`);
      this.jack.level = v;
    }
    return this.jack.level;
  }
  // what a sound input's level gets on its way in (codecgain.mjs micGain), at the time of the slot that records it
  input_gain() {
    const chip = this.codec.chip, jack = inputGain(chip).input === 'jack';
    if (jack) this.jack.used = true;
    return micGain(chip, jack ? this.jack_pin() : null);
  }
  // the port's played slots to the session's audio output
  drain() {
    const blocks = this.port.take();
    if (!blocks.length) { this.forget(); return 0; }
    this.blocks += blocks.length;
    const out = this.s.audio;
    let run = null;
    const flush = () => {
      if (run === null) return;
      const samples = new Int16Array(run.frames * run.channels);
      let at = 0;
      for (const p of run.parts) { samples.set(p, at); at += p.length; }
      this.frames += run.frames;
      if (out) { out.emit({ t_lab_ns: run.t_ns, rate: run.rate, channels: run.channels, samples, source: NATIVE_SOURCE }); this.events += 1; } else this.unplayed += run.frames;
      run = null;
    };
    for (const b of blocks) {
      const part = this.stage ? this.stage.apply(b) : samples16(b.bytes, b.width), frames = part.length / b.channels;
      const end = run && run.t_ns + Math.round(run.frames * 1e9 / run.rate);
      if (run && (b.t_ns !== end || b.rate !== run.rate || b.channels !== run.channels || run.frames + frames > run.rate * AUDIO_MAX_S)) flush();
      if (run === null) run = { t_ns: b.t_ns, rate: b.rate, channels: b.channels, frames: 0, parts: [] };
      run.parts.push(part); run.frames += frames;
    }
    flush();
    this.forget();
    return blocks.length;
  }
  // the sound IC's changes before the slot that plays, or before now, are done with
  forget() { this.stage?.forget(this.port.playing?.t0 ?? this.lab.lab_time()); }
  take_log() { return this.log.splice(0); }
  // S-AUDCPU2 answered a start (with --cpu2 native neither: both run on core 2)
  stood_in() { return [...this.cpu2.values()].some((r) => !r.native); }
  status() {
    return { main_tid: this.main_tid, codec: this.codec?.status() ?? null, cpu2: Object.fromEntries([...this.cpu2].map(([id, r]) => ['0x' + id.toString(16), r.name])),
      ...(this.s.cpu2 && { cpu2_native: Object.fromEntries([...this.cpu2].map(([id, r]) => ['0x' + id.toString(16), r.native ? (r.ended ?? true) : false])) }), port: this.port.status(),
      ...(this.s.sound_in && { sound_in: this.s.sound_in.report() }),                // S-SOUNDIN, once a sound input came
      ...(this.stage && { output: this.stage.status() }),
      sink: { blocks: this.blocks, events: this.events, frames: this.frames, unplayed: this.unplayed }, time_steps: this.steps };
  }
}
