// The erase in playback, natively (src/lab/camapp.mjs H-OBJDEL, S-PLAYSEQ's eraseCurrent; docs/model-survey.md
// findings 137 to 142):
//   eraseSession  (firmware) a play session on the body of OM_EMU_MODEL (E143 by default): start, S1 and S2 three
//                 times (three pictures on the card), the first one locked by the firmware's own DCF edit (FILECLBK's
//                 DCFED_OBJ_LOCK for its fnode, sent here as the test's own action: its directory entry read-only on
//                 the card, the media API's attribute 1), PLAY (the newest shown), then the erase dialog (Delete, UP,
//                 OK) twice: PlaySingleFrame::eraseCurrent (21) each time, which S-PLAYSEQ performs with the
//                 firmware's own calls. After each: the DCF database's count, the picture shown (the last one where
//                 the erased one was the last) and its number, the GUI's state, and the card read back by the
//                 independent FAT reader (refs/volume.mjs, refs/fat.mjs): the file's entry gone and marked deleted
//                 (0xe5, its other name bytes, first cluster and size kept), every cluster of its chain free in the
//                 FAT, the free count and FSInfo's up by the chain, the other files' bytes untouched. The protected
//                 picture, the last left: the lab refuses its erase (the component answers 0xf000003a there) and
//                 the firmware's own object delete, asked directly, erases nothing (status 0, the file kept). Unlocked
//                 by the DCF edit again and erased: No Picture, no picture counted, the emptied folder removed from
//                 DCIM and its cluster free. PLAY back to the shooting screen, S1 and S2: the next picture's folder
//                 and number as the firmware's delete mount left them (X: 100-0001 again in a new folder), counted
//                 and on the card. Then the requests S-PLAYSEQ refuses, each at its execute as the observer meets it:
//                 the erases whose component path is not read (23, 301, 510, 395, 396, 497; the synchronous 265) and
//                 the edits' saves (finding 141's fifteen), with nothing taken.
//                 On E122 the dialog's Yes waits on a GUI timer, which counts on the second timer unit
//                 (src/dev/timer2.mjs, finding 155): the erase goes through the dialog as on E143.
//                 On a body without the native erase (the rule reads no calls, or its DCF database does not hold the
//                 pictures in the session: ERASE_NATIVE has the others) the session takes two pictures and checks that
//                 eraseCurrent is refused at its execute and both files stay. On every body outside ERASE_DIALOG
//                 Delete is pressed in playback and must open no dialog.
//                 The session is camapp 1's (the Player's camapp '1'): S-PLAYSEQ and S-PLAYCOMP are its stand-ins, and
//                 under control camapp 3 (E143's default) the play module erases natively and installs neither
//                 (docs/hle-gaps/4.3.md 4.3.39). On E143 a camapp 3 session follows (nativeEraseSession): the same
//                 erases through the dialog, read back on the card, the protected picture kept, No Picture after the
//                 last and 100-0001 again. Then nativePlayEditSession (4.3.60): the requests S-PLAYSEQ refuses under
//                 camapp 1, sent from the GUI natively: the wizard's Rating (the file rewritten in place), Protect
//                 (read-only on the card), Erase Selected (PlyCom::erase, 301, the file erased), JPEG Edit's Black &
//                 White (canColor answers no for the lab's 1620 x 1080 picture, no save) and Resize (its save, 120,
//                 encodes the 1280 x 960 picture and its thumbnail on S-IMGPIPE and writes a new file, 4.3.62).
//   node emu/test/test_erase.mjs   (with OM_EMU_MODEL=E146 etc.; exit 1 on a failure)
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';

// the bodies whose eraseCurrent runs natively (X, 2026-11-11; the rule's calls and REC_FILE's or the recorder's
// registration in the DCF database, src/lab/camapp.mjs erase_native), held strictly both ways; E130, E133, E129 and
// E122 since REC_FILE runs natively there too (e130-recfile, e118-recfile; X at the round's merge: their DCF database
// holds the session's pictures; E118 and E120 have no erase fact); E145 and E132 since their REC_FILE runs natively
// (2026-11-16, docs/model-survey.md finding 156; X: 30 of 30 checks on each, no Delete dialog, as E129's)
export const ERASE_NATIVE = new Set(['E143', 'E146', 'E147', 'E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E129',
  'E145', 'E132', 'E122']);
// the bodies whose Delete in playback opens the erase dialog in the lab (X; finding 138 for E143 and, with the media
// status at the word the setter's SD case stores, E137 and E125, finding 111 for the others), held strictly: on a
// body outside them Delete is pressed and must open nothing (or, on NO_DELETE_KEY's, be refused by the player), and on
// a native one the session then erases by S-PLAYSEQ's erase itself (erase() below). The E118 family's Delete opens it
// since its REC_FILE runs natively (X at the round's merge; I: the DCF database now holds the pictures, the one
// difference there); their Yes acts on a GUI timer, which runs since the lab models the second timer unit (finding 155,
// src/dev/timer2.mjs; X: E122 erases through it, E118's and E120's OK sends request 21, test/test_playinfo.mjs)
export const ERASE_DIALOG = new Set(['E143', 'E146', 'E147', 'E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E122', 'E118', 'E120']);
// the bodies whose UI_IN tables hold no Delete key (finding 111; the player refuses the key there, X)
export const NO_DELETE_KEY = new Set(['E145', 'E129', 'E132']);
// of the native bodies, those whose shooting service starts again after PLAY's return from playback in the lab (X); on
// the others S1 and S2 release nothing there, with or without an erase (X: PLAY and PLAY again with no picture on
// E142; not the erase's, open), so the next picture's number is not taken there. E122's starts again (X, finding 155:
// 100-0001 in a new folder, as E143's)
export const SHOOTS_AFTER_PLAY = new Set(['E143', 'E146', 'E147', 'E144', 'E148', 'E139', 'E134', 'E125', 'E122']);
const START_KEYS = { E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
const WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', NONE = 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE';
// FILECLBK's codes of the DCF edit's lock and unlock of one object (DCFED_OBJ_LOCK, DCFED_OBJ_UNLOCK: dcfedit's ops 4
// and 5, E143 0x50872e28; the block's +2 drive, +4 the fnode, +12 0), D
const DCFED_OBJ_LOCK = 0x23, DCFED_OBJ_UNLOCK = 0x24, READ_ONLY = 0x01;
const REFUSED_ERASES = [23, 301, 510, 395, 396, 497], REFUSED_SAVES = [120, 131, 142, 164, 173, 186, 281, 284, 331, 404, 408, 456, 477, 533, 535];
const SYNC_ERASE = 265, RSB_REQUEST = 236;

// the card as the independent reader sees it: the pictures' folder (or null), its entries by name with each one's
// chain, bytes and their digest, its deleted entries, the FAT's free count and FSInfo's
function readCard(openVolume, st) {
  const v = openVolume((lba, n) => st.card.read(lba, n)), dcim = v.find('DCIM'), dir = dcim && v.list(dcim).find((e) => e.dir && /^1\d\d/.test(e.name)) || null;
  const files = new Map((dir ? v.list(dir) : []).filter((e) => !e.dir).map((e) => { const data = v.data(e); return [e.name, { ...e, chain: v.chain(e.cluster), data, sha: createHash('sha256').update(data).digest('hex') }]; }));
  return { v, dcim, dir, files, deleted: dir && v.type === 'FAT32' ? v.deleted(dir) : [], free: v.freeClusters(), fsinfo: v.fsInfo() };
}

export async function eraseSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { pack } = await import('../src/util/bytes.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '1' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, st = s.storage;
  const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); s.idle_slice(lab.lab_time() + 1200e6); };
  const name = () => lab.state_names.get(lab.state());
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  const native = ERASE_NATIVE.has(MODEL), dialog = ERASE_DIALOG.has(MODEL);
  ok(cam.erase_native() === native, `${MODEL}: eraseCurrent ${cam.erase_native() ? 'runs natively' : 'is refused'}, ${native ? 'native' : 'refused'} expected (ERASE_NATIVE)`);
  if (!st) return { checks, bad: [...bad, `${MODEL}: no file system in the session`] };
  const card = () => readCard(openVolume, st);
  const fileName = (pic) => [...card().files.keys()].find((n) => new RegExp(`${String(pic.number).padStart(4, '0')}\\.JPG$`).test(n));
  // ERASE_DIALOG held the other way: Delete on a body outside it opens nothing, or is refused where it has no key
  const noDialog = () => {
    let e = null;
    try { press('delete'); } catch (x) { e = x.message; }
    ok(NO_DELETE_KEY.has(MODEL) ? /not wired/.test(e ?? '') : e === null && name() !== WIZARD, `${MODEL}: Delete ${e ? e.slice(0, 120) : name()} (no erase dialog expected: ERASE_DIALOG)`);
  };
  // one erase: through the GUI's dialog where Delete opens it (Delete, UP to Yes, OK: the GUI sends eraseCurrent and
  // S-PLAYSEQ finishes it); else S-PLAYSEQ's erase called here as the request would have it called (the firmware's
  // calls, the list and the image shown), then PLAY out and in, since no request tells that GUI of the erase
  const erase = () => {
    if (dialog) {
      press('delete');
      ok(name() === WIZARD, `${MODEL}: Delete ${name()} (the erase dialog)`);
      press('up');
      press('ok');
    } else { noDialog(); cam.play_erase({ id: 21 }); press('play'); press('play'); }
  };
  s.idle_slice(lab.lab_time() + 1500e6);
  if (!native) {
    for (const k of [...(START_KEYS[MODEL] ?? []), 's1', 's2', 's1', 's2']) press(k);
    const before = card();
    press('play');
    if (!dialog) noDialog();
    const rsb = lab.alloc(new Uint8Array(RSB_REQUEST + 8), 4), req = lab.alloc(pack('<IIIII', 21, 0, 0, 0, 0), 4);
    lab.sim.write(rsb + RSB_REQUEST, pack('<I', req));
    let refusal = null;
    try { cam.play_execute(rsb, 0); } catch (e) { refusal = e; }
    ok(refusal !== null && /S-PLAYSEQ: play request 21 \(PlaySingleFrame::eraseCurrent\) erases from the card/.test(refusal.message), `${MODEL}: eraseCurrent at its execute: ${refusal ? refusal.message.slice(0, 200) : 'no refusal'}`);
    const after = card();
    ok(before.files.size === 2 && after.files.size === 2 && cam.play_pending.length === 0, `${MODEL}: after the refusal ${after.files.size} of ${before.files.size} files on the card, ${cam.play_pending.length} request(s) taken`);
    return { checks, bad };
  }
  for (const k of [...(START_KEYS[MODEL] ?? []), 's1', 's2', 's1', 's2', 's1', 's2']) press(k);
  const shooting = lab.state();
  ok(cam.card_images() === 3 && cam.images.length === 3, `${MODEL}: three pictures on the card (${cam.card_images()} counted, ${cam.images.length} taken)`);
  // the first picture locked by the firmware's DCF edit, before the play start reads the pictures
  const edit = (code, index, label) => {
    const pic = st.fnode(index, 'test'), blk = lab.alloc(new Uint8Array(128), 4);
    lab.sim.write(blk + 2, pack('<H', 0));
    lab.sim.write(blk + 4, pack('<I', pic.fnode));
    return st.ask(code, blk, 128, label, 'test').status;
  };
  const attribute = (index) => lab.call(cam.erase_facts().attribute, { d0: 0, d1: index }, null, null, 2000000).d0 & 0xFF;
  const lock = edit(DCFED_OBJ_LOCK, 1, 'dcf lock');
  const c0 = card(), first = [...c0.files.values()][0];
  ok(lock === 0 && (first.attr & READ_ONLY) !== 0 && attribute(1) === 1 && attribute(2) === 0,
    `${MODEL}: the DCF edit's lock of picture 1: status ${lock}, ${first.name}'s attribute 0x${first.attr.toString(16)} on the card, the API's attribute ${attribute(1)} (picture 2's ${attribute(2)})`);
  press('play');
  ok(name() === SINGLE && cam.play_cur === 2 && cam.shown()?.number === 3, `${MODEL}: PLAY ${name()}, image ${cam.play_cur + 1} of 3 shown (number ${cam.shown()?.number})`);
  // erase the newest (the last index): the picture before it is shown; then that one: the first, the protected one
  for (const [number, left, shown] of [[3, 2, 2], [2, 1, 1]]) {
    const before = card(), file = fileName({ number }), e = before.files.get(file), frame = sha(s.frame('boundary', true)[2]);
    erase();
    const after = card(), gone = after.deleted.find((d) => d.cluster === e.cluster);
    ok(name() === SINGLE && cam.erased === 4 - number && cam.card_images() === left && cam.play_list.length === left && cam.images.length === left,
      `${MODEL}: erase of ${file}: ${name()}, ${cam.erased} erased, ${cam.card_images()} counted (${left} expected), ${cam.play_list.length} listed, ${cam.images.length} records`);
    ok(cam.play_cur === shown - 1 && cam.shown()?.number === shown && sha(s.frame('boundary', true)[2]) !== frame,
      `${MODEL}: after it image ${cam.play_cur === null ? '-' : cam.play_cur + 1} shown, number ${cam.shown()?.number} (${shown} expected), the frame ${sha(s.frame('boundary', true)[2]) === frame ? 'unchanged' : 'changed'}`);
    ok(!after.files.has(file) && after.files.size === left && gone && gone.tail === file.slice(1) && gone.size === e.size,
      `${MODEL}: ${file} on the card: ${after.files.has(file) ? 'still listed' : 'gone'}, deleted entry ${gone ? `'${gone.tail}' cluster ${gone.cluster} size ${gone.size}` : 'none'} (cluster ${e.cluster}, size ${e.size})`);
    const freed = e.chain.filter((c) => after.v.next(c) === 0).length;
    ok(freed === e.chain.length && after.free === before.free + e.chain.length && after.fsinfo?.free === after.free,
      `${MODEL}: ${freed} of its ${e.chain.length} clusters free in the FAT, the free count ${before.free} -> ${after.free}, FSInfo's ${after.fsinfo?.free}`);
    const kept = [...after.files.values()].filter((x) => before.files.get(x.name)?.sha === x.sha && before.files.get(x.name)?.cluster === x.cluster).length;
    ok(kept === left, `${MODEL}: ${kept} of the ${left} other files with their bytes and first cluster as before`);
  }
  // the protected picture: the GUI is told (S-PLAYCOMP's isProtect, the list's attribute) and its Delete opens no
  // dialog (E143's blinks the protect mark and returns to the single frame by itself within a second, X), the lab
  // refuses its erase, and the firmware's own object delete erases nothing
  {
    const before = card(), file = fileName({ number: 1 });
    ok(cam.play_list[0]?.attr === 1, `${MODEL}: the picture shown is protected in the list (attribute ${cam.play_list[0]?.attr})`);
    if (dialog) {
      press('delete');
      const at = name();
      s.idle_slice(lab.lab_time() + 1500e6);
      ok(at !== WIZARD && name() === SINGLE && cam.erased === 2 && cam.card_images() === 1, `${MODEL}: Delete on the protected picture: ${at} (no erase dialog), ${cam.erased} erased, ${cam.card_images()} counted, then ${name()}`);
    }
    let refusal = null;
    try { cam.play_erase({ id: 21 }); } catch (e) { refusal = e; }
    ok(refusal !== null && /for the protected picture 100-0001 .*0xf000003a/.test(refusal.message), `${MODEL}: eraseCurrent of the protected picture: ${refusal ? refusal.message.slice(0, 160) : 'no refusal'}`);
    const r = st.api_request(() => lab.call(cam.erase_facts().object_delete, { d0: 0, d1: 1, a0: 0 }, null, null, 20000000).d0 >>> 0, 'object delete (protected)', 'test');
    const after = card();
    ok(r.status === 0 && after.files.get(file)?.sha === before.files.get(file).sha && after.free === before.free && cam.card_images() === 1,
      `${MODEL}: the firmware's object delete of the protected picture: status ${r.status}, ${file} ${after.files.has(file) ? 'kept' : 'gone'}, ${cam.card_images()} counted`);
    const unlock = edit(DCFED_OBJ_UNLOCK, 1, 'dcf unlock'), c = card();
    ok(unlock === 0 && (c.files.get(file).attr & READ_ONLY) === 0 && attribute(1) === 0, `${MODEL}: the DCF edit's unlock: status ${unlock}, the entry's attribute 0x${c.files.get(file).attr.toString(16)}, the API's ${attribute(1)}`);
    // (the list's attribute is the play start's: PLAY out and in reads the pictures again)
    press('play'); press('play');
    ok(name() === SINGLE && cam.play_cur === 0 && cam.play_list[0]?.attr === 0, `${MODEL}: PLAY again ${name()}, image ${cam.play_cur === null ? '-' : cam.play_cur + 1}, attribute ${cam.play_list[0]?.attr}`);
  }
  // erase the last picture: No Picture, and the emptied folder gone
  {
    const before = card(), file = fileName({ number: 1 }), e = before.files.get(file), folder = before.dir;
    erase();
    const after = card(), dcim = after.v.type === 'FAT32' ? after.v.deleted(after.dcim) : [];
    ok(name() === NONE && cam.card_images() === 0 && cam.play_cur === null && cam.play_list.length === 0 && cam.images.length === 0,
      `${MODEL}: erase of the last picture: ${name()}, ${cam.card_images()} counted, image ${cam.play_cur === null ? 'none' : cam.play_cur + 1}`);
    ok(after.dir === null && dcim.some((d) => d.cluster === folder.cluster && d.tail === folder.name.slice(1)) && after.v.next(folder.cluster) === 0,
      `${MODEL}: the emptied folder ${folder.name}: ${after.dir ? 'still in DCIM' : 'gone'}, deleted entries [${dcim.map((d) => d.tail).join(' ')}], its cluster ${folder.cluster} ${after.v.next(folder.cluster) === 0 ? 'free' : 'in use'}`);
    ok(e.chain.every((c) => after.v.next(c) === 0) && after.free === before.free + e.chain.length + 1 && after.fsinfo?.free === after.free,
      `${MODEL}: the file's ${e.chain.length} clusters free, the free count ${before.free} -> ${after.free}, FSInfo's ${after.fsinfo?.free}`);
  }
  // back to shooting; the next picture's number as the delete mount left the numbering
  press('play');
  ok(lab.state() === shooting, `${MODEL}: PLAY back to 0x${lab.state().toString(16)} ${name()}, the shooting screen's 0x${shooting.toString(16)}`);
  press('s1'); press('s2');
  if (SHOOTS_AFTER_PLAY.has(MODEL)) {
    const c = card(), pic = cam.images[cam.images.length - 1];
    ok(cam.card_images() === 1 && c.files.size === 1 && pic?.folder === 100 && pic?.number === 1,
      `${MODEL}: the next picture: ${cam.card_images()} counted, ${[...c.files.keys()].join(' ')} on the card, ${pic?.folder}-${String(pic?.number).padStart(4, '0')}`);
  } else ok(!cam.shooting && cam.card_images() === 0, `${MODEL}: no shooting service after playback (SHOOTS_AFTER_PLAY): ${cam.shooting ? 'it runs' : 'none'}, ${cam.card_images()} counted`);
  // the requests S-PLAYSEQ refuses, each at its execute as the observer meets it (an RSB with that request)
  {
    const rsb = lab.alloc(new Uint8Array(RSB_REQUEST + 8), 4), req = lab.alloc(new Uint8Array(20), 4), n0 = cam.play_pending.length;
    lab.sim.write(rsb + RSB_REQUEST, pack('<I', req));
    const refused = (id) => { lab.sim.write(req, pack('<I', id)); try { cam.play_execute(rsb, 0); } catch (e) { return e.message; } return null; };
    const erases = REFUSED_ERASES.map((id) => [id, refused(id)]), saves = REFUSED_SAVES.map((id) => [id, refused(id)]);
    ok(erases.every(([id, m]) => m && m.includes(`S-PLAYSEQ: play request ${id} (`) && /erases from the card; its component path is not read/.test(m)),
      `${MODEL}: the erases refused at their execute: ${erases.map(([id, m]) => `${id} ${m ? 'refused' : 'TAKEN'}`).join(', ')}`);
    ok(saves.every(([id, m]) => m && m.includes(`S-PLAYSEQ: play request ${id} (`) && /saves an edit's file/.test(m)),
      `${MODEL}: the edits' saves refused at their execute: ${saves.map(([id, m]) => `${id} ${m ? 'refused' : 'TAKEN'}`).join(', ')}`);
    let sync = null;
    try { cam.play_sync(SYNC_ERASE, 0); } catch (e) { sync = e.message; }
    ok(sync !== null && /synchronous play request 265 \(PlayRecord::erase\)/.test(sync) && cam.play_pending.length === n0, `${MODEL}: the synchronous erase 265: ${sync ? 'refused' : 'TAKEN'}, ${cam.play_pending.length - n0} request(s) taken by the refusals`);
  }
  if (MODEL === 'E143') {
    const c3 = await nativeEraseSession(Player, PLAYER_PARSER, env);
    checks += c3.checks; bad.push(...c3.bad);
    const p3 = await nativePlayEditSession(Player, PLAYER_PARSER, env);
    checks += p3.checks; bad.push(...p3.bad);
  }
  return { checks, bad };
}

// The erase under control camapp 3 (E143's default; docs/hle-gaps/4.3.md 4.3.39): the native play module erases with
// no stand-in (no S-PLAYSEQ, so cam.erased, play_list and play_cur stay the lab's untouched). Three pictures, the
// first locked by the DCF edit, PLAY; the erase dialog (Delete opens the wizard, UP, OK) twice: after each, settled
// (X: still ID_ST_DRAWING 1.2 s after OK's release), the single frame with one more view decode on S-IMGPIPE, the
// picture before the erased one the only file whose sectors the firmware read after OK (the pictures are
// byte-identical here, so the decode's stream cannot tell them), the DCF database's count and list one fewer, and the
// card read back by the independent reader as eraseSession reads it. Delete on the protected picture opens no dialog
// and keeps it; unlocked, PLAY out and in, the last erased: No Picture and the emptied folder removed. PLAY back to
// the shooting screen, S1 and S2: 100-0001 again
const SETTLE_NS = 1500e6;
async function nativeEraseSession(Player, PLAYER_PARSER, env) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { pack } = await import('../src/util/bytes.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '3' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, st = s.storage, pipe = lab.sim.m.devices.imgpipe;
  // the 1.2 s after a key in 50 ms idle slices, as the Player's own loop runs them: CamApp's tick (S-TAKEPIC's capture,
  // TAKE's answers) comes at each slice's end, and a release whose S2 meets TAKE_MAIN's take-ready (RdyFastTrig2Wait)
  // needs more than one tick before the application's stop (docs/hle-gaps/4.1.md 4.1.32)
  const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); idle(1200e6); };
  const name = () => lab.state_names.get(lab.state()), digest = () => createHash('sha256').update(s.frame('boundary', true)[2]).digest('hex');
  const card = () => readCard(openVolume, st);
  const numbers = () => cam.card_list().map((p) => `${p.folder}-${String(p.number).padStart(4, '0')}`).join(' ');
  // the files whose data the firmware read from the card since the last call (the card's sectors read, by each file's
  // cluster chain on the card c)
  const reads = new Set(), sd = st.card, readSector = sd.readSector.bind(sd);
  sd.readSector = (lba) => { reads.add(lba); return readSector(lba); };
  const readFiles = (c) => {
    const got = [...c.files.values()].filter((f) => f.chain.some((k) => { const at = c.v.sectorOf(k); for (let i = 0; i < c.v.spc; i++) if (reads.has(at + i)) return true; return false; }));
    reads.clear();
    return got.map((f) => f.name).join(' ') || '-';
  };
  const edit = (code, index, label) => {
    const pic = st.fnode(index, 'test'), blk = lab.alloc(new Uint8Array(128), 4);
    lab.sim.write(blk + 2, pack('<H', 0));
    lab.sim.write(blk + 4, pack('<I', pic.fnode));
    return st.ask(code, blk, 128, label, 'test').status;
  };
  const fileOf = (c, n) => [...c.files.keys()].find((x) => x.endsWith(`${String(n).padStart(4, '0')}.JPG`));
  const erase = () => {
    press('delete');
    ok(name() === WIZARD, `E143 camapp 3: Delete ${name()} (the erase dialog)`);
    press('up');
    reads.clear();
    press('ok');
    s.idle_slice(lab.lab_time() + SETTLE_NS);
  };
  try {
    s.idle_slice(lab.lab_time() + 1500e6);
    for (const k of ['s1', 's2', 's1', 's2', 's1', 's2']) press(k);
    const shooting = lab.state();
    ok(cam.card_images() === 3 && numbers() === '100-0001 100-0002 100-0003', `E143 camapp 3: three pictures counted (${cam.card_images()}: ${numbers()})`);
    const lock = edit(DCFED_OBJ_LOCK, 1, 'dcf lock'), c0 = card();
    ok(lock === 0 && (c0.files.get(fileOf(c0, 1)).attr & READ_ONLY) !== 0, `E143 camapp 3: the DCF edit's lock of picture 1: status ${lock}`);
    readFiles(c0);
    press('play');
    const r0 = readFiles(c0);
    ok(name() === SINGLE && r0 === fileOf(c0, 3), `E143 camapp 3: PLAY ${name()}, ${r0} read (${fileOf(c0, 3)} expected)`);
    for (const [number, left] of [[3, 2], [2, 1]]) {
      const before = card(), file = fileOf(before, number), e = before.files.get(file), runs = pipe.runs, frame = digest();
      erase();
      const after = card(), gone = after.deleted.find((d) => d.cluster === e.cluster), shown = fileOf(before, number - 1), read = readFiles(before);
      ok(name() === SINGLE && cam.card_images() === left && cam.card_list().length === left && pipe.runs > runs && read === shown && digest() !== frame,
        `E143 camapp 3: erase of ${file}: ${name()}, ${cam.card_images()} counted (${left} expected) [${numbers()}], ${pipe.runs - runs} runs, ${read} read (${shown} expected), the frame ${digest() === frame ? 'unchanged' : 'changed'}`);
      ok(!after.files.has(file) && after.files.size === left && gone && gone.tail === file.slice(1) && gone.size === e.size,
        `E143 camapp 3: ${file} on the card: ${after.files.has(file) ? 'still listed' : 'gone'}, deleted entry ${gone ? `'${gone.tail}' cluster ${gone.cluster} size ${gone.size}` : 'none'}`);
      const kept = [...after.files.values()].filter((x) => before.files.get(x.name)?.sha === x.sha).length;
      ok(e.chain.every((c) => after.v.next(c) === 0) && after.free === before.free + e.chain.length && after.fsinfo?.free === after.free && kept === left,
        `E143 camapp 3: its ${e.chain.length} clusters free, the free count ${before.free} -> ${after.free}, FSInfo's ${after.fsinfo?.free}, ${kept} of ${left} other files untouched`);
    }
    {
      const before = card(), file = fileOf(before, 1);
      press('delete');
      const at = name();
      s.idle_slice(lab.lab_time() + SETTLE_NS);
      const after = card();
      ok(at !== WIZARD && name() === SINGLE && cam.card_images() === 1 && after.files.get(file)?.sha === before.files.get(file)?.sha,
        `E143 camapp 3: Delete on the protected picture: ${at} (no erase dialog), then ${name()}, ${cam.card_images()} counted, ${file} ${after.files.has(file) ? 'kept' : 'gone'}`);
      const unlock = edit(DCFED_OBJ_UNLOCK, 1, 'dcf unlock');
      ok(unlock === 0 && (card().files.get(file).attr & READ_ONLY) === 0, `E143 camapp 3: the DCF edit's unlock: status ${unlock}`);
      press('play'); press('play');
      ok(name() === SINGLE, `E143 camapp 3: PLAY again ${name()}`);
    }
    {
      const before = card(), file = fileOf(before, 1), e = before.files.get(file), folder = before.dir;
      erase();
      const after = card(), dcim = after.v.deleted(after.dcim);
      ok(name() === NONE && cam.card_images() === 0 && after.files.size === 0 && after.dir === null && dcim.some((d) => d.cluster === folder.cluster)
        && after.free === before.free + e.chain.length + 1,
        `E143 camapp 3: erase of the last picture: ${name()}, ${cam.card_images()} counted, ${folder.name} ${after.dir ? 'still in DCIM' : 'gone'}, the free count ${before.free} -> ${after.free}`);
    }
    press('play');
    ok(lab.state() === shooting, `E143 camapp 3: PLAY back to 0x${lab.state().toString(16)} ${name()}, the shooting screen's 0x${shooting.toString(16)}`);
    press('s1'); press('s2');
    const c = card();
    ok(cam.card_images() === 1 && numbers() === '100-0001' && c.files.size === 1, `E143 camapp 3: the next picture: ${cam.card_images()} counted [${numbers()}], ${[...c.files.keys()].join(' ')} on the card`);
  } catch (e) { bad.push(`E143 camapp 3: ${e.message.slice(0, 300)} (${name()})`); }
  return { checks, bad };
}

// The playback's other erases, the protect, the rating and two edits under control camapp 3 (E143's default;
// docs/hle-gaps/4.3.md 4.3.60): with no S-PLAYSEQ the requests it refuses under camapp 1 go to the native play
// components. Each request is read where the GUI sends it (the observer at the asynchronous execute and at the
// synchronous set-up, camapp.mjs RSB_EXECUTE and SYNC_REQUEST, D). Three pictures; PLAY shows 100-0003. The wizard's
// Rating, UP, OK: canRating (551) and setRatingValue (550), the file rewritten in place (its bytes no longer its twin's,
// its size and first cluster kept), the others untouched. JPEG Edit's Black & White: EditColor::start (133) and canColor
// (136), the play module's play_color_check_edit_enable (0x518a6ae1) asked for the lab's 1620 x 1080 picture answers 2
// (a width not a multiple of 16), "The Image Cannot Be Edited" and no save (142); the card unchanged. LEFT (100-0002),
// the wizard's Protect, UP, OK: canProtect (299) and changeProtect (298), the entry read-only on the card. LEFT
// (100-0001), REC: selectCurrent (305); Delete opens Erase Selected, UP, OK: PlyCom::erase (301), the file erased as
// eraseSession reads it, the other two kept. RIGHT to 100-0003, JPEG Edit's Resize, 1280 x 960, OK: start (117),
// getPossibleSize (118), makePreview (261) and save (120); the save's scale (1620 x 1080 into 1280 x 960), its JPEG
// encode (a measure, then the encode, docs/hle-gaps/4.3.md 4.3.62) and the thumbnail's run on S-IMGPIPE, and a new
// file of 1280 x 960 lies on the card, shown in the view; the independent decoder reads it
const RSB_EXECUTE_E143 = 0x50AD26FB, SYNC_REQUEST_E143 = 0x50AD4166;
// play_color_check_edit_enable (by its trace "play_color_check_edit_enable in", 0x6197ce85): d0 the width, d1 the height
// at its entry; 1 (enabled) where width x height <= 80621568, the width a multiple of 16 and the height of 8, else 2,
// in d2 at 0x518a6b49 (D)
const COLOR_CHECK = 0x518A6AE1, COLOR_CHECK_ANSWER = 0x518A6B49;
async function nativePlayEditSession(Player, PLAYER_PARSER, env) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openVolume } = await import('../refs/volume.mjs'), { decodeJpeg: refDecode } = await import('../refs/jpeg.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '3' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, st = s.storage, m = lab.sim.m, pipe = m.devices.imgpipe;
  const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); idle(1200e6); };
  const keys = (...ks) => { for (const k of ks) press(k); };
  const name = () => lab.state_names.get(lab.state());
  const card = () => readCard(openVolume, st);
  const fileOf = (c, n) => [...c.files.keys()].find((x) => x.endsWith(`${String(n).padStart(4, '0')}.JPG`));
  const numbers = () => cam.card_list().map((p) => `${p.folder}-${String(p.number).padStart(4, '0')}`).join(' ');
  // the requests as the GUI sends them: 'a<id>' at the asynchronous execute, 's<id>' at the synchronous set-up
  const sent = [];
  lab.observe(RSB_EXECUTE_E143, (l, r) => { const req = lab.sim.u32((r.a0 >>> 0) + RSB_REQUEST) >>> 0; if (req) sent.push(`a${lab.sim.u32(req) >>> 0}`); }, 'test play request');
  lab.observe(SYNC_REQUEST_E143, (l, r) => sent.push(`s${r.d0 >>> 0}`), 'test synchronous play request');
  const inOrder = (want) => { let i = 0; for (const x of sent) if (x === want[i]) i++; return i === want.length; };
  const colour = [];
  lab.observe(COLOR_CHECK, (l, r) => colour.push({ w: r.d0 & 0xFFFF, h: r.d1 & 0xFFFF, answer: null }), 'test colour edit check');
  lab.observe(COLOR_CHECK_ANSWER, (l, r) => { if (colour.length) colour.at(-1).answer = r.d2 & 0xFFFF; }, 'test colour edit check answer');
  // the files whose data the firmware read since the last call (the card's sectors by each file's chain)
  const reads = new Set(), sd = st.card, readSector = sd.readSector.bind(sd);
  sd.readSector = (lba) => { reads.add(lba); return readSector(lba); };
  const readFiles = (c) => {
    const got = [...c.files.values()].filter((f) => f.chain.some((k) => { const at = c.v.sectorOf(k); for (let i = 0; i < c.v.spc; i++) if (reads.has(at + i)) return true; return false; }));
    reads.clear();
    return got.map((f) => f.name).join(' ') || '-';
  };
  // the devices' bus errors as they print them
  const said = [], stderr = m.stderr;
  m.stderr = (x) => { said.push(String(x)); return stderr.call(m, x); };
  const T = 'E143 camapp 3 play edits';
  // H-TESTFRAME: the shots' picture is the test's own 1620 x 1080 frame (the lab's scene is black here): Y in steps by
  // squares of 72 pixels, brighter downwards, so that a picture upside down or beside its place differs
  const frame = [1620, 1080, Array.from({ length: 1080 }, (_, y) => { const r = new Uint8Array(3240); for (let x = 0; x < 1620; x++) { r[2 * x] = 40 + 8 * Math.floor(y / 72) + 12 * ((Math.floor(x / 72) * 3 + Math.floor(y / 72)) % 5); r[2 * x + 1] = x & 1 ? 100 + 2 * Math.floor(y / 72) : 160 - 2 * Math.floor(x / 72); } return r; })];
  s.picture_frame = () => frame;
  try {
    idle(1500e6);
    keys('s1', 's2', 's1', 's2', 's1', 's2');
    const c0 = card(), [f1, f2, f3] = [1, 2, 3].map((n) => fileOf(c0, n));
    ok(cam.card_images() === 3 && f1 && f2 && f3 && c0.files.get(f1).sha === c0.files.get(f3).sha,
      `${T}: three pictures (${cam.card_images()} counted: ${numbers()}), ${[f1, f2, f3].join(' ')} on the card, byte-identical`);
    readFiles(c0);
    press('play');
    ok(name() === SINGLE && readFiles(c0) === f3, `${T}: PLAY ${name()}, ${f3} shown`);
    // JPEG Edit's Black & White: canColor answers no from the play module's size check
    {
      sent.length = 0;
      keys('ok', 'ok', 'down', 'down', 'down', 'down', 'ok');
      const c = card(), cc = colour.at(-1);
      ok(inOrder(['s133', 's136']) && !sent.includes('a142') && colour.length === 1 && cc.w === 1620 && cc.h === 1080 && cc.answer === 2,
        `${T}: Black & White: requests [${sent.join(' ')}] (start s133, canColor s136, no save a142), the colour check ${JSON.stringify(colour)} (1620 x 1080, answer 2)`);
      ok(name() === SINGLE && c.files.size === 3 && [...c.files.values()].every((f) => f.sha === c0.files.get(f.name)?.sha),
        `${T}: after Black & White ${name()}, ${c.files.size} files, ${[...c.files.values()].filter((f) => f.sha !== c0.files.get(f.name)?.sha).length} changed`);
    }
    // the wizard's Rating, UP, OK: the file rewritten in place
    {
      sent.length = 0;
      keys('ok', 'down', 'down', 'ok', 'up', 'ok');
      const c = card(), a = c.files.get(f3), b = c0.files.get(f3);
      let diff = 0;
      for (let i = 0; i < Math.min(a.data.length, b.data.length); i++) if (a.data[i] !== b.data[i]) diff++;
      ok(inOrder(['s551', 's550']) && name() === SINGLE, `${T}: Rating: requests [${sent.join(' ')}] (canRating s551, setRatingValue s550), then ${name()}`);
      ok(a.sha !== b.sha && a.size === b.size && a.cluster === b.cluster && c.files.get(f1).sha === c0.files.get(f1).sha && c.files.get(f2).sha === c0.files.get(f2).sha && cam.card_images() === 3,
        `${T}: Rating: ${f3} ${a.sha === b.sha ? 'unchanged' : `rewritten (${diff} bytes differ)`}, size ${b.size} -> ${a.size}, first cluster ${b.cluster} -> ${a.cluster}; the other two ${c.files.get(f1).sha === c0.files.get(f1).sha && c.files.get(f2).sha === c0.files.get(f2).sha ? 'untouched' : 'changed'}; ${cam.card_images()} counted`);
    }
    const c1 = card();
    // LEFT to 100-0002; the wizard's Protect, UP, OK: the entry read-only
    {
      readFiles(c1);
      press('left');
      const r = readFiles(c1);
      ok(r === f2, `${T}: LEFT, ${r} read (${f2} expected)`);
      sent.length = 0;
      keys('ok', 'down', 'down', 'down', 'ok', 'up', 'ok');
      const c = card();
      ok(inOrder(['s299', 's298']) && name() === SINGLE && (c.files.get(f2).attr & READ_ONLY) !== 0 && (c.files.get(f1).attr & READ_ONLY) === 0 && (c.files.get(f3).attr & READ_ONLY) === 0,
        `${T}: Protect: requests [${sent.join(' ')}] (canProtect s299, changeProtect s298), then ${name()}; the attributes ${[f1, f2, f3].map((f) => `${f} 0x${c.files.get(f).attr.toString(16)}`).join(', ')}`);
    }
    // LEFT to 100-0001; REC selects it; Delete opens Erase Selected; UP, OK: PlyCom::erase (301)
    {
      readFiles(c1);
      press('left');
      const r = readFiles(c1);
      ok(r === f1, `${T}: LEFT, ${r} read (${f1} expected)`);
      sent.length = 0;
      press('rec');
      ok(sent.includes('s305'), `${T}: REC: requests [${sent.join(' ')}] (selectCurrent s305)`);
      const before = card(), e = before.files.get(f1);
      press('delete');
      ok(name() === WIZARD, `${T}: Delete with a picture selected: ${name()} (Erase Selected)`);
      sent.length = 0;
      keys('up', 'ok');
      idle(SETTLE_NS);
      const after = card(), gone = after.deleted.find((d) => d.cluster === e.cluster);
      ok(sent.includes('a301') && !sent.includes('a21') && name() === SINGLE && cam.card_images() === 2 && numbers() === '100-0002 100-0003',
        `${T}: Erase Selected: requests [${sent.join(' ')}] (PlyCom::erase a301), ${name()}, ${cam.card_images()} counted [${numbers()}]`);
      ok(!after.files.has(f1) && gone && gone.tail === f1.slice(1) && gone.size === e.size && e.chain.every((k) => after.v.next(k) === 0)
        && after.free === before.free + e.chain.length && after.fsinfo?.free === after.free,
        `${T}: ${f1} on the card: ${after.files.has(f1) ? 'still listed' : 'gone'}, deleted entry ${gone ? `'${gone.tail}' size ${gone.size}` : 'none'}, the free count ${before.free} -> ${after.free} (its ${e.chain.length} clusters), FSInfo's ${after.fsinfo?.free}`);
      ok(after.files.get(f2)?.sha === before.files.get(f2).sha && (after.files.get(f2).attr & READ_ONLY) !== 0 && after.files.get(f3)?.sha === before.files.get(f3).sha,
        `${T}: Erase Selected kept ${f2} (protected) and ${f3} (rated) with their bytes`);
    }
    // to 100-0003; JPEG Edit's Resize, 1280 x 960, OK: the save writes 100-0004
    {
      const c = card();
      readFiles(c);
      press('right');
      const shown = readFiles(c);
      sent.length = 0;
      const n0 = pipe.runs, encodes = pipe.encodes;
      keys('ok', 'ok', 'up', 'ok', 'ok');
      idle(SETTLE_NS);
      const runs = pipe.log.filter((r) => r.n > n0), enc = runs.filter((r) => r.encode), scale = runs.find((r) => r.memory && r.dst_width === 1280);
      ok(shown === f3 && inOrder(['a117', 's118', 's261', 'a120']), `${T}: RIGHT, ${shown} shown; Resize: requests [${sent.join(' ')}] (start a117, getPossibleSize s118, makePreview s261, save a120)`);
      ok(scale?.width === 1620 && scale.height === 1080 && scale.dst_height === 960 && enc.length === pipe.encodes - encodes && enc[0]?.src === scale.dst,
        `${T}: the save's scale on S-IMGPIPE: ${scale ? `${scale.width} x ${scale.height} into ${scale.dst_width} x ${scale.dst_height}` : 'none'}, the encodes' source its destination`);
      ok(JSON.stringify(enc.map((r) => [r.width, r.height, r.measure])) === '[[1280,960,true],[1280,960,false],[160,120,true],[160,120,false]]',
        `${T}: the encodes (width, height, measure): ${JSON.stringify(enc.map((r) => [r.width, r.height, r.measure, r.bytes]))}`);
      ok(!said.some((x) => /UNKNOWN/.test(x)) && name() === SINGLE && cam.card_images() === 3, `${T}: after the save ${name()}, ${cam.card_images()} counted; ${said.filter((x) => /UNKNOWN/.test(x)).join(' ').slice(0, 200) || 'no bus error'}`);
      const after = card(), f4 = fileOf(after, 4);
      ok(after.files.size === 3 && !!f4 && [...c.files.values()].every((f) => f.sha === after.files.get(f.name)?.sha),
        `${T}: ${after.files.size} files on the card (${[...after.files.keys()].join(' ')}), the others with their bytes`);
      if (f4) {
        // the picture against the source at the resized grid (the scale's words take the whole 1620 x 1080 to 1280 x
        // 960), by mean luma error; the control: the source upside down
        const a = refDecode(after.files.get(f4).data), b = refDecode(c.files.get(f3).data), [ya, yb] = [a.components[0], b.components[0]];
        const err = (flip) => { let sum = 0, n = 0; for (let y = 8; y < 952; y += 5) for (let x = 8; x < 1272; x += 5) { const sy = Math.round(((y + 0.5) * 1080) / 960 - 0.5), sx = Math.round(((x + 0.5) * 1620) / 1280 - 0.5); sum += Math.abs(ya.samples[y * ya.width + x] - yb.samples[(flip ? 1079 - sy : sy) * yb.width + sx]); n++; } return sum / n; };
        const near = err(false), far = err(true);
        ok(a.width === 1280 && a.height === 960 && ya.h === 2 && ya.v === 1 && near < 4 && far > 2 * near,
          `${T}: ${f4} (${after.files.get(f4).size} bytes) decodes at ${a.width} x ${a.height}, mean luma error against the source ${near.toFixed(2)} (upside down ${far.toFixed(2)})`);
        const view = pipe.last();
        ok(readFiles(after).includes(f4) && view && !view.memory && !view.encode && view.width === 1280 && view.height === 960, `${T}: the view decodes the new file: ${view?.width} x ${view?.height}`);
        const used = pl.stand_ins_in_use();
        ok(['A-IMGPIPE-11', 'A-IMGPIPE-12', 'A-IMGPIPE-13'].every((x) => used.includes(x)), `${T}: the encode's assumptions are listed as in use`);
      }
    }
  } catch (e) { bad.push(`${T}: ${String(e?.message ?? e).slice(0, 300)} (${name()})`); }
  finally { m.stderr = stderr; }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await eraseSession();
  console.log(`the erase in playback: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
