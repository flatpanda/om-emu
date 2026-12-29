// The second card slot on the bodies whose slots the rule reads (src/fw/models.mjs card_fs.second_slot with the
// detect UI_IN's level alone: E139, E134, E125; docs/hle-gaps/4.8.md 4.8.17, 4.8.29, 4.8.31), on the body of
// OM_EMU_MODEL, in play sessions (firmware). X unless tagged. test_storage.mjs --slot2 covers E143 and E146, whose HLS
// control S-CARD's flags need; these bodies have none, so this test reads the slots through the SD driver's detect, the
// file layer's drive status, S-SDCARD's port counts and the cards themselves:
//   one card    the detect answers a card in slot 1 and none in slot 2 (the word's 0x1301), drive 1's status 1, no
//               command on port 1; S2 with the save slot (card.slots record.slot) at slot 2 makes no file, back at
//               slot 1 S2 writes C:\DCIM\100OLYMP\P1010001.JPG, read back on the card by refs/volume.mjs; no
//               synchronous send to the slave ASIC's queue (S-SASIC), no request to the slave's file side
//               (S-SASICFILE)
//   two cards   a blank card in slot 1, the first session's card in slot 2: both detects 0, both drives mounted (status
//               0x13780), the second card's DCF database counting its picture (next file 2), not formatted by the
//               lab; S2 at slot 2 writes D:\DCIM\100OLYMP\P1010002.JPG, at slot 1 C:\...\P1010001.JPG; read back, the
//               second card holds files 1 and 2 and the first file 1 only. E139 and E125: the second card mounted on
//               its own port, no slave ASIC. E134: the second card is the slave ASIC's: port 1 gets no command; its
//               mount sends the access lamp's state 2 ({client 4, state 2}) to the slave ASIC's queue SASIC_SLAVE from
//               the lamp callback (the send returning to 0x50658614, D), which S-SASIC answers, and its file requests
//               go to the slave's file side, which S-SASICFILE answers: the card's information once (command 1), then
//               sector reads (command 2) for the mount and writes (command 3) for S2's file, the data over CCI both
//               ways; then (E134, docs/hle-gaps/4.8.md 4.8.32, 4.8.34) the second card out and in again at run time
//               by the card input (card:out:2, card:in:2: the switch decoded natively, S-MEDIA's kind 8; the power
//               off, command 6, then command 1 and the mount again; the slot's media status and the application's
//               card events), S2 at slot 2 with no 0xf3 sent (command 3), and S2 at slot 2 with the async write on
//               by the firmware's own sender of FILECLBK's 0xf3: the file's data as command 4, every buffer free
//               after the slave's answer;
//               then (4.8.33) commands 8 and 9's gates in drive 1's record closed, their senders silent, and with each
//               gate opened its command refused by S-SASICFILE with the gate named. E139 and E125 refuse card:out:2
//   the second card's format  from the menu's Card Setup, with a picture of the session on the first card: first the
//               card with the pictures above in slot 2, then a blank one: the application's start names media 1, S-MDAEND
//               mounts drive 1 after it, so the second card counts from file 1 again and its media status is OK, and the
//               first card keeps its file, its next number and the lab's record of its picture; S2 at slot 2 then writes
//               file 1 there, and All Erase of that card leaves the lab's record of the first card's picture alone
//   the save modes  with one card the modes 1, 3 and 5 record on it and 2 and 4 (the arrow down) make no file, with two
//               the modes 4 and 5 record on both, each packet with the mode in its RecordMediaMode (4.3.124)
//   node emu/test/test_slot2_rule.mjs        (OM_EMU_MODEL=E139|E134|E125; exit 1 on a failed check)
import { SdCard } from '../src/lab/sdcard.mjs';
import { openVolume } from '../refs/volume.mjs';
import { MenuWalk } from '../src/lab/menuwalk.mjs';

const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
const { Player } = await import('../src/lab/player.mjs');
const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
const { STORAGE: F, SECOND, DRIVE_NO_CARD } = await import('../src/lab/storage.mjs');
const { MEDIA_NOT_PRESENT, MEDIA_OK } = await import('../src/lab/media.mjs');
const { cardStatusAddr, CARD_STATUS } = await import('../src/lab/camapp.mjs');
const { SASIC_SLAVE_NAMES, MenuLab } = await import('../src/lab/menu.mjs');
const { objectNameId } = await import('../src/fw/facts.mjs');

// the SD driver's detect for an empty slot, and a mounted drive's status (docs/hle-gaps/4.8.md 4.8.17, X)
const DETECT_NO_CARD = 0x1301, DRIVE_MOUNTED = 0x13780;
// E134's access lamp callback: the return of its synchronous send to SASIC_SLAVE (0x5065860d's call, D) and the
// message it sends for state 2 ({lamp field 4, state 2}, 0x50658597..0x506585cc, D); by body: only E134 has it
const SASIC_SEND = { E134: { ret: 0x50658614, msg: [4, 2] } };
// S-SASICFILE's commands (src/lab/sasicfile.mjs): the card's information, a sector read, a sector write
const CARD_INFO = 1, READ = 2, WRITE = 3;
// E134's commands met by the removal, the insertion and the async write (docs/hle-gaps/4.8.md 4.8.32): the power off,
// the write the master answers itself, and FILECLBK's code that turns the async write on (0x50659e7f, D)
const POWER_OFF = 6, ASYNC_WRITE = 4, ASYNC_ON = 0xf3;
// E134's commands 8 (the speed class control, sdmem operation 9) and 9 (operation 10), whose senders the master gates
// on the slave card's records (docs/hle-gaps/4.8.md 4.8.33)
const SCC = 8, REMOUNT = 9;
// E134's second slot at run time (docs/hle-gaps/4.8.md 4.8.34, D): the application's event post (0x508cbf91) and the
// card-in and card-out events its handler of the mount notification posts for the kind 8 (324, 325;
// 0x5082abdb, 0x5082ac9f), the media status setter's word of the kind 8 (0x508295ee); the file layer's senders of
// FILECLBK's 0xf3 and 0xf2 (0x506506a3, 0x506506f2: each builds its message and posts it to FILECLBK's queue) and the
// async write's half word that 0xf3 sets and 0xf2 clears (0x506506e6, 0x50650735)
const RUNTIME2 = { E134: { app_post: 0x508CBF91, card_events: [324, 325], status2: 0x620BD784, async_post: [0x506506A3, 0x506506F2], async_flag: 0x6239D1C4 } };
const ASYNC_OFF = 0xf2;
// the labs whose S-SASIC reads its queue (observed only: the send's record outlives a bring-up that stops)
const sasicLabs = [], sasicIds = MenuLab.prototype.sasic_ids;
MenuLab.prototype.sasic_ids = function () { if (!sasicLabs.includes(this)) sasicLabs.push(this); return sasicIds.call(this); };

const bad = [];
let checks = 0;
const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
const J = JSON.stringify, hx = (v) => '0x' + (v >>> 0).toString(16), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ');

if (!F?.slots || !MODEL_INFO.card_fs?.second_slot || F.hls?.ctrl) {
  console.log(`${MODEL}: not a body whose second slot the rule reads (card.slots, no HLS control)`);
  process.exit(1);
}
const { slot: SAVE, mode: MODE } = F.slots.record, names = F.names;
const DIR = `DCIM/100${names.folder}`, file = (n) => `${DIR}/${names.file}${String(n).padStart(4, '0')}.${names.ext}`;
const second = String.fromCharCode(names.drive.charCodeAt(0) + 1);
const holder = (card) => ({ open: () => card, save() {} });
const env = () => ({ rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
const player = (card, card2 = null) => {
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { ...env(), card: holder(card), ...(card2 ? { card2: holder(card2) } : {}) });
  pl.open_session();
  return pl;
};
const idle = (s, ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
const shoot = (s) => { s.key('s1', 'down'); s.camapp.pump(); idle(s, 600); s.key('s2', 'down'); s.camapp.pump(); idle(s, 1200); s.key('s2', 'up'); s.key('s1', 'up'); s.camapp.pump(); idle(s, 800); };
const state = (s) => ({ det: [0, 1].map((d) => s.storage.detect(d)), drive: [0, 1].map((d) => s.storage.status_word(d)), ports: [...s.storage.port_commands] });
const show = (x) => J({ ...x, det: x.det.map(hx), drive: x.drive.map(hx) });
const vol = (card) => { try { return openVolume((lba, n) => card.read(lba, n)); } catch { return null; } };
const has = (card, n) => vol(card)?.find(file(n)) ?? null;
const sasicSends = (s) => s.lab.sasic_sends.map(([q, , msg, site]) => [q, msg, site]);

// the object-name table: the slave ASIC's queue and task on E134 alone (D, the 19 images: 221 and 145 on E134)
const image = loadImage(), [sq, st] = SASIC_SLAVE_NAMES.map((n) => objectNameId(image, n)), want = SASIC_SEND[MODEL] ?? null;
ok(want ? sq === 221 && st === 145 : sq === null && st === null, `${MODEL}'s object-name table: ${SASIC_SLAVE_NAMES.join(', ')} ${sq}, ${st}`);

const cardA = new SdCard(), cardB = new SdCard();
// ---- one card: slot 2 empty
let pl = null;
try {
  pl = player(cardA);
  const s = pl.session;
  idle(s, 1500);
  const x = state(s);
  ok(x.det[0] === 0 && x.det[SECOND] === DETECT_NO_CARD && x.drive[0] === DRIVE_MOUNTED && x.drive[SECOND] === DRIVE_NO_CARD && x.ports[0] > 0 && x.ports[SECOND] === 0,
    `one card: the detect answers a card in slot 1 and none in slot 2, drive 1 has no card, port 1 no command: ${show(x)}`);
  s.set(SAVE, 1); idle(s, 300);
  shoot(s);
  ok(s.storage.files.length === 0, `one card, the save slot (setting ${SAVE}) at slot 2: no file (${J(s.storage.files.map((f) => f.path))})`);
  s.set(SAVE, 0); idle(s, 300);
  shoot(s);
  const f = s.storage.files[0], f1 = has(cardA, 1);
  ok(s.storage.files.length === 1 && f.path === `${names.drive}:\\${DIR.replace('/', '\\')}\\${names.file}0001.${names.ext}` && f1?.size === f.size,
    `one card, the save slot at slot 1: S2's file ${f?.path} on the card (${f1?.size} bytes, read independently)`);
  ok(s.lab.sasic_sends.length === 0 && !pl.stand_ins_in_use().includes('S-SASIC') && !s.storage.slave?.requests.length && !pl.stand_ins_in_use().includes('S-SASICFILE'),
    `one card: no send to the slave ASIC's queue, no request to its file side: ${J(sasicSends(s))}, ${J(s.storage.slave?.requests ?? [])}`);
} catch (e) { bad.push(`one card: ${e.message.slice(0, 600)}`); }
try { pl?.close_session(); } catch { /* closed */ }

// ---- two cards: a blank one in slot 1, the card with the picture in slot 2
sasicLabs.length = 0;
try {
  pl = player(cardB, cardA);
  const s = pl.session, store = s.storage, slave = store.slave, used = () => pl.stand_ins_in_use();
  idle(s, 1500);
  const x = state(s), mounted = x.det.join() === '0,0' && x.drive.every((d) => d === DRIVE_MOUNTED) && store.second.mounted && !store.second.formatted && store.second.dcf?.file === 2;
  if (want) {
    // the second slot is the slave ASIC's: no command on port 1, the access lamp's sends to SASIC_SLAVE, the mount's
    // requests to the slave's file side
    const sends = sasicLabs.flatMap((l) => l.sasic_sends.map(([q, , msg, site]) => [q, msg, site]));
    ok(sends.length > 0 && J(sends[0]) === J([sq, want.msg, hx(want.ret)]) && sends.every(([q, , site]) => q === sq && site === hx(want.ret)) && used().includes('S-SASIC'),
      `two cards: the access lamp's sends to the slave ASIC's queue, S-SASIC's: ${J(sends)}`);
    const cmds = (slave?.requests ?? []).map(([c]) => c);
    ok(mounted && x.ports[SECOND] === 0 && cmds.filter((c) => c === CARD_INFO).length === 1 && cmds[0] === CARD_INFO && cmds.includes(READ) && !cmds.includes(WRITE)
      && slave.transfers[0] > 0 && used().includes('S-SASICFILE'),
      `two cards: both detects 0, both drives mounted, the second through the slave ASIC (no command on port 1, S-SASICFILE's card information then reads), not formatted by the lab, its next file ${store.second.dcf?.file}: ${show(x)}, commands ${J([...new Set(cmds)])}, CCI ${J(slave?.transfers)}`);
  } else {
    ok(mounted && x.ports[SECOND] > 0,
      `two cards: both detects 0, both drives mounted, the second on its own port and not formatted by the lab, its next file ${store.second.dcf?.file}: ${show(x)}`);
    ok(s.lab.sasic_sends.length === 0 && !used().includes('S-SASIC') && !slave && !used().includes('S-SASICFILE'), `two cards: no send to a slave ASIC's queue, no slave file side: ${J(sasicSends(s))}`);
  }
  const ports = x.ports[SECOND], writes = () => (slave?.requests ?? []).filter(([c]) => c === WRITE).length;
  s.set(SAVE, 1); idle(s, 300);
  const wB = cardB.writes;
  shoot(s);
  const d = store.files[0], f2 = has(cardA, 2), stray = cardB.writes - wB;
  ok(store.files.length === 1 && d.path.startsWith(`${second}:`) && d.number === 2 && f2?.size === d.size && has(cardA, 1) && stray === 0 && vol(cardB) && !has(cardB, d.number) && (want ? writes() > 0 && store.port_commands[SECOND] === ports : true),
    `two cards, the save slot at slot 2: S2's file ${d?.path} on the second card (${f2?.size} bytes beside its first picture, read independently), none on the first (${stray} sectors written)${want ? `; ${writes()} writes through S-SASICFILE, port 1 ${store.port_commands[SECOND]} commands` : ''}`);
  const w2 = writes();
  s.set(SAVE, 0); idle(s, 300);
  const wA = cardA.writes;
  shoot(s);
  const c = store.files[1], f1 = has(cardB, 1);
  ok(store.files.length === 2 && c.path.startsWith(`${names.drive}:`) && f1?.size === c.size && cardA.writes === wA && writes() === w2,
    `two cards, the save slot at slot 1: S2's file ${c?.path} on the first card (${f1?.size} bytes), the second card got none (${cardA.writes - wA} sectors written)`);
  if (want) {
    // E134 (docs/hle-gaps/4.8.md 4.8.34): the second card out and in at run time by the Player's card input, the
    // firmware's own path: the slot's card switch (S-KEYBITS' bit), which UI_IN decodes and publishes natively, the
    // file layer's callback and the SD driver's detect natively, and S-MEDIA's part of the media manager's (its kind
    // 8, card_fs.hls_second): sdmem's card info clear for drive 1 (FILECLBK 0x12, logsec operation 1) goes to the
    // slave as command 6, the power off, with no card in the slot; the insertion initialises the card again (command
    // 1) and mounts it; the second slot's media status word (8 bytes below the first's) NOT_PRESENT, then OK; the
    // application's handler of the mount notification posts its card-out 325 and card-in 324 natively
    const R = RUNTIME2[MODEL], since = (n) => slave.requests.slice(n).map(([k]) => k), m = s.camapp.media, sim = s.lab.sim;
    const status2 = () => sim.u32(R.status2) >>> 0, notes = (n) => m.notified.slice(n).map(([w]) => w.replace(/^\d+ /, ''));
    const asyncFlag = () => { const b = sim.read(R.async_flag, 2); return b[0] | b[1] << 8; };
    const app = [];
    s.lab.observe(R.app_post, (l, r) => { if (R.card_events.includes(r.d0 & 0xFFFF)) app.push(r.d0 & 0xFFFF); }, 'obs-app-card-event');
    let n = slave.requests.length, k = m.notified.length;
    s.card_input('remove', 2);
    const out = store.status_word(SECOND), off = since(n), outStatus = status2(), outNotes = notes(k), outApp = app.splice(0);
    ok(J(off) === J([POWER_OFF]) && out === DRIVE_NO_CARD && !store.second.mounted && outStatus === MEDIA_NOT_PRESENT && J(outNotes) === J(['{8, 0, 0}'])
      && J(outApp) === J([R.card_events[1]]) && used().includes('S-MEDIA'),
      `two cards, card:out:2 at run time: the slave's commands ${J(off)}, drive 1's status ${hx(out)}, the slot's media status ${hx(outStatus)}, S-MEDIA's notifications ${J(outNotes)}, the application's card events ${J(outApp)}`);
    n = slave.requests.length; k = m.notified.length;
    s.card_input('insert', 2);
    const back = since(n), inStatus = status2(), inNotes = notes(k), inApp = app.splice(0);
    ok(back[0] === CARD_INFO && back.filter((c) => c === CARD_INFO).length === 1 && back.includes(READ) && store.status_word(SECOND) === DRIVE_MOUNTED
      && store.second.mounted && store.second.dcf?.file === 3 && inStatus === MEDIA_OK && J(inNotes) === J(['{8, 1, 0}', '{8, 1, 2}', '{8, 1, 8}'])
      && J(inApp) === J([R.card_events[0]]),
      `two cards, card:in:2 at run time: the slave's commands ${J([...new Set(back)])}, drive 1's status ${hx(store.status_word(SECOND))}, mounted ${store.second.mounted}, its next file ${store.second.dcf?.file}, the slot's media status ${hx(inStatus)}, S-MEDIA's notifications ${J(inNotes)}, the application's card events ${J(inApp)}`);
    // S2 at slot 2 after it: the file layer's single-shot write (command 3); the firmware's sender of 0xf3 (the
    // continuous shoot's start, 0x506506a3) is not called and the async write's half word stays 0 (its control: the
    // sender called below, which the same observer sees)
    const f3 = [];
    s.lab.observe(R.async_post[0], () => f3.push(ASYNC_ON), 'obs-async-on');
    s.lab.observe(R.async_post[1], () => f3.push(ASYNC_OFF), 'obs-async-off');
    n = slave.requests.length;
    s.set(SAVE, 1); idle(s, 300);
    shoot(s);
    const w3 = since(n), g = store.files[2], f3s = f3.splice(0);
    ok(store.files.length === 3 && g.path.startsWith(`${second}:`) && g.number === 3 && w3.includes(WRITE) && !w3.includes(ASYNC_WRITE) && f3s.length === 0 && asyncFlag() === 0 && has(cardA, 3)?.size === g.size,
      `two cards, S2 at slot 2 after card:in:2, no 0xf3: S2's file ${g?.path} read back (${has(cardA, 3)?.size} bytes), the slave's commands ${J([...new Set(w3)])}, the senders of 0xf3 / 0xf2 called ${J(f3s)}, the async write's half word ${asyncFlag()}`);
    // the async write (4.8.32) turned on by the firmware's own sender of FILECLBK's 0xf3 (0x506506a3, which builds
    // and posts the message itself; on the camera RecordController's notifyContinueShootStart calls it through
    // CapRec_Record's notifyContinueShoot, 4.8.34): S2's file data go to the slave as command 4, which the master
    // answers itself, and the slave's answer frees the buffer (no buffer of the master's table is left in use)
    n = slave.requests.length;
    s.lab.call(R.async_post[0], {}, null, null, 2000000); idle(s, 100);
    const on = asyncFlag(), posted = f3.splice(0);
    shoot(s);
    const w = slave.requests.slice(n), e = store.files[3], head = w.length ? cardA.read(w[0][1], 1) : null;
    const used4 = Array.from({ length: F.slave.buffers.count }, (_, i) => sim.read(F.slave.buffers.table + F.slave.buffers.size * i + 1, 1)[0] & 1).filter(Boolean).length;
    ok(J(posted) === J([ASYNC_ON]) && on === 1 && store.files.length === 4 && e.path.startsWith(`${second}:`) && e.number === 4 && w.length > 0 && w.every(([c]) => c === ASYNC_WRITE)
      && head?.[0] === 0xff && head?.[1] === 0xd8 && used4 === 0 && slave.pending.length === 0,
      `two cards, the async write at slot 2 by the firmware's sender of 0xf3 (${J(posted)}, the half word ${on}): S2's file ${e?.path}, the slave's requests ${J(w)}, the first sector's head ${head ? hx(head[0] << 8 | head[1]) : null} on the card, ${used4} buffers left in use`);
    // commands 8 and 9's gates (docs/hle-gaps/4.8.md 4.8.33): drive 1's record, the slave's card information as the
    // lab gives it (the first slot's), has neither the SCR's CMD20 support (bit 32) nor the byte +336, so neither
    // sender sends anything; with the gate opened in the record each sends its command, which S-SASICFILE refuses
    // with the gate named (the controls: the closed gates' checks would pass if the senders did not run at all)
    const [[base, size]] = F.slave.sdmem, rec = (d) => base + size * d, { scc, remount } = F.slave.gates;
    const scr = (d) => sim.read(rec(d) + scc[1], 4), flag = (d) => sim.read(rec(d) + remount[1], 1)[0];
    const sender9 = () => { const st = s.lab.alloc(new Uint8Array(16), 4); sim.write(st, Uint8Array.of(SECOND, 0)); s.lab.calls(remount[0], { a0: st }, undefined, undefined, 2000000); };
    const sender8 = (fn) => s.lab.call(scc[0], { d0: 0, d1: SECOND, a0: fn }, null, null, 2000000);
    n = slave.requests.length;
    sender8(1); sender9(); idle(s, 300);
    ok((scr(SECOND)[3] & 1) === 0 && flag(SECOND) === 0 && J(scr(SECOND)) === J(scr(0)) && flag(0) === 0 && slave.requests.length === n,
      `two cards, commands 8 and 9's gates closed: drive 1's SCR bytes ${hex(scr(SECOND))} (drive 0's ${hex(scr(0))}), its byte +${remount[1]} ${flag(SECOND)}; the senders' requests ${J(slave.requests.slice(n))}`);
    let stop9 = '';
    sim.write(rec(SECOND) + remount[1], Uint8Array.of(1));
    try { sender9(); idle(s, 500); } catch (x) { stop9 = x.message; }
    const refused9 = slave.refused;
    ok(refused9?.[0] === REMOUNT && refused9[1][2] === SECOND && /command 9 .*byte \+336 is not 0, here 1/.test(stop9),
      `two cards, command 9's gate opened (drive 1's byte +${remount[1]} 1): the sender's request refused by S-SASICFILE: ${J(refused9)}, ${stop9.slice(0, 300)}`);
    let stop8 = '';
    sim.write(rec(SECOND) + remount[1], Uint8Array.of(0));
    sim.write(rec(SECOND) + scc[1] + 3, Uint8Array.of(scr(SECOND)[3] | 1));
    try { sender8(1); } catch (x) { stop8 = x.message; }
    const refused8 = slave.refused;
    ok(refused8?.[0] === SCC && refused8[1][2] === SECOND && refused8[1].slice(8).every((b) => b === 0) && /command 8 .*CMD20 support bit set/.test(stop8),
      `two cards, command 8's gate opened (drive 1's SCR bit 32): the speed class control's request refused by S-SASICFILE, its function byte 1 nowhere in the message (sectors and LBA 0): ${J(refused8)}, ${stop8.slice(0, 300)}`);
  } else {
    // E139 and E125: the HLS side gives no second slot (no card_fs.hls_second), so the card input refuses a run-time
    // change of the second slot, naming the reason (4.8.17)
    let why = '';
    try { s.card_input('remove', 2); } catch (x) { why = x.message; }
    ok(/HLS media side has no second slot's switch/.test(why) && store.second.mounted, `two cards, card:out:2 refused: ${why.slice(0, 200)}`);
  }
} catch (e) { bad.push(`two cards: ${e.message.slice(0, 600)}`); }
try { pl?.close_session(); } catch { /* closed */ }

// ---- the save modes, which the packet carries as RecordMediaMode (its +281, docs/hle-gaps/4.3.md 4.3.124)
for (const [two, control] of [[false, 1], [true, 4], [true, 2]]) {
  const tag = two ? 'two cards' : 'one card', first = new SdCard();
  for (const c of [cardA]) { c.state = 'idle'; c.selected = false; c.bus4 = false; }
  try {
    pl = player(first, two ? cardA : null);
    const s = pl.session, store = s.storage, rec = store.rec, P = rec.R.packet.fields, seen = [], by = {}, native = rec.image_queue.bind(rec);
    rec.image_queue = (pk, ...a) => { seen.push(s.lab.sim.read(pk + P.RecordMediaMode, 1)[0]); return native(pk, ...a); };
    idle(s, 1500);
    s.set(SAVE, 0);
    const press = (m) => {
      const n = store.files.length, k = seen.length;
      s.set(MODE, m); idle(s, 300);
      shoot(s);
      const made = store.files.slice(n);
      return [made.length, ...seen.slice(k), made.every((f) => (vol(f.path.startsWith(`${second}:`) ? cardA : first)?.find(f.path.slice(3).replaceAll('\\', '/'))?.size ?? -1) === f.size)];
    };
    // (still open: Dual Independent on two cards, whose second image's settings are read on E143, E146 and E147 alone)
    if (control === 2) {
      let why = null;
      try { press(control); } catch (e) { why = e.message; }
      ok(/Dual Independent \(RecordMediaMode 2\) on a body whose/.test(why ?? ''), `${tag}, Dual Independent: S2 stops by name: ${(why ?? 'no stop').slice(0, 200)}`);
      pl.close_session();
      continue;
    }
    for (const m of two ? [1, 4, 5] : [1, 3, 5, 2, 4]) by[m] = press(m);
    // (one card: Auto Switch and the arrow up record on it, the arrow down makes no file; two: Dual Same on both)
    const want = two ? { 1: [1, 1, true], 4: [2, 4, true], 5: [2, 5, true] } : { 1: [1, 1, true], 3: [1, 3, true], 5: [1, 5, true], 2: [0, true], 4: [0, true] };
    ok(J(by) === J(want), `${tag}, by save mode (setting ${MODE}) [files, the packet's RecordMediaMode, read back on their cards]: ${J(by)}`);
    // the control: a packet whose byte the lab does not know, as before, stops the session
    const at = P.RecordMediaMode;
    let stop = null;
    delete P.RecordMediaMode;
    rec.image_queue = native;
    try { press(control); } catch (e) { stop = e.message; } finally { P.RecordMediaMode = at; }
    ok(/this body's packet \(fact rec_file\) has no RecordMediaMode/.test(stop ?? ''), `${tag}, the byte not known: S2 stops: ${(stop ?? 'no stop').slice(0, 200)}`);
  } catch (e) { bad.push(`${tag}, the save modes: ${(e.stack ?? e.message).slice(0, 900)}`); }
  try { pl?.close_session(); } catch { /* closed */ }
}

// ---- the second card formatted from the menu (S-MDAEND's end with media 1)
const goals = (what) => [{ row: ['Card Setup'] }, { pass: ['Select Card to Set Up'], key: 'ok' }, { row: [what] }, { row: ['Yes'] }];
for (const [what, card2] of [['with pictures', cardA], ['blank', new SdCard()]]) {
  const tag = `the second card (${what}) formatted`;
  try {
    for (const c of [cardB, card2]) { c.state = 'idle'; c.selected = false; c.bus4 = false; }
    pl = player(cardB, card2);
    const s = pl.session, store = s.storage, media = s.camapp.media, status2 = () => s.lab.sim.u32(cardStatusAddr(CARD_STATUS, 1)) >>> 0;
    idle(s, 1500);
    s.set(SAVE, 0); idle(s, 300);
    shoot(s);
    const { number } = store.files[0], first = [store.next_file, store.dcf.file], before = [store.second.mounted, store.second.next_file];
    ok(before[0] === (what !== 'blank') && s.camapp.images.length === 1 && has(cardB, number), `${tag}: before it: drive 1 mounted ${before[0]}, next file ${before[1]}; the session's picture ${number} on the first card`);
    const press = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(s, 150); s.key(k, 'up'); s.camapp.pump(); idle(s, 600); };
    // (the card choice's cursor starts on the first card: DOWN before its OK)
    const walk = new MenuWalk({ press: (k) => { if (/the screen "Select Card/.test(walk.log.at(-1))) press('down'); press(k); }, frame: () => s.frame('boundary'), draws: () => s.lab.draw_log, steps: () => s.osd_steps() });
    press('menu');
    walk.to(goals('Format'));
    for (let i = 0; i < 200 && media.formats === 0; i++) idle(s, 50);
    const { dcf, next_file, mounted } = store.second;
    ok(media.formats === 1 && media.ended === 1 && media.started.media === SECOND && mounted && dcf.file === 1 && next_file === 1 && status2() === MEDIA_OK && vol(card2)?.list().length === 0,
      `${tag}: the start ${J(media.started)}, drive 1 mounted ${mounted}, its next file ${next_file} (${dcf.file}), media status ${hx(status2())}, the root ${J(vol(card2)?.list().map((e) => e.name))}`);
    ok(J([store.next_file, store.dcf.file]) === J(first) && has(cardB, number) && s.camapp.images.length === 1 && s.camapp.images[0].number === number && s.camapp.images[0].drive === 0,
      `${tag}: the first card keeps its picture ${number}, its next file ${store.next_file} (${first[0]}) and the lab's ${s.camapp.images.length} record(s)`);
    press('menu'); idle(s, 1000); press('s1');
    s.set(SAVE, 1); idle(s, 300);
    shoot(s);
    const f = store.files[1];
    ok(store.files.length === 2 && f.path.startsWith(`${second}:`) && f.number === 1 && has(card2, 1)?.size === f.size && s.camapp.images.length === 2, `${tag}: S2 at slot 2 after it: ${f?.path}, ${has(card2, 1)?.size} bytes read back`);
    if (what !== 'blank') {
      press('menu');
      walk.to(goals('All Erase'));
      for (let i = 0; i < 200 && media.erases === 0; i++) idle(s, 50);
      ok(media.erases === 1 && media.started.media === SECOND && has(card2, 1) === null && has(cardB, number) && s.camapp.images.length === 1 && s.camapp.images[0].file.path === store.files[0].path,
        `${tag}, then All Erase of it: the start ${J(media.started)}, its file ${has(card2, 1) ? 'there' : 'gone'}, the first card's ${has(cardB, number) ? 'there' : 'gone'}, the lab's records ${J(s.camapp.images.map((im) => im.file?.path))}`);
    }
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); }
  try { pl?.close_session(); } catch { /* closed */ }
}

console.log(`${MODEL}'s second card slot by the rule: ${checks - bad.length}/${checks}`);
bad.forEach((t) => console.log('  ', t));
process.exitCode = bad.length ? 1 : 0;
