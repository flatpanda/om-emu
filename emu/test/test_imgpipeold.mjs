// The older bodies' pipeline block and JPEG codec (src/dev/imgpipeold.mjs, S-IMGPIPEOLD) and the switch of their domain
// (src/dev/pwrdom.mjs); docs/model-survey.md finding 193.
//   imgpipeOldUnits  (firmware-free) one view decode, 1600 x 1200 to 640 x 480, in the words and the order E144's own
//                    driver writes them (X; the words that are the same for every picture from the device's FIXED, which
//                    the session below holds against the firmware, the others typed in here), with a made-up program of
//                    the resizer: the scaled picture at the destination, computed apart from the model (test_imgpipe.mjs
//                    expectedView), nothing beside it, and the end on IRQ 148 as the handler reads and clears it.
//                    Refusals: one changed bit of each mask, the gate, the go (its last word, its order), a word the
//                    driver does not write, one missing, a changed one, another program length, a changed geometry word,
//                    a 4:2:0 file, a work buffer in the DRAM, any word while the domain is off, the switch's words out
//                    of order
//   decodeSession    (a body's session: any of the 13 with the block) the body's own image library: its issue and wait
//                    called with a request of the test's, a JPEG file on the bus: the driver's words are taken, the
//                    kernel runs its handler of IRQ 148, the wait returns 0 and the picture is the expected one. Twice,
//                    at two sizes. Control: a view of the picture's own size stops at the block by name
//   node emu/test/test_imgpipeold.mjs [--units] [--session]      (OM_EMU_MODEL=E144 | another of the 13 for --session)
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { ImgPipeOld, FIXED, PROGRAMS, GO } from '../src/dev/imgpipeold.mjs';
import { PowerDomains, PD } from '../src/dev/pwrdom.mjs';
import { RUN_NS } from '../src/dev/imgpipe.mjs';
import { jpegOfFrame } from '../src/lab/jpeg.mjs';
import { decodeJpeg as refDecode } from '../refs/jpeg.mjs';
import { encodeJpeg, expectedView, picture } from './test_imgpipe.mjs';
import { MODEL } from '../src/fw/model.mjs';
import { boardKnows } from '../src/fw/board.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const hx = (v) => `0x${(v >>> 0).toString(16)}`;
const ALL = 0xffffffff;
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
  // the board's own devices where it has them, else ones beside the board's (E143's codec is at 0x99900000: another place)
  const p = m.devices.pwrdom ?? new PowerDomains(m, { base: 0x99F00000 });
  const u = m.devices.imgpipeold ?? new ImgPipeOld(m, clock, intc, bus, p, { base: 0x9F000000, codec: 0x99910000, irq: 148, irq_codec: 146 });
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
    wr(0xe4, 0x80008461); wr(0xec, 0x4e0); wr(0xc0, 1);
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
  const no = (what, re, o) => { bus.write(Q.dst, blank); const r = refused(() => issue(o), re); ok(r && !u.busy() && u.runs === 2, `${what} is refused: ${said || 'taken'}`); };
  const ch = (...x) => ({ change: new Map(x) });
  no('one changed bit of the mask A', /unit mask A/, ch([0x004, 0x3041]));
  no('one changed bit of the mask B', /unit mask B/, ch([0x00c, 0x101705]));
  no('the reduction unit\'s mask', /unit mask B/, ch([0x00c, 0x109704]));
  no('one changed bit of the gate', /of the gate/, ch([0x10c, 0x1c110000]));
  no('another go', /does not write/, { go: [...GO_WORDS.slice(0, -1), [0x58, 0x6000]] });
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
  no('a work buffer in the DRAM', /work buffer/, ch([0x290c, 0xa4000000], [0x9ce0, 0xa4000000]));
  no('a stream address with no file', /the stream at/, ch([0x2a04, 0xa0100001]));
  const other = [[0x9cd8, 0x4b00642], [0x9ce4, 1602 * 1200], [0x89c, 0x3208], [0x8a4, 0x3208], [0x26c, 0xcc0], [0x2910, 0xcc0], [0x2918, 0x6600], [0x2908, 0x65], [0x28cc, 0x65], [0x8ac, 0x2816], [0x8bc, 0x2816]];
  no('words of 1602 x 1200 for a file of 1600', /1600 x 1200 against the words' 1602 x 1200/, ch(...other, [0x9c70, Math.trunc((-0x2816 * 639) / 2) >>> 0]));
  // (128 x 96, a 4:2:0 file: its sampling is seen before its size)
  bus.write(Q.stream + 0x800000, encodeJpeg(128, 96, picture(128, 96), [2, 2], 5));
  no('a 4:2:0 file', /sampling 2x2,1x1,1x1 is not 4:2:2/, ch([0x2a04, Q.stream + 0x800000]));
  ok(refused(() => jw(0x1000, 0x8008), /decode of a whole file/) && refused(() => jw(0x1014, 0)) && refused(() => jr(0x1008)) && refused(() => rd(0x300)) && refused(() => u.write(0x504, 10, 2, false)) && refused(() => wr(0x10008, 1), /after its word/),
    'the codec\'s encode, words and reads the driver has not, another width and a program from its middle are bus errors');
  // the other two programs with their own words
  let n = u.runs;
  for (const [len, [a, b, c]] of PROGRAMS) {
    issue({ prog: len, ...ch([0x28c, a], [0x30d0, b], [0x2884, c]) });
    ok(u.busy() && u.runs === ++n, `the program of ${len} words with its own three words runs after the refusals`);
    clock.advance(clock.t + RUN_NS, false);
    wr(0x70, 0x2000);
  }
  ok(GO.length === GO_WORDS.length - 1 && FIXED.size > 200, `${FIXED.size} words the same for every picture`);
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
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: camapp3 ? '3' : '1' },
    { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  try {
    pl.open_session();
    const lab = pl.session.lab, sim = lab.sim, { imgpipeold: u, pwrdom: p, clock, bus } = sim.m.devices, P = PORTS[MODEL];
    let said = '';
    const err = sim.m.stderr;
    sim.m.stderr = (s) => { if (/imgpipeold|pwrdom/.test(s)) said = s; else err(s); };
    // the library's issue and wait as the play module's rule finds them. Without camapp 3 the library's start has not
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
    try { decode(file422(640, 480), 1794, 640, 480, 640, 480); } catch (e) { stopped = String(e?.message ?? e); }
    ok(stopped !== '' && /unit mask A|gate/.test(said) && u.runs === runs, `(control) ${MODEL}: a view of the picture's own size stops at the block: ${said}`);
  } catch (e) {
    ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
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
  const all = !process.argv.includes('--units') && !process.argv.includes('--session');
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--units')) say('the older boards\' pipeline block, its codec and domain switch (S-IMGPIPEOLD)', imgpipeOldUnits());
  if (process.argv.includes('--session')) say(`the image library's own view decode on the older pipeline block (${MODEL})`, await decodeSession());
  process.exit(fail ? 1 : 0);
}
