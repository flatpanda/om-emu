// The rules of the inputs the camera's drivers take by themselves (src/lab/eye.mjs; docs/hle-gaps/4.7.md 4.7.70). Asked
// at a session's start through ruleOf (src/fw/rules.mjs), so no table of bin/port.mjs holds them. The addresses in the
// comments are E143's, D.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, findBytes, le32, sioRegs } from './facts-scan.mjs';

const D = (o) => h8(0x50000000 + o), ANY = null;
// the eye sensor's pin set-up (0x500514be): `mov PIN,d0; mov 5,d1; call mode; call arm; mov PIN,d0; call disable; ret`,
// the disable another pin function than the mode; it follows the clear of its record (`mov R,a0; clr d0; mov 24,d1;
// call memset`), which is its function's start
const PIN_SETUP = [0x80, ANY, 0x85, 0x05, 0xcd, ANY, ANY, 0x80, 0x08, 0xcd, ANY, ANY, 0x00, 0x04, 0x80, ANY, 0xcd, ANY, ANY, 0x00, 0x04, 0xdf, 0x00, 0x04];
const PIN_CLEAR = [0xfc, 0xdc, ANY, ANY, ANY, ANY, 0x00, 0x85, 0x18, 0xdd, ANY, ANY, ANY, ANY, ANY, ANY];
// its module init after its two calls (0x50050db0): `movhu (id),d0; exth d0; call act_tsk`
const TASK_START = [0xfc, 0xac, ANY, ANY, ANY, ANY, 0x18, 0xdd];

// The eye sensor's driver where its pin interrupts (E143, E146): {init: its module init (0x50050db0), the one caller of
// the pin set-up at its second instruction, id: its task's id word (0x60042da8), pin: its GIO pin (112)}, or null on a
// body with no such pin set-up (E147's driver polls the pin instead: eyePoll below). Throws where a step finds two
export function eyeDriver(img) {
  const sets = [];
  for (let o = img.indexOf(PIN_SETUP[0]); o >= 0; o = img.indexOf(PIN_SETUP[0], o + 1)) {
    if (bytesAt(img, o, PIN_SETUP) && img[o + 1] === img[o + 15] && bytesAt(img, o - PIN_CLEAR.length, PIN_CLEAR)) sets.push(o);
  }
  if (!sets.length) return null;
  if (sets.length > 1) throw new Error(`eyeDriver: ${sets.length} pin set-ups (${sets.map(D).join(', ')}), want one`);
  const start = sets[0] - PIN_CLEAR.length, inits = [];
  for (let o = img.indexOf(0xcd); o >= 0; o = img.indexOf(0xcd, o + 1)) {
    if (callAt(img, o + 5)?.to === start && bytesAt(img, o + 10, TASK_START)) inits.push(o);
  }
  if (inits.length !== 1) throw new Error(`eyeDriver: ${inits.length} module inits call the pin set-up ${D(start)} (${inits.map(D).join(', ')}), want one`);
  return { init: 0x50000000 + inits[0], id: u32(img, inits[0] + 12), pin: img[sets[0] + 1] };
}

// The driver that polls (E147's addresses, D). Its task (0x500526f1) waits its period and, while it watches the eye,
// `cmp 1,d0; bne; mov PIN,d0; call read; cmp 0,d0; bne; mov 4,d0; call handler` (0x5005277a), the pin an imm8 or an
// imm16
const POLL_TEST = [0xa0, 0x01, 0xc9, ANY], POLL_LOW = [0xa0, 0x00, 0xc9, ANY, 0x80, 0x04];
// the wait: `movhu (P),d0; call dly_tsk; movbu (phase),d0`, at most POLL_BACK bytes before
const POLL_BACK = 0x90;
// the module init (0x50052632): `movhu (id),d0; exth d0; mov name,a0; mov 1,d1; call` behind another function's ret, at
// most INIT_BACK bytes before its `mov 10,d0; movhu d0,(P)`
const MODULE_INIT = [0xdf, ANY, ANY, 0xfc, 0xac, ANY, ANY, ANY, ANY, 0x18, 0xfc, 0xdc, ANY, ANY, ANY, ANY, 0x85, 0x01], INIT_BACK = 0xc0;
// the driver's set-up (0x50051f9e), which its task calls: `clr d0; movhu d0,(S); mov CH,d0; movbu d0,(S + 4); mov 1,d0;
// movbu d0,(S + 5)`, CH PER_SIO's channel
const POLL_SETUP = [0x00, 0xfc, 0x83, ANY, ANY, ANY, ANY, 0x80, ANY, 0xfc, 0x82, ANY, ANY, ANY, ANY, 0x80, 0x01, 0xfc, 0x82, ANY, ANY, ANY, ANY];
// the GIO driver's read of a pin's level (0x50002a37): `mov T,a0; mov (d0,a0),a0; mov (a0),Dn; and 16,Dn; lsr 4,Dn`
const PIN_LEVEL = [0xfc, 0xdc, ANY, ANY, ANY, ANY, 0xf3, 0x80, ANY, 0xf8, ANY, 0x10, 0xf8, ANY, 0x04], LEVEL_LOAD = 8;
// the update (0x50052a22): `movbu d0,(state)` at most STATE_BACK bytes before the first load of the event's number
const EYE_EVENT = [0xfc, 0xcc, 0x01, 0x23, 0x02, 0x02], EVENT_SPAN = 0x400, STATE_BACK = 0x24;

const one = (list, what) => {
  if (list.length !== 1) throw new Error(`eyePoll: ${list.length} ${what} (${list.map(D).join(', ')}), want one`);
  return list[0];
};
// The eye sensor's driver where it polls its chip's output pin and then reads the chip over IIC (E125, E130, E134,
// E137, E139, E140, E144, E147, E148): {init: its module init, poll: the poll in its task, pin, read: the GIO driver's
// pin read, level: the instruction of it that loads the pin's word with the word's address in a0, channel: PER_SIO's,
// state: the eye word, sio_regs: sioRegs'}, or null on a body with no such poll. Throws where a step finds none or two
export function eyePoll(img) {
  const polls = [];
  for (const o of findBytes(img, POLL_LOW)) {
    if (!callAt(img, o + POLL_LOW.length)) continue;
    for (const [len, op] of [[2, 0x80], [3, 0x2c]]) for (const call of [5, 7]) {
      const at = o - call - len;
      if (img[at] === op && callAt(img, at + len)?.len === call && bytesAt(img, at - POLL_TEST.length, POLL_TEST)) {
        polls.push({ at, pin: len === 2 ? img[at + 1] : img[at + 1] | img[at + 2] << 8, read: callAt(img, at + len).to });
      }
    }
  }
  if (!polls.length) return null;
  one(polls.map((p) => p.at), 'polls of a pin');
  const [{ at, pin, read }] = polls;
  let period = null;
  for (let p = at - 1; p > at - POLL_BACK && period === null; p--) {
    if (img[p] === 0xfc && img[p + 1] === 0xac && bytesAt(img, p + 6 + (callAt(img, p + 6)?.len ?? img.length), [0xfc, 0xa8])) period = u32(img, p + 2);
  }
  if (period === null) throw new Error(`eyePoll: no wait of a period before the poll ${D(at)}`);
  const store = one(findBytes(img, [0x80, 0x0a, 0xfc, 0x83, ...le32(period)]), `stores of 10 ms in the period's word ${h8(period)}`);
  const inits = [];
  for (let p = store - INIT_BACK; p < store; p++) if (bytesAt(img, p, MODULE_INIT) && callAt(img, p + MODULE_INIT.length)) inits.push(p + 3);
  const init = one(inits, 'module inits');
  const calls = new Set();
  for (let p = at - POLL_BACK - 0x40; p < at; p++) { const c = callAt(img, p); if (c) calls.add(c.to); }
  const setup = one([...calls].filter((to) => bytesAt(img, to, POLL_SETUP) && u32(img, to + 11) === u32(img, to + 3) + 4 && u32(img, to + 19) === u32(img, to + 3) + 5), 'set-ups of the chip\'s transfers');
  const level = one(findBytes(img, PIN_LEVEL).filter((o) => (img[o + LEVEL_LOAD] & 0xf3) === 0x70), 'reads of a pin\'s level') + LEVEL_LOAD;
  const said = findBytes(img, EYE_EVENT).filter((o) => o > at && o < at + EVENT_SPAN);
  if (!said.length) throw new Error(`eyePoll: no EV_EYESENSOR_STATUS after the poll ${D(at)}`);
  const words = [];
  for (let p = said[0] - STATE_BACK; p < said[0]; p++) if (img[p] === 0xfc && img[p + 1] === 0x82) words.push(p);
  const state = u32(img, one(words, 'stores of the eye word before the event') + 2), V = 0x50000000;
  return { init: V + init, poll: V + at, pin, read: V + read, level: V + level, channel: img[setup + 8], state, sio_regs: sioRegs(img, 'eyePoll') };
}
