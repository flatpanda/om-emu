// The rules of the inputs the camera's drivers take by themselves (src/lab/eye.mjs; docs/hle-gaps/4.7.md 4.7.70). Asked
// at a session's start through ruleOf (src/fw/rules.mjs), so no table of bin/port.mjs holds them. The addresses in the
// comments are E143's, D.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt } from './facts-scan.mjs';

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
// body with no such pin set-up (E147's driver polls the pin instead, 0x5005277e). Throws where a step finds two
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
