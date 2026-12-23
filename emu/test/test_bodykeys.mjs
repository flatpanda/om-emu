// The other bodies' unnamed type-2 keys as controls (src/lab/play.mjs rows of bodykey: ael 0x120b and BODY_KEYS,
// custom_key 0x1208, E134's custom11, custom12, vcustom1..5, zoom_up 0x000a and grip2_ok..grip2_right 0x2008..0x200c;
// docs/hle-gaps/4.7.md 4.7.29, 4.7.39), in a scripted session (host/session.mjs) on the process's model:
//   bodyKeySession  on a body of BODY_KEY_EV (test_keyidle.mjs) other than E143: after the start, each pinned row of
//                   ael and BODY_KEYS goes down and up as a raw key input, and UI_IN's own forward posts exactly the
//                   press code 0x0200XXXX at the down and the release code 0x0201XXXX at the up, under the EV names
//                   the pin gives, or none where the pin is null (a press edge at the down, so the key idled
//                   released). On a body of JS_BODIES (E134, E139; test_joystick.mjs) the multi-selector's press js_press
//                   and left js_left, and on E134 the second's vjs_ok and vjs_left (H-JSINJECT), post their codes through
//                   the joystick decoder, whose code table the joystick init has set (docs/hle-gaps/4.7.md 4.7.49).
//                   E143 (bin/test.mjs's process):
//                   every row of BODY_KEYS and vjs_ok is not wired, and a press of each is refused with its reason.
//   BODYKEY_BODIES  the bodies bin/test.mjs runs it on, each in a child with OM_EMU_MODEL set
//   node emu/test/test_bodykeys.mjs           (OM_EMU_MODEL=E134 for the E-M1X's seven)
import { BODY_KEY_EV, VJS_BODIES } from './test_keyidle.mjs';
import { JS_BODIES } from './test_joystick.mjs';

export const BODYKEY_BODIES = ['E134', 'E142', 'E130', 'E140', 'E133', 'E147', 'E144', 'E139', 'E125', 'E137', 'E148', 'E129', 'E145', 'E132', 'E118',
  'E120', 'E122'];
const hex8 = (x) => '0x' + (x >>> 0).toString(16).padStart(8, '0');

export async function bodyKeySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { BY_ID, BODY_KEYS } = await import('../src/lab/play.mjs');
  if (MODEL === 'E143') {
    const s = await openSession({ model: 'E143' });
    try {
      for (const [id, , code] of BODY_KEYS) {
        const c = BY_ID.get(id), why = `0x${code.toString(16).padStart(4, '0')} is not in E143's UI_IN tables`;
        ok(c.status === 'not-wired' && c.reason === why && c.uiin === null, `E143 ${id}: ${c.status} ${c.reason}`);
        const r = s.first.ok ? s.input({ type: 'key', id, action: 'down' }) : { error: s.first.error };
        ok(/not wired/.test(String(r.error)) && String(r.error).includes(why), `E143 ${id}: the press is refused with its reason (${r.error})`);
      }
      const v = BY_ID.get('vjs_ok'), why = "UI_IN's code entry 0x5014c12e has no branch for 0x1237 on E143";
      ok(v.status === 'not-wired' && v.reason === why, `E143 vjs_ok: ${v.status} ${v.reason}`);
      const r = s.first.ok ? s.input({ type: 'key', id: 'vjs_ok', action: 'down' }) : { error: s.first.error };
      ok(/not wired/.test(String(r.error)) && String(r.error).includes(why), `E143 vjs_ok: the press is refused with its reason (${r.error})`);
    } finally {
      s.close();
    }
    return { checks, bad };
  }
  const want = Object.entries(BODY_KEY_EV[MODEL] ?? {}).filter(([id]) => id === 'ael' || BODY_KEYS.some(([k]) => k === id));
  ok(want.length > 0, `${MODEL}: no pinned row of ael or BODY_KEYS to press`);
  const s = await openSession({ model: MODEL });
  try {
    const w = s.first.ok ? s.run(['wait:3000']).at(-1) : s.first;
    ok(w?.ok, `${MODEL}: the start (${w?.error ?? 'ok'})`);
    for (const [id, pin] of want) {
      const c = BY_ID.get(id);
      ok(c.status === 'wired' && c.uiin?.[3] === c.bodykey && c.uiin?.[4] === 2, `${MODEL} ${id}: ${c.status} ${JSON.stringify(c.uiin)} ${c.reason}`);
      for (const [action, k, name] of [['down', 0x02000000, pin && `EV_PRESS_${pin}`], ['up', 0x02010000, pin && `EV_RELEASE_${pin}`]]) {
        const r = s.input({ type: 'key', id, action });
        const got = JSON.stringify(r.record?.uiin ?? null), exp = JSON.stringify([{ code: hex8(k | c.bodykey), ev: name }]);
        ok(!r.error && got === exp, `${MODEL} ${id} ${action}: UI_IN posted ${got} (want ${exp}; ${r.error ?? 'ok'})`);
      }
    }
    if (JS_BODIES.includes(MODEL)) {
      const rows = [['js_press', [0x02001235, 0x02011235]], ['js_left', [0x02021234, 0x02021234]],
        ...(VJS_BODIES.includes(MODEL) ? [['vjs_ok', [0x02001237, 0x02011237]], ['vjs_left', [0x02021236, 0x02021236]]] : [])];
      for (const [id, codes] of rows) {
        const c = BY_ID.get(id);
        ok(c.status === 'wired', `${MODEL} ${id}: ${c.status} ${c.reason}`);
        ['down', 'up'].forEach((action, i) => {
          const r = s.input({ type: 'key', id, action });
          const got = JSON.stringify((r.record?.uiin ?? []).map((x) => x.code));
          ok(!r.error && got === JSON.stringify([hex8(codes[i])]), `${MODEL} ${id} ${action}: UI_IN posted ${got} (want ${hex8(codes[i])}; ${r.error ?? 'ok'})`);
        });
      }
    }
  } finally {
    s.close();
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await bodyKeySession();
  console.log(`body keys: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
