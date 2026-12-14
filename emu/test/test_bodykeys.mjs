// The other bodies' unnamed type-2 keys as controls (src/lab/play.mjs rows of bodykey: ael 0x120b and BODY_KEYS,
// custom_key 0x1208, E134's custom11, custom12, vcustom1..5, zoom_up 0x000a and grip2_ok..grip2_right 0x2008..0x200c;
// docs/hle-gaps/4.7.md 4.7.29, 4.7.39), in a scripted session (host/session.mjs) on the process's model:
//   bodyKeySession  on a body of BODY_KEY_EV (test_keyidle.mjs) other than E143: after the start, each pinned row of
//                   ael and BODY_KEYS goes down and up as a raw key input, and UI_IN's own forward posts exactly the
//                   press code 0x0200XXXX at the down and the release code 0x0201XXXX at the up, under the EV names
//                   the pin gives, or none where the pin is null (a press edge at the down, so the key idled
//                   released). On a body of VJS_BODIES (E134, E139) the multi-selector's press js_press, its left
//                   js_left and the second press vjs_ok (H-JSINJECT) are wired and pressed too, and UI_IN posts
//                   nothing for any of them: the joystick decoder's code lookup reads its table through a word
//                   (jsTableWord, read from the bytes) that only the joystick init writes, which the lab does not
//                   run there, and the word reads 0 (docs/hle-gaps/4.7.md 4.7.39). E143 (bin/test.mjs's process):
//                   every row of BODY_KEYS and vjs_ok is not wired, and a press of each is refused with its reason.
//   BODYKEY_BODIES  the bodies bin/test.mjs runs it on, each in a child with OM_EMU_MODEL set
//   node emu/test/test_bodykeys.mjs           (OM_EMU_MODEL=E134 for the E-M1X's seven)
import { BODY_KEY_EV, VJS_BODIES } from './test_keyidle.mjs';

export const BODYKEY_BODIES = ['E134', 'E142', 'E130', 'E140', 'E133', 'E147', 'E144', 'E139', 'E125', 'E137', 'E148', 'E129', 'E145', 'E132', 'E118',
  'E120', 'E122'];
const hex8 = (x) => '0x' + (x >>> 0).toString(16).padStart(8, '0');

// The word through which the joystick decoder's code lookup reads its table, from the image (main block at
// 0x50000000): the code entry's first `call d16` (0xcd) after its last `cmp imm16,d1` and branch (fa c9 lo hi, c8 / c9
// xx) in its first 0x30 bytes (uiin_inject_codes' window) is the decoder (E134 0x5010968f), the
// decoder's first in its first 0x20 the lookup (E134 0x50109a29), and the lookup's `mov (abs32),a0` (fc a0) in its
// first 0x12 bytes the word (E134 0xa28b9f44, E139 0xa26d3010); null where a step finds none (E143's lookup reads a
// table at a fixed address, `add imm32,a0`)
export function jsTableWord(image, entry) {
  const at = (a) => image[a - 0x50000000];
  const call16 = (from, span) => {
    for (let a = from; a < from + span; a++) if (at(a) === 0xCD) return (a + ((at(a + 1) | at(a + 2) << 8) << 16 >> 16)) >>> 0;
    return null;
  };
  let tail = null;
  for (let a = entry; a < entry + 0x30; a++) if (at(a) === 0xFA && at(a + 1) === 0xC9 && [0xC8, 0xC9].includes(at(a + 4))) tail = a + 6;
  const decoder = tail === null ? null : call16(tail, 0x10), lookup = decoder === null ? null : call16(decoder, 0x20);
  if (lookup === null) return null;
  for (let a = lookup; a < lookup + 0x12; a++) {
    if (at(a) === 0xFC && at(a + 1) === 0xA0) return (at(a + 2) | at(a + 3) << 8 | at(a + 4) << 16 | at(a + 5) << 24) >>> 0;
  }
  return null;
}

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
    if (VJS_BODIES.includes(MODEL)) {
      const { loadImage } = await import('../checks/lib/env.mjs');
      const { A } = await import('../src/fw/model.mjs');
      const word = jsTableWord(loadImage(), A(0x5014C12E));
      ok(word !== null, `${MODEL}: no table word found in the joystick decoder's lookup`);
      const rd = word === null ? null : s.run([`read:${hex8(word)}:4`]).at(-1);
      ok(rd?.ok && rd.hex === '00000000', `${MODEL}: the joystick decoder's table word ${word === null ? '?' : hex8(word)} reads ${rd?.hex ?? rd?.error} (want 0: its init has not run)`);
      for (const id of ['js_press', 'vjs_ok', 'js_left']) {
        const c = BY_ID.get(id);
        ok(c.status === 'wired', `${MODEL} ${id}: ${c.status} ${c.reason}`);
        for (const action of ['down', 'up']) {
          const r = s.input({ type: 'key', id, action });
          const got = JSON.stringify(r.record?.uiin ?? null);
          ok(!r.error && got === '[]', `${MODEL} ${id} ${action}: UI_IN posted ${got} (want none; ${r.error ?? 'ok'})`);
        }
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
