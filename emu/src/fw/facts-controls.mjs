// The rules of facts.mjs for the controls and the lens: power, dials, touch panel, menu records, lens, exposure.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { BODY_BYTES, bodyMatrix } from './compassbody.mjs';
import { AE_RESULT_IDS, TOUCH_WALK } from './facts-const.mjs';
import {
  DETECT_TEST, EXIF_TAG_TYPES, LATER_SPAN, PLAY_START, PLAY_START_NAME, REC_TAG_SPAN, accSteps, accTasks, bytesAt,
  callAt, callsTo, callsWhere, dialScale, entryOf, findBytes, findString, halfLoads, hasString, imageBase, isRet,
  le32, loadAt, loadsOf, objectNameId, oneAt, runsTo, sioRegs, taskRows, wordsOf,
} from './facts-scan.mjs';

// The SCPU init's two IRQ attaches, the event word's IRQ and then the alarm channels' (board scpu.events.irq and
// scpu.timers.irq), side by side in the init: `mov IRQ,d0; mov L,d1; mov H,a0; call attach` twice (E143 0x5004de8e, the
// IRQs 320 and 321; E144 0x50047a4a, 166 and 167; E122 0x5005c319, 117 and 118 as `mov imm8`, D). Returns {at, end: the
// offsets they lie between, attach: the callee's offset, events and alarms: {level, handler: its run-time address}}, or
// throws for none or two
export function scpuAttachSites(img, irq, alarm) {
  const load = (n) => (n < 0x80 ? [0x80, n] : [0x2c, n & 0xff, n >> 8]), found = [];
  const site = (o, n) => {
    const l = load(n), p = o + l.length, c = bytesAt(img, o, [...l, 0x85, null, 0xfc, 0xdc]) ? callAt(img, p + 8) : null;
    return c && { end: p + 8 + c.len, to: c.to, level: img[p + 1], handler: u32(img, p + 4) };
  };
  for (const at of findBytes(img, [...load(irq), 0x85, null, 0xfc, 0xdc])) {
    const e = site(at, irq), a = e && site(e.end, alarm);
    if (a && a.to === e.to) found.push({ at, end: a.end, attach: e.to, events: { level: e.level, handler: e.handler }, alarms: { level: a.level, handler: a.handler } });
  }
  if (found.length !== 1) throw new Error(`scpuAttachSites: ${found.length} places attach IRQs ${irq} and ${alarm} in turn (${found.map((f) => h8(0x50000000 + f.at)).join(', ')}), want one`);
  return found[0];
}
// UI_IN's group 0 through the SCPU interface's ports, for a body src/fw/models.mjs gives no scpu_port by hand (the same
// shape: {irq: [handler, level], register, callback, old_state}, disassembly notation; src/lab/play.mjs H-SCPUIRQ,
// H-UIINPORT; docs/model-survey.md finding 204). From the board's port words and its two IRQs:
// - the port byte reader: the one `mov (PORTS),d0; lsr 31,d0` (E122 0x5005c41c, E143 0x5004df3f);
// - old_state: the one place that calls it and stores the byte twice before its return, `movbu d0,(W); movbu d0,(OLD);
//   ret` (E122 0x5017afc0, E143 0x5014e51e);
// - callback: the function right behind it, which calls the reader too (E122 0x5017afd6, E143 0x5014e534);
// - register: what the one `mov callback,a0` is followed by the call of (E122 0x5005c3af from 0x5017afb6, E143 0x5004ded1).
// It gives E143's, E146's and E147's values as models.mjs has them (test/test_scpuold.mjs --images, X) and one answer
// on each of the sixteen older bodies. Throws where a part is missing or found twice
const PORT_OLD_STATE = [0xfc, 0x82, null, null, null, null, 0xfc, 0x82, null, null, null, null, 0xdf, 0x00, 0x04], PORT_CALLBACK_SPAN = 0x12;
export function scpuPort(img, { ports, irq, alarm }) {
  const rule = 'scpuPort', { base } = imageBase(img), D = (o) => 0x50000000 + o;
  const one = (l, what) => { if (l.length !== 1) throw new Error(`${rule}: ${l.length} ${what} (${l.map((o) => h8(D(o))).join(', ')}), want one`); return l[0]; };
  const { events } = scpuAttachSites(img, irq, alarm);
  const reader = one(findBytes(img, [0xfc, 0xa4, ...le32(ports), 0xf8, 0xc4, 0x1f]), 'readers of the port words');
  const calls = callsWhere(img, (t) => t === reader);
  const old = one(calls.filter((c) => bytesAt(img, c.at + c.len, PORT_OLD_STATE)).map((c) => c.at), 'inits of the old state from the port byte');
  const callback = old + calls.find((c) => c.at === old).len + PORT_OLD_STATE.length;
  if (img[callback] !== 0xcf || !calls.some((c) => c.at > callback && c.at < callback + PORT_CALLBACK_SPAN)) throw new Error(`${rule}: ${h8(D(callback))}, behind the old state's init, is no callback that reads the ports`);
  const regs = loadsOf(img, callback + base).map((p) => callAt(img, p + 6)).filter(Boolean).map((c) => c.to);
  return { irq: [D(events.handler - base), events.level], register: D(one(regs, `registrations of the callback ${h8(D(callback))}`)), callback: D(callback), old_state: D(old) };
}

// The camera's own sleep (fact 'power.sleep', src/lab/sleep.mjs; docs/hle-gaps/4.7.md 4.7.59), read at the port's place
// of E143's CPU 0 kcb and flash save, on the bodies whose power-off the rule above reads. E143's values
// (POWER_SLEEP_E143), D:
// - task: SC_TTIMER's entry, the software timer module's static task (task 33, 0x5012abfd): the last task entry before
//   the one place that divides 500000 by its 25000 us tick, `add 500000,d2; .. mov 25000,d0` (0x5012acf8, +0xfb)
// - save: the return address of the settings' save OlyHfwPower::startSleep makes before the camera sleeps: the one call
//   of the flash save with both calls of sleepForSystem in the SLEEP_SPAN bytes after it (0x50af709c, the function that
//   loads its trace "OlyHfwPower::sleepForSystem factor=%d"; called at 0x50af778d and 0x50af77a5): the call at
//   0x50af752b, return 0x50af7532
// - queue: the id word of the sleep task's queue: api_system's sleep call (0x5041f9b0), the one function sleepForSystem
//   calls that sends command 1 with the ms to sleep, `movhu (W),d0; mov sp,a0; exth d0; add 28,a0; mov 1,d1; mov X,a1;
//   call` (0x5041fa1b, the synchronous send 0x503ec094; W 0x6004324c)
// Read the same on E146 and E147 (test/test_facts.mjs POWER_SLEEP_FOUND). Throws where a part is missing or found twice.
const TTIMER_TICK = [0xfc, 0xca, 0x20, 0xa1, 0x07, 0x00, null, null, 0x2e, 0xa8, 0x61], TTIMER_SPAN = 0x200, SLEEP_SPAN = 0x400;
const SLEEP_TRACE = 'OlyHfwPower::sleepForSystem factor=', SLEEP_SEND = [0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x1c, 0x85, 0x01, 0xfc, 0xdd];
export function powerSleep(img, kcb, save) {
  const rule = 'powerSleep', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  // task
  const tick = oneAt(img, TTIMER_TICK, rule, 'ticks of 25000 us');
  const task = tick === null ? undefined : taskRows(img, kcb, rule).map((r) => r.entry).filter((e) => e - 0x50000000 <= tick && e - 0x50000000 > tick - TTIMER_SPAN).sort((x, y) => y - x)[0];
  if (task === undefined) throw new Error(`${rule}: no static task's entry within ${TTIMER_SPAN} bytes before the timer module's 25000 us tick`);
  // sleepForSystem, and the settings' save before its first call
  const traces = findString(img, SLEEP_TRACE, { after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0));
  const fn = traces.length ? entryOf(img, traces[0], SLEEP_SPAN) : undefined;
  if (traces.length !== 1 || fn === undefined) throw new Error(`${rule}: ${traces.length} loads of sleepForSystem's trace${traces.length === 1 ? ' in no called function' : ''}, want one`);
  const sleeps = callsTo(img, fn);
  const saves = callsTo(img, save - 0x50000000).filter((o) => sleeps.filter((c) => c > o && c <= o + SLEEP_SPAN).length === 2);
  if (saves.length !== 1) throw new Error(`${rule}: ${saves.length} calls of the flash save ${h8(save)} with two of sleepForSystem ${D(fn)} in the ${SLEEP_SPAN} bytes after them, want one`);
  // queue
  const queues = new Set();
  for (let p = fn; p < fn + SLEEP_SPAN && !isRet(img, p);) {
    const c = callAt(img, p);
    if (c) for (let q = c.to; q < c.to + LATER_SPAN && !isRet(img, q); q += callAt(img, q)?.len ?? insnLength(img[q], img[q + 1])) if (bytesAt(img, q, SLEEP_SEND) && callAt(img, q + 18)) queues.add(u32(img, q + 2));
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  if (queues.size !== 1) throw new Error(`${rule}: sleepForSystem ${D(fn)} reaches ${queues.size} sends of the sleep's command 1, want one`);
  return { task, save: 0x50000000 + saves[0] + callAt(img, saves[0]).len, queue: [...queues][0] };
}

// The touch task's start in the boot (fact 'touch_start', and through bin/port.mjs the places of E143's touch init
// TOUCH_INIT_E143 0x501e3dca and the touch task's id word TOUCH_TASK_ID_E143 0x60042dcc, src/lab/play.mjs H-TPINIT,
// which calls the init and starts the task by the id it reads there), read at the port's places of E143's CPU 0 kcb
// (KCB0_E143), its touch task (TOUCH_TASK_E143 0x501e3eac) and OlyTaSt (OLYTAST_E143 0x5002c546): the boot calls the
// init and starts the task at once, `call init; movhu (word),d0; exth d0; call OlyTaSt`, where the word holds the id
// of the static task (taskRows) at the touch task's place. E143's boot does so at 0x50024ca6 (task 0x53, D). The
// boot starts most static tasks so, each after its init and with its own id word, the words one array in id order
// (E143's 0x60042dcc holds 0x53, the word after it 0x54, D); E125's map took the word before the touch task's, which
// holds the id of the task after its other init (0x60040ca8: task 0x5c, entry 0x5077f11c), and its map and E134's
// placed the init at the boot's call before that other start (E125 0x5022da65, its call at 0x5002190b starting task
// 0x75; E134 0x5021881b, at 0x500223eb, task 0x73), where the touch task's are 0x5022d065 with 0x60040caa (task 0x5d,
// at 0x5002198a) and 0x50217d43 with 0x6004145e (task 0x5b, at 0x5002246a, D). Returns {init, id_word} (disassembly
// notation and the word), undefined where no such start is; throws for two.
export function touchStart(img, kcb, task, taSt) {
  const { base } = imageBase(img), row = taskRows(img, kcb, 'touchStart').filter((r) => r.entry === task), found = [];
  if (row.length !== 1) throw new Error(`touchStart: ${row.length} static tasks at the touch task's place ${h8(task)}, want one`);
  for (const p of halfLoads(img, null)) {
    if (img[p + 6] !== 0x18 || 0x50000000 + (callAt(img, p + 7)?.to ?? -1) !== taSt) continue;
    const word = u32(img, p + 2), at = word - base;
    if (at < 0 || at + 2 > img.length || (img[at] | img[at + 1] << 8) !== row[0].id) continue;
    const init = [callAt(img, p - 7), callAt(img, p - 5)].find((c, k) => c?.len === 7 - 2 * k);
    if (init) found.push({ init: 0x50000000 + init.to, id_word: word });
  }
  if (found.length > 1) throw new Error(`touchStart: ${found.length} starts of the touch task (${found.map((f) => h8(f.init)).join(', ')}), want one`);
  return found[0];
}

// UI_OUT's start in the boot (fact 'ui_out_start', src/lab/play.mjs H-UIOUTSTART, on the bodies whose MODELS entry
// starts it: ui_out), read at the port's places of E143's CPU 0 kcb (KCB0_E143) and OlyTaSt (OLYTAST_E143): the boot
// calls the module's init, starts its task at once and names the start, `call init; movhu (word),d0; exth d0; call
// OlyTaSt; mov <"UI_OUT">,a0` (E143 0x501e8f31..0x501e8f46, E134 0x50180afd..0x50180b12, D), touchStart's form with the
// name behind it; the word holds the static task's id, whose row (taskRows) has the entry. E143's init 0x5014f4e9 and
// task 0x5014f56c (38), E134's 0x5010cb57 and 0x5010cbda (41, D), E146's 0x5015324a and 0x501532cd, E147's 0x5015a6c7
// and 0x5015a74a (39, X). Returns {init, task} (disassembly notation), undefined where no such start is; throws for
// two, and for a word that names no one static task.
const UI_OUT_NAME = 'UI_OUT';
export const uiOutStart = (img, kcb, taSt) => moduleStart(img, kcb, taSt, 'uiOutStart', UI_OUT_NAME);
function moduleStart(img, kcb, taSt, rule, name) {
  const { base } = imageBase(img);
  const found = findString(img, name, { nul: true }).flatMap((o) => loadsOf(img, base + o)).map((p) => p - PLAY_START_NAME)
    .filter((p) => img[p + PLAY_START_NAME + 1] === 0xdc && bytesAt(img, p, PLAY_START) && 0x50000000 + callAt(img, p + 7).to === taSt);
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`${rule}: ${found.length} starts named ${name} (${found.map((p) => h8(0x50000000 + p)).join(', ')}), want one`);
  const p = found[0], word = u32(img, p + 2), at = word - base, D = h8(0x50000000 + p);
  const init = [callAt(img, p - 7), callAt(img, p - 5)].find((c, k) => c?.len === 7 - 2 * k);
  if (!init) throw new Error(`${rule}: no call before the start ${D}`);
  if (at < 0 || at + 2 > img.length) throw new Error(`${rule}: the id word ${h8(word)} of the start ${D} is not in the image`);
  const id = img[at] | img[at + 1] << 8, rows = taskRows(img, kcb, rule).filter((r) => r.id === id);
  if (rows.length !== 1) throw new Error(`${rule}: ${rows.length} static tasks of the id ${id} at ${h8(word)}, want one`);
  return { init: 0x50000000 + init.to, task: rows[0].entry };
}

// The TG bodies' pressure sensor (fact 'pressure', src/lab/tgsensors.mjs H-PRESSINIT; E129, E132, E145), read at the
// port's places of E143's CPU 0 kcb (KCB0_E143), OlyTaSt (OLYTAST_E143) and the kernel's synchronous send
// (SYNC_SEND_E143):
// - queue: the word that holds the id of the queue PER_PRESSURE (objectNameId) and that the module's start sends
//   command 1 to, `movhu (count),d0; cmp 0,d0; bne; ... movhu (queue),d0; mov 1,d1; exth d0; mov 0,a0; call` the send
//   `; ret` (E145 0x5004ead9..0x5004eb04, E129 0x5004dc8c..0x5004dca8, D). E134, E139 and the E143 and E144 families
//   have a queue of the name and no such send (X, a byte scan of the 19 images): undefined there;
// - start: the function that holds the send, whose first run (the count at 0) sends it (E145 0x5004eabe, E129
//   0x5004dc73, E132 0x5004dc4f, D);
// - get: the record's getter, `cmp 0,a0; bne; mov 1,d0; bra; movhu (R),d0; movhu d0,(a0); movhu (R + 2),d0; movhu
//   d0,(2,a0)`, the last such one within PRESSURE_SPAN bytes before the start (E145 0x5004ea50, E129 0x5004dc0e, D);
//   record: R, whose first halfword is 1 above water;
// - interval: the word of the measurement's interval in ms, which the record's reset sets, `mov 250,d0; movhu
//   d0,(interval)`, one in the same span (E145 0x5004ea38, E129 0x5004dbf7, D);
// - init, task: PER_IN's, the module that runs the sensor's handler, from its start in the boot (moduleStart: E145's
//   init 0x5004b8ba and task 0x5004b9e5, E129's 0x5004bbcc and 0x5004bcdf, D). The init runs the pressure module's.
// Returns {init, task, start, get, queue, record, interval}; throws where the send is found and another part is not.
const PRESSURE_SEND = [0xfc, 0xac, null, null, null, null, 0x85, 0x01, 0x18, 0x90, 0x00], PRESSURE_COUNT = [0xa0, 0x00, 0xc9];
const PRESSURE_GET = [0xb0, 0x00, 0xc9, 0x06, 0x80, 0x01, 0xca, null, 0xfc, 0xac, null, null, null, null, 0xf0, 0x70,
  0xfc, 0xac, null, null, null, null, 0xf8, 0x70, 0x02];
const PRESSURE_INTERVAL = [0x2c, 0xfa, 0x00, 0xfc, 0x83], PRESSURE_SPAN = 0x100;
export function pressureSensor(img, kcb, taSt, send) {
  const rule = 'pressureSensor', { base } = imageBase(img), id = objectNameId(img, 'PER_PRESSURE');
  if (id === null) return undefined;
  const holds = (word) => { const at = word - base; return at >= 0 && at + 2 <= img.length && (img[at] | img[at + 1] << 8) === id; };
  const sends = findBytes(img, PRESSURE_SEND).filter((p) => holds(u32(img, p + 2)) && callAt(img, p + PRESSURE_SEND.length)?.to === send - 0x50000000);
  const counted = sends.filter((p) => Array.from({ length: 0x20 }, (_, k) => p - k).some((q) => bytesAt(img, q, PRESSURE_COUNT)
    && img[q - 6] === 0xfc && img[q - 5] === 0xac && q + 2 + img[q + 3] === p + PRESSURE_SEND.length + callAt(img, p + PRESSURE_SEND.length).len));
  if (!counted.length) return undefined;
  if (counted.length > 1) throw new Error(`${rule}: ${counted.length} starts that send command 1 to PER_PRESSURE (${counted.map((p) => h8(0x50000000 + p)).join(', ')}), want one`);
  const [p] = counted, start = entryOf(img, p, PRESSURE_SPAN);
  if (start === undefined) throw new Error(`${rule}: the send at ${h8(0x50000000 + p)} is in no called function`);
  const near = (pat) => findBytes(img.subarray(start - PRESSURE_SPAN, start), pat).map((q) => start - PRESSURE_SPAN + q);
  const get = near(PRESSURE_GET).at(-1), interval = near(PRESSURE_INTERVAL);
  if (get === undefined || u32(img, get + 18) !== u32(img, get + 10) + 2) throw new Error(`${rule}: no getter of a record before the start ${h8(0x50000000 + start)}`);
  if (interval.length !== 1) throw new Error(`${rule}: ${interval.length} stores of 250 before the start ${h8(0x50000000 + start)}, want one`);
  const perIn = moduleStart(img, kcb, taSt, rule, 'PER_IN');
  if (!perIn) throw new Error(`${rule}: the pressure module and no start named PER_IN in the boot`);
  return { ...perIn, start: 0x50000000 + start, get: 0x50000000 + get, queue: u32(img, p + 2), record: u32(img, get + 10), interval: u32(img, interval[0] + 5) };
}

// The touch task's command queue (fact 'touch_task', src/lab/play.mjs S-TPSEND, and through bin/port.mjs the place of
// E143's touch flag word TP_FLAG_E143 0x6004306c, play.mjs TP_FLAG), read at the port's places of E143's touch task
// (TOUCH_TASK_E143), OlyEvWt (OLYEVWT_E143 0x5002bdd8) and OlyQeRd (OLYQERD_E143): the task's loop waits on its event
// flag, the `movhu (flag),d0` before its first OlyEvWt, and where the bit of the `btst bit,d0` before its first OlyQeRd
// is set it receives a 16-byte message from its queue, the `movhu (queue),d0` before that call, runs the command in
// word 2 and, where word 0 names a reply queue, replies there; with word 0 at 0 it waits again (E143: the flag
// 0x6004306c with mask 11 at 0x501e3ef2, bit 8 at 0x501e4038, the queue 0x600432e8 received at 0x501e4053, word 0
// tested at 0x501e4099, the reply 0x501e40bc; E134: 0x60041710 with mask 9 at 0x50217e68, the queue 0x60041972 at
// 0x50217eb2, its 13 commands through the jump table 0x602424f4, word 0 tested at 0x50217fd8, the reply 0x50217ffa,
// D). The walk from the entry runs straight, calls stepped over, with no return before the receive, which lies
// 0x71..0x230 bytes in, bit 8 on all twelve bodies with a touch task at the port's places (E143, E146, E147, E144,
// E139, E134, E137, E142, E140, E125, E130, E133, X). On E125, E130 and E133 the flag is not the map's place of
// TP_FLAG (E130: 0x60420d54, the map's 0x60420d46, X), so the rule places it. Returns {flag, queue, bit} (the words
// and the bit's mask); throws where the walk meets a return or TOUCH_TASK_SPAN bytes before the receive, or finds no
// wait, load or test before it, or the wait's mask (its `mov imm8,d1`) lacks the bit.
const TOUCH_TASK_SPAN = 0x300;
export function touchQueue(img, task, evWt, qerd) {
  let flag, mask, load, d1, bit;
  for (let p = task - 0x50000000, end = p + TOUCH_TASK_SPAN; p < end && !isRet(img, p);) {
    const c = callAt(img, p), to = c ? 0x50000000 + c.to : null;
    if (to === evWt && flag === undefined) [flag, mask] = [load, d1];
    else if (to === qerd) {
      if (flag === undefined || load === undefined || bit === undefined || !(mask & bit)) {
        throw new Error(`touchQueue: the touch task ${h8(task)} receives at ${h8(0x50000000 + p)} after flag ${flag && h8(flag)} mask ${mask}, queue ${load && h8(load)}, bit ${bit}`);
      }
      return { flag, queue: load, bit };
    } else if (!c && bytesAt(img, p, [0xfc, 0xac])) load = u32(img, p + 2);
    else if (!c && bytesAt(img, p, [0xf8, 0xec])) bit = img[p + 2];
    else if (!c && img[p] === 0x85) d1 = img[p + 1];
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  throw new Error(`touchQueue: the touch task ${h8(task)} runs to no receive within ${TOUCH_TASK_SPAN} bytes`);
}

// The RTOS wrapper OlyTaWu (fact 'rtos.ta_wu', and through bin/port.mjs the place of E143's OLYTAWU_E143 0x5002c6a7,
// src/lab/rtos.mjs RTOS, which the lab hooks while it builds the kernel): the caller of wup_tsk (E143's 0x50016bf0, at
// its place in the build) that opens right after a return with `mov d0,Dn; clr Dm; exth d0` (81..83, 00/04/08/0c, 18:
// the task id kept, the result cleared, the id extended) and then calls it (E143 0x5002c6a7 `mov d0,d2; clr d3`; E144
// 0x5003099b `mov d0,d3; clr d2`, its hand override's place before the rule, D). On failure it logs the id with errlog
// 0x43005005 (E143 0x5002c6da, E144 0x500309c8) or, on E125 and E129, prints it (E125 0x500309df: `mov <format>,a0;
// mov d3,d0; call 0x50002137`, D). wup_tsk has 6 callers on the E143- and E144-family bodies and 13 on the E118
// family; one has this opening on each of the 18 expanded images (X, a byte scan at the port's place of wup_tsk); the
// other opening right after a return and calling it at once is `mov (a0),d0; clr d2; exth d0` (E143 0x51788936, D).
// Returns the entry (disassembly notation); throws unless exactly one.
export function taWu(img, wup) {
  const found = [];
  for (const o of callsTo(img, wup - 0x50000000)) {
    const e = o - 3;
    if (isRet(img, e - 3) && img[e] >= 0x81 && img[e] <= 0x83 && (img[e + 1] & 0xf3) === 0 && img[e + 2] === 0x18) found.push(0x50000000 + e);
  }
  if (found.length !== 1) throw new Error(`taWu: ${found.length} callers of wup_tsk ${h8(wup)} open 'mov d0,Dn; clr Dm; exth d0' after a return (${found.map(h8).join(', ')}), want one`);
  return found[0];
}

// The calls of the RTOS service tsnd_dtq (fact 'rtos.tsnd_sites', src/lab/play.mjs TSND_SITES, the sites the guard on
// blocked sends observes), read at the port's place of E143's tsnd_dtq 0x50016578 (docs/om1-kernel-spec.md, the
// service under OlyQeWr): every call of it, as the call's address (disassembly notation). E143's 11, the lab's list (a
// byte scan, docs/om1-input-spec.md S-DISPQ), are the rule's, and so are the places the ports gave the 11 on E146,
// E147, E144, E139, E134, E137, E142, E140 and E125. E145 has 9: it has no counterpart of the two sends E143 makes at
// 0x5100b7ec and 0x5100b880 (E142's 0x50b887cc and 0x50b88860, with timeout 1000 to the queue in (0x60040e88) from a
// loop that copies a quoted string of up to 128 bytes, D), and its port had placed them on code that calls none; E133,
// E130, E129, E132 and the E118 family have 8 (X, a byte scan of each expanded image at the port's place). Every call
// there is a 7-byte `call`, the form the guard checks.
export function tsndSites(img, tsnd) {
  return callsTo(img, tsnd - 0x50000000).map((p) => 0x50000000 + p);
}

// The settings-DB init's flash save (fact 'store.db_save', and through bin/port.mjs the place of E143's
// DB_SAVE_RETURN_E143 0x503c5537, src/lab/menu.mjs FLASH_SAVE_RETURN, the one return S-FLASHSAVE takes from the DB
// init), read at the port's places of E143's DB init 0x503c5473 (menu.mjs SETTINGS_DB_INIT) and flash save 0x503eee94
// (FLASH_SAVE): the return address of the one call of the flash save among the DB init's instructions from its entry
// to its first ret or retf. E143's init ends with the save (`call 0x503eee94` before `mov a2,d0; ret` at 0x503c5539,
// D); E142's makes it early, after a check (`call 0x502ac7cc; exthu d0; cmp 0,d0; beq`, then `call 0x502ac6bd` at
// 0x5029039c, D), which the map does not pair with E143's. The rule gives the port's place on E147, E144, E146, E139,
// E134, E125 and E137, and E142's 0x502903a3, the save S-FLASHSAVE met there (X, a walk of each at the port's places;
// the other bodies' ports place no DB init or flash save). Returns the return address (disassembly notation); throws
// for no return within DB_INIT_SPAN bytes or not exactly one call of the flash save before it.
const DB_INIT_SPAN = 0x200;
export function dbSave(img, init, save) {
  const saves = [];
  let p = init - 0x50000000;
  for (; p < init - 0x50000000 + DB_INIT_SPAN && !isRet(img, p); p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p);
    if (c && c.to === save - 0x50000000) saves.push(0x50000000 + p + c.len);
  }
  if (!isRet(img, p) || saves.length !== 1) throw new Error(`dbSave: the DB init ${h8(init)} ${isRet(img, p) ? `calls the flash save ${h8(save)} ${saves.length} times` : `has no return within 0x${DB_INIT_SPAN.toString(16)} bytes`}, want once`);
  return saves[0];
}

// The settings stores as S-NVRAM keeps them (fact 'nvram', src/lab/menu.mjs), read at the port's places of E143's
// registry bootstrap 0x50040aeb, store save 0x5003f5dd, NAND write 0x5003d9da, cache flush 0x5004e68a and DB init
// (dbInit; dbSave: its flash save's return). One form each on all 19 expanded images (D, X: test/test_facts.mjs):
// - the bootstrap creates the stores F, B, E, M and a fifth one after another, each `call create` (E143 0x5003f2f9),
//   then setters: format (d0 the halfword at the store's template), mirror(d0 slot, a1 address), template(a1), data(a1)
//   and size(d0); F has one mirror slot, B none (its image is the SCPU window's words), E and M two, the second null.
//   M's and E's {mirror, size}: 256 KiB and 192 KiB on the E143 family, 256 and 64 KiB on the E144 family, 128 and 64
//   KiB on the E118 family (X);
// - B's format is its template's halfword and its size four bytes a word of the SCPU window, whose getter clamps the
//   index and loads the window's address: `cmp N-1,d1; ble; mov N-1,d0; extbu d0; asl2 d0; mov 0x98e000xx,a0; mov
//   (d0,a0),d0; retf` (E143 0x5004e4e0: 14 words from 0x08; E129, E132 and E145 13 from 0x0c; the E118 family 15 from
//   0x04; each ends at 0x3c, D);
// - the save calls the NAND write once, with d1 its op (E143 0x10100, the others 0), and where the function takes a
//   callback a `bra` after that call skips the second branch, whose last call posts the write to the flash task with
//   the same op, the callback at (4,sp) (E143 0x5003d95c, E144 0x5003b841, E134 0x5003ceed); the later E144-family
//   bodies and the E118 family have the first branch alone (post null). It flushes the cache once before it, or not at
//   all (the E118 family: cflush_return null);
// - the replace-info set-up `mov W,a2; mov a2,(P); [mov a2,a1;] mov W+4,d0; mov d0,(Q)` (E143 0x5003e4da, E144
//   0x5003affb): the pointer pair and the page it leaves for a NAND whose M log has no replaced area (its word 0
//   cleared); none on the bodies without that log (replace_info []);
// - restore_saves: whether the DB init saves the stores also when the bootstrap restored them: where it does not, a
//   `bne` or `beq` goes past its flash save to the save's return (E143 0x503c5524, E144 0x502af8f5, E130 0x502acc1f);
//   the E118 family's `beq` goes to the save's call itself, past the reset alone (E118 0x50284826, D);
// - damage_check: whether the flash save calls the damage check, which prints "damage_info uninitialized!" while the
//   boot has not set its flag (E143 0x50003d04, called at 0x504209f5, D): the ten images that hold the text print it in
//   the DB init's save, the nine others not (X).
// Returns {write_op, post, cflush_return, mirrors: {M, E: [address, size]}, b: {format, at, words}, replace_info,
// restore_saves, damage_check}; throws where a part has another form.
const NV_CREATE_SPAN = 0x200, NV_SAVE_SPAN = 0x140;
export function nvramStores(img, { boot, save, write, cflush, dbInit, dbSave: saved }) {
  const rule = 'nvramStores', base = imageBase(img).base, D = (o) => h8(0x50000000 + o);
  // the bootstrap's calls up to the fifth store's creation, with the d0 and a1 each is given
  const calls = [];
  let p = boot - 0x50000000, d0 = null, a1 = null, create = null, made = 0;
  for (const end = p + NV_CREATE_SPAN; p < end && made < 5; p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p), op = img[p], o2 = img[p + 1];
    if (isRet(img, p)) break;
    if (c) {
      create ??= c.to;
      if (c.to === create) made++;
      calls.push({ to: c.to, d0, a1, store: made });
      d0 = a1 = null;
    } else if (op === 0x00) d0 = 0;                                           // clr d0
    else if (op === 0x80) d0 = img[p + 1];                                    // mov imm8,d0
    else if (op === 0xfc && o2 === 0xcc) d0 = u32(img, p + 2);                // mov imm32,d0
    else if (op === 0xfc && o2 === 0xac) d0 = { at: u32(img, p + 2) };        // movhu (abs32),d0
    else if (op === 0x95) a1 = img[p + 1];                                    // mov imm8,a1
    else if (op === 0xfc && o2 === 0xdd) a1 = u32(img, p + 2);                // mov imm32,a1
  }
  if (made !== 5) throw new Error(`${rule}: the registry bootstrap ${h8(boot)} creates ${made} stores within 0x${NV_CREATE_SPAN.toString(16)} bytes, want 5`);
  const [F, B, E, M] = [1, 2, 3, 4].map((k) => calls.filter((c) => c.store === k && c.to !== create));
  const [format, mirror, template, data, size] = E.length === 6 ? [E[0].to, E[1].to, E[3].to, E[4].to, E[5].to] : [];
  const store = (name, s, slots) => {
    const form = [format, ...slots.map(() => mirror), template, data, size], z = s.at(-1);
    if (E.length !== 6 || s.length !== form.length || s.some((c, k) => c.to !== form[k]) || s[0].d0?.at === undefined || s[0].d0.at !== s.at(-3).a1 ||
        !Number.isInteger(z.d0) || slots.some((n, k) => s[k + 1].d0 !== k || (n ? !(s[k + 1].a1 > 0xff) : s[k + 1].a1 !== 0))) {
      throw new Error(`${rule}: the registry bootstrap ${h8(boot)} sets store ${name} up by ${s.map((c) => `${D(c.to)}(${typeof c.d0 === 'number' ? h8(c.d0) : c.d0 ? `(${h8(c.d0.at)})` : '-'}, ${c.a1 === null ? '-' : h8(c.a1)})`).join(' ')}, not in E143's form`);
    }
    const f = s[0].d0.at - base;
    if (f < 0 || f + 2 > img.length) throw new Error(`${rule}: store ${name}'s format word ${h8(s[0].d0.at)} lies outside the image`);
    return { format: img[f] | img[f + 1] << 8, mirror: slots.length ? s[1].a1 : null, size: z.d0 };
  };
  store('F', F, [true]);
  const b = store('B', B, []), e = store('E', E, [true, false]), m = store('M', M, [true, false]);
  // B's words
  const getters = [];
  for (let q = img.indexOf(0xa5); q >= 0; q = img.indexOf(0xa5, q + 1)) {
    if (bytesAt(img, q, [0xa5, null, 0xc3, 0x04, 0x80, img[q + 1], 0x14, 0x54, 0xfc, 0xdc, null, 0x00, 0xe0, 0x98, 0xf3, 0x00, 0xde])) getters.push([img[q + 10], img[q + 1] + 1, q]);
  }
  if (getters.length !== 1 || getters[0][1] * 4 !== b.size) throw new Error(`${rule}: ${getters.length} getters of the SCPU window's backed-up words (${getters.map(([o, n, q]) => `${n} from 0x${o.toString(16)} at ${D(q)}`).join(', ')}), want one of store B's ${b.size} bytes`);
  // the save, to its last return (the first two are its refusal's and its unchanged store's)
  const w = write - 0x50000000, sites = [], flushes = [];
  let d1 = null, last = null, post = null;
  for (let q = save - 0x50000000, end = q + NV_SAVE_SPAN; q < end; q += insnLength(img[q], img[q + 1])) {
    const c = callAt(img, q);
    if (c) {
      last = { to: c.to, d1, at: q, next: q + c.len };
      d1 = null;
      if (c.to === w) sites.push(last);
      if (cflush !== null && c.to === cflush - 0x50000000) flushes.push(0x50000000 + last.next);
    } else if (img[q] === 0x04) d1 = 0;                                       // clr d1
    else if (img[q] === 0xfc && img[q + 1] === 0xcd) d1 = u32(img, q + 2);    // mov imm32,d1
    if (sites.length && isRet(img, q)) break;
    if (sites.length === 1 && img[sites[0].next] === 0xca) {                  // the bra over the post's branch
      const to = sites[0].next + (img[sites[0].next + 1] << 24 >> 24);
      if (q + insnLength(img[q], img[q + 1]) === to && last !== sites[0] && last.next === to) post = last;
    }
  }
  const branch = sites.length === 1 && img[sites[0].next] === 0xca;
  if (sites.length !== 1 || !Number.isInteger(sites[0].d1) || flushes.length > 1 || (branch ? post === null || post.d1 !== sites[0].d1 : !bytesAt(img, sites[0].next, [0x1c]))) {
    throw new Error(`${rule}: the store save ${h8(save)} calls the NAND write ${h8(write)} at ${sites.map((s) => `${D(s.at)} (d1 ${s.d1})`).join(', ') || 'no place'}, its other branch ${post ? `${D(post.to)} (d1 ${post.d1})` : 'none'}, the cache flush ${flushes.length} times: not in E143's form`);
  }
  // the replace-info words
  const info = [];
  for (let q = img.indexOf(0xfc); q >= 0; q = img.indexOf(0xfc, q + 1)) {
    if (img[q + 1] !== 0xde || img[q + 6] !== 0xfc || img[q + 7] !== 0x88) continue;
    const W = u32(img, q + 2), n = img[q + 12] === 0xfc ? q + 12 : q + 13;
    if (img[n] === 0xfc && img[n + 1] === 0xcc && u32(img, n + 2) === ((W + 4) >>> 0) && img[n + 6] === 0xfc && img[n + 7] === 0x81) info.push([[u32(img, q + 8), W], [u32(img, n + 8), (W + 4) >>> 0], [W, 0]]);
  }
  if (info.length > 1) throw new Error(`${rule}: ${info.length} set-ups of the replace-info words, want one or none`);
  // the DB init's branch past its flash save
  let skips = 0;
  for (let q = dbInit - 0x50000000; q < saved - 0x50000000; q += insnLength(img[q], img[q + 1])) if ((img[q] === 0xc9 || img[q] === 0xc8) && q + (img[q + 1] << 24 >> 24) === saved - 0x50000000) skips++;
  return {
    write_op: sites[0].d1, post: post ? 0x50000000 + post.to : null, cflush_return: flushes[0] ?? null,
    mirrors: { M: [m.mirror, m.size], E: [e.mirror, e.size] }, b: { format: b.format, at: getters[0][0], words: getters[0][1] },
    replace_info: info[0] ?? [], restore_saves: skips === 0, damage_check: hasString(img, 'damage_info uninitialized!'),
  };
}

// The application's flash saves besides the DB init's (fact 'store.app_saves', src/lab/menu.mjs S-FLASHSAVE), read at
// the port's place of E143's flash save 0x503eee94 (FLASH_SAVE): the return addresses of its calls that a trace call
// follows at once, `mov imm32,a0; mov -1,d1; call T` (fc dc imm32, 85 ff, dd). E144's power-on sequence saves the
// store so (the call at 0x508766e1, then the trace record 0x602f2270 through 0x508fdb51, D; its hand
// flash_save_returns before the rule), E139's (0x50831121, D) and E142's (0x50789498 and 0x50789958, record
// 0x602cc6d8 through 0x50808c4f, D; S-FLASHSAVE met their returns 0x5078949f and 0x5078995f in the application's
// start, X). The flash save has 14 to 18 callers on the 18 expanded images; 3 of them are followed so on E143, E147,
// E146, E144, E139 and E134 and 5 on the other twelve, each body's with one record and one T (X, a byte scan at the
// port's places); the others, the DB init's among them, are followed by no trace call. Returns the return addresses
// (disassembly notation), in image order; throws where the followers' records or trace functions differ.
export function appSaves(img, save) {
  const out = [], traces = new Set();
  for (const c of callsWhere(img, (to) => to === save - 0x50000000)) {
    const t = c.at + c.len;
    if (img[t] !== 0xfc || img[t + 1] !== 0xdc || img[t + 6] !== 0x85 || img[t + 7] !== 0xff || callAt(img, t + 8)?.len !== 7) continue;
    out.push(0x50000000 + t);
    traces.add(`${h8(u32(img, t + 2))} ${h8(0x50000000 + callAt(img, t + 8).to)}`);
  }
  if (traces.size > 1) throw new Error(`appSaves: the flash save ${h8(save)}'s calls are followed by the trace calls ${[...traces].join(', ')}, want one record and function`);
  return out;
}

// The dial-table select (fact 'dial', src/lab/menu.mjs dial_init): the function that indexes the board table of
// {dial-id table, channel-config table} pairs by the core byte and stores the selected id table's address. It opens
// with the core-id getter, `call getter,[],0`, optionally keeps the byte (`movbu d0,(abs32)`), then `extbu d0; asl
// 3,d0`, names the board table in an imm32 (`mov imm32,a0`, `add imm32,a0` or `add imm32,d0`) and stores the word it
// loads, `mov Dn,(abs32)`, before any call or return. E143's 0x5014b7c7 also clears the dial slots after the store (D);
// E139 folds the select into its encoder init 0x5010f9a1 (store at 0x5010f9bc, D), whose rest writes the encoder's
// registers (0x50113c2b: mov d0,(0x9bd00000), which stops the lab, X), and its slot clear 0x5010f984 is a function of
// its own; E143's other opening of this shape, the encoder init 0x5014b7fd, reads the table's second word and stores
// nothing (D). The select is found once on E143, E146, E147, E144, E139, E137, E142, E140, E145, E133, E130, E129 and
// E132 (X, a byte scan of each expanded image; on each but E139 it is the function the map pairs with E143's dial init,
// and its pointer is the map's wherever the map places one); E125 (whose dial init 0x500fec8d searches a byte-pair
// table instead, D), E134 and the E118 family have none (X; dialStore reads E134's and E125's). Returns {select,
// select_end, table_ptr, table0}: the select's entry (disassembly notation; the opening must follow a ret or retf), the
// offset from it of the instruction after the store, the pointer it stores, and board 0's id table, the board table's
// first word (in the image); undefined where no opening indexes a table. Throws for two selects.
const DIAL_INDEX = [0x14, 0xf8, 0xc0, 0x03], DIAL_WALK = 6;
export function dialSelect(img) {
  const { base } = imageBase(img), found = [];
  for (let o = img.indexOf(0xdd); o >= 0 && o + 32 < img.length; o = img.indexOf(0xdd, o + 1)) {
    if (img[o + 5] !== 0 || img[o + 6] !== 0) continue;
    let q = o + 7;
    if (img[q] === 0xfc && img[q + 1] === 0x82) q += 6;
    if (!bytesAt(img, q, DIAL_INDEX)) continue;
    let table = null, store = null;
    for (let k = 0, p = q + DIAL_INDEX.length; k < DIAL_WALK; k++) {
      const op = img[p], o2 = img[p + 1];
      if (callAt(img, p) || isRet(img, p)) break;
      if (op === 0xfc && (o2 === 0xdc || o2 === 0xd0 || o2 === 0xc0)) table = u32(img, p + 2);
      if (op === 0xfc && (o2 & 0xf3) === 0x81) { store = { ptr: u32(img, p + 2), end: p + 6 }; break; }
      p += insnLength(op, o2);
    }
    if (table !== null && store !== null) found.push({ o, table, ...store });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`dialSelect: table selects at ${found.map((f) => h8(0x50000000 + f.o)).join(', ')}, want one`);
  const [{ o, table, ptr, end }] = found;
  const at = table - base, table0 = at >= 0 && at + 4 <= img.length ? u32(img, at) : null;
  if (!isRet(img, o - 3) || table0 === null || table0 < base || table0 >= base + img.length) {
    throw new Error(`dialSelect: the select at ${h8(0x50000000 + o)} follows no return or its board table ${h8(table)} holds no image address`);
  }
  return { select: 0x50000000 + o, select_end: end - o, table_ptr: ptr, table0 };
}

// The dial-table select of the forms dialSelect does not read (fact 'dial' where it reads none, and through
// bin/port.mjs the place of E143's DIAL_INIT_E143, src/lab/menu.mjs DIAL_INIT), found by its store to
// the port's place of E143's dial table pointer DIAL_TABLE_PTR_E143 (src/lab/menu.mjs DIAL_TABLE_PTR): a function that
// opens as dialSelect's, `call getter,[],0`, after a ret or retf, and runs to a `mov Dn,(ptr)` within DIAL_STORE_SPAN
// bytes. Its board index is either the core byte itself, `extbu d0; asl2 d0`, a board table of one word per board
// (E134's 0x501092da: `mov 0x601bcbac,a0; mov (d0,a0),d1; clr d2; mov d1,(0xa28b9ec8)`, D; E134 has two other board
// selects of this opening, 0x5005a860 and 0x5010947e, which store elsewhere, D, so dialSelect's byte scan cannot take
// the form), or a byte the select looks up, DIAL_SEARCH: it clears an index word, walks N {board byte, index} pairs
// for the core byte and keeps the matching pair's index, then indexes a word table by it (E125's 0x500fec8d: 16 pairs
// at 0x601c521a, every one with index 0; `mov 0x61f8c914,a0; asl2 d0; mov (d0,a0),d1` into 0xa2764308, the table in
// its preloaded data, D). After the index, the walk takes the `mov imm32,a0` before the indexed load `mov (d0,a0),Dn`
// and the store of that Dn, within DIAL_WALK instructions and before any call or return. On both bodies the select is
// the dial init itself (E143's 0x5014b7c7: E134 0x501092da, E125 0x500fec8d, D) and board 0's id table holds
// slot id and index pairs as E143's 0x60223dbc does (E134 0x601bcb8c, E125 0x601c523c: 0x2032105, 0; 0x2032104, 1, D).
// Returns {select, select_end, table_ptr, table0, init} as dialSelect does plus init (the dial init entry, equal to
// select here; dialSelect omits init because E139 folds its select into its encoder init, not its dial init; table0 the
// word board 0 selects; img must hold the preloaded data, as bin/port.mjs's run-time image does), or undefined where no
// store has such an opening or its select has dialSelect's form (`asl 3,d0`, read there). Throws for two selects, or a
// table0 outside the image.
const DIAL_STORE_SPAN = 0x60;
const DIAL_SEARCH = [0x04, 0xfc, 0x85, null, null, null, null, 0x08, 0x14, 0xdb, 0x1d, 0xe5, 0xf1, 0xe4, 0xfc, 0xd0, null, null, null, null,
  0xf0, 0x44, 0xa1, 0xc9, 0x0d, 0xf8, 0x40, 0x01, 0xfc, 0x81, null, null, null, null, 0xca, 0x08, 0x48, 0x89, 0x1e, 0xaa, null, 0xd0,
  0xfc, 0xa4, null, null, null, null];
function dialOpening(img, base, e) {
  if (img[e] !== 0xdd || img[e + 5] !== 0 || img[e + 6] !== 0 || !isRet(img, e - 3)) return null;
  let q = e + 7;
  if (img[q] === 0xfc && img[q + 1] === 0x82) q += 6;
  if (bytesAt(img, q, DIAL_INDEX)) return { form: 'dialSelect' };
  if (img[q] === 0x14 && img[q + 1] === 0x54) return { p: q + 2, index: 0, scale: 4 };
  const index = u32(img, q + 3);
  if (!bytesAt(img, q, DIAL_SEARCH) || u32(img, q + 30) !== index || u32(img, q + 44) !== index) return null;
  const pairs = u32(img, q + 16) - base, pair = [...Array(img[q + 40]).keys()].find((k) => img[pairs + 2 * k] === 0);
  return { p: q + DIAL_SEARCH.length, index: pair === undefined ? 0 : img[pairs + 2 * pair + 1], scale: 1 };
}
export function dialStore(img, ptr) {
  const { base } = imageBase(img), found = new Map(), b = [ptr & 0xff, ptr >>> 8 & 0xff, ptr >>> 16 & 0xff, ptr >>> 24];
  for (let s = img.indexOf(b[0], 2); s >= 0; s = img.indexOf(b[0], s + 1)) {
    if (!bytesAt(img, s, b) || img[s - 2] !== 0xfc || (img[s - 1] & 0xf3) !== 0x81) continue;
    for (let e = s - 2 - 7; e >= s - 2 - DIAL_STORE_SPAN; e--) {
      const op = dialOpening(img, base, e);
      if (!op || !runsTo(img, e, s - 2)) continue;
      if (op.form === 'dialSelect') return undefined;
      let { p, scale } = op, a0 = null, load = null;
      for (let k = 0; k < DIAL_WALK && p < s - 2 && !callAt(img, p) && !isRet(img, p); k++) {
        if (img[p] === 0x54) scale *= 4;
        if (img[p] === 0xfc && img[p + 1] === 0xdc) a0 = u32(img, p + 2);
        if (img[p] === 0xf3 && (img[p + 1] & 0xcf) === 0 && a0 !== null) load = { table: a0, reg: img[p + 1] >> 4 & 3 };
        p += insnLength(img[p], img[p + 1]);
      }
      if (p !== s - 2 || load === null || load.reg !== (img[s - 1] >> 2 & 3)) continue;
      const at = load.table + scale * op.index - base, table0 = at >= 0 && at + 4 <= img.length ? u32(img, at) : null;
      if (table0 === null || table0 < base || table0 >= base + img.length) {
        throw new Error(`dialStore: the select at ${h8(0x50000000 + e)} indexes ${h8(load.table)}, whose board-0 word is not an image address`);
      }
      found.set(e, { select: 0x50000000 + e, select_end: s + 4 - e, table_ptr: ptr, table0, init: 0x50000000 + e });
      break;
    }
  }
  if (found.size > 1) throw new Error(`dialStore: table selects at ${[...found.keys()].map((e) => h8(0x50000000 + e)).join(', ')} store ${h8(ptr)}, want one`);
  return found.values().next().value;
}

// The dial slots (src/lab/play.mjs apply_uiin_layout, H-DIALSTEP; docs/hle-gaps/4.7.md 4.7.42, 4.7.57): the lookup that
// the counter writer (E143's 0x5014bae6), UI_IN's count getter (0x5014ba1c) and its position getter (0x5014ba93) call
// with a dial code walks N rows {u32 code, u8 channel, ...} of the dial table and returns the index of the row whose
// code it is, 255 for none; the callers take the slot of that index (dialCounters below). E143's 0x5014bb88: `mov
// d0,d3; clr d0; clr d2; mov (ptr),a0; setlb; extbu d0; asl 3,d0; mov (d0,a0),d1; cmp d3,d1; bne; mov d2,d0; bra; inc
// d2; mov d2,d0; extbu d2; cmp N,d2; llt; mov 255,d0` (D): rows of 8 bytes from the pointer the dial-table select
// stored (fact 'dial' table_ptr). So a dial's slot is its row's index, not its channel byte (E148's rows: sub index 0
// channel 1, main index 1 channel 2, D). Three parts differ by body (D): the row's size, `asl 3` or, on the E118
// family, `udfu01 36,d0` (a multiply; rows of 36 bytes); the table, through the pointer or, on E118 and E120, which
// keep no pointer (table_ptr null), `mov table0,a0`; the loop's end, `llt` or, on the E118 family and E125, `lcs`.
// Found by these bytes with the body's pointer or table, once on each of E143 (N 4), E146 (4), E147 (2), E144 (3), E148
// (2), E139 (4), E134 (0x50109139, 4), E137 (3), E142, E140, E130 (2), E145, E133, E129, E132 (1), E125 (0x500ff568,
// 4), E118 (0x50166503, 5), E122 (0x50177987, 2) and E120 (0x5015dd8e, 2) (X, a byte scan of each expanded image).
// Returns {lookup, rows: [{code, channel}]}: the lookup (disassembly notation) and the first N rows of table0, the
// table the body's board selects (img the run-time image), or undefined where no lookup reads the pointer or the table.
// Throws for two lookups.
const DIAL_LOOKUP = [0x83, 0x00, 0x08, 0xfc, null, null, null, null, null, 0xdb, 0x14], DIAL_LOOKUP_TAIL = [0xf3, 0x10, 0xad, 0xc9, 0x05,
  0x88, 0xca, 0x0b, 0x48, 0x88, 0x16, 0xaa, null, null, 0x2c, 0xff, 0x00];
export function dialRows(img, ptr, table0) {
  if (!(Number.isInteger(ptr) || ptr === null) || !Number.isInteger(table0)) return undefined;
  const { base } = imageBase(img), found = [];
  const want = DIAL_LOOKUP.map((x, i) => (i === 4 ? (ptr === null ? 0xdc : 0xa0) : i >= 5 && i < 9 ? ((ptr ?? table0) >>> 8 * (i - 5)) & 0xff : x));
  for (let o = img.indexOf(0x83); o >= 0 && o + 32 <= img.length; o = img.indexOf(0x83, o + 1)) {
    if (!bytesAt(img, o, want)) continue;
    const scale = dialScale(img, o + want.length), t = o + want.length + (scale?.len ?? 0);
    if (scale && bytesAt(img, t, DIAL_LOOKUP_TAIL) && [0xd0, 0xd4].includes(img[t + 13])) found.push({ o, size: scale.by, n: img[t + 12] });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`dialRows: dial lookups of ${h8(ptr ?? table0)} at ${found.map((f) => h8(0x50000000 + f.o)).join(', ')}, want one`);
  const [{ o, size, n }] = found, at = table0 - base;
  if (at < 0 || at + size * n > img.length) throw new Error(`dialRows: the dial table ${h8(table0)} (${n} rows) is not in the image`);
  return { lookup: 0x50000000 + o, rows: [...Array(n).keys()].map((k) => ({ code: u32(img, at + size * k), channel: img[at + size * k + 4] })) };
}

// The dial slots' counter words (src/lab/play.mjs dial_input, src/lab/nav.mjs dial; docs/hle-gaps/4.7.md 4.7.57), from
// the counter writer (E143's 0x5014bae6(dial code, count)): it calls the lookup above (`mov d1,d3; call lookup; movbu
// d0,(4,sp); mov d3,d0; exth d0; cmp 0,d0; blt`), and each of its two arms, a count of 0 or more and one below 0, takes
// the slot's address as base + stride x index and adds the count to the u16 at the slot's `up` or `down` (D). The
// stride is 16 (`asl 4`), the words at +8 and +10, on 15 bodies; 28 (`udfu01 28`) with the words at +20 and +22 on E125
// (0x500ff2b1), E118 (0x501660ff), E122 (0x50177583) and E120 (0x5015d98a), whose slots hold 12 bytes more in front of
// them (D). An arm names the word before the scale (`mov 8,a1`: E143) or after the base (`mov 8,a0`, with no position
// kept: E146, E147, E144, E148, E145), read either way. Returns {writer, base, stride, up, down} (writer in disassembly
// notation), or undefined where no writer of this opening calls the lookup. Throws for two writers, an arm that is not
// scale, base and word once each before its load, or arms of two slots.
const DIAL_WRITER = [0x87, 0xcd, null, null, 0xc0, 0x08, 0xf8, 0x92, 0x04, 0x8c, 0x18, 0xa0, 0x00, 0xc0, null, 0xf8, 0xb8, 0x04];
const DIAL_ARM = 9;
function dialArm(img, p, what) {
  const got = { stride: [], base: [], word: [] };
  for (let k = 0; k < DIAL_ARM && !(img[p] === 0xf0 && (img[p + 1] & 0xfe) === 0x64); k++) {      // to `movhu (a0 / a1),d1`
    const op = img[p], o2 = img[p + 1], scale = dialScale(img, p);
    if (scale) got.stride.push(scale.by);
    if (op === 0xfc && [0xc0, 0xc1, 0xd0, 0xd1].includes(o2)) got.base.push(u32(img, p + 2));      // add imm32,Dn / An
    if (op === 0x90 || op === 0x95) got.word.push(o2);                                              // mov imm8,a0 / a1
    p += insnLength(op, o2);
  }
  if (img[p] !== 0xf0 || Object.values(got).some((x) => x.length !== 1)) throw new Error(`dialCounters: ${what} is not one scale, base and word: ${JSON.stringify(got)}`);
  return { stride: got.stride[0], base: got.base[0], word: got.word[0] };
}
export function dialCounters(img, lookup) {
  const found = [];
  for (let o = img.indexOf(0x87); o >= 0 && o + DIAL_WRITER.length <= img.length; o = img.indexOf(0x87, o + 1)) {
    if (bytesAt(img, o, DIAL_WRITER) && callAt(img, o + 1)?.to === lookup - 0x50000000) found.push(o);
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`dialCounters: counter writers calling ${h8(lookup)} at ${found.map((o) => h8(0x50000000 + o)).join(', ')}, want one`);
  const [o] = found, writer = 0x50000000 + o, neg = o + 13 + img[o + 14];
  const up = dialArm(img, o + DIAL_WRITER.length, `${h8(writer)}'s arm of a count from 0`), down = dialArm(img, neg, `${h8(writer)}'s arm of a count below 0`);
  if (up.stride !== down.stride || up.base !== down.base) throw new Error(`dialCounters: the arms of ${h8(writer)} name two slots: ${JSON.stringify([up, down])}`);
  return { writer, base: up.base, stride: up.stride, up: up.word, down: down.word };
}

// Where UI_IN's dial step posts a dial's code (src/lab/play.mjs uiin_codes' observer; docs/hle-gaps/4.7.md 4.7.57): the
// return address of its call of UI_IN's external post (E143's 0x50025095, `post`), E143's 0x5014bc0c in
// 0x5014bbcf(code, kind), called from the callback 0x5014bbb0 with the code's low half or'ed with 0x02030000 (D). The
// step lies after the lookup on 15 bodies, its return 119 to 161 bytes on, and between the writer and the lookup on
// E125 (0x500ff399), E118 (0x50166294), E122 (0x50177718) and E120 (0x5015db1f), D; the map places E143's return 8
// bytes early or not at all on 12 of them. It is the one call of `post` from the writer to DIAL_STEP_SPAN bytes past
// the lookup; the next one, the post of UI_IN's sink, is 1300 bytes on or more (X, a scan of each image). Throws for
// none or two.
const DIAL_STEP_SPAN = 0x100;
export function dialPost(img, { writer, lookup }, post) {
  const at = [];
  for (let o = writer - 0x50000000; o < lookup - 0x50000000 + DIAL_STEP_SPAN; o++) {
    const c = callAt(img, o);
    if (c?.to === post - 0x50000000) at.push(0x50000000 + o + c.len);
  }
  if (at.length !== 1) throw new Error(`dialPost: ${at.length} calls of ${h8(post)} between the counter writer ${h8(writer)} and the lookup ${h8(lookup)} + 0x${DIAL_STEP_SPAN.toString(16)}, want one`);
  return at[0];
}

// MODE_LV_STATE's setting id (src/lab/play.mjs H-LVSTATE; docs/model-survey.md finding 180), read where the application's
// getOutputDisplay (E143's 0x5104fd44 by the port) asks for it: its last question before the TFT is `mov ID,d0; call the
// setting getter; cmp 0,d0; bne; call isRecording; ...; mov 3,Dn`, 3 being LEGACY_SCP (E143 0x5104ff6f, ID 452; E118
// 0x50b6cfa0.., 453; D). ID is the only 16-bit number the function loads into d0 there: the other settings it asks for
// (42) are 8-bit loads or answer another output (E140's 305). Returns the id, or null where the function has no such
// question (E130, E133, E140, E142: it never answers LEGACY_SCP); throws on two.
const LV_STATE_SPAN = 0x2a0, MOV_3 = [0x80, 0x85, 0x8a, 0x8f];
export function lvStateSetting(img, outputDisplay) {
  const o = outputDisplay - 0x50000000, ids = [];
  for (let p = o; p < o + LV_STATE_SPAN; p++) {
    const get = img[p] === 0x2c ? callAt(img, p + 3) : null, q = get ? p + 3 + get.len : 0;
    if (!get || !bytesAt(img, q, [0xa0, 0x00, 0xc9])) continue;
    const rec = callAt(img, q + 4), r = rec ? q + 4 + rec.len : 0;
    if (rec && [...Array(8).keys()].some((k) => MOV_3.includes(img[r + k]) && img[r + k + 1] === 3)) ids.push(img[p + 1] | img[p + 2] << 8);
  }
  if (ids.length > 1) throw new Error(`lvStateSetting: ${ids.length} settings asked before LEGACY_SCP in ${h8(outputDisplay)} (${ids.join(', ')}), want one`);
  return ids.length ? ids[0] : null;
}

// The monitor positions (the codes of MONITOR_POSITION) at which getOutputDisplay's eye sensor branches refuse the EVF
// (src/lab/play.mjs A-MONPINS-2; docs/model-survey.md finding 180): the function's one callee that starts with a list of
// `cmp N,Dn; beq` and a last `cmp N,Dn; bne` past `clr`, 1 being its answer for every other position. E143 0x510517a1:
// 4, 6 and, by a setting, 3; E118 0x50b6e311: 4, 3; E122 0x50b776c0: 4, 3, 2; E140 0x50ca9f49: 2, 3 (D). Position 2 is
// refused on the bodies whose monitor tilts (E120, E122, E130, E133, E140, E142): there it is the monitor lifted.
// Returns the codes, sorted; throws unless exactly one callee has the form
const OUTPUT_SPAN = 0x2a0;
export function evfRefused(img, outputDisplay) {
  const o = outputDisplay - 0x50000000, found = new Map();
  for (let p = o; p < o + OUTPUT_SPAN; p++) {
    const c = callAt(img, p);
    if (!c || found.has(c.to) || !(c.to >= 0 && c.to + 24 < img.length)) continue;
    let t = bytesAt(img, c.to, [0x81, 0x80, 0x01]) ? c.to + 3 : bytesAt(img, c.to, [0x8a, 0x01]) ? c.to + 2 : -1;
    if (t < 0) continue;
    const codes = [];
    for (; (img[t] === 0xa0 || img[t] === 0xa5) && img[t + 2] === 0xc8; t += 4) codes.push(img[t + 1]);
    if (!codes.length || !(img[t] === 0xa0 || img[t] === 0xa5) || img[t + 2] !== 0xc9) continue;
    found.set(c.to, [...codes, img[t + 1]].sort());
  }
  if (found.size !== 1) throw new Error(`evfRefused: ${found.size} position checks called from ${h8(outputDisplay)}, want one`);
  return [...found.values()][0];
}

// The word of the output the application has fixed (0 none), which getOutputDisplay returns before its eye sensor
// branches (src/lab/camapp.mjs S-OUTDISP; docs/model-survey.md finding 180): of its callees that only load a word
// (`mov (abs32),d0; retf [],0`), the one whose value it keeps, not 0, as its answer: `mov d0,Dn` before the test for 0
// or right after it. E143 0x510501bf (0x62b2e0a4), E144 0x50cdcf70 (0x621b93c4), written 2 (the TFT) at MENU by
// 0x50d06896 (D). Returns the word's address; throws unless exactly one call has the form
const LOADS_WORD = [0xde, 0x00], keepsD0 = (b) => b >= 0x81 && b <= 0x83;
export function fixedOutput(img, outputDisplay) {
  const o = outputDisplay - 0x50000000, words = new Set();
  for (let p = o; p < o + OUTPUT_SPAN; p++) {
    const c = callAt(img, p);
    if (!c || !(c.to >= 0 && c.to + 8 < img.length) || !bytesAt(img, c.to, [0xfc, 0xa4]) || !bytesAt(img, c.to + 6, LOADS_WORD)) continue;
    const q = p + c.len, before = keepsD0(img[q]), t = before ? q + 1 : q;
    if (!(img[t] === 0xa0 || (before && [0xa5, 0xaa, 0xaf].includes(img[t]))) || img[t + 1] !== 0 || img[t + 2] !== 0xc8) continue;
    if (before || keepsD0(img[t + 4])) words.add((img[c.to + 2] | img[c.to + 3] << 8 | img[c.to + 4] << 16 | img[c.to + 5] << 24) >>> 0);
  }
  if (words.size !== 1) throw new Error(`fixedOutput: ${words.size} fixed outputs read in ${h8(outputDisplay)}, want one`);
  return [...words][0];
}

// The id of the HLS request ChangeOutline sends for its output device (E143's TRA 588; src/lab/camapp.mjs S-TRAACK),
// from the return of its first module-9 read (E143 0x50abcfd7, fact app.module9_outline): the one callee in the rest of
// the function that builds a request with the device at +32, `mov ID,d0; movhu d0,(4,a0); mov d2,(32,a0)` (E143
// 0x50abf14d; E122 0x5069d053, 12963; D). Throws unless there is exactly one
const OUTLINE_SPAN = 0x200, REQUEST_SPAN = 0x20;
export function outputDeviceRequest(img, outline) {
  const o = outline - 0x50000000, ids = new Map();
  for (let p = o; p < o + OUTLINE_SPAN; p++) {
    const c = callAt(img, p);
    if (!c || !(c.to >= 0 && c.to + 64 < img.length)) continue;
    for (let q = c.to; q < c.to + REQUEST_SPAN; q++) {
      if (img[q] === 0x2c && bytesAt(img, q + 3, [0xf8, 0x70, 0x04, 0xf8, 0x18, 0x20])) ids.set(c.to, img[q + 1] | img[q + 2] << 8);
    }
  }
  if (ids.size !== 1) throw new Error(`outputDeviceRequest: ${ids.size} device requests built after ${h8(outline)}, want one`);
  return [...ids.values()][0];
}

// The dial encoder's init (fact 'encoder' and board encoder: src/lab/encoder.mjs H-ENCINIT, src/dev/encoder.mjs;
// docs/hle-gaps/4.7.md 4.7.41, docs/model-survey.md findings 182 and 194). The rule (D, each image):
// - the driver's init, ENC_DRIVER: clears its in-use byte and its four callback words and attaches the block's IRQ, `mov
//   irq,d0; mov level,d1; mov isr,a0; call ATTACH` (E143 0x50059ec1: 318; E144 0x501126ca: 165; E122 0x5017c1c5: 116).
//   Once on every image but E134's, which has none and names no word of the block (X, a scan of the 19 images): its
//   dials hang on the sub-CPU (I);
// - its one caller is the encoder init. Two forms with 16-byte slots (D): E143's (0x5014b7fd; E146, E147, E144 0x5010f10d, E148 0x5010f849,
//   E137 0x500fea7f, E142 0x500f614b, E140 0x500f618b, E145 0x50108627) takes the channels' configuration records of the
//   core byte, ENC_RECORDS; the other (E133 0x500f3b11, E130 0x500faa9e, E129 0x500f52bd, E132 0x500f5260) also stores
//   the dial table's pointer, ENC_SELECT: there it is the dial-table select itself (dialSelect above), which the lab's
//   start runs as the dial init (src/lab/menu.mjs dial_init). Both call the driver's init and the ring's clear, then for
//   each of `count` slots, ENC_SLOTS: clear it, take the channel from the slot's row of the dial table (byte +4), attach
//   the encoder reader as its callback, write its configuration, enable it and keep the position at the slot's +6. A call
//   is `call d16` or `call d32` (E143's driver is far from its init, the others' are near);
// - the position read the init calls, ENC_READ: the counters at the block's +0x38 and, for channels 2 and 3, +0xb8;
// - the init's one caller is the boot's step, `call START; call INIT; ret [],4`, START UI_IN's start stage;
// - a third form, with 28-byte slots and in two parts: encoderInit28 below (E125, E118, E122, E120).
// Returns {step, start, init, selects (whether the init is the dial-table select), count, slots, table, callback, driver,
// in_use, callbacks, base, irq, level, isr, register}: code in disassembly notation, but callback and isr, the pointers
// the image holds (run-time); the third form's more there. Or {refused: why} on a body of another form (D;
// docs/model-survey.md finding 182): E134 (no driver); E139, whose init 0x5010f9a1 sets up row 0 alone (`cmp 1,a2` at
// 0x5010fa4c) and asks the sub-CPU (command 0x21) for the other dials' counts. Throws for two driver inits
export const ENCODER_E143 = { step: 0x5014B729, start: 0x5014BFC6, init: 0x5014B7FD, selects: false, count: 4, slots: 0xA32DAAB4,
  table: 0xA32DAAB0, callback: 0x6016CD80, driver: 0x50059EC1, in_use: 0xA32C64EC, callbacks: 0x62965114, base: 0x9BA80000,
  irq: 318, level: 5, isr: 0x6007B041, register: 0x50053F76 };
const W = (name) => ({ w: name }), B = (name) => ({ b: name }), CALL = (name) => ({ call: name });
// the instructions of `form` at p: bytes (null: any), W a u32, B a byte, CALL a call's target (as an offset); {end, at:
// the values by name}, or null. A name met twice must hold one value
function formAt(img, p, form) {
  const at = {};
  for (const x of form) {
    if (x === null || typeof x === 'number') { if (x !== null && img[p] !== x) return null; p += 1; continue; }
    const c = x.call !== undefined ? callAt(img, p) : null, name = x.w ?? x.b ?? x.call;
    if (x.call !== undefined && c === null) return null;
    const v = c !== null ? c.to : x.w !== undefined ? u32(img, p) : img[p];
    if (Object.hasOwn(at, name) && at[name] !== v) return null;
    at[name] = v;
    p += c !== null ? c.len : x.w !== undefined ? 4 : 1;
  }
  return p <= img.length ? { end: p, at } : null;
}
const ENC_DRIVER = [0x00, 0xfc, 0x82, W('in_use'), 0x04, 0xfc, 0xdc, W('callbacks'), 0xdb, 0x14, 0x54, 0x08, 0xf3, 0x60, 0x44, 0x84, 0x15, 0xa5, 0x04, 0xd0];
const ENC_ATTACH = [0x85, B('level'), 0xfc, 0xdc, W('isr'), CALL('register'), 0xdf, 0x80, 0x08];
const ENC_RECORDS = [CALL('core'), 0x14, 0xf8, 0xc0, 0x03, 0xfc, 0xc0, W('tables'), 0xf1, 0xe0, 0xf8, 0x04, 0x04, 0x0c, 0x46, 0x04, CALL('driver'), CALL('ring'), 0x9f, 0x00];
const ENC_SELECT = [CALL('core'), 0x14, 0xf8, 0xc0, 0x03, 0xf1, 0xe0, 0xfc, 0xd0, W('tables'), 0x70, 0x0c, 0xfc, 0x81, W('table'), 0xf8, 0x00, 0x04, 0x9f, 0x00, 0x42, 0x04,
  CALL('driver'), CALL('ring')];
const ENC_SLOTS = [0x17, 0x8c, 0xf8, 0xc0, 0x04, 0xf1, 0xe2, 0xfc, 0xd2, W('slots'), 0x90, 0x08, 0xf1, 0x78, 0x00, 0xf8, 0x70, 0x02, 0xf0, 0x70, 0xf8, 0x12, 0x0c, 0x62, 0xf8, 0x52, 0x04,
  0xfc, 0xa0, W('table'), 0x8c, 0xf8, 0xc0, 0x03, 0xf1, 0x60, 0xf8, 0x48, 0x04, 0xfc, 0xdc, W('callback'), 0x88, CALL('attach'), 0x5c, 0x04, 0x88, 0xf9, 0x17, 0x0c, 0xf1, 0x6c,
  CALL('configure'), 0x88, CALL('enable'), 0x88, CALL('read'), 0xf8, 0x72, 0x06, 0xf1, 0xdf, 0x4c, 0x17, 0xf1, 0xef, 0xbf, B('count'), 0xc0, null];
const ENC_READ = [0x81, 0x1c, 0xa0, 0x02, 0xc2, null, 0x1d, 0x55, 0xfc, 0xdc, W('low'), 0xf3, 0x04, 0xca, null, 0x28, 0xfe, 0x1c, 0x54, 0xfc, 0xdc, W('high'), 0xf3, 0x00];
const ENC_HEADS = [[ENC_RECORDS, false], [ENC_SELECT, true]], ENC_HEAD_SPAN = 0x28;
// The third form (D; docs/model-survey.md finding 194): E125 (init 0x500fec8d, positions 0x500fee2d), E118 (0x5016558b,
// 0x5016584a), E122 (0x50176f46, 0x5017710b) and E120 (0x5015d3a6, 0x5015d518), four compilations of one source, so
// the rule reads the call sequences and not the whole functions:
// - the init calls the driver's init and then, for each of `count` rows of the dial table, sets up a 28-byte slot (its
//   position word, +0x12, to 1) and, where the row's byte +5 is 0 (ENC_KIND: a channel of the block; E118's row 4 has 4,
//   two port pins), attaches the encoder reader to the channel of the row's byte +4, configures it with a sampling time
//   of 1500 us and enables it (ENC_SET_UP). The lab's start runs it as the dial init, as the second form;
// - the function after it, the positions, configures each such row again, with the record's own time, and stores the
//   channel's counter at the slot's +0x12 (ENC_POSITION). Its one imm32 load outside the image is the first slot's
//   position word; it reads the table through the pointer the init stored (E125, E122) or by the address itself (E118,
//   E120: the lowest load is the table's +4); after the store it adds 28 to the slot's pointers and the row's size to
//   the others, and ends in `cmp count,d2; bcs; ret`;
// - two steps of the boot in place of one, `call UI_IN's module init; call INIT; ret [],4`, then `call START; call
//   POSITIONS`, START UI_IN's start stage.
// The driver's disable, which E143's form has not, is E125 0x5010348a, E118 0x5016bc1a, E122 0x5017c3e8 and E120
// 0x501621c0, and its configuration, composed from the record, E125 0x5010330e and E122 0x5017c265 (src/dev/encoder.mjs).
// Each sequence comes in two spellings, the row's pointer in a register (`movbu (An),d0`) or on the stack (E118).
// Returns the fields above, `selects` true (the dial init runs it), `step` the second step's, `table` null where the
// table is fixed, and: positions (the second part), fixed_table (that table's address or null), stride 28, position
// 0x12, row (a row's size), kind 5 (its byte of the kind)
const ENC_KIND = [0xf0, 0x40, 0xa0, 0x00, 0xc9, null], ENC_ROW_REG = [0xf0, B('row')], ENC_ROW_SP = [0x5c, B('row'), 0xf0, 0x40];
const encSetUp = (row) => [...ENC_KIND, ...row, 0xfc, 0xdc, W('callback'), CALL('attach'), ...row, 0x5c, null, CALL('configure'), ...row, CALL('enable')];
const encPosition = (row) => [...ENC_KIND, ...row, 0x5c, null, CALL('configure'), ...row, CALL('read')];
const ENC_SET_UP = [encSetUp(ENC_ROW_REG), encSetUp(ENC_ROW_SP)], ENC_POSITION = [encPosition(ENC_ROW_REG), encPosition(ENC_ROW_SP)];
const ENC_INIT_SPAN = 0x400, ENC_POSITIONS_SPAN = 0x100, ENC_STRIDE = 28, ENC_POSITION_WORD = 0x12, ENC_KIND_BYTE = 5;
function encoderInit28(img, d, caller) {
  const { base } = imageBase(img), D = (o) => h8(0x50000000 + o), other = (what) => ({ refused: `the encoder init that calls the driver init ${D(d.at)} at ${D(caller)} is of another form: ${what}` });
  // the instructions from p to the function's return: their offsets, the return last; or null
  const body = (p, span) => { const at = []; for (const end = p + span; p < end; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) { at.push(p); if (isRet(img, p)) return at; } return null; };
  const only = (at, forms) => { const f = at.flatMap((p) => forms.map((x) => formAt(img, p, x)).filter((x) => x)); return f.length === 1 ? f[0] : null; };
  const rest = body(caller, ENC_INIT_SPAN), set = rest && only(rest, ENC_SET_UP);
  if (!set) return other('no one set-up of a channel');
  const entry = rest.at(-1) + 3, pos = body(entry, ENC_POSITIONS_SPAN), read = pos && only(pos, ENC_POSITION);
  if (!read || read.at.configure !== set.at.configure) return other(`the function after it, ${D(entry)}, does not keep the positions`);
  // the loop's end in both: `cmp count,Dn; bcc 5; jmp` in the init, `cmp count,d2; bcs; ret` in the positions
  const ends = rest.filter((p) => p >= set.end && (img[p] === 0xaa || img[p] === 0xaf) && bytesAt(img, p + 2, [0xc6, 0x05, 0xcc])), count = img[pos.at(-1) - 3];
  if (ends.length !== 1 || !bytesAt(img, pos.at(-1) - 4, [0xaa, null, 0xc4, null]) || img[ends[0] + 1] !== count) return other('the two loops do not end at one count');
  const adds = new Set(pos.filter((p) => p >= read.end && img[p] >= 0x20 && img[p] <= 0x2b && ![0x24, 0x25, 0x26, 0x27].includes(img[p])).map((p) => img[p + 1]));
  const sizes = [...adds].filter((x) => x !== ENC_STRIDE);
  if (!adds.has(ENC_STRIDE) || sizes.length !== 1) return other(`the positions' loop steps by ${[...adds].join(', ')}, not ${ENC_STRIDE} and a row`);
  const inImage = (v) => v >= base && v < base + img.length;
  const loads = pos.filter((p) => img[p] === 0xfc && [0xcc, 0xcd, 0xce, 0xcf, 0xdc, 0xdd, 0xde, 0xdf].includes(img[p + 1])).map((p) => u32(img, p + 2));
  const words = loads.filter((v) => !inImage(v)), rows = loads.filter(inImage), pointers = pos.filter((p) => img[p] === 0xfc && (img[p + 1] & 0xfc) === 0xa0).map((p) => u32(img, p + 2));
  if (words.length !== 1 || (pointers.length === 1) === (rows.length > 0) || pointers.length > 1) return other('the positions name no one slot word and table');
  const init = isRet(img, caller - 3) ? caller : entryOf(img, caller, ENC_INIT_SPAN) ?? -1, inits = callsTo(img, init), steps = callsTo(img, entry), start = steps.length === 1 ? callAt(img, steps[0] - 5) : null;
  if (inits.length !== 1 || callAt(img, inits[0] - 5)?.len !== 5 || !isRet(img, inits[0] + 5) || start?.len !== 5) return other('it and the positions are not called once each by a step of the boot');
  const rd = formAt(img, read.at.read, ENC_READ), block = rd && rd.at.low - 0x38;
  if (!rd || rd.at.high !== block + 0xb8) return { refused: `the encoder's position read ${D(read.at.read)} is of another form` };
  return { step: 0x50000000 + steps[0] - 5, start: 0x50000000 + start.to, init: 0x50000000 + init, selects: true, count, slots: words[0] - ENC_POSITION_WORD,
    table: pointers[0] ?? null, callback: set.at.callback, driver: 0x50000000 + d.at, in_use: d.in_use, callbacks: d.callbacks, base: block, irq: d.irq, level: d.level, isr: d.isr, register: 0x50000000 + d.register,
    positions: 0x50000000 + entry, fixed_table: rows.length ? Math.min(...rows) - 4 : null, stride: ENC_STRIDE, position: ENC_POSITION_WORD, row: sizes[0], kind: ENC_KIND_BYTE };
}
export function encoderInit(img) {
  const rule = 'encoderInit', D = (o) => h8(0x50000000 + o), drivers = [];
  for (let o = img.indexOf(0x82); o >= 0; o = img.indexOf(0x82, o + 1)) {            // the store of the in-use byte, `movbu d0,(abs32)`
    const open = img[o - 1] === 0xfc ? formAt(img, o - 2, ENC_DRIVER) : null;
    if (!open) continue;
    const p = open.end, wide = img[p] === 0x2c, tail = wide || img[p] === 0x80 ? formAt(img, p + (wide ? 3 : 2), ENC_ATTACH) : null;
    if (tail) drivers.push({ at: o - 2, ...open.at, ...tail.at, irq: wide ? img[p + 1] | img[p + 2] << 8 : img[p + 1] });
  }
  if (!drivers.length) return { refused: 'the image has no encoder driver init' };
  if (drivers.length > 1) throw new Error(`${rule}: encoder driver inits at ${drivers.map((d) => D(d.at)).join(', ')}, want one`);
  const [d] = drivers, callers = callsTo(img, d.at);
  if (callers.length !== 1) return { refused: `the encoder driver init ${D(d.at)} has ${callers.length} callers, not one` };
  const heads = [];
  for (const [head, selects] of ENC_HEADS) {
    for (let p = callers[0] - ENC_HEAD_SPAN; p < callers[0]; p++) {
      const h = formAt(img, p, head);
      if (h && h.at.driver === d.at) heads.push({ p, selects, ...h });
    }
  }
  const h = heads.length === 1 ? heads[0] : null, loop = h && formAt(img, h.end, ENC_SLOTS);
  if (!heads.length) return encoderInit28(img, d, callers[0]);
  if (!loop || (h.selects && h.at.table !== loop.at.table)) return { refused: `the encoder init that calls the driver init ${D(d.at)} at ${D(callers[0])} is of another form` };
  const steps = callsTo(img, h.p), start = steps.length === 1 ? callAt(img, steps[0] - 5) : null;
  if (start?.len !== 5 || !isRet(img, steps[0] + 5)) return { refused: `the encoder init ${D(h.p)} is not called once, by the boot's step after UI_IN's start stage (${steps.map(D).join(', ')})` };
  const read = formAt(img, loop.at.read, ENC_READ), base = read && read.at.low - 0x38;
  if (!read || read.at.high !== base + 0xb8) return { refused: `the encoder's position read ${D(loop.at.read)} is of another form` };
  return { step: 0x50000000 + steps[0] - 5, start: 0x50000000 + start.to, init: 0x50000000 + h.p, selects: h.selects, count: loop.at.count, slots: loop.at.slots, table: loop.at.table,
    callback: loop.at.callback, driver: 0x50000000 + d.at, in_use: d.in_use, callbacks: d.callbacks, base, irq: d.irq, level: d.level, isr: d.isr, register: 0x50000000 + d.register };
}

// The joystick init of a build whose multi-selectors hang on the sub-CPU (src/lab/play.mjs H-JSINIT; docs/hle-gaps/4.7.md
// 4.7.49), from UI_IN's code entry (E143's 0x5014c12e by the port). The entry's first `call d16` after its last `cmp
// imm16,d1; beq / bne` is the joystick decoder (E134 0x5010968f, E139 0x50110473), the decoder's first the code
// lookup (E134 0x50109a29, E139 0x50110814), which walks N 12-byte entries {u32 press code, u32 direction code, u32}
// through a pointer word. The one init of JS_INIT_FORM that stores the word (E134 0x5010947e, E139 0x5011029c, D) takes the
// table by the core id from 8 pointers and sends the sub-CPU a read command (0xa1) for N bytes, one a selector; the
// function after it, JS_START_FORM (E134 0x501094e6, E139 0x50110304, D), waits for the reply and turns each byte into the
// selector's state. Returns {word, init, start, command, reply, state, codes: [[press, direction], ...]} (init and start
// in disassembly notation), or null where the entry has no decoder or its lookup reads a table at a fixed address
// (E143, E146: `add imm32,a0`). Throws where a word is read and the init or the start is not of these forms.
const JS_LOOKUP_COUNT = 0x24, JS_VARIANTS = 8, JS_ENTRY = 12;
const JS_CALL = [0xdd, null, null, null, null, null, null], JS_ABS = [null, null, null, null];
const jsInitForm = (word) => [...JS_CALL, 0x14, 0x54, 0xfc, 0xdc, ...JS_ABS, 0xf3, 0x10, 0xfc, 0xdc, ...JS_ABS, 0xfc, 0x85, ...le32(word),
  0x00, 0x85, 0x0a, ...JS_CALL, 0x3c, 0x50, 0x00, 0xfc, 0x82, ...JS_ABS, 0xfc, 0x82, ...JS_ABS, 0xfc, 0x82, ...JS_ABS, 0x2c, null, 0x00, 0xf8, 0x92, 0x04,
  0x00, 0x42, 0x08, 0x42, 0x0c, 0x80, null, 0x42, 0x10, 0xfc, 0xcc, ...JS_ABS, 0x42, 0x14, 0xfc, 0xcc, ...JS_ABS, 0x42, 0x18, 0x00, 0x42, 0x1c, ...JS_CALL,
  0xdf, 0x00, 0x20];
const jsStartForm = (reply) => [0x00, 0xfc, 0x82, ...JS_ABS, 0x80, 0xff, 0x42, 0x04, 0xfc, 0xac, ...JS_ABS, 0x3c, 0x18, 0x20, 0x08, 0x85, 0x01, 0x95, 0x01,
  ...JS_CALL, 0xfc, 0xdc, ...JS_ABS, ...JS_CALL, 0x08, 0x0c, 0xfc, 0xdd, ...JS_ABS, 0xdb, 0x16, 0xf1, 0xe8, 0xfc, 0xd0, ...le32(reply)];
export function joystickInit(img, entry) {
  const rule = 'joystickInit', call16 = (from, span) => { for (let o = from; o < from + span; o++) if (img[o] === 0xcd) return callAt(img, o).to; return null; };
  const e = entry - 0x50000000;
  let tail = null;
  for (let o = e; o < e + 0x30; o++) if (img[o] === 0xfa && img[o + 1] === 0xc9 && [0xc8, 0xc9].includes(img[o + 4])) tail = o + 6;
  const decoder = tail === null ? null : call16(tail, 0x10), lookup = decoder === null ? null : call16(decoder, 0x20);
  if (lookup === null) return null;
  let word = null;
  for (let o = lookup; o < lookup + 0x12 && word === null; o++) if (img[o] === 0xfc && img[o + 1] === 0xa0) word = u32(img, o + 2);
  if (word === null) return null;
  if (img[lookup + JS_LOOKUP_COUNT] !== 0xa5) throw new Error(`${rule}: the lookup ${h8(0x50000000 + lookup)} of ${h8(word)} does not end in \`cmp N,d1\``);
  const n = img[lookup + JS_LOOKUP_COUNT + 1], form = jsInitForm(word), o = oneAt(img, form, rule, `inits of the joystick table word ${h8(word)}`);
  if (o === null) throw new Error(`${rule}: no init stores the joystick table word ${h8(word)}`);
  const cmd = form.indexOf(0x2c), len = form.indexOf(0x80, cmd), command = img[o + cmd + 1], reply = u32(img, o + len + 6), start = o + form.length;
  if (img[o + len + 1] !== n) throw new Error(`${rule}: the init ${h8(0x50000000 + o)} asks for ${img[o + len + 1]} bytes, its table has ${n} entries`);
  const sf = jsStartForm(reply);
  if (!bytesAt(img, start, sf)) throw new Error(`${rule}: the function ${h8(0x50000000 + start)} after the init is not the start stage that reads ${h8(reply)}`);
  const { base } = imageBase(img), sel = u32(img, o + 11) - base, tables = [...Array(JS_VARIANTS).keys()].map((k) => u32(img, sel + 4 * k));
  if (new Set(tables).size !== 1 || tables[0] < base || tables[0] - base + JS_ENTRY * n > img.length) throw new Error(`${rule}: the joystick tables ${tables.map(h8).join(', ')} are not one table in the image`);
  const at = tables[0] - base;
  return { word, init: 0x50000000 + o, start: 0x50000000 + start, command, reply, state: u32(img, start + sf.length - 14),
    codes: [...Array(n).keys()].map((k) => [u32(img, at + JS_ENTRY * k), u32(img, at + JS_ENTRY * k + 4)]) };
}

// The touch panel's I2C write and read on a build whose driver traces them (fact 'touch', and through bin/port.mjs
// the places of E143's TP_I2C_WRITE 0x501e4dfd and TP_I2C_READ 0x501e4f2a, src/lab/display.mjs, which trace nothing):
// a function that logs "[TP_I2C] write start" / "[TP_I2C] read start" as its first call, `mov <name>,a0; call` a few
// instructions after its entry, which follows a ret or retf (E134 0x5021842d, the trace at 0x5021843d, and 0x5017ca2a,
// at 0x5017ca38, D). The entry is the instruction after the last return within TOUCH_WALK bytes before the trace, from
// which the instructions run to it with no call between. E134 holds both names and both functions; E125, E129, E130,
// E132, E133 and E137 hold the names too, the other 11 bodies neither (X, a string count over each expanded image);
// E137 logs "write start" inside a loop of a larger function, not as its first call (0x50177445, D), and its write is
// not read. Returns {i2c_write, i2c_read} with the functions found (disassembly notation), or undefined for none;
// throws for a name found twice or traced twice.
const TOUCH_TRACE = { i2c_write: '[TP_I2C] write start', i2c_read: '[TP_I2C] read start' };
export function touchI2c(img) {
  const { base } = imageBase(img), out = {};
  for (const [k, name] of Object.entries(TOUCH_TRACE)) {
    const at = findString(img, name, { nul: true });
    if (!at.length) continue;
    const sites = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xdc && callAt(img, o + 6));   // mov <name>,a0; call
    if (at.length > 1 || sites.length > 1) throw new Error(`touchI2c: "${name}" ${at.length} times, traced ${sites.length} times, want one each`);
    if (!sites.length) continue;
    const o = sites[0];
    for (let e = o - 1; e >= o - TOUCH_WALK; e--) {
      if (!isRet(img, e - 3)) continue;
      let p = e;
      while (p < o && !callAt(img, p)) p += insnLength(img[p], img[p + 1]);
      if (p === o) { out[k] = 0x50000000 + e; break; }
    }
  }
  return Object.keys(out).length ? out : undefined;
}

// The touch panel's open (fact 'touch_api.open', and through bin/port.mjs the place of E143's TP_OPEN 0x501e40da,
// src/lab/play.mjs H-TPSTART) on a build that traces it: the function that loads its trace's name, "[TP]open" or
// "[TP]OPEN \n", before its first call, from a called entry within TOUCH_WALK bytes before the load (E143 0x501e40da:
// `mov 4,d0; mov d0,d1; mov a1,a3; mov <name>,a1; mov a0,a2; mov <format>,a0; call`, D; E125 0x5018504a: `mov 3,d0;
// mov a1,a3; mov a0,a2; mov <name>,a0; call`, D; then both store the callback a0 when the driver's open flag is clear).
// "[TP]open" is held by the E143 family, "[TP]OPEN \n" by E125, E134, E137, E133, E130, E129 and E132, once each, and
// neither by E144, E139, E142, E140, E145 and the E118 family (X, a string count over each expanded image); E129 and
// E132 load theirs nowhere (X, a scan for its address); on E146, E147, E125, E134 and E137 the open found is where
// their cross-build maps place E143's, and E133's and E130's maps place none (X). On a build that holds neither name
// the open is read by its form (touchOpenForm below). Returns the entry (disassembly notation), or undefined where a
// name is held but not loaded or neither name nor the form is held; throws for a name held twice or loaded at other
// than one such opening.
const TP_OPEN_TRACES = ['[TP]open', '[TP]OPEN \n'];
export function touchOpen(img) {
  const { base } = imageBase(img), at = TP_OPEN_TRACES.flatMap((name) => findString(img, name, { nul: true }));
  if (!at.length) return touchOpenForm(img);
  const loads = at.length === 1 ? loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xdc || img[o + 1] === 0xdd) : [];
  if (at.length === 1 && !loads.length) return undefined;
  // the called offset within TOUCH_WALK bytes before the load whose instructions run to it with no call or return
  const opening = (o) => {
    const called = new Set(callsWhere(img, (t) => t <= o && t > o - TOUCH_WALK).map((c) => c.to));
    return [...called].sort((x, y) => x - y).find((e) => {
      let p = e;
      while (p < o && !callAt(img, p) && !isRet(img, p)) p += insnLength(img[p], img[p + 1]);
      return p === o;
    }) ?? null;
  };
  const entries = loads.map(opening);
  if (at.length !== 1 || entries.length !== 1 || entries[0] === null) throw new Error(`touchOpen: the open's trace name held ${at.length} times, loaded ${loads.length} times, ${entries.filter((e) => e !== null).length} at a function's opening, want one each`);
  return 0x50000000 + entries[0];
}
// The open without a trace, by its form (E144 0x5018a04b, E122 0x5030bb4c, D): `movbu (F),d1; clr d0; cmp d0,d1;
// bne; cmp 0,a0; beq; mov a0,(C)`, then three stores (a1 and two cleared words) and, TP_OPEN_SET bytes in, `movbu
// d1,(F)` with d1 1: where the open byte F is clear and the callback a0 is not null it keeps the callback in C, a1 and
// sets F, else it returns 2 (the traced opens' body after their trace, D). One called function of the form on E148,
// E144, E139, E142 and E140, where the cross-build maps place E143's open at it (X), and on E118 (0x502e3efc, F
// 0x6187b778), E120 (0x502d9242, F 0x618795f0) and E122 (F 0x6189f36c), which the maps leave unplaced; none on the
// traced bodies, E145, E129 and E132 (X, a byte scan of each expanded image). On E122 the HFW's touch init passes its
// callback through the API wrapper 0x502f4a80 (API 0xd001c, E143's 0x50425240 and 0x50425ec7 in one), which calls it
// (0x502f4ad2, D). Returns the entry, or undefined for none; throws for two.
const TP_OPEN_FORM = [0xfc, 0xa9, null, null, null, null, 0x00, 0xa1, 0xc9, 0x2b, 0xb0, 0x00, 0xc8, 0x25, 0xfc, 0x80];
const TP_OPEN_SET = 0x29;
function touchOpenForm(img) {
  const found = [];
  for (let o = img.indexOf(0xfc); o >= 0 && o + TP_OPEN_SET + 6 <= img.length; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, TP_OPEN_FORM) || !bytesAt(img, o + TP_OPEN_SET, [0xfc, 0x86])) continue;
    if (u32(img, o + TP_OPEN_SET + 2) === u32(img, o + 2) && callsTo(img, o).length) found.push(o);
  }
  if (found.length > 1) throw new Error(`touchOpenForm: ${found.length} touch opens of the form (${found.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return found.length ? 0x50000000 + found[0] : undefined;
}

// The touch driver's register list written over its I2C transport outside the touch I2C write (fact 'touch_regs',
// src/lab/display.mjs S-TPREGLIST), read at the port's places of E143's touch I2C write and read (TOUCH_E143): the
// write's transport opens with `movhu (S),d0`, a semaphore wait and a call of the transport's open H (E118's write
// 0x502e488e: S 0x60040e40, H 0x502e4d50; E120 0x502d9ca6 and E122 0x5030c5a9 alike, D). A function besides the
// read and the write that calls H after `movhu (S),d0` and one other call is such a list: E118's 0x502e4eee, the
// power-up command list's op 9 (0x502e4065, which both of the list's paths run, D), sends {slave, reg, b0, b1} for
// each of count 2-byte entries {b0, b1} of a table T (`mov d2,a0; add T,a0`, `mov <slave>,d0; movbu d0,(4,sp); mov
// <reg>,d0; movbu d0,(5,sp)`, `cmp <count>,d3; blt`: slave 0x48, register 0x1c<b0> given b1, ten entries from
// 0x615de290) through the transport's own calls and completion waits (0x50068418, 0x50068506, 0x5006851a, the flag
// 0x60040fe2, D), the register writes the driver's 0x502e471a makes one at a time through the write (D). H's other
// callers are the read and the write on E118, E120 and E122 (X: their call sites), so the rule reads none on E120
// and E122; the E144 family's write has no such opening. fn is the semaphore load, which src/lab/display.mjs hooks as
// the function: it must be a called function's opening (E118's 0x502e4eee, called at 0x502e4065, D). Returns {fn,
// table, count, slave, reg}, or undefined; throws for two, or for a caller of H whose function does not have the
// list's form or does not open with the load.
const TP_REGS_SPAN = 0x80;
export function touchRegList(img, write, read) {
  const w = write - 0x50000000, inFn = (p, f) => p >= f - 0x50000000 && p < f - 0x50000000 + TOUCH_ARGS_SPAN;
  let sem = null, calls = [];
  for (let p = w; p < w + TOUCH_WALK * 2 && calls.length < 2 && !isRet(img, p);) {
    const c = callAt(img, p);
    if (c && sem !== null) calls.push(c.to);
    else if (!c && sem === null && bytesAt(img, p, [0xfc, 0xac])) sem = u32(img, p + 2);
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  if (sem === null || calls.length < 2) return undefined;
  const found = [];
  for (const at of callsTo(img, calls[1])) {
    if (inFn(at, write) || inFn(at, read)) continue;
    let f = -1;
    for (let p = at - 1; p >= at - TOUCH_WALK && f < 0; p--) if (bytesAt(img, p, [0xfc, 0xac]) && u32(img, p + 2) === sem) f = p;
    let table = null, slave = null, reg = null, count = null;
    for (let p = at; f >= 0 && p < at + TP_REGS_SPAN && !isRet(img, p);) {
      if (bytesAt(img, p, [0xfc, 0xd0])) table = u32(img, p + 2);
      else if (img[p] === 0x80 && bytesAt(img, p + 2, [0xf8, 0x92, 0x04])) slave = img[p + 1];
      else if (img[p] === 0x80 && bytesAt(img, p + 2, [0xf8, 0x92, 0x05])) reg = img[p + 1];
      else if (img[p] === 0xaf && img[p + 2] === 0xc0) count = img[p + 1];
      p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
    }
    if (f < 0 || [table, slave, reg, count].includes(null)) throw new Error(`touchRegList: ${h8(0x50000000 + at)} opens the touch transport ${h8(0x50000000 + calls[1])} outside the touch I2C read and write without the register list's form`);
    if (!callsTo(img, f).length) throw new Error(`touchRegList: the register list's semaphore load ${h8(0x50000000 + f)} before ${h8(0x50000000 + at)} is no called function's opening`);
    found.push({ fn: 0x50000000 + f, table, count, slave, reg });
  }
  if (found.length > 1) throw new Error(`touchRegList: ${found.length} register lists (${found.map((x) => h8(x.fn)).join(', ')}), want one`);
  return found[0];
}

// The word the touch panel's gesture mask is kept in (fact 'touch_mask.word', and through bin/port.mjs the place of
// E143's TP_MASK_WORD 0x62a3ebc0, src/lab/play.mjs, which reads the mask H-TPSTART sets), read at the port's place of
// E143's mask set TP_MASK_E143 0x501e41d1: its `mov (Am),d0; mov d0,(W)`, the first `mov d0,(abs32)` before its return
// (E143 0x501e41f1 `mov (a2),d0; mov d0,(0x62a3ebc0)`; E122 0x5030bd11 `mov (a0),d0; mov d0,(0x6189f370)`, D). On the
// 16 bodies with a touch panel W is the word after the open's byte (E143 0x62a3ebbc, E122 0x6189f36c, X); the maps
// placed E143's word elsewhere on E130 (0x6264b0d6, W 0x6264b22c), E133, E118, E120 and E122 (X). Returns W; throws
// where no such store comes before a return within TP_MASK_SPAN bytes.
const TP_MASK_SPAN = 0x40;
export function touchMask(img, fn) {
  for (let p = fn - 0x50000000, end = p + TP_MASK_SPAN; p < end && !isRet(img, p);) {
    if (bytesAt(img, p, [0xfc, 0x81]) && (img[p - 1] & 0xfc) === 0x70) return u32(img, p + 2);
    p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
  }
  throw new Error(`touchMask: the mask set ${h8(fn)} stores no mov (Am),d0 to a word within ${TP_MASK_SPAN} bytes before a return`);
}

// The touch controller's wake and the sleeps after it (src/lab/play.mjs chain_sleeps, H-CHAINREST; docs/hle-gaps/4.4.md
// 4.4.4, 4.4.5), read at the places of E143's touch I2C write (TOUCH_E143.i2c_write) and OlyTaSS (OLYTASS_E143
// 0x5002c6e5) given as `write` and `sleep`: the call of the write that sets the power mode register 0xa5 of slave 0x70
// to 0, `clr d0; movbu d0,(8,sp); mov 1,d0; mov d0,(4,sp); mov 112,d0; mov 165,d1; mov sp,a0; add 8,a0; mov <name>,a1;
// call write` (E143 0x501e446f, E146 0x501eaaaa, E147 0x501f267d, D), and each `mov N,d0; call sleep` from that call to
// the function's return: E143's wake 0x501e4459 returns after its power state call (0x501e448b), E146's 0x501eaa94 and
// E147's 0x501f2667 call OlyTaSS(1) there (0x501eaacd, 0x501f26a0, D), the sleeps H-CHAINREST runs lab time through
// (src/fw/models.mjs set them by hand until 2026-12-13). The driver's power function calls the wake at the end of the
// panel's open, its close and each set of the gesture mask (4.4.4), which the GUI task and the application's event
// tasks call. One such call on the E143 family, none on the other 16 bodies, which hold no `mov 112,d0; mov 165,d1` at
// all (X, a scan of each expanded image): the E144 and E118 families' controller is slave 0x48, and the sleeps after
// its writes (E144's 35 ms at 0x5018b392 and 100 ms polls at 0x5018b3d9) are the driver's power-up under 0x50189dc3,
// which the boot calls (0x500251a8, D), not the open's or the mask set's (X: a walk from the port's places of E143's
// open and mask set through their branches and five calls deep meets no OlyTaSS and no kernel wait on any of the 16;
// E145, E129 and E132, with no touch driver (touchDriver), place no open). Returns {wake: the function's entry (the
// instruction after the last return before the form from which the instructions run to it), sleeps: [N, ...] in
// order}, or undefined where no call of the form is held; throws for two such calls, a call of sleep there without
// `mov N,d0` before it, or no return within WAKE_SPAN bytes after the write.
const WAKE_FORM = [0x00, 0xf8, 0x92, 0x08, 0x80, 0x01, 0x42, 0x04, 0x80, 0x70, 0x2d, 0xa5, 0x00, 0x3c, 0x20, 0x08, 0xfc, 0xdd, null, null, null, null];
const WAKE_ANCHOR = 11, WAKE_HEAD = 0x40, WAKE_SPAN = 0x40;
export function touchWake(img, write, sleep) {
  const w = write - 0x50000000, z = sleep - 0x50000000, found = [];
  for (let o = img.indexOf(0xa5); o >= 0; o = img.indexOf(0xa5, o + 1)) {
    const f = o - WAKE_ANCHOR;
    if (bytesAt(img, f, WAKE_FORM) && callAt(img, f + WAKE_FORM.length)?.to === w) found.push(f);
  }
  if (found.length > 1) throw new Error(`touchWake: ${found.length} writes of the power mode register 0 (${found.map((f) => h8(0x50000000 + f)).join(', ')}), want one`);
  if (!found.length) return undefined;
  const f = found[0], sleeps = [];
  let p = f + WAKE_FORM.length;
  for (const end = p + WAKE_SPAN; !isRet(img, p); ) {
    if (p >= end) throw new Error(`touchWake: no return within ${WAKE_SPAN} bytes after the wake's write ${h8(0x50000000 + f + WAKE_FORM.length)}`);
    const c = callAt(img, p);
    if (c?.to === z) {
      if (img[p - 2] !== 0x80) throw new Error(`touchWake: the sleep at ${h8(0x50000000 + p)} after the wake's write takes no mov N,d0 before it`);
      sleeps.push(img[p - 1]);
    }
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  let wake = null;
  for (let e = f; e > f - WAKE_HEAD && wake === null; e--) if (isRet(img, e - 3) && runsTo(img, e, f)) wake = 0x50000000 + e;
  if (wake === null) throw new Error(`touchWake: no return within ${WAKE_HEAD} bytes before the wake's write ${h8(0x50000000 + f)} from which the instructions run to it`);
  return { wake, sleeps };
}

// The ListMenu viewers' records (src/lab/nav.mjs menuRecord, bin/nav.mjs's menu fields; docs/model-survey.md finding
// 163), read at the place of E143's variable setter (0x51090ea1, given as `setter`): a ListMenu viewer writes its
// record, its scroll state and its label record through three calls of the setter in a row: `mov d3,a0; mov (a0),d2;
// mov <id>,d0; mov <offset>,a0; add a3,a0; exth d2; mov d2,a1; mov <size>,d1; call setter`, the same for the scroll
// state with an `add <n>,a3` before its size, then `mov d3,a0; mov (a0),d2; mov a3,a0; exth d2; mov d2,a1; mov
// <id>,d0; mov <n>,d1; call setter` for the label record (D). Two such viewers on each of the E143 family and E148,
// none on the 15 others (X, a scan of each expanded image; their menu is the Menu_Viewer, fact gui_states.menu
// 0x1102): E143 0x511bc4b3 184 (1708 bytes) and 0x511be1bc 226 (2428), both at offset 4476 with scroll state 181 and
// label record 277 (108 bytes); E146 185 / 227, E148 192 / 234, same sizes, label 278 / 285 of 108; E147 190 (1932)
// and 232 (2684) at offset 5084, label 283 of 124. The Setup menu's open and DOWN set the second (226, 227, 234, 232;
// X, bin/nav.mjs on each). Returns [{site (the record's call, disassembly notation), id, offset, size, label: {id,
// size}}] in address order, empty where none is held
const MENU_RECORD_HEAD = [0xf1, 0xec, 0x78, 0x2c, null, null, 0x24, null, null, 0xf1, 0x7c, 0x1a, 0xf1, 0xe9, 0x2d, null, null];
const MENU_LABEL_HEAD = [0xf1, 0xec, 0x78, 0x9c, 0x1a, 0xf1, 0xe9, 0x2c, null, null, 0x85, null];
export function menuRecords(img, setter) {
  const z = setter - 0x50000000, found = [];
  const imm16 = (o) => img[o] | img[o + 1] << 8;
  for (let o = img.indexOf(0x2d); o >= 0; o = img.indexOf(0x2d, o + 1)) {
    const f = o - 14;
    if (!bytesAt(img, f, MENU_RECORD_HEAD) || callAt(img, o + 3)?.to !== z) continue;
    const scroll = f + 17 + callAt(img, o + 3).len, sc = scroll + 3 + 3 + 3 + 2 + 1 + 2 + 4;   // the scroll state's head, its add a3 then mov size,d1
    if (!bytesAt(img, scroll, [0xf1, 0xec, 0x78, 0x2c]) || img[sc] !== 0x2d || callAt(img, sc + 3)?.to !== z) continue;
    const label = sc + 3 + callAt(img, sc + 3).len;
    if (!bytesAt(img, label, MENU_LABEL_HEAD) || callAt(img, label + MENU_LABEL_HEAD.length)?.to !== z) continue;
    found.push({ site: 0x50000000 + o + 3, id: imm16(f + 4), offset: imm16(f + 7), size: imm16(f + 15),
      label: { id: imm16(label + 8), size: img[label + 11] } });
  }
  return found;
}

// The Menu_Viewer's info record (src/lab/nav.mjs menuRecord and decode_viewer, bin/nav.mjs's menu fields on the 15
// bodies whose menu is the Menu_Viewer, fact gui_states.menu 0x1102; docs/model-survey.md finding 164), read from three
// places of the viewer's code (D, E144 and E122 the references; the traces name it, E144 0x61271ed2.. "Menu_Viewer::"):
// - the row part, which clears the rows' cursor arrays and their label and value records at its start: `mov a0,d0;
//   add <rec>,d0; mov d0,(n,sp); add <r1>,d0; ...; mov 14,d1; call; mov (n,sp),d0; mov 14,d1; add <r2>,d0; ...;
//   call; mov (n,sp),d0; mov 518,d1; add <labels>,d0; ...; call; mov (n,sp),d0; mov 518,d1; add <values>,d0` (E144
//   0x50e6a03c: rec 5752, r1 94, r2 108, labels 122, values 640; E122 0x50c821ea: 4992, 66, 80, 94, 612). Its loop
//   over the seven rows writes, at the row whose item is the cursor's, the cursor's style to r1 on layer 1 and to r2
//   on layer 2 (u16 each; the other rows and every row on layer 0, the tab column's, get 0: E144
//   0x50e6a2be..0x50e6a2f3, E122 0x50c82489..0x50c824b8, D); the label and value records are seven of 518 / 7 = 74
//   bytes;
// - the setter's call for the record, `mov (a0),d2; add <rec>,a2; mov a2,a0; exth d2; mov d2,a1` (E144, E139, E134)
//   or `mov (a0),d2; add <rec>,a3; exth d2; mov d2,a1; mov a3,a0` (the others), then `mov <id>,d0; mov <size>,d1;
//   call setter`, with the row part's rec, within SET_SPAN bytes before the row part (the viewer's update: E144
//   0x50e69b65, 0x4d7 bytes before, 49 of 4484 bytes; E122 0x50c81dba, 0x430 before, 49 of 3742; E142 and E140 47 of
//   4304). The 12 others hold a second call of the form with the same offset, another viewer's (E122 0x50c6adb9: 56
//   of 3182, 0x17431 bytes before; E137 56 of 3202), which the open does not make (X, a probe of the setter on each);
// - the tab part, in one of two forms. Tab flags (E144, E139, E134): `mov <tabs>,a0; add a1,a0; mov 1,d0; movhu
//   d0,(d3,a0)` within TAB_SPAN bytes after an `add <rec>,dn`: the u16 array whose entry for the current tab is 1 on
//   every layer, 0 for the others (E144 0x50e69fb8..0x50e6a00c, D). Tab icons (the other 12): the part's start clears
//   a pair of u16 arrays per tab count, `add <rec>,dn; ...; mov <flags>,a0; add dn,a0; setlb; ...; cmp N,dn; llt`
//   with a2 at rec + <icons> (the last `mov imm8,a2` before; E122 and E137: flags 6, 14, 24 and icons 36, 44, 54 for
//   four, five and six tabs), then one branch per count loops over the tab table, entries of 8 (`asl 3`, E122) or 10
//   bytes (`mul 10`, E137) at `add <table>,an` (N entries, the loop's `cmp N,dn; lcs`) of {id, icons...}. On layer 0
//   E122's write the layer-0 icon and the flag 1 for the current tab, 0 for the others; on the other layers the
//   current tab's icon of one column and the others' of another, and no flag (E122 0x50c8204c..0x50c820a4, D); E137's
//   six-tab branch writes no flag on any layer and the current tab's icon from a column of its own on each
//   (0x50d70c06..0x50d70c53, D). Returns {site (the setter's call, disassembly notation), id, offset (rec), size,
//   rows: {r1, r2}, labels, values, stride, tab: {kind: 'flags', at} | {kind: 'icons', branches: [{flags, icons, n}],
//   table: [[icon, ...] per entry]}, sub: {at, n, scroll}}, or undefined where no row part is held (the ListMenu
//   bodies); throws for two row parts, a setter call or tab part not found once, a clear loop without its count or icon
//   array, other than one tab table read, a table whose icons are not distinct, or a sub-tab part or scroll
//   words not found once;
// - the Custom Menu's sub-tab part (docs/model-survey.md finding 167), whose start clears the sub-tabs' u16 array: `mov
//   <2n>,d1; add <rec>,d0; mov d0,(m,sp); add <at>,d0; mov d0,(k,sp); mov d0,a0; clr d0; call` (one on each of the 15;
//   E144 0x50e6a3e0: 3230, eight; E137 0x50d71145 and the eight others of its form: 3202, eight; E122 0x50c8258a, E118,
//   E120: 3202, seven, D), and the scroll bar's words, written together where the list of layer 1 is longer than seven,
//   else 0: `mov 1,d1; add <rec>,a2; movhu d1,(a2); movhu d0,(<scroll>,a2); movhu d2,(<parts>,a2)`: d0 layer 1's cursor
//   / 7, d2 the list's length / 7 rounded up (E144 0x50e69e2c..0x50e69e7c, E122 0x50c81f5f: 4 and 2, D)
const VIEWER_ROWS = [0xf1, 0xd0, 0xfa, 0xc0, null, null, 0x42, null, 0x28, null, 0x42, null, 0xf1, 0xe0, 0x00, 0x85, 0x0e];
const VIEWER_ROWS_R2 = [0x58, null, 0x85, 0x0e, 0x28, null, 0x42, null, 0xf1, 0xe0, 0x00];
const VIEWER_ROWS_REC = [0x58, null, 0x2d, 0x06, 0x02, 0x28, null];
const VIEWER_SETS = [[0x78, 0xfa, 0xd2, null, null, 0x98, 0x1a, 0xf1, 0xe9], [0x78, 0xfa, 0xd3, null, null, 0x1a, 0xf1, 0xe9, 0x9c]];
const VIEWER_TAB_FLAGS = [0x24, null, null, 0xf1, 0x74, 0x80, 0x01, 0xf4, 0xcc];
const SET_SPAN = 0x1000, TAB_SPAN = 0xc0, TAB_LOOP_SPAN = 0x80, TAB_CLEAR_SPAN = 0x30, TAB_PART_SPAN = 0x300, VIEWER_ROW_RECORDS = 7, VIEWER_RECORDS_SIZE = 518;
const VIEWER_SUB = [0x85, null, 0xfa, 0xc0, null, null, 0x42, null, 0xfa, 0xc0, null, null, 0x42, null, 0xf1, 0xe0, 0x00];
const VIEWER_SCROLL = [0x85, 0x01, 0xfa, 0xd2, null, null, 0xf0, 0x76, 0xf8, 0x72, null, 0xf8, 0x7a, null], VIEWER_SUB_SIZES = [14, 16];
export function menuViewerRecord(img, setter) {
  const imm16 = (o) => img[o] | img[o + 1] << 8, z = setter - 0x50000000, { base } = imageBase(img);
  const heads = [];
  for (let o = img.indexOf(0xf1); o >= 0; o = img.indexOf(0xf1, o + 1)) {
    if (!bytesAt(img, o, VIEWER_ROWS)) continue;
    const c1 = callAt(img, o + VIEWER_ROWS.length);
    if (!c1) continue;
    const p2 = o + VIEWER_ROWS.length + c1.len, c2 = callAt(img, p2 + VIEWER_ROWS_R2.length);
    if (!bytesAt(img, p2, VIEWER_ROWS_R2) || img[p2 + 1] !== img[o + 7] || !c2) continue;
    const p3 = p2 + VIEWER_ROWS_R2.length + c2.len;
    if (!bytesAt(img, p3, VIEWER_ROWS_REC) || img[p3 + 1] !== img[o + 7]) continue;
    const p4 = p3 + VIEWER_ROWS_REC.length + 12, c3 = callAt(img, p4 - 7);      // mov d0,(m,sp); mov d0,a0; clr d0; call
    if (c3?.len !== 7 || !bytesAt(img, p4, VIEWER_ROWS_REC.slice(0, 5)) || img[p4 + 1] !== img[o + 7]) continue;
    heads.push({ at: o, rec: imm16(o + 4), r1: img[o + 9], r2: img[p2 + 5], labels: img[p3 + 6], values: null, p4 });
  }
  if (heads.length > 1) throw new Error(`menuViewerRecord: ${heads.length} Menu_Viewer row parts (${heads.map((h) => h8(0x50000000 + h.at)).join(', ')}), want one`);
  if (!heads.length) return undefined;
  const h = heads[0], rec = h.rec;
  // the values' add: imm8 (28 nn) or imm16 (fa c0 nnnn)
  const v = h.p4 + 5;
  h.values = img[v] === 0x28 ? img[v + 1] : img[v] === 0xfa && img[v + 1] === 0xc0 ? imm16(v + 2) : null;
  if (h.values === null) throw new Error(`menuViewerRecord: the row part ${h8(0x50000000 + h.at)} adds no immediate for the value records at ${h8(0x50000000 + v)}`);
  const sets = [];
  for (let o = img.indexOf(0x78); o >= 0; o = img.indexOf(0x78, o + 1)) {
    if (!VIEWER_SETS.some((f) => bytesAt(img, o, f)) || imm16(o + 3) !== rec) continue;
    let p = o + 9, id;
    if (img[p] === 0x80) { id = img[p + 1]; p += 2; } else if (img[p] === 0x2c) { id = imm16(p + 1); p += 3; } else continue;
    if (img[p] !== 0x2d) continue;
    const size = imm16(p + 1), c = callAt(img, p + 3);
    if (c?.to === z && o < h.at && h.at - o <= SET_SPAN) sets.push({ site: 0x50000000 + p + 3, id, size });
  }
  if (sets.length !== 1) throw new Error(`menuViewerRecord: ${sets.length} setter calls for the record at ${rec} of the viewer (${sets.map((s) => `${h8(s.site)} ${s.id}/${s.size}`).join(', ')}), want one`);
  const adds = [];                                     // add rec,dn (fa c0..c3 rec)
  for (let o = img.indexOf(0xfa); o >= 0; o = img.indexOf(0xfa, o + 1)) if (img[o + 1] >= 0xc0 && img[o + 1] <= 0xc3 && imm16(o + 2) === rec) adds.push(o);
  const near = (o) => adds.some((a) => a < o && o - a <= TAB_SPAN);
  const flags = [];
  for (let o = img.indexOf(0x24); o >= 0; o = img.indexOf(0x24, o + 1)) if (bytesAt(img, o, VIEWER_TAB_FLAGS) && near(o)) flags.push(imm16(o + 1));
  let tab;
  if (flags.length) {
    if (new Set(flags).size !== 1) throw new Error(`menuViewerRecord: tab flag arrays at ${[...new Set(flags)].join(', ')}, want one`);
    tab = { kind: 'flags', at: flags[0] };
  } else {
    // the clear loops at the tab part's start: `add <rec>,dn; [mov <icons>,a2;] add dn,a2; mov <flags>,a0; add dn,a0;
    // setlb; ...; movhu dz,(d1,a0); movhu dz,(d1,a2); ...; cmp N,dn; llt`, <icons> the last `mov imm8,a2` before
    const branches = [];
    let first = null;
    for (const a of adds) {
      for (let p = a + 4; p < a + 4 + 8; p++) {
        if (img[p] !== 0x90 || img[p + 2] !== 0xf1 || (img[p + 3] & 0xf0) !== 0x60 || img[p + 4] !== 0xdb) continue;
        let n = null, icons = null;
        for (let q = p + 5; q < p + 5 + 0x14 && n === null; q++) if ((img[q] & 0xf0) === 0xa0 && (img[q] & 3) === (img[q] >> 2 & 3) && img[q + 2] === 0xd0) n = img[q + 1];
        for (let q = p - 2; q > p - TAB_CLEAR_SPAN && icons === null; q--) if (img[q] === 0x9a) icons = img[q + 1];
        if (n === null || icons === null) throw new Error(`menuViewerRecord: the tab clear loop ${h8(0x50000000 + p)} has no ${n === null ? 'count' : 'icon array'}`);
        branches.push({ flags: img[p + 1], icons, n });
        first ??= p;
      }
    }
    if (!branches.length) throw new Error(`menuViewerRecord: no tab part for the record at ${rec} of the viewer (neither tab flags nor tab clear loops)`);
    const tables = new Map();
    for (let p = first; p < first + TAB_PART_SPAN; p++) {
      const stride = img[p] === 0xf8 && (img[p + 1] & 0xfc) === 0xc0 && img[p + 2] === 0x03 ? 8 : img[p] === 0xf9 && (img[p + 1] & 0xfc) === 0x14 && img[p + 2] === 0x0a ? 10 : 0;
      if (!stride || img[p + 3] !== 0xf1 || (img[p + 4] & 0xf0) !== 0xe0 || img[p + 5] !== 0xfc || (img[p + 6] & 0xfc) !== 0xd0) continue;
      let count = null;
      for (let q = p + 11; q < p + 11 + TAB_LOOP_SPAN && count === null; q++) if ((img[q] & 0xf0) === 0xa0 && (img[q] & 3) === (img[q] >> 2 & 3) && img[q + 2] === 0xd4) count = img[q + 1];
      const at = u32(img, p + 7);
      tables.set(`${h8(at)} ${stride} ${count}`, { at, stride, count });
    }
    const table = tables.size === 1 ? [...tables.values()][0] : null;
    if (table === null || table.count === null) throw new Error(`menuViewerRecord: the tab part ${h8(0x50000000 + first)} reads ${tables.size} tab tables (${[...tables.keys()].join(', ')}), want one with its count`);
    const at = table.at - base, icons = [];
    for (let k = 0; k < table.count; k++) icons.push(Array.from({ length: table.stride / 2 - 1 }, (_, c) => imm16(at + table.stride * k + 2 + 2 * c)));
    const all = icons.flat();
    if (new Set(all).size !== all.length) throw new Error(`menuViewerRecord: the tab table ${h8(table.at)}'s icons ${JSON.stringify(icons)} are not distinct`);
    tab = { kind: 'icons', branches: branches.sort((x, y) => x.flags - y.flags), table: icons };
  }
  const subs = [], scrolls = [];
  for (let o = img.indexOf(0x85); o >= 0; o = img.indexOf(0x85, o + 1)) {
    if (imm16(o + 4) !== rec) continue;
    if (bytesAt(img, o, VIEWER_SUB) && VIEWER_SUB_SIZES.includes(img[o + 1]) && callAt(img, o + VIEWER_SUB.length)) subs.push({ at: imm16(o + 10), n: img[o + 1] / 2 });
    if (bytesAt(img, o, VIEWER_SCROLL)) scrolls.push(img[o + 10]);
  }
  if (subs.length !== 1 || scrolls.length !== 1) throw new Error(`menuViewerRecord: ${subs.length} sub-tab parts and ${scrolls.length} scroll word stores for the record at ${rec} of the viewer, want one of each`);
  return { ...sets[0], offset: rec, rows: { r1: h.r1, r2: h.r2 }, labels: h.labels, values: h.values,
    stride: VIEWER_RECORDS_SIZE / VIEWER_ROW_RECORDS, tab, sub: { ...subs[0], scroll: scrolls[0] } };
}

// The touch panel controller's interrupt wait (fact 'touch_int', src/lab/menu.mjs S-TPINTWAIT): the touch driver
// waits for the controller's INT, a GIO pin, with a function of its own that clears a word W when called with d0 1,
// then sleeps 2 ms at a time until `mov (W),d1; cmp 1,d1; beq` finds W 1 or d1 ms have passed on the us clock, and
// returns 1 on the timeout. Two forms of its opening (D):
// - `mov d1,d2; clr d1; mov d1,(4,sp); cmp 1,d0; bne; mov d1,(W)`: E120 0x502d9b0c (W 0x61879784, the poll
//   0x502d9b4c), E122 0x5030c426 (W 0x6189f508), E125 0x5022d4d4, E130 0x50207caf, E133 0x501f8a85; the pin's
//   callback, which the driver's set-up attaches to pin 30 (E120 0x502d99a2: the GIO class-0 set-up and attach
//   0x500647b6 / 0x500647ed, the callback 0x502da12c), stores 1 in W while the driver waits for the INT, and otherwise
//   sets bit 1 of the touch task's flag;
// - `mov d1,a3; mov d0,d2; clr d0; mov d0,(4,sp); mov <pin>,d0; call <enable>; cmp 1,d2; bne; clr d0; mov d0,(W)`,
//   which enables the pin's interrupt first: E144 0x5018a924 (pin 120, W 0x620c662c, the poll 0x5018a972), E148, E137,
//   E142 and E140 pin 120, E139 and E134 pin 88; the callback (E144 0x5018b191, attached to pin 120 by the driver's
//   init 0x5018a7e7 at 0x5018a814) stores 1 in W while the word after it (0x620c6630) is 0, the driver waiting, and
//   otherwise disables the pin and sets bit 1 of the touch task's flag.
// The device open's command list ends in such a wait, 150 ms (E120 0x502d0296, E122 0x50302930, which log "TP INT
// TIME OUT\n" on the timeout; E144 0x50181efb, E125 0x5022a568, E130 0x5020176c, E133 0x501f24be, E134 0x5021139c,
// which log a numbered error, E144 0x37005206 through 0x50041d51), and the touch task's power-up commands wait 40 or
// 100 ms (E144 0x5018a0ca, 0x5018a0fa, 0x5018a158, D). One function of either form with its poll within TP_INT_SPAN
// bytes on each of the 14 bodies named and on E129 and E132 (the first form; the TG-5s' driver has no panel to open,
// src/fw/facts.mjs touchDriver), none on the E143 family, E145 and E118 (X, a byte scan of each expanded image).
// E118's waits are inline, in the loops of its touch task's power-up command list (cmd 4, 0x502e3f5f: 6-byte entries
// from 0x603f1ca4, D): 2 ms sleeps until its INT word getter G, `mov (W),d0; retf`, returns 1 or the entry's ms have
// passed on the us clock, the timeout loading "TP INT TIME OUT\n" (op 5, the call of G at 0x502e3ffd, the load at
// 0x502e400c), and the same polls of G in its bootload and calibration entries (0x502e4028, 0x502e40b0; G 0x502e4764,
// W 0x6187b7e4; G's only callers, X); its pin's callback 0x502e4d0a, which the driver's set-up 0x502e4601 attaches
// to pin 30 at 0x502e462e, stores 1 in W while the word after it (0x6187b7e8) is 0, as E144's (D). The third form is that one: a call of such a getter followed by `cmp 1,d0` within TP_INT_SPAN bytes before a load of
// the trace (wait the call, poll G). Returns {wait, poll, word} (code in disassembly notation, W at run time), or
// undefined where no form is held; throws for two waits.
const TP_INT_SPAN = 0x60;
const TP_INT_OPENINGS = [
  [0x86, 0x04, 0x46, 0x04, 0xa0, 0x01, 0xc9, 0x08, 0xfc, 0x85],                         // ... mov d1,(W)
  [0xf1, 0xe7, 0x82, 0x00, 0x42, 0x04, 0x80, null, 0xdd, null, null, null, null, null, null, 0xaa, 0x01, 0xc9, 0x09, 0x00, 0xfc, 0x81],
];
const TP_INT_TRACE = 'TP INT TIME OUT\n', TP_INT_GETTER = [0xfc, 0xa4, null, null, null, null, 0xde, 0x00, 0x00];
export function touchIntWait(img) {
  const found = [], { base } = imageBase(img);
  for (const s of findString(img, TP_INT_TRACE, { nul: true })) {
    for (const l of loadsOf(img, base + s)) {
      for (let p = l - 1; p >= l - TP_INT_SPAN; p--) {
        const c = callAt(img, p);
        if (!c || p + c.len > l || !bytesAt(img, c.to, TP_INT_GETTER) || !bytesAt(img, p + c.len, [0xa0, 0x01])) continue;
        found.push({ wait: 0x50000000 + p, poll: 0x50000000 + c.to, word: u32(img, c.to + 2) });
        break;
      }
    }
  }
  for (const opening of TP_INT_OPENINGS) {
    for (let w = img.indexOf(opening[0]); w >= 0 && w + opening.length + 4 <= img.length; w = img.indexOf(opening[0], w + 1)) {
      if (!bytesAt(img, w, opening)) continue;
      const word = u32(img, w + opening.length);
      for (let p = w; p < w + TP_INT_SPAN; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
        if (img[p] === 0xfc && img[p + 1] === 0xa5 && u32(img, p + 2) === word && bytesAt(img, p + 6, [0xa5, 0x01, 0xc8])) {
          found.push({ wait: 0x50000000 + w, poll: 0x50000000 + p, word });
          break;
        }
      }
    }
  }
  if (found.length > 1) throw new Error(`touchIntWait: ${found.length} touch INT waits (${found.map((f) => h8(f.wait)).join(', ')}), want one`);
  return found[0];
}

// The touch panel controller's INT pin and its GIO interrupt record (board fact tp_int and fact 'touch_pin',
// src/lab/play.mjs A-TPINT; docs/hle-gaps/4.4.md 4.4.7) on the E144 and E118 families, from the touch driver's set-up
// (D, E144's 0x5018a7e7 and E122's 0x5030c2bc): `mov P,d0; mov 5,d1; call M` (the pin's mode at interrupt level 5), the
// handler record {type 1, 0, C, 0} on the stack with `mov C,d0`, and `mov P,d0; [mov a2,a0;] call R` (its
// registration), C the INT's callback, the function that stores 1 in touchIntWait's word W (`mov 1,d0; mov d0,(W)`).
// The GIO driver's class-0 mode (M itself, or the first entry of the class table M dispatches through, `lsr 24; and 15;
// mov T,a0; mov (Dn,a0),a0; calls (a0)`) maps the pin (its first call), takes its slot (the second) and attaches the
// record's IRQ and handler, with the records at `asl 5,d1; mov d1,a0; add Rec,a0` (32 bytes a slot) and the slot states
// at `udfu01 24,d0; add S,d0` (24 bytes a slot). The pin map in its two forms: E144's reads a variant byte and the
// table T + 8 x variant = {pairs, count} of {from, to} words (`movbu (V),d0` then `add T,a2`), read at variant 0 (the
// byte is BSS, 0 in the lab, as on E139, src/fw/models.mjs); E118's the halfword T + 8 x pin + 2 x core (`asl 3,d2; add
// T,d2`), read at core 0, the core the touch init runs on in the lab. The slot in its two forms: the byte table at `mov
// Tab,a0; movbu (d0,a0),d0` indexed by pin (E144, E122, E118), or the first of N records whose +0 byte is the pin
// (E120, `cmp N,d0; lcs`). The record: {pin, its pin word, IRQ, handler, status, enable, type-0 bit, type-1 bit} (as
// E139's pin 77's, src/fw/models.mjs); +0 must name the mapped pin. shared: another record of the table (as many as the
// slot reset clears) names its status word, a group's. The slot reset, the GIO init's end the lab runs as H-GIOSLOTS:
// `clr d0; clr d1; setlb; extbu d0; udfu01 24,d0; mov d0,a0; add S,a0; mov 255,d0; mov d0,(a0); clr d0; mov
// d0,(4..20,a0)` up to `cmp N,d1; llt` (E139's is 0x500022c3, the override src/fw/models.mjs gives it). preload: the
// reset head's preload rows (resetHead), which hold the data the run-time addresses above name outside the image
// (E144's pair table, E120's records). Returns {board: {pin, word, status, enable, bits, irq, shared}, callback,
// gio_slots} (code in disassembly notation), or undefined where no registration is found (the E143 family, whose driver
// arms pin 110 by another form, given by hand in src/fw/board.mjs; E145, E129, E132: no panel); throws where a step
// finds none or two.
export function touchIntPin(img, preload) {
  const wait = touchIntWait(img);
  if (!wait) return undefined;
  const { base } = imageBase(img), what = (o) => h8(0x50000000 + o);
  const store1 = [0x80, 0x01, 0xfc, 0x81, ...le32(wait.word)], sites = [];
  for (let o = img.indexOf(0x85); o >= 0; o = img.indexOf(0x85, o + 1)) {
    const mode = img[o + 1] === 5 && img[o - 2] === 0x80 ? callAt(img, o + 2) : null;
    if (!mode) continue;
    const pin = img[o - 1];
    for (let q = o + 2 + mode.len; q < o + 0x40; q++) {
      if (img[q] !== 0xfc || img[q + 1] !== 0xcc) continue;
      const cb = u32(img, q + 2) - base;
      if (cb < 0 || cb >= img.length || !Array.from({ length: 0x60 }, (_, k) => cb + k).some((k) => bytesAt(img, k, store1))) continue;
      let reg = null;
      for (let r = q + 6; r < q + 0x20 && !reg; r++) {
        if (img[r] !== 0x80 || img[r + 1] !== pin) continue;
        reg = callAt(img, r + 2) ?? (img[r + 2] === 0x98 ? callAt(img, r + 3) : null);
      }
      if (reg) sites.push({ at: o - 2, pin, cb, mode: mode.to });
    }
  }
  if (!sites.length) return undefined;
  if (sites.length > 1) throw new Error(`touchIntPin: ${sites.length} registrations of a callback storing 1 in the INT word ${h8(wait.word)} (${sites.map((s) => what(s.at)).join(', ')}), want one`);
  const { pin, cb, mode } = sites[0], { board, gio_slots } = gioPin(img, preload, mode, pin, 'touchIntPin');
  return { board, callback: 0x50000000 + cb, gio_slots };
}
// A GIO pin's interrupt record and the slot reset, through the driver's mode function (its offset): touchIntPin's steps
// after the registration, which gives them
function gioPin(img, preload, mode, pin, rule) {
  const { base } = imageBase(img), at = (v) => {
    for (const [file, len, dst] of preload) if (v >= dst && v < dst + len) return file + (v - dst);
    return v - base;
  };
  const word = (v) => u32(img, at(v)), byte = (v) => img[at(v)], what = (o) => h8(0x50000000 + o);
  let c0 = mode;
  if (bytesAt(img, mode, [null, 0xf8, null, 0x18, 0xf8, null, 0x0f])) {
    let t = null;
    for (let k = mode; k < mode + 0x50 && t === null; k++) if (img[k] === 0xfc && (img[k + 1] & 0xfc) === 0xdc && img[k + 6] === 0xf3) t = u32(img, k + 2);
    if (t === null) throw new Error(`${rule}: the mode ${what(mode)} dispatches through no class table`);
    c0 = word(t) - base;
  }
  const calls = [];
  let records = null, states = null;
  for (let k = c0; k < c0 + 0x60; k++) {
    const c = calls.length < 2 ? callAt(img, k) : null;
    if (c) { calls.push(c.to); k += c.len - 1; continue; }
    if (records === null && bytesAt(img, k, [0xf8, 0xc1, 0x05, 0xf1, 0xe4, 0xfc, 0xd0])) records = u32(img, k + 7);
    if (states === null && bytesAt(img, k, [0xf9, 0x14, 0x18, 0xfc, 0xc0])) states = u32(img, k + 5);
  }
  if (calls.length < 2 || records === null || states === null) throw new Error(`${rule}: the class-0 mode ${what(c0)}: ${calls.length} calls, records ${records === null ? 'none' : h8(records)}, states ${states === null ? 'none' : h8(states)}`);
  const [map, slotOf] = calls;
  let mapped = null;
  if (bytesAt(img, map + 3, [0xfc, 0xa8])) {
    for (let k = map; k < map + 0x20 && mapped === null; k++) {
      if (img[k] !== 0xfc || img[k + 1] !== 0xd2) continue;
      const t = u32(img, k + 2), pairs = word(t), n = byte(t + 4);
      mapped = pin;
      for (let i = 0; i < n; i++) if (word(pairs + 8 * i) === pin) { mapped = word(pairs + 8 * i + 4); break; }
    }
  }
  for (let k = map; k < map + 0x20 && mapped === null; k++) {
    if (bytesAt(img, k, [0xf8, 0xc2, 0x03, 0xfc, 0xc2])) { const e = at(u32(img, k + 5) + 8 * pin); mapped = img[e] | img[e + 1] << 8; }
  }
  if (mapped === null) throw new Error(`${rule}: the pin map ${what(map)} in neither form`);
  const look = callAt(img, slotOf)?.to ?? slotOf;
  let slot = null;
  if (bytesAt(img, look, [0xfc, 0xdc, null, null, null, null, 0xf4, 0x00])) slot = byte(u32(img, look + 2) + mapped);
  else if (bytesAt(img, look, [0xf1, 0xe1, 0xfc, 0xcf, 0xff, 0xff, 0x00, 0x00, 0xfc, 0xdc, ...le32(records)])) {
    let k = look + 14;
    while (k < look + 0x40 && !bytesAt(img, k, [0xfa, 0xc8])) k++;
    const n = k < look + 0x40 ? img[k + 2] | img[k + 3] << 8 : 0;
    for (let i = 0; i < n && slot === null; i++) if (byte(records + 32 * i) === mapped) slot = i;
  }
  if (slot === null || slot === 255) throw new Error(`${rule}: pin ${mapped}: no slot by the lookup ${what(look)}`);
  const rec = records + 32 * slot, f = (i) => word(rec + 4 * i);
  if (f(0) !== mapped) throw new Error(`${rule}: the record ${h8(rec)} of slot ${slot} names pin ${f(0)}, not ${mapped}`);
  const reset = [0x00, 0x04, 0xdb, 0x14, 0xf9, 0x14, 0x18, 0xf1, 0xe0, 0xfc, 0xd0, ...le32(states), 0x2c, 0xff, 0x00, 0x60, 0x00,
    0xf8, 0x10, 0x04, 0xf8, 0x10, 0x08, 0xf8, 0x10, 0x0c, 0xf8, 0x10, 0x10, 0xf8, 0x10, 0x14, 0x44, 0x84, 0x15, 0xfa, 0xc9];
  const resets = [];
  for (let o = img.indexOf(0xdb); o >= 0; o = img.indexOf(0xdb, o + 1)) if (bytesAt(img, o - 2, reset)) resets.push(o - 2);
  if (resets.length !== 1) throw new Error(`${rule}: ${resets.length} resets of the slot states ${h8(states)}, want one`);
  const count = img[resets[0] + reset.length] | img[resets[0] + reset.length + 1] << 8;
  let shared = false;
  for (let i = 0; i < count && !shared; i++) shared = i !== slot && word(records + 32 * i + 16) === f(4);
  return { board: { pin: mapped, word: f(1), status: f(4), enable: f(5), bits: [f(6), f(7)], irq: f(2), shared }, gio_slots: 0x50000000 + resets[0] };
}

// The TG bodies' compass (fact 'compass' and board fact compass_int, src/lab/tgsensors.mjs): the GIO pin of the chip's
// data-ready line and what its interrupt starts. The init sets the pin's mode, `mov P,d0; mov 5,d1; call M`, and
// registers a record {type, 0, C} on the stack, `mov 1,d0` (E145) or `clr d0` (the TG-5s) then `mov d0,(8,sp) ... mov
// C,d0; mov d0,(16,sp)`, and prints the string COMPASS_FAILED where the identification is wrong and the sensitivity
// bytes are not read; that string's load with the
// mode call at most COMPASS_SPAN bytes before it is the init (E145 0x500477e3: the mode at 0x5004785f, the string at
// 0x50047897; E129 0x5004720e, 0x5004728a and 0x500472bb, D). Type 1 is the pin's low level, type 0 its high one
// (A-LINKPINS-1), so ready is 0 on E145 and 1 on the TG-5s, the level the task's own check counts as an error once
// the data has been read, when the line should be back (E145 0x500479f1, E129 0x500473dd, D). The callback C disables
// the pin and starts the task COMPASS_MAIN (E145 0x5004851e and 0x5004796a, E129 0x50047daa and 0x500473a9, D) by its
// id word, the one halfword it loads, which holds the id of the object of that name. The init's entry is the last
// called `clr d0; movbu d0,(state)` at most COMPASS_HEAD bytes before the mode; the boot alone calls it (E145
// 0x501851b1, E129 0x50176fb9, D).
// acc_init: the accelerometer module's init on a build whose compass scales its samples by three divisors, which that
// init sets, `mov 1000,d0; movhu d0,(S); movhu d0,(S + 2); movhu d0,(S + 4)`: the function that holds this one form
// (E129 0x5004176f, the form at 0x500417e8, E132 0x5004174b and 0x500417c4), which the boot alone calls, before the
// compass's init (E129 0x50176d9a, D). The compass's task divides by them (E129 0x50041ef3, D). E145 has no such form.
// matrix: the library's correction table (compassbody.mjs), the one address loaded in COMPASS_CODE bytes from the init on
// whose 27 bytes pass its three checks (E145 0x600cfaac at 0x50047e3e, E129 0x604a3c4f at 0x50047747, E132 0x604a7b1f
// at 0x50047723, D). turn: E145's task first puts the chip's three values in another order and negates some, by two
// tables of three bytes in RAM, `mov A,a1; mov A + 3,d0` (0x615a2764, at 0x50047d04, D): the axes 0, 1, 2 and the flags
// 1, 0, 1, X and Z negated. It is the pair with a store, COMPASS_CALL bytes on at most, to the second halfword of the
// record the library gets (`mov R,a0` after the matrix's load; 0x61abe9b0 at 0x50047e98, the store at 0x50047d30): the
// accelerometer's values have a pair of their own (0x500486d8). The TG-5s have none.
// Returns {board: gioPin's, init, callback, gio_slots, id_word, ready, matrix} and, where there is one, turn, acc_init
// and acc_board, the record of the accelerometer's own pin (accelerometerPin below); undefined where
// no such string is loaded so; throws where a step finds none or two.
const COMPASS_FAILED = 'Not success, per_compass_get_asas()', COMPASS_SPAN = 0x40, COMPASS_HEAD = 0x90, COMPASS_TASK = 'COMPASS_MAIN', COMPASS_CODE = 0x1000, COMPASS_CALL = 0x80;
const ACC_TASK = 'ACC_MAIN', ACC_PIN_SPAN = 0x400;
const ACC_SCALES = [0x2c, 0xe8, 0x03, 0xfc, 0x83, null, null, null, null, 0xfc, 0x83, null, null, null, null, 0xfc, 0x83], ACC_SPAN = 0x100;
export function compassPin(img, preload) {
  const rule = 'compassPin', { base } = imageBase(img), sites = [];
  for (const o of findString(img, COMPASS_FAILED)) for (const l of loadsOf(img, base + o)) {
    for (let p = l - COMPASS_SPAN; p < l; p++) {
      const mode = img[p] === 0x80 && bytesAt(img, p + 2, [0x85, 0x05]) ? callAt(img, p + 4) : null;
      if (mode) sites.push({ p, pin: img[p + 1], mode: mode.to, record: p + 4 + mode.len, end: l });
    }
  }
  if (!sites.length) return undefined;
  if (sites.length > 1) throw new Error(`${rule}: ${sites.length} pin modes before the string (${sites.map((x) => h8(0x50000000 + x.p)).join(', ')}), want one`);
  const { p: at5, pin, mode, record, end } = sites[0];
  let init = at5 - 1;
  while (init > at5 - COMPASS_HEAD && !(bytesAt(img, init, [0x00, 0xfc, 0x82]) && callsTo(img, init).length)) init--;
  if (init === at5 - COMPASS_HEAD) throw new Error(`${rule}: no called entry before the mode ${h8(0x50000000 + at5)}`);
  const type = bytesAt(img, record, [0x80, 0x01, 0x42, 0x08]) ? 1 : bytesAt(img, record, [0x00, 0x42, 0x08]) ? 0 : null;
  const cbs = [];
  for (let p = record; p < end; p++) if (img[p] === 0xfc && img[p + 1] === 0xcc && bytesAt(img, p + 6, [0x42, 0x10])) cbs.push(u32(img, p + 2));
  if (type === null || cbs.length !== 1) throw new Error(`${rule}: the record after ${h8(0x50000000 + record)}: type ${type}, ${cbs.length} callbacks`);
  const cb = cbs[0] - base, words = halfLoads(img.subarray(cb, cb + COMPASS_SPAN), null).map((q) => u32(img, cb + q + 2)), at = words[0] - base;
  const id = objectNameId(img, COMPASS_TASK);
  if (words.length !== 1 || !(at >= 0 && at + 2 <= img.length) || id === null || (img[at] | img[at + 1] << 8) !== id) throw new Error(`${rule}: the callback ${h8(0x50000000 + cb)} loads ${words.map(h8).join(', ') || 'no halfword'}, not the id ${id} of ${COMPASS_TASK}`);
  const acc = accInit(img, rule), line = acc && accPinSite(img, acc, rule);
  return { ...gioPin(img, preload, mode, pin, rule), init: 0x50000000 + init, callback: 0x50000000 + cb, id_word: words[0], ready: type ? 0 : 1,
    ...compassBody(img, base, init, rule), ...(acc && { acc_init: 0x50000000 + acc, acc_board: gioPin(img, preload, line.mode, line.pin, rule).board }) };
}
// matrix and turn (compassPin's list above)
function compassBody(img, base, init, rule) {
  const end = init + COMPASS_CODE, imm = (from, to, op, mask = 0xff) => { const out = []; for (let p = from; p < to; p++) if (img[p] === 0xfc && (img[p + 1] & mask) === op) out.push([p, u32(img, p + 2)]); return out; };
  const at = imm(init, end, 0xcc, 0xfc).filter(([, v]) => v >= base && v - base + BODY_BYTES <= img.length && bodyMatrix(img.subarray(v - base, v - base + BODY_BYTES)));
  if (at.length !== 1) throw new Error(`${rule}: correction tables ${at.map(([, v]) => h8(v)).join(', ') || 'none'} in the code from ${h8(0x50000000 + init)}, want one`);
  const records = imm(at[0][0], at[0][0] + COMPASS_CALL, 0xdc).map(([, v]) => v + 2);
  const turns = imm(init, end, 0xdd).filter(([p, v]) => bytesAt(img, p + 6, [0xfc, 0xcc]) && u32(img, p + 8) === v + 3 && imm(p, p + COMPASS_CALL, 0x83).some(([, to]) => records.includes(to)));
  if (turns.length > 1) throw new Error(`${rule}: turns ${turns.map(([p, v]) => `${h8(v)} at ${h8(0x50000000 + p)}`).join(', ')}, want at most one`);
  return { matrix: at[0][1], ...(turns.length && { turn: turns[0][1] }) };
}
// acc_init's offset (compassPin's list above), or undefined
function accInit(img, rule) {
  const scales = findBytes(img, ACC_SCALES).filter((q) => u32(img, q + 11) === u32(img, q + 5) + 2 && u32(img, q + 17) === u32(img, q + 5) + 4);
  const acc = scales.map((q) => entryOf(img, q, ACC_SPAN));
  if (acc.length > 1 || (acc.length && (acc[0] === undefined || callsTo(img, acc[0]).length !== 1))) throw new Error(`${rule}: the accelerometer's scales set at ${scales.map((q) => h8(0x50000000 + q)).join(', ')}, want one place in a function called once`);
  return acc[0];
}
// the pin the accelerometer's init registers (accelerometerPin's list below): its number, the mode function and the
// callback, offsets
function accPinSite(img, start, rule) {
  const { base } = imageBase(img), sites = [];
  for (const f of new Set(accSteps(img, start, ACC_PIN_SPAN).map((p) => callAt(img, p)?.to).filter((t) => t !== undefined))) for (let p = f; p < f + ACC_SPAN; p++) {
    const mode = img[p] === 0x80 && bytesAt(img, p + 2, [0x85, 0x05]) ? callAt(img, p + 4) : null, r = mode && p + 4 + mode.len;
    if (mode && bytesAt(img, r, [0x00, 0x42, 0x04, 0x42, 0x08, 0xfc, 0xcc, null, null, null, null, 0x42, 0x0c, 0x00, 0x42, 0x10, 0x80, img[p + 1]])) sites.push({ p, pin: img[p + 1], mode: mode.to, cb: u32(img, r + 7) - base });
  }
  if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} pins registered by the accelerometer's init ${h8(0x50000000 + start)} (${sites.map((x) => h8(0x50000000 + x.p)).join(', ')}), want one`);
  return sites[0];
}

// The TG-5s' accelerometer (fact 'acc', form 'pin', and board fact acc_int, src/lab/acc.mjs PinAccelerometer;
// docs/model-survey.md finding 202), from the module init that compassPin's acc_init gives. No code reads the sample
// from a cache a task copies, as on the other bodies (accelerometer, src/fw/facts-scan.mjs): the chip's data-ready line
// is a GIO pin, whose interrupt starts a task that reads one sample and ends, and PER_SLOPE, PER_ROTATE and the
// compass each register with the module and read its last sample. E129's, D:
// - one function the init calls sets the pin's mode, `mov P,d0; mov 5,d1; call M`, and registers a record on the
//   stack, `clr d0; mov d0,(4,sp); mov d0,(8,sp); mov C,d0; mov d0,(12,sp); clr d0; mov d0,(16,sp); mov P,d0` (pin 105,
//   0x50041f15..0x50041f30): type 0, the pin's high level, so ready is 1 (as compassPin's)
// - the callback C (0x50042031) disables the pin and starts the task ACC_MAIN by its id word, the one halfword it
//   loads, which holds the id of the object of that name; main is that task's entry (0x50041be9)
// - slope and rotate as accelerometer's (accTasks), the objects PER_SLOPE and PER_ROTATE there
// Read at the port's place of E143's CPU 0 kcb. Returns {form, init, callback, id_word, main, ready, slope, rotate}
// (compassPin reads the pin's record, board fact acc_int), undefined on a body without a compass (no COMPASS_FAILED: E118,
// E120, E122, E130 and E133 have the scales of compassPin's form too, X, and their pins' forms are not read) or without
// such an init; throws where a step finds none or two.
export function accelerometerPin(img, kcb) {
  const rule = 'accelerometerPin', { base } = imageBase(img), init = hasString(img, COMPASS_FAILED) ? accInit(img, rule) : undefined;
  if (init === undefined) return undefined;
  const { cb } = accPinSite(img, init, rule), words = accSteps(img, cb, COMPASS_SPAN).filter((p) => bytesAt(img, p, [0xfc, 0xac])).map((p) => u32(img, p + 2)), at = words[0] - base, id = objectNameId(img, ACC_TASK);
  if (words.length !== 1 || !(at >= 0 && at + 2 <= img.length) || id === null || (img[at] | img[at + 1] << 8) !== id) throw new Error(`${rule}: the callback ${h8(0x50000000 + cb)} loads ${words.map(h8).join(', ') || 'no halfword'}, not the id ${id} of ${ACC_TASK}`);
  const rows = taskRows(img, kcb, rule).filter((r) => r.id === id);
  if (rows.length !== 1) throw new Error(`${rule}: ${rows.length} static tasks ${id}, want one`);
  return { form: 'pin', init: 0x50000000 + init, callback: 0x50000000 + cb, id_word: words[0], main: rows[0].entry, ready: 1, ...accTasks(img, kcb, rule, 'PER_SLOPE', 'PER_ROTATE', true) };
}

// Whether the build holds a touch-panel driver (fact 'touch_panel.driver'; src/lab/display.mjs HAS_TOUCH, which hooks
// the touch I2C functions only on such a build, and src/lab/play.mjs, which runs one without as --touch off): the
// driver's debug callback logs "--- tp_drv_dbg_callback ---", which its code loads (`mov imm32,Rn` of the string's
// run-time address). 17 of the 18 expanded images hold the string once; on 15 one load reads it, on E129 and E132
// (TG-5) none, and E145 (TG-7) holds no "tp_drv_" string at all (X, a string and load count over each image). E145's
// boot calls no touch init where E142's does (E142 0x5002562d `call 0x5016bc11`, the touch init; E145's boot at the
// paired place 0x50021bb4 calls 0x50003014, D), nor do its ports through E142, E140 or E144 place E143's touch I2C
// write and read (X); E129 and E132 hold the open's trace "[TP]OPEN \n" but load it nowhere either (X, touchOpen). A
// proxy (I) for the driver, as those three cameras have no touch panel (their specifications); what a load misses is
// not read.
export const touchDriver = (img) => {
  const { base } = imageBase(img);
  return findString(img, '--- tp_drv_dbg_callback ---').some((o) => loadsOf(img, base + o).length > 0);
};

// Whether the build has a lens mount whose lens the lens driver keeps a record of (fact 'lens.mount'; src/lab/camapp.mjs
// S-LENS, which mounts a lens through that record only on such a build): the camera application's getLensConnection
// (E143 0x504106f8, API 0x20041) answers whether lens 0's record is there, `clr d0; call F,[],4; clr d2; cmp 0,a0;
// beq; mov 1,d2`, through F = `exthu d0; call G,[d2],8; ret [],4`, G the driver's record getter (E143 0x502a96b9 ->
// 0x502ac58c, which reads the record pointer 0xa32caa8c, D). One such test on 15 of the 18 expanded images, none on
// E145 (TG-7), E129 and E132 (TG-5), the three bodies with a built-in lens (X, a byte scan of each image), whose
// application has no API 0x20041 (E145's API entries run 0x2003f, 0x20040, 0x20043, X) and whose images hold none of
// the record dump's field names (L_ZMENCdiv, L_FLwide, L_NAME, X). Throws where two tests are found.
export function lensMount(img) {
  return lensRecordGetter(img) !== undefined;
}
// The driver's record getter G of getLensConnection's test (lensMount's rule; image offset), undefined where no test
// is found; throws for two
function lensRecordGetter(img) {
  const test = [0x08, 0xb0, 0x00, 0xc8, 0x04, 0x8a, 0x01], sites = [];
  for (let o = img.indexOf(0xdd, 1); o >= 0 && o + 7 + test.length <= img.length; o = img.indexOf(0xdd, o + 1)) {
    if (img[o - 1] !== 0x00 || img[o + 5] !== 0x00 || img[o + 6] !== 0x04) continue;
    if (!test.every((b, k) => img[o + 7 + k] === b)) continue;
    const f = callAt(img, o).to;
    if (f >= 0 && img[f] === 0x1c && callAt(img, f + 1) && img[f + 1 + callAt(img, f + 1).len] === 0xdf) sites.push({ at: o - 1, getter: callAt(img, f + 1).to });
  }
  if (sites.length > 1) throw new Error(`lensMount: ${sites.length} lens record tests (${sites.map((s) => (0x50000000 + s.at).toString(16)).join(', ')})`);
  return sites[0]?.getter;
}

// The built-in lens's focal length now, as a still's Exif takes it (fact 'lens.focal'; src/lab/camapp.mjs lens_focal,
// S-ZOOMNO, S-ZOOMDRV): {getter, table: {first, row}, zoom?: {word, init}, position?: {word, table}}, null where the rule reads none (the 16 bodies with a lens mount, X). The
// EXIF set stores FocalLength from one call, `call G,[],4; mov (8,sp),a0; add F,a0; mov d0,(a0); mov 100,d0; mov
// d0,(4,a0)`, F the EXIF tag table's FocalLength (0x920a) offset in its parameter block: G answers the focal length in
// hundredths of a mm (D: E145 G 0x500f4e9d at 0x502edd6c, F 4184; E129 0x500e476b at 0x502d9732 and E132 0x500e470e at
// 0x502dba13, F 1880). E145's G (through 0x500f4943) looks up the zoom number of the position word 0x61c67b3e
// (0x500f1bea: the count of the table 0x601b1f38's 21 positions 0, 3, 8 .. 100 at or below it, 1 at 0) in the table
// 0x601b278c, 56 bytes a zoom number, its column by setting 17649 (0x500f4ba1: the converter lenses, I); the lens's setup
// writes the word 0 (0x500e8bf8, 0x500e8d23), its zoom commands others (0x500e91dd, 0x500e92c2). The TG-5's G reads the
// zoom number itself, a byte (`movbu (Z),d0` before its first return: E129 and E132 0x625af788) times 52 into the table
// 0x6058365c (E132 0x605836bc), its column by setting 17649; zoom gives Z and the function that stores 1 there first,
// `mov 1,d0; movbu d0,(Z)` at a call's target (E129 0x500e5a69, E132 0x500e5a0c, D: the lens module's variable init,
// which the lens init calls, E129 0x500e41af and E132 0x500e4152, the boot's calls at 0x50022c6c and 0x50022d28 after
// its trace "1_p"). E145's G loads no byte in that form (a one-call wrapper): no zoom, but position, the position word and
// the table of the zoom numbers' positions (21 halfwords), read along its calls: G's first call (0x500f4943), that
// function's first (0x500e95f3), which opens `movhu (P),d0; call N`, and N's `mov T,a0`. table gives where the focal
// lengths themselves are, a u32 a zoom number, first the zoom number 1's and row the bytes to the next: the lookup's last
// arm, the one no value of setting 17649 picks (the camera's own lens, column 0), `mul R,dn; add T,dn; mov dn,a0; mov
// (D,a0),d0` right before its return, first = T + D + R (E145 0x500f4993 in 0x500f4943, E129 0x500e47c1, E132
// 0x500e4764, D). The values are the firmware's: the lab reads them there when a session starts (play.mjs builtinSteps).
// Throws where two stores of the form are found, or two such inits, or where the lookup does not end in that arm.
export function builtinFocal(img) {
  const u16 = (o) => img[o] | img[o + 1] << 8, dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) return null;
  let lo = dtTag[0], focal;
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12 && focal === undefined; o += 12) if (u16(o) === 0x920a) focal = u32(img, o + 8);
  if (focal === undefined || focal > 0xffff) return null;
  const store = [0x5c, 0x08, 0xfa, 0xd0, focal & 0xff, focal >> 8, 0x60, 0x80, 0x64, 0xf8, 0x10, 0x04], sites = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    if (img[o + 5] === 0x00 && img[o + 6] === 0x04 && bytesAt(img, o + 7, store)) sites.push({ at: o, to: callAt(img, o).to });
  }
  if (sites.length > 1) throw new Error(`builtinFocal: ${sites.length} FocalLength stores from a call (${sites.map((s) => h8(0x50000000 + s.at)).join(', ')}), want one`);
  if (!sites.length) return null;
  const g = sites[0].to;
  let word;
  // the lookup's last arm: `mul R,dn; add T,dn; mov dn,a0; mov (D,a0),d0`, then at most one instruction and the return
  const focalTable = (fn) => {
    let p = fn;
    while (p >= 0 && p < fn + 0x100 && !isRet(img, p)) {
      const n = img[p + 1] & 3;
      if (bytesAt(img, p, [0xf9, n, null, 0xfc, 0xc0 | n, null, null, null, null, 0xf1, 0xe0 | n << 2, 0xf8, 0x00, null])) {
        const end = p + 14, after = isRet(img, end) ? end : end + insnLength(img[end], img[end + 1]), row = img[p + 2];
        if (isRet(img, after)) return { first: (u32(img, p + 5) + (img[p + 13] << 24 >> 24) + row) >>> 0, row };
      }
      p += insnLength(img[p], img[p + 1]);
    }
    throw new Error(`builtinFocal: the zoom table's lookup ${h8(0x50000000 + fn)} does not end in a read of its first column`);
  };
  for (let p = g; p < g + 0x100 && !isRet(img, p) && word === undefined; p += insnLength(img[p], img[p + 1])) if (img[p] === 0xfc && img[p + 1] === 0xa8) word = u32(img, p + 2);
  if (word === undefined) {
    const lookup = callAt(img, g)?.to ?? -1, at = callAt(img, lookup)?.to ?? -1, count = at >= 0 && bytesAt(img, at, [0xfc, 0xac]) ? callAt(img, at + 6)?.to ?? -1 : -1;
    let table;
    for (let p = count; count >= 0 && p < count + 0x20 && !isRet(img, p) && table === undefined; p += insnLength(img[p], img[p + 1])) if (img[p] === 0xfc && img[p + 1] === 0xd0) table = u32(img, p + 2);
    return { getter: 0x50000000 + g, table: focalTable(lookup), ...(table !== undefined && { position: { word: u32(img, at + 2), table } }) };
  }
  const set = [0x80, 0x01, 0xfc, 0x82, ...le32(word)], inits = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) if (bytesAt(img, o, set) && callsTo(img, o).length) inits.push(o);
  if (inits.length > 1) throw new Error(`builtinFocal: ${inits.length} called functions that open storing 1 at the zoom byte ${h8(word)}, want one`);
  return { getter: 0x50000000 + g, table: focalTable(g), ...(inits.length && { zoom: { word, init: 0x50000000 + inits[0] } }) };
}

// How a still's Exif gets its exposure and its focal length where the EXIF set does not run whole (fact 'exif_shot',
// src/lab/rec.mjs exif_values; docs/model-survey.md finding 175): the E144 family, the E118 family, the TG-7 and TG-5s
// (recFileQueue's, recFileInline's and recFileFrame's bodies; on E143, E146 and E147 the set runs natively, so the
// fact is not read there). D on every one of the 16 images, addresses E144's unless named:
// - the EXIF set stores ExposureTime for a bulb shot from the measured time, `mov (8,sp),a0; mov 10,d1; mov
//   (T,a0),d0; add ET,a0; clr d2; mov d2,mdr; divu d1,d0; mov d0,(a0); mov 100,d0; mov d0,(4,a0); bra END` (0x5030de9a;
//   E122 0x5052debd, E145 0x502edb79), ET the tag table's 0x829a, and else from the record's Tv by the last call before
//   END: tv.fn (0x5042357d; a0 the tag, d0 Tv, d1 the lower and a1 the upper limit, (4,sp) the exposure step), whose
//   limits are the record's halfwords, `movhu (LO,a0),d1; movhu (HI,a0),d2`
// - FNumber, the tag table's 0x829d, by the first call after its address is made behind END: av.fn (0x5042360a, the
//   same arguments with Av: d1 the lens's open aperture and a1 the one shown for it, which it takes for an Av at the first
//   or not above the second, E145 0x503f1862), the two the record's in the same form, or on the bodies with a built-in
//   lens what two functions without arguments answer, a1's first, stored at the same two halfwords (E145 0x500f4f3c,
//   0x500f4efb at 0x502edbe5 and 0x502edbf4; X: 512 and 530, F2.0)
// - who writes those limits: TAKE's shot-record fill, in one run (0x502a7739; E122 0x50232883): settings 49418 and
//   50026 by the settings read S into Av's, then `mov LO,a0; add; mov HI,a1; add; call RANGE` for Tv's (TAKE_EXPOSE's shutter
//   range, 0x50442d5e: two halfword copies); the offsets must be the set's
// - the step is setting 35818's, which the same fill keeps in the record (0x502a847a, +28892, the halfword the set
//   reads: on all but the E118 family, whose set reads the setting itself into its frame)
// - ISO, 0x8827, by rec_bracket_after_trig: `exth d2; mov d2,d0; call C; mov d0,dn; movhu dn,(ISO,am)`, C (0x5043acb0)
//   the nominal ISO of an Sv: the record's (+28866), which TAKE's shot-record fill takes from its own state, not from a
//   setting (0x502a845a; E122 0x502336e9)
// - FocalLength, 0x920a, is TAKE's lens step's where the lens is on a mount: `call G,[],4; <a0 = record + FL>; mov
//   d0,(a0)` and the denominator 1 (0x500e5270, d2 1 from 0x500e5234; E122 0x501552e1 and three more, one for a kind of
//   lens), G (0x500ee2b5) the focal length in mm of the lens status record in a0, whose twin behind it (0x500ee2bd)
//   takes the first mount's record itself: focal.getter. On a built-in lens it is the EXIF set's, hundredths of a mm
//   (builtinFocal)
// - Orientation, 0x0112, on all but the E118 family's three (no such code; they have no accelerometer the lab knows):
//   the set keeps 6, 3 and 8 of the record's halfword F and writes 1 for anything else, `add F,a0; movhu (a0),d0; cmp
//   6,d0; beq; cmp 3,d0; beq; cmp 8,d0; bne` into the block at the tag's offset (0x5030df0e..0x5030df2e; E143's own at
//   0x5042c428), as takepic stored it: `call G; movhu d0,(F,a3)` (0x502a871b, or `mov d2,a0` between them, E139
//   0x502a3610), G PER_ROTATE's getter (0x50050843, fact 'acc' rotate.get): every store of F right after a call is
//   after one of G.
//   (A halfword of 115 in another of the record's fields, a setting's, makes it 1 after that; E143 0x5042c44c: its
//   meaning is not read)
// Returns {settings, step, tv: {at, fn}, range, av: {at, fn, limits}, iso: {at, fn}, focal: {at, getter, den},
// orientation: {at, field, getter} or none}, limits the two settings' ids [d1's, a1's] or the two functions {open,
// shown}; undefined where the image holds no bulb store of the form.
// Throws where a form is missing or found twice, or where the set's limits are not at the fill's offsets.
const SHOT_TAGS = { tv: 0x829a, av: 0x829d, iso: 0x8827, focal: 0x920a }, SHOT_LIMITS = [0xc10a, 0xc36a], SHOT_STEP = 0x8bea;
const SHOT_BULB = [0x5c, 0x08, 0x85, 0x0a, 0xfa, 0x00, null, null, 0xfa, 0xd0, null, null, 0x08, 0xf2, 0xfa, 0xf2, 0x74, 0x60, 0x80, 0x64,
  0xf8, 0x10, 0x04, 0xca, null];
const SHOT_FILL = [0xfc, 0xcc, SHOT_LIMITS[0] & 0xff, SHOT_LIMITS[0] >> 8, 0, 0, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf1, null, 0xfa, 0x70, null, null,
  0xfc, 0xcc, SHOT_LIMITS[1] & 0xff, SHOT_LIMITS[1] >> 8, 0, 0, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf1, null, 0xfa, 0x70, null, null,
  0x24, null, null, 0xf1, null, 0x25, null, null, 0xf1, null, 0xdd];
const SHOT_AV_SPAN = 0x180, SHOT_TURN_TAG = 0x112;
const SHOT_TURN = [0xfa, 0xd0, null, null, 0xf0, 0x60, 0xa0, 0x06, 0xc8, 0x0a, 0xa0, 0x03, 0xc8, 0x06, 0xa0, 0x08, 0xc9, 0x0a, 0xf0, 0x60, 0x5c, null, 0x20, null,
  0xca, 0x08, 0x5c, null, 0x80, 0x01, 0x20, null, 0xf0, 0x70];
function shotTurn(img, at, rule) {
  const D = (o) => h8(0x50000000 + o), o = oneAt(img, SHOT_TURN, rule, 'choices of the Orientation');
  if (o === null) return undefined;
  if (img[o + 23] !== at || img[o + 31] !== at) throw new Error(`${rule}: the Orientation's choice ${D(o)} writes at +${img[o + 23]} and +${img[o + 31]}, not the tag's +${at}`);
  const field = img[o + 2] | img[o + 3] << 8, getters = new Set();
  for (let p = img.indexOf(0xfa); p >= 0; p = img.indexOf(0xfa, p + 1)) {
    if ((img[p + 1] & 0xfc) !== 0x70 || img[p + 2] !== img[o + 2] || img[p + 3] !== img[o + 3]) continue;
    for (const end of [p, ...(img[p - 2] === 0xf1 && img[p - 1] === 0xe8 ? [p - 2] : [])]) {
      for (const n of [7, 5]) { const c = callAt(img, end - n); if (c?.len === n && c.to > 0 && c.to < img.length) getters.add(c.to); }
    }
  }
  if (getters.size !== 1) throw new Error(`${rule}: the record's orientation +${field} is stored from ${getters.size} functions (${[...getters].map(D).join(', ')}), want one`);
  return { at, field, getter: 0x50000000 + [...getters][0] };
}
// The offset in the shot's record of the bulb store's ExposureTime, [n / 10, 100] of a measured time of n ms, for the
// bodies whose EXIF set the lab runs, which exifShot is not asked on: SHOT_BULB with the measured time beyond 16 bits of
// offset (E143 0x5042c3a6: +38212, stored at +4152 from 0x5042c3b0)
const SHOT_BULB_FAR = [...SHOT_BULB.slice(0, 4), 0xfc, 0x00, null, null, 0, 0, ...SHOT_BULB.slice(8)];
export function exifTimeAt(img) {
  const o = oneAt(img, SHOT_BULB_FAR, 'exifTimeAt', 'bulb stores of ExposureTime');
  if (o === null) throw new Error('exifTimeAt: no bulb store of ExposureTime');
  return img[o + 12] | img[o + 13] << 8;
}
export function exifShot(img) {
  const rule = 'exifShot', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8, half = (v) => [v & 0xff, v >> 8];
  const dt = oneAt(img, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0], rule, 'EXIF DateTime tag entries');
  if (dt === null) return undefined;
  let lo = dt;
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dt - lo < REC_TAG_SPAN * 12) lo -= 12;
  const tag = {};
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) for (const [k, id] of [...Object.entries(SHOT_TAGS), ['turn', SHOT_TURN_TAG]]) if (tag[k] === undefined && u16(o) === id) tag[k] = u32(img, o + 8);
  if (Object.keys(SHOT_TAGS).some((k) => !(tag[k] <= 0xffff))) return undefined;
  const bulb = oneAt(img, SHOT_BULB.with(10, tag.tv & 0xff).with(11, tag.tv >> 8), rule, 'bulb stores of ExposureTime');
  if (bulb === null) return undefined;
  // the last call that ends at END, and the first behind the f-number's address
  const end = bulb + SHOT_BULB.length - 2 + img[bulb + SHOT_BULB.length - 1], from = bulb + SHOT_BULB.length;
  const inImage = (c) => c && c.to > 0 && c.to < img.length, tvs = [5, 7].map((n) => end - n).filter((o) => o >= from && inImage(callAt(img, o)) && callAt(img, o).len === end - o);
  if (tvs.length !== 1) throw new Error(`${rule}: ${tvs.length} calls end where the bulb store ${D(bulb)} goes on, ${D(end)}, want one`);
  let fn = end;
  while (fn < end + SHOT_AV_SPAN && !(img[fn] === 0xfa && (img[fn + 1] & 0xec) === 0xc0 && u16(fn + 2) === tag.av)) fn++;
  let av = fn + 4;
  while (av < end + SHOT_AV_SPAN && !((img[av] === 0xdd || img[av] === 0xcd) && inImage(callAt(img, av)))) av++;
  if (av >= end + SHOT_AV_SPAN) throw new Error(`${rule}: no conversion of the f-number behind ${D(end)}`);
  const tvFn = callAt(img, tvs[0]).to, avFn = callAt(img, av).to;
  if (tvFn === avFn) throw new Error(`${rule}: Tv and Av go through one function ${D(tvFn)}`);
  // TAKE's fill of the limits, and the set's reads of them
  const fill = oneAt(img, SHOT_FILL, rule, 'fills of the exposure limits');
  if (fill === null) throw new Error(`${rule}: no fill of the exposure limits`);
  const S = callAt(img, fill + 9).to, avLimits = [u16(fill + 20), u16(fill + 42)], tvLimits = [u16(fill + 45), u16(fill + 50)];
  if (callAt(img, fill + 31).to !== S) throw new Error(`${rule}: the limits' fill ${D(fill)} reads its settings by two functions`);
  const reads = ([a, b], x, y) => oneAt(img, [0xfa, 0x64, ...half(a), 0xfa, 0x68, ...half(b)], rule, 'reads of the limits', x, y) !== null;
  if (!reads(tvLimits, from, end)) throw new Error(`${rule}: the EXIF set does not read Tv's limits +${tvLimits.join(', +')} before ${D(end)}`);
  let limits = SHOT_LIMITS;
  if (!reads(avLimits, end, av)) {
    const own = oneAt(img, [0xdd, null, null, null, null, 0x00, 0x04, 0x5e, 0x08, 0xfa, 0xd2, ...half(avLimits[1]), 0xf0, 0x72, 0xdd, null, null, null, null, 0x00, 0x04, 0x5c, 0x08, 0x81,
      0xfa, 0x74, ...half(avLimits[0])], rule, 'stores of the lens\'s Av limits', end, av);
    if (own === null) throw new Error(`${rule}: the EXIF set neither reads Av's limits +${avLimits.join(', +')} nor stores them before ${D(av)}`);
    limits = { open: 0x50000000 + callAt(img, own + 15).to, shown: 0x50000000 + callAt(img, own).to };
  }
  // the ISO's store, and the focal length's
  const isos = [], focals = [];
  for (let o = img.indexOf(0x1a); o >= 0; o = img.indexOf(0x1a, o + 1)) {
    const c = img[o + 1] === 0x88 ? callAt(img, o + 2) : null, p = c && o + 2 + c.len;
    if (inImage(c) && (img[p] & 0xfc) === 0x80 && img[p + 1] === 0xfa && (img[p + 2] & 0xf0) === 0x70 && u16(p + 3) === tag.iso) isos.push({ at: o, fn: c.to });
  }
  if (isos.length !== 1) throw new Error(`${rule}: ${isos.length} stores of an Sv's ISO (${isos.map((x) => D(x.at)).join(', ')}), want one`);
  const turn = shotTurn(img, tag.turn, rule), own = builtinFocal(img);
  if (!own) {
    // (one store for each kind of lens: every one of them after a call of the one function)
    const F = half(tag.focal), forms = [[0x24, ...F, 0xf1, null, 0x60, 0xf8, 0x18, 0x04], [0x5c, null, 0xfa, 0xd0, ...F, 0x60, 0x80, 0x01, 0xf8, 0x10, 0x04]];
    for (const f of forms) {
      for (let o = img.indexOf(f[0]); o >= 0; o = img.indexOf(f[0], o + 1)) {
        if (!bytesAt(img, o, f) || img[o - 1] !== 0x04 || img[o - 2] !== 0x00) continue;
        const c = img[o - 7] === 0xdd ? callAt(img, o - 7) : img[o - 5] === 0xcd ? callAt(img, o - 5) : null;
        if (inImage(c) && !focals.includes(c.to)) focals.push(c.to);
      }
    }
    if (focals.length !== 1) throw new Error(`${rule}: the lens's focal length is stored from ${focals.length} functions (${focals.map(D).join(', ')}), want one`);
    if (!bytesAt(img, focals[0], [0xcd, null, null, null, null, 0xdf, 0x00, 0x04, 0x00, 0xdd])) throw new Error(`${rule}: no first mount's focal length behind ${D(focals[0])}`);
  }
  return {
    settings: 0x50000000 + S, step: SHOT_STEP,
    tv: { at: tag.tv, fn: 0x50000000 + tvFn }, range: 0x50000000 + callAt(img, fill + 54).to,
    av: { at: tag.av, fn: 0x50000000 + avFn, limits }, iso: { at: tag.iso, fn: 0x50000000 + isos[0].fn },
    focal: own ? { at: tag.focal, getter: own.getter, den: 100 } : { at: tag.focal, getter: 0x50000000 + focals[0] + 8, den: 1 },
    ...(turn && { orientation: turn }),
  };
}

// The peripheral rails' power control, PER_PCNT, that a body's lens power-on asks for its power (fact 'rail_control',
// src/lab/rails.mjs; docs/hle-gaps/4.4.md 4.4.21): init, the called function, right after another's end, that names its
// queue QPERPCONT (E148 0x60070c86 at run time, called by the boot, the load 0x60070d37), task, the static task whose
// entry is the next after it (0x60070e3e), sio_regs (sioRegs, facts-scan.mjs), and channel, PER_SIO's channel of the
// power IC, from the configuration of its driver behind the task, `mov CH,d0; movbu d0,(X); clr d0; movbu d0,(X+1); mov
// cb,d0; mov d0,(X+16)` (E144 0x50050166: 11; E142 0x5004ca5a: 10; E125 0x500517ee: 6; D), or null where that is no
// channel PER_SIO has (E134 0x500519d0: 119; its task asks the sub-CPU for the IC, src/lab/scpudev.mjs). undefined
// without the queue's name
const RAIL_QUEUE = 'QPERPCONT', RAIL_SPAN = 0x200, RAIL_IC_SPAN = 0x2000, SIO_CHANNELS = 16;
const RAIL_IC = [0x80, null, 0xfc, 0x82, null, null, null, null, 0x00, 0xfc, 0x82, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0x81];
export function railControl(img, kcb) {
  const { base } = imageBase(img), names = findString(img, RAIL_QUEUE, { nul: true }).map((o) => (base + o) >>> 0);
  if (!names.length) return undefined;
  const loads = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) if (names.includes(loadAt(img, p))) loads.push(p);
  if (loads.length !== 1) throw new Error(`railControl: ${loads.length} loads of ${RAIL_QUEUE}, want one`);
  const at = loads[0], calls = callsWhere(img, (t) => t < at && at - t <= RAIL_SPAN && isRet(img, t - 3)), init = Math.max(...calls.map((c) => c.to));
  const tasks = taskRows(img, kcb, 'railControl').map((r) => r.entry).filter((e) => e - 0x50000000 > at && e - 0x50000000 - at <= RAIL_SPAN);
  if (!calls.length || tasks.length !== 1) throw new Error(`railControl: ${calls.length} calls of the init before ${h8(0x50000000 + at)} and ${tasks.length} static tasks after it, want some and one`);
  const ics = [], from = tasks[0] - 0x50000000;
  for (let p = img.indexOf(0x80, from); p >= 0 && p - from < RAIL_IC_SPAN; p = img.indexOf(0x80, p + 1)) {
    const x = bytesAt(img, p, RAIL_IC) ? u32(img, p + 4) : null;
    if (x !== null && u32(img, p + 11) === x + 1 && u32(img, p + 23) === x + 16) ics.push(img[p + 1]);
  }
  if (ics.length !== 1) throw new Error(`railControl: ${ics.length} configurations of the power IC's driver behind ${h8(tasks[0])}, want one`);
  return { init: 0x50000000 + init, task: tasks[0], sio_regs: sioRegs(img, 'railControl'), channel: ics[0] < SIO_CHANNELS ? ics[0] : null };
}

// The lens driver's entry points and flags that the native lens runs (fact 'lens_driver', src/lab/lens.mjs; docs/
// hle-gaps/4.4.md 4.4.2), read at the port's places of E143's CPU 0 kcb (KCB0_E143), OlyTaSt (OLYTAST_E143), OlyQeRd
// (OLYQERD_E143) and LENS_COMMAND's queue-id word (LENS_COMMAND_QUEUE_E143 0x60043226, the module queue 0x31 of the
// target table, src/lab/camapp.mjs MODULE_QUEUE_WORDS). D on E143, from its code:
// - tasks [LENS_MAIN, LENS_COMMAND, LENS_ASKDATA]: the boot starts LENS_MAIN and LENS_ASKDATA right after the lens
//   module init, each `movhu (W),d0; [mov imm32,a2;] exth d0; call OlyTaSt; mov <its name>,a0` (E143 0x50024aca and
//   0x50024ae9, the names "LENS_MAIN" and "LENS_ASKDATA" with their NUL, the trace's), W the task's id word: the entry
//   of the static task (taskRows) of the id W holds (0x5c 0x502a5e37 and 0x5a 0x502a8193, the table's rows at
//   0x50018ac0 and 0x50018a88). LENS_COMMAND, which another init starts by its id word alone (0x501e9b6e), is the
//   static task that runs, with no return between, to a receive on its queue, the queue-id word's `movhu (Q),d0` with
//   OlyQeRd its first call (task 0x5b, 0x50115a08, the row at 0x50018aa4: the load at 0x50115a2a); exec_queue:
//   LENS_MAIN's queue LENS_EXEC, its entry's first such receive (0x502a5e55)
// - module_init: the call before LENS_MAIN's start and the trace before it, `call I; mov T,a0; call; movhu (W),d0`
//   (0x50024ab6); cache_init, task_vars: USTART_L's lens data cache load and task variables, `call C; mov T,a0; call;
//   call V` (0x5002420e, 0x50024222), V the function whose instructions run to the return that ends right before
//   LENS_MAIN's entry (0x502a5dff, its `ret [],8` at 0x502a5e34)
// - flags {valid, attach, ready, lock}: lens 0's data-valid and attach flags (byte arrays by lens), whose accessors
//   lie four in a row, valid's setter and getter, then attach's, `extbu d0; mov F,a0; movbu d1,(d0,a0)` to set and `movbu
//   (d0,a0),d0` to get, each then `retf` (0x501269fc..0x50126a2b); the attach getter is the first call of the record
//   getter that getLensConnection's test calls (lensRecordGetter, 0x502ac597). ready, the sync layer's lens-ready
//   byte: its getter and clearer, `movbu (R),d0; retf; clr d0; movbu d0,(R); retf` (0x502c41a7, 0x502c41b0), end
//   right before the predicate on the lens (0x502c41ba) that the state poll's completion calls before it writes 1 to
//   R, `mov 1,d0; movbu d0,(R)` within READY_SPAN bytes of the call (0x502c38ef, the store 0x502c3944)
//   lock, the halfword the lens power-on path keeps the lens lock switch in (0x502c091e: 1 where LLPSW, 0x5014c015
//   (0x121c), does not answer 0; 0x502c0a8f and 0x502c0a29 set and clear it later): its getter and that of the byte
//   after it, `movhu (L),d0; retf; movbu (L+2),d0; retf` (0x502c0af8, 0x502c0b01), the one such pair of which a caller
//   goes on to the attach getter for lens 0, `clr d0; call` within LOCK_SPAN bytes (the lens state 0x50127ba2, at
//   0x50127bd3 and 0x50127bdf). Where no caller does so (E134, E125: their lens state asks the halfword alone),
//   the one the lens state asks (lensLock, the same halfword as this rule's on every body both read, X)
//   Where no predicate follows a ready pair (E142, E140), the byte of the pair that a completion sets right before a call
//   with 16, `mov 1,d0; movbu d0,(R); mov 16,d0; call` (E142 0x501e3f7a, its pair 0x501e3fb4), as one or more of the
//   completions of every body of the E144 family do (X)
// - cache_area [base, size]: the lens data caches' NAND, the rows {u32 base, u32 size, 0, 0} of the flash area
//   driver's lens-cache table that follow one another from its first, `asl 4,d2; mov d2,a1; add T,a1; mov a1,(abs32)`
//   (0x501a9597, T 0x602a4a24: 7 areas of 0x40000 from 0x416e0000; a string follows the table), or with the size's load
//   between, `asl 4,d1; mov d1,a1; mov (n,sp),d1; add T,a1; mov a1,(abs32)` (E125 0x50157aaa, 7 areas of 0x40000 from
//   0x46f20000)
// On E146 and E147 every one of them reads (X: their code at the places, the boot starts and USTART_L's calls in
// E143's shapes; the same 15 frames of the lens's start, docs/hle-gaps/4.4.md 4.4.2). Returns {module_init, cache_init,
// task_vars, tasks, exec_queue, flags, cache_area} (disassembly notation, run-time words), or undefined where a part
// is not found in E143's shape; throws for a part found twice.
const LENS_FLAG_GET = [0x14, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x00, 0xde, 0x00, 0x00];
const LENS_FLAG_SET = [0x14, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x50, 0xde, 0x00, 0x00];
const LENS_READY_PAIR = [0xfc, 0xa8, null, null, null, null, 0xde, 0x00, 0x00, 0x00, 0xfc, 0x82, null, null, null, null, 0xde, 0x00, 0x00];
const LENS_LOCK_PAIR = [0xfc, 0xac, null, null, null, null, 0xde, 0x00, 0x00, 0xfc, 0xa8, null, null, null, null, 0xde, 0x00, 0x00], LOCK_SPAN = 20;
const LENS_CACHE_TABLE = [0xf8, 0xc2, 0x04, 0xf1, 0xe9, 0xfc, 0xd1, null, null, null, null, 0xfc, 0x84];
const LENS_CACHE_TABLE_D1 = [0xf8, 0xc1, 0x04, 0xf1, 0xe5, 0x59, null, 0xfc, 0xd1, null, null, null, null, 0xfc, 0x84];
const LENS_TASK_SPAN = 0x80, LENS_VARS_SPAN = 0x100, READY_SPAN = 0x80, RECEIVE_WALK = 6;
// Whether the `movhu (Q),d0` at offset p is a receive: its first call within RECEIVE_WALK instructions is OlyQeRd
function isReceive(img, p, qerd) {
  if (!bytesAt(img, p, [0xfc, 0xac])) return false;
  for (let q = p, k = 0; k < RECEIVE_WALK; k++) {
    const c = callAt(img, q);
    if (c) return 0x50000000 + c.to === qerd;
    q += insnLength(img[q], img[q + 1]);
  }
  return false;
}
export function lensDriver(img, { kcb, taSt, qerd, commandQueue, lock = null }) {
  const { base } = imageBase(img), rows = taskRows(img, kcb, 'lensDriver'), byId = new Map(rows.map((r) => [r.id, r.entry]));
  // the boot's starts: the name's load right after `movhu (W),d0; [mov imm32,a2 or a3;] exth d0; call OlyTaSt`
  const names = ['LENS_MAIN', 'LENS_ASKDATA'], addr = new Map(names.flatMap((n) => findString(img, n, { nul: true, after: true }).map((o) => [(base + o) >>> 0, n])));
  // one walk of the fc-prefixed instructions: the names' loads, LENS_COMMAND's queue word's loads and the getter-clearer
  // pairs of a byte (the ready byte's candidates) and the getter pairs of a halfword and the byte after it (the lock's)
  const loads = new Map(names.map((n) => [n, []])), commandLoads = [], pairs = [], lockGets = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    const v = loadAt(img, p), o2 = img[p + 1];
    if (v !== null && addr.has(v)) loads.get(addr.get(v)).push(p);
    else if (o2 === 0xac && u32(img, p + 2) === commandQueue) commandLoads.push(p);
    else if (o2 === 0xac && bytesAt(img, p, LENS_LOCK_PAIR) && u32(img, p + 11) === u32(img, p + 2) + 2) lockGets.push(p);
    else if (o2 === 0xa8 && bytesAt(img, p, LENS_READY_PAIR) && u32(img, p + 2) === u32(img, p + 12)) pairs.push(p);
  }
  const start = (name) => {
    const found = [];
    for (const p of loads.get(name)) {
      const c = [5, 7].map((len) => [p - len, callAt(img, p - len)]).find(([at, x]) => x?.len === p - at && 0x50000000 + x.to === taSt);
      if (!c || img[c[0] - 1] !== 0x18) continue;
      const w = [c[0] - 7, c[0] - 13].find((q) => bytesAt(img, q, [0xfc, 0xac]) && (q === c[0] - 7 || (img[q + 6] === 0xfc && (img[q + 7] === 0xde || img[q + 7] === 0xdf))));
      if (w !== undefined) found.push({ at: w, word: u32(img, w + 2) });
    }
    if (found.length > 1) throw new Error(`lensDriver: ${found.length} starts of ${name} (${found.map((f) => h8(0x50000000 + f.at)).join(', ')}), want one`);
    if (!found.length) return undefined;
    const { at, word } = found[0], id = img[word - base] | img[word - base + 1] << 8;
    return byId.has(id) ? { at, entry: byId.get(id) } : undefined;
  };
  const main = start('LENS_MAIN'), ask = start('LENS_ASKDATA');
  if (!main || !ask) return undefined;
  // the module init: `call I,[],8; mov T,a0; call` before LENS_MAIN's start, T an immediate or, as E148 has it, a data
  // register the trace's text was loaded into before (`mov d2,a0`). E129, E132 and E145 have that second form and more
  // than one candidate for a task or a flag below (X): what theirs are is not read, so no lens driver is given for them
  const later = !bytesAt(img, main.at - 13, [0xfc, 0xdc]);
  const init = [[20, 13, [0xfc, 0xdc]], [16, 9, [0xf1, 0xe8]]].filter(([, load, pat]) => bytesAt(img, main.at - load, pat)).map(([at]) => callAt(img, main.at - at))[0];
  if (init?.len !== 7 || callAt(img, main.at - 7)?.len !== 7) return undefined;
  // the receives: LENS_MAIN's queue (its entry's first receive), and the task that runs to LENS_COMMAND's
  const e = main.entry - 0x50000000;
  let q = e;
  while (q < e + LENS_TASK_SPAN && !isRet(img, q) && !isReceive(img, q, qerd)) q += callAt(img, q)?.len ?? insnLength(img[q], img[q + 1]);
  if (!isReceive(img, q, qerd)) return undefined;
  const exec = u32(img, q + 2), sites = commandLoads.filter((p) => isReceive(img, p, qerd));
  const command = rows.filter(({ entry }) => { const t = entry - 0x50000000; return sites.some((at) => at > t && at - t <= LENS_TASK_SPAN && runsTo(img, t, at)); });
  if (command.length > 1 && later) return undefined;
  if (command.length > 1) throw new Error(`lensDriver: ${command.length} static tasks (${command.map((r) => h8(r.entry)).join(', ')}) run to a receive on LENS_COMMAND's queue ${h8(commandQueue)}, want one`);
  // USTART_L's calls: `call C; mov T,a0; call; call V`, V ending right before LENS_MAIN's entry
  const vars = !isRet(img, e - 3) ? [] : callsWhere(img, (t) => t < e && e - t <= LENS_VARS_SPAN && runsTo(img, t, e - 3))
    .filter((c) => c.len === 7 && callAt(img, c.at - 7)?.len === 7 && bytesAt(img, c.at - 13, [0xfc, 0xdc]) && callAt(img, c.at - 20)?.len === 7);
  if (vars.length > 1) throw new Error(`lensDriver: ${vars.length} calls of a function ending before LENS_MAIN's entry after a call and a trace (${vars.map((c) => h8(0x50000000 + c.at)).join(', ')}), want one`);
  // the flags: the attach getter is the record getter's first call, the other three accessors before it
  const g = lensRecordGetter(img);
  let p = g, att;
  for (let k = 0; g !== undefined && k < 16 && att === undefined; k++) { const c = callAt(img, p); if (c) att = c.to; else p += insnLength(img[p], img[p + 1]); }
  const flag = (o, pat) => (o !== undefined && bytesAt(img, o, pat) ? u32(img, o + 3) : null);
  const attach = flag(att, LENS_FLAG_GET), valid = flag(att - 24, LENS_FLAG_GET);
  const flagsHold = attach !== null && valid !== null && flag(att - 12, LENS_FLAG_SET) === attach && flag(att - 36, LENS_FLAG_SET) === valid;
  // the ready byte: the getter-clearer pair before the predicate whose caller then writes the byte 1
  const ready = [];
  for (const o of pairs) {
    const r = u32(img, o + 2), set = [0x80, 0x01, 0xfc, 0x82, ...le32(r)];
    if (callsTo(img, o + LENS_READY_PAIR.length).some((c) => { for (let k = c; k < c + READY_SPAN; k++) if (bytesAt(img, k, set)) return true; return false; })) ready.push(r);
  }
  if (!ready.length) {
    for (const o of pairs) {
      const r = u32(img, o + 2), set = [0x80, 0x01, 0xfc, 0x82, ...le32(r), 0x80, 0x10];
      for (let k = img.indexOf(0x80); k >= 0; k = img.indexOf(0x80, k + 1)) if (bytesAt(img, k, set) && callAt(img, k + set.length)) { ready.push(r); break; }
    }
  }
  if (ready.length > 1) throw new Error(`lensDriver: ${ready.length} lens-ready bytes (${ready.map(h8).join(', ')}), want one`);
  // the lock halfword: the getter pair one of whose callers then asks for lens 0's attach flag
  const locks = lockGets.filter((o) => callsTo(img, o).some((c) => {
    for (let k = c + 1; k < c + LOCK_SPAN; k++) if (img[k] === 0x00 && callAt(img, k + 1)?.to === att) return true;
    return false;
  })).map((o) => u32(img, o + 2));
  if (!locks.length && lock !== null) locks.push(lock);
  if (locks.length > 1 && later) return undefined;
  if (locks.length > 1) throw new Error(`lensDriver: ${locks.length} lens lock halfwords (${locks.map(h8).join(', ')}), want one`);
  // the lens caches' NAND: the table's rows that follow one another
  let t = oneAt(img, LENS_CACHE_TABLE, 'lensDriver', 'lens-cache table reads');
  if (t === null) { const o = oneAt(img, LENS_CACHE_TABLE_D1, 'lensDriver', 'lens-cache table reads'); t = o === null ? null : o + 2; }
  if (command.length !== 1 || vars.length !== 1 || !flagsHold || ready.length !== 1 || locks.length !== 1 || t === null) return undefined;
  const table = u32(img, t + 7) - base, area = [u32(img, table), 0];
  for (let k = table; u32(img, k) === area[0] + area[1] && u32(img, k + 4) > 0 && !u32(img, k + 8) && !u32(img, k + 12); k += 16) area[1] += u32(img, k + 4);
  return {
    module_init: 0x50000000 + init.to, cache_init: 0x50000000 + callAt(img, vars[0].at - 20).to, task_vars: 0x50000000 + vars[0].to,
    tasks: [main.entry, command[0].entry, ask.entry], exec_queue: exec, flags: { valid, attach, ready: ready[0], lock: locks[0] }, cache_area: area,
  };
}

// The lens lock halfword (fact 'lens_lock', src/lab/camapp.mjs LENS_LOCK; docs/hle-gaps/4.4.md 4.4.14, docs/model-survey.md
// finding 188), read at the port's place of E143's driver lens state (LENS_STATE_E143 0x50127ba2) on every body with a
// lens mount: lensDriver's flags.lock, for the bodies that rule does not read. The state asks the halfword's getter
// `movhu (L),d0; retf` within LENS_STATE_CALLS calls of its entry, `call G; exthu d0; cmp 1,d0; bne N`, and N asks it
// again, `call G; exthu d0; cmp d2,d0; beq` (d2 0): at 0 the state is not 0 (E143 0x50127bac and 0x50127bd3, L 0xa32caac0;
// E144 0x500ec82c and 0x500ec853, L 0x62061366; E118 0x5012c793 and 0x5012c7ba, L 0x6182dcd6; D). The getter is the
// state's first call on the E118 family, E130 and E133 and its second on the others, after the record getter's. Returns L
// (run-time), or null where the state has no such pair; throws where its first test has no second of the same getter.
const LENS_LOCK_GET = [0xfc, 0xac, null, null, null, null, 0xde, 0x00, 0x00], LENS_LOCK_TEST = [0x1c, 0xa0, 0x01, 0xc9];
const LENS_LOCK_AGAIN = [0x1c, 0xa8, 0xc8], LENS_STATE_CALLS = 2;
export function lensLock(img, state) {
  let p = state - 0x50000000;
  for (let n = 0; n < LENS_STATE_CALLS;) {
    if (isRet(img, p)) return null;
    const c = callAt(img, p);
    if (!c) { p += insnLength(img[p], img[p + 1]); continue; }
    n += 1; p += c.len;
    if (!bytesAt(img, c.to, LENS_LOCK_GET) || !bytesAt(img, p, LENS_LOCK_TEST)) continue;
    const again = p + 3 + (img[p + 4] << 24 >> 24), d = callAt(img, again);
    if (d?.to !== c.to || !bytesAt(img, again + d.len, LENS_LOCK_AGAIN)) throw new Error(`lensLock: the lens state ${h8(state)} asks ${h8(0x50000000 + c.to)} for 1 and does not ask it again for 0`);
    return u32(img, c.to + 2);
  }
  return null;
}

// Where the lens record keeps its zoom table (fact 'lens_record.zoom_table', src/lab/camapp.mjs S-LENS, which writes
// the 12-40's zoom steps there), read at the port's place of E143's current-focal-length read (LENS_FOCAL_NOW_E143
// 0x50129980, camapp.mjs LENS_FOCAL_NOW): it takes the record from the driver's getter and reads the focal length of the
// current zoom step's 16-byte entry, `add T,a0; asl 4,d0; movhu (d0,a0),d0`, within LENS_READ_SPAN bytes of its entry
// (E143 0x5012998f, D). The focal-length interpolation beside it indexes the same table (E143 `add 1164,a2` at
// 0x501298de) and divides by the difference of two neighbouring entries' focal lengths (0x5012994f, D). T is 1164 on
// E143, E146 and E147, 1156 on E144, E139, E134, E137, E142, E140 and E125, 644 on E130 and E133, 640 on E118 and
// E122 and 628 on E120 (X, the read at each port's place; the interpolation's index agrees on the twelve E143- and
// E144-family bodies with a lens mount, X); none on the three bodies with a built-in lens. S-LENS wrote the steps at
// E143's 1164, so E140's interpolation at S1's END_FOCUS divided by zero (0x500d96d1, X). Returns T, or undefined where
// the place does not hold that sequence.
const LENS_READ_SPAN = 0x20, LENS_INDEX = [0xfa, 0xd0, null, null, 0xf8, 0xc0, 0x04, 0xf4, 0x80];
export function lensZoomTable(img, fn) {
  const e = fn - 0x50000000;
  for (let p = e; p < e + LENS_READ_SPAN; p++) if (bytesAt(img, p, LENS_INDEX)) return img[p + 2] | img[p + 3] << 8;
  return undefined;
}

// The lens record's static buffer (fact 'lens_record.static', src/lab/camapp.mjs S-LENS, which points the record at it
// and fills it), read at the port's place of E143's record pointer (LENS_RECORD_E143 0xa32caa8c): on the E144 family
// the lens driver's init points the record at a static buffer aligned to 64 bytes, `mov -64,d1; mov S,d0; add 63,d0;
// and d1,d0; mov d0,(W); mov d0,(record)` (E140 0x501d2284, S 0xa2682cc8, D), once on each of the ten E144-family
// and the three E118-family bodies with a lens mount (E140 and E142 0xa2682d00, E144 0xa25988c0, E134 0xa27cf940, X, a
// byte scan at each port's place), on none of the E143 family. The lab does not run that init. S-LENS had put E143's buffer (0xa3193780; E143's driver picks one of two
// slots of a run-time area at the lens's attach, 0x502b3c5f and 0x502b3c9e, D) in the pointer on every body: on E140
// the bytes there held a nonzero flag (the record's +35366) that sent S1's focal-length interpolation down the path
// that divides by zero (X). Returns the buffer's address, or null where no such init stores the pointer (the E143
// family, whose S-LENS keeps E143's buffer); throws for two.
const LENS_ALIGN = [0x85, 0xc0, 0xfc, 0xcc, null, null, null, null, 0x28, 0x3f, 0xf2, 0x04], LENS_ALIGN_SPAN = 24;
export function lensStatic(img, record) {
  const found = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0x81 || u32(img, p + 2) !== record) continue;
    for (let q = p - LENS_ALIGN_SPAN; q < p; q++) if (q >= 0 && bytesAt(img, q, LENS_ALIGN)) { found.push(((u32(img, q + 4) + 63) & ~63) >>> 0); break; }
  }
  if (found.length > 1) throw new Error(`lensStatic: ${found.length} aligned inits of the lens record pointer ${h8(record)}, want one`);
  return found[0] ?? null;
}

// The lens driver's attach and valid words on a build whose driver keeps two lenses' (fact 'lens.flags', and through
// bin/port.mjs the places of E143's flag bytes LENS_DRIVER_E143 flags.attach and flags.valid; src/lab/camapp.mjs
// S-LENS, which writes a 1 to each; docs/hle-gaps/4.4.md 4.4.8, 4.4.11). D, E118's addresses:
// - attach, the connection words: the first call of the record getter that getLensConnection's test calls
//   (lensRecordGetter, 0x5012eefb) is `exthu d0; add d0,d0; mov W,a0; movhu (d0,a0),d0; retf` (0x50126f64, W
//   0xa1c00364), and the getter answers lens 0's record only where lens 0's word is not 0
// - valid, the mount slots: the function that answers which lenses are mounted, 1 for lens 0 alone, 2 for lens 1 alone
//   and 3 for both, opens `movhu (S),d0; cmp 1,d0; bne; movhu (S+2),d0; cmp 0,d0; bne; mov 1,d0` (0x5012a866, S
//   0x6182d0cc), right after the slots' own getter, of the attach getter's form (0x5012a859)
// The form on E118, E122, E120, E133 and E130 (X, a byte scan of each expanded image: one slot function each); the
// other bodies with a lens mount keep a byte per lens (lensDriver), which the maps place. Returns {attach, valid}
// (lens 0's words), or null where the getter's first call is not of the form; throws where the slots are not read.
const LENS_WORD_GET = [0x1c, 0xe0, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x80, 0xde, 0x00, 0x00];
const LENS_SLOTS = [0xfc, 0xac, null, null, null, null, 0xa0, 0x01, 0xc9, 0x10, 0xfc, 0xac, null, null, null, null, 0xa0, 0x00, 0xc9, 0x06, 0x80, 0x01];
export function lensWords(img) {
  let p = lensRecordGetter(img), att;
  for (let k = 0; p !== undefined && k < 16 && att === undefined; k++) { const c = callAt(img, p); if (c) att = c.to; else p += insnLength(img[p], img[p + 1]); }
  if (att === undefined || !bytesAt(img, att, LENS_WORD_GET)) return null;
  const s = oneAt(img, LENS_SLOTS, 'lensWords', 'mount slot tests');
  if (s === null) throw new Error(`lensWords: a word per lens at ${h8(u32(img, att + 4))} and no mount slot test`);
  const valid = u32(img, s + 2), get = s - LENS_WORD_GET.length;
  if (u32(img, s + 12) !== valid + 2 || !bytesAt(img, get, LENS_WORD_GET) || u32(img, get + 4) !== valid) throw new Error(`lensWords: the mount slot test ${h8(0x50000000 + s)} does not follow its slots' getter`);
  return { attach: u32(img, att + 4), valid };
}

// The lens driver's aperture derive (fact 'lens.aperture', and through bin/port.mjs the place of E143's
// LENS_APERTURE_E143, src/lab/camapp.mjs LENS_DERIVE; docs/hle-gaps/4.4.md 4.4.10, 4.4.11): it clears a few words, takes
// the state block (0) and the zoom entry (2) from the driver's block getter and copies the live aperture (state +12) and
// the entry's two (+2, +4) to three halfwords that follow one another, `call P; mov a0,a2; add 12,a2; mov 2,d0; call P;
// movhu (a2),d0; mov 2,a1; movhu d0,(W); add a0,a1; movhu (a1),d0; add 6,a0; movhu d0,(W+2)` (E143 0x502a63db, W
// 0xa32ca5e6; E118 0x50127e12, W 0x6182d09c, D). Its entry is the `clr d0` of the stores to absolute words before the
// first call, after a return. One on each of the 16 bodies with a lens mount, none on E145, E129 and E132 (X, a byte
// scan). The maps had the E118 family's on another function (E118 0x501277fa, E122 0x50138857, E120 0x50125c59, D: it
// clears three words and stores a pointer). Returns the entry (disassembly notation), or null where none is found;
// throws for two, or where the opening is another.
const APERTURE_COPY = [0xf0, 0x62, 0x95, 0x02, 0xfc, 0x83, null, null, null, null, 0xf1, 0x71, 0xf0, 0x61, 0x20, 0x06, 0xfc, 0x83];
export function lensAperture(img) {
  const at = oneAt(img, APERTURE_COPY, 'lensAperture', 'aperture copies');
  if (at === null) return null;
  const second = [5, 7].find((n) => callAt(img, at - n)?.len === n), args = at - second - 5;
  const first = second === undefined || !bytesAt(img, args, [0x92, 0x22, 0x0c, 0x80, 0x02]) ? undefined
    : [5, 7].find((n) => callAt(img, args - n)?.len === n && callAt(img, args - n).to === callAt(img, at - second).to);
  let p = args - first;
  while (img[p - 6] === 0xfc && img[p - 5] >= 0x81 && img[p - 5] <= 0x83) p -= 6;        // mov, movbu, movhu d0,(abs32)
  if (first === undefined || u32(img, at + 18) !== u32(img, at + 6) + 2 || img[p - 1] !== 0x00 || !isRet(img, p - 4)) {
    throw new Error(`lensAperture: the copy at ${h8(0x50000000 + at)} has not the derive's opening`);
  }
  return 0x50000000 + p - 1;
}

// Where the lens driver's state block keeps the focus distance (fact 'lens.focus', src/lab/camapp.mjs LENS_FOCUS;
// docs/hle-gaps/4.4.md 4.4.9, 4.4.11): the driver's distance getter answers the record's +12, 0xffffffff at the top,
// and where no record is there the state block's own word, `clr d0; call G; cmp 0,a0; beq; mov (12,a0),d0; cmp -1,d0;
// bcs; mov -1,d0; bra; clr d0; call P; mov (n,a0),d0; ret`, G the record getter (lensRecordGetter), P the block getter
// (0: the state block) (D: E118 0x50149760, E120 0x50145c1f, E122 0x5015ad55, E143 0x502bc49f). n is 8 on each of the
// 16 bodies with a lens mount (X, a byte scan), the record being the block from +4 (the state commit). The drivers'
// own dumps name the word, from the record's +4 on: "L_OBJdst(mm)" for its +8 on E143 (0x501186d3, the load
// 0x501186e0), "L_OBJdst" on E118 (0x5013b2b5) and E122 (0x5014c134) (D). Returns n, or null where the build has no lens
// record; throws where the getter is not found or found twice.
const FOCUS_GET = [0xb0, 0x00, 0xc8, 0x0d, 0xf8, 0x00, 0x0c, 0xa0, 0xff, 0xc4, 0x11, 0x80, 0xff, 0xca, 0x0d, 0x00];
export function lensFocus(img) {
  const g = lensRecordGetter(img), found = [];
  if (g === undefined) return null;
  for (let o = img.indexOf(0xb0); o >= 0; o = img.indexOf(0xb0, o + 1)) {
    if (!bytesAt(img, o, FOCUS_GET) || ![5, 7].some((n) => callAt(img, o - n)?.len === n && callAt(img, o - n).to === g && img[o - n - 1] === 0x00)) continue;
    const q = o + FOCUS_GET.length, c = callAt(img, q);
    if (c && bytesAt(img, q + c.len, [0xf8, 0x00, null, 0xdf])) found.push(img[q + c.len + 2]);
  }
  if (found.length !== 1) throw new Error(`lensFocus: ${found.length} focus distance getters, want one`);
  return found[0];
}

// The writer of the AE result and where its record keeps each value (fact 'ae_result', src/lab/camapp.mjs S-EXPOSE;
// docs/hle-gaps/4.3.md 4.3.88): EXP's callback gives it the record of an evaluation and it sets eleven property objects,
// for each `movhu (n,Ar),d0; mov (W),a0; exth d0; mov d0,a1; mov ID,d0; clr d1; call SET`, the number of faces as a byte
// without the exth, Ar the record from its first instructions, `mov a0,Ar; mov a1,(4,sp)` (D: E143 0x50596187, E118
// 0x505b9845). One on each of the 19 bodies (X, a byte scan), Ar a3, on E129, E132 and E145 a2. The record has four
// forms: ESP at +2 and without faces at +128 on E143; at +4 and +130 on E144, E146, E147 and E148, whose record keeps
// a second ESP at +2; at +2 and +124 on the others, whose number of faces is at +204, on E129, E132 and E145 at +202.
// Returns {writer, and the offset of each of AE_RESULT_IDS}; throws where one writer is not found.
const AE_WRITER_SPAN = 0x140;
export function aeResult(img) {
  // the offset n the value of the object whose id load is at p comes from, or null
  const field = (p, r, byte) => {
    const q = p - (byte ? 8 : 9);
    if (!bytesAt(img, q, [0xfc, 0xa0, null, null, null, null, ...(byte ? [] : [0x18]), 0xf1, 0xe1])) return null;
    const op = (byte ? 0x40 : 0x60) | r;
    if (bytesAt(img, q - 4, [0xfa, op, null, null])) return img[q - 2] | img[q - 1] << 8;
    if (bytesAt(img, q - 3, [0xf8, op])) return img[q - 1];
    return bytesAt(img, q - 2, [0xf0, op]) ? 0 : null;
  };
  const load = (id) => [0xfc, 0xcc, id & 0xff, id >> 8, 0, 0, 0x04], found = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, load(AE_RESULT_IDS.spot))) continue;
    const entry = o - 14, r = img[entry] & 3;
    if (!bytesAt(img, entry, [0x90 | r, 0x47, 0x04]) || field(o, r, false) !== 0) continue;
    const set = callAt(img, o + 7)?.to, out = { writer: 0x50000000 + entry };
    for (const [name, id] of Object.entries(AE_RESULT_IDS)) {
      let at = null;
      for (let p = o; p < o + AE_WRITER_SPAN && at === null; p++) if (bytesAt(img, p, load(id)) && callAt(img, p + 7)?.to === set) at = p;
      const n = at === null || set === undefined ? null : field(at, r, name === 'faces');
      if (n !== null) out[name] = n;
    }
    if (Object.keys(AE_RESULT_IDS).every((k) => out[k] !== undefined)) found.push(out);
  }
  if (found.length !== 1) throw new Error(`aeResult: ${found.length} writers of the AE result, want one`);
  return found[0];
}

// EXP's metering job and its request (fact 'ae_meter', src/lab/camapp.mjs S-METER; docs/hle-gaps/4.3.md 4.3.88): CPU 2's
// function that makes the AE result's record from a frame's grid of brightness and its areas (E143 0x5058391c, E146
// 0x505630cf, E147 0x505733a9). Its four places are read by their bytes, each once on these three bodies and on none of
// the others (X, a byte scan), whose job has another form:
//   the job       `mov (a0),d0; cmp 1,d0; beq; jmp; mov 2,d0; mov d0,(a0)`, its state word's test (E143 0x5058392b),
//                 after the entry `movm; add -n,sp` and the load of the state's offset, before that of the record's;
//                 then CPU 2's three buffers' offset in the record, `add n,d0` after the record's own at +116 to +124
//   the request   the copy to the evaluation's arguments (E143 0x5058349b): the grid's cells and address, the areas,
//                 std, the grid's offset, the counts of the areas in use (faces' block + the load after it)
//   the zoom      `movhu (n,a2),d0; mov a3,a0; movhu d0,(12,sp)` (E143 0x505833d4)
//   an area       the offsets of its sums, geometry rows (+20) and gains (E143 0x50583f06): 16 rows lie between the
//                 rows' start and the gains, of 10 bytes on E143, 14 on E146 and E147, whose rows begin with the place
// black: the selection of the optical black, 16 bytes after the grid's address (D: E143 0x5058434b, E146 0x505645e9).
// movie: how EXP picks a movie's row of its grid table (docs/hle-gaps/4.3.md 4.3.95), seven places on these three
// bodies, each read by its bytes, once on each (X, a byte scan):
//   on            whether the camera is at its movie position (E143 0x506e6475), as the reader of the metering mode asks it
//                 (0x50599f20: the setting 0x8551, this, the setting 0x80a1)
//   mode, size    the readers of the movie mode and of its resolution code, by their settings 0xf021 and 0xf031 (E143
//                 0x5059a54a, 0x5059a579)
//   pick          the capture mode of an exposure packet, its group word in `group` (E143 0x50569e4e, 0x62a91d30)
//   kind, row     the table's kind of a capture mode (0x5056b7c9) and its row (0x5056c663)
// place: how TAKE places the spot (the same section), read at the one filler of its exposure block and in it:
//   fn, at        the filler (E143 0x5059880d, called at 0x50597815 with the metering mode and the spot's kind) and where
//                 in its block the place's 16 bytes go (+20)
//   mode, spot    the readers of the metering mode and of the spot's kind (0x50599f20, 0x50599f61)
//   user          the place the user interface gives (0x62abdb38), as the placer 0x50599a99 loads it
// Returns the offsets, or undefined where the body has no such job; throws where it has only a part of them.
const METER_STATE = [0x70, 0xa0, 0x01, 0xc8, 0x05, 0xcc, null, null, 0x80, 0x02, 0x60];
const METER_FILL = [0x9a, null, 0xf1, 0x6a, 0xf8, 0x62, null, 0x97, 0xf0, 0x73, 0xf8, 0x62, null, 0x95, 0x12, 0xf8, 0x73, 0x02, 0xf8, 0x02, null, 0xf1, 0x7d,
  0xf8, 0x13, 0x04, 0x00, 0xf8, 0x13, 0x08, 0x70, 0xfa, 0xd2, null, null, 0xf8, 0x13, 0x0c, 0xfa, 0x44, null, null, 0x90, 0x10, 0xf1, 0x7c, 0xcd, null, null, null, null,
  0xf1, 0xe8, 0x95, 0x14, 0xf1, 0x7d, 0x2c, 0xb8, 0x00, 0xe8, 0x61, 0x70, 0x23, 0x28, 0xf8, 0x11, 0x04, 0xf8, 0x60, null, 0x85, null, 0xf8, 0x71, 0x0a, 0xf8, 0x60, null, 0xf8, 0x71, 0x0c,
  0xfa, 0x00, null, null, 0xf8, 0x71, 0x08];
// (after `mov FACES,a1`, the counts' place behind it an 8-bit or, on E147, a 16-bit immediate; the area the spot is
// taken from follows the two counts at +4)
const METER_SPOTS = [[0x90, null], [0x24, null, null]].map((n) => [0xf1, 0x69, 0xf0, 0x41, ...n, 0xfa, 0x53, null, null, 0xf1, 0x74, 0xf8, 0x40, 0x01,
  0xfa, 0x53, null, null, 0xf0, 0x40, 0xfa, 0x53, null, null, 0xf8, 0x40, 0x04]);
const METER_ZOOM = [0xfa, 0x62, null, null, 0x9c, 0xf8, 0x93, 0x0c];
const METER_AREA = [0xf1, null, 0xfa, 0xc0, null, 0x00, 0x42, null, 0xf1, null, 0x28, 0x14, 0x42, null, 0xf1, null, 0xfa, 0xc0, null, 0x00, 0x42, null, 0xfa];
const CALL32 = [0xdd, null, null, null, null, 0x00], METER_MODE = [0xfc, 0xcc, 0x51, 0x85, 0x00, 0x00, 0xfc, 0xa0, null, null, null, null, 0x04, 0xdd, null, null, null, null, 0xc0, 0x0c, 0x14, 0xa0, 0x01, 0xc8, 0x0e,
  0xdd, null, null, null, null, 0x00, 0x04, 0x14, 0xa0, 0x00, 0xc9, 0x19, 0xfc, 0xcc, 0xa1, 0x80, 0x00, 0x00];
const METER_MOVIE = {
  mode: [...CALL32, 0x00, 0x14, 0xa0, 0x00, 0xc9, 0x1c, 0xfc, 0xcc, 0x21, 0xf0, 0x00, 0x00],
  size: [0x82, ...CALL32, 0x00, 0x14, 0xa0, 0x00, 0xc9, 0x1d, 0xfc, 0xcc, 0x31, 0xf0, 0x00, 0x00],
  pick: [0x92, 0x97, 0x3d, 0x51, 0xcd, null, null, 0xf0, 0x24, 0xf8, 0x02, 0x1c, 0xa0, 0x00, 0xc9, 0x0a, 0x58, 0x04, 0x63, 0xf8, 0xbc, 0x08, 0xca, 0x08, 0x58, 0x0c, 0x63, 0xf8, 0xbc, null,
    0xf8, 0x73, 0x04, 0x00, 0xf8, 0x13, 0x08, 0xdf, 0x30, 0x1c, 0x93, 0x47, 0x0c, 0x43, 0x10, 0x23, 0x40, 0x73, 0xf0, 0x03, 0xfc, 0xa7, null, null, null, null, 0x9a, 0x08],
  kind: [0x9a, 0x08, 0xf1, 0x72, 0xf8, 0x4e, 0x03, 0xf8, 0x4a, 0x21, 0x1d, 0xf1, 0xe9, 0xf8, 0x4a, 0x22, 0x4a, 0x04, 0xf8, 0x4a, null, 0x4a, 0x08],
  row: [0x3c, 0x20, 0x0c, 0x74, 0x3c, 0x50, 0x64, 0xcd, 0x3e, 0x00, 0x00, 0x00, 0xdf, 0x00, 0x08] };
// (the filler's call, the call of the placer in it, the two readers' calls, the placer's load of the user's place)
const METER_PLACE = [0xf8, 0x41, 0x17, 0xf8, 0x45, 0x0e, 0xcd, null, null, 0xf0, 0x8c, 0xdf, 0x20, 0x08];
const METER_PLACER = [0x5d, 0x04, 0x5c, 0x08, 0x21, null, 0x8c, 0xcd, null, null, 0xf0, 0x10];
const METER_SPOT = [0xcd, null, null, 0x00, 0x04, 0x5c, 0x0c, 0xf8, 0x50, 0x0e, 0xcd, null, null, 0x00, 0x04, 0xca];
const METER_USER = [0xfc, 0xdd, null, null, null, null, 0x3c, 0x20, 0x18, 0x85, 0xfc, 0xdb, 0xf0];
export function aeMeter(img) {
  const u16 = (o) => img[o] | img[o + 1] << 8, one = (pat, what) => oneAt(img, pat, 'aeMeter', what);
  const at = { state: one(METER_STATE, 'metering jobs'), fill: one(METER_FILL, 'copies of the metering request'), zoom: one(METER_ZOOM, 'reads of the metered zoom'), area: one(METER_AREA, 'readers of the metered areas') };
  if (at.state === null && at.fill === null) return undefined;
  const no = (what) => { throw new Error(`aeMeter: the metering job at ${h8(0x50000000 + (at.state ?? at.fill))} without ${what}`); };
  for (const [k, v] of Object.entries(at)) if (v === null) no(`its ${k}`);
  // the job: E143 loads an offset, `mov n,a0; add d3,a0`; E146 and E147 add it, `add n,d0`
  const first = (from, to, pats) => { for (let p = from; p < to; p++) for (const [pat, k] of pats) if (bytesAt(img, p, pat)) return u16(p + k); return null; };
  let entry = null;
  for (let p = at.state - 0x20; p < at.state; p++) if (bytesAt(img, p, [0xcf, 0xf0, 0xfa, 0xfe])) entry = p;
  if (entry === null) no('its entry');
  const own = [[[0x24, null, null, 0xf1, 0x6c], 1], [[0xfa, 0xc0, null, null, 0x42], 2]], after = at.state + METER_STATE.length;
  const state = first(entry, at.state, own), record = first(after, after + 0x10, own);
  let buffers = null;
  for (let p = after; p < after + 0x80 && buffers === null; p++) if (bytesAt(img, p, [0x28, 0x7c, 0x42])) buffers = first(p + 3, p + 0x18, [[[0xfa, 0xc0, null, null, 0x42], 2]]);
  if (state === null || record === null || buffers === null) no('its offsets');
  const f = at.fill, win = img[f + 1], cells = win + img[f + 6], grid = win + img[f + 20], std = METER_FILL.indexOf(0x60, 60) + 1;
  let spots = null;
  for (let p = f + METER_FILL.length; p < f + METER_FILL.length + 0x40 && spots === null; p++) {
    if (img[p] !== 0x25) continue;
    if (bytesAt(img, p + 3, METER_SPOTS[0])) spots = u16(p + 1) + img[p + 8];
    else if (bytesAt(img, p + 3, METER_SPOTS[1])) spots = u16(p + 1) + u16(p + 8);
  }
  if (img[f + 12] !== img[f + 6] + 2 || spots === null) no('the request it copies');
  const gains = img[at.area + 18], sums = img[at.area + 4], row = (gains - 20) / 16;
  if (!Number.isInteger(row) || row < 10 || sums !== gains + 8) no('the areas it reads');
  const movie = Object.fromEntries(Object.entries(METER_MOVIE).map(([k, pat]) => { const o = one(pat, `${k} functions of the movie's grid`); return o === null ? no(`the movie's ${k}`) : [k, 0x50000000 + o]; }));
  const mode = one(METER_MODE, 'readers of the metering mode') ?? no('its mode\'s reader');
  movie.on = 0x50000000 + callAt(img, mode + 25).to;
  const filler = callAt(img, (one(METER_PLACE, 'calls of the exposure block\'s filler') ?? no('its spot\'s place')) + 6).to;
  const placer = oneAt(img, METER_PLACER, 'aeMeter', 'placers of the spot', filler, filler + 0x140) ?? no('its spot\'s placer');
  const reads = one(METER_SPOT, 'readers of the spot\'s kind') ?? no('its spot\'s kind'), into = callAt(img, placer + 7).to;
  const user = oneAt(img, METER_USER, 'aeMeter', 'loads of the user\'s place', into, into + 0x40) ?? no('the user\'s place');
  if (callAt(img, reads + 10).to !== mode) no('one reader of its mode');
  const place = { fn: 0x50000000 + filler, at: img[placer + 5], mode: 0x50000000 + mode, spot: 0x50000000 + callAt(img, reads).to, user: u32(img, user + 2) };
  movie.group = u32(img, movie.pick - 0x50000000 + METER_MOVIE.pick.indexOf(0xa7) + 1);
  return { job: 0x50000000 + entry, state, record, buffers, std: img[f + std], cells, grid, black: grid + 16, areas: win + u16(f + 33), area: { row, gains, sums },
    zoom: u16(at.zoom + 2), offset: u16(f + METER_FILL.length - 5), spots, movie, place };
}

// What TAKE_EXPOSE keeps of the live view's AE (fact 'ae_loop', src/lab/camapp.mjs S-AELOOP; docs/hle-gaps/4.3.md
// 4.3.110): state, its phase byte, which the callback of EXP's live view AE tests (E143 0x5059757f: bit 0x20 at
// 0x505975c6, 7 at 0x505975d8), and lock, the word that tells EXP to hold the AE result (its request's +28). The
// launcher of an AE request (E143 0x505964e7) makes the word from the lock byte, 4 behind the phase:
//   movbu (state + 4),d0; cmp 2,d0; bne; mov Dn,(lock) [Dn 1]; bra; cmp 1,d0; bne; clr d0; mov d0,(lock); mov (lock),d0
// Once on E139, E140, E142, E143, E144, E146, E147 and E148 (X, a byte scan; read on E143, D). The other bodies have
// another form: undefined. Throws where the callback's test of the phase is not found behind it.
const AE_LOCK = [0xfc, 0xa8, null, null, null, null, 0xa0, 0x02, 0xc9, 0x0a, 0xfc, null, null, null, null, null, 0xca, 0x0d,
  0xa0, 0x01, 0xc9, 0x09, 0x00, 0xfc, 0x81, null, null, null, null, 0xfc, 0xa4, null, null, null, null];
export function aeLoop(img) {
  const o = oneAt(img, AE_LOCK, 'aeLoop', 'launchers of an AE request');
  if (o === null) return undefined;
  const state = u32(img, o + 2) - 4, lock = u32(img, o + 12), le = [0, 8, 16, 24].map((n) => state >>> n & 0xff);
  if (u32(img, o + 25) !== lock || u32(img, o + 31) !== lock) throw new Error('aeLoop: the lock is not one word');
  if (oneAt(img, [0xfe, 0x02, ...le, 0x20, 0xc8, 0x05, 0xcc, null, null, 0xfc, 0xa8, ...le, 0xa0, 0x07], 'aeLoop', 'callbacks of the live view\'s AE') === null) throw new Error('aeLoop: no callback tests the phase');
  return { state, lock };
}

// EXP's smoothing of the live view's and a movie's exposure (fact 'ae_smooth', src/lab/camapp.mjs S-AESMOOTH;
// docs/hle-gaps/4.3.md 4.3.116). All D, E143's addresses:
//   filter    (record a0, the new BV d0, the face's BV d1, the BV the frame was exposed for a1; sp+4 a face's kind, sp+8
//             the metering's kind; on E146 and E147 a byte of the request before both: smoothMetering) -> the BV of
//             the next exposure (0x5058a892, called for each frame at 0x5058edc2). It loads its state and the zoom it was set for in one form: movhu (state),d2; cmp 0,d0; bne; movhu (zoom),d0;
//             cmp 100,d0
//   state     the BV of the exposure before, -32768 for none (0x62abd0a4); set, its setter (0x5058a867); reset (0x5058a79c)
//   ctx       the exposure's context in use (0x5058890e), ctx_size bytes, which fill makes (0x50596d19: the block a0, d0
//             1 at movie) from TAKE_EXPOSE's phase, the one aeLoop reads: its bytes `movie`, and `mode`, the exposure mode
//             (the caller does not smooth at 88, 0x5058ed7f)
//   other     the block whose +21 (`other_at`) the record's byte `same` has to equal (0x50588847), else the filter resets
// Each form once on E143, E146 and E147 (X, a byte scan). No other body has the filter's: undefined (E148 has the loads
// behind another head, not read). Throws where a part is missing beside it.
const SMOOTH_LOADS = [0xfc, 0xae, null, null, null, null, 0xa0, 0x00, 0xc9, null, 0xfc, 0xac, null, null, null, null, 0xa0, 0x64, 0xc9];
const SMOOTH_RESET = [0x80, 0x01, 0xcd, null, null, null, 0x10, 0xf0, null, 0xfc, 0x83, null, null, null, null, 0xca];
const SMOOTH_SAME = [0xf8, 0x44, null, 0x5c, 0x0c, 0xfa, 0x40, null, null, 0xa1, 0xc8];
const SMOOTH_MODE = [0xf8, 0x40, null, 0xa0, 0x58, 0xc8, null, 0xf0, 0x43, 0xa0, 0x01];
const SMOOTH_FILL = [0x43, 0x0c, 0xf1, 0xd1, 0x29, null, 0x46, 0x10, 0xf1, 0xe4, 0xf0, 0x50, 0xfe, 0x02, null, null, null, null, 0x10];
export function aeSmooth(img, loop = aeLoop(img)) {
  const one = (pat, what, from, to) => oneAt(img, pat, 'aeSmooth', what, from, to), no = (what) => { throw new Error(`aeSmooth: a filter without ${what}`); };
  const at = one(SMOOTH_LOADS, 'loads of the filter\'s state');
  if (at === null || loop === undefined) return undefined;
  const state = u32(img, at + 2), abs = (o) => 0x50000000 + o;
  const entry = one([0xf8, 0x97, null, 0xf1, 0xd5, 0xf8, 0x97, null, 0x43, 0x0c], 'heads of the filter', at - 0x30, at);
  if (entry === null) return undefined;
  const reset = one(SMOOTH_RESET, 'calls of its reset', at, at + 0x60) ?? no('its reset');
  const same = one(SMOOTH_SAME, 'tests of the record against its block', at, at + 0xa0) ?? no('its record\'s test');
  const mode = one(SMOOTH_MODE, 'callers that test the exposure mode') ?? no('its caller\'s exposure mode');
  const fill = one(SMOOTH_FILL, 'fillers of the exposure\'s context') ?? no('its context\'s filler');
  const set = one([0xde, 0x00, 0x00, 0xfc, 0x83, ...le32(state), 0xde, 0x00, 0x00], 'setters of its state') ?? no('its state\'s setter');
  let get = entry + 10;
  while (get < entry + 16 && callAt(img, get) === null) get++;
  const ctx = callAt(img, get)?.to ?? no('its context');
  if (img[ctx] !== 0xfc || img[ctx + 6] !== 0xf9 || img[ctx + 7] !== 0x14) no('the context\'s size');
  if (u32(img, fill + 14) !== loop.state) no('the phase aeLoop reads');
  return { filter: abs(entry), reset: abs(callAt(img, reset + 2).to), set: abs(set + 3), state, ctx: abs(ctx), ctx_size: img[ctx + 8], fill: abs(fill), movie: img[fill + 5], mode: img[mode + 2],
    other: abs((callAt(img, same - 5) ?? no('its record\'s block')).to), other_at: img[same + 2], same: img[same + 7] | img[same + 8] << 8 };
}

// Where the filter of aeSmooth takes the metering's kind among its stack arguments, as an offset from the caller's sp: 8 on
// E143, 12 on E146 and E147, whose callers give a byte of the request (+152, +156) before the face's kind and it (E146
// 0x5056fa7f, E147 0x5057fe57; D). Read in the filter at the address filter: it keeps the kind, `movbu (n,sp),d0; movbu
// d0,(kept)` (E143 0x5058a90c, E147 0x5057b6ed), and n counts from its own frame, whose size its first `ret` has
// (0x5058a9b8, 0x5057b7a2). Throws where either is missing.
export function smoothMetering(img, filter) {
  const at = filter - 0x50000000, one = (pat, what) => oneAt(img, pat, 'smoothMetering', what, at, at + 0x140);
  const kept = one([0xf8, 0xb8, null, 0xfc, 0x82, null, null, null, null, 0xca], 'stores of the metering\'s kind'), ret = one([0x18, 0xdf, 0xf0, null], 'returns of the filter');
  if (kept === null || ret === null) throw new Error('smoothMetering: a filter that keeps no kind of metering');
  const n = img[kept + 2] - img[ret + 3];
  if (n !== 8 && n !== 12) throw new Error(`smoothMetering: the metering's kind at ${n} of the caller's stack`);
  return n;
}

// The metering job of the 16 bodies aeMeter knows nothing of (fact 'ae_meter_old', src/lab/camapp.mjs S-METER;
// docs/model-survey.md 201). They have no request ring and no job address in a message: a task waits on an event flag
// and calls the job, which takes no argument and reads its request through pointers in uncached statics. Read in this
// order, each part from the one before (D, E144's addresses unless another is named):
//   loop      the task, `mov sp,a2; add n,a2; ..; mov -1,d0; mov d0,(4,sp); movhu (FLAG),d0; mov a2,a0; exth d0; mov
//             MASK,d1; mov 1,a1; call OlyEvWt` (0x504232b1): the mask is 0xff000000, for two jobs on the bits 0x01000000
//             and 0x02000000, or 1 for the one job of E118 (0x5059f738) and E120
//   job, kind the first function the loop calls whose head loads a word of the uncached statics and tests it for 0 and
//             1 (0x5042f11b); that word is stored 0 and 1 by the request's two fillers (0x5042f077, 0x5042f0ff)
//   request   the four pointers to its blocks, the last of them the first word loaded on the branch of kind 0: the
//             grid's block, the settings (on the frame form two bytes), the areas, the exposure
//   record    the record's static: its two grid pointers are the first pair of words the job loads after that, at +112
//             of the record or, where it keeps a second ESP at +2 (aeResult), at +116; the record's own address is a
//             literal of the job. The job keeps the pointers, puts CPU 2's buffers in their place and copies both grids
//             back at the end (not on E118 and E120, which have the pointers alone)
//   frame     true where the exposure's block holds a pointer to the frame's own block (`mov (428,a1),a1`, 0x5042f19a:
//             E139, E140, E142, E144, E148), whose +50 (E148 +48) is the zoom, +172 the correction, +212 the cell
//             reference, +224 the number of areas and +410 the use of an area; else the settings' and the exposure's
//             blocks have them
//   mode, areas_used, std, std2   in the exposure's block: the capture mode (a word), the number of areas (a byte; in
//             the frame's block where there is one), std and the one the lower limits are taken from (null on E129,
//             E132 and E145, which use std); use: the use of an area in the settings (+208 or +200;
//             null on E120, whose job loads none, 0x50584860 on)
//   zoom      in the frame's block, or behind the exposure's first pointer (E137 0x50416a68 +16, E118 0x505adb85 +26)
//   areas     the areas' offset in the grid's block; the gain is at areas - 4 and its enable at areas - 2
//   state     the state kept from one evaluation to the next, the state_size bytes before the gain
//   rows14, frames2   the capture modes read as 14 rows of 18 instead of 18, and the one read from two frames (null
//             where the reader has none, E129, E132 and E145)
//   low       how far below std a cell's lower limit lies (`add -921,d0`, 0x5040ae94; a positive number, as the port's
//             table keeps no sign); the upper one is std + 691 everywhere (0x5040ae75)
//   linear    true where a plane's word is linear and the job takes the logarithm (E118, E120, E122): they do not have
//             the function `BV = word - reference + std + correction` (0x5040b32f)
//   target    the level the exposure aims at, of 4095, or of 1023 where it is 161: the factor of the shutter ratio
//             (0x5041ea11, E118 0x5059c218)
//   place     how TAKE places the spot (oldPlace below)
//   movie     the read-outs with 14 rows, a movie's (oldMovie below)
// Returns the values, or undefined where no such loop calls such a job (E143, E146, E147); throws where a part is
// missing or found twice.
const OLD_WAIT = [0x80, 0xff, 0x42, 0x04, 0xfc, 0xac, null, null, null, null, null, 0x18];
const OLD_TARGETS = [[0x1d, 0xf6, 0x07, 0xea, 0xf1, 0x0b, 0x8e, 0xf8, 0xc6, 0x02, 0xfb, 0x16, null, null, 0xcd], [0x1d, 0xf6, 0x07, 0xf2, 0xd3, 0xe0, 0x85, 0x04, 0xf2, 0x67, 0xfb, 0x03, null, null, 0xf1, 0x03],
  [0xef, 0xf6, 0x04, 0xf2, 0xd0, 0x85, 0x04, 0xf2, 0x64, 0xfb, 0x00, null, null, 0xf1, 0xe2]];
const OLD_LOG = [0xf1, 0x11, 0xe1, 0xf1, 0xd4, 0xe4, 0x18, 0xde, 0x80, 0x04];           // the function `linear` is told by
const OLD_JOB_SPAN = 0xe00, OLD_CELLS_SPAN = 0x40000;                                     // the job with its helpers; the cells' library lies before it
// How TAKE of these bodies places the spot (docs/hle-gaps/4.3.md 4.3.88; docs/model-survey.md, finding 222), {on, mode, spot,
// fn, at, user, points}: the readers of the metering mode and of the spot's kind (E144 0x5044374b, 0x5044378c: the settings 0x80a1 and
// 0x9699 behind the question whether the camera is at its movie position, `on` 0x50579cec), one of each on the 16 bodies;
// the function to ask, and where in its block (a0) the place's 8 bytes go, asked with the mode in d0 and the kind in d1.
// On E118, E122, E130 and E133 that is the placer itself (E130 0x50416dff), which reads the AF target by itself; on E125,
// E134, E137, E139, E140, E142, E144 and E148 the one filler of its exposure block (E144 0x5044216e), which hands it the
// AF block (the call 0x50442296). The placer is the one function that takes the AF target of a picture of 640 x 480 to
// percent and back (`udf00 480,d1` behind `add 100,d1`). user: the place the user interface gives, which goes before the AF
// target (E144 0x62134de8, as the placer loads it, 0x50442fec). points: where the AF points lie in the picture of 640 x
// 480, {table, stride, at, count}, the table its bounds-checked reader indexes with a point's number (E144 0x506bb56f:
// 121 points, x and y at +8 of 12 bytes; E118 0x503fe975: 81, of 4 bytes). The last four are null on E120, E129, E132 and E145, which have none (X, a byte
// scan): there the settings that link the spot are the menu's alone, and E120's job has no place for it either.
const OLD_READER = [0xfc, 0xcc, 0x51, 0x85, 0x00, 0x00, 0xfc, 0xa0, null, null, null, null, 0x04, 0xdd, null, null, null, null, null, null, 0x14, 0xa0, 0x01, 0xc8, 0x0e,
  0xdd, null, null, null, null, null, null, 0x14, 0xa0, 0x00, 0xc9, 0x19, 0xfc, 0xcc];
const OLD_PLACERS = [[0x43, 0x04, 0xf8, 0x96, 0x0b, 0xf8, 0x92, 0x09, 0x2c, 0x61, 0x67], [0x47, null, 0xf8, 0x96, null, 0xf8, 0x92, null, 0x93]], OLD_TO_PIXELS = [0xfb, 0x01, 0xe0, 0x01, 0xf2, 0xd1, 0x2c, 0xc8, 0x00];
const OLD_USER = [0xfc, 0xdd, null, null, null, null, 0x3c, 0x20, 0x10], OLD_BAD_POINT = [0xfc, 0xcc, 0x01, 0x10, 0x81, 0x0f];
const OLD_POINTS = [{ pat: [0x00, 0x14, 0x54, 0xf1, 0xe1, 0xfc, 0xd1], at: 0, stride: () => 4 }, { pat: [0x00, 0x14, 0xf9, 0x14, null, 0xfc, 0xc0, null, null, null, null, 0x95, 0x08], at: 8, stride: (img, o) => img[o + 4] },
  { pat: [0x00, 0x14, 0xf8, 0xc0, null, 0xfc, 0xc0, null, null, null, null, 0x95, 0x08], at: 8, stride: (img, o) => 1 << img[o + 4] }];
const OLD_FILLER = [0x86, 0x2d, null, 0x00, 0x83, 0x00, 0x93, 0x3c, 0x20, 0x08, 0x43, 0x04, 0xdd], OLD_FILL_CALL = [0xfa, 0xd3, null, 0x00, 0x9d, 0x8c, 0xcd];
function oldPlace(img) {
  const rule = 'aeMeterOld', D = (o) => 0x50000000 + o, no = (what) => { throw new Error(`${rule}: the spot's placer without ${what}`); };
  const mode = oneAt(img, [...OLD_READER, 0xa1, 0x80], rule, 'readers of the metering mode') ?? no('the reader of its mode');
  const spot = oneAt(img, [...OLD_READER, 0x99, 0x96], rule, 'readers of the spot\'s kind') ?? no('the reader of its kind');
  const on = callAt(img, mode + 25).to, pixels = oneAt(img, OLD_TO_PIXELS, rule, 'placers of the spot');
  if (callAt(img, spot + 25).to !== on) no('one test of the movie position');
  const out = { on: D(on), mode: D(mode), spot: D(spot), fn: null, at: null, user: null, points: null };
  if (pixels === null) return out;
  const heads = OLD_PLACERS.map((pat) => oneAt(img, pat, rule, 'heads of the spot\'s placer', pixels - 0x180, pixels));
  if (heads.filter((h) => h !== null).length !== 1) no('one head');
  const head = heads[0] ?? heads[1], user = oneAt(img, OLD_USER, rule, 'loads of the user\'s place', head, head + 0x40) ?? no('the user\'s place');
  // the readers of the points: what follows the report of a number past the last, `cmp N,d1; blt` before it
  const points = OLD_POINTS.flatMap(({ pat, at, stride }) => findBytes(img, pat).flatMap((o) => {
    let bad = false, count = null;
    for (let p = o - 0x60; p < o; p++) { if (bytesAt(img, p, OLD_BAD_POINT)) bad = true; else if (img[p] === 0xa5 && Math.sqrt(img[p + 1]) % 1 === 0 && img[p + 1] > 1 && img[p + 2] >> 4 === 0xc) count = img[p + 1]; }
    return bad && count !== null ? [{ table: u32(img, o + pat.indexOf(0xfc) + 2), stride: stride(img, o), at, count }] : [];
  }));
  if (new Set(points.map((v) => JSON.stringify(v))).size !== 1) no(`one table of the AF points (${points.length})`);
  Object.assign(out, { user: u32(img, user + 2), points: points[0] });
  if (heads[0] !== null) return { ...out, fn: D(heads[0]), at: 0 };
  const calls = findBytes(img, OLD_FILL_CALL).filter((p) => callAt(img, p + 6)?.to === heads[1]);
  if (calls.length !== 1) no(`one caller (${calls.length})`);
  const filler = oneAt(img, OLD_FILLER, rule, 'fillers of the exposure block', calls[0] - 0x180, calls[0]) ?? no('its filler');
  return { ...out, fn: D(filler), at: img[calls[0] + 2] };
}
// The movie's read-outs of these bodies (docs/model-survey.md, finding 222), {full, grids}: the pixels [width, height] of
// the picture whose grid has 18 x 14 cells, in the order of the job's `rows14`, and of the whole sensor, the largest one of
// 4:3. EXP fills one row of its grid table for each kind of read-out in a function of its own (E144 0x5041d777 on), as
// constants: `mov W,d0; movhu d0,(..); mov H,d0; movhu d0,(..)`, then `mov 18,d0; movbu ..; mov 14,d0; movbu ..`. E118, E120
// and E122 have one, E129, E132 and E145 two, the others three (D: 2296 x 1326, 4088 x 2348 and 5192 x 2800; E130 and E133
// 2312 x 1330), E148 three more behind them, which its table of capture modes does not name. The third of E130 and E133 is
// wider than their sensor of 4624 x 3472 and left out.
const OLD_ROWS14 = [0x82, 0x92].map((m) => [0x80, 0x12, 0xf8, m, null, 0x80, 0x0e, 0xf8, m, null]), OLD_ROWS_SPAN = 0xa00;
function oldMovie(img, modes) {
  const u16 = (o) => img[o] | img[o + 1] << 8, no = (what) => { throw new Error(`aeMeterOld: the movie's read-outs without ${what}`); };
  // (the sizes are followed by two of an offset, 241 each: a picture is less than 2.5 times as wide as high)
  const size = (p) => (img[p] === 0x2c && img[p + 3] === 0xf8 && (img[p + 4] & 0xef) === 0x83 && img[p + 6] === 0x2c && img[p + 9] === 0xf8 && img[p + 10] === img[p + 4] && img[p + 11] === img[p + 5] + 2 && u16(p + 1) < 2.5 * u16(p + 7)
    ? [u16(p + 1), u16(p + 7)] : null);
  const at = OLD_ROWS14.flatMap((pat) => findBytes(img, pat)).sort((a, b) => a - b);
  if (!at.length) no('one of 14 rows');
  const grids = at.slice(0, modes).map((o) => { for (let p = o - 12; p > o - 0x40; p--) if (size(p)) return size(p); return no(`its size at ${h8(0x50000000 + o)}`); });
  let full = null;
  for (let p = at[0] - 0x100; p < at[0] + OLD_ROWS_SPAN; p++) { const v = size(p); if (v && Math.abs(v[0] * 3 - v[1] * 4) < 100 && v[0] > (full?.[0] ?? 0)) full = v; }
  if (full === null || full[0] < grids[0][0]) no('the whole sensor\'s');
  return { full, grids: grids.filter((g) => g[0] <= full[0]) };
}
export function aeMeterOld(img) {
  const rule = 'aeMeterOld', u16 = (o) => img[o] | img[o + 1] << 8, D = (o) => h8(0x50000000 + o), s16 = (o) => u16(o) << 16 >> 16;
  const uncached = (v) => v >>> 28 === 0xa, bit = (o) => (bytesAt(img, o, [0x85, 0x01, 0x95, 0x01]) ? 1 : bytesAt(img, o, [0xfc, 0xcd, 0, 0, 0, 0xff, 0x95, 0x01]) ? 0x01000000 : null);
  // the kind word a function's head tests, or null
  const kindOf = (f) => {
    for (let o = f; o < f + 0x40; o++) {
      if (img[o] !== 0xfc || img[o + 1] !== 0xa4 || !uncached(u32(img, o + 2))) continue;
      const q = o + 6 + (bytesAt(img, o + 6, [0x9f, 0x00, 0x4f]) ? 4 : 0);                       // (F, E: `mov 0,a3; mov a3,(n,sp)`)
      if (bytesAt(img, q, [0xa0, 0x00, 0xc8, null, 0xa0, 0x01])) return { at: o, word: u32(img, o + 2) };
    }
    return null;
  };
  const found = new Map();
  for (const w of findBytes(img, OLD_WAIT)) {
    const mask = bit(w + OLD_WAIT.length);
    if (mask === null) continue;
    for (let p = w + 0x20; p < w + 0x120; p++) {
      const c = callAt(img, p), k = c && c.to > 0 && c.to < img.length ? kindOf(c.to) : null;
      if (k) { found.set(c.to, { w, mask, k }); break; }
    }
  }
  if (!found.size) return undefined;
  if (found.size > 1) throw new Error(`${rule}: ${found.size} metering jobs (${[...found.keys()].map(D).join(', ')}), want one`);
  const [[job, { w, mask, k }]] = found, no = (what) => { throw new Error(`${rule}: the metering job at ${D(job)} without ${what}`); };
  let loop = null;
  for (let p = w - 0x10; p < w; p++) if (bytesAt(img, p, [0x3e, 0x22]) && isRet(img, p - 3)) loop = p;
  if (loop === null) no("its task's entry");
  for (const head of [[0x00], [0x80, 0x01]]) if (!findBytes(img, [...head, 0xfc, 0x81, ...le32(k.word)]).length) no(`a filler that stores its kind ${head.length - 1}`);
  // the job's instructions, with its helpers behind it
  const ins = [];
  for (let p = job; p < job + OLD_JOB_SPAN;) { ins.push(p); p += insnLength(img[p], img[p + 1]); }
  const from = ins.indexOf(k.at) + 1, first = (pat, a = job, b = job + OLD_JOB_SPAN) => ins.find((p) => p >= a && p < b && bytesAt(img, p, pat)) ?? null;
  const one = (pats, what, a, b) => {
    const at = ins.filter((p) => p >= (a ?? job) && p < (b ?? job + OLD_JOB_SPAN) && pats.some((x) => bytesAt(img, p, x)));
    if (at.length !== 1) no(`one ${what} (${at.length})`);
    return at[0];
  };
  // absolute loads and literals of the job's own code
  const loads = ins.slice(from).filter((p) => p < job + 0x300 && img[p] === 0xfc && img[p + 1] >= 0xa0 && img[p + 1] <= 0xa7 && uncached(u32(img, p + 2)));
  if (!loads.length) no('its request');
  const request = u32(img, loads[0] + 2) - 12, words = new Set(loads.map((p) => u32(img, p + 2)));
  if (![0, 4, 8].every((n) => words.has(request + n))) no('the four pointers of its request');
  const pair = loads.map((p) => u32(img, p + 2)).find((v) => (v < request || v > request + 0x40) && v !== k.word && words.has(v + 4));
  const literal = (v) => ins.some((p) => img[p] === 0xfc && [0xcc, 0xcd, 0xce, 0xcf, 0xdc, 0xdd, 0xde, 0xdf].includes(img[p + 1]) && u32(img, p + 2) === v >>> 0);
  const grids = pair === undefined ? [] : [112, 116].filter((n) => literal(pair - n));
  if (grids.length !== 1) no('its record');
  const frame = first([0xfa, 0x25, 0xac, 0x01]) !== null, end = job + 0x300, out = {};
  if (frame) {
    out.mode = img[one([[0xf8, 0x01, null, 0x42, 0x2c]], 'capture mode', job, end) + 2];
    out.std = img[one([[0xf8, 0x61, null, 0xf8, 0x73, 0x0a]], 'std', job, end) + 2];
    out.std2 = img[one([[0xf8, 0x61, null, 0xf8, 0x73, 0x0c]], 'std of the first grid', job, end) + 2];
    // the face part's block begins at +8 (`mov 8,An`); the zoom is its one halfword kept as it is, `movhu (n,a0),d0; movhu
    // d0,(abs)`, on E148 `mov n,a0; ..; movhu (a0),d0; movhu d0,(abs)` (0x50434eb2)
    const block = ins.find((p) => p < end && [0x90, 0x95].includes(img[p]) && img[p + 1] === 8) ?? no('its zoom');
    const kept = ins.find((p) => p > block && p < end && (bytesAt(img, p, [0xf8, 0x60, null, 0xfc, 0x83]) || bytesAt(img, p, [0xf0, 0x60, 0xfc, 0x83]))) ?? no('its zoom');
    out.zoom = 8 + (img[kept] === 0xf8 ? img[kept + 2] : img[(ins.findLast((p) => p > block && p < kept && img[p] === 0x90) ?? no('its zoom')) + 1]);
  } else {
    const use = ins.find((p) => p < end && img[p] === 0xfa && (img[p + 1] & 0xfc) === 0x48 && img[p + 3] === 0);
    out.use = use === undefined ? null : u16(use + 2);
    out.areas_used = img[(first([0xf8, 0x44], job, end) ?? no('its number of areas')) + 2];
    out.mode = img[(first([0xf8, 0x00], job, end) ?? first([0xf8, 0x0c], job, end) ?? no('its capture mode')) + 2];
    const std = first([0xf8, 0x68], job, end) ?? no('its std'), second = first([0xf8, 0x68], std + 1, std + 0x18);
    out.std = img[std + 2];
    out.std2 = second === null ? null : img[second + 2];
    out.zoom = img[one([0, 1, 2, 3].flatMap((a) => [1, 2, 3].map((b) => [0xf8, 0x68 | a, null, 0xf8, 0x78 | b, 0x0e])), 'zoom') + 2];
  }
  const areas = u16(one([[0x24, null, 0x02, 0xf1, 0x74, 0x43, null, 0xf0], [0x24, null, 0x02, 0xf1, 0x78, 0x43, null, 0xf0], [0xfa, 0xc0, null, 0x02, 0x63]], 'offset of the areas') + (frame ? 2 : 1));
  const state_size = u16(one([[0x9c, 0x2c, null, 0x02, 0xdd]], 'copy of the kept state') + 2);
  // the capture modes: one or three `cmp MODE,Dn; beq` to one place with a jump behind them, then the one with `bne`
  const test = (p, cond) => (img[p] >> 4 === 0xa && (img[p] & 3) === (img[p] >> 2 & 3) && img[p + 2] === cond ? { reg: img[p] & 3, mode: img[p + 1], to: p + 2 + (img[p + 3] << 24 >> 24) } : null);
  const chains = ins.filter((p) => !test(p - 4, 0xc8)).map((p) => { const c = []; for (let q = p, t; (t = test(q, 0xc8)) && (!c.length || t.to === c[0].to && t.reg === c[0].reg); q += 4) c.push(t); return { p, c, q: p + 4 * c.length }; })
    .filter(({ c, q, p }) => (c.length === 1 || c.length === 3) && p > job + 0x40 && c.every((t) => t.mode > 0) && (img[q] === 0xcc || img[q] === 0xdc) && ins.some((r) => r > q && r < q + 0x18 && test(r, 0xc8)?.mode === 1));
  if (chains.length !== 1) no(`one test of the modes with 14 rows (${chains.length})`);
  const { q, c } = chains[0], two = ins.filter((p) => p > q && p < q + 0x200).map((p) => test(p, 0xc9)).filter((t) => t && t.reg === c[0].reg && t.mode > 1);
  if (two.length > 1) no(`one mode of two frames (${two.length})`);
  // the limits: `add 691,Dn` and, within 0x20 bytes, `add LOW,Dm`
  const cells = Math.max(0, job - OLD_CELLS_SPAN), low = new Set();
  for (const p of findBytes(img, [0xfa, null, 0xb3, 0x02])) {
    if (p < cells || p > job || (img[p + 1] & 0xfc) !== 0xc0) continue;
    for (let r = p + 4; r < p + 0x20; r++) if (img[r] === 0xfa && (img[r + 1] & 0xfc) === 0xc0 && s16(r + 2) < -0x100) low.add(-s16(r + 2));
  }
  if (low.size !== 1) no(`one lower limit (${[...low].join(', ') || 'none'})`);
  const targets = OLD_TARGETS.flatMap((pat) => findBytes(img, pat).map((p) => u16(p + pat.indexOf(null))));
  if (targets.length !== 1) no(`one target level (${targets.length})`);
  return { loop: 0x50000000 + loop, job: 0x50000000 + job, flag: u32(img, w + 6), bit: mask, kind: k.word, request, record: pair - grids[0], grids: grids[0], frame, ...out,
    areas, state: areas - 4 - state_size, state_size, rows14: c.map((t) => t.mode), frames2: two[0]?.mode ?? null, low: [...low][0], linear: !findBytes(img, OLD_LOG).some((p) => p > cells && p < job), target: targets[0], place: oldPlace(img), movie: oldMovie(img, c.length) };
}

// The event that ends a GUI animation (fact 'gui_events.animation_end', src/lab/camapp.mjs S-ANIMATION; docs/hle-gaps/
// 4.1.md 4.1.50, 4.4.md 4.4.11): the number the firmware's event-name table, {u32 number, u32 name} (src/lab/play.mjs
// EV_NAMES), gives "EVT_END_ANIMATION" (E118: the entry 0x60fa79f0, D). One string and one entry on each of the 19
// bodies, 0x9ac9 on all (X). Throws where there is not one.
export const animationEnd = (img) => guiEvent(img, 'EVT_END_ANIMATION');
// The number of a GUI event by its name in that table (src/lab/play.mjs H-MODEEND reads its three so)
export function guiEvent(img, name) {
  const { base } = imageBase(img), at = findString(img, name, { nul: true, after: true });
  const entries = at.flatMap((o) => wordsOf(img, (base + o) >>> 0));
  if (entries.length !== 1) throw new Error(`guiEvent: ${entries.length} table entries name ${name}, want one`);
  return u32(img, entries[0] - 4);
}

// The IIC bus driver's completion waits (fact 'iic.waits', src/lab/play.mjs S-IICWAIT, which answers them at once as a
// bus with no device would): a blocking transfer is `mov C,a1; call S; call W`, S the transfer's start, which keeps
// the run-time callback C for the controller's completion, and W the wait for C's flag F with no timeout, `mov -1,d0;
// mov d0,(4,sp); movhu (F),d0; mov sp,a0; exth d0; add 8,a0; mov 1,d1; mov 1,a1; call OlyEvWt`; C sets F, `movhu
// (F),d0; mov 1,d1; exth d0; call` within IIC_CALLBACK_SPAN bytes of its entry (E145: the WHOAMI read of the compass,
// bus channel 5, `mov 0x60065d1f,a1; call 0x50044ae8; call 0x50044d60` at 0x50044c8c, C 0x50044cff, F (0x60041508),
// D; its start writes the controller at 0x9a200080..0x9a200094, X; E143's W 0x5004cbf6, C 0x5004cb95, F (0x60043086),
// D). One W on each of the 18 bodies but E134, which has another driver (its transfers send a message and wait inline,
// 0x50042df1, D): reached from 4 transfers on E145, 3 on E129 and E132, 2 on the others (X, a byte scan of each
// expanded image). Returns the waits found (disassembly notation), [] for none.
const IIC_WAIT = [0x80, 0xff, 0x42, 0x04, 0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x08, 0x85, 0x01, 0x95, 0x01];
const IIC_SET = [0x85, 0x01, 0x18], IIC_CALLBACK_SPAN = 0x30;
export function iicWaits(img) {
  const { base } = imageBase(img), waits = new Set();
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xdd) continue;                                           // mov imm32,a1
    const c = u32(img, p + 2) - base, s = callAt(img, p + 6), w = s && callAt(img, p + 6 + s.len);
    if (c < 0 || c >= img.length || !w || !bytesAt(img, w.to, IIC_WAIT) || !callAt(img, w.to + IIC_WAIT.length)) continue;
    const f = u32(img, w.to + 6);
    let sets = false;
    for (let q = c; q < c + IIC_CALLBACK_SPAN && !sets; q++) sets = img[q] === 0xfc && img[q + 1] === 0xac && u32(img, q + 2) === f && bytesAt(img, q + 6, IIC_SET) && !!callAt(img, q + 6 + IIC_SET.length);
    if (sets) waits.add(0x50000000 + w.to);
  }
  return [...waits].sort((a, b) => a - b);
}

// Where the touch panel's I2C write and read take their length (fact 'touch_args', src/lab/display.mjs tp_i2c_write
// and tp_i2c_read, src/lab/play.mjs S-TPREG), read at the port's places of E143's TOUCH_E143 functions: {sp: k}, the
// u16 at the entry's sp + k, or {reg: 'a1'}. The rule walks a function from its entry to its first ret or retf
// (`ret [regs],F`: the call frame F, its return address at the entry's sp + F), past an opening `add -X,sp`: a
// `movhu (N,sp),Dn` (f8 bc..bf N / fa bc..bf N16) at N - X > F loads a stack argument, the length, and every such load
// must agree. E143's write loads it at 20 (`add -252,sp; ... movhu (272,sp),d2` at 0x501e4e10, F 16) and its read
// takes it in a1 (`mov a1,a2` at 0x501e4f2e, then `mov a2,d2; exthu d2; mov d2,(4,sp)`, the transfer's length, at
// 0x501e4f75, D); the E144 driver's write at 24 (E142 0x5016c8bc: `add -268,sp; ... movhu (292,sp),d2`, F 16, a byte
// argument at 20) and its read at 40 (E142 0x5016cbe8: `movhu (40,sp),d0` at 0x5016cc87, F 36; a1 is a register
// byte, stored at (12,sp), D). E142's player wrote a1 = 6 zero bytes for a 1-byte read into a 12-byte frame and
// returned through the clobbered address to 0x60180000 (X). Found on the 13 bodies whose ports place the functions:
// as E143's on E146 and E147, at 24 and 40 on E144, E139, E137 and E142, at 152 and 36 on E134, E125, E129, E130,
// E132 and E133 (X, a walk at each port's places). A part is missing where the function at the place loads no stack
// argument and (a read) keeps no a1 at its entry (E140's write place 0x5016c56e, not checked as its driver's);
// throws where loads disagree or no ret follows within TOUCH_ARGS_SPAN bytes. The read's register address too
// (read_addr, touchAddr below).
const TOUCH_ARGS_SPAN = 0x400, TOUCH_KEEP = 8;
function touchLength(img, fn, read) {
  const e = fn - 0x50000000;
  let p = e, x = 0;
  if (img[p] === 0xf8 && img[p + 1] === 0xfe) x = -((img[p + 2] << 24) >> 24);
  else if (img[p] === 0xfa && img[p + 1] === 0xfe) x = -((img[p + 2] | img[p + 3] << 8) << 16 >> 16);
  const loads = [];
  let keep = false;
  for (let k = 0; p < e + TOUCH_ARGS_SPAN && !isRet(img, p); k++) {
    const op = img[p], o2 = img[p + 1];
    if (op === 0xf8 && (o2 & 0xfc) === 0xbc) loads.push(img[p + 2] - x);
    if (op === 0xfa && (o2 & 0xfc) === 0xbc) loads.push((img[p + 2] | img[p + 3] << 8) - x);
    if (k < TOUCH_KEEP && (op & 0xfc) === 0x94 && (op & 3) !== 1) keep = true;   // mov a1,An (An != a1)
    p += callAt(img, p)?.len ?? insnLength(op, o2);
  }
  if (!isRet(img, p)) throw new Error(`touchArgs: no return within 0x${TOUCH_ARGS_SPAN.toString(16)} bytes of ${h8(fn)}`);
  const args = [...new Set(loads.filter((n) => n > img[p + 2]))];
  if (args.length > 1) throw new Error(`touchArgs: ${h8(fn)} loads the u16 stack arguments ${args.join(', ')} (frame ${img[p + 2]}), want one`);
  if (args.length) return { sp: args[0] };
  return read && keep ? { reg: 'a1' } : undefined;
}
// The read's register address (read_addr, src/lab/play.mjs S-TPREG): the registers that hold its bytes, the high
// byte first. E143's read takes one byte in d1 (its length in a1); the E144 driver's (and E125's, E120's) opens with
// `mov a1,d0; movbu d0,(N,sp); movbu d1,(N+1,sp)` and sends the two as the address [d1, a1] (E144 0x5018adf5..0x5018adfa,
// the transfer's bytes at 0x5018ae80..0x5018ae8f; E142 0x5016cbea, E125 0x50185999, E120 0x502d9bd4, D): ['d1', 'a1'].
const TOUCH_ADDR16 = [0xf1, 0xd4, 0xf8, 0x92];
function touchAddr(img, read, len) {
  for (let p = read - 0x50000000, k = 0; k < TOUCH_KEEP && !isRet(img, p); k++, p += insnLength(img[p], img[p + 1])) {
    if (bytesAt(img, p, TOUCH_ADDR16) && bytesAt(img, p + 5, [0xf8, 0x96, img[p + 4] + 1])) return ['d1', 'a1'];
  }
  return len?.reg === 'a1' ? ['d1'] : undefined;
}
export function touchArgs(img, write, read) {
  const w = write === null ? undefined : touchLength(img, write, false), r = read === null ? undefined : touchLength(img, read, true);
  const a = read === null ? undefined : touchAddr(img, read, r);
  return { ...(w !== undefined && { write_len: w }), ...(r !== undefined && { read_len: r }), ...(a !== undefined && { read_addr: a }) };
}

// The face plane's colour setter, display_vscdrv_extosd_cpdata_set(channel d0, index d1, word a0) (fact
// 'display.face_colour', and through bin/port.mjs the place of E143's FACE_COLOUR_SET_E143 0x501e061a, src/lab/camapp.mjs
// S-DISPFRAME, which the lab calls for each of the eight colours on both channels): where its trace "[DISP] <DRV>
// :display_vscdrv_extosd_cpdata_set CH=" is held, the entry of the function that loads it, `mov <name>,a0` (fc dc
// imm32) after `mov 3,d0` (entryOf, within FACE_COLOUR_SPAN bytes). Such a setter maps the channel first, prints the
// trace, then stores the word at 4 * index + 0x9c002e00 in the channel's bank (E137 0x50023161, its load 0x5002316b;
// E145 0x5016dc26, after a `ret`, its load 0x5016dc32, D), where E143's stores it untraced (0x501e061a, at 4 * index +
// 0x9bb80d00, D). The name is held once and loaded once on E134, E137, E125, E145, E133, E130, E129 and E132, and on
// none of the other ten (X, a byte scan of each expanded image); the entry is the port's place on E134, E137, E125,
// E129 and E132, and the maps placed none on E145, E133 and E130 (X). Returns the entry (disassembly notation), or
// undefined where the name is not held; throws for a name held or loaded twice, held and not loaded, or no entry.
const FACE_COLOUR_TRACE = '[DISP] <DRV> :display_vscdrv_extosd_cpdata_set CH=', FACE_COLOUR_SPAN = 0x20;
export function faceColourSet(img) {
  const { base } = imageBase(img), at = findString(img, FACE_COLOUR_TRACE, { nul: true });
  if (!at.length) return undefined;
  const loads = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xdc && img[o - 2] === 0x80 && img[o - 1] === 0x03);   // mov 3,d0; mov <name>,a0
  if (at.length > 1 || loads.length !== 1) throw new Error(`faceColourSet: "${FACE_COLOUR_TRACE}" ${at.length} times, loaded ${loads.length} times, want one each`);
  const e = entryOf(img, loads[0], FACE_COLOUR_SPAN);
  if (e === undefined) throw new Error(`faceColourSet: no function entry within 0x${FACE_COLOUR_SPAN.toString(16)} bytes before the load at ${h8(0x50000000 + loads[0])}`);
  return 0x50000000 + e;
}

// The application's shooting service, entered and left (fact 'shooting', and through bin/port.mjs the places of E143's
// SHOOTING_START 0x50ae1124 and SHOOTING_END 0x50ad7e8a, src/lab/camapp.mjs S-RELSEQ): the load of each one's opening
// trace, `mov <name>,d0` (fc cc imm32) of "OlyHfwOpeShoot::startShootingService start" / "...::endShooting Service
// start" before `mov d0,(4,sp); clr d0; call` (E143 0x50ae1124 / 0x50ad7e8a, E139 0x5081c17b / 0x5081271b, E134
// 0x5084050b / 0x50836b06, D). Each name is held once and loaded once on each of the 18 expanded images; the sites are
// the port's places wherever its map placed one, and the map placed no start on E134, E125, E129, E132 and the E118
// family (X, a byte scan). The same for the application's through-image control OlyHfwOpeShoot::ctrlAutoThrough(ctrl)
// (auto_through, the place of E143's 0x50abd373, src/lab/camapp.mjs S-THROUGH, which reads ctrl in d0 at the entry),
// the function that loads "OlyHfwOpeShoot::ctrlAutoThrough() s ctrl[%d]": the entry of the function holding the load
// (entryOf, within SHOOTING_SPAN bytes; E143 0x50abd373, its load 0x50abd384; E145 0x506aad24, `mov d1,d2; mov d0,d3`
// and the trace prints d3, its load 0x506aad33, called from 0x506ecc3f, D). The name is held once and loaded once on
// each of the 18 expanded images; the entry is the port's place on every body whose map placed one, and the maps placed
// none on E145, E129, E132 and the E118 family (X, a byte scan). Returns {start, end, auto_through} (disassembly
// notation; a part missing where its name is not held); throws for a name held or loaded twice, held and not loaded, or
// an auto_through load with no entry.
const SHOOTING_TRACE = { start: 'OlyHfwOpeShoot::startShootingService start', end: 'OlyHfwOpeShoot::endShootingService start',
  auto_through: 'OlyHfwOpeShoot::ctrlAutoThrough() s ctrl[%d]' };
const SHOOTING_ENTRY = new Set(['auto_through']), SHOOTING_SPAN = 0x40;
export function shootingService(img) {
  const { base } = imageBase(img), out = {};
  for (const [k, name] of Object.entries(SHOOTING_TRACE)) {
    const at = findString(img, name, { nul: true });
    if (!at.length) continue;
    const sites = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xcc);                    // mov <name>,d0
    if (at.length > 1 || sites.length !== 1) throw new Error(`shootingService: "${name}" ${at.length} times, loaded ${sites.length} times, want one each`);
    const o = SHOOTING_ENTRY.has(k) ? entryOf(img, sites[0], SHOOTING_SPAN) : sites[0];
    if (o === undefined) throw new Error(`shootingService: no function entry within 0x${SHOOTING_SPAN.toString(16)} bytes before the load of "${name}" at ${h8(0x50000000 + sites[0])}`);
    out[k] = 0x50000000 + o;
  }
  return Object.keys(out).length ? out : undefined;
}

// What S-RELSEQ's rec view and self timer take from the application's shooting service (fact 'release', src/lab/camapp.mjs;
// docs/hle-gaps/4.3.md 4.3.83): cancel_recview, the load of cancelRecview's opening trace (`mov <name>,d0`, E143
// 0x50ad6a15), which the application calls to end a rec view; self_timer, the halfword its getSelfTimerCount answers
// with, the time left in ms: the one call before the load of the result's trace, `call F; mov d0,d2; mov <name>,d0`
// (E143 0x50adcf0b..0x50adcf13), of a getter `movhu (W),d0; retf` (fc ac W, de 00 00; E143 0x50ab57d7, W 0x6035ef3e;
// E144 0x50834e71, W 0x61e416fe; D). Each trace is held once and loaded once on each of the 19 expanded images (X, a
// byte scan). abort_timer: the camera application's own abort of a running timer, which MENU and OK call (X on E143,
// E144, E130 and E118): the one load of the name "abortSelfTimer" into a2 that a method's call follows, `mov <name>,a2;
// mov a2,a0; call; mov (a0),a1; mov (n,a1),a1` (E143 0x5107bbd2, E144 0x50d0a0b8; D). Returns {cancel_recview,
// abort_timer (disassembly notation), self_timer (run-time)}; undefined where neither trace is held; throws for a
// trace held or loaded twice, one alone, or another form at one of them.
const RELEASE_TRACE = { cancel_recview: 'OlyHfwOpeShoot::cancelRecview start', self_timer: '[FWK]getSelfTimerCount ret %d' };
const RELEASE_ABORT = 'abortSelfTimer', RELEASE_ABORT_CALL = [0x20, 0x0c, 0xf0, 0x04, 0xfa, 0x25];
export function releaseCalls(img) {
  const { base } = imageBase(img), site = {};
  for (const [k, name] of Object.entries(RELEASE_TRACE)) {
    const at = findString(img, name, { nul: true });
    if (!at.length) continue;
    const sites = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xcc);                    // mov <name>,d0
    if (at.length > 1 || sites.length !== 1) throw new Error(`releaseCalls: "${name}" ${at.length} times, loaded ${sites.length} times, want one each`);
    site[k] = sites[0];
  }
  const held = Object.keys(site);
  if (!held.length) return undefined;
  if (held.length !== Object.keys(RELEASE_TRACE).length) throw new Error(`releaseCalls: only "${RELEASE_TRACE[held[0]]}" is held`);
  const o = site.self_timer, c = [7, 5].map((len) => callAt(img, o - 1 - len)).find((x, i) => x && x.len === [7, 5][i]);
  if (img[o - 1] !== 0x82 || !c || !bytesAt(img, c.to, [0xfc, 0xac]) || !bytesAt(img, c.to + 6, [0xde, 0, 0])) {
    throw new Error(`releaseCalls: no 'call F; mov d0,d2' of a halfword getter before ${h8(0x50000000 + o)}`);
  }
  const abort = findString(img, RELEASE_ABORT, { nul: true }).flatMap((at) => loadsOf(img, base + at))
    .filter((p) => bytesAt(img, p, [0xfc, 0xde]) && bytesAt(img, p + 6, [0x98, 0xdd]) && bytesAt(img, p + 12, RELEASE_ABORT_CALL));
  if (abort.length !== 1) throw new Error(`releaseCalls: "${RELEASE_ABORT}" loaded ${abort.length} times before a method's call, want one`);
  return { cancel_recview: 0x50000000 + site.cancel_recview, self_timer: u32(img, c.to + 2), abort_timer: 0x50000000 + abort[0] };
}

// The standby gate of OlyHfwOpeShoot::endShootingService on the bodies whose shooting phase is a word (fact
// 'shooting_end', src/lab/camapp.mjs S-SEQSTANDBY): the one call within SHOOTING_END_SPAN bytes after the function's
// opening trace (shootingService's end), before the load of the refusal it guards (0xf0000058, returned with the service
// left running), of a plain word getter `mov (W),d0; retf` (fc a4 W, de 00 00) followed by `cmp n,d0; beq`. E142
// 0x5076a800 calls 0x5074aab2 (the port's place of E143's phase query 0x50ab57e9; W 0x61fa748c) and wants 1, the
// number the sequence's standby stores there (its setter 0x5074b69a, trace "SEQ=%d"; CmpShc_ShootingSequenceBase at
// 0x508e63fd, D); the same form on E140, E137, E133, E130, E145, E129 and E132 (D, X: the rule on each image). The
// bodies whose query asks a sequence controller (E143 0x50ab57e9: E146, E147, E144, E148, E139, E134, E125) compare
// 101 and then 100, the query's answer with no controller, so their end passes without one (their
// compared word, the service's own, comes after the refusal); the E118 family's end asks no phase (D). Returns {gate:
// the call's return address, query, word, standby} (disassembly notation, W run-time), or undefined where there is no
// such call; throws for two.
const SHOOTING_END_SPAN = 0x100, END_REFUSED = 0xf0000058;
export function shootingEnd(img) {
  const end = shootingService(img)?.end;
  if (end === undefined) return undefined;
  const from = end - 0x50000000, got = [];
  for (let p = from; p < from + SHOOTING_END_SPAN && loadAt(img, p) !== END_REFUSED; p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p), q = c && p + c.len;
    if (!c || !bytesAt(img, c.to, [0xfc, 0xa4]) || !bytesAt(img, c.to + 6, [0xde, 0, 0])) continue;
    if (img[q] === 0xa0 && img[q + 2] === 0xc8) got.push({ gate: 0x50000000 + q, query: 0x50000000 + c.to, word: u32(img, c.to + 2), standby: img[q + 1] });
  }
  if (got.length > 1) throw new Error(`shootingEnd: ${got.length} compared word getters after ${h8(end)} (${got.map((g) => h8(g.gate)).join(', ')}), want one`);
  return got[0];
}

// The remaining-shots query (fact 'card.shots_query', and through bin/port.mjs the place of E143's SHOTS_QUERY_E143
// 0x50419164, src/lab/camapp.mjs S-CARD, which answers it in d0): the function the application's
// OlyHfwOpeShoot::getAvailableShootCount calls for the count, the callee of the call between the method's start and end
// traces ("OlyHfwOpeShoot::getAvailableShootCount start", "... end = available %d waitSave %d") that is followed by
// `movhu d0,(An)` (f0 70..73), the method's store of the count, but for a callee the method also calls right after a
// `mov imm,d0`: its settings read, through which the bodies with a gate read a kept count (E143 `mov 1436,d0; call
// 0x503c4ba8; movhu d0,(a3)` at 0x50ad89bf, taken where setting 477 is 1 and 484 is not 0, D; not taken in a session,
// X). The callee is a module request of one of three forms (D): the query proper on the E143 family and E144, E139,
// E134, E137 and E125 (E143 0x50419164, called at 0x50ad89d6 and 0x50ad8a51; it opens with the trace `mov 4,d0; mov
// 1,d1; mov 0x200f0,a0; call`, reads settings 1129 and 1134 and calls the count 0x50416d9a per slot); the module
// 0x2800c's three-argument wrapper of the count (`mov a0,a2; mov d1,d2; mov d0,d3; mov 4,d0; mov 1,d1; mov 0x2800c,a0`)
// on E142, E140 and E145 (E142 0x502c79db, called at 0x5076b263, calling the count 0x502d0a38) and on E133, E130, E129
// and E132 (E133 0x502dab10); a wrapper with no trace on the E118 family (E118 0x502c2877). Before this rule the place
// was the callee the store `mov d0,d2; mov -1,d0; call d16 [d2,d3],16; mov d2,(abs32)` follows: E143's 0x517fdb32
// stores the count to 0xa320c08c under the lock 0x517fddbc, a component whose init message is sent at 0x517ecc22,
// amid the Wi-Fi manager's app-protocol sequence (D), and which no session runs (X); on E142, E140 and E145 it calls
// the query proper (E142 0x502d2e89), which their application does not, so S-CARD answered nothing there, their count
// was the count function's own, 0, and the GUI's card-full test (E143 0x51055c38, through the HLS API 0x20116 whose
// handler calls the method) showed "Card Full" (X: S-CARD's hook counts per session; with this place E142, E140 and
// E145 ask it 27, 27 and 10 times and E142 and E140 show 999 shots). Each trace is held and loaded once on each of the
// 18 expanded images, and exactly one callee is left on each (X, a byte scan). Returns the entry (disassembly
// notation); throws for a trace not held or loaded once, or for none or two callees.
const SHOTS_TRACE = ['OlyHfwOpeShoot::getAvailableShootCount start', 'OlyHfwOpeShoot::getAvailableShootCount end = available %d waitSave %d'];
// mov imm8,d0 (80 xx), mov imm16,d0 (2c xx xx), mov imm32,d0 (fc cc imm32)
const movImmD0 = (img, p) => img[p] === 0x80 || img[p] === 0x2c || (img[p] === 0xfc && img[p + 1] === 0xcc);
export function shotsQuery(img) {
  const { base } = imageBase(img);
  const [from, to] = SHOTS_TRACE.map((name) => {
    const at = findString(img, name, { nul: true }), sites = at.length === 1 ? loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xcc) : [];
    if (sites.length !== 1) throw new Error(`shotsQuery: "${name}" held ${at.length} times, loaded ${sites.length} times, want one each`);
    return sites[0];
  });
  const stored = new Set(), settings = new Set();
  for (let p = from, prev = -1; p < to; prev = p, p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p);
    if (!c) continue;
    if (prev >= 0 && movImmD0(img, prev)) settings.add(c.to);
    if (img[p + c.len] === 0xf0 && (img[p + c.len + 1] & 0xfc) === 0x70) stored.add(c.to);
  }
  const q = [...stored].filter((t) => !settings.has(t));
  if (q.length !== 1) throw new Error(`shotsQuery: ${q.length} callees whose result getAvailableShootCount stores (${q.map((t) => h8(0x50000000 + t)).join(', ')}), want one`);
  return 0x50000000 + q[0];
}

const DETECT_FORM = [0x81, 0x1d, 0xa5, null, 0xc2, null, 0x1c, 0xe0, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x80, 0xa0,
  0x02, 0xc8, null, 0xa0, 0x03];
export function cardDetect(img) {
  const tests = [];
  for (let o = img.indexOf(0xf8); o >= 0; o = img.indexOf(0xf8, o + 1)) {
    const at = o - 5;
    if (at < 7 || !bytesAt(img, at, DETECT_TEST)) continue;
    const c = [7, 5].map((n) => ({ n, c: callAt(img, at - n) })).find(({ n, c }) => c?.len === n);
    if (c) tests.push(c.c.to);
  }
  if (tests.length !== 1) throw new Error(`cardDetect: ${tests.length} card-present tests in the drive status, want one`);
  const t = tests[0];
  if (!bytesAt(img, t, DETECT_FORM)) throw new Error(`cardDetect: the test ${h8(0x50000000 + t)} is not the detect-state read`);
  return { table: u32(img, t + 10), drives: img[t + 3] };
}

// The C-AF lock-on (src/lab/caf.mjs; docs/hle-gaps/4.4.md 4.4.22): the focus library's own functions that decide, frame
// by frame, whether continuous AF follows a jump of the subject or holds the lens, by the "C-AF Sensitivity" setting,
// and the line fit of the last frames they compare the frame with. D unless tagged, from E148's code (run-time
// addresses here; its focus library is linked in one piece at 0x60708000 on):
// - init and exec are the functions that print "lock_on_init" and "lock_on_exec start" (0x607199e3, the level
//   in d0; 0x60719caf, the frame in a0): a function's entry is the nearest call target at or before the site
// - state: the words those two print under their own names, each `movbu (S),d0` or `movhu (S),d0` right before the
//   name's load; level, init's `movbu d2,(L); extb d2; cmp -2,d2` (0x60719a50)
// - now: the time (us) asked right before the traces "stop", "start" and "continue" of exec's body (0x6074db5b)
// - depth: the focus depth in lens pulses, exec's last call before it reads pulse_mag_th_plus (0x60734740); kind: the
//   lens's class, depth's first call (0x60733ab0); corrected: the first call of the function that takes the frame's
//   distance from the prediction, the second call after each "p-dest" trace that carries on to it (0x6071a52e, its
//   0x60735751: whether the positions need the correction by the lens's zoom step)
// - the frame's end, one run of calls in the focus library's calculation task (0x6074b765..0x6074b7ae, CAF_FRAME): push
//   (the record into the ring of 16), list (its records, newest first), restart (the fit left, on a record that asks
//   for it), status (the shot's own words), current (the fit in use), fit, commit
// - clear_ring: the function that clears the count word `list` reads and the next (0x6071deba); set_record, right after
//   it, keeps the pointer `push` copies from (0x6071deca); clear_fit: the call after clear_ring's in C-AF's reset
//   (0x6071a721)
// Functions in the disassembly notation, words as run-time addresses. undefined on an image without the two names (the
// rule was read on E148 alone; the other bodies: ?); throws where a part is not found once.
const CAF_FRAME = [0xdd, null, null, null, null, 0xc0, 0x08, 0x5c, null, 0x80, 0x10, 0xdd, null, null, null, null, 0xc0, 0x08, 0x93, 0xf0, 0x07, 0xf8, 0x41, 0x6e, 0xa0, 0x01, 0xc9, 0x09,
  0xdd, null, null, null, null, 0x00, 0x04, 0xdd, null, null, null, null, 0x00, 0x00, 0x92, 0xdd, null, null, null, null, 0x00, 0x04, 0xf1, 0xd1, 0x4e, 0x04, 0x58, null, 0x9d, 0x98,
  0xdd, null, null, null, null, 0xf0, 0x54, 0xf1, 0xec, 0xdd, null, null, null, null, 0xe0, 0x10];
const CAF_FRAME_CALLS = { push: 0, list: 11, restart: 28, status: 35, current: 43, fit: 58, commit: 67 };
const CAF_STATE = { need: ['is_need_execute', 0xa8], hold_ms: ['lock_on_time', 0xac], th_plus: ['pulse_mag_th_plus', 0xa8], th_minus: ['pulse_mag_th_minus', 0xa8],
  line_valid: ['s:is_1D_valid', 0xa8], holding: ['s:is_execute', 0xa8], status: ['s:status', 0xa8] };
const CAF_ENTRY_SPAN = 0x200, CAF_EXEC_SPAN = 0xC00;
export function cafLockOn(img) {
  const rule = 'cafLockOn', D = (o) => 0x50000000 + o;
  const names = [...Object.values(CAF_STATE).map(([n]) => n), 'lock_on_init', 'lock_on_exec start', 'stop', 'start', 'continue', 'p-dest'];
  if (!hasString(img, 'lock_on_init') || !hasString(img, 'lock_on_exec start')) return undefined;
  const { base } = imageBase(img), addr = new Map(names.flatMap((n) => findString(img, n).map((o) => [(base + o) >>> 0, n])));
  const sites = new Map(names.map((n) => [n, []]));
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    const v = loadAt(img, p);
    if (v !== null && addr.has(v)) sites.get(addr.get(v)).push(p);
  }
  const one = (list, what) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} ${what} (${list.map((o) => h8(D(o))).join(', ')}), want one`); return list[0]; };
  const same = (list, what) => one([...new Set(list)], what);
  const entry = (name) => {
    const site = one(sites.get(name), `loads of "${name}"`), to = callsWhere(img, (t) => t <= site && site - t < CAF_ENTRY_SPAN).map((c) => c.to);
    if (!to.length) throw new Error(`${rule}: no function entry before the load of "${name}" at ${h8(D(site))}`);
    return to.reduce((a, b) => Math.max(a, b));
  };
  const init = entry('lock_on_init'), exec = entry('lock_on_exec start'), inExec = (p) => p > exec && p - exec < CAF_EXEC_SPAN;
  const state = Object.fromEntries(Object.entries(CAF_STATE).map(([key, [name, op]]) => {
    const at = one(sites.get(name).filter((p) => (inExec(p) || (p > init && p - init < CAF_ENTRY_SPAN)) && bytesAt(img, p - 6, [0xfc, op])), `prints of "${name}"`);
    return [key, u32(img, at - 4)];
  }));
  const lv = oneAt(img, [0xfc, 0x8a, null, null, null, null, 0x12, 0xaa, 0xfe], rule, 'level stores', init, init + CAF_ENTRY_SPAN);
  if (lv === null) throw new Error(`${rule}: no store of the level in ${h8(D(init))}`);
  state.level = u32(img, lv + 2);
  const now = same(['stop', 'start', 'continue'].map((n) => { const p = one(sites.get(n).filter(inExec), `traces "${n}"`); return callAt(img, p - 7)?.to; }), 'time functions before the traces');
  if (now === undefined) throw new Error(`${rule}: no call before the traces of ${h8(D(exec))}`);
  const depthAt = oneAt(img, [0xdd, null, null, null, null, 0x80, 0x18, 0xfc, 0xa9, ...le32(state.th_plus)], rule, 'depth calls', exec, exec + CAF_EXEC_SPAN);
  if (depthAt === null) throw new Error(`${rule}: no focus depth in ${h8(D(exec))}`);
  const depth = callAt(img, depthAt).to, kind = callAt(img, depth)?.to;
  // the prediction's distance: past the trace's own call, the next call but the lock-on's own small ones
  const dist = one(sites.get('p-dest').filter(inExec).flatMap((p) => {
    const out = [];
    for (let q = p + 6; q < p + 48;) { const c = callAt(img, q); if (c) out.push(c.to); q += c?.len ?? insnLength(img[q], img[q + 1]); }
    return out;
  }).filter((t, k, all) => all.indexOf(t) === k && bytesAt(img, t, [0x43, 0x04, 0x86, 0xf1, 0xe2, 0xdd])), 'prediction distances');
  const f = oneAt(img, CAF_FRAME, rule, 'ends of the frame');
  if (f === null) throw new Error(`${rule}: no end of the frame`);
  const frame = Object.fromEntries(Object.entries(CAF_FRAME_CALLS).map(([k, o]) => [k, callAt(img, f + o).to]));
  if (!bytesAt(img, frame.list, [0xfc, 0xa5])) throw new Error(`${rule}: ${h8(D(frame.list))} does not read the ring's count`);
  const count = u32(img, frame.list + 2);
  const clear = oneAt(img, [0x00, 0xfc, 0x81, ...le32(count), 0xfc, 0x81, ...le32(count + 4), 0xde, 0x00, 0x00, 0xfc, 0x80, ...le32(count - 4), 0xde], rule, 'clears of the ring');
  if (clear === null || !bytesAt(img, frame.push, [0xfc, 0xa1, ...le32(count - 4)])) throw new Error(`${rule}: the ring's clear and record pointer are not in the form read`);
  const clearFit = same(callsWhere(img, (t) => t === clear).map((c) => callAt(img, c.at + c.len)?.to).filter((t) => t !== undefined), 'calls after the ring\'s clear');
  if (kind === undefined) throw new Error(`${rule}: no lens class in ${h8(D(depth))}`);
  return {
    init: D(init), exec: D(exec), now: D(now), depth: D(depth), kind: D(kind), corrected: D(callAt(img, dist + 5).to),
    clear_ring: D(clear), set_record: D(clear + 16), clear_fit: D(clearFit), ...Object.fromEntries(Object.entries(frame).map(([k, o]) => [k, D(o)])), state,
  };
}
