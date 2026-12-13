// H-SERVSTART (src/lab/play.mjs; src/fw/models.mjs serv_main; docs/hle-gaps/4.3.md 4.3.31, 4.3.42): SERV_MAIN, the AF
// module's event service, started natively at the bring-up as USTART3 starts it, so a session under control camapp 3
// with S-TAKEPIC (E143's default; E146 and E147 with --camapp 3) takes more than four full shots.
//   servMainSession  (firmware, OM_EMU_MODEL: E143, E146, E147) a session under control camapp 3 (E143: no camapp
//                    named, its default; E146, E147: camapp 3), SHOTS (8) full shots at test_shotalloc's cadence (S1,
//                    S2, 700 ms, the releases, 300 ms). H-SERVSTART is in use and SERV_MAIN's task waits after the
//                    bring-up. Each shot records its picture; the AF module's event post (E143 0x509b2415) sends four
//                    events, 0x03010002, 0x03010005 and 0x03010006 twice, and SERV_MAIN's event queue read (E143
//                    0x509b22ea) takes each one (8 bytes), ending on its timeout (E_TMOUT, -50) after the last; no
//                    subscriber is registered (E143's count 0x62af2370 is 0) and SERV_MAIN writes to no subscriber's
//                    queue (OlyQeWr, E143 0x509b2321, not reached); SERV_MAIN waits on its flag after each shot
//   control          the same session with the mutant no-servstart (H-SERVSTART left out): four pictures, then the
//                    fifth S1 stops the session at the AF module's send to its event queue (tsnd_dtq without a timeout
//                    on a full queue, from E143 0x509b2431), the stop before 2026-12-03's fix. On the native TAKE route
//                    (E143's default since 2026-12-04) the queue takes one event more at the start (0x03010000, posted
//                    from 0x50420165 in task 57, X), so the fourth shot's last event is the one that waits, after its
//                    picture (docs/hle-gaps/4.1.md 4.1.32). Since the monitor's normal start (2026-12-13, docs/hle-gaps/
//                    4.7.md 4.7.24) a blank store's MODE_RECVIEW is 0 and no rec view holds the shot: on TAKE_MAIN's
//                    still states (the native route's default since 4.1.33 round 3) the shot's end runs in its own
//                    WAIT:300 (the sequence's callbacks 21, 233, 374, 219, 211, 233 there, X), so each window holds
//                    the shot's four events in order and the control's waiting event (the fourth shot's last) comes
//                    after the fourth picture, as on the route before the still states. With the rec view on (the
//                    selfie start, the mutant monpins-selfie: MODE_RECVIEW 30) the shot's end waits for the next S1,
//                    which ends the rec view (X: the callbacks run in the next shot's WAIT:700, before its S1's), so a
//                    shot's last three events land in the next shot's window: a window holds the shot before's
//                    0x03010005 and 0x03010006 twice, then its own 0x03010002, the first window 0x03010002 alone, the
//                    control's waiting event in the fifth shot's window; there 0x03010005 follows the application's
//                    REC_EXEC_MAIN 19, the two 0x03010006 S-TAKEFREE's 0x040800f0 before S-MODACK's reply to its 16,
//                    and 0x03010002 TAKE_MAIN's take-ready event 0x04080032. Over the session, a WAIT:1000 after the
//                    last shot, the four events a shot in order either way. E146 and E147 hold E143's order with CPUs
//                    2 and 3 native since 4.1.38 (the Fn lever at SW_1, S-AF, and the pump's answers in their
//                    requests' order; X)
//   The addresses per body: SERV (E146's and E147's are E143's code instruction for instruction, D; src/fw/models.mjs
//   serv_main there)
//   node emu/test/test_servmain.mjs [--session] [--control] [--shots N]
const SHOTS = process.argv.includes('--shots') ? Number(process.argv[process.argv.indexOf('--shots') + 1]) : 8;
// post: the post's entry; read: the return from SERV_MAIN's trcv_dtq; write: its OlyQeWr call; subs: the subscriber
// count (byte); queue: the halfword holding the event queue's id; send: the return from the post's tsnd_dtq
const SERV = {
  E143: { post: 0x509B2415, read: 0x509B22F1, write: 0x509B2321, subs: 0x62AF2370, queue: 0x600433A4, send: 0x509B2431 },
  E146: { post: 0x509CACD5, read: 0x509CABB1, write: 0x509CABE1, subs: 0x62B4A484, queue: 0x600433E2, send: 0x509CACF1 },
  E147: { post: 0x509CFA26, read: 0x509CF902, write: 0x509CF932, subs: 0x62B43948, queue: 0x60043354, send: 0x509CFA42 },
};
const E_TMOUT = -50;
const EVENTS = [0x03010002, 0x03010005, 0x03010006, 0x03010006];
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;

export async function servMainSession({ shots = SHOTS, control = false } = {}) {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  t.model = MODEL;
  const A = SERV[MODEL];
  if (!A || !MODEL_INFO.serv_main) { ok(false, `${MODEL}: SERV_MAIN is started on E143, E146 and E147 only (MODELS serv_main)`); return t; }
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(MODEL !== 'E143' && { camapp: '3' }), ...(control && { x_mutant: 'no-servstart' }) },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, tid = s.serv_tid;
    ok(pl.camapp_native_tra && pl.take_reply, `the default session runs control camapp 3 with S-TAKEPIC (camapp_native_tra ${pl.camapp_native_tra}, take_reply ${pl.take_reply})`);
    if (control) ok(!tid && !pl.stand_ins_in_use().includes('H-SERVSTART'), `control: H-SERVSTART left out (task ${tid})`);
    else {
      const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === MODEL_INFO.serv_main.task).map(([n]) => n);
      ok(pl.stand_ins_in_use().includes('H-SERVSTART') && tid && ids.length === 1 && ids[0] === tid && lab.nk.state(tid) === 4,
        `H-SERVSTART in use, SERV_MAIN's task ${tid} (entry ${h8(MODEL_INFO.serv_main.task)}: tasks ${JSON.stringify(ids)}) waiting after the bring-up (state ${tid && lab.nk.state(tid)})`);
    }
    const [q0, q1] = lab.sim.read(A.queue, 2), qid = q0 | (q1 << 8);   // the event queue's id (E143: 253)
    // (the control's stop: the shot whose post finds the queue full; one shot sooner on the native TAKE route, whose
    // start posts 0x03010000 there first)
    const still = !!s.camapp.take?.still;   // TAKE_MAIN's still states (4.1.33 round 3)
    // (the rec view on: MODE_RECVIEW not 0, by the body's own name table; the selfie start's, above)
    const { settingNames } = await import('../host/setnames.mjs');
    const recview = lab.get(settingNames(MODEL).id('MODE_RECVIEW')) !== 0, late = still && recview;
    const stopAt = s.camapp.take?.native_route && !late ? 4 : 5;
    t.queue = qid;
    const posts = [], reads = [];
    let writes = 0;
    lab.observe(A.post, (l, r) => posts.push(r.d0 >>> 0), 'obs-test-serv-post');
    lab.observe(A.read, (l, r) => reads.push(r.d0 | 0), 'obs-test-serv-read');
    lab.observe(A.write, () => { writes++; }, 'obs-test-serv-write');
    const run = (inp) => { pl.run_input(inp); if (pl.error) throw pl.error; };
    run({ type: 'token', token: 'WAIT:1500' });
    for (let k = 1; k <= shots; k++) {
      const p0 = posts.length, r0 = reads.length;
      try {
        for (const inp of [{ type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' },
          { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }, { type: 'token', token: 'WAIT:300' }]) run(inp);
      } catch (e) {
        const msg = String(e?.message ?? e);
        if (control) {
          ok(k === stopAt && s.camapp.images.length === 4 && msg.includes(`tsnd_dtq with timeout -1 waits on a full queue: queue ${qid}`) && msg.includes(h8(A.send)),
            `control: the session stops in shot ${stopAt}'s window at the AF module's send to queue ${qid} from ${h8(A.send)} (shot ${k}, ${s.camapp.images.length} pictures): ${msg.slice(0, 300)}`);
          t.stopped = k;
        } else ok(false, `shot ${k}: the session stopped: ${msg.slice(0, 600)}`);
        break;
      }
      const ev = posts.slice(p0), rd = reads.slice(r0);
      ok(s.camapp.images.length === k && s.camapp.images[k - 1]?.file?.size > 0, `shot ${k}: its picture recorded (${s.camapp.images.length} pictures)`);
      const want = !late ? EVENTS : k === 1 ? EVENTS.slice(0, 1) : [...EVENTS.slice(1), EVENTS[0]];
      ok(JSON.stringify(ev) === JSON.stringify(want), `shot ${k}: the AF module posts ${ev.map(h8).join(', ')} (want ${want.map(h8).join(', ')})`);
      if (control) continue;
      ok(rd.filter((v) => v === 8).length === ev.length && rd.every((v) => v === 8 || v === E_TMOUT) && rd.at(-1) === E_TMOUT,
        `shot ${k}: SERV_MAIN reads each event (8 bytes) and ends on its timeout: ${JSON.stringify(rd)}`);
      ok(lab.sim.read(A.subs, 1)[0] === 0 && writes === 0 && lab.nk.state(tid) === 4,
        `shot ${k}: no subscriber (count ${lab.sim.read(A.subs, 1)[0]}), no write to one (${writes}), SERV_MAIN waiting (state ${lab.nk.state(tid)})`);
    }
    if (control) ok(t.stopped === stopAt, `control: the session stopped at shot ${stopAt} (stopped at ${t.stopped ?? 'none'})`);
    else ok(s.camapp.images.length === shots, `${shots} pictures in one camapp 3 session (${s.camapp.images.length})`);
    if (!control && still) {
      run({ type: 'token', token: 'WAIT:1000' });
      const all = Array.from({ length: shots }, () => EVENTS).flat();
      ok(JSON.stringify(posts) === JSON.stringify(all), `the still states: over the session the AF module posts the four events a shot in order (${posts.length} posts, want ${all.length})`);
    }
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.message ?? e).slice(0, 600)}`);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const control = process.argv.includes('--control');
  const s = await servMainSession({ control });
  console.log(`H-SERVSTART over ${SHOTS} shots (${s.model}${control ? ', control no-servstart' : ''}, queue ${s.queue}): ${s.checks - s.bad.length}/${s.checks}`);
  s.bad.forEach((x) => console.log('  ', x));
  process.exit(s.bad.length ? 1 : 0);
}
