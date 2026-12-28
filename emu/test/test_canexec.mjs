// canExecute's restriction table (docs/om1-menu-spec.md section 19, refs/restrict.mjs), E143:
//   canExecUnits    the evaluation alone, on the image: the Setup rows it restricts with the blank-store defaults are
//                   refs/menuref.mjs RESTRICTED_DEFAULTS; a missing camera state, an unknown state name, an undecoded
//                   handler (3265), a state id among the settings and a value outside a setting's list are refused by
//                   name, and so are the rule terms of camera functions (3255, 3271, 3326, 3393, 3397, 3407) when only
//                   properties are given; the controls: a changed state word and a changed rule value change the answers
//   canExecSession  one K-native menu session (src/lab/menu.mjs): the lab's camera state is refs/restrict.mjs
//                   menu_state's; the firmware's canExecute (0x50b01314) called for every row item of tabs 1..7 with the
//                   blank-store defaults, after each of CHANGES written by the setting write 0x503c49b4, with
//                   three camera-state words put in memory and after all is put back, against the evaluation, with the raw of every property the evaluation read; the
//                   control: the evaluation without the change mispredicts rows. Then a session per page of PAGES,
//                   the change written before the menu opens: the answers the builder gets (0x51170be5) and the label
//                   styles of variable 226 against refs/menuref.mjs row_states
//   node emu/test/test_canexec.mjs [--units]
import { Settings } from '../refs/settings.mjs';
import { CAMERA_STATE, RawStore, RestrictionRefusal, Restrictions, blank_state, menu_state } from '../refs/restrict.mjs';
import { RESTRICTED_DEFAULTS, row_items, row_states } from '../refs/menuref.mjs';

const TABS = [1, 2, 3, 4, 5, 6, 7];
// Setting changes [id, value]: 2030 (Setup page 4), movie (44), 681, 477 and 471 of the exclusive modes
export const CHANGES = [[2030, 1], [681, 1], [44, 1], [477, 1], [471, 30]];
// What the setting write stores beside its own id, as the lab shows it (X; the reference does not model it)
const COMPANIONS = new Map([[471, [[759, 1]]]]);
// [tab, page, change or null]
export const PAGES = [[7, 1, null], [7, 4, null], [2, 1, null], [4, 1, null], [3, 3, null], [7, 4, [2030, 1]], [2, 2, [681, 1]]];
const NOT_DECODED = new Map([[3265, 1]]);          // the one row the evaluation refuses, with the firmware's answer
const REMAPPED = [[1, 1]];                         // the page row_items refuses (item 10 is in 0x614db058)
const u32le = (v) => Uint8Array.from([v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24]);
const byName = (e) => e instanceof RestrictionRefusal;

// The row items of tabs 1..7 that the reference lists: [tab, page, item].
function rows(img, M) {
  const out = [], refused = [];
  for (const tab of TABS) M.tab_entry(img, tab).pages.forEach((id, i) => {
    let items;
    try { items = row_items(img, id); } catch (e) { refused.push([tab, i + 1]); return; }
    for (const x of items) out.push([tab, i + 1, x]);
  });
  return [out, refused];
}

export async function canExecUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks++; if (!c) bad.push(m); };
  const { loadImage } = await import('../checks/lib/env.mjs');
  const M = await import('../src/lab/menudata.mjs');
  const image = loadImage(), img = new M.Image(image), S = new Settings(image);
  const refused = (f, want, what) => {
    let m = null;
    try { f(); } catch (e) { if (byName(e)) m = e.message; else m = `not a RestrictionRefusal: ${e.message}`; }
    ok(m !== null && m.includes(want), `${what}: ${m === null ? 'answered' : m}, want a refusal naming "${want}"`);
  };
  const [all, no] = rows(img, M);
  ok(JSON.stringify(no) === JSON.stringify(REMAPPED), `pages without a row list: ${JSON.stringify(no)}`);
  ok(all.length === 189, `${all.length} rows on tabs 1..7`);
  const q = new Restrictions(S, { state: menu_state(S) });
  const setup = all.filter(([t]) => t === 7).map((x) => x[2]);
  ok(setup.filter((x) => q.has(x)).join() === [...RESTRICTED_DEFAULTS].join(), `Setup rows restricted with the defaults: ${setup.filter((x) => q.has(x)).join()}`);
  // the state is an input: no state, the image's own, one name taken away
  refused(() => new Restrictions(S).has(5341), 'camera state', '5341 without a state');
  refused(() => new Restrictions(S, { state: blank_state(S) }).has(5341), '3008', "5341 with the image's own state");
  for (const [item, name] of [[5341, 'api_5041fdff'], [5319, 'media_bits'], [5319, 'busy'], [5319, 'mount_state'], [5228, 'media_status'], [5243, 'api_503efc6d'], [111, 'api_50424ff1'], [5220, 'term_3255']]) {
    const { [name]: gone, ...rest } = menu_state(S);
    ok(gone !== undefined && name in CAMERA_STATE, `${name}: not in menu_state and CAMERA_STATE`);
    refused(() => new Restrictions(S, { state: rest }).has(item), name, `${item} without ${name}`);
  }
  // the rule terms from camera functions are inputs of their own: a property read that answers 0 for their ids, as
  // 0x503ee3bf does, is not taken for them; term_3255 = 1 moves the evaluation of 5220 on to term 3397
  const zeros = { get: (id) => menu_state(S).properties.get(id) ?? 0 };
  for (const id of [3255, 3271, 3326, 3393, 3397, 3407]) refused(() => new Restrictions(S, { state: { properties: { get: () => 0 } } }).term(id), `term_${id}`, `rule term ${id} with properties alone`);
  ok(!q.has(5220), '5220 is restricted with term_3255 = 0');
  refused(() => new Restrictions(S, { state: { ...menu_state(S), properties: zeros, term_3255: 1 } }).has(5220), 'term_3397', '5220 with term_3255 = 1');
  refused(() => new Restrictions(S, { state: { weather: 1 } }), 'weather', 'an unknown state name');
  refused(() => q.has(3265), '3265', 'the undecoded handler');
  refused(() => q.has(5093), '5093', 'the per-medium item');
  refused(() => new RawStore(S, new Map([[3008, 1]])), '3008', 'a state id among the settings');
  refused(() => new RawStore(S, new Map([[681, 77]])), '681', 'a value outside the list');
  // controls: a state word and a byte of the image move the answers
  const busy = new Restrictions(S, { state: { ...menu_state(S), busy: 1 } });
  ok(busy.has(5319) && !q.has(5319) && busy.restricted_by(5319)[1] === 1, 'control: busy = 1 does not restrict 5319 by condition 1');
  const on = new Restrictions(S, { state: { ...menu_state(S), media_status: [0xF000, 0xF000] } });
  ok(q.has(5228) && !on.has(5228), 'control: mounted media do not free 5228 (condition 122)');
  const rule = q.rules.get(1131), cases = q.u32(rule + 4), term = q.u32(cases);
  const cut = Uint8Array.from(image), at = S.d.length === cut.length ? term + 2 - 0x60021020 : -1;
  ok(at > 0 && cut[at] === (S.u16(term + 2) & 255), `rule 1131's first term at 0x${term.toString(16)}`);
  cut[at] ^= 0x55;
  const S2 = new Settings(cut);
  ok(q.has(1131) && !new Restrictions(S2, { state: menu_state(S2) }).has(1131), 'control: a changed term value of rule 1131 still restricts it');
  return { checks, bad };
}

export async function canExecSession() {
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks++; if (!c) bad.push(m); };
  const { labEnv, loadImage, loadBlock } = await import('../checks/lib/env.mjs');
  const MM = await import('../src/lab/menu.mjs');
  const N = await import('../src/lab/nav.mjs');
  const M = await import('../src/lab/menudata.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const image = loadImage(), img = new M.Image(image), S = new Settings(image), env = labEnv({ resBlock: loadBlock() });
  const state = menu_state(S), [all] = rows(img, M);
  const evaluate = (change, given = {}) => new Restrictions(S, { store: new RawStore(S, new Map(change ? [change, ...(COMPANIONS.get(change[0]) ?? [])] : [])), state: { ...state, ...given } });
  const [lab] = MM.run_session(env, { page: 1, cursor: 1, store: 'native' });
  try {
    const call = (a, d0 = 0, d1 = 0, frame = undefined) => lab.call(A(a), { d0, d1 }, null, frame, 60000).d0 >>> 0;
    const native = (item) => call(0x50B01314, item, 0, [0, 0]);
    const write = (id, v) => lab.call(MM.SETTING_SET, { d0: id, d1: v }, null, null, 60000);
    const word = (a) => lab.sim.u32(a) >>> 0;
    // the camera state (property 4513 is S-PROP's)
    const prop = (id) => (id === 4513 ? lab.props.get(4513) : call(0x503EE3BF, id));
    const same = (name, got) => ok(JSON.stringify(got) === JSON.stringify(state[name]), `camera state ${name}: lab ${JSON.stringify(got)}, menu_state ${JSON.stringify(state[name])}`);
    same('term_3255', call(0x5040F75D) & 0xFFFF);
    same('term_3271', call(0x504159AF) & 0xFFFF);
    same('busy', word(0x6035E8A0));
    same('play_word', word(0x6035E9D4));
    ok(word(0x60360BF0) === 0xFFFF, `the media status override is ${word(0x60360BF0)}`);
    same('media_status', [word(0x60360BEC), word(0x60360BE4)]);
    same('mount_state', [word(0x60360BFC), word(0x60360C08)]);
    same('media_bits', [0, 1].map((s) => call(0x508965C4, s)));
    same('image_total', [0, 1].map((s) => call(0x503FDC1D, s)));
    for (const s of [0, 1]) for (const [type, n] of state.image_count[s]) { const v = call(0x503FEEA4, s, type); ok(v === n, `camera state image_count slot ${s + 1} type ${type}: lab ${v}`); }
    same('api_5041342a', call(0x5041342A) & 0xFFFF);
    same('api_503efc6d', call(0x503EFC6D));
    same('api_50424ff1', call(0x50424FF1));
    same('api_5041fdff', call(0x5041FDFF));
    // every row of tabs 1..7
    const pass = (change, tag, given = {}) => {
      const q = evaluate(change, given), plain = evaluate(null), grey = [], tabs = new Set();
      let missed = 0;
      for (const [tab, page, item] of all) {
        const a = native(item);
        if (NOT_DECODED.has(item)) { ok(a === NOT_DECODED.get(item), `${tag}: item ${item}: lab ${a}`); continue; }
        let by;
        try { by = q.restricted_by(item); } catch (e) { ok(false, `${tag}: tab ${tab} page ${page} item ${item}: lab ${a}, ${e.message}`); continue; }
        ok(a === (by === null ? 1 : 0), `${tag}: tab ${tab} page ${page} item ${item}: lab ${a}, reference ${by === null ? 1 : `0 (item ${by[0]}, condition ${by[1]})`}`);
        if (a === 0) { grey.push(item); tabs.add(tab); }
        if (a !== (plain.has(item) ? 0 : 1)) missed++;
      }
      for (const id of q.reads) { const v = prop(id); ok(v === q.raw(id), `${tag}: property ${id}: lab ${v}, reference ${q.raw(id)}`); }
      return { grey, tabs, missed };
    };
    const base = pass(null, 'defaults');
    ok(base.tabs.size >= 3, `defaults: restricted rows on ${base.tabs.size} tabs`);
    for (const [id, v] of CHANGES) {
      const old = call(0x503C49AB, id);
      write(id, v);
      ok(call(0x503C49AB, id) === v, `${id}: reads ${call(0x503C49AB, id)} after the write of ${v}`);
      const r = pass([id, v], `${id} = ${v}`);
      ok(r.missed > 0 && r.grey.join() !== base.grey.join(), `${id} = ${v}: control: the evaluation without the change predicts every row`);
      write(id, old);
    }
    // three state words put in the lab's memory: the busy word, mounted media (slot 2 protected); mount state 3 (slot 1)
    for (const [tag, at, given] of [['busy word 1', [[0x6035E8A0, 1]], { busy: 1 }], ['media OK / protected', [[0x60360BEC, 0xF000], [0x60360BE4, 0x3000]], { media_status: [0xF000, 0x3000] }],
      ['mount state 3', [[0x60360BFC, 3]], { mount_state: [3, 0] }]]) {
      const old = at.map(([a]) => word(a));
      at.forEach(([a, v]) => lab.sim.write(a, u32le(v)));
      const r = pass(null, tag, given);
      ok(r.missed > 0, `${tag}: control: the evaluation without the state predicts every row`);
      at.forEach(([a], i) => lab.sim.write(a, u32le(old[i])));
    }
    ok(all.every(([, , x]) => native(x) === (base.grey.includes(x) ? 0 : 1)), 'the answers are not the first ones after the settings were written back');
  } finally { lab.close(); }
  // the pages as the builder makes them
  for (const [tab, page, change] of PAGES) {
    const tag = `tab ${tab} page ${page}${change ? ` ${change.join(' = ')}` : ''}`;
    let raw = null;
    const queries = [];
    const hook = (l0) => {
      l0.observe(A(0x51090EA1), (l, r) => { if ((r.d0 & 0xFFFF) === 226) raw = l.sim.read(r.a0, r.d1); }, 'obs-canexec-var');
      l0.observe(A(0x51170BE3), (l, r) => queries.push([r.d0 & 0xFFFF, null]), 'obs-canexec-query');
      l0.observe(A(0x51170BE5), (l, r) => { queries.at(-1)[1] = r.d0; }, 'obs-canexec-answer');
      if (!change) return;
      const open = l0.open_menu.bind(l0);
      l0.open_menu = (...a) => { l0.call(MM.SETTING_SET, { d0: change[0], d1: change[1] }, null, null, 60000); return open(...a); };
    };
    let l1;
    try { [l1] = MM.run_session(env, { tab, page, cursor: 1, store: 'native', lab_hook: hook }); } catch (e) { ok(false, `${tag}: session: ${e.message.slice(0, 400)}`); continue; }
    try {
      const want = row_states(img, M, tab, page, evaluate(change));
      const last = queries.slice(-want.length), v = N.decode_var226(raw, img);
      ok(v.tab_id === tab && v.page === page && v.cursor_row === 0, `${tag}: variable 226 tab ${v.tab_id} page ${v.page} row ${v.cursor_row}`);
      ok(last.map((x) => x.join('=')).join(' ') === want.map((x) => `${x.item}=${x.s ? 0 : 1}`).join(' '), `${tag}: the builder got ${last.map((x) => x.join('=')).join(' ')}, the reference ${want.map((x) => `${x.item}=${x.s ? 0 : 1}`).join(' ')}`);
      const styles = v.labels.map((x) => x.style).join(), pred = want.map((x, r) => (x.s === 0 ? 1 : r === 0 ? 8 : 7)).join();
      ok(styles === pred, `${tag}: label styles ${styles}, reference ${pred}`);
      ok(want.some((x) => x.s), `${tag}: no restricted row`);
      if (change) ok(row_states(img, M, tab, page, evaluate(null)).map((x) => x.s).join() !== want.map((x) => x.s).join(), `${tag}: control: the same rows without the change`);
    } finally { l1.close(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = await canExecUnits();
  console.log(`canExecute units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let bad = u.bad.length;
  if (!process.argv.includes('--units')) {
    const s = await canExecSession();
    console.log(`canExecute sessions: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    bad += s.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
