// bin/port.mjs's cache of cross-build maps (emu/out/port-cache, or OM_PORT_CACHE): its file names and which files to
// evict, as pure functions of a directory listing (bin/port.mjs reads the directory and removes the files).
//   <name>-<key>.json       a map (src/fw/xmap.mjs buildMap) for one seed list: key over the two images, their bases,
//                           the seeds in their order and xmap.mjs
//   <name>-<key>.memo.json  the searches' memo for the two images (buildMap memo): key over the images, their bases and
//                           xmap.mjs, not the seeds, so a new seed list rebuilds its map from it in seconds
//   <file>.tmp-<pid>        a file being written (renamed to <file> when complete, so a reader never sees half of one)
// <name> is the map's: a body (E146) or a chained port's leg (E144-E148). <key> is 16 hex digits.

const FILE = /^(.+)-([0-9a-f]{16})(\.memo)?\.json(?:\.tmp-\d+)?$/;
export const cacheFile = (name, key, kind) => `${name}-${key.slice(0, 16)}${kind === 'memo' ? '.memo' : ''}.json`;
// {name, key, kind: 'map' or 'memo', tmp} of a cache file name, or null for any other name
export function parseCacheFile(f) {
  const m = FILE.exec(f);
  return m ? { name: m[1], key: m[2], kind: m[3] ? 'memo' : 'map', tmp: !f.endsWith('.json') } : null;
}
// The files of one name and kind to remove: all but the newest `keep` (by mtime; bin/port.mjs touches a file it
// reads, so this is the ones last used), never `current` (the one just written or read) and never one changed within
// graceMs (another port run may have just written it, or be about to read it), and the temporary files older than
// staleMs (a run that ended before its rename). files: [{file, mtimeMs}], the directory's.
export function toEvict(files, { name, kind, keep, now, graceMs = 10 * 60e3, staleMs = 24 * 3600e3, current = null }) {
  if (!Number.isInteger(keep) || keep < 1) throw new Error(`src/fw/portcache.mjs: keep ${keep} is not a whole number of at least 1`);
  const mine = files.map((f) => ({ ...f, p: parseCacheFile(f.file) })).filter((f) => f.p && f.p.name === name && f.p.kind === kind);
  const done = mine.filter((f) => !f.p.tmp).sort((x, y) => y.mtimeMs - x.mtimeMs || (x.file < y.file ? -1 : 1));
  const out = done.slice(keep).filter((f) => f.file !== current && now - f.mtimeMs > graceMs);
  const stale = mine.filter((f) => f.p.tmp && now - f.mtimeMs > staleMs);
  return [...out, ...stale].map((f) => f.file);
}
// every name and kind in a listing (bin/port.mjs prune)
export function cacheGroups(files) {
  const g = new Map();
  for (const { file } of files) { const p = parseCacheFile(file); if (p) g.set(`${p.kind} ${p.name}`, { name: p.name, kind: p.kind }); }
  return [...g.values()];
}
