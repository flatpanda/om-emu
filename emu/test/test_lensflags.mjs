// S-LENS's attach and valid flags in the body's own words (src/lab/camapp.mjs LENS_ATTACHED, LENS_VALID; src/fw/
// facts.mjs lensWords; docs/hle-gaps/4.4.md 4.4.8, 4.4.11):
//   lensflagsUnits    (firmware-free) the port tables of E118, E122, E120, E133 and E130, whose drivers keep a word per
//                     lens, place E143's attach byte 0xa32d4b9a and valid byte 0xa32d4b98 at lens 0's words, the
//                     facts' (lens.flags), and no hand override does
//   lensflagsSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118, E120 and E122, each in a process
//                     of its own; the addresses below are E118's), after the boot with S-LENS's 12-40: the connection
//                     word and the mount slot read 1 (lens 1's 0), the lens record getter 0x5012eefb(0) answers lens
//                     0's record (the word at 0xa1c00608), the slot state 0x5012a866 answers 1 (lens 0 alone), and
//                     E143's flag addresses are left as the boot has them. Negative control: after the firmware's own
//                     clear of lens 0's word (0x50126f88(0)) the getter answers null
//   node emu/test/test_lensflags.mjs [--units] [--session]          (OM_EMU_MODEL=E118, E120 or E122 for the session)
const J = JSON.stringify, H = (v) => (v === undefined ? 'none' : '0x' + v.toString(16));
const E143_VALID = 0xA32D4B98, E143_ATTACH = 0xA32D4B9A;
// lens 0's words by body (D: the record getter's first call and the slot state's opening), and the functions the
// session calls (D: the clear is the attach getter's third neighbour, E118 0x50126f64 / 0x50126f71 / 0x50126f88)
const WORDS = {
  E118: [0xA1C00364, 0x6182D0CC], E120: [0xA1BFFDB4, 0x6182D73C], E122: [0xA1C3FDEC, 0x6184D730],
  E130: [0xA2B2F408, 0x625DB924], E133: [0xA2AD8FD8, 0x625A4118],
};
const DRIVER = {
  E118: { record0: 0xA1C00608, getter: 0x5012EEFB, slots: 0x5012A866, clear1: 0x50126F88 },
  E120: { record0: 0xA1C0004C, getter: 0x5012C90A, slots: 0x50128C7F, clear1: 0x5012546F },
  E122: { record0: 0xA1C40090, getter: 0x5013FF91, slots: 0x5013B8FC, clear1: 0x50137FE5 },
};

export async function lensflagsUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS, FACTS } = await import('../src/fw/ports.mjs');
  for (const [code, want] of Object.entries(WORDS)) {
    const placed = [PORTS[code]?.[E143_ATTACH], PORTS[code]?.[E143_VALID]], f = FACTS[code]?.lens?.flags;
    ok(J(placed) === J(want) && f?.attach === want[0] && f.valid === want[1],
      `${code}'s port places 0xa32d4b9a at ${H(want[0])} and 0xa32d4b98 at ${H(want[1])}, its rule's: ${placed.map(H)}, ${J(f)}`);
  }
  const byHand = Object.entries(MODELS).filter(([, m]) => m.overrides?.['0xa32d4b9a']?.to || m.overrides?.['0xa32d4b98']?.to).map(([k]) => k);
  ok(byHand.length === 0, `no body places either flag by hand: ${byHand}`);
  return { checks, bad };
}

async function run([CONN, SLOT], { record0, getter, slots, clear1 }) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder, lens: 'stand-in' });
  const r = {};
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    idle(3000);
    const r16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    r.conn = [r16(CONN), r16(CONN + 2)];
    r.slot = [r16(SLOT), r16(SLOT + 2)];
    r.e143 = [lab.sim.read(E143_VALID, 1)[0], lab.sim.read(E143_ATTACH, 1)[0]];
    r.record0 = lab.sim.u32(record0) >>> 0;
    r.getter = lab.call(getter, { d0: 0 }, null, null, 200000).a0 >>> 0;
    r.slots = lab.call(slots, null, null, null, 200000).d0 >>> 0;
    r.slens = pl.stand_ins_in_use().includes('S-LENS');
    lab.call(clear1, { d0: 0 }, null, null, 200000);               // the firmware's own clear of lens 0's word
    r.cleared = { conn: r16(CONN), getter: lab.call(getter, { d0: 0 }, null, null, 200000).a0 >>> 0 };
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function lensflagsSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, A } = await import('../src/fw/model.mjs');
  if (!DRIVER[MODEL] || A(E143_ATTACH) !== WORDS[MODEL][0]) return { checks: 1, bad: [`${MODEL}: not one of ${Object.keys(DRIVER)}, or 0xa32d4b9a is not at its connection word`], notes };
  const d = DRIVER[MODEL], r = await run(WORDS[MODEL], d);
  ok(!r.error && r.slens && J(r.conn) === J([1, 0]) && J(r.slot) === J([1, 0]),
    `${MODEL}: S-LENS sets lens 0's connection word and mount slot, lens 1's stay 0: ${r.error ?? J(r)}`);
  ok(r.record0 !== 0 && r.getter === r.record0, `${MODEL}: the record getter ${H(d.getter)}(0) answers lens 0's record: ${J(r)}`);
  ok(r.slots === 1, `${MODEL}: ${H(d.slots)} answers 1, lens 0 alone: ${r.slots}`);
  ok(J(r.e143) === J([0, 0]), `${MODEL}: nothing written at E143's flag addresses: ${J(r.e143)}`);
  ok(r.cleared?.conn === 0 && r.cleared.getter === 0, `${MODEL}, the control: after ${H(d.clear1)}(0) the word is 0 and the getter null: ${J(r.cleared)}`);
  notes.push(`${MODEL}: ${J(r)}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await lensflagsUnits();
    console.log(`S-LENS's flag words by body: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await lensflagsSession();
    console.log(`S-LENS's attach and valid flags in the body's own words: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
