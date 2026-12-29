// CPU 1 natively (--cpu1 auto, the default on E143 since 2026-12-02 and on E146 and E147 since 2026-12-23, or native;
// src/lab/cpu1.mjs, src/core/cores.mjs; docs/hle-gaps/4.6.md 4.6.16, 4.6.17, 4.6.27), E143 and, with OM_EMU_MODEL, E146
// and E147 (the addresses below are E143's; what a body's build reads instead is in BODY):
//   cores1Units  (no firmware) a machine with the cores option's more: [3, 1]: each core reads its own core number at
//                0x8050 and reads its own local RAM back at 0x50000000; core 0's quantum gives cores 2, 3 and 1 a turn
//                each; a doorbell on bank 1 raises core 1's request and none of the others'; with more: [1] alone the
//                machine has cores 0, 2 and 1
//   cpu1Session  a --cpu1 stand-in session has no core 1 (cores 2 and 3); in a default session (--cpu1 auto, native on
//                E143 with CPU 2 native since 2026-12-02, docs/hle-gaps/4.6.md 4.6.17) core 1 runs CPU 1 from its entry 0x50008b7c through
//                its kernel (K-BOOTSYNC1, K-STARTBITS) to its idle loop's halt 0x50038b09, the record of its boot as
//                read, its 97 static tasks created; segment 8's step runs on it through CREQ from CPU 0 (H-CPU1SEG8:
//                the doorbell bank 1 +0x808 bit 8, CPUCALL_CPU1 in task context; its six constructors, A-DBGSUP's
//                window closed after it, stage 8's bit set; then H-SEG910's steps 9 and 10 on CPU 0); the tasks of
//                CPU1_STARTS start through OlyTaSt from
//                CPU 0 (cpu_conn kind 9: bank 1 +0x808 bit 1, CPU 1's CPUCONN proxy for CPU 0, the result on bank 0
//                +0x808 = 2) and each waits (SYS_CA53_PWR_MNG after its init on CPU 0, which leaves the A53's
//                domain off, A-CA53PWR); the AV middleware init runs on
//                CPU 0 and its 25 tasks wait on cores 0, 1 and 2, IRQs 303-306 at level 5 on bank 1 (H-CPU1AVM); the shooting screen with the live
//                scene, S1 down and S1 up give the --cpu1 stand-in session's frames; core 1 takes its interrupts and halts
//                between them (cores 2, 3 and 1); --cpu1 native with --cpu3 stand-in gives cores 2 and 1 and the same
//                frames; with --cpu2 stand-in auto gives no core 1; --cpu1 native without native CPU 2 is refused;
//                4.6.18: the 31 on-demand AV tasks (AV_ON_DEMAND) dormant after the shoot, each start site loading its
//                id word, the codec IRQs' callback words 0, every core's ISC node record empty (FILEISCAM's blocker,
//                its init's call site as read);
//                4.6.19: DBG_MESSAGE_CPU1 started in CPU1_STARTS' order (USTART3's 3_r) and DBG_OUT on CPU 0
//                (H-CPU1TASKS), both waiting; no line through the shoot; in a fresh session 2 s after the open, a print
//                in CPU 1's task context (the firmware's 0x50002d55 run by CPUCALL_CPU1 through CREQ from the test)
//                reaches the lab's prints once, as printed, through CPU 1's buffer, DBG_MESSAGE_CPU1, CPU 0's buffer
//                and DBG_OUT
//                On E146 and E147 the same but for FACE_BEAUTY, which their blocks do not start (H-CPU1TASKS leaves it
//                out and says so), and the ids, one less each past it; and the negative control there: AVM_SCA's
//                immediate id changed to E143's 0x103f in the block, which the session's open refuses by name. The
//                option checks at the end are E143's alone
//   taskStartUnits (the blocks of E143, E146 and E147) src/fw/facts.mjs taskStarts: each row of CPU 1's starts once, by
//                its name, the AV init's 25 in its order one after the other with AVM_SCA's id (0x103f; 0x103e on E146
//                and E147), FACE_BEAUTY's start on E143 alone; the controls on a copy: a changed immediate and a changed
//                name read as changed, a start whose mark goes to another function refused
//   [OM_EMU_MODEL=E146|E147] node emu/test/test_cpu1.mjs [--units | --starts]
import { fileURLToPath } from 'node:url';
import { notRun } from './testrun.mjs';

const MOV_ID = [0x30, 0x50, 0x80], ST = (a) => [0xFC, 0x81, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];
const LD = (a) => [0xFC, 0xA4, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];   // mov (abs32),d0
const IMM = (v) => [0xFC, 0xCC, v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
export async function cores1Units() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more: [3, 1], quantum: 1000 } });
  const P0 = 0xA3000000, OUT = 0xA3000800, P = { 2: 0xA3000100, 3: 0xA3000180, 1: 0xA3000300 };
  // core 0: its number to OUT, then a loop; cores 2, 3 and 1: theirs to OUT + 4 * n and into their local RAM, then a
  // loop that reads it back from there to OUT + 16 + 4 * n
  m.dbgWrite(P0, Uint8Array.from([...MOV_ID, ...ST(OUT), 0x44, 0xCA, 0xFF]));
  for (const n of [2, 3, 1]) m.dbgWrite(P[n], Uint8Array.from([...MOV_ID, ...ST(OUT + 4 * n), ...ST(0x50002000), ...LD(0x50002000), ...ST(OUT + 16 + 4 * n), 0xCA, 0xF4]));
  m.dbgWrite(OUT, new Uint8Array(32).fill(0xEE));
  const regs = m.getRegs(); regs[9] = P0; regs[10] = 0; regs[15] = 0; m.setRegs(regs);
  m.cores.start(P[2], 0); m.cores.start(P[3], 0, {}, 3); m.cores.start(P[1], 0, {}, 1);
  m.cores.interleave = true;
  m.cont({ budget: 10000 }); m.halt();
  const out = m.dbgRead(OUT, 32), u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  ok(u32(out, 0) === 0 && u32(out, 4) === 1 && u32(out, 8) === 2 && u32(out, 12) === 3, `the core numbers: ${[0, 4, 8, 12].map((o) => u32(out, o))}`);
  ok([1, 2, 3].every((n) => u32(out, 16 + 4 * n) === n), `each core's local RAM is its own: cores 1, 2 and 3 read back ${[1, 2, 3].map((n) => u32(out, 16 + 4 * n))}`);
  const s1 = m.cores.state(1), s2 = m.cores.state(), s3 = m.cores.state(3);
  ok(m.cores.others.join() === '2,3,1' && s1.turns >= 9 && s1.turns === s2.turns && s1.turns === s3.turns && s1.insns >= 9000 && !s1.parked,
    `a turn each per quantum: cores ${m.cores.others}, turns ${s2.turns} / ${s3.turns} / ${s1.turns}, core 1 ${s1.insns} instructions`);
  // bank 1 (0x99300000): a doorbell bit from core 0's code raises core 1's request alone
  const P0b = 0xA3000200;
  m.dbgWrite(P0b, Uint8Array.from([...IMM(8), ...ST(0x99300808), ...IMM(4), ...ST(0x99300510), 0x44, 0xCA, 0xFF]));
  const r1 = m.getRegs(); r1[9] = P0b; m.setRegs(r1);
  for (let k = 0; k < 4; k++) m.step();
  ok(m.cores.state(1).irqReq === true && m.cores.state().irqReq === false && m.cores.state(3).irqReq === false && m.devices.intc.presentedMask === 0,
    `bank 1's doorbell raises core 1's request alone (core 1 ${m.cores.state(1).irqReq}, core 2 ${m.cores.state().irqReq}, core 3 ${m.cores.state(3).irqReq})`);
  const m1 = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more: [1], quantum: 1000 } });
  let err = null;
  try { m1.cores.state(3); } catch (e) { err = e.message; }
  ok(m1.cores.others.join() === '2,1' && err !== null && /no core 3/.test(err), `more: [1] alone: cores ${m1.cores.others}, core 3 refused (${err})`);
  return { checks, bad };
}

// what the three builds differ in (X, each in its default session's boot record; the constructors and sites D too): the
// idle loop's halt and the boot's instructions, segment 8's constructors, A-DBGSUP's reads and writes in steps 8 and 9
// and in step 10, the AV init, the static tasks, the tasks not started, DBG_MESSAGE_CPU1's and DBG_OUT's ids, the first
// AVMDL_THREAD's and MASTER_0's
const BODY = {
  E143: { idle: '0x50038b09', insns: 61863, ctors: ['0x516798e9', '0x5167cae9', '0x5167d517', '0x516c11fb', '0x517114ce', '0x51760ef1'], step: [48, 56], step10: [22, 74],
    av: '0x50527bcf', tasks: 97, absent: [], dbgMsg: 0x9023, dbgOut: 0x8095, avmdl: 0x102a, master: 0x1051 },
  E146: { idle: '0x50038f3a', insns: 61541, ctors: ['0x516838e9', '0x51686ae9', '0x51687517', '0x516cb1fb', '0x5171b4ce', '0x5176aef1'], step: [160, 168], step10: [46, 98],
    av: '0x50504a5e', tasks: 96, absent: ['FACE_BEAUTY'], dbgMsg: 0x9022, dbgOut: 0x8098, avmdl: 0x1029, master: 0x1050 },
  E147: { idle: '0x50038eb8', insns: 61541, ctors: ['0x5168d8e9', '0x51690ae9', '0x51691517', '0x516d532c', '0x517256c8', '0x51775161'], step: [160, 168], step10: [46, 98],
    av: '0x50513b30', tasks: 96, absent: ['FACE_BEAUTY'], dbgMsg: 0x9022, dbgOut: 0x8095, avmdl: 0x1029, master: 0x1050 },
};
// the boot's record on core 1 (cpu1.mjs note), in order, through H-CPU1SEG8 and A-DBGSUP, then H-SEG910's two steps on CPU 0
const bootLog = ({ idle, insns, ctors, step: [r, w], step10: [r10, w10] }) => ['stand-in H-CPU1RELEASE: (0x97f006fc) = 0x77777777', 'skip H-CPU1CACHE: (0x98100408) = 16', 'skip K-BOOTSYNC1: 0x50015a61',
  'stand-in K-STARTBITS: (u16)0x97f00000 0x0 -> 0xd', 'start BOOT_CPU1', 'start CPUCONN1', 'start CPUCALL1', 'start CONTEST_CPU1', 'uart "1!"',
  `boot idle at ${idle} after ${insns} instructions`,
  `stand-in H-CPU1SEG8: segment 8's step on CPU 1: its 6 constructors (${ctors.join(', ')}), the stage word 0x0000007f -> 0x000000ff`,
  `stand-in A-DBGSUP: ${r} reads and ${w} writes of the block 0x99700000 by core 1`,
  `stand-in H-SEG910: segment 9's step on CPU 0: the stage word 0x000000ff -> 0x000001ff; A-DBGSUP: ${r} reads and ${w} writes of the block 0x99700000 by CPU 0`,
  `stand-in H-SEG910: segment 10's step on CPU 0: the stage word 0x000001ff -> 0x000003ff; A-DBGSUP: ${r10} reads and ${w10} writes of the block 0x99700000 by CPU 0`];

// AVM_SCA's start in the block's AV init (`mov imm16,d0`): the immediate's offset
const scaImm = (starts) => starts.find((x) => x.name === 'AVM_SCA').site - 0x50000000 + 1;
export async function taskStartUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs'), path = await import('node:path');
  const { taskStarts } = await import('../src/fw/facts.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const NAMES = ['SYS_WDT1', 'DSP0', 'DSP1', 'DSP2', 'FCS_IMG_2NDCPU_MAIN', 'FCS_IP_2', 'FCS_IP_2NDCPU_SUB', 'FCS_IP_RANGING_SUB', 'DBG_MESS1', 'C3D_EXE', 'C3D_UPDATE', 'TSK_CA53PWR_MNGR'];
  const BACD = ['VDE', 'VDE_A', 'VEN', 'VEN_A'].flatMap((k) => [0, 1, 2, 3].map((n) => `AVPI_${k}_BACD_TASK${n}`));
  const AV = ['AVM0', 'AVM2', 'AVM_CPUSW', 'AVM_MEDIAPATH_1', 'AVM_MEDIAPATH_2', 'AVM_FILE', 'AVM_FILE_CPUSW', 'AVM_SCA', ...BACD, 'AVM_MP4'];
  const TA_ST = 0x5002C546, h = (v) => (v >>> 0).toString(16);
  for (const m of ['E143', 'E146', 'E147']) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`CPU 1's boot starts on ${m}`, 'its main block is not unpacked'); continue; }
    const at = (v) => (m === 'E143' ? v : PORTS[m][v] ?? v), img = new Uint8Array(fs.readFileSync(file)), r = taskStarts(img, at(TA_ST));
    const of = (n) => r.filter((x) => x.name === n);
    ok(NAMES.every((n) => of(n).length === 1), `${m}: CPU 1's boot starts by name ${NAMES.map((n) => `${n} ${of(n).map((x) => h(x.site))}`)}`);
    ok(of('DSP0')[0]?.site === at(0x501E917A) && of('DSP0')[0].word === at(0x60043476), `${m}: DSP0's start ${JSON.stringify(of('DSP0'))}`);
    const fb = of('TSK_FACE_BEAUTY');
    ok(m === 'E143' ? fb.length === 1 && fb[0].site === 0x501E96C9 && fb[0].word === 0x600433D2 : fb.length === 0 && PORTS[m][0x501E96C9] === null && PORTS[m][0x600433D2] === null,
      `${m}: FACE_BEAUTY's start ${JSON.stringify(fb)}, its place ${PORTS[m]?.[0x501E96C9]}`);
    const init = Number(BODY[m].av), k = r.findIndex((x) => x.site >= init), av = r.slice(k, k + 25);
    ok(av.map((x) => x.name).join() === AV.join() && av.every((x, i) => i === 0 || x.site === av[i - 1].next) && r[k + 25]?.site !== av[24].next && av[0].site < init + 0x80,
      `${m}: the AV init's starts ${av.map((x) => x.name)}`);
    ok(of('AVM_SCA').length === 1 && of('AVM_SCA')[0].word === null && of('AVM_SCA')[0].id === (m === 'E143' ? 0x103f : 0x103e), `${m}: AVM_SCA's id ${JSON.stringify(of('AVM_SCA'))}`);
    if (m !== 'E143') continue;
    // the controls, on a copy: the immediate, the name's first letter, and the mark's callee of DSP0's start
    const c = img.slice(), o = of('DSP0')[0].site - 0x50000000, name = img[o + 16] | img[o + 17] << 8 | img[o + 18] << 16 | img[o + 19] << 24;
    c[scaImm(r)] ^= 1; c[(name >>> 0) - MODELS.E143.image_base] = 0x58;
    const r2 = taskStarts(c, TA_ST);
    ok(r2.find((x) => x.name === 'AVM_SCA')?.id === 0x103e && !r2.some((x) => x.name === 'DSP0') && r2.some((x) => x.name === 'XSP0'), 'control: a changed immediate and a changed name read as changed');
    c[o + 21] ^= 1;
    let threw = null;
    try { taskStarts(c, TA_ST); } catch (e) { threw = e.message; }
    ok(threw !== null && /2 functions/.test(threw), `control: a start whose mark goes to another function is refused (${threw})`);
  }
  return { checks, bad };
}
// S-AFOSD's AF frame, 60 x 60 about the target, left out of the frame at S1: the session with the stand-in TAKE keeps it
// to S1's end; with the native TAKE the firmware's AF module uploads its own, 14 x 16, and takes it off about 0.5 s
// after S1 (X; docs/hle-gaps/4.4.md 4.4.19). So the hash at S1 says nothing of the AF frame: `af` does
export const AF_BOX = [422, 272, 481, 331];
// the live scene on the shooting screen, 600 ms, S1 down and 600 ms (the AF frame), S1 up and 600 ms. Under control
// camapp 3 (E143's default since 2026-12-03) the GUI's histogram takes the live scene's bins 117 to 150 ms after it
// (X, 2026-12-03: its first OSD_DRAW_CPU2 reply then), so a frame at 100 ms, which the idle slices' end puts anywhere
// in that span with the cores' instructions on machine time, is before or after it by the session's cores; and
// on E143 the GUI takes an element at the screen's bottom left (x 2..51, y 499..529) off between 257 and 390 ms after
// it in the --cpu1 stand-in session, 374 and 490 ms in the native one, both then on one picture (X); 600 ms is past
// both. The scene comes past the start's date prompt (the shooting screen, panel 10, in 50 ms slices, at most
// 1 s): since H-AUDSTART runs before the lens's start (docs/hle-gaps/4.1.md 4.1.37, 4.1.42) the prompt's end (the
// lens's state event) falls inside the start's step or after it by the session's cores (X: the --cpu3 stand-in
// session's start ended on panel 10 at 3374.88 ms, the --cpu1 stand-in session's on the prompt at 3372.56), and the
// frames after a scene given on the prompt differ from those after one given on panel 10. It comes at one lab time in
// every session, SCENE_AT: a still scene's noise too was drawn from the count of its rendered frames until 2026-12-24,
// and E146's start ends at 3474 ms with core 1 and at 3539 ms without, so a scene given at the start's end was
// rendered 3 times by the first frame here in one and twice in the other, the same picture but for its noise (X)
const SCENE_AT = 4000e6;
// sha: the hash of a frame's words; first: called after the first frame. {frames: the three hashes, af: the AF frame, as
// the pixels inside AF_BOX that differ between 200 ms after S1 went down and the last frame, S1 up: their number and
// their bounding box, and the colour most of them had}. test_cpu3.mjs takes its frames with it too
export function shoot(pl, sha, first = () => {}) {
  const s = pl.session, lab = s.lab, [bx0, by0, bx1, by1] = AF_BOX;
  let seq = 1;
  const input = (inp) => { const q = seq++; pl.apply({ ...inp, t_wall: pl.wall(), seq: q }); return pl.box.pop(q); };
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.frame(); } };
  const raw = () => { const [width, , w] = s.frame(); return { width, p: Uint32Array.from(w) }; };
  const past = lab.lab_time() + 1000e6;
  while (lab.panels.at(-1)?.[1] !== 10 && lab.lab_time() < past) { s.idle_slice(Math.min(past, lab.lab_time() + 50e6)); s.frame(); }
  if (lab.panels.at(-1)?.[1] !== 10) throw new Error('the start\'s date prompt did not give way to the shooting screen within 1 s');
  if (lab.lab_time() > SCENE_AT) throw new Error(`the start took to ${lab.lab_time() / 1e6} ms, past the scene's time`);
  while (lab.lab_time() < SCENE_AT) s.idle_slice(Math.min(SCENE_AT, lab.lab_time() + 50e6));
  input({ type: 'scene', change: { liveview: true } });
  idle(600);
  const f0 = sha(raw().p);
  first();
  input({ type: 'key', id: 's1', action: 'down' });
  idle(200);
  const s1 = raw();
  idle(400);
  const { width, p } = raw();
  for (let y = by0; y <= by1; y++) p.fill(0, y * width + bx0, y * width + bx1 + 1);
  const f1 = sha(p);
  input({ type: 'key', id: 's1', action: 'up' });
  idle(600);
  const end = raw(), af = { n: 0, box: null, colour: null }, count = new Map();
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      if (s1.p[y * width + x] === end.p[y * width + x]) continue;
      const [x0, y0, x1, y1] = af.box ?? [x, y, x, y];
      const v = s1.p[y * width + x];
      count.set(v, (count.get(v) ?? 0) + 1);
      af.n++; af.box = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  }
  af.colour = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { frames: [f0, f1, sha(end.p)], af };
}

export async function cpu1Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { CPU1_STAND_INS, CPU1_STARTS, KCB1, AVM_TASKS, AVM_IRQS, AVM_IRQ_CALLBACKS, AV_ON_DEMAND, ISC_NODE_RECORDS, ISC_NODE_SIZE, ISC_INIT, ISC_INIT_SITE,
    DBG_OUT_START } = await import('../src/lab/cpu1.mjs');
  const { NativeKernel } = await import('../src/lab/kernel.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { taskStarts } = await import('../src/fw/facts.mjs');
  const { bootFacts } = await import('../src/lab/menu.mjs');
  const B = BODY[MODEL], BOOT_LOG = bootLog(B);
  if (!B) throw new Error(`test_cpu1: ${MODEL}'s CPU 1 is not native in the lab (${Object.keys(BODY)})`);
  const { i32 } = await import('../src/util/bytes.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  const sha = (words) => createHash('sha256').update(Uint32Array.from(words)).digest('hex').slice(0, 16);
  let ref = null;
  {
    const pl = new Player({ ...args, cpu1: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session, used = pl.stand_ins_in_use();
      ok(s.lab.sim.m.cores.others.join() === '2,3' && s.cpu1 === null && pl.opts().cpu1 === 'stand-in' && !used.includes('H-CPU1TASKS'),
        `stand-in: no core 1 (${s.lab.sim.m.cores.others}), no CPU 1 stand-ins`);
      ref = shoot(pl, sha);
      ok(new Set(ref.frames).size === 3 && ref.af.n > 0, `stand-in: S1 down and up change the frame (${ref.frames}), the AF frame ${JSON.stringify(ref.af)}`);
    } catch (e) { bad.push(`stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, c1 = s.cpu1, lab = s.lab, st = c1.status(), used = pl.stand_ins_in_use(), intc = lab.nk.intc;
      const boot = s.steps.flatMap((x) => x.cpu1 ?? []).map(([k, d]) => `${k} ${d}`);
      ok(!('cpu1' in pl.opts()) && CPU1_STAND_INS.every((x) => used.includes(x)), `native by default: the option and the stand-ins (${used.filter((x) => /CPU1|BOOTSYNC1|CFLUSH1|DBGSUP|CA53PWR/.test(x))})`);
      ok(st.boot.kind === 'halt' && st.boot.pc === B.idle && !st.parked && st.interleave && lab.sim.m.cores.others.join() === '2,3,1' && s.cpu3 !== null,
        `native: core 1 boots to the idle loop's halt ${B.idle} (${JSON.stringify(st.boot)}, parked ${st.parked})`);
      ok(JSON.stringify(boot.slice(0, BOOT_LOG.length)) === JSON.stringify(BOOT_LOG), `native: the boot's record ${JSON.stringify(boot.slice(0, BOOT_LOG.length + 1))}`);
      const k1 = new NativeKernel(lab, 1), tasks = k1.tasks();
      const want = CPU1_STARTS.map(([, , , name]) => name).filter((n) => !B.absent.includes(n)), got = c1.tasks_started.map(([, name]) => name);
      const ids = c1.tasks_started.map(([id]) => Number(id));
      ok(k1.kcb_addr === KCB1 && tasks.size >= B.tasks && JSON.stringify(got) === JSON.stringify(want) && ids.every((id) => (k1.state(id) & 0xF) === 4),
        `native: CPU 1's kernel has ${tasks.size} tasks; started ${JSON.stringify(c1.tasks_started)}, each waiting (${ids.map((id) => k1.state(id))})`);
      // the static ids run from 0x1001 to DSP2's, the last (E143 0x1061: 97 tasks; 96 without FACE_BEAUTY)
      ok(JSON.stringify(c1.tasks_absent) === JSON.stringify(B.absent) && B.absent.every((n) => boot.includes(`absent H-CPU1TASKS: ${n}: ${MODEL}'s block starts no task "TSK_${n}"`))
        && Number(c1.tasks_started.find(([, n]) => n === 'DSP2')?.[0]) === 0x1000 + B.tasks, `native: the rows not started ${JSON.stringify(c1.tasks_absent)}, DSP2 ${c1.tasks_started.find(([, n]) => n === 'DSP2')}`);
      // the doorbells: CPU 0 to bank 1 +0x808 (the CREQs from CPU 0: 8; cpu_conn calls: 1), CPU 1's proxy to bank 0 (+0x808 = 2, the return)
      const [, rows] = intc.xcpu(0), bank1 = new Set(rows.filter(([b]) => b === 1).map(([, v]) => v));
      const proxy = [...c1.run_devices].flatMap(([, e]) => e.first).filter(([d, a, v]) => d === 'W' && a === '0x99200808' && v === '0x00000002');
      ok(c1.seg8.length === 6 && bank1.has(8) && bank1.has(1) && proxy.length > 0,
        `native: the doorbells, bank 1 sets ${[...bank1]}, CPU 1's replies to bank 0 ${proxy.length}, segment 8's constructors ${c1.seg8.length}`);
      // H-CPU1AVM: the AV init's 25 tasks waiting on CPUs 0, 1 and 2, its IRQs attached to CPU 1 alone; A-DBGSUP's window
      // closed again and the step's words written (the highest segment 8, stage 8's bit)
      const avLog = boot.find((x) => x.startsWith('init H-CPU1AVM')), lv = lab.sim.m.devices.intc.level, sim = lab.sim;
      const avState = c1.av_tasks.map(([id, core]) => new NativeKernel(lab, core).state(Number(id)) & 0xF);
      const open = (base) => [...Array(32).keys()].some((i) => sim.u32(0x89900100 + 12 * i) === base && (sim.u32(0x89900108 + 12 * i) & 1));
      const window = open(0x99700000), a53 = lab.sim.m.devices.ca53;
      ok(avLog === `init H-CPU1AVM: the AV init ${B.av} on CPU 0, 25 tasks waiting (CPU 0 2, CPU 1 22, CPU 2 1)` && c1.av_tasks.length === AVM_TASKS.length && avState.every((x) => x === 4)
        && AVM_IRQS.every((irq) => lv[1][irq] === 0x20 && lv[0][irq] === 0 && lv[2][irq] === 0 && lv[3][irq] === 0),
        `native: H-CPU1AVM (${avLog}; states ${avState}; IRQ levels ${AVM_IRQS.map((irq) => [0, 1, 2, 3].map((b) => lv[b][irq]))})`);
      // H-SEG910's steps 9 and 10 follow segment 8's (docs/hle-gaps/4.6.md 4.6.21): the highest segment 10, the word 0x3ff
      const highest = sim.u32(A(0xA32DF1FC)), stages = sim.u32(bootFacts().stage);
      ok(!window && highest === 10 && stages === 0x3ff && !used.includes('S-STAGE9') && c1.dbgsup.reads.join() === `0,${B.step[0]},0,0` && c1.dbgsup.writes.join() === `0,${B.step[1]},0,0`,
        `native: A-DBGSUP's window closed (${window}), core 1's accesses ${JSON.stringify(c1.dbgsup)}, the highest segment ${highest}, the stage word 0x${stages.toString(16)}, S-STAGE9 ${used.includes('S-STAGE9')}`);
      // A-CA53PWR: SYS_CA53_PWR_MNG's init on CPU 0 asked the A53's domain off (bit 6 of 0x98808048), left it in reset
      ok(a53.offs === 1 && a53.on === 0 && !a53.run && a53.starts === 0, `native: A-CA53PWR (${JSON.stringify({ offs: a53.offs, on: a53.on, run: a53.run, starts: a53.starts })})`);
      const got2 = shoot(pl, sha), after = c1.status();
      ok(ref !== null && JSON.stringify(got2.frames) === JSON.stringify(ref?.frames) && got2.af.n > 0, `native: the frames as the --cpu1 stand-in session's (${got2.frames} vs ${ref?.frames}), the AF frame ${JSON.stringify(got2.af)}`);
      ok(after.presented === after.accepted && after.wakes > 0 && !after.parked && ids.every((id) => (k1.state(id) & 0xF) === 4)
        && c1.av_tasks.every(([id, core]) => (new NativeKernel(lab, core).state(Number(id)) & 0xF) === 4),
        `native: core 1 takes its interrupts and halts between them, its tasks still wait (${JSON.stringify({ presented: after.presented, accepted: after.accepted, wakes: after.wakes, pc: after.pc })})`);
      // 4.6.18: the AV back end's on-demand tasks, each site loading its id word (D), all dormant after the live scene and
      // S1 (no movie pipeline), the codec IRQs' callback words empty; FILEISCAM's ISC records empty (the init the CA53
      // start posts, its call site as read); DBG_MESSAGE_CPU1 started from here (USTART3's start) and waiting
      const site = (pc, word) => { const b = sim.read(runtime(pc), 6); return b[0] === 0xFC && (b[1] & 0xFC) === 0xAC && i32(b, 2) >>> 0 === word >>> 0; };
      const demand = AV_ON_DEMAND.map(([word, name, pc]) => {
        const b = sim.read(word, 2), id = b[0] | b[1] << 8;
        return [name, id, k1.state(id), site(pc, name.startsWith('AVMDL_THREAD') ? AV_ON_DEMAND[0][0] : word)];   // the pool loads the first word
      });
      const avmdl = demand.slice(0, 21).map(([, id]) => id), base = avmdl[0];
      ok(demand.length === 31 && demand.every(([, id, st, s]) => ((id >> 12) & 3) === 1 && st === 0x10 && s) && avmdl.every((id, k) => id === base + k) && base === B.avmdl
        && demand.slice(22).map(([, id]) => id).join() === [0, 1, 5, 2, 6, 3, 7, 4, 8].map((k) => B.master + k).join(),
        `native: the 31 on-demand AV tasks dormant, their start sites as read (${JSON.stringify(demand.filter(([, id, st, s]) => st !== 0x10 || !s || ((id >> 12) & 3) !== 1))})`);
      const cbs = AVM_IRQ_CALLBACKS.flatMap(([, w0, w1]) => [sim.u32(w0), sim.u32(w1)]);
      ok(cbs.every((v) => v === 0), `native: the codec IRQs' callback words are empty (${cbs.map((v) => v.toString(16))})`);
      const rec = [0, 1, 2, 3].map((n) => { const r = ISC_NODE_RECORDS + ISC_NODE_SIZE * n; return sim.u32(r + 44 + 4 * sim.read(r, 1)[0]); });
      const call = sim.read(runtime(ISC_INIT_SITE), 5);
      ok(rec.every((p) => p === 0) && call[0] === 0xDD && ((runtime(ISC_INIT_SITE) + i32(call, 1)) >>> 0) === runtime(ISC_INIT),
        `native: the ISC node records empty (${rec.map((p) => p.toString(16))}), the ISC init called at ${ISC_INIT_SITE.toString(16)}`);
      // 4.6.19: DBG_MESSAGE_CPU1 (0x9023) started after FACE_BEAUTY (the names' order above) and DBG_OUT (0x8095) on CPU 0,
      // each waiting; no line reached DBG_OUT in the session so far (no default session prints on CPUs 1..3, X)
      const k0 = new NativeKernel(lab, 0), dbgMsg = c1.tasks_started.find(([, n]) => n === 'DBG_MESSAGE_CPU1');
      const outId = (() => { const b = sim.read(DBG_OUT_START[0], 2); return b[0] | b[1] << 8; })();
      const dbgPrints = () => lab.kernel.events.filter((e) => e[0] === 'print' && e[1] === 'uart' && e[3] === 'CPU 0').map((e) => e[2]);
      ok(Number(dbgMsg?.[0]) === B.dbgMsg && (k1.state(B.dbgMsg) & 0xF) === 4 && c1.dbg_out === B.dbgOut && outId === B.dbgOut && (k0.state(B.dbgOut) & 0xF) === 4
        && used.includes('A-UARTFREE') && boot.includes(`start H-CPU1TASKS: DBG_OUT 0x${B.dbgOut.toString(16)} through OlyTaSt on CPU 0`) && dbgPrints().length === 0,
        `native: DBG_MESSAGE_CPU1 and DBG_OUT started, waiting, no line yet (${JSON.stringify(dbgMsg)}, states ${k1.state(B.dbgMsg)} / ${k0.state(B.dbgOut)}, lines ${JSON.stringify(dbgPrints())})`);
    } catch (e) { bad.push(`native: ${e.message.slice(0, 800)}`); }
    pl.close_session();
  }
  {
    // 4.6.19: a print on CPU 1 in task context reaches the lab's prints. No default session prints on CPUs 1..3 (X), so
    // the test makes one: CREQ(1, fn, line) from CPU 0 (H-CPU1SEG8's call), and CPUCALL_CPU1 calls fn with a0 = the line
    // through `calls`; fn is a trampoline in the lab's scratch (add -4,sp; call 0x50002d55,[a2,a3],28, as the firmware's
    // callers call it, 0x50002ee7; add 4,sp; rets), so the firmware's print runs natively on core 1: its task-context path
    // puts the line in CPU 1's buffer (0x50002dbf), DBG_MESSAGE_CPU1 forwards it to CPU 0's, DBG_OUT takes it and
    // prints it on the debug UART (src/dev/uart.mjs, 4.6.33). The line lies in RAM (>= 0xa0000000), which the print
    // sends as it is (0x50002d7d). The print comes 2 s after the open, with no input
    const pl = new Player(args, env);
    try {
      pl.open_session();
      const s = pl.session, c1 = s.cpu1, lab = s.lab, sim = lab.sim, k0 = new NativeKernel(lab, 0), k1 = new NativeKernel(lab, 1);
      for (let i = 0; i < 40; i++) { s.idle_slice(lab.lab_time() + 50e6); s.frame(); }
      const dbgPrints = () => lab.kernel.events.filter((e) => e[0] === 'print' && e[1] === 'uart' && e[3] === 'CPU 0').map((e) => e[2]);
      const before = dbgPrints().length;
      const line = 'om-emu: a print on CPU 1\n', lb = new Uint8Array(128);
      for (let i = 0; i < line.length; i++) lb[i] = line.charCodeAt(i);
      const at = lab.alloc(lb), tramp = lab.alloc(new Uint8Array(16), 16), rel = (runtime(A(0x50002D55)) - tramp - 3) | 0;
      sim.write(tramp, Uint8Array.from([0xF8, 0xFE, 0xFC, 0xDD, rel & 0xff, (rel >> 8) & 0xff, (rel >> 16) & 0xff, rel >>> 24, 0x30, 0x1C, 0xF8, 0xFE, 0x04, 0xF0, 0xFC]));
      const creq = lab.call(A(0x50036120), { d0: 1, a0: tramp, a1: at }, null, [0xF0, 0x38], 200000);
      s.settle('test: a print on CPU 1');
      for (let i = 0; i < 3; i++) { s.idle_slice(lab.lab_time() + 10e6); s.frame(); }
      ok(before === 0 && (creq.d0 | 0) === 0 && JSON.stringify(dbgPrints()) === JSON.stringify([line])
        && !c1.status().parked && (k1.state(B.dbgMsg) & 0xF) === 4 && (k0.state(B.dbgOut) & 0xF) === 4,
        `a print on CPU 1 reaches the lab's prints through DBG_MESSAGE_CPU1 and DBG_OUT (before ${before}, CREQ ${creq.d0 | 0}, prints ${JSON.stringify(dbgPrints())}, states ${k1.state(B.dbgMsg)} / ${k0.state(B.dbgOut)})`);
      // the same on CPU 2 (4.8.46, H-CPU0SERVE): DBG_MESSAGE_CPU1, woken from CPU 2, meets a TCB in CPU 0's pending list
      // in its cross-CPU wait and goes on once CPU 0 has served it (before it: the idle step's turn limit). On E146 the
      // print goes through with no step ended for CPU 0 (X), so there it is the print alone that is checked
      const served = lab.cpu0_serves ?? 0;
      // whether a print meets it depends on where CPU 0 is: up to 12 of them, from another moment each
      let err = '', n = 1;
      try {
        for (let k = 0; k < 12 && (lab.cpu0_serves ?? 0) === served; k++) {
          s.idle_slice(lab.lab_time() + (10 + 0.7 * k) * 1e6);
          lab.call(A(0x50036120), { d0: 2, a0: tramp, a1: at }, null, [0xF0, 0x38], 200000);
          n += 1;
          s.settle('test: a print on CPU 2');
          for (let i = 0; i < 3; i++) { s.idle_slice(lab.lab_time() + 10e6); s.frame(); }
        }
      } catch (e) { err = e.message.slice(0, 400); }
      ok(!err && n > 1 && JSON.stringify(dbgPrints()) === JSON.stringify(Array(n).fill(line)) && (MODEL === 'E146' || (lab.cpu0_serves > served && pl.stand_ins_in_use().includes('H-CPU0SERVE'))),
        `a print on CPU 2 follows (prints ${JSON.stringify(dbgPrints())}, CPU 0 served ${served} -> ${lab.cpu0_serves}) ${err}`);
    } catch (e) { bad.push(`a print on CPU 1: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  if (MODEL !== 'E143') {
    // the negative control: AVM_SCA's immediate made E143's 0x103f, here task 0x1040's place in the static table: the
    // id is dormant but at another entry, and the open refuses it by name
    const rom = env.rom.slice(), imm = scaImm(taskStarts(rom, A(0x5002C546)));
    const was = rom[imm] | rom[imm + 1] << 8;
    rom[imm] = 0x3f; rom[imm + 1] = 0x10;
    let err = null;
    const pl = new Player(args, { ...env, rom });
    try { pl.open_session(); } catch (e) { err = e.message; }
    pl.close_session();
    ok(was === 0x103e && err !== null && /H-CPU1AVM: AVM_SCA's task 0x103f on CPU 1: entry 0x[0-9a-f]{8}, state 0x10: not/.test(err), `control: AVM_SCA's id 0x${was.toString(16)} made 0x103f is refused (${err?.slice(0, 300)})`);
    return { checks, bad };
  }
  {
    const pl = new Player({ ...args, cpu1: 'native', cpu3: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session, got = shoot(pl, sha);
      ok(s.lab.sim.m.cores.others.join() === '2,1' && s.cpu3 === null && pl.opts().cpu1 === 'native' && !s.cpu1.status().parked && JSON.stringify(got.frames) === JSON.stringify(ref?.frames) && got.af.n > 0,
        `--cpu1 native with --cpu3 stand-in: cores ${s.lab.sim.m.cores.others}, the frames ${got.frames} (${ref?.frames}), the AF frame ${JSON.stringify(got.af)}`);
    } catch (e) { bad.push(`with --cpu3 stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    // auto follows CPU 2: with --cpu2 stand-in no core 1 and no error
    const pl = new Player({ ...args, cpu2: 'stand-in' }, env);
    try {
      pl.open_session();
      const s = pl.session;
      ok(s.cpu1 === null && !(s.lab.sim.m.cores?.others ?? []).includes(1), `--cpu2 stand-in: no core 1 (${s.lab.sim.m.cores?.others ?? 'no cores'})`);
    } catch (e) { bad.push(`--cpu2 stand-in: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  {
    let err = null;
    try { const pl = new Player({ ...args, cpu2: 'stand-in', cpu1: 'native' }, env); pl.open_session(); pl.close_session(); } catch (e) { err = e.message; }
    ok(err !== null && /--cpu1 native: needs CPU 2 native/.test(err), `--cpu1 native with --cpu2 stand-in is refused (${err?.slice(0, 200)})`);
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = await cores1Units();
  console.log(`the machine's core 1: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  const s = await taskStartUnits();
  console.log(`the blocks' task starts by name: ${s.checks - s.bad.length}/${s.checks}`);
  s.bad.forEach((x) => console.log('  ', x));
  n += s.bad.length;
  if (!process.argv.includes('--units') && !process.argv.includes('--starts')) {
    const r = await cpu1Session();
    console.log(`CPU 1 natively (${process.env.OM_EMU_MODEL ?? 'E143'}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
