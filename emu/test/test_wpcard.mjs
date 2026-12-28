// A card with its lock switch set (docs/hle-gaps/4.8.md 4.8.50; src/lab/storage.mjs S-SDCARD's write-protect pins,
// src/fw/facts.mjs cardProtect, src/lab/play.mjs card_lock, src/lab/media.mjs MEDIA_PROTECT):
//   wpcardUnits    (firmware-free) the session tokens card:lock and card:unlock (:2 the second slot's) and the Player
//                  input each sends, a malformed one refused; the media status of a locked card; the holder's lock
//   wpcardSession  (firmware) on the body of OM_EMU_MODEL (E143 by default; bin/test.mjs runs E146 and E147 in processes
//                  of their own), a Player and a card in memory whose sectors are digested after each step:
//                  - control: the card unlocked, S2 writes a file; the lock refused with the card in the slot
//                  - the card out, locked and in: the drive status has bit 1, the media status is PROTECT and the
//                    shooting screen draws the firmware's "Write Protect"; S2, Delete in playback (the GUI's protect
//                    state, no erase dialog) and Card Formatting (its row refused as "Protected") leave every sector as
//                    it was, no write reaching the card; a cardput is refused
//                  - out, unlocked and in: OK again, and S2 writes the second file
//                  - locked at the start (the lock kept over a power cycle by the card's holder): the same screen, S2
//                    writes nothing
//                  - two slots (E143, E146): the second slot's card locked, the save slot there: S2 writes nothing; Dual
//                    Same with the arrow up writes on the first card alone; the lock of a slot with no card refused
//                  - E143, E146: the pin is the expander chip's, which the driver reads into the shadow itself
//                    (H-IOEXPTASK, the default); with ioexp_task off the lab sets the shadow's bit: locked at the
//                    start, then unlocked, the same
//   wpcardScript   (firmware) host/session.mjs: --card-locked with a card file, whose bytes stay; the refusal without
//                  one; the logs' card_locked and a --replay that starts with the card locked
//   wpcardRefused  (no session starts) on a body whose write-protect pin the rule does not read (bin/test.mjs: E144):
//                  --card-locked and card:lock refused by name
//   node emu/test/test_wpcard.mjs [--units] [--session] [--script] [--refused]
import { createHash } from 'node:crypto';
import { parseToken, stepInputs, TokenError } from '../host/session.mjs';

const J = JSON.stringify;
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const hx = (v) => '0x' + (v >>> 0).toString(16);

export async function wpcardUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const inp = (t) => J(stepInputs(parseToken(t)));
  for (const a of ['lock', 'unlock']) {
    ok(inp(`card:${a}`) === J([{ type: 'card', action: a }]) && inp(`card:${a}:2`) === J([{ type: 'card', action: a, slot: 2 }]) && inp(`card:${a}:1`) === inp(`card:${a}`),
      `card:${a} and card:${a}:2 send the Player's card input: ${inp(`card:${a}`)} ${inp(`card:${a}:2`)}`);
  }
  for (const t of ['card:locked', 'card:lock:3', 'card:lock:2:size=8', 'card:unlock:']) {
    const e = thrown(() => parseToken(t));
    ok(e instanceof TokenError && /card:lock or card:unlock/.test(e.message), `${t} is refused with the card tokens' forms: ${e?.message}`);
  }
  const { mountedStatus, MEDIA_OK, MEDIA_PROTECT, MEDIA_NO_MOUNT, MEDIA_NOT_PRESENT } = await import('../src/lab/media.mjs');
  const { slotMediaStatus } = await import('../src/lab/camapp.mjs');
  ok(mountedStatus(0x13780) === MEDIA_OK && mountedStatus(0x13782) === MEDIA_PROTECT && MEDIA_PROTECT === 0x3000, `a mounted card's status by its drive status: ${hx(mountedStatus(0x13780))}, locked ${hx(mountedStatus(0x13782))}`);
  ok(slotMediaStatus(true, true, 2) === MEDIA_PROTECT && slotMediaStatus(true, false, 2) === MEDIA_NO_MOUNT && slotMediaStatus(false, false, 2) === MEDIA_NOT_PRESENT, 'the second slot\'s start: PROTECT for a mounted locked card alone');
  const { holderLock } = await import('../src/lab/storage.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const c = new SdCard();
  ok(c.locked === false && holderLock({}, c).locked === false && holderLock({ locked: true }, c).locked === true && holderLock(undefined, c).locked === true && holderLock({ locked: true }, null) === null,
    'a new card is unlocked; its holder\'s locked is the card\'s at the start, and a holder without one leaves the card as it is');
  const { replayCardLocked } = await import('../src/lab/player.mjs');
  ok(replayCardLocked('s.json', J({ card_locked: true }), null) && !replayCardLocked('s.json', J({ inputs: [] }), null) && replayCardLocked('s.jsonl', '', (p) => (p === 's.card.json' ? J({ out: true, locked: true }) : 'x')) && !replayCardLocked('s.jsonl', '', () => { throw new Error('no such file'); }),
    'replayCardLocked: session.json\'s card_locked, session.jsonl\'s session.card.json; no record is an unlocked card');
  return { checks, bad };
}

// what the sessions share: a Player on the process's model, its keys, what the card and the firmware hold
async function tools() {
  const { loadImage, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, fact } = await import('../src/fw/model.mjs');
  const { MEDIA_STATUS_E143 } = await import('../src/fw/facts.mjs');
  const { cardStatusAddr } = await import('../src/lab/camapp.mjs');
  const { STORAGE } = await import('../src/lab/storage.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const word = fact('media_status', MEDIA_STATUS_E143);
  const player = (more, opts = {}) => new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...opts }, { ...env, ...more });
  const idle = (s, ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
  const press = (s, k) => { s.key(k, 'down'); s.camapp.pump(); idle(s, 150); s.key(k, 'up'); s.camapp.pump(); idle(s, 1000); };
  const sha = (card) => {
    const h = createHash('sha256');
    for (const k of [...card.data.keys()].sort((a, b) => a - b)) { h.update(`${k}:`); h.update(card.data.get(k)); }
    return h.digest('hex');
  };
  const files = (card) => {
    const v = openVolume((lba, n) => card.read(lba, n)), dcim = v.find('DCIM');
    return (dcim ? v.list(dcim) : []).filter((e) => e.dir && /^1\d\d/.test(e.name)).flatMap((d) => v.list(d).filter((e) => !e.dir && e.size > 0).map((e) => e.name));
  };
  return { MODEL, STORAGE, player, idle, press, sha, files, env, word,
    status: (s, slot = 0) => s.lab.sim.u32(cardStatusAddr(word, slot)) >>> 0,
    // the texts drawn since a mark, and the GUI state's name
    mark: (s) => s.lab.draw_log.length, drawn: (s, from) => s.lab.draw_log.slice(from).filter((d) => d.op === 'text' && d.text).map((d) => d.text),
    gui: (s) => s.lab.state_names.get(s.lab.state()) };
}
const WRITE_PROTECT = /Write Protect$/, PROTECT = 0x3000, OK = 0xF000, PROTECTED_BIT = 2;
const IDLE_CARD = (c) => { c.state = 'idle'; c.selected = false; c.bus4 = false; };

export async function wpcardSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const T = await tools(), { MODEL, STORAGE, idle, press, sha, files, status, mark, drawn, gui } = T;
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { MenuWalk } = await import('../src/lab/menuwalk.mjs');
  const { lockRefusal } = await import('../src/lab/storage.mjs');
  if (lockRefusal() !== null) return { checks: 1, bad: [`${MODEL}: ${lockRefusal()}`], notes };
  const input = (pl, action, slot) => { pl.run_input({ type: 'card', action, ...(slot && { slot }) }); idle(pl.session, action === 'insert' ? 1500 : 800); };
  const refused = (pl, action, slot) => thrown(() => pl.run_input({ type: 'card', action, ...(slot && { slot }) }))?.message ?? 'not refused';
  const bit = (s, slot = 0) => s.storage.status_word(slot) & PROTECTED_BIT;
  // the first slot's write-protect pin: the expander chip's (H-IOEXPTASK), and its bit in the driver's input shadow
  const { expander } = STORAGE.protect, chipPin = (s) => s.ioexp_task?.chip.pins.get(expander[0]) ?? null;
  const shadowPin = (s) => { const [word, k] = STORAGE.protect.pins[0]; return (s.lab.sim.u32(word) >>> k) & 1; };

  // ---- one card, locked and unlocked while the camera runs; then a start with it locked
  const card = new SdCard(), holder = { open: () => card, save() {} };
  let pl = T.player({ card: holder });
  try {
    pl.open_session();
    let s = pl.session;
    idle(s, 1500);
    press(s, 's1');
    press(s, 's2');
    const f1 = files(card);
    ok(f1.length === 1 && status(s) === OK && bit(s) === 0, `${MODEL}: control, the card unlocked: S2 writes a file: ${J(f1)}, the media status ${hx(status(s))}, the drive status ${hx(s.storage.status_word())}`);
    ok(/is in the slot/.test(refused(pl, 'lock')) && !card.locked, `${MODEL}: the switch of a card in the slot is not moved: ${refused(pl, 'lock')}`);
    input(pl, 'remove');
    ok(/unlocked already/.test(refused(pl, 'unlock')), `${MODEL}: an unlocked card is not unlocked again: ${refused(pl, 'unlock')}`);
    input(pl, 'lock');
    const at = mark(s), before = sha(card), writes = card.writes;
    input(pl, 'insert');
    ok(card.locked && status(s) === PROTECT && bit(s) !== 0 && s.storage.mounted, `${MODEL}: locked and put in: mounted, the media status ${hx(status(s))} (want ${hx(PROTECT)}), the drive status ${hx(s.storage.status_word())} (want bit 1)`);
    if (expander) ok(chipPin(s) === 1 && shadowPin(s) === 1, `${MODEL} H-IOEXPTASK: locked: the chip's pin ${expander[0]} ${chipPin(s)}, the driver's shadow of it ${shadowPin(s)}`);
    const put = () => thrown(() => pl.run_input({ type: 'cardput', files: [{ path: 'DCIM/NOTE.TXT', base64: 'aGk=' }] }))?.message ?? 'not refused', inSlot = put();
    input(pl, 'remove');
    const out = put();
    ok(/lock switch is set/.test(inSlot) && /lock switch is set/.test(out) && sha(card) === before, `${MODEL}: no file of the host's is put on a locked card, in the slot or out of it: ${inSlot}; ${out}`);
    input(pl, 'insert');
    press(s, 's1');
    ok(drawn(s, at).some((t) => WRITE_PROTECT.test(t)), `${MODEL}: the shooting screen draws Write Protect: ${J(drawn(s, at).slice(-6))}`);
    press(s, 's2');
    ok(sha(card) === before && files(card).length === 1 && s.storage.files.length === 1, `${MODEL}: S2 with the card locked: no file (${J(files(card))}), the sectors as they were`);
    press(s, 'play');
    const shown = gui(s);
    press(s, 'delete');
    const asked = gui(s);
    ok(/^SS_PLAY_SINGLE\//.test(shown ?? '') && asked === 'SS_PLAY_SINGLE/ID_ST_PROTECT_BLINK_SINGLE', `${MODEL}: Delete in playback: ${shown}, then ${asked} (the protect mark blinks, no erase dialog)`);
    press(s, 'up'); press(s, 'ok');
    ok(sha(card) === before, `${MODEL}: Delete, UP, OK with the card locked leave the sectors as they were`);
    press(s, 'play');
    press(s, 'menu');
    // Card Formatting's row, by the walker's reading of the menu; OK on it then opens the refusal in place of the format
    const from = mark(s), walk = new MenuWalk({ press: (k) => press(s, k), frame: () => s.frame('boundary'), draws: () => s.lab.draw_log, steps: () => s.osd_steps() });
    walk.to([{ row: ['Card Formatting', 'Card Setup'] }]);
    const said = drawn(s, from), media = s.camapp.media;
    ok(said.some((t) => /cannot be selected/.test(t)) && said.some((t) => /Protected$/.test(t)) && !media.formats && !media.ctrl, `${MODEL}: Card Formatting with the card locked is refused by the menu as Protected: ${J(said.slice(-3))}; formats ${media.formats}`);
    press(s, 'ok'); press(s, 'up'); press(s, 'ok'); idle(s, 2000);
    ok(sha(card) === before && card.writes === writes, `${MODEL}: the format's keys leave the sectors as they were, and no write reached the card since it went in (${card.writes - writes})`);
    for (let i = 0; i < 4 && gui(s) !== 'SS_COMMON/ID_ST_CA_REQ_DISP'; i++) press(s, 'menu');
    input(pl, 'remove');
    input(pl, 'unlock');
    input(pl, 'insert');
    ok(!card.locked && status(s) === OK && bit(s) === 0, `${MODEL}: unlocked and put in: the media status ${hx(status(s))}, the drive status ${hx(s.storage.status_word())}`);
    if (expander) ok(chipPin(s) === 0 && shadowPin(s) === 0, `${MODEL} H-IOEXPTASK: unlocked: the chip's pin ${expander[0]} ${chipPin(s)}, the driver's shadow of it ${shadowPin(s)}`);
    press(s, 's1'); press(s, 's2');
    ok(files(card).length === 2 && sha(card) !== before, `${MODEL}: unlocked, S2 writes again: ${J(files(card))}`);
    // locked, taken over a power cycle by the holder
    input(pl, 'remove'); input(pl, 'lock'); input(pl, 'insert');
    pl.close_session();
    ok(holder.locked === true && holder.out === false, `${MODEL}: the closed session leaves the lock with the card's holder: ${J({ locked: holder.locked, out: holder.out })}`);
    IDLE_CARD(card);
    const kept = sha(card);
    pl.open_session();
    s = pl.session;
    idle(s, 1500); press(s, 's1');
    ok(status(s) === PROTECT && bit(s) !== 0 && drawn(s, 0).some((t) => WRITE_PROTECT.test(t)), `${MODEL}: locked at the start: the media status ${hx(status(s))}, Write Protect drawn: ${J(drawn(s, 0).slice(-6))}`);
    press(s, 's2');
    ok(sha(card) === kept && files(card).length === 2, `${MODEL}: locked at the start: S2 writes nothing: ${J(files(card))}`);
    notes.push(`${MODEL}: one card: ${files(card).length} files, the locked card's sectors ${before.slice(0, 16)} through S2, Delete and Card Formatting`);
  } catch (e) { bad.push(`${MODEL}: one card: ${e.message.slice(0, 500)}`); }
  try { pl.close_session(); } catch { /* closed */ }
  IDLE_CARD(card);
  card.locked = false; holder.locked = undefined;

  // ---- a locked blank card: the firmware cannot format it, and the first slot takes no unformatted card
  {
    const blank = new SdCard();
    pl = T.player({ card: { open: () => blank, save() {}, locked: true } });
    const e = thrown(() => pl.open_session()) ?? pl.error;
    ok(/the card is locked and has no file system/.test(e?.message ?? '') && blank.writes === 0, `${MODEL}: a locked blank card at the start is refused and not written: ${(e?.message ?? 'not refused').slice(0, 200)}`);
    try { pl.close_session(); } catch { /* closed */ }
  }

  // ---- two slots: the second slot's card locked, and both save modes
  if (STORAGE.slots && lockRefusal(1) === null) {
    const { mode: MODE, slot: SAVE } = STORAGE.slots.record, first = new SdCard();
    pl = T.player({ card: { open: () => first, save() {} }, card2: { open: () => card, save() {}, locked: true } });
    try {
      pl.open_session();
      const s = pl.session;
      idle(s, 1500); press(s, 's1');
      const x = [sha(first), sha(card)];
      ok(status(s, 0) === OK && status(s, 1) === PROTECT && bit(s, 0) === 0 && bit(s, 1) !== 0, `${MODEL}: slot 2's card locked: the media status ${hx(status(s, 0))} and ${hx(status(s, 1))} (want ${hx(OK)}, ${hx(PROTECT)})`);
      const at = mark(s);
      // (the setter alone leaves the shooting screen as it is, X: the warning comes when the screen is entered again, as
      // after the menu where a user changes the setting; S2 is refused before that too)
      s.set(SAVE, 1); idle(s, 300);
      press(s, 's1'); press(s, 's2');
      ok(sha(first) === x[0] && sha(card) === x[1] && s.storage.files.length === 0, `${MODEL}: the save slot just set to the locked slot 2: S2 writes on neither card`);
      press(s, 'menu'); press(s, 'menu');
      press(s, 's1'); press(s, 's2');
      ok(sha(first) === x[0] && sha(card) === x[1] && s.storage.files.length === 0 && drawn(s, at).some((t) => WRITE_PROTECT.test(t)), `${MODEL}: the save slot at the locked slot 2: S2 writes on neither card, the screen draws ${J([...new Set(drawn(s, at))].slice(-4))}`);
      s.set(SAVE, 0); s.set(MODE, 5); idle(s, 300);                              // (Dual Same, the arrow up)
      press(s, 's1'); press(s, 's2');
      ok(files(first).length === 1 && sha(card) === x[1], `${MODEL}: Dual Same (arrow up) with slot 2 locked: ${J(files(first))} on the first card alone`);
      s.set(MODE, 0); idle(s, 300);
      input(pl, 'remove', 2); input(pl, 'unlock', 2); input(pl, 'insert', 2);
      s.set(SAVE, 1); idle(s, 300);
      const n = files(card).length;
      press(s, 's1'); press(s, 's2');
      ok(status(s, 1) === OK && files(card).length === n + 1, `${MODEL}: slot 2 unlocked and back in: the media status ${hx(status(s, 1))}, S2 writes there: ${J(files(card))}`);
    } catch (e) { bad.push(`${MODEL}: two slots: ${e.message.slice(0, 500)}`); }
    try { pl.close_session(); } catch { /* closed */ }
    IDLE_CARD(card);
    pl = T.player({ card: { open: () => first, save() {} } });
    try {
      IDLE_CARD(first);
      pl.open_session();
      ok(/has had no card/.test(refused(pl, 'lock', 2)), `${MODEL}: an empty slot 2 has no card to lock: ${refused(pl, 'lock', 2)}`);
    } catch (e) { bad.push(`${MODEL}: an empty slot 2: ${e.message.slice(0, 500)}`); }
    try { pl.close_session(); } catch { /* closed */ }
  }

  // ---- ioexp_task off: no chip, the lab sets the bit of the driver's input shadow itself (storage.mjs protect_pins)
  if (expander) {
    const was = process.env.OM_IOEXP_TASK;
    process.env.OM_IOEXP_TASK = 'off';
    IDLE_CARD(card); card.locked = false;
    pl = T.player({ card: { open: () => card, save() {}, locked: true } });
    try {
      pl.open_session();
      const s = pl.session, x = sha(card), n = files(card).length;
      idle(s, 1500); press(s, 's1');
      ok(s.ioexp_task === null && shadowPin(s) === 1 && status(s) === PROTECT, `${MODEL} ioexp_task off: locked at the start: ${s.ioexp_task === null ? 'no' : 'a'} chip, the shadow's bit ${shadowPin(s)}, the media status ${hx(status(s))}`);
      press(s, 's2');
      ok(sha(card) === x, `${MODEL} ioexp_task off: S2 with the card locked writes nothing`);
      input(pl, 'remove'); input(pl, 'unlock'); input(pl, 'insert');
      press(s, 's1'); press(s, 's2');
      ok(shadowPin(s) === 0 && status(s) === OK && files(card).length === n + 1, `${MODEL} ioexp_task off: unlocked and back in: the shadow's bit ${shadowPin(s)}, the media status ${hx(status(s))}, S2 writes: ${files(card).length} files`);
    } catch (e) { bad.push(`${MODEL}: ioexp_task off: ${e.message.slice(0, 500)}`); }
    try { pl.close_session(); } catch { /* closed */ }
    if (was === undefined) delete process.env.OM_IOEXP_TASK; else process.env.OM_IOEXP_TASK = was;
  }
  return { checks, bad, notes };
}

// host/session.mjs on the process's model, in a directory of its own
export async function wpcardScript() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs'), path = await import('node:path');
  const T = await tools(), { MODEL, status } = T;
  const { openSession } = await import('../host/session.mjs');
  const { formatCard, fileCard } = await import('../host/card.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-wpcard-' + process.pid);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const { card } = await formatCard(), file = path.join(tmp, 'card.omsd');
    fileCard(file).save(card);
    let e = null;
    try { await openSession({ model: MODEL, cardLocked: true, out: tmp }); } catch (x) { e = x; }
    ok(/--card-locked needs --card FILE/.test(e?.message ?? ''), `${MODEL}: --card-locked with a blank card is refused: ${e?.message}`);
    const kept = T.sha(fileCard(file).open());
    const s = await openSession({ model: MODEL, card: file, cardLocked: true, out: tmp });
    const run = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`step ${r.step} (${t}): ${r.error}`); return r; };
    ok(s.first.ok, `${MODEL}: --card-locked opens: ${J(s.first).slice(0, 200)}`);
    for (const t of ['wait:1500', 's1', 's2']) run(t);
    const w0 = run(`read:${hx(T.word)}:4`).hex;
    const out = run('card:out'), un = run('card:unlock'), on = run('card:lock');
    ok(w0 === '00300000' && out.slot.locked === true && !un.slot.locked && on.slot.locked === true && !on.slot.present, `${MODEL}: the media status word's bytes ${w0} (want 00300000); the steps' slot records ${J([out.slot, un.slot, on.slot])}`);
    run('power:off'); run('restart'); run('wait:500');
    run('card:in');
    ok(run(`read:${hx(T.word)}:4`).hex === '00300000', `${MODEL}: after a restart with the card out and locked, card:in puts it in locked`);
    const sum = s.close();
    ok(sum.ok && sum.pokes.length === 0 && T.sha(fileCard(file).open()) === kept, `${MODEL}: the card's file keeps its sectors, no poke: ${J({ ok: sum.ok, pokes: sum.pokes })}`);
    const doc = (k) => JSON.parse(fs.readFileSync(path.join(tmp, `session-${k}.json`), 'utf8'));
    ok(doc(1).card_locked === true && doc(1).card_out === undefined && doc(2).card_locked === true && doc(2).card_out === true, `${MODEL}: the logs' starts: ${J([1, 2].map((k) => [doc(k).card_locked, doc(k).card_out]))}`);
    // --replay of session 2: the slot empty and the card in the holder's hand locked
    const { Player } = await import('../src/lab/player.mjs');
    const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
    const p = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, lv_frames: 'auto', replay: path.join(tmp, 'session-2.json') },
      { ...T.env, readReplay: (f) => fs.readFileSync(path.isAbsolute(f) ? f : path.join(tmp, f), 'utf8') });
    let got = null;
    const close = p.close_session.bind(p);
    p.close_session = () => { if (p.session !== null && got === null) got = { status: hx(status(p.session)), present: p.session.storage.card.present, locked: p.session.storage.card.locked }; close(); };
    p.submit({ type: 'control', op: 'quit' });
    p.run();
    ok(got?.present === false && got.locked === true && got.status === '0x1001', `${MODEL}: --replay of session 2 starts with the slot empty and its card locked: ${J(got)}`);
  } catch (e) { bad.push(`${MODEL}: host/session.mjs: ${e.message.slice(0, 500)}`); }
  fs.rmSync(tmp, { recursive: true, force: true });
  return { checks, bad, notes };
}

export async function wpcardRefused() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  for (const o of [{ cardLocked: true, noCard: true }, { noCard: true, tokens: ['card:lock'] }]) {
    let e = null;
    try { (await openSession({ model: MODEL, ...o })).close(); } catch (x) { e = x; }
    ok(/the rule reads no write-protect pin in/.test(e?.message ?? ''), `${MODEL}: ${J(o)} is refused by name: ${e?.message}`);
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), parts = { '--units': ['card:lock and the lock\'s units', wpcardUnits], '--session': ['a card with its lock switch set', wpcardSession],
    '--script': ['--card-locked through the session module', wpcardScript], '--refused': ['a body with no write-protect pin', wpcardRefused] };
  const run = argv.length ? argv : ['--units', '--session', '--script'];
  let n = 0;
  for (const a of run) {
    if (!parts[a]) { console.error(`usage: node emu/test/test_wpcard.mjs [${Object.keys(parts).join('] [')}]`); process.exit(2); }
    const r = await parts[a][1]();
    console.log(`${parts[a][0]}: ${r.checks - r.bad.length}/${r.checks}`);
    (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
