// The monitor's normal position at the start (src/lab/play.mjs MONITOR_NORMAL, A-MONPINS-2, MODE_LV_STATE, H-LVSTATE;
// docs/hle-gaps/4.7.md 4.7.24, flatpanda/om-emu issue 14), on the process's model: E143, E146 or E147 (OM_EMU_MODEL):
//   monitorPosUnits    (no session) the idle image holds UI_IN's three monitor switches 0x2403, 0x2402, 0x2401 at
//                      1, 1, 0 on the three bodies (each switch at the body's own place in its tables), and the
//                      default's 452 is MODE_LV_STATE's id on the body; on E143 the firmware's own facts the choice
//                      rests on: the default table's 0 for 452 (no mode-dependent default, no region override), the
//                      getOutputDisplay branch -12's read of 452 and its LEGACY_SCP, the Shooting module's raw map
//   monitorPosSession  a play session's start and three lefts of the multi-selector (E147: of the arrows)
//                      on the default: the Shooting module's monitor word 0 (not the selfie position 4), MODE_LV_STATE
//                      1, A-MONPINS-2 and H-LVSTATE listed and A-MONPINS-1 not, getOutputDisplay TFT (2), the AF
//                      target left of the panel's centre. Controls: the mutant monpins-selfie (the start before
//                      2026-12-13: word 4, A-MONPINS-1 listed, the AF target right of the centre after the same
//                      lefts) and lvstate-default (the normal position with MODE_LV_STATE's default 0:
//                      getOutputDisplay LEGACY_SCP, 3, and no H-LVSTATE)
//   node emu/test/test_monitorpos.mjs [units|session]
// The Shooting module's monitor word on each body (play.mjs MONITOR_POSITION through the port: E143 0x6035e87c, E146
// 0x6035d55c, E147 0x60366eb8, 4.7.21) and the control that moves the AF target left (E147: the arrows; three
// js_left there left the shooting screen as it was, X, not looked into)
const BODIES = { E143: { left: 'js_left' }, E146: { left: 'js_left' }, E147: { left: 'left' } };
const GETOUTPUT = 0x5104FD44, LEGACY_SCP = 3, TFT = 2;
const PANEL_CENTRE = 450;

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function monitorPosUnits() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const P = await import('../src/lab/play.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const image = loadImage();
  P.apply_uiin_layout(image);
  const { groups } = P.uiin_layout(image), imgs = P.idle_images();
  const levels = P.MONITOR_CODES.map((code) => {
    const g = groups.findIndex((x) => x.entries.some((e) => e[2] === code)), e = groups[g]?.entries.find((x) => x[2] === code);
    return e ? (imgs[g][e[0]] >> e[1]) & 1 : null;
  });
  ok(P.monitorNormalStart() && JSON.stringify(levels) === JSON.stringify(P.MONITOR_NORMAL) && JSON.stringify(P.MONITOR_NORMAL) === '[1,1,0]',
    `${MODEL}: the idle image's 0x2403, 0x2402, 0x2401: ${JSON.stringify(levels)}`);
  // control: the old start's levels through the same writer give the selfie triple back
  const sel = P.idle_images();
  P.monitor_levels(sel, [0, 1, 0]);
  const selLevels = P.MONITOR_CODES.map((code) => {
    const g = groups.findIndex((x) => x.entries.some((e) => e[2] === code)), e = groups[g].entries.find((x) => x[2] === code);
    return (sel[g][e[0]] >> e[1]) & 1;
  });
  ok(JSON.stringify(selLevels) === '[0,1,0]', `${MODEL}: control: monitor_levels(0, 1, 0) gives ${JSON.stringify(selLevels)}`);
  const { settingNames } = await import('../host/setnames.mjs');
  const name = settingNames(MODEL).name(P.MODE_LV_STATE);
  ok(P.MODE_LV_STATE === 452 && name === 'MODE_LV_STATE', `${MODEL}: the body's setting ${P.MODE_LV_STATE} is ${name}`);
  if (MODEL !== 'E143') return t;
  // E143's facts (D): the default table's 452 (0x605f9200 + 4 x 452), the mode-dependent defaults 0x605e9198 (rows of
  // 12 bytes {u16 a, u16 b, u32 *list, u16 n} up to a = 0, entries {u16 id, u32 value}) without 452
  const v = imageView(image, IMAGE_BASE, MODEL);
  ok(v.u32(0x605F9200 + 4 * 452) === 0, `E143: the default table's 452: ${v.u32(0x605F9200 + 4 * 452)}`);
  let rows = 0, has = false;
  for (let a = 0x605E9198; v.u16(a) !== 0 && rows < 64; a += 12, rows++) for (let i = 0; i < v.u16(a + 8); i++) if (v.u16(v.u32(a + 4) + 8 * i) === 452) has = true;
  ok(rows === 16 && !has, `E143: the mode-dependent defaults: ${rows} rows, 452 ${has ? 'in' : 'not in'} them`);
  // getOutputDisplay's branch -12: `mov 452,d0` (2c c4 01) at 0x5104ff6f, then `mov 3,d3` (8f 03) at 0x5104ff86
  const at = (a) => runtime(a);
  ok(v.u8(at(0x5104FF6F)) === 0x2C && v.u8(at(0x5104FF70)) === 0xC4 && v.u8(at(0x5104FF71)) === 0x01 && v.u8(at(0x5104FF86)) === 0x8F && v.u8(at(0x5104FF87)) === LEGACY_SCP,
    'E143: getOutputDisplay -12 reads 452 and answers LEGACY_SCP');
  // the Shooting module's raw map 0x50ab3d03: raw 6 -> 3, 7 -> 4, 3 -> 5, 1 -> 6 (`cmp n,d0` a0 0n ... `mov m,d3` 8f 0m)
  const cmps = [0x50AB3D0F, 0x50AB3D13, 0x50AB3D17, 0x50AB3D1B, 0x50AB3D1F].map((a) => v.u8(at(a) + 1));
  const movs = [0x50AB3D25, 0x50AB3D29, 0x50AB3D2D, 0x50AB3D31].map((a) => v.u8(at(a) + 1));
  ok(JSON.stringify(cmps) === '[2,6,7,3,1]' && JSON.stringify(movs) === '[3,4,5,6]', `E143: the Shooting module's raw map ${JSON.stringify(cmps)} -> ${JSON.stringify(movs)}`);
  return t;
}

// a session's start and three lefts on the process's model
async function startAndLefts(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const run = (token) => {
    for (const step of stepInputs(parseToken(token))) {
      const inp = step.type === 'wait' ? { type: 'token', token: `WAIT:${step.ms}` } : step;
      const seq = pl.submit(inp); pl.tick();
      const res = pl.pop_result(seq);
      if (res?.error) throw new Error(`${token}: ${JSON.stringify(inp)}: ${res.error}`);
    }
  };
  run('wait:2000');
  const r = { word: s.monitor_position(), lv: lab.get(452), used: pl.stand_ins_in_use() };
  for (let i = 0; i < 3; i++) run(BODIES[MODEL].left);
  // the AF target: the green box of the AF area's direct screen on the TFT's frame, whose words are Cr << 16 | Cb << 8
  // | Y (X: the box 0x152b95, BT.601's green; the background 0x80800b)
  const [w, h, words] = s.frame('boundary', false);
  let x0 = w, x1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = words[y * w + x], Cr = (c >> 16) & 255, Cb = (c >> 8) & 255, Y = c & 255;
    if (Cr < 64 && Cb < 80 && Y > 100) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  }
  r.af = x1 >= 0 ? (x0 + x1) / 2 : null;
  r.gui = pl.status_doc?.gui_name ?? null;
  r.output = lab.call(A(GETOUTPUT), null, null, null, 2000000).d0 >>> 0;
  pl.close_session();
  return r;
}

export async function monitorPosSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const n = await startAndLefts(null), s = await startAndLefts('monpins-selfie'), d = await startAndLefts('lvstate-default');
  const has = (r, x) => r.used.includes(x);
  ok(n.word === 0 && n.lv === 1 && has(n, 'A-MONPINS-2') && has(n, 'H-LVSTATE') && !has(n, 'A-MONPINS-1') && n.output === TFT,
    `${MODEL}: the default start: word ${n.word}, MODE_LV_STATE ${n.lv}, getOutputDisplay ${n.output}, ${n.used.filter((x) => /MONPINS|LVSTATE/.test(x)).join(' ')}`);
  ok(n.af !== null && n.af < PANEL_CENTRE, `${MODEL}: three lefts move the AF target left: its centre at x ${n.af} (${n.gui})`);
  ok(s.word === 4 && s.lv === 0 && has(s, 'A-MONPINS-1') && !has(s, 'A-MONPINS-2') && !has(s, 'H-LVSTATE') && s.af !== null && s.af > PANEL_CENTRE,
    `${MODEL}: control monpins-selfie: word ${s.word}, MODE_LV_STATE ${s.lv}, the AF target at x ${s.af} after three lefts, ${s.used.filter((x) => /MONPINS|LVSTATE/.test(x)).join(' ')}`);
  ok(d.word === 0 && d.lv === 0 && has(d, 'A-MONPINS-2') && !has(d, 'H-LVSTATE') && d.output === LEGACY_SCP,
    `${MODEL}: control lvstate-default: word ${d.word}, MODE_LV_STATE ${d.lv}, getOutputDisplay ${d.output} (LEGACY_SCP ${LEGACY_SCP})`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  let failed = 0;
  for (const [name, fn] of [['units', monitorPosUnits], ['session', monitorPosSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the monitor's normal position, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
