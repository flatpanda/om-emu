// USB Storage: the computer behind the cable has the card (docs/hle-gaps/4.10.md 4.10.10; src/lab/usbstore.mjs).
//   usbStoreUnits     without firmware: the cable's switch in UI_IN's groups, the session tokens and the Player inputs
//                     they make; a request that cannot be done is refused with the session running on, a stand-in's
//                     failure is a lab error
//   usbStoreSession   (firmware) on the body of OM_EMU_MODEL, a session with usb: 'storage': file changes refused before
//                     the cable; the plug (the firmware starts its USB driver for link type 0, the card is lent); a
//                     bad request (no such file, no base64, a second eject, no cable) answered with its error by the
//                     player's own loop (apply), the session going on; a folder put, deleted with all it holds and
//                     put again by the computer; the eject, after which a change is refused; the unplug with the lever
//                     on, whose power-off the application starts and the lever cancels (back on the shooting screen); a
//                     photo written beside the computer's files, read by refs/; then a second visit in which the cable
//                     is pulled without an eject. On E148 also the firmware's own words: the PC mode 1 while lent, the
//                     LUN's bit 0 set again by the eject
//   node emu/test/test_usbstore.mjs [--session]
import { UsbStorage, fromBase64, cableSwitch, UsbStorageError } from '../src/lab/usbstore.mjs';
import { LabError, ValueError } from '../src/lab/errors.mjs';
import { SdCard } from '../src/lab/sdcard.mjs';
import { Player } from '../src/lab/player.mjs';
import { parseToken, stepInputs, TokenError } from '../host/session.mjs';

const b64 = (s) => Buffer.from(s, 'latin1').toString('base64');
const throwsLike = (fn, type, re) => { try { fn(); } catch (e) { return e instanceof type && re.test(e.message); } return false; };
const GUI_SHOOTING = 0x0108, GUI_WARNING = 0x0105, PC_MODE_STORAGE = 1;
const E148_PC_MODE = 0x621bcb1c, E148_LUN = 0x621b9f48;      // D: docs/hle-gaps/4.10.md 4.10.9

function checker() {
  const bad = [], c = { checks: 0, bad };
  return [c, (cond, what) => { c.checks++; if (!cond) bad.push(what); }];
}

export function usbStoreUnits() {
  const [res, ok] = checker();
  ok(Buffer.from(fromBase64(b64('\x00\xffA'))).toString('hex') === '00ff41' && throwsLike(() => fromBase64(null), ValueError, /base64/) && throwsLike(() => fromBase64('?'), ValueError, /base64/) && new UsbStorageError('x') instanceof LabError, 'a file\'s bytes from base64, other text refused as a bad request');
  // the computer's requests: refused by a ValueError, which the Player answers; the stand-ins' own failures are lab errors
  const card = new SdCard(), store = Object.assign(Object.create(UsbStorage.prototype), { s: { storage: { card } }, link: null, connected: false, ejected: false, ops: 0 });
  const put = { op: 'put', path: 'A.TXT', bytes: new Uint8Array(1) };
  ok(throwsLike(() => store.eject(), ValueError, /not in USB Storage/) && throwsLike(() => store.files(put), ValueError, /not in USB Storage/), 'an eject and a put before the card is lent');
  Object.assign(store, { link: 0, connected: true });
  ok(throwsLike(() => store.files(put), ValueError, /usb put A\.TXT: the card is blank/) && store.ops === 0 && card.data.size === 0, 'a put the card\'s file system refuses');
  card.present = false;
  ok(throwsLike(() => store.files(put), ValueError, /no card in the slot/), 'a put with no card in the slot');
  ok(new UsbStorageError('x') instanceof LabError && new UsbStorageError('x').name === 'UsbStorageError', 'a failure of the stand-ins is a lab error');
  const pl = new Player({ idle: 'off', out: '<out>' }, { wallClock: () => 0 }), taken = [];
  const lab = { lab_time: () => 0, harvest() {}, exec_history: [], steps: [] };
  pl.session = { lab, gate_open: () => true, status: () => ({}), power_off_due: () => false, usb_input: (action, file) => { taken.push(file.bytes); throw new ValueError('taken'); } };
  for (const [data, re] of [['!', /not base64/], [5, /not base64/], [null, /not base64/], [b64('\x00\xffA'), /taken/]]) {
    const seq = pl.submit({ type: 'usb', action: 'put', path: 'A.JPG', data });
    pl.tick();
    ok(re.test(pl.pop_result(seq)?.error ?? '') && pl.phase === 'running', `a put with the data ${JSON.stringify(data)} is refused, the session runs on: ${pl.phase} ${pl.input_error}`);
  }
  ok(taken.length === 1 && Buffer.from(taken[0]).toString('hex') === '00ff41', 'a file\'s bytes from base64');
  const groups = [{ entries: [[0, 0, 12, 1, 0]] }, { entries: [[0, 1, 0x100, 1, 0], [1, 7, 0x0400, 1, 0]] }];
  ok(JSON.stringify(cableSwitch(groups)) === '[1,1,7,0]' && cableSwitch(groups.slice(0, 1)) === null, `the switch 0x0400: ${JSON.stringify(cableSwitch(groups))}`);
  const inputs = (t) => JSON.stringify(stepInputs(parseToken(t)));
  ok(inputs('usb:eject') === '[{"type":"usb","action":"eject"}]', 'usb:eject');
  for (const a of ['mkdir', 'rm', 'rmtree']) ok(inputs(`usb:${a}:A/B`) === `[{"type":"usb","action":"${a}","path":"A/B"}]`, `usb:${a}`);
  const tok = parseToken('usb:put:A/B.BIN=x=y.bin');
  ok(tok.path === 'A/B.BIN' && tok.file === 'x=y.bin', `usb:put splits at its first =: ${JSON.stringify(tok)}`);
  ok(JSON.stringify(stepInputs({ ...tok, files: [{ path: 'A/B.BIN', data: 'AA==' }] })) === '[{"type":"usb","action":"put","path":"A/B.BIN","data":"AA=="}]', 'usb:put\'s input');
  for (const t of ['usb:put:A', 'usb:put', 'usb:rm', 'usb:rmtree:', 'usb:eject:1']) ok(throwsLike(() => parseToken(t), TokenError, /usb:eject, usb:put/), `${t} is refused`);
  return res;
}

export async function usbStoreSession() {
  const [res, ok] = checker();
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, usb: 'storage' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const usb = (action, path, text) => pl.run_input({ type: 'usb', action, ...(path ? { path } : {}), ...(text !== undefined ? { data: b64(text) } : {}) }).usb;
  const refused = (fn, re) => { try { fn(); } catch (e) { return re.test(e.message); } return false; };
  // a refused request through the Player: answered with its reason, no step made, the session running on
  const answered = (inp, re) => { const n = s.steps.length, seq = pl.submit({ type: 'usb', ...inp }); pl.tick(); const e = pl.pop_result(seq)?.error; return re.test(e ?? '') && pl.phase === 'running' && pl.session === s && s.steps.length === n; };
  const volume = () => openVolume((lba, n) => s.storage.card.read(lba, n));
  const paths = () => {
    const vol = volume(), out = [];
    const walk = (dir, at) => { for (const e of vol.list(dir)) if (e.name !== '.' && e.name !== '..') { out.push(`${at}${e.name}`); if (e.dir) walk(vol.type === 'exFAT' ? e : e.cluster, `${at}${e.name}/`); } };
    walk(vol.type === 'exFAT' ? null : vol.rootCluster, '');
    return out.sort();
  };
  const text = (path) => { const vol = volume(), e = vol.find(path); return e ? Buffer.from(vol.data(e)).toString('latin1') : null; };
  const sound = () => { const c = volume().check(); return JSON.stringify(c.problems ?? c.bad ?? c); };
  const shot = () => { idle(500); for (const action of ['down', 'up']) { pl.run_input({ type: 'key', id: 's2', action }); idle(action === 'down' ? 150 : 1500); } };
  const own = (address) => (MODEL === 'E148' ? lab.sim.u32(address) : null);
  ok(lab.state() === GUI_SHOOTING && !pl.stand_ins_in_use().some((x) => /USBMSC|USBMODE/.test(x)), 'the start: the shooting screen, no USB stand-in in use yet');
  ok(refused(() => usb('put', 'A.TXT', 'a'), /not in USB Storage/), 'a change with no cable is refused');
  // through the Player's loop, as a page's or a script's request comes: a refusal, and the session goes on
  const asked = (inp, re) => { const n = s.steps.length, q = pl.submit({ type: 'usb', ...inp }); pl.tick(); const e = pl.pop_result(q)?.error; ok(re.test(e ?? '') && pl.phase === 'running' && pl.session === s && s.steps.length === n, `${JSON.stringify(inp)}: refused: ${e} (${pl.phase})`); };
  asked({ action: 'eject' }, /^ValueError: usb eject: the camera is not in USB Storage/);
  for (const inp of [{ action: 'eject' }, { action: 'rm', path: 'A.TXT' }]) asked(inp, /^ValueError: usb .*not in USB Storage/);
  const plug = usb('plug');
  ok(plug.link === 0 && plug.lent && plug.uiin_codes.includes('0x2020400') && lab.state() === GUI_WARNING, `the plug: the driver started for link type 0, the card lent: ${JSON.stringify(plug)}`);
  if (MODEL === 'E148') ok(own(E148_PC_MODE) === PC_MODE_STORAGE && (own(E148_LUN) & 1) === 0, `E148's PC mode ${own(E148_PC_MODE)}, LUN word 0x${own(E148_LUN).toString(16)} while lent`);
  ok(refused(() => usb('plug'), /in already/), 'a second plug is refused');
  asked({ action: 'rm', path: 'NOT.TXT' }, /^ValueError: usb rm NOT\.TXT: .*no such file/);
  for (const data of ['*', null]) asked({ action: 'put', path: 'A.TXT', data }, /^ValueError: usb put: data is not base64/);
  usb('put', 'OMKIT/OLD.BIN', 'old'); usb('put', 'OMKIT/SUB/OLD2.BIN', 'old');
  const gone = usb('rmtree', 'OMKIT').file;
  usb('put', 'OMKIT/NEW.BIN', 'new');
  ok(gone.files === 2 && gone.dirs === 2 && paths().join() === 'OMKIT,OMKIT/NEW.BIN', `the folder deleted and copied again: ${JSON.stringify(gone)} ${paths()}`);
  ok(answered({ action: 'rm', path: 'NONE.TXT' }, /no such file/) && answered({ action: 'put', path: 'NEW1/what?.txt', data: b64('x') }, /not a name this writer puts/) && paths().join() === 'OMKIT,OMKIT/NEW.BIN', `a change the file system refuses leaves the session running and the card as it was: ${pl.phase} ${pl.input_error} ${paths()}`);
  const eject = usb('eject');
  ok(!eject.lent && eject.ejected && refused(() => usb('put', 'B.TXT', 'b'), /ejected/), `the eject ends the loan: ${JSON.stringify(eject)}`);
  if (MODEL === 'E148') ok((own(E148_LUN) & 1) === 1, `E148's own code sets the LUN's bit again at the eject: 0x${own(E148_LUN).toString(16)}`);
  asked({ action: 'eject' }, /^ValueError: usb eject: the computer has ejected/);
  const out = usb('unplug');
  ok(out.link === null && out.events.includes('driver end') && lab.state() === GUI_SHOOTING && pl.session === s, `the unplug with the lever on: the driver ended, the shooting screen again: ${JSON.stringify(out)}`);
  const used = pl.stand_ins_in_use(), scan = used.includes('S-USBCABLE');
  ok(['H-USBMODE', 'S-USBMSC'].every((x) => used.includes(x)) && scan !== used.includes('S-USBSWITCH') && scan !== used.includes('S-LEVERCHECK'), `the stand-ins listed: ${used.filter((x) => /USB|LEVER|OXF/.test(x))}`);
  if (!scan) ok(out.events.includes('wake key asked 12'), `the power-off was started and cancelled by the lever: ${out.events}`);
  // a photo after the visit: it goes beside the computer's files, whose bytes and clusters stay (a volume still mounted
  // from before the visit writes its own old FAT back here)
  shot();
  const after = paths();
  ok(text('OMKIT/NEW.BIN') === 'new' && after.filter((p) => /\.JPG$/.test(p)).length === 1 && sound() === '[]', `a photo beside the computer's files: ${after} ${text('OMKIT/NEW.BIN')} ${sound()}`);
  // the second visit: the cable pulled without an eject
  const again = usb('plug');
  usb('put', 'OMKIT/LAST.BIN', 'last');
  const pulled = usb('unplug');
  ok(again.lent && pulled.link === null && !pulled.lent && !pulled.ejected && lab.state() === GUI_SHOOTING, `pulled without an eject: ${JSON.stringify(again)} ${JSON.stringify(pulled)}`);
  shot();
  const last = paths();
  ok(text('OMKIT/NEW.BIN') === 'new' && text('OMKIT/LAST.BIN') === 'last' && last.filter((p) => /\.JPG$/.test(p)).length === 2 && sound() === '[]', `a photo after it: ${last} ${text('OMKIT/LAST.BIN')} ${sound()}`);
  return res;
}

// under control camapp 1, on the bodies whose power-off runs to its end: the unplug's power-off cancelled by the lever,
// the cable in again and the lever's off: S-SHUTDOWN makes the call, as with no unplug before it
export async function usbStoreOffSession() {
  const [res, ok] = checker();
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (!MODEL_INFO.power_native) return res;
  const { openSession } = await import('../host/session.mjs');
  const off = async (before) => {
    const s = await openSession({ model: MODEL, camapp: '1', usb: 'storage', nvram: 'off', out: null, say: () => {} });
    try { const rs = [...before, 'power:off'].map((t) => s.step(t)); return { rs, off: rs.at(-1) }; } finally { s.close(); }
  };
  const a = await off(['usb:plug']), b = await off(['usb:plug', 'usb:unplug', 'usb:plug']);
  for (const [what, r] of [['plug', a], ['plug, unplug, plug', b]]) ok(r.rs.every((x) => x.ok) && r.off.phase === 'off', `${MODEL}: ${what}, the lever's off: ${r.off.phase} ${r.rs.map((x) => x.error ?? 'ok').join(' | ').slice(0, 400)}`);
  return res;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = process.argv.includes('--session') ? await usbStoreSession() : usbStoreUnits();
  if (process.argv.includes('--session')) { const o = await usbStoreOffSession(); r.checks += o.checks; r.bad.push(...o.bad); }
  console.log(`USB Storage${process.argv.includes('--session') ? ` (${process.env.OM_EMU_MODEL ?? 'E143'})` : ' units'}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
