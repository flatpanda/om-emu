// The adjust screens' own display (docs/hle-gaps/4.9.md 4.9.11): EVF Adjust (Setup page 3) shows itself in the
// viewfinder and Monitor Adjust on the monitor, whichever the user looks at, and the way out goes back, on the
// process's model: E143, E146 or E147 (control camapp 3, the firmware's own output change) or E148 (control camapp 1,
// S-TRAACK's open of the display the application asks for, camapp.mjs open_output):
//   adjustSession  a session with no kept state. From the monitor: OK on EVF Adjust opens the EVF, and the frame shown
//                 is the EVF's, its title bar over the whole width; MENU goes back to the page, the frame it was, and
//                 OK, OK the same again; the page takes keys after it. The eye brought to the finder on the screen
//                 changes nothing there and keeps the EVF after MENU. From the EVF, OK on Monitor Adjust opens the
//                 monitor and MENU goes back to the EVF's page
//   adjustControls  (E143) output-unfollowed (the change not followed): the EVF open, the frame still the monitor's.
//                 Where the lab answers TRA 588 (E148, and E143 under camapp 1) no-outputoff (S-TRAACK's answer
//                 alone): nothing opens, MENU leaves the screen where it is, and the next key stops the session
//   adjustSession(1)  (E143) the same session under control camapp 1, where S-TRAACK's request opens the panels
//   node emu/test/test_evfadjust.mjs   (OM_EMU_MODEL=E146, E147 or E148 for those; exit 1 on a failure)
import path from 'node:path';

const J = path.resolve(new URL('..', import.meta.url).pathname);
export const ADJUST_BODIES = ['E146', 'E147', 'E148'];
const TO_ROW = ['menu', 'right', 'right', 'down', 'down'];        // Setup page 3, its third row: EVF Adjust
const ADJUST_PANEL = 437, MENU_PANEL = 329;

async function tools() {
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const D = await import('../src/lab/display.mjs');
  const bad = [], r = { checks: 0, bad };
  const ok = (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  let n = 0;
  const open = async ({ mutant = null, camapp = null } = {}) => {
    const s = await openSession({ nvram: 'off', ...(camapp ? { camapp } : {}), out: path.join(J, 'out/test-evfadjust', `${MODEL}-${process.pid}-${n++}`) });
    if (s.failed) throw new Error(`${MODEL}: the session's start: ${s.failed.message}`);
    const play = s.player.session, lab = play.lab, env = s.player.env, onFrame = env.onFrame;
    let shown = null;
    env.onFrame = (w, h, raw, meta) => { shown = [w, h, raw.slice()]; onFrame(w, h, raw, meta); };
    // the tokens in order, up to one that fails, and then where the session is
    const go = (...tokens) => {
      lab.draw_log.length = 0;                                   // (the session keeps the last ones only)
      let rec = null;
      for (const t of tokens) { rec = s.step(t); if (!rec.ok) break; }
      const [w, h, raw] = shown;
      return { ok: rec.ok, error: String(rec.error ?? '').slice(0, 300), device: play.device, looks: play.asked, opened: lab.sim.u32(D.OPENED_WORD) >>> 0,
        panel: lab.panels.at(-1)[1], size: [w, h], sha: rec.frame, wide: widest(w, h, raw, D.ycc_to_rgb), texts: lab.draw_log.filter((d) => d.op === 'text').map((d) => d.text) };
    };
    go(...TO_ROW);
    if (mutant) play.opts.mutant = mutant;                        // from the row on: the start is the default's
    return { s, play, lab, go };
  };
  return { MODEL, size: MODEL_INFO.panels, mask: { tft: D.DEVICE.tft.mask, evf: D.DEVICE.evf.mask }, ok, open, r };
}
// the longest run of the menu's pink in one row of the frame's upper quarter, in pixels: the title bar's line
function widest(w, h, raw, rgb) {
  const words = new Uint32Array(raw.buffer, raw.byteOffset, w * h);
  let best = 0;
  for (let y = 0; y < h / 4; y++) {
    for (let x = 0, from = 0; x <= w; x++) {
      if (x < w && words[y * w + x] === words[y * w + from]) continue;
      if (x - from > best) { const [red, green] = rgb(words[y * w + from] & 0xFFFFFF); if (red > 0x80 && green < 0x90) best = x - from; }
      from = x;
    }
  }
  return best;
}
const show = ({ texts, ...x }) => JSON.stringify(x);

export async function adjustSession(camapp = null) {
  const { size, mask, ok, open, r } = await tools();
  const S = await open({ camapp });
  // the screen `title` on `dev`, a full frame of it; the menu's page on `dev`
  const on = (x, dev, title) => x.ok && x.device === dev && x.opened === mask[dev] && x.panel === ADJUST_PANEL && `${x.size}` === `${size[dev]}` && x.wide >= size[dev][0] - 2 && x.texts.includes(title);
  const page = (x, dev, sha = x.sha) => x.ok && x.device === dev && x.opened === mask[dev] && x.panel === MENU_PANEL && `${x.size}` === `${size[dev]}` && x.sha === sha;
  try {
    const p = S.go('wait:100');
    ok(page(p, 'tft'), `the page on the monitor: ${show(p)}`);
    const a = S.go('ok');
    ok(on(a, 'evf', 'EVF Adjust') && a.looks === 'tft', `OK on EVF Adjust: the screen on the EVF, a full frame: ${show(a)}`);
    const b = S.go('menu', 'wait:100');
    ok(page(b, 'tft', p.sha), `MENU: the page as it was (${p.sha}): ${show(b)}`);
    const c = S.go('ok');
    ok(on(c, 'evf', 'EVF Adjust') && c.sha === a.sha, `OK again: the same screen (${a.sha}): ${show(c)}`);
    const d = S.go('ok', 'wait:100');
    ok(page(d, 'tft', p.sha), `and OK on the screen: the page as it was (${p.sha}): ${show(d)}`);
    // the eye at the finder while the screen holds the EVF
    const e = S.go('ok', 'switch:eye=1');
    ok(e.ok && e.device === 'evf' && e.looks === 'evf' && e.panel === ADJUST_PANEL && e.opened === mask.evf, `the eye at the finder on the screen changes nothing: ${show(e)}`);
    const f = S.go('menu', 'wait:100');
    ok(page(f, 'evf') && f.looks === 'evf', `MENU with the eye at the finder: the page on the EVF: ${show(f)}`);
    // Monitor Adjust from the EVF
    const g = S.go('up', 'wait:100');
    ok(page(g, 'evf') && g.sha !== f.sha, `UP: the row above, on the EVF: ${show(g)}`);
    const h = S.go('ok');
    ok(on(h, 'tft', 'Monitor Adjust') && h.looks === 'evf', `OK on Monitor Adjust: the screen on the monitor, a full frame: ${show(h)}`);
    const i = S.go('menu', 'wait:100');
    ok(page(i, 'evf', g.sha), `MENU: the EVF's page as it was (${g.sha}): ${show(i)}`);
    const k = S.go('switch:eye=0', 'down', 'wait:100');
    ok(page(k, 'tft', p.sha), `the eye away and DOWN: the first page (${p.sha}): ${show(k)}`);
    ok(S.play.outputs_followed === 7, `${S.play.outputs_followed} of the firmware's own output changes followed (7)`);
  } finally { S.s.close(); }
  return r;
}

export async function adjustControls() {
  const { MODEL, size, mask, ok, open, r } = await tools();
  if (MODEL !== 'E148') {                                          // (E148's displays share a VSC channel: the frame shows either)
    const U = await open({ mutant: 'output-unfollowed' });
    try {
      const a = U.go('ok');
      ok(a.ok && a.opened === mask.evf && a.device === 'tft' && `${a.size}` === `${size.tft}`, `control output-unfollowed: the EVF open, the frame the monitor's: ${show(a)}`);
    } finally { U.s.close(); }
  }
  const A = await open({ mutant: 'no-outputoff', ...(MODEL === 'E148' ? {} : { camapp: '1' }) });
  try {
    const a = A.go('ok'), b = A.go('menu'), c = A.go('ok');
    ok(a.ok && a.opened === mask.tft && b.panel === ADJUST_PANEL && !c.ok, `control no-outputoff: nothing opens, MENU stays on the screen, the next key stops: ${show(a)} ${show(b)} ${show(c)}`);
  } finally { A.s.close(); }
  return r;
}

// the body's parts: E143 also under control camapp 1, and the controls on E143 and E148
export async function evfAdjust() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const parts = [() => adjustSession(), ...(MODEL === 'E143' ? [() => adjustSession('1')] : []), ...(['E143', 'E148'].includes(MODEL) ? [adjustControls] : [])];
  const out = { checks: 0, bad: [] };
  for (const f of parts) { const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await evfAdjust();
  console.log(`the adjust screens' own display: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
