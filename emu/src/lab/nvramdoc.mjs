// S-NVRAM's document (src/lab/menu.mjs): the camera's non-volatile state as the hosts keep it (host/nvram.mjs in a file,
// web/nvram.mjs in OPFS) and as a session log records it: {version: 1, model, M, E (the settings stores' flash images,
// base64), scpu (the SCPU window's backed-up words by offset), clock_offset, clock_status, scpu_words (the sub-CPU's
// memory, src/lab/scpudev.mjs ScpuMemory)}, and on E143, E146 and E147 areas: the flash blocks (128 KiB) of the stores'
// banks by address, each as its bytes in order, base64 or [value, count] for a run of one value; a block left out is
// erased (src/lab/nvareas.mjs; the firmware loads the stores from these). M and E go on being written beside them, for
// a version of the lab before the areas: a session here takes them only where they are newer. A document names its model and is refused by another; one without a
// model, written before the field existed, is taken and stamped at its next save on the bodies that kept a state then
// (UNSTAMPED) and refused elsewhere: E144's M image has E143's size, so its size alone would not tell it. Pure: no host
// APIs.
//   recordNvram(nv)   the Player's wrapper of a host's S-NVRAM: the same calls, plus the record of what each session
//                     started from (session.json's nvram, src/lab/player.mjs): {start, sessions: [{clock, doc?}]}, the
//                     document when the run began and, per session, the host's clock read at its start and, only
//                     where the host's document was not what this run's own saves left (another writer, a forget),
//                     that document; both without the passwords store E is known to hold (nvmask.mjs). start_factor:
//                     the start factor the run was given (A-BCUT, nvstate.mjs), where it was not 0
//   replayNvram(rec)  the same calls from such a record, in memory: --replay starts each session from what the
//                     recorded one started from, and never reads or writes the host's own state
import { bytesBase64, base64Bytes } from '../util/bytes.mjs';
import { MODEL } from '../fw/model.mjs';
import { ValueError } from './errors.mjs';

// the bodies S-NVRAM ran on while a document did not name its model
const UNSTAMPED = ['E143', 'E146', 'E147'];
const copy = (j) => (j === null || j === undefined ? null : JSON.parse(JSON.stringify(j)));
const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const AREA_BLOCK = 0x20000;
const RUN = 32;                       // the shortest run of one value kept as a pair
const fresh = (j) => j ?? { version: 1, model: MODEL };
const stamp = (j) => { j.model ??= MODEL; return j; };

// the document as the lab's load() answers it: {M, E: Uint8Array or null, areas: Map(address -> bytes) or null, scpu, clock_offset, clock_status,
// scpu_words}, or null for a camera that never saved; where names the place in a refusal
export function nvramDecode(j, where) {
  if (j === null || j === undefined) return null;
  if (!isDict(j)) throw new ValueError(`S-NVRAM ${where}: not a JSON object`);
  if (j.model !== undefined && j.model !== MODEL) throw new ValueError(`S-NVRAM ${where}: the state of a ${j.model}, not of this ${MODEL}`);
  if (j.model === undefined && !UNSTAMPED.includes(MODEL)) throw new ValueError(`S-NVRAM ${where}: names no model, as only ${UNSTAMPED.join(', ')} wrote it, not this ${MODEL}`);
  const bytes = (s, name) => {
    if (s === undefined || s === null) return null;
    const b = base64Bytes(s);
    if (b === null) throw new ValueError(`S-NVRAM ${where}: store ${name} is not base64`);
    return b;
  };
  return { M: bytes(j.M, 'M'), E: bytes(j.E, 'E'), areas: areasDecode(j.areas, where), scpu: j.scpu ?? null, clock_offset: j.clock_offset ?? 0, clock_status: j.clock_status ?? 0, scpu_words: j.scpu_words ?? {} };
}
// a block's bytes as the document keeps them, and back (null: not a block)
export function areaPack(b) {
  const out = [];
  let from = 0;
  const bytes = (to) => { if (to > from) out.push(bytesBase64(b.subarray(from, to))); };
  for (let i = 0; i < b.length;) {
    let e = i + 1;
    while (e < b.length && b[e] === b[i]) e++;
    if (e - i >= RUN) { bytes(i); out.push([b[i], e - i]); from = e; }
    i = e;
  }
  bytes(b.length);
  return out;
}
export function areaUnpack(list) {
  if (!Array.isArray(list)) return null;
  const out = new Uint8Array(AREA_BLOCK);
  let at = 0;
  for (const x of list) {
    const run = Array.isArray(x), b = run ? null : typeof x === 'string' ? base64Bytes(x) : null, n = run ? x[1] : b?.length;
    if (run ? x.length !== 2 || !Number.isInteger(x[0]) || x[0] < 0 || x[0] > 255 || !Number.isInteger(n) || n < 1 : b === null) return null;
    if (at + n > AREA_BLOCK) return null;
    if (run) out.fill(x[0], at, at + n); else out.set(b, at);
    at += n;
  }
  return at === AREA_BLOCK ? out : null;
}
function areasDecode(areas, where) {
  if (areas === undefined || areas === null) return null;
  if (!isDict(areas)) throw new ValueError(`S-NVRAM ${where}: areas is not an object`);
  return new Map(Object.entries(areas).map(([k, v]) => {
    const at = /^[0-9a-f]{8}$/.test(k) ? parseInt(k, 16) : NaN, b = areaUnpack(v);
    if (Number.isNaN(at) || at % AREA_BLOCK || b === null) throw new ValueError(`S-NVRAM ${where}: areas ${k} is not a flash block of ${AREA_BLOCK} bytes`);
    return [at, b];
  }));
}
// The saves, on a document (null: a new one); each returns the document
export function nvramSave(j, name, data) { j = stamp(fresh(j)); j[name] = bytesBase64(data); return j; }
// changes: [[block address, bytes or null (erased)]]
export function nvramSaveAreas(j, changes) {
  j = stamp(fresh(j));
  j.areas = { ...j.areas };
  for (const [at, b] of changes) { const k = at.toString(16).padStart(8, '0'); if (b === null || b.every((x) => x === 0xFF)) delete j.areas[k]; else j.areas[k] = areaPack(b); }
  return j;
}
export function nvramSaveScpu(j, words) { j = stamp(fresh(j)); j.scpu = { ...words }; return j; }
export function nvramSaveScpuMemory(j, m) {
  j = stamp(fresh(j));
  Object.assign(j, { clock_offset: m.clock_offset, clock_status: m.clock_status, scpu_words: { ...m.words } });
  return j;
}
// local time as seconds since 1970-01-01 00:00 (the SCPU clock word 0xe8 holds local time, 0x5012bf86)
export function hostNow() { const d = new Date(); return Math.floor(d.getTime() / 1000) - d.getTimezoneOffset() * 60; }

// nv: a host's S-NVRAM (doc, load, save, saveScpu, saveScpuMemory, now); onRecord(record): after each session's start
// is recorded. The lab calls load() once at each session's store init, then now() once (menu.mjs store_init).
// masked: a document as the record keeps it (src/lab/nvmask.mjs: without the passwords store E is known to hold);
// start_factor: player.mjs startFactorAsked's, null for 0
export function recordNvram(nv, onRecord = null, masked = (doc) => doc, start_factor = null) {
  let mirror = copy(nv.doc());
  const record = { start: masked(copy(mirror)), ...(start_factor !== null ? { start_factor } : {}), sessions: [] };
  const nvram = {
    file: nv.file,
    doc: () => nv.doc(),
    load() {
      const out = nv.load(), j = copy(nv.doc()), s = {};      // the host's load (a refused document records nothing)
      if (JSON.stringify(j) !== JSON.stringify(mirror)) { s.doc = masked(copy(j)); mirror = j; }
      record.sessions.push(s);
      return out;
    },
    save(name, data) { nv.save(name, data); mirror = nvramSave(mirror, name, data); },
    ...(nv.saveAreas ? { saveAreas(changes) { nv.saveAreas(changes); mirror = nvramSaveAreas(mirror, changes); } } : {}),
    saveScpu(words) { nv.saveScpu(words); mirror = nvramSaveScpu(mirror, words); },
    saveScpuMemory(m) { nv.saveScpuMemory(m); mirror = nvramSaveScpuMemory(mirror, m); },
    now() {
      const s = record.sessions.at(-1);
      if (!s || 'clock' in s) throw new Error('S-NVRAM: the clock read without a session load before it');
      s.clock = nv.now();
      onRecord?.(record);
      return s.clock;
    },
    ...(nv.pending ? { pending: () => nv.pending() } : {}),
  };
  return { nvram, record };
}

// A record as session.json keeps it, checked: the record, or a ValueError naming file
export function nvramRecord(rec, file) {
  const bad = (why) => new ValueError(`--replay ${file}: nvram ${why}`);
  if (!isDict(rec) || !Array.isArray(rec.sessions)) throw bad('is not {start, sessions: [...]}');
  if (rec.start !== null && !isDict(rec.start)) throw bad('start is not a document or null');
  if (rec.start_factor !== undefined && typeof rec.start_factor !== 'string') throw bad('start_factor is not a text');
  rec.sessions.forEach((s, i) => {
    if (!isDict(s) || !Number.isSafeInteger(s.clock)) throw bad(`session ${i + 1}: no integer clock`);
    if ('doc' in s && s.doc !== null && !isDict(s.doc)) throw bad(`session ${i + 1}: doc is not a document or null`);
  });
  return rec;
}

// A record's start factor against this run's (start_factor: startFactorAsked's): the reason to refuse the replay, or null.
// With another one the start stores another last power state (A-BCUT). rec null: the session kept nothing, so it had none
export function replayStartFactorRefusal(file, rec, start_factor) {
  const logged = rec?.start_factor ?? null;
  if (rec === null || logged === start_factor) return null;
  const said = (v) => (v === null ? 'no OM_EMU_START_FACTOR' : `OM_EMU_START_FACTOR=${v}`);
  return `--replay ${file}: the session ran with ${said(logged)}: refused with ${said(start_factor)} (${logged === null ? 'unset it' : 'set it the same'})`;
}

// where: the log, for the session line and a refusal
export function replayNvram(rec, where) {
  let j = copy(rec.start), k = 0, cur = null;
  return {
    file: where,
    doc: () => j,
    load() {
      cur = rec.sessions[k++] ?? null;
      if (cur === null) throw new ValueError(`S-NVRAM ${where}: the log records ${rec.sessions.length} session start(s) with the kept state, and the replay opened another`);
      if ('doc' in cur) j = copy(cur.doc);
      return nvramDecode(j, where);
    },
    save(name, data) { j = nvramSave(j, name, data); },
    saveAreas(changes) { j = nvramSaveAreas(j, changes); },
    saveScpu(words) { j = nvramSaveScpu(j, words); },
    saveScpuMemory(m) { j = nvramSaveScpuMemory(j, m); },
    now() {
      if (cur === null) throw new Error('S-NVRAM: the clock read without a session load before it');
      return cur.clock;
    },
  };
}
