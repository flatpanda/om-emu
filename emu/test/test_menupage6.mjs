// The Setup tab's page 6 clock and Firmware Version rows (docs/om1-menu-spec.md section 18; refs/menuref.mjs CLOCK,
// FW_VERSION, INPUTS scpu_seconds, fw_version), E143:
//   menuPage6Units    (no firmware) refs/menuref.mjs wsprintf (%02d, %X, refusals) and scpu_date (the counter as a
//                     UTC date, null outside 2000..2099, refusals)
//   menuPage6Session  play sessions as the Player makes them, MENU and five RIGHTs to Setup page 6: the bitmaps the
//                     firmware draws in the clock row's cell (row 1, x >= 600: the glyph strings 70 and 77) ==
//                     refs/menuref.mjs's image elements of that cell (image data, x, y, LUT bytes, in order) for the
//                     sub-CPU counter the handler 0x511bf7a2 runs at (read at its entry), and the Firmware Version row's
//                     text ("1.9", the release of the .BIN's block head, S-FWVERSION; "0.0", the version object's
//                     template, without the block's kept tail and the .BIN) == the reference's; once with the firmware's
//                     own counter (1970: the dashes) and once after CLOCK:1791369000 (S-SCPU-CLOCK: '26.10.07 and the time).
//                     The controls: the reference with the date format store(20) = 1, with the counter one day on (or,
//                     for the dashes, at EPOCH) does not match the drawn bitmaps, and with another version word (0, or
//                     0x1900 where it is 0) it predicts a text page 6 does not draw.
// Run alone: node emu/test/test_menupage6.mjs [--units] (exit 1 on a failed check).
import { createHash } from 'node:crypto';
import { wsprintf, scpu_date } from '../refs/menuref.mjs';

export const EPOCH = 1791369000, CELL_X = 600, CLOCK_ROW = 1, VERSION_CHILD = 67;
const hex = (b) => (b ? Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') : null);

export function menuPage6Units() {
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks++; if (!c) bad.push(m); };
  const refused = (f) => { try { f(); return false; } catch (e) { return e.name === 'ValueError'; } };
  ok(wsprintf("'%02d.%02d.%02d", 26, 10, 7) === "'26.10.07", `wsprintf %02d: ${wsprintf("'%02d.%02d.%02d", 26, 10, 7)}`);
  ok(wsprintf('%02d:%02d:%02d', 0, 5, 59) === '00:05:59', 'wsprintf %02d of 0 and 5');
  ok(wsprintf('%X.%X', 1, 9) === '1.9' && wsprintf('%X.%X', 0, 15) === '0.F', `wsprintf %X: ${wsprintf('%X.%X', 0, 15)}`);
  ok(wsprintf('--:--:--') === '--:--:--', 'wsprintf without conversions');
  ok(refused(() => wsprintf('%02d', 1, 2)) && refused(() => wsprintf('%02d.%02d', 1)) && refused(() => wsprintf('%s', 1))
    && refused(() => wsprintf('%02d', -1)) && refused(() => wsprintf('%X', 1.5)), 'wsprintf refusals: argument count, %s, a negative or non-integer argument');
  const d = scpu_date(EPOCH);
  ok(d && d.year === 2026 && d.month === 10 && d.day === 7 && d.hour === 10 && d.minute === 30 && d.second === 0, `scpu_date(${EPOCH}) = ${JSON.stringify(d)}`);
  const n = scpu_date(EPOCH + 86400 + 61);
  ok(n && n.day === 8 && n.minute === 31 && n.second === 1, `scpu_date one day and 61 s on: ${JSON.stringify(n)}`);
  // 2000-01-01T00:00:00Z, the second before it, 2099-12-31T23:59:59Z, the second after it
  ok(scpu_date(946684800)?.year === 2000 && scpu_date(946684799) === null, 'scpu_date at the start of 2000 and the second before');
  ok(scpu_date(4102444799)?.year === 2099 && scpu_date(4102444800) === null, 'scpu_date at the end of 2099 and the second after');
  ok(scpu_date(0) === null && scpu_date(7) === null, 'scpu_date of the counter the DB init leaves (0) and shortly after: null');
  ok(refused(() => scpu_date(-1)) && refused(() => scpu_date(2 ** 32)) && refused(() => scpu_date(1.5)), 'scpu_date refusals: outside u32, non-integer');
  // control: a local-time conversion would differ from UTC wherever the host is not at offset 0; the rule is UTC
  ok(scpu_date(EPOCH).hour === new Date(EPOCH * 1000).getUTCHours(), 'scpu_date: UTC hour');
  return { checks, bad };
}

export async function menuPage6Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO, A } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') { ok(false, `this session is E143's, not ${MODEL}'s`); return { checks, bad }; }
  const { openSession } = await import('../host/session.mjs');
  const { loadImage, loadBlock, loadRomTail } = await import('../checks/lib/env.mjs');
  const MM = await import('../src/lab/menu.mjs');
  const M = await import('../src/lab/menudata.mjs'), R = await import('../src/lab/resources.mjs');
  const MR = await import('../refs/menuref.mjs'), S = await import('../refs/settings.mjs');
  const { container } = await import('./test_fwversion.mjs');
  // the version of the tail the session gets, and the .BIN's own where it is on disk
  const tail = loadRomTail(), bin = container(MODEL_INFO), word = tail ? tail[16] | tail[17] << 8 : MR.FW_VERSION_WORD, text = MR.wsprintf('%X.%X', word >> 12, word >> 8 & 15);
  ok(!bin || bin.version === word, `the version word 0x${word.toString(16)} of the main block's tail, the .BIN's 0x${bin?.version.toString(16)}`);
  const settings = new S.Settings(loadImage(), { sha256: (b) => createHash('sha256').update(b).digest('hex') });
  const store = (over = new Map()) => ({ get: (sid) => (over.has(sid) ? over.get(sid) : settings.default(sid)[0]) });
  const ref = new MR.Reference({ lang: 'en', layout: 1, image: loadImage(), block: loadBlock(), M, R });
  // the reference with these inputs (restored after): the image elements of the clock row's cell, the version's text
  const predict = ({ seconds, st = store(), version = word }) => {
    const keep = [ref.scpu_seconds, ref.fw_version];
    ref.scpu_seconds = seconds; ref.fw_version = version;
    try {
      const model = ref.page(6, 1, st, undefined, MR.RESTRICTED_DEFAULTS);
      return {
        unverified: model.unverified.length,
        cell: model.elements.filter((e) => e.kind === 'image' && e.data.x >= CELL_X && ref.row_of(e.child) === CLOCK_ROW).map((e) => [e.data.data, e.data.x, e.data.y, hex(e.data.lut)]),
        version: model.elements.filter((e) => e.kind === 'text' && e.child === VERSION_CHILD).map((e) => [e.data.text, e.data.colour]),
        clock: model.var.rows[CLOCK_ROW].clock,
      };
    } finally { [ref.scpu_seconds, ref.fw_version] = keep; }
  };
  ok([70, 77].every((c) => ref.row_of(c) === CLOCK_ROW && ref.panel.get(c).cls === MR.GLYPH_CLASS) && MR.GLYPH_ALIGN.get(70) === 2 && MR.GLYPH_ALIGN.get(77) === 2, 'glyph strings 70 and 77: class 0x8013 in row 1, right-aligned');
  for (const clock of [null, EPOCH]) {
    const tag = clock === null ? 'firmware counter' : `CLOCK:${clock}`;
    const s = await openSession({ debugApi: true });
    try {
      const lab = () => s.player.session.lab;
      const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
      if (clock !== null) step(`CLOCK:${clock}`);
      // the sub-CPU counter at each run of the clock row's handler (its entry); the API reads it in the handler
      const at = [];
      lab().observe(A(MR.CLOCK), (l) => at.push(l.sim.u32(MM.SCPU_CLOCK)), 'obs-page6-clock');
      step('menu');
      for (let i = 0; i < 4; i++) step('right');
      const n0 = lab().draw_log.length;
      at.length = 0;
      const p6 = step('right');
      ok(p6.gui === 'SS_MENU/ID_ST_MENU', `${tag}: MENU and five RIGHTs: ${p6.gui}, want the menu`);
      ok(at.length >= 1, `${tag}: the clock row's handler did not run on page 6`);
      if (!at.length) continue;
      const log = lab().draw_log.slice(n0);
      const y0 = 141 + 64 * CLOCK_ROW, y1 = y0 + 64;
      const drawn = log.filter((d) => d.op === 'bitmap' && d.x >= CELL_X && d.y >= y0 && d.y < y1).map((d) => [d.data, d.x, d.y, hex(d.lut)]);
      const want = predict({ seconds: at[0] });
      const first = drawn.slice(0, want.cell.length);
      ok(want.unverified === 0, `${tag}: the reference leaves ${want.unverified} page-6 cells unverified`);
      const wantClock = clock === null ? { date: "'--.--.--", time: '--:--:--' } : { date: "'26.10.07", time: MR.wsprintf('10:30:%02d', at[0] - EPOCH) };
      ok(JSON.stringify(want.clock) === JSON.stringify(wantClock) && (clock === null || (at[0] - EPOCH >= 0 && at[0] - EPOCH < 60)), `${tag}: reference strings ${JSON.stringify(want.clock)} at counter ${at[0]}, want ${JSON.stringify(wantClock)}`);
      ok(want.cell.length === 17 && JSON.stringify(first) === JSON.stringify(want.cell), `${tag}: page 6 row 1: ${drawn.length} bitmaps drawn, ${want.cell.length} predicted; first lab ${JSON.stringify(first[0])} reference ${JSON.stringify(want.cell[0])}`);
      const texts = log.filter((d) => d.op === 'text' && d.text).map((d) => [d.text, d.colour]);
      const has = (t) => texts.some((x) => JSON.stringify(x) === JSON.stringify(t));
      ok(JSON.stringify(want.version.map((x) => x[0])) === JSON.stringify([text]) && has(want.version[0]), `${tag}: Firmware Version predicted ${JSON.stringify(want.version)}, drawn ${JSON.stringify(texts)}`);
      // controls
      const other = (p) => JSON.stringify(first) !== JSON.stringify(predict(p).cell);
      ok(other({ seconds: at[0], st: store(new Map([[MR.CLOCK_FORMAT_SETTING, 1]])) }), `${tag}: control: the reference with date format 1 matches the drawn bitmaps`);
      ok(other({ seconds: clock === null ? EPOCH : at[0] + 86400 }), `${tag}: control: the reference with another counter matches the drawn bitmaps`);
      const otherWord = word ? 0 : 0x1900, ov = predict({ seconds: at[0], version: otherWord }).version;
      ok(JSON.stringify(ov.map((x) => x[0])) === (word ? '["0.0"]' : '["1.9"]') && !has(ov[0]), `${tag}: control: version word 0x${otherWord.toString(16)} predicts ${JSON.stringify(ov)}, which page 6 must not draw`);
    } catch (e) { checks++; bad.push(`${tag}: ${e.message.slice(0, 800)}`); } finally { s.close?.(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = menuPage6Units();
  console.log(`page 6 units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let nbad = u.bad.length;
  if (!process.argv.includes('--units')) {
    const r = await menuPage6Session();
    console.log(`page 6's clock and Firmware Version rows in a play session: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    nbad += r.bad.length;
  }
  process.exit(nbad ? 1 : 0);
}
