// S-SHOEFLASH: a flash on the hot shoe (docs/hle-gaps/4.7.md 4.7.66), which answers the requests STB_EXTERNAL sends over
// the shoe's serial channel (src/lab/shoe.mjs). Off by default: the shoe is empty until the input asks for a flash.
//   the input   {type: 'flash', flash: null} (the shoe empty) or {type: 'flash', flash: {mode, charge, ready, code}}, each
//               field optional; the session tokens flash:on, flash:off and flash:mode=manual,charge=camera are the same
//               (host/session.mjs)
//   mode        what the flash's own switch says: ttl, auto, manual, fp-ttl or fp-manual (super FP)
//   charge      who charges it: flash (itself, from its own batteries) or camera (the capabilities' charge type 2: the
//               camera switches the charge with request 0x08, and it is ready once that has been on)
//   ready       false: it never reports a full charge
//   code        the number it names itself with, the maker note's tag 0x1001. The default names no product
// It is an invented flash. The requests, the replies' lengths, their sums and what each reply bit does are the
// firmware's (D, E143's addresses below); that a real flash answers these numbers is not known (A-SHOEFLASH-1).
//
// A request is one byte 0x00 (the wake, no reply) or 0x55, a command, data and, with data, the sum of all bytes after the
// 0x55; 0xd6..0xd8 have the two fixed bytes 0x55 0xaa instead (0x501b5a45). A longer reply ends with the sum of the
// request's bytes after its 0x55 and of the reply's others (0x501b92b5, 0x501b97bf, 0x501b99af; 0xd6: from 469 =
// 0xd6 + 0x55 + 0xaa, 0x501b5795). A request this flash's description leaves no room for is an error, not silence.
export const FLASH_MODES = { ttl: 1, auto: 4, manual: 8, 'fp-ttl': 16, 'fp-manual': 32 };     // the firmware's mode bits
export const FLASH_CHARGES = ['flash', 'camera'];
export const FLASH_DEFAULT = { mode: 'ttl', charge: 'flash', ready: true, code: 20 };
// What the description fixes: the id 4 (bits 2..4 of 0x82's first byte: below 3 the camera asks 0x83..0x85 too, 5 and up
// take the long forms 0x8d and 0x0b, 0x501b87a4, 0x501bb1f8), guide values in eighths of an EV (0x501b9651; I: the
// unit), the delays in ms from a light command to the flash (0x501b99cb), the firmware version and the serial number
export const FLASH_FIXED = { id: 4, gv_max: 80, gv_min: 24, fp_max: 60, fp_min: 24, delay_ms: 10, firmware: 0x1000, serial: 1 };
// the codes the firmware treats apart: 53 is a microphone (0x501b8132), 77 is refused (0x501b97ef), 54 and up and 63
// change what follows (0x501b8196, 0x501b93ae)
export const CODES = [1, 52];

const text = (v) => { const s = JSON.stringify(v); return s === undefined ? String(v) : s.slice(0, 80); };
// an input's flash with every field, or null for the empty shoe; RangeError for another
export function flashSource(flash) {
  if (flash === null) return null;
  if (typeof flash !== 'object' || Array.isArray(flash)) throw new RangeError(`flash: ${text(flash)}: null (an empty shoe) or {${Object.keys(FLASH_DEFAULT).join(', ')}}`);
  const other = Object.keys(flash).filter((k) => !Object.hasOwn(FLASH_DEFAULT, k));
  if (other.length) throw new RangeError(`flash: ${other.join(', ')}: the fields are ${Object.keys(FLASH_DEFAULT).join(', ')}`);
  const f = { ...FLASH_DEFAULT, ...flash };
  if (typeof f.mode !== 'string' || !Object.hasOwn(FLASH_MODES, f.mode)) throw new RangeError(`flash: mode ${text(f.mode)}: ${Object.keys(FLASH_MODES).join(', ')}`);
  if (!FLASH_CHARGES.includes(f.charge)) throw new RangeError(`flash: charge ${text(f.charge)}: ${FLASH_CHARGES.join(', ')}`);
  if (typeof f.ready !== 'boolean') throw new RangeError(`flash: ready ${text(f.ready)}: true or false`);
  if (!Number.isInteger(f.code) || f.code < CODES[0] || f.code > CODES[1]) throw new RangeError(`flash: code ${text(f.code)}: ${CODES.join('..')}`);
  return f;
}

const sum = (a) => a.reduce((s, b) => (s + b) & 0xff, 0);
const hex = (a) => [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
const be = (v, n) => [...Array(n).keys()].map((k) => (v >>> 8 * (n - 1 - k)) & 0xff);
const ACK = 0x5a;                                    // "accepted" (0x501b85f0, 0x501b874b, 0x501b738c)
const LIGHT = { 0x02: 4, 0x03: 4, 0x04: 4, 0xe0: 6 };   // the light commands to a flash of the old form (0x501b6ffe): their lengths

// The light a request asks for, or null: {pre, gv} of a light command of the old form (0x501b6ffe, D): 0x02 a pre-flash
// of the metering, the others the picture's; the guide value in bits 0..6 of its data, eighths of an EV (bit 7: super
// FP, X in the mode fp-ttl). What 0xe0 asks for is not read: no light
export const lightOf = (tx) => (tx[0] === 0x55 && [0x02, 0x03, 0x04].includes(tx[1]) ? { pre: tx[1] === 0x02, gv: tx[2] & 0x7f } : null);

export class ShoeFlash {
  constructor(flash) {
    this.flash = flashSource(flash);
    this.charged = this.flash.charge === 'flash';      // of a flash the camera charges: request 0x08 has been 1
    this.charging = null;                              // the last 0x08: 'on', 'off', 'pause'
    this.mode_set = null;                              // the last mode set's bytes (hex), 0x501b9c43
    this.light = null;                                 // the last light command's bytes (hex)
    this.asked = {};                                   // how often each command was answered, by its hex
  }
  // The reply to a request (its bytes, the count the camera receives), as bytes, or null where it has none. Throws
  // RangeError for a request a flash of this description does not get
  answer(tx, count) {
    const no = (why) => { throw new RangeError(`the request ${hex(tx)} with ${count} bytes to receive: ${why}`); };
    if (tx.length === 1 && tx[0] === 0x00) return count === 0 ? null : no('the wake has no reply');
    if (tx.length < 2 || tx[0] !== 0x55) no('not 0x55 and a command');
    const c = tx[1], fixed = c >= 0xd6 && c <= 0xd8, rest = [...tx.slice(1)];
    if (fixed && (tx.length !== 4 || tx[2] !== 0x55 || tx[3] !== 0xaa)) no('not the command, 0x55 and 0xaa');
    if (!fixed && tx.length > 2 && sum(rest.slice(0, -1)) !== tx.at(-1)) no('its sum is wrong');
    const body = this._body(c, tx, no);
    const reply = body.length === 1 ? body : [...body, (sum(rest) + sum(body)) & 0xff];
    // (0x7f in the task's state 0 has nothing to receive, 0x501b864e)
    const none = c === 0x7f && count === 0, k = c.toString(16).padStart(2, '0');
    if (!none && reply.length !== count) no(`the flash answers ${reply.length}`);
    this.asked[k] = (this.asked[k] ?? 0) + 1;
    return none ? null : Uint8Array.from(reply);
  }
  _body(c, tx, no) {
    const f = this.flash, F = FLASH_FIXED, bit = FLASH_MODES[f.mode];
    const data = (n) => { if (tx.length !== n) no(`${tx.length} bytes, not ${n}`); };
    if (c === 0x82) {                 // the status (0x501b9292)
      data(2);
      return [(f.ready && this.charged ? 0x80 : 0) | F.id << 2, F.gv_max, F.gv_min, Math.log2(bit), F.fp_max,
        0x00 | F.fp_min,              // bit 7 would be "refuses to flash" (0x501b9700)
        0x00,                         // no lamp (0x501b93fb..0x501b9460)
        0x80 | 127];                  // bit 7: connected, else a poll fails (0x501b932a); the pre-flash maximum
    }
    if (c === 0x86) {                 // the capabilities (0x501b97b4)
      data(2);
      return [f.code,
        0x40 | 0x20 | 0x08,           // super FP manual and TTL; light commands in the manual modes too (0x501b98e7)
        f.charge === 'camera' ? 0x40 : 0,   // the charge type (0x501b98cb); no new-form light commands (bit 7)
        0, 0,
        0x1c];                        // auto, manual and TTL (0x501b981f..0x501b9856); no RC (bits 0, 1)
    }
    if (c === 0x88) { data(2); return [F.delay_ms, 5, 5, 5, 5, 5, 5, 5, 5, 0, 0, 0]; }      // the waits (0x501b99a4)
    if (c === 0xd6) return Array(8).fill(0);          // maker, type and id: 0, which name nothing (0x501b8b54)
    if (c === 0xd7) return [...be(F.firmware & 0xffff, 2), ...be(F.firmware >>> 16, 2)];     // (0x501b8bd6: b2 b3 b0 b1)
    if (c === 0xd8) return be(F.serial, 4);           // (0x501b8c4e)
    if (c === 0x87) { data(13); this.mode_set = hex(tx); return [ACK]; }
    if (c === 0x08) {                                 // the charge (0x501b86a3)
      data(4);
      if (f.charge !== 'camera') no('the charge of a flash that charges itself');
      this.charging = ['off', 'on', 'pause'][tx[2]] ?? no('charge 0, 1 or 2');
      if (this.charging === 'on') this.charged = true;                                      // (A-SHOEFLASH-2: at once)
      return [ACK];
    }
    if (LIGHT[c]) { data(LIGHT[c]); this.light = hex(tx); return [ACK]; }
    if (c === 0x7f) { data(2); return [0x7f]; }       // the power-off, echoed (0x501b868d)
    return no('a command this flash does not have');
  }
  status() { return { ...this.flash, charged: this.flash.ready && this.charged, charging: this.charging, mode_set: this.mode_set, light: this.light, asked: { ...this.asked } }; }
}
