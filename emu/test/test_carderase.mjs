// Card Setup's All Erase on the 15 bodies whose application runs the media control itself (src/lab/media.mjs S-MDAEND,
// src/fw/facts-system.mjs eraseAlbum; docs/model-survey.md finding 212):
//   cardEraseSession  (the process's model, OM_EMU_MODEL) three pictures, the first locked by the firmware's own DCF
//                     edit, MENU, Card Setup, All Erase, Yes: the media control's command 3, back on the shooting
//                     screen; by the independent readers (refs/volume.mjs, refs/fat.mjs) the two others are gone, their
//                     clusters free, and the locked one is kept with its bytes; the next picture is counted and on the
//                     card. With --controls, where the body asks for the albums' rebuild: with no answer it stays on
//                     Busy, and with an album on the card the session is refused by name
//   protectSession    (every body of the test, docs/hle-gaps/4.3.md 4.3.124) two pictures, the first locked by the
//                     firmware's own DCF edit, the playback menu's Reset Protect, Yes:
//                     the media control's command 5; the first file's read-only bit is clear on the card, its other
//                     bytes and the second file are as before, nothing is erased and the next picture is counted. With
//                     --controls: the command not taken (the mutant no-unlock-all), the session is refused by name
//   eraseAlbumUnits   eraseAlbum on the bodies' images: read on nine, none on the others; control: the request taken
//                     out of the handler
//   node emu/test/test_carderase.mjs [--units | --protect] [--controls]   (exit 1 on a failure)
import { SettingNameError } from '../src/fw/setnames.mjs';
import { notRun } from './testrun.mjs';

export const CARD_ERASE_BODIES = ['E118', 'E120', 'E122', 'E125', 'E129', 'E130', 'E132', 'E133', 'E134', 'E137', 'E139', 'E140', 'E142', 'E144', 'E145'];
const ALBUM_BODIES = ['E118', 'E120', 'E122', 'E125', 'E130', 'E133', 'E137', 'E140', 'E142'];
// the menu's way to Card Setup's page with the cursor on its first row, All Erase
const WAY = (m) => (/^E1(18|20|22)$/.test(m) ? ['menu', 'right', 'ok'] : ['menu', 'down', 'down', 'down', 'down', 'down', 'right', 'ok']);
const SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', DCFED_OBJ_LOCK = 0x23, READ_ONLY = 1, ERASE_ALL_CMD = 3;

async function session(model) {
  process.env.OM_EMU_CARD = 'off';
  const { openSession } = await import('../host/session.mjs'), { PROMPT } = await import('../host/walk.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const s = await openSession({ nvram: 'off', settle: 1500, goOn: true });
  const ses = s.player.session, lab = ses.lab, st = ses.storage, media = ses.camapp.media;
  const card = () => {
    const v = openVolume((lba, n) => st.card.read(lba, n)), dcim = v.find('DCIM'), dir = dcim && v.list(dcim).find((e) => e.dir && /^1\d\d/.test(e.name));
    return { v, free: v.freeClusters(), files: new Map((dir ? v.list(dir) : []).filter((e) => !e.dir).map((e) => [e.name, { attr: e.attr, chain: v.chain(e.cluster), hex: Buffer.from(v.data(e)).toString('latin1') }])) };
  };
  const run = (...tokens) => { for (const t of tokens) { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${String(r.error).slice(0, 500)}`); } };
  run(...PROMPT[model] ?? []);
  const erase = () => { for (const t of [...WAY(model), 'ok', 'up', 'ok']) run(t, 'wait:400'); for (let i = 0; i < 60 && media.busy(); i++) run('wait:100'); run('wait:1000'); };
  const state = () => lab.state_names.get(lab.state());
  return { s, lab, st, media, cam: ses.camapp, card, run, erase, state };
}

export async function cardEraseSession(model, ok) {
  const x = await session(model);
  try {
    const { pack } = await import('../src/util/bytes.mjs');
    x.run('s2', 's2', 's2', 'wait:1500');
    const blk = x.lab.alloc(new Uint8Array(128), 4);
    x.lab.sim.write(blk + 4, pack('<I', x.st.fnode(1, 'test').fnode));
    const { status } = x.st.ask(DCFED_OBJ_LOCK, blk, 128, 'dcf lock', 'test');
    const before = x.card(), [[name, first], ...others] = [...before.files];
    ok(status === 0 && others.length === 2 && (first.attr & READ_ONLY) !== 0 && others.every(([, e]) => !(e.attr & READ_ONLY)), `three pictures, the first locked: status ${status}, ${[...before.files.keys()]}`);
    x.erase();
    const after = x.card(), kept = after.files.get(name), freed = others.reduce((n, [, e]) => n + e.chain.length, 0);
    ok(x.media.started?.cmd === ERASE_ALL_CMD && x.media.erases === 1 && !x.media.busy() && x.state() === SHOOTING, `All Erase, Yes: ${JSON.stringify(x.media.started)} ${JSON.stringify(x.media.status())}, ${x.state()} (${SHOOTING} expected)`);
    ok(after.files.size === 1 && kept?.hex === first.hex && (kept.attr & READ_ONLY) !== 0, `the locked picture alone is kept, with its bytes: ${[...after.files.keys()]}`);
    ok(after.free === before.free + freed && others.every(([, e]) => e.chain.every((c) => after.v.next(c) === 0)), `the others' ${freed} clusters are free: ${before.free} -> ${after.free}`);
    ok(x.cam.card_images() === 1 && x.cam.images.length === 1, `the firmware counts ${x.cam.card_images()} picture(s), the lab ${x.cam.images.length}`);
    x.run('s2', 'wait:1500');
    ok(x.card().files.size === 2 && x.cam.card_images() === 2, `the next picture: ${[...x.card().files.keys()]}, ${x.cam.card_images()} counted`);
  } finally { x.s.close(); }
}

// the playback menu's Reset Protect: DOWN from tab to tab until a page draws the row, RIGHT into the list, DOWN as many
// times as rows are drawn above it (the list's texts follow the keys' own, X), OK, and UP to Yes
const PROTECT = 'Reset Protect', PROTECT_CMD = 5, PRESSES = 12;
function resetProtect(x) {
  const press = (t) => { x.lab.draw_log.length = 0; x.run(t, 'wait:800'); return x.lab.draw_log.filter((e) => e.op === 'text').map((e) => e.text); };
  let texts = press('menu');
  for (let i = 0; i < PRESSES && !texts.includes(PROTECT); i++) texts = press('down');
  if (!texts.includes(PROTECT)) throw new Error('no page of the menu draws Reset Protect');
  const at = texts.lastIndexOf(PROTECT), top = texts.slice(0, at).findLastIndex((t) => /^Set@/.test(t)) + 1;
  press('right');
  for (let i = top; i < at; i++) press('down');
  texts = press('ok');
  if (!texts.includes('Yes')) throw new Error(`Reset Protect shows ${texts}`);
  press('up');
  x.run('ok');
  for (let i = 0; i < 60 && x.media.busy(); i++) x.run('wait:100');
  x.run('wait:500');
}

export async function protectSession(model, ok, mutant = null) {
  const x = await session(model);
  try {
    const { pack } = await import('../src/util/bytes.mjs');
    if (mutant) x.s.player.session.opts.mutant = mutant;
    x.run('s2', 's2', 'wait:1500');
    const blk = x.lab.alloc(new Uint8Array(128), 4);
    x.lab.sim.write(blk + 4, pack('<I', x.st.fnode(1, 'test').fnode));
    const { status } = x.st.ask(DCFED_OBJ_LOCK, blk, 128, 'dcf lock', 'test');
    const before = x.card(), [name, other] = [...before.files.keys()];
    ok(status === 0 && before.files.size === 2 && before.files.get(name).attr === (before.files.get(other).attr | READ_ONLY), `two pictures, the first locked: status ${status}, ${[...before.files].map(([n, e]) => `${n} ${e.attr}`)}`);
    let error = null;
    try { resetProtect(x); } catch (e) { error = e.message; }
    const after = x.card();
    if (mutant) return ok(/S-MDAEND: the media control's command 5/.test(error ?? '') && (after.files.get(name).attr & READ_ONLY) !== 0, `control, ${mutant}: ${error ?? 'passes'}`);
    ok(error === null && x.media.started?.cmd === PROTECT_CMD && x.media.unlocks === 1 && x.media.erases === 0 && !x.media.busy(), `Reset Protect, Yes: ${error} ${JSON.stringify(x.media.started)} ${JSON.stringify(x.media.status())}`);
    ok(after.files.size === 2 && [...after.files].every(([n, e]) => (e.attr & READ_ONLY) === 0 && e.hex === before.files.get(n)?.hex) && after.free === before.free, `no picture locked, both with their bytes: ${[...after.files].map(([n, e]) => `${n} ${e.attr}`)}, free ${before.free} -> ${after.free}`);
    x.run('menu', 'wait:500', 's2', 'wait:1500');
    ok(x.state() === SHOOTING && x.card().files.size === 3 && x.cam.card_images() === 3, `the next picture: ${x.state()}, ${[...x.card().files.keys()]}, ${x.cam.card_images()} counted`);
  } finally { try { x.s.close(); } catch { /* the refusal stopped it */ } }
}

export async function cardEraseControls(model, ok) {
  for (const album of [false, true]) {
    const x = await session(model);
    try {
      x.run('s2', 'wait:1500');
      if (album) x.st.albums = () => 1; else x.media._albums = function () { this.album_asked = false; };
      let error = null;
      try { x.erase(); } catch (e) { error = e.message; }
      if (album) ok(/S-MDAEND: the erase all asks for the rebuild of the album list with 1 short-movie album/.test(error ?? ''), `control, an album on the card: ${error ?? 'passes'}`);
      else ok(error === null && x.media.erases === 0 && x.media.busy() && x.card().files.size === 0, `control, no answer of the album manager: ${error ?? JSON.stringify(x.media.status())}`);
    } finally { try { x.s.close(); } catch { /* the refusal stopped it */ } }
  }
}

export async function eraseAlbumUnits() {
  const bad = [], not_run = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { eraseAlbum } = await import('../src/fw/facts.mjs'), { MODELS } = await import('../src/fw/models.mjs'), { mainBlock } = await import('../host/setnames.mjs');
  for (const m of Object.keys(MODELS)) {
    let img;
    try { img = mainBlock(m); } catch (e) { if (!(e instanceof SettingNameError)) throw e; notRun(`the album request's rule on ${m}`, e.message); continue; }
    const r = eraseAlbum(img), asks = ALBUM_BODIES.includes(m);
    ok(asks ? r?.event === 0x041e0002 && r.call > 0x50000000 : r === null, `${m}: ${JSON.stringify(r)}, ${asks ? 'the request' : 'none'} expected`);
    if (m !== 'E122') continue;
    const other = img.slice(), at = 0x506a7ead - 0x50000000;      // (the test's own place, D: the request's exthu d0)
    ok(other[at] === 0x1c, `E122: the byte after the request is ${other[at]}`);
    other[at] = 0xcb;
    let error = null;
    try { eraseAlbum(other); } catch (e) { error = e.message; }
    ok(/0 requests to the album manager/.test(error ?? ''), `control, no request in the handler: ${error ?? 'read'}`);
  }
  return { checks, bad, not_run };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), bad = [], { MODEL } = await import('../src/fw/model.mjs');
  let n = 0;
  const ok = (cond, what) => { n++; if (!cond) bad.push(what); };
  if (args.includes('--units')) { const u = await eraseAlbumUnits(); u.not_run.forEach(([what, why]) => notRun(what, why)); n += u.checks; bad.push(...u.bad); } else if (!CARD_ERASE_BODIES.includes(MODEL)) ok(false, `not a body of the test (${CARD_ERASE_BODIES})`);
  else {
    try {
      if (args.includes('--protect')) { await protectSession(MODEL, ok); if (args.includes('--controls')) await protectSession(MODEL, ok, 'no-unlock-all'); } else await cardEraseSession(MODEL, ok);
      if (args.includes('--controls') && !args.includes('--protect') && ALBUM_BODIES.includes(MODEL)) await cardEraseControls(MODEL, ok);
    } catch (e) { ok(false, String(e.stack).slice(0, 700)); }
  }
  console.log(`${args.includes('--units') ? 'the erase all\'s request to the album manager' : `${MODEL}, ${args.includes('--protect') ? 'Reset Protect' : 'Card Setup\'s All Erase'}`}: ${n - bad.length}/${n}`);
  bad.forEach((b) => console.log(`   ${b}`));
  process.exit(bad.length ? 1 : 0);
}
