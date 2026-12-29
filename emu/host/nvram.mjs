// The camera's non-volatile state for a node-hosted lab (env.nvram, src/lab/menu.mjs S-NVRAM): the settings stores' flash
// images the firmware saves (M, the user settings, and E), the SCPU window's backed-up words (the clock signature 0x00
// and the B store 0x08..0x3c) and the sub-CPU's own memory (src/lab/scpudev.mjs ScpuMemory: its RTC's date as an
// offset from the host's local time, the status a get would answer, its backup registers by number), kept in one JSON
// file between sessions (the document of src/lab/nvramdoc.mjs), and the host's local time for the clock.
// bin/play.mjs keeps it by default, one file per model (nvramChoice); node-only (host/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeFileAtomic, TMP_NAME } from './atomic.mjs';
import { nvramDecode, nvramSave, nvramSaveAreas, nvramSaveScpu, nvramSaveScpuMemory, hostNow } from '../src/lab/nvramdoc.mjs';

// A save that fails (no space left, a directory that cannot be written, a file that no longer parses) is reported to
// note(text), once per reason, and the session runs on, as web/nvram.mjs's does: the saves come out of the firmware's
// own flash write (src/lab/menu.mjs _s_nand_write) and the sub-CPU's memory (src/lab/scpudev.mjs), where a host error
// would stop the player. The document then stays here whole: load() and doc() answer it, and the next save, or flush()
// at the player's end, writes it. A file that cannot be read is never written over.
export function fileNvram(file, { note = () => {} } = {}) {
  let last = null, unsaved = null, told = null;        // the document as last read or saved, the one the file lacks, the reason told
  const read = () => {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  };
  const write = (j) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomic(file, JSON.stringify(j));
  };
  const current = () => (last = unsaved ?? read());
  // the write of j, or why it failed (null: done)
  const put = (j) => {
    try { read(); write(j); } catch (e) {
      if (e instanceof TypeError || e instanceof ReferenceError) throw e;     // a bug, not the disk
      unsaved = last = j;
      const why = `the settings were not kept in ${file}: ${e.message}`;
      if (why.replace(TMP_NAME, '') !== told) { told = why.replace(TMP_NAME, ''); note(`${why} (the camera runs on; written with its next save, or at the end)`); }
      return why;
    }
    unsaved = told = null;
    last = j;
    return null;
  };
  const save = (edit) => {
    let j;
    try { j = current(); } catch { j = last; }         // (put meets the same error and reports it)
    put(edit(j));
  };
  return {
    file,
    // the document as the file holds it, or the one it did not take; null (none yet)
    doc: current,
    // {M, E: Uint8Array or null, areas, scpu: {offset: word} or null, clock_offset, clock_status, scpu_words: {index: word}},
    // or null for a camera that never saved; a file of another model is refused
    load() { return nvramDecode(current(), file); },
    // the sub-CPU's memory {clock_offset: its RTC's date less the host's local time in seconds, clock_status, words: the backup registers}
    saveScpuMemory(m) { save((j) => nvramSaveScpuMemory(j, m)); },
    save(name, data) { save((j) => nvramSave(j, name, data)); },
    // the flash blocks of the stores' banks a write changed (src/lab/nvareas.mjs)
    saveAreas(changes) { save((j) => nvramSaveAreas(j, changes)); },
    saveScpu(words) { save((j) => nvramSaveScpu(j, words)); },
    // the player's end: a document the file did not take is tried once more; why it is still not kept, or null
    flush() { return unsaved === null ? null : put(unsaved); },
    now: hostNow,
  };
}

// The player's default place for a model's state: ~/.om-emu/nvram-<model>.json; for patched firmware (--patch,
// --main) the build's own, ~/.om-emu/nvram-<model>-<the first 8 hex digits of its main code block's sha256>.json, so
// that a patched build and the stock one never load each other's state
export const nvramDefault = (model, build = null) => path.join(os.homedir(), '.om-emu', `nvram-${model}${build ? `-${build.slice(0, 8)}` : ''}.json`);

// bin/play.mjs's choice (host/playcli.mjs): arg, the --nvram value (on, off or a file) or null; env, OM_EMU_NVRAM (the
// same values; empty is unset); --nvram wins over OM_EMU_NVRAM, which wins over the default, on. unsupported: why this
// model cannot keep its state (src/lab/menu.mjs nvramUnsupported) or null; scpuNative: OM_EMU_SCPU=native on a body
// with the sub-CPU's own firmware (its backup domain is not kept, menu.mjs scpu_m4); replay: --replay is given, whose
// log decides (src/lab/player.mjs); build: patched firmware's main code block sha256 (null for stock), which keys the
// default file (nvramDefault). Returns {file (null: not kept), explicit (asked for by --nvram or OM_EMU_NVRAM, not
// by the default), custom (a file named, not the model's own), source (--nvram, OM_EMU_NVRAM or null), line (the
// startup line; null under --replay, whose line host/playcli.mjs writes from the log), envIgnored (--replay with
// OM_EMU_NVRAM set)}, or {refuse: the reason to stop before the server starts}.
export function nvramChoice({ arg, env, model, unsupported = null, scpuNative = false, replay = false, build = null }) {
  const source = arg !== null && arg !== undefined ? '--nvram' : env ? 'OM_EMU_NVRAM' : null;
  const value = source === '--nvram' ? arg : source ? env : 'on';
  if (value === '') return { refuse: '--nvram: on, off or a file' };
  if (replay) {
    if (source === '--nvram') return { refuse: '--nvram with --replay: a replay starts from the kept state its log records (or from a blank camera), never from a file' };
    return { file: null, explicit: false, custom: false, source, line: null, envIgnored: source !== null };
  }
  if (value === 'off') return { file: null, explicit: true, custom: false, source, line: `play: settings not kept (${source} off): a blank camera at each start (S-SETSAVE)` };
  const file = value === 'on' ? nvramDefault(model, build) : path.resolve(value), explicit = source !== null, custom = value !== 'on';
  const off = unsupported ?? (scpuNative ? 'OM_EMU_SCPU=native: the sub-CPU\'s own backup domain (its RTC and backup registers) is not kept between sessions' : null);
  if (off !== null) {
    if (explicit) return { refuse: `${source} ${value}: ${off}` };
    return { file: null, explicit: false, custom: false, source, line: `play: settings not kept on ${model}: ${off} (S-SETSAVE)` };
  }
  const own = build && value === 'on' ? `, the patched build's own file (its main code block's sha256 ${build.slice(0, 8)}...)` : '';
  return { file, explicit, custom, source, line: `play: settings and clock kept in ${file} (S-NVRAM${own}; --nvram off for a blank camera)` };
}
