// A temperature the user gives (--heat, --pack-temp; src/lab/heat.mjs): its text, and what a thermistor reads at it
// now. No import of the model, so that a script's tokens are checked before one is taken.
import { ValueError } from './errors.mjs';

const MINUTE_NS = 60e9, FULL_SCALE = 0xFFF;
export const REST_C = 25;                        // S-PACKTEMP's and S-CAMTEMP's rest
export const TEMPERATURE_FORMS = 'degrees Celsius -40 to 125, DEGREES:RATE (that changes by RATE degrees a minute of lab time), or raw=N, a reading 0 to 4095';

// {deg, rate} or {raw} of a temperature's text
export function temperatureOf(text) {
  const v = String(text), r = /^raw=(\d{1,4})$/.exec(v), m = /^(-?\d{1,3}(?:\.\d+)?)(?::(-?\d{1,3}(?:\.\d+)?))?$/.exec(v);
  if (r && Number(r[1]) <= FULL_SCALE) return { raw: Number(r[1]), rate: 0 };
  if (!m || Number(m[1]) < -40 || Number(m[1]) > 125) throw new ValueError(`${JSON.stringify(v)}: ${TEMPERATURE_FORMS}`);
  return { deg: Number(m[1]), rate: Number(m[2] ?? 0) };
}
export class Temperature {
  // pairs: facts-power.mjs thermistorPairs, asked for at the first conversion
  constructor(text, pairs) { this.pairs = pairs; this.at = null; this.set(text ?? REST_C, null); }
  set(text, ns) { const t = temperatureOf(text); Object.assign(this, { deg: null, raw: null }, t); if (ns !== null) this.at = ns; }
  // the degrees now, a reading's by the table; ns: lab time, from which a rate counts at its first use
  degrees(ns) {
    if (this.raw !== null) { const p = this.pairs(); return (p.find(([, r]) => r <= this.raw) ?? p.at(-1))[0]; }
    this.at ??= ns;
    return Math.min(125, Math.max(-40, this.deg + this.rate * (ns - this.at) / MINUTE_NS));
  }
  reading(ns) {
    if (this.raw !== null) return this.raw;
    const p = this.pairs(), c = Math.min(p.at(-1)[0], Math.max(p[0][0], this.degrees(ns)));   // (outside the table its end)
    const k = Math.min(Math.floor(c) - p[0][0], p.length - 2), [c0, r0] = p[k], [, r1] = p[k + 1];
    return Math.round(r0 + (r1 - r0) * (c - c0));
  }
  status(ns) { return this.raw !== null ? { raw: this.raw } : { degrees: Math.round(this.degrees(ns) * 10) / 10, ...(this.rate ? { rate: this.rate } : {}) }; }
}
