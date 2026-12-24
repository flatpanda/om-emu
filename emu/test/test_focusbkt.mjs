// Focus BKT on TAKE_MAIN's still states (docs/hle-gaps/4.3.md 4.3.74), E143, E146 and E147, no ROM check beyond the
// session's own:
//   focusBktSession   a session in which the menu sets Camera2's Focus BKT on with three shots (the two settings read
//                     back), then S1 and S2: after the first picture HsContTake asks BC_EXEC command 25 with token 62,
//                     TAKE_MAIN takes its reply (status 0) in HsContRdy, TAKE_FOCUS's TAKE_CONTINUE_BRACKET (0x603) has
//                     run and the next picture's still request 7 has its event 0x100 (token 23) and its completion
//                     (token 43); TAKE_MAIN's REC_EXEC_MAIN command 19 with token 71 (Mode 8200, the readout word 2) is
//                     answered; the first picture alone is recorded and the run stops by name before the second
//                     one, whose focus the lab's lens does not give. The control: the mutant no-bkt62 stops at the
//                     BC_EXEC request, as before 4.3.74, and never makes the next still request
// Run alone: node emu/test/test_focusbkt.mjs (OM_EMU_MODEL for another body; exit 1 on a failed check).
const CAMERA2 = ['wait:1500', 'menu', 'wait:400', 'sub_dial:-1', 'sub_dial:-1', 'sub_dial:-1', 'wait:300'];
const SHOTS = 3, DIGIT_FROM = 9;   // the number's last digit from 99, one DOWN each
// Camera2's page 3, Focus BKT on, then its number of shots 099 -> 003
const FOCUS_BKT = [...CAMERA2, 'right', 'wait:300', 'right', 'wait:300', ...Array(5).fill('down'), 'ok', 'wait:300', 'ok', 'wait:300', 'down', 'ok', 'wait:300',
  'down', 'ok', 'wait:300', 'right', 'up', 'right', ...Array(DIGIT_FROM - SHOTS).fill('down'), 'ok', 'wait:300', 'menu', 'wait:400', 'menu', 'wait:500'];

export async function focusBktSession() {
  const bad = [];
  let checks = 0;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  for (const mutant of [null, 'no-bkt62']) {
    const tag = `${MODEL}, Focus BKT, 3 shots${mutant ? ` (mutant ${mutant})` : ''}`;
    const ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    const s = await openSession({ settle: 600 });
    try {
      const setup = FOCUS_BKT.map((t) => s.step(t)).find((r) => !r.ok);
      ok(!setup, `the menu: ${setup?.token} ${setup?.error}`);
      for (const [name, value] of [['MODE_BRACKET_MF_ONOFF', 1], ['MODE_BRACKET_MF_LIMIT_NUMBER', SHOTS]]) {
        const r = s.step(`setting:${name}`);
        ok(r.ok && r.setting.value === value, `${name} is ${r.setting?.value ?? r.error}, not ${value}`);
      }
      const ca = s.player.session.camapp, take = ca.take, from = take.requests.length;
      if (mutant) s.player.session.opts.mutant = mutant;
      let stop = null;
      for (const t of ['s1:down', 'wait:700', 's2:down', 'wait:1000']) { const r = s.step(t); if (!r.ok) { stop = r.error; break; } }
      const rq = take.requests.slice(from), at = (f) => rq.findIndex(f), took = (token, state) => at((x) => x.dir === 'in' && x.task === 'TAKE_MAIN' && x.token === token && x.state === state);
      const asked = at((x) => x.dir === 'out' && x.name === 'BC_EXEC' && x.command === 25 && x.token === 62);
      const next = at((x) => x.dir === 'out' && x.command === 7 && /HsContRdy/.test(x.name));
      if (mutant) {
        ok(/BC_EXEC command 0x19 with reply token 62 on TAKE_POST/.test(stop ?? ''), `the stop is ${stop}, not the BC_EXEC request`);
        ok(asked < 0 && next < 0, `the request answered (${asked}) or the next still request made (${next})`);
        continue;
      }
      const reply = took(62, 27);
      ok(asked >= 0 && reply > asked && rq[reply].status === 0, `BC_EXEC 25 with token 62 at ${asked}, its reply taken in state 27 at ${reply} (status ${rq[reply]?.status})`);
      const focus = at((x) => x.dir === 'out' && x.name === 'TAKE_FOCUS' && x.command === 0x603 && x.sync);
      ok(focus > asked && next > focus, `TAKE_FOCUS 0x603 at ${focus}, the next still request at ${next}, after the BC_EXEC request at ${asked}`);
      ok(took(23, 27) > next && took(43, 27) > next, `the next still request's tokens 23 and 43 at ${took(23, 27)} and ${took(43, 27)}, after ${next}`);
      const rec = at((x) => x.dir === 'out' && x.task === 'TAKE_MAIN' && x.name === 'REC_EXEC_MAIN' && x.command === 19 && x.token === 71), images = ca.images.length;
      ok(/Mode 8200, \+84 2:/.test(rq[rec]?.answer ?? ''), `REC_EXEC_MAIN's command 19 at ${rec}: ${rq[rec]?.answer}, not of Mode 8200 with +84 2`);
      ok(/Focus BKT or Focus Stacking: the picture of the series' next frame, the shot 2: .* is not recorded for it/.test(stop ?? '') && images === 1, `the stop is ${stop}, not the second frame's picture, or ${images} pictures, not 1`);
    } catch (e) {
      ok(false, `threw ${e.stack ?? e}`);
    } finally { s.close(); }
  }
  return { checks, bad };
}

if (process.argv[1] === (await import('node:url')).fileURLToPath(import.meta.url)) {
  const r = await focusBktSession();
  console.log(`Focus BKT (BC_EXEC 25, token 62): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
