// The keeper of src/fw/rules.mjs on node: the image rules' answers in one file per model, emu/out/rules/<model>-<key>.bin,
// key over the image's digest, node's V8 (the file is v8.serialize's) and every source a rule can use, so a changed rule
// or another image starts an empty file, and the model's older files go. An answer comes back as a new object at each ask, as the rule's own would. A rule
// that throws is not kept. The file is read at the first ask and written at the process's exit when there is a new
// answer; two processes that write at once each leave a whole file. OM_RULES=off keeps nothing.
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isMainThread } from 'node:worker_threads';
import { keepRules } from '../src/fw/rules.mjs';

const EMU = fileURLToPath(new URL('../', import.meta.url));
// what an answer depends on beside the image and the key's arguments: whole directories, not a list of the files that
// hold a rule today, which would keep an old answer after a rule is moved to another file (test_rulestore.mjs)
const SOURCES = ['src/fw', 'src/lab', 'src/util', 'src/core'], KEEP = 3;
export const ruleSources = () => SOURCES.flatMap((d) => fs.readdirSync(path.join(EMU, d)).filter((f) => f.endsWith('.mjs')).sort().map((f) => `${d}/${f}`));
export const rulesDir = () => path.join(EMU, 'out', 'rules');

// (sources, dir: a test's own; the answer's save is what the process's exit calls)
export function armRules(image, imageSha, model, { sources = ruleSources().map((f) => path.join(EMU, f)), dir = rulesDir() } = {}) {
  if (process.env.OM_RULES === 'off') return null;
  let map = null, file = null, fresh = false;
  const open = () => {
    const h = createHash('sha256').update(`${imageSha} ${image.length} ${process.versions.v8}\n`);
    for (const f of sources) h.update(`${path.basename(f)}\n`).update(fs.readFileSync(f));
    file = path.join(dir, `${model}-${h.digest('hex').slice(0, 16)}.bin`);
    try { map = v8.deserialize(fs.readFileSync(file)); } catch { map = new Map(); }        // none yet, or half a file
    if (!(map instanceof Map)) map = new Map();
    process.on('exit', save);
  };
  const save = () => {
    if (!fresh) return;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${file}.tmp-${process.pid}${isMainThread ? '' : 'w'}`;
      fs.writeFileSync(tmp, v8.serialize(map));
      fs.renameSync(tmp, file); fresh = false;
      const age = (f) => fs.statSync(path.join(dir, f)).mtimeMs;
      const old = fs.readdirSync(dir).filter((f) => f.startsWith(`${model}-`) && f.endsWith('.bin')).sort((a, b) => age(b) - age(a));
      for (const f of old.slice(KEEP)) fs.rmSync(path.join(dir, f), { force: true });
    } catch { /* no place to keep them: the next process scans again */ }
  };
  keepRules({
    image,
    of(key, compute) {
      if (map === null) open();
      const kept = map.get(key);
      if (kept !== undefined) return v8.deserialize(kept);
      const value = compute();
      map.set(key, v8.serialize(value)); fresh = true;
      return value;
    },
  });
  return save;
}
