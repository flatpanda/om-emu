// S-PHONEPOS: the position a phone gives the camera over Bluetooth (docs/hle-gaps/4.3.md 4.3.98). The phone's app
// switches the position on, then sends packets, and TAKE's capture fill puts the last one into the shot's record, from
// which the file's GPS IFD is written (D, E143; E146, E147, E144, E148 and E145 have the same code,
// docs/model-survey.md finding 221, the other 13 bodies none):
//   0x518f5939  the app's command "on": ON = 1, the conversion with state 2, a position that is not there yet
//   0x518f594b  "off", and the end of the connection (0x518f5500, ..): the conversion with state 0, which clears ON
//   0x518f5982  a packet has come (11 bytes, copied by 0x518f5c4f): the range check 0x518f6115; where it answers 0 and
//               ON is 1, the conversion with state 3
//   0x518f61b3  the conversion: the packet's degrees, 1/100000 minutes and signs into the 28-byte position, which
//               gps_main_set_locate 0x518f7ed4 copies to where the fill reads it
// The lab has no radio (4.10.7), so the BLE handler gets nothing. An input makes the handler's writes of ON and of the
// packet, and calls the firmware's own range check and conversion from the lab task, on CPU 0 (the handler is CPU 1's:
// the position's memory is shared).
//   the input   {type: 'position', lat, lon} in degrees, south and west negative: the switch if it is off, then the
//               packet; {type: 'position', state: 'search'}: the switch alone; {type: 'position', state: 'off'}. The
//               session token position:lat=35.6895,lon=139.6917 (position:search, position:off) is the same
//   the packet  +0 0 (a position), +1 and +6 the degrees, +2 and +7 the minutes in 1/100000, three bytes, +5 and +10
//               0 for north and east, 1 for south and west. A byte +0 other than 0 gives state 3 without a position;
//               when an app sends that is not known, and the input does not
// With a position the live view shows the firmware's satellite sign, by itself (X).
// The altitude and the direction stay empty: the packet has neither, and no writer of them was found.
import { ValueError } from './errors.mjs';
import { phonePosition } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';

const LAT_MAX = 90, LON_MAX = 180;
const DEGREE = 60 * 100000;                      // in the packet's unit, 1/100000 minute
const OFF = 0, SEARCH = 2, FIXED = 3, STATES = ['search', 'off'];

// the packet of a position in degrees; a coordinate is rounded as one number, so that 59.999999 minutes carry
export function packetOf(lat, lon) {
  const one = (v) => { const n = Math.round(Math.abs(v) * DEGREE), m = n % DEGREE; return [Math.floor(n / DEGREE), m & 0xff, m >> 8 & 0xff, m >> 16, v < 0 ? 1 : 0]; };
  return Uint8Array.of(0, ...one(lat), ...one(lon));
}
// an input's {state: 'search' | 'off'} or {state: 'fix', lat, lon}; ValueError for another
export function positionOf(inp) {
  const has = (k) => Object.hasOwn(inp, k);
  if (has('state')) {
    if (has('lat') || has('lon') || !STATES.includes(inp.state)) throw new ValueError(`position: state ${JSON.stringify(inp.state)}: ${STATES.join(' or ')}, alone`);
    return { state: inp.state };
  }
  const num = (k, max) => {
    if (typeof inp[k] !== 'number' || !(Math.abs(inp[k]) <= max)) throw new ValueError(`position: ${k} ${JSON.stringify(inp[k])}: degrees from -${max} to ${max}`);
    return inp[k];
  };
  return { state: 'fix', lat: num('lat', LAT_MAX), lon: num('lon', LON_MAX) };
}

export class PhonePosition {
  // places: phonePosition()'s; the caller refuses a body without them
  constructor(lab, places) { this.lab = lab; this.f = places; this.last = null; }
  static placesOf(image) { return ruleOf(image, 'phonePosition', () => phonePosition(image) ?? null); }
  // the position as the camera has it: gps_main's 28 bytes
  block() {
    const b = this.lab.sim.read(this.f.block, 28), dv = new DataView(b.buffer, b.byteOffset, 28);
    const at = (o) => ({ sign: dv.getInt8(o), degrees: dv.getInt16(o + 2, true), minutes: dv.getUint16(o + 4, true), microseconds: dv.getUint32(o + 8, true) });
    return { state: dv.getUint16(24, true), lat: at(0), lon: at(12) };
  }
  // want: positionOf()'s
  input(want) {
    const { lab, f } = this, run = (fn, regs) => lab.call(fn, regs, null, null, 100000).d0 >>> 0;
    if (want.state === 'off') run(f.convert, { d0: OFF });
    else {
      if (want.state === 'search' || lab.sim.u32(f.on) !== 1) {
        lab.sim.write(f.on, Uint8Array.of(1, 0, 0, 0));
        run(f.convert, { d0: SEARCH });
      }
      if (want.state === 'fix') {
        lab.sim.write(f.packet, packetOf(want.lat, want.lon));
        const no = run(f.check, {});
        if (no !== 0) throw new ValueError(`position: the camera's own range check answers ${no} for ${want.lat}, ${want.lon}`);
        run(f.convert, { d0: FIXED });
      }
    }
    this.last = want;
    return { ...want, camera: this.block() };
  }
}
