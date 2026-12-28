// What a picture is, said at the picture (src/lab/sources.mjs: the pages' line under the screen and Card panel note,
// a scripted session's shot record):
//   sourcesUnits    (firmware-free) the sentences: a frame is the lab's composite for the device shown, its image
//                   plane S-SCENE's (the drawn scene, or black) once S-SCENE's live view has been on and no live-view
//                   image before, never a sensor image; a picture taken in the session by the stand-ins in use (the
//                   firmware's header and the lab's JPEG under S-JPEGENC, the Exif by the route that ran: TAKE_MAIN's
//                   fills, H-TAKEFILLS or S-EXIFPRM's inputs; with S-CIC the .ORF's S-RAWFRAME pattern beside the
//                   .JPG's; with S-SATMAP that Shadow Adj's tone correction is not applied, in both; S-RECFILE's whole file without S-JPEGENC, nothing where no
//                   picture was taken); every stand-in a sentence names has a row in the Stand-ins
//                   tab; both pages take the sentences from the module through web/ui.mjs showSources (run on a made-up
//                   status for every device, scene and recorder), carry none of their own, and the play server
//                   serves the module where ui.mjs imports it
//   sourcesSession  (the process's model; E147 in bin/test.mjs's child) through host/session.mjs: a shot's record
//                   carries the sentence for its device without S-SCENE; after a scene input turns the live view on
//                   (the module API's input) the next shot's says S-SCENE's drawn scene and the frame has changed;
//                   control: the two sentences differ; with the live view turned off again the sentence stays (the
//                   session still reports S-SCENE) and the picture is no longer the live view's (the sentence's black)
//   sourcesRoutes   (the process's model) S2 on TAKE's native still route and under --take stand-in: the recorder's
//                   stand-ins listed before and after the picture, against the lab's own calls of TAKE's allocation
//                   and the recorder's counts, and the picture's sentence; the sentence stays over a power cycle
//                   (docs/hle-gaps/4.3.md 4.3.67)
//   node emu/test/test_sources.mjs [--units] [--session] [--routes]       (OM_EMU_MODEL=E147 for the OM-3)
import fs from 'node:fs';
import path from 'node:path';
import { SOURCES, frameSource, pictureSource } from '../src/lab/sources.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };

export async function sourcesUnits() {
  const t = tester(), { ok } = t;
  const { showSources } = await import('../web/ui.mjs');
  const { standInRows } = await import('../src/lab/playapi.mjs');
  // the frame's sentences
  for (const [dev, name] of [['tft', 'TFT'], ['evf', 'EVF'], ['hdmi', 'HDMI output\'s']]) {
    const off = frameSource(dev, false), on = frameSource(dev, true);
    ok(off === `the lab's ${name} frame: the VSC model's composite of the planes the firmware programmed, not a capture of a panel; S-SCENE's live view has not been on in this session: it holds no live-view image, in playback the picture shown, decoded from its file on the card`, `${dev} without S-SCENE: ${off}`);
    ok(on.startsWith(`the lab's ${name} frame: `) && on.includes('S-SCENE\'s live view has been on in this session') && on.endsWith('is S-SCENE\'s, its drawn scene (the user\'s own picture where one was put before the lens) or black (its live view off or stopped), not a sensor image and not the camera\'s development; in playback it holds the picture shown, decoded from its file on the card') && on !== off, `${dev} with S-SCENE: ${on}`);
  }
  ok(thrown(() => frameSource('lcd', false)) instanceof RangeError && thrown(() => frameSource(undefined, true)) instanceof RangeError, 'a device that is none of the outputs is refused');
  // a taken picture's, by the stand-ins in use: the three ways its Exif is filled, the whole file, no picture yet
  const NATIVE = ['H-EXIFINIT', 'S-RECREQ', 'S-JPEGENC'], FILLS = ['H-TAKEFILLS', 'S-EXIFPRM', 'S-JPEGENC'], INPUTS = ['S-EXIFPRM', 'S-RECIMAGE', 'S-JPEGENC'];
  const tail = 'S-SCENE\'s frame at the capture with each 8 x 8 block its mean (black without the live view), not the camera\'s development. A file put on the card from elsewhere is what it was.';
  const header = (exif) => `A picture taken in this session is the firmware's own file header (${exif}) followed by the lab's JPEG (S-JPEGENC): ${tail}`;
  // a RAW picture in the session: the .ORF's image data is S-RAWFRAME's, its preview the lab's JPEG
  const RAW = ['H-EXIFINIT', 'S-RAWFRAME', 'S-RECREQ', 'S-JPEGENC', 'H-CICINIT', 'S-CIC', 'A-CIC-1', 'A-CIC-2'];
  const raw = (exif) => `An .ORF taken in this session is the firmware's own file header (${exif}) followed by S-RAWFRAME's pattern, not a sensor image, compressed by the lab's coder (S-CIC); the lab's JPEG (S-JPEGENC) is only its preview and thumbnail. A .JPG taken in this session is the firmware's own file header (its Exif filled the same way) followed by the lab's JPEG: ${tail}`;
  const rawScene = (exif) => raw(exif).replace('S-RAWFRAME\'s pattern, not', 'the lab\'s drawn scene as a Bayer frame (S-ORFSCENE; where the live view was off S-RAWFRAME\'s pattern, or black for a picture made of frames of the lab\'s, as a multiple exposure is), not');
  for (const [what, list, want] of [
    ['on the native route', NATIVE, header('its Exif from the shot\'s record as the firmware\'s own TAKE_MAIN filled it')],
    ['on the stand-in route with TAKE\'s fills', FILLS, header('its Exif from the shot\'s record, filled by TAKE\'s own code run by the lab: H-TAKEFILLS')],
    ['with S-EXIFPRM alone', INPUTS, header('its Exif filled from S-EXIFPRM\'s inputs')],
    ['where the recorder does not run', ['S-RECFILE'], `A picture taken in this session is S-RECFILE's file, a JPEG the lab encodes, with no EXIF: ${tail}`],
    ['with a RAW picture', RAW, raw('its Exif from the shot\'s record as the firmware\'s own TAKE_MAIN filled it')],
    ['with a RAW picture on the stand-in route', ['H-TAKEFILLS', 'S-EXIFPRM', ...RAW], raw('its Exif from the shot\'s record, filled by TAKE\'s own code run by the lab: H-TAKEFILLS')],
    ['with a RAW picture of the scene', [...RAW, 'S-ORFSCENE'], rawScene('its Exif from the shot\'s record as the firmware\'s own TAKE_MAIN filled it')],
    ['before a picture', ['H-EXIFINIT'], '']]) {
    ok(pictureSource(['S-CARD', ...list]) === want, `a picture ${what}: ${pictureSource(['S-CARD', ...list])}`);
  }
  ok(pictureSource(undefined) === '', 'no sentence without a list');
  // --jpeg: with full the picture is drawn at its own size, and no sentence speaks of 8 x 8 blocks; S-RECFILE's file has them
  const full = 'S-SCENE\'s frame at the capture, drawn at the picture\'s own size (black without the live view), not the camera\'s development.';
  for (const list of [NATIVE, FILLS, INPUTS, RAW, [...NATIVE, 'S-SATMAP']]) {
    const f = pictureSource(list, 'full'), b = pictureSource(list, 'blocks');
    ok(f.includes(full) && !/8 x 8/.test(f) && b === pictureSource(list) && /each 8 x 8 block its mean/.test(b), `the picture with --jpeg full and blocks: ${f.slice(-260)}`);
  }
  ok(pictureSource(['S-RECFILE'], 'full') === pictureSource(['S-RECFILE']), 'S-RECFILE\'s file is the same with --jpeg full');
  // a RAW + JPEG picture where the body makes no .ORF: said after the JPEG's sentence, and only there
  const noOrf = pictureSource([...INPUTS, 'S-NOORF']);
  ok(noOrf === `${pictureSource(INPUTS)} ${SOURCES.no_orf}` && /makes no \.ORF on this body/.test(noOrf) && !/\.ORF/.test(pictureSource(INPUTS)) && pictureSource(['S-NOORF']) === '', `a RAW + JPEG picture without its .ORF: ${noOrf.slice(-90)}`);
  // a High Res Shot in a session with a RAW picture: what its .ORF and .ORI hold, said after the .ORF's sentence and not for
  // a JPEG alone; by what a tripod's shot lists, a handheld one's, and a tripod's at RAW alone (test_hiresraw.mjs)
  ok(/hold the lab's scene \(black without the live view\): the \.ORI the first of the shot's frames .*S-HIRESCOMP\).*S-HANDCOMP\), not the camera's\.$/.test(SOURCES.highres), `a High Res Shot's sentence: ${SOURCES.highres}`);
  for (const list of [['S-HIRESCOMP', 'A-HIRESCOMP-3'], ['S-HANDCOMP'], ['A-HIRESCOMP-3']]) {
    const high = pictureSource([...RAW, ...list]);
    ok(high === `${pictureSource(RAW)} ${SOURCES.highres}` && pictureSource([...NATIVE, ...list]) === pictureSource(NATIVE), `a High Res Shot's RAW files with ${list}: ${high.slice(-260)}`);
  }
  // Shadow Adj ran (S-SATMAP): both sentences say that its tone correction is not applied, after what they say without it
  // and alone where no picture was taken; without it neither does
  ok(/THE LAB DOES NOT APPLY ITS TONE CORRECTION \(S-SATMAP\)/.test(SOURCES.shadow) && /preview and the file it saves have their source's tones unchanged, not the camera's$/.test(SOURCES.shadow), `Shadow Adj's sentence: ${SOURCES.shadow}`);
  for (const list of [NATIVE, FILLS, INPUTS, RAW, ['S-RECFILE'], [...INPUTS, 'S-NOORF']]) ok(pictureSource([...list, 'S-SATMAP']) === `${pictureSource(list)} ${SOURCES.shadow}.` && !pictureSource(list).includes('S-SATMAP'), `a picture with Shadow Adj run: ${pictureSource([...list, 'S-SATMAP'])}`);
  ok(pictureSource(['S-CARD', 'S-SATMAP']) === `${SOURCES.shadow}.`, 'Shadow Adj on a picture from elsewhere: its sentence alone');
  for (const dev of ['tft', 'evf', 'hdmi']) for (const scene of [false, true]) ok(frameSource(dev, scene, true) === `${frameSource(dev, scene)}. ${SOURCES.shadow}` && !frameSource(dev, scene).includes('S-SATMAP'), `${dev} with Shadow Adj run: ${frameSource(dev, scene, true)}`);
  // every stand-in a sentence names has a row
  const strings = (v) => (typeof v === 'string' ? [v] : Object.values(v).flatMap(strings)), texts = strings(SOURCES);
  const named = new Set(texts.flatMap((x) => x.match(/\b[SH]-[A-Z0-9]+\b/g) ?? [])), rows = standInRows();
  ok(named.size >= 4 && named.has('S-HIRESCOMP') && [...named].every((l) => typeof rows[l] === 'string'), `the stand-ins the sentences name have rows: ${[...named].filter((l) => !(l in rows)).join(' ') || [...named].join(' ')}`);
  // the pages: no sentence of their own, showSources from ui.mjs, which picks what the module's functions pick; the
  // play server serves the module at the path ui.mjs's import resolves to
  for (const page of ['play.html', 'index.html']) {
    const html = fs.readFileSync(path.join(EMU, 'web', page), 'utf8');
    ok(!/S-EXIFPRM|SOURCES|function showSources/.test(html) && /import \{[^}]*\bshowSources\b[^}]*\} from '\.\/ui\.mjs';/.test(html), `${page} takes the sentences from ui.mjs and carries none`);
    ok(html.includes('<div id="s-source" class="note"></div>') && html.includes('<span id="card-source"></span>') && html.includes('  showSources(s);'),
      `${page}: the line under the status bar, the Card panel's note, the call from showStatus`);
  }
  let same = true, n = 0;
  for (const device of ['tft', 'evf', undefined]) for (const scene of [false, true]) for (const list of [NATIVE, FILLS, INPUTS, RAW, ['S-RECFILE'], [], [...NATIVE, 'S-SATMAP'], ['S-SATMAP'], [...RAW, 'S-HIRESCOMP'], [...INPUTS, 'S-NOORF']]) {
    const els = { 's-source': { textContent: null }, 'card-source': { textContent: null } }, stand_ins = [...list, ...(scene ? ['S-SCENE', 'H-REQ'] : [])];
    const jpeg = n % 2 ? 'full' : undefined;                // (the status's: absent with blocks)
    showSources({ device, stand_ins, jpeg }, (id) => els[id]);
    same &&= els['s-source'].textContent === (device ? 'What this picture is: ' + frameSource(device, scene, list.includes('S-SATMAP')) : '') && els['card-source'].textContent === pictureSource(stand_ins, jpeg);
    n += 1;
  }
  ok(same && n === 60, `showSources picks what frameSource and pictureSource pick (${n} cases)`);
  // whoever shows a frame of an output tells Shadow Adj's sentence too (frameSource's third argument)
  for (const f of ['web/ui.mjs', 'host/session.mjs']) {
    const calls = fs.readFileSync(path.join(EMU, f), 'utf8').split('\n').filter((l) => l.includes('frameSource('));
    ok(calls.length >= 2 && calls.every((l) => /frameSource\(.*(?:'S-SATMAP'\)|shadowRan\(\))\)/.test(l)), `${f}: ${calls.length} frames' sentences, each with Shadow Adj's: ${calls.filter((l) => !/S-SATMAP|shadowRan/.test(l)).join(' ').trim()}`);
  }
  const { ASSETS } = await import('../host/playcli.mjs');
  // (every module reached from ui.mjs, at the path the browser asks for: web/ is the server's root)
  const imports = [], walk = (url, file) => {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/^(?:import|export) .*from '([^']+)';/gm)) {
      const p = new URL(m[1], `http://play${url}`).pathname, at = path.join(EMU, p.startsWith('/src/') ? p : `web${p}`);
      if (!imports.some(([x]) => x === p)) { imports.push([p, at]); walk(p, at); }
    }
  };
  walk('/ui.mjs', path.join(EMU, 'web/ui.mjs'));
  ok(imports.length > 0 && imports.every(([p, at]) => ASSETS[p]?.[0] === at && fs.existsSync(at)), `the play server serves what ui.mjs imports: ${imports.map(([p]) => p).join(' ')}`);
  return t;
}

export async function sourcesSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const out = path.join(process.env.HOME, '.cache/om-emu-tmp/test-sources-' + process.pid);
  let s = null;
  try {
    s = await openSession({ out });
    const w = s.step('wait:1500'), a = s.step('shot:before.png');
    ok(s.first.ok && w.ok && a.ok && a.device === 'tft' && a.source === frameSource('tft', false) && fs.existsSync(a.file), `${MODEL} a shot without S-SCENE: ${JSON.stringify({ ok: a.ok, device: a.device, source: a.source, error: a.error })}`);
    const r = s.input({ type: 'scene', change: { liveview: true } });
    const w2 = s.step('wait:500'), b = s.step('shot:after.png');
    ok(!r.error && w2.ok && b.ok && b.source === frameSource('tft', true) && s.summary().stand_ins.includes('S-SCENE'), `${MODEL} a shot after a scene input: ${JSON.stringify({ ok: b.ok, source: b.source, error: b.error ?? r.error })}`);
    ok(a.source !== b.source && /no live-view image, in playback the picture shown, decoded from its file on the card$/.test(a.source) && /not a sensor image/.test(b.source) && w.frame !== w2.frame && !fs.readFileSync(a.file).equals(fs.readFileSync(b.file)),
      `${MODEL} control: the two shots' sentences and pictures differ (frames ${w.frame} ${w2.frame})`);
    // the live view turned off again: the session still reports S-SCENE and the sentence stays, and the plane is no
    // longer the drawn scene (the sentence's 'or black'): the picture differs from the live view's
    const r3 = s.input({ type: 'scene', change: { liveview: false } });
    const w3 = s.step('wait:500'), c = s.step('shot:off.png');
    ok(!r3.error && w3.ok && c.ok && c.source === b.source && / or black \(its live view off or stopped/.test(c.source) && !fs.readFileSync(c.file).equals(fs.readFileSync(b.file)),
      `${MODEL} the live view off again: the sentence stays and the picture is not the live view's: ${JSON.stringify({ ok: c.ok, same: c.source === b.source, error: c.error ?? r3.error })}`);
  } finally {
    try { s?.close(); } finally { fs.rmSync(out, { recursive: true, force: true }); }
  }
  return t;
}

// What ran for a picture by TAKE's route, against the list and the sentence (docs/hle-gaps/4.3.md 4.3.67)
export async function sourcesRoutes() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { REC_STAND_INS } = await import('../src/lab/rec.mjs');
  const ALWAYS = ['H-EXIFINIT', 'H-RECINIT', 'H-RECSHARED', 'H-RECFILE', 'H-RECIMAGE', 'S-RAWFRAME', 'A-RAWFRAME-1', 'S-RAWTHUMB', 'A-RAWTHUMB-1', 'H-RECWB', 'S-RECREQ', 'S-JPEGENC'];
  const FILLS = ['H-TAKEFILLS', 'S-EXIFPRM'], said = {};
  for (const take of ['auto', 'stand-in']) {
    const card = new SdCard(), tag = `${MODEL} --take ${take}`;
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, take },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    const run = (inp) => { pl.run_input(inp); if (pl.error) throw pl.error; };
    const listed = () => pl.stand_ins_in_use().filter((n) => REC_STAND_INS.includes(n));
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, rec = s.storage.rec, native = !!s.camapp?.take?.still;
      ok(native === (take === 'auto'), `${tag}: TAKE's still states native: ${native}`);
      // (H-STBPROP's fill runs at the play bring-up on the native route)
      const early = listed().filter((n) => !['H-EXIFINIT', 'H-STBPROP'].includes(n));
      ok(!early.length && rec.pictures === 0 && pictureSource(pl.stand_ins_in_use()) === '', `${tag}: before the picture none of the recorder's is listed and no sentence is said: ${early.join(' ')}`);
      let allocs = 0;
      const call0 = lab.call;
      lab.call = function (fn, ...a) { if (fn === rec.shot.alloc) allocs += 1; return call0.call(this, fn, ...a); };
      try {
        for (const inp of [{ type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' },
          { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }, { type: 'token', token: 'WAIT:300' }]) run(inp);
      } finally { lab.call = call0; }
      const used = listed(), text = said[take] = pictureSource(pl.stand_ins_in_use());
      ok(rec.pictures === 1 && ALWAYS.every((n) => used.includes(n)), `${tag}: one picture (${rec.pictures}), the recorder's stand-ins that ran listed: ${used.join(' ')}`);
      ok(FILLS.every((n) => used.includes(n) === !native) && rec.take_fill_runs === (native ? 0 : 1) && rec.exif_params === (native ? 0 : 1),
        `${tag}: H-TAKEFILLS and S-EXIFPRM ${native ? 'not ' : ''}listed, their runs ${rec.take_fill_runs} and ${rec.exif_params}`);
      ok(rec.precon_init === !native && used.includes('H-RECPRECON') === !native, `${tag}: H-RECPRECON ${native ? 'neither runs nor is' : 'runs and is'} listed (${rec.precon_init}): ${used.join(' ')}`);
      // (camapp 3 runs neither on either route; both run and are listed under camapp 1: test_shotalloc.mjs)
      ok(allocs === 0 && !used.includes('H-SHOTALLOC') && !rec.imgpro_init && !used.includes('H-RECIMGPRO'),
        `${tag}: H-SHOTALLOC and H-RECIMGPRO neither run under camapp 3 nor are listed (the lab's calls of the allocation ${allocs}, ${rec.imgpro_init}): ${used.join(' ')}`);
      ok(native ? /TAKE_MAIN filled it/.test(text) && !/EXIFPRM|TAKEFILLS/.test(text) : /H-TAKEFILLS/.test(text) && !/TAKE_MAIN/.test(text), `${tag}: the picture's sentence: ${text}`);
      if (native) {
        pl.close_session(); pl.open_session();
        ok(pl.session.storage.rec.pictures === 0 && pictureSource(pl.stand_ins_in_use()) === text, `${tag}: after a power cycle the card's picture keeps its sentence`);
      }
    } catch (e) {
      ok(false, `${tag}: the session stopped: ${String(e?.message ?? e).slice(0, 500)}`);
    } finally { try { pl.close_session(); } catch { /* closed */ } }
  }
  ok(said.auto && said['stand-in'] && said.auto !== said['stand-in'], 'control: the two routes\' sentences differ');
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !['--units', '--session', '--routes'].some((x) => process.argv.includes(x));
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--units')) say('what a picture is, units', await sourcesUnits());
  if (process.argv.includes('--routes')) say(`what a picture is, by TAKE's route (${process.env.OM_EMU_MODEL ?? 'E143'})`, await sourcesRoutes());
  if (process.argv.includes('--session')) say(`what a picture is, a session's shots (${process.env.OM_EMU_MODEL ?? 'E143'})`, await sourcesSession());
  process.exit(fail ? 1 : 0);
}
