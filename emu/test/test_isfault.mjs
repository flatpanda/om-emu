// A shot leaves the body IS without a fault (src/lab/take.mjs S-TAKEBC's command 23; docs/hle-gaps/4.7.md 4.7.58). The
// capture's slot sends BC's API command 23 with a status for token 60; natively BC's driver reads the IS controller's
// pin 169 low (the lab has no such controller) and gives 0x8221, and BC's error routine sets the byte 0x62985ff9, which
// nothing clears in the session: the panel's status 0x504117e3 then has the bit 0x8000, and S-IS Auto is orange.
//   isFaultSession  (firmware, OM_EMU_MODEL: E143, E146, E147) the byte 0 and the answer the same before and after a
//                   full shot, the live view's control panel drawn the same, no error 0x2d000001, one picture, the
//                   other errors the control's (0x25000402 where command 23's answer comes late), PLAY opens
//   control         the mutant bc23-native (command 23 to BC's driver, the lab until 4.7.58): the byte 1, the answer
//                   with 0x8000, the panel drawn otherwise, 0x2d000001 logged; the picture's file is the same
//   node emu/test/test_isfault.mjs
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';

const WARNING = 0x8000, BC_ERROR = 0x2D000001, IDLE_FRAME = 0x39000903;

// the fault byte and the panel's status function, read from the body's image (D, the three bodies' code):
//   the byte    BC's status getter ends `movbu (BYTE),d0; cmp 0,d0; beq; exthu d1; or 0x8000,d1` (E143 0x50140eba)
//   the status  `mov 4,d0; mov 1,d1; mov 0x2005b,a0; call TRACE; call GETTER; mov d0,d2; exthu d2`, whose GETTER is the
//               function before that end (E143 0x504117e3, 0x50140e63)
const only = (what, found) => { if (found.length !== 1) throw new Error(`${what}: ${found.length} places, want one`); return found[0]; };
function scan(img, form) {
  const out = [];
  for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (form.every((b, i) => b === null || img[o + i] === b)) out.push(o);
  return out;
}
const N4 = [null, null, null, null];
export function faultOf(img) {
  const u32 = (o) => (img[o] | img[o + 1] << 8 | img[o + 2] << 16 | img[o + 3] << 24) >>> 0;
  const end = only('the fault byte\'s read', scan(img, [0xfc, 0xa8, ...N4, 0xa0, 0x00, 0xc8, 0x07, 0x1d, 0xfa, 0xe5, 0x00, 0x80]));
  const near = (o) => { const to = o + 17 + (u32(o + 18) | 0); return to < end && to > end - 0x100; };
  const status = only('the panel\'s status', scan(img, [0x80, 0x04, 0x85, 0x01, 0xfc, 0xdc, 0x5b, 0x00, 0x02, 0x00, 0xdd, ...N4, null, null, 0xdd, ...N4, 0x00, 0x04, 0x82, 0x1e]).filter(near));
  return { byte: u32(end + 2), status: 0x50000000 + status };
}

// one session: the panel before and after a full shot
async function shotSession(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant && { x_mutant: mutant }) }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, action, ms) => { s.key(k, action); ca.pump(); idle(ms); };
    const press = (k, ms) => { key(k, 'down', 150); key(k, 'up', ms); };
    const { byte: FAULT, status: STATUS } = faultOf(env.rom);
    const look = () => { pl.publish_frame(); return { fault: lab.sim.read(FAULT, 1)[0], status: lab.call(STATUS, null, null, null, 200000).d0 & 0xFFFF, frame: pl.frame?.[3] ?? null }; };
    idle(1500); press('s1', 800); press('lvkey', 500);
    const before = look(), e0 = lab.kernel.errors.length, n0 = ca.images.length;
    key('s1', 'down', 600); key('s2', 'down', 700); key('s2', 'up', 0); key('s1', 'up', 3000);
    const after = look(), v = openVolume((lba, n) => s.storage.card.read(lba, n));
    const folder = v.list(v.find('DCIM')).find((e) => e.dir && /^1\d\d/.test(e.name)), jpeg = folder && v.list(folder).find((e) => /\.JPG$/i.test(e.name)), data = jpeg && v.data(jpeg);
    const codes = lab.kernel.errors.slice(e0).map(([c]) => c >>> 0), errors = codes.filter((c) => c === BC_ERROR).length;
    const others = codes.filter((c) => c !== BC_ERROR && c !== IDLE_FRAME).map((c) => c.toString(16)), pictures = ca.images.length - n0;
    press('play', 1000);
    const play = s.status().gui_name;
    return { before, after, pictures, file: data ? createHash('sha256').update(data).digest('hex').slice(0, 16) : null,
      answered: ca.take.bc_answers.map((x) => x.command).join(), errors, others: others.join(), play };
  } finally { if (pl.session) pl.close_session(); }
}

export async function isFaultSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  try {
    const a = await shotSession(null), m = await shotSession('bc23-native'), say = JSON.stringify;
    ok(a.pictures === 1 && a.file !== null, `one picture with its file: ${say(a)}`);
    ok(a.before.fault === 0 && a.after.fault === 0 && a.errors === 0, `no body IS fault before and after the shot, no 0x2d000001: ${say(a)}`);
    ok((a.before.status & WARNING) === 0 && a.after.status === a.before.status, `the panel's status without 0x8000: ${say(a)}`);
    ok(a.before.frame !== null && a.after.frame === a.before.frame, `the panel drawn the same after the shot: ${say(a)}`);
    ok(a.answered === '7,exec 2,23', `S-TAKEBC answers the API's 7 and 23 and BC_EXEC 2: ${a.answered}`);
    ok(m.after.fault === 1 && m.errors === 1 && m.answered === '7,exec 2', `the mutant: the fault byte set, 0x2d000001 once: ${say(m)}`);
    ok(m.before.status === a.before.status && m.after.status === (m.before.status | WARNING), `the mutant: the status with 0x8000: ${say(m)}`);
    ok(m.before.frame === a.before.frame && m.after.frame !== m.before.frame, `the mutant: the panel drawn otherwise: ${say(m)}`);
    ok(/^SS_PLAY/.test(a.play) && a.others === m.others, `PLAY opens after the shot, the other errors the mutant's: ${a.play}, ${a.others}, ${m.others}`);
    ok(m.file === a.file, `the file is the mutant's: ${a.file}, ${m.file}`);
  } catch (e) { ok(false, e.message.slice(0, 800)); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await isFaultSession();
  console.log(`no body IS fault after a shot on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((v) => console.log('  ', v));
  process.exit(r.bad.length ? 1 : 0);
}
