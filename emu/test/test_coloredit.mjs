// Playback's colour edits under control camapp 3 (docs/hle-gaps/4.8.md 4.8.42; the pipeline block's colour program,
// src/dev/imgpipe.mjs): JPEG Edit's Black & White, Sepia and Saturation from the playback wizard to the saved file, on
// the body of OM_EMU_MODEL (E143, E146, E147: the bodies whose board has the block).
//   colourEditSession  one picture of the test's own (H-TESTFRAME, 1616 x 1080: whole MCUs, which the play module's colour
//                 check asks for, 4.3.60), PLAY. Each edit starts at that picture: OK (the wizard), OK (JPEG Edit), DOWN to
//                 the item, OK (the preview: one colour run on the full-size copy, then its scale to the screen), for
//                 Saturation UP five times (a colour run a level, to +5), OK, OK where the page asks again: a new file.
//                 The file is read back from the card by the independent readers (refs/volume.mjs, refs/jpeg.mjs): the
//                 source's size, its luma the source's within the encoder's step (the control: the source upside down),
//                 its chroma the tone's one pair (128, 128; 117, 141) or, for Saturation, 1.5 times the source's distance
//                 from 128 (the control: the source's own chroma); the source's file and the files before it unchanged.
//                 The file's second picture, 1600 x 1064 (the scaled encode), has the edited picture's means.
//                 On E143 the requests as the GUI sends them: start 133, canColor 136, the preview 263, the save 142
//                 Last, Shadow Adj (4.8.55): its five requests in order (the block means, the unit's run, the copy with the
//                 maps), a new file whose pixels are the SOURCE'S within the encoder's step (S-SATMAP applies no tone
//                 correction; the control: the source upside down), and the session saying so: the stand-ins listed, the
//                 frame's and the Card panel's sentences, still after the camera is powered off;
//                 and in the session after, Shadow Adj as its first edit saves a file
//   node emu/test/test_coloredit.mjs   (with OM_EMU_MODEL=E146 etc.; exit 1 on a failure)
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';

export const COLOUR_EDIT_BODIES = ['E143', 'E146', 'E147'];
const W = 1616, H = 1080, MCU_ROWS = H / 8, SMALL = [1600, 1064];
const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY';
// E143's asynchronous execute (the request at its +236) and synchronous set-up (d0), as in test_erase.mjs
const RSB_EXECUTE_E143 = 0x50AD26FB, SYNC_REQUEST_E143 = 0x50AD4166, RSB_REQUEST = 236;
// name, its place in JPEG Edit's list, the keys from its preview to the save, the colour runs, the last one's chroma
// pair or matrix row, and the saved chroma for a source sample
const EDITS = [
  { name: 'Black & White', item: 4, keys: ['ok'], runs: 1, tint: [128, 128], want: () => 128 },
  { name: 'Sepia', item: 5, keys: ['ok'], runs: 1, tint: [117, 141], want: (v, k) => (k ? 141 : 117) },
  { name: 'Saturation +5', item: 6, keys: ['up', 'up', 'up', 'up', 'up', 'ok', 'ok'], runs: 6, tint: null, want: (v) => 128 + 1.5 * (v - 128) },
];

export async function colourEditSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { frameSource, pictureSource } = await import('../src/lab/sources.mjs');
  const { openVolume } = await import('../refs/volume.mjs'), { decodeJpeg } = await import('../refs/jpeg.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
    deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), inflate: (b) => new Uint8Array(zlib.inflateSync(b)) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '3' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, st = s.storage, m = lab.sim.m, pipe = m.devices.imgpipe;
  const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); idle(1200e6); };
  const name = () => lab.state_names.get(lab.state());
  const files = () => {
    const v = openVolume((lba, n) => st.card.read(lba, n)), dir = v.list(v.find('DCIM')).find((e) => e.dir && /^1\d\d/.test(e.name));
    return new Map(v.list(dir).filter((e) => /\.JPG$/i.test(e.name)).map((e) => { const data = v.data(e); return [e.name, { data, sha: createHash('sha256').update(data).digest('hex') }]; }));
  };
  const sent = [], said = [], stderr = m.stderr;
  if (MODEL === 'E143') {
    lab.observe(RSB_EXECUTE_E143, (l, r) => { const req = lab.sim.u32((r.a0 >>> 0) + RSB_REQUEST) >>> 0; if (req) sent.push(`a${lab.sim.u32(req) >>> 0}`); }, 'test play request');
    lab.observe(SYNC_REQUEST_E143, (l, r) => sent.push(`s${r.d0 >>> 0}`), 'test synchronous play request');
  }
  const inOrder = (want) => { let i = 0; for (const x of sent) if (x === want[i]) i++; return i === want.length; };
  m.stderr = (x) => { said.push(String(x)); return stderr.call(m, x); };
  // H-TESTFRAME: squares of 72 pixels, brighter downwards, with a chroma that differs by row and column
  const frame = [W, H, Array.from({ length: H }, (_, y) => {
    const r = new Uint8Array(2 * W);
    for (let x = 0; x < W; x++) { r[2 * x] = 40 + 8 * Math.floor(y / 72) + 12 * ((Math.floor(x / 72) * 3 + Math.floor(y / 72)) % 5); r[2 * x + 1] = x & 1 ? 100 + 2 * Math.floor(y / 72) : 160 - 2 * Math.floor(x / 72); }
    return r;
  })];
  s.picture_frame = () => frame;
  const T = `${MODEL} colour edits`;
  // the mean distance of a component's samples from f(the source's sample, its row's place)
  const far = (c, f) => { let sum = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) sum += Math.abs(c.samples[y * c.width + x] - f(x, y)); return sum / (c.width * c.height); };
  try {
    idle(1500e6);
    press('s1'); press('s2'); press('play');
    let before = files();
    const [f1] = before.keys(), src = decodeJpeg(before.get(f1).data), [sy, ...sc] = src.components;
    ok(name() === SINGLE && before.size === 1 && src.width === W && src.height === H && sy.height === MCU_ROWS * 8, `${T}: ${name()}, ${before.size} picture, ${src.width} x ${src.height}`);
    for (const [i, e] of EDITS.entries()) {
      const tag = `${T}: ${e.name}`, n0 = pipe.runs, encodes = pipe.encodes;
      // back to the source: each save shows its new file, the last on the card
      for (let k = 0; k < i; k++) press('left');
      sent.length = 0;
      for (const k of ['ok', 'ok', ...Array(e.item).fill('down'), 'ok']) press(k);
      const preview = pipe.log.filter((r) => r.n > n0 && r.colour), at = name();
      ok(at === WIZARD && preview.length === 1 && preview[0].width === W && preview[0].height === H, `${tag}: the preview: ${at}, ${preview.length} colour run(s), ${preview[0]?.width} x ${preview[0]?.height}`);
      for (const k of e.keys) press(k);
      idle(1500e6);
      const runs = pipe.log.filter((r) => r.n > n0), colour = runs.filter((r) => r.colour), last = colour.at(-1), after = files(), added = [...after.keys()].filter((f) => !before.has(f));
      ok(colour.length === e.runs && colour.every((r) => r.src === colour[0].src) && JSON.stringify(last?.tint) === JSON.stringify(e.tint) && (e.tint !== null ? last.matrix === null : last?.matrix?.[0] === 173 && preview[0].matrix === null),
        `${tag}: ${colour.length} colour runs (${e.runs} expected), the last one's pair ${JSON.stringify(last?.tint)}, matrix ${JSON.stringify(last?.matrix)}`);
      ok(runs.some((r) => r.encode && !r.measure && r.width === W && r.height === H && r.src === last?.dst), `${tag}: the save encodes the colour run's picture (${pipe.encodes - encodes} encode runs)`);
      if (MODEL === 'E143') ok(inOrder(['s133', 's136', 's263', 'a142']), `${tag}: requests [${sent.join(' ')}] (start s133, canColor s136, preview s263, save a142)`);
      ok(name() === SINGLE && added.length === 1 && after.size === before.size + 1 && [...before].every(([f, b]) => after.get(f)?.sha === b.sha), `${tag}: ${name()}, new on the card: ${added.join(' ') || 'nothing'}; the others with their bytes`);
      if (added.length === 1) {
        const pic = decodeJpeg(after.get(added[0]).data), [y, ...c] = pic.components;
        const luma = far(y, (x, r) => sy.samples[r * sy.width + x]), turned = far(y, (x, r) => sy.samples[(H - 1 - r) * sy.width + x]);
        const chroma = c.map((p, k) => far(p, (x, r) => e.want(sc[k].samples[r * p.width + x], k))), same = c.map((p, k) => far(p, (x, r) => sc[k].samples[r * p.width + x]));
        ok(pic.width === W && pic.height === H && y.h === 2 && y.v === 1 && luma < 1 && turned > 10, `${tag}: ${added[0]} is ${pic.width} x ${pic.height}, its luma ${luma.toFixed(3)} from the source's (upside down ${turned.toFixed(1)})`);
        ok(chroma.every((d) => d < 1) && same.every((d) => d > 4), `${tag}: its Cb and Cr are ${chroma.map((d) => d.toFixed(3)).join(', ')} from the expected values (from the source's own ${same.map((d) => d.toFixed(1)).join(', ')})`);
        // the file's last picture, which the scaled encode makes from the edited one
        const data = after.get(added[0]).data;
        let at = data.length - 3;
        while (at > 0 && !(data[at] === 0xff && data[at + 1] === 0xd8 && data[at + 2] === 0xff)) at--;
        const small = decodeJpeg(data.subarray(at)), mean = (p) => p.samples.reduce((t, v) => t + v, 0) / p.samples.length, off = small.components.map((p, k) => Math.abs(mean(p) - mean(pic.components[k])));
        ok(at > 0 && small.width === SMALL[0] && small.height === SMALL[1] && off.every((d) => d < 1), `${tag}: the second picture at ${at} is ${small.width} x ${small.height}, its means ${off.map((d) => d.toFixed(2)).join(', ')} from the picture's`);
      }
      const used = pl.stand_ins_in_use();
      ok(used.includes('A-IMGPIPE-18') && used.includes('A-IMGPIPE-19') === (e.tint === null) && !used.includes('S-PIPETEX'), `${tag}: the stand-ins in use: ${used.filter((x) => /IMGPIPE|PIPETEX/.test(x)).join(' ')}`);
      before = after;
    }
    ok(!said.some((x) => /UNKNOWN/.test(x)), `${T}: ${said.filter((x) => /UNKNOWN/.test(x)).join(' ').slice(0, 300) || 'no bus error'}`);
    // Shadow Adj, the list's first item (4.8.55), from the source again
    {
      const tag = `${T}: Shadow Adj`, lumas = pipe.luma_runs, n0 = pipe.runs, sat = m.devices.imgsat, SAID = /THE LAB DOES NOT APPLY ITS TONE CORRECTION \(S-SATMAP\)/;
      const told = () => { const used = pl.stand_ins_in_use(); return [used, frameSource('tft', false, used.includes('S-SATMAP')), pictureSource(used)]; };
      const early = told();
      ok(['S-SATMAP', 'S-IMGSAT', 'A-IMGPIPE-23'].every((x) => !early[0].includes(x)) && !SAID.test(early[1]) && !SAID.test(early[2]), `${tag}: nothing of it is listed or said before it`);
      for (let k = 0; k < EDITS.length; k++) press('left');
      for (const k of ['ok', 'ok', 'ok']) press(k);
      const at = name(), shadow = pipe.log.filter((r) => r.n > n0 && r.shadow), last = shadow.at(-1);
      ok(at === WIZARD && shadow.map((r) => `${r.dst_width} x ${r.dst_height}`).join(', ') === `101 x 67, 40 x 30, 202 x 135, ${W} x ${H}` && last.sat && last.src === shadow[0].src && last.src === shadow[2].src && sat.runs === 1 && last.unit_run === 1 && pipe.luma_runs === lumas + (MODEL === 'E143' ? 1 : 0),
        `${tag}: the preview: ${at}, ${shadow.map((r) => `${r.dst_width} x ${r.dst_height}`).join(', ')}, ${sat.runs} run of the unit, ${pipe.luma_runs - lumas} luma planes`);
      press('ok'); idle(1500e6);
      const after = files(), added = [...after.keys()].filter((f) => !before.has(f));
      ok(pipe.log.some((r) => r.n > last.n && r.encode && !r.measure && r.width === W && r.height === H && r.src === last.dst), `${tag}: the save encodes the copy's picture`);
      ok(name() === SINGLE && added.length === 1 && [...before].every(([f, b]) => after.get(f)?.sha === b.sha), `${tag}: ${name()}, new on the card: ${added.join(' ') || 'nothing'}; the others with their bytes`);
      if (added.length === 1) {
        const pic = decodeJpeg(after.get(added[0]).data), d = pic.components.map((p, k) => far(p, (x, r) => src.components[k].samples[r * p.width + x])), turned = far(pic.components[0], (x, r) => sy.samples[(H - 1 - r) * sy.width + x]);
        ok(pic.width === W && pic.height === H && d.every((v) => v < 1) && turned > 10, `${tag}: ${added[0]} is ${pic.width} x ${pic.height}, its Y, Cb, Cr ${d.map((v) => v.toFixed(3)).join(', ')} from the source's (upside down ${turned.toFixed(1)}): no tone correction`);
      }
      const [used, frame, card] = told();
      ok(['S-SATMAP', 'S-IMGSAT', 'A-IMGSAT-1', 'A-IMGSAT-2', 'A-IMGPIPE-23', 'A-IMGPIPE-24'].every((x) => used.includes(x)) && SAID.test(frame) && SAID.test(card), `${tag}: listed and said: ${used.filter((x) => /SAT|IMGPIPE-2[34]/.test(x)).join(' ')}; ${card}`);
      ok(!said.some((x) => /UNKNOWN/.test(x)) && said.some((x) => /S-IMGSAT: run 1 ended without writing its maps/.test(x)) && said.some((x) => /S-SATMAP: Shadow Adj's 1616 x 1080 picture .* is not applied/.test(x)), `${tag}: ${said.filter((x) => /UNKNOWN|SAT/.test(x)).join(' ').slice(0, 400) || 'nothing said'}`);
      // the next session of the same player: the card keeps the file, and the sentence stays
      pl.close_session(); pl.open_session();
      ok(pl.session !== s && pl.stand_ins_in_use().includes('S-SATMAP') && SAID.test(pictureSource(pl.stand_ins_in_use())), `${tag}: said in the next session too`);
      // and there Shadow Adj is the first edit: the play module stores 112 bytes in a block of 14 it asked for (E143
      // 0x518afaae), which stopped the session on E143 while S-HEAP packed its blocks to 16 bytes (play.mjs heapPools)
      const s2 = pl.session, lab2 = s2.lab, run2 = () => lab2.sim.m.devices.imgsat.runs, had = files().size;
      const wait = (ns) => { const to = lab2.lab_time() + ns; while (lab2.lab_time() < to) s2.idle_slice(Math.min(to, lab2.lab_time() + 50e6)); };
      const tap = (k) => { s2.key(k, 'down'); s2.camapp.pump(); wait(150e6); s2.key(k, 'up'); s2.camapp.pump(); wait(1200e6); };
      wait(1500e6);
      const none = run2();
      for (const k of ['play', 'ok', 'ok', 'ok', 'ok']) tap(k);
      wait(1500e6);
      const v2 = openVolume((lba, n) => s2.storage.card.read(lba, n)), d2 = v2.list(v2.find('DCIM')).find((e) => e.dir && /^1\d\d/.test(e.name)), now = v2.list(d2).filter((e) => /\.JPG$/i.test(e.name)).length;
      ok(none === 0 && run2() === 1 && now === had + 1 && lab2.state_names.get(lab2.state()) === SINGLE, `${tag} as a session's first edit: ${run2()} run of the unit, ${had} files, then ${now}, ${lab2.state_names.get(lab2.state())}`);
    }
  } catch (e) { bad.push(`${T}: ${said.filter((x) => /UNKNOWN/.test(x)).join(' ').slice(0, 600) || String(e?.message ?? e).slice(0, 300)} (${name()})`); }
  finally { m.stderr = stderr; }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await colourEditSession();
  console.log(`playback's colour edits: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
