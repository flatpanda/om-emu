// Three stops of a menu that were the lab's, not the camera's (docs/hle-gaps/4.4.md 4.4.17), each in sessions with no
// kept state (--nvram off) on the process's model (bin/test.mjs: E143 here, E146, E147 and E148 in children):
//   eventSession  (E148) two value popups confirmed in one session (Backlit LCD, then Sleep): the event ids the lab
//                 notes at GESetEvent and at the GUI task's take are message ids, and the GUI's wait for the first
//                 popup's awaited event is over at the second; the control: with E143's place of the event (28 above
//                 GESetEvent's sp; E148's is 32, src/fw/facts.mjs eventSlot) the notes are code addresses and the
//                 second OK stops on the wait's bound
//   lensInfoSession  (E143, E146, E147) a button set to the Lens Info function opens Lens Info Settings: the firmware
//                 goes round the finder-style call there, by a branch to its return address (src/lab/menu.mjs
//                 RPC_ORIGINS); Create Lens Information takes a name, a focal length and an aperture and Set lists the
//                 lens after the body's own (E143 and E146 two, E147 one); OK ticks the one before it; the button's
//                 next press shows the same frame, tick and entry kept; the control: the mutant marker-pop stops at
//                 the opening
//   saveSession   Reset Wi-Fi Settings (E143, E146, E147) and Pixel Mapping (E148) save the settings store E at once:
//                 without a kept state the save is answered and said to be lost, by the step's record, the camera
//                 application's log and the session's human lines (S-SETSAVE); the image is in the store's mirror; the
//                 control: the mutant cflush-kept-only stops at the save's cache flush
//   node emu/test/test_menustops.mjs   (OM_EMU_MODEL=E146, E147 or E148 for those; exit 1 on a failure)
import path from 'node:path';

const J = path.resolve(new URL('..', import.meta.url).pathname);
export const STOP_BODIES = ['E146', 'E147', 'E148'];
// the Lens Info button: a button's setting and the function's value on it (MODE_OLD_LENS), its control, and the
// entries the body's list holds
const LENS_KEY = { E143: ['SET:571=1072', 'front1', 2], E146: ['SET:571=1072', 'front1', 2], E147: ['SET:49=1108', 'ael', 1] };
// a short press of an arrow: E147's GUI takes its own key repeat (0xf802) within a press of 150 ms on the name's
// keyboard (X)
const tap = (...keys) => keys.flatMap((k) => [`${k}:down`, `${k}:up`]);
const POPUPS = ['menu', 'right', 'right', 'right', 'right', 'ok', 'down', 'ok', 'wait:1000', 'down', 'ok', 'down', 'ok', 'wait:1000'];
const WIFI = ['menu', 'right', 'right', 'right', 'down', 'down', 'down', 'down', 'ok', 'down', 'down', 'down', 'ok', 'up', 'ok'];
const PIXMAP = ['menu', 'right', 'right', 'right', 'right', 'right', 'down', 'down', 'down', 'down', 'ok', 'ok'];

async function tools() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const bad = [], r = { checks: 0, bad };
  const ok = (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  let n = 0;
  const open = async (set = () => {}) => {
    const lines = [], s = await openSession({ settle: 450, nvram: 'off', out: path.join(J, 'out/test-menustops', `${MODEL}-${process.pid}-${n++}`), say: (l) => lines.push(l) });
    if (s.failed) throw new Error(`${MODEL}: the session's start: ${s.failed.message}`);
    set(s.player.session.lab);
    // the tokens in order, up to one that fails; the last one's record
    const run = (tokens) => { let rec = null; for (const t of tokens) { rec = s.step(t); if (!rec.ok) break; } return rec; };
    return { s, run, lines, lab: s.player.session.lab, play: s.player.session };
  };
  return { MODEL, ok, open, r };
}
const short = (rec) => `${rec?.token}: ${String(rec?.error ?? 'ok').slice(0, 300)}`;

export async function eventSession() {
  const { ok, open, r } = await tools();
  for (const control of [false, true]) {
    const S = await open((lab) => { if (control) lab.event_slot = 28; });
    try {
      const ids = { set: [], take: [] };
      let rec = null;
      for (const t of POPUPS) {
        S.lab.events.length = 0;                       // (the session keeps the last 2000)
        rec = S.run([t]);
        for (const [k, id] of S.lab.events) ids[k]?.push(id);
        if (!rec.ok) break;
      }
      const message = (x) => /^0x[0-9a-f]{4}$/.test(x);
      if (!control) {
        ok(rec.ok && rec.token === POPUPS.at(-1), `the second popup's OK runs to its end (${short(rec)})`);
        ok(ids.set.length > 0 && ids.set.every(message) && ids.take.length > 0 && ids.take.every(message),
          `each event set and taken is noted by its id (${ids.set.length} sets, not one: ${ids.set.filter((x) => !message(x)).slice(0, 4)}; ${ids.take.length} takes: ${ids.take.filter((x) => !message(x)).slice(0, 4)})`);
        ok(ids.take.filter((x) => x === '0x9ac6').length === 2 && S.lab.await_since === null, `the awaited event 0x9ac6 taken once for each popup, no wait left (${ids.take.filter((x) => x === '0x9ac6').length}, ${JSON.stringify(S.lab.await_since)})`);
      } else ok(!rec.ok && /awaits event 0x00009ac6 for more than 2000 ms/.test(rec.error) && ids.set.some((x) => !message(x)), `control: the event read at E143's place stops at the second OK (${short(rec)})`);
    } finally { S.s.close(); }
  }
  return r;
}

export async function lensInfoSession() {
  const { MODEL, ok, open, r } = await tools();
  const [set, key, own] = LENS_KEY[MODEL];
  const S = await open();
  try {
    const steps = S.play.steps;
    const run = (tokens) => { const n = steps.length, rec = S.run(tokens); return { rec, texts: steps.slice(n).flatMap((x) => x.texts ?? []) }; };
    const start = S.run(['wait:1500']);
    let x = run([set, key, 'wait:300']);
    ok(x.rec.ok && ['Lens Info Settings', 'Create Lens Information', String(own)].every((t) => x.texts.includes(t)) && S.lab.markers.length === 0,
      `the button opens Lens Info Settings (${short(x.rec)}; ${JSON.stringify([...new Set(x.texts)])}, marks ${JSON.stringify(S.lab.markers)})`);
    // the name: 1, then End (up to the last row, left round to its end); 20 mm; F2.0; Set, the row below
    const digit = [...tap('down'), 'ok', 'wait:200', ...tap('up', 'up'), 'ok', 'wait:200'];
    x = run(['ok', 'wait:300', 'ok', 'wait:300', 'ok', ...tap('up', 'left'), 'ok', 'wait:300', ...digit, ...digit]);
    ok(x.rec.ok && ['Lens Name', 'Focal Length', '20.0mm', 'F 2.00'].every((t) => x.texts.some((y) => y?.trim() === t)), `Create Lens Information takes the name, 20 mm and F2.0 (${short(x.rec)}; ${JSON.stringify([...new Set(x.texts)].filter((t) => t?.length > 1))})`);
    x = run([...tap('down'), 'ok', 'wait:1500']);
    const listed = x.rec.frame;
    ok(x.rec.ok && ['Data Is Registered', 'Lens Info Settings', String(own + 1)].every((t) => x.texts.includes(t)), `Set registers the lens and lists it as entry ${own + 1} (${short(x.rec)}; ${JSON.stringify(x.texts)})`);
    const at = run([...tap(...Array(own + 1).fill('down')), 'wait:200']).rec.frame, ticked = run(['ok', 'wait:300']).rec;
    ok(ticked.ok && new Set([listed, at, ticked.frame]).size === 3, `OK on entry ${own} ticks it: frames ${listed}, ${at}, ${ticked.frame}`);
    const closed = run(['menu', 'wait:300']).rec;
    ok(closed.ok && closed.gui === start.gui, `MENU goes back to the shooting screen (${closed.gui}, want ${start.gui})`);
    const again = run([key, 'wait:300']).rec;
    ok(again.ok && again.frame === ticked.frame, `the next press shows the same screen, the lens and the tick kept (${short(again)}; frame ${again.frame}, want ${ticked.frame})`);
  } finally { S.s.close(); }
  const C = await open((lab) => { lab.mutant = 'marker-pop'; });
  try {
    const rec = C.run(['wait:1500', set, key]);
    ok(!rec.ok && rec.token === key && /call-site marker finder-style: stack \[\]/.test(rec.error), `control: the mutant marker-pop stops at the opening (${short(rec)})`);
  } finally { C.s.close(); }
  return r;
}

export async function saveSession() {
  const { MODEL, ok, open, r } = await tools();
  const { NVRAM_E143 } = await import('../src/fw/facts.mjs');
  const { fact } = await import('../src/fw/model.mjs');
  const tokens = MODEL === 'E148' ? PIXMAP : WIFI, [mirror, size] = fact('nvram', NVRAM_E143).mirrors.E;
  const S = await open();
  try {
    const before = S.run(tokens.slice(0, -1)), empty = S.lab.sim.read(mirror, size).every((x) => x === 0), n = S.play.steps.length;
    ok(before.ok && S.lab.store_log.dropped_saves.length === 0 && !('settings_dropped' in before), `no save before the last OK (${short(before)})`);
    const rec = S.run(tokens.slice(-1)), end = S.run(['wait:2000']);
    ok(rec.ok && end?.ok && !S.lab.sim.read(mirror, size).every((x) => x === 0) && empty, `the last OK saves the store to its mirror and the session goes on (${short(rec)}; ${short(end)}; the mirror empty before ${empty})`);
    const said = S.lines.filter((l) => /^ok: the camera saved its settings \(store E\), which this run does not keep/.test(l));
    const logged = S.play.steps.slice(n).flatMap((x) => x.camapp ?? []).filter(([k, d]) => k === 'setsave' && /^store E's save .* not kept/.test(d));
    ok(rec.settings_dropped?.join() === 'E' && said.length === 1 && logged.length === 1 && S.s.summary().stand_ins.includes('S-SETSAVE'),
      `the save is said to be lost: the record ${JSON.stringify(rec.settings_dropped)}, the lines ${JSON.stringify(said)}, the log ${JSON.stringify(logged)}`);
  } finally { S.s.close(); }
  const C = await open((lab) => { lab.mutant = 'cflush-kept-only'; });
  try {
    const rec = C.run(tokens);
    ok(!rec.ok && /K-CFLUSH: 0x5004e68a called from/.test(rec.error), `control: the mutant cflush-kept-only stops at the save's cache flush (${short(rec)})`);
  } finally { C.s.close(); }
  return r;
}

export async function menuStops() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const parts = MODEL === 'E148' ? [eventSession, saveSession] : [lensInfoSession, saveSession], out = { checks: 0, bad: [] };
  for (const f of parts) { const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await menuStops();
  console.log(`menu stops of the lab: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
