// A host file written whole or not at all (host/nvram.mjs, host/card.mjs, host/firmware.mjs, bin/card.mjs): the
// bytes go to a temporary file beside it, then a rename puts it in place, so a reader (another process, or the next
// session) sees the old file or the new one, never a part. The temporary name carries the process id and a counter,
// so two processes (or two writes in one) saving the same file never share one; a failed write removes its temporary
// file and throws the write's error. A symbolic link is followed, as a read of it is: the file it names is replaced,
// not the link. Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';

// The file a path names, its symbolic links followed (the last name's: a rename follows the directories' by itself),
// also when there is no such file yet
export function linkTarget(file) {
  let f = file;
  for (let i = 0; i < 40; i++) {
    let to;
    try { to = fs.readlinkSync(f); } catch { return f; }       // no link, or no file
    f = path.resolve(fs.realpathSync(path.dirname(f)), to);
  }
  throw Object.assign(new Error(`ELOOP: too many symbolic links, '${file}'`), { code: 'ELOOP' });
}

// A file of byte arrays, one after another; node writes at most 2^31 - 1 bytes in one call
export function writeFileParts(file, parts) {
  const fd = fs.openSync(file, 'w');
  try {
    for (const part of parts) for (let o = 0; o < part.length;) o += fs.writeSync(fd, part, o, Math.min(part.length - o, 0x7fffffff));
  } finally { fs.closeSync(fd); }
}

// a temporary name's end, another at each write: a message without it is the same for the same failure
export const TMP_NAME = /\.\d+\.\d+\.tmp/g;
let seq = 0;
// data: a string, bytes, or an iterable of byte arrays (writeFileParts)
export function writeFileAtomic(file, data) {
  const to = linkTarget(file), tmp = `${to}.${process.pid}.${++seq}.tmp`;
  try {
    if (typeof data === 'string' || ArrayBuffer.isView(data)) fs.writeFileSync(tmp, data); else writeFileParts(tmp, data);
    fs.renameSync(tmp, to);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* the error thrown is the write's */ }
    throw e;
  }
}
