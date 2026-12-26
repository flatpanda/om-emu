// A burst drive's S2 (src/lab/take.mjs H-TAKEPROXY, S-UHSCAP; docs/hle-gaps/4.3.md 4.3.72, 4.3.78): TAKE_PROXY (task 120, entry
// 0x503a9880) runs natively and TAKE_MAIN's StlUhs takes its frames from the camera driver's stand-in. The drive is set
// through its setting group (store 3265, the record by its value read from the body's descriptor), since E147's drive
// key is not wired; on the process's model (OM_EMU_MODEL), E146 and E147 with control camapp 3 and CPUs 2 and 3 native
//   burstSession   SH1 (the drive's value 40): S2 held 400 ms takes several pictures, each with its file on the card, the scene
//                  of its own release;
//                  TAKE_PROXY takes TAKE_PROXY_EXEC's command 0x80000000 and answers it itself (status 0 to TAKE_IMDFUNC,
//                  posted by the task); TAKE_MAIN is back in state 0 with nothing pending after the releases, the request
//                  is closed and each shot had TAKE_PROXY's event once; then drive 0 and one shot takes one picture
//   burstSession(SH2)  the same at SH2 (41), whose request has the event 0x200 and the AE's planes too (4.3.78)
//   burstSh2Controls  the mutant uhs-all-slots (events for the plane 0xa00 too, which SH2's request has no packet for): the
//                  first frame never ends, so the second picture's shot has no record of TAKE's and the session stops (at the
//                  fill's check, on E147 at the shot's flags);
//                  and the mutant no-uhsae (the AE planes' starts without the driver's result): S2 held 2.5 s, EXP finds no
//                  frame to evaluate and EXP_MOVIE gives up after 2 s (its error record is where the lab stops)
//   burstSh2Long   S2 held 2.5 s at SH2: EXP completes the evaluation of the frames, each once (4.3.87), the burst goes on past
//                  the 2 s, each picture has its file and TAKE_MAIN ends in state 0; the same with Pro Capture SH2 (43),
//                  whose request starts at S1: S1 held 2.5 s, then S2
//   burstControl   the mutant no-takeproxy (the task not started, the lab until 4.3.72): the same S2 stops the session at
//                  TAKE_MAIN's synchronous request to queue 0xc5, no picture taken
//   burstProCapture Pro Capture SH1 (the drive's value 42), chosen with the Drive button and the main dial (E147, whose
//                  Drive button is not wired: by the setter, then the menu opened and closed): S1 held 500 ms runs
//                  frames and takes no picture; S2 held 400 ms posts the shots kept before it and further ones, each a
//                  file; every request has its reply, TAKE_MAIN is back in state 0, PLAY opens
//   burstProCaptureControl  the drive's setting written alone: the application keeps its base sequence and asks with command
//                  11 and 12s, and S2 stops by name at StlUhs's request, no frame started and no picture taken (in the
//                  slice after the key: TAKE waits for WB_MOV's reply from CPU 2 before it)
//   liveNd         (E143, E146) Live ND in mode S at step 3: S2 stops under Live ND's own name in the state DigitalNd,
//                  which asks for 8 frames; with the
//                  setting off, one picture
//   node emu/test/test_takeproxy.mjs [burst|sh2|sh2long|control|sh2control|procapture|procontrol|livend]
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';

const DRIVE = 3265, SINGLE = 0, SH1 = 40, SH2 = 41, PRO_CAPTURE_SH1 = 42, PRO_CAPTURE_SH2 = 43, LIVE_ND = 1679, LIVE_ND_STEP = 1680, KEYED = MODEL !== 'E147';
const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };
const START = 0x80000000, SHOT = 0x80000007, PICTURE = 0x0408003B;
const MAIN_STATE = A(0x62A3F018), MAIN_PENDING = MAIN_STATE + 0x24;     // and two more words (docs/hle-gaps/4.1.md 4.1.10)
const AE_DONE = A(0x5056FB09), AE_GIVE_UP = A(0x5056BAC5);    // EXP: a frame's evaluation is complete; EXP_MOVIE's wait has ended without one
const h8 = (v) => '0x' + (v >>> 0).toString(16);

async function open(extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PlaySession } = await import('../src/lab/play.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const card = new SdCard();
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, ...extra }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, take = ca.take;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  // the drive by its value: the group's record; the setter from a burst back to 0 reads more settings than the play's
  // budget (test_audio.mjs), raised for this call
  const drive = (value) => {
    const sim = lab.sim, d = lab.descriptor(DRIVE), b = sim.read(d.address + 12, 4), elem = b[2] | b[3] << 8, n = (b[0] | b[1] << 8) / elem;
    const at = sim.u32(d.address + 4) >>> 0, table = sim.u32(d.address + 8) >>> 0;
    const i = Array.from({ length: n }, (_, k) => sim.u32(table + 4 * k) >>> 0).indexOf(value), hooks = PlaySession.SET_HOOKS;
    if (i < 0) throw new Error(`the drive group has no record of the value ${value}`);
    PlaySession.SET_HOOKS = 20000;
    try { s.set_group(DRIVE, Array.from({ length: elem / 4 }, (_, k) => sim.u32(at + elem * i + 4 * k) >>> 0)); } finally { PlaySession.SET_HOOKS = hooks; }
    ca.pump(); idle(500);
    return lab.get(DRIVE);
  };
  const key = (k, dir, ms) => { s.key(k, dir); ca.pump(); idle(ms); };
  const release = (held) => { key('s1', 'down', 600); key('s2', 'down', held); s.key('s2', 'up'); ca.pump(); key('s1', 'up', 4000); };
  const main = () => [lab.sim.u32(MAIN_STATE) & 0xFFFF, ...[0, 4, 8].map((k) => lab.sim.u32(MAIN_PENDING + k) >>> 0)];
  const files = () => { const v = openVolume((lba, n) => card.read(lba, n)), d = v.find('DCIM/100OMSYS'); return d ? v.list(d).filter((e) => /^P\d{7}\.JPG$/.test(e.name) && e.size > 0).map((e) => e.name) : []; };
  return { pl, s, lab, ca, take, idle, drive, release, main, files };
}
const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); return !!c; }, get checks() { return checks; } }; };

export async function burstSession(drive = SH1) {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await open();
    const { pl, ca, take } = x;
    ok(take.proxy_tid === 120, `TAKE_PROXY runs (task ${take.proxy_tid})`);
    ok(x.drive(drive) === drive, `the drive reads ${x.lab.get(DRIVE)}, the burst's ${drive}`);
    pl.run_input({ type: 'scene', change: { liveview: true } }); ca.pump(); x.idle(300);
    const r0 = take.requests.length;
    x.release(400);
    const rq = take.requests.slice(r0), n = ca.card_images(), files = x.files();
    ok(n >= 2 && files.length === n && new Set(files).size === n, `S2 held 400 ms takes at least two pictures, each a file: ${n}, ${files.join(' ')}`);
    const views = ca.images.map((im) => im.release);
    ok(new Set(views).size === n && views.every((v) => ca.views.get(v)), `each picture is its own release's scene: ${views.join(' ')}`);
    const asked = rq.findIndex((q) => q.task === 'TAKE_MAIN' && q.name === 'TAKE_PROXY_EXEC' && (q.command >>> 0) === START && q.sync);
    const took = rq.findIndex((q, k) => k > asked && q.dir === 'in' && q.task === 'TAKE_PROXY' && q.queue === 'TAKE_PROXY_EXEC' && (q.command >>> 0) === START);
    const reply = rq.find((q, k) => k > took && q.task === 'TAKE_PROXY' && q.name === 'TAKE_IMDFUNC');
    ok(asked >= 0 && took > asked && reply?.status === 0 && /^native/.test(reply.answer ?? ''), `TAKE_MAIN's command ${h8(START)} is taken and answered by the task: asked ${asked}, taken ${took}, ${JSON.stringify(reply ?? null)}`);
    const shots = rq.filter((q) => q.task === 'TAKE_PROXY' && (q.event >>> 0) === PICTURE).map((q) => q.parameter);
    // (a shot's record, and its id with it, is used again once its picture is written: the sixth picture's id is the first's, X)
    const told = rq.filter((q) => q.task === 'TAKE_MAIN' && q.name === 'TAKE_PROXY_EXEC' && (q.command >>> 0) === SHOT).map((q) => q.parameter);
    ok(shots.length === n && shots.join() === told.join(), `TAKE_PROXY's event ${h8(PICTURE)} once for each picture, with the shots TAKE_MAIN's command ${h8(SHOT)} names, in its order: ${shots.join(' ')}, named ${told.join(' ')}`);
    ok(take.uhs === null && take.uhs_frames >= n, `the driver's request is closed after ${take.uhs_frames} frames`);
    ok(x.main().every((v) => v === 0), `TAKE_MAIN is in state 0 with nothing pending: ${x.main().map(h8).join(' ')}`);
    const used = pl.stand_ins_in_use();
    ok(['H-TAKEPROXY', 'S-UHSCAP'].every((l) => used.includes(l)), `the session lists H-TAKEPROXY and S-UHSCAP: ${used.filter((l) => /TAKEP|UHS/.test(l)).join(' ')}`);
    ok(x.drive(SINGLE) === SINGLE, `the drive reads ${x.lab.get(DRIVE)} again`);
    x.release(600);
    ok(ca.card_images() === n + 1 && x.files().length === n + 1 && x.main().every((v) => v === 0), `a single shot after the burst takes one picture: ${ca.card_images()} from ${n}, TAKE_MAIN ${x.main().map(h8).join(' ')}`);
  } catch (e) { ok(false, `${e.message.slice(0, 800)}`); }
  x?.pl.close_session();
  return t;
}

export const burstSh2 = () => burstSession(SH2);

export async function burstControl() {
  const t = tester(), { ok } = t;
  let x = null, stop = null;
  try {
    x = await open({ x_mutant: 'no-takeproxy' });
    ok(x.take.proxy_tid === null && !x.pl.stand_ins_in_use().includes('H-TAKEPROXY'), `no-takeproxy: TAKE_PROXY is not started (${x.take.proxy_tid})`);
    x.drive(SH1);
    try { x.release(400); } catch (e) { stop = e.message; }
    ok(/TAKE_MAIN asks TAKE_PROXY_EXEC \(queue 0xc5\) command 2147483648 synchronously/.test(stop ?? ''), `no-takeproxy: S2 stops at TAKE_MAIN's request: ${(stop ?? 'no stop').slice(0, 300)}`);
    ok(x.ca.card_images() === 0, `no-takeproxy: no picture: ${x.ca.card_images()}`);
  } catch (e) { ok(false, `no-takeproxy: ${e.message.slice(0, 800)}`); }
  try { x?.pl.close_session(); } catch { /* the session has stopped */ }
  return t;
}

const watchAe = ({ lab }) => {
  const n = { done: 0, gave_up: 0, frames: [] };
  lab.observe(AE_DONE, (l, r) => { n.done += 1; n.frames.push(r.a0 >>> 0); }, 'test: a frame evaluated');
  lab.observe(AE_GIVE_UP, () => { n.gave_up += 1; }, 'test: no evaluation in 2 s');
  return n;
};

export async function burstSh2Long() {
  const t = tester(), { ok } = t;
  for (const [what, value] of [['SH2', SH2], ['Pro Capture SH2', PRO_CAPTURE_SH2]]) {
    let x = null;
    try {
      x = await open();
      const { s, ca, take, idle, lab } = x, step = (k, dir, ms) => { s.key(k, dir); ca.pump(); idle(ms); };
      const drive = value === SH2 ? x.drive(value) : pick(x, value);
      ok(drive === value, `${what}: the drive reads ${drive}, ${value}`);
      const ae = watchAe(x);
      if (value === SH2) x.release(2500);
      else { step('s1', 'down', 2500); step('s2', 'down', 400); step('s2', 'up', 0); step('s1', 'up', 4000); }
      const n = ca.card_images(), files = x.files(), f = take.uhs_frames;
      ok(ae.gave_up === 0 && ae.done > 10 && ae.done >= f - 2 && ae.done <= f, `${what}: EXP completes the evaluation of each frame: ${ae.done} of ${f}, ${ae.gave_up} given up`);
      ok(ae.frames.every((v, k) => k === 0 || v !== ae.frames[k - 1]), `${what}: no frame of the ring is evaluated twice in a row: ${ae.frames.map(h8).join(' ')}`);
      ok(n > 2 && files.length === n && new Set(files).size === n, `${what}: each picture is a file: ${n}, ${files.length}`);
      ok(take.uhs === null && x.main().every((v) => v === 0), `${what}: the request is closed and TAKE_MAIN in state 0 with nothing pending: ${x.main().map(h8).join(' ')}`);
    } catch (e) { ok(false, `${what}: ${e.message.slice(0, 800)}`); }
    try { x?.pl.close_session(); } catch { /* the session has stopped */ }
  }
  return t;
}

export async function burstSh2Controls() {
  const t = tester(), { ok } = t;
  for (const [what, extra, held, re] of [
    ['uhs-all-slots', { x_mutant: 'uhs-all-slots' }, 400, /^S-TAKEPIC: (TAKE_MAIN's shot-record fill 0x[0-9a-f]+ left the record's|the application's shot \d+ has the flags 0x0, no record)/],
    ['no-uhsae', { x_mutant: 'no-uhsae' }, 2500, /./]]) {
    let x = null, stop = null;
    try {
      x = await open(extra);
      x.drive(SH2);
      const ae = watchAe(x);
      try { x.release(held); } catch (e) { stop = e.message; }
      ok(re.test(stop ?? ''), `${what}: the session stops: ${(stop ?? 'no stop').slice(0, 300)}`);
      if (held < 2000) continue;
      ok(ae.done === 0 && ae.gave_up === 1, `${what}: no frame is evaluated and EXP_MOVIE gives up once: ${JSON.stringify(ae)}`);
      ok(x.ca.card_images() > 2, `${what}: the pictures before the stop are on the card: ${x.ca.card_images()}`);
    } catch (e) { ok(false, `${what}: ${e.message.slice(0, 800)}`); }
    try { x?.pl.close_session(); } catch { /* the session has stopped */ }
  }
  return t;
}

// the application changes its sequence object for a drive when the Drive button's panel or a menu closes the live view
const pick = (x, value) => {
  const { s, ca, idle, lab } = x, press = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
  if (!KEYED) { x.drive(value); press('menu', 800); press('menu', 1500); return lab.get(DRIVE); }
  press('drive', 300);
  for (let k = 0; k < 40 && lab.get(DRIVE) !== value; k++) { s.dial_input('main', 1); ca.pump(); idle(300); }
  press('ok', 1500);
  return lab.get(DRIVE);
};

export async function burstProCapture() {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await open();
    const { s, ca, take, idle, lab } = x, step = (k, dir, ms) => { s.key(k, dir); ca.pump(); idle(ms); };
    const drive = pick(x, PRO_CAPTURE_SH1);
    ok(drive === PRO_CAPTURE_SH1, `the drive reads ${drive}, Pro Capture SH1's ${PRO_CAPTURE_SH1}`);
    const r0 = take.requests.length, burst = ca.takepic_burst_picture.bind(ca), at = [];
    ca.takepic_burst_picture = (shot) => { at.push(take.uhs_frames); return burst(shot); };
    step('s1', 'down', 500);
    const kept = take.uhs_frames;
    ok(kept >= 3 && at.length === 0 && ca.card_images() === 0, `S1 held 500 ms runs frames and takes no picture: ${kept} frames, ${at.length} shots, ${ca.card_images()} pictures`);
    step('s2', 'down', 400); step('s2', 'up', 0); step('s1', 'up', 4000);
    const rq = take.requests.slice(r0), n = ca.card_images(), files = x.files(), before = at.filter((f) => f <= kept).length;
    ok(before >= 2 && n > before, `S2 posts shots kept before it and takes further ones: ${before} of ${n} pictures by the frame ${kept}`);
    ok(files.length === n && at.length === n && new Set(files).size === n, `each shot is one picture and one file: ${at.length} shots, ${n} pictures, ${files.join(' ')}`);
    const asked = rq.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.token), commands = asked.map((q) => q.command);
    ok(commands.includes(18) && !commands.includes(11) && !commands.includes(12), `the application asks with command 18: ${commands}`);
    const replies = asked.map((q) => rq.filter((o) => o.dir === 'out' && o.task === 'TAKE_MAIN' && o.queue === q.reply && o.token === q.token).map((o) => o.status).join('+'));
    ok(replies.every((v) => v === '0'), `each request of the application has one reply of status 0: ${replies.join(' ')} for ${commands}`);
    ok(take.uhs === null && x.main().every((v) => v === 0), `the driver's request is closed and TAKE_MAIN is in state 0 with nothing pending: ${x.main().map(h8).join(' ')}`);
    step('play', 'down', 150); step('play', 'up', 2500);
    ok(/SS_PLAY/.test(s.status().gui_name), `PLAY opens: ${s.status().gui_name}`);
  } catch (e) { ok(false, `Pro Capture SH1: ${e.message.slice(0, 800)}`); }
  try { x?.pl.close_session(); } catch { /* the session has stopped */ }
  return t;
}

export async function burstProCaptureControl() {
  const t = tester(), { ok } = t;
  let x = null, stop = null;
  try {
    x = await open();
    ok(x.drive(PRO_CAPTURE_SH1) === PRO_CAPTURE_SH1, `the drive reads ${x.lab.get(DRIVE)}, Pro Capture SH1's ${PRO_CAPTURE_SH1}`);
    try { x.release(400); } catch (e) { stop = e.message; }
    ok(/^(?:idle slice to \d+ ns: )?S-UHSCAP: .*commands 12: the application still runs its base sequence, not Pro Capture's/.test(stop ?? ''), `the drive's setting alone: S2 stops by name: ${(stop ?? 'no stop').slice(0, 300)}`);
    ok(x.take.uhs_frames === 0 && x.ca.card_images() === 0, `the drive's setting alone: no frame and no picture: ${x.take.uhs_frames} ${x.ca.card_images()}`);
  } catch (e) { ok(false, `the drive's setting alone: ${e.message.slice(0, 800)}`); }
  try { x?.pl.close_session(); } catch { /* the session has stopped */ }
  return t;
}

export async function liveNd() {
  const t = tester(), { ok } = t;
  const { PlaySession } = await import('../src/lab/play.mjs');
  if (!KEYED) return t;                                 // (E147: the same setting there leads to an ordinary picture, X)
  for (const on of [1, 0]) {
    let x = null, stop = null;
    try {
      x = await open();
      const { s, ca, idle, lab, take } = x, press = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
      const names = s.status().mode_dial_positions.map((p) => p.name);
      s.switch_input('mode_dial', names.indexOf('S')); ca.pump(); idle(1500);
      const hooks = PlaySession.SET_HOOKS;
      PlaySession.SET_HOOKS = 20000;                    // (as the drive's setter)
      try { if (on) s.step(`SET:${LIVE_ND_STEP}=3`); s.step(`SET:${LIVE_ND}=${on}`); } finally { PlaySession.SET_HOOKS = hooks; }
      ca.pump(); idle(500);
      press('menu', 800); press('menu', 1500);
      ok(lab.get(LIVE_ND) === on, `Live ND reads ${lab.get(LIVE_ND)}, ${on}`);
      try { x.release(400); } catch (e) { stop = e.message; }
      if (on) {
        ok(/^(?:idle slice to \d+ ns: )?S-UHSCAP: Live ND: TAKE_MAIN's state DigitalNd \(31\) asks for 8 frames .*0x00000100: 0x[0-9a-f]+ mask 0x00002000.*0x100 with the bit 0x2000/.test(stop ?? ''), `Live ND: S2 stops by its own name: ${(stop ?? 'no stop').slice(0, 400)}`);
        ok(x.main()[0] === 31 && take.uhs_frames === 0 && ca.card_images() === 0, `Live ND: TAKE_MAIN in state 31, no frame, no picture: ${x.main()[0]} ${take.uhs_frames} ${ca.card_images()}`);
      } else ok(stop === null && ca.card_images() === 1 && x.main().every((v) => v === 0), `Live ND off: one picture: ${stop?.slice(0, 300) ?? ca.card_images()}`);
    } catch (e) { ok(false, `Live ND ${on}: ${e.message.slice(0, 800)}`); }
    try { x?.pl.close_session(); } catch { /* the session has stopped */ }
  }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all', parts = { burst: burstSession, sh2: burstSh2, sh2long: burstSh2Long, control: burstControl, sh2control: burstSh2Controls, procapture: burstProCapture, procontrol: burstProCaptureControl, livend: liveNd };
  if (which !== 'all' && !parts[which]) { console.error(`test_takeproxy.mjs: ${which}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    const r = await parts[k]();
    console.log(`a burst drive with TAKE_PROXY native on ${MODEL}, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
