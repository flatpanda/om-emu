// Genifa timers 537 and 554 and task 16's bit-1 path as they first fire, in E143's default session (--time machine,
// --irq any; docs/om1-kernel-spec.md section 9.5):
//   genifaSession  one scripted session (bin/session.mjs) with the debug API's traces: the menu's page 6 (Reset/Clock/
//                  Language/Others) starts timer 554 (200) from its clock row's handler 0x511bf7a2 (mode 5120), whose
//                  expiry posts EVT_REC_REFRESH 0x971d (case 0x510e9052 of the expiry switch 0x510e819a), which runs
//                  the row handler again and so restarts 554; leaving the page lets it lapse after one more expiry.
//                  A held DOWN starts timer 537 (500) from GuiCallerImp (return 0x5115bdee); its expiry posts
//                  EVT_GUI_ACTUATOR_KEY_REPEAT 0xf802 (case 0x510e8ba3), whose handler 0x5115c2a2 dispatches the held
//                  key's event again with d1 = 1 (0x5115c2f0: EVT_KEY_DOWN_ON 0x9006) and restarts 537 with 100
//                  (return 0x5115c318); a release stops it. The Genifa ms clock (0x603679d0, traced by its writes)
//                  advances by exactly the period from a start to its first expiry. Negative controls: no 554 start
//                  on pages 1..5, no 537 expiry while RIGHT is held 400 ms, none after DOWN's release, no 554 restart
//                  after the page is left. Task 16's bit-1 path (the poster 0x5005361d, the drain 0x50053199, the
//                  reply read 0x500532b2) never runs while the same armed set records the others, and its two
//                  ring write indices (0xa32c3f94, 0xa32c451e) are still 0 at the end (both 0 since the init).
//   node emu/test/test_genifa.mjs
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
// E143's image runs at its disassembly notation + 0x10021020 (code; the expiry switch's own table, kernel spec 9.5)
const RT = (n) => (n + 0x10021020) >>> 0;
const W4 = ['wait:100', 'wait:100', 'wait:100', 'wait:100'];
export const GENIFA_TOKENS = [
  'trace:0x5124f980,0x511bf7a2',                     // GenifaStart and the clock row's handler from the menu's open
  'menu', 'right', 'right', 'right', 'right',        // pages 2..5: no 554 (negative control)
  'trace:0x510bb851,0x510e8ba3,0x510e9052,0x5115bc32,0x5115c2a2,0x5115c2f0,0x5005361d,0x50053199,0x500532b2',
  'trace:mem:0x603679d0:4:w', 'wait:50',             // the Genifa ms clock's writes, from before page 6
  'right:down', ...W4, 'right:up', 'wait:100',       // page 6; RIGHT held 400 ms: 537 starts, no expiry
  'down:down', ...W4, 'wait:100', 'wait:100', 'down:up', 'wait:100',   // DOWN held 600 ms: 537's first expiries
  'left:down', ...W4, 'left:up', ...W4,              // page 5: 554 lapses
  'read:0xa32c3f94:2', 'read:0xa32c451e:2',
];

export function genifaSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', 'E143', ...GENIFA_TOKENS],
    { encoding: 'utf8', env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const docs = r.stdout.trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  const steps = docs.filter((d) => !d.summary), summary = docs.find((d) => d.summary) ?? null;
  ok(r.status === 0 && summary?.ok && steps.length === GENIFA_TOKENS.length + 1, `the session: status ${r.status}, ${steps.length} steps ${r.status ? r.stderr.slice(-400) : ''}`);
  if (bad.length) return { checks, bad };
  ok(steps.every((s) => !s.hits_dropped), `no hit dropped: ${JSON.stringify(steps.filter((s) => s.hits_dropped).map((s) => [s.step, s.token, s.hits_dropped]))}`);
  const at = (tok, from = 0) => steps.findIndex((s, i) => i >= from && s.token === tok);
  const hits = [];
  steps.forEach((s, i) => (s.hits ?? []).forEach((h) => hits.push({ ...h, step: i, ns: h.lab_ns, R: Object.fromEntries(Object.entries(h.regs).map(([k, v]) => [k, Number(v)])) })));
  hits.sort((a, b) => a.ns - b.ns);
  const pc = (h, p) => h.kind === 'pc' && h.pc === p;
  const starts = (id) => hits.filter((h) => pc(h, '0x5124f980') && (h.R.d0 & 0xffff) === id);
  const fires = (id) => hits.filter((h) => pc(h, '0x510bb851') && h.R.d1 === id);
  const clockAt = (ns) => { let v = null; for (const h of hits) if (h.kind === 'mem' && h.ns <= ns) v = Number(h.value); return v ?? NaN; };   // NaN: no write traced before ns, so no clock delta passes
  const next = (h0, p, test = () => true) => hits.find((h) => h.ns > h0.ns && pc(h, p) && test(h));
  const ms = (ns) => (ns / 1e6).toFixed(3);
  const page6 = at('right:down'), down = at('down:down'), downUp = at('down:up'), left = at('left:down');

  // 554: started only on page 6, by the clock row's handler
  ok(starts(554).length > 0 && starts(554).every((h) => h.step >= page6), `554: no start before page 6 (${starts(554).filter((h) => h.step < page6).length} before)`);
  ok(hits.filter((h) => pc(h, '0x511bf7a2') && h.step < page6).length === 0, 'the clock row handler 0x511bf7a2: not run on pages 1..5');
  const s554 = starts(554)[0], f554 = s554 && fires(554).find((h) => h.ns > s554.ns);
  if (s554 && f554) {
    const row = hits.filter((h) => pc(h, '0x511bf7a2') && h.ns <= s554.ns).pop();
    ok(s554.R.d1 === 200 && s554.R.mdr === RT(0x511bf8cf) && row && row.R.d0 === 5120 && s554.ns - row.ns < 1e6,
      `554's first start: GenifaStart(${s554.R.d0}, ${s554.R.d1}) returning to 0x${s554.R.mdr.toString(16)}, the row handler before it ${row ? `mode ${row.R.d0}` : 'none'}`);
    const dc = clockAt(f554.ns) - clockAt(s554.ns), dt = f554.ns - s554.ns;
    ok(dc === 200 && dt >= 190e6 && dt <= 210e6, `554's first expiry: Genifa clock + ${dc} (200), lab + ${ms(dt)} ms (190..210) after the start`);
    const sw = next(f554, '0x510e9052'), ev = sw && next(sw, '0x5115bc32'), rh = ev && next(ev, '0x511bf7a2'), rs = rh && next(rh, '0x5124f980');
    ok(sw && sw.R.d3 === 554 && sw.ns - f554.ns < 1e6, `554's expiry: the switch's case 0x510e9052 (${sw ? `id ${sw.R.d3}` : 'not hit'})`);
    ok(ev && ev.R.d0 === 0x971d && rh && rh.R.d0 === 5120 && rs && rs.R.d0 === 554 && rs.R.d1 === 200 && rs.ns - f554.ns < 5e6,
      `554's expiry: EVT_REC_REFRESH 0x971d to GuiCallerImp, the row handler, GenifaStart(554, 200) again: ${JSON.stringify([ev?.R.d0, rh?.R.d0, rs?.R.d0, rs?.R.d1])}`);
  } else ok(false, `554: a start ${!!s554} and an expiry after it ${!!f554}`);
  // leaving page 6: one more expiry (no restart after it), then nothing
  const fLeft = fires(554).filter((h) => h.step >= left);
  ok(fLeft.length === 1 && starts(554).filter((h) => h.step >= left).length === 0
    && hits.filter((h) => pc(h, '0x511bf7a2') && h.step >= left).length === 0,
    `554 after LEFT: ${fLeft.length} expiries (1), ${starts(554).filter((h) => h.step >= left).length} starts (0)`);

  // 537: RIGHT held 400 ms starts it and is released before it expires
  const sR = starts(537).find((h) => h.step === page6);
  ok(sR && sR.R.d1 === 500 && fires(537).filter((h) => h.step >= page6 && h.step < down).length === 0,
    `537 under RIGHT held 400 ms: start ${sR ? `(537, ${sR.R.d1})` : 'none'}, ${fires(537).filter((h) => h.step >= page6 && h.step < down).length} expiries (0)`);
  const sD = starts(537).find((h) => h.step === down), f537 = sD && fires(537).find((h) => h.ns > sD.ns);
  if (sD && f537) {
    ok(sD.R.d1 === 500 && sD.R.mdr === RT(0x5115bdee) && sD.R.d3 === 0x9006, `537's start under DOWN: (537, ${sD.R.d1}) returning to 0x${sD.R.mdr.toString(16)}, key 0x${sD.R.d3.toString(16)}`);
    const dc = clockAt(f537.ns) - clockAt(sD.ns), dt = f537.ns - sD.ns;
    ok(dc === 500 && dt >= 490e6 && dt <= 510e6, `537's first expiry: Genifa clock + ${dc} (500), lab + ${ms(dt)} ms (490..510) after the start`);
    const sw = next(f537, '0x510e8ba3'), h = sw && next(sw, '0x5115c2a2'), re = h && next(h, '0x5115c2f0'), rs = re && next(re, '0x5124f980');
    ok(sw && sw.R.d3 === 537 && sw.ns - f537.ns < 1e6, `537's expiry: the switch's case 0x510e8ba3 (${sw ? `id ${sw.R.d3}` : 'not hit'})`);
    ok(h && h.R.d3 === 0xf802 && re && re.R.d0 === 0x9006 && re.R.d1 === 1 && rs && rs.R.d0 === 537 && rs.R.d1 === 100 && rs.R.mdr === RT(0x5115c318),
      `537's expiry: 0xf802's handler 0x5115c2a2, EVT_KEY_DOWN_ON again with d1 1, GenifaStart(537, 100) returning to 0x5115c318: ${JSON.stringify([h?.R.d3, re?.R.d0, re?.R.d1, rs?.R.d0, rs?.R.d1, rs?.R.mdr.toString(16)])}`);
    const f2 = rs && fires(537).find((x) => x.ns > rs.ns);
    ok(f2 && clockAt(f2.ns) - clockAt(rs.ns) === 100, `537's second expiry: Genifa clock + ${f2 ? clockAt(f2.ns) - clockAt(rs.ns) : '-'} (100) after the restart`);
  } else ok(false, `537 under DOWN: a start ${!!sD} and an expiry after it ${!!f537}`);
  ok(fires(537).filter((h) => h.step > downUp).length === 0, `537 after DOWN's release: ${fires(537).filter((h) => h.step > downUp).length} expiries (0)`);

  // task 16's bit-1 path: not run while the same armed set records the rest
  const t16 = hits.filter((h) => ['0x5005361d', '0x50053199', '0x500532b2'].includes(h.pc));
  const idx = steps.filter((s) => s.token.startsWith('read:0xa32c')).map((s) => s.hex);
  ok(t16.length === 0 && hits.some((h) => pc(h, '0x510bb851')) && idx.length === 2 && idx.every((x) => x === '0000'), `task 16's bit-1 path: ${t16.length} hits (0), ring write indices ${JSON.stringify(idx)} (0000, 0000)`);
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = genifaSession();
  console.log(`Genifa timers 537 and 554 and task 16's bit-1 path, E143's default session: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
