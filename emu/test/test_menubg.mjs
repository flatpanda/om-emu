// camapp 3's menu entry with the play module on, and the histogram unit's runs per INFO display (docs/hle-gaps/4.3.md
// 4.3.22, 4.3.24; E143):
//   menuBackgroundSession  control camapp 3 as the Player makes it (the play module native), MENU from the shooting
//                 screen. The sequence parts' menu set-up asks the image player for display background 44
//                 (CapImg_ImagePlayer::app_disp_background 0x50b950f1, called at 0x50ca4077 with d0 44), whose handler
//                 sends PLAY its play_rom request (message 0x25f, kind 0, ROM picture 0x301; the store at 0x50404bd0).
//                 PLAY_LOAD's play_rom_main_exec takes command 0, "load ROM image" (0x518bd97f), and the play module
//                 has the image library run the picture through 0x50493824 (called at 0x5048f2c0): the source is a
//                 baseline 800 x 600 4:2:2 JPEG whose every sample is Y 0, Cb 128, Cr 128 (a black picture). The
//                 units' set-up then takes the branch of a job mode below 2 with the record's bit 16 clear (0x50481c21)
//                 and writes +0x168 = 1 (0x50481c23). Since 4.3.24 S-IMGPIPE runs it: the direct program decodes the
//                 picture 1:1 into the job's 3074 buffer 0xb6d6cf00 (pitch 832), the memory program scales it from
//                 there into the through image's bank 0x98d4d800 (900 x 600, pitch 5568), the bank is black in every
//                 row, and the menu opens (0x0b02) with no error.
//   histDisplaySession  control camapp 3 with the play module off: the VSC histogram unit's start (0x501e14a4) runs
//                 while the shooting screen's histogram display is shown (the start's display, and again after three
//                 INFO presses) and not on the two displays between (the level gauge, the image alone).
// Run alone: node emu/test/test_menubg.mjs (exit 1 on a failed check).
const DISP_BACKGROUND = 0x50B950F1, BG_CALL = 0x50CA4077, ROM_MSG_STORE = 0x50404BD0, ROM_EXEC_CMD = 0x518BD97F;
const LIB_CALL = 0x5048F2C0, SETUP_BRANCH = 0x50481C21, SETUP_STOP = 0x50481C23, HIST_START = 0x501E14A4;
const BACKGROUND = 44, ROM_MSG = 0x25F, ROM_PICTURE = 0x301, GUI_MENU = 0x0B02, BG_DECODE = 0xB6D6CF00, BANK = 0x98D4D800;

async function base() {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  return { env, Player, PLAYER_PARSER };
}
// press a key (down, then up), or run a token; the first error ends the inputs
function press(pl, inputs, after = () => {}) {
  const out = [];
  for (const [type, x] of inputs) {
    for (const action of type === 'key' ? ['down', 'up'] : [null]) {
      const seq = pl.submit(type === 'key' ? { type, id: x, action } : { type, token: x });
      pl.tick();
      const r = pl.pop_result(seq), error = r ? r.error ?? null : 'no result after its tick';
      out.push([type === 'key' ? `${x} ${action}` : x, error]);
      after(out.at(-1));
      if (error) return out;
    }
  }
  return out;
}

export async function menuBackgroundSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { env, Player, PLAYER_PARSER } = await base();
  const { disasm } = await import('../src/lab/hle.mjs');
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'off', camapp: 3, out: '<out>', no_wait_on_error: true }, env);
  try {
    ok(pl.camapp_native_tra && pl.camapp_play_native, `control camapp 3 turns the play module on (native_tra ${pl.camapp_native_tra}, play_native ${pl.camapp_play_native})`);
    pl.open_session();
    const lab = pl.session.lab, seen = { bg: [], msg: [], cmd: [], job: [], branch: 0 };
    lab.observe(DISP_BACKGROUND, (l, r) => seen.bg.push([r.d0 & 0xFFFF, disasm(r.mdr >>> 0)]), 'obs-test-disp-background');
    lab.observe(BG_CALL, (l, r) => seen.bg.push(['call', r.d0 & 0xFFFF]), 'obs-test-bg-call');
    lab.observe(ROM_MSG_STORE, (l, r) => seen.msg.push([r.d0 >>> 0, r.d2 >>> 0, r.a2 >>> 0]), 'obs-test-play-rom');
    lab.observe(ROM_EXEC_CMD, (l, r) => { const q = r.a2 >>> 0; seen.cmd.push([l.sim.read(q + 4, 2), l.sim.read(q + 6, 2)].map((b) => b[0] | b[1] << 8)); }, 'obs-test-rom-exec');
    // the library request's source word (+20, read in S-IMGPIPE's kind-10 layout, I) and the bytes there
    lab.observe(LIB_CALL, (l, r) => { const src = l.sim.u32((r.a0 >>> 0) + 20); seen.job.push([src, l.sim.read(src, 1 << 16)]); }, 'obs-test-lib-job');
    lab.observe(SETUP_BRANCH, () => { seen.branch++; }, 'obs-test-setup-branch');
    const res = press(pl, [['key', 'menu']]);
    // the request goes out 1 ms after the menu set-up's call; MENU's step runs on to it only while a DISPLAY command
    // waits for a frame, which the start's phase decides (X; docs/hle-gaps/4.2.md 4.2.11): the menu's opening first
    pl.session.idle_slice(lab.lab_time() + 200e6);
    const err = res.find((x) => x[1]);
    ok(seen.bg.length === 2 && seen.bg[0][0] === 'call' && seen.bg[0][1] === BACKGROUND && seen.bg[1][0] === BACKGROUND,
      `the menu's entry asks for display background 44 from 0x50ca4077 (${JSON.stringify(seen.bg)})`);
    ok(seen.msg.length === 1 && seen.msg[0][0] === ROM_MSG && seen.msg[0][1] === 0 && seen.msg[0][2] === ROM_PICTURE,
      `the image player's play_rom request: message 0x25f, kind 0, ROM picture 0x301 (${JSON.stringify(seen.msg.map((m) => m.map((v) => v.toString(16))))})`);
    ok(seen.cmd.length === 1 && seen.cmd[0][0] === 0 && seen.cmd[0][1] === 0, `PLAY_LOAD's play_rom_main_exec: command 0 (load ROM image), kind 0 (${JSON.stringify(seen.cmd)})`);
    let pic = null;
    if (seen.job.length === 1) {
      const b = seen.job[0][1];
      const eoi = b.findIndex((v, i) => v === 0xFF && b[i + 1] === 0xD9);
      try { pic = decodeJpeg(b.subarray(0, eoi + 2)); } catch (e) { pic = e.message; }
    }
    const black = pic && typeof pic === 'object' && pic.width === 800 && pic.height === 600 && pic.components.length === 3
      && pic.components[0].h === 2 && pic.components[0].v === 1 && pic.components.slice(1).every((c) => c.h === 1 && c.v === 1)
      && pic.components.every((c, k) => c.samples.every((v) => v === (k ? 128 : 0)));
    ok(seen.job.length === 1 && black, `the library's job from 0x5048f2c0: a black 800 x 600 4:2:2 JPEG at its source (${seen.job.length} jobs; ${typeof pic === 'string' ? pic : pic ? `${pic.width} x ${pic.height}` : 'none'})`);
    ok(seen.branch === 1 && !err && lab.state() === GUI_MENU,
      `the units' set-up takes the mode-below-2 branch (${seen.branch}, +0x168 = 1 at 0x${SETUP_STOP.toString(16)}) and the menu opens (${err ? String(err[1]).slice(0, 300) : `GUI 0x${lab.state().toString(16)}`})`);
    // S-IMGPIPE's direct and memory programs (4.3.24): the codec decodes the picture 1:1 into the job's 3074
    // destination (0xb6d6cf00, pitch 832), then the resizer scales it from there into the through image's bank
    // (0x98d4d800, 900 x 600 at a pitch of 5568), which then holds black (Y 0, Cb 128, Cr 128) everywhere
    const { imgpipe, bus } = lab.sim.m.devices, runs = imgpipe.log.slice(-2), [d, mm] = runs;
    const okDirect = d?.direct && d.dst === BG_DECODE && d.pitch === 1664 && d.width === 800 && d.height === 600;
    const okMemory = mm?.memory && mm.src === BG_DECODE && mm.src_pitch === 1664 && mm.dst === BANK && mm.dst_width === 900 && mm.dst_height === 600 && mm.pitch === 5568 * 2;
    let blackRows = 0;
    if (okMemory) for (let y = 0; y < 600; y++) { const r = new Uint8Array(1800); bus.read(BANK + y * 5568 * 2, r); if (r.every((v, i) => v === (i & 1 ? 128 : 0))) blackRows++; }
    ok(runs.length === 2 && okDirect && okMemory && blackRows === 600,
      `the background's two runs: the direct decode 800 x 600 into 0xb6d6cf00 and the memory resize into the bank 900 x 600, black in ${blackRows} of 600 rows (${JSON.stringify(runs.map((x) => ({ direct: x.direct, memory: x.memory, src: x.src, dst: x.dst, w: x.dst_width, h: x.dst_height, pitch: x.pitch })))})`);
  } catch (e) { bad.push(`menu background: ${e.message.slice(0, 600)}`); }
  try { pl.close_session(); } catch { /* the session stopped */ }
  return { checks, bad };
}

export async function histDisplaySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { env, Player, PLAYER_PARSER } = await base();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'off', camapp: 3, play_native: 'off', debug_api: true, out: '<out>', no_wait_on_error: true }, env);
  try {
    pl.open_session();
    const lab = pl.session.lab;
    let starts = 0;
    lab.observe(HIST_START, () => { starts++; }, 'obs-test-hist-start');
    // each display: INFO, then 300 ms to settle, then the starts of the next 500 ms
    const per = [];
    const settle = () => { press(pl, [['token', 'WAIT:300']]); starts = 0; const r = press(pl, [['token', 'WAIT:500']]); per.push(r.find((x) => x[1]) ? -1 : starts); };
    settle();
    for (let i = 0; i < 3; i++) { const r = press(pl, [['key', 'info']]); if (r.find((x) => x[1])) { per.push(-1); break; } settle(); }
    ok(per.length === 4 && per[0] > 0 && per[1] === 0 && per[2] === 0 && per[3] > 0,
      `the histogram unit's starts in 500 ms on the start's display, the level gauge, the image alone and the histogram display again: ${JSON.stringify(per)} (want >0, 0, 0, >0)`);
  } catch (e) { bad.push(`histogram displays: ${e.message.slice(0, 600)}`); }
  try { pl.close_session(); } catch { /* ended */ }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const m = await menuBackgroundSession(), h = await histDisplaySession();
  console.log(`camapp 3's menu background (the play module on): ${m.checks - m.bad.length}/${m.checks}; the histogram unit per INFO display: ${h.checks - h.bad.length}/${h.checks}`);
  [...m.bad, ...h.bad].forEach((x) => console.log('  ', x));
  process.exit(m.bad.length + h.bad.length ? 1 : 0);
}
