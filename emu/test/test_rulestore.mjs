#!/usr/bin/env node
// The kept answers of the image rules (host/rulestore.mjs, src/fw/rules.mjs), no firmware needed: an answer is computed
// once and comes back equal and new at each ask, in the next process too; another image, a changed source or a file cut
// short starts again; every file with a rule is a source; of a model's files the newest three stay; a save with nothing
// new writes nothing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { ruleOf, keepRules } from '../src/fw/rules.mjs';
import { armRules, ruleSources } from '../host/rulestore.mjs';

const EMU = fileURLToPath(new URL('../', import.meta.url));
export function ruleStoreUnits() {
  let checks = 0; const bad = [], ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-rules-')), src = path.join(dir, 'rule.mjs'), out = path.join(dir, 'kept'), was = process.env.OM_RULES;
  const image = new Uint8Array(64), answer = () => ({ at: 0x50001234, list: [1, undefined, 3n], by: new Map([[1, new Set([2])]]) });
  let runs = 0;
  const ask = (img = image, key = 'a') => ruleOf(img, key, () => { runs++; return answer(); });
  const arm = (sha = 's1', model = 'T1') => armRules(image, sha, model, { sources: [src], dir: out });
  const count = (what, n, f) => { runs = 0; const v = f(); ok(runs === n, `${what}: the rule ran ${runs} times, not ${n}`); return v; };
  const kept = () => fs.readdirSync(out), date = (f, t) => fs.utimesSync(path.join(out, f), t, t), listeners = process.listeners('exit');
  try {
    delete process.env.OM_RULES;
    fs.writeFileSync(src, 'one');
    let save = arm();
    const [a, b] = count('two asks', 1, () => [ask(), ask()]);
    ok(isDeepStrictEqual(a, answer()) && isDeepStrictEqual(b, answer()), 'an answer is not the rule\'s');
    a.list.push(9); ok(isDeepStrictEqual(ask(), answer()), 'a caller\'s change of its answer reached the kept one');
    count('another key', 1, () => ask(image, 'b'));
    count('an image that is not armed', 2, () => { ask(new Uint8Array(64)); ask(new Uint8Array(64)); });
    save();
    arm(); count('the next process', 0, () => ask());
    save = arm('s2'); count('another image\'s digest', 1, () => ask()); save();
    fs.writeFileSync(src, 'two');
    save = arm(); count('a changed source', 1, () => ask()); save();
    fs.writeFileSync(src, 'one');
    for (const f of fs.readdirSync(out)) fs.truncateSync(path.join(out, f), 5);
    save = arm(); count('a file cut short', 1, () => ask()); save();
    arm(); count('after it', 0, () => ask());
    let threw = 0;
    for (let i = 0; i < 2; i++) try { ruleOf(image, 'throws', () => { runs++; throw new Error('no'); }); } catch { threw++; }
    ok(threw === 2, 'a rule that throws was kept');
    // (each file dated by hand, a second apart and in the past, so that the one being written is always the newest)
    const past = Date.now() / 1000 - 100;
    for (const f of kept()) date(f, past - 1);
    for (let i = 0; i < 5; i++) {
      const old = new Set(kept());
      fs.writeFileSync(src, `v${i}`); save = arm(); ask(); save();
      for (const f of kept()) if (!old.has(f)) date(f, past + i);
    }
    ok(kept().length === 3, `${kept().length} files kept for a model, not 3`);
    for (const v of ['v2', 'v3', 'v4']) { fs.writeFileSync(src, v); arm(); count(`${v}, one of the newest three`, 0, () => ask()); }
    fs.writeFileSync(src, 'v1'); arm(); count('v1, older than the newest three', 1, () => ask());
    save = arm('s1', 'T10'); ask(); save();
    ok(kept().filter((f) => f.startsWith('T1-')).length === 3, 'another model\'s file removed one of T1');
    // what the process's exit calls after a save: nothing to write, until there is a new answer
    const t10 = () => kept().filter((f) => f.startsWith('T10-')).length;
    for (const f of kept()) if (f.startsWith('T10-')) fs.rmSync(path.join(out, f));
    save(); ok(t10() === 0, 'a save without a new answer wrote a file');
    ask(image, 'b'); save(); ok(t10() === 1, 'a new answer after a save was not kept');
    arm('s1', 'T10'); count('both answers of the two saves', 0, () => { ask(); ask(image, 'b'); });
    process.env.OM_RULES = 'off'; keepRules(null);
    ok(arm() === null, 'OM_RULES=off arms a keeper'); count('OM_RULES=off', 2, () => { ask(); ask(); });
  } finally {
    keepRules(null); if (was === undefined) delete process.env.OM_RULES; else process.env.OM_RULES = was;
    for (const l of process.listeners('exit')) if (!listeners.includes(l)) process.off('exit', l);      // else it makes dir again
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // the sources: every module a file with a ruleOf() call reaches inside src/fw, src/lab, src/util and src/core
  const sources = new Set(ruleSources());
  for (const f of ['src/fw/ports.mjs', 'src/core/cpu.mjs', 'src/lab/drive.mjs', ...fs.readdirSync(path.join(EMU, 'src/fw')).filter((g) => g.startsWith('facts')).map((g) => `src/fw/${g}`)]) ok(sources.has(f), `${f} is not a source of the key`);
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = ruleStoreUnits();
  console.log(`kept answers of the image rules: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
