// The A/D converter and the A/D driver's init (src/dev/adc.mjs; src/lab/play.mjs H-ADINIT; src/fw/facts.mjs adDriver;
// docs/hle-gaps/4.7.md 4.7.20):
//   adcUnits    (no firmware) the device on the lab clock with a recording controller, driven through its register
//               handlers in the order E143's driver writes them for a request of 2 samples (0x5004cf16, the handler
//               0x5004d09c and its 0x5004d0d3, the stop 0x5004cfc0): +0x38 ready (A-ADC-1); the start with the control
//               word 0x7102 (channel 7, mode 2) samples every SAMPLE_NS (A-ADC-2), latching the lab's value into
//               +0x58 and setting +0x14, the IRQ high only with +0x10 (A-ADC-3); +0x14 written 1 clears it; +0x04
//               written 0 stops the conversions; channels 8 (+0x70) and 9 (+0x74) likewise. UNKNOWN, a bus error
//               counted: a mode-0 start, a channel the lab gives no value, a channel >= 10, a control word while
//               converting, +0x00's and +0x08's reads, the unmapped gap +0x5c..+0x6c and other unused offsets, a
//               halfword, a debugger access
//   adcFacts    (firmware: E143's image) the rule finds E143's init, its configuration records, table, count and IRQ
//               (AD_E143); control: an image whose init has another byte where the table's load is finds none
//   adcSession  a play session's start (E143) with H-ADINIT (the default; here with the mutant no-uiinstart, which
//               leaves UI_IN's start stage and its polls out, test_uiinstart.mjs) and with the mutant no-adinit (the path
//               before): with it the table holds 6 channels, UI_IN's channel open (0x5014ce00) completes through the
//               converter (2 samples of converter channel 7, UI_IN's value 1 << P's position) and logs no 0x28001511;
//               without it the table is empty, the converter idle and the open logs 0x28001511; the same screen, frame
//               and lab time both ways; the stand-ins H-ADINIT and A-ADC-1..5 only with it. Then with
//               OM_POWER_LATER=on and the sub-CPU's own firmware: the power manager's temperature read (channel 4,
//               converter channel 1) completes through the converter (5 samples per read); no reference channel
//               (E143's reference read asks for channel 13, not in its table; 4.7.36)
//   adcSessionE147 (E147, OM_EMU_MODEL=E147; docs/hle-gaps/4.7.md 4.7.25) its start with H-ADINIT (the default since
//               4.7.25; here with no-uiinstart, as adcSession) and with no-adinit: with it the table holds E147's 8 channels, UI_IN's open (0x50158038) opens
//               channels 12..15 through the converter (2 samples each of converter channels 6, 7, 5 and 8, none of
//               any other) and logs no 0x28001511 (four without it); each completion stores its group's image
//               (0x629b1cc8[i]): the eight keys of group 2 released (0), the mode dial at P, the still / movie switch
//               at its idle third position and the creative dial at its second (1 << position); without it the four
//               stay 0; the same screen, frame and lab time both ways. Control, that the values follow the lab's
//               controls and not a constant: a start with the down key held (group 2's position 1) and the creative
//               dial at position 3 stores 2 and 8 there. The value rule on made-up images (A-ADC-5): a held key's
//               interval midpoint, the range above the last bound with none held, none for two held, a bit past the
//               group's entries, a falling table or no table yet
//   adcPowerE147 (E147; docs/hle-gaps/4.7.md 4.7.36, 4.7.45) a start with OM_POWER_LATER=on and S-SCPUDEV: the first
//               later init's source check reads channels 4 and 2 (converter channels 1 and 0) through the converter, 5
//               samples per read, S-PACKTEMP's 2048 and S-BATTERY's 4095; the second's battery check sends 0x11 {0, 0, 0, 0}, S-SCPUDEV
//               answers it as E147's sub-CPU image does (4.7.45: the poll's 57 bytes, then the MN's 0x14 {0, 1, 0, 1,
//               0}), both inits end with PWR_MAIN waiting and no errlog, and the start reaches the shooting screen
//               with the frame and lab time of the start without the opt-in; channel 1 (its reader 0x5004333c on id
//               1 of the table at 0x500ff4c8, which the start does not send) and the reference channel 16 are not
//               read. Control: with no-adinit no sample, the same end and frames
//   adcReferenceE147 (E147; 4.7.36) the reference channel 16 (A-ADC-6): no sample and A-ADC-6 not listed after a start;
//               PER_CCD_TEMP_MAIN's reference read 0x5005161b called natively samples converter channel 2 five times,
//               stores the mean 2048 and leaves the reading as it was, and A-ADC-6 is listed. Control: the channel at
//               2148 and 2000 moves the reading by -100 and +48 (the firmware's correction)
//   node emu/test/test_adc.mjs [units|facts|session|e147|e147power|e147ref, or a comma-separated list]
import { Clock } from '../src/dev/timer.mjs';
import { Adc, SAMPLE_NS } from '../src/dev/adc.mjs';
import { BUS } from '../src/core/mem.mjs';
import { partNamed } from './testrun.mjs';

const IRQ = 319, P_E143 = 8, DIAL_CONV = 7, TEMP_CONV = 1;
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

// a device at base (each its own: the regions stay in the page table of the process until a machine is made)
function rig(base, values) {
  const lines = new Map(), driven = new Set(), errs = [];
  const intc = { drive: (irq) => driven.add(irq), setLine: (irq, level) => lines.set(irq, level) };
  const clock = new Clock(), a = new Adc({ stderr: (l) => errs.push(l) }, clock, intc, { base, irq: IRQ });
  a.values = values;
  const w = (off, v) => { try { a.write(off, v, 4, false); return 'ok'; } catch (e) { if (e === BUS) return 'BUS'; throw e; } };
  const r = (off, size = 4, dbg = false) => { try { return a.read(off, size, dbg); } catch (e) { if (e === BUS) return 'BUS'; throw e; } };
  return { a, clock, lines, driven, errs, w, r, line: () => lines.get(IRQ) === true };
}

export function adcUnits() {
  const t = tester(), { ok } = t;
  {
    const x = rig(0x8F100000, (k) => (k === DIAL_CONV ? 0xab5 : null));
    ok(x.driven.has(IRQ), 'the device drives IRQ 319');
    // 0x5004cf16: the divider, the ready wait, +0x14 1, +0x10 1, the control word, +0x04 1
    const start = [x.w(0x08, 4), x.r(0x38), x.w(0x14, 1), x.w(0x10, 1), x.w(0x00, 0x7102), x.w(0x04, 1)];
    ok(start.join(' ') === 'ok 1 ok ok ok ok' && x.a.channel === DIAL_CONV && x.a.next === SAMPLE_NS, `the start: ${start.join(' ')}, channel ${x.a.channel}, next ${x.a.next}`);
    x.clock.advance(SAMPLE_NS - 1, false);
    ok(x.r(0x14) === 0 && !x.line(), `before a sample: status ${x.r(0x14)}, line ${x.line()}`);
    x.clock.advance(SAMPLE_NS, false);
    ok(x.r(0x14) === 1 && x.line() && x.r(0x58) === 0xab5, `the first sample: status ${x.r(0x14)}, line ${x.line()}, +0x58 ${h8(x.r(0x58))}`);
    x.w(0x10, 0);
    ok(!x.line() && x.r(0x14) === 1, `the enable off: line ${x.line()}, the status ${x.r(0x14)} kept (A-ADC-3)`);
    x.w(0x10, 1);
    ok(x.line(), 'the enable on again with the status set: the line is high');
    // the handler: +0x34, +0x1c read 0, +0x14 set; +0x10 0, +0x14 1, the data word, then +0x14 1, +0x10 1 (one owed)
    const isr = [x.r(0x34), x.r(0x1c), x.r(0x14), x.w(0x10, 0), x.w(0x14, 1)];
    ok(isr.join(' ') === '0 0 1 ok ok' && !x.line() && x.r(0x14) === 0, `the handler's reads and writes: ${isr.join(' ')}, line ${x.line()}`);
    x.w(0x14, 1); x.w(0x10, 1);
    x.clock.advance(2 * SAMPLE_NS, false);
    ok(x.a.samples[DIAL_CONV] === 2 && x.line(), `the second sample: ${x.a.samples[DIAL_CONV]} samples, line ${x.line()}`);
    x.w(0x14, 1); x.w(0x10, 0);
    x.clock.advance(3 * SAMPLE_NS, false);
    ok(x.r(0x14) === 1 && x.a.samples[DIAL_CONV] === 3 && !x.line(), `a sample with the enable off: status ${x.r(0x14)}, ${x.a.samples[DIAL_CONV]} samples, line ${x.line()}`);
    // the last: +0x10 0, +0x14 1, then the stop 0x5004cfc0: +0x04 bit 0 cleared and read back 0, +0x10 0, +0x14 1, +0x00 0
    x.w(0x10, 0); x.w(0x14, 1);
    const stop = [x.r(0x28), x.r(0x04), x.w(0x04, 0), x.r(0x04), x.w(0x10, 0), x.w(0x14, 1), x.w(0x00, 0)];
    x.clock.advance(10 * SAMPLE_NS, false);
    ok(stop.join(' ') === '0 1 ok 0 ok ok ok' && x.a.channel === null && x.a.samples[DIAL_CONV] === 3 && !x.line(), `the stop: ${stop.join(' ')}; ${x.a.samples[DIAL_CONV]} samples after it`);
    ok(x.a.errors.length === 0 && x.errs.length === 0, `no UNKNOWN on the driver's path: ${x.errs.join('; ')}`);
  }
  {
    // channels 8 (+0x70) and 9 (+0x74) from the D jump table 0x601186ac (0x5004d270), plus negative controls for the
    // unmapped gap 0x5c..0x6c and channel 10 (even with a lab value provided)
    const x = rig(0x8F120000, (k) => (k === 8 ? 0x8a5 : k === 9 ? 0x9b6 : k === 10 ? 0xac7 : null));
    const start8 = [x.w(0x08, 4), x.r(0x38), x.w(0x14, 1), x.w(0x10, 1), x.w(0x00, 0x8102), x.w(0x04, 1)];
    x.clock.advance(SAMPLE_NS, false);
    const d8 = x.r(0x70);
    x.w(0x10, 0); x.w(0x14, 1); x.w(0x04, 0); x.w(0x00, 0);
    ok(start8.join(' ') === 'ok 1 ok ok ok ok' && d8 === 0x8a5 && x.a.data[8] === 0x8a5 && x.a.samples[8] === 1,
      `channel 8 (+0x70): start ${start8.join(' ')}, +0x70 ${h8(d8)}, data[8] ${h8(x.a.data[8])}, samples[8] ${x.a.samples[8]}`);
    const start9 = [x.w(0x14, 1), x.w(0x10, 1), x.w(0x00, 0x9102), x.w(0x04, 1)];
    x.clock.advance(2 * SAMPLE_NS, false);
    const d9 = x.r(0x74);
    x.w(0x10, 0); x.w(0x14, 1); x.w(0x04, 0); x.w(0x00, 0);
    ok(start9.join(' ') === 'ok ok ok ok' && d9 === 0x9b6 && x.a.data[9] === 0x9b6 && x.a.samples[9] === 1 && x.a.errors.length === 0,
      `channel 9 (+0x74): start ${start9.join(' ')}, +0x74 ${h8(d9)}, data[9] ${h8(x.a.data[9])}, samples[9] ${x.a.samples[9]}, errors ${x.a.errors.length}`);
    const gap = [0x5c, 0x60, 0x64, 0x68].map((off) => [off, x.r(off)]);
    const ch10 = (x.w(0x00, 0xa102), x.w(0x04, 1));
    ok(gap.every(([, s]) => s === 'BUS') && x.r(0x6c) === 0 && ch10 === 'BUS' && x.a.errors.length === gap.length + 1,
      `gap 0x5c..0x68 (+0x6c, the scan's matches, 0) and channel 10 refused: ${gap.map(([o, s]) => `+0x${o.toString(16)} ${s}`).join(', ')}, ch10 ${ch10}, errors ${x.a.errors.length}`);
  }
  {
    const x = rig(0x8F110000, (k) => (k === DIAL_CONV ? 0xab5 : null)), e0 = x.a.errors.length;
    const refused = [['a mode-0 start', (x.w(0x00, 0x7100), x.w(0x04, 1))], ['a channel with no value', (x.w(0x00, 0x1102), x.w(0x04, 1))],
      ['channel 10', (x.w(0x00, 0xa102), x.w(0x04, 1))], ['+0x00 read', x.r(0x00)], ['+0x08 read', x.r(0x08)], ['+0x60 written without its enable bit', x.w(0x60, 1)],
      ['+0x2c read', x.r(0x2c)], ['a halfword', x.r(0x14, 2)], ['a debugger read', x.r(0x38, 4, true)], ['+0x14 written 2', x.w(0x14, 2)]];
    x.w(0x00, 0x7102); x.w(0x04, 1);
    refused.push(['a control word while converting', x.w(0x00, 0x1102)]);
    ok(refused.every(([, s]) => s === 'BUS') && x.a.errors.length === e0 + refused.length - 1, `UNKNOWN accesses: ${refused.map(([k, s]) => `${k} ${s}`).join(', ')}; ${x.a.errors.length - e0} errors (the debugger read uncounted)`);
  }
  return t;
}

export async function adcFacts() {
  const t = tester(), { ok } = t;
  const { ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  if (!ON_LAB_MODEL) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { adDriver, AD_E143 } = await import('../src/fw/facts.mjs');
  const image = loadImage(), f = adDriver(image);
  ok(JSON.stringify(f) === JSON.stringify(AD_E143), `the rule reads ${JSON.stringify(f)}, AD_E143 ${JSON.stringify(AD_E143)}`);
  const bad = new Uint8Array(image), at = 0x5004D3E9 - 0x50000000;
  ok(bad[at] === 0xF8 && bad[at + 1] === 0x01, `the table's load at ${h8(0x5004D3E9)}`);
  bad[at + 1] = 0x02;
  ok(adDriver(bad) === undefined, 'control: with another byte in the table\'s load the rule finds no init');
  return t;
}

async function start(mutant, later, extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash, loadScpuImage } = await import('../checks/lib/env.mjs');
  const { ScpuM4 } = await import('../src/lab/scpum4.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    // (the start with H-ADINIT against no-adinit's, the same lab time: without the IO expanders' tasks, which no-adinit
    // cannot run and whose init holds the start 17 ms, play.mjs ioexpTaskOn)
    ...(later ? { scpu: 'native', scpuImage: loadScpuImage(), ScpuM4 } : { ioexp_task: 'off' }) };
  const was = process.env.OM_POWER_LATER;
  process.env.OM_POWER_LATER = later ? 'on' : 'off';
  try {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant, ...extra }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim;
    pl.publish_status?.();
    const r = { ad: s.ad_init ?? null, count: sim.read(0xA32BFF14, 1)[0], adc: sim.m.devices.adc.info(), uiin: sim.u32(0x62988784),
      uiin4: [0, 1, 2, 3].map((i) => sim.u32(0x629B1CC8 + 4 * i)),
      errlog: lab.kernel.errors.map(([c]) => c).filter((c) => c === 0x28001511).length, used: pl.stand_ins_in_use(),
      at: { gui: pl.status_doc?.gui_name ?? null, frame: pl.frame?.[3] ?? null, ns: lab.lab_time() }, later: s.power_manager?.later ?? null };
    pl.close_session();
    return r;
  } finally {
    if (was === undefined) delete process.env.OM_POWER_LATER; else process.env.OM_POWER_LATER = was;
  }
}

export async function adcSession() {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') return t;
  // (the A/D init and UI_IN's open alone: the mutant no-uiinstart leaves UI_IN's start stage and its polls out, which
  // sample the channel every 12 ms from the bring-up on; test_uiinstart.mjs, docs/hle-gaps/4.7.md 4.7.30)
  const n = await start('no-uiinstart', false), o = await start('no-adinit', false);
  ok(n.ad !== null && n.count === 6 && n.ad.channels.some(([c, k]) => c === 12 && k === DIAL_CONV) && n.ad.channels.some(([c, k]) => c === 4 && k === TEMP_CONV),
    `H-ADINIT: ${n.count} channels ${JSON.stringify(n.ad?.channels)}`);
  ok(n.adc.samples[DIAL_CONV] === 2 && n.adc.channel === null && n.adc.errors === 0 && n.uiin === 1 << P_E143 && n.errlog === 0,
    `UI_IN's channel open through the converter: ${n.adc.samples[DIAL_CONV]} samples, UI_IN's value ${h8(n.uiin)}, ${n.errlog} x 0x28001511`);
  ok(o.ad === null && o.count === 0 && o.adc.samples.every((x) => x === 0) && o.uiin === 0 && o.errlog === 1,
    `control (no-adinit): ${o.count} channels, ${o.adc.samples.reduce((a, b) => a + b)} samples, UI_IN's value ${h8(o.uiin)}, ${o.errlog} x 0x28001511`);
  ok(JSON.stringify(n.at) === JSON.stringify(o.at) && n.at.frame !== null, `the same start: ${JSON.stringify(n.at)} with, ${JSON.stringify(o.at)} without`);
  const adc = ['H-ADINIT', 'A-ADC-1', 'A-ADC-2', 'A-ADC-3', 'S-PACKTEMP', 'A-PACKTEMP-1', 'A-ADC-5'];
  ok(adc.every((x) => n.used.includes(x)) && !o.used.some((x) => adc.includes(x)), `the stand-ins: ${n.used.filter((x) => /ADC|ADINIT/.test(x))} with, ${o.used.filter((x) => /ADC|ADINIT/.test(x))} without`);
  // PER_CCD_TEMP_MAIN's reference read asks E143 for channel 13 (0x5004fdd3), which its table does not hold: no
  // reference channel, no A-ADC-6 (4.7.36)
  ok(!MODEL_INFO.ad_reference && !n.ad?.channels.some(([c]) => c === 13) && !n.used.includes('A-ADC-6'), `no reference channel on E143: ${JSON.stringify(MODEL_INFO.ad_reference)}`);
  if (MODEL_INFO.scpu_lle) {
    const p = await start(null, true);
    ok(p.later?.length === 2 && p.adc.samples[TEMP_CONV] >= 5 && p.adc.samples[TEMP_CONV] % 5 === 0 && p.adc.errors === 0 && p.at.gui === n.at.gui,
      `OM_POWER_LATER=on: the temperature reads through the converter: ${p.adc.samples[TEMP_CONV]} samples of converter channel ${TEMP_CONV}, inits ${JSON.stringify(p.later?.map((x) => x.init))}, GUI ${p.at.gui}`);
  }
  return t;
}

// E147's table (D: FACTS.E147.adc's record, read after the init) and UI_IN's four channels [channel, converter
// channel, group] (src/fw/models.mjs uiin_init ad)
const E147_TABLE = [[1, 3, 5], [2, 0, 5], [4, 1, 5], [12, 6, 5], [13, 7, 5], [14, 5, 5], [15, 8, 5], [16, 2, 5]];
const E147_UIIN = [[12, 6, 2], [13, 7, 3], [14, 5, 4], [15, 8, 5]];
export async function adcSessionE147() {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E147') return t;
  const { MODE_DIAL, SWITCH_IDLE_POSITION, PlaySession } = await import('../src/lab/play.mjs');
  // (the mutant no-uiinstart: the open's completions alone, as adcSession; with UI_IN's start stage the polls go on
  // sampling and write the completions' words after the start, test_uiinstart.mjs)
  const n = await start('no-uiinstart', false), o = await start('no-adinit', false), c = await start('no-uiinstart', false, { held: ['down'], creative_dial: 3 });
  const p = MODE_DIAL.names.findIndex((x) => x.name === 'P'), sm = MODEL_INFO.switch_idle?.[0x1909];
  const { FACTS } = await import('../src/fw/ports.mjs');
  ok(p >= 0 && sm === 2 && FACTS.E147?.adc?.count === 0xA32BFF14, `E147: P at mode dial position ${p}, the still / movie switch's idle position ${sm}, the count word ${FACTS.E147?.adc?.count}`);
  ok(JSON.stringify(n.ad?.channels) === JSON.stringify(E147_TABLE) && n.count === E147_TABLE.length,
    `H-ADINIT on E147: ${n.count} channels ${JSON.stringify(n.ad?.channels)}`);
  ok(JSON.stringify(MODEL_INFO.uiin_init.ad.map(([ch, , g]) => [ch, E147_TABLE.find(([x]) => x === ch)?.[1], g])) === JSON.stringify(E147_UIIN),
    `UI_IN's channels: ${JSON.stringify(MODEL_INFO.uiin_init.ad)}`);
  const conv = E147_UIIN.map(([, k]) => k), want = [0, 1 << p, 1 << sm, 1 << SWITCH_IDLE_POSITION];
  ok(n.adc.samples.every((x, k) => x === (conv.includes(k) ? 2 : 0)) && n.adc.channel === null && n.adc.errors === 0 && n.errlog === 0,
    `UI_IN's four channels through the converter: samples ${JSON.stringify(n.adc.samples)}, ${n.adc.errors} UNKNOWN, ${n.errlog} x 0x28001511`);
  ok(JSON.stringify(n.uiin4) === JSON.stringify(want), `the four completions' images ${JSON.stringify(n.uiin4)}, want ${JSON.stringify(want)}`);
  // (the completions run without a sample too since the eye sensor's poll brings the deferred calls up: the value 0,
  // whose place in each group is the first)
  ok(o.ad === null && o.count === 0 && o.adc.samples.every((x) => x === 0) && o.uiin4.every((x) => x === 1) && o.errlog === 4,
    `control (no-adinit): ${o.count} channels, ${o.adc.samples.reduce((a, b) => a + b)} samples, images ${JSON.stringify(o.uiin4)}, ${o.errlog} x 0x28001511`);
  ok(JSON.stringify(n.at) === JSON.stringify(o.at) && n.at.frame !== null, `the same start: ${JSON.stringify(n.at)} with, ${JSON.stringify(o.at)} without`);
  const adc = ['H-ADINIT', 'A-ADC-1', 'A-ADC-2', 'A-ADC-3', 'S-PACKTEMP', 'A-PACKTEMP-1', 'A-ADC-5'];
  ok(adc.every((x) => n.used.includes(x)) && !o.used.some((x) => adc.includes(x)), `the stand-ins: ${n.used.filter((x) => /ADC|ADINIT/.test(x))} with, ${o.used.filter((x) => /ADC|ADINIT/.test(x))} without`);
  ok(JSON.stringify(c.uiin4) === JSON.stringify([2, 1 << p, 1 << sm, 8]) && c.errlog === 0,
    `control: down held and the creative dial at 3: images ${JSON.stringify(c.uiin4)}, want ${JSON.stringify([2, 1 << p, 1 << sm, 8])}`);
  // the rule on made-up images and tables (group 2's eight entries, E147's key ladder table)
  const T = 0x1000, ladder = [0, 0x7a, 0x17a, 0x2b7, 0x428, 0x5ce, 0x78e, 0x8fb, 0xd08];
  const value = (img, table = ladder, word = 0x100) => PlaySession.prototype.ad_uiin_value.call({
    lab: { sim: { u32: (a) => (a === word ? (table ? T : 0) : a >= T && a < T + 4 * table.length ? table[(a - T) / 4] : 0) } }, images: { 2: Uint8Array.from(img) } }, [12, word, 2]);
  const got = [value([0]), value([1]), value([0x80]), value([0x03]), value([0], null), value([1], [0, 0x7a, 0x50, 0x2b7, 0x428, 0x5ce, 0x78e, 0x8fb, 0xd08]),
    value([0, 1])];
  ok(JSON.stringify(got) === JSON.stringify([(0xd08 + T) >>> 1, 0x3d, (0x8fb + 0xd08) >>> 1, null, null, null, null]),
    `the value rule: released, key 0, key 7, two keys, no table, a falling table, a bit past the group's entries: ${JSON.stringify(got)}`);
  return t;
}

// E147's power manager through the converter (docs/hle-gaps/4.7.md 4.7.36): a start with OM_POWER_LATER=on and
// S-SCPUDEV, with H-ADINIT and with the mutant no-adinit; the converter is taken from the session's bring-up, which a
// stop at the battery check's 0x11 closes. Converter channels by E147's table: 0 (channel 2, BODY VBAT AD), 1
// (channel 4, BODY TEMP AD), 3 (channel 1), 2 (channel 16, the reference)
const E147_VBAT_CONV = 0, E147_TEMP_CONV = 1, E147_CH1_CONV = 3, E147_REF_CONV = 2, AD_READ_SAMPLES = 5;
const E147_SETTLED_NS = 4000e6;
async function laterE147(mutant, later = 'on') {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { PlaySession } = await import('../src/lab/play.mjs');
  // (the pack silent, as E147's image answers on the lab board: test_pwrlater.mjs has S-BATTERY's)
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, battery: 'silent', wallClock: () => performance.now() / 1000 };
  const was = process.env.OM_POWER_LATER, play = PlaySession.prototype.play_bring_up;
  let adc = null;
  PlaySession.prototype.play_bring_up = function (...a) { adc = this.lab.sim.m.devices.adc; return play.apply(this, a); };
  process.env.OM_POWER_LATER = later;
  try {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    let error = null, later = null, end = null;
    try {
      pl.open_session();
      later = pl.session.power_manager?.later ?? null;
      // (the later inits take lab time of their own, so the two starts are compared at one lab time)
      while (pl.session.lab.lab_time() < E147_SETTLED_NS) pl.session.idle_slice(Math.min(E147_SETTLED_NS, pl.session.lab.lab_time() + 50e6));
      pl.publish_frame();
      end = { gui: pl.session.status().gui, frame: pl.frame?.[3] ?? null };
      pl.close_session();
    } catch (e) { error = e.message.split('\n')[0]; }
    return { error, later, end, adc: adc?.info() ?? null };
  } finally {
    PlaySession.prototype.play_bring_up = play;
    if (was === undefined) delete process.env.OM_POWER_LATER; else process.env.OM_POWER_LATER = was;
  }
}
export async function adcPowerE147() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E147') return t;
  const n = await laterE147(null), o = await laterE147('no-adinit'), c = await laterE147(null, 'off');
  ok(n.adc && n.error === null, `E147, OM_POWER_LATER=on: the start ${n.error ?? 'ran'}`);
  const s = n.adc?.samples ?? [];
  const reads = (k) => s[k] >= 2 * AD_READ_SAMPLES && s[k] % AD_READ_SAMPLES === 0;
  ok(reads(E147_TEMP_CONV) && reads(E147_VBAT_CONV) && n.adc.data[E147_TEMP_CONV] === 2048 && n.adc.data[E147_VBAT_CONV] === 4095 && n.adc.errors === 0,
    `the source check's reads of channels 4 and 2 through the converter, ${AD_READ_SAMPLES} samples each, S-PACKTEMP's 2048 and S-BATTERY's 4095: samples ${JSON.stringify(s)}, data ${JSON.stringify(n.adc?.data)}`);
  // the battery check past S-SCPUDEV (4.7.45): the second init's frames, the answer E147's image gives (X, its own
  // firmware: the same bytes), and the 0x14 the MN sends after it
  const frames = (r) => JSON.stringify((r.later ?? []).map((x) => x.frames.map((y) => `${y.cmd} ${y.data}${y.reply ? ` ${y.reply}` : ''}`)));
  const want = JSON.stringify([['0x14 0001000300'], ['0x11 00000000', `0x8f  3b11000000013301${'00'.repeat(51)}`, '0x14 0001000100']]);
  ok(frames(n) === want && n.later.every((x) => x.state === 4 && !x.errlog.length),
    `both later inits, PWR_MAIN waiting, no errlog; the 0x11 answered as E147's image answers it: ${frames(n)}`);
  ok(n.end?.gui === '0x0108' && c.error === null && JSON.stringify(n.end) === JSON.stringify(c.end) && !c.later?.length,
    `the start reaches the shooting screen as without the later inits: ${JSON.stringify(n.end)}, without ${JSON.stringify(c.end)}`);
  ok(s[E147_CH1_CONV] === 0 && s[E147_REF_CONV] === 0,
    `channel 1 (id 1 of 0x500ff4c8's table, not sent at the start) and the reference channel 16 are not read: ${s[E147_CH1_CONV]}, ${s[E147_REF_CONV]} samples`);
  ok(o.adc && o.adc.samples.every((x) => x === 0) && o.error === n.error && frames(o) === frames(n) && JSON.stringify(o.end) === JSON.stringify(n.end),
    `control (no-adinit): the reads take the 'no channel' path, no sample (${JSON.stringify(o.adc?.samples)}), the same end (${o.error ?? 'ran'}, ${JSON.stringify(o.end)}) and frames`);
  return t;
}

// E147's reference channel (src/fw/models.mjs ad_reference; A-ADC-6; docs/hle-gaps/4.7.md 4.7.36): in a default start
// nothing samples it and A-ADC-6 is not listed; the reference read 0x5005161b, called natively on PER_CCD_TEMP_MAIN's
// sensor-1 record (its +4, 0xa32bffb8: the records 0xa32bffac + 8 i, 0x50050d4d; the task is dormant), samples converter
// channel 2 five times, stores the mean at 0xa32c0010 and leaves the reading as it was; then A-ADC-6 is listed.
// Control, that the correction is the firmware's and the value the lab's: with the channel at 2148 and at 2000 the
// reading moves by -100 and +48
const E147_REF = { read: 0x5005161B, mean: 0xA32C0010, corrected: 0xA32C000E, record: 0xA32BFFB8 };
export async function adcReferenceE147() {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E147') return t;
  const { AD_REFERENCE_VALUE } = await import('../src/lab/play.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  ok(MODEL_INFO.ad_reference?.channel === 16 && MODEL_INFO.ad_reference.read === E147_REF.read && AD_REFERENCE_VALUE === 2048,
    `E147's reference channel ${JSON.stringify(MODEL_INFO.ad_reference)}, value ${AD_REFERENCE_VALUE}`);
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  try {
    const s = pl.session, lab = s.lab, sim = lab.sim, adc = sim.m.devices.adc;
    ok(s.ad_channels.get(E147_REF_CONV) === 16 && adc.samples[E147_REF_CONV] === 0 && !pl.stand_ins_in_use().includes('A-ADC-6') && s.ad_value(E147_REF_CONV) === 2048,
      `the start: channel 16 at converter channel ${E147_REF_CONV}, ${adc.samples[E147_REF_CONV]} samples, A-ADC-6 ${pl.stand_ins_in_use().includes('A-ADC-6') ? '' : 'not '}listed, value ${s.ad_value(E147_REF_CONV)}`);
    const h16 = (a) => sim.read(a, 2)[0] | (sim.read(a, 2)[1] << 8);
    const correct = (v, ref) => {
      const lab0 = adc.values;
      if (ref !== undefined) adc.values = (k) => (k === E147_REF_CONV ? ref : lab0(k));
      sim.write(E147_REF.record, Uint8Array.from([v & 0xff, v >> 8]));
      const e0 = lab.kernel.errors.length, n0 = adc.samples[E147_REF_CONV];
      try { lab.call(E147_REF.read, { a0: E147_REF.record }, null, null, 2000000); } finally { adc.values = lab0; }
      return { out: h16(E147_REF.record), mean: h16(E147_REF.mean), corrected: h16(E147_REF.corrected), samples: adc.samples[E147_REF_CONV] - n0, errlog: lab.kernel.errors.length - e0 };
    };
    const a = correct(0x700);
    ok(a.samples === AD_READ_SAMPLES && a.mean === 2048 && a.out === 0x700 && a.corrected === 0x700 && a.errlog === 0 && adc.errors.length === 0,
      `the reference read with A-ADC-6: ${JSON.stringify(a)}, ${adc.errors.length} UNKNOWN`);
    ok(pl.stand_ins_in_use().includes('A-ADC-6'), 'A-ADC-6 listed once the channel was sampled');
    const b = correct(0x700, 2148), c = correct(0x700, 2000);
    ok(b.mean === 2148 && b.out === 0x700 - 100 && c.mean === 2000 && c.out === 0x700 + 48,
      `control: the channel at 2148 and 2000 moves the reading by -100 and +48: ${JSON.stringify([b, c])}`);
  } finally { pl.close_session(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  const parts = [['units', adcUnits], ['facts', adcFacts], ['session', adcSession], ['e147', adcSessionE147],
    ['e147power', adcPowerE147], ['e147ref', adcReferenceE147]];
  partNamed(which.split(','), ['all', ...parts.map(([name]) => name)]);
  let failed = 0;
  for (const [name, fn] of parts) {
    if (which !== 'all' && !which.split(',').includes(name)) continue;
    const r = await fn();
    console.log(`the A/D converter, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
