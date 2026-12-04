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
//   movieRecSession  (E143) REC at the dial's Movie on the default (docs/hle-gaps/4.3.md 4.3.44): the press reaches the
//                  shooting sequence as MovieOn (829, phase 101), which enters MOV_READY (113); the movie recorder's
//                  prepare sends TAKE_EXEC its synchronous command 2 (api_movie API 0x50017), which S-MODACK answers
//                  E_OK with TAKE_MAIN not running, and no RecReady (344) follows: no recorder start, no api_movie
//                  start or stop (TAKE_FUNC 30 / 31), no RECORDING_MOVIE function direct, no recording time, no file
//                  on the card. A second REC is MovieOn and MovieOff (900) in 113, and the sequence stays in 113: back
//                  at P a full shot takes no picture. The session runs on, S-RELSEQ not among its stand-ins. The
//                  control (control camapp 1): S-RELSEQ's recording (RECORDING_MOVIE at the first press, its
//                  recording time off S-CARD's movie time), no file on the card either, and a picture at P after it
//   node emu/test/test_moviedial.mjs [session|control|rec]
import { fileURLToPath } from 'node:url';

const MODE_EXPOSE = 24, WD_MISSED = 0x06106002, WD_RESET = 0x06106005;
// E143's addresses (disassembly notation) for movieRecSession: the shooting sequence's dispatch after its phase read
// (CmpShc_ShootingSequenceBase 0x50c5b2d4: d3 the phase, the halfword at sp+16 the event id), the recorder's start
// (CapMov_MovieRecorderSLR 0x50bf1aad, which calls api_movie's start through 0x50bf1874), api_movie's start and stop
// (0x503f1a00 / 0x503f1af9: TAKE_FUNC commands 30 / 31). The application's function direct is S-RELSEQ's observer's
// (an observer here would replace it): its ids come from the camapp log's 'func' lines
const SEQ_PHASE_EVENT = 0x50c5b313, REC_START = 0x50bf1aad, MOVIE_START = 0x503f1a00, MOVIE_STOP = 0x503f1af9;
const MOVIE_ON = 829, MOVIE_OFF = 900, REC_READY = 344, PHASE_STILL = 101, PHASE_MOV_READY = 113;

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

export async function movieRecSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openVolume } = await import('../refs/volume.mjs');
  for (const camapp of [null, '1']) {
    const tag = camapp ? 'control camapp 1' : 'the default';
    let x = null;
    try {
      x = await open(camapp);
      const { s, lab, idle, dial } = x, ca = s.camapp;
      const seq = [], hits = { start: 0, mstart: 0, mstop: 0 }, log = [];
      let last = null;
      lab.observe(SEQ_PHASE_EVENT, (l, r) => { last = r.d3 >>> 0; seq.push([last, lab.sim.u32((r.sp >>> 0) + 16) & 0xFFFF]); }, 'test: the sequence\'s phase and event');
      lab.observe(REC_START, () => { hits.start += 1; }, 'test: the recorder\'s start');
      lab.observe(MOVIE_START, () => { hits.mstart += 1; }, 'test: api_movie\'s start');
      lab.observe(MOVIE_STOP, () => { hits.mstop += 1; }, 'test: api_movie\'s stop');
      const own = ca.take_log.bind(ca);
      ca.take_log = () => { const o = own(); log.push(...o); return o; };
      const drain = () => { log.push(...ca.log.splice(0)); return log.splice(0); };
      const files = () => {
        const v = openVolume((lba, n) => s.storage.card.read(lba, n)), out = [];
        const walk = (dir, at) => { for (const e of v.list(dir)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster, `${at}${e.name}/`); else out.push(`${at}${e.name} ${e.size}`); } };
        walk(undefined, '');
        return out;
      };
      const rec = () => { s.key('rec', 'down'); s.camapp.pump(); idle(100); s.key('rec', 'up'); s.camapp.pump(); };
      const phase = () => last;
      idle(1000);
      dial('MOVIE'); idle(1500);
      drain(); seq.length = 0;
      const before = files();
      rec(); idle(3000);
      const first = seq.splice(0), l1 = drain(), rec1 = s.status().camapp?.recording_s ?? null;
      rec(); idle(2000);
      const second = seq.splice(0), l2 = drain(), after = files(), st = s.status().camapp;
      const funcs = [...l1, ...l2].filter(([k]) => k === 'func').map(([, d]) => Number(d.replace('function direct ', '')));
      ok(same(after, before), `${tag}: no file is written to the card: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
      if (!camapp) {
        const on = first.findIndex(([p, e]) => p === PHASE_STILL && e === MOVIE_ON);
        ok(on >= 0 && first.slice(on + 1).every(([p]) => p === PHASE_MOV_READY) && phase() === PHASE_MOV_READY,
          `${tag}: REC is MovieOn in phase 101, then MOV_READY (113) to the end: ${JSON.stringify(first.filter(([, e]) => e !== 944).slice(0, 8))}`);
        const sync = l1.filter(([k, d]) => k === 'sync' && /^queue 90 cmd 2 from .*disasm 0x503ec117/.test(d));
        ok(sync.length === 1, `${tag}: the recorder's prepare sends TAKE_EXEC (90) its synchronous command 2, answered by S-MODACK: ${JSON.stringify(l1.filter(([k]) => k === 'sync'))}`);
        ok([...first, ...second].every(([, e]) => e !== REC_READY) && hits.start === 0 && hits.mstart === 0 && hits.mstop === 0 && funcs.length === 0,
          `${tag}: no RecReady (344), no recorder start, no api_movie start or stop, no function direct: ${JSON.stringify(hits)}, functions ${funcs}`);
        ok(rec1 === null && st.recording_s === null && st.card_used_s === 0, `${tag}: no recording time: ${rec1}, ${st.recording_s}, ${st.card_used_s} s used`);
        ok(second.some(([p, e]) => p === PHASE_MOV_READY && e === MOVIE_ON) && second.some(([p, e]) => p === PHASE_MOV_READY && e === MOVIE_OFF) && phase() === PHASE_MOV_READY,
          `${tag}: the second REC is MovieOn and MovieOff in 113, the sequence stays there: ${JSON.stringify(second.filter(([, e]) => e !== 944).slice(0, 8))}`);
        const used = x.pl.stand_ins_in_use();
        ok(used.includes('S-MODACK') && used.includes('A-AUDIO-2') && !used.includes('S-RELSEQ'), `${tag}: the stand-ins: S-MODACK, A-AUDIO-2, no S-RELSEQ`);
      } else {
        ok(funcs[0] === 27 && funcs.every((f) => f === 27) && rec1 >= 2.5 && st.recording_s === null && st.card_used_s >= 2.5 && x.pl.stand_ins_in_use().includes('S-RELSEQ'),
          `${tag}: S-RELSEQ's recording: functions ${funcs}, ${rec1} s recording, then ${st.recording_s}, ${st.card_used_s} s used`);
      }
      // back at P: a full shot
      dial('P'); idle(1500);
      const n0 = ca.card_images();
      s.key('s1', 'down'); s.camapp.pump(); idle(600); s.key('s2', 'down'); s.camapp.pump(); idle(700);
      s.key('s2', 'up'); s.camapp.pump(); s.key('s1', 'up'); s.camapp.pump(); idle(2000);
      const pics = ca.card_images() - n0;
      if (!camapp) ok(pics === 0 && phase() === PHASE_MOV_READY, `${tag}: back at P the sequence is still in MOV_READY and a full shot takes no picture: ${pics}, phase ${phase()}`);
      else ok(pics === 1, `${tag}: back at P a full shot takes a picture: ${pics}`);
      ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
    x?.pl.close_session();
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const parts = { session: movieDialSession, control: movieDialControl, rec: movieRecSession };
  const run = which === 'all' ? Object.keys(parts) : [which];
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_moviedial.mjs: ${k}: not session, control or rec`); process.exit(2); }
    const r = await parts[k]();
    console.log(`the mode dial's Movie (E143) ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
