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
//                 Last, Shadow Adj (4.8.55): its block means and S-IMGSAT's run, then S-IMGPIPE's refusal of its last request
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
      if (MODEL === 'E143') ok(inOrder(['s133', 's136', 'a142']), `${tag}: requests [${sent.join(' ')}] (start s133, canColor s136, save a142)`);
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
    // Shadow Adj, the list's first item (4.8.55), last as it ends the session: on E143 the face search's luma plane
    // first, then the block means and the two maps' run, then the refusal of the last request by its name; no file
    const lumas = pipe.luma_runs, n0 = pipe.runs, sat = m.devices.imgsat;
    let stopped = null;
    said.length = 0;
    try { for (const k of ['ok', 'ok', 'ok']) press(k); } catch (e) { stopped = String(e?.message ?? e); }
    const why = said.filter((x) => /UNKNOWN/.test(x)).join(' '), sizes = pipe.log.filter((r) => r.n > n0 && r.shadow).map((r) => `${r.dst_width} x ${r.dst_height}`).join(', ');
    ok(stopped !== null && /JPEG Edit's Shadow Adj, its last request/.test(why) && sizes === '101 x 67, 40 x 30, 202 x 135' && sat.runs === 1 && pipe.luma_runs === lumas + (MODEL === 'E143' ? 1 : 0) && files().size === before.size,
      `${T}: Shadow Adj stops at its named refusal (${sizes}, ${sat.runs} run of the unit, ${pipe.luma_runs - lumas} luma planes before it): ${why.slice(0, 500) || stopped?.slice(0, 200) || 'no stop'}`);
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
