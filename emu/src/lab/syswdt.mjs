// The system's watchdog tasks (H-SYSWDT, opt-in: env.watchdog or OM_WATCHDOG=on; docs/hle-gaps/4.7.md 4.7.62), on a body
// whose four cores run natively (E143, E146, E147). Addresses are E143's.
//
// D: the SCPU init starts the sub-CPU's watchdog at 10 s (0x5004dd8f writes 0x12800 to the window's +0xdc). Boot
// stage 0 then enables the kicks (0x5003ccdd: the flag 1, the time 10 s again, a kick), by the call right before its
// starts of SYS_WDT on CPUs 0 to 3, which lie one after the other, CPU 1's at 0x50023fef. CPU 0's (0x5003cceb)
// kicks, clears four halfwords, waits 3 s on its queue, sets its own halfword and then looks every 100 ms until all
// four are 1, and starts again; the other cores' (0x5003cdbc) set theirs each second. So a core whose tasks no
// longer run stops the kick, and 10 s after the last one the camera is reset.
//
// The lab runs that: the init's store by its own instructions, the enable, CPU 0's, CPU 2's and CPU 3's task as the boot
// starts them (CPU 1's runs already, H-CPU1TASKS). K-WDTKICK: the kick is called in the boot library's window
// (0x3ffe1078), which the lab does not map, and runs at its copy in the image (0x51a70078), whose calls are relative.
// The watchdog itself is the SCPU window's (src/dev/scpu.mjs, A-SCPU-6); at its end the session stops with the reason.
// The mutant no-wdt-core2 leaves CPU 2's task out (the control of test/test_syswdt.mjs).
import { fact, IMAGE_BASE } from '../fw/model.mjs';
import { WATCHDOG_E143 } from '../fw/facts-const.mjs';
import { callAt } from '../fw/facts-scan.mjs';
import { BOARD } from '../fw/board.mjs';
import * as K from './kernel.mjs';
import { FirmwareError } from './errors.mjs';
import { disasm } from './hle.mjs';
import { CPU1_STARTS } from './cpu1.mjs';
import { CPU2_TASKS } from './cpu2.mjs';
import { CPU3_TASKS } from './cpu3.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const WATCHDOG_RESET = 'the sub-CPU\'s watchdog ran out, which resets the camera';
// the start sites from CPU 1's: `movhu (id word),d0; exth d0; call OlyTaSt; a mark` each, CPU 0's after another mark on
// E143 and E146 and not on E147; the enable's call (7 bytes) lies right before CPU 0's
const FIRST_AT = [-0x21, -0x1b], NEXT_AT = [0, 0x1b, 0x36], NOTATION = 0x50000000;

// What the boot runs, read from the run-time image img (the disassembly notation, but for window): {store: the two ends
// of the SCPU init's store of the time word, enable, words: each CPU's task id word, sites, window: the run-time address
// the kick is called at, kick: its copy in the image}. site: CPU 1's start site; word: the watchdog's time word; wd: the
// board's scpu.watchdog. Refuses an image that does not have the form, or has it twice
export function sysWdtFacts(img, site, word, wd) {
  const dv = new DataView(img.buffer, img.byteOffset, img.byteLength), u32 = (o) => dv.getUint32(o, true), at = (o) => NOTATION + o;
  const refuse = (why) => { throw new FirmwareError(`H-SYSWDT: ${why}`); };
  const only = (what, first, test) => {
    const r = [];
    for (let i = img.indexOf(first); i >= 0 && i + 32 < img.length; i = img.indexOf(first, i + 1)) if (test(i)) r.push(i);
    return r.length === 1 ? r[0] : refuse(`${r.length} places of ${what}, want one`);
  };
  const called = (o) => callAt(img, o)?.to ?? refuse(`no call at ${h8(at(o))}`);
  const loads = (o) => (img[o] === 0xFC && img[o + 1] === 0xAC ? u32(o + 2) : refuse(`no halfword's load at ${h8(at(o))}`));   // movhu (abs32),d0
  const s = site - NOTATION, first = FIRST_AT.map((d) => s + d).filter((o) => img[o] === 0xFC && img[o + 1] === 0xAC && img[o - 7] === 0xDD);
  if (first.length !== 1) refuse(`${first.length} starts of CPU 0's task before ${h8(site)}, want one`);
  const sites = [first[0], ...NEXT_AT.map((d) => s + d)], words = sites.map(loads), enable = called(first[0] - 7);
  // the enable calls the time's set, then the guarded kick: `movhu (flag),d0; cmp 0,d0; beq; call the kick`
  const guard = called(enable + 5);
  loads(guard);
  const window = (IMAGE_BASE + called(guard + 10)) >>> 0;
  // `mov on | time,d0; mov d0,(word)`
  const store = only('the SCPU init\'s store of the watchdog\'s time', 0xFC, (i) => img[i + 1] === 0xCC && (u32(i + 2) & ~wd.mask) >>> 0 === wd.on && img[i + 6] === 0xFC && img[i + 7] === 0x81 && u32(i + 8) === word);
  // the kick's function loads core 0's key 0x12 bytes in; the kick is `call it; clr d0; ret`
  const fn = only('the kick\'s key', 0xFC, (i) => img[i + 1] === 0xCC && u32(i + 2) === wd.kicks[0][1]) - 0x12;
  const kick = only('the kick', 0xCD, (i) => callAt(img, i).to === fn && img[i + 5] === 0 && img[i + 6] === 0xDF);
  if (((window ^ (IMAGE_BASE + kick)) & 0xFFF) !== 0) refuse(`the kick's run-time address ${h8(window)} is not its copy's place ${h8(at(kick))} in a page`);
  return { store: [at(store), at(store + 12)], enable: at(enable), words, sites: sites.map(at), window, kick: at(kick) };
}

export class SysWatchdog {
  constructor(session) {
    this.s = session; this.lab = session.lab;
    const { word } = fact('scpu.watchdog', WATCHDOG_E143);
    if (!BOARD.scpu.watchdog || !session.cpu1 || !session.cpu2 || !session.cpu3) throw new FirmwareError('H-SYSWDT: needs the SCPU window\'s watchdog and CPUs 1, 2 and 3 native (E143, E146 and E147 without a --cpuN stand-in)');
    this.f = sysWdtFacts(this.lab.image, CPU1_STARTS[0][1], word, BOARD.scpu.watchdog);
    this.dev = this.lab.sim.m.devices.scpu.watchdog;
  }
  bring_up() {
    const { lab, f } = this, step = (what, fn, args) => lab.step(`H-SYSWDT ${what}`, fn, args);
    // K-WDTKICK
    lab.hook(disasm(f.window), (h, r) => lab.sim.set_registers({ ...r, pc: (IMAGE_BASE + f.kick - NOTATION) >>> 0, fault: 0 }), 'K-WDTKICK');
    step('the SCPU init\'s watchdog store', () => lab.call(f.store[0], null, null, [0, 0], 20, new Set([(IMAGE_BASE + f.store[1] - NOTATION) >>> 0])));
    step(`the kicks' enable ${h8(f.enable)}`, () => lab.call(f.enable, null, null, null, 20000));
    // CPU 0's task, as OlyTaSt starts it
    const w = lab.sim.read(f.words[0], 2), tid = w[0] | w[1] << 8, entry = [...lab.nk.tasks()].find(([t]) => t === tid)?.[1][0];
    if (entry === undefined || lab.nk.state(tid) !== 0x10) throw new FirmwareError(`H-SYSWDT: CPU 0's SYS_WDT, task ${tid} (the id word ${h8(f.words[0])}): ${entry === undefined ? 'none' : 'not dormant'}`);
    // its queue's id word, the first halfword it loads (0x5003cd28): the sleep stops and starts it there (suspend.mjs)
    const o = entry - NOTATION, code = lab.image.subarray(o, o + 0x80), at = code.findIndex((v, i) => v === 0xFC && code[i + 1] === 0xAC);
    if (at < 0) throw new FirmwareError(`H-SYSWDT: CPU 0's SYS_WDT ${h8(entry)} loads no queue word`);
    this.queue = new DataView(code.buffer, code.byteOffset + at + 2, 4).getUint32(0, true);
    lab.lt.allow.add(entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== K.E_OK) throw new FirmwareError(`H-SYSWDT: act_tsk(${tid}) = ${rc}`);
    this.s.settle('H-SYSWDT');
    if (lab.nk.state(tid) !== 4) throw new FirmwareError(`H-SYSWDT: CPU 0's SYS_WDT is ${lab.nk.state(tid)} after its start, not waiting`);
    this.tid = tid;
    const other = CPU1_STARTS[0][2];
    CPU2_TASKS.set(other, 'SYS_WDT_CPU2'); CPU3_TASKS.set(other, 'SYS_WDT_CPU3');
    if (lab.mutant !== 'no-wdt-core2') this.s.cpu2.start_task([f.words[2], f.sites[2], other, 'SYS_WDT_CPU2']);
    this.s.cpu3.start_task([f.words[3], f.sites[3], other, 'SYS_WDT_CPU3'], 'H-SYSWDT');
    lab.lt.idle_steps.push(() => this.idle_step());
  }
  // the lab task's idle point: the watchdog's end, once the device had it
  idle_step() {
    const { out, word } = this.dev;
    if (out) throw new FirmwareError(`${WATCHDOG_RESET}: ${((word & BOARD.scpu.watchdog.mask) / 1024).toFixed(0)} s without a kick, the last at lab time ${(out.last / 1e9).toFixed(3)} s, the end at ${(out.at / 1e9).toFixed(3)} s (H-SYSWDT: a core's SYS_WDT did not report, or CPU 0's did not run)`);
    return false;
  }
  status() { const { kicks, last, out } = this.dev; return { kicks: [...kicks], last, out }; }
}
