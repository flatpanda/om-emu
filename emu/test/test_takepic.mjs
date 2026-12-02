// S-TAKEPIC, TAKE_MAIN's reply to the take-picture request under control camapp 3 on E143 (docs/hle-gaps/4.1.md
// 4.1.16; src/lab/camapp.mjs, src/lab/rec.mjs H-SHOTALLOC):
//   takePicUnits    (no firmware) the held request's life on a stub of the camera application: S-TAKERDY holds the
//                  take-picture request (command 11) only with S-TAKEPIC on, H-SHOTALLOC gets the packet's shot id
//                  once, the reply goes to S-MODACK's queue of replies only after the shot was taken for a picture,
//                  followed by S-TAKECMPL's event {0, 0x04080033, 0} to the queue the packet's +4 named when the
//                  request was taken, a second request while one is held stops the session
//   takePicSession  two play sessions of test_take_ready.mjs takeReadySession's configuration (control camapp 3, no
//                  probe). With S-TAKEPIC on (Player.take_reply): after the menu has restarted the through image, S1
//                  goes to phase 103 on S-TAKERDY's event; S2 is 824 in phase 103, and the application allocates the
//                  shot natively (api_rec's API 0x20019 from CapBuf_TakeBuff, its call returning to 0x50b87898) and
//                  sends the take-picture request naming it (the packet's +0); H-SHOTALLOC takes that shot for the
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
//                  STANDBY (101); the menu opens and closes; a second full shot does the same with the application's
//                  shot 2 (shot 1 stays allocated: the application frees neither, 4.1.17's open item) and the card
//                  holds two pictures; the player lists S-TAKEPIC and S-TAKECMPL. The control (S-TAKEPIC off): the
//                  request is taken and not answered, no 791, and H-SHOTALLOC allocates and frees a shot of its own
//                  beside the application's
//   node emu/test/test_takepic.mjs [units|session]
import { fileURLToPath } from 'node:url';

const h8 = (v) => '0x' + (v >>> 0).toString(16);
// the sequence's state-4 handler after the event id and the phase (0x50c5b2f2: d0 the phase, the id at (16,sp)); the
// sequence's phase word; the histogram's event, taken in every phase (test_take_ready.mjs)
const SEQ_EVENT = 0x50C5B2F2, SEQ_PHASE = 0x60364A1C, HISTOGRAM = 944;
// api_rec's take-buffer allocation and free (APIs 0x20019 and 0x2001a, docs/hle-gaps/4.3.md 4.3.13), CapBuf_TakeBuff's
// call of the allocation (0x50b87891, returning to 0x50b87898); the rec view controller's read of the picture
// (0x50bdb01a, which calls api_play 0x5040a86e and divides the two words of the shot's tag 0x9402 it reads, 0x50bdb830)
const SHOT_ALLOC = 0x5040F43A, SHOT_FREE = 0x5040F52E, CAPBUF_ALLOC_RETURN = 0x50B87898, RECVIEW = 0x50BDB01A;
// CapTak_NotifyTakeComplateObserver's notify (vtable 0x60e67cb4 slot 0), which builds CapTak_Take's event 124 from
// TAKE's take-complete event 0x04080033 (docs/hle-gaps/4.1.md 4.1.17)
const TAKE_COMPLETE_OBSERVER = 0x50BCB627;
// the application's queue (6), OlyQeWr and the API sender's return in it, TAKE_EXEC and REC_EXEC_MAIN, the
// take-picture command
const API_EVENT = 6, OLYQEWR = 0x5002C151, API_SEND_RETURN = 0x503EBA07, TAKE_EXEC = 0x5A, REC_MAIN = 0x47, TAKE_COMMAND = 11;
const GUI_SHOOTING = '0x0108';

export async function takePicUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { CamApp, TAKERDY_E143, TAKECMPL_E143, takeRequests } = await import('../src/lab/camapp.mjs');
  const tr = takeRequests(), q = TAKE_EXEC, packet = 0x1000, w = [6, 0xF0090000, TAKERDY_E143.take, packet];
  const stub = (on) => {
    const st = {
      takerdy_on: true, takepic_on: on, takepic_held: null, takepic_replies: 0, take_requests: tr, takerdy_takes: [], log: [], acks: [], pumped: 0,
      s: { lab: { lab_time: () => 0, sim: { u32: (a) => (a === packet ? 0x00010001 : a === packet + 4 ? 6 : 0) } } },
      queue_name: (x) => `queue ${x}`, pump() { this.pumped += 1; },
    };
    for (const m of ['take_ready', 'takepic_shot', 'takepic_reply']) st[m] = CamApp.prototype[m];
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
  const { CBS } = await import('../src/lab/camapp.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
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
    tap('menu'); tap('menu');
    key('s1', 'down'); idle(600);
    ok(ca.takepic_on === true && phase() === 103 && ca.takerdy_events === 1, `S-TAKEPIC on (${ca.takepic_on}); S1 to phase ${phase()} on S-TAKERDY's event (${ca.takerdy_events})`);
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
    const open = tap('menu'), gui = s.status().gui;
    tap('menu'); idle(500);
    ok(open.events.length > 0 && gui !== GUI_SHOOTING && s.status().gui === GUI_SHOOTING && phase() === 101,
      `S-TAKECMPL: MENU after the shot sets ${open.events.length} GUI events and opens ${gui}; closed ${s.status().gui}, phase ${phase()}`);
    seen.length = 0;
    const p2 = posts.length;
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
    const second = seen.splice(0), take2 = posts.slice(p2).filter((x) => x.q === TAKE_EXEC && x.command === TAKE_COMMAND);
    ok(second.includes('event 790 in phase 106') && second.at(-1) === 'event 1078 in phase 111' && phase() === 101 && take2.length === 1 && take2[0].shot === 2
      && ca.card_images() === 2 && ca.takepic_replies === 2 && ca.takecmpl_events === 2 && relseq.join() === 'END_FOCUS' && frees.length === 0,
      `S-TAKECMPL: a second full shot ${JSON.stringify(second)}, phase ${phase()}; its request ${JSON.stringify(take2)} (the application's shot 2; shot 1 not freed), pictures ${ca.card_images()}, replies ${ca.takepic_replies}, events ${ca.takecmpl_events}, S-RELSEQ's posts ${JSON.stringify(relseq)} (want S1's END_FOCUS alone)`);
    const used = pl.stand_ins_in_use();
    ok(used.includes('S-TAKEPIC') && used.includes('S-TAKECMPL'), `S-TAKEPIC and S-TAKECMPL listed (${used.includes('S-TAKEPIC')}, ${used.includes('S-TAKECMPL')})`);
    ok(!lab.kernel.errors.some(([c]) => (c >>> 24) === 0x25), `S-TAKEPIC: no TAKE error log (${lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25).map(([c]) => h8(c))})`);
  });
  session('control (S-TAKEPIC off)', false, (t) => {
    const { pl, ca, idle, key, tap, seen, allocs, frees, posts, relseq, phase } = t;
    idle(2000);
    tap('menu'); tap('menu');
    key('s1', 'down'); idle(600);
    seen.length = 0; relseq.length = 0;
    key('s2', 'down'); idle(700);
    ok(relseq.includes('END_SHOOTING_PICTURE') && relseq.includes('END_EXPOSE') && !seen.some((x) => /790|take complete/.test(x)) && ca.takecmpl_events === 0 && !pl.stand_ins_in_use().includes('S-TAKECMPL'),
      `control: S-RELSEQ's posts at S2 ${JSON.stringify(relseq)} (END_EXPOSE and END_SHOOTING_PICTURE among them), no take-complete event (${JSON.stringify(seen)})`);
    const take = posts.filter((x) => x.q === TAKE_EXEC && x.command === TAKE_COMMAND);
    ok(ca.takepic_on === false && take.length === 1 && !seen.some((x) => /791|reply to the take-picture/.test(x)) && phase() === 106 && ca.takepic_replies === 0
      && allocs.length === 2 && allocs[0] === h8(CAPBUF_ALLOC_RETURN) && allocs[1] !== allocs[0] && frees.length === 1 && frees[0][0] === take[0].shot + 1 && ca.card_images() === 1,
      `control: the request ${JSON.stringify(take)} not answered (${JSON.stringify(seen)}), phase ${phase()}; allocations ${JSON.stringify(allocs)} (the application's, then H-SHOTALLOC's own), frees ${JSON.stringify(frees)}`);
  });
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const r = which === 'units' ? await takePicUnits() : await takePicSession();
  console.log(`${which === 'units' ? 'S-TAKEPIC units' : 'S-TAKEPIC in play (camapp 3, E143)'}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
