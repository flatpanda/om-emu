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
//               ways; then (E134, docs/hle-gaps/4.8.md 4.8.32) the second card out and in again by S-MEDIA's
//               requests (the power off, command 6, then command 1 and the mount again), and S2 at slot 2 with the
//               async write on (FILECLBK 0xf3): the file's data as command 4, every buffer free after the slave's answer;
//               then (4.8.33) commands 8 and 9's gates in drive 1's record closed, their senders silent, and with each
//               gate opened its command refused by S-SASICFILE with the gate named
//   node emu/test/test_slot2_rule.mjs        (OM_EMU_MODEL=E139|E134|E125; exit 1 on a failed check)
import { SdCard } from '../src/lab/sdcard.mjs';
import { openVolume } from '../refs/volume.mjs';

const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
const { Player } = await import('../src/lab/player.mjs');
const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
const { STORAGE: F, SECOND, DRIVE_NO_CARD } = await import('../src/lab/storage.mjs');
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
const { slot: SAVE } = F.slots.record, names = F.names;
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
  shoot(s);
  const d = store.files[0], f2 = has(cardA, 2);
  ok(store.files.length === 1 && d.path.startsWith(`${second}:`) && d.number === 2 && f2?.size === d.size && has(cardA, 1) && !has(cardB, 1) && (want ? writes() > 0 && store.port_commands[SECOND] === ports : true),
    `two cards, the save slot at slot 2: S2's file ${d?.path} on the second card (${f2?.size} bytes beside its first picture, read independently), none on the first${want ? `; ${writes()} writes through S-SASICFILE, port 1 ${store.port_commands[SECOND]} commands` : ''}`);
  const w2 = writes();
  s.set(SAVE, 0); idle(s, 300);
  shoot(s);
  const c = store.files[1], f1 = has(cardB, 1);
  ok(store.files.length === 2 && c.path.startsWith(`${names.drive}:`) && f1?.size === c.size && !has(cardA, 3) && writes() === w2,
    `two cards, the save slot at slot 1: S2's file ${c?.path} on the first card (${f1?.size} bytes), the second card got none`);
  if (want) {
    // E134: the second card's removal and insertion by S-MEDIA's requests, driven here (the HLS side reads no second
    // slot's switch, 4.8.17): sdmem's card info clear for drive 1 (FILECLBK 0x12, logsec operation 1) goes to the
    // slave as command 6, the power off, with no card in the slot; the insertion initialises the card again (command 1)
    const since = (n) => slave.requests.slice(n).map(([k]) => k);
    let n = slave.requests.length;
    cardA.remove();
    store.remove('S-MEDIA', SECOND);
    const out = store.status_word(SECOND), off = since(n);
    cardA.insert();
    n = slave.requests.length;
    store.insert_second('S-MEDIA');
    const back = since(n);
    ok(J(off) === J([POWER_OFF]) && out === (DRIVE_MOUNTED & ~0x80) && back[0] === CARD_INFO && back.filter((k) => k === CARD_INFO).length === 1 && back.includes(READ)
      && store.second.mounted && store.second.dcf?.file === 3,
      `two cards, the second card out and in again: the removal's command ${J(off)} (drive status ${hx(out)}), the insertion's ${J([...new Set(back)])}, mounted ${store.second.mounted}, its next file ${store.second.dcf?.file}`);
    // the async write FILECLBK's code 0xf3 turns on (4.8.32): S2's file data go to the slave as command 4, which the
    // master answers itself, and the slave's answer frees the buffer (no buffer of the master's table is left in use)
    n = slave.requests.length;
    store.request(ASYNC_ON, 0, 0, 'async write on', 'test');
    s.set(SAVE, 1); idle(s, 300);
    shoot(s);
    const w = slave.requests.slice(n), e = store.files[2], head = w.length ? cardA.read(w[0][1], 1) : null;
    const used = Array.from({ length: F.slave.buffers.count }, (_, k) => s.lab.sim.read(F.slave.buffers.table + F.slave.buffers.size * k + 1, 1)[0] & 1).filter(Boolean).length;
    ok(store.files.length === 3 && e.path.startsWith(`${second}:`) && e.number === 3 && w.length > 0 && w.every(([k]) => k === ASYNC_WRITE)
      && head?.[0] === 0xff && head?.[1] === 0xd8 && used === 0 && slave.pending.length === 0,
      `two cards, the async write at slot 2: S2's file ${e?.path}, the slave's requests ${J(w)}, the first sector's head ${head ? hx(head[0] << 8 | head[1]) : null} on the card, ${used} buffers left in use`);
    // commands 8 and 9's gates (docs/hle-gaps/4.8.md 4.8.33): drive 1's record, the slave's card information as the
    // lab gives it (the first slot's), has neither the SCR's CMD20 support (bit 32) nor the byte +336, so neither
    // sender sends anything; with the gate opened in the record each sends its command, which S-SASICFILE refuses
    // with the gate named (the controls: the closed gates' checks would pass if the senders did not run at all)
    const sim = s.lab.sim, [[base, size]] = F.slave.sdmem, rec = (d) => base + size * d, { scc, remount } = F.slave.gates;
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
  }
} catch (e) { bad.push(`two cards: ${e.message.slice(0, 600)}`); }
try { pl?.close_session(); } catch { /* closed */ }

console.log(`${MODEL}'s second card slot by the rule: ${checks - bad.length}/${checks}`);
bad.forEach((t) => console.log('  ', t));
process.exitCode = bad.length ? 1 : 0;
