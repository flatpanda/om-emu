// The AF's result through the AF library at a half press (src/lab/take.mjs S-FCSREQ, FCS_AF; docs/hle-gaps/4.4.md
// 4.4.19), E143, E146 and E147, no ROM check beyond the session's own:
//   afNativeSession  a chart 3 m away, then one nearer than the lens focuses. At each S1 TAKE_FOCUS starts the AF
//                    (0x509ae67b), the library calls its result callback 0x509ad97d, which publishes the one AF event
//                    itself (0x04040024 in focus, 0x04040025 not) and takes TAKE_MAIN's result relay, then its end
//                    callback 0x509af065, which takes the end relay, and only then comes FCS_MOVIE's reply; TAKE_MAIN
//                    takes its tokens 2 and 3; the callback's block (0xa33d8bf0) and TAKE_FOCUS's AF state (its context's
//                    +47, on E146 and E147 +46) hold the result; no error log that the live view does not give by itself.
//                    The AF library's OSD module draws from the result itself (S-AFOSD off this route): the frame plane's
//                    AF upload gets indicator 1 and one frame about the target at the result, the same every 100 ms,
//                    no frame from 500 ms on while S1 stays down, indicator 0 at S1 up; without a focus indicator 9
//                    and no frame; every upload is the firmware's. Its control: the mutant afosd-native, S-AFOSD's
//                    60 x 60 frame over the firmware's
//                    The lens then reports the distance it is focused at: the driver's getter 0x502bc49f gives it to 5 mm
//                    Then S2 with no half press before it: the AF result's wait for the AE (S-TAKEAE) does not run into
//                    its 1 s limit (no error 0x0e001f05), one picture in focus and none with nothing to focus on
//                    The controls, each failing the checks named: fcs-reply-first (the reply before the result),
//                    fcs-untold (the record's +2 at 0: the library tells nobody) and no-fcsresult (the reply alone)
// Run alone: node emu/test/test_afnative.mjs (OM_EMU_MODEL for another body; exit 1 on a failure).
const IN_FOCUS = 0x04040024, NOT_IN_FOCUS = 0x04040025, NEAR_M = 0.1, SUBJECT_M = 3, AE_LATE = 0x0E001F05;
// a log of E146's and E147's second half press whatever the AF's result, there before 4.4.19 too (X; at 0x502cb9b5 on
// E146, what it says is not read)
const SECOND_PRESS = 0x14010001;

export async function afNativeSession() {
  const { openSession } = await import('../host/session.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { disasm } = await import('../src/lab/hle.mjs');
  const { touchScene } = await import('../src/lab/scene.mjs');
  const START = A(0x509AE67B), RESULT = A(0x509AD97D), END = A(0x509AF065), PUBLISH = A(0x50025088), CTX = A(0xA33D9560), BLOCK = A(0xA33D8BF0), UPLOAD = A(0x500257CE), DISTANCE = A(0x502BC49F);
  // the AF state's place in TAKE_FOCUS's context (D: the callback's own store)
  const STATE_AT = MODEL === 'E143' ? 47 : 46;
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const s = await openSession({ settle: 600 });
  const step = (t) => { const r = s.step(t); if (!r.ok) throw new Error(`${t}: ${r.error}`); };
  try {
    const p = s.player.session, lab = p.lab, take = p.camapp.take;
    const u16s = (a, n) => { const b = lab.sim.read(a >>> 0, 2 * n); return Array.from({ length: n }, (_, k) => b[2 * k] | b[2 * k + 1] << 8); };
    let seen = [];
    const at = (what, more = {}) => seen.push({ what, replies: take.fcs_req_answers, ...more });
    lab.observe(START, () => at('start'), 'test: the AF start');
    lab.observe(RESULT, () => at('result'), 'test: the AF result callback');
    lab.observe(END, () => at('end'), 'test: the AF end callback');
    lab.observe(PUBLISH, (l, r) => { const e = r.d0 >>> 0, by = disasm(r.mdr >>> 0) - RESULT; if (e === IN_FOCUS || e === NOT_IN_FOCUS) at('event', { event: e, native: by > 0 && by < 0x600 }); }, 'test: the AF event');
    // the AF uploads to the frame plane: {t ms, indicator, frames: [[cx, cy, w, h]], lab: called by the lab, not the image}
    let ups = [];
    lab.observe(UPLOAD, (l, r) => { const n = r.d1 & 0xFFFF, at = disasm(r.mdr >>> 0), f = n ? u16s(r.a0, 4 * n) : []; ups.push({ t: lab.lab_time() / 1e6, indicator: r.d0 & 0xFF, frames: Array.from({ length: n }, (_, k) => f.slice(4 * k, 4 * k + 4)), lab: at < 0x50000000 || at - 0x50000000 >= lab.image.length }); }, 'test: the AF frame upload');
    // S1 held for 900 ms from before the press, then up; what the uploads were
    const osd = (focus) => {
      const held = ups, n = held.length;
      step('s1:up'); step('wait:100');
      // (the 100 ms timer may still give one of the held state's in the release's step)
      const z = held.findIndex((u, k) => k >= n && u.indicator === 0), up = z < 0 ? held.length : z;
      const t0 = held[0]?.t ?? 0, on = held.slice(0, up).filter((u) => u.frames.length), off = held.slice(0, up).filter((u) => !u.frames.length), after = held.slice(up);
      const [cx, cy, w, h] = on[0]?.frames[0] ?? [];
      const got = {
        firmware: held.length > 0 && held.every((u) => !u.lab),
        indicator: held.slice(0, up).every((u) => u.indicator === (focus ? 1 : 9)) && after.length > 0 && after.every((u) => u.indicator === 0 && !u.frames.length),
        frame: focus ? on.length >= 5 && on.every((u) => u.frames.length === 1 && u.frames[0].join() === on[0].frames[0].join()) && Math.abs(cx - 400) < 10 && Math.abs(cy - 300) < 10 && w < 60 && h < 60 : !on.length && off.length >= 5,
        removal: !focus || (on.at(-1).t - t0 <= 502 && off.length >= 3 && Math.abs(off[0].t - t0 - 501) < 3 && off.every((u) => u.t > on.at(-1).t)),
      };
      return { got, text: JSON.stringify(held.map((u) => [Math.round(u.t - t0), u.indicator, u.frames, u.lab ? 'lab' : 'firmware'])) };
    };
    // one half press; {check: holds} and what was seen
    const press = (code, block, state) => {
      const replies = take.fcs_req_answers, from = take.requests.length, results = take.fcs_results.length, errors = lab.kernel.errors.length, known = new Set([SECOND_PRESS, ...lab.kernel.errors.map(([c]) => c >>> 0)]);
      seen = [];
      ups = [];
      step('s1:down');
      const rq = take.requests.slice(from), ctx = lab.sim.u32(CTX) >>> 0, rec = take.fcs_results.slice(results);
      const tokens = rq.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'mailbox' && [2, 3].includes(q.token)).map((q) => q.token);
      const asked = rq.filter((q) => q.name === 'FCS_MOVIE_EXEC' && q.command === 0x1100).length;
      const events = seen.filter((x) => x.what === 'event'), order = seen.map((x) => x.what).join(' ');
      const got = {
        asked: asked === 1,
        order: order === 'start result event end',
        event: events.length === 1 && events[0].native && events[0].event === code,
        reply: seen.filter((x) => x.what === 'result' || x.what === 'end').every((x) => x.replies === replies) && take.fcs_req_answers === replies + 1,
        relays: tokens.join() === '2,3' && rec.length === 1 && rec[0].armed?.result > 0 && rec[0].armed.end > 0 && rec[0].left?.result === 0 && rec[0].left.end === 0,
        state: lab.sim.read(ctx + STATE_AT, 1)[0] === state && u16s(BLOCK, 4).join() === block.join(),
        errors: lab.kernel.errors.slice(errors).every(([c]) => known.has(c >>> 0)),
      };
      const text = JSON.stringify({ asked, order, events, tokens, rec, state: lab.sim.read(ctx + STATE_AT, 1)[0], block: u16s(BLOCK, 4), replies: [replies, take.fcs_req_answers], errors: lab.kernel.errors.slice(errors).map(([c]) => `0x${(c >>> 0).toString(16)}`) });
      return { got, text };
    };
    const subject = (m) => { p.scene.layers[0].depth_m = m; touchScene(p.scene); };
    const FOCUS = [IN_FOCUS, [0, 0, 0, 0], 1], NO_FOCUS = [NOT_IN_FOCUS, [9984, 2, 1, 1], 3];
    for (const t of ['scene:on', 'scene:preset=chart', 'wait:1000']) step(t);
    for (const [name, m, want] of [['in focus', SUBJECT_M, FOCUS], ['nothing to focus on', NEAR_M, NO_FOCUS], ['in focus again', SUBJECT_M, FOCUS]]) {
      subject(m);
      const o = press(...want), fails = Object.keys(o.got).filter((k) => !o.got[k]);
      ok(!fails.length, `${name}: ${fails.join(', ')}: ${o.text}`);
      if (m === SUBJECT_M) {
        // (the driver has it from the lens's next state frame: on E147 up to 20 ms after the step, X)
        const read = () => lab.call(DISTANCE, null, null, null, 20000).d0 >>> 0, lens = p.lens.mcu.focus_m() * 1000;
        let mm = read();
        for (let k = 0; k < 10 && Math.abs(mm - lens) > 2.5; k++) { step('wait:10'); mm = read(); }
        ok(Math.abs(mm - lens) <= 2.5 && Math.abs(lens - SUBJECT_M * 1000) < 30, `${name}: the lens driver's distance ${mm} mm, the lens at ${lens.toFixed(1)} mm`);
      }
      for (let k = 0; k < 8; k++) step('wait:100');
      const d = osd(want === FOCUS), drew = Object.keys(d.got).filter((k) => !d.got[k]);
      ok(!drew.length, `${name}: the AF frame's ${drew.join(', ')}: ${d.text}`);
      step('wait:400');
    }
    for (const [name, m, want] of [['in focus', SUBJECT_M, 1], ['nothing to focus on', NEAR_M, 0]]) {
      subject(m);
      const n0 = p.camapp.card_images(), errors = lab.kernel.errors.length;
      step('s2:down'); step('wait:1000'); step('s2:up'); step('wait:1000');
      const late = lab.kernel.errors.slice(errors).filter(([c]) => (c >>> 0) === AE_LATE).length;
      ok(p.camapp.card_images() - n0 === want && late === 0, `S2 alone, ${name}: ${p.camapp.card_images() - n0} pictures, not ${want}; ${late} errors 0x0e001f05`);
    }
    subject(SUBJECT_M);
    const used = s.player.stand_ins_in_use();
    ok(used.includes('S-FCSREQ') && !used.includes('S-AFOSD') && !used.includes('S-AFRESULT') && !used.includes('S-FCSRESULT'), `S-FCSREQ alone gives the AF's result: ${used.filter((x) => /AF|FCS/.test(x)).join(' ')}`);
    // the controls: the checks that must fail (no-fcsresult last: TAKE_MAIN is left waiting)
    p.opts.mutant = 'afosd-native';
    press(...FOCUS); step('wait:800');
    const over = osd(true);
    ok(!over.got.firmware && !over.got.frame, `the mutant afosd-native passes: ${over.text}`);
    step('wait:400');
    for (const [mutant, must] of [['fcs-reply-first', ['reply']], ['fcs-untold', ['order', 'event']], ['no-fcsresult', ['order', 'event', 'relays']]]) {
      p.opts.mutant = mutant;
      const o = press(...FOCUS), missed = must.filter((k) => o.got[k]);
      ok(!missed.length, `the mutant ${mutant} passes ${missed.join(', ')}: ${o.text}`);
      if (mutant !== 'no-fcsresult') { step('s1:up'); step('wait:500'); }
    }
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return { checks, bad };
}

if (process.argv[1] === (await import('node:url')).fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const r = await afNativeSession();
  console.log(`the AF's result through the AF library: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
