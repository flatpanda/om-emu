// The dials' encoder path on the bodies beside the E143 family (docs/model-survey.md findings 182 and 194), in-process sessions
// of the body of OM_EMU_MODEL, or of the MODEL given:
//   native   on the bodies whose encoder init has the form src/fw/facts.mjs encoderInit reads: H-ENCINIT and A-ENC-1 in
//            use and H-DIALSTEP not; the block's rows enabled, its IRQ's handler the driver's. Each dial of the body, "+"
//            and "-", on the shooting screen at P, in the menu and in playback: the handler and the reader run once, the
//            counter writer never, UI_IN posts the dial's code once and the GUI reads its word. A turn of a channel the
//            init did not enable is refused. On the four bodies whose init has two parts (POSITIONS) the driver's own
//            disable then stops each channel and its enable starts it again, a row that is no channel (E118's grip 1 sub
//            dial) turns by the writer, and a start without the second part is refused (the control)
//   writer   the control, the same inputs with the Player's dial_writer: the writer once a detent, the handler and the
//            reader never. Every step's codes, posted indexes, setting (at P), GUI state and shown frame are the native
//            run's. The word the lab reads after a detent, in both runs, is one the writer raises by one
//   refused  on the other bodies: the rule's reason, by the name of what it refused; H-DIALSTEP in use and the writer
//            runs once a detent
//   node emu/test/test_dialfam.mjs MODEL
import zlib from 'node:zlib';

const J = JSON.stringify, same = (a, b) => J(a) === J(b), hx = (x) => `0x${(x >>> 0).toString(16).padStart(8, '0')}`;
const WRITER = 0x5014BAE6, RAW_GET = 0x503EE3BF, CODES = { main: 0x02031902, sub: 0x02031903 }, SHOOTING = 0x0108;
const SETTINGS = [2, 86];                                         // MODE_EXPREV, MODE_PROGRAM_SHIFT
// the TG-5K's start ends in its date setting, which each of its five fields' OK leaves (docs/model-survey.md)
const START_KEYS = { E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// the slots the init sets up (its loop's count) and the body's dials the lab wires
export const DIALFAM_NATIVE = { E144: 3, E148: 2, E137: 3, E142: 2, E140: 2, E145: 1, E133: 1, E130: 2, E129: 1, E132: 1, E125: 4, E118: 5, E122: 2, E120: 2 };
// the init's second part, and the driver's enable and disable (D: E122's at 0x5017c38c, 0x5017c3e8)
const POSITIONS = { E125: [0x500FEE2D, 0x5010342E, 0x5010348A], E118: [0x5016584A, 0x5016BBBE, 0x5016BC1A], E122: [0x5017710B, 0x5017C38C, 0x5017C3E8], E120: [0x5015D518, 0x50162164, 0x501621C0] };
// what the rule's refusal names
export const DIALFAM_REFUSED = { E139: /driver init 0x50113bcb at 0x5010f9c5 is of another form/, E134: /no encoder driver init/ };

async function open(writer, model, mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const { BY_ID } = await import('../src/lab/play.mjs');
  const { disasm } = await import('../src/lab/hle.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.dial_writer = writer;
  pl.open_session();
  const s = pl.session, lab = s.lab, n = { isr: 0, reader: 0, writer: 0 };
  const idle = (ms) => { s.camapp.pump(); s.idle_slice(lab.lab_time() + ms * 1e6); };
  const { encoderFact } = await import('../src/lab/encoder.mjs'), f = encoderFact();
  lab.observe(A(WRITER), () => { n.writer++; }, 'T-DIALWRITER-F');
  if (f.refused === undefined) {
    lab.observe(disasm(f.isr), () => { n.isr++; }, 'T-ENCISR-F');
    lab.observe(disasm(f.callback), () => { n.reader++; }, 'T-ENCREADER-F');
  }
  idle(6000);
  for (const k of START_KEYS[model] ?? []) { s.key(k, 'down'); idle(100); s.key(k, 'up'); idle(900); }
  for (const d of ['down', 'up']) { s.key('s1', d); idle(500); }        // S1 leaves the start's clock warning (test_dials.mjs)
  const crc = () => { const [w, h, b] = s.frame(); return `${w}x${h} ${createHash('sha256').update(new Uint8Array(Uint32Array.from(b).buffer)).digest('hex').slice(0, 16)}`; };
  return { pl, s, lab, n, idle, f, crc, writer: A(WRITER), dials: Object.keys(CODES).filter((w) => BY_ID.get(`${w}_dial`).status === 'wired'),
    raw: (id) => lab.call(A(RAW_GET), { d0: id }, null, null, 200000).d0 | 0,
    key: (k) => { s.key(k, 'down'); idle(100); s.key(k, 'up'); idle(1500); return lab.state(); } };
}

// the inputs, the same on both paths: each step's result
function run(t) {
  const { s, lab, n, idle, dials, crc, raw, key } = t, out = [];
  const turn = (where, w, d) => {
    Object.assign(n, { isr: 0, reader: 0, writer: 0 });
    const before = J([lab.state(), crc()]), r = s.dial_input(w, d);
    idle(700);
    out.push({ at: `${where} ${w}${d > 0 ? '+' : ''}${d}`, calls: [n.isr, n.reader, n.writer], path: r.dial.path, unread: r.dial_unread, word: r.dial.word, turn: `${w}${d}`,
      same: { codes: r.uiin.map((x) => x.code), posted: r.indices, sets: where === 'shooting' ? SETTINGS.map(raw) : null, state: lab.state(), frame: crc() }, moved: J([lab.state(), crc()]) !== before, want: hx(CODES[w]) });
  };
  // the sub dial first: in playback it selects the picture, and the main dial's "-" goes to the index
  const all = (where) => { for (const w of [...dials].reverse()) for (const d of [1, -1]) turn(where, w, d); };
  const start = lab.state();
  all('shooting');
  const menu = key('menu');
  all('menu');
  for (let i = 0; i < 3 && lab.state() !== SHOOTING; i++) key('menu');
  const back = lab.state();
  for (let i = 0; i < 2; i++) {                                    // two pictures, for the sub dial to select between
    for (const [k, d] of [['s1', 'down'], ['s2', 'down'], ['s2', 'up'], ['s1', 'up']]) { s.key(k, d); idle(800); }
    idle(2000);
  }
  const play = key('play');
  all('playback');
  return { out, screens: { start, menu, back, play } };
}

export async function dialFamily(model) {
  const { dialSlots } = await import('../src/lab/nav.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const used = (t) => t.pl.stand_ins_in_use().filter((x) => /^(H-DIALSTEP|H-ENCINIT|A-ENC-1)$/.test(x)).sort();
  const t = await open(false, model);
  if (Object.hasOwn(DIALFAM_REFUSED, model)) {
    ok(DIALFAM_REFUSED[model].test(t.s.encoder_refused ?? '') && t.s.encoder === null, `the encoder path refused by name: ${t.s.encoder_refused}`);
    ok(same(used(t), ['H-DIALSTEP']), `H-DIALSTEP in use: ${used(t)}`);
    for (const w of t.dials) {
      t.n.writer = 0;
      const r = t.s.dial_input(w, 1);
      ok(t.n.writer === 1 && r.dial.path === 'writer' && same(r.uiin.map((x) => x.code), [hx(CODES[w])]), `${w}+1: the writer ${t.n.writer} calls, ${J(r.uiin)}`);
    }
    return { checks, bad };
  }
  const { s, f, lab } = t, enc = lab.sim.m.devices.encoder, two = POSITIONS[model], pins = model === 'E118' ? ['H-DIALSTEP'] : [];
  ok(same(used(t), ['A-ENC-1', ...pins, 'H-ENCINIT']) && s.encoder_refused === null, `H-ENCINIT and A-ENC-1 in H-DIALSTEP's place: ${used(t)}`);
  if (!s.encoder) return { checks, bad: [...bad, 'no encoder path'] };
  ok(f.count === DIALFAM_NATIVE[model] && s.encoder.rows.length === f.count && s.encoder.rows.every((r) => r.channel === null || enc.enabled(r.channel)) &&
    s.encoder.rows.filter((r) => r.channel === null).length === pins.length && f.positions === two?.[0], `${f.count} rows, each channel enabled: ${J(s.encoder.rows)}`);
  const off = [0, 1, 2, 3].find((c) => !enc.enabled(c));
  let refused = null;
  if (off !== undefined) try { enc.turn(off, 1); } catch (e) { refused = e.message; }
  ok(off === undefined || refused !== null, `a turn of the channel ${off}, not enabled, is refused: ${refused}`);
  const c0 = [...enc.counter], a = run(t);
  for (const x of a.out) {
    ok(same(x.calls, [1, 1, 0]) && x.path === 'encoder', `${x.at}: the handler, the reader and the writer run ${x.calls} times (want 1,1,0), path ${x.path}`);
    ok(same(x.same.codes, [x.want]) && x.unread === null, `${x.at}: UI_IN posts ${x.same.codes} (want ${x.want}), ${x.unread}`);
  }
  ok(same([...enc.counter], c0), `the counters back at ${c0}: ${[...enc.counter]}`);
  ok(a.screens.start === SHOOTING && a.screens.menu !== SHOOTING && a.screens.back === SHOOTING && a.screens.play !== SHOOTING, `the screens: ${J(a.screens)}`);
  for (const where of ['shooting', 'menu', 'playback']) ok(a.out.some((x) => x.at.startsWith(where) && x.moved), `${where}: a detent changes the GUI's state or its frame (the compare below is not vacuous)`);
  if (pins.length) {
    Object.assign(t.n, { isr: 0, reader: 0, writer: 0 });
    const r = s.dial_input('grip1_sub', 1);
    ok(r.dial.path === 'writer' && r.dial.slot === 4 && same([t.n.isr, t.n.reader, t.n.writer], [0, 0, 1]), `the grip 1 sub dial, on port pins, turns by the writer: ${J(r.dial)} ${J(t.n)}`);
  }
  if (two) {
    const chans = s.encoder.rows.map((r) => r.channel).filter((x) => x !== null), run = () => [0, 1].map((b) => enc.run[b]);
    for (const x of chans) lab.call(two[2], { d0: x }, null, null, 200000);
    let no = 0;
    for (const x of chans) try { enc.turn(x, 1); } catch { no++; }
    ok(chans.every((x) => !enc.enabled(x)) && same(run(), [0, 0]) && no === chans.length, `the driver's disable stops channels ${chans} and the banks, their turns refused: ${J(enc.info())}`);
    for (const x of chans) lab.call(two[1], { d0: x }, null, null, 200000);
    Object.assign(t.n, { isr: 0, reader: 0, writer: 0 });
    const r = s.dial_input('main', 1);
    ok(chans.every((x) => enc.enabled(x)) && enc.errors.length === 0 && same([t.n.isr, t.n.reader, t.n.writer], [1, 1, 0]), `its enable starts them again and a detent is read: ${J(t.n)} ${J(r.dial)} ${J(enc.info())}`);
    let stop = null;
    try { await open(false, model, 'no-encpositions'); } catch (e) { stop = e.message; }
    ok(/slots .* positions \(\+18\) are not their counters/.test(stop ?? ''), `without the second part the slots keep the init's 1, refused: ${stop}`);
  }
  const c = await open(true, model);
  ok(same(used(c), ['H-DIALSTEP']) && c.s.encoder === null, `dial_writer: H-DIALSTEP alone: ${used(c)}`);
  const b = run(c);
  ok(same(a.screens, b.screens) && a.out.length === b.out.length, `dial_writer: the screens ${J(b.screens)}, native ${J(a.screens)}`);
  b.out.forEach((x, i) => {
    ok(same(x.calls, [0, 0, 1]) && x.path === 'writer', `dial_writer ${x.at}: the handler, the reader and the writer run ${x.calls} times (want 0,0,1)`);
    ok(same(x.same, a.out[i]?.same), `${x.at}: the writer's ${J(x.same)}, native ${J(a.out[i]?.same)}`);
  });
  // the word the lab reads is the one the counter writer raises by one: read at a wrong word, which stays 0, a detent the
  // GUI did not take would not be seen
  const slots = dialSlots(c.lab.image), size = slots.stride * slots.rows.length, words = () => { const b = c.lab.sim.read(slots.base, size); return Array.from({ length: size / 2 }, (_, i) => b[2 * i] | b[2 * i + 1] << 8); };
  for (const w of c.dials) for (const d of [1, -1]) {
    const was = words();
    c.lab.call(c.writer, { d0: CODES[w], d1: d >>> 0 }, null, null, 200000);
    const up = words().flatMap((x, i) => (x === was[i] + 1 ? [hx(slots.base + 2 * i)] : [])), read = [...new Set([...a.out, ...b.out].filter((x) => x.turn === `${w}${d}`).map((x) => x.word))];
    ok(up.length > 0 && read.length === 1 && up.includes(read[0]), `${w}${d > 0 ? '+' : ''}${d}: the lab reads ${read}, the writer raises ${up}`);
    c.idle(500);
  }
  if (process.env.OM_DIALFAM_SHOW) for (const x of a.out) console.log(J(x));
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const model = process.argv[2] ?? process.env.OM_EMU_MODEL, all = { ...DIALFAM_NATIVE, ...DIALFAM_REFUSED };
  if (!Object.hasOwn(all, model ?? '')) {
    process.stderr.write(`usage: test_dialfam.mjs MODEL: ${Object.keys(all).join(', ')}\n`);
    process.exit(2);
  }
  process.env.OM_EMU_MODEL = model;                               // before the lab's first import (open)
  const r = await dialFamily(model);
  console.log(`the dials' encoder path, ${model}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
