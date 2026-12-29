// The gate of the committed address tables (src/fw/ports.mjs): every E143 address the lab names has been through the
// port on every ported body. bin/port.mjs translates the 8-digit literals of src/ (src/fw/portlits.mjs); one added
// without a port run is in no table, and until 2026-12-23 A() then answered E143's own address on the 18 other bodies.
// A() throws there now (src/fw/model.mjs), on the body and the path that meets it; this says it for all of them in about
// a second, without firmware, with the literal, its file and line, the bodies and the command:
//   - a literal in the code of src/ (not in a comment, a string or a template's text) that lies in E143's build and is
//     neither moved (PORTS) nor left (SAME) on a body: `node emu/bin/port.mjs CODE...`, or `all`;
//   - an A() argument the port cannot see: computed (A(0x60043410 + 2 * k), the AVMDL id words of src/lab/cpu1.mjs
//     until 2026-12-23), or a literal of other than eight digits;
//   - an address given to A() from where the port does not look: a literal of a test, a check, a host or a page, or a
//     constant of src/fw/facts-const.mjs, that src/ does not name as well, unless OUTSIDE lists it;
//   - A() of an address that A() gave (D(USTART_L2) in src/lab/cpu2.mjs until 2026-12-23): right only while the body's
//     address is not another E143 one;
//   - an address of the code nothing places on a body (KEPT: A() gives E143's address there), unless REVIEWED lists it
//     for that body with the reason;
//   - a row of REVIEWED for an address that has a place on the body by now, or that src/'s code no longer names.
// Then A() itself on one ported body, a child process that also imports every module of src/lab, src/dev and src/debug
// (an address computed into a constant before A() throws at the import). The controls plant each case in a copy.
//   node emu/test/test_portgate.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { PORTS, SAME, KEPT } from '../src/fw/ports.mjs';
import { LIT, isPortedFile, inBuild, codeOnly } from '../src/fw/portlits.mjs';
import * as NAMED from '../src/fw/facts-const.mjs';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const hx = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;

// The addresses in src/'s code that nothing places, so that A() leaves them where E143 has them: [bodies ('*': every
// ported one), addresses, reason]. The first groups are right as they are. The variables after them are E143's, each
// with the place the lab uses it: on those bodies the lab reads or writes E143's address (docs: emu/ARCHITECTURE.md, the
// port's section), so a row there is a place still to be found, not a pass
const K3 = 'E118 E120 E122', SEVEN = `${K3} E125 E129 E130 E132 E133`, ALL_BUT_FAMILY = `${SEVEN} E134 E137 E139 E140 E142 E144 E145 E148`;
export const REVIEWED = [
  ['*', [0xaaaa2222, 0xaaaa3333], 'patterns, not addresses: the lab call\'s callee-saved registers (hle.mjs SAVED)'],
  [ALL_BUT_FAMILY, [0x65646362, 0x69686766, 0x6d6c6b6a, 0x71706f6e], 'register values, not addresses: camfe.mjs\'s second init, imgpipe.mjs MEM_INPUT'],
  ['*', [0x63fe0000, 0xa3fe0000, 0xa3df4000, 0xb69ec000], 'the A53\'s ISC pool and windows (a53isc.mjs), used as they are, not through A()'],
  ['*', [0xad300000], 'the lab\'s own IMG region (display.mjs IMG_BASE), checked against MM\'s banks where it is used'],
  ['E146 E147', [0xa2021000, 0xa2022000, 0xa2023000, 0xa2090000, 0xa20c0000, 0xa20f0000, 0xa2100000, 0xa2100100, 0xa2100200,
    0xa2100300, 0xa2100340, 0xa2100380, 0xa2100400, 0xa2100480, 0xa2100600, 0xa2100640, 0xa21006c0, 0xa2100700, 0xa2100780,
    0xa2180000, 0xa2200000, 0xa2201000, 0xa2300000, 0xa2300080, 0xa2300100,
    0xa2318000], 'the lab\'s scratch RAM, which stays in these bodies\' DRAM (board.mjs scratch: null)'],
  ['E146 E147', [0x62a00000, 0x62c00000], 'the lab\'s HLS heap (camapp.mjs HLS_HEAP)'],
  // E143 firmware variables without a place
  ['*', [0xa3193780], 'the lens record of a body without the fact lens_record.static (camapp.mjs lensStatic)'],
  [`${K3} E125 E129 E132 E139 E140 E142 E144`, [0xa32ddaf4], 'camapp.mjs TFT_FRAME_STATE\'s base; its byte is written with DISP_FRAME (E143, E146, E147) only'],
  [`${SEVEN} E134 E137`, [0xa3209010], 'camapp.mjs DF_MODE, read'],
  ['E118 E120 E122 E129 E130 E132 E133 E145', [0xa32ede94], 'livewbold.mjs THROUGH, read on its three bodies (OLD_WB: E137, E144, E148) only'],
  [SEVEN, [0xa3251704], 'cpu1.mjs ISC_NODE_RECORDS, read by test_cpu1.mjs only'],
  ['E125', [0xa3258360], 'cpu2.mjs RELEASE, written with CPU 2 native only'],
  ['E125', [0xa32c6502, 0xa32d7290], 'menu.mjs SCPU_REPLY_READERS, the replies\' buffers'],
  ['E129 E132 E133 E142 E145', [0xa32c1f44, 0xa32c1f48, 0xa32c1f4c], 'play.mjs EYE_WORD, EYE_CALLBACK, EYE_TIMER (display.mjs EVF_TIMER_HANDLE)'],
  [K3, [0xa32c5500, 0xa32c5620, 0xa32c5930], 'display.mjs HW_TIMER_TABLE, TIMER_TABLE, TICK_HANDLE, read by check_display.mjs only'],
  ['E129 E132 E145', [0xa32ca5f4, 0xa32caa38, 0xa32caa7c, 0xa32caa8c, 0xa32d4b94], 'camapp.mjs LENS_STATE, LENS_CHARACTER, LENS_ZOOM_ENTRY, LENS_RECORD, LENS_READY, written'],
  ['E129 E132 E145', [0xa32d4b98, 0xa32d4b9a], 'camapp.mjs LENS_VALID, LENS_ATTACHED, written'],
  ['E145', [0x6296d630, 0x62aec18c, 0x62aec1ac], 'afnative.mjs, read with --af native (E143, E146, E147) only'],
  ['E118 E120', [0x62aee1ac], 'afnative.mjs, read with --af native (E143, E146, E147) only'],
  ['E118 E120 E122 E129 E130 E132 E133 E140 E142 E145', [0xa33b7d80, 0xa33cfbd8], 'afnative.mjs, read with --af native (E143, E146, E147) only'],
  [ALL_BUT_FAMILY, [0xa33b7d82, 0xa33b7d91, 0xa33cfbdc], 'afnative.mjs, read with --af native (E143, E146, E147) only'],
  ['E118 E120 E122 E133 E140 E142 E145', [0xa33c53b0, 0xa33c53b4], 'afnative.mjs, read with --af native (E143, E146, E147) only'],
  ['E118 E120', [0xa32daab0], 'menu.mjs DIAL_TABLE_PTR, checked against the dial select\'s'],
  ['E118 E120 E122 E125 E130 E132 E133 E134 E137 E139 E140 E142 E144 E148', [0xa32db178], 'multiexp.mjs SUM_E143\'s saturation, read for a multiple exposure\'s sum by a native TAKE (E143, E146, E147) only'],
  ['E118 E120 E122 E130 E133', [0xa32a8748], 'wifimgr.mjs, read with --wifi native only'],
  ['E118 E122 E129 E132', [0xa32a8749], 'wifimgr.mjs, read with --wifi native only'],
  // resnand.mjs TABLES, E143's; another body's are the fact's
  [K3, [0xa32db17c], 'resnand.mjs TABLES'],
  ['E122', [0xa32db198], 'resnand.mjs TABLES'],
  [K3, [0xa32db180], 'resnand.mjs TABLES'],
  ['E134 E145', [0xa32db19c], 'resnand.mjs TABLES'],
  [`${K3} E129 E130 E132 E133`, [0xa32db1bc], 'resnand.mjs TABLES'],
  ['E134', [0xa32db328], 'resnand.mjs TABLES'],
  [K3, [0xa32db39c, 0xa32db3a8], 'display.mjs OPENED_WORD, PERMIT_WORD, read'],
  [K3, [0xa32db480], 'display.mjs IMG_STATE, read'],
  [`${K3} E129 E130 E132 E133 E137 E140 E142 E145 E148`, [0xa32ddb81], 'display.mjs CMM_STATE_BYTE, read by check_liveview.mjs only'],
  [`${K3} E130 E133 E134 E145`, [0xa32ddd3c], 'display.mjs CTRL_FIELD_BYTE, read by check_liveview.mjs only'],
  [ALL_BUT_FAMILY, [0xa32df1fc], 'cpu1.mjs SEG_HIGHEST, read with CPU 1 native only'],
  [K3, [0xa32df1f4], 'cpu1.mjs STAGE_WORD, read with CPU 1 native only'],
  ['E118 E122', [0xa33d955c], 'take.mjs\'s ready byte of a native take'],
  ['E140 E142', [0xa33da778], 'play.mjs XCPU_WORD_SRC, read'],
];
// What the files outside src/ give A() that src/ does not name (the port sees src/ only), each in sessions of E143 alone,
// where A() is the identity: file -> [addresses, what they are]
export const OUTSIDE = new Map([
  ['test/test_menurow.mjs', [[0x51170be3, 0x51170be5], 'the canExecute query and its answer (menuRowSession)']],
  ['test/test_canexec.mjs', [[0x51170be3, 0x51170be5], 'the same (canExecSession)']],
  ['test/test_monitorpos.mjs', [[0x503ee82b], 'the banks\' getter, under MODEL === \'E143\'']],
  ['test/test_audio.mjs', [[0x5014fc6e, 0x50aac800, 0x50aa9795, 0x50aa8a63, 0x51052c51], 'the AF beep\'s path (afBeepSession, afNotInFocusSession)']],
  ['test/test_playmod.mjs', [[0x504782cf], 'the job record\'s kind (playLargeSession, which refuses another body)']],
  ['test/test_scpvariant.mjs', [[0x5120faba, 0x603769b4, 0x51287dd2, 0x5120fd31], 'the variant picker (scpVariantSession)']],
]);

// one line for a command that ports the bodies a literal misses
const command = (bodies, all) => `node emu/bin/port.mjs ${bodies.length === all.length ? 'all' : bodies.join(' ')}`;
const lineOf = (text, at) => { let n = 1; for (let i = text.indexOf('\n'); i >= 0 && i < at; i = text.indexOf('\n', i + 1)) n++; return n; };

// The gate on sources ([path below emu/, text]) and tables; returns {literals, sites, bad}. whole: the sources are all of
// emu/'s, so REVIEWED's rows are held against them too
export function portGate(sources, { ports = PORTS, same = SAME, kept = KEPT, reviewed = REVIEWED, outside = OUTSIDE, named = NAMED, whole = false } = {}) {
  const bad = [], all = Object.keys(ports), stays = new Map(all.map((c) => [c, new Set(same[c] ?? [])]));
  const unseen = (v) => all.filter((c) => ports[c][v] === undefined && !stays.get(c).has(v));
  const literals = new Map();                              // an address of src/'s code -> the places that name it
  let sites = 0;
  for (const [rel, text] of sources) {
    const inSrc = isPortedFile(rel), takesA = /\bA\b[^;\n]*from '[^'\n]*\/model\.mjs'|\bA\b[^;\n]*import\('[^'\n]*\/model\.mjs'\)/.test(text);
    if (!inSrc && !takesA) continue;
    const code = codeOnly(text);
    if (inSrc) for (const m of code.matchAll(LIT)) {
      const v = parseInt(m[1], 16) >>> 0;
      if (!inBuild(v)) continue;
      if (!literals.has(v)) literals.set(v, []);
      literals.get(v).push(`${rel}:${lineOf(code, m.index)}`);
    }
    if (!takesA) continue;
    // A() and the file's own short forms of it (`const D = (v) => runtime(A(v))`)
    const short = [...code.matchAll(/const (\w+) = \((\w+)\) => (?:runtime\()?A\(\2\)/g)].map((m) => [m[1], m[2]]);
    for (const m of code.matchAll(new RegExp(`(?<![\\w$.])(${['A', ...short.map(([n]) => n)].join('|')})\\(([^()]*)\\)`, 'g'))) {
      const arg = m[2].trim(), at = `${rel}:${lineOf(code, m.index)}`;
      if (short.some(([, p]) => p === arg)) continue;
      sites++;
      // the address: a literal, a constant of this file or one of src/fw/facts-const.mjs (NAME or NAME.key)
      const [name, key] = arg.split('.'), own = /^\w+$/.test(arg) ? new RegExp(`\\b${arg} = (A\\()?(0x[0-9a-fA-F]{8})\\b`).exec(code) : null;
      if (own?.[1]) { bad.push(`${at}: ${m[0]}: ${arg} is A()'s answer already, this translates it again: use it as it is (runtime(${arg}) for its run-time address)`); continue; }
      const c = named[name], v = /^0x[0-9a-fA-F]{8}$/.test(arg) ? parseInt(arg, 16) >>> 0 : own ? parseInt(own[2], 16) >>> 0 : typeof c === 'number' && !key ? c >>> 0 : typeof c?.[key] === 'number' ? c[key] >>> 0 : null;
      if (v !== null) {
        const u = (!inSrc || !(own || /^0x/.test(arg))) && inBuild(v) && !outside.get(rel)?.[0].includes(v) ? unseen(v) : [];
        if (u.length) bad.push(`${at}: ${m[0]}, ${hx(v)}: the port takes the literals of src/ but src/fw and none of them is this one, so ${u.join(', ')} ${u.length > 1 ? 'have' : 'has'} no place for it: name it in emu/src/lab and run ${command(u, all)}, or list it in OUTSIDE (emu/test/test_portgate.mjs) if no other body than E143 gets there`);
      } else if (/^[\d]/.test(arg) && !/[-+*|]/.test(arg)) bad.push(`${at}: A(${arg}): the port sees literals of eight hex digits only`);
      else if (/[-+*|]/.test(arg.replace(/\[[^\]]*\]/g, ''))) bad.push(`${at}: A(${arg}): the port does not see a computed address: add the offset to A() of its base`);
    }
  }
  for (const [v, at] of [...literals].sort((a, b) => a[0] - b[0])) {
    const u = unseen(v);
    if (u.length) bad.push(`${at[0]}${at.length > 1 ? ` (and ${at.length - 1} more)` : ''}: ${hx(v)} is not in emu/src/fw/ports.mjs for ${u.length === all.length ? `any ported body (${u.join(', ')})` : u.join(', ')}: ${command(u, all)}`);
    const k = all.filter((c) => kept[c]?.includes(v) && !reviewed.some(([bodies, l]) => l.includes(v) && (bodies === '*' || bodies.split(' ').includes(c))));
    if (k.length) bad.push(`${at[0]}: nothing places ${hx(v)} on ${k.join(', ')} (emu/src/fw/ports.mjs KEPT), so A() gives E143's address there: place it (a rule of src/fw/facts.mjs, an override in src/fw/models.mjs, then ${command(k, all)}) or list it in REVIEWED (emu/test/test_portgate.mjs) with the reason`);
  }
  if (whole) for (const [bodies, list] of reviewed) for (const v of list) {
    const over = (bodies === '*' ? all : bodies.split(' ')).filter((c) => !kept[c]?.includes(v));
    if (!literals.has(v)) bad.push(`REVIEWED excuses ${hx(v)}, which the code of emu/src does not name: take it out`);
    else if (over.length) {
      bad.push(`REVIEWED excuses ${hx(v)} on ${over.join(', ')}, where it has a place (emu/src/fw/ports.mjs KEPT does not `
        + `list it): take ${over.length > 1 ? 'them' : 'it'} out, or a later loss of the place goes unseen`);
    }
  }
  return { literals: literals.size, sites, bad };
}

// A() on one ported body, and every module that calls it at its import: run in a child with OM_EMU_MODEL set
async function child(unknown) {
  const { A, MODEL, isUnmapped } = await import('../src/fw/model.mjs');
  const out = [], ok = (c, m) => { if (!c) out.push(m); };
  const error = (v) => { try { return `gave ${hx(A(v))}`; } catch (e) { return e.message; } };
  const said = error(unknown);
  ok(said.includes(hx(unknown)) && said.includes(`node emu/bin/port.mjs ${MODEL}`), `A() of ${hx(unknown)}, which the port has not seen: ${said}`);
  const [from, to] = Object.entries(PORTS[MODEL]).find(([, v]) => v !== null), none = Object.keys(PORTS[MODEL]).find((k) => PORTS[MODEL][k] === null);
  ok(A(Number(from)) === to, `A(${hx(Number(from))}) ${error(Number(from))}, the table's ${hx(to)}`);
  ok(isUnmapped(A(Number(none))), `A(${hx(Number(none))}), null in the table: ${error(Number(none))}`);
  for (const v of [SAME[MODEL][0], SAME[MODEL].at(-1), 0x98808000, 0x97000000, 0x1234]) ok(error(v) === `gave ${hx(v)}`, `A(${hx(v)}): ${error(v)}, want it as it is`);
  let modules = 0;
  const failed = new Map();                                // message -> the modules it stopped
  for (const dir of ['lab', 'dev', 'debug']) for (const f of fs.readdirSync(path.join(ROOT, 'src', dir), { recursive: true }).sort()) {
    if (!f.endsWith('.mjs')) continue;
    modules++;
    try { await import(pathToFileURL(path.join(ROOT, 'src', dir, f)).href); } catch (e) { failed.set(e.message, [...failed.get(e.message) ?? [], `src/${dir}/${f}`]); }
  }
  for (const [message, l] of failed) out.push(`the import of ${l.join(', ')}: ${message}`);
  return { checks: 8 + modules, bad: out };
}

export function portGateUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks++; if (!c) bad.push(m); };
  const sources = [];
  for (const dir of ['src', 'test', 'checks', 'host', 'bin', 'web', 'fwmap', 'scenarios']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir), { recursive: true }).sort()) {
      if (f.endsWith('.mjs')) sources.push([`${dir}/${f.split(path.sep).join('/')}`, fs.readFileSync(path.join(ROOT, dir, f), 'utf8')]);
    }
  }
  const all = Object.keys(PORTS), g = portGate(sources, { whole: true });
  checks += g.literals + g.sites; bad.push(...g.bad);
  ok(g.literals > 1000 && g.sites > 900, `the gate read ${g.literals} literals and ${g.sites} A() sites: too few, the scan is broken`);
  // the lists are the port's own shape
  for (const c of all) {
    const s = new Set(SAME[c]);
    ok(Array.isArray(SAME[c]) && Array.isArray(KEPT[c]) && SAME[c].every((v) => inBuild(v) && PORTS[c][v] === undefined) && KEPT[c].every((v) => s.has(v)),
      `${c}: src/fw/ports.mjs SAME and KEPT are not its port's (a SAME address outside E143's build or also in PORTS, a KEPT one not in SAME): node emu/bin/port.mjs ${c}`);
  }
  // the controls: each case planted, and the same scan without it
  let unknown = 0x5014c0a7;
  while (all.some((c) => PORTS[c][unknown] !== undefined || SAME[c].includes(unknown))) unknown++;
  const said = (name, text, tables, want) => {
    const l = portGate([[name, text]], tables).bad;
    ok(want.length ? l.length === 1 && want.every((w) => l[0].includes(w)) : !l.length, `control ${name} ${JSON.stringify(text.slice(-60))}: ${l.join(' / ') || 'nothing'}, want ${want.join(', ') || 'nothing'}`);
  };
  const imp = "import { A } from '../fw/model.mjs';\n", lab = 'src/lab/planted.mjs', X = hx(unknown), seen = 0x5014b7c7;
  said(lab, `${imp}// a comment\nconst F = A(${X});`, {}, [`${lab}:3`, X, ...all, 'node emu/bin/port.mjs all']);
  said(lab, `${imp}const T = { set: ${X} };`, {}, [`${lab}:2`, X, 'node emu/bin/port.mjs all']);
  said(lab, `${imp}// ${X}\nconst s = 'at ${X}', t = \`${X} \${1} ${X}\`, r = /['"\`]/; /* ${X} */`, {}, []);
  said(lab, `${imp}const t = \`at \${A(${X})}\`;`, {}, [`${lab}:2`, X]);
  said(lab, `${imp}const F = A(${hx(seen)}), R = A(0x98808000), D = A(F.at[k - 1]);`, {}, []);
  said(lab, `${imp}const F = (k) => A(0x60043410 + 2 * k);`, {}, [`${lab}:2`, 'computed']);
  said(lab, `${imp}const F = A(0x5014_b7c7);`, {}, [`${lab}:2`, 'eight hex digits']);
  const { [seen]: gone, ...E147 } = PORTS.E147;
  said(lab, `${imp}const F = A(${hx(seen)});`, { ports: { ...PORTS, E147 } }, [hx(seen), 'for E147: node emu/bin/port.mjs E147']);
  ok(gone !== undefined, `control: ${hx(seen)} is in E147's table`);
  const outer = `const { A } = await import('../src/fw/model.mjs');\nA(${X});`;
  said('test/planted.mjs', outer, {}, ['test/planted.mjs:2', X, 'OUTSIDE']);
  said('test/planted.mjs', outer, { outside: new Map([['test/planted.mjs', [[unknown], 'x']]]) }, []);
  said('test/planted.mjs', `${outer.split('\n')[0]}\nconst F = ${X};\nA(F);`, {}, ['test/planted.mjs:3', X, 'OUTSIDE']);
  said(lab, `${imp}const f = A(F_E143), g = A(G_E143.a);`, { named: { F_E143: seen, G_E143: { a: unknown } } }, [`${lab}:2`, 'A(G_E143.a)', X]);
  said(lab, `${imp}const D = (v) => runtime(A(v));\nconst F = A(${hx(seen)}), G = D(${hx(seen)});\nD(F);`, {}, [`${lab}:4`, 'D(F)', 'already']);
  const kv = 0xa32ddaf6;
  said(lab, `${imp}const F = A(${hx(kv)});`, { reviewed: [] }, [`${lab}:2`, hx(kv), 'KEPT', 'REVIEWED']);
  said(lab, `${imp}const F = A(${hx(kv)});`, { reviewed: [[all.slice(1).join(' '), [kv], 'x']] }, [` on ${all[0]} (`]);
  // REVIEWED's own rows, held against the whole of the sources: right, for a body where the address has its place, and
  // for one the code does not name
  const row = `${imp}const F = A(${hx(kv)});`, at = all.filter((c) => KEPT[c].includes(kv));
  const rows = (...more) => [[at.join(' '), [kv], 'x'], ...more], placed = { ...KEPT, E147: KEPT.E147.filter((v) => v !== kv) };
  ok(at.includes('E147'), `control: ${hx(kv)} is in E147's KEPT`);
  said(lab, row, { reviewed: rows(), whole: true }, []);
  said(lab, row, { kept: placed, reviewed: rows(), whole: true }, ['REVIEWED', hx(kv), 'on E147,']);
  said(lab, row, { reviewed: rows(['*', [unknown], 'x']), whole: true }, ['REVIEWED', X, 'does not name']);
  // A() on a body
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--child', X], { env: { ...process.env, OM_EMU_MODEL: 'E147' }, encoding: 'utf8' });
  let got = null;
  try { got = JSON.parse(r.stdout); } catch { /* reported below */ }
  // (an import that stops at a literal the gate named above is said once)
  if (got) { checks += got.checks; bad.push(...got.bad.filter((m) => !(m.startsWith('the import of ') && g.bad.some((b) => m.includes(/0x[0-9a-f]{8}/.exec(b)?.[0]))))); } else ok(false, `A() on E147: the child ended with ${r.status ?? r.signal}: ${r.stderr.slice(-600)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv[2] === '--child') console.log(JSON.stringify(await child(parseInt(process.argv[3], 16) >>> 0)));
  else {
    const r = portGateUnits();
    console.log(`port gate: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    process.exit(r.bad.length ? 1 : 0);
  }
}
