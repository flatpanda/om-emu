#!/usr/bin/env node
// check_perf's play workload on the JS Player, with no calls file: scenarios/play_workload.mjs playWorkload(PLAY_SCRIPT)
// (the definition web/runner.mjs runs too) without check_perf's own
// instruments (packet counter, CPU-time readers, the --detail PNG check), which touch no lab state. The play loop's lab
// work with --idle off: idle phases run 50 ms slices of lab time with frames published as the play loop publishes them,
// key phases press and release. --a15 stays auto, the play loop's default: the camera application leaves the TFT
// channel's CTRL3 at 0x41, which the composite refuses (FEATURE_UNOBSERVED) unless A15 applies, so with --a15 off no
// frame is ever published. Prints one JSON line:
// the phases (name, wall seconds, lab ns, continues + steps, instructions), startup, the frame shas, lab_ns, hook_log and
// the workload digest (scenarios/session_replay.mjs workloadDigest: the sha256 of the spaced JSON of [frames, lab time,
// hook-log length, GUI state, the last 2,000 hook-log entries], first 16 hex digits). Exit 1 when the
// digest is not the pinned WORKLOAD_DIGEST there (bin/test.mjs runs it).
//   node emu/bin/playperf.mjs [--slice N] [--dump FILE (the JSON that is hashed)]
import fs from 'node:fs';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { loadImage, loadBlock, loadNand, loadRomTail } from './run.mjs';
import { WORKLOAD_DIGEST } from '../scenarios/session_replay.mjs';
import { playWorkload } from '../scenarios/play_workload.mjs';
import { strictEnv } from '../checks/lib/env.mjs';
import { coverageEnv } from '../checks/lib/coverage.mjs';
import { mainUrl } from '../host/ismain.mjs';

if (import.meta.url === mainUrl()) {
  const argv = process.argv.slice(2);
  let slice, dump = null;
  const usage = (why) => { console.error(`playperf.mjs: ${why}\nusage: node emu/bin/playperf.mjs [--slice N] [--dump FILE]`); process.exit(2); };
  for (let i = 0; i < argv.length; i++) {          // refused as run.mjs refuses them: a bad slice never runs unsliced
    if (argv[i] === '--slice') {
      slice = Number(argv[++i]);
      if (!Number.isInteger(slice) || slice < 1) usage(`--slice ${argv[i]}: a positive instruction count`);
    } else if (argv[i] === '--dump') {
      dump = argv[++i];
      if (dump === undefined || dump.startsWith('--')) usage('--dump FILE: a file is required');
    } else usage(`unknown argument ${argv[i]}`);
  }
  const load = os.loadavg()[0];
  const t0 = performance.now();
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), romTail: loadRomTail(), createHash, ...(slice !== undefined ? { slice } : {}), ...coverageEnv(), ...strictEnv() };
  const res = playWorkload(env);
  const { hashed, ...shown } = res;
  if (dump) fs.writeFileSync(dump, hashed);
  shown.phase_sum = Math.round(res.phases.reduce((x, p) => x + p.wall * 1000, 0)) / 1000;
  shown.process_s = Math.round(performance.now() - t0) / 1000;
  shown.slice = slice ?? null;
  shown.load = load;
  console.log(JSON.stringify(shown));
  if (res.digest !== WORKLOAD_DIGEST) {
    console.error(`playperf: workload digest ${res.digest}, want ${WORKLOAD_DIGEST} (hashed JSON ${hashed.length} chars${dump ? ` in ${dump}` : ''})`);
    process.exitCode = 1;
  }
}
