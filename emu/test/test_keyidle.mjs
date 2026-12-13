// The idle key image on every body (src/lab/play.mjs idle_images, TYPE2_KEYS): no type-2 entry of the body's UI_IN
// tables idles at its pressed level (bit = polarity), named by a control row or not (FIDELITY-NOTES 7.7; until
// 2026-11-22 an unnamed one kept bit 0, pressed at polarity 0: E122's 0x122b / 0x122c, E147's 0x120b); on E143 the
// static TYPE2_KEYS (CONTROLS and CODE0_KEYS) is its tables' set; the rows of bodykey (ael 0x120b, picfn_left,
// picfn_right, shortcut 0x1224 and BODY_KEYS: custom_key 0x1208, E134's custom11, custom12, vcustom1..5) are wired
// exactly on the bodies whose tables hold their codes as keys, the wired set and the EV names the body's build gives
// them as BODY_KEY_EV pins, and no type-2 key but NO_ROW_YET's is left without a row. No session runs: each body's
// main block, its tables read by uiin_layout, in a child process of its own (the model is fixed when the lab is
// imported).
//   keyIdleTests  every body of src/fw/ports.mjs PORTS and E143; a body whose unpacked block is missing is a failure
//   node emu/test/test_keyidle.mjs            (all bodies)
//   node emu/test/test_keyidle.mjs --body     (the body of OM_EMU_MODEL only; prints its failures, exit 1 on any)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;
// The rows of bodykey (src/lab/play.mjs: ael, picfn_left, picfn_right, shortcut, BODY_KEYS) wired on each body, in
// CONTROLS order, each with the EV name its build gives the press (EV_PRESS_ + this) and the release (EV_RELEASE_ +
// this); D, read 2026-12-13 by Tables.ev_name on each body's main block. A body not listed wires none (E143, E146,
// E129, E145, E132)
export const BODY_KEY_EV = {
  E147: { ael: 'CUSTOM6_KEY' },
  E144: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY' },
  E139: { ael: 'CUSTOM6_KEY' },
  E134: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY', custom11: 'CUSTOM11_KEY', custom12: 'CUSTOM12_KEY', vcustom1: 'VERTICAL_CUSTOM1_KEY',
    vcustom2: 'VERTICAL_CUSTOM2_KEY', vcustom3: 'VERTICAL_CUSTOM3_KEY', vcustom4: 'VERTICAL_CUSTOM4_KEY', vcustom5: 'VERTICAL_CUSTOM5_KEY' },
  E125: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY' },
  E130: { shortcut: 'CUSTOM7_KEY', custom_key: 'CUSTOM_KEY' },
  E142: { shortcut: 'CUSTOM7_KEY', custom_key: 'CUSTOM_KEY' },
  E140: { shortcut: 'CUSTOM7_KEY', custom_key: 'CUSTOM_KEY' },
  E133: { custom_key: 'CUSTOM_KEY' },
  E137: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY' },
  E118: { shortcut: 'CUSTOM7_KEY' },
  E122: { picfn_left: 'PICFUNCTION_LEFT', picfn_right: 'PICFUNCTION_RIGHT' },
  E120: { shortcut: 'CUSTOM7_KEY' },
  E148: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY' },
};
// the type-2 codes still without a row (docs/hle-gaps/4.7.md 4.7.29, Open): 0x000a (polarity 1; EV_PRESS_ZOOMUP_KEY
// on E129, no EV name on E122, E118, E120 and E125) and 0x2008..0x200c (E139's and E125's, polarity 1, no EV name
// there)
export const NO_ROW_YET = [0x000A, 0x2008, 0x2009, 0x200A, 0x200B, 0x200C];

// one body, in this process: {checks, bad}
export async function bodyTests() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage } = await import('../checks/lib/env.mjs');
  const P = await import('../src/lab/play.mjs');
  const { ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  const key = (e) => e.join(',');
  const static0 = new Set(P.TYPE2_KEYS.map(key));
  const image = loadImage();
  const { groups } = P.uiin_layout(image);
  P.apply_uiin_layout(image);
  const imgs = P.idle_images();
  const type2 = groups.flatMap(({ entries }, g) => entries.filter((e) => e[3] === 2).map(([b, bit, code, , pol]) => ({ g, b, bit, code, pol })));
  for (const { g, b, bit, code, pol } of type2) {
    ok(((imgs[g][b] >> bit) & 1) !== pol, `0x${code.toString(16)} (group ${g} byte ${b} bit ${bit}, polarity ${pol}) idles pressed`);
  }
  ok(type2.length === P.TYPE2_KEYS.length, `TYPE2_KEYS holds ${P.TYPE2_KEYS.length} entries, the tables ${type2.length}`);
  if (ON_LAB_MODEL) {
    const tab = new Set(type2.map(({ g, b, bit, pol }) => key([g, b, bit, pol])));
    ok(tab.size === static0.size && [...tab].every((k) => static0.has(k)), `E143: the static TYPE2_KEYS (${[...static0].join(' ')}) is not its tables' (${[...tab].join(' ')})`);
  }
  const rows = P.CONTROLS.filter((c) => c.bodykey);
  ok(rows.length === 12, `${rows.length} rows of bodykey, want 12 (ael, picfn_left, picfn_right, shortcut, ${P.BODY_KEYS.map(([id]) => id).join(', ')})`);
  for (const c of rows) {
    const held = type2.find((e) => e.code === c.bodykey);
    ok(held ? c.status === 'wired' && c.uiin?.[3] === c.bodykey && c.uiin?.[4] === 2 : c.status === 'not-wired' && c.uiin === null,
      `${c.id}: status ${c.status}, uiin ${JSON.stringify(c.uiin)}; the tables ${held ? 'hold' : 'lack'} 0x${c.bodykey.toString(16)}`);
  }
  // the rows wired on the body and the EV names its build gives their codes, against the pins (BODY_KEY_EV)
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = P.Tables.of(image), want = BODY_KEY_EV[MODEL] ?? {};
  const wired = rows.filter((c) => c.status === 'wired').map((c) => c.id);
  ok(wired.join() === Object.keys(want).join(), `the rows of bodykey wired: ${wired.join(', ') || 'none'}; pinned ${Object.keys(want).join(', ') || 'none'}`);
  for (const c of rows.filter((r) => r.status === 'wired')) {
    const ev = [0x02000000, 0x02010000].map((k) => t.ev_name((k | c.bodykey) >>> 0));
    const pin = want[c.id];
    ok(pin !== undefined && ev[0] === `EV_PRESS_${pin}` && ev[1] === `EV_RELEASE_${pin}`, `${c.id} (0x${c.bodykey.toString(16)}): the build names ${ev.join(' / ')}, pinned ${pin}`);
  }
  // no type-2 key of a code that names an event on the body is left without a row (0x0000, a code-0 entry, is
  // CODE0_KEYS'; the codes of NO_ROW_YET are open, docs/hle-gaps/4.7.md 4.7.29)
  const named = new Set(P.CONTROLS.filter((c) => c.uiin).map((c) => c.uiin[3]));
  const left = [...new Set(type2.filter((e) => e.code !== 0 && !named.has(e.code) && !NO_ROW_YET.includes(e.code)).map((e) => e.code))];
  ok(left.length === 0, `type-2 keys with no row: ${left.map((x) => '0x' + x.toString(16)).join(', ')}`);
  return { checks, bad };
}

// every body, each in a child: {checks, bad, bodies}
export async function keyIdleTests() {
  const { PORTS } = await import('../src/fw/ports.mjs');
  const bodies = ['E143', ...Object.keys(PORTS)];
  const bad = [];
  for (const m of bodies) {
    const r = spawnSync(process.execPath, [SELF, '--body'], { env: { ...process.env, OM_EMU_MODEL: m }, encoding: 'utf8' });
    if (r.status !== 0) bad.push(...(r.stdout + r.stderr).trim().split('\n').filter(Boolean).map((l) => `${m}: ${l.trim()}`));
  }
  return { checks: bodies.length, bad, bodies };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--body')) {
    const r = await bodyTests();
    r.bad.forEach((x) => console.log(x));
    process.exitCode = r.bad.length ? 1 : 0;
  } else {
    const r = await keyIdleTests();
    console.log(`idle key image: ${r.checks - new Set(r.bad.map((x) => x.split(':')[0])).size}/${r.checks} bodies`);
    r.bad.forEach((x) => console.log('  ', x));
    process.exitCode = r.bad.length ? 1 : 0;
  }
}
