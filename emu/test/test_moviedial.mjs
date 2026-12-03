// The mode dial's Movie on E143's default path (control camapp 3 with S-TAKEPIC) and the audio port's RX
// (src/dev/audio.mjs, A-AUDIO-2; docs/hle-gaps/4.1.md 4.1.26):
//   movieDialSession  (E143, play sessions) the default turns the dial from P to Movie and back: no stop; at Movie
//                  MODE_EXPOSE reads 76 and AUD_MAIN's RX runs on the port: one start, 48 kHz 16-bit stereo, about one
//                  768-byte slot per 4 ms of lab time recorded as silence, no overrun and no late interrupt; the audio
//                  watchdog logs nothing (0x06106002, 0x06106005); the status lists A-AUDIO-2; the movie screen (two
//                  frames over 600 ms: its ISO item blinks) is camapp 1's but for the pixels the two already differ in
//                  at P (the histogram's, A-VSCHIST-3); back at P MODE_EXPOSE reads 3, RX has stopped (RX run cleared
//                  once, nothing recording) and records nothing more. The control (control camapp 1): the same dial
//                  positions with no RX start
//   movieDialControl  (E143) the default with the port's RX interrupt withheld (as the 4.1.25 probe that kept the RX
//                  words as storage): RX records two slots and overruns, and the audio watchdog logs 0x06106002 and
//                  0x06106005 and resets the camera through the SCPU window's +0xdc (0x500027aa, which the window's
//                  model refuses: the stop that probe saw)
//   node emu/test/test_moviedial.mjs [session|control]
import { fileURLToPath } from 'node:url';

const MODE_EXPOSE = 24, WD_MISSED = 0x06106002, WD_RESET = 0x06106005;

async function open(camapp, patch = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(camapp ? { camapp } : {}) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, port = lab.sim.m.devices.audio;
  if (patch) patch(port);
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const names = s.status().mode_dial_positions.map((p) => p.name);
  const dial = (name) => { s.switch_input('mode_dial', names.indexOf(name)); s.camapp.pump(); };
  const frame = () => Uint32Array.from(s.frame()[2]);
  // the distinct frames over 600 ms (an item blinking at Movie shows two)
  const frames = () => { const seen = new Map(); for (let i = 0; i < 6; i++) { const f = frame(); seen.set(Buffer.from(f.buffer).toString('base64'), f); idle(100); } return [...seen.values()]; };
  const wd = () => lab.kernel.errors.map(([c]) => c >>> 0).filter((c) => c === WD_MISSED || c === WD_RESET);
  return { pl, s, lab, port, idle, dial, frame, frames, wd };
}

const differing = (a, b) => { const d = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d.push(i); return d; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export async function movieDialSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const seen = {};
  for (const camapp of [null, '1']) {
    const tag = camapp ? 'control camapp 1' : 'the default';
    let x = null;
    try {
      x = await open(camapp);
      const { s, lab, port, idle, dial, frame, frames, wd } = x;
      idle(1000);
      const p0 = frame();
      ok(lab.get(MODE_EXPOSE) === 3, `${tag}: the session starts at P (MODE_EXPOSE ${lab.get(MODE_EXPOSE)})`);
      const t0 = lab.lab_time();
      dial('MOVIE'); idle(5000);
      const rx = port.status().rx, ms = (lab.lab_time() - t0) / 1e6;
      const movie = frames();
      ok(lab.get(MODE_EXPOSE) === 76 && s.status().gui === '0x0108', `${tag}: at Movie MODE_EXPOSE ${lab.get(MODE_EXPOSE)} (want 76), GUI ${s.status().gui}`);
      ok(movie.length === 2 && movie.every((f) => differing(p0, f).length > 1000), `${tag}: the movie screen is not P's, its ISO item blinking (${movie.length} distinct frames)`);
      if (!camapp) {
        ok(rx.starts === 1 && rx.running && rx.recording !== null && rx.format === 's16 stereo 48 kHz' && rx.overruns === 0 && rx.late === 0 && rx.slots > (ms - 1000) / 4 && rx.slots <= ms / 4 + 1,
          `${tag}: AUD_MAIN's RX runs, one 768-byte slot per 4 ms of lab time, no overrun (${ms} ms): ${JSON.stringify(rx)}`);
        ok(rx.bytes === rx.slots * 768, `${tag}: each RX slot 768 bytes written as silence: ${rx.bytes} bytes`);
        ok(wd().length === 0, `${tag}: the audio watchdog logs nothing: ${wd().map((c) => c.toString(16))}`);
        ok(x.pl.stand_ins_in_use().includes('A-AUDIO-2'), 'the status lists A-AUDIO-2');
      } else {
        ok(rx === undefined && port.rxStats.starts === 0 && !x.pl.stand_ins_in_use().includes('A-AUDIO-2'), `${tag}: the dial's Movie starts no RX: ${JSON.stringify(rx)}`);
      }
      seen[tag] = { p0, movie };
      dial('P'); idle(2000);
      const back = port.status().rx;
      idle(1000);
      const after = port.status().rx;
      ok(lab.get(MODE_EXPOSE) === 3, `${tag}: back at P MODE_EXPOSE ${lab.get(MODE_EXPOSE)}`);
      if (!camapp) ok(!back.running && back.recording === null && back.stops === 1 && after.slots === back.slots, `${tag}: back at P RX has stopped and records nothing more: ${JSON.stringify(back)} then ${after.slots} slots`);
      ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  const d = seen['the default'], c = seen['control camapp 1'];
  if (d && c) {
    const atP = differing(d.p0, c.p0);
    const matched = d.movie.map((f) => c.movie.findIndex((g) => same(differing(f, g), atP)));
    ok(atP.length > 0 && matched.length === 2 && matched.every((k) => k >= 0) && matched[0] !== matched[1],
      `each of the default's movie frames is one of camapp 1's but for the ${atP.length} pixels the two differ in at P: ${matched}`);
  }
  return { checks, bad };
}

export async function movieDialControl() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = 'the port\'s RX interrupt withheld';
  let x = null;
  try {
    x = await open(null, (port) => { port.pending = () => (port.txStatus & port.reg[0x50 >> 2]) !== 0; });
    const { port, idle, dial, wd } = x;
    idle(1000);
    dial('MOVIE');
    let stop = null;
    try { idle(5000); } catch (e) { stop = e.message; }
    const rx = port.status().rx, w = wd();
    ok(rx.slots === 2 && rx.overruns === 1, `${tag}: RX records its two armed slots and overruns: ${JSON.stringify(rx)}`);
    ok(w.length === 2 && w[0] === WD_MISSED && w[1] === WD_RESET, `${tag}: the audio watchdog logs 0x06106002 then 0x06106005: ${w.map((c) => c.toString(16))}`);
    ok(stop !== null && /disasm 0x500027aa/.test(stop) && /scpu UNKNOWN read 0x98e000dc/.test(stop),
      `${tag}: the session stops at the watchdog's reset, the SCPU window's +0xdc read: ${stop?.split('\n').filter((l) => /stopped|scpu UNKNOWN/.test(l)).join(' | ').slice(0, 300)}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const parts = { session: movieDialSession, control: movieDialControl };
  const run = which === 'all' ? Object.keys(parts) : [which];
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_moviedial.mjs: ${k}: not session or control`); process.exit(2); }
    const r = await parts[k]();
    console.log(`the mode dial's Movie (E143) ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
