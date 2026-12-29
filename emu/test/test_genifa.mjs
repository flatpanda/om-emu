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
//   genifaBlinkSession  the 0xffff timer and the blink timer 533, and S2's skipped edge (below)
//   genifaS2PinSession  S2's GIO pin runs TAKE_FOCUS's UI_IN callback 0x506eac7a, the key push does not (below)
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

// genifaBlinkSession: the always-running timer 0xffff and the blink timer 533 (kernel spec 9.5, 2026-12-13). Slot 0
// holds {0xffff, period 10}; its case 0x510e88e4 runs every 10 Genifa ms and, while the blink list (count
// (0x603759e8), 25 slots at 0x60375980) is empty, stops 533 (0x510e88f0); it adds the owner's (2016,a0) = 10 to the
// counter (0x60368c2e) and at 500 resets it (0x510e891b, every 51st expiry), then would toggle the
// second list (count (0x603759ea)), which no code fills, so 0x51250f01 never runs. Exposure compensation past the
// bar (S, sub dial -16) registers the bar's ten segments (0x51250d1a) and 533 then runs its case 0x510e8ad3 every 250
// Genifa ms, which calls 0x51250eb5 and flips the phase byte (0x603759ec); the 0xffff case no longer stops 533. The
// key s2: UI_IN's edge loop sees code 0x101, whose entry has type 2, and leaves it at 0x5014c8c3 (type-2 entries'
// callbacks run from the producers' dispatch 0x5014c4dc, not from 0x5014c640); since S2 goes through its GIO pin
// (H-GIOKEYS' inputs, 2026-12-14; before, an S-KEYBITS push ran no dispatch) the pins' callback's dispatch runs the
// 0x101 callback 0x506eac7a that TAKE_FOCUS registers (read in UI_IN's group-1 list) once per edge, and the poster
// 0x5005361d does not run (genifaS2PinSession).
const ARM = ['trace:0x510e88e4,0x510e88f0,0x510e891b,0x510e8ad3,0x51250eb5,0x51250f01,0x5005361d',
  'trace:mem:0x603679d0:4:w', 'trace:mem:0x603759ec:1:w'];
export const BLINK_TOKENS = [
  'read:0x603671c8:28',                                              // slot 0: {active, start, ..., owner, 0xffff, 10}
  ...ARM, ...Array(12).fill('wait:100'), 'read:0x603759e8:4',        // blink lists empty: 0xffff stops 533
  'trace:off', 'switch:mode_dial+1', 'wait:300', 'switch:mode_dial+1', 'wait:300', 'sub_dial:-8', 'wait:200', 'sub_dial:-8',
  ...ARM, ...Array(10).fill('wait:100'), 'read:0x603759e8:4',        // the bar's segments blink through 533
  'trace:off', 'trace:0x5014c8c3,0x5014c640,0x506eac7a,0x5005361d',
  's1:down', 'wait:100', 's2:down', 'wait:100', 's2:up', 'wait:100', 's1:up', 'wait:100',
  'read:0xa32dac10:124',                                             // UI_IN's group-1 callback list (six since the
                                                                     // power manager's later inits add 0x2402's)
];

export function genifaBlinkSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', 'E143', ...BLINK_TOKENS],
    { encoding: 'utf8', env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const docs = r.stdout.trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  const steps = docs.filter((d) => !d.summary), summary = docs.find((d) => d.summary) ?? null;
  ok(r.status === 0 && summary?.ok && steps.length === BLINK_TOKENS.length + 1, `the session: status ${r.status}, ${steps.length} steps ${r.status ? r.stderr.slice(-400) : ''}`);
  if (bad.length) return { checks, bad };
  ok(steps.every((s) => !s.hits_dropped), `no hit dropped: ${JSON.stringify(steps.filter((s) => s.hits_dropped).map((s) => [s.step, s.token, s.hits_dropped]))}`);
  const offs = steps.map((s, i) => (s.token === 'trace:off' ? i : -1)).filter((i) => i >= 0);
  const hits = [];
  steps.forEach((s, i) => (s.hits ?? []).forEach((h) => hits.push({ ...h, step: i, ns: h.lab_ns, R: Object.fromEntries(Object.entries(h.regs ?? {}).map(([k, v]) => [k, Number(v)])) })));
  hits.sort((a, b) => a.ns - b.ns);
  const phase = (h) => (h.step < offs[0] ? 0 : h.step < offs[1] ? 1 : 2);   // 0 lists empty, 1 blinking, 2 the S2 edge
  const pcs = (p, ph) => hits.filter((h) => h.kind === 'pc' && h.pc === p && phase(h) === ph);
  const clockAt = (ns) => { let v = null; for (const h of hits) if (h.kind === 'mem' && h.addr === '0x603679d0' && h.ns <= ns) v = Number(h.value); return v ?? NaN; };
  const deltas = (hs) => hs.slice(1).map((h, i) => clockAt(h.ns) - clockAt(hs[i].ns));
  const reads = steps.filter((s) => s.token.startsWith('read:')).map((s) => s.hex);

  // slot 0: active, id 0xffff, period 10
  const slot = Buffer.from(reads[0] ?? '', 'hex');
  ok(slot.length === 28 && slot[0] === 1 && slot.readUInt16LE(20) === 0xffff && slot.readUInt32LE(24) === 10,
    `slot 0: ${reads[0]} (active, id 0xffff at +20, period 10 at +24)`);
  // lists empty: every expiry of 0xffff 10 Genifa ms apart, each stopping 533; the 500 divider every 510
  const f0 = pcs('0x510e88e4', 0), s0 = pcs('0x510e88f0', 0), d0 = pcs('0x510e891b', 0);
  ok(reads[1] === '00000000', `the two blink counts at first: ${reads[1]} (00000000)`);
  // the clock moves in steps of 10 but the processing may see several at once: one expiry per processing, and after such
  // a step at times a second one at the same clock (0; X, 14 us apart)
  ok(f0.length >= 100 && f0.every((h) => h.R.d3 === 0xffff && h.R.d2 === 500) && deltas(f0).every((d, i, all) => d % 10 === 0 && (d >= 10 || (d === 0 && all[i - 1] > 10)))
    && deltas(f0).filter((d) => d === 10).length > deltas(f0).length / 2,
    `0xffff's case: ${f0.length} expiries (>= 100), id 0xffff and d2 500 each, clock deltas ${JSON.stringify([...new Set(deltas(f0))])} (10 mostly, multiples of 10)`);
  ok(s0.length === f0.length && s0.every((h, i) => h.ns > f0[i].ns && (i + 1 === f0.length || h.ns < f0[i + 1].ns)),
    `0xffff's case with no blinker: GenifaStop(533) after every expiry (${s0.length} of ${f0.length})`);
  const between = d0.slice(1).map((h, i) => f0.filter((f) => f.ns > d0[i].ns && f.ns <= h.ns).length);
  ok(d0.length >= 2 && d0.every((h) => h.R.d0 === 500) && between.every((n) => n === 51),
    `the 500 divider: ${d0.length} resets (>= 2) at counter 500, ${JSON.stringify(between)} expiries apart (51: 50 adds of 10, then the reset)`);
  ok(pcs('0x510e8ad3', 0).length === 0 && pcs('0x51250eb5', 0).length === 0, `533 with no blinker: ${pcs('0x510e8ad3', 0).length} expiries (0)`);
  // blinking: ten objects, 533 every 250, the phase byte toggling, 0xffff no longer stopping 533
  const f1 = pcs('0x510e8ad3', 1), t1 = pcs('0x51250eb5', 1);
  // the toggle writes 1, then 0 when the old byte was not 0 (0x51250ee5..0x51250efa): the last write per expiry
  const ph = f1.map((f, i) => hits.filter((h) => h.kind === 'mem' && h.addr === '0x603759ec' && h.ns > f.ns && (i + 1 === f1.length || h.ns < f1[i + 1].ns)).map((h) => Number(h.value)).pop());
  ok(reads[2] === '0a000000', `the two blink counts after the compensation: ${reads[2]} (0a000000: ten, none)`);
  ok(f1.length >= 3 && deltas(f1).every((d) => d === 250) && t1.length === f1.length,
    `533's case: ${f1.length} expiries (>= 3), clock deltas ${JSON.stringify(deltas(f1))} (250), the toggle ${t1.length} times`);
  ok(ph.length >= 3 && ph.every((v, i) => i === 0 || v === (ph[i - 1] ^ 1)), `the phase byte after each expiry alternates: ${JSON.stringify(ph)}`);
  ok(pcs('0x510e88e4', 1).length >= 50 && pcs('0x510e88f0', 1).length === 0,
    `0xffff with blinkers: ${pcs('0x510e88e4', 1).length} expiries, ${pcs('0x510e88f0', 1).length} stops of 533 (0)`);
  // the second list is never toggled; nothing posts through task 16's bit 1
  ok(hits.filter((h) => h.pc === '0x51250f01').length === 0, `0x51250f01 (the second list's toggle): ${hits.filter((h) => h.pc === '0x51250f01').length} runs (0)`);
  ok(hits.filter((h) => h.pc === '0x5005361d').length === 0, `the poster 0x5005361d: ${hits.filter((h) => h.pc === '0x5005361d').length} runs (0)`);
  // the key s2 pushed: the edge seen and left to the producers' dispatch; TAKE_FOCUS's 0x101 callback is registered
  const skip = pcs('0x5014c8c3', 2).filter((h) => h.R.d0 === 0x101);
  ok(skip.length === 2 && pcs('0x5014c640', 2).length === 0 && pcs('0x506eac7a', 2).length === 2,
    `the key s2's edges: ${skip.length} of code 0x101 left at 0x5014c8c3 (2), ${pcs('0x5014c640', 2).length} runs of 0x5014c640 (0), ${pcs('0x506eac7a', 2).length} callbacks (2, from the pin's dispatch)`);
  const g1 = Buffer.from(reads[3] ?? '', 'hex');
  let reg = false;
  for (let o = 4; o + 12 <= g1.length && o < 4 + 12 * g1.readUInt32LE(0); o += 12) if (g1.readUInt32LE(o) === 0x101 && g1.readUInt32LE(o + 8) === RT(0x506eac7a)) reg = true;
  ok(reg, `UI_IN's group-1 list holds {0x101, ..., 0x506eac7a's run-time copy}: ${reads[3]}`);
  return { checks, bad };
}

// genifaS2PinSession: TAKE_FOCUS's UI_IN callback for S2 (0x506eac7a, one of the poster 0x5005361d's callers;
// kernel spec 9.5) runs only from group 1's producer, the GIO key pins' path (S2 is pin 47, bit 1 of group 1; UI_IN's
// type-2 dispatch 0x5014c4dc from 0x5014d867), not from S-KEYBITS' group pushes. Its one side effect without a pending
// lock (0xa33d97c4 = 0) is the S2 state word 0xa33d97c8 (1 from TAKE_FOCUS's init 0x506eaa3a): the pin taken low
// alone makes it 0 and high again 1; nothing is posted (the request ring's write index 0xa32c3f94 stays 0). The key
// s2, which goes through pin 47 since 2026-12-14 (H-GIOKEYS' inputs; the callback runs at each edge,
// genifaBlinkSession), presses S1 first: UI_IN decodes both edges, nothing is posted and the word reads 1 after the
// press's step and after the release's, though the callback made it 0 at the press (X). So the word is read as the
// callback returns (0x506eacb9), once an edge: S2 is a full press to the application too, whose take has TAKE_FOCUS
// (task 104, 0x509a8445) set the word to 1 again about 100 ms on, for the key s2 as for the pin alone (X). Control (the
// mutant no-giopress, S-KEYBITS' pushes of group 1): at the key s2 pushed the callback does not run, and the pin there
// behaves as above.
// Until H-IOEXPTASK was the default that did not follow, since the mutant's pin push also carried the expanders' bits
// as changed (0x1518, 0x121c, 0x2004, 0x2005, 0x1519 pressed with S2); now S2's code comes alone (docs/hle-gaps/4.7.md
// 4.7.60). In-process Players as test_giokeys.mjs's session.
export async function genifaS2PinSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
    pl.open_session();
    try {
      const s = pl.session, lab = s.lab;
      const state = () => [lab.sim.u32(0xa33d97c8), lab.sim.u32(0xa33d97c4), lab.sim.u32(0xa32c3f94) & 0xffff];
      const at = [];
      lab.observe(0x506eacb9, () => at.push(state()), 'test-s2-callback');
      const run = (fn) => { const n0 = lab.uiin_decoded.length; fn(); s.step('WAIT:100'); return { codes: lab.uiin_decoded.slice(n0).map(([, c]) => c), st: state(), cb: at.splice(0) }; };
      const kd = run(() => { pl.submit({ type: 'key', id: 's2', action: 'down' }); pl.tick(); });
      const ku = run(() => { pl.submit({ type: 'key', id: 's2', action: 'up' }); pl.tick(); });
      ok(s.gio_route?.pins.some((p) => p.bit === 1 && p.pin === 47) && kd.codes.includes(0x02000101) && ku.codes.includes(0x02010101) && JSON.stringify([kd.st, ku.st]) === '[[1,0,0],[1,0,0]]',
        `the key s2 through pin 47 (S1 held): codes ${kd.codes.map((c) => c.toString(16))} / ${ku.codes.map((c) => c.toString(16))}, state ${JSON.stringify([kd.st, ku.st])} ([[1,0,0],[1,0,0]]: no post)`);
      ok(JSON.stringify([kd.cb, ku.cb]) === '[[[0,0,0]],[[1,0,0]]]', `the key s2 through pin 47: the state at the callback's returns ${JSON.stringify([kd.cb, ku.cb])} (one an edge, the word 0 at the press and 1 at the release)`);
    } finally { pl.close_session(); }
  }
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: 'no-giopress' }, env);
  pl.open_session();
  try {
    const s = pl.session, lab = s.lab, gio = lab.sim.m.devices.gio_keys;
    const state = () => [lab.sim.u32(0xa33d97c8), lab.sim.u32(0xa33d97c4), lab.sim.u32(0xa32c3f94) & 0xffff];
    const at = [];
    lab.observe(0x506eacb9, () => at.push(state()), 'test-s2-callback');
    const run = (fn) => { const n0 = lab.uiin_decoded.length; fn(); s.step('WAIT:100'); return { codes: lab.uiin_decoded.slice(n0).map(([, c]) => c), st: state(), cb: at.splice(0) }; };
    const s2 = s.uiin_init?.keys?.pins?.find(([bit]) => bit === 1);
    ok(pl.stand_ins_in_use().includes('H-GIOKEYS') && pl.stand_ins_in_use().includes('H-TAKEFOCUS') && s2 && s2[1] === 47 && gio?.has(s2[2]),
      `H-GIOKEYS and H-TAKEFOCUS in use, group 1's bit 1 on table pin 47: ${JSON.stringify(s2)}`);
    if (bad.length) return { checks, bad };
    ok(JSON.stringify(state()) === '[1,0,0]', `at the start: S2 word, lock word, ring index ${JSON.stringify(state())} ([1,0,0])`);
    const kd = run(() => { pl.submit({ type: 'key', id: 's2', action: 'down' }); pl.tick(); });
    const ku = run(() => { pl.submit({ type: 'key', id: 's2', action: 'up' }); pl.tick(); });
    ok(kd.codes.includes(0x02000101) && ku.codes.includes(0x02010101) && JSON.stringify([kd.st, ku.st]) === '[[1,0,0],[1,0,0]]' && !kd.cb.length && !ku.cb.length,
      `control, the key s2 pushed: codes ${kd.codes.map((c) => c.toString(16))} / ${ku.codes.map((c) => c.toString(16))}, state ${JSON.stringify([kd.st, ku.st])}, the callback's returns ${JSON.stringify([kd.cb, ku.cb])} (none: the S2 word stays 1)`);
    const pd = run(() => gio.setLevel(s2[2], 0)), down = pd.cb;
    run(() => {});   // the take's frames, before the release
    const pu = run(() => gio.setLevel(s2[2], 1)), up = pu.cb;
    ok(JSON.stringify(pd.codes) === JSON.stringify([0x02000101]) && JSON.stringify(down) === '[[0,0,0]]' && pd.st[2] === 0,
      `pin ${s2[2]} low: codes ${pd.codes.map((c) => c.toString(16))}, state at the callback's return ${JSON.stringify(down)} ([[0,0,0]]: it ran once, no post), after the step ${JSON.stringify(pd.st)}`);
    ok(pu.codes.includes(0x02010101) && JSON.stringify([up, pu.st]) === '[[[1,0,0]],[1,0,0]]', `pin ${s2[2]} high: codes ${pu.codes.map((c) => c.toString(16))}, state ${JSON.stringify(up)}, after the step ${JSON.stringify(pu.st)} ([1,0,0])`);
  } finally { pl.close_session(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = genifaSession(), rb = genifaBlinkSession(), rp = await genifaS2PinSession();
  console.log(`Genifa timers 537 and 554 and task 16's bit-1 path, E143's default session: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  console.log(`Genifa timers 0xffff and 533, the S2 edge: ${rb.checks - rb.bad.length}/${rb.checks}`);
  rb.bad.forEach((x) => console.log('  ', x));
  console.log(`S2's pin and TAKE_FOCUS's UI_IN callback: ${rp.checks - rp.bad.length}/${rp.checks}`);
  rp.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length + rb.bad.length + rp.bad.length ? 1 : 0);
}
