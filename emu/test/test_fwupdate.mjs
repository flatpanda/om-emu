// The camera's own firmware update from a file on the card (docs/hle-gaps/4.7.md 4.7.75; src/lab/fwupdate.mjs,
// src/fw/facts-update.mjs), up to its OK or NG:
//   fwupdateUnits    (no firmware) S-SCPUBOOT's side of the boot loader's protocol: the connection, the date's read; an
//                    address outside the date, an erase, a write, a wrong check byte and a command before the
//                    connection refused; the NACK
//   fwupdateImages   the unpacked bodies: the rule finds the server on E143 (its addresses as read by hand), E146 and
//                    E147, and refuses the other bodies' forms by name
//   fwupdateSession  the process's model (E143, E146, E147) through host/session.mjs, on files made here from the user's
//                    own .BIN by cutting, damaging or renaming, nothing else:
//     offer    which names the Firmware Version page offers (older, equal, 0000 and another folder's not; the higher of
//              two), No (no request), playback afterwards; before a file is looked at a session has none of the labels
//              and has not asked for the whole rule, from then on it has the two tasks' starts
//     letter   the same name with the letter G alone: offered, then not found again: a request of size 0 and NG
//     cut      a 1 MiB cut: the two pictures in turn, the check's 0x3202, NG as the user's own picture record, no
//              write, NG still there after 2 s and the lever's off, which ends the session; with the lever off before
//              the end, its on is the camera's restart
//     blank    1 KiB of zeros ends in OK without a write: OK alone is no evidence of a check
//     flip     the whole file with one bit changed: 0x3211, NG, no write
//     whole    the untouched file: the writes in the order IS controller, images, resources, on-screen data, main
//              program last, each with its block's address, recorded and not done; then OK
//     nack     the same with a sub-CPU whose boot loader refuses the connection: no write and no NG
//     other    another body's file under this body's name: 0x3202, NG, no write
//   node emu/test/test_fwupdate.mjs [--units] [--images] [--session [CASE...]]     (OM_EMU_MODEL=E146 or E147)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { firmwareUpdate, updateSearch } from '../src/fw/facts-update.mjs';
import { STORAGE_E143 } from '../src/fw/facts-const.mjs';
import { fileSystem } from '../src/fw/facts.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { PORTS, SAME } from '../src/fw/ports.mjs';
import { expandImage } from '../src/fw/expand.mjs';
import { BIN_BLOCKS } from '../src/fw/binblocks.mjs';
import { FirmwareUpdate, ScpuBoot, FwUpdateError } from '../src/lab/fwupdate.mjs';
import { REPO, binPin } from '../host/blobs.mjs';
import { notRun } from './testrun.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, not_run: [], ok: (c, m) => { checks++; if (!c) bad.push(m); }, get checks() { return checks; } };
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const SERVED = ['E143', 'E146', 'E147'];

export function fwupdateUnits() {
  const t = tester(), { ok } = t;
  const date = Uint8Array.of(0x20, 0x26, 0x01, 0x02), B = (...x) => Uint8Array.from(x);
  const top = [0x08, 0x03, 0xFF, 0xF8], xor = (a) => a.reduce((x, y) => x ^ y, 0);
  const boot = (o) => new ScpuBoot((a, n) => (a === 0x0803FFF8 && n === 4 ? date : null), o);
  const acked = (b) => b.feed(B(0))[0] === 0x79 && b.feed(B(0x79)).length === 1;
  const connect = (b) => b.feed(B(0x5A))[0] === 0xA5 && acked(b);
  const read = (b, at, n) => {
    b.feed(B(0x5A, 0x11, 0xEE)); acked(b); b.feed(B(...at, xor(at))); acked(b); b.feed(B(n - 1, (n - 1) ^ 0xFF)); acked(b); b.feed(B(0));
    return [...b.feed(new Uint8Array(n))];
  };
  const b = boot();
  ok(connect(b), 'the connection is acknowledged');
  ok(same(read(b, top, 4), [...date]) && same(b.reads, [[0x0803FFF8, 4]]), `the date's read: ${JSON.stringify(b.reads)}`);
  ok(same(read(b, top, 4), [...date]), 'a second read on the same connection');
  const refused = (what, f) => { const c = boot(); connect(c); const e = thrown(() => f(c)); ok(e instanceof FwUpdateError && /S-SCPUBOOT: /.test(e.message), `${what} refused by name: ${e?.message}`); };
  refused('an erase', (c) => c.feed(B(0x5A, 0x44, 0xBB)));
  refused('a write', (c) => c.feed(B(0x5A, 0x31, 0xCE)));
  refused('another read', (c) => read(c, [0x08, 0, 0, 0], 4));
  refused('a wrong complement', (c) => c.feed(B(0x5A, 0x11, 0x11)));
  refused('a wrong address sum', (c) => { c.feed(B(0x5A, 0x11, 0xEE)); acked(c); c.feed(B(...top, 0)); });
  ok(thrown(() => boot().feed(B(0x5A, 0x11, 0xEE))) instanceof FwUpdateError, 'a command before the connection refused');
  const n = boot({ nack: true });
  n.feed(B(0x5A));
  ok(n.feed(B(0))[0] === 0x1F, 'the control: with nack the connection is answered 0x1f');
  // start() on an image whose server the rule refuses: the tasks stay down with a patched image, else its error
  const start = (patch) => { const u = Object.assign(Object.create(FirmwareUpdate.prototype), { lab: { image: new Uint8Array(4096), patch }, access: 0, wanted: true, started: false, down: false, tid: null, effect_on: false, requests: [] }); return [u, thrown(() => { u.tick(); u.tick(); })]; };
  const [kept, none] = start({}), [, stock] = start(null);
  ok(none === null && kept.down && !kept.started && kept.tid === null, `a patched server of another form stays down: ${none?.message}`);
  ok(stock !== null, 'the control: without a patch the rule\'s refusal is thrown');
  return t;
}

// E143's, read by hand in the disassembly
const E143 = { found: 0x5103505f, asked: 0x510351e0, request: 24, flush: 0x510363a6, save: 0x50d0516e, ok: 0x51034c7b, ng: 0x51034d6b, wait: 0x51034e51, loop: 0x51034e79, poll: 0x51036950, cut: 0x51034f2a,
  is: 0x51036510, lens: 0x510364dd, strobe: 0x510364c2, scpu: 0x5103655b, scpu_try: 0x51036bd6 };
export function fwupdateImages() {
  const t = tester(), { ok } = t;
  let seen = 0;
  for (const [code, m] of Object.entries(MODELS)) {
    const file = romPath(m, REPO);
    if (!fs.existsSync(file)) { t.not_run.push([`the update server's rule on ${code}`, 'not unpacked']); continue; }
    seen++;
    const img = expandImage(new Uint8Array(fs.readFileSync(file)), { base: m.image_base, preload: [] });
    const at = (a) => (code === 'E143' ? a : PORTS[code]?.[a] ?? (SAME[code]?.includes(a) ? a : null));
    const access = code === 'E143' ? STORAGE_E143.nand.access : fileSystem(img)?.nand?.access ?? 0;
    let f = null;
    const e = thrown(() => { f = firmwareUpdate(img, { flush: at(0x5004E68A) ?? 0, access, save: at(0x503EEE94) ?? 0 }); });
    if (code === 'E143') ok(e === null && Object.entries(E143).every(([k, v]) => f[k] === v), `E143: ${e?.message ?? JSON.stringify(Object.keys(E143).filter((k) => f[k] !== E143[k]))}`);
    else if (SERVED.includes(code)) ok(e === null && f.verdict.length === 10 && f.ok < f.ng && f.ng < f.wait && f.wait < f.found, `${code}: ${e?.message ?? JSON.stringify(f)}`);
    else ok(/^firmwareUpdate: /.test(e?.message ?? ''), `${code}: its server has another form and is refused by name: ${e?.message ?? JSON.stringify(f)}`);
    if (SERVED.includes(code)) { let s = null; const no = thrown(() => { s = updateSearch(img); }); ok(no === null && s === f?.found, `${code}: updateSearch gives the whole rule's callback: ${no?.message ?? s}`); }
  }
  ok(seen > 0, 'no body unpacked (unpacked/)');
  return t;
}

const LABELS = ['H-FWUPSTART', 'H-EFFECTSTART', 'H-FWUPWAIT', 'S-FWUPDATE', 'S-SCPUBOOT'];
// the parts' order of writing, by the kind in the block's head (binblocks.mjs)
const ORDER = [0x010E, 0x0102, 0x0106, 0x0101, 0x0100];
export async function fwupdateSession(only = []) {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { cardImage, cardFromImage } = await import('../src/lab/sdcard.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { loadNand } = await import('../checks/lib/env.mjs');
  const want = (c) => !only.length || only.includes(c);
  const digits = MODEL.slice(1), now = Number(MODEL_INFO.bin.slice(10, 14)), version = (n) => `E${digits}${String(n).padStart(4, '0')}.BIN`;
  const NEXT = version(now + 100), dotted = (n) => `${Math.floor(n / 1000)}.${Math.floor(n / 100) % 10}`;
  const bin = (code) => [binPin(MODELS[code]) && path.join(REPO, binPin(MODELS[code]).rel), process.env.OM_FW_DIR && path.resolve(process.env.OM_FW_DIR, MODELS[code].bin)].find((f) => f && fs.existsSync(f)) ?? null;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'om-fwupdate-'));
  let blank = null;
  // a session with files on its card: a small file is put on the running camera's card, before the menu opens; a whole
  // .BIN is past that step's limit, and goes on a formatted card's file before the start
  const session = async (files, fn, opts = {}) => {
    const large = files.some(([, b]) => b.length > 1 << 24), card = large ? path.join(work, 'card.omsd') : null;
    if (large) {
      blank ??= cardImage((await formatCard()).card);
      const c = cardFromImage(blank.slice());
      cardPut(c, files.map(([p, bytes]) => ({ path: p, bytes })));
      fs.writeFileSync(card, cardImage(c));
    }
    const s = await openSession({ debugApi: true, ...(card ? { card } : {}) });
    let frame = null;
    const send = s.player.env.onFrame;
    s.player.env.onFrame = (w, h, px, meta) => { frame = { w, h, px: new Uint8Array(px.buffer ?? px, px.byteOffset ?? 0, px.byteLength ?? px.length).slice(), sha: meta.sha16 }; send?.(w, h, px, meta); };
    const x = {
      s, lab: () => s.player.session.lab, up: () => s.player.session?.fwupdate ?? null, frame: () => frame,
      step: (tok) => { const r = s.step(tok); if (!r.ok) throw new Error(`${tok}: ${r.error}`); return r; },
      texts: (tok) => { x.lab().draw_log.length = 0; x.step(tok); return x.lab().draw_log.filter((d) => d.op === 'text' && d.text).map((d) => d.text); },
      put: (p, bytes) => { const f = path.join(work, 'put.bin'); fs.writeFileSync(f, bytes); x.step(`card-put:${p}=${f}`); },
      used: () => LABELS.filter((l) => s.player.stand_ins_in_use().includes(l)),
      page: () => { x.step('menu'); for (let i = 0; i < 5; i++) x.step('right'); for (let i = 0; i < 5; i++) x.step('down'); return x.texts('ok').join(' '); },
      again: () => { x.step('menu'); return x.texts('ok').join(' '); },     // (the menu opens where it was left)
      yes: () => { x.step('ok'); x.step('up'); x.step('ok'); },
    };
    try {
      if (!large) for (const [p, b] of files) x.put(p, b);
      await fn(x);
    } catch (e) { ok(false, `${MODEL} ${opts.name}: ${e.message.slice(0, 900)}`); } finally { s.close(); if (card) fs.rmSync(card, { force: true }); }
  };
  // the user's own picture record (the images block's index: 16-byte rows {address, size} behind the block's head)
  const nand = loadNand(), images = BIN_BLOCKS[MODEL].find(([k]) => k === 0x0102)[1];
  const record = (n) => { const e = new DataView(nand.read(images + 32 + 16 * n, 8).slice().buffer), at = e.getUint32(0, true); const { width, height, components } = decodeJpeg(nand.read(at, e.getUint32(4, true)).slice()); return { width, height, y: components[0].samples }; };
  // the share of points where the frame and the record are both light or both dark
  const alike = (f, r) => {
    let hit = 0, all = 0;
    for (let y = 5; y < f.h; y += 10) for (let x = 5; x < f.w; x += 10) {
      const o = 4 * (y * f.w + x), light = f.px[o] + f.px[o + 1] + f.px[o + 2] > 384;
      const rx = Math.floor((x + 0.5) * r.width / f.w), ry = Math.floor((y + 0.5) * r.height / f.h);
      all++; if (light === r.y[ry * r.width + rx] > 128) hit++;
    }
    return hit / all;
  };
  const best = (f, ns) => ns.map((n) => [n, alike(f, pictures[n] ??= record(n))]).sort((a, b) => b[1] - a[1])[0];
  const pictures = {};
  const cut = (f, n) => { const b = Buffer.alloc(n), h = fs.openSync(f, 'r'); try { fs.readSync(h, b, 0, n, 0); } finally { fs.closeSync(h); } return b; };
  // the end of an update's check, in slices: the picture is published after each
  const finish = (x) => { for (let i = 0; i < 60 && x.up()?.verdict === null; i++) x.step('wait:200'); x.step('wait:200'); return x.up().doc(); };
  const file = bin(MODEL), none = !file ? `${MODEL}'s .BIN is not on disk` : null;
  const zeros = new Uint8Array(1024);
  try {
    if (want('offer')) await session([], async (x) => {
      ok(!x.page().includes('\u2192') && x.up().tid === null && x.up().f === null && same(x.used(), []), `${MODEL}: without a file the page starts nothing and the whole rule is not asked for (${x.used()})`);
      x.step('menu'); x.step('menu'); x.step('wait:300');
      for (const [d, n] of [['OL_SALES', now - 100], ['OL_SALES', now], ['OL_SALES', 0], ['OL_SALES', now + 50], ['DCOLYMP', now + 100]]) x.put(`${d}/${version(n)}`, zeros);
      const older = x.again();
      ok(older.includes(dotted(now)) && !older.includes(dotted(now + 100)) && !older.includes(dotted(now - 100)) && !x.up().running, `${MODEL}: older, equal, 0000, less than 0.1 newer and DCOLYMP's are not offered: ${older}`);
      ok(x.up().tid !== null && same(x.used(), LABELS.slice(0, 2)), `${MODEL}: a file looked at and not offered has the two starts reported: ${x.used()}`);
      x.step('menu'); x.step('menu'); x.step('wait:300');
      x.put(`OL_SALES/${NEXT}`, zeros);
      x.put(`OL_SALES/${version(now + 200)}`, zeros);
      const newer = x.again();
      ok(newer.includes(dotted(now + 200)) && !newer.includes(dotted(now + 100)), `${MODEL}: of two newer files the higher is offered: ${newer}`);
      x.step('ok');
      const back = x.texts('ok');                    // No is the row the question opens on
      ok(!x.up().running && back.includes('Firmware Version') && same(x.used(), LABELS.slice(0, 2)), `${MODEL}: No goes back to the page's row without a request: ${back}`);
      x.step('menu'); x.step('menu'); x.step('play'); x.step('right'); x.step('wait:1000');
      ok(!x.up().effect_on && same(x.used(), LABELS.slice(0, 2)), `${MODEL}: playback afterwards leaves EFFECT's queue to S-MODACK`);
    }, { name: 'offer' });
    if (want('letter')) await session([[`OL_SALES/G${NEXT.slice(1)}`, zeros]], async (x) => {
      const page = x.page();
      x.yes();
      const d = finish(x), [n] = best(x.frame(), [517, 518, 519, 520]);
      ok(page.includes(dotted(now + 100)) && d.verdict === 'NG' && n === 520 && d.requests[0]?.bytes === 0 && same(d.writes, []), `${MODEL}: G's file is offered, not found again and ends in NG with size 0: ${page}; ${n} ${JSON.stringify(d)}`);
    }, { name: 'letter' });
    if (want('cut')) {
      if (none) t.not_run.push([`a cut update file on ${MODEL}`, none]);
      else {
        const part = cut(file, 1 << 20);
        await session([[`OL_SALES/${NEXT}`, part]], async (x) => {
          ok(x.page().includes(dotted(now + 100)), `${MODEL}: the page offers ${dotted(now + 100)}`);
          x.yes();
          const seen = [];
          while (!x.up().serving && seen.length < 9) { x.step('wait:100'); const [n, share] = best(x.frame(), [517, 518, 519, 520]); if (seen.at(-1)?.[0] !== n) seen.push([n, share, x.lab().lab_time() / 1e6]); }
          const gaps = seen.slice(2).map((v, i) => v[2] - seen[i + 1][2]);
          ok(seen.length >= 3 && seen.every(([n, share], i) => (n === 517 || n === 518) && share > 0.97 && (i === 0 || n !== seen[i - 1][0])) && gaps.every((g) => g > 850 && g < 1150), `${MODEL}: 517 and 518 in turn, a second apart: ${JSON.stringify(seen)}`);
          const d = finish(x), [n, share] = best(x.frame(), [517, 518, 519, 520]);
          ok(d.verdict === 'NG' && same(d.codes, ['0x3202']) && same(d.writes, []) && same(d.requests, [{ type: 1, bytes: part.length }]), `${MODEL}: a 1 MiB cut: ${JSON.stringify(d)}`);
          ok(n === 520 && share > 0.97, `${MODEL}: the picture is record 520: ${n}, ${share}`);
          ok(same(x.used(), LABELS.slice(0, 3)), `${MODEL}: in use ${x.used()}`);
          const r = x.step('wait:2000');
          ok(r.update?.verdict === 'NG' && best(x.frame(), [517, 518, 519, 520])[0] === 520, `${MODEL}: NG stays for 2 s`);
          const off = x.step('switch:power=0');
          ok(off.phase === 'off' && x.s.summary().update?.verdict === 'NG', `${MODEL}: the lever's off ends the session: ${off.phase}`);
        }, { name: 'cut' });
        await session([[`OL_SALES/${NEXT}`, part]], async (x) => {
          x.page(); x.yes(); x.step('switch:power=0');
          ok(finish(x).verdict === 'NG', `${MODEL}: the lever's off during the check is only a switch's`);
          const r = x.s.step('switch:power=1');
          ok(!r.ok && /asked for a reset of the camera/.test(r.error), `${MODEL}: the lever's on at the end is the camera's restart: ${String(r.error).slice(0, 200)}`);
        }, { name: 'lever' });
      }
    }
    if (want('blank')) await session([[`OL_SALES/${NEXT}`, zeros]], async (x) => {
      x.page(); x.yes();
      const d = finish(x), [n, share] = best(x.frame(), [517, 518, 519, 520]);
      ok(d.verdict === 'OK' && n === 519 && share > 0.97 && same(d.writes, []), `${MODEL}: control: 1 KiB of zeros ends in OK and writes nothing: ${n} ${JSON.stringify(d)}`);
    }, { name: 'blank' });
    const whole = ['flip', 'whole', 'nack', 'other'].filter(want);
    if (whole.length && none) t.not_run.push([`the whole update file on ${MODEL}`, none]);
    else if (whole.length) {
      const bytes = new Uint8Array(fs.readFileSync(file));
      if (want('flip')) {
        const b = bytes.slice();
        b[b.length >> 1] ^= 1;
        await session([[`OL_SALES/${NEXT}`, b]], async (x) => {
          x.page(); x.yes();
          const d = finish(x);
          ok(d.verdict === 'NG' && same(d.codes, ['0x3211']) && same(d.writes, []) && !x.used().includes('S-FWUPDATE') && !x.up().boot, `${MODEL}: one bit changed: ${JSON.stringify(d)}`);
        }, { name: 'flip' });
      }
      if (want('whole')) await session([[`OL_SALES/${NEXT}`, bytes]], async (x) => {
        x.page(); x.yes();
        const d = finish(x), [n] = best(x.frame(), [517, 518, 519, 520]), loads = new Map(BIN_BLOCKS[MODEL]);
        const hex = (v) => `0x${v.toString(16)}`, parts = d.writes.map((w) => parseInt(w.part.split(' ')[1], 16));
        ok(d.verdict === 'OK' && n === 519 && same(d.codes, ['0x0']), `${MODEL}: the untouched file: ${n} ${JSON.stringify(d)}`);
        ok(same(parts, ORDER) && d.writes[0].part.endsWith('LUKE') && d.writes.slice(1).every((w, i) => w.to === hex(loads.get(ORDER[i + 1]))), `${MODEL}: the writes' order and places: ${JSON.stringify(d.writes)}`);
        ok(/recorded and not done/.test(d.text) && same(x.used(), LABELS), `${MODEL}: ${d.text}; ${x.used()}`);
        ok(same(x.up().boot.log, [0x11]) && same(x.up().boot.reads, [[0x0803FFF8, 4]]), `${MODEL}: the sub-CPU was asked for its date alone: ${JSON.stringify(x.up().boot.log)}`);
        ok(x.step('switch:power=0').phase === 'off', `${MODEL}: the lever's off ends the session`);
      }, { name: 'whole' });
      if (want('nack')) await session([[`OL_SALES/${NEXT}`, bytes]], async (x) => {
        x.up().boot_options = { nack: true };
        x.page(); x.yes();
        const d = finish(x), [n] = best(x.frame(), [517, 518, 519, 520]);
        ok(d.verdict === 'stopped' && same(d.writes, []) && (n === 517 || n === 518) && x.up().boot, `${MODEL}: control: a sub-CPU that refuses the connection: ${n} ${JSON.stringify(d)}`);
        ok(x.step('switch:power=0').phase === 'off' && x.s.summary().update.writes.length === 0, `${MODEL}: the lever's off then ends the session, still without a write`);
      }, { name: 'nack' });
      if (want('other')) {
        const from = MODEL === 'E147' ? 'E143' : 'E147', f = bin(from);
        if (!f) t.not_run.push([`${from}'s update file on ${MODEL}`, `${from}'s .BIN is not on disk`]);
        else await session([[`OL_SALES/${NEXT}`, new Uint8Array(fs.readFileSync(f))]], async (x) => {
          x.page(); x.yes();
          const d = finish(x);
          ok(d.verdict === 'NG' && same(d.codes, ['0x3202']) && same(d.writes, []), `${MODEL}: ${from}'s file under this body's name: ${JSON.stringify(d)}`);
        }, { name: 'other' });
      }
    }
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const flags = ['--units', '--images', '--session'], pick = flags.filter((x) => process.argv.includes(x)), on = (x) => !pick.length || pick.includes(x);
  let bad = 0;
  const report = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); r.not_run.forEach(([w, y]) => notRun(w, y)); bad += r.bad.length; };
  if (on('--units')) report('firmware update: the boot loader and the rule', fwupdateUnits());
  if (on('--images')) report('firmware update: the bodies', fwupdateImages());
  if (on('--session')) report(`firmware update in a session (${process.env.OM_EMU_MODEL ?? 'E143'})`, await fwupdateSession(process.argv.slice(2).filter((x) => !flags.includes(x))));
  process.exit(bad ? 1 : 0);
}
