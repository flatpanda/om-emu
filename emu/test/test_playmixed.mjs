// Playback's pictures on a card that has movies too, without the native play module (src/lab/camapp.mjs card_list,
// S-PLAYSEQ; docs/model-survey.md finding 203). The DCF database gives a movie an index as it gives a picture one, and the
// picture file API's calls take that index:
//   playMixedSession   (the 16 bodies of the fact movie_second_file) a movie by REC, then PLAY: its view (S-MOVPLAY,
//                      finding 206); a still, a movie, a still: PLAY shows the newest still, the list has the four files
//                      with the indexes 1 to 4, LEFT shows the movie before it and LEFT again the first still. That
//                      one protected and put into the share order (where the fact picture_edit has the calls), then the
//                      newest erased (by the dialog where Delete opens one, else by S-PLAYSEQ's erase called here): on
//                      the card, read by the independent reader (refs/volume.mjs), the first still is read-only and
//                      the share order's one file, the newest is gone, the two movies are as they were and the second
//                      one's view is shown. That movie erased: the first still; that unprotected and erased: the
//                      first movie; that erased: No Picture
//   playForeignSession (E144, E118, E142; E143 with control camapp 1) a card that comes with a .MOV, a .ORF alone, a
//                      .MOV, a JPEG with a .ORF of its number and a JPEG: the five are listed, the .ORF's view and that
//                      of a .MOV which is no movie file are empty with the reason in the status, and the pair's erase
//                      takes both files and nothing else;
//                      then a card with .ORF files alone: the single view, no stop, one erased
//   the control        the mutant play-counts-movies (E144; the movies counted and not listed): PLAY with a movie alone
//                      opens the single view of nothing
//   OM_EMU_MODEL=E144 node emu/test/test_playmixed.mjs [mixed|foreign|control]     (exit 1 on a failure)
import { fileURLToPath } from 'node:url';
import { ERASE_DIALOG } from './test_erase.mjs';
import { EDIT_BODIES } from './test_playedit.mjs';
import { START_PROMPT } from './test_movieid.mjs';
import { OLD_PARSER, OMSYS } from './test_movfile.mjs';

export const MIXED_BODIES = Object.keys(OLD_PARSER), FOREIGN_BODIES = ['E144', 'E118', 'E142', 'E143'];
const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', NONE = 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE', MOVIE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE', READ_ONLY = 1;
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
const J = JSON.stringify;

// extra: the player's arguments; host: the host's own parts (onAudio)
export async function openMixed(files, extra = {}, host = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { card } = await formatCard(), dir = `DCIM/${[...OMSYS, 'E143'].includes(MODEL) ? '100OMSYS' : '100OLYMP'}`;
  if (files) cardPut(card, files.map(([name, bytes]) => ({ path: `${dir}/${name}`, bytes })));
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} }, ...host };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...extra }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, d) => { s.key(k, d); ca.pump(); }, gui = () => s.status().gui_name;
  const press = (k, ms = 900) => { key(k, 'down'); idle(120); key(k, 'up'); idle(ms); return gui(); };
  const still = () => { key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000); };
  // the folder's files by the independent reader: name -> [size, attribute]
  const onCard = () => {
    const v = openVolume((lba, n) => card.read(lba, n)), dcim = v.find('DCIM'), d = dcim && v.list(dcim).find((e) => e.dir && /^100/.test(e.name));
    return new Map((d ? v.list(d) : []).filter((e) => !e.dir).map((e) => [e.name, [e.size, e.attr]]));
  };
  // the share order's files on the card, IMGSHARE/RESERVE's rows by number and kind (a movie's too), null without it
  const shared = () => {
    const v = openVolume((lba, n) => card.read(lba, n)), r = v.find('IMGSHARE/RESERVE');
    return r ? [...Buffer.from(v.data(r)).toString('latin1').matchAll(/[A-Z0-9_]{4}(\d{4})(JPG|MOV)/g)].map((m) => m[1] + m[2]).join() : null;
  };
  const list = () => ca.play_list.map((p) => `${p.path.split('/').at(-1)} ${p.index}`).join(), at = () => ca.shown()?.number ?? null, status = () => ca.status();
  // the erase of the picture shown: the dialog where the body has one (test_erase.mjs), else as its request has it called
  const erase = () => {
    if (ERASE_DIALOG.has(MODEL)) { press('delete'); press('up'); press('ok', 1500); return gui(); }
    ca.play_erase({ id: 21 }); press('play'); return press('play');
  };
  idle(1500);
  for (const k of START_PROMPT[MODEL] ?? []) press(k, 600);
  return { MODEL, pl, s, ca, idle, press, still, onCard, shared, list, at, status, erase, gui };
}
const session = async (t, tag, args, f) => {
  let x = null;
  try { x = await openMixed(...args); await f(x); t.ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`); } catch (e) { t.ok(false, `${tag}: ${(e.stack ?? String(e)).slice(0, 1200)}`); }
  finally { try { x?.pl.close_session(); } catch { /* stopped */ } }
};
const names = (x) => [...x.onCard().keys()].join();
const movie = (x) => { x.press('rec', 1200); x.press('rec', 1500); };

export async function playMixedSession() {
  const t = tester(), { ok } = t, tag = process.env.OM_EMU_MODEL;
  const { fact } = await import('../src/fw/model.mjs'), edits = !!fact('picture_edit', null);
  ok(edits || !(tag in EDIT_BODIES), `${tag}: the rule reads the protect's and the share order's calls`);
  await session(t, tag, [null], async (x) => {
    movie(x);
    let g = x.press('play');
    ok(names(x) === 'P1010001.MOV' && g === MOVIE && x.list() === 'P1010001.MOV 1' && x.at() === 1 && !x.status().play_unshown, `${tag}: PLAY with ${names(x)} alone: ${g}, ${x.list()}, ${J(x.status().play_unshown)}`);
    x.press('play');
    x.still(); movie(x); x.still();
    const before = x.onCard(), size = (n) => x.onCard().get(n)?.[0];
    ok([...before.keys()].join() === 'P1010001.MOV,P1010002.JPG,P1010003.MOV,P1010004.JPG', `${tag}: a movie, a still, a movie, a still: ${[...before.keys()]}`);
    g = x.press('play');
    ok(g === SINGLE && x.list() === 'P1010001.MOV 1,P1010002.JPG 2,P1010003.MOV 3,P1010004.JPG 4' && x.at() === 4 && !x.status().play_unshown, `${tag}: PLAY: ${g}, the files and their indexes ${x.list()}, ${x.at()} shown, ${J(x.status().play_unshown)}`);
    g = x.press('left');
    ok(x.at() === 3 && g === MOVIE && !x.status().play_unshown, `${tag}: LEFT: ${x.at()} shown, ${g}, ${J(x.status().play_unshown)}`);
    g = x.press('left');
    ok(x.at() === 2 && g === SINGLE, `${tag}: LEFT again: ${x.at()} shown, ${g}`);
    if (edits) for (const edit of ['protect', 'share']) x.ca.play_edit_apply({ edit, pic: x.ca.play_list[1], on: true });
    const locks = () => [...x.onCard()].filter(([, [, attr]]) => attr & READ_ONLY).map(([n]) => n).join();
    ok(locks() === (edits ? 'P1010002.JPG' : ''), `${tag}: protected on the card: ${locks()}`);
    ok(x.shared() === (edits ? '0002JPG' : null), `${tag}: the share order on the card: ${x.shared()}`);
    x.press('right'); x.press('right');
    g = x.erase();
    ok(g === MOVIE && x.at() === 3 && names(x) === 'P1010001.MOV,P1010002.JPG,P1010003.MOV' && [...x.onCard().keys()].every((n) => size(n) === before.get(n)[0]), `${tag}: the newest still erased: ${g}, ${x.at()} shown, ${names(x)}`);
    g = x.erase();
    ok(g === SINGLE && x.at() === 2 && names(x) === 'P1010001.MOV,P1010002.JPG', `${tag}: the second movie erased: ${g}, ${x.at()} shown, ${names(x)}`);
    if (edits) x.ca.play_edit_apply({ edit: 'protect', pic: x.ca.play_list[1], on: false });
    g = x.erase();
    ok(g === MOVIE && x.at() === 1 && names(x) === 'P1010001.MOV', `${tag}: the other still erased: ${g}, ${x.at()} shown, ${names(x)}`);
    g = x.erase();
    ok(g === NONE && x.at() === null && names(x) === '', `${tag}: the last movie erased: ${g}, ${x.at()} shown, ${names(x)}`);
  });
  return { checks: t.checks, bad: t.bad };
}

export async function playForeignSession() {
  const t = tester(), { ok } = t, tag = process.env.OM_EMU_MODEL ?? 'E143', extra = tag === 'E143' ? { camapp: '1' } : {};
  const { jpegOfFrame } = await import('../src/lab/jpeg.mjs');
  const row = Uint8Array.from({ length: 640 }, (_, i) => (i % 2 ? 128 : 40 + i / 4)), jpg = jpegOfFrame([320, 240, Array(240).fill(row)]);
  const orf = new Uint8Array(5000).fill(7); orf.set(Buffer.from('IIRO\x08\0\0\0', 'latin1'));
  await session(t, tag, [[['P1010001.MOV', orf], ['P1010002.ORF', orf], ['P1010003.MOV', orf], ['P1010004.JPG', jpg], ['P1010004.ORF', orf], ['P1010005.JPG', jpg]], extra], async (x) => {
    let g = x.press('play');
    ok(g === SINGLE && x.list() === 'P1010001.MOV 1,P1010002.ORF 2,P1010003.MOV 3,P1010004.JPG 4,P1010005.JPG 5' && x.at() === 5 && !x.status().play_unshown, `${tag}: a card with movies, .ORF and .JPG: ${g}, ${x.list()}, ${x.at()} shown, ${J(x.status().play_unshown)}`);
    x.press('left'); g = x.press('left');
    ok(x.at() === 3 && g === MOVIE && /P1010003\.MOV$/.test(x.status().play_unshown?.path) && x.status().play_unshown.why, `${tag}: a .MOV that is no movie file: ${x.at()} shown, ${g}, ${J(x.status().play_unshown)}`);
    x.press('left');
    ok(x.at() === 2 && /P1010002\.ORF$/.test(x.status().play_unshown?.path) && x.status().play_unshown.why, `${tag}: the .ORF: ${x.at()} shown, ${J(x.status().play_unshown)}`);
    x.press('right'); x.press('right');
    g = x.erase();
    ok(g === SINGLE && x.at() === 5 && names(x) === 'P1010001.MOV,P1010002.ORF,P1010003.MOV,P1010005.JPG', `${tag}: the .JPG with its .ORF erased: ${g}, ${x.at()} shown, ${names(x)}`);
  });
  await session(t, tag, [[['P1010001.ORF', orf], ['P1010002.ORF', orf]], extra], async (x) => {
    let g = x.press('play');
    ok(g === SINGLE && x.list() === 'P1010001.ORF 1,P1010002.ORF 2' && x.at() === 2 && /ORF$/.test(x.status().play_unshown?.path), `${tag}: a card with .ORF files alone: ${g}, ${x.list()}, ${J(x.status().play_unshown)}`);
    g = x.erase();
    ok(g === SINGLE && x.at() === 1 && names(x) === 'P1010001.ORF', `${tag}: one of them erased: ${g}, ${x.at()} shown, ${names(x)}`);
  });
  return { checks: t.checks, bad: t.bad };
}

export async function playMixedControl() {
  const t = tester(), { ok } = t, tag = process.env.OM_EMU_MODEL;
  await session(t, tag, [null, { x_mutant: 'play-counts-movies' }], async (x) => {
    movie(x);
    const g = x.press('play');
    ok(names(x) === 'P1010001.MOV' && g === SINGLE && x.at() === null && x.list() === '', `${tag}, the control play-counts-movies: ${g}, ${x.at()} shown`);
  });
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'mixed', parts = { mixed: playMixedSession, foreign: playForeignSession, control: playMixedControl };
  if (!parts[which]) { console.error(`test_playmixed.mjs: ${which}: not mixed, foreign or control`); process.exit(2); }
  const r = await parts[which]();
  console.log(`playback's pictures beside movies (${process.env.OM_EMU_MODEL ?? 'E143'}, ${which}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((b) => console.log('  ', b));
  process.exit(r.bad.length ? 1 : 0);
}
