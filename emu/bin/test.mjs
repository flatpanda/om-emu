#!/usr/bin/env node
// The test gate in one command: the recorded ISA vectors on both engines (the CPU's own step and the decoded-cache
// interpreter), the core's two tiers in lockstep, the decode-cache regression (test_regress.mjs), the command-line
// tools and the regression net's permanent controls (test_cli.mjs: mutants golden.mjs must report), infrastructure
// (test_infra.mjs), the VSC register tables, class tables, blend table, histogram unit and the EVF OSD level (test_dev.mjs), the kind-3
// VSC's COMPOSE
// on E122's board (test_vsc3.mjs), kind 2's IMG planes on E137's (test_vsc2img.mjs), the E118 family's second timer unit (test_timer2.mjs),
// interrupt acceptance at any instruction boundary (test_irqany.mjs), Genifa timers 537 and 554 as they first fire, 0xffff and 533 (test_genifa.mjs), the replayer's argument binding and PlaySession.trim (test_lab.mjs), the check runner and
// the checks' controls (test_checks.mjs) and their command-line parser (test_args.mjs), the debug API's units
// (test_debug.mjs) and its live route to a play session (test_live.mjs) with its call op (test_call.mjs: mid-function
// calls with stop pcs too, and through bin/session.mjs on E143 and E147), the firmware's setting names and the setting
// op and tokens on E143, E146, E147 and E122 (test_setnames.mjs), the settings init chain's rule and its sessions against the off switch on
// E143, E146 and E147 (test_setchain.mjs), the date prompt's end at a display switch on the same three
// (test_promptend.mjs), the .BIN unpacker (test_unpack.mjs, needing $OM_FW_DIR or $OM_BIN, else counted as a failure),
// the browser player's pure parts, its node host, webgate B6's page inputs on a node Player and its Worker in a node
// worker thread (test_web.mjs), the node host
// over HTTP (test_host.mjs), the image sensor stand-in (test_scene.mjs), the camera application running natively
// (test_camapp.mjs, with S-HEAP over an idle and a workload, the mode dial's positions and camapp 3 with its
// frames), the settings store's group descriptors and the Super Control Panel's variants (test_scpvariant.mjs),
// S-MODPOST (test_modpost.mjs), a still under camapp 3 on E143, E146 and E147 (test_c3take.mjs), the play
// module native under camapp 3 on E143, E146 and E147 (test_playmod.mjs), the TAKE
// probe's record of what TAKE_FUNC takes and asks on E143 (test_take.mjs), CPU 2 natively on the machine's second
// core (test_cpu2.mjs), the VSC's histogram unit in play under camapp 3 (test_hist.mjs), the firmware's start
// tasks' conditions and the start probe's records on E143 (test_ustart.mjs), the lab's audio output and the
// synthesized shutter sound at a
// release, and the AF beep end to end (test_audio.mjs), the audio hardware and AUD_EXEC's play path on E143
// (test_audiohw.mjs), the SCPU's clock, ports, link pins and sub-CPU model
// (test_scpu.mjs), its events and alarms on the boards before the OM-1 (test_scpuold.mjs), Interval Shooting by its alarm channels on E143, E146 and E147 (test_interval.mjs),
// the publication audit (test_pubaudit.mjs), patch overlays (test_patch.mjs: the rules, --patch and
// --main on E143 through debug.mjs, play.mjs and nav.mjs, the hook rule; an om3-patch-2 file and --main on E147),
// caduceus-ep7's edits.json (test_ep7edits.mjs: the reader's rules, and each pinned release at hand on E142), the
// boot's section loader (test_sections.mjs: the rules and the unloaded ranges on a synthetic block, a patched routine
// past section 6's end through debug.mjs on E143 and E147, and S-SECLOADED with its negative control on E143), the
// boot's stage bits S-BOOTSTAGE sets and the boot job they follow on E143, E146 and E147 (test_bootstage.mjs), staged
// section availability for patched code, --sec-ready's static pass and run-time watch (test_secready.mjs), the
// strict mode (test_strict.mjs: the machine's strict ranges and the log on a synthetic block, stock sessions on the
// 19 bodies with no new site, and patched routines of each class with their controls on E142 and E143;
// test_strict_ops.mjs: the risky operations, on E148, E144, E143 and E139), the hidden
// service screens with MENU held at power-on on E143 and the MS count (H-MECCOUNT) on E143, E146 and E147
// (test_hidemode.mjs), the Setup tab's adjust and Bluetooth rows in an E143 play session (test_menuadjust.mjs), page 6's
// clock and Firmware Version rows in E143 play sessions (test_menupage6.mjs), the HDMI
// port and a plug in play with the output switch to HDMI on E143,
// E146 and E147 and the GUI on it under control camapp 3 on E143 (test_hdmi.mjs), the accelerometer's sample, check_level
// on E146 and E147 and its PER_ROTATE groups
// (PER_ROTATE by default since 2026-11-23) on E143, E146 and E147 (test_acc.mjs), the picture's orientation tag by
// default and with --rotate off on E143, E146 and E147 (test_orient.mjs), the card and the
// file system on E143, E146, E147, E144, E142, E134, E148, E137, E125, E130, E133, E129, E132, E145 and the E118
// family (S2's file with its header maker's Exif) and SDXC cards on E143 (test_storage.mjs), the host's card writer and the
// firmware mounting what it wrote on E143 and E147 (test_cardfs.mjs), a power-on with no card and the media status
// around a removal on E143 and E147 (test_nocard.mjs), the MCP server with a camera on E143 (test_mcp.mjs), INFO's still information
// in playback with two pictures, RIGHT, LEFT, OK's wizard, INFO's three views and the erase on the 19 bodies
// (test_playinfo.mjs), the erase in playback natively on the 19 bodies (test_erase.mjs), the playback wizard's Protect,
// Share Order and Rotate on six bodies and the ten-frame jump on four (test_playedit.mjs), turned pictures in playback on
// E143, E146 and E147 (test_playrotate.mjs), the playback menu's Erase All natively on E143, E146, E147 and E148
// (test_eraseall.mjs), its Copy All to the second card natively on E143, E146, E139, E125 and E134 (test_copyall.mjs),
// the creative dial refused on E143 and turned on E147 and E122 (test_cdial.mjs),
// the PEN-F's compensation dial (test_compdial.mjs), the mode dial's names on E118 and E120
// (test_dialnames.mjs), the still / movie switch
// refused on E143 and moved on E147 (test_smswitch.mjs), the E-P7's Shortcut button refused on E143 and opening the
// Colour Profile page on E142 (test_shortcut.mjs), the display switch both ways with a shot on each display and
// the TFT's frame at idle on E146 and E147, LV in S2's rec view on all three (test_dispswitch.mjs), the scripted session through
// bin/session.mjs on E143 and on E147 with a synthetic om3-patch-2 file (test_session.mjs), its traces, breakpoints and
// watchpoints on E143 and E147 (test_trace.mjs), its stack captures, dumps, breaks at hooked pcs, calls at a stop,
// display options and OSD policy on E143 and E147 (test_tools.mjs), a Caduceus film's values below the pixels on E147
// with OM_CADUCEUS (test_looks.mjs), its hue and lightness, Blacks and Whites and split toning hooks on their outputs
// with OM_CADUCEUS (test_lookhooks.mjs), its Grain's camera route to combiner 1's gain and its halation pass on pixels
// by calls with OM_CADUCEUS (test_lookcode.mjs), E147's still set-up at each creative-dial position, stock Grainy
// Film's texture build at S2 on E147 and E143 and, with OM_CADUCEUS, Caduceus' .hook_su run by S2 at COLOR
// (test_stillsetup.mjs), TAKE's shot allocated and freed over 20
// pictures on E143, E146 and E147 (test_shotalloc.mjs), 8 full shots under camapp 3 on E143, E146 and E147 with
// SERV_MAIN started and its control stopping at the fifth (test_servmain.mjs), TAKE's own fills of the shot against S-EXIFPRM's copies
// on the same three (test_takefills.mjs), the EXIF FNumber and ISO from TAKE_MAIN's own fills on the default route on
// the same three (test_exifsrc.mjs), the still's stage builders called standalone on stock E122,
// E143 and E147 on a job the test writes, with their read sets (test_stages.mjs, A-STAGEJOB), every caduceus-om3
// release against its pins when
// OM_CADUCEUS names a checkout
// (test_caduceus.mjs), the field-failure corpus: builds that failed on a camera caught and their fixes passing, with
// a synthetic self-control on E143 (test_fieldfail.mjs), a tap on the touch mode icon on E143, E146, E147, ten bodies of the E144
// family and the E118 family, and in the super control panel on E144 and the E118 family, and with the EVF active
// on the E118 family and the E144 family's bodies with an EVF, the AF Targeting Pad off and on (test_touch.mjs),
// subject
// detection's frames on E143
// (test_subject.mjs), CPU 3's MDET_DL natively with the DML engine's model on E143 (test_mdet.mjs),
// the lens on the mount natively on E118, E143, E144, E146, E147 and E148 (test_lens.mjs), play's WAIT:ms in slices on the same three
// (test_waitslice.mjs), the resource tables loaded
// natively from the NAND on E143 (test_resnand.mjs), the SCPU's Cortex-M4 core
// (test_m4.mjs: hand-written vectors, QEMU's recorded vectors, the SCPU image from reset to its first unmodelled
// access), the SCPU's STM32L4 machine (test_stm32l4.mjs: the peripheral models, the SCPU image to its console prompt,
// console commands, its standby and the wake-up), the SCPU's own firmware behind the link against S-SCPUDEV on E143,
// E146 and E147 (test_scpum4.mjs), the firmware
// rules of src/fw/facts.mjs (test_facts.mjs) and the firmware map (test_fwmap.mjs:
// the machine's coverage option, the static map's determinism and pinned headline, the labels' keys, run.mjs under
// OM_COVERAGE), the port's placement of a tied vote (test_place.mjs) and its map cache (test_portcache.mjs). The fixtures they compare with are emu's own (test/fixtures, checks/fixtures, golden.json): a
// deliberate behaviour change that one of them pins is re-recorded from emu with its reason.
// Also: the memory map's rules at addRegion (test_mem.mjs).
// What a firmware file is, on made-up bodies and on the .BINs and blocks at hand, and --main with a .BIN container on
// E143 and E147 (test_identify.mjs).
// E-M1-Miii mods.json packs on E139's run-time image, --main's resource block and version-only containers, on made-up
// blocks, on E139's blocks and the pinned pack, and through bin/session.mjs on E139 (test_mods.mjs).
// The Stand-ins tab's rows against the labels a session can report, and does report on E143 and E147 (test_standins.mjs).
// What a picture is, said at the picture, and a shot's source on E143 and E147 (test_sources.mjs).
// The lab's call on a synthetic block of hand-written functions, without firmware (test_slice.mjs).
// The idle key image on every body: no type-2 key idles pressed (test_keyidle.mjs).
// The other bodies' unnamed keys as controls, each posting under its build's EV name (test_bodykeys.mjs).
// Walks of stock bodies: the known stops, a seeded walk of the keys, every function of a button, a menu page
// (test_walk.mjs).
//   node emu/bin/test.mjs        (needs the unpacked firmware and emu/golden.json)
//   node emu/bin/test.mjs --shard i/n   only the i-th of n shards' blocks (test/testrun.mjs), each after a marker line
//   node emu/bin/test.mjs --block K     only block K, from 0, in the same form: bin/test-all.mjs runs each block so and
//                                       prints the output in this file's order
//   node emu/bin/test.mjs --only TEXT   only the blocks whose name holds TEXT
//   --strict-skips                      each part this machine cannot run (the last lines name them) is a failure
import fs from 'node:fs';
import { vectors } from '../test/test_vectors.mjs';
import { coreTests } from '../test/test_core.mjs';
import { wcoreTests } from '../test/test_wcore.mjs';
import { stopTests } from '../test/test_stops.mjs';
import { ruleStoreUnits } from '../test/test_rulestore.mjs';
import { purity } from '../test/test_pure.mjs';
import { factsTests } from '../test/test_facts.mjs';
import { coreStartUnits, coreStartBodies } from '../test/test_corestart.mjs';
import { cpu1BootUnits, cpu1BootBodies } from '../test/test_cpu1boot.mjs';
import { cache } from '../test/test_regress.mjs';
import { cli, cli2, cli3, cli4, cli5, cli6 } from '../test/test_cli.mjs';
import { vscClasses, vscRegsHeader, blendTable, vscHistUnits, vscEvfLevel } from '../test/test_dev.mjs';
import { vsc3Units } from '../test/test_vsc3.mjs';
import { vsc2ImgUnits } from '../test/test_vsc2img.mjs';
import { timer2Units } from '../test/test_timer2.mjs';
import { acceptAnyUnits, acceptAnySession } from '../test/test_irqany.mjs';
import { infra } from '../test/test_infra.mjs';
import { labTests, trimTests } from '../test/test_lab.mjs';
import { checksTests } from '../test/test_checks.mjs';
import { argsTests } from '../test/test_args.mjs';
import { watchUnits, snapshotUnits, protocolUnits, limitUnits, attachUnits, traceRuleUnits } from '../test/test_debug.mjs';
import { vscTraceUnits } from '../test/test_vsctrace.mjs';
import { unpackTests } from '../test/test_unpack.mjs';
import { shaTests, yccTests, controlsTests, hostApiTests, pageInputsTests, driverTests, bodyTests, resultBoxTests, pageTests, cardTests, setnamesBinTests, workerTests } from '../test/test_web.mjs';
import { shardGate, spawnPool, childLines, childSaid, verdict, isNotRun, partOf, JOBS } from '../test/testrun.mjs';
// Each block below is `if (take("name")) {`: under --shard i/n only the shard's own run (test/testrun.mjs assign). A block
// longer than some five minutes keeps bin/test-all.mjs waiting for it alone: those are in parts, `name, i of n`, each
// part some of the bodies or sessions (testrun.mjs partOf)
const { take, end: blocksEnd, shard, notRun, left } = shardGate(new URL(import.meta.url));
{
  const argv = process.argv.slice(2), valued = ['--shard', '--block', '--only'];
  const odd = argv.find((x, i) => !valued.includes(x) && x !== '--strict-skips' && !valued.includes(argv[i - 1]));
  if (odd !== undefined) { console.error(`test.mjs: ${odd}: not an option (--shard i/n, --block K, --only TEXT, --strict-skips)`); process.exit(2); }
}
const NO_CADUCEUS = 'OM_CADUCEUS not set (a caduceus-om3 checkout)';
// a body's run of a test module in a process of its own: [body, exit status, its lines (the first its
// summary on a pass)]
const ownProcess = (file, ...args) => async (m) => {
  const r = await spawnPool(process.execPath, [file.pathname, ...args], { env: { ...process.env, OM_EMU_MODEL: m } });
  return [m, r.status, r.status === 0 ? r.stdout.trim().split('\n').filter((l) => !isNotRun(l)) : childLines(r)];
};
const childState = (r) => (r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok');
const parts = (r) => (r.not_run ?? []).forEach(([name, why]) => notRun(name, why));   // a test module's own list

// OM_TEST_TIMES=path: each summary line this file prints (not indented, printed here and not by a test module) is
// written to path with the wall time since the previous one, i.e. its block's time, as "seconds<TAB>line in
// test.mjs<TAB>text"; the first one's time includes the imports. Standard output stays as it is.
if (process.env.OM_TEST_TIMES) {
  const out = process.env.OM_TEST_TIMES, self = new URL(import.meta.url).href, log = console.log;
  let last = 0;
  fs.writeFileSync(out, '');
  console.log = (...a) => {
    log(...a);
    const at = new Error().stack.split('\n')[2] ?? '';
    if (typeof a[0] !== 'string' || /^\s/.test(a[0]) || !at.includes(self)) return;
    const now = performance.now();
    fs.appendFileSync(out, `${((now - last) / 1000).toFixed(1)}\t${/:(\d+):\d+\)?$/.exec(at)?.[1] ?? '?'}\t${a[0].slice(0, 160)}\n`);
    last = now;
  };
}

// the temporary OM_CHECK_OUT directories of checktrace runs that ended by a signal, which they could not remove
{
  const os = await import('node:os'), path = await import('node:path');
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  let swept = 0;
  for (const f of fs.readdirSync(os.tmpdir())) {
    const m = /^om-emu-checktrace-(\d+)-/.exec(f);
    if (m && !alive(Number(m[1]))) { fs.rmSync(path.join(os.tmpdir(), f), { recursive: true, force: true }); swept++; }
  }
  if (swept) console.log(`swept ${swept} temporary directories of checktrace runs that no longer exist`);
}
let bad = 0;
if (take("isa vectors")) {
  for (const engine of ['port', 'cached']) {
    const r = vectors(engine);
    console.log(`isa vectors (${engine}): ${r.pass}/${r.total}`);
    bad += r.total - r.pass;
  }
}
if (take("core (test_core.mjs)")) {
  const co = coreTests();
  console.log(`core (test_core.mjs): lockstep step() vs run(1) ${co.lockstep.cases - co.lockstep.bad.length}/${co.lockstep.cases}, mutant 7 caught: ${co.mutant.bad.length ? 'yes' : 'NO'}; lengths over ${co.lengths.pairs} (op, p) pairs`);
  co.bad.forEach((x) => console.log('  ', x));
  bad += co.bad.length;
}
if (take("the WebAssembly loop, the rules' kept answers")) {
  const wc = wcoreTests(), rs = ruleStoreUnits();
  console.log(`the WebAssembly loop against step() (test_wcore.mjs): ${wc.cases + wc.runs - wc.bad.length}/${wc.cases + wc.runs}, ${wc.ran} handlers ran; the rules' kept answers (test_rulestore.mjs): ${rs.checks - rs.bad.length}/${rs.checks}`);
  [...wc.bad, ...wc.never.map((h) => `${h} never ran`), ...rs.bad].forEach((x) => console.log('  ', x));
  bad += wc.bad.length + wc.never.length + rs.bad.length;
}
if (take("the hooks' stops")) {
  const st = stopTests();
  console.log(`the hooks' stops changed by their differences (test_stops.mjs): ${st.checks - st.bad.length}/${st.checks}`);
  st.bad.forEach((x) => console.log('  ', x));
  bad += st.bad.length;
}
if (take("decode-cache and command-line checks")) {
  const ca = cache(), cl = cli(), c2 = cli2();
  console.log(`decode-cache checks: ${ca.checks - ca.bad.length}/${ca.checks}; command-line checks: ${cl.checks - cl.bad.length}/${cl.checks} (round 1), ${c2.checks - c2.bad.length}/${c2.checks} (round 2)`);
  [...ca.bad, ...cl.bad, ...c2.bad].forEach((x) => console.log('  ', x));
  bad += ca.bad.length + cl.bad.length + c2.bad.length;
}
if (take("infrastructure and VSC tables")) {
  const inf = infra(), hd = vscRegsHeader(), bl = blendTable(), vc = vscClasses(), v3 = vsc3Units(), v2i = vsc2ImgUnits(), c3 = cli3(), vh = await vscHistUnits(), el = await vscEvfLevel();
  console.log(`infrastructure: ${inf.checks - inf.bad.length}/${inf.checks}; vsc register tables vs header: ${hd.bad.length ? 'DIFFERENT' : 'identical'}; blend table: ${bl.inputs - bl.bad.length}/${bl.inputs}; vsc-classes: ${vc.names} names, ${vc.bad.length} differences; kind-3 VSC compose: ${v3.checks - v3.bad.length}/${v3.checks}; kind-2 IMG planes: ${v2i.checks - v2i.bad.length}/${v2i.checks}; Stage 1 tooling checks: ${c3.checks - c3.bad.length}/${c3.checks}; vsc histogram unit: ${vh.checks - vh.bad.length}/${vh.checks}; vsc EVF OSD level (A-EVFLEVEL-1): ${el.checks - el.bad.length}/${el.checks}`);
  [...inf.bad, ...hd.bad, ...bl.bad, ...vc.bad, ...v3.bad, ...v2i.bad, ...c3.bad, ...vh.bad, ...el.bad].forEach((x) => console.log('  ', x));
  bad += inf.bad.length + hd.bad.length + bl.bad.length + vc.bad.length + v3.bad.length + v2i.bad.length + c3.bad.length + vh.bad.length + el.bad.length;
}
// the shown frame's boundary and A15 as the player reads them from the VSC, without firmware (test_shownframe.mjs)
if (take("the shown frame")) {
  const { shownFrameUnits } = await import('../test/test_shownframe.mjs');
  const u = shownFrameUnits();
  console.log(`the shown frame: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
}
// the E118 family's second timer unit on the lab clock, without firmware (test_timer2.mjs)
if (take("the second timer unit")) {
  const t2 = timer2Units();
  console.log(`the second timer unit: ${t2.checks - t2.bad.length}/${t2.checks}`);
  t2.bad.forEach((x) => console.log('  ', x));
  bad += t2.bad.length;
}
if (take("Stage 2 tooling checks (J1 included)")) {
  const c4 = cli4(), c5 = cli5();
  console.log(`Stage 2 tooling checks (J1 included): ${c4.checks - c4.bad.length}/${c4.checks}; Player-boundary replay checks: ${c5.checks - c5.bad.length}/${c5.checks}`);
  [...c4.bad, ...c5.bad].forEach((x) => console.log('  ', x));
  bad += c4.bad.length + c5.bad.length;
}
if (take("acceptAny (test_irqany.mjs)")) {
  const aa = await acceptAnyUnits(), as = await acceptAnySession();
  console.log(`acceptAny (test_irqany.mjs): units ${aa.cases - aa.bad.length}/${aa.cases}; E143 session ${as.checks - as.bad.length}/${as.checks} (${as.note})`);
  [...aa.bad, ...as.bad].forEach((x) => console.log('  ', x));
  bad += aa.bad.length + as.bad.length;
}
if (take("replayer binding and Player refusals (test_lab.mjs)")) {
  const lt = labTests(), tt = trimTests();
  console.log(`replayer binding and Player refusals (test_lab.mjs): ${lt.checks - lt.bad.length}/${lt.checks}; PlaySession.trim bounds an idling session: ${tt.checks - tt.bad.length}/${tt.checks}`);
  [...lt.bad.slice(0, 20), ...tt.bad].forEach((x) => console.log('  ', x));
  bad += lt.bad.length + tt.bad.length;
}
if (take("Stage 3a open item 1, check runner, command-line parser")) {
  const c6 = cli6(), ck = await checksTests(), ar = argsTests();
  console.log(`Stage 3a open item 1 (J7, J8, J7b, NC-FMT): ${c6.checks - c6.bad.length}/${c6.checks}; check runner and check controls (the osd inputs included): ${ck.checks - ck.bad.length}/${ck.checks}; command-line parser: ${ar.checks - ar.bad.length}/${ar.checks}`);
  [...c6.bad, ...ck.bad, ...ar.bad].forEach((x) => console.log('  ', x));
  bad += c6.bad.length + ck.bad.length + ar.bad.length;
}
if (take("debug API units")) {
  const dw = watchUnits(), dsn = snapshotUnits(), dp = protocolUnits(), dl = await limitUnits(), dat = attachUnits(), dtr = traceRuleUnits();
  console.log(`debug API: watch units ${dw.checks - dw.bad.length}/${dw.checks}, snapshot units ${dsn.checks - dsn.bad.length}/${dsn.checks}, protocol units ${dp.checks - dp.bad.length}/${dp.checks}, trace-file, watch-log and stderr limits ${dl.checks - dl.bad.length}/${dl.checks}, lab-session and disasm units ${dat.checks - dat.bad.length}/${dat.checks}, trace rules and edge cases ${dtr.checks - dtr.bad.length}/${dtr.checks}`);
  [...dw.bad, ...dsn.bad, ...dp.bad, ...dl.bad, ...dat.bad, ...dtr.bad].forEach((x) => console.log('  ', x));
  bad += dw.bad.length + dsn.bad.length + dp.bad.length + dl.bad.length + dat.bad.length + dtr.bad.length;
}
// the VSC register-write trace (test_vsctrace.mjs): the units here (kind 1), on E144 (kind 2) and on E118 (kind 3);
// a session on each of six bodies
if (take("VSC register-write trace")) {
  const file = new URL('../test/test_vsctrace.mjs', import.meta.url).pathname;
  const runs = [['E144', '--units'], ['E118', '--units'], ...['E143', 'E146', 'E147', 'E137', 'E144', 'E148'].map((m) => [m, '--session'])];
  const u = await vscTraceUnits();
  console.log(`VSC register-write trace, units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  const res = await Promise.all(runs.map(([m, part]) => spawnPool(process.execPath, [file, part], { env: { ...process.env, OM_EMU_MODEL: m } })));
  for (const r of res) { console.log((r.stdout + (r.status === 0 ? '' : r.stderr)).trimEnd()); if (r.status !== 0) bad++; }
}
if (take("browser player units")) {
  const up = await unpackTests(), sh = shaTests(), yc = yccTests(), ct = controlsTests(), dr = await driverTests(), ap = await hostApiTests(), pi = await pageInputsTests();
  console.log(`browser player: unpacker (B1) ${up.checks - up.bad.length}/${up.checks}${up.skipped.length ? `, ${up.skipped.length} SKIPPED (no firmware: set OM_FW_DIR or OM_BIN)` : ''}; sha256 (B2) ${sh.checks - sh.bad.length}/${sh.checks}; ycc_to_rgb over 2^24 words (B4) ${yc.checks - yc.bad.length}/${yc.checks}; node host on a Player (B4) ${ap.checks - ap.bad.length}/${ap.checks}; B6's page inputs on a Player ${pi.checks - pi.bad.length}/${pi.checks}; playui rows ${ct.checks - ct.bad.length}/${ct.checks}; driver (B3) ${dr.checks - dr.bad.length}/${dr.checks}`);
  [...up.bad, ...up.skipped.map((x) => `SKIPPED ${x}`), ...sh.bad.slice(0, 10), ...yc.bad, ...ap.bad, ...pi.bad, ...ct.bad, ...dr.bad].forEach((x) => console.log('  ', x));
  bad += up.bad.length + up.skipped.length + sh.bad.length + yc.bad.length + ap.bad.length + pi.bad.length + ct.bad.length + dr.bad.length;
}
// The camera's own validation of an update file (test_fwcheck.mjs): the updater's function run natively on made-up files,
// one per check, on E143, E146 and E147, and on E143 on the vendor's .BIN, its no-op repack and the ND128 candidate; each
// body in a process of its own
if (take("the updater's own validation of a .BIN")) {
  const { fwcheckUnits } = await import('../test/test_fwcheck.mjs');
  const bodies = [['E143', []], ['E146', ['--quick']], ['E147', ['--quick']]], file = new URL('../test/test_fwcheck.mjs', import.meta.url).pathname;
  const runs = bodies.map(([m, more]) => spawnPool(process.execPath, [file, '--session', ...more], { env: { ...process.env, OM_EMU_MODEL: m } }));
  const fu = await fwcheckUnits(), rs = await Promise.all(runs);
  console.log(`the updater's own validation of a .BIN: units ${fu.checks - fu.bad.length}/${fu.checks}; ${rs.map((r, i) => `${bodies[i][0]} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...fu.bad, ...rs.flatMap((r, i) => (r.stdout + r.stderr).trim().split('\n').filter((l) => r.status !== 0 && !isNotRun(l)).map((l) => `${bodies[i][0]}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += fu.bad.length + rs.filter((r) => r.status !== 0).length;
}
// the tools in tools/ and bin/fw-survey.mjs on made-up files, replies and stand-in programs, the A53 oracle's scripts
// without a QEMU (test_fwtools.mjs)
if (take("firmware tools outside the lab")) {
  const { fwtoolsUnits } = await import('../test/test_fwtools.mjs');
  const ft = await fwtoolsUnits();
  console.log(`firmware tools outside the lab: ${ft.checks - ft.bad.length}/${ft.checks}`);
  ft.bad.forEach((x) => console.log('  ', x));
  bad += ft.bad.length;
}
if (take("browser player hosts")) {
  const pj = bodyTests(), rbx = await resultBoxTests(), pg = await pageTests(), cdt = await cardTests(), snb = await setnamesBinTests(), wk = await workerTests();
  console.log(`browser player hosts: request bodies ${pj.checks - pj.bad.length}/${pj.checks}; wait_result ${rbx.checks - rbx.bad.length}/${rbx.checks}; page after a stop ${pg.checks - pg.bad.length}/${pg.checks}; Card panel and session options ${cdt.checks - cdt.bad.length}/${cdt.checks}; setting names from block 2 ${snb.checks - snb.bad.length}/${snb.checks}; Worker in a node worker thread ${wk.checks - wk.bad.length}/${wk.checks}${wk.skipped.length ? `, ${wk.skipped.length} SKIPPED (no firmware: set OM_FW_DIR or OM_BIN)` : ''}`);
  [...pj.bad, ...rbx.bad, ...pg.bad, ...cdt.bad, ...snb.bad, ...wk.bad, ...wk.skipped.map((x) => `SKIPPED ${x}`)].forEach((x) => console.log('  ', x));
  bad += pj.bad.length + rbx.bad.length + pg.bad.length + cdt.bad.length + snb.bad.length + wk.bad.length + wk.skipped.length;
  parts(wk);
}
// the published site's path logic and the player's download command (bin/site.mjs, src/fw/updater.mjs)
if (take("site and download command")) {
  const { siteTests } = await import('../test/test_site.mjs');
  const st = siteTests();
  console.log(`site and download command: ${st.checks - st.bad.length}/${st.checks}`);
  st.bad.forEach((x) => console.log('  ', x));
  bad += st.bad.length;
}
// The node host over real HTTP (G-host)
if (take("Stage 3c host")) {
  const { hostTests } = await import('../test/test_host.mjs');
  const hs = await hostTests();
  console.log(`Stage 3c host (G-host: the queue under load, the status during a WAIT, one clock, the stops and signals, SIGUSR2, the order wait, the page copy, the HTTP front, a busy port): ${hs.checks - hs.bad.filter((x) => x.startsWith('[')).length}/${hs.checks}`);
  hs.bad.forEach((x) => console.log('  ', x));
  bad += hs.bad.length;
}
// the debug API's live route to a play session (F31): its units, a headless Player, bin/play.mjs over HTTP
if (take("debug API live route (F31)")) {
  const { liveUnits, liveSession, liveHost } = await import('../test/test_live.mjs');
  const lu = await liveUnits(), ls = await liveSession(), lh = await liveHost();
  console.log(`debug API live route (F31): argument checks, halt, trace filters and route units ${lu.checks - lu.bad.length}/${lu.checks}; a headless play session ${ls.checks - ls.bad.length}/${ls.checks}; the play server and --attach ${lh.checks - lh.bad.length}/${lh.checks}`);
  [...lu.bad, ...ls.bad, ...lh.bad].forEach((x) => console.log('  ', x));
  bad += lu.bad.length + ls.bad.length + lh.bad.length;
}
// the debug API's call op: its argument checks, and firmware functions called natively in two E143 play sessions;
// its mid-function forms through bin/session.mjs on E143, and on E147 in a process of its own
if (take("debug API call op")) {
  const { callUnits, callSession, callScripted } = await import('../test/test_call.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_call.mjs', import.meta.url).pathname, '--scripted'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const cu = callUnits(), cs = await callSession(), cx = await callScripted();
  const r = await rRun;
  const e147 = r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `E147: ${l.trim()}`);
  console.log(`debug API call op: argument checks and the exec trace's registers ${cu.checks - cu.bad.length}/${cu.checks}; calls in a play session against one without ${cs.checks - cs.bad.length}/${cs.checks}; mid-function calls through bin/session.mjs ${cx.checks - cx.bad.length}/${cx.checks}, E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...cu.bad, ...cs.bad, ...cx.bad, ...e147].forEach((x) => console.log('  ', x));
  bad += cu.bad.length + cs.bad.length + cx.bad.length + (r.status === 0 ? 0 : 1);
}
// the image sensor stand-in (S-SCENE): its model, and its live view in a play session with a --replay of it
if (take("scene stand-in")) {
  const { sceneUnits, renderUnits, sceneSession } = await import('../test/test_scene.mjs');
  const su = sceneUnits(), ru = renderUnits(), ss = await sceneSession();
  console.log(`scene stand-in: model ${su.checks - su.bad.length}/${su.checks}; renderFrame against its plain form ${ru.checks - ru.bad.length}/${ru.checks}; live view in play ${ss.checks - ss.bad.length}/${ss.checks}`);
  [...su.bad, ...ru.bad, ...ss.bad].forEach((x) => console.log('  ', x));
  bad += su.bad.length + ru.bad.length + ss.bad.length;
}
// no test depends on what the park looks like: the scene's and the subjects' units with another drawing of it, and no test
// that names it (test_parkfree.mjs)
if (take("the park redrawn")) {
  const { parkUnits } = await import('../test/test_parkfree.mjs'), r = parkUnits();
  console.log(`no test depends on the park: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the noise in the scene's frames and in the Bayer frames made of them (A-SCENENOISE-1)
if (take("scene noise")) {
  const { noiseUnits } = await import('../test/test_scenenoise.mjs');
  const u = noiseUnits();
  console.log(`the scene's noise: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
}
// the park of S-SCENE's presets static and moving (test_park.mjs)
if (take("the park of the scene")) {
  const { parkDrawingUnits } = await import('../test/test_park.mjs');
  const pu = parkDrawingUnits();
  console.log(`the park of the scene: ${pu.checks - pu.bad.length}/${pu.checks}`);
  pu.bad.forEach((x) => console.log('  ', x));
  bad += pu.bad.length;
}
// the race's motorcycles and track and the subjects to be added, as patterns (test_drawings.mjs)
if (take("the drawings made of shapes")) {
  const { drawingUnits } = await import('../test/test_drawings.mjs');
  const du = drawingUnits();
  console.log(`the drawings made of shapes: ${du.checks - du.bad.length}/${du.checks}`);
  du.bad.forEach((x) => console.log('  ', x));
  bad += du.bad.length;
}
// a picture of the user's own as the scene (test_scenephoto.mjs): its units here; a session on E143 (its log played back)
// and E118, a process each; the two pages in Chrome on E143, one after the other
if (take("the user's picture as the scene")) {
  const { scenePhotoUnits } = await import('../test/test_scenephoto.mjs');
  const file = new URL('../test/test_scenephoto.mjs', import.meta.url).pathname;
  const sessions = Promise.all(['E143', 'E118'].map((m) => spawnPool(process.execPath, [file, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })));
  const pu = await scenePhotoUnits(), rs = (await sessions).map((r, i) => [['E143', 'E118'][i], r]);
  for (const host of ['play', 'web']) rs.push([`${host} in Chrome`, await spawnPool(process.execPath, [file, '--browser', host], { env: { ...process.env } })]);
  console.log(`the user's picture as the scene: units ${pu.checks - pu.bad.length}/${pu.checks}; ${rs.map(([n, r]) => `${n} ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`).join('; ')}`);
  pu.bad.forEach((x) => console.log('  ', x));
  for (const [n, r] of rs) if (r.status !== 0) (r.stdout + r.stderr).trim().split('\n').forEach((l) => console.log(`   ${n}: ${l.trim()}`));
  bad += pu.bad.length + rs.filter(([, r]) => r.status !== 0).length;
}
// the live view's plane in a composite against its old form, and the frames a moving scene publishes: none in the menu
// and in playback while nothing draws, with a --replay
if (take("live view compose and publish")) {
  const { composeUnits, movedUnits, menuSession } = await import('../test/test_composefast.mjs');
  const cu = composeUnits(), mu = movedUnits(), ms = await menuSession();
  console.log(`live view compose and publish: the plane against its old form ${cu.checks - cu.bad.length}/${cu.checks}; a moving scene's frames ${mu.checks - mu.bad.length}/${mu.checks}; menu and playback in play ${ms.checks - ms.bad.length}/${ms.checks}`);
  [...cu.bad, ...mu.bad, ...ms.bad].forEach((x) => console.log('  ', x));
  bad += cu.bad.length + mu.bad.length + ms.bad.length;
}
// the OSD planes of every compositor kind against the form they had until 2026-12-24, on random planes, without firmware
if (take("the OSD planes' composite")) {
  const { osdPlaneUnits } = await import('../test/test_osdplane.mjs');
  const r = osdPlaneUnits();
  console.log(`the OSD planes' composite: against the old form ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the lab's audio output and S-SHUTTERSND: the channel and the clicks, then one open and one close click per S2 in
// play at the default drive and none at silent single (TAKE's shutter mode 2); the AF beep end to end: each half press in focus one beep on the host's audio output, S-SOUNDRES's samples
// (H-UIOUTSTART, S-AFLOCK under --camapp 1, the audio hardware), none with the beep Off or without S-AFLOCK; and on the
// default path (the AF library's own AF state), none without the AF's result or with the beep Off; not in focus there,
// the GUI's focus icon state without the confirmation and no beep; the units and S-SHUTTERSND's sessions again on E146 and E147
// (--shutter), each in a process of its own, the shutter mode word placed there by the port
if (take("audio output and the shutter sound")) {
  const { audioUnits, audioSession, afBeepSession, afBeepNativeSession, afNotInFocusSession } = await import('../test/test_audio.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_audio.mjs', import.meta.url).pathname, '--shutter'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  // the AF beep and the not-in-focus result on E146's and E147's default path (docs/hle-gaps/4.5.md 4.5.6)
  const beepRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_audio.mjs', import.meta.url).pathname, '--beep'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [`${m} AF beep`, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const au = await audioUnits(), as = await audioSession(), ab = await afBeepSession(), an = await afBeepNativeSession(), ag = await afNotInFocusSession();
  const others = [...await othersRun, ...await beepRun];
  console.log(`audio output and the shutter sound: units ${au.checks - au.bad.length}/${au.checks}; S-SHUTTERSND in play ${as.checks - as.bad.length}/${as.checks}; the AF beep end to end ${ab.checks - ab.bad.length}/${ab.checks}, on the default path ${an.checks - an.bad.length}/${an.checks}, not in focus ${ag.checks - ag.bad.length}/${ag.checks}; S-SHUTTERSND and the AF beep ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...au.bad, ...as.bad, ...ab.bad, ...an.bad, ...ag.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += au.bad.length + as.bad.length + ab.bad.length + an.bad.length + ag.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the audio hardware (--audio on): the port, the sound IC and the sink, then AUD_EXEC's play path natively on E143
if (take("audio hardware")) {
  const { audioHwUnits, audioHwSession } = await import('../test/test_audiohw.mjs');
  const hu = audioHwUnits(), hs = await audioHwSession();
  console.log(`audio hardware: units ${hu.checks - hu.bad.length}/${hu.checks}; the play path in play ${hs.checks - hs.bad.length}/${hs.checks}`);
  [...hu.bad, ...hs.bad].forEach((x) => console.log('  ', x));
  bad += hu.bad.length + hs.bad.length;
}
// two sounds at once through the SCA (A-SCA-1; test_audiohw.mjs, docs/hle-gaps/4.5.md 4.5.10): the driver's seven
// presets in the images of E143, E146 and E147, the latter two each in a process, then the mix in play on E143
if (take("two sounds at once")) {
  const { presetSession, twoSoundSession } = await import('../test/test_audiohw.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_audiohw.mjs', import.meta.url).pathname, '--presets'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const p = await presetSession(), r = await twoSoundSession();
  console.log(`two sounds at once: the presets (E143) ${p.checks - p.bad.length}/${p.checks}; in play ${r.checks - r.bad.length}/${r.checks}`);
  [...p.bad, ...r.bad].forEach((x) => console.log('  ', x));
  bad += p.bad.length + r.bad.length;
  for (const [m, q] of runs) {
    const c = await q, lines = (c.stdout + c.stderr).trim().split('\n');
    if (c.status !== 0) { console.log(`the SCA's presets (${m}): FAILED`); lines.forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// the camera application running natively (S-CAMAPP and its stand-ins): S1, S2 and the rec view in a play session
if (take("camera application (S-CAMAPP) in play")) {
  const { camappSession, heapSession, modeDialSession } = await import('../test/test_camapp.mjs');
  const ca = await camappSession(), hp = await heapSession(), md = await modeDialSession();
  console.log(`camera application (S-CAMAPP) in play: ${ca.checks - ca.bad.length}/${ca.checks}; S-HEAP over an idle: ${hp.checks - hp.bad.length}/${hp.checks}; the mode dial's positions: ${md.checks - md.bad.length}/${md.checks}`);
  [...ca.bad, ...hp.bad, ...md.bad].forEach((x) => console.log('  ', x));
  bad += ca.bad.length + hp.bad.length + md.bad.length;
}
if (take("S-HEAP over a workload, camapp 3's transactions and frames")) {
  const { heapWorkloadSession, traRoutingSession, camapp3FramesSession } = await import('../test/test_camapp.mjs');
  const hw = await heapWorkloadSession(), tr = await traRoutingSession(), fr = await camapp3FramesSession();
  console.log(`S-HEAP over a workload: ${hw.checks - hw.bad.length}/${hw.checks}; camapp 3's native transactions: ${tr.checks - tr.bad.length}/${tr.checks}; camapp 3's frames: ${fr.checks - fr.bad.length}/${fr.checks}`);
  [...hw.bad, ...tr.bad, ...fr.bad].forEach((x) => console.log('  ', x));
  bad += hw.bad.length + tr.bad.length + fr.bad.length;
}
// the frame plane's AF mode (test_camapp.mjs framePlaneSession, docs/model-survey.md finding 165): E143 keeps its AF
// bit 4; on the clamp-form bodies (fact frame_plane) S-TAKEFRAME sets 3 and S1's S-AFOSD upload gets past its mode
// test, the control's 4 stored as 0 and the upload stopping there; between them DISP_FRAME (H-DFTASK, finding 166)
// sets no plane address with its gates closed and draws the frame into its plane with them opened by hand (not on E142,
// E140, E133 and E130: no lens there). Each body in a process of its own, JOBS at once
// (E145, E129 and E132, whose plane has no AF upload: 3 held, no upload)
if (take("the frame plane's AF mode")) {
  const { framePlaneSession, PLANE_BODIES } = await import('../test/test_camapp.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_camapp.mjs', import.meta.url).pathname, 'plane'], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const others = [], queue = [...PLANE_BODIES];
  const pool = Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) { const m = queue.shift(); others.push(await one(m)); } }));
  const fp = await framePlaneSession();
  await pool;
  others.sort((x, y) => PLANE_BODIES.indexOf(x[0]) - PLANE_BODIES.indexOf(y[0]));
  console.log(`the frame plane's AF mode: E143 ${fp.checks - fp.bad.length}/${fp.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...fp.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += fp.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the settings store's group descriptors and the Super Control Panel's variants (test_scpvariant.mjs,
// docs/om1-settings-spec.md section 11; E143): the settings reference's group decode against the firmware's getter,
// the variant picker's redirect at P, iAuto (the live guide), ART and the dial's Movie (Live Control, RC, off)
if (take("the Super Control Panel's variants")) {
  const { scpGroupUnits, scpVariantSession } = await import('../test/test_scpvariant.mjs');
  const gu = await scpGroupUnits(), vs = await scpVariantSession();
  console.log(`the Super Control Panel's variants: group units ${gu.checks - gu.bad.length}/${gu.checks}; in play ${vs.checks - vs.bad.length}/${vs.checks}`);
  [...gu.bad, ...vs.bad].forEach((x) => console.log('  ', x));
  bad += gu.bad.length + vs.bad.length;
}
// CapMov_MovieRecorderSLR's add-observer methods and api_movie's start / stop watched over a camapp 2 recording
// (test_movobs.mjs, docs/hle-gaps/4.5.md 4.5; E143)
if (take("movie observers under camapp 2")) {
  const { movieObserverSession } = await import('../test/test_movobs.mjs');
  const mo = await movieObserverSession();
  console.log(`movie observers under camapp 2: ${mo.checks - mo.bad.length}/${mo.checks}`);
  mo.bad.forEach((x) => console.log('  ', x));
  bad += mo.bad.length;
}
// RECORDING_MOVIE's function direct id read from each build's function name table (fact func_movie, src/fw/facts.mjs
// funcMovie): REC twice on nine bodies, each in a process of its own, S-RELSEQ's recording started by the id, its post
// to CPU 2 answered through the body's own rings (test_movieid.mjs MOVIE_ID_BODIES, docs/hle-gaps/4.5.md 4.5.3, 4.5.4)
if (take("RECORDING_MOVIE's id per body")) {
  const { MOVIE_ID_BODIES } = await import('../test/test_movieid.mjs');
  const runs = await Promise.all(MOVIE_ID_BODIES.map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_movieid.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`RECORDING_MOVIE's id per body: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the recording's seconds on the bodies of the fact movie_second (test_movieid.mjs movieCounterSession, every ported
// body but E143, E146 and E147; docs/hle-gaps/4.3.md 4.3.77): the movie module's recorded time and time left by the
// audio record's callback (S-MOVLEFT), the REC counter redrawn each second where the screen has one, standing after
// the second REC; the control no-movframes on E144, E148, E139 and E137. Each in a process of its own
if (take("the recording's seconds per body")) {
  const { COUNTER_BODIES } = await import('../test/test_movieid.mjs');
  const jobs = [...Object.keys(COUNTER_BODIES).map((m) => [m, null]), ...['E144', 'E148', 'E139', 'E137'].map((m) => [m, 'no-movframes'])];
  const runs = await Promise.all(jobs.map(async ([m, mutant]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_movieid.mjs', import.meta.url).pathname, 'counter', ...(mutant ? [mutant] : [])], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [mutant ? `${m} (${mutant})` : m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the recording's seconds per body: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the recording's time code on the eleven bodies of the fact movie_second_timecode (test_movieid.mjs
// movieTimeCodeSession, docs/model-survey.md finding 203): with the pictures, kept at the stop, on from there at the
// next REC, drop frame over a minute; drawn on the five of TIMECODE_DRAWN, with the control no-movtimecode there. Each in
// a process
if (take("the recording's time code per body")) {
  const { TIMECODE_BODIES, TIMECODE_DRAWN } = await import('../test/test_movieid.mjs');
  const runs = await Promise.all([...TIMECODE_BODIES.map((m) => [m, null]), ...Object.keys(TIMECODE_DRAWN).map((m) => [m, 'no-movtimecode'])].map(async ([m, mutant]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_movieid.mjs', import.meta.url).pathname, 'timecode', ...(mutant ? [mutant] : [])], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [mutant ? `${m} (${mutant})` : m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the recording's time code per body: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the REC mark with the mode dial at Movie (test_movieid.mjs movieMarkSession, docs/model-survey.md finding 179): E139 with
// its counter, E145 and E129; S-RELSEQ's old order of callbacks as the control. Each in a process of its own
if (take("the REC mark at the dial's Movie")) {
  const { MARK_BODIES } = await import('../test/test_movieid.mjs');
  const runs = await Promise.all(MARK_BODIES.flatMap((m) => [[m, null], [m, 'no-moviestart']]).map(async ([m, mutant]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_movieid.mjs', import.meta.url).pathname, 'mark', ...(mutant ? [mutant] : [])], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [mutant ? `${m} (${mutant})` : m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the REC mark at the dial's Movie: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the Fn lever and the AF mode in the default session (test_fnlever.mjs, docs/hle-gaps/4.3a.md 4.3.8; E143): the idle lever
// at API_LEVER_SW_1, S-SEQSTANDBY at the standby gate, S1 with and without the half-press AF; the sequence parts' own
// StartFocus by the focus mode under control camapp 3
if (take("the Fn lever and the AF mode")) {
  const { fnLeverSession, fnLeverSequenceSession } = await import('../test/test_fnlever.mjs');
  const fl = await fnLeverSession(), fq = await fnLeverSequenceSession();
  console.log(`the Fn lever and the AF mode: ${fl.checks - fl.bad.length}/${fl.checks}; the sequence's StartFocus by the focus mode: ${fq.checks - fq.bad.length}/${fq.checks}`);
  [...fl.bad, ...fq.bad].forEach((x) => console.log('  ', x));
  bad += fl.bad.length + fq.bad.length;
}
// S-MODPOST (test_modpost.mjs): the direct posts to S-MODACK's queues the module's task would take, taken under
// camapp 3, no module queue holding a message over a long workload, a post it does not take named by the guard; the
// zoom requests of a button with the power zoom's function on E118, E120 and E130, each in a process of its own
if (take("S-MODPOST")) {
  const { modpostUnits, modpostSession } = await import('../test/test_modpost.mjs');
  const zooms = ['E118', 'E120', 'E130'].map((m) => spawnPool(process.execPath, [new URL('../test/test_modpost.mjs', import.meta.url).pathname, 'zoom'], { env: { ...process.env, OM_EMU_MODEL: m } }));
  const mu = await modpostUnits(), ms = await modpostSession();
  console.log(`S-MODPOST: units ${mu.checks - mu.bad.length}/${mu.checks}; in play ${ms.checks - ms.bad.length}/${ms.checks}`);
  [...mu.bad, ...ms.bad].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + ms.bad.length;
  for (const r of await Promise.all(zooms)) { console.log((r.stdout + r.stderr).trim()); bad += r.status === 0 ? 0 : 1; }
}
// control camapp 3 with the play module native (src/lab/playmod.mjs, docs/hle-gaps/4.8.md 4.8.11): the PLAY tasks load the
// card's picture, its header and still information natively; the view's decode runs on the pipeline block's model
// (S-IMGPIPE, docs/hle-gaps/4.8.md 4.8.13: playDecodeSession), the detail view's through its reduction unit (4.1.45)
if (take("camapp 3 with the play module native")) {
  const { playNativeSession, playDecodeSession } = await import('../test/test_camapp.mjs');
  const pn = await playNativeSession(), pd = await playDecodeSession();
  console.log(`camapp 3 with the play module native: ${pn.checks - pn.bad.length}/${pn.checks}; its view decode: ${pd.checks - pd.bad.length}/${pd.checks}`);
  [...pn.bad, ...pd.bad].forEach((x) => console.log('  ', x));
  bad += pn.bad.length + pd.bad.length;
}
// the play module native per body (test_playmod.mjs, docs/hle-gaps/4.8.md 4.8.18, 4.8.22): the view decoded after one
// shot on E143, and on E146 and E147, each in a process of its own, with the play buffer in the 512 MiB of bus DRAM;
// the EVF's view at the request's offsets with the library's prefilter row (evfPlaySession, docs/hle-gaps/4.1.md
// 4.1.49; E146's and E147's in their processes, whose main runs both sessions); the control with 384 MiB on E146
if (take("the play module native per body")) {
  const { playBodySession, evfPlaySession } = await import('../test/test_playmod.mjs');
  const othersRun = Promise.all([['E146'], ['E147'], ['E146', '--dram', '384']].map(async ([m, ...args]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_playmod.mjs', import.meta.url).pathname, ...args], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [[m, ...args].join(' '), r.status, childLines(r)];
  }));
  const pb = await playBodySession(), pe = await evfPlaySession();
  const others = await othersRun;
  console.log(`the play module native per body: E143 ${pb.checks - pb.bad.length}/${pb.checks}, its EVF ${pe.checks - pe.bad.length}/${pe.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...pb.bad, ...pe.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += pb.bad.length + pe.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// playback's index view under control camapp 3 on E143 (test_playindex.mjs, docs/hle-gaps/4.8.md 4.8.37): three
// pictures, PLAY and the main dial's -1 detent; the frame composes with each picture's thumbnail in its cell; the control
// with the page's copy undone (E146's and E147's by OM_EMU_MODEL, by hand)
if (take("playback's index view (E143)")) {
  const { playIndexSession } = await import('../test/test_playindex.mjs');
  const r = await playIndexSession(), c = await playIndexSession({ undone: true });
  console.log(`playback's index view (E143): ${r.checks - r.bad.length}/${r.checks}; the control: ${c.checks - c.bad.length}/${c.checks}`);
  [...r.bad, ...c.bad].forEach((x) => console.log('  ', x));
  bad += r.bad.length + c.bad.length;
}
// the index view and the calendar where the play module does not run natively (test_playold.mjs, docs/hle-gaps/4.8.md
// 4.8.47; S-PLAYSEQ): the pages' units, then three pictures, the index view, its cursor, the calendar and back on E143
// under camapp 1 (its states and footers against camapp 3's) and on the bodies of OLD_BODIES, each in a process of its
// own, with the control that ends request 26 as before, and on the bodies with My Clips the one of request 483 (4.8.52);
// on E118, E120 and E122 also 16 pictures through INFO and the index view, whose still information holds nothing of the
// answers between
if (take("the index view without the native play module")) {
  const { playIndexUnits, playOldSession, playOldControl } = await import('../test/test_playold.mjs');
  const OLD_BODIES = ['E144', 'E139', 'E118', 'E120', 'E122', 'E130', 'E133', 'E145'];
  const othersRun = Promise.all(OLD_BODIES.map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_playold.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const u = playIndexUnits(), r = await playOldSession(), c = await playOldControl(), others = await othersRun;
  console.log(`the index view without the native play module: the units ${u.checks - u.bad.length}/${u.checks}; E143 ${r.checks - r.bad.length}/${r.checks}, the control ${c.checks - c.bad.length}/${c.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...u.bad, ...r.bad, ...c.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + r.bad.length + c.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// a sweep of playback's keys on every body (test_playsweep.mjs, docs/hle-gaps/4.8.md 4.8.47): no screen holds the camera,
// the requests with no answer are KNOWN's, no more and no fewer, and none with the play module native; each body in a
// process of its own; the control (request 26 ended as before) on E144
if (take("playback's keys")) {
  const { SWEEP_BODIES, playSweepUnits } = await import('../test/test_playsweep.mjs');
  const sweep = async (m, ...args) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_playsweep.mjs', import.meta.url).pathname, ...args], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [[m, ...args].join(' '), r.status, (r.stdout + r.stderr).trim().split('\n')];
  };
  const u = playSweepUnits(), rs = await Promise.all([...SWEEP_BODIES.map((m) => sweep(m)), sweep('E144', '--control')]);
  console.log(`playback's keys: the units ${u.checks - u.bad.length}/${u.checks}; ${rs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...u.bad, ...rs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + rs.filter(([, rc]) => rc !== 0).length;
}
// playback's views the imgpro unit's rectangle copy writes: the index view on the EVF, the enlarged view moved, on E143,
// E146 and E147, each in a process of its own (test_playcopy.mjs, docs/hle-gaps/4.2.md 4.2.17)
if (take("playback's copied views")) {
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playcopy.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the picture of a release is the scene at that release (test_livepic.mjs, docs/hle-gaps/4.3.md 4.3.69): three presets, a
// touch release and the self-timer, each file the frame of its own scene; its size by the image aspect and playback's
// Trim and Aspect of it; camapp 1's view of it. E146, E147, E144, E118 and E129 (the last three camapp 1's alone) each
// in a process of its own
if (take("the picture of a release")) {
  const T = await import('../test/test_livepic.mjs');
  const runs = ['E146', 'E147', 'E144', 'E118', 'E129'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_livepic.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const rs = [await T.livePictureSession(), await T.pictureEditSession(), await T.standinViewSession()];
  const others = await Promise.all(runs.map(async ([m, p]) => { const c = await p; return [m, c.status, childLines(c)]; }));
  console.log(`the picture of a release: E143 ${rs.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...rs.flatMap((r) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += rs.reduce((n, r) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// playback's enlarged view under control camapp 3 on E143 (test_playzoom.mjs, docs/hle-gaps/4.8.md 4.8.40): MAIN+1 to
// two and three times, RIGHT, DOWN and back, each picture the test's own scale of the card's file; the control without
// the view decode's work buffer; a 2592 x 1944 picture's prefiltered part (E146's and E147's by OM_EMU_MODEL, by hand)
if (take("playback's enlarged view (E143)")) {
  const { playZoomSession } = await import('../test/test_playzoom.mjs');
  const r = await playZoomSession();
  console.log(`playback's enlarged view (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the same view without the play module, on E143 with control camapp 1 (test_playzoom1.mjs, docs/hle-gaps/4.8.md
// 4.8.48): the stand-ins' arithmetic against the native module's records, then MAIN+1 to two and three times, RIGHT,
// DOWN and back, the record and the picture, from the detail view after the index view and on the EVF; the controls
// without the part, with getEnlargeInfo unanswered and with the picture's place for the display; the zoom frame moved and
// enlarged as the native module answers; then on E144, on E129, whose pixels are not square, and on E122, whose OK asks
// for a face, each in a process of its own (the other bodies by OM_EMU_MODEL, by hand)
if (take("playback's enlarged view without the play module")) {
  const { zoomArithmetic, playZoomStandInSession } = await import('../test/test_playzoom1.mjs');
  const others = ['E144', 'E129', 'E122'].map((m) => spawnPool(process.execPath, [new URL('../test/test_playzoom1.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } }));
  for (const r of [zoomArithmetic(), await playZoomStandInSession()]) {
    console.log(`playback's enlarged view without the play module (E143): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  for (const r of await Promise.all(others)) {
    const lines = (r.stdout + r.stderr).trim().split('\n').slice(r.status === 0 ? 1 : 0);
    lines.forEach((l) => console.log(l));
    bad += r.status === 0 ? 0 : 1;
  }
}
// the image library's pre-reduction codes 3 in a play on E143 (test_playmod.mjs playLargeSession, H-TESTFRAME,
// docs/hle-gaps/4.1.md 4.1.48): a 3240 x 2160 picture, PLAY with the codes 1 and INFO with the codes 3 through the
// reduction unit, the job's kind 10 at the packing's fixed-taps branch, which is not taken
if (take("the play module's pre-reduction codes 3 (E143)")) {
  const { playLargeSession } = await import('../test/test_playmod.mjs');
  const r = await playLargeSession();
  console.log(`the play module's pre-reduction codes 3 (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the user's own photos in playback on E143 (test_playphoto.mjs playPhotoSession, docs/hle-gaps/4.8.md 4.8.43): a 4:2:0
// file, one above 0x80000 bytes and one of an odd size, put on the card behind web/photo.mjs's header
if (take("the user's photos in playback (E143)")) {
  const { photoUnits, playPhotoSession } = await import('../test/test_playphoto.mjs');
  const u = photoUnits(), r = await playPhotoSession();
  console.log(`the user's photos in playback (E143): the header ${u.checks - u.bad.length}/${u.checks}; in play ${r.checks - r.bad.length}/${r.checks}`);
  [...u.bad, ...r.bad].forEach((x) => console.log('  ', x));
  bad += u.bad.length + r.bad.length;
}
// pictures put on the running camera's card (test_photoput.mjs): the units, a session script on E143 here and on E146 and
// E147 each in a process of its own, and the two pages in Chrome, the card as a zip and as a whole among it (Chrome and the .BIN, else named as not run)
if (take("pictures put on the running card")) {
  const { photoputUnits, addphotoUnits, cardmoveUnits, photoputSession } = await import('../test/test_photoput.mjs');
  const othersRun = Promise.all([['E146', '--session'], ['E147', '--session'], ['E143', '--browser'], ['E143', '--move']].map(async ([m, part]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_photoput.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } });
    // (a part left out as a whole says 0/0; a marked line beside checks that ran is a part of it)
    const lines = r.stdout.split('\n'), not = lines.some(isNotRun) && (lines.some((l) => l.endsWith(': 0/0')) ? 'NOT RUN' : 'ok, in part');
    return [`${m} ${part.slice(2)}`, r.status, not, (r.stdout + r.stderr).trim().split('\n').filter((l) => !isNotRun(l) && (l.startsWith('   ') || r.status !== 0))];
  }));
  const u = await photoputUnits(), a = await addphotoUnits(), c = await cardmoveUnits(), r = await photoputSession(), others = await othersRun;
  console.log(`pictures put on the running card: units ${[u, a, c].reduce((n, x) => n + x.checks - x.bad.length, 0)}/${u.checks + a.checks + c.checks}; E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc, not]) => `${m} ${rc !== 0 ? 'FAILED' : not || 'ok'}`).join(', ')}`);
  [...u.bad, ...a.bad, ...c.bad, ...r.bad, ...others.flatMap(([m, , , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + a.bad.length + c.bad.length + r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// a movie file in playback (test_playmovie.mjs, H-MOVPSTART, docs/hle-gaps/4.8.md 4.8.46): the movie player's own
// parser reads a file built by the test, PLAY shows its thumbnail and length, and Play Movie goes to the decoder's first
// operation (4.8.54), of the lab's own movies through every picture to the end (S-VDEC, 4.8.56, 4.8.57); E146 and E147
// in a child process each
if (take("a movie file in playback (E143, E146, E147)")) {
  const { movieUnits, vdecUnits, vdecJobUnits, vdecPictureUnits, playMovieSession, playMovieDecode, playMovieForm, playMovieControl } = await import('../test/test_playmovie.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playmovie.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const rows = [movieUnits(), vdecUnits(), vdecJobUnits(), vdecPictureUnits(), await playMovieSession(), await playMovieDecode(), await playMovieForm(), await playMovieControl()];
  console.log(`a movie file in playback (E143): the built file, the decoder's registers, its header job, its pictures, in play, the lab's own movies, a file of another form, the control ${rows.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}`);
  rows.flatMap((r) => r.bad).forEach((x) => { console.log('  ', x); bad += 1; });
  for (const [m, run] of runs) {
    const r = await run;
    process.stdout.write(`${m}: ${r.stdout}${r.status === 0 ? '' : r.stderr.slice(-2000)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the controls while a movie plays (test_playmovie.mjs playMovieControls, docs/hle-gaps/4.8.md 4.8.58): pause, steps,
// search, volume and stop by the keys, a quick turn of a dial, the sound against the pictures; E146 and E147 in a child
// process each
if (take("the controls while a movie plays (E143, E146, E147)")) {
  const { playMovieControls } = await import('../test/test_playmovie.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playmovie.mjs', import.meta.url).pathname, '--controls'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const r = await playMovieControls();
  console.log(`the controls while a movie plays (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => { console.log('  ', x); bad += 1; });
  for (const [m, run] of runs) {
    const c = await run;
    process.stdout.write(`${m}: ${c.stdout}${c.status === 0 ? '' : c.stderr.slice(-2000)}`);
    if (c.status !== 0) bad += 1;
  }
}
// three minutes at 4K with sound, stepped, searched and left with MENU (test_playmovie.mjs playMovieLong,
// docs/hle-gaps/4.8.md 4.8.59); E146 and E147 in a child process each
if (take("a long movie in playback (E143, E146, E147)")) {
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playmovie.mjs', import.meta.url).pathname, '--long'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const c = await run;
    process.stdout.write(`${m}: ${c.stdout}${c.status === 0 ? '' : c.stderr.slice(-2000)}`);
    if (c.status !== 0) bad += 1;
  }
}
// Movie Edit: a still out of a 4K movie, a movie trimmed at either end (test_playmovie.mjs playMovieEdit, H-MOVESTART,
// docs/hle-gaps/4.8.md 4.8.59); E146 and E147 in a child process each
if (take("Movie Edit by the firmware's own movie editor (E143, E146, E147)")) {
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playmovie.mjs', import.meta.url).pathname, '--edit'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const c = await run;
    process.stdout.write(`${m}: ${c.stdout}${c.status === 0 ? '' : c.stderr.slice(-2000)}`);
    if (c.status !== 0) bad += 1;
  }
}
// PLAY and INFO of a file above the loader's 0x40000 bytes on E143 (test_playmod.mjs playPartsSession, H-TESTFRAME,
// docs/hle-gaps/4.1.md 4.1.51): the stream's limit, the codec's stop at it and the go on with the rest
if (take("the play module's stream in parts (E143)")) {
  const { playPartsSession } = await import('../test/test_playmod.mjs');
  const r = await playPartsSession();
  console.log(`the play module's stream in parts (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// control camapp 3 against the golden sessions (test_c3power.mjs, docs/hle-gaps/4.3a.md 4.3.6, 4.3.10): where the power-off
// stops and why, the lever's off in the components, the display switch as the firmware's own output change, the
// sequence parts' module-9 read, tokens-3b's inputs with the EVF's level drawn (A-EVFLEVEL-1, 4.3.29), the lever's off
// with no USB cable, the default (4.3.19)
if (take("camapp 3's power-off (TRA 586, the flash's stop)")) {
  const { powerOffSession, leverSession, evfSwitchSession, standbySession, tokens3bSession, noCableSession } = await import('../test/test_c3power.mjs');
  const po = await powerOffSession(), lv = await leverSession(), ev = await evfSwitchSession(), sb = await standbySession(), t3 = await tokens3bSession(), nc = await noCableSession();
  console.log(`camapp 3's power-off (TRA 586, the flash's stop): ${po.checks - po.bad.length}/${po.checks}; the lever's off in the components: ${lv.checks - lv.bad.length}/${lv.checks}; camapp 3's display switch (the firmware's own): ${ev.checks - ev.bad.length}/${ev.checks}; the standby entry's module-9 read: ${sb.checks - sb.bad.length}/${sb.checks}; tokens-3b under camapp 3: ${t3.checks - t3.bad.length}/${t3.checks}; the lever's off with no USB cable: ${nc.checks - nc.bad.length}/${nc.checks}`);
  [...po.bad, ...lv.bad, ...ev.bad, ...sb.bad, ...t3.bad, ...nc.bad].forEach((x) => console.log('  ', x));
  bad += po.bad.length + lv.bad.length + ev.bad.length + sb.bad.length + t3.bad.length + nc.bad.length;
}
// the GUI's wait for an awaited event (B7) against the event storm guard (test_b7defer.mjs, docs/hle-gaps/4.3.md 4.3.21)
if (take("the GUI's wait for an awaited event against the storm guard")) {
  const { deferSession } = await import('../test/test_b7defer.mjs');
  const mute = spawnPool(process.execPath, [new URL('../test/test_b7defer.mjs', import.meta.url).pathname, '--mute'], { env: { ...process.env, OM_EMU_MODEL: 'E120' } });
  const d = await deferSession(), m = await mute;
  console.log(`the GUI's wait for an awaited event against the storm guard: ${d.checks - d.bad.length}/${d.checks}`);
  d.bad.forEach((x) => console.log('  ', x));
  console.log((m.stdout + m.stderr).trim());
  bad += d.bad.length + (m.status === 0 ? 0 : 1);
}
// camapp 3's menu background with the play module on, and the histogram unit per INFO display (test_menubg.mjs,
// docs/hle-gaps/4.3.md 4.3.22)
if (take("camapp 3's menu background (the play module on)")) {
  const { menuBackgroundSession, histDisplaySession } = await import('../test/test_menubg.mjs');
  const m = await menuBackgroundSession(), h = await histDisplaySession();
  console.log(`camapp 3's menu background (the play module on): ${m.checks - m.bad.length}/${m.checks}; the histogram unit per INFO display: ${h.checks - h.bad.length}/${h.checks}`);
  [...m.bad, ...h.bad].forEach((x) => console.log('  ', x));
  bad += m.bad.length + h.bad.length;
}
// the keys queue and keys lose under camapp 3 (test_c3keys.mjs, docs/hle-gaps/4.3.md 4.3.26): the raw HDMI report
// refused without the HDMI port, queue's slide as a touch release, the arrow keys' functions after changeMode
if (take("camapp 3's raw HDMI report")) {
  const { hdmiSwitchSession, touchShutterSession, arrowRulesSession } = await import('../test/test_c3keys.mjs');
  const hs = await hdmiSwitchSession(), ts = await touchShutterSession(), ar = await arrowRulesSession();
  console.log(`camapp 3's raw HDMI report: ${hs.checks - hs.bad.length}/${hs.checks}; queue's touch as a touch release: ${ts.checks - ts.bad.length}/${ts.checks}; the arrow keys' functions after changeMode: ${ar.checks - ar.bad.length}/${ar.checks}`);
  [...hs.bad, ...ts.bad, ...ar.bad].forEach((x) => console.log('  ', x));
  bad += hs.bad.length + ts.bad.length + ar.bad.length;
}
// camapp 3's end states that differ from camapp 1's: the menu's entry in lab time and the switch from the Super Control
// Panel (test_c3ends.mjs, docs/hle-gaps/4.3.md 4.3.27)
if (take("camapp 3's menu entry against camapp 1's")) {
  const { menuEntrySession, scpSwitchSession } = await import('../test/test_c3ends.mjs');
  const me = await menuEntrySession(), sc = await scpSwitchSession();
  console.log(`camapp 3's menu entry against camapp 1's: ${me.checks - me.bad.length}/${me.checks}; camapp 3's switch from the Super Control Panel: ${sc.checks - sc.bad.length}/${sc.checks}`);
  [...me.bad, ...sc.bad].forEach((x) => console.log('  ', x));
  bad += me.bad.length + sc.bad.length;
}
// the VSC's histogram unit in play (test_hist.mjs, docs/hle-gaps/4.2.md 4.2.7): the live histogram with S-SCENE's live
// view and playback's four histograms from the unit's bins, without and with --cpu2 native; the EVF switch under a run
if (take("the VSC's histogram unit in play")) {
  const { histLiveSession, histInfoSession, histEvfSession } = await import('../test/test_hist.mjs');
  const hl = await histLiveSession(), hi = await histInfoSession(), he = await histEvfSession();
  console.log(`the VSC's histogram unit in play: the live histogram ${hl.checks - hl.bad.length}/${hl.checks}; playback's ${hi.checks - hi.bad.length}/${hi.checks}; the EVF switch under a run ${he.checks - he.bad.length}/${he.checks}`);
  [...hl.bad, ...hi.bad, ...he.bad].forEach((x) => console.log('  ', x));
  bad += hl.bad.length + hi.bad.length + he.bad.length;
}
// the VSC's highlight and shadow unit in a composite, and the camera's warning in the live view and in playback (TFT,
// EVF) on E143, E146 and E147, each in a process of its own (test_hilight.mjs, docs/hle-gaps/4.2.md 4.2.10)
if (take("the VSC's highlight unit")) {
  const { hilightUnits } = await import('../test/test_hilight.mjs');
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_hilight.mjs', import.meta.url).pathname, ...(m === 'E147' ? ['--units'] : []), '--session', '--evf', '--evf-live'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const hu = await hilightUnits();
  console.log(`the VSC's highlight unit: ${hu.checks - hu.bad.length}/${hu.checks}`);
  hu.bad.forEach((x) => console.log('  ', x));
  bad += hu.bad.length;
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the plane the GUI has the graphics processor draw into (IMG2, format 3), and Live GND's screen on E146 and E147 (TFT,
// EVF, whose plane is scaled), each in a process of its own (test_lvgnd.mjs, docs/hle-gaps/4.2.md 4.2.14, 4.2.28)
if (take("the plane the GPU draws")) {
  const { lvgndUnits, lvgndScaled } = await import('../test/test_lvgnd.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_lvgnd.mjs', import.meta.url).pathname, '--session', '--evf', '--shot'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [what, lu] of [['the plane the GPU draws', await lvgndUnits()], ['that plane scaled', await lvgndScaled()]]) {
    console.log(`${what}: ${lu.checks - lu.bad.length}/${lu.checks}`);
    lu.bad.forEach((x) => console.log('  ', x));
    bad += lu.bad.length;
  }
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// C3D, the module that has the GPU draw the GUI's wheels, dials and lines, on the OM-1's board: its words by rule, the
// lab's painter, and its requests on E143, E146 and E147, Color Creator on E143 and E147 and Profile Select on E147,
// on the monitor and in the viewfinder, and Color Creator in E137's, E144's and E148's viewfinder on the C3D core's model,
// each in a process of its own (test_c3d.mjs, docs/hle-gaps/4.2.md 4.2.19, 4.2.28)
if (take("C3D's requests")) {
  const { c3dRuleUnits, c3dDrawUnits, profileUnits } = await import('../test/test_c3d.mjs');
  const runs = [['E143', '--session'], ['E146', '--session'], ['E147', '--session'], ['E143', '--wheel'], ['E147', '--wheel'], ['E143', '--wheel-evf'], ['E147', '--profile'], ['E147', '--profile-evf'],
    ...['E137', 'E144', 'E148'].map((m) => [m, '--core-evf'])].map(([m, part]) =>
    [m, spawnPool(process.execPath, [new URL('../test/test_c3d.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [what, du] of [["C3D's pictures", await c3dDrawUnits()], ["Profile Select's drawing", await profileUnits()]]) {
    console.log(`${what}: ${du.checks - du.bad.length}/${du.checks}`);
    du.bad.forEach((x) => console.log('  ', x));
    bad += du.bad.length;
  }
  const ru = await c3dRuleUnits();
  console.log(`the C3D module's rules: ${ru.checks - ru.bad.length}/${ru.checks}`);
  ru.skipped.forEach((m) => notRun(`the C3D module's rules on ${m}`, 'its main block is not unpacked'));
  ru.bad.forEach((x) => console.log('  ', x));
  bad += ru.bad.length;
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the EVF's two-field scan (EVF Frame Rate High) in a composite, and its screens against Normal's on E143, E146 and E147,
// each in a process of its own (test_evffields.mjs, docs/hle-gaps/4.2.md 4.2.14)
if (take("the EVF's two-field scan")) {
  const { evfFieldsUnits } = await import('../test/test_evffields.mjs');
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_evffields.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const fu = await evfFieldsUnits();
  console.log(`the EVF's two-field scan: ${fu.checks - fu.bad.length}/${fu.checks}`);
  fu.bad.forEach((x) => console.log('  ', x));
  bad += fu.bad.length;
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the same unit in the kind-2 and kind-3 compositor, firmware-free, and the camera's warning on those bodies (TFT, and the
// EVF on E144 and E122), each in a process of its own (test_hilight2.mjs, docs/model-survey.md finding 181)
if (take("the kind-2 and kind-3 highlight unit")) {
  const { hilight2Units } = await import('../test/test_hilight2.mjs');
  const runs = ['E144', 'E148', 'E139', 'E140', 'E142', 'E122'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_hilight2.mjs', import.meta.url).pathname, '--session', ...(m === 'E144' || m === 'E122' ? ['--evf'] : [])], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const hu = hilight2Units();
  console.log(`the kind-2 and kind-3 highlight unit: ${hu.checks - hu.bad.length}/${hu.checks}`);
  hu.bad.forEach((x) => console.log('  ', x));
  bad += hu.bad.length;
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the EVF's OSD level on kinds 2 and 3, firmware-free, and the menu on E122's and E144's EVF and TFT, each body in a
// process of its own (test_evflevel2.mjs, docs/model-survey.md finding 181)
if (take("the kind-2 and kind-3 OSD level")) {
  const { evfLevel2Units } = await import('../test/test_evflevel2.mjs');
  const runs = ['E122', 'E144'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_evflevel2.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const lu = evfLevel2Units();
  console.log(`the kind-2 and kind-3 OSD level: ${lu.checks - lu.bad.length}/${lu.checks}`);
  lu.bad.forEach((x) => console.log('  ', x));
  bad += lu.bad.length;
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the mode dial's ART and SCN selections in the EVF of the E144 family (an IMG plane in format 3 under the scaler), and
// the C3D task's command forms, and the same plane on the screen of E122's lever and on E118's and E125's Color Creator,
// each body in a process of its own (test_evfselect.mjs, docs/hle-gaps/4.2.md 4.2.17 and 4.2.28, docs/model-survey.md
// finding 212)
if (take("the EVF's mode selections")) {
  const { evfSelectUnits, evfTimerUnits } = await import('../test/test_evfselect.mjs');
  const runs = [['E125'], ['E130'], ['E140'], ['E144'], ['E122', '--colour'], ['E118', '--creator'], ['E125', '--creator'], ['E122', '--timer'], ['E120', '--timer']].map(([m, part = '--session']) => [m, spawnPool(process.execPath, [new URL('../test/test_evfselect.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [what, su] of [["C3D's commands", evfSelectUnits()], ["the display's step timer", await evfTimerUnits()]]) {
    console.log(`the EVF's mode selections, ${what}: ${su.checks - su.bad.length}/${su.checks}`);
    parts(su);
    su.bad.forEach((x) => console.log('  ', x));
    bad += su.bad.length;
  }
  for (const [m, run] of runs) {
    const r = await run;
    console.log(`${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// peaking, from the application's key to the outline in the composite, on E143, E146 and E147 (and the EVF of E143 and
// E147, and an HDMI monitor), each in a process of its own (test_peaking.mjs, docs/hle-gaps/4.2.md 4.2.16 and 4.2.22)
if (take("peaking (the VSC's unit and the key)")) {
  const file = new URL('../test/test_peaking.mjs', import.meta.url).pathname;
  const runs = [['E143', '--units', '--session'], ['E143', '--evf'], ['E143', '--fields'], ['E143', '--control'], ['E146', '--session'], ['E146', '--evf', '--fields'], ['E147', '--units', '--session'], ['E147', '--evf', '--fields'], ['E143', '--hdmi'], ['E146', '--hdmi'], ['E147', '--hdmi']]
    .map(([m, ...args]) => [`${m} ${args.join(' ')}`, spawnPool(process.execPath, [file, ...args], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [name, run] of runs) {
    const r = await run;
    console.log(`${name}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// peaking on the kind-2 VSC: the unit on E144's board, the key's requests by rule on every body, and the key in the live
// view on nine bodies (and the EVF of E144 and E139), each in a process of its own (test_peaking2.mjs, A-PEAK-2,
// S-LVPEAKING, docs/hle-gaps/4.2.md 4.2.22)
if (take("peaking on the kind-2 VSC (A-PEAK-2, S-LVPEAKING)")) {
  const { peaking2Units } = await import('../test/test_peaking2.mjs');
  const file = new URL('../test/test_peaking2.mjs', import.meta.url).pathname, pu = peaking2Units();
  console.log(`the kind-2 peaking unit: ${pu.checks - pu.bad.length}/${pu.checks}`);
  pu.bad.forEach((x) => console.log('  ', x));
  bad += pu.bad.length;
  const runs = [['E144', '--rule'], ['E144', '--session', '--control'], ['E144', '--evf'], ['E139', '--session'], ['E139', '--evf'], ['E148', '--session'], ['E130', '--session'], ['E134', '--session'],
    ['E125', '--session'], ['E137', '--session'], ['E140', '--session'], ['E142', '--session']]
    .map(([m, ...args]) => [`${m} ${args.join(' ')}`, spawnPool(process.execPath, [file, ...args], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [name, run] of runs) {
    const r = await run;
    console.log(`${name}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// peaking on the kind-3 VSC: the lab's outline against the image engine's own program, and the key in the live view, each
// body in a process of its own (test_peaking3.mjs, S-ENGPEAK, S-LVPEAKING, docs/hle-gaps/4.2.md 4.2.26)
if (take("peaking on the kind-3 VSC (S-ENGPEAK)")) {
  const file = new URL('../test/test_peaking3.mjs', import.meta.url).pathname;
  for (const [name, run] of ['E122', 'E118', 'E120'].map((m) => [m, spawnPool(process.execPath, [file], { env: { ...process.env, OM_EMU_MODEL: m } })])) {
    const r = await run;
    console.log(r.status === 0 ? childSaid(r) : `${name}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the AF frame's plane over the live view on the kind-2 VSC under camapp 3: the unit on E144's board, and S1's frame on four
// bodies, on E144 beside the peaking, each in a process of its own (test_afplane2.mjs, A-AFPLANE-2, docs/hle-gaps/4.2.md
// 4.2.26)
if (take("the AF frame on the kind-2 VSC (A-AFPLANE-2)")) {
  const { afPlane2Units } = await import('../test/test_afplane2.mjs');
  const file = new URL('../test/test_afplane2.mjs', import.meta.url).pathname, au = afPlane2Units();
  console.log(`the kind-2 AF frame's plane by hand: ${au.checks - au.bad.length}/${au.checks}`);
  au.bad.forEach((x) => console.log('  ', x));
  bad += au.bad.length;
  const runs = [['E144', '--session', '--peaking'], ['E144', '--evf'], ['E139', '--session'], ['E134', '--evf'], ['E130', '--session']]
    .map(([m, ...args]) => [`${m} ${args.join(' ')}`, spawnPool(process.execPath, [file, ...args], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [name, run] of runs) {
    const r = await run;
    console.log(`${name}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// the imgpro unit's model (S-IMGPRO) on a bare machine; the firmware's driver on it runs in camapp 3 above
if (take("the imgpro unit (S-IMGPRO)")) {
  const { imgproUnits, imgproOldUnits, imgproImages } = await import('../test/test_imgpro.mjs');
  const iu = imgproUnits(), ou = imgproOldUnits(), im = await imgproImages();
  console.log(`the imgpro unit (S-IMGPRO), its units: ${iu.checks - iu.bad.length}/${iu.checks}; the older boards' layout: ${ou.checks - ou.bad.length}/${ou.checks}; both in the images: ${im.checks - im.bad.length}/${im.checks}`);
  for (const r of [iu, ou, im]) { r.bad.forEach((x) => console.log('  ', x)); bad += r.bad.length; }
}
// unit 11's model (S-IMGPRO11) on a bare machine; its window code (H-WINDOW) on E143, E146 and E147, the firmware's
// driver natively on it and the run's probe under OM_EMU_REC_WB=run (E143) in a process of its own; the run's probe
// on E146 and E147 (4.3.25), each in a process of its own
if (take("unit 11 (S-IMGPRO11)")) {
  const { imgpro11Units, requestUnits, stillEncodeUnits, stillUnits } = await import('../test/test_imgpro11.mjs');
  const iu = imgpro11Units(), su = stillUnits();
  console.log(`unit 11 (S-IMGPRO11), its units: ${iu.checks - iu.bad.length}/${iu.checks}; unit 12 and the still mode (S-IMGPRO12, S-PIPESTILL): ${su.checks - su.bad.length}/${su.checks}`);
  [...iu.bad, ...su.bad].forEach((x) => console.log('  ', x));
  bad += iu.bad.length + su.bad.length;
  const eu = stillEncodeUnits(), qu = requestUnits();
  console.log(`the still's measuring pass (S-STILLMEAS): ${eu.checks - eu.bad.length}/${eu.checks}; the library's request as data: ${qu.checks - qu.bad.length}/${qu.checks}`);
  [...eu.bad, ...qu.bad].forEach((x) => console.log('  ', x));
  bad += eu.bad.length + qu.bad.length;
  const rRun = spawnPool(process.execPath, [new URL('../test/test_imgpro11.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const wbRuns = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_imgpro11.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n');
  for (const re of [/^unit 11's window code/, /^the resizers' program copy/, /^unit 11's driver natively/]) console.log(lines.find((l) => re.test(l)) ?? `${re.source.slice(1)}: FAILED`);
  if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `unit 11: ${l.trim()}`)); bad += 1; }
  for (const [m, run] of wbRuns) {
    const b = await run;
    const bl = (b.stdout + b.stderr).trim().split('\n');
    console.log(bl.find((l) => /^the still's run under/.test(l)) ?? `the still's run under OM_EMU_REC_WB=run (${m}): FAILED`);
    if (b.status !== 0) { childLines(b).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// the image library's requests by kind (test_imgkinds.mjs, docs/hle-gaps/4.3.md 4.3.121): the table of kinds on each body, the
// requests as data, the noise reduction's model on a small frame (S-RAWNR), and the probe on E143's menu, on and off
if (take("the image library's requests by kind")) {
  const { kindRules, requestKinds, rawNoiseUnits, watchSession } = await import('../test/test_imgkinds.mjs');
  const parts = [kindRules(), requestKinds(), rawNoiseUnits(), await watchSession()];
  console.log(`the image library's requests: the table of kinds, the requests, the noise reduction, --image-requests ${parts.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}`);
  parts.flatMap((r) => r.bad).forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, r) => n + r.bad.length, 0);
  // (a body with 19 kinds, whose numbers from 6 on are E143's plus one)
  // (and one without a dispatch, which refuses the option)
  for (const m of ['E144', 'E118']) {
    const e = await spawnPool(process.execPath, [new URL('../test/test_imgkinds.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    const lines = (e.stdout + e.stderr).trim().split('\n');
    console.log(`${m}: ${lines[0]}`);
    if (e.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// the local tone correction unit's model (S-IMGSAT) on a bare machine; the firmware's driver on it runs in playback's
// colour edits (test_coloredit.mjs)
if (take("the local tone correction unit (S-IMGSAT)")) {
  const { imgsatUnits } = await import('../test/test_imgsat.mjs');
  const iu = imgsatUnits();
  console.log(`the local tone correction unit (S-IMGSAT), its units: ${iu.checks - iu.bad.length}/${iu.checks}`);
  iu.bad.forEach((x) => console.log('  ', x));
  bad += iu.bad.length;
}
// the image engine's emulator (src/dev/fenykl/, atx's fenykl ported) on its recorded words, and E137's own jobs on it
// through the firmware's wrapper, setter, status and finisher (host/dspjob.mjs; test_fenykl.mjs --jobs, its process,
// which runs the word units again before the jobs)
if (take("the image engine's emulator and E137's jobs")) {
  const { fenyklWordUnits } = await import('../test/test_fenykl.mjs');
  const wu = fenyklWordUnits();
  console.log(`the port on fenykl's recorded words: ${wu.checks - wu.bad.length}/${wu.checks}`);
  wu.bad.forEach((x) => console.log('  ', x));
  bad += wu.bad.length;
  const r = await spawnPool(process.execPath, [new URL('../test/test_fenykl.mjs', import.meta.url).pathname, '--jobs'], { env: { ...process.env, OM_EMU_MODEL: 'E137' } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(lines.find((l) => /^E137's image engine jobs/.test(l)) ?? "E137's image engine jobs: FAILED");
  if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `fenykl: ${l.trim()}`)); bad += 1; }
}
// the one-slot engine of E122, E118 and E120 (docs/model-survey.md finding 204): the copy through the firmware's wrapper,
// setter, start and IRQ 106 handler (test_fenykl.mjs --copy), each in a process of its own
if (take("the one-slot image engine's copy (E122, E118, E120)")) {
  const runs = await Promise.all(['E122', 'E118', 'E120'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_fenykl.mjs', import.meta.url).pathname, '--copy'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  for (const [m, r] of runs) {
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => l.startsWith(`${m}'s image engine copy`)) ?? `${m}'s image engine copy: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// CPU 1 natively without a native CPU 2 (--cpu1 native, H-CPU1ALONE) on E137, E144 and E148: its start, the command
// loop, calls posted to it with the menu key beside it, and the refusals (test_cpu1_alone.mjs, a process per body)
// E139 and E142: refused by name
const cpu1Alone = async (code) => {
  const r = await spawnPool(process.execPath, [new URL('../test/test_cpu1_alone.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: code } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(lines.find((l) => l.startsWith(`${code}'s CPU 1:`)) ?? `${code}'s CPU 1: FAILED`);
  childLines(r).forEach((l) => console.log('  ', `cpu1: ${l.trim()}`));
  return r.status === 0 ? 0 : 1;
};
if (take("E137's CPU 1")) {
  bad += await cpu1Alone('E137');
}
if (take("E144's CPU 1")) {
  bad += await cpu1Alone('E144');
}
if (take("E148's CPU 1")) {
  bad += await cpu1Alone('E148');
}
if (take("E139's CPU 1")) {
  bad += await cpu1Alone('E139');
}
if (take("E142's CPU 1")) {
  bad += await cpu1Alone('E142');
}
// the pipeline block's and the JPEG codec's model (S-IMGPIPE) on a bare machine and the lab's baseline JPEG decoder
// against the independent one; the firmware's driver on the model runs in playDecodeSession above
if (take("the baseline JPEG decoder")) {
  const { jpegUnits, imgpipeUnits, decodedFitUnits } = await import('../test/test_imgpipe.mjs');
  const ju = jpegUnits(), pu = imgpipeUnits(), du = await decodedFitUnits();
  console.log(`the baseline JPEG decoder: ${ju.checks - ju.bad.length}/${ju.checks}; the pipeline block (S-IMGPIPE), its units: ${pu.checks - pu.bad.length}/${pu.checks}; the IMG edge guard's decode frames: ${du.checks - du.bad.length}/${du.checks}`);
  [...ju.bad, ...pu.bad, ...du.bad].forEach((x) => console.log('  ', x));
  bad += ju.bad.length + pu.bad.length + du.bad.length;
}
// the TAKE probe (--take probe): TAKE_FUNC and TAKE_FUNC_CP natively, the record of a start, a live view, S1, S2, the
// menu and a mode change under camapp 1 and 2; off by default
if (take("the TAKE probe (S-TAKEREQ, S-TAKECAM, S-TAKEUSF) in play")) {
  const { takeSession } = await import('../test/test_take.mjs');
  const tk = await takeSession();
  console.log(`the TAKE probe (S-TAKEREQ, S-TAKECAM, S-TAKEUSF) in play: ${tk.checks - tk.bad.length}/${tk.checks}`);
  tk.bad.forEach((x) => console.log('  ', x));
  bad += tk.bad.length;
}
// the release route to TAKE_EXEC (test_take_release.mjs, --take probe round 2: H-TAKEMAIN, S-THRTAKEOVER): under
// camapp 3 without the probe the sequence parts refuse S1 at their guard, under camapp 1 with it S1 reaches nothing
// (camapp 3 with the probe: focusSession, below)
if (take("the release route to TAKE_EXEC (H-TAKEMAIN, S-THRTAKEOVER) in play")) {
  const { releaseSession } = await import('../test/test_take_release.mjs');
  const rs = await releaseSession();
  console.log(`the release route to TAKE_EXEC (H-TAKEMAIN, S-THRTAKEOVER) in play: ${rs.checks - rs.bad.length}/${rs.checks}`);
  rs.bad.forEach((x) => console.log('  ', x));
  bad += rs.bad.length;
}
// the release route, round 2 (test_take_release.mjs focusSession, --take probe round 3: H-TAKEFOCUS): under camapp 3
// TAKE_FOCUS runs natively, S1's take request goes through RdyFcsRdy1..3; with --cpu2 native (round 4: H-CAMINIT,
// H-EXPINIT) TAKE_EXPOSE's request reaches EXP_MOVIE, which waits for the frame events; S2's DISPLAY commands go in the
// DISPLAY task's order (S-DISPQ's queue) and its idle goes on past the power manager's sub-CPU command 0x14, which
// S-SCPUDEV takes (docs/hle-gaps/4.7.md 4.7.6)
if (take("the release route, rounds 2 and 4")) {
  const { focusSession } = await import('../test/test_take_release.mjs');
  const fs = await focusSession();
  console.log(`the release route, rounds 2 and 4: TAKE_FOCUS and EXP (H-TAKEFOCUS, H-EXPINIT) in play: ${fs.checks - fs.bad.length}/${fs.checks}`);
  fs.bad.forEach((x) => console.log('  ', x));
  bad += fs.bad.length;
}
// the TAKE probe's native route (test_take_native.mjs, --take native, docs/hle-gaps/4.1.md 4.1.28 to 4.1.32), at the
// default lever: two full shots with TAKE_MAIN's own take-ready (the AF's result and end by S-FCSREQ) and stop,
// S-TAKEAE for TAKE_EXPOSE's frame-bound work and S-TAKEPIC's capture before TAKE_MAIN; the through start at the menu's close and the
// return from playback (S-FCSREQ, S-TAKECAM's through end, H-TAKEMOV) and a shot after each; REC at Movie started and
// stopped by TAKE natively, after the power-on and after the menu's close (S-THRREADY at the dial's change); a power-on
// in movie mode (S-THRREADY at TAKE_FUNC's through start, the mutant no-thrready; on E146 and E147 too, 4.1.41); the
// power lever's off and a power-on (TAKE_FUNC_CP's stop: BC_EXEC command 1, the lens's camera-off; the mutant
// bc-completion-all); REC at P (docs/hle-gaps/4.3.md 4.3.50: HIGHRES on E143 and E146, RECORDING_MOVIE on E147 and on
// E143 and E146 with MODE_CUSTOM_SW_2 at REC, started and stopped, 4.3.63; the mutant thrready-cp-only);
// the controls (the mutants no-fcsresult, no-takeae, no-fcsreq, no-throughend, no-thrready, no-exposeshoot
// against the start's events, and --take stand-in's S-TAKERDY route); E146 and E147 each in a process of
// its own under control camapp 3 with CPUs 2 and 3 native, at their lever's SW_2 (docs/hle-gaps/4.1.md 4.1.34), S2 on
// TAKE_MAIN's still states as on E143 (4.1.35); the still with S1 released during it on all three, E143's in a process
// of its own
if (take("the TAKE native route (S-TAKEAE, S-FCSREQ, S-TAKEPIC before TAKE_MAIN) in play")) {
  const { nativeSession, throughSession, nativeControl } = await import('../test/test_take_native.mjs');
  const runs = [['E143', ['still']], ...['E146', 'E147'].map((m) => [m, ['session', 'through', 'still', 'control']])].map(([m, parts]) => [m === 'E143' ? `${m} ${parts}` : m,
    spawnPool(process.execPath, [new URL('../test/test_take_native.mjs', import.meta.url).pathname, ...parts], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const ns = await nativeSession(), nt = await throughSession(), nc = await nativeControl();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the TAKE native route (S-TAKEAE, S-FCSREQ, S-TAKEPIC before TAKE_MAIN) in play: ${ns.checks - ns.bad.length}/${ns.checks}; the through start ${nt.checks - nt.bad.length}/${nt.checks}; the controls ${nc.checks - nc.bad.length}/${nc.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ns.bad, ...nt.bad, ...nc.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ns.bad.length + nt.bad.length + nc.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
if (take("the TAKE native route: REC, power off and on")) {
  const { recSession, recAtPSession, powerSession } = await import('../test/test_take_native.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_take_native.mjs', import.meta.url).pathname, 'rec', 'recp', 'power'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const nr = await recSession(), nq = await recAtPSession(), np = await powerSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the TAKE native route: REC, power off and on: REC at Movie ${nr.checks - nr.bad.length}/${nr.checks}; REC at P ${nq.checks - nq.bad.length}/${nq.checks}; power off and on ${np.checks - np.bad.length}/${np.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...nr.bad, ...nq.bad, ...np.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += nr.bad.length + nq.bad.length + np.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the AF's result at a half press through the AF library's own report entry and end (test_afnative.mjs, S-FCSREQ,
// docs/hle-gaps/4.4.md 4.4.19): in focus and not, TAKE_FOCUS's own event, relays and AF state, the lens's reported
// distance, the AF frame the library draws itself (S-AFOSD off); the mutants afosd-native, fcs-reply-first, fcs-untold and no-fcsresult; E146 and E147 each in a process of its own
if (take("the AF's result through the AF library")) {
  const { afNativeSession } = await import('../test/test_afnative.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_afnative.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const af = await afNativeSession();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)]; }));
  console.log(`the AF's result through the AF library: ${af.checks - af.bad.length}/${af.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...af.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += af.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the AF maker-note fill natively (test_afinfo.mjs, docs/hle-gaps/4.3.md 4.3.94): the AF point in the shot's record and
// in the file, moved, in C-AF and MF, ten words poked; its control, the fill answered as before; E146 and E147 each in a
// process of its own
if (take("the AF maker-note fill natively")) {
  const { afInfoSession } = await import('../test/test_afinfo.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_afinfo.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const ai = await afInfoSession();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)]; }));
  console.log(`the AF maker-note fill natively: ${ai.checks - ai.bad.length}/${ai.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ai.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ai.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// every tag of a picture's file against the shot's record by the body's own tag lists, with the tags each fill left,
// stored and changed (test_exiftie.mjs, docs/hle-gaps/4.3.md 4.3.98); its control, one offset of six lists moved; E146
// and E147 each in a process of its own
if (take("every tag against the shot's record")) {
  const { tieUnits, tieSession } = await import('../test/test_exiftie.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_exiftie.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = await tieUnits(), s = await tieSession(), fails = [...u.bad, ...s.bad.map((x) => `E143: ${x}`)], states = [];
  for (const [m, p] of runs) { const r = await p; states.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`); if (r.status !== 0) fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  console.log(`every tag against the shot's record: lists ${u.checks - u.bad.length}/${u.checks}, E143 ${s.checks - s.bad.length}/${s.checks}, ${states.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += fails.length;
}
// the same on the bodies before the OM-1 (test_exifold.mjs, docs/model-survey.md findings 211 and 221): the tag lists of
// the 16 and TAKE's fills by the two rules, here; a file of each is read in its card session (card and file
// system, test_storage.mjs) but for E139 and E140, which have none and take a picture here in a process of their own;
// the E118 family's fills after the focus point was moved and at every setting's values, and at these on one body of
// each form of the other rule (E144; E130; E145, without a mount), a process a body
if (take("the older bodies' Exif")) {
  const { foldUnits } = await import('../test/test_exifold.mjs');
  const runs = [['E139', '--session'], ['E140', '--session'], ['E118', '--points'], ['E120', '--points'], ['E122', '--points'], ['E144', '--points'], ['E130', '--points'], ['E145', '--points']].map(([m, what]) => [m, spawnPool(process.execPath, [new URL('../test/test_exifold.mjs', import.meta.url).pathname, what], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = await foldUnits(), fails = [...u.bad], states = [];
  for (const [m, p] of runs) { const r = await p; states.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`); if (r.status !== 0) fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  console.log(`the older bodies' Exif: lists and fills ${u.checks - u.bad.length}/${u.checks}, ${states.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += fails.length;
}
// a phone's position (S-PHONEPOS) and the camera's attitude in the file (test_position.mjs, docs/hle-gaps/4.3.md 4.3.98):
// the packet, the places by rule, the GPS IFD of nine pictures, two tilts and the satellite sign;
// E146, E147, E144, E148 and E145 each in a process of its own
if (take("position and attitude in the file")) {
  const { positionUnits, positionRules, positionSession } = await import('../test/test_position.mjs');
  const runs = ['E146', 'E147', 'E144', 'E148', 'E145'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_position.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = positionUnits(), r3 = await positionRules(), s = await positionSession(), fails = [...u.bad, ...r3.bad, ...s.bad.map((x) => `E143: ${x}`)], states = [];
  for (const [m, p] of runs) { const r = await p; states.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`); if (r.status !== 0) fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  console.log(`position and attitude in the file: units ${u.checks - u.bad.length}/${u.checks}, rules ${r3.checks - r3.bad.length}/${r3.checks}, E143 ${s.checks - s.bad.length}/${s.checks}, ${states.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += fails.length;
}
// AF Mode's last choice, the starry sky AF (its NAND area, S-FSNAND, by rule), and C-AF, whose AF ends at the library's
// stop (S-FCSREQ), S2 with a picture at both (test_afmodes.mjs, docs/hle-gaps/4.4.md 4.4.19), with two controls; E146
// and E147 each in a process of its own
if (take("the starry sky AF and C-AF")) {
  const { starUnits, afModesSession } = await import('../test/test_afmodes.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_afmodes.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const su = starUnits(), am = await afModesSession();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)]; }));
  console.log(`the starry sky AF and C-AF: the area's rule ${su.checks - su.bad.length}/${su.checks}, ${am.checks - am.bad.length}/${am.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...su.bad, ...am.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + am.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// iAUTO's exposure plan: the program of the start scene, S2 with an Exif exposure (test_iauto.mjs, S-EXPOSE), with a
// control; E118, E120 and E122 each in a process of its own
if (take("iAUTO's exposure plan")) {
  const { sceneStartUnits } = await import('../test/test_iauto.mjs');
  const runs = ['E118', 'E120', 'E122'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_iauto.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const iu = sceneStartUnits();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)]; }));
  console.log(`iAUTO's exposure plan: the start scene's rule ${iu.checks - iu.bad.length}/${iu.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...iu.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += iu.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// Silent Single, the electronic shutter, on TAKE_MAIN's still states (test_silentshot.mjs, docs/hle-gaps/4.3.md 4.3.71):
// two shots at drive 30 give two pictures, the capture's event 0x100 bit 0x400 ending StlTake, and a mechanical shot
// the readout's; the mutant no-rsevent (the lab before) stays in StlTake; E146 and E147 each in a process of its own
if (take("Silent Single")) {
  const { silentSession } = await import('../test/test_silentshot.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_silentshot.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const ss = await silentSession();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`Silent Single: two shots, a mechanical one, MENU and PLAY, with a control: ${ss.checks - ss.bad.length}/${ss.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ss.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ss.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// after a self timer's release (test_selftimer.mjs, docs/hle-gaps/4.3.md 4.3.111): at 2 s, 12 s, custom and the silent
// 2 s PLAY opens and the next S1 and S2 and a touch release take their pictures; the mutant no-rsevent holds all three
// after the silent one; E146 and E147 each in a process of its own (the other bodies by OM_EMU_MODEL, by hand)
if (take("after a self timer's release")) {
  const { selftimerSession } = await import('../test/test_selftimer.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_selftimer.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const r = await selftimerSession();
  const others = await Promise.all(runs.map(async ([m, p]) => { const c = await p; return [m, c.status, (c.stdout + c.stderr).trim().split('\n')]; }));
  console.log(`after a self timer's release: PLAY, the next shot and a touch, with a control: ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// no body IS fault after a shot (test_isfault.mjs, S-TAKEBC's command 23, docs/hle-gaps/4.7.md 4.7.58): BC's fault byte,
// the panel's S-IS status and its picture before and after S2, the control bc23-native with the fault and the same
// file; E146 and E147 each in a process of its own
if (take("no body IS fault after a shot")) {
  const { isFaultSession } = await import('../test/test_isfault.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_isfault.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const fs1 = await isFaultSession();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`no body IS fault after a shot, with a control: ${fs1.checks - fs1.bad.length}/${fs1.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...fs1.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += fs1.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// a burst drive's S2 with TAKE_PROXY native (test_takeproxy.mjs, H-TAKEPROXY and S-UHSCAP, docs/hle-gaps/4.3.md 4.3.72):
// SH1 set through the drive's group, S2 held: several pictures with their files, TAKE_PROXY's own reply to TAKE_MAIN's
// command 0x80000000, TAKE_MAIN back in state 0, then a single shot; the same at SH2, also held 2.5 s (4.3.87), with
// its two controls (4.3.78); the control no-takeproxy stops at that request; Pro Capture SH1 with its control
// (4.3.78); E143 here, E146 and E147 each in a process of its own
if (take("TAKE_PROXY and a burst (H-TAKEPROXY, S-UHSCAP)")) {
  const { burstSession, burstControl, burstSh2, burstSh2Long, burstSh2Controls, burstProCapture, burstProCaptureControl } = await import('../test/test_takeproxy.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_takeproxy.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const bs = await burstSession(), bc = await burstControl(), b2 = await burstSh2(), l2 = await burstSh2Long(), c2 = await burstSh2Controls(), bp = await burstProCapture(), cp = await burstProCaptureControl();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`TAKE_PROXY and a burst (H-TAKEPROXY, S-UHSCAP): SH1 ${bs.checks - bs.bad.length}/${bs.checks}, the control ${bc.checks - bc.bad.length}/${bc.checks}, SH2 ${b2.checks - b2.bad.length}/${b2.checks}, held past EXP's 2 s ${l2.checks - l2.bad.length}/${l2.checks}, its controls ${c2.checks - c2.bad.length}/${c2.checks}, Pro Capture SH1 ${bp.checks - bp.bad.length}/${bp.checks}, its control ${cp.checks - cp.bad.length}/${cp.checks}${others.map(([m, rc]) => `; ${m} ${rc === 0 ? 'passed' : 'FAILED'}`).join('')}`);
  [...bs.bad, ...bc.bad, ...b2.bad, ...l2.bad, ...c2.bad, ...bp.bad, ...cp.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += bs.bad.length + bc.bad.length + b2.bad.length + l2.bad.length + c2.bad.length + bp.bad.length + cp.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// Live ND's still (test_livend.mjs, S-NDSUM, docs/hle-gaps/4.3.md 4.3.100): the frames' mean and the job's window without
// firmware, the rules, ND8's eight frames in one file whose maker note says 3 and 8, the largest step, the job's two
// failures and the setting off; each session on E143, E146 and E147 in a process of its own
if (take("Live ND (S-NDSUM)")) {
  const { ndUnits, ndRules } = await import('../test/test_livend.mjs');
  const runs = ['session', 'steps', 'controls'].flatMap((k) => ['E143', 'E146', 'E147'].map((m) => [`${m} ${k}`, spawnPool(process.execPath, [new URL('../test/test_livend.mjs', import.meta.url).pathname, k], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const parts = [['units', await ndUnits()], ['rules', await ndRules()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`Live ND (S-NDSUM): ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc, lines]) => `; ${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// Live ND in the live view (test_ndlive.mjs, A-NDLV-1, docs/hle-gaps/4.2.md 4.2.20): the frames' mean without firmware, the
// rule, a moving chart whose squares go with LV Simulation on and stay with it off, and the mutant nd-lvsharp; E143 here,
// E146 and E147 each in a process of its own
if (take("Live ND in the live view (A-NDLV-1)")) {
  const { ndLiveUnits, ndLiveRules, ndLiveSession, ndLiveControl } = await import('../test/test_ndlive.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_ndlive.mjs', import.meta.url).pathname, 'session', 'control'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [['units', ndLiveUnits()], ['rules', await ndLiveRules()], ['LV Simulation', await ndLiveSession()], ['the control', await ndLiveControl()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`Live ND in the live view (A-NDLV-1): ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc]) => `; ${m} ${rc === 0 ? 'passed' : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// Live GND's still (test_livegnd.mjs, S-GNDSUM, docs/hle-gaps/4.3.md 4.3.106): the filter and the jobs' windows
// without firmware, the rules, and on E146 and E147, each in a process of its own, GND8, GND4 and GND2 on a grey
// scene, measured in their files against a picture without the filter, with the controls
if (take("Live GND (S-GNDSUM)")) {
  const { gndUnits, gndRules } = await import('../test/test_livegnd.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_livegnd.mjs', import.meta.url).pathname, 'session', 'twice', 'controls'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [['units', gndUnits()], ['rules', await gndRules()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`Live GND (S-GNDSUM): ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc]) => `; ${m} ${rc === 0 ? 'passed' : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// LIVE COMP and LIVE TIME with readouts (test_livecomp.mjs, S-LIVECOMP and S-LIVEEXP, docs/hle-gaps/4.3.md 4.3.107): the
// merge of frames and the job's window without firmware, the rule, a moving light's trail in the one file and the
// count and picture on the screen as they grow, a still scene's brightness, the frame times off the half seconds, the
// light of all of LIVE TIME's readouts in its file; each session on E143, E146 and E147 in a process of its own, the longest first
if (take("LIVE COMP and LIVE TIME (S-LIVEEXP)")) {
  const { compUnits, compRules } = await import('../test/test_livecomp.mjs');
  const runs = ['steps', 'comp', 'still', 'time'].flatMap((k) => ['E143', 'E146', 'E147'].map((m) => [`${m} ${k}`, spawnPool(process.execPath, [new URL('../test/test_livecomp.mjs', import.meta.url).pathname, k], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const parts = [['units', compUnits()], ['the rule', await compRules()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`LIVE COMP and LIVE TIME (S-LIVEEXP): ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc, lines]) => `; ${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// The image engine's DSP core and its programs (test_ndsp.mjs, docs/hle-gaps/4.6.md 4.6.41): bundles made in the test, the
// programs decoded, those of the jobs 2, 9, 18 and 19 run on small frames against formulas, with controls; E143 here (2 and
// 9), E146 and E147 each in a process of its own
if (take("the image engine's DSP programs")) {
  const { ndspUnits, ndspPrograms, ndspJobs } = await import('../test/test_ndsp.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_ndsp.mjs', import.meta.url).pathname, 'programs', 'jobs'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [['units', ndspUnits()], ['the programs', ndspPrograms()], ['the jobs', ndspJobs()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`the image engine's DSP programs: ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc]) => `; ${m} ${rc === 0 ? 'passed' : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// The DSP's jobs as functions (src/dev/ndsp/jobs.mjs and beside it, test_dspjobs.mjs, docs/hle-gaps/4.6.md 4.6.43) against the
// user's own programs on the interpreter, byte for byte, with controls; each body in a process of its own
if (take("the image engine's DSP jobs as functions")) {
  const rs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_dspjobs.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the image engine's DSP jobs as functions: ${rs.map(([m, r]) => `${m} ${r.status === 0 ? 'passed' : 'FAILED'}`).join('; ')}`);
  for (const [m, r] of rs) if (r.status !== 0) { (r.stdout + r.stderr).trim().split('\n').forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad++; }
}
// --dsp model (src/lab/dspmodel.mjs, H-DSPMODEL, docs/hle-gaps/4.6.md 4.6.41): Live ND, LIVE COMP and Live GND with the DSP's own
// programs beside the stand-ins (test_ndsp.mjs ndspModel), each body in a process of its own
if (take("--dsp model: the DSP's programs in a session")) {
  const rs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_ndsp.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`--dsp model: the DSP's programs in a session: ${rs.map(([m, r]) => `${m} ${r.status === 0 ? 'passed' : 'FAILED'}`).join('; ')}`);
  for (const [m, r] of rs) if (r.status !== 0) { (r.stdout + r.stderr).trim().split('\n').forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad++; }
}
// Noise Reduction's dark frame (test_darkframe.mjs, A-IMGRAW-2, A-HOTPIX-1, docs/hle-gaps/4.3.md 4.3.108): the hot
// pixels without firmware, TAKE_MAIN's rule, 8 s with it AUTO and OFF, Live ND's dark frames, the shots after an ART
// bracket's and a multiple exposure's, a High Res Shot's on a tripod, a shot given up during one, the job's gain below ISO
// 200 in the .ORF (4.3.120), whose request decides on it, OM_EMU_REC_WB=off and an ART bracket below ISO 200, three
// controls; E143 here, E146 and E147 each in a process of its own
if (take("Noise Reduction's dark frame")) {
  const { dfUnits, dfRule, dfStill, dfNd, dfModes, dfTripod, dfGivenUp, dfGain, dfRoutes, dfControl } = await import('../test/test_darkframe.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_darkframe.mjs', import.meta.url).pathname, 'rule', 'still', 'nd', 'modes', 'tripod', 'gain', 'routes', 'control'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [['units', dfUnits()], ['the rule', await dfRule()], ['8 s', await dfStill()], ['Live ND', await dfNd()], ['the modes', await dfModes()], ['High Res Shot', await dfTripod()], ['given up', await dfGivenUp()], ['the gain', await dfGain()], ['its routes', await dfRoutes()], ['the control', await dfControl()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`Noise Reduction's dark frame: ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc]) => `; ${m} ${rc === 0 ? 'passed' : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// the live view's and a movie's white balance in a scene whose light has a colour (test_livewb.mjs, S-WBFRAME, A-WBMOV-1,
// docs/hle-gaps/4.3.md 4.3.125): WB_MOV on a frame of the lab's, its steps and its rest, the menu, a replay; the settings'
// own gains; a recording and its file, one-touch white balance's measurement in a movie; the mutants no-livewb and
// no-wbframe the controls. E143, E146 and E147, and with S-WBMOVOLD E137, E144 and E148, each in a process of its own
if (take("the live view's white balance")) {
  const runs = await Promise.all(['E143', 'E146', 'E147', 'E137', 'E144', 'E148'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_livewb.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the live view's white balance: ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// the scene's light with a colour (test_scenelight.mjs, S-SCENEWB, H-IMGPRECON, docs/hle-gaps/4.3.md 4.3.117): the picture's
// cast without firmware, the evaluation's scale by rule, auto white balance under 2850 K and 7500 K, a one-touch
// measurement and the picture with it, the .ORF and the picture with all its detail in that light, the mutant no-scenewb the control, the cast of HDR1, Live ND, a multiple exposure,
// a focus stack, both High Res Shots and a shot with a dark frame, a shot's record taken again; E143 here, E146 and E147 each in a process
// of its own
if (take("the scene's light and the white balance")) {
  const { slUnits, slRule, slAuto, slTouch, slFiles, slControl, slRoutes, slStale } = await import('../test/test_scenelight.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_scenelight.mjs', import.meta.url).pathname, 'rule', 'auto', 'touch', 'files', 'control', 'routes', 'stale'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [['units', slUnits()], ['the rule', await slRule()], ['auto', await slAuto()], ['one-touch', await slTouch()], ['the files', await slFiles()], ['the control', await slControl()], ['the other ways', await slRoutes()], ['a record again', await slStale()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`the scene's light and the white balance: ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc]) => `; ${m} ${rc === 0 ? 'passed' : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// an HDR bracketing series, HDR1 and HDR2 (test_hdrshot.mjs, docs/hle-gaps/4.3.md 4.3.73, 4.3.79, 4.3.109): MODE_BRACKET_HDR at 3
// frames, 2.0 EV (E143 also 5 frames) gives a file a frame at the series' exposures; HDR1 and HDR2 one file of their four
// frames, twice in a session, and at RAW + JPEG an .ORF of the second beside it; the mutant no-recprepro (no reply, no file) and the setting off (one still) the controls;
// E146 and E147 each in a process of its own
if (take("HDR bracketing and HDR1 in play")) {
  const { seriesSession, mergeSession, rawSession, controlSession } = await import('../test/test_hdrshot.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_hdrshot.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [await seriesSession(), await mergeSession(), await rawSession(), await controlSession()];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)]; }));
  console.log(`HDR bracketing and HDR1 in play: the series, the merges, RAW + JPEG, the controls ${parts.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...parts.flatMap((r) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, r) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// the pipeline block's raw programs (test_imgraw.mjs imgrawUnits, docs/hle-gaps/4.3.md 4.3.89, 4.3.108): the levelling
// and the sum of Bayer frames, which a multiple exposure's combination runs, and an exposure less its dark frame
if (take("the pipeline block's raw programs")) {
  const { imgrawUnits } = await import('../test/test_imgraw.mjs');
  const r = imgrawUnits();
  console.log(`the pipeline block's raw programs (S-IMGPIPE, A-IMGRAW-1, A-IMGRAW-2): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// Multiple Exposure (test_multiexp.mjs, docs/hle-gaps/4.3.md 4.3.80): two shots of two frames make one file, recorded at
// the application's Mode 4097 request from the sum REC_IMAGE makes of their Bayer frames (S-RAWSCENE, 4.3.89), with
// Auto Gain on E143 too; the setting written without the menu
// (the first shot's own file) and the mode off (a file a shot) the controls; the rec view shows the first frame, then the
// combination; the live view under the frame's overlay after the first shot (A-IMGLEVEL-1); the menu's ART BKT (4.3.109), and
// Overlay with a RAW file to its picture (4.8.60); E146 and E147 each in a process of its own
if (take("Multiple Exposure in play")) {
  const { multiUnits, controlSession, pairSession, cleanedSession, twiceSession, viewSession, aloneSession, burstSession, overlaySession, menuSession } = await import('../test/test_multiexp.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_multiexp.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [multiUnits(), await controlSession(), await pairSession(), await cleanedSession(), await twiceSession(), await viewSession(), await aloneSession(), await burstSession(), await overlaySession(), await menuSession()];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)]; }));
  console.log(`Multiple Exposure in play: the units, the mode off, the pairs, the noise reduction, its two passes, the rec view, the shot alone, SH1 and silent Sequential, the overlay, the menu ${parts.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...parts.flatMap((r) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, r) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// the ART bracket (test_artbkt.mjs, docs/hle-gaps/4.3.md 4.3.80, 4.3.109): one shot, one record request of Mode 4106, a file in
// each picture mode of TAKE's list, and one .ORF at RAW + JPEG; the bracket off (one file) the control; E146 and E147 each in a process of its own
if (take("the ART bracket in play")) {
  const { artUnits, bracketSession, silentSession, rawSession, controlSession } = await import('../test/test_artbkt.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_artbkt.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [artUnits(), await bracketSession(), await silentSession(), await rawSession(), await controlSession()];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)]; }));
  console.log(`the ART bracket in play: the units, three modes on, the same in silent Sequential, at RAW + JPEG, the bracket off ${parts.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...parts.flatMap((r) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, r) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// Focus BKT on TAKE_MAIN's still states (test_focusbkt.mjs, docs/hle-gaps/4.3.md 4.3.74): BC_EXEC command 25 with token
// 62 answered, the next picture's still request, REC_EXEC_MAIN's command 19, then three pictures at three focus
// positions of the lens and a series that ends at the far end of its range (docs/hle-gaps/4.4.md 4.4.15); the mutants
// no-bkt62, lens-stuck and no-focusplan stop before the second picture; E146 and E147 each in a process of its own
if (take("Focus BKT's series to its second frame")) {
  const { focusBktSession } = await import('../test/test_focusbkt.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_focusbkt.mjs', import.meta.url).pathname, 'bkt'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const fb = await focusBktSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`Focus BKT's series: ${fb.checks - fb.bad.length}/${fb.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...fb.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += fb.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// Focus Stacking's arithmetic alone (test_focusdsp.mjs, docs/hle-gaps/4.3.md 4.3.123): the DSP's jobs 3 to 7, the block
// search and the lab's scale on small planes, no firmware; and the jobs against the programs of the user's own
if (take("Focus Stacking's arithmetic")) {
  const { focusDspUnit, focusDspPrograms } = await import('../test/test_focusdsp.mjs'), parts = [focusDspUnit(), await focusDspPrograms()];
  const r = { checks: parts[0].checks + parts[1].checks, bad: parts.flatMap((p) => p.bad) };
  console.log(`Focus Stacking's arithmetic: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// Focus Stacking (test_focusbkt.mjs focusStackSession, docs/hle-gaps/4.4.md 4.4.15, 4.3.md 4.3.105): the frames at the
// plan's focus positions, eight and five, each with its file, then the merge's one, sharp in every depth (S-FOCUSDEV,
// 4.3.123); a merge of one frame alone, the control, is not; at RAW + JPEG the merge is a JPEG; five with hot pixels;
// three with S2 let go in the first frame, whose merge follows by itself. E146 and E147 each in a process of its own;
// and S-LENSMCU's focus group and optics (4.7.73), no firmware
if (take("Focus Stacking to its merge")) {
  const { focusStackSession, focusLensUnit, lensOpticsUnit } = await import('../test/test_focusbkt.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_focusbkt.mjs', import.meta.url).pathname, 'stack'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = focusLensUnit(), o = lensOpticsUnit(), fs = await focusStackSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`Focus Stacking to its merge: ${fs.checks - fs.bad.length}/${fs.checks}; the lens's focus group ${u.checks - u.bad.length}/${u.checks}, its optics ${o.checks - o.bad.length}/${o.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...u.bad, ...o.bad, ...fs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + o.bad.length + fs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the numbers of a camera owner's files (test_evidence.mjs, docs/owner-evidence.md, docs/hle-gaps/4.3.md 4.3.120): what
// bin/evidence.mjs prints of a made-up picture and settings text, with no serial number or name; the lab's own settings
// text; the lens's place and range in the maker note of the lab's stills. E146 and E147 each in a process of its own
if (take("The numbers of an owner's files")) {
  const { noteUnits, settingUnits, settingFile, noteSession } = await import('../test/test_evidence.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_evidence.mjs', import.meta.url).pathname, 'settings', 'session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const parts = [['the maker note', noteUnits()], ['the settings', settingUnits()], ['the lab\'s settings', await settingFile()], ['the lab\'s stills', await noteSession()]];
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`The numbers of an owner's files: ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}${others.map(([m, rc]) => `; ${m} ${rc === 0 ? 'passed' : 'FAILED'}`).join('')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// High Res Shot from the REC key (test_highres.mjs, docs/hle-gaps/4.3.md 4.3.75): TAKE_EXEC 18 is TAKE_MAIN's, and
// one picture is on the card after the twelve frames' merge (its files: the handheld blocks below); controls: no
// merge (the mutant takepic-no-hand), which ends at its first pipeline job (H-ISEQ, 4.3.85), the ISEQ tasks not started (the mutant no-iseq), the request not noted (the mutant takepic-no-highres), and High Res Shot
// off again, one ordinary picture; the rules that find the tasks on E143, E146 and E147; tripod mode
// (TAKE_EXEC 11 and seven 12s, 4.3.93) to its one JPEG on the card, composed by S-HIRESCOMP (4.3.97) with detail finer
// than a pixel, which it has not without the sensor's shifts (4.3.102; the shifts by the IS controller's model on
// E143), and at RAW alone to one .ORI (4.3.118); E146 and E147 in processes of their own, the sessions that write the file
// (1.3 GB each) one at a time
if (take("High Res Shot (TAKE_EXEC 18)")) {
  const { highResUnits, highResRules, highResSession, highResTripod, highResDrive, highResFile } = await import('../test/test_highres.mjs');
  const run = (m, ...parts) => spawnPool(process.execPath, [new URL('../test/test_highres.mjs', import.meta.url).pathname, ...parts], { env: { ...process.env, OM_EMU_MODEL: m } });
  const runs = ['E146', 'E147'].map((m) => [m, run(m, 'session', 'tripod')]);
  const hu = await highResUnits(), hr = await highResRules(), hs = await highResSession(), ht = await highResTripod(), hd = await highResDrive(), hf = await highResFile();
  for (const m of ['E146', 'E147']) { const f = run(m, 'file'); await f; runs.push([`${m}'s file`, f]); }
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`High Res Shot (TAKE_EXEC 18): the request ${hu.checks - hu.bad.length}/${hu.checks}; the tasks' rules ${hr.checks - hr.bad.length}/${hr.checks}; in play ${hs.checks - hs.bad.length}/${hs.checks}; tripod mode ${ht.checks - ht.bad.length}/${ht.checks}, the sensor's shifts ${hd.checks - hd.bad.length}/${hd.checks}; its file ${hf.checks - hf.bad.length}/${hf.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...hu.bad, ...hr.bad, ...hs.bad, ...ht.bad, ...hd.bad, ...hf.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += hu.bad.length + hr.bad.length + hs.bad.length + ht.bad.length + hd.bad.length + hf.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// High Res Shot on a tripod as RAW + JPEG (test_highres.mjs raw; docs/hle-gaps/4.3.md 4.3.103): .JPG, .ORF and .ORI on the
// card, the .ORF's strip decoding to the composed frame and the .ORI's to the first. A process a body, one at a time (each holds two frames of 81 million pixels)
if (take("High Res Shot as RAW + JPEG")) {
  const rs = [];
  for (const m of ['E143', 'E146', 'E147']) { const r = await spawnPool(process.execPath, [new URL('../test/test_highres.mjs', import.meta.url).pathname, 'raw'], { env: { ...process.env, OM_EMU_MODEL: m } }); rs.push([m, r.status, (r.stdout + r.stderr).trim().split('\n')]); }
  console.log(`High Res Shot as RAW + JPEG: ${rs.map(([m, rc, l]) => `${m} ${rc === 0 ? l[0].split(': ').at(-1) : 'FAILED'}`).join(', ')}`);
  for (const [m, rc, l] of rs) if (rc !== 0) { bad++; l.forEach((x) => console.log(`   ${m}: ${x.trim()}`)); }
}
// A saved picture with all its detail, --jpeg full (test_jpegfull.mjs, docs/hle-gaps/4.3.md 4.3.113): the encoder and the
// drawing without firmware; the codec's tables and its rate function on every body, and that function run against the
// lab's; lines a pixel wide in the files of SF, F and N by refs/jpeg.mjs, and (control) none with --jpeg blocks; a series; two
// cards of different qualities, RAW + JPEG's preview and HDR merges.
// E146, E147, E142 and E118 in processes of their own, one at a time (1 GB each)
if (take("a picture's file with all its detail")) {
  const { jpegFullUnits, jpegFullRules, jpegFullSession, jpegFullSeries, jpegFullKinds } = await import('../test/test_jpegfull.mjs');
  const parts = [['units', await jpegFullUnits()], ['rules', await jpegFullRules()], ['in play', await jpegFullSession()], ['a series', await jpegFullSeries()], ['two cards, RAW + JPEG, HDR', await jpegFullKinds()]], others = [];
  for (const m of ['E146', 'E147', 'E142', 'E118']) {
    const r = await spawnPool(process.execPath, [new URL('../test/test_jpegfull.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    others.push([m, r.status, (r.stdout + r.stderr).trim().split('\n')]);
  }
  console.log(`a picture's file with all its detail: ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join('; ')}; ${others.map(([m, rc, l]) => `${m} ${rc === 0 ? l[0].split(': ').at(-1) : 'FAILED'}`).join(', ')}`);
  [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, l]) => (rc === 0 ? [] : l.map((x) => `${m}: ${x.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// High Res Shot on a tripod on the bodies before the OM-1 under control camapp 1 (test_hiresold.mjs,
// docs/model-survey.md finding 218): the composition in their pitches and the refusals by name without firmware, the
// rules on the 19 bodies, and one press for one file of the body's own size on E139 and E144; control: E139's file
// without the sensor's shifts (the mutant hires-noshift). Then what is on beside it: on E148 the self timer, a
// sequential drive and REC_IMAGE's brackets refused by name, on E134 the brackets, and the file on the second card
// (S-SASICFILE). A process a body, one at a time (1.5 GB each)
if (take("High Res Shot before the OM-1")) {
  const { hiresOldUnits, hiresOldRules } = await import('../test/test_hiresold.mjs');
  const parts = [['units', await hiresOldUnits()], ['the rules', await hiresOldRules()]], rs = [];
  for (const [m, ...what] of [['E139', 'session'], ['E144', 'session'], ['E148', 'units', 'cases'], ['E134', 'units', 'cases']]) { const r = await spawnPool(process.execPath, [new URL('../test/test_hiresold.mjs', import.meta.url).pathname, ...what], { env: { ...process.env, OM_EMU_MODEL: m } }); rs.push([m, r.status, (r.stdout + r.stderr).trim().split('\n')]); }
  console.log(`High Res Shot before the OM-1: ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}; ${rs.map(([m, rc, l]) => `${m} ${rc === 0 ? l.map((x) => x.split(': ').at(-1)).join(' and ') : 'FAILED'}`).join(', ')}`);
  for (const [, r] of parts) { bad += r.bad.length; r.bad.forEach((x) => console.log('  ', x)); }
  for (const [m, rc, l] of rs) if (rc !== 0) { bad++; l.forEach((x) => console.log(`   ${m}: ${x.trim()}`)); }
}
// A still computed from its Bayer frame, OM_EMU_REC_WB=develop (test_imgdev.mjs, docs/hle-gaps/4.3.md 4.3.122): the stages
// and their chain without firmware; on E143 patches in the file against the frame's sites through the firmware's own
// tables, the chart's places, RAW files, the converter (a stop) and two cards with two qualities; E146 and E147 the
// patches alike. One session at a time (1.2 GB each)
if (take("a still computed from its Bayer frame")) {
  for (const [m, ...parts] of [['E143', 'session', 'shots', 'scenes'], ['E146', 'session'], ['E147', 'session']]) {
    const r = await spawnPool(process.execPath, [new URL('../test/test_imgdev.mjs', import.meta.url).pathname, ...parts], { env: { ...process.env, OM_EMU_MODEL: m } });
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.join('; ') || `a still computed from its Bayer frame (${m}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// The handheld High Res Shot's alignment (test_homography.mjs, docs/hle-gaps/4.3.md 4.3.123): the A53's program, the
// search before it and the luma as functions. No firmware
if (take("handheld High Res Shot's alignment")) {
  const { homographyUnits } = await import('../test/test_homography.mjs'), r = await homographyUnits();
  console.log(`handheld High Res Shot's alignment: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// The same without unit 11 in the request (test_imgdev.mjs directSession, docs/hle-gaps/4.3.md 4.3.126): a multiple
// exposure's sum on each of the three; on E146 and E147 a still after REC_RAWNR, its black levels, and one marked as
// cleaned
if (take("a still developed without unit 11")) {
  for (const m of ['E143', 'E146', 'E147']) {
    const r = await spawnPool(process.execPath, [new URL('../test/test_imgdev.mjs', import.meta.url).pathname, 'direct'], { env: { ...process.env, OM_EMU_MODEL: m } });
    console.log((r.stdout + r.stderr).trim().split('\n').find((l) => /^\S.*: \d+\/\d+$/.test(l)) ?? `a still developed without unit 11 (${m}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// The handheld High Res Shot's merge (test_hireshand.mjs, docs/hle-gaps/4.3.md 4.3.104): the jobs' records, the mean and the
// steps' order without firmware; the rule on the 19 bodies; one press, twelve frames, one JPEG, twice, with the merged
// frame the frames' mean; controls: two frames without a transform (the mutant handcomp-lost), a merge that never ends
// (handcomp-fail); a frame moved and one of another scene through the alignment, and a focus stack between two such shots
// (4.3.123). E146 and E147 in processes of their own, one session at a time (1.5 GB each)
if (take("handheld High Res Shot's merge")) {
  const { handUnits, handRules, handFile, handRun, handAlign, handStack } = await import('../test/test_hireshand.mjs');
  const parts = [['the merge', await handUnits()], ['its rule', await handRules()], ['in play', await handFile()], ['under OM_EMU_REC_WB=run', await handRun()], ['its alignment', await handAlign()], ['with a focus stack between', await handStack()]], others = [];
  for (const m of ['E146', 'E147']) {
    const r = await spawnPool(process.execPath, [new URL('../test/test_hireshand.mjs', import.meta.url).pathname, 'file', 'run', 'align', 'stack'], { env: { ...process.env, OM_EMU_MODEL: m } });
    others.push([m, r.status, (r.stdout + r.stderr).trim().split('\n')]);
  }
  console.log(`handheld High Res Shot's merge: ${parts.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join('; ')}; ${others.map(([m, , l]) => `${m}: ${l.at(-1)}`).join('; ')}`);
  const lines = [...parts.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, l]) => (rc === 0 ? [] : l.map((x) => `${m}: ${x.trim()}`)))];
  lines.forEach((x) => console.log('  ', x));
  bad += parts.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// High Res Shot's other RAW files (test_hiresraw.mjs, docs/hle-gaps/4.3.md 4.3.118): handheld at RAW + JPEG, RAW alone, 14
// bits on E146 and E147, and the second slot, alone and with the first; each card's files read back; controls: a strip of
// 14 bits is none of 12, RAW alone on two cards ends by name. A process a body, one at a time (up to 2 GB each)
if (take("High Res Shot's RAW files")) {
  const { hiresRawUnits } = await import('../test/test_hiresraw.mjs'), u = await hiresRawUnits(), rs = [];
  for (const m of ['E143', 'E146', 'E147']) { const r = await spawnPool(process.execPath, [new URL('../test/test_hiresraw.mjs', import.meta.url).pathname, 'files'], { env: { ...process.env, OM_EMU_MODEL: m } }); rs.push([m, r.status, (r.stdout + r.stderr).trim().split('\n')]); }
  console.log(`High Res Shot's RAW files: 14 bits and the records ${u.checks - u.bad.length}/${u.checks}; ${rs.map(([m, rc, l]) => `${m} ${rc === 0 ? l[0].split(': ').at(-1) : 'FAILED'}`).join(', ')}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  for (const [m, rc, l] of rs) if (rc !== 0) { bad++; l.forEach((x) => console.log(`   ${m}: ${x.trim()}`)); }
}
// The same shot with the BC driver native on S-ISMCU (test_hireshand.mjs handMoves, docs/hle-gaps/4.7.md 4.7.73): the
// sensor's eleven moves on the wire are the firmware's table's, and the merge's request has the sums of what the
// controller reports; the control ismcu-no-step: sums of 0. E146 and E147 in processes of their own
if (take("the handheld High Res Shot's moves")) {
  const { handMoves } = await import('../test/test_hireshand.mjs');
  const r = await handMoves(), others = [];
  for (const m of ['E146', 'E147']) {
    const p = await spawnPool(process.execPath, [new URL('../test/test_hireshand.mjs', import.meta.url).pathname, 'moves'], { env: { ...process.env, OM_EMU_MODEL: m } });
    others.push([m, p.status, (p.stdout + p.stderr).trim().split('\n')]);
  }
  console.log(`the handheld High Res Shot's moves: ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, , l]) => `${m}: ${l.at(-1)}`).join('; ')}`);
  [...r.bad, ...others.flatMap(([m, rc, l]) => (rc === 0 ? [] : l.map((x) => `${m}: ${x.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// S-DISPQ's queue (test_dispq.mjs, docs/hle-gaps/4.1.md 4.1.9): the discipline's order without firmware, and under
// control camapp 3 PLAY at the start's end: task 168's synchronous cmd 4, sent while cmd 15 waits, kept and run after
// it, its reply to its own queue; PLAY shows No Picture; control: the dispq-at-once mutant stops at depth 1
if (take("S-DISPQ's queue")) {
  const { dispqUnits, dispqSession } = await import('../test/test_dispq.mjs');
  const du = await dispqUnits(), ds = await dispqSession();
  console.log(`S-DISPQ's queue: the discipline ${du.checks - du.bad.length}/${du.checks}; in play (camapp 3, PLAY at the start's end) ${ds.checks - ds.bad.length}/${ds.checks}`);
  [...du.bad, ...ds.bad].forEach((x) => console.log('  ', x));
  bad += du.bad.length + ds.bad.length;
}
// S-HEAP's opt-in fill (test_heapfill.mjs, FIDELITY-NOTES.md 7.1): the option's forms without firmware; on E143 with
// OM_HEAP_FILL=deadbeef every block handed out and taken back over 5 s of idle reads the fill; control: without it
if (take("S-HEAP's fill")) {
  const { heapFillUnits, heapFillSession } = await import('../test/test_heapfill.mjs');
  const hu = heapFillUnits(), hs = await heapFillSession();
  console.log(`S-HEAP's fill: the option ${hu.checks - hu.bad.length}/${hu.checks}; in play (E143, 5 s idle, with a control) ${hs.checks - hs.bad.length}/${hs.checks}`);
  [...hu.bad, ...hs.bad].forEach((x) => console.log('  ', x));
  bad += hu.bad.length + hs.bad.length;
}
// S-HEAP's block sizes (test_scpok.mjs, docs/model-survey.md findings 176, 184): the firmware heap's pools read on every body;
// on E125, in a process of its own, OK, a value change and OK again on every cell of the Super Control Panel, whose
// object stores 8 bytes past its request; control: the lab's 16-byte packing stops at the second OK
if (take("S-HEAP's block sizes and E125's panel at OK")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_scpok.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E125' } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(lines[0]);
  if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
}
// the heap's pools in their own memory (test_scpok.mjs heapOwnSession, docs/model-survey.md finding 184) on E130, whose
// malloc names a pool by an id word: every block in its pool, each pool's own get and release, the frames of the 16-byte
// packing; controls: every block from pool 2's memory, and the native get
if (take("S-HEAP's pools in their own memory on E130")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_scpok.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E130' } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(lines[0]);
  if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
}
// the AF Target Mode Settings screen (test_scpok.mjs, docs/hle-gaps/4.4.md 4.4.16) on E143, E146 and E147, each in a
// process of its own: its constructor clears 1464 bytes (E147 1688) past its request, inside the pool's block; on E143
// the page's rows and the screen again; control: the 16-byte packing, where that walk stops at 0x00008940. E143 then
// shoots with subject detection on, where CPUs 2 and 3 run malloc natively: no block of S-HEAP's in their shares
if (take("the AF Target Mode Settings screen on S-HEAP's blocks")) {
  for (const [m, run] of ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_scpok.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines[0]);
    if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// the playback after a movie (test_moviestop.mjs, docs/model-survey.md finding 176): the GUI's touch event read on every
// body; on E133 and E145, each in a process of its own, REC, REC, PLAY, PLAY; control: the event 35 answered in the
// application's place, as S-CAFWD did, leaves E133's Movie choice on the black screen
if (take("the playback after a movie on E133 and E145")) {
  const { MOVIE_BODIES } = await import('../test/test_moviestop.mjs');
  // (the rule's units, the same on each model, in the first alone)
  for (const [m, run] of MOVIE_BODIES.map((m, k) => [m, spawnPool(process.execPath, [new URL('../test/test_moviestop.mjs', import.meta.url).pathname, ...(k ? ['session'] : [])], { env: { ...process.env, OM_EMU_MODEL: m } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines[0]);
    if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// TAKE's take-ready on the second shot (test_take_ready.mjs, camapp 3 with --take probe and --cpu2 native): the first
// S1's 794 comes from TAKE_MAIN's event 0x04080032 through Com_EvSenderManager; S1's release stops the take-ready with
// TAKE_EXEC command 7, which TAKE_MAIN does not read in RdyFcsRdy3, so the sequence waits in phase 111 and the second
// S1 makes no take request; the power manager's 0x14, which the first S1 brings at the manager's next cyclic tick, is
// taken by S-SCPUDEV as by the sub-CPU's own firmware, with the same bytes kept (docs/hle-gaps/4.7.md 4.7.6)
if (take("TAKE's take-ready on the second shot (phase 111) in play")) {
  const { secondShotSession } = await import('../test/test_take_ready.mjs');
  const ss = await secondShotSession();
  console.log(`TAKE's take-ready on the second shot (phase 111) in play: ${ss.checks - ss.bad.length}/${ss.checks}`);
  ss.bad.forEach((x) => console.log('  ', x));
  bad += ss.bad.length;
}
// S-TAKERDY (test_take_ready.mjs, camapp 3 without the probe): TAKE's event after S-MODACK's answer to the take-ready
// request brings 794; three half-press shots end in STANDBY (the stop's reply, 793, phase 111's exit) with the menu
// and playback taken between them; a full shot's take-picture request is not answered and the sequence waits in
// phase 106; the controls (S-TAKERDY off; the take-picture request answered at once: the rec view's divide)
if (take("S-TAKERDY")) {
  const { takeReadyUnits, takeReadySession } = await import('../test/test_take_ready.mjs');
  const tu = await takeReadyUnits(), ts = await takeReadySession();
  console.log(`S-TAKERDY: its rule ${tu.checks - tu.bad.length}/${tu.checks}; three shots and a full shot in play (camapp 3) ${ts.checks - ts.bad.length}/${ts.checks}`);
  [...tu.bad, ...ts.bad].forEach((x) => console.log('  ', x));
  bad += tu.bad.length + ts.bad.length;
}
// S-TAKEPIC (test_takepic.mjs, camapp 3 without the probe, opt-in): the take-picture request answered with TAKE_MAIN's
// reply once the lab's picture of the application's own shot is recorded; 791 and the rec view natively; S-TAKECMPL's
// take-complete event brings 790, and the native sequence returns to STANDBY with no S-RELSEQ callback at S2;
// S-TAKEFREE's take-free event brings 788 and the application's free; S-AFRESULT's AF result brings 781 and the
// sequence's own END_FOCUS, with no S-RELSEQ callback at S1 (4.1.18); S-RELSEQ retired on that route (4.1.21); E146
// and E147 each in a process of its own, S-AFRESULT and S-TAKEFREE there too, and S-RELSEQ's S1 off the route by
// HALF_AF with the body's ids (4.1.24); the rec view sessions at the selfie start (monpins-selfie: MODE_RECVIEW 30 by
// the setting rule on MODE_SELF_SHOT), the normal start's shot without the rec view (MODE_RECVIEW 0; 4.7.24)
if (take("S-TAKEPIC")) {
  const { takePicSession, takePicNormal } = await import('../test/test_takepic.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_takepic.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const tp = await takePicSession(), tn = await takePicNormal();
  const others = await othersRun;
  console.log(`S-TAKEPIC: its units and a full shot answered in play (camapp 3): E143 ${tp.checks - tp.bad.length}/${tp.checks}; the normal start's shot without the rec view ${tn.checks - tn.bad.length}/${tn.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...tp.bad, ...tn.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += tp.bad.length + tn.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// S-IOEXP's GIO extension write on either expander (test_ioexp.mjs; docs/hle-gaps/4.1.md 4.1.25; ioexp_task off): its
// units, the senders' and completions' bytes on E143, E146 and E147, and the mode dial's Movie under control camapp 3
// with S-TAKEPIC: AUD_MAIN's two body pin writes taken with no callback, and by default PER_IOEXP's writes to the chip,
// the session then going on through the audio port's RX open; the control (camapp 1) makes no body request. The body
// expander's keys (docs/hle-gaps/4.7.md 4.7.31): the chip's FIFO and the key path's units (A-IOEXP-1), the path's bytes
// on E143 (ioexpKeyPath), and in play on E143 and E146 MENU through the FIFO, IRQ 320, the callback's event 4 and the
// task's handler (H-IOEXPIRQ), the firmware's guard on DOWN while RIGHT is held; the negative control no-ioexpirq (no
// event posted) and the control no-uiininit
if (take("S-IOEXP's GIO extension write")) {
  const { ioexpUnits, ioexpShapes, ioexpSession, ioexpKeysUnits, ioexpKeysShapes, ioexpKeysSession } = await import('../test/test_ioexp.mjs');
  const keysE146 = spawnPool(process.execPath, [new URL('../test/test_ioexp.mjs', import.meta.url).pathname, 'keys-session'], { env: { ...process.env, OM_EMU_MODEL: 'E146' } });
  const iu = await ioexpUnits(), ib = await ioexpShapes(), is = await ioexpSession();
  const ku = await ioexpKeysUnits(), kb = await ioexpKeysShapes(), ks = await ioexpKeysSession(), k6 = await keysE146;
  console.log(`S-IOEXP's GIO extension write: units ${iu.checks - iu.bad.length}/${iu.checks}; bytes ${ib.checks - ib.bad.length}/${ib.checks}; the dial's Movie in play (camapp 3) ${is.checks - is.bad.length}/${is.checks}; the body expander's keys: units ${ku.checks - ku.bad.length}/${ku.checks}, bytes ${kb.checks - kb.bad.length}/${kb.checks}, in play E143 ${ks.checks - ks.bad.length}/${ks.checks}, E146 ${k6.status === 0 ? 'ok' : 'FAILED'}`);
  [...iu.bad, ...ib.bad, ...is.bad, ...ku.bad, ...kb.bad, ...ks.bad, ...(k6.status === 0 ? [] : (k6.stdout + k6.stderr).trim().split('\n').map((l) => `E146: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += iu.bad.length + ib.bad.length + is.bad.length + ku.bad.length + kb.bad.length + ks.bad.length + (k6.status === 0 ? 0 : 1);
}
// H-IOEXPTASK, the body IO expander's task natively over PER_SIO's channel 10 (test_ioexp.mjs; docs/hle-gaps/4.7.md
// 4.7.44): the chip's model (S-IOEXPCHIP, A-IOEXP-2) on the driver's frames, and in play with OM_IOEXP_TASK=native on
// E143 and E146 the driver init and its configuration, PER_IOEXP waiting, |o| and MENU through the chip's FIFO, the
// native callback and the task's handler with S-IOEXP not listed; the negative control no-ioexpline
if (take("H-IOEXPTASK")) {
  const { ioexpTaskUnits, ioexpTaskSession } = await import('../test/test_ioexp.mjs');
  const taskE146 = spawnPool(process.execPath, [new URL('../test/test_ioexp.mjs', import.meta.url).pathname, 'task-session'], { env: { ...process.env, OM_EMU_MODEL: 'E146' } });
  const tu = await ioexpTaskUnits(), ts = await ioexpTaskSession(), t6 = await taskE146;
  console.log(`H-IOEXPTASK: the chip's units ${tu.checks - tu.bad.length}/${tu.checks}; in play E143 ${ts.checks - ts.bad.length}/${ts.checks}, E146 ${t6.status === 0 ? 'ok' : 'FAILED'}`);
  [...tu.bad, ...ts.bad, ...(t6.status === 0 ? [] : (t6.stdout + t6.stderr).trim().split('\n').map((l) => `E146: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += tu.bad.length + ts.bad.length + (t6.status === 0 ? 0 : 1);
}
// the body IS controller on its link, with BC's module init and BC_MAIN natively (test_ismcu.mjs; S-ISMCU, H-ISINIT and
// H-ISTASK, opt-in; docs/hle-gaps/4.7.md 4.7.61): the pins' and the controller's units, the rule on E143, E146 and E147,
// BC_MAIN's start, S1, three shots and the power-off with BC_EXEC native on E143 (test_ismcu.mjs shots runs on E146 and E147
// too); the negative controls ismcu-ready-low and no-lensevent
if (take("the IS controller's link")) {
  const { isPinsUnits, isMcuUnits, isMcuShapes, isMcuSession, isMcuShots } = await import('../test/test_ismcu.mjs');
  const shapes = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_ismcu.mjs', import.meta.url).pathname, 'shapes'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const own = [isPinsUnits(), isMcuUnits(), await isMcuShapes(), await isMcuSession(), await isMcuShots()], others = await Promise.all(shapes.map(async ([m, p]) => [m, await p]));
  console.log(`the IS controller's link: ${own.map((x) => `${x.checks - x.bad.length}/${x.checks}`).join(', ')}; the rule on ${others.map(([m, p]) => `${m} ${p.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...own.flatMap((x) => x.bad), ...others.flatMap(([m, p]) => (p.status === 0 ? [] : (p.stdout + p.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += own.reduce((n, x) => n + x.bad.length, 0) + others.filter(([, p]) => p.status !== 0).length;
}
// what the body gives the IS controller of the lens (test_ismcu.mjs isMcuOptics; docs/hle-gaps/4.7.md 4.7.73): the
// focal length and the magnification at 25 and 40 mm, near and at infinity, on the wire and in the picture's maker
// note, which refs/isnote.mjs reads (its units: test_isnote.mjs); the control lens-noopt. E146 and E147 in processes of
// their own
if (take("the lens's optics on the IS controller's link")) {
  const { isMcuOptics } = await import('../test/test_ismcu.mjs'), { isnoteUnits } = await import('../test/test_isnote.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_ismcu.mjs', import.meta.url).pathname, 'optics'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const own = [isnoteUnits(), await isMcuOptics()], others = await Promise.all(runs.map(async ([m, p]) => [m, await p]));
  console.log(`the lens's optics on the IS controller's link: the maker note's reader ${own[0].checks - own[0].bad.length}/${own[0].checks}, in play ${own[1].checks - own[1].bad.length}/${own[1].checks}; ${others.map(([m, p]) => `${m} ${p.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...own.flatMap((x) => x.bad), ...others.flatMap(([m, p]) => (p.status === 0 ? [] : (p.stdout + p.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += own.reduce((n, x) => n + x.bad.length, 0) + others.filter(([, p]) => p.status !== 0).length;
}
// a boot from the reset vector (test_boot.mjs, bin/boot.mjs; docs/hle-gaps/4.6.md 4.6.40), E143: its devices' units, the
// marks' order to TAKE's command 0 and both panels' frames, and a control for each thing it rests on
if (take("a boot from the reset vector")) {
  const { bootUnits, bootSession, bootControls } = await import('../test/test_boot.mjs');
  const own = [bootUnits(), await bootSession(), await bootControls()];
  console.log(`a boot from the reset vector: units, session, controls ${own.map((x) => `${x.checks - x.bad.length}/${x.checks}`).join(', ')}`);
  own.flatMap((x) => x.bad).forEach((x) => console.log('  ', x));
  bad += own.reduce((n, x) => n + x.bad.length, 0);
}
// group 1's keys on the IO expanders with H-IOEXPTASK (test_ioexp.mjs; docs/hle-gaps/4.7.md 4.7.51), E143 and E146: the
// body expander's pins, its GPIO event and the pins' callback in S-KEYBITS' place (A-IOEXP-3), the PBH expander's task
// with no holder (H-IOEXPPBH); the negative controls no-ioexpline and no-giopress
if (take("H-IOEXPTASK's GPIO keys")) {
  const { ioexpPbhShapes, ioexpGpioSession } = await import('../test/test_ioexp.mjs');
  const gpioE146 = spawnPool(process.execPath, [new URL('../test/test_ioexp.mjs', import.meta.url).pathname, 'gpio-session'], { env: { ...process.env, OM_EMU_MODEL: 'E146' } });
  const pb = await ioexpPbhShapes(), gs = await ioexpGpioSession(), g6 = await gpioE146;
  console.log(`H-IOEXPTASK's GPIO keys: the PBH init's shape ${pb.checks - pb.bad.length}/${pb.checks}; in play E143 ${gs.checks - gs.bad.length}/${gs.checks}, E146 ${g6.status === 0 ? 'ok' : 'FAILED'}`);
  [...pb.bad, ...gs.bad, ...(g6.status === 0 ? [] : (g6.stdout + g6.stderr).trim().split('\n').map((l) => `E146: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += pb.bad.length + gs.bad.length + (g6.status === 0 ? 0 : 1);
}
// H-IOEXPTASK as the default (test_ioexp.mjs; docs/hle-gaps/4.7.md 4.7.60), E143 and E146: the stand-ins listed at the
// start, after the lever's off and on and a restart, every key and switch of groups 1 and 3, the dials and both card
// slots against the path before (ioexp_task off, the control), the battery grip's rows not wired
if (take("H-IOEXPTASK by default")) {
  const { ioexpDefaultSession } = await import('../test/test_ioexp.mjs');
  const defaultE146 = spawnPool(process.execPath, [new URL('../test/test_ioexp.mjs', import.meta.url).pathname, 'default-session'], { env: { ...process.env, OM_EMU_MODEL: 'E146' } });
  const ds = await ioexpDefaultSession(), d6 = await defaultE146;
  console.log(`H-IOEXPTASK by default: in play E143 ${ds.checks - ds.bad.length}/${ds.checks}, E146 ${d6.status === 0 ? 'ok' : 'FAILED'}`);
  [...ds.bad, ...(d6.status === 0 ? [] : (d6.stdout + d6.stderr).trim().split('\n').map((l) => `E146: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += ds.bad.length + (d6.status === 0 ? 0 : 1);
}
// the mode dial's Movie on E143's default path and the audio port's RX (test_moviedial.mjs; docs/hle-gaps/4.1.md 4.1.26):
// P to Movie and back with AUD_MAIN's RX recording silence (A-AUDIO-2), no watchdog log, the movie screen camapp 1's
// but for the histogram's pixels; its control (camapp 1) starts no RX; with the RX interrupt withheld the audio
// watchdog asks for the camera's reset (src/lab/verdicts.mjs); REC at Movie on the default (docs/hle-gaps/4.3.md
// 4.3.44, 4.3.45): MovieOn to MOV_READY, TAKE_EXEC's synchronous command 2 under S-MODACK with S-TAKERDY's take-ready
// event, RecReady, the recorder's start (TAKE_FUNC 30), MOV_RECORDING, the second REC's stop (TAKE_FUNC 31) back to
// STANDBY, S-MOVFILE's file, a picture at P after it; its controls (the mutant takerdy-no-prepare: 4.3.44's state, left
// in MOV_READY; camapp 1: S-RELSEQ's recording); the power lever's off at Movie on both TAKE routes (in the standby,
// after a recording, during one; docs/hle-gaps/4.1.md 4.1.32's 2026-12-04 note) with the mutants takeae-500 and
// no-shutdown-wait; TAKE_MAIN's own answer to the prepare under --take probe (H-TAKEMAIN); REC at P (4.3.50): HIGHRES
// by MODE_CUSTOM_SW_2's default (High Res Shot on and off, no movie), and with the setting at REC on --take stand-in
// the movie as at Movie; REC at Movie on E146's dial and E147's still / movie switch under their defaults (TAKE's
// native route, S-MOVFRAMES by the fact movie_frames, the mutant no-movframes; docs/hle-gaps/4.3.md 4.3.53), each in
// a process of its own
if (take("the mode dial's Movie (E143 default, A-AUDIO-2)")) {
  const { movieDialSession, movieDialControl, moviePowerSession, movieRecProbe } = await import('../test/test_moviedial.mjs');
  const ms = await movieDialSession(), mc = await movieDialControl(), mw = await moviePowerSession(), mp = await movieRecProbe();
  console.log(`the mode dial's Movie (E143 default, A-AUDIO-2): ${ms.checks - ms.bad.length}/${ms.checks}; its control (the RX interrupt withheld) ${mc.checks - mc.bad.length}/${mc.checks}; the lever's off at Movie ${mw.checks - mw.bad.length}/${mw.checks}; TAKE_MAIN's prepare (--take probe) ${mp.checks - mp.bad.length}/${mp.checks}`);
  [...ms.bad, ...mc.bad, ...mw.bad, ...mp.bad].forEach((x) => console.log('  ', x));
  bad += ms.bad.length + mc.bad.length + mw.bad.length + mp.bad.length;
}
if (take("REC at the dial's Movie and at P (E143, E146, E147)")) {
  const { movieRecSession, recAtPSession } = await import('../test/test_moviedial.mjs');
  const recRuns = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_moviedial.mjs', import.meta.url).pathname, 'rec'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const mr = await movieRecSession(), mq = await recAtPSession();
  const recOthers = await Promise.all(recRuns.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`REC at the dial's Movie: E143 ${mr.checks - mr.bad.length}/${mr.checks}, ${recOthers.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}; REC at P ${mq.checks - mq.bad.length}/${mq.checks}`);
  [...mr.bad, ...mq.bad, ...recOthers.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += mr.bad.length + mq.bad.length + recOthers.filter(([, rc]) => rc !== 0).length;
}
// the mode dial on the bodies outside the E143 family (test_modedial.mjs; docs/model-survey.md finding 172), each in a
// process of its own: every position redraws, PLAY and MENU answer after it (H-STBCHARGE, the strobe's charge task), the
// control no-stbcharge wedged at the first charge request; the pop-up strobe's switch decides the request
if (take("the mode dial outside the E143 family (H-STBCHARGE)")) {
  const { BODIES, SWITCH_BODIES } = await import('../test/test_modedial.mjs');
  const runs = [...new Set([...BODIES, ...SWITCH_BODIES])].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_modedial.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const rs = await Promise.all(runs.map(async ([m, p]) => [m, await p])), failed = rs.filter(([, r]) => r.status !== 0);
  console.log(`the mode dial outside the E143 family (H-STBCHARGE): ${rs.length - failed.length}/${rs.length} bodies`);
  failed.forEach(([m, r]) => (r.stdout + r.stderr).trim().split('\n').filter(Boolean).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)));
  bad += failed.length;
}
// the strobe's trigger unit on the E143 family (test_stbunit.mjs; docs/hle-gaps/4.7.md 4.7.74): the firmware's executor and
// a commander's trains through it, each light's interrupt and callback; the control without IRQ 10
if (take("the strobe's trigger unit")) {
  const { STBUNIT_BODIES } = await import('../test/test_stbunit.mjs');
  const runs = STBUNIT_BODIES.map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_stbunit.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, p] of runs) {
    const c = await p, lines = (c.stdout + c.stderr).trim().split('\n');
    console.log(c.status === 0 ? `the strobe's trigger unit: ${m} passed` : `the strobe's trigger unit (${m}): FAILED`);
    if (c.status !== 0) { lines.forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// a flash on the hot shoe and STB_CHARGE on the E143 family (test_shoeflash.mjs; docs/hle-gaps/4.7.md 4.7.66), each part
// on each body in a process of its own, the longest first: the charge request answered, the flash found, charged, lit
// and lost, a picture's Exif Flash (the units are run with the others without firmware, below)
if (take("a flash on the hot shoe")) {
  const { SHOEFLASH_BODIES } = await import('../test/test_shoeflash.mjs');
  const runs = ['follow', 'forms', 'light', 'sync', 'camera', 'flash', 'charge'].flatMap((k) => SHOEFLASH_BODIES.map((m) => [`${m} ${k}`, spawnPool(process.execPath, [new URL('../test/test_shoeflash.mjs', import.meta.url).pathname, k], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  for (const [m, p] of runs) {
    const c = await p, lines = (c.stdout + c.stderr).trim().split('\n');
    console.log(c.status === 0 ? `a flash on the hot shoe: ${m} passed` : `a flash on the hot shoe (${m}): FAILED`);
    if (c.status !== 0) { lines.forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// the dial's Movie on E143 with MODE_AUDIO_QUALITY at 96 kHz 24-bit (test_moviedial.mjs movieHiresSession;
// docs/hle-gaps/4.5.md 4.5.5): RX on its 24-bit template through a REC and its stop; without the port's row, the refusal
if (take("the movie's 96 kHz 24-bit audio input")) {
  const { movieHiresSession } = await import('../test/test_moviedial.mjs');
  const r = await movieHiresSession();
  console.log(`the movie's 96 kHz 24-bit audio input (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the sound input's tone on the level meters at the dial's Movie on E143 (test_moviedial.mjs movieSoundSession;
// docs/hle-gaps/4.5.md 4.5.6): two levels, each channel alone, off, 16 and 24 bits, and the session's log replayed
if (take("the movie's sound input")) {
  const { movieSoundSession } = await import('../test/test_moviedial.mjs');
  const r = await movieSoundSession();
  console.log(`the movie's sound input: a tone on the level meters, its log replayed ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the numbers behind those meters (test_moviedial.mjs movieMeterSession; docs/hle-gaps/4.5.md 4.5.10): the steps by the
// image's limits, the held step's second, the clip mark's two, the microphone jack; 16 and 24 bits
if (take("the movie's sound levels")) {
  const { movieMeterSession } = await import('../test/test_moviedial.mjs');
  const r = await movieMeterSession();
  console.log(`the movie's sound levels: the steps, the hold and the clip mark the GUI reads ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// a sound memo from playback's wizard on E143, E146 and E147 (test_soundmemo.mjs; docs/hle-gaps/4.5.md 4.5.7):
// recorded by REC_MAIN and REC_SOUND, stopped, its .WAV read back off the card, the latter two each in a process
if (take("a sound memo")) {
  const { soundMemoSession, SOUNDMEMO_BODIES } = await import('../test/test_soundmemo.mjs');
  const runs = SOUNDMEMO_BODIES.filter((m) => m !== 'E143').map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_soundmemo.mjs', import.meta.url).pathname, 'memo'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const r = await soundMemoSession();
  console.log(`a sound memo (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
  for (const [m, p] of runs) {
    const c = await p, lines = (c.stdout + c.stderr).trim().split('\n');
    console.log(c.status === 0 ? lines[0] : `a sound memo (${m}): FAILED`);
    if (c.status !== 0) { lines.forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// the sound memo played back by PLAY_SOUND on E143, E146 and E147 (test_soundmemo.mjs soundPlaySession;
// docs/hle-gaps/4.5.md 4.5.8): to its end, stopped by MENU and by the 1000 ms fade; the latter two each in a process
if (take("a sound memo played")) {
  const { soundPlaySession, SOUNDMEMO_BODIES } = await import('../test/test_soundmemo.mjs');
  const runs = SOUNDMEMO_BODIES.filter((m) => m !== 'E143').map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_soundmemo.mjs', import.meta.url).pathname, 'play'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const r = await soundPlaySession();
  console.log(`a sound memo played (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
  for (const [m, p] of runs) {
    const c = await p, lines = (c.stdout + c.stderr).trim().split('\n');
    console.log(c.status === 0 ? lines[0] : `a sound memo played (${m}): FAILED`);
    if (c.status !== 0) { lines.forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// the older bodies' audio port and SCA and the sound memo there (test_audioold.mjs; docs/hle-gaps/4.5.md 4.5.11): the
// units, then E134, E137, E139, E144 and E148 with --audio on, each in a process
if (take("a sound memo on the older bodies")) {
  const { audioOldUnits, AUDIOOLD_BODIES } = await import('../test/test_audioold.mjs');
  const runs = AUDIOOLD_BODIES.map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_audioold.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const r = audioOldUnits();
  console.log(`the older bodies' audio hardware, its units: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
  for (const [m, p] of runs) {
    const c = await p, lines = (c.stdout + c.stderr).trim().split('\n');
    console.log(c.status === 0 ? lines[0] : `a sound memo on the older bodies (${m}): FAILED`);
    if (c.status !== 0) { lines.forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// the sound IC at the driver's end (test_soundic.mjs, docs/hle-gaps/4.5.md 4.5.9) on E143, E146 and E147, the latter two
// each in a process of its own
if (take("the sound IC at the driver's end")) {
  const { soundIcUnits, soundGainUnits, soundIcSession, SOUNDIC_BODIES } = await import('../test/test_soundic.mjs');
  const runs = SOUNDIC_BODIES.filter((m) => m !== 'E143').map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_soundic.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u1 = soundIcUnits(), u2 = soundGainUnits(), u = { checks: u1.checks + u2.checks, bad: [...u1.bad, ...u2.bad] }, r = await soundIcSession();
  console.log(`the sound IC: units ${u.checks - u.bad.length}/${u.checks}; E143 ${r.checks - r.bad.length}/${r.checks}`);
  [...u.bad, ...r.bad].forEach((x) => console.log('  ', x));
  bad += u.bad.length + r.bad.length;
  for (const [m, p] of runs) {
    const c = await p, lines = (c.stdout + c.stderr).trim().split('\n');
    console.log(c.status === 0 ? lines[0] : `the sound IC (${m}): FAILED`);
    if (c.status !== 0) { lines.forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// REC at the still / movie switch's S&Q on E147's default (test_moviedial.mjs movieSqSession; docs/hle-gaps/4.3.md
// 4.3.64), in a process of its own: refused with the creative dial off its centre; at the centre the sets 60 / 30,
// 15 / 30 and 120 / 60 counted at the recorded rate and stopped, the time left with them, then the standard movie; the control no-movframes
if (take("REC at S&Q (E147 default)")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_moviedial.mjs', import.meta.url).pathname, 'sq'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(`REC at S&Q (E147 default): ${lines[0]}`);
  if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
}
// the recording time under REC at Movie on E143's default (test_moviedial.mjs movieRecTimeSession; docs/hle-gaps/4.3.md
// 4.3.46, 4.3.47): the GUI's getTime poll, getMovieTime from START_SHOOTING_MOVIE to STOP_SHOOTING_MOVIE; S-MOVFRAMES'
// frames at the movie module's rate since api_movie's start, so the recorded time follows lab time and the REC counter
// counts, kept at the stop and from 0 at the next recording; the control (the mutant no-movframes, 4.3.46's state):
// the movie info at 0 (no set-up, no TAKE_MOV take job) so 0 s recorded, then written by the test and shown
if (take("the recording time under REC at Movie (E143 default)")) {
  const { movieRecTimeSession } = await import('../test/test_moviedial.mjs');
  const rt = await movieRecTimeSession();
  console.log(`the recording time under REC at Movie (E143 default): ${rt.checks - rt.bad.length}/${rt.checks}`);
  rt.bad.forEach((x) => console.log('  ', x));
  bad += rt.bad.length;
}
// the movie standby's time left and time code on E143's default (test_moviedial.mjs movieTimeLeftSession;
// docs/hle-gaps/4.3.md 4.3.52): getMovieCountdownTime's time left is the movie time query's +0, DCF remain's words
// from the card's free space (whole 4 MiB units less one), lower with a file over part of the card; forcing getTime's
// time left leaves the item, forcing the countdown's redraws it; the time code's seconds and frame redraw its item
if (take("the movie standby's time left (E143 default)")) {
  const { movieTimeLeftSession } = await import('../test/test_moviedial.mjs');
  const tl = await movieTimeLeftSession();
  console.log(`the movie standby's time left (E143 default): ${tl.checks - tl.bad.length}/${tl.checks}`);
  tl.bad.forEach((x) => console.log('  ', x));
  bad += tl.bad.length;
}
// the movie's time left computed and counting down on E143's default (test_moviedial.mjs movieRemainCalcSession and
// movieTimeLeftRecSession; docs/hle-gaps/4.3.md 4.3.65): 0x5044871c called in seven movie modes against the image's rate
// tables; while recording one second off per second through the movie module's own store (S-MOVLEFT), the control the
// mutant no-movleft; the same on E146 and E147 by the fact movie_left (4.3.77), each in a process of its own
if (take("the movie's time left while recording (E143 default)")) {
  const { movieRemainCalcSession, movieTimeLeftRecSession } = await import('../test/test_moviedial.mjs');
  const leftRuns = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_moviedial.mjs', import.meta.url).pathname, 'leftrec'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [what, run] of [['computed', movieRemainCalcSession], ['while recording', movieTimeLeftRecSession]]) {
    const r = await run();
    console.log(`the movie's time left ${what} (E143 default): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  for (const [m, p] of leftRuns) {
    const r = await p, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`the movie's time left while recording (${m} default): ${lines[0]}`);
    if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// REC in the high-speed set FHD 120/60p chosen by keys on E143 and E146 (test_moviedial.mjs movieHighSpeedSession;
// docs/hle-gaps/4.3.md 4.3.82): two clip seconds per lab second and the time left less them by the query's own variant;
// the controls: no-movframes, and a kind that is not the mode's speed refused. E146 in a process of its own
if (take("REC at FHD 120/60p (E143, E146 default)")) {
  const { movieHighSpeedSession } = await import('../test/test_moviedial.mjs');
  const other = spawnPool(process.execPath, [new URL('../test/test_moviedial.mjs', import.meta.url).pathname, 'hs'], { env: { ...process.env, OM_EMU_MODEL: 'E146' } });
  const hs = await movieHighSpeedSession(), r = await other, lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(`REC at FHD 120/60p (E143 default): ${hs.checks - hs.bad.length}/${hs.checks}; E146: ${lines[0]}`);
  hs.bad.forEach((x) => console.log('  ', x));
  bad += hs.bad.length;
  if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
}
// the time code of a recording (test_moviedial.mjs movieTimeCodeSession; docs/hle-gaps/4.3.md 4.3.82) on E143, E146 and
// E147: Rec Run in step with the REC counter, in drop frame, kept at the stop and gone on from; Free Run chosen in the
// menu, in the standby and a recording (E143, E146); the control no-movtimecode. E146 and E147 in processes of their own
if (take("the movie's time code (E143, E146, E147 default)")) {
  const { movieTimeCodeSession } = await import('../test/test_moviedial.mjs');
  const others = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_moviedial.mjs', import.meta.url).pathname, 'tc'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const tc = await movieTimeCodeSession();
  console.log(`the movie's time code (E143 default): ${tc.checks - tc.bad.length}/${tc.checks}`);
  tc.bad.forEach((x) => console.log('  ', x));
  bad += tc.bad.length;
  for (const [m, p] of others) {
    const r = await p, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`the movie's time code (${m} default): ${lines[0]}`);
    if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// a movie recording's .MOV file on the 16 bodies of the fact movie_second_file (test_movfile.mjs movfileOldSession;
// docs/model-survey.md finding 203): each by default, the control no-movfile on the four the finding was read on, and the
// rate code 24 as 23.976 and 24.00 pictures a second on three (movfileFilmSession), and the sound input's tone in the
// file on six (movfileOldSoundSession; finding 205), on E144 and E134 also with --audio on. Each in a process
if (take("a movie recording's file on the older bodies")) {
  const { OLD_PARSER, FILM_BODIES, OLD_SOUND_BODIES } = await import('../test/test_movfile.mjs');
  const runs = await Promise.all([...Object.keys(OLD_PARSER).map((m) => [m, null]), ...['E144', 'E142', 'E130', 'E118'].map((m) => [m, 'no-movfile']), ...Object.keys(FILM_BODIES).map((m) => [m, 'film']), ...OLD_SOUND_BODIES.map((m) => [m, 'oldsound']), ...['E144', 'E134'].map((m) => [m, 'oldsoundhw'])].map(async ([m, mutant]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_movfile.mjs', import.meta.url).pathname, ...(['film', 'oldsound', 'oldsoundhw'].includes(mutant) ? [mutant] : ['old', ...(mutant ? [mutant] : [])])], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [mutant ? `${m} (${mutant})` : m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`a movie recording's file on the older bodies: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// a movie in playback without the native play module (test_playoldmovie.mjs; docs/model-survey.md finding 206,
// S-MOVPLAY): the file's reader, the player's states and the record's layout; a recorded movie played to its end on the
// 16 bodies, and a given one on E143 with control camapp 1, with the view after it, and MENU in it; the same paused,
// stepped, searched and heard (docs/hle-gaps/4.8.md 4.8.61); a movie of another form refused by name on E144
if (take("a movie played without the play module (S-MOVPLAY)")) {
  const { OLD_MOVIE_BODIES, movieFileUnits, moviePlayerUnits, movieControlUnits, movieLayoutUnits } = await import('../test/test_playoldmovie.mjs');
  for (const [what, r] of [['the file read back', movieFileUnits()], ['the player\'s clock and states', moviePlayerUnits()], ['its requests and its sound', movieControlUnits()], ['the record\'s layout', await movieLayoutUnits()]]) {
    console.log(`a movie without the play module, ${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  const runs = await Promise.all([...OLD_MOVIE_BODIES.flatMap((m) => [[m, 'session'], [m, 'controls']]), ['E144', 'refusal']].map(async ([m, part]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_playoldmovie.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [`${m}${part === 'session' ? '' : ` (${part})`}`, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`a recorded movie played without the play module: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// playback's pictures on a card that has movies too (test_playmixed.mjs; docs/model-survey.md findings 203 and 206): the
// movies and the stills by their own indexes in the DCF database, protected and erased one beside the other, on the
// 16 bodies; a card that comes with .MOV and .ORF files on four; the control play-counts-movies. Each in a process
if (take("playback's pictures beside movies")) {
  const { MIXED_BODIES, FOREIGN_BODIES } = await import('../test/test_playmixed.mjs');
  const runs = await Promise.all([...MIXED_BODIES.map((m) => [m, 'mixed']), ...FOREIGN_BODIES.map((m) => [m, 'foreign']), ['E144', 'control']].map(async ([m, part]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_playmixed.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [`${m}${part === 'mixed' ? '' : ` (${part})`}`, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`playback's pictures beside movies: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the coded pictures of the lab's movie files (test_h264.mjs): the coder's stream and the decoder's planes by the hashes
// ffmpeg gave for the same streams, damaged streams refused
if (take("the movie file's intra pictures (src/lab/h264enc.mjs, src/dev/h264.mjs)")) {
  const { h264Units } = await import('../test/test_h264.mjs');
  const r = h264Units();
  console.log(`the movie file's intra pictures: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => { console.log('  ', x); bad += 1; });
}
// a movie recording's .MOV file (test_movfile.mjs; docs/hle-gaps/4.3.md 4.3.81): the lab's QuickTime file read by an
// independent reader (emu/refs/mov.mjs); then REC, 3 s, REC at Movie leaves P1010001.MOV with the recording's frames,
// sound and time code, which the firmware's own parser takes, the next still is 0002 (S-MOVFILE; the control the mutant
// no-movfile), and REC at P, whose sound starts later (the control movsound-unplaced); the same on E146 and E147 by the fact movie_file, each in a process of its own
if (take("a movie recording's file (S-MOVFILE)")) {
  const { movfileUnits, movfileSession } = await import('../test/test_movfile.mjs');
  const fileRuns = [['E146', 'session'], ['E147', 'session']]
    .map(([m, part]) => [m, spawnPool(process.execPath, [new URL('../test/test_movfile.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [what, run] of [['the file', () => movfileUnits()], ['E143 default', () => movfileSession()]]) {
    const r = await run();
    console.log(`a movie recording's file (${what}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  for (const [m, p] of fileRuns) {
    const r = await p, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`a movie recording's file (${m} default): ${lines[0]}`);
    if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
if (take("a movie recording's file, REC at P's sound (E143, E146, E147)")) {
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_movfile.mjs', import.meta.url).pathname, 'sound'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, p] of runs) {
    const r = await p, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`a movie recording's file (${m} REC at P, default): ${lines[0]}`);
    if (r.status !== 0) { lines.slice(1).forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// what S-MOVFRAMES stands for (test_moviedial.mjs movieFramePathSession; docs/hle-gaps/4.3.md 4.3.51): recording on
// E143's default, the through request 7's event slots never run (no notifier, no slot +4 or +12 of TAKE_MOV's record,
// no take job) and TAKE_FUNC 30's MOV_COMMAND 16 is S-TAKEREQ's, MVR's recording byte left 0; the control
// (no-movframes): two 0x500 frames by hand run the take job and the set-up natively, the count held at 0 by the frame
// record's +8 (the movie record's +352)
if (take("TAKE_MOV's frame path under REC at Movie (E143 default)")) {
  const { movieFramePathSession } = await import('../test/test_moviedial.mjs');
  const fp = await movieFramePathSession();
  console.log(`TAKE_MOV's frame path under REC at Movie (E143 default): ${fp.checks - fp.bad.length}/${fp.checks}`);
  fp.bad.forEach((x) => console.log('  ', x));
  bad += fp.bad.length;
}
// a still under control camapp 3 per body (test_c3take.mjs): S1 to READY (and 103 with S-TAKERDY), S1 released alone
// back to STANDBY with MENU taken, a full shot left in its phase with MENU untaken; E143 here, E146 and E147 each in a
// process of its own (E147's still / movie switch at its stills position, src/fw/models.mjs switch_idle)
if (take("a still under control camapp 3")) {
  const { stillSession } = await import('../test/test_c3take.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_c3take.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const cs = await stillSession();
  const others = await othersRun;
  console.log(`a still under control camapp 3: E143 ${cs.checks - cs.bad.length}/${cs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...cs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += cs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the release route with cam.c's second init (test_take_release.mjs camFeSession, the probe's cam_fe opt-in:
// H-CAMINIT2, S-CAMFE): S1 begins as focusSession's, cam.c's requests from EXP_MOVIE get their frames and TAKE_MAIN goes on
// to the state that waits for S2; S2 stops at its capture request, by name
if (take("the release route with cam.c's second init (H-CAMINIT2, S-CAMFE) in play")) {
  const { camFeSession } = await import('../test/test_take_release.mjs');
  const cs = await camFeSession();
  console.log(`the release route with cam.c's second init (H-CAMINIT2, S-CAMFE) in play: ${cs.checks - cs.bad.length}/${cs.checks}`);
  cs.bad.forEach((x) => console.log('  ', x));
  bad += cs.bad.length;
}
// CPU 2 natively (--cpu2 native): its boot to the idle loop, its first device accesses, CPU 0's CPUCONN and the tasks
// CPU 0's boot stages start on it, and the Super Control Panel's posts answered by its AUD_LEVEL_MONITOR as S-CPU2
// answered them; under control camapp 3 the GUI's histogram drawn by its OSD_DRAW_CPU2; off by default
if (take("CPU 2 natively (--cpu2 native) in play")) {
  const { cpu2Session, cpu2Histogram } = await import('../test/test_cpu2.mjs');
  const c2 = await cpu2Session();
  console.log(`CPU 2 natively (--cpu2 native) in play: ${c2.checks - c2.bad.length}/${c2.checks}`);
  c2.bad.forEach((x) => console.log('  ', x));
  bad += c2.bad.length;
  const ch = await cpu2Histogram();
  console.log(`CPU 2's queues (--cpu2 native), the histogram on OSD_DRAW_CPU2: ${ch.checks - ch.bad.length}/${ch.checks}`);
  ch.bad.forEach((x) => console.log('  ', x));
  bad += ch.bad.length;
}
// TAKE's requests to WB_MOV answered by the task on CPU 2 (test_wbmov.mjs, docs/hle-gaps/4.6.md 4.6.32): its replies,
// the frames and the pictures as S-TAKEREQ's (the mutant no-wbmov), and why MOV_COMMAND's requests stay S-TAKEREQ's;
// E146 and E147 each in a process of its own
if (take("WB_MOV natively on CPU 2")) {
  const { wbmovSession, mvrControl } = await import('../test/test_wbmov.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_wbmov.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const wb = await wbmovSession(), mv = await mvrControl();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`WB_MOV natively on CPU 2: ${wb.checks - wb.bad.length}/${wb.checks}; MVR_MAIN ${mv.checks - mv.bad.length}/${mv.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...wb.bad, ...mv.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += wb.bad.length + mv.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The movie recorder's tasks MVR_ENC and MVR_MOVIE started on CPU 2 and waiting, and the cross-core cache flush
// (test_movrec.mjs, docs/hle-gaps/4.3.md 4.3.90), and TAKE's commands at MVR_MAIN (--mvr native); E146 and E147 each
// in a process of its own
if (take("The movie recorder's tasks on CPU 2")) {
  const { movrecStart, movrecNative } = await import('../test/test_movrec.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_movrec.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const mr = await movrecStart(), mn = await movrecNative();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`The movie recorder's tasks on CPU 2: ${mr.checks - mr.bad.length}/${mr.checks}, --mvr native ${mn.checks - mn.bad.length}/${mn.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...mr.bad, ...mn.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += mr.bad.length + mn.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The movie recorder with the AV middleware's own tasks (--mvr avm, S-VENC; test_mvravm.mjs, docs/hle-gaps/4.3.md
// 4.3.115): two recordings whose files the firmware writes, read back independently, and Play Movie of one; E146 and E147
// each in a process of its own
if (take("The movie recorder with the AV middleware's own tasks (--mvr avm)")) {
  const { mvravmUnits, mvravmSession, mvravmOther } = await import('../test/test_mvravm.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_mvravm.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const mu = mvravmUnits(), ms = await mvravmSession(), mo = await mvravmOther();
  const others = await Promise.all(runs.map(async ([m, p]) => { const r = await p; return [m, r.status, (r.stdout + r.stderr).trim().split('\n')]; }));
  console.log(`The movie recorder with the AV middleware's own tasks (--mvr avm): units ${mu.checks - mu.bad.length}/${mu.checks}, E143 ${ms.checks - ms.bad.length}/${ms.checks}, a file of another size ${mo.checks - mo.bad.length}/${mo.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...mu.bad, ...ms.bad, ...mo.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + ms.bad.length + mo.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The recorder's other movie modes (test_moviemodes.mjs, docs/hle-gaps/4.8.md 4.8.62): high speed movies, S&Q, OM-Log, HLG
// and the view assist with --mvr native and --mvr avm, and the time-lapse movie of Interval Shooting; each body in a process of its own
if (take("The recorder's other movie modes (E143, E146, E147)")) {
  const file = new URL('../test/test_moviemodes.mjs', import.meta.url).pathname, { moviemodesUnits } = await import('../test/test_moviemodes.mjs'), un = moviemodesUnits();
  console.log(`the recorder's other movie modes, units: ${un.checks - un.bad.length}/${un.checks}`);
  un.bad.forEach((x) => console.log('  ', x));
  bad += un.bad.length;
  const runs = ['E143', 'E146', 'E147'].flatMap((m) => ['--native', '--avm', '--lapse'].map((w) => [`${m} ${w}`, spawnPool(process.execPath, [file, w], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^the recorder's other movie modes on /.test(l)) ?? `the recorder's other movie modes on ${m}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// CPU 3 natively (--cpu3 auto, the default on E143): its boot to the idle loop beside CPU 2, DISP_FRAME on it drawing the
// AF frame as S-DISPFRAME drew it, MDET's tasks on it (docs/hle-gaps/4.6.md 4.6.13, 4.6.15)
if (take("CPU 3 natively (--cpu3 auto) in play, DISP_FRAME and MDET on it")) {
  const { cpu3Session } = await import('../test/test_cpu3.mjs');
  const c3 = await cpu3Session();
  console.log(`CPU 3 natively (--cpu3 auto) in play, DISP_FRAME and MDET on it: ${c3.checks - c3.bad.length}/${c3.checks}`);
  c3.bad.forEach((x) => console.log('  ', x));
  bad += c3.bad.length;
}
// the face detector on core 3 (test_face.mjs; docs/hle-gaps/4.6.md 4.6.30, 4.6.37): its tasks FACE_FD and FACE_MAIN
// with every face mode on and off from the panel, its OK screen and a button's function 241, S1, S2 and REC with them;
// someone in the scene found, framed and focused on; the controls: the tasks not started, where the first mode's step
// stops, engines that find nobody, the lens at the AF point all the same; nothing to start on E146 and E147
if (take("the face detector's tasks on CPU 3 (E143; none on E146, E147)")) {
  const { faceUnits, personUnits, faceFacts } = await import('../test/test_face.mjs');
  for (const [what, u] of [["the face engines", faceUnits()], ["the scene's person", personUnits()], ["the face tasks' rule", faceFacts()]]) {
    console.log(`${what}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    bad += u.bad.length;
  }
  const cases = [...['panel', 'function', 'person', 'shoot', 'no-tasks', 'nobody', 'noaim', 'engine'].map((c) => ['E143', ['--case', c]]), ['E146', []], ['E147', []]];
  const runs = cases.map(([m, a]) => [`${m} ${a.join(' ')}`, spawnPool(process.execPath, [new URL('../test/test_face.mjs', import.meta.url).pathname, ...a], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.filter((l) => /^the face /.test(l)).at(-1) ?? `the face tasks, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// CPU 1 natively (--cpu1 auto, the default on E143): its boot to the idle loop beside CPUs 2 and 3, segment 8's step,
// the boot stages' CPU 1 starts and the AV init's on it, the frames as a --cpu1 stand-in session's (docs/hle-gaps/4.6.md
// 4.6.16, 4.6.17)
if (take("CPU 1 natively (--cpu1 auto) in play, its boot-stage tasks waiting")) {
  const { cpu1Session } = await import('../test/test_cpu1.mjs');
  const c1 = await cpu1Session();
  console.log(`CPU 1 natively (--cpu1 auto) in play, its boot-stage tasks waiting: ${c1.checks - c1.bad.length}/${c1.checks}`);
  c1.bad.forEach((x) => console.log('  ', x));
  bad += c1.bad.length;
}
// the same on E146 and E147, native there since 2026-12-23, each in a process of its own: their boot's record, the start
// their blocks have not (FACE_BEAUTY), the frames as a --cpu1 stand-in session's, a changed AVM_SCA id refused; and the
// rule the starts are read by on the three blocks (src/fw/facts.mjs taskStarts; docs/hle-gaps/4.6.md 4.6.27)
if (take("CPU 1 natively on E146 and E147")) {
  const others = await Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_cpu1.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`CPU 1 natively on E146 and E147: ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += others.filter(([, rc]) => rc !== 0).length;
}
// the debug UART (src/dev/uart.mjs, A-UARTFREE; docs/hle-gaps/4.6.md 4.6.33) on E143, E146 and E147, each in a process of
// its own: the cores' entry marks, a CPU 1 print out of CPU 0's DBG_OUT and the system error report of cores 1 to 3
// after dbg_init; the control: with no room the print does not come out
if (take("the debug UART (the cores' marks, DBG_OUT, the error report)")) {
  const { uartUnits } = await import('../test/test_uart.mjs');
  const uu = uartUnits();
  console.log(`the debug UART's registers: ${uu.checks - uu.bad.length}/${uu.checks}`);
  uu.bad.forEach((x) => console.log('  ', x));
  bad += uu.bad.length;
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_uart.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    const said = lines.filter((l) => /: \d+\/\d+/.test(l) && !l.startsWith('   ')).map((l) => /(\d+\/\d+)/.exec(l)[1]);
    console.log(`the debug UART, ${m}: ${r.status === 0 ? said.join(', ') : 'FAILED'}`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// the native cores in the debug API on E143: core:N and trace:PC@N through bin/session.mjs, the run with them the run
// without (docs/hle-gaps/4.6.md 4.6.25)
if (take("the native cores in the debug API (core:N, trace:PC@N)")) {
  const { coreInspectUnits, coreInspectSession } = await import('../test/test_coreinspect.mjs');
  const ci = [await coreInspectUnits(), await coreInspectSession()];
  console.log(`the native cores in the debug API (core:N, trace:PC@N): ${ci.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}`);
  for (const r of ci) { r.bad.forEach((x) => console.log('  ', x)); bad += r.bad.length; }
}
// the machine's run control: on blank images budgeted continues over a loop that visits at every pass, and stopping
// watchpoints that another core hits; an E143 session stopped at each store of cores 2 and 3 to a word
if (take("the machine's run control")) {
  const { budgetUnits, coreWatchUnits, coreWatchSession } = await import('../test/test_runcontrol.mjs');
  const rc = [budgetUnits(), coreWatchUnits(), await coreWatchSession()];
  console.log(`the machine's run control (budgets, the other cores' watchpoints, E143): ${rc.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}`);
  for (const r of rc) { r.bad.forEach((x) => console.log('  ', x)); bad += r.bad.length; }
}
// the firmware's start tasks (bin/ustart.mjs, docs/hle-gaps/4.6.md 4.6.3): the start conditions' call sites in the image,
// and the start probe's record of each start task run natively in a bare lab of its own (no session runs it)
if (take("the start tasks")) {
  const { ustartMap, ustartProbe } = await import('../test/test_ustart.mjs');
  const um = await ustartMap(), up = await ustartProbe();
  console.log(`the start tasks: the conditions' call sites ${um.checks - um.bad.length}/${um.checks}; the start probe ${up.checks - up.bad.length}/${up.checks}`);
  [...um.bad, ...up.bad].forEach((x) => console.log('  ', x));
  bad += um.bad.length + up.bad.length;
}
// the SCPU interface's clock and ports, the link's pins and the sub-CPU's model (S-SCPUDEV) without firmware, then the
// link at a play session's start: E143 here, E146, E147, E139 and E134
// each in a process of its own (the model is fixed when the lab is imported)
if (take("SCPU clock, ports, link pins and the sub-CPU (S-SCPUDEV)")) {
  const { scpuUnits, scpuSession } = await import('../test/test_scpu.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E139', 'E134'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_scpu.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const sc = scpuUnits(), ss = await scpuSession();
  const others = await othersRun;
  console.log(`SCPU clock, ports, link pins and the sub-CPU (S-SCPUDEV): ${sc.checks - sc.bad.length}/${sc.checks}; the link in play (E143) ${ss.checks - ss.bad.length}/${ss.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...sc.bad, ...ss.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += sc.bad.length + ss.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the same interface on the boards before the OM-1 (docs/model-survey.md finding 204): its units, the rule on the 19
// images, and S1 and a 1 s alarm in a session of E122 and of E144, each in a process of its own
if (take("the SCPU's events and alarms before the OM-1")) {
  const { scpuOldUnits, scpuOldImages } = await import('../test/test_scpuold.mjs');
  const runs = ['E122', 'E144'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_scpuold.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = scpuOldUnits(), im = await scpuOldImages(), failed = (await Promise.all(runs)).filter(([, r]) => r.status !== 0);
  console.log(`the SCPU's events and alarms before the OM-1: units ${u.checks - u.bad.length}/${u.checks}, the 19 images ${im.checks - im.bad.length}/${im.checks}, sessions of E122 and E144 ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  [...u.bad, ...im.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').filter((l) => !l.includes('scpu command')).map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + im.bad.length + failed.length;
}
// the system's watchdog tasks and the sub-CPU's watchdog they kick (H-SYSWDT, opt-in; docs/hle-gaps/4.7.md 4.7.62): E143
// here, E146 and E147 in their own processes
if (take("the system's watchdog (H-SYSWDT)")) {
  const { sysWdtSession } = await import('../test/test_syswdt.mjs');
  const runs = ['E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_syswdt.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const sw = await sysWdtSession(), failed = (await Promise.all(runs)).filter(([, r]) => r.status !== 0);
  console.log(`the system's watchdog (H-SYSWDT): E143 ${sw.checks - sw.bad.length}/${sw.checks}, E146 and E147 ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  [...sw.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += sw.bad.length + failed.length;
}
// the MN's sleep and wake of the sub-CPU, with its own firmware and with S-SCPUDEV (test_scpusleep.mjs; docs/hle-gaps/4.7.md
// 4.7.62): E143 here, E146 and E147 in their own processes
if (take("the sub-CPU's sleep and wake")) {
  const { scpuSleepWire, scpuSleepSession } = await import('../test/test_scpusleep.mjs');
  const runs = ['E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_scpusleep.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const sw = await scpuSleepWire(), ss = await scpuSleepSession(), rs = await Promise.all(runs), failed = rs.filter(([, r]) => r.status !== 0);
  console.log(`the sub-CPU's sleep and wake: on the link ${sw.checks - sw.bad.length}/${sw.checks}, E143 ${ss.checks - ss.bad.length}/${ss.checks}, ${rs.map(([m, r]) => `${m} ${childState(r)}`).join(', ')}`);
  [...sw.bad, ...ss.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  [...sw.skipped, ...ss.skipped].forEach((x) => notRun("the sub-CPU's sleep and wake on E143", x));
  bad += sw.bad.length + ss.bad.length + failed.length;
}
// Interval Shooting in play, its pictures taken by the SCPU interface's alarm (docs/hle-gaps/4.7.md 4.7.56): E143
// here, E146 and E147 in their own processes
if (take("Interval Shooting (the SCPU's alarm channels)")) {
  const { intervalSession, intervalPlay } = await import('../test/test_interval.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_interval.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const is = await intervalSession(), ip = await intervalPlay(), others = await othersRun;   // (PLAY while it runs)
  is.checks += ip.checks; is.bad.push(...ip.bad);
  console.log(`Interval Shooting (the SCPU's alarm channels): E143 ${is.checks - is.bad.length}/${is.checks}, ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...is.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += is.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// code a mod keeps in RAM past the main block (H-MODCODE) on E147 and E148
if (take("a mod's own code in RAM")) {
  const { modCodeSession } = await import('../test/test_modcode.mjs');
  const r = await modCodeSession();
  console.log(`code a mod keeps in RAM (H-MODCODE) on E147 and E148: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// patch overlays (src/fw/patch.mjs, src/lab/patchaudit.mjs): the rules on synthetic blocks, then --patch and --main on
// E143 through bin/debug.mjs, bin/play.mjs and bin/nav.mjs with a tiny patch file the test writes, and an om3-patch-2
// file the test writes and its block as --main on E147, in a process of its own (the model is fixed when the lab is
// imported); on E139 and E142 the run-time bytes a change of a stored byte makes
if (take("patch overlays")) {
  const { patchUnits, patchSession } = await import('../test/test_patch.mjs');
  const othersRun = Promise.all([['E147', '--session-model'], ['E139', '--overlay'], ['E142', '--overlay']].map(async ([m, part]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_patch.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const pu = patchUnits(), ps = await patchSession();
  const others = await othersRun;
  console.log(`patch overlays: units ${pu.checks - pu.bad.length}/${pu.checks}; on E143 ${ps.checks - ps.bad.length}/${ps.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...pu.bad, ...ps.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += pu.bad.length + ps.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the consumers of the ND info for step 7, number 128 (test/test_ndinfo.mjs, analysis/nd128/README.md): bin/session.mjs
// with the call op on E143 and on E146, one after the other
if (take("ND info for step 7 (E143, E146)")) {
  const { ndInfo } = await import('../test/test_ndinfo.mjs');
  const r = ndInfo();
  console.log(`ND info for step 7 (E143, E146): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// caduceus-ep7's edits.json (src/fw/patch.mjs): the reader's rules on synthetic blocks, then each pinned release found
// under ~/.om-emu/thirdparty/caduceus-ep7 (OM_THIRDPARTY) on E142 in a process of its own: pins, the patched blocks,
// the flipped-expect controls and a --patch session to the menu (not run without the release's files)
if (take("caduceus-ep7 edits.json")) {
  const { ep7Units } = await import('../test/test_ep7edits.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_ep7edits.mjs', import.meta.url).pathname, '--release'], { env: { ...process.env, OM_EMU_MODEL: 'E142' } });
  const u = ep7Units();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(`caduceus-ep7 edits.json: units ${u.checks - u.bad.length}/${u.checks}; ${lines.filter((l) => !l.startsWith('   ')).join('; ')}`);
  [...u.bad, ...childLines(r).map((l) => `E142: ${l.trim()}`)].forEach((x) => console.log('  ', x));
  bad += u.bad.length + (r.status === 0 ? 0 : 1);
}
// the boot's section loader (src/fw/sections.mjs, S-SECLOADED, S-STALERAM): the units, then E143 here and E147,
// E142 and E139 each in a process of its own (the model is fixed when the lab is imported)
if (take("section loader")) {
  const { sectionsUnits, sectionsFlash, sectionsSession } = await import('../test/test_sections.mjs');
  const others = ['E147', 'E142', 'E139'].map((m) => spawnPool(process.execPath, [new URL('../test/test_sections.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } }).then((r) => ({ m, r })));
  const su = await sectionsUnits(), sf = await sectionsFlash(), ss = await sectionsSession();
  console.log(`section loader: units ${su.checks - su.bad.length}/${su.checks}; the flash-copy family's ${sf.bodies} bodies ${sf.checks - sf.bad.length}/${sf.checks}; on E143 ${ss.checks - ss.bad.length}/${ss.checks}`);
  [...su.bad, ...sf.bad, ...ss.bad].forEach((x) => console.log('  ', x));
  bad += su.bad.length + sf.bad.length + ss.bad.length;
  for (const { m, r } of await Promise.all(others)) {
    console.log(`section loader on ${m}: ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { (r.stdout + r.stderr).trim().split('\n').forEach((l) => console.log('  ', l)); bad += 1; }
  }
}
// machine-owned time (src/dev/sched.mjs, --time machine): E143's open, S1 / S2, menu and playback with it (also with
// --irq any) and without (the units are test-pure's)
if (take("machine-owned time, E143's targeted sessions")) {
  const { mtimeSession, mtimeReplay } = await import('../test/test_mtime.mjs');
  const r = mtimeSession(), rr = await mtimeReplay();
  console.log(`machine-owned time, E143's targeted sessions: ${r.checks - r.bad.length}/${r.checks}; --replay ${rr.checks - rr.bad.length}/${rr.checks}`);
  [...r.bad, ...rr.bad].forEach((x) => console.log('  ', x));
  bad += r.bad.length + rr.bad.length;
}
// Genifa timers 537 (key repeat) and 554 (the clock row's refresh) and task 16's bit-1 path as they first fire in
// E143's default session; the always-running 0xffff and the blink timer 533; S2's pin and TAKE_FOCUS's UI_IN callback
// (test_genifa.mjs; kernel spec 9.5)
if (take("Genifa timers 537 and 554, task 16's bit-1 path (test_genifa.mjs)")) {
  const { genifaSession, genifaBlinkSession, genifaS2PinSession } = await import('../test/test_genifa.mjs');
  const r = genifaSession(), rb = genifaBlinkSession(), rp = await genifaS2PinSession();
  console.log(`Genifa timers 537 and 554, task 16's bit-1 path (test_genifa.mjs): ${r.checks - r.bad.length}/${r.checks}; 0xffff, 533 and the S2 edge ${rb.checks - rb.bad.length}/${rb.checks}; S2's pin ${rp.checks - rp.bad.length}/${rp.checks}`);
  [...r.bad, ...rb.bad, ...rp.bad].forEach((x) => console.log('  ', x));
  bad += r.bad.length + rb.bad.length + rp.bad.length;
}
// --cpu-faults lenient on a full E143 session (boot, S1/S2, menu, playback) against strict, and its hit control; and
// E118's movie record time's divide by 0 under A-CPU-DIV0 against strict's stop (movieRateSession, in a child on E118)
if (take("--cpu-faults lenient, E143 boot to playback")) {
  const { lenientSession } = await import('../test/test_cpufaults.mjs');
  const e118Run = spawnPool(process.execPath, [new URL('../test/test_cpufaults.mjs', import.meta.url).pathname, '--movie-rate'], { env: { ...process.env, OM_EMU_MODEL: 'E118' } });
  const r = await lenientSession();
  const e = await e118Run, eLines = (e.stdout + e.stderr).trim().split('\n');
  const eBad = e.status === 0 ? [] : eLines.filter((l) => l.startsWith('   ') || !/^(cpu strictness|E118's movie)/.test(l)).map((l) => `E118: ${l.trim()}`);
  if (e.status !== 0 && !eBad.length) eBad.push(`E118: exit ${e.status}`);
  console.log(`--cpu-faults lenient, E143 boot to playback: ${r.checks - r.bad.length}/${r.checks} (${r.note}); ${(eLines.find((l) => l.startsWith("E118's movie")) ?? 'E118: no result').replace(/^E118's movie record time under /, 'E118 ')}${e.status === 0 ? '' : ' FAILED'}`);
  [...r.bad, ...eBad].forEach((x) => console.log('  ', x));
  bad += r.bad.length + eBad.length;
}
// E147's variables in CPU 0's page 0x5000 (test_cpufaults.mjs pageSession, in a process of its own): the stores
// modelcheck holds (checks/lib/heldfaults.mjs), no read before a store, and the controls
if (take("E147's variables in CPU 0's page 0x5000")) {
  const c = await spawnPool(process.execPath, [new URL('../test/test_cpufaults.mjs', import.meta.url).pathname, '--page'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const lines = (c.stdout + c.stderr).trim().split('\n');
  console.log(`${lines.find((l) => l.startsWith("E147's variables")) ?? "E147's variables in CPU 0's page 0x5000: no result"}${c.status === 0 ? '' : ' FAILED'}`);
  if (c.status !== 0) { childLines(c).forEach((x) => console.log('  ', x)); bad += Math.max(1, lines.filter((l) => l.startsWith('   ')).length); }
}
// K-DISPTASK (src/lab/disptask.mjs, OM_EMU_DISPLAY auto, the default): the DISPLAY task as a kernel task, the frames of
// the lab's runs (the start, S1, S2, playback, the menu; 4.1.9's race; --cpu3 native; the HDMI plug), then the default
// session and the HDMI plug on E146 and E147, and the default session from the TFT and the EVF with the shifted-message
// control on one body of each other display board (E144, E125, E145 with no EVF, E122), each in a process of its own
if (take("K-DISPTASK, the DISPLAY task as a kernel task")) {
  const { disptaskSession } = await import('../test/test_disptask.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E144', 'E125', 'E145', 'E122'].map(async (m) => {
    const c = await spawnPool(process.execPath, [new URL('../test/test_disptask.mjs', import.meta.url).pathname, '--model'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, c.status, (c.stdout + c.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || c.status !== 0)];
  }));
  const r = await disptaskSession();
  const others = await othersRun;
  console.log(`K-DISPTASK, the DISPLAY task as a kernel task: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// K-CHGTASK (src/lab/disptask.mjs ChangeTask): DISPLAY_CHANGE as a kernel task on the bodies with the static task: the
// switches and the HDMI plug give the stand-in's frames and close the panel they leave, with the controls; E146 and E147
// each in a process of its own
if (take("K-CHGTASK, DISPLAY_CHANGE as a kernel task")) {
  const { chgtaskSession } = await import('../test/test_chgtask.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const c = await spawnPool(process.execPath, [new URL('../test/test_chgtask.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, c.status, (c.stdout + c.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || c.status !== 0)];
  }));
  const r = await chgtaskSession(), others = await othersRun;
  console.log(`K-CHGTASK, DISPLAY_CHANGE as a kernel task: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the strict mode (src/lab/strict.mjs, src/core/mem.mjs setStrict, src/fw/strict-allow.mjs): the units, then the stock
// sessions and the patched routines, each model in a bin/session.mjs child of the test's own
if (take("strict mode")) {
  const { strictUnits, strictRules, strictSession } = await import('../test/test_strict.mjs');
  const u = await strictUnits(), rl = await strictRules(), s = await strictSession();
  console.log(`strict mode: units ${u.checks - u.bad.length}/${u.checks}; rules on ${rl.bodies} bodies ${rl.checks - rl.bad.length}/${rl.checks}; sessions ${s.checks - s.bad.length}/${s.checks}`);
  [...u.bad, ...rl.bad, ...s.bad].forEach((x) => console.log('  ', x));
  bad += u.bad.length + rl.bad.length + s.bad.length;
}
const strictStockPart = async (part) => {
  const { strictStock } = await import('../test/test_strict.mjs');
  const s = await strictStock(part);
  console.log(`strict mode, the stock sessions, ${part.join(' of ')}: ${s.checks - s.bad.length}/${s.checks}`);
  s.bad.forEach((x) => console.log('  ', x));
  bad += s.bad.length;
};
if (take("strict mode, the stock sessions, 1 of 4")) {
  await strictStockPart([1, 4]);
}
if (take("strict mode, the stock sessions, 2 of 4")) {
  await strictStockPart([2, 4]);
}
if (take("strict mode, the stock sessions, 3 of 4")) {
  await strictStockPart([3, 4]);
}
if (take("strict mode, the stock sessions, 4 of 4")) {
  await strictStockPart([4, 4]);
}
// the strict mode's cave-store class (src/lab/strict.mjs ownRanges): stores into a range the patch made the boot load
// aggregated per range, a stock range's per site, the cap per class (firmware-free)
if (take("strict cave-store")) {
  const { strictCaveUnits } = await import('../test/test_strict_cave.mjs');
  const u = await strictCaveUnits();
  console.log(`strict cave-store: units ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
}
// the strict mode's risky operations (src/lab/strict.mjs irq-held, torn-code, cache-range, kind-swap): the units, the fact
// rules on each body, and patched routines with their controls on four bodies, each in a bin/session.mjs child
if (take("strict operations")) {
  const { strictOpsUnits, strictOpsRules, strictOpsSession } = await import('../test/test_strict_ops.mjs');
  const u = await strictOpsUnits(), rl = await strictOpsRules(), s = await strictOpsSession();
  console.log(`strict operations: units ${u.checks - u.bad.length}/${u.checks}; rules on ${rl.bodies} bodies ${rl.checks - rl.bad.length}/${rl.checks}; sessions ${s.checks - s.bad.length}/${s.checks}`);
  [...u.bad, ...rl.bad, ...s.bad].forEach((x) => console.log('  ', x));
  bad += u.bad.length + rl.bad.length + s.bad.length;
}
// the boot's stage bits (S-BOOTSTAGE, src/lab/menu.mjs stage_bits): the boot job they follow read from the block and
// the stage word after a play session's open, E143 here, E146 and E147 each in a process of its own
if (take("the boot's stage bits")) {
  const { bootstageImage, bootstageSession } = await import('../test/test_bootstage.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_bootstage.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const bi = await bootstageImage(), bs = await bootstageSession();
  const others = await othersRun;
  console.log(`the boot's stage bits: E143's block ${bi.checks - bi.bad.length}/${bi.checks}, its session ${bs.checks - bs.bad.length}/${bs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...bi.bad, ...bs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += bi.bad.length + bs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the boot's section loads run by the firmware (--loader native, src/lab/loader.mjs; test_snor.mjs): a session on E143, E146
// and E147, each in a process of its own
if (take("the boot's section loads (--loader native)")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_snor.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the boot's section loads by USTART_L2 (--loader native): ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the stage 0_3..0_l's other calls (H-STAGE0, src/lab/display.mjs boot_time; test_bootstage.mjs): the rule by the
// stage's marks on every unpacked model with its controls, and the calls in a session's start with the negative
// control no-stage0 on E143 here, E146 and E147 each in a process of its own
if (take("the stage 0_3..0_l's other calls (H-STAGE0)")) {
  const { stageZeroImage, stageZeroSession } = await import('../test/test_bootstage.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_bootstage.mjs', import.meta.url).pathname, '--stage0'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const zi = await stageZeroImage(), zs = await stageZeroSession();
  const others = await othersRun;
  console.log(`the stage 0_3..0_l's other calls (H-STAGE0): the rule ${zi.checks - zi.bad.length}/${zi.checks}, E143's session ${zs.checks - zs.bad.length}/${zs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  parts(zi);
  [...zi.bad, ...zs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += zi.bad.length + zs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// staged section availability for patched code (--sec-ready, src/lab/secready.mjs): the static section-order pass and
// the run-time watch on synthetic inputs, the start tasks' section order on every body with a section loader, then on
// each of E143, E146, E147 and E142's blocks (all but E143 each in a process of its own), and nav.mjs --sec-ready on E143
if (take("sec-ready")) {
  const { secreadyUnits, secreadyOrder, secreadyFirmware, secreadyCli } = await import('../test/test_secready.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E142'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_secready.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const su = secreadyUnits(), so = await secreadyOrder(), sf = await secreadyFirmware(), sc = await secreadyCli();
  const others = await othersRun;
  console.log(`sec-ready: units ${su.checks - su.bad.length}/${su.checks}; the order on ${so.bodies} bodies ${so.checks - so.bad.length}/${so.checks}; E143's block ${sf.checks - sf.bad.length}/${sf.checks}, nav.mjs ${sc.checks - sc.bad.length}/${sc.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...su.bad, ...so.bad, ...sf.bad, ...sc.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + so.bad.length + sf.bad.length + sc.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the hidden service screens (H-STARTKEY, docs/hle-gaps/4.6.md 4.6.5): USTART5's MENU state step read by its instructions,
// then E143 sessions with and without MENU held at power-on (Monitor Adjust's OK to ID_ST_HIDE_MODE or back to the menu)
if (take("the hidden screens")) {
  const { hideModeSite, hideModeSession } = await import('../test/test_hidemode.mjs');
  const hi = await hideModeSite(), hs = await hideModeSession();
  console.log(`the hidden screens: the MENU state step ${hi.checks - hi.bad.length}/${hi.checks}, the sessions ${hs.checks - hs.bad.length}/${hs.checks}`);
  [...hi.bad, ...hs.bad].forEach((x) => console.log('  ', x));
  bad += hi.bad.length + hs.bad.length;
}
// the Setup tab's Monitor Adjust, EVF Adjust and Bluetooth rows in an E143 play session (test_menuadjust.mjs,
// docs/om1-menu-spec.md section 16): the drawn cells == refs/menuref.mjs, with its controls
if (take("the adjust and Bluetooth rows in a play session")) {
  const { menuAdjustSession } = await import('../test/test_menuadjust.mjs');
  const ma = await menuAdjustSession();
  console.log(`the adjust and Bluetooth rows in a play session: ${ma.checks - ma.bad.length}/${ma.checks}`);
  ma.bad.forEach((x) => console.log('  ', x));
  bad += ma.bad.length;
}
// the display an adjust screen takes for itself: EVF Adjust on the EVF, Monitor Adjust on the monitor, and the way back
// (test_evfadjust.mjs, docs/hle-gaps/4.9.md 4.9.11); E143 here, also under control camapp 1, E146, E147 and E148 each
// in a process of its own, and so five older bodies, whose EVF Adjust waits for the background draw's answer or for the
// TFT the application has fixed (4.9.13)
if (take("the adjust screens' own display")) {
  const { evfAdjust, ADJUST_BODIES, OLDER_BODIES } = await import('../test/test_evfadjust.mjs');
  const othersRun = Promise.all([...ADJUST_BODIES, ...OLDER_BODIES].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_evfadjust.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const ea = await evfAdjust(), others = await othersRun, failed = others.filter(([, rc]) => rc !== 0);
  console.log(`the adjust screens' own display: E143 ${ea.checks - ea.bad.length}/${ea.checks}, ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...ea.bad, ...failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += ea.bad.length + failed.length;
}
// Setup page 6's clock and Firmware Version rows (test_menupage6.mjs, docs/om1-menu-spec.md section 18): the
// reference's format and counter rules, then E143 play sessions with the firmware's counter and after CLOCK: the drawn
// clock cell and version text == refs/menuref.mjs, with its controls
if (take("page 6's clock and Firmware Version rows")) {
  const { menuPage6Units, menuPage6Session } = await import('../test/test_menupage6.mjs');
  const pu = menuPage6Units(), ps = await menuPage6Session();
  console.log(`page 6's clock and Firmware Version rows: the rules ${pu.checks - pu.bad.length}/${pu.checks}; the sessions ${ps.checks - ps.bad.length}/${ps.checks}`);
  [...pu.bad, ...ps.bad].forEach((x) => console.log('  ', x));
  bad += pu.bad.length + ps.bad.length;
}
// the firmware version the camera shows (S-FWVERSION, docs/hle-gaps/4.7.md 4.7.58; test_fwversion.mjs): the version step's
// rule on every unpacked body against its .BIN, then a file's Exif Software and the menu's page against the .BIN's
// version field, E143 here, E146, E147, E148 and E118 each in a process of its own
if (take("the firmware version")) {
  const { fwversionUnits, fwversionImages, fwversionSession } = await import('../test/test_fwversion.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E148', 'E118'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_fwversion.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, childState(r), childLines(r)];
  }));
  const vu = fwversionUnits(), vi = fwversionImages(), vs = await fwversionSession(), others = await othersRun;
  console.log(`the firmware version: the rule ${vu.checks - vu.bad.length}/${vu.checks}, the bodies ${vi.checks - vi.bad.length}/${vi.checks}, E143's session ${vs.checks - vs.bad.length}/${vs.checks}; ${others.map(([m, state]) => `${m} ${state}`).join(', ')}`);
  [...vu.bad, ...vi.bad, ...vs.bad, ...others.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  parts(vi); parts(vs);
  bad += vu.bad.length + vi.bad.length + vs.bad.length + others.filter(([, state]) => state === 'FAILED').length;
}
// the firmware update from the card (docs/hle-gaps/4.7.md 4.7.75; test_fwupdate.mjs): S-SCPUBOOT's protocol, the server's
// rule on every unpacked body, then E143's update screens from a cut, a damaged, another body's and an untouched file up
// to OK or NG with every write recorded and none done; E146 and E147 each in a process of its own
if (take("the firmware update from the card")) {
  const { fwupdateUnits, fwupdateImages, fwupdateSession } = await import('../test/test_fwupdate.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_fwupdate.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, childState(r), childLines(r)];
  }));
  const uu = fwupdateUnits(), ui = fwupdateImages(), us = await fwupdateSession(), others = await othersRun;
  console.log(`the firmware update from the card: the boot loader ${uu.checks - uu.bad.length}/${uu.checks}, the bodies ${ui.checks - ui.bad.length}/${ui.checks}, E143's sessions ${us.checks - us.bad.length}/${us.checks}; ${others.map(([m, state]) => `${m} ${state}`).join(', ')}`);
  [...uu.bad, ...ui.bad, ...us.bad, ...others.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  parts(ui); parts(us);
  bad += uu.bad.length + ui.bad.length + us.bad.length + others.filter(([, state]) => state === 'FAILED').length;
}
// Setup's Pixel Mapping on a sensor without defects (S-PIXCLEAN) and a picture after it (test_menupages.mjs,
// docs/hle-gaps/4.7.md 4.7.76), on E143, E146 and E147 (each in a process of its own)
if (take("Pixel Mapping")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_menupages.mjs', import.meta.url).pathname, '--pixmap'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`Pixel Mapping: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log('  ', `${m}: ${l.trim()}`)));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// Setup's Certification page on the NAND extract (test_menupages.mjs, docs/hle-gaps/4.4.md 4.4.18): its frame the whole
// .BIN's, on E143, E146 and E147 (each in a process of its own)
if (take("the Certification page")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_menupages.mjs', import.meta.url).pathname, '--cert'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the Certification page: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log('  ', `${m}: ${l.trim()}`)));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the MS count (H-MECCOUNT, docs/hle-gaps/4.6.md 4.6.6): the mechanism driver's counter sites on E143, E146 and E147 (each
// in a process of its own), PAGE 2's MS row after three shots on E143, and the count over a power cycle under S-NVRAM
if (take("the MS count")) {
  const { mecCountSites, mecCountSession } = await import('../test/test_hidemode.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_hidemode.mjs', import.meta.url).pathname, '--mec'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, childLines(r)];
  }));
  const ms = await mecCountSites(), mc = await mecCountSession();
  const others = await othersRun;
  console.log(`the MS count: E143's sites ${ms.checks - ms.bad.length}/${ms.checks}, its sessions ${mc.checks - mc.bad.length}/${mc.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ms.bad, ...mc.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ms.bad.length + mc.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the OSD engine's picture runs across a row end (A-BMPWRAP): the units, then Caduceus for OM-3's v0.29 guides on E147
// in a process of its own when OM_CADUCEUS names their checkout (skipped otherwise; their bytes are read there)
if (take("OSD runs across a row end (A-BMPWRAP)")) {
  const { osdWrapUnits } = await import('../test/test_osdwrap.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_osdwrap.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const ou = osdWrapUnits();
  const r = await rRun;
  const out = (r.stdout + r.stderr).trim().split('\n'), skipped = r.status === 0 && out.some(isNotRun);
  console.log(`OSD runs across a row end (A-BMPWRAP): units ${ou.checks - ou.bad.length}/${ou.checks}; their guides on E147 ${skipped ? 'NOT RUN' : r.status === 0 ? 'ok' : 'FAILED'}`);
  [...ou.bad, ...(r.status === 0 ? [] : out.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += ou.bad.length + (r.status === 0 ? 0 : 1);
}
// the publication audit (bin/pubaudit.mjs) on a throwaway repository with made-up firmware
if (take("publication audit")) {
  const { pubauditTests } = await import('../test/test_pubaudit.mjs');
  const pa = await pubauditTests();
  console.log(`publication audit: ${pa.checks - pa.bad.length}/${pa.checks}`);
  pa.bad.forEach((x) => console.log('  ', x));
  bad += pa.bad.length;
}
// the HDMI port: its device and sink without firmware, then a plug in play: E143 here, E146 and E147 each in a process
// of its own (the model is fixed when the lab is imported)
if (take("HDMI port")) {
  const { hdmiUnits, hdmiSession } = await import('../test/test_hdmi.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_hdmi.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const hu = hdmiUnits(), hs = await hdmiSession();
  const others = await othersRun;
  console.log(`HDMI port: units ${hu.checks - hu.bad.length}/${hu.checks}; plug in play (E143) ${hs.checks - hs.bad.length}/${hs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...hu.bad, ...hs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += hu.bad.length + hs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the HDMI plug under control camapp 3 on E143: the GUI's planes on channel 0, the unplug back to the TFT
if (take("HDMI under control camapp 3 (E143)")) {
  const { hdmiCamapp3Session } = await import('../test/test_hdmi.mjs');
  const r = await hdmiCamapp3Session();
  console.log(`HDMI under control camapp 3 (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the keys with the HDMI cable in on E143, E146 and E147: MENU, playback and a shot on channel 0, the infoframe the menu sends
if (take("HDMI: the keys with the cable in (E143, E146, E147)")) {
  const { hdmiMenuSession } = await import('../test/test_hdmi.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const o = await spawnPool(process.execPath, [new URL('../test/test_hdmi.mjs', import.meta.url).pathname, '--menu'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, o.status, (o.stdout + o.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || o.status !== 0)];
  }));
  const r = await hdmiMenuSession(), others = await othersRun;
  console.log(`HDMI: the keys with the cable in: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the live view on the HDMI output (src/lab/hdmilv.mjs), docs/hle-gaps/4.9.md 4.9.9
if (take("HDMI: the live view with the cable in (E143, E146, E147)")) {
  const { hdmiLiveSession } = await import('../test/test_hdmi.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const o = await spawnPool(process.execPath, [new URL('../test/test_hdmi.mjs', import.meta.url).pathname, '--live'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, o.status, (o.stdout + o.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || o.status !== 0)];
  }));
  const r = await hdmiLiveSession(), others = await othersRun;
  console.log(`HDMI: the live view with the cable in: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the sinks to choose from and the formats they lead to (src/lab/edid.mjs SINKS), docs/hle-gaps/4.9.md 4.9.12
if (take("HDMI: other sinks (E143, E146, E147)")) {
  const { hdmiSinkSession } = await import('../test/test_hdmi.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const o = await spawnPool(process.execPath, [new URL('../test/test_hdmi.mjs', import.meta.url).pathname, '--sinks'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, o.status, (o.stdout + o.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || o.status !== 0)];
  }));
  const r = await hdmiSinkSession(), others = await othersRun;
  console.log(`HDMI: other sinks: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// a sink that refuses its EDID, and the loss of one of its two lines, docs/hle-gaps/4.9.md 4.9.14
if (take("HDMI: failure and loss of the sink (E143, E146, E147)")) {
  const { hdmiLossSession } = await import('../test/test_hdmi.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const o = await spawnPool(process.execPath, [new URL('../test/test_hdmi.mjs', import.meta.url).pathname, '--loss'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, o.status, (o.stdout + o.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || o.status !== 0)];
  }));
  const r = await hdmiLossSession(), others = await othersRun;
  console.log(`HDMI: failure and loss of the sink: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// MENU on the warning a refused EDID leaves: the application's own power-off, docs/hle-gaps/4.9.md 4.9.15
if (take("HDMI: the power-off from No Connection (E143, E146, E147)")) {
  const { hdmiForceSession } = await import('../test/test_hdmi.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const o = await spawnPool(process.execPath, [new URL('../test/test_hdmi.mjs', import.meta.url).pathname, '--force'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, o.status, (o.stdout + o.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || o.status !== 0)];
  }));
  const r = await hdmiForceSession(), others = await othersRun;
  console.log(`HDMI: the power-off from No Connection: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the HDMI output's picture on the pages (test_hdmipage.mjs): its units here, and E143, E146 and E147 on the node player's
// page and the browser player's in Chrome, a process each
if (take("the HDMI picture on the pages")) {
  const { hdmipageUnits } = await import('../test/test_hdmipage.mjs');
  const rRuns = Promise.all(['E143', 'E146', 'E147'].flatMap((m) => ['play', 'web'].map(async (host) => [`${m} ${host}`,
    await spawnPool(process.execPath, [new URL('../test/test_hdmipage.mjs', import.meta.url).pathname, '--browser', host], { env: { ...process.env, OM_EMU_MODEL: m } })])));
  const u = await hdmipageUnits(), runs = await rRuns;
  console.log(`the HDMI picture on the pages: units ${u.checks - u.bad.length}/${u.checks}; in Chrome ${runs.map(([n, r]) => `${n} ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`).join(', ')}`);
  [...u.bad, ...runs.filter(([, r]) => r.status !== 0).flatMap(([n, r]) => (r.stdout + r.stderr).trim().split('\n').filter((l) => !l.startsWith('   note:')).map((l) => `${n}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + runs.filter(([, r]) => r.status !== 0).length;
}
// the USB cable at the event level (S-USBCABLE): plug and unplug through the sub-CPU's PC13 on E143
if (take("USB cable (E143)")) {
  const { usbSession } = await import('../test/test_usbcable.mjs');
  const r = await usbSession();
  console.log(`USB cable (E143): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the cable plugged in and pulled out in playback and in its menu, on E143, E146 and E147, a process each
if (take("USB cable in playback")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_usbcable.mjs', import.meta.url).pathname, '--play'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const failed = runs.filter(([, r]) => r.status !== 0);
  console.log(`USB cable in playback: E143, E146 and E147 ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  failed.forEach(([m, r]) => console.log(`   ${m}: ${childLines(r).join('\n   ')}`));
  bad += failed.length;
}
// a session with no USB cable (USB_IDLE 'out'): the lever's off follows the application's own shutdown on E143
if (take("USB idle out (E143)")) {
  const { usbIdleSessions } = await import('../test/test_usbcable.mjs');
  const r = await usbIdleSessions();
  console.log(`USB idle out (E143): ${r.checks - r.bad.length}/${r.checks}`);
  (r.skipped ?? []).forEach((x) => notRun('USB idle out (E143)', x));
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the unplug with the lever off from a session kept on (control camapp 3 on E143): the application's own power-off
// followed to its last write; with the lever on the firmware's sequence declines it (docs/hle-gaps/4.3.md 4.3.43)
if (take("USB unplug power-off (E143)")) {
  const { unplugOffSessions } = await import('../test/test_usbcable.mjs');
  const r = await unplugOffSessions();
  console.log(`USB unplug power-off (E143): ${r.checks - r.bad.length}/${r.checks}`);
  (r.skipped ?? []).forEach((x) => notRun('USB unplug power-off (E143)', x));
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the USB plug under control camapp 3 from a start with the cable out: without S-USBHOST CA_MAIN's handler ends, with
// it command 38 PC_START_PC_USB_SELECT, "One Moment" and the PC application's startPc on E143
if (take("USB select control (E143)")) {
  const { usbSelectSession } = await import('../test/test_usbselect.mjs');
  for (const host of [false, true]) {
    const r = await usbSelectSession(host);
    console.log(`USB select ${host ? 'with S-USBHOST' : 'control'} (E143): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// the play option --usb host: the composed select screen on E143, E146 and E147, a row's OK, the unplug's power-off;
// control: --usb cable keeps the shooting screen (docs/hle-gaps/4.10.md 4.10.6); the plug with the eye at the finder,
// whose select screen the firmware puts on the TFT (control: the mutant output-unfollowed); the plug with the play module
// off and no picture on the card
if (take("USB select, --usb host (E143, E146, E147)")) {
  const { usbModeUnits, usbScreenSession, usbPlayOffSession } = await import('../test/test_usbselect.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_usbselect.mjs', import.meta.url).pathname, 'screen', 'playoff'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r];
  }));
  for (const r of [await usbModeUnits(), await usbScreenSession(false), await usbScreenSession(true),
    await usbScreenSession(true, true), await usbScreenSession(true, true, 'output-unfollowed'), await usbPlayOffSession()]) {
    console.log(`USB select, --usb host (E143): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  for (const [m, r] of await othersRun) {
    console.log(`USB select, --usb host (${m}): ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { console.log(r.stdout ?? '', r.stderr ?? ''); bad += 1; }
  }
}
// the USB device side behind --usb host: the controller's model without firmware, the USB tasks' start, Storage's
// connection up to the wait for a host, the unplug, and the reboot request with no host refused by name; control: --usb
// cable starts none of it (docs/hle-gaps/4.10.md 4.10.8)
if (take("USB device start (E143, E146, E147)")) {
  const { usbDevUnits, usbStartSession, usbNoHostSession, usbCableSession } = await import('../test/test_usbdev.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_usbdev.mjs', import.meta.url).pathname, 'start', 'nohost'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r];
  }));
  const said = (name, r) => {
    console.log(`USB device start (E143) ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  };
  said('usbDevUnits', await usbDevUnits());
  for (const run of [usbStartSession, usbNoHostSession, usbCableSession]) said(run.name, await run());
  for (const [m, r] of await othersRun) {
    console.log(`USB device start (${m}): ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { console.log(r.stdout ?? '', r.stderr ?? ''); bad += 1; }
  }
}
// the scripted PTP host at the USB transport's queue: the containers without firmware, DeviceInfo, OpenSession, unknown
// operations and the unplug; the shooting control and the live view's buffer on E143 (docs/hle-gaps/4.10.md 4.10.11)
if (take("PTP host (E143, E146, E147)")) {
  const { ptpHostUnits, ptpHostSession, ptpNoCamcSession } = await import('../test/test_ptphost.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_ptphost.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r];
  }));
  for (const [run, r] of [[ptpHostUnits, await ptpHostUnits()], [ptpHostSession, await ptpHostSession()], [ptpNoCamcSession, await ptpNoCamcSession()]]) {
    console.log(`PTP host (E143) ${run.name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  for (const [m, r] of await othersRun) {
    console.log(`PTP host (${m}): ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { console.log(r.stdout ?? '', r.stderr ?? ''); bad += 1; }
  }
}
// a picture under the scripted host's shooting control: ObjectAdded, the JPEG as the half press is let go, E146's press
// states (docs/hle-gaps/4.10.md 4.10.13)
if (take("tethered picture (E143, E146)")) {
  const { tetherUnits, tetherRules, tetherSession, tetherControl } = await import('../test/test_tether.mjs');
  const e146 = spawnPool(process.execPath, [new URL('../test/test_tether.mjs', import.meta.url).pathname, 'session', 'press'], { env: { ...process.env, OM_EMU_MODEL: 'E146' } });
  for (const [name, r] of [['tetherUnits', await tetherUnits()], ['tetherRules', await tetherRules()], ['tetherSession', await tetherSession()], ['tetherControl', await tetherControl()]]) {
    console.log(`tethered picture (E143) ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  const r = await e146;
  console.log(`tethered picture (E146): ${r.status === 0 ? 'ok' : 'FAILED'}`);
  if (r.status !== 0) { console.log(r.stdout ?? '', r.stderr ?? ''); bad += 1; }
}
// a picture and the live view for the PC under its shooting control: the rules over made-up code and on the bodies, 9484,
// D0DC = 1 with 9493, 9494, no answer and a Multiple Exposure, D0DC = 3, the control (docs/hle-gaps/4.10.md 4.10.14)
if (take("PTP picture (E143, E146, E147)")) {
  const { ptpPictureUnits } = await import('../test/test_ptppicture.mjs');
  const u = await ptpPictureUnits(), file = new URL('../test/test_ptppicture.mjs', import.meta.url).pathname;
  console.log(`PTP picture ptpPictureUnits: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  const RUNS = [['E143', 'rules', 'pc', 'cancel'], ['E143', 'none', 'both', 'multi', 'card'], ['E146', 'rules', 'pc', 'both'], ['E146', 'none', 'multi'], ['E147', 'rules']];
  for (const [names, r] of await Promise.all(RUNS.map(async ([m, ...names]) => [`${m} ${names.join(', ')}`, await spawnPool(process.execPath, [file, ...names], { env: { ...process.env, OM_EMU_MODEL: m } })]))) {
    console.log(`PTP picture (${names}): ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { console.log(r.stdout ?? '', r.stderr ?? ''); bad += 1; }
  }
}
// more than one picture for the PC: Rec View on, presses, a sequential, an AE bracket and RAW + JPEG that wait behind one
// another in REC_FILE, no buffer left, the card out (docs/hle-gaps/4.10.md 4.10.16)
if (take("tethered pictures in a row (E143, E146)")) {
  const { queueUnits } = await import('../test/test_tetherqueue.mjs');
  const file = new URL('../test/test_tetherqueue.mjs', import.meta.url).pathname, qu = await queueUnits();
  console.log(`tethered pictures in a row, whose answer REC_FILE gives: ${qu.checks - qu.bad.length}/${qu.checks}`);
  qu.bad.forEach((x) => console.log('  ', x));
  bad += qu.bad.length;
  const RUNS = [['E143', 'card', 'queue', 'gone', 'slot2'], ['E143', 'burst', 'bracket', 'raw', 'full'], ['E146', 'card', 'queue', 'gone'], ['E146', 'burst', 'bracket', 'raw', 'slot2']];
  for (const [names, r] of await Promise.all(RUNS.map(async ([m, ...names]) => [`${m} ${names.join(', ')}`, await spawnPool(process.execPath, [file, ...names], { env: { ...process.env, OM_EMU_MODEL: m } })]))) {
    console.log(`tethered pictures in a row (${names}): ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { console.log(r.stdout ?? '', r.stderr ?? ''); bad += 1; }
  }
}
// the USB select screen with the factory's shipping info DPS taken as 1 (A-SHIPDPS): drawn after a plug; the unplug's
// power-off with the lever off; Exit and the lever-on refusal
if (take("USB select screen (E143)")) {
  const { usbDpsSession } = await import('../test/test_usbselect.mjs');
  for (const leverOff of [true, false]) {
    const r = await usbDpsSession(leverOff);
    console.log(`USB select screen, ${leverOff ? 'unplug with the lever off' : 'Exit and unplug'} (E143): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// USB Storage: the card lent to the computer, its folder deleted and copied, the eject, the unplug with the lever on and
// a photo after it (test_usbstore.mjs; docs/hle-gaps/4.10.md 4.10.10): each body in a process of its own
if (take("USB Storage")) {
  const { usbStoreUnits } = await import('../test/test_usbstore.mjs');
  const u = usbStoreUnits(), test = new URL('../test/test_usbstore.mjs', import.meta.url).pathname;
  const runs = await Promise.all(['E143', 'E146', 'E147', 'E144', 'E148'].map(async (m) => {
    const r = await spawnPool(process.execPath, [test, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`USB Storage: units ${u.checks - u.bad.length}/${u.checks}; ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : `exit ${rc}`}`).join(', ')}`);
  [...u.bad, ...runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + runs.filter(([, rc]) => rc !== 0).length;
}
// the accelerometer: its sample without firmware, then checks/check_level.mjs on E146 and E147 and its PER_ROTATE
// groups R1 and R2 (PER_ROTATE by default, with their mutant on E143) on E143, E146 and E147, and the tilt in the
// status on E143 (test_tiltstatus.mjs), each in a process of its own
// (E143's default runs are checks/runs.json's; the model is fixed when the lab is imported)
if (take("accelerometer")) {
  const { accUnits } = await import('../test/test_acc.mjs');
  const statusRun = spawnPool(process.execPath, [new URL('../test/test_tiltstatus.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const runsRun = Promise.all([['E146', []], ['E143', ['--only', 'R1,R2']], ['E143', ['--only', 'R1,R2', '--mutants']], ['E146', ['--only', 'R1,R2']],
    ['E147', []], ['E147', ['--only', 'R1,R2']]].map(async ([m, args]) => {
    const r = await spawnPool(process.execPath, [new URL('../checks/check_level.mjs', import.meta.url).pathname, ...args], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [`${m}${args.length ? ' ' + args.join(' ') : ''}`, r];
  }));
  const au = accUnits();
  const runs = [...await runsRun, ['the tilt in the status', await statusRun]];
  console.log(`accelerometer: sample units ${au.checks - au.bad.length}/${au.checks}; check_level ${runs.map(([n, r]) => `${n} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...au.bad, ...runs.flatMap(([n, r]) => (r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${n}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += au.bad.length + runs.filter(([, r]) => r.status !== 0).length;
}
// Level Adjust and the gauge on the bodies check_level does not know (test_acc.mjs accSession, docs/hle-gaps/4.4.md
// 4.4.18), each in a process of its own; on the TG bodies the gauge and the orientation alone (gaugeSession,
// docs/model-survey.md finding 202)
if (take("the accelerometer on the other bodies")) {
  const runs = await Promise.all(['E148', 'E144', 'E139', 'E137', 'E142', 'E140', 'E145', 'E129', 'E132'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_acc.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the accelerometer on the other bodies: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log('  ', `${m}: ${l.trim()}`)));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the picture's orientation tag (test_orient.mjs): the tilt token, the sites on E143, E146 and E147 by their bytes,
// then S2 in portrait with the default --rotate (PER_ROTATE) and the control with --rotate off on E143 here, E146 and
// E147 each in a process of its own; and four pictures, one for each pose, on the TG bodies (orientShots)
if (take("the orientation tag")) {
  const { orientUnits, orientSites, orientSession } = await import('../test/test_orient.mjs');
  const runsRun = Promise.all(['E146', 'E147', 'E145', 'E129', 'E132'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_orient.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const ou = await orientUnits(), oi = await orientSites(), os = await orientSession();
  const runs = await runsRun;
  const lines = (r) => (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`the orientation tag: units ${ou.checks - ou.bad.length}/${ou.checks}; sites ${oi.checks - oi.bad.length}/${oi.checks}; E143 ${os.checks - os.bad.length}/${os.checks}; ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ou.bad, ...oi.bad, ...os.bad, ...runs.flatMap(([m, r]) => (r.status === 0 ? [] : lines(r).map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ou.bad.length + oi.bad.length + os.bad.length + runs.filter(([, r]) => r.status !== 0).length;
}
// the card and the file system (storage.mjs): the card model and the FAT and exFAT readers without firmware, then play
// sessions whose card the firmware formats and mounts itself: E143 here (an 8 GiB SDHC card, then blank 64 and 128 GiB
// SDXC cards, whose findings print as notes), and E146, E147, E144, E142 and E134 (the OM-1 family, the E144 family,
// the E142 lineage and the E-M1X, whose card needs UI_OUT) each in a process of its own (the model is fixed when the
// lab is imported); each with the HLS media side where the body runs it (Card Formatting from the menu, the card out
// and in: E146, E147 and E148 as E143; E144, E142, E134, E137, E125, E133 and E129 by the rule), and that side alone
// on E122, E118 and E120 (the E118 family's, read by a rule), on E139, E140, E145 and E132 (the E144 family's bodies
// whose session is not run here) and on E130; E148, E137 and E125 for the E144 family's REC_FILE
// natively in the forms the others do not take (Exif 0300, the E137 date set, two file contexts with Exif 0230;
// src/fw/facts.mjs recFileQueue); E122, E118 and E120 also for their S2 files, which their own REC_FILE records
// natively in the family's older REC version (src/fw/facts.mjs recFileFrame)
if (take("card and file system")) {
  const { storageUnits, storageSession, storageSdxc } = await import('../test/test_storage.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E144', 'E142', 'E134', 'E148', 'E137'].map((m) => [m, '--session']).map(async ([m, arg]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_storage.mjs', import.meta.url).pathname, arg], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [arg === '--session' ? m : `${m} ${arg}`, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const su = storageUnits(), ss = await storageSession(), sx = await storageSdxc();
  const others = await othersRun;
  console.log(`card and file system: card model, FAT and exFAT readers ${su.checks - su.bad.length}/${su.checks}; in play (E143) ${ss.checks - ss.bad.length}/${ss.checks}; SDXC (E143) ${sx.checks - sx.bad.length}/${sx.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  sx.notes.forEach((x) => console.log('   note:', x));
  [...su.bad, ...ss.bad, ...sx.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + ss.bad.length + sx.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
if (take("card and file system on the other bodies")) {
  // E130, E133 and E129 for REC_FILE natively in the REC version before the E144 family's, each in a form the other
  // two do not take (E133's rec_jpeg_exec, E129's date set; src/fw/facts.mjs recFileInline), E132 for its record step
  // through rec_file_destination_record and E145 for the family's version with an inlined loop (recFileQueue)
  // the HLS media side (Format from Card Setup, the card out and in, a picture after each) is part of --session on every
  // body that has it; alone (--hls) on E139 and E140, which have no --session run here
  const others = await Promise.all([...['E125', 'E130', 'E133', 'E129', 'E132', 'E145', 'E122', 'E118', 'E120'].map((m) => [m, '--session']), ...['E139', 'E140'].map((m) => [m, '--hls'])].map(async ([m, arg]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_storage.mjs', import.meta.url).pathname, arg], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [arg === '--session' ? m : `${m} ${arg}`, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`card and file system in play: ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += others.filter(([, rc]) => rc !== 0).length;
}
// the host's card writer (src/lab/cardfs.mjs): its units, then the firmware mounting a card it wrote (a picture put
// back under a later DCF number, a file of the host's own): E143 here, E147 in a process of its own
if (take("card writer")) {
  const { cardfsUnits, cardCliTests, cardfsSession } = await import('../test/test_cardfs.mjs');
  const othersRun = Promise.all(['E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_cardfs.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const cu = cardfsUnits(), cc = cardCliTests(), cs = await cardfsSession();
  const others = await othersRun;
  console.log(`card writer: units ${cu.checks - cu.bad.length}/${cu.checks}; bin/card.mjs ${cc.checks - cc.bad.length}/${cc.checks}; in play (E143) ${cs.checks - cs.bad.length}/${cs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...cu.bad, ...cc.bad, ...cs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += cu.bad.length + cc.bad.length + cs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the HLS media side with a 64 GiB SDXC card (test_sdxchls.mjs; docs/hle-gaps/4.8.md 4.8.19): E146, E147, E148 and E139
// in processes of their own (E143's is storageSdxc's above; E144 stopped at its start's divide, 4.8.7: since
// 2026-12-14 the default --cpu-faults lenient runs on past it under A-CPU-DIV0, emu/FIDELITY-NOTES.md 3.2, its HLS side
// not tried)
if (take("the HLS side with an SDXC card")) {
  const runs = await Promise.all(['E146', 'E147', 'E148', 'E139'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_sdxchls.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, childLines(r)];
  }));
  console.log(`the HLS side with an SDXC card: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the end of a GUI animation under camapp 1 (test_animend.mjs, S-ANIMATION; docs/hle-gaps/4.1.md 4.1.50): its units
// here, E118, E120 and E122 each in a process of its own
if (take("the end of a GUI animation")) {
  const { animendUnits } = await import('../test/test_animend.mjs');
  const run = async (model) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_animend.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: model } });
    return { model, ok: r.status === 0, lines: r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${model}: ${l.trim()}`) };
  };
  const rRuns = Promise.all(['E118', 'E120', 'E122'].map(run));
  const au = await animendUnits();
  const runs = await rRuns;
  console.log(`the end of a GUI animation: units ${au.checks - au.bad.length}/${au.checks}; ${runs.map((r) => `${r.model} ${r.ok ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...au.bad, ...runs.flatMap((r) => r.lines)].forEach((x) => console.log('  ', x));
  bad += au.bad.length + runs.filter((r) => !r.ok).length;
}
// live view and the TFT / EVF switch on the kind-3 VSC (test_k3lv.mjs, S-K3IMG; docs/hle-gaps/4.9.md 4.9.4, 4.9.5): its
// units here, E118, E122 and E120 each in a process of its own
if (take("live view on the kind-3 VSC")) {
  const { k3lvUnits } = await import('../test/test_k3lv.mjs');
  const runs = ['E118', 'E122', 'E120'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_k3lv.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const ku = await k3lvUnits(), out = [], fails = [...ku.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`live view on the kind-3 VSC: units ${ku.checks - ku.bad.length}/${ku.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += ku.bad.length;
}
// the live view's histogram where S-TRAACK answers for the application (test_livehist.mjs; docs/hle-gaps/4.2.md 4.2.15):
// its units here, the kind-3 bodies, the kind-2 ones of each way of drawing the box and E143 in a process each, and
// E143's bins against those of control camapp 3
if (take("live view's histogram")) {
  const { livehistUnits } = await import('../test/test_livehist.mjs');
  const file = new URL('../test/test_livehist.mjs', import.meta.url).pathname;
  const runs = [...['E122', 'E118', 'E120', 'E144', 'E139', 'E145', 'E129', 'E132', 'E143'].map((m) => [m, '--session']), ['E143', '--native']]
    .map(([m, part]) => [`${m}${part === '--native' ? ' against camapp 3' : ''}`, spawnPool(process.execPath, [file, part], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const lu = await livehistUnits(), out = [], fails = [...lu.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`live view's histogram: units ${lu.checks - lu.bad.length}/${lu.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += lu.bad.length;
}
// the live view on the kind-2 VSC through the body's own TH API (test_k2lv.mjs; docs/model-survey.md finding 169): its
// units here, a body of each bank, request layout and panel in a process of its own (E144, E148 and E125 on the EVF
// too)
if (take("live view on the kind-2 VSC")) {
  const { k2lvUnits } = await import('../test/test_k2lv.mjs');
  const runs = ['E144', 'E148', 'E137', 'E134', 'E125', 'E130', 'E145', 'E129'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_k2lv.mjs', import.meta.url).pathname, '--session'],
    { env: { ...process.env, OM_EMU_MODEL: m, OM_EMU_K2LV_EVF: ['E144', 'E148', 'E125'].includes(m) ? '1' : '' } })]);
  const ku = await k2lvUnits(), out = [], fails = [...ku.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`live view on the kind-2 VSC: units ${ku.checks - ku.bad.length}/${ku.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += ku.bad.length;
}
// the live view's area on both displays against the application's own histogram request (test_lvarea.mjs, H-REQ;
// docs/hle-gaps/4.9.md 4.9.8): its units here, E143, E146 and E147 each in a process of its own
if (take("the live view's area")) {
  const { lvAreaUnits } = await import('../test/test_lvarea.mjs');
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_lvarea.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const lu = await lvAreaUnits(), out = [], fails = [...lu.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`the live view's area: units ${lu.checks - lu.bad.length}/${lu.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += lu.bad.length;
}
// the part of the sensor the live view shows (test_lvloupe.mjs, A-LVZOOM; docs/hle-gaps/4.2.md 4.2.12): its units here,
// E143, E146 and E147 each in a process of its own
if (take("the live view's magnified part")) {
  const { lvLoupeUnits } = await import('../test/test_lvloupe.mjs');
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_lvloupe.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const lu = await lvLoupeUnits(), out = [], fails = [...lu.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`the live view's magnified part: units ${lu.checks - lu.bad.length}/${lu.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += lu.bad.length;
}
// magnify where the shooting component does not run (test_lvloupe.mjs --stand-in, S-LVMAGNIFY; docs/model-survey.md
// finding 187): its rules on the bodies in unpacked/ and the six bodies' sessions, each in a process of its own
if (take("magnify without the shooting component")) {
  const file = new URL('../test/test_lvloupe.mjs', import.meta.url).pathname, runs = [['the rules', spawnPool(process.execPath, [file, '--rules'], { env: process.env })],
    ...['E118', 'E120', 'E122', 'E139', 'E144', 'E148'].map((m) => [m, spawnPool(process.execPath, [file, '--stand-in'], { env: { ...process.env, OM_EMU_MODEL: m } })])];
  const out = [], fails = [];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`magnify without the shooting component: ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
}
// the eye sensor / LV switch on the E144 family's bodies (test_eyeswitch.mjs; docs/model-survey.md finding 170): its
// units here, each body with an EVF and each that refuses it (no EVF) in a process of its own
if (take("the eye switch on the E144 family")) {
  const { eyeswitchUnits, EYE_BODIES, NO_EVF } = await import('../test/test_eyeswitch.mjs');
  const runs = [...EYE_BODIES, ...NO_EVF].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_eyeswitch.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const eu = await eyeswitchUnits(), out = [], fails = [...eu.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`the eye switch on the E144 family: units ${eu.checks - eu.bad.length}/${eu.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += eu.bad.length;
}
// the eye sensor / LV switch in playback and while recording (test_eyeplay.mjs; docs/hle-gaps/4.9.md 4.9.10): its units
// here, each body with an EVF in a process of its own
const eyeplayPart = async (part) => {
  const { eyeplayUnits, EYEPLAY_BODIES } = await import('../test/test_eyeplay.mjs');
  const runs = partOf(EYEPLAY_BODIES, part).map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_eyeplay.mjs', import.meta.url).pathname, '--session', '--start'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const eu = part[0] === 1 ? await eyeplayUnits() : null, out = [], fails = [...eu?.bad ?? []];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`the eye switch in playback and REC: ${eu ? `units ${eu.checks - eu.bad.length}/${eu.checks}; ` : ''}${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += eu?.bad.length ?? 0;
};
if (take("the eye switch in playback and REC, 1 of 2")) {
  await eyeplayPart([1, 2]);
}
if (take("the eye switch in playback and REC, 2 of 2")) {
  await eyeplayPart([2, 2]);
}
// Card Setup's All Erase on the 15 bodies whose application runs the media control itself (test_carderase.mjs;
// docs/model-survey.md finding 212): the rule on the images here, each body's session in a process of its own
if (take("Card Setup's All Erase")) {
  const { eraseAlbumUnits, CARD_ERASE_BODIES } = await import('../test/test_carderase.mjs');
  const runs = CARD_ERASE_BODIES.map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_carderase.mjs', import.meta.url).pathname, ...(m === 'E122' || m === 'E137' ? ['--controls'] : [])], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = await eraseAlbumUnits();
  console.log(`the erase all's request to the album manager: ${u.checks - u.bad.length}/${u.checks}`);
  parts(u);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  for (const [m, run] of runs) {
    const r = await run;
    console.log(r.status === 0 ? r.stdout.trim() : `${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// The playback menu's Reset Protect on the same bodies (test_carderase.mjs --protect; docs/hle-gaps/4.3.md 4.3.124), each
// session in a process of its own; the control, the command not taken, on E144 and E122
if (take("the playback menu's Reset Protect")) {
  const { CARD_ERASE_BODIES } = await import('../test/test_carderase.mjs');
  const runs = CARD_ERASE_BODIES.map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_carderase.mjs', import.meta.url).pathname, '--protect', ...(m === 'E122' || m === 'E144' ? ['--controls'] : [])], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run;
    console.log(r.status === 0 ? r.stdout.trim() : `${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// LV and the eye after a turn of the mode dial, and PLAY after an arrow in the finder, on E118, E120, E122, E130 and
// E140 (test_modeeye.mjs; docs/model-survey.md finding 212), each in a process of its own
if (take("the eye after the mode dial")) {
  const runs = ['E118', 'E120', 'E122', 'E130', 'E140'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_modeeye.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run;
    console.log(r.status === 0 ? r.stdout.trim() : `${m}: ${childSaid(r)}`);
    if (r.status !== 0) bad += 1;
  }
}
// S-LENS's attach and valid flags in the body's own words (test_lensflags.mjs; docs/hle-gaps/4.4.md 4.4.8): its units
// here, E118, E120 and E122 each in a process of its own
if (take("the lens flags")) {
  const { lensflagsUnits } = await import('../test/test_lensflags.mjs');
  const run = async (model) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_lensflags.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: model } });
    return { model, ok: r.status === 0, lines: r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${model}: ${l.trim()}`) };
  };
  const rRuns = Promise.all(['E118', 'E120', 'E122'].map(run));
  const lu = await lensflagsUnits();
  const runs = await rRuns;
  console.log(`the lens flags: units ${lu.checks - lu.bad.length}/${lu.checks}; ${runs.map((r) => `${r.model} ${r.ok ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...lu.bad, ...runs.flatMap((r) => r.lines)].forEach((x) => console.log('  ', x));
  bad += lu.bad.length + runs.filter((r) => !r.ok).length;
}
// S-LENS's focus distance in the lens record (test_lensfocus.mjs): its units here, E118, E120 and E122 each in a
// process of its own
if (take("the lens focus distance")) {
  const { lensfocusUnits } = await import('../test/test_lensfocus.mjs');
  const run = async (model) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_lensfocus.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: model } });
    return { model, ok: r.status === 0, lines: r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${model}: ${l.trim()}`) };
  };
  const rRuns = Promise.all(['E118', 'E120', 'E122'].map(run));
  const fu = await lensfocusUnits();
  const runs = await rRuns;
  console.log(`the lens focus distance: units ${fu.checks - fu.bad.length}/${fu.checks}; ${runs.map((r) => `${r.model} ${r.ok ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...fu.bad, ...runs.flatMap((r) => r.lines)].forEach((x) => console.log('  ', x));
  bad += fu.bad.length + runs.filter((r) => !r.ok).length;
}
// S-LENS on the native TAKE route (test_lensstandin.mjs; docs/hle-gaps/4.4.md 4.4.14): the three bodies whose lens runs
// natively by default, each in a process of its own
if (take("the stand-in lens on the native TAKE route")) {
  const run = async (model) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_lensstandin.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: model } });
    return { model, ok: r.status === 0, lines: r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${model}: ${l.trim()}`) };
  };
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(run));
  console.log(`the stand-in lens on the native TAKE route: ${runs.map((r) => `${r.model} ${r.ok ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap((r) => r.lines).forEach((x) => console.log('  ', x));
  bad += runs.filter((r) => !r.ok).length;
}
// S-LENS's apertures in the exposure plan, and the plan of the bodies with a built-in lens (test_lensaperture.mjs): its
// units here, E118, E120, E122, E145, E129 and E132 each in a process of its own
if (take("the lens apertures in the plan")) {
  const { lensapertureUnits } = await import('../test/test_lensaperture.mjs');
  const run = async (model) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_lensaperture.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: model } });
    return { model, ok: r.status === 0, lines: r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${model}: ${l.trim()}`) };
  };
  const rRuns = Promise.all(['E118', 'E120', 'E122', 'E145', 'E129', 'E132'].map(run));
  const au = await lensapertureUnits();
  const runs = await rRuns;
  console.log(`the lens apertures in the plan: units ${au.checks - au.bad.length}/${au.checks}; ${runs.map((r) => `${r.model} ${r.ok ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...au.bad, ...runs.flatMap((r) => r.lines)].forEach((x) => console.log('  ', x));
  bad += au.bad.length + runs.filter((r) => !r.ok).length;
}
// the lens model on the mount, the 12-50's apertures in E118's exposure plan (test_lensmodel.mjs): its units here, E118
// in a process of its own
if (take("the lens models")) {
  const { lensmodelUnits } = await import('../test/test_lensmodel.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_lensmodel.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E118' } });
  const mu = await lensmodelUnits();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => (l.startsWith('   ') && !l.startsWith('   note:')) || r.status !== 0);
  console.log(`the lens models: units ${mu.checks - mu.bad.length}/${mu.checks}; E118 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...mu.bad, ...(r.status === 0 ? [] : lines.map((l) => `E118: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + (r.status === 0 ? 0 : 1);
}
// the page's lens part (test_lenspage.mjs): its units here, and the node player on E118 with its page in Chrome, a
// lens change with and without a scene, in a process of its own
if (take("the page's lens part")) {
  const { lenspageUnits } = await import('../test/test_lenspage.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_lenspage.mjs', import.meta.url).pathname, '--browser'], { env: { ...process.env } });
  const pu = lenspageUnits();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => (l.startsWith('   ') && !l.startsWith('   note:')) || r.status !== 0);
  console.log(`the page's lens part: units ${pu.checks - pu.bad.length}/${pu.checks}; E118 in Chrome ${r.status !== 0 ? 'FAILED' : isNotRun(r.stdout.trimEnd().split('\n').at(-1)) ? 'NOT RUN' : 'ok'}`);
  [...pu.bad, ...(r.status === 0 ? [] : lines.map((l) => `E118: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += pu.bad.length + (r.status === 0 ? 0 : 1);
}
// the browser player's lens (test_weblens.mjs): the Lens menu, the zoom control and the restart on another lens, in Chrome
// on E143, E145 and E146, in a process of its own
if (take("the browser page's lens")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_weblens.mjs', import.meta.url).pathname], { env: { ...process.env } });
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') && !l.startsWith('   note:') || r.status !== 0);
  console.log(`the browser page's lens: ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`);
  if (r.status !== 0) lines.forEach((l) => console.log('  ', l.trim()));
  bad += r.status === 0 ? 0 : 1;
}
// the zoom motor (test_zoom.mjs): its units here; E118 with the 12-50 and with the 12-40, and the TG-7 and TG-5 with
// their built-in lens and zoom keys, E143 and E148 with the 12-50 on the native lens (zoomed on the shooting screen,
// and in playback and the menu), a process each
if (take("the zoom motor")) {
  const { zoomUnits, SESSIONS } = await import('../test/test_zoom.mjs');
  const rRuns = Promise.all(SESSIONS.map(([flag, model, lens = '']) =>
    spawnPool(process.execPath, [new URL('../test/test_zoom.mjs', import.meta.url).pathname, flag], { env: { ...process.env, OM_EMU_MODEL: model, OM_EMU_LENS_MODEL: lens } })));
  const zu = await zoomUnits(), runs = await rRuns, failed = runs.filter((r) => r.status !== 0);
  const names = SESSIONS.map(([flag, m]) => `${m} ${flag.slice(2)}`);
  console.log(`the zoom motor: units ${zu.checks - zu.bad.length}/${zu.checks}; ${names.map((n, i) => `${n} ${runs[i].status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...zu.bad, ...runs.flatMap((r, i) => childLines(r).map((l) => `${names[i]}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += zu.bad.length + failed.length;
}
// who gets a key on the page, the focused control or the camera (test_webkeys.mjs): its units here, and the node player on
// E143 with its page in Chrome, real keys and clicks and the page's own self-test, in a process of its own
if (take("the page's keys")) {
  const { webkeysUnits } = await import('../test/test_webkeys.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_webkeys.mjs', import.meta.url).pathname, '--browser'], { env: { ...process.env } });
  const pu = webkeysUnits();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => (l.startsWith('   ') && !l.startsWith('   note:')) || r.status !== 0);
  console.log(`the page's keys: units ${pu.checks - pu.bad.length}/${pu.checks}; E143 in Chrome ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`);
  [...pu.bad, ...(r.status === 0 ? [] : lines.map((l) => `E143: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += pu.bad.length + (r.status === 0 ? 0 : 1);
}
// the two pages in five windows, a phone's to a laptop's (test_webscreens.mjs): E143 in Chrome, in a process of its own
if (take("the pages' windows")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_webscreens.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(r.status === 0 ? lines[0] : 'the pages in five windows in Chrome (E143): FAILED');
  if (r.status !== 0) lines.filter((l) => !l.startsWith('   the screen:')).forEach((x) => console.log('  ', x.trim()));
  bad += r.status === 0 ? 0 : 1;
}
// the browser player on a phone (test_mobileweb.mjs): fingers, the background, its messages, the memory it gives back:
// E143 in Chrome, with its units, in a process of its own
if (take("the page on a phone")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_mobileweb.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(r.status === 0 ? lines[0] : 'the browser player on a phone: FAILED');
  if (r.status !== 0) lines.forEach((x) => console.log('  ', x.trim()));
  bad += r.status === 0 ? 0 : 1;
}
// the start options the node page changes (test_playapi_start.mjs): its units here, and the node player on E143 with its
// page in Chrome, restarted with the HDMI port, a blank camera and a patch, in a process of its own
if (take("the page's start options")) {
  const { startUnits } = await import('../test/test_playapi_start.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_playapi_start.mjs', import.meta.url).pathname, '--browser'], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const pu = await startUnits(), r = await rRun;
  console.log(`the page's start options: units ${pu.checks - pu.bad.length}/${pu.checks}; E143 in Chrome ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`);
  [...pu.bad, ...(r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `E143: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += pu.bad.length + (r.status === 0 ? 0 : 1);
}
// the browser player's page with its files, the wheel and its sliders (test_pagectl.mjs): the wheel's units here, and the
// page in Chrome on a Worker that stands in for the lab, in a process of its own
if (take("the page's files, wheel and sliders")) {
  const { pagectlUnits } = await import('../test/test_pagectl.mjs');
  const r = await spawnPool(process.execPath, [new URL('../test/test_pagectl.mjs', import.meta.url).pathname, '--browser'], { env: { ...process.env } });
  const u = pagectlUnits();
  console.log(`the page's files, wheel and sliders: units ${u.checks - u.bad.length}/${u.checks}; in Chrome ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`);
  [...u.bad, ...(r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => l.trim()))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + (r.status === 0 ? 0 : 1);
}
// the pages' newer controls (test_webopts.mjs): the lock switch, the HDMI display, the settings file, the position, the
// metering, camapp 3 and why the .BIN is asked for again: the units here, then each page in Chrome, a process each
if (take("the pages' newer controls")) {
  const { weboptsUnits } = await import('../test/test_webopts.mjs'), u = await weboptsUnits(), at = new URL('../test/test_webopts.mjs', import.meta.url).pathname;
  const parts = [['the page without firmware', 'E143', ['--mock']], ...['E143', 'E144'].flatMap((m) => ['play', 'web'].flatMap((h) => [[`${m} ${h}`, m, ['--browser', h]], [`${m} ${h}, the later ones`, m, ['--more', h]]]))];
  const rs = await Promise.all(parts.map(([, m, a]) => spawnPool(process.execPath, [at, ...a], { env: { ...process.env, OM_EMU_MODEL: m } })));
  console.log(`the pages' newer controls: units ${u.checks - u.bad.length}/${u.checks}; ${parts.map(([n], i) => `${n} ${rs[i].status !== 0 ? 'FAILED' : rs[i].stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`).join(', ')}`);
  [...u.bad, ...rs.flatMap((r, i) => (r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${parts[i][0]}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + rs.filter((r) => r.status !== 0).length;
}
// the session as a file (test_sessionlog.mjs): its units here, and on E143 in Chrome the node player's page and the
// browser player's, each one's Save session given to play.mjs --replay, one after the other in a process of its own
if (take("the session as a file")) {
  const { sessionlogUnits } = await import('../test/test_sessionlog.mjs');
  const u = await sessionlogUnits();
  console.log(`the session as a file: units ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  for (const host of ['play', 'web']) {
    const r = await spawnPool(process.execPath, [new URL('../test/test_sessionlog.mjs', import.meta.url).pathname, '--browser', host], { env: { ...process.env } });
    console.log(`the session as a file, ${host} in Chrome: ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'NOT RUN' : 'ok'}`);
    if (r.status !== 0) { (r.stdout + r.stderr).trim().split('\n').forEach((l) => console.log('  ', l)); bad += 1; }
  }
}
// the camera's own screens with a lens asked for against none (test_lensgui.mjs): E118 and E143, a process a walk
if (take("the camera's screens with a lens asked for")) {
  const { lensguiSession, LENSGUI_MODELS } = await import('../test/test_lensgui.mjs');
  for (const m of LENSGUI_MODELS) {
    const u = await lensguiSession(m);
    console.log(`the camera's screens with a lens asked for, ${m}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    bad += u.bad.length;
  }
}
// the dials of the 13 bodies with S-LENS (test_dials.mjs): each body's sessions, the controls among them, in a process
// of its own
if (take("the dials with S-LENS")) {
  const { DIAL_BODIES } = await import('../test/test_dials.mjs');
  const rs = await Promise.all(DIAL_BODIES.map((m) => spawnPool(process.execPath, [new URL('../test/test_dials.mjs', import.meta.url).pathname, m])));
  const failed = rs.flatMap((r, i) => (r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${DIAL_BODIES[i]}: ${l.trim()}`)));
  console.log(`the dials with S-LENS: ${rs.filter((r) => r.status === 0).length}/${rs.length} bodies`);
  failed.forEach((x) => console.log('  ', x));
  bad += rs.filter((r) => r.status !== 0).length;
}
// the dials' encoder path beside the E143 family (test_dialfam.mjs): on 14 bodies a detent on the shooting screen, in the
// menu and in playback runs the handler and the reader, as the writer's control does; two bodies refused by name
if (take("the dials' encoder path on the other bodies")) {
  const { DIALFAM_NATIVE, DIALFAM_REFUSED } = await import('../test/test_dialfam.mjs');
  const models = [...Object.keys(DIALFAM_NATIVE), ...Object.keys(DIALFAM_REFUSED)];
  const rs = await Promise.all(models.map((m) => spawnPool(process.execPath, [new URL('../test/test_dialfam.mjs', import.meta.url).pathname, m])));
  const failed = rs.flatMap((r, i) => (r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${models[i]}: ${l.trim()}`)));
  console.log(`the dials' encoder path on the other bodies: ${rs.filter((r) => r.status === 0).length}/${rs.length} bodies`);
  failed.forEach((x) => console.log('  ', x));
  bad += rs.filter((r) => r.status !== 0).length;
}
// the OM-5 II's ART and SCN and the viewfinder switch (test_e148.mjs): each case's session in a process of its own
if (take("the OM-5 II's choice screens and viewfinder")) {
  const { E148_CASES } = await import('../test/test_e148.mjs');
  const rs = await Promise.all(E148_CASES.map((c) => spawnPool(process.execPath, [new URL('../test/test_e148.mjs', import.meta.url).pathname, c], { env: { ...process.env, OM_EMU_MODEL: 'E148' } })));
  const failed = rs.flatMap((r, i) => (r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${E148_CASES[i]}: ${l.trim()}`)));
  console.log(`the OM-5 II's choice screens and viewfinder: ${rs.filter((r) => r.status === 0).length}/${rs.length} cases`);
  failed.forEach((x) => console.log('  ', x));
  bad += rs.filter((r) => r.status !== 0).length;
}
// the settings of a photo without taking it (test_photosettings.mjs): the units on a synthetic image, then the photo
// tokens on E148 and, against a shot's own record, on E147, in processes of their own
if (take("photo settings without a shot")) {
  const { photoSettingsUnits } = await import('../test/test_photosettings.mjs');
  const u = await photoSettingsUnits();
  const rs = await Promise.all(['E148', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_photosettings.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`photo settings without a shot: units ${u.checks - u.bad.length}/${u.checks}, ${rs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...u.bad, ...rs.flatMap(([m, r]) => (r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + rs.filter(([, r]) => r.status !== 0).length;
}
// a power-on with the first card slot empty and the media status around a removal (test_nocard.mjs): its units, E143
// here, E147 in a process of its own
if (take("no card at the start, the media status")) {
  const { nocardUnits, nocardSession } = await import('../test/test_nocard.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_nocard.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const nu = nocardUnits(), ns = await nocardSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`no card at the start, the media status: units ${nu.checks - nu.bad.length}/${nu.checks}; E143 ${ns.checks - ns.bad.length}/${ns.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...nu.bad, ...ns.bad, ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += nu.bad.length + ns.bad.length + (r.status === 0 ? 0 : 1);
}
// the stops at a key or a setting that are mended (test_refusals.mjs; docs/hle-gaps/4.3.md 4.3.124): its units, and
// each body's scripts in a process of their own
if (take("the mended stops")) {
  const { refusalUnits, refusalBodies } = await import('../test/test_refusals.mjs');
  const rRuns = Promise.all(refusalBodies().map(async (model) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_refusals.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: model } });
    return { model, ok: r.status === 0, lines: childLines(r) };
  }));
  const u = await refusalUnits(), runs = await rRuns;
  console.log(`the mended stops: units ${u.checks - u.bad.length}/${u.checks}; ${runs.map((r) => `${r.model} ${r.ok ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...u.bad, ...runs.flatMap((r) => r.lines.map((l) => `${r.model}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + runs.filter((r) => !r.ok).length;
}
// a card with its lock switch set (test_wpcard.mjs; docs/hle-gaps/4.8.md 4.8.50): its units; E143, E146 and E147 with
// the card locked at the insertion and at the start, the second slot's and with ioexp_task off; --card-locked on E143;
// the refusal by name on E144, whose write-protect pin the rule does not read; each body in a process of its own
if (take("a card with its lock switch set")) {
  const { wpcardUnits } = await import('../test/test_wpcard.mjs');
  const u = await wpcardUnits(), test = new URL('../test/test_wpcard.mjs', import.meta.url).pathname;
  const runs = await Promise.all([['E143', '--session'], ['E146', '--session'], ['E147', '--session'], ['E143', '--script'], ['E144', '--refused']]
    .map(async ([m, part]) => [`${m} ${part}`, await spawnPool(process.execPath, [test, part], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`a card with its lock switch set: units ${u.checks - u.bad.length}/${u.checks}; ${runs.map(([what, r]) => `${what} ${r.status === 0 ? (r.stdout.match(/: (\d+\/\d+)/) ?? [])[1] : 'FAILED'}`).join('; ')}`);
  u.bad.forEach((x) => console.log('  ', x));
  for (const [what, r] of runs) childLines(r).forEach((l) => console.log('  ', what, l.trim()));
  bad += u.bad.length + runs.filter(([, r]) => r.status !== 0).length;
}
// the second card slot (test_storage.mjs --slot2: E143's and E146's two card slots, one card and two, the save slot,
// the cards out and in, the save settings from the menu, Dual Same on both cards, Auto Switch off a full card, on
// E143 also under control camapp 3; docs/hle-gaps/4.8.md 4.8.12, 4.8.14), each body in a process of its own
if (take("the second card slot")) {
  const runs = await Promise.all(['E143', 'E146'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_storage.mjs', import.meta.url).pathname, '--slot2'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the second card slot: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// the second card slot on the bodies whose slots the rule reads (test_slot2_rule.mjs: E139, E134 and E125 one card and
// two, S2 on each card; E134's second card through the slave ASIC, S-SASIC and S-SASICFILE; docs/hle-gaps/4.8.md
// 4.8.17, 4.8.29, 4.8.31, 4.8.32: its removal, insertion and async write; 4.8.33: commands 8 and 9's gates; 4.8.34:
// card:out:2 and card:in:2 at run time, S2 with no 0xf3, the async write by the firmware's sender), each body in a
// process of its own
if (take("the second card slot by the rule")) {
  const runs = await Promise.all(['E139', 'E134', 'E125'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_slot2_rule.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the second card slot by the rule: ${runs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += runs.filter(([, rc]) => rc !== 0).length;
}
// INFO's histogram in playback, S-PLAYSEQ's answer from the picture's file (test_playinfo.mjs playHistSession;
// docs/hle-gaps/4.2.md 4.2.15): its units here, each body in a process of its own
if (take("INFO's histogram in playback")) {
  const { playHistUnits } = await import('../test/test_playinfo.mjs');
  const runs = ['E144', 'E139', 'E125', 'E118', 'E122', 'E143'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playinfo.mjs', import.meta.url).pathname, '--hist'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const hu = await playHistUnits(), out = [], fails = [...hu.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`INFO's histogram in playback: units ${hu.checks - hu.bad.length}/${hu.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += hu.bad.length;
}
// Playback's picture without the native play module, S-PLAYVIEW's from the file on the card: one of an earlier session and
// six copied onto the card, in PLAY and INFO against an independent decode (test_playfile.mjs; docs/hle-gaps/4.8.md
// 4.8.53): its units here, each body in a process of its own
if (take("playback's picture from its file")) {
  const { playFileUnits } = await import('../test/test_playfile.mjs');
  const runs = ['E118', 'E130', 'E139', 'E144', 'E148', 'E145', 'E132', 'E143'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playfile.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const pu = playFileUnits(), out = [], fails = [...pu.bad];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`playback's picture from its file: units ${pu.checks - pu.bad.length}/${pu.checks}; ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
  bad += pu.bad.length;
}
// IMG1's window in playback is the whole display in its three views whatever the picture's shape, its bars in the plane's
// frame, as the firmware's own play path leaves it (test_playwindow.mjs; public issue 50), each body in a process of its own
if (take("IMG1's window in playback")) {
  const runs = ['E118', 'E120', 'E122', 'E144', 'E145', 'E129', 'E143'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playwindow.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const out = [], fails = [];
  for (const [m, run] of runs) {
    const r = await run;
    out.push(`${m} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { bad += 1; fails.push(...(r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`IMG1's window in playback: ${out.join(', ')}`);
  fails.forEach((x) => console.log('  ', x));
}
// Playback with two pictures (RIGHT, LEFT, OK's wizard and PLAY from it, INFO's three views, the erase dialog's request
// performed or refused where Delete opens it) and INFO's still information, from the picture's own
// record, camapp 1's session on every body: E143 here (S-PLAYCOMP's answer in the
// component's struct), and E146, E147, the E118 family (S-PLAYSEQ's answer to the play module's request 3) and the
// E144 family (S-PLAYCOMP's) each in a process of its own, PLAYINFO_JOBS at once; on E143 also camapp 3's session (OK
// in playback opens the wizard over a copy of the picture made on S-IMGPIPE, docs/hle-gaps/4.3.md 4.3.38)
if (take("INFO's still information")) {
  const { playInfoSession } = await import('../test/test_playinfo.mjs');
  const { spawn } = await import('node:child_process');
  const PLAYINFO_BODIES = ['E146', 'E147', 'E122', 'E118', 'E120', 'E144', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E145', 'E129', 'E132', 'E148'];
  const PLAYINFO_JOBS = JOBS;
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_playinfo.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const others = [], queue = [...PLAYINFO_BODIES];
  const pool = Promise.all(Array.from({ length: PLAYINFO_JOBS }, async () => { while (queue.length) { const m = queue.shift(); others.push(await one(m)); } }));
  const pi = await playInfoSession();
  await pool;
  others.sort((x, y) => PLAYINFO_BODIES.indexOf(x[0]) - PLAYINFO_BODIES.indexOf(y[0]));
  console.log(`INFO's still information: E143 ${pi.checks - pi.bad.length}/${pi.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...pi.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += pi.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The erase in playback (S-PLAYSEQ's eraseCurrent with the firmware's own calls, H-OBJDEL): three pictures, one
// locked by the DCF edit, each erased through the erase dialog where the body's Delete opens it, the card read back by
// the independent FAT reader, the protected one refused, No Picture after the last, and the refused erases and edit
// saves (the session camapp 1's, its stand-ins';
// on E143 a camapp 3 session follows, the native play module's erase, docs/hle-gaps/4.3.md 4.3.39, and another with
// the wizard's Rating and Protect, Erase Selected and two JPEG edits, 4.3.60): E143 here, the
// others each in a process of its own, ERASE_JOBS at once
if (take("the erase in playback")) {
  const { eraseSession } = await import('../test/test_erase.mjs');
  const { spawn } = await import('node:child_process');
  const ERASE_BODIES = ['E146', 'E147', 'E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E145', 'E133', 'E129', 'E132', 'E122', 'E118', 'E120'];
  const ERASE_JOBS = JOBS;
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_erase.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const others = [], queue = [...ERASE_BODIES];
  const pool = Promise.all(Array.from({ length: ERASE_JOBS }, async () => { while (queue.length) { const m = queue.shift(); others.push(await one(m)); } }));
  const er = await eraseSession();
  await pool;
  others.sort((x, y) => ERASE_BODIES.indexOf(x[0]) - ERASE_BODIES.indexOf(y[0]));
  console.log(`the erase in playback: E143 ${er.checks - er.bad.length}/${er.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...er.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += er.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the playback wizard's Protect, Share Order and Rotate and the ten-frame jump where S-PLAYSEQ answers the play requests
// (docs/hle-gaps/4.8.md 4.8.49): each body in a process of its own, at most four at once
if (take("the playback wizard's edits")) {
  const { EDIT_BODIES, JUMP_BODIES } = await import('../test/test_playedit.mjs');
  const { spawn } = await import('node:child_process');
  const queue = [...new Set([...Object.keys(EDIT_BODIES), ...JUMP_BODIES])], order = [...queue], done = [];
  const one = (m) => new Promise((end) => {
    const c = spawn(process.execPath, [new URL('../test/test_playedit.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => end([m, rc, out.trim().split('\n')]));
  });
  await Promise.all(Array.from({ length: Math.min(4, JOBS) }, async () => { while (queue.length) done.push(await one(queue.shift())); }));
  done.sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
  console.log(`the playback wizard's edits: ${done.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.map((l) => l.split(': ').pop()).join(' and ') : 'FAILED'}`).join(', ')}`);
  done.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log('  ', `${m}: ${l.trim()}`)));
  bad += done.filter(([, rc]) => rc !== 0).length;
}
// turned pictures in playback (S-IMGPIPE's output directions, docs/hle-gaps/4.8.md 4.8.41): the wizard's Rotate at each
// UP and after OK, the file's Orientation, a shot taken at roll 52: E143 here, E146 and E147 each in a process of its own
if (take("turned pictures in playback")) {
  const { rotateSession, ROTATE_BODIES } = await import('../test/test_playrotate.mjs');
  const one = ownProcess(new URL('../test/test_playrotate.mjs', import.meta.url));
  const othersRun = Promise.all(ROTATE_BODIES.map(one)), r = await rotateSession(), others = await othersRun;
  console.log(`turned pictures in playback: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the camera's own sleep (src/lab/sleep.mjs, the option sleep on; docs/hle-gaps/4.7.md 4.7.59): the timer set again by a
// key, the followed power-off and the sleep's command, the wake by a key, Sleep off, and the default awake (H-AWAKE):
// E143 here with a replay of it, E146 and E147 each in a process of its own
if (take("the camera's own sleep")) {
  const { sleepSession, sleepReplay, SLEEP_BODIES } = await import('../test/test_sleep.mjs');
  const one = ownProcess(new URL('../test/test_sleep.mjs', import.meta.url));
  const othersRun = Promise.all(SLEEP_BODIES.map(one)), rs = [await sleepSession(), await sleepReplay()], others = await othersRun;
  console.log(`the camera's own sleep: E143 ${rs.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(' and ')} (its replay); ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...rs.flatMap((r) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += rs.reduce((n, r) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// the camera's sleep with its RAM kept and its wake (src/lab/suspend.mjs H-SUSPEND; docs/hle-gaps/4.7.md 4.7.71): the sleep,
// the wake by a half press, a picture, the wake by the power lever to the power-off, ten sleeps in one session and 300 s
// asleep: E143 here with a replay of it, E146 and E147 each in a process of its own
if (take("the camera's suspend and wake")) {
  const { suspendUnits, suspendSession, suspendEye, suspendMany, suspendLimit, suspendReplay, SUSPEND_BODIES } = await import('../test/test_suspend.mjs');
  const one = ownProcess(new URL('../test/test_suspend.mjs', import.meta.url));
  const othersRun = Promise.all(SUSPEND_BODIES.map(one)), rs = [];
  for (const f of [() => suspendUnits(), suspendSession, suspendEye, suspendMany, suspendLimit, suspendReplay]) rs.push(await f());
  const others = await othersRun;
  console.log(`the camera's suspend and wake: E143 ${rs.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')} (its units, the session, the eye after a wake, many sleeps, 300 s asleep, its replay); ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.slice(1).map((l) => l.split(': ').pop()).join(', ') : 'FAILED'}`).join('; ')}`);
  [...rs.flatMap((r) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += rs.reduce((n, r) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// JPEG Edit's Black & White, Sepia and Saturation under camapp 3 (the pipeline block's colour program, docs/hle-gaps/4.8.md
// 4.8.42): each from a 1616 x 1080 picture to a new file, read back from the card by the independent readers; then
// Shadow Adj (4.8.55), whose file has its source's pixels, said by the session (S-SATMAP): E143 here, E146 and E147
// each in a process of its own
if (take("playback's colour edits")) {
  const { colourEditSession, COLOUR_EDIT_BODIES } = await import('../test/test_coloredit.mjs');
  const one = ownProcess(new URL('../test/test_coloredit.mjs', import.meta.url));
  const othersRun = Promise.all(COLOUR_EDIT_BODIES.filter((m) => m !== 'E143').map(one));
  const r = await colourEditSession();
  const others = await othersRun;
  console.log(`playback's colour edits: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the shooting service ended by PLAY and started again at its return, through the firmware's own start (S-SEQSTANDBY at
// endShootingService's gate, docs/model-survey.md finding 171), a second and a third picture on the card, and the gate
// left alone as the control: the eight bodies whose shooting phase is a word, each in a process of its own
if (take("the shooting service after playback")) {
  const { shotplayUnits, SHOTPLAY_BODIES } = await import('../test/test_shotplay.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_shotplay.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const got = [], queue = [...SHOTPLAY_BODIES], units = await shotplayUnits();
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => SHOTPLAY_BODIES.indexOf(x[0]) - SHOTPLAY_BODIES.indexOf(y[0]));
  console.log(`the shooting service after playback: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// S-RELSEQ's release by the camera's settings (docs/hle-gaps/4.3.md 4.3.83): the rec view's length by MODE_RECVIEW,
// ended by MENU, S1 and PLAY, and the playback at its AUTO; the drive's self timer, 2 s, 12 s and custom, aborted by
// MENU; BULB held to S2's release; a multiple exposure with an ART bracket stopped by name; the same settings
// with the touch shutter's release: two to four bodies, each part in a process of its own
if (take("S-RELSEQ's release by the settings")) {
  const { relseqUnits, RELSEQ_BODIES, RELSEQ_PARTS } = await import('../test/test_relseq.mjs');
  const { spawn } = await import('node:child_process');
  const runs = RELSEQ_PARTS.slice(1).flatMap(([flag, , , bodies]) => (bodies ?? RELSEQ_BODIES).map((m) => [m, flag]));
  const one = ([m, flag]) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_relseq.mjs', import.meta.url).pathname, flag], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, flag, rc, out.trim().split('\n')]));
  });
  const got = [], queue = [...runs], units = await relseqUnits();
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  const at = (x) => runs.findIndex(([m, flag]) => m === x[0] && flag === x[1]);
  got.sort((x, y) => at(x) - at(y));
  console.log(`S-RELSEQ's release by the settings: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, flag, rc, lines]) => `${m} ${flag.slice(2)} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, flag, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m} ${flag.slice(2)}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, , rc]) => rc !== 0).length;
}
// S-RELSEQ's LIVE TIME and LIVE COMP before the OM-1 (docs/model-survey.md findings 208 and 217): the exposure open from
// press to press with its time and its picture on the screen, one file; the composite prepared, its trail on the screen
// and in the file, none with one frame: one body of each GUI and the TG-7's scene mode, each in a process of its own
if (take("LIVE TIME and LIVE COMP before the OM-1")) {
  const { liveshotUnits, LIVE_BODIES } = await import('../test/test_liveshot.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_liveshot.mjs', import.meta.url).pathname, ...(m === 'E143' ? ['--held'] : ['--time', '--comp', '--rule'])], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const bodies = [...LIVE_BODIES, 'E143'], got = [], queue = [...bodies], units = await liveshotUnits();
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => bodies.indexOf(x[0]) - bodies.indexOf(y[0]));
  console.log(`LIVE TIME and LIVE COMP before the OM-1: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.map((l) => l.split(': ').pop()).join(' ') : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// the touch shutter under camapp 1: a tap in the live view takes a picture, one outside the area and one in playback
// none, OK works after it (S-MOVAREA and S-RELSEQ, docs/hle-gaps/4.3.md 4.3.84), its picture is of the scene, and
// S-TRAACK's old answer and a tap with no view of the scene as the controls: one body of each form of the request, each in a process of its own
if (take("the touch shutter under camapp 1")) {
  const { touchshotUnits, TOUCHSHOT_BODIES } = await import('../test/test_touchshot.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_touchshot.mjs', import.meta.url).pathname, '--session', '--scene'], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const got = [], queue = [...TOUCHSHOT_BODIES], units = await touchshotUnits();
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => TOUCHSHOT_BODIES.indexOf(x[0]) - TOUCHSHOT_BODIES.indexOf(y[0]));
  console.log(`the touch shutter under camapp 1: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.map((l) => l.split(': ').pop()).join(' and ') : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// the first shot of a session on the TGs (H-DEFERHOLD, docs/model-survey.md finding 179): S2 alone, inside a held S1 and
// after OK as the first keys, one file each, and PLAY shows it; the hold taken away as the control: E145 and E129
if (take("the first shot of a session")) {
  const { firstshotUnits, FIRSTSHOT_BODIES } = await import('../test/test_firstshot.mjs');
  const one = ownProcess(new URL('../test/test_firstshot.mjs', import.meta.url), '--session');
  const units = await firstshotUnits(), got = await Promise.all(FIRSTSHOT_BODIES.map(one));
  console.log(`the first shot of a session: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// the menu's Recording Volume page (S-SNDLEVEL, docs/model-survey.md finding 179): opened, changed, kept and left, and
// the readout's end taken away as the control: the E142 and E130 pairs, the TG-7 and E139's menu, a process each
if (take("the Recording Volume page")) {
  const { RECVOLUME_BODIES } = await import('../test/test_recvolume.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_recvolume.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const got = [], queue = [...RECVOLUME_BODIES];
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => RECVOLUME_BODIES.indexOf(x[0]) - RECVOLUME_BODIES.indexOf(y[0]));
  console.log(`the Recording Volume page: ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`))).forEach((x) => console.log('  ', x));
  bad += got.filter(([, rc]) => rc !== 0).length;
}
// S-RELSEQ's sequential drive and AE bracket (docs/model-survey.md finding 185): S2 held writes a picture at the speed
// setting's rate, a bracket its frames each at its own exposure: five bodies, each in a process of its own
if (take("the sequential drive and the AE bracket under camapp 1")) {
  const { seqOldUnits, SEQ_OLD_BODIES } = await import('../test/test_seq_old.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_seq_old.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const units = await seqOldUnits(), got = [], queue = [...SEQ_OLD_BODIES];
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => SEQ_OLD_BODIES.indexOf(x[0]) - SEQ_OLD_BODIES.indexOf(y[0]));
  console.log(`the sequential drive and the AE bracket under camapp 1: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// HDR bracketing on the bodies before the OM-1 (docs/model-survey.md finding 207): 3, 5 and 7 files for one press, each
// at its own exposure: four bodies, each in a process of its own
if (take("HDR bracketing on the bodies before the OM-1")) {
  const { hdrOldUnits, HDR_OLD_BODIES } = await import('../test/test_hdrbkt_old.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_hdrbkt_old.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const units = await hdrOldUnits(), got = [], queue = [...HDR_OLD_BODIES];
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => HDR_OLD_BODIES.indexOf(x[0]) - HDR_OLD_BODIES.indexOf(y[0]));
  console.log(`HDR bracketing on the bodies before the OM-1: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// HDR1, a multiple exposure and the ART bracket on the bodies before the OM-1 (docs/model-survey.md finding 219): one
// file of four frames, one of two, and one for each picture mode: five bodies, each in a process of its own
if (take("several frames for a picture before the OM-1")) {
  const { severalOldUnits, SEVERAL_OLD_BODIES } = await import('../test/test_several_old.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_several_old.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const units = await severalOldUnits(), got = [], queue = [...SEVERAL_OLD_BODIES];
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => SEVERAL_OLD_BODIES.indexOf(x[0]) - SEVERAL_OLD_BODIES.indexOf(y[0]));
  console.log(`several frames for a picture before the OM-1: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// Focus BKT on the bodies before the OM-1 whose lens is native (docs/model-survey.md findings 207, 215), under control
// camapp 1 and 3: a file a shot, each focused one step farther, the lens back at the end; the bodies whose native lens
// is an option (finding 220) with it, and E125 with S-LENS, which stops by name: each in a process of its own
if (take("Focus BKT on the bodies before the OM-1")) {
  const { focusOldUnits, FOCUS_OLD_RUNS } = await import('../test/test_focusbkt_old.mjs');
  const { spawn } = await import('node:child_process');
  const one = ([m, lens]) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_focusbkt_old.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m, ...(lens ? { OM_EMU_LENS: lens } : {}) } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m + (lens ? ' (native lens)' : ''), rc, out.trim().split('\n')]));
  });
  const units = await focusOldUnits(), got = [], queue = [...FOCUS_OLD_RUNS], order = FOCUS_OLD_RUNS.map(([m, lens]) => m + (lens ? ' (native lens)' : ''));
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
  console.log(`Focus BKT on the bodies before the OM-1: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// S-RELSEQ's Pro Capture (docs/model-survey.md finding 209): the frames from before S2, as many as the pre-shutter
// setting has and one more, then those after it, on E139, E145 and E148, each in a process of its own; High Res Shot
// stops by name on E139 and E148
if (take("Pro Capture under camapp 1")) {
  const { procapOldUnits, PROCAP_OLD_BODIES } = await import('../test/test_procapold.mjs');
  const { spawn } = await import('node:child_process');
  const one = (m) => new Promise((done) => {
    const c = spawn(process.execPath, [new URL('../test/test_procapold.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (rc) => done([m, rc, out.trim().split('\n')]));
  });
  const units = await procapOldUnits(), got = [], queue = [...PROCAP_OLD_BODIES];
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) got.push(await one(queue.shift())); }));
  got.sort((x, y) => PROCAP_OLD_BODIES.indexOf(x[0]) - PROCAP_OLD_BODIES.indexOf(y[0]));
  console.log(`Pro Capture under camapp 1: units ${units.checks - units.bad.length}/${units.checks}; ${got.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...units.bad, ...got.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += units.bad.length + got.filter(([, rc]) => rc !== 0).length;
}
// Pro Capture, LIVE TIME and LIVE COMP under camapp 3 before the OM-1 (docs/model-survey.md finding 214): the frames
// kept from before S2 in TAKE's own shots, the exposure open from press to press with its dark frame, the composite's
// preparation and its first frame, on a body of each generation, each in a process of its own
if (take("Pro Capture and live exposures under camapp 3 before the OM-1")) {
  const { TAKELIVE_BODIES } = await import('../test/test_takelive.mjs');
  const runs = Object.keys(TAKELIVE_BODIES).map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_takelive.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n'), head = `Pro Capture and live exposures under camapp 3, ${m}`;
    console.log(lines.find((l) => l.startsWith(head)) ?? `${head}: FAILED`);
    if (r.status !== 0) { lines.filter((l) => !l.startsWith(head)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// the playback menu's Erase All (S-MDACTRL's erase all with the picture file API's own call, the DCF edit's ALL_DELETE
// in FILECLBK): three pictures, one locked by the DCF edit, Erase All through the menu, the card read back by the
// independent FAT reader, the locked one kept; unlocked, all gone; Save keeps the rated picture and erases the
// other; a command S-MDACTRL has not is refused: E143 here, E146, E147 and
// E148 each in a process of its own, and E144 and E122 (no S-MDACTRL: ERASE_ALL held the other way)
if (take("the menu's erase all")) {
  const { eraseAllSession, ERASE_ALL_BODIES } = await import('../test/test_eraseall.mjs');
  const one = ownProcess(new URL('../test/test_eraseall.mjs', import.meta.url));
  const othersRun = Promise.all(ERASE_ALL_BODIES.map(one));
  const r = await eraseAllSession();
  const others = await othersRun;
  console.log(`the menu's erase all: E143 ${r.checks - r.bad.length}/${r.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...r.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += r.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the playback menu's Copy All (S-MDACTRL's copy all, the picture file API's call natively, FILECLBK's code 38): two
// pictures on card 1, Copy All, the copy screen's choice and Yes, card 2 read back with card 1's files: E143 here,
// E146, E139, E125 and E134 (S-MDAEND's end there; on E134 card 2 the slave ASIC's, through S-SASICFILE) each in a
// process of its own (docs/hle-gaps/4.8.md 4.8.27, 4.8.30, 4.8.35); then slot 2 to slot 1, a full target and the
// target taken out during the copy (4.8.38)
if (take("the menu's copy all")) {
  const { copyAllSession, copyBackSession } = await import('../test/test_copyall.mjs');
  for (const session of [copyAllSession, copyBackSession]) {
    const r = await session();
    console.log(`the menu's copy all${session === copyBackSession ? ', slot 2 to slot 1 and its errors' : ''}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  const runs = ['E146', 'E139', 'E125', 'E134'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_copyall.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const c = await run;
    console.log(`the menu's copy all on ${m}: ${[...c.stdout.matchAll(/copy all, .*: (\S+)/g)].map((x) => x[1]).join(' and ') || 'no result'}`);
    if (c.status !== 0) { console.log(c.stdout + (c.stderr ?? '')); bad += 1; }
  }
}
// touch in play: a tap on the shooting screen's touch mode icon reaching HFW and the frame, E143 here, E146, E147 and
// the E144 and E118 families' bodies with a touch panel each in a process of its own (on the families' bodies
// with an EVF, also the taps with the EVF active)
if (take("touch in play")) {
  const { touchSession, TOUCH_BODIES } = await import('../test/test_touch.mjs');
  const tt = await touchSession();
  const run = ownProcess(new URL('../test/test_touch.mjs', import.meta.url));
  const others = await Promise.all(TOUCH_BODIES.map(run));
  console.log(`touch in play: E143 ${tt.checks - tt.bad.length}/${tt.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...tt.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += tt.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// a touch's pixel from the page to the panel (test_touchpixel.mjs): the page's on each body's monitor, and on E143 a
// place off the panel refused
if (take("a touch's pixel")) {
  const { touchPixelUnits, touchPixelSession } = await import('../test/test_touchpixel.mjs');
  const u = touchPixelUnits(), s = await touchPixelSession();
  console.log(`a touch's pixel: units ${u.checks - u.bad.length}/${u.checks}; E143 ${s.checks - s.bad.length}/${s.checks}`);
  [...u.bad, ...s.bad].forEach((x) => console.log('  ', x));
  bad += u.bad.length + s.bad.length;
}
// the Setup menu's row state s and cursor-memory rule (test_menurow.mjs, E143): the rule's units, then menu sessions on
// the six Setup pages (blank-store defaults) and two with the empty store: the lab's cursor rows, label styles and
// canExecute answers against refs/menuref.mjs (cursor_row, RESTRICTED_DEFAULTS), with the controls
if (take("menu row state and cursor memory")) {
  const { menuRowUnits, menuRowSession } = await import('../test/test_menurow.mjs');
  const mu = menuRowUnits(), ms = await menuRowSession();
  console.log(`menu row state and cursor memory: the rule ${mu.checks - mu.bad.length}/${mu.checks}; the sessions ${ms.checks - ms.bad.length}/${ms.checks}`);
  [...mu.bad, ...ms.bad].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + ms.bad.length;
}
// canExecute's restriction table (test_canexec.mjs, E143): refs/restrict.mjs's refusals and controls on the image, then
// the firmware's answers for the rows of tabs 1..7 with the defaults, five changed settings and three changed state
// words, and seven menu pages' builder answers and label styles
if (take("canExecute")) {
  const { canExecUnits, canExecSession } = await import('../test/test_canexec.mjs');
  const cu = await canExecUnits(), cs = await canExecSession();
  console.log(`canExecute: the evaluation ${cu.checks - cu.bad.length}/${cu.checks}; the sessions ${cs.checks - cs.bad.length}/${cs.checks}`);
  [...cu.bad, ...cs.bad].forEach((x) => console.log('  ', x));
  bad += cu.bad.length + cs.bad.length;
}
// bin/nav.mjs's session: its bring-up's checks by the body's rules, OPEN at the build's index of E143's message to the
// state named SS_MENU/ID_ST_MENU, DOWN, MENU, MENU, in nav's default time mode with no WAIT, the menu fields by rule;
// bin/nav.mjs itself without --time (navCli); E143 here, the bodies of NAV_BODIES each in a process of its own
// (test_nav.mjs)
if (take("nav session")) {
  const { navSession, navCli, NAV_BODIES } = await import('../test/test_nav.mjs');
  const nv0 = await navSession(), nc = await navCli();
  const nv = { checks: nv0.checks + nc.checks, bad: [...nv0.bad, ...nc.bad] };
  const run = ownProcess(new URL('../test/test_nav.mjs', import.meta.url));
  const others = await Promise.all(NAV_BODIES.map(run));
  console.log(`nav session: E143 ${nv.checks - nv.bad.length}/${nv.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...nv.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += nv.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// nav's TFT layout: the connect posted on the ported bodies, the TG-5s' layout 0 with the value column and "Set"
// whole, the other bodies' frames unchanged by it; E143 here, NAV_BODIES each in a process
// (test_navlayout.mjs)
if (take("nav layout")) {
  const { navLayout, NAV_BODIES } = await import('../test/test_navlayout.mjs');
  const nl = await navLayout();
  const run = ownProcess(new URL('../test/test_navlayout.mjs', import.meta.url));
  const others = await Promise.all(NAV_BODIES.map(run));
  console.log(`nav layout: E143 ${nl.checks - nl.bad.length}/${nl.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...nl.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += nl.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// nav on the EVF: the connect with lOutput 7 after S-TAKEOVER on the ported bodies whose nav opens the EVF, the menu in
// layout 0; E143 here (no connect), EVF_BODIES each in a process (test_navevf.mjs)
if (take("nav evf")) {
  const { navEvf, EVF_BODIES } = await import('../test/test_navevf.mjs');
  const ne = await navEvf();
  const run = ownProcess(new URL('../test/test_navevf.mjs', import.meta.url));
  const others = await Promise.all(EVF_BODIES.map(run));
  console.log(`nav evf: E143 ${ne.checks - ne.bad.length}/${ne.checks}; ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...ne.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ne.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the menu's decoded navigation rules on E143: the decode's anchors in the image, and nav sessions with Loop in Menu
// Tab, Page Cursor Position Save and Menu Start Position set, every step against the Nav reference, with controls
// (test_navrules.mjs)
if (take("nav rules")) {
  const { navRulesStatic, navRulesLab } = await import('../test/test_navrules.mjs');
  const a = await navRulesStatic(), b = await navRulesLab();
  console.log(`nav rules: static ${a.checks - a.bad.length}/${a.checks}, sessions ${b.checks - b.bad.length}/${b.checks}`);
  [...a.bad, ...b.bad].forEach((x) => console.log('  ', x));
  bad += a.bad.length + b.bad.length;
}
// subject detection's frames: the scene's subject boxes and DISP_FRAME's transform without firmware, then a play
// session on E143 whose DISP_FRAME draws the frames from MDET's own table on the scene's rider while the setting names
// motorsports, one on the EVF (with MENU in and out), one switched from the TFT to the EVF under camapp 1 (the frame
// plane after MENU in and out) and the same under camapp 3 with its control (the mutant through-no-resend), one with
// the race preset's two racers (two frames), and S-SUBJECT's frames with the mdet facts taken away
if (take("subject frames")) {
  const { subjectUnits, subjectSession, subjectEvfSession, subjectEvfSwitchSession, subjectRaceSession, subjectStandInSession } = await import('../test/test_subject.mjs');
  const su = subjectUnits(), ss = await subjectSession(), se = await subjectEvfSession(), sw = await subjectEvfSwitchSession(), sr = await subjectRaceSession(), sa = await subjectStandInSession();
  const n = (r) => `${r.checks - r.bad.length}/${r.checks}`;
  console.log(`subject frames: boxes and transform ${n(su)}; in play ${n(ss)}; on the EVF ${n(se)}; after LV to the EVF ${n(sw)}; two racers ${n(sr)}; S-SUBJECT without MDET_DL ${n(sa)}`);
  [...su.bad, ...ss.bad, ...se.bad, ...sw.bad, ...sr.bad, ...sa.bad].forEach((x) => console.log('  ', x));
  bad += su.bad.length + ss.bad.length + se.bad.length + sw.bad.length + sr.bad.length + sa.bad.length;
}
// the scene's own subjects (test_scenesubjects.mjs): the drawings and their boxes, each kind's frame and S1's focus on
// E143, E146 and E147 with the setting at another kind as the control, and a session's --replay on E143
if (take("the scene's own subjects")) {
  const { sceneSubjectUnits, sceneSubjectReplay } = await import('../test/test_scenesubjects.mjs');
  const file = new URL('../test/test_scenesubjects.mjs', import.meta.url).pathname;
  const others = Promise.all(['E143', 'E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [file], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const su = sceneSubjectUnits(), rp = await sceneSubjectReplay(), rs = await others;
  console.log(`the scene's own subjects: units ${su.checks - su.bad.length}/${su.checks}; replay ${rp.checks - rp.bad.length}/${rp.checks}; ${rs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...su.bad, ...rp.bad, ...rs.filter(([, rc]) => rc !== 0).flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + rp.bad.length + rs.filter(([, rc]) => rc !== 0).length;
}
// the live view after the menu's close, a shot, its rec view and playback, on the composites of a moving scene on the
// TFT and the EVF: E146 and E147, and E144 (with its controls), E139, E148 and E133 of the kind-2 VSC under camapp 3, each
// in a process of its own, E143 here with its controls (test_lvmenu.mjs)
if (take("live view after the menu")) {
  const { lvmenuSession } = await import('../test/test_lvmenu.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E144', 'E139', 'E148', 'E133'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_lvmenu.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const lm = await lvmenuSession(), others = await othersRun;
  console.log(`live view after the menu: E143 ${lm.checks - lm.bad.length}/${lm.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...lm.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += lm.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the live view's element allocated from the memory manager's bank, held through a picture and the menu and freed after
// (test_lvbank.mjs, docs/hle-gaps/4.3.md 4.3.96): E146, E147, E134, E144 and E148 each in a process of its own, E143
// here, each with its control
if (take("the live view's element of MM's bank")) {
  const { lvBankSession, lvBankControl } = await import('../test/test_lvbank.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E134', 'E144', 'E148'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_lvbank.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const lb = await lvBankSession(), lc = await lvBankControl(), others = await othersRun;
  console.log(`the live view's element of MM's bank: E143 ${lb.checks - lb.bad.length}/${lb.checks}, control ${lc.checks - lc.bad.length}/${lc.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...lb.bad, ...lc.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += lb.bad.length + lc.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the picture in the rec view against PLAY's view of its file, on the TFT and the EVF: its units and E143 here, E146 and
// E147 each in a process of its own (test_recview.mjs, S-RECVIEW; docs/hle-gaps/4.1.md 4.1.53)
if (take("the rec view's picture")) {
  const { recviewUnits, recviewSession } = await import('../test/test_recview.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_recview.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  // with playback's INFO at Detail (4.3.124): a body of each VSC kind and generation, and one where the form is refused
  const detailRun = Promise.all(['E143', 'E147', 'E144', 'E130', 'E122'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_recview.mjs', import.meta.url).pathname, '--detail'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [r.status, r.status === 0 ? r.stdout.trim() : `${m}: ${childSaid(r)}`];
  }));
  const ru = await recviewUnits(), rs = await recviewSession(), others = await othersRun;
  for (const [status, said] of await detailRun) { console.log(said); if (status !== 0) bad += 1; }
  console.log(`the rec view's picture: units ${ru.checks - ru.bad.length}/${ru.checks}, E143 ${rs.checks - rs.bad.length}/${rs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ru.bad, ...rs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ru.bad.length + rs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// CPU 3's MDET_DL natively with S-DML: the engine's register file without firmware, then a play session on E143 where
// the chain from mdet_dl_start to dml_start_callback runs at each kind and the register images follow the firmware's
// tables, the rider is reported and two racers are reported each combined with its helmet; TAKE's message 81 takes
// take_mov's LAF mode up and down, whose TAKE_MOV start and LAF end run PDT's and TRC's tasks natively; the firmware's
// PDT / TRC drivers run on S-PDT and its EMS1 driver on S-EMS1 (with the units' register files, test_pdt.mjs and
// test_ems1.mjs)
if (take("MDET_DL with S-DML, S-PDT and S-EMS1")) {
  const { dmlUnits, mdetSession } = await import('../test/test_mdet.mjs');
  const { pdtUnits } = await import('../test/test_pdt.mjs');
  const { ems1Units } = await import('../test/test_ems1.mjs');
  const du = dmlUnits(), pu = pdtUnits(), eu = ems1Units(), ms = await mdetSession();
  console.log(`MDET_DL with S-DML, S-PDT and S-EMS1: engine units ${du.checks - du.bad.length}/${du.checks}; PDT / TRC units ${pu.checks - pu.bad.length}/${pu.checks}; EMS1 units ${eu.checks - eu.bad.length}/${eu.checks}; in play ${ms.checks - ms.bad.length}/${ms.checks}`);
  [...du.bad, ...pu.bad, ...eu.bad, ...ms.bad].forEach((x) => console.log('  ', x));
  bad += du.bad.length + pu.bad.length + eu.bad.length + ms.bad.length;
}
// subject detection on E146 and E147 (docs/hle-gaps/4.6.md 4.6.31), each in a process of its own: the panel's dial and
// a button through every kind and OFF, the frame on the rider and at HUMAN on a face, S1, S2 and MENU after it; the
// controls, a network that finds nobody and MDET not started
if (take("subject detection on E146 and E147")) {
  const rs = await Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_mdetmk2.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`subject detection on E146 and E147: ${rs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  rs.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log(`   ${m}: ${l.trim()}`)));
  bad += rs.filter(([, rc]) => rc !== 0).length;
}
// subject detection with the camera at Movie (test_mdetmovie.mjs; docs/hle-gaps/4.6.md 4.6.42), each body in a process of
// its own: the movie's offer, MDET's subject where the scene has it, the still form again at stills; the control, the
// still form at Movie, whose offers MDET drops, and TAKE_MOV's own rows, which the lab changes
if (take("subject detection at Movie (E143, E146, E147)")) {
  const rs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_mdetmovie.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`subject detection at Movie: ${rs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  rs.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log(`   ${m}: ${l.trim()}`)));
  bad += rs.filter(([, rc]) => rc !== 0).length;
}
// subject detection by the firmware's own network, --dml net and auto (test_dmlnet.mjs; docs/hle-gaps/4.6.md 4.6.42): its
// units on a small network of the test's own; then each body in a process of its own: the drawn bird, dog and
// motorcycles found where they are drawn, at stills and Movie, a bird in the user's own picture, the log played back; the
// controls, the network of trains and a grey wall, which find nothing
if (take("subject detection by the firmware's own network (E143, E146, E147)")) {
  const { dmlNetUnits } = await import('../test/test_dmlnet.mjs');
  const u = await dmlNetUnits(), cases = ['E143', 'E146', 'E147'].flatMap((m) => ['--net', '--photo'].map((c) => [m, c]));
  const rs = await Promise.all(cases.map(async ([m, c]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_dmlnet.mjs', import.meta.url).pathname, c], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [`${m} ${c.slice(2)}`, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`subject detection by the firmware's own network: units ${u.checks - u.bad.length}/${u.checks}; ${rs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  u.bad.forEach((x) => console.log('  ', x));
  rs.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log(`   ${m}: ${l.trim()}`)));
  bad += u.bad.length + rs.filter(([, rc]) => rc !== 0).length;
}
// the same in the browser player (test_subjweb.mjs): the learning data kept of the .BIN, a bird in the user's own picture
// found on E143's page in Chrome, a cache from before; the Worker's refusal on E118; in a process of its own
if (take("subject detection by the network in the browser player")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_subjweb.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(r.status === 0 ? lines.filter((x) => !x.startsWith(' ')).join('; ') : 'subject detection in the browser player: FAILED');
  if (r.status !== 0) lines.forEach((x) => console.log('  ', x.trim()));
  bad += r.status === 0 ? 0 : 1;
}
// the learning data of MDET's kinds loaded natively onto the bus (docs/hle-gaps/4.3.md 4.3.99), each body in a process
// of its own: every kind's item by its digest, a change replaces it; the control, a host without them (S-LEARNDATA)
if (take("the learning data of MDET's kinds")) {
  const rs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_learndata.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the learning data of MDET's kinds: ${rs.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  rs.filter(([, rc]) => rc !== 0).forEach(([m, , lines]) => lines.forEach((l) => console.log(`   ${m}: ${l.trim()}`)));
  bad += rs.filter(([, rc]) => rc !== 0).length;
}
// the C3D vector core's model (S-SMAPHF) on a bare machine, with command lists made in the test; the machine's own
// device on E137, E144 and E148, each in a process of its own, and E143's unit at the same address
if (take("the C3D vector core (S-SMAPHF)")) {
  const { c3dUnits, c3dBoardUnits, c3dStartUnits } = await import('../test/test_c3dcore.mjs');
  const bodies = ['E137', 'E144', 'E148'], others = Promise.all(bodies.map((m) => spawnPool(process.execPath, [new URL('../test/test_c3dcore.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })));
  const cu = c3dUnits(), cb = c3dBoardUnits(), cs = await c3dStartUnits(), rs = await others;
  console.log(`the C3D vector core (S-SMAPHF), its units: ${cu.checks - cu.bad.length}/${cu.checks}; the machine's: ${cb.checks - cb.bad.length}/${cb.checks}; its start's rules: ${cs.checks - cs.bad.length}/${cs.checks}; ${bodies.map((m, i) => `${m} ${rs[i].status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...cu.bad, ...cb.bad, ...cs.bad, ...rs.flatMap((r, i) => (r.status === 0 ? [] : [`${bodies[i]}: ${`${r.stdout}${r.stderr}`.trim()}`]))].forEach((x) => console.log('  ', x));
  bad += cu.bad.length + cb.bad.length + cs.bad.length + rs.filter((r) => r.status !== 0).length;
}
// Color Creator opened by keys and drawn by the firmware's own tasks on that model (--c3d model, H-C3DBOOT), with its
// controls (test_c3dcore.mjs c3dSession), and left, opened again, after a power cycle and from its log (c3dAgain), and many times (c3dRepeat); a
// process per body and part, started together and reported in this order
const c3dSessions = async (...rows) => {
  const runs = rows.map(([code, part = '--session']) => [code, part, spawnPool(process.execPath, [new URL('../test/test_c3dcore.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: code } })]);
  let failed = 0;
  for (const [code, part, run] of runs) failed += c3dReport(code, part, await run);
  return failed;
};
const c3dReport = (code, part, r) => {
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(lines.find((l) => l.startsWith('Color Creator ')) ?? `Color Creator (${part}) on ${code}'s C3D core: FAILED`);
  childLines(r).forEach((l) => console.log('  ', `c3d: ${l.trim()}`));
  return r.status === 0 ? 0 : 1;
};
if (take("Color Creator on E137's C3D core")) {
  bad += await c3dSessions(['E143'], ['E137'], ['E137', '--again'], ['E137', '--repeat']);      // E143: refused by name there
}
if (take("Color Creator on E144's C3D core")) {
  bad += await c3dSessions(['E144'], ['E144', '--again'], ['E144', '--repeat']);
}
if (take("Color Creator on E148's C3D core")) {
  bad += await c3dSessions(['E148'], ['E148', '--again'], ['E148', '--repeat']);
}
// and the default session there, which writes nothing to it: the menu, a picture, playback, the mode dial
const c3dDefaultSession = async (code) => {
  const r = await spawnPool(process.execPath, [new URL('../test/test_c3dcore.mjs', import.meta.url).pathname, '--default'], { env: { ...process.env, OM_EMU_MODEL: code } });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(lines.find((l) => l.startsWith('the default session ')) ?? `the default session and ${code}'s C3D core: FAILED`);
  childLines(r).forEach((l) => console.log('  ', `c3d: ${l.trim()}`));
  return r.status === 0 ? 0 : 1;
};
if (take("the default session and E137's C3D core")) {
  bad += await c3dDefaultSession('E137');
}
if (take("the default session and E144's C3D core")) {
  bad += await c3dDefaultSession('E144');
}
if (take("the default session and E148's C3D core")) {
  bad += await c3dDefaultSession('E148');
}
// the A53's ISC node-4 service (S-A53ISC, not wired) against the exchanges recorded in the QEMU oracle
if (take("the A53's ISC node-4 service (S-A53ISC)")) {
  const { a53iscUnits } = await import('../test/test_a53isc.mjs');
  const au = a53iscUnits();
  console.log(`the A53's ISC node-4 service (S-A53ISC): units ${au.checks - au.bad.length}/${au.checks}`);
  au.bad.forEach((x) => console.log('  ', x));
  bad += au.bad.length;
}
// the camera's non-volatile state kept between sessions (S-NVRAM): no date prompt, a setting kept across sessions;
// bin/play.mjs keeping it by default per model, its opt-out, and --replay from the log's record; the power lever's off
// and the next start on the same file (the B store in the SCPU words): E143 here, E146, E147 and E118 each in a
// process of its own (the model is fixed when the lab is imported); a setting saved after a picture, in a camera's
// first session too: E143, E146 and E147, each in a process of its own
if (take("non-volatile state (S-NVRAM)")) {
  const { nvramUnits, nvramSessions, nvramPowerSession, nvramHost } = await import('../test/test_nvram.mjs');
  const othersRun = Promise.all([['E146', 'power'], ['E147', 'power'], ['E118', 'power'], ['E143', 'shot'], ['E146', 'shot'], ['E147', 'shot']].map(async ([m, part]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_nvram.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [part === 'power' ? m : `${m} after a picture`, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const nu = await nvramUnits(), nv = await nvramSessions(), np = await nvramPowerSession(), nh = await nvramHost();
  const others = await othersRun;
  console.log(`non-volatile state (S-NVRAM): units ${nu.checks - nu.bad.length}/${nu.checks}; across sessions ${nv.checks - nv.bad.length}/${nv.checks}; power-off and restart (E143) ${np.checks - np.bad.length}/${np.checks}, ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}; bin/play.mjs's default, opt-out and replay ${nh.checks - nh.bad.length}/${nh.checks}`);
  [...nu.bad, ...nv.bad, ...np.bad, ...nh.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += nu.bad.length + nv.bad.length + np.bad.length + nh.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the same on the later bodies, each in a process of its own: a setting kept from the save the body makes (the menu's
// close, or the power lever's off), M and E restored; one of each store form and save path
if (take("non-volatile state, later bodies (S-NVRAM)")) {
  const rs = await Promise.all(['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E145', 'E125', 'E130', 'E122'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_nvram.mjs', import.meta.url).pathname, 'body'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const failed = rs.filter(([, rc]) => rc !== 0);
  console.log(`non-volatile state, later bodies (S-NVRAM): ${rs.length - failed.length}/${rs.length}`);
  failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`)).forEach((x) => console.log('  ', x));
  bad += failed.length;
}
// what a body keeps in its flash beside the settings: the factory stores bound, the damage recorder, the error report's
// record; the rules on every image
if (take("what a body keeps beside the settings (nvstate)")) {
  const { storesSession, banksSession, endSession, summarySession, countersSession, maskSession, imageRules } = await import('../test/test_nvstate.mjs');
  // [model, parts]: stores, the two banks of each store, how the last session ended, a run's summary, the counters,
  // the record without passwords
  const runs = [['E146', 'stores'], ['E147', 'stores'], ['E144', 'stores'], ['E118', 'stores'], ['E146', 'banks'], ['E147', 'banks'], ['E146', 'end'], ['E147', 'end'], ['E147', 'summary'], ['E139', 'end'], ['E134', 'end'], ['E146', 'counters'], ['E147', 'counters'], ['E147', 'mask'], ['E144', 'mask'], ['E139', 'mask']];
  const othersRun = Promise.all(runs.map(async ([m, part]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_nvstate.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [`${m} ${part}`, r.status, childLines(r)];
  }));
  const own = [['stores', await storesSession()], ['banks', await banksSession()], ['end', await endSession()], ['summary', await summarySession()], ['counters', await countersSession()], ['mask', await maskSession()], ['the rules on the images', await imageRules()]], others = await othersRun;
  console.log(`what a body keeps beside the settings (test_nvstate.mjs): ${own.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}, ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...own.flatMap(([, r]) => r.bad), ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l}`)))].forEach((x) => console.log('  ', x));
  bad += own.reduce((n, [, r]) => n + r.bad.length, 0) + others.filter(([, rc]) => rc !== 0).length;
}
// a checkout with a space in its path: the tools' own files found by fileURLToPath (test_pathspace.mjs)
if (take("a checkout with a space in its path")) {
  const { pathspaceUnits } = await import('../test/test_pathspace.mjs');
  const r = pathspaceUnits();
  console.log(`a checkout with a space in its path: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// a switch of model or lens the restarted server would refuse, refused while the session runs (host/playcli.mjs
// startRefusal; test_switchopts.mjs): E145's refusals in a process of its own, a play server on E143
if (take("start options a restart carries over")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_switchopts.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  console.log((r.stdout + r.stderr).trim());
  bad += r.status === 0 ? 0 : 1;
}
// the power-off to the supply cut, and the camera's sleep: woken by a key, and powering itself off at the time limit
// with the option sleep on, awake without it (test_standby.mjs; docs/hle-gaps/4.7.md 4.7.63): E144 and E148, each in a
// process of its own
if (take("power-off to the supply cut and sleep (H-POWER, S-STANDBY)")) {
  const rs = await Promise.all(['E144', 'E148'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_standby.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const failed = rs.filter(([, rc]) => rc !== 0);
  console.log(`power-off to the supply cut and sleep: ${rs.length - failed.length}/${rs.length} bodies`);
  failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`)).forEach((x) => console.log('  ', x));
  bad += failed.length;
}
// the kept card (src/lab/cardkeep.mjs): bin/play.mjs keeps it by default per model, across a lens change and a killed
// server; the browser player in OPFS across a reload without notice (Chrome and the .BIN, else named as not run)
if (take("the kept card")) {
  const { cardkeepUnits } = await import('../test/test_cardkeep.mjs');
  const run = spawnPool(process.execPath, [new URL('../test/test_cardkeep.mjs', import.meta.url).pathname, '--session', '--host', '--browser'], { env: { ...process.env } });
  const u = await cardkeepUnits(), r = await run;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => !isNotRun(l) && ((l.startsWith('   ') && !l.startsWith('   note:')) || r.status !== 0));
  console.log(`the kept card: units ${u.checks - u.bad.length}/${u.checks}; the players ${r.status !== 0 ? 'FAILED' : r.stdout.split('\n').some(isNotRun) ? 'ok (parts NOT RUN)' : 'ok'}`);
  [...u.bad, ...lines].forEach((x) => console.log('  ', x));
  bad += u.bad.length + (r.status === 0 ? 0 : 1);
}
// the creative dial (UI_IN's position switch 0x1906): refused on E143 with its reason; turned through its positions on
// E147 and E122, each in a process of its own (the model is fixed when the lab is imported), where each sets the
// picture-mode family
if (take("creative dial")) {
  const { cdialSession } = await import('../test/test_cdial.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_cdial.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const pRun = spawnPool(process.execPath, [new URL('../test/test_cdial.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E122' } });
  const cd = await cdialSession();
  const rs = [['E147', await rRun], ['E122', await pRun]], failed = rs.filter(([, r]) => r.status !== 0);
  console.log(`creative dial: E143 ${cd.checks - cd.bad.length}/${cd.checks}; ${rs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...cd.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += cd.bad.length + failed.length;
}
// the OM-3's still / movie switch (UI_IN's position switch 0x1909, test_smswitch.mjs): refused on E143 with its reason;
// moved on E147 in a process of its own, where its positions set the movie mode and MODE_ACTION_DIAL (S&Q, movie,
// stills by the firmware's names), the start sets both from it, a power-on keeps it and logs carry it
if (take("still / movie switch")) {
  const { smswitchSession } = await import('../test/test_smswitch.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_smswitch.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const sm = await smswitchSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`still / movie switch: E143 ${sm.checks - sm.bad.length}/${sm.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...sm.bad, ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += sm.bad.length + (r.status === 0 ? 0 : 1);
}
// the mode dial's names and start position on E118 and E120 (test_dialnames.mjs), each in a process of its own: the
// names against the firmware's own mode guide at each position
if (take("mode dial names")) {
  const bodies = ['E118', 'E120'], rs = await Promise.all(bodies.map((m) => spawnPool(process.execPath, [new URL('../test/test_dialnames.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })));
  console.log(`mode dial names: ${bodies.map((m, i) => `${m} ${rs[i].status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  rs.forEach((r, i) => { if (r.status !== 0) (r.stdout + r.stderr).trim().split('\n').forEach((l) => console.log('  ', `${bodies[i]}: ${l.trim()}`)); });
  bad += rs.filter((r) => r.status !== 0).length;
}
// the PEN-F's exposure compensation dial (UI_IN's position switch 0x1905, test_compdial.mjs): refused on E143 with its
// reason; turned through its 19 positions on E122 in a process of its own, where each sets the compensation
if (take("compensation dial")) {
  const { compdialSession } = await import('../test/test_compdial.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_compdial.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E122' } });
  const cd = await compdialSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`compensation dial: E143 ${cd.checks - cd.bad.length}/${cd.checks}; E122 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...cd.bad, ...(r.status === 0 ? [] : lines.map((l) => `E122: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += cd.bad.length + (r.status === 0 ? 0 : 1);
}
// the E-P7's Shortcut button (UI_IN key 0x1224, test_shortcut.mjs): refused on E143 with its reason; on E142 in a
// process of its own, a press from the shooting screen opens the Colour Profile page
if (take("shortcut button")) {
  const { shortcutSession } = await import('../test/test_shortcut.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_shortcut.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: 'E142' } });
  const sc = await shortcutSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`shortcut button: E143 ${sc.checks - sc.bad.length}/${sc.checks}; E142 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...sc.bad, ...(r.status === 0 ? [] : lines.map((l) => `E142: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += sc.bad.length + (r.status === 0 ? 0 : 1);
}
// the display switch and the TFT's frame at idle on the bodies whose touch driver's close waits for the touch task
// and sleeps in its wake (test_dispswitch.mjs, H-CHAINREST): E146 and E147 each in a process of its own, through
// bin/session.mjs with the controls (the touch task not run, no chain rest); E143 here, which gets no lab time from it;
// on each, LV in S2's rec view landing on the shooting screen, with the control recview-unheld
if (take("display switch and idle frame")) {
  const { dispswitchSession } = await import('../test/test_dispswitch.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_dispswitch.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const ds = await dispswitchSession();
  const others = await othersRun;
  console.log(`display switch and idle frame: E143 ${ds.checks - ds.bad.length}/${ds.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ds.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ds.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the scripted session (bin/session.mjs, host/session.mjs): its units, then whole runs through the command line on
// E143 here and on E147 (a synthetic om3-patch-2 file) in a process of its own
if (take("scripted session")) {
  const { sessionUnits, sessionSession } = await import('../test/test_session.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_session.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const su = sessionUnits(), ss = await sessionSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`scripted session: units ${su.checks - su.bad.length}/${su.checks}; E143 ${ss.checks - ss.bad.length}/${ss.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...su.bad, ...ss.bad, ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + ss.bad.length + (r.status === 0 ? 0 : 1);
}
// the scripted session's touch:, scene:, usb:, hdmi: and second-slot tokens and the pages' rows of the two ports
// (test_sesstokens.mjs): its units, E143 here, E147 (no second slot) in a process of its own
if (take("the session's touch, scene and cable tokens")) {
  const { sessTokenUnits, sessTokenSession } = await import('../test/test_sesstokens.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_sesstokens.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const u = sessTokenUnits(), s = await sessTokenSession(), r = await rRun;
  console.log(`the session's touch, scene and cable tokens: units ${u.checks - u.bad.length}/${u.checks}; E143 ${s.checks - s.bad.length}/${s.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...u.bad, ...s.bad, ...(r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + s.bad.length + (r.status === 0 ? 0 : 1);
}
// the scene: tokens' check before the boot against the scene the body starts with (test_scenetokens.mjs): a built-in
// lens, the lens asked for, none, a process each and no firmware read
if (take("the scene tokens before the boot")) {
  const { sceneTokenUnits } = await import('../test/test_scenetokens.mjs');
  const u = await sceneTokenUnits();
  console.log(`the scene tokens before the boot: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
}
// the play workload's digest (bin/playperf.mjs against scenarios/session_replay.mjs WORKLOAD_DIGEST, which bin/webgate.mjs
// holds node's and Chrome's workloads to), whole and in 1 M instruction slices, a process each: a change of a default
// that moves it re-pins it with its reason
if (take("the play workload's digest")) {
  const PERF = new URL('./playperf.mjs', import.meta.url).pathname;
  const rs = await Promise.all([[], ['--slice', '1000000']].map((a) => spawnPool(process.execPath, [PERF, ...a], { env: { ...process.env, OM_EMU_MODEL: 'E143' } })));
  console.log(`the play workload's digest: ${rs.filter((r) => r.status === 0).length}/${rs.length}`);
  rs.forEach((r) => childLines(r).forEach((l) => console.log('  ', l.trim())));
  bad += rs.filter((r) => r.status !== 0).length;
}
// the gates of bin/ that are tools of their own (test_gates.mjs): snapshot detours on kernel-5c and osd, with a machine
// that restores no device as the control; in Chrome, the Worker against node (webgate --quick) and the published site
if (take("snapshot detours (snapgate)")) {
  const { snapGate } = await import('../test/test_gates.mjs');
  const sg = await snapGate();
  console.log(`snapshot detours (snapgate): ${sg.checks - sg.bad.length}/${sg.checks}`);
  sg.bad.forEach((x) => console.log('  ', x));
  bad += sg.bad.length;
}
if (take("gates in Chrome (webgate --quick, sitegate)")) {
  const { chromeGate, chromeGateUnits, pageUnits, throwGate } = await import('../test/test_gates.mjs');
  const gu = chromeGateUnits(), pu = await pageUnits(), wg = await chromeGate('webgate.mjs', ['--quick']), tg = await throwGate(), sg = await chromeGate('sitegate.mjs');
  const say = (r) => (r.not_run ? 'NOT RUN' : r.bad.length ? 'FAILED' : 'ok');
  console.log(`gates in Chrome: units ${gu.checks - gu.bad.length}/${gu.checks}, ${pu.checks - pu.bad.length}/${pu.checks}; webgate --quick ${say(wg)}, on a page that throws ${say(tg)}; sitegate ${say(sg)}`);
  [...gu.bad, ...pu.bad, ...wg.bad, ...tg.bad, ...sg.bad].forEach((x) => console.log('  ', x));
  [wg, tg, sg].forEach(parts);
  bad += gu.bad.length + pu.bad.length + wg.bad.length + tg.bad.length + sg.bad.length;
}
// what did not run, named in the last lines (test/testrun.mjs notRun, verdict), here and in bin/test-all.mjs; what a
// child that failed says, whole
if (take("what did not run, named at the end")) {
  const { ledgerUnits, childUnits, skipLines, lossLines, stopUnits, unnamedUnits } = await import('../test/test_ledger.mjs');
  const lu = ledgerUnits();
  for (const r of [await childUnits(), skipLines(), lossLines(), await stopUnits(), unnamedUnits()]) { lu.checks += r.checks; lu.bad.push(...r.bad); }
  console.log(`what did not run, named at the end: ${lu.checks - lu.bad.length}/${lu.checks}`);
  lu.bad.forEach((x) => console.log('  ', x));
  bad += lu.bad.length;
}
// the choice of the blocks a change needs (bin/test-all.mjs --record, --changed; test/changed.mjs), on a made-up suite
if (take("the blocks a change needs")) {
  const { itemUnits, recordUnits, changedUnits } = await import('../test/test_changed.mjs');
  for (const [label, r] of [['a module\'s items', itemUnits()], ['the committed record', recordUnits()], ['the blocks a change needs', await changedUnits()]]) {
    console.log(`${label} (test/changed.mjs): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// the MCP server (bin/mcp.mjs, host/mcpworker.mjs): its protocol without a camera, then a camera on E143 through it
if (take("MCP server")) {
  const { mcpUnits, mcpSession } = await import('../test/test_mcp.mjs');
  const mu = await mcpUnits(), ms = await mcpSession();
  console.log(`MCP server: units ${mu.checks - mu.bad.length}/${mu.checks}; E143 ${ms.checks - ms.bad.length}/${ms.checks}`);
  [...mu.bad, ...ms.bad].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + ms.bad.length;
}
// the firmware's setting names (test_setnames.mjs): the rule's units, then a session resolving names on E143 here and
// on E146, E147 and E122 (the 72-byte form) in processes of their own, and the ids E130's and E133's own tables
// confirm (MODE_LANGUAGE 1709; docs/hle-gaps/4.6.md 4.6.28) (MODE_MOVIE is 44, E122's MODE_EXPOSE 24, 897's
// name the body's, an unknown name refused; each value's own name)
if (take("setting names")) {
  const { setnamesUnits, setnamesChecked, setnamesSession } = await import('../test/test_setnames.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E122'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_setnames.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const nu = setnamesUnits(), nc = await setnamesChecked(), ns = await setnamesSession();
  const others = await othersRun;
  console.log(`setting names: units ${nu.checks - nu.bad.length}/${nu.checks}; the ids the bodies' own tables confirm ${nc.checks - nc.bad.length}/${nc.checks}; E143 ${ns.checks - ns.bad.length}/${ns.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...nu.bad, ...nc.bad, ...ns.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += nu.bad.length + nc.bad.length + ns.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the settings init chain run whole by default (test_setchain.mjs): the rule's units on synthetic and unpacked bodies,
// then a session with the chain against one with its off switch on E143 here and on E146 and E147 in processes of
// their own (every setting, the frame and the lab time the same at the start and after a mode change)
if (take("settings init chain")) {
  const { setchainUnits, setchainSession } = await import('../test/test_setchain.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_setchain.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const cu = setchainUnits(), cs = await setchainSession();
  const others = await othersRun;
  console.log(`settings init chain: units ${cu.checks - cu.bad.length}/${cu.checks}; E143 ${cs.checks - cs.bad.length}/${cs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...cu.bad, ...cs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  parts(cu);
  bad += cu.bad.length + cs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the mode dial's B (test_bulb.mjs; docs/hle-gaps/4.3.md 4.3.76, 4.3.86): the rule of the exposure module's parameter
// init on synthetic and unpacked bodies, then on E143 here and on E146 and E147 in processes of their own BULB, LIVE
// TIME and LIVE COMP selected, BULB's shot held to S2's release, LIVE TIME's from press to press, LIVE COMP's
// preparation, and as the controls M's and P's held shots at their own times and LIVE TIME without its readout events
if (take("the mode dial's B (E143, E146, E147)")) {
  const { bulbUnits, bulbSession } = await import('../test/test_bulb.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_bulb.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const bu = bulbUnits(), bs = await bulbSession(), others = await othersRun;
  console.log(`the mode dial's B: the parameter init's rule ${bu.checks - bu.bad.length}/${bu.checks}; BULB held, LIVE TIME, LIVE COMP's preparation, controls: E143 ${bs.checks - bs.bad.length}/${bs.checks}, ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...bu.bad, ...bs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += bu.bad.length + bs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the date prompt's end within a display switch's step (test_promptend.mjs): the event ring the chain's step 10 sizes,
// the switch on the prompt with it and with its size zeroed, on E143 here and on E146 and E147 in processes of their own
if (take("date prompt's end at a switch")) {
  const { promptendSession } = await import('../test/test_promptend.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_promptend.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const pe = await promptendSession();
  const others = await othersRun;
  console.log(`date prompt's end at a switch: E143 ${pe.checks - pe.bad.length}/${pe.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...pe.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += pe.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the longest stretches with interrupts masked per step (--mask-report, test_maskwin.mjs): the PSW hook on a blank
// machine, and E143 with a patched routine that masks, against the same one that does not and the stock camera
if (take("session mask report")) {
  const { maskUnits, maskSession } = await import('../test/test_maskwin.mjs');
  const mu = maskUnits(), ms = await maskSession();
  console.log(`masked stretches: units ${mu.checks - mu.bad.length}/${mu.checks}; sessions ${ms.checks - ms.bad.length}/${ms.checks}`);
  [...mu.bad, ...ms.bad].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + ms.bad.length;
}
// the scripted session's traces, breakpoints and watchpoints (test_trace.mjs): its units, then whole runs through the
// command line on E143 here and on E147 in a process of its own
if (take("session traces and stops")) {
  const { traceUnits, traceSession } = await import('../test/test_trace.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_trace.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const tu = await traceUnits(), ts = await traceSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`session traces and stops: units ${tu.checks - tu.bad.length}/${tu.checks}; E143 ${ts.checks - ts.bad.length}/${ts.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...tu.bad, ...ts.bad, ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += tu.bad.length + ts.bad.length + (r.status === 0 ? 0 : 1);
}
// the scripted session's tools (test_tools.mjs): stack captures, dumps, a break at a hooked pc, a call at a stop, the
// display options and the OSD policy; its units, then whole runs on E143 here and on E147 in a process of its own
if (take("session tools")) {
  const { toolsUnits, toolsSession } = await import('../test/test_tools.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_tools.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const tu = await toolsUnits(), ts = await toolsSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`session tools: units ${tu.checks - tu.bad.length}/${tu.checks}; E143 ${ts.checks - ts.bad.length}/${ts.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...tu.bad, ...ts.bad, ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += tu.bad.length + ts.bad.length + (r.status === 0 ? 0 : 1);
}
// a Caduceus film checked below the pixels (test_looks.mjs): the LOOKS.BIN reader and a film's values, then, with
// OM_CADUCEUS (a caduceus-om3 checkout), a release's films on E147 in a process of its own; not run without it
if (take("Caduceus films below the pixels")) {
  const { looksUnits } = await import('../test/test_looks.mjs');
  const rRun = process.env.OM_CADUCEUS ? spawnPool(process.execPath, [new URL('../test/test_looks.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } }) : null;
  const lu = looksUnits();
  const r = await rRun;
  const lines = r ? (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0) : [];
  console.log(`Caduceus films below the pixels: units ${lu.checks - lu.bad.length}/${lu.checks}; E147 ${r === null ? 'NOT RUN' : r.status === 0 ? 'ok' : 'FAILED'}`);
  [...lu.bad, ...(r === null || r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  if (r === null) notRun("a release's films on E147", NO_CADUCEUS);
  bad += lu.bad.length + (r === null || r.status === 0 ? 0 : 1);
}
// a Caduceus film's look hooks on their outputs (test_lookhooks.mjs): the expectations' units, then, with OM_CADUCEUS,
// the COLOR stage, the gamma stage and the stage list run on a job in the call's scratch on E147, in a process of its own
if (take("Caduceus look hooks on their outputs")) {
  const { lookhooksUnits } = await import('../test/test_lookhooks.mjs');
  const rRun = process.env.OM_CADUCEUS ? spawnPool(process.execPath, [new URL('../test/test_lookhooks.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } }) : null;
  const lu = lookhooksUnits();
  const r = await rRun;
  const lines = r ? (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0) : [];
  console.log(`Caduceus look hooks on their outputs: units ${lu.checks - lu.bad.length}/${lu.checks}; E147 ${r === null ? 'NOT RUN' : r.status === 0 ? 'ok' : 'FAILED'}`);
  [...lu.bad, ...(r === null || r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  if (r === null) notRun("a release's films on E147", NO_CADUCEUS);
  bad += lu.bad.length + (r === null || r.status === 0 ? 0 : 1);
}
// Caduceus' look code by calls (test_lookcode.mjs): the readers' and the halation definition's units, then, with
// OM_CADUCEUS, Grain's camera route at its hook sites and the halation pass on frames in the calls' scratch on E147, in a
// process of its own
if (take("Caduceus look code by calls")) {
  const { lookcodeUnits } = await import('../test/test_lookcode.mjs');
  const rRun = process.env.OM_CADUCEUS ? spawnPool(process.execPath, [new URL('../test/test_lookcode.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } }) : null;
  const lu = lookcodeUnits();
  const r = await rRun;
  const lines = r ? (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0) : [];
  console.log(`Caduceus look code by calls: units ${lu.checks - lu.bad.length}/${lu.checks}; E147 ${r === null ? 'NOT RUN' : r.status === 0 ? 'ok' : 'FAILED'}`);
  [...lu.bad, ...(r === null || r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  if (r === null) notRun("a release's films on E147", NO_CADUCEUS);
  bad += lu.bad.length + (r === null || r.status === 0 ? 0 : 1);
}
// E147's still set-up (test_stillsetup.mjs): a shot at each creative-dial position, the constructor the picture mode
// selects; stock Grainy Film's texture build at S2 on E147 and E143 (S-PIPETEX; the whole NAND from the
// .BIN; from the extract in the block below); on E143 Grainy Film after a normal shot, chosen by keys on the Super
// Control Panel, and the control, the raw settings write, which ends in MM's named stall (docs/hle-gaps/4.3.md 4.3.54,
// 4.3.66); with OM_CADUCEUS, Caduceus' .hook_su run by S2 at COLOR and its Grain route's texture; each in a process of
// its own
if (take("E147's still set-up")) {
  const one = (arg, m = 'E147') => spawnPool(process.execPath, [new URL('../test/test_stillsetup.mjs', import.meta.url).pathname, arg], { env: { ...process.env, OM_EMU_MODEL: m } });
  const [r, g, g3, a3, c] = await Promise.all([one('--session'), one('--grain'), one('--grain', 'E143'), one('--grain-after', 'E143'), process.env.OM_CADUCEUS ? one('--caduceus') : null]);
  const lines = (x) => (x.stdout + x.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || x.status !== 0);
  console.log(`E147's still set-up: dial ${r.status === 0 ? 'ok' : 'FAILED'}; Grainy Film ${g.status === 0 ? 'ok' : 'FAILED'} (E143 ${g3.status === 0 ? 'ok' : 'FAILED'}, after a shot ${a3.status === 0 ? 'ok' : 'FAILED'}); Caduceus ${c === null ? 'NOT RUN' : c.status === 0 ? 'ok' : 'FAILED'}`);
  [...(r.status === 0 ? [] : lines(r)), ...(g.status === 0 ? [] : lines(g)), ...(c === null || c.status === 0 ? [] : lines(c))].forEach((l) => console.log('  ', `E147: ${l.trim()}`));
  [...(g3.status === 0 ? [] : lines(g3)), ...(a3.status === 0 ? [] : lines(a3))].forEach((l) => console.log('  ', `E143: ${l.trim()}`));
  if (c === null) notRun("Caduceus' .hook_su at S2 on E147", NO_CADUCEUS);
  bad += (r.status === 0 ? 0 : 1) + (g.status === 0 ? 0 : 1) + (g3.status === 0 ? 0 : 1) + (a3.status === 0 ? 0 : 1) + (c === null || c.status === 0 ? 0 : 1);
}
// Grainy Film with the NAND extract every host keeps (test_stillsetup.mjs; docs/hle-gaps/4.8.md 4.8.43): by the
// camera's own controls on E143, E146 and E147, and E146's texture build as the block above runs E143's and E147's
if (take("Grainy Film by its controls (E143, E146, E147)")) {
  const run = (m, arg) => spawnPool(process.execPath, [new URL('../test/test_stillsetup.mjs', import.meta.url).pathname, arg], { env: { ...process.env, OM_EMU_MODEL: m } });
  const runs = [['E143', '--grain-detent'], ['E146', '--grain-detent'], ['E147', '--grain-detent'], ['E146', '--grain']].map(([m, arg]) => [m, arg, run(m, arg)]);
  for (const [m, arg, p] of runs) {
    const r = await p;
    console.log(`Grainy Film (${m} ${arg}): ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { (r.stdout + r.stderr).trim().split('\n').forEach((l) => console.log('  ', l.trim())); bad += 1; }
  }
}
// H-SHOTALLOC over 20 consecutive pictures (test_shotalloc.mjs): TAKE's shot table and MM's handles left as found
// after each, on E143, E146 and E147, each in a process of its own; with the session's default white balance
// (H-RECWB and S-RAWTHUMB, OM_EMU_REC_WB unset: docs/hle-gaps/4.3.md 4.3.57)
if (take("H-SHOTALLOC over 20 pictures (E143)")) {
  const env0 = { ...process.env }; delete env0.OM_EMU_REC_WB;
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_shotalloc.mjs', import.meta.url).pathname, '--session'], { env: { ...env0, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^H-SHOTALLOC over/.test(l)) ?? `H-SHOTALLOC over 20 pictures (${m}): FAILED`);
    if (r.status !== 0) { lines.filter((l) => l.startsWith('   ') || !/^H-SHOTALLOC over/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// RAW and RAW + JPEG on the card (test_raw.mjs; docs/hle-gaps/4.8.md 4.8.36, 4.8.39): the .ORF with the firmware's
// header and S-RAWFRAME's frame in its strip (no live view: the scene's is test_orfscene.mjs's), coded by S-CIC (4.3.91), read back from the card, the same on the second
// card alone (E143, E146), rec_ImgPro_Orf_Result's
// records as the body's code reads them, PLAY of a RAW picture from its preview, its RAW edit and an Image
// Overlay of two to the JPEG on the card (4.8.60), on E143, E146 and E147
const rawBody = async (m) => {
  const r = await spawnPool(process.execPath, [new URL('../test/test_raw.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
  const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
  console.log(sums.length ? `${m}: ${sums.join('; ')}` : `RAW and RAW + JPEG on the card (${m}): FAILED`);
  if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
};
if (take("RAW and RAW + JPEG on the card (E143)")) {
  await rawBody('E143');
}
if (take("RAW and RAW + JPEG on the card (E146)")) {
  await rawBody('E146');
}
if (take("RAW and RAW + JPEG on the card (E147)")) {
  await rawBody('E147');
}
// The scene in a still's RAW file (test_orfscene.mjs; docs/hle-gaps/4.3.md 4.3.114): the .ORF by a reader of its own against
// the .JPG of the shot, on E143, E146 and E147
if (take("The scene in a RAW file (E143, E146, E147)")) {
  for (const m of ['E143', 'E146', 'E147']) {
    const r = await spawnPool(process.execPath, [new URL('../test/test_orfscene.mjs', import.meta.url).pathname, ...(m === 'E143' ? [] : ['session'])], { env: { ...process.env, OM_EMU_MODEL: m } });
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.join('; ') || `The scene in a RAW file (${m}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// The picture's shape by the aspect-ratio setting on the bodies before the OM-1 (test_aspect_old.mjs;
// docs/model-survey.md finding 178): TAKE's copy of the setting read on each of the 16, and on the three named a picture
// at each allowed aspect read back from the card; the mutant keeps the aspect at 4:3
if (take("the aspect ratio of S-RECIMAGE's picture (E144, E130, E118)")) {
  const session = ['E144', 'E130', 'E118'];
  for (const [model, run] of [...session, 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E133', 'E129', 'E132', 'E122', 'E120'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_aspect_old.mjs', import.meta.url).pathname, ...(session.includes(model) ? [] : ['--form'])], { env: { ...process.env, OM_EMU_MODEL: model } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `the aspect ratio of S-RECIMAGE's picture (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// RAW and RAW + JPEG on the bodies before the OM-1 (test_raw_old.mjs; docs/model-survey.md finding 178):
// TAKE's making of the file type read on each of the 16; on the three named RAW + JPEG's JPEG recorded with its missing
// .ORF named (S-NOORF), RAW alone refused by name; the mutant takes every picture for a JPEG
if (take("RAW without REC_IMAGE (E144, E130, E118)")) {
  const session = ['E144', 'E130', 'E118'];
  for (const [model, run] of [...session, 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E133', 'E129', 'E132', 'E122', 'E120'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_raw_old.mjs', import.meta.url).pathname, ...(session.includes(model) ? [] : ['--form'])], { env: { ...process.env, OM_EMU_MODEL: model } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `RAW without REC_IMAGE (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// The RAW codec's driver before the OM-1 (test_cic_old.mjs; docs/model-survey.md finding 189): its form, registers and
// IRQ in each of the 16 images, and its own start, handler and end run on the unit
if (take("the RAW codec of the older boards (16 bodies)")) {
  for (const [model, run] of ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E130', 'E133', 'E129', 'E132', 'E122', 'E118', 'E120'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_cic_old.mjs', import.meta.url).pathname, '--form', '--run'], { env: { ...process.env, OM_EMU_MODEL: model } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `the RAW codec of the older boards (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// The image pipeline's three register forms (test_pipeform.mjs, docs/model-survey.md finding 224): recorded words to their
// routes, and the packers of E144, E139, E130 and E118 called with a request each
if (take("the image pipeline's register forms")) {
  const { pipeformUnits } = await import('../test/test_pipeform.mjs');
  const u = pipeformUnits(), told = [];
  u.bad.forEach((x) => { console.log('  ', x); bad += 1; });
  for (const [model, run] of ['E144', 'E139', 'E130', 'E118'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_pipeform.mjs', import.meta.url).pathname, 'packers'], { env: { ...process.env, OM_EMU_MODEL: model } })])) {
    const r = await run;
    told.push(`${model} ${(r.stdout + r.stderr).trim().split('\n')[0].split(': ').at(-1)}`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
  console.log(`the image pipeline's register forms: ${u.checks - u.bad.length}/${u.checks}; against the packers: ${told.join(', ')}`);
}
// The older bodies' pipeline block (test_imgpipeold.mjs, S-IMGPIPEOLD; docs/model-survey.md finding 193): the recorded
// decode and the refusals on a bare machine, and each body's own image library decoding two files on it
if (take("the older boards' pipeline block (S-IMGPIPEOLD, 13 bodies)")) {
  const { imgpipeOldUnits, imgpipeOldPrograms } = await import('../test/test_imgpipeold.mjs');
  const u = imgpipeOldUnits(), q = imgpipeOldPrograms();
  console.log(`the older boards' pipeline block, its units: ${u.checks - u.bad.length}/${u.checks}; its other programs: ${q.checks - q.bad.length}/${q.checks}`);
  const { imgencOldUnits } = await import('../test/test_imgencold.mjs'), e = imgencOldUnits(), { imgcolOldUnits } = await import('../test/test_imgcolold.mjs'), c = imgcolOldUnits();
  console.log(`the older boards' pipeline block, its encode (S-IMGENCOLD): ${e.checks - e.bad.length}/${e.checks}; its colour program: ${c.checks - c.bad.length}/${c.checks}`);
  [...u.bad, ...q.bad, ...e.bad, ...c.bad].forEach((x) => { console.log('  ', x); bad += 1; });
  for (const [model, run] of ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E130', 'E133', 'E129', 'E132'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_imgpipeold.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: model } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `the older boards' pipeline block (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// The library's scale of one image to several destinations on that block (A-IMGPIPEOLD-11; docs/model-survey.md finding
// 224): the native request on four bodies, with the two stages that are refused by name
if (take("the older pipeline block's scale to several outputs (E144, E139, E130, E148)")) {
  const runs = [['E144', '7'], ['E144', '13'], ['E139', '7'], ['E130', '13'], ['E148', '7']].map(([m, stage]) => [m, spawnPool(process.execPath, [new URL('../test/test_imgpipeold.mjs', import.meta.url).pathname, '--kind3'], { env: { ...process.env, OM_EMU_MODEL: m, KIND3_STAGE: stage } })]);
  for (const [model, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `the scale to several outputs (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// A still computed from its Bayer frame on that block, OM_EMU_REC_WB=develop (test_imgdevold.mjs, S-IMGDEV; docs/model-survey.md
// finding 224): the units, a shot of patches and lens records on four bodies, playback after such a shot there, and the two
// whose still is refused by name
if (take("a still computed from its frame on the older pipeline block (E144, E139, E130, E148, E129, E145)")) {
  const { imgdevOldUnits } = await import('../test/test_imgdevold.mjs'), u = imgdevOldUnits();
  console.log(`a still on the older pipeline block, its units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => { console.log('  ', x); bad += 1; });
  const runs = [...['E144', 'E139', 'E130', 'E148', 'E129', 'E145'].map((m) => [m, 'session']), ...['E144', 'E139', 'E130', 'E148'].map((m) => [m, 'after'])].map(([m, part]) => [m, spawnPool(process.execPath, [new URL('../test/test_imgdevold.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m, OM_EMU_CARD: 'off' } })]);
  for (const [model, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `a still computed from its frame (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// Playback under control camapp 3 before the OM-1 (test_playcam3.mjs; docs/model-survey.md finding 213): the picture,
// the index view, MENU, Erase and a shot after them, with the controls; files of other kinds and shots held turned, and
// INFO's histograms. Each body in a process of its own
if (take("playback under camapp 3 before the OM-1 (E144, E139, E145)")) {
  const runs = ['E144', 'E139', 'E145'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playcam3.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [model, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `playback under camapp 3 (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// The eye at the finder in playback there (test_playcam3.mjs --eye), on the other bodies whose switch runs under camapp 3;
// E144's and E139's are in the runs above
if (take("the eye in playback under camapp 3 (E134, E137, E140, E125, E130, E148)")) {
  const runs = ['E134', 'E137', 'E140', 'E125', 'E130', 'E148'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playcam3.mjs', import.meta.url).pathname, '--eye'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [model, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `the eye in playback under camapp 3 (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// What playback does with a picture there (test_playfuncs.mjs; docs/model-survey.md finding 223): the wizard's and the
// views' requests, Reset Protect and the slideshow, with their controls. Each body in a process of its own
if (take("playback's functions before the OM-1 (E144, E148, E145, E130, E139)")) {
  const runs = ['E144', 'E148', 'E145', 'E130', 'E139'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playfuncs.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [model, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `playback's functions before the OM-1 (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// JPEG Edit's saves there, from the keys to the new file (test_playedit3.mjs; finding 223), each body in a process of its own
if (take("JPEG Edit's saves before the OM-1 (E144, E139, E130, E145)")) {
  const runs = ['E144', 'E139', 'E130', 'E145'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_playedit3.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [model, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `JPEG Edit's saves before the OM-1 (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// E142's RAW picture by REC's own rec_raw_make_image (test_cic_old.mjs rawPath; docs/model-survey.md finding 189): the
// codec run on the shot's frame, the image library's copy started on unit 7, and the uncompressed way behind it
if (take("the RAW codec in REC's picture (E142)")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_cic_old.mjs', import.meta.url).pathname, '--path'], { env: { ...process.env, OM_EMU_MODEL: 'E142' } });
  const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
  console.log(sums.length ? sums.join('; ') : "the RAW codec in REC's picture (E142): FAILED");
  if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `E142: ${l.trim()}`)); bad += 1; }
}
// The Exif size and IFD1's thumbnail on the bodies before the OM-1 (test_exif_old.mjs; docs/model-survey.md
// findings 178 and 197): rec_ImgPro_Jpeg_Result's fields and S-JPEGENC's points read on the body, two pictures read back
// from the card; the mutant writes the lengths where the firmware does not read them
if (take("the Exif size and thumbnail without REC_IMAGE (E144, E148, E139)")) {
  for (const [model, run] of ['E144', 'E148', 'E139'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_exif_old.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: model } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `the Exif size and thumbnail without REC_IMAGE (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// S-JPEGENC's points inside rec_jpeg_make_image on the older bodies (test_exif_old.mjs; docs/model-survey.md finding
// 197): the form on the thirteen, a session on one body of each version
if (take("S-JPEGENC's points on the older bodies")) {
  const session = ['E142', 'E130', 'E118'];
  for (const [model, run] of ['E142', 'E140', 'E134', 'E137', 'E125', 'E145', 'E130', 'E133', 'E129', 'E132', 'E118', 'E120', 'E122'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_exif_old.mjs', import.meta.url).pathname, ...(session.includes(model) ? [] : ['--form'])], { env: { ...process.env, OM_EMU_MODEL: model } })])) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n'), sums = lines.filter((l) => /^\S.*: \d+\/\d+$/.test(l));
    console.log(sums.length ? sums.join('; ') : `S-JPEGENC's points (${model}): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// The WB and ISO brackets (test_bracket.mjs; docs/hle-gaps/4.3.md 4.3.70): REC_IMAGE's loop makes a file a frame, their
// Exif ISO and maker-note WhiteBalanceBracket each frame's own; control: the frame count forced to 1 stops the session
if (take("the WB and ISO brackets (E143, E146, E147)")) {
  const runs = ['E143', 'E146', 'E147'].map((model) => [model, spawnPool(process.execPath, [new URL('../test/test_bracket.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: model } })]);
  for (const [model, run] of runs) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`${model}: ${lines.find((l) => /^the WB and ISO/.test(l)) ?? 'the WB and ISO brackets: FAILED'}`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${model}: ${l.trim()}`)); bad += 1; }
  }
}
// REC_IMAGE's own task on the 16 bodies before the OM-1, in two blocks (test_recimage_old.mjs; docs/model-survey.md
// findings 177, 186 and 196): a plain shot's file and three each of an ISO and a white-balance bracket from the task;
// controls: S-RECIMAGE in its place, the record without its Sv, the frame count forced to 1
const recImageOld = async (models) => {
  const runs = models.map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_recimage_old.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`${m}: ${lines.find((l) => /^REC_IMAGE's task before the OM-1/.test(l)) ?? "REC_IMAGE's task before the OM-1: FAILED"}`);
    if (r.status !== 0) { lines.filter((l) => !/^REC_IMAGE's task/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
};
if (take("REC_IMAGE's task on the E144 family (E144, E148, E139, E145, E129, E132)")) {
  await recImageOld(['E144', 'E148', 'E139', 'E145', 'E129', 'E132']);
}
if (take("REC_IMAGE's task on the older bodies (E134, E137, E142, E140, E125, E130, E133, E118, E120, E122)")) {
  await recImageOld(['E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E118', 'E120', 'E122']);
}
// control camapp 3 and the two gates of S1 on the E144 family (test_oldgates.mjs; docs/model-survey.md finding 188): the
// open on the older imgpro unit, S1 to phase 103 and the take API's 0x20; controls: each gate shut, camapp 1
if (take("the S1 gates of the older bodies (E144, E148, E139)")) {
  const runs = ['E144', 'E148', 'E139'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_oldgates.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`${m}: ${lines.find((l) => /^the S1 gates of the older bodies/.test(l)) ?? 'the S1 gates of the older bodies: FAILED'}`);
    if (r.status !== 0) { lines.filter((l) => !/^the S1 gates/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// TAKE's request protocol on every body before the OM-1, the E118 family's sessions below (test_takeold.mjs;
// docs/model-survey.md findings 192, 198): the rules on the 19 images, and six shots in one session, each back in
// STANDBY, without S-RELSEQ; its controls
if (take("TAKE's protocol before the OM-1 (13 bodies)")) {
  const { TAKEOLD_BODIES } = await import('../test/test_takeold.mjs');
  const runs = [['19 images', ['--forms'], 'E143'], ...TAKEOLD_BODIES.map((m) => [m, [], m])]
    .map(([what, args, m]) => [what, spawnPool(process.execPath, [new URL('../test/test_takeold.mjs', import.meta.url).pathname, ...args], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [what, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`${what}: ${lines.find((l) => /^TAKE's protocol before the OM-1/.test(l)) ?? "TAKE's protocol before the OM-1: FAILED"}`);
    if (r.status !== 0) { lines.filter((l) => !/^TAKE's protocol/.test(l)).forEach((l) => console.log('  ', `${what}: ${l.trim()}`)); bad += 1; }
  }
}
// the white-balance and ISO brackets on the same 13 (test_takebkt.mjs; docs/model-survey.md finding 215): the application's
// one take request and one still request, REC_IMAGE's three files; the control without its task
if (take("REC_IMAGE's brackets under camapp 3 (13 bodies)")) {
  const { TAKEBKT_BODIES } = await import('../test/test_takebkt.mjs');
  const runs = TAKEBKT_BODIES.map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_takebkt.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^the brackets of one shot/.test(l)) ?? `the brackets of one shot under camapp 3, ${m}: FAILED`);
    if (r.status !== 0) { lines.filter((l) => !/^the brackets of one shot/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// S-TAKEPIC's series, AE bracket and BULB on the same 13 (test_takeseries.mjs; docs/model-survey.md finding 199): the
// requests' list by lab time, then a session a body, its controls and refusals
const takeSeriesPart = async (part) => {
  const { TAKESERIES_BODIES } = await import('../test/test_takeseries.mjs');
  const runs = partOf(TAKESERIES_BODIES, part).map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_takeseries.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => l.startsWith(`S-TAKEPIC's series, bracket and BULB, ${m}`)) ?? `S-TAKEPIC's series, bracket and BULB, ${m}: FAILED`);
    if (r.status !== 0) { lines.filter((l) => !/: (\d+)\/\1$/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
};
if (take("TAKE's series, AE bracket and BULB before the OM-1 (13 bodies), 1 of 2")) {
  await takeSeriesPart([1, 2]);
}
if (take("TAKE's series, AE bracket and BULB before the OM-1 (13 bodies), 2 of 2")) {
  await takeSeriesPart([2, 2]);
}
// both on the E118 family, whose TAKE asks in forms of its own (docs/model-survey.md finding 216): single pictures,
// MENU, S-AF, the rec view, the self timers, then the series, the bracket and BULB, a session a body and their controls
if (take("TAKE under control camapp 3 on the E118 family (E118, E120, E122)")) {
  const { FAMILY } = await import('../test/test_takeold.mjs');
  const runs = FAMILY.flatMap((m) => ['test_takeold.mjs', 'test_takeseries.mjs'].map((f) => [`${m}, ${f}`, spawnPool(process.execPath, [new URL(`../test/${f}`, import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  for (const [what, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`TAKE on the E118 family, ${what}: ${r.status === 0 ? lines.at(-1).split(': ').at(-1) : 'FAILED'}`);
    if (r.status !== 0) { lines.filter((l) => !/: (\d+)\/\1$/.test(l)).forEach((l) => console.log('  ', `${what}: ${l.trim()}`)); bad += 1; }
  }
}
// S1's AF by the focus mode under control camapp 1 (test_halfaf.mjs; docs/model-survey.md finding 200): a body of each
// answer (E134 none on a blank store, E139 by the half release setting, E145 by the lock mode alone, E148 E143's form)
if (take("S1's AF by the focus mode before the OM-1 (E134, E139, E145, E148)")) {
  const runs = ['E134', 'E139', 'E145', 'E148'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_halfaf.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`${m}: ${lines.find((l) => /^S1's AF by the focus mode/.test(l)) ?? "S1's AF by the focus mode: FAILED"}`);
    if (r.status !== 0) { lines.filter((l) => !/^S1's AF/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// the image engine's job at S2 of a sequential and of an AE bracket (test_dspeng.mjs; docs/hle-gaps/4.6.md 4.6.26): the
// AF second stage's request from CPU 1, its end through the firmware's handler and callbacks, once a series, and a
// picture a frame, drive 11 on E146 and E147 too; the controls: a single picture asks for none, no unit,
// no second end of the capture
if (take("the image engine's AF job at S2 of a sequential (E143, E146, E147)")) {
  const cases = [...['sequential', 'bracket', 'single', 'no-device', 'no-second-end'].map((c) => ['E143', c]), ['E146', 'sequential'], ['E147', 'sequential']];
  const runs = cases.map(([m, c]) => [`${m} ${c}`, spawnPool(process.execPath, [new URL('../test/test_dspeng.mjs', import.meta.url).pathname, '--case', c], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^the image engine, /.test(l)) ?? `the image engine, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// the frames of a mechanical sequential and of an AE bracket after the first (test_seqframes.mjs; docs/hle-gaps/4.6.md
// 4.6.29): a file a frame, TAKE_MAIN back in Idle, PLAY and a single picture after; the controls: the single drive, each
// of S-THRFRAME's answers left out, and the lab's old orders of the capture's events and of the last frame's posts
if (take("the frames of a sequential and of an AE bracket (E143, E146, E147)")) {
  const { casesOf } = await import('../test/test_seqframes.mjs');
  const cases = ['E143', 'E146', 'E147'].flatMap((m) => casesOf(m).map((c) => [m, c]));
  const runs = cases.map(([m, c]) => [`${m} ${c}`, spawnPool(process.execPath, [new URL('../test/test_seqframes.mjs', import.meta.url).pathname, '--case', c], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^the sequential's frames, /.test(l)) ?? `the sequential's frames, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// the through image's frames (test_thrframes.mjs; docs/hle-gaps/4.2.md 4.2.18, 4.2.21; S-THRSRC, --lv-frames on):
// TAKE's frame sequencer runs them, the change to Movie and a power-on there go on without S-THRREADY, a stop
// leaves every entry and context free, and with subject detection LAF's chase cycle tracks the rider on them; the
// controls: no announcement, no event 0xd00, no EMS1 init, BC's command 54 natively, no frames
if (take("the through image's frames (E143, E146, E147)")) {
  const { casesOf } = await import('../test/test_thrframes.mjs');
  const cases = ['E143', 'E146', 'E147'].flatMap((m) => casesOf(m).map((c) => [m, c]));
  const runs = cases.map(([m, c]) => [`${m} ${c}`, spawnPool(process.execPath, [new URL('../test/test_thrframes.mjs', import.meta.url).pathname, '--case', c], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^the through image's frames, /.test(l)) ?? `the through image's frames, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// a recording's frames from TAKE_MOV (test_takemov.mjs; docs/hle-gaps/4.2.md 4.2.23; --lv-frames on with --mvr native,
// both off by default): 4 s at the body's own quality and 1.5 s at two or three others, each frame begun by TAKE_MOV,
// encoded by MVR_MOVIE and counted by the movie module, as many as the recording is long; E147's REC at P; the
// recording refused; the controls: --lv-frames off, and no stop for a frame inside a slice
if (take("a recording's frames from TAKE_MOV (E143, E146, E147)")) {
  const file = new URL('../test/test_takemov.mjs', import.meta.url).pathname;
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [file], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^a recording's frames from TAKE_MOV on /.test(l)) ?? `a recording's frames from TAKE_MOV on ${m}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// S1 on a subject MDET detects (test_afsubject.mjs; docs/hle-gaps/4.4.md 4.4.24; --lv-frames auto): off the centre and
// under the AF target the subject LAF chose is the AF library's area, with the green frame and the lens on it; the
// controls: the target beside the subject, detection off, the lens not told (subject-noaim), no frames (--lv-frames off)
if (take("S1 on a detected subject (E143, E146, E147)")) {
  const { casesOf } = await import('../test/test_afsubject.mjs');
  const cases = ['E143', 'E146', 'E147'].flatMap((m) => casesOf(m).map((c) => [m, c]));
  const runs = cases.map(([m, c]) => [`${m} ${c}`, spawnPool(process.execPath, [new URL('../test/test_afsubject.mjs', import.meta.url).pathname, '--case', c], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^S1 on a detected subject, /.test(l)) ?? `S1 on a detected subject, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// the tracking frame of C-AF + TR on those frames (test_trackframe.mjs; docs/hle-gaps/4.4.md 4.4.23): LAF follows the
// rider natively and DISP_FRAME draws its frame on it; the controls: TRC's results 0, EMS1 saying that nothing moves,
// mvr's two calls left out
if (take("the tracking frame of C-AF + TR (E143, E146, E147)")) {
  const { casesOf, trackUnits } = await import('../test/test_trackframe.mjs'), u = trackUnits();
  console.log(`the tracking frame, units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  const cases = ['E143', 'E146', 'E147'].flatMap((m) => casesOf(m).map((c) => [m, c]));
  const runs = cases.map(([m, c]) => [`${m} ${c}`, spawnPool(process.execPath, [new URL('../test/test_trackframe.mjs', import.meta.url).pathname, '--case', c], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^the tracking frame, /.test(l)) ?? `the tracking frame, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// playback's touch swipe and PLAY after a Pro Capture series (test_playswipe.mjs; docs/hle-gaps/4.8.md 4.8.51): the
// frame during a swipe is the scroll plane's and the view after it the right file's, the last files after the series;
// the controls: the slots' copies unknown to the display guard, MM's bank 0 unknown to the pipeline block, and the open
// request displaced while a picture is recorded
if (take("playback's swipe and PLAY after Pro Capture (E143, E146, E147)")) {
  const { casesOf } = await import('../test/test_playswipe.mjs');
  const cases = ['E143', 'E146', 'E147'].flatMap((m) => casesOf(m).map((c) => [m, c]));
  const runs = cases.map(([m, c]) => [`${m} ${c}`, spawnPool(process.execPath, [new URL('../test/test_playswipe.mjs', import.meta.url).pathname, '--case', c], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^playback's swipe and Pro Capture, /.test(l)) ?? `playback's swipe and Pro Capture, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// silent Sequential (test_silentseq.mjs; docs/hle-gaps/4.6.md 4.6.29): one request for the series, a file a frame at
// TAKE_PROXY's events, TAKE_MAIN back in Idle, PLAY and a single picture after; Pro Capture (39) held past the shots it
// keeps, each picture its shot's own capture, then SH1; the control: no through frame shown
if (take("silent Sequential (E143, E146, E147)")) {
  const { casesOf } = await import('../test/test_silentseq.mjs');
  const cases = ['E143', 'E146', 'E147'].flatMap((m) => casesOf(m).map((c) => [m, c]));
  const runs = cases.map(([m, c]) => [`${m} ${c}`, spawnPool(process.execPath, [new URL('../test/test_silentseq.mjs', import.meta.url).pathname, '--case', c], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [c, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^silent Sequential, /.test(l)) ?? `silent Sequential, ${c}: FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${c}: ${l.trim()}`)); bad += 1; }
  }
}
// H-SERVSTART over 8 full shots under control camapp 3 (test_servmain.mjs; E143's default, E146 and E147 with camapp
// 3): SERV_MAIN takes the AF module's four events of each shot, so the fifth and later shots record; its control (the
// mutant no-servstart) stops at the send to the full queue 253: the fifth S1's, the fourth shot's last on E143's native
// TAKE route (its start posts one event there first)
if (take("H-SERVSTART over 8 shots (E143, queue 253)")) {
  const runs = ['E143', 'E146', 'E147'].flatMap((m) => [[], ['--control']].map((arg) => [m, arg, spawnPool(process.execPath, [new URL('../test/test_servmain.mjs', import.meta.url).pathname, '--session', ...arg], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  for (const [m, arg, run] of runs) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^H-SERVSTART over/.test(l)) ?? `H-SERVSTART over 8 shots (${m}${arg.length ? ', control' : ''}): FAILED`);
    if (r.status !== 0) { lines.filter((l) => l.startsWith('   ') || !/^H-SERVSTART over/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// S-RAWFRAME's control (test_shotalloc.mjs --dram 384): the fill runs in the runs above with the E143 family's 512 MiB
// of DRAM (src/fw/facts.mjs mmDramSize); with the 384 MiB before, MM's Bayer block lies past the lab's DRAM and
// S-RAWFRAME is not in use, giving that reason
if (take("H-SHOTALLOC over 2 pictures (E143, 384 MiB)")) {
  const rRun = spawnPool(process.execPath, [new URL('../test/test_shotalloc.mjs', import.meta.url).pathname, '--session', '--dram', '384', '--shots', '2'], { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(lines.find((l) => /^H-SHOTALLOC over/.test(l)) ?? 'H-SHOTALLOC over 2 pictures (E143, 384 MiB): FAILED');
  if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `E143 384 MiB: ${l.trim()}`)); bad += 1; }
}
// H-RECWB's opt-out (test_shotalloc.mjs --no-wb, OM_EMU_REC_WB=off; H-RECWB with S-RAWTHUMB is the default since
// 2026-12-14, docs/hle-gaps/4.3.md 4.3.57, pinned by the 20-picture runs above): none of the three in use, no
// white-balance record and the image library's parameter set skipped, over 3 pictures on E143, E146 and E147
if (take("H-SHOTALLOC over 3 pictures (E143, H-RECWB off)")) {
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_shotalloc.mjs', import.meta.url).pathname, '--session', '--no-wb', '--shots', '3'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^H-SHOTALLOC over/.test(l)) ?? `H-SHOTALLOC over 3 pictures (${m}, H-RECWB off): FAILED`);
    if (r.status !== 0) { childLines(r).forEach((l) => console.log('  ', `${m} H-RECWB off: ${l.trim()}`)); bad += 1; }
  }
}
// H-TAKEFILLS (test_takefills.mjs): TAKE's own fills of the shot natively against S-EXIFPRM's copies, the record
// compared byte for byte, on E143, E146 and E147, each in a process of its own (takepic, the lens fill and the third
// fill with S-AFMKNT among them, and StlRdy1's strobe request after H-STBPROP, Sv filled); on E143 also S-AFMKNT's
// control, takepic's stop without it
if (take("H-TAKEFILLS (E143)")) {
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_takefills.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^H-TAKEFILLS \(/.test(l)) ?? `H-TAKEFILLS (${m}): FAILED`);
    if (r.status !== 0) { lines.filter((l) => l.startsWith('   ') || !/^H-TAKEFILLS \(/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// the EXIF FNumber and ISO from their sources on TAKE's native route (test_exifsrc.mjs; docs/hle-gaps/4.3.md 4.3.48):
// the default session's TAKE_MAIN lens fill and strobe request natively, H-STBPROP at the play bring-up, the files'
// ISO the record's Sv and FNumber the plan's Av at two scenes, and without the lens fill the template's 0/10; and each
// file's ExifImageWidth / Height and IFD1 thumbnail as Jpeg_Result's tail writes them from S-JPEGENC's results, with
// the records changed at the tail as their control (4.3.58); on E143, E146 and E147, each in a process of its own
if (take("EXIF FNumber and ISO")) {
  const runs = ['E143', 'E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_exifsrc.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  for (const [m, run] of runs) {
    const r = await run;
    const lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(lines.find((l) => /^EXIF FNumber and ISO from their sources \(/.test(l)) ?? `EXIF FNumber and ISO from their sources (${m}): FAILED`);
    if (r.status !== 0) { lines.filter((l) => l.startsWith('   ') || !/^EXIF FNumber and ISO/.test(l)).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); bad += 1; }
  }
}
// the lens at a capture (test_lenssnap.mjs): FocalLength in the files of the native lens, of S-LENS and of the default
// lens, against pictures without the driver's snapshot; E143, E146 and E147, each in a process of its own
if (take("the lens at a capture")) {
  const { lenssnapUnits } = await import('../test/test_lenssnap.mjs');
  const runs = ['E143', 'E146', 'E147', 'E118'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_lenssnap.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = lenssnapUnits(), done = [];
  for (const [m, run] of runs) done.push([m, await run]);
  const failed = done.filter(([, r]) => r.status !== 0);
  console.log(`the lens at a capture: units ${u.checks - u.bad.length}/${u.checks}; ${done.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...u.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + failed.length;
}
// the still's stage builders on stock firmware (test_stages.mjs, A-STAGEJOB): the units, then each builder called
// standalone on a job the test writes, its outputs and read set against the pins, on E122, E143 and E147, each in a
// process of its own; no downstream checkout
if (take("the still's stage builders")) {
  const { stagesUnits } = await import('../test/test_stages.mjs');
  const runs = ['E122', 'E143', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_stages.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const su = stagesUnits(), lines = [];
  let failed = 0;
  for (const [m, run] of runs) {
    const r = await run;
    if (r.status !== 0) { failed++; lines.push(...childLines(r).map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`the still's stage builders: units ${su.checks - su.bad.length}/${su.checks}; E122, E143, E147 ${failed ? 'FAILED' : 'ok'}`);
  [...su.bad, ...lines].forEach((x) => console.log('  ', x));
  bad += su.bad.length + failed;
}
// the caduceus-om3 releases (test_caduceus.mjs): the pins' units; with OM_CADUCEUS naming a caduceus-om3 checkout, each
// release folder's files against its pins and its flow on E147 in processes of their own, under the strict mode with
// its findings against test/fixtures/caduceus-strict.json (the folders without a flow pin too); not run without it, and a
// pinned release the checkout has not is named as not run
const caduceusPart = async (part) => {
  let cu = null, rc = 0, lines = ['NOT RUN'];
  if (part[0] === 1) cu = (await import('../test/test_caduceus.mjs')).caduceusUnits();
  if (process.env.OM_CADUCEUS) {
    const r = await spawnPool(process.execPath, [new URL('../test/test_caduceus.mjs', import.meta.url).pathname, '--session', '--strict', '--part', part.join('/')], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
    rc = r.status;
    lines = (r.stdout + r.stderr).trim().split('\n').map((l) => l.replace(/^caduceus-om3 releases: /, ''));
  }
  console.log(`caduceus-om3 releases, ${part.join(' of ')}: ${cu ? `pin units ${cu.checks - cu.bad.length}/${cu.checks}; ` : ''}E147 ${lines[0]}${rc === 0 ? '' : ' FAILED'}`);
  [...cu?.bad ?? [], ...lines.slice(1).filter((l) => !isNotRun(l)).map((l) => l.trim())].forEach((x) => console.log('  ', x));
  if (!process.env.OM_CADUCEUS) notRun(`the releases, ${part.join(' of ')}`, NO_CADUCEUS);
  bad += (cu?.bad.length ?? 0) + (rc === 0 ? 0 : 1);
};
if (take("caduceus-om3 releases, 1 of 8")) {
  await caduceusPart([1, 8]);
}
if (take("caduceus-om3 releases, 2 of 8")) {
  await caduceusPart([2, 8]);
}
if (take("caduceus-om3 releases, 3 of 8")) {
  await caduceusPart([3, 8]);
}
if (take("caduceus-om3 releases, 4 of 8")) {
  await caduceusPart([4, 8]);
}
if (take("caduceus-om3 releases, 5 of 8")) {
  await caduceusPart([5, 8]);
}
if (take("caduceus-om3 releases, 6 of 8")) {
  await caduceusPart([6, 8]);
}
if (take("caduceus-om3 releases, 7 of 8")) {
  await caduceusPart([7, 8]);
}
if (take("caduceus-om3 releases, 8 of 8")) {
  await caduceusPart([8, 8]);
}
// the field-failure corpus (test_fieldfail.mjs): patched builds that failed on a camera and their fixed builds, the
// bad one caught and the fixed one passing the same scenario, each build in a process of its own on its case's body;
// the self-control (a synthetic hook to an unmapped address on E143) always runs, a third-party build missing under
// $OM_THIRDPARTY is a skip, named as not run, a case whose capability does not exist yet an xfail
if (take("field-failure corpus")) {
  const { fieldfailUnits, fieldfailTableUnits } = await import('../test/test_fieldfail.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_fieldfail.mjs', import.meta.url).pathname, '--session']);
  const fu = fieldfailUnits(), ft = await fieldfailTableUnits();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(`field-failure corpus: units ${fu.checks - fu.bad.length}/${fu.checks}, table ${ft.checks - ft.bad.length}/${ft.checks}; ${(lines[0] ?? '').replace(/^field-failure corpus: /, '')}${r.status === 0 ? '' : ' FAILED'}`);
  [...fu.bad, ...ft.bad, ...lines.slice(1).filter((l) => !isNotRun(l)).map((l) => l.trim())].forEach((x) => console.log('  ', x));
  bad += fu.bad.length + ft.bad.length + (r.status === 0 ? 0 : 1);
}
// the firmware's own reset request named (test_verdicts.mjs, src/lab/verdicts.mjs): units, then in a process per body
// on E143, E144 and E118 the stock flow (none), the watchdog's set called with 0, 10 and 1, and its callers that give 1
if (take("the firmware's reset request")) {
  const { verdictUnits } = await import('../test/test_verdicts.mjs');
  const u = await verdictUnits();
  const runs = ['E143', 'E144', 'E118'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_verdicts.mjs', import.meta.url).pathname, 'reset'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  console.log(`the firmware's reset request: units ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  for (const [m, run] of runs) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`the firmware's reset request (${m}): ${lines[0].replace(/^verdicts /, '')}${r.status === 0 ? '' : ' FAILED'}`);
    lines.slice(1).forEach((x) => console.log('  ', x.trim()));
    bad += r.status === 0 ? 0 : 1;
  }
}
// a session that starts the camera again on that request, and after the firmware's own power-off with a restart
// (test_verdicts.mjs restart, host/session.mjs onReset)
if (take("a session's restart when the firmware asks for one")) {
  for (const [m, run] of ['E143', 'E144', 'E148'].map((x) => [x, spawnPool(process.execPath, [new URL('../test/test_verdicts.mjs', import.meta.url).pathname, 'restart'], { env: { ...process.env, OM_EMU_MODEL: x } })])) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`a session's restart when the firmware asks for one (${m}): ${lines[0].replace(/^verdicts /, '')}${r.status === 0 ? '' : ' FAILED'}`);
    lines.slice(1).forEach((x) => console.log('  ', x.trim()));
    bad += r.status === 0 ? 0 : 1;
  }
}
// --cpu-faults report (test_verdicts.mjs nmi, src/lab/nmi.mjs): an injected misaligned load, unmapped load and unknown
// opcode each end with the firmware's own NMI report, in a process per body: E143, E146, E147, the compact map's E144
// and E118, whose reporter names no class (every other ported body by OM_EMU_MODEL, by hand)
if (take("the firmware's NMI report")) {
  for (const [m, run] of ['E143', 'E146', 'E147', 'E144', 'E118'].map((x) => [x, spawnPool(process.execPath, [new URL('../test/test_verdicts.mjs', import.meta.url).pathname, 'nmi'], { env: { ...process.env, OM_EMU_MODEL: x } })])) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`the firmware's NMI report (${m}): ${lines[0].replace(/^verdicts /, '')}${r.status === 0 ? '' : ' FAILED'}`);
    if (r.status !== 0) lines.slice(1).forEach((x) => console.log('  ', x.trim()));
    bad += r.status === 0 ? 0 : 1;
  }
}
// the same two ends on cores 1 to 3 (test_verdicts.mjs core): a reset request and three traps on each native second core,
// in a process per body that has them
if (take("a reset request or a trap on cores 1 to 3")) {
  for (const [m, run] of ['E143', 'E146', 'E147'].map((x) => [x, spawnPool(process.execPath, [new URL('../test/test_verdicts.mjs', import.meta.url).pathname, 'core'], { env: { ...process.env, OM_EMU_MODEL: x } })])) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`a reset request or a trap on cores 1 to 3 (${m}): ${lines[0].replace(/^verdicts /, '')}${r.status === 0 ? '' : ' FAILED'}`);
    if (r.status !== 0) lines.slice(1).forEach((x) => console.log('  ', x.trim()));
    bad += r.status === 0 ? 0 : 1;
  }
}
// the camera application blocked for good (test_verdicts.mjs blocked, src/lab/appwait.mjs): the watch's units, then a
// session per body on E143, E140 and E144 with an answer withheld, named and failed, and the same steps without that
if (take("the camera application blocked")) {
  const { waitUnits } = await import('../test/test_verdicts.mjs');
  const u = await waitUnits();
  console.log(`the camera application blocked: units ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  bad += u.bad.length;
  for (const [m, run] of ['E143', 'E140', 'E144'].map((x) => [x, spawnPool(process.execPath, [new URL('../test/test_verdicts.mjs', import.meta.url).pathname, 'blocked'], { env: { ...process.env, OM_EMU_MODEL: x } })])) {
    const r = await run, lines = (r.stdout + r.stderr).trim().split('\n');
    console.log(`the camera application blocked (${m}): ${lines[0].replace(/^verdicts /, '')}${r.status === 0 ? '' : ' FAILED'}`);
    if (r.status !== 0) lines.slice(1).forEach((x) => console.log('  ', x.trim()));
    bad += r.status === 0 ? 0 : 1;
  }
}
// the E-P7 and E-M1 III cases' shape and their pins against the files present (test_fieldfail_cases.mjs, firmware-free)
if (take("field-failure cases, E-P7 and E-M1 III")) {
  const r = await spawnPool(process.execPath, [new URL('../test/test_fieldfail_cases.mjs', import.meta.url).pathname]);
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(`field-failure cases, E-P7 and E-M1 III: ${(lines.at(-1) ?? '').replace(/^test_fieldfail_cases: /, '')}${r.status === 0 ? '' : ' FAILED'}`);
  if (r.status !== 0) lines.slice(0, -1).forEach((x) => console.log('  ', x.trim()));
  bad += r.status === 0 ? 0 : 1;
}
// the body's Fn-type buttons reach the camera application's button mapping (ISO, +/-, Drive, AF/metering, AF-ON, |o|, front)
if (take("Fn-type buttons in play")) {
  const { fnKeySessions } = await import('../test/test_fnkeys.mjs');
  const fk = await fnKeySessions();
  console.log(`Fn-type buttons in play: ${fk.checks - fk.bad.length}/${fk.checks}`);
  fk.bad.forEach((x) => console.log('  ', x));
  bad += fk.bad.length;
}
// three stops of a menu that were the lab's: E148's second popup (the event's place at GESetEvent), the Lens Info
// button's screens (the finder-style call's return address reached by a branch), and the settings saved at once with
// no kept state (Reset Wi-Fi Settings, E148's Pixel Mapping); E143 here, the others each in a process of its own
// (test_menustops.mjs, docs/hle-gaps/4.4.md 4.4.17)
if (take("menu stops of the lab")) {
  const { menuStops, STOP_BODIES } = await import('../test/test_menustops.mjs');
  const othersRun = Promise.all(STOP_BODIES.map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_menustops.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const ms = await menuStops(), others = await othersRun, failed = others.filter(([, rc]) => rc !== 0);
  console.log(`menu stops of the lab: E143 ${ms.checks - ms.bad.length}/${ms.checks}, ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...ms.bad, ...failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += ms.bad.length + failed.length;
}
// the menu's wireless rows without a radio: Start Pairing ends by the application's own failure path (S-WIFIMNGR), Device
// Connection's setup shows its page with the QR code until MENU, and with the mutant no-wifimngr both stay in the
// black-screen state; E143 here, the others each in a process of its own (test_wifistuck.mjs, docs/hle-gaps/4.10.md
// 4.10.7, 4.10.17; E137 to E142, E144, E145 and E148 under S-TRAACK, 4.10.12, where the lab draws the page, S-QRPAGE)
if (take("wireless rows without a radio")) {
  const { wifiUnits, qrUnits, wifiStuck, WIFI_BODIES } = await import('../test/test_wifistuck.mjs');
  const othersRun = Promise.all(WIFI_BODIES.map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_wifistuck.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const wu = await wifiUnits(), qu = await qrUnits();
  console.log(`wireless rows without a radio, the stand-in's answers: ${wu.checks - wu.bad.length}/${wu.checks}; the QR code's page: ${qu.checks - qu.bad.length}/${qu.checks}`);
  [...wu.bad, ...qu.bad].forEach((x) => console.log('  ', x));
  bad += wu.bad.length + qu.bad.length;
  const ws = await wifiStuck(), others = await othersRun, failed = others.filter(([, rc]) => rc !== 0);
  console.log(`wireless rows without a radio: E143 ${ws.checks - ws.bad.length}/${ws.checks}, ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...ws.bad, ...failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += ws.bad.length + failed.length;
}
// the wireless manager natively on CPU 1 with the lab's node 4 in the A53's place (--wifi native): Start Pairing from
// the manager's own ready byte to the A53's stop, twice, the power lever's off in it, the start's 10 s timer without the
// A53's word, Device Connection's page with the network's name and QR code (S-A53AP) and its control; E143 here, the
// others each in a process of its own (test_wifimgr.mjs, docs/hle-gaps/4.10.md 4.10.15, 4.10.18)
if (take("the wireless manager on CPU 1")) {
  const { wifiManagerNative, WIFIMGR_BODIES } = await import('../test/test_wifimgr.mjs');
  const othersRun = Promise.all(WIFIMGR_BODIES.map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_wifimgr.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const wn = await wifiManagerNative(), others = await othersRun, failed = others.filter(([, rc]) => rc !== 0);
  console.log(`the wireless manager on CPU 1: E143 ${wn.checks - wn.bad.length}/${wn.checks}, ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...wn.bad, ...failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += wn.bad.length + failed.length;
}
// a station of the lab's on that access point (S-WIFIPEER): its requests in playback and in shooting, the live view's
// stream, the shots, against the card and the application's events, with the controls; the units are test-pure's; E143
// here, the others each in a process of its own (test_wifipeer.mjs, docs/hle-gaps/4.10.md 4.10.20)
if (take("a station on the camera's Wi-Fi")) {
  const { wifiPeer, WIFIPEER_BODIES } = await import('../test/test_wifipeer.mjs');
  const othersRun = Promise.all(WIFIPEER_BODIES.map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_wifipeer.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const wp = await wifiPeer(), others = await othersRun, failed = others.filter(([, rc]) => rc !== 0);
  console.log(`a station on the camera's Wi-Fi: E143 ${wp.checks - wp.bad.length}/${wp.checks}, ${others.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines.at(-1).split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...wp.bad, ...failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += wp.bad.length + failed.length;
}
// a wireless shutter release and a phone of the lab's on the camera's Bluetooth (S-BLEPEER, --ble): the pairing, the
// button's pictures and film, the bond over a restart, the phone's positions and its wish for the access point, the
// camera asleep and woken by the remote, with the controls; the units are test-pure's; E143 here, the others each in a
// process of its own (test_blepeer.mjs, docs/hle-gaps/4.10.md 4.10.21)
if (take("a remote and a phone on the camera's Bluetooth")) {
  const { blePeer, BLEPEER_BODIES } = await import('../test/test_blepeer.mjs');
  const othersRun = Promise.all(BLEPEER_BODIES.map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_blepeer.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  const bp = await blePeer(), others = await othersRun, failed = others.filter(([, rc]) => rc !== 0);
  console.log(`a remote and a phone on the camera's Bluetooth: E143 ${bp.checks - bp.bad.length}/${bp.checks}, ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...bp.bad, ...failed.flatMap(([m, , lines]) => lines.map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += bp.bad.length + failed.length;
}
// a dial turn at P: the sub dial changes MODE_EXPREV and the shown compensation, the main dial shifts the program, and
// with +/- held the main dial changes MODE_EXPREV; with S-LENS unlocked LLPSW refuses the turn (test_dialcomp.mjs, 4.7.28). The
// sign from UI_IN's count to the dial step, the factory dial test's names (main the rear dial, sub the front) and the
// dials at A, S and M (4.7.34); each detent a turn of the dial's encoder channel, IRQ 318's handler and the encoder
// reader natively (H-ENCINIT, A-ENC-1: the block's model in test_encoder.mjs), H-DIALSTEP's writer the control (4.7.41); the dials in playback, and the dial controls' slots
// and the sendEvent indices of GET /api/controls on E143, E134, E137 and E145 (4.7.42)
if (take("dial turn and exposure compensation")) {
  const { dialCompSessions, dialSignModes, dialPlaySession, dialControls, DIAL_ENCODER_BODIES } = await import('../test/test_dialcomp.mjs');
  const { encoderUnits } = await import('../test/test_encoder.mjs');
  const runs = DIAL_ENCODER_BODIES.map((m) => spawnPool(process.execPath, [new URL('../test/test_dialcomp.mjs', import.meta.url).pathname, '--body'], { env: { ...process.env, OM_EMU_MODEL: m } }));
  const othersRun = Promise.all(['E134', 'E137', 'E145'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_dialcomp.mjs', import.meta.url).pathname, '--controls'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, childLines(r)];
  }).concat(['E118', 'E120', 'E122', 'E125', 'E129', 'E130', 'E132', 'E133', 'E139', 'E140', 'E142', 'E144', 'E146', 'E147', 'E148'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_dialcomp.mjs', import.meta.url).pathname, '--indices'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, childLines(r)];
  })));
  const eu = encoderUnits(), dc = await dialCompSessions(), ds = await dialSignModes(), dp = await dialPlaySession(), dk = await dialControls();
  const rs = await Promise.all(runs), failed = DIAL_ENCODER_BODIES.filter((m, i) => rs[i].status !== 0);
  const others = await othersRun;
  console.log(`dial turn and exposure compensation: encoder units ${eu.checks - eu.bad.length}/${eu.checks}; ${dc.checks - dc.bad.length}/${dc.checks}; the sign and the dials at A, S and M: ${ds.checks - ds.bad.length}/${ds.checks}; ` +
    `the dials in playback: ${dp.checks - dp.bad.length}/${dp.checks}; the dial controls: ${dk.checks - dk.bad.length}/${dk.checks}, ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}; ` +
    `the encoder path on ${DIAL_ENCODER_BODIES.length - failed.length}/${DIAL_ENCODER_BODIES.length} other bodies${failed.length ? ' FAILED' : ''}`);
  [...eu.bad, ...dc.bad, ...ds.bad, ...dp.bad, ...dk.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  DIAL_ENCODER_BODIES.forEach((m, i) => { if (rs[i].status !== 0) (rs[i].stdout + rs[i].stderr).trim().split('\n').filter(Boolean).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); });
  bad += eu.bad.length + dc.bad.length + ds.bad.length + dp.bad.length + dk.bad.length + failed.length + others.filter(([, rc]) => rc !== 0).length;
}
// the dials in the menu (group 170), at Movie, with the Fn lever's second set (MODE_DIAL_*_CHANGE_*) and grip 2's dials on
// E143, E146 and E147, each detent through IRQ 318 (test_dialcomp.mjs dialFunctions, 4.7.50)
if (take("dials in the menu, at movie and on the grip")) {
  const { DIAL_FUNCTION_BODIES } = await import('../test/test_dialcomp.mjs');
  const bodies = ['E143', ...DIAL_FUNCTION_BODIES];
  const rs = await Promise.all(bodies.map((m) => spawnPool(process.execPath, [new URL('../test/test_dialcomp.mjs', import.meta.url).pathname, '--functions'], { env: { ...process.env, OM_EMU_MODEL: m } })));
  const failed = bodies.filter((m, i) => rs[i].status !== 0);
  console.log(`dials in the menu, at movie and on the grip: ${bodies.length - failed.length}/${bodies.length} bodies${failed.length ? ' FAILED' : ''}`);
  bodies.forEach((m, i) => { if (rs[i].status !== 0) (rs[i].stdout + rs[i].stderr).trim().split('\n').filter(Boolean).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); });
  bad += failed.length;
}
// the idle key image releases every type-2 entry of each body's UI_IN tables; the picture-function rows (test_keyidle.mjs)
if (take("idle key image")) {
  const { keyIdleTests } = await import('../test/test_keyidle.mjs');
  const ki = await keyIdleTests();
  console.log(`idle key image: ${ki.bodies.length} bodies, ${ki.bad.length ? 'FAILED' : 'ok'}`);
  ki.bad.forEach((x) => console.log('  ', x));
  bad += ki.bad.length;
}
// the other bodies' unnamed keys as controls (test_bodykeys.mjs, docs/hle-gaps/4.7.md 4.7.29): refused on E143 with
// their reasons; on each body of BODYKEY_BODIES in a process of its own, ael's and BODY_KEYS' pinned rows post their
// press and release codes under the build's EV names through UI_IN's own forward
if (take("unnamed body keys")) {
  const { bodyKeySession, BODYKEY_BODIES } = await import('../test/test_bodykeys.mjs');
  const runs = BODYKEY_BODIES.map((m) => spawnPool(process.execPath, [new URL('../test/test_bodykeys.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } }));
  const bk = await bodyKeySession();
  const rs = await Promise.all(runs);
  const failed = BODYKEY_BODIES.filter((m, i) => rs[i].status !== 0);
  console.log(`unnamed body keys: E143 ${bk.checks - bk.bad.length}/${bk.checks}; ${BODYKEY_BODIES.length - failed.length}/${BODYKEY_BODIES.length} bodies${failed.length ? ' FAILED' : ''}`);
  bk.bad.forEach((x) => console.log('  ', x));
  BODYKEY_BODIES.forEach((m, i) => { if (rs[i].status !== 0) (rs[i].stdout + rs[i].stderr).trim().split('\n').filter(Boolean).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); });
  bad += bk.bad.length + failed.length;
}
// E134's and E139's multi-selectors (H-JSINIT, S-SCPUDEV's 0xa1; test_joystick.mjs, docs/hle-gaps/4.7.md 4.7.49): the
// rule and the sub-CPU's image, the AF target moved as by the arrows; E143's units here, each body in its own process
if (take("the sub-CPU's multi-selectors")) {
  const { joystickUnits, JS_BODIES } = await import('../test/test_joystick.mjs');
  const runs = JS_BODIES.map((m) => spawnPool(process.execPath, [new URL('../test/test_joystick.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } }));
  const ju = await joystickUnits(), rs = await Promise.all(runs);
  console.log(`the sub-CPU's multi-selectors: E143 units ${ju.checks - ju.bad.length}/${ju.checks}; ${JS_BODIES.map((m, i) => `${m} ${rs[i].status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  ju.bad.forEach((x) => console.log('  ', x));
  JS_BODIES.forEach((m, i) => { if (rs[i].status !== 0) (rs[i].stdout + rs[i].stderr).trim().split('\n').filter(Boolean).forEach((l) => console.log('  ', `${m}: ${l.trim()}`)); });
  bad += ju.bad.length + rs.filter((r) => r.status !== 0).length;
}
// UI_IN's module init natively (H-UIININIT, S-WAKEFACTOR; test_uiininit.mjs): its calls from its bytes, the key
// table at the power button's factor; a start and MENU, down, OK, MENU the same as with S-BOOTKEY's path; the default
// start with no cable. E143 here, E146 and E147 each in a process of its own (docs/hle-gaps/4.7.md 4.7.23)
if (take("UI_IN's module init")) {
  const { uiinInitUnits, uiinInitSession, producerGroupSession } = await import('../test/test_uiininit.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_uiininit.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const uu = await uiinInitUnits(), us = await uiinInitSession(), up = await producerGroupSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`UI_IN's module init: units ${uu.checks - uu.bad.length}/${uu.checks}; in play ${us.checks - us.bad.length}/${us.checks}; the producer's group ${up.checks - up.bad.length}/${up.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...uu.bad, ...us.bad, ...up.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += uu.bad.length + us.bad.length + up.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// UI_IN's start stage's A/D call and its polls natively (H-UIINSTART; test_uiinstart.mjs): the stage's calls from its
// bytes; the A/D groups' old states the lab's images after it; a mode dial turn (on E147 also a key of its A/D ladder
// and the creative dial) through the firmware's poll, against no-uiinstart and against the converter frozen. E143
// here, E146 and E147 each in a process of its own (docs/hle-gaps/4.7.md 4.7.30)
if (take("UI_IN's start stage")) {
  const { uiinStartUnits, uiinStartSession } = await import('../test/test_uiinstart.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_uiinstart.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const su = await uiinStartUnits(), ss = await uiinStartSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`UI_IN's start stage: units ${su.checks - su.bad.length}/${su.checks}; in play ${ss.checks - ss.bad.length}/${ss.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...su.bad, ...ss.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + ss.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The monitor's normal position at the start (A-MONPINS-2, H-LVSTATE; test_monitorpos.mjs, flatpanda/om-emu issue
// 14): the idle image's three monitor switches and E143's firmware facts; the start's monitor word 0, MODE_LV_STATE 1,
// the TFT's output and the AF target's left, against the selfie start and the default MODE_LV_STATE; the multi-selector
// wired by UI_IN's code entry's branches (E143, E146) and not on E147, whose entry answers 1 to 0x1234; the store's
// reset and what it writes for MODE_RECVIEW, MODE_LV_STATE and the selfie settings (4.7.35); the |o| button's presses
// toggling MODE_LV_STATE natively, live view <-> Super Control Panel, with H-LVSTATE and without, none at the selfie
// start (4.7.37); the mode dial at the normal start keeping MODE_LV_STATE and LV to the EVF and back passing, against
// H-LVSTATE's raw write (4.7.47); the TFT's SCP (from C1 and from |o|) through LV to the EVF and back, its gesture
// mask 0x1f1 the SCP's (4.7.48). E143 here, E146 and E147 each in a process of its own (docs/hle-gaps/4.7.md 4.7.24, 4.7.33)
if (take("the monitor's normal position")) {
  const { monitorPosUnits, monitorPosSession, monitorPosReset, monitorPosLvKey, monitorPosModeDial, monitorPosScpSwitch } = await import('../test/test_monitorpos.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_monitorpos.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const mu = await monitorPosUnits(), ms = await monitorPosSession(), mr = await monitorPosReset(), ml = await monitorPosLvKey(), md = await monitorPosModeDial(), mc = await monitorPosScpSwitch();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the monitor's normal position: units ${mu.checks - mu.bad.length}/${mu.checks}; in play ${ms.checks - ms.bad.length}/${ms.checks}; the reset ${mr.checks - mr.bad.length}/${mr.checks}; the |o| button ${ml.checks - ml.bad.length}/${ml.checks}; the mode dial ${md.checks - md.bad.length}/${md.checks}; the SCP's switches ${mc.checks - mc.bad.length}/${mc.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...mu.bad, ...ms.bad, ...mr.bad, ...ml.bad, ...md.bad, ...mc.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + ms.bad.length + mr.bad.length + ml.bad.length + md.bad.length + mc.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The menu's Reset item (test_menureset.mjs): the chain from the menu's reset to the two list resets, their lists,
// defaults and, on E143, the rules of MODE_LV_STATE and MODE_SELF_SHOT_ONOFF; in a session the menu walked to each form,
// No as the control, the basic form keeping MODE_RECVIEW, MODE_LV_STATE, MODE_SELF_SHOT_ONOFF and the custom banks, the
// full one restoring them, neither running the store's reset, the store saved by a later menu close and read back; the
// full form at C1. E143 here, E146 and E147 each in a process of its own (docs/hle-gaps/4.7.md 4.7.46, 4.7.54)
if (take("the menu's reset")) {
  const { menuResetUnits, menuResetSession, menuResetCustom } = await import('../test/test_menureset.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_menureset.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const ru = await menuResetUnits(), rs = await menuResetSession(), rc = await menuResetCustom();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the menu's reset: units ${ru.checks - ru.bad.length}/${ru.checks}; in play ${rs.checks - rs.bad.length}/${rs.checks}; at C1 ${rc.checks - rc.bad.length}/${rc.checks}; ${others.map(([m, st]) => `${m} ${st === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ru.bad, ...rs.bad, ...rc.bad, ...others.flatMap(([m, st, lines]) => (st === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ru.bad.length + rs.bad.length + rc.bad.length + others.filter(([, st]) => st !== 0).length + (ru.checks && rs.checks && rc.checks ? 0 : 1);
}
// The custom modes' banks (test_custommode.mjs): the rule for the bank read on every body; in sessions the dial's saves
// and recalls with Save Settings at Reset (the control: the change is lost) and Hold, a bank read by a token with the dial
// at P; on E143 what M, S, A and B keep, the menu's Recall, Assign, Reset and Save Settings by keys, and C1 over the
// lever's off. Each body in a process of its own (docs/hle-gaps/4.7.md 4.7.65)
if (take("the custom modes")) {
  const runs = await Promise.all(['E143', 'E146', 'E139', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_custommode.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the custom modes: ${runs.map(([m, st]) => `${m} ${st === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  for (const [m, st, lines] of runs) if (st !== 0) { bad += 1; lines.filter((l) => !/: (\d+)\/\1\b/.test(l)).forEach((l) => console.log(`   ${m}: ${l.trim()}`)); }
}
// The settings text (test_setbackup.mjs): the rule for the firmware's backup and restore, a changed camera's text restored
// in a blank one (the same setting lines again, over the lever's off too), a wrong line named by the camera, the
// refusals. Each body in a process of its own (docs/hle-gaps/4.7.md 4.7.67)
if (take("the settings text")) {
  const runs = await Promise.all(['E143', 'E146', 'E147', 'E134', 'E139', 'E144', 'E148'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_setbackup.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`the settings text: ${runs.map(([m, st]) => `${m} ${st === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  for (const [m, st, lines] of runs) if (st !== 0) { bad += 1; lines.filter((l) => !/: (\d+)\/\1\b/.test(l)).forEach((l) => console.log(`   ${m}: ${l.trim()}`)); }
}
// E147's multi-selector (test_multisel.mjs): the key log (E147's dispatcher site 0x500261d4) and the camera
// application's direction query compare 0x1234 on every body and ask UI_IN's state query, which branches on it on E143
// and E146 and not on E147 (0xffff in a session), and the adjustment key check's table names MltSlct on E143 and E146
// only. E143 here, E146 and E147 each in a process of its own (docs/hle-gaps/4.7.md 4.7.40)
if (take("E147's multi-selector")) {
  const { multiselUnits, multiselSession } = await import('../test/test_multisel.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_multisel.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const xu = await multiselUnits(), xs = await multiselSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`E147's multi-selector: units ${xu.checks - xu.bad.length}/${xu.checks}; in play ${xs.checks - xs.bad.length}/${xs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...xu.bad, ...xs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += xu.bad.length + xs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The monitor's normal position on the bodies beside E143, E146 and E147 (test_monitorbodies.mjs, docs/model-survey.md
// finding 180): on all 19 the positions getOutputDisplay refuses the EVF at, the start's switch states that follow,
// MODE_LV_STATE's id and the setting write's place; in sessions of six bodies the start's monitor word, |o|'s toggle,
// the eye sensor with getOutputDisplay's own answers (a tilted monitor lifted as the control), the menu on the monitor
// with the eye at the finder (4.9.13) and on E144 the AF
// target's left, against the selfie start. Each body in a process of its own
if (take("the monitor's position on the other bodies")) {
  const { BODIES } = await import('../test/test_monitorbodies.mjs');
  const inPlay = ['E118', 'E122', 'E133', 'E137', 'E140', 'E144'];
  const file = new URL('../test/test_monitorbodies.mjs', import.meta.url).pathname;
  const got = await Promise.all(Object.keys(BODIES).map(async (m) => [m, await spawnPool(process.execPath, inPlay.includes(m) ? [file] : [file, 'units'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const failed = got.filter(([, r]) => r.status !== 0);
  console.log(`the monitor's position on the other bodies: ${got.length - failed.length}/${got.length} bodies (${inPlay.join(', ')} in play too)`);
  for (const [m, r] of failed) childLines(r).forEach((l) => console.log(`   ${m}: ${l.trim()}`));
  bad += failed.length;
}
// The monitor's switches as inputs under control camapp 1 (test_monitorrotate.mjs, docs/model-survey.md finding 180):
// the output device's request id on all 19 bodies; in sessions of six rotate, lift and the monitor turned to the body on
// the shooting screen, in the menu and in playback with at most two output changes a step, against the storm without
// S-TAKEOVEREND and without the output's value; on the 11 bodies whose monitor turns to the body MENU, PLAY and the eye
// with it closed, under the body's own control camapp. Each body in a process of its own
if (take("the monitor's switches as inputs")) {
  const { REQUEST } = await import('../test/test_monitorrotate.mjs');
  const inPlay = ['E118', 'E122', 'E125', 'E140', 'E143', 'E144'];
  const closed = ['E134', 'E137', 'E139', 'E146', 'E147', 'E148'];                   // (and those in play)
  const file = new URL('../test/test_monitorrotate.mjs', import.meta.url).pathname;
  const got = await Promise.all(Object.keys(REQUEST).map(async (m) => [m, await spawnPool(process.execPath, [file, ...(inPlay.includes(m) ? [] : closed.includes(m) ? ['units', 'closed'] : ['units'])], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const failed = got.filter(([, r]) => r.status !== 0);
  console.log(`the monitor's switches as inputs: ${got.length - failed.length}/${got.length} bodies (${inPlay.join(', ')} in play too)`);
  for (const [m, r] of failed) childLines(r).forEach((l) => console.log(`   ${m}: ${l.trim()}`));
  bad += failed.length;
}
// S-OUTDISP at the monitor's normal position (test_outdisp.mjs): the eye sensor's switches with the firmware's own
// getOutputDisplay answers and S-OUTDISP unlisted, against the selfie start (S-OUTDISP answering; passed through, no
// change) and the EVF start (S-OUTDISP answering). E143 here, E146 and E147 each in a process of its own
// (docs/hle-gaps/4.7.md 4.7.32)
if (take("S-OUTDISP at the normal position")) {
  const { outdispSession } = await import('../test/test_outdisp.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_outdisp.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const od = await outdispSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`S-OUTDISP at the normal position: ${od.checks - od.bad.length}/${od.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...od.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += od.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// PREVIEW (test_preview.mjs; docs/hle-gaps/4.7.md 4.7.70): the button held stops the lens down to the plan's aperture
// and the live view's blur follows, against preview-ignored; AFL: AF-ON's AF focuses the scene, against no-aflfocus.
// E143 here, E146 and E147 each in a process of its own
if (take("PREVIEW: the lens stopped down")) {
  const { previewUnits, previewSession, aflSession } = await import('../test/test_preview.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_preview.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const pu = previewUnits(), pv = await previewSession(), pa = await aflSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`PREVIEW: units ${pu.checks - pu.bad.length}/${pu.checks}, E143 ${pv.checks - pv.bad.length}/${pv.checks}, AFL ${pa.checks - pa.bad.length}/${pa.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...pu.bad, ...pv.bad, ...pa.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += pu.bad.length + pv.bad.length + pa.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The eye sensor's driver from its pin (test_eyedrv.mjs; docs/hle-gaps/4.7.md 4.7.70): its init, the pin's interrupt to
// the eye word and the module event, the chip's check, an EVF start, against the eye-state setter (no-eyedriver).
// E143 here, E146 and the bodies whose driver polls its chip (4.7.72: E147, E144 and the seven others) each in a
// process of its own
if (take("the eye sensor's driver")) {
  const { eyeUnits, pollUnits, eyeSession, POLL_BODIES } = await import('../test/test_eyedrv.mjs');
  const runs = ['E146', ...Object.keys(POLL_BODIES)].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_eyedrv.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const eu = await eyeUnits(), po = await pollUnits(), ed = await eyeSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the eye sensor's driver: units ${eu.checks - eu.bad.length}/${eu.checks}, the polled chip ${po.checks - po.bad.length}/${po.checks}, E143 ${ed.checks - ed.bad.length}/${ed.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...eu.bad, ...po.bad, ...ed.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += eu.bad.length + po.bad.length + ed.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// The EVF's OSD after the eye sensor's switch under the application (test_evfosd.mjs): OSD1's DMA enable and the OSD
// planes' addresses steady over 40 frames across the double buffer's flips, the shooting information drawn on both
// sides and the EVF start's image; the check's control on item 56's flicker. E143 here, E146 and E147 each in a
// process of its own (docs/om1-shutter-spec.md section 7 item 56)
if (take("the EVF's OSD after the switch")) {
  const { evfOsdSession } = await import('../test/test_evfosd.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_evfosd.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const eo = await evfOsdSession();
  const others = await Promise.all(runs.map(async ([m, p]) => {
    const r = await p;
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  console.log(`the EVF's OSD after the switch: ${eo.checks - eo.bad.length}/${eo.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...eo.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += eo.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// UI_IN's GIO key pins (H-GIOKEYS, src/dev/gio.mjs; test_giokeys.mjs, E143 here, E146 and E147 in their own
// processes): the device's GIO groups on made-up pins; the touch INT's pin 110 in pin 108's group (A-TPINT); the
// board's pins against the driver's tables; the key init reads and arms them at the idle levels; a tap still accepted;
// OK through its pin decoded natively; group 1's key inputs through the pins with no S-KEYBITS push (AF-ON, S2; on
// E143 and E146 an expander bit through the working image), the control no-giopress keeping S-KEYBITS
if (take("UI_IN's GIO key pins")) {
  const { gioGroupUnits, gioTouchIntUnits, gioKeysUnits, gioKeysSession, gioPressSession } = await import('../test/test_giokeys.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_giokeys.mjs', import.meta.url).pathname, 'units'], { env: { ...process.env, OM_EMU_MODEL: m } }),
    spawnPool(process.execPath, [new URL('../test/test_giokeys.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } }),
    spawnPool(process.execPath, [new URL('../test/test_giokeys.mjs', import.meta.url).pathname, 'press'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const gg = await gioGroupUnits(), gt = await gioTouchIntUnits(), gu = await gioKeysUnits(), gs = await gioKeysSession(), gp = await gioPressSession();
  const others = await Promise.all(runs.map(async ([m, pu, ps, pp]) => {
    const rs = [await pu, await ps, await pp], rc = rs.some((r) => r.status !== 0) ? 1 : 0;
    return [m, rc, rs.flatMap((r) => (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0))];
  }));
  console.log(`UI_IN's GIO key pins: groups ${gg.checks - gg.bad.length}/${gg.checks}; touch INT ${gt.checks - gt.bad.length}/${gt.checks}; units ${gu.checks - gu.bad.length}/${gu.checks}; in play ${gs.checks - gs.bad.length}/${gs.checks}; presses ${gp.checks - gp.bad.length}/${gp.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...gg.bad, ...gt.bad, ...gu.bad, ...gs.bad, ...gp.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += gg.bad.length + gt.bad.length + gu.bad.length + gs.bad.length + gp.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the touch driver's reads of pins 48, 49 and 108 at the pins' own levels (docs/hle-gaps/4.7.md 4.7.52; test_giokeys.mjs
// touchpins, E143 here, E146 and E147 in their own processes), the control the mutant gpio-tp-ones (S-GPIO-TP)
if (take("the touch driver's pins")) {
  const { gioTouchPins } = await import('../test/test_giokeys.mjs');
  const runs = ['E146', 'E147'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_giokeys.mjs', import.meta.url).pathname, 'touchpins'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const tp = await gioTouchPins(), others = await Promise.all(runs.map(async ([m, p]) => [m, await p]));
  console.log(`the touch driver's pins: E143 ${tp.checks - tp.bad.length}/${tp.checks}; ${others.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  tp.bad.forEach((x) => console.log('  ', x));
  others.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += tp.bad.length + others.filter(([, r]) => r.status !== 0).length;
}
// the 12-40 on the mount (S-LENS, or natively with S-LENSMCU) and the camera's own exposure plan (S-EXPOSE)
if (take("lens and exposure plan (S-EXPOSE) in play")) {
  const { exposeSessions } = await import('../test/test_expose.mjs');
  // the plan while a setting is made, on each body in a process of its own (docs/hle-gaps/4.2.md 4.2.13)
  const setRuns = Promise.all(['E143', 'E146', 'E147', 'E144', 'E118'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_expose.mjs', import.meta.url).pathname, '--settings'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const ex = await exposeSessions(), set = await setRuns;
  console.log(`lens and exposure plan (S-EXPOSE) in play: ${ex.checks - ex.bad.length}/${ex.checks}; while a setting is made: ${set.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ex.bad, ...set.filter(([, r]) => r.status !== 0).map(([m, r]) => `${m}: ${(r.stdout + r.stderr).trim()}`)].forEach((x) => console.log('  ', x));
  bad += ex.bad.length + set.filter(([, r]) => r.status !== 0).length;
}
// S-EXPOSE's AE result by the firmware's own writer, on each body in a process of its own (docs/hle-gaps/4.3.md 4.3.88)
if (take("the AE result's writer")) {
  const runs = await Promise.all(['E143', 'E146', 'E147', 'E144', 'E118'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_expose.mjs', import.meta.url).pathname, '--result'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the AE result's writer: ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// S-AELOOP: the plan follows the light between inputs, holds under the AE lock and is replayed, each body in a process
// of its own (docs/hle-gaps/4.3.md 4.3.110)
if (take("the exposure between inputs (S-AELOOP)")) {
  const runs = await Promise.all(['E143', 'E146', 'E147', 'E144', 'E118'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_aeloop.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the exposure between inputs (S-AELOOP): ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// S-AESMOOTH: the exposure's way to a new one by the firmware's filter, in the live view and in a movie and its file, and the
// AEL key, each body in a process of its own (docs/hle-gaps/4.3.md 4.3.116)
if (take("the exposure on its way (S-AESMOOTH)")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_aesmooth.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the exposure on its way (S-AESMOOTH): ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// S-METER: the firmware's metering job on a scene, the mode chosen in the camera's menu (docs/hle-gaps/4.3.md 4.3.88)
if (take("the metering modes on a scene (S-METER)")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_expose.mjs', import.meta.url).pathname, '--meter'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the metering modes on a scene (S-METER): ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// S-METER by the older metering job (docs/model-survey.md 201), a body or two of each of its forms, each in a process of
// its own: B (E144, E142), C (E137), D (E130), E (E145, E129) and F (E118)
if (take("the older metering job on a scene (S-METER)")) {
  const runs = await Promise.all(['E144', 'E142', 'E137', 'E130', 'E145', 'E129', 'E118'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_expose.mjs', import.meta.url).pathname, '--meter-old'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the older metering job on a scene (S-METER): ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// ... its modes on a chart, the spot's place, S1's hold (A-AELOCKOLD) and a movie (docs/model-survey.md 222)
if (take("the older metering job: the spot's place, S1 and a movie (S-METER)")) {
  const runs = await Promise.all(['E144', 'E139', 'E130', 'E118', 'E145'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_meterold.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the older metering job: the spot's place, S1 and a movie (S-METER): ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// S-METER in a movie: the grid of the firmware's own row, 14 rows spread over the job's 18, with meter-stillgrid as the
// control (docs/hle-gaps/4.3.md 4.3.95)
if (take("the metering in a movie (S-METER)")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_expose.mjs', import.meta.url).pathname, '--movie'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the metering in a movie (S-METER): ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// S-METER's spot at the AF target: moved by its keys into a bright quarter, the link off, a place given by
// the user interface, with meter-centrespot as the control (docs/hle-gaps/4.3.md 4.3.95)
if (take("the spot at the AF target (S-METER)")) {
  const runs = await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath,
    [new URL('../test/test_expose.mjs', import.meta.url).pathname, '--spot'], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  console.log(`the spot at the AF target (S-METER): ${runs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  runs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`   ${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += runs.filter(([, r]) => r.status !== 0).length;
}
// S-EXPOSE's readers under camapp 1 and control camapp 3, and the EXP callback that would write the AE results run natively as far
// as it goes (test_expcb.mjs, --take probe with --cpu2 native: EXP_MOVIE's AE request stops before the callback);
// cam.c's inits and requests natively, step by step (camDriverSession); its second init against S-CAMFE, and its
// request 6 (the sensor's power-on) natively at TAKE's start (camFrontEndSession)
if (take("S-EXPOSE's readers in play")) {
  const { aeReadersSession, expCallbackSession, camDriverSession, camFrontEndSession } = await import('../test/test_expcb.mjs');
  const ar1 = await aeReadersSession('1'), ar3 = await aeReadersSession('3');
  const ar = { checks: ar1.checks + ar3.checks, bad: [...ar1.bad, ...ar3.bad] };
  const ec = await expCallbackSession();
  const cd = await camDriverSession();
  const cf = await camFrontEndSession();
  console.log(`S-EXPOSE's readers in play: ${ar.checks - ar.bad.length}/${ar.checks}; the EXP callback, rounds 1 and 2: ${ec.checks - ec.bad.length}/${ec.checks}; cam.c natively: ${cd.checks - cd.bad.length}/${cd.checks}; its second init against S-CAMFE: ${cf.checks - cf.bad.length}/${cf.checks}`);
  [...ar.bad, ...ec.bad, ...cd.bad, ...cf.bad].forEach((x) => console.log('  ', x));
  bad += ar.bad.length + ec.bad.length + cd.bad.length + cf.bad.length;
}
// S-CAMFE under the firmware: the sensor's power-on to its completion, S1 with its frames, the power-off
// (test_camfe.mjs camFeSsgSession; docs/hle-gaps/4.2.md 4.2.6, 4.2.27)
if (take("SSG1's command unit (S-CAMFE) in play")) {
  const { camFeSsgSession, camFeBodySession } = await import('../test/test_camfe.mjs');
  const r = await camFeSsgSession();
  console.log(`SSG1's command unit (S-CAMFE) in play: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
  const b = await camFeBodySession();
  console.log(`the camera front end (S-CAMFE) beside TAKE's native route: ${b.checks - b.bad.length}/${b.checks}`);
  b.bad.forEach((x) => console.log('  ', x));
  bad += b.bad.length;
  for (const m of ['E146', 'E147']) {
    const x = await spawnPool(process.execPath, [new URL('../test/test_camfe.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } });
    console.log((x.stdout + x.stderr).trim());
    bad += x.status === 0 ? 0 : 1;
  }
}
// the lens on the mount natively: the serial controller, the deferred-call triggers, S-LENSMCU, the driver's start:
// E143 here, the other ten bodies with one each in a process of its own (the model is fixed when the lab is imported)
if (take("the native lens")) {
  const { lensUnits, lensSession } = await import('../test/test_lens.mjs');
  const othersRun = Promise.all(['E118', 'E144', 'E146', 'E147', 'E148', 'E139', 'E134', 'E125', 'E137', 'E140', 'E142'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_lens.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const lu = lensUnits(), ls = await lensSession();
  const others = await othersRun;
  console.log(`the native lens: units ${lu.checks - lu.bad.length}/${lu.checks}; in play (E143) ${ls.checks - ls.bad.length}/${ls.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...lu.bad, ...ls.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += lu.bad.length + ls.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// play's WAIT:ms in slices (src/lab/play.mjs PlaySession wait, emu/FIDELITY-NOTES.md 1.5): the units, then Level
// Adjust's way back inside one WAIT:2000 and the control's at its end, and an input's settle in the same slices (the
// tilt, the card, the USB and HDMI plugs: PlaySession input_wait), on E143 here, E146 and E147 in their own processes
if (take("play's WAIT slices")) {
  const { waitSliceUnits, waitSliceSession, waitSliceInputs, waitSliceReplay } = await import('../test/test_waitslice.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_waitslice.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const wu = waitSliceUnits(), ws = await waitSliceSession(), wi = await waitSliceInputs(), wr = await waitSliceReplay();
  const others = await othersRun;
  console.log(`play's WAIT slices: units ${wu.checks - wu.bad.length}/${wu.checks}; in play (E143) ${ws.checks - ws.bad.length}/${ws.checks}, inputs' settles ${wi.checks - wi.bad.length}/${wi.checks}, a wall-paced session's --replay ${wr.checks - wr.bad.length}/${wr.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...wu.bad, ...ws.bad, ...wi.bad, ...wr.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += wu.bad.length + ws.bad.length + wi.bad.length + wr.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// a session's document replayed (test_replaydoc.mjs): a self-timer's picture before Restart and before the power lever,
// and the lever with the USB cable in, on E143 here; the pictures' files and the last frame on E118 and an old log's
// touches past the panel's edge on E144, each in its own process
if (take("a session's document replayed")) {
  const T = await import('../test/test_replaydoc.mjs');
  const othersRun = Promise.all([['E118', 'pictures'], ['E144', 'touch']].map(async ([m, name]) => [m, await spawnPool(process.execPath, [new URL('../test/test_replaydoc.mjs', import.meta.url).pathname, name], { env: { ...process.env, OM_EMU_MODEL: m } })]));
  const rs = [await T.controlReplay(), await T.leverReplay()], others = await othersRun;
  console.log(`a session's document replayed: E143 ${rs.map((r) => `${r.checks - r.bad.length}/${r.checks}`).join(', ')}; ${others.map(([m, o]) => `${m} ${o.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...rs.flatMap((r) => r.bad), ...others.flatMap(([, o]) => (o.status === 0 ? [] : (o.stdout + o.stderr).trim().split('\n')))].forEach((x) => console.log('  ', x));
  bad += rs.reduce((n, r) => n + r.bad.length, 0) + others.filter(([, o]) => o.status !== 0).length;
}
// the resource tables from the NAND (H-RESINIT, S-RESNAND): the NAND view, the extract and the sound area's builder,
// then the tables and the resource API's answers in play on E143 (the .BIN, the browser's extract, a lab-made sound
// area), and on E146, E147, E134, E139, E144 and E148 in their own processes
if (take("the resource tables' NAND")) {
  const { resnandUnits, resnandSession } = await import('../test/test_resnand.mjs');
  const othersRun = Promise.all(['E146', 'E147', 'E134', 'E139', 'E144', 'E148'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_resnand.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const ru = await resnandUnits(), rs = await resnandSession();
  const others = await othersRun;
  console.log(`the resource tables' NAND: units ${ru.checks - ru.bad.length}/${ru.checks}; in play (E143) ${rs.checks - rs.bad.length}/${rs.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...ru.bad, ...rs.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += ru.bad.length + rs.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// the NAND through its own driver (opt-in nand_ctl native: S-NANDCTL, H-NANDBBM; test_nandctl.mjs): the controller
// without firmware, then the resource loader's tables, its reads and the driver's writes on E143, and on E146 and E147
// in their own processes
if (take("the NAND controller")) {
  const { nandctlUnits, nandctlSession } = await import('../test/test_nandctl.mjs');
  const othersRun = Promise.all(['E146', 'E147'].map(async (m) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_nandctl.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [m, r.status, (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0)];
  }));
  const nu = nandctlUnits(), ns = await nandctlSession();
  const others = await othersRun;
  console.log(`the NAND controller: units ${nu.checks - nu.bad.length}/${nu.checks}; in play (E143) ${ns.checks - ns.bad.length}/${ns.checks}; ${others.map(([m, rc]) => `${m} ${rc === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...nu.bad, ...ns.bad, ...others.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += nu.bad.length + ns.bad.length + others.filter(([, rc]) => rc !== 0).length;
}
// PER_SIO's served IIC transfers and the TG-5's charger, without firmware (the TG-5s' sessions are bin/modelcheck.mjs's)
if (take("PER_SIO IIC and the TG-5's charger")) {
  const { busUnits, sioUnits } = await import('../test/test_sio.mjs');
  const su = sioUnits(), two = busUnits();
  console.log(`PER_SIO IIC and the TG-5's charger: units ${su.checks - su.bad.length}/${su.checks}; two devices on a controller ${two.checks - two.bad.length}/${two.checks}`);
  [...su.bad, ...two.bad].forEach((x) => console.log('  ', x));
  bad += su.bad.length + two.bad.length;
}
// the TG bodies' field sensors (test_tgsensors.mjs): the chips' units, and the pressure measured every 250 ms, the
// accelerometer's samples and the compass's bearing against the heading on E145, E129 and E132, each in a process of its
// own
if (take("the TG bodies' field sensors")) {
  const { sensorUnits } = await import('../test/test_tgsensors.mjs');
  const TG_BODIES = ['E145', 'E129', 'E132'], su = sensorUnits();
  const runs = await Promise.all(TG_BODIES.map((m) => spawnPool(process.execPath, [new URL('../test/test_tgsensors.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })));
  const failed = runs.map((r, i) => [TG_BODIES[i], r]).filter(([, r]) => r.status !== 0);
  console.log(`the TG bodies' field sensors: units ${su.checks - su.bad.length}/${su.checks}; ${TG_BODIES.join(', ')} ${failed.length ? 'FAILED' : 'ok'}`);
  su.bad.forEach((x) => console.log('  ', x));
  for (const [m, r] of failed) childLines(r).forEach((l) => console.log(`   ${m} exit ${r.status}: ${l.trim()}`));
  bad += su.bad.length + failed.length;
}
// PER_SIO's channel map set at the play bring-up (H-SIOMAP, test_siomap.mjs)
if (take("PER_SIO's channel map at the bring-up")) {
  const { sioMapSession } = await import('../test/test_siomap.mjs');
  const sm = await sioMapSession();
  console.log(`PER_SIO's channel map at the bring-up: ${sm.checks - sm.bad.length}/${sm.checks}`);
  sm.bad.forEach((x) => console.log('  ', x));
  bad += sm.bad.length;
}
// the memory map's rules at addRegion (src/core/mem.mjs), without firmware
if (take("the memory map's rules at addRegion")) {
  const { memUnits } = await import('../test/test_mem.mjs');
  const mu = await memUnits();
  console.log(`the memory map's rules at addRegion: units ${mu.checks - mu.bad.length}/${mu.checks}`);
  mu.bad.forEach((x) => console.log('  ', x));
  bad += mu.bad.length;
}
// what a firmware file is (src/fw/identify.mjs) and --main with a .BIN container (test_identify.mjs): the units, the
// .BINs and unpacked blocks at hand, then bin/session.mjs on E143 here and on E147 in a process of its own; a body
// without its .BIN is a counted skip
if (take("firmware identity")) {
  const { identifyUnits, identifyFiles, identifySession } = await import('../test/test_identify.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_identify.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const iu = await identifyUnits(), fi = await identifyFiles(), is = await identifySession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`firmware identity: units ${iu.checks - iu.bad.length}/${iu.checks}; the files at hand ${fi.checks - fi.bad.length}/${fi.checks}${fi.skipped.length ? `, ${fi.skipped.length} SKIPPED` : ''}; --main with a .BIN on E143 ${is.checks - is.bad.length}/${is.checks}${is.skipped.length ? `, ${is.skipped.length} SKIPPED` : ''}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...iu.bad, ...fi.bad, ...is.bad, ...[...fi.skipped, ...is.skipped].map((x) => `SKIPPED ${x}`), ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += iu.bad.length + fi.bad.length + fi.skipped.length + is.bad.length + is.skipped.length + (r.status === 0 ? 0 : 1);
}
// E-M1-Miii mods.json packs (test_mods.mjs): the units; E139's blocks against the pinned pack (in ~/.om-emu/thirdparty,
// outside the tree; without it a counted skip); then bin/session.mjs on E139 in a process of its own
if (take("E-M1-Miii mods.json")) {
  const { modsUnits, modsFiles } = await import('../test/test_mods.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_mods.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E139' } });
  const mu = modsUnits(), mf = await modsFiles();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`E-M1-Miii mods.json: units ${mu.checks - mu.bad.length}/${mu.checks}; E139's blocks ${mf.checks - mf.bad.length}/${mf.checks}${mf.skipped.length ? `, ${mf.skipped.length} SKIPPED` : ''}; E139 sessions ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...mu.bad, ...mf.bad, ...mf.skipped.map((x) => `SKIPPED ${x}`), ...(r.status === 0 ? [] : lines.map((l) => `E139: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + mf.bad.length + mf.skipped.length + (r.status === 0 ? 0 : 1);
}
// the Stand-ins tab's rows (src/lab/playapi.mjs standInRows; test_standins.mjs): a row for every label a session can
// report, then the labels a session reports on E143 here and on E147 in a process of its own
if (take("the Stand-ins tab's rows")) {
  const { standinsUnits, standinsSession } = await import('../test/test_standins.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_standins.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const su = await standinsUnits(), ss = await standinsSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`the Stand-ins tab's rows: units ${su.checks - su.bad.length}/${su.checks}; a session's labels on E143 ${ss.checks - ss.bad.length}/${ss.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...su.bad, ...ss.bad, ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + ss.bad.length + (r.status === 0 ? 0 : 1);
}
// what a picture is, said at the picture (src/lab/sources.mjs; test_sources.mjs): the sentences and the pages,
// then a scripted session's shots before and after S-SCENE's live view on E143 here and on E147 in a process of its own
if (take("what a picture is")) {
  const { sourcesUnits, sourcesSession } = await import('../test/test_sources.mjs');
  const rRun = spawnPool(process.execPath, [new URL('../test/test_sources.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const su = await sourcesUnits(), ss = await sourcesSession();
  const r = await rRun;
  const lines = (r.stdout + r.stderr).trim().split('\n').filter((l) => l.startsWith('   ') || r.status !== 0);
  console.log(`what a picture is: units ${su.checks - su.bad.length}/${su.checks}; a session's shots on E143 ${ss.checks - ss.bad.length}/${ss.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...su.bad, ...ss.bad, ...(r.status === 0 ? [] : lines.map((l) => `E147: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += su.bad.length + ss.bad.length + (r.status === 0 ? 0 : 1);
}
// the recorder's stand-ins and the picture's sentence by TAKE's route (test_sources.mjs sourcesRoutes), E143 and E147
if (take("a picture's sources by TAKE's route")) {
  const file = new URL('../test/test_sources.mjs', import.meta.url).pathname;
  const runs = await Promise.all(['E143', 'E147'].map((m) => spawnPool(process.execPath, [file, '--routes'], { env: { ...process.env, OM_EMU_MODEL: m } })));
  runs.forEach((r, k) => {
    console.log(`a picture's sources by TAKE's route: ${['E143', 'E147'][k]} ${r.status === 0 ? 'ok' : 'FAILED'}`);
    if (r.status !== 0) { console.log((r.stdout + r.stderr).trim()); bad += 1; }
  });
}
// the lab's call on a synthetic block (src/lab/hle.mjs HLE.call; test_slice.mjs), without firmware
if (take("the lab's call on a synthetic block")) {
  const { sliceUnits } = await import('../test/test_slice.mjs');
  const su = await sliceUnits();
  console.log(`the lab's call on a synthetic block: units ${su.checks - su.bad.length}/${su.checks}`);
  su.bad.forEach((x) => console.log('  ', x));
  bad += su.bad.length;
}
// the phase AF's own task, --af native (test_fcsnative.mjs; docs/hle-gaps/4.4.md 4.4.25): its units and E143 here, E146
// and E147 each in a process of its own
if (take("the phase AF's own task")) {
  const { fcsUnits, fcsSession } = await import('../test/test_fcsnative.mjs');
  const run = async (model) => [model, await spawnPool(process.execPath, [new URL('../test/test_fcsnative.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: model } })];
  const runs = Promise.all(['E146', 'E147'].map(run));
  const fu = await fcsUnits(), fx = await fcsSession(), rs = await runs;
  console.log(`the phase AF's own task: units ${fu.checks - fu.bad.length}/${fu.checks}; session ${fx.checks - fx.bad.length}/${fx.checks}; ${rs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  [...fu.bad, ...fx.bad].forEach((x) => console.log('  ', x));
  rs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += fu.bad.length + fx.bad.length + rs.filter(([, r]) => r.status !== 0).length;
}
// continuous AF's lock-on natively with a pretend subject (test_caf.mjs; docs/hle-gaps/4.4.md 4.4.22): its units here,
// E148, E144 and E139 each in a process of its own
if (take("continuous AF's lock-on")) {
  const { cafUnits } = await import('../test/test_caf.mjs');
  const run = async (model) => [model, await spawnPool(process.execPath, [new URL('../test/test_caf.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: model } })];
  const runs = Promise.all(['E148', 'E144', 'E139'].map(run));
  const cu = await cafUnits(), rs = await runs;
  console.log(`continuous AF's lock-on: units ${cu.checks - cu.bad.length}/${cu.checks}; ${rs.map(([m, r]) => `${m} ${r.status === 0 ? 'ok' : 'FAILED'}`).join(', ')}`);
  cu.bad.forEach((x) => console.log('  ', x));
  rs.filter(([, r]) => r.status !== 0).forEach(([m, r]) => console.log(`${m}: ${(r.stdout + r.stderr).trim()}`));
  bad += cu.bad.length + rs.filter(([, r]) => r.status !== 0).length;
}
// the SCPU's Cortex-M4 core: hand-written vectors, QEMU's recorded vectors, the SCPU image from its reset vector
if (take("Cortex-M4 core")) {
  const { m4Units, m4Vectors, m4Firmware } = await import('../test/test_m4.mjs');
  const mu = m4Units(), mv = m4Vectors(), mf = m4Firmware();
  console.log(`Cortex-M4 core: units ${mu.checks - mu.bad.length}/${mu.checks}; QEMU vectors ${mv.checks - mv.bad.length}/${mv.checks}; the SCPU image from reset ${mf.checks - mf.bad.length}/${mf.checks}${mf.skipped.length ? `, ${mf.skipped.length} SKIPPED (no E143 SCPU block)` : ''}`);
  [...mu.bad, ...mv.bad.slice(0, 20), ...mf.bad, ...mf.skipped.map((x) => `SKIPPED ${x}`)].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + mv.bad.length + mf.bad.length + mf.skipped.length;
}
// the SCPU's STM32L4 machine: the peripheral models, the SCPU image to its console prompt and its commands
if (take("SCPU STM32L4 machine")) {
  const { stm32Units, stm32Firmware } = await import('../test/test_stm32l4.mjs');
  const su = stm32Units(), sf = await stm32Firmware();
  console.log(`SCPU STM32L4 machine: peripheral models ${su.checks - su.bad.length}/${su.checks}; the SCPU image to its console and standby ${sf.checks - sf.bad.length}/${sf.checks}${sf.skipped.length ? `, ${sf.skipped.length} SKIPPED (no E143 SCPU block)` : ''}`);
  [...su.bad, ...sf.bad, ...sf.skipped.map((x) => `SKIPPED ${x}`)].forEach((x) => console.log('  ', x));
  bad += su.bad.length + sf.bad.length + sf.skipped.length;
}
// the SCPU's own firmware behind the link (OM_EMU_SCPU=native): the bridge's units, then a play session's start against
// S-SCPUDEV's: E143 here, E146 and E147 each in a process of its own (the model is fixed when the lab is imported)
if (take("the SCPU's own firmware behind the link")) {
  const { scpuM4Units, scpuM4Session } = await import('../test/test_scpum4.mjs');
  const runs = ['E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_scpum4.mjs', import.meta.url).pathname, '--session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const mu = scpuM4Units(), ms = await scpuM4Session();
  const rs = await Promise.all(runs), failed = rs.filter(([, r]) => r.status !== 0 || /SKIPPED/.test(r.stdout));
  const lines = failed.flatMap(([m, r]) => (r.status === 0 ? r.stdout.trim().split('\n').filter((l) => l.startsWith('   ') || /SKIPPED/.test(l)) : childLines(r)).map((l) => `${m}: ${l.trim()}`));
  console.log(`the SCPU's own firmware behind the link: units ${mu.checks - mu.bad.length}/${mu.checks}; in play against S-SCPUDEV (E143) ${ms.checks - ms.bad.length}/${ms.checks}${ms.skipped.length ? `, ${ms.skipped.length} SKIPPED` : ''}; ${rs.map(([m, r]) => `${m} ${r.status !== 0 ? 'FAILED' : /SKIPPED/.test(r.stdout) ? 'SKIPPED' : 'ok'}`).join(', ')}`);
  [...mu.bad, ...ms.bad, ...ms.skipped.map((x) => `SKIPPED ${x}`), ...lines].forEach((x) => console.log('  ', x));
  bad += mu.bad.length + ms.bad.length + ms.skipped.length + failed.length;
}
// the A/D converter and the A/D driver's init (H-ADINIT; test_adc.mjs): the device without firmware, the rule on E143's
// image, and E143's start with and without it (UI_IN's channel open, and with OM_POWER_LATER=on the temperature read,
// through the converter); E147's start, its four UI_IN channels, in a process of its own (adcSessionE147,
// docs/hle-gaps/4.7.md 4.7.25), and there its power manager's reads with OM_POWER_LATER=on and its reference channel 16
// (adcPowerE147, adcReferenceE147, 4.7.36; each of the three returns no check on another model)
if (take("the A/D converter")) {
  const { adcUnits, adcFacts, adcSession, adcSessionE147, adcPowerE147, adcReferenceE147 } = await import('../test/test_adc.mjs');
  const e147 = spawnPool(process.execPath, [new URL('../test/test_adc.mjs', import.meta.url).pathname, 'e147,e147power,e147ref'], { env: { ...process.env, OM_EMU_MODEL: 'E147' } });
  const au = adcUnits(), af = await adcFacts(), as = await adcSession(), r = await e147;
  const ae = [await adcSessionE147(), await adcPowerE147(), await adcReferenceE147()].reduce((x, y) => ({ checks: x.checks + y.checks, bad: [...x.bad, ...y.bad] }));
  const lines = childLines(r).map((l) => `E147: ${l.trim()}`);
  console.log(`the A/D converter: units ${au.checks - au.bad.length}/${au.checks}; rule ${af.checks - af.bad.length}/${af.checks}; in play ${as.checks - as.bad.length}/${as.checks}; E147 ${r.status === 0 ? 'ok' : 'FAILED'}`);
  [...au.bad, ...af.bad, ...as.bad, ...ae.bad, ...lines].forEach((x) => console.log('  ', x));
  bad += au.bad.length + af.bad.length + as.bad.length + ae.bad.length + (r.status === 0 ? 0 : 1);
}
// the queue bind tables' init at the lab's start (H-QUEUEBIND; test_queuebind.mjs): the rule on every unpacked model and
// its controls, E143's start with it and without (the binds in CPU 0's table, not low RAM), and E147's, E144's (three
// CPUs' pointers) and E129's (the clear form) each in a process of its own (docs/hle-gaps/4.6.md 4.6.20)
if (take("the queue bind tables (H-QUEUEBIND)")) {
  const { queueBindUnits, queueBindSession } = await import('../test/test_queuebind.mjs');
  const runs = ['E147', 'E144', 'E129'].map((m) => [m, spawnPool(process.execPath, [new URL('../test/test_queuebind.mjs', import.meta.url).pathname, 'session'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const qu = await queueBindUnits(), qs = await queueBindSession(), lines = [];
  let failed = 0;
  for (const [m, run] of runs) {
    const r = await run;
    if (r.status !== 0) { failed++; lines.push(...childLines(r).map((l) => `${m}: ${l.trim()}`)); }
  }
  console.log(`the queue bind tables (H-QUEUEBIND): rule ${qu.checks - qu.bad.length}/${qu.checks}; E143 ${qs.checks - qs.bad.length}/${qs.checks}; E147, E144, E129 ${failed ? `${failed} FAILED` : 'ok'}`);
  parts(qu);
  [...qu.bad, ...qs.bad, ...lines].forEach((x) => console.log('  ', x));
  bad += qu.bad.length + qs.bad.length + failed;
}
// the power manager's later inits at the bring-up (H-PWRLATER; test_pwrlater.mjs), E143 with the SCPU's own firmware and
// with S-SCPUDEV, and the battery level they give (S-BATTERY, docs/hle-gaps/4.7.md 4.7.62): E143 here, E146 and E147 each
// in a process of its own
if (take("the power manager's later inits (H-PWRLATER)")) {
  const { sleepRuleUnits, pwrLaterSession, batterySession } = await import('../test/test_pwrlater.mjs');
  const runs = ['E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_pwrlater.mjs', import.meta.url).pathname, 'battery'], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const su = await sleepRuleUnits(), pw = await pwrLaterSession(), pb = await batterySession(), failed = (await Promise.all(runs)).filter(([, r]) => r.status !== 0);
  console.log(`the power manager's later inits (H-PWRLATER): the sleeps in a lab call ${su.checks - su.bad.length}/${su.checks}; ${pw.checks - pw.bad.length}/${pw.checks}; the battery E143 ${pb.checks - pb.bad.length}/${pb.checks}, E146 and E147 ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  [...su.bad, ...pw.bad, ...pb.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  pw.skipped.forEach((x) => notRun('the power manager with H-PWRLATER', x));
  bad += su.bad.length + pw.bad.length + pb.bad.length + failed.length;
}
// the battery's sign, its warning and the camera's own power-off, and the USB power (--battery, --usb charger;
// test_battery.mjs, docs/hle-gaps/4.10.md 4.10.19): the units here, the sessions of E143, E146 and E147 and E144's
// refusals each in a process of its own
if (take("the battery and the USB power")) {
  const { batteryUnits } = await import('../test/test_battery.mjs');
  const runs = ['E143', 'E146', 'E147', 'E144'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_battery.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = await batteryUnits(), failed = (await Promise.all(runs)).filter(([, r]) => r.status !== 0);
  console.log(`the battery and the USB power: units ${u.checks - u.bad.length}/${u.checks}; E143, E146, E147 and E144 ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  [...u.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + failed.length;
}
// the camera's and the pack's temperatures, the heat warning and the power-off (--heat, --pack-temp; test_heat.mjs,
// docs/hle-gaps/4.7.md 4.7.77): the units and the rule here, the sessions as the battery's
if (take("the camera's temperatures")) {
  const { heatUnits, heatFacts } = await import('../test/test_heat.mjs');
  const runs = [['E143', 'levels,lock'], ['E143', 'sleep,comp,replay,ask,refusals'], ['E146', 'levels,lock'], ['E146', 'sleep,comp,replay,ask,refusals'], ['E147', 'levels,lock'], ['E147', 'sleep,comp,replay,ask,refusals'], ['E144', 'refusals']]
    .map(async ([m, parts]) => [`${m} ${parts}`, await spawnPool(process.execPath, [new URL('../test/test_heat.mjs', import.meta.url).pathname, parts], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const u = await heatUnits(), f = await heatFacts(), failed = (await Promise.all(runs)).filter(([, r]) => r.status !== 0);
  console.log(`the camera's temperatures: units ${u.checks - u.bad.length}/${u.checks}, the rule ${f.checks - f.bad.length}/${f.checks}; E143, E146, E147 and E144 ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  [...u.bad, ...f.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  f.skipped.forEach((x) => notRun('the camera\'s temperatures', x));
  bad += u.bad.length + f.bad.length + failed.length;
}
// the timers of the sleep, the power-off and the dimming, on a pack and on a charger (test_powersave.mjs; 4.7.77)
if (take("the power timers")) {
  const failed = (await Promise.all(['E143', 'E146', 'E147'].map(async (m) => [m, await spawnPool(process.execPath, [new URL('../test/test_powersave.mjs', import.meta.url).pathname], { env: { ...process.env, OM_EMU_MODEL: m } })]))).filter(([, r]) => r.status !== 0);
  console.log(`the power timers, E143, E146 and E147: ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`)).forEach((x) => console.log('  ', x));
  bad += failed.length;
}
// the charge that the main CPU of E144 and E148 does itself (test_charge.mjs; 4.7.77); E143 has none
if (take("the main CPU's charge")) {
  const { chargeFacts } = await import('../test/test_charge.mjs');
  const runs = [['E144', 'session'], ['E148', 'session'], ['E143', 'refusals']].map(async ([m, parts]) => [m, await spawnPool(process.execPath, [new URL('../test/test_charge.mjs', import.meta.url).pathname, parts], { env: { ...process.env, OM_EMU_MODEL: m } })]);
  const f = await chargeFacts(), failed = (await Promise.all(runs)).filter(([, r]) => r.status !== 0);
  console.log(`the main CPU's charge: the rule ${f.checks - f.bad.length}/${f.checks}; E144, E148 and E143 ${failed.length ? `${failed.length} FAILED` : 'ok'}`);
  [...f.bad, ...failed.flatMap(([m, r]) => (r.stdout + r.stderr).trim().split('\n').map((l) => `${m}: ${l.trim()}`))].forEach((x) => console.log('  ', x));
  f.skipped.forEach((x) => notRun('the main CPU\'s charge', x));
  bad += f.bad.length + failed.length;
}
// the burst-fps delta between E143 and E146 on their unpacked blocks (test_burstfps.mjs;
// analysis/feature-gap/README.md step 2): TAKE's readout gate, the mode record's new byte, the fps writer and choice
if (take("the burst-fps delta (E143, E146)")) {
  const { burstFpsUnits } = await import('../test/test_burstfps.mjs');
  const bf = await burstFpsUnits();
  console.log(`the burst-fps delta (E143, E146): ${bf.checks - bf.bad.length}/${bf.checks}`);
  bf.bad.forEach((x) => console.log('  ', x));
  bad += bf.bad.length;
}
// the firmware map (bin/fwmap.mjs) and the machine's coverage option
if (take("firmware map")) {
  const { fwmapUnits, fwmapFirmware } = await import('../test/test_fwmap.mjs');
  const fu = fwmapUnits(), ff = await fwmapFirmware();
  console.log(`firmware map: units ${fu.checks - fu.bad.length}/${fu.checks}; static map, labels and OM_COVERAGE ${ff.checks - ff.bad.length}/${ff.checks}${ff.skipped.length ? `, ${ff.skipped.length} SKIPPED (no E143 main block)` : ''}`);
  [...fu.bad, ...ff.bad, ...ff.skipped.map((x) => `SKIPPED ${x}`)].forEach((x) => console.log('  ', x));
  bad += fu.bad.length + ff.bad.length + ff.skipped.length;
}
// the port's placement (src/fw/place.mjs) on a synthetic map: a vote in the image copy with no majority
if (take("port placement (place.mjs)")) {
  const { placeUnits } = await import('../test/test_place.mjs');
  const pl = placeUnits();
  console.log(`port placement (place.mjs): ${pl.checks - pl.bad.length}/${pl.checks}`);
  pl.bad.forEach((x) => console.log('  ', x));
  bad += pl.bad.length;
}
// functions and words the map placed wrongly on some body: the rules that place them and the committed table
if (take("the placing rules (test_ruleplaces.mjs)")) {
  const { rulePlaceTests } = await import('../test/test_ruleplaces.mjs');
  const rp = rulePlaceTests();
  console.log(`the placing rules (test_ruleplaces.mjs): ${rp.checks - rp.bad.length}/${rp.checks}`);
  rp.bad.forEach((x) => console.log('  ', x));
  parts(rp);
  bad += rp.bad.length;
}
// the port's map cache without firmware (test_portcache.mjs): buildMap's search memo against builds from scratch, and
// the cache's file names and eviction (src/fw/portcache.mjs)
if (take("port map cache (portcache.mjs, the xmap memo)")) {
  const { portCacheUnits } = await import('../test/test_portcache.mjs');
  const pc = portCacheUnits();
  console.log(`port map cache (portcache.mjs, the xmap memo): ${pc.checks - pc.bad.length}/${pc.checks}`);
  pc.bad.forEach((x) => console.log('  ', x));
  bad += pc.bad.length;
}
// replay across power cycle phase race, host worker memory probe, VSC LINE_NS rebase (F05), session --lang, Player pacing gates
if (take("replay phase race, memory probe, pacing")) {
  const { replayPhaseTests } = await import('../test/test_replay_phase.mjs');
  const { memprobeTests, memBoundTests } = await import('../test/test_memprobe.mjs');
  const { vscRebaseUnits } = await import('../test/test_vsc_rebase.mjs');
  const { sessionLangUnits, sessionLangSession } = await import('../test/test_session_lang.mjs');
  const { pacingUnits } = await import('../test/test_pacing.mjs');
  for (const [label, r] of [
    ['replay phase race', replayPhaseTests()],
    ['host memory probe (main + worker)', await memprobeTests()],
    ['host external memory bound (main + worker)', await memBoundTests()],
    ['VSC LINE_NS rebase (F05)', vscRebaseUnits()],
    ['session --lang units', sessionLangUnits()],
    ['session --lang in play (E143)', await sessionLangSession()],
    ['Player pacing and timing gates', pacingUnits()],
  ]) {
    console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// the hosts' message latencies (test_latency.mjs): the node host's HTTP input to status (firmware-free, also in
// bin/test-pure.mjs) and the browser Worker's req to status and res (web/worker.mjs on E143), each with negative controls
if (take("host message latency (HTTP, Worker)")) {
  const { httpLatencyUnits, workerLatencyTests } = await import('../test/test_latency.mjs');
  for (const [label, r] of [
    ['node host HTTP input-to-status latency', await httpLatencyUnits()],
    ['browser Worker message latency (E143)', await workerLatencyTests()],
  ]) {
    console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`);
    (r.skipped ?? []).forEach((x) => notRun(label, x));
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// what checks.mjs, golden.mjs and modelcheck.mjs count as a pass, and that every exported test is called (test_gatetools.mjs)
if (take("the gates' own verdicts")) {
  const { gateToolsUnits, suiteCallsUnits } = await import('../test/test_gatetools.mjs');
  const gt = gateToolsUnits(), sc = suiteCallsUnits();
  console.log(`the gates' own verdicts: ${gt.checks - gt.bad.length}/${gt.checks}; the tests the suite calls: ${sc.checks - sc.bad.length}/${sc.checks}`);
  [...gt.bad, ...sc.bad].forEach((x) => console.log('  ', x));
  bad += gt.bad.length + sc.bad.length;
}
// checks portable time (F40), memSnapshot ROM skip (F25), web selftest Card panel, slot 2 media status, S-PANELDONE gate, debug inspect ops
if (take("checks portable time (F40), slot 2 status, inspect ops")) {
  const { checksTimeUnits } = await import('../test/test_checks_time.mjs');
  const { memSnapshotUnits } = await import('../test/test_mem_snapshot.mjs');
  const { webSelftestUnits } = await import('../test/test_web_selftest.mjs');
  const { slot2StatusUnits, slot2StatusSession } = await import('../test/test_slot2_status.mjs');
  const { panelDoneUnits } = await import('../test/test_paneldone.mjs');
  const { debugInspectUnits } = await import('../test/test_debug_inspect.mjs');
  for (const [label, r] of [
    ['checks portable time (F40)', checksTimeUnits()],
    ['memSnapshot ROM skip (F25)', memSnapshotUnits()],
    ['web ?selftest=1 Card panel', await webSelftestUnits()],
    ['slot 2 media status units', slot2StatusUnits()],
    ['slot 2 media status in play (E143, camapp 1)', await slot2StatusSession('1')],
    ['slot 2 media status in play (E143, control camapp 3)', await slot2StatusSession('3')],
    ['S-PANELDONE gate units', panelDoneUnits()],
    ['debug API breakpoints/watchpoints inspect', debugInspectUnits()],
  ]) {
    console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// static dependency cycle gate (P1.4) and E147 AEL/AFL + H-ADINIT E146 units (P1.2/P1.3a)
if (take("static ES dependency cycle gate, CPU faults, magnify")) {
  const { cycleUnits } = await import('../test/test_cycles.mjs');
  const { magnifyUnits } = await import('../test/test_magnify.mjs');
  const { cpuFaultUnits, heldFaultUnits } = await import('../test/test_cpufaults.mjs');
  for (const [label, r] of [
    ['static ES dependency cycle gate (emu/src)', cycleUnits()],
    ['CPU strictness faults as named assumptions, strict and lenient (src/core/cpufaults.mjs)', cpuFaultUnits()],
    ['modelcheck\'s rule for a run\'s assumption hits (checks/lib/heldfaults.mjs)', heldFaultUnits()],
    ['E147 AEL/AFL control & H-ADINIT E146 units', magnifyUnits()],
  ]) {
    console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// the gate of src/fw/ports.mjs: every E143 address the lab names has been through bin/port.mjs on every body
if (take("the address tables' gate")) {
  const { portGateUnits } = await import('../test/test_portgate.mjs');
  const r = portGateUnits();
  console.log(`the address tables' gate (src/fw/ports.mjs): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// the walks of stock bodies (bin/walk.mjs): their units, the table of known stops held both ways, a short seeded walk on
// a body of each lineage, a planted stop as the control
if (take("walks: the known stops and a seeded walk")) {
  const { walkUnits, walkGate, walkControlsChild } = await import('../test/test_walk.mjs');
  for (const [label, r] of [['walk units (host/walk.mjs, host/walkstops.mjs)', await walkUnits()], ...await Promise.all([
    ['the known stops still there, a seeded walk per lineage meets no other', walkGate()], ['a planted stop met, cut and refused (E122)', walkControlsChild()],
  ].map(async ([label, r]) => [label, await r]))]) {
    console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// stops that a walk of E143, E146 and E147 met, each now a step that passes (test_walkfound.mjs), each body in a process;
// the control on E147
if (take("walks: the stops they found")) {
  const { walkFoundUnits, FOUND_BODIES } = await import('../test/test_walkfound.mjs');
  const u = walkFoundUnits();
  const runs = await Promise.all([...FOUND_BODIES.flatMap((m) => ['session', 'touch', 'stills', 'zoom', 'afon', 'display'].map((part) => [m, part])), ['E147', 'control'], ['E146', 'zoomcontrol'], ['E146', 'afoncontrol'], ['E146', 'soon']].map(async ([m, part]) => {
    const r = await spawnPool(process.execPath, [new URL('../test/test_walkfound.mjs', import.meta.url).pathname, part], { env: { ...process.env, OM_EMU_MODEL: m } });
    return [`${m} ${part}`, r.status, (r.stdout + r.stderr).trim().split('\n')];
  }));
  console.log(`walks: the stops they found: units ${u.checks - u.bad.length}/${u.checks}; ${runs.map(([m, rc, lines]) => `${m} ${rc === 0 ? lines[0].split(': ').pop() : 'FAILED'}`).join(', ')}`);
  [...u.bad, ...runs.flatMap(([m, rc, lines]) => (rc === 0 ? [] : lines.map((l) => `${m}: ${l.trim()}`)))].forEach((x) => console.log('  ', x));
  bad += u.bad.length + runs.filter(([, rc]) => rc !== 0).length;
}
// every function a button can take, set and pressed on E143, E146 and E147, a body a block; a menu page's rows on
// these and E148, and a tab's list on E142
const functionsPart = async (part) => {
  const { functionsGate } = await import('../test/test_walk.mjs');
  const r = await functionsGate(part);
  console.log(`every function a button can take, ${part.join(' of ')} (E143, E146, E147): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
};
if (take("walks: every function of a button, 1 of 3")) {
  await functionsPart([1, 3]);
}
if (take("walks: every function of a button, 2 of 3")) {
  await functionsPart([2, 3]);
}
if (take("walks: every function of a button, 3 of 3")) {
  await functionsPart([3, 3]);
}
if (take("walks: a menu page")) {
  const { menuGate, MENU_PAGES } = await import('../test/test_walk.mjs');
  const r = await menuGate();
  console.log(`a menu page, row by row (${Object.keys(MENU_PAGES).join(', ')}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  bad += r.bad.length;
}
// a stopping watchpoint hit by any core, on a blank image (test_cpu2.mjs coresWatchUnits)
if (take("a watchpoint hit by another core")) {
  const { coresWatchUnits } = await import('../test/test_cpu2.mjs');
  const wu = await coresWatchUnits();
  console.log(`a stopping watchpoint hit by any core (src/core/cores.mjs): ${wu.checks - wu.bad.length}/${wu.checks}`);
  wu.bad.forEach((x) => console.log('  ', x));
  bad += wu.bad.length;
}
// bin/test-pure.mjs's units whose firmware sessions run above but whose firmware-free halves ran only there: the
// session tool's call token, S-CAMFE's control plane, the second core on a blank image, HALF_AF's rule, and the
// session CLI's --cpu2 / --camapp / --play-native, the resource-block patch, the live cpu2 op, the browser's URL args,
// the RAW codec's register file, the one-slot image engine's device, the A53's power words and doorbells, S-TAKEPIC's
// series, MDET's learning data, the settings text and the hot shoe's flash
if (take("test-pure's firmware-free halves")) {
  const { callTokenUnits } = await import('../test/test_call.mjs');
  const { camFeUnits, camFeFrameUnits } = await import('../test/test_camfe.mjs');
  const { coresUnits } = await import('../test/test_cpu2.mjs');
  const { fnLeverUnits } = await import('../test/test_fnlever.mjs');
  const { sessionCliUnits } = await import('../test/test_session_cli.mjs');
  const { debugCpu2Units } = await import('../test/test_debug_cpu2.mjs');
  const { webArgsUnits } = await import('../test/test_web_args.mjs');
  const { irqRouteUnits, irqRouteFirmware } = await import('../test/test_irqroute.mjs');
  const { mtimeUnits } = await import('../test/test_mtime.mjs');
  const { cores3Units } = await import('../test/test_cpu3.mjs');
  const { disptaskUnits } = await import('../test/test_disptask.mjs');
  const { cores1Units } = await import('../test/test_cpu1.mjs');
  const { corePageUnits } = await import('../test/test_corepage.mjs');
  const { cicUnits } = await import('../test/test_raw.mjs');
  const { cicOldUnits } = await import('../test/test_cic_old.mjs');
  const { ciccodecUnits } = await import('../test/test_ciccodec.mjs');
  const { snorUnits, stagedUnits, snorForm } = await import('../test/test_snor.mjs');
  const { dspengUnits } = await import('../test/test_dspeng.mjs');
  const { fenyklDevice } = await import('../test/test_fenykl.mjs');
  const { wifimgrUnits } = await import('../test/test_wifimgr.mjs');
  const { wifipeerUnits } = await import('../test/test_wifipeer.mjs');
  const { blepeerUnits } = await import('../test/test_blepeer.mjs');
  const { takeSeriesUnits } = await import('../test/test_takeseries.mjs');
  const { imageLibraryUnits } = await import('../test/test_takeold.mjs');
  const { learnUnits } = await import('../test/test_learndata.mjs');
  const { settextUnits } = await import('../test/test_setbackup.mjs');
  const { pairUnits, editUnits, levelUnits, turnUnits } = await import('../test/test_ownerfiles.mjs');
  const { shoeFlashUnits, flashLightUnits } = await import('../test/test_shoeflash.mjs');
  const { orfUnits } = await import('../test/test_orfscene.mjs');
  const { mobileUnits } = await import('../test/test_mobileweb.mjs');
  const { subjwebUnits } = await import('../test/test_subjweb.mjs');
  const { optionUnits } = await import('../test/test_pwrlater.mjs');
  const { chainUnits, imgdevUnits } = await import('../test/test_imgdev.mjs');
  const { stbUnitUnits } = await import('../test/test_stbunit.mjs');
  const { camrecordUnits } = await import('../test/test_camrecord.mjs');
  for (const [label, r] of [
    ['session call token units (host/session.mjs)', callTokenUnits()],
    ['S-CAMFE control plane units', camFeUnits()],
    ['S-CAMFE\'s frame, link, register DMA, exposure units and pulse channels', camFeFrameUnits()],
    ['second core units on a blank image (src/core/cores.mjs)', await coresUnits()],
    ['the machine\'s third core: core numbers, a turn each, bank 3\'s request, snapshot (src/core/cores.mjs, src/dev/intc.mjs)', await cores3Units()],
    ['machine-owned time: the device event scheduler, the timer units on it, the cores on it (src/dev/sched.mjs)', await mtimeUnits()],
    ['the machine\'s core 1: core numbers, a turn each, bank 1\'s request (src/core/cores.mjs, src/dev/intc.mjs)', await cores1Units()],
    ['a core\'s own page at 0x47000000: data, code, snapshot, the default (src/core/cores.mjs)', await corePageUnits()],
    ['K-DISPTASK\'s option (src/lab/disptask.mjs)', await disptaskUnits()],
    ['S-RELSEQ / S-SEQSTANDBY units (HALF_AF)', await fnLeverUnits()],
    ['session CLI --cpu2 / --camapp / --play-native units', sessionCliUnits()],
    ['live debug API cpu2 op units', debugCpu2Units()],
    ['browser player cpu2 / camapp / play_native URL args', webArgsUnits()],
    ['interrupt routes of the shared IRQs (src/fw/irqroute.mjs)', irqRouteUnits()],
    ['interrupt routes against E143\'s bytes (src/fw/irqroute.mjs)', irqRouteFirmware()],
    ['the RAW codec\'s stream (src/dev/ciccodec.mjs)', ciccodecUnits()],
    ['the RAW codec\'s register file (S-CIC)', cicUnits()],
    ['the RAW codec\'s register file on the older boards (S-CIC)', cicOldUnits()],
    ['the serial NOR flash\'s read DMA (S-SNOR)', snorUnits()],
    ['the fetch guard of the sections still to load (--loader native)', stagedUnits()],
    ['the serial NOR flash\'s read on E143, E146 and E147 (the images)', snorForm()],
    ['the image engine\'s register file (S-DSPENG)', dspengUnits()],
    ['the one-slot image engine\'s device: its slots, the stop and the interrupt line', fenyklDevice()],
    ['the A53\'s power words, the doorbells and the ISC\'s FIFO (--wifi native)', await wifimgrUnits()],
    ['a station on the camera\'s Wi-Fi without a camera (S-WIFIPEER)', wifipeerUnits()],
    ['a remote and a phone on the camera\'s Bluetooth without a camera (S-BLEPEER)', await blepeerUnits()],
    ['S-TAKEPIC\'s series, AE bracket and BULB before the OM-1', await takeSeriesUnits()],
    ['S-IMGLIB\'s reading of a fill\'s request (src/lab/imglib.mjs)', await imageLibraryUnits()],
    ['the learning data of MDET\'s kinds: its bus range and its one read', learnUnits()],
    ['the settings text (src/fw/settext.mjs)', settextUnits()],
    ['an owner\'s pair of RAW files: noise, gain', pairUnits()],
    ['an owner\'s JPEG edit and its source', editUnits()],
    ['the viewfinder\'s text level, two readings', levelUnits()],
    ['a turned picture\'s chroma, three readings', turnUnits()],
    ['the strobe\'s trigger unit: its registers, a light\'s end, a train, what it refuses', stbUnitUnits()],
    ['a flash on the hot shoe: its replies, its description, the flash: tokens', shoeFlashUnits()],
    ['the flash\'s light on a scene of its own: the guide value, the inverse square law, the meter\'s cells', flashLightUnits()],
    ['an .ORF\'s independent reader and the scene in a RAW frame', orfUnits()],
    ['the page on a phone', await mobileUnits()],
    ['the learning data the browser player keeps', await subjwebUnits()],
    ['OM_POWER_LATER and OM_NO_STORAGE refuse a value that is not theirs', await optionUnits()],
    ['a still computed from its Bayer frame: the route and each stage\'s arithmetic', imgdevUnits()],
    ['the four units of a still together on a small frame, and what is refused', chainUnits()],
    ['camera records (refs/camrecord.mjs, bin/camrecord.mjs)', camrecordUnits()],
  ]) {
    console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`);
    parts(r);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
}
// bin/test-pure.mjs is the firmware-free tier of this file: every function it imports from a test module is called
// here too, so a suite added only there fails this check instead of silently dropping out of the full run
if (take("bin/test-pure.mjs's suites run here too")) {
  const here = fs.readFileSync(new URL(import.meta.url), 'utf8');
  const pure = fs.readFileSync(new URL('./test-pure.mjs', import.meta.url), 'utf8');
  const names = [...pure.matchAll(/^import \{([^}]*)\} from '\.\.\/test\/test_\w+\.mjs';$/gm)].flatMap((m) => m[1].split(',').map((s) => s.trim()).filter(Boolean));
  const missing = names.filter((n) => !new RegExp(`\\b${n}\\(`).test(here));
  const checks = names.length ? names.length : 1, miss = names.length ? missing : ['no test module imports found in bin/test-pure.mjs'];
  console.log(`bin/test-pure.mjs's suites run here too: ${checks - miss.length}/${checks}`);
  miss.forEach((n) => console.log('   not called in bin/test.mjs:', n));
  bad += miss.length;
}
if (take("the other cores' reset entries")) {
  const u = coreStartUnits(), b = coreStartBodies();
  console.log(`the other cores' reset entries (${b.models} unpacked main blocks): ${u.checks - u.bad.length + b.checks - b.bad.length}/${u.checks + b.checks}`);
  [...u.bad, ...b.bad].forEach((x) => console.log('  ', x));
  parts(b);
  bad += u.bad.length + b.bad.length;
}
if (take("CPU 1's start by rule")) {
  const u = cpu1BootUnits(), b = cpu1BootBodies(), r = { checks: u.checks + b.checks, bad: [...u.bad, ...b.bad] };
  console.log(`CPU 1's start by rule (read on ${b.reads} bodies): ${r.checks - r.bad.length}/${r.checks}${b.missing.length ? `, no block here: ${b.missing.join(', ')}` : ''}`);
  r.bad.forEach((x) => console.log('  ', x));
  parts(b);
  bad += r.bad.length;
}
const factsPart = (part) => {
  const fa = factsTests(part);
  console.log(`firmware facts, ${part.join(' of ')} (${fa.models} unpacked main blocks): ${fa.checks - fa.bad.length}/${fa.checks}`);
  fa.bad.forEach((x) => console.log('  ', x));
  parts(fa);
  bad += fa.bad.length;
};
if (take("firmware facts, 1 of 3")) {
  factsPart([1, 3]);
}
if (take("firmware facts, 2 of 3")) {
  factsPart([2, 3]);
}
if (take("firmware facts, 3 of 3")) {
  factsPart([3, 3]);
}
if (take("purity")) {
  const pu = purity();
  console.log(`purity: ${pu.files} modules, ${pu.bad.length} violations`);
  pu.bad.forEach((x) => console.log('  ', x));
  bad += pu.bad.length;
}
{
  const tb = blocksEnd();
  tb.forEach((x) => console.log(`test blocks: ${x}`));
  bad += tb.length;
}
process.exit(verdict(bad, { strict: process.argv.includes('--strict-skips'), quiet: shard !== null, left }));
