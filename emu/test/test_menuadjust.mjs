// The Setup tab's adjust rows and Bluetooth row in a play session (docs/om1-menu-spec.md section 16; E143):
//   menuAdjustSession  a play session as the Player makes it, MENU, RIGHT, RIGHT to Setup page 3: the bitmaps the
//                 firmware draws in the cells of Monitor Adjust and EVF Adjust (rows 1 and 2: icons 1826, 1825, 10296
//                 with their LUT, the glyph strings of class 0x8013 without one) == refs/menuref.mjs's image elements
//                 of those cells (image data, x, y, LUT bytes, in order) on the store's defaults; RIGHT to page 4:
//                 the Bluetooth row's value is "Stopped" in colour 22 (handler 0x511bf765 with the manager's state 0).
//                 The controls: the reference with Monitor Adjust's brightness one item off (store 31) or EVF Adjust's
//                 flag inverted (587) does not match the drawn bitmaps, and with the Bluetooth state 1 predicts
//                 "Running", which page 4 does not draw.
// Run alone: node emu/test/test_menuadjust.mjs (exit 1 on a failed check).
import { createHash } from 'node:crypto';

const ROWS = [1, 2], CELL_X = 600;
const hex = (b) => (b ? Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') : null);

export async function menuAdjustSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') { ok(false, `this session is E143's, not ${MODEL}'s`); return { checks, bad }; }
  const { openSession } = await import('../host/session.mjs');
  const { loadImage, loadBlock } = await import('../checks/lib/env.mjs');
  const M = await import('../src/lab/menudata.mjs'), R = await import('../src/lab/resources.mjs');
  const MR = await import('../refs/menuref.mjs'), S = await import('../refs/settings.mjs');
  const settings = new S.Settings(loadImage(), { sha256: (b) => createHash('sha256').update(b).digest('hex') });
  const store = (over = new Map()) => ({ get: (sid) => (over.has(sid) ? over.get(sid) : settings.default(sid)[0]) });
  const ref = new MR.Reference({ lang: 'en', layout: 1, image: loadImage(), block: loadBlock(), M, R });
  // the reference's image elements in the cells of rows 1 and 2 right of the labels (x >= CELL_X)
  const cells = (page, st) => ref.page(page, 1, st, undefined, MR.RESTRICTED_DEFAULTS).elements
    .filter((e) => e.kind === 'image' && e.data.x >= CELL_X && ROWS.includes(ref.row_of(e.child))).map((e) => [e.data.data, e.data.x, e.data.y, hex(e.data.lut)]);
  const s = await openSession({});
  try {
    const lab = () => s.player.session.lab;
    const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); return r; };
    step('menu');
    step('right');
    let n0 = lab().draw_log.length;
    const p3 = step('right');
    ok(p3.gui === 'SS_MENU/ID_ST_MENU', `MENU, RIGHT, RIGHT: ${p3.gui}, want the menu`);
    const y0 = 141 + 64 * ROWS[0], y1 = 141 + 64 * (ROWS.at(-1) + 1);
    const drawn = lab().draw_log.slice(n0).filter((d) => d.op === 'bitmap' && d.x >= CELL_X && d.y >= y0 && d.y < y1).map((d) => [d.data, d.x, d.y, hex(d.lut)]);
    const want = cells(3, store());
    ok(want.length === 17 && JSON.stringify(drawn) === JSON.stringify(want), `page 3 rows 1-2: ${drawn.length} bitmaps drawn, ${want.length} predicted; first lab ${JSON.stringify(drawn[0])} reference ${JSON.stringify(want[0])}`);
    for (const [sid, what] of [[31, "Monitor Adjust's brightness one item off"], [587, "EVF Adjust's flag inverted"]]) {
      const v = settings.default(sid)[0];
      const other = cells(3, store(new Map([[sid, sid === 587 ? (v === 1 ? 0 : 1) : (v === 0 ? 1 : 0)]])));
      ok(JSON.stringify(drawn) !== JSON.stringify(other), `control: the reference with ${what} matches the drawn bitmaps`);
    }
    n0 = lab().draw_log.length;
    step('right');
    const texts = lab().draw_log.slice(n0).filter((d) => d.op === 'text' && d.text).map((d) => [d.text, d.colour]);
    const value = (bt) => {
      const keep = ref.bt_state;
      ref.bt_state = bt;
      try { return ref.page(4, 1, store(), undefined, MR.RESTRICTED_DEFAULTS).elements.filter((e) => e.kind === 'text' && e.child === 63).map((e) => [e.data.text, e.data.colour]); } finally { ref.bt_state = keep; }
    };
    const has = (t) => texts.some((x) => JSON.stringify(x) === JSON.stringify(t));
    const v0 = value(MR.BT_STATE), v1 = value(1);
    ok(JSON.stringify(v0) === '[["Stopped",22]]' && has(v0[0]), `page 4 Bluetooth: predicted ${JSON.stringify(v0)}, drawn ${JSON.stringify(texts)}`);
    ok(JSON.stringify(v1) === '[["Running",22]]' && !has(v1[0]), `control: Bluetooth state 1 predicts ${JSON.stringify(v1)}, which page 4 must not draw`);
  } catch (e) { checks++; bad.push(e.message.slice(0, 800)); } finally { s.close?.(); }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await menuAdjustSession();
  console.log(`the adjust and Bluetooth rows in a play session: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
