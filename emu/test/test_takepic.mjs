// S-TAKEPIC, TAKE_MAIN's reply to the take-picture request under control camapp 3 (docs/hle-gaps/4.1.md 4.1.16, 4.1.17,
// 4.1.19, 4.1.21; src/lab/camapp.mjs, src/lab/rec.mjs H-SHOTALLOC):
//   takePicUnits    (no firmware) the held request's life on a stub of the camera application: S-TAKERDY holds the
//                  take-picture request (command 11) only with S-TAKEPIC on, H-SHOTALLOC gets the packet's shot id
//                  once, the reply goes to S-MODACK's queue of replies only after the shot was taken for a picture,
//                  followed by S-TAKECMPL's event {0, 0x04080033, 0} to the queue the packet's +4 named when the
//                  request was taken, a second request while one is held stops the session; S-TAKEFREE's rule
//                  (4.1.19): only the still record request (REC_EXEC_MAIN command 16) whose parameter block names a
//                  shot S-TAKEPIC answered at +8 and has +86 set, once; S-TAKECMPL's facts on E146 and E147 (the
//                  rule takeComplete's reads, src/fw/ports.mjs) equal E143's
//   takePicSession  (E143) two play sessions of test_take_ready.mjs takeReadySession's configuration (control camapp 3,
//                  --take stand-in). With S-TAKEPIC on (Player.take_reply): after the menu has restarted the through image,
//                  S1 goes to phase 103 on S-TAKERDY's event; S2 is 824 in phase 103, and the application allocates
//                  the shot natively (api_rec's API 0x20019 from CapBuf_TakeBuff, its call returning to 0x50b87898)
//                  and sends the take-picture request naming it (the packet's +0); H-SHOTALLOC takes that shot for the
//                  lab's picture (no allocation of its own, no free), H-TAKEFILLS fill its record and REC records
//                  it; then the request's reply {0, token, packet} reaches the application's queue, the sequence
//                  takes 791 (TakePictureDone) in phase 106, the rec view controller (0x50bdb01a) reads the picture's
//                  shot's tag 0x9402 through api_play natively and does not divide by zero, and the sequence takes 786;
//                  the application asks REC_EXEC_MAIN for its commands 19 and 16 (APIs 0x200d2 and 0x200d6), which
//                  S-MODACK answers with its status. S-TAKECMPL (4.1.17): TAKE's take-complete event 0x04080033
//                  follows the reply to the packet's queue (6), CapTak_NotifyTakeComplateObserver runs, the sequence
//                  takes TakePictureComplete (790) in phase 106 and 786 in phase 109; S-RELSEQ posts none of S2's
//                  callbacks (the native sequence posts END_EXPOSE on 790 and END_SHOOTING_PICTURE at its standby);
//                  the releases are 828 in phase 109 and 827 in phase 110, then 793 and 1078 in phase 111 and
//                  STANDBY (101); the menu opens and closes. S-TAKEFREE (4.1.19): REC_IMAGE's take-free event
//                  0x040800f0 for the command 16 request, before S-MODACK's reply: the record controller's
//                  CmpSts_ObserverNotifyTakeFree builds TakeFree (788) after 790 and before 786, and at the next S1
//                  the application frees the shot natively (api_rec's free from CapBuf_TakeBuff, returning to
//                  0x50b875cb), so the second full shot does the same on the application's shot 1 again (the card
//                  holds two pictures, the second shot's own free due at the S1 after it). S-RECVIEW on the native
//                  route: the sequence's REQUEST_DISPLAY_RECVIEW (294) at the release starts the hold once, its
//                  END_RECVIEW ends it. The player lists S-TAKEPIC, S-TAKECMPL and S-TAKEFREE. The control
//                  (S-TAKEPIC off): the request is taken and not answered, no 791, no take-free event, and
//                  H-SHOTALLOC allocates and frees a shot of its own beside the application's. S-AFRESULT (4.1.18):
//                  S1's take-ready is preceded by TAKE_FOCUS's AF result 0x04040024, the sequence takes
//                  CapAFL_Notify_OK (781) in phase 102 before 794 and posts START_FOCUS and END_FOCUS itself
//                  (END_FOCUS's parameter 0, the sequence's precedence-take flag), and S-RELSEQ posts nothing at S1
//                  in either shot (the player lists S-AFRESULT too); the control's S1 keeps S-RELSEQ's END_FOCUS
//                  and publishes no AF result. S-RELSEQ retired on the route (4.1.21): the player does not list it
//                  (its control does); the units: an S1 with no AF result and an S2 with no take-picture request
//                  post and time nothing on the route, S-RELSEQ's S1 and S2 off it as before, a movie on the route
//                  stops the session; S-AFRESULT's and S-TAKEFREE's facts on E146 and E147 equal E143's values
//   takePicBodySession (E146, E147: OM_EMU_MODEL) one S-TAKEPIC session, by the counters and the phase query alone
//                  (the E143 watch addresses above are not ported): S1 in MF (the Fn lever to SW_2) to phase 103 with no AF
//                  result and no focus callback; S2 answered and S-TAKECMPL's event posted on the body's own reads,
//                  the sequence in phase 109 with no S-RELSEQ post and its own END_EXPOSE, one picture, S-TAKEFREE's
//                  event; after the releases STANDBY (101) with its own END_SHOOTING_PICTURE and
//                  REQUEST_DISPLAY_RECVIEW (S-RECVIEW's hold); then S-AF (MODE_FOCUS 0) and a second shot: the
//                  application frees the first shot at S1 (the rule takeShot's free), S-AFRESULT's event, the
//                  sequence's START_FOCUS and END_FOCUS(0), two pictures, two take-free events (4.1.21); no TAKE
//                  error log, S-TAKEPIC, S-TAKECMPL, S-TAKEFREE and S-AFRESULT listed, S-RELSEQ not
//   takePicBodyEvents (E146, E147: OM_EMU_MODEL; docs/hle-gaps/4.3.md 4.3.25) the E143 session's events on the body,
//                  watched at the body's own addresses (BODY_WATCH): two full shots as takePicSession's. S1 to phase
//                  103 with 794 in phase 102 (and 781 before it where the body has S-AFRESULT's facts, afResult();
//                  else S-RELSEQ's START_FOCUS and END_FOCUS); S2 824 in phase 103, the application's allocation from
//                  CapBuf_TakeBuff and its take-picture request, the reply, 791 in phase 106, the rec view, the
//                  take-complete observer, 790 in phase 106 and 786 in phase 109 in that order (788 between 790 and
//                  786 where the body has S-TAKEFREE's, takeFree()), REC_EXEC_MAIN's 19 and 16 and their replies;
//                  the releases 828 / 827 / 793 / 1078 in phases 109 / 110 / 111 / 111 and STANDBY; the menu opens
//                  and closes; the second shot the same, on shot 1 again freed at its S1 with S-TAKEFREE, else on
//                  shot 2 with no free; two pictures; no TAKE error log
//   takePicBodyHalfAf (E146, E147: OM_EMU_MODEL; docs/hle-gaps/4.1.md 4.1.24) S1 off S-TAKEPIC's route, control camapp
//                  3 with S-TAKEPIC off, where S-RELSEQ posts S1's focus callbacks by HALF_AF with the body's own ids
//                  (src/fw/ports.mjs FACTS half_af) where the sequence posted none: the session starts in S-AF (the
//                  property reads 0, the lever's SW_1, docs/hle-gaps/4.1.md 4.1.38); in MF, the Fn lever to SW_2
//                  (the property reads 1), the sequence posts no START_FOCUS and S-RELSEQ neither START_FOCUS nor
//                  END_FOCUS, S1 taken
//                  as no AF (no AF OSD); after MODE_FOCUS 0 through the settings' setter (the property reads 0, the
//                  body's MODE_HALF_RELEASE_AF_SAF 1) the sequence posts START_FOCUS and S-RELSEQ END_FOCUS, as
//                  E143's control in takePicSession
// Every session here pins --take stand-in: they read S-TAKEPIC's route (S-TAKERDY's take-ready, S-RELSEQ off it), and
// with CPUs 2 and 3 native on E146 and E147 (opt-in there, docs/hle-gaps/4.1.md 4.1.35) the components' options they
// set make --take auto native
//   takePicNormal  (E143, E146, E147) the normal start's full shot without the rec view (4.7.24; below)
//   node emu/test/test_takepic.mjs [units|session|normal]   (OM_EMU_MODEL=E146 / E147 for the other bodies: the body
//                  sessions alone, takePicNormal among them)
import { fileURLToPath } from 'node:url';
import { settingNames } from '../host/setnames.mjs';
import { MODEL as MODEL_IMPORTED } from '../src/fw/model.mjs';
import { partNamed } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16);
// the sequence's state-4 handler after the event id and the phase (0x50c5b2f2: d0 the phase, the id at (16,sp)); the
// sequence's phase word; the histogram's event, taken in every phase (test_take_ready.mjs)
const SEQ_EVENT = 0x50C5B2F2, SEQ_PHASE = 0x60364A1C, HISTOGRAM = 944;
// api_rec's take-buffer allocation and free (APIs 0x20019 and 0x2001a, docs/hle-gaps/4.3a.md 4.3.13), CapBuf_TakeBuff's
// call of the allocation (0x50b87891, returning to 0x50b87898); the rec view controller's read of the picture
// (0x50bdb01a, which calls api_play 0x5040a86e and divides the two words of the shot's tag 0x9402 it reads, 0x50bdb830)
const SHOT_ALLOC = 0x5040F43A, SHOT_FREE = 0x5040F52E, CAPBUF_ALLOC_RETURN = 0x50B87898, RECVIEW = 0x50BDB01A;
// CapTak_NotifyTakeComplateObserver's notify (vtable 0x60e67cb4 slot 0), which builds CapTak_Take's event 124 from
// TAKE's take-complete event 0x04080033 (docs/hle-gaps/4.1.md 4.1.17)
const TAKE_COMPLETE_OBSERVER = 0x50BCB627;
// TakeFree (788)'s builder, called by CmpSts_ObserverNotifyTakeFree alone (0x50c75752; docs/hle-gaps/4.1.md 4.1.19);
// CapBuf_TakeBuff's call of api_rec's free returns to 0x50b875cb
const TAKE_FREE_BUILDER = 0x50C810D2, CAPBUF_FREE_RETURN = 0x50B875CB;
// the application's queue (6), OlyQeWr and the API sender's return in it, TAKE_EXEC and REC_EXEC_MAIN, the
// take-picture command
const API_EVENT = 6, OLYQEWR = 0x5002C151, API_SEND_RETURN = 0x503EBA07, TAKE_EXEC = 0x5A, REC_MAIN = 0x47, TAKE_COMMAND = 11;
const GUI_SHOOTING = '0x0108';
// The rec view (docs/hle-gaps/4.7.md 4.7.24): on a blank store MODE_RECVIEW (setting 19) holds its default 0, with
// which the rec view controller answers no rec view (0x50bdbba8 reads +416, MODE_RECVIEW's copy 0x50bdc0e4..0x50bdc0ed)
// and the sequence posts no REQUEST_DISPLAY_RECVIEW; the setting rule for 19 (entry 0x605e19f0, list 0x605d647c) maps
// it to 30 while MODE_SELF_SHOT (678) is 1, which the selfie position sets. The sessions that read S-RECVIEW and the
// shot held to the next S1 therefore start at the selfie position (the mutant monpins-selfie, A-MONPINS-1's start
// before 2026-12-13); takePicNormal pins the normal start's shot without the rec view
const RECVIEW_START = 'monpins-selfie';
const RECVIEW_RULE = 0x605E19F0, RECVIEW_RULE_LIST = 0x605D647C, SELF_SHOT_MAP = 0x605D641C;
// MODE_SELF_SHOT and MODE_RECVIEW, by the ids the body's own name table gives (src/fw/setnames.mjs)
const recviewIds = (lab) => {
  const n = settingNames(MODEL_IMPORTED);
  return [n.id('MODE_SELF_SHOT'), n.id('MODE_RECVIEW')].map((id) => lab.get(id));
};

export async function takePicUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { CamApp, TAKERDY_E143, TAKECMPL_E143, takeRequests } = await import('../src/lab/camapp.mjs');
  const tr = takeRequests(), q = TAKE_EXEC, packet = 0x1000, w = [6, 0xF0090000, TAKERDY_E143.take, packet];
  const stub = (on) => {
    const st = {
      takerdy_on: true, takepic_on: on, takepic_held: null, takepic_replies: 0, takepic_merge: new Set(), take_requests: tr, takerdy_takes: [], log: [], acks: [], pumped: 0,
      s: { lab: { lab_time: () => 0, sim: { u32: (a) => (a === packet ? 0x00010001 : a === packet + 4 ? 6 : 0) } } },
      queue_name: (x) => `queue ${x}`, pump() { this.pumped += 1; },
    };
    for (const m of ['take_ready', 'takepic_lists', 'takepic_hold', 'takepic_shot', 'takepic_reply']) st[m] = CamApp.prototype[m];
    return st;
  };
  const off = stub(false);
  ok(off.take_ready(q, w) === 'take' && off.takepic_held === null && off.takepic_shot() === null,
    `S-TAKEPIC off: the request taken (S-TAKERDY's), none held (${JSON.stringify(off.takepic_held)})`);
  const on = stub(true);
  const r = on.take_ready(q, w);
  ok(r === 'take' && on.takepic_held?.id === 1 && on.takepic_held.used === false && on.acks.length === 0,
    `S-TAKEPIC on: the request held with the packet's shot 1 (${JSON.stringify(on.takepic_held)}), no reply yet (${on.acks.length})`);
  on.takepic_reply();
  ok(on.acks.length === 0 && on.takepic_held !== null, 'S-TAKEPIC: no reply before the shot was taken for a picture');
  ok(on.takepic_shot() === 1 && on.takepic_shot() === null, 'S-TAKEPIC: H-SHOTALLOC gets the shot once');
  on.takepic_reply();
  ok(on.acks.length === 1 && on.acks[0].q === q && on.acks[0].w.join() === w.join() && on.takepic_held === null && on.takepic_replies === 1 && on.pumped === 1,
    `S-TAKEPIC: the reply queued once the picture is recorded (${JSON.stringify(on.acks)}), the request released, pumped ${on.pumped}`);
  const then = on.acks[0]?.then;
  ok(then?.kind === 'complete' && then.to === 6 && then.msg.join() === [0, TAKECMPL_E143.event, 0].join() && TAKECMPL_E143.event === 0x04080033,
    `S-TAKECMPL: TAKE's take-complete event after the reply, to the packet's queue (${JSON.stringify(then)})`);
  let thrown = null;
  on.take_ready(q, w);
  try { on.take_ready(q, w); } catch (e) { thrown = e.message; }
  ok(thrown !== null && /still held/.test(thrown), `S-TAKEPIC: a second take-picture request while one is held stops: ${thrown}`);
  // S-TAKEFREE's rule: the still record request (REC_EXEC_MAIN 16) naming at +8 a shot S-TAKEPIC answered, +86 set
  const { TAKEFREE_E143 } = await import('../src/lab/camapp.mjs');
  const P16 = 0x2000, mem = new Map([[P16 + 8, 1], [P16 + 84, 1 << 16]]);
  const byte = (a) => ((mem.get(a & ~3) ?? 0) >>> (8 * (a & 3))) & 0xFF;
  const sfree = {
    takepic_on: true, takepic_shots: new Set([1]), takepic_merge: new Set(), log: [], queue_name: (x) => `queue ${x}`,
    s: { lab: { sim: { u32: (a) => mem.get(a) ?? 0, read: (a, n) => Uint8Array.from({ length: n }, (_, k) => byte(a + k)) } } },
  };
  for (const k of ['take_free', 'record_device', 'host_shot']) sfree[k] = CamApp.prototype[k];
  const Q = { REC_EXEC_MAIN: 0x47, TAKE_EXEC: q };
  ok(TAKEFREE_E143.command === 16 && TAKEFREE_E143.event === 0x040800F0 && TAKEFREE_E143.handle_at === 8 && TAKEFREE_E143.flag_at === 86,
    `S-TAKEFREE: E143's request and event ${JSON.stringify(TAKEFREE_E143)}`);
  const other = [sfree.take_free(Q.TAKE_EXEC, [6, 1, 16, P16], Q), sfree.take_free(Q.REC_EXEC_MAIN, [6, 1, 19, P16], Q)];
  ok(other.every((x) => x === null) && sfree.takepic_shots.has(1), `S-TAKEFREE: another queue's or command 19's request is not the still record request (${JSON.stringify(other)})`);
  const got = sfree.take_free(Q.REC_EXEC_MAIN, [6, 2, 16, P16], Q), again = sfree.take_free(Q.REC_EXEC_MAIN, [6, 3, 16, P16], Q);
  ok(got?.shot === 1 && !sfree.takepic_shots.has(1) && again === null && /not a shot S-TAKEPIC recorded/.test(sfree.log.at(-1)?.[1]),
    `S-TAKEFREE: the still record request of the answered shot 1 publishes once (${JSON.stringify(got)}, then ${JSON.stringify(again)}; ${sfree.log.at(-1)?.[1]})`);
  sfree.takepic_shots.add(1); mem.set(P16 + 84, 0);
  ok(sfree.take_free(Q.REC_EXEC_MAIN, [6, 4, 16, P16], Q) === null && sfree.takepic_shots.has(1) && /\+220 is 0/.test(sfree.log.at(-1)?.[1]),
    `S-TAKEFREE: a request whose +86 is 0 publishes nothing (${sfree.log.at(-1)?.[1]})`);
  sfree.takepic_on = false; mem.set(P16 + 84, 1 << 16);
  ok(sfree.take_free(Q.REC_EXEC_MAIN, [6, 5, 16, P16], Q) === null, 'S-TAKEFREE: nothing without S-TAKEPIC');
  // S-TAKECMPL's facts on E146 and E147: the rule's reads equal E143's values
  const { FACTS } = await import('../src/fw/ports.mjs');
  for (const code of ['E146', 'E147']) {
    const tc = FACTS[code]?.take_complete;
    ok(tc?.event === TAKECMPL_E143.event && tc?.queue_at === TAKECMPL_E143.queue_at, `S-TAKECMPL: ${code}'s take_complete ${JSON.stringify(tc)} (E143 ${JSON.stringify(TAKECMPL_E143)})`);
  }
  // S-AFRESULT (4.1.18): the take-ready's event carries the AF result's turn only with S-TAKEPIC; the AF result is
  // published through TAKE_FOCUS's publish with the in-focus or the not-in-focus code, parameter 0, and none where S1
  // runs no AF (4.1.21: where the sequence posted no START_FOCUS in the step, its own focus-mode test); key() then
  // leaves S1's focus callbacks to the sequence
  const camapp = await import('../src/lab/camapp.mjs'), { AFRESULT_E143 } = camapp;
  const ready = [6, 0xF0050000, TAKERDY_E143.ready, packet];
  const rOff = stub(false).take_ready(q, ready), rOn = stub(true).take_ready(q, ready);
  ok(rOff?.af === undefined && rOn?.af === true && rOn.to === 6 && rOn.msg.join() === [0, TAKERDY_E143.event, 0].join(),
    `S-AFRESULT: the take-ready's event ${JSON.stringify(rOn)} carries the AF result's turn with S-TAKEPIC alone (off: ${JSON.stringify(rOff)})`);
  const afStub = (half, focus) => {
    const { CBS } = camapp;
    const st = { log: [], calls: [], settles: [], afresult_events: 0, afresult_step: null, focus_ok: () => focus,
      native_cbs_step: new Set(half ? [CBS.START_FOCUS] : []),
      s: { settle(w) { st.settles.push(w); }, lab: { call(fn, regs) { st.calls.push([fn, regs.d0 >>> 0, regs.d1]); return { d0: 0 }; } } } };
    st.af_result = CamApp.prototype.af_result;
    st.af_result();
    return st;
  };
  const inF = afStub(true, true), outF = afStub(true, false), mf = afStub(false, true);
  ok(inF.calls.length === 1 && inF.calls[0][0] === AFRESULT_E143.publish && inF.calls[0][1] === 0x04040024 && inF.calls[0][2] === 0 && inF.afresult_step?.ok === true && inF.afresult_events === 1 && inF.settles.length === 1
    && outF.calls[0]?.[1] === 0x04040025 && outF.afresult_step?.ok === false && AFRESULT_E143.ng === 0x04040025,
    `S-AFRESULT: in focus ${JSON.stringify(inF.calls)}, not in focus ${JSON.stringify(outF.calls)} (publish ${h8(AFRESULT_E143.publish)})`);
  ok(mf.calls.length === 0 && mf.afresult_step === null && mf.afresult_events === 0, `S-AFRESULT: none where S1 runs no AF (${JSON.stringify(mf.calls)})`);
  const keyStub = (afr, { route = false, downs = ['s1'], funcs = [], asked = false } = {}) => {
    const st = { posts: [], timed: [], uploads: [], log: [], funcs: [...funcs], recording: null, takepic_held: null, takepic_due: null, takepic_on: route, shooting: true, s1_af: null, af_stage: null,
      native_cbs_step: new Set(), native_shot_started: false, afresult_step: afr, release: 0, views: new Map(),
      in_recview: false, s: { scene: null, opts: {}, lab: { lab_time: () => 0, get: (id) => (id === 19 ? 5 : 0) }, pressed: new Set(downs) },
      timer: null, release_timer: () => null, release_bulb: () => false, release_refused() {}, takepic_auto_wait() {}, release_series: () => null, several_with: () => null, merge_open() {}, procap_start() {}, aebkt: null, aebkt_sync() {}, half_af: () => true, focus_ok: () => true, af_lock() {}, af_lock_post() {}, post(n) { st.posts.push(n); }, at(t, n) { st.timed.push(n); }, tick() {},
      af_upload(i, f) { st.uploads.push([i, f.length]); } };
    for (const m of ['key', 'relseq_retired', 'takepic_lists', 'release_start', 'release_expose', 'frame_open', 'release_recview', 'finger_down', 's1_result', 'af_native']) st[m] = CamApp.prototype[m];
    if (asked) st.native_cbs_step.add(camapp.CBS.START_FOCUS);
    st.key(downs);
    return st;
  };
  const native = keyStub({ ok: true }), relseq = keyStub(null);
  ok(native.posts.length === 0 && native.uploads.length === 1 && native.uploads[0][1] === 1 && native.afresult_step === null
    && relseq.posts.join() === 'START_FOCUS,END_FOCUS',
    `S-AFRESULT: S1 with the AF result in the step posts ${JSON.stringify(native.posts)} (want none; S-AFOSD ${JSON.stringify(native.uploads)}), without it S-RELSEQ's ${JSON.stringify(relseq.posts)}`);
  // the AF's result after the key's step (docs/hle-gaps/4.4.md 4.4.24): with START_FOCUS in the step S1 waits for it, and
  // S-SCENE focuses once when it comes; not without START_FOCUS (MF), nor under the mutant afresult-late, nor after S1 up
  const late = ({ asked = true, mutant = null, up = false } = {}) => {
    const st = keyStub(null, { route: true, asked }), before = st.s1_af;
    st.focused = 0; st.procap_end = () => {}; st.s.opts = { mutant }; st.s.scene_focus = () => { st.focused += 1; };
    if (up) st.key([], false, ['s1']);
    st.af_native(true); st.af_native(true);
    return [before, st.s1_af, st.focused, st.osd_native ?? false];
  };
  const lates = [late(), late({ asked: false }), late({ mutant: 'afresult-late' }), late({ up: true })];
  ok(JSON.stringify(lates) === '[[false,true,1,true],[false,false,0,false],[false,false,0,false],[false,null,0,false]]',
    `the AF's result after the key's step: [S1's AF before, after, S-SCENE's focuses, the firmware's frame]: ${JSON.stringify(lates)}`);
  // S-RELSEQ retired on S-TAKEPIC's native route (4.1.21): an S1 with no take-ready in its step and an S2 with no
  // take-picture request post nothing and time nothing; off the route (S-TAKEPIC off, control camapp 1) S-RELSEQ's
  // S2 posts its callbacks as before; a movie on the route stops the session
  const r1 = keyStub(null, { route: true }), r2 = keyStub(null, { route: true, downs: ['s1', 's2'] }), off2 = keyStub(null, { downs: ['s1', 's2'] });
  ok(r1.posts.length === 0 && r1.uploads.length === 0 && /no AF result in the step .*retired/.test(r1.log.at(-1)?.[1])
    && r2.posts.length === 0 && r2.timed.length === 0 && r2.release === 0 && /without a take-picture request/.test(r2.log.at(-1)?.[1]),
    `S-RELSEQ retired on the route: S1 posts ${JSON.stringify(r1.posts)} (${r1.log.at(-1)?.[1]}), S2 posts ${JSON.stringify(r2.posts)} and times ${JSON.stringify(r2.timed)} (${r2.log.at(-1)?.[1]}), want none`);
  ok(off2.posts.join() === 'START_FOCUS,END_FOCUS,START_SHOOTING_PICTURE,START_EXPOSE' && off2.timed.join() === 'END_EXPOSE,END_SHOOTING_PICTURE,START_RECVIEW,END_RECVIEW,START_THROUGH_IMAGE_PROCESS' && off2.release === 1,
    `S-RELSEQ off the route: S1 and S2 post ${JSON.stringify(off2.posts)}, time ${JSON.stringify(off2.timed)}`);
  const { fact } = await import('../src/fw/model.mjs');
  // RECORDING_MOVIE on the route is the application's own, beside the components' movie route (4.1.27): logged, no
  // S-RELSEQ posts or recording time
  let movie = null, mv = null;
  try { mv = keyStub(null, { route: true, downs: [], funcs: [fact('func_movie', 27)] }); } catch (e) { movie = e.message; }
  ok(movie === null && mv.posts.length === 0 && mv.timed.length === 0 && mv.recording === null && /^RECORDING_MOVIE .* native route.*retired/.test(mv.log.at(-1)?.[1]),
    `S-RELSEQ retired on the route: a native RECORDING_MOVIE posts and times nothing: ${movie ?? JSON.stringify({ posts: mv.posts, timed: mv.timed, recording: mv.recording, log: mv.log.at(-1) })}`);
  // S-AFRESULT's and S-TAKEFREE's facts on E146 and E147 (the rules afResult and takeFree, src/fw/ports.mjs) equal E143's
  for (const code of ['E146', 'E147']) {
    const af = FACTS[code]?.af_result, tf = FACTS[code]?.take_free;
    ok(af?.ok === AFRESULT_E143.ok && af?.ng === AFRESULT_E143.ng, `S-AFRESULT: ${code}'s af_result ${JSON.stringify(af)}`);
    ok(['command', 'handle_at', 'flag_at', 'event'].every((k) => tf?.[k] === TAKEFREE_E143[k]), `S-TAKEFREE: ${code}'s take_free ${JSON.stringify(tf)} (E143 ${JSON.stringify(TAKEFREE_E143)})`);
  }
  return { checks, bad };
}

export async function takePicSession() {
  const u = await takePicUnits();
  const bad = [...u.bad];
  let checks = u.checks;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { disasm, runtime } = await import('../src/lab/hle.mjs');
  const { CBS, CBS_REQUEST_DISPLAY_RECVIEW } = await import('../src/lab/camapp.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  // --take stand-in: S-TAKERDY's route, the default's, named for the flip of docs/hle-gaps/4.1.md 4.1.32 (the native
  // route's shots are test_take_native.mjs's)
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', take: 'stand-in', x_mutant: RECVIEW_START };
  const session = (tag, reply, run) => {
    const pl = new Player(args, env);
    pl.camapp_components = true; pl.camapp_native_tra = true; pl.take_reply = reply;
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, ca = s.camapp;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const key = (k, d) => { const rec = s.key(k, d); ca.pump(); return rec; };
      const tap = (k) => { const rec = key(k, 'down'); idle(100); key(k, 'up'); idle(800); return rec; };
      const u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
      const seen = [], allocs = [], frees = [], posts = [], replies = [];
      const watch = (at, fn, name) => {
        if (lab.hooks.has(runtime(at))) throw new Error(`${h8(at)} carries the lab's hook ${lab.hooks.get(runtime(at))[1]}`);
        lab.observe(at, fn, name);
      };
      watch(SEQ_EVENT, (l, r) => { const id = u16((r.sp >>> 0) + 16); if (id !== HISTOGRAM) seen.push(`event ${id} in phase ${r.d0}`); }, 'test sequence');
      watch(RECVIEW, () => seen.push('rec view'), 'test rec view');
      watch(TAKE_COMPLETE_OBSERVER, () => seen.push('take complete'), 'test take complete');
      watch(TAKE_FREE_BUILDER, (l, r) => seen.push(`788 for shot ${r.d0 & 0xFFFF}`), 'test take free');
      // S-RELSEQ's posts (its post_all, which every callback it posts goes through)
      const relseq = [], post_all = ca.post_all.bind(ca);
      ca.post_all = (list) => { relseq.push(...list.map(([name]) => name)); return post_all(list); };
      watch(SHOT_ALLOC, (l, r) => allocs.push(h8(disasm(r.mdr))), 'test shot allocation');
      watch(SHOT_FREE, (l, r) => frees.push([r.d0 & 0xFFFF, h8(disasm(r.mdr))]), 'test shot free');
      // the API sender's posts to TAKE_EXEC and REC_EXEC_MAIN, and what reaches the application's queue with one of
      // their tokens
      lab.wrap(OLYQEWR, (prev) => (h, r) => {
        const q = r.d0 & 0xFFFF, m = lab.sim.u32(r.a0 >>> 0) >>> 0, w = [0, 1, 2, 3].map((k) => lab.sim.u32(m + 4 * k) >>> 0);
        if ((q === TAKE_EXEC || q === REC_MAIN) && disasm(r.mdr) === API_SEND_RETURN) posts.push({ q, token: w[1], command: w[2], shot: q === TAKE_EXEC ? lab.sim.u32(w[3]) & 0xFFFF : null });
        else if (q === API_EVENT && posts.some((x) => x.token === w[1])) {
          const p = posts.find((x) => x.token === w[1]);
          replies.push(`reply to ${p.q === TAKE_EXEC ? 'TAKE_EXEC' : 'REC_EXEC_MAIN'} ${p.command}`);
          if (p.q === TAKE_EXEC && p.command === TAKE_COMMAND) seen.push('reply to the take-picture request');
        }
        return prev(h, r);
      }, 'test posts and replies');
      const phase = () => lab.sim.u32(SEQ_PHASE);
      run({ pl, s, lab, ca, idle, key, tap, u16, seen, allocs, frees, posts, replies, relseq, phase });
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  };
  session('S-TAKEPIC', true, (t) => {
    const { pl, s, lab, ca, idle, key, tap, u16, seen, allocs, frees, posts, replies, relseq, phase } = t;
    const native = (from) => ca.native_cbs.slice(from).map(([id]) => id);
    idle(2000);
    ok(recviewIds(lab).join() === '1,30', `the selfie start (${RECVIEW_START}): MODE_SELF_SHOT, MODE_RECVIEW ${recviewIds(lab).join(', ')} (want 1, 30)`);
    tap('menu'); tap('menu');
    seen.length = 0; relseq.length = 0;
    const s1n = ca.native_cbs.length;
    key('s1', 'down'); idle(600);
    ok(ca.takepic_on === true && phase() === 103 && ca.takerdy_events === 1, `S-TAKEPIC on (${ca.takepic_on}); S1 to phase ${phase()} on S-TAKERDY's event (${ca.takerdy_events})`);
    const s1 = seen.splice(0), s1cbs = ca.native_cbs.slice(s1n), endFocus = s1cbs.filter(([id]) => id === CBS.END_FOCUS);
    ok(ca.afresult_events === 1 && s1.indexOf('event 781 in phase 102') > 0 && s1.indexOf('event 781 in phase 102') < s1.indexOf('event 794 in phase 102')
      && s1cbs.some(([id]) => id === CBS.START_FOCUS) && endFocus.length === 1 && endFocus[0][1] === 0 && relseq.length === 0,
      `S-AFRESULT: S1 ${JSON.stringify(s1)} (781 in phase 102 before 794), AF results ${ca.afresult_events}; the sequence's callbacks ${JSON.stringify(s1cbs)} (START_FOCUS ${CBS.START_FOCUS}, END_FOCUS ${CBS.END_FOCUS} once with 0), S-RELSEQ's ${JSON.stringify(relseq)} (want none)`);
    seen.length = 0; relseq.length = 0;
    const p0 = posts.length, r0 = replies.length, n0 = ca.native_cbs.length;
    key('s2', 'down'); idle(700);
    const s2 = seen.splice(0), take = posts.slice(p0).filter((x) => x.q === TAKE_EXEC), rec = posts.slice(p0).filter((x) => x.q === REC_MAIN);
    const at = (x) => s2.indexOf(x);
    const rv = s.storage.rec, T = rv.shot, id = take[0]?.shot;
    const flags = id ? u16(T.record.table + T.record.entry * id) : 0;
    ok(take.length === 1 && take[0].command === TAKE_COMMAND && allocs.length === 1 && allocs[0] === h8(CAPBUF_ALLOC_RETURN) && id === 1 && frees.length === 0
      && (flags & 4) !== 0 && rv.take_fill_runs === 1 && ca.card_images() === 1,
      `S-TAKEPIC: the application's shot: the take-picture request ${JSON.stringify(take)}, allocations from ${JSON.stringify(allocs)} (want CapBuf_TakeBuff's ${h8(CAPBUF_ALLOC_RETURN)} alone), frees ${JSON.stringify(frees)}, the shot's flags ${h8(flags)}, H-TAKEFILLS runs ${rv.take_fill_runs}, pictures ${ca.card_images()}`);
    ok(at('event 824 in phase 103') === 0 && at('reply to the take-picture request') > 0 && at('event 791 in phase 106') > at('reply to the take-picture request')
      && at('rec view') > at('event 791 in phase 106') && ca.takepic_replies === 1 && ca.takepic_held === null,
      `S-TAKEPIC: S2 ${JSON.stringify(s2)}; replies ${ca.takepic_replies}`);
    ok(at('take complete') > at('reply to the take-picture request') && at('event 790 in phase 106') > at('take complete') && at('event 790 in phase 106') > at('rec view')
      && at('event 786 in phase 109') > at('event 790 in phase 106') && phase() === 109 && ca.takecmpl_events === 1,
      `S-TAKECMPL: TAKE's take-complete event, CapTak_NotifyTakeComplateObserver, 790 in phase 106, 786 in phase 109: S2 ${JSON.stringify(s2)}; phase ${phase()}, events ${ca.takecmpl_events}`);
    ok(at('788 for shot 1') > at('event 790 in phase 106') && at('event 786 in phase 109') > at('788 for shot 1') && ca.takefree_events === 1 && frees.length === 0,
      `S-TAKEFREE: REC_IMAGE's take-free event for shot 1 brings TakeFree (788) after 790 and before 786: S2 ${JSON.stringify(s2)}; events ${ca.takefree_events}, frees so far ${JSON.stringify(frees)}`);
    ok(relseq.length === 0 && native(n0).includes(CBS.START_EXPOSE) && native(n0).includes(CBS.END_EXPOSE) && ca.takepic_due === null,
      `S-TAKEPIC's native route: S-RELSEQ's posts at S2 ${JSON.stringify(relseq)} (want none); the sequence's own ${JSON.stringify(native(n0))} (START_EXPOSE ${CBS.START_EXPOSE} and END_EXPOSE ${CBS.END_EXPOSE} among them)`);
    ok(rec.map((x) => x.command).join() === '19,16' && replies.slice(r0).join() === 'reply to TAKE_EXEC 11,reply to REC_EXEC_MAIN 19,reply to REC_EXEC_MAIN 16',
      `S-TAKEPIC: REC_EXEC_MAIN's requests after 791 ${JSON.stringify(rec)}, the replies ${JSON.stringify(replies.slice(r0))}`);
    const n1 = ca.native_cbs.length;
    key('s2', 'up'); key('s1', 'up'); idle(2000);
    const ups = seen.splice(0);
    ok(ups.join() === 'event 828 in phase 109,event 827 in phase 110,event 793 in phase 111,event 1078 in phase 111' && phase() === 101
      && native(n1).includes(CBS.END_SHOOTING_PICTURE) && relseq.length === 0 && frees.length === 0 && s.status().gui === GUI_SHOOTING,
      `S-TAKECMPL: the releases ${JSON.stringify(ups)}, phase ${phase()} (want STANDBY 101); the sequence's callbacks ${JSON.stringify(native(n1))} (END_SHOOTING_PICTURE ${CBS.END_SHOOTING_PICTURE} among them), S-RELSEQ's ${JSON.stringify(relseq)}; the shot not freed (${JSON.stringify(frees)}); GUI ${s.status().gui}`);
    ok(native(n1).includes(CBS_REQUEST_DISPLAY_RECVIEW) && ca.recview_native_holds === 1,
      `S-RECVIEW on the native route: the sequence's REQUEST_DISPLAY_RECVIEW (${CBS_REQUEST_DISPLAY_RECVIEW}) among ${JSON.stringify(native(n1))}, holds ${ca.recview_native_holds}`);
    const open = tap('menu'), gui = s.status().gui;
    tap('menu'); idle(500);
    ok(open.events.length > 0 && gui !== GUI_SHOOTING && s.status().gui === GUI_SHOOTING && phase() === 101,
      `S-TAKECMPL: MENU after the shot sets ${open.events.length} GUI events and opens ${gui}; closed ${s.status().gui}, phase ${phase()}`);
    ok(native(n1).includes(CBS.END_RECVIEW) && ca.recview_native === false && ca.takepic_route === false && ca.recview_native_holds === 1,
      `S-RECVIEW on the native route: ended at the sequence's END_RECVIEW (${CBS.END_RECVIEW} in ${JSON.stringify(native(n1))}): holding ${ca.recview_native}, route ${ca.takepic_route}`);
    seen.length = 0;
    const p2 = posts.length;
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
    const second = seen.splice(0), take2 = posts.slice(p2).filter((x) => x.q === TAKE_EXEC && x.command === TAKE_COMMAND);
    ok(second.includes('event 790 in phase 106') && second.includes('788 for shot 1') && second.at(-1) === 'event 1078 in phase 111' && phase() === 101 && take2.length === 1 && take2[0].shot === 1
      && ca.card_images() === 2 && ca.takepic_replies === 2 && ca.takecmpl_events === 2 && ca.takefree_events === 2 && relseq.length === 0 && second.includes('event 781 in phase 102') && ca.afresult_events === 2,
      `S-TAKEFREE: a second full shot ${JSON.stringify(second)}, phase ${phase()}; its request ${JSON.stringify(take2)} (the application's shot 1 again, freed at this S1), pictures ${ca.card_images()}, replies ${ca.takepic_replies}, events ${ca.takecmpl_events} / ${ca.takefree_events}, S-AFRESULT's ${ca.afresult_events}, S-RELSEQ's posts ${JSON.stringify(relseq)} (want none)`);
    ok(frees.length === 1 && frees[0][0] === 1 && frees[0][1] === h8(CAPBUF_FREE_RETURN) && ca.recview_native_holds === 2,
      `S-TAKEFREE: the application freed shot 1 through CapBuf_TakeBuff (${h8(CAPBUF_FREE_RETURN)}) at the second S1, its second use not yet (frees ${JSON.stringify(frees)}); S-RECVIEW holds ${ca.recview_native_holds}`);
    const used = pl.stand_ins_in_use(), listed = ['S-TAKEPIC', 'S-TAKECMPL', 'S-TAKEFREE', 'S-AFRESULT'].map((x) => used.includes(x));
    ok(listed.every(Boolean) && !used.includes('S-RELSEQ'), `S-TAKEPIC, S-TAKECMPL, S-TAKEFREE and S-AFRESULT listed (${listed.join(', ')}), S-RELSEQ not (retired: ${used.includes('S-RELSEQ')})`);
    ok(!lab.kernel.errors.some(([c]) => (c >>> 24) === 0x25), `S-TAKEPIC: no TAKE error log (${lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25).map(([c]) => h8(c))})`);
  });
  session('control (S-TAKEPIC off)', false, (t) => {
    const { pl, ca, idle, key, tap, seen, allocs, frees, posts, relseq, phase } = t;
    idle(2000);
    tap('menu'); tap('menu');
    seen.length = 0; relseq.length = 0;
    key('s1', 'down'); idle(600);
    ok(relseq.includes('END_FOCUS') && ca.afresult_events === 0 && !seen.includes('event 781 in phase 102') && !pl.stand_ins_in_use().includes('S-AFRESULT'),
      `control: S1 keeps S-RELSEQ's END_FOCUS (${JSON.stringify(relseq)}), no AF result (${ca.afresult_events}; ${JSON.stringify(seen)})`);
    ok(pl.stand_ins_in_use().includes('S-RELSEQ'), 'control: S-RELSEQ listed');
    seen.length = 0; relseq.length = 0;
    key('s2', 'down'); idle(700);
    ok(relseq.includes('END_SHOOTING_PICTURE') && relseq.includes('END_EXPOSE') && !seen.some((x) => /790|788|take complete/.test(x)) && ca.takecmpl_events === 0 && ca.takefree_events === 0
      && !pl.stand_ins_in_use().includes('S-TAKECMPL') && !pl.stand_ins_in_use().includes('S-TAKEFREE') && ca.recview_native_holds === 0,
      `control: S-RELSEQ's posts at S2 ${JSON.stringify(relseq)} (END_EXPOSE and END_SHOOTING_PICTURE among them), no take-complete or take-free event, no native rec view hold (${JSON.stringify(seen)})`);
    const take = posts.filter((x) => x.q === TAKE_EXEC && x.command === TAKE_COMMAND);
    ok(ca.takepic_on === false && take.length === 1 && !seen.some((x) => /791|reply to the take-picture/.test(x)) && phase() === 106 && ca.takepic_replies === 0
      && allocs.length === 2 && allocs[0] === h8(CAPBUF_ALLOC_RETURN) && allocs[1] !== allocs[0] && frees.length === 1 && frees[0][0] === take[0].shot + 1 && ca.card_images() === 1,
      `control: the request ${JSON.stringify(take)} not answered (${JSON.stringify(seen)}), phase ${phase()}; allocations ${JSON.stringify(allocs)} (the application's, then H-SHOTALLOC's own), frees ${JSON.stringify(frees)}`);
  });
  return { checks, bad };
}

// The normal start's full shot (E143, E146, E147: OM_EMU_MODEL; docs/hle-gaps/4.7.md 4.7.24): A-MONPINS-2's start on a
// blank store, S-TAKEPIC on. MODE_SELF_SHOT and MODE_RECVIEW read 0; the shot goes through 791, 790 and 786 to STANDBY
// after the releases with the sequence's own END_SHOOTING_PICTURE, but the rec view controller is never called, the
// sequence posts no REQUEST_DISPLAY_RECVIEW (S-RECVIEW holds nothing), the application asks REC_EXEC_MAIN for no
// command 19, and with no rec view to hold it frees the shot within S2 (after S-TAKEFREE's event), not at the next S1.
// On E143 the image's facts (D): MODE_RECVIEW's default 0 and no mode-dependent default for it; the setting rule's
// entry for 19 with its four records, the third conditioned on MODE_SELF_SHOT 1 and mapping every value to 30
export async function takePicNormal() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { A, MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CBS, CBS_REQUEST_DISPLAY_RECVIEW } = await import('../src/lab/camapp.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const names = settingNames(MODEL), RECVIEW_ID = names.id('MODE_RECVIEW'), SELF_SHOT_ID = names.id('MODE_SELF_SHOT');
  if (MODEL === 'E143') {
    const { imageView } = await import('../src/fw/image.mjs');
    const v = imageView(env.rom, IMAGE_BASE, MODEL);
    let inDefaults = false;
    for (let a = 0x605E9198, r = 0; v.u16(a) !== 0 && r < 64; a += 12, r++) for (let i = 0; i < v.u16(a + 8); i++) if (v.u16(v.u32(a + 4) + 8 * i) === RECVIEW_ID) inDefaults = true;
    ok(RECVIEW_ID === 19 && SELF_SHOT_ID === 678 && v.u32(0x605F9200 + 4 * RECVIEW_ID) === 0 && !inDefaults,
      `E143: MODE_RECVIEW ${RECVIEW_ID}, MODE_SELF_SHOT ${SELF_SHOT_ID}; MODE_RECVIEW's default ${v.u32(0x605F9200 + 4 * RECVIEW_ID)}, ${inDefaults ? 'in' : 'not in'} the mode-dependent defaults`);
    // the rule's entry {u16 id, u16 3200, u32 list, u32 n, ...} and its third record {u32 condition, u32 n, u32 map,
    // u16 pairs, u16}: the condition {u16 678, u16 1}, the map's 12 pairs {u16 from, u16 to} all to 30
    const rec = RECVIEW_RULE_LIST + 16 * 2, cond = v.u32(rec), map = v.u32(rec + 8), pairs = v.u16(rec + 12);
    const tos = Array.from({ length: pairs }, (_, i) => v.u16(map + 4 * i + 2)), froms = Array.from({ length: pairs }, (_, i) => v.u16(map + 4 * i));
    ok(v.u16(RECVIEW_RULE) === RECVIEW_ID && v.u16(RECVIEW_RULE + 2) === 3200 && v.u32(RECVIEW_RULE + 4) === RECVIEW_RULE_LIST && v.u32(RECVIEW_RULE + 8) === 4
      && v.u32(rec + 4) === 1 && v.u16(cond) === SELF_SHOT_ID && v.u16(cond + 2) === 1 && map === SELF_SHOT_MAP && pairs === 12 && tos.every((x) => x === 30) && froms.includes(0),
      `E143: the setting rule for MODE_RECVIEW (${h8(RECVIEW_RULE)}): its third record's condition {${v.u16(cond)}, ${v.u16(cond + 2)}}, map ${h8(map)} of ${pairs}: ${froms.join(',')} -> ${tos.join(',')}`);
  }
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', take: 'stand-in' };
  const PHASE_QUERY = A(0x50AB57E9), FREE_AT = MODEL === 'E143' ? SHOT_FREE : FACTS[MODEL].take_shot.free, RV_AT = MODEL === 'E143' ? RECVIEW : BODY_WATCH[MODEL]?.recview;
  const pl = new Player(args, env);
  pl.camapp_components = true; pl.camapp_native_tra = true; pl.take_reply = true;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { const rec = s.key(k, d); ca.pump(); return rec; };
    const tap = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(800); };
    const phase = () => lab.call(PHASE_QUERY, {}, null, null, 200000).d0;
    const frees = [], views = [];
    lab.observe(FREE_AT, (l, r) => frees.push(r.d0 & 0xFFFF), 'test shot free');
    lab.observe(RV_AT, () => views.push(lab.lab_time()), 'test rec view');
    idle(2000);
    const used0 = pl.stand_ins_in_use();
    ok(s.monitor_normal === true && recviewIds(lab).join() === '0,0' && used0.includes('A-MONPINS-2') && !used0.includes('A-MONPINS-1'),
      `${MODEL}: the normal start (${s.monitor_normal}): MODE_SELF_SHOT, MODE_RECVIEW ${recviewIds(lab).join(', ')} (want 0, 0); A-MONPINS-2 listed ${used0.includes('A-MONPINS-2')}, A-MONPINS-1 ${used0.includes('A-MONPINS-1')}`);
    tap('menu'); tap('menu');
    key('s1', 'down'); idle(600);
    const n0 = ca.native_cbs.length, native = () => ca.native_cbs.slice(n0).map(([id]) => id);
    key('s2', 'down'); idle(700);
    ok(ca.takepic_replies === 1 && ca.takecmpl_events === 1 && ca.takefree_events === 1 && phase() === 109 && ca.card_images() === 1 && frees.length === 1 && frees[0] === 1 && views.length === 0,
      `${MODEL}: S2 answered (${ca.takepic_replies}), S-TAKECMPL's and S-TAKEFREE's events (${ca.takecmpl_events}, ${ca.takefree_events}), phase ${phase()} (want 109), pictures ${ca.card_images()}; the application frees shot 1 within S2 (${JSON.stringify(frees)}), the rec view controller not called (${views.length})`);
    key('s2', 'up'); key('s1', 'up'); idle(2500);
    ok(phase() === 101 && native().includes(CBS.END_SHOOTING_PICTURE) && !native().includes(CBS_REQUEST_DISPLAY_RECVIEW) && ca.recview_native_holds === 0 && views.length === 0 && frees.length === 1,
      `${MODEL}: after the releases phase ${phase()} (want STANDBY 101); the sequence's callbacks ${JSON.stringify(native())} (END_SHOOTING_PICTURE ${CBS.END_SHOOTING_PICTURE}, no REQUEST_DISPLAY_RECVIEW ${CBS_REQUEST_DISPLAY_RECVIEW}), S-RECVIEW holds ${ca.recview_native_holds}, frees ${JSON.stringify(frees)}`);
    const errs = lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25);
    ok(errs.length === 0, `${MODEL}: TAKE error logs ${errs.map(([c]) => h8(c)).join(' ') || 'none'}`);
  } catch (e) { bad.push(`${MODEL}: normal start: ${e.message.slice(0, 800)}`); }
  pl.close_session();
  return { checks, bad };
}

// E146 and E147 (OM_EMU_MODEL): one S-TAKEPIC session by the counters, the native callbacks and the phase query
// (0x50ab57e9 through A(), as test_c3take.mjs reads it)
// (the units are E143's: its queues and stand-in constants; they run in the E143 process)
export async function takePicBodySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CBS, CBS_REQUEST_DISPLAY_RECVIEW } = await import('../src/lab/camapp.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', take: 'stand-in', x_mutant: RECVIEW_START };
  const PHASE_QUERY = A(0x50AB57E9);
  const pl = new Player(args, env);
  pl.camapp_components = true; pl.camapp_native_tra = true; pl.take_reply = true;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { const rec = s.key(k, d); ca.pump(); return rec; };
    const tap = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(800); };
    const phase = () => lab.call(PHASE_QUERY, {}, null, null, 200000).d0;
    const relseq = [], post_all = ca.post_all.bind(ca);
    ca.post_all = (list) => { relseq.push(...list.map(([name]) => name)); return post_all(list); };
    // api_rec's free of a take buffer (the rule takeShot's free, src/fw/ports.mjs FACTS take_shot), counted
    const { FACTS } = await import('../src/fw/ports.mjs');
    const frees = [];
    lab.observe(FACTS[MODEL].take_shot.free, (l, r) => frees.push(r.d0 & 0xFFFF), 'test shot free');
    idle(2000);
    ok(recviewIds(lab).join() === '1,30', `${MODEL}: the selfie start (${RECVIEW_START}): MODE_SELF_SHOT, MODE_RECVIEW ${recviewIds(lab).join(', ')} (want 1, 30)`);
    tap('menu'); tap('menu');
    // MF by the Fn lever to API_LEVER_SW_2 (input 0; MODE_AF_CHANGE 1, the property 25 then reads 1): the bodies start
    // at the lever's SW_1 in S-AF since 2026-12-05 (src/lab/play.mjs idle_images, docs/hle-gaps/4.1.md 4.1.38), where
    // until then their idle image's SW_2 started them in MF
    const MM = await import('../src/lab/menu.mjs');
    s.switch_input('lever', 0); ca.pump(); idle(1000);
    const s1n = ca.native_cbs.length;
    key('s1', 'down'); idle(600);
    ok(ca.takepic_on === true && phase() === 103 && ca.takerdy_events === 1, `${MODEL}: S-TAKEPIC on (${ca.takepic_on}); S1 to phase ${phase()} on S-TAKERDY's event (${ca.takerdy_events})`);
    // in MF (the focus-mode property reads 1, X): the sequence asks no AF, posts neither START_FOCUS nor END_FOCUS, and
    // S-AFRESULT publishes nothing (4.1.21); S-RELSEQ, retired, nothing
    const s1cbs = ca.native_cbs.slice(s1n).map(([id]) => id);
    ok(ca.afresult_events === 0 && !s1cbs.includes(CBS.START_FOCUS) && !s1cbs.includes(CBS.END_FOCUS) && relseq.length === 0,
      `${MODEL}: S1 in MF: S-AFRESULT's events ${ca.afresult_events} (want 0); the sequence's S1 callbacks ${JSON.stringify(s1cbs)} (no START_FOCUS ${CBS.START_FOCUS} or END_FOCUS ${CBS.END_FOCUS}), S-RELSEQ's ${JSON.stringify(relseq)} (want none)`);
    relseq.length = 0;
    const n0 = ca.native_cbs.length, native = () => ca.native_cbs.slice(n0).map(([id]) => id);
    key('s2', 'down'); idle(700);
    ok(ca.takepic_replies === 1 && ca.takecmpl_events === 1 && phase() === 109 && ca.card_images() === 1 && relseq.length === 0
      && native().includes(CBS.START_EXPOSE) && native().includes(CBS.END_EXPOSE),
      `${MODEL}: S2 answered (${ca.takepic_replies}), S-TAKECMPL's event (${ca.takecmpl_events}), phase ${phase()} (want 109), pictures ${ca.card_images()}, S-RELSEQ's posts ${JSON.stringify(relseq)}, the sequence's own ${JSON.stringify(native())}`);
    ok(ca.takefree_events === 1 && frees.length === 0, `${MODEL}: S-TAKEFREE's take-free event for the still record request (${ca.takefree_events}), no free yet (${JSON.stringify(frees)})`);
    key('s2', 'up'); key('s1', 'up'); idle(2500);
    ok(phase() === 101 && native().includes(CBS.END_SHOOTING_PICTURE) && native().includes(CBS_REQUEST_DISPLAY_RECVIEW) && ca.recview_native_holds === 1 && relseq.length === 0,
      `${MODEL}: after the releases phase ${phase()} (want STANDBY 101); the sequence's callbacks ${JSON.stringify(native())} (END_SHOOTING_PICTURE ${CBS.END_SHOOTING_PICTURE}, REQUEST_DISPLAY_RECVIEW ${CBS_REQUEST_DISPLAY_RECVIEW}), S-RECVIEW holds ${ca.recview_native_holds}, S-RELSEQ's ${JSON.stringify(relseq)}`);
    // S-AF (MODE_FOCUS 0 through the settings' own setter, E143's id; X: the property then reads 0): S-AFRESULT's
    // AF result by the body's own codes, and the sequence posts START_FOCUS and END_FOCUS(0) itself (4.1.21);
    // S-TAKEFREE: the application frees the shot natively at this S1, and the second full shot runs the same
    lab.call(MM.API_SET, { d0: 25, d1: 0 }, null, null, 50000000);
    s.settle('test S-AF');
    idle(500);
    const s2n = ca.native_cbs.length;
    key('s1', 'down'); idle(600);
    const freed = [...frees], af = ca.native_cbs.slice(s2n), endFocus = af.filter(([id]) => id === CBS.END_FOCUS);
    ok(ca.afresult_events === 1 && af.some(([id]) => id === CBS.START_FOCUS) && endFocus.length === 1 && endFocus[0][1] === 0 && phase() === 103 && relseq.length === 0,
      `${MODEL}: S1 in S-AF: S-AFRESULT's events ${ca.afresult_events}; the sequence's S1 callbacks ${JSON.stringify(af)} (START_FOCUS ${CBS.START_FOCUS}, END_FOCUS ${CBS.END_FOCUS} once with 0), phase ${phase()}, S-RELSEQ's ${JSON.stringify(relseq)} (want none)`);
    key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2500);
    ok(freed.length === 1 && phase() === 101 && ca.card_images() === 2 && ca.takefree_events === 2 && relseq.length === 0,
      `${MODEL}: the second S1 frees the shot (${JSON.stringify(freed)}), the second shot to phase ${phase()}, pictures ${ca.card_images()}, take-free events ${ca.takefree_events}, S-RELSEQ's posts ${JSON.stringify(relseq)}`);
    const used = pl.stand_ins_in_use(), take = lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25);
    ok(['S-TAKEPIC', 'S-TAKECMPL', 'S-TAKEFREE', 'S-AFRESULT'].every((x) => used.includes(x)) && !used.includes('S-RELSEQ') && take.length === 0,
      `${MODEL}: S-TAKEPIC, S-TAKECMPL, S-TAKEFREE and S-AFRESULT listed (${['S-TAKEPIC', 'S-TAKECMPL', 'S-TAKEFREE', 'S-AFRESULT'].map((x) => used.includes(x)).join(', ')}), S-RELSEQ not (${used.includes('S-RELSEQ')}); TAKE error logs ${take.map(([c]) => h8(c)).join(' ') || 'none'}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  pl.close_session();
  return { checks, bad };
}

// E146 and E147 (OM_EMU_MODEL): S1 by the focus mode off S-TAKEPIC's route (control camapp 3, S-TAKEPIC off),
// S-RELSEQ's HALF_AF with the body's ids
export async function takePicBodyHalfAf() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { halfAfIds, CBS } = await import('../src/lab/camapp.mjs');
  const { PROP_GET } = await import('../src/lab/display.mjs');
  const MM = await import('../src/lab/menu.mjs');
  // the body's ids as the rule read them (E147's settings 1961, 1962 and 2120 are not E143's), and HALF_AF takes them
  const { FACTS } = await import('../src/fw/ports.mjs');
  const ids = FACTS[MODEL]?.half_af ?? null;
  if (!ids) return { checks: 1, bad: [`takePicBodyHalfAf: ${MODEL} has no half_af fact`] };
  ok(JSON.stringify(halfAfIds()) === JSON.stringify(ids), `${MODEL}: HALF_AF's ids ${JSON.stringify(halfAfIds())}, the rule's ${JSON.stringify(ids)}`);
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', take: 'stand-in' };
  const pl = new Player(args, env);
  pl.camapp_components = true; pl.camapp_native_tra = true;      // control camapp 3, S-TAKEPIC off: S-RELSEQ runs
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { const rec = s.key(k, d); ca.pump(); return rec; };
    const tap = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(800); };
    const relseq = [], uploads = [], post_all = ca.post_all.bind(ca), af_upload = ca.af_upload.bind(ca);
    ca.post_all = (list) => { relseq.push(...list.map(([name]) => name)); return post_all(list); };
    ca.af_upload = (indicator, frames) => { uploads.push(indicator); return af_upload(indicator, frames); };
    const focus = () => lab.call(PROP_GET, { d0: ids.prop }, null, null, 20000).d0 & 0xFFFF;
    // one S1 press and release: S-RELSEQ's focus callbacks, the sequence's own START_FOCUS, S1's AF as key() took it,
    // the AF OSD's uploads while S1 is held
    const s1 = () => {
      relseq.length = 0; uploads.length = 0;
      const n0 = ca.native_cbs.length;
      key('s1', 'down'); const af = ca.s1_af; idle(600);
      const down = relseq.filter((n) => /FOCUS/.test(n)), up0 = uploads.length;
      const native = ca.native_cbs.slice(n0).filter(([id]) => id === CBS.START_FOCUS).length;
      key('s1', 'up'); idle(800);
      return { down, af, native, uploads: uploads.slice(0, up0) };
    };
    idle(2000);
    tap('menu'); tap('menu');
    // the session starts in S-AF at the Fn lever's SW_1 (docs/hle-gaps/4.1.md 4.1.38; MF at SW_2 until then): MF by the
    // lever to API_LEVER_SW_2 (input 0; the property then reads 1, X)
    const f0 = focus();
    s.switch_input('lever', 0); ca.pump(); idle(1000);
    ok(ca.takepic_on !== true && !ca.relseq_retired() && f0 === 0 && focus() === 1,
      `${MODEL}: control camapp 3 off S-TAKEPIC's route (${ca.takepic_on}), the session starts in S-AF (the property ${ids.prop} reads ${f0}, want 0) and the lever's SW_2 makes it MF, 1 (${focus()})`);
    const mf = s1();
    ok(mf.native === 0 && mf.down.length === 0 && mf.af === false && mf.uploads.length === 0,
      `${MODEL}: S1 in MF: the sequence's START_FOCUS ${mf.native} (want 0), S-RELSEQ's focus callbacks ${JSON.stringify(mf.down)} (want none), S1's AF ${mf.af}, AF OSD uploads ${JSON.stringify(mf.uploads)}`);
    lab.call(MM.API_SET, { d0: ids.store, d1: 0 }, null, null, 50000000);
    s.settle('test S-AF');
    idle(500);
    const saf = s1();
    ok(focus() === 0 && lab.get(ids.saf) === 1 && saf.native === 1 && saf.down.join() === 'END_FOCUS' && saf.af === true && saf.uploads.length === 1,
      `${MODEL}: S1 in S-AF (the property reads ${focus()}, ${ids.saf} ${lab.get(ids.saf)}): the sequence's START_FOCUS ${saf.native} (want 1), S-RELSEQ's ${JSON.stringify(saf.down)} (want END_FOCUS), S1's AF ${saf.af}, AF OSD uploads ${JSON.stringify(saf.uploads)}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  pl.close_session();
  return { checks, bad };
}

// takePicSession's watch addresses on E146 and E147 (D: bin/xto.mjs's pairing through the port's map,
// emu/out/port/<body>/rev.bin, 2026-12-03, each the E143 address's paired instruction; X: each fires in the session
// as on E143). The test's own: the lab names none of them, so src/fw/ports.mjs does not carry them
const BODY_WATCH = {
  E146: { seq: 0x50C68DE7, alloc: 0x5040B014, free: 0x5040B108, alloc_return: 0x50B94C5D, free_return: 0x50B94990, recview: 0x50BEA719,
    complete: 0x50BDAAA5, take_free: 0x50C8F66A, olyqewr: 0x5002C1CB, api_send_return: 0x503E7BF9 },
  E147: { seq: 0x50C753A0, alloc: 0x5041911B, free: 0x5041920F, alloc_return: 0x50BA0ABC, free_return: 0x50BA07EF, recview: 0x50BE395B,
    complete: 0x50BEB830, take_free: 0x50C9BD4A, olyqewr: 0x5002C151, api_send_return: 0x503F58FF },
};

export async function takePicBodyEvents() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { A, MODEL, fact } = await import('../src/fw/model.mjs');
  const W = BODY_WATCH[MODEL];
  if (!W) return { checks: 1, bad: [`takePicBodyEvents runs on E146 or E147, not ${MODEL}`] };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { disasm } = await import('../src/lab/hle.mjs');
  const { afResult, takeFree } = await import('../src/lab/camapp.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', take: 'stand-in', x_mutant: RECVIEW_START };
  // (S-AFRESULT's and S-TAKEFREE's facts on this body: 781 and 788 are checked where it has them)
  // the body's TAKE_EXEC and REC_EXEC_MAIN (fact api.queues; E146 and E147: 91 and 71)
  const Q = fact('api.queues', null), TAKE_Q = Q.TAKE_EXEC, REC_Q = Q.REC_EXEC_MAIN;
  const PHASE_QUERY = A(0x50AB57E9), AF = !!afResult(), FREE = !!takeFree();
  const pl = new Player(args, env);
  pl.camapp_components = true; pl.camapp_native_tra = true; pl.take_reply = true;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { const rec = s.key(k, d); ca.pump(); return rec; };
    const tap = (k) => { const rec = key(k, 'down'); idle(100); key(k, 'up'); idle(800); return rec; };
    const phase = () => lab.call(PHASE_QUERY, {}, null, null, 200000).d0;
    const u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    const seen = [], allocs = [], frees = [], posts = [], replies = [], relseq = [];
    lab.observe(W.seq, (l, r) => { const id = u16((r.sp >>> 0) + 16); if (id !== HISTOGRAM) seen.push(`event ${id} in phase ${r.d0}`); }, 'test sequence');
    lab.observe(W.recview, () => seen.push('rec view'), 'test rec view');
    lab.observe(W.complete, () => seen.push('take complete'), 'test take complete');
    lab.observe(W.take_free, (l, r) => seen.push(`788 for shot ${r.d0 & 0xFFFF}`), 'test take free');
    lab.observe(W.alloc, (l, r) => allocs.push(h8(disasm(r.mdr))), 'test shot allocation');
    lab.observe(W.free, (l, r) => frees.push([r.d0 & 0xFFFF, h8(disasm(r.mdr))]), 'test shot free');
    lab.wrap(W.olyqewr, (prev) => (h, r) => {
      const q = r.d0 & 0xFFFF, m = lab.sim.u32(r.a0 >>> 0) >>> 0, w = [0, 1, 2, 3].map((k) => lab.sim.u32(m + 4 * k) >>> 0);
      if ((q === TAKE_Q || q === REC_Q) && disasm(r.mdr) === W.api_send_return) posts.push({ q, token: w[1], command: w[2], shot: q === TAKE_Q ? lab.sim.u32(w[3]) & 0xFFFF : null });
      else if (q === API_EVENT && posts.some((x) => x.token === w[1])) {
        const p = posts.find((x) => x.token === w[1]);
        replies.push(`reply to ${p.q === TAKE_Q ? 'TAKE_EXEC' : 'REC_EXEC_MAIN'} ${p.command}`);
        if (p.q === TAKE_Q && p.command === TAKE_COMMAND) seen.push('reply to the take-picture request');
      }
      return prev(h, r);
    }, 'test posts and replies');
    const post_all = ca.post_all.bind(ca);
    ca.post_all = (list) => { relseq.push(...list.map(([name]) => name)); return post_all(list); };
    idle(2000);
    tap('menu'); tap('menu');
    seen.length = 0; relseq.length = 0;
    key('s1', 'down'); idle(600);
    const s1 = seen.splice(0), i794 = s1.indexOf('event 794 in phase 102'), i781 = s1.indexOf('event 781 in phase 102');
    // S-AFRESULT publishes only where the sequence posted START_FOCUS in the step (4.1.21): E146 and E147 start in S-AF
    // (the lever's SW_1, 4.1.38), so each S1 posts it, one 781 comes before 794, and S-RELSEQ posts nothing
    const AFS = ca.afresult_events;
    ok(phase() === 103 && ca.takerdy_events === 1 && s1[0] === 'event 826 in phase 101' && i794 > 0
      && (AF ? AFS === 1 && i781 > 0 && i781 < i794 && relseq.length === 0 : i781 < 0 && relseq.join() === 'START_FOCUS,END_FOCUS'),
      `${MODEL}: S1 ${JSON.stringify(s1)}, phase ${phase()} (want 103); ${AF ? `S-AFRESULT (${AFS} event(s)): one, 781 before 794; no S-RELSEQ post` : 'no S-AFRESULT facts: no 781, S-RELSEQ\'s START_FOCUS and END_FOCUS'} (${JSON.stringify(relseq)})`);
    seen.length = 0; relseq.length = 0;
    const p0 = posts.length, r0 = replies.length;
    key('s2', 'down'); idle(700);
    const s2 = seen.splice(0), at = (x) => s2.indexOf(x), take = posts.slice(p0).filter((x) => x.q === TAKE_Q), rec = posts.slice(p0).filter((x) => x.q === REC_Q);
    ok(take.length === 1 && take[0].command === TAKE_COMMAND && take[0].shot === 1 && allocs.length === 1 && allocs[0] === h8(W.alloc_return) && frees.length === 0 && ca.card_images() === 1,
      `${MODEL}: the application's shot: the take-picture request ${JSON.stringify(take)}, allocations from ${JSON.stringify(allocs)} (want CapBuf_TakeBuff's ${h8(W.alloc_return)}), frees ${JSON.stringify(frees)}, pictures ${ca.card_images()}`);
    ok(at('event 824 in phase 103') === 0 && at('reply to the take-picture request') > 0 && at('event 791 in phase 106') > at('reply to the take-picture request')
      && at('rec view') > at('event 791 in phase 106') && at('take complete') > at('reply to the take-picture request')
      && at('event 790 in phase 106') > at('take complete') && at('event 790 in phase 106') > at('rec view') && at('event 786 in phase 109') > at('event 790 in phase 106') && phase() === 109,
      `${MODEL}: S2 ${JSON.stringify(s2)} (824, the reply, 791, the rec view, the take-complete observer, 790, 786 in that order), phase ${phase()}`);
    const i788 = at('788 for shot 1');
    ok(FREE ? i788 > at('event 790 in phase 106') && i788 < at('event 786 in phase 109') && ca.takefree_events === 1 : !s2.some((x) => /^788/.test(x)) && ca.takefree_events === 0,
      `${MODEL}: ${FREE ? 'S-TAKEFREE: 788 for shot 1 between 790 and 786' : 'no S-TAKEFREE facts: no 788'} (${JSON.stringify(s2)}; events ${ca.takefree_events})`);
    ok(relseq.length === 0 && rec.map((x) => x.command).join() === '19,16' && replies.slice(r0).join() === 'reply to TAKE_EXEC 11,reply to REC_EXEC_MAIN 19,reply to REC_EXEC_MAIN 16',
      `${MODEL}: S-RELSEQ's posts at S2 ${JSON.stringify(relseq)} (want none); REC_EXEC_MAIN's requests ${JSON.stringify(rec)}, the replies ${JSON.stringify(replies.slice(r0))}`);
    key('s2', 'up'); key('s1', 'up'); idle(2000);
    const ups = seen.splice(0);
    ok(ups.join() === 'event 828 in phase 109,event 827 in phase 110,event 793 in phase 111,event 1078 in phase 111' && phase() === 101 && relseq.length === 0 && s.status().gui === GUI_SHOOTING,
      `${MODEL}: the releases ${JSON.stringify(ups)}, phase ${phase()} (want STANDBY 101), S-RELSEQ's ${JSON.stringify(relseq)}, GUI ${s.status().gui}`);
    const open = tap('menu'), gui = s.status().gui;
    tap('menu'); idle(500);
    ok(open.events.length > 0 && gui !== GUI_SHOOTING && s.status().gui === GUI_SHOOTING && phase() === 101,
      `${MODEL}: MENU after the shot sets ${open.events.length} GUI events and opens ${gui}; closed ${s.status().gui}, phase ${phase()}`);
    seen.length = 0;
    const p2 = posts.length;
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
    const second = seen.splice(0), af2 = second.indexOf('event 781 in phase 102'), take2 = posts.slice(p2).filter((x) => x.q === TAKE_Q && x.command === TAKE_COMMAND);
    ok(second.includes('event 791 in phase 106') && second.includes('event 790 in phase 106') && second.includes('event 786 in phase 109') && second.at(-1) === 'event 1078 in phase 111' && phase() === 101
      && (AF ? ca.afresult_events === 2 && af2 > 0 && af2 < second.indexOf('event 794 in phase 102') : af2 < 0)
      && take2.length === 1 && ca.card_images() === 2 && ca.takepic_replies === 2 && ca.takecmpl_events === 2 && relseq.join() === (AF ? '' : 'START_FOCUS,END_FOCUS'),
      `${MODEL}: a second full shot ${JSON.stringify(second)}, phase ${phase()}; pictures ${ca.card_images()}, replies ${ca.takepic_replies}, take-complete events ${ca.takecmpl_events}, AF results ${ca.afresult_events}, S-RELSEQ's posts ${JSON.stringify(relseq)}`);
    ok(FREE ? take2[0]?.shot === 1 && frees.length === 1 && frees[0][0] === 1 && frees[0][1] === h8(W.free_return) && second.includes('788 for shot 1')
      : take2[0]?.shot === 2 && frees.length === 0 && allocs.length === 2,
      `${MODEL}: ${FREE ? 'S-TAKEFREE: the second shot on shot 1 again, freed through CapBuf_TakeBuff at its S1' : 'no S-TAKEFREE facts: the application frees nothing, the second shot is shot 2'} (request ${JSON.stringify(take2)}, frees ${JSON.stringify(frees)}, allocations ${JSON.stringify(allocs)})`);
    const errs = lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25);
    ok(errs.length === 0, `${MODEL}: TAKE error logs ${errs.map(([c]) => h8(c)).join(' ') || 'none'}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  pl.close_session();
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session', 'normal']);
  const { MODEL } = await import('../src/fw/model.mjs');
  let r;
  if (which === 'units') r = await takePicUnits();
  else if (which === 'normal') r = await takePicNormal();
  else if (MODEL === 'E143') r = await takePicSession();
  else {
    const a = await takePicBodySession(), b = await takePicBodyEvents(), c = await takePicBodyHalfAf(), d = await takePicNormal();
    r = { checks: a.checks + b.checks + c.checks + d.checks, bad: [...a.bad, ...b.bad, ...c.bad, ...d.bad] };
  }
  console.log(`${which === 'units' ? 'S-TAKEPIC units' : `S-TAKEPIC in play (camapp 3, ${MODEL})`}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
