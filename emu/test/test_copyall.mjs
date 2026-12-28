// The playback menu's Copy All with two cards, natively (src/lab/media.mjs S-MDACTRL's copy all, S-MDAEND's on E139,
// E125 and E134; docs/hle-gaps/4.8.md 4.8.21, 4.8.23, 4.8.30, 4.8.35):
//   copyAllSession  (firmware, E143, E146, E139, E125 and E134) a blank card formatted by the lab in slot 1 of a first session, then put in slot
//                   2 of a second session with another blank card in slot 1; S1 and S2 twice (two pictures on card
//                   1), MENU, the sub dial to the page that holds Copy All (where the dial turns the pages: E139's
//                   and E125's menu takes it on no page, X, and the walker takes the tabs there), the walker (with the
//                   OSD planes' scaler) to Copy All, OK on the copy
//                   screen's choice and the walker to the confirm's Yes (its cursor starts there, X): the media control's start with the copy all's command, the copy run by the file module
//                   natively (on E139 and E125 by the application's own media control process, its end S-MDAEND's;
//                   under control camapp 3, E143's default, by the function component, which runs, start to end, no
//                   stand-in: docs/hle-gaps/4.3.md 4.3.35), and card 2 read back by the independent reader (refs/volume.mjs, as bin/card.mjs ls
//                   reads a card): the same DCF file names with the same bytes as card 1's.
//                   On E134 card 2 is the slave ASIC's: the copy's requests to S-SASICFILE (sector reads and
//                   writes alone, none refused, no slave buffer left in use), card 1 unchanged, card 2's FAT consistent.
//   copyBackSession (the same bodies; docs/hle-gaps/4.8.md 4.8.38) the copy screen's other choice, slot 2 to slot 1:
//                   a card with two pictures in slot 2, a blank one in slot 1, read back the same way; then the same
//                   with slot 1's card full (kind 118, "Card Full") and with it taken out during the copy's writes
//                   (kind 70, "Picture Error"), each message the firmware's own
//   node emu/test/test_copyall.mjs [--model E146] [--only forth|back]   (exit 1 on a failure; --model sets OM_EMU_MODEL before the lab
//                                                    loads, as OM_EMU_MODEL=E146 does)
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';

// the bodies whose model gives the copy all's command and calls (src/fw/models.mjs card_fs.hls.ctrl.copy_all and
// ctrl.copy; docs/hle-gaps/4.8.md 4.8.21, 4.8.27), or, where the application runs the media control itself, the
// command whose end S-MDAEND takes (card_fs.cab.copy_all, 4.8.30; E134's second card is the slave ASIC's, 4.8.29, and
// its copy goes through S-SASICFILE, 4.8.35)
export const COPY_ALL = new Set(['E143', 'E146', 'E139', 'E125', 'E134']);
const COPY_ALL_CMD = 2, MAX_TABS = 8;

// what both sessions use: the lab's modules, a player on two cards, a card's DCF files by the independent reader, and
// the keys of a session
async function bench() {
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { MenuWalk, screenTexts } = await import('../src/lab/menuwalk.mjs');
  const env = () => ({ rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)) });
  const holder = (card) => ({ open: () => card, save() {} });
  const player = (card, card2 = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft' },
      { ...env(), card: holder(card), ...(card2 ? { card2: holder(card2) } : {}) });
    pl.open_session();
    return pl;
  };
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  const files = (card) => {
    const v = openVolume((lba, n) => card.read(lba, n)), dcim = v.find('DCIM');
    const dirs = dcim ? v.list(dcim).filter((e) => e.dir && /^1\d\d/.test(e.name)) : [];
    return new Map(dirs.flatMap((d) => v.list(d).filter((e) => !e.dir).map((e) => [`${d.name}/${e.name}`, sha(v.data(e))])));
  };
  // (a card between two sessions, as the player's power cycle leaves it)
  const off = (card) => { card.state = 'idle'; card.selected = false; card.bus4 = false; };
  const desk = (pl) => {
    const s = pl.session, lab = s.lab, cam = s.camapp;
    // the 0.6 s after a key in 50 ms idle slices, as the Player's own loop runs them (test_erase.mjs's): the second S2's
    // release meets TAKE_MAIN's take-ready (RdyFastTrig2Wait), which takes the application's stop only after more than
    // one CamApp tick; in one slice the stop came at MENU, which was lost (docs/hle-gaps/4.1.md 4.1.32)
    const idle = (ns, each = null) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); each?.(); } };
    const press = (k, each = null, ns = 600e6) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); each?.(); s.key(k, 'up'); cam.pump(); idle(ns, each); };
    // (the File page draws the row as 'Copy All ', with a trailing space, X)
    const texts = () => screenTexts(lab.draw_log, s.frame('boundary')).map((t) => t.text);
    const name = () => lab.state_names.get(lab.state());
    // MENU, the page that holds Copy All and the walker to it: the copy screen; returns the walker
    const to_copy = () => {
      press('menu');
      for (let i = 0; i < MAX_TABS && !texts().some((t) => t.trim() === 'Copy All'); i++) {
        const was = texts().join('\n');
        s.dial_input('sub', 1); cam.pump(); idle(600e6);
        if (texts().join('\n') === was) break;
      }
      const walk = new MenuWalk({ press, frame: () => s.frame('boundary'), draws: () => lab.draw_log, steps: () => s.osd_steps() });
      walk.to([{ row: ['Copy All ', 'Copy All'] }]);
      return walk;
    };
    return { s, lab, cam, media: cam.media, idle, press, texts, name, to_copy };
  };
  return { MODEL, openVolume, SdCard, player, files, off, desk };
}

export async function copyAllSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, openVolume, SdCard, player, files, off, desk } = await bench();
  if (!COPY_ALL.has(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...COPY_ALL].join(', ')})`); return { checks, bad, notes }; }
  // a blank card formatted by the lab in a first session's slot 1 (the lab formats slot 1's card alone)
  const card2 = new SdCard(), card1 = new SdCard();
  let pl = player(card2);
  pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
  pl.close_session();
  off(card2);
  pl = player(card1, card2);
  // (a thrown step, a menu walk that misses its goal among them, is a failed check: bin/test.mjs runs on)
  try {
    const { s, lab, cam, media, idle, press, texts, name, to_copy } = desk(pl);
    // (camapp's pump takes the stand-ins' log: kept here for the notes)
    const taken = [], take = media.take_log.bind(media);
    media.take_log = () => { const l = take(); taken.push(...l); return l; };
    s.idle_slice(lab.lab_time() + 1500e6);
    // (the slot's mount read from the drive status natively: under control camapp 3 the firmware's own media manager
    // mounts the second slot, and the storage's record of it is read back only on a refresh, storage.mjs; 4.3.35)
    const mounted2 = cam.slot_mounted(1);
    ok(files(card2).size === 0 && mounted2, `${MODEL}: card 2 formatted, empty and mounted (${files(card2).size} files, mounted ${mounted2})`);
    for (const k of ['s1', 's2', 's1', 's2']) press(k);
    const src = files(card1);
    ok(src.size === 2, `${MODEL}: two pictures on card 1: ${[...src.keys()].join(' ')}`);
    const walk = to_copy();
    notes.push(`after Copy All: ${name()} ${JSON.stringify(texts())}`);
    // OK on the copy screen's choice (drawn without strings: its default, slot 1's card to slot 2's), then the walker
    // to Yes and OK: the confirm's cursor starts on Yes (X: the walker presses no UP or DOWN; erase all's starts on No)
    press('ok');
    notes.push(`after ok: ${name()} ${JSON.stringify(texts())}`);
    // (the same walker: the menu's list taught it the unselected rows' bar colour, which the two rows alone do not give)
    const from = walk.log.length;
    // (E134: S-SASICFILE's requests so far, the second card's mount and its reads: the copy's are the ones after Yes)
    const slave = s.storage.slave, asked = slave?.requests.length ?? 0;
    let refused = null;
    try { walk.to([{ row: ['Yes'] }]); } catch (e) { refused = e.message; }
    const confirm = walk.log.slice(from);
    notes.push(`the confirm: ${confirm.join('; ')} ${refused ?? ''}`);
    ok(refused === null && !confirm.some((l) => /^(up|down):/.test(l)),
      `${MODEL}: the confirm's cursor starts on Yes and the walker takes it (${refused ?? confirm.join('; ')})`);
    // (under control camapp 3 the function component runs the copy all natively, S-MDACTRL takes none: its end is the
    // application back on the menu's page, docs/hle-gaps/4.3.md 4.3.35)
    const native = media.manager();
    const copied = () => (native ? media.native_copies >= 1 && name() === 'SS_MENU/ID_ST_MENU' : media.copies >= 1);
    let stop = null;
    try {
      for (let i = 0; i < 400 && !copied(); i++) s.idle_slice(lab.lab_time() + 50e6);
      idle(1000e6);
    } catch (e) { stop = e.message; }
    notes.push(`log: ${JSON.stringify(taken.concat(media.log).slice(-12))}`);
    ok(name() === 'SS_MENU/ID_ST_MENU' && texts().some((t) => t.trim() === 'Copy All'), `${MODEL}: after the copy all the application back on the menu's page: ${name()} ${JSON.stringify(texts())}`);
    ok(stop === null, `${MODEL}: the copy all ran: ${stop?.slice(0, 400)}`);
    // (S-MDAEND's start is the application's own: d1 the media, 1 on E139 and E125 too, X; under control camapp 3 the
    // function component's own, no stand-in)
    const stand = media.f.cab ? 'S-MDAEND' : native ? null : 'S-MDACTRL';
    ok(media.started?.cmd === COPY_ALL_CMD && media.started.media === 1 && media.mda === null && media.ctrl === null, `${MODEL}: Copy All, Yes: the media control's start ${JSON.stringify(media.started)} (command ${COPY_ALL_CMD}, media 1, slot 2's card, expected) and its end ${stand ?? 'the function component'}'s`);
    const dst = files(card2);
    ok((native ? media.native_copies === 1 && media.copies === 0 : media.copies === 1) && dst.size === src.size && [...src].every(([n, h]) => dst.get(n) === h),
      `${MODEL}: card 2 holds card 1's DCF files with their bytes, copied once: ${[...dst.keys()].join(' ')} (card 1: ${[...src.keys()].join(' ')}; copies ${media.copies}, the component's ${media.native_copies})`);
    const listed = pl.stand_ins_in_use();
    ok(stand ? listed.includes(stand) : !listed.includes('S-MDACTRL'), `${MODEL}: the player lists ${stand ?? 'no S-MDACTRL'}`);
    // E134: card 2 is the slave ASIC's (docs/hle-gaps/4.8.md 4.8.29, 4.8.31), so the copy reaches it through
    // S-SASICFILE: its requests after Yes are the slave card's sector reads (2) and writes (3) alone, the writes at least
    // one, none refused, no buffer of the master's table left in use (bit 0 of an entry's +1, 4.8.32), card 1's files
    // as they were and card 2's FAT consistent (refs/fat.mjs check, through refs/volume.mjs: the lab's card is FAT32)
    // (docs/hle-gaps/4.8.md 4.8.35)
    if (slave) {
      const copy = slave.requests.slice(asked), kinds = [...new Set(copy.map(([c]) => c))].sort();
      const { table, count, size } = slave.f.buffers;
      const busy = Array.from({ length: count }, (_, k) => lab.sim.read(table + size * k + 1, 1)[0] & 1).filter(Boolean).length;
      notes.push(`the slave's requests after Yes: ${JSON.stringify(copy)}`);
      ok(copy.length > 0 && kinds.every((c) => c === 2 || c === 3) && copy.some(([c]) => c === 3) && slave.refused === null && busy === 0 && listed.includes('S-SASICFILE'),
        `${MODEL}: the copy's requests to the slave's file side: commands ${JSON.stringify(kinds)} (2 and 3, a write among them, expected), ${copy.length} requests, refused ${JSON.stringify(slave.refused)}, ${busy} buffers left in use, S-SASICFILE ${listed.includes('S-SASICFILE') ? '' : 'not '}listed`);
      const again = files(card1), v = openVolume((lba, n) => card2.read(lba, n)), problems = v.check();
      ok(again.size === src.size && [...src].every(([n, h]) => again.get(n) === h) && v.type === 'FAT32' && problems.length === 0,
        `${MODEL}: card 1's files unchanged (${[...again.keys()].join(' ')}), card 2's ${v.type} consistent: ${problems.slice(0, 4).join('; ')}`);
    }
  } catch (e) { checks++; bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  return { checks, bad, notes };
}

// the copy screen's rows are drawn as two card marks and an arrow, without strings: 1 to 2, then 2 to 1 (X, the frame).
// With slot 1's card empty E143's and E146's cursor opens on the first, whose OK draws the reason it cannot be
// selected; E139's, E125's and E134's row 1 is grey and the cursor opens on the second
const FIRST_ROW_OPENS = new Set(['E143', 'E146']);
const DONE = 72, ERROR = 70, FULL = 118, PULL_AT = 3;       // the component's result kinds; the write the card leaves at
const WRITES = new Set([24, 25]);                           // the SD block write commands

export async function copyBackSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, openVolume, SdCard, player, files, off, desk } = await bench();
  if (!COPY_ALL.has(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...COPY_ALL].join(', ')})`); return { checks, bad, notes }; }
  const { openCardFs, cardDevice } = await import('../src/lab/cardfs.mjs');
  const same = (a, b) => a.size === b.size && [...a].every(([n, h]) => b.get(n) === h);
  // (3 GiB each: one FILL.BIN takes such a card's whole space, and S-SASICFILE wants the two cards of one capacity)
  const blank = () => new SdCard({ sectors: 3 * 2097152 });
  // the source: a card with two pictures of a first session's slot 1; the full card: formatted there too, then filled
  const source = blank(), full = blank();
  let pl = player(source), d = desk(pl);
  d.idle(1500e6);
  for (const k of ['s1', 's2', 's1', 's2']) d.press(k);
  pl.close_session(); off(source);
  const src = files(source);
  ok(src.size === 2, `${MODEL}: two pictures on the source card: ${[...src.keys()].join(' ')}`);
  pl = player(full); d = desk(pl);
  d.idle(1500e6);
  pl.close_session(); off(full);
  openCardFs(cardDevice(full)).fill('FILL.BIN');
  // one session: the target in slot 1, the source in slot 2, Copy All from slot 2 to slot 1 (at_yes: just before Yes);
  // kinds: the result events' kinds (E143's and E146's component's 1514 by its constructor, D), or S-MDAEND's
  const run = (target, what, at_yes = null) => {
    pl = player(target, source); d = desk(pl);
    const { s, lab, cam, media, idle, press, texts, name, to_copy } = d, seen = new Set(), kinds = [];
    const out = { what, started: null, kinds, seen, name: null, reason: null, before: null, slave: s.storage.slave, asked: 0, stop: null, texts: [] };
    if (!media.f.cab) lab.observe(media.f.events.result[0], (l, r) => { if (r.d0 >>> 0 === media.f.ids.result) kinds.push(r.a1 >>> 0); }, 'obs-test-copy-result');
    try {
      idle(1500e6);
      out.mounted = [0, 1].map((i) => cam.slot_mounted(i));
      to_copy();
      // the first row with no picture on slot 1's card: OK draws the reason, DOWN takes it away, DOWN the second row
      if (FIRST_ROW_OPENS.has(MODEL)) {
        press('ok');
        out.reason = texts();
        press('down'); press('down');
      }
      press('ok');
      // (the confirm's cursor opens on Yes, copyAllSession's check; the start seen below is OK's on it)
      out.confirm = texts();
      out.before = [...files(target).keys()];
      out.asked = out.slave?.requests.length ?? 0;
      at_yes?.();
      press('ok', () => texts().forEach((t) => seen.add(t)), 3000e6);
    } catch (e) { out.stop = e.message.slice(0, 500); }
    out.started = media.started; out.name = name(); out.texts = texts(); out.copies = media.copies; out.native = media.native_copies;
    if (media.f.cab) kinds.push(...(media.copies ? [DONE] : []), ...media.copy_errors.map(([k]) => k));
    out.listed = pl.stand_ins_in_use();
    notes.push(`${what}: ${JSON.stringify({ ...out, slave: undefined, listed: undefined, seen: [...seen] })}`);
    return out;
  };
  const back = (o) => o.stop === null && o.name === 'SS_MENU/ID_ST_MENU' && o.texts.some((t) => t.trim() === 'Copy All');
  const from2 = (o) => o.started?.cmd === COPY_ALL_CMD && o.started.media === 0;
  const says = (o, re) => [...o.seen].some((t) => re.test(t));
  try {
    // ---- slot 2 to slot 1
    const card1 = blank(), a = run(card1, 'slot 2 to slot 1');
    if (FIRST_ROW_OPENS.has(MODEL)) ok(a.reason?.some((t) => /No Picture/.test(t)), `${MODEL}: slot 1 to slot 2 with no picture on slot 1's card: the screen's own reason ${JSON.stringify(a.reason)}`);
    ok(a.stop === null && a.mounted?.every(Boolean) && a.before?.length === 0 && ['Yes', 'No'].every((t) => a.confirm.includes(t)), `${MODEL}: both cards mounted, slot 1's without a picture at the confirm ${JSON.stringify(a.confirm)}: ${JSON.stringify(a.mounted)} ${a.before} ${a.stop ?? ''}`);
    ok(from2(a) && a.kinds.join() === `${DONE}` && back(a), `${MODEL}: slot 2 to slot 1, Yes: the start ${JSON.stringify(a.started)} (media 0, slot 1's card, expected), the result kinds ${a.kinds}, the application back on ${a.name}`);
    const dst = files(card1), v = openVolume((lba, n) => card1.read(lba, n)), problems = v.check();
    ok(same(src, dst) && problems.length === 0, `${MODEL}: slot 1's card holds slot 2's files with their bytes: ${[...dst.keys()].join(' ')}; its FAT ${problems.slice(0, 3).join('; ') || 'consistent'}`);
    ok(same(src, files(source)), `${MODEL}: slot 2's card's files unchanged`);
    if (a.slave) {
      const reads = a.slave.requests.slice(a.asked).filter(([c]) => c === 2).reduce((n, [, , k]) => n + k, 0);
      ok(reads > 0 && a.slave.refused === null && a.listed.includes('S-SASICFILE'), `${MODEL}: the copy read ${reads} sectors from the slave ASIC's card (${JSON.stringify(a.slave.requests.slice(a.asked).slice(0, 8))}), refused ${JSON.stringify(a.slave.refused)}`);
    }
    pl.close_session(); off(source);
    // ---- the errors, each with the firmware's own message, no file on the target, and the menu's page after it
    const held = full.writes, f = run(full, 'a full target');
    ok(from2(f) && f.kinds.join() === `${FULL}` && says(f, /Card Full/) && back(f) && files(full).size === 0, `${MODEL}: a full target: kind ${f.kinds} (${FULL} expected), drawn ${JSON.stringify([...f.seen].slice(0, 12))}, ${f.name}, ${files(full).size} files, ${full.writes - held} sectors written ${f.stop ?? ''}`);
    pl.close_session(); off(source);
    const gone = blank();
    let n = 0;
    const p = run(gone, 'the target taken out', () => {
      const exec = gone.exec.bind(gone);
      gone.exec = (code, ...rest) => { if (WRITES.has(code & 0x3f) && ++n === PULL_AT) gone.remove(); return exec(code, ...rest); };
    });
    ok(from2(p) && !gone.present && p.kinds.join() === `${ERROR}` && says(p, /Picture Error/) && !says(p, /Card Full/) && back(p), `${MODEL}: the target taken out at the copy's write ${PULL_AT}: kind ${p.kinds} (${ERROR} expected), drawn ${JSON.stringify([...p.seen].slice(0, 12))}, ${p.name} ${p.stop ?? ''}`);
    ok(same(src, files(source)), `${MODEL}: slot 2's card's files unchanged after the errors`);
  } catch (e) { checks++; bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf('--model');
  if (at > 0) process.env.OM_EMU_MODEL = process.argv[at + 1];
  const only = process.argv.indexOf('--only'), pick = only > 0 ? process.argv[only + 1] : null;
  const r = { checks: 0, bad: [], notes: [] };
  for (const [k, run] of [['forth', copyAllSession], ['back', copyBackSession]]) {
    if (pick !== null && pick !== k) continue;
    const one = await run();
    r.checks += one.checks; r.bad.push(...one.bad); r.notes.push(...one.notes);
    console.log(`the menu's copy all, ${k === 'forth' ? 'slot 1 to slot 2' : 'slot 2 to slot 1 and its errors'}: ${one.checks - one.bad.length}/${one.checks}`);
  }
  r.bad.forEach((x) => console.log('  ', x));
  if (process.env.VERBOSE) r.notes.forEach((x) => console.log('  .', x));
  process.exit(r.bad.length ? 1 : 0);
}
