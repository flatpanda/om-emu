// The firmware version the camera shows (docs/hle-gaps/4.7.md 4.7.58; src/lab/menu.mjs S-FWVERSION, src/fw/facts.mjs
// versionStore, src/fw/olyfw.mjs isTailOf, checks/lib/env.mjs loadRomTail):
//   fwversionUnits    (no firmware) the rule on synthetic images in its three forms (the copy on the stack, the word
//                     from the buffer with its arguments before or after), none, two stores, a store whose buffer no
//                     read fills; a block's tail taken for its own body alone (another version, body or length refused)
//   fwversionImages   every unpacked body: one version step, its flash read at the place of the main block's tail (the
//                     .BIN's own head: load address + length + 32), the tail the unpacked block's by the container's
//                     sum, and its version the one the .BIN's name gives. A body without its .BIN is not run
//   fwversionSession  the process's model through host/session.mjs: S2's file says 'Version X.Y' in its Exif Software,
//                     and on the bodies with the Setup tab's page 6 (E143, E146, E147, E148) the Firmware Version row
//                     and its page show it, X.Y the version field of the .BIN's first head, read here. The controls: a
//                     start without a tail leaves the state 0xc082 at 0 and S-FWVERSION out of the stand-ins, one with
//                     another version in the tail stores that one, and a tail of another place is refused
//   node emu/test/test_fwversion.mjs [--units] [--images] [--session]     (OM_EMU_MODEL=E147 for the OM-3)
import fs from 'node:fs';
import path from 'node:path';
import { versionStore, VERSION_STORE_E143 } from '../src/fw/facts.mjs';
import { isTailOf, sum32 } from '../src/fw/olyfw.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { expandImage } from '../src/fw/expand.mjs';
import { REPO, binPin } from '../host/blobs.mjs';
import { notRun } from './testrun.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (c, m) => { checks++; if (!c) bad.push(m); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const le32 = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24];
const u32at = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// an image with the step in one form: the read at 0x100, the copy at 0x200, the store at `at`
const FLASH = 0x51234FE0, BUF = 0x61A00000, SET = 0x800;
function synth({ form = 'stack', at = 0x400, buffer = BUF, img = new Uint8Array(0x1000) } = {}) {
  const put = (o, ...b) => { img.set(b.flat(), o); return o + b.flat().length; };
  const call = (o, to) => put(o, 0xdd, le32(to - o >>> 0), 0x00, 0x04);
  let o = put(0x100, 0xfc, 0xcc, le32(BUF));
  o = put(call(o, 0x900), 0xf1, 0xe0, 0xfc, 0xdd, le32(FLASH), 0x80, 0x20, 0x2d, 0x01, 0x01);
  call(o, 0xa00);
  o = put(0x200, 0xb0, 0x00, 0xc9, 0x11, 0xfc, 0xdc, le32(0x60000000));
  o = put(call(o, 0xb00), 0xca, 0x11, 0xfc, 0xdd, le32(buffer), 0x80, 0x20);
  call(o, 0xc00);
  const kind = [0xfc, 0xcc, 0x82, 0xc0, 0x00, 0x00], word = [0xfc, 0xa1, le32(buffer + 16)].flat();
  if (form === 'stack') o = put(call(at, 0x200), [0xf8, 0xba, 0x15, 0xf8, 0xbb, 0x14, 0xf8, 0xc2, 0x08, 0xf2, 0x1e, 0xf1, 0xe9], kind, 0x90, 0x00, 0x04);
  else if (form === 'after') o = put(at, word, kind, 0x90, 0x00, 0x04);
  else o = put(at, 0x04, 0x90, 0x00, word, kind);
  call(o, SET);
  return img;
}

export function fwversionUnits() {
  const t = tester(), { ok } = t;
  for (const [form, at] of [['stack', 0x50000414], ['after', 0x50000406], ['before', 0x50000409]]) {
    const f = versionStore(synth({ form }));
    ok(same(f, { at, flash: FLASH, buffer: BUF, set: 0x50000000 + SET }), `the ${form} form: ${JSON.stringify(f)}`);
  }
  ok(versionStore(new Uint8Array(0x1000)) === undefined, 'an image without the store: undefined');
  const two = thrown(() => versionStore(synth({ at: 0x600, img: synth() })));
  ok(/2 stores of state kind 0xc082/.test(two?.message), `two stores refused: ${two?.message}`);
  const none = thrown(() => versionStore(synth({ buffer: BUF + 0x100 })));
  ok(/0 flash reads of 32 bytes into/.test(none?.message), `a buffer no read fills refused: ${none?.message}`);
  // a tail and its body
  const body = Uint8Array.from({ length: 64 }, (_, i) => i * 7 & 0xff), tail = new Uint8Array(32);
  tail.set([0x4f, 0x45, 0x14, 0x30, 0, 0, 0, 0, ...le32(0x50000000), ...le32(64), 0x00, 0x19, 0, 0, 0x00, 0x01]);
  tail.set(le32(-(2 * sum32(tail) + sum32(body)) >>> 0), 28);
  ok(isTailOf(tail, body), 'a tail made for its body is taken');
  const edit = (b, o, v) => { const c = b.slice(); c[o] = v; return c; };
  ok(!isTailOf(edit(tail, 17, 0x18), body), 'control: another version in the tail');
  ok(!isTailOf(tail, edit(body, 9, 0)), 'control: another body');
  ok(!isTailOf(tail, body.slice(0, 60)) && !isTailOf(tail.slice(0, 28), body) && !isTailOf(edit(tail, 0, 0), body), 'control: another length, a cut tail, no head type');
  return t;
}

// {version, load, len, tail} of a body's .BIN, read here byte by byte, or null without the file
export function container(m) {
  const pin = binPin(m), dir = process.env.OM_FW_DIR;
  const file = [pin && path.join(REPO, pin.rel), dir && path.resolve(dir, m.bin)].find((f) => f && fs.existsSync(f));
  if (!file) return null;
  const fd = fs.openSync(file, 'r'), read = (at) => { const b = new Uint8Array(32); fs.readSync(fd, b, 0, 32, at); return b; };
  try {
    const h = read(0), len = u32at(h, 12);
    return { version: h[16] | h[17] << 8, load: u32at(h, 8), len, tail: read(32 + len) };
  } finally { fs.closeSync(fd); }
}

export function fwversionImages() {
  const t = tester(), { ok } = t;
  t.not_run = [];
  let seen = 0;
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(REPO, romPath(m));
    if (!fs.existsSync(file)) { t.not_run.push([`the version step on ${code}`, 'its main block is not unpacked']); continue; }
    seen++;
    const raw = new Uint8Array(fs.readFileSync(file)), c = container(m);
    let f;
    try { f = versionStore(expandImage(raw, { base: m.image_base, preload: [] })); } catch (e) { ok(false, `${code}: ${e.message}`); continue; }
    ok(f !== undefined, `${code}: no version step read`);
    if (code === 'E143') ok(same(f, VERSION_STORE_E143), `E143: ${JSON.stringify(f)}`);
    if (!c) { t.not_run.push([`the main block's tail on ${code}`, 'its .BIN is not on disk']); continue; }
    ok(f?.flash === c.load + c.len + 32, `${code}: the boot reads 0x${f?.flash.toString(16)}, the block's tail lies at 0x${(c.load + c.len + 32).toString(16)}`);
    ok(isTailOf(c.tail, raw), `${code}: the .BIN's tail is not the unpacked block's`);
    ok(c.version.toString(16).padStart(4, '0') === m.bin.slice(10, 14), `${code}: version 0x${c.version.toString(16)} in ${m.bin}`);
  }
  ok(seen > 0, 'no body unpacked (unpacked/)');
  return t;
}

const PAGE6 = { E143: 'dotted', E146: 'dotted', E147: 'dotted', E148: 'digits' };       // the row's form: "1.9", E148's "1100" (X)
export async function fwversionSession() {
  const t = tester(), { ok } = t;
  t.not_run = [];
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const c = container(MODEL_INFO);
  if (!c) { t.not_run.push([`the firmware version in a session on ${MODEL}`, 'its .BIN is not on disk']); return t; }
  const digits = c.version.toString(16).padStart(4, '0'), dotted = `${digits[0]}.${digits[1]}`;
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ debugApi: true });
  try {
    const lab = () => s.player.session.lab;
    const step = (x) => { const r = s.step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); return r; };
    step('s2'); step('wait:2000');
    const pic = step('card-ls').card.map((f) => f.path).find((p) => /\.JPG$/i.test(p));
    const soft = pic ? step(`exif:${pic}`).exif.Software : null;
    ok(soft?.trimEnd() === `Version ${dotted}`, `${MODEL}: ${pic}'s Exif Software ${JSON.stringify(soft)}, want Version ${dotted}`);
    ok(s.player.stand_ins_in_use().includes('S-FWVERSION'), `${MODEL}: S-FWVERSION not in use`);
    if (PAGE6[MODEL]) {
      const texts = (x) => { lab().draw_log.length = 0; step(x); return lab().draw_log.filter((d) => d.op === 'text' && d.text).map((d) => d.text); };
      step('menu');
      for (let i = 0; i < 4; i++) step('right');
      const row = texts('right'), want = PAGE6[MODEL] === 'dotted' ? dotted : digits;
      ok(row.includes('Firmware Version') && row.includes(want), `${MODEL}: page 6 draws ${JSON.stringify(row)}, want Firmware Version and ${want}`);
      for (let i = 0; i < 5; i++) step('down');
      const page = texts('ok').join(' ');
      ok(page.includes('Firmware Version') && page.includes(dotted), `${MODEL}: the Firmware Version page draws ${JSON.stringify(page)}, want ${dotted}`);
    }
  } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 800)}`); } finally { s.close(); }
  // the controls: starts with no tail, with another version in it, with a tail of another place
  const { loadImage, loadBlock, loadNand, loadRomTail, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { STATE_READ } = await import('../src/lab/mec.mjs');
  const start = (romTail) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), romTail, createHash, wallClock: () => performance.now() / 1000 });
    try {
      pl.open_session();
      return { state: pl.session.lab.call(STATE_READ, { d0: 0xc082, d1: 0, a0: 0 }, null, null, 20000).d0 & 0xffff, used: pl.stand_ins_in_use().includes('S-FWVERSION') };
    } finally { pl.close_session?.(); }
  };
  const edited = (o, v) => { const b = loadRomTail().slice(); b[o] = v; return b; };
  const none = start(null), other = start(edited(17, 0x27));
  ok(none.state === 0 && !none.used, `${MODEL}: control: without a tail the state 0xc082 reads 0x${none.state.toString(16)}, S-FWVERSION in use ${none.used}`);
  ok(other.state === (0x2700 | c.version & 0xff) && other.used, `${MODEL}: control: a tail of version 0x27.. stores 0x${other.state.toString(16)}`);
  const e = thrown(() => start(edited(10, loadRomTail()[10] ^ 0x10)));
  ok(/S-FWVERSION: the tail given is of a block whose tail lies at/.test(e?.message ?? ''), `${MODEL}: control: a tail of another place: ${e?.message ?? 'taken'}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pick = ['--units', '--images', '--session'].filter((x) => process.argv.includes(x)), on = (x) => !pick.length || pick.includes(x);
  let bad = 0;
  const report = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); (r.not_run ?? []).forEach(([w, y]) => notRun(w, y)); bad += r.bad.length; };
  if (on('--units')) report('firmware version: the rule and the tail', fwversionUnits());
  if (on('--images')) report('firmware version: the bodies', fwversionImages());
  if (on('--session')) report(`firmware version in a session (${process.env.OM_EMU_MODEL ?? 'E143'})`, await fwversionSession());
  process.exit(bad ? 1 : 0);
}
