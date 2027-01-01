// The settings a photo would be made with, without taking it (src/fw/facts-photo.mjs, host/photosettings.mjs; the
// scripted session's photo and expect:photo: tokens; docs/photo-settings.md).
//   photoSettingsUnits    (firmware-free, bin/test-pure.mjs) on a synthetic image whose functions have the shapes the
//                         rules read, written here by hand: the parts' offsets; the report through the debug call op on
//                         the lab's own call (the fields the fill writes, those it leaves, the request, the planned steps
//                         with one outside the image as it is, the job freed once); a patch over the code the rules read,
//                         the running code's result reported; each part's refusal by its reason (a second fill, no
//                         strings, no planner selector, no rec_jpeg_make_image, a create that refuses), never a value;
//                         the tokens' grammar, expect:photo:'s verdicts on a report, and the mem entries' round trip
//   photoSettingsSession  (firmware, bin/test.mjs)
//     E148  the picture mode picked in the Super Control Panel with the main dial, from Natural to the first art filter:
//           the reported mode, the request's, a work list that ends in the planner's last step and is another for the
//           filter; the same report twice, with the GUI's state, the lab time and the frame as before
//     E147  the creative dial at MONO and ART: the mode, then a shot (S2), whose own record, filled by TAKE, holds every
//           value photo reported before it; the control: the report of the other position differs from that record
//   node emu/test/test_photosettings.mjs [--units | --session]
import { createHash } from 'node:crypto';
import { photoFacts, TONE_SETTING } from '../src/fw/facts-photo.mjs';
import { readPhoto, photoValue, runsOf, fieldValue, recordSettings, PhotoRefused } from '../host/photosettings.mjs';
import { parseToken, expectFails, TokenError } from '../host/session.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const J = JSON.stringify;
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };

// ---- the synthetic image ---------------------------------------------------------------------------------------------
const TONE_OFF = 0x703f, FIELD0 = 0x7100, NFIELDS = 24, LIST = 0x100, COUNT = 0x80, PACKET_JOB = 0x24;
// the image's functions at their offsets; opts: which part to leave out or double
function build(base, ram, opts = {}) {
  const b = new Uint8Array(0x8000), le = (v, n = 4) => Array.from({ length: n }, (_, i) => (v >>> (8 * i)) & 255);
  const put = (o, ...parts) => { const x = parts.flat(); b.set(x, o); return o + x.length; };
  const call = (at, to, mask = 0, size = 0) => [0xdd, ...le((to - at) | 0), mask, size];
  const ret = (mask = 0, size = 0) => [0xdf, mask, size];
  const F = { NOP: 0x100, ID: 0x110, READ: 0x120, FILL: 0x200, FILL2: 0x280, MAKE: 0x300, PARAM: 0x400, KEY: 0x480, FLAGS: 0x4a0, CREATE: 0x500, SELECT: 0x600, GATE: 0x680, RELEASE: 0x700, DELETE: 0x780, PRINT: 0x800, LAST: 0x7f0 };
  const walk = (o, parts) => { for (const p of parts) o = put(o, typeof p === 'function' ? p(o) : p); return o; };
  put(F.NOP, ret()); put(F.ID, ret()); put(F.GATE, ret()); put(F.LAST, ret());
  put(F.READ, 0x80, opts.tone ?? 11, ret());                                             // mov 11,d0
  const fill = [(o) => call(o, F.ID), [0xfc, 0xcc, ...le(TONE_SETTING)], (o) => call(o, F.READ), [0xfa, 0x50, ...le(TONE_OFF, 2)],
    [0x80, 0xfd], [0xfa, 0x50, ...le(FIELD0, 2)], opts.long ? [0xfc, 0x50, ...le(0x18000)] : [], ret(0xf0, 20)];   // movbu d0,(TONE,a0); -3 in the first field
  walk(F.FILL, fill);
  if (opts.twoFills) walk(F.FILL2, fill);
  // rec_jpeg_make_image: seven calls, 32 the clear's size
  walk(F.MAKE, [(o) => call(o, F.NOP), [0x85, 32], (o) => call(o, F.NOP), (o) => call(o, F.PARAM, 0xf0, 24), (o) => call(o, F.CREATE, 0xf0, 24), (o) => call(o, F.NOP), (o) => call(o, F.NOP), (o) => call(o, F.RELEASE, 0xf0, 24), ret(0xf0, 24)]);
  walk(F.PARAM, [[0x93, 0x2e, ...le(0xc2, 2), 0xf1, 0x5e, 0x96, 0xf8, 0x0f, 0x1c], (o) => call(o, F.NOP),
    [0x9c, 0x95, 8, 0xf1, 0x79], (o) => call(o, F.KEY), [0x95, 12, 0xf1, 0x79], (o) => call(o, F.FLAGS), ret(0xf0, 24)]);
  put(F.KEY, [0xf8, 0x20, 0x1c, 0xfa, 0x40, ...le(TONE_OFF, 2)], [0xf8, 0x71, 2], ret());   // the record's tone at (2,a1)
  put(F.FLAGS, 0x80, 0x40, 0x61, ret());
  // the create: the job is a block of RAM; d0 is not 0 where opts.refuse
  walk(F.CREATE, [[0xfc, 0xde, ...le(ram), 0x98], opts.refuse ? ret(0xf0, 24) : [], (o) => call(o, F.SELECT, 0xf0, 20), [0xca, 9], (o) => call(o, F.DELETE), [0x98], (o) => call(o, F.GATE), ret(0xf0, 24)]);
  put(F.SELECT, 0x92, opts.noSelector ? ret(0xf0, 20) : [0x24, ...le(COUNT, 2), 0xf1, 0x78, 0xf0, 0x64, 0xfa, 0xd2, ...le(LIST, 2), 0xf9, 0x15, 12, 0xfc, 0xce, ...le(base + F.LAST), 0xf3, 0x66, 0xf0, 0x64, 0x44, 0xf0, 0x74], ret(0xf0, 20));
  walk(F.RELEASE, [[0x93, 0xf8, 0x03, PACKET_JOB], (o) => call(o, F.DELETE), ret(0xf0, 24)]);
  put(F.DELETE, ret());
  walk(0x900, [(o) => call(o, F.FILL, 0xf0, 20), opts.twoFills ? (o) => call(o, F.FILL2, 0xf0, 20) : [], ret()]);
  // the printed fields: movbu (OFF,a3),d0; mov NAME,a0; extb d0; call
  let at = 0x1000, s = 0x3000;
  const names = opts.noNames ? [] : ['mode_color_tone', ...Array.from({ length: NFIELDS }, (_, i) => `mode_field[${i}]`)];
  names.forEach((name, i) => {
    const t = [...` ${name} %d`].map((c) => c.charCodeAt(0));
    b.set(t, s);
    at = put(at, 0xfa, 0x43, le(i ? FIELD0 + i - 1 : TONE_OFF, 2), 0xfc, 0xdc, le(base + s), i ? 0x10 : []);
    at = put(at, call(at, F.PRINT));
    s += t.length + 1;
  });
  put(F.PRINT, ret());
  return { b, F };
}

export async function photoSettingsUnits() {
  const t = tester(), { ok } = t;
  const { HLE, DATA, DATA_END } = await import('../src/lab/hle.mjs');
  const { OUT: RAM } = await import('../src/lab/sim.mjs');          // the job's memory, outside the data ring
  const { IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { callSpec, runCall } = await import('../src/debug/call.mjs');
  class Lab extends HLE {
    constructor(env) { super(env); this.data = DATA; }
    alloc(d, align) { const at = Math.ceil(this.data / align) * align; if (at + d.length > DATA_END) throw new Error('alloc'); this.sim.write(at, d); this.data = at + d.length; return at; }
  }
  const report = (opts, { patch = null, seed = [], steps = true } = {}) => {
    const { b, F } = build(IMAGE_BASE, RAM, opts), rom = b.slice();
    patch?.(rom, F);
    const lab = new Lab({ rom, createHash });
    try {
      lab.sim.write(RAM, new Uint8Array(0x200));
      for (const [o, d] of seed) lab.sim.write(RAM + o, d);
      const dbg = { read: (a, n) => lab.sim.read(a, n), write: (a, d) => lab.sim.write(a, d) }, calls = [];
      const r = readPhoto({ image: b, base: IMAGE_BASE, make: opts.noMake ? null : F.MAKE, steps, read: dbg.read, call: (q) => { calls.push([Number(q.fn) - 0x50000000, q.regs.d0]); return runCall(lab, dbg, callSpec(q)); } });
      return { r, calls, F, ring: lab.data };
    } finally { lab.close(); }
  };
  try {
    // the parts
    const { b, F } = build(IMAGE_BASE, RAM), f = photoFacts(b, IMAGE_BASE, F.MAKE);
    ok(f.fields?.length === NFIELDS + 1 && J(f.fields[0]) === J({ name: 'mode_color_tone', off: TONE_OFF, size: 1, signed: false }) && f.fields[1].signed, `the printed fields: ${f.fields?.length} ${J(f.fields?.[0])} ${f.why.fields ?? ''}`);
    ok(J(f.fill) === J({ entry: F.FILL, from: F.FILL + 7, frame: [0xf0, 20] }), `the fill: ${J(f.fill)} ${f.why.fill ?? ''}`);
    ok(J(f.make) === J({ size: 32, param: F.PARAM, create: F.CREATE, release: F.RELEASE, del: F.DELETE, mode: 0xc2, record: 0x1c, key: 8, flags: 12 }), `the make: ${J(f.make)} ${f.why.make ?? ''}`);
    ok(f.job?.list === LIST && f.job?.count === COUNT && f.job?.gate === F.GATE && f.job?.last === IMAGE_BASE + F.LAST, `the job: ${J(f.job)} ${f.why.job ?? ''}`);
    // the report: one step in the job already (outside the image), the planner's own after it
    const a = report({}, { seed: [[COUNT, Uint8Array.of(1)], [LIST, Uint8Array.of(0x34, 0x12, 0x00, 0xa3)]] });
    ok(a.r.settings.color_tone === 11 && a.r.settings['field[0]'] === -3 && Object.keys(a.r.settings).length === 2, `the settings the fill writes: ${J(a.r.settings)}`);
    ok(a.r.unwritten.length === NFIELDS - 1 && !a.r.unwritten.includes('field[0]') && a.r.unwritten.includes('field[1]'), `the fields it leaves are named, with no value: ${a.r.unwritten.length}`);
    ok(J(a.r.request) === J({ mode: 11, format: 0, flags: '0x00000040' }), `the request: ${J(a.r.request)}`);
    ok(J(a.r.steps) === J(['0xa3001234', `0x${(0x50000000 + F.LAST).toString(16)}`]) && J(a.r.why) === '{}', `the steps: ${J(a.r.steps)} ${J(a.r.why)}`);
    ok(a.calls.filter(([fn]) => fn === F.DELETE).length === 1 && a.calls.at(-1)[1] === RAM && a.ring === DATA, `the job is freed once and the data ring is back: ${J(a.calls)}`);
    const p = report({}, { steps: false });
    ok(!('steps' in p.r) && !p.calls.some(([fn]) => fn === F.CREATE || fn === F.DELETE), 'without steps no job is made');
    // a patch over the planner selector's own code: the rules read the stock image, the calls run the patched one
    const q = report({}, { patch: (rom, G) => rom.set([0xdf, 0xf0, 20], G.SELECT + 1) });
    ok(J(q.r.steps) === '[]' && q.r.request.mode === 11, `a patched planner that adds nothing: ${J(q.r.steps)} ${J(q.r.why)}`);
    const tone = report({}, { patch: (rom, G) => { rom[G.READ + 1] = 12; } });
    ok(tone.r.settings.color_tone === 12 && tone.r.request.mode === 12, `control: another setting, another report: ${J(tone.r.settings)}`);
    // refusals
    const no = (opts, re, what) => { const e = thrown(() => report(opts)); ok(e instanceof PhotoRefused && re.test(e.message), `${what}: ${e ? `${e.name}: ${e.message}` : 'accepted'}`); };
    no({ twoFills: true }, /2 functions open with a call/, 'two fills');
    no({ noNames: true }, /fields are not read/, 'no printed names');
    const s = report({ noSelector: true }).r, m = report({ noMake: true }).r, c = report({ refuse: true });
    ok(s.steps === null && /0 planner selectors/.test(s.why.steps) && s.request.mode === 11, `no planner selector: ${J(s.why)}`);
    ok(m.request === null && m.steps === null && /no rec_jpeg_make_image/.test(m.why.request) && m.settings.color_tone === 11, `no rec_jpeg_make_image: ${J(m.why)}`);
    ok(c.r.steps === null && /refused the job/.test(c.r.why.steps) && !c.calls.some(([fn]) => fn === c.F.DELETE), `a create that refuses: ${J(c.r.why)}`);
    // the tokens
    ok(J(parseToken('photo')) === J({ text: 'photo', kind: 'photo', steps: false }) && parseToken('photo:steps').steps === true, 'photo, photo:steps');
    for (const x of ['photo:', 'photo:all', 'expect:photo:color_tone', 'expect:photo:=1', 'expect:photo:request.key=1', 'expect:photo:color_tone=x']) ok(thrown(() => parseToken(x)) instanceof TokenError, `${x} is a usage error`);
    const ex = (x, r = a.r) => expectFails(parseToken(x).expect, { photo: () => r });
    for (const x of ['expect:photo:color_tone=11', 'expect:photo:color_tone!=12', 'expect:photo:field[0]=-3', 'expect:photo:request.mode=11', 'expect:photo:request.flags=0x40']) ok(ex(x) === null, `${x} holds: ${ex(x)}`);
    for (const [x, re, r] of [['expect:photo:color_tone=12', /color_tone is 11, want 12/], ['expect:photo:field[0]!=-3', /field\[0\] is -3, want anything but -3/], ['expect:photo:field[1]=0', /have no field\[1\]/], ['expect:photo:constructor=0', /have no constructor/], ['expect:photo:request.mode=11', /no request.mode: no rec_jpeg/, m]]) ok(re.test(ex(x, r) ?? ''), `control ${x}: ${ex(x, r) ?? 'held'}`);
    ok(photoValue(a.r, 'request.flags') === 0x40 && photoValue(m, 'request.flags') === undefined, 'photoValue of a request word');
    // helpers
    const lf = [{ name: 'mwb_kelvin', off: 0, size: 1, signed: false }, { name: 'mode_x', off: 1, size: 1, signed: false }];
    ok(J(recordSettings(lf, Uint8Array.of(0, 5), Uint8Array.of(0, 5))) === J({ settings: { x: 5 }, unwritten: [], later: ['mwb_kelvin'] }), 'a field the shot sets after the fill is named, with no value');
    no({ long: true }, /writes past the/, 'a fill that writes past the record');
    const x = new Uint8Array(100); x[3] = 1; x[10] = 2; x[60] = 3; x[99] = 4;
    const back = new Uint8Array(100);
    for (const [at, hex] of runsOf(x)) back.set(Buffer.from(hex, 'hex'), Number(at.slice(8)));
    ok(J([...back]) === J([...x]) && runsOf(x).length === 3 && runsOf(new Uint8Array(8)).length === 0, `runsOf: ${J(runsOf(x))}`);
    ok(fieldValue(Uint8Array.of(0xfe, 0xff), { off: 0, size: 2, signed: true }) === -2 && fieldValue(Uint8Array.of(0xfe, 0xff), { off: 0, size: 2, signed: false }) === 0xfffe, 'fieldValue');
  } catch (e) { ok(false, `${e.stack}`); }
  return t;
}

export async function photoSettingsSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { IMAGE_BASE, MODEL, fact } = await import('../src/fw/model.mjs');
  const s = await openSession({});
  const step = (x) => { const r = s.step(x); ok(r.ok, `${x}: ${r.error}`); return r; };
  const facts = photoFacts(loadImage(), IMAGE_BASE, fact('rec_file').jpeg.make_image - 0x50000000);
  const note = (o) => `0x${(o + 0x50000000).toString(16)}`;
  const parts = {
    E148() {
      ok(J(facts.why) === '{}', `every part is read: ${J(facts.why)}`);
      const last = note(facts.job.last - IMAGE_BASE), lists = new Map();
      step('wait:1500'); step('ok');
      for (const tone of [2, 3, 4, 5, 2, 8, 10, 9, 100]) {             // the panel's picture modes in the dial's order (X)
        const now = lists.size ? step('main_dial:+1') : s.records.at(-1), r = step('photo:steps'), p = r.photo;
        ok(p?.settings.color_tone === tone && p?.request?.mode === tone && p?.steps?.at(-1) === last, `picture mode ${tone}: ${J(p?.settings.color_tone)} ${J(p?.request)} ${J(p?.steps)} ${J(p?.why)}`);
        ok(r.gui === now.gui && r.lab_ns === now.lab_ns && r.frame === now.frame, `picture mode ${tone}: the session as before: ${r.gui} ${r.lab_ns} ${r.frame}`);
        lists.set(tone, J(p?.steps));
      }
      ok(J(step('photo:steps').photo?.steps) === lists.get(100) && lists.get(100) !== lists.get(2), `the art filter's steps, the same again, are not Natural's: ${lists.get(100)}`);
      step('expect:photo:color_tone=100'); step('expect:photo:request.mode!=2');
    },
    E147() {
      ok(facts.fill !== null, `the fill is read: ${J(facts.why)}`);
      const reports = [];
      step('wait:1500');
      for (const [position, tone] of [[0, 12], [3, 100]]) {
        step(`switch:creative_dial=${position}`); step('s1');
        const p = step('photo').photo;
        ok(p?.settings.color_tone === tone, `creative dial ${position}: picture mode ${p?.settings.color_tone}, want ${tone}`);
        reports.push(p);
      }
      // the shot at ART: the fill's getter returns the shot's record in a0
      step(`trace:${note(facts.fill.from)}`);
      const hits = ['s2:down', 'wait:300', 's2:up', 'wait:4000'].flatMap((x) => step(x).hits ?? []);
      ok(hits.length === 1, `the shot fills one record: ${hits.length}`);
      if (!hits.length) return;
      const b = Buffer.from(step(`read:${hits[0].regs.a0}:${facts.fields.at(-1).off + 4}`).hex, 'hex');
      const differ = (p) => facts.fields.filter((f) => { const n = f.name.replace(/^mode_/, ''); return n in p.settings && fieldValue(b, f) !== p.settings[n]; }).map((f) => f.name);
      ok(differ(reports[1]).length === 0 && Object.keys(reports[1].settings).length >= 50, `the shot's record holds what photo reported: ${differ(reports[1]).join(' ') || 'all'} (${Object.keys(reports[1].settings).length} settings)`);
      ok(differ(reports[0]).includes('mode_color_tone'), `control: MONO's report is not this shot's: ${differ(reports[0]).join(' ')}`);
    },
  };
  if (parts[MODEL]) parts[MODEL](); else ok(false, `test_photosettings: no session part for ${MODEL}`);
  s.close();
  return t;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const t = process.argv.includes('--session') ? await photoSettingsSession() : await photoSettingsUnits();
  console.log(`photo settings ${process.argv.includes('--session') ? 'session' : 'units'}: ${t.checks - t.bad.length}/${t.checks}`);
  t.bad.forEach((x) => console.log('  ', x));
  process.exit(t.bad.length ? 1 : 0);
}
