// The files of a session's log that a --replay reads together or that grow by appending: <stem>.jsonl, an entry per
// line as the session runs, and its companions, what the session started from (src/lab/player.mjs replayNvramRecord,
// replayCarried, replayCardOut), each written only when there is something to say. In a directory used before (--out
// again) an earlier run's would go on in this run's log: its inputs before this run's, and a replay of the .jsonl from
// the earlier run's kept settings. A new log therefore starts by removing them; <stem>.json is written whole at the
// end. Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';

const PARTS = ['jsonl', 'nvram.json', 'carried.json', 'card.json'];
// throws the first file system error other than a missing file, its message naming the file
export function clearLog(dir, stem) {
  for (const p of PARTS) {
    try { fs.unlinkSync(path.join(dir, `${stem}.${p}`)); } catch (e) { if (e.code !== 'ENOENT') throw new Error(`cannot clear ${stem}.${p} (${e.code ?? e.message})`); }
  }
}
// bin/play.mjs's log in dir, as the Player's env.logSink: cleared at its first write and not before it, since a
// --replay reads its log, which may be the one in dir, before the first session opens. A failed write is dropped, as
// flush_log / write_log
export function logSink(dir, stem = 'session') {
  let fresh = true;
  return (name, text) => {
    try {
      if (fresh) { fresh = false; clearLog(dir, stem); }
      if (name === `${stem}.jsonl`) fs.appendFileSync(path.join(dir, name), text);
      else fs.writeFileSync(path.join(dir, name), text);
    } catch { /* dropped */ }
  };
}
