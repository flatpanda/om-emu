// The live route of the debug API (F31): debug inputs on a running play session's own input queue, {type: 'debug',
// op, id?, ...} with the JSON-lines protocol's fields (protocol.mjs), each answered with that protocol's response
// object ({id, ok, ...}; the Player's result carries it as `debug`). The Player (src/lab/player.mjs) hands them here
// between ticks; the session must have been started with --debug-api (the tokens' rule), and nothing of this module
// runs until the first one arrives, so an unused route changes nothing. The debugger is Debugger.attach(lab.sim, {lab,
// routed}) on the session's lab, made again for each new session (a restart, a power on: its breakpoints,
// watchpoints and traces are gone with the old session).
//
// States: running (the session ticks as ever), halted (paused between ticks: only debug inputs and controls run, the
// other inputs wait in the queue in their order) and stopped (held at a debug stop inside a tick: a breakpoint the
// harness did not set, or a stopping watchpoint; the Simulator's debug hook, src/lab/sim.mjs, holds the harness's
// continue or step there and this module answers debug inputs until a cont, resume or detach lets it go on).
//   halt                    running: halt at this tick boundary; answers {stop: 'halt', ...} (stopped or halted: the
//                           state's record, nothing changes)
//   cont {stops?, maxMs?}   run on (stops: the breakpoints first, as break); answered at the next debug stop or halt
//                           with {stop: break|watch|halt, regs, watch?, during?, lab_ns, stops, at: run|tick, stderr,
//                           stderrDropped?} (regs CPU 0's; a watch of another core's access: watch.core, and the core
//                           op gives that core's registers, after the instruction); maxMs: halt at the first tick
//                           boundary after that much wall time (stop 'halt', reason 'maxMs'). A cont's ?sync=1 wait may
//                           time out first: the state op says where the session is.
//   resume                  run on, answered at once {state: 'running'}
//   step {n?}               at a debug stop only: n single steps (no interrupt accepted), ending early at a fault, a
//                           watchpoint hit or before an instruction at one of the harness's breakpoints (harness:
//                           true; cont then lets the harness take that stop as its own; at a stop during 'turn' CPU 0
//                           stands at such a stop, so no step runs)
//   break {pcs}             the debug breakpoints ([] clears); a pc in the image's notation range is taken as
//                           notation and stops at run time, as probe's and call's (the answer lists run-time pcs); a
//                           pc the lab hooks stops where the harness takes it, before the hook answers (src/lab/hle.mjs
//                           _loop1: the stop's record names the hook), and goes on into the hook unless the pc moved
//   watch {list}            as the protocol's; stopping entries need a host whose queue blocks (below); the log
//                           entries carry lab_ns and n
//   detach                  breakpoints, watchpoints, traces and probes off, then run on: {state: 'running'}
//   state                   {state, stops, breakpoints, watchpoints, probes, waiting, routed, stop?: the record}
//   probe {pcs?, mem?, stack?}  the logging probes, the set replaced ({} or empty lists: off): pcs, code addresses whose
//                           instructions are recorded as they are about to run (an address in the image's notation
//                           range is taken as notation, as call's fn, and probed at run time; any other as run), and
//                           the lab's hooks that answer at one of them in place of the firmware; mem [{addr, len,
//                           kind: r|w|rw}], ranges whose CPU accesses are recorded (Debugger.probes: nothing of the
//                           run changes); stack [[pc, n], ...], pcs among pcs whose hits also carry n words (at most
//                           STACK_WORDS_MAX) read from sp up at the hit (a debugger read: the run does not see it; a
//                           word that cannot be read ends them, a hit the log drops reads none); answers {pcs: [{pc,
//                           runtime}], mem: [{addr, len, kind}], hooked: [{pc, hook, pass}], stack?} (hooked: the
//                           armed pcs a lab hook holds now: a hook that is not a pass-through observer answers there in
//                           place of the firmware, so its arrivals come as kind 'hook')
//                           a pc entry {pc, core} records that core's arrivals alone (core 0, or a core the session runs
//                           natively; any other is refused); a plain pc those of every core. Its hooked entry is {pc,
//                           core, hook}, the lab's stop on that core: an arrival it answers is kind 'hook', one it lets
//                           run is kind 'pc'
//   hits {limit?}           the probes' hits since the last hits (kept across a session's close, so the hits of a
//                           power-off are not lost), taken off the log: {hits: the first limit (default HITS_MAX)
//                           [{kind: pc|hook|mem, pc, core? (the core it happened on, whose regs these are; absent where
//                           CPU 0 is the machine's only core), hook?, range?, addr?, size?, dir?, value?, regs, lab_ns, stack?}],
//                           dropped (the hits beyond them: the log keeps the first HITS_MAX since the last take,
//                           and counts the rest), counts {pc, 'pc@core' (a {pc, core} entry's) or 'mem:N': hits, each counted}}; pc in the disassembly
//                           notation for an image address, regs as run
//   tasks                   the kernel's tasks: [{tid, entry (disassembly notation), state, priority, sp (saved),
//                           running}]
//   standins {limit?}       the stand-in log: the last limit (default 100) harness stub calls by name (calls), the
//                           camera application's stand-in actions [kind, detail] (camapp), the stand-ins in use
//   dml                     the DML engine's model (src/dev/dml.mjs, S-DML): {runs, busy, status, dropped, last: the
//                           newest run's register image {n, t_ns, regs: {offset: value}, out: [address, bytes]} or
//                           null}, offsets and values in hex; refused on a board without the engine
//   pdt                     the PDT / TRC unit's model (src/dev/pdt.mjs, S-PDT): per engine (pdt, trc) {runs, busy,
//                           status, dropped, last: the newest run's parameter image {n, t_ns, params: {offset: value},
//                           result: the lab's result words written} or null}, offsets and values in hex; refused on a
//                           board without the unit
//   ems1                    the EMS1 engine's model (src/dev/ems1.mjs, S-EMS1): {runs, busy, status, dropped, last: the
//                           newest run {n, t_ns, start: the start word, channels: their mask, params: {offset:
//                           value}} or null}, offsets and values in hex; refused on a board without the engine
//   cpu2                    native CPU 2 (src/lab/cpu2.mjs, src/core/cores.mjs): {active: false} when the session has
//                           no native CPU 2, else {active: true, state: cores.state(), regs (hex8), status: cpu2.status(),
//                           tasks: core 2's non-dormant tasks [{tid, entry, state, priority, sp, running}]}; non-mutating
//   core {core}             a native core other than CPU 0 (1, 2 or 3; CPU 0's are regs and tasks): {core, active: false}
//                           when the session does not run it natively, else {core, active: true, run: 'idle' (halted, or
//                           asleep at its idle poll) | 'running' | 'parked', and state, regs, status and tasks as cpu2
//                           gives them}; non-mutating
//   setting {setting, read?, bank?, row?}
//                           a setting by id or by the firmware's own name (src/fw/setnames.mjs; the names from the
//                           host's settingNames(), the body's block 2): {setting: {id, name (null for an id the
//                           table does not name), value, hex, value_name}, steps} with value the settings getter's answer (the lab's
//                           GETTER, run as call runs it, so also at a debug stop) and value_name the firmware's name for
//                           it (3 of MODE_EXPOSE: MODE_EXPOSE_PROGRAM; null where it has none or the host has no
//                           names); read false: the id and name only. A name the body does
//                           not have, or any name on a host that offers no names or says why it has none (the
//                           browser's Worker booted from its cache), is refused. bank (row 0 or 1, 0 by default): what a
//                           bank of the custom modes keeps for it (docs/om1-settings-spec.md 2.2; bank 0 the dial's own
//                           settings while a custom mode is up), by the firmware's bank read: {id, name, bank, row,
//                           value, hex}, value the stored word and not the getter's, so without a name; a setting the
//                           banks have no place for, or a bank past the body's last, is refused
//   settext {save | load}   the camera's settings as the text a PC or a phone keeps, by the firmware's own code in the
//                           place of its USB and Wi-Fi hosts (src/debug/settext.mjs H-SETTEXT; a body with
//                           MODELS res_nand and its NAND, not under OM_NAND_CTL=native): save, a list of sections
//                           (current, c1 to c4, and on E147 c5 and m1 to m5; or all): {text, sections: [{name,
//                           settings: its lines}], steps};
//                           load, a text: {result, not_taken: the camera's own lines on what it did not take (at most
//                           50), sections, steps}. The text is bytes, one a character. Between ticks only, with no
//                           stopping watchpoint armed
//   call {fn, ...}          a firmware function run natively through the lab's harness, its hooks and stand-ins
//                           answering, to its return or to a stop pc, from its entry or a pc inside it
//                           (src/debug/call.mjs lists the fields, the convention and what is restored);
//                           running, halted or at a breakpoint's or a watchpoint's stop (inside a tick: the CPU's
//                           whole context, a pending stop among it, and the harness stack put back too, and a lab hook
//                           outside memset's, memcpy's and call.mjs AT_STOP_HOOKS' ends it as CallHooked), with no
//                           stopping watchpoint armed; an error's detail (pc, steps, stubs, reads) rides in error.detail
// and the protocol's reads and the ops that change memory or registers (regs, reg, setReg, setRegs, read, write,
// stack, stderr, stats, disasm, watchLog, trace, lab {time}); load, quit, reset, cpuStore, snapshot, restore, drop,
// abort and lab time moves are refused (protocol.mjs). A control input (restart, power, quit, ...) while stopped lets
// the stop go: the breakpoints and stopping watchpoints are cleared, the tick runs to its end and the control runs in
// its place in the queue; while halted, controls run at once. The host's stop (a signal) does the same.
// routed: a debug stop waits inside the tick for the next input, which needs a blocking queue (the node host's
// PortQueue) or a host that holds the stop itself (host.holdStop); on a host with neither (the browser's Worker, a
// headless ArrayQueue) break, cont's stops and stopping watchpoints are refused, and halt, the reads, log
// watchpoints and probes remain.
// host: {openSink, disasm, resolvePath} as the protocol's (the node host: host/debughost.mjs); without them trace and
// disasm are refused. settingNames(): the run's body's setting names (src/fw/setnames.mjs SettingNames; the node hosts:
// host/setnames.mjs, the browser's Worker: web/setnames.mjs), or throws why not; without it setting takes ids only. holdStop(record) (the scripted session, host/session.mjs): a debug stop is held by calling it
// with the stop's record (as cont answers it) instead of waiting on the queue; it runs debug inputs through the
// Player's debug_input meanwhile, and when it returns the stop is let go as by resume (unless it was let go already).
// Worker-safe.
import { Debugger } from './debugger.mjs';
import { Protocol, BadRequest, outcome, list, dict, addr, count, watchList } from './protocol.mjs';
import { REGS, regsHex } from './regs.mjs';
import { hex8, hexU32 } from '../util/hex.mjs';
import { TCB_SP, NativeKernel } from '../lab/kernel.mjs';
import { callSpec, runCall } from './call.mjs';
import { IMAGE_BASE, IMAGE_END, MODEL } from '../fw/model.mjs';
import { BASE, runtime, disasm } from '../lab/hle.mjs';
import { GETTER } from '../lab/menu.mjs';
import { SettingNameError } from '../fw/setnames.mjs';
import { settingBanks } from '../fw/facts-ui.mjs';
import { settingsTextOp } from './settext.mjs';

const RUN_CONTROL = new Set(['state', 'halt', 'cont', 'resume', 'step', 'break', 'breakpoints', 'watch', 'detach', 'tasks', 'standins', 'dml', 'pdt', 'ems1', 'cpu2', 'core', 'call', 'setting', 'settext', 'probe', 'hits']);
export const HITS_MAX = 10000;           // the probes' log: the first this many hits since the last take, the rest counted
export const STACK_WORDS_MAX = 256;      // a probed pc's stack capture: at most this many words per hit
const KIND_NAMES = { r: 'r', w: 'w', rw: 'rw' };
// A code address of a request: one in the image's notation range is taken as notation (call's fn), any other as run
export function codePc(v, what) {
  const a = addr(v, what);
  return a >= BASE && a < BASE + (IMAGE_END - IMAGE_BASE) ? runtime(a) : a;
}
// A pc entry of a request: an address as codePc takes it, or {pc, core}; -> the run-time pc, or {pc, core}
function corePc(v, what) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return codePc(v, what);
  const pc = codePc(v.pc, `${what}.pc`);
  return absent(v.core) ? pc : { pc, core: count(v.core, `${what}.core`) };
}
// a pc entry's name in an answer: the notation, @core when it names one
export const pcLabel = (x) => (typeof x === 'object' ? `${hex8(notationOf(x.pc))}@${x.core}` : hex8(notationOf(x)));
// A run-time pc in the disassembly notation when it is an image address, else as run
export const notationOf = (pc) => ((pc >>> 0) >= IMAGE_BASE && (pc >>> 0) < IMAGE_END ? disasm(pc >>> 0) : pc >>> 0);
const isControl = (inp) => inp !== null && typeof inp === 'object' && inp.type === 'control';
const absent = (v) => v === undefined || v === null;
const hexWatch = (w) => ({ ...w, addr: hex8(w.addr), hit: hex8(w.hit), value: hex8(w.value), pc: hex8(w.pc) });

// The settings text of a session (op settext, and the pages' settings file: src/lab/player.mjs settings_file), between
// ticks; dbg: a Debugger attached to its lab
export function sessionSettext(s, dbg, q) {
  // (X, E143 and E147: the names' read turns the controller's DMA off, 0x50000ec8, while its command still runs, which
  // the device refuses: a call between ticks has no idle point that runs lab time to the command's end, as
  // nandctl.mjs idle_step does in the ticks, I)
  if (s.nand_ctl) throw new BadRequest('settext: not with the NAND flash controller native (OM_NAND_CTL=native): the read of the setting names waits for the controller, and a call between ticks runs no lab time');
  const out = settingsTextOp(s.lab, dbg, q, { hasNames: !!s.resnand, model: MODEL });
  s.settings_text = true;                                      // (the stand-ins in use: H-SETTEXT)
  return out;
}

export class LiveDebug {
  constructor(player, host = {}) {
    this.player = player;
    this.host = host;
    this.lab = null; this.sim = null; this.dbg = null; this.proto = null;
    this.pcs = new Set();            // the debug breakpoints (the Simulator's debug hook reads pcs)
    this.watches = [];               // the watch list as set
    this.halted = false;             // paused between ticks
    this.at = null;                  // the debug stop the session is held at, or null
    this.holding = false;            // inside stopped(): until a cont, resume or detach
    this.waiting = [];               // the conts answered at the next stop or halt: {inp, k0, deadline}
    this.stops = 0;                  // debug stops so far, this session
    this.let_go = null;              // why the last stop was let go without a cont (a control, the host's stop)
    this.probes = null;              // the armed probes {pcs: [run-time pc], mem: [{lo, len, kind}]}, or null
    this.stackWords = new Map();     // run-time pc -> the stack words its hits carry (probe's stack)
    this.hitLog = []; this.hitDropped = 0; this.hitCounts = new Map();   // since the last take (hits), across sessions
  }
  get routed() { return this.player.q.canBlock === true || typeof this.host.holdStop === 'function'; }
  // ---- the session
  // The debugger of the session now running (a new one after a restart).
  _attach() {
    const lab = this.player.session?.lab ?? null;
    if (lab === null) throw new BadRequest(`no session (${this.player.phase})`);
    if (lab === this.lab) return;
    this.closed();
    this.lab = lab; this.sim = lab.sim;
    this.dbg = Debugger.attach(lab.sim, { lab, routed: this.routed, disasm: this.host.disasm ?? null });
    const H = this.host;
    this.proto = new Protocol({ env: {}, ...(H.openSink ? { openSink: H.openSink } : {}), ...(H.resolvePath ? { resolvePath: H.resolvePath } : {}) }, { attached: this.dbg });
  }
  // The session closes (Player.close_session, before the lab goes): every hook off, the trace files closed, the
  // waiting conts answered with the error.
  closed() {
    if (this.lab === null) return;
    const err = { type: 'SessionClosed', message: 'the session closed' };
    for (const w of this.waiting.splice(0)) this.player.finish_debug(w.inp, { id: w.inp.id ?? null, ok: false, error: err });
    try { this.proto._closeSinks(); this.dbg.close(); } catch { /* a machine a newer one replaced, or one stopped on a host error */ }
    if (this.sim.debug === this) this.sim.debug = null;
    this.lab = this.sim = this.dbg = this.proto = null;
    this.pcs = new Set(); this.watches = []; this.probes = null; this.stackWords = new Map();
    this.halted = false; this.at = null; this.holding = false; this.stops = 0;
  }
  // The Simulator's hook is on only while a stop is armed (a debug breakpoint, a stopping watchpoint).
  _hook() {
    const on = this.pcs.size > 0 || this.watches.some((w) => w.action === 'stop');
    this.sim.debug = on ? this : null;
    this.sim.rearm();
  }
  // ---- the Player's calls
  // One debug input: its answer, or null when it is answered later (cont).
  handle(q) {
    const id = q.id ?? null;
    try {
      if (typeof q.op !== 'string') throw new BadRequest('a debug input has a string "op"');
      if (q.op === 'hits') return { id, ok: true, ...this.take_hits(absent(q.limit) ? HITS_MAX : count(q.limit, 'limit')) };   // with or without a session
      this._attach();
      const r = RUN_CONTROL.has(q.op) ? this._op(q) : this.proto._op(q);
      return r === null ? null : { id, ok: true, ...r };
    } catch (e) {
      return { id, ok: false, error: { type: e?.name ?? 'Error', message: String(e?.message ?? e), ...(e?.detail ? { detail: e.detail } : {}) } };
    }
  }
  // At every tick: a cont's maxMs that passed halts the session.
  poll() {
    if (this.halted || !this.waiting.length) return;
    const now = this.player.wall();
    if (this.waiting.some((w) => w.deadline !== null && now >= w.deadline)) this._halt('maxMs');
  }
  // A halted session's tick: one debug input or control, or a wait for one (a blocking queue's 20 ms).
  tick_halted() {
    const pl = this.player;
    const inp = pl.next_debug(true, true);
    if (inp === null) {
      if (!pl.q.canBlock && !pl.env.asyncHost) throw new Error('Player.run: the session is halted (debug) and no debug input or control is queued (headless)');
      return;
    }
    if (isControl(inp)) pl.control(inp);
    else pl.debug_input(inp);
  }
  // The Simulator's hook: a debug stop inside a tick (stop: {kind 'break' | 'watch', pc, watch?, during 'continue' |
  // 'step' | 'turn' (another core's hit in a turn the lab runs at its idle point: core 0 is not running)}). Held here,
  // answering debug inputs, until a cont, resume or detach, a control or the host's stop.
  stopped(stop) {
    const pl = this.player, phase = pl.phase;
    this.stops += 1;
    this.at = stop;
    this.holding = true;
    this.let_go = null;
    this._answer(stop.kind);
    pl.set_phase('debug');
    try {
      if (typeof this.host.holdStop === 'function') {
        this.host.holdStop(this._record(stop.kind));
        if (this.holding) this._run();
      }
      while (this.holding) {
        if (pl.stopping()) { this._letGo('the host stops'); break; }
        if (!pl.q.canBlock) { this._letGo('the input queue does not block'); break; }
        const inp = pl.next_debug(true, false);
        if (inp === null) continue;
        if (isControl(inp)) { this._letGo(`control ${String(inp.op)}`); break; }
        pl.debug_input(inp);
      }
    } finally {
      this.at = null;
      this.holding = false;
      if (pl.phase === 'debug') pl.set_phase(phase);
    }
  }
  // The status document's field.
  status() {
    return { state: this.state_name(), stops: this.stops, breakpoints: this.pcs.size, watchpoints: this.watches.length,
      ...(this.at ? { stop: { kind: this.at.kind, pc: hex8(this.at.pc) } } : {}), ...(this.let_go ? { let_go: this.let_go } : {}) };
  }
  state_name() { return this.at !== null ? 'stopped' : this.halted ? 'halted' : 'running'; }
  // ---- run control
  _op(q) {
    switch (q.op) {
      case 'state': return { state: this.state_name(), stops: this.stops, breakpoints: [...this.pcs].map(hex8), watchpoints: this.watches.length,
        probes: this.probes === null ? 0 : this.probes.pcs.length + this.probes.mem.length, waiting: this.waiting.length, routed: this.routed, ...(this.let_go ? { let_go: this.let_go } : {}),
        ...(this.at || this.halted ? { stop: this._record(this.at ? this.at.kind : 'halt') } : {}) };
      case 'halt':
        if (this.at || this.halted) return this._record(this.at ? this.at.kind : 'halt');
        return this._halt('halt');
      case 'cont': {
        if (!absent(q.budget)) throw new BadRequest('cont: budget is not on a live session (maxMs halts at a tick boundary after that much wall time)');
        const maxMs = absent(q.maxMs) ? null : count(q.maxMs, 'maxMs');
        if (!absent(q.stops)) this._break(q.stops, 'cont stops');
        this.waiting.push({ inp: q, k0: this.sim.m.stderrCount(), deadline: maxMs === null ? null : this.player.wall() + maxMs / 1000 });
        this._run();
        return null;
      }
      case 'resume': this._run(); return { state: 'running' };
      case 'breakpoints': return { pcs: [...this.pcs].sort((a, b) => a - b).map(hex8) };
      case 'detach': {
        this.pcs = new Set(); this.watches = [];
        this.dbg.watch([]);
        this.dbg.probes(); this.probes = null; this.stackWords = new Map();
        this.proto._trace({ off: true });
        this._hook();
        this._answer('detach');
        this._run();
        return { state: 'running' };
      }
      case 'step': return this._step(q);
      case 'break': this._break(q.pcs ?? [], 'pcs'); return { pcs: [...this.pcs].map(hex8) };
      case 'watch': {
        const ws = watchList(q.list ?? []);
        q.list?.forEach((w, i) => { if (!absent(w.core)) throw new BadRequest(`list[${i}]: a watchpoint names no core (only a probe's pc does)`); });
        if (ws.some((w) => w.action === 'stop')) this._needRouted('a stopping watchpoint');
        this.dbg.watch(ws);
        this.watches = ws;
        this._hook();
        return { count: ws.length };
      }
      case 'probe': return this._probe(q);
      case 'tasks': return this._tasks();
      case 'call': {
        const spec = callSpec(q);
        if (this.watches.some((w) => w.action === 'stop')) throw new BadRequest('call: a stopping watchpoint is armed (it would end the call inside the harness): give it action \'log\' or clear it');
        return runCall(this.lab, this.dbg, spec, { atStop: this.at !== null });
      }
      case 'setting': return this._setting(q);
      case 'settext': return this._settext(q);
      case 'standins': {
        const n = absent(q.limit) ? 100 : count(q.limit, 'limit'), cut = (v) => (n ? v.slice(-n) : []);
        const camapp = this.player.session?.camapp ?? null;
        return { calls: cut(this.lab.log), camapp: camapp ? cut(camapp.log) : [], in_use: this.player.stand_ins_in_use() };
      }
      case 'dml': {
        const d = this.sim.m.devices.dml;
        if (!d) throw new BadRequest('dml: the board has no DML engine (src/fw/board.mjs dml)');
        const l = d.last();
        return { runs: d.runs, busy: d.busy(), status: hex8(d.status), dropped: d.dropped,
          last: l === null ? null : { n: l.n, t_ns: l.t_ns, regs: Object.fromEntries(Object.entries(l.regs).map(([o, v]) => [hexU32(+o), hex8(v)])), out: [hex8(l.out[0]), l.out[1]] } };
      }
      case 'pdt': {
        const d = this.sim.m.devices.pdt;
        if (!d) throw new BadRequest('pdt: the board has no PDT / TRC unit (src/fw/board.mjs pdt)');
        return Object.fromEntries(Object.entries(d.e).map(([name, x]) => {
          const l = d.last(name);
          return [name, { runs: x.runs, busy: d.busy(name), status: hex8(x.status), dropped: x.dropped,
            last: l === null ? null : { n: l.n, t_ns: l.t_ns, params: Object.fromEntries(Object.entries(l.params).map(([o, v]) => [hexU32(+o), hex8(v)])), result: l.result } }];
        }));
      }
      case 'ems1': {
        const d = this.sim.m.devices.ems1;
        if (!d) throw new BadRequest('ems1: the board has no EMS1 engine (src/fw/board.mjs ems1)');
        const l = d.last();
        return { runs: d.runs, busy: d.busy(), status: hex8(d.status), dropped: d.dropped,
          last: l === null ? null : { n: l.n, t_ns: l.t_ns, start: hex8(l.start), channels: l.channels, params: Object.fromEntries(Object.entries(l.params).map(([o, v]) => [hexU32(+o), hex8(v)])) } };
      }
      case 'cpu2': return this._core(2);
      case 'core': {
        const n = count(q.core, 'core');
        if (n === 0) throw new BadRequest('core: CPU 0 is the session\'s own CPU (regs, tasks); core takes 1, 2 or 3');
        if (n > 3) throw new BadRequest(`core: ${n} is not a CPU of the camera (1, 2 or 3)`);
        const { active, ...r } = this._core(n), s = r.state;
        return { core: n, active, ...(active ? { run: s.parked ? 'parked' : s.halted ? 'idle' : 'running' } : {}), ...r };
      }
      default: throw new BadRequest(`unknown op ${JSON.stringify(q.op)}`);
    }
  }
  // ---- the probes (probe, hits)
  _probe(q) {
    const cores = this.sim?.m.cores ?? null, own = [0, ...(cores ? cores.others : [])], seen = new Set();
    const pcs = list(q.pcs ?? [], 'pcs').map((x, i) => corePc(x, `pcs[${i}]`)).filter((x) => !seen.has(pcLabel(x)) && seen.add(pcLabel(x)));
    for (const x of pcs) if (typeof x === 'object' && !own.includes(x.core)) throw new BadRequest(`pc ${pcLabel(x)}: this session does not run core ${x.core} natively (its cores: ${own.join(', ')})`);
    const mem = list(q.mem ?? [], 'mem').map((w, i) => {
      dict(w, `mem[${i}]`);
      if (!absent(w.core)) throw new BadRequest(`mem[${i}]: a range names no core (a hit's core says which made the access)`);
      const kind = w.kind ?? 'w';
      if (!Object.hasOwn(KIND_NAMES, kind)) throw new BadRequest(`mem[${i}].kind: 'r', 'w' or 'rw', got ${JSON.stringify(w.kind)}`);
      const lo = addr(w.addr, `mem[${i}].addr`), len = count(w.len, `mem[${i}].len`, 1);
      if (lo + len > 2 ** 32) throw new BadRequest(`mem[${i}]: ${hex8(lo)}+${len} runs past 32 bits`);
      return { lo, len, kind };
    });
    // stack [[pc, n], ...]: a pc of pcs whose hits also carry the n words from sp up as they are at the hit
    const stack = new Map(list(q.stack ?? [], 'stack').map((e, i) => {
      if (list(e, `stack[${i}]`).length !== 2) throw new BadRequest(`stack[${i}]: [pc, words]`);
      const pc = codePc(e[0], `stack[${i}] pc`), n = count(e[1], `stack[${i}] words`, 1);
      if (!pcs.some((x) => (x.pc ?? x) === pc)) throw new BadRequest(`stack[${i}]: ${hex8(notationOf(pc))} is not among pcs`);
      if (n > STACK_WORDS_MAX) throw new BadRequest(`stack[${i}]: ${n} words is over ${STACK_WORDS_MAX}`);
      return [pc, n];
    }));
    const stopName = (n, pc) => this.player.session?.[`cpu${n}`]?.table?.get(pc)?.[0] ?? null;    // the lab's stop on core n
    this.dbg.probes({ pcs, mem, stopName }, (rec) => this._hit(rec));
    this.probes = pcs.length || mem.length ? { pcs, mem } : null;
    this.stackWords = this.probes ? stack : new Map();
    const hooked = [];
    for (const x of pcs) {
      const pc = x.pc ?? x, core = x.core ?? 0, named = typeof x === 'object' ? { core } : {}, h = core === 0 ? this.lab.hooks?.get(pc) : null;
      if (h) hooked.push({ pc: hex8(notationOf(pc)), ...named, hook: h[1], pass: h[2] === true });
      else if (core !== 0 && stopName(core, pc) !== null) hooked.push({ pc: hex8(notationOf(pc)), core, hook: stopName(core, pc) });
    }
    return { pcs: pcs.map((x) => ({ pc: hex8(notationOf(x.pc ?? x)), runtime: hex8(x.pc ?? x), ...(typeof x === 'object' ? { core: x.core } : {}) })), mem: mem.map((w) => ({ addr: hex8(w.lo), len: w.len, kind: w.kind })), hooked,
      ...(stack.size ? { stack: [...stack].map(([pc, n]) => [hex8(notationOf(pc)), n]) } : {}) };
  }
  _hit(rec) {
    const key = rec.kind === 'mem' ? `mem:${rec.range}` : pcLabel(rec.named ? { pc: rec.pc, core: rec.core ?? 0 } : rec.pc);
    this.hitCounts.set(key, (this.hitCounts.get(key) ?? 0) + 1);
    if (this.hitLog.length >= HITS_MAX) { this.hitDropped += 1; return; }
    const n = rec.kind === 'mem' ? 0 : this.stackWords.get(rec.pc >>> 0) ?? 0;
    if (n) rec.stack = this._stack(rec.regs.sp >>> 0, n);
    this.hitLog.push(rec);
  }
  // n words from sp up, read as the hit happens (the debugger's read: no access the run sees); a word that cannot be
  // read ends them (the hit's stack is then shorter than asked)
  _stack(sp, n) {
    try { const b = this.dbg.read(sp, 4 * n); return Array.from({ length: n }, (_, i) => (b[4 * i] | b[4 * i + 1] << 8 | b[4 * i + 2] << 16 | b[4 * i + 3] << 24) >>> 0); } catch { /* word by word below */ }
    const out = [];
    for (let i = 0; i < n; i++) {
      try { out.push(this.dbg.u32((sp + 4 * i) >>> 0)); } catch { break; }
    }
    return out;
  }
  // The probes' hits since the last take: the first limit as the hits op answers them, the rest counted as dropped
  take_hits(limit = HITS_MAX) {
    const log = this.hitLog, n = Math.min(limit, log.length);
    const hits = log.slice(0, n).map((h) => ({ kind: h.kind, pc: hex8(notationOf(h.pc)), ...(h.core !== undefined ? { core: h.core } : {}), ...(h.kind === 'hook' ? { hook: h.hook } : {}),
      ...(h.kind === 'mem' ? { range: h.range, addr: hex8(h.addr), size: h.size, dir: h.dir, value: hex8(h.value) } : {}), regs: regsHex(h.regs), lab_ns: h.lab_ns,
      ...(h.stack ? { stack: h.stack.map(hex8) } : {}) }));
    const out = { hits, dropped: this.hitDropped + log.length - n, counts: Object.fromEntries(this.hitCounts) };
    this.hitLog = []; this.hitDropped = 0; this.hitCounts = new Map();
    return out;
  }
  _needRouted(what) {
    if (!this.routed) {
      throw new BadRequest(`${what}: a debug stop waits inside the session's tick for the next input, which this host's input queue cannot do (it does not block: the browser's Worker, a headless queue); halt, the reads, log watchpoints and probes work here`);
    }
  }
  _break(pcs, what) {
    const set = new Set(list(pcs, what).map((x, i) => {                              // notation as notation (probe, call)
      const p = corePc(x, `${what}[${i}]`);
      if (typeof p === 'object' && p.core !== 0) throw new BadRequest(`break ${pcLabel(p)}: a debug stop holds CPU 0 alone (core ${p.core} runs in turns inside CPU 0's continues); record core ${p.core}'s arrivals with probe {pcs: [{pc, core: ${p.core}}]}`);
      return p.pc ?? p;
    }));
    if (set.size) this._needRouted('break');
    this.pcs = set;
    this._hook();
  }
  // Let the session go on: a stop is let go (the Simulator's continue goes on), a halt ends (the pacing re-anchored:
  // the paused wall time is not lab time owed).
  _run() {
    if (this.at !== null) this.holding = false;
    if (this.halted) {
      this.halted = false;
      this.player.anchor();
      if (this.player.phase === 'debug') this.player.set_phase('running');
    }
  }
  _halt(reason) {
    this.halted = true;
    const r = this._record('halt');
    if (reason !== 'halt') r.reason = reason;
    this._answer('halt', reason);
    this.player.set_phase('debug');
    return r;
  }
  // A stop's control lost to a control or the host's stop: the stops cleared, the session runs on.
  _letGo(why) {
    this.let_go = why;
    this.pcs = new Set();
    const keep = this.watches.filter((w) => w.action !== 'stop');
    if (keep.length !== this.watches.length) { this.dbg.watch(keep); this.watches = keep; }
    this._hook();
    this.holding = false;
  }
  // The state of a stop or halt: {stop, regs, watch?, during?, lab_ns (the lab clock), stops, at: run | tick}.
  _record(kind) {
    const r = { stop: kind, regs: regsHex(this.dbg.regs()), lab_ns: this.sim.m.devices.clock.t, stops: this.stops, at: this.at ? 'run' : 'tick' };
    if (this.at?.watch) r.watch = hexWatch(this.at.watch);
    if (this.at?.during) r.during = this.at.during;
    if (this.at?.hook) r.hook = this.at.hook;
    return r;
  }
  // The waiting conts, answered with the stop's record and the stderr lines since each (the last 1,000).
  _answer(kind, reason = null) {
    if (!this.waiting.length) return;
    const base = this._record(kind), m = this.sim.m, n = m.stderrCount();
    if (reason !== null && reason !== 'halt') base.reason = reason;
    for (const w of this.waiting.splice(0)) {
      const k = Math.max(w.k0, n - 1000), r = { ...base, stderr: m.stderrFrom(k).lines };
      if (k > w.k0) r.stderrDropped = k - w.k0;
      this.player.finish_debug(w.inp, { id: w.inp.id ?? null, ok: true, ...r });
    }
  }
  // n single steps at a debug stop, each before an instruction that is not at a harness breakpoint.
  _step(q) {
    if (this.at === null) throw new BadRequest(`step: only at a debug stop (the session is ${this.state_name()}): set a breakpoint or a stopping watchpoint, then cont`);
    const n = absent(q.n) ? 1 : count(q.n, 'n', 1), m = this.sim.m, k0 = m.stderrCount();
    let harness = false, stepped = 0;
    for (let i = 0; i < n; i++) {
      if (this.at.during === 'turn' || this.sim.breakpoints.has(m.getRegs()[9] >>> 0)) { harness = true; break; }
      m.step();
      stepped += 1;
      if (m.lastStop().kind !== 'break') break;
    }
    if (stepped === 0) return { stop: 'break', regs: regsHex(this.dbg.regs()), stderr: [], harness: true };
    const o = outcome(this.dbg._outcome(k0));
    if (m.lastStop().kind === 'watch') m.dropPendingStop();     // reported here: the next step or cont runs
    return harness ? { ...o, harness: true } : o;
  }
  // setting {setting, read?, bank?, row?}: the id and the firmware's name of a setting given by either, and its value
  // by the getter, or with bank the word a custom mode's bank keeps
  _setting(q) {
    const v = q.setting;
    if (!(typeof v === 'string' && v) && !(Number.isInteger(v) && v >= 0)) throw new BadRequest('setting: "setting" is an id (0..65535) or a name (MODE_MOVIE)');
    if (!absent(q.read) && typeof q.read !== 'boolean') throw new BadRequest('setting: "read" is true or false');
    const byId = typeof v === 'number' || /^(?:\d+|0x[0-9a-fA-F]+)$/.test(v);
    let names = null;
    try { names = typeof this.host.settingNames === 'function' ? this.host.settingNames() : null; } catch (e) {
      if (!(e instanceof SettingNameError)) throw e;
      if (!byId) throw new BadRequest(`setting ${v}: ${e.message}`);
    }
    if (!byId && names === null) throw new BadRequest(`setting ${v}: this host offers no setting names (the firmware's block 2 is read by the node hosts, host/setnames.mjs, and the browser's Worker, web/setnames.mjs); give the id`);
    let s;
    try { s = names ? names.resolve(String(v)) : { id: Number(v), name: null }; } catch (e) {
      if (e instanceof SettingNameError) throw new BadRequest(`setting ${v}: ${e.message}`);
      throw e;
    }
    if (!(s.id >= 0 && s.id <= 0xffff)) throw new BadRequest(`setting ${v}: an id is 0..65535`);
    const banked = !absent(q.bank);
    if (!absent(q.row) && !banked) throw new BadRequest('setting: "row" goes with "bank"');
    if (q.read === false) {
      if (banked) throw new BadRequest('setting: "bank" is a read, "read" false none');
      return { setting: { id: s.id, name: s.name } };
    }
    if (this.watches.some((w) => w.action === 'stop')) throw new BadRequest('setting: a stopping watchpoint is armed (the getter runs as call runs it): give it action \'log\' or clear it');
    const run = (fn, regs) => {
      const r = runCall(this.lab, this.dbg, callSpec({ fn, regs, limit: 100000 }), { atStop: this.at !== null });
      return { r, d0: Number(r.regs.d0) >>> 0 };
    };
    if (banked) return this._banked(s, q, run);
    const { r, d0 } = run(GETTER, { d0: s.id });
    return { setting: { id: s.id, name: s.name, value: d0 | 0, hex: hex8(d0), value_name: names?.valueName(s.id, d0 | 0) ?? null }, steps: r.steps };
  }
  // settext {save: [section, ...]} | {load: text}: the settings text (src/debug/settext.mjs H-SETTEXT), between ticks
  _settext(q) {
    if (this.at !== null) throw new BadRequest('settext: not at a debug stop (the firmware is held inside a tick); resume first');
    if (this.watches.some((w) => w.action === 'stop')) throw new BadRequest('settext: a stopping watchpoint is armed (it would end the call inside the harness): give it action \'log\' or clear it');
    return sessionSettext(this.player.session, this.dbg, q);
  }
  // a setting's word in a custom mode's bank (src/fw/facts.mjs settingBanks); run(fn, regs) -> {r, d0}
  _banked(s, q, run) {
    const row = absent(q.row) ? 0 : q.row;
    if (!(Number.isInteger(q.bank) && q.bank >= 0)) throw new BadRequest('setting: "bank" is a bank\'s number, from 0');
    if (row !== 0 && row !== 1) throw new BadRequest('setting: "row" is 0 or 1');
    const b = this.banks ??= settingBanks(this.lab.image);       // (a scan of the image, so once)
    if (s.id >= b.ids) throw new BadRequest(`setting ${s.id}${s.name ? ` (${s.name})` : ''}: the custom modes' banks keep the ids 0..${b.ids - 1}`);
    if (q.bank >= b.banks) throw new BadRequest(`setting: bank ${q.bank}: this body has the banks 0..${b.banks - 1}`);
    const { r, d0 } = run(b.read, { d0: s.id, d1: q.bank, a0: row });
    return { setting: { id: s.id, name: s.name, bank: q.bank, row, value: d0 | 0, hex: hex8(d0) }, steps: r.steps };
  }
  _tasks() {
    const nk = this.lab.nk, sim = this.sim, running = sim.u32(nk.kcb(96)), out = [];
    for (const [tid, [entry, state]] of nk.tasks()) {
      const tcb = nk.tcb(tid);
      out.push({ tid, entry: hex8(entry), state, priority: nk.priority(tid), sp: hex8(sim.u32(tcb + TCB_SP)), running: tcb === running });
    }
    return { tasks: out };
  }
  // native core n (src/lab/cpu1.mjs, cpu2.mjs, cpu3.mjs) as it stands: the ops cpu2 and core
  _core(n) {
    const cpu = this.player.session?.[`cpu${n}`] ?? null;
    if (!cpu) return { active: false };
    const cores = cpu.cores ?? this.sim.m.cores;
    const state = cores.state(n), raw = cores.regs(n), regObj = {};
    for (let k = 0; k < 15; k++) regObj[REGS[k]] = raw[k] >>> 0;
    regObj.insns = state.insns >>> 0;
    const nk = new NativeKernel(this.lab, n), tasks = [];
    if (nk.kcb(56)) {
      const runningPtr = nk.kcb(96), running = runningPtr ? this.sim.u32(runningPtr) : 0;
      for (const [tid, [entry, tstate]] of nk.tasks()) {
        if (tstate === 'DMT') continue;
        const tcb = nk.tcb(tid);
        tasks.push({ tid, entry: hex8(entry), state: tstate, priority: nk.priority(tid), sp: hex8(this.sim.u32(tcb + TCB_SP)), running: tcb === running });
      }
    }
    return { active: true, state, regs: regsHex(regObj), status: cpu.status(), tasks };
  }
}
