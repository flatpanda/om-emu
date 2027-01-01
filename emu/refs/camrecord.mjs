// Records of what a real camera did, in one form for every body and mod, and their comparison with the same
// measurements taken in the lab. docs/camera-records.md is the guide. This module imports nothing.
//   {format: 'camera-record-1', id, on: 'camera' | 'emulator', body: 'E148', firmware: '1.1', build: null | {name,
//    sha256?}, date: 'YYYY-MM-DD', source, setup: {name: text}, observations: [...], notes?}
// build is the modification that ran (null: stock), source where the raw log or report is. An observation is
//   {name, kind: 'number', unit, values: [...], resolution, from?, line?, after?, note?}   one value a run
//   {name, kind: 'text', values: [...], from?, note?}
// resolution is the step the instrument counts in. line and after are regular expressions of the log lines a number was
// read from (readLog): the lab's log is read by the same ones. A value a run did not give is null, not left out.
// An unknown field is refused, so a serial number, an owner's name or a place has no field to go in.
export class RecordError extends Error {}
export const FORMAT = 'camera-record-1';
const TOP = ['format', 'id', 'on', 'body', 'firmware', 'build', 'date', 'source', 'setup', 'observations', 'notes'];
const OBS = { number: ['name', 'kind', 'unit', 'values', 'resolution', 'from', 'line', 'after', 'note'], text: ['name', 'kind', 'values', 'from', 'note'] };
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const isText = (s) => typeof s === 'string' && s.trim() !== '';

export function checkRecord(r, where = 'record') {
  const no = (m) => { throw new RecordError(`${where}: ${m}`); };
  const known = (o, keys, at) => { for (const k of Object.keys(o)) if (!keys.includes(k)) no(`${at}field ${JSON.stringify(k)} is not one this format has`); };
  if (!isObj(r)) no('not an object');
  if (r.format !== FORMAT) no(`format ${JSON.stringify(r.format)}: ${FORMAT} is the one read`);
  known(r, TOP, '');
  for (const k of ['id', 'firmware', 'source']) if (!isText(r[k])) no(`${k}: a text is needed`);
  if (!['camera', 'emulator'].includes(r.on)) no("on: 'camera' or 'emulator'");
  if (typeof r.body !== 'string' || !/^E\d{3}$/.test(r.body)) no(`body ${JSON.stringify(r.body)}: a model code such as E148`);
  if (typeof r.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(r.date)) no('date: YYYY-MM-DD');
  if (!('build' in r)) no('build: null for stock firmware, or {name, sha256?}');
  if (r.build !== null) {
    if (!isObj(r.build) || !isText(r.build.name)) no('build: null, or an object with a name');
    known(r.build, ['name', 'sha256'], 'build: ');
    if ('sha256' in r.build && !(typeof r.build.sha256 === 'string' && /^[0-9a-f]{64}$/.test(r.build.sha256))) no('build: sha256 is not 64 hex digits, lower case');
  }
  if (!isObj(r.setup) || !Object.values(r.setup).every(isText)) no('setup: an object of texts ({} if nothing was noted)');
  if ('notes' in r && !isText(r.notes)) no('notes: a text');
  if (!Array.isArray(r.observations) || !r.observations.length) no('no observations');
  const names = new Set();
  for (const [n, o] of r.observations.entries()) {
    const at = `observation ${n}${isObj(o) && isText(o.name) ? ` (${o.name})` : ''}: `;
    if (!isObj(o) || !isText(o.name)) no(`${at}a name is needed`);
    if (names.has(o.name)) no(`${at}the name is used twice`);
    names.add(o.name);
    if (!Object.hasOwn(OBS, o.kind)) no(`${at}kind is 'number' or 'text'`);
    known(o, OBS[o.kind], at);
    for (const k of ['from', 'line', 'after', 'note']) if (k in o && !isText(o[k])) no(`${at}${k}: a text`);
    for (const k of ['line', 'after']) if (k in o) try { new RegExp(o[k]); } catch { no(`${at}${k} is not a regular expression`); }
    const good = o.kind === 'number' ? Number.isFinite : isText;
    if (!Array.isArray(o.values) || !o.values.length || !o.values.every((v) => v === null || good(v))) no(`${at}values: a list of ${o.kind}s, null for a run without one`);
    if (o.values.every((v) => v === null)) no(`${at}no run gave a value`);
    if (o.kind === 'number') {
      if (!isText(o.unit)) no(`${at}unit: a text (ms, mm, EV; 'count' for a plain number)`);
      if (!Number.isFinite(o.resolution) || o.resolution < 0) no(`${at}resolution: a number, 0 if the value is exact`);
    }
  }
  return r;
}

// A log's lines as runs: [[{ms, text}, ...], ...]. 'omkit' is OMKit core's CORE.LOG: "<ms> <level letter> <text>", a run
// starting at the line with the core's banner. Lines of another shape, and those before a banner, belong to no run.
export function readLog(text) {
  const runs = [];
  for (const l of text.split(/\r?\n/)) {
    const m = /^ *(\d+) [A-Z] (.*)$/.exec(l);
    if (!m) continue;
    if (/^=+ OMKit core /.test(m[2])) runs.push([]);
    runs.at(-1)?.push({ ms: Number(m[1]), text: m[2] });
  }
  return runs;
}
// The time of each run's first line that matches `line`, counted from its first line before that matching `after`
// when that is given; null for a run without them.
export function timesOf(runs, { line, after = null }) {
  const re = new RegExp(line), from = after === null ? null : new RegExp(after);
  return runs.map((run) => {
    const a = from === null ? -1 : run.findIndex((l) => from.test(l.text));
    if (from !== null && a < 0) return null;
    const b = run.findIndex((l, i) => i > a && re.test(l.text));
    return b < 0 ? null : run[b].ms - (from === null ? 0 : run[a].ms);
  });
}
// A record's log-read numbers measured again in another log: the emulator's record to compare with it.
export function measureLike(record, text, { id, on = 'emulator', source, date, build = record.build, setup = {} }) {
  const runs = readLog(text);
  if (!runs.length) throw new RecordError(`${source}: no run in the log (no OMKit core banner)`);
  const observations = record.observations.filter((o) => o.kind === 'number' && o.line).map((o) => ({ ...o, values: timesOf(runs, o) })).filter((o) => o.values.some((v) => v !== null));
  if (!observations.length) throw new RecordError(`${source}: none of ${record.id}'s lines is in the log`);
  for (const o of observations) delete o.note;
  return checkRecord({ format: FORMAT, id, on, body: record.body, firmware: record.firmware, build, date, source, setup, observations }, source);
}

// The emulator's record against the camera's: per camera observation 'match', 'differs' or 'missing' (not measured in
// the lab, never a pass). A number matches when every lab value lies within the camera's own spread, widened by both
// resolutions and by the tolerance the caller chose for that unit ({ms: 20}); a unit without one gets none. A text
// matches when the camera gave it in some run.
export function compareRecords(camera, lab, { tolerance = {} } = {}) {
  checkRecord(camera, 'the camera record'); checkRecord(lab, 'the emulator record');
  if (camera.on !== 'camera' || lab.on !== 'emulator') throw new RecordError(`a camera record and an emulator record are compared, in that order: got ${camera.on} and ${lab.on}`);
  for (const k of ['body', 'firmware']) if (camera[k] !== lab[k]) throw new RecordError(`${k}: the camera record has ${camera[k]}, the emulator record ${lab[k]}`);
  const b = (r) => JSON.stringify(r.build === null ? null : [r.build.name, r.build.sha256 ?? null]);
  if (b(camera) !== b(lab)) throw new RecordError(`build: the camera record has ${b(camera)}, the emulator record ${b(lab)}`);
  const rows = camera.observations.map((c) => {
    const l = lab.observations.find((o) => o.name === c.name);
    if (!l) return { name: c.name, result: 'missing' };
    if (l.kind !== c.kind || l.unit !== c.unit || l.line !== c.line || l.after !== c.after) throw new RecordError(`${c.name}: the two records measure different things under this name`);
    const seen = c.values.filter((v) => v !== null), got = l.values.filter((v) => v !== null);
    const gaps = l.values.length - got.length;
    if (c.kind === 'text') return { name: c.name, result: !gaps && got.every((v) => seen.includes(v)) ? 'match' : 'differs', camera: [...new Set(seen)], lab: [...new Set(got)], gaps };
    const slack = c.resolution + l.resolution + (tolerance[c.unit] ?? 0), lo = Math.min(...seen), hi = Math.max(...seen);
    return { name: c.name, result: !gaps && got.every((v) => v >= lo - slack && v <= hi + slack) ? 'match' : 'differs', unit: c.unit, camera: [lo, hi], runs: seen.length, lab: [Math.min(...got), Math.max(...got)], slack, gaps };
  });
  return { ok: rows.every((r) => r.result === 'match'), rows };
}
