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
//   node emu/test/test_copyall.mjs [--model E146]   (exit 1 on a failure; --model sets OM_EMU_MODEL before the lab
//                                                    loads, as OM_EMU_MODEL=E146 does)
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';

// the bodies whose model gives the copy all's command and calls (src/fw/models.mjs card_fs.hls.ctrl.copy_all and
// ctrl.copy; docs/hle-gaps/4.8.md 4.8.21, 4.8.27), or, where the application runs the media control itself, the
// command whose end S-MDAEND takes (card_fs.cab.copy_all, 4.8.30; E134's second card is the slave ASIC's, 4.8.29, and
// its copy goes through S-SASICFILE, 4.8.35)
export const COPY_ALL = new Set(['E143', 'E146', 'E139', 'E125', 'E134']);
const COPY_ALL_CMD = 2, MAX_TABS = 8;

export async function copyAllSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { MenuWalk, screenTexts } = await import('../src/lab/menuwalk.mjs');
  if (!COPY_ALL.has(MODEL)) return { checks, bad, notes };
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
  // a blank card formatted by the lab in a first session's slot 1 (the lab formats slot 1's card alone)
  const card2 = new SdCard(), card1 = new SdCard();
  let pl = player(card2);
  pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
  pl.close_session();
  card2.state = 'idle'; card2.selected = false; card2.bus4 = false;
  pl = player(card1, card2);
  // (a thrown step, a menu walk that misses its goal among them, is a failed check: bin/test.mjs runs on)
  try {
    const s = pl.session, lab = s.lab, cam = s.camapp, media = cam.media;
    // (camapp's pump takes the stand-ins' log: kept here for the notes)
    const taken = [], take = media.take_log.bind(media);
    media.take_log = () => { const l = take(); taken.push(...l); return l; };
    // the 0.6 s after a key in 50 ms idle slices, as the Player's own loop runs them (test_erase.mjs's): the second S2's
    // release meets TAKE_MAIN's take-ready (RdyFastTrig2Wait), which takes the application's stop only after more than
    // one CamApp tick; in one slice the stop came at MENU, which was lost (docs/hle-gaps/4.1.md 4.1.32)
    const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); idle(600e6); };
    // (the File page draws the row as 'Copy All ', with a trailing space, X)
    const texts = () => screenTexts(lab.draw_log, s.frame('boundary')).map((t) => t.text);
    s.idle_slice(lab.lab_time() + 1500e6);
    // (the slot's mount read from the drive status natively: under control camapp 3 the firmware's own media manager
    // mounts the second slot, and the storage's record of it is read back only on a refresh, storage.mjs; 4.3.35)
    const mounted2 = cam.slot_mounted(1);
    ok(files(card2).size === 0 && mounted2, `${MODEL}: card 2 formatted, empty and mounted (${files(card2).size} files, mounted ${mounted2})`);
    for (const k of ['s1', 's2', 's1', 's2']) press(k);
    const src = files(card1);
    ok(src.size === 2, `${MODEL}: two pictures on card 1: ${[...src.keys()].join(' ')}`);
    press('menu');
    for (let i = 0; i < MAX_TABS && !texts().some((t) => t.trim() === 'Copy All'); i++) {
      const was = texts().join('\n');
      s.dial_input('sub', 1); cam.pump(); idle(600e6);
      if (texts().join('\n') === was) break;
    }
    const walk = new MenuWalk({ press, frame: () => s.frame('boundary'), draws: () => lab.draw_log, steps: () => s.osd_steps() });
    walk.to([{ row: ['Copy All ', 'Copy All'] }]);
    const name = () => lab.state_names.get(lab.state());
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf('--model');
  if (at > 0) process.env.OM_EMU_MODEL = process.argv[at + 1];
  const r = await copyAllSession();
  console.log(`the menu's copy all: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  if (process.env.VERBOSE) r.notes.forEach((x) => console.log('  .', x));
  process.exit(r.bad.length ? 1 : 0);
}
