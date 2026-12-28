// The node side of a check: repository paths, the firmware image and resource block, sha256, the lab env the
// harness modules take (as bin/run.mjs builds it, without tracing: no session, so no Stats or harness digest), and the
// process conventions of a check (an exit with a message, a usage error, an uncaught error).
import { expandImage, expandBlobs, overlayImage } from '../../src/fw/expand.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isMainThread } from 'node:worker_threads';
import { UsageError } from './args.mjs';
import { stackOf } from './errors.mjs';
import { WrongFirmware, checkNand } from '../../src/fw/labfw.mjs';
import { MODEL, MODEL_INFO } from '../../src/fw/model.mjs';
import { romPath, resPath, scpuPath, nandPath, tailPath } from '../../src/fw/models.mjs';
import { resPrefix } from '../../src/fw/resprefix.mjs';
import { coverageOption } from './coverage.mjs';
import { PatchRefused, readPatchText, applyPatches, patchLayout, mainFilePatches } from '../../src/fw/patch.mjs';
import { extractSource, decodeExtract, areaSource } from '../../src/fw/nand.mjs';
import { identifyBytes } from '../../src/fw/identify.mjs';
import { parseHead, decodeBlock, isTailOf, blockName } from '../../src/fw/olyfw.mjs';
import { ScpuM4 } from '../../src/lab/scpum4.mjs';
import { StrictLog, strictOn, strictCache, strictLine } from '../../src/lab/strict.mjs';
import { binPin } from '../../host/blobs.mjs';
import { armRules } from '../../host/rulestore.mjs';

export const REPO = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
// the checks' own fixtures: their pinned notes, the VSC register header and class tables, check_perf's P7 address list
// and P10a cases
export const FIXTURES = path.join(REPO, 'emu/checks/fixtures');
// the recorded single-instruction vectors (check_isa, check_perf P1 and test_vectors read them)
export const ISA_VECTORS = path.join(REPO, 'emu/test/fixtures/isa_vectors.json');
// ORIGINAL / PATCHED / BLOCK: absolute paths under REPO.
export const ORIGINAL = path.join(REPO, romPath(MODEL_INFO));
export const PATCHED = path.join(REPO, 'artifacts/nd128/OM1_v1.9_ND128.main-code.bin');
export const ND128_MANIFEST = path.join(REPO, 'artifacts/nd128/manifest.json');
// The ND128 candidate's main code: the original main code block with the patches artifacts/nd128/manifest.json lists,
// applied as a patch overlay (src/fw/patch.mjs: each patch's before bytes must be the original's), the block as
// unpacked (tools/om1_nd128.py writes the same bytes to PATCHED; nothing here reads that file). The caller checks its
// sha256.
export function readPatched() {
  const patches = readPatchText(fs.readFileSync(ND128_MANIFEST, 'utf8'), path.relative(REPO, ND128_MANIFEST));
  return applyPatches({ main: readBytes(ORIGINAL) }, patches, { layout: patchLayout(MODEL_INFO), createHash }).blocks.main;
}
// --patch FILE (bin/play.mjs, bin/nav.mjs, bin/debug.mjs): the patches of the files, in order (src/fw/patch.mjs
// readPatchText; a file that cannot be read is refused as its patches are, PatchRefused). FILE#id,id... names the
// mods to take from an E-M1-Miii mods.json pack (when FILE itself is no file: a name with # in it is read as it is).
export function readPatchFiles(files) {
  return files.flatMap((f) => {
    const m = /^(.+)#([^#/]+)$/.exec(f), [file, mods] = m && !fs.existsSync(f) ? [m[1], m[2].split(',').filter(Boolean)] : [f, null];
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new PatchRefused(`${file}: cannot read it (${e.code ?? e.message})`); }
    return readPatchText(text, file, { mods });
  });
}
// --main FILE (bin/play.mjs, bin/nav.mjs, bin/debug.mjs, bin/modelcheck.mjs, bin/session.mjs): a whole patched main
// code block as unpacked (caduceus-om3's firmware/build.py main.bin), or the .BIN container that holds one, as the
// patches that make it from the stock block, checked against its MODELS digest: one per run of bytes that differ
// (src/fw/patch.mjs mainFilePatches, with what src/fw/identify.mjs finds the file to be; a file of another length,
// another body's, the stock block itself, or one that cannot be read is refused, PatchRefused). A container's
// resource block is compared with the stock one's too (resource: false for a tool that loads the main code block
// alone: not read).
export function readMainFile(file, { resource = true } = {}) {
  let b;
  try { b = readBytes(file); } catch (e) { throw new PatchRefused(`${file}: cannot read it (${e.code ?? e.message})`); }
  const id = identifyBytes(b, createHash);
  const res = resource && id.kind === 'container' ? { res: loadBlock(), layout: patchLayout(MODEL_INFO) } : {};
  return mainFilePatches(checkImage(readBytes(ORIGINAL)), b, file, id, MODEL, res);
}
// The run's firmware with a patch overlay: the stock main code block and resource block, each checked against its
// MODELS digest, then the patches applied to copies (src/fw/patch.mjs applyPatches, which refuses a patch whose old
// bytes are not the stock block's, or that overlaps another). {raw (the patched main code block as unpacked; null when
// the patches were to its run-time image, a mods.json pack's: there is no such block without packing its containers
// again), rom (its run-time image, src/fw/expand.mjs), resBlock, summary, changed (the bytes in which rom differs from
// the stock run-time image, the lab's env.patchRanges: overlayImage)}. Nothing is cached: loadImage and loadBlock stay the stock blocks'. resource: false for a tool that
// loads the main code block alone (bin/debug.mjs): the resource block is not read and a patch to it is refused ('the
// resource block is not loaded here'), not counted as applied.
export function patchedFirmware(patches, { resource = true } = {}) {
  const blocks = { main: checkImage(readBytes(ORIGINAL)), ...(resource ? { resource: loadBlock() } : {}) };
  const r = applyPatches(blocks, patches, { layout: patchLayout(MODEL_INFO), createHash, expand: expandBlobs });
  return { raw: r.blocks.image ? null : r.blocks.main, ...overlayImage(loadImage(), r.blocks), resBlock: r.blocks.resource, summary: r.summary };
}
// The overlay a tool's --patch FILE... or --main FILE gives (the two exclude each other: the caller refuses both), as
// patches, or null for neither. resource: as readMainFile's.
export function overlayPatches({ patch = [], main }, { resource = true } = {}) {
  if (main !== undefined && main !== null) return readMainFile(main, { resource });
  return patch.length ? readPatchFiles(patch) : null;
}
export const BLOCK = path.join(REPO, resPath(MODEL_INFO));
export { createHash };
export const sha256 = (b) => createHash('sha256').update(b).digest('hex');
export function readBytes(p) {
  const b = fs.readFileSync(p);
  return b.length === b.buffer.byteLength ? new Uint8Array(b.buffer) : new Uint8Array(b);   // (a small file's is a piece of node's pool)
}
// The node entry points load the firmware from fixed paths; like the browser's labFirmware, they refuse an image or
// resource block that is not the model's at load time, not deep inside a hook.
export function checkImage(b, file = ORIGINAL) {
  const h = sha256(b);
  if (h !== MODEL_INFO.rom_sha256) throw new Error(`${file}: ${new WrongFirmware('the main code block', h).message}`);
  return b;
}
export function checkBlock(b, file = BLOCK) {
  const h = sha256(resPrefix(b));
  if (h !== MODEL_INFO.res_sha256) throw new Error(`${file}: ${new WrongFirmware('the resource prefix', h).message}`);
  return b;
}
let image = null, block = null;
export function loadImage() {
  if (image === null) { image = expandImage(checkImage(readBytes(ORIGINAL))); armRules(image, MODEL_INFO.rom_sha256, MODEL); }
  return image;
}   // the run-time image (src/fw/expand.mjs)
export function loadBlock() { return block ??= checkBlock(readBytes(BLOCK)); }
// The NAND the play bring-up loads the resource tables from (env.nand; src/lab/resnand.mjs H-RESINIT, S-RESNAND), on a
// body whose MODELS entry gives res_nand (else null): the model's NAND extract in unpacked/<code> (src/fw/models.mjs
// nandPath), which provisioning makes from the .BIN (host/firmware.mjs; the browser's, src/fw/labfw.mjs labNand: the
// blocks' heads and tails, their indexes, the images, the other records of at most 64 KiB and keptResources' few),
// checked against MODELS res_nand.extract_sha256; a missing or different file throws. A read outside the extract stops
// the session, but for the learning data of MDET's kinds (src/lab/resnand.mjs learning, which checks each item's
// digest): large(addr, n) reads it from the user's firmware, or answers null where the host has neither file
// (largeRecord).
let nand;
export const NAND = nandPath(MODEL_INFO) && path.join(REPO, nandPath(MODEL_INFO));
export function loadNand() {
  if (nand !== undefined) return nand;
  if (!NAND) return (nand = null);
  if (!fs.existsSync(NAND)) throw new Error(`${NAND}: no NAND extract, which the play bring-up reads the resource tables from (src/lab/resnand.mjs): node emu/bin/fetch-fw.mjs --model ${MODEL} makes it from the .BIN (downloading the .BIN when it is not in fw/)`);
  const b = readBytes(NAND);
  try { checkNand(sha256(b)); } catch (e) { throw new Error(`${NAND}: ${e.message}`); }
  const x = decodeExtract(b);
  return (nand = { ...extractSource(x), large: (addr, n) => largeRecord(x.areas, addr, n) });
}
// Bytes [addr, addr + n) of a NAND area from the area's block in unpacked/<code> (a full unpack makes it: BLOBS.md),
// else from the model's .BIN (fw/ or fw/old/, $OM_FW_DIR), or null where neither is on disk or addr is in no area. A
// file of another length than the area's is not taken; its content is the caller's to check.
function largeRecord(areas, addr, n) {
  const a = areas.find((x) => addr >= x.load && addr + n <= x.load + x.size);
  if (!a) return null;
  const dir = process.env.OM_FW_DIR, rel = binPin(MODEL_INFO)?.rel, bin = MODEL_INFO.bin, body = a.load + 32;
  const block = path.join(path.dirname(NAND), blockName(bin, { ...a, typ: 'OE' }));
  const from = (file, fits, get) => {
    const fd = fs.openSync(file, 'r');
    try {
      if (!fits(fs.fstatSync(fd).size)) return null;
      return get((off, len) => { const u = new Uint8Array(len); if (fs.readSync(fd, u, 0, len, off) !== len) throw new Error(`${file}: ends inside ${len} bytes at ${off}`); return u; });
    } finally { fs.closeSync(fd); }
  };
  if (addr >= body && addr + n <= body + a.len && fs.existsSync(block)) {
    const b = from(block, (size) => size === a.len, (read) => read(addr - body, n));
    if (b) return b;
  }
  for (const f of [rel && path.join(REPO, rel), dir && path.resolve(REPO, dir, bin), dir && path.resolve(dir, bin)]) {
    const b = f && fs.existsSync(f) ? from(f, (size) => size >= a.off + a.size, (read) => areaSource(read, areas).read(addr, n)) : null;
    if (b) return b;
  }
  return null;
}
// The main code block's container tail (env.romTail; src/lab/menu.mjs S-FWVERSION: the version the camera shows), 32
// bytes, or null where neither the tail provisioning keeps (src/fw/models.mjs tailPath) nor the model's .BIN (its path
// in BLOBS.sha256, else $OM_FW_DIR) is on disk: the camera then says version 0.0, and the session's log says why. From
// either it is taken only if it is the tail of the stock block in unpacked/<code> (src/fw/olyfw.mjs isTailOf: the
// container's checksum over that block); another file there throws.
let romTail;
export const ROM_TAIL = path.join(REPO, tailPath(MODEL_INFO));
export function loadRomTail() {
  if (romTail !== undefined) return romTail;
  const dir = process.env.OM_FW_DIR, rel = binPin(MODEL_INFO)?.rel;
  const file = [ROM_TAIL, rel && path.join(REPO, rel), dir && path.resolve(REPO, dir, MODEL_INFO.bin), dir && path.resolve(dir, MODEL_INFO.bin)].find((f) => f && fs.existsSync(f));
  if (!file) return (romTail = null);
  const tail = file === ROM_TAIL ? readBytes(file) : binTail(file);
  if (!isTailOf(tail, readBytes(ORIGINAL))) throw new Error(`${file}: its main code block's tail is not that of ${path.relative(REPO, ORIGINAL)} (the container's checksum over the block)`);
  return (romTail = tail);
}
// the 32 bytes after the first block's body of a .BIN container
function binTail(file) {
  const fd = fs.openSync(file, 'r');
  const read = (at) => { const u = new Uint8Array(32); fs.readSync(fd, u, 0, 32, at); return u; };
  try { return read(32 + parseHead(read(0)).len); } finally { fs.closeSync(fd); }
}
// The whole NAND from the model's .BIN (its path in BLOBS.sha256, fw/ or fw/old/, else $OM_FW_DIR/<its name>; checked
// against its BLOBS.sha256 pin), for a session that reads a record the extract does not keep (one above 64 KiB that
// is no image and src/fw/nand.mjs keptResources does not name), and for a test of the extract against it: the
// container's blocks in the NAND window as nandSource serves them (src/fw/nand.mjs; H-RESINIT still takes the resource
// block's body from env.resBlock). Null on a body without that extract, unless any is set: --c3d model asks for it on
// bodies that have none (src/lab/c3dnative.mjs). A missing or other .BIN throws.
let nandBin;
export async function loadNandBin({ any = false } = {}) {
  if (nandBin !== undefined) return nandBin;
  if (!NAND && !any) return null;
  const { walk } = await import('../../src/fw/olyfw.mjs');
  const { nandSource } = await import('../../src/fw/nand.mjs');
  const pin = binPin(MODEL_INFO);
  if (!pin) throw new Error(`${MODEL_INFO.bin}: no BLOBS.sha256 pin for the .BIN`);
  const file = [path.join(REPO, pin.rel), process.env.OM_FW_DIR && path.join(path.resolve(REPO, process.env.OM_FW_DIR), MODEL_INFO.bin), process.env.OM_FW_DIR && path.resolve(process.env.OM_FW_DIR, MODEL_INFO.bin)].find((f) => f && fs.existsSync(f));
  if (!file) throw new Error(`${MODEL_INFO.bin}: not in ${pin.rel} nor $OM_FW_DIR (the whole NAND is read from the .BIN)`);
  const h = sha256(readBytes(file));
  if (h !== pin.sha256) throw new Error(`${file}: sha256 ${h.slice(0, 16)}..., BLOBS.sha256 pins ${pin.sha256.slice(0, 16)}...`);
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size;
  const read = (off, len) => { const b = new Uint8Array(len); fs.readSync(fd, b, 0, len, off); return b; };
  return (nandBin = nandSource(read, (await walk(read, size)).blocks));
}
// The sub-CPU's own image for OM_EMU_SCPU=native (src/lab/scpum4.mjs; src/fw/models.mjs scpu_lle): the body's SCPU
// block from unpacked/<code>, or without it from the .BIN (fw/, else $OM_FW_DIR; the block's name gives its offset),
// refused when it is not the one scpu_lle pins; null on a body without one (its lab keeps S-SCPUDEV). bin/fetch-fw.mjs
// makes only the main and resource blocks; a full unpack makes this one (BLOBS.md).
let scpuImage;
export function loadScpuImage() {
  if (scpuImage !== undefined) return scpuImage;
  const lle = MODEL_INFO.scpu_lle;
  if (!lle) return (scpuImage = null);
  const dir = process.env.OM_FW_DIR, bin = MODEL_INFO.bin, unpacked = path.join(REPO, scpuPath(MODEL_INFO));
  const file = [unpacked, path.join(REPO, 'fw', bin), ...(dir ? [path.resolve(REPO, dir, bin), path.resolve(dir, bin)] : [])].find((f) => fs.existsSync(f));
  if (!file) throw new Error(`${unpacked}: no SCPU block, and no ${bin} in fw/ or $OM_FW_DIR to read it from (every block: BLOBS.md, tools/olyfw.py --dump)`);
  const b = file === unpacked ? readBytes(file) : binBlock(file, parseInt(/^blk([0-9a-f]{8})\./.exec(lle.block)[1], 16)), h = sha256(b);
  if (h !== lle.sha256) throw new Error(`${file}: sha256 ${h.slice(0, 16)}..., src/fw/models.mjs scpu_lle pins ${lle.sha256.slice(0, 16)}...`);
  return (scpuImage = b);
}
// the body of the block at offset `off` of a .BIN container, descrambled (src/fw/olyfw.mjs)
function binBlock(file, off) {
  const fd = fs.openSync(file, 'r');
  const read = (at, len) => { const u = new Uint8Array(len); if (fs.readSync(fd, u, 0, len, at) !== len) throw new Error(`${file}: ends inside the block at 0x${off.toString(16)}`); return u; };
  try { const head = { off, ...parseHead(read(off, 32)) }; return decodeBlock(read(off, 64 + head.len), head).data; } finally { fs.closeSync(fd); }
}
// A lab env's sub-CPU: with OM_EMU_SCPU=native, on a body that gives scpu_lle, its own firmware (env.scpu, scpuImage, ScpuM4)
export const scpuEnv = () => (process.env.OM_EMU_SCPU === 'native' && MODEL_INFO.scpu_lle ? { scpu: 'native', scpuImage: loadScpuImage(), ScpuM4 } : {});
// A lab env's strict mode: with OM_STRICT=1 or cache, one log for that env's labs (src/lab/strict.mjs), and what the
// logs of the process hold as `strict:` lines on stderr at its exit, for the tools whose output has no place for it: each
// log with a new site, else the first. A worker says its own (host/labworker.mjs)
const strictLogs = [];
function sayStrict() {
  const docs = strictLogs.map((l) => l.doc()), found = docs.filter((d) => d.findings.length);
  for (const d of found.length ? found : docs.slice(0, 1)) process.stderr.write(`${strictLine(d)}\n`);
}
export function strictEnv() {
  if (!strictOn(undefined, process.env)) return {};
  const strict = new StrictLog({ model: MODEL, cache: strictCache(undefined, process.env) });
  if (isMainThread && strictLogs.push(strict) === 1) process.once('exit', sayStrict);
  return { strict };
}

// The env of src/lab (HLE, OsdLab, Simulator): the image, sha256, and no session (beginSession absent) unless a tracer
// installed one with traceLabs (bin/checktrace.mjs: beginSession(lab), slice), so every lab a check creates is traced.
let TRACE = null;
export function traceLabs(fields) { TRACE = fields; }
// A check's session function returned a value (check_menu's run_lab and g2_session, check_nav's
// run_script, run_long_wait and run_language): bin/checktrace.mjs appends it as a 'result' event to the current lab's
// trace; nothing happens unless a tracer installed onResult.
export function resultHook(fn, value) { if (TRACE && TRACE.onResult) TRACE.onResult(fn, value); }
// extra.machine adds to the run's machine options (envMachine()); extra.rom replaces the run-time image. With
// OM_EMU_SCPU=native the sub-CPU's image too (scpuEnv), with OM_STRICT the strict mode's log (strictEnv).
export function labEnv(extra = {}) {
  const { machine = {}, ...rest } = extra;
  return { createHash, ...(TRACE ?? {}), ...scpuEnv(), ...strictEnv(), ...rest, rom: rest.rom ?? loadImage(), machine: { ...envMachine(), ...machine } };
}

// The machine options of a run (src/lab/sim.mjs env.machine): OM_MACHINE, white-space separated NAME=VALUE pairs,
// mutant=N (a negative control, a non-negative integer), oneInsn=0|1 (the one-instruction mode) and
// time=machine|lab (machine-owned time,
// createMachine's default since 2026-12-03, or lab time, the time option null; src/dev/sched.mjs). Parsed and checked
// at the first use; formatMachine writes the same form for a child's environment. With OM_COVERAGE set, also the
// realm's coverage collector (checks/lib/coverage.mjs).
let MACHINE = null;
export function envMachine() { return MACHINE ??= { ...parseMachine(process.env.OM_MACHINE ?? ''), ...coverageOption() }; }
export function parseMachine(text) {
  const out = {};
  for (const item of text.split(/\s+/).filter(Boolean)) {
    const m = /^(mutant|oneInsn|time)=(.*)$/.exec(item);
    if (m && m[1] === 'mutant' && /^\d+$/.test(m[2])) out.mutant = Number(m[2]);
    else if (m && m[1] === 'time' && (m[2] === 'machine' || m[2] === 'lab')) out.time = m[2] === 'lab' ? null : {};
    else if (m && m[1] === 'oneInsn' && (m[2] === '0' || m[2] === '1')) out.oneInsn = m[2] === '1';
    else throw new UsageError(`OM_MACHINE: ${item}: mutant=N, oneInsn=0|1 or time=machine|lab`);
  }
  return out;
}
export const formatMachine = ({ mutant, oneInsn, time }) => [...(mutant !== undefined ? [`mutant=${mutant}`] : []),
  ...(oneInsn !== undefined ? [`oneInsn=${oneInsn ? 1 : 0}`] : []),
  ...(time !== undefined ? [`time=${time === null ? 'lab' : 'machine'}`] : [])].join(' ');

// A check's exit: SystemExit(code) exits with code, SystemExit(message) prints the message on stderr and exits 1.
export class SystemExit extends Error {
  constructor(code) { super(typeof code === 'string' ? code : `exit ${code}`); this.code = code; }
}

// Run a check's main(): its return value is the exit status. A SystemExit exits as above; a UsageError (checks/lib/
// args.mjs) prints 'name: message' and the usage line, exit 2; any other uncaught error prints its stack and notes,
// exit 1.
export function runMain(name, main) {
  let rc;
  try {
    rc = main(process.argv.slice(2));
    if (rc instanceof Promise) {                 // an async main (a check that imports its reference late)
      rc.then((v) => { process.exitCode = v ?? 0; }, (e) => { process.exitCode = exitFor(name, e); });
      return;
    }
  } catch (e) {
    rc = exitFor(name, e);
  }
  process.exitCode = rc ?? 0;
}
export function exitFor(name, e) {
  if (e instanceof SystemExit) {
    if (typeof e.code !== 'string') return e.code ?? 0;
    process.stderr.write(e.code + '\n');
    return 1;
  }
  if (e instanceof UsageError) {
    process.stderr.write(`${name}: ${e.message}\n${e.usage ? `${e.usage}\n` : ''}`);
    return 2;
  }
  process.stderr.write(`${stackOf(e)}\n`);
  return 1;
}
