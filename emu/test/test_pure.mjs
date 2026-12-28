// The worker-safety rule of src/, scenarios/, refs/ and web/, the browser player's Worker and page modules
// (README "Layout"): pure ES modules, no node: imports, no process, Buffer, fs or crypto; hashing and file access are
// passed in from bin/ (or, in the Worker, src/util/sha256.mjs and the File the page hands over). Plus the import rules
// below, and web/ imports only src/, scenarios/, web/ and refs/ (web/cardfiles.mjs: the Card panel reads the card with
// the independent FAT reader and JPEG decoder, which src/ may not import). host/ (the node host of bin/play.mjs
// and bin/nav.mjs, node-only) is imported by none of src/, scenarios/, refs/ and web/.
// And the retired py-prefixed helpers stay retired: no module under src/, scenarios/, refs/, web/, host/, checks/,
// fwmap/ or bin/ is named py*.mjs, imports one, or uses a name of py and a capital letter outside its comments.
//   node emu/test/test_pure.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RULES = [
  [/from\s+['"]node:/, 'node: import'],
  [/\brequire\s*\(/, 'require()'],
  [/(?<!\bglobalThis\s*\.\s*)\bprocess\??\./, 'process'],
  [/\bglobalThis\s*\.\s*process\s*\./, 'unguarded globalThis.process'],      // (undefined in the Worker: only ?. there)
  [/\bglobalThis\s*(?:\.\s*process\b|\[\s*['"]process['"]\s*\])/, 'globalThis.process'],
  [/\bReflect\.get\s*\(\s*globalThis\s*,\s*['"]process['"]\s*\)/, "Reflect.get(globalThis, 'process')"],
  [/\bBuffer\b/, 'Buffer'],
  [/from\s+['"](fs|crypto|path|os|child_process)['"]/, 'node built-in import'],
  [/import\(\s*['"]node:/, 'dynamic node: import'],
];
// Documented process-env bootstraps allowed in pure dirs: fw/model.mjs selects the model at module load; temporary
// menu.mjs and play.mjs entries remain only until their OM_* reads move into host env injection.
const PROCESS_ALLOW = new Map([
  ['src/fw/model.mjs', new Set(["Reflect.get(globalThis, 'process')"])],
  ['src/lab/menu.mjs', new Set(['globalThis.process'])],
  ['src/lab/play.mjs', new Set(['globalThis.process'])],
]);
const broken = (rel, code) => RULES.filter(([re, what]) => re.test(code) && !PROCESS_ALLOW.get(rel)?.has(what)).map(([, what]) => what);
// controls: what a file with an entry above may write, and what it may not
const SAMPLES = [['src/lab/play.mjs', 'x = globalThis.process?.env?.OM_X;', ''], ['src/lab/play.mjs', 'x = process.env.OM_X;', 'process'],
  ['src/lab/menu.mjs', 'x = process?.env;', 'process'], ['src/lab/menu.mjs', 'x = globalThis.process.env.OM_X;', 'unguarded globalThis.process'],
  ['src/lab/camapp.mjs', 'x = globalThis.process?.env;', 'globalThis.process']];
// The independent references (refs/) import only refs/; src/ and scenarios/ import neither refs/ nor checks/
// (checks/ and bin/ are node code that may import all of them).
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/g;
function importRule(file, code) {
  const dir = path.relative(ROOT, file).split(path.sep)[0], out = [];
  for (const m of code.matchAll(IMPORT)) {
    const spec = m[1];
    if (!spec.startsWith('.')) { if (dir === 'refs') out.push(`refs/ imports ${spec}`); continue; }
    const target = path.relative(ROOT, path.resolve(path.dirname(file), spec)).split(path.sep)[0];
    if (dir === 'refs' && target !== 'refs') out.push(`refs/ imports ${spec} (outside refs/)`);
    if ((dir === 'src' || dir === 'scenarios') && (target === 'refs' || target === 'checks' || target === 'web' || target === 'host')) out.push(`${dir}/ imports ${spec} (${target}/)`);
    if (dir === 'web' && !['src', 'scenarios', 'web', 'refs'].includes(target)) out.push(`web/ imports ${spec} (${target}/)`);
  }
  return out;
}
const PURE = ['src', 'scenarios', 'refs', 'web'];
const PY_NAME = /\bpy[A-Z]\w*/, PY_MODULE = /(?:^|\/)py[^/]*\.mjs$/;
function retiredNames(rel, code) {
  const out = [];
  const m = PY_NAME.exec(code);
  if (m) out.push(`the name ${m[0]}`);
  for (const x of code.matchAll(IMPORT)) if (PY_MODULE.test(x[1])) out.push(`imports ${x[1]}`);
  return out;
}
export function purity() {
  const bad = [];
  let files = 0;
  for (const [rel, code, want] of SAMPLES) if (broken(rel, code).join() !== want) bad.push(`control, ${rel} with '${code}': ${broken(rel, code).join() || 'allowed'}, want ${want || 'allowed'}`);
  for (const dir of [...PURE, 'host', 'checks', 'fwmap', 'bin']) {
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name), rel = path.relative(ROOT, p);
        if (e.isDirectory()) walk(p);
        else if (p.endsWith('.mjs')) {
          files++;
          if (PY_MODULE.test(rel)) bad.push(`${rel}: a py-prefixed module`);
          fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
            const code = line.replace(/\/\/.*$/, '');
            if (PURE.includes(dir)) {
              for (const what of broken(rel.replaceAll(path.sep, '/'), code)) bad.push(`${rel}:${i + 1}: ${what}`);
              for (const what of importRule(p, code)) bad.push(`${rel}:${i + 1}: ${what}`);
            }
            for (const what of retiredNames(rel, code)) bad.push(`${rel}:${i + 1}: ${what}`);
          });
        }
      }
    };
    walk(path.join(ROOT, dir));
  }
  return { files, bad };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = purity();
  console.log(`purity: ${r.files} modules in src/, scenarios/, refs/, web/, host/, checks/, fwmap/ and bin/, ${r.bad.length} violations`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
