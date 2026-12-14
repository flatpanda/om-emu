// The Setup menu's row state s and cursor-memory rule (docs/om1-menu-spec.md section 17, refs/menuref.mjs INPUTS
// row_state_s, row_state_defaults, cursor_row), E143:
//   menuRowUnits    (no firmware) refs/menuref.mjs cursor_row, the builder 0x51170a91's end (0x51170c47..0x51170c72):
//                   m = v + 1; m 0 the first row, m 1 the last, else (m - 2) & 0xffff where below the rows, else the
//                   first; its refusals; the control: the earlier rule (v - 1 on 1..rows) differs on 0 and past the rows
//   menuRowSession  K-native menu sessions (src/lab/menu.mjs run_session) on the six Setup pages with the blank-store
//                   defaults and two with M5's empty store: the lab's variable 226 (its cursor row, the labels' styles)
//                   and the builder's canExecute answers (0x50b01314 called at 0x51170be3) against the reference: the
//                   cursor row of cursor memories 7 (page 1), 5 (page 2), 2 (page 4) and 0 (page 2, the empty store's
//                   0), the rows' styles 1 / 7 / 8, the rows' items in the order the builder queries them, and the
//                   restricted items (RESTRICTED_DEFAULTS, none with the empty store); the controls: the reference without
//                   the restricted items mispredicts pages 1 and 4, and the rule v - 1 mispredicts the cursor rows of
//                   0, 5 and 7
//   node emu/test/test_menurow.mjs [--units]
import { cursor_row, RESTRICTED_DEFAULTS } from '../refs/menuref.mjs';

// [v, rows, row] (rows from 0)
export const CURSOR_VECTORS = [[1, 6, 0], [6, 6, 5], [3, 3, 2], [0, 3, 2], [0, 6, 5], [4, 3, 0], [5, 3, 0], [7, 6, 0],
  [-1, 3, 0], [0xFFFFFFFF, 3, 0], [65536, 3, 0], [65537, 3, 0], [65538, 3, 1], [65539, 3, 2], [65540, 3, 0], [0x80000000, 7, 0]];

export function menuRowUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks++; if (!c) bad.push(m); };
  for (const [v, rows, want] of CURSOR_VECTORS) {
    let got;
    try { got = cursor_row(v, rows); } catch (e) { got = `${e.name}: ${e.message}`; }
    ok(got === want, `cursor_row(${v}, ${rows}) = ${got}, want ${want}`);
  }
  for (const [v, rows] of [[1.5, 3], [null, 3], ['1', 3], [2 ** 32, 3], [-(2 ** 31) - 1, 3], [1, 0], [1, 1.5], [1, 0x10000]]) {
    let refused = false;
    try { cursor_row(v, rows); } catch (e) { refused = e.name === 'ValueError'; }
    ok(refused, `cursor_row(${v}, ${rows}) not refused with a ValueError`);
  }
  // control: the rule the reference had before (v - 1, refused outside 1..rows) disagrees on 0 and past the rows
  const old = (v, rows) => (v >= 1 && v <= rows ? v - 1 : null);
  ok(CURSOR_VECTORS.filter(([v, rows, want]) => old(v, rows) !== want).length >= 8, 'control: the vectors do not tell the rule from v - 1');
  ok(RESTRICTED_DEFAULTS.size === 2 && RESTRICTED_DEFAULTS.has(1131) && RESTRICTED_DEFAULTS.has(2031), `RESTRICTED_DEFAULTS ${[...RESTRICTED_DEFAULTS]}`);
  return { checks, bad };
}

// [store, page, cursor memory (0: no input, the store's value), the lab's cursor row]
export const ROW_SESSIONS = [['native', 1, 7, 0], ['native', 2, 5, 0], ['native', 3, 1, 0], ['native', 4, 2, 1], ['native', 5, 1, 0],
  ['native', 6, 1, 0], ['empty', 2, 0, 2], ['empty', 1, 7, 0]];

export async function menuRowSession() {
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks++; if (!c) bad.push(m); };
  const { labEnv, loadImage, loadBlock } = await import('../checks/lib/env.mjs');
  const MM = await import('../src/lab/menu.mjs');
  const N = await import('../src/lab/nav.mjs');
  const M = await import('../src/lab/menudata.mjs');
  const R = await import('../src/lab/resources.mjs');
  const MR = await import('../refs/menuref.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const image = loadImage(), block = loadBlock(), img = new M.Image(image);
  const ref = new MR.Reference({ lang: 'en', layout: 1, image, block, M, R });
  const env = labEnv({ resBlock: block });
  const VAR_SET = A(0x51090EA1), QUERY = A(0x51170BE3), ANSWER = A(0x51170BE5);
  const DEFAULT_CURSOR = 1;          // the cursor memories' blank-store default (the native sessions without an input)
  for (const [store, page, cursor, labRow] of ROW_SESSIONS) {
    const tag = `${store} page ${page} cursor ${cursor}`;
    let raw = null;
    const queries = [];
    const hook = (lab) => {
      lab.observe(VAR_SET, (l, r) => { if ((r.d0 & 0xFFFF) === 226) raw = l.sim.read(r.a0, r.d1); }, 'obs-menurow-var');
      lab.observe(QUERY, (l, r) => queries.push([r.d0 & 0xFFFF, null]), 'obs-menurow-query');
      lab.observe(ANSWER, (l, r) => { queries.at(-1)[1] = r.d0; }, 'obs-menurow-answer');
    };
    let lab;
    try {
      [lab] = MM.run_session(env, { page, cursor, store, lab_hook: hook });
    } catch (e) { ok(false, `${tag}: session: ${e.message.slice(0, 400)}`); continue; }
    try {
      ok(raw !== null && raw.length === 2428, `${tag}: variable 226 not set (${raw && raw.length})`);
      if (raw === null) continue;
      const v = N.decode_var226(raw, img);
      ok(v.tab_id === 7 && v.page === page && v.f === 1, `${tag}: variable 226 tab ${v.tab_id} page ${v.page} f ${v.f}`);
      const restricted = store === 'native' ? MR.RESTRICTED_DEFAULTS : new Set();
      const want = ref.page(page, cursor === 0 ? (store === 'native' ? DEFAULT_CURSOR : 0) : cursor, null, undefined, restricted);
      const items = MR.row_items(ref.img, want.page_id);
      // the builder's queries: the page's items in row order (the last build's, the page is built twice), and the
      // restricted ones answer 0
      const last = queries.slice(-items.length);
      ok(queries.length >= items.length && last.map((q) => q[0]).join() === items.join(), `${tag}: canExecute queried ${last.map((q) => q[0]).join()}, the row list has ${items.join()}`);
      ok(last.every(([id, a]) => (a === 0) === restricted.has(id) && (a === 0 || a === 1)), `${tag}: canExecute answers ${last.map((q) => q.join('=')).join(' ')}, restricted ${[...restricted].join()}`);
      ok(v.cursor_row === labRow && want.cursor_row === labRow, `${tag}: cursor row lab ${v.cursor_row}, reference ${want.cursor_row}, pinned ${labRow}`);
      const styles = v.labels.map((x) => x.style), wantStyles = want.var.rows.map((x) => x.style);
      ok(styles.join() === wantStyles.join(), `${tag}: label styles lab ${styles.join()}, reference ${wantStyles.join()}`);
      // controls
      if (store === 'native' && (page === 1 || page === 4)) {
        const none = ref.page(page, want.cursor_row + 1, null, undefined, new Set()).var.rows.map((x) => x.style);
        ok(none.join() !== styles.join(), `${tag}: control: the reference without the restricted items predicts the lab's styles ${styles.join()}`);
      }
      if (cursor === 0 || cursor === 5 || cursor === 7) {
        const v0 = cursor === 0 ? 0 : cursor;
        ok(v.cursor_row !== v0 - 1, `${tag}: control: the lab's row ${v.cursor_row} is v - 1`);
      }
    } finally { lab.close(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = menuRowUnits();
  console.log(`menu row units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let bad = u.bad.length;
  if (!process.argv.includes('--units')) {
    const s = await menuRowSession();
    console.log(`menu row sessions: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    bad += s.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
