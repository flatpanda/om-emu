// The white-balance and ISO brackets (src/lab/rec.mjs frames, image_native; docs/hle-gaps/4.3.md 4.3.70): REC_IMAGE's own
// loop makes a file of each frame from one exposure.
//   bracketSession (the process's model: E143, E146 or E147) MODE_BRACKET_ISO (216), MODE_BRACKET_WB (90, A-B) and
//               MODE_BRACKET_WB_G (146, G-M) set as groups, a press of S2 each, the files read back from the card
//               (refs/volume.mjs) by this file's own Exif reader: off, one picture; ISO 3F 0.3EV, three whose Exif ISO
//               is the base, a third of a stop less and a third more, the maker note's WhiteBalanceBracket 0 0; WB A-B
//               3F 4Step, three with that tag 0 0, -4 0 and 4 0 and one ISO; the camera's count of pictures follows,
//               its remaining shots are the count without a bracket over the frames (the lab's small files do not move
//               it), and PLAY steps through the last three. E143 also: A-B and G-M, nine;
//               RAW + JPEG with the ISO bracket, three pictures of two files each, and with all three brackets, 27 of them
//               (more .ORFs than the RAW codec's log once kept); two cards at Dual Independent with
//               the slots' qualities different and the WB bracket, REC_IMAGE's two images a frame and three files a
//               card. Controls: the frame count forced to 1 under a bracket stops the session (S-RECREQ's check); the
//               bracket's counts 0 are refused
//   node emu/test/test_bracket.mjs          (OM_EMU_MODEL=E146 or E147 for those bodies)
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const ISO = 216, WB = 90, WB_G = 146, QUALITY = 10, QUALITY_SLOT2 = 1096, SAVE_MODE = 1129;

// {iso: the Exif ISO, wb: the maker note's CameraSettings WhiteBalanceBracket (0x0502, two signed halfwords)} of a JPEG
function tags(jpeg) {
  const x = readExif(jpeg), mn = x?.exif?.get(0x927C), iso = x?.exif?.get(0x8827);
  if (!mn || String.fromCharCode(...mn.subarray(0, 9)) !== 'OM SYSTEM') return null;
  const u16 = (o) => mn[o] | mn[o + 1] << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0, s16 = (o) => u16(o) << 16 >> 16;
  const entry = (ifd, tag) => { for (let k = 0, n = u16(ifd); k < n; k++) { const e = ifd + 2 + 12 * k; if (u16(e) === tag) return e; } return null; };
  const cs = entry(16, 0x2020), b = cs === null ? null : entry(u32(cs + 8), 0x0502);
  return { iso: Array.isArray(iso) ? iso[0] : iso, wb: b === null ? null : [s16(b + 8), s16(b + 10)].join(' ') };
}

export async function bracketSession() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PlaySession } = await import('../src/lab/play.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { cardQueries } = await import('./test_storage.mjs');
  PlaySession.SET_HOOKS = 20000;                  // (a bracket group's setter reads more properties than play's budget)
  const player = (card, card2 = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000,
        card: { open: () => card, save() {} }, ...(card2 && { card2: { open: () => card2, save() {} } }) });
    pl.open_session();
    return pl;
  };
  const using = (pl, card) => {
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, ms) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(ms); };
    const read = (f, from = card) => {
      const v = openVolume((lba, n) => from.read(lba, n)), e = v.find(f.path.slice(3).replaceAll('\\', '/'));
      return e ? v.data(e).subarray(0, e.size) : null;
    };
    // one press of S2: the files it made
    const shoot = () => { const n = s.storage.files.length; s.key('s1', 'down'); s.camapp.pump(); idle(600); press('s2', 1200); s.key('s1', 'up'); s.camapp.pump(); idle(500); return s.storage.files.slice(n); };
    const group = (id, v) => { s.set_group(id, v); idle(300); };
    return { s, lab, idle, press, read, shoot, group };
  };
  const card = new SdCard();
  let pl = null;
  try {
    pl = player(card);
    const { s, lab, idle, press, read, shoot, group } = using(pl, card), cam = s.camapp, { SHOTS } = cardQueries(A);
    const left = () => lab.call(SHOTS, { d0: 0 }, null, null, 2000000).d0 | 0;
    idle(1500);
    const one = shoot();
    ok(one.length === 1 && cam.images.length === 1 && s.storage.rec.images.at(-1).frames === 1, `${MODEL}: no bracket: one picture (${one.map((f) => f.path)})`);
    const three = (what, want) => {
      const n = cam.card_images(), files = shoot(), got = files.map((f) => { const b = read(f); return b && b.length === f.size ? tags(b) : null; });
      ok(files.length === want.length && files.every((f, i) => f.number === one[0].number + n + i) && J(got) === J(want), `${MODEL}: ${what}: ${files.map((f) => f.path)}: ${J(got)}, want ${J(want)}`);
      const m = left();
      ok(cam.card_images() === n + want.length && cam.images.length === n + want.length && m === Math.floor(l0 / want.length), `${MODEL}: ${what}: the camera counts ${n}, then ${cam.card_images()} pictures (the lab ${cam.images.length}); ${m} presses remaining, ${l0} without a bracket`);
      return files;
    };
    const l0 = left(), base = tags(read(one[0])), at = (iso, wb) => ({ iso, wb });
    ok(J(base) === J(at(200, '0 0')), `${MODEL}: no bracket: ISO and WhiteBalanceBracket ${J(base)}`);
    group(ISO, [3, 85]);
    three('ISO 3F 0.3EV', [at(200, '0 0'), at(160, '0 0'), at(250, '0 0')]);
    group(ISO, [1, 0]); group(WB, [1, 3, 4]);
    const last = three('WB A-B 3F 4Step', [at(200, '0 0'), at(200, '-4 0'), at(200, '4 0')]);
    // PLAY shows the newest, LEFT the ones before it
    const seen = [];
    const shown = () => { const p = cam.shown(); seen.push(p && p.number); };
    press('play', 1200); shown(); press('left', 1200); shown(); press('left', 1200); shown();
    ok(J(seen) === J(last.map((f) => f.number).reverse()), `${MODEL}: PLAY, LEFT, LEFT show the pictures ${J(seen)}`);
    press('play', 1200);
    if (MODEL === 'E143') {
      group(WB_G, [1, 3, 2]);
      three('WB A-B 4Step and G-M 2Step', ['0', '-4', '4'].flatMap((a) => ['0', '-2', '2'].map((g) => at(200, `${a} ${g}`))));
      group(WB, [0, 1, 0]); group(WB_G, [0, 1, 0]); group(ISO, [3, 85]); group(QUALITY, [1, 1]);
      const n = cam.images.length, raw = shoot(), rec = s.storage.rec.images.at(-1);
      ok(raw.map((f) => f.path.slice(-3)).join() === 'JPG,ORF,JPG,ORF,JPG,ORF' && raw.every((f, i) => f.number === raw[0].number + (i >> 1)) && cam.images.length === n + 3 && rec.codec.length === 3,
        `RAW + JPEG, ISO 3F: ${raw.map((f) => f.path)}, ${rec.codec?.length} codec runs, ${cam.images.length - n} pictures`);
      ok(J(raw.filter((f) => /JPG$/.test(f.path)).map((f) => tags(read(f))?.iso)) === '[200,160,250]' && raw.every((f) => read(f)?.length === f.size), 'RAW + JPEG, ISO 3F: the files read back, the JPEGs ISO 200, 160, 250');
      group(WB, [1, 3, 4]); group(WB_G, [1, 3, 2]);
      const all = shoot(), made = s.storage.rec.images.at(-1);
      ok(all.length === 54 && made.frames === 27 && made.codec.length === 27 && all.every((f, i) => f.path.endsWith(i & 1 ? 'ORF' : 'JPG') && f.number === all[0].number + (i >> 1) && read(f)?.length === f.size), `RAW + JPEG, all three brackets: ${all.length} files, ${made.frames} frames, ${made.codec?.length} codec runs`);
      group(WB, [0, 1, 0]); group(WB_G, [0, 1, 0]);
      group(QUALITY, [1, 0]); group(ISO, [1, 0]);
    }
    group(WB, [1, 3, 4]);
    // controls
    const rec = s.storage.rec, x = lab.alloc(new Uint8Array(0xa000), 4);
    let stop = null;
    try { rec.frames(x); } catch (e) { stop = e.message; }
    ok(/give 0 frames/.test(stop ?? ''), `${MODEL}: (control) a record whose bracket counts are 0: ${stop ?? 'no stop'}`);
    rec.frames = () => 1; stop = null;
    try { shoot(); } catch (e) { stop = e.message; }
    ok(/S-RECREQ: REC_IMAGE encoded 3 times \(want 1\)/.test(stop ?? ''), `${MODEL}: (control) the count forced to 1 under a bracket: ${(stop ?? 'no stop').slice(0, 120)}`);
  } catch (e) { ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); }
  try { pl?.close_session(); } catch { /* closed */ }
  if (MODEL !== 'E143') return t;
  try {
    // (the second slot's card is the first session's, which the firmware formatted: it formats none in the second slot)
    const cardA = new SdCard(), cardB = card;
    cardB.state = 'idle'; cardB.selected = false; cardB.bus4 = false;
    pl = player(cardA, cardB);
    const { s, idle, read, shoot, group } = using(pl, cardA);
    idle(1500);
    const n1 = s.camapp.card_images(1);
    s.set(SAVE_MODE, 3); idle(300);
    group(QUALITY_SLOT2, [0, 0]); group(WB, [1, 3, 4]);
    const files = shoot(), enc = s.storage.rec.images.at(-1).encodes, drive = (k) => files.filter((_, i) => i % 2 === k);
    ok(enc.map((e) => e.slot).join() === '0,1,0,1,0,1' && files.map((f) => f.path[0]).join('') === 'CDCDCD', `Dual Independent, WB 3F: SlotNo ${enc.map((e) => e.slot)}, the files ${files.map((f) => f.path)}`);
    for (const [k, c] of [cardA, cardB].entries()) {
      const got = drive(k).map((f) => tags(read(f, c))?.wb);
      ok(J(got) === J(['0 0', '-4 0', '4 0']), `Dual Independent, WB 3F: card ${k + 1}'s WhiteBalanceBracket ${J(got)}`);
    }
    ok(s.camapp.images.length === 3 && s.camapp.card_images(0) === 3 && s.camapp.card_images(1) === n1 + 3, `Dual Independent, WB 3F: the lab's pictures ${s.camapp.images.length}, the cards' counts ${s.camapp.card_images(0)} and ${s.camapp.card_images(1)} (${n1} before)`);
  } catch (e) { ok(false, `two cards: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); }
  try { pl?.close_session(); } catch { /* closed */ }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await bracketSession();
  console.log(`the WB and ISO brackets: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
