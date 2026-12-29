// The Stand-ins tab's rows (GET /api/screens' stand_ins: src/lab/playapi.mjs standInRows) against the labels a session
// can report in use (src/lab/player.mjs stand_ins_in_use):
//   standinsUnits    (firmware-free, over the tables) every label stand_ins_in_use() can return has a row with a text:
//                    the label literals of its source, and the labels it takes from elsewhere, each from its own
//                    table (CPU 1's, CPU 2's, CPU 3's, the section loads' and the native play module's lists, the sub-CPU's two, PER_SIO's devices', the
//                    recorder's (rec.mjs REC_STAND_INS), and every MODELS body's own return_stubs and call_skips) or
//                    from the code that gives them (--usb storage's, the accelerometers', the port expanders'). The
//                    function's sources are pinned: a label pushed in a form this test does not read (a new list, a
//                    computed name) fails it until the test enumerates that source (labelSources). Controls: a list
//                    and a property pushed besides are sources more; the check reports a
//                    label without a row, an empty text and a row table without the camera application's rows (the
//                    page's table before: 76 of 219 labels without a row, X on b36e3e5); no label has a text in both
//                    tables, where one of them would never be shown; H-TAKEFILLS's says which values it leaves out; the router's /api/screens answers the rows
//   standinsSession  (the process's model through bin/session.mjs; E147 in bin/test.mjs's child) the labels a session
//                    reports at run time (a start, S1, S2, playback, the menu: the summary's stand_ins) each have a row;
//                    S2 on TAKE's native still route lists neither H-TAKEFILLS nor S-EXIFPRM (4.3.55),
//                    nor H-SHOTALLOC, and lists S-RECREQ and S-JPEGENC (4.3.67; both routes: test_sources.mjs --routes)
//   node emu/test/test_standins.mjs [--units] [--session]       (OM_EMU_MODEL=E147 for the OM-3)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const LABEL = /^(?:[SHAK]-[A-Z0-9]+(?:-[A-Z0-9]+)*|A\d+|SWITCH)$/;
// the labels without a row or with no text in it
export const missingRows = (labels, rows) => [...labels].filter((l) => typeof rows[l] !== 'string' || rows[l].trim().length < 20);
// what stand_ins_in_use() takes labels from besides its literals: every expression in its list, its pushes and its early
// return that is neither a string nor a list or a choice of strings. code: the function's, without line comments and
// with its strings emptied; other: a use of the list in a form not read here
export function labelSources(code) {
  const CLOSE = { '(': ')', '[': ']', '{': '}' }, found = new Set(), other = [];
  // the index after the bracket that closes the one at i
  const past = (s, i) => { let depth = 0; for (let k = i; k < s.length; k++) { if (CLOSE[s[k]]) depth++; else if (')]}'.includes(s[k]) && --depth === 0) return k + 1; } throw new Error(`no end of ${s.slice(i, i + 80)}`); };
  // the parts of s between the places outside brackets where at() gives a length
  const split = (s, at, most = Infinity) => {
    const parts = [];
    let from = 0;
    for (let k = 0; k < s.length; k++) {
      if (CLOSE[s[k]]) { k = past(s, k) - 1; continue; }
      const n = at(s, k);
      if (n && parts.length < most) { parts.push(s.slice(from, k)); from = k + n; k += n - 1; }
    }
    return [...parts, s.slice(from)];
  };
  const comma = (s, k) => (s[k] === ',' ? 1 : 0), nullish = (s, k) => (s.startsWith('??', k) ? 2 : 0), choice = (s, k) => (s[k] === '?' && !'.?'.includes(s[k + 1]) && s[k - 1] !== '?' ? 1 : 0);
  const list = (s) => split(s, comma).filter((x) => x.trim()).forEach(read);
  function read(text) {
    const e = text.trim().replace(/^\.\.\./, '').trim();
    if (e === "''") return;
    if ('(['.includes(e[0]) && past(e, 0) === e.length) { (e[0] === '[' ? list : read)(e.slice(1, -1)); return; }
    const [, then] = split(e, choice, 1);
    if (then !== undefined) {
      let open = 0;                                      // the ':' of this choice, past those of the choices in it
      split(then, (s, k) => (choice(s, k) ? (open++, 1) : s[k] === ':' ? open-- === 0 && (read(s.slice(0, k)), read(s.slice(k + 1)), 1) : 0));
      return;
    }
    const either = split(e, nullish);
    if (either.length > 1) { either.forEach(read); return; }
    const kept = /^([\w.?]+)\.filter(?=\()/.exec(e);
    found.add(kept && past(e, kept[0].length) === e.length ? kept[1] : e);
  }
  for (const m of code.matchAll(/(?<![.\w])used\b(\.push(?=\()| = (?=\[))?/g)) {
    const i = m.index + m[0].length;
    if (m[1]) list(code.slice(i + 1, past(code, i) - 1));
    else if (!code.slice(0, m.index).endsWith('return [...new Set(')) other.push(code.slice(m.index, m.index + 60));
  }
  for (const m of code.matchAll(/\breturn (?!\[\.\.\.new Set\(used\)\])([^;]*);/g)) read(m[1]);
  return { sources: [...found].sort(), other };
}
// the labels a piece of code names
const labelsIn = (code) => [...String(code).matchAll(/'([^'\n]*)'/g)].map((m) => m[1]).filter((x) => LABEL.test(x));

export async function standinsUnits() {
  const t = tester(), { ok } = t;
  const { standInRows, modelStandInRows } = await import('../src/lab/playapi.mjs');
  const { STAND_INS } = await import('../src/lab/playui.mjs');
  const { CAMAPP_STAND_INS } = await import('../src/lab/camapp.mjs');
  const { CPU2_STAND_INS } = await import('../src/lab/cpu2.mjs');
  const { CPU3_STAND_INS } = await import('../src/lab/cpu3.mjs');
  const { CPU1_STAND_INS, CPU1_ALONE_STAND_INS } = await import('../src/lab/cpu1.mjs');
  const { LOADER_STAND_INS } = await import('../src/lab/loader.mjs');
  const { PLAY_NATIVE_STAND_INS } = await import('../src/lab/playmod.mjs');
  const { WIFI_NATIVE_STAND_INS } = await import('../src/lab/wifimgr.mjs');
  const { SCPUDEV_LABELS } = await import('../src/lab/scpudev.mjs');
  const { SCPUM4_LABELS } = await import('../src/lab/scpum4.mjs');
  const { sioDeviceLabels } = await import('../src/lab/sio.mjs');
  const { sensorLabels } = await import('../src/lab/tgsensors.mjs');
  const { recStandIns, REC_STAND_INS } = await import('../src/lab/rec.mjs');
  const { UsbStorage } = await import('../src/lab/usbstore.mjs');
  const acc = await import('../src/lab/acc.mjs'), portexp = await import('../src/lab/portexp.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');

  // stand_ins_in_use()'s source: its label literals, and the other forms it pushes labels in
  const src = fs.readFileSync(path.join(EMU, 'src/lab/player.mjs'), 'utf8');
  const i = src.indexOf('\n  stand_ins_in_use() {'), j = src.indexOf('\n  }\n', i), body = i < 0 || j < 0 ? '' : src.slice(i, j);
  const code = body.split('\n').map((l) => l.replace(/\s\/\/ .*$/, '')).join('\n');      // without the line comments
  const literals = new Set([...code.matchAll(/'([^'\n]*)'/g)].map((m) => m[1]));
  const VALUES = new Set(['no-aeinit', 'auto', 'off', 'no-dispq', 'tft', 'evf', 'evf-store-after-open', 'wall', 'gui', 'reads', 'mm_init']);   // option values and a fact name it compares with
  const labels = new Set([...literals].filter((x) => !VALUES.has(x)));
  ok(body.length > 5000 && labels.size >= 170 && [...labels].every((x) => LABEL.test(x)), `stand_ins_in_use's literals: ${labels.size} labels; not label-shaped: ${[...labels].filter((x) => !LABEL.test(x)).join(' ') || 'none'}`);
  // every other form a label is pushed in: a list spread, a property, a call, a loop over the model's entries
  const without = code.replace(/'[^'\n]*'/g, "''"), { sources, other } = labelSources(without);
  const KNOWN = ['CPU1_STAND_INS', 'CPU2_STAND_INS', 'CPU3_STAND_INS', 'LOADER_STAND_INS', 'PLAY_NATIVE_STAND_INS', 'WIFI_NATIVE_STAND_INS', 'name', 'recStandIns(this.session.storage.rec, this.rec_ran)', 'this.closed_stand_ins',
    'this.session.acc.names', 'this.session.cpu1.standIns', 'this.session.lab.scpu_dev.labels', 'this.session.sio.devices.get(PORT_EXPANDER_CHANNEL).assumption', 'this.session.sio.labels', 'this.session.usb_store.stand_ins()'];
  ok(JSON.stringify(sources) === JSON.stringify(KNOWN) && !other.length, `stand_ins_in_use takes labels from the sources this test reads: ${JSON.stringify(sources)}, read ${JSON.stringify(KNOWN)}; the list used otherwise: ${other.join(' | ') || 'nowhere'}`);
  const more = labelSources(`${without}\n    used.push('', this.session.foo.label, ...(a.b?.c ? this.session.foo?.list ?? [] : ['']));\n    used = used.concat(x);`);
  ok(JSON.stringify(more.sources.filter((x) => !KNOWN.includes(x))) === '["this.session.foo.label","this.session.foo?.list"]' && more.other.length === 2, `control: a property and a list pushed besides, and the list made anew, are found: ${JSON.stringify(more)}`);
  ok((without.match(/MODEL_INFO\.(return_stubs|call_skips)/g) ?? []).join() === 'MODEL_INFO.return_stubs,MODEL_INFO.call_skips' && without.match(/\bused\.push\(name\)/g)?.length === 2, 'the two loops over the model\'s own stand-ins, and no other push of a name');
  // those sources, each from its own table
  const elsewhere = { 'CPU 1': CPU1_STAND_INS, 'CPU 1 alone': CPU1_ALONE_STAND_INS, 'CPU 2': CPU2_STAND_INS, 'CPU 3': CPU3_STAND_INS, 'the section loads': LOADER_STAND_INS, 'the play module': PLAY_NATIVE_STAND_INS, 'the wireless manager': WIFI_NATIVE_STAND_INS, 'the sub-CPU\'s model': SCPUDEV_LABELS, 'the SCPU\'s firmware': SCPUM4_LABELS, 'PER_SIO\'s devices': sioDeviceLabels(), 'the TG bodies\' sensors': sensorLabels(),
    'the recorder': REC_STAND_INS,
    // (these choose among labels their own code names)
    '--usb storage': labelsIn(UsbStorage.prototype.stand_ins), 'the accelerometers': Object.values(acc).filter((x) => x === acc.Accelerometer || x.prototype instanceof acc.Accelerometer).flatMap((x) => labelsIn(Object.getOwnPropertyDescriptor(x.prototype, 'names')?.get ?? '')),
    'the port expanders': Object.values(portexp).flatMap((x) => [...String(x).matchAll(/this\.assumption = ([^;]+);/g)].map((m) => (labelsIn(m[1]).length ? labelsIn(m[1]) : [m[1]]))).flat() };
  for (const [what, list] of Object.entries(elsewhere)) {
    ok(list.length > 0 && list.every((x) => LABEL.test(x)), `${what}: ${list.join(' ')}`);
    for (const x of list) labels.add(x);
  }
  ok(elsewhere['--usb storage'].length >= 7 && elsewhere['the accelerometers'].length >= 7 && elsewhere['the port expanders'].join() === 'A-PORTEXP-1,A-PORTEXP-2', 'the labels read from the code that gives them');
  // CPU 1 alone lists CPU1_ALONE_STAND_INS (cpu1.mjs standIns) and nothing more
  const cpu1Src = fs.readFileSync(path.join(EMU, 'src/lab/cpu1.mjs'), 'utf8').match(/\bstandIns\b[^;]*;/g) ?? [];
  ok(cpu1Src.join() === 'standIns = [...CPU1_ALONE_STAND_INS];', `CPU 1 alone's own list: ${cpu1Src.join(' ')}`);
  // the recorder's list is what ran, in REC_STAND_INS's order, with the closed sessions' (rec.mjs recStandIns,
  // docs/hle-gaps/4.3.md 4.3.67); every label rec.mjs, rawedit.mjs, focusrun.mjs and the older
  // bodies' still (dev/imgdevold.mjs) mark as run is one of REC_STAND_INS, and each of those is marked
  const recSrc = ['lab/rec', 'lab/rawedit', 'lab/focusrun', 'dev/imgdevold'].map((n) => fs.readFileSync(path.join(EMU, `src/${n}.mjs`), 'utf8')).join('\n');
  const marked = new Set([...[...recSrc.matchAll(/(?:this|rec)\.ran\.add\('([^']+)'\)/g)].map((m) => m[1]),
    ...[...recSrc.matchAll(/for \(const n of \[([^\]]+)\]\) (?:this|rec)\.ran\.add\(n\)/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]))]);
  // (the two live exposures under control camapp 1 mark theirs in liveshot.mjs)
  const live = /for \(const name of (\[.*\])\) used\?\.add\(name\);/.exec(fs.readFileSync(path.join(EMU, 'src/lab/liveshot.mjs'), 'utf8'))?.[1] ?? '';
  const liveMarks = [...live.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  ok(liveMarks.includes('S-LIVEEXP') && liveMarks.includes('A-LIVECOMP-1'), `liveshot.mjs marks ${liveMarks.join(' ')}`);
  for (const x of liveMarks) marked.add(x);
  const list = (ran, before) => recStandIns({ ran: new Set(ran) }, before && new Set(before)).join(' ');
  ok(JSON.stringify([...marked].sort()) === JSON.stringify([...REC_STAND_INS].sort()), `the labels rec.mjs marks as run are REC_STAND_INS's: ${[...marked].join(' ')}`);
  ok(list([]) === '' && list(['S-JPEGENC', 'H-RECINIT']) === 'H-RECINIT S-JPEGENC' && list([], ['S-JPEGENC']) === 'S-JPEGENC' && list(['H-RECINIT'], ['H-RECINIT', 'S-JPEGENC']) === 'H-RECINIT S-JPEGENC',
    `the recorder lists what ran, once, in order: '${list([])}', '${list(['S-JPEGENC', 'H-RECINIT'])}', '${list([], ['S-JPEGENC'])}'`);
  const rows = standInRows();
  ok(missingRows(labels, rows).length === 0, `${labels.size} labels a session can report, without a row: ${missingRows(labels, rows).join(' ') || 'none'}`);
  // the through image's frames run by default since 2026-12-28 (--lv-frames auto): no text says they need the option given
  const asks = Object.entries(rows).filter(([, x]) => x.includes('--lv-frames')).map(([k, x]) => [k, /--lv-frames auto/.test(x)]);
  ok(asks.length >= 6 && ['S-TAKEBC', 'S-PDT', 'S-EMS1'].every((k) => asks.some(([l]) => l === k)) && asks.every(([, named]) => named), `the texts that tell of --lv-frames name its default, auto: ${JSON.stringify(asks)}`);
  // what the shot's fills leave out on the 16 older bodies is said in their row, so that a file's gains are not taken for
  // a camera's (docs/model-survey.md finding 221; the values: test_exifold.mjs NOT_FILLED). The control: the row without it
  const leaves = (row) => ['white balance gains (0100)', '(H-RECWB) is not run'].filter((x) => !row.includes(x));
  const [fills, from] = [rows['H-TAKEFILLS'], rows['H-TAKEFILLS'].indexOf("Not a camera's values")];
  ok(leaves(fills).length === 0 && leaves(fills.slice(0, from)).length === 2, `H-TAKEFILLS's row names the values no fill gives on the older bodies; not in it: ${leaves(fills).join('; ') || 'none'}`);
  // a name has one row in a table: of two in one object the later alone would be shown
  const twice = (t) => [...t.matchAll(/^  "([SHAK]-[A-Z0-9-]+)":/gm)].map((m) => m[1]).filter((k, i, l) => l.indexOf(k) !== i), tables = fs.readdirSync(path.join(EMU, 'src/lab')).filter((f) => f.endsWith('.mjs'));
  const doubled = tables.flatMap((f) => twice(fs.readFileSync(path.join(EMU, 'src/lab', f), 'utf8')).map((k) => `${f} ${k}`));
  ok(doubled.length === 0 && twice('  "S-A": "x",\n  "S-A": "y",').length === 1, `no stand-in has two rows in one module: ${doubled.join(', ') || 'none'}`);
  // the C3D core's rows are in STAND_INS itself, once: the core runs without the camera application, and screensDoc() reads that table alone
  const C3D = ['S-SMAPHF', ...['FILTER', 'ROUND', 'SAMPLE', 'CURVE', 'SURFACE', 'TIME', 'CLOCK', 'DONE'].map((x) => `A-C3D-${x}`)];
  ok(missingRows(C3D, STAND_INS).length === 0 && C3D.every((k) => !(k in CAMAPP_STAND_INS)), `the C3D core's ${C3D.length} rows in STAND_INS: without one ${missingRows(C3D, STAND_INS).join(' ') || 'none'}, in the camera application's table too ${C3D.filter((k) => k in CAMAPP_STAND_INS).join(' ') || 'none'}`);
  // every body's own stand-ins, in that body's rows
  let own = 0;
  for (const [c, m] of Object.entries(MODELS)) {
    const names = [...(m.return_stubs ?? []).map((x) => x[2]), ...(m.call_skips ?? []).map((x) => x[1])];
    own += names.length;
    const r = standInRows(m);
    ok(names.every((x) => LABEL.test(x)) && missingRows(names, r).length === 0 && missingRows(labels, r).length === 0, `${c}'s own stand-ins ${names.join(' ') || '(none)'}: without a row ${missingRows([...names, ...labels], r).join(' ') || 'none'}`);
  }
  ok(JSON.stringify(modelStandInRows({ return_stubs: [[0x12345678, 0, 'S-X', 'no such part']], call_skips: [['a.b', 'S-Y', 'not run'], [0x9abcdef0, 'S-Z', 'nor this']] })) ===
    '{"S-X":"(this model\'s own, src/fw/models.mjs return_stubs) the function 0x12345678 is not run and returns 0: no such part","S-Y":"(this model\'s own, src/fw/models.mjs call_skips) the call the fact a.b names is stepped over: not run","S-Z":"(this model\'s own, src/fw/models.mjs call_skips) 0x9abcdef0 is stepped over: nor this"}',
  `the model's own rows (${own} over MODELS): ${JSON.stringify(modelStandInRows({ return_stubs: [[0x12345678, 0, 'S-X', 'no such part']], call_skips: [['a.b', 'S-Y', 'not run'], [0x9abcdef0, 'S-Z', 'nor this']] }))}`);
  // controls: the check tells a label without a row, an empty text, and the table the page had (STAND_INS alone)
  const less = { ...rows }; delete less['S-SCENE']; less['H-REQ'] = ' ';
  const before = missingRows(labels, Object.fromEntries(Object.entries(STAND_INS).filter(([k]) => !['S-SCENE', 'H-REQ', 'S-IICWAIT', 'S-PANELDONE', 'S-TPSEND', 'S-TPINTWAIT', 'S-TPREGLIST'].includes(k))));
  ok(missingRows(labels, less).join() === 'S-SCENE,H-REQ' && before.length >= 60 && before.includes('S-CARD') && before.includes('S-CAMAPP') && before.includes('S-SCPUDEV'),
    `control: a removed row and an empty text are reported; the page's rows before this table lacked ${before.length} labels`);
  const both = Object.keys(CAMAPP_STAND_INS).filter((k) => k in STAND_INS);
  ok(both.length === 0 && Object.keys(rows).length === new Set([...Object.keys(STAND_INS), ...Object.keys(CAMAPP_STAND_INS), ...Object.keys(modelStandInRows((await import('../src/fw/model.mjs')).MODEL_INFO))]).size,
    `labels in both tables: ${both.join(' ') || 'none'}; ${Object.keys(rows).length} rows`);
  // the rows the page showed stay where they were: STAND_INS's keys first, in its order, the other tables' after them
  const first = Object.keys(STAND_INS);
  ok(JSON.stringify(Object.keys(rows).slice(0, first.length)) === JSON.stringify(first) && Object.keys(rows)[first.length] in CAMAPP_STAND_INS,
    `the rows start with STAND_INS's, in its order: ${Object.keys(rows).slice(0, 3).join(' ')} ... then ${Object.keys(rows)[first.length]}`);
  // the route answers them, the shape as before: {not_offered, stand_ins: {label: text}} (a headless Player, no session)
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, debug_api: false, idle: 'off', a15: 'off', out: '<out>', no_wait_on_error: false }, { rom: null, resBlock: null, wallClock: () => performance.now() / 1000 });
  const res = await new PlayApi(pl, { tables: null, frameRgba: () => null }).handle({ method: 'GET', path: '/api/screens', headers: {} });
  const doc = res.status === 200 ? JSON.parse(new TextDecoder().decode(res.body)) : null;
  ok(doc !== null && Object.keys(doc).join() === 'not_offered,stand_ins' && JSON.stringify(doc.stand_ins) === JSON.stringify(rows) && Array.isArray(doc.not_offered), `GET /api/screens: ${res.status} ${doc ? Object.keys(doc) : ''}`);
  return t;
}

export async function standinsSession() {
  const t = tester(), { ok } = t;
  const { standInRows } = await import('../src/lab/playapi.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), 'wait:1500', 's1', 's2', 'wait:1500', 'play', 'play', 'menu', 'menu'], { encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });
  let sum = null;
  for (const l of (r.stdout ?? '').split('\n').filter(Boolean)) { try { const x = JSON.parse(l); if (x.summary) sum = x; } catch { /* reported below */ } }
  const used = sum?.stand_ins ?? [];
  ok(r.status === 0 && used.length >= 60, `${MODEL}: the session ran and reports ${used.length} labels in use: rc ${r.status} ${(r.stderr ?? '').trim().split('\n').at(-1)}`);
  ok(missingRows(used, standInRows()).length === 0, `${MODEL}: labels in use without a row: ${missingRows(used, standInRows()).join(' ') || 'none'}`);
  // the session's S2 on TAKE's native still route (the default on E143 and E147: S-STLCAP and S-TAKEPIC took the
  // still's requests, REC recorded the picture): TAKE_MAIN made the shot's fills, so neither H-TAKEFILLS nor S-EXIFPRM
  // (rec.mjs recStandIns, docs/hle-gaps/4.3.md 4.3.55)
  const twoOf = ['H-TAKEFILLS', 'S-EXIFPRM', 'H-SHOTALLOC'].filter((n) => used.includes(n));
  ok(['S-STLCAP', 'S-TAKEPIC', 'H-RECIMAGE', 'S-RECREQ', 'S-JPEGENC'].every((n) => used.includes(n)) && twoOf.length === 0,
    `${MODEL}: the native route's S2 lists S-RECREQ and S-JPEGENC, and none of H-TAKEFILLS, S-EXIFPRM and H-SHOTALLOC: ${used.filter((n) => /STLCAP|TAKEPIC|RECIMAGE|TAKEFILLS|EXIFPRM|SHOTALLOC|RECREQ|JPEGENC/.test(n)).join(' ')}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.includes('--units') && !process.argv.includes('--session');
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--units')) say('stand-in rows, units', await standinsUnits());
  if (process.argv.includes('--session')) say(`stand-in rows of a session's labels (${process.env.OM_EMU_MODEL ?? 'E143'})`, await standinsSession());
  process.exit(fail ? 1 : 0);
}
