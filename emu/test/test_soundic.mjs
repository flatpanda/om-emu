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
import { SOUND_IC_REGS, soundIcReset, soundIcResetValues } from '../src/fw/facts-audio.mjs';
import { Wm8946, Wm8946Error } from '../src/lab/wm8946.mjs';
import { OutputStage, digitalDb, inputGain, inputPgaDb, micGain, outputGain, outputPgaDb } from '../src/lab/codecgain.mjs';
import { SoundIn } from '../src/lab/soundin.mjs';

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
  ok(micGain(rec(0x35, [37, 0x12], [38, 0x12])) === null && micGain(rec(0x35, [37, 0], [38, 0])) === null, 'on another input the gain is not known');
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
