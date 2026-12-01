// A host file written whole or not at all (host/nvram.mjs, host/card.mjs, host/firmware.mjs, bin/card.mjs): the
// bytes go to a temporary file beside it, then a rename puts it in place, so a reader (another process, or the next
// session) sees the old file or the new one, never a part. The temporary name carries the process id and a counter,
// so two processes (or two writes in one) saving the same file never share one; a failed write removes its temporary
// file and throws the write's error. Node-only (host/).
import fs from 'node:fs';

let seq = 0;
export function writeFileAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${++seq}.tmp`;
  try {
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* the error thrown is the write's */ }
    throw e;
  }
}
