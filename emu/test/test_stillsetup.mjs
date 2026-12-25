// E147's still set-up (docs/hle-gaps/4.3.md 4.3.12): the image library's create takes the constructor the shot record's
// picture mode selects, which the creative dial sets, as on the camera, and at COLOR, MONO and ART runs the create's
// second-step stub that Caduceus for OM-3 hooks (.hook_su), past rec_ImgPro_CreateParam's extension, whose two
// buffers MM allocates natively once S-RECREQ gives the still's Command 16.
//   stillSetupSession   (E147) one session, a shot at each creative-dial position (STILL_PATH.E147.dial,
//                       test/test_storage.mjs): the request's format word and flags at the stage-table fill, the
//                       constructor taken (once) and the other not, the second step's stub and the extension's apply
//                       once where the constructor for bit 19 or byte +8 1 is taken and never elsewhere, MM's retry
//                       sleep never, and each shot's file written; control: the per-shot EXIF fill once per shot
//   caduceusSetupSession (E147; needs OM_CADUCEUS, a caduceus-om3 checkout, else not run and not counted) the release
//                       releases/$OM_CADUCEUS_RELEASE (v0.29 by default) as --patch with its LOOKS.BIN on a card the
//                       firmware formatted, FILM 3 selected as test/test_looks.mjs selects it, S2 at the creative
//                       dial's start (COLOR) through the supported scripting API (host/session.mjs): a logging trace
//                       over the S2 press counts the .hook_su site (the stub, whose instruction the release replaced:
//                       it differs from the stock image's) once and the stock set-up it calls once; the picture is a
//                       JPEG refs/jpeg.mjs decodes, with 'FILM 3 <its name>' in its ImageDescription; no poke and no
//                       harness input. What their set-up code does there (their firmware/src/xblock.s, D): the same
//                       trace counts their work-list hook's site once, their set-up entry (the code block's, read
//                       from their heap block at run time) once after the stock set-up, and the stock texture builder
//                       never: the shipped film has no Grain (LOOKS.BIN record +51, none of v0.29's or v0.29.1's has).
//                       Then a second session whose card holds the release's LOOKS.BIN with FILM 3's Grain set to Med
//                       by the test (test_lookcode.mjs looksWith), the same keys and S2 with a breakpoint at the
//                       texture builder: the press stops there, after the work-list site and before the set-up (their
//                       source asks for the texture when the work list is built), called from their code block with
//                       the still's resource manager (S+10280) and the key block the stock set-up makes for Grainy
//                       Film (the still parameters' +40 u16 and +44, the stock helper's answer for them, +55, 0), the
//                       job's key 11 and no texture at job+8324 yet. Let go (the session reads the whole NAND from
//                       the .BIN, nand 'bin'), the build runs the pipeline block's texture program (S-PIPETEX) and the
//                       imgpro unit's band copies, the object is made ready, the stock set-up runs and S2's
//                       picture is FILM 3's (docs/hle-gaps/4.3.md 4.3.49; until then the session stopped at the
//                       pipeline unit's first write, the page 0x9c201000). No Caduceus byte is in this file
//   grainyFilmSession   (E143, E146 and E147; the .BIN in fw/ or $OM_FW_DIR) stock Grainy Film at S2: on E147 the
//                       creative dial at ART; the picture mode (setting 38017) set to Grainy Film, 104, by the
//                       firmware's settings write (a call), S2: the stock set-up asks the texture builder once, the
//                       build issues its 4 column requests and its 2 band copies, the object is made ready (never the
//                       failed build's path) and freed after the shot, the picture is written, S-PIPETEX is in
//                       use and S-PROCOPY is not (the texture lies in REC's work pool, on the bus's memory: the
//                       copies move their bytes); control: the start's picture mode written back (E147's ART: Pop Art,
//                       100), the next shot never calls the builder. Once with the whole NAND from the .BIN and once
//                       with the extract, which keeps the resource 0x8001 the build reads (src/fw/nand.mjs
//                       KEPT_RESOURCES)
//   grainyDetentSession (E143, E146 and E147, the extract) Grainy Film by the camera's own controls: E143 and E146 OK
//                       and the main dial on the Super Control Panel's Picture Mode cell, E147 the sub dial at ART;
//                       the shot writes its picture with the texture built
//   grainAfterShotSession (E143; the .BIN) Grainy Film after a normal shot of the session, chosen by keys: the first
//                       shot runs REC's pool decision (MM's mode 2); OK opens the Super Control Panel on its Picture
//                       Mode cell and the main dial goes to Grainy Film, each detent's settings callback running the
//                       decision, which sets mode 1 at the first art filter; the Grainy Film shot then builds its
//                       texture and writes the session's second picture (with the .BIN and with the extract). Control:
//                       the raw settings write runs no decision, and the shot ends in the error that names MM's retried
//                       request (4.3.54, 4.3.66)
//   mmRetryForms      (the main blocks of E143, E146 and E147; with --grain-after) the rule's mode word and retry sleep
//   node emu/test/test_stillsetup.mjs [--session] [--grain] [--grain-detent] [--grain-after] [--caduceus]
//                       (OM_EMU_MODEL=E147; --grain and --grain-detent also E143 and E146; --grain-after E143 only)
//
// E147 facts used (D, the stock block; run-time = notation + 0x10021020): the second step's stub 0x50496710 (`call
// 0x504987bb`, the still set-up), the extension's apply 0x50530805, MM's retry sleep in its allocation 0x50521e52
// (`call 0x5002c6e5` after a bank found no block), the per-shot EXIF fill 0x50436558; the work-list builder's read of
// the job's key 0x50497d71 (the 8 bytes their work-list hook replaces), the cached texture builder 0x504ac901 (a0 the
// resource manager, a1 a 6-byte key; the stock set-up calls it at 0x504989d5 for Grainy Film; a miss builds through
// 0x504ae099, whose request reaches the unit's register writer 0x50482e53) and the helper 0x504967db that gives the
// key's fourth byte
import fs from 'node:fs';
import path from 'node:path';
import { STILL_PATH } from './test_storage.mjs';
import { readLooks } from './test_looks.mjs';
import { looksWith, theirBlock, theirLayout } from './test_lookcode.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const SU = 0x50496710, SETUP = 0x504987BB, APPLY = 0x50530805, MM_SLEEP = 0x50521E52, EXIF_FILL = 0x50436558, RT = 0x10021020;
const WL = 0x50497D71, TXGET = 0x504AC901, TXPF = 0x504967DB;
const BIT19 = 'the constructor for byte +8 1 or bit 19', STILL = 'the still constructor';
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;

export async function stillSetupSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E147') { ok(false, `test_stillsetup: the session needs OM_EMU_MODEL=E147, not ${MODEL}`); return t; }
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const P = STILL_PATH.E147, at = new Map(P.at.map(([what, a]) => [what, a]));
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  try {
    pl.open_session();
    const lab = pl.session.lab, runs = new Map(), requests = [];
    const watch = { [BIT19]: at.get(BIT19), [STILL]: at.get(STILL), su: SU, apply: APPLY, sleep: MM_SLEEP, fill: EXIF_FILL };
    for (const [k, a] of Object.entries(watch)) { runs.set(k, 0); lab.observe(a, () => runs.set(k, runs.get(k) + 1), 'obs-stillsetup'); }
    lab.observe(P.select, (l, r) => requests.push(l.sim.read((r.a0 >>> 0) + 4, P.size)), 'obs-stillsetup-select');
    const run = (inp) => { pl.run_input(inp); if (pl.error) throw pl.error; };
    run({ type: 'scene', change: { liveview: true } });
    for (const [pos, label, format, flags, ctor] of P.dial) {
      for (const k of runs.keys()) runs.set(k, 0);
      requests.length = 0;
      const images = pl.session.camapp.images.length;
      run({ type: 'switch', id: 'creative_dial', value: pos });
      for (const inp of [{ type: 'token', token: 'WAIT:800' }, { type: 'key', id: 's1', action: 'down' }, { type: 'token', token: 'WAIT:300' }, { type: 'key', id: 's2', action: 'down' },
        { type: 'token', token: 'WAIT:700' }, { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }, { type: 'token', token: 'WAIT:1500' }]) run(inp);
      const b = requests[0] ?? new Uint8Array(0), word = (o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
      const other = ctor === BIT19 ? STILL : BIT19, set = ctor === BIT19 ? 1 : 0, c = Object.fromEntries(runs);
      ok(requests.length === 1 && word(8) === format && word(12) === flags,
        `${label} (position ${pos}): the stage-table fill once (${requests.length}), the request's format word ${h8(word(8))} and flags ${h8(word(12))}, want ${h8(format)} and ${h8(flags)}`);
      ok(c[ctor] === 1 && c[other] === 0 && c.su === set && c.apply === set && c.sleep === 0 && c.fill === 1,
        `${label} (position ${pos}): ${ctor} once, ${other} never, the second step's stub and the extension's apply ${set ? 'once' : 'never'}, MM's retry never, the per-shot EXIF fill (control) once: ${JSON.stringify(c)}`);
      const img = pl.session.camapp.images[images];
      ok(pl.session.camapp.images.length === images + 1 && img?.file?.size > 0, `${label} (position ${pos}): S2 wrote its picture's file: ${JSON.stringify(img?.file)}`);
    }
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.message ?? e).slice(0, 600)}`);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  return t;
}

export async function caduceusSetupSession() {
  const t = tester(), { ok } = t;
  const root = process.env.OM_CADUCEUS;
  if (!root) return Object.assign(t, { notRun: 'OM_CADUCEUS is not set (a caduceus-om3 checkout)' });
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E147') { ok(false, `test_stillsetup: the session needs OM_EMU_MODEL=E147, not ${MODEL}`); return t; }
  const rel = process.env.OM_CADUCEUS_RELEASE || 'v0.29';
  t.release = rel;
  const R = path.join(root, 'releases', rel), patchFile = path.join(R, 'patch.json'), looksFile = path.join(R, 'LOOKS.BIN');
  if (!fs.existsSync(patchFile) || !fs.existsSync(looksFile)) { ok(false, `test_stillsetup: ${R} has no patch.json and LOOKS.BIN`); return t; }
  const looks = readLooks(fs.readFileSync(looksFile));
  const { loadImage } = await import('../checks/lib/env.mjs');
  const stock = loadImage().subarray(SU - 0x50000000, SU - 0x50000000 + 5);
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-stillsetup-' + process.pid);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const T = (...p) => path.join(tmp, ...p);
  const { spawnSync } = await import('node:child_process');
  const nc = spawnSync(process.execPath, [path.join(EMU, 'bin/card.mjs'), 'new', T('card.omsd'), '--model', 'E147'], { encoding: 'utf8', timeout: 120000 });
  ok(nc.status === 0, `card.mjs new: rc ${nc.status} ${nc.stderr.slice(0, 300)}`);
  const { openSession } = await import('../host/session.mjs');
  const said = [];
  // their heap block's layout and their code block's entries, from their source at the release's tag (else the tree's)
  const their = (file) => { const g = spawnSync('git', ['-C', root, 'show', `${rel}:${file}`], { encoding: 'utf8', maxBuffer: 1 << 26 }); return g.status === 0 ? g.stdout : fs.readFileSync(path.join(root, file), 'utf8'); };
  let Y, B;
  try { Y = theirLayout(their('firmware/src/editor.ld')); B = theirBlock(their('firmware/src/xblock.s')); } catch (e) { ok(false, e.message); return t; }
  const le = (hex, off, n) => parseInt((hex.slice(2 * off, 2 * off + 2 * n).match(/../g) ?? ['0']).reverse().join(''), 16) >>> 0;
  const KEYS = ['ok ok right right right right', 'ok', 'ok ok right', 'ok', 'ok ok right', 'ok'], SHOT = 's1:down s2:down wait:300 s2:up s1:up wait:5000'.split(' ');
  const s = await openSession({ model: 'E147', patch: [patchFile], card: T('card.omsd'), cardPut: [`OM3MOD/LOOKS.BIN=${looksFile}`], nvram: T('nv.json'), out: T('out'), say: (l) => said.push(l) });
  try {
    let failed = null;
    const st = (tok) => { if (failed) return {}; const r = s.step(tok); if (!r.ok) { failed = `${tok}: ${r.error}`; ok(false, `step ${r.step} ${failed}`); } return r; };
    const run = (text) => text.split(' ').forEach(st);
    run('wait:1500');
    const site = st(`read:${h8(SU + RT)}:5`).hex ?? '', was = [...stock].map((x) => x.toString(16).padStart(2, '0')).join('');
    ok(site.length === 10 && site !== was, `the .hook_su site ${h8(SU)} holds the release's instruction, not the stock image's: ${site} (stock ${was})`);
    run('s1 wait:1200');
    for (const keys of KEYS) run(keys);
    const heap = (Y.POOL + le(st(`read:${h8(Y.STATE)}:2`).hex ?? '', 0, 2) - 1) >>> 0, entry = (le(st(`read:${h8(heap + Y.XPTR)}:4`).hex ?? '', 0, 4) + B.entries.xb_su) >>> 0;
    st(`trace:${[SU, SETUP, WL, TXGET, entry].map(h8).join(',')}`);
    const counts = {};
    for (const tok of SHOT) for (const [pc, n] of Object.entries(st(tok).hit_counts ?? {})) counts[pc] = (counts[pc] ?? 0) + n;
    st('trace:off');
    ok(counts[h8(SU)] === 1 && counts[h8(SETUP)] === 1, `S2 at COLOR runs the .hook_su site ${h8(SU)} once and the stock set-up ${h8(SETUP)} once: ${JSON.stringify(counts)}`);
    ok(looks.films[2].record[51] === 0 && counts[h8(WL)] === 1 && counts[h8(entry)] === 1 && counts[h8(TXGET)] === undefined,
      `a film without Grain (FILM 3's record +51 is ${looks.films[2].record[51]}): their work-list site ${h8(WL)} once, their set-up entry ${h8(entry)} once, the stock texture builder ${h8(TXGET)} never: ${JSON.stringify(counts)}`);
    const want3 = `FILM 3 ${looks.films[2].name}`;
    const ex = st('exif:DCIM/100OMSYS/*.JPG').exif?.ImageDescription ?? '';
    ok(ex.includes(want3), `S2 on FILM 3: ImageDescription ${JSON.stringify(ex)}, want ${JSON.stringify(want3)}`);
    st(`card-get:DCIM/100OMSYS/*.JPG=${T('shot.jpg')}`);
    const { decodeJpeg } = await import('../refs/jpeg.mjs');
    let dec = null;
    try { const j = fs.readFileSync(T('shot.jpg')); dec = decodeJpeg(j); dec = { width: dec.width, height: dec.height, eoi: j[j.length - 2] === 0xff && j[j.length - 1] === 0xd9 }; } catch (e) { dec = { error: e.message }; }
    ok(dec?.width > 0 && dec.height > 0 && dec.eoi, `the picture is a JPEG refs/jpeg.mjs decodes, ending with EOI: ${JSON.stringify(dec)}`);
  } finally {
    const sum = s.close();
    ok(sum.pokes.length === 0 && sum.harness_inputs.length === 0 && (sum.patch_audit?.hooks ?? []).length === 0,
      `no poke, no harness input, no lab hook on patched bytes: ${JSON.stringify({ pokes: sum.pokes, harness: sum.harness_inputs, audit: sum.patch_audit })}`);
    ok(said.some((l) => /patched firmware: \d+ patches/.test(l)), `the release taken as --patch: ${said[0]}`);
  }
  // the same film with Grain: the release's LOOKS.BIN with FILM 3's record +51 set to 2 (Med) by the test
  try {
    fs.writeFileSync(T('LOOKS-grain.BIN'), looksWith(fs.readFileSync(looksFile), [[2, 51, 2]]));
    const nc2 = spawnSync(process.execPath, [path.join(EMU, 'bin/card.mjs'), 'new', T('card2.omsd'), '--model', 'E147'], { encoding: 'utf8', timeout: 120000 });
    ok(nc2.status === 0, `card.mjs new: rc ${nc2.status} ${nc2.stderr.slice(0, 300)}`);
    const recs = [], at = {};
    // at the builder's stop: its key block, the still's parameters, the job, the helper's answer, then let it go
    const plan = [
      (r) => { Object.assign(at, Object.fromEntries(Object.entries(r.stopped.regs).map(([k, v]) => [k, Number(v) >>> 0])), { pc: r.stopped.pc }); return `read:${h8(at.a1)}:6`; },
      () => { at.block = recs.at(-1).hex; return `read:${h8(at.a3 + 40)}:16`; },                    // a3 = S + 4, the still's parameters (their xb_tex)
      () => { at.params = recs.at(-1).hex; return `read:${h8(at.a2 + 10276)}:8`; },                 // a2 = S
      () => { at.job = le(recs.at(-1).hex, 0, 4); at.res = le(recs.at(-1).hex, 4, 4); return `read:${h8(at.job + 5352)}:4`; },
      () => { at.key = le(recs.at(-1).hex, 0, 4); return `read:${h8(at.job + 8324)}:4`; },
      () => { at.texture = le(recs.at(-1).hex, 0, 4); return `call:${h8(TXPF)}:d0=${le(at.params, 0, 2)},d1=${le(at.params, 15, 1)}`; },
      () => { at.helper = Number(recs.at(-1).regs?.d0) & 0xff; return 'break:off'; },
      () => 'resume'];
    const g = await openSession({ model: 'E147', nand: 'bin', patch: [patchFile], card: T('card2.omsd'), cardPut: [`OM3MOD/LOOKS.BIN=${T('LOOKS-grain.BIN')}`], nvram: T('nv2.json'), out: T('out2'), say: () => {},
      onRecord: (r) => recs.push(r), atStop: () => (plan.length ? plan.shift()(recs.at(-1)) : null) });
    try {
      let failed = null;
      const st = (tok) => { if (failed) return {}; const r = g.step(tok); if (!r.ok) { failed = `${tok}: ${r.error}`; ok(false, `the film with Grain: step ${r.step} ${failed}`); } return r; };
      'wait:1500 s1 wait:1200'.split(' ').forEach(st);
      for (const keys of KEYS) keys.split(' ').forEach(st);
      const heap = (Y.POOL + le(st(`read:${h8(Y.STATE)}:2`).hex ?? '', 0, 2) - 1) >>> 0, code = le(st(`read:${h8(heap + Y.XPTR)}:4`).hex ?? '', 0, 4);
      ok(parseInt(st(`read:${h8(heap + 32 + 53)}:1`).hex ?? '0', 16) === 2, 'the film with Grain: COLOR 1\'s slot holds Grain 2 after FILM 3 is picked');
      st(`trace:${[SU, SETUP, WL, TEX_READY, TEX_FAILED].map(h8).join(',')}`);
      st(`break:${h8(TXGET)}`);
      // the shot: the press that reaches the builder ends in the resume's record, where the session stops
      let last = null;
      const n0 = recs.length;
      let resumed = null;
      for (const tok of SHOT) { if (failed) break; last = g.step(tok); if (last.resumed) resumed = last; if (!last.ok) break; }
      const before = {};
      for (const r of recs.slice(n0)) { for (const [pc, n] of Object.entries(r.hit_counts ?? {})) before[pc] = (before[pc] ?? 0) + n; if (r.stopped) break; }
      ok(at.pc === h8(TXGET) && before[h8(WL)] === 1 && before[h8(SU)] === undefined && before[h8(SETUP)] === undefined,
        `the film with Grain: S2 reaches the stock texture builder ${h8(TXGET)} after their work-list site and before the set-up: stopped at ${at.pc}, ${JSON.stringify(before)}`);
      const want = [le(at.params ?? '', 0, 2) & 0xff, le(at.params ?? '', 1, 1), le(at.params ?? '', 4, 1), at.helper, le(at.params ?? '', 15, 1), 0].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('');
      ok(at.a0 === at.res && at.res !== 0 && at.block === want && at.mdr >= code && at.mdr < code + 0x10000,
        `the film with Grain: the builder is called from their code block (return ${h8(at.mdr ?? 0)}, the block at ${h8(code)}) with the still's resource manager ${h8(at.res ?? 0)} (a0 ${h8(at.a0 ?? 0)}) and Grainy Film's key block ${want} (${at.block})`);
      ok(at.key === 11 && at.texture === 0, `the film with Grain: the job is COLOR's (key ${at.key}) and holds no texture yet (job+8324 ${h8(at.texture ?? 1)})`);
      // let go (the whole NAND from the .BIN: the build reads the resource 0x8001, docs/hle-gaps/4.3.md 4.3.49): the build
      // runs the pipeline block's texture program (S-PIPETEX) and the imgpro unit's band copies, the object
      // is made ready and S2 finishes with the film's picture
      const after = {};
      for (const r of recs.slice(n0)) for (const [pc, n] of Object.entries(r.hit_counts ?? {})) after[pc] = (after[pc] ?? 0) + n;
      ok(resumed && last?.ok && after[h8(TEX_READY)] === 1 && after[h8(TEX_FAILED)] === undefined && after[h8(SETUP)] === 1,
        `the film with Grain: let go, the build succeeds (the object made ready once, the failed build's path never) and the stock set-up runs: ${JSON.stringify(resumed?.resumed)} ${JSON.stringify(after)} ${String(last?.error ?? '').split('\n').filter((l) => /imgpipe|imgpro|stopped at|S-RESNAND/.test(l)).join(' | ').slice(0, 300)}`);
      const exg = st('exif:DCIM/100OMSYS/*.JPG').exif?.ImageDescription ?? '';
      ok(exg.includes(`FILM 3 ${looks.films[2].name}`), `the film with Grain: S2's picture is FILM 3's: ImageDescription ${JSON.stringify(exg)}`);
    } finally {
      const sum = g.close();
      ok(sum.pokes.length === 0 && sum.harness_inputs.length === 0, `the film with Grain: no poke and no harness input: ${JSON.stringify({ pokes: sum.pokes, harness: sum.harness_inputs })}`);
      ok(sum.stand_ins.includes('S-PIPETEX') && !sum.stand_ins.includes('S-PROCOPY'), `the film with Grain: the texture program in use, and the copies move their bytes: ${JSON.stringify(sum.stand_ins.filter((l) => /PIPE|PRO/.test(l)))}`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return t;
}

// Stock Grainy Film at S2 on E147, E143 and E146 (docs/hle-gaps/4.3.md 4.3.49): E147's creative dial at ART, the
// picture mode set to Grainy Film through the firmware's own settings write (a call the summary lists), S2; the stock
// set-up asks the cached texture builder for its texture, whose build runs the pipeline block's texture program
// (S-PIPETEX) a column at a time and copies the first band down the texture with the imgpro unit, and the
// picture is written. The build reads the resource 0x8001, a large-data record of 2359296 bytes: once from the whole
// NAND of the .BIN (openSession's nand 'bin'), once from the extract, which keeps it by its id (4.8.md 4.8.43).
// Control: with the start's picture mode written back (E147's ART: Pop Art, 100) the next shot never calls the builder.
// Each body's points (D, read on each): the stock set-up, its call of the cached texture builder and the return there,
// the builder, its build, the build's request issue (one a column) and its band copy calls; the builder after the
// build: its object's state byte (E147 +114, E143 +98) set 2 (ready), or on a failed build the release and a null
// answer; the release's last free, which sets the state 0. E147 sets the art filter at the creative dial's ART, E143
// takes setting 38017 as the picture mode as it is (TAKE's fill reads 40209 only where 38017 gives 6); E146 as E143,
// its points found by E147's code form (117 or more of the 128 bytes around each the same; issue and copy at E147's
// distances from the build, D)
const GRAIN = {
  E147: { setup: 0x504987BB, back: 0x504989DC, builder: 0x504AC901, build: 0x504AE099, issue: 0x504AE332, copy: 0x504AE3B5, ready: 0x504AC9E4, failed: 0x504AC9D7, freed: 0x504AD39B, dial: 3 },
  E143: { setup: 0x504970DD, back: 0x504972FE, builder: 0x504AAC40, build: 0x504AC38E, issue: 0x504AC602, copy: 0x504AC666, ready: 0x504AAD23, failed: 0x504AAD16, freed: 0x504AB6DA, dial: null },
  E146: { setup: 0x50489C49, back: 0x50489E6A, builder: 0x5049E02A, build: 0x5049F7C2, issue: 0x5049FA5B, copy: 0x5049FADE, ready: 0x5049E10D, failed: 0x5049E100, freed: 0x5049EAC4, dial: null },
};
// E147's caduceusSetupSession: the builder's ready and failed paths
const TEX_READY = GRAIN.E147.ready, TEX_FAILED = GRAIN.E147.failed;
const POPART = 100, GRAINY = 104;
export async function grainyFilmSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const G = GRAIN[MODEL];
  if (!G) { ok(false, `test_stillsetup --grain: the session needs OM_EMU_MODEL=E143, E146 or E147, not ${MODEL}`); return t; }
  const { SETUP, TXGET, BUILD, BUILD_ISSUE, BUILD_COPY, SETUP_BACK, TEX_READY, TEX_FAILED, TEX_FREED } = { SETUP: G.setup, TXGET: G.builder, BUILD: G.build,
    BUILD_ISSUE: G.issue, BUILD_COPY: G.copy, SETUP_BACK: G.back, TEX_READY: G.ready, TEX_FAILED: G.failed, TEX_FREED: G.freed };
  const { A } = await import('../src/fw/model.mjs');
  // the settings read and write (E143 0x500417da and 0x5004188b, src/lab/rec.mjs and src/lab/camapp.mjs PROP_SET)
  const GET = A(0x500417DA), PUT = A(0x5004188B);
  const { openSession } = await import('../host/session.mjs');
  const SHOT = 's1:down wait:300 s2:down wait:300 s2:up s1:up wait:5000'.split(' ');
  const watch = [SETUP, TXGET, BUILD, BUILD_ISSUE, BUILD_COPY, SETUP_BACK, TEX_READY, TEX_FAILED, TEX_FREED].map(h8);
  const shoot = (s, st) => {
    st(`trace:${watch.join(',')}`);
    const counts = {};
    for (const tok of SHOT) for (const [pc, n] of Object.entries(st(tok).hit_counts ?? {})) counts[pc] = (counts[pc] ?? 0) + n;
    st('trace:off');
    return counts;
  };
  const c = (counts, a) => counts[h8(a)] ?? 0;
  const mode = (st) => Number(st(`call:${h8(GET)}:d0=38017,d1=0,a0=0`).regs?.d0 ?? -1) & 0xff;
  for (const nand of ['bin', 'extract']) {
    const s = await openSession({ model: MODEL, nand, say: () => {} });
    let failed = null;
    const st = (tok) => { if (failed) return {}; const r = s.step(tok); if (!r.ok) failed = { tok, error: String(r.error) }; return r; };
    try {
      ['wait:1500', ...(G.dial === null ? [] : [`switch:creative_dial=${G.dial}`, 'wait:800'])].forEach(st);
      const m0 = mode(st);
      st(`call:${h8(PUT)}:d0=38017,d1=0,a0=0,a1=${GRAINY}`);
      const m1 = mode(st);
      ok(m1 === GRAINY, `the settings write gave the art filter Grainy Film: setting 38017 reads ${m1}, want ${GRAINY}`);
      const c1 = shoot(s, st);
      ok(!failed && c(c1, SETUP) === 1 && c(c1, TXGET) === 1 && c(c1, BUILD) === 1 && c(c1, SETUP_BACK) === 1,
        `Grainy Film: the stock set-up asks the texture builder once, it builds once and comes back to the set-up: ${JSON.stringify(c1)} ${failed ? JSON.stringify(failed).slice(0, 600) : ''}`);
      ok(c(c1, BUILD_ISSUE) === 4 && c(c1, BUILD_COPY) === 2,
        `Grainy Film: the build's requests, one a 1536-pixel column of the 5184-pixel texture, 4, and its band copies down its 3888 rows, 2: ${c(c1, BUILD_ISSUE)}, ${c(c1, BUILD_COPY)}`);
      ok(c(c1, TEX_READY) === 1 && c(c1, TEX_FAILED) === 0 && c(c1, TEX_FREED) === 1,
        `Grainy Film: the build succeeds (the object made ready once, the failed build's release never) and the object is freed once after the shot: ${c(c1, TEX_READY)}, ${c(c1, TEX_FAILED)}, ${c(c1, TEX_FREED)}`);
      const ex = st('exif:DCIM/100OMSYS/*.JPG');
      ok(ex.ok && /OM-[13]/.test(ex.exif?.Model ?? ''), `Grainy Film: S2 wrote its picture: ${JSON.stringify(ex.exif?.Model)} ${failed ? JSON.stringify(failed).slice(0, 300) : ''}`);
      // the control, after (E143: a Grainy Film shot after another shot, the mode written raw, stalls in MM's allocation,
      // docs/hle-gaps/4.3.md 4.3.54, 4.3.66): the picture mode the start had, the builder never called
      st(`call:${h8(PUT)}:d0=38017,d1=0,a0=0,a1=${m0}`);
      const m2 = mode(st), c2 = shoot(s, st);
      ok(!failed && m2 === m0 && (G.dial === null ? m0 !== GRAINY : m0 === POPART) && c(c2, TXGET) === 0 && c(c2, BUILD) === 0,
        `${G.dial === null ? 'the start\'s picture mode' : 'ART at its own art filter'} again (setting 38017 ${m2}, the start's ${m0}${G.dial === null ? '' : `, want Pop Art ${POPART}`}): the texture builder never: ${JSON.stringify(c2)} ${failed ? JSON.stringify(failed).slice(0, 300) : ''}`);
    } finally {
      const sum = s.close();
      ok(['S-PIPETEX', 'A-IMGPIPE-1', 'A-IMGPRO-1'].every((l) => sum.stand_ins.includes(l)) && !sum.stand_ins.includes('S-PROCOPY'), `Grainy Film: the stand-ins in use name the texture program, and the copies move their bytes: ${JSON.stringify(sum.stand_ins.filter((l) => /PIPE|PRO/.test(l)))}`);
      ok(sum.pokes.length === 0 && sum.harness_inputs.length === 0, `no poke and no harness input (the settings write is a call): ${JSON.stringify({ pokes: sum.pokes, harness: sum.harness_inputs })}`);
    }
  }
  return t;
}

// Grainy Film by the camera's own controls with the NAND extract every host keeps (docs/hle-gaps/4.8.md 4.8.43): on
// E143 and E146 OK opens the Super Control Panel on its Picture Mode cell and the main dial steps it, on E147 the sub
// dial steps the art filters with the creative dial at ART (X; -1 from its Pop Art, +1 goes to the list's other end);
// S1 back to the shooting screen and the shot, whose texture build reads the resource 0x8001: until the extract kept
// it, the session stopped there
const DETENT = { E143: { open: ['ok'], turn: 'main_dial:+1' }, E146: { open: ['ok'], turn: 'main_dial:+1' }, E147: { open: ['switch:creative_dial=3', 'wait:800'], turn: 'sub_dial:-1' } };
export async function grainyDetentSession() {
  const t = tester(), { ok } = t;
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const G = GRAIN[MODEL], D = DETENT[MODEL];
  if (!D) { ok(false, `test_stillsetup --grain-detent: the session needs OM_EMU_MODEL=E143, E146 or E147, not ${MODEL}`); return t; }
  const { openSession } = await import('../host/session.mjs');
  const GET = A(0x500417DA), s = await openSession({ model: MODEL, say: () => {} });
  let failed = null;
  const st = (tok) => { if (failed) return {}; const r = s.step(tok); if (!r.ok) failed = { tok, error: String(r.error) }; return r; };
  const mode = () => Number(st(`call:${h8(GET)}:d0=38017,d1=0,a0=0`).regs?.d0 ?? -1) & 0xff;
  try {
    ['wait:1500', ...D.open].forEach(st);
    const went = [];
    while (!failed && went.length < MAX_DETENTS && went.at(-1) !== GRAINY) { st(D.turn); went.push(mode()); }
    ok(!failed && went.at(-1) === GRAINY, `the controls reach Grainy Film: ${JSON.stringify(went)} ${failed ? JSON.stringify(failed).slice(0, 300) : ''}`);
    const back = st('s1');
    ok(/CA_REQ/.test(back.gui ?? ''), `S1 back to the shooting screen: ${back.gui}`);
    st(`trace:${[G.build, G.ready, G.failed].map(h8).join(',')}`);
    const n = {};
    for (const tok of 's1:down wait:300 s2:down wait:300 s2:up s1:up wait:5000'.split(' ')) for (const [pc, k] of Object.entries(st(tok).hit_counts ?? {})) n[pc] = (n[pc] ?? 0) + k;
    st('trace:off');
    const jpgs = (st('card-ls').card ?? []).filter((e) => /^DCIM\/100OMSYS\/.*\.JPG$/i.test(e.path));
    ok(!failed && n[h8(G.build)] === 1 && n[h8(G.ready)] === 1 && !n[h8(G.failed)] && jpgs.length === 1,
      `the shot builds the texture once, makes it ready and writes its picture: ${JSON.stringify(n)} ${JSON.stringify(jpgs.map((e) => e.path))} ${failed ? JSON.stringify(failed).slice(0, 400) : ''}`);
  } finally {
    const sum = s.close();
    ok(sum.pokes.length === 0 && sum.harness_inputs.length === 0 && sum.calls.every((x) => x.fn === h8(GET)), `no poke, no harness input and no call but the settings read: ${JSON.stringify({ pokes: sum.pokes, harness: sum.harness_inputs, calls: sum.calls.length })}`);
  }
  return t;
}

// Grainy Film after another shot of the session (docs/hle-gaps/4.3.md 4.3.54; E143): MM's still pools are two, picked
// by MM's mode word, which REC's decision sets from the settings at REC's first use (the session's first shot) and
// again only where the firmware's own setting-change routes call it (D, the callers of the decision's wrapper). A
// picture mode of 100 or more (the art filters) gives mode 1, the pool of 4096 blocks of 0x2ff80 bytes; the start's
// picture mode (2) gives mode 2, the pool of 4096 blocks of 0x11f80. The test's settings write is no such route, so a
// Grainy Film shot after a normal one asks the mode-2 pool for the art pipeline's 0x0f000000 bytes, then for the
// development's 0x0fff6000, which no longer fit: MM's allocation retries every ms of lab time and REC_IMAGE never
// replies. The camera's own change does run it (4.3.66): the Super Control Panel's Picture Mode cell writes item 111,
// whose callback 0x5041382f calls the decision's wrapper at 0x5041384e. The session: a normal shot (the decision once,
// mode 2), OK, the main dial a detent at a time until 38017 reads Grainy Film (mode 2 below the art filters, 1 from the
// first one on), S1 back to the shooting screen, and the Grainy Film shot runs as the first-shot case of
// grainyFilmSession does, its picture the session's second. Control: the raw settings write in place of the keys, no
// decision, and the second shot fails with the error naming the request (src/lab/rec.mjs mmRetry)
// E143's points (D): the decision's wrapper 0x5054afa8 (`call 0x5054b242; ret`; its callers 0x5041384e, 0x50447c8d
// via 0x504590bd, 0x5054b041 in REC's first-use init 0x5054b00d, 0x518bb83b, 0x518bba27, 0x518bbad7, 0x518bbc99),
// the mode setter 0x505357e3 (its compare of the mode word at +0x2f, `movhu (WORD),d0`: the word read from the
// image), MM's retry sleep 0x50535aef (`call 0x5002c6e5` after the pool had no room; E147's MM_SLEEP above)
const MM_MODE = { E143: { decide: 0x5054AFA8, setter: 0x505357E3, sleep: 0x50535AEF, changed: 0x5041384E } };
// the main dial's detents from the start's Natural (2) to Grainy Film (X: 3, 4, 5, 6, 10, 9, 100, 100, 101, 102, 102,
// 103, 104, a filter's variants a detent each); more than MAX_DETENTS is a failure
const MAX_DETENTS = 20;
export async function grainAfterShotSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const G = GRAIN[MODEL], M = MM_MODE[MODEL];
  if (!G || !M) { ok(false, `test_stillsetup --grain-after: the session needs OM_EMU_MODEL=E143, not ${MODEL}`); return t; }
  const { A } = await import('../src/fw/model.mjs');
  const GET = A(0x500417DA), PUT = A(0x5004188B);
  const { openSession } = await import('../host/session.mjs');
  const SHOT = 's1:down wait:300 s2:down wait:300 s2:up s1:up wait:5000'.split(' ');
  const watch = [G.setup, G.builder, G.build, G.issue, G.copy, G.back, G.ready, G.failed, G.freed, M.decide, M.setter, M.sleep, M.changed].map(h8);
  const c = (counts, a) => counts[h8(a)] ?? 0;
  for (const [keys, nand] of [[true, 'bin'], [true, 'extract'], [false, 'extract']]) {
    const s = await openSession({ model: MODEL, nand, say: () => {} });
    const who = keys ? `Grainy Film by keys after a shot (${nand})` : 'control, the raw settings write';
    let failed = null;
    const st = (tok) => { if (failed) return {}; const r = s.step(tok); if (!r.ok) failed = { tok, error: String(r.error) }; return r; };
    const shoot = () => {
      st(`trace:${watch.join(',')}`);
      const counts = {};
      for (const tok of SHOT) for (const [pc, n] of Object.entries(st(tok).hit_counts ?? {})) counts[pc] = (counts[pc] ?? 0) + n;
      st('trace:off');
      return counts;
    };
    const mode = () => Number(st(`call:${h8(GET)}:d0=38017,d1=0,a0=0`).regs?.d0 ?? -1) & 0xff;
    try {
      st('wait:1500');
      // MM's mode word, by the rule: the setter's `movhu (WORD),d0` (fc ac WORD) at +0x2f
      const op = st(`read:${h8(M.setter + 0x2f)}:6`).hex ?? '';
      const word = op.startsWith('fcac') ? parseInt(op.slice(4).match(/../g).reverse().join(''), 16) : null;
      ok(word !== null, `${who}: the mode setter's compare at ${h8(M.setter + 0x2f)} is movhu (abs),d0: ${op}`);
      if (word === null) continue;
      const sel = () => { const h = st(`read:${h8(word)}:2`).hex ?? ''; return h.length === 4 ? parseInt(h.slice(2, 4) + h.slice(0, 2), 16) : -1; };
      const m0 = mode();
      const c1 = shoot();
      ok(!failed && m0 < 100 && c(c1, M.decide) === 1 && c(c1, M.setter) === 1 && sel() === 2 && c(c1, G.builder) === 0,
        `${who}: the first shot at the start's picture mode ${m0} runs REC's decision once (its first use), MM's mode ${sel()} (want 2), no texture: ${JSON.stringify(c1)} ${failed ? JSON.stringify(failed).slice(0, 300) : ''}`);
      if (keys) {
        const scp = st('ok');
        st(`trace:${[M.decide, M.changed].map(h8).join(',')}`);
        const went = [];
        while (!failed && went.length < MAX_DETENTS && went.at(-1)?.[0] !== GRAINY) {
          const n = st('main_dial:+1').hit_counts ?? {};
          went.push([mode(), sel(), c(n, M.decide), c(n, M.changed)]);
        }
        st('trace:off');
        ok(!failed && /DTL_SCP/.test(scp.gui ?? '') && went.at(-1)?.[0] === GRAINY, `${who}: OK opens the Super Control Panel (${scp.gui}) and the main dial reaches Grainy Film: ${JSON.stringify(went.map((x) => x[0]))} ${failed ? JSON.stringify(failed).slice(0, 300) : ''}`);
        ok(went.length > 1 && went.some(([m]) => m < 100) && went.every(([m, w, d, by]) => w === (m >= 100 ? 1 : 2) && d >= 1 && d === by),
          `${who}: each detent runs REC's decision, every time from the setting's callback (${h8(M.changed)}), MM's mode 2 below the art filters and 1 from 100 on; [38017, mode, decisions, from the callback]: ${JSON.stringify(went)}`);
        const back = st('s1');
        ok(/CA_REQ/.test(back.gui ?? ''), `${who}: S1 closes the panel to the shooting screen: ${back.gui}`);
      } else {
        st(`call:${h8(PUT)}:d0=38017,d1=0,a0=0,a1=${GRAINY}`);
        ok(mode() === GRAINY && sel() === 2, `${who}: the settings write gives Grainy Film (${mode()}) and leaves MM's mode at ${sel()} (2)`);
      }
      const c2 = shoot();
      if (keys) {
        ok(!failed && c(c2, G.setup) === 1 && c(c2, G.builder) === 1 && c(c2, G.build) === 1 && c(c2, G.back) === 1 && c(c2, G.issue) === 4 && c(c2, G.copy) === 2,
          `${who}: the set-up asks the builder once, the build's 4 requests and 2 copies, back in the set-up: ${JSON.stringify(c2)} ${failed ? JSON.stringify(failed).slice(0, 600) : ''}`);
        ok(c(c2, G.ready) === 1 && c(c2, G.failed) === 0 && c(c2, G.freed) === 1 && c(c2, M.sleep) === 0 && c(c2, M.decide) === 0,
          `${who}: the object made ready and freed once, MM never sleeps, no decision during the shot: ${JSON.stringify(c2)}`);
        const jpgs = (st('card-ls').card ?? []).filter((e) => /^DCIM\/100OMSYS\/.*\.JPG$/i.test(e.path));
        const ex = st('exif:DCIM/100OMSYS/*.JPG');
        ok(jpgs.length === 2 && ex.ok && /OM-1/.test(ex.exif?.Model ?? ''), `${who}: the session's two pictures are written: ${JSON.stringify(jpgs.map((e) => e.path))} ${JSON.stringify(ex.exif?.Model)}`);
      } else {
        ok(failed && c(c2, M.sleep) >= 100 && c(c2, G.back) === 1 && c(c2, G.freed) === 0 && sel() !== 1,
          `${who}: the Grainy Film shot after a normal one stalls in MM's allocation (its retry sleep ${c(c2, M.sleep)} times, want 100 or more) after the set-up, the texture never freed, the step failed: ${JSON.stringify(c2)} ${failed ? JSON.stringify(failed).slice(0, 300) : 'not failed'}`);
        ok(/S-RECREQ: MM's still allocation retries for REC_IMAGE/.test(failed?.error ?? '') && /0x0fff6000 bytes, 3647 blocks of 0x11f80, asked by 0x[0-9a-f]+ \(disasm 0x5054b094\)/.test(failed.error) && /has 676 of its 4096 free \(MM's mode 2\)/.test(failed.error) && !/event storm/.test(failed.error),
          `${who}: the error names the request MM retries, not the event storm: ${failed?.error.slice(0, 600)}`);
      }
    } finally {
      const sum = s.close();
      if (keys) {
        ok(sum.stand_ins.includes('S-PIPETEX') && !sum.stand_ins.includes('S-PROCOPY'), `${who}: the texture program in use, and the copies move their bytes: ${JSON.stringify(sum.stand_ins.filter((l) => /PIPE|PRO/.test(l)))}`);
        ok(sum.pokes.length === 0 && sum.harness_inputs.length === 0 && sum.calls.length > 0 && sum.calls.every((x) => x.fn === h8(GET)),
          `${who}: no poke and no harness input, and no call but the settings read: ${JSON.stringify({ pokes: sum.pokes, harness: sum.harness_inputs, calls: sum.calls })}`);
      }
    }
  }
  return t;
}

// MM's retry sleep and mode word by the rule (src/lab/rec.mjs mmRetry) in the main blocks of the bodies whose REC_IMAGE
// runs natively, and refused where a form differs
export async function mmRetryForms() {
  const t = tester(), { ok } = t;
  const { mmRetry } = await import('../src/lab/rec.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { REPO } = await import('../checks/lib/env.mjs');
  const want = { E143: [0xa31f8b8c, 0x50535aef], E146: [0xa31f908c, 0x50512ccf], E147: [0xa31f943c, 0x50521e53] };
  for (const [code, [mode, sleep]] of Object.entries(want)) {
    const img = new Uint8Array(fs.readFileSync(path.join(REPO, romPath(MODELS[code])))), R = mmRetry(img);
    ok(!R.skip && R.mode === mode && R.sleep === sleep, `${code}: MM's mode word and retry sleep ${JSON.stringify(R)}, want ${h8(mode)}, ${h8(sleep)}`);
    if (code !== 'E143') continue;
    // controls: the sleep's `clr d0` changed, the free count's offset in the take (`add 80,d0`) changed
    const noSleep = img.slice(); noSleep[sleep - 0x50000000 - 1] ^= 0xff;
    ok(/0 asks/.test(mmRetry(noSleep).skip ?? ''), `control: another form at the retry sleep is refused: ${JSON.stringify(mmRetry(noSleep))}`);
    const take = img.slice(); take[0x532e8e] ^= 0x04;
    ok(/another form/.test(mmRetry(take).skip ?? ''), `control: another free count in the pool's take is refused: ${JSON.stringify(mmRetry(take))}`);
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !['--session', '--caduceus', '--grain', '--grain-detent', '--grain-after'].some((x) => process.argv.includes(x));
  let fail = 0;
  if (all || process.argv.includes('--session')) {
    const s = await stillSetupSession();
    console.log(`E147's still set-up at each creative-dial position: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  if (all || process.argv.includes('--grain')) {
    const s = await grainyFilmSession();
    console.log(`${process.env.OM_EMU_MODEL ?? 'E143'}'s Grainy Film at S2: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  if (all || process.argv.includes('--grain-detent')) {
    const s = await grainyDetentSession();
    console.log(`${process.env.OM_EMU_MODEL ?? 'E143'}'s Grainy Film by its controls: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  if ((all && (process.env.OM_EMU_MODEL ?? 'E143') === 'E143') || process.argv.includes('--grain-after')) {
    const u = await mmRetryForms();
    console.log(`MM's retry sleep by the rule (E143, E146, E147): ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    fail += u.bad.length;
    const s = await grainAfterShotSession();
    console.log(`${process.env.OM_EMU_MODEL ?? 'E143'}'s Grainy Film after a shot: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  if (all || process.argv.includes('--caduceus')) {
    const s = await caduceusSetupSession();
    if (s.notRun) console.log(`E147's still set-up under Caduceus: not run (${s.notRun})`);
    else console.log(`E147's still set-up under Caduceus (${s.release}): ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  process.exit(fail ? 1 : 0);
}
