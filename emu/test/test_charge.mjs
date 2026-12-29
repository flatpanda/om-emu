// The charge of the bodies whose main CPU does it (src/lab/charge.mjs, src/fw/facts-power.mjs chargeProgram;
// docs/hle-gaps/4.7.md 4.7.77):
//   chargeFacts   (every body's main block that is there) the program's places by rule on E137, E140, E142, E144 and E148;
//                 E143's image, whose sub-CPU charges, is refused, and E144's with its supply's pin test changed
//   chargeSession (E144, E148; the body of OM_EMU_MODEL) the firmware's power task steps its program: a pack at 1 percent
//                 is charged through both phases to full with 400 mA, with 800 on a dedicated charger; a thermistor out of
//                 49..142 is the temperature's state and back in it charges again, and at 50 it does
//                 not start; no pack, a ratio of 180 or more, is the state waiting, and 179 the temperature's; the
//                 pack's pin at 0 is the error; without the supply the state stays none. Controls: without the run word
//                 no step and no state; a pack whose current does not fall is never full
//   refusals      (any other body) no charger in the lab
//   node emu/test/test_charge.mjs [facts,session,refusals]     (exit 1 on a failure)
import fs from 'node:fs';
import path from 'node:path';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
const J = JSON.stringify, hex = (x) => `0x${(x >>> 0).toString(16)}`;

// a body's main code block in unpacked/, or null
function mainBlock(model) {
  const dir = new URL(`../../unpacked/${model}/`, import.meta.url).pathname;
  let f;
  try { f = fs.readdirSync(dir).find((x) => x.startsWith(`OLY_E_${model.slice(1)}_`) && x.endsWith('.OE.0100.bin')); } catch { return null; }
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
}
// switch, step, run word, supply's and pack's pins (D)
const PLACES = {
  E137: ['0x5003dcc0', '0x5003db1f', '0xa263baf2', 209, 176], E140: ['0x500409ec', '0x500407dd', '0xa2715d1e', 169, 168],
  E142: ['0x50040b5c', '0x5004094d', '0xa2715d1e', 169, 168], E144: ['0x50040f45', '0x50040cec', '0xa267a06a', 209, 176],
  E148: ['0x500411c5', '0x50040eab', '0xa26c85f6', 209, 176],
};
export async function chargeFacts() {
  const t = tester(), { ok } = t, skipped = [];
  const { chargeProgram } = await import('../src/fw/facts-power.mjs');
  for (const [m, want] of Object.entries(PLACES)) {
    const img = mainBlock(m);
    if (!img) { skipped.push(`${m}: no main block`); continue; }
    let f;
    try { f = chargeProgram(img); } catch (e) { ok(false, `${m}: ${e.message}`); continue; }
    const got = [hex(f.enable), hex(f.step), hex(f.run), f.pins.supply, f.pins.pack];
    ok(J(got) === J(want), `${m}: ${J(got)}, want ${J(want)}`);
    if (m !== 'E144') continue;
    const x = img.slice();
    const k = x.findIndex((b, o) => b === 0x2c && x[o + 1] === 209 && x[o + 2] === 0 && x[o + 3] === 0xdd && x[o - 2] === 0xc9);
    ok(k > 0 && k < 0x60000, `${m}: the supply's pin test is found: ${hex(k)}`);
    x[k] = 0xcb;
    ok(/supply's pin, want one/.test(thrown(() => chargeProgram(x)) ?? ''), `${m}, control: the test changed is refused: ${thrown(() => chargeProgram(x))}`);
  }
  const e143 = mainBlock('E143');
  if (e143) ok(/chargeProgram: 0 /.test(thrown(() => chargeProgram(e143)) ?? ''), `E143 has no such program: ${thrown(() => chargeProgram(e143))}`);
  else skipped.push('E143: no main block');
  return { checks: t.checks, bad: t.bad, skipped };
}

const open = async () => {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', out: null, say: () => {} });
  s.step('wait:4000');
  return { s, MODEL, session: s.player.session };
};
// waits second by second until the charge's state is `want` or `most` seconds are over -> the states passed
const until = (s, c, want, most) => {
  const seen = [];
  for (let k = 0; k < most; k++) {
    const r = s.step('wait:1000');
    if (!r.ok) { seen.push(r.error); break; }
    const now = c.state();
    if (now !== seen.at(-1)) seen.push(now);
    if (now === want) break;
  }
  return seen;
};
export async function chargeSession() {
  const t = tester(), { ok } = t;
  const { Charge, DEDICATED } = await import('../src/lab/charge.mjs');
  const STAND_INS = ['H-CHARGE', 'S-CHARGEPACK', 'A-PACKRATIO-1', 'A-CHARGEPACK-1'], used = (s) => s.player.stand_ins_in_use();
  {
    const { s, MODEL, session } = await open();
    ok(!STAND_INS.some((x) => used(s).includes(x)), `${MODEL}: a session without the charge names none of its stand-ins`);
    const c = new Charge(session, { percent: 1, speed: 80 });
    // control: the run word 0 (as the lab's boot leaves it): the switch alone starts nothing
    ok(session.lab.sim.read(c.f.run, 1)[0] === 0, `${MODEL}: the boot leaves the run word at 0`);
    c.install(); session.lab.sim.write(c.f.run, Uint8Array.of(0));
    ok(J(until(s, c, 'charging', 5)) === J(['none']) && !c.charger.regs.has(0x14), `${MODEL}, control: no step without the run word: ${J(c.status())}`);
    session.lab.sim.write(c.f.run, Uint8Array.of(1));
    ok(STAND_INS.every((x) => used(s).includes(x)), `${MODEL}: a session with the charge names its stand-ins: ${J(used(s))}`);
    const a = until(s, c, 'charging', 5), first = c.half(c.f.place + 2);
    ok(a.at(-1) === 'charging' && first === 5, `${MODEL}: 1 percent: ${J(a)}, the charger set up (${first})`);
    s.step('wait:4000');
    ok(c.now() < 10 && c.half(c.f.place + 2) === 6, `${MODEL}: the first phase while bit 4 of 0x3a is set: ${J(c.status())}, ${c.half(c.f.place + 2)}`);
    c.now(); c.speed = 400; s.step('wait:8000');
    ok(c.reg(0x3e) !== 0 && c.reg(0x14) === 400 && c.half(c.f.place + 2) === 7, `${MODEL}: 400 mA, the second phase from 10 percent: ${J(c.status())}, ${c.half(c.f.place + 2)}`);
    const log = J(c.charger.log);
    ok(log.includes('["read",58,16]') && log.includes('["read",58,0]') && log.includes('["read",133,64]'), `${MODEL}: it read both status words: ${J([...new Set(c.charger.log.filter(([o, r]) => o === 'read' && [0x3a, 0x85].includes(r)).map(J))])}`);
    const b = until(s, c, 'full', 60);
    ok(J(b) === J(['charging', 'full']) && c.now() > 95, `${MODEL}: charged to full: ${J(b)}, ${J(c.status())}`);
    ok(log !== J(c.charger.log) && c.charger.log.some(([o, r, w]) => o === 'read' && r === 0x85 && w < 4), `${MODEL}: full on a current below 4`);
    s.close();
  }
  {
    const { s, MODEL, session } = await open();
    const c = new Charge(session, { percent: 50, source: DEDICATED });
    c.install();
    const states = [until(s, c, 'charging', 10).at(-1)];
    ok(c.reg(0x14) === 800 && c.reg(0x3f) === 1360, `${MODEL}: 800 of 1360 mA on a dedicated charger: ${J(c.status())}`);
    c.ratio = 49; s.step('wait:5000'); states.push(c.state());
    c.ratio = 48; states.push(until(s, c, 'temperature', 15).at(-1));
    c.ratio = 100; states.push(until(s, c, 'charging', 15).at(-1));
    c.ratio = 142; s.step('wait:5000'); states.push(c.state());
    c.ratio = 143; states.push(until(s, c, 'temperature', 15).at(-1));
    c.ratio = 100; states.push(until(s, c, 'charging', 15).at(-1));
    ok(J(states) === J(['charging', 'charging', 'temperature', 'charging', 'charging', 'temperature', 'charging']), `${MODEL}: the thermistor at 49 and 142, at 48 and 143, and back each time: ${J(states)}`);
    // (control: the pack whose current stays is at 100 percent and not full)
    c.percent = 100; const word = c.status_word.bind(c);
    c.status_word = (r) => (r === 0x85 ? 64 : word(r));
    ok(J(until(s, c, 'full', 15)) === J(['charging']), `${MODEL}, control: not full while the current stays: ${J(c.status())}`);
    c.pack_well = false; const e = until(s, c, 'error', 15);
    ok(e.at(-1) === 'error', `${MODEL}: the pack's pin at 0: ${J(e)}`);
    s.close();
  }
  // (the byte the program's own division gives is the ratio asked for)
  for (const [what, set, want] of [['no pack, ratio 180', (c) => { c.ratio = 180; }, ['none', 'waiting']], ['control, ratio 179', (c) => { c.ratio = 179; }, ['none', 'temperature']],
    ['too cold to start, ratio 50', (c) => { c.ratio = 50; }, ['none', 'temperature']],
    ['no supply', (c) => { c.supply = false; }, ['none']]]) {
    const { s, MODEL, session } = await open();
    const c = new Charge(session, { percent: 50 });
    set(c); c.install();
    const seen = until(s, c, 'charging', 8);
    ok(J(seen) === J(want) && !c.reg(0x3e), `${MODEL}: ${what} does not charge: ${J(seen)}, want ${J(want)}`);
    s.close();
  }
  return { checks: t.checks, bad: t.bad, skipped: [] };
}
export async function refusals() {
  const t = tester(), { ok } = t;
  const { Charge, chargeRefusal } = await import('../src/lab/charge.mjs');
  ok(/charger is not in the lab/.test(chargeRefusal() ?? '') && /H-CHARGE: /.test(thrown(() => new Charge({})) ?? ''), `refused: ${chargeRefusal()}`);
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const parts = [['facts', chargeFacts], ['session', chargeSession], ['refusals', refusals]], has = ['E144', 'E148'].includes(process.env.OM_EMU_MODEL);
  const asked = process.argv[2]?.split(',') ?? ['facts', has ? 'session' : 'refusals'];
  if (asked.some((n) => !parts.some(([p]) => p === n))) { console.log(`parts: ${parts.map(([n]) => n)}`); process.exit(2); }
  let bad = 0;
  for (const [name, fn] of parts) {
    if (!asked.includes(name)) continue;
    const r = await fn();
    console.log(`the main CPU's charge, ${name}: ${r.checks - r.bad.length}/${r.checks}${r.skipped.length ? `, ${r.skipped.length} SKIPPED` : ''}`);
    [...r.bad, ...r.skipped.map((l) => `SKIPPED ${l}`)].forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
