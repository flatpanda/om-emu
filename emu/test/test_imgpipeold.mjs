// The older bodies' pipeline block and JPEG codec (src/dev/imgpipeold.mjs, S-IMGPIPEOLD) and the switch of their domain
// (src/dev/pwrdom.mjs); docs/model-survey.md finding 193.
//   imgpipeOldUnits  (firmware-free) one view decode, 1600 x 1200 to 640 x 480, in the words and the order E144's own
//                    driver writes them (X; the words that are the same for every picture from the device's FIXED, which
//                    the session below holds against the firmware, the others typed in here), with a made-up program of
//                    the resizer: the scaled picture at the destination, computed apart from the model (test_imgpipe.mjs
//                    expectedView), nothing beside it, and the end on IRQ 148 as the handler reads and clears it.
//                    Refusals: one changed bit of each mask, the gate, the go (its last word, its order), a word the
//                    driver does not write, one missing, a changed one, another program length, a changed geometry word,
//                    a 4:4:4 file, a work buffer partly in the DRAM, any word while the domain is off, the switch's words
//                    out of order
//                    Then the same decode turned three ways (A-IMGPIPEOLD-7), given in three parts (A-IMGPIPEOLD-8: the
//                    codec's stops, the go on, and what is refused meanwhile), of a 4:2:0 file (A-IMGPIPEOLD-9), of one
//                    of 1599 x 1199 (A-IMGPIPEOLD-10) and without the prefilter, each against the test's own picture; the
//                    words a computed still leaves (A-IMGPIPEOLD-12): each refused before one, all taken after it
//   imgpipeOldPrograms  (firmware-free) the other programs by the words five bodies' drivers wrote (X; finding 213): each
//                    destination, and each decode's work buffer, holds the picture computed apart from the model; its end
//                    is on its own interrupt; a changed, a missing and another program's word are refused
//   decodeSession    (a body's session: any of the 13 with the block) the body's own image library: its issue and wait
//                    called with a request of the test's, a JPEG file on the bus: the driver's words are taken, the
//                    kernel runs its handler of IRQ 148, the wait returns 0 and the picture is the expected one. Twice,
//                    at two sizes. Control: a 4:4:4 file stops at the block by name
//   kind3Session     (E144, E139, E130, E148) the library's own scale of one image to one, two, three and five others:
//                    the request its scale makes is given to its issue and its wait, and each destination holds the
//                    picture computed apart from the model, with nothing beside it. Refused by the stage's name: the same
//                    request with the colour stage on (R+658) and with stage 13 (R+656 = 261). Controls: another step and
//                    another tap in the test's arithmetic give another picture
//   node emu/test/test_imgpipeold.mjs [--units] [--session] [--kind3]      (OM_EMU_MODEL=E144 | another of the 13 for --session)
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { ImgPipeOld, AFTER_STILL, FIXED, PROGRAMS, GO, KINDS } from '../src/dev/imgpipeold.mjs';
import { PowerDomains, PD } from '../src/dev/pwrdom.mjs';
import { RUN_NS } from '../src/dev/imgpipe.mjs';
import { jpegOfFrame } from '../src/lab/jpeg.mjs';
import { decodeJpeg as refDecode } from '../refs/jpeg.mjs';
import { encodeJpeg, expectedView, picture, rows420 } from './test_imgpipe.mjs';
import { MODEL } from '../src/fw/model.mjs';
import { boardKnows } from '../src/fw/board.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const hx = (v) => `0x${(v >>> 0).toString(16)}`;
const ALL = 0xffffffff;
// (E143's codec is at 0x99900000: another place)
const CFG = { base: 0x9F000000, codec: 0x99910000, irq: 148, irq_work: 149, irq_codec: 146 };
// a picture's 4:2:2 stream of block means (fast at the camera's sizes)
const rows = (w, h) => {
  const [py, pb, pr] = picture(w, h);
  return Array.from({ length: h }, (_, y) => { const r = new Uint8Array(2 * w); for (let x = 0; x < w; x++) { r[2 * x] = py[y * w + x]; r[2 * x + 1] = (x & 1 ? pr : pb)[y * w + x]; } return r; });
};
const file422 = (w, h) => jpegOfFrame([w, h, rows(w, h)]);
// the bytes of a destination that are not the expected picture's, and the ones changed beside it (filled with 0x5a before)
const compare = (got, out, row, dh, pitch) => {
  let wrong = 0, beside = 0;
  for (let y = 0; y < dh; y++) for (let x = 0; x < pitch; x++) { const b = got[y * pitch + x]; if (x < row) wrong += b !== out[y * row + x]; else beside += b !== 0x5a; }
  return [wrong, beside];
};

// ---- the recorded decode of 1600 x 1200 to 640 x 480 (E144's driver, X), at this test's addresses
const Q = { w: 1600, h: 1200, dw: 640, dh: 480, stream: 0xa0100000, dst: 0x98d4d800, x: 40, pitch: 3840, work: 0xe4000000, taps: [0x32, 0x21, 6] };
const GEOMETRY = [[0x26c, 0xc80], [0x1c64, 0x210032], [0x1c68, 6], [0x1c6c, 0x210032], [0x1c70, 6], [0x1c80, 0x210032], [0x1c84, 6], [0x1c88, 0x210032], [0x1c8c, 6],
  [0x89c, 0x31f8], [0x8a0, 0x2578], [0x8a4, 0x31f8], [0x8a8, 0x2578], [0x8ac, 0x2809], [0x8b0, 0x280c], [0x8bc, 0x2809], [0x8c0, 0x280c], [0x30a4, 0xf00],
  [0x9c70, 0xffce08c5], [0x9c74, 0xffda88c6], [0x9cd8, 0x4b00640], [0x9ce0, Q.work], [0x9ce4, 0x1d4c00], [0x9cf0, Q.dst], [0x9d18, 0x28], [0x9d20, 0xffec0800], [0x9d24, 0xfff10800], [0x9d28, 0x1e00280],
  [0x9d2c, 0x1e], [0x9d30, 0x1e00be], [0x9d34, 0x1df027f], [0x2908, 0x64], [0x290c, Q.work], [0x2910, 0xc80], [0x2918, 0x6400], [0x2a04, Q.stream], [0x28c0, 0x96], [0x28cc, 0x64], [0x2894, 0x96],
  [0x28c, 0xb], [0x30d0, 0x20], [0x2884, 0xb0000]];
const CODEC = [[0x0008, 0], [0x1000, 0x8004], [0x100c, 0x8002], [0x1028, 0xffff], [0x102c, 0xffff]];
const GO_WORDS = [[0x48, 0x4000], [0x40, 0x80000000], [0x1c, 0x201704], [0x50, 0xc000], [0x1c, 0x201704], [0x14, 0x3000], [0x7c, 0x2000], [0x14000, 2], [0x14004, ALL], [0x58, 0x6800]];
const CLEANUP = [[0xc0, 0], [0x68, 0x121c1], [0x70, 0xf9812001], [0x534, 0], [0x10, 0x3061], [0x18, 0x1704], [0x18, 0x200000], [0x70, 0x71000000], [0x78, 0], [0xe0, 0x3a00], [0x18, 0x1000], [0xf0, 0x80],
  [0x8, 0x1000], [0xe8, 0x80008461], [0xf0, 0x4e0], [0x0, 0x3061], [0x8, 0x101704], [0xe0, 2], [0xe0, 0xc], [0xe8, 0x1000], [0xe0, 0x180]];
const AFTER = [[0x108, 0x1c100000], [0x110, 0x1c100000], [0xf0, 0x1000], [0xe0, 1]];

export function imgpipeOldUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { intc, clock, bus } = m.devices;
  let said = '';
  m.stderr = (s) => { said = s; };
  // the board's own devices where it has them, else ones beside the board's
  const p = m.devices.pwrdom ?? new PowerDomains(m, { base: 0x99F00000 });
  const u = m.devices.imgpipeold ?? new ImgPipeOld(m, clock, intc, bus, p, CFG);
  const wr = (o, v) => u.write(o, v >>> 0, 4, false), rd = (o) => u.read(o, 4, false), jw = (o, v) => u.jwrite(o, v >>> 0, 4, false), jr = (o) => u.jread(o, 4, false);
  const pw = (o, v) => p.write(o, v >>> 0, 4, false), pr = (o) => p.read(o, 4, false);
  const refused = (fn, re = /UNKNOWN/) => { said = ''; try { fn(); return false; } catch (e) { if (e !== BUS) throw e; return re.test(said); } };
  const irq = () => intc.line[148] === 1;
  const on = () => { pw(PD.ask, 1); const b = pr(PD.busy); pw(PD.next, 1); pw(PD.go, 1); const d = pr(PD.done); pw(PD.done, 1); pw(PD.run, 1); return b === 0 && d === 1 && pr(PD.done) === 0; };
  const off = () => { pw(PD.next, 0); pw(PD.run, 0); pw(PD.ask, 0x10); return pr(PD.busy) === 0; };
  // the domain
  ok(refused(() => wr(0x104, 0x1c100000), /domain is off/) && refused(() => jw(0x0008, 0), /domain is off/), `a word while the domain is off: ${said}`);
  ok(refused(() => pw(PD.run, 1)) && refused(() => pw(PD.next, 1)) && refused(() => pw(PD.go, 1)) && refused(() => pw(0x10, 1)) && refused(() => pr(PD.run)) && refused(() => pw(PD.ask, 0)) && refused(() => p.write(PD.ask, 1, 2, false)) && !p.on(0),
    'the switch: its words out of order, a word the firmware has not, another width');
  wr(0xdc, 1); wr(0xec, 0x1000);
  ok(on() && p.on(0) && !p.on(1) && refused(() => pw(PD.ask, 1), /on for a running domain/) && refused(() => pw(PD.ask, 0x10), /still in the mask/), 'domain 0 on, in the driver\'s order; on again and off in its mask are refused');
  pw(PD.par, 5);
  // one run's words up to the go's last. change: a Map offset -> value written in place (null: left out); prog: the
  // made-up program's length; go: the go's words
  const issue = ({ change = new Map(), prog = 3369, go = GO_WORDS, codec = true } = {}) => {
    const put = ([o, v]) => { const c = change.get(o); if (c !== null) wr(o, c ?? v); };
    put([0x104, 0x1c100000]); put([0x10c, 0x1c100000]);
    wr(0x11c, rd(0x11c) | 0x11);
    if (rd(0x11c) !== 0x100) throw new Error('the gate');
    for (const [o, v] of [[0xdc, 0x18e], [0xe4, 0x1000], [0xdc, 2], [0xdc, 0x3200]]) wr(o, v);
    put([0x004, 0x3061]); put([0x00c, 0x101704]);
    wr(0xe4, change.get(0x004) === 0x3041 ? 0x80008441 : 0x80008461); wr(0xec, 0x4e0); wr(0xc0, 1);
    for (const x of FIXED) put(x);
    for (const x of GEOMETRY) put(x);
    wr(0x9c24, 0);
    for (let k = 0; k < prog; k++) wr(0x10000 + 4 * k, (k * 0x9e3779b1) >>> 0);
    wr(0xe0, 8);
    if (codec) { for (const [o, v] of CODEC) jw(o, v); jw(0x1000, jr(0x1000) | 1); }
    for (const [o, v] of go) wr(o, v);
  };
  const file = file422(Q.w, Q.h), pic = refDecode(file), e = expectedView(pic, Q.dw, Q.dh, Q.taps), row = 2 * Q.dw, at = Q.dst + 2 * Q.x;
  ok(e.ax === 0x2809 && e.ay === 0x280c, `the map's steps written apart from the model are the recorded ones: ${hx(e.ax)} ${hx(e.ay)}`);
  bus.write(Q.stream, file);
  const blank = new Uint8Array(Q.pitch * Q.dh).fill(0x5a), look = () => { const b = new Uint8Array(blank.length - 2 * Q.x); bus.read(at, b); const all = new Uint8Array(blank.length).fill(0x5a); all.set(b); return all; };
  for (const n of [1, 2]) {
    bus.write(Q.dst, blank);
    const t0 = clock.t;
    issue();
    ok(u.busy() && u.runs === n && !irq() && compare(look(), blank, row, Q.dh, Q.pitch).join() === '0,0', `run ${n}: the go starts it, nothing written yet, IRQ 148 low`);
    ok(refused(() => wr(0x58, 0x6800), /in progress/) && u.busy(), `run ${n}: a go while it runs is refused: ${said}`);
    clock.advance(t0 + RUN_NS - 1, false);
    const early = irq();
    clock.advance(t0 + RUN_NS, false);
    const diff = compare(look(), e.out, row, Q.dh, Q.pitch), g = u.last();
    ok(!early && !u.busy() && diff.join() === '0,0', `run ${n}: the scaled picture at the destination: ${diff[0]} bytes other than expected, ${diff[1]} beside it changed`);
    ok(g.dst === at && g.pitch === Q.pitch && g.dst_width === Q.dw && g.dst_height === Q.dh && g.bytes === file.length && g.width === Q.w, `run ${n}'s log: ${JSON.stringify(g)}`);
    // the end's handler: the statuses under their enables, cleared, the enables 0, the resizer's status
    const s = [0x68, 0x78, 0x70, 0x7c].map(rd);
    ok(irq() && intc.line[146] !== 1 && s.join() === '0,0,8192,8192' && (rd(0x9c24) & rd(0x9c20) & 1) === 1, `run ${n}: the end on IRQ 148, not on 146: ${s.map(hx)}`);
    wr(0x68, s[0] & s[1]); wr(0x70, s[2] & s[3]);
    const low = !irq();
    wr(0x78, 0); wr(0x7c, 0);
    ok(low && !irq() && rd(0x70) === 0, `run ${n}: the handler's write of the status lets the line fall`);
    for (const [o, v] of CLEANUP) wr(o, v);
    const down = off();
    for (const [o, v] of AFTER) wr(o, v);
    ok(down && !p.on(0) && refused(() => wr(0x104, 0x1c100000), /domain is off/), `run ${n}: the clean-up, and the domain off`);
    wr(0xdc, 1); wr(0xec, 0x1000); on();
  }
  // refusals: nothing runs, and the run after them all does
  const no = (what, re, o) => { bus.write(Q.dst, blank); const n = u.runs, r = refused(() => issue(o), re); ok(r && !u.busy() && u.runs === n, `${what} is refused: ${said || 'taken'}`); };
  const ch = (...x) => ({ change: new Map(x) });
  no('one changed bit of the mask A', /unit mask A/, ch([0x004, 0x3065]));
  no('another program\'s mask A with this B', /written: not this program's/, ch([0x004, 0x3041]));
  no('one changed bit of the mask B', /unit mask B/, ch([0x00c, 0x101705]));
  no('the reduction unit\'s mask without its gate', /of the gate/, ch([0x00c, 0x109704]));
  no('one changed bit of the gate', /of the gate/, ch([0x10c, 0x1c110000]));
  no('another go', /last word 0x00006000/, { go: [...GO_WORDS.slice(0, -1), [0x58, 0x6000]] });
  no('a go without its words', /the go's words/, { go: GO_WORDS.slice(3) });
  no('a go without the codec\'s start', /without the codec's start/, { codec: false });
  no('a word the driver does not write', /UNKNOWN write 0x9f000a00/, { go: [[0xa00, 0]] });
  no('a missing word of a unit', /\+0x9cd4 not written/, ch([0x9cd4, null]));
  no('a changed word of a unit', /\+0x504 0x0000000b/, ch([0x504, 11]));
  no('a mirrored or turned map', /\+0x8b4/, ch([0x8b4, 1]));
  no('a program cut short', /program of 3368 words/, { prog: 3368 });
  no('the 3140 words\' program with these words', /\+0x28c/, { prog: 3140 });
  no('another pitch of the input', /\+0x26c/, ch([0x26c, 0xc40]));
  no('taps that do not make 128', /taps 51,33,6/, ch([0x1c64, 0x210033], [0x1c80, 0x210033]));
  no('a destination past the bus', /not on the bus/, ch([0x9cf0, 0xffff0000]));
  let edge = 0xa4000000;
  while (bus.span(edge, 0xc80 * Q.h)) edge += 0x10000;          // (the first place whose picture runs off the bus's memory)
  no('a work buffer on the bus only in part', /work buffer's 1200 rows/, ch([0x290c, edge], [0x9ce0, edge]));
  no('a stream address with no file', /the stream at/, ch([0x2a04, 0xa0100001]));
  const other = [[0x9cd8, 0x4b00642], [0x9ce4, 1616 * 1200], [0x89c, 0x3208], [0x8a4, 0x3208], [0x26c, 0xcc0], [0x2910, 0xcc0], [0x2918, 0x6600], [0x2908, 0x65], [0x28cc, 0x65], [0x8ac, 0x2816], [0x8bc, 0x2816]];
  no('words of 1602 x 1200 for a file of 1600', /1600 x 1200 against the words' 1602 x 1200/, ch(...other, [0x9c70, Math.trunc((-0x2816 * 639) / 2) >>> 0]));
  // (128 x 96: its sampling is seen before its size)
  const small = (hv) => { bus.write(Q.stream + 0x800000, encodeJpeg(128, 96, picture(128, 96), hv, 5)); return [0x2a04, Q.stream + 0x800000]; };
  no('a 4:4:4 file', /sampling 1x1,1x1,1x1 is not 4:2:2/, ch(small([1, 1])));
  no('a 4:2:0 file with a 4:2:2 one\'s words', /sampling 2x2,1x1,1x1 is not 4:2:2/, ch(small([2, 2])));
  const V420 = [[0x28c8, 0x20000], [0x2890, 1], [0x2904, 0]], ROWS420 = [[0x28c0, 0x4b], [0x2894, 0x4b], [0x2918, 0xc800]];
  no('a 4:2:2 file with a 4:2:0 one\'s words', /is not 4:2:0/, ch(...V420, ...ROWS420));
  no('a 4:2:0 file\'s words without one of the three', /\+0x2890/, ch(...V420.filter(([o]) => o !== 0x2890), ...ROWS420));
  no('a pair of direction words the driver has not', /\+0x30bc/, ch([0x3064, 4], [0x30bc, 2]));
  ok(refused(() => jw(0x1000, 0x8008), /decode of a whole file/) && refused(() => jw(0x1014, 0)) && refused(() => jr(0x1008)) && refused(() => rd(0x300)) && refused(() => u.write(0x504, 10, 2, false)) && refused(() => wr(0x10008, 1), /after its word/),
    'the codec\'s encode, words and reads the driver has not, another width and a program from its middle are bus errors');
  // the runs of the words the review of finding 213 asked for: each the expected bytes, nothing beside them
  let taken = u.runs;
  const runs = (what, o, want, dw, dh, check = () => true) => {
    const size = Q.pitch * dh, g = new Uint8Array(size).fill(0x5a), b = new Uint8Array(size - 2 * Q.x);
    bus.write(Q.dst, g);
    said = '';
    try { issue(o); } catch (x) { if (x !== BUS) throw x; ok(false, `${what} is refused: ${said}`); return; }
    clock.advance(clock.t + RUN_NS, false);
    bus.read(at, b); g.set(b);
    const d = compare(g, want, 2 * dw, dh, Q.pitch);
    ok(!u.busy() && u.runs === ++taken && d.join() === '0,0' && (rd(0x70) & 0x2000) && check(u.last()), `${what}: ${d[0]} bytes other than expected, ${d[1]} beside them changed; ${JSON.stringify(u.last())}`);
    wr(0x70, 0x2000); wr(0x7c, 0); wr(0x84, 0);
  };
  // the picture turned a quarter clockwise, the chroma of a pair that of the pair its even pixel comes from
  const quarter = ({ out, w, h }) => {
    const o = new Uint8Array(2 * w * h);
    for (let y = 0; y < w; y++) for (let x = 0; x < h; x++) {
      const s = 2 * ((h - 1 - x) * w + y), q = 2 * (y * h + x), p = 2 * ((h - 1 - x) * w + (y & ~1));
      o[q] = out[s];
      if (!(x & 1)) { o[q + 1] = out[p + 1]; o[q + 3] = out[p + 3]; }
    }
    return { out: o, w: h, h: w };
  };
  const flat = { out: e.out, w: Q.dw, h: Q.dh }, cw = quarter(flat);
  // (a half and three quarters written out: the chroma is of the first picture's pair, not of the turned one's)
  const place = (w, h, from) => {
    const o = new Uint8Array(2 * w * h), px = (x, y) => 2 * (y * Q.dw + x);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [sx, sy] = from(x, y), q = 2 * (y * w + x); o[q] = e.out[px(sx, sy)]; if (!(x & 1)) { o[q + 1] = e.out[px(sx & ~1, sy) + 1]; o[q + 3] = e.out[px(sx & ~1, sy) + 3]; } }
    return o;
  };
  runs('turned a quarter clockwise', ch([0x3064, 4], [0x30bc, 1]), cw.out, Q.dh, Q.dw, (r) => r.turn === 1);
  runs('turned a quarter counterclockwise', ch([0x3064, 3], [0x30bc, 2]), place(Q.dh, Q.dw, (x, y) => [Q.dw - 1 - y, x]), Q.dh, Q.dw, (r) => r.turn === 2);
  runs('turned a half', ch([0x3064, 2], [0x30bc, 3]), place(Q.dw, Q.dh, (x, y) => [Q.dw - 1 - x, Q.dh - 1 - y]), Q.dw, Q.dh, (r) => r.turn === 3);
  ok(u.turned_runs === 3, `three turned runs: ${u.turned_runs}`);
  // without the prefilter (A 0x3041), whose page is not written
  const bare = new Map([[0x004, 0x3041], [0x4dc, 0], [0x4e0, 1], [0x9c28, 0x10181], [0x9c30, 0x41], [0x9c40, 0x1001], [0x9c4c, 0]]);
  for (let o = 0x1c60; o <= 0x1c98; o += 4) bare.set(o, null);
  runs('a file scaled without the prefilter', { change: bare }, expectedView(pic, Q.dw, Q.dh, null).out, Q.dw, Q.dh);
  // a 4:2:0 file, the work buffer read back as the pairs of its rows
  const f420 = encodeJpeg(Q.w, Q.h, picture(Q.w, Q.h), [2, 2], 5), p420 = rows420(refDecode(f420)), at2 = Q.stream + 0x800000;
  bus.write(at2, f420);
  runs('a 4:2:0 file', ch([0x2a04, at2], ...V420, ...ROWS420), expectedView(p420, Q.dw, Q.dh, Q.taps).out, Q.dw, Q.dh, (r) => r.bytes === f420.length);
  ok(u.v420_runs === 1, `one 4:2:0 run: ${u.v420_runs}`);
  // 1599 x 1199, the map centred on the even size (X: 1023 x 683's words)
  const odd = encodeJpeg(1599, 1199, picture(1599, 1199), [2, 1], 5), po = refDecode(odd), eo = expectedView(po, Q.dw, Q.dh, Q.taps, null, false, null, [1, 1]);
  bus.write(at2, odd);
  runs('a file of 1599 x 1199', ch([0x2a04, at2], [0x9cd8, 0x4af063f], [0x9ce4, 1600 * 1199], [0x89c, 1597 * 8], [0x8a4, 1597 * 8], [0x8a0, 1197 * 8], [0x8a8, 1197 * 8], [0x8ac, eo.ax], [0x8bc, eo.ax], [0x8b0, eo.ay], [0x8c0, eo.ay],
    [0x9c70, Math.trunc((-eo.ax * 639) / 2) >>> 0], [0x9c74, Math.trunc((-eo.ay * 479) / 2) >>> 0]), eo.out, Q.dw, Q.dh, (r) => r.stream_size.join() === '1599,1199');
  ok(u.odd_runs === 1, `one run of an odd size: ${u.odd_runs}`);
  // the stream in parts: the go with +0x084 in +0x07c's place and a length, the codec's stop, the go on
  const LIMIT = 0x2a0c, PARTS_GO = GO_WORDS.map((x) => (x[0] === 0x7c ? [0x84, 0x1002000] : x)), cut = [file.length >> 2, file.length >> 1];
  const goOn = (len) => { if (len === ALL) { wr(0x7c, 0x2000); wr(LIMIT, ALL); } else { wr(0x84, 0x1002000); wr(LIMIT, len); } wr(0x58, 0x4000); };
  const stop = () => { clock.advance(clock.t + RUN_NS, false); const s = [rd(0x70), rd(0x84), irq()]; wr(0x70, s[0] & s[1]); wr(0x84, 0); return s; };
  no('a length without +0x084', /the go's words/, ch([LIMIT, cut[0]]));
  no('+0x084 without a length', /the go's words/, { go: PARTS_GO });
  wr(0x7c, 0); wr(0x84, 0);                                        // (what the refused go left)
  bus.write(Q.dst, blank);
  issue({ go: PARTS_GO, ...ch([LIMIT, cut[0]]) });
  const s1 = u.busy() && !irq() && stop();
  ok(s1 && s1.join() === `${0x1000000},${0x1002000},true` && u.busy() && !irq() && compare(look(), blank, row, Q.dh, Q.pitch).join() === '0,0', `the codec stops at the first part's end: ${s1} (+0x070, +0x084, IRQ 148), nothing written`);
  goOn(cut[1]);
  ok(refused(() => wr(0x504, 10), /in progress/), `a unit's word while the codec reads its part is refused: ${said}`);
  const s2 = stop();
  goOn(ALL);
  clock.advance(clock.t + RUN_NS, false);
  const dp = compare(look(), e.out, row, Q.dh, Q.pitch), gp = u.last();
  ok(s2[0] === 0x1000000 && !u.busy() && dp.join() === '0,0' && gp.stops === 2 && gp.bytes === file.length && u.parts_runs === 1 && u.runs === ++taken && irq(), `three parts: ${dp} bytes wrong, ${JSON.stringify(gp)}`);
  wr(0x70, 0x2000); wr(0x7c, 0);
  // what is no go on ends the request: a length no longer than the last, none of the enables, another last word
  for (const [what, re, how] of [['a length no longer than the last', /the stream's length/, () => goOn(cut[0])], ['a go on without its enable', /not its go on/, () => { wr(LIMIT, cut[1]); wr(0x58, 0x4000); }], ['another word than the go on\'s', /not its go on/, () => { wr(0x84, 0x1002000); wr(LIMIT, cut[1]); wr(0x58, 0x6800); }]]) {
    issue({ go: PARTS_GO, ...ch([LIMIT, cut[0]]) }); stop();
    ok(refused(how, re) && !u.busy() && u.runs === taken, `${what} is refused: ${said}`);
    wr(0x84, 0);
  }
  // the other two programs with their own words
  let n = u.runs;
  for (const [len, [a, b, c]] of PROGRAMS) {
    issue({ prog: len, ...ch([0x28c, a], [0x30d0, b], [0x2884, c]) });
    ok(u.busy() && u.runs === ++n, `the program of ${len} words with its own three words runs after the refusals`);
    clock.advance(clock.t + RUN_NS, false);
    wr(0x70, 0x2000);
  }
  // what a computed still leaves in units that are off (A-IMGPIPEOLD-12; X: the words of E144's PLAY after one): refused
  // while no still ran, then taken with the same picture, and another value than the still's refused
  const LEFT_OVER = [[0x56c, 0x40], [0x574, 0x4000400], [0x578, 0x4000400], [0x57c, 0x800108], [0x580, 0xe10080], [0x588, 0x3bfcc404], [0x58c, 3], [0x288c, 0x300015], [0x2a08, 0xdb2d3fc0], [0x2a14, 0x253], [0x2a18, 0x510000], [0x2a1c, 2],
    [0x2a20, 0x60008], [0x2a24, 0xe0010], [0x2a28, 0x30004], [0x2a2c, 0x6000d], [0x30c0, 4], [0x9c54, 0x7040000], [0x2884, 0x20b0002], [0x2894, 0x600096]];
  ok(LEFT_OVER.length === AFTER_STILL.size && LEFT_OVER.every(([o]) => AFTER_STILL.has(o)), `the words a still leaves: ${[...AFTER_STILL.keys()].map(hx)}`);
  taken = u.runs;
  for (const [o, v] of LEFT_OVER) no(`with no still before it, ${hx(o)} of one`, new RegExp(`\\+${hx(o)} `), ch([o, v]));
  u.kept = { left: new Map(LEFT_OVER.map(([o, v]) => [o, new Set([v])])) };
  ok(!u.after_still, 'A-IMGPIPEOLD-12 is not in use before it');
  runs('with every word a still left', ch(...LEFT_OVER), e.out, Q.dw, Q.dh);
  ok(u.after_still, 'A-IMGPIPEOLD-12 is in use');
  for (const [o, v] of [[0x56c, 0x41], [0x2a2c, 0x6000e], [0x9c54, 0x7050000], [0x2884, 0x20b0003], [0x2884, 0x20a0002], [0x2894, 0x610096], [0x2894, 0x600097], [0x504, 11]]) no(`after a still, ${hx(o)} ${hx(v)}, which is not its`, new RegExp(`\\+${hx(o)} `), ch([o, v]));
  u.kept = null;
  ok(GO.length === GO_WORDS.length - 1 && FIXED.size > 200, `${FIXED.size} words the same for every picture`);
  return t;
}

// ---- the other programs (docs/model-survey.md finding 213): the words that are not FIXED's, as each body's own driver
// wrote them in playback (X, a recorder in the block's place), the addresses left out: offset=value, hexadecimal
export const RECORDED = [
  { name: 'INFO\'s view: a file through the reduction unit', model: 'E144', a: 0x3061, b: 0x109704, prog: 3369, words: '514=0 5d0=101 510=1 4dc=140000 4f4=1 26c=c80 28c=b 1c64=210038 1c68=3 1c6c=210038 1c70=3 1c80=210038 1c84=3 1c88=210038 1c8c=3 89c=18f8 8a0=12b8 8a4=18f8 8a8=12b8 ' +
    '8ac=2545 8b0=254a 8bc=2545 8c0=254a 30a4=f00 30d0=20 9c28=100101c1 9c40=d001 9c54=a000000 9c70=ffe70847 9c74=ffed485b 9cd8=4b00640 9ce4=1d4c00 9d18=8 9d20=fff54800 ' +
    '9d24=fff7f800 9d28=1020158 9d2c=e 9d30=e0070 9d34=1010157 2908=64 2910=c80 2918=6400 28c0=96 28cc=64 2884=b0000 2894=96' },
  { name: 'the index view: a file at its own size', model: 'E144', a: 0x3001, b: 0x1704, prog: 3369, words: '4dc=0 4e0=0 504=1 26c=140 28c=b 30a4=140 30d0=20 9c28=10001 9c30=1 9c40=1 9c4c=0 9c70=ffce08c5 9c74=ffda88c6 9cd4=3e800070 9cd8=7800a0 9ce4=4b00 9d18=0 9d20=fffb0800 ' +
    '9d24=fffc4800 9d28=7800a0 9d2c=40 9d30=4000a0 9d34=77009f 2908=a 2910=140 2918=a00 28c0=f 28cc=a 2884=b0000 2894=f' },
  { name: 'its thumbnail into a cell', model: 'E144', a: 0x3061, b: 0x100004, prog: 3369, words: '26c=140 28c=0 1c64=1d0058 1c68=fff7 1c6c=1d0058 1c70=fff7 1c80=1d0058 1c84=fff7 1c88=1d0058 1c8c=fff7 89c=4f8 8a0=3b8 8a4=4f8 8a8=3b8 8ac=183a 8b0=1819 8bc=183a ' +
    '8c0=1819 30a4=f00 30d0=20 9c2c=10001 9c70=fffb081b 9c74=fffc4825 9cd8=7800a0 9ce4=4b00 9d18=3a 9d20=fffcb800 9d24=fffd8800 9d28=50006a 9d2c=50 9d30=32006a ' +
    '9d34=4f0069' },
  { name: 'a cell copied, from an odd column', model: 'E144', a: 0x3001, b: 0x4, prog: 3369, words: '4dc=0 4e0=0 504=1 26c=f00 28c=0 30a4=5c0 30d0=20 9c28=10001 9c2c=10001 9c30=1 9c40=1 9c4c=0 9c70=fffb081b 9c74=fffc4825 9cd4=3e800070 9cd8=4380780 9ce4=1fa400 ' +
    '9d18=38 9d20=fffca800 9d24=fffd8800 9d28=50006c 9d2c=50 9d30=40006c 9d34=6300dd' },
  { name: 'the enlarged view\'s part', model: 'E144', a: 0x3041, b: 0x100004, prog: 3369, words: '4dc=0 4e0=1 26c=c80 28c=0 89c=31f8 8a0=2578 8a4=31f8 8a8=2578 8ac=d54 8b0=d53 8bc=d54 8c0=d53 30a4=f00 30d0=20 9c28=10181 9c2c=10001 9c30=41 9c40=1001 9c4c=0 ' +
    '9c70=ffed488a 9c74=fff388da 9cd8=4b00640 9ce4=1d4c00 9d18=0 9d20=ffe98800 9d24=fff10800 9d28=1e002d0 9d2c=1e0 9d30=4001e0 9d34=1df02cf' },
  { name: 'its navigator through the reduction unit', model: 'E144', a: 0x3061, b: 0x108004, prog: 3369, words: '514=0 5d0=303 510=1 4dc=140000 4f4=1 26c=c80 28c=0 1c64=220044 1c68=fffc 1c6c=220044 1c70=fffc 1c80=220044 1c84=fffc 1c88=220044 1c8c=fffc 89c=c78 8a0=958 8a4=c78 ' +
    '8a8=958 8ac=1c1f 8b0=1bfa 8bc=1c1f 8c0=1bfa 30a4=200 30d0=20 9c28=100101c1 9c2c=10001 9c40=d001 9c54=a000000 9c70=fff38842 9c74=fff6a801 9cd8=4b00640 9ce4=1d4c00 ' +
    '9d18=0 9d20=fff8e800 9d24=fffaa800 9d28=ac00e4 9d2c=ac 9d30=60040 9d34=ab00e3' },
  { name: 'the luma alone', model: 'E134', a: 0x3061, b: 0x100004, prog: 3369, words: '26c=c80 28c=0 1c64=210032 1c68=6 1c6c=210032 1c70=6 1c80=210032 1c84=6 1c88=210032 1c8c=6 89c=31f8 8a0=2578 8a4=31f8 8a8=2578 8ac=2809 8b0=280c 8bc=2809 8c0=280c ' +
    '30a0=0 30a4=280 30b0=101 30c8=0 30d0=10 9c2c=10001 9c70=ffce08c5 9c74=ffda88c6 9cd8=4b00640 9ce4=1d4c00 9ce8=40 9d18=0 9d20=ffec0800 9d24=fff10800 9d28=1e00280 ' +
    '9d2c=1e0 9d30=1e0080 9d34=1df027f' },
  { name: 'a thumbnail filtered along y alone', model: 'E145', a: 0x3061, b: 0x100004, prog: 3369, words: '26c=140 28c=0 1c60=502 1c64=150068 1c68=fff7 1c6c=1d0058 1c70=fff7 1c7c=502 1c80=150068 1c84=fff7 1c88=1d0058 1c8c=fff7 89c=4f8 8a0=3b8 8a4=4f8 8a8=3b8 8ac=bf1 ' +
    '8b0=1819 8bc=bf1 8c0=1819 30a4=f00 30d0=20 9c2c=10001 9c4c=40 9c70=fffb083e 9c74=fffc4825 9cd8=7800a0 9ce4=4b00 9d18=164 9d20=fff95800 9d24=fffd8800 9d28=5000d6 ' +
    '9d2c=50 9d30=3200d6 9d34=4f00d5' },
  { name: 'the luma alone, turned a quarter', model: 'E148', a: 0x3061, b: 0x100004, prog: 3369, words: '26c=c80 28c=0 1c64=210032 1c68=6 1c6c=210032 1c70=6 1c80=210032 1c84=6 1c88=210032 1c8c=6 89c=31f8 8a0=2578 8a4=31f8 8a8=2578 8ac=2809 8b0=280c ' +
    '8bc=2809 8c0=280c 3064=3 30a0=0 30a4=280 30b0=101 30c8=0 30d0=10 9c2c=10001 9c70=ffce08c5 9c74=ffda88c6 9cd8=4b00640 9ce4=1d4c00 9ce8=40 9d18=0 ' +
    '9d20=ffec0800 9d24=fff10800 9d28=1e00280 9d2c=1e0 9d30=1e0080 9d34=1df027f' },
  { name: 'the luma alone, turned a half', model: 'E148', a: 0x3061, b: 0x100004, prog: 3369, words: '26c=c80 28c=0 1c64=210032 1c68=6 1c6c=210032 1c70=6 1c80=210032 1c84=6 1c88=210032 1c8c=6 89c=31f8 8a0=2578 8a4=31f8 8a8=2578 8ac=2809 8b0=280c ' +
    '8bc=2809 8c0=280c 3064=2 30a0=0 30a4=280 30b0=101 30c8=0 30d0=10 9c2c=10001 9c70=ffce08c5 9c74=ffda88c6 9cd8=4b00640 9ce4=1d4c00 9ce8=40 9d18=0 ' +
    '9d20=ffec0800 9d24=fff10800 9d28=1e00280 9d2c=1e0 9d30=1e0080 9d34=1df027f' },
  { name: 'the enlarged view of a turned shot, filtered along x alone', model: 'E145', a: 0x3061, b: 0x100004, prog: 3369, words: '26c=c80 28c=0 1c60=501 1c64=21004a 1c68=fffa 1c6c=21004a 1c70=fffa 1c7c=501 1c80=21004a 1c84=fffa 1c88=21004a 1c8c=fffa 89c=31f8 8a0=2578 8a4=31f8 ' +
    '8a8=2578 8ac=1ab0 8b0=d67 8bc=1ab0 8c0=d67 3064=3 30a4=f00 30bc=2 30d0=20 9c2c=10001 9c4c=4 9c70=ffe70858 9c74=ffda8aa0 9cd8=4b00640 9ce4=1d4c00 ' +
    '9d18=4 9d20=fff10800 9d24=ffd34800 9d28=59801e0 9d2c=598 9d30=400100 9d34=59701df' },
  { name: 'a 4:2:0 file filtered along y alone, no taps along x', model: 'E145', a: 0x3061, b: 0x101704, prog: 3369, words: '26c=780 28c=b 1c60=502 1c64=0 1c68=0 1c6c=1d0058 1c70=fff7 1c7c=502 1c80=0 1c84=0 1c88=1d0058 1c8c=fff7 2884=b0000 2890=1 2894=2d 28c0=2d 28c8=20000 ' +
    '28cc=3c 2904=0 2908=3c 2910=780 2918=7800 89c=1df8 8a0=1678 8a4=1df8 8a8=1678 8ac=bff 8b0=1804 8bc=bff 8c0=1804 30a4=f00 30d0=20 9c4c=40 9c70=ffe20880 ' +
    '9c74=ffe98842 9cd8=2d003c0 9ce4=a8c00 9d18=50 9d20=ffd80800 9d24=fff10800 9d28=1e00500 9d2c=32 9d30=3201e0 9d34=1df04ff' },
  { name: 'a deeper enlargement', model: 'E129', a: 0x3041, b: 0x100004, prog: 3138, words: '514=0 4dc=0 4e0=1 26c=c80 28c=0 89c=31f8 8a0=2578 8a4=31f8 8a8=2578 8ac=616 8b0=7fb 8bc=616 8c0=7fb 30a4=f00 30d0=40 9c28=10181 9c2c=10001 9c30=41 9c40=1001 9c4c=0 ' +
    '9c54=a000000 9c70=fff499cb 9c74=fff888ae 9cd8=4b00640 9ce4=1d4c00 9d18=0 9d20=ffe20800 9d24=fff10800 9d28=1e003c0 9d2c=1e0 9d30=4001e0 9d34=1df03bf' },
  { name: 'MENU: a file into the work buffer alone', model: 'E139', a: 0x0, b: 0x700, prog: 0, words: '2908=28 2910=500 2918=96000 28c0=3c 28cc=28 2880=0' },
];
// the navigator's words with the luma's laid over them (X: E130's program 0x3061 0x108004 for 4000 x 3000 has both)
RECORDED.push({ ...RECORDED.find((x) => x.b === 0x108004), name: 'the luma alone through the reduction unit' });
RECORDED.at(-1).words = `${RECORDED.at(-1).words.replace('30d0=20', '30d0=10')} 30a0=0 30b0=101 30c8=0 9ce8=40`;
// the rows of a picture turned as +0x3064 says (3 counterclockwise, 2 a half), a byte or a pair a pixel, a pair's chroma
// that of the pair its even pixel comes from
const turned = (out, w, h, how, luma) => {
  const [tw, th] = how === 2 ? [w, h] : [h, w], k = luma ? 1 : 2, o = new Uint8Array(k * tw * th);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const [sx, sy] = how === 2 ? [w - 1 - x, h - 1 - y] : [w - 1 - y, x], q = k * (y * tw + x), at = k * (sy * w + sx);
    o[q] = out[at];
    if (!luma && !(x & 1)) { const pair = 2 * (sy * w + (sx & ~1)); o[q + 1] = out[pair + 1]; o[q + 3] = out[pair + 3]; }
  }
  return o;
};
const TAP = (v, x, y) => [v(x) & 0xffff, v(x) >>> 16, (v(y) << 16) >> 16];
const SRC = 0xa2000000, WORK = 0xa3000000, OUT = 0x98d4d800;
// a picture as the 770 rows of the image library, at a pitch
const pairs = (pic, pitch) => {
  const [y, b, r] = pic.components, o = new Uint8Array(pitch * pic.height);
  for (let j = 0; j < pic.height; j++) for (let i = 0; i < pic.width; i++) { o[j * pitch + 2 * i] = y.samples[j * y.width + i]; o[j * pitch + 2 * i + 1] = (i & 1 ? r : b).samples[j * b.width + (i >> 1)]; }
  return o;
};
// the taps along y alone, then expectedView without its own
const alongY = (pic, [c0, c1, c2]) => ({ ...pic, components: pic.components.map((c) => {
  const o = new Uint8Array(c.samples.length), g = (x, y) => c.samples[Math.max(0, Math.min(c.height - 1, y)) * c.width + x];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) o[y * c.width + x] = Math.max(0, Math.min(255, (c0 * g(x, y) + c1 * (g(x, y - 1) + g(x, y + 1)) + c2 * (g(x, y - 2) + g(x, y + 2)) + 64) >> 7));
  return { ...c, samples: o };
}) });

export function imgpipeOldPrograms() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { intc, clock, bus } = m.devices;
  let said = '';
  m.stderr = (s) => { said = s; };
  const p = m.devices.pwrdom ?? new PowerDomains(m, { base: 0x99F00000 });
  const u = m.devices.imgpipeold ?? new ImgPipeOld(m, clock, intc, bus, p, CFG);
  const wr = (o, v) => u.write(o, v >>> 0, 4, false), rd = (o) => u.read(o, 4, false), jw = (o, v) => u.jwrite(o, v >>> 0, 4, false), jr = (o) => u.jread(o, 4, false);
  for (const [o, v] of [[PD.ask, 1], [PD.next, 1], [PD.go, 1]]) p.write(o, v, 4, false);
  p.read(PD.done, 4, false); p.write(PD.done, 1, 4, false); p.write(PD.run, 1, 4, false);
  const pics = new Map(), pic = (w, h, v420) => { const k = `${w}x${h}${v420}`; if (!pics.has(k)) { const file = v420 ? encodeJpeg(w, h, picture(w, h), [2, 2], 5) : file422(w, h), p = refDecode(file); pics.set(k, { file, pic: v420 ? rows420(p) : p }); } return pics.get(k); };
  const same = (a, b) => { let n = a.length === b.length ? 0 : 1; for (let i = 0; i < a.length; i++) n += a[i] !== b[i]; return n; };
  // one request's words up to its go; more: words in place of the recorded ones (null: left out)
  const issue = (c, words, more = new Map()) => {
    const k = KINDS.find((x) => x.a === c.a && x.b === c.b), codec = (c.b & 0x700) !== 0, only = c.a === 0;
    const gate = (codec ? 0x1c000000 : 0) | (only ? 0 : 0x100000) | (c.b & 0x8000 ? 0x10000 : 0), unit = only ? 0 : c.a === 0x3061 ? 0x80008461 : c.a === 0x3041 ? 0x80008441 : 0x80000401, mirror = (c.b & 0x100000) << 1 | (c.b & 0x1704);
    wr(0x104, gate); wr(0x10c, gate); wr(0x11c, rd(0x11c) | 0x11);
    if (rd(0x11c) !== 0x100) throw new Error('the gate');
    for (const [o, v] of [[0xdc, only ? 0x3200 : 0x18e], [0x004, c.a], [0x00c, c.b], [0xe4, unit], [0xec, only ? 0x60 : codec ? 0x4e0 : 0x400]]) wr(o, v);
    const put = new Map([...[...k.fixed].filter(([o]) => !words.has(o)), ...words, ...more]);
    if (only) { wr(0x00c, 0x1000); wr(0xec, 0x80); }
    for (const [o, v] of put) if (v !== null) wr(o, v);
    if (!only) wr(0x9c24, 0);
    for (let i = 0; i < c.prog; i++) wr(0x10000 + 4 * i, i);
    if (only) { wr(0x01c, 0x1000); wr(0x08c, 0x800000); } else wr(0xe0, 8);
    if (codec) { for (const [o, v] of CODEC) jw(o, v); jw(0x1000, jr(0x1000) | 1); }
    const units = [[0x1c, mirror], [0x14, 0x3000], [0x7c, 0x2000], [0x14000, 2], [0x14004, ALL]];
    for (const [o, v] of only ? [[0x48, 0x4000], [0x1c, 0x700], [0x50, 0xc000], [0x58, 0x6000]] : codec ? [[0x48, 0x4000], [0x40, 0x80000000], [0x1c, mirror], [0x50, 0xc000], ...units, [0x58, 0x6800]] : [...units, [0x58, 0x800]]) wr(o, v);
  };
  let runs = u.runs;
  for (const c of RECORDED) {
    const words = new Map(c.words.split(' ').map((x) => x.split('=').map((v) => parseInt(v, 16)))), v = (o) => words.get(o) ?? 0, what = `${c.name} (${c.model})`;
    const only = c.a === 0, codec = (c.b & 0x700) !== 0, [w, h] = only ? [16 * v(0x2908), 8 * v(0x28c0)] : [v(0x9cd8) & 0xffff, v(0x9cd8) >>> 16], src = pic(w, h, v(0x28c8) === 0x20000);
    const dw = v(0x9d28) & 0xffff, dh = v(0x9d28) >>> 16, x = v(0x9d18), pitch = v(0x30a4), luma = v(0x30b0) === 0x101, how = v(0x3064), [tw, th] = how > 2 ? [dh, dw] : [dw, dh], row = luma ? tw : 2 * tw;
    if (codec) {
      words.set(0x290c, WORK); words.set(0x2a04, SRC);
      if (!only) words.set(0x9ce0, WORK);
      bus.write(SRC, src.file); bus.write(WORK, new Uint8Array(v(0x2910) * h).fill(0x5a));
    } else { words.set(0x9ce0, SRC); bus.write(SRC, pairs(src.pic, v(0x26c))); }
    if (!only) words.set(0x9cf0, OUT);
    // the expected bytes, apart from the model
    const taps = v(0x1c64) ? TAP(v, 0x1c64, 0x1c68) : null, ty = v(0x1c6c) ? TAP(v, 0x1c6c, 0x1c70) : null, codes = v(0x5d0) ? [v(0x5d0) & 0xff, v(0x5d0) >>> 8] : null;
    let want = null;
    if (c.a & 0x40) {
      const vw = Math.ceil(v(0x8ac) * (dw - 1) / 4096) + 1, vh = Math.ceil(v(0x8b0) * (dh - 1) / 4096) + 1;
      const part = c.a === 0x3041 || v(0x1c60) === 0x501 ? { w: vw, h: vh, cx: (v(0x89c) / 8 + 1) / 2, cy: (v(0x8a0) / 8 + 1) / 2 } : null;
      const tall = v(0x1c60) === 0x502, wide = v(0x1c60) === 0x501, e = expectedView(tall ? alongY(src.pic, ty) : src.pic, dw, dh, tall ? null : wide ? [taps, []] : taps, codes, false, part);
      ok(e.ax === v(0x8ac) && e.ay === v(0x8b0), `${what}: the map's steps written apart from the model: ${hx(e.ax)} ${hx(e.ay)}, recorded ${hx(v(0x8ac))} ${hx(v(0x8b0))}`);
      want = luma ? e.out.filter((_, i) => !(i & 1)) : e.out;
      if (how) want = turned(want, dw, dh, how, luma);
    } else if (!only) {
      const c0 = ((v(0x9d34) & 0xffff) - (dw - 1)) / 2, r0 = ((v(0x9d34) >>> 16) - (dh - 1)) / 2, [y, b, r] = src.pic.components;
      want = new Uint8Array(2 * dw * dh);
      for (let j = 0; j < dh; j++) for (let i = 0; i < dw; i++) { want[2 * (j * dw + i)] = y.samples[(r0 + j) * w + c0 + i]; want[2 * (j * dw + i) + 1] = (i & 1 ? r : b).samples[(r0 + j) * b.width + ((c0 + (i & ~1)) >> 1)]; }
    }
    const at = OUT + 2 * x, size = pitch * th, look = () => { const g = new Uint8Array(size).fill(0x5a), b = new Uint8Array(size - 2 * x); bus.read(at, b); g.set(b); return g; };
    if (!only) bus.write(OUT, new Uint8Array(size).fill(0x5a));
    try { issue(c, words); } catch (e) { if (e !== BUS) throw e; ok(false, `${what} is refused: ${said}`); continue; }
    ok(u.busy() && u.runs === ++runs && intc.line[148] !== 1 && intc.line[149] !== 1, `${what}: the go starts it`);
    clock.advance(clock.t + RUN_NS, false);
    if (!only) { const d = compare(look(), want, row, th, pitch); ok(d.join() === '0,0', `${what}: ${d[0]} bytes other than expected, ${d[1]} beside them changed`); }
    if (codec) {
      const g = new Uint8Array(v(0x2910) * h);
      bus.read(WORK, g);
      const n = same(g, pairs(src.pic, v(0x2910)));
      ok(n === 0, `${what}: the codec's whole picture is in the work buffer (${n} bytes differ)`);
    }
    // the end, as the handler of its interrupt reads and clears it
    const [en, st, line] = only ? [0x8c, 0x800000, 149] : [0x7c, 0x2000, 148];
    ok(intc.line[line] === 1 && intc.line[297 - line] !== 1 && (rd(0x70) & rd(en)) === st && (only || (rd(0x9c24) & 1) === 1), `${what}: its end on IRQ ${line} alone: ${hx(rd(0x70))}`);
    wr(0x70, st); wr(en, 0);
    ok(intc.line[line] !== 1, `${what}: the handler's write lets the line fall`);
    // the controls: one word of the program's own changed, one left out
    const own = only ? 0x2918 : c.a & 0x40 ? 0x8ac : 0x9d34, no = (more, re, how) => {
      said = '';
      let r = false;
      try { issue(c, words, more); } catch (e) { if (e !== BUS) throw e; r = re.test(said); }
      ok(r && !u.busy() && u.runs === runs, `${what}, ${how}, is refused: ${said || 'taken'}`);
    };
    no(new Map([[own, v(own) + 1]]), /UNKNOWN/, 'a word of its geometry changed');
    no(new Map([[own, null]]), /not written for this request/, 'the word left out');
    if (!codec && !(c.b & 0x8000)) no(new Map([[0x5d0, 0x101]]), /not this program's/, 'with the reduction\'s codes');
  }
  ok(u.reduced_runs === 3 && u.work_runs === 4 && u.memory_runs === 11 && u.plain_runs === 2 && u.luma_runs === 4 && u.turned_runs === 3 && u.v420_runs === 1 && u.alone_runs === 1,
    `the counts of the player's list: reduced ${u.reduced_runs}, work buffer ${u.work_runs}, memory ${u.memory_runs}, without the map ${u.plain_runs}, luma ${u.luma_runs}, turned ${u.turned_runs}, the decode alone ${u.alone_runs}`);
  // a part of a picture behind the reduction (X: the enlarged view of 5184 x 3888, whose words are formed as these)
  {
    const c = RECORDED.find((x) => x.b === 0x108004), words = new Map(c.words.split(' ').map((x) => x.split('=').map((y) => parseInt(y, 16)))), [dw, dh] = [0xe4, 0xac], src = pic(1600, 1200).pic;
    const at = (cx, cy, w, h) => { const e = expectedView(src, dw, dh, TAP((o) => words.get(o), 0x1c64, 0x1c68), [3, 3], false, { w, h, cx, cy }), X = (2 * cx - 1) * 8, Y = (2 * cy - 1) * 8; return { e, more: new Map([[0x89c, X], [0x8a4, X], [0x8a0, Y], [0x8a8, Y], [0x8ac, e.ax], [0x8bc, e.ax], [0x8b0, e.ay], [0x8c0, e.ay], [0x9c70, Math.trunc(-e.ax * (dw - 1) / 2) >>> 0], [0x9c74, Math.trunc(-e.ay * (dh - 1) / 2) >>> 0]]) }; };
    words.set(0x9ce0, SRC); words.set(0x9cf0, OUT); bus.write(SRC, pairs(src, words.get(0x26c))); bus.write(OUT, new Uint8Array(words.get(0x30a4) * dh).fill(0x5a));
    const { e, more } = at(220, 130, 200, 150), g = new Uint8Array(words.get(0x30a4) * dh);
    said = '';
    try { issue(c, words, more); clock.advance(clock.t + RUN_NS, false); wr(0x70, 0x2000); wr(0x7c, 0); } catch (x) { if (x !== BUS) throw x; }
    bus.read(OUT, g);
    const d = compare(g, e.out, 2 * dw, dh, words.get(0x30a4));
    ok(d.join() === '0,0' && u.last().part, `a part of a picture behind the reduction: ${d[0]} bytes other than expected, ${d[1]} beside them changed ${said}`);
    let no = false;
    said = '';
    try { issue(c, words, at(330, 130, 200, 150).more); } catch (x) { if (x !== BUS) throw x; no = /leave the source's 400 x 300/.test(said); }
    ok(no, `one that leaves the reduced picture is refused: ${said || 'taken'}`);
  }
  // the prefilter's word +0x9c54, which the programs without it send as the last one left it: any of its three values
  // there, another refused; with the prefilter its own alone
  for (const c of RECORDED.filter((x) => x.b & 4 && !(x.b & 0x8700) && x.model === 'E144')) for (const v of [0, 0x7000000, 0xa000000, 0x1000000]) {
    const words = new Map(c.words.split(' ').map((x) => x.split('=').map((y) => parseInt(y, 16)))), w = words.get(0x9cd8) & 0xffff, h = words.get(0x9cd8) >>> 16;
    words.set(0x9ce0, SRC); words.set(0x9cf0, OUT); bus.write(SRC, pairs(pic(w, h).pic, words.get(0x26c)));
    let taken = true;
    said = '';
    try { issue(c, words, new Map([[0x9c54, v]])); clock.advance(clock.t + RUN_NS, false); wr(0x70, 0x2000); wr(0x7c, 0); } catch (e) { if (e !== BUS) throw e; taken = false; }
    const want = c.a & 0x20 ? v === 0x7000000 : v !== 0x1000000;
    ok(taken === want && (taken || /\+0x9c54 .*not this program's/.test(said)), `${c.name}, +0x9c54 ${hx(v)}: ${taken ? 'taken' : said}`);
  }
  return t;
}

export async function decodeSession() {
  const t = tester(), { ok } = t;
  if (!boardKnows('imgpipeold')) { ok(false, `${MODEL}'s board has no such block`); return t; }
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { playDecode } = await import('../src/fw/facts.mjs');
  const { ATTACH_E143, IDS_E143, ISSUE_E143 } = LIB;
  const camapp3 = ['E144', 'E148', 'E139'].includes(MODEL), rom = loadImage();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(camapp3 ? { camapp: '3', play_native: 'off' } : { camapp: '1' }) },
    { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  try {
    pl.open_session();
    const lab = pl.session.lab, sim = lab.sim, { imgpipeold: u, pwrdom: p, clock, bus } = sim.m.devices, P = PORTS[MODEL];
    let said = '';
    const err = sim.m.stderr;
    sim.m.stderr = (s) => { if (/imgpipeold|pwrdom/.test(s)) said = s; else err(s); };
    // the library's issue and wait as the play module's rule finds them (that module not native: it takes calls of the
    // two from its own decode alone). Without camapp 3 the library's start has not
    // run: its interrupts' attach and its table of requests
    const d = playDecode(await expanded(), P[ISSUE_E143]);
    if (!camapp3) for (const a of [ATTACH_E143, IDS_E143]) lab.call(P[a], null, null, null, 200000);
    const w = (b, o, v, k) => { for (let i = 0; i < k; i++) b[o + i] = v >>> (8 * i); };
    const STREAM = 0xa8000000, dst = BOARD.lv_bank.base, pitch = 960, x = 40;
    const decode = (file, fmt, sw, sh, dw, dh) => {
      bus.write(STREAM, file); bus.write(dst, new Uint8Array(2 * pitch * dh).fill(0x5a));
      const rq = new Uint8Array(120), blk = new Uint8Array(256);
      for (const [o, v, k] of [[0, STREAM, 4], [8, fmt, 2], [10, (sw + 15) & ~15, 2], [12, sw, 2], [14, sh, 2], [16, sw, 2], [18, sh, 2], [24, sw >> 1, 2], [26, sh >> 1, 2], [28, 0xe4000000, 4], [36, 2 * sw * sh, 4],
        [64, dst, 4], [72, 770, 2], [74, pitch, 2], [76, dw, 2], [78, dh, 2], [80, x, 2], [82, 0, 2]]) w(rq, o, v, k);
      const at = lab.alloc(rq, 16);
      w(blk, 0, at, 4); w(blk, 4, at + 64, 4); blk[8] = 1; w(blk, 16, ALL, 4);
      const a0 = lab.alloc(blk, 4), issued = lab.call(d.issue, { a0, d0: 0 }, null, null, 4000000).d0 >>> 0;
      if (!u.busy()) return { issued };
      const powered = p.on(0);
      // the harness call moves no lab clock: to the run's end by hand, and the kernel takes the interrupt
      clock.advance(u.due, false);
      const line = sim.m.devices.intc.line[148];
      lab.kernel.deliver();
      const waited = lab.call(d.wait, { a0 }, null, null, 4000000).d0 >>> 0;
      const got = new Uint8Array(2 * pitch * dh), all = new Uint8Array(got.length).fill(0x5a);
      bus.read(dst, got); all.set(got.subarray(2 * x));
      return { issued, waited, line, powered, off: !p.on(0), got: all, left: got.subarray(0, 2 * x).every((b) => b === 0x5a), run: u.last() };
    };
    for (const [sw, sh, dw, dh] of [[1600, 1200, 640, 480], [1280, 960, 640, 480]]) {
      const file = file422(sw, sh);
      let r = {};
      try { r = decode(file, 1794, sw, sh, dw, dh); } catch (e) { said ||= String(e?.message ?? e).slice(0, 400); }
      ok(r.issued === 0 && r.waited === 0 && r.line === 1 && r.powered && r.off, `${MODEL}, ${sw} x ${sh}: the issue ${hx(d.issue)} returns ${r.issued}, IRQ 148 ${r.line}, the wait ${hx(d.wait)} ${r.waited}, the domain on ${r.powered}, then off ${r.off}: ${said}`);
      const e = r.run && expectedView(refDecode(file), dw, dh, r.run.taps[0]), diff = e ? compare(r.got, e.out, 2 * dw, dh, 2 * pitch) : ['no run'];
      ok(diff.join() === '0,0' && r.left && r.run.taps[0].join() === r.run.taps[1].join() && r.run.dst === dst + 2 * x, `${MODEL}, ${sw} x ${sh}: the picture in the destination: ${diff.join()} bytes off; ${JSON.stringify(r.run)}`);
    }
    ok(pl.stand_ins_in_use().includes('S-IMGPIPEOLD') && pl.stand_ins_in_use().includes('A-PWRDOM-1'), `${MODEL}: the session names the stand-ins`);
    // the controls, last: the refusal is a fault of the harness call, which ends the session
    const runs = u.runs;
    said = '';
    let stopped = '';
    try { decode(encodeJpeg(640, 480, picture(640, 480), [1, 1], 5), 1794, 640, 480, 320, 240); } catch (e) { stopped = String(e?.message ?? e); }
    ok(stopped !== '' && /sampling 1x1,1x1,1x1 is not 4:2:/.test(said) && u.runs === runs, `(control) ${MODEL}: a 4:4:4 file stops at the block: ${said}`);
  } catch (e) {
    ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}
// ---- the library's scale of one image to several (A-IMGPIPEOLD-11): by body, the scale (its a0 the source, a1 the
// destinations, 56 bytes each, d0 their count, d1 0), what it calls with the finished request in a0 (issue and wait), the
// issue (a0 a job of the caller's, a1 the request) and the wait (a0 the job) (D: E144 0x503637e7, 0x50364cab, 0x50364cb8)
export const KIND3 = { E144: [0x503633AE, 0x50364CA0, 0x50364C63, 0x50364B3F], E139: [0x5035F06D, 0x5036095F, 0x50360922, 0x503607FE], E130: [0x5035B38C, 0x5035CA3B, 0x5035C9FE, 0x5035C8DA], E148: [0x50367E24, 0x5036978A, 0x5036974D, 0x50369629] };
const REQUEST = 712;
// one output from the first's picture, apart from the model: blocks of [fx, fy] meaned, five taps of 32 in all along x
// and y, then linear at c - from + step i, c the middle, in 4.12
const another = (pic, w, h, { block: [fx, fy], taps, step, from }, dw, dh) => {
  const get = (x, y, c) => (c === 0 ? pic[2 * (y * w + x)] : pic[2 * (y * w + 2 * x) + (c === 1 ? 1 : 3)]), out = new Uint8Array(2 * dw * dh);
  [0, 1, 2].forEach((c) => {
    const lw = Math.floor(w / fx), n = c ? Math.ceil(lw / 2) : lw, m = Math.floor(h / fy), full = c ? w / 2 : w;
    let s = Array.from({ length: m }, (_, y) => Array.from({ length: n }, (_, x) => { let sum = 0, k = 0; for (let j = 0; j < fy; j++) for (let i = 0; i < fx && x * fx + i < full; i++) { sum += get(x * fx + i, y * fy + j, c); k++; } return Math.round(sum / k); }));
    const five = ([a, b, d], at) => Math.max(0, Math.min(255, Math.floor((a * at(0) + b * (at(-1) + at(1)) + d * (at(-2) + at(2)) + 16) / 32))), hold = (v, k) => Math.max(0, Math.min(k - 1, v));
    if (taps[0]) s = s.map((l) => l.map((_, x) => five(taps[0], (k) => l[hold(x + k, n)])));
    if (taps[1]) s = s.map((l, y) => l.map((_, x) => five(taps[1], (k) => s[hold(y + k, m)][x])));
    const mid = [(lw - 1) / 2 * 4096, (m - 1) / 2 * 4096];
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x += c ? 2 : 1) {
      const X = Math.floor(Math.max(0, Math.round(mid[0] - from[0] / fx) + step[0] * x) / (c ? 2 : 1)), Y = Math.max(0, Math.round(mid[1] - from[1] / fy) + step[1] * y), i = Math.floor(X / 4096), j = Math.floor(Y / 4096), p = X % 4096, q = Y % 4096, r = hold(i + 1, n), b = hold(j + 1, m);
      const v = (s[j][i] * (4096 - p) + s[j][r] * p) * (4096 - q) + (s[b][i] * (4096 - p) + s[b][r] * p) * q;
      out[2 * (y * dw + x) + (c === 2 ? 3 : c)] = Math.floor((v + 2 ** 23) / 2 ** 24);
    }
  });
  return out;
};
export async function kind3Session() {
  const t = tester(), { ok } = t;
  if (!KIND3[MODEL]) { ok(false, `${MODEL}: not one of ${Object.keys(KIND3).join(', ')}`); return t; }
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const camapp3 = MODEL !== 'E130', [scale, both, issue, wait] = KIND3[MODEL];
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, card: 'off', nvram: 'off', ...(camapp3 ? { camapp: '3', play_native: 'off' } : { camapp: '1' }) },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  try {
    pl.open_session();
    const lab = pl.session.lab, sim = lab.sim, { imgpipeold: u, clock, bus } = sim.m.devices, P = PORTS[MODEL];
    let said = '';
    const err = sim.m.stderr;
    sim.m.stderr = (s) => { if (/imgpipeold|pwrdom/.test(s)) said = s; else err(s); };
    if (!camapp3) for (const a of [LIB.ATTACH_E143, LIB.IDS_E143]) lab.call(P[a], null, null, null, 200000);
    const w = (b, o, v, k) => { for (let i = 0; i < k; i++) b[o + i] = v >>> (8 * i); }, SOURCE = 0xa8000000, at = (i) => 0xa9000000 + 0x1000000 * i;
    // (the outputs' x: the driver writes the first three's alone; it takes a pitch up to whole 32 pixels, X)
    const wide = (dw, x) => Math.ceil((dw + x) / 32) * 32;
    const make = (sw, sh, outs) => {
      const src = new Uint8Array(64), dst = new Uint8Array(56 * outs.length);
      for (const [o, v, k] of [[0, SOURCE, 4], [8, 770, 2], [10, sw, 2], [12, sw, 2], [14, sh, 2], [16, sw, 2], [18, sh, 2], [24, sw >> 1, 2], [26, sh >> 1, 2]]) w(src, o, v, k);
      outs.forEach(([dw, dh, x = 0], i) => { for (const [o, v, k] of [[0, at(i), 4], [8, 770, 2], [10, wide(dw, x), 2], [12, dw, 2], [14, dh, 2], [16, x, 2]]) w(dst, 56 * i + o, v, k); });
      let R = null;
      const a0 = lab.alloc(src, 16), a1 = lab.alloc(dst, 16);
      lab.hook(both, (h, r) => { R = sim.read(r.a0 >>> 0, REQUEST).slice(); h.finish(r, { d0: 0 }); }, 'test');
      try { lab.call(scale, { a0, a1, d0: outs.length, d1: 0 }, null, null, 4000000); } finally { lab.hooks.delete(runtime(both)); }
      return R;
    };
    const send = (R) => {
      const a1 = lab.alloc(R, 16), a0 = lab.alloc(new Uint8Array(64), 16), issued = lab.call(issue, { a0, a1, d0: 0 }, null, null, 4000000).d0 & 0xffff;
      if (!u.busy()) return [issued, null];
      clock.advance(u.due, false); lab.kernel.deliver();
      return [issued, lab.call(wait, { a0 }, null, null, 4000000).d0 & 0xffff];
    };
    const s32 = (v) => v | 0, read = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return b; };
    const CASES = [[640, 480, [[480, 360]]], [640, 480, [[480, 360, 8], [240, 180, 4]]], [640, 480, [[480, 360], [480, 180], [480, 360]]], [320, 240, [[320, 240], [280, 200], [120, 92]]],
      [640, 480, [[480, 360, 16], [240, 180, 8], [120, 90, 4], [300, 220], [100, 80]]], [320, 240, [[160, 120], [480, 360]]]];
    for (const [sw, sh, outs] of CASES) {
      const what = `${MODEL}, ${sw} x ${sh} to ${outs.map(([a, b]) => `${a} x ${b}`).join(', ')}`, [py, pb, pr] = picture(sw, sh), pic = { width: sw, height: sh, components: [[py, sw], [pb, sw >> 1], [pr, sw >> 1]].map(([samples, width]) => ({ samples, width, height: sh })) };
      bus.write(SOURCE, pairs(pic, 2 * sw));
      outs.forEach(([dw, dh, x = 0], i) => bus.write(at(i), new Uint8Array(2 * wide(dw, x) * dh).fill(0x5a)));
      said = '';
      let got = null;
      try { got = send(make(sw, sh, outs)); } catch (e) { ok(false, `${what}: ${said || String(e?.message ?? e).slice(0, 300)}`); return t; }
      ok(got.join() === '0,0' && u.last()?.n === u.runs, `${what}: the issue and the wait ${got}: ${said}`);
      const v = (o) => u.r(o), first = outs[0], [dw, dh] = first, plain = dw === sw && dh === sh;
      const taps = v(4) & 0x20 && !plain ? [[v(0x1c64) & 0xffff, v(0x1c64) >>> 16, v(0x1c68) << 16 >> 16], [v(0x1c6c) & 0xffff, v(0x1c6c) >>> 16, v(0x1c70) << 16 >> 16]] : null;
      const base = plain ? pairs(pic, 2 * sw) : expectedView(pic, dw, dh, taps).out;
      outs.forEach(([ow, oh, x = 0], i) => {
        let want = base, wrong = [];
        if (i && (ow !== dw || oh !== dh)) {
          // (the resizer of this output, by the count of those before it that have one)
          const n = outs.slice(1, i).filter(([a, b]) => a !== dw || b !== dh).length, page = [0x2c78, 0x9478, 0x9678, 0x9878][n], c = 0x9d38 + 12 * (i - 1), field = v(n < 2 ? 0x4fc : 0x500) >>> 16 * (n & 1) & 0x1f, code = field >= 20 ? v(0x5d0 + 4 * (field - 20)) : 0;
          const bytes = (y) => [y << 24 >> 24, y << 16 >> 24, y << 8 >> 24], on = v(page + 12);
          const q = { block: [(code & 0xff) + 1, (code >>> 8) + 1], taps: [on & 1 ? bytes(v(page + 16)) : null, on & 2 ? bytes(v(page + 20)) : null], step: [v(page + 4), v(page + 8)], from: [-s32(v(c)), -s32(v(c + 4))] };
          want = another(base, dw, dh, q, ow, oh);
          wrong = [another(base, dw, dh, { ...q, step: [q.step[0] - 16, q.step[1]] }, ow, oh), ...(on & 2 ? [another(base, dw, dh, { ...q, taps: [q.taps[0], null] }, ow, oh)] : [])];
          // (what the page says against the sizes: the middle of the one on the middle of the other, to the edges within the blocks of the reduction)
          ok(q.from.every((f, k) => Math.abs(2 * f / 4096 - ([dw, dh][k] - 1)) < 1.5 * q.block[k]), `${what}: the output ${i + 1} is the whole of the first: ${q.from.map((f) => 2 * f / 4096)}`);
        }
        const pitch = 2 * wide(ow, x), raw = read(at(i), pitch * oh), all = new Uint8Array(raw.length).fill(0x5a);
        all.set(raw.subarray(2 * x));
        const d = compare(all, want, 2 * ow, oh, pitch);
        ok(d[0] === 0 && raw.every((b, k) => { const c = k % pitch; return (c >= 2 * x && c < 2 * x + 2 * ow) || b === 0x5a; }), `${what}: the output ${i + 1}: ${d[0]} bytes other than expected`);
        for (const x2 of wrong) ok(compare(all, x2, 2 * ow, oh, pitch)[0] > 100, `(control) ${what}: the output ${i + 1} with another step or without a filter is another picture`);
      });
    }
    ok(u.many_runs === CASES.length - 1 && pl.stand_ins_in_use().includes('A-IMGPIPEOLD-11'), `${MODEL}: ${u.many_runs} runs with several outputs, and the session names A-IMGPIPEOLD-11`);
    // refused by the stage's name: a fault of the harness call ends the session, so one of the two alone
    const R = make(640, 480, [[480, 360]]), n = u.runs, [o, v2, re] = process.env.KIND3_STAGE === '13' ? [656, 261, /the stage 13 \(artycc\) is not modelled/] : [658, 1, /the stage 7 \(colour\)/];
    w(R, o, v2, 2);
    said = '';
    let stopped = false;
    try { send(R); } catch { stopped = true; }
    ok(stopped && re.test(said) && u.runs === n, `${MODEL}: a request with R+${o} = ${v2} stops at the block by the stage's name: ${said || 'taken'}`);
  } catch (e) { ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}
// E143's addresses of the library's start, ported: the attach of its interrupts, the clear of its request ids, the issue
const LIB = { ATTACH_E143: 0x5048C3A0, IDS_E143: 0x5048BA3A, ISSUE_E143: 0x5048F331 };
async function expanded() {
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  return expandImage(loadImage(), { base: MODELS[MODEL].image_base, preload: [] });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !['--units', '--session', '--kind3'].some((x) => process.argv.includes(x));
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--units')) say('the older boards\' pipeline block, its codec and domain switch (S-IMGPIPEOLD)', imgpipeOldUnits());
  if (all || process.argv.includes('--units')) say('its other programs by their recorded words', imgpipeOldPrograms());
  if (process.argv.includes('--session')) say(`the image library's own view decode on the older pipeline block (${MODEL})`, await decodeSession());
  if (process.argv.includes('--kind3')) say(`the image library's own scale to several outputs (${MODEL})`, await kind3Session());
  process.exit(fail ? 1 : 0);
}
