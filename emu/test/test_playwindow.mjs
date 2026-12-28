#!/usr/bin/env node
// IMG1's window on the display in single playback (src/lab/play.mjs scene_playview; public issue 50): the whole display in
// the simple view, INFO's detail view and with the information off, whatever the picture's shape, its bars in the plane's
// own frame. WINDOW has what the firmware's own play path leaves there for a 4:3 picture (X): on kind 2 and the OM-1 with
// the module native, on E118, E120 and E122 the DISPLAY task's own write at PLAY under camapp 3 (E118 0x502e03b9, E120
// 0x502d53fb, E122 0x50307f0c), before S-K3IMG's.
//   one process per body: camapp 1 on each display, a 4:3 picture, the same turned and a 16:9 one, each in the three views;
//   the picture's edges on the display where the lab can compose it. The control is the mutant playview-window (a request of
//   the picture's own shape, as it was). On E144 the native module (camapp 3) with the same card, and the same windows
//   node emu/test/test_playwindow.mjs                       (the body of OM_EMU_MODEL)
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cameraPhoto } from '../web/photo.mjs';
import { exifOrientation } from '../src/lab/playpic.mjs';
import { encodeJpeg } from './test_playphoto.mjs';

const GREY = 0x0B, LUMA = 160;
// IMG1AREA1 (x << 16 | width) by display, and the register's address
const K2 = { tft: 0x9C0000A4, evf: 0x9C0000A4 }, K1 = { tft: 0x9BB9042C, evf: 0x9BB8842C };
const WINDOW = {
  E118: { tft: 0x001402D0 }, E120: { tft: 0x001E02D0, evf: 0x00300400 }, E122: { tft: 0x001E02D0 },
  E144: { tft: 0x001E02D0, evf: 0x00300400 }, E145: { tft: 0x002C05A0 }, E129: { tft: 0x001203C0 },
  E143: { tft: 0x00620384, evf: 0x00300640 },
};
// a picture of one bright grey, w x h; turned: with Orientation 6
function flat(w, h, turned) {
  const n = w * h, bytes = cameraPhoto(encodeJpeg(w, h, [new Uint8Array(n).fill(LUMA), new Uint8Array(n).fill(128), new Uint8Array(n).fill(128)], [2, 2], 4), { date: '2026:12:23 10:20:30' }).bytes;
  if (!turned) return bytes;
  const b = Uint8Array.from(bytes), le = b[12] === 0x49, tag = le ? [0x12, 1, 3, 0] : [1, 0x12, 0, 3], at = b.findIndex((_, i) => i > 12 && tag.every((v, k) => b[i + k] === v));
  b[at + 8 + (le ? 0 : 1)] = 6;
  if (at < 0 || exifOrientation(b) !== 6) throw new Error('flat: no Orientation in the file');
  return b;
}
const PICTURES = [['4:3', 960, 720, false], ['4:3 turned', 960, 720, true], ['16:9', 1280, 720, false]];
const VIEWS = ['SIMPLE', 'DETAIL', 'OFF'];

export async function playWindowSession(device, { camapp = '1', x_mutant = null } = {}) {
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { START_KEYS } = await import('./test_playinfo.mjs');
  const dir = `DCIM/100${['E143', 'E144', 'E145'].includes(MODEL) ? 'OMSYS' : 'OLYMP'}`, { card } = await formatCard();
  cardPut(card, PICTURES.map(([, w, h, turned], k) => ({ path: `${dir}/P101000${k + 1}.JPG`, bytes: flat(w, h, turned) })));
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device, camapp, x_mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  const seen = [];
  pl.open_session();
  try {
    const s = pl.session, lab = s.lab, idle = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6), name = () => lab.state_names.get(lab.state()) ?? '?';
    const press = (id, wait = 1200) => { for (const [action, ms] of [['down', 150], ['up', wait]]) { pl.run_input({ type: 'key', id, action }); idle(ms); } };
    const at = (MODEL === 'E143' ? K1 : K2)[device];
    idle(1500);
    for (const k of START_KEYS[MODEL] ?? []) press(k);
    press('s1');
    press('play', 1500);
    for (let v = 0; v < 3; v++) {
      const view = VIEWS.find((x) => name().endsWith(`DISP_${x}`)) ?? name();
      for (let k = 0; k < 3; k++) {
        const number = s.camapp.shown()?.number ?? null;
        let edge = null;
        // the middle line's luma from the left: the grey's columns and the picture's, in the simple view
        if (view === 'OFF') try { const [W, H, words] = s.frame(), row = Array.from({ length: W }, (_, x) => words[(H >> 1) * W + x] & 255); edge = { W, H, bars: row.filter((y) => Math.abs(y - GREY) < 4).length, picture: row.filter((y) => Math.abs(y - LUMA) < 6).length }; } catch (e) { edge = { refused: e.message.slice(0, 200) }; }
        seen.push({ view, number, window: lab.sim.u32(at), edge });
        press('left', 900);
      }
      press('info');
    }
  } finally { pl.close_session(); }
  return seen;
}

export async function playWindowChecks() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, hex = (v) => `0x${v.toString(16).padStart(8, '0')}`;
  const text = (seen) => seen.map((r) => `${r.view} ${r.number} ${hex(r.window)}`).join(', ');
  for (const [device, want] of Object.entries(WINDOW[MODEL])) {
    const seen = await playWindowSession(device), views = new Set(seen.map((r) => r.view));
    console.log(`${MODEL} ${device}: ${text(seen)}; ${JSON.stringify(seen.filter((r) => r.edge).map((r) => [r.number, r.edge]))}`);
    ok(VIEWS.every((v) => views.has(v)) && VIEWS.every((v) => new Set(seen.filter((r) => r.view === v).map((r) => r.number)).size === 3), `${MODEL} ${device}: not three pictures in three views: ${text(seen)}`);
    ok(seen.every((r) => r.window === want), `${MODEL} ${device}: IMG1's window is not ${hex(want)} throughout: ${text(seen)}`);
    // (E143's EVF under camapp 1: the lab has no composite there in PLAY, by the OSD scaler's values, before this too)
    ok(MODEL === 'E143' && device === 'evf' || seen.every((r) => !r.edge?.refused), `${MODEL} ${device}: ${seen.find((r) => r.edge?.refused)?.edge.refused}`);
    for (const { number, edge } of seen.filter((r) => r.edge && !r.edge.refused)) {
      const [, w, h, turned] = PICTURES[number - 1], aspect = turned ? h / w : w / h, square = device === 'tft' ? 1.5 : 4 / 3, part = Math.min(1, aspect / square);
      ok(Math.abs(edge.picture - part * edge.W) <= 6 && Math.abs(edge.bars - (1 - part) * edge.W) <= 6, `${MODEL} ${device}: file ${number}: ${JSON.stringify(edge)}, not ${(part * edge.W).toFixed(0)} columns of picture between bars`);
    }
    if (device === 'tft') {
      const old = await playWindowSession(device, { x_mutant: 'playview-window' }), off = old.filter((r) => r.view !== 'DETAIL' && r.window !== want);
      ok(off.length === 4 && old.filter((r) => r.view === 'DETAIL').every((r) => r.window === want), `${MODEL} ${device}: control, a request of the picture's shape: ${text(old)}`);
    }
    if (MODEL === 'E144') {
      const own = await playWindowSession(device, { camapp: '3' });
      ok(own.length === 9 && own.every((r) => r.window === want) && new Set(own.map((r) => r.view)).size === 3, `${MODEL} ${device}, the native module: ${text(own)}`);
      console.log(`${MODEL} ${device}, the native module: ${text(own)}; ${JSON.stringify(own.filter((r) => r.edge).map((r) => [r.number, r.edge]))}`);
    }
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await playWindowChecks();
  console.log(`IMG1's window in playback: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
