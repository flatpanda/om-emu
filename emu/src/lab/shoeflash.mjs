// S-SHOEFLASH: a flash on the hot shoe (docs/hle-gaps/4.7.md 4.7.66), which answers the requests STB_EXTERNAL sends
// over the shoe's serial channel (src/lab/shoe.mjs). Off by default: the shoe is empty until the input asks for a
// flash.
//   the input   {type: 'flash', flash: null} (the shoe empty) or {type: 'flash', flash: {mode, charge, ready, ...}},
//             each
//               field optional; the session tokens flash:on, flash:off and flash:mode=manual,charge=camera are the same
//               (host/session.mjs)
//   mode        what the flash's own switch says: ttl, auto, manual, fp-ttl or fp-manual (super FP), or multi (I: the
//               name of the mode bit 128). It is in that mode while the camera allows it, else in one the mode set
//               allows (bytes 5 and 8 of 0x87), and says so in its next status: Focus Stacking and Focus BKT allow
//               manual alone (mask 8 of the table 0x602a80cc by 0x501ba47b; D, X). See "The camera's mode" below
//   caps        the modes it has, a list of the names above with ttl, auto or manual among them (none of the three
//             means
//               all three to the camera, 0x501b980d..0x501b981d); null: the first five, and the mode of its switch
//   manual_light  it takes light commands in its manual modes (0x86 byte 1 bit 3, 0x501b98e7); false: the camera only
//               triggers it there and sends no light command (0x501bd06c..0x501bd138)
//   warning     it reports a warning (0x82 byte 0 bits 1..0, 0x501b95e1): not on the shoe for a picture
//               (0x501b39c3..0x501b39cf)
//   closed      it says that it is there and not usable (0x82 byte 5 bit 7, 0x501b9700; I: closed or off)
//   charge      who charges it: flash (itself, from its own batteries) or camera (the capabilities' charge type 2: the
//               camera switches the charge with request 0x08, and it is ready once that has been on)
//   ready       false: it never reports a full charge
//   form        how it takes the light: old (guide values, light commands 0x02 and 0x03), new (generation 5: the status
//               0x8d, the mode set 0x0b, the main light 0x0a) or relative (its guide values are said against its
//               pre-flashes: 0x8a to 0x8c, the main light 0x09). See "The forms" below
//   code        the number it names itself with, the maker note's tag 0x1001. The default names no product
// It is an invented flash. The requests, the replies' lengths, their sums and what each reply bit does are the
// firmware's (D, E143's addresses below); that a real flash answers these numbers is not known (A-SHOEFLASH-1).
//
// A request is one byte 0x00 (the wake, no reply) or 0x55, a command, data and, with data, the sum of all bytes after
// the 0x55; 0xd6..0xd8 have the two fixed bytes 0x55 0xaa instead (0x501b5a45). A longer reply ends with the sum of the
// request's bytes after its 0x55 and of the reply's others (0x501b92b5, 0x501b97bf, 0x501b99af; 0xd6: from 469 = 0xd6 +
// 0x55 + 0xaa, 0x501b5795). A request this flash's description leaves no room for is an error, not silence.
export const FLASH_MODES = { ttl: 1, auto: 4, manual: 8, 'fp-ttl': 16, 'fp-manual': 32, multi: 128 };   // the firmware's mode bits
// The camera's mode (0x501b9c43, 0x501ba47b, D; X, E143). The camera keeps a mask of the modes it allows, 0x62a29782:
// the row of the table 0x602a80cc for its settings (189, 13, 17, 8 or auto's 4), less auto, the FP modes and multi
// where the flash does not have them (0x501ba596..0x501ba5f9) and less auto in a state of the camera's own
// (0x501ba5fb..0x501ba626). Byte 5 bits 4..7 of a mode set are the mask's low four bits (0x501b9bc4). Byte 8 is the
// whole mask in the new form's 0x0b (0x501b9cb9..0x501b9cd9). In 0x87 it is the mask where property 54674's mode is
// not in it or is the flash's present one, else that property's mode alone (0x501b9cc3..0x501b9cd7): its default is
// ttl, so a manual flash is sent ttl in every mode set (X), which is no order. Just before a picture byte 5 and byte 8
// name one mode instead (0x62a29af0; 0x501b9a19, 0x501b9caa): the flash's present one, or the one it is to change to
// (X).
// So this flash (A-SHOEFLASH-1) is in the mode of its switch while byte 5 has the bits that mode NEEDS. An FP mode
// goes by the mode it is a form of, multi by ttl and manual, which every row with multi has (not by auto, which the
// camera may take out). Where byte 8 is the mask, in 0x0b, wherever byte 5 leaves ttl out (then the row has one mode)
// and wherever it has several modes, its own bit has to be in it too. Else it goes to byte 8 where that is one mode it
// has, or to ttl or manual, whichever byte 5 allows. What 0x87 does not tell it at once: that super FP or multi alone
// is left out (the row 13, property 61697 at 1). Byte 8 is ttl then as before, and such a flash stays until the one
// mode before a picture, an fp-ttl flash for good (X)
const NEEDS = { 1: 1, 4: 4, 8: 8, 16: 1, 32: 8, 128: 9 };
// The forms (D; the numbers of the replies are A-SHOEFLASH-3's). The camera sends the new light commands to a flash
// whose status has bit 7 of byte 3 (0x501b955b..0x501b9573) and asks a generation from 5 on by 0x8d and 0x0b
// (0x501b87a4, 0x501b9c43); relative guide values are bits 0..1 of the capabilities' byte 5, or the timings' byte 9
// (0x501ba711). Such a flash's mode is the camera's alone, ttl or manual (0x501ba572..0x501ba592). To both the camera
// names a main light in ttl and manual only, the new form in fp-ttl too (0x501b70f6..0x501b7189): in any other mode it
// logs 0x24000015 and sends the value 0, so a flash of these forms has no such mode here, and lightOf refuses one. A
// relative flash's status says ttl in manual too (I): when it says manual, the camera drops its own wish for manual
// (the property 34209, 0x501ba57b) and asks for ttl, has ttl said, asks for manual again, and so on every 500 ms (X,
// E143)
export const FLASH_FORMS = ['old', 'new', 'relative'];
const FORM_CAPS = { new: ['ttl', 'manual', 'fp-ttl'], relative: ['ttl', 'manual'] };
export const FLASH_CHARGES = ['flash', 'camera'];
export const FLASH_DEFAULT = { mode: 'ttl', charge: 'flash', ready: true, code: 20, caps: null, manual_light: true, warning: false, closed: false, form: 'old' };
const USUAL = ['ttl', 'auto', 'manual', 'fp-ttl', 'fp-manual'], BASE = ['ttl', 'auto', 'manual'];
// the modes of a flash (flashSource's), by name
export const capsOf = (f) => f.caps ?? FORM_CAPS[f.form] ?? [...USUAL, ...(USUAL.includes(f.mode) ? [] : [f.mode])];
// What the description fixes: the id 4 (bits 2..4 of 0x82's first byte: below 3 the camera asks 0x83..0x85 too, 5 and
// up take the long forms 0x8d and 0x0b, 0x501b87a4, 0x501bb1f8), guide values in eighths of an EV (0x501b9651; I: the
// unit), the delays in ms from a light command to the flash (0x501b99cb), the firmware version and the serial number
export const FLASH_FIXED = { id: 4, gv_max: 80, gv_min: 24, fp_max: 60, fp_min: 24, delay_ms: 10, firmware: 0x1000, serial: 1 };
// The new form's generation, its pre-flash (0x501aea6f; D) and what is added to its main light's value (0x501b732c);
// the relative form's kind and pre-flashes, 1 and 2, in eighths of an EV as the old form's, and what the camera adds to
// the difference (0x501b7334). What 0x8a and 0x8b say of a pre-flash (0x501b9e90): its guide value and 16, how far
// below it the main light goes and how far above: here from gv_min to gv_max. A manual light in both is 3 x
// log2(quantity) + 2, the quantity 1 for 1/1 (0x501b713e..0x501b715c, 0x501b733d)
const NEW_ID = 5, NEW_PRE = 23, NEW_OFFSET = 24, RELATIVE = { kind: 1, pre: [40, 24], offset: 48 }, MANUAL_OFFSET = 2, THIRDS_MAX = 26;
const LIMITS = RELATIVE.pre.map((gv) => [gv + 16, gv - FLASH_FIXED.gv_min, FLASH_FIXED.gv_max - gv]);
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
  if (!FLASH_FORMS.includes(f.form)) throw new RangeError(`flash: form ${text(f.form)}: ${FLASH_FORMS.join(', ')}`);
  if (typeof f.mode !== 'string' || !Object.hasOwn(FLASH_MODES, f.mode)) throw new RangeError(`flash: mode ${text(f.mode)}: ${Object.keys(FLASH_MODES).join(', ')}`);
  if (!FLASH_CHARGES.includes(f.charge)) throw new RangeError(`flash: charge ${text(f.charge)}: ${FLASH_CHARGES.join(', ')}`);
  for (const k of ['ready', 'manual_light', 'warning', 'closed']) if (typeof f[k] !== 'boolean') throw new RangeError(`flash: ${k} ${text(f[k])}: true or false`);
  if (f.caps !== null && !(Array.isArray(f.caps) && f.caps.every((c) => typeof c === 'string' && Object.hasOwn(FLASH_MODES, c)) && new Set(f.caps).size === f.caps.length && f.caps.some((c) => BASE.includes(c)))) throw new RangeError(`flash: caps ${text(f.caps)}: a list of ${Object.keys(FLASH_MODES).join(', ')}, with ttl, auto or manual in it`);
  const known = FORM_CAPS[f.form], other_mode = known && [f.mode, ...(f.caps ?? [])].find((c) => !known.includes(c));
  if (other_mode) throw new RangeError(`flash: mode ${other_mode} with form ${f.form}: the camera names no light to it there, only in ${known.join(', ')}`);
  if (f.form === 'relative' && f.mode !== 'ttl') throw new RangeError(`flash: mode ${f.mode} with form relative: the camera sets the mode of such a flash, so it has no switch`);
  if (!capsOf(f).includes(f.mode)) throw new RangeError(`flash: mode ${f.mode} is not one of its caps ${f.caps.join(', ')}`);
  if (!Number.isInteger(f.code) || f.code < CODES[0] || f.code > CODES[1]) throw new RangeError(`flash: code ${text(f.code)}: ${CODES.join('..')}`);
  return f;
}

const sum = (a) => a.reduce((s, b) => (s + b) & 0xff, 0);
const hex = (a) => [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
const be = (v, n) => [...Array(n).keys()].map((k) => (v >>> 8 * (n - 1 - k)) & 0xff);
const ACK = 0x5a;                                    // "accepted" (0x501b85f0, 0x501b874b, 0x501b738c)
const LIGHTS = { old: { 0x02: 4, 0x03: 4, 0x04: 4, 0xe0: 6 }, new: { 0x02: 4, 0x0a: 4, 0x04: 4, 0xe0: 6 }, relative: { 0x02: 4, 0x09: 4, 0x04: 4, 0xe0: 6 } };   // the light commands by form (0x501b6ffe): their lengths

// The light a request asks for, or null: {pre, gv, fp} of a light command of the old form, generation 3 and 4
// (0x501b71ab..0x501b7236, D): 0x02 a pre-flash of the metering, 0x03 the picture's; the guide value in bits 0..6 of
// its data, eighths of an EV (0x501b7225: STB_SETTING +6 >> 5), bit 7 super FP (0x501b722b). No light for the picture:
// 0x04, one of the red-eye lights before it (0x501b71bf..0x501b71c5), and 0xe0, the live view's continuous light. The
// other forms (0x501b7074..0x501b71a8, D); after: a pre-flash came since the last main light. The camera words a main
// light by the modes its mask 0x62a29782 allows, not by the mode set it sends just before the picture, which names the
// flash's mode alone (0x501b9a19..0x501b9a29; X: byte 5 0x8f, and then a guide value). With ttl among them it is in
// eighths of an EV (0x501b70fc), with manual alone the quantity in thirds of a stop below 1/1, and 2 (0x501b713e). The
// light does not tell the flash the mask, but the values are apart: thirds to 1/256 are 2..26, a guide value and 24 is
// 48 and up, a difference and 48 is 32 and up.
//   new       0x02 the pre-flash's strength, 23; 0x0a after one the difference to it and 24, for the metering leaves it
//             so and holds it between -80 and 248 alone (0x501ac61b, 0x501abf31; X: 32 more for 4 times the distance,
//             and the picture mid-grey by this reading); without one, in manual by the flash's switch or by the
//             camera's menu, the guide value and 24 (X: 72 for 1/16, 104 for 1/1); bit 7 super FP
//   relative  0x02 127, bit 7 which pre-flash; 0x09 the difference to a pre-flash's guide value and 48, bit 7 which
// The value 0 is the camera's for a mode it has no light for (0x501b7164): refused
export function lightOf(tx, form = 'old', after = false) {
  if (tx[0] !== 0x55) return null;
  const main = { old: 0x03, new: 0x0a, relative: 0x09 }[form], v = tx[2] & 0x7f, high = tx[2] >> 7;
  if (main === undefined) throw new RangeError(`a light command to a flash of the form ${text(form)}: not one of ${FLASH_FORMS.join(', ')}`);
  if (tx[1] === 0x02) return { pre: true, gv: form === 'relative' ? RELATIVE.pre[high] : v, fp: form === 'old' && high === 1 };
  if (tx[1] !== main) return null;
  if (form === 'old') return { pre: false, gv: v, fp: high === 1 };
  if (!after && v < MANUAL_OFFSET) throw new RangeError(`the light command ${hex(tx)} to a flash of the form ${form}: the camera names no light (0x501b7164)`);
  const thirds = !after && v <= THIRDS_MAX;
  const gv = thirds ? FLASH_FIXED.gv_max - (v - MANUAL_OFFSET) * 8 / 3 : form === 'new' ? (after ? NEW_PRE : 0) + v - NEW_OFFSET : RELATIVE.pre[high] + v - RELATIVE.offset;
  return { pre: false, gv, fp: form === 'new' && high === 1 };
}

export class ShoeFlash {
  constructor(flash) {
    this.flash = flashSource(flash);
    this.charged = this.flash.charge === 'flash';      // of a flash the camera charges: request 0x08 has been 1
    this.charging = null;                              // the last 0x08: 'on', 'off', 'pause'
    this.mode = FLASH_MODES[this.flash.mode];          // the mode it is in, its bit: its switch's, or the camera's (0x87)
    this.caps = capsOf(this.flash).map((k) => FLASH_MODES[k]);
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
    const f = this.flash, F = FLASH_FIXED, has = (name, bit) => (this.caps.includes(FLASH_MODES[name]) ? bit : 0);
    const data = (n) => { if (tx.length !== n) no(`${tx.length} bytes, not ${n}`); };
    if (c === 0x82 || c === 0x8d && f.form === 'new') {       // the status (0x501b9292)
      data(2);
      return [(f.ready && this.charged ? 0x80 : 0) | (f.form === 'new' ? NEW_ID : F.id) << 2 | (f.warning ? 1 : 0), F.gv_max, F.gv_min,
        (f.form === 'new' ? 0x80 : 0) | Math.log2(f.form === 'relative' ? FLASH_MODES.ttl : this.mode), F.fp_max,
        (f.closed ? 0x80 : 0) | F.fp_min,
        0x00,                         // no lamp (0x501b93fb..0x501b9460)
        0x80 | 127,                   // bit 7: connected, else a poll fails (0x501b932a); the pre-flash maximum
        ...(c === 0x8d ? [0, 0, 0, 0] : [])];       // the second the time of a radio link, 100 us (0x501b979f): none
    }
    if (c === 0x86) {                 // the capabilities (0x501b97b4)
      data(2);
      return [f.code,
        has('fp-manual', 0x40) | has('fp-ttl', 0x20) | (f.manual_light ? 0x08 : 0),           // (0x501b985c..0x501b98aa)
        f.charge === 'camera' ? 0x40 : 0,   // the charge type (0x501b98cb)
        0, 0,
        has('multi', 0x20) | has('auto', 0x10) | has('manual', 0x08) | has('ttl', 0x04)
          | (f.form === 'relative' ? RELATIVE.kind : 0)];     // (0x501b981f..0x501b9886); bits 0, 1: relative guide values
    }
    if (c === 0x88) { data(2); return [F.delay_ms, 5, 5, 5, 5, 5, 5, 5, 5, 0, 0, 0]; }      // the waits (0x501b99a4)
    if (c === 0xd6) return Array(8).fill(0);          // maker, type and id: 0, which name nothing (0x501b8b54)
    if (c === 0xd7) return [...be(F.firmware & 0xffff, 2), ...be(F.firmware >>> 16, 2)];     // (0x501b8bd6: b2 b3 b0 b1)
    if (c === 0xd8) return be(F.serial, 4);           // (0x501b8c4e)
    if (f.form === 'relative' && (c === 0x8a || c === 0x8b)) { data(2); const [a, b] = LIMITS; return [a[0], b[0], a[1], a[2], b[1], b[2]]; }   // the pre-flashes', the red-eye lights'
    if (f.form === 'relative' && c === 0x8c) { data(2); return [LIMITS[0], LIMITS[1], LIMITS[0]].flat(); }      // for the wireless groups (0x501b9f4a)
    if (c === (f.form === 'new' ? 0x0b : 0x87) || c === 0x87) {       // the mode set ("The camera's mode" above)
      data(c === 0x0b ? 17 : 13);
      this.mode_set = hex(tx);
      const own = FLASH_MODES[f.mode], need = NEEDS[own], allowed = tx[5] >> 4, whole = c === 0x0b || !(allowed & FLASH_MODES.ttl) || (tx[8] & tx[8] - 1) !== 0;
      if (f.form !== 'relative' && (allowed & need) === need && (!whole || tx[8] & own)) this.mode = own;
      else this.mode = [tx[8], allowed & FLASH_MODES.ttl, allowed & FLASH_MODES.manual].find((m) => this.caps.includes(m)) ?? this.mode;
      return [ACK];
    }
    if (c === 0x08) {                                 // the charge (0x501b86a3)
      data(4);
      if (f.charge !== 'camera') no('the charge of a flash that charges itself');
      this.charging = ['off', 'on', 'pause'][tx[2]] ?? no('charge 0, 1 or 2');
      if (this.charging === 'on') this.charged = true;                                      // (A-SHOEFLASH-2: at once)
      return [ACK];
    }
    const L = LIGHTS[f.form][c];
    if (L) { data(L); this.light = hex(tx); return [ACK]; }
    if (c === 0x7f) { data(2); return [0x7f]; }       // the power-off, echoed (0x501b868d)
    return no('a command this flash does not have');
  }
  status() { return { ...this.flash, mode_now: Object.keys(FLASH_MODES).find((k) => FLASH_MODES[k] === this.mode), charged: this.flash.ready && this.charged, charging: this.charging, mode_set: this.mode_set, light: this.light, asked: { ...this.asked } }; }
}
