// The live view's plane in a composite and the frames a moving scene publishes (docs/om1-vsc-spec.md, src/lab/player.mjs):
//   composeUnits (pure)  vsccompose.mjs imgRow and imgRows against the form they had until 2026-12-23 (plainRow,
//                        plainRows below: a component at a time, a division each), byte for byte on random planes: at the
//                        scaler steps of the live view on the TFT and the EVF (X, E143), at those of S-K3IMG's rule for
//                        the other panels' sizes, at random steps, over a part of the rows, and on planes whose rows
//                        come in equal pairs, as S-SCENE's do (imgRows scales one of the two); the control: a rounding
//                        constant one lower differs
//   movedUnits (pure)    Player.scene_moved: a moving scene is a new frame per 1/15 s; with the plane held (S-RECVIEW,
//                        S-PLAYVIEW), black (S-THROUGH), IMG1 off or at another buffer (PlaySession.scene_covered) one
//                        frame when that begins, one when it changes, one when it ends; a still scene none; the
//                        control: without scene_covered's answer it reports every step
//   composeBench         (--bench) the CPU time of one plane, the old form and imgRows in turn
//   menuSession          bin/play.mjs with a moving scene: in the menu and in playback no frame is published while
//                        nothing draws, the live view's frames go on after playback, and --replay of the log ends on
//                        the same frame; a card of the caller's for the second slot (OM_EMU_CARD2) does not reach
//                        the servers: the one exported here is damaged, which they would refuse to start with
//   node emu/test/test_composefast.mjs [--pure | --bench]
import fs from 'node:fs';
import path from 'node:path';
import { imgRow, imgRows } from '../src/dev/vsccompose.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { Player } from '../src/lab/player.mjs';
import { PlaySession } from '../src/lab/play.mjs';
import { defaultScene, applySceneChange } from '../src/lab/scene.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);

// imgRow and imgRows as they were (half: imgRow's rounding constant)
const ycComp = (b, x, comp) => (comp === 0 ? b[2 * x] : b[4 * (x >>> 1) + (comp === 1 ? 1 : 3)]);
function plainRow(b, w, S, F, out, half = 2048) {
  for (let i = 0; i < w; i++) {
    const s = S[i], f = F[i];
    let word = 0;
    for (let comp = 0; comp < 3; comp++) {
      const a = ycComp(b, s, comp);
      const value = f ? Math.floor((a * (4096 - f) + ycComp(b, s + 1, comp) * f + half) / 4096) : a;
      word |= value << (8 * comp);
    }
    out[i] = word;
  }
}
function plainRows(bus, pl, j0, j1, put, row = plainRow) {
  const hpos = (pl.w - 1) * pl.sh;
  const last = Math.floor(hpos / 4096) + ((hpos % 4096) ? 1 : 0);
  const bytes = 4 * (Math.floor(last / 2) + 1);
  const b0 = new Uint8Array(bytes), b1 = new Uint8Array(bytes);
  const top = new Uint32Array(pl.w), bot = new Uint32Array(pl.w);
  const S = new Int32Array(pl.w), F = new Int32Array(pl.w);
  for (let i = 0; i < pl.w; i++) { const pos = i * pl.sh; S[i] = Math.floor(pos / 4096); F[i] = pos % 4096; }
  const uv = pl.uv, half = Math.floor(uv / 2);
  for (let j = j0; j < j1; j++) {
    const vpos = j * pl.sv, r = Math.floor(vpos / uv), g = vpos % uv;
    bus.read((pl.base + r * pl.stride) >>> 0, b0, 0, bytes);
    row(b0, pl.w, S, F, top);
    if (g) {
      bus.read((pl.base + (r + 1) * pl.stride) >>> 0, b1, 0, bytes);
      row(b1, pl.w, S, F, bot);
      const k = uv - g;
      for (let i = 0; i < pl.w; i++) {
        const a = top[i], c = bot[i];
        top[i] = Math.floor(((a & 0xFF) * k + (c & 0xFF) * g + half) / uv)
          | Math.floor(((a >>> 8 & 0xFF) * k + (c >>> 8 & 0xFF) * g + half) / uv) << 8
          | Math.floor(((a >>> 16 & 0xFF) * k + (c >>> 16 & 0xFF) * g + half) / uv) << 16;
      }
    }
    put(j, top);
  }
}

let seed = 1;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed >>> 8) / 2 ** 24 * n); };
// a plane of random bytes at BASE, as the bus gives it
const BASE = 0x98D4D800, STRIDE = 3328;
const randomBus = (rows, pairs = false) => {
  const mem = Uint8Array.from({ length: rows * STRIDE }, () => rnd(256));
  if (pairs) for (let r = 1; r < rows; r += 2) mem.copyWithin(r * STRIDE, (r - 1) * STRIDE, r * STRIDE);
  return { read(addr, out, at, len) { const o = addr - BASE; if (o < 0 || o + len > mem.length) throw new RangeError(`row outside the plane: ${o} + ${len}`); out.set(mem.subarray(o, o + len), at); } };
};
const plane = (w, h, sh, sv, uv) => ({ base: BASE, stride: STRIDE, w, h, sh, sv, uv });
// S-K3IMG's steps (display.mjs live_view_k3) of a 1620 x 1080 frame onto w x h
const fitted = (w, h, uv = 4096) => plane(w, h, w === 1620 ? 4096 : Math.floor(1619 * 4096 / w), Math.floor((h === 1080 ? 4096 : Math.floor(1079 * 4096 / h)) * uv / 4096), uv);
const TFT = plane(900, 600, 0x1CD0, 0x398C, 8192), EVF = plane(1600, 1066, 0x1033, 0x1032, 4096);   // X, E143
const draw = (rowsOf, bus, pl, j0 = 0, j1 = pl.h, row = undefined) => {
  const out = new Uint32Array(pl.w * (j1 - j0));
  rowsOf(bus, pl, j0, j1, (j, words) => out.set(words, (j - j0) * pl.w), row);
  return Buffer.from(out.buffer);
};

export function composeUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  seed = 20261223;
  const bus = randomBus(1081);
  const planes = [TFT, EVF, plane(1620, 1080, 4096, 4096, 4096), fitted(720, 480), fitted(640, 480), fitted(640, 480, 8192), fitted(1024, 768), fitted(1280, 960), fitted(1920, 1080), fitted(1920, 1080, 8192)];
  for (let i = 0; i < 30; i++) {
    const uv = i % 2 ? 8192 : 4096, w = 1 + rnd(400), h = 1 + rnd(60);
    planes.push(plane(w, h, 1 + rnd(Math.min(65535, Math.floor(1618 * 4096 / w))), 1 + rnd(Math.min(65535, Math.floor(1079 * uv / h))), uv));
  }
  for (const pl of planes) ok(draw(plainRows, bus, pl).equals(draw(imgRows, bus, pl)), `imgRows differs from the plain form: ${JSON.stringify(pl)}`);
  ok(draw(plainRows, bus, EVF, 100, 333).equals(draw(imgRows, bus, EVF, 100, 333)), 'imgRows over rows 100 to 332 differs from the plain form');
  const paired = randomBus(1081, true);
  for (const pl of planes) ok(draw(plainRows, paired, pl).equals(draw(imgRows, paired, pl)), `imgRows differs from the plain form on equal rows: ${JSON.stringify(pl)}`);
  const b = new Uint8Array(STRIDE).map(() => rnd(256)), S = Int32Array.from({ length: 900 }, (_, i) => i * TFT.sh >>> 12), F = Int32Array.from({ length: 900 }, (_, i) => i * TFT.sh & 4095);
  const one = new Uint32Array(900), two = new Uint32Array(900);
  plainRow(b, 900, S, F, one); imgRow(b, 900, S, F, two);
  ok(one.every((x, i) => x === two[i]), 'imgRow differs from the plain form');
  ok(!draw(plainRows, bus, TFT, 0, 100, (...a) => plainRow(...a, 2047)).equals(draw(imgRows, bus, TFT, 0, 100)), 'a rounding constant of 2047 gives the same rows');
  return { checks, bad };
}

export function movedUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const make = (preset) => {
    // the TFT's channel 2 with IMG1 on (DMAEN 0x2f) at the scene's frame, as a session has it
    const m = new Uint32Array(0x400);
    const lab = { t: 0, lab_time() { return this.t; }, img: { bus: true, base: FRAME, height: 1080, stride: 11136, sha256: 'live' }, sim: { m: { devices: { vsc: { ch: [null, null, { m }] } } } } };
    const scene = { ...applySceneChange(defaultScene(), { preset }), liveview: true };
    const session = { lab, scene, device: 'tft', lv: { device: 'tft' }, recview_hold: false, playview_hold: false, through_off: false, scene_covered: PlaySession.prototype.scene_covered };
    const pl = { session, scene_published: null };
    const img1 = (dmaen, at) => { m[0x060 / 4] = dmaen; m[0x390 / 4] = at >>> 4; };
    img1(0x2F, FRAME);
    // the frames in 1 s of lab time, asked every 10 ms; change: the session's fields, img: the plane's picture
    const second = (change = {}, img = 'live') => {
      Object.assign(session, change); lab.img.sha256 = img;
      let n = 0;
      for (let i = 0; i < 100; i++) { lab.t += 1e7; if (Player.prototype.scene_moved.call(pl)) n++; }
      return n;
    };
    return { session, second, img1 };
  };
  const { session, second, img1 } = make('moving');
  ok(near15(second()), 'a moving scene shown: 15 frames a second');
  ok(second({ through_off: true }) === 1 && second() === 0, 'S-THROUGH: one frame as the plane goes black, then none');
  ok(near15(second({ through_off: false })), 'the through image again: 15 frames a second');
  ok(second({ recview_hold: true }, 'shot') === 1 && second({}, 'shot') === 0, 'S-RECVIEW: one frame as the capture is held, then none');
  ok(near15(second({ recview_hold: false })), 'after the rec view: 15 frames a second');
  ok(second({ playview_hold: true, through_off: true }, 'a') === 1 && second({}, 'b') === 1 && second({}, 'b') === 0, 'S-PLAYVIEW: one frame per picture held');
  ok(near15(second({ playview_hold: false, through_off: false })), 'after playback: 15 frames a second');
  if (BOARD.vsc.kind === 1) {            // the registers scene_covered reads
    img1(0x0F, FRAME);
    ok(second() === 1 && second() === 0, 'IMG1 off: one frame, then none');
    img1(0x27, 0x98D4D800);
    ok(second() === 1 && second() === 0, 'IMG1 at playback\'s page: one frame, then none');
  }
  img1(0x2F, FRAME);
  ok(near15(second()), 'IMG1 at the scene\'s frame again: 15 frames a second');
  const still = make('chart');
  ok(still.second() === 1 && still.second({ through_off: true }) === 0, 'a still scene: its first frame, none later');
  session.scene_covered = () => null;
  ok(near15(second({ through_off: true })), 'the control: without scene_covered every step is a frame');
  return { checks, bad };
}
const FRAME = 0x9930A980;
const near15 = (n) => n >= 14 && n <= 16;

export function composeBench(frames = 24) {
  const cpu = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; };
  const bus = randomBus(1081);
  for (const [name, pl] of [['TFT 900 x 600', TFT], ['EVF 1600 x 1066', EVF]]) {
    const ms = [0, 0], out = new Uint32Array(pl.w * pl.h);
    for (let i = 0; i < frames; i++) for (const k of i % 2 ? [0, 1] : [1, 0]) {
      const c = cpu();
      [plainRows, imgRows][k](bus, pl, 0, pl.h, (j, row) => out.set(row, j * pl.w));
      if (i >= 4) ms[k] += (cpu() - c) / (frames - 4);
    }
    console.log(`${name}: the old form ${ms[0].toFixed(1)} ms, imgRows ${ms[1].toFixed(1)} ms of CPU a plane (${(ms[0] / ms[1]).toFixed(1)} x)`);
  }
}

export async function menuSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const out = path.join(J, 'out/test-composefast');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  process.env.OM_CHECK_OUT = out;
  const { withPlay } = await import('../checks/lib/playhttp.mjs');
  const callers = path.join(out, 'callers.omsd'), was = process.env.OM_EMU_CARD2;
  fs.writeFileSync(callers, 'not a card');
  process.env.OM_EMU_CARD2 = callers;
  let last = null, dir = null;
  try {
    await withPlay('menu', ['--idle', 'off', '--debug-api'], async (pl) => {
      dir = pl.out;
      const press = async (id) => { await pl.key(id, 'down'); await pl.key(id, 'up'); await pl.input({ type: 'token', token: 'WAIT:1000' }); };
      const frames = async () => {       // the frames published in 1 s of lab time, asked in ten waits
        const n0 = (await pl.status()).frame_seq;
        for (let i = 0; i < 10; i++) await pl.input({ type: 'token', token: 'WAIT:100' });
        return (await pl.status()).frame_seq - n0;
      };
      await pl.input({ type: 'scene', change: { liveview: true, preset: 'moving' } });
      let n = await frames();
      ok(n === 10, `the shooting screen: a frame for each of 10 waits, got ${n}`);
      await press('menu');
      n = await frames();
      ok(n <= 1, `the menu: no frame but where its own OSD draws (E118: once), got ${n}`);
      await press('menu'); await press('play');
      n = await frames();
      ok(n <= 1, `playback: no frame but where its own OSD draws, got ${n}`);
      await press('play');
      n = await frames();
      const s = await pl.status();
      ok(n === 10 && s.frame_error === null, `the shooting screen after the menu and playback: 10 frames, got ${n} (frame_error ${s.frame_error})`);
      last = (await pl.frame())[0];
    });
    await withPlay('menu-replay', ['--debug-api', '--replay', path.join(dir, 'session.json')], async (pl) => {
      await pl.wait_phase((st) => st.phase === 'stopped' || st.phase === 'running', 240);
      const [f] = await pl.frame();
      ok(Buffer.compare(Buffer.from(f), Buffer.from(last)) === 0, 'the replay ends on another frame');
    });
  } catch (e) { bad.push(`session: ${e.message.slice(0, 600)}`); }
  if (was === undefined) delete process.env.OM_EMU_CARD2; else process.env.OM_EMU_CARD2 = was;
  fs.rmSync(out, { recursive: true, force: true });
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--bench')) { composeBench(); process.exit(0); }
  const rs = [['the plane against its old form', composeUnits()], ['the frames of a moving scene', movedUnits()]];
  if (!process.argv.includes('--pure')) rs.push(['menu session', await menuSession()]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
