// S-TRCRESULT: what the colour tracker finds (docs/hle-gaps/4.4.md 4.4.23): the TRC engine's results (S-PDT,
// src/dev/pdt.mjs, which runs no computation) for LAF's chase cycle on CPU 3, from S-SCENE's own subjects. With 0 in
// every result LAF trusts no place of TRC's and goes by EMS1's motion alone (X: 0xa338b1c0 stays 0, 0xa3378240 1).
//
// The formats (D, E143: the readers in MDET's TRC part; offsets in the engine's page, area 1's + 0x9c):
//   +0x301c  the control word: bits 0..3 the pass, 0 the window's most frequent colours (0x5084add4, and the check's
//            0x50850fb1), 5 the particles of a like colour (0x5084c517), 0xa the relocation (0x5084ee26); bits 8 and 9
//            the areas asked
//   +0x3038  particles in, +0x303c particles out, each an address >> 4: 4096 words {y bits 0..15, x bits 16..31},
//            0x4000 an area (0x5084ba7c writes the first ones, 64 rows of 64; 0x5084fe39 reads those out)
//   +0x30cc  the frame {width, height << 16} less the bars, +0x30d0 the colour's window {x0, y0 << 16, size << 28}: its
//            side 4 << size, 1 at size 0 (0x50849fd7..0x50849fe5); y is counted from the bar's end (0x62f432d0)
//   +0x3358, +0x3360, +0x3364  how often each of the most frequent hue, saturation and value was found (17 bits), which
//            0x5084cff6 compares with shares of the window
//   +0x3398..+0x33a4  the colours {hue 0..359, saturation << 16, value << 24}: of the hue-saturation space (two ways to
//            choose it, 0x62f432fc) and of the other one (0x62f432fa: where all three colours are pale)
//   +0x33a8, +0x33ac, +0x33b0  the particles like each colour (14 bits): judged between two shares of the 4096
//   +0x33bc  the place found {x, y << 16}, +0x33c0 the particles there (14 bits), +0x33c8 their mean weight (2.14)
// A place counts from 0x50850098's two thresholds on, and the box of the particles out is judged against the last one's
// (120 %, or 80 pixels more, and 125 at most): two frames in a row, and the place is trusted (0xa338b1c0 1).
//
// The engine finds the thing the window was on when the tracking began: a subject of the scene whose box holds the
// window's middle (the nearest middle of several), kept at the same place in its box, or, on none, the place itself.
// A tracking begins at LAF's start event (mdet_set_event_laf_start 0x50802c2d, on core 3 once at each press of S1 and
// before the first colour pass, X): restart(), which mdet.mjs calls there, however short the time since the last one.
// While the scene shows the subject, it is found; hidden or out of the frame, no particle is like it and the count
// is 0.
// A-TRCRESULT-1 (I): the numbers no scene gives: a subject's colour and the background's, each one colour; the share of
// the particles (a quarter in the like-colour pass, all in the relocation); the box of the particles out, the subject's
// own cut to 60 x 60 pixels, LAF's frame. The engine loses no subject by its speed or to a second one of its colour
const PASS = { colours: 0, like: 5, relocate: 0xA };
const PARTICLES = 4096, SIDE = 64, AREA1 = 0x9C, FRAME = 60;
const SUBJECT = 20 | 200 << 16 | 150 << 24, GROUND = 200 | 120 << 16 | 90 << 24;
const mid = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
// the subject whose box holds a place, of several the one with the nearest middle, or null
export function thingAt(things, [x, y]) {
  const far = ({ box }) => Math.hypot(mid(box)[0] - x, mid(box)[1] - y);
  const on = things.filter(({ box: [x0, y0, x1, y1] }) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  return on.length ? on.reduce((a, b) => (far(b) < far(a) ? b : a)) : null;
}

export class TrcSource {
  // bus: the machine's, for the engine's own writes
  constructor(bus) {
    this.bus = bus;
    this.things = [];           // the subjects in view now: {layer, box: [x0, y0, x1, y1] in LAF's 640 x 480 frame}
    this.target = null;         // {layer, at: the place in its box (fractions)} or {layer: null, place: [x, y]}
    this.last = null;           // where the target was last found
    this.passes = { colours: 0, like: 0, relocate: 0 };
    this.found = 0; this.lost = 0;                  // relocations that found the target, and that did not
  }
  get used() { return this.found + this.lost > 0; }
  // a new tracking: the next colour pass aims anew
  restart() { this.target = null; this.last = null; }
  under(place) { return thingAt(this.things, place); }
  aim(place) {
    const t = this.under(place);
    if (!t) this.target = { layer: null, place };
    else { const [x0, y0, x1, y1] = t.box; this.target = { layer: t.layer, at: [(place[0] - x0) / (x1 - x0), (place[1] - y0) / (y1 - y0)] }; }
    this.last = place;
  }
  // the target now: {place, box} or null where the scene does not show it (of a wrapped layer's two copies the one
  // nearer to the last place)
  seen() {
    const t = this.target;
    if (!t) return null;
    if (t.layer === null) return { place: t.place, box: [t.place[0] - FRAME / 2, t.place[1] - FRAME / 2, t.place[0] + FRAME / 2, t.place[1] + FRAME / 2] };
    const at = ([x0, y0, x1, y1]) => [x0 + t.at[0] * (x1 - x0), y0 + t.at[1] * (y1 - y0)];
    const far = ({ box }) => Math.hypot(at(box)[0] - this.last[0], at(box)[1] - this.last[1]);
    const mine = this.things.filter((x) => x.layer === t.layer);
    if (!mine.length) return null;
    const { box } = mine.reduce((a, b) => (far(b) < far(a) ? b : a));
    return { place: at(box), box };
  }
  // the engine's source (pdt.mjs start): the words of a run by its parameters
  words(p) {
    const pass = p[0x301C] & 0xF, out = {};
    const name = Object.keys(PASS).find((k) => PASS[k] === pass);
    if (!name) throw new Error(`S-TRCRESULT: TRC's pass 0x${pass.toString(16)} is not one of ${Object.values(PASS).map((v) => `0x${v.toString(16)}`).join(', ')}`);
    this.passes[name] += 1;
    const size = p[0x30CC], w = size & 0x3FF, h = (size >>> 16) & 0x1FF, bar = (480 - h) >> 1;
    for (const k of [0, 1]) {
      if (!(p[0x301C] & (0x100 << k))) continue;
      const r = k * AREA1, set = (o, v) => { out[o + r] = v >>> 0; };
      if (pass === PASS.colours) {
        const win = p[0x30D0 + r], code = win >>> 28 & 7, half = code ? 2 << code : 0;
        const place = [(win & 0x3FF) + half, (win >>> 16 & 0x1FF) + half + bar], n = Math.max(1, 4 * half * half);
        if (!this.target) this.aim(place);
        const colour = this.under(place) ? SUBJECT : GROUND;
        for (const o of [0x3358, 0x3360, 0x3364]) set(o, n);
        for (const o of [0x3398, 0x339C, 0x33A0, 0x33A4]) set(o, colour);
        continue;
      }
      const s = this.seen();
      if (pass === PASS.like) { for (const o of [0x33A8, 0x33AC, 0x33B0]) set(o, s ? PARTICLES / 4 : 0); continue; }
      if (k === 0 || !(p[0x301C] & 0x100)) this[s ? 'found' : 'lost'] += 1;
      if (!s) continue;
      const x = Math.min(w - 1, Math.max(0, Math.round(s.place[0]))), y = Math.min(h - 1, Math.max(0, Math.round(s.place[1]) - bar));
      this.last = [x, y + bar];
      set(0x33BC, x | y << 16); set(0x33C0, PARTICLES); set(0x33C8, 1 << 14);
      this.particles((p[0x303C + (k ? 0x28 : 0)] << 4) >>> 0, x, y, [Math.min(FRAME, s.box[2] - s.box[0]), Math.min(FRAME, s.box[3] - s.box[1])], w, h);
    }
    return out;
  }
  // the particles out: SIDE rows of SIDE over a box of that size around the place, inside the frame
  particles(to, x, y, [bw, bh], w, h) {
    const words = new Uint32Array(PARTICLES), at = (c, n, i, max) => Math.min(max - 1, Math.max(0, Math.round(c - n / 2 + n * i / (SIDE - 1))));
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) words[j * SIDE + i] = (at(x, bw, i, w) << 16 | at(y, bh, j, h)) >>> 0;
    this.bus.write(to, new Uint8Array(words.buffer));
  }
}
