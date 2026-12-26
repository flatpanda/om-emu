// USB Storage: the computer behind the cable has the card (docs/hle-gaps/4.10.md 4.10.10; src/lab/usbstore.mjs).
//   usbStoreUnits     without firmware: base64 bytes, the cable's switch in UI_IN's groups, the
//                     session tokens and the Player inputs they make
//   usbStoreSession   (firmware) on the body of OM_EMU_MODEL, a session with usb: 'storage': file changes refused before
//                     the cable; the plug (the firmware starts its USB driver for link type 0, the card is lent); a
//                     folder put, deleted with all it holds and put again by the computer; the eject, after which a
//                     change is refused; the unplug with the lever on, whose power-off the application starts and the
//                     lever cancels (back on the shooting screen); a photo written beside the computer's files, read
//                     by refs/; then a second visit in which the cable is pulled without an eject. On E148 also the
//                     firmware's own words: the PC mode 1 while lent, the LUN's bit 0 set again by the eject
//   node emu/test/test_usbstore.mjs [--session]
import { fromBase64, cableSwitch, UsbStorageError } from '../src/lab/usbstore.mjs';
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
  ok(Buffer.from(fromBase64(b64('\x00\xffA'))).toString('hex') === '00ff41' && throwsLike(() => fromBase64(null), UsbStorageError, /base64/), 'a file\'s bytes from base64');
  const groups = [{ entries: [[0, 0, 12, 1, 0]] }, { entries: [[0, 1, 0x100, 1, 0], [1, 7, 0x0400, 1, 0]] }];
  ok(JSON.stringify(cableSwitch(groups)) === '[1,1,7,0]' && cableSwitch(groups.slice(0, 1)) === null, `the switch 0x0400: ${JSON.stringify(cableSwitch(groups))}`);
  const inputs = (t) => JSON.stringify(stepInputs(parseToken(t)));
  ok(inputs('usb:eject') === '[{"type":"usb","action":"eject"}]', 'usb:eject');
  for (const a of ['mkdir', 'rm', 'rmtree']) ok(inputs(`usb:${a}:A/B`) === `[{"type":"usb","action":"${a}","path":"A/B"}]`, `usb:${a}`);
  const put = parseToken('usb:put:A/B.BIN=x=y.bin');
  ok(put.path === 'A/B.BIN' && put.file === 'x=y.bin', `usb:put splits at its first =: ${JSON.stringify(put)}`);
  ok(JSON.stringify(stepInputs({ ...put, files: [{ path: 'A/B.BIN', data: 'AA==' }] })) === '[{"type":"usb","action":"put","path":"A/B.BIN","data":"AA=="}]', 'usb:put\'s input');
  for (const t of ['usb:put:A', 'usb:put', 'usb:rm', 'usb:rmtree:', 'usb:eject:1']) ok(throwsLike(() => parseToken(t), TokenError, /usb:eject, usb:put/), `${t} is refused`);
  return res;
}

export async function usbStoreSession() {
  const [res, ok] = checker();
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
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
  const plug = usb('plug');
  ok(plug.link === 0 && plug.lent && plug.uiin_codes.includes('0x2020400') && lab.state() === GUI_WARNING, `the plug: the driver started for link type 0, the card lent: ${JSON.stringify(plug)}`);
  if (MODEL === 'E148') ok(own(E148_PC_MODE) === PC_MODE_STORAGE && (own(E148_LUN) & 1) === 0, `E148's PC mode ${own(E148_PC_MODE)}, LUN word 0x${own(E148_LUN).toString(16)} while lent`);
  ok(refused(() => usb('plug'), /in already/), 'a second plug is refused');
  usb('put', 'OMKIT/OLD.BIN', 'old'); usb('put', 'OMKIT/SUB/OLD2.BIN', 'old');
  const gone = usb('rmtree', 'OMKIT').file;
  usb('put', 'OMKIT/NEW.BIN', 'new');
  ok(gone.files === 2 && gone.dirs === 2 && paths().join() === 'OMKIT,OMKIT/NEW.BIN', `the folder deleted and copied again: ${JSON.stringify(gone)} ${paths()}`);
  const eject = usb('eject');
  ok(!eject.lent && eject.ejected && refused(() => usb('put', 'B.TXT', 'b'), /ejected/), `the eject ends the loan: ${JSON.stringify(eject)}`);
  if (MODEL === 'E148') ok((own(E148_LUN) & 1) === 1, `E148's own code sets the LUN's bit again at the eject: 0x${own(E148_LUN).toString(16)}`);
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = process.argv.includes('--session') ? await usbStoreSession() : usbStoreUnits();
  console.log(`USB Storage${process.argv.includes('--session') ? ` (${process.env.OM_EMU_MODEL ?? 'E143'})` : ' units'}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
