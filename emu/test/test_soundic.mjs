// The sound IC at the driver's end (S-WM8946, src/lab/wm8946.mjs; docs/hle-gaps/4.5.md 4.5.9):
//   soundIcUnits    (no firmware) the reset table's rule on a made image; the chip on a made reset table: what a reset
//                  of each kind puts back, the ID, the mute's two places, when a volume counts, what a read refuses
//   soundGainUnits  (no firmware) src/lab/codecgain.mjs: the output's gain, path, mono mix and mute from the registers
//                  as the firmware's playback lists write them, at the levels its objects give; the same applied to
//                  slots: each sample with the gains of its time, the mute's ramps, 24-bit samples, clipping. The
//                  input's gain as the recording lists write it, the built-in microphone against another input, and
//                  a sound input's samples with it
//   soundIcSession  (firmware; the process's model, E143, E146 and E147)
//     the read     the driver's own register read (E143 0x50aaf376, which only its debug commands call) from a task:
//                  exec_data, the open, the configuration, the transfer and its receive callback, each native. It hands
//                  back the register's value in the chip. The control: with the data at the receive buffer's start, as
//                  the lab laid it out until 2026-12-26, the same read gives 0
//     the shadow   after the power-on list the chip's R0 to R767 are the driver's own shadow of them, every one (a
//                  difference is printed), and many are no longer the reset table's. R15 reads the ID
//     the ends     every frame of the power-on list ends on core 2: the driver's end callback runs there, in the
//                  kernel's interrupt context, once a frame, with the interrupt named to core 2 while the list is sent
//                  and to core 0 after it (stops of the test's on core 2 see both). Later frames end on CPU 0
//   node emu/test/test_soundic.mjs [--units]       (OM_EMU_MODEL=E146 or E147 for the others)
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { SOUND_IC_REGS, jackStage, soundIcReset, soundIcResetValues } from '../src/fw/facts-audio.mjs';
import { Wm8946, Wm8946Error } from '../src/lab/wm8946.mjs';
import { OutputStage, digitalDb, inputGain, inputPgaDb, micGain, outputGain, outputPgaDb } from '../src/lab/codecgain.mjs';
import { SoundIn } from '../src/lab/soundin.mjs';
import { Unported } from '../src/core/mem.mjs';

export const SOUNDIC_BODIES = ['E143', 'E146', 'E147'];
// the driver's register read (d0 the register, a0 where its value goes; it takes the driver's semaphore), D
const READ_REG = { E143: 0x50AAF376, E146: 0x50AB937A, E147: 0x50AC33B8 };
const RX_CALLBACK = 0x50A63521;              // the read's receive callback (a0 the transfer's descriptor)

// PER_SIO's choice of a channel's core (d0 the channel, d1 the core), and the list sender's end callback, D
const NAME_CORE = { E143: 0x5005F48D, E146: 0x50060F41, E147: 0x5005C08A }, LIST_END = { E143: 0x50A631A2, E146: 0x50A5B912, E147: 0x50A631C2 };

const CHIP_ID = 0x1804;

const hx = (v) => `0x${(v ?? -1).toString(16)}`;
const throwsAs = (fn, E, what = /./) => { try { fn(); } catch (e) { return e instanceof E && what.test(e.message); } return false; };

export function soundIcUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // the rule: a made image with the start's jump (its load address, 0x60021020) and the copy loop
  const BASE = 0x60021020, image = (copies, table = BASE + 0x400) => {
    const img = new Uint8Array(0x2000), dv = new DataView(img.buffer);
    img.set([0xfc, 0xdc, 0, 0, 0, 0, 0xf0, 0xf4], 0x40); dv.setUint32(0x42, 0x600210c5, true);
    for (let k = 0; k < copies; k++) {
      const o = 0x1800 + 0x100 * k;
      img.set([0xfc, 0xdd, 0, 0, 0, 0, 0xfc, 0xdc, 0, 0, 0, 0, 0x2d, 0xff, 0xfc, 0xdb, 0xf0, 0x61, 0x21, 0x02, 0xf0, 0x70, 0x20, 0x02, 0x44, 0xd9], o);
      dv.setUint32(o + 2, table, true); dv.setUint32(o + 8, k < 2 ? 0xa3000000 : 0xa3000600, true);
    }
    for (let r = 0; r < SOUND_IC_REGS; r++) dv.setUint16(0x400 + 2 * r, 0x100 + r, true);
    return img;
  };
  // the jack's stage (jackStage): a made image with the driver's two pieces of code
  const JACK = 0x1000, jack = (n, end = true) => {
    const img = new Uint8Array(0x2000), dv = new DataView(img.buffer);
    for (let k = 0; k < n; k++) {
      const o = JACK + 0x200 * k;
      img.set([0x2c, 0x81, 0x1c, 0x90, 0, 0xdd, 1, 2, 3, 4, 0xc0, 0x0c, 0xfc, 0x82, 0, 0, 0, 0, 0xfc, 0xa4, 0, 0, 0, 0, 0xac, 0xc0, 0x2c], o);
      dv.setUint32(o + 14, 0xa3000009, true); dv.setUint32(o + 20, 0xa3000004, true);
      if (end) { img.set([0x80, 1, 0xfc, 0x82, 0, 0, 0, 0, 0xfc, 0x8d, 0, 0, 0, 0], o + 0x45); dv.setUint32(o + 0x49, 0xa3000008, true); dv.setUint32(o + 0x4f, 0xa3000004, true); }
    }
    return img;
  };
  ok(JSON.stringify(jackStage(jack(1))) === JSON.stringify({ level: 0xa3000009, pending: 0xa3000008, last: 0xa3000004 }) && jackStage(jack(0)) === null, `the jack's stage: the driver's bytes by rule: ${JSON.stringify(jackStage(jack(1)))}`);
  ok(throwsAs(() => jackStage(jack(2)), Error, /2 places/) && throwsAs(() => jackStage(jack(1, false)), Error, /0 places behind/), 'two places, or one without its end, are refused');
  const f = soundIcReset(image(1)), got = soundIcResetValues(image(1), f);
  ok(f.table === BASE + 0x400 && f.shadow === 0xa3000000 && got.length === SOUND_IC_REGS && got.every((v, r) => v === 0x100 + r), `the rule finds the table and the shadow: ${JSON.stringify(f)}`);
  ok(soundIcReset(image(0)) === null, 'an image without the copy has no table');
  ok(soundIcReset(image(2)).table === f.table, 'two copies of one table to one place are one answer');
  ok(throwsAs(() => soundIcReset(image(3)), Error, /not all of one table/) && throwsAs(() => soundIcReset(image(1, BASE - 2)), Error, /not in the image/), 'copies to two places, and a table outside the image, are refused');
  // the chip, on a made table: R<n> is 0x4000 + n, but for the mute (set in both places) and the volumes (code 0x40)
  const table = Uint16Array.from({ length: SOUND_IC_REGS }, (_, r) => 0x4000 + r);
  table[5] = 0x18; table[49] = 0x10; table[1] = 0x5012;
  for (const r of [0, 2, 3, 10, 11, 21, 22, 40, 41]) table[r] = 0x40;
  const c = new Wm8946({ reset: table });
  const wr = (r, v) => c.transfer(Uint8Array.of(r >> 8, r, v >> 8, v), 0), rd = (r) => { const b = c.transfer(Uint8Array.of(0x80 | r >> 8, r), 2); return b[0] << 8 | b[1]; };
  ok(rd(0) === 0x40 && rd(200) === 0x40c8 && rd(767) === 0x42ff, 'a register not written reads its reset value');
  ok(throwsAs(() => rd(768), Wm8946Error, /0x300, which the reset table does not have/), 'R768, past the table, is refused until it is written');
  wr(768, 9);
  ok(rd(768) === 9, 'and reads what was written then');
  wr(200, 7); wr(120, 8); wr(15, 0x1804);
  ok(rd(200) === 0x40c8 && rd(15) === 0x400f && rd(120) === 8, `a write of R15 puts the table back but for the PLLs' registers, and keeps no value: ${[200, 15, 120].map(rd).map(hx)}`);
  ok(throwsAs(() => rd(768), Wm8946Error), 'what R768 holds after a reset is not known');
  wr(114, 1); wr(152, 1); wr(113, 1); wr(153, 1); wr(127, 0);
  ok([120, 114, 152, 127].every((r) => rd(r) === 0x4000 + r) && rd(113) === 1 && rd(153) === 1, 'a write of R127 puts back R114 to R152 alone');
  wr(1, 0x1ff);
  ok(rd(1) === 0x51ff, `R1's ID bits stay over a write: ${hx(rd(1))}`);
  const mute = () => [rd(5) & 8, rd(49) & 0x10].map((v) => (v ? 1 : 0)).join('');
  const seen = [mute()];
  wr(5, 0x10); seen.push(mute()); wr(49, 0xd7); seen.push(mute()); wr(49, 0xc4); seen.push(mute()); wr(5, 0x18); seen.push(mute());
  ok(seen.join() === '11,00,11,00,11' && rd(49) === 0xd4 && rd(5) === 0x18, `the mute is one bit in R5 and R49: ${seen}, R49 ${hx(rd(49))}`);
  const lv = (name) => c.level[name].map(hx).join('/');
  const steps = [lv('dac')];
  wr(10, 0x90); steps.push(lv('dac')); wr(11, 0x191); steps.push(lv('dac')); wr(11, 0x20); steps.push(lv('dac')); wr(10, 0x130); steps.push(lv('dac'));
  ok(steps.join(' ') === '0x40/0x40 0x40/0x40 0x90/0x191 0x90/0x191 0x130/0x20', `a volume counts from its pair's update bit: ${steps.join(' ')}`);
  wr(40, 0x74); wr(41, 0x75);
  const before = lv('speaker'); wr(49, 0xd3); const held = lv('speaker'); wr(49, 0xd7);
  ok(before === '0x40/0x40' && held === before && lv('speaker') === '0x74/0x75', `the speaker's also from R49 bit 2: ${lv('speaker')}`);
  const n0 = c.sequences; wr(87, 0x20); wr(90, 0x12); wr(90, 0x92);
  ok(n0 === 0 && c.sequences === 1, 'a start of the write sequencer is counted');
  const plain = new Wm8946();
  ok(throwsAs(() => plain.transfer(Uint8Array.of(0x80, 5), 2), Wm8946Error, /not written/) && throwsAs(() => new Wm8946({ reset: table.slice(1) }), Wm8946Error), 'without a table a register not written is refused, and so is a table of another length');
  return { bad, checks };
}

// The speaker's equaliser (src/lab/codecfx.mjs; docs/hle-gaps/4.5.md 4.5.10): the words of made bands, by the design
// below, in a chip whose speaker plays: the level of a tone behind it. What is known of each band without its filter: a
// peak has its gain at its centre and none at 0 and at half the rate, a shelf its gain at its end, half of it at its
// corner (as a factor, a quarter turn apart), none at the other end; bands together add their dB
function equaliserUnits({ ok, near, make, SPEAKER, HEADPHONE, slot }) {
  const q = (v, n) => Math.round(v * 2 ** n) & 0xffff, tan = (hz, rate) => Math.tan(Math.PI * hz / rate);
  // a band's words: {hz, wide} (a peak) or {hz}, the product N shared out over its two words as the driver's are not
  const shelf = (hz, rate, high) => { const t = tan(hz, rate), a = (1 - t) / (1 + t), n = high ? (1 + a) / 2 : (1 - a) / 2; return [q(a, 12), 0x500, q(n / 1.25, 15)]; };
  const peak = (hz, wide, rate) => { const t = tan(wide, rate), k = (1 - t) / (1 + t); return [q(Math.cos(2 * Math.PI * hz / rate) * (1 + k), 12), q(-k, 12), 0x800, q((1 - k) / 4, 15)]; };
  const bands = (rate) => [...shelf(200, rate, false), ...peak(6000, 3000, rate), ...peak(900, 300, rate), ...peak(2500, 700, rate), ...shelf(9000, rate, true)];
  const words = (rate, [a, b, c, d, e]) => [(a + 12) << 11 | (b + 12) << 6 | (c + 12) << 1, (d + 12) << 11 | (e + 12) << 6, ...bands(rate)];
  const put = (x, on, w, from = 336) => { x.wr([335, on], ...w.map((v, i) => [from + i, v])); return x; };
  const play = (rate, w, on = 1, list = [...SPEAKER, [49, 0xc4]]) => { const x = put(make(), on, w); x.wr([10, 0xc0], [11, 0x1c0], [40, 0x79], [41, 0x179], [71, 0x1ff], ...list, [5, 0x10]); x.clock.t = 1e9; x.stage.forget(1e9); x.rate = rate; return x; };
  // the level behind the path of a tone 6 dB under full scale, in dB against it, once it has settled
  const level = (x, hz, sides = 1) => {
    const n = x.rate / 2, b = new Uint8Array(4 * n), v = new Int16Array(b.buffer);
    for (let i = 0; i < n; i++) v[2 * i] = v[2 * i + 1] = Math.round(16000 * Math.sin(2 * Math.PI * hz * i / x.rate));
    x.stage.end = null;
    const out = x.stage.apply({ t_ns: x.clock.t, rate: x.rate, channels: 2, width: 2, bytes: b });
    let s = 0, c = 0;
    const from = n / 2, m = n / 2;
    for (let i = 0; i < m; i++) { const w = 2 * Math.PI * hz * i / x.rate, y = out[2 * (from + i) + sides - 1]; s += y * Math.sin(w); c += y * Math.cos(w); }
    return 20 * Math.log10(Math.hypot(s, c) * 2 / m / 16000);
  };
  for (const rate of [48000, 96000]) {
    const one = (k, db) => play(rate, words(rate, [0, 0, 0, 0, 0].map((v, i) => (i === k ? db : v)))), half = (db) => 20 * Math.log10(Math.hypot((1 + 10 ** (db / 20)) / 2, (10 ** (db / 20) - 1) / 2));
    // the low shelf's gain at hz, a first-order one: (g + jr) / (1 + jr) with r the frequency over the corner's, both
    // warped
    const low = (db, hz, r = tan(hz, rate) / tan(200, rate)) => 20 * Math.log10(Math.hypot(10 ** (db / 20), r) / Math.hypot(1, r));
    for (const [k, db, points] of [[0, -12, [[20, low(-12, 20), 0.1], [200, half(-12), 0.1], [12000, 0, 0.05]]], [1, -8, [[6000, -8, 0.05], [100, 0, 0.05]]], [2, 6, [[900, 6, 0.05], [20000, 0, 0.05]]], [3, -3, [[2500, -3, 0.05], [100, 0, 0.05]]],
      [4, -5, [[100, 0, 0.05], [9000, half(-5), 0.1], [rate / 2 - 1000, -5, rate === 48000 ? 0.05 : 0.2]]]]) {
      const x = one(k, db), got = points.map(([hz]) => level(x, hz));
      ok(got.every((v, i) => near(v, points[i][1], points[i][2])), `the equaliser at ${rate / 1000} kHz, band ${k + 1} at ${db} dB: ${points.map(([hz, want], i) => `${hz} Hz ${got[i].toFixed(3)} (${want.toFixed(3)})`).join(', ')}`);
    }
    const all = [-12, -8, 6, -3, -5], x = play(rate, words(rate, all)), hz = [50, 1000, 1600, 6300, 15000], got = hz.map((f) => level(x, f)), sum = hz.map((f) => all.reduce((a, db, k) => a + level(one(k, db), f), 0));
    ok(got.every((v, i) => near(v, sum[i], 0.05)), `the five together add up at ${hz} Hz: ${got.map((v) => v.toFixed(2))} (${sum.map((v) => v.toFixed(2))})`);
  }
  // what leaves the sound as it is, sample for sample: R335 bit 0 off, every gain 0 dB, the headphone
  const w = words(48000, [-12, -8, 6, -3, -5]), t = (x) => { const s = slot(1e9, 9000, -20000); for (let i = 0; i < s.bytes.length; i++) s.bytes[i] = (i * 73 + 11) & 255; return x.stage.apply(s); };
  const same = (a, b) => a.every((v, i) => v === b[i]), plain = t(play(48000, w, 0));
  ok(!same(t(play(48000, w)), plain) && same(t(play(48000, words(48000, [0, 0, 0, 0, 0]))), plain), 'with every gain at 0 dB the samples are those without it; the control, with the gains, are not');
  const phones = [...HEADPHONE, [57, 0]];
  ok(same(t(play(48000, w, 1, phones)), t(play(48000, w, 0, phones))), 'the headphone\'s are the same with it');
  // the state runs on over slots and over a volume's change, and a gap starts it anew
  const cut = (x, at, gap = 0) => { const s = t0(), a = x.stage.apply({ ...s, bytes: s.bytes.slice(0, 4 * at) }), b = x.stage.apply({ ...s, t_ns: s.t_ns + at * 1e9 / 48000 + gap, bytes: s.bytes.slice(4 * at) }); return Int16Array.of(...a, ...b); };
  const t0 = () => { const s = slot(1e9, 0, 0); for (let i = 0; i < s.bytes.length; i++) s.bytes[i] = (i * 73 + 11) & 255; return s; };
  ok(same(cut(play(48000, w), 100), t(play(48000, w))) && !same(cut(play(48000, w), 100, 1e8), t(play(48000, w))), 'two slots in a row are one sound to it, two with a gap are not');
  // R335 bits 2 and 1: the right DAC with the left one's bands, or its own
  const right = play(48000, w, 1, [[51, 0x04], [57, 0], [26, 0x19b], [49, 0xc4]]);
  const own = level(right, 6300, 2); put(right, 5, [w[0], w[1]], 356); const shared = level(right, 6300, 2);
  ok(near(own, 0, 0.01) && near(shared, level(right, 6300, 1), 0.01) && shared < -5, `the right DAC has its own words, and the left one's bands with R335 bit 2: ${own}, ${shared}`);
  const odd = play(48000, [25 << 11 | 12 << 6 | 12 << 1, ...w.slice(1)]);
  let said = null; try { t(odd); } catch (e) { said = e.message; }
  ok(/band 1 has the gain code 25/.test(said ?? ''), `a gain code the data sheet reserves is refused: ${said}`);
  // the public part's reset values (the data sheet's register map, R338 on): N is what the forms need, A and B give the
  // frequencies of its Table 52
  const RESET = [[0x0fca, 0x0400, 0x00d8, 100], [0x1eb5, 0xf145, 0x0b75, 0x01c5, 300], [0x1c58, 0xf373, 0x0a54, 0x0558, 875], [0x168e, 0xf829, 0x07ad, 0x1103, 2400], [0x0564, 0x0559, 0x4000, 6900]];
  const f = RESET.map((r, i) => {
    const a = r[0] / 4096, n = r.at(-3) / 1024 * r.at(-2) / 32768, k = i % 4 ? -(r[1] << 16 >> 16) / 4096 : a;
    return { hz: (i % 4 ? Math.acos(a / (1 + k)) : 2 * Math.atan((1 - a) / (1 + a))) * 24000 / Math.PI, n: n / (i === 4 ? (1 + a) / 2 : (1 - k) / 2) };
  });
  ok(f.every(({ hz, n }, i) => Math.abs(hz / RESET[i].at(-1) - 1) < 0.06 && Math.abs(n - 1) < 0.02), `the data sheet's own words fit the forms: ${f.map(({ hz, n }) => `${hz.toFixed(0)} Hz N ${n.toFixed(4)}`).join(', ')}`);
}

// The speaker's DRC (--speaker-drc on; src/lab/codecfx.mjs, A-WM8946-4) on words made here: the knee at -30 dB in and
// -6 dB out, half the slope above it, attack 2.9 ms and decay 46.5 ms for 6 dB
function drcUnits({ ok, near, make, SPEAKER, HEADPHONE }) {
  const words = ({ on = 3, above = 1, below = 0, top = 3, low = 3, up = 5, down = 5, from = 40, to = 8 } = {}) => [on, down << 9 | up << 5 | low << 2 | top, above << 3 | below, from << 5 | to, 0];
  // a chip whose speaker plays at 0 dB, its stage with the DRC (drc) or as it is by default
  const play = (w, drc = true, list = [...SPEAKER, [49, 0xc4]]) => {
    const x = make();
    x.wr([10, 0xc0], [11, 0x1c0], [40, 0x79], [41, 0x179], [71, 0x1ff], ...list, [5, 0x10], ...w.slice(1).map((v, i) => [277 + i, v]), [276, w[0]]);
    x.stage = new OutputStage(x.c, () => x.clock.t, () => 48000, drc);
    return x;
  };
  // tones of [seconds, dB below full scale] one behind the other through the stage: their samples per piece
  const run = (x, ...tones) => tones.map(([s, db], k) => {
    const n = s * 48000, b = new Uint8Array(4 * n), v = new Int16Array(b.buffer), t0 = tones.slice(0, k).reduce((a, [q]) => a + q, 0);
    for (let i = 0; i < n; i++) v[2 * i] = v[2 * i + 1] = Math.round(32767 * 10 ** (db / 20) * Math.sin(2 * Math.PI * i / 48));
    const out = x.stage.apply({ t_ns: 1e9 * (1 + t0), rate: 48000, channels: 2, width: 2, bytes: b });
    return Float64Array.from({ length: n }, (_, i) => out[2 * i]);
  });
  // the peak of the period of 1 ms that ends at ms (from the end with a negative one), in dB below full scale
  const at = (y, ms) => { const e = ms < 0 ? y.length : ms * 48; return 20 * Math.log10(Math.max(...y.subarray(e - 48, e).map(Math.abs)) / 32768); };
  // the curve: 24 dB more below the knee, half the slope above it, at most the largest gain, at least the smallest
  for (const [what, w, db, want] of [['below the knee', words(), -40, -16], ['above it', words(), -26, -4], ['with the largest gain at 12 dB', words({ top: 0 }), -40, -28],
    ['with no slope above the knee', words({ above: 5 }), -10, -6], ['with the smallest gain at -12 dB', words({ above: 5, to: 28, low: 1 }), 0, -12], ['with half the slope below the knee', words({ below: 1 }), -50, -16]]) {
    const y = at(run(play(w), [0.6, db])[0], -1);
    ok(near(y, want, 0.1), `the DRC ${what}: a tone at ${db} dB comes out at ${y.toFixed(2)} (${want})`);
  }
  // its time: from -40 to -10 dB and back with no slope above the knee, the gain goes from +24 to +4 dB and up again
  const x = play(words({ above: 5 })), [, loud, quiet] = run(x, [0.5, -40], [0.5, -10], [0.5, -40]);
  // 20 dB up at 46.5 ms for 6 dB are 155 ms, begun once the level has fallen
  const mid = [80, 130].map((ms) => at(quiet, ms) + 40), rate = (mid[1] - mid[0]) / 50 * 46.5;
  ok(near(at(loud, -1), -6, 0.1) && near(rate, 6, 0.1) && near(at(quiet, -1), -16, 0.1), `the gain comes back 6 dB in 46.5 ms: ${rate.toFixed(3)} dB (at 80 and 130 ms ${mid.map((v) => v.toFixed(2))}), to ${at(quiet, -1).toFixed(2)}`);
  // down, with the knee at -21 dB out: from +9 dB to -11, by code 9 (46.4 ms for 6 dB) and by code 1 (181 us)
  const [slow, fast] = [9, 1].map((down) => run(play(words({ above: 5, to: 28, down })), [0.5, -40], [0.5, -10])[1]), fall = (at(slow, 20) - at(slow, 60)) / 40 * 46.4;
  ok(near(fall, 6, 0.1) && near(at(fast, 20), -20.4, 0.3) && [slow, fast].every((y) => near(at(y, -1), -21, 0.1)), `the attack's code sets how fast it goes down: ${fall.toFixed(3)} dB in 46.4 ms, with code 1 at ${at(fast, 20).toFixed(2)} after 20 ms`);
  // where it does nothing: off by default, R276's enable clear, a recording's (bit 1 clear), the headphone
  const plain = run(play([0, 0, 0, 0, 0]), [0.1, -40])[0], same = (y) => y.every((v, i) => v === plain[i]);
  ok(near(at(plain, -1), -40, 0.1), 'control, a chip with the DRC off gives the tone as it is');
  for (const [what, z] of [['without --speaker-drc on', play(words(), false)], ['with R276 bit 0 clear', play(words({ on: 2 }))], ['of a recording (R276 bit 1 clear, bits 3 and 5 on)', play(words({ on: 0x29 }))]]) {
    ok(same(run(z, [0.1, -40])[0]) && z.stage.speaker.leveled === 0, `the DRC ${what} changes nothing`);
  }
  const phones = [...HEADPHONE, [57, 0]], h = [words(), [0, 0, 0, 0, 0]].map((w) => run(play(w, true, phones), [0.1, -40])[0]);
  ok(h[0].every((v, i) => v === h[1][i]) && h[0].some((v) => v !== 0), 'nor the headphone');
  for (const [what, w, want] of [['anti-clip', words({ on: 7 }), /anti-clip is on/], ['quick release', words({ on: 11 }), /quick release is on/], ['the second knee', words({ on: 0x13 }), /second knee is on/], ['the detector', words({ on: 0x23 }), /signal detector is on/],
    ['the noise gate', words({ on: 0x83 }), /noise gate is on/], ['a slope', words({ above: 6 }), /slope above the knee has the code 6/], ['the attack 0', words({ down: 0 }), /attack has the code 0/], ['a knee', words({ from: 61 }), /knee has the codes 61/]]) {
    ok(throwsAs(() => run(play(w), [0.01, -40]), Unported, want), `the DRC with ${what} is refused by name`);
  }
}

export function soundGainUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const near = (a, b, d = 1e-9) => a !== null && b !== null && Math.abs(a - b) <= d;
  ok(digitalDb(0) === null && digitalDb(1) === -71.625 && digitalDb(0x1c0) === 0 && digitalDb(0xff) === 23.625, 'the digital volumes: 0 mute, 0.375 dB a code, 0xc0 0 dB');
  ok(outputPgaDb(0x2f) === null && outputPgaDb(0x30) === -68 && outputPgaDb(0x35) === -68 && outputPgaDb(0x36) === -67 && outputPgaDb(0x179) === 0 && outputPgaDb(0x7f) === 6, 'the output PGAs: mute below 0x30, -68 dB to 0x35, then 1 dB a code, 0x79 0 dB');
  ok(inputPgaDb(0) === -23.25 && inputPgaDb(0x1f) === 0 && inputPgaDb(0x13f) === 24, 'the input PGAs: 0.75 dB a code, 0x1f 0 dB');
  // a chip at power-on, and the writes of the firmware's playback lists (docs/hle-gaps/4.5.md 4.5.9)
  const table = new Uint16Array(SOUND_IC_REGS);
  table[5] = 0x18; table[6] = 8; table[49] = 0x10; table[10] = table[11] = 0xc0; table[71] = 0x1ff;
  const make = () => {
    const c = new Wm8946({ reset: table }), clock = { t: 0 };
    return { c, clock, stage: new OutputStage(c, () => clock.t), wr: (...w) => { for (const [r, v] of w) c.transfer(Uint8Array.of(r >> 8, r, v >> 8, v), 0); } };
  };
  const SPEAKER = [[51, 0x44], [57, 0x200], [26, 0x113], [49, 0xd7]], HEADPHONE = [[26, 0x1e3], [26, 0x1e0], [69, 0xff], [2, 0x179], [3, 0x179]];
  const speaker = (dac, pga) => { const x = make(); x.wr([10, dac], [11, 0x100 | dac], [40, pga], [41, 0x100 | pga], ...SPEAKER, [49, 0xc4], [5, 0x10]); return x; };
  const headphone = (dac, r71) => { const x = make(); x.wr([10, dac], [11, 0x100 | dac], [71, r71], [57, 0x200], ...HEADPHONE, [5, 0x10]); return x; };
  const quiet = outputGain(make().c);
  ok(quiet.path === null && quiet.left === null && quiet.right === null && quiet.muted, `nothing is on at power-on: ${JSON.stringify(quiet)}`);
  // a sound memo on the speaker, levels 2 to 10: the DACs' code, the PGA's, the whole gain without the class D boost
  for (const [dac, pga, db] of [[0x90, 0x71, -26], [0x9c, 0x72, -20.5], [0xa8, 0x74, -14], [0xb4, 0x74, -9.5], [0xc0, 0x75, -4], [0xc0, 0x7e, 5]]) {
    const g = outputGain(speaker(dac, pga).c);
    ok(g.path === 'speaker' && g.mono && !g.muted && near(g.left, db) && near(g.right, db), `the speaker at ${hx(dac)} and ${hx(pga)}: ${db} dB, mono: ${JSON.stringify(g)}`);
  }
  for (const [dac, r71, db] of [[0x6c, 0x1b0, -32.5], [0x90, 0x1b0, -19], [0xc0, 0x1b0, -1], [0xb0, 0, -13]]) {
    const g = outputGain(headphone(dac, r71).c);
    ok(g.path === 'headphone' && !g.mono && !g.muted && near(g.left, db) && near(g.right, db), `the headphone at ${hx(dac)} and ${hx(r71)}: ${db} dB, stereo though R57 has the mono mix: ${JSON.stringify(g)}`);
  }
  const lvl0 = outputGain(speaker(0, 0x74).c), pga0 = outputGain(speaker(0xc0, 0).c);
  ok(lvl0.left === null && lvl0.right === null && pga0.left === null, 'a level of 0, the DACs\' or the PGA\'s, is silence');
  const partly = headphone(0xc0, 0x1b0); partly.wr([69, 0x77]);
  ok(outputGain(partly.c).path === null, 'a headphone stage short of its last enable is off');
  const uneven = headphone(0xc0, 0x1b0); uneven.wr([71, 0x190], [10, 0xb0], [11, 0x1c0]);
  ok(near(outputGain(uneven.c).left, -7) && near(outputGain(uneven.c).right, -5), `each side has its own gains: ${JSON.stringify(outputGain(uneven.c))}`);
  // slots: 192 frames of 48 kHz are 4 ms
  const slot = (t_ns, L, R, n = 192) => ({ t_ns, rate: 48000, channels: 2, width: 2, bytes: new Uint8Array(Int16Array.from({ length: 2 * n }, (_, i) => (i & 1 ? R : L)).buffer) });
  const settle = (x) => { x.clock.t = 1e9; x.stage.forget(1e9); return x; };
  const h = settle(headphone(0xc0, 0x1ff)), same = h.stage.apply(slot(1e9, 12345, -32768));
  ok(same.every((v, i) => v === (i & 1 ? -32768 : 12345)), 'at 0 dB the samples are unchanged');
  const sp = settle(speaker(0xc0, 0x79)).stage.apply(slot(1e9, 10000, -4000));
  ok(sp.every((v) => v === 3000), `the speaker plays the average of the two sides: ${sp.slice(0, 2)}`);
  const loud = settle(speaker(0xc0, 0x7e)).stage.apply(slot(1e9, 30000, 30000));
  ok(loud.every((v) => v === 32767), 'a PGA above 0 dB clips at full scale');
  const b24 = settle(headphone(0xc0, 0x1ff)).stage.apply({ t_ns: 1e9, rate: 96000, channels: 2, width: 3, bytes: Uint8Array.of(0x00, 0x34, 0x12, 0x00, 0x00, 0x80) });
  ok(b24.join() === '4660,-32768', `24-bit samples go out as 16: ${b24}`);
  // a volume in the middle of a slot
  h.clock.t = 1.1e9 + 2e6; h.wr([10, 0xb0], [11, 0x1b0]);
  const mid = h.stage.apply(slot(1.1e9, 10000, 10000)), low = Math.round(10000 * 10 ** (-6 / 20));
  ok(mid[2 * 95] === 10000 && mid[2 * 96] === low && mid[2 * 96 + 1] === low, `a volume counts from the sample of its write's time: ${[95, 96].map((i) => mid[2 * i])}`);
  // the mute: a ramp of 0.375 dB steps, two samples each, to silence within 10.7 ms, and back
  const run = (x, t, frames, v = 32767) => { const o = x.stage.apply(slot(t, v, v, frames)); return Int16Array.from({ length: frames }, (_, i) => o[2 * i]); };
  h.clock.t = 2e9; h.stage.forget(2e9); h.wr([10, 0xc0], [11, 0x1c0]); h.clock.t = 2.001e9; h.wr([5, 0x18]);
  const down = run(h, 2e9, 600), end = down.findIndex((v) => v === 0);
  ok(down.slice(0, 48).every((v) => v === 32767) && down.every((v, i) => !i || v <= down[i - 1]) && end === 48 + 2 * 0xc0 && down.slice(end).every((v) => v === 0) && down[48 + 32] === Math.round(32767 * 10 ** (-6 / 20)),
    `the mute ramps to silence in ${end - 48} samples, 6 dB in 32`);
  ok(run(h, 2.5e9, 192).every((v) => v === 0) && h.stage.status().muted, 'and a muted port is silent');
  h.clock.t = 3e9; h.stage.forget(3e9); h.wr([5, 0x10]);
  const up = run(h, 3e9, 600);
  ok(up[0] === 0 && up.every((v, i) => !i || v >= up[i - 1]) && up.findIndex((v) => v === 32767) === 2 * 0xc0, 'the way back is as long');
  h.clock.t = 4e9; h.stage.forget(4e9); h.wr([6, 4], [5, 0x18]);
  const slow = run(h, 4e9, 32 * 0xc0 + 10);
  ok(slow.findIndex((v) => v === 0) === 32 * 0xc0, 'R6 bit 2 makes it 16 times as long');
  h.clock.t = 5e9; h.stage.forget(5e9); h.wr([5, 0]);
  const hard = run(h, 5e9, 10); h.clock.t = 5.1e9; h.wr([5, 8]);
  ok(hard.every((v) => v === 32767) && run(h, 5.1e9, 10).every((v) => v === 0), 'without the ramps\' bits the mute is at once, both ways');
  h.stage.forget(6e9);
  ok(h.stage.changes.length === 1, 'changes no slot needs are dropped');
  equaliserUnits({ ok, near, make, SPEAKER, HEADPHONE, slot });
  drcUnits({ ok, near, make, SPEAKER, HEADPHONE });
  // the input: the built-in microphone's recording list at the levels -10, 0 and +10
  const REC = (code) => [[37, 0x14], [38, 0x14], [32, 0x145], [33, 0x145], [0, code], [1, 0x100 | code], [31, 3], [21, 0x1cd], [22, 0x1cd], [25, 0xfe]];
  const rec = (code, ...more) => { const x = make(); x.wr(...REC(code), ...more); return x.c; };
  for (const [code, db] of [[0x0d, -30], [0x35, 0], [0x3f, 7.5]]) {
    const g = micGain(rec(code)), all = inputGain(rec(code)).sides;
    ok(g.every((v) => near(v, db)) && all.every((v) => near(v, db + 21.375)), `the microphone at ${hx(code)}: ${all} dB in all, ${db} from level 0: ${g}`);
  }
  for (const [what, ...w] of [['the PGA muted', [0, 0xb5]], ['the PGA\'s power off', [25, 0xde]], ['the ADC\'s off', [25, 0xf6]], ['the mixer off', [31, 1]], ['the ADC volume 0', [21, 0]]]) {
    const g = micGain(rec(0x35, ...w, [1, 0x135], [22, 0x1cd]));
    ok(g[0] === null && near(g[1], 0), `${what}: that side is silent: ${g}`);
  }
  // the jack's list (IN3, no boost, the ADC at 0 dB) at the levels -10, -1, 0 and +10: the PGA's code and the pin
  // (A-SOUNDIN-1)
  const JACK = [[37, 0x12], [38, 0x12], [21, 0x1c0], [22, 0x1c0]], jack = (code, ...more) => rec(code, ...JACK, ...more);
  const levels = [[19, 1, -30], [55, 1, -3], [39, 0, 0], [49, 0, 7.5]];
  for (const [code, pin, db] of levels) {
    const g = micGain(jack(code), pin);
    ok(g?.every((v) => near(v, db)), `the jack at ${hx(code)}, its pin ${pin}: ${db} dB from its level 0: ${g}`);
  }
  const flat = levels.map(([code]) => micGain(jack(code), 0)[0]);
  ok(flat[1] > flat[2], `control, with the pin left out level -1 would be louder than level 0: ${flat}`);
  ok(micGain(jack(39)) === null && near(micGain(jack(39, [0, 0xa7], [1, 0x127]), 0)[1], 0) && micGain(jack(39, [0, 0xa7], [1, 0x127]), 0)[0] === null, 'the jack with its pin not known has no gain; a muted side is silent there too');
  ok(micGain(rec(0x35, [37, 0], [38, 0]), 1) === null && micGain(rec(0x35, [37, 0x12]), 1) === null, 'on another input, or pins that differ by side, the gain is not known');
  ok(micGain(rec(0x35), 1).every((v) => near(v, 0)), "the jack's pin changes nothing on the built-in microphone");
  const recorded = (gain, level, chip) => {
    const b = new Uint8Array(4 * 4800), src = new SoundIn({ tone: 1000, level }, () => gain);
    src.fill(b, 0, { rate: 48000, channels: 2, bytes: 2 }, chip);
    const v = new Int16Array(b.buffer), top = (c) => v.reduce((a, x, i) => ((i & 1) === c ? Math.max(a, Math.abs(x)) : a), 0);
    return { l: top(0), r: top(1), ungained: src.ungained };
  };
  const at = (db) => Math.round(32767 * 10 ** (db / 20)), p = recorded([-30, null], -12), q = recorded([7.5, 0], [-6, -12]), none = recorded(null, -12);
  ok(Math.abs(p.l - at(-42)) <= 1 && p.r === 0 && p.ungained === 0 && q.l === 32768 && Math.abs(q.r - at(-12)) <= 1, `a tone is recorded with it, a muted side as silence, clipped at full scale: ${JSON.stringify([p, q])}`);
  ok(Math.abs(none.l - at(-12)) <= 1 && none.ungained === 1, `where it is not known the level stands, counted: ${JSON.stringify(none)}`);
  const beside = recorded([null, null], -12, false);
  ok(Math.abs(beside.l - at(-12)) <= 1 && beside.ungained === 0, `a recording the port does not hear has the level as it is: ${JSON.stringify(beside)}`);
  return { bad, checks };
}

export async function soundIcSession() {
  const { loadImage, loadBlock, loadNand, createHash, scpuEnv } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CodecLink } = await import('../src/lab/wm8946.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { KCB2 } = await import('../src/lab/cpu2.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  // core 2's stops of the test's, set with the link's own, before the power-on list
  const named = [], ends = [], serve = CodecLink.prototype.serve_cpu2;
  CodecLink.prototype.serve_cpu2 = function (cpu2) {
    serve.call(this, cpu2);
    cpu2.add_stops([[runtime(NAME_CORE[MODEL]), 'test core', (api) => { named.push([api.R[0] & 0xff, api.R[1] & 0xff]); return 'step'; }],
      [runtime(LIST_END[MODEL]), 'test end', (api) => { ends.push(api.read(api.u32(KCB2 + 28), 1)[0]); return 'step'; }]]);
  };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, ...scpuEnv(), wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, audio: 'on' }, env);
  try { pl.open_session(); } finally { CodecLink.prototype.serve_cpu2 = serve; }
  const s = pl.session, lab = s.lab, sim = lab.sim, codec = s.audio_hw.codec, chip = codec.chip;
  const read = (reg) => {
    const at = lab.alloc(new Uint8Array(4).fill(0xee), 16), n = chip.reads;
    s.begin('99-soundic read');
    const rc = lab.call(READ_REG[MODEL], { d0: reg, a0: at }, null, null, 2000000).d0 & 0xffff;
    s.settle('soundic read'); s.end('soundic read', 'debug', [], []);
    const b = sim.read(at, 4);
    return { rc, value: b[0] | b[1] << 8, rest: b[2] === 0xee && b[3] === 0xee, reads: chip.reads - n };
  };
  try {
    // the shadow, before anything else runs
    const f = soundIcReset(lab.image), apart = [], table = soundIcResetValues(lab.image, f);
    for (let r = 0; r < SOUND_IC_REGS; r++) {
      const b = sim.read(f.shadow + 2 * r, 2), v = b[0] | b[1] << 8;
      if (chip.regs.get(r) !== v) apart.push([r, chip.regs.get(r), v]);
    }
    const moved = [...table.keys()].filter((r) => chip.regs.get(r) !== table[r]).length;
    ok(chip.writes > 1000 && moved > 20 && apart.length === 0, `after the power-on list (${chip.writes} writes, ${moved} registers off the table) the chip has the driver's shadow; register, chip, shadow: ${apart.map((x) => x.map(hx).join(' ')).join(', ')}`);
    ok(chip.sequences === 2 && pl.stand_ins_in_use().includes('A-WM8946-2'), `the power-on list starts the write sequencer twice, A-WM8946-2 is listed: ${chip.sequences}`);
    // the list's frames: core 2 named while they are sent, core 0 after; each end's callback on core 2, in an interrupt
    const cores = named.map(([, c]) => c);
    ok(codec.transfers2 > 1000 && codec.ended.cpu2 === codec.transfers2 && codec.ended.cpu0 === codec.transfers - codec.transfers2 && ends.length === codec.transfers2 && ends.every((n) => n > 0),
      `the list's ${codec.transfers2} frames all end on core 2, their callbacks in its interrupt context: ${JSON.stringify(codec.ended)}, ${ends.length} callbacks, ${ends.filter((n) => !n).length} outside an interrupt`);
    ok(cores.length > 1 && cores.every((c, i) => c === (i % 2 ? 0 : 2)) && cores.length % 2 === 0 && !codec.ends_on_cpu2(), `the channel's interrupt is named to core 2 and back to core 0, by turns: ${cores.join()}`);
    const e0 = { ...codec.ended }, t0 = codec.transfers, id = read(15);
    ok(codec.transfers > t0 && codec.ended.cpu2 === e0.cpu2 && codec.ended.cpu0 - e0.cpu0 === codec.transfers - t0 && ends.length === e0.cpu2 && codec.ended.cpu0 > e0.cpu0, `a later frame ends on CPU 0: ${JSON.stringify(codec.ended)}`);
    ok(id.rc === 0 && id.value === CHIP_ID, `R15 reads the chip's ID through the driver: ${hx(id.value)}`);
    const want = (reg) => chip.regs.get(reg);
    for (const reg of [0x05, 0x0a, 0x0b, 0x28]) {
      const r = read(reg);
      ok(r.rc === 0 && r.reads === 1 && r.rest && want(reg) > 0 && r.value === want(reg), `the driver's read of register 0x${reg.toString(16)} gives the chip's value 0x${want(reg)?.toString(16)}: ${JSON.stringify(r)}`);
    }
    // the control: the receive buffer (the descriptor's +8) with the data first
    let armed = true;
    lab.observe(A(RX_CALLBACK), (l, r) => {
      if (!armed) return;
      const buf = sim.u32((r.a0 >>> 0) + 8), b = sim.read(buf, 4).slice();
      sim.write(buf, Uint8Array.of(b[2], b[3], 0, 0));
    }, 'obs-soundic-rx');
    const r = read(0x0b);
    armed = false;
    ok(r.rc === 0 && r.reads === 1 && r.value === 0 && read(0x0b).value === want(0x0b), `control, the data at the buffer's start: the read gives 0x${r.value.toString(16)}, not the value`);
    ok(pl.phase === 'running', `the session runs on: ${pl.phase} ${pl.error?.message ?? ''}`);
  } catch (e) { checks++; bad.push(`${MODEL}: ${e.message.slice(0, 600)}`); }
  pl.close_session();
  return { bad, checks };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const show = (name, r) => {
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    if (r.bad.length) process.exitCode = 1;
  };
  if (process.argv.includes('--units')) { show('the sound IC, units', soundIcUnits()); show('its gains, units', soundGainUnits()); }
  else show(`the sound IC (${MODEL})`, await soundIcSession());
}
