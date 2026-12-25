// A checkout whose path has characters a file URL escapes (a space, '%', '#'): the tools find their own files there.
//   pathspaceUnits  (firmware-free) the tools copied to such a directory and run: the players' model list, fetch-fw's
//                   check, a main that starts only as the process's own script; the rule in the sources that keeps it so
//                   (fileURLToPath and pathToFileURL, never a URL's pathname or a 'file://' put before a path)
//   node emu/test/test_pathspace.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const RAW = /import\.meta\.url\)\.pathname|`file:\/\/\$\{/;
// (bin/test.mjs only spawns the test files by such paths; they, as it, are run from the developer's own checkout)
const EXEMPT = new Set(['emu/bin/test.mjs']);

function sources(dir) {
  return fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? sources(p) : e.name.endsWith('.mjs') && !EXEMPT.has(p) ? [p] : [];
  });
}

export function pathspaceUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'om-path-'))), root = path.join(tmp, 'a b%20c#d/om-emu');
  try {
    for (const d of ['bin', 'checks', 'host', 'refs', 'scenarios', 'src', 'web']) fs.cpSync(path.join(REPO, 'emu', d), path.join(root, 'emu', d), { recursive: true });
    fs.copyFileSync(path.join(REPO, 'BLOBS.sha256'), path.join(root, 'BLOBS.sha256'));
    const env = { ...process.env, OM_EMU_MODEL: 'E143' };
    for (const k of ['OM_FW_DIR', 'OM_BIN']) delete env[k];
    const run = (tool, ...args) => spawnSync(process.execPath, [path.join(root, 'emu/bin', tool), ...args], { env, encoding: 'utf8', timeout: 60000 });
    const said = (r) => `exit ${r.status} ${(r.stdout + r.stderr).slice(0, 300)}`;
    const list = run('play.mjs', '--model', 'list');
    ok(list.status === 0 && /^E143 .*OM-1/m.test(list.stdout), `play.mjs --model list: ${said(list)}`);
    const check = run('fetch-fw.mjs', '--check');
    ok(check.status === 1 && /fetch-fw\.mjs/.test(check.stderr) && !/ENOENT|^ +at /m.test(check.stderr), `fetch-fw.mjs --check, no firmware there: ${said(check)}`);
    const usage = run('golden.mjs', '--no-such-option');
    ok(usage.status === 2 && /golden\.mjs/.test(usage.stderr), `golden.mjs with a wrong option, its main run: ${said(usage)}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const files = ['emu/bin', 'emu/checks', 'emu/host', 'tools'].flatMap(sources);
  ok(files.length > 60, `the sources read: ${files.length}`);
  for (const f of files) {
    const n = fs.readFileSync(path.join(REPO, f), 'utf8').split('\n').findIndex((l) => RAW.test(l));
    ok(n < 0, `${f}:${n + 1}: a path by hand from a file URL (use fileURLToPath, pathToFileURL)`);
  }
  // the control: both forms are caught
  ok(RAW.test("new URL('..', import.meta.url).pathname") && RAW.test('import.meta.url === `file://${process.argv[1]}`'), 'control: the rule sees both forms');
  return { checks, bad };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = pathspaceUnits();
  console.log(`a checkout with a space in its path: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
