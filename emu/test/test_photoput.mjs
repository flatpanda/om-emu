// Pictures put on the running camera's card (the Player's cardput input, POST /api/card/file, a session's card-put: and
// card-photo: tokens, the pages' Add pictures).
//   photoputUnits    without firmware: the next DCF name (src/lab/cardfs.mjs nextDcfPath) on FAT32 and exFAT: an empty
//                    card, after the highest number whatever its extension, in the highest directory, after 9999, none
//                    left after 999-9999; a put that does not replace; the input's checks before the card is touched
//                    (Player.put_files); a saved session and its replay's note (src/lab/sessionfile.mjs)
//   photoputSession  (firmware; E143 by default, OM_EMU_MODEL E146 or E147) a session script (host/session.mjs) that
//                    starts with the slot empty: a put on the blank card refused; with the card in, a JPEG put while
//                    the camera shoots, which PLAY shows (the view the independent decoder's, as test_playphoto.mjs
//                    compares it; control: another picture's view differs); a second one put during playback, under the
//                    next number, and shown; the camera's own next picture numbered after them; the volume whole by
//                    the independent reader; a taken name refused with the card as it was; the log's entry without
//                    the files' bytes
//   node emu/test/test_photoput.mjs [--session]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { SdCard, SECTOR, cardImage } from '../src/lab/sdcard.mjs';
import { openCardFs, cardPut, nextDcfPath } from '../src/lab/cardfs.mjs';
import { sessionFile, replayCards } from '../src/lab/sessionfile.mjs';
import { cameraPhoto } from '../web/photo.mjs';
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { buildFat32, buildExfat } from './test_storage.mjs';
import { picture, expectedView, rows420 } from './test_imgpipe.mjs';
import { encodeJpeg } from './test_playphoto.mjs';

export const EMU = path.resolve(new URL('..', import.meta.url).pathname);
export const tester = () => { const bad = []; let checks = 0; return { bad, notes: [], get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); return !!c; } }; };
const J = JSON.stringify, sha = (b) => createHash('sha256').update(b).digest('hex');
const said = (fn) => { try { fn(); return 'no error'; } catch (e) { return e.message; } };
// the files' paths by the independent reader
export const tree = (vol, at = null, dir = '') => vol.list(at).flatMap((e) => (['.', '..'].includes(e.short) ? [] : e.dir ? tree(vol, e, `${dir}${e.name}/`) : [dir + e.name]));
const NAMES = { folder: 'OMSYS', file: 'P101' };

export async function photoputUnits() {
  const t = tester(), { ok } = t;
  for (const [kind, build] of [['FAT32', buildFat32], ['exFAT', buildExfat]]) {
    const v = build(), dev = { read: v.read, write: (lba, b) => v.disk.set(b, lba * SECTOR) }, w = openCardFs(dev), one = new Uint8Array(700).fill(7);
    for (const e of w.names('DCIM')) for (const f of w.names(`DCIM/${e.name}`)) w.rm(`DCIM/${e.name}/${f.name}`);
    const top = w.names('DCIM').filter((e) => e.dir).map((e) => e.name), clean = top.length === 0 || top.every((n) => /^100/.test(n));
    const dir = top.at(-1) ?? '100OMSYS', next = () => nextDcfPath(w, NAMES);
    ok(clean && next() === `DCIM/${dir}/P1010001.JPG`, `${kind}: a card with no picture: ${next()} (${top})`);
    w.put(`DCIM/${dir}/P1010007.ORF`, one); w.put(`DCIM/${dir}/ABCD0003.JPG`, one); w.put(`DCIM/${dir}/README.TXT`, one);
    ok(next() === `DCIM/${dir}/P1010008.JPG`, `${kind}: after the highest number, whatever its extension: ${next()}`);
    const listed = tree(openVolume(dev.read)).filter((p) => p.startsWith(`DCIM/${dir}/`)).map((p) => p.split('/').pop()).sort();
    ok(J(w.names(`DCIM/${dir}`).map((e) => e.name).sort()) === J(listed) && w.names('NOPE').length === 0, `${kind}: names() is the independent reader's list: ${w.names(`DCIM/${dir}`).map((e) => e.name)} / ${listed}`);
    w.put('DCIM/123ABCDE/XYZ_0041.JPG', one); w.put('DCIM/099OTHER/P1019000.JPG', one);
    ok(next() === 'DCIM/123ABCDE/P1010042.JPG', `${kind}: in the highest DCF directory: ${next()}`);
    w.put('DCIM/123ABCDE/P1019999.JPG', one);
    ok(next() === 'DCIM/124OMSYS/P1010001.JPG', `${kind}: after 9999: ${next()}`);
    const at = sha(v.disk), no = said(() => w.put('DCIM/123ABCDE/P1019999.JPG', new Uint8Array(3), { replace: false }));
    ok(/P1019999\.JPG is on the card already/.test(no) && sha(v.disk) === at, `${kind}: a put that does not replace: ${no}`);
    w.put('DCIM/999OMSYS/P1019999.JPG', one);
    ok(/no DCF number left/.test(said(next)) && openVolume(dev.read).check().length === 0, `${kind}: none after 999-9999: ${said(next)}`);
  }
  ok(/blank/.test(said(() => cardPut(new SdCard(), [{ bytes: new Uint8Array(3) }], { names: NAMES }))), 'a blank card is refused');
  // the input's checks
  const { Player } = await import('../src/lab/player.mjs');
  const files = (f, more) => Player.prototype.put_files.call({ env: { createHash } }, { type: 'cardput', files: f, ...more }), b64 = (b) => Buffer.from(b).toString('base64');
  const good = files([{ base64: b64('abc') }, { path: 'A/B.TXT', base64: b64('d'), date: '2026:12:01 09:08:07' }]);
  ok(good.length === 2 && good[0].path === null && Buffer.from(good[0].bytes).toString() === 'abc' && good[0].sha256 === sha('abc') && good[1].path === 'A/B.TXT' && good[1].stamp.date === ((46 << 9) | (12 << 5) | 1), `the files read: ${J(good.map((f) => [f.path, f.bytes.length, f.stamp]))}`);
  for (const [f, re] of [[null, /a list of 1 to 100/], [[], /a list of 1 to 100/], [new Array(101).fill({ base64: 'YQ==' }), /a list of 1 to 100/], [[{ path: 3, base64: 'YQ==' }], /not a card path/], [[{ path: 'A' }], /A: base64 is not/], [[{ base64: '%%' }], /file 1: base64 is not/], [[{ base64: '' }], /base64 is not/],
    [[{ base64: b64(new Uint8Array((16 << 20) + 1)) }], /past the 16777216 of one file/], [new Array(5).fill({ base64: b64(new Uint8Array(15 << 20)) }), /more than 67108864 bytes together/], [[{ base64: 'YQ==', date: '2026-12-01' }], /is not YYYY:MM:DD/], [[{ base64: 'YQ==', date: '1979:01:01 00:00:00' }], /1980 to 2107/]]) {
    const e = said(() => files(f));
    ok(re.test(e), `refused, ${re}: ${e.slice(0, 200)}`);
  }
  // the saved session: the names and digests go into it, a replay says what is not there
  const entry = { seq: 1, idx: 1, lab_ns: 5, input: { type: 'cardput', files: [{ path: 'DCIM/100OMSYS/P1010001.JPG', size: 3, sha256: sha('abc') }], client: 'x' }, record: null, frame: null };
  const doc = sessionFile({ args: {}, model: 'E143', card: { sectors: 100, blank: true }, inputs: [entry] }, { phase: 'running', entry: null }), r = replayCards('s.json', J(doc));
  ok(J(doc.inputs[0].input) === J({ type: 'cardput', files: entry.input.files }) && /^1 file\(s\) put on the running camera's card are not in the log/.test(r.put) && r.note === null, `the saved session: ${J(doc.inputs[0].input)}; ${r.put}`);
  ok(replayCards('s.json', J({ ...doc, inputs: [] })).put === null, 'and says nothing without one');
  return t;
}

// the view the play module drew last against the independent decoder's: [bytes that differ, all] (test_playphoto.mjs)
export function viewDiff(session, file) {
  const unit = session.camapp.play_native.unit, run = unit.last(), bus = session.lab.sim.m.devices.bus, row = 2 * run.dst_width, got = new Uint8Array(row * run.dst_height);
  for (let y = 0; y < run.dst_height; y++) bus.read(run.dst + y * run.pitch, got, y * row, row);
  const raw = decodeJpeg(file), pic = raw.components[0].v === 2 ? rows420(raw) : raw;
  const want = expectedView(pic, run.dst_width, run.dst_height, run.taps[0], run.reduction ?? null, false, null, [0, run.height & 1]).out;
  return want.length === got.length ? [got.reduce((a, b, i) => a + (b !== want[i] ? 1 : 0), 0), want.length, run.bytes] : [-1, want.length, run.bytes];
}

export async function photoputSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const out = path.join(EMU, `out/test-photoput-${MODEL}-${process.pid}`);
  fs.mkdirSync(out, { recursive: true });
  const w = 960, h = 720, flip = (p) => p.map((c) => c.slice().reverse());
  const one = encodeJpeg(w, h, picture(w, h), [2, 2], 4), two = encodeJpeg(w, h, flip(picture(w, h)), [2, 2], 4);
  fs.writeFileSync(path.join(out, 'one.jpg'), one); fs.writeFileSync(path.join(out, 'two.jpg'), two); fs.writeFileSync(path.join(out, 'bad.jpg'), encodeJpeg(64, 64, picture(64, 64), [1, 1], 4));
  let s = null;
  try {
    s = await openSession({ out, noCard: true });
    const step = (x) => s.step(x), run = (...l) => { for (const x of l) { const r = step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); } }, gui = () => s.player.status_doc.gui_name;
    const card = () => s.player.session.storage.card, vol = () => openVolume((lba, n) => card().read(lba, n)), P = (n) => `DCIM/100OMSYS/P101000${n}.JPG`;
    const base64 = Buffer.from(cameraPhoto(one).bytes).toString('base64'), put = (files, more = {}) => s.input({ type: 'cardput', files, ...more });
    run('wait:1000');
    let r = put([{ base64 }]);
    ok(/blank/.test(r.error ?? '') && !card().present && card().data.size === 0, `${MODEL}: a blank card is refused: ${r.error}`);
    run('card:in', 'wait:1500');
    // while the camera shoots
    const a = step('card-photo:one.jpg');
    ok(a.ok && a.put?.[0]?.path === P(1) && a.slot?.present === true && /ID_ST_CA_REQ_DISP/.test(gui()), `${MODEL}: the first picture: ${J([a.error, a.put, a.slot, gui()])}`);
    run('play', 'wait:2500');
    const d1 = viewDiff(s.player.session, cameraPhoto(one).bytes), dx = viewDiff(s.player.session, cameraPhoto(two).bytes);
    ok(/SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE/.test(gui()) && d1[0] === 0, `${MODEL}: PLAY shows it: ${gui()}, ${d1[0]} of ${d1[1]} bytes of the view differ`);
    ok(dx[0] > dx[1] / 4, `${MODEL}: control: the other picture's view differs (${dx[0]} of ${dx[1]} bytes)`);
    // during playback
    const b = step('card-photo:two.jpg');
    ok(b.ok && b.put?.[0]?.path === P(2), `${MODEL}: the second, put during playback: ${J([b.error, b.put])}`);
    if (!/SS_PLAY_SINGLE/.test(gui())) run('play');
    run('wait:2500');
    const d2 = viewDiff(s.player.session, cameraPhoto(two).bytes);
    ok(/SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE/.test(gui()) && d2[0] === 0, `${MODEL}: and shown: ${gui()}, ${d2[0]} of ${d2[1]} bytes differ`);
    // refusals: nothing done
    const at = sha(cardImage(card())), n0 = s.player.session.steps.length;
    r = put([{ base64 }, { path: P(1), base64 }]);
    ok(/P1010001\.JPG is on the card already/.test(r.error ?? '') && sha(cardImage(card())) === at && card().present, `${MODEL}: a taken name, none of the call's files put: ${r.error}`);
    const free = vol().free_bytes ?? null, filler = card().sectors;
    r = put([{ path: 'A/VERYLONGNAME.TEXT/X?', base64 }]);
    ok(r.error && sha(cardImage(card())) === at && s.player.session.steps.length === n0, `${MODEL}: a name the card does not take: ${r.error} (${free}, ${filler})`);
    // the camera's own next picture: after them
    run('play', 'wait:800', 's1:down', 's2:down', 'wait:300', 's2:up', 's1:up', 'wait:2500');
    const names = tree(vol()).filter((p) => /\.JPG$/.test(p));
    ok(J(names) === J([P(1), P(2), P(3)]) && vol().check().length === 0, `${MODEL}: the camera's own picture after them, the volume whole: ${J(names)} ${J(vol().check())}`);
    // the log
    const log = s.player.log.filter((e) => e.input.type === 'cardput'), textOf = J(s.player.log);
    ok(log.length === 2 && J(Object.keys(log[0].input.files[0])) === '["path","size","sha256"]' && log[0].input.files[0].sha256 === sha(cameraPhoto(one).bytes) && !textOf.includes(base64.slice(2000, 2060)), `${MODEL}: the log holds the names and digests: ${J(log.map((e) => e.input))}`);
    // a file that is no picture for the camera ends the step with the reason
    const bad = step('card-photo:bad.jpg');
    ok(!bad.ok && /sampling 1x1/.test(bad.error), `${MODEL}: a 4:4:4 JPEG: ${bad.error}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 1200)}`); } finally { s?.close(); fs.rmSync(out, { recursive: true, force: true }); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = [['units', photoputUnits, true], ['session', photoputSession, process.argv.includes('--session')]];
  for (const [name, fn, on] of parts) {
    if (!on) continue;
    const r = await fn();
    console.log(`pictures put on the running card, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.notes.forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.bad.length) process.exitCode = 1;
  }
}
