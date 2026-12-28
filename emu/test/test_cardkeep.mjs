// The kept card (src/lab/cardkeep.mjs, host/card.mjs, web/opfs.mjs; docs/hle-gaps/4.8.md 4.8.44): the players keep the
// card in the first slot between runs, one per model, and never lose or overwrite what is on it by themselves.
//   cardkeepUnits   (pure) when a card is saved (at rest only, also with lab time paused; controls: during a write, too
//                   soon after one, a write of the store in flight), a failed save tried again, a session that ends in the middle of a write;
//                   bin/play.mjs's choice (--card over OM_EMU_CARD over the default); the tests' own players never on
//                   the card the shell names; the file: a damaged one, one of
//                   another size and one with no volume refused and left alone, one changed by something else not
//                   overwritten, one player to a file; the browser's OPFS store: a save cut at each of its steps
//                   leaves a whole card, a damaged one is refused, two Workers never hold the same one
//   cardkeepHost    (firmware) bin/play.mjs with HOME a fresh directory: a picture is on the card after a lens change,
//                   after a server killed without notice and after a clean stop; a switch of model whose kept card or
//                   settings the start would refuse is refused, the session going on; controls: --card off and a --replay
//                   start blank and leave the file; a second player on the same file gets a blank card
//   cardkeepBrowser (firmware and Chrome) web/index.html: a picture is on the card after a reload that gave no notice;
//                   controls: card=0 is blank, another card_size is refused, 'Forget the kept card' leaves none
//   cardkeepSession (firmware, E143) bin/session.mjs --card: a session that ends in the middle of a write leaves the
//                   file as it was; controls: a power off and the same stops all resumed keep the picture; a card another process
//                   holds is refused, at the start and by restart:card=
//   node emu/test/test_cardkeep.mjs [--session] [--host] [--browser]
//                   (OM_EMU_MODEL: the body, E143 by default; no part named: the units)
// Every file is under a scratch directory of the test's: the user's own ~/.om-emu is never read or written.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { SdCard, SECTOR, cardImage, cardFromImage, memoryCard } from '../src/lab/sdcard.mjs';
import { keptCard, QUIET_NS, RETRY_MS, STILL_MS } from '../src/lab/cardkeep.mjs';
import { cardChoice, cardDefault, openKeptCard, holdCard, cardHolder, fileCard, secondCard } from '../host/card.mjs';
import { writeFileAtomic } from '../host/atomic.mjs';
import { readLocal, readCardFile, writeCardFile, fileStamp } from '../host/cardfile.mjs';
import { withCardFiles } from '../src/lab/cardfs.mjs';
import { fileNvram } from '../host/nvram.mjs';
import { replayCardKept, Player } from '../src/lab/player.mjs';
import { Storage } from '../src/lab/storage.mjs';
import * as OPFS from '../web/opfs.mjs';
import { FakeDir, FakeLocks, installFakeOpfs } from './fakeopfs.mjs';
import { fat16Card } from './test_web.mjs';
import { notRun } from './testrun.mjs';
import { testCards, CARD_VARIABLES } from '../checks/lib/cardenv.mjs';

const AS_ROOT = process.getuid?.() === 0, ROOT_WHY = 'run as root: directory permissions do not stop it';
const EMU = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const J = (x) => JSON.stringify(x);
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checker = () => { const r = { checks: 0, bad: [], notes: [] }; r.ok = (c, what) => { r.checks++; if (!c) r.bad.push(what); return !!c; }; return r; };
const thrown = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };
const rejected = async (p) => { try { await p; } catch (e) { return e.message; } return null; };
const sector = (v) => new Uint8Array(SECTOR).fill(v);

export async function cardkeepUnits() {
  const R = checker(), { ok } = R;
  // ---- when a card is saved
  const rig = (put) => {
    const card = new SdCard(), saved = [], notes = [], t = { ms: 0, ns: 0, rest: true };
    const place = { file: 'X', put: put ?? ((b) => { saved.push(b); }) };
    const k = keptCard({ card, place, note: (x) => notes.push(x), now: () => t.ms });
    const st = { lab: { lab_time: () => t.ns }, settled: () => t.rest };
    return { card, saved, notes, t, k, st, step: (ns) => { t.ns += ns; k.tick(st); } };
  };
  {
    const r = rig();
    r.step(QUIET_NS); r.step(QUIET_NS);
    ok(r.saved.length === 0, 'a card nothing wrote to is not saved');
    r.card.writeSector(5, sector(1)); r.step(0); r.step(QUIET_NS - 1);
    ok(r.saved.length === 0, 'control: not saved before QUIET_NS without a write');
    r.card.writeSector(6, sector(2)); r.step(1); r.step(QUIET_NS - 1);
    ok(r.saved.length === 0, 'control: a write starts the wait again');
    r.t.rest = false; r.step(1);
    ok(r.saved.length === 0, 'control: not saved while the card is not at rest');
    r.t.rest = true; r.step(0);
    ok(r.saved.length === 1 && cardFromImage(r.saved[0]).data.size === 2 && !r.card.dirty, `saved once at rest: ${r.saved.length}`);
    r.step(QUIET_NS);
    ok(r.saved.length === 1, 'not saved again without a write');
    // a new session's clock starts again: the wait does too
    r.card.writeSector(7, sector(3)); r.step(0); r.t.ns = 0; r.step(0);
    ok(r.saved.length === 1, 'a new session\'s lab clock does not count as the wait');
    r.k.unsettled();
    ok(r.card.dirty && /ended while the card was being written: X keeps/.test(r.notes.at(-1)), `a session ended in a write: ${r.notes.at(-1)}`);
    // --card-put's wrapper: what the kept card says now, not what it said when it was wrapped
    const w = withCardFiles(r.k, []), torn = w.torn;
    r.k.save();
    ok(torn === true && w.torn === false && w.saved === true, `the wrapped card's torn and saved: ${torn}, then ${w.torn}, ${w.saved}`);
    r.card.writeSector(8, sector(4)); r.k.unsettled(); r.saved.length = 1;
    r.k.tick(null);
    ok(r.saved.length === 1, 'control: the torn card is not saved after that session');
    r.t.ns = 0; r.step(0); r.step(QUIET_NS);
    ok(r.saved.length === 2 && r.k.open() === r.card, 'the next session saves it once at rest');
  }
  {
    // files put by the user (soon): no rest since the last save, though one was in flight; still at rest
    let done = null;
    const r = rig(() => { r.puts = (r.puts ?? 0) + 1; r.t.ms += 100; return new Promise((x) => { done = x; }); });
    const write = (n) => { r.card.writeSector(n, sector(n)); r.step(0); r.step(QUIET_NS); };
    write(1); r.k.soon(); r.t.ms += 100; done(); await r.k.pending();
    r.card.writeSector(2, sector(2)); r.t.rest = false; r.step(0); r.step(QUIET_NS);
    const before = r.puts;
    r.t.rest = true; r.step(0);
    ok(before === 1 && r.puts === 2, `files put by the user are saved at the next rest: ${before}, ${r.puts}`);
    done(); await r.k.pending();
    write(3);
    ok(r.puts === 2, `control: a write of the camera's waits REST times the last save: ${r.puts}`);
  }
  {
    // the player paused: lab time stands still, and only the host's goes on
    const r = rig(), idle = (ms) => { r.t.ms += ms; r.step(0); };
    r.t.ns = 5e9; r.card.writeSector(5, sector(1)); r.step(0); idle(STILL_MS - 1);
    ok(r.saved.length === 0, 'paused, control: not saved before STILL_MS');
    r.t.rest = false; idle(1); idle(10 * STILL_MS);
    ok(r.saved.length === 0, 'paused in the middle of a write, control: not saved');
    r.t.rest = true; r.step(1); r.step(0); idle(STILL_MS - 1);
    ok(r.saved.length === 0, 'control: lab time that moved starts the wait again');
    idle(1);
    ok(r.saved.length === 1 && !r.card.dirty, `paused at rest: saved after STILL_MS: ${r.saved.length}`);
  }
  {
    let fail = true;
    const r = rig(() => { if (fail) throw new Error('disk full'); });
    r.card.writeSector(5, sector(1)); r.step(0); r.step(QUIET_NS);
    ok(r.card.dirty && r.notes.length === 1 && r.notes[0] === 'the card was not kept in X: disk full', `a failed save: ${J(r.notes)}`);
    r.step(QUIET_NS); ok(r.notes.length === 1 && r.card.dirty, 'not tried again at once');
    fail = false; r.t.ms += RETRY_MS; r.k.tick(null);
    ok(!r.card.dirty, 'tried again later, also with no session');
    // the player's end: tried once more at once; not a card written to since it was at rest, nor one that is kept
    ok(r.k.flush() === null && r.notes.length === 1, 'the end, with nothing to save');
    fail = true; r.card.writeSector(6, sector(2)); r.k.save();
    ok(r.k.flush() === 'the card was not kept in X: disk full' && r.card.dirty, 'the end, still full: why');
    fail = false; r.card.writeSector(7, sector(3));
    ok(r.k.flush() === null && r.card.dirty, 'control: written to since, not saved in the middle');
    r.k.save(); fail = true; r.card.writeSector(8, sector(3)); r.k.save(); fail = false;
    ok(r.k.flush() === null && !r.card.dirty && r.notes.at(-1) === 'the card is kept in X now', `the end, with room again: ${r.notes.at(-1)}`);
  }
  {
    // no memory for the copy of the card: as a failed write
    const r = rig(), entries = r.card.data;
    r.card.writeSector(5, sector(1)); r.step(0);
    r.card.data = { size: 2 ** 40 };
    const why = thrown(() => r.step(QUIET_NS));
    ok(why === null && r.card.dirty && r.saved.length === 0 && r.notes.length === 1 && /^the card was not kept in X: /.test(r.notes[0]), `no room for the card's copy: ${why}, ${J(r.notes)}`);
    r.card.data = entries; r.t.ms += RETRY_MS; r.step(0);
    ok(r.saved.length === 1 && !r.card.dirty, `with room again it is saved: ${r.saved.length}`);
  }
  {
    const doors = [], puts = [];
    const r = rig((b) => new Promise((go) => { puts.push(b); doors.push(go); }));
    r.card.writeSector(5, sector(1)); r.k.save(); r.card.writeSector(6, sector(2)); r.k.save(); r.card.writeSector(7, sector(3));
    ok(puts.length === 1 && r.k.pending() !== null, 'one asynchronous write at a time');
    doors[0](); await sleep(1); doors[1](); while (r.k.pending()) await r.k.pending();
    ok(puts.length === 2 && cardFromImage(puts[1]).data.size === 2, 'the second holds the card as it was when it was saved, not as it is when it is written');
  }
  // ---- bin/play.mjs's choice
  const C = (o) => cardChoice({ arg: null, env: null, model: 'E143', ...o }), home = path.join(os.homedir(), '.om-emu');
  ok(C({}).file === path.join(home, 'card-E143.omsd') && !C({}).explicit && C({}).line.startsWith(`play: card kept in ${C({}).file} `), `the default: ${J(C({}))}`);
  ok(C({ build: 'ab'.repeat(32) }).file === path.join(home, 'card-E143-abababab.omsd') && cardDefault('E118') !== cardDefault('E143'), 'a patched build and each model have their own');
  ok(C({ arg: 'off', env: '/x' }).file === null && C({ env: 'off' }).file === null && C({ env: '/x/y' }).file === '/x/y' && C({ arg: 'on', env: 'off' }).file === cardDefault('E143') && C({ arg: '/z', env: '/x' }).file === '/z', '--card over OM_EMU_CARD over the default');
  ok(/--card: on, off or a file/.test(C({ arg: '' }).refuse), '--card with nothing');
  ok(C({ replay: true }).file === null && C({ replay: true, env: '/x' }).file === null && C({ replay: true, env: '/x' }).envIgnored && /--replay/.test(C({ replay: true, arg: '/x' }).refuse) && !C({ replay: true, arg: 'off' }).refuse, '--replay never has a kept card');
  ok(C({ native: false }).file === null && !C({ native: false }).refuse && C({ native: false, arg: 'on' }).refuse, 'a body without the card file system');
  ok(replayCardKept('s.json', J({ card_kept: { sectors: 8, stored: 3 } }))?.stored === 3 && replayCardKept('s.json', J({ inputs: [] })) === null
    && replayCardKept('a/session.jsonl', '', (p) => (p === 'a/session.card.json' ? J({ out: false, kept: { sectors: 8, stored: 3 } }) : null))?.stored === 3, 'a log\'s record of a kept card');
  // ---- the environment of the tests' own play servers (checks/lib/cardenv.mjs): never the caller's cards
  {
    const caller = { HOME: '/h', OM_EMU_CARD: '/u/one', OM_EMU_CARD_SIZE: '64', OM_EMU_CARD2: '/u/two', OM_EMU_CARD2_SIZE: '32' }, cards = (e) => J(CARD_VARIABLES.map((k) => e[k] ?? null)), blank = J(['off', null, null, null]);
    ok(cards(testCards(null, caller)) === blank && cards(testCards({ ...caller, HOME: '/t' }, caller)) === blank && testCards({ ...caller, HOME: '/t' }, caller).HOME === '/t', `the caller's cards do not reach a test's play server: ${cards(testCards({ ...caller, HOME: '/t' }, caller))}`);
    ok(cards(testCards({ ...caller, OM_EMU_CARD: '/t/one', OM_EMU_CARD2: '/t/two' }, caller)) === J(['/t/one', null, '/t/two', null]), 'control: those the test names itself do');
    ok(cards(testCards({ HOME: '/h' }, caller)) === blank, 'an environment without cards gets the blank one');
  }
  // ---- the file
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-cardkeep-'));
  try {
    const file = path.join(tmp, 'sub/card.omsd'), { card: fat } = fat16Card(), image = cardImage(fat), notes = [];
    const k = openKeptCard(file, { note: (x) => notes.push(x) });
    ok(!fs.existsSync(file) && k.open().data.size === 0, 'no file yet: a blank card, nothing written');
    for (const [s, b] of fat.data) k.open().writeSector(s, b);
    k.save();
    ok(same(new Uint8Array(fs.readFileSync(file)), image) && fs.readdirSync(path.dirname(file)).length === 1, 'saved whole, nothing left beside it');
    ok(same(cardImage(openKeptCard(file).open()), image) && openKeptCard(file, { sectors: fat.sectors }).open().sectors === fat.sectors, 'read back');
    const refused = (what, bytes, re, o = {}) => {
      fs.writeFileSync(file, bytes);
      const why = thrown(() => openKeptCard(file, o));
      ok(why !== null && why.includes(file) && re.test(why) && same(new Uint8Array(fs.readFileSync(file)), bytes), `${what}: ${why}`);
    };
    refused('another size refused', image, /is a card of 8 GiB, and the size asked for is 64 GiB/, { sectors: 64 * 2097152 });
    refused('a cut file refused', image.subarray(0, image.length - 7), /is damaged/);
    refused('an empty file refused', new Uint8Array(0), /is damaged/);
    const odd = new SdCard(); odd.writeSector(0, sector(0x41));
    refused('a card with no volume refused (the firmware would format it)', cardImage(odd), /no file system that can be read/);
    // changed by something else since this player read it: left as it is, the card goes on beside it
    fs.writeFileSync(file, image);
    const p = openKeptCard(file, { note: (x) => notes.push(x) }), other = cardImage(new SdCard());
    p.open().writeSector(fat.sectors - 1, sector(9)); p.save();
    ok(fs.readdirSync(path.dirname(file)).length === 1, 'control: this player\'s own file is replaced');
    fs.writeFileSync(file, other);
    p.open().writeSector(fat.sectors - 2, sector(9)); p.save();
    const beside = path.join(path.dirname(file), 'card-2.omsd');
    ok(same(new Uint8Array(fs.readFileSync(file)), other) && fs.existsSync(beside) && p.file === beside && /left as it is/.test(notes.at(-1)), `a changed file is not overwritten: ${notes.at(-1)}`);
    // a write that fails leaves the file and no part of a new one
    const dir = path.dirname(file), before = fs.readFileSync(beside);
    fs.chmodSync(dir, 0o500);
    p.open().writeSector(fat.sectors - 3, sector(9)); p.save();
    fs.chmodSync(dir, 0o700);
    if (AS_ROOT) notRun('a card file that cannot be written, the units', ROOT_WHY);
    else ok(p.open().dirty && same(fs.readFileSync(beside), before) && fs.readdirSync(dir).length === 2, `a failed write: ${notes.at(-1)}`);
    // the second slot's in the player: said, once for each try, and no error; a scripted session's is its error. Both
    // write it at the end
    for (const who of ['player', 'session']) {
      const f = path.join(dir, `${who}.omsd`), said = [], fc = fileCard(f, { who, note: (x) => said.push(x) }), c = fc.open();
      for (const [s, b] of fat.data) c.writeSector(s, b);
      fs.chmodSync(dir, 0o500);
      let why = null, end = null;
      try { why = thrown(() => fc.save(c)); end = fc.flush(); } finally { fs.chmodSync(dir, 0o700); }
      const now = fc.flush();
      if (!AS_ROOT) {
        ok((why === null) === (who === 'player') && said.filter((x) => /^the card was not kept in .*EACCES/.test(x)).length === (who === 'player' ? 1 : 0) && /^the card was not kept in .*EACCES/.test(end ?? '') && ![...said, why, end].some((x) => /\.tmp/.test(x ?? '')), `a ${who}'s card in a file that cannot be written: ${J([why, end, said])}`);
        ok(now === null && !c.dirty && fs.readFileSync(f).equals(image) && fc.flush() === null, `and at the end, once it can: ${J([now, said.at(-1)])}`);
      }
      fs.rmSync(f, { force: true });
    }
    // a session's card in a file (session.mjs --card, OM_EMU_CARD2), in either slot: saved at the session's end at rest
    // only, else the file stays and the card goes on in the next session of the run
    for (const slot of [1, 2]) {
      const f = path.join(tmp, `slot${slot}.omsd`), said = [], fc = fileCard(f, { note: (x) => said.push(x) }), c = fc.open();
      const end = (rest, host = fc) => Storage.prototype.close.call(Object.assign(Object.create(Storage.prototype), { settled: () => rest, card: slot === 1 ? c : new SdCard(), host: slot === 1 ? host : null, second: slot === 2 ? { host, card: c } : null }));
      for (const [s, b] of fat.data) c.writeSector(s, b);
      end(true);
      const good = fs.readFileSync(f);
      ok(said.length === 0 && good.equals(image), `slot ${slot}: saved at rest`);
      c.writeSector(fat.sectors - 1, sector(9)); end(false);
      ok(fs.readFileSync(f).equals(good) && said.length === 1 && /ended while the card was being written: .*slot. keeps the card/.test(said[0].replace('.omsd', '')), `slot ${slot}: a session ended in the middle of a write leaves the file: ${J(said)}`);
      ok(fc.open() === c && c.dirty, `slot ${slot}: the next session has the card as it is in the slot`);
      end(true);
      ok(cardFromImage(new Uint8Array(fs.readFileSync(f))).data.has(fat.sectors - 1), `slot ${slot}: saved at that one's end at rest`);
      let mem = null;
      c.writeSector(fat.sectors - 2, sector(9)); end(false, { open: () => c, save: (x) => { mem = x; } });
      ok(mem === c, `slot ${slot}, control: a card in memory is handed on as it stands`);
    }
    // a session on a player's card: each saves its own, and the later save does not take the other's place
    {
      const f = path.join(tmp, 'both.omsd'), said = [];
      fs.writeFileSync(f, image);
      const p2 = openKeptCard(f), s2 = withCardFiles(fileCard(f, { note: (x) => said.push(x) }), []), pc = p2.open(), sc = s2.open();
      sc.writeSector(fat.sectors - 9, sector(8)); s2.save(sc);
      ok(said.length === 0 && s2.file === f, 'control: a session\'s own file is replaced');
      const p3 = openKeptCard(f);
      p3.open().writeSector(fat.sectors - 1, sector(9)); p3.save();
      const player = fs.readFileSync(f);
      sc.writeSector(fat.sectors - 2, sector(9)); s2.save(sc);
      const own = path.join(tmp, 'both-2.omsd');
      ok(fs.readFileSync(f).equals(player) && s2.file === own && cardFromImage(new Uint8Array(fs.readFileSync(own))).data.has(fat.sectors - 2) && /while this session ran, and is left as it is/.test(said[0] ?? ''), `the player's save stays, the session's goes beside it: ${J(said)}`);
      pc.writeSector(fat.sectors - 3, sector(9)); p2.save();
      ok(fs.readFileSync(f).equals(player) && p2.file === path.join(tmp, 'both-3.omsd'), 'and a player\'s likewise');
      // bin/card.mjs: read, changed, and the file replaced by a player's save meanwhile
      const was = fileStamp(f), edit = readCardFile(f);
      writeCardFile(f, edit, was); const again = fileStamp(f);
      p3.open().writeSector(fat.sectors - 4, sector(9)); fs.writeFileSync(f, cardImage(p3.open()));
      const now = fs.readFileSync(f), why = thrown(() => writeCardFile(f, edit, again));
      ok(/something else changed it meanwhile/.test(why ?? '') && fs.readFileSync(f).equals(now), `card.mjs leaves a card changed since it read it; control: one that is as it was is replaced: ${why}`);
    }
    // a session that ends in a write runs on until the card is at rest (Player.card_settle): a card in a file, in
    // either slot; not one in memory, nor after an error or a debug stop's end inside a call
    const ran = (o = {}) => {
      const c = new SdCard(), host = fileCard(path.join(tmp, 'none.omsd')); c.writeSector(1, sector(1));
      let t = 0;
      const session = { storage: { card: o.second ? new SdCard() : c, second: o.second ? { card: c } : null, settled: () => t >= 5e6 }, lab: { lab_time: () => t }, idle_slice: (to) => { t = to; } };
      Player.prototype.card_settle.call({ session, env: o.second ? { card2: host } : { card: o.memory ? memoryCard() : host }, phase: 'running', unwound: false, ...o.pl });
      return t;
    };
    ok(ran() >= 5e6 && ran({ second: true }) >= 5e6, 'a session with a card in a file runs on until it is at rest');
    ok(ran({ memory: true }) === 0 && ran({ pl: { phase: 'error' } }) === 0 && ran({ pl: { unwound: true } }) === 0, 'controls: not for a card in memory, after an error, or where a debug stop ended it');
    // a card larger than node takes in one read or write (2^31 - 1 bytes; here a node that takes 10 MiB), and the same
    // for a file of the user's to put on it
    const huge = path.join(tmp, 'huge.omsd'), many = new SdCard(), CALL = 10 << 20;
    for (const [s, b] of fat.data) many.data.set(s, b);
    for (let i = 0; i < 45000; i++) many.data.set(8000000 + i, sector(1 + (i & 127)));
    const whole = cardImage(many), over = (n) => { if (n > CALL) throw new RangeError(`ERR_OUT_OF_RANGE ${n}`); };
    const real4 = { writeFileSync: fs.writeFileSync, readFileSync: fs.readFileSync, writeSync: fs.writeSync, readSync: fs.readSync };
    let back = null, session = null, local = null, one = null;
    try {
      fs.writeFileSync = (f, d, ...x) => { over(d.length); return real4.writeFileSync(f, d, ...x); };
      fs.readFileSync = (f, ...x) => { over(fs.statSync(f).size); return real4.readFileSync(f, ...x); };
      fs.writeSync = (fd, d, o, n, ...x) => { over(n); return real4.writeSync(fd, d, o, n, ...x); };
      fs.readSync = (fd, d, o, n, ...x) => { over(n); return real4.readSync(fd, d, o, n, ...x); };
      const hk = openKeptCard(huge, { note: (x) => notes.push(x) });
      for (const [s, b] of many.data) hk.open().data.set(s, b);
      hk.save();
      back = openKeptCard(huge).open(); session = fileCard(huge).open();
      one = thrown(() => writeFileAtomic(path.join(tmp, 'one'), whole));
    } catch (e) { notes.push(e.message); } finally { Object.assign(fs, real4); }
    ok(whole.length > 2 * CALL && back?.data.size === many.data.size && session?.data.size === many.data.size && fs.readFileSync(huge).equals(whole), `a card in parts, the file's bytes the same as in one piece: ${J([whole.length, many.data.size, back?.data.size, session?.data.size, notes.at(-1)])}`);
    ok(/ERR_OUT_OF_RANGE/.test(one ?? ''), 'control: in one piece this node refuses it');
    try { local = readLocal(huge, 1); } catch { /* none */ }
    ok(local && same(local.subarray(0, 4096), whole.subarray(0, 4096)) && Buffer.from(local.buffer).equals(whole), 'a large file of the user\'s read');
    for (const f of [huge, path.join(tmp, 'one')]) fs.rmSync(f, { force: true });
    // one player to a file
    const lock = `${file}.lock`, h = holdCard(file);
    ok(h.release && holdCard(file).release && fs.readFileSync(lock, 'utf8') === String(process.pid), 'held, and again by the same process (a restart keeps it)');
    h.release(); ok(!fs.existsSync(lock), 'released');
    fs.writeFileSync(lock, String(process.ppid)); ok(holdCard(file).pid === process.ppid, 'another running process holds it');
    fs.utimesSync(lock, 1, 1); ok(holdCard(file).release, 'a lock from before the machine\'s start is taken over');
    const gone = spawnSync(process.execPath, ['-e', '']).pid;
    fs.writeFileSync(lock, String(gone)); ok(holdCard(file).release && fs.readFileSync(lock, 'utf8') === String(process.pid), 'a lock whose process is gone is taken over');
    // two at once onto a lock left behind: the other one took it over between this one's look at it and its removal (its
    // process is the one asked for by process.kill), so it holds; the lock is never there without its process in it, and
    // a file system without hard links takes it too
    {
      const { kill } = process, { linkSync, writeFileSync } = fs, left = () => { fs.rmSync(lock, { force: true }); writeFileSync(lock, String(gone)); };
      let two = null, seen = null, bare = [], put = [];
      left();
      process.kill = (pid, s) => { if (pid === gone) { fs.rmSync(lock); writeFileSync(lock, String(process.ppid)); } return kill.call(process, pid, s); };
      try { two = holdCard(file); seen = fs.readFileSync(lock, 'utf8'); } finally { process.kill = kill; }
      ok(two.pid === process.ppid && seen === String(process.ppid), `a lock another player just took over is its own: ${J(two)}, ${seen} in it`);
      left();
      fs.writeFileSync = (f, ...x) => { put.push(f); return writeFileSync(f, ...x); };
      try { holdCard(file); } finally { fs.writeFileSync = writeFileSync; }
      ok(put.length > 0 && !put.includes(lock), `the lock is written before it has its name: ${J(put)}`);
      left();
      fs.linkSync = () => { throw Object.assign(new Error('no links'), { code: 'ENOTSUP' }); };
      try { bare = [holdCard(file).lock, fs.readFileSync(lock, 'utf8'), holdCard(file).lock]; } finally { fs.linkSync = linkSync; }
      ok(J(bare) === J([lock, String(process.pid), lock]), `without hard links: ${J(bare)}`);
      // a file system where a renamed file has another inode number: the lock moved aside is still the one judged
      left();
      const { statSync } = fs;
      let looks = 0, moved = null;
      fs.statSync = (...x) => { if (++looks > 50) throw new Error('the lock is judged again and again'); return Object.assign(statSync(...x), { ino: looks }); };
      try { moved = holdCard(file).lock; } catch (e) { moved = e.message; } finally { fs.statSync = statSync; }
      ok(moved === lock && fs.readFileSync(lock, 'utf8') === String(process.pid), `a stale lock with another inode number once renamed: ${moved}`);
      ok(!fs.readdirSync(tmp).some((f) => f.startsWith(`${path.basename(lock)}.`)), `nothing left beside the lock: ${fs.readdirSync(tmp)}`);
    }
    // a symbolic link to a card on another disk: the card it names is saved, the link stays (the session's card and
    // the settings' file too), and both names have one lock
    const far = path.join(tmp, 'far'), real = path.join(far, 'real.omsd'), link = path.join(tmp, 'link.omsd'), via = path.join(tmp, 'via.omsd');
    const linked = () => fs.lstatSync(link).isSymbolicLink() && fs.lstatSync(via).isSymbolicLink() && fs.readdirSync(far).join() === 'real.omsd';
    const has = (s) => cardFromImage(new Uint8Array(fs.readFileSync(real))).data.has(s);
    fs.mkdirSync(far); fs.symlinkSync('link.omsd', via); fs.symlinkSync('far/real.omsd', link);
    const lk = openKeptCard(via);
    for (const [s, b] of fat.data) lk.open().writeSector(s, b);
    lk.save();
    ok(linked() && has(0), 'a link to a card that is not there yet: made where the link says, the link kept');
    lk.open().writeSector(fat.sectors - 1, sector(9)); lk.save();
    const fc = fileCard(via), fcc = fc.open();
    fcc.writeSector(fat.sectors - 2, sector(9)); fc.save(fcc);
    ok(linked() && has(fat.sectors - 1) && has(fat.sectors - 2), 'a kept card and a session\'s card saved through a link');
    const lh = holdCard(via);
    ok(fs.existsSync(`${real}.lock`) && cardHolder(real, 0)?.pid === process.pid && cardHolder(link, 0)?.pid === process.pid, 'a hold by the link holds the card itself');
    lh.release();
    ok(/a card of its own/.test(thrown(() => secondCard(link, undefined, real)) ?? '') && secondCard(file, undefined, real).card2, 'the first slot\'s card is not the second\'s by a link either; control: another card is');
    const loop = path.join(tmp, 'loop'); fs.symlinkSync('loop', loop);
    ok(/ELOOP/.test(thrown(() => writeFileAtomic(loop, 'x')) ?? '') && fs.lstatSync(loop).isSymbolicLink(), 'a link to itself is refused and left');
    const nvLink = path.join(tmp, 'nv.json'), nvReal = path.join(far, 'nv.json');
    fs.symlinkSync(nvReal, nvLink); fileNvram(nvLink).saveScpu({ 0: 1 });
    ok(fs.lstatSync(nvLink).isSymbolicLink() && fs.existsSync(nvReal), 'the settings saved through a link');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  // ---- the browser's store, on an OPFS in memory
  const root = new FakeDir().seed({ [`firmware-${MODEL}/manifest.json`]: '{}', 'card-E999/card-a.json': '{}' }), restore = installFakeOpfs(root, new FakeLocks());
  const awake = setInterval(() => {}, 1000);           // (node's AbortSignal.timeout does not keep the process alive)
  try {
    const A = new Uint8Array([1, 2, 3]), B = new Uint8Array([4, 5, 6, 7]), D = OPFS.CARD_DIR, files = () => [...(root.entries.get(D)?.entries.keys() ?? [])].sort().join();
    ok(await OPFS.loadCard() === null && !root.entries.has(D), 'none kept: null, nothing made');
    const a = await OPFS.storeCard(A, null), la = await OPFS.loadCard();
    ok(same(la.bytes, A) && la.slot === a.slot && files() === 'card-a.json,card-a.omsd', `the first save: ${files()}`);
    // the second save cut after each of its OPFS calls: the card is the first or the second, whole
    const seen = [];
    for (let cut = 0; cut < 40; cut++) {
      const d = root.entries.get(D), keep = new Map([...d.entries].map(([n, f]) => [n, f.bytes]));
      let left = cut, ended = true;
      const wrapped = ['getFileHandle', 'removeEntry'], orig = wrapped.map((n) => d[n]);
      wrapped.forEach((n, i) => { d[n] = function (...x) { if (left-- <= 0) throw new Error('the tab is gone'); return orig[i].apply(this, x); }; });
      try { await OPFS.storeCard(B, la); } catch { ended = false; }
      wrapped.forEach((n) => { delete d[n]; });
      const now = await OPFS.loadCard();
      seen.push(same(now?.bytes ?? [], A) ? 'A' : same(now?.bytes ?? [], B) ? 'B' : `? ${J(now)}`);
      if (ended) break;
      d.entries.clear();
      for (const [n, b] of keep) (await d.getFileHandle(n, { create: true })).bytes = b;
    }
    ok(/^A+B+$/.test(seen.join('')) && files() === 'card-b.json,card-b.omsd', `a save cut at each step: ${seen.join('')}; then ${files()}`);
    // the control: an image written over the kept one in place, cut in the middle, is refused, not taken as a card
    root.entries.get(D).entries.get('card-b.omsd').bytes = B.slice(0, 2);
    const why = await rejected(OPFS.loadCard());
    ok(why?.includes(`OPFS ${D}/card-b.omsd is damaged`) && files() === 'card-b.json,card-b.omsd', `a damaged one refused and left: ${why}`);
    const pdir = OPFS.cardDir('cd'.repeat(32));
    await OPFS.storeCard(A, null, pdir);
    ok(pdir === `${D}-cdcdcdcd` && J(await OPFS.clearCard()) === J([D, pdir]) && root.entries.has(`firmware-${MODEL}`) && root.entries.has('card-E999') && await OPFS.loadCard() === null, 'forgotten: this model\'s, the patched builds\' too, nothing else');
    const h1 = await OPFS.holdCard(D, 50), h2 = await OPFS.holdCard(D, 50), h3 = await OPFS.holdCard(pdir, 50);
    ok(h1.release && /another tab/.test(h2.why ?? '') && h3.release, `one tab to a card: ${J([h1, h2, h3])}`);
    h1.release(); await sleep(1);
    ok((await OPFS.holdCard(D, 50)).release, 'free again once released');
  } finally { clearInterval(awake); restore(); }
  return R;
}

// ---- the player's inputs, over send(input) -> the result's error or null
const SHOT = [{ type: 'scene', change: { liveview: true } }, { type: 'token', token: 'WAIT:100' }, { type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' },
  { type: 'token', token: 'WAIT:700' }, { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }];
const pictures = (doc) => (doc.files ?? []).filter((f) => !f.dir && /^DCIM\//.test(f.path)).map((f) => [f.path, f.size]);

// The insertion formats a card the firmware finds no file system on; a kept card with something on it, and a scripted
// session's card file (host/card.mjs fileCard), is left alone, the session stopped with its file's name (the control: the
// same card given by a host that keeps it in no file is formatted)
async function guard({ ok }) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const file = path.join(EMU, `out/test-cardkeep-guard-${process.pid}.omsd`), image = () => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  for (const kept of [true, false, 'file']) {
    const card = new SdCard(), puts = [];
    card.data.set(0, sector(0x41)); card.data.set(9000000, sector(0x42));
    const host = kept ? keptCard({ card, place: { file: 'KEPT', put: (b) => { puts.push(b); } } }) : { open: () => card, save() {} };
    if (kept === 'file') { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, cardImage(card)); }
    const given = kept === 'file' ? fileCard(file) : host, was = kept === 'file' ? image() : null;
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: given });
    let why = null;
    try { pl.open_session(); } catch (e) { why = e.message; } finally { try { pl.close_session(); } catch { /* closed */ } }
    const there = card.data.size === 2 && card.data.get(0)?.[0] === 0x41;
    if (kept === 'file') {
      ok(why?.includes(`the kept card ${file}`) && image() === was && given.open().data.size === 2, `a card file the firmware would format is left alone: ${why?.slice(0, 300)}, ${image() === was ? 'its bytes the same' : 'written over'}`);
      fs.rmSync(file, { force: true });
    } else if (kept) ok(/the kept card KEPT/.test(why ?? '') && there && puts.length === 0, `a kept card the firmware would format is left alone: ${why?.slice(0, 200)}, ${card.data.size} sectors, ${puts.length} saves`);
    else ok(why === null && !there, `control: a card not kept is formatted: ${why}, ${card.data.size} sectors`);
  }
}

// A scripted session's card file (bin/session.mjs --card) on E143: a picture is on it after a power off; a session that
// ends at a debug stop in the middle of the picture's write (0x508ad03c, the fifth stop) leaves the file as it was and
// says so; control: resumed past the last stop there, the picture written, the file has it
export async function cardkeepSession() {
  const R = checker(), { ok } = R;
  if (MODEL !== 'E143') { R.not_run = 'the stop inside the write is E143\'s'; return R; }
  const scratch = path.join(EMU, `out/test-cardkeep-session-${process.pid}`), at = (n) => path.join(scratch, n);
  fs.rmSync(scratch, { recursive: true, force: true });
  fs.mkdirSync(scratch, { recursive: true });
  const { openVolume } = await import('../refs/volume.mjs');
  const env = { ...process.env, OM_EMU_MODEL: MODEL }, run = (...args) => spawnSync(process.execPath, args, { env, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });
  const session = (card, ...tokens) => { const r = run(path.join(EMU, 'bin/session.mjs'), '--model', MODEL, '--nvram', 'off', '--card', card, ...tokens); return { ...r, sum: JSON.parse(r.stdout.trim().split('\n').pop() || 'null') }; };
  const holds = (f) => { const c = cardFromImage(new Uint8Array(fs.readFileSync(f))), v = openVolume((l, n) => c.read(l, n)); return { pictures: v.list(v.find('DCIM/100OMSYS')).filter((e) => /\.JPG$/.test(e.name)).length, bad: v.check() }; };
  try {
    const card = at('card.omsd'), made = run(path.join(EMU, 'bin/card.mjs'), 'new', card, '--model', MODEL);
    const one = session(card, 'wait:1500', 's2', 'power:off'), a = holds(card), good = fs.readFileSync(card);
    ok(made.status === 0 && one.status === 0 && a.pictures === 1 && !a.bad.length && !one.sum.card_notes, `a picture, then power off: ${made.status} ${one.status} ${J(a)} ${one.stderr.slice(-300)}`);
    ok(!fs.existsSync(`${card}.lock`), 'no lock left');
    // a session's end that cannot write the card: its step fails, and the run's end writes it once it can
    if (AS_ROOT) notRun('a card file that cannot be written at a session\'s step', ROOT_WHY);
    else {
      const { openSession } = await import('../host/session.mjs'), dir = at('hard'), f = path.join(dir, 'card.omsd');
      fs.mkdirSync(dir); fs.copyFileSync(card, f);
      const s = await openSession({ model: MODEL, nvram: 'off', card: f, quiet: true });
      let last = null;
      try {
        await s.run(['wait:1500', 's2']); fs.chmodSync(dir, 0o500);
        try { last = await s.run(['power:off']); } finally { fs.chmodSync(dir, 0o700); }
      } finally { last = await s.close(); }
      const h = holds(f);
      ok(last.ok === false && /EACCES/.test(last.failed?.message ?? '') && h.pictures === 2 && !h.bad.length && last.card_notes?.at(-1) === `the card is kept in ${f} now`, `a card that could not be written at a step: ${J(last.failed)} ${J(h)} ${J(last.card_notes)}`);
    }
    // a card a running player holds (its lock, here this process's): refused before the boot, and by a restart onto it
    fs.writeFileSync(`${card}.lock`, String(process.pid));
    const taken = session(card, 'wait:1'), other = at('other.omsd');
    ok(taken.status === 1 && /is in use by another player or session \(process \d+/.test(taken.stderr) && taken.sum.ok === false, `a card in use refused: ${taken.status} ${taken.stderr.slice(-300)}`);
    fs.copyFileSync(card, other);
    const onto = session(other, 'wait:1', `restart:card=${card}`);
    ok(onto.status === 1 && /in use by another player or session/.test(onto.sum.failed?.message ?? '') && fs.readFileSync(card).equals(good) && !fs.existsSync(`${other}.lock`), `and by a restart: ${onto.status} ${J(onto.sum.failed)}`);
    fs.rmSync(`${card}.lock`);
    for (const [name, stops] of [['cut', 5], ['whole', 14]]) {
      const f = at(`${name}.omsd`);
      fs.copyFileSync(card, f);
      const r = session(f, 'wait:1500', 'break:0x508AD03C', 's2', ...Array(stops).fill('resume')), h = holds(f);
      ok(r.status === 0 && !!r.sum.ended_at_stop === (name === 'cut') && !h.bad.length, `${name}, after ${stops} stops: ${r.status} ${J(h)} ${r.stderr.slice(-300)}`);
      if (name === 'cut') ok(fs.readFileSync(f).equals(good) && /ended while the card was being written/.test(r.stderr) && r.sum.card_notes?.length === 1, `a session ended in the middle of a write leaves the file: ${J(h)} ${J(r.sum.card_notes)}`);
      else ok(h.pictures === 2 && !r.sum.card_notes, `control: once written it is kept: ${J(h)} ${J(r.sum.card_notes)}`);
    }
  } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
  return R;
}

export async function cardkeepHost() {
  const R = checker(), { ok } = R, scratch = path.join(EMU, `out/test-cardkeep-${MODEL}-${process.pid}`), home = path.join(scratch, 'home');
  fs.rmSync(scratch, { recursive: true, force: true });
  fs.mkdirSync(home, { recursive: true });
  process.env.OM_CHECK_OUT = scratch;
  const { Play } = await import('../checks/lib/playhttp.mjs');
  const env = { ...process.env, HOME: home, OM_EMU_MODEL: MODEL };
  for (const k of ['OM_EMU_CARD', 'OM_EMU_CARD_SIZE', 'OM_EMU_CARD2', 'OM_EMU_CARD2_SIZE', 'OM_EMU_NVRAM']) delete env[k];
  const file = path.join(home, `.om-emu/card-${MODEL}.omsd`), bytes = () => (fs.existsSync(file) ? fs.readFileSync(file) : Buffer.alloc(0));
  const open = (tag, args = [], e = env) => Play.open(tag, args, { env: e, cardFromEnv: true });
  // a session with --out refuses a lens change: this one's logs go to the default place, removed at the end
  class NoOut extends Play { start(cmd) { const i = cmd.indexOf('--out'); super.start([...cmd.slice(0, i), ...cmd.slice(i + 2)]); } }
  const card = (pl) => pl.get('/api/card');
  const shot = async (pl) => { for (const i of SHOT) await pl.input(i); };
  const lineOf = (pl) => pl.lines.find((l) => /^play: card /.test(l)) ?? null;
  const withPlay = async (pl, fn) => { try { return await fn(pl); } finally { await pl.close(); } };
  let first, second, log;
  try {
    await guard(R);
    // 1. a picture, saved while the session runs; a server killed without notice
    let pl = await open('first');
    try {
      ok(lineOf(pl)?.startsWith(`play: card kept in ${file} `) && (await pl.get('/api/session')).card === file, `the default's line: ${lineOf(pl)}`);
      await shot(pl);
      first = pictures(await card(pl));
      ok(first.length === 1, `a picture: ${J(first)}`);
      const end = Date.now() + 60000;
      let v = null;
      while (Date.now() < end) {
        if (bytes().length) { const c = cardFromImage(new Uint8Array(bytes())); v = (await import('../refs/volume.mjs')).openVolume((l, n) => c.read(l, n)); if (v.find(first[0][0])) break; }
        await sleep(200);
      }
      ok(v?.find(first[0]?.[0]) && v.check().length === 0, `the running session kept it, the volume whole: ${J(v?.check())}`);
    } finally { pl.signal('SIGKILL'); await pl.exited; }
    // 2. it is there; a second picture, and at once a lens change (the server restarts itself) where the body has a mount
    let two = null;
    await withPlay(two = await NoOut.open('second', [], { env, cardFromEnv: true }), async (p) => {
      ok(J(pictures(await card(p))) === J(first), `after a kill: ${J(pictures(await card(p)))}`);
      // another player on the same file meanwhile: a blank card, the file asked for by name refused
      await withPlay(await open('other'), async (q) => ok(/is in use by another player/.test(lineOf(q)) && pictures(await card(q)).length === 0, `a second player: ${lineOf(q)}`));
      const named = spawnSync(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--no-browser', '--card', file, '--out', path.join(scratch, 'named')], { env, encoding: 'utf8', timeout: 120000 });
      ok(named.status === 1 && /is in use by another player/.test(named.stderr), `and by name: ${named.status} ${named.stderr.slice(0, 200)}`);
      await shot(p);
      const lens = await p.get('/api/lens');
      if (lens.mount === false) { R.notes.push(`${MODEL}: no lens mount, the lens change left out`); return; }
      const n0 = p.lines.length, r = JSON.parse(Buffer.from((await p.req('POST', '/api/lens', { lens: 'olympus-12-50-3.5-6.3' }))[2]).toString());
      ok(r.switching === true, `the lens change: ${J(r)}`);
      const end = Date.now() + 90000;
      while (Date.now() < end && !p.lines.slice(n0).some((l) => l === 'Ctrl+C to quit')) await sleep(100);
      await p.wait_phase((s) => s.phase === 'running', 120);
      second = pictures(await card(p));
      ok(second.length === 2 && J(second[0]) === J(first[0]), `after the lens change: ${J(second)}`);
    });
    for (const l of two.lines) { const m = /^play: stopped; session log (.*)\/session\.json$/.exec(l); if (m) fs.rmSync(m[1], { recursive: true, force: true }); }
    // (a switch of model: refused while this session runs where the other model's start would refuse what it keeps, or
    // with --card-put; then taken, and the card of the model left is free)
    const next = MODEL === 'E146' ? 'E147' : 'E146', keeps = (n) => path.join(home, `.om-emu/${n}`), local = path.join(scratch, 'x.bin');
    const ask = async (p) => { const r = await p.req('POST', '/api/model', { model: next }); return [r[0], Buffer.from(r[2]).toString()]; };
    const nvramToo = { env, cardFromEnv: true, nvramFromEnv: true }, sw = await NoOut.open('switch', [], nvramToo);
    await withPlay(sw, async (p) => {
      for (const [name, why] of [[`card-${next}.omsd`, /is damaged/], [`nvram-${next}.json`, /S-NVRAM /]]) {
        fs.writeFileSync(keeps(name), 'not one of the lab\'s files');
        const [status, text] = await ask(p);
        ok(status === 409 && why.test(text) && text.includes(name) && (await p.status()).phase === 'running', `a switch to ${next} with a broken ${name}: ${status} ${text.slice(0, 300)}`);
        fs.rmSync(keeps(name));
      }
      const n0 = p.lines.length, [status, text] = await ask(p), end = Date.now() + 90000;
      while (Date.now() < end && !p.lines.slice(n0).some((l) => l === 'Ctrl+C to quit')) await sleep(100);
      await p.wait_phase((s) => s.phase === 'running', 120);
      ok(status === 200 && (await p.get('/api/session')).card === keeps(`card-${next}.omsd`) && !fs.existsSync(`${file}.lock`), `the switch with neither: ${status} ${text.slice(0, 200)}, ${file}.lock ${fs.existsSync(`${file}.lock`)}`);
    });
    fs.writeFileSync(local, 'x');
    const put = await NoOut.open('switch-put', ['--card-put', `X.BIN=${local}`], { env, cardFromEnv: true });
    await withPlay(put, async (p) => { const [status, text] = await ask(p); ok(status === 409 && /--card-put cannot switch/.test(text), `a switch with --card-put: ${status} ${text.slice(0, 200)}`);
      // a lens change restarts the server with the same options: the file stays as the card has it (the camera may have
      // written to it; here the local one is changed, which only a second put would show), and a switch is still refused
      if ((await p.get('/api/lens')).mount === false) return;
      const has = async () => Buffer.from((await p.req('GET', '/api/card/file?path=X.BIN'))[2]).toString(), before = await has(), n0 = p.lines.length;
      fs.writeFileSync(local, 'again');
      const lens = JSON.parse(Buffer.from((await p.req('POST', '/api/lens', { lens: 'olympus-12-50-3.5-6.3' }))[2]).toString()), end = Date.now() + 90000;
      while (Date.now() < end && !p.lines.slice(n0).some((l) => l === 'Ctrl+C to quit')) await sleep(100);
      await p.wait_phase((s) => s.phase === 'running', 120);
      const after = await has(), [again] = await ask(p);
      ok(lens.switching === true && before === 'x' && after === 'x' && p.lines.slice(n0).some((l) => /^play: --card-put: not again/.test(l)) && again === 409, `--card-put after a lens change: ${before}, then ${after}; a switch ${again}`);
    });
    for (const l of [...sw.lines, ...put.lines]) { const m = /^play: stopped; session log (.*)\/session\.json$/.exec(l); if (m) fs.rmSync(m[1], { recursive: true, force: true }); }
    // 3. after a clean stop, and with no lock left
    ok(!fs.existsSync(`${file}.lock`), 'a clean stop leaves no lock');
    const kept = bytes();
    pl = await open('third', ['--idle', 'off']);
    await withPlay(pl, async (p) => { ok(pictures(await card(p)).length === 2, `after a restart of the server: ${J(pictures(await card(p)))}`); });
    log = path.join(pl.out, 'session.json');
    ok(JSON.parse(fs.readFileSync(log, 'utf8')).card_kept?.stored > 0, 'session.json records that the start was not blank');
    // a third picture with lab time paused (--idle off): kept although no lab time passes after it
    await withPlay(await open('paused', ['--idle', 'off']), async (p) => {
      await shot(p);
      const at = (await p.status()).lab_ns, end = Date.now() + 20000;
      while (Date.now() < end && bytes().equals(kept)) await sleep(200);
      const c = bytes().equals(kept) ? null : cardFromImage(new Uint8Array(bytes())), name = pictures(await card(p)).at(-1)[0];
      ok(c && (await import('../refs/volume.mjs')).openVolume((l, n) => c.read(l, n)).find(name) && (await p.status()).lab_ns === at, `paused: the file has ${name} with no lab time gone by: ${!!c}, ${(await p.status()).lab_ns - at} ns`);
    });
    // a second slot's card with a picture (the save slot set to it), whose directory cannot be written at a session's
    // end: said, the player goes on, and the card is written at its end
    if (MODEL_INFO.card_fs?.second_slot && AS_ROOT) notRun('a second slot\'s card file that cannot be written', ROOT_WHY);
    else if (MODEL_INFO.card_fs?.second_slot) {
      const two = path.join(scratch, 'two/card2.omsd');
      fs.mkdirSync(path.dirname(two));
      spawnSync(process.execPath, [path.join(EMU, 'bin/card.mjs'), 'new', two, '--model', MODEL], { env, encoding: 'utf8', timeout: 120000 });      // (the camera does not format this slot's by itself)
      const { STORAGE } = await import('../src/lab/storage.mjs');
      const p = await open('second-slot', ['--debug-api'], { ...env, OM_EMU_CARD: 'off', OM_EMU_CARD2: two });
      let off = null, on = null;
      try {
        await p.input({ type: 'token', token: `SET:${STORAGE.slots.record.slot}=1` });
        await shot(p);
        fs.chmodSync(path.dirname(two), 0o500);
        await p.input({ type: 'control', op: 'power', value: 0 }); off = (await p.status()).phase;
        await p.input({ type: 'control', op: 'power', value: 1 }); await p.wait_phase((s) => s.phase === 'running', 120); on = (await p.status()).phase;
      } finally { fs.chmodSync(path.dirname(two), 0o700); await p.close(); }
      const c = fs.existsSync(two) ? cardFromImage(new Uint8Array(fs.readFileSync(two))) : null, v = c && (await import('../refs/volume.mjs')).openVolume((l, n) => c.read(l, n));
      const dir = v?.find('DCIM/100OMSYS'), held = dir ? v.list(dir).filter((e) => /\.JPG$/.test(e.name)).length : 0;
      ok(held === 1 && off === 'off' && on === 'running' && p.lines.filter((l) => l.startsWith(`play: the card was not kept in ${two}: `)).length === 1 && v.check().length === 0 && p.rc === 0,
        `a second card that could not be saved: ${off}, ${on}, rc ${p.rc}, pictures kept at the end: ${held}; ${J(p.lines.slice(-4))}`);
    }
    // 4. the controls: a blank card, the file untouched
    const at = bytes();
    for (const [tag, args, e] of [['off-flag', ['--card', 'off'], env], ['off-env', [], { ...env, OM_EMU_CARD: 'off' }], ['replay', ['--replay', log], env]]) {
      await withPlay(await open(tag, args, e), async (p) => {
        ok(pictures(await card(p)).length === 0 && (await p.get('/api/session')).card === null, `${tag}: a blank card: ${J(pictures(await card(p)))}`);
        if (tag === 'replay') ok(p.lines.some((l) => /^play: --replay: a blank card at each start: the log's first session started with a kept card/.test(l)), `the replay's line: ${p.lines.join(' | ')}`);
      });
    }
    ok(kept.length > 0 && at.equals(bytes()), 'the controls left the file as it was');
    // 5. refused before the server starts, the file untouched
    const run = (e) => spawnSync(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--no-browser', '--out', path.join(scratch, 'refused')], { env: { ...env, ...e }, encoding: 'utf8', timeout: 120000 });
    let r = run({ OM_EMU_CARD_SIZE: '64' });
    ok(r.status === 1 && r.stderr.includes(file) && /size asked for is 64 GiB/.test(r.stderr) && !/play: http/.test(r.stdout), `another size: ${r.status} ${r.stderr.slice(0, 300)}`);
    fs.writeFileSync(file, at.subarray(0, at.length - 100));
    r = run({});
    ok(r.status === 1 && r.stderr.includes(`${file} is damaged`) && bytes().length === at.length - 100, `a damaged file: ${r.status} ${r.stderr.slice(0, 300)}`);
  } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
  return R;
}

export async function cardkeepBrowser() {
  const R = checker(), { ok } = R;
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const { fwPaths } = await import('./test_unpack.mjs');
  const exe = defaultChrome(), bin = process.env.OM_BIN ?? fwPaths().bin;
  if (!exe || !bin || !fs.existsSync(bin)) { R.not_run = !exe ? NO_CHROME : `no .BIN (${bin}; set OM_BIN or OM_FW_DIR)`; return R; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-cardkeep-')), prof = path.join(tmp, 'chrome');
  fs.mkdirSync(prof);
  const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  const server = http.createServer((q, s) => {
    const p = path.normalize(path.join(EMU, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    if (!p.startsWith(EMU + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { s.writeHead(404).end(); return; }
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] ?? 'application/octet-stream' }).end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const c = await startChrome({ chrome: exe, prof, name: 'test_cardkeep', onCleanup: () => server.close() });
  try {
    const url = (q) => `http://127.0.0.1:${server.address().port}/web/index.html?model=${MODEL}&debug_api=1&nvram=0${q}`;
    const page = await openPage(c, url(''), { waitLoad: true });
    const until = async (x, ms = 120000) => { const end = Date.now() + ms; for (;;) { const v = await page.ev(x).catch(() => null); if (v) return v; if (Date.now() > end) return null; await sleep(200); } };
    const ready = () => until(`!!window.__player?.worker && document.getElementById('fwstatus').textContent !== '' && (() => { if (!window.__seen) { window.__seen = []; const f = window.__player.onEvent; window.__player.onEvent = (m) => { if (m.type === 'progress' || m.type === 'boot-failed') window.__seen.push({ type: m.type, stage: m.stage, save: m.save, message: m.message, dirs: m.dirs }); return f(m); }; } return true; })()`);
    const go = async (q) => { if (q !== null) { await page.S('Page.navigate', { url: url(q) }); await sleep(300); } await ready(); await until(`!document.getElementById('fwcache').disabled`, 20000); await page.ev(`document.getElementById('fwcache').click(), true`); };
    const running = () => until(`window.__playPage?.status?.phase === 'running' || window.__seen.find((m) => m.type === 'boot-failed')?.message`);
    const card = () => page.ev(`(async () => (await window.__player.api('/api/card')).json())()`, 120000);
    await ready();
    const { root } = await page.S('DOM.getDocument'), { nodeId } = await page.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#fwfile' });
    await page.S('DOM.setFileInputFiles', { files: [fs.realpathSync(bin)], nodeId });
    const r0 = await running();
    if (!ok(r0 === true, `the first start: ${r0}`)) return R;
    for (const i of SHOT) { const e = await page.ev(`(async () => { const d = await (await window.__player.api('/api/input?sync=1', ${J(i)})).json(); return d.error ?? d.result?.error ?? null; })()`, 120000); if (e) throw new Error(`${J(i)}: ${e}`); }
    const first = pictures(await card()), n = await page.ev(`window.__seen.filter((m) => m.stage === 'card-kept').length`);
    ok(first.length === 1, `a picture: ${J(first)}`);
    ok(await until(`window.__seen.filter((m) => m.stage === 'card-kept').length > ${n}`, 60000), 'the running session kept the card');
    const sess = await page.ev(`(async () => (await window.__player.api('/api/session')).json())()`);
    ok(sess.card === `this browser (OPFS card-${MODEL})`, `GET /api/session's card: ${sess.card}`);
    await go('');                                       // the page navigates: its Worker is gone without a quit
    ok(await running() === true && J(pictures(await card())) === J(first), `after a reload without notice: ${J(pictures(await card()))}`);
    await go('&card_size=64');
    const why = await running();
    ok(/kept card OPFS card-\w+ is a card of 8 GiB, and the size asked for is 64 GiB/.test(why), `another size refused: ${why}`);
    await go('&card=0');
    ok(await running() === true && pictures(await card()).length === 0, `control: card=0 is blank: ${J(pictures(await card()))}`);
    await go('');
    ok(await running() === true && J(pictures(await card())) === J(first), 'the refusal and card=0 left the kept card');
    await page.S('Page.navigate', { url: url('') }); await sleep(300); await ready();
    await page.ev(`document.getElementById('cardclear').click(), document.querySelector('#ask [data-answer="forget"]').click(), true`);
    ok(await until(`window.__seen.some((m) => m.stage === 'card-cleared' && m.dirs.length === 1)`, 20000), 'Forget the kept card');
    await go(null);
    ok(await running() === true && pictures(await card()).length === 0, 'then the card is blank');
    ok(page.thrown.length === 0, `thrown on the page, caught by nothing: ${J(page.thrown)}`);
  } finally { c.cleanup(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  return R;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = ['--session', '--host', '--browser'].some((x) => process.argv.includes(x));
  const parts = [['units', cardkeepUnits, !only], ['session', cardkeepSession, process.argv.includes('--session')], ['host', cardkeepHost, process.argv.includes('--host')], ['browser', cardkeepBrowser, process.argv.includes('--browser')]];
  for (const [name, fn, on] of parts) {
    if (!on) continue;
    const r = await fn();
    console.log(`kept card (${MODEL}), ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    if (r.not_run) notRun(`the kept card, ${name} (${MODEL})`, r.not_run);
    r.notes.forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.bad.length) process.exitCode = 1;
  }
}
