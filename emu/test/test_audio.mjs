// The lab's audio output (src/lab/audio.mjs), S-SHUTTERSND (src/lab/shuttersnd.mjs) and the AF beep (S-AFLOCK,
// src/lab/camapp.mjs; H-UIOUTSTART, src/lab/play.mjs; S-SOUNDRES, src/lab/soundres.mjs; the audio hardware,
// src/lab/audiohw.mjs):
//   audioUnits    without firmware: an event's checks; a session's queue (AudioOut: take, the full queue's drop);
//                 the rings (AudioRing: numbering, a copy's numbers, what after N gives and drops); the samples as
//                 little-endian bytes and GET /api/audio's document; the Player's publish_audio (one batch per call,
//                 numbered across sessions, nothing without a host that plays sound, a replay's dropped); the
//                 router's /api/audio (after=-1 at once, a long poll answered by the next event, a bad after refused);
//                 the browser page's answer of the same route from what the Worker posted; the clicks (deterministic,
//                 their lengths at two rates, within full scale, loud at the start and silent at the end, open and
//                 close different) and the stand-in's two events; the shutter mode's gate (0 both clicks, 2 none, 1
//                 refused, no Standby the mechanical shutter) and shutterModeSite on made-up Standby bytes
//   audioSession  E143 (E146, E147: OM_EMU_MODEL) in a headless Player whose host plays sound: S1 then S2 emits
//                 exactly one open and one close click, spaced by the shutter time in use (1/125 s without S-SCENE,
//                 S-SCENE's with its live view on), the status lists S-SHUTTERSND; TAKE's shutter mode read 0 at the
//                 default drive, 2 at silent single (drive 30, set in a fresh session) with no click, S-SHUTTERSND not
//                 listed there; a Player without the host's onAudio has no sound and does not list it
//   afBeepSession E143 with the defaults (--audio auto: on; the native lens), the AF beep end to end: the status
//                 lists the chain's stand-ins and S-RESNAND serves S-SOUNDRES's lab-made area; each of two half presses
//                 in focus makes one sound request to UI_OUT (play, sound 0, volume 60) and PCM events of source
//                 'native' on the host's audio output, back to back, whose samples are the lab-made beep's sample for
//                 sample (the direct play: no gain stage), starting within 250 ms of lab time after S1 down, then
//                 UI_OUT's release (post_end, command_play_end, the player's close) once and the port idle; S-AFLOCK's
//                 take status while S1 is held; without S-AFLOCK, and with the beep Off (SET:1037=0, which sets 18),
//                 no request and no sound; S2 still gives S-SHUTTERSND's two clicks beside the half press's beep;
//                 --audio off keeps the sound area erased and has no audio hardware; there, and on a host without
//                 env.nand (H-RESINIT skipped, the audio hardware on), two half presses make one UI_OUT request each,
//                 no native sound, and the session runs on
//   afBeepNativeSession the default path of E143, E146 and E147 (control camapp 3 with S-TAKEPIC): two half presses in focus, one
//                 sound request and one beep each through S-AFRESULT's AF state, the rest of the AF lock native and
//                 the beep re-armed at S1 up with no CBS_AF_LOCK; none without the AF state or with the beep Off
//   afNotInFocusSession the default path of E143, E146 and E147, S-SCENE's chart nearer than the minimum focus distance: the not-in-focus
//                 publish, END_FOCUS natively, the GUI's focus icon state 171 with 2 and no beep; S2 releases (the
//                 lab's); the control in focus: 171 with 1 and one beep
//   node emu/test/test_audio.mjs [--session | --shutter | --beep]
//   --shutter runs the units and audioSession only, on the body OM_EMU_MODEL names (E146 and E147 from test.mjs:
//   the gate's shutter mode word placed by the port there); --beep afBeepNativeSession and afNotInFocusSession only, on
//   that body too (docs/hle-gaps/4.5.md 4.5.6); afBeepSession is E143's
import { audioEvent, AudioOut, AudioRing, AudioError, audioDoc, pcmBytes, AUDIO_PENDING } from '../src/lab/audio.mjs';
import { shutterClick, ShutterSound, shutterModeSite, STANDBY, SHUTTER_RATE, CLICK_S, STAND_IN } from '../src/lab/shuttersnd.mjs';
import { runtime } from '../src/lab/hle.mjs';
import { MODEL } from '../src/fw/model.mjs';
import { FirmwareError } from '../src/lab/errors.mjs';
import { base64Bytes } from '../src/util/bytes.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e instanceof cls) return true; throw e; } };
const ev = (o = {}) => ({ t_lab_ns: 1000, rate: 48000, channels: 1, samples: Int16Array.of(1, -2, 3), source: 'test', ...o });

export async function audioUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // the event's checks
  ok(audioEvent(ev()).frames === 3 && audioEvent(ev({ channels: 2, samples: new Int16Array(4) })).frames === 2, 'frames: samples over channels');
  for (const [o, what] of [[{ t_lab_ns: -1 }, 'a negative time'], [{ t_lab_ns: 1.5 }, 'a time that is not an integer'], [{ rate: 4000 }, 'a rate below 8000'],
    [{ rate: 44100.5 }, 'a rate that is not an integer'], [{ channels: 3 }, 'three channels'], [{ samples: [1, 2] }, 'samples that are not an Int16Array'],
    [{ samples: new Int16Array(0) }, 'no samples'], [{ channels: 2, samples: new Int16Array(3) }, 'a half frame'],
    [{ samples: new Int16Array(48000 * 10 + 1) }, 'more than 10 s'], [{ source: '' }, 'an empty source'], [{ source: 'x'.repeat(65) }, 'a source of 65 characters']]) {
    ok(throwsAs(() => audioEvent(ev(o)), AudioError), `audioEvent refuses ${what}`);
  }
  // a session's queue
  const out = new AudioOut();
  ok(out.take() === null, 'an empty queue takes null');
  out.emit(ev({ t_lab_ns: 1 })); out.emit(ev({ t_lab_ns: 2 }));
  const t = out.take();
  ok(t?.length === 2 && t[0].t_lab_ns === 1 && t[1].t_lab_ns === 2 && out.take() === null && out.emitted === 2, 'take: the queued events in order, then an empty queue');
  for (let i = 0; i < AUDIO_PENDING + 3; i++) out.emit(ev({ t_lab_ns: i }));
  const full = out.take();
  ok(full.length === AUDIO_PENDING && full[0].t_lab_ns === 3 && out.dropped === 3, `a full queue drops its oldest: ${full.length}, first ${full[0].t_lab_ns}, dropped ${out.dropped}`);
  // the rings
  const ring = new AudioRing(4);
  ring.add([audioEvent(ev()), audioEvent(ev())]);
  ok(ring.seq === 2 && ring.events.map((e) => e.seq).join() === '1,2', 'add numbers from 1');
  ring.add([1, 2, 3, 4].map(() => audioEvent(ev())));
  const a0 = ring.after(0), a5 = ring.after(5), a6 = ring.after(6);
  ok(a0.events.map((e) => e.seq).join() === '3,4,5,6' && a0.dropped === 2, `after 0 with 4 kept of 6: ${JSON.stringify([a0.events.map((e) => e.seq), a0.dropped])}`);
  ok(a5.events.length === 1 && a5.dropped === 0 && a6.events.length === 0 && a6.dropped === 0, 'after 5: the sixth; after 6: nothing');
  const copy = new AudioRing();
  copy.insert(a0.events);
  ok(copy.seq === 6 && throwsAs(() => copy.insert([{ seq: 6 }]), AudioError), 'insert keeps the numbers and refuses one out of order');
  // the bytes and the document
  ok(Array.from(pcmBytes(Int16Array.of(1, -2, 0x1234))).join() === '1,0,254,255,52,18', 'samples as little-endian bytes');
  const r1 = new AudioRing();
  r1.add([audioEvent(ev({ samples: Int16Array.of(-32768, 32767, 7) }))]);
  const doc = audioDoc(r1, 0), b = base64Bytes(doc.events[0].pcm);
  ok(doc.seq === 1 && doc.events[0].frames === 3 && doc.events[0].source === 'test' && b !== null &&
    new DataView(b.buffer).getInt16(0, true) === -32768 && new DataView(b.buffer).getInt16(2, true) === 32767, `audioDoc: ${JSON.stringify(doc)}`);
  // the Player's publish_audio
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const got = [];
  const pl = new Player({ ...PLAYER_PARSER, out: '<out>' }, { onAudio: (e) => got.push(e.map((x) => x.seq)) });
  pl.publish_audio();
  const so = new AudioOut();
  pl.session = { audio: so };
  pl.publish_audio();
  so.emit(ev()); so.emit(ev());
  pl.publish_audio(); pl.publish_audio();
  pl.session = { audio: new AudioOut() };
  pl.session.audio.emit(ev());
  pl.publish_audio();
  pl.replaying = true;                 // a --replay's sound: taken and dropped
  pl.session.audio.emit(ev());
  pl.publish_audio();
  pl.replaying = false;
  const replay_left = pl.session.audio.pending.length;
  pl.publish_audio();
  pl.session = null;
  ok(JSON.stringify(got) === '[[1,2],[3]]' && pl.audio.seq === 3, `publish_audio: one batch per call with events, numbered across sessions: ${JSON.stringify(got)}`);
  ok(replay_left === 0, `publish_audio while replaying drops the queued sound: ${replay_left} left, ${JSON.stringify(got)}`);
  // the router's /api/audio
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const fake = { a: {}, audio: new AudioRing(), stop: false };
  const api = new PlayApi(fake, { timeScale: 0.02 });
  const get = async (p) => { const r = await api.handle({ method: 'GET', path: p, headers: {} }); return [r.status, r.status === 200 ? JSON.parse(new TextDecoder().decode(r.body)) : null]; };
  const [s0, d0] = await get('/api/audio?after=-1');
  ok(s0 === 200 && d0.seq === 0 && d0.events.length === 0, `after=-1: at once, the newest seq: ${s0} ${JSON.stringify(d0)}`);
  ok((await get('/api/audio?after=x'))[0] === 400 && (await get('/api/audio?after=-2'))[0] === 400, 'a bad after is refused (400)');
  const poll = get('/api/audio?after=0');
  fake.audio.add([audioEvent(ev({ t_lab_ns: 77 }))]);
  api.notify();
  const [s1, d1] = await poll;
  ok(s1 === 200 && d1.seq === 1 && d1.events[0]?.t_lab_ns === 77 && typeof d1.events[0]?.pcm === 'string', `the long poll answers the next event: ${JSON.stringify(d1)}`);
  const t1 = performance.now(), [, d2] = await get('/api/audio?after=1');
  ok(d2.events.length === 0 && performance.now() - t1 >= 400, `with nothing new it answers at its timeout with no events (${Math.round(performance.now() - t1)} ms)`);
  const [, dn] = await get('/api/audio?after=-1');
  ok(dn.seq === 1 && dn.dropped === 0 && dn.events.length === 0, `after=-1 with an event kept: the newest seq and no old event: ${JSON.stringify(dn)}`);
  // a request that has to wait stands in the router's waiters as soon as it is made
  const p9 = get('/api/audio?after=9'), waits9 = api.waiters.length, [, d3] = await p9;
  ok(waits9 === 0 && d3.seq === 1 && d3.events.length === 0, `an after past the newest (an earlier server's page) answers at once with the newest seq: ${waits9} waiting, ${JSON.stringify(d3)}`);
  // the browser page's answer (web/page.mjs)
  const { PagePlayer } = await import('../web/page.mjs');
  const PP = new PagePlayer();
  PP.worker = { postMessage() {} };
  const pp0 = await (await PP.api('/api/audio?after=-1')).json();
  const ppPoll = PP.api('/api/audio?after=0');
  PP.message({ type: 'audio', events: [{ ...audioEvent(ev({ t_lab_ns: 5 })), seq: 1 }] });
  const ppr = await ppPoll, ppd = await ppr.json();
  ok(pp0.seq === 0 && ppd.seq === 1 && ppd.events[0].t_lab_ns === 5 && ppd.events[0].samples === undefined && ppr.audio?.[0]?.samples instanceof Int16Array,
    `the page answers /api/audio from the Worker's events, the samples in its audio field: ${JSON.stringify(ppd)}`);
  const ppn = await (await PP.api('/api/audio?after=-1')).json();
  ok(ppn.seq === 1 && ppn.dropped === 0 && ppn.events.length === 0, `the page's after=-1 with an event kept: the newest seq and no old event: ${JSON.stringify(ppn)}`);
  const pp9 = PP.api('/api/audio?after=9'), ppWaits = PP.waiters.length;
  if (ppWaits) PP.message({ type: 'audio', events: [{ ...audioEvent(ev()), seq: 2 }] });      // else its poll takes 25 s
  const ppd9 = await (await pp9).json();
  ok(ppWaits === 0 && ppd9.seq === 1 && ppd9.events.length === 0, `the page answers an after past the newest at once: ${ppWaits} waiting, ${JSON.stringify(ppd9)}`);
  // the clicks
  for (const kind of ['open', 'close']) {
    const c = shutterClick(kind), c2 = shutterClick(kind), c44 = shutterClick(kind, 44100);
    ok(c.length === Math.round(CLICK_S[kind] * SHUTTER_RATE) && c44.length === Math.round(CLICK_S[kind] * 44100), `${kind}: ${c.length} frames at 48 kHz, ${c44.length} at 44.1 kHz`);
    ok(c.every((x, i) => x === c2[i]), `${kind}: the same samples at every call`);
    let peak = 0;
    for (const x of c) peak = Math.max(peak, Math.abs(x));
    ok(peak > 8000 && peak <= 32767, `${kind}: its peak ${peak} is loud and within full scale`);
    const rms = (from, to) => Math.sqrt(c.subarray(from, to).reduce((a, x) => a + x * x, 0) / (to - from));
    const ms = SHUTTER_RATE / 1000;
    ok(rms(0, 5 * ms) > 10 * rms(c.length - 5 * ms, c.length) && c[c.length - 1] === 0, `${kind}: loud at the start, faded to 0 at the end (${Math.round(rms(0, 5 * ms))} vs ${Math.round(rms(c.length - 5 * ms, c.length))})`);
  }
  const close = shutterClick('close'), ms = SHUTTER_RATE / 1000;
  const whir = Math.sqrt(close.subarray(30 * ms, 50 * ms).reduce((a, x) => a + x * x, 0) / (20 * ms));
  ok(whir > 200, `close: the charge sounds between 30 and 50 ms (rms ${Math.round(whir)})`);
  ok(throwsAs(() => shutterClick('half'), RangeError) && throwsAs(() => shutterClick('open', 1000), RangeError), 'shutterClick refuses another kind and a rate below 8000');
  const so2 = new AudioOut(), snd = new ShutterSound(so2);
  snd.open(1000); snd.close(9000000.4);
  const e2 = so2.take();
  ok(e2.length === 2 && e2.every((e) => e.source === STAND_IN && e.rate === SHUTTER_RATE && e.channels === 1) && e2[0].t_lab_ns === 1000 && e2[1].t_lab_ns === 9000000 &&
    snd.opened === 1 && snd.closed === 1, `the stand-in: an open and a close event at their lab times: ${JSON.stringify(e2.map((e) => [e.t_lab_ns, e.frames]))}`);
  // the shutter mode TAKE's Standby copied (shutterModeSite's word): 0 both clicks, 2 none, another refused; a release
  // without Standby keeps the mechanical shutter (unread)
  const WORD = 0x62a4b0c2, site = { standby: STANDBY, field: 9, word: WORD, at: STANDBY + 0x6e };
  const gated = (m, standby = 1) => {
    const o = new AudioOut(), g = new ShutterSound(o, null, { site, read: (w) => (w === WORD ? m : -1) });
    g.standby = standby;
    g.open(1000); g.close(9000000);
    return { n: (o.take() ?? []).length, g };
  };
  const mech = gated(0), elec = gated(2), none = gated(2, 0);
  ok(mech.n === 2 && mech.g.opened === 1 && mech.g.closed === 1 && mech.g.last_mode === 0 && mech.g.standby === 0, `shutter mode 0 (mechanical): both clicks: ${mech.n}`);
  ok(elec.n === 0 && elec.g.opened === 0 && elec.g.closed === 0 && elec.g.silent === 1 && elec.g.last_mode === 2, `shutter mode 2 (electronic): no click: ${elec.n}`);
  ok(none.n === 2 && none.g.unread === 1 && none.g.last_mode === null, `no Standby in the release: the mechanical shutter, the mode unread: ${none.n}`);
  // a series: one Standby, then two captures of the still states: the mode read at both; the control: the second open
  // not the still states' (S-RELSEQ's) is unread, and so mechanical
  const series = (m, native) => {
    const o = new AudioOut(), g = new ShutterSound(o, null, { site, read: () => m });
    let stand = null;
    g.attach({ observe: (_a, f) => { stand = f; } });
    stand();
    for (const t of [1000, 20000000]) { g.open(t, native); g.close(t + 8000000); }
    return [(o.take() ?? []).length, g.silent, g.opened, g.unread];
  };
  ok(String(series(2, true)) === '0,2,0,0' && String(series(0, true)) === '4,0,2,0' && String(series(2, false)) === '2,1,1,1',
    `a series' further frame reads the take's shutter mode: ${series(2, true)}; ${series(0, true)}; control ${series(2, false)}`);
  ok(throwsAs(() => gated(1), FirmwareError), 'shutter mode 1 (not decoded) is refused');
  // shutterModeSite on a made-up Standby: its head, then copies of the record's bytes +2 and +9 into words
  const head = [0xcf, 0xa0, 0xf8, 0xfe, 0xfc, 0xf1, 0xe5, 0xf0, 0x09, 0xf8, 0x25, 0x04];
  const cp = (f, w) => [0xf8, 0x41, f, 0xfc, 0x82, w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff, w >>> 24];
  const view = (bytes) => {
    const at = runtime(STANDBY), u8 = (a) => bytes[a - at] ?? 0;
    return { u8, u32: (a) => (u8(a) | u8(a + 1) << 8 | u8(a + 2) << 16 | u8(a + 3) << 24) >>> 0 };
  };
  const found = shutterModeSite(view([...head, ...cp(2, 0x62a4af77), ...cp(9, WORD)]));
  ok(found.word === WORD && found.field === 9 && found.at === STANDBY + 21, `shutterModeSite reads the word of field 9's copy: ${JSON.stringify(found)}`);
  ok(shutterModeSite(view([...head.slice(0, 5), 0, ...head.slice(6), ...cp(9, WORD)])).why?.includes('byte +5')
    && shutterModeSite(view([...head, ...cp(2, 0x62a4af77)])).why?.includes('0 copies')
    && shutterModeSite(view([...head, ...cp(9, WORD), ...cp(9, WORD + 1)])).why?.includes('2 copies'),
    'shutterModeSite refuses another head, no copy of field 9 and two');
  return { checks, bad };
}

export async function audioSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const base = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  const events = [];
  const pl = new Player(args, { ...base, onAudio: (e) => events.push(...e) });
  pl.open_session();
  const runOf = (p, inp) => { p.submit(inp); p.tick(); };
  const run = (inp) => runOf(pl, inp);
  const releaseOf = (p) => {
    events.length = 0;
    runOf(p, { type: 'key', id: 's1', action: 'down' });
    runOf(p, { type: 'key', id: 's2', action: 'down' });
    runOf(p, { type: 'token', token: 'WAIT:800' });
    runOf(p, { type: 'key', id: 's2', action: 'up' });
    runOf(p, { type: 'key', id: 's1', action: 'up' });
    runOf(p, { type: 'token', token: 'WAIT:300' });
    return events.filter((e) => e.source === STAND_IN).map((e) => [e.frames === shutterClick('open').length ? 'open' : e.frames === shutterClick('close').length ? 'close' : '?', e.t_lab_ns]);
  };
  run({ type: 'token', token: 'WAIT:1500' });
  ok(pl.phase === 'running' && pl.session.audio !== null && events.length === 0 && !pl.stand_ins_in_use().includes('S-SHUTTERSND'), `before a release: no sound, S-SHUTTERSND not listed (${pl.phase})`);
  const release = () => releaseOf(pl);
  const r1 = release();
  ok(r1.length === 2 && r1[0][0] === 'open' && r1[1][0] === 'close', `S2: one open and one close click: ${JSON.stringify(r1)}`);
  ok(r1.length === 2 && r1[1][1] - r1[0][1] === Math.round(1e9 / 125), `without S-SCENE the clicks are 1/125 s apart: ${r1.length === 2 ? r1[1][1] - r1[0][1] : '-'} ns`);
  ok(pl.status_doc.stand_ins.includes('S-SHUTTERSND') || pl.stand_ins_in_use().includes('S-SHUTTERSND'), 'the status lists S-SHUTTERSND');
  const ss = pl.session.camapp.shutter_sound;
  ok(ss.mode?.site?.word !== undefined && ss.unread === 0 && ss.last_mode === 0, `the default drive: TAKE's Standby ran, the shutter mode read 0 (${JSON.stringify(ss.mode?.site)}, unread ${ss.unread}, mode ${ss.last_mode})`);
  run({ type: 'scene', change: { liveview: true, ev: 9 } });
  const want = Math.round(SC.exposureOf(pl.session.scene).shutter_s * 1e9);
  const r2 = release();
  ok(r2.length === 2 && r2[0][0] === 'open' && r2[1][0] === 'close' && r2[1][1] - r2[0][1] === want,
    `with S-SCENE's live view the clicks are its shutter time apart (${want} ns): ${JSON.stringify(r2)}`);
  ok(pl.phase === 'running' && ss.last_mode === 0 && ss.silent === 0, `the session runs on, the shutter mode 0 at both: ${pl.phase} ${pl.error?.message ?? ''}`);
  pl.close_session();
  // the drive (store 3265, a group), in a fresh session (the group's setter there stays within the play's setter budget,
  // SET_HOOKS; after a release with S-SCENE's live view, or from 30 back to 0, it does not, X): its record of value 30,
  // silent single (MODE_ELECTRIC_SHUTTER_ONOFF 1 in the record, docs/om1-shutter-spec.md section 7 item 61), read from
  // the body's descriptor; TAKE's shutter mode 2 at the release and no click (the control: the releases above, at the
  // default drive 0, read the mode 0 and give the pair)
  const spl = new Player(args, { ...base, onAudio: (e) => events.push(...e) });
  spl.open_session();
  runOf(spl, { type: 'token', token: 'WAIT:1500' });
  const sss = spl.session.camapp?.shutter_sound, sim = spl.session.lab.sim, dd = spl.session.lab.descriptor(DRIVE);
  const driveRecord = (value) => {
    const allowed = sim.u32(dd.address + 4) >>> 0, table = sim.u32(dd.address + 8) >>> 0, b = sim.read(dd.address + 12, 4), elem = b[2] | b[3] << 8;
    const n = (b[0] | b[1] << 8) / elem, i = Array.from({ length: n }, (_, k) => sim.u32(table + 4 * k) >>> 0).indexOf(value);
    return i < 0 ? null : Array.from({ length: elem / 4 }, (_, k) => sim.u32(allowed + elem * i + 4 * k) >>> 0);
  };
  const rec30 = dd?.type === 6 ? driveRecord(30) : null;
  ok(rec30 !== null && sss, `the drive group ${DRIVE} has a record of value 30: ${JSON.stringify(rec30)}`);
  let set = false;
  if (rec30 !== null && sss) {
    try { spl.session.set_group(DRIVE, rec30); set = true; } catch (e) { ok(false, `set_group ${DRIVE} = ${rec30}: ${e.message}`); }
  }
  if (set) {
    const r3 = releaseOf(spl);
    ok(spl.session.lab.get(DRIVE) === 30 && r3.length === 0 && sss.silent === 1 && sss.opened === 0 && sss.last_mode === 2 && sss.unread === 0 && spl.phase === 'running',
      `silent single (drive 30): TAKE's shutter mode 2, no click: ${JSON.stringify(r3)}, mode ${sss.last_mode}, silent ${sss.silent} (${spl.phase} ${spl.error?.message ?? ''})`);
    ok(!spl.stand_ins_in_use().includes('S-SHUTTERSND'), 'a release at the electronic shutter does not list S-SHUTTERSND (no click made)');
  }
  spl.close_session();
  // without a host that plays sound
  const quiet = new Player(args, base);
  quiet.open_session();
  quiet.submit({ type: 'key', id: 's2', action: 'down' }); quiet.tick();
  quiet.submit({ type: 'token', token: 'WAIT:300' }); quiet.tick();
  ok(quiet.session.audio === null && quiet.session.camapp.shutter_sound === null && !quiet.stand_ins_in_use().includes('S-SHUTTERSND'),
    'without env.onAudio: no audio output, no S-SHUTTERSND');
  quiet.close_session();
  return { checks, bad };
}

// The AF beep end to end (E143, the defaults: --audio auto, the native lens): S1 in focus -> S-AFLOCK -> changedFocus
// -> playAfSound -> playTarget -> api_sound -> UI_OUT's sound request 0x5014f7e0 (a0 = the message's body: +0 u8 op,
// +3 u8 kind, +4 u16 the sound id, +20, +24 and +28 the volume, D) -> the type-2 table (S-RESNAND serving S-SOUNDRES's
// lab-made area) -> AUD_EXEC -> AUD_MAIN's direct play -> the audio port -> session.audio. The lab-made beep is played
// as it is: the direct play (the AF sound's key, 0x62af27d6 = 1) has no copy task and so no software gain stage
// (0x50aa8a63, entered only from AUD_COPY_DATA's copies): the port's samples equal soundres.mjs afBeepPcm(), and
// /api/audio has them behind the sound IC's gains (S-WM8946, src/lab/codecgain.mjs)
const UI_OUT_SOUND = 0x5014F7E0, POST_END = 0x5014FC6E, PLAY_END = 0x50AAC800, PLAYER_CLOSE = 0x50AA9795, GAIN = 0x50AA8A63, UI_OUT_BUSY = 0xA32DB0FC;
export async function afBeepSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const { afBeepPcm, BEEP_FRAMES, BEEP_RATE } = await import('../src/lab/soundres.mjs');
  const { tapPort } = await import('./test_audiohw.mjs');
  const base = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, camapp: '1' };   // S-AFLOCK is camapp 1's (not installed under camapp 3)
  const events = [];
  const pl = new Player(args, { ...base, onAudio: (e) => events.push(...e) });
  pl.open_session();
  const s = pl.session, lab = s?.lab;
  ok(pl.phase === 'running' && s.audio_hw && s.lens !== null && s.ui_out_tid === 38, `the defaults on E143: audio hardware, the native lens, UI_OUT (${pl.phase} ${pl.error?.message ?? ''})`);
  if (!s?.audio_hw) { pl.close_session(); return { checks, bad }; }
  const key = (id, action) => { pl.submit({ type: 'key', id, action }); pl.tick(); pl.publish_audio(); };
  const idle = (ms) => { for (let t = 0; t < ms; t += 50) { s.idle_slice(lab.lab_time() + 50e6); pl.publish_audio(); } };
  const { played, collect } = tapPort(s.audio_hw.port);
  idle(1500);
  const used = pl.stand_ins_in_use();
  ok(['H-UIOUTSTART', 'H-RESINIT', 'S-RESNAND', 'S-SOUNDRES', 'H-AUDSTART', 'S-WM8946', 'A-WM8946-1', 'A-AUDIO-1', 'H-AUDTIME'].every((x) => used.includes(x))
    && !used.includes('S-AUDCPU2') && !used.includes('S-CPU2'),
    `the status lists the chain's stand-ins (CPU 2 native): ${used.filter((x) => /UIOUT|RES|AUD|WM8946|SOUND|CPU2/.test(x))}`);
  const rn = s.resnand.status();
  ok(rn.sound.startsWith("the host's image") && rn.sound0[0] === '0xa4000000', `S-RESNAND serves the lab-made area, USTART_L's sound 0 loaded: ${JSON.stringify([rn.sound, rn.sound0])}`);
  const seen = { sound: [], post_end: 0, play_end: 0, close: 0, gain: 0 };
  lab.observe(A(UI_OUT_SOUND), (l, r) => {
    const b = lab.sim.read(r.a0 >>> 0, 32), dv = new DataView(b.buffer, b.byteOffset, 32);
    seen.sound.push({ op: b[0], id: dv.getUint16(4, true), vol: [20, 24, 28].map((o) => dv.getUint32(o, true)) });
  }, 'test UI_OUT sound');
  lab.observe(A(POST_END), () => { seen.post_end += 1; }, 'test post_end');
  lab.observe(A(PLAY_END), () => { seen.play_end += 1; }, 'test play_end');
  lab.observe(A(PLAYER_CLOSE), () => { seen.close += 1; }, 'test close');
  lab.observe(A(GAIN), () => { seen.gain += 1; }, 'test gain');
  const want = afBeepPcm();
  // one half press: S1 down, 600 ms, S1 up, 600 ms; what it made
  const press = () => {
    for (const k of Object.keys(seen)) seen[k] = Array.isArray(seen[k]) ? [] : 0;
    const e0 = events.length, p0 = played.length, t0 = lab.lab_time();
    key('s1', 'down'); idle(600);
    const held = [lab.sim.u32(0x62AF6D00), lab.sim.u32(0x62AF6E28)];
    key('s1', 'up'); idle(600);
    const native = events.slice(e0).filter((e) => e.source === 'native');
    const pcm = collect(p0), heard = native.flatMap((e) => [...e.samples]), peak = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    const backToBack = native.every((e, i) => !i || e.t_lab_ns === native[i - 1].t_lab_ns + Math.round(native[i - 1].frames * 1e9 / BEEP_RATE));
    return { t0, held, native: native.map((e) => [e.t_lab_ns, e.frames, e.rate, e.channels]), pcm, backToBack, out: { frames: heard.length / 2, db: 20 * Math.log10(peak(heard) / peak(pcm)), path: s.audio_hw.status().output.path }, ...JSON.parse(JSON.stringify(seen)),
      busy: lab.sim.read(UI_OUT_BUSY, 1)[0], port: lab.sim.m.devices.audio.status() };
  };
  const same = (x) => x.pcm.length === want.length && x.pcm.every((v, i) => v === want[i]);
  for (const n of [1, 2]) {
    const p = press();
    const t = p.native[0]?.[0] ?? -1;
    ok(p.sound.length === 1 && p.sound[0].op === 0 && p.sound[0].id === 0 && p.sound[0].vol.join() === '60,60,60', `half press ${n}: one sound request to UI_OUT, play, sound 0, volume 60: ${JSON.stringify(p.sound)}`);
    ok(same(p) && p.native.every((e) => e[2] === 48000 && e[3] === 2) && p.backToBack, `half press ${n}: /api/audio's events carry the port's lab-made beep, ${BEEP_FRAMES} frames, sample for sample: ${p.pcm.length / 2} frames in ${JSON.stringify(p.native)}`);
    ok(p.out.frames === p.pcm.length / 2 && p.out.db < -20 && p.out.db > -60, `half press ${n}: the sound IC plays the beep on the speaker well under full scale: ${JSON.stringify(p.out)}`);
    ok(t > p.t0 && t < p.t0 + 250e6, `half press ${n}: the beep starts ${((t - p.t0) / 1e6).toFixed(1)} ms of lab time after S1 down (want 0 to 250)`);
    ok(p.gain === 0 && p.post_end === 1 && p.play_end === 1 && p.close === 1 && p.busy === 0 && !p.port.running && p.port.playing === null,
      `half press ${n}: the direct play (no gain stage), UI_OUT's release (post_end, command_play_end, the player's close) once, the port idle: ${JSON.stringify({ gain: p.gain, post_end: p.post_end, play_end: p.play_end, close: p.close, busy: p.busy, port: p.port })}`);
    ok(p.held.join() === '6,1', `half press ${n}: S-AFLOCK's take status while S1 is held (READY | READY_FINISH, isFocus 1): ${p.held}`);
  }
  // the negative control: without S-AFLOCK's AF lock the application's getCondition sees no focus, and nothing plays
  s.camapp.aflock = false;
  const nolock = press();
  ok(nolock.sound.length === 0 && nolock.native.length === 0, `without S-AFLOCK: no sound request and no sound: ${JSON.stringify([nolock.sound, nolock.native])}`);
  s.camapp.aflock = true;
  // Off: Setup's beep item (menu mode 1037) writes settings id 18, the id playAfSound reads (X)
  pl.submit({ type: 'token', token: 'SET:1037=0' }); pl.tick();
  ok(lab.get(1037) === 0 && lab.get(18) === 0, `SET:1037=0 leaves 18 at ${lab.get(18)}`);
  const off = press();
  ok(off.held.join() === '6,1' && off.sound.length === 0 && off.native.length === 0, `beep Off, in focus: no sound request and no sound: ${JSON.stringify([off.held, off.sound, off.native])}`);
  pl.submit({ type: 'token', token: 'SET:1037=60' }); pl.tick();
  // S2: S-SHUTTERSND's two clicks, and the AF beep of the half press before it
  const e0 = events.length;
  key('s1', 'down'); key('s2', 'down'); idle(800); key('s2', 'up'); key('s1', 'up'); idle(400);
  const shot = events.slice(e0);
  const clicks = shot.filter((e) => e.source === STAND_IN).map((e) => e.frames), beep = shot.filter((e) => e.source === 'native').reduce((n, e) => n + e.frames, 0);
  ok(clicks.length === 2 && clicks[0] === shutterClick('open').length && clicks[1] === shutterClick('close').length && beep === BEEP_FRAMES,
    `S2: S-SHUTTERSND's open and close clicks (${JSON.stringify(clicks)}), and the half press's beep (${beep} frames)`);
  ok(pl.stand_ins_in_use().includes('S-AFLOCK') && pl.phase === 'running', `S-AFLOCK listed, the session runs on (${pl.phase} ${pl.error?.message ?? ''})`);
  pl.close_session();
  // The two other E143 sessions S-AFLOCK runs in, each with two half presses: UI_OUT gets one request a press, no
  // native sound is played and the session runs on. --audio off: no port, the sound area erased, AUD_EXEC answered by
  // S-MODACK; a host without env.nand: H-RESINIT skipped (the type-2 table at 0), the audio hardware on
  const quiet = (what, pl2, ev) => {
    pl2.open_session();
    const s2 = pl2.session, l2 = s2?.lab;
    if (pl2.phase !== 'running') { ok(false, `${what}: the session starts (${pl2.phase} ${pl2.error?.message ?? ''})`); pl2.close_session(); return null; }
    const reqs = [];
    l2.observe(A(UI_OUT_SOUND), (l, r) => { reqs.push(l2.sim.read(r.a0 >>> 0, 8)[4]); }, 'test UI_OUT sound');
    const k2 = (id, action) => { pl2.submit({ type: 'key', id, action }); pl2.tick(); pl2.publish_audio(); };
    const i2 = (ms) => { for (let t = 0; t < ms; t += 50) { s2.idle_slice(l2.lab_time() + 50e6); pl2.publish_audio(); } };
    i2(1500);
    const per = [];
    for (let n = 0; n < 2; n++) { const r0 = reqs.length; k2('s1', 'down'); i2(600); k2('s1', 'up'); i2(600); per.push(reqs.length - r0); }
    const out = { s: s2, per, phase: pl2.phase, error: pl2.error?.message ?? '', busy: l2.sim.read(UI_OUT_BUSY, 1)[0], native: ev.filter((e) => e.source === 'native').length };
    ok(out.per.join() === '1,1' && out.phase === 'running' && out.native === 0,
      `${what}: two half presses, one UI_OUT request each, no native sound, the session runs on: ${JSON.stringify({ per: out.per, phase: out.phase, error: out.error, native: out.native, busy: out.busy })}`);
    return out;
  };
  const events2 = [];
  const plain = new Player({ ...args, audio: 'off' }, { ...base, onAudio: (e) => events2.push(...e) });
  const q1 = quiet('--audio off', plain, events2);
  if (q1) {
    ok(q1.s.audio_hw === null && q1.s.resnand?.status().sound === 'erased' && !plain.stand_ins_in_use().includes('S-SOUNDRES'),
      `--audio off: no audio hardware, the sound area erased (${q1.s.resnand?.status().sound})`);
    plain.close_session();
  }
  const events3 = [];
  const bare = new Player(args, { ...base, nand: undefined, onAudio: (e) => events3.push(...e) });
  const q2 = quiet('without env.nand', bare, events3);
  if (q2) {
    ok(q2.s.audio_hw && q2.s.resnand === null, `without env.nand: the audio hardware on, H-RESINIT skipped (${q2.s.resnand})`);
    bare.close_session();
  }
  return { checks, bad };
}

// The AF beep on the default path (control camapp 3 with S-TAKEPIC; docs/hle-gaps/4.3.md 4.3.34): two half presses in
// focus, each one sound request to UI_OUT (sound 0, volume 60) and the lab-made beep's frames on the host's audio
// output, with isFocus, the take status and the AF module's state getter native (4.4.19: S-AFRESULT's AF state answers
// nothing on the native TAKE route); the afSound flag re-armed natively at S1 up (no CBS_AF_LOCK posted); S-AFLOCK not
// installed; with a result the AF library tells nobody (the mutant fcs-untold), and with the beep Off, no request and
// no sound
export async function afBeepNativeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CBS } = await import('../src/lab/camapp.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const { BEEP_FRAMES } = await import('../src/lab/soundres.mjs');
  const base = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const events = [];
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true }, { ...base, onAudio: (e) => events.push(...e) });
  pl.open_session();
  const s = pl.session, lab = s?.lab, ca = s?.camapp;
  ok(pl.phase === 'running' && s.audio_hw && ca.native_tra && ca.takepic_on && ca.afstate && !ca.aflock,
    `the default on ${MODEL}: control camapp 3 with S-TAKEPIC, the audio hardware, S-AFRESULT's AF state installed, S-AFLOCK not (${pl.phase} ${pl.error?.message ?? ''})`);
  if (!s?.audio_hw || !ca?.afstate) { pl.close_session(); return { checks, bad }; }
  const key = (id, action) => { pl.submit({ type: 'key', id, action }); pl.tick(); pl.publish_audio(); };
  const idle = (ms) => { for (let t = 0; t < ms; t += 50) { s.idle_slice(lab.lab_time() + 50e6); pl.publish_audio(); } };
  idle(1500);
  const sound = [];
  lab.observe(A(UI_OUT_SOUND), (l, r) => { const b = lab.sim.read(r.a0 >>> 0, 32), dv = new DataView(b.buffer, b.byteOffset, 32); sound.push([b[0], dv.getUint16(4, true), dv.getUint32(20, true)]); }, 'test UI_OUT sound');
  const press = () => {
    const e0 = events.length, s0 = sound.length, c0 = ca.native_cbs.length, a0 = ca.afstate_answers;
    key('s1', 'down'); idle(600);
    const held = [lab.sim.u32(A(0x62AF6D00)) & 0x6, lab.sim.u32(A(0x62AF6E28)), lab.sim.read(A(AF_SOUND), 1)[0]];
    key('s1', 'up'); idle(600);
    return { held, after: lab.sim.read(A(AF_SOUND), 1)[0], sound: sound.slice(s0), frames: events.slice(e0).filter((e) => e.source === 'native').reduce((n, e) => n + e.frames, 0),
      cbs: ca.native_cbs.slice(c0).map(([id]) => id), answers: ca.afstate_answers - a0 };
  };
  for (const n of [1, 2]) {
    const p = press();
    ok(p.sound.length === 1 && p.sound[0].join() === '0,0,60' && p.frames === BEEP_FRAMES,
      `half press ${n}: one sound request to UI_OUT (play, sound 0, volume 60) and the beep's ${BEEP_FRAMES} frames: ${JSON.stringify(p.sound)}, ${p.frames} frames`);
    ok(p.held.join() === '6,1,1' && p.after === 0 && p.answers === 0 && p.cbs.includes(CBS.END_FOCUS) && !p.cbs.includes(CBS_AF_LOCK),
      `half press ${n}: READY | READY_FINISH and isFocus natively, afSound set while held and cleared at S1 up with no CBS_AF_LOCK, the AF state the firmware's own: ${JSON.stringify(p)}`);
  }
  s.opts.mutant = 'fcs-untold';                      // the control: a result the AF library tells nobody
  const bare = press();
  ok(bare.sound.length === 0 && bare.frames === 0 && bare.held[1] === 0 && bare.held[2] === 0, `without the AF's result told: no isFocus, no sound request and no sound: ${JSON.stringify(bare)}`);
  s.opts.mutant = null;
  pl.submit({ type: 'token', token: `SET:${BEEP_MENU}=0` }); pl.tick();
  const off = press();
  ok(lab.get(18) === 0 && off.held.join() === '6,1,1' && off.sound.length === 0 && off.frames === 0, `beep Off (setting 18 at ${lab.get(18)}), in focus: no sound request and no sound: ${JSON.stringify(off)}`);
  pl.submit({ type: 'token', token: `SET:${BEEP_MENU}=60` }); pl.tick();
  const on = press();                                // the control: the silence was the setting's
  ok(on.held.join() === '6,1,1' && on.sound.length === 1 && on.sound[0].join() === '0,0,60' && on.frames === BEEP_FRAMES, `the beep on again (setting 18 at ${lab.get(18)}): the request and the beep are back: ${JSON.stringify(on)}`);
  const used = pl.stand_ins_in_use();
  ok(used.includes('S-FCSREQ') && !used.includes('S-AFRESULT') && !used.includes('S-AFLOCK') && pl.phase === 'running', `S-FCSREQ listed, S-AFRESULT and S-AFLOCK not, the session runs on (${pl.phase} ${pl.error?.message ?? ''})`);
  pl.close_session();
  return { checks, bad };
}
const AF_SOUND = 0x62B2E0C4, CBS_AF_LOCK = 155, BEEP_MENU = MODEL === 'E147' ? 1071 : 1037;   // the GUI's afSound flag (E143's); CBS_AF_LOCK (src/lab/camapp.mjs); MODE_BEEP_MENU
const DRIVE = 3265;   // the drive's store id, a group (the Super Control Panel's Drive cell, docs/om1-menu-spec.md)

// The not-in-focus result on the default path (control camapp 3 with S-TAKEPIC; docs/hle-gaps/4.3.md 4.3.61): with
// S-SCENE's chart nearer than the lens's minimum focus distance (focusAt's null: no preset gives one, so the test sets
// the layer's depth itself) S1 publishes TAKE_FOCUS's not-in-focus code, the sequence still posts END_FOCUS and reaches
// READY | READY_FINISH, isFocus stays 0, the AF module's getter gives the indicator 2 by itself (4.4.19), and the GUI's
// END_FOCUS handler 0x51052b6f leaves the focus icon state STATE_CHANGE_FOCUS_ICON (171) with 2 (no confirmation) and
// calls no playAfSound: no sound request, no beep. The control: the same session in focus gives 171 with 1 and one
// beep, so the handler's observation is not vacuous. S2 while held releases nothing with the S-AF release priority off
// (MODE_RELESE_PRIORITY_SAF, setting 79, its default 0) and takes a picture with it on: the firmware's own decision
// since its AF result is native (4.4.19). GUI_FOCUS_END is the test's end
// past its start: the same instructions on E146 (0x5105f310) and E147 (0x51069967) (D)
const GUI_FOCUS_TEST = 0x51052C37, GUI_FOCUS_END = 0x1A, PLAY_AF_SOUND = 0x51052444, FOCUS_ICON_STATE = 171, AFRESULT_NG = 0x04040025;
export async function afNotInFocusSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CBS } = await import('../src/lab/camapp.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const { BEEP_FRAMES } = await import('../src/lab/soundres.mjs');
  const base = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const events = [];
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true }, { ...base, onAudio: (e) => events.push(...e) });
  pl.open_session();
  const s = pl.session, lab = s?.lab, ca = s?.camapp;
  ok(pl.phase === 'running' && s.audio_hw && ca.native_tra && ca.takepic_on && ca.afstate, `the default on ${MODEL}: control camapp 3 with S-TAKEPIC, S-AFRESULT's AF state (${pl.phase} ${pl.error?.message ?? ''})`);
  if (!s?.audio_hw || !ca?.afstate) { pl.close_session(); return { checks, bad }; }
  const key = (id, action) => { pl.submit({ type: 'key', id, action }); pl.tick(); pl.publish_audio(); };
  const idle = (ms) => { for (let t = 0; t < ms; t += 50) { s.idle_slice(lab.lab_time() + 50e6); pl.publish_audio(); } };
  idle(1500);
  pl.submit({ type: 'scene', change: { liveview: true, preset: 'chart' } }); pl.tick(); idle(300);
  const sound = [], gui = [];
  let plays = 0;
  lab.observe(A(UI_OUT_SOUND), (l, r) => { sound.push(lab.sim.read(r.a0 >>> 0, 1)[0]); }, 'test UI_OUT sound');
  // the handler's test (rec view's d0, indicator (48,sp), isFocus (44,sp)) and, at its return, the icon record it
  // leaves at d2 +32 / +36 (the test's pass writes 1 over the 2 after the test)
  lab.observe(A(GUI_FOCUS_TEST), (l, r) => { const sp = r.sp >>> 0; gui.push({ recview: r.d0 >>> 0, indicator: l.sim.u32(sp + 48), isFocus: l.sim.u32(sp + 44) }); }, 'test GUI focus test');
  lab.observe(A(GUI_FOCUS_TEST) + GUI_FOCUS_END, (l, r) => { const d2 = r.d2 >>> 0, g = gui.at(-1); if (g) Object.assign(g, { state: l.sim.u32(d2 + 32), param: l.sim.u32(d2 + 36) }); }, 'test GUI focus end');
  lab.observe(A(PLAY_AF_SOUND), () => { plays += 1; }, 'test playAfSound');
  const ngs = [];
  const press = (near, shoot) => {
    s.scene.layers[0].depth_m = near ? 0.1 : 3; SC.touchScene(s.scene);
    const e0 = events.length, s0 = sound.length, g0 = gui.length, p0 = plays, c0 = ca.native_cbs.length, a0 = ca.afstate_answers, f0 = ca.af_results, r0 = ca.release, cap0 = s.scene.captures.length;
    const focus = ca.focus_ok();
    key('s1', 'down'); idle(600);
    const held = [lab.sim.u32(A(0x62AF6D00)) & 0x6, lab.sim.u32(A(0x62AF6E28)), lab.sim.read(A(AF_SOUND), 1)[0]];
    if (shoot) { key('s2', 'down'); idle(1500); key('s2', 'up'); }
    key('s1', 'up'); idle(600);
    return { focus, held, gui: gui.slice(g0), plays: plays - p0, sound: sound.length - s0, answers: ca.afstate_answers - a0, results: ca.af_results - f0,
      frames: events.slice(e0).filter((e) => e.source === 'native').reduce((n, e) => n + e.frames, 0), cbs: ca.native_cbs.slice(c0).map(([id]) => id),
      released: ca.release - r0, captures: s.scene.captures.length - cap0, af: s.scene.af };
  };
  lab.observe(A(0x50025088), (l, r) => { if ((r.d0 >>> 0) === AFRESULT_NG) ngs.push(l.lab_time()); }, 'test publish');
  const ng = press(true, true);
  ok(!ng.focus && ng.af === 'ng' && ng.results === 1 && ngs.length === 1 && ng.cbs.includes(CBS.END_FOCUS) && ng.held.join() === '6,0,0' && ng.answers === 0,
    `not in focus: one not-in-focus publish, END_FOCUS from the sequence, READY | READY_FINISH with isFocus 0 and afSound 0, the AF state not answered: ${JSON.stringify({ ...ng, ngs })}`);
  ok(ng.gui.length === 1 && ng.gui[0].recview === 0 && ng.gui[0].indicator === 2 && ng.gui[0].isFocus === 0 && ng.gui[0].state === FOCUS_ICON_STATE && ng.gui[0].param === 2,
    `not in focus: the GUI's END_FOCUS handler leaves STATE_CHANGE_FOCUS_ICON with 2 (no confirmation), indicator 2, isFocus 0: ${JSON.stringify(ng.gui)}`);
  ok(ng.plays === 0 && ng.sound === 0 && ng.frames === 0, `not in focus: no playAfSound, no sound request, no beep: ${JSON.stringify([ng.plays, ng.sound, ng.frames])}`);
  ok(ng.released === 0 && ng.captures === 0, `not in focus, the release priority off: S2 while held releases nothing: ${JSON.stringify([ng.released, ng.captures])}`);
  pl.submit({ type: 'token', token: 'SET:79=1' }); pl.tick();
  const prio = press(true, true);
  ok(!prio.focus && prio.captures === 1 && prio.plays === 0, `not in focus, the release priority on (setting 79 at ${lab.get(79)}): S2 takes a picture: ${JSON.stringify([prio.released, prio.captures, prio.plays])}`);
  pl.submit({ type: 'token', token: 'SET:79=0' }); pl.tick();
  ngs.length = 1;
  const inF = press(false, false);              // the control: the same session in focus
  ok(inF.focus && inF.gui.length === 1 && inF.gui[0].indicator === 1 && inF.gui[0].isFocus === 1 && inF.gui[0].state === FOCUS_ICON_STATE && inF.gui[0].param === 1 && inF.plays === 1 && inF.sound === 1 && inF.frames === BEEP_FRAMES && ngs.length === 1,
    `the control, in focus: STATE_CHANGE_FOCUS_ICON with 1, playAfSound and one beep: ${JSON.stringify(inF)}`);
  ok(pl.stand_ins_in_use().includes('S-FCSREQ') && pl.phase === 'running', `S-FCSREQ listed, the session runs on (${pl.phase} ${pl.error?.message ?? ''})`);
  pl.close_session();
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = await audioUnits();
  console.log(`audio output and S-SHUTTERSND units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  const shutterOnly = process.argv.includes('--shutter'), beepOnly = process.argv.includes('--beep');
  if (shutterOnly || process.argv.includes('--session')) {
    const s = await audioSession();
    console.log(`S-SHUTTERSND in play (${process.env.OM_EMU_MODEL || 'E143'}): ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  if (!shutterOnly && !beepOnly && process.argv.includes('--session')) {
    const b = await afBeepSession();
    console.log(`the AF beep end to end (E143): ${b.checks - b.bad.length}/${b.checks}`);
    b.bad.forEach((x) => console.log('  ', x));
    n += b.bad.length;
  }
  if (beepOnly || (!shutterOnly && process.argv.includes('--session'))) {
    const d = await afBeepNativeSession();
    console.log(`the AF beep on the default path (${MODEL}): ${d.checks - d.bad.length}/${d.checks}`);
    d.bad.forEach((x) => console.log('  ', x));
    n += d.bad.length;
    const g = await afNotInFocusSession();
    console.log(`the not-in-focus result on the default path (${MODEL}): ${g.checks - g.bad.length}/${g.checks}`);
    g.bad.forEach((x) => console.log('  ', x));
    n += g.bad.length;
  }
  process.exit(n ? 1 : 0);
}
