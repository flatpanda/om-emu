// H-SERVSTART (src/lab/play.mjs; src/fw/models.mjs serv_main; docs/hle-gaps/4.3.md 4.3.31): SERV_MAIN, the AF module's
// event service, started natively at the bring-up as USTART3 starts it, so a default E143 session (camapp 3 with
// S-TAKEPIC) takes more than four full shots.
//   servMainSession  (firmware, E143) a default session (no camapp named: camapp 3), SHOTS (8) full shots at
//                    test_shotalloc's cadence (S1, S2, 700 ms, the releases, 300 ms). H-SERVSTART is in use and
//                    SERV_MAIN's task waits after the bring-up. Each shot records its picture; the AF module's event
//                    post (0x509b2415) sends four events, 0x03010002, 0x03010005 and 0x03010006 twice, and SERV_MAIN's
//                    event queue read (0x509b22ea) takes each one (8 bytes), ending on its timeout (E_TMOUT, -50) after
//                    the last; no subscriber is registered (the count 0x62af2370 is 0) and SERV_MAIN writes to no
//                    subscriber's queue (OlyQeWr at 0x509b2321 not reached); SERV_MAIN waits on its flag after each
//                    shot
//   control          the same session with the mutant no-servstart (H-SERVSTART left out): four pictures, then the
//                    fifth S1 stops the session at the AF module's send to queue 253 (tsnd_dtq without a timeout on a
//                    full queue, from 0x509b2431), the stop before 2026-12-03's fix
//   node emu/test/test_servmain.mjs [--session] [--control] [--shots N]
const SHOTS = process.argv.includes('--shots') ? Number(process.argv[process.argv.indexOf('--shots') + 1]) : 8;
const POST = 0x509B2415, READ_RET = 0x509B22F1, WRITE = 0x509B2321, SUBS = 0x62AF2370, E_TMOUT = -50;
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
  if (MODEL !== 'E143') { ok(false, `${MODEL}: SERV_MAIN is started on E143 only (MODELS serv_main)`); return t; }
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(control && { x_mutant: 'no-servstart' }) },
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
    const posts = [], reads = [];
    let writes = 0;
    lab.observe(POST, (l, r) => posts.push(r.d0 >>> 0), 'obs-test-serv-post');
    lab.observe(READ_RET, (l, r) => reads.push(r.d0 | 0), 'obs-test-serv-read');
    lab.observe(WRITE, () => { writes++; }, 'obs-test-serv-write');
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
          ok(k === 5 && s.camapp.images.length === 4 && /tsnd_dtq with timeout -1 waits on a full queue: queue 253/.test(msg) && /0x509b2431/.test(msg),
            `control: the session stops at the fifth shot's send to queue 253 (shot ${k}, ${s.camapp.images.length} pictures): ${msg.slice(0, 300)}`);
          t.stopped = k;
        } else ok(false, `shot ${k}: the session stopped: ${msg.slice(0, 600)}`);
        break;
      }
      const ev = posts.slice(p0), rd = reads.slice(r0);
      ok(s.camapp.images.length === k && s.camapp.images[k - 1]?.file?.size > 0, `shot ${k}: its picture recorded (${s.camapp.images.length} pictures)`);
      ok(JSON.stringify(ev) === JSON.stringify(EVENTS), `shot ${k}: the AF module posts ${ev.map(h8).join(', ')} (want ${EVENTS.map(h8).join(', ')})`);
      if (control) continue;
      ok(rd.filter((v) => v === 8).length === ev.length && rd.every((v) => v === 8 || v === E_TMOUT) && rd.at(-1) === E_TMOUT,
        `shot ${k}: SERV_MAIN reads each event (8 bytes) and ends on its timeout: ${JSON.stringify(rd)}`);
      ok(lab.sim.read(SUBS, 1)[0] === 0 && writes === 0 && lab.nk.state(tid) === 4,
        `shot ${k}: no subscriber (count ${lab.sim.read(SUBS, 1)[0]}), no write to one (${writes}), SERV_MAIN waiting (state ${lab.nk.state(tid)})`);
    }
    if (control) ok(t.stopped === 5, `control: the session stopped at shot 5 (stopped at ${t.stopped ?? 'none'})`);
    else ok(s.camapp.images.length === shots, `${shots} pictures in one default session (${s.camapp.images.length})`);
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
  console.log(`H-SERVSTART over ${SHOTS} shots (${s.model}${control ? ', control no-servstart' : ''}): ${s.checks - s.bad.length}/${s.checks}`);
  s.bad.forEach((x) => console.log('  ', x));
  process.exit(s.bad.length ? 1 : 0);
}
