// Live ND in the live view (LV Simulation; src/lab/ndlive.mjs, docs/hle-gaps/4.2.md 4.2.20): the functions EXP asks a
// frame's count with, and the properties it asks for it by. E143, E146 and E147 have the forms, each once: undefined on
// the others. E134, E139, E144 and E148 have Live ND and its LV Simulation too, in another form, not read here: the
// settings take the same two properties one after the other (E134 0x504559f7, E139 0x5043e4ed, E144 0x50440f1b, E148
// 0x50446958) into fields at one-byte offsets, and the request tests those (0x50447493, 0x50431d70, 0x5043454b,
// 0x5043a075, D). No other body's code loads the two within 48 bytes of each other (X, a scan). Asked when the live view
// of a scene is first planned, so no table of bin/port.mjs holds them. The addresses in the comments are E143's unless
// named, D.
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesAt, callAt } from './facts-scan.mjs';

const any = (n) => Array(n).fill(null), CALL5 = [0xcd, ...any(4)], CALL7 = [0xdd, ...any(6)], ABS = [0xfc, 0xa0, ...any(4)];
const u16 = (b, o) => b[o] | b[o + 1] << 8;
// - the settings TAKE_EXPOSE gives EXP with its request (0x505974cf in 0x50596d19): `call LIVE; mov (12,sp),a0; clr
//   d1; mov d0,(16,a0); mov ND,d0; mov (abs),a0; call GET; mov (12,sp),a0; clr d1; movbu d0,(130,a0); mov LV,d0; mov
//   (abs),a0; call GET; mov (12,sp),a0; clr d1; movbu d0,(131,a0)`: ND the property of Live ND (7745), LV that of its
//   LV Simulation (7777), LIVE 0x5059ac71
const PUT = [0x5c, 0x0c, 0x04, 0xfa, 0x50, null, null], LOAD = [0x2c, null, null, ...ABS, ...CALL7, ...PUT];
const FILL = [...CALL5, 0x5c, 0x0c, 0x04, 0xf8, 0x10, null, ...LOAD, ...LOAD], FILL_ND = 11, FILL_LV = FILL_ND + LOAD.length;
// - EXP's request byte for the frame (0x505891eb): `movbu (130,a3),d0; cmp 1,d0; bne; movbu (131,a3),d0; cmp 1,d0;
//   bne; mov (24,sp),a0; movbu (22,a0),d0; cmp 4,d0; bne; mov 1,d0; bra; clr d0; movbu d0,(64,a2)`
const ASK = [0xfa, 0x43, null, null, 0xa0, 0x01, 0xc9, null, 0xfa, 0x43, null, null, 0xa0, 0x01, 0xc9, null, 0x5c, null, 0xf8, 0x40, null, 0xa0, 0x04, 0xc9, null, 0x80, 0x01, 0xca];
// - the exposure time the count is taken for (0x505879d4): `movbu (130,a0),d0; cmp 1,d0; bne; movhu (50,a0),d0; exth
//   d0; call WHOLE; bra; movhu (50,a0),d0; movhu d0,(236,a2)`, WHOLE 0x502d014f
const TIME = [0xfa, 0x40, null, null, 0xa0, 0x01, 0xc9, null, 0xf8, 0x60, null, 0x18, ...CALL7, 0xca, null, 0xf8, 0x60, null, 0xfa, null, null, null];
// - the count (0x505649ae): `cmp 264,d0; bne; movhu (236,a2),d0; movhu d0,(266,a3); exth d0; call COUNT; bra`, COUNT
//   0x502d0238
const FRAME = [0xfa, 0xc8, 0x08, 0x01, 0xc9, null, 0xfa, 0x62, null, null, 0xfa, 0x73, null, null, 0x18, ...CALL7, 0xca];
// Returns {get, nd, lv, live, tv, whole, count}: GET, the two properties, LIVE, and tv the function whose answer the
// settings hold as the exposure time (0x5059a195: `call; mov (12,sp),a0; movhu d0,(50,a0)`). undefined with neither
// the settings nor the request; throws where a form is there more than once or not at all, and where two of them name
// different fields
export function liveNdView(img) {
  const rule = 'liveNdView', at = (o) => 0x50000000 + o;
  const all = (pat) => { const r = []; for (let p = img.indexOf(pat[0]); p >= 0; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) r.push(p); return r; };
  const forms = { settings: all(FILL), request: all(ASK), time: all(TIME), count: all(FRAME) }, found = Object.values(forms);
  if (!forms.settings.length && !forms.request.length) return undefined;
  if (found.some((r) => r.length !== 1)) throw new Error(`${rule}: ${Object.entries(forms).map(([k, r]) => `${r.length} of ${k}`).join(', ')}, want one of each`);
  const [fill, ask, time, frame] = found.map((r) => r[0]), to = (o) => at(callAt(img, o).to);
  const get = to(fill + FILL_ND + 9), nd_at = u16(img, fill + FILL_ND + 21), lv_at = u16(img, fill + FILL_LV + 21);
  if (to(fill + FILL_LV + 9) !== get || u16(img, ask + 2) !== nd_at || u16(img, ask + 10) !== lv_at || u16(img, time + 2) !== nd_at || img[time + 10] !== img[time + 23]
    || u16(img, time + 26) !== u16(img, frame + 8)) throw new Error(`${rule}: the four places do not name the same fields (${found.map(([o]) => h8(at(o))).join(', ')})`);
  const tv = all([...CALL5, 0x5c, 0x0c, 0xf8, 0x70, img[time + 10]]).filter((o) => o < fill && fill - o < 0x600);
  if (tv.length !== 1) throw new Error(`${rule}: ${tv.length} exposure times in the settings, want one`);
  return { get, nd: u16(img, fill + FILL_ND + 1), lv: u16(img, fill + FILL_LV + 1), live: to(fill), tv: to(tv[0]), whole: to(time + 12), count: to(frame + 15) };
}
