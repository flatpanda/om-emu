// The shown frame's time as the player reads it from the VSC (src/lab/display.mjs VscDebug.channel, src/lab/play.mjs
// next_boundary), without firmware: the channel's timing registers written as an open writes them, on the board of
//   E144 (kind 2, two timing banks on channel 0): the TFT's 495 lines at 33703 ns, then the EVF's 825 at 20221 ns (X,
//        the lab's E144 runs), then the TFT's again. In each bank the published line time is the bank's and the
//        session's next boundary is the time RUN_TO_FRAME stops at. The control reads the SYNC2 bank's line time for
//        the EVF, as channel() did until 2026-12-24: 11.1 ms late
//   E143 and E118 (one bank): the same, and a value in the EVF bank's word is not read
// and what the session reads from a composite's ASSUMED word (display.mjs restsOnA15): bit 0 is A15 on E143, counted
// and shown; on E118 it is IMG1 at an assumed level (57: IMG1 and the three OSD planes, X, its live view) and on
// neither E118 nor E144 is a frame counted, listed or shown as resting on A15
// The model is fixed when src/ is imported, so the cases run in a child per board.
//   node emu/test/test_shownframe.mjs          (a child: OM_EMU_MODEL=E144 node emu/test/test_shownframe.mjs --child)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;
const BOARDS = ['E144', 'E143', 'E118'];

export function shownFrameUnits() {
  const out = { checks: 0, bad: [] };
  for (const model of BOARDS) {
    const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: model }, encoding: 'utf8' });
    const last = r.stdout.trim().split('\n').pop() ?? '';
    let res = null;
    try { res = JSON.parse(last); } catch { /* reported below */ }
    if (r.status === 0 && Number.isInteger(res?.checks)) { out.checks += res.checks; out.bad.push(...res.bad.map((b) => `${model}: ${b}`)); } else {
      out.checks += 1; out.bad.push(`the ${model} child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`);
    }
  }
  return out;
}

async function child() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const D = await import('../src/lab/display.mjs');
  const { PlaySession } = await import('../src/lab/play.mjs');
  const GEN2 = BOARD.vsc.kind === 2, ADVANCE = 1, RUN_TO_FRAME = 2;
  // the sessions' boundary: PlaySession.next_boundary on a lab that has the VSC's debug view alone
  const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc;
  const vsc = Object.assign(Object.create(D.VscDebug.prototype), { sim: { read: (a, n) => m.dbgRead(a, n), u32: (a) => new DataView(Uint8Array.from(m.dbgRead(a, 4)).buffer).getUint32(0, true) } });
  const boundary = (device, view = vsc) => PlaySession.prototype.next_boundary.call({ device, lab: { vsc: view } });
  // the register tables, which the model reads from the firmware image (as test_vsc_rebase.mjs)
  v.chanValid = new Uint8Array(V.REG_WORDS).fill(1); v.outValid = new Uint8Array(V.REG_WORDS); v.chanRegs = [];
  const bell = (cmd, c, arg = 0) => { v.dset(V.D.ARG0, arg); v.dset(V.D.ARG1, 0); v.doorbell(0, cmd | c << 8, 4, false); return v.dget(V.D.LAST_RESULT); };
  const shown = (device, off, lines, ns) => {
    const c = D.DEVICE[device].channel, tag = `${device}, ${lines} lines of ${ns} ns`;
    v.write(V.CHAN_STRIDE * c + off, lines, 4, false);
    for (let frame = 0; frame < 2; frame++) {
      bell(ADVANCE, c, 3000000);
      const ch = vsc.channel(c), nb = boundary(device), late = boundary(device, { channel: (n) => ({ ...vsc.channel(n), line_ns: v.dget(V.chanDbg(n, V.CH.LINE_NS)) }) });
      ok(ch.running === 1 && ch.length === lines && ch.line_ns === ns, `${tag}: published ${JSON.stringify([ch.running, ch.length, ch.line_ns])}`);
      const r = bell(RUN_TO_FRAME, c), t = v.clock.t;
      ok(r === 0 && nb === t, `${tag}: the next boundary ${nb}, the frame's end ${t} (result ${r})`);
      if (GEN2 && device === 'evf') ok(late - t === lines * (v.dget(V.chanDbg(c, V.CH.LINE_NS)) - ns) && late > t, `${tag}, the control with the SYNC2 bank's line time: ${late} is not late of ${t}`);
    }
  };
  for (const device of ['tft', 'evf']) {
    const c = D.DEVICE[device].channel;
    v.dset(V.chanDbg(c, V.CH.LINE_NS), 33703);
    v.dset(V.chanDbg(c, V.CH.LINE_NS_EVF), 20221);
  }
  ok(boundary('tft') === null, `a channel that does not run has a boundary: ${boundary('tft')}`);
  shown('tft', V.R.SYNC2, 495, 33703);
  if (GEN2) { shown('evf', V.R.SYNC8, 825, 20221); shown('tft', V.R.SYNC2, 495, 33703); }
  const a15 = (assumed) => {
    const s = Object.assign(Object.create(PlaySession.prototype), { device: 'tft', opts: {}, a15_mode: 'auto', a15_frames: 0, a15_last: null, to_boundary() {}, output_off: () => false, scene_frame() {},
      a15_apply: () => ({ verdict: 'closed', pairs: 1 }), lab: { assumptions_in_use: new Set(), compose: () => ({ header: { width: 1, height: 1, assumed }, planes: {}, errors: [], status: 'NONE', words: [0] }) } });
    s.frame('boundary');
    const st = s.a15_status();
    return JSON.stringify([s.a15_frames, [...s.lab.assumptions_in_use], st.assumed, st.text !== null]);
  };
  const none = JSON.stringify([0, [], false, false]), counted = JSON.stringify([1, ['A15'], true, true]);
  for (const [word, want] of [[57, BOARD.vsc.kind === 1 ? counted : none], [1, BOARD.vsc.kind === 1 ? counted : none], [56, none], [undefined, none]]) {
    ok(a15(word) === want, `a composite's ASSUMED word ${word}: A15 ${a15(word)}, not ${want}`);
  }
  return { checks, bad, model: MODEL };
}

if (process.argv.includes('--child')) {
  try { console.log(JSON.stringify(await child())); } catch (e) { console.log(e.stack); process.exit(1); }
} else if (process.argv[1] === SELF) {
  const u = shownFrameUnits();
  console.log(`the shown frame: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
