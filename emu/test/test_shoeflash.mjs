// A flash on the hot shoe (src/lab/shoeflash.mjs S-SHOEFLASH, src/lab/shoe.mjs) and the strobe's charge task on the
// E143 family (src/lab/play.mjs H-STBCHARGE); docs/hle-gaps/4.7.md 4.7.66.
//   shoeFlashUnits      (no firmware; bin/test-pure.mjs too) the flash's replies to the firmware's requests, their
//                       lengths and sums, each field of the description in its bit; the refusals (an unknown command, a
//                       wrong sum, another length, a charge for a flash that charges itself); the description's own
//                       checks; the tokens flash:on, flash:off and flash:KEY=VALUE
//   chargeSession       (firmware; the body of OM_EMU_MODEL: E143 by default, E146, E147) the empty shoe: the charge
//                       request (the function behind the charge module's init; E143 0x501af586) with 257 and with 256
//                       returns, so STB_CHARGE answered each. The control no-stbcharge, the lab before 4.7.66: the
//                       same call with 257 does not come back
//   shoeFlashSession    a manual flash: a picture before it (Exif Flash 0x9209 says not fired: 8, the mode of
//                       the default settings alone; the maker note's FlashType 0x1000 0 and FlashMode 0x400 bit 0
//                       clear), then the flash on the shoe: the strobe unit's state word
//                       1 -> 2, MODE_STB_ONOFF (1701 on E143) 1, the identification once and the status and mode set every
//                       253 ms; two pictures, the second at another aperture and ISO: each one main light command,
//                       Exif Flash 9 (fired, the same mode), the maker note's FlashType, FlashModel and
//                       FlashFirmwareVersion the flash's, and the mode set before each picture says the file's Sv and
//                       Av, which differ; the flash taken off: state 2 through three failed polls, then 1,
//                       MODE_STB_ONOFF 0. The control: a flash whose status has a wrong sum is not found
//   shoeChargeSession   a TTL flash the camera charges: STB_CHARGE switches it on (55 08 01) through STB_EXTERNAL, the
//                       next status is charged, MENU opens and closes (the live view's restart pauses the charge and
//                       switches it on again), a picture is recorded although the pre-flash's exposure never comes
//                       (0x23000112, the modelled part's end); the same flash with the mutant no-stbcharge stops the
//                       application at its strobe set. The control: a flash that has no answer to the mode set stops the session, by name
//   node emu/test/test_shoeflash.mjs [units|charge|flash|camera]     (all; OM_EMU_MODEL=E143 | E146 | E147)
import { fileURLToPath } from 'node:url';
import { ShoeFlash, flashSource, FLASH_MODES } from '../src/lab/shoeflash.mjs';
import { parseToken, TokenError } from '../host/session.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';

export const SHOEFLASH_BODIES = ['E143', 'E146', 'E147'];
const CHARGE_ON = 257, CHARGE_OFF = 256, MODE_STROBE = 16, PREFLASH_LOG = 0x23000112;
// MODE_STB_ONOFF and MODE_STB_ONOFF_MODE by the firmware's setting names (block 2)
const STB_IDS = { E143: [1701, 1766], E146: [1701, 1766], E147: [1729, 1794] };
// another aperture at the mode dial's A, then another ISO: by the ISO key, on E147, which has none, in OK's panel
const APERTURE = { E143: ['sub', -3], E146: ['sub', -3], E147: ['main', 3] };
const ISO_WAY = { E143: [['iso'], 'iso'], E146: [['iso'], 'iso'], E147: [['ok', 'up', 'up', 'left'], 's1'] };
const J = JSON.stringify, hex = (a) => Buffer.from(a).toString('hex');
const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };

export function shoeFlashUnits() {
  const t = tester(), { ok } = t;
  const ask = (f, tx, n) => { const r = f.answer(Buffer.from(tx, 'hex'), n); return r === null ? null : hex(r); };
  const is = (f, tx, n, want) => { let r; try { r = ask(f, tx, n); } catch (e) { r = e.message; } ok(r === want, `${J(f.flash)}: ${tx} (${n}): ${r}, want ${want}`); };
  const no = (f, tx, n, want) => { let r; try { r = J(ask(f, tx, n)); } catch (e) { r = e instanceof RangeError ? e.message : `${e.name} ${e.message}`; } ok(want.test(r), `${J(f.flash)}: ${tx} (${n}): ${r}, want ${want}`); };
  const ttl = new ShoeFlash({}), man = new ShoeFlash({ mode: 'manual', code: 7 }), cam = new ShoeFlash({ charge: 'camera' }), low = new ShoeFlash({ ready: false });
  is(ttl, '00', 0, null);
  is(ttl, '5582', 9, '905018003c1800ffcd');
  is(man, '5582', 9, '905018033c1800ffd0');
  is(low, '5582', 9, '105018003c1800ff4d');
  is(ttl, '5586', 7, '14680000001c1e');
  is(man, '5586', 7, '07680000001c11');
  is(cam, '5586', 7, '14684000001c5e');
  is(ttl, '5588', 13, '0a0505050505050505000000ba');
  is(ttl, '55d655aa', 9, '0000000000000000d5');
  is(ttl, '55d755aa', 5, '10000000e6');
  is(ttl, '55d855aa', 5, '00000001d8');
  is(ttl, '558720a836df34203d207450d9', 1, '5a');
  ok(ttl.mode_set === '558720a836df34203d207450d9', `the mode set kept: ${ttl.mode_set}`);
  is(ttl, '55035053', 1, '5a');
  is(ttl, '5502282a', 1, '5a');
  ok(ttl.light === '5502282a', `the last light command kept: ${ttl.light}`);
  is(ttl, '557f', 1, '7f');
  is(ttl, '557f', 0, null);
  // the charge the camera switches: ready only once it has been on
  is(cam, '5582', 9, '105018003c1800ff4d');
  is(cam, '55080109', 1, '5a');
  is(cam, '5582', 9, '905018003c1800ffcd');
  is(cam, '5508020a', 1, '5a');
  ok(cam.charging === 'pause' && cam.status().charged, `after a pause: ${J(cam.status())}`);
  // each reply's last byte is the sum rule's, against a count of the bytes themselves
  for (const mode of Object.keys(FLASH_MODES)) for (const [tx, n] of [['5582', 9], ['5586', 7], ['5588', 13]]) {
    const q = Buffer.from(tx, 'hex'), r = new ShoeFlash({ mode }).answer(q, n);
    ok(r.at(-1) === ([...q.subarray(1), ...r.subarray(0, -1)].reduce((a, b) => a + b, 0) & 0xff), `${mode}: ${tx}: the sum of ${hex(r)}`);
  }
  no(ttl, '5583', 9, /5583 .*a command this flash does not have/);
  no(ttl, '5582', 8, /the flash answers 9/);
  no(ttl, '55035054', 1, /its sum is wrong/);
  no(ttl, '55080109', 1, /a flash that charges itself/);
  no(ttl, '55d65500', 9, /0x55 and 0xaa/);
  no(ttl, '5682', 9, /not 0x55 and a command/);
  no(ttl, '00', 1, /the wake has no reply/);
  no(ttl, '5503500053', 1, /5 bytes, not 4/);
  ok(!('83' in ttl.asked) && ttl.asked['82'] === 1, `the commands counted: ${J(ttl.asked)}`);
  for (const [f, want] of [[{ mode: 'x' }, /mode "x"/], [{ charge: 1 }, /charge 1/], [{ ready: 1 }, /ready 1/], [{ code: 53 }, /code 53: 1\.\.52/], [{ power: 1 }, /power: the fields are/], [undefined, /undefined/], [[], /\[\]/], ['on', /"on"/]]) {
    let r = null; try { flashSource(f); } catch (e) { r = e instanceof RangeError ? e.message : `${e.name} ${e.message}`; }
    ok(r !== null && want.test(r), `flashSource(${J(f)}): ${r}`);
  }
  ok(flashSource(null) === null && J(flashSource({})) === J({ mode: 'ttl', charge: 'flash', ready: true, code: 20 }), 'the empty shoe and the default');
  for (const [tok, want] of [['flash:on', flashSource({})], ['flash:off', null], ['flash:mode=manual,code=3', flashSource({ mode: 'manual', code: 3 })], ['flash:charge=camera,ready=0', flashSource({ charge: 'camera', ready: false })]]) {
    const st = parseToken(tok); ok(st.kind === 'flash' && J(st.flash) === J(want), `${tok}: ${J(st)}`);
  }
  for (const [tok, want] of [['flash', /flash:on, flash:off/], ['flash:', /flash:on, flash:off/], ['flash:mode=x', /mode "x"/], ['flash:mode=ttl,mode=ttl', /given twice/], ['flash:ready=yes', /not 1 or 0/], ['flash:code=x', /not a number/], ['flash:lamp=1', /is not mode=/], ['flash:code=60', /1\.\.52/]]) {
    let r = null; try { parseToken(tok); } catch (e) { r = e instanceof TokenError ? e.message : `${e.name} ${e.message}`; }
    ok(r !== null && want.test(r), `${tok}: ${r}`);
  }
  return { bad: t.bad, checks: t.checks };
}

// CameraSettings' FlashMode (0x400) and Equipment's FlashType, FlashModel and FlashFirmwareVersion (0x1000..0x1002) of a
// JPEG's maker note, with its Exif Flash, FNumber and ISO; the note's offsets count from its own start
function flashTags(jpeg) {
  const x = readExif(jpeg), mn = x?.exif?.get(0x927C);
  if (!mn || String.fromCharCode(...mn.subarray(0, 9)) !== 'OM SYSTEM') return null;
  const u16 = (o) => mn[o] | mn[o + 1] << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0, one = (v) => (Array.isArray(v) ? v[0] : v);
  const entry = (ifd, tag) => { for (let k = 0, n = u16(ifd); k < n; k++) { const e = ifd + 2 + 12 * k; if (u16(e) === tag) return e; } return null; };
  const value = (ifd, tag) => { const i = entry(16, ifd), e = i === null ? null : entry(u32(i + 8), tag); return e === null ? null : u16(e + 2) === 4 ? u32(e + 8) : u16(e + 8); };
  const f = [x.exif.get(0x829D)].flat(2);
  return { flash: one(x.exif.get(0x9209)), type: value(0x2010, 0x1000), model: value(0x2010, 0x1001), firmware: value(0x2010, 0x1002), mode: value(0x2020, 0x400),
    fnumber: f[0] / f[1], iso: one(x.exif.get(0x8827)) };
}

async function open(mutant = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { fact } = await import('../src/fw/model.mjs');
  const { STROBE_CHARGE_E143 } = await import('../src/fw/facts-const.mjs');
  const { PROP_GET } = await import('../src/lab/display.mjs');
  const rom = loadImage(), card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant ? { x_mutant: mutant } : {}) },
    { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.open_session();
  const s = pl.session, lab = s.lab, shoe = s.camapp.take.shoe, M = process.env.OM_EMU_MODEL ?? 'E143';
  // the charge request: the function right after the charge module's init, which ends `ret [],4` (df 00 04)
  let r = fact('strobe_charge', STROBE_CHARGE_E143).init - 0x50000000;
  while (!(rom[r] === 0xdf && rom[r + 1] === 0 && rom[r + 2] === 4)) r++;
  // the strobe unit's state word (1 no flash, 2 a flash): the one function that answers "is it 2",
  // `movhu (W),d1; mov 1,d0; cmp 2,d1; beq; clr d0; exthu d0; retf [],0` (E143 0x501ba67e, W 0x62a29ad4)
  const tail = Buffer.from('8001a502c803001cde0000', 'hex'), at = [], b = Buffer.from(rom.buffer, rom.byteOffset, rom.length);
  for (let k = b.indexOf(tail); k >= 0; k = b.indexOf(tail, k + 1)) if (b[k - 6] === 0xfc && b[k - 5] === 0xad) at.push(b.readUInt32LE(k - 4));
  const word = at.filter((a) => a >>> 24 === 0x62);
  if (word.length !== 1) throw new Error(`${M}: ${word.length} functions read a word against 2: ${word.map((a) => a.toString(16))}`);
  const run = (inp) => { pl.run_input(inp); if (pl.error) throw pl.error; };
  const idle = (ms) => run({ type: 'token', token: `WAIT:${ms}` });
  const key = (id, action) => run({ type: 'key', id, action });
  const press = (id) => { key(id, 'down'); idle(150); key(id, 'up'); idle(600); return s.status().gui; };
  const debug = (q) => { const seq = pl.submit({ type: 'debug', ...q }); pl.tick(); return pl.pop_result(seq).debug; };
  return {
    pl, s, lab, shoe, M, run, idle, press, debug, request: 0x50000000 + r + 3,
    state: () => { const x = lab.sim.read(word[0], 2); return x[0] | x[1] << 8; },
    setting: () => debug({ op: 'setting', setting: STB_IDS[M][0] }).setting?.value,
    put: (flash) => run({ type: 'flash', flash }),
    // Exif Flash's mode bits as STB_SEQ makes them (0x501b449a) from its own reads of two settings: 2 with
    // MODE_STB_ONOFF_MODE 0, else 1 with MODE_STROBE 1, 3 with 0, 0 with any other
    mode: () => {
      const p = (n) => lab.call(PROP_GET, { d0: n }, null, null, 2000000).d0 & 0xFFFF, m = p(MODE_STROBE);
      return p(STB_IDS[M][1]) === 0 ? 2 : m === 1 ? 1 : m === 0 ? 3 : 0;
    },
    // one picture: its file's tags and what went over the shoe from S2 on
    shoot: () => {
      const n = s.storage.files.length;
      key('s1', 'down'); idle(700);
      const t0 = lab.lab_time();
      key('s2', 'down'); idle(1500); key('s2', 'up'); key('s1', 'up'); idle(1500);
      const f = s.storage.files.slice(n);
      if (f.length !== 1) throw new Error(`${M}: ${f.length} files after one picture`);
      const v = openVolume((lba, k) => card.read(lba, k)), e = v.find(f[0].path.slice(3).replaceAll('\\', '/'));
      return { ...flashTags(v.data(e).subarray(0, e.size)), sent: shoe.transfers.filter((x) => x.t_ns >= t0), before: shoe.transfers.filter((x) => x.t_ns < t0) };
    },
  };
}
const ofCmd = (list, c) => list.filter((x) => x.tx.startsWith(`55${c}`));

export async function chargeSession() {
  const t = tester(), { ok } = t;
  const ask = async (mutant, cmds) => {
    const x = await open(mutant);
    try {
      ok(x.pl.stand_ins_in_use().includes('H-STBCHARGE') === (mutant === null), `${x.M} ${mutant}: H-STBCHARGE is ${mutant === null ? 'not ' : ''}listed`);
      return { M: x.M, at: x.request, r: cmds.map((c) => { const d = x.debug({ op: 'call', fn: `0x${x.request.toString(16)}`, regs: { d0: c, d1: 0, a0: 0 } }); return d.ok ? 'returned' : `not: ${d.error?.message ?? J(d).slice(0, 300)}`; }) };
    } finally { x.pl.close_session(); }
  };
  const a = await ask(null, [CHARGE_ON, CHARGE_OFF]), c = await ask('no-stbcharge', [CHARGE_ON]);
  ok(J(a.r) === J(['returned', 'returned']), `${a.M}: the charge request 0x${a.at.toString(16)} with 257 and 256: ${J(a.r)}`);
  ok(c.r[0] !== 'returned', `${c.M} no-stbcharge: 257 came back: ${J(c.r)}`);
  t.note = `the control: ${c.r[0].slice(0, 140)}`;
  return t;
}

export async function shoeFlashSession() {
  const t = tester(), { ok } = t, x = await open(), M = x.M, FLASH = { mode: 'manual', code: 23 };
  try {
    x.run({ type: 'scene', change: { liveview: true } });
    x.idle(1500);
    ok(x.state() === 1 && x.setting() === 0 && !x.pl.stand_ins_in_use().includes('S-SHOEFLASH'), `${M}: the empty shoe: state ${x.state()}, MODE_STB_ONOFF ${x.setting()}`);
    const p0 = x.shoot();
    const mode = x.mode();
    ok(p0.flash === mode << 3 && p0.type === 0 && (p0.mode & 1) === 0 && ofCmd(p0.sent, '03').length === 0, `${M}: a picture without a flash: ${J({ ...p0, sent: null, before: null })}`);
    let n = x.shoe.transfers_n, t0 = x.lab.lab_time();
    x.put(FLASH);
    x.idle(1600);
    const got = x.shoe.transfers.slice(-(x.shoe.transfers_n - n)), polls = ofCmd(got, '82'), sets = ofCmd(got, '87');
    ok(x.state() === 2 && x.setting() === 1, `${M}: a flash on the shoe: state ${x.state()}, MODE_STB_ONOFF ${x.setting()} (want 2, 1)`);
    ok(['86', '88', 'd6', 'd7', 'd8'].every((c) => ofCmd(got, c).length === 1), `${M}: the identification: ${got.map((g) => g.tx).join(' ')}`);
    const gaps = polls.slice(2).map((p, k) => (p.t_ns - polls[k + 1].t_ns) / 1e6);
    ok(polls.length >= 4 && polls.length === sets.length && (polls[0].t_ns - t0) / 1e6 < 400 && gaps.every((g) => g > 250 && g < 256) && got.every((g) => g.reply), `${M}: the polls ${gaps.map((g) => g.toFixed(1))} ms apart, ${sets.length} mode sets`);
    ok(['S-SHOEFLASH', 'A-SHOEFLASH-1', 'A-SHOEFLASH-2'].every((k) => x.pl.stand_ins_in_use().includes(k)), `${M}: the flash's stand-ins are listed`);
    // the mode set (0x501b9c43, 0x501b9a05): byte 2 the Sv, eighths of a stop from 2 on; byte 3 bits 0..6 the Av in eighths
    const says = (p) => { const m = Buffer.from(ofCmd(p.before, '87').at(-1).tx, 'hex'); return { sv: (m[2] & 0x7f) + 16, av: m[3] & 0x7f, file: { sv: 8 * Math.log2(p.iso / 3.125), av: 16 * Math.log2(p.fnumber) } }; };
    const near = (v) => Math.abs(v.sv - v.file.sv) <= 1.5 && Math.abs(v.av - v.file.av) <= 1.5;
    const fired = (p, what) => {
      const { sent, before, ...tags } = p, v = says(p);
      ok(ofCmd(sent, '03').length === 1 && ofCmd(sent, '02').length === 0, `${M} ${what}: the light commands ${sent.map((g) => g.tx).filter((g) => /^550[2-4]|^55e0/.test(g))}`);
      ok(p.flash === (mode << 3 | 1) && p.type === 4 && p.model === FLASH.code && p.firmware === 0x1000 && (p.mode & 1) === 1, `${M} ${what}: the file's tags ${J(tags)}`);
      ok(near(v), `${M} ${what}: the mode set's Sv and Av in eighths ${J(v)}`);
      return v;
    };
    const a = fired(x.shoot(), 'with the flash');
    x.run({ type: 'switch', id: 'mode_dial', value: 1 });
    x.idle(1000);
    x.run({ type: 'dial', id: APERTURE[M][0], detents: APERTURE[M][1] });
    x.idle(800);
    ISO_WAY[M][0].forEach((k) => x.press(k));
    x.run({ type: 'dial', id: 'main', detents: 6 });
    x.idle(800);
    x.press(ISO_WAY[M][1]);
    const b = fired(x.shoot(), 'at another aperture and ISO');
    ok(a.sv !== b.sv && a.av !== b.av, `${M}: the mode set follows the aperture and the ISO: ${J([a, b])}`);
    t.note = `the mode set's Sv and Av in eighths ${J([a, b])}`;
    // off the shoe: the state after each poll that fails
    n = x.shoe.transfers_n;
    x.put(null);
    const seen = [];
    for (let k = 0; k < 200 && x.state() !== 1; k++) { x.idle(5); if (seen.at(-1)?.[0] !== x.shoe.transfers_n - n || seen.at(-1)[1] !== x.state()) seen.push([x.shoe.transfers_n - n, x.state()]); }
    ok(J(seen) === J([[0, 2], [1, 2], [2, 2], [3, 2], [3, 1]].filter(([k]) => k > 0 || seen[0][0] === 0)), `${M}: the flash taken off, [polls, state]: ${J(seen)}`);
    x.idle(1000);
    ok(x.state() === 1 && x.setting() === 0, `${M}: the shoe empty again: state ${x.state()}, MODE_STB_ONOFF ${x.setting()}`);
    x.put(FLASH);
    const own = x.shoe.flash.answer.bind(x.shoe.flash);
    x.shoe.flash.answer = (tx, c) => { const r = own(tx, c); if (tx[1] === 0x82) r[r.length - 1] ^= 1; return r; };
    x.idle(1600);
    ok(x.state() === 1 && x.setting() === 0 && x.shoe.flash.status().asked['82'] > 3, `${M}: the control, a status with a wrong sum: state ${x.state()}, ${J(x.shoe.flash.status().asked)}`);
  } finally { x.pl.close_session(); }
  return t;
}

export async function shoeChargeSession() {
  const t = tester(), { ok } = t, FLASH = { charge: 'camera' };
  const x = await open(), M = x.M;
  try {
    x.run({ type: 'scene', change: { liveview: true } });
    x.idle(1500);
    const n = x.shoe.transfers_n;
    x.put(FLASH);
    x.idle(1600);
    const got = x.shoe.transfers.slice(-(x.shoe.transfers_n - n)), on = got.findIndex((g) => g.tx === '55080109'), ready = ofCmd(got, '82').map((g) => [got.indexOf(g) > on, parseInt(g.reply.slice(0, 2), 16) >> 7]);
    ok(on > 0 && ofCmd(got, '08').length === 1 && ready.every(([after, c]) => c === (after ? 1 : 0)) && ready.some(([a]) => !a) && ready.some(([a]) => a) && x.state() === 2, `${M}: the camera charges the flash: ${got.map((g) => `${g.tx}>${g.reply}`).join(' ')}`);
    const c0 = x.shoe.transfers_n, m = [x.press('menu'), x.press('menu')], ch = ofCmd(x.shoe.transfers.slice(-(x.shoe.transfers_n - c0)), '08').map((g) => g.tx);
    ok(m[0] !== '0x0108' && m[1] === '0x0108' && ch.join() === '5508020a,55080109', `${M}: MENU and back ${m}, the charge ${ch}`);
    const e = x.lab.kernel.errors.length, p = x.shoot(), { sent, before, ...tags } = p, logs = x.lab.kernel.errors.slice(e).filter(([c]) => c >>> 0 === PREFLASH_LOG).length;
    ok((p.flash & 7) === 1 && p.type === 4 && ofCmd(sent, '02').length > 0 && ofCmd(sent, '03').length === 1 && logs === 1, `${M}: a TTL picture: ${J(tags)}, ${sent.map((g) => g.tx).filter((g) => /^550[2-48]/.test(g))}, the pre-flash's wait given up ${logs}`);
    // the control: no answer to the mode set
    const own = x.shoe.flash._body.bind(x.shoe.flash);
    x.shoe.flash._body = (c, tx, no) => (c === 0x87 ? no('the test takes it away') : own(c, tx, no));
    let r = null;
    try { x.idle(600); } catch (err) { r = err.message; }
    ok(r !== null && /the request 5587.*the test takes it away/.test(r), `${M}: a request without an answer: ${r}`);
  } finally { x.pl.close_session(); }
  const y = await open('no-stbcharge');
  try {
    y.idle(1500);
    let r = null, m = null;
    try { y.put(FLASH); y.idle(1600); m = [y.press('menu'), y.press('menu')]; } catch (err) { r = err.message; }
    ok(!y.shoe.transfers.some((g) => g.tx.startsWith('5508')) && (r !== null || m[0] === m[1]), `${M} no-stbcharge: MENU answers although nothing charged the flash: ${J({ r, m })}`);
    t.note = `no-stbcharge: ${J({ r: r?.slice(0, 160), m })}`;
  } finally { y.pl.close_session(); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const M = process.env.OM_EMU_MODEL ?? 'E143', what = process.argv[2] ?? null;
  let bad = 0;
  for (const [k, f] of [['units', shoeFlashUnits], ['charge', chargeSession], ['flash', shoeFlashSession], ['camera', shoeChargeSession]].filter(([n]) => what === null || n === what)) {
    const r = await f();
    console.log(`a flash on the hot shoe (${M} ${k}): ${r.checks - r.bad.length}/${r.checks}${r.note ? ` (${r.note})` : ''}`);
    r.bad.forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
